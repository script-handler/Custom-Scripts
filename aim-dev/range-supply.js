    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — SUPPLIES (the ammunition you carry, what lies about, and who else comes for it; for the matches of range-match.js and range-teams.js)
    // ═══════════════════════════════════════════════════════════════════
    // p.bag: { gun: rounds }: what a player carries besides those in his guns; p.open: he looks into his bag. m.loot: what lies about: { id, kind, x, y, z, t: s since it was laid down or let go, lasts: s it lies there, if not as long as its kind,
    // lit: s its flare still burns, who: a bit for each seat that has looked in, rest: one for each that finds something in it, open: somebody has opened it, done: s since there is nothing more in it (under 0: it still stands there),
    // goods: what is in it, or lies there, for whoever takes it first; own: by seat, what waits in it for him alone }. A thing is [what: gun, ammo, nade, kit; of which gun, or ''; how many, with a gun: in its magazine].
    //   rlNew, rlPack, rlGive     nothing there yet; a bag to begin with; a share of everything into it
    //   rlDo, rlNear              what a player does with his inventory; what he can reach
    //   rlLay, rlSpill            something is left somewhere; what one of the dead leaves
    //   rlCache, rlAir            the box after a wave; one from a plane
    //   rlTick, rlTake            all of it on by dt: landed, burnt down, walked over; what whoever walked over it gets
    //   rlCall, rlLed             a flare calls the dead; where one it has called goes
    //   rlRow, rlFrom             one of them as it is sent, and back (range-net.js)
    //   rlEvent, rlHear, rlPrint  how it sounds and reads; how it looks: range-cargo.js
    // share: of the most each of your guns has room for, by how much you have: 1.4 of that with nothing left, 0.3 of it with plenty (rlPart); nades, kits: with it; lasts: s it lies there, only what the dead leave ever goes; burns: s its flare calls them. A box is opened by hand and what somebody has put down (pile) is picked up by hand; the rest you walk over.
    const RL_DEAD = 60, RL_KINDS = {
        bag: { share: 0.08, nades: 0, kits: 0, lasts: RL_DEAD }, med: { share: 0, nades: 0, kits: 1, lasts: RL_DEAD }, kit: { share: 0.14, nades: 1, kits: 0, lasts: RL_DEAD }, sack: { share: 0.3, nades: 2, kits: 1, lasts: RL_DEAD }, fallen: { share: 0.3, nades: 0, kits: 0, lasts: RL_DEAD }, pile: { share: 0, nades: 0, kits: 0, lasts: Infinity },
        cache: { box: true, share: 0.22, nades: 1, kits: 1, lasts: Infinity, burns: 50 }, drop: { box: true, share: 0.4, nades: 2, kits: 1, lasts: Infinity, burns: 55 }
    }, RL_NAMES = Object.keys(RL_KINDS), RL_MOST = 10, RL_PILES = 12, RL_HEAPS = 24;
    // Metres: you walk over one, you reach one; how long a box falls, from how high; how far off they still notice a flare; how near you may come before those round it turn on you.
    const RL_NEAR = 1, RL_HAND = 2, RL_FALL = 9, RL_HIGH = 34, RL_HEARD = 27, RL_WAKE = 7;
    const rlEnds = l => (l.lasts || RL_KINDS[l.kind].lasts) < 1e9, rlFor = (l, p) => !!(l.rest >> p.seat & 1);
    const rlHigh = l => (l.kind === 'drop' && l.t < RL_FALL ? RL_HIGH * (1 - l.t / RL_FALL) : 0), rlHad = (l, p) => !!(l.who >> p.seat & 1), rlAble = p => p.state === 'up' && !p.dying && !p.away && !p.over, rlFar = (l, p) => Math.hypot(p.x - l.x, p.y - l.y);

    // ── What you carry ────────────────────────────────────────────────
    function rlPack(p) { p.bag = {}; p.open = 0; p.arms.forEach(a => { if (!RG_GUNS[a].nade) p.bag[a] = RG_GUNS[a].gets; }); }
    // Answers what went in: [[gun or nade, how many]]; null: there is no room for any of it. p.more: a card's (RM_CARDS): how much more he finds, p.pins: how many grenades more.
    function rlGive(p, share, nades, kits = 0) {
        const got = []; for (const a of p.arms) { if (RG_GUNS[a].nade) continue; const G = RG_GUNS[a], n = Math.min(G.keep - (p.bag[a] || 0), Math.round(G.keep * share * (p.more || 1))); if (n > 0) { p.bag[a] = (p.bag[a] || 0) + n; got.push([a, n]); } }
        const n = Math.min(p.nades.most - p.nades.n, nades && nades + (p.pins || 0)); if (n > 0) { p.nades.n += n; got.push(['nade', n]); } const k = Math.min(RG_KIT.most - p.kits.n, kits); if (k > 0) { p.kits.n += k; got.push(['kit', k]); } return got.length ? got : null;
    }
    // ── The inventory ─────────────────────────────────────────────────
    // How many long guns he has room for, besides one sidearm; what he can hold of something, and has.
    const rlRoom = p => (p.side ? 2 : 3), rlMost = (p, k, a) => (k === 'ammo' ? RG_GUNS[a].keep : k === 'nade' ? p.nades.most : RG_KIT.most), rlHas = (p, k, a) => (k === 'ammo' ? p.bag[a] || 0 : k === 'nade' ? p.nades.n : p.kits.n), rlAdd = (p, k, a, n) => { if (k === 'ammo') p.bag[a] = (p.bag[a] || 0) + n; else p[k === 'nade' ? 'nades' : 'kits'].n += n; };
    const rlPut = (list, k, a, n) => { const q = k !== 'gun' && list.find(q => q[0] === k && q[1] === a); if (q) q[2] += n; else list.push([k, a, n]); }, rlIn = (p, a) => (a === p.arm ? p.ammo : a in p.mags ? p.mags[a] : rgGun(p, a).mag);
    // The sidearm you like to begin with; a server is told it.
    const rlHip0 = () => (typeof rgS === 'object' && rgS.set && rgS.set.hip === 'eagle' ? 'eagle' : 'pistol');
    // Special guns in a box from a plane: two to choose from, three where more play, one between two sides; alone none that you have. Now and then the other sidearm, if somebody lacks it.
    function rlGifts(m) { const all = rmUp(m), l = RG_SPECIAL.filter(a => all.length !== 1 || !all[0].arms.includes(a)), out = []; while (l.length && out.length < (m.kind === 'teams' ? 1 : rmMany(m) > 2 ? 3 : 2)) { const a = l.splice(Math.floor(m.rnd() * l.length), 1)[0]; out.push(['gun', a, RG_GUNS[a].mag]); } return out; }
    const rlHip = (m, odds) => (m.rnd() < odds && m.players.some(p => p.state !== 'gone' && !p.arms.includes('eagle')) ? [['gun', 'eagle', RG_GUNS.eagle.mag]] : []);
    // What he can reach: [[id, kind, its things]], the nearest first. A box shows what waits for him from the moment he looks in.
    const rlClose = (m, p) => m.loot.filter(l => (RL_KINDS[l.kind].box || l.kind === 'pile') && l.done === undefined && !rlHigh(l) && Math.abs(l.z - p.z) < 1.2 && rlFar(l, p) < RL_HAND).sort((a, b) => rlFar(a, p) - rlFar(b, p));
    const rlThings = (l, p) => { const all = (l.goods || []).concat(l.own && l.own[p.seat] || []), at = q => (q[0] === 'gun' ? 0 : q[0] !== 'ammo' ? 2 : p.arms.includes(q[1]) ? 1 : 3); return all.map((q, i) => [at(q), i, q]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(q => q[2]); }, rlNear = (m, p) => rlClose(m, p).map(l => [l.id, l.kind, rlThings(l, p)]);
    // He looks into a box for the first time: his share of the ammunition, for the guns he has and those that lie in it.
    function rlLook(m, p) {
        for (const l of rlClose(m, p)) {
            const K = RL_KINDS[l.kind]; if (!K.box || rlHad(l, p)) continue; const sides = m.kind === 'teams', part = K.share * (sides ? 1 : rlPart(p)) * (p.more || 1), own = [], lies = (l.goods || []).filter(q => q[0] === 'gun').map(q => q[1]); if (!l.goods) l.goods = [];
            p.arms.filter(a => !RG_GUNS[a].nade).forEach(a => rlPut(own, 'ammo', a, Math.max(1, Math.round(RG_GUNS[a].keep * part)))); lies.forEach(a => { if (!p.arms.includes(a)) rlPut(own, 'ammo', a, RG_GUNS[a].gets); }); if (K.nades) own.push(['nade', '', K.nades + (p.pins || 0)]); if (K.kits) own.push(['kit', '', K.kits]);
            // Between two sides it is told, and his mates get a little.
            if (!l.open) { if (sides) { for (const q of m.players) { const g = q !== p && q.side === p.side && rlAble(q) && rlGive(q, 0.3, 1); if (g) rgSay(q, 'got', { kind: 'mate', list: g }); } rmSay(m, 'taken', { side: p.side, by: p.seat }); } l.open = true; }
            l.who |= 1 << p.seat; (l.own = l.own || {})[p.seat] = own; if (m.players.every(q => q.state === 'gone' || q.away || rlHad(l, q))) l.lit = 0; rgSay(p, 'lid');
        }
    }
    // Which of his guns goes for a: the one at slot, else the one he holds, else the first of its kind; null: there is room.
    const rlOut = (p, a, slot) => { const hip = RG_HIPS.includes(a), same = p.arms.filter(b => !RG_GUNS[b].nade && RG_HIPS.includes(b) === hip), held = p.gun.nade ? p.before : p.arm; return same.includes(p.arms[slot]) ? p.arms[slot] : same.length < (hip ? 1 : rlRoom(p)) ? null : same.includes(held) ? held : same[0]; };
    // Gun a, n rounds in it, into his hands; list: where the one goes whose place it takes: the one at slot, else the one he holds, else the first. His cards count for it. False: not now.
    function rlGun(p, a, n, slot, list) {
        if ((p.toss && p.toss.k === 'throw') || p.phase === 'done') return false; if (p.arms.includes(a)) { p.bag[a] = Math.min(RG_GUNS[a].keep, (p.bag[a] || 0) + n); return true; }
        const hip = RG_HIPS.includes(a), out = rlOut(p, a, slot), left = out && rlIn(p, out), held = p.arm === out || (p.gun.nade && p.before === out);
        if (out) p.arms = p.arms.map(b => (b === out ? a : b)); else p.arms = p.arms.concat(a); p.guns = p.guns || {}; p.guns[a] = Object.assign({}, RG_GUNS[a]); (p.tuned || []).forEach(f => Object.assign(p.guns[a], f(p.guns[a]))); p.mags[a] = n; p.bag[a] = p.bag[a] || 0; if (!hip || held) rgTake(p, a);
        if (out) { delete p.mags[out]; delete p.guns[out]; if (p.before === out) p.before = a; rlPut(list, 'gun', out, left); } return true;
    }
    // Where what he drops goes: the box or heap beside him, which then stays; else a new one before his feet; are there too many, the nearest.
    function rlHeapAt(m, p) { const all = m.loot.filter(l => l.kind === 'pile' && l.done === undefined && !rlEnds(l)), l = rlClose(m, p)[0] || (all.length < RL_HEAPS ? null : all.sort((a, b) => rlFar(a, p) - rlFar(b, p))[0]); if (l) { l.lasts = 0; return l.goods || (l.goods = []); } const at = rlSpot(m.w, p.x + 0.7 * Math.sin(p.yaw), p.y + 0.7 * Math.cos(p.yaw), p.z) || [p.x, p.y, Math.max(0, p.z)]; return rlLay(m, 'pile', at[0], at[1], { z: at[2], goods: [] }).goods; }
    // op: ['open'], ['shut']; ['take', id, what, gun, how many (all), slot]; ['drop', what, gun, how many]; ['all']: everything in reach but guns; ['use']: what rlOffer says; ['card', which]. True if anything came of it.
    function rlDo(m, p, op) {
        const [f, ...v] = op; if (f === 'card') return rmPick(p, v[0]); if (f === 'shut') { p.open = 0; return true; } if (!rlAble(p)) return false; if (f === 'open') { p.open = 1; rlLook(m, p); return true; }
        if (f === 'use') { const o = !(p.act && p.act.k !== 'x') && rlOffer(m, p), was = p.open; if (!o) return false; p.open = 1; if (o.k === 'open') rlLook(m, p); if (o.k !== 'gun' || rlDo(m, p, ['take', o.l.id, 'gun', o.gun])) rlDo(m, p, ['all', o.k !== 'all']); p.open = was; return true; }
        if (!p.open || p.act && p.act.k !== 'x') return false;
        const got = [], take = (list, q, most) => { const [k, a, n] = q, g = Math.min(n, most, rlMost(p, k, a) - rlHas(p, k, a)); if (!(g > 0)) return false; rlAdd(p, k, a, g); if (!(q[2] -= g)) list.splice(list.indexOf(q), 1); got.push([k === 'ammo' ? a : k, g]); return true; };
        if (f === 'all') { for (const l of rlClose(m, p)) for (const list of [l.own && l.own[p.seat], l.goods]) (list || []).slice().forEach(q => { if (q[0] !== 'gun' && (q[0] !== 'ammo' || p.arms.includes(q[1]))) take(list, q, 1e9); }); if (!got.length && !v[0]) rgSay(p, 'full'); }
        else if (f === 'take') {
            const [id, k, a, n, slot] = v, l = rlClose(m, p).find(l => l.id === id), list = l && [l.own && l.own[p.seat], l.goods].find(q => q && q.some(q => q[0] === k && q[1] === a)); if (!list) return false; const q = list.find(q => q[0] === k && q[1] === a);
            if (k !== 'gun') { if (!take(list, q, n || 1e9)) { rgSay(p, 'full'); return false; } } else { list.splice(list.indexOf(q), 1); const n = l.goods.length; if (!rlGun(p, a, q[2], slot, l.goods)) { list.push(q); return false; } if (l.goods.length > n) l.lasts = 0; got.push([a, 1]); }
        } else if (f === 'drop') {
            const [k, a, n] = v; if (k === 'gun') {
                if (!p.arms.includes(a) || RG_GUNS[a].nade || p.arms.length < 2) return false; const left = rlIn(p, a), next = p.arms.find(b => b !== a && rgRounds(p, b) > 0) || p.arms.find(b => b !== a); if (p.arm === a) rgTake(p, next); if (p.arm === a) return false;
                p.arms = p.arms.filter(b => b !== a); delete p.mags[a]; if (p.guns) delete p.guns[a]; if (p.before === a) p.before = next; rlPut(rlHeapAt(m, p), 'gun', a, left);
            } else { const g = Math.min(rlHas(p, k, a), n || 1e9); if (!(g > 0)) return false; rlAdd(p, k, a, -g); rlPut(rlHeapAt(m, p), k, a, g); if (k === 'ammo' && !p.bag[a] && !p.arms.includes(a)) delete p.bag[a]; } rgSay(p, 'put');
        }
        if (got.length) rgSay(p, 'got', { kind: 'box', list: got });
        // Nothing left in it for anybody: a heap is gone, a box stands there empty, between two sides to the end.
        for (const l of m.loot) if (l.done === undefined && l.goods && !l.goods.length) { if (l.kind === 'pile') l.done = 9; else if (RL_KINDS[l.kind].box && l.open && m.kind !== 'teams' && m.players.every(q => q.state === 'gone' || q.away || (rlHad(l, q) && !(l.own[q.seat] || []).length))) { l.done = -4; l.lit = 0; } }
        return true;
    }
    // How badly he wants some: 0 with seven magazines or more, all his guns together, 1 with none; one of a sidearm's counts for a third.
    const rlNeed = p => 1 - Math.min(1, (p.bag ? p.arms.filter(a => !RG_GUNS[a].nade) : []).reduce((s, a) => s + rgRounds(p, a) / rgGun(p, a).mag * (RG_HIPS.includes(a) ? 0.33 : 1), 0) / 7), rlPart = p => 0.3 + 1.1 * rlNeed(p);
    // The same of all who stand: half the one who has least, half everybody.
    const rlWant = m => { const l = rmUp(m).map(rlNeed); return l.length ? (Math.max(...l) + l.reduce((s, v) => s + v, 0) / l.length) / 2 : 0; };

    // ── What lies about ───────────────────────────────────────────────
    const rlNew = m => { m.loot = []; m.loots = 0; m.air = 0; m.early = 0; m.spot = -1; };
    // A level, free place as near to (x, y) as there is, on what is under z.
    function rlSpot(w, x, y, z = 0) {
        const z0 = Math.max(0, rgStand(w, x, y, z + 0.3)), free = (x, y) => Math.abs(rgStand(w, x, y, z0 + 1, 0) - z0) < 0.12; for (let i = 0; i < 60; i++) { const a = 2.4 * i, r = 0.07 * i, X = x + r * Math.cos(a), Y = y + r * Math.sin(a); if (free(X, Y) && [0, 1, 2, 3, 4, 5].every(k => free(X + 0.26 * Math.cos(k * 1.047), Y + 0.26 * Math.sin(k * 1.047)))) return [X, Y, z0]; } return null;
    }
    // Of what the dead leave only so many lie about: the oldest makes room.
    function rlLay(m, kind, x, y, more) {
        const l = Object.assign({ id: ++m.loots, kind, x, y, z: 0, t: 0, lit: RL_KINDS[kind].burns || 0, who: 0, rest: -1, open: false, done: undefined }, more), bags = rlEnds(l) ? m.loot.filter(q => rlEnds(q) && (q.kind === 'pile') === (kind === 'pile')) : []; if (bags.length >= (kind === 'pile' ? RL_PILES : RL_MOST)) m.loot.splice(m.loot.indexOf(bags[0]), 1); m.loot.push(l); return l;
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
    // Those of the places where no box stands.
    const rlFree = (m, l) => (l || []).filter(q => !m.loot.some(o => RL_KINDS[o.kind].box && Math.hypot(o.x - q[0], o.y - q[1]) < 1));
    // After a wave a box stands somewhere, its flare lit, not where the last one stood.
    function rlCache(m) { const l = rlFree(m, m.w.caches); if (!l.length) return; const q = rlPick(m, l.filter(q => q !== m.w.caches[m.spot] || l.length < 2), 9, true); m.spot = m.w.caches.indexOf(q); rlLay(m, 'cache', q[0], q[1], { goods: rlHip(m, 0.4) }); rmSay(m, 'cache', { p: [q[0], q[1], 0.5] }); }
    function rlAir(m, near = 8) { const l = rlFree(m, m.w.drops); if (!l.length) return; const q = near ? rlPick(m, l, near) : l[Math.floor(m.rnd() * l.length)]; rlLay(m, 'drop', q[0], q[1], { goods: rlGifts(m).concat(m.kind === 'teams' ? [] : rlHip(m, 0.35)) }); rmSay(m, 'plane', { p: [q[0], q[1], 20] }); }
    // In every third wave a plane comes over once some of them are down; in the others only if somebody has next to nothing left.
    function rlPlan(m) { if (m.air || m.calm > 0 || m.wave < 2 || Math.floor(2 * m.t) === m.asked) return; m.asked = Math.floor(2 * m.t); if (m.wave % 3 ? m.due + rmLiving(m) > 5 && rlWant(m) > 0.72 : m.due < 0.65 * m.all) { m.air = 1; rlAir(m); } }

    // ── A step ────────────────────────────────────────────────────────
    function rlTick(m, dt) {
        for (const l of m.loot) {
            const K = RL_KINDS[l.kind], high = rlHigh(l); l.t += dt; if (l.done !== undefined) { l.done += dt; continue; } if (l.t > (l.lasts || K.lasts) - 2) { l.done = l.lit = 0; continue; }
            if (high > 0) { if (!rlHigh(l)) rmSay(m, 'landed', { p: [l.x, l.y, 0.3] }); continue; }
            if (l.lit > 0) { l.lit = Math.max(0, l.lit - dt); if (m.foes && m.kind !== 'teams') rlCall(m, l, dt); }
            if (!K.box && l.kind !== 'pile') { const p = m.players.find(p => rlAble(p) && Math.abs(p.z - l.z) < 0.9 && rlFar(l, p) < RL_NEAR && rlTake(m, p, l)); if (p) l.done = 9; }
        }
        for (const p of m.players) if (!rlAble(p)) p.open = 0; else if (p.open) rlLook(m, p);
        m.loot = m.loot.filter(l => !(l.done > 2)); for (const l of m.loot) if (RL_KINDS[l.kind].box) l.rest = m.players.reduce((n, p) => (rlLeft(l, p) ? n | 1 << p.seat : n), 0);
    }
    // Is there something in it he can use: he has not looked yet, or has left it.
    const rlLeft = (l, p) => !rlHad(l, p) || rlThings(l, p).some(q => q[0] !== 'ammo' || p.arms.includes(q[1]));
    // What E would show him: a box with something for him, or what lies there.
    const rlReach = (m, p) => rlClose(m, p).find(l => rlFor(l, p)) || null, rlGuns = l => l.guns || (l.goods || []).filter(q => q[0] === 'gun').map(q => q[1]);
    // What E does here, without opening the inventory: a box not looked into yet is opened and its supplies taken; else a gun he has not, and for which of his; else supplies. Told by what his own tab knows of it, so that both sides say the same. A mate who is down comes first.
    function rlOffer(m, p) { const l = rlReach(m, p); if (!l) return null; if (RL_KINDS[l.kind].box && !rlHad(l, p)) return { l, k: 'open' }; const g = rlGuns(l), gun = g.find(a => !p.arms.includes(a)) || g[0]; return gun ? { l, k: 'gun', gun, out: p.arms.includes(gun) ? null : rlOut(p, gun) } : { l, k: 'all' }; }
    const rlBusy = (m, p) => m.players.some(q => q !== p && q.state === 'down' && Math.hypot(q.x - p.x, q.y - p.y) < RM_NEAR);
    // A bag is his who walks over it first.
    function rlTake(m, p, l) { const K = RL_KINDS[l.kind], got = rlGive(p, K.share * (m.kind === 'teams' ? 1 : rlPart(p)), K.nades + (l.nades || 0), K.kits + (l.kits || 0)); if (!got) return false; l.who |= 1 << p.seat; l.open = true; rgSay(p, 'got', { kind: l.kind, list: got }); return true; }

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
    const rlRow = (l, k) => [l.id, RL_NAMES.indexOf(l.kind), Math.round(l.x * 100), Math.round(l.y * 100), l.k === undefined ? (l.k = k - Math.round(l.t * 30)) : l.k, (l.lit > 0 ? 1 : 0) | (l.open ? 2 : 0) | (l.done === undefined ? 0 : l.done < 0 ? 4 : 8), l.who, Math.round(l.z * 100), rlGuns(l).map(a => RN_GUNS.indexOf(a)), l.rest];
    const rlFrom = ([id, kind, x, y, k, f, who, z, guns, rest], old) => Object.assign(old || { id }, { kind: RL_NAMES[kind], x: x / 100, y: y / 100, z: z / 100, k, lit: f & 1, open: !!(f & 2), who, rest, guns: guns.map(i => RN_GUNS[i]), done: f & 12 ? (old && old.done !== undefined ? old.done : f & 4 ? -4 : 0) : undefined });

    // ── To the eye and the ear ────────────────────────────────────────
    function rlEvent(e, S) {
        const r = S.run, ear = e.p ? rgEar(e.p) : null, teams = !!r.match && r.match.kind === 'teams';
        if (e.k === 'dry') { sndPlay('dry', 1); if (e.all) S.say = { text: 'Out of ammunition', sub: 'The knife still cuts (F). Look for bags and red flares', hot: true, t: 0, life: 2.6 }; return true; }
        if (e.k === 'lid') { sndPlay('lid', 1); return true; } if (e.k === 'put') { sndPlay('gear', 0.35); return true; }
        if (e.k === 'got') { S.got = { list: e.list, at: r.t }; sndPlay('gear', 0.6); return true; }
        if (e.k === 'full') { S.got = { list: null, at: r.t }; sndPlay('refuse', 1); return true; }
        if (e.k === 'laid') { sndPlay('gear', 0.25, '', ear); return true; }
        if (e.k === 'cache') { sndPlay('fizz', 1, '', ear); return true; }
        if (e.k === 'plane') { S.say = { text: 'Supply drop', sub: teams ? 'One special weapon, at the red smoke. It stays there' : 'Special weapons, at the red smoke. They will come for it too', t: 0, life: 3 }; sndPlay('plane', 1); return true; }
        if (e.k === 'landed') { S.jolt = Math.max(S.jolt || 0, 0.9 * (1 - ear.far)); sndPlay('crate', 1, '', ear); for (let i = 0; i < 9; i++) { const a = i * 0.7; rgPuff({ p: [e.p[0] + 0.5 * Math.cos(a), e.p[1] + 0.5 * Math.sin(a), 0.12], v: [1.3 * Math.cos(a), 1.3 * Math.sin(a), 0.4], s: 0.16, grow: 0.9, c: [0.24, 0.21, 0.18], a: 0.32, life: 0.9 }); } return true; }
        if (e.k === 'ambush') { S.say = { text: 'Ambush', sub: e.n + ' of them were waiting there', hot: true, t: 0, life: 1.9 }; sndPlay('scream', 0.8, '', ear); return true; }
        if (e.k === 'taken') { S.say = { text: RA_NAME[e.side] + ' opened the supply drop', hot: e.side !== r.side, t: 0, life: 1.8 }; return true; }
        return false;
    }
    // A flare hisses as long as it burns, from where it lies: the nearest one.
    function rlHear(S) {
        const r = S.run, l = (r.match.loot || []).filter(l => l.lit > 0 && !rlHigh(l)).sort((a, b) => rlFar(a, r) - rlFar(b, r))[0]; if (!l || S.state !== 'run' || rlFar(l, r) > 30 || (r.t < S.fizz && S.fizz - r.t < 2)) return; S.fizz = r.t + 0.8; sndPlay('fizz', 0.7, '', rgEar([l.x, l.y, 0.4]));
    }
    // On the print: over each box how far it is, at the picture's edge when it lies beyond; what E would do; what you have just taken; that there is nothing left. P: how to print.
    function rlPrint(S, r, m, P) {
        const { c, u, W, H, X, T, put, wide, plate } = P, I = RD_INK; if (r.state !== 'up' || S.keys.list) return; const l = rlReach(m, r);
        if (S.eyes) m.loot.forEach(q => {
            if (!RL_KINDS[q.kind].box || q === l || q.done !== undefined || (rlHad(q, r) && !rlGuns(q).length)) return; const high = rlHigh(q), [x0, y0, z, side] = S.eyes([q.x, q.y, high + 1.1]), pad = 34 * u, on = z > 0.3, x = on ? Math.max(pad, Math.min(W - pad, x0)) : side < 0 ? pad : W - pad, y = on ? Math.max(96 * u, Math.min(H * 0.8, y0)) : H * 0.46;
            const mid = Math.hypot((x - X) / u, (y - H / 2) / u), a = Math.min(1, 0.25 + mid / 150) * (1 - 0.6 * r.ads), ink = q.lit > 0 ? I.flare : I.loot; c.globalAlpha = a; rdBox(c, x, y, 11 * u, ink); c.globalAlpha = 1; put(Math.round(Math.hypot(rlFar(q, r), high - r.z)) + ' m', x, y + 21 * u, 13, ink, null, a);
            if (on && x === x0) return; const f = side < 0 ? -1 : 1; if (!on || x !== x0) { c.globalAlpha = a; c.fillStyle = ink; c.beginPath(); c.moveTo(x + f * 12 * u, y - 5 * u); c.lineTo(x + f * 19 * u, y); c.lineTo(x + f * 12 * u, y + 5 * u); c.fill(); c.globalAlpha = 1; }
        });
        if (l && !rlBusy(m, r)) {
            const o = rlOffer(m, r), t = o.k === 'open' ? (l.kind === 'drop' ? 'Open the supply drop' : 'Open the supplies') : o.k === 'gun' ? 'Take ' + RG_GUNS[o.gun].name : 'Take supplies', more = o.k === 'gun' && o.out ? 'for your ' + RG_GUNS[o.out].name : '', y = H * 0.64, w = wide(t, 19);
            if (!S.bag) { put(t, X + 14 * u, y, 19, I.loot); P.cap('E', X - w / 2 - 18 * u, y, 15); if (more) put(more, X + 14 * u, y + 19 * u, 14, null, null, 0.85); }
        }
        else if (r.mend || (r.kits && r.kits.n && r.hp < 40 && !r.gun.nade)) { const w = 190 * u, y = H * 0.64, M = r.mend; put(M ? 'Healing' : 'H to put on a healing pack', X, y, M ? 19 : 16, null, null, M ? 1 : 0.85); if (M) { plate(X - w / 2, y + 10 * u, w, 6 * u, 'rgba(255,255,255,.22)'); plate(X - w / 2, y + 10 * u, w * Math.min(1, M.t / M.T), 6 * u, RD_INK.heal); } }
        const g = S.got, t = g ? r.t - g.at : 9; if (t >= 0 && t < 2.6) put(g.list ? g.list.map(([k, n]) => (n === 1 && RG_GUNS[k] && !RG_GUNS[k].nade ? '' : '+' + n + ' ') + (k === 'nade' ? (n > 1 ? 'grenades' : 'grenade') : k === 'kit' ? (n > 1 ? 'healing packs' : 'healing pack') : RG_GUNS[k].name)).join('    ') : 'Your bag is full', X, H * 0.73, 18, g.list ? I.loot : null, null, Math.min(1, t * 9, (2.6 - t) * 3));
        else if (!r.gun.nade && !r.ammo && !(rgLeft(r) > 0)) put('Empty', X, H / 2 + 46 * u, 15, T.hot);
    }
