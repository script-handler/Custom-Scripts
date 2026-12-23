// Contrast of every Cyberpunk text pairing (ATCShell's cyber()) for the built-in palettes, at each Effects level: 4.5:1 or it fails.
//   "C:/Program Files/nodejs/node.exe" shell-dev/cyber-contrast.js
const fs = require('fs'), path = require('path'), src = fs.readFileSync(path.join(__dirname, '../ATCShell.js'), 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('missing: ' + a); return src.slice(i, j); };
const code = ['const hex = h =>', 'const rgba =', 'const mix =', 'const lum =', 'const contrast =', 'const lift ='].map(k => src.split('\n').find(l => l.startsWith(k))).join('\n')
    + "\nconst MSC=n=>`var(--md-sys-color-${n})`,CSS={supports:()=>true},SPR={sf:'',xf:''},CYD='x';\n" + cut('const CY = [', '// LIQUID GLASS (') + '\nreturn { cyber, contrast };';
const { cyber, contrast } = new Function(code)(), { CYBER_PALETTES: PAL } = require('../cyber-dev/load').load();
let bad = 0, n = 0, low = 99;
for (const k in PAL) for (const cyFx of ['perf', 'calm', 'full']) {
    const { c, st, x } = cyber({ ...PAL[k], cyFx, cyberGlowIntensity: .6 }), bases = ['surface', 'surface-container-low', 'surface-container', 'surface-container-high', 'surface-container-highest'].map(r => [r, c[r]]).concat([['tile', x.tile]]);
    const T = (name, a, b) => { const r = contrast(a, b); n++; low = Math.min(low, r); if (r < 4.5) { bad++; console.log('  ✗', k, cyFx, name, a, 'on', b, r.toFixed(2)); } };
    for (const [bn, b] of bases) { for (const r of ['on-surface', 'on-surface-variant', 'primary', 'tertiary', 'error']) T(r + ' on ' + bn, c[r], b); T('countdown on ' + bn, x.cd, b); for (const s of ['ok', 'low', 'tense', 'void', 'home', 'danger']) T(s + ' on ' + bn, st[s], b); }
    for (const r of ['primary', 'secondary', 'tertiary']) { T('on-' + r, c['on-' + r], c[r]); T('on-' + r + '-container', c['on-' + r + '-container'], c[r + '-container']); }
    for (const s of ['ok', 'low', 'tense', 'void', 'home', 'danger']) T('on-' + s + '-container', st['on-' + s + '-container'], st[s + '-container']); T('error plate', c['on-error-container'], c['error-container']);
    T('fill', x['on-fill'], x.fill); T('tile-2', x['on-tile-2'], x['tile-2']); T('tile-3', x['on-tile-3'], x['tile-3']); T('level chip', PAL[k].cyberBgPrimary, x.cd);
}
console.log(`cyber-contrast: ${n - bad} of ${n} pairings at 4.5:1 or more (lowest ${low.toFixed(2)})`); process.exit(bad ? 1 : 0);
