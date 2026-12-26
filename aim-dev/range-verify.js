// The shooting range, checked without a browser: the courses, the rules, what a run is worth, the sounds, its file (ATCRange.js) and
// the host's wiring.   "C:/Program Files/nodejs/node.exe" aim-dev/range-verify.js        (host-run.js plays it for real)
const fs = require('fs'), path = require('path'), load = require('./load');
const games = require('../tools/games'), { TARGET, trim } = games, { play, route, clear, SKILLS, R } = require('./range-bot');
let pass = 0, fail = 0;
const ok = (name, c, d) => { if (c) pass++; else { fail++; console.log('  ✗ ' + name + (d === undefined ? '' : ' — ' + JSON.stringify(d))); } }, sec = t => console.log('── ' + t);
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e, DT = 1 / 60, seq = (...v) => () => (v.length > 1 ? v.shift() : v[0]);

sec('the courses');
for (const id of Object.keys(R.RG_COURSES)) {
    const C = R.RG_COURSES[id], w = R.rgWorld(C.map), zones = [...new Set(w.targets.map(t => t.zone))].sort((a, b) => a - b), t = w.targets.filter(q => !q.no);
    ok(id + ': a start, a finish and targets', C.map.join('').split('S').length === 2 && w.finish.length > 0 && t.length > 8, t.length);
    ok(id + ': every zone but the first is called by some floor, and every call has targets', zones.every(z => z === 0 || w.call[z]) && Object.keys(w.call).every(z => zones.includes(+z)), [zones, Object.keys(w.call)]);
    // On foot from the start to each call in turn, then to the finish.
    let at = w.start; const legs = Object.keys(w.call).map(Number).sort((a, b) => a - b).map(z => w.call[z]).concat([w.finish]).map(cells => { const d = route(w, cells)(at[0], at[1])[0]; at = [cells[cells.length >> 1][0] + 0.5, cells[cells.length >> 1][1] + 0.5]; return d; });
    ok(id + ': each call can be walked to from the last, and the finish from there', legs.every(isFinite), legs);
    ok(id + ': nothing stands inside something else', w.targets.every(q => clear(w, q.x0, q.y0, 0.2)) && clear(w, w.start[0], w.start[1], R.RG_BODY), w.targets.filter(q => !clear(w, q.x0, q.y0, 0.2)).map(q => [q.x0, q.y0]));
    const sees = (q, x, y) => { const d = [q.x - x, q.y - y, q.z + 0.7 - R.RG_EYE], l = Math.hypot(...d); return R.rgCast(w, [x, y, R.RG_EYE], d.map(v => v / l)).d > l - 0.1; }, hid = t.filter(q => !(w.call[q.zone] || [[w.start[0] - 0.5, w.start[1] - 0.5]]).some(([x, y]) => sees(q, x + 0.5, y + 0.5)));
    ok(id + ': targets are in sight from the floor that calls them (the Depot hides one)', hid.length <= (id === 'depot' ? 1 : 0), hid.map(q => [q.zone + 1, q.x, q.y]));
    const far = w.targets.map(q => Math.min(...(w.call[q.zone] || [[w.start[0] - 0.5, w.start[1] - 0.5]]).map(([x, y]) => Math.hypot(q.x - x - 0.5, q.y - y - 0.5)))); ok(id + ': none comes up in your face', Math.min(...far) >= R.RG_ROOM, far.map((d, i) => [w.targets[i].zone + 1, +d.toFixed(1)]).filter(q => q[1] < R.RG_ROOM));
    ok(id + ': gold, silver, bronze in that order', C.par[0] < C.par[1] && C.par[1] < C.par[2]);
}

sec('the picture');
for (const [id, map] of Object.entries(R.RG_COURSES).map(([k, c]) => [k, c.map]).concat([['line', R.RG_HALL], ['long', R.RG_LONG.map]])) {
    const w = R.rgWorld(map); if (id === 'long') w.signs = R.RG_LONG.far; const B = R.rgBuild(w), marks = R.rgMarks(w);
    ok(id + ': the hall fits its light map, and its lamps the shader', B.used <= R.RG_ATLAS && B.lamps.length > 5 && B.lamps.length < R.RGL_LAMPS, [B.used, B.lamps.length]);
    ok(id + ': every corner is a number, inside the hall', B.out.every(Number.isFinite) && marks.every(Number.isFinite) && marks.length % 21 === 0 && B.out.length % 33 === 0, [B.out.length % 33, marks.length % 21]);
}
for (const g of Object.keys(R.RG_GUNS).concat('boltw')) { const m = R.rgGunMesh(g); ok(g + ': a mesh of whole triangles, its normals a length the shader knows', m.length % 21 === 0 && m.every(Number.isFinite) && Array.from({ length: m.length / 7 }, (_, i) => Math.hypot(m[i * 7 + 3], m[i * 7 + 4], m[i * 7 + 5])).every(l => [1, 2, 3, 4, 5, 6].some(k => near(l, k, 0.02)))); }

