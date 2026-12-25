// Headless checks for Keystorm's core: typing rules, metrics on hand-worked fixtures, text per tier,
// drills, the ghost, storage, gist keys, a scripted 60 s run and a finished passage.
//   "C:/Program Files/nodejs/node.exe" typist-dev/typist-verify.js
const fs = require('fs');
const path = require('path');
const load = require('./load');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.error('✗ ' + msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), msg + ' — got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b));
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, msg + ' — got ' + a + ', want ' + b + ' ±' + tol);

const K = load();
const type = (run, s, t0, step) => { let t = t0 || 0; for (const ch of s) { K.ksKey(run, ch === '\n' ? 'Enter' : ch, t); t += step || 100; } return t; };
const fixed = (mode, words, nl) => { const r = K.ksNewRun(mode, 'normal', { seed: 1 }); r.end = 0; r.W = words.map((t, i) => ({ t, ind: 0, nl: !!(nl && nl[i]) })).concat(Array.from({ length: 200 }, () => ({ t: 'pad', ind: 0, nl: false }))); return r; };

// ── Typing rules ──
{
    const r = fixed('text', ['make', 'time', 'for']);
    type(r, 'make time ');
    eq([r.cur, r.keys, r.good], [2, 10, 10], 'clean words advance on space');
    eq(K.ksNetChars(r), 10, 'net chars count words with their space');
    type(r, 'fx');
    eq(K.ksWordState(r, 2).map(c => c[1]), ['o', 'b', ''], 'wrong letter shows as b, the rest pending');
    eq(K.ksNetChars(r), 10, 'a wrong prefix adds nothing');
    K.ksKey(r, 'Backspace', 0); type(r, 'or');
    eq(K.ksNetChars(r), 13, 'fixed word counts its clean prefix');
    eq(r.keys - r.good, 1, 'a fixed mistake still counts as a miss');
    ok(Math.abs(K.ksAcc(r) - 13 / 14) < 1e-9, 'accuracy = good keys / all keys');
}
{
    const r = fixed('text', ['about', 'your', 'work']);
    type(r, 'ab ');
    eq(K.ksWordState(r, 0).map(c => c[1]), ['o', 'o', 'm', 'm', 'm'], 'space mid-word marks the rest missed');
    eq(r.cur, 1, 'and moves on');
    K.ksKey(r, 'Backspace', 0);
    eq(r.cur, 0, 'backspace returns to a wrong previous word');
    type(r, 'out yourrr ');
    eq(K.ksWordState(r, 1).map(c => c[1]), ['o', 'o', 'o', 'o', 'x', 'x'], 'extras show as x');
    K.ksKey(r, 'Backspace', 0);
    eq(r.cur, 1, 'backspace on an empty word goes back to a wrong word (extras)');
    K.ksKey(r, 'Clear', 0);
    eq(r.inp[1], '', 'ctrl+backspace clears the word');
    type(r, 'your ');
    K.ksKey(r, 'Backspace', 0);
    eq(r.cur, 2, 'backspace never reopens a correct word');
    eq(K.ksKey(r, ' ', 0), null, 'space on an empty word does nothing');
    const r2 = fixed('text', ['ab']); type(r2, 'abzzzzzzzzzz');
    eq(r2.inp[0].length, 10, 'extras stop at 8 per word');
}
{
    const r = fixed('code', ['const', 'a;', 'b;'], [false, true, true]);
    type(r, 'const a;');
    eq(K.ksKey(r, 'Enter', 0) !== null && r.cur === 2, true, 'Enter ends a code line');
    const r2 = fixed('code', ['a;', 'b;'], [true, true]);
    type(r2, 'a; ');
    eq([r2.cur, r2.inp[0]], [0, 'a; '], 'space at a line end is an extra, not a new line');
    eq(K.ksWordState(r2, 0)[2], ['·', 'x'], 'that extra shows as a dot');
    eq(K.ksKey(fixed('text', ['ab']), 'Enter', 0), null, 'Enter does nothing in Text');
    const r3 = fixed('code', ['x', 'y'], [false, true]); type(r3, 'x');
    eq(K.ksKey(r3, 'Enter', 0), null, 'Enter mid-line does nothing');
}

