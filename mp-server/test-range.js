// Squads, headless: whole tabs (pool-net.js, the range's rules, range-net.js) played by bots through the real
// server over real sockets. Needs Node 22 (WebSocket).
//
//   "/c/Program Files/nodejs/node.exe" mp-server/test-range.js             # every part but the long shifts, about a minute
//   … test-range.js squad 3 50 [seed] [last wave]                          # one shift: 3 bots, 50 ms there and back
//   … test-range.js clean supplies table line rubbish hidden two live      # single parts
//
// Time is made here: the server's match and the tabs run on a clock of this file, every message waits its delay on
// it, and nothing goes on before the sockets have carried what was sent. So a shift of ten minutes takes one or two.
const fs = require('fs'), path = require('path');
// The server's end of every line, to count what has arrived there: the tab says in its address who it is.
const sockets = require('./ws'), accept = sockets.upgrade, ends = new Map();
sockets.upgrade = (req, socket) => { const c = accept(req, socket), f = c && ends.get((/tab=(\d+)/.exec(req.url) || [])[1]); if (f) f(c); return c; };
const { createServer } = require('./server');
const { source } = require('../aim-dev/rules'), fetch = require('./bots-fetch');
if (typeof WebSocket !== 'function') { console.log('SKIP: needs Node 22, found ' + process.versions.node); process.exit(0); }

let passes = 0, fails = 0;
const ok = (cond, what, more) => { if (cond) passes++; else { fails++; console.log('  FAIL', what, more === undefined ? '' : '— ' + more); } return !!cond; };
const real = ms => new Promise(r => setTimeout(r, ms)), turn = () => new Promise(r => setImmediate(r));
const gen = s => () => (s = (s * 48271) % 2147483647) / 2147483647;

// ── A tab ──
const GIVE = ['poolNet', 'poolNetConnect', 'poolNetDisconnect', 'poolNetRaw', 'poolNetChallenge', 'poolNetAnswer', 'poolNetMove', 'rnNet', 'rnInit', 'rnState', 'rnHost', 'rnJoin', 'rnBegin', 'rnLeave', 'rnSay', 'rnAsk', 'rnRun', 'rnFrame', 'rnPress', 'rnMe', 'RG_RULES',
    'rbPose', 'RM_ROW', 'rmPut', 'RB', 'rgEye', 'rmClear', 'rmWays', 'rmLiving', 'rnSit', 'rvBody', 'rnRules', 'rlNeed', 'rlHigh', 'rlHad', 'RL_KINDS', 'RG_GUNS', 'rgRounds'];
const LENT = ['localStorage', 'userPreferences', 'poolMe', 'ryOn', 'setInterval', 'clearInterval'];
const compiled = new Function(...LENT, '"use strict";\n' + fs.readFileSync(path.join(__dirname, '../pool-dev/pool-net.js'), 'utf8') + '\n' + source() + '\nreturn { ' + GIVE.join(', ') + ' };');

// A whole tab in real time: rnInit(), poolNetConnect('ws://…'), then rnState(), rnHost … and rnFrame as the page has them. store: its localStorage; every, never: timers.
function tab(name, store = {}, every = setInterval, never = clearInterval) {
    const lent = [{ getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }, { poolNetAuto: false }, () => name, what => { t.told.push(what); if (t.told.length > 50) t.told.shift(); }, every, never];
    const t = Object.assign(compiled(...lent), { name, store, told: [], ev: {}, frames: 0, play: null });
    return t;
}

// A place with its own time: a server, the tabs, what is on its way between them.
let lines = 0;
async function world(opts = {}) {
    const W = { t: 1000, n: 0, dt: 1000 / 120, every: 2, tabs: [], way: [], rnd: gen(77 + (opts.seed || 1)) };
    W.s = createServer(Object.assign({ log: false, rangeByHand: true, rangeNow: () => W.t, rangeSeed: 1234 + 7919 * (opts.seed || 1), ratePerSec: 1e6 }, opts.server));
    W.port = await W.s.listen(0, '127.0.0.1');
    W.squads = W.s.state.squads;
    // A message of one side reaches the other after half the way there and back, never before an earlier one.
    const send = (L, dir, f) => { L[dir] = Math.max(L[dir], W.t + L.ms / 2 + L.jitter * W.rnd()); W.way.push({ at: L[dir], n: W.n++, L, f }); };
    W.tab = (name, line = {}, store = {}) => {
        const L = { id: ++lines, ms: line.ms || 0, jitter: line.jitter || 0, up: 0, down: 0, sent: 0, got: 0, told: 0, heard: 0, bytesUp: 0, bytesDown: 0, hold: false, ws: null, conn: null };
        const t = Object.assign(tab(name, store, () => 0, () => {}), { line: L });
        t.rnNet.now = () => W.t;
        t.poolNet.transport = (url, h) => {
            L.up = L.down = 0; L.sent = L.got = L.told = L.heard = 0; L.conn = null; ends.set(String(L.id), c => { const was = c.send.bind(c); L.conn = c; c.send = x => { if (c.open) L.told++; was(x); }; c.on('message', () => { L.got++; }); });
            const ws = L.ws = new WebSocket(url + '?tab=' + L.id);
            ws.onopen = h.open; ws.onclose = () => { L.ws = null; h.close(); };
            ws.onmessage = e => { L.heard++; L.bytesDown += e.data.length; send(L, 'down', () => { if (L.ws === ws) h.message(e.data); }); };
            return { send: s => send(L, 'up', () => { if (ws.readyState === 1) { L.sent++; L.bytesUp += s.length; ws.send(s); } }), close: () => ws.close() };
        };
        W.tabs.push(t);
        return t;
    };
    // Until the sockets are empty.
    W.quiet = async () => { for (let i = 0; i < 2000; i++) { await turn(); if (!W.tabs.some(t => t.line.ws && t.line.conn && t.line.conn.open && (t.line.sent !== t.line.got || t.line.told !== t.line.heard))) return; } W.stuck = (W.stuck || 0) + 1; };
    const due = () => { const now = W.way.filter(q => q.at <= W.t && !q.L.hold).sort((a, b) => a.at - b.at || a.n - b.n); if (now.length) W.way = W.way.filter(q => !now.includes(q)); now.forEach(q => q.f()); return now.length; };
    // On by s seconds, or until done(): the tabs draw 60 pictures a second, each in its own time; the server's timer fires every 15 ms or so.
    W.run = async (s, done, each) => {
        const end = W.t + s * 1000; let next = W.t;
        while (W.t < end) {
            if (done && done()) return true;
            W.t += W.dt; W.step = (W.step || 0) + 1;
            if (W.safe) W.s.state.range.forEach(T => { if (T.live) T.m.players.forEach(p => { if (p.state === 'up') p.hp = p.most; }); });    // nobody dies of it
            if (due()) await W.quiet();
            if (W.t >= next) { W.squads.pump(); next = W.t + 15; await W.quiet(); }
            W.tabs.forEach((t, i) => { if ((W.step + i) % W.every === 0 && t.play) t.play(W.dt * W.every / 1000); });
            if (each) each();
        }
        return !!(done && done());
    };
    // In real time, for a connection to be made.
    W.until = async (f, ms = 3000) => { for (const end = Date.now() + ms; Date.now() < end;) { W.t += 4; due(); W.squads.pump(); if (f()) return true; await real(2); } return false; };
    W.join = t => { t.rnInit(); t.poolNetConnect('ws://127.0.0.1:' + W.port); return W.until(() => t.poolNet.state === 'open' && t.rnNet.tables); };
    W.close = async () => { W.tabs.forEach(t => t.poolNetDisconnect()); await W.s.close(); };
    W.table = () => [...W.s.state.range.values()][0];
    return W;
}

