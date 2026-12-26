    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE MATCH (zombies: who is there, what hits them, what they do to you; no drawing, no DOM)
    // ═══════════════════════════════════════════════════════════════════
    // It moves in steps of RM_TICK; the picture goes between the last two (rmShow), and a shot meets what the picture showed. m: the match; r or p: a player, a run of
    // range-core.js with his health, cards and points; r.match: his match; m.players: everyone. Alone or up to four, the rules are the same. What happens is told in everyone's ev.
    //   rmNew, rmJoin           a match in a street; somebody who plays in it
    //   rmStep, rmShow          on by dt; as it looks right now
    //   rmShot, rmHit, rmCut    a bullet's way, what it does, the knife
    //   rmWays                  the floor in half-metre squares, and which way leads to you
    const RM_TICK = 1 / 30, RM_ALIVE = 24, RM_DEAD = 9;
    // What a bullet takes is its gun's (RG_GUNS.hurt), by how far it came (rgForce) and what it went through; how many times that counts: 0 a limb, 1 the trunk, 2 a head, 3 the neck, 4 the hips.
    const RM_WHERE = [0.7, 1, 3, 1.5, 1], RM_KNIFE = 130, RM_VEST = 0.3;
    // What a skull holds, and the officer's helmet before it: the same in every wave, two hits and three of the SMG.
    const RM_HEAD = 131, RM_HAT = 190;
    // The brute, every fifth wave: his skull, or this much of anything else; he charges from this far, at this speed, for so long; what his blow takes.
    const RM_BRUTE = { every: 5, head: 792, hp: 1500, far: [5, 13], speed: 6, wind: 0.9, run: 1.5, hurt: 32, push: 7 };
    // A bite, in seconds and metres: how near it starts, when it lands, when it is over, the rest before the next, what it takes. One that crawls bites lower and for less.
    const RM_BITE = { reach: 1.25, wind: 0.42, over: 0.95, rest: 0.5, hurt: 20 }, RM_HP = 100, RM_HEAL = [7, 1.6];    // health comes back by itself: s after the last hit, a second
    // Blood thirst: below this health you smell of it, this far; how likely one that can turn does so in a second; how fast it runs then; how long at least; how many
    // of those alive at most.
    const RM_THIRST = { hp: 60, far: 12, odds: 0.3, speed: 3.9, last: 7, share: 0.34 };
    // Limbs that may be gone when one comes in: bones, a bit each. Of a walker an arm; of a crawler its legs.
    // What an arm or a leg takes before it comes off, a bullet's damage; how long one that loses a leg is going over, s.
    const RM_TEAR = 58, RM_TRIP = 0.95;
    const rmBits = (...l) => l.reduce((s, b) => s | (1 << b), 0), RM_ARMS = [rmBits(7, 8), rmBits(10, 11), rmBits(6, 7, 8), rmBits(9, 10, 11), rmBits(8), rmBits(11)], RM_LEGS = [rmBits(13, 14, 16, 17), rmBits(12, 13, 14, 16, 17), rmBits(13, 14, 15, 16, 17), rmBits(12, 13, 14), rmBits(15, 16, 17), rmBits(12, 13, 14, 15, 16, 17)];
    // Where a body can be hit, as it was sculpted: [bone, one end, the other, how thick, where].
    const RM_PARTS = [[4, [0, -0.01, 1.655], [0, 0.012, 1.705], 0.102, 2], [3, [0, -0.022, 1.47], [0, -0.012, 1.57], 0.06, 3], [2, [-0.15, -0.012, 1.415], [0.15, -0.012, 1.415], 0.075, 1], [2, [-0.07, -0.004, 1.33], [0.07, -0.004, 1.33], 0.138, 1], [2, [-0.06, 0, 1.21], [0.06, 0, 1.21], 0.132, 1], [1, [-0.055, 0.002, 1.1], [0.055, 0.002, 1.1], 0.125, 1], [0, [-0.07, -0.01, 0.95], [0.07, -0.01, 0.95], 0.125, 4],
        ...[1, -1].flatMap(s => { const b = s > 0 ? 0 : 3, m = v => [v[0] * s, v[1], v[2]]; return [[6 + b, m([0.19, -0.012, 1.405]), m([0.381, -0.022, 1.213]), 0.064, 0], [7 + b, m([0.381, -0.022, 1.213]), m([0.553, 0.008, 1.032]), 0.052, 0], [8 + b, m([0.565, 0.01, 1.018]), m([0.625, 0.022, 0.95]), 0.05, 0], [12 + b, m([0.094, -0.006, 0.88]), m([0.112, 0.006, 0.49]), 0.092, 0], [13 + b, m([0.112, 0.006, 0.49]), m([0.118, -0.018, 0.1]), 0.076, 0], [14 + b, m([0.116, -0.03, 0.045]), m([0.13, 0.13, 0.04]), 0.05, 0]]; })];

    // ── The floor ─────────────────────────────────────────────────────
    // For somebody on foot; the dead go by rmField (range-climb.js).
    function rmWays(w) {
        const W = w.W * 2, H = w.H * 2, at = (x, y) => Math.floor(x * 2) + W * Math.floor(y * 2), far = new Int32Array(W * H), flat = new Int32Array(W * H), row = Array.from({ length: 16 }, () => []);
        // 0 open, 1 shut, 2 something to climb, 3 rubble to walk over: made once for all who walk there, each thing asked only of the squares it can touch.
        const cell = (i, j) => { const x = i / 2 + 0.25, y = j / 2 + 0.25; let k = w.at(i >> 1, j >> 1) === ' ' ? 1 : 0; for (const b of w.solids) { if (k === 1) break; const e = Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), y - Math.max(b.y0, Math.min(b.y1, y))); if (e >= 0.27 || b.lo > 1.7) continue; k = b.h > RG_CLIMB ? 1 : b.kind === 'heap' ? Math.max(k, 3) : 2; } shut[i + W * j] = k; };
        if (!w.squares || w.squares.of !== w.solids) {
            const s = new Uint8Array(W * H), to = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v * 2))); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (w.at(i >> 1, j >> 1) === ' ') s[i + W * j] = 1;
            for (const b of w.solids) { if (b.lo > 1.7) continue; for (let j = to(b.y0 - 0.6, H); j <= to(b.y1 + 0.6, H); j++) for (let i = to(b.x0 - 0.6, W); i <= to(b.x1 + 0.6, W); i++) { const e = i + W * j, x = i / 2 + 0.25, y = j / 2 + 0.25; if (s[e] === 1 || Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), y - Math.max(b.y0, Math.min(b.y1, y))) >= 0.27) continue; s[e] = b.h > RG_CLIMB ? 1 : b.kind === 'heap' ? Math.max(s[e], 3) : 2; } }
            w.squares = { of: w.solids, s };
        }
        const shut = w.squares.s.slice();
        // Something at (x, y) is gone: only the squares round it are looked at again.
        const redo = (x, y) => { const a = Math.floor(x * 2), b = Math.floor(y * 2); for (let j = Math.max(0, b - 2); j <= Math.min(H - 1, b + 2); j++) for (let i = Math.max(0, a - 2); i <= Math.min(W - 1, a + 2); i++) cell(i, j); };
        // From (x, y) outwards: how far it is from everywhere, climbing dear; low: for one that crawls, dearer still. In a corner your own square counts as shut: it starts from every open one you could touch. more: other places to start from; f: a list of its own to write that to.
        const COST = [[1, 0, 3, 2], [1, 0, 9, 2]], flood = (x, y, low, more, f = low ? flat : far) => {
            const cost = COST[low ? 1 : 0], put = (x, y) => { const s = at(x, y); if (!(s >= 0 && s < W * H)) return; f[s] = 0; row[0].push(s); left++;
            if (shut[s] === 1) for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const a = Math.floor(x * 2) + i, b = Math.floor(y * 2) + j, e = a + W * b; if (a < 0 || b < 0 || a >= W || b >= H || shut[e] === 1 || !rmClear(w, [x, y, 1.6], [a / 2 + 0.25, b / 2 + 0.25, 1.6])) continue; f[e] = 1; row[1].push(e); left++; } };
            let left = 0; f.fill(1e6); row.forEach(q => { q.length = 0; }); put(x, y); if (more) more.forEach(q => put(q[0], q[1]));
            for (let d = 0; left > 0; d++) { const q = row[d & 15]; for (let n = 0; n < q.length; n++) { const c = q[n]; left--; if (f[c] !== d) continue; for (const o of [1, -1, W, -W]) { const e = c + o; if (e < 0 || e >= W * H) continue; const k = shut[e]; if (k === 1) continue; const v = d + cost[k]; if (v < f[e]) { f[e] = v; row[v & 15].push(e); left++; } } } q.length = 0; }
        };
        // Which way is down from here: the best of the eight squares round it, never across a corner.
        const down = (x, y, low, f = low ? flat : far) => { const q = at(x, y), no = e => shut[e] === 1; const in_ = !no(q); let best = in_ ? f[q] : 1e6, o = null; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const e = q + i + W * j; if ((i || j) && !no(e) && (!in_ || (!no(q + i) && !no(q + W * j))) && f[e] < best) { best = f[e]; o = [Math.floor(x * 2) / 2 + 0.25 + i / 2 - x, Math.floor(y * 2) / 2 + 0.25 + j / 2 - y]; } } return o; };
        return { at, shut, far, flat, flood, down, redo };
    }
    // Out of what stands there, r wide.
    // step: what it goes over, at its own height.
    function rmFree(w, b, r, step = 0.45) { const z = b.z || 0; for (const q of w.soft ? rgIndex(w).at(b.x, b.y).s : w.solids) { if (q.kind === 'heap' || q.h <= z + step || (q.lo || 0) > z + 1.5 || b.x <= q.x0 - r || b.x >= q.x1 + r || b.y <= q.y0 - r || b.y >= q.y1 + r) continue; const px = Math.max(q.x0, Math.min(q.x1, b.x)), py = Math.max(q.y0, Math.min(q.y1, b.y)), e = Math.hypot(b.x - px, b.y - py); if (e < r && e > 1e-6) { b.x = px + (b.x - px) / e * r; b.y = py + (b.y - py) / e * r; } } }
    const rmIn = (w, x, y, z = 0) => rgStand(w, x, y, z + 0.45) < -9 || rgIndex(w).at(x, y).s.some(q => q.kind !== 'heap' && q.h > z + 0.45 && (q.lo || 0) < z + 1.5 && x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1);
    // Where a seat begins: side by side across the street, clear of what stands there.
    const rmSpot = (w, seat) => { const [x, y] = w.start, a = w.face || 0, s = [0, -1, 1, -2][seat] || 0, b = { x: x + Math.cos(a) * s, y: y - Math.sin(a) * s }; rmFree(w, b, 0.36); return [b.x, b.y]; };
    // Is nothing in the way between two points at these heights?
    const rmClear = (w, a, b, all) => { const d = pcSub(b, a), l = Math.hypot(...d); return rgCast(w, a, d.map(v => v / l), all).d > l - 0.02; };

    // ── Who is there ──────────────────────────────────────────────────
    // w: the street; o: { officer: the wave the first riot officer comes in }.
    function rmNew(w, rnd, o = {}) { const m = { w, o, rnd, players: [], t: 0, acc: 0, flood: 0, id: 0, wave: 0, all: 0, due: 0, next: 0, calm: 0.4, foes: [], hats: [], ways: rmField(w), brutes: 0, lift: false, over: false, lost: 0 }; rxNew(m); rlNew(m); return m; }
    // state: up; down: no health left, he lies there for RM_DOWN s (bleed) unless a mate holds him up (help); out: he watches until the wave is over; gone: out by the lift, or left. away: his line is dead, he stands there and nothing touches him.
    const RM_DOWN = 30, RM_HELP = 3, RM_NEAR = 1.4, RM_MANY = [1, 1, 2.3, 3.6, 5];
    function rmJoin(m, p, seat = m.players.length) {
        Object.assign(p, { match: m, seat, state: 'up', bleed: 0, help: 0, hp: RM_HP, most: RM_HP, arms: (p.C.arms || []).map(a => (RG_HIPS.includes(a) && p.hip) || a), guns: {}, sore: 0, dying: 0, hand: null, draws: 3, cards: {}, board: 0, won: false, tally: { down: 0, heads: 0, officers: 0, bossed: 0, helped: 0 } }); rxJoin(p); rlPack(p); p.kits = { n: 1 }; p.mend = null; m.players.push(p); return p;
    }
    // Those who stand; how many play at all; telling everyone.
    const rmUp = m => m.players.filter(p => p.state === 'up' && !p.dying && !p.away), rmMany = m => Math.max(1, m.players.filter(p => p.state !== 'gone').length), rmSay = (m, k, o) => { for (const p of m.players) if (p.state !== 'gone') rgSay(p, k, o); };
    const rmNear = (l, x, y) => { let best = l[0], d = 1e9; for (const p of l) { const e = Math.hypot(p.x - x, p.y - y); if (e < d) { d = e; best = p; } } return best; };
    const rmSize = n => Math.round(6 + 3.8 * n), rmOfficers = (m, n) => { const from = m.o.officer || 6; return n < from ? 0 : Math.round((1 + Math.floor((n - from) / 2)) * RM_MANY[rmMany(m)] * (rmMany(m) > 1 ? 0.7 : 1)); }, rmLiving = m => m.foes.filter(b => !b.fall).length;
    // kind: walker, crawler, officer. Every walker has its own gait; one in eight has lost an arm. Those whole and quick on their feet can turn blood-thirsty (hot).
    function rmFoe(m, kind, x, y, yaw) {
        const id = ++m.id, n = Math.max(1, m.wave), brute = kind === 'brute', boss = kind === 'officer' || brute, low = kind === 'crawler', gait = boss ? 'heavy' : low ? 'shamble' : Object.keys(RB_GAITS)[Math.floor(m.rnd() * 5)], S = rbStyle(id * 3 + 1, gait), k = m.rnd(), lost = low ? RM_LEGS[Math.floor(m.rnd() * RM_LEGS.length)] : !boss && m.rnd() < 0.13 ? RM_ARMS[Math.floor(m.rnd() * RM_ARMS.length)] : 0;
        if (brute) Object.assign(S, { size: 1.27, wide: 1.2, step: 0.92, lean: 0.34, beat: 0.8, up: [0.3, 0.3] }); const tier = Math.max(1, Math.round(n / RM_BRUTE.every)), many = brute ? rmMany(m) / (rmMany(m) > 2 ? 2 : 1) * 1.2 - 0.2 : 1;
        const b = { id, kind, brute, charge: 3, x, y, z: 0, yaw, S, hp: Math.round((100 + 15 * Math.min(9, n - 1)) * Math.pow(1.1, Math.max(0, n - 10)) * (brute ? 0 : boss ? 1.3 : 1)) + (brute ? RM_BRUTE.hp * (0.6 + 0.4 * tier) * many : 0), head: brute ? (RM_BRUTE.head + 264 * (tier - 1)) * many : RM_HEAD, hat: boss && !brute ? RM_HAT : 0, lost, low, hot: !boss && !lost && gait !== 'limp' && gait !== 'stiff' && m.rnd() < 0.5, rage: 0, wild: 0, bold: !low && !brute && !lost && m.rnd() < 0.55, climb: null, ph: m.rnd(), skin: brute ? 2 : boss ? 4 : Math.floor(m.rnd() * 4), dye: Math.floor(m.rnd() * 4), legs: 0.7 * m.rnd() - 0.45, worn: boss && !brute ? 2 : 0,
            v: low ? (0.62 + 0.3 * k) * (1 + 0.02 * n) : (boss ? 1.1 : 1.15 + 0.45 * k) * S.step * S.size * S.beat * (1 + 0.03 * Math.min(10, n)) * (1 + 0.08 * (rmMany(m) - 1)), way: 3 * m.rnd(), t: 20 * m.rnd(), go: 0, st: 'walk', at: 0, rest: 0.4, wall: null, tilt: 0, flat: low ? 1 : 0, vz: 0, jolt: [0, 0, 0], push: [0, 0], bite: 0, sore: 0, fall: null, gone: 0, cuts: [], torn: [0, 0, 0, 0], lame: false, trip: 0, sees: false, say: 1 + 5 * m.rnd(), look: {} };
        b.full = b.hp; b.heads = b.head; b.was = rmMark(b); m.foes.push(b); return b;
    }
    const rmMark = b => ({ x: b.x, y: b.y, z: b.z, yaw: b.yaw, way: b.way, t: b.t, go: b.go, bite: b.bite, jolt: b.jolt.slice(), u: b.fall ? b.fall.u : 0, ph: b.ph, rage: b.rage, c: b.climb ? b.climb.t : 0, trip: b.trip, tilt: b.tilt, flat: b.flat });
    // Where the next one comes in: out of everyone's sight and not on top of anybody; if every way in is seen, the furthest. Where they could come from all round (w.sides: how far off the middle, of
    // the place's length), each wave keeps to a side of its own, or whoever is new to it is surrounded.
    const RM_WAYS = [3, 24];    // of the hidden ways in the nearest so many, or all within so many metres: in a large place a wave would walk for half a minute
    function rmGate(m, low, all) {
        const side = g => !m.from || (g[0] - m.w.W / 2) * m.from[0] / m.w.W + (g[1] - m.w.H / 2) * m.from[1] / m.w.H > m.w.sides, far = g => Math.min(...all.map(r => Math.hypot(g[0] - r.x, g[1] - r.y))), open = m.w.gates.filter(g => far(g) > 8 && !m.foes.some(b => !b.fall && Math.hypot(b.x - g[0], b.y - g[1]) < 0.8)), dark = open.filter(g => !all.some(r => rmClear(m.w, [r.x, r.y, r.z + 1.6], [g[0], g[1], 1.3]))), here = dark.filter(side); if (here.length) dark.splice(0, dark.length, ...here); if (dark.length > RM_WAYS[0]) dark.sort((a, b) => far(a) - far(b)).length = Math.max(RM_WAYS[0], dark.filter(g => far(g) < RM_WAYS[1]).length);
        if (low && dark.length) return dark.sort((a, b) => far(a) - far(b))[0];
        return dark.length ? dark[Math.floor(m.rnd() * dark.length)] : open.sort((a, b) => far(b) - far(a))[0] || null;
    }
    function rmWave(m) {
        m.wave++; if (m.w.sides) { const a = 6.2832 * m.rnd(); m.from = [Math.cos(a), Math.sin(a)]; } m.all = Math.round(rmSize(m.wave) * RM_MANY[rmMany(m)]); m.due = m.all - m.early; m.early = m.air = 0; m.bosses = rmOfficers(m, m.wave); m.next = 0; m.brutes = m.wave % RM_BRUTE.every ? 0 : (m.wave >= 20 ? 2 : 1) + (rmMany(m) > 2 ? 1 : 0); m.lift = false; m.players.forEach(p => { p.hand = null; }); rmSay(m, 'wave', { n: m.wave, all: m.all, bosses: m.bosses, brute: m.brutes });
        // The first ones stand in the street already, the officer among them.
        if (m.wave === 1 && m.w.first) m.w.first.slice(0, m.due).forEach(([x, y, who]) => { const r = rmNear(m.players, x, y), on = who === 'officer' && m.bosses > 0; if (on) m.bosses--; rmFoe(m, on ? 'officer' : who === 'crawler' ? who : 'walker', x, y, Math.atan2(r.x - x, r.y - y)); m.due--; });
    }

    // ── A step ────────────────────────────────────────────────────────
    function rmStep(m, dt) { m.acc = Math.min(0.2, m.acc + dt); while (m.acc >= RM_TICK) { m.acc -= RM_TICK; rmTick(m, RM_TICK); if (m.over) return; } }
    // One player's health: it comes back after a while; one who is down bleeds, but not while a mate holds him. True: that was the end of the match.
    function rmTend(m, p, dt) {
        if (p.state === 'down') {
            const mate = m.players.find(q => q !== p && q.state === 'up' && !q.dying && q.helps && !q.act && Math.hypot(q.x - p.x, q.y - p.y) < RM_NEAR); p.by = mate ? mate.seat : -1; if (mate) { p.help += dt; if (p.help >= RM_HELP) { mate.tally.helped++; mate.score += 100; rmRise(m, p, 50); rmSay(m, 'raised', { seat: p.seat, by: mate.seat }); } } else { p.help = Math.max(0, p.help - 2 * dt); p.bleed -= dt; if (p.bleed <= 0) { p.state = 'out'; rmSay(m, 'lost', { seat: p.seat }); } }
        } else if (p.state !== 'up') return false;
        else if (p.dying) { p.dying -= dt; if (p.dying <= 0) { rgEnd(p); m.over = true; return true; } }
        else { p.sore = Math.max(0, p.sore - dt); if (!p.sore && p.hp < p.most) p.hp = Math.min(p.most, p.hp + RM_HEAL[1] * dt); }
        return false;
    }
    // A pack put on, a fall too deep: for the matches' C.
    const rmHealed = r => { r.hp = Math.min(r.most, r.hp + RG_KIT.gives); r.sore = 0; }, rmFell = (r, v) => rmHurt(r, 11 * (v - RG_HURTS) + 6, [r.x, r.y, r.z], 'fell');
    const rmRise = (m, p, hp) => Object.assign(p, { state: 'up', hp: Math.min(p.most, hp), help: 0, bleed: 0, sore: 2, act: null });
    function rmTick(m, dt) {
        m.t += dt; m.foes.forEach(b => { b.was = rmMark(b); }); m.hats.forEach(h => { h.was = [h.x, h.y, h.z]; });
        for (const p of m.players) if (rmTend(m, p, dt)) return;
        // More than one, and nobody stands any more: a moment, then it is over for all.
        const many = m.players.length > 1, stand = many ? rmUp(m) : m.players; if (many && !stand.length) { m.lost += dt; if (m.lost > 2.4 || !m.players.some(p => p.state === 'down' || p.state === 'out')) { m.players.forEach(p => { if (p.state !== 'gone') rgEnd(p); }); m.over = true; return; } } else m.lost = 0;
        // Waves: one after the other, a breath between them.
        if (m.calm > 0) { m.calm -= dt; if (m.calm <= 0) { m.players.forEach(p => { if (p.hand) rmPick(p, 0); }); rmWave(m); } }
        else if (m.due > 0) { m.next -= dt; if (m.next <= 0 && stand.length && rmLiving(m) < Math.min(RM_ALIVE + 3 * (rmMany(m) - 1), (8 + 2.4 * m.wave) * RM_MANY[rmMany(m)])) if (stand.every(r => r.hp < 40 && m.foes.filter(b => !b.fall && Math.hypot(b.x - r.x, b.y - r.y) < 5).length > 3)) m.next = 1; else { const brute = m.brutes > 0 && m.due < m.all * 0.7, boss = !brute && m.bosses > 0 && m.rnd() < 0.4, low = !brute && !boss && m.rnd() < 0.16, g = rmGate(m, low, stand); if (g) { const r = rmNear(stand, g[0], g[1]); if (boss) m.bosses--; if (brute) { m.brutes--; rmSay(m, 'brute', { p: [g[0], g[1], 1.8] }); } rmFoe(m, brute ? 'brute' : boss ? 'officer' : low ? 'crawler' : 'walker', g[0] + 0.3 * (m.rnd() - 0.5), g[1] + 0.3 * (m.rnd() - 0.5), Math.atan2(r.x - g[0], r.y - g[1])); m.due--; } m.next = (0.35 + 0.75 * m.rnd()) / RM_MANY[rmMany(m)]; } }
        else if (!rmLiving(m)) {
            m.lift = m.wave >= RM_OUT; m.calm = m.lift ? 20 : RM_REST;
            for (const p of m.players) { if (p.state === 'gone') continue; if (p.state !== 'up') { const w = m.w.start, back = p.state === 'out'; if (back) { [p.x, p.y] = rmSpot(m.w, p.seat); p.z = p.vx = p.vy = p.vz = 0; } rmRise(m, p, back ? p.most : 50); rmSay(m, 'back', { seat: p.seat }); } p.sore = 0; p.hand = rmDeal(p); }
            rmSay(m, 'clear', { n: m.wave, lift: m.lift }); rlCache(m);
        }
        rlPlan(m); rlTick(m, dt);
        // In the lift, while it stands open: two seconds and you are out.
        if (m.lift && m.calm > 0) for (const r of stand) {
            if (r.dying) continue; const L = m.w.lift, on = L && r.x > L[0] && r.x < L[1] && r.y > L[2] && r.y < L[3]; r.board = on ? (r.board || 0) + dt : 0; if (on) m.calm = Math.max(m.calm, 1); if (r.board < 2) continue;
            r.won = true; r.score = Math.round(r.score * 1.25); rgSay(r, 'out'); rgEnd(r); if (!many) { m.over = true; return; } r.state = 'gone'; rmSay(m, 'left', { seat: r.seat, won: true }); if (m.players.every(p => p.state === 'gone')) { m.over = true; return; }
        }
        if ((m.flood -= dt) <= 0 && stand.length) { m.flood = 0.2; m.ways.flood(stand.map(p => [p.x, p.y, p.z])); for (const p of stand) rmSmell(p, m); }
        for (const b of m.foes) if (b.fall) rmLie(m, b, dt); else rmWalk(rmPrey(m, b, stand), m, b, dt);
        // Lost behind something: 12 s and hardly a step, nobody near it, nobody who sees it: it comes in once more, elsewhere, or the wave would not end.
        for (const b of m.foes) {
            if (b.fall || b.climb || b.wall || b.lure) { b.here = null; continue; } const q = b.here; if (!q || Math.hypot(b.x - q[0], b.y - q[1]) > 0.8) { b.here = [b.x, b.y, m.t]; continue; } if (m.t - q[2] < 12) continue; b.here = null;
            if (stand.length && stand.every(r => Math.hypot(r.x - b.x, r.y - b.y) > 5 && !rmClear(m.w, [r.x, r.y, r.z + 1.6], [b.x, b.y, b.z + (b.low ? 0.4 : 1.3)]))) { const g = rmGate(m, b.low, stand); if (g) { [b.x, b.y] = g; b.z = 0; b.was = rmMark(b); } }
        }
        // The dead go when there are too many, or after a while; they sink.
        const dead = m.foes.filter(b => b.fall); dead.forEach((b, i) => { b.gone += dt; if ((b.gone > 14 || i < dead.length - RM_DEAD) && b.fall.u >= 1) { b.sink = true; } if (b.sink) b.z -= 0.16 * dt; });
        m.foes = m.foes.filter(b => b.z > (b.floor || 0) - 0.45); m.hats = m.hats.filter(h => rmRoll(m, h, dt));
    }
    // Whom it is after: the nearest who stands; it does not change its mind for a step's difference. Nobody left: it goes for who lies there, and only looks.
    function rmPrey(m, b, stand) {
        if (m.players.length === 1) return m.players[0]; const l = stand.length ? stand : m.players.filter(p => p.state === 'down'), old = b.prey, best = rmNear(l.length ? l : m.players, b.x, b.y);
        return (b.prey = old && l.includes(old) && Math.hypot(old.x - b.x, old.y - b.y) < 1.3 * Math.hypot(best.x - b.x, best.y - b.y) + 0.5 ? old : best);
    }
    // Your blood in the air: some of those that can will turn, never all of them.
    function rmTurn(m, b) { if (b.wild > 0 || !b.hot || b.fall) return false; const all = m.foes.filter(q => !q.fall); if (all.filter(q => q.wild > 0).length >= Math.max(1, Math.round(all.length * RM_THIRST.share))) return false; b.wild = RM_THIRST.last + 5 * m.rnd(); rmSay(m, 'thirst', { p: [b.x, b.y, 1.6], first: !m.wild }); m.wild = true; return true; }
    function rmSmell(r, m) { if (r.dying || r.hp >= RM_THIRST.hp) return; for (const b of m.foes) if (b.hot && !b.wild && !b.fall && Math.hypot(b.x - r.x, b.y - r.y) < RM_THIRST.far && m.rnd() < RM_THIRST.odds * 0.2 * (r.faint || 1)) rmTurn(m, b); }
    function rmWalk(r, m, b, dt) {
        const dx = r.x - b.x, dy = r.y - b.y, rise = r.z - b.z, d = Math.hypot(dx, dy) || 1e-6, S = b.S, fade = Math.exp(-7 * dt); b.t += dt * (1 + b.rage); b.rest = Math.max(0, b.rest - dt); b.sore = Math.max(0, b.sore - 70 * dt); b.jolt = b.jolt.map(v => v * fade);
        // The thirst lasts while you bleed, and a while longer.
        if (b.wild > 0) { b.wild -= dt; if (b.wild <= 0) b.wild = r.hp < RM_THIRST.hp + 15 && !r.dying ? 2 : 0; } b.rage += ((b.wild > 0 || (b.st === 'charge' && b.at > RM_BRUTE.wind) ? 1 : 0) - b.rage) * Math.min(1, 3 * dt);
        if (b.climb) return rmClimb(m, b, dt); if (b.wall && rmScaled(m, b, dt)) return; b.tilt *= Math.exp(-8 * dt); b.flat += Math.max(-2.2 * dt, Math.min(2.2 * dt, (b.low ? 1 : 0) - b.flat)); if (b.lame && !b.low) return rmTrip(m, b, dt); if (b.brute && b.st !== 'stagger') b.charge -= dt;
        if ((Math.floor(m.t / dt) + b.id) % 8 === 0) { const h = b.bold && !b.no ? 1.5 : 0.6; b.sees = [-0.3, 0.3].every(s => rmClear(m.w, [b.x + dy / d * s, b.y - dx / d * s, b.z + h], [r.x, r.y, r.z + h], true)); } const led = b.lure ? rlLed(m, b, r, d, dt) : null; if (led && led.stay) b.past = null;
        // One that gets nowhere: a bold one goes round after all, and any may climb what it would not have.
        if (Math.floor(m.t) !== b.sec) { b.sec = Math.floor(m.t); const p = b.past; b.stuck = !!p && b.st === 'walk' && d > 1.6 && Math.hypot(b.x - p[0], b.y - p[1]) < (b.low ? 0.12 : 0.25); b.no = b.stuck && b.bold ? 4 : Math.max(0, (b.no || 0) - 1); b.past = [b.x, b.y]; }
        // Straight at you, if you are as high and nothing is between; else by the field, which knows the walls.
        const next = led || (Math.abs(rise) < 0.5 && (b.sees || d < 1.6)) ? null : m.ways.down(b.x, b.y, b.z), to = led ? led.to : next ? [next.x, next.y] : [dx, dy], goal = led ? led.z || 0 : next ? next.z : r.z, turn = Math.atan2(to[0], to[1]) - b.yaw, a = Math.atan2(Math.sin(turn), Math.cos(turn)), quick = (b.st === 'charge' ? (b.at > RM_BRUTE.wind ? 0.5 : 4) : b.st === 'bite' ? 3.2 : b.low ? 1.3 : 2.3) * (1 + 1.6 * b.rage), reach = b.low ? 1.1 : b.brute ? 1.6 : RM_BITE.reach, wind = RM_BITE.wind * (1 - 0.42 * b.rage), over = RM_BITE.over * (1 - 0.4 * b.rage);
        let v = 0;
        if (b.st === 'stagger') { b.at -= dt; if (b.at <= 0) b.st = 'walk'; }
        else if (b.st === 'charge') {
            // He plants himself and roars, then runs straight on; he hardly turns. Whoever is in his way flies; a wall stops him and leaves him dazed.
            b.at += dt; const on = b.at > RM_BRUTE.wind; b.rage = on ? 1 : 0.4; b.bite = on ? 0 : Math.sin(Math.PI * b.at / RM_BRUTE.wind) * 0.7; if (on) v = RM_BRUTE.speed; if (on && d < 1.5 && !b.hit && Math.abs(a) < 0.9 && Math.abs(rise) < 1.4) { b.hit = true; if (rise < 0.6 && !(r.act && (r.act.k === 'roll' || r.act.k === 'vault'))) rmBitten(r, b, d); }
            if (b.at > RM_BRUTE.wind + RM_BRUTE.run || (b.hit && d > 1.6)) { b.st = 'walk'; b.charge = 5 + 3 * m.rnd(); b.rest = 0.6; }
        }
        else if (b.st === 'bite') {
            const was = b.at; b.at += dt; b.bite = Math.max(0, b.at < wind ? pcEase(b.at / wind) : 1 - Math.max(0, (b.at - 0.6 * over) / (0.4 * over))); if (b.at < wind && d > 0.8) v = b.low ? 0.7 : 1.5 + 1.8 * b.rage;
            if (was < wind && b.at >= wind && d < reach + 0.3 && Math.abs(a) < 0.9 && rise < (r.aloft ? b.low ? 0.25 : 0.5 : b.low ? 0.6 : 1.15) && rise > -1.2 && !(r.act && (r.act.k === 'roll' || r.act.k === 'vault')) && rmClear(m.w, [b.x, b.y, b.z + (b.low ? 0.5 : 1.2)], [r.x, r.y, Math.max(b.z, r.z) + (b.low ? 0.5 : 1.2)])) { rmBitten(r, b, d); rmTurn(m, b); }
            if (b.at >= over) { b.st = 'walk'; b.bite = 0; b.rest = (RM_BITE.rest + 0.4 * m.rnd()) * (1 - 0.7 * b.rage); }
        } else {
            v = (b.v + (RM_THIRST.speed - b.v) * b.rage) * Math.max(0.15, Math.cos(a)) * (d < 5 && b.sees && !b.rage ? 1.25 : led ? 1.2 : 1); if ((d < 0.95 && Math.abs(rise) < 1.15) || (led && led.stay)) v = 0;
            // The lurching one stops and goes; one on its belly moves by pulls.
            if (S.surge && !b.rage) v *= 0.75 + 0.6 * Math.max(0, Math.sin(12.566 * (b.ph + S.ph))); if (b.low) v *= 0.55 + 0.9 * Math.pow(Math.sin(6.283 * (b.ph + S.ph)), 2);
            if (d < reach && Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dy) - b.yaw), Math.cos(Math.atan2(dx, dy) - b.yaw))) < 0.6 && rise < (b.low ? 0.6 : 1.15) && rise > -1.2 && !b.rest && !r.dying && r.state === 'up') { b.st = 'bite'; b.at = 0; rmSay(m, 'snarl', { p: [b.x, b.y, b.z + (b.low ? 0.5 : 1.6)], wild: b.wild > 0 }); }
            else if (b.brute && b.charge <= 0 && b.sees && Math.abs(rise) < 0.5 && !r.dying && r.state === 'up' && d > RM_BRUTE.far[0] && d < RM_BRUTE.far[1] && Math.abs(a) < 0.5) { b.st = 'charge'; b.at = 0; b.hit = false; rmSay(m, 'roar', { p: [b.x, b.y, 2] }); }
            else if (v > 0.1) rmMount(m, b, to, d, goal);
            // The last few of a wave do not dawdle.
            if (m.due === 0 && d > 9 && rmLiving(m) < 4) v *= 1.5;
        }
        b.yaw += Math.max(-quick * dt, Math.min(quick * dt, a)); b.go += ((v > 0.05 ? 1 : 0) - b.go) * Math.min(1, 6 * dt);
        const x = b.x, y = b.y, k = Math.exp(-6 * dt); b.x += (Math.sin(b.yaw) * v + b.push[0]) * dt; b.y += (Math.cos(b.yaw) * v + b.push[1]) * dt; b.push = b.push.map(p => p * k);
        // Apart from each other, off you, out of the walls.
        for (const o of m.foes) { if (o === b || o.fall || o.climb || o.wall || Math.abs(o.z - b.z) > 1) continue; const ex = b.x - o.x, ey = b.y - o.y, e = Math.hypot(ex, ey), g = b.low || o.low ? 0.6 : 0.74; if (e < g && e > 1e-4) { b.x += ex / e * (g - e) * 0.22; b.y += ey / e * (g - e) * 0.22; } }
        for (const p of m.players) { if (p.state === 'gone' || p.state === 'out' || Math.abs(p.z - b.z) > 1.2) continue; const e = Math.hypot(b.x - p.x, b.y - p.y); if (e < 0.72 && e > 1e-4) { b.x += (b.x - p.x) / e * (0.72 - e); b.y += (b.y - p.y) / e * (0.72 - e); } } rmFree(m.w, b, b.brute ? 0.4 : 0.28); if (b.low) { const h = { x: b.x + Math.sin(b.yaw) * 0.62, y: b.y + Math.cos(b.yaw) * 0.62, z: b.z }, x0 = h.x, y0 = h.y; rmFree(m.w, h, 0.2); b.x += h.x - x0; b.y += h.y - y0; } if (rmIn(m.w, b.x, b.y, b.z) && !rmIn(m.w, x, y, b.z)) { b.x = x; b.y = y; } if (b.st === 'charge' && b.at > RM_BRUTE.wind + 0.15 && Math.hypot(b.x - x, b.y - y) < v * dt * 0.35) { b.st = 'stagger'; b.at = 1.6; b.charge = 6; b.jolt = [-0.6, 0, 0]; rmSay(m, 'crash', { p: [b.x, b.y, 1.2] }); }
        const went = Math.max(0, (b.x - x) * Math.sin(b.yaw) + (b.y - y) * Math.cos(b.yaw)); b.way += went; b.ph += went / (b.low ? 0.62 : S.step * S.size * (1 + 1.05 * b.rage)); rmFooted(m, b, dt);
        if ((b.say -= dt * (1 + 2 * b.rage)) <= 0) { b.say = 3.5 + 7 * m.rnd(); rmSay(m, b.wild > 0 ? 'snarl' : 'groan', { p: [b.x, b.y, b.z + (b.low ? 0.4 : 1.6)], deep: b.kind === 'officer' || b.brute, wild: b.wild > 0 }); }
    }
    // Something in its way. To the top of it or over what is higher than its chest: up the wall (rmScale). Low, and the ground goes on behind it: over it, slowly, the way across that leaves it nearest to where it is headed, with nothing more to climb behind it.
    function rmMount(m, b, to, d, level) {
        const l = Math.hypot(to[0], to[1]) || 1, u = [to[0] / l, to[1] / l], probe = b.low ? 0.95 : b.brute ? 0.55 : 0.42, x = b.x + u[0] * probe, y = b.y + u[1] * probe, ahead = rgIndex(m.w).at(x, y).s.filter(q => q.h > b.z + 0.45 && q.kind !== 'heap' && !(q.lo > b.z + 1.5) && Math.hypot(x - Math.max(q.x0, Math.min(q.x1, x)), y - Math.max(q.y0, Math.min(q.y1, y))) < 0.16), high = Math.max(0, ...ahead.map(q => q.h)); if (level > b.z + 0.4 && !ahead.length) { const D = rgIndex(m.w).at(x, y).d.map(q => rgDeck(q, x, y)).filter(z => z > b.z + 0.45 && z < level + 0.5); if (D.length) rmScale(m, b, u, Math.min(...D), level); return; }
        if (!ahead.length || ahead.some(q => q.kind === 'sea')) return; if (b.z > 0.1 || high > RG_CLIMB || level > b.z + 0.4) { rmScale(m, b, u, high, level); return; }
        const a = Math.atan2(u[0], u[1]), far = Math.max(3, Math.min(8, l)), goal = [b.x + u[0] * far, b.y + u[1] * far], ways = []; for (const t of b.stuck ? [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.5, -1.5] : [0, 0.35, -0.35, 0.7, -0.7]) { const q = [Math.sin(a + t), Math.cos(a + t)], o = rgAcross(m.w, b.x, b.y, q, 4.4, 0.27); if (!o) continue; const X = b.x + q[0] * o.d, Y = b.y + q[1] * o.d, gx = goal[0] - X, gy = goal[1] - Y, g = Math.hypot(gx, gy) || 1e-6, cost = 2 * o.d + g + (rgAcross(m.w, X, Y, [gx / g, gy / g], Math.min(1.6, g), 0.27) ? 2.5 : 0); ways.push(Object.assign(o, { q, cost })); }
        // Of those, the first that really leads over something, not just past its corner: how high it is every 4 cm, from where to where.
        let best = null; for (const o of ways.sort((a, b) => a.cost - b.cost)) { const h = []; let e0 = -1, e1 = 0; for (let i = 0; i * 0.04 < o.d + 1.2; i++) { const P = i * 0.04, z = m.w.top ? m.w.top(b.x + o.q[0] * P, b.y + o.q[1] * P) : P > o.at + 0.27 && P < o.d - 0.32 ? o.h : 0; h.push(z > 2 ? 0 : z); if (z > 0.25 && z < 2 && P < o.d) { if (e0 < 0) e0 = P; e1 = P; } } if (e0 >= 0 && e1 - e0 > 0.1 && (b.stuck || (e1 - e0 < 2.4 && e0 < o.at + 0.6))) { best = Object.assign(o, { e0, e1: e1 + 0.04, tops: P => h[Math.max(0, Math.round(P / 0.04))] || 0 }); break; } } if (!best) return;
        const X = b.x + best.q[0] * best.d, Y = b.y + best.q[1] * best.d; if (m.foes.some(o => o !== b && o.climb && Math.hypot(o.climb.to[0] - X, o.climb.to[1] - Y) < 0.7)) return; if (rgStand(m.w, X, Y, 0.4) < -0.1) return;
        b.climb = { t: 0, O: rbOver(best.d, best.e0, best.e1, best.tops, b.S.side > 0 ? 0 : 1, b.low, b.S.size), h: best.h, from: [b.x, b.y], q: best.q, to: [X, Y], yaw: Math.atan2(best.q[0], best.q[1]) }; b.bite = 0; b.st = 'walk';
    }
    function rmClimb(m, b, dt) {
        const c = b.climb, O = c.O, was = c.t, past = t => was < t && c.t >= t; if (b.st === 'stagger') { b.at -= dt; if (b.at <= 0) b.st = 'walk'; if (c.t < O.tb) c.back = true; }
        // Hit while it still heaves itself up, it slides back down.
        if (c.back) c.t -= 1.8 * dt; else if (b.st !== 'stagger') c.t += dt * (b.kind === 'officer' ? 0.85 : 1) * (1 + 1.3 * b.rage); if (c.t <= 0) { b.climb = null; b.z = 0; b.rest = 0.6; return; }
        const q = O.at(Math.min(c.t, O.T)); b.x = c.from[0] + c.q[0] * q.p; b.y = c.from[1] + c.q[1] * q.p; b.z = q.base; b.yaw += Math.atan2(Math.sin(c.yaw - b.yaw), Math.cos(c.yaw - b.yaw)) * Math.min(1, 9 * dt); b.go += (0 - b.go) * Math.min(1, 6 * dt);
        const at = z => ({ p: [b.x, b.y, z], metal: c.h > 0.88 }); if (past(O.ta - 0.1) || past(O.ta + 0.5) || past(O.tb + 0.3)) rmSay(m, 'scrape', at(c.h)); if (past(O.td - 0.06)) rmSay(m, 'thump', at(0)); if (c.t >= O.T) { b.climb = null; b.z = 0; b.rest = 0.25; }
    }
    // On one leg nobody walks: over onto its face, and on from there by its arms.
    function rmTrip(m, b, dt) {
        const was = rbTrip(b.trip); if (!b.trip) Object.assign(b, { st: 'walk', wild: 0, hot: false, bold: false }); b.trip = Math.min(1, b.trip + dt / RM_TRIP); const now = rbTrip(b.trip), s = 0.49 * b.S.size * (now[1] - was[1]), k = Math.exp(-6 * dt);
        b.x += Math.sin(b.yaw) * s + b.push[0] * dt; b.y += Math.cos(b.yaw) * s + b.push[1] * dt; b.push = b.push.map(v => v * k); b.go *= k; b.bite *= k; b.rage *= k; rmFooted(m, b, dt); rmFree(m.w, b, 0.28); if (was[0] < 0.9 && now[0] >= 0.9) rmSay(m, 'thump', { p: [b.x, b.y, b.z + 0.1] });
        if (b.trip >= 1) Object.assign(b, { low: true, flat: 1, trip: 0, rest: 0.5, v: (0.62 + 0.3 * m.rnd()) * (1 + 0.02 * m.wave) * (b.lost & rmBits(7, 10) ? 0.7 : 1) });
    }
    // n: the bones that come off; d: which way the blow went, f 0–1: how hard. Told with where, so that every tab can let the piece fly.
    function rmTear(r, m, b, n, d, f) {
        n &= ~b.lost; if (!n) return; b.lost |= n; let j = 4; while (!(n >> j & 1)) j++; rbPose(RM_ROW, 0, b.look.S ? b.look : b); rmSay(m, 'tear', { by: r ? r.seat : -1, b, p: rmPut(j, RB_BONES[j].slice(1)), d, n, f });
        if (j > 11 && !b.fall && !b.low) { b.lame = true; const c = b.climb; if (c && c.t < c.O.tb) c.back = true; }
    }
    function rmLie(m, b, dt) {
        const f = b.fall, was = f.u, k = Math.exp(-3.5 * dt); f.u = Math.min(1, f.u + dt / f.T); b.x += b.push[0] * dt; b.y += b.push[1] * dt; b.push = b.push.map(v => v * k); b.jolt = b.jolt.map(v => v * Math.exp(-6 * dt)); b.bite = Math.max(0, b.bite - 4 * dt); b.rage = Math.max(0, b.rage - 3 * dt); if (b.on !== undefined) { if (!b.sink) b.z = b.z0 + (b.on - b.z0) * pcEase(Math.min(1, f.u * 1.1)); } else if (!b.sink) { b.tilt *= Math.exp(-7 * dt); const g = Math.max(0, rgStand(m.w, b.x, b.y, b.z + 0.3, 0.1)); if (b.z > g + 0.01) { b.v3 = (b.v3 || 0) + 9 * dt; b.z = Math.max(g, b.z - b.v3 * dt); } else { b.v3 = 0; b.z = g; } b.floor = g; } if (b.slide) { const s = pcEase(f.u) - pcEase(was), left = Math.max(1e-6, 1 - pcEase(was)); b.x += (b.slide[0] - b.x) * s / left; b.y += (b.slide[1] - b.y) * s / left; if (f.u >= 1) b.slide = null; } else if (f.u < 1 && b.on === undefined) rmFree(m.w, b, 0.3); if (was < 0.82 && f.u >= 0.82) f.thud = true;
    }
    function rmBitten(r, b, d) {
        if (r.dying) return; if (b.brute) { const k = RM_BRUTE.push / d; r.vx += (r.x - b.x) * k; r.vy += (r.y - b.y) * k; r.vz = 1.6; }
        rmHurt(r, RM_BITE.hurt * (b.brute ? RM_BRUTE.hurt / RM_BITE.hurt : b.kind === 'officer' ? 1.4 : b.low ? 0.6 : 1) * (r.tough || 1), [b.x, b.y, b.z + 1.5], 'bitten');
    }
    // n of your health, from p; what to tell of it.
    function rmHurt(r, n, p, k) {
        if (r.dying || r.over || r.state !== 'up' || r.away) return; r.hp -= n; r.sore = RM_HEAL[0]; rgSay(r, k, { p, n, side: ((p[0] - r.x) * Math.cos(r.yaw) - (p[1] - r.y) * Math.sin(r.yaw)) / (Math.hypot(p[0] - r.x, p[1] - r.y) || 1) });
        if (r.hp <= 0 && r.spare > 0) { r.spare--; r.hp = 50; r.sore = 1; r.match.foes.forEach(q => { const e = Math.hypot(q.x - r.x, q.y - r.y); if (!q.fall && !q.climb && e < 3.5) { q.st = 'stagger'; q.at = 1.6; q.bite = 0; q.push = [(q.x - r.x) / e * 5, (q.y - r.y) / e * 5]; } }); rgSay(r, 'spare'); return; }
        if (r.hp <= 0) rxFall(r); if (r.hp <= 0 && r.match.players.length > 1) { Object.assign(r, { hp: 0, state: 'down', bleed: RM_DOWN, help: 0, act: { k: 'down', t: 0, T: 1e9 }, mend: null, reload: 0, load: null, vx: 0, vy: 0 }); rmSay(r.match, 'fallen', { seat: r.seat, p: [r.x, r.y, 0.6] }); return; }
        if (r.hp <= 0) { r.hp = 0; r.dying = 1.6; r.act = { k: 'dead', t: 0, T: 99 }; rgSay(r, 'overrun'); }
    }
    // A helmet on its way: it flies, bounces, lies there a while.
    function rmRoll(m, h, dt) {
        h.t += dt; if (h.t > 16) return false; if (h.still) return true; h.v[2] -= 9.8 * dt; h.x += h.v[0] * dt; h.y += h.v[1] * dt; h.z += h.v[2] * dt; h.m = rbMul(rbTurn(...h.spin.map(v => v * dt)), h.m); const b = { x: h.x, y: h.y }; rmFree(h.w, b, 0.14); if (b.x !== h.x || b.y !== h.y) { h.v[0] *= -0.3; h.v[1] *= -0.3; h.x = b.x; h.y = b.y; }
        if (h.z < 0.1 && h.v[2] < 0) { const hit = -h.v[2]; h.z = 0.1; h.v = [h.v[0] * 0.6, h.v[1] * 0.6, hit > 0.9 ? hit * 0.38 : 0]; h.spin = h.spin.map(v => v * (hit > 0.9 ? 0.6 : 0.2)); if (hit > 0.9) rmSay(m, 'tink', { p: [h.x, h.y, 0.1], v: hit }); else if (Math.hypot(h.v[0], h.v[1]) < 0.25) h.still = true; }
        return true;
    }

    // ── As it looks right now ─────────────────────────────────────────
    // Between the last two steps. Answers what is to be drawn: rblCrowd's list. Each keeps its own look from picture to picture.
    function rmShow(m) {
        const k = Math.min(1, m.acc / RM_TICK), mix = (a, b) => a + (b - a) * k; m.pic = (m.pic || 0) + 1;
        m.foes.forEach(b => { const w = b.was, turn = Math.atan2(Math.sin(b.yaw - w.yaw), Math.cos(b.yaw - w.yaw)); Object.assign(b.look, { x: mix(w.x, b.x), y: mix(w.y, b.y), z: mix(w.z, b.z), yaw: w.yaw + turn * k, way: mix(w.way, b.way), t: mix(w.t, b.t), go: mix(w.go, b.go), bite: mix(w.bite, b.bite), jolt: b.jolt.map((v, i) => mix(w.jolt[i], v)), fall: b.fall ? { u: mix(w.u, b.fall.u), way: b.fall.way, s: b.fall.s } : null, S: b.S, ph: mix(w.ph, b.ph), rage: mix(w.rage, b.rage), crawl: b.trip > 0 ? mix(w.trip, b.trip) : b.low ? 1 : b.wall || w.flat > 0.01 ? mix(w.flat, b.flat) : 0, tilt: mix(w.tilt, b.tilt), lost: b.lost, climb: b.climb ? { O: b.climb.O, t: mix(w.c, b.climb.t) } : b.hung || null, skin: b.skin, dye: b.dye, legs: b.legs, worn: b.worn, cuts: b.cuts }); });
        m.hats.forEach(h => Object.assign(h.look, { x: mix(h.was[0], h.x), y: mix(h.was[1], h.y), z: mix(h.was[2], h.z), m: h.m, skin: 4 }));
        return m.foes.map(b => b.look).concat(m.hats.map(h => h.look));
    }

    // ── Cards ─────────────────────────────────────────────────────────
    // After each wave three are dealt, you take one (1–3), 4 deals anew, three times a run. RM_CARDS: { name, say, most: how often, wave: from which on, put(r): what it does, or tune(G): what it
    // changes in every gun }.
    const RM_OUT = 10, RM_REST = 13, rmTune = (r, f) => r.arms.forEach(a => { r.guns[a] = Object.assign({}, rgGun(r, a), f(rgGun(r, a))); }), rmArm = (r, a) => { const G = RG_GUNS[a], l = []; if (!rlGun(r, a, G.mag, undefined, l)) l.push(['gun', a, G.mag]); r.bag[a] = Math.min(G.keep, (r.bag[a] || 0) + G.gets); if (l.length) rlHeapAt(r.match, r).push(...l); };    // what it takes the place of lies before you
    const rmAll = (r, f) => { rmTune(r, f); (r.tuned = r.tuned || []).push(f); r.gun = rgGun(r, r.arm); };
    const RM_CARDS = {
        shotgun: { name: 'Shotgun', say: 'A round cloud of pellets. Close by, one blast drops several.', most: 1, wave: 1, gun: true, put: r => rmArm(r, 'shotgun') },
        rifle:   { name: 'Rifle', say: 'One shot to the head is enough, and it goes on through.', most: 1, wave: 3, gun: true, put: r => rmArm(r, 'rifle') },
        hands:   { name: 'Quick hands', say: 'You reload and change guns 30% faster.', most: 2, tune: G => Object.assign({ reload: G.reload * 0.7, draw: G.draw * 0.7 }, G.shell ? { shell: G.shell * 0.7 } : {}) },
        steady:  { name: 'Steady grip', say: 'A third less recoil and spread.', most: 2, tune: G => ({ kick: G.kick * 0.67, bloom: G.bloom * 0.67, spread: G.pellets ? G.spread : G.spread * 0.67 }) },
        barrel:  { name: 'Longer barrels', say: 'Your guns keep their force a third further.', most: 2, tune: G => ({ range: [G.range[0] * 1.33, G.range[1] * 1.33, G.range[2]] }) },
        mags:    { name: 'Bigger magazines', say: 'Half as much again in every gun.', most: 2, tune: G => ({ mag: Math.round(G.mag * 1.5) }) },
        rounds:  { name: 'Hollow points', say: 'Every bullet does 25% more damage.', most: 3, tune: G => ({ hurt: G.hurt * 1.25 }) },
        heart:   { name: 'Strong heart', say: '35 more health.', most: 3, put: r => { r.most += 35; r.hp += 35; } },
        coat:    { name: 'Padded sleeves', say: 'Bites take a quarter less.', most: 2, put: r => { r.tough = (r.tough || 1) * 0.75; } },
        feed:    { name: 'Adrenaline', say: 'Everyone you put down gives you 4 health.', most: 2, put: r => { r.feed = (r.feed || 0) + 4; } },
        pouch:   { name: 'Grenade pouch', say: 'Three grenades now, and one more wherever you find some.', most: 2, put: r => { r.pins = (r.pins || 0) + 1; r.nades.n = Math.min(r.nades.most, r.nades.n + 3); } },
        pockets: { name: 'Deep pockets', say: 'You take half as much again from every bag and box.', most: 2, put: r => { r.more = (r.more || 1) + 0.5; } },
        spare:   { name: 'Second wind', say: 'Once, you get back up at half health.', most: 1, wave: 2, put: r => { r.spare = 1; } },
        legs:    { name: 'Light boots', say: 'You move 12% faster.', most: 2, put: r => { r.fleet = (r.fleet || 1) * 1.12; } },
        blade:   { name: 'Long blade', say: 'The knife reaches further and cuts twice as deep.', most: 1, put: r => { r.blade = 2; } },
        scent:   { name: 'Cold sweat', say: 'They smell your blood half as often.', most: 1, wave: 2, put: r => { r.faint = 0.5; } },
        pay:     { name: 'Overtime', say: '20% more points from now on.', most: 2, put: r => { r.pay = (r.pay || 1) * 1.2; } }
    };
    // Three different ones you can still take; a gun among the first three hands if you have none yet.
    function rmDeal(r) {
        const m = r.match, can = Object.keys(RM_CARDS).filter(k => { const C = RM_CARDS[k]; return (r.cards[k] || 0) < C.most && m.wave >= (C.wave || 1) && !(C.gun && r.arms.includes(k)); }), out = []; if (m.wave >= 2 && !r.cards.shotgun && !r.cards.rifle) out.push(...can.filter(k => RM_CARDS[k].gun).slice(-1));
        while (out.length < 3 && out.length < can.length) { const k = can[Math.floor(m.rnd() * can.length)]; if (!out.includes(k)) out.push(k); } return out.length ? out : null;
    }
    function rmPick(r, i) {
        const m = r.match; if (!r.hand || r.dying) return false; if (i === 3) { if (!r.draws) { rgSay(r, 'nocard'); return true; } r.draws--; const was = r.hand; for (let n = 0; n < 6; n++) { r.hand = rmDeal(r); if (r.hand.some(k => !was.includes(k))) break; } rgSay(r, 'deal'); return true; }
        const k = r.hand[i]; if (!k) return false; r.cards[k] = (r.cards[k] || 0) + 1; r.hand = null; if (RM_CARDS[k].tune) rmAll(r, RM_CARDS[k].tune); else RM_CARDS[k].put(r); if (!m.lift && m.players.every(p => !p.hand || p.state !== 'up')) m.calm = Math.min(m.calm, 5); rgSay(r, 'card', { id: k, name: RM_CARDS[k].name }); return true;
    }

    // ── What hits them ────────────────────────────────────────────────
    const RM_ROW = new Float32Array(18 * 12), rmPut = (b, p, M = RM_ROW) => [0, 1, 2].map(i => M[b * 12 + i * 4] * p[0] + M[b * 12 + i * 4 + 1] * p[1] + M[b * 12 + i * 4 + 2] * p[2] + M[b * 12 + i * 4 + 3]);
    // Everyone's parts as the picture shows them, worked out once a picture however many bullets fly: one end, the way to the other, its length squared, how thick.
    function rmParts(m, b) {
        if (b.posed === m.pic) return b.caps; const M = b.bones || (b.bones = new Float32Array(18 * 12)), C = b.caps || (b.caps = new Float64Array(RM_PARTS.length * 8)); b.posed = m.pic; rbPose(M, 0, b.look);
        RM_PARTS.forEach((q, i) => { const a = rmPut(q[0], q[1], M), u = pcSub(rmPut(q[0], q[2], M), a); C.set([...a, ...u, pcDot(u, u), q[3] * b.S.size + (q[4] === 2 && b.worn > 1 ? 0.014 : 0)], i * 8); }); return C;
    }
    // Along a line from o: the first body before far, as it was last shown, but none of those in but. { b, part, t, p, rest: that point on the body as it was sculpted } or null.
    function rmShot(m, o, d, far, but) {
        const [ox, oy, oz] = o, [dx, dy, dz] = d; let who = null, part = 0, first = far;
        for (const b of m.foes) {
            const L = b.look; if (L.x === undefined || (L.fall && L.fall.u > 0.5) || (but && but.includes(b))) continue;
            // Nowhere near?
            const cx = L.x - ox, cy = L.y - oy, cz = (L.crawl > 0.5 ? L.tilt > 0.5 ? 0.1 : 0.3 : 0.95) + L.z - oz, s = cx * dx + cy * dy + cz * dz; if (s < -1.2 || s > far + 1.2 || (cx - dx * s) ** 2 + (cy - dy * s) ** 2 + (cz - dz * s) ** 2 > 1.8225) continue;
            // An arm before the face does not save the head, nor a chest it was just thrown back behind.
            const C = rmParts(m, b); let near = -1, at = 0, face = -1, fat = 0;
            for (let k = 0, i = 0; k < RM_PARTS.length; k++, i += 8) {
                const q = RM_PARTS[k]; if (L.lost >> q[0] & 1) continue;
                const ux = C[i + 3], uy = C[i + 4], uz = C[i + 5], wx = ox - C[i], wy = oy - C[i + 1], wz = oz - C[i + 2], A = C[i + 6], B = ux * dx + uy * dy + uz * dz, D = ux * wx + uy * wy + uz * wz, E = dx * wx + dy * wy + dz * wz, n = A - B * B, x = Math.max(0, Math.min(1, n > 1e-9 ? (D - B * E) / n : 0)), t = B * x - E, gap = (wx + dx * t - ux * x) ** 2 + (wy + dy * t - uy * x) ** 2 + (wz + dz * t - uz * x) ** 2, r = C[i + 7];
                if (gap >= r * r || t < 0) continue; const h = t - Math.sqrt(r * r - gap); if (!(h > 0 && h < far)) continue; if (q[4] === 2) { face = k; fat = h; } if (near < 0 || h < at) { near = k; at = h; }
            }
            if (near < 0) continue; const bone = RM_PARTS[near][0]; if (face >= 0 && (fat < at + 0.4 || (bone > 5 && bone < 12))) { near = face; at = fat; } if (!who || at < first) { who = b; part = near; first = at; }
        }
        if (!who) return null; const p = o.map((v, i) => v + d[i] * first), q = RM_PARTS[part]; return { b: who, part: q, t: first, p, rest: rmBack(q[0], p, who.bones) };
    }
    // A point of the world on the body as it was sculpted.
    function rmBack(b, p, M = RM_ROW) { const r = i => M[b * 12 + i], m = [0, 1, 2, 4, 5, 6, 8, 9, 10].map(r), v = [p[0] - r(3), p[1] - r(7), p[2] - r(11)], c = [0, 1, 2].map(i => [m[i], m[i + 3], m[i + 6]]); return c.map(k => pcDot(k, v) / pcDot(k, k)); }
    // What that does. gun: whose bullet, or the knife; left (0–1): what others before him have left of it. Tells it, answers whether it was a head.
    function rmHit(r, m, q, d, gun, left = 1) {
        const b = q.b, where = q.part[4], head = where === 2, f = [Math.sin(b.yaw), Math.cos(b.yaw)], ahead = d[0] * f[0] + d[1] * f[1], aside = d[0] * f[1] - d[1] * f[0], G = gun === 'knife' ? null : rgGun(r, gun), full = (G ? G.hurt * (head && !G.pellets ? 1 : rgForce(G, q.t)) * left : RM_KNIFE * (r.blade || 1)) * RM_WHERE[where] * (b.brute && G && G.pellets ? 0.4 : 1), shot = !!G && G.pellets > 1, big = gun === 'lynx' || gun === 'bolt'; let hurt = full, what = 'flesh';
        // His helmet first, then the skull (a .50 goes through both); the vest lets a third through, half of a rifle's.
        if (head && b.hat > 0) { b.hat -= full; hurt = 0; what = 'hat'; if (b.hat < 1) { const over = G && G.pierce >= 1 ? -b.hat : 0; b.hat = 0; b.worn = 1; what = 'off'; rmFling(m, b, d); if (over > 0) { b.head -= over; hurt = b.head < 1 ? b.hp : 0; } } } else if (head) { b.head -= full; hurt = b.head < 1 ? b.hp : 0; } else if (b.worn && where === 1) { hurt = full * (G && G.pierce || RM_VEST); what = 'vest'; }
        const k = Math.min(1.6, 0.35 + full / 70) * (shot ? 0.45 : 1); b.jolt[0] += 0.42 * ahead * k * (head ? 1.2 : where ? 1 : 0.4); b.jolt[1] += 0.34 * aside * k; b.jolt[2] += (where === 0 ? 0.5 : 0.25) * (m.rnd() - 0.5) * k; b.jolt = b.jolt.map(v => Math.max(-0.9, Math.min(0.9, v))); b.push[0] += d[0] * 0.55 * k; b.push[1] += d[1] * 0.55 * k;
        if (!b.fall) { b.hp -= hurt; b.sore += full; if (what !== 'hat') b.cuts.push([...q.rest, (what === 'vest' ? -0.011 : what === 'off' ? 0.012 : big ? 0.034 : 0.02)]); if (b.cuts.length > 3) b.cuts.shift(); }
        const dead = !b.fall && b.hp <= 0; if (dead) {
            rmKill(r, m, b, d, ahead, head, big); if (r.volley && r.volley.shot === r.shots) r.volley.down++; else r.volley = { shot: r.shots, down: 1, gun };
            // Buckshot from close by takes a head clean off, the .50 always, a rifle or the knife now and then.
            if (shot && q.t < 6) b.push = b.push.map((v, i) => v + d[i] * 2.4); if (!b.brute && (head && shot ? q.t < 6.5 : head && gun === 'lynx' || (head && gun === 'rifle' || gun === 'knife') && m.rnd() < 0.35)) rmTear(r, m, b, rmBits(4, 5), d, shot ? 0.55 : 0.25);
        } else if (!b.fall && (what === 'off' || b.sore > (b.brute ? 420 : b.kind === 'officer' ? 130 : 62) * (1 + b.rage))) { if (b.st === 'charge') b.charge = 4; b.st = 'stagger'; b.at = (what === 'off' ? 0.95 : 0.42) * (1 - 0.6 * b.rage); b.bite = 0; b.sore = 0; }
        rmSay(m, 'foe', { by: r.seat, b, what, head: head && what === 'flesh', dead, p: q.p, d, big });
        // Arms and legs take so much and come off, whoever it is alive or not: from where it was hit; a foot goes with its shin.
        const bone = q.part[0]; if (bone > 5 && !b.brute && !(b.lost >> bone & 1)) { const i = Math.floor((bone - 6) / 3), at = 6 + 3 * i, l = []; if ((b.torn[i] += full * (shot ? 0.45 : 1)) > RM_TEAR * (b.worn ? 1.7 : 1) * (1 + 0.06 * Math.min(10, m.wave))) { b.torn[i] = 0; for (let k = at > 11 ? Math.min(bone, at + 1) : bone; k < at + 3; k++) l.push(k); rmTear(r, m, b, rmBits(...l), d, shot ? 0.5 : 0.2); } }
        return head && what === 'flesh';
    }
    function rmKill(r, m, b, d, ahead, head, big) {
        const back = ahead < -0.25 ? (head || big ? 0.8 : 0.45) : ahead > 0.25 ? 0 : 0.4, [over, flat] = rbTrip(b.trip); b.st = 'dead'; if (b.trip) { b.trip = 0; b.low = b.low || flat > 0; } if (b.climb) { const c = b.climb, O = c.O, p = O.at(Math.min(c.t, O.T)).p; b.hung = c; if (O.e1 - O.e0 > 0.9 && p > O.e0 + 0.15 && p < O.e1 - 0.1) { b.on = O.top(p); b.z0 = b.z; } else { const over = p >= (O.e0 + O.e1) / 2, P = over ? O.end : Math.max(0, Math.min(p, O.e0 - 0.32)); b.off = over ? 1 : -1; b.slide = [c.from[0] + c.q[0] * P, c.from[1] + c.q[1] * P]; } } if (b.wall) { b.x -= b.wall.u[0] * 0.25; b.y -= b.wall.u[1] * 0.25; b.wall = null; } b.climb = null; b.wild = 0; b.fall = { u: 0, T: 0.85 + 0.3 * m.rnd(), way: b.off || (m.rnd() < back ? -1 : 1), s: m.rnd() < 0.5 ? -1 : 1 }; if (over && !b.low) Object.assign(b.fall, { u: 0.9 * over, way: 1, s: b.S.side > 0 ? 1 : -1 }); b.push = [d[0], d[1]].map(v => v * (big ? 3.4 : 1.5)); const y = r.tally; y.down++; if (r.feed && !r.dying && r.state === 'up') r.hp = Math.min(r.most, r.hp + r.feed); if (b.brute) y.bossed++; if (head) y.heads++; if (b.kind === 'officer') y.officers++;
        const pts = Math.round((r.pay || 1) * (b.brute ? 1000 : b.kind === 'officer' ? 250 : b.rage > 0.5 ? 90 : b.low ? 40 : 50) * (head ? 2 : 1) * rgMult(r.streak, 8)); r.score += pts; rmSay(m, 'down', { by: r.seat, b, head, pts }); rlSpill(m, b);
    }
    // An explosion: k 0–1 how near, n what it takes there, from where. The helmet goes, whoever is left reels; who dies of it flies, and close by not in one piece. 1: that was the end.
    function rmBlast(r, m, b, k, n, from) {
        const l = Math.hypot(b.x - from[0], b.y - from[1]) || 1, d = [(b.x - from[0]) / l, (b.y - from[1]) / l, 0.3], f = [Math.sin(b.yaw), Math.cos(b.yaw)], ahead = d[0] * f[0] + d[1] * f[1]; if (b.fall) { b.push = b.push.map((v, i) => v + d[i] * 5 * k); return 0; }
        b.jolt = [0.9 * ahead, 0.9 * (d[0] * f[1] - d[1] * f[0]), 0.8 * (m.rnd() - 0.5)]; if (b.hat > 0 && k > 0.3) { b.hat = 0; b.worn = 1; rmFling(m, b, d); } b.hp -= n * (b.worn ? 0.6 : 1); if (b.brute) b.head = Math.min(b.head, Math.max(1, Math.ceil(b.heads * b.hp / b.full)));
        const L = [rmBits(7, 8), rmBits(10, 11), rmBits(13, 14), rmBits(16, 17), rmBits(6, 7, 8), rmBits(9, 10, 11), rmBits(12, 13, 14), rmBits(4, 5)], off = most => { for (let i = 0; i < most; i++) rmTear(r, m, b, L[Math.floor(m.rnd() * (b.hp > 0 ? 7 : 8))], d, 0.4 + 0.6 * k); };
        if (b.hp > 0) { if (b.wall && k > 0.2) { b.x -= b.wall.u[0] * 0.4; b.y -= b.wall.u[1] * 0.4; b.wall = null; } if (!b.climb) b.push = b.push.map((v, i) => v + d[i] * (2 + 7 * k) * (b.brute ? 0.3 : 1)); b.st = 'stagger'; b.at = 0.5 + 1.1 * k; b.bite = 0; if (k > 0.25 && !b.brute && m.rnd() < 0.45) off(1); return 0; }
        if (k > 0.3 && !b.brute) { off(k > 0.6 ? 3 : 1); rmSay(m, 'gore', { p: [b.x, b.y, b.z + 1], d }); }
        rmKill(r, m, b, d, ahead, false, true); b.push = [d[0], d[1]].map(v => v * (2.5 + 8 * k)); b.z += 0.02; b.v3 = -(1 + 4 * k); return 1;
    }
    // The helmet comes off the way the shot went, spinning.
    function rmFling(m, b, d) { rbPose(RM_ROW, 0, b.look.S ? b.look : b); const h = RB.head * 12, s = b.S.size, p = rmPut(RB.head, [0, 0, 1.7]); m.hats.push({ w: m.w, x: p[0], y: p[1], z: p[2], was: p.slice(), v: [d[0] * 2.2 + m.rnd() - 0.5, d[1] * 2.2 + m.rnd() - 0.5, 2.6 + m.rnd()], spin: [(m.rnd() - 0.3) * 16, (m.rnd() - 0.5) * 14, (m.rnd() - 0.5) * 9], m: [0, 1, 2, 4, 5, 6, 8, 9, 10].map(i => RM_ROW[h + i]), t: 0, still: false, look: {}, size: s }); if (m.hats.length > 4) m.hats.shift(); }
    // The knife: who stands before you, near enough. It fells a walker, only shakes an officer.
    function rmCut(r, m) {
        const f = [Math.sin(r.yaw), Math.cos(r.yaw)]; let near = null, best = 1.75 + (r.blade ? 0.35 : 0); for (const b of m.foes) { const x = b.x - r.x, y = b.y - r.y, d = Math.hypot(x, y); if (!b.fall && d < best && Math.abs(b.z - r.z) < 1.5 && x * f[0] + y * f[1] > 0.5 * d) { near = b; best = d; } } if (!near) return null;
        const d = [f[0], f[1], 0], p = [near.x - f[0] * 0.16, near.y - f[1] * 0.16, near.z + (near.low ? 0.3 : 1.32)]; rbPose(RM_ROW, 0, near.look); const q = { b: near, part: [2, 0, 0, 0, 1], p, rest: rmBack(2, p) }; rmHit(r, m, q, d, 'knife'); if (!near.fall && !near.brute) { near.st = 'stagger'; near.at = 0.9; near.bite = 0; if (!near.climb) near.push = [f[0] * 2.4, f[1] * 2.4]; } return q;
    }