// ── Score and metrics ──
eq(K.ksScore(92, 0.97, 'hard'), Math.round(92 * 0.97 * 0.97 * 10 * 1.3), 'score = wpm × acc² × 10 × tier');
eq(K.ksScore(250, 1, 'hard'), 3250, 'top score stays under the bot cap of 3,500');
eq([K.ksScore(100, 1, 'easy'), K.ksScore(100, 1, 'normal')], [1000, 1150], 'tier multipliers');
near(K.ksWpm(300, 60000), 60, 1e-9, '300 chars in a minute = 60 wpm');
eq(K.ksGhostAt([0, 10, 20], 1500), 15, 'ghost interpolates between seconds');
eq(K.ksGhostAt([0, 10, 20], 9000), 20, 'ghost holds its last value');
eq(K.ksGhostAt(null, 1000), 0, 'no curve, no ghost');

// ── Text per tier ──
{
    const words = (mode, tier, seed) => K.ksNewRun(mode, tier, { seed }).W;
    eq(words('text', 'normal', 7).map(w => w.t), words('text', 'normal', 7).map(w => w.t), 'same seed, same text');
    const pw = (mode, tier, p) => K.ksNewRun(mode, tier, { p }).W.map(w => w.t).join(' ');
    ok(['text', 'code'].every(m => ['easy', 'normal', 'hard'].every(tr => pw(m, tr, 2) === pw(m, tr, 2) && pw(m, tr, 2) !== pw(m, tr, 3))), 'a passage is the same text every time, and passages differ');
    ok(Object.keys(K.KS_CODE).every(tr => K.KS_CODE[tr].every((src, p) => pw('code', tr, p).startsWith(K.ksCodeWords(src[1]).map(w => w.t).join(' ')))) && K.KS_QUOTES.every((q, p) => pw('text', 'hard', p).startsWith(q)), 'code passage p opens with snippet p, Hard text with quote p');
    eq([K.ksPassages('code', 'easy'), K.ksPassages('text', 'hard'), K.ksPassages('text', 'easy')], [K.KS_CODE.easy.length, K.KS_QUOTES.length, 24], 'passage counts');
    const easy = words('text', 'easy', 3), top = new Set(K.KS_WORDS.slice(0, 200));
    ok(easy.every(w => top.has(w.t) && w.t === w.t.toLowerCase()), 'Easy: only the top 200 words, lowercase');
    const norm = words('text', 'normal', 3);
    ok(norm.some(w => /^[A-Z]/.test(w.t)) && norm.some(w => w.t.endsWith('.')) && norm.some(w => w.t.endsWith(',')), 'Normal: capitals, full stops, commas');
    const hard = words('text', 'hard', 3).map(w => w.t).join(' ');
    ok(K.KS_QUOTES.some(q => hard.includes(q)) && /\d/.test(K.KS_QUOTES.join('')), 'Hard: whole quotes, some with numbers');
    ok(words('code', 'easy', 3).every(w => w.ind <= 1), 'Code Easy: one-liners, at most one indent');
    ok(K.KS_CODE.hard.every(c => K.ksCodeWords(c[1]).some(w => w.ind >= 2)), 'Code Hard: nested indents');
    const srcs = Object.values(K.KS_CODE).flat().map(c => c[1]), lines = srcs.join('\n').split('\n');
    ok(srcs.every(src => { try { new Function(src); return true; } catch (_) { return false; } }), 'every code snippet parses');
    { const r = K.ksNewRun('code', 'hard', { seed: 5 }); K.ksFill(r, 400); const fn = r.W.map((w, i) => w.t === 'function' && r.W[i + 1].t).filter(Boolean).slice(0, 13); ok(fn.length === 13 && new Set(fn).size === 13, 'Code Hard: no snippet repeats until the pool is used up: ' + fn.join(' ')); }
    ok(lines.every(l => l.length <= 34), 'every code line fits 34 columns: ' + lines.filter(l => l.length > 34).join(' | '));
    ok(lines.every(l => !/\S  /.test(l) && !/ $/.test(l) && (l.length - l.trimStart().length) % 2 === 0), 'code: single spaces, 2-space indents');
    eq(K.ksCodeWords('if (a) {\n  b();\n}').map(w => [w.t, w.ind, w.nl]), [['if', 0, false], ['(a)', 0, false], ['{', 0, true], ['b();', 1, true], ['}', 0, true]], 'code splits into words with indents and line ends');
}
// ── Drills ──
{
    const r = K.ksNewRun('text', 'normal', { seed: 9, drill: ['p', 'b', 'y'] }), hit = r.W.filter(w => /[pby]/.test(w.t)).length / r.W.length;
    ok(hit > 0.95, 'drill words carry the target keys (' + Math.round(hit * 100) + '%)');
}
// ── Wrap ──
{
    const W = K.ksNewRun('text', 'hard', { seed: 5 }).W, s = K.ksWrap(W, 28);
    let okw = true;
    for (let i = 0; i < s.length - 1; i++) { const len = W.slice(s[i], s[i + 1]).reduce((n, w, j) => n + w.t.length + (j ? 1 : 0), 0); if (len > 28 && s[i + 1] - s[i] > 1) okw = false; }
    ok(okw, 'text lines fit the width');
    const C = K.ksCodeWords('a {\n  b;\n}'), cs = K.ksWrap(C, 40);
    eq(cs, [0, 2, 3], 'code breaks at its own line ends');
}