// Your watch is to be seen with every gun but the machine gun and the sniper rifles, held and aimed: its face in the picture (8 by 5), turned to you, not hidden by the gun.
for (const g of ['pistol', 'eagle', 'smg', 'rifle', 'shotgun']) {
    const H = R.RG_HOLD[g], m = R.rgGunMesh(g), w = m.wide, spot = (o, r, up) => { const G = { o, r, up }, P = R.rglSeen(R.rglReach(R.rglStill(), m, G), G), all = []; for (let j = 0; j < m.all.length; j += w) { const code = m.all[j + 9], part = Math.floor(code % 256 / 32), tri = code % 32; if (part === 4 || part === 7) continue; const at = (i, q, d) => [0, 1, 2].map(k => P[i + k * 4] * q[0] + P[i + k * 4 + 1] * q[1] + P[i + k * 4 + 2] * q[2] + d * P[i + k * 4 + 3]), i = part * 12 + (code >= 256 * 32 ? 60 : 0); all.push([tri === R.RG_STUFF.dial, at(i, [...m.all.slice(j, j + 3)], 1), at(i, [...m.all.slice(j + 3, j + 6)], 0), part]); } return all; };
    for (const [how, o, r, up] of [['held', H.hip, [0.02, -0.03, 0], 0], ['aimed', H.aim, [0, 0, 0], 1]]) {
        const all = spot(o, r, up), dial = all.filter(q => q[0]), mid = [0, 1, 2].map(k => dial.reduce((s, q) => s + q[1][k] / dial.length, 0)), n = dial.reduce((s, q) => s.map((v, k) => v + q[2][k]), [0, 0, 0]), l = Math.hypot(...mid), face = -(mid[0] * n[0] + mid[1] * n[1] + mid[2] * n[2]) / l / Math.hypot(...n), x = 0.8 * mid[0] / mid[1], z = 0.8 * mid[2] / mid[1];
        const over = all.filter(q => q[3] < 3 && q[1][1] > 0.05 && q[1][1] < mid[1] - 0.02 && Math.hypot(0.8 * q[1][0] / q[1][1] - x, 0.8 * q[1][2] / q[1][1] - z) < 0.012).length; ok(g + ', ' + how + ': you can read your watch', dial.length > 3 && Math.abs(x) < 0.78 && z > -0.49 && face > 0.4 && !over, { x: +x.toFixed(2), z: +z.toFixed(2), face: +face.toFixed(2), over });
    }
}
// Your left arm runs on into your hand, held, aimed and as the new magazine goes home: how far it turns at the wrist (degrees), and how far that shows on the screen.
for (const g of ['pistol', 'eagle', 'smg', 'rifle', 'shotgun', 'bolt', 'lynx']) {
    const H = R.RG_HOLD[g], L = R.RG_LOAD[g], m = R.rgGunMesh(g), rest = [0.02, -0.03, 0], dot = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0), by = (P, i, v) => [0, 1, 2].map(k => dot([...P.slice(i + k * 4, i + k * 4 + 3)], v)), deg = a => Math.abs(a) * 180 / Math.PI;
    for (const [how, part, o, r, up] of [['held', 3, H.hip, rest, 0], ['aimed', 3, H.aim, [0, 0, 0], 1], ...(L ? [['loading', 4, H.hip.map((v, i) => v + L.pose[i]), rest.map((v, i) => v + L.pose[3 + i]), 0]] : [])]) {
        const P = R.rglStill(), G = { o, r, up }, l = m.limbs.find(q => q.part === part), i = part * 12, j = i + 60; P.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], i); const E = R.rglSeen(R.rglReach(P, m, G), G), hand = by(E, i, l.line), arm = by(E, j, l.y), at = by(E, j, l.hub).map((v, k) => v + E[j + k * 4 + 3]);
        const flat = q => { const p = at.map((v, k) => v + q[k]); return [p[0] / p[1] - at[0] / at[1], p[2] / p[1] - at[2] / at[1]]; }, a = flat(hand.map(v => 0.08 * v)), b = flat(arm.map(v => -0.12 * v)).map(v => -v), bend = deg(Math.acos(Math.min(1, dot(hand, arm)))), seen = deg(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]));
        ok(g + ', ' + how + ': your forearm runs on into your hand', bend < (part === 4 ? 34 : 25) && seen < 15, { bend: Math.round(bend), seen: Math.round(seen) });
    }
}
// A sidearm's own sights: the tops of post and block on the line you aim along, nothing between them above it, the post narrower in the notch than the notch is.
for (const g of ['pistol', 'eagle']) { const m = R.rgGunBody(g).C.done(), at = (a, b, f = () => true) => { let z = -1; for (let i = 0; i < m.length; i += 7) if (m[i + 1] > a && m[i + 1] < b && f(m[i])) z = Math.max(z, m[i + 2]); return z; }, H = R.RG_HOLD[g].aim, z = -H[2], [post, back] = g === 'pistol' ? [0.0990, -0.0665] : [0.1325, -0.0835], half = (y, d) => { let w = 0; for (let i = 0; i < m.length; i += 7) if (Math.abs(m[i + 1] - y) < d && Math.abs(m[i + 2] - z) < 0.0012) w = Math.max(w, Math.abs(m[i])); return w; };
    ok(g + ': its sights stand on your line of sight, the post within the notch', near(at(post - 0.001, post + 0.006), z, 0.0006) && near(at(back - 0.001, back + 0.006), z, 0.0006) && at(back + 0.012, post - 0.004) < z - 0.002 && at(back - 0.001, back + 0.006, x => Math.abs(x) < 0.0029) < z - 0.003 && half(post, 0.003) / (H[1] + post) < 0.8 * 0.0030 / (H[1] + back), [at(post - 0.001, post + 0.006), at(back - 0.001, back + 0.006), at(back + 0.012, post - 0.004), half(post, 0.003)].map(v => +v.toFixed(4))); }
{ const A = R.RG_ACOG, H = R.RG_HOLD.rifle; ok('the rifle has its 4× scope, its glass straight before your eye, and no red dot', H.optic === A && A.power === 4 && H.aim[2] === -A.z && !H.dot && H.aim[1] + A.y > 0.045 && H.aim[1] + A.y < 0.09); ok('the sniper rifles zoom from 4× to 8×', R.RG_POWER.join() === '4,8' && ['bolt', 'lynx'].every(g => R.RG_HOLD[g].zoom >= 4 && R.RG_HOLD[g].zoom <= 8)); }

