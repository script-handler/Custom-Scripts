    // ═══════════════════════════════════════════════════════════════════
    // GAME SOUND — struck, rolled and echoed, not beeped (pool, snooker, the shooting range)
    // ═══════════════════════════════════════════════════════════════════
    // Nothing is a recording. A hit is worked out as it lands, from how hard it was: the push while the two things touch, what
    // that sets ringing (the table, the rail, the cue), then the room's echo; so no two are alike. No files, no permission.
    //   sndPlay     a sound by name, how hard (0–1), and where: { pan -1–1, far 0–1, at ms from now }
    //   sndRoll     the balls rolling on the cloth, steered every frame
    //   sndScene    the room: its echo, and what goes on in it (voices, glasses, a band), looped and quiet
    // Level, Off and hidden tabs are the host's (sfxCtx, sfxS.out).
    const sndS = { ac: null, lim: null, wet: null, live: [], scene: '', loops: {}, loop: null, roll: null };
    // Rooms: size in metres, how long the echo takes to die (s, its low and its high end), how much of it is heard.
    const SND_ROOMS = { pub: { size: [7, 7.8, 2.9], low: 0.62, high: 0.28, wet: 0.5 }, range: { size: [11, 30, 5], low: 1.5, high: 0.7, wet: 0.8 } };
    const sndVary = a => 1 + (Math.random() * 2 - 1) * a;

    // ── The desk ──────────────────────────────────────────────────────
    // Every voice goes to a soft ceiling (a break is loud), and by its distance to the room's echo. Not a compressor: the
    // browser's flattens a click to a sixth.
    function sndDesk() {
        const ac = typeof sfxCtx === 'function' ? sfxCtx() : null;
        if (!ac) return null;
        if (sndS.ac !== ac) {
            const lim = ac.createGain(), top = ac.createWaveShaper(), wet = ac.createConvolver();
            lim.gain.value = 0.5; top.curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 256 - 2, a = Math.abs(x); return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38)); });
            lim.connect(top); top.connect(sfxS.out); wet.connect(lim);
            Object.assign(sndS, { ac, lim, wet, live: [], kept: {}, loop: null, roll: null });
            sndRoom(sndS.scene || 'pub');
        } else if (sndS.scene && sndS.room !== SND_ROOMS[sndS.scene]) sndRoom(sndS.scene);
        return ac;
    }
    function sndRoom(name) {
        const ac = sndS.ac, R = SND_ROOMS[name], r = ac.sampleRate, n = Math.ceil(R.low * 1.1 * r), b = ac.createBuffer(2, n, r);
        for (let ch = 0; ch < 2; ch++) {
            const o = b.getChannelData(ch);
            // The first bounces, off each pair of walls, the floor and the ceiling; then a wash that loses its top as it fades.
            R.size.forEach((d, i) => [0.41, 0.59].forEach((at, j) => { const m = 2 * d * at; o[Math.round((m / 343 + (ch ^ j) * 0.0004) * r)] += (j ? -0.5 : 0.5) / (1 + 0.3 * m); }));
            for (let i = Math.round(0.005 * r), lp = 0; i < n; i++) {
                const t = i / r;
                lp += (Math.random() * 2 - 1 - lp) * (0.1 + 0.55 * Math.exp(-6.9 * t / R.high));
                o[i] += lp * 0.3 * Math.exp(-6.9 * t / R.low) * Math.min(1, t / 0.015);
            }
        }
        sndS.wet.buffer = b; sndS.room = R;
    }
    // One sound: samples (or [left, right]), its loudness, where it is. At most 32 at once; the quiet ones give way.
    function sndVoice(data, vol, w) {
        const ac = sndDesk(), now = ac && ac.currentTime;
        if (!ac || vol < 0.002) return;
        sndS.live = sndS.live.filter(t => t > now);
        // Before the first click the browser holds sound back: a few may wait, not a whole game.
        if (sndS.live.length > (ac.state === 'suspended' ? 3 : 31) || (sndS.live.length > 18 && vol < 0.08)) return;
        const two = Array.isArray(data) ? data : [data], b = ac.createBuffer(two.length, two[0].length, ac.sampleRate), far = Math.max(0, Math.min(1, w.far || 0));
        two.forEach((d, i) => b.copyToChannel(d, i));
        const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(), e = ac.createGain(), at = now + Math.max(0, w.at || 0) / 1000;
        s.buffer = b; g.gain.value = vol * (1 - 0.55 * far); if (p.pan) p.pan.value = Math.max(-1, Math.min(1, w.pan || 0)); e.gain.value = sndS.room.wet * (w.wet === undefined ? 0.5 : w.wet) * (0.6 + 0.9 * far);
        s.connect(g); g.connect(p); p.connect(sndS.lim); p.connect(e); e.connect(sndS.wet);
        s.start(at); sndS.live.push(at + b.duration);
    }

    // ── What sound is made of (t, ms: milliseconds) ───────────────────
    const sndNew = ms => new Float32Array(Math.ceil(ms / 1000 * sndS.ac.sampleRate));
    // What a push sends out: one swing, as long as the two things touch.
    function sndPush(o, ms, a, t) { const r = sndS.ac.sampleRate / 1000, n = Math.max(3, ms * r), i0 = Math.round((t || 0) * r); for (let i = 0; i < n && i0 + i < o.length; i++) o[i0 + i] += a * Math.sin(6.2832 * i / n); }
    // A ring: Hz, the ms it takes to die, how loud.
    function sndRing(o, f, ms, a, t) {
        const r = sndS.ac.sampleRate, k = Math.exp(-6.9 / (ms / 1000 * r)), w = 6.2832 * f / r, c = 2 * k * Math.cos(w), d = k * k;
        // Each sample from the two before it: a dying sine without a sine a sample.
        for (let i = Math.round((t || 0) / 1000 * r), e = a, x = 0, p = -a * Math.sin(w) / k; i < o.length && e > 2e-5; i++, e *= k) { o[i] += x; const q = c * x - d * p; p = x; x = q; }
    }
    const sndRings = (o, list, a, t, p) => list.forEach(([f, ms, v]) => sndRing(o, f * (p || 1) * sndVary(0.015), ms * sndVary(0.12), v * a, t));
    // Noise between two pitches: dying away (a scrape's burst), or swelling and falling (`rub`).
    function sndHiss(o, lo, hi, ms, a, t, rub) {
        const r = sndS.ac.sampleRate, n = ms / 1000 * r, i0 = Math.round((t || 0) / 1000 * r), kl = 1 - Math.exp(-6.2832 * hi / r), kh = 1 - Math.exp(-6.2832 * lo / r);
        for (let i = 0, x = 0, y = 0, z = 0; i < n && i0 + i < o.length; i++) {
            x += (Math.random() * 2 - 1 - x) * kl; y += (x - y) * kl; z += (y - z) * kh;
            o[i0 + i] += (y - z) * a * (rub ? Math.pow(Math.max(0, Math.sin(3.1416 * i / n)), 1.5) : Math.exp(-5 * i / n));
        }
    }
    function sndMix(o, d, a, t) { const i0 = Math.round((t || 0) / 1000 * sndS.ac.sampleRate); for (let i = 0; i < d.length && i0 + i < o.length; i++) o[i0 + i] += d[i] * a; }

    // ── The sounds: (how hard, pitch) → samples ───────────────────────
    const SND_MAKE = {
        // Two balls. They touch for a quarter of a millisecond, less the harder they meet (Hertz); both send the click out, and it
        // comes back off the slate, then the rails.
        clack(k, p) {
            const o = sndNew(80), T = Math.min(0.8, 0.26 / p * Math.pow(k, -0.4));
            [[0.3, 1], [0.52, -0.6], [0.47, 0.5], [0.68, -0.34], [1.25, 0.24], [2, -0.18], [3.2, 0.13], [5.4, -0.09], [8.6, 0.06]].forEach(([t, a]) => sndPush(o, T, a * sndVary(0.2), t * sndVary(0.08)));
            sndRings(o, [[5900, 5.5, 0.15], [8400, 3.6, 0.09]], Math.pow(k, 0.3), 0.3, p); sndRings(o, [[176, 70, 0.06], [415, 40, 0.05], [910, 22, 0.045]], 1, 0.4);
            return o;
        },
        // The cue: a soft tip pushes for over a millisecond, and the shaft answers.
        strike(k, p) {
            const o = sndNew(150);
            sndPush(o, 1.45 / p * Math.pow(k, -0.12), 0.95, 0.3); sndPush(o, 0.42, 0.34 * k, 0.6);
            sndRings(o, [[228, 85, 0.2], [545, 60, 0.27], [1130, 40, 0.25], [1950, 25, 0.16], [3200, 14, 0.1]], 1, 0.3, p);
            sndHiss(o, 2500, 9000, 3, 0.4 * k + 0.05, 0.2); sndHiss(o, 200, 1000, 80, 0.05, 4);
            return o;
        },
        // Rubber, and the wood behind it.
        cushion(k) { const o = sndNew(190); sndPush(o, 6.2 * Math.pow(k, -0.08), 0.85, 0); sndRings(o, [[94, 120, 0.26], [143, 95, 0.32], [238, 66, 0.3], [402, 42, 0.2], [760, 18, 0.08]], 1, 0); sndHiss(o, 500, 2800, 24, 0.22 * k, 0.5); return o; },
        // In the jaws: off one side, then the other.
        jaw(k) {
            const o = sndNew(260);
            [0, 44 * sndVary(0.2), 92 * sndVary(0.2)].forEach((t, i) => { const a = [1, 0.62, 0.36][i]; sndPush(o, 1.7, 0.8 * a, t); sndRings(o, [[305, 60, 0.3], [700, 30, 0.26], [1500, 14, 0.15]], a, t, 1 + 0.04 * i); sndHiss(o, 900, 5000, 5, 0.3 * k * a, t); });
            return o;
        },
        // Down: onto the leather, a bounce, then along the return under the table to the balls already there. Snooker's hangs in a net.
        pocket(k, p) {
            const net = p > 1, o = sndNew(net ? 700 : 1250), end = net ? 330 : 860 * sndVary(0.15);
            [[62, 1], [148 * sndVary(0.1), 0.4]].forEach(([t, a]) => { sndPush(o, net ? 9 : 5, 0.8 * a, t); sndRings(o, net ? [[88, 130, 0.4], [170, 80, 0.3], [420, 30, 0.08]] : [[116, 130, 0.5], [204, 95, 0.4], [342, 60, 0.26], [610, 30, 0.12]], a, t); sndHiss(o, 200, 1400, 60, 0.35 * a, t); });
            sndHiss(o, 60, net ? 300 : 340, end - 190, 0.42, 190, true);
            if (!net) for (let t = 230; t < end - 40; t += 62 * sndVary(0.3)) sndRings(o, [[150, 40, 0.07], [310, 22, 0.05]], sndVary(0.5), t);
            const c = SND_MAKE.clack(0.12, p); sndMix(o, c, 0.4, end); sndRings(o, [[160, 80, 0.1], [370, 45, 0.06]], 1, end);
            return o;
        },
        // Chalk on the tip; a ball put down on the cloth; the balls gathered in the triangle.
        chalk() { const o = sndNew(620); [0, 190, 360].forEach((t, i) => sndHiss(o, 2300 + 300 * i, 7500, 130 * sndVary(0.15), 0.5, t * sndVary(0.06), true)); return o; },
        place(k, p) { const o = sndNew(140); sndPush(o, 7, 0.5, 0); sndRings(o, [[128, 90, 0.4], [250, 50, 0.2], [900, 12, 0.05]], 1, 0, p); return o; },
        rack(k, p) {
            const o = sndNew(1000);
            sndHiss(o, 150, 700, 430, 0.2, 0, true); sndHiss(o, 150, 600, 260, 0.2, 520, true);
            for (let i = 0; i < 15; i++) sndMix(o, SND_MAKE.clack(0.03 + 0.1 * Math.random(), p), 0.16 + 0.2 * Math.random(), i < 9 ? 60 + 400 * Math.random() : 690 + 45 * Math.random());
            sndRings(o, [[120, 110, 0.12], [260, 60, 0.08]], 1, 720);
            return o;
        },
        // The house: a double knock for a foul, a wooden tick for the clock, hands for a win.
        foul() { const o = sndNew(420); [0, 150].forEach((t, i) => { sndPush(o, 2.6, 0.5, t); sndRings(o, [[196, 150, 0.5], [392, 80, 0.22], [640, 40, 0.12]], 1, t, i ? 0.84 : 1); }); return o; },
        clock(k) { const o = sndNew(90); sndPush(o, 0.32, 0.6, 0); sndRings(o, [[2300, 18, 0.4], [1460, 28, 0.32], [690, 40, 0.16]], 1, 0, k >= 1 ? 1.18 : 1); return o; },
        win: () => sndHands(260, 2.8), century: () => sndHands(380, 3.6), champion: () => sndHands(900, 6),
        lose() { const o = sndNew(1900); [[0, 220], [340, 185]].forEach(([t, f]) => sndRings(o, [[f, 1300, 0.4], [2 * f, 700, 0.12], [3.01 * f, 380, 0.05]], 1, t)); return o; }
    };
    // Applause: single hands, each its own pitch and place, thick at first and thinning; a few glasses.
    function sndHands(n, secs) {
        const L = sndNew(secs * 1000), R = sndNew(secs * 1000);
        for (let i = 0; i < n; i++) {
            const t = secs * 1000 * Math.pow(Math.random(), 1.6) * 0.92 + 40, side = Math.random(), a = (0.25 + 0.5 * Math.random()) * Math.min(1, t / 260), lo = 450 + 500 * Math.random();
            const one = sndNew(16); sndHiss(one, lo, lo * 1.8, 13, 3 * a, 0); sndPush(one, 0.9, 0.25 * a, 0);
            sndMix(L, one, 1 - 0.75 * side, t); sndMix(R, one, 0.25 + 0.75 * side, t + 0.3 * (side - 0.5));
        }
        return [L, R];
    }
    // How loud each is at its hardest, and how much of the room it wakes.
    const SND_LEVEL = { clack: [0.95, 0.55], strike: [0.62, 0.45], cushion: [0.36, 0.5], jaw: [0.46, 0.55], pocket: [0.55, 0.5], chalk: [0.14, 0.4], place: [0.22, 0.4], rack: [0.4, 0.5], foul: [0.3, 0.6], clock: [0.16, 0.5], win: [0.32, 0.9], century: [0.36, 0.9], champion: [0.4, 1], lose: [0.16, 0.9] };
    const SND_HITS = ['clack', 'strike', 'cushion', 'jaw'];
    // Those that come many a second are made this many times, then taken in turn.
    const SND_KEEP = {};
    function sndTake(name, k, p) {
        const n = SND_KEEP[name]; if (!n) return SND_MAKE[name](k, p);
        const a = sndS.kept[name + k] || (sndS.kept[name + k] = []); if (a.length < n) a.push(SND_MAKE[name](k, p)); else a.unshift(a.pop());
        return a[a.length < n ? a.length - 1 : 0];
    }
    // Answers whether it knows the sound; the host's own bank plays the rest.
    function sndPlay(name, k, game, w) {
        if (!SND_MAKE[name] || !SND_LEVEL[name]) return false;
        if (!sndDesk()) return true;
        k = Math.max(0.02, Math.min(1, k === undefined ? 1 : k));
        const [vol, wet] = SND_LEVEL[name];
        sndVoice(sndTake(name, k, game === 'snooker' ? 1.1 : 1), vol * (SND_HITS.indexOf(name) >= 0 ? Math.pow(k, 1.15) : 1), Object.assign({ wet }, w));
        if (sndS.scene && !sndS.loop) sndTune();
        return true;
    }

    // ── What goes on: rolling, and the room ───────────────────────────
    // v: how much is rolling, 0–1; call it every frame, 0 when all is still.
    function sndRoll(v) {
        if (!sndS.roll && !(v > 0.01)) return;
        const ac = sndDesk(); if (!ac) { if (sndS.roll) { try { sndS.roll.s.stop(); } catch (_) {} sndS.roll = null; } return; }
        if (!sndS.roll) {
            const o = sndNew(3000), b = ac.createBuffer(1, o.length, ac.sampleRate), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
            sndHiss(o, 45, 900, 6000, 1, 0); const n = o.length, e = Math.round(0.2 * ac.sampleRate), base = i => Math.exp(5 * i / (2 * n));
            for (let i = 0; i < n; i++) o[i] *= base(i); for (let i = 0; i < e; i++) o[i] = o[i] * i / e + o[n - e + i] * (1 - i / e);
            b.copyToChannel(o.subarray(0, n - e), 0); s.buffer = b; s.loop = true; s.loopEnd = (n - e) / ac.sampleRate; f.type = 'lowpass'; g.gain.value = 0;
            s.connect(f); f.connect(g); g.connect(sndS.lim); s.start(); sndS.roll = { f, g, s };
        }
        v = Math.min(1, v); sndS.roll.g.gain.setTargetAtTime(0.34 * Math.pow(v, 1.3), ac.currentTime, 0.05); sndS.roll.f.frequency.setTargetAtTime(110 + 520 * v, ac.currentTime, 0.05);
    }
    // name: the room the game is in, '' to leave it.
    function sndScene(name) {
        const S = sndS;
        if (name && !S.hooked && typeof document === 'object') { S.hooked = true; document.addEventListener('visibilitychange', () => { if (!S.ac) return; if (document.hidden) S.ac.suspend(); else if (S.scene) S.ac.resume(); }); }
        S.scene = name;
        if (!name) sndRoll(0);
        sndTune();
    }
    // The room's loop on or off, as the scene and ⚙️ (Game Sounds, Room Sounds) have it. Made once, off the page's thread; it fades in and out.
    function sndTune() {
        const S = sndS, name = S.scene, on = !!name && !!SND_LOOPS[name] && typeof OfflineAudioContext === 'function' && userPreferences.gameAmbience !== 'off' && !!sndDesk();
        if (S.loop && (!on || S.loop.name !== name)) { const { g, s } = S.loop, t = S.ac.currentTime; g.gain.setTargetAtTime(0, t, 0.25); try { s.stop(t + 1.5); } catch (_) {} S.loop = null; }
        if (!on || S.loop || S.making === name) return;
        S.making = name;
        Promise.resolve(S.loops[name] || SND_LOOPS[name]()).then(b => {
            S.loops[name] = b; S.making = '';
            if (S.scene !== name || S.loop || userPreferences.gameAmbience === 'off' || !sndDesk()) return;
            const ac = S.ac, s = ac.createBufferSource(), g = ac.createGain();
            s.buffer = b; s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(1, ac.currentTime, 1.2); s.connect(g); g.connect(S.lim); s.start(); S.loop = { s, g, name };
        }).catch(() => { S.making = ''; });
    }
    const SND_LOOPS = { pub: sndPub };
    // A bench to record a loop on, off the page's thread. node: a node wired on, its settings made; note: a tone that swells and
    // dies, anything past the end coming round to the start, so the loop has no seam.
    function sndStage(secs, seed, level) {
        const rate = 22050, ac = new OfflineAudioContext(2, secs * rate, rate), rnd = ppRandom(seed), out = ac.createGain(); out.gain.value = level; out.connect(ac.destination);
        const node = (type, set, to) => { const n = ac[type](); Object.keys(set).forEach(k => { if (n[k] instanceof AudioParam) n[k].value = set[k]; else n[k] = set[k]; }); n.connect(to); return n; };
        const note = (type, f, t, len, a, to, f2) => { t %= secs; const g = node('createGain', { gain: 0 }, to), o = node('createOscillator', { type, frequency: f }, g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + len); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); o.start(t); o.stop(t + len + 0.02); };
        return { ac, secs, rate, rnd, out, node, note };
    }
    // An evening in the pub, 32 s: a dozen people talking, a glass now and then, and a trio on the stage playing a slow blues.
    async function sndPub() {
        const { ac, secs, rate, rnd, out, node, note } = sndStage(32, 21, 0.3), beat = 60 / 90, of = a => a[Math.floor(rnd() * a.length)], echo = ac.createConvolver(), dry = node('createGain', { gain: 0.5 }, out), low = node('createBiquadFilter', { type: 'lowpass', frequency: 2100 }, dry);
        const ir = ac.createBuffer(2, rate * 0.7, rate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.exp(-7 * i / d.length); }
        echo.buffer = ir; low.connect(echo); echo.connect(out);
        // Talk: a voice's buzz through three resonances, a new vowel each syllable, phrases with pauses between.
        const vowels = [[700, 1150, 2500], [480, 1800, 2550], [310, 2150, 2800], [520, 900, 2450], [350, 800, 2300], [600, 1400, 2500]];
        for (let v = 0; v < 12; v++) {
            const man = v % 2, f0 = man ? 98 + 34 * rnd() : 178 + 46 * rnd(), pan = node('createStereoPanner', { pan: rnd() * 1.7 - 0.85 }, low), g = node('createGain', { gain: 0 }, pan), src = ac.createOscillator();
            const bands = [0, 1, 2].map(i => { const b = node('createBiquadFilter', { type: 'bandpass', frequency: vowels[0][i], Q: [5, 9, 11][i] }, node('createGain', { gain: [1, 0.55, 0.22][i] }, g)); src.connect(b); return b; });
            src.type = 'sawtooth'; src.frequency.value = f0; src.start();
            const loud = 0.16 + 0.3 * rnd();
            for (let t = 0.2 + 2 * rnd(); t < secs - 1.6;) {
                const words = 4 + Math.floor(rnd() * 11), lift = 0.9 + 0.35 * rnd();
                for (let i = 0; i < words && t < secs - 0.9; i++) {
                    const len = 0.1 + 0.15 * rnd(), w = of(vowels), a = loud * (0.5 + 0.7 * rnd());
                    bands.forEach((b, j) => b.frequency.linearRampToValueAtTime(w[j] * (man ? 1 : 1.13), t + 0.05));
                    src.frequency.linearRampToValueAtTime(f0 * lift * (1.12 - 0.26 * i / words) * (0.94 + 0.12 * rnd()), t + 0.06);
                    g.gain.setTargetAtTime(a, t, 0.018); g.gain.setTargetAtTime(rnd() < 0.25 ? 0 : a * 0.18, t + len, 0.022); t += len + 0.035 + 0.05 * rnd();
                }
                g.gain.setTargetAtTime(0, t, 0.05); t += 0.7 + 3.6 * rnd();
            }
            await new Promise(r => setTimeout(r, 15));    // a voice at a time, or the page hitches
        }
        for (let i = 0; i < 7; i++) { const t = 1.5 + i * 4.3 + 2 * rnd(), f = 2050 + 900 * rnd(), p = node('createStereoPanner', { pan: rnd() * 1.6 - 0.8 }, low); [[1, 0.5, 0.1], [1.63, 0.34, 0.07], [2.71, 0.2, 0.05]].forEach(([k, len, a]) => note('sine', f * k, t, len, a, p)); }
        // Twelve bars in A, slow and swung: bass and brushes, an electric piano on the off-beats.
        const stage = node('createStereoPanner', { pan: -0.15 }, low), A = 55, bars = [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7], walk = [0, 4, 7, 9], hush = ac.createBuffer(1, rate, rate), h = hush.getChannelData(0); for (let i = 0; i < rate; i++) h[i] = rnd() * 2 - 1;
        for (const [bar, deg] of bars.entries()) { await new Promise(r => setTimeout(r, 5)); for (let q = 0; q < 4; q++) {
            const t = (bar * 4 + q) * beat, f = A * Math.pow(2, (deg + walk[bar % 2 ? 3 - q : q]) / 12);
            note('triangle', f, t, beat * 0.9, 0.42, stage); note('sine', f * 2, t, beat * 0.5, 0.08, stage);
            if (q % 2 === 0) note('sine', 105, t, 0.16, 0.5, stage, 44);
            [0, 0.667].forEach((off, i) => { const s = ac.createBufferSource(), e = node('createGain', { gain: 0 }, node('createBiquadFilter', { type: 'highpass', frequency: 1300 }, stage)), at = t + off * beat, len = q % 2 && !i ? 0.17 : 0.06; s.buffer = hush; s.connect(e); e.gain.setValueAtTime(q % 2 && !i ? 0.17 : 0.07, at); e.gain.exponentialRampToValueAtTime(0.001, at + len); s.start(at, rnd() * 0.7, len + 0.02); });
            if (q % 2 && rnd() < 0.85) [4, 10, 14].forEach(n => note('sine', A * 4 * Math.pow(2, (deg + n) / 12), t + 0.667 * beat, 0.9, 0.055, stage));
        } }
        return ac.startRendering();
    }