// ── Scripted runs: steady cpm, one mistake fixed every 50 keys. A stream stops at 60 s, a passage when typed ──
function bot(mode, tier, cpm, opts) {
    const r = K.ksNewRun(mode, tier, opts); let t = 0, n = 0, sec = 0;
    r.t0 = 0; r.lastAt = 0;
    while (r.end ? !K.ksDone(r) : t < 60000) {
        const w = r.W[r.cur], inp = r.inp[r.cur], k = inp.length < w.t.length ? w.t[inp.length] : w.nl ? 'Enter' : ' ';
        if (++n % 50 === 0 && k.length === 1 && k !== ' ') { K.ksKey(r, k === 'q' ? 'w' : 'q', t); K.ksKey(r, 'Backspace', t); }
        K.ksKey(r, k, t);
        t += 60000 / cpm;
        while (sec < (r.end ? Math.floor(t / 1000) : Math.min(60, Math.floor(t / 1000)))) K.ksSample(r, ++sec);
    }
    r.el = t;
    K.ksSample(r, r.end ? Math.ceil(t / 1000) : 60);
    return Object.assign(K.ksSummary(r), { errN: r.errN, run: r });
}
{
    const sm = bot('text', 'normal', 300, { seed: 11 });
    near(sm.wpm, 60, 2, 'bot at 300 cpm scores ~60 wpm');
    near(sm.acc, 98, 1, 'one miss in 50 keys ≈ 98%');
    eq(sm.curve.length, 61, 'one curve point per second, plus zero');
    ok(sm.curve.every((v, i) => !i || v >= sm.curve[i - 1]), 'curve never falls');
    ok(sm.cons > 80 && sm.cons <= 100, 'a steady bot is consistent (' + sm.cons + ')');
    eq(sm.errs.slice(1).reduce((a, b) => a + b, 0), sm.errN, 'errors per second add up to the misses');
    const cs = bot('code', 'hard', 240, { p: 2 });
    near(cs.wpm, 48, 3, 'code bot at 240 cpm scores ~48 wpm');
    const secs = Math.ceil(cs.run.el / 1000);
    ok(cs.run.cur === cs.run.end - 1 && cs.run.inp[cs.run.cur] === cs.run.W[cs.run.cur].t, 'a program ends on its last character, no Enter needed');
    eq([cs.ms, cs.curve.length], [Math.round(cs.run.el), secs + 1], 'a passage scores over its own time, its curve covers every second');
    ok(cs.curve[secs] === K.ksNetChars(cs.run), 'the last curve point is the whole program');
    const slow = bot('code', 'hard', 150, { p: 2 });
    ok(slow.run.el > 60000 && K.ksDone(slow.run), 'at 30 wpm a Hard program runs past 60 s and is still typed to the end (' + (slow.run.el / 1000).toFixed(1) + ' s)');
}