sec('the rules');
const start = (id, rnd) => { const r = R.rgNew(R.RG_COURSES[id] ? 'course' : id, id, rnd || (() => 0.5)); for (let i = 0; i < 400 && r.phase === 'ready'; i++) R.rgStep(r, DT, {}); return r; }, wait = (r, s, inp = {}) => { for (let t = 0; t < s; t += DT) R.rgStep(r, DT, inp); };
const face = (r, t, h) => { r.yaw = Math.atan2(t.x - r.x, t.y - r.y); r.pitch = Math.atan2(t.z + h - R.RG_EYE, Math.hypot(t.x - r.x, t.y - r.y)); r.bloom = 0; };
{
    const r = start('alley'); ok('three, two, one, go', r.phase === 'run' && r.ev.filter(e => e.k === 'count').length === 2 && r.ev.some(e => e.k === 'go')); wait(r, 0.5);
    const up = r.w.targets.filter(t => t.st === 'up'); ok('the first zone stands up; the next waits for you', up.length === 3 && up.every(t => t.zone === 0) && r.w.targets.some(t => t.st === 'down'), up.length);
    face(r, up[0], 1.02); ok('a head is a head', R.rgFire(r).head === true && r.heads === 1 && up[0].st === 'hit'); ok('…and the gun needs a moment', R.rgFire(r) === null); wait(r, 0.2);
    face(r, up[1], 0.4); const b = R.rgFire(r); ok('a body is a body', b.t === up[1] && !b.head && r.hits === 2 && r.heads === 1);
    wait(r, 0.2); r.yaw = Math.PI; r.pitch = 0; ok('a miss meets the wall behind', R.rgFire(r).kind === 'wall' && r.shots === 3 && r.hits === 2);
    r.ammo = 1; wait(r, 0.2); r.yaw = Math.PI; R.rgFire(r); wait(r, 0.2); ok('empty, it reloads by itself', r.reload > 0); wait(r, 1.4); ok('…to a full magazine', r.ammo === 15 && !r.reload);
    r.w.targets.forEach(t => { if (!t.no) t.st = 'hit'; }); r.clock = 20; r.heads = 4; r.nos = 0; ok('20 s with four heads is 18.00 s', R.rgResult(r).value === 18000);
    r.w.targets.find(t => !t.no).st = 'up'; r.nos = 1; const q = R.rgResult(r); ok('one left standing adds 3 s, a blue one 5 s, and the lines add up', q.value === 26000 && q.left === 1 && q.lines.map(l => parseFloat(l[1].replace('−', '-'))).reduce((a, v) => a + v, 0) === 26, q);
}
{
    const r = start('alley'), y = r.y; wait(r, 1, { f: 1, run: true }); const ran = r.y - y; wait(r, 3, { f: 1, run: true }); ok('running covers over 5 m in a second, and walls stop you', ran > 4.6 && r.w.solids.every(b => Math.hypot(r.x - Math.max(b.x0, Math.min(b.x1, r.x)), r.y - Math.max(b.y0, Math.min(b.y1, r.y))) > R.RG_BODY - 0.01), ran);
    const s = start('depot'); s.w.targets = []; s.yaw = Math.PI; wait(s, 1, { fire: true }); ok('the SMG keeps firing while held', s.shots >= 11 && s.shots <= 14, s.shots); const p = start('alley'); p.yaw = Math.PI; wait(p, 1, { fire: true }); ok('…the pistol does not', p.shots === 0);
}
ok('streaks pay half as much again each five, up to three times', [0, 4, 5, 10, 20, 40].map(v => R.rgMult(v)).join() === '1,1,1.5,2,3,3');
{
    const r = start('line', Math.random); wait(r, 3); const t = r.w.targets.find(q => q.st === 'up' && !q.no); face(r, t, 0.4); r.ads = 1; R.rgFire(r); const near10 = r.score; ok('the line pays more for the far ones', near10 === Math.round(10 * (1 + (t.y - r.y) / 25)), [near10, t.y - r.y]);
    r.score = 30; const blue = { id: 9, zone: 0, x: r.x, y: r.y + 8, x0: r.x, y0: r.y + 8, dir: Math.PI, z: 0.55, ph: 0, no: true, st: 'up', at: r.t, up: 1 }; r.w.targets = [blue]; r.cool = 0; face(r, blue, 0.4); R.rgFire(r); ok('a blue one takes 50, never below nothing', r.score === 0 && r.nos === 1 && r.streak === 0); wait(r, 60); ok('sixty seconds, then it is over', r.over && r.clock < 60.1, r.clock);
}
{
    const r = start('draw'); R.rgFire(r); ok('a shot before the board is a false start', r.fs === 1 && r.draw === 'early'); R.rgFire(r); wait(r, 0.2); R.rgFire(r); ok('…one at a time', r.fs === 1);
    for (let i = 0; i < 400 && r.draw !== 'go'; i++) R.rgStep(r, DT, {}); const t0 = r.t; R.rgStep(r, DT, {}); R.rgShown(r); wait(r, 0.3); const t = r.w.targets.find(q => q.st === 'up'); face(r, t, 0.4); r.t += 0.005; R.rgFire(r); ok('it is timed from the frame that showed the board', near(r.times[0], 1000 * (r.t - t0 - DT), 1), [r.times, r.t - t0]);
    const s = start('draw'); for (let i = 0; i < 900 && !s.over; i++) { if (s.draw === 'wait') { R.rgFire(s); wait(s, 0.1); } R.rgStep(s, DT, {}); } ok('the third false start ends it, with no time', s.over && s.fail && R.rgResult(s).fail && R.rgResult(s).medal === 0 && R.rgResult(s).value === 0);
}
ok('medals: at the par is enough, a hair over is not', ['alley', 'loop', 'depot'].every(id => R.RG_COURSES[id].par.every((p, i) => R.rgMedal(id, p * 1000) === 3 - i && R.rgMedal(id, p * 1000 + 1) === 2 - i)) && R.rgMedal('line', 3200) === 3 && R.rgMedal('line', 899) === 0 && R.rgMedal('draw', 520) === 3 && R.rgMedal('draw', 0) === 0);

sec('the dummies');
{
    const last = R.RG_DUMMY.length - 1; ok('each fits his board, feet on the floor, his head where the old boards had it', R.RG_DUMMY.every(({ head, body }) => head[1] + head[2] < 1.2 && body.every(l => [[l[0], l[1], l[4]], [l[2], l[3], l[5]]].every(([x, y, r]) => Math.abs(x) + r + R.RG_BACK < 0.45 && y - r > -0.6 && y + r + R.RG_BACK < 1.2))) && R.RG_DUMMY.slice(0, last).every(q => near(q.head[1], 1.02, 0.02)));
    ok('head, chest and legs count, the gap between his legs does not', R.RG_DUMMY.every((q, i) => R.rgZone(q.head[0], q.head[1], i) === 2 && R.rgZone(0, 0.5, i) === 1 && R.rgZone(q.body[q.body.length - 5][2], -0.3, i) === 1) && R.rgZone(0, -0.3, 0) === 0 && R.rgZone(0.4, 1.1, 0) === 0);
    const all = Object.values(R.RG_COURSES).flatMap(c => R.rgWorld(c.map).targets); ok('hands up: only and always who must not be shot', all.every(t => (R.RG_DUMMY[R.rgWho(t)].look === 'suit') === !!t.no) && new Set(all.map(R.rgWho)).size === R.RG_DUMMY.length);
    // The gun he holds is on one side only: a shot there counts on that side, as he is seen.
    const r = start('line'); r.w.targets = [1, -1].map((s, i) => ({ id: 1 / 7 + 4 * i / 7 + 1e-6, zone: 0, x: r.x + 3 * s, y: r.y + 8, x0: 0, y0: 0, dir: Math.PI, z: 0.55, ph: 0, st: 'up', at: r.t, up: 1 })); const hits = r.w.targets.map(t => [0.2, -0.2].map(u => { const d = [t.x + u - r.x, 8, t.z + 0.9 - R.RG_EYE], l = Math.hypot(...d); return R.rgTrace(r, [r.x, r.y, R.RG_EYE], d.map(v => v / l)).hit === t; }).join()); ok('left and right as you see him', r.w.targets.every(t => R.rgWho(t) === 1) && hits.every(h => h === 'true,false'), [r.w.targets.map(R.rgWho), hits]);
}

