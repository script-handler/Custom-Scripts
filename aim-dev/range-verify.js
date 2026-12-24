// The shooting range, checked without a browser: the courses, the rules, what a run is worth, the sounds, the splice and the
// host's wiring.   "C:/Program Files/nodejs/node.exe" aim-dev/range-verify.js        (host-run.js plays it for real)
const fs = require('fs'), path = require('path'), load = require('./load');
const { BLOCKS, devBlock, locate, TARGET, trim } = require('./reinsert'), { play, route, clear, SKILLS, R } = require('./range-bot');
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
    ok(id + ': gold, silver, bronze in that order', C.par[0] < C.par[1] && C.par[1] < C.par[2]);
}

sec('the picture');
for (const [id, map] of Object.entries(R.RG_COURSES).map(([k, c]) => [k, c.map]).concat([['line', R.RG_HALL]])) {
    const w = R.rgWorld(map), B = R.rgBuild(w), marks = R.rgMarks(w);
    ok(id + ': the hall fits its light map, and its lamps the shader', B.used <= R.RG_ATLAS && B.lamps.length > 5 && B.lamps.length <= 24, [B.used, B.lamps.length]);
    ok(id + ': every corner is a number, inside the hall', B.out.every(Number.isFinite) && marks.every(Number.isFinite) && marks.length % 21 === 0 && B.out.length % 33 === 0, [B.out.length % 33, marks.length % 21]);
}
for (const g of Object.keys(R.RG_GUNS)) { const m = R.rgGunMesh(g); ok(g + ': a mesh of whole triangles, its normals a length the shader knows', m.length % 21 === 0 && m.every(Number.isFinite) && Array.from({ length: m.length / 7 }, (_, i) => Math.hypot(m[i * 7 + 3], m[i * 7 + 4], m[i * 7 + 5])).every(l => [1, 2, 3, 4, 5, 6].some(k => near(l, k, 0.02)))); }

sec('the rules');
const start = (id, rnd) => { const r = R.rgNew(R.RG_COURSES[id] ? 'course' : id, id, rnd || (() => 0.5)); for (let i = 0; i < 400 && r.phase === 'ready'; i++) R.rgStep(r, DT, {}); return r; }, wait = (r, s, inp = {}) => { for (let t = 0; t < s; t += DT) R.rgStep(r, DT, inp); };
const face = (r, t, h) => { r.yaw = Math.atan2(t.x - r.x, t.y - r.y); r.pitch = Math.atan2(t.z + h - R.RG_EYE, Math.hypot(t.x - r.x, t.y - r.y)); r.kick = [0, 0]; r.bloom = 0; };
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
ok('streaks pay half as much again each five, up to three times', [0, 4, 5, 10, 20, 40].map(R.rgMult).join() === '1,1,1.5,2,3,3');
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

sec('played by three bots');
for (const id of R.RG_LIST) {
    const mid = sk => { const v = [11, 212, 413].map(s => play(id, sk, s)); return { v: v.map(q => q.value).sort((a, b) => a - b)[1], over: v.every(q => q.r.over), medals: v.map(q => q.medal) }; }, [p, m, n] = Object.keys(SKILLS).map(mid), up = id === 'line' ? -1 : 1;
    ok(id + ': everyone finishes', p.over && m.over && n.over); ok(id + ': the better shot does better', up * p.v < up * m.v && up * m.v < up * n.v, [p.v, m.v, n.v]);
    ok(id + ': gold for the best, a medal within reach of anyone', p.medals.every(k => k === 3) && n.medals.some(k => k >= 1) === (id !== 'draw') || id === 'draw', [p.medals, m.medals, n.medals]);
}

sec('the sounds');
R.sndS.ac = { sampleRate: 48000 };
for (const n of ['pistol', 'smg', 'brass', 'board', 'ply', 'drum', 'stone', 'popup', 'step', 'reload', 'dry', 'timer', 'nope', 'bell']) { const peaks = [0.05, 0.5, 1].map(k => { const o = R.SND_MAKE[n](k, 1); return o.every(Number.isFinite) ? o.reduce((a, v) => Math.max(a, Math.abs(v)), 0) : NaN; }); ok(n + ': samples, neither silent nor absurd, with a level', peaks.every(v => v > 0.05 && v < 6) && !!R.SND_LEVEL[n], peaks); }
ok('the hall has its room and its loop', !!R.SND_ROOMS.range && typeof R.SND_LOOPS.range === 'function' && typeof R.SND_LOOPS.pub === 'function');