// ── Passages: a fixed text that ends when typed; streams refill for 60 s ──
{
    const run = (mode, tier, p) => K.ksNewRun(mode, tier, { p }), notes = new Set();
    ok(Object.values(K.KS_CODE).flat().every(c => Array.isArray(c) && typeof c[0] === 'string' && c[0].length > 0 && c[0].length <= 32 && !notes.has(c[0]) && notes.add(c[0])), 'every snippet has its own note of at most 32 characters');
    ok(['text', 'code'].every(m => ['easy', 'normal', 'hard'].every(t => K.KS_DESC[m][t].length === 2 && K.KS_DESC[m][t].every(x => x.length > 0))), 'every mode and tier has a menu description and a run length');
    const ce = run('code', 'easy', 5);
    eq([new Set(ce.W.map(w => w.n)).size, ce.W[0].n, ce.end], [4, 5, ce.W.length], 'Code Easy: 4 one-liners, opening with snippet p');
    ok(['normal', 'hard'].every(t => K.KS_CODE[t].every((c, p) => { const r = run('code', t, p); return r.end === r.W.length && r.W.map(w => w.t).join(' ') === K.ksCodeWords(c[1]).map(w => w.t).join(' ') && r.W.every(w => w.n === p); })), 'Code Normal and Hard: exactly one program, each word knows its snippet');
    const th = run('text', 'hard', 4), qs = [0, 1, 2].map(k => K.KS_QUOTES[(4 + k * 11) % K.KS_QUOTES.length]);
    ok(th.W.map(w => w.t).join(' ') === qs.join(' ') && new Set(qs).size === 3 && th.end === th.W.length, 'Text Hard: 3 different quotes, opening with quote p');
    ok(K.KS_QUOTES.every((q, p) => new Set([0, 1, 2].map(k => (p + k * 11) % K.KS_QUOTES.length)).size === 3), 'no Hard passage repeats a quote');
    const dr = K.ksNewRun('text', 'normal', { seed: 4, drill: ['p'] });
    eq([dr.W.length, dr.end], [40, 40], 'a drill is 40 words');
    ok(!run('text', 'normal', 1).end && run('text', 'easy', 1).W.length >= 120, 'Text Easy and Normal stay a 60 s stream');
    eq(ce.chars, ce.W.reduce((n, w) => n + w.t.length, 0) + ce.W.length - 1, 'a passage knows its length for the progress bar');
    // Typing a passage through: no refill, and nothing after the end.
    const r = run('code', 'normal', 0), n0 = r.W.length;
    for (let i = 0; i < r.W.length; i++) { type(r, r.W[i].t); if (i < r.W.length - 1) K.ksKey(r, r.W[i].nl ? 'Enter' : ' ', 0); }
    ok(K.ksDone(r) && r.W.length === n0, 'a typed passage is done and never grew');
    // A wrong last word must be fixed or committed.
    const r2 = run('code', 'normal', 1), last = r2.W.length - 1;
    for (let i = 0; i < last; i++) { type(r2, r2.W[i].t); K.ksKey(r2, r2.W[i].nl ? 'Enter' : ' ', 0); }
    type(r2, r2.W[last].t.slice(0, -1) + 'q');
    ok(!K.ksDone(r2), 'a wrong last word does not end the passage');
    K.ksKey(r2, 'Enter', 0);
    ok(K.ksDone(r2) && r2.cur === r2.end && K.ksKey(r2, 'a', 0) === null, 'its separator ends it, and keys after the end do nothing');
}

