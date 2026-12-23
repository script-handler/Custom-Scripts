// Contrast of every Liquid Glass text colour (ATCShell's liquid()) on the brightest glass the engine can draw, over a pure white wallpaper
// (LG_CAP, checked against the shader's own cap), on solid dark glass, and on the white buttons: 4.5:1 or it fails.
//   "C:/Program Files/nodejs/node.exe" shell-dev/liquid-contrast.js
const fs = require('fs'), path = require('path'), src = fs.readFileSync(path.join(__dirname, '../ATCShell.js'), 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('missing: ' + a); return src.slice(i, j); }, line = k => src.split('\n').find(l => l.startsWith(k));
const code = cut('const hex = h =>', 'const MSC =') + ['const lift =', 'const W = a =>'].map(line).join('\n') + "\nconst CSS={supports:()=>true},MESH_AT=[],meshOf=()=>'';\n"
    + cut('const LG_GH =', '// MATERIAL YOU dynamic colour: a compact') + '\nreturn { liquid, contrast, LG_CAP, LG_PAL };';
const { liquid, contrast, LG_CAP, LG_PAL } = new Function('matchMedia', 'D', 'H', code)(() => ({ addEventListener() {} }), {}, {});
let bad = 0, n = 0, low = 99; const T = (k, name, a, b) => { const r = contrast(a, b); n++; low = Math.min(low, r); if (r < 4.5) { bad++; console.log('  ✗', k, name, a, 'on', b, r.toFixed(2)); } };
const cap = +/u_cap, ([\d.]+) \//.exec(src)[1], top = Math.round(cap * (1 - Math.exp(-1 / cap)) * 255); if (top > parseInt(LG_CAP.slice(1, 3), 16)) { bad++; console.log(`  ✗ the shader lets white through at ${top}, brighter than LG_CAP ${LG_CAP}`); }
const PAL = { ...Object.fromEntries(Object.keys(LG_PAL).map(k => [k, { lgPalette: k }])), 'custom, dark': { lgPalette: 'custom', lgAccent: '#200000', lgInk: '#000000', lgHi: '#ffffff' }, 'custom, light': { lgPalette: 'custom', lgAccent: '#ffff00', lgInk: '#445566', lgHi: '#ffffff' } };
for (const k in PAL) { const { c, st, x } = liquid(PAL[k]);
    for (const [name, v] of [['text', '#FFFFFF'], ['secondary text', c['on-surface-variant']], ...['primary', 'secondary', 'tertiary', 'error'].map(r => [r, c[r]]), ...['ok', 'danger', 'low', 'tense', 'void', 'home'].map(s => [s, st[s]])]) { T(k, name + ' on glass', v, LG_CAP); T(k, name + ' on solid glass', v, x.pop); }
    T(k, 'button', x['on-fill'], x.fill); for (const s of ['ok', 'low', 'tense', 'void', 'home', 'danger']) T(k, 'on-' + s + '-container', st['on-' + s + '-container'], st[s + '-container']); }
console.log(`liquid-contrast: ${n - bad} of ${n} pairings at 4.5:1 or more (lowest ${low.toFixed(2)})`); process.exit(bad ? 1 : 0);