sec('kept');
{
    const L = load({ aimLab: JSON.stringify({ set: { sens: 2.35, invY: true }, xh: { xs: 't', color: '#4FACFE' }, bests: { 'chaos|2d|normal': 510 } }) }); L.rgLoad();
    ok('AimLab\'s sensitivity, inversion and crosshair colour carry over', L.rgS.set.sens === 2.35 && L.rgS.set.invY && L.rgS.set.ink === '#4FACFE' && L.rgS.set.xh === 'cross', L.rgS.set);
    L.rgS.set.sens = 1.1; L.rgSave(); L.rgLoad(); ok('…until changed here', L.rgS.set.sens === 1.1); ok('AimLab\'s own store is left alone', JSON.parse(L.kept.aimLab).bests['chaos|2d|normal'] === 510);
    ok('a best is lower for a time, higher for points', L.rgBeats('alley', 9000, 9500) && !L.rgBeats('alley', 9600, 9500) && L.rgBeats('line', 200, 100) && !L.rgBeats('line', 90, 100) && L.rgBeats('draw', 400, 0) && !L.rgBeats('draw', 0, 400));
}

sec('the trigger');
{
    const L = load(), S = L.rgS; L.rgLoad(); S.run = L.rgNew('course', 'alley', () => 0.5); while (S.run.phase === 'ready') L.rgStep(S.run, DT, {});
    Object.assign(S, { on: true, state: 'run', locked: true, last: performance.now(), W: 0 }); const r = S.run, press = () => L.rgDown({ button: 0, target: {}, timeStamp: S.last, preventDefault() {} }), tick = () => { L.rgStep(r, DT, { trig: !!S.trig }); if (S.trig && (r.shots !== S.trig.n || r.t > S.trig.till)) S.trig = null; };
    press(); const one = r.shots; tick(); press(); const two = r.shots, held = !!S.trig; for (let i = 0; i < 12; i++) tick(); ok('a second press a moment after the first waits for the gun, and fires once', one === 1 && two === 1 && held && r.shots === 2 && !S.trig, [one, two, held, r.shots]);
}

sec('in the userscript');
const src = fs.readFileSync(TARGET, 'utf8').replace(/\r\n/g, '\n');
for (const b of BLOCKS) { const at = locate(src, b); ok('the ' + b.name + ' block is what aim-dev/ has', trim(src.slice(at.start, at.end)) === trim(devBlock(b, '\n'))); }
{
    const css = fs.readFileSync(path.join(__dirname, 'range-theme.css'), 'utf8'), at = s => src.split(s).length - 1; ok('the theme is safe in a template literal', !/[\\`]|\$\{/.test(css)); ok('…and every rule is the range\'s own', css.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => /\{/.test(l) && !/^\s*@/.test(l)).every(l => /\.rg-/.test(l)), css.split('\n').filter(l => /\{/.test(l) && !/^\s*@|\.rg-|\/\*/.test(l)));
    ok('nothing of AimLab\'s engine is left', !/\baimS\b|\binitAimLab\b|\baimDetach\b|AIM_SCEN|\.aim-hud|aimChaosHighScore/.test(src)); ok('the panel, leaving it, its theme and "is a game being played" are wired', /start: \(\) => initRange\(\), shown: \(\) => rgSyncScoreBtn\(\)/.test(src) && at("rgDetach();\n") === 1 && /rgOnThemeChange === 'function'\) rgOnThemeChange\(\)/.test(src) && /case 'aim': return rgLive\(\);/.test(src));
    const board = src.match(/aim:      \{ icon: 'g-aim'[\s\S]*?\n        pool:/)[0], modes = [...board.match(/modes: \{([^}]*)\}/)[1].matchAll(/(\w+):/g)].map(m => m[1]), key = new Function('m', 'return ' + src.match(/const rangeKey = m => (.*);/)[1]);
    ok('a board for each, in the menu\'s order', modes.join() === R.RG_LIST.join(), modes); ok('…under keys sync.yml takes, times under reflex: (it keeps the lower)', R.RG_LIST.every(m => /^[a-z]+:[a-zA-Z]+$/.test(key(m)) && key(m).startsWith('reflex:') === (m !== 'line')), R.RG_LIST.map(key));
    ok('the bests are the account\'s: a logout clears them', /ACCOUNT_KEYS = \[[^\]]*'rangeBests'/.test(src)); const six = ['rangeAlley', 'rangeClean', 'rangeLine', 'rangeDraw', 'rangeMedals', 'rangeMaster'];
    ok('six badges, each with its XP and its condition', six.every(k => new RegExp(k + ':\\s+\\{ name').test(src) && new RegExp('\\b' + k + ': \\d+').test(src) && new RegExp(k + ': p\\.mode|' + k + ': \\(p\\.medals').test(src))); ok('AimLab\'s six stay with who earned them', ['sharpshooter', 'aimSprinter', 'aimSurvivor', 'aimGiantSlayer', 'aimCampaigner', 'lightning'].every(k => new RegExp(k + ':\\s+\\{[^\\n]*retired: 1').test(src)));
}
console.log(`\n${fail ? '✗' : '✓'} ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
