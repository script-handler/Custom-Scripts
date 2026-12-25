// Pool and the shooting range as files of their own. The widget fetches a game's file when its panel first opens and runs it inside its own
// scope; while another game has the panel it rests ("GAMES IN THEIR OWN FILES" in AttendanceTimeCheckerPlus.js).
//
//   node tools/games.js            # write ATCPool.js, ATCRange.js and the block in the widget with what it keeps of them
//   node tools/games.js --check    # exit 1 if one of the three is not what the sources say, or a name is missing on either side
//
// A push to main must carry all three together. Both games use pool's graphics and sound, so either folder's change can touch both files:
// pool-dev/reinsert.js and aim-dev/reinsert.js run this as well.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), TARGET = path.join(ROOT, 'AttendanceTimeCheckerPlus.js'), POOL = require('../pool-dev/load'), RANGE = require('../aim-dev/load');

// key: the panel's in the widget. parts: the file's sources, in order; face: what it answers with; css: its theme.
const GAMES = {
    pool: { file: 'ATCPool.js', from: 'pool-dev/', parts: POOL.GAME.map(f => 'pool-dev/' + f), css: 'pool-dev/pool-theme.css', face: 'POOL_FACE' },
    aim: { file: 'ATCRange.js', from: 'aim-dev/ and pool-dev/', parts: [...RANGE.POOL.map(f => 'pool-dev/' + f), ...RANGE.FILES.map(f => 'aim-dev/' + f)], css: 'aim-dev/range-theme.css', face: 'RG_FACE' }
};
const STAY = [...POOL.STAY.map(f => 'pool-dev/' + f), ...RANGE.STAY.map(f => 'aim-dev/' + f)];
const OPEN = '    // ═══ GAMES IN THEIR OWN FILES: WHAT STAYS HERE — made by tools/games.js from pool-dev/ and aim-dev/, do not edit here ═══', CLOSE = '    // ═══ END GAMES IN THEIR OWN FILES ═══';
const LAST = '// end of ATC game file';

const trim = s => s.replace(/\r\n/g, '\n').replace(/\n+$/, ''), eolOf = s => (s.includes('\r\n') ? '\r\n' : '\n'), hash = (s, n) => crypto.createHash('sha256').update(s).digest('hex').slice(0, n);
const read = f => trim(fs.readFileSync(path.join(ROOT, f), 'utf8')), join = parts => parts.map(read).join('\n\n');

// Why a theme cannot go into its file's template, or null.
function cssProblem(css) {
    if (css.includes('`')) return 'has a backtick, which would end the template';
    if (css.includes('${')) return 'has "${", which would start an interpolation';
    const a = css.split('{').length, b = css.split('}').length;
    return a === b ? null : 'has ' + (a - 1) + ' "{" and ' + (b - 1) + ' "}": a stray one silently ends every rule after it';
}

// Where a block's body lies between its two marks; throws rather than guess.
function locate(src, b) {
    const a = src.indexOf(b.open), z = src.indexOf(b.close);
    if (a < 0 || z < 0) throw new Error((b.name || 'block') + ': its marks were not found in AttendanceTimeCheckerPlus.js');
    if (src.indexOf(b.open, a + 1) >= 0 || src.indexOf(b.close, z + 1) >= 0) throw new Error((b.name || 'block') + ': its marks appear more than once');
    if (z < a) throw new Error((b.name || 'block') + ': the closing mark comes before the opening one');
    return { bodyStart: src.indexOf('\n', a) + 1, closeAt: z };
}

// The widget's own top-level names, roughly (a few too many do no harm): what a game's file may be leaning on.
const topNames = src => new Set([...src.matchAll(/^    (?:async )?(?:function\*? ([\w$]+).*|(?:const|let|class) (.*))$/gm)].flatMap(m => (m[1] ? [m[1]] : [...m[2].matchAll(/(?:^|, |\[|\{ )([A-Za-z_$][\w$]*)(?=\]? = |, |\] = | \} = |;| \{)/g)].map(q => q[1]))));