// ── Storage, bests, ghost curves, weak keys, gist keys ──
{
    const S = load({ store: {} }), st = S.ksLoad();
    eq([st.mode, st.tier, st.gh], ['text', 'normal', true], 'defaults: Text, Normal, ghost on');
    const mk = (score, keys, drill) => ({ run: { mode: 'text', tier: 'normal', p: 3, drill: drill || null, ks: { p: [10, 5, 1000], e: [40, 0, 4000] } }, sm: { score, wpm: Math.round(score / 11), acc: 97, keys, curve: [0, 5, 10], ms: 60000 } });
    let a = mk(900, 200); eq(S.ksRecord(st, a.run, a.sm).isBest, true, 'first valid run is a best');
    a = mk(800, 200); eq(S.ksRecord(st, a.run, a.sm).isBest, false, 'a lower score is not');
    a = mk(5000, 5); eq(S.ksRecord(st, a.run, a.sm).valid, false, 'under 10 keys is not saved');
    a = mk(1000, 200, ['p']); eq(S.ksRecord(st, a.run, a.sm).isBest, false, 'a drill never sets a best');
    a = { run: { mode: 'code', tier: 'hard', drill: null, ks: {} }, sm: { score: 700, wpm: 300, acc: 99, keys: 900, curve: [0] } };
    eq(S.ksRecord(st, a.run, a.sm).valid, false, 'over 250 wpm is not saved');
    eq(S.ksLoad().bests['text|normal'].score, 900, 'the best survives a reload');
    eq(S.ksLoad().gs['text|normal|3'], [900, [0, 5, 10], 60000], 'and so does that text\'s ghost, the best run on it, with its time');
    a = mk(950, 200); a.run.p = 4; S.ksRecord(st, a.run, a.sm); eq([S.ksLoad().gs['text|normal|3'][0], S.ksLoad().gs['text|normal|4'][0]], [900, 950], 'each text keeps its own ghost');
    const w = S.ksWeak(S.ksLoad());
    eq(w.map(x => x.k), ['p'], 'weak keys: missed ones with enough presses');
    ok(w[0].rate > 0.3 && w[0].ms === 100, 'weak key rate and average latency');
    st.keys = { a: [5, 5, 0] }; eq(S.ksWeak(st), [], 'too few presses to judge');
    const old = { keystorm: JSON.stringify({ bests: { 'text|easy': { score: 5 } }, curves: { 'text|easy': [0, 9] } }) }, S2 = load({ store: old }), st2 = S2.ksLoad();
    ok(!st2.curves && !JSON.parse(old.keystorm).curves && JSON.parse(old.keystorm).bests['text|easy'].score === 5, 'old per-tier ghosts are dropped on load, bests kept');
    const v1 = { keystorm: JSON.stringify({ bests: { 'code|hard': { score: 640 } }, gs: { 'code|hard|2': [640, [0, 9]], 'code|easy|0': [300, [0, 4]], 'text|hard|1': [700, [0, 8]], 'text|easy|3': [500, [0, 7]] } }) };
    const st3 = load({ store: v1 }).ksLoad(), saved = JSON.parse(v1.keystorm);
    eq([Object.keys(st3.gs), saved.v, Object.keys(saved.gs), saved.bests['code|hard'].score], [['text|easy|3'], 2, ['text|easy|3'], 640], 'v1 passage ghosts (cut at 60 s) are dropped once; stream ghosts and bests stay');
    const v2 = { keystorm: JSON.stringify({ v: 2, gs: { 'code|hard|2': [640, [0, 9], 41000] } }) };
    eq(Object.keys(load({ store: v2 }).ksLoad().gs), ['code|hard|2'], 'a v2 passage ghost is kept');
}
{
    const S = load({ store: { keystorm: '{"mode":"bogus","tier":"x","gh":false}' } }), st = S.ksLoad();
    eq([st.mode, st.tier, st.gh], ['text', 'normal', false], 'bad stored prefs fall back');
}