sec('on your feet');
{
    const away = (w, x, y) => Math.min(...w.solids.map(b => Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), y - Math.max(b.y0, Math.min(b.y1, y))))), kinds = r => r.ev.splice(0).map(e => e.k), press = (r, inp, s = 0.7, held = {}) => { R.rgStep(r, DT, Object.assign({}, held, inp)); wait(r, s, held); };
    const hop = fps => { const r = start('alley'); let top = 0, t = 0; R.rgStep(r, 1 / fps, { jump: true }); while (r.z > 0 && t < 2) { top = Math.max(top, r.z); t += 1 / fps; R.rgStep(r, 1 / fps, {}); } return [top, t]; }, slow = hop(30), fast = hop(144);
    ok('a jump: over half a metre, as high and as long at any frame rate', slow[0] > 0.5 && slow[0] < 0.6 && near(slow[0], fast[0], 0.01) && near(slow[1], fast[1], 0.04), [slow, fast]);
    { const r = start('alley'); R.rgStep(r, 0, { jump: true }); R.rgStep(r, DT, {}); ok('a frame of no time does not eat it', r.z > 0); wait(r, 0.4); R.rgStep(r, DT, { jump: true }); wait(r, 0.1); const early = r.z; wait(r, 0.2); ok('no second jump in the air; one pressed just before landing counts', early < 0.4 && kinds(r).filter(k => k === 'jump').length === 1, early); wait(r, 1); R.rgStep(r, DT, { jump: true }); wait(r, 0.55); R.rgStep(r, DT, { jump: true }); wait(r, 0.2); ok('…that one', r.z > 0.2, r.z); }
    // Everything low, from each side with room before and behind it; what is tall is only jumped at.
    const did = { vault: 0, jump: 0 }, tall = { vault: 0, jump: 0 }; let badly = 0;
    for (const id of Object.keys(R.RG_COURSES)) for (const b of R.rgWorld(R.RG_COURSES[id].map).solids) for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) for (const run of [0, 1]) {
        if (b.kind === 'wall') continue; const r = start(id), off = (dx ? b.x1 - b.x0 : b.y1 - b.y0) / 2 + 0.5 + 0.5 * run; r.x = (b.x0 + b.x1) / 2 - dx * off; r.y = (b.y0 + b.y1) / 2 - dy * off; if (!clear(r.w, r.x, r.y, 0.3) || r.w.at(Math.floor(r.x), Math.floor(r.y)) === ' ') continue;
        r.yaw = Math.atan2(dx, dy); if (run) { r.vx = dx * 5.8; r.vy = dy * 5.8; } R.rgStep(r, DT, { f: run, run: !!run, jump: true }); const how = r.act ? 'vault' : 'jump', side = () => (dx ? (r.x - (b.x0 + b.x1) / 2) * dx : (r.y - (b.y0 + b.y1) / 2) * dy); (b.h > 1.1 ? tall : did)[how]++;
        if (how === 'vault') { const T = r.act.T; wait(r, T + 0.02); if (side() < 0.3 || away(r.w, r.x, r.y) < 0.299 || r.z || T < 0.3 || T > 0.61) badly++; }
    }
    ok('Space goes over low walls, barrels and crates, standing or running, and lands clear in 0.3–0.6 s', did.vault > 150 && did.jump < 6 && badly === 0, [did, badly]); ok('…but not over two crates', tall.vault === 0 && tall.jump > 20, tall);
    { const r = start('alley'); r.w.solids = []; const y = r.y; press(r, { roll: true }); const one = r.y - y, run = start('alley'), roll = start('alley'); [run, roll].forEach(q => { q.w.solids = []; }); wait(run, 3, { f: 1, run: true }); wait(roll, 3, { f: 1, run: true, roll: true }); ok('a roll is two and a half metres, and never beats running', one > 2.3 && one < 2.9 && roll.y < run.y - 1, [one, roll.y, run.y]); }
    { const r = start('alley'); R.rgStep(r, DT, { roll: true }); r.cool = 0; ok('no shot in a roll, and your eyes go down', R.rgFire(r) === null && r.shots === 0 && (wait(r, 0.25), R.rgEye(r) < 0.8)); wait(r, 0.5); ok('…and up again', R.rgEye(r) === R.RG_EYE); }
    { const r = start('alley'); wait(r, 0.5); const t = r.w.targets.find(q => q.st === 'up' && !q.no); r.x = t.x; r.y = t.y - 1.6; r.yaw = 0; press(r, { melee: true }, 1.1); const far = t.st; r.y = t.y - 1.2; r.yaw = Math.PI; press(r, { melee: true }, 1.1); const back = t.st; r.yaw = 0; press(r, { melee: true }, 1.1);
      ok('a blow fells the board in reach and in front, no further', far === 'up' && back === 'up' && t.st === 'hit' && r.hits === 1, [far, back, t.st]); r.shots = 2; r.hits++; ok('…takes no ammunition and leaves the accuracy to the shots', r.ammo === 15 && R.rgResult(r).acc === 50, R.rgResult(r).acc);
      const u = r.w.targets.find(q => q.no); u.st = 'up'; u.up = 1; r.x = u.x; r.y = u.y - 1; press(r, { melee: true }, 1.1); ok('…and a blue one costs as ever', u.st === 'hit' && r.nos === 1); }
    { const r = start('alley'); r.w.solids = []; r.w.targets = []; kinds(r); let n = 0; for (let t = 0; t < 5; t += DT) { R.rgStep(r, DT, { melee: true }); n += kinds(r).filter(k => k === 'swing').length; } const cut = R.RG_BLOW[0] + R.RG_BLOW[3]; ok('the knife cannot be hammered: one slash a second, however often you press', n === Math.ceil(5 / cut) && cut >= 1, [n, cut]);
      wait(r, 1.1); R.rgStep(r, DT, { melee: true }); r.cool = 0; ok('…and no shot till the gun is back in both hands', R.rgFire(r) === null && (wait(r, 0.7), R.rgFire(r) === null) && (wait(r, 0.15), !!R.rgFire(r))); }
    { const r = start('alley'), b = r.w.solids.find(q => q.kind === 'low'); r.x = (b.x0 + b.x1) / 2; r.y = b.y0 - 0.5; r.yaw = 0; r.pitch = -0.9; kinds(r); R.rgStep(r, DT, { melee: true }); for (let i = 0; i < 20 && !r.ev.some(e => e.k === 'blow'); i++) R.rgStep(r, DT, {}); const e = r.ev.find(q => q.k === 'blow'); ok('…it cuts a wall where you look', !!e && e.on === 'low' && near(e.p[1], b.y0, 1e-6) && e.p[2] > 0.7 && e.p[2] < 1.05, e); }
    { const r = start('alley'); r.w.solids = []; wait(r, 0.4, { duck: true }); const eye = R.rgEye(r), tight = R.rgSpread(r); wait(r, 0.6, { duck: true, f: 1, run: true }); const v = Math.hypot(r.vx, r.vy); ok('C held: down behind a low wall, half as fast, no running, steadier', eye > 0.98 && eye < R.RG_LOW && v > 1.5 && v < 2.1 && !r.sprint && tight < 0.75 * r.gun.spread, [eye, v, tight]);
      wait(r, 0.5); ok('…let go, you are up', R.rgEye(r) > 1.6 && !r.low); wait(r, 0.4, { duck: true }); press(r, { jump: true }, 0.12, { duck: true }); ok('…you jump from it', r.z > 0.25); wait(r, 1, { duck: true }); ok('…and come down into it', r.z === 0 && r.low && R.rgEye(r) < 1.02); press(r, { roll: true }, 0.74, { duck: true }); ok('…and a roll ends in it', !r.act && R.rgEye(r) < 1.02, R.rgEye(r)); }
    { const r = start('alley'), b = r.w.solids.find(q => q.kind === 'low'); r.x = (b.x0 + b.x1) / 2; r.y = b.y0 - 0.6; r.pitch = 0; r.ads = 1; const over = R.rgFire(r).kind; wait(r, 0.5, { duck: true, ads: true }); r.pitch = 0; ok('crouched behind a low wall, the wall takes your shot', over !== 'low' && R.rgFire(r).kind === 'low', over); }
    { const r = start('line'); press(r, { jump: true, roll: true, melee: true }, 0.05, { duck: true }); ok('behind the booth your feet stay put', r.z === 0 && !r.act && !r.duck); }
    // An hour of nonsense: nobody leaves the course, or ends up in a wall.
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, lost = { out: 0, wall: 0, odd: 0, stuck: 0 };
    for (const id of Object.keys(R.RG_COURSES)) for (let g = 0; g < 14; g++) { const r = start(id); let f = 1, s = 0, long = 0, was = null; for (let i = 0; i < 2500 && !r.over; i++) {
        if (rnd() < 0.03) { f = Math.floor(rnd() * 3) - 1; s = Math.floor(rnd() * 3) - 1; } r.yaw += (rnd() - 0.5) * 0.3; const dt = [0.004, DT, 1 / 30, 0.05][Math.floor(rnd() * 4)]; R.rgStep(r, dt, { f, s, run: rnd() < 0.7, duck: rnd() < 0.2, jump: rnd() < 0.05, roll: rnd() < 0.04, melee: rnd() < 0.03, trig: rnd() < 0.05 }); r.ev.length = 0; long = r.act && r.act === was ? long + dt : 0; was = r.act;    // one move: a slash may run into a roll or a vault
        if (long > 1) lost.stuck++; if (![r.x, r.y, r.z, r.vx, r.vy, R.rgEye(r)].every(Number.isFinite) || r.z < 0 || R.rgEye(r) < 0.4) lost.odd++; if (r.act && r.act.k === 'vault') continue; if (r.w.at(Math.floor(r.x), Math.floor(r.y)) === ' ') lost.out++; if (away(r.w, r.x, r.y) < 0.294) lost.wall++;
    } }
    ok('random play never leaves a course, enters a wall or sticks in a move', Object.values(lost).every(v => v === 0), lost);
    // Along the walls or over things: every stage's floor has to be stepped on.
    const skip = []; for (const id of Object.keys(R.RG_COURSES)) { const r = start(id), w = r.w; for (const z of Object.keys(w.call).map(Number)) {
        const S = 8, key = p => p.map(v => Math.round(v * S)).join(), shut = p => R.RG_CALL.indexOf(R.rgFloor(w, ...p)) === z, seen = new Set([key(w.start)]), q = [w.start.slice()];
        for (let h = 0; h < q.length; h++) { const [x, y] = q[h]; if (R.rgFloor(w, x, y) === 'F') { skip.push(id + ' ' + (z + 1)); break; } const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a / S, y + b / S]).filter(p => clear(w, ...p, 0.296));
            if (h % 4 === 0) for (let k = 0; k < 8; k++) { r.x = x; r.y = y; const v = R.rgOver(r, [Math.sin(k * 0.7854), Math.cos(k * 0.7854)], 1.3); if (v && !Array.from({ length: 21 }, (_, i) => shut([x + (v.to[0] - x) * i / 20, y + (v.to[1] - y) * i / 20])).some(Boolean)) next.push(v.to); }
            for (const p of next) if (!shut(p) && w.at(...p.map(Math.floor)) !== ' ' && !seen.has(key(p))) { seen.add(key(p)); q.push(p); } } } }
    ok('no way past a stage without calling it', !skip.length, skip);
}