// Everything there is to write: { files: { key: text }, block } from the sources and the widget around the block.
function build(widget) {
    const src = widget.replace(/\r\n/g, '\n'), at = locate(src, { open: OPEN, close: CLOSE }), stay = join(STAY), top = topNames(src.slice(0, at.bodyStart) + stay + '\n' + src.slice(at.closeAt)), files = {}, list = [];
    for (const [key, g] of Object.entries(GAMES)) {
        const css = read(g.css), why = cssProblem(css), code = join(g.parts); if (why) throw new Error(g.css + ' ' + why);
        const face = code.slice(code.lastIndexOf('    const ' + g.face + ' = {'));
        // What file and widget must agree on: every name of the widget's that turns up in the game, and what the game answers with.
        const fit = hash([...new Set(code.match(/[A-Za-z_$][\w$]*/g))].filter(n => top.has(n)).sort().join() + '|' + face.replace(/\s+/g, ' '), 8);
        files[key] = `// ATC game file · ${key} · fit ${fit} · made by tools/games.js from ${g.from}: edit there, not here.
// The widget (AttendanceTimeCheckerPlus.js) fetches this when the game's panel opens and runs it inside its own scope: what the game asks
// of the widget it calls by its plain name; what the widget may call is the answer at the end.
(() => {
    'use strict';

${code}

    return Object.assign(${g.face}, { css: String.raw\`
${css}
\` });
})()
${LAST}
`;
        list.push(`        ${key}: { file: '${g.file}', v: '${hash(files[key], 12)}', fit: '${fit}' }`);
    }
    return { files, block: `    // v names this very version of a file, so that no browser takes an older one for it; fit is what file and widget must agree on.
    const GAME_FILES = {
${list.join(',\n')}
    };

${stay}
` };
}

// ── Names ─────────────────────────────────────────────────────────────
// Names a program uses and does not declare, each with its first line. acorn is the parser Node carries inside.
function freeNames(code, acorn) {
    const free = new Map(), top = new Set();
    const names = (p, out) => { if (!p) return out; if (p.type === 'Identifier') out.add(p.name); else if (p.type === 'ObjectPattern') p.properties.forEach(q => names(q.value || q.argument, out)); else if (p.type === 'ArrayPattern') p.elements.forEach(q => names(q, out)); else if (p.type === 'AssignmentPattern') names(p.left, out); else if (p.type === 'RestElement') names(p.argument, out); return out; };
    const kids = n => Object.keys(n).filter(k => k !== 'loc').flatMap(k => (Array.isArray(n[k]) ? n[k] : [n[k]])).filter(q => q && typeof q.type === 'string'), fn = n => /Function/.test(n.type);
    const vars = (n, out) => { if (n.type === 'VariableDeclaration' && n.kind === 'var') n.declarations.forEach(d => names(d.id, out)); kids(n).forEach(q => { if (!fn(q)) vars(q, out); }); return out; };
    const own = (list, out) => { list.forEach(s => { if (s.type === 'VariableDeclaration' && s.kind !== 'var') s.declarations.forEach(d => names(d.id, out)); else if (/^(Function|Class)Declaration$/.test(s.type)) out.add(s.id.name); }); return out; };
    const visit = (n, env) => {
        const go = (list, e) => list.forEach(q => { if (q) visit(q, e); }), scope = set => ({ set, up: env });
        if (n.type === 'Identifier') { for (let e = env; e; e = e.up) if (e.set.has(n.name)) return; if (!free.has(n.name)) free.set(n.name, n.loc.start.line); return; }
        if (n.type === 'MemberExpression') return go([n.object, n.computed && n.property], env);
        if (/^(Property|PropertyDefinition|MethodDefinition)$/.test(n.type)) return go([n.computed && n.key, n.value], env);
        if (/^(LabeledStatement)$/.test(n.type)) return visit(n.body, env);
        if (/^(Break|Continue)Statement$/.test(n.type)) return;
        if (fn(n)) { const e = scope(new Set(['arguments'])); if (n.id) e.set.add(n.id.name); n.params.forEach(p => names(p, e.set)); vars(n.body, e.set); if (n.body.type === 'BlockStatement') { own(n.body.body, e.set); if (!top.size) e.set.forEach(k => top.add(k)); go([...n.params, ...n.body.body], e); } else go([...n.params, n.body], e); return; }
        if (n.type === 'BlockStatement' || n.type === 'StaticBlock') return go(n.body, scope(own(n.body, new Set())));
        if (n.type === 'SwitchStatement') { visit(n.discriminant, env); return go(n.cases, scope(own(n.cases.flatMap(c => c.consequent), new Set()))); }
        if (/^For/.test(n.type)) return go(kids(n), scope(own([n.init || n.left].filter(Boolean), new Set())));
        if (n.type === 'CatchClause') return go([n.param, n.body], scope(names(n.param, new Set())));
        if (/^Class/.test(n.type)) return go([n.superClass, n.body], scope(new Set(n.id ? [n.id.name] : [])));
        go(kids(n), env);
    };
    const ast = acorn.parse(code, { ecmaVersion: 'latest', locations: true });
    visit(ast, { set: own(ast.body, vars(ast, new Set())), up: null });
    return { free, top };
}
// What a browser has of its own, beyond what Node knows too.
const BROWSER = 'window document location localStorage sessionStorage navigator screen confirm prompt alert matchMedia getComputedStyle requestAnimationFrame cancelAnimationFrame requestIdleCallback indexedDB Image Path2D DOMMatrix ResizeObserver MutationObserver AudioParam OfflineAudioContext CSSMediaRule CSSStyleRule documentPictureInPicture $ undefined'.split(' ');
// Lines about names missing on either side: a game that asks for what neither it nor the widget has, a widget that still names something only a game has.
function nameProblems(widget, files, acorn) {
    const known = new Set([...Object.getOwnPropertyNames(globalThis), ...BROWSER]), out = [], w = freeNames(widget, acorn);
    for (const [n, line] of w.free) if (!known.has(n)) out.push('the widget uses ' + n + ' (line ' + line + '), which it does not have');
    for (const [key, text] of Object.entries(files)) for (const [n, line] of freeNames(text, acorn).free) if (!known.has(n) && !w.top.has(n)) out.push(GAMES[key].file + ' uses ' + n + ' (line ' + line + '), which neither it nor the widget has');
    return out;
}

