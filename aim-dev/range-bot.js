// Plays the shooting range by its rules alone, at three skills, so a change to a course or a rule shows in the times.
//   "C:/Program Files/nodejs/node.exe" aim-dev/range-bot.js [alley long …]      # a table: every mode or those named, every skill
const R = require('./load')();
const rng = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, turn = a => Math.atan2(Math.sin(a), Math.cos(a));
// react: s to notice a board; aim: s to settle on it; err: degrees off; head: how often it tries for one; still: stands to shoot;
// steady: how much of a scope's wander it follows with the hand.
const SKILLS = {
    pro: { react: 0.17, aim: 0.13, err: 0.45, head: 0.6, sprint: true, still: false, steady: 0.9 },
    mid: { react: 0.28, aim: 0.24, err: 0.9, head: 0.3, sprint: true, still: true, steady: 0.6 },
    novice: { react: 0.45, aim: 0.42, err: 1.5, head: 0.1, sprint: false, still: true, steady: 0.25 }
};
const clear = (w, x, y, r) => !w.solids.some(b => Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), y - Math.max(b.y0, Math.min(b.y1, y))) < r);
// How far every free half metre is from some cells; answers the next step on the way to them.
function route(w, cells) {
    const S = 2, D = {}, q = cells.map(([x, y]) => [x * S + 1, y * S + 1]);
    q.forEach(p => { D[p] = 0; });
    for (let h = 0; h < q.length; h++) [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { const p = [q[h][0] + a, q[h][1] + b]; if (p in D || p[0] < 0 || p[1] < 0 || p[0] > w.W * S || p[1] > w.H * S || !clear(w, p[0] / S, p[1] / S, 0.34)) return; D[p] = D[q[h]] + 1; q.push(p); });
    return (x, y) => { let best = [Infinity, x, y]; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const p = [Math.round(x * S) + a, Math.round(y * S) + b], v = D[p] + 0.2 * Math.hypot(a, b); if (v < best[0]) best = [v, p[0] / S, p[1] / S]; } return best; };
}
// The long range: finds the board in the scope, holds its breath, shoots when the glass is still. arm: which rifle.
function snipe(skill, seed, arm) {
    const r = R.rgNew('line', 'long', rng(seed)), K = SKILLS[skill], rnd = rng(seed + 77), DT = 1 / 60; let cur = null, since = 0, settle = 0, h = 0; if (arm) { R.rgTake(r, arm); r.cool = 0; }
    const at = (t, z) => { const d = [t.x - r.x, t.y - r.y, t.z + z - R.RG_EYE], l = Math.hypot(...d); return R.rgCast(r.w, [r.x, r.y, R.RG_EYE], d.map(v => v / l)).d > l - 0.12; }, new_ = t => { cur = t; since = 0; h = (rnd() < K.head && at(t, 1.02)) || !at(t, 0.5) ? 1.02 : 0.5; settle = 2 * K.react + 3.2 * K.aim * (0.8 + 0.6 * rnd()); };
    while (!r.over) {
        const inp = { ads: true }; r.ev.length = 0;
        if (r.phase === 'run') {
            const up = r.w.targets.filter(t => !t.no && t.st === 'up' && t.up > 0.6); if (cur && !up.includes(cur)) cur = null; if (!cur && up.length) new_(up[Math.floor(rnd() * up.length)]);
            if (cur) {
                since += DT; inp.run = since > settle * 0.5; const l = cur.y - r.y, e = K.err * Math.PI / 180 / Math.max(1, l / 9), s = K.steady, lead = cur.slide ? (rnd() - 0.5) * 0.1 * (1.1 - s) : 0;
                r.yaw = Math.atan2(cur.x + lead - r.x, l) - s * r.sway[0]; r.pitch = Math.atan2(cur.z + h - R.RG_EYE, l) - s * r.sway[1];
                if (since >= settle && r.cool === 0 && !r.reload && R.rgLens(r) === 1) { r.yaw += e * (rnd() + rnd() - 1); r.pitch += e * (rnd() + rnd() - 1); inp.trig = true; R.rgStep(r, DT, inp); if (cur.st === 'up') { since = settle * 0.4; } continue; }
            }
        }
        R.rgStep(r, DT, inp);
    }
    return Object.assign(R.rgResult(r), { r });
}
function play(id, skill, seed) {
    if (id === 'long') return snipe(skill, seed, seed % 2 ? 'bolt' : 'lynx');
    const r = R.rgNew(R.rgMode(id), id, rng(seed)), K = SKILLS[skill], w = r.w, rnd = rng(seed + 77), DT = 1 / 60, order = Object.keys(w.call).map(Number).sort((a, b) => a - b), ways = {};
    let cur = null, since = 0, settle = 0;
    const seen = t => { const d = [t.x - r.x, t.y - r.y, t.z + 0.7 - R.RG_EYE], l = Math.hypot(...d); return l < 24 && R.rgCast(w, [r.x, r.y, R.RG_EYE], d.map(v => v / l)).d > l - 0.12; }, away = t => Math.hypot(t.x - r.x, t.y - r.y);
    while (!r.over && r.clock < 200) {
        const inp = { f: 0, s: 0 }; r.ev.length = 0;
        if (r.phase === 'run') {
            const up = r.w.targets.filter(t => !t.no && t.st === 'up' && t.up > 0.6 && seen(t));
            if (cur && !up.includes(cur)) cur = null;
            if (!cur && up.length) { cur = up.sort((a, b) => away(a) - away(b))[0]; since = 0; settle = K.react * (0.8 + 0.5 * rnd()) + K.aim * (0.8 + 0.6 * rnd()); cur.forHead = rnd() < K.head; }
            if (cur) {
                since += DT; const l = away(cur), yaw = Math.atan2(cur.x - r.x, cur.y - r.y), pitch = Math.atan2(cur.z + (cur.forHead ? 1.02 : 0.5) - R.RG_EYE, l), k = Math.min(1, 0.12 + 0.5 * Math.min(1, since / settle));
                r.yaw += turn(yaw - r.yaw) * k; r.pitch += (pitch - r.pitch) * k;
                if (since >= settle && r.cool === 0 && !r.reload) { const e = K.err * Math.PI / 180 / Math.max(1, l / 9); r.yaw = yaw + e * (rnd() + rnd() - 1); r.pitch = pitch + e * (rnd() + rnd() - 1); inp.trig = true; R.rgStep(r, DT, inp); if (cur.st === 'up') { since = 0; settle = K.aim * (0.6 + 0.6 * rnd()); } continue; }
            }
            if (r.mode === 'course' && !(cur && K.still)) {
                const z = order.find(k => !r.called[k]), go = ways[z] || (ways[z] = route(w, z === undefined ? w.finish : w.call[z])), [, x, y] = go(r.x, r.y), a = Math.atan2(x - r.x, y - r.y);
                if (!cur) { r.yaw += turn(a - r.yaw) * 0.2; r.pitch *= 0.9; }
                inp.f = Math.cos(a - r.yaw); inp.s = Math.sin(a - r.yaw); inp.run = K.sprint && !cur;
            }
            if (r.mode === 'draw') R.rgShown(r);
        }
        R.rgStep(r, DT, inp);
    }
    return Object.assign(R.rgResult(r), { r });
}
module.exports = { play, snipe, route, clear, SKILLS, R };
const row = (id, sk, name, out) => { out.sort((a, b) => a.value - b.value); console.log(name.padEnd(12), out.map(o => R.rgNum(id, o.value).padStart(6)).join(' '), ' medals', out.map(o => o.medal).join(''), ' accuracy', out[3].acc + '%'); };
const only = process.argv.slice(2), wants = id => !only.length || only.includes(id);
if (require.main === module && wants('long')) for (const arm of R.RG_LONG.arms) for (const sk of Object.keys(SKILLS)) row('long', sk, arm + ' ' + sk, Array.from({ length: 7 }, (_, i) => snipe(sk, 1000 + 97 * i, arm)));
if (require.main === module) for (const id of R.RG_LIST.filter(k => k !== 'long' && wants(k))) for (const sk of Object.keys(SKILLS)) { const out = Array.from({ length: 7 }, (_, i) => play(id, sk, 1000 + 97 * i)).sort((a, b) => a.value - b.value); console.log(id.padEnd(6), sk.padEnd(7), out.map(o => R.rgNum(id, o.value).padStart(6)).join(' '), ' medals', out.map(o => o.medal).join(''), ' accuracy', out[3].acc + '%'); }