sec('the bag');
{
    const r = start('alley'); r.bag = { pistol: 20 }; r.ammo = 3; R.rgStep(r, DT, { reload: true }); wait(r, 1.3); ok('a reload takes out of the bag what the gun lacks', r.ammo === 15 && r.bag.pistol === 8, [r.ammo, r.bag.pistol]); r.ammo = 0; wait(r, 1.4); ok('…and no more than there is', r.ammo === 8 && r.bag.pistol === 0, [r.ammo, r.bag.pistol]);
    r.ammo = 0; r.ev.length = 0; wait(r, 1.5); const still = !r.reload && !r.ammo && !r.ev.some(e => e.k === 'reload'); wait(r, 0.05, { trig: true }); ok('nothing left: no reload, the trigger clicks', still && r.ev.some(e => e.k === 'dry' && e.all)); const q = start('alley'); q.ammo = 0; wait(q, 1.4); ok('in the halls there is always more', q.bag === undefined && q.ammo === 15);
    ok('what a bag holds at most', Object.entries({ pistol: 150, eagle: 70, smg: 400, rifle: 350, shotgun: 100, bolt: 50, lynx: 50, saw: 500 }).every(([g, n]) => R.RG_GUNS[g].keep === n && R.RG_GUNS[g].gets <= n / 2)); const s = start('alley'); s.bag = { pistol: 150, shotgun: 2 }; s.arms = ['pistol', 'shotgun']; R.rgTake(s, 'shotgun'); s.ammo = 0; wait(s, 2.4); ok('shell by shell, as long as there are any', s.ammo === 2 && s.bag.shotgun === 0 && !s.load, [s.ammo, s.bag.shotgun]);
}

