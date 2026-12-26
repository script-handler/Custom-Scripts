    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — WHAT BLOWS UP (grenades, red barrels, burning cars; for a match of range-match.js in a street that has them)
    // ═══════════════════════════════════════════════════════════════════
    //   rxNew, rxWorld     what there is to blow up; the fuses, on by dt
    //   rxJoin, rxHands    a player's grenades; his hands with one, and those he has in the air
    //   rxShot, rxBoom     a bullet that hits a barrel or a car; an explosion and all it does
    //   rxPaint, rxSound   how it looks, how it sounds
    // r.nades { n, most }, r.toss { k, t, T, low, kept, live, cook }: the grenades you have, and what your hands do with one (range-ui.js draws that). kept: in the hand without the mouse; live: its lever is to go, or gone; cook: s left in the hand. r.air: those thrown.
    // m.things: { kind: 'barrel' | 'car', i, x, y, yaw, hp, fuse: s left once it burns, gone }.
    // Seconds and metres: pulling the pin, putting it back, the throw, the empty hand down again before your gun comes back; how fast it leaves the hand, overarm and low; how much higher than you look; how long it burns.
    const RX_NADE = { gets: 3, most: 8, pull: 0.45, safe: 0.4, throw: 0.22, next: 0.3, fast: 14.5, slow: 7.5, fuse: 6 };
    // How far each reaches, what it does in the middle, how much of that to you: next to a car that goes up you are badly hurt, not dead.
    const RX_BLAST = { nade: { r: 5.5, hurt: 340, own: 0.27 }, barrel: { r: 5, hurt: 320, own: 0.27 }, car: { r: 7.5, hurt: 640, own: 0.12 } };
    // What a barrel and a car take, in a bullet's damage; how long a car burns; damage that takes a second off that.
    const RX_BARREL = 60, RX_CAR = 300, RX_FUSE = 6, RX_HASTE = 90;

    function rxNew(m) {
        m.things = (m.w.things || []).map(t => Object.assign({ hp: t.kind === 'car' ? RX_CAR : RX_BARREL, fuse: 0, gone: false, say: 0 }, t)); m.booms = []; m.burns = [];
    }
    function rxJoin(p) { p.nades = { n: RX_NADE.gets, most: RX_NADE.most }; p.toss = null; p.air = []; }
    function rxHands(r, dt, inp) {
        const m = r.match; rxToss(r, dt, inp || {});
        r.air = r.air.filter(g => { rxFly(r, g, dt); if ((g.fuse -= dt) > 0) return true; (m.boom || rxBoom)(r, m, g.p, 'nade'); return false; });    // m.boom: what a blast does where it is not the dead who are hit
    }
    function rxWorld(m, dt) {
        for (const t of m.things) {
            if (t.gone || !(t.fuse > 0)) continue; t.fuse -= dt;
            if (t.kind === 'car' && t.fuse > 0) { if ((t.say -= dt) <= 0) { t.say = 0.42; rmSay(m, 'blaze', { p: [t.x, t.y, 1], u: rxHeat(t) }); } if (t.fuse < 1.1 && !t.whine) { t.whine = true; rmSay(m, 'whine', { p: [t.x, t.y, 1] }); } }
            if (t.fuse <= 0) { t.gone = true; if (t.kind === 'barrel') { m.w.solids = m.w.solids.filter(s => s.thing !== t.i); m.ways.redo(t.x, t.y); m.flood = 0; m.loot.forEach(l => { l.far = null; }); } (m.boom || rxBoom)(t.by || m.players[0], m, [t.x, t.y, 0.5], t.kind); }
        }
        m.booms = m.booms.filter(b => (b.t += dt) < 3); m.burns.forEach(b => { b.t += dt; });
    }
    // How far a burning car is, 0–1.
    const rxHeat = t => (t.fuse > 0 ? 1 - Math.min(1, t.fuse / RX_FUSE) : 0);

    // ── The hand ──────────────────────────────────────────────────────
    // Pressed: the pin; held: it is aimed; let go: thrown. The right button makes it a toss from below. R lets its lever go, with the mouse or without (then it waits for a click): it burns in your hand from there.
    // R again: lever and pin back, it is safe. Kept too long it goes off where it is.
    function rxToss(r, dt, inp) {
        const N = r.nades, T = r.toss; if (!r.gun.nade) { r.toss = null; return; } const busy = r.dying || (r.act && r.act.k !== 'x');
        if (!T) { if (r.cool || busy) return; if (N.n < 1) rgTake(r, r.before || rgArms(r)[0]); else if (inp.fire || inp.reload) r.toss = { k: 'pull', t: 0, T: RX_NADE.pull, low: !!inp.ads, kept: !inp.fire, live: !!inp.reload, cook: 0 }; return; }
        if (T.cook > 0 && (T.cook -= dt) < dt / 2) { rxLet(r, [r.x + 0.25 * Math.cos(r.yaw), r.y - 0.25 * Math.sin(r.yaw), rgEye(r) - 0.12], 0); r.toss = { k: 'next', t: 0, T: RX_NADE.next, low: T.low }; return; }
        if (T.k === 'pull' || T.k === 'hold') { if (inp.fire) T.kept = false; if (inp.reload) { T.live = !T.live; if (!T.live) { T.cook = 0; rgSay(r, 'safe'); if (T.kept) Object.assign(T, { k: 'safe', t: 0, T: RX_NADE.safe }); } } }
        if (busy && T.k !== 'throw' && T.k !== 'next') return; T.t += dt;
        if (T.k === 'pull') { T.low = !!inp.ads; if (!T.pin && T.t >= 0.6 * T.T) { T.pin = true; rgSay(r, 'pin'); } if (T.t >= T.T) Object.assign(T, { k: 'hold', t: 0, T: 0 }); }
        else if (T.k === 'hold') { T.low = !!inp.ads; if (T.live && !T.cook) { T.cook = RX_NADE.fuse; rgSay(r, 'lever'); } if (!inp.fire && !T.kept) Object.assign(T, { k: 'throw', t: 0, T: RX_NADE.throw }); }
        else if (T.t >= T.T) {
            if (T.k === 'throw') { const g = rxAim(r, T.low); r.air.push(Object.assign(g, { fuse: T.cook || RX_NADE.fuse, m: [1, 0, 0, 0, 1, 0, 0, 0, 1], spin: [9 + 5 * r.rnd(), 3 * (r.rnd() - 0.5), 4 * (r.rnd() - 0.5)], still: false })); N.n--; r.threw = (r.threw || 0) + 1; rgSay(r, 'toss', { low: T.low, live: T.live }); r.toss = { k: 'next', t: 0, T: RX_NADE.next, low: T.low }; }
            else { r.toss = null; if (T.k === 'next') rgTake(r, r.before || rgArms(r)[0]); }
        }
    }
    // Out of the hand unthrown, s left: held too long; or he who held it has fallen.
    function rxLet(r, p, s) { r.air.push({ p, v: [0, 0, 0], fuse: s, m: [1, 0, 0, 0, 1, 0, 0, 0, 1], spin: [3, 1, -2], still: !s }); r.nades.n--; }
    function rxFall(r) { const T = r.toss; if (T && T.cook > 0) rxLet(r, [r.x, r.y, r.z + 1], T.cook); r.toss = null; }
    // Where it leaves the hand, and how: so that it comes down where you look, as hard as that takes and no harder; at your feet it is let drop. Further than you can throw: as far as you can.
    function rxAim(r, low) {
        const e = rgEye(r), o = [r.x, r.y, e], d = rgDir(r.yaw, r.pitch), hit = rgCast(r.w, o, d), far = hit.kind === 'roof' ? 40 : Math.min(40, hit.d), near = Math.min(1, far * Math.hypot(d[0], d[1]) / 1.6), s = Math.sin(r.yaw), c = Math.cos(r.yaw), at = [r.x + (0.2 * c + 0.45 * s) * near + 0.3 * s * (1 - near), r.y + (0.45 * c - 0.2 * s) * near + 0.3 * c * (1 - near), e + (low ? -0.5 : 0.05) - 0.3 * (1 - near)], p = rgTop(r.w, at[0], at[1], at[2]) > at[2] - 0.05 ? [r.x, r.y, e - 0.1] : at;
        const x = r.x + d[0] * far - p[0], y = r.y + d[1] * far - p[1], z = e + d[2] * far - p[2], l = Math.hypot(x, y), most = low ? RX_NADE.slow : RX_NADE.fast, up = Math.max(Math.min(0.32, (low ? 0.05 : 0.024) * l), r.pitch + 0.12), t = Math.tan(Math.min(1.35, up)), drop = l * t - z, v = drop > 0.05 ? Math.min(most, Math.sqrt(4.9 * l * l * (1 + t * t) / drop)) : most, q = v / Math.sqrt(1 + t * t), k = 0.5 * Math.min(1, l / 5);
        return { p, v: l < 0.35 ? [0.3 * r.vx * near, 0.3 * r.vy * near, 0] : [x / l * q + k * r.vx, y / l * q + k * r.vy, q * t] };
    }
    // ── In the air ────────────────────────────────────────────────────
    // Falls, bounces off what stands there and off the living, and lies soon: a pound of steel on a road, not a ball. Answers what it struck in this step: how fast, or 0.
    function rxFly(r, g, dt) {
        let struck = 0; const w = r.w, n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, top = (x, y) => rgTop(w, x, y, g.p[2]); if (g.still) return 0;
        for (let i = 0; i < n && !g.still; i++) {
            const [x, y, z] = g.p, v = g.v; v[2] -= 9.8 * h; const X = x + v[0] * h, Y = y + v[1] * h, Z = z + v[2] * h, t = top(X, Y) + 0.04;
            if (Z >= t) { g.p = [X, Y, Z]; continue; }
            // A side it cannot have come over: back the way the slope there says. Else a floor.
            if (t - z > 0.1) {
                const e = 0.07; let a = top(X + e, Y) - top(X - e, Y), b = top(X, Y + e) - top(X, Y - e); const l = Math.hypot(a, b); if (l < 1e-6) { a = v[0]; b = v[1]; } const k = Math.hypot(a, b) || 1, q = (v[0] * a + v[1] * b) / k; struck = Math.max(struck, Math.abs(q));
                if (q > 0) { v[0] -= 1.22 * q * a / k; v[1] -= 1.22 * q * b / k; } else { v[0] *= -0.2; v[1] *= -0.2; } v[0] *= 0.6; v[1] *= 0.6; g.p = [x, y, Math.max(z, top(x, y) + 0.04)];
            } else {
                const fall = -v[2]; g.p = [X, Y, t]; struck = Math.max(struck, fall);
                if (fall > 0.9) { v[2] = 0.2 * fall; v[0] *= 0.36; v[1] *= 0.36; if (g.spin) g.spin = g.spin.map(s => s * 0.55); } else { v[2] = 0; const l = Math.hypot(v[0], v[1]), k = l > 0 ? Math.max(0, l - (2.6 + 1.6 * l) * h) / l : 0; v[0] *= k; v[1] *= k; if (l * k < 0.1) g.still = true; }
            }
        }
        if (g.m && !g.still) { g.m = rbMul(rbTurn(...g.spin.map(s => s * dt)), g.m); const m = r.match, l = Math.hypot(...g.v); if (l > 3 && m) { const q = rmShot(m, g.p, g.v.map(v => v / l), l * dt + 0.08); if (q && !q.b.fall) { g.v = g.v.map(v => v * -0.18); rmSay(m, 'thump', { p: g.p }); } } if (struck > 0.7 && m) rmSay(m, 'clink', { p: g.p.slice(), v: struck }); }
        return struck;
    }

    // ── Barrels and cars ──────────────────────────────────────────────
    // A bullet that ended at p: does something there mind it?
    function rxShot(r, m, p, G, far) {
        const t = m.things.find(t => { if (t.gone) return false; const x = p[0] - t.x, y = p[1] - t.y; if (t.kind === 'barrel') return Math.hypot(x, y) < 0.42 && p[2] < 1; const c = Math.cos(t.yaw), s = Math.sin(t.yaw); return Math.abs(x * c - y * s) < 1.02 && Math.abs(x * s + y * c) < 2.5 && p[2] < 1.6; });
        if (t) rxHurt(r, t, G.hurt * rgForce(G, far) * (G.pellets ? 0.5 : 1), p); return t || null;
    }
    // near 0–1: how close an explosion was; things it sets off follow a moment later, one after the other.
    function rxHurt(r, t, n, p, near) {
        const m = r.match; if (t.gone || !(n > 0)) return; t.hp -= n; t.by = r; const soon = near ? 0.12 + 0.25 * m.rnd() : 0.05;
        if (t.kind === 'barrel') { if (t.hp <= 0 && !t.fuse) t.fuse = soon; else if (t.hp > 0) rmSay(m, 'leak', { p: p || [t.x, t.y, 0.6] }); return; }
        if (t.fuse > 0) t.fuse = Math.max(0.05, near > 0.45 ? Math.min(t.fuse, 0.5 + 0.6 * m.rnd()) : t.fuse - n / RX_HASTE);
        else if (t.hp <= 0) { t.fuse = near > 0.45 ? 1 + 0.8 * m.rnd() : RX_FUSE; rmSay(m, 'ablaze', { p: [t.x, t.y, 1] }); }
    }

    // ── An explosion ──────────────────────────────────────────────────
    function rxBoom(r, m, p, kind) {
        const B = RX_BLAST[kind], from = [p[0], p[1], Math.max(p[2], 0.1) + 0.45], over = kind === 'car' ? [p[0], p[1], 2] : from, near = (c, half) => { const d = Math.hypot(...pcSub(c, from)); return d >= B.r ? 0 : (1 - d / B.r) * (d < 1 || rmClear(m.w, over, c) ? 1 : half); };
        m.booms.push({ p: p.slice(), kind, t: 0, seed: m.rnd() }); m.burns.push({ p, s: B.r * 0.42, t: 0, turn: m.rnd() * 0.99 }); if (m.burns.length > 14) m.burns.shift(); rmSay(m, 'boom', { p: p.slice(), kind });
        let down = 0; for (const b of m.foes.slice()) { const k = near([b.x, b.y, b.z + (b.low || b.fall ? 0.3 : 1.1)], 0.35); if (k > 0) down += rmBlast(r, m, b, k, B.hurt * k, from); } r.blown = Math.max(r.blown || 0, down); if (down > 1) rgSay(r, 'many', { n: down });
        for (const t of m.things) { if (t.gone) continue; const k = near([t.x, t.y, 0.9], 0.6); if (k > 0.12) rxHurt(r, t, B.hurt * k * (t.kind === 'car' ? 5 : 1), null, k); }
        // You too, and from barrels and cars everybody. In a roll or behind something it is less.
        for (const q of m.players) { if (q.state !== 'up' || q.away || (kind === 'nade' && q !== r)) continue; const k = near([q.x, q.y, q.z + 1.1 - 0.5 * q.duck], 0.3); if (k > 0) { const a = q.x - from[0], b = q.y - from[1], l = Math.hypot(a, b) || 1; q.vx += a / l * 5 * k; q.vy += b / l * 5 * k; rmHurt(q, B.hurt * k * B.own * (q.act && q.act.k === 'roll' ? 0.5 : 1) * (q.tough || 1), from, 'blast'); } }
        return down;
    }

    // ── To the eye ────────────────────────────────────────────────────
    // S: the game's state, G: its graphics. What burns goes to G.blaze and G.booms, which range-town.js draws; the strongest of it lights the street.
    function rxPaint(S, G, cam, puffs) {
        const r = S.run, m = r.match, t = r.t; if (!m || !m.things) return; const light = (p, s) => { if (!cam.flash || cam.flash[3] / (1 + 0.1 * rxFar(cam, cam.flash)) < s / (1 + 0.1 * rxFar(cam, p))) cam.flash = [...p, s]; };
        G.blaze = []; G.booms = m.booms.map(b => [b.p[0], b.p[1], b.p[2], RX_BLAST[b.kind].r * 0.62, b.t, b.seed]);
        m.booms.forEach(b => { if (b.t < 0.55) { const q = 1 - b.t / 0.55; light([b.p[0], b.p[1], b.p[2] + 1.3], RX_BLAST[b.kind].r * 13 * q * q * (b.t < 0.05 ? b.t / 0.05 : 1)); } });
        m.things.forEach(q => {
            const c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), at = (a, b, z) => [q.x + a * c + b * s, q.y - a * s + b * c, z];
            if (q.kind === 'car' && (q.fuse > 0 || q.gone)) {
                // From the bonnet to the cabin; when it has gone up it burns on for a while, lower and lower.
                if (q.gone) q.old = (q.old || 0) + S.spent; const u = q.gone ? Math.max(0, 0.9 - (q.old || 0) / 14) : 0.25 + 0.75 * rxHeat(q), f = 0.85 + 0.15 * Math.sin(t * 17 + q.x) * Math.sin(t * 7.3); if (u <= 0.02) return;
                G.blaze.push([...at(0.1, 1.45, 0.78), 0.95 * u]); if (u > 0.4) G.blaze.push([...at(-0.15, -0.1, 0.95), -1.25 * u]); if (u > 0.7) G.blaze.push([...at(0.2, -1.6, 0.85), -0.9 * u]); light(at(0, 0.6, 1.9), 5.5 * u * f);
            }
            // A barrel that was hit spits where the hole is.
            if (q.kind === 'barrel' && !q.gone && q.hp < RX_BARREL) G.blaze.push([q.x, q.y, 0.84, -0.3]);
        });
        m.burns.forEach(b => { const a = 0.86 * Math.min(1, b.t * 8), z = 0.014 + (b.on === undefined ? (b.on = Math.max(0, rgTop(r.w, b.p[0], b.p[1], b.p[2]))) : b.on); puffs.push([b.p[0], b.p[1], z, b.s, 0.006, 0.006, 0.007, a, 0, 0, 1, 0], [b.p[0], b.p[1], z + 0.001, b.s * 1.25, 0.008, 0.008, 0.009, a * 0.7, 0, 0, 1, 5 + b.turn]); });
        // Those in the air; and while one is aimed, its way and where it comes down.
        cam.things = m.players.flatMap(q => q.air || []).map(g => ({ mesh: 'nade', p: g.p, m: g.m, s: 1 }));
        if (r.toss && r.toss.k === 'hold') {
            // One that burns: to where it would go off, thrown now.
            const g = Object.assign(rxAim(r, r.toss.low), {}), hot = r.toss.cook > 0, n = hot ? Math.max(1, Math.min(150, Math.round(45 * (r.toss.cook - RX_NADE.throw)))) : 150, ink = hot ? [1, 0.42, 0.14] : [0.95, 0.85, 0.3]; let hit = null, down = false; for (let i = 0; i < n && !g.still; i++) { if (rxFly(r, g, 1 / 45) > 0.7) down = true; hit = g.p; if (!down && i > 2 && i % 2 === 0) puffs.push([...g.p, 0.02 + 0.0016 * i, 0.55, 0.62, 0.5, 0, 0, 0, 0, 0]); }
            if (hit) for (let i = 0; i < 14; i++) { const a = i / 14 * 6.2832 + t * 0.8; puffs.push([hit[0] + 0.34 * Math.cos(a), hit[1] + 0.34 * Math.sin(a), hit[2] + 0.02, 0.045, ...ink, 0, 0, 0, 0, 0]); }
        }
    }
    const rxFar = (cam, p) => { const x = p[0] - cam.eye[0], y = p[1] - cam.eye[1]; return x * x + y * y; };
    // What the events of this file look and sound like. true: it was one of them.
    function rxEvent(e, S) {
        const r = S.run, ear = e.p ? rgEar(e.p) : null;
        if (e.k === 'none') { S.none = r.t; sndPlay('refuse', 1); return true; }
        if (e.k === 'boom') {
            const d = Math.hypot(e.p[0] - r.x, e.p[1] - r.y), k = Math.max(0, 1 - d / 16), big = e.kind === 'car' ? 1.5 : 1, n = e.kind === 'nade' ? 26 : 38, c = [1, 0.62, 0.24]; S.jolt = Math.max(S.jolt || 0, 2.6 * k * big); sndPlay('boom', e.kind === 'car' ? 1 : 0.6, '', ear); if (d < 4.5 && !r.dying) sndPlay('ring', 1 - d / 4.5);
            for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, u = 0.2 + 0.9 * Math.random(), v = (5 + 9 * Math.random()) * big; rgPuff({ p: [e.p[0], e.p[1], e.p[2] + 0.3], v: [Math.cos(a) * v * 0.7, Math.sin(a) * v * 0.7, u * v * 0.6], s: 0.016 + 0.02 * Math.random(), c, a: 0, g: 9, life: 0.4 + 0.6 * Math.random() }); }
            for (let i = 0; i < n * 0.6; i++) { const a = Math.random() * 6.28, v = (3 + 6 * Math.random()) * big; rgPuff({ p: [e.p[0], e.p[1], e.p[2] + 0.3], v: [Math.cos(a) * v * 0.6, Math.sin(a) * v * 0.6, 2 + 6 * Math.random()], s: 0.02 + 0.05 * Math.random() * big, c: [0.02, 0.018, 0.016], a: 1, k: 3, g: 9.8, life: 0.9 + 0.7 * Math.random() }); }
            return true;
        }
        if (e.k === 'many') { rgTally('Blast × ' + e.n, 'gold'); return true; }
        if (e.k === 'leak') { sndPlay('leak', 0.7, '', ear); return true; }
        if (e.k === 'ablaze') { sndPlay('flare', 1, '', ear); return true; }
        if (e.k === 'blaze') { sndPlay('crackle', 0.4 + 0.6 * e.u, '', ear); return true; }
        if (e.k === 'whine') { sndPlay('whine', 1, '', ear); return true; }
        return false;
    }
