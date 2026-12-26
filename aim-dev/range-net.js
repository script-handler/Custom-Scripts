    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — ONLINE (a squad of two to four, or red against blue, through mp-server/range.js)
    // ═══════════════════════════════════════════════════════════════════
    // Over Pool's connection. The server plays the match; a tab sends what its player does, moves him at once by the same rules, and sets him right when the server says
    // otherwise. Everybody else is shown a tenth of a second ago, between two of the server's pictures. Times of the match are in its ticks, 30 a second.
    //   rnInit, rnState                          hooks in; what a menu shows
    //   rnHost, rnJoin, rnSit, rnBegin, rnLeave, rnSay  what a menu does
    //   rnRun, rnFrame                           your player in the running game; on by dt; what he does with his inventory goes to the server as it is (rlDo), and it says what lies near him (R.near)
    // First what both sides do alike: the server reads this file too, through rules.js.
    const RN_STEP = 1 / 60, RN_TICK = 1000 / 30, RN_GUNS = Object.keys(RG_GUNS), RN_STATES = ['up', 'down', 'out', 'gone', 'dead'], rnFine = v => Math.round(v * 1e4) / 1e4, rnCent = v => Math.round(v * 100);
    // A step as it is sent: [what is held and pressed, a bit each: forward, back, left, right, then RN_KEYS; yaw and pitch, ten-thousandths of a radian; the gun's key: 0 none, 1–5, 6 the next one].
    const RN_KEYS = ['run', 'duck', 'ads', 'fire', 'trig', 'reload', 'jump', 'roll', 'melee', 'nade', 'help', 'heal'];
    const rnPress = (inp, yaw, pitch) => [RN_KEYS.reduce((b, k, i) => (inp[k] ? b | 16 << i : b), (inp.f > 0 ? 1 : inp.f < 0 ? 2 : 0) | (inp.s < 0 ? 4 : inp.s > 0 ? 8 : 0)), Math.round((yaw - 2 * Math.PI * Math.round(yaw / (2 * Math.PI))) * 1e4), Math.round(pitch * 1e4), inp.arm === 'next' ? 6 : inp.arm >= 0 ? inp.arm + 1 : 0];
    // Step n of a player. Chance comes from the game's seed, his seat and n, and what is left is rounded: so both sides have the very same numbers.
    function rnStep(p, q, seed, n) {
        const b = q[0], inp = { f: (b & 1) - (b >> 1 & 1), s: (b >> 3 & 1) - (b >> 2 & 1), arm: q[3] > 5 ? 'next' : q[3] ? q[3] - 1 : undefined }; RN_KEYS.forEach((k, i) => { inp[k] = !!(b >> 4 + i & 1); });
        p.yaw = q[1] / 1e4; p.pitch = q[2] / 1e4; p.t = (n - 1) / 60; p.rnd = ppRandom(seed + Math.imul(n, 0x9E3779B1) + Math.imul(p.seat + 1, 0x85EBCA6B)); rgStep(p, RN_STEP, inp); rnRound(p);
    }
    // All that a step goes by: these, his magazines, what he is doing.
    const RN_OWN = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'bloom', 'cool', 'ads', 'leap', 'lag', 'rest', 'spent', 'duck', 'walked', 'reload', 'lung', 'gasp', 'amp', 'wait'], RN_BUSY = ['act', 'load', 'toss', 'mend'], RN_MES = RN_OWN.length + 15;
    function rnRound(p) {
        for (const k of RN_OWN) p[k] = rnFine(p[k] || 0);
        for (const k of RN_BUSY) { const o = p[k]; if (o) for (const i in o) o[i] = typeof o[i] === 'number' ? rnFine(o[i]) : Array.isArray(o[i]) ? o[i].map(rnFine) : o[i]; }
    }
    // The same as a list, to be compared and sent; and back into a player.
    const rnMe = p => [...RN_OWN.map(k => p[k]), p.ammo, RN_GUNS.indexOf(p.arm), RN_GUNS.indexOf(p.before), p.nades.n, p.nades.most, (p.work ? 1 : 0) | (p.low ? 2 : 0) | (p.sprint ? 4 : 0) | (p.held ? 8 : 0) | (p.over ? 16 : 0), RN_STATES.indexOf(p.state), p.shots, ...RN_BUSY.map(k => (p[k] ? JSON.stringify(p[k]) : 0)), JSON.stringify(p.mags), JSON.stringify(p.bag), p.kits.n];
    function rnPut(p, v) {
        RN_OWN.forEach((k, i) => { p[k] = v[i]; }); const [ammo, arm, was, n, most, f, state, shots, act, load, toss, mend, mags, bag, kits] = v.slice(RN_OWN.length), un = t => (t ? JSON.parse(t) : null);
        Object.assign(p, { ammo, arm: RN_GUNS[arm], before: RN_GUNS[was], nades: { n, most }, work: !!(f & 1), low: !!(f & 2), sprint: !!(f & 4), held: !!(f & 8), over: !!(f & 16), state: RN_STATES[state], shots, act: un(act), load: un(load), toss: un(toss), mend: un(mend), kits: { n: kits }, mags: un(mags) || {}, bag: un(bag) || {} }); p.gun = rgGun(p, p.arm);
    }
    // What is new in list B since A: [id, B's first k, then place and value of whatever else changed], or null. Without A: since nothing but zeros. rnAdd puts it on A again; n: how long a list is.
    function rnDiff(id, A, B, k) { let d = null; for (let i = 0; i < B.length; i++) if (B[i] !== (A ? A[i] : 0)) { if (!d) d = [id, ...B.slice(0, k)]; if (i >= k) d.push(i, B[i]); } return d; }
    function rnAdd(A, d, k, n) { const B = A ? A.slice() : Array(n).fill(0); for (let i = 0; i < k; i++) B[i] = d[i + 1]; for (let i = k + 1; i < d.length; i += 2) B[d[i]] = d[i + 1]; return B; }
    // One of the dead, a tick: x, y, yaw, steps, time, always; z, going, bite, three of its jolt, rage, how far over something or into its fall onto its belly, how far fallen, bits (fallen, on its face, to the right, hung, lies on something, sinks, low, going low), worn, lost,
    // the brute's strength; its wounds, and its way over something as numbers: lists, the same ones until they change; how flat it lies and how upright that is, on a wall.
    const RN_FOE = 5, RN_FOES = 22, rnTrips = b => b.trip > 0 && b.trip < 1;
    function rnFoe(b) {
        const f = b.fall, c = b.climb || b.hung, last = b.cuts[b.cuts.length - 1]; if (last !== b.cut) { b.cut = last; b.wire = b.cuts.map(q => q.map(v => Math.round(v * 1000) / 1000)); } if (c && !c.wire) c.wire = [...c.from, ...c.q, c.O.end, c.O.e0, c.O.e1].map(rnFine);
        return [rnCent(b.x), rnCent(b.y), rnCent(b.yaw), Math.round(b.ph * 200), Math.round(b.t * 50), rnCent(b.z), rnCent(b.go), rnCent(b.bite), ...b.jolt.map(rnCent), rnCent(b.rage), c ? rnCent(c.t) : rnTrips(b) ? rnCent(b.trip) : 0, f ? rnCent(f.u) : 0, (f ? 1 | (f.way > 0 ? 2 : 0) | (f.s > 0 ? 4 : 0) : 0) | (b.hung ? 8 : 0) | (b.on !== undefined ? 16 : 0) | (b.sink ? 32 : 0) | (b.low ? 64 : 0) | (!c && rnTrips(b) ? 128 : 0), b.worn, b.lost, b.brute ? Math.ceil(100 * Math.max(0, Math.min(b.hp / b.full, b.head / b.heads))) : 0, b.wire || 0, c ? c.wire : 0, b.low || rnTrips(b) ? 0 : rnCent(b.flat), rnCent(b.tilt)];
    }
    // It between two such lists, as rmShow has it: place and pose on their way from A to B, all else B's. way(numbers): what climbing it that is.
    function rnMix(A, B, q, way) {
        const v = i => (A[i] + (B[i] - A[i]) * q) / 100, F = B[14], on = had => { const a = had ? A[12] : 0; return (a + (B[12] - a) * q) / 100; }, trip = F & 128 ? on(A[14] & 128) : 0;
        return { x: v(0), y: v(1), z: v(5), yaw: v(2), way: 0, t: v(4) * 2, go: v(6), bite: v(7), jolt: [v(8), v(9), v(10)], fall: F & 1 ? { u: v(13), way: F & 2 ? 1 : -1, s: F & 4 ? 1 : -1 } : null, ph: v(3) / 2, rage: v(11), lost: B[16], climb: B[19] ? { O: way(B[19]), t: on(A[19]) } : null, low: !!(F & 64), trip, flat: F & 64 ? 1 : v(20), tilt: v(21), wall: B[21] > 50, vz: 0, crawl: trip || (F & 64 ? 1 : v(20)), worn: B[15], cuts: B[18] || [] };
    }
    // A player, a tick: x, y, yaw, pitch, metres walked, his steps, always; then how he stands, his gun, what he is doing; then how he is doing (RN_FATE and his tally).
    const RN_MAN = 6, RN_ACTS = ['', 'vault', 'roll', 'blow', 'down', 'dead', 'climb'], RN_HANDS = ['', 'pull', 'hold', 'throw', 'next', 'safe'], RN_FATE = [['hp', 1], ['most', 1], ['bleed', 10], ['help', 100], ['score', 1], ['streak', 1], ['board', 100], ['dying', 100], ['hits', 1], ['heads', 1], ['blown', 1], ['multi', 1], ['back', 10], ['safe', 10], ['open', 100]], RN_TALLY = ['down', 'heads', 'officers', 'bossed', 'helped', 'kills', 'deaths'], RN_POSE = 22, RN_MEN = RN_POSE + 3 + RN_FATE.length + RN_TALLY.length;
    function rnMan(p, n) {
        const A = p.act, T = p.toss, to = A && (A.k === 'vault' || A.k === 'climb' ? [A.to[0] - A.from[0], A.to[1] - A.from[1]] : A.way), load = p.reload ? Math.max(1, rnCent(1 - p.reload / (p.load ? p.load.T : p.gun.reload))) : 0;
        return [rnCent(p.x), rnCent(p.y), rnCent(p.yaw), rnCent(p.pitch), rnCent(p.walked), n, rnCent(p.z), rnCent(p.vx), rnCent(p.vy), rnCent(p.vz), rnCent(p.duck), rnCent(p.ads), (p.sprint ? 1 : 0) | (p.low ? 2 : 0) | (p.helps ? 4 : 0) | (p.work ? 8 : 0) | (p.load ? 16 : 0) | (p.away ? 32 : 0) | (p.won ? 64 : 0) | (p.over ? 128 : 0), RN_GUNS.indexOf(p.arm), load,
            A ? Math.max(0, RN_ACTS.indexOf(A.k)) : 0, A ? rnCent(Math.min(99, A.t)) : 0, A ? rnCent(Math.min(99, A.T)) : 0, to ? rnCent(Math.atan2(to[0], to[1])) : 0, A && A.lift ? rnCent(A.lift) : A && A.k === 'climb' ? rnCent(A.z1) : 0, T ? RN_HANDS.indexOf(T.k) + (T.low ? 8 : 0) : 0, T ? rnCent(Math.min(99, T.t)) : 0,
            RN_STATES.indexOf(p.state), (p.by === undefined ? -1 : p.by) + 1, ...RN_FATE.map(([k, u]) => Math.ceil((p[k] || 0) * u)), ...RN_TALLY.map(k => p.tally[k] || 0), (p.pick ? RN_GUNS.indexOf(p.pick) : 0) + (p.hip === 'eagle' ? 32 : 0)];
    }
    // Among somebody's last places L the two that his step n lies between, and how far on; and how he is there: for the picture, and for the server to look back.
    const rnFind = (L, n) => { let j = 1; while (j < L.length - 1 && L[j][5] < n) j++; const a = L[j - 1], b = L[j] || a; return [a, b, b[5] > a[5] ? Math.max(0, Math.min(1, (n - a[5]) / (b[5] - a[5]))) : 1]; };
    function rnPlace([a, b, u]) {
        const far = Math.hypot(b[0] - a[0], b[1] - a[1]) > 300, v = k => (a[k] + (b[k] - a[k]) * (far ? 1 : u)) / 100, turn = Math.atan2(Math.sin((b[2] - a[2]) / 100), Math.cos((b[2] - a[2]) / 100)), F = b[12], act = RN_ACTS[b[15]], hand = RN_HANDS[b[20] & 7], arm = RN_GUNS[b[13]] || 'smg', G = RG_GUNS[arm], on = b[18] / 100;
        return { x: v(0), y: v(1), z: v(6), yaw: a[2] / 100 + turn * u, pitch: v(3), walked: v(4), vx: v(7), vy: v(8), vz: v(9), duck: v(10), ads: v(11), sprint: !!(F & 1), low: !!(F & 2), helps: !!(F & 4), work: !!(F & 8), arm, gun: G, reload: b[14] ? (1 - b[14] / 100) * (F & 16 ? G.shell || 0.5 : G.reload) || 0.01 : 0, load: F & 16 ? { i: 0, n: 1, T: G.shell || 0.5 } : null,
            act: act ? { k: act, t: a[15] === b[15] && b[16] >= a[16] ? v(16) : b[16] / 100, T: b[17] / 100, way: [Math.sin(on), Math.cos(on)], lift: b[19] / 100, z1: b[19] / 100 } : null, toss: hand ? { k: hand, low: !!(b[20] & 8), t: a[20] === b[20] && b[21] >= a[21] ? v(21) : b[21] / 100, T: { pull: RX_NADE.pull, throw: RX_NADE.throw, next: RX_NADE.next, safe: RX_NADE.safe }[hand] || 0 } : null };
    }
    // Told by a player's own steps: his tab said them already. All but the last few his mates see or hear.
    const RN_SEEN = ['shot', 'pellet', 'reload', 'loaded', 'shell', 'arm', 'vault', 'jump', 'land', 'roll', 'swing', 'blow', 'cut', 'pin', 'lever', 'toss', 'step', 'climb'], RN_FELT = RN_SEEN.concat('safe', 'clink', 'thump', 'duck', 'inhale', 'exhale', 'none', 'dry', 'mend', 'unmend', 'mended');
    // What a tab runs on its own must read the same on both sides, or it would be set right all the time: this number is made of the words of those rules, so any change to them shows by itself.
    const rnWords = (l, h) => l.reduce((h, f) => { const s = typeof f === 'function' ? String(f).replace(/\/\/.*$/gm, '').replace(/\s+/g, '') : JSON.stringify(f); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; return h; }, h);
    const RG_RULES = rnWords([rgStep, rgNear, rgReload, rgLoaded, rgLeft, rgRounds, rgFill, rgDry, rgMend, RG_KIT, RG_SPECIAL, rlPack, rlRow, rlFrom, rlDo, rlNear, rlOffer, rlOut, RL_NAMES, RG_HIPS, rgArms, rgGun, rgHas, rgTake, rgBreathe, rgMove, rgSlide, rgEye, rgAcross, rgOver, rgSpread, rgFire, rgDir, rxToss, rxLet, rxAim, rxFly, RG_MORE.squad.input, RG_MORE.squad.arms, rtWorld, rtTop, rkStand, rkTop, rgIndex, rgDeck, rgOwn, rgStand, rgFits, rgCeil, rgGo, rgSettle, rgRise, rgClimb, rgRising, [RG_STEP, RG_MAN, RG_SOLE, RG_GRAB], rnPress, rnStep, rnRound, rnMe, rnPut, rnDiff, rnFoe, rnMix, rnMan, rnFind, rnPlace, rnPlan, RN_KEYS, RN_OWN, RN_ACTS, RN_FATE, RN_TALLY, RG_GUNS, RX_NADE, RG_ROLL, RG_BLOW, [RG_EYE, RG_BODY, RG_LOW, RG_CLIMB, RG_LEAP, RG_FALL, RG_DUCK], RT_CARS, RT_WALLS, RT_BINS, RT_BARRELS, RT_BOMBS, RT_HEAPS], 0x811C9DC5);
    // The same for the teams, with their own rules and the yard as it is built; made when it is first asked for. 0: they are not there.
    const rnYard = { n: 0, squad: 0 }, rnRules = kind => (kind !== 'teams' ? rnYard.squad || (rnYard.squad = rnWords(RH_PLACES.map(k => rnBuilt(RK_PLACES[k].world())), RG_RULES)) : !RG_MORE.teams ? 0 : rnYard.n || (rnYard.n = rnWords([RG_MORE.teams.input, rvArm, rvBody, rvShot, rvMeet, rvReach, RV_LEGS, RV_PICK, rnBuilt(RG_MORE.teams.world())], RG_RULES)));
    function rnBuilt(w) { const h = []; for (let x = 0.25; x < w.W; x += 0.5) for (let y = 0.25; y < w.H; y += 0.5) h.push(w.top(x, y)); return JSON.stringify([w.W, w.H, w.solids, (w.decks || []).map(d => [d.x, d.y, d.a, d.hx, d.hy, d.z, d.sx, d.sy, d.t]), w.starts, w.spots, w.things, w.start, w.first, w.gates, w.lift, h], (k, v) => (typeof v === 'number' ? Math.round(v * 1e3) : v)); }
    // How one gets over something, worked out again from those numbers, as rmMount did it.
    function rnPlan(w, b, [x, y, u, v, end, e0, e1]) { const h = []; for (let i = 0; i * 0.04 < end + 1.2; i++) { const z = w.top(x + u * i * 0.04, y + v * i * 0.04); h.push(z > 2 ? 0 : z); } return rbOver(end, e0, e1, P => h[Math.max(0, Math.round(P / 0.04))] || 0, b.S.side > 0 ? 0 : 1, b.low, b.S.size); }

    // ── The lobby ─────────────────────────────────────────────────────
    const rnNet = { tables: null, table: null, quit: '', note: '', said: {}, sayAt: 0, rev: 0, run: null, now: () => performance.now() };
    const rnUp = () => typeof poolNet === 'object' && poolNet.state === 'open', rnTell = (a, m) => { if (rnUp()) poolNetRaw(Object.assign({ t: 'range', a }, m)); }, rnBump = what => { rnNet.rev++; if (typeof ryOn === 'function') ryOn(what || 'change'); };
    function rnInit() {
        if (typeof poolNet !== 'object') return; poolNet.on.range = rnOn; if (rnUp()) { if (!rnNet.tables) rnTell('sync'); return; }
        if (userPreferences.poolNetAuto && userPreferences.poolNetServer && poolNet.state === 'off' && !poolNet.wanted) poolNetConnect(userPreferences.poolNetServer);
    }
    // { line: off, connecting, open, down; servers: as poolNet knows them; tables: null until told, else [{ id, kind, host, size, names, live, wave }], of teams red and blue too, the names on each side; table: yours { id, kind, size, host, you, live, seats: [{ name, state, side }] } or null: of teams always
    // eight seats, 0 to 3 red, 4 to 7 blue, a free one without a name;
    // note; on: a game runs; said: what each seat last said, for 4 s; ping: ms until the server's answer to a step; rev: another number whenever something here changed }.
    function rnState() {
        const N = rnNet, P = typeof poolNet === 'object' ? poolNet : { state: 'off', rev: 0 }, T = N.table, now = Date.now(), said = {}; Object.keys(N.said).forEach(i => { if (now - N.said[i].at < 4000) said[i] = N.said[i].text; });
        return { rev: N.rev + P.rev, line: P.state, servers: P.servers || [], tables: N.tables, table: T && { id: T.id, kind: T.kind || 'squad', place: T.place, size: T.size, host: T.host, you: T.you, live: T.live, seats: T.seats, last: T.last }, note: N.note, on: !!rnRun(), said, ping: N.run ? Math.round(N.run.ping) : 0 };
    }
    // quit: the table you have left. What the server had already sent of it, or still thinks after a lost line, does not bring you back.
    const rnHost = (size, kind = 'squad', place) => { rnNet.note = rnNet.quit = ''; rnTell('host', { size, kind, place, hip: rlHip0(), rules: rnRules(kind) }); }, rnJoin = id => { rnNet.note = rnNet.quit = ''; const t = (rnNet.tables || []).find(t => t.id === id); rnTell('join', { id, hip: rlHip0(), rules: rnRules(t && t.kind) }); }, rnBegin = () => rnTell('begin'), rnSit = (side, i) => rnTell('sit', { side, seat: i });
    function rnLeave() { if (rnNet.table) rnNet.quit = rnNet.table.id; rnTell('leave'); rnDrop(); rnBump(); }
    const rnAsk = op => rnTell('bag', { op });
    function rnSay(text) { const N = rnNet, now = Date.now(); if (!N.table || now - N.sayAt < 1200 || !String(text || '').trim()) return false; N.sayAt = now; rnTell('say', { text }); return true; }
    function rnDrop() { const N = rnNet; N.table = null; N.said = {}; N.run = null; if (typeof poolNet === 'object') poolNet.hold = false; }
    const RN_WHY = { error: 'Something went wrong in this game, so the server closed it', lost: 'Lost the server', shutdown: 'The server was stopped', timeout: 'You were away too long', gone: 'You are no longer in that game' };
    function rnOn(m) {
        const N = rnNet;
        switch (m.a) {
        // One that cannot be read: all of it is asked for again.
        case 's': { const R = N.run; if (!R) return; try { rnHear(R, m); } catch (e) { R.got = null; if (N.now() - (R.asked || -1e4) > 2000) { R.asked = N.now(); console.warn('Range:', e); rnTell('sync'); } } return; }
        case 'tables': N.tables = m.list || []; if (N.table && m.you !== N.table.id) { rnDrop(); N.note = RN_WHY.gone; } break;
        case 'table': {
            if (m.id === N.quit) { rnTell('leave'); return; } const R = N.run, same = R && R.id === m.id && R.game === m.game; N.table = m; N.note = ''; poolNet.hold = !!m.live;
            if (m.live && same) rnSeats(R, m); else if (m.live) { rnStart(m); rnBump('begin'); return; } else if (R && !same) N.run = null;
            // Back after a lost line: from where the server has you.
            if (m.live && same && m.n !== undefined) Object.assign(R, { n: m.n, steps: [], out: [], got: null, me: null, fresh: true }); break;
        }
        case 'say': if (N.table) N.said[m.s] = { text: String(m.text || ''), at: Date.now() }; break;
        case 'closed': if (!N.table && !N.run) return; rnDrop(); N.note = RN_WHY[m.reason] || ''; break;
        case 'note': N.note = m.msg || ''; break;
        }
        rnBump();
    }

    // ── A game ────────────────────────────────────────────────────────
    const RN_LAG = [100, 250];    // how long ago everybody else is shown, ms, on a steady line and at most
    // p: your player as the game shows him; sim: as he is after your last step; m: the match as it is shown. n: that step's number; steps: those the server has not answered; out: not sent yet; snaps: the server's pictures
    // from the one shown on, got: the newest; V: the time shown, in ticks; acc: s since the last step; err: what is left to see of a correction.
    function rnStart(T) {
        const kind = T.kind || 'squad', teams = kind === 'teams', p = rgNew('more', kind, Math.random, T.place), w = p.w, m = { kind, w, net: true, o: {}, rnd: Math.random, players: [], t: 0, acc: 0, pic: 0, wave: 0, all: 0, due: 0, calm: 3, foes: [], hats: [], lift: false, over: false, ways: { redo() {}, flood() {}, down: () => null } }; if (teams) Object.assign(m, { score: { red: 0, blue: 0 }, to: 0, left: RV_TIME, sudden: false, feed: [], win: null }); rxNew(m); rlNew(m);
        p.C = Object.assign({}, RG_MORE[kind], teams ? RN_SIDES : RN_CARD); p.phase = 'run'; p.hip = rlHip0(); rmJoin(m, p, T.you); m.players.length = 0; p.side = T.seats[T.you].side; if (teams) { p.pick = 'smg'; [p.x, p.y, p.yaw] = w.starts[p.side][T.you % 4]; } else [p.x, p.y] = rmSpot(w, T.you); const sim = Object.assign({}, p, { ev: [], air: [], mags: {}, bag: Object.assign({}, p.bag), kits: Object.assign({}, p.kits), nades: Object.assign({}, p.nades) });
        const R = rnNet.run = { id: T.id, teams, see: null, game: T.game, seed: T.seed, m, p, sim, n: T.n || 0, steps: [], out: [], first: 0, at: -1, snaps: [], got: null, me: null, fresh: true, quiet: false, foes: new Map(), air: [], V: 0, seen: 0, late: [], lead: [], acc: 0, tap: {}, was: [p.x, p.y, p.z], err: [0, 0, 0], ping: 0, last: 0, done: false, fix: { n: 0, far: 0, most: 0, any: 0 } }; rnSeats(R, T); return R;
    }
    // Everyone by seat, you among them.
    function rnSeats(R, T) {
        const { m, p } = R; T.seats.forEach((s, i) => {
            if (i !== p.seat && !m.players[i]) { const q = { C: { arms: [] }, w: m.w, ev: { push() {} }, x: p.x, y: p.y, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, duck: 0, ads: 0, walked: 0, sway: [0, 0], act: null, arm: 'smg', gun: RG_GUNS.smg, ammo: 1, cool: 0, bloom: 0, reload: 0, load: null, work: false, t: 0, score: 0, streak: 0, phase: 'run', low: false, sprint: false }; rmJoin({ players: [] }, q, i); q.match = m; q.state = 'gone'; m.players[i] = q; }
            const q = i === p.seat ? (m.players[i] = p) : m.players[i]; q.name = s.name; q.side = s.side;
        });
    }
    const rnRun = () => { const R = rnNet.run; return R && !R.done ? R.p : null; };
    // How your steps differ here from the server's: a shot is told at once, what it does waits.
    const RN_CARD = {
        healed: null, fell: null,
        step(r, dt, inp) { rxToss(r, dt, inp); },
        shot(r, o, d, wall, more) {
            if (rnNet.run.quiet) return { p: o }; const G = r.gun, been = []; let first = null, head = false, left = 1;
            for (let q; left > 0.15 && been.length < 4 && (q = rmShot(r.match, o, d, wall.d, been));) {
                const b = q.b, face = q.part[4] === 2, hat = face && b.worn > 1, steel = hat || (b.worn > 0 && q.part[4] === 1); if (!first) { first = q; if (r.landed !== r.shots) { r.landed = r.shots; r.hits++; } rgSay(r, more ? 'pellet' : 'shot', { p: q.p, n: d.map(v => -v), kind: steel ? 'armour' : 'flesh', d: q.t }); }
                if (face && !hat) head = true; rgSay(r, 'foe', { by: r.seat, b, what: hat ? 'hat' : steel ? 'vest' : 'flesh', head: face && !hat, dead: false, p: q.p, d, big: false }); been.push(b); left *= (G.through || 0) * (steel ? 0.3 : 1);
            }
            return first && { p: first.p, t: first.b, head };
        },
        blow(r) {
            const f = [Math.sin(r.yaw), Math.cos(r.yaw)]; let near = null, best = 1.75 + (r.blade ? 0.35 : 0); if (rnNet.run.quiet) return true; for (const b of r.match.foes) { const x = b.x - r.x, y = b.y - r.y, d = Math.hypot(x, y); if (!b.fall && d < best && x * f[0] + y * f[1] > 0.5 * d) { near = b; best = d; } } if (!near) return false;
            const p = [near.x - f[0] * 0.16, near.y - f[1] * 0.16, near.low ? 0.3 : 1.32]; rgSay(r, 'foe', { by: r.seat, b: near, what: near.worn ? 'vest' : 'flesh', head: false, dead: false, p, d: [f[0], f[1], 0], big: false }); rgSay(r, 'cut', { p }); return true;
        }
    };

    // With two sides: whom a bullet or the knife meets is a player, and that is told at once; what it does to him is the server's to say.
    const RN_SIDES = {
        healed: null, fell: null,
        step(r, dt, inp) { if (r.wait > 0) r.wait = Math.max(0, r.wait - dt); rxToss(r, dt, inp); },
        shot(r, o, d, wall, more) {
            if (rnNet.run.quiet) return { p: o }; const h = rvShot(r.match, r, o, d, wall.d); if (!h) return null; const head = h.part === 2, first = r.landed !== r.shots; if (first) { r.landed = r.shots; r.hits++; r.wet = 0; }
            rgSay(r, more ? 'pellet' : 'shot', { p: h.p, n: d.map(v => -v), kind: h.q.safe > 0 ? 'armour' : 'flesh', d: h.t }); if (!(h.q.safe > 0) && ++r.wet < 6) rgSay(r, 'hit', { by: r.seat, who: h.q.seat, head, p: h.p, d }); return { p: h.p, t: h.q, head };
        },
        blow(r) { if (rnNet.run.quiet) return true; const h = rvReach(r.match, r); if (!h) return false; rgSay(r, 'cut', { p: h.p }); if (!(h.q.safe > 0)) rgSay(r, 'hit', { by: r.seat, who: h.q.seat, head: false, p: h.p, d: [Math.sin(r.yaw), Math.cos(r.yaw), 0] }); return true; }
    };

    // ── What the server says ──────────────────────────────────────────
    function rnHear(R, s) {
        const old = s.full ? null : R.got, { m, p, sim } = R, now = rnNet.now(); if (!old && !s.full) return;
        const f = new Map(old ? old.f : []), men = old ? old.p.slice() : [], q = old ? old.q.slice() : []; (s.w || []).forEach(([id, kind, S, skin, dye, legs]) => { if (!R.foes.has(id)) R.foes.set(id, { id, kind, S, skin, dye, legs, low: false, trip: 0, brute: kind === 'brute', full: 100, heads: 100, gone: 0, look: {} }); });
        (s.x || []).forEach(id => f.delete(id)); (s.f || []).forEach(d => f.set(d[0], rnAdd(old && old.f.get(d[0]), d, RN_FOE, RN_FOES))); (s.p || []).forEach(d => { men[d[0]] = rnAdd(men[d[0]], d, RN_MAN, RN_MEN); }); (s.q || []).forEach(d => { q[d[0]] = d; });
        const S = { k: s.k, f, p: men, q, m: s.m || (old && old.m), g: s.g || [], l: s.l || (old && old.l) || [], e: s.e || [], full: s.full }; if (s.full) R.snaps = R.snaps.slice(0, 1); R.got = S; R.snaps.push(S);
        // Nobody looks (a hidden tab draws nothing): only the last few are kept, and of what they told only what must not be missed.
        while (R.snaps.length > 12) { const gone = R.snaps.shift(), S = R.snaps[0]; S.full = S.full || gone.full; S.e.unshift(...gone.e.filter(e => ['end', 'hat', 'burn'].includes(e.k))); }
        // A barrel that is gone no longer stands in your way.
        (s.q || []).forEach(([i, , , gone]) => { const t = m.things[i]; if (gone && t && t.kind === 'barrel') m.w.solids = m.w.solids.filter(b => b.thing !== t.i); });
        // How late this one is, against the others: the least of them is the line at its best.
        if (now - R.last > 500) R.late.length = 0; R.last = now; R.late.push(now - s.k * RN_TICK); if (R.late.length > 45) R.late.shift(); if (R.snaps.length === 1 || Math.abs(rnGoal(R, now) - R.V) > 9) R.V = rnGoal(R, now);
        // Everyone's last places (v), and how far their steps are ahead of the match's clock, picture by picture (l); whose steps stopped for longer begins anew.
        men.forEach((v, i) => {
            const had = R.lead[i], was = had && had.v[had.v.length - 1], l = was && v[5] >= was[5] ? had : (R.lead[i] = { c: 0, l: [], v: [], at: v[5], still: 9 }), d = v[5] - 2 * s.k;
            if (l.v.length && v[5] === was[5]) { l.v[l.v.length - 1] = v; if (++l.still > 4) return; } else { if (l.still > 4) { l.l.length = 0; l.c = d; } l.still = 0; l.v.push(v); if (l.v.length > 24) l.v.shift(); }
            l.l.push(d); if (l.l.length > 20) l.l.shift();
        });
        if (s.kit) { const { arms, guns, fleet, blade, cards, draws, hand } = s.kit; [p, sim].forEach(r => { Object.assign(r, { arms, guns, fleet, blade, cards, draws, hand }); r.gun = rgGun(r, r.arm); }); }
        // What concerns only you, or a print tells, does not wait for the picture. Set down somewhere, you look the way that place does.
        S.e = S.e.filter(e => { if (e.k === 'back' ? !R.teams || e.seat !== p.seat : !RN_NOW.includes(e.k) || (e.k === 'hit' && e.p)) return true; if (e.k === 'back') { p.yaw = e.yaw; p.pitch = 0; } if (e.k === 'kill') { m.feed.push(Object.assign({ t: m.t }, e)); if (m.feed.length > 6) m.feed.shift(); } p.ev.push(e); return false; });
        if (s.near !== undefined) R.near = s.near || [];
        if (s.me) { R.me = rnAdd(s.full ? null : R.me, s.me, 0, RN_MES); rnMend(R, s.me[0], R.me, !!s.kit); }
    }
    const RN_NOW = ['card', 'deal', 'nocard', 'got', 'full', 'lid', 'put', 'hit', 'struck', 'died', 'kill', 'point', 'last', 'sudden', 'begun'];
    const rnGoal = (R, now) => { const a = Math.min(...R.late), b = Math.max(...R.late); return (now - a - Math.max(RN_LAG[0], Math.min(RN_LAG[1], b - a + 45))) / RN_TICK; };
    // Your steps up to n are done there, and that is how you stood after it. If it is not how you stood here, the later ones are made again from there, silently.
    function rnMend(R, n, v, force) {
        const L = R.steps, s = R.sim; while (L.length && L[0].n < n) L.shift(); const had = L.length && L[0].n === n ? L.shift() : null; if (had) R.ping += (rnNet.now() - had.t - R.ping) * 0.1; if (R.n < n) R.n = n; if (had && !force && had.v.every((q, i) => q === v[i])) return;
        const x = s.x, y = s.y, z = s.z, arm = s.arm, state = s.state; rnPut(s, v); R.quiet = true; for (const q of L) { rnStep(s, q.q, R.seed, q.n); q.v = rnMe(s); s.ev.length = 0; rnThrown(R, q.n); } R.quiet = false;
        const far = Math.hypot(s.x - x, s.y - y, s.z - z), F = R.fix; if (had && !force && s.state === state) { F.any++; if (far > 0.02 || s.arm !== arm) { F.n++; F.far += far; F.most = Math.max(F.most, far); } }
        if (R.fresh || far > 2.5) R.err = [0, 0, 0]; else R.err = [R.err[0] + x - s.x, R.err[1] + y - s.y, R.err[2] + z - s.z]; R.fresh = false; if (s.arm !== arm) R.p.ev.push({ k: 'arm' });
    }
    // A grenade that has just left your hand, once only.
    function rnThrown(R, n) { R.sim.air.forEach(g => { if (!R.air.some(q => q.n === n)) R.air.push(Object.assign(g, { n })); }); R.sim.air.length = 0; }

    // ── A picture ─────────────────────────────────────────────────────
    // On by dt: your steps, what the server's pictures show by now, and you between two steps. { p, m }: your player and the match, or null. inp: as rgStep's; what is pressed counts for the first step.
    function rnFrame(dt, inp) {
        const R = rnNet.run; if (!R) return null; const { p, m } = R; inp = inp || {}; dt = Math.max(0, Math.min(0.25, dt)); if (!R.got || !rnUp()) return { p, m };
        const T = R.tap; ['trig', 'reload', 'jump', 'roll', 'melee', 'nade', 'heal', 'arm'].forEach(k => { if (inp[k] || inp[k] === 0) T[k] = inp[k]; });
        if (!R.sim.over && R.steps.length < 240) {
            const held = Object.assign({}, inp, { trig: false, reload: false, jump: false, roll: false, melee: false, nade: false, heal: false, arm: undefined }), one = () => { rnOne(R, Object.assign({}, held, R.tap)); R.tap = {}; }; let made = 0;
            for (R.acc += dt; R.acc >= RN_STEP; R.acc -= RN_STEP) { one(); made++; } if (!made && R.acc >= 0 && Object.keys(T).length) { one(); R.acc -= RN_STEP; }    // pressed: not a moment later than it can be seen
        } else R.tap = {};
        rnShow(R, dt); rnSee(R, inp, dt); rgRecoil(p, dt); return { p, m };
    }
    function rnOne(R, inp) {
        const s = R.sim, q = rnPress(inp, R.p.yaw, R.p.pitch), n = ++R.n, shots = s.shots, cut = s.act && s.act.fell; R.was = [s.x, s.y, s.z]; rnStep(s, q, R.seed, n); R.p.ev.push(...s.ev.splice(0)); rnThrown(R, n);
        R.air = R.air.filter(g => { rxFly(R.p, g, RN_STEP); return (g.fuse -= RN_STEP) > -1; });
        // at: the time of the picture you shot at, else of the last one.
        R.steps.push({ n, q, v: rnMe(s), t: rnNet.now() }); if (!R.out.length) { R.first = n; R.at = -1; } R.out.push(q); if (s.shots !== shots || (s.act && s.act.fell && !cut)) R.at = R.seen; 
        // see: the others as they stood on your screen then, by their own steps.
        if (R.at >= 0 && R.teams && !R.see) R.see = R.m.players.flatMap((o, i) => (o.side !== R.p.side && o.state === 'up' && R.lead[i] ? [[i, rnCent(R.lead[i].at)]] : [])); if (R.out.length < 2) return;
        rnTell('in', { n: R.first, s: R.out, at: Math.round((R.at < 0 ? R.seen : R.at) * RN_TICK), see: R.at >= 0 && R.see || undefined }); R.out = []; R.see = null;
    }
    function rnShow(R, dt) {
        const { p, m, snaps: L } = R, now = rnNet.now(), w = m.w; R.V += dt * 1000 / RN_TICK; const d = rnGoal(R, now) - R.V; R.V += Math.abs(d) > 9 ? d : d * Math.min(1, 2 * dt); m.t += dt;
        if (!R.shown) { R.shown = true; rnPlay(R, L[0]); } while (L.length > 1 && L[1].k <= R.V) { L.shift(); rnPlay(R, L[0]); }
        const A = L[0], B = L[1] || A, u = B.k > A.k ? Math.max(0, Math.min(1, (R.V - A.k) / (B.k - A.k))) : 0; R.seen = A.k + u * (B.k - A.k);
        // Those still under way, each as rmFoe would have it; rmShow then finds him between two equal places.
        m.foes = []; A.f.forEach((a, id) => {
            const b = R.foes.get(id), z = B.f.get(id) || a; if (!b) return; b.low = !!(z[14] & 64); const o = rnMix(a, z, u, way => (b.plan && b.plan.way === way ? b.plan : (b.plan = { way, O: rnPlan(w, b, way) })).O), F = z[14], bar = z[17], c = o.climb; Object.assign(b, o, { climb: F & 8 ? null : c, hung: F & 8 ? c : null, on: F & 16 ? 1 : undefined, sink: !!(F & 32), gone: F & 1 ? b.gone + dt : 0, u: o.fall ? o.fall.u : 0, c: c ? c.t : 0, hp: b.brute ? bar : F & 1 ? 0 : 100, head: bar, was: b }); m.foes.push(b);
        });
        if (R.foes.size > R.got.f.size + 24) R.foes.forEach((b, id) => { if (!A.f.has(id) && !R.got.f.has(id)) R.foes.delete(id); });
        m.players.forEach((q, i) => { if (!A.p[i]) return; rnFate(q, (q === p && R.teams ? R.got : A).p[i]); if (q !== p) { rnMate(R, q, i, dt); q.air = rnAir(R, q, A, B, u, dt); } });
        m.loot.forEach(l => { l.t = Math.max(0, (R.seen - l.k) / 30); if (l.done !== undefined) l.done += dt; });
        m.hats = m.hats.filter(h => { const on = rmRoll(m, h, dt); h.was = [h.x, h.y, h.z]; return on; }); m.booms = m.booms.filter(b => (b.t += dt) < 3); m.burns.forEach(b => { b.t += dt; }); m.things.forEach(t => { if (t.fuse > 0) t.fuse = Math.max(0.01, t.fuse - dt); }); if (m.calm > 0) m.calm = Math.max(0.01, m.calm - dt); rmShow(m);
    }
    // One of the server's pictures is reached: the wave, the barrels, what lies about, and what has happened since the last one.
    function rnPlay(R, S) {
        const { p, m } = R; if (S.full) { m.burns = []; m.hats = []; } if (S.m && R.teams) { const [red, blue, to, left, sudden, calm] = S.m; Object.assign(m, { score: { red, blue }, to, left, sudden: !!sudden, calm: calm / 10 }); } else if (S.m) { const [wave, due, calm, lift, all] = S.m; Object.assign(m, { wave, due, calm: calm / 10, lift: !!lift, all }); } S.q.forEach(([i, hp, fuse, gone]) => { const t = m.things[i]; if (t) Object.assign(t, { hp, fuse: fuse / 10, gone: !!gone }); });
        if (S.l !== m.rows) { const had = new Map(m.loot.map(l => [l.id, l])); m.rows = S.l; m.loot = S.l.map(q => rlFrom(q, had.get(q[0]))); }
        for (const e of S.e) {
            if (e.k === 'hat') { const v = e.v; m.hats.push({ w: m.w, x: v[0], y: v[1], z: v[2], was: v.slice(0, 3), v: v.slice(3, 6), spin: v.slice(6, 9), m: v.slice(9, 18), t: v[18], still: !!v[19], size: v[20], look: {} }); if (m.hats.length > 4) m.hats.shift(); continue; }
            if (e.k === 'burn') { m.burns.push({ p: e.p, s: e.s, t: 9, turn: Math.random() * 0.99 }); continue; }
            if (e.k === 'boom') { m.booms.push({ p: e.p, kind: e.kind, t: 0, seed: Math.random() }); m.burns.push({ p: e.p, s: RX_BLAST[e.kind].r * 0.42, t: 0, turn: Math.random() * 0.99 }); if (m.burns.length > 14) m.burns.shift(); if (e.by === p.seat && e.kind === 'nade') R.air.shift(); }
            if (e.b !== undefined && !(e.b = R.foes.get(e.b))) continue; if (e.k === 'end') { R.done = true; p.over = true; p.phase = 'done'; if (R.teams) { m.win = e.side || null; p.won = m.win === p.side; } } p.ev.push(e);
        }
        S.e = [];
    }
    // How a player is doing.
    function rnFate(q, v) { q.state = RN_STATES[v[RN_POSE]]; q.by = v[RN_POSE + 1] - 1; q.away = !!(v[12] & 32); q.won = !!(v[12] & 64); RN_FATE.forEach(([k, u], i) => { q[k] = v[RN_POSE + 2 + i] / u; }); RN_TALLY.forEach((k, i) => { q.tally[k] = v[RN_POSE + 2 + RN_FATE.length + i]; }); if (q.side) { q.pick = RN_GUNS[v[RN_MEN - 1] & 31]; q.hip = v[RN_MEN - 1] & 32 ? 'eagle' : 'pistol'; } }
    // A mate's place and pose. His steps reach the server in fits and starts, so he is shown by his own count of them (at), no further on than the latest of the last ones allows, never back, and after a stall no faster than three times his pace.
    function rnMate(R, q, i, dt) {
        const l = R.lead[i], L = l.v; l.c += Math.max(-9 * dt, Math.min(9 * dt, Math.min(Math.max(...l.l), Math.min(...l.l) + 2.5) - l.c)); const n = l.at = Math.min(L[L.length - 1][5], Math.max(l.at, Math.min(l.at + 180 * dt, 2 * R.V + l.c))); Object.assign(q, rnPlace(rnFind(L, n)), { t: q.t + dt });
    }
    // The grenades he has in the air.
    function rnAir(R, q, A, B, u, dt) {
        const had = q.air || []; return A.g.filter(g => g[1] === q.seat).map(g => { const to = B.g.find(h => h[0] === g[0]) || g, o = had.find(h => h.id === g[0]) || { id: g[0], m: [1, 0, 0, 0, 1, 0, 0, 0, 1], spin: [11, 1, -1] }, was = o.p; o.p = [2, 3, 4].map(i => (g[i] + (to[i] - g[i]) * u) / 100); const v = was ? Math.hypot(...pcSub(o.p, was)) / Math.max(0.004, dt) : 9; if (v > 0.3) o.m = rbMul(rbTurn(...o.spin.map(s => s * dt * Math.min(1, v / 6))), o.m); return o; });
    }
    // You, as you are right now: after your last step, and on by what has passed since; of a correction what is left, less with every picture.
    const RN_KEEP = new Set(['yaw', 'pitch', 'rec', 'ev', 'rnd', 'C', 'match', 'air', 'name', 'seat', 'tally', 'by', 'away', 'won', 'phase', 'over', 'side', 'pick', ...RN_FATE.map(q => q[0])]);
    function rnSee(R, inp, dt) {
        const { p, sim: s } = R, ev = p.ev, copy = o => (o ? Object.assign({}, o) : null); for (const k in s) if (!RN_KEEP.has(k)) p[k] = s[k]; p.nades = copy(s.nades); p.mags = copy(s.mags); p.bag = copy(s.bag); p.kits = copy(s.kits); RN_BUSY.forEach(k => { p[k] = copy(s[k]); });
        if (R.acc > 1e-4 && !p.over) { p.ev = []; p.air = []; R.quiet = true; try { rgStep(p, R.acc, { f: inp.f, s: inp.s, run: inp.run, duck: inp.duck, ads: inp.ads, fire: inp.fire && p.gun.nade, help: inp.help }); } finally { R.quiet = false; p.ev = ev; } }
        else if (R.acc < 0) { const u = 1 + R.acc / RN_STEP; ['x', 'y', 'z'].forEach((k, i) => { p[k] = R.was[i] + (s[k] - R.was[i]) * u; }); }
        const k = Math.exp(-11 * dt); R.err = R.err.map(v => (Math.abs(v) < 5e-4 ? 0 : v * k)); p.x += R.err[0]; p.y += R.err[1]; p.z += R.err[2]; p.t = s.t + R.acc; p.air = R.air;
    }