sec('the rifles');
{
    const long = arm => { const r = start('long'); R.rgTake(r, arm); r.cool = 0; r.next = 1e9; r.ev.length = 0; return r; }, kinds = r => r.ev.splice(0).map(e => e.k), up = (r, x, m, z = 0.55) => { const t = { id: 1, zone: 0, x, y: r.y + m, x0: x, y0: r.y + m, dir: Math.PI, z, ph: 0, st: 'up', up: 1, at: r.t }; r.w.targets = [t]; return t; }, on = (r, t, h) => { const l = t.y - r.y; r.yaw = Math.atan2(t.x - r.x, l) - r.sway[0]; r.pitch = Math.atan2(t.z + h - R.RG_EYE, l) - r.sway[1]; };
    { const r = long('bolt'); let hid = 0; for (const m of R.RG_LONG.far) for (let i = 0; i < 5; i++) for (const z of [0.25, 0.55]) { const t = up(r, 3.5 + 2 * i, m, z), d = [t.x - r.x, m, z + 1.02 - R.RG_EYE], l = Math.hypot(...d); if (R.rgTrace(r, [r.x, r.y, R.RG_EYE], d.map(v => v / l)).hit !== t) hid++; } ok('every place a board can stand shows at least its head', hid === 0, hid); }
    for (const [arm, off] of [['bolt', 0.03], ['lynx', 0.08]]) { const r = long(arm); wait(r, 1.2, { ads: true }); const t = up(r, 7.5, 110); on(r, t, 1.02); const s = r.sway.slice(), g = Math.max(...Array.from({ length: 40 }, (_, i) => { r.rnd = seq(i / 40, 0.98); return R.rgSpread(r) * Math.PI / 180 * 110; })); const hit = R.rgFire(r); ok(arm + ': at the eye of the scope a shot goes where the glass points, within ' + off * 100 + ' cm at 110 m', R.rgLens(r) === 1 && g < off && hit.t === t && hit.head && Math.hypot(...s) > 0, [g, hit]); ok('…a head out there pays 108 points, and is remembered', r.score === 108 && r.far === true, r.score); }
    { const r = long('bolt'); ok('from the hip it goes anywhere', R.rgSpread(r) > 3); const far = hold => { wait(r, 2, { ads: true, run: hold }); let m = 0; for (let i = 0; i < 200; i++) { R.rgStep(r, DT / 2, { ads: true, run: hold }); m = Math.max(m, Math.hypot(...r.sway) * 110); } return m; }, free = far(false); wait(r, 1, { ads: true }); r.lung = 1; const held = far(true); ok('the scope wanders by more than a head at 110 m, and hardly at all on a held breath', free > 0.13 && held < 0.04, [free, held]);
      r.ev.length = 0; r.lung = 1; r.gasp = 0; r.held = false; let t = 0; while (!r.gasp && t < 9) { R.rgStep(r, DT, { ads: true, run: true }); t += DT; } ok('…for four seconds, then you gasp and it is worse', near(t, 4, 0.1) && (wait(r, 0.6, { ads: true, run: true }), r.amp > 1.5 && !r.held), [t, r.amp]); wait(r, 5, { ads: true }); ok('…and you get it back', r.lung === 1 && !r.gasp && r.amp < 1.01); }
    { const r = long('bolt'); wait(r, 1, { ads: true }); R.rgFire(r); const a = []; for (let t = 0; t < 1.3; t += DT) { a.push([t, R.rgLens(r), r.cool]); R.rgStep(r, DT, { ads: true }); } const off = a.filter(q => q[1] < 0.05), back = a.find(q => q[0] > 0.6 && q[1] === 1); ok('the bolt gun: the eye leaves the scope to work the bolt, and is back before the next shot', a[4][1] === 1 && off.length > 20 && back && back[0] < 1.25 && near(a.find(q => q[2] === 0)[0], 1.2, 0.03), [off.length, back]); r.ammo = 1; R.rgFire(r); wait(r, 0.5, { ads: true }); ok('…its last round is not followed by the bolt but by a new magazine', !r.work && r.reload > 0); }
    { const low = (arm, shot) => { const r = start('alley'); r.arms = ['pistol', arm]; if (arm !== 'pistol') R.rgTake(r, arm); wait(r, 1, { ads: true }); if (shot) R.rgFire(r); else { r.ammo = 1; R.rgStep(r, DT, { ads: true, reload: true }); } let m = 1; for (let t = 0; t < 0.7; t += DT) { R.rgStep(r, DT, { ads: true }); m = Math.min(m, r.ads); } return shot || r.reload ? m : -1; };
      ok('a reload with the sights up: they stay there', ['pistol', 'eagle', 'smg', 'shotgun', 'rifle'].every(g => low(g) > 0.99), ['pistol', 'eagle', 'smg', 'shotgun', 'rifle'].map(g => low(g))); ok('…but for the scoped rifles and the machine gun', ['bolt', 'lynx', 'saw'].every(g => { const v = low(g); return v >= 0 && v < 0.05; })); ok('…and so they do while the shotgun is pumped', low('shotgun', true) > 0.99, low('shotgun', true)); }
    { const r = long('lynx'); wait(r, 1, { ads: true }); let n = 0; for (let t = 0; t < 1.5; t += DT) { if (R.rgFire(r)) n++; R.rgStep(r, DT, { ads: true }); } ok('the .50 fires three a second, the eye at the scope', n === 5 && r.shots === 5, n); }
    { const r = long('bolt'); R.rgFire(r); wait(r, 1.3); R.rgFire(r); r.cool = 0; R.rgStep(r, DT, { arm: 1 }); ok('2 takes the .50, full', r.arm === 'lynx' && r.gun === R.RG_GUNS.lynx && r.ammo === 5 && kinds(r).includes('arm')); wait(r, 0.5); R.rgFire(r); R.rgStep(r, DT, { arm: 'next' }); ok('…the wheel goes back, each as you left it', r.arm === 'bolt' && r.ammo === 3 && r.mags.lynx === 4, [r.ammo, r.mags]); R.rgStep(r, DT, { arm: 0 }); ok('…and the one in your hands stays there', r.arm === 'bolt' && r.ammo === 3); const p = start('alley'); R.rgStep(p, DT, { arm: 1 }); ok('nowhere else is there a second gun', p.arm === 'pistol'); }
    { const r = R.rgNew('line', 'long', () => 0.5); R.rgStep(r, DT, { arm: 1 }); ok('you may choose during the count', r.phase === 'ready' && r.arm === 'lynx'); }
}

sec('played by three bots');
for (const id of R.RG_LIST) {
    const mid = sk => { const v = [11, 212, 413].map(s => play(id, sk, s)); return { v: v.map(q => q.value).sort((a, b) => a - b)[1], over: v.every(q => q.r.over), medals: v.map(q => q.medal) }; }, [p, m, n] = Object.keys(SKILLS).map(mid), up = R.rgPts(id) ? -1 : 1;
    ok(id + ': everyone finishes', p.over && m.over && n.over); ok(id + ': the better shot does better', up * p.v < up * m.v && up * m.v < up * n.v, [p.v, m.v, n.v]);
    ok(id + ': gold for the best, a medal within reach of anyone', p.medals.filter(k => k === 3).length > 1 && n.medals.some(k => k >= 1) === (id !== 'draw') || id === 'draw', [p.medals, m.medals, n.medals]);
}

