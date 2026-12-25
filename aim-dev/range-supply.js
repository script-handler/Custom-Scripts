    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — SUPPLIES (the ammunition you carry, what lies about, and who else comes for it; for the matches of range-match.js and range-teams.js)
    // ═══════════════════════════════════════════════════════════════════
    // p.bag: { gun: rounds }: what a player carries besides those in his guns; p.open 0–1: how far he is with opening a box. m.loot: what lies about: { id, kind, x, y, z, t: s since it was laid down or let go,
    // lit: s its flare still burns, who: a bit for each seat that has had his share, open: somebody has opened it, done: s since there is nothing more in it (under 0: it still stands there), gift: the special gun in a box from a plane, or with whoever fell with one: left: its rounds }.
    //   rlNew, rlPack, rlGive     nothing there yet; a bag to begin with; a share of everything into it
    //   rlLay, rlSpill            something is left somewhere; what one of the dead leaves
    //   rlCache, rlAir            the box after a wave; one from a plane
    //   rlTick, rlTake            all of it on by dt: landed, burnt down, walked over, opened; what whoever took it gets
    //   rlCall, rlLed             a flare calls the dead; where one it has called goes
    //   rlRow, rlFrom             one of them as it is sent, and back (range-net.js)
    //   rlEvent, rlHear, rlPrint  how it sounds and reads; how it looks: range-cargo.js
    // share: of the most each of your guns has room for, by how much you have: 1.4 of that with nothing left, 0.3 of it with plenty (rlPart); nades, kits: with it; lasts: s it lies there; burns: s its flare calls them. A box is opened by hand, the rest you walk over.
    const RL_KINDS = {
        bag: { share: 0.08, nades: 0, kits: 0, lasts: 35 }, med: { share: 0, nades: 0, kits: 1, lasts: 45 }, kit: { share: 0.14, nades: 1, kits: 0, lasts: 50 }, sack: { share: 0.3, nades: 2, kits: 1, lasts: 90 }, fallen: { share: 0.3, nades: 0, kits: 0, lasts: 30 },
        cache: { box: true, share: 0.22, nades: 1, kits: 1, lasts: 600, burns: 50 }, drop: { box: true, share: 0.4, nades: 2, kits: 1, lasts: 150, burns: 55 }
    }, RL_NAMES = Object.keys(RL_KINDS), RL_MOST = 5;
    // Metres: you walk over one, you open one; s that takes; how long a box falls, from how high; how far off they still notice a flare; how near you may come before those round it turn on you.
    const RL_NEAR = 1, RL_HAND = 1.7, RL_OPEN = 1.4, RL_FALL = 9, RL_HIGH = 34, RL_HEARD = 27, RL_WAKE = 7;
    const rlHigh = l => (l.kind === 'drop' && l.t < RL_FALL ? RL_HIGH * (1 - l.t / RL_FALL) : 0), rlHad = (l, p) => !!(l.who >> p.seat & 1), rlAble = p => p.state === 'up' && !p.dying && !p.away && !p.over, rlFar = (l, p) => Math.hypot(p.x - l.x, p.y - l.y);

    // ── What you carry ────────────────────────────────────────────────
    function rlPack(p) { p.bag = {}; p.open = 0; p.arms.forEach(a => { if (!RG_GUNS[a].nade) p.bag[a] = RG_GUNS[a].gets; }); }
    // Answers what went in: [[gun or nade, how many]]; null: there is no room for any of it. p.more: a card's (RM_CARDS): how much more he finds, p.pins: how many grenades more. Special guns get theirs from planes only.
    function rlGive(p, share, nades, kits = 0) {
        const got = []; for (const a in p.bag) { if (RG_SPECIAL.includes(a)) continue; const G = RG_GUNS[a], n = Math.min(G.keep - p.bag[a], Math.round(G.keep * share * (p.more || 1))); if (n > 0) { p.bag[a] += n; got.push([a, n]); } }
        const n = Math.min(p.nades.most - p.nades.n, nades && nades + (p.pins || 0)); if (n > 0) { p.nades.n += n; got.push(['nade', n]); } const k = Math.min(RG_KIT.most - p.kits.n, kits); if (k > 0) { p.kits.n += k; got.push(['kit', k]); } return got.length ? got : null;
    }
    // The special gun of a box: in his hands at once, in place of the last one. Three to draw from, not the one he has.
    const rlGift = (m, p) => { const l = RG_SPECIAL.filter(a => !p || !p.arms.includes(a)); return l[Math.floor(m.rnd() * l.length)]; };
    // left: how many rounds are still with it; without it, all it comes with.
    function rlArm(p, a, left) {
        const old = p.arms.find(b => RG_SPECIAL.includes(b)); p.arms = p.arms.filter(b => b !== old).concat(a); p.guns = p.guns || {}; p.guns[a] = Object.assign({}, RG_GUNS[a]); (p.tuned || []).forEach(f => Object.assign(p.guns[a], f(p.guns[a]))); if (old) { delete p.bag[old]; delete p.mags[old]; }
        p.mags[a] = Math.min(p.guns[a].mag, left === undefined ? 1e9 : left); p.bag[a] = left === undefined ? RG_GUNS[a].gets : left - p.mags[a]; if (p.arm === old) p.arm = p.arms[0]; if (p.gun.nade || p.toss) return; rgTake(p, a);
    }
    // How badly he wants some: 0 with seven magazines or more, all his guns together, 1 with none; one of the pistol's counts for a third.
    const rlNeed = p => 1 - Math.min(1, Object.keys(p.bag || {}).reduce((s, a) => s + rgRounds(p, a) / rgGun(p, a).mag * (a === 'pistol' ? 0.33 : 1), 0) / 7), rlPart = p => 0.3 + 1.1 * rlNeed(p);
    // The same of all who stand: half the one who has least, half everybody.
    const rlWant = m => { const l = rmUp(m).map(rlNeed); return l.length ? (Math.max(...l) + l.reduce((s, v) => s + v, 0) / l.length) / 2 : 0; };

    // ── What lies about ───────────────────────────────────────────────
    const rlNew = m => { m.loot = []; m.loots = 0; m.air = 0; m.early = 0; m.spot = -1; };
    // A level, free place as near to (x, y) as there is, on what is under z.
    function rlSpot(w, x, y, z = 0) {
        const z0 = Math.max(0, rgStand(w, x, y, z + 0.3)), free = (x, y) => Math.abs(rgStand(w, x, y, z0 + 1, 0) - z0) < 0.12; for (let i = 0; i < 60; i++) { const a = 2.4 * i, r = 0.07 * i, X = x + r * Math.cos(a), Y = y + r * Math.sin(a); if (free(X, Y) && [0, 1, 2, 3, 4, 5].every(k => free(X + 0.26 * Math.cos(k * 1.047), Y + 0.26 * Math.sin(k * 1.047)))) return [X, Y, z0]; } return null;
    }
    function rlLay(m, kind, x, y, more) {
        const l = Object.assign({ id: ++m.loots, kind, x, y, z: 0, t: 0, lit: RL_KINDS[kind].burns || 0, who: 0, open: false, done: undefined }, more), bags = m.loot.filter(q => !RL_KINDS[q.kind].box); if (bags.length >= RL_MOST) m.loot.splice(m.loot.indexOf(bags[0]), 1); m.loot.push(l); return l;
    }
    // The brute always leaves something, a riot officer every third time, the rest hardly ever: more often, the less somebody has left. Whoever is badly hurt and has nothing to put on it finds that instead.
    function rlSpill(m, b) {
        const kind = b.brute ? 'sack' : b.kind === 'officer' ? 'kit' : 'bag'; const want = rlWant(m); const sick = rmUp(m).some(p => p.hp < 45 && !p.kits.n) && m.rnd() < 0.10, k = sick && kind === 'bag' ? 'med' : kind; if (k !== 'med' && m.rnd() > { sack: 1, kit: 0.35 + 0.5 * want, bag: 0.012 + 0.09 * want }[kind]) return; const at = rlSpot(m.w, b.x, b.y, b.z); if (at) { rlLay(m, k, at[0], at[1], { z: at[2] }); rmSay(m, 'laid', { p: [at[0], at[1], at[2] + 0.2] }); }
    }
    // Somewhere for a box: one of these places, not too near anybody nor across the whole map; else the furthest. hid: best where nobody sees it.
    function rlPick(m, list, near, hid) {
        const all = rmUp(m), far = q => Math.min(60, ...all.map(p => Math.hypot(p.x - q[0], p.y - q[1]))), one = l => (l.length ? l[Math.floor(m.rnd() * l.length)] : null), ok = list.filter(q => far(q) > near && far(q) < 30), dark = hid ? ok.filter(q => !all.some(p => rmClear(m.w, [p.x, p.y, p.z + 1.6], [q[0], q[1], 0.6]))) : [];
        return one(dark) || one(ok) || list.slice().sort((a, b) => far(b) - far(a))[0];
    }
    // After a wave a box stands somewhere, its flare lit; the last one is gone, and this is another place.
    function rlCache(m) { const l = m.w.caches; if (!l || !l.length) return; const q = rlPick(m, l.filter((_, i) => i !== m.spot || l.length < 2), 9, true); m.spot = l.indexOf(q); m.loot = m.loot.filter(o => o.kind !== 'cache'); rlLay(m, 'cache', q[0], q[1]); rmSay(m, 'cache', { p: [q[0], q[1], 0.5] }); }
    function rlAir(m, near = 8) { const l = m.w.drops; if (!l || !l.length) return; const q = near ? rlPick(m, l, near) : l[Math.floor(m.rnd() * l.length)]; rlLay(m, 'drop', q[0], q[1], { gift: rlGift(m) }); rmSay(m, 'plane', { p: [q[0], q[1], 20] }); }
    // In every third wave a plane comes over once some of them are down; in the others only if somebody has next to nothing left.
    function rlPlan(m) { if (m.air || m.calm > 0 || m.wave < 2 || Math.floor(2 * m.t) === m.asked) return; m.asked = Math.floor(2 * m.t); if (m.wave % 3 ? m.due + rmLiving(m) > 5 && rlWant(m) > 0.72 : m.due < 0.65 * m.all) { m.air = 1; rlAir(m); } }

    // ── A step ────────────────────────────────────────────────────────
    function rlTick(m, dt) {
        for (const l of m.loot) {
            const K = RL_KINDS[l.kind], high = rlHigh(l); l.t += dt; if (l.done !== undefined) { l.done += dt; continue; } if (l.t > K.lasts - 2) { l.done = l.lit = 0; continue; }
            if (high > 0) { if (!rlHigh(l)) rmSay(m, 'landed', { p: [l.x, l.y, 0.3] }); continue; }
            if (l.lit > 0) { l.lit = Math.max(0, l.lit - dt); if (m.foes && m.kind !== 'teams') rlCall(m, l, dt); }
            if (!K.box) { const p = m.players.find(p => rlAble(p) && Math.abs(p.z - l.z) < 0.9 && rlFar(l, p) < RL_NEAR && rlTake(m, p, l)); if (p) l.done = 9; }
        }
        // With E held, standing still beside a box, it takes a moment; not while he holds up a mate.
        for (const p of m.players) { const l = rlAble(p) && p.helps && !p.act && !p.mend && p.z < 0.5 && Math.hypot(p.vx, p.vy) < 1.2 && !m.players.some(q => q.state === 'down' && q.by === p.seat) ? rlReach(m, p) : null; if (!l) p.open = Math.max(0, (p.open || 0) - 3 * dt); else if ((p.open = (p.open || 0) + dt / RL_OPEN) >= 1) { p.open = 0; rlTake(m, p, l); } }
        m.loot = m.loot.filter(l => !(l.done > 2));
    }
    // The box within his reach that still has something for him.
    const rlReach = (m, p) => (m.loot || []).find(l => RL_KINDS[l.kind].box && l.done === undefined && !rlHad(l, p) && !rlHigh(l) && rlFar(l, p) < RL_HAND) || null;
    // A bag is his who comes first; in a box there is a share for everybody. Between two sides it is his who opens it, and a little for each of his own.
    function rlTake(m, p, l) {
        const K = RL_KINDS[l.kind], sides = m.kind === 'teams', own = p.arms.find(a => RG_SPECIAL.includes(a)), gift = l.gift && (K.box || !own || rgRounds(p, own) < l.left) ? l.gift : null, got = rlGive(p, K.share * (sides ? 1 : rlPart(p)), K.nades + (l.nades || 0), K.kits + (l.kits || 0)) || (gift ? [] : null); if (!got) { if (K.box) rgSay(p, 'full'); return false; } if (gift && !l.open) { rlArm(p, gift, l.left); got.unshift([gift, 1]); } else if (gift) { const a = rlGift(m, p); rlArm(p, a); got.unshift([a, 1]); } l.who |= 1 << p.seat; l.open = true; rgSay(p, 'got', { kind: l.kind, list: got });
        if (sides && K.box) { for (const q of m.players) { const g = q !== p && q.side === p.side && rlAble(q) && rlGive(q, 0.3, 1); if (g) rgSay(q, 'got', { kind: 'mate', list: g }); } rmSay(m, 'taken', { side: p.side, by: p.seat }); }
        if (K.box && (sides || m.players.every(q => rlHad(l, q) || q.state === 'gone' || q.away))) { l.done = -4; l.lit = 0; } return true;
    }

    // ── Who else comes ────────────────────────────────────────────────
    // A flare calls them, one after the other: those not yet at somebody's throat, the nearest first, up to so many. Between two waves some of the next one come early, by the way in that is nearest to it.
    function rlCall(m, l, dt) {
        if ((l.call = (l.call === undefined ? 2.5 : l.call) - dt) > 0) return; l.call = 0.9 + 1.5 * m.rnd(); const all = rmUp(m), many = RM_MANY[rmMany(m)], live = m.foes.filter(b => !b.fall), led = live.filter(b => b.lure === l.id).length, far = (x, y) => Math.min(99, ...all.map(p => Math.hypot(p.x - x, p.y - y))); if (!all.length || led >= Math.min(9, 3 + Math.floor(m.wave / 2)) * Math.min(2, many)) return;
        if (m.calm > 0) {
            if (m.early >= Math.min(6, Math.ceil(m.wave / 2)) * Math.min(2, many)) return; const near = g => Math.hypot(g[0] - l.x, g[1] - l.y), g = m.w.gates.filter(g => far(g[0], g[1]) > 8 && !all.some(p => rmClear(m.w, [p.x, p.y, p.z + 1.6], [g[0], g[1], 1.3]))).sort((a, b) => near(a) - near(b))[Math.floor(2 * m.rnd())]; if (!g) return;
            m.early++; rmFoe(m, m.rnd() < 0.16 ? 'crawler' : 'walker', g[0], g[1], Math.atan2(l.x - g[0], l.y - g[1])).lure = l.id; return;
        }
        if (led > 0.45 * live.length) return; const b = live.filter(b => !b.lure && b.free !== l.id && !b.climb && !b.brute && !b.trip && !(b.wild > 0) && b.st === 'walk' && Math.hypot(b.x - l.x, b.y - l.y) < RL_HEARD && far(b.x, b.y) > RL_WAKE).sort((a, b) => Math.hypot(a.x - l.x, a.y - l.y) - Math.hypot(b.x - l.x, b.y - l.y))[0]; if (b) b.lure = l.id;
    }
    // One that was called: { to: which way, stay: it is there and waits }. Null: it goes for r after all, d away: he is near, it was hurt, one beside it has seen him, or nothing burns there any more.
    function rlLed(m, b, r, d, dt) {
        const l = m.loot.find(l => l.id === b.lure), near = d < 3 || (d < RL_WAKE && b.sees); if (b.stir > 0) b.stir -= dt;
        if (!l || !(l.lit > 0) || near || b.sore > 0 || b.wild > 0 || b.stir < 0) {
            if (l && near) { const pack = m.foes.filter(q => !q.fall && q.lure === l.id).length; if (pack > 2 && !l.sprung) { l.sprung = true; rgSay(r, 'ambush', { n: pack, p: [b.x, b.y, 1.5] }); } }
            if (l && (near || b.sore > 0)) m.foes.forEach(q => { if (q !== b && q.lure === l.id && !q.stir && Math.hypot(q.x - b.x, q.y - b.y) < 6) q.stir = 0.15 + 0.8 * m.rnd(); }); b.free = b.lure; b.lure = b.stir = 0; b.here = b.past = null; return null;
        }
        const x = l.x - b.x, y = l.y - b.y, e = Math.hypot(x, y); if (e < 1.25 + 1.2 * (b.id * 0.37 % 1)) return { to: [x, y], stay: true };
        if (!l.far) m.ways.flood([[l.x, l.y, 0]], l.far = new Int32Array(m.ways.far.length)); const o = e < 2.6 ? null : m.ways.down(b.x, b.y, b.z, l.far); return { to: o ? [o.x, o.y] : [x, y], z: o ? o.z : 0 };
    }

    // ── As it is sent ─────────────────────────────────────────────────
    // k: the tick it is now; l.k: the one it was laid down in.
    const rlRow = (l, k) => [l.id, RL_NAMES.indexOf(l.kind), Math.round(l.x * 100), Math.round(l.y * 100), l.k === undefined ? (l.k = k - Math.round(l.t * 30)) : l.k, (l.lit > 0 ? 1 : 0) | (l.open ? 2 : 0) | (l.done === undefined ? 0 : l.done < 0 ? 4 : 8), l.who, Math.round(l.z * 100)];
    const rlFrom = ([id, kind, x, y, k, f, who, z], old) => Object.assign(old || { id }, { kind: RL_NAMES[kind], x: x / 100, y: y / 100, z: z / 100, k, lit: f & 1, open: !!(f & 2), who, done: f & 12 ? (old && old.done !== undefined ? old.done : f & 4 ? -4 : 0) : undefined });

    // ── To the eye and the ear ────────────────────────────────────────
    function rlEvent(e, S) {
        const r = S.run, ear = e.p ? rgEar(e.p) : null, teams = !!r.match && r.match.kind === 'teams', box = e.kind && RL_KINDS[e.kind] && RL_KINDS[e.kind].box;
        if (e.k === 'dry') { sndPlay('dry', 1); if (e.all) S.say = { text: 'Out of ammunition', sub: 'The knife still cuts (F). Look for bags and red flares', hot: true, t: 0, life: 2.6 }; return true; }
        if (e.k === 'got') { S.got = { list: e.list, at: r.t }; const g = e.list.find(q => RG_SPECIAL.includes(q[0])); if (g) S.say = { text: RG_GUNS[g[0]].name, sub: 'What is in it is all there is', t: 0, life: 2.6 }; if (box) sndPlay('lid', 1); sndPlay('gear', box ? 0.8 : 0.6, '', box ? { at: 260 } : undefined); return true; }
        if (e.k === 'full') { S.got = { list: null, at: r.t }; sndPlay('refuse', 1); return true; }
        if (e.k === 'laid') { sndPlay('gear', 0.25, '', ear); return true; }
        if (e.k === 'cache') { sndPlay('fizz', 1, '', ear); return true; }
        if (e.k === 'plane') { S.say = { text: 'Supply drop', sub: teams ? 'A special weapon, at the red smoke. First come, first served' : 'A special weapon, at the red smoke. They will come for it too', t: 0, life: 3 }; sndPlay('plane', 1); return true; }
        if (e.k === 'landed') { S.jolt = Math.max(S.jolt || 0, 0.9 * (1 - ear.far)); sndPlay('crate', 1, '', ear); for (let i = 0; i < 9; i++) { const a = i * 0.7; rgPuff({ p: [e.p[0] + 0.5 * Math.cos(a), e.p[1] + 0.5 * Math.sin(a), 0.12], v: [1.3 * Math.cos(a), 1.3 * Math.sin(a), 0.4], s: 0.16, grow: 0.9, c: [0.24, 0.21, 0.18], a: 0.32, life: 0.9 }); } return true; }
        if (e.k === 'ambush') { S.say = { text: 'Ambush', sub: e.n + ' of them were waiting there', hot: true, t: 0, life: 1.9 }; sndPlay('scream', 0.8, '', ear); return true; }
        if (e.k === 'taken') { S.say = { text: RA_NAME[e.side] + ' has the supplies', hot: e.side !== r.side, t: 0, life: 1.8 }; return true; }
        return false;
    }
    // A flare hisses as long as it burns, from where it lies: the nearest one.
    function rlHear(S) {
        const r = S.run, l = (r.match.loot || []).filter(l => l.lit > 0 && !rlHigh(l)).sort((a, b) => rlFar(a, r) - rlFar(b, r))[0]; if (!l || S.state !== 'run' || rlFar(l, r) > 30 || (r.t < S.fizz && S.fizz - r.t < 2)) return; S.fizz = r.t + 0.8; sndPlay('fizz', 0.7, '', rgEar([l.x, l.y, 0.4]));
    }
    // On the print: over each box how far it is, at the picture's edge when it lies beyond; what E would do; what you have just taken; that there is nothing left. P: how to print.
    function rlPrint(S, r, m, P) {
        const { c, u, W, H, X, T, put, plate } = P, I = RD_INK, small = !!r.hand; if (r.state !== 'up' || S.keys.list) return; const l = rlReach(m, r);
        if (S.eyes) m.loot.forEach(q => {
            if (!RL_KINDS[q.kind].box || q === l || q.done !== undefined || rlHad(q, r)) return; const high = rlHigh(q), [x0, y0, z, side] = S.eyes([q.x, q.y, high + 1.1]), pad = 34 * u, on = z > 0.3, x = on ? Math.max(pad, Math.min(W - pad, x0)) : side < 0 ? pad : W - pad, y = on ? Math.max(96 * u, Math.min(H * 0.8, y0)) : H * 0.46;
            const mid = Math.hypot((x - X) / u, (y - H / 2) / u), a = Math.min(1, 0.25 + mid / 150) * (1 - 0.6 * r.ads), ink = q.lit > 0 ? I.flare : I.loot; c.globalAlpha = a; rdBox(c, x, y, 11 * u, ink); c.globalAlpha = 1; put(Math.round(Math.hypot(rlFar(q, r), high - r.z)) + ' m', x, y + 21 * u, 13, ink, null, a);
            if (on && x === x0) return; const f = side < 0 ? -1 : 1; if (!on || x !== x0) { c.globalAlpha = a; c.fillStyle = ink; c.beginPath(); c.moveTo(x + f * 12 * u, y - 5 * u); c.lineTo(x + f * 19 * u, y); c.lineTo(x + f * 12 * u, y + 5 * u); c.fill(); c.globalAlpha = 1; }
        });
        if (l && !m.players.some(q => q !== r && q.state === 'down' && Math.hypot(q.x - r.x, q.y - r.y) < RM_NEAR)) { const w = 190 * u, y = H * (small ? 0.5 : 0.64) + (small ? 60 * u : 0); put(r.open > 0 ? 'Opening' : 'Hold E to open', X, y, 19); plate(X - w / 2, y + 10 * u, w, 6 * u, 'rgba(255,255,255,.22)'); plate(X - w / 2, y + 10 * u, w * Math.min(1, r.open || 0), 6 * u, I.loot); }
        else if (r.mend || (r.kits && r.kits.n && r.hp < 40 && !r.gun.nade)) { const w = 190 * u, y = H * (small ? 0.5 : 0.64) + (small ? 60 * u : 0), M = r.mend; put(M ? 'Healing' : 'H to put on a healing pack', X, y, M ? 19 : 16, null, null, M ? 1 : 0.85); if (M) { plate(X - w / 2, y + 10 * u, w, 6 * u, 'rgba(255,255,255,.22)'); plate(X - w / 2, y + 10 * u, w * Math.min(1, M.t / M.T), 6 * u, RD_INK.heal); } }
        const g = S.got, t = g ? r.t - g.at : 9; if (t >= 0 && t < 2.6) put(g.list ? g.list.filter(q => !RG_SPECIAL.includes(q[0])).map(([k, n]) => '+' + n + ' ' + (k === 'nade' ? (n > 1 ? 'grenades' : 'grenade') : k === 'kit' ? (n > 1 ? 'healing packs' : 'healing pack') : RG_GUNS[k].name)).join('    ') : 'Your bag is full', X, H * (small ? 0.42 : 0.73), 18, g.list ? I.loot : null, null, Math.min(1, t * 9, (2.6 - t) * 3));
        else if (!r.gun.nade && !r.ammo && !(rgLeft(r) > 0)) put('Empty', X, H / 2 + 46 * u, 15, T.hot);
    }
