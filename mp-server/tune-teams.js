// Team Deathmatch on its rules alone, no network, a game in a second or two: for its numbers.
//
//   "/c/Program Files/nodejs/node.exe" mp-server/tune-teams.js 2 3 8 fair good [seed]   # 8 games, 2 against 3, and how good each side's bots are
//   … tune-teams.js guns [tries]     # each gun at each distance, on one who strafes: s to the end of him (and how many shots hit); the shotgun: how often one blast does it / shots
const { performance } = require('perf_hooks'), { mind } = require('./bots-teams');
const X = require('../aim-dev/rules')(['rmWays', 'rmClear', 'rgEye', 'rvBody', 'rvArm', 'RV_GUNS', 'RG_GUNS', 'rgDir', 'rnPress', 'RG_HIPS', 'rlNeed', 'rlHigh', 'rlHad', 'RL_KINDS', 'rgRounds']), mid = l => l.slice().sort((a, b) => a - b)[l.length >> 1], pc = (a, b) => (100 * a / Math.max(1, b)).toFixed(1) + '%';
if (!X.rnRules('teams')) { console.log('No yard on this disk (aim-dev/range-yard.js), so nothing to tune.'); process.exit(0); }

// Other numbers for a try: GUNS='{"rifle":{"k":0.47}}' node …
Object.entries(JSON.parse(process.env.GUNS || '{}')).forEach(([g, v]) => Object.assign(X.RV_GUNS[g], v));

// ── Games ──
function games(R = 2, L = 2, n = 4, sr = 'fair', sb = sr, first = 1) {
    const all = { len: [], win: { red: 0, blue: 0, none: 0 }, score: [], kills: 0, guns: {}, soon: 0, near: 0, sight: 0, backs: 0, ttk: {}, dist: [], heads: 0, own: 0, bad: 0, pace: [], stuck: [], worth: {} }, t0 = performance.now();
    for (let i = 0; i < +n; i++) one(+first + i);
    function one(seed) {
        let s = seed * 7919 % 2147483647 || 1; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647, w = X.rgNew('more', 'teams').w, m = X.rvNew(w, rnd), P = [], seat = i => P.find(p => p.seat === i);
        const add = (side, seat, skill) => { const p = X.rgNew('more', 'teams'); p.w = w; p.phase = 'run'; X.rvJoin(m, p, seat, side); p.think = mind(X, () => ({ p, m }), seed * 31 + seat, skill); p.n = 0; p.sum = 0; p.first = new Map(); P.push(p); };
        for (let i = 0; i < +R; i++) add('red', i, sr); for (let i = 0; i < +L; i++) add('blue', 4 + i, sb);
        for (let T = 0; T < 700 && !m.over; T += 1 / 60) {
            for (const p of P) { const inp = p.think(1 / 60); X.rnStep(p, X.rnPress(inp, p.yaw, p.pitch), seed, ++p.n); const v = Math.hypot(p.vx, p.vy); p.sum += v; p.held = (inp.f || inp.s) && p.state === 'up' && !p.wait && v < 0.3 ? (p.held || 0) + 1 / 60 : 0; if (p.held > 2) { all.stuck.push(p.x.toFixed(1) + ',' + p.y.toFixed(1)); p.held = -99; } }
            X.rvStep(m, 1 / 60); if (!m.over) X.rxWorld(m, 1 / 60);
            for (const p of P) {
                for (const e of p.ev) {
                    if (e.k === 'shot' || e.k === 'step') P.forEach(o => { if (o !== p) o.think.hear(p.seat, e.k); });
                    if (e.k === 'struck' && e.by >= 0) { const f = p.first.get(e.by); if (!f || T - f.last > 1.2) p.first.set(e.by, { t: T, last: T, n: 1 }); else { f.last = T; f.n++; } }
                    if (e.k === 'back' && e.seat === p.seat) { all.backs++; p.backAt = T; if (P.some(o => o.side !== p.side && o.state === 'up' && [0.7, 1.55].some(h => X.rmClear(w, [o.x, o.y, X.rgEye(o)], [p.x, p.y, h])))) all.sight++; }
                    if (e.k === 'died') {
                        const since = p.backAt === undefined ? 99 : T - p.backAt, f = p.first.get(e.by), k = seat(e.by); if (since < 2) all.soon++; if (since < 4) all.near++;
                        if (e.by < 0) all.own++; else if (f) { const d = Math.hypot(k.x - p.x, k.y - p.y); all.dist.push(d); (all.ttk[e.gun] = all.ttk[e.gun] || []).push([T - f.t, d, f.n]); } p.first.clear();
                    }
                    if (e.k === 'kill' && e.who === p.seat) { all.kills++; all.guns[e.gun] = (all.guns[e.gun] || 0) + 1; if (e.head) all.heads++; const k = seat(e.by), W = g => all.worth[g] = all.worth[g] || [0, 0]; if (k) W(k.arms[0])[0]++; W(p.arms[0])[1]++; }
                }
                p.ev.length = 0; if (![p.x, p.y, p.z, p.hp].every(Number.isFinite)) all.bad++;
            }
        }
        all.len.push(m.t); all.win[m.win || 'none']++; all.score.push(m.score.red + ':' + m.score.blue); all.pace.push(...P.map(p => p.sum / p.n));
    }
    console.log(R + 'v' + L + ' ' + sr + '/' + sb + ': ' + n + ' games, middle ' + (mid(all.len) / 60).toFixed(1) + ' min (' + all.len.map(v => (v / 60).toFixed(1)).join(' ') + '), won ' + JSON.stringify(all.win) + ', ' + all.score.join(' ') + ' · ' + ((performance.now() - t0) / 1000).toFixed(0) + ' s');
    console.log('  kills ' + all.kills + ' by ' + Object.entries(all.guns).map(([k, v]) => k + ' ' + v).join(', ') + ', heads ' + pc(all.heads, all.kills) + ', by own hand ' + all.own + '; back ' + all.backs + ' times, in sight of somebody ' + pc(all.sight, all.backs) + ', dead within 2 s ' + pc(all.soon, all.backs) + ', within 4 s ' + pc(all.near, all.backs) + '; from ' + mid(all.dist).toFixed(1) + ' m in the middle; pace ' + mid(all.pace).toFixed(1) + ' m/s; stuck for 2 s ' + all.stuck.length + ' times' + (all.stuck.length ? ' (' + all.stuck.slice(0, 5).join(' ') + ')' : '') + '; kills for each death with ' + Object.entries(all.worth).sort().map(([g, [k, d]]) => g + ' ' + (k / Math.max(1, d)).toFixed(2)).join(', ') + (all.bad ? ' NOT NUMBERS ' + all.bad : ''));
    console.log('  from the first hit to the end, s: ' + Object.entries(all.ttk).map(([k, l]) => k + ' ' + mid(l.map(q => q[0])).toFixed(2) + ' (' + mid(l.map(q => q[2])) + ' hits, ' + mid(l.map(q => q[1])).toFixed(0) + ' m)').join(' · '));
}