sec('against bots');
{
    const L = load(), C = L.RG_MORE.bots, S = L.rgS; S.bests = {}; const start = o => { S.set = { hip: 'eagle', bots: o }; let k = 7; const r = L.rgNew('more', 'bots', () => (k = (k * 48271) % 2147483647) / 2147483647); r.phase = 'run'; C.begin(r); return r; }, go = (r, s, inp = {}) => { const heard = {}; for (let t = 0; t < s && !r.match.over; t += DT) { L.rgStep(r, DT, Object.assign({}, inp)); r.ev.forEach(e => { const k = e.k === 'mate' ? 'mate ' + e.e.k : e.k; heard[k] = (heard[k] || 0) + 1; }); r.ev.length = 0; } return heard; };
    const r = start({ side: 'blue', mates: 2, foes: 3, skill: 'good', gun: 'rifle' }), m = r.match, side = s => m.players.filter(p => p.side === s).length; ok('you, two with you, three against you, in one yard', m.players.length === 6 && side('blue') === 3 && side('red') === 3 && m.players.every(p => p.w === r.w) && m.to === 35, [side('blue'), side('red'), m.to]); ok('…with the gun you had last and your sidearm', r.arms.join() === 'rifle,eagle', r.arms);
    m.left = 100; const h = go(r, 115); ok('they fight it out by themselves, and it ends', m.over && m.score.red + m.score.blue > 2 && m.players.every(p => [p.x, p.y, p.hp].every(Number.isFinite)), [m.score, m.left]); ok('…and you see and hear them do it', h['mate shot'] > 10 && h['mate step'] > 10 && h.kill > 2, h);
    const q = L.rgResult(r); ok('nothing of it is kept: no medal, no best, no board', q.fail && !q.medal && !q.value && /^(Victory|Defeat|No result)$/.test(q.title) && !L.RG_PAR.bots && !C.par && !C.award && !C.lobby, q);
    const w = start({ side: 'red', mates: 0, foes: 0, skill: 'fair' }); go(w, 3, { f: 1 }); ok('nobody against you: every gun, at once, and no end', w.arms.length === 8 && w.match.calm === 0 && !w.match.over && w.walked > 3 && w.match.players.length === 1, [w.arms, w.walked]); const odd = start({ side: 'green', mates: 9, foes: 'x', skill: 1, gun: 'saw' }); ok('odd settings fall back', JSON.stringify(S.set.bots) === JSON.stringify({ side: 'red', mates: 1, foes: 2, skill: 'fair', gun: odd.pick }) || JSON.stringify(S.set.bots) === JSON.stringify({ side: 'red', mates: 1, foes: 2, skill: 'fair' }), S.set.bots);
}

sec('the sounds');
R.sndS.ac = { sampleRate: 48000 };
for (const n of ['pistol', 'smg', 'shotgun', 'rifle', 'saw', 'bolt', 'lynx', 'pick', 'breath', 'brass', 'board', 'ply', 'sheet', 'wall', 'drum', 'stone', 'popup', 'step', 'jump', 'land', 'vault', 'duck', 'roll', 'swing', 'slash', 'cloth', 'grasp', 'catch', 'magout', 'magfall', 'magwell', 'magin', 'tug', 'rackback', 'rackhome', 'pin', 'spoon', 'toss', 'clink', 'fetch', 'shellin', 'shellhome', 'pumpback', 'pumphome', 'hull', 'boltup', 'boltback', 'press', 'bolthome', 'boltdown', 'dry', 'timer', 'nope', 'bell']) { const peaks = [0.05, 0.5, 1].map(k => { const o = R.SND_MAKE[n](k, 1); return o.every(Number.isFinite) ? o.reduce((a, v) => Math.max(a, Math.abs(v)), 0) : NaN; }); ok(n + ': samples, neither silent nor absurd, with a level', peaks.every(v => v > 0.05 && v < 6) && !!R.SND_LEVEL[n], peaks); }
{ const G = R.RG_GUNS.shotgun, wide = (d, a) => 200 * d * Math.tan(G.spread * a * Math.PI / 180); ok('the shotgun: buckshot, not a wall of it: under half a metre wide at 5 m, half of that aimed', wide(5, 1) < 50 && wide(5, 1) > 30 && wide(5, G.tight) < 28, [wide(5, 1), wide(5, G.tight)]); }
ok('the hall and the tunnel have their rooms and their loops', ['range', 'tunnel', 'pub'].every(k => !!R.SND_ROOMS[k] && typeof R.SND_LOOPS[k] === 'function'));

sec('kept');
{
    const L = load({ aimLab: JSON.stringify({ set: { sens: 2.35, invY: true }, xh: { xs: 't', color: '#4FACFE' }, bests: { 'chaos|2d|normal': 510 } }) }); L.rgLoad();
    ok('AimLab\'s sensitivity, inversion and crosshair colour carry over', L.rgS.set.sens === 2.35 && L.rgS.set.invY && L.rgS.set.ink === '#4FACFE' && L.rgS.set.xh === 'cross', L.rgS.set);
    L.rgS.set.sens = 1.1; L.rgSave(); L.rgLoad(); ok('…until changed here', L.rgS.set.sens === 1.1); ok('AimLab\'s own store is left alone', JSON.parse(L.kept.aimLab).bests['chaos|2d|normal'] === 510);
    ok('a best is lower for a time, higher for points', L.rgBeats('alley', 9000, 9500) && !L.rgBeats('alley', 9600, 9500) && L.rgBeats('line', 200, 100) && !L.rgBeats('line', 90, 100) && L.rgBeats('draw', 400, 0) && !L.rgBeats('draw', 0, 400));
}

