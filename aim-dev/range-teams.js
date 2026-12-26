    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — TEAMS (red against blue, one to four a side: the rules, and an event for RG_MORE; nothing drawn above "To the eye")
    // ═══════════════════════════════════════════════════════════════════
    // m: the match; p, q, r: a player, a run of range-core.js with his side, health and tally; m.players: everyone. It moves in ticks, as range-match.js does. What happens is told in everyone's ev.
    //   rvNew, rvJoin, rvStep   a match in a yard; somebody who plays in it; on by dt: the clock, who comes back, the end
    //   rvBody, rvShot          a player's body as a few round shapes, from his state alone; the first of the others on a bullet's way
    //   rvHurt, rvCut, rvBoom   what a hit does; the knife; a blast
    //   rvPlace                 where one comes back
    // Kills to win, by the size of the bigger side; how long at most; s before it begins; how long one is out, how much longer while every place is watched, how long safe when he is back; s without a hit until health returns, and how fast; from when on a game counts; how long a side may be empty; when the two boxes come down, the second at half the kills if that is sooner.
    const RV_TO = [20, 20, 30, 35, 40], RV_TIME = 480, RV_WAIT = 3, RV_BACK = 4, RV_MORE = 2, RV_SAFE = 2, RV_HP = 100, RV_REST = [6, 4], RV_COUNTS = 120, RV_EMPTY = 15, RV_AIR = [40, 140], RV_PICK = ['smg', 'shotgun', 'rifle'], RV_OTHER = { red: 'blue', blue: 'red' };
    // What a gun does to a person: its RG_GUNS.hurt times the first number, a head times the second, a leg times the third; range: in place of its own. One blast of the shotgun is enough to some 7 m from the hip, 8 m with its sights, two to 10 m; three of the pistol in the body, two in the head. The knife: from the front, from behind. A grenade: of RX_BLAST's.
    const RV_GUNS = { smg: { k: 0.86, head: 2.3, leg: 0.85 }, rifle: { k: 0.44, head: 5.2, leg: 0.85 }, shotgun: { k: 0.38, head: 1.5, leg: 0.9, range: [5, 11, 0.15] }, pistol: { k: 1.06, head: 2.4, leg: 0.85 }, eagle: { k: 0.43, head: 3, leg: 0.82 }, saw: { k: 0.5, head: 3.6, leg: 0.85 }, bolt: { k: 0.62, head: 3, leg: 0.6 }, lynx: { k: 0.2, head: 3, leg: 0.8 } }, RV_KNIFE = [50, 100], RV_BLAST = 0.36;

    // ── Who plays ─────────────────────────────────────────────────────
    // state: up; dead: he lies there, and is back in p.back s; gone: he has left. p.safe: s in which nothing hurts him; p.wait: s till he may move; p.pick: the gun he comes back with, p.hip: the sidearm.
    function rvNew(w, rnd, o = {}) { const m = { kind: 'teams', w, o, rnd, players: [], t: 0, acc: 0, score: { red: 0, blue: 0 }, to: RV_TO[1], left: RV_TIME, sudden: false, calm: RV_WAIT, empty: { red: 0, blue: 0 }, win: null, over: false, foes: [], hats: [], ways: { redo() {} }, boom: rvBoom }; rxNew(m); rlNew(m); return m; }
    function rvJoin(m, p, seat, side) {
        Object.assign(p, { match: m, seat, side, state: 'up', hp: RV_HP, most: RV_HP, sore: 0, back: 0, safe: 0, wait: m.calm > 0 ? m.calm : 0, pick: 'smg', guns: {}, cards: {}, hand: null, draws: 0, won: false, blown: 0, tally: { kills: 0, deaths: 0, heads: 0 } }); rxJoin(p); m.players = m.players.filter(q => q.seat !== seat).concat(p).sort((a, b) => a.seat - b.seat); m.to = Math.max(m.to, RV_TO[Math.max(...['red', 'blue'].map(s => rvSide(m, s).length))] || 40);
        rvSet(p, rvPlace(m, p)); rvArm(p); if (m.t > 0) Object.assign(p, { state: 'dead', back: RV_BACK, act: { k: 'dead', t: 0, T: 99 } }); return p;    // late: he waits out one return
    }
    const rvSide = (m, side) => m.players.filter(p => p.side === side && p.state !== 'gone'), rvUp = p => p.state === 'up' && !p.away;
    // Set down somewhere, and what he then has in his hands.
    const rvSet = (p, [x, y, yaw]) => Object.assign(p, { x, y, z: 0, yaw, pitch: 0, vx: 0, vy: 0, vz: 0, act: null, duck: 0, leap: 0, lag: 0, state: 'up', hp: RV_HP, sore: 0, back: 0 });
    function rvArm(p) { const arms = [p.pick, p.hip || 'pistol'], arm = arms[0]; Object.assign(p, { arms, arm, gun: rgGun(p, arm), before: arm, ammo: rgGun(p, arm).mag, mags: {}, reload: 0, load: null, cool: 0.3, bloom: 0, ads: 0, work: false, toss: null, mend: null, kits: { n: 1 } }); p.nades = { n: 1, most: RX_NADE.most }; rlPack(p); }

    // ── Where one comes back ──────────────────────────────────────────
    // At his own end, out of everybody's sight, as far from them as can be, and nobody standing there. Is all of it watched, one of the other spots; are those too, the furthest at his end; strict: then none.
    function rvPlace(m, p, strict) {
        const w = m.w, own = w.starts[p.side], they = m.players.filter(q => q !== p && q.side !== p.side && rvUp(q)), free = l => l.filter(([x, y]) => !m.players.some(q => q !== p && rvUp(q) && Math.hypot(q.x - x, q.y - y) < 1.2)), far = ([x, y]) => Math.min(60, ...they.map(q => Math.hypot(q.x - x, q.y - y))), hid = ([x, y]) => !they.some(q => [0.7, 1.55].some(h => rmClear(w, [q.x, q.y, rgEye(q)], [x, y, h])));
        const best = l => { const s = l.map(q => [far(q), q]).sort((a, b) => b[0] - a[0]).filter((q, i, all) => q[0] > all[0][0] - 3); return s.length ? s[Math.floor(m.rnd() * s.length)][1] : null; }; if (!they.length) return best(free(own)) || own[0];
        return best(free(own).filter(q => far(q) > 9 && hid(q))) || best(free(w.spots || []).filter(q => far(q) > 9 && hid(q))) || best(free(own).filter(hid)) || (strict ? null : best(free(own)) || own[0]);
    }

    // ── A step ────────────────────────────────────────────────────────
    function rvStep(m, dt) { m.acc = Math.min(0.2, m.acc + dt); while (m.acc >= RM_TICK && !m.over) { m.acc -= RM_TICK; rvTick(m, RM_TICK); } }
    function rvTick(m, dt) {
        // Before it begins. What a slow line leaves of his wait then, his own steps count down, here as in his tab.
        if (m.calm > 0) { m.calm -= dt; if (m.calm <= 0) { m.calm = 0; m.players.forEach(p => { p.wait = Math.min(p.wait, 0.3); }); rmSay(m, 'begun'); } return; } m.t += dt; m.left = Math.max(0, m.left - dt);
        for (const p of m.players) {
            if (p.state === 'gone') continue;
            // Whoever is not there is taken out of it until he is.
            if (p.away && p.state === 'up') Object.assign(p, { state: 'dead', back: RV_BACK, act: { k: 'dead', t: 0, T: 99 }, vx: 0, vy: 0, toss: null, reload: 0, load: null });
            if (p.state === 'dead') { const to = !p.away && (p.back -= dt) <= 0 && rvPlace(m, p, p.back > -RV_MORE); if (to) { rvSet(p, to); p.safe = RV_SAFE; rvArm(p); rmSay(m, 'back', { seat: p.seat, yaw: p.yaw }); } continue; }
            p.safe = Math.max(0, p.safe - dt); p.sore = Math.max(0, p.sore - dt); if (!p.sore && p.hp < p.most) p.hp = Math.min(p.most, p.hp + RV_REST[1] * dt);
        }
        // What lies about; two boxes from a plane, one on each side of the hall, either first. m.air: how many have come.
        rlTick(m, dt); if (m.t >= RV_AIR[m.air] || (m.air === 1 && Math.max(m.score.red, m.score.blue) >= m.to / 2)) { m.air++; rlAir(m, 0); }
        // One side has nobody any more: the other has won, if there was enough of a game.
        for (const s of ['red', 'blue']) { const l = rvSide(m, s); m.empty[s] = l.some(p => !p.away) ? 0 : m.empty[s] + dt; if (!l.length || m.empty[s] > RV_EMPTY) { rvEnd(m, m.t >= RV_COUNTS && rvSide(m, RV_OTHER[s]).some(p => !p.away) ? RV_OTHER[s] : null); return; } }
        if (m.left > 0 || m.sudden) return; const { red, blue } = m.score; if (red !== blue) rvEnd(m, red > blue ? 'red' : 'blue'); else { m.sudden = true; rmSay(m, 'sudden'); }
    }
    // side: who has won; null: nobody, it did not count.
    function rvEnd(m, side) { if (m.over) return; m.over = true; m.win = side; for (const p of m.players) { if (p.state === 'gone') continue; p.won = p.side === side; p.over = true; p.phase = 'done'; rgSay(p, 'end', { side }); } }

    // ── A body ────────────────────────────────────────────────────────
    // His shapes in the world, from what everybody is told of him: [one end, the other (x, y, z each), how thick, 0 leg, 1 trunk, 2 head]. They follow the drawn body (range-squad.js) and stay inside it: leaning as he runs, his head at the sights, low in a crouch, over a wall
    // tilted, in a roll a ball. RV_LEGS: right knee and foot, left knee and foot, standing, crouched, walking, crouched and walking.
    const RV_LEGS = [[0.16, 0, 0.45, 0.09, -0.12, 0.09, -0.07, 0.22, 0.48, -0.06, 0.21, 0.09], [0.32, 0.03, 0.2, 0.04, -0.28, 0.13, -0.09, 0.37, 0.47, 0, 0.36, 0.09], [0.15, 0.21, 0.49, 0.1, 0, 0.18, -0.15, 0.21, 0.49, -0.1, 0, 0.18], [0.22, 0.27, 0.32, 0.12, 0, 0.12, -0.22, 0.27, 0.32, -0.12, 0, 0.12]];
    function rvBody(q) {
        const c = Math.cos(q.yaw), s = Math.sin(q.yaw), A = q.act, u = A ? A.t / A.T : 0, roll = !!A && A.k === 'roll', edge = roll ? Math.max(0, 1 - (u - 0.05) / 0.08, 1 - (0.95 - u) / 0.1) : 1, z0 = q.z || 0, at = (x, y, z) => [q.x + x * c + y * s, q.y - x * s + y * c, z0 + z]; if (edge < 1) return [[...at(0, 0.1, 0.35 + 0.32 * edge), ...at(0, 0, 0.4 + 0.36 * edge), 0.24, 1]];
        const v = Math.hypot(q.vx || 0, q.vy || 0), on = v > 0.35 && !roll, f = on ? (q.vx * s + q.vy * c) / v : 0, g = on ? (q.vx * c - q.vy * s) / v : 0, a = RG_HIPS.includes(q.arm) || q.arm === 'nade' ? 0 : q.ads || 0, low = q.ads || 0, d = roll ? 0.3 : q.duck || 0, trot = on ? Math.max(0, Math.min(1, (v - 1.6) / 2)) : 0, run = v > 4.5 && f > 0.8 && !(q.ads > 0.3) ? 1 : 0, go = on ? Math.min(1, v / 1.5) : 0, p = Math.max(-1.3, Math.min(1.3, q.pitch || 0)), lead = trot * f, down = Math.max(0, -p), over = A && A.k === 'vault' ? Math.max(0, Math.min(1, u / 0.2, (1 - u) / 0.2)) : 0;
        const hy = -0.02 + 0.04 * lead - 0.04 * d, hz = 0.91 - 0.02 * low - trot * (0.09 - 0.06 * run) - d * (0.37 + 0.02 * go) - 0.05 * over, cx = -0.12 * over, cy = 0.02 * low + lead * (f > 0 ? 0.09 : 0.05) + 0.03 * run + d * (0.07 + 0.04 * go) - p * (0.04 + 0.08 * low) + 0.15 * over, cz = 1.29 - 0.02 * low - trot * (0.1 - 0.05 * run) - d * (0.41 + 0.05 * go) - 0.1 * over;
        const hx = 0.095 * a + 0.04 * trot * g - 0.15 * over, ey = 0.02 + 0.03 * low + 0.05 * a + lead * (f > 0 ? 0.13 : 0.06) + 0.07 * run + d * (0.16 - 0.02 * a + 0.05 * go) - p * (0.24 + 0.08 * low) + 0.23 * over, ez = 1.64 - 0.02 * low - 0.09 * a - trot * (0.1 - 0.04 * run) - d * (0.42 + 0.05 * a + 0.07 * go) - 0.1 * down * (0.4 + 0.6 * low) - 0.12 * over;
        const [L0, L1, L2, L3] = RV_LEGS, l = i => { const x = L0[i] + (L1[i] - L0[i]) * d, y = L2[i] + (L3[i] - L2[i]) * d; return x + (y - x) * go; }, leg = i => { const k = at(l(i), l(i + 1), l(i + 2)); return [[...at(i ? -0.085 : 0.085, hy, hz - 0.06), ...k, 0.07, 0], [...k, ...at(l(i + 3), l(i + 4), l(i + 5)), 0.055, 0]]; };
        return [[...at(hx, ey, ez - 0.03), ...at(hx, ey, ez + 0.02), 0.1, 2], [...at(cx - 0.06, cy, cz), ...at(cx + 0.06, cy, cz), 0.135, 1], [...at(cx, cy, cz + 0.02), ...at(cx + 0.4 * (hx - cx), cy + 0.35 * (ey - cy), cz + 0.15), 0.1, 1], [...at(0, hy, hz), ...at(cx, cy, cz - 0.06), 0.13, 1], ...leg(0), ...leg(6)];
    }
    // Along a line from o: the first of the others before far, as he stood on the shooter's screen (q.seen, if somebody put that there). { q, part, t, p } or null.
    function rvShot(m, r, o, d, far) {
        let hit = null; for (const q of m.players) {
            if (q === r || q.side === r.side || q.state !== 'up') continue; const b = q.seen === undefined ? q : q.seen; if (!b) continue; const x = b.x - o[0], y = b.y - o[1], z = (b.z || 0) + 0.9 - o[2], s = x * d[0] + y * d[1] + z * d[2]; if (s < -1.2 || s > far + 1.2 || (x - d[0] * s) ** 2 + (y - d[1] * s) ** 2 + (z - d[2] * s) ** 2 > 1.4) continue;
            // An arm's breadth before the face is no arm: head first, if both are there.
            const key = r.seat + 8 * r.shots; if (b.shapedFor !== key || b.shapedAt !== r.t) { b.shape = rvBody(b); b.shapedFor = key; b.shapedAt = r.t; }
            let near = null; for (const [ax, ay, az, bx, by, bz, w, part] of b.shape) { const t = rvMeet(o, d, ax, ay, az, bx - ax, by - ay, bz - az, w); if (t > 0 && t < far && (!near || t < near.t - (near.part === 2 ? 0.25 : 0) || (part === 2 && t < near.t + 0.25))) near = { q, part, t }; } if (near && (!hit || near.t < hit.t)) hit = near;
        }
        if (hit) hit.p = o.map((v, i) => v + d[i] * hit.t); return hit;
    }
    // How far along a line it enters a round bar from a, u long, w thick; -1: it does not.
    function rvMeet(o, d, ax, ay, az, ux, uy, uz, w) {
        const wx = o[0] - ax, wy = o[1] - ay, wz = o[2] - az, A = ux * ux + uy * uy + uz * uz, B = ux * d[0] + uy * d[1] + uz * d[2], D = ux * wx + uy * wy + uz * wz, E = d[0] * wx + d[1] * wy + d[2] * wz, n = A - B * B, x = Math.max(0, Math.min(1, n > 1e-9 ? (D - B * E) / n : 0)), t = B * x - E, gap = (wx + d[0] * t - ux * x) ** 2 + (wy + d[1] * t - uy * x) ** 2 + (wz + d[2] * t - uz * x) ** 2; return gap >= w * w ? -1 : t - Math.sqrt(w * w - gap);
    }

    // ── What a hit does ───────────────────────────────────────────────
    const rvForce = (gun, d, part) => { const G = RG_GUNS[gun], V = RV_GUNS[gun]; return G.hurt * V.k * rgForce(V.range ? V : G, d) * (part === 2 ? V.head : part ? 1 : V.leg); };
    // n of q's health, by r (or nobody) with what, from where. The pellets of one shot are told as one hit. True: that was the end of him.
    function rvHurt(m, q, n, r, gun, head, from) {
        if (q.state !== 'up' || q.safe > 0 || q.away || m.over || m.calm > 0 || !(n > 0)) return false; q.hp -= n; q.sore = RV_REST[0]; const dead = q.hp <= 0, had = r && r.told; if (had && had.who === q && had.shot === r.shots && had.gun === gun) { had.felt.n += n; if (head) had.felt.head = true; } else { rgSay(q, 'struck', { n, from: from.slice(), head, by: r ? r.seat : -1 }); if (r) r.told = { who: q, shot: r.shots, gun, felt: q.ev[q.ev.length - 1] }; if (r && r !== q && !RG_GUNS[gun] && gun !== 'knife') rgSay(r, 'hit', { by: r.seat, who: q.seat, head }); }
        if (!dead) return false; q.hp = 0; rxFall(q); const at = rlSpot(m.w, q.x, q.y, q.z), lies = q.arms.filter(a => RG_SPECIAL.includes(a) || (a === q.arm && a !== 'pistol')).flatMap(a => (rgRounds(q, a) > 0 ? [['gun', a, rlIn(q, a)]].concat(RG_SPECIAL.includes(a) && q.bag[a] > 0 ? [['ammo', a, q.bag[a]]] : []) : [])); if (at) { rlLay(m, 'fallen', at[0], at[1], { z: at[2], nades: Math.min(2, q.nades.n), kits: Math.min(1, q.kits.n) }); const b = lies.length && rlSpot(m.w, at[0] + 0.7, at[1] + 0.4, at[2]); if (b) rlLay(m, 'pile', b[0], b[1], { z: b[2], goods: lies, lasts: RL_DEAD }); } Object.assign(q, { state: 'dead', back: RV_BACK, act: { k: 'dead', t: 0, T: 99 }, mend: null, reload: 0, load: null, vx: 0, vy: 0, helps: false }); q.tally.deaths++; const own = !r || r === q || r.side === q.side; rmSay(m, 'kill', { by: own ? -1 : r.seat, who: q.seat, gun, head }); rgSay(q, 'died', { by: own ? -1 : r.seat, gun }); if (own) return true;
        r.tally.kills++; if (head) r.tally.heads++; r.score += head ? 125 : 100; const s = ++m.score[r.side]; rmSay(m, 'point', { side: r.side, score: s }); if (s >= m.to || m.sudden) rvEnd(m, r.side); else if (s === m.to - 1) rmSay(m, 'last', { side: r.side }); return true;
    }
    // The knife: who stands before you, near enough. From behind it is the end of him.
    function rvReach(m, r) { const f = [Math.sin(r.yaw), Math.cos(r.yaw)]; let near = null, best = 1.75; for (const q of m.players) { if (q === r || q.side === r.side || q.state !== 'up') continue; const b = q.seen === undefined ? q : q.seen; if (!b) continue; const x = b.x - r.x, y = b.y - r.y, d = Math.hypot(x, y); if (d < best && Math.abs((b.z || 0) - r.z) < 1 && x * f[0] + y * f[1] > 0.5 * d && rmClear(m.w, [r.x, r.y, r.z + 1.2], [b.x, b.y, (b.z || 0) + 0.9])) { best = d; near = { q, back: f[0] * Math.sin(b.yaw) + f[1] * Math.cos(b.yaw) > 0.5, p: [b.x - f[0] * 0.16, b.y - f[1] * 0.16, (b.z || 0) + 1.3 - 0.4 * (b.duck || 0)] }; } } return near; }
    // A blast: whoever threw it, or shot at the barrel, hurts the others and himself, never his own. Behind something it is far less.
    function rvBoom(r, m, p, kind) {
        const B = RX_BLAST[kind], from = [p[0], p[1], Math.max(p[2], 0.1) + 0.45], over = kind === 'car' ? [p[0], p[1], 2] : from, near = (c, half) => { const d = Math.hypot(...pcSub(c, from)); return d >= B.r ? 0 : (1 - d / B.r) * (d < 1 || rmClear(m.w, over, c) ? 1 : half); };
        m.booms.push({ p: p.slice(), kind, t: 0, seed: m.rnd() }); m.burns.push({ p, s: B.r * 0.42, t: 0, turn: m.rnd() * 0.99 }); if (m.burns.length > 14) m.burns.shift(); rmSay(m, 'boom', { p: p.slice(), kind, by: r ? r.seat : -1 }); for (const t of m.things) { if (t.gone) continue; const k = near([t.x, t.y, 0.9], 0.6); if (k > 0.12) rxHurt(r, t, B.hurt * k * (t.kind === 'car' ? 5 : 1), null, k); }
        for (const q of m.players) { if (q.state !== 'up' || q.away || (q !== r && r && q.side === r.side)) continue; const k = near([q.x, q.y, q.z + 1.1 - 0.5 * q.duck], 0.25); if (!(k > 0)) continue; const a = q.x - from[0], b = q.y - from[1], l = Math.hypot(a, b) || 1; if (!(q.safe > 0)) { q.vx += a / l * 5 * k; q.vy += b / l * 5 * k; } rvHurt(m, q, B.hurt * k * RV_BLAST * (q.act && q.act.k === 'roll' ? 0.6 : 1), r, kind === 'nade' ? 'nade' : kind, false, from); }
    }

    // ── The event ─────────────────────────────────────────────────────
    // What a player may do is asked here on both sides, the server's and his own tab's: so it goes by his own state only. Without a yard there is no such event.
    const rvIdle = { f: 0, s: 0, run: false, duck: false, ads: false, fire: false, trig: false, reload: false, jump: false, roll: false, melee: false, nade: false, help: false, heal: false, arm: undefined };
    if (typeof rwWorld === 'function') RG_MORE.teams = {
        gun: 'smg', arms: ['smg', 'pistol'], guns: ['smg', 'pistol', 'eagle', 'shotgun', 'rifle', 'nade'], room: 'yard', hall: 'yard', world: rwWorld,
        ready(G) { const ok = rkReady(G, 'yard'); if (G && G.body) rsInit(G); if (ok && G.arms) Object.keys(IV_ROUND).forEach(a => rlLies(G, a)); return ok && !!G.squad && G.squad.ready; },
        input(r, inp) { r.helps = !!inp.help && r.state === 'up' && !(r.wait > 0); if (!r.match || (r.state === 'up' && !(r.wait > 0))) return; const i = inp.arm; if (typeof i === 'number' && (RV_PICK[i] || i === 3)) { if (i === 3) r.hip = r.hip === 'eagle' ? 'pistol' : 'eagle'; else r.pick = RV_PICK[i]; if (r.state === 'up') rvArm(r); } Object.assign(inp, rvIdle); },
        step(r, dt, inp) { if (r.wait > 0) r.wait = Math.max(0, r.wait - dt); if (!r.over && r.match) rxHands(r, dt, inp); if (r.toss && r.toss.k === 'throw') r.safe = 0; },
        shot(r, o, d, wall, more) {
            const m = r.match, h = rvShot(m, r, o, d, wall.d); r.safe = 0; if (!h) { if (wall.d < 90) rxShot(r, m, o.map((v, i) => v + d[i] * wall.d), r.gun, wall.d); return null; } if (r.landed !== r.shots) { r.landed = r.shots; r.hits++; }
            rgSay(r, more ? 'pellet' : 'shot', { p: h.p, n: d.map(v => -v), kind: h.q.safe > 0 ? 'armour' : 'flesh', d: h.t }); if (!(h.q.safe > 0)) rmSay(m, 'hit', { by: r.seat, who: h.q.seat, head: h.part === 2, p: h.p, d }); rvHurt(m, h.q, rvForce(r.arm, h.t, h.part), r, r.arm, h.part === 2, o); return { p: h.p, t: h.q, head: h.part === 2 };
        },
        healed: rmHealed, fell(r, v) { rvHurt(r.match, r, 11 * (v - RG_HURTS) + 6, null, 'fall', false, [r.x, r.y, r.z]); },
        blow(r) { const m = r.match, h = rvReach(m, r); r.safe = 0; if (!h) return false; rgSay(r, 'cut', { p: h.p }); if (!(h.q.safe > 0)) rmSay(m, 'hit', { by: r.seat, who: h.q.seat, head: false, p: h.p, d: [Math.sin(r.yaw), Math.cos(r.yaw), 0] }); rvHurt(m, h.q, RV_KNIFE[h.back ? 1 : 0], r, 'knife', false, [r.x, r.y, 1.2]); return true; }
    };

    // ── To the eye ────────────────────────────────────────────────────