// ── A bot ── It sees what its tab shows and presses what a player would. It picks up whoever is down, takes cards and fetches ammunition.
// o: lift: true, it leaves by it; 'after', only when somebody who is no bot is there or has left; near: it stays within so many metres of the others; roam: it walks about; wild: it never stands still, jumps, vaults, rolls,
// throws grenades.
const bots = new Set(), SKILL = { fair: [1.4, 0.32, 0.55], good: [0.7, 0.2, 0.85], best: [0.3, 0.1, 0.97] };
function mind(tab, seed, skill = 'good', o = {}) {
    const [off, react, heads] = SKILL[skill], q = gen(900 + 31 * seed), B = { foe: null, wait: 0, high: true, sw: 0, T: 0, way: null }, X = tab;
    return dt => {
        const p = X.rnRun(), inp = { f: 0, s: 0 }; if (!p) return inp; const m = p.match; B.T += dt; if (p.state !== 'up' || p.over) return inp;
        const live = m.foes.filter(b => !b.fall), d = b => Math.hypot(b.x - p.x, b.y - p.y), to = (x, y, run = true) => { const W = B.way || (B.way = X.rmWays(m.w)); W.flood(x, y); const g = W.down(p.x, p.y) || [x - p.x, y - p.y]; p.yaw = Math.atan2(g[0], g[1]); inp.f = 1; inp.run = run; if (q() < 0.02) inp.jump = true; return inp; };
        if (B.foe && (B.foe.fall || !m.foes.includes(B.foe) || q() < 0.002)) B.foe = null;
        if (!B.foe && live.length) { const v = live.filter(b => X.rmClear(m.w, [p.x, p.y, 1.62], [b.x, b.y, b.low ? 0.4 : 1.5 + b.z])).sort((a, b) => d(a) - d(b)); if (v[0]) { B.foe = v[0]; B.wait = react * (0.7 + 0.6 * q()); B.high = q() < heads; } }
        if (p.hand && m.calm < 9) { const w = ['rifle', 'shotgun', 'heart', 'feed', 'hands', 'mags']; const i = w.map(k => p.hand.indexOf(k)).find(i => i >= 0); if (B.dealt !== String(p.hand)) { B.dealt = String(p.hand); X.rnAsk(['card', i === undefined ? 0 : i]); } } else B.dealt = '';
        const near = live.filter(b => d(b) < 3.2), mate = m.players.filter(o => o !== p && o.state === 'down' && (o.by < 0 || o.by === p.seat)).sort((a, b) => d(a) - d(b))[0];
        const L = m.w.lift, led = () => m.players.some(q => q !== p && !bots.has(q.name) && (q.won || (q.state === 'up' && q.x > L[0] - 1.5 && q.x < L[1] + 1.5 && q.y > L[2] - 3)));
        if (o.lift && m.lift && m.calm > 0 && !p.hand && (o.lift !== 'after' || led())) return to(L[0] + 0.9, L[3] - 0.7);
        if (mate && near.length < 3) { if (d(mate) < 1.2) { inp.help = true; p.yaw = Math.atan2(mate.x - p.x, mate.y - p.y); return inp; } return to(mate.x, mate.y); }
        // Its bag runs low: to what lies nearest, if nobody is at its throat; out of a box it takes what it can use.
        const want = !near.length && !(B.foe && d(B.foe) < 7) && fetch(X, p, m, !live.some(b => d(b) < 9)); if (want) { if (!want.near) return to(want.x, want.y); if (want.box) { if (B.boxed !== want.id) { B.boxed = want.id; fetch.loot(X, p, want.id, X.rnAsk); } return inp; } }
        if (!near.length && !(B.foe && d(B.foe) < 6)) { if (fetch.hurt(p, true)) inp.heal = true; if (inp.heal || fetch.busy(p)) { inp.f = B.foe ? -1 : 0; return inp; } }
        const far = o.near && !near.length && m.players.filter(q => q !== p && q.state === 'up').sort((a, b) => d(a) - d(b))[0]; if (far && d(far) > (B.back ? 0.6 : 1) * o.near) { B.back = true; return to(far.x, far.y, d(far) > 1.3 * o.near); } B.back = false;
        const f = B.foe; if (f) {
            if (!p.hand) { const has = a => p.arms.includes(a) && X.rgRounds(p, a) > 0, best = fetch.best(X, p, d(f)) || d(f) < 7 && has('shotgun') && !(f.worn > 1) ? 'shotgun' : has('rifle') ? 'rifle' : has('smg') ? 'smg' : has('pistol') ? 'pistol' : p.arms.find(has) || 'pistol'; if (p.arm !== best && !p.reload && B.T > B.sw && !p.gun.nade) { inp.arm = p.arms.indexOf(best); B.sw = B.T + 2; } }
            B.wait -= dt; X.rbPose(X.RM_ROW, 0, f.look); const g = X.rmPut(...(B.high ? [X.RB.head, [0, 0.01, 1.69]] : [2, [0, 0, 1.3]])), e = [p.x, p.y, X.rgEye(p)], v = g.map((a, i) => a - e[i]), l = Math.hypot(...v), w = off * Math.PI / 180, k = 2.1 * B.T + p.seat;
            p.yaw = Math.atan2(v[0], v[1]) + w * Math.sin(k * 1.7); p.pitch = Math.max(-1.3, Math.min(1.3, Math.asin(v[2] / l) + w * 0.7 * Math.sin(k * 2.3))); inp.ads = l > 5; inp.fire = B.wait <= 0 && X.rmClear(m.w, [p.x, p.y, 1.62], [f.x, f.y, f.low ? 0.4 : 1.5]); inp.trig = inp.fire && !p.gun.auto && !p.reload;
        } else if ((o.roam || o.wild) && !live.length) { const a = 0.35 * B.T + 2 * p.seat; p.yaw = a; inp.f = 1; inp.run = Math.sin(B.T) > 0; if (q() < 0.01) inp.jump = true; }
        if (near.length) { inp.f = -1; inp.s = near.length > 2 ? 1 : 0; if (d(near[0]) < 1.6 && q() < 0.05) inp.melee = true; if (near.length > 3 && q() < 0.02) inp.roll = true; }
        if (o.wild) {
            const k = Math.floor(B.T / 0.9 + p.seat * 0.37), r = i => { const s = Math.sin(k * 12.9898 + i * 78.233 + seed) * 43758.5453; return s - Math.floor(s); }; if (!near.length) { inp.f = Math.floor(3 * r(1)) - 1; inp.run = r(3) < 0.6; } inp.s = Math.floor(3 * r(2)) - 1; inp.duck = r(4) < 0.15; if (q() < 0.012) inp.jump = true; if (q() < 0.003) inp.roll = true; if (q() < 0.002) inp.reload = true;
            // A grenade now and then: the pin, a moment, let go.
            if (!p.gun.nade && p.nades.n > 0 && f && d(f) > 6 && !p.reload && q() < 0.004) inp.nade = true; if (p.gun.nade) { inp.trig = false; inp.fire = !p.toss || p.toss.k === 'pull' || (p.toss.k === 'hold' && p.toss.t < 0.25); inp.ads = !!f && d(f) < 8; }
        }
        return inp;
    };
}
// It sits down at a tab, which then has play(dt): a frame, what it was told, how smoothly all that moved.
function bot(tab, seed, skill, o) {
    const think = mind(tab, seed, skill, o); bots.add(tab.name);
    tab.jump = { foe: 0, foes: 0, mate: 0, mates: 0, own: 0, seen: 0 }; tab.was = new Map(); tab.shots = 0;
    tab.play = dt => {
        const p = tab.rnRun(); if (!p) return; const m = p.match, J = tab.jump; tab.rnFrame(dt, think(dt)); tab.frames++;
        p.ev.splice(0).forEach(e => { const k = e.k === 'mate' ? 'mate:' + e.e.k : e.k; tab.ev[k] = (tab.ev[k] || 0) + 1; });
        if (!tab.line) return;
        // How far anyone moved in this picture, more than a steady walk from the last two would have him.
        const see = (id, b, kind) => { const w = tab.was.get(id), now = { x: b.x, y: b.y, vx: 0, vy: 0, n: tab.frames }; if (w && w.n === tab.frames - 1) { now.vx = b.x - w.x; now.vy = b.y - w.y; now.ok = true; if (w.ok) { const j = Math.hypot(now.vx - w.vx, now.vy - w.vy); J[kind] = Math.max(J[kind], j); J[kind + 's'] = (J[kind + 's'] || 0) + (j > 0.12 ? 1 : 0); J.seen++; } } tab.was.set(id, now); };
        m.foes.forEach(b => { if (!b.fall && !b.climb) see(b.id, b, 'foe'); }); m.players.forEach(q => { if (q !== p && q.state === 'up' && !q.act) see('m' + q.seat, q, 'mate'); }); see('own', p, 'own');
        if (![p.x, p.y, p.z, p.hp, p.score, p.pitch].every(Number.isFinite) || m.foes.some(b => !Number.isFinite(b.look.x + b.look.y + b.look.yaw))) tab.bad = (tab.bad || 0) + 1;
    };
}
// Does a tab show what the server has: every one of the dead as it was in the tick the tab is at, to the last number; the player about where he is by now, with his cards and guns?
function same(W, tab) {
    const T = W.table(), p = tab.rnRun(); if (!T || !T.live || !p) return 'no game'; const s = T.m.players[p.seat], m = p.match, out = [], R = tab.rnNet.run;
    if (Math.hypot(R.sim.x - s.x, R.sim.y - s.y, R.sim.z - s.z) > 0.6) out.push('place ' + Math.hypot(R.sim.x - s.x, R.sim.y - s.y).toFixed(2));
    if (R.sim.arm !== s.arm) out.push('arm ' + R.sim.arm + '/' + s.arm); if (m.wave !== T.m.wave) out.push('wave ' + m.wave + '/' + T.m.wave);
    const A = R.snaps[0], then = T.past.find(q => q.k === A.k), text = f => JSON.stringify([...f].sort((a, b) => a[0] - b[0])); if (!then) out.push('tick ' + A.k + ' at ' + T.k); else if (text(then.f) !== text(A.f)) out.push('the dead: ' + A.f.size + '/' + then.f.size); if (m.foes.length !== A.f.size) out.push('shown ' + m.foes.length + ' of ' + A.f.size);
    if (Object.keys(p.cards).join() !== Object.keys(s.cards).join()) out.push('cards'); if (JSON.stringify(p.guns) !== JSON.stringify(s.guns)) out.push('guns'); if (m.players.length !== T.m.players.length) out.push('players'); if (tab.bad) out.push('not numbers ' + tab.bad);
    return out.join(', ');
}
// The same of several tabs, '' if all is right. A tab is ahead of the server by its line (a gun just changed): so it has a moment to agree.
async function agree(W, ...tabs) { for (let i = 0; ; i++) { const out = tabs.map(t => same(W, t)).filter(Boolean).join(' | '); if (!out || i > 9) return out; await W.run(0.13); } }
async function open(W, names, line, size = names.length) {
    const tabs = names.map((n, i) => W.tab(n, Array.isArray(line) ? line[i] : line)); for (const t of tabs) if (!await W.join(t)) throw new Error('no connection');
    tabs[0].rnHost(size); if (!await W.until(() => tabs[0].rnState().table)) throw new Error('no table: ' + tabs[0].rnState().note);
    for (const t of tabs.slice(1)) { if (!await W.until(() => t.rnState().tables.length)) throw new Error('not listed'); t.rnJoin(t.rnState().tables[0].id); if (!await W.until(() => t.rnState().table)) throw new Error('not joined: ' + t.rnState().note); }
    return tabs;
}
const start = async (W, tabs) => { tabs[0].rnBegin(); return W.until(() => tabs.every(t => t.rnRun())); };

