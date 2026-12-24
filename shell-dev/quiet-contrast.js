// Contrast of every text colour in Glassmorphic Aurora (six palettes, light and dark) and Just Business, on each surface it can sit on:
// 4.5:1 or it fails. Aurora's panes are translucent, so they are checked over the plain page and over the sky at its brightest (auSky's strokes
// stacked across the band, then blurred as the filter does).
//   "C:/Program Files/nodejs/node.exe" shell-dev/quiet-contrast.js
const fs = require('fs'), path = require('path'), src = fs.readFileSync(path.join(__dirname, '../ATCShell.js'), 'utf8').replace(/\r\n/g, '\n');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('missing: ' + a); return src.slice(i, j); };
const code = cut('const ROLES =', 'const SHAPES =') + cut('const hex = h =>', '// The USA map') + cut('const MSC =', '// Cyberpunk: M3 roles')
    + 'return { ROLES, ST, SCHEMES, AURORA, AU_PAL, auroraPal, BIZ, BIZ_C, BIZ_ST, calm, calmSt, AU_CLASSIC, SKY_A, contrast, hex, auSky };';
const M = new Function('SPR', code)({}), { ROLES, ST, SCHEMES, contrast, hex } = M;
const parse = v => { const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(v); return m ? [[+m[1], +m[2], +m[3]], +m[4]] : [hex(v), 1]; };
const over = (v, bg) => { const [c, a] = parse(v), b = hex(bg); return '#' + c.map((x, i) => Math.round(x * a + b[i] * (1 - a)).toString(16).padStart(2, '0')).join(''); };
let bad = 0, n = 0, low = 99; const T = (k, name, a, b) => { const r = contrast(a, b); n++; low = Math.min(low, r); if (r < 4.5) { bad++; console.log('  ✗', k, name, a, 'on', b, r.toFixed(2)); } };
const scheme = key => { const v = SCHEMES[key].split(' '), c = {}, st = {}; ROLES.forEach((r, i) => c[r] = v[i]); ST.forEach((r, i) => st[r] = v[ROLES.length + i]); return { c, st, ink: v[ROLES.length + ST.length], fill: v[ROLES.length + ST.length + 1], onFill: v[ROLES.length + ST.length + 2] }; };
const check = (k, c, st, x, pages) => { const os = c['on-surface'], osv = c['on-surface-variant'];
    for (const [pn, page] of pages) { T(k, `text on the ${pn}`, os, page); T(k, `secondary text on the ${pn}`, osv, page);
        for (const s of ['card', 'hero', 'glass', 'nav', 'pop']) { const g = over(x[s], page), w = `${s} over the ${pn}`; T(k, 'text on ' + w, os, g); T(k, 'secondary on ' + w, osv, g); T(k, 'accent on ' + w, x.ink, g); if (s === 'hero') T(k, 'hero accent on ' + w, x['hero-ink'], g);
            for (const t of ['tile', 'tile-2']) { const y = over(x[t], g); T(k, `text on ${t}, ${w}`, os, y); T(k, `secondary on ${t}, ${w}`, osv, y); if (t === 'tile') T(k, `accent on ${t}, ${w}`, x.ink, y); }
            if (s === 'card' || s === 'pop') for (const q of ['ok', 'danger', 'low', 'tense', 'void', 'home']) T(k, q + ' on ' + w, st[q], g); } }
    T(k, 'button', x['on-fill'], x.fill); for (const q of ['ok', 'danger', 'low', 'tense', 'void', 'home']) T(k, 'on-' + q + '-container', st['on-' + q + '-container'], st[q + '-container']); };
for (const d of [true, false]) for (const p of [...Object.keys(M.AU_PAL), 'classic']) { let c, st, x;
    if (p === 'classic') { const s = scheme('aurora-' + (d ? 'dark' : 'light')); ({ c, st } = s); x = { ink: s.ink, fill: s.fill, 'on-fill': s.onFill, ...M.AURORA(d) }; } else ({ c, st, x } = M.auroraPal(M.AU_PAL[p], d));
    M.calmSt(c, st, d, x, p === 'classic' ? M.AU_CLASSIC : M.AU_PAL[p].slice(0, 2).map(h => M.calm(h, .6))); const svg = decodeURIComponent(x.mesh), stops = [...svg.matchAll(/stop-color='(#[0-9a-f]{6})'/gi)].map(m => m[1]), E = [...svg.matchAll(/translate\(0 (-?\d+)\)'[^>]*stroke-width='(\d+)' stroke-opacity='([\d.]+)'/g)].map(m => m.slice(1).map(Number)), sg = +/stdDeviation='(\d+)'/.exec(svg)[1];
    const line = Array.from({ length: 700 }, (_, i) => 1 - E.reduce((q, [y, w, o]) => Math.abs(i - 500 - y) <= w / 2 ? q * (1 - o) : q, 1)), a = Math.max(...line.map((_, i) => { let v = 0, t = 0; for (let j = -90; j <= 90; j++) { const g = Math.exp(-j * j / 2 / sg / sg); t += g; v += g * (line[i + j] || 0); } return v / t; }));
    if (!E.length) throw new Error('no strokes in auSky'); if (a > M.SKY_A) { bad++; console.log(`  ✗ ${p}: the sky peaks at ${a.toFixed(3)}, over SKY_A ${M.SKY_A}`); }
    const sky = stops.map(s => over(`rgba(${hex(s).join(',')},${a.toFixed(3)})`, c.surface)), pick = sky.sort((q, r) => contrast(c['on-surface'], q) - contrast(c['on-surface'], r))[0];
    check(p + (d ? ' dark' : ' light'), c, st, x, [['page', c.surface], ['sky', pick]]); }
{ const s = scheme('biz-light'), c = { ...s.c, ...M.BIZ_C }, st = { ...s.st, ...M.BIZ_ST }; const x = { ink: s.ink, fill: s.fill, 'on-fill': s.onFill, ...M.BIZ }; M.calmSt(c, st, false, x); check('business', c, st, x, [['page', M.BIZ.page]]); }
console.log(`quiet-contrast: ${n - bad} of ${n} pairings at 4.5:1 or more (lowest ${low.toFixed(2)})`); process.exit(bad ? 1 : 0);
