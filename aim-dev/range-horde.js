    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — LAST SHIFT (how the match of range-match.js looks, sounds and reads; an event for RG_MORE)
    // ═══════════════════════════════════════════════════════════════════
    const RG_BLOOD = [0.026, 0.0014, 0.0014], rhClean = () => rgS.set && rgS.set.blood === false, rgSplash = (p, n, s, a = 0.92) => { const S = rgS; if (rhClean()) return; S.holes.push([...rgOff(p, n, n[2] ? 0.014 : 0.034), s, ...RG_BLOOD, a, ...n, 5 + Math.random() * 0.99]); if (S.holes.length > 150) S.holes.shift(); };
    Object.assign(RG_HIT, { stone: RG_HIT.floor, metal: { spark: true, snd: 'sheet' }, pole: { spark: true, snd: 'steel' }, cage: { spark: true, snd: 'steel' }, fence: { spark: true, snd: 'steel' }, step: RG_HIT.floor, heap: RG_HIT.floor, flesh: {}, armour: {} });
    // More than one with a single pull of the trigger.
    const rhVolley = r => { const v = r.volley; if (!v || v.shot !== r.shots || v.told) return; v.told = true; if (v.down > 1) { const pts = 25 * v.down * (v.down - 1); r.score += pts; r.multi = Math.max(r.multi || 0, v.down); rgSay(r, 'multi', { n: v.down, pts }); } };
    // Where the zombies can be met. Alone it is your choice, in a squad the one of the table; the street, if there is no such place here.
    const RH_PLACES = ['town', 'isle'].filter(k => RK_PLACES[k]), rhAt = k => (RH_PLACES.includes(k) ? k : RH_PLACES[0]), rhPlace = () => { const T = rgS.pick === 'squad' && typeof rnNet === 'object' && rnNet.table; return rhAt(T ? T.place : rgS.set && rgS.set.place); };
    RG_MORE.horde = {
        name: 'Last Shift', gun: 'smg', arms: ['smg', 'pistol'], with: 'SMG, pistol, grenades', tag: 'Zombies', par: [40000, 15000, 5000], place: rhPlace, places: RH_PLACES, world: k => RK_PLACES[rhAt(k)].world(), officer: 6, guns: ['smg', 'pistol', 'shotgun', 'rifle'], proud: 0.034,    // proud: how far its house fronts stand before the walls the rules know
        say: 'Aim for the head. The riot officer’s helmet has to go first.', about: 'They come in waves, and ammunition is short. A box waits at a red flare after each wave, but the flare calls them too. From wave 10 there is a way out: leave with a quarter more points, or stay.',
        // What it needs is made on its first visit: a few seconds.
        ready: G => rkReady(G, rhPlace()),
        input(r, inp) {
            if (r.hand !== r.saw) { r.saw = r.hand; r.sawAt = r.t; } const fresh = r.hand && r.t - r.sawAt < 0.8;
            if (r.match && r.hand && typeof inp.arm === 'number') { if (!fresh) rmPick(r, inp.arm); if (!fresh || r.match.players.length > 1) inp.arm = undefined; }
            // Down, or out of it: you can only look. Holding a mate up you stand still.
            r.helps = !!inp.help && r.state === 'up'; if (r.match && (r.state !== 'up' || r.dying)) Object.assign(inp, { f: 0, s: 0, run: false, duck: false, ads: false, fire: false, trig: false, reload: false, jump: false, roll: false, melee: false, nade: false, heal: false, arm: undefined }); else if (r.helps && r.match && r.match.players.some(p => p.by === r.seat && p.state === 'down')) Object.assign(inp, { f: 0, s: 0, fire: false, trig: false, jump: false });
        },
        begin(r) { rmJoin(rmNew(r.w, r.rnd, { officer: r.C.officer }), r); },
        step(r, dt, inp) { rhVolley(r); rmStep(r.match, dt); if (!r.over) { rxHands(r, dt, inp); rxWorld(r.match, dt); } },
        // A bullet goes on through whom it hits, with what its gun leaves it; armour leaves it next to nothing. One pull of the trigger counts once, however many pellets.
        shot(r, o, d, wall, more) {
            const m = r.match, G = r.gun, been = []; let first = null, head = false, left = 1;
            for (let q; left > 0.15 && been.length < 4 && (q = rmShot(m, o, d, wall.d, been));) {
                const steel = q.b.worn && (q.part[4] === 1 || (q.part[4] === 2 && q.b.worn > 1));
                if (!first) { first = q; rgSay(r, more ? 'pellet' : 'shot', { p: q.p, n: d.map(v => -v), kind: steel ? 'armour' : 'flesh', d: q.t }); if (r.landed !== r.shots) { r.landed = r.shots; r.hits++; r.streak++; r.best = Math.max(r.best, r.streak); } }
                if (rmHit(r, m, q, d, r.arm, left)) head = true; been.push(q.b); left *= (G.through || 0) * (steel ? 0.3 : 1);
            }
            if (!first) { if (wall.d < 90) rxShot(r, m, o.map((v, i) => v + d[i] * wall.d), G, wall.d); return null; }
            if (head && r.headed !== r.shots) { r.headed = r.shots; r.heads++; } return { p: first.p, t: first.b, head };
        },
        healed: rmHealed, fell: rmFell,
        blow(r) { const q = r.match && rmCut(r, r.match); if (q) rgSay(r, 'cut', { p: q.p }); return !!q; },
        result(r) { const m = r.match; return { lines: (r.won ? [['Out by the ' + r.w.out.name, '+25%']] : []).concat([['Wave', String(m.wave)], ['Put down', String(r.tally.down)], ['By the head', String(r.tally.heads)]].concat(r.tally.officers ? [['Riot officers', String(r.tally.officers)]] : [], r.tally.bossed ? [['Brutes', String(r.tally.bossed)]] : [], m.players.length > 1 ? [['Picked up', String(r.tally.helped)], ['The squad', m.players.reduce((s, p) => s + p.score, 0).toLocaleString('en-US') + ' pts']] : [])) }; },

        // For the XP and the badges: how far, out by the lift, the most with one blast. B: the bests kept, where the badges can be proved from.
        award(r, B) { const m = r.match, a = { wave: m.wave, won: !!r.won, blast: r.blown || 0, helped: r.tally.helped }; if (a.helped >= 5) B.medic = 1; if (a.won) B.out = 1; if (a.wave >= 15) B.late = 1; if (a.blast >= 6) B.chain = 1; return a; },

        // ── To the eye and the ear ──
        event(e, S) {
            const r = S.run, ear = e.p ? rgEar(e.p) : null; if (rxEvent(e, S) || rlEvent(e, S)) return true;
            if (e.k === 'mate') { rhHeard(S, r, r.match.players[e.seat], e.e); return true; }
            // Whose shot, whose kill: only yours is marked and counted on your screen.
            const mine = e.by === undefined || e.by === r.seat, name = i => (r.match && r.match.players[i] || {}).name || 'A mate';
            if (e.k === 'foe') {
                // A blast of pellets is many hits at once: the first few are shown in full, the rest only bleed.
                S.wet = S.wetAt === r.t ? S.wet + 1 : 1; S.wetAt = r.t; if (S.wet > 6) return true; const loud = S.wet < 4;
                const { p, d, what, b } = e, back = d.map(v => -v), ink = rhClean() ? [0.05, 0.045, 0.04] : RG_BLOOD.map(v => v * 3);
                if (what === 'flesh') {
                    if (mine) S.mark = { t: 0, head: e.head || (S.wet > 1 && S.mark && S.mark.head) }; if (loud) sndPlay('flesh', e.head ? 1 : 0.5, '', ear);
                    rgPuff({ p: rgOff(p, back, 0.03), v: back.map(v => v * 0.7), s: 0.05, grow: 0.7, c: rhClean() ? [0.12, 0.11, 0.10] : [0.16, 0.008, 0.008], a: 0.5, life: 0.32 }); rgPuff({ p: rgOff(p, d, 0.16), v: d.map((v, i) => v * 2.2 + (i === 2 ? 0.4 : 0)), s: 0.05, grow: e.head ? 1.5 : 0.9, c: rhClean() ? [0.10, 0.09, 0.08] : [0.13, 0.006, 0.006], a: 0.45, life: 0.36 });
                    for (let i = 0; i < (e.head ? 14 : 8); i++) rgPuff({ p: rgOff(p, d, 0.1), v: d.map((v, j) => v * (1.2 + 2.6 * Math.random()) + rgRnd(1) + (j === 2 ? 0.9 : 0)), s: 0.008 + 0.014 * Math.random(), c: ink, a: 1, k: 3, g: 9, life: 0.7 });
                    // What went through him lands on the wall behind, or the ground.
                    const w = rgCast(r.w, p, d); if (w.d < 3.4 && w.kind !== 'roof' && w.kind !== 'none') rgSplash(p.map((v, i) => v + d[i] * w.d), w.n, (e.head ? 0.34 : 0.2) * (0.7 + 0.6 * Math.random()), 0.9); else for (let i = 0; i < 2; i++) { const l = 0.4 + 1.3 * Math.random(), x = p[0] + d[0] * l + rgRnd(0.25), y = p[1] + d[1] * l + rgRnd(0.25); rgSplash([x, y, Math.max(0, rgStand(r.w, x, y, p[2], 0)) + 0.006], [0, 0, 1], 0.06 + 0.14 * Math.random()); }
                } else {
                    if (mine) S.mark = { t: 0, steel: true }; sndPlay(what === 'vest' ? 'plate' : what === 'off' ? 'hatoff' : 'steel', 1, '', ear);
                    for (let i = 0; i < (what === 'off' ? 16 : 7); i++) rgPuff({ p: rgOff(p, back, 0.03), v: back.map(v => v * 1.6 * Math.random() + rgRnd(1.8)), s: 0.018, c: what === 'vest' ? [0.5, 0.42, 0.3] : [1, 0.62, 0.24], a: what === 'vest' ? 0.7 : 0, k: what === 'vest' ? 3 : 0, g: 7, life: 0.14 + 0.2 * Math.random() }); if (what !== 'vest') rgPuff({ p: rgOff(p, back, 0.04), s: 0.12, c: [1, 0.75, 0.4], life: 0.06 });
                    if (what === 'off') { if (mine) rgTally('Helmet off', 'white'); sndPlay('snarl', 0.2, '', Object.assign({}, ear, { at: ear.at + 260 })); }
                }
                return true;
            }
            if (e.k === 'multi') { rgTally((['', '', 'Double', 'Triple', 'Quadruple'][e.n] || e.n + ' at once') + '   +' + e.pts, 'gold'); return true; }
            if (e.k === 'down') { if (mine) rgTally('+' + e.pts, e.head || e.b.kind === 'officer' ? 'gold' : 'white'); sndPlay('fall', 1, '', Object.assign(rgEar([e.b.x, e.b.y, 0.3]), { at: 640 })); if (Math.random() < 0.6) sndPlay('groan', 0.1, '', rgEar([e.b.x, e.b.y, 1])); return true; }
            if (e.k === 'groan') { if (ear.far < 0.95) sndPlay('groan', e.deep ? 0.2 : 0.4 + 0.5 * Math.random(), '', ear); return true; }
            if (e.k === 'snarl') { sndPlay('snarl', e.wild ? 1 : 0.6, '', ear); return true; }
            if (e.k === 'thirst') { sndPlay('scream', 1, '', ear); if (e.first) S.say = { text: 'They smell your blood', hot: true, t: 0, life: 2 }; return true; }
            if (e.k === 'scrape') { if (ear.far < 0.8 && !(r.t - S.scrape < 0.14 && r.t >= S.scrape)) { S.scrape = r.t; sndPlay('climb', e.metal ? 1 : 0.05, '', ear); } return true; } if (e.k === 'thump') { if (ear.far < 0.8) sndPlay('land', 0.8, '', ear); return true; }
            if (e.k === 'tink') { sndPlay('steel', 0.2 + 0.1 * Math.min(4, e.v), '', ear); return true; }
            if (e.k === 'cut') { S.jolt = 1; sndPlay('slash', 1); return true; }
            if (e.k === 'fell') { S.hurt = 0.7; S.jolt = 1.4; sndPlay('fall', 1); return true; } if (e.k === 'bitten') { S.hurt = 1; S.jolt = 1.6; S.side = e.side; sndPlay('bitten', 1, '', { pan: 0.4 * e.side }); return true; }
            if (e.k === 'blast') { S.hurt = Math.min(1, 0.3 + e.n / 60); S.side = e.side; return true; }
            if (e.k === 'tear') { rhTear(S, r.match, e); sndPlay(SND_MAKE.tear ? 'tear' : 'flesh', 0.55 + 0.45 * e.f, '', ear); if (mine && e.by === r.seat && e.n < 48 && !e.b.fall) rgTally('Head off', 'gold'); return true; }
            if (e.k === 'gore') { if (rhClean()) return true; for (let i = 0; i < 6; i++) { const l = 0.3 + 1.8 * Math.random(); rgSplash([e.p[0] + e.d[0] * l + rgRnd(0.7), e.p[1] + e.d[1] * l + rgRnd(0.7), Math.max(0, e.p[2] - 1) + 0.012], [0, 0, 1], 0.1 + 0.24 * Math.random()); } for (let i = 0; i < 12; i++) rgPuff({ p: e.p, v: e.d.map((v, j) => v * (1 + 4 * Math.random()) + rgRnd(2) + (j === 2 ? 1.6 : 0)), s: 0.012 + 0.03 * Math.random(), c: RG_BLOOD.map(v => v * 3), a: 1, k: 3, g: 9, life: 0.9 }); sndPlay('flesh', 1, '', ear); return true; }
            if (e.k === 'wave') { S.say = { text: 'Wave ' + e.n, sub: e.all + ' of them' + (e.bosses ? ', ' + (e.bosses > 1 ? e.bosses + ' riot officers' : 'a riot officer') + ' too' : ''), hot: !!e.brute, t: 0, life: 2.6 }; sndPlay('horn', 1); return true; }
            if (e.k === 'clear') { S.say = e.lift ? { text: r.w.out.open, sub: 'Leave with 25% more points, or stay', t: 0, life: 4 } : { text: r.w.out.clear, sub: 'Take a card. Ammunition at the red flare', t: 0, life: 2.8 }; if (e.lift) sndPlay('lift', 1, '', rgEar([...r.w.out.at, 1])); return true; }
            if (e.k === 'brute') { S.say = { text: 'The brute', sub: 'Step aside when he charges', hot: true, t: 0, life: 2.6 }; sndPlay('roar', 0.7, '', ear); return true; }
            if (e.k === 'roar') { sndPlay('roar', 1, '', ear); return true; }
            if (e.k === 'crash') { S.jolt = Math.max(S.jolt || 0, 1.2 * (1 - ear.far)); sndPlay('crash', 1, '', ear); for (let i = 0; i < 10; i++) rgPuff({ p: e.p, v: [rgRnd(1.6), rgRnd(1.6), 1.2 * Math.random()], s: 0.12, grow: 1.1, c: [0.2, 0.18, 0.16], a: 0.4, k: 2, life: 0.8 }); return true; }
            if (e.k === 'card') { S.say = { text: e.name, t: 0, life: 1.4 }; sndPlay('gear', 1); return true; } if (e.k === 'deal') { sndPlay('shuffle', 1); return true; } if (e.k === 'nocard') { sndPlay('refuse', 1); return true; }
            if (e.k === 'spare') { S.hurt = 1; S.jolt = 1.6; S.say = { text: 'Second wind', sub: 'That was the only one', hot: true, t: 0, life: 2 }; sndPlay('heart', 1); return true; }
            if (e.k === 'out') { S.say = { text: 'You made it out', t: 0, life: 2 }; sndPlay('away', 1); return true; }
            // The squad.
            if (e.k === 'fallen') { const me = e.seat === r.seat; S.say = me ? { text: 'You are down', sub: 'Hold on, a mate can pick you up', hot: true, t: 0, life: 3 } : { text: name(e.seat) + ' is down', sub: 'Hold E beside them for three seconds', hot: true, t: 0, life: 3 }; if (me) { S.fire = S.ads = false; S.hurt = 1; } sndPlay('fall', 1, '', me ? undefined : ear); return true; }
            if (e.k === 'raised') { S.say = { text: e.seat === r.seat ? name(e.by) + ' picked you up' : e.by === r.seat ? 'You picked up ' + name(e.seat) : name(e.seat) + ' is up again', t: 0, life: 2 }; if (mine && e.by === r.seat) rgTally('+100', 'gold'); sndPlay('gear', 0.6); return true; }
            if (e.k === 'lost') { S.say = { text: e.seat === r.seat ? 'You are out' : name(e.seat) + ' is out', sub: 'Back when the wave is over', hot: true, t: 0, life: 3 }; return true; }
            if (e.k === 'back') { if (e.seat === r.seat) S.say = { text: 'You are back', t: 0, life: 1.6 }; return true; }
            if (e.k === 'left') { if (e.seat !== r.seat) S.say = { text: name(e.seat) + (e.won ? ' got out by the ' + r.w.out.name : ' has left'), t: 0, life: 2.4 }; return true; }
            if (e.k === 'overrun') { S.fire = S.ads = false; sndPlay('bitten', 0.5); return true; }
            // No beeps out here: a shift starts with a heavy door, and ends without a bell.
            if (e.k === 'count') { sndPlay('shuffle', 0.4); return true; } if (e.k === 'go') { sndPlay('begin', 1); return true; } if (e.k === 'end') { rgFinish(); return true; }
            return false;
        },
        draw(S, cam, puffs) {
            const r = S.run, G = S.G, m = r.match || rmJoin(Object.assign(rmNew(r.w, r.rnd, { officer: 1 }), { calm: 0 }), r).match; if (!G.body || !G.body.ready || G.at !== rhPlace()) return null;
            // Behind the menu they stand in the street and wait.
            if (S.state === 'menu' && !m.foes.length) { m.wave = 0; rmWave(m); }
            rblEase(G); if (r.dying || r.act && r.act.k === 'dead') { const q = Math.min(1, 1 - (r.dying || 0) / 1.6), e = q * q * (3 - 2 * q); cam.eye[2] += (0.32 - cam.eye[2]) * e; cam.roll = (cam.roll || 0) + 0.9 * e; cam.pitch += 0.25 * e; if (cam.gun) cam.gun.o[2] -= 0.5 * e; }
            S.low = (S.low || 0) + ((r.state === 'down' ? 1 : 0) - (S.low || 0)) * Math.min(1, 5 * (S.spent || 0.016)); if (S.low > 0.01) { cam.eye[2] += (0.52 - cam.eye[2]) * S.low; cam.roll = (cam.roll || 0) + 0.22 * S.low; if (cam.gun) cam.gun.o[2] -= 0.4 * S.low; }
            if (r.state === 'out' || r.state === 'gone') { const q = rhMate(r); cam.gun = null; if (q) { const s = Math.sin(q.yaw), k = Math.cos(q.yaw), at = [q.x - 2.4 * s + 0.6 * k, q.y - 2.4 * k - 0.6 * s, q.z + 1.95], w = rgCast(r.w, [q.x, q.y, q.z + 1.6], pcNorm(pcSub(at, [q.x, q.y, q.z + 1.6]))), u = Math.min(1, (w.d - 0.2) / 2.5); cam.eye = [q.x, q.y, q.z + 1.6].map((v, i) => v + (at[i] - v) * Math.max(0.1, u)); cam.yaw = q.yaw; cam.pitch = (q.pitch || 0) - 0.08; } }
            const mates = m.players.length > 1 && G.squad && G.squad.ready ? m.players.filter(p => p !== r && (p.state === 'up' || p.state === 'down')).map(p => rhFigure(r, p)) : [], list = rmShow(m).concat(rhPieces(S, m, puffs), mates), seen = rblCrowd(G, r.w, list, cam.eye, cam.yaw, cam.focal, S.W, S.H, S.spent || 0.016);
            // Under the dead it spreads.
            if (!rhClean()) m.foes.forEach(b => { if (!b.fall || b.fall.u < 0.8 || b.on !== undefined) return; const z = (b.pool === undefined ? (b.pool = Math.max(0, b.look.z || 0)) : b.pool) + 0.02, s = Math.min(1, b.gone / 5), f = b.fall.way, x = b.x + Math.sin(b.yaw) * f * 0.95, y = b.y + Math.cos(b.yaw) * f * 0.95; if (b.sink && !b.left) { b.left = true; S.holes.push([x, y, z, 0.62, ...RG_BLOOD, 0.9, 0, 0, 1, 6 + (b.id * 0.37) % 0.99]); if (S.holes.length > 150) S.holes.shift(); } if (!b.left) puffs.push([x, y, z, 0.14 + 0.48 * Math.sqrt(s), ...RG_BLOOD, 0.9, 0, 0, 1, 6 + (b.id * 0.37) % 0.99]); });
            // Blood-thirsty eyes glow; crawlers leave a trail.
            m.foes.forEach(b => { const L = b.look; if (b.fall) return; if (b.low && !(L.tilt > 0.1)) { const g = b.trail || (b.trail = [b.x, b.y]); if (!rhClean() && Math.hypot(b.x - g[0], b.y - g[1]) > 0.7) { b.trail = [b.x, b.y]; S.holes.push([b.x - Math.sin(b.yaw) * 0.75, b.y - Math.cos(b.yaw) * 0.75, b.z + 0.016, 0.16 + 0.1 * Math.random(), ...RG_BLOOD, 0.62, 0, 0, 1, 5 + Math.random() * 0.99]); if (S.holes.length > 150) S.holes.shift(); } } if (L.rage < 0.15 || L.x === undefined) return; rbPose(RM_ROW, 0, L); [-1, 1].forEach(s => { const p = rmPut(RB.head, [0.0312 * s, 0.092, 1.6635]); puffs.push([...p, 0.03, 0.9 * L.rage, 0.05 * L.rage, 0.02 * L.rage, 0, 0, 0, 0, 0], [...p, 0.011, 1.6 * L.rage, 0.5 * L.rage, 0.3 * L.rage, 0, 0, 0, 0, 0]); }); });
            if (m.lift && m.calm > 0) r.w.out.lamps.forEach((l, i) => { const g = 0.7 + 0.3 * Math.sin(r.t * 4 + i); puffs.push([...l, 0.42, 0.03 * g, 0.34 * g, 0.12 * g, 0, 0, 0, 0, 0]); });
            if (S.state !== 'menu' && !r.over && !r.dying && r.hp > 0 && r.hp < 40 && r.t > (S.beat || 0)) { S.beat = r.t + 0.55 + r.hp / 90; sndPlay('heart', 1 - r.hp / 80); } if (r.t < 1) S.beat = 0;
            rxPaint(S, G, cam, puffs); rlPaint(S, G, cam, puffs); rlHear(S); S.eyes = rsView(cam, S.W, S.H); S.mates = mates; if (mates.length) { cam.things = (cam.things || []).concat(rsThings(mates, cam.eye, G.body.ease)); S.shows = S.eyes; } m.things.forEach(t => { const W = G.hall.wrecked || (G.hall.wrecked = {}); if (!!W[t.i] !== t.gone) { W[t.i] = t.gone; rtWreck(G, t, t.gone); } });
            return (cw, ch, port) => rblDraw(G, seen.length, cw, ch, port);
        },
        // Wave and how many are left above; your health below on the left; red at the edges when it hurts.
        print({ c, u, e, W, H, X, T, top, put, wide, cap }) {
            const S = rgS, r = S.run, m = r.match; if (!m) return; const gone = r.state === 'out' || r.state === 'gone', low = gone ? 0 : r.state === 'down' ? 0.5 + 0.12 * Math.sin(r.t * 4) : r.hp < 35 ? 0.35 + 0.2 * Math.sin(r.t * 7) : 0, a = gone ? 0 : Math.max(S.hurt * 0.75, low, r.dying ? 0.9 : 0);
            rhRed(c, W, H, a);
            const left = m.due + rmLiving(m); if (m.wave) { put('WAVE ' + m.wave, X, top - 18 * u, 17, T.lite); put(m.calm > 0 ? 'Next in ' + Math.ceil(m.calm) : left + ' left', X, top + 12 * u, 27); }
            const boss = m.foes.find(b => b.brute && !b.fall), plate = (x, y, w, h, ink) => { c.fillStyle = ink; c.fillRect(x, y, w, h); };
            if (boss) { const w = Math.min(320 * u, W * 0.5), y = top + 42 * u, q = Math.max(0, Math.min(boss.hp / boss.full, boss.head / boss.heads)); put('THE BRUTE', X, y, 14, T.lite); plate(X - w / 2 - 1, y + 9 * u - 1, w + 2, 6 * u + 2, 'rgba(6,4,10,.6)'); plate(X - w / 2, y + 9 * u, w * q, 6 * u, T.hot); }
            // Which way the lift is, and how far.
            if (m.lift && m.calm > 0) { const L = r.w.lift, dx = (L[0] + L[1]) / 2 - r.x, dy = (L[3] - L[2] > 3.2 ? (L[2] + L[3]) / 2 : L[2] + 0.8) - r.y, a = Math.atan2(Math.sin(Math.atan2(dx, dy) - r.yaw), Math.cos(Math.atan2(dx, dy) - r.yaw)), x = X + Math.max(-1, Math.min(1, a / 0.9)) * Math.min(W * 0.36, 420 * u), y = H * 0.4, s = 8 * u; c.fillStyle = '#7CF0A0'; c.beginPath(); if (Math.abs(a) < 0.9) { c.moveTo(x - s, y - s); c.lineTo(x + s, y - s); c.lineTo(x, y + s * 0.6); } else { const f = Math.sign(a); c.moveTo(x - f * s, y - s); c.lineTo(x - f * s, y + s); c.lineTo(x + f * s, y); } c.fill(); put(r.board > 0 ? r.w.out.leave : r.w.out.name[0].toUpperCase() + r.w.out.name.slice(1) + ' ' + Math.round(Math.hypot(dx, dy)) + ' m', x, y + 24 * u, 15, '#7CF0A0'); }
            const P = { c, u, W, H, X, e, T, put, wide, plate, cap }; S.mapBox = null; if (!gone) { rdPrint(P, r, m); rlPrint(S, r, m, P); } if (S.mates && S.mates.length && !S.keys.list) rsSigns(c, S.mates, S.shows, r.ads, r.t); if (r.hand) rhHand(r, P); else rhTaken(S, r, P);
            if (m.players.length > 1) rhSquad(S, r, m, P); if (S.keys.list) rhKit(r, P, m.players.length > 1 ? H * 0.2 + 40 * u * m.players.length + 72 * u : H * 0.26);
            const s = r.score.toLocaleString('en-US'), k = rgMult(r.streak, 8); put(s, W - e, top - 14 * u, 24, null, 'right'); if (k > 1) put('×' + k, W - e - wide(s, 24) - 10 * u, top - 14 * u, 17, T.lite, 'right');
            if (!gone) rhHealth(r, P);
        }
    };
    // Red at the picture's edges, a 0–1; your health, below on the left.
    function rhRed(c, W, H, a) { if (!(a > 0)) return; const X = W / 2, g = c.createRadialGradient(X, H / 2, Math.min(W, H) * 0.28, X, H / 2, Math.hypot(W, H) * 0.56); g.addColorStop(0, 'rgba(120,0,0,0)'); g.addColorStop(1, 'rgba(120,4,4,' + a.toFixed(3) + ')'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
    function rhHealth(r, P) {
        const { u, H, e, T, put, wide, plate } = P, x = e, y = H - e, w = Math.min(165 * u, P.W * 0.36), h = 7 * u, q = Math.max(0, Math.min(1, r.hp / (r.most || RM_HP))), ink = r.hp < 35 ? T.hot : '#FFFFFF'; put(String(Math.ceil(r.hp)), x, y - 14 * u, 30, ink, 'left'); if (!r.kits || w > wide(String(Math.ceil(r.hp)), 30) + wide('HEALTH', 13) + 64 * u) put('HEALTH', x + wide(String(Math.ceil(r.hp)), 30) + 7 * u, y - 14 * u, 13, null, 'left', 0.75);
        plate(x - 1, y - 6 * u - 1, w + 2, h + 2, 'rgba(6,4,10,.55)'); plate(x, y - 6 * u, w, h, 'rgba(255,255,255,.22)'); plate(x, y - 6 * u, w * q, h, ink);
        // Healing packs and their key; it beats when you need one.
        if (r.kits) { const c = P.c, n = r.kits.n, k = String(n), low = n > 0 && r.hp < 45 && !r.mend; let X = x + w; put(k, X, y - 14 * u, 16, null, 'right', n ? 0.95 : 0.4); X -= wide(k, 16) + 11 * u; c.globalAlpha = n ? 1 : 0.35; rdCross(c, X, y - 19.5 * u, 13 * u); X -= 33 * u; c.globalAlpha = !n ? 0.3 : low ? 0.75 + 0.25 * Math.sin(r.t * 8) : 0.75; P.cap('H', X, y - 14 * u, 12); c.globalAlpha = 1; }
    }
    // ── What comes off ────────────────────────────────────────────────
    // A limb or a head as it was at that moment: the same body once more, of which only those bones are left (gone() in range-body.js). It flies the way of the blow, tumbles, drops, lies
    // there for a few seconds and sinks away. Two points on a rod: its joint and its tip.
    const RH_LIE = 4.6, RH_TIP = { 5: [0, 0.02, 1.77], 8: [0.625, 0.022, 0.95], 14: [0.13, 0.13, 0.04] };
    function rhTear(S, m, e) {
        const b = e.b, L = b && b.look; if (!m || !L || L.x === undefined || !e.n) return; const M = new Float32Array(216), bones = []; for (let i = 0; i < 18; i++) if (e.n >> i & 1) bones.push(i); rbPose(M, 0, L);
        const j = bones[0], end = bones[bones.length - 1], left = (j > 8 && j < 12) || j > 14, far = RH_TIP[left ? end - 3 : end], a = rmPut(j, RB_BONES[j].slice(1), M), z = rmPut(end === 5 ? 4 : end, far ? far.map((v, i) => (i || !left ? v : -v)) : RB_BONES[end + 1].slice(1), M), c = a.map((v, i) => (v + z[i]) / 2);
        for (let i = 0; i < 216; i += 12) for (let k = 0; k < 3; k++) M[i + k * 4 + 3] -= c[k];
        const f = e.f, head = j < 6, v = [0, 1].map(i => e.d[i] * (0.6 + 4.2 * f) + rgRnd(0.5)).concat(0.8 + 2.6 * f + Math.random() * (head ? 1.2 : 0.6)), w = [0, 0, 0].map(() => rgRnd(0.5 + 2.4 * f));
        const l = m.parts || (m.parts = []); l.push({ M, j, l: Math.hypot(...pcSub(z, a)), r: head ? 0.095 : j < 12 ? 0.042 : 0.062, p: [a, z], v: [v.map((q, i) => q - w[i]), v.map((q, i) => q + w[i])], R: [1, 0, 0, 0, 1, 0, 0, 0, 1], roll: rgRnd(9), t: 0, still: 0, down: false, look: { part: null, lost: 262143 & ~e.n, skin: L.skin, dye: L.dye, legs: L.legs, worn: L.worn ? 1 : 0, cuts: L.cuts } }); if (l.length > (S.G.body.ease ? 5 : 9)) l.shift();
        const s = m.spurts || (m.spurts = []); s.push({ b, j, t: 0, next: 0, k: head ? 1.4 : j % 3 ? 0.8 : 1.1 }); if (s.length > 6) s.shift(); if (rhClean()) return;
        for (let i = 0; i < 9 + 9 * f; i++) rgPuff({ p: rgOff(a, e.d, 0.02, 0.05), v: e.d.map((q, k) => q * (0.8 + 3.4 * f * Math.random()) + rgRnd(1.3) + (k === 2 ? 1.2 : 0)), s: 0.01 + 0.024 * Math.random(), c: RG_BLOOD.map(q => q * 3), a: 1, k: 3, g: 9, life: 0.8 }); rgPuff({ p: a, v: e.d.map(q => q * 0.8), s: 0.08, grow: 1.1, c: [0.13, 0.006, 0.006], a: 0.5, life: 0.34 });
    }
    // On by a picture, in the match's own time. Answers them as rblCrowd wants them.
    function rhPieces(S, m, puffs) {
        const w = S.run.w, now = m.t + (m.acc || 0), dt = Math.max(0, Math.min(0.1, now - (m.drawn === undefined ? now : m.drawn))), red = RG_BLOOD.map(q => q * 3), wet = !rhClean(); m.drawn = now; if (m.spurts) m.spurts = m.spurts.filter(q => (q.t += dt) < 2.6 && q.b.look.x !== undefined);
        // The stump, in beats that get weaker.
        if (wet && dt) (m.spurts || []).forEach(q => {
            const beat = Math.pow(Math.max(0, Math.sin(9.5 * q.t + 1.2)), 2) * Math.exp(-0.9 * q.t) * q.k, on = RB_BONES[q.j][0]; if (beat < 0.12) return; rbPose(RM_ROW, 0, q.b.look); const p = rmPut(on, RB_BONES[q.j].slice(1)), d = pcNorm(pcSub(p, rmPut(on, RB_BONES[on].slice(1))));
            for (let i = 0; i < 3; i++) if (Math.random() < 60 * dt * beat) rgPuff({ p: rgOff(p, d, 0.02, 0.012), v: d.map((v, k) => v * (0.5 + 2.1 * beat) + rgRnd(0.28) + (k === 2 ? 0.7 * beat : 0)), s: 0.009 + 0.016 * Math.random(), c: red, a: 1, k: 3, g: 9, life: 0.85 });
            if (q.t > q.next) { q.next = q.t + 0.2; const l = 0.15 + 0.7 * beat * Math.random(); rgSplash([p[0] + d[0] * l + rgRnd(0.2), p[1] + d[1] * l + rgRnd(0.2), Math.max(0, rgTop(w, p[0], p[1], p[2])) + 0.007], [0, 0, 1], 0.05 + 0.1 * Math.random(), 0.85); }
        });
        m.parts = (m.parts || []).filter(q => (q.t += dt) < RH_LIE + 0.9);
        return m.parts.map(q => {
            const n = Math.ceil(dt * 100), h = dt / Math.max(1, n);
            for (let s = 0; s < n && q.still < 0.3; s++) {
                const was = pcNorm(pcSub(q.p[1], q.p[0])), old = q.p.map(p => p.slice()); let on = 0, wall = 0; q.p.forEach((p, i) => { q.v[i][2] -= 9.8 * h; for (let k = 0; k < 3; k++) p[k] += q.v[i][k] * h; });
                for (let i = 0; i < 2; i++) { const u = pcSub(q.p[1], q.p[0]), l = Math.hypot(...u) || 1e-6, g = (l - q.l) / l / 2; for (let k = 0; k < 3; k++) { q.p[0][k] += u[k] * g; q.p[1][k] -= u[k] * g; } q.p.forEach((p, i) => { const z = rgTop(w, p[0], p[1], old[i][2]); if (z > old[i][2] + 0.25) { p[0] = old[i][0]; p[1] = old[i][1]; wall |= 1 << i; } else if (p[2] < z + q.r) { p[2] = z + q.r; on |= 1 << i; } }); }
                // As fast as they really went; what lands stays down, near enough, and drags.
                let fast = 0; q.p.forEach((p, i) => { const fall = -q.v[i][2], v = p.map((x, k) => (x - old[i][k]) / h); if (on >> i & 1) { const hard = fall > 1.1, k = hard ? 0.5 : Math.exp(-(q.j < 6 ? 3 : 10) * h); v[0] *= k; v[1] *= k; v[2] = hard ? 0.2 * fall : Math.min(0, v[2]); if (hard && !q.down) { q.down = true; sndPlay(SND_MAKE.flop ? 'flop' : 'land', Math.min(1, 0.25 + fall / 6), '', rgEar(p)); if (wet) rgSplash([p[0], p[1], p[2] - q.r + 0.008], [0, 0, 1], 0.1 + 0.14 * Math.random()); } } if (wall >> i & 1) { v[0] = -0.2 * q.v[i][0]; v[1] = -0.2 * q.v[i][1]; } q.v[i] = v; fast = Math.max(fast, Math.hypot(...v)); });
                q.still = on && fast < 0.16 ? q.still + h : 0; q.roll *= on ? Math.exp(-8 * h) : 1;
                // Turned as the rod has turned, and about itself.
                const a = pcNorm(pcSub(q.p[1], q.p[0])), c = pcDot(was, a), x = pcCross(was, a), k = 1 / Math.max(0.02, 1 + c), t = [c + x[0] * x[0] * k, x[0] * x[1] * k - x[2], x[0] * x[2] * k + x[1], x[1] * x[0] * k + x[2], c + x[1] * x[1] * k, x[1] * x[2] * k - x[0], x[2] * x[0] * k - x[1], x[2] * x[1] * k + x[0], c + x[2] * x[2] * k]; q.R = rbMul(t, q.R);
                if (Math.abs(q.roll) > 0.05) { const g = q.roll * h, s = Math.sin(g), o = 1 - Math.cos(g), [X, Y, Z] = a; q.R = rbMul([1 - o + o * X * X, o * X * Y - s * Z, o * X * Z + s * Y, o * X * Y + s * Z, 1 - o + o * Y * Y, o * Y * Z - s * X, o * X * Z - s * Y, o * Y * Z + s * X, 1 - o + o * Z * Z], q.R); }
                if (wet && !q.down && Math.random() < 34 * h) rgPuff({ p: q.p[0].slice(), v: q.v[0].map(v => 0.35 * v + rgRnd(0.3)), s: 0.01 + 0.014 * Math.random(), c: red, a: 1, k: 3, g: 9, life: 0.7 });
            }
            const c = q.p[0].map((v, i) => (v + q.p[1][i]) / 2), sink = pcEase(Math.max(0, Math.min(1, (q.t - RH_LIE) / 0.9)));
            // The puddle it lies in.
            if (wet && q.down && !sink) puffs.push([q.p[0][0], q.p[0][1], rgTop(w, q.p[0][0], q.p[0][1], q.p[0][2]) + 0.016, 0.05 + 0.13 * Math.min(1, q.t / 2.5), ...RG_BLOOD, 0.9, 0, 0, 1, 6 + (q.l * 7.7) % 0.99]);
            return Object.assign(q.look, { x: c[0], y: c[1], z: c[2] - (2.4 * q.r + 0.06) * sink, part: q });
        });
    }
    // A mate as range-squad.js wants him, one object for all his life: it moves him on smoothly from picture to picture.
    function rhFigure(r, p) {
        const q = p.figure || (p.figure = { mate: p.seat }), G = p.gun, k = p.act && p.act.k; return Object.assign(q, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, vx: p.vx, vy: p.vy, duck: p.duck, off: Math.max(0, p.z - Math.max(0, rgStand(r.w, p.x, p.y, p.z + 0.15))), act: k === 'roll' || k === 'vault' || k === 'climb' || k === 'blow' ? p.act : null, arm: p.arm, ads: p.ads, reload: p.reload > 0 ? 1 - p.reload / (p.load ? p.load.T : G.reload) : -1, toss: p.toss,
            kick: Math.max(0, 1 - (r.t - (p.flash === undefined ? -9 : p.flash)) / 0.12), down: p.state === 'down' ? 1 : 0, help: p.helps && p.state === 'up' && (p.open > 0 || r.match.players.some(o => o.state === 'down' && o.by === p.seat)) ? 1 : 0, dead: 0, t: r.t, w: r.w, name: p.name || 'Player', hp: p.hp, most: p.most, bleed: p.bleed, help3: p.help / RM_HELP });
    }
    // What a mate does, heard and seen where he is: his shots with their flash and what they strike, his reloads, his steps. Quieter than yours, so you know which is which.
    function rhHeard(S, r, p, e) {
        if (!p || !e) return; const z = p.z + 1.42 - 0.5 * (p.duck || 0), ear = rgEar([p.x, p.y, z]), at = k => Object.assign({}, ear, { at: (ear.at || 0) + k }), gun = RG_GUNS[p.arm] || RG_GUNS.smg;
        if (e.k === 'shot' || e.k === 'pellet') {
            if (e.k === 'shot') { sndPlay(p.arm, 0.75, '', ear); const s = Math.sin(p.yaw), c = Math.cos(p.yaw), k = Math.cos(p.pitch || 0), held = p.figure && p.figure.held ? rsMuzzle(p.figure) : null, tip = held ? held.p : [p.x + 0.14 * c + 0.85 * s * k, p.y - 0.14 * s + 0.85 * c * k, z + 0.85 * Math.sin(p.pitch || 0)], big = gun.pellets ? 1.5 : 1; p.flash = r.t; p.spot = [p.x, p.y, r.t]; rgPuff({ p: tip, s: 0.2 * big, c: [1, 0.5, 0.14], k: 1, life: 0.06 }); rgPuff({ p: tip, s: 0.1 * big, c: [1, 0.85, 0.5], life: 0.05 }); }
            if (e.kind && e.kind !== 'flesh' && e.kind !== 'armour' && e.p && e.n) { S.near = S.nearAt === r.t ? S.near + 1 : 1; S.nearAt = r.t; if (S.near < 5) rgImpact(e, false); } return;
        }
        const say = { reload: ['mag', 0.5], shell: ['shell', 0.5], arm: ['pick', 0.5], vault: ['vault', 0.5], climb: ['climb', 0.5], land: ['land', 0.4], roll: ['roll', 0.6], swing: ['swing', 0.6], cut: ['slash', 0.7], pin: ['pin', 0.6], toss: ['toss', 0.6], step: ['step', e.run ? 0.7 : 0.3] }[e.k];
        if (say && ear.far < (e.k === 'step' ? 0.35 : 0.8)) sndPlay(SND_MAKE[say[0]] ? say[0] : 'cloth', say[1], '', ear);
    }
    // Whom one who is out watches: a mate who stands, else one who lies there.
    const RH_SEAT = ['#4FA8FF', '#FF9A3D', '#5CE07A', '#B98CFF'], rhMate = r => { const l = r.match.players.filter(p => p !== r && (p.state === 'up' || p.state === 'down')); return l.find(p => p.state === 'up') || l[0] || null; };
    // The squad's part of the screen: everyone's name, health and points on the left; what to do about whoever is down; the whole list while Tab is held.
    function rhSquad(S, r, m, P) {
        const { c, u, W, H, X, e, T, put, wide, plate } = P, all = m.players, up = p => (p.state === 'up' ? Math.max(0, p.hp / p.most) : 0), word = p => (p.state === 'down' ? 'down ' + Math.ceil(p.bleed) : p.state === 'out' ? 'out' : p.state === 'gone' ? (p.won ? 'got out' : 'left') : p.away ? 'away' : '');
        if (W > 520 * u) all.forEach((p, i) => { const y = e + 14 * u + i * 34 * u, ink = RH_SEAT[p.seat], w = 118 * u; plate(e, y - 11 * u, 4 * u, 25 * u, ink); put((p.name || 'Player') + (p === r ? '' : ''), e + 11 * u, y, 14, null, 'left', p.state === 'gone' ? 0.5 : 1); put(word(p) || p.score.toLocaleString('en-US'), e + 11 * u + w, y, 13, word(p) ? T.hot : null, 'right', 0.85); plate(e + 11 * u, y + 6 * u, w, 4 * u, 'rgba(255,255,255,.2)'); plate(e + 11 * u, y + 6 * u, w * up(p), 4 * u, p.hp < 35 ? T.hot : '#FFFFFF'); });
        // In the small panel an initial and a bar each; yours is below anyway.
        else all.filter(p => p !== r).forEach((p, i) => { const y = e + (12 + i * 19) * u, w = 40 * u, x = e + 15 * u; put(([...(p.name || 'P')][0] || 'P').toUpperCase(), e, y, 14, RH_SEAT[p.seat], 'left', p.state === 'gone' ? 0.5 : 1); if (word(p)) put(word(p), x, y, 12, T.hot, 'left', p.state === 'gone' ? 0.5 : 0.95); else { plate(x - 1, y - 8 * u - 1, w + 2, 5 * u + 2, 'rgba(6,4,10,.55)'); plate(x, y - 8 * u, w, 5 * u, 'rgba(255,255,255,.22)'); plate(x, y - 8 * u, w * up(p), 5 * u, p.hp < 35 ? T.hot : '#FFFFFF'); } });
        const bar = (t, q, sub) => { const w = 190 * u, y = H * 0.64; put(t, X, y, 19); plate(X - w / 2, y + 10 * u, w, 6 * u, 'rgba(255,255,255,.22)'); plate(X - w / 2, y + 10 * u, w * Math.min(1, q), 6 * u, RH_UP); if (sub) put(sub, X, y + 34 * u, 14, null, null, 0.85); };
        const held = p => p.help / RM_HELP, who = p => p.name || 'A mate', net = m.net && typeof rnState === 'function' ? rnState() : null; if (net && net.line !== 'open') { put('Reconnecting …', X, H * 0.42, 22, T.hot); put('Your seat is kept for 3 minutes', X, H * 0.42 + 20 * u, 14, null, null, 0.85); }
        if (S.keys.list) ; else if (r.state === 'down') { if (r.by >= 0) bar(who(all[r.by]) + ' is picking you up', held(r)); else { put(String(Math.ceil(r.bleed)), X, H * 0.62, 44, T.hot); put('Call a mate to your side', X, H * 0.62 + 24 * u, 15, null, null, 0.85); } }
        else if (r.state === 'out') { const q = rhMate(r); put('Out until this wave is over', X, H * 0.8, 19); if (q) put('Watching ' + who(q), X, H * 0.8 + 22 * u, 14, null, null, 0.85); }
        else if (r.state === 'up') { const q = all.find(p => p !== r && p.state === 'down' && Math.hypot(p.x - r.x, p.y - r.y) < RM_NEAR); if (q && q.by === r.seat) bar('Picking up ' + who(q), held(q)); else if (q && q.by < 0) bar('Hold E to pick up ' + who(q), held(q)); }
        if (!S.keys.list) return; const w = Math.min(W - 40 * u, 520 * u), row = 40 * u, x = X - w / 2, y = H * 0.2; plate(x, y, w, row * (all.length + 1) + 14 * u, 'rgba(8,6,12,.8)'); put('Squad, wave ' + m.wave, x + 16 * u, y + 27 * u, 17, T.lite, 'left'); if (net && w > 505 * u) put(net.ping + ' ms', x + 24 * u + wide('Squad, wave ' + m.wave, 17), y + 27 * u, 12, null, 'left', 0.6); ['Down', 'Heads', 'Helped', 'Points'].forEach((t, i) => put(t, x + w - (270 - i * 84) * u, y + 27 * u, 13, null, 'right', 0.7));
        all.slice().sort((a, b) => b.score - a.score).forEach((p, i) => { const Y = y + row * (i + 1); plate(x + 16 * u, Y + 9 * u, 5 * u, 22 * u, RH_SEAT[p.seat]); put(p.name || 'Player', x + 30 * u, Y + 27 * u, 17, null, 'left'); [p.tally.down, p.tally.heads, p.tally.helped, p.score.toLocaleString('en-US')].forEach((t, j) => put(String(t), x + w - (270 - j * 84) * u, Y + 27 * u, 16, null, 'right')); });
    }
    // The same shift with others: the match is moved elsewhere (mp-server/range.js; range-net.js here), a player's step is only his own.
    RG_MORE.squad = Object.assign({}, RG_MORE.horde, { name: 'Squad', with: 'online, 2 to 4 of you', about: 'The same shift together: more of them, and you can pick each other up. Hold E beside whoever is down.', lobby: true, ready(G) { const ok = RG_MORE.horde.ready(G); if (G && G.body) rsInit(G); return ok && !!G.squad && G.squad.ready; }, begin: null, step(r, dt, inp) { rhVolley(r); if (!r.over && r.match) rxHands(r, dt, inp); } });

    // ── The guns' cards ───────────────────────────────────────────────
    const RH_UP = '#7CF0A0';
    // Four bars of ten: G's, beside those of the gun it would replace (was): green what is better, red what is worse. P: how to print. Answers how high it is.
    function rhBars(P, G, was, x, y, w) {
        const { c, u, put, plate, T } = P, now = rgStats(G), old = was && rgStats(was), L = 62 * u, N = 30 * u, W = w - L - N;
        RG_STATS.forEach((n, i) => {
            const Y = y + i * 15 * u, q = now[i] / 10, o = old ? old[i] / 10 : q, d = now[i] - (old ? old[i] : now[i]), ink = d > 0.05 ? RH_UP : d < -0.05 ? T.hot : '#FFFFFF'; put(n, x, Y + 7 * u, 12, null, 'left', 0.8); plate(x + L, Y, W, 5 * u, 'rgba(255,255,255,.18)'); plate(x + L, Y, W * Math.min(q, o), 5 * u, '#FFFFFF'); if (q !== o) plate(x + L + W * Math.min(q, o), Y, W * Math.abs(q - o), 5 * u, ink);
            put(now[i].toFixed(1), x + w, Y + 7 * u, 12, d ? ink : null, 'right', d ? 1 : 0.85); if (Math.abs(d) > 0.05) { const X = x + w - 24 * u, e = 3 * u, h = Y + 2.5 * u, s = d > 0 ? -1 : 1; c.fillStyle = ink; c.beginPath(); c.moveTo(X - e, h - s * e); c.lineTo(X + e, h - s * e); c.lineTo(X, h + s * e); c.fill(); }
        });
        return 4 * 15 * u;
    }
    // What a card would change in the gun you hold: [[what, before, after, better]].
    function rhGains(G, C) {
        const N = Object.assign({}, G, C.tune(G)), a = rgStats(G), b = rgStats(N), out = []; if (N.mag !== G.mag) out.push(['Magazine', G.mag, N.mag]); if (N.reload !== G.reload) out.push(['Reload', (G.shell ? G.shell * G.mag : G.reload).toFixed(1), (N.shell ? N.shell * N.mag : N.reload).toFixed(1) + ' s']);
        RG_STATS.forEach((n, i) => { if (Math.abs(a[i] - b[i]) > 0.05) out.push([n, a[i].toFixed(1), b[i].toFixed(1)]); }); return out.slice(0, 2);
    }
    // The three cards: side by side, or one above the other where it is narrow. They leave the middle of the picture free.
    function rhHand(r, P) {
        const { u, W, H, X, T, put, wide, plate } = P, n = r.hand.length, row = W < 640 * u, w = row ? Math.min(W - 32 * u, 330 * u) : Math.min(226 * u, (W - 420 * u) / n > 150 * u ? 226 * u : (W - 40 * u) / n - 10 * u), gap = (row ? 6 : 12) * u, x0 = row ? X - w / 2 : X - (n * w + (n - 1) * gap) / 2;
        const lines = (t, size, most) => { const out = ['']; for (const q of t.split(' ')) { const s = (out[out.length - 1] + ' ' + q).trim(); if (wide(s, size) > most && out[out.length - 1]) out.push(q); else out[out.length - 1] = s; } return out; }, two = row && r.hand.some(k => lines(RM_CARDS[k].say, 13, w - 52 * u).length > 1), h = (row ? (two ? 60 : 46) : 136) * u, y0 = H - (row ? n * (h + gap) + 80 * u : h + 74 * u);
        r.hand.forEach((k, i) => {
            const C = RM_CARDS[k], x = x0 + (row ? 0 : i * (w + gap)), y = y0 + (row ? i * (h + gap) : 0), had = r.cards[k] || 0, G = r.gun.nade ? rgGun(r, r.before) : r.gun; plate(x, y, w, h, 'rgba(8,6,12,.78)'); plate(x, y, 3 * u, h, C.gun ? '#FFD36A' : T.lite); plate(x + 12 * u, y + 11 * u, 20 * u, 20 * u, '#FFFFFF');
            put(String(i + 1), x + 22 * u, y + 26.5 * u, 15, '#14101C'); put(C.name + (had ? ' ' + 'I'.repeat(had + 1) : ''), x + 41 * u, y + (row ? 19 : 27) * u, row ? 15 : 17, C.gun ? '#FFD36A' : null, 'left'); lines(C.say, 13, w - (row ? 52 : 24) * u).slice(0, row ? 2 : 3).forEach((t, j) => put(t, x + (row ? 41 : 12) * u, y + (row ? 36 + j * 15 : 50 + j * 16) * u, 13, null, 'left', 0.85)); if (row) return;
            if (C.gun) rhBars(P, RG_GUNS[k], G, x + 12 * u, y + 78 * u, w - 24 * u);
            else if (C.tune) { put('Your ' + (G.name === G.name.toUpperCase() ? G.name : G.name.toLowerCase()), x + 12 * u, y + 90 * u, 12, null, 'left', 0.6); rhGains(G, C).forEach(([n, a, b], j) => { const Y = y + (106 + j * 16) * u; put(n, x + 12 * u, Y, 13, null, 'left', 0.85); put(a + '  →  ' + b, x + w - 12 * u, Y, 13, RH_UP, 'right'); }); }
        });
        const calm = r.match.calm; put(calm > 0 && calm < 4 ? 'You get the first in ' + Math.ceil(calm) : r.draws ? '4  Deal again (' + r.draws + ' left)' : 'No more new deals', X, y0 - 12 * u, 14, null, null, r.draws ? 0.9 : 0.5);
    }
    // While Tab is held: every gun you have, as your cards made it, and the cards.
    function rhKit(r, P, y) {
        const { u, W, H, X, T, put, wide, plate } = P, all = r.arms.length, n = (W - 40 * u) / all - 10 * u < 120 * u ? 2 : all, w = Math.min(204 * u, (W - 28 * u) / n - 10 * u), x0 = X - (n * w + (n - 1) * 10 * u) / 2, top = y, rows_ = Math.ceil(all / n), had = Object.keys(r.cards); if (w < 110 * u || y + rows_ * 120 * u > H) return;
        r.arms.forEach((a, i) => { const G = rgGun(r, a), x = x0 + i % n * (w + 10 * u), y = top + Math.floor(i / n) * 120 * u; plate(x, y, w, 112 * u, 'rgba(8,6,12,.8)'); plate(x, y, w, 2 * u, a === r.arm ? T.lite : 'rgba(255,255,255,.3)'); put(G.name, x + 11 * u, y + 22 * u, 16, a === r.arm ? T.lite : null, 'left'); put(r.bag ? rgLeft(r, a) + ' of ' + RG_GUNS[a].keep : G.mag + (G.pump ? ' shells' : ' rounds'), x + w - 11 * u, y + 22 * u, 12, r.bag && !rgLeft(r, a) ? T.hot : null, 'right', 0.75); put(rgStyle(G).split(' · ').slice(0, 2).join(' · '), x + 11 * u, y + 38 * u, 11, null, 'left', 0.7); rhBars(P, G, RG_GUNS[a], x + 11 * u, y + 49 * u, w - 22 * u); });
        if (!had.length) return; const list = had.map(k => RM_CARDS[k].name + (r.cards[k] > 1 ? ' ' + 'I'.repeat(r.cards[k]) : '')), rows = ['']; for (const t of list) { const q = rows[rows.length - 1], s = q ? q + '  ·  ' + t : t; if (wide(s, 14) > n * w && q) rows.push(t); else rows[rows.length - 1] = s; } rows.forEach((t, i) => put(t, X, y + (134 + 120 * (rows_ - 1) + i * 18) * u, 14, null, null, 0.9));
    }
    // The gun you have just taken, for two seconds over its ammunition.
    function rhTaken(S, r, P) {
        const { u, W, H, e, put, plate } = P; if (r.t < 0.5) S.shownAt = -9; if (!r.gun.nade && S.shown !== r.arm) { S.shownAt = S.shown && r.t > 0.5 ? r.t : -9; S.shown = r.arm; } const t = r.t - S.shownAt; if (!(t >= 0 && t < 2.2) || r.gun.nade || W < 640 * u) return;
        const w = 214 * u, h = 106 * u, x = W - e - w, y = H - e - 128 * u - h - Math.max(0, rgArms(r).length - 2) * 17 * u; P.c.globalAlpha = Math.min(1, t * 10, (2.2 - t) * 4); plate(x, y, w, h, 'rgba(8,6,12,.62)'); put(r.gun.name, x + 12 * u, y + 20 * u, 16, null, 'left', P.c.globalAlpha); put(rgStyle(r.gun), x + 12 * u, y + 35 * u, 11, null, 'left', 0.7 * P.c.globalAlpha); rhBars(P, r.gun, null, x + 12 * u, y + 45 * u, w - 24 * u); P.c.globalAlpha = 1;
    }
