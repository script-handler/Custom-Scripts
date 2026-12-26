// The shooting range online: squads for Last Shift (2–4 against the dead) and teams (red against blue, 1–4 a
// side), at tables joined from an open list, on the same server as Pool and Ludo.
//
// The match is played here, by the range's own rules (aim-dev/rules.js): a tab sends only what its
// player does. Thirty times a second each gets what is new. A tab moves its own player at once, by the
// same rules, and is told where he really is; for a shot, everyone is put back to where the shooter saw
// them. What both sides do alike (a step, the lists below) is the first part of aim-dev/range-net.js.
//
//   client → server   { t: 'range', a, ... }
//     sync                          the open tables, and your own table if you have one
//     host  { size, kind, place, rules }   place: a squad's, 'town' or 'isle'. Open a table: a squad's (2–4 seats), or kind 'teams' (always 8: 0–3 red, 4–7
//                                   blue); rules: rnRules(kind), the same on both sides
//     join  { id, rules }           a free seat; in a running game you come in at the next break, or come back once
//     sit   { side, seat }          teams, before it begins: another seat, 0–3 of that side
//     begin                         host: start, or start again; teams: once each side has somebody
//     leave
//     say   { text }                30 characters, 1 a second
//     in    { n, s, at, see }       steps of 1/60 s as rnPress makes them, n the first one's number; at: the
//                                   match's clock, ms, in the picture the player shot at; see (teams): [seat, step × 100]
//                                   of each enemy as he stood there
//   server → client   { t: 'range', a, ... }
//     tables { list, you }          list: { id, kind, host, size, names, live, wave }, those with a free seat; teams: red, blue, score
//     table  { id, kind, game, live, size, host, you, seats, rules, seed, n, last }     n: your last step known here
//     say { s, text }   closed { reason }   note { msg }
//     s { k, me, p, f, w, x, g, q, l, m, kit, e, full }  a tick: k its number; the lists are what rnDiff finds new
//         me: [your last step in it, …] you, as after that step; p: the players; f: the dead; w, x: those new and
//         those gone; g: grenades in the air; q: barrels and cars; l: supplies that lie about (rlRow), all of them; m: [wave, still to come, break, lift, all],
//         of teams [red, blue, kills to win, s left, next kill wins, s till it begins];
//         kit: your guns and cards; e: what has happened; full: all of it, not only what is new
const crypto = require('crypto');

const BEAT = 15, AT_ONCE = 5;           // the loop's timer, ms (a plain 33 ms one fires every 46 on Windows); ticks it makes up for in one go
const LOOK = 27;                        // teams: how many of an enemy's steps back a shot may look (0.45 s)
const KEPT = 18, BACK_MS = 550;         // ticks of the past that are kept; how far back a shot may look: enough for 300 ms there and back
const STALL_MS = 400, IDLE_MS = 5000;   // no step this long: he comes to rest by himself; he cannot be hurt
const QUEUE = 64 * 1024;                // a socket that holds more gets no picture, only what has happened, later
const PACE = 63 / 1000, SPARE = 90;     // steps a ms a player may make, and how many he can save up
const STEPS = 8, EVENTS = 80;           // most in one message, most that wait for a slow tab
const START_S = 3;                      // before the first wave