// What a while of play cost: how often and how far each tab was set right, the traffic, the server's time.
function bill(W, tabs, s) {
    const c = W.squads.cost, last = c.last.filter(Number.isFinite).sort((a, b) => a - b), min = s / 60, f = (v, n = 1) => (v || 0).toFixed(n);
    return tabs.map(t => { const F = t.rnNet.run ? t.rnNet.run.fix : t.fix, J = t.jump, L = t.line; return '  ' + t.name.padEnd(5) + ' set right ' + f(F.n / min) + ' a minute, ' + f(F.n ? 100 * F.far / F.n : 0) + ' cm on average, ' + f(100 * F.most) + ' at most (' + F.any + ' in all) · down ' + f(L.bytesDown / s / 1024) + ' KB/s, up ' + f(L.bytesUp / s / 1024) + ' · jerks over 12 cm: dead ' + J.foes + ', mates ' + J.mates + ', own ' + J.owns + '; most ' + [J.foe, J.mate, J.own].map(v => f(100 * v)).join('/') + ' cm'; }).join('\n')
        + '\n  server: tick ' + f(c.sum / c.ticks, 2) + ' ms on average, 99 of 100 under ' + f(last[Math.floor(last.length * 0.99)], 2) + ', most ' + f(c.most, 1) + ' · a step ' + f(c.stepSum / c.steps * 1000, 0) + ' µs, most ' + f(c.stepMost, 1) + ' ms';
}

// Somebody without a tab, who says what he likes.
function raw(W, id, name) {
    const ws = new WebSocket('ws://127.0.0.1:' + W.port), inbox = [], c = { ws, inbox, send: m => ws.send(typeof m === 'string' ? m : JSON.stringify(m)), last: f => inbox.filter(f).pop(), shut: false };
    ws.onmessage = e => { inbox.push(JSON.parse(e.data)); if (inbox.length > 400) inbox.shift(); }; ws.onclose = () => { c.shut = true; }; ws.onopen = () => c.send({ t: 'hello', clientId: id, key: 'key-' + id + '-0123456789', name, build: 2 });
    c.got = (f, ms = 1500) => W.until(() => inbox.some(f), ms);
    return c;
}
// The wave is won: the street is empty and nobody is to come. And: nobody stands any more.
const clear = T => { T.m.foes.length = 0; T.m.due = 0; T.m.calm = 0; }, fell = T => T.m.players.forEach(p => { if (p.state !== 'gone') Object.assign(p, { state: 'down', bleed: 0.5, act: { k: 'down', t: 0, T: 1e9 } }); });