// For the stand-in portals of the browser tests: a game file's text for an address, or null. probe: { key: code put inside the file, ahead of its answer }.
function serve(url, probe) {
    const hit = Object.entries(GAMES).find(([, g]) => url.includes('/' + g.file)); if (!hit) return null;
    const s = fs.readFileSync(path.join(ROOT, hit[1].file), 'utf8'), at = s.lastIndexOf('    return Object.assign('); return s.slice(0, at) + ((probe && probe[hit[0]]) || '') + s.slice(at);
}

// …and sent to a page that asks for it over DevTools; false if the address is none of them. send: (method, params).
function lend(send, requestId, url, probe) {
    const text = serve(url, probe); if (text === null) return false;
    send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Content-Type', value: 'text/plain; charset=utf-8' }], body: Buffer.from(text).toString('base64') }); return true;
}

// The widget with the block renewed, in its own line ends.
function renewed(widget, block) { const eol = eolOf(widget), at = locate(widget, { open: OPEN, close: CLOSE }); return widget.slice(0, at.bodyStart) + block.replace(/\n/g, eol) + widget.slice(at.closeAt); }

function main(argv = process.argv.slice(2)) {
    const check = argv.includes('--check'), widget = fs.readFileSync(TARGET, 'utf8'); let bad = 0, wrote = 0, B;
    try { B = build(widget); } catch (e) { console.error('✗ ' + e.message); process.exit(1); }
    const put = (name, file, was, now, size) => {
        if (was !== null && trim(was) === trim(now)) { console.log('· ' + name + ' up to date'); return; }
        if (check) { console.error('✗ ' + name + ' is not what the sources say: run node tools/games.js'); bad++; return; }
        fs.writeFileSync(file, now); wrote++; console.log('✓ ' + name + ' written (' + size(now) + ')');
    }, size = s => s.split('\n').length.toLocaleString('en-US') + ' lines, ' + Math.round(Buffer.byteLength(s) / 1000) + ' KB', eol = eolOf(widget);
    for (const [key, g] of Object.entries(GAMES)) { const f = path.join(ROOT, g.file); put(g.file, f, fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null, B.files[key].replace(/\n/g, eol), size); }
    put('the widget', TARGET, widget, renewed(widget, B.block), size);
    // Node lends its parser only to a process started for it.
    try { console.log(execFileSync(process.execPath, ['--expose-internals', __filename, '--names'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()); } catch (e) { console.error((e.stdout || '').trim() || '✗ names not checked: ' + String(e.stderr || e.message).trim().split('\n')[0]); bad++; }
    if (wrote) console.log('\n  Now run pool-dev/pool-verify.js and aim-dev/range-verify.js');
    if (bad) process.exit(1);
}

module.exports = { GAMES, STAY, OPEN, CLOSE, LAST, TARGET, build, renewed, locate, trim, eolOf, cssProblem, topNames, freeNames, nameProblems, serve, lend, main };
if (require.main === module) {
    if (!process.argv.includes('--names')) main();
    else {
        const acorn = require('internal/deps/acorn/acorn/dist/acorn'), widget = fs.readFileSync(TARGET, 'utf8').replace(/\r\n/g, '\n'), out = nameProblems(widget, build(widget).files, acorn);
        console.log(out.length ? out.map(l => '✗ ' + l).join('\n') : '· every name is there, on both sides'); process.exit(out.length ? 1 : 0);
    }
}