module.exports = function createRange({ o, clients, send, lobby, say, shortId, sayText }) {
    const tables = new Map();           // id → { id, game, live, size, host, seats: [{ id, name, state, p, … }], timers, m, … }
    const now = o.rangeNow || (() => performance.now());
    let X = null, timer = null;
    const rules = () => X || (X = require('../aim-dev/rules')());

    const tell = (c, a, m) => send(c, Object.assign({ t: 'range', a }, m));
    const humans = T => T.seats.filter(s => s.id);
    const cast = (T, a, m) => humans(T).forEach(s => tell(clients.get(s.id), a, m));
    const seatOf = (T, id) => T.seats.findIndex(s => s.id === id);
    const free = T => T.seats.length < T.size || T.seats.some(s => !s.id);
    // Of teams all eight seats are there from the start; a free one has no name.
    const teams = T => T.kind === 'teams', blank = i => ({ id: null, name: '', state: 'free', side: i < 4 ? 'red' : 'blue', n: 0 }), on = (T, side) => T.seats.filter(s => s.id && s.side === side);
    const nameOf = (T, id) => (T.seats.find(s => s.id === id) || {}).name || '';
    const view = (T, id) => {
        const you = seatOf(T, id);
        return { id: T.id, kind: T.kind, place: T.place, game: T.game, live: T.live, size: T.size, host: seatOf(T, T.host), you, seats: T.seats.map(s => ({ name: s.name, state: s.state, side: s.side })), rules: rules().rnRules(T.kind),
            seed: T.seed, n: T.live ? T.seats[you].n : undefined, last: T.last };
    };
    // again: this tab starts from what is here, not from its own steps.
    const show = (T, again) => humans(T).forEach(s => { const v = view(T, s.id); if (T.live && s !== again && again !== true) delete v.n; tell(clients.get(s.id), 'table', v); });
    const list = () => [...tables.values()].filter(free).map(T => Object.assign({ id: T.id, kind: T.kind, place: T.place, host: nameOf(T, T.host), size: T.size, names: humans(T).map(s => s.name), live: T.live, wave: T.live && T.m.wave || 0 }, teams(T) ? { red: on(T, 'red').map(s => s.name), blue: on(T, 'blue').map(s => s.name), score: T.live ? T.m.score : undefined } : null));
    const announce = () => { const l = list(); clients.forEach(c => tell(c, 'tables', { list: l, you: c.range || null })); };

    function close(T, reason) {
        if (!tables.delete(T.id)) return;
        T.live = false;
        T.timers.forEach(x => clearTimeout(x));
        humans(T).forEach(s => {
            const c = clients.get(s.id);
            if (!c) return;
            c.range = null;
            if (c.ws) tell(c, 'closed', { reason }); else if (!c.room && !c.ludo) clients.delete(s.id);
        });
        say('range', T.id, 'closed:', reason);
        rest();
    }
    // Whatever goes wrong in a match ends that match, and nothing else.
    function safe(T, f) {
        try { return f(); } catch (e) {
            say('range', T.id, 'ERROR', e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e);
            try { close(T, 'error'); announce(); lobby(); } catch (e2) { tables.delete(T.id); say('range', T.id, 'ERROR on closing', e2.message); }
        }
    }

    // ── A match ──
    const rand = () => (o.rangeSeed ? (o.rangeSeed = (o.rangeSeed * 48271) % 2147483647) : crypto.randomInt(1, 2 ** 31));
    function begin(T) {
        let first = rules().rgNew('more', T.kind, undefined, T.place);
        const rnd = X.ppRandom(rand());
        Object.assign(T, { live: true, game: T.game + 1, last: null, seed: rand(), k: 0, due: now(), past: [], back: -1, wave: 0, told: 0, got: { f: new Map(), p: [], q: [], m: '', l: '[]' }, hats: new WeakSet(), nades: 0,
            m: teams(T) ? X.rvNew(first.w, rnd) : Object.assign(X.rmNew(first.w, rnd, { officer: X.RG_MORE.squad.officer }), { calm: START_S }) });
        T.card = teams(T) ? sides(T) : card(T);
        T.seats.forEach((s, i) => { if (s.id) { enter(T, i, first); first = null; } });
        say('range', T.id, T.kind, 'game', T.game, humans(T).map(s => s.name).join(', '));
        show(T, true); announce(); lobby();
        if (!timer && !o.rangeByHand) timer = setInterval(pump, BEAT);
    }
    function enter(T, i, run) {
        const s = T.seats[i], m = T.m, t = now(), p = run || X.rgNew('more', T.kind, undefined, T.place);
        Object.assign(p, { w: m.w, C: T.card, phase: 'run', name: s.name, hip: s.hip === 'eagle' ? 'eagle' : 'pistol' });
        if (teams(T)) X.rvJoin(m, p, i, s.side);
        else {
            [p.x, p.y] = X.rmSpot(m.w, i);
            m.players = m.players.filter(q => q.seat !== i);
            X.rmJoin(m, p, i);
            m.players.sort((a, b) => a.seat - b.seat);
        }
        m.loot.forEach(l => { l.who &= ~(1 << i); if (l.own) delete l.own[i]; });       // a new face at this seat: his share is still there
        Object.assign(s, { p, trace: [], n: 0, seen: t, paid: t, spare: SPARE, full: true, me: null, kit: '', out: [] });
    }
    // The rules' card for the squad, but a shot and the knife meet everyone where the shooter saw them.
    function card(T) {
        const C = X.RG_MORE.squad;
        return Object.assign({}, C, {
            shot(r, d1, d2, wall, more) { back(T, r.at); return C.shot(r, d1, d2, wall, more); },
            blow(r) {
                back(T, r.at);
                const F = T.m.foes, at = F.map(b => [b.x, b.y]);
                F.forEach(b => { if (b.look.x !== undefined) { b.x = b.look.x; b.y = b.look.y; } });
                try { return C.blow(r); } finally { F.forEach((b, i) => { [b.x, b.y] = at[i]; }); }
            },
        });
    }
    // The same for the teams: the others stand where the shooter saw them, which he tells by their own steps.
    function sides(T) {
        const C = X.RG_MORE.teams;
        return Object.assign({}, C, {
            shot(r, d1, d2, wall, more) { face(T, r); return C.shot(r, d1, d2, wall, more); },
            blow(r) { face(T, r); return C.blow(r); },
        });
    }
    function face(T, r) {
        if (T.back >= 0) return;
        T.back = T.k;
        T.seats.forEach((s, i) => {
            const L = s.trace;
            if (!s.p || s.p === r || !L.length) return;
            const end = L[L.length - 1][5], n = r.see && r.see[i], f = X.rnFind(L, Math.max(end - LOOK, Math.min(end, n === undefined ? end : n)));
            s.p.seen = X.RN_STATES[f[1][X.RN_POSE]] === 'up' ? X.rnPlace(f) : null;
        });
    }
    // at: ticks. From the same lists the tabs were sent, mixed as they mix them.
    function back(T, at) {
        if (T.back === at || !T.past.length) return;
        const L = T.past, m = T.m;
        let i = L.length - 1;
        while (i > 0 && L[i].k > at) i--;
        const A = L[i], B = L[i + 1] || A, u = B.k > A.k ? Math.max(0, Math.min(1, (at - A.k) / (B.k - A.k))) : 0;
        for (const b of m.foes) {
            const a = A.f.get(b.id);
            if (!a) { b.look.x = undefined; continue; }
            Object.assign(b.look, { S: b.S, skin: b.skin, dye: b.dye, legs: b.legs }, X.rnMix(a, B.f.get(b.id) || a, u, way => T.ways.get(way)));
        }
        T.back = at; m.pic++;
    }

    // ── The loop: real time, made up for if the timer was late ──
    function pump() { const t = now(); tables.forEach(T => { if (T.live) safe(T, () => run(T, t)); }); }
    function rest() { if (timer && ![...tables.values()].some(T => T.live)) { clearInterval(timer); timer = null; } }
    function run(T, t) {
        // Nobody there to play: the street waits for them.
        const here = T.seats.some(s => s.id && s.state === 'here' && t - s.seen < IDLE_MS);
        if (!here) { T.due = t; return; }
        for (let i = 0; i < AT_ONCE && T.due <= t; i++) { T.due += X.RN_TICK; tick(T, t); if (T.m.over) return end(T); }
        if (T.due < t) T.due = t;
    }
    function tick(T, t) {
        const m = T.m, t0 = performance.now();
        T.k++;
        for (const s of T.seats) if (s.p) alone(T, s, t - s.seen);
        if (teams(T)) X.rvStep(m, X.RM_TICK); else X.rmStep(m, X.RM_TICK);
        if (!m.over) X.rxWorld(m, X.RM_TICK);
        X.rmShow(m); T.back = -1;
        heard(T, -1);
        picture(T);
        // The open list says which wave a squad is on, and how the teams stand: every 5 s at most.
        const news = teams(T) ? m.score.red + m.score.blue : m.wave || 0;
        if (news !== T.wave && (!teams(T) || T.k - T.told > 150)) { T.wave = news; T.told = T.k; if (free(T)) announce(); }
        const ms = performance.now() - t0, c = cost;
        c.ticks++; c.sum += ms; c.most = Math.max(c.most, ms); c.last[c.ticks % 1000] = ms;
    }
    // His steps have stopped coming: he lands, ends what he was doing, stands; what he threw flies on. None of it counts as a step of his.
    function alone(T, s, ms) {
        const p = s.p;
        p.away = ms > IDLE_MS;
        if (p.over || p.state === 'gone') { p.air.length = 0; return; }
        if (ms < STALL_MS) return;
        p.helps = false;
        if (!(p.z > 0 || Math.hypot(p.vx, p.vy) > 0.01 || p.reload || p.air.length || (p.act && p.act.k !== 'down'))) return;
        const held = p.gun.nade && p.toss && !p.toss.kept ? 128 | (p.toss.low ? 64 : 0) : 0;       // a grenade in his hand stays there
        for (let i = 0; i < 2; i++) X.rnStep(p, [held, Math.round(p.yaw * 1e4), Math.round(p.pitch * 1e4), 0], T.seed, s.n);
    }
    const cost = { ticks: 0, sum: 0, most: 0, last: [], steps: 0, stepSum: 0, stepMost: 0, bytes: 0 };

    // A player's steps, as they come. Whatever is not exactly what a tab sends is left out.
    const whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
    const step = q => Array.isArray(q) && q.length === 4 && whole(q[0], 0, 65535) && whole(q[1], -31416, 31416) && whole(q[2], -13000, 13000) && whole(q[3], 0, 6);
    function steps(T, i, m) {
        const s = T.seats[i], p = s.p, t = now();
        if (!Array.isArray(m.s) || !m.s.length || m.s.length > STEPS || m.n !== s.n + 1 || !m.s.every(step)) return;
        s.spare = Math.min(SPARE, s.spare + (t - s.paid) * PACE); s.paid = s.seen = t; p.away = false;
        const top = T.k, at = Number.isFinite(m.at) ? m.at / X.RN_TICK : top;
        p.see = {};
        if (teams(T) && Array.isArray(m.see) && m.see.length <= 8) for (const q of m.see) if (Array.isArray(q) && whole(q[0], 0, 7) && Number.isFinite(q[1])) p.see[q[0]] = q[1] / 100;
        p.at = Math.max(top - BACK_MS / X.RN_TICK, Math.min(top, at));
        const t0 = performance.now();
        for (const q of m.s) {
            s.n++;
            // Faster than time: the step is counted, not made; his tab hears where he stands.
            if (s.spare < 1 || p.over) continue;
            s.spare--; X.rnStep(p, q, T.seed, s.n);
        }
        if (T.back >= 0) { if (teams(T)) T.m.players.forEach(q => { q.seen = undefined; }); else X.rmShow(T.m); T.back = -1; }
        heard(T, i);
        const ms = performance.now() - t0;
        cost.steps += m.s.length; cost.stepSum += ms; cost.stepMost = Math.max(cost.stepMost, ms / m.s.length);
    }

    // Something with his inventory: what it may be is asked here, what comes of it in the rules. His own tab hears of a changed gun by his state.
    const OPS = { open: [], shut: [], all: [], use: [], card: [[0, 3]], take: [[0, 1e9], 'k', 'a', [0, 999], [0, 9]], drop: ['k', 'a', [0, 999]] };
    function inventory(T, i, op) {
        if (!Array.isArray(op) || !Object.prototype.hasOwnProperty.call(OPS, op[0]) || op.length - 1 > OPS[op[0]].length) return;
        if (!op.slice(1).every((v, j) => { const w = OPS[op[0]][j]; return w === 'k' ? ['gun', 'ammo', 'nade', 'kit'].includes(v) : w === 'a' ? v === '' || Object.prototype.hasOwnProperty.call(X.RG_GUNS, v) : v === null || whole(v, w[0], w[1]); })) return;
        const s = T.seats[i], p = s.p, k = op[0] === 'take' ? 2 : 1; if ((op[k] === 'gun' || op[k] === 'ammo') && !op[k + 1]) return;
        if (!p || p.over || p.state === 'gone') return;
        s.seen = now(); X.rlDo(T.m, p, op.map(v => (v === null ? undefined : v))); p.ev = p.ev.filter(e => e.k !== 'arm');
    }

    // ── What everyone is told ──
    const short = v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
    function word(e) {
        const w = {};
        for (const k in e) {
            const v = e[k];
            if (v === undefined || v === false || k === 't') continue;
            w[k] = k === 'b' ? v.id : Array.isArray(v) ? v.map(short) : short(v);
        }
        return JSON.stringify(w);
    }
    // Too many wait: the oldest goes that is only something to see or hear.
    const put = (s, text) => { if (s.out.length >= EVENTS) s.out.splice(Math.max(0, s.out.findIndex(t => !/"k":"(end|hat|card|deal|wave|clear|cache|plane|got)"/.test(t))), 1); s.out.push(text); };
    // What was said since the last time, by whose steps (-1: by the match). His own tab knows what his steps say; his mates see and hear some of it.
    function heard(T, by) {
        const m = T.m, texts = new Map();
        for (const p of m.players) {
            if (!p.ev.length) continue;
            const s = T.seats[p.seat], own = p.seat === by, seen = {};
            for (const e of p.ev) {
                const k = e.k;
                if (k === 'tink' || k === 'go' || k === 'count') continue;
                if (own && X.RN_FELT.includes(k)) {
                    if (!X.RN_SEEN.includes(k) || (k === 'pellet' && (seen.pellet = (seen.pellet || 0) + 1) > 7)) continue;
                    const text = '{"k":"mate","seat":' + by + ',"e":' + word(e) + '}';
                    T.seats.forEach((q, j) => { if (j !== by && q.p) put(q, text); });
                    continue;
                }
                // His hits he has seen; the helmet flying off he has not. Of a mate's blast of pellets a few are enough.
                if (k === 'foe' && e.what !== 'off' && (e.by === p.seat || (seen.foe = (seen.foe || 0) + 1) > 7)) continue;
                // Whom your bullet met you have seen; of a blast of pellets a few are enough.
                if (k === 'hit' && e.p && (e.by === p.seat || (seen.hit = (seen.hit || 0) + 1) > 5)) continue;
                if (k === 'boom' && by >= 0) e.by = by;
                const id = k === 'foe' || k === 'down' ? k + e.by + e.b.id + e.p : '';
                let text = id && texts.get(id);
                if (!text) { text = word(e); if (id) texts.set(id, text); }
                put(s, text);
            }
            p.ev.length = 0;
        }
        for (const h of m.hats) if (!T.hats.has(h)) { T.hats.add(h); const text = hat(h); T.seats.forEach(s => { if (s.p) put(s, text); }); }
    }
    const fine = v => Math.round(v * 1000) / 1000;
    const hat = h => JSON.stringify({ k: 'hat', v: [h.x, h.y, h.z, ...h.v, ...h.spin, ...h.m, h.t, h.still ? 1 : 0, h.size].map(fine) });
    const born = b => [b.id, b.kind, slim(b.S), b.skin, b.dye, fine(b.legs)];
    const slim = S => { const o = {}; for (const k in S) o[k] = typeof S[k] === 'number' ? X.rnFine(S[k]) : Array.isArray(S[k]) ? S[k].map(X.rnFine) : S[k]; return o; };
    const body = o => { const t = JSON.stringify(o); return t.length > 2 ? ',' + t.slice(1, -1) : ''; };
    const some = l => (l.length ? l : undefined);

    function picture(T) {
        const m = T.m, old = T.got, f = new Map(), k = T.k;
        for (const b of m.foes) { const v = X.rnFoe(b), was = old.f.get(b.id), c = b.climb || b.hung; f.set(b.id, was && v.every((q, i) => q === was[i]) ? was : v); if (c) T.ways.set(c.wire, c.O); }
        const p = [], q = m.things.map((t, i) => { const v = [i, Math.max(0, Math.round(t.hp)), t.fuse > 0 ? Math.ceil(t.fuse * 10) : 0, t.gone ? 1 : 0], was = old.q[i]; return was && v.every((x, j) => x === was[j]) ? was : v; });
        T.seats.forEach((s, i) => { if (!s.p) return; const v = p[i] = X.rnMan(s.p, s.n), L = s.trace; if (L.length && v[5] <= L[L.length - 1][5]) L[L.length - 1] = v; else { L.push(v); if (L.length > 30) L.shift(); } });
        const g = m.players.flatMap(r => r.air.map(n => [n.id || (n.id = ++T.nades), r.seat, ...n.p.map(v => Math.round(v * 100))])), calm = Math.ceil(Math.max(0, m.calm) * 10), mm = teams(T) ? [m.score.red, m.score.blue, m.to, Math.ceil(m.left), m.sudden ? 1 : 0, calm] : [m.wave, m.due, calm, m.lift ? 1 : 0, m.all];
        const loot = m.loot.map(l => X.rlRow(l, k)), now_ = T.got = { f, p, q, m: mm.join(), l: JSON.stringify(loot) };
        T.past.push({ k, f }); if (T.past.length > KEPT) T.past.shift();
        const news = (was, all) => body({
            w: some(m.foes.filter(b => all || !was.f.has(b.id)).map(born)), x: all ? undefined : some([...was.f.keys()].filter(id => !f.has(id))),
            f: some([...f].map(([id, v]) => X.rnDiff(id, all ? null : was.f.get(id), v, X.RN_FOE)).filter(Boolean)),
            p: some(p.map((v, i) => X.rnDiff(i, all ? null : was.p[i], v, X.RN_MAN)).filter(Boolean)),
            q: some(q.filter((v, i) => all || v !== was.q[i])), l: all || now_.l !== was.l ? loot : undefined, g: some(g), m: all || now_.m !== was.m ? mm : undefined, full: all ? 1 : undefined,
        });
        let less = null, full = null;
        T.seats.forEach((s, i) => {
            const c = s.id && clients.get(s.id), P = s.p;
            if (!P) return;
            if (!c || !c.ws) { s.out.length = 0; s.full = true; return; }
            // A tab that cannot keep up: nothing is queued up for it, and then it gets all at once.
            if (c.ws.socket.writableLength > QUEUE) { s.full = true; return; }
            const v = X.rnMe(P), kit = P.draws + '|' + (P.hand || '') + '|' + JSON.stringify(P.cards) + P.arms, own = {};
            own.me = X.rnDiff(s.n, s.full ? null : s.me, v, 0) || [s.n];
            // While he looks into his bag: what lies within his reach.
            const near = P.open ? X.rlNear(m, P) : 0, lies = JSON.stringify(near); if (s.full || lies !== s.lies) own.near = near; s.lies = lies;
            if (s.full || kit !== s.kit) own.kit = { arms: P.arms, guns: P.guns, fleet: P.fleet, blade: P.blade, cards: P.cards, draws: P.draws, hand: P.hand };
            if (s.full) { s.out = s.out.filter(t => !t.startsWith('{"k":"hat"')); m.hats.forEach(h => s.out.push(hat(h))); m.burns.forEach(b => s.out.push(JSON.stringify({ k: 'burn', p: b.p.map(short), s: fine(b.s) }))); }
            const text = '{"t":"range","a":"s","k":' + k + body(own) + (s.full ? full || (full = news(null, true)) : less || (less = news(old, false))) + (s.out.length ? ',"e":[' + s.out.join() + ']' : '') + '}';
            s.me = v; s.kit = kit; s.full = false; s.out.length = 0;
            cost.bytes += text.length;
            c.ws.send(text);
        });
    }

    // The shift is over for everybody: the table waits for its host again.
    function end(T) {
        const m = T.m;
        T.last = { wave: m.wave, win: m.win, score: m.score, seats: T.seats.filter(s => s.p).map(s => Object.assign({ name: s.name, side: s.side, won: s.p.won }, teams(T) ? null : { score: s.p.score }, s.p.tally)) };
        T.live = false;
        T.seats.slice().forEach(s => { if (!s.id || s.state === 'away') { clearTimeout(T.timers.get(s.id)); T.timers.delete(s.id); const c = clients.get(s.id); if (c) { c.range = null; if (!c.room && !c.ludo) clients.delete(s.id); } const i = T.seats.indexOf(s); if (teams(T)) T.seats[i] = blank(i); else T.seats.splice(i, 1); } else ['p', 'out', 'me', 'kit', 'lies', 'trace'].forEach(k => { delete s[k]; }); });
        Object.assign(T, { m: null, past: null, got: null, card: null });
        say('range', T.id, 'over:', teams(T) ? (m.win || 'nobody') + ' won, ' + m.score.red + ' to ' + m.score.blue : 'wave ' + T.last.wave, T.last.seats.map(s => s.name + ' ' + (teams(T) ? s.kills : s.score)).join(', '));
        if (!humans(T).length) close(T, 'empty');
        else { if (seatOf(T, T.host) < 0) T.host = humans(T)[0].id; show(T); }
        rest(); announce(); lobby();
    }

    // Out of the table for good. In a game the seat is free for somebody else.
    function vacate(T, id) {
        const i = seatOf(T, id), c = clients.get(id);
        if (i < 0) return;
        clearTimeout(T.timers.get(id)); T.timers.delete(id);
        if (c) { c.range = null; if (!c.ws && !c.room && !c.ludo) clients.delete(id); }
        const s = T.seats[i];
        if (T.live) { const won = s.p.won; s.id = null; s.state = 'left'; if (s.p.state !== 'gone') { s.p.state = 'gone'; X.rmSay(T.m, 'left', { seat: i, won }); } } else if (teams(T)) T.seats[i] = blank(i); else T.seats.splice(i, 1);
        const left = humans(T);
        if (!left.length) close(T, 'empty');
        else { if (T.host === id) T.host = left[0].id; show(T); }
        announce(); lobby();
    }

    function onMessage(c, m) {
        const T = tables.get(c.range), i = T ? seatOf(T, c.id) : -1;
        if (m.a === 'in') { if (i >= 0 && T.live) safe(T, () => steps(T, i, m)); return; }
        if (m.a === 'bag') { if (i >= 0 && T.live) safe(T, () => inventory(T, i, m.op)); return; }
        const note = msg => tell(c, 'note', { msg });
        switch (m.a) {
        case 'sync': return onHello(c);
        case 'host': case 'join': {
            if (c.range || c.ludo || c.room) return note('Finish your match first');
            try { rules(); } catch (e) { say('range: no rules,', e.message); return note('This server cannot play it. Tell whoever runs it'); }
            const to = m.a === 'join' ? tables.get(m.id) : null, kind = to ? to.kind : m.kind === 'teams' ? 'teams' : 'squad';
            if (kind === 'teams' && !X.rnRules(kind)) return note('This server has no teams yet. Have it updated');
            if (m.rules !== X.rnRules(kind)) return note('Your version and the server’s are not the same. Update yours, or have the server updated');
            if (m.a === 'host') {
                const id = shortId();
                const T = { id, kind, place: kind === 'teams' ? undefined : rules().RH_PLACES.includes(m.place) ? m.place : rules().RH_PLACES[0], game: 0, live: false, size: [2, 3, 4].includes(m.size) ? m.size : 4, host: c.id, seats: [{ id: c.id, name: c.name, state: 'here', hip: m.hip, n: 0 }], timers: new Map(), last: null, ways: new WeakMap() };
                if (kind === 'teams') { T.size = 8; T.seats = Array.from({ length: 8 }, (_, i) => blank(i)); Object.assign(T.seats[0], { id: c.id, name: c.name, state: 'here', hip: m.hip }); }
                tables.set(id, T);
                c.range = id; show(tables.get(id));
            } else {
                if (!to || !free(to)) return note('That squad has just filled up');
                safe(to, () => {
                    // On the side that has fewer.
                    const few = on(to, 'red').length <= on(to, 'blue').length ? 'red' : 'blue';
                    let at = teams(to) ? to.seats.findIndex(s => !s.id && s.side === few) : to.seats.findIndex(s => !s.id);
                    if (at < 0) at = to.seats.push({}) - 1;
                    const s = to.seats[at] = { id: c.id, name: c.name, state: 'here', hip: m.hip, side: to.seats[at].side, n: 0 };
                    c.range = to.id;
                    // While it runs: he watches until the wave is over, unless this is a break.
                    if (to.live) { enter(to, at); if (!teams(to) && !(to.m.calm > 0)) s.p.state = 'out'; }
                    show(to, s);
                });
            }
            announce(); lobby();
            return;
        }
        case 'sit': {
            const at = whole(m.seat, 0, 3) && (m.side === 'red' || m.side === 'blue') ? m.seat + (m.side === 'blue' ? 4 : 0) : -1;
            if (!T || !teams(T) || T.live || at < 0 || at === i) return;
            if (T.seats[at].id) return note('That seat is taken');
            T.seats[at] = Object.assign(T.seats[i], { side: m.side }); T.seats[i] = blank(i);
            show(T); announce();
            return;
        }
        case 'begin':
            if (!T || T.live || T.host !== c.id) return;
            if (teams(T) && !(on(T, 'red').length && on(T, 'blue').length)) return note('Each side needs somebody');
            safe(T, () => begin(T));
            return;
        case 'leave': if (T) safe(T, () => vacate(T, c.id)); return;
        case 'say': {
            const text = sayText(m.text);
            if (!T || !text || Date.now() - (c.sayAt || 0) < 1000) return;
            c.sayAt = Date.now();
            cast(T, 'say', { s: i, text });
            return;
        }
        }
    }

    // Connected (again): the open tables, and the seat kept for a tab that dropped.
    function onHello(c) {
        const T = tables.get(c.range), i = T ? seatOf(T, c.id) : -1;
        if (i >= 0) {
            clearTimeout(T.timers.get(c.id)); T.timers.delete(c.id);
            const s = T.seats[i]; s.state = 'here';
            if (T.live) { s.full = true; s.seen = now(); }
            show(T, s);
        } else c.range = null;
        tell(c, 'tables', { list: list(), you: c.range || null });
    }
    // Dropped. True while the seat is held, so the server keeps the client.
    function onClose(c) {
        const T = tables.get(c.range);
        if (!T) return false;
        if (!T.live) { vacate(T, c.id); return false; }
        T.seats[seatOf(T, c.id)].state = 'away';
        show(T);
        T.timers.set(c.id, setTimeout(() => safe(T, () => vacate(T, c.id)), o.holdMs));
        return true;
    }

    // For the console, when the server starts.
    const ready = () => { try { const n = rules().rnRules('teams'); return 'ready (rules ' + X.RG_RULES + ')' + (n ? ', teams ready (rules ' + n + ')' : ', no teams without aim-dev/range-yard.js'); } catch (e) { return 'NOT available: ' + e.message; } };
    // Is he in a running game?
    const playing = c => { const T = c && c.range && tables.get(c.range); return !!T && T.live; };

    return { onMessage, onHello, onClose, playing, ready, tables, pump, cost, closeAll: () => tables.forEach(T => close(T, 'shutdown')) };
};