const PARTS = {
    // Any screen: he runs as smoothly, no faster, and a shot is there in the very picture after the click.
    async frames() {
        for (const hz of [30, 59, 75, 144, 240]) {
            const W = await world(), [a] = await open(W, ['Ali'], { ms: 40, jitter: 8 }, 2); await start(W, [a]); W.dt = 1000 / hz; W.every = 1;
            // Where nothing stands in his way: the longest free line along the street.
            const T = W.table(), p = a.rnRun(), S = T.seats[0]; let lane = [0, 0, 0]; for (let y = 9; y < 21; y += 0.25) { const at = T.m.w.solids.filter(b => b.y0 < y + 0.5 && b.y1 > y - 0.5 && b.x1 > 1 && b.x0 < 43).map(b => [b.x0, b.x1]).concat([[43, 43]]).sort((q, r) => q[0] - r[0]); let x = 1; for (const [l, r] of at) { if (l - x > lane[1] - lane[0]) lane = [x + 0.5, l - 0.5, y]; x = Math.max(x, r); } }
            let clicks = 0, late = 0, k = 0, way = -1, turned = 0; const v = [], look = [];
            a.play = dt => {
                k++; const x = p.x, click = k > hz && k % Math.round(hz * 0.37) === 0, ready = click && !p.reload && p.cool <= dt && p.ammo > 0; T.m.calm = 9; if (p.x < lane[0] + 1 && way < 0 || p.x > lane[1] - 1 && way > 0) { way = -way; turned = k; } p.yaw = way * Math.PI / 2; p.pitch = 0.3;
                a.rnFrame(dt, { f: W.t > from ? 1 : 0, s: 0, run: true, trig: click }); if (ready) { clicks++; if (!p.ev.some(e => e.k === 'shot')) late++; } p.ev.length = 0; if (W.t > from + 700 && k - turned > 0.7 * hz) v.push(Math.abs(p.x - x) / dt); look.push(p.x);
            };
            S.p.x = lane[1] - 1; S.p.y = lane[2]; const from = W.t + 500, n = S.n, t = W.t; await W.run(9);
            const pace = (S.n - n) / (W.t - t) * 1000, low = Math.min(...v), top = Math.max(...v); console.log('  ' + hz + ' a second: runs between ' + low.toFixed(2) + ' and ' + top.toFixed(2) + ' m/s on ' + (lane[1] - lane[0]).toFixed(0) + ' free metres, ' + clicks + ' clicks, ' + late + ' shot late, ' + pace.toFixed(1) + ' steps a second, set right ' + a.rnNet.run.fix.n);
            ok(!late && clicks > 10, 'every click shoots in the next picture at ' + hz, late); ok(v.length > hz && low > 5.4 && top < 5.95, 'he runs evenly', low + ' ' + top); ok(Math.abs(pace - 60) < 0.7, 'sixty steps a second', pace); await W.close();
        }
    },
    // The table: opened, joined, begun by its host alone; joined while it runs; left; over for all, and once more.
    async table() {
        const W = await world(), [a, b, c, d] = ['Ali', 'Bea', 'Cem', 'Dia'].map(n => W.tab(n)), st = t => t.rnState();
        for (const t of [a, b, c, d]) await W.join(t);
        a.rnHost(3);
        ok(await W.until(() => st(a).table && st(b).tables.length === 1), 'opened, and on the list');
        ok(st(b).tables[0].host === 'Ali' && st(b).tables[0].size === 3 && !st(b).tables[0].live && st(a).table.host === 0 && st(a).table.you === 0, 'with its host and size');
        a.rnHost(2);
        ok(await W.until(() => /Finish/.test(st(a).note)), 'one table each');
        b.poolNetRaw({ t: 'range', a: 'join', id: st(b).tables[0].id, rules: 1 });
        ok(await W.until(() => /version/.test(st(b).note)) && !st(b).table, 'other rules are not let in');
        b.rnJoin(st(b).tables[0].id);
        ok(await W.until(() => st(b).table && st(a).table.seats.length === 2) && st(b).note === '', 'joined');
        b.rnBegin(); await W.until(() => false, 60);
        ok(!st(a).table.live, 'only the host begins');
        a.rnSay('ready?');
        ok(await W.until(() => st(b).said[0] === 'ready?'), 'a word reaches the others');
        [a, b, c, d].forEach((t, i) => bot(t, i + 1, 'best', {}));
        ok(await start(W, [a, b]), 'begun');
        ok(a.told.includes('begin') && a.rnRun() === a.rnRun().match.players[0] && b.rnRun().seat === 1, 'the menu hears it; everyone by his seat');
        await W.run(8);
        const T = W.table();
        ok(st(c).tables.length === 1 && st(c).tables[0].live && st(c).tables[0].wave === 1, 'a running one with a free seat is listed, with its wave');
        c.rnJoin(T.id);
        ok(await W.until(() => c.rnRun()), 'joined while it runs');
        await W.run(3);
        ok(T.m.players[2].state === 'out' && c.rnRun().state === 'out' && a.rnRun().match.players[2].name === 'Cem', 'he watches first');
        ok(st(d).tables.length === 0, 'full: off the list');
        d.rnJoin(T.id);
        ok(await W.until(() => /filled/.test(st(d).note)), 'and nobody else gets in');
        const steps = T.seats[2].n; clear(T); await W.run(2);
        ok(T.m.players[2].state === 'up' && c.rnRun().state === 'up' && c.rnRun().hp === 100 && T.seats[2].n > steps + 60, 'at the break he is in it');
        ok([a, b].every(t => (t.rnRun().hand || []).length === 3 || Object.keys(t.rnRun().cards).length), 'cards are dealt, or taken already');
        { const odd = await agree(W, a, b, c); ok(!odd, 'all see the same', odd); }
        b.rnLeave();
        ok(!b.rnRun() && !st(b).table, 'left at once');
        b.rnNet.run || b.poolNet.on.range({ a: 'table', id: T.id, game: 1, live: true, size: 3, host: 0, you: 1, seed: 1, n: 0, seats: [{ name: 'Ali', state: 'here' }, { name: 'Bea', state: 'here' }] });
        ok(!b.rnRun(), 'a word of it that comes late does not bring him back');
        await W.until(() => st(d).tables.length === 1); await W.run(1);
        ok(a.rnRun().match.players[1].state === 'gone' && a.ev.left === 1 && T.m.players[1].state === 'gone', 'the others see him go');
        d.rnJoin(T.id); await W.until(() => d.rnRun()); await W.run(1);
        ok(d.rnRun() && d.rnRun().seat === 1 && a.rnRun().match.players[1].name === 'Dia', 'his seat is taken by another');
        { const odd = await agree(W, d, a); ok(!odd, 'and all is right', odd); }
        fell(T); await W.run(4);
        ok([a, c, d].every(t => t.ev.end === 1 && !t.rnRun() && !st(t).table.live), 'over for all, told once', [a, c, d].map(t => t.ev.end).join());
        ok(st(a).table.last && st(a).table.last.seats.length === 3, 'with what each did');
        a.rnBegin();
        ok(await W.until(() => [a, c, d].every(t => t.rnRun())), 'the host begins anew');
        await W.run(5);
        { const odd = await agree(W, a, c, d); ok(!odd && [a, c, d].every(t => t.rnRun().match.wave === 1), 'a fresh shift', odd); }
        a.rnLeave(); await W.until(() => T.host !== a.poolNet.id && st(c).table.host !== 0);
        ok([st(c), st(d)].some(q => q.table.host === q.table.you), 'the host leaves: another has the table');
        c.rnLeave(); d.rnLeave();
        ok(await W.until(() => W.s.state.range.size === 0), 'nobody left: closed');
        await W.close();
    },
    // The line: cut and back, a reloaded page, a stall, a seat given up.
    async line() {
        const W = await world({ server: { holdMs: 4000 } }), tabs = await open(W, ['Ali', 'Bea'], { ms: 50, jitter: 10 }), [a, b] = tabs;
        await start(W, tabs); tabs.forEach((t, i) => bot(t, i + 5, 'best', { wild: true })); W.safe = true; await W.run(10);
        const T = W.table(), S = T.seats[1], p = b.rnRun(), run = b.rnNet.run;
        // In the middle of a jump, with a grenade in the air.
        const q = T.m.players[1]; Object.assign(q, { z: 0.4, vz: 2, vx: 4, vy: 1, act: null }), his = { p: [q.x > 20 ? q.x - 9 : q.x + 9, q.y, 1.6], v: [0, 0, 3], fuse: 1.2, m: [1, 0, 0, 0, 1, 0, 0, 0, 1], spin: [9, 0, 0], still: false }; q.air.push(his); T.m.calm = 9; const booms = a.ev.boom || 0;
        b.line.ws.close(); await W.until(() => S.state === 'away' && !b.line.ws); await W.run(2);
        ok(q.z === 0 && Math.hypot(q.vx, q.vy) < 0.02 && !q.act && !q.air.includes(his) && (a.ev.boom || 0) > booms, 'cut in a jump: he lands and stands, and his grenade goes off', [q.z, q.vx, q.air.length, a.ev.boom, booms, T.live].join());
        const at = [p.x, p.y], n = S.n; await W.run(1);
        ok(b.rnRun() === p && a.rnState().table.seats[1].state === 'away', 'cut: his seat is kept, the others are told');
        ok(Math.hypot(p.x - at[0], p.y - at[1]) < 0.05, 'meanwhile he stands still at his tab');
        ok(await W.until(() => b.poolNet.state === 'open' && S.state === 'here', 4000), 'the tab is back by itself');
        await W.run(3);
        ok(b.rnRun() === p && run === b.rnNet.run && S.n > n + 100, 'the same game goes on', S.n - n);
        { const odd = await agree(W, b); ok(!odd, 'where the server has him', odd); }
        const fix = b.rnNet.run.fix.n; await W.run(5);
        ok(b.rnNet.run.fix.n - fix < 4, 'and his steps are right again', b.rnNet.run.fix.n - fix);
        // A picture that makes no sense: he asks for a whole one.
        const warn = console.warn; console.warn = () => {}; b.poolNet.on.range({ t: 'range', a: 's', k: T.k, f: 5 }); console.warn = warn; ok(!b.rnNet.run.got, 'a picture that makes no sense is thrown away'); await W.run(1);
        { const odd = await agree(W, b); ok(b.rnNet.run === run && !odd, 'and all of it is there again', odd); }
        // No step for 5 s: he cannot be hurt.
        const play = b.play; b.play = null; await W.run(6);
        ok(T.m.players[1].away && a.rnRun().match.players[1].away, 'no step for 5 s: away');
        W.safe = false; T.m.players[1].hp = 60; const hp = 60; await W.run(4); W.safe = true;
        ok(T.m.players[1].hp >= hp && T.m.players[1].state === 'up', 'and safe', T.m.players[1].hp + ' of ' + hp);
        // The page is loaded anew: another tab with the same identity.
        b.poolNetDisconnect(); await W.until(() => S.state === 'away');
        const e = W.tab('Bea', { ms: 50, jitter: 10 }, b.store); b.play = null; await W.join(e);
        ok(await W.until(() => e.rnRun()), 'a reloaded page is back in the game');
        bot(e, 6, 'best', { wild: true }); await W.run(3);
        { const odd = await agree(W, e), even = await W.until(() => e.rnRun().score === T.m.players[1].score, 1000); ok(!T.m.players[1].away && !odd && even, 'with all he had', odd || [e.rnRun().score, T.m.players[1].score].join(' of ')); }    // a kill on the server is told a moment later
        ok(e.rnRun().match.players[0].name === 'Ali' && !e.bad, 'and the others');
        // Nothing gets through for a while, either way; then all of it at once.
        for (const s of [1.5, 3, 7]) {
            const n0 = S.n; e.line.hold = true; await W.run(s); e.line.hold = false; await W.run(0.3); const n1 = S.n; await W.run(2);
            { const odd = await agree(W, e); ok(n1 > n0 + 50 * Math.min(s, 3.5) && S.n > n1 + 100 && e.poolNet.state === 'open' && !odd && !T.m.players[1].away, 'a stall of ' + s + ' s: he goes on after it', [n1 - n0, S.n - n1, e.poolNet.state, odd].join()); }
        }
        // A tab that cannot keep up: its socket is full for three seconds.
        const sock = W.s.state.clients.get(e.poolNet.id).ws.socket, heard = e.line.told; Object.defineProperty(sock, 'writableLength', { configurable: true, get: () => 1e6 }); await W.run(3); const less = e.line.told - heard, wait = S.out.length; delete sock.writableLength; await W.run(1.5);
        { const odd = await agree(W, e); ok(less < 5 && wait <= 80 && !odd && e.poolNet.state === 'open', 'a tab that cannot keep up gets no queue, then all at once', [less, wait, odd].join()); }
        e.poolNetDisconnect(); await W.until(() => S.state === 'away');
        ok(await W.until(() => S.state === 'left', 6000), 'not back in time: the seat is given up');
        await W.run(1);
        ok(a.rnRun().match.players[1].state === 'gone' && T.live, 'the others play on');
        a.poolNetDisconnect();
        ok(!a.rnRun() && a.told[a.told.length - 1] === 'change', 'off by his own wish: no game, and the menu hears it');
        ok(await W.until(() => W.s.state.range.size === 0, 6000), 'all gone for good: the table is closed');
        await W.close();
    },
    // Whatever a stranger sends: nothing happens to the server or to the others.
    async rubbish() {
        const W = await world(), tabs = await open(W, ['Ali', 'Bea'], {}); W.safe = true;
        await start(W, tabs); tabs.forEach((t, i) => bot(t, i + 5, 'best', { wild: true })); await W.run(3);
        const good = W.table(), rules = tabs[0].rnRules('squad'), x = raw(W, 'client-xxxx', 'Rub'), R = m => x.send(Object.assign({ t: 'range' }, m));
        const bad = [null, undefined, 0, -1, 1.5, 1e308, 'x', '', [], {}, [[]], [null], { a: 1 }, true, '__proto__', 'constructor'];
        await x.got(m => m.t === 'range' && m.a === 'tables');
        for (const v of bad) { R({ a: v }); R({ a: 'join', id: v, rules }); R({ a: 'host', size: v, rules: v }); R({ a: 'in', n: v, s: v, at: v }); R({ a: 'say', text: v }); }
        ['{"t":"range"', '[]', 'null', '{"t":"range","a":"in","n":1,"s":[[1,0,0,0]]}'].forEach(x.send);
        await W.run(0.5);
        ok(!x.shut && W.s.state.range.size === 1, 'outside a table: ignored', W.s.state.range.size);
        R({ a: 'host', size: { valueOf: 1 }, rules });
        ok(await x.got(m => m.a === 'table') && x.last(m => m.a === 'table').size === 4, 'a table of his own; an odd size is 4');
        R({ a: 'begin' });
        ok(await x.got(m => m.a === 's'), 'and a game');
        const T = [...W.s.state.range.values()][1], S = T.seats[0], q = [1, 0, 0, 0];
        for (const v of [...bad, [1, 2, 3], [1, 0, 0, 0, 0], ['1', 0, 0, 0], [1 << 20, 0, 0, 0], [-1, 0, 0, 0], [1, 1e9, 0, 0], [1, 0, 1e9, 0], [1, 0, 0, 9], [1, NaN, 0, 0], [1.5, 0, 0, 0], [[1], 0, 0, 0]]) { R({ a: 'in', n: S.n + 1, s: [v] }); R({ a: 'in', n: S.n + 1, s: [q, v] }); }
        R({ a: 'in', n: 1, s: Array(5000).fill(q) }); R({ a: 'in', n: 5, s: [q] }); R({ a: 'in', n: 0, s: [q] });
        await W.run(0.3);
        ok(S.n === 0 && T.live, 'steps that are none are not made', S.n);
        for (const at of [...bad, -1e9, 1e9]) { R({ a: 'in', n: S.n + 1, s: [[1 | 128 | 256, 0, 0, 0]], at }); await real(3); await W.run(0.02); }
        ok(S.n >= 10 && Number.isFinite(S.p.at) && S.p.shots > 0, 'an odd time is put right', S.n + ' ' + S.p.at);
        // Ten times as many steps as there is time for, running straight on.
        await W.run(2); S.p.x = 40; S.p.y = 16; let n = S.n; const n0 = n, t0 = W.t;
        await W.run(3, null, () => { for (let i = 0; i < 2; i++) { R({ a: 'in', n: n + 1, s: Array(5).fill([17, -15708, 0, 0]) }); n += 5; } }); await real(150); await W.run(0.1);
        const far = Math.hypot(S.p.x - 40, S.p.y - 16), s = (W.t - t0) / 1000;
        ok(S.n - n0 > 3000 && far <= 5.8 * (1.06 * s + 1.6), 'ten times too many steps: no faster than time and what he had saved', (S.n - n0) + ' steps, ' + far.toFixed(1) + ' m in ' + s.toFixed(1) + ' s');
        // Any old message, turned about at random.
        const rnd = gen(99), pick = l => l[Math.floor(rnd() * l.length)];
        for (let i = 0; i < 3000; i++) {
            const m = { t: 'range', a: pick(['in', 'in', 'in', 'join', 'host', 'say', 'sync', 'begin']), n: S.n + 1, s: [[Math.floor(rnd() * 32768), Math.floor((rnd() - 0.5) * 62000), Math.floor((rnd() - 0.5) * 26000), Math.floor(rnd() * 6)]], at: T.k * 33 };
            if (rnd() < 0.4) m[pick(['a', 'n', 's', 'at', 'id', 'size', 'text', 'rules'])] = pick(bad);
            if (rnd() < 0.2 && m.s && m.s[0]) m.s[0][Math.floor(rnd() * 4)] = pick(bad);
            R(m); if (i % 20 === 0) { await real(1); await W.run(0.1); }
        }
        await W.run(1);
        ok(T.live && [S.p.x, S.p.y, S.p.hp].every(Number.isFinite) && S.n > n + 100 && !x.shut, 'three thousand random ones: it still runs', T.live + ' ' + (S.n - n));
        // One match breaks: it is closed, and nothing else.
        T.m.foes = null; await W.run(0.3);
        ok(await x.got(m => m.a === 'closed' && m.reason === 'error') && !W.s.state.range.has(T.id), 'a match that breaks is closed, with a word');
        const k = good.k; await W.run(3);
        { const odd = await agree(W, ...tabs); ok(good.live && good.k > k + 80 && !odd, 'the other one never noticed', odd); }
        R({ a: 'host', size: 2, rules });
        ok(await W.until(() => W.s.state.range.size === 2), 'and he can open another');
        x.ws.close(); await W.close();
    },
    // A tab nobody looks at draws nothing for a minute.
    async hidden() {
        const W = await world({ seed: 3 }), tabs = await open(W, ['Ali', 'Bea', 'Cem'], { ms: 50, jitter: 10 }), b = tabs[1];
        await start(W, tabs); tabs.forEach((t, i) => bot(t, i + 5, 'best', { wild: true })); await W.run(12);
        const play = b.play, T = W.table(), R = b.rnNet.run, kinds = {}; b.play = null; await W.run(60);
        ok(R.snaps.length <= 12 && R.steps.length < 10, 'a minute unseen: little is kept', R.snaps.length);
        const t0 = performance.now(); b.rnFrame(0.25, {}); const ms = performance.now() - t0, told = R.p.ev.length; R.p.ev.forEach(e => { kinds[e.k] = (kinds[e.k] || 0) + 1; });
        console.log('  the first picture after it: ' + ms.toFixed(1) + ' ms, ' + told + ' events ' + JSON.stringify(kinds) + ', ' + R.foes.size + ' dead known, ' + R.m.foes.length + ' shown');
        ok(ms < 30 && told < 60, 'the first picture is quick, and not a minute of noise at once');
        b.play = play; await W.run(2);
        { const odd = await agree(W, b); ok(!odd && !T.m.players[1].away, 'and all is right', odd); }
        b.play = null; await W.run(8); fell(T); await W.run(20); b.ev.end = 0; b.play = play; await W.run(0.5);
        ok(b.ev.end === 1 && !b.rnRun() && !b.rnState().table.live, 'the end is not missed', b.ev.end);
        await W.close();
    },
    // Two squads at once, a Ludo table and a game of Pool on the same server.
    async two() {
        const W = await world({ seed: 5 }), A = await open(W, ['Ali', 'Bea'], { ms: 20, jitter: 5 }), c = W.tab('Cem'), d = W.tab('Dia');
        await W.join(c); await W.join(d); c.rnHost(2); await W.until(() => d.rnState().tables.length === 1); d.rnJoin(d.rnState().tables[0].id); await W.until(() => d.rnState().table);
        ok(await start(W, A) && await start(W, [c, d]), 'two games start');
        [...A, c, d].forEach((t, i) => bot(t, i + 5, 'best', { wild: true }));
        const L = ['client-luda', 'client-ludb'].map((id, i) => raw(W, id, 'L' + i)), P = ['client-poola', 'client-poolb'].map((id, i) => raw(W, id, 'P' + i)), ludo = a => m => m.t === 'ludo' && m.a === a;
        for (const x of [...L, ...P]) await x.got(m => m.t === 'welcome');
        L[0].send({ t: 'ludo', a: 'host', size: 2 }); await L[1].got(m => ludo('tables')(m) && m.list.length === 1); L[1].send({ t: 'ludo', a: 'join', id: L[1].last(ludo('tables')).list[0].id });
        ok(await L[0].got(m => ludo('table')(m) && m.live), 'Ludo starts beside them');
        P[0].send({ t: 'challenge', to: 'client-poolb', game: 'nine', bestOf: 3 }); await P[1].got(m => m.t === 'challenged'); P[1].send({ t: 'answer', id: P[1].last(m => m.t === 'challenged').id, accept: true });
        ok(await P[0].got(m => m.t === 'start'), 'and Pool');
        const e = raw(W, 'client-eeee', 'Eva'); await e.got(m => m.t === 'welcome'); e.send({ t: 'challenge', to: c.poolNet.id, game: 'pool' }); c.poolNetRaw({ t: 'ludo', a: 'host', size: 2 });
        ok(await e.got(m => m.t === 'error' && /already/.test(m.msg)) && W.s.state.ludo.size === 1, 'who plays in a squad is busy for the others');
        const room = P[0].last(m => m.t === 'start').room; let rolled = 0, moved = 0;
        for (let i = 0; i < 20; i++) {
            const n = L[0].inbox.filter(ludo('log')).length; L[i % 2].send({ t: 'ludo', a: 'roll', n: 1, have: n }); P[0].send({ t: 'move', room, seq: i + 1, m: { k: 'strike', i } }); await W.run(1); await real(3);
            if (L[1].inbox.filter(ludo('log')).length > n) rolled++; if (P[1].inbox.some(m => m.t === 'move' && m.seq === i + 1 && m.m.i === i)) moved++;
        }
        ok(rolled === 20 && moved === 20, 'dice and strokes go through all the while', rolled + ', ' + moved);
        const [T, U] = [...W.s.state.range.values()];
        ok(T.live && U.live && T.k > 600 && U.k > 600 && T.seed !== U.seed, 'both games ran on', T.k + ' ' + U.k);
        [...A, c, d].forEach((t, i) => { const own = i < 2 ? T : U, s = own.m.players[t.rnRun().seat], q = t.rnNet.run.sim; ok(s.name === t.name && Math.hypot(q.x - s.x, q.y - s.y) < 0.6 && t.rnRun().match.wave === own.m.wave, t.name + ' is in his own game'); });
        [...L, ...P, e].forEach(q => q.ws.close()); await W.close();
    },
    // In real time, the server as it is started: its own timer, its limits; a line that stalls.
    async live() {
        const s = createServer({ log: false }), port = await s.listen(0, '127.0.0.1'), T = ['Ali', 'Bea'].map(n => tab(n)), [a, b] = T, held = { on: false, q: [] };
        const until = async (f, ms = 3000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (f()) return true; await real(5); } return false; };
        b.poolNet.transport = (url, h) => { const ws = new WebSocket(url), go = x => { if (ws.readyState === 1) ws.send(x); }; ws.onopen = h.open; ws.onclose = h.close; ws.onmessage = e => h.message(e.data); return { send: x => { if (held.on) held.q.push(x); else { held.q.splice(0).forEach(go); go(x); } }, close: () => ws.close() }; };
        for (const t of T) { t.rnInit(); t.poolNetConnect('ws://127.0.0.1:' + port); await until(() => t.rnNet.tables); }
        a.rnHost(2); await until(() => b.rnState().tables.length); b.rnJoin(b.rnState().tables[0].id); await until(() => b.rnState().table); a.rnBegin();
        ok(await until(() => T.every(t => t.rnRun())), 'begun');
        T.forEach((t, i) => bot(t, i + 5, 'best', { wild: true })); const timers = T.map(t => { let last = performance.now(); return setInterval(() => { const now = performance.now(); t.play(Math.min(0.25, (now - last) / 1000)); last = now; }, 7); });
        const G = [...s.state.range.values()][0], k = G.k, t0 = performance.now(), cpu = process.cpuUsage(); await real(6000);
        const sec = (performance.now() - t0) / 1000, used = process.cpuUsage(cpu), pace = (G.k - k) / sec;
        console.log('  ' + pace.toFixed(2) + ' ticks a second; the answer to a step after ' + T.map(t => t.rnState().ping).join(' and ') + ' ms; server and two bots ' + ((used.user + used.system) / 1e4 / sec).toFixed(0) + '% of a core');
        ok(Math.abs(pace - 30) < 1, 'thirty ticks a second', pace.toFixed(2));
        ok(T.every(t => t.rnNet.run.fix.n < 4), 'their steps are right', T.map(t => t.rnNet.run.fix.n).join());
        for (const ms of [1500, 3000]) {
            const n = G.seats[1].n; held.on = true; await real(ms); held.on = false; await real(700); const m = G.seats[1].n; await real(1000);
            ok(b.poolNet.state === 'open' && m > n + ms * 0.05 && G.seats[1].n > m + 45, 'silent for ' + ms / 1000 + ' s, then everything at once: he stays and goes on', [b.poolNet.state, m - n, G.seats[1].n - m].join());
        }
        for (let i = 0; i < 400; i++) b.poolNetRaw({ t: 'ping' });
        ok(await until(() => b.poolNet.state !== 'open', 2000), 'but four hundred at once are a flood');
        ok(G.live, 'and the game goes on');
        timers.forEach(clearInterval); T.forEach(t => t.poolNetDisconnect()); await s.close();
    },
    // A whole shift: squad <bots> <ms there and back> [seed] [last wave] [skill].
    async squad(n = 3, ms = 50, seed = 1, last = 11, skill = 'best') {
        n = +n; ms = +ms; const W = await world({ seed: +seed }), tabs = await open(W, ['Ali', 'Bea', 'Cem', 'Dia'].slice(0, n), { ms, jitter: ms ? 12 : 0 }); ok(await start(W, tabs), 'the game starts on every tab');
        tabs.forEach((t, i) => bot(t, 10 * +seed + i, skill, { lift: true, wild: true })); const t0 = Date.now(), from = W.t; let T = W.table(), most = 0, waves = [], hits = null;
        // The tabs' own count of shots that hit, against the server's.
        await W.run(1500, () => !T.live || T.m.wave > +last, () => { if (!T.live) return; most = Math.max(most, T.m.foes.length); if (T.m.wave !== waves.length) waves.push(Math.round((W.t - from) / 1000)); hits = T.seats.map((s, i) => [tabs[i].rnNet.run.sim.hits, s.p.hits, s.p.shots]); });
        const s = (W.t - from) / 1000; tabs.forEach(t => { t.fix = t.rnNet.run && t.rnNet.run.fix; });
        console.log('  ' + n + ' bots, ' + ms + ' ms' + (T.live ? ' stopped' : ' over') + ' after ' + (s / 60).toFixed(1) + ' min, wave ' + (T.live ? T.m.wave : T.last.wave) + ' (' + waves.join(' ') + '), at most ' + most + ' dead about; ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s real' + (W.stuck ? ', STUCK ' + W.stuck : ''));
        console.log(bill(W, tabs, s)); console.log('  hits here/there of shots: ' + hits.map(h => h.join('/')).join(' · ')); if (T.last) console.log('  ' + T.last.seats.map(q => q.name + ' ' + q.score + ' points, ' + q.down + ' down, helped ' + q.helped + (q.won ? ', OUT BY THE LIFT' : '')).join(' · '));
        await W.run(2); ok(T.live || tabs.every(t => t.ev.end === 1 && !t.rnRun()), 'every tab hears the end once', tabs.map(t => t.ev.end).join()); const odd = T.live ? await agree(W, ...tabs) : ''; ok(!odd, 'the tabs show what the server has', odd); ok(!tabs.some(t => t.bad), 'all are numbers');
        console.log('  told: ' + JSON.stringify(tabs[0].ev)); await W.close();
    },
    // One, then two on a clean line: they walk, shoot, and nothing has to be set right.
    async clean() {
        for (const n of [1, 2]) {
            const W = await world({ seed: n }), tabs = await open(W, ['Ali', 'Bea'].slice(0, n), {}, 2); ok(await start(W, tabs), 'the game starts on every tab'); tabs.forEach((t, i) => bot(t, i + 1, 'good', { roam: true }));
            const t0 = Date.now(); await W.run(60); const T = W.table(); ok(T && T.live, 'a minute on it still runs');
            for (const t of tabs) { const R = t.rnNet.run, F = R.fix, odd = await agree(W, t); console.log('  ' + t.name, 'wave', R.m.wave, 'hp', R.p.hp, 'points', R.p.score, '· corrections', F.n, 'of', F.any, 'most', F.most.toFixed(3), '· jumps', JSON.stringify(t.jump), '·', JSON.stringify(t.ev)); ok(!odd && !F.n, t.name + ' sees what the server has, and was never set right', odd); }
            console.log('  ', n, 'tab(s), 60 s in', Date.now() - t0, 'ms real'); await W.close();
        }
    },
    // Up onto things and down again, the dead after you; packs that heal; the special gun out of a plane.
    async body() {
        const X = require('../aim-dev/rules')(['rgStep', 'rgStand', 'rgFits', 'rmFoe', 'rmHurt', 'rmTick', 'rlLay', 'rlAir', 'RG_SPECIAL', 'RG_KIT', 'RG_GUNS']), make = place => { let s = 11; const r = X.rgNew('more', 'horde', () => (s = (s * 48271) % 2147483647) / 2147483647, place); r.count = 0; X.rgStep(r, 0.01, {}); const m = r.match; m.calm = 0; m.due = 1; m.next = 1e9; m.foes.length = 0; m.loot = []; r.ev.length = 0; return [r, m]; }, run = (r, s, inp = {}) => { const ev = []; for (let i = 0; i < Math.round(s * 60); i++) { r.match.next = 1e9; X.rgStep(r, 1 / 60, typeof inp === 'function' ? inp(i) : inp); ev.push(...r.ev.splice(0)); } return ev; }, told = (l, k) => l.filter(e => e.k === k);
        // Space before every car, from all four sides: you stand on its roof, or on the lower end of it.
        for (const place of X.RH_PLACES) { let n = 0, on = 0; for (const b of make(place)[0].w.solids.filter(b => b.kind === 'metal' && b.h > 0.9 && b.h < 1.7)) for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const [r] = make(place), off = (dx ? b.x1 - b.x0 : b.y1 - b.y0) / 2 + 0.36; r.x = (b.x0 + b.x1) / 2 - dx * off; r.y = (b.y0 + b.y1) / 2 - dy * off; if (!X.rgFits(r.w, r.x, r.y, 0, 1.7, 0.31, 0.1) || X.rgStand(r.w, r.x, r.y, 0.4) > 0.1) continue; r.yaw = Math.atan2(dx, dy); n++; run(r, 1.6, i => ({ jump: !i })); if (r.z > 0.8 && Math.abs(r.z - X.rgStand(r.w, r.x, r.y, r.z + 0.1)) < 0.05) on++; } ok(n > 8 && on > 0.9 * n, place + ': up onto cars and the like', on + ' of ' + n); }
        // Up there you are not safe.
        for (const [place, x, y] of [['town', 31.6, 22.9], ['isle', 49.9, 16.9]]) { const [r, m] = make(place); r.x = x; r.y = y; r.z = X.rgStand(m.w, x, y, 9); const all = m.w.gates.slice(0, 8).map(q => X.rmFoe(m, 'walker', q[0], q[1], 0)), came = new Set(); let bitten = 0; for (let i = 0; i < 1800; i++) { r.hp = 1e6; r.vx = r.vy = 0; m.next = 1e9; X.rmTick(m, 1 / 30); r.ev.splice(0).forEach(e => { if (e.k === 'bitten') bitten++; }); all.forEach(b => { if (Math.hypot(b.x - x, b.y - y) < 2.2 && Math.abs(b.z - r.z) < 1.3) came.add(b); }); } ok(came.size > 4 && bitten > 0, place + ': they come up after you, to ' + r.z.toFixed(1) + ' m', came.size + ' of 8, bites ' + bitten); }
        let [r, m] = make('town'); X.rmHurt(r, 60, [r.x, r.y + 1, 1], 'bitten'); run(r, 6.5); const low = r.hp; run(r, 10); ok(low === 40 && r.hp > 50 && r.hp < 62, 'by itself health comes late and slowly', [low, r.hp.toFixed(0)].join());
        [r, m] = make('town'); r.hp = 20; r.sore = 9; let ev = run(r, 2.4, i => ({ heal: !i, f: 1 })); ok(r.hp === 20 && Math.hypot(r.vx, r.vy) < 2.4 && told(ev, 'mend').length === 1, 'a pack takes a moment, and you are slow'); run(r, 0.4); ok(r.hp >= 20 + X.RG_KIT.gives && !r.kits.n, 'then it helps', r.hp.toFixed(0)); r.hp = 20; r.kits.n = 1; run(r, 1, i => ({ heal: !i })); run(r, 0.1, i => ({ fire: true, trig: !i })); ok(!r.mend && r.kits.n === 1 && r.hp < 30, 'shooting breaks it off, the pack is kept');
        [r, m] = make('town'); r.z = 2.6; r.aloft = true; run(r, 2); ok(r.hp === r.most, 'a jump off a van does nothing', r.hp); [r, m] = make('town'); r.z = 6; r.aloft = true; run(r, 2); ok(r.hp < r.most, 'off a house it hurts', r.hp);
        [r, m] = make('town'); X.rlAir(m, 8); const l = m.loot[0], was = r.arms.length; l.t = 20; Object.assign(r, { x: l.x, y: l.y - 1 }); const guns = l.goods.filter(q => q[0] === 'gun' && q[1] !== 'eagle').map(q => q[1]); ok(guns.length === 2 && guns.every(a => X.RG_SPECIAL.includes(a)), 'out of a plane: two special guns to choose from', guns.join()); X.rlDo(m, r, ['open']); run(r, 0.1); ok(r.arms.length === was && l.open, 'opened, nothing is in your hands yet'); X.rlDo(m, r, ['take', l.id, 'gun', guns[0]]); X.rlDo(m, r, ['take', l.id, 'ammo', guns[0]]); ok(r.arm === guns[0] && r.arms.length === was + 1 && r.bag[r.arm] === X.RG_GUNS[r.arm].gets, 'taken: it is in your hands, its rounds in your bag', r.arm); const a = r.arm; r.bag[a] = 0; r.ammo = r.mags[a] = 1; run(r, 4, i => ({ fire: true, trig: i % 20 === 0 })); ok(r.arms.includes(a) && r.arm !== a, 'empty, you keep it and draw another', r.arms.join());
        [r, m] = make('town'); const z = X.rgStand(m.w, 31.6, 22.9, 9); X.rlLay(m, 'med', 31.6, 22.9, { z }); Object.assign(r, { x: 31.6, y: 22.9, z: 0 }); m.tick = 0; run(r, 0.05); ok(z > 1 && r.kits.n === 1, 'what lies on a roof is not taken from below'); r.z = z; r.aloft = false; run(r, 0.1); ok(r.kits.n === 2, 'but up there it is');
    },
    // The inventory: a limit for each gun, slots, swapping, dropping, picking up again; what a server lets a tab do; two tabs and one gun.
    async bag() {
        const X = require('../aim-dev/rules')(['rgStep', 'rlLay', 'rlGive', 'rgRounds', 'rgTake', 'rmPick', 'rlRoom']), make = () => { let s = 11; const r = X.rgNew('more', 'horde', () => (s = (s * 48271) % 2147483647) / 2147483647, 'town'); r.count = 0; X.rgStep(r, 0.01, {}); const m = r.match; m.calm = 0; m.due = 1; m.next = 1e9; m.foes.length = 0; m.loot = []; return [r, m]; }, run = (r, s, inp = {}) => { for (let i = 0; i < Math.round(s * 60); i++) { r.match.next = 1e9; X.rgStep(r, 1 / 60, inp); } }, heap = (m, r, goods) => X.rlLay(m, 'pile', r.x, r.y, { goods });
        let [r, m] = make(), l; ok(X.RG_GUNS.saw.keep === 500 && X.RG_GUNS.bolt.keep === 50 && X.RG_GUNS.lynx.keep === 50, 'the most: 500 for the M249, 50 for a sniper rifle'); r.arms.push('saw', 'bolt'); r.bag.saw = 0; r.bag.bolt = 0; X.rlGive(r, 0.1, 0); ok(r.bag.saw === 50 && r.bag.bolt === 5, 'a bag underfoot has some for them too', JSON.stringify(r.bag)); X.rlGive(r, 9, 0); ok(r.bag.saw === 500 && r.bag.bolt === 50, 'and never more than that');
        [r, m] = make(); X.rlDo(m, r, ['open']); l = heap(m, r, [['gun', 'saw', 60], ['gun', 'rifle', 30], ['gun', 'bolt', 5]]); ['saw', 'rifle'].forEach(a => X.rlDo(m, r, ['take', l.id, 'gun', a])); ok(r.arms.join() === 'smg,pistol,saw,rifle' && r.arm === 'rifle', 'three long guns and a sidearm', r.arms.join()); X.rgTake(r, 'saw'); X.rlDo(m, r, ['take', l.id, 'gun', 'bolt']); ok(r.arms.join() === 'smg,pistol,bolt,rifle' && r.arm === 'bolt' && JSON.stringify(l.goods) === '[["gun","saw",60]]', 'a fourth takes the place of the one in your hands, which lies there now', r.arms.join() + ' ' + JSON.stringify(l.goods)); X.rlDo(m, r, ['take', l.id, 'gun', 'saw', undefined, 0]); ok(r.arms.join() === 'saw,pistol,bolt,rifle' && l.goods[0][1] === 'smg', 'or of the one you say', r.arms.join()); { const [q, M] = make(); X.rlDo(M, q, ['open']); const h = heap(M, q, [['gun', 'saw', 9]]); X.rlDo(M, q, ['take', h.id, 'gun', 'saw', undefined, 0]); ok(q.arms.join() === 'saw,pistol' && h.goods[0][1] === 'smg', 'even while there is a free place', q.arms.join()); }
        r.bag.saw = 120; r.ammo = 40; X.rlDo(m, r, ['drop', 'gun', 'saw']); ok(!r.arms.includes('saw') && r.arm !== 'saw' && r.bag.saw === 120 && l.goods.some(q => q[1] === 'saw' && q[2] === 40), 'dropped with what was in it, the rest stays in the bag', JSON.stringify(l.goods)); X.rlDo(m, r, ['take', l.id, 'gun', 'saw']); ok(r.arm === 'saw' && r.ammo === 40 && r.bag.saw === 120, 'picked up again it is as it was'); run(r, 0.6); ok(r.gun.name === 'M249' && r.gun.mag === 100 && Number.isFinite(r.ammo), 'and it shoots');
        X.rlDo(m, r, ['drop', 'ammo', 'saw', 50]); ok(r.bag.saw === 70 && l.goods.some(q => q[0] === 'ammo' && q[2] === 50), 'part of a stack'); X.rlDo(m, r, ['all']); ok(r.bag.saw === 120 && l.goods.every(q => q[0] === 'gun'), 'everything but the guns with one key'); X.rlDo(m, r, ['take', l.id, 'gun', 'eagle']); ok(!r.arms.includes('eagle'), 'what does not lie there cannot be taken'); l.goods.push(['gun', 'eagle', 7]); X.rlDo(m, r, ['take', l.id, 'gun', 'eagle']); ok(r.arms.includes('eagle') && !r.arms.includes('pistol') && l.goods.some(q => q[1] === 'pistol'), 'one sidearm: the other lies there', r.arms.join());
        [r, m] = make(); X.rlDo(m, r, ['open']); X.rlDo(m, r, ['drop', 'gun', 'pistol']); X.rlDo(m, r, ['drop', 'gun', 'smg']); ok(r.arms.join() === 'smg' && m.loot.length === 1, 'the last gun stays', r.arms.join()); r.x += 5; X.rlDo(m, r, ['take', m.loot[0].id, 'gun', 'pistol']); ok(r.arms.length === 1, 'out of reach'); X.rlDo(m, r, ['shut']); ok(!X.rlDo(m, r, ['all']), 'shut, nothing goes');
        [r, m] = make(); r.arms.push('bolt', 'saw'); r.bag.bolt = r.bag.saw = 0; r.hand = ['shotgun', 'heart', 'feed']; const n = m.loot.length; X.rlDo(m, r, ['card', 0]); ok(r.arm === 'shotgun' && r.arms.length === 4 && m.loot.length === n + 1 && !r.hand, 'a gun you are given while your hands are full: the old one lies before you', r.arms.join() + ' ' + JSON.stringify(m.loot.map(l => l.goods)));
        { let k = 7; const p = X.rgNew('more', 'horde', () => (k = (k * 48271) % 2147483647) / 2147483647, 'town'); p.hip = 'eagle'; p.count = 0; X.rgStep(p, 0.01, {}); ok(p.arms.join() === 'smg,eagle' && p.bag.eagle === 28, 'the sidearm you chose', p.arms.join()); }
        // Online: the server decides, both tabs see the same.
        const W = await world({ seed: 6 }), tabs = ['Ali', 'Bea'].map(n => W.tab(n, { ms: 60, jitter: 10 })); for (const t of tabs) await W.join(t); tabs[0].rnHost(2, 'squad', 'town'); await W.until(() => tabs[0].rnState().table && tabs[1].rnState().tables.length); tabs[1].rnJoin(tabs[1].rnState().tables[0].id); await W.until(() => tabs[0].rnState().table.seats.length === 2); tabs[0].rnBegin(); await W.until(() => tabs.every(t => t.rnRun())); tabs.forEach(t => { t.play = dt => { t.rnFrame(dt, {}); const p = t.rnRun(); if (p) p.ev.length = 0; }; }); await W.run(1);
        const T = [...W.s.state.range.values()][0], M = T.m, [A, B] = tabs, a = T.seats[0].p, b = T.seats[1].p; M.calm = 9; M.foes.length = 0; Object.assign(b, { x: a.x + 0.6, y: a.y }); const h = X.rlLay(M, 'pile', a.x + 0.3, a.y, { goods: [['gun', 'saw', 80]] }); A.rnAsk(['open']); B.rnAsk(['open']); await W.run(0.5); ok(JSON.stringify(A.rnNet.run.near) === JSON.stringify([[h.id, 'pile', [['gun', 'saw', 80]]]]) && JSON.stringify(B.rnNet.run.near) === JSON.stringify(A.rnNet.run.near), 'both see what lies there', JSON.stringify(A.rnNet.run.near)); A.rnAsk(['take', h.id, 'gun', 'saw']); B.rnAsk(['take', h.id, 'gun', 'saw']); await W.run(0.7);
        const has = [A, B].filter(t => t.rnRun().arms.includes('saw')); ok(has.length === 1 && a.arms.includes('saw') !== b.arms.includes('saw') && has[0].rnRun().arm === 'saw' && has[0].rnRun().ammo === 80, 'one gun, two hands: one has it, in his tab as on the server', [a.arms, b.arms, a.arm, b.arm, a.ammo, b.ammo, ...[A, B].map(t => t.rnRun().arms + '/' + t.rnRun().arm + '/' + t.rnRun().ammo)].join(' | ')); has[0].rnAsk(['drop', 'gun', 'saw']); await W.run(0.6); ok([a, b].every(p => !p.arms.includes('saw')) && [A, B].every(t => !t.rnRun().arms.includes('saw')) && [A, B].every(t => t.rnRun().match.loot.some(l => (l.guns || []).includes('saw'))), 'dropped, it lies there for both');
        const was = JSON.stringify([a.arms, a.bag]); [['take'], ['take', h.id, 'gun', ''], ['take', h.id, 'gun', 'constructor'], ['drop', 'gun', 'smg', -4], ['drop', 'ammo', 'smg', 1.5], ['constructor'], ['all', 1], 'open', null, ['card', 9], ['drop', 'x', 'smg'], { 0: 'all' }].forEach(op => A.rnAsk(op)); await W.run(0.5); ok(T.live && JSON.stringify([a.arms, a.bag]) === was, 'nonsense changes nothing'); ok(!(await agree(W, A)) && !(await agree(W, B)), 'the tabs are as the server has them'); await W.close();
    },
    // Ammunition: what a bag holds, who leaves some, the box after a wave and who comes for it; then online: every tab has the bags and what lies about as the server has them.
    async supplies() {
        const X = require('../aim-dev/rules')(['rlLay', 'rlCache', 'rlAir', 'rlGive', 'rlPick', 'rlNeed', 'rlTake', 'rmFoe', 'rmKill', 'rmWave', 'rmClear', 'RG_GUNS', 'RL_KINDS', 'rgStep']), make = place => { let s = 11; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, r = X.rgNew('more', 'horde', rnd, place); r.count = 0; X.rgStep(r, 0.01, {}); return [r, r.match]; }, run = (r, s, inp = {}) => { for (let t = 0; t < s && !r.over; t += 1 / 60) { r.hp = r.most; X.rgStep(r, 1 / 60, inp); } }, told = (r, k) => r.ev.filter(e => e.k === k), empty = m => { m.foes.length = 0; m.due = 0; m.brutes = m.bosses = 0; };
        let [r, m] = make('town'); ok(r.bag.smg === 150 && r.bag.pistol === 45 && r.nades.n === 3 && r.nades.most === 8, 'you begin with part of it', JSON.stringify(r.bag)); X.rlGive(r, 5, 50); ok(r.bag.smg === 400 && r.bag.pistol === 150 && r.nades.n === 8, 'a bag holds 400 and 150, and eight grenades', JSON.stringify(r.bag)); ok(X.rlGive(r, 1, 1) === null, 'full is full');
        m.foes.length = 0; m.due = 9; m.next = 1e9; r.bag.smg = 0; r.ammo = 0; r.bag.pistol = 0; r.mags.pistol = 7; run(r, 0.6, { fire: true }); ok(r.arm === 'pistol' && told(r, 'dry').length > 0, 'the gun is empty and so is the bag: the next one', r.arm); r.ammo = 0; run(r, 0.6, { trig: true }); ok(told(r, 'dry').some(e => e.all) && !r.reload, 'nothing left at all: only a click');
        const here = kind => { m.loot.length = 0; return X.rlLay(m, kind, r.x, r.y); }; here('bag'); run(r, 0.1); ok(r.bag.smg > 0 && !m.loot.length, 'a bag is picked up by walking over it', r.bag.smg); here('cache'); const had = r.bag.smg; run(r, 1); ok(r.bag.smg === had, 'a box is not'); X.rlDo(m, r, ['open']); X.rlDo(m, r, ['all']); ok(r.bag.smg > had && m.loot[0].open && m.loot[0].lit === 0, 'opened and emptied, its flare goes out', [r.bag.smg, had, JSON.stringify(m.loot[0].goods)].join());
        // An officer in helmet and vest: one round of the .50 to the head or the body.
        for (const where of [2, 1]) { const Y = require('../aim-dev/rules')(['rmHit', 'rmFoe', 'RM_PARTS', 'RG_GUNS', 'rgStep']), p = Y.rgNew('more', 'horde', (s => () => (s = (s * 48271) % 2147483647) / 2147483647)(11), 'town'); p.count = 0; Y.rgStep(p, 0.01, {}); const M = p.match, b = Y.rmFoe(M, 'officer', p.x, p.y + 8, 0); M.wave = 12; b.look = Object.assign({}, b); p.arm = 'lynx'; p.gun = Y.RG_GUNS.lynx; p.shots = 1; Y.rmHit(p, M, { b, part: Y.RM_PARTS.find(q => q[4] === where), t: 8, p: [b.x, b.y, 1.2], rest: [0, 0, 0] }, [0, 1, 0], 'lynx'); ok(!!b.fall, 'the .50 goes through his ' + (where > 1 ? 'helmet' : 'vest')); }
        { const l = here('cache'); m.foes.length = 0; for (let i = 0; i < 700; i++) { m.next = 1e9; run(r, 1); } ok(m.loot.includes(l), 'a box nobody has emptied stays'); for (const place of X.RH_PLACES) { const [, m] = make(place), n = m.w.caches.length + m.w.drops.length; m.loot.length = 0; for (let i = 0; i < n; i++) { X.rlCache(m); X.rlAir(m); } ok(m.loot.length === n && new Set(m.loot.map(l => l.x + ',' + l.y)).size === n, place + ': each in a place of its own, none takes another’s', m.loot.length + ' of ' + n); } here('sack').x -= 12; run(r, 61); ok(!m.loot.length, 'what the dead leave goes within a minute'); }
        m.loot.length = 0; const boss = X.rmFoe(m, 'brute', 20, 15, 0); boss.look = Object.assign({}, boss); X.rmKill(r, m, boss, [0, 1, 0], 0, false, false); ok(m.loot.some(l => l.kind === 'sack'), 'the brute leaves some');
        for (const place of X.RH_PLACES) { [r, m] = make(place); let bad = 0, near = 0; for (let i = 0; i < 60; i++) { const q = X.rlPick(m, m.w.caches, 9, true); if (!q || Math.abs(m.w.top(q[0], q[1])) > 0.1) bad++; if (Math.hypot(q[0] - r.x, q[1] - r.y) < 9) near++; } ok(!bad && !near && m.w.drops.every(q => Math.abs(m.w.top(q[0], q[1])) < 0.1), place + ': boxes stand on free ground, not beside you', [bad, near].join()); }
        // The wave is over: a box, its flare; some of the next wave come early to it, and count.
        [r, m] = make('town'); m.wave = 5; m.calm = 0; empty(m); run(r, 0.1); ok(m.calm > 0 && m.loot.some(l => l.kind === 'cache' && l.lit > 0) && told(r, 'cache').length === 1, 'after a wave a box with a flare'); run(r, 11); const early = m.early, box = m.loot.find(l => l.kind === 'cache'); ok(early > 0 && early <= 3 && m.foes.every(b => b.lure === box.id), 'some come to it before the next wave', early); run(r, 3); ok(m.wave === 6 && m.all === m.due + m.foes.filter(b => !b.fall).length, 'and are part of that', [m.wave, m.all, m.due, m.foes.length].join());
        // One that is called goes there and waits; when you come near, it is yours.
        [r, m] = make('town'); m.foes.length = 0; m.due = 9; m.next = 1e9; m.loot.length = 0; Object.assign(r, { x: 38, y: 13 }); const l = X.rlLay(m, 'cache', 19.2, 20.2), b = X.rmFoe(m, 'walker', 12.4, 22.4, 0); b.lure = l.id; run(r, 14); ok(b.lure === l.id && Math.hypot(b.x - l.x, b.y - l.y) < 2.6, 'it stands round the flare', [b.x.toFixed(1), b.y.toFixed(1)].join()); Object.assign(r, { x: 15.4, y: 20.4 }); run(r, 1); ok(!b.lure, 'until you come near');
        for (const place of ['town', 'isle']) {
            const W = await world({ seed: 4 }), tabs = ['Ali', 'Bea'].map(n => W.tab(n, { ms: 60, jitter: 10 })); for (const t of tabs) await W.join(t); tabs[0].rnHost(2, 'squad', place); await W.until(() => tabs[0].rnState().table && tabs[1].rnState().tables.length); tabs[1].rnJoin(tabs[1].rnState().tables[0].id); await W.until(() => tabs[1].rnState().table); await start(W, tabs); tabs.forEach((t, i) => bot(t, i + 41, 'good', { near: 9 })); const T = W.table(), past = new Map(), row = l => [l.id, l.kind, Math.round(l.x * 100), Math.round(l.y * 100), l.who, l.open ? 1 : 0, l.lit > 0 ? 1 : 0].join(); let all = 0, odd = 0;
            await W.run(70, () => !T.live, () => { if (!T.live) return; if (!past.has(T.k)) { past.set(T.k, T.m.loot.map(row).join(';')); past.delete(T.k - 300); } tabs.forEach(t => { const R = t.rnNet.run; if (!R || !R.snaps.length || !past.has(R.snaps[0].k)) return; all++; if (R.m.loot.map(row).join(';') !== past.get(R.snaps[0].k)) odd++; }); }); ok(all > 3000 && !odd, place + ': what lies about is the same in every picture of every tab', odd + ' of ' + all + ' are not');
            tabs.forEach(t => { t.play = dt => { t.rnFrame(dt, {}); const p = t.rnRun(); if (p) p.ev.length = 0; }; }); await W.run(0.7); if (T.live) tabs.forEach(t => { const s = t.rnNet.run.sim, p = T.m.players[s.seat], v = p => JSON.stringify([p.bag, p.ammo, p.nades, p.mags]); ok(v(s) === v(p), place + ': ' + t.name + ' has the same in his bag', v(s) + ' ' + v(p)); }); await W.close();
        }
    },
};

// For others: tab and bot in real time (aim-dev/squad-local.js), the rest for a look into something.
module.exports = { tab, bot, world, open, start, same, agree, bill, raw, ok, count: () => [passes, fails] };
if (require.main === module) (async () => {
    const [part, ...args] = process.argv.slice(2), names = part && PARTS[part] ? (part === 'squad' ? [part] : process.argv.slice(2).filter(a => PARTS[a])) : part ? [] : Object.keys(PARTS).filter(k => k !== 'squad');
    for (const k of names) { console.log(k); try { await PARTS[k](...args); } catch (e) { ok(false, k + ' ran', e.stack); } }
    console.log('\n' + passes + ' passed, ' + fails + ' failed'); process.exit(fails ? 1 : 0);
})();
