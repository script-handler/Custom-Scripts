    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE SOUND (on pool-sound.js)
    // ═══════════════════════════════════════════════════════════════════
    // A shot is a blast, its thump, the slide going back and home, then the hall. What it hits answers in its own voice.
    // The muzzle's wave: a jump, then a fall through zero (Friedlander's curve). ms: how long till zero.
    function sndBlast(o, ms, a, t) { const r = sndS.ac.sampleRate / 1000, i0 = Math.round((t || 0) * r), n = ms * r; for (let i = 0; i < n * 7 && i0 + i < o.length; i++) o[i0 + i] += a * Math.min(1, i / 2) * (1 - i / n) * Math.exp(-1.1 * i / n); }
    // A thump that falls in pitch, from f to g.
    function sndThump(o, f, g, ms, a, t) { const r = sndS.ac.sampleRate, n = ms / 1000 * r, i0 = Math.round((t || 0) / 1000 * r); for (let i = 0, p = 0; i < n && i0 + i < o.length; i++) { p += 6.2832 * (g + (f - g) * Math.exp(-6 * i / n)) / r; o[i0 + i] += a * Math.sin(p) * Math.min(1, i / 40) * Math.exp(-4.5 * i / n); } }
    // Metal parts meeting: a tap and a handful of rings.
    function sndClank(o, a, t, p, ms) { sndPush(o, 0.22, 0.6 * a, t); sndRings(o, [[1720, 1, 0.3], [2660, 0.8, 0.34], [4180, 0.6, 0.26], [6350, 0.4, 0.16]].map(([f, m, v]) => [f, m * (ms || 26), v]), a, t, p); sndHiss(o, 2500, 9000, 6, 0.25 * a, t); }
    const RG_WOOD = [[196, 62, 0.3], [334, 46, 0.34], [618, 30, 0.28], [1130, 16, 0.16], [2050, 8, 0.08]];
    Object.assign(SND_MAKE, {
        pistol() {
            const o = sndNew(420);
            sndBlast(o, 0.62 * sndVary(0.06), 1.5, 0); sndBlast(o, 1.7, 0.6, 0.35); sndThump(o, 230, 62, 150, 1, 0.2); sndHiss(o, 220, 2600, 64, 1.7, 0.1); sndHiss(o, 2500, 9000, 7, 0.7, 0); sndHiss(o, 90, 700, 190, 0.9, 1);
            sndBlast(o, 0.9, -0.34, 8.6 * sndVary(0.1)); sndBlast(o, 1.1, 0.24, 15.5 * sndVary(0.1));    // off the booth's sides
            sndClank(o, 0.1, 22, 0.8, 18); sndClank(o, 0.14, 58 * sndVary(0.05), 1, 26);
            return o;
        },
        smg() {
            const o = sndNew(300);
            sndBlast(o, 0.5 * sndVary(0.08), 1.35, 0); sndBlast(o, 1.3, 0.4, 0.3); sndThump(o, 260 * sndVary(0.05), 84, 85, 0.9, 0.2); sndHiss(o, 320, 3200, 40, 1.4, 0.1); sndHiss(o, 2500, 9000, 5, 0.6, 0); sndHiss(o, 110, 800, 90, 0.7, 1);
            sndClank(o, 0.16, 12, 0.72, 16); sndClank(o, 0.18, 40, 0.86, 18);
            return o;
        },
        // The rifles. The long one cracks: the muzzle, the bullet's own wave after it, then the whole tunnel. The .50 is a door slammed on
        // your chest, its barrel running home behind it.
        bolt() {
            const o = sndNew(900);
            sndBlast(o, 0.5, 1.7, 0); sndBlast(o, 2.6, 0.9, 0.4); sndThump(o, 190, 48, 260, 1.25, 0.3); sndHiss(o, 260, 3400, 90, 2, 0.1); sndHiss(o, 2600, 10000, 10, 1.2, 0); sndHiss(o, 80, 640, 420, 1, 2);
            sndBlast(o, 0.22, -0.7, 5.5); sndHiss(o, 3000, 11000, 16, 0.55, 5.5); sndBlast(o, 1.2, -0.4, 13 * sndVary(0.1)); sndBlast(o, 1.5, 0.28, 24 * sndVary(0.1));
            return o;
        },
        lynx() {
            const o = sndNew(1300);
            sndBlast(o, 0.8, 1.9, 0); sndBlast(o, 4.2, 1.5, 0.5); sndThump(o, 150, 31, 420, 1.8, 0.4); sndThump(o, 74, 28, 620, 0.9, 6); sndHiss(o, 160, 2400, 150, 2.3, 0.1); sndHiss(o, 2200, 9000, 12, 1.1, 0); sndHiss(o, 50, 420, 640, 1.5, 3);
            sndBlast(o, 1.6, -0.6, 11 * sndVary(0.1)); sndBlast(o, 2, 0.4, 21 * sndVary(0.1));
            sndClank(o, 0.3, 74, 0.44, 46); sndPush(o, 3, 0.5, 74); sndClank(o, 0.42, 212 * sndVary(0.04), 0.5, 54); sndPush(o, 2.4, 0.6, 212);
            return o;
        },
        // The bolt by hand: up, back, home, down.
        work() {
            const o = sndNew(760), v = sndVary(0.05);
            sndClank(o, 0.5, 0, 1.15, 16); sndHiss(o, 1300, 6500, 95, 0.4, 70 * v, true); sndClank(o, 0.75, 165 * v, 0.78, 30); sndPush(o, 1.6, 0.4, 165 * v);
            sndHiss(o, 1200, 6000, 105, 0.42, 300 * v, true); sndClank(o, 0.9, 405 * v, 0.7, 30); sndPush(o, 2, 0.5, 405 * v); sndClank(o, 0.6, 505 * v, 1.05, 22);
            return o;
        },
        // A gun lifted off the bench. A breath: 1 in, less let go, between them let go because you had to.
        pick() { const o = sndNew(420); sndThump(o, 170, 90, 60, 0.4, 0); sndClank(o, 0.35, 14, 0.7, 26); sndHiss(o, 500, 3000, 190, 0.4, 60, true); sndClank(o, 0.22, 250, 0.9, 18); return o; },
        breath(k) { const o = sndNew(k > 0.9 ? 520 : 760), n = k > 0.9 ? 460 : k > 0.5 ? 720 : 520; sndHiss(o, k > 0.9 ? 900 : 500, k > 0.9 ? 3600 : 2300, n, k > 0.5 ? 0.9 : 0.55, 0, true); return o; },
        // The case on the concrete, off to the right, a few bounces. A rifle's is bigger and lower.
        brass(k) { const o = sndNew(k > 0.5 ? 520 : 900), p = sndVary(0.08) * (k > 0.5 ? 1 : 0.56), z = k > 0.5 ? 1 : 1.5; [0, 118, 201, 256, 292].map(t => t * z).forEach((t, i) => { const a = Math.pow(0.62, i) * sndVary(0.25); sndRings(o, [[4820, 74, 0.4], [7350, 48, 0.3], [9900, 30, 0.2], [2900, 26, 0.1]], a, t * sndVary(0.05), p); sndPush(o, 0.12, 0.3 * a, t); }); return o; },
        // What a bullet meets: a painted board (and the head's steel plate), plywood, a drum, concrete.
        board(k) { const o = sndNew(k > 0.9 ? 700 : 300); sndPush(o, 0.5, 0.8, 0); sndRings(o, RG_WOOD, 1.1, 0, 1.25); sndHiss(o, 900, 6000, 14, 0.7, 0); if (k > 0.9) sndRings(o, [[1244, 520, 0.2], [2489, 360, 0.24], [3380, 260, 0.13], [5230, 150, 0.08]], 1, 0.6); return o; },
        ply() { const o = sndNew(280); sndPush(o, 1, 0.75, 0); sndRings(o, RG_WOOD, 1.2, 0); sndHiss(o, 400, 2800, 26, 0.8, 0); sndHiss(o, 1200, 5000, 90, 0.12, 18); return o; },
        drum() { const o = sndNew(900); sndPush(o, 0.3, 0.8, 0); sndRings(o, [[148, 420, 0.4], [392, 380, 0.3], [731, 460, 0.3], [1318, 320, 0.24], [2210, 210, 0.18], [3620, 120, 0.12]], 1, 0); sndHiss(o, 2000, 9000, 10, 0.6, 0); return o; },
        stone(k) {
            const o = sndNew(460); sndPush(o, 0.25, 0.9, 0); sndHiss(o, 1200, 9000, 16, 1.3, 0); sndHiss(o, 700, 4000, 120, 0.2, 10);
            // One in a few sings off across the hall.
            if (k > 0.7) { const r = sndS.ac.sampleRate, n = 0.36 * r; for (let i = 0, p = 0; i < n; i++) { const t = i / n; p += 6.2832 * (3300 - 1900 * t + 60 * Math.sin(80 * t)) / r; o[i + 300] += 0.16 * Math.sin(p) * Math.pow(1 - t, 2) * Math.min(1, t * 20); } }
            return o;
        },
        // A board swinging up on its spring, or knocked flat.
        popup() { const o = sndNew(300); sndHiss(o, 500, 3600, 90, 0.4, 0, true); sndRings(o, RG_WOOD, 0.8, 92, 0.9); sndClank(o, 0.22, 92, 0.6, 30); return o; },
        // Boots on concrete, walking to running.
        step(k) { const o = sndNew(150); sndThump(o, 120, 58, 60, 0.9, 0); sndHiss(o, 200, 1500, 44, 0.6 + 0.5 * k, 1); sndHiss(o, 700, 3200, 46, 0.2 * k, 26); return o; },
        // Off your feet: the push off, boots coming down, a hand on the wall and over it (k: 1 a drum), a roll right over. The knife: out
        // and across, then what it meets (1 a board, 0 steel, between them a wall).
        jump() { const o = sndNew(240); sndHiss(o, 260, 1700, 60, 0.7, 0); sndThump(o, 110, 62, 50, 0.6, 0); sndHiss(o, 900, 4200, 150, 0.3, 40, true); return o; },
        land(k) { const o = sndNew(300); [0, 24 * sndVary(0.3)].forEach((t, i) => { sndThump(o, 134, 46, 90 + 40 * k, (0.7 + 0.6 * k) * (i ? 0.7 : 1), t); sndHiss(o, 200, 1900, 60, 0.3 + 0.7 * k, t + 1); }); sndHiss(o, 700, 3400, 100, 0.24, 40, true); return o; },
        vault(k) { const o = sndNew(k > 0.9 ? 700 : 420); sndPush(o, 0.9, 0.8, 0); sndHiss(o, 600, 4000, 16, 0.8, 0); if (k > 0.9) sndRings(o, [[148, 300, 0.3], [392, 220, 0.2], [731, 200, 0.14], [1318, 120, 0.08]], 0.8, 0); else sndRings(o, RG_WOOD, 0.8, 0, 1.1); sndHiss(o, 700, 3800, 260, 0.4, 50, true); return o; },
        duck() { const o = sndNew(220); sndHiss(o, 450, 3000, 190, 0.8, 0, true); sndHiss(o, 160, 900, 90, 0.4, 70, true); return o; },
        roll() { const o = sndNew(780); sndHiss(o, 420, 3000, 600, 0.55, 0, true); [[90, 0.7], [270, 1], [430, 0.8], [600, 0.7]].forEach(([t, a]) => { sndThump(o, 112, 48, 95, a, t * sndVary(0.08)); sndHiss(o, 160, 1300, 70, 0.6 * a, t); }); return o; },
        swing() { const o = sndNew(420); sndRings(o, [[5150, 130, 0.09], [7720, 90, 0.07], [10300, 50, 0.04]], 1, 26); sndHiss(o, 2600, 9000, 60, 0.35, 10, true); sndHiss(o, 420, 2300, 150, 1.5, 84, true); sndHiss(o, 1900, 8000, 104, 0.9, 112, true); return o; },
        slash(k) { const o = sndNew(420), wood = k > 0.1; sndPush(o, 0.7, 1, 0); sndHiss(o, 1500, 9000, 34, 1.7, 0); sndHiss(o, 700, 5200, 120, 0.7, 6, true); if (wood) { sndThump(o, 210, 82, 70, 0.8, 0); sndRings(o, RG_WOOD, 0.5 + 0.5 * k, 0, 1.12); } else sndRings(o, [[3350, 190, 0.2], [5240, 130, 0.2], [8100, 80, 0.14]], 1.1, 0); return o; },
        // The magazine out, the new one home, the slide let go. k: 1 the pistol, less the longer and heavier the gun.
        reload(k) {
            const s = k > 0.9 ? 1 : k > 0.4 ? 1.36 : k > 0.2 ? 2 : 2.4, o = sndNew(1300 * s);
            sndClank(o, 0.35, 70 * s, 1.1, 14); sndHiss(o, 1500, 6000, 120, 0.3, 90 * s, true); sndThump(o, 210, 130, 40, 0.3, 560 * s); sndHiss(o, 1200, 5000, 90, 0.28, 600 * s, true); sndClank(o, 0.8, 690 * s, 0.62, 30); sndPush(o, 2.4, 0.5, 690 * s);
            sndClank(o, 0.5, 1000 * s, 0.8, 24); sndHiss(o, 1500, 7000, 40, 0.4, 1000 * s); sndClank(o, 1, 1060 * s, 0.92, 40); sndPush(o, 1.3, 0.5, 1060 * s);
            return o;
        },
        dry() { const o = sndNew(60); sndClank(o, 0.7, 0, 1.3, 9); return o; },
        // The shot timer: a piezo's beep, long for the start and the end.
        timer(k) { const ms = k > 0.9 ? 420 : 110, o = sndNew(ms + 20), r = sndS.ac.sampleRate, n = ms / 1000 * r; for (let i = 0; i < n; i++) { const a = Math.min(1, i / 90, (n - i) / 200), p = 6.2832 * 2080 * i / r; o[i] = a * (0.5 * Math.sin(p) + 0.2 * Math.sin(3 * p) + 0.09 * Math.sin(5 * p)); } return o; },
        nope() { const o = sndNew(420), r = sndS.ac.sampleRate, n = 0.36 * r; for (let i = 0; i < n; i++) { const p = 6.2832 * 138 * i / r; o[i] = Math.min(1, i / 200, (n - i) / 600) * (0.4 * Math.sin(p) + 0.26 * Math.sin(2.02 * p) + 0.22 * Math.sin(3 * p) + 0.13 * Math.sin(5.03 * p)); } return o; },
        // The bell on the wall: struck once for each medal's step.
        bell(k) { const o = sndNew(2600), n = Math.max(1, Math.round(k * 3)); for (let i = 0; i < n; i++) { sndPush(o, 0.5, 0.4, i * 260); sndRings(o, [[587, 2200, 0.3], [1180, 1500, 0.26], [1764, 1000, 0.18], [2950, 600, 0.12], [4400, 260, 0.08]], 0.9, i * 260, 1 + i * 0.122); } return o; }
    });
    Object.assign(SND_LEVEL, { pistol: [1.05, 0.8], smg: [0.8, 0.55], bolt: [1.1, 0.95], lynx: [1.25, 1], work: [0.3, 0.4], pick: [0.24, 0.4], breath: [0.07, 0.1], brass: [0.05, 0.5], board: [0.5, 0.6], ply: [0.4, 0.6], drum: [0.42, 0.7], stone: [0.34, 0.7], popup: [0.3, 0.6], step: [0.16, 0.45], jump: [0.17, 0.4], land: [0.13, 0.5], vault: [0.26, 0.5], duck: [0.1, 0.3], roll: [0.19, 0.45], swing: [0.2, 0.3], slash: [0.34, 0.6], reload: [0.26, 0.3], dry: [0.2, 0.3], timer: [0.13, 0.8], nope: [0.26, 0.6], bell: [0.26, 0.9] });
    Object.assign(SND_KEEP, { smg: 6, brass: 5, step: 5 });
    SND_LOOPS.range = rgHall; SND_LOOPS.tunnel = () => rgHall(true);
    SND_ROOMS.tunnel = { size: [15, 118, 6], low: 2.9, high: 1.1, wet: 0.85 };
    // The hall, 24 s: air in the ducts, a lamp's hum, other lanes a wall away, and somebody's radio on a shelf: a slow synth
    // bass, a drum machine, three chords. The tunnel (bare) has only the air, stronger, and water dripping somewhere down it.
    async function rgHall(bare) {
        const { ac, secs, rnd, node, note, out } = sndStage(24, 77, 0.5), beat = 0.5;
        const air = ac.createBuffer(1, 5 * ac.sampleRate, ac.sampleRate), d = air.getChannelData(0), n = d.length, e = 8000; for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1; for (let i = 0; i < e; i++) d[i] = d[i] * i / e + d[n - e + i] * (1 - i / e);
        const blow = (type, f, q, a) => { const s = ac.createBufferSource(); s.buffer = air; s.loop = true; s.loopEnd = (n - e) / ac.sampleRate; s.connect(node('createBiquadFilter', { type, frequency: f, Q: q }, node('createGain', { gain: a }, out))); s.start(); };
        blow('lowpass', bare ? 130 : 170, 0.5, bare ? 0.34 : 0.2); blow('bandpass', bare ? 300 : 420, 0.6, bare ? 0.06 : 0.035); [100, 200, 300].forEach((f, i) => { const o = node('createOscillator', { frequency: f }, node('createGain', { gain: [0.012, 0.008, 0.004][i] }, out)); o.start(); });
        await new Promise(r => setTimeout(r, 15));
        if (bare) { [1.3, 4.9, 5.35, 9.8, 13.1, 16.4, 16.9, 21.2].forEach((t, i) => { const p = node('createStereoPanner', { pan: i % 2 ? 0.5 : -0.4 }, out); [0, 0.21, 0.43].forEach((d, j) => note('sine', 1500 + 240 * (i % 3), t + d, 0.11, 0.05 / (1 + 2 * j), p, 2300 + 200 * (i % 3))); }); return ac.startRendering(); }
        // Next door: a string of shots, all low end and echo.
        const wall = node('createBiquadFilter', { type: 'lowpass', frequency: 330 }, node('createStereoPanner', { pan: 0.55 }, out));
        [2.1, 2.5, 2.95, 9.4, 9.75, 10.2, 10.5, 17.3, 18.1, 18.4].forEach(t => { note('sine', 120, t, 0.28, 0.32, wall, 46); note('triangle', 82, t + 0.05, 0.5, 0.1, wall, 40); });
        // The radio: a small speaker, so no lows and no highs.
        const tin = node('createBiquadFilter', { type: 'highpass', frequency: 260 }, node('createBiquadFilter', { type: 'lowpass', frequency: 2600 }, node('createStereoPanner', { pan: -0.6 }, node('createGain', { gain: 0.46 }, out))));
        const bars = [[0, [0, 3, 7]], [0, [0, 3, 7]], [-4, [0, 4, 7]], [-2, [0, 4, 7]]], hz = s => 110 * Math.pow(2, s / 12);
        for (let b = 0; b < secs / (4 * beat); b++) {
            const [root, chord] = bars[b % 4], t0 = b * 4 * beat;
            for (let i = 0; i < 8; i++) note('sawtooth', hz(root + (i % 4 === 3 ? 12 : 0)), t0 + i * beat / 2, 0.2, 0.2, tin);
            chord.forEach(c => note('sawtooth', hz(root + c + 24), t0, 4 * beat, 0.03, tin)); if (b % 2) [12, 10, 7].forEach((c, i) => note('square', hz(root + c + 24), t0 + (2 + i * 0.75) * beat, 0.4, 0.045, tin));
            for (let q = 0; q < 4; q++) { note('sine', 150, t0 + q * beat, 0.14, q % 2 ? 0 : 0.5, tin, 55); const s = ac.createBufferSource(), g = node('createGain', { gain: 0 }, tin), at = t0 + q * beat, len = q % 2 ? 0.16 : 0.04; s.buffer = air; s.connect(g); g.gain.setValueAtTime(q % 2 ? 0.34 : 0.1, at); g.gain.exponentialRampToValueAtTime(0.001, at + len); s.start(at, rnd() * 3, len + 0.02); }
            await new Promise(r => setTimeout(r, 5));
        }
        return ac.startRendering();
    }