{
    const L = load({ rangeBests: '{"alley":9000,"line":2500,"golds":4,"clean":1,"splits":{"alley":{"1":3000}}}' }), B = L.rgMine(); ok('a best from the small courses is none on the large ones; all else stays', !B.alley && !B.splits.alley && B.line === 2500 && B.golds === 4 && B.clean === 1 && B.wide === 1, B);
    const K = load({ rangeBests: '{"alley":19000,"wide":1}' }); ok('…a new one is kept', K.rgMine().alley === 19000); ok('…and nonsense is an empty list', ['{', 'null', '[]', '5'].every(v => Object.keys(load({ rangeBests: v }).rgMine()).join() === 'wide'));
}
sec('the trigger');
{
    const L = load(), S = L.rgS; L.rgLoad(); S.run = L.rgNew('course', 'alley', () => 0.5); while (S.run.phase === 'ready') L.rgStep(S.run, DT, {});
    Object.assign(S, { on: true, state: 'run', locked: true, last: performance.now(), W: 0 }); const r = S.run, press = () => L.rgDown({ button: 0, target: {}, timeStamp: S.last, preventDefault() {} }), tick = () => { L.rgStep(r, DT, { trig: !!S.trig }); if (S.trig && (r.shots !== S.trig.n || r.t > S.trig.till)) S.trig = null; };
    press(); const one = r.shots; tick(); press(); const two = r.shots, held = !!S.trig; for (let i = 0; i < 12; i++) tick(); ok('a second press a moment after the first waits for the gun, and fires once', one === 1 && two === 1 && held && r.shots === 2 && !S.trig, [one, two, held, r.shots]);
    const inRoll = s => { r.act = { k: 'roll', t: 0.72 - s, T: 0.72, way: [0, 1], side: 0, ahead: 1 }; r.cool = 0; const n = r.shots; press(); for (let i = 0; i < 30; i++) tick(); return r.shots - n; }; ok('a press late in a roll fires as you come up; an early one is gone', inRoll(0.1) === 1 && inRoll(0.4) === 0);
    r.arms = ['pistol', 'shotgun']; L.rgTake(r, 'shotgun'); for (let i = 0; i < 40; i++) tick(); r.ammo = 2; L.rgReload(r); for (let i = 0; i < 6; i++) tick(); const n = r.shots; press(); const early = r.shots - n; for (let i = 0; i < 90; i++) tick(); ok('a press while shells go in: the one on its way, then the shot', !early && r.shots === n + 1 && r.ammo === 2 && !r.reload && !S.trig, [early, r.shots - n, r.ammo, r.reload]);
}

sec('is it being played');
{
    const L = load(), S = L.rgS, F = L.RG_FACE, live = (on, state, paused) => { Object.assign(S, { on, state, paused }); return F.live(); };
    ok('the countdown and the run; not the menu, a pause, the result or another panel', live(true, 'run', false) && !live(true, 'menu', false) && !live(true, 'run', true) && !live(true, 'done', false) && !live(false, 'run', false));
    ok('the widget\'s boards and medals are the events\' own', Object.keys(L.RG_PAR).join() === L.rgAll().filter(id => id !== 'bots').flatMap(id => (L.rgCard(id).places || [undefined]).map(at => L.rgBoard(id, at))).join() && Object.keys(L.RG_PAR).every(id => L.rgCard(id.replace('Isle', '')).par.join() === L.RG_PAR[id].join()) && Object.keys(L.RG_PAR).every(id => L.rgPts(id) === !['alley', 'loop', 'depot', 'draw'].includes(id)));
}

sec('in its file, and in the widget');
const host = fs.readFileSync(TARGET, 'utf8'), src = host.replace(/\r\n/g, '\n'), made = games.build(host);
ok('ATCRange.js is what aim-dev/ and pool-dev/ say', trim(fs.readFileSync(path.join(__dirname, '..', 'ATCRange.js'), 'utf8')) === trim(made.files.aim)); ok('…and so is what the widget keeps', trim(games.renewed(host, made.block)) === trim(host));
{
    const css = fs.readFileSync(path.join(__dirname, 'range-theme.css'), 'utf8'), at = s => src.split(s).length - 1; ok('the theme is safe in its file', games.cssProblem(css) === null, games.cssProblem(css)); ok('…and every rule is the range\'s own', css.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => /\{/.test(l) && !/^\s*@/.test(l)).every(l => /\.rg-/.test(l)), css.split('\n').filter(l => /\{/.test(l) && !/^\s*@|\.rg-|\/\*/.test(l)));
    ok('nothing of AimLab\'s engine is left', !/\baimS\b|\binitAimLab\b|\baimDetach\b|AIM_SCEN|\.aim-hud|aimChaosHighScore/.test(src)); ok('the panel, leaving it, its theme and "is a game being played" are wired', /aim: \{ el: 'aim-root'[^\n]*start: \(\) => gameOpen\('aim'\), shown: \(\) => gameMods\.aim\?\.score\(\)/.test(src) && /case 'aim':\n\s+case 'pool':\n\s+gameLeave\(currentGame\);/.test(src) && at('Object.values(gameMods).forEach(g => g.theme());') === 1 && /case 'pool': case 'aim': return !!gameMods\[currentGame\] && gameMods\[currentGame\]\.live\(\);/.test(src));
    const board = src.match(/aim:      \{ icon: 'g-aim'[\s\S]*?\n        pool:/)[0], modes = [...board.match(/modes: \{([^}]*)\}/)[1].matchAll(/(\w+):/g)].map(m => m[1]), key = (f => m => f(m, R.rgPts, R.RG_WIDE))(new Function('m', 'rgPts', 'RG_WIDE', 'return ' + src.match(/const rangeKey = m => (.*);/)[1]));
    ok('a board for each, in the menu\'s order, the zombies last', modes.join() === [...R.RG_LIST, 'horde', 'hordeIsle', 'squad', 'squadIsle', 'teams'].join(), modes); ok('…under keys sync.yml takes, times under reflex: (it keeps the lower)', key('horde') === 'aim:hordeSolo' && key('squad') === 'aim:hordeSquad' && ['horde', 'squad'].every(m => /^aim:[a-zA-Z]+$/.test(key(m + 'Isle')) && key(m + 'Isle') === key(m) + 'Isle') && key('teams') === 'aim:teamWins' && R.RG_LIST.every(m => /^[a-z]+:[a-zA-Z]+$/.test(key(m)) && key(m).startsWith('reflex:') === !R.rgPts(m)), R.RG_LIST.map(key));
    ok('the bests are the account\'s: a logout clears them', /ACCOUNT_KEYS = \[[^\]]*'rangeBests'/.test(src)); const six = ['rangeAlley', 'rangeClean', 'rangeLine', 'rangeLong', 'rangeDraw', 'rangeMedals', 'rangeMaster'];
    ok('seven badges, each with its XP and its condition', six.every(k => new RegExp(k + ':\\s+\\{ name').test(src) && new RegExp('\\b' + k + ': \\d+').test(src) && new RegExp(k + ': p\\.mode|' + k + ': \\(p\\.medals').test(src))); ok('AimLab\'s six stay with who earned them', ['sharpshooter', 'aimSprinter', 'aimSurvivor', 'aimGiantSlayer', 'aimCampaigner', 'lightning'].every(k => new RegExp(k + ':\\s+\\{[^\\n]*retired: 1').test(src)));
}
console.log(`\n${fail ? '✗' : '✓'} ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