// ── Guns ──
// A hand that aims at the chest, or the head, is off by some degrees and holds most of the kick down.
function duel(w, gun, d, o) {
    const m = X.rvNew(w, Math.random), A = X.rgNew('more', 'teams'), B = X.rgNew('more', 'teams'), seed = Math.floor(Math.random() * 1e9), e = [0, 0]; [A, B].forEach((p, i) => { p.w = w; p.phase = 'run'; X.rvJoin(m, p, i ? 4 : 0, i ? 'blue' : 'red'); p.wait = 0; }); m.calm = 0; A.pick = gun; X.rvArm(A);
    Object.assign(A, { x: 5, y: 15, yaw: Math.PI / 2, n: 0, safe: 0, cool: 0 }); Object.assign(B, { x: 5 + d, y: 15, yaw: -Math.PI / 2, n: 0, safe: 0 }); if (o.ads) A.ads = 1; let t0 = -1, shots = 0, hits = 0;
    for (let t = 0; t < 6; t += 1 / 60) {
        const q = X.rvBody(B).find(p => p[7] === (o.head ? 2 : 1)), g = [0, 1, 2].map(i => (q[i] + q[i + 3]) / 2), v = [g[0] - A.x, g[1] - A.y, g[2] - X.rgEye(A)], l = Math.hypot(...v), s = A.shots; e.forEach((x, i) => { e[i] = x * 0.95 + (Math.random() - 0.5) * 0.62 * o.off * Math.PI / 180 * 1.1; });
        A.yaw = Math.atan2(v[0], v[1]) + e[0]; A.pitch = Math.asin(v[2] / l) + 0.7 * e[1]; X.rnStep(B, X.rnPress({ f: 0, s: Math.floor(t / 0.7) % 2 ? 1 : -1 }, B.yaw, 0), seed + 5, ++B.n);
        X.rnStep(A, X.rnPress({ ads: o.ads, fire: A.gun.auto, trig: !A.cool && !A.reload && (!X.RG_HIPS.includes(gun) || Math.random() < 0.35) }, A.yaw, A.pitch), seed, ++A.n); if (A.shots > s) { if (t0 < 0) t0 = t; shots++; if (A.landed === A.shots) hits++; } X.rvStep(m, 1 / 60); A.ev.length = B.ev.length = 0; if (B.state === 'dead') return [t - t0, shots, hits / shots];
    }
    return [9, shots, hits / Math.max(1, shots)];
}
function guns(n = 160) {
    const w = X.rgNew('more', 'teams').w; w.solids = []; w.things = []; const sights = { ads: true, off: 1 };
    for (const [name, gun, o] of [['smg, sights', 'smg', sights], ['smg, hip', 'smg', { off: 1 }], ['rifle, sights', 'rifle', sights], ['rifle, hip', 'rifle', { off: 1 }], ['rifle, heads', 'rifle', { ads: true, off: 0.6, head: true }], ['pistol, sights', 'pistol', sights], ['eagle, sights', 'eagle', sights], ['eagle, heads', 'eagle', { ads: true, off: 0.6, head: true }], ['shotgun, sights', 'shotgun', { ads: true, off: 0.7 }], ['shotgun, hip', 'shotgun', { off: 0.7 }]])
        console.log(name.padEnd(16), [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 28].map(d => { const l = Array.from({ length: +n }, () => duel(w, gun, d, o)); return d + ' m ' + (gun === 'shotgun' ? pc(l.filter(q => q[1] === 1 && q[0] < 9).length, +n) + '/' + mid(l.map(q => q[1])) : mid(l.map(q => q[0])).toFixed(2) + ' (' + pc(l.reduce((s, q) => s + q[2], 0), +n) + ')'); }).join(' · '));
}
const [what, ...rest] = process.argv.slice(2); if (what === 'guns') guns(...rest); else games(...(what ? [what, ...rest] : []));