// ── Host: the userscript's gist collector and login restore, the bot's caps ──
{
    const R = require('./reinsert'), host = fs.readFileSync(R.TARGET, 'utf8').replace(/\r\n/g, '\n');
    const fnSrc = name => { const i = host.indexOf('    function ' + name + '('); if (i < 0) return null; const j = host.indexOf('\n    }\n', i); return host.slice(i, j + 6); };
    const gmb = fnSrc('collectGameModeBests');
    ok(!!gmb, 'the widget has its collector of bests');
    if (gmb) {
        const store = { keystorm: JSON.stringify({ bests: { 'text|normal': { score: 900 }, 'code|hard': { score: 640 }, 'text|easy': { score: 0 } } }) };
        const S = load({ store });
        const run = new Function('lsJSON', 'lsInt', 'loadPoolWinsByMode', 'QF_CAP', 'RG_PAR', 'rgMine', gmb + '\nreturn collectGameModeBests();');
        const out = run((k, f) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? f : v; } catch (_) { return f; } }, () => 0, () => ({}), 500000, {}, () => ({}));
        const ks = Object.keys(out).filter(k => k.startsWith('typist:')).sort();
        eq(ks, ['typist:hardCode', 'typist:normal'], 'host sends typist:<tier> and typist:<tier>Code, only tiers with a best');
        eq([out['typist:normal'], out['typist:hardCode']], [900, 640], 'with their scores');
        ok(ks.every(k => /^[a-z]+:[a-zA-Z]+$/.test(k)), 'keys match the bot\'s GMB_KEY');
        ok(S && !/flappy:/.test(JSON.stringify(out)), 'no Flappy mode keys');
    }
    const yml = path.join(__dirname, '..', 'github-actions-bot', '.github', 'workflows', 'sync.yml');
    if (fs.existsSync(yml)) {
        const y = fs.readFileSync(yml, 'utf8'), i = y.indexOf('const GMB_CAPS'), j = y.indexOf('function cleanModeBests', i);
        const caps = new Function(y.slice(i, j) + 'return GMB_CAPS;')();
        eq(['easy', 'normal', 'hard'].flatMap(t => [caps['typist:' + t], caps['typist:' + t + 'Code']]), [3500, 3500, 3500, 3500, 3500, 3500], 'the bot caps all six Keystorm keys at 3,500');
        ok(K.ksScore(250, 1, 'hard') < caps['typist:hard'], 'the best possible score stays under the cap');
    }
}

// ── Splice and CSS ──
{
    const css = fs.readFileSync(path.join(__dirname, 'typist-theme.css'), 'utf8');
    ok(!css.includes('`') && !css.includes('${') && !css.includes('\\'), 'CSS is safe inside the template literal (no backtick, ${ or backslash)');
    const src = load.source();
    ok(!/\(the user|20\d\d-\d\d-\d\d/.test(src), 'no work logs in the engine');
    const R = require('./reinsert'), host = fs.readFileSync(R.TARGET, 'utf8');
    if (host.includes(R.BLOCKS[0].open)) R.BLOCKS.forEach(b => { const at = R.locate(host, b); ok(R.trim(host.slice(at.start, at.end).replace(/\r\n/g, '\n')) === R.trim(R.devBlock(b, '\n')), b.name + ' copy in the userscript matches'); });
    else console.log('· not spliced into the userscript yet');
}

console.log((fail ? '✗ ' : '✓ ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
