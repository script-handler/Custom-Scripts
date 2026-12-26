    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — PLACES (what every place out of doors is made with: the street, the yard, the island; on range-gl.js and range-body.js)
    // ═══════════════════════════════════════════════════════════════════
    // A place is a card in RK_PLACES. What the rules know of it, without drawing, for the server too: name, room (its echo and noise: range-noise.js), world(). How it looks:
    //   build(w)      its pieces, put together with rkKit (rkProps: barrels, cars, tyres …), answered by rkDone; marks(w): what lies on the ground (rkDabs)
    //   src           its own programs, made on the first visit to it: rkTiles what things are made of, rkLook how they are lit, rkSky what is behind them
    //   tile, tiles   the program that paints its surfaces, how many there are
    //   cells, sheet  where its pictures are on a sheet of 2048 px; b => the steps that paint them (b: rkBrush)
    //   sky, shine    mk => a canvas: its outline all round (tSky), what wet ground mirrors (tGlow)
    // An event names it: hall: 'town', world: rtWorld, ready: G => rkReady(G, 'town'). Its textures are its own: made on the first visit, a step a frame, hooked up whenever it is entered.
    const RK_PLACES = {};
    // What stands in a world's way: solid(x0, x1, y0, y1, how high, kind, soft: the light passes it, more), at(middle, half of each side, …). turned: something at an angle: small squares
    // along it for whoever walks into it, itself for the light (w.casts). hx, hy: half its width and length; high: as the light sees it; thing: which of w.things.
    const rkStand = w => {
        const solid = (x0, x1, y0, y1, h, kind, soft, more) => w.solids.push(Object.assign({ x0, x1, y0, y1, h, kind, soft }, more)), at = (x, y, hx, hy, h, kind, soft, more) => solid(x - hx, x + hx, y - hy, y + hy, h, kind, soft, more);
        const turned = (x, y, yaw, hx, hy, h, kind, high = h, thing) => { const c = Math.cos(yaw), q = Math.sin(yaw), nx = Math.max(1, Math.round(hx / 0.4)), ny = Math.max(1, Math.round(hy / 0.4)), k = Math.max(hx / nx, hy / ny) * 0.92; w.casts.push([x, y, yaw, hx, hy, high]); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const u = (2 * i + 1 - nx) * hx / nx, v = (2 * j + 1 - ny) * hy / ny; at(x + u * c + v * q, y - u * q + v * c, k, k, h, kind, true, { part: true, thing }); } };
        return { solid, at, turned };
    };
    // How high things stand at a point, as they look, not as they are walked into: for hands and knees on them, and what bounces off. 99: a house, or out of the place. cars, walls, bins, heaps: [x, y, yaw …] as rkProps builds them;
    // slabs: boxes at an angle [x, y, yaw, half across, half along, how high].
    function rkTop(w, { cars = [], walls = [], bins = [], heaps = [], slabs = [] }) {
        const boxes = w.solids.filter(s => !s.part && s.kind !== 'heap' && s.kind !== 'barrel'), mid = (a, b, k) => a + (b - a) * k, CAR = [[-2.33, 0.6], [-2.2, 0.96], [-1.44, 1.01], [-0.74, 1.42], [0.4, 1.38], [1.12, 0.94], [2.27, 0.76], [2.33, 0.5]];
        return (x, y) => {
            if (w.at(Math.floor(x), Math.floor(y)) === ' ') return 99; let h = 0; for (const b of boxes) if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) h = Math.max(h, b.h > 4 ? 99 : b.h);
            const at = (X, Y, a, r) => { const dx = x - X, dy = y - Y; if (dx * dx + dy * dy > r * r) return null; const c = Math.cos(a), s = Math.sin(a); return [Math.abs(dx * c - dy * s), dx * s + dy * c]; };
            for (const [X, Y, a] of cars) { const q = at(X, Y, a, 2.5); if (!q || q[0] > 0.88 || Math.abs(q[1]) >= 2.33) continue; let i = 1; while (q[1] > CAR[i][0]) i++; let z = mid(CAR[i - 1][1], CAR[i][1], (q[1] - CAR[i - 1][0]) / (CAR[i][0] - CAR[i - 1][0])); if (q[0] > 0.66 && q[1] > -1.44 && q[1] < 1.12) { const belt = mid(1.01, 0.94, (q[1] + 1.44) / 2.56); z = Math.min(z, belt + (0.88 - q[0]) / 0.22 * (1.4 - belt)); } h = Math.max(h, z); }
            for (const [X, Y, a] of walls) { const q = at(X, Y, a, 1.05); if (q && q[0] < 0.3 && Math.abs(q[1]) < 1) h = Math.max(h, q[0] < 0.1 ? 0.84 : q[0] < 0.17 ? mid(0.84, 0.34, (q[0] - 0.1) / 0.07) : mid(0.34, 0.1, (q[0] - 0.17) / 0.13)); }
            for (const [X, Y, a] of bins) { const q = at(X, Y, a, 1.1); if (q && q[0] < 0.95 && Math.abs(q[1]) < 0.5) h = Math.max(h, 1.22 + q[1] * 0.2); }
            for (const [X, Y, a, hx, hy, z] of slabs) { const q = at(X, Y, a, Math.hypot(hx, hy)); if (q && q[0] < hx && Math.abs(q[1]) < hy) h = Math.max(h, z > 4 ? 99 : z); }
            for (const s of w.solids) if (s.kind === 'barrel' && Math.hypot(x - (s.x0 + s.x1) / 2, y - (s.y0 + s.y1) / 2) < 0.3) h = Math.max(h, 0.88);
            for (const [X, Y, a, b, z] of heaps) { const d = 1 - ((x - X) / a) ** 2 - ((y - Y) / b) ** 2; if (d > 0) h = Math.max(h, 0.9 * z * Math.pow(d, 0.8)); }
            return h;
        };
    }

    // ── To the eye ────────────────────────────────────────────────────
    // A material: one of the place's surfaces, 0–15, or 16, a picture on its sheet, whose alpha glows; and its colour in 15 bits. These numbers mean the same in every place, because rkProps
    // and the programs count on them: 0, 1 the ground, 2 brick, 3 concrete, 6 boards, 7 rubble, 8 painted metal, 9 cloth, 10 dark glass, 11 a cut-out (chain link).
    const rkInk = (tile, hex) => tile + 32 * [5, 3, 1].reduce((s, i) => s * 32 + Math.round(parseInt(hex.slice(i, i + 2), 16) / 255 * 31), 0);
    // A corner of a picture on a sheet, cells: { name: [x, y, w, h] } in px: a, b from 0 to 1, right and up; a little inside, for the smaller copies.
    const rkSpot = cells => (name, a, b) => { const [x, y, w, h] = cells[name], e = 1.5; return [(x + e + a * (w - 2 * e)) / 2048, (y + e + (1 - b) * (h - 2 * e)) / 2048]; };
    const RK_SIZE = [4, 3, 2, 4, 4, 2, 2, 2, 3, 2, 2, 1];    // metres after which a surface repeats

    // The pieces a place is put together from. o: { seed, cells, lamp: a point of the sheet that glows white [u, v], sizes, round: light goes smoothly round its tubes }. spans: which pieces a thing is made of, for its wreck.
    function rkKit(o) {
        const spot = rkSpot(o.cells), SIZE = o.sizes || RK_SIZE, spans = {}, faces = [], cuts = [], rnd = ppRandom(o.seed), pick = l => l[Math.floor(rnd() * l.length)], add = (a, b, k) => a.map((v, i) => v + b[i] * k), len = (a, b) => Math.hypot(...pcSub(a, b));
        // Where what is being built stands: turned like a yaw, its own y ahead, its own x to the right.
        let T = p => p, Tn = n => n;
        const place = (x, y, yaw = 0, z = 0) => { const c = Math.cos(yaw), s = Math.sin(yaw); T = p => [x + p[0] * c + p[1] * s, y - p[0] * s + p[1] * c, z + p[2]]; Tn = n => [n[0] * c + n[1] * s, n[1] * c - n[0] * s, n[2]]; }, home = () => { T = p => p; Tn = n => n; };
        // Four corners (round it), what of, where its picture runs, texels of light a metre. No slope given: worked out; a function: one for each corner (a, b: 0 or 1).
        const quad = (p, m, uv, d = 4, n) => { p = p.map(T); const own = n, turn = Tn; n = n && n.call ? (a, b) => turn(own(a, b)) : n ? Tn(n) : pcNorm(pcCross(pcSub(p[1], p[0]), pcSub(p[3], p[0]))); faces.push({ p, n, m, w: Math.max(2, Math.ceil(Math.max(len(p[0], p[1]), len(p[3], p[2])) * d)), h: Math.max(2, Math.ceil(Math.max(len(p[0], p[3]), len(p[1], p[2])) * d)), at: (a, b) => [0, 1, 2].map(i => (p[0][i] * (1 - a) + p[1][i] * a) * (1 - b) + (p[3][i] * (1 - a) + p[2][i] * a) * b), uv: (a, b) => [(uv[0][0] * (1 - a) + uv[1][0] * a) * (1 - b) + (uv[3][0] * (1 - a) + uv[2][0] * a) * b, (uv[0][1] * (1 - a) + uv[1][1] * a) * (1 - b) + (uv[3][1] * (1 - a) + uv[2][1] * a) * b] }); };
        // A flat piece from a corner and two sides, its tile repeating every size metres; the same with a picture.
        const flat = (o, u, v, m, size, d, n) => { if (!size || size === 2) size = SIZE[m % 32] || 2; const a = Math.hypot(...u) / size, b = Math.hypot(...v) / size, s = rnd(), t = rnd(); quad([o, add(o, u, 1), add(add(o, u, 1), v, 1), add(o, v, 1)], m, [[s, t], [s + a, t], [s + a, t + b], [s, t + b]], d, n); };
        const pic = (o, u, v, name, ink = '#FFFFFF', d) => quad([o, add(o, u, 1), add(add(o, u, 1), v, 1), add(o, v, 1)], rkInk(16, ink), [spot(name, 0, 0), spot(name, 1, 0), spot(name, 1, 1), spot(name, 0, 1)], d);
        const box = (x0, x1, y0, y1, z0, z1, m, o = {}) => { const X = [x1 - x0, 0, 0], Y = [0, y1 - y0, 0], Z = [0, 0, z1 - z0], s = o.size || 2, d = o.d || 4; flat([x0, y0, z0], X, Z, m, s, d); flat([x1, y1, z0], add([0, 0, 0], X, -1), Z, m, s, d); flat([x0, y1, z0], add([0, 0, 0], Y, -1), Z, m, s, d); flat([x1, y0, z0], Y, Z, m, s, d); if (!o.open) flat([x0, y0, z1], X, Y, o.top || m, s, d); if (z0 > 0.3) flat([x0, y1, z0], X, add([0, 0, 0], Y, -1), o.under || m, s, d); };
        const tube = (a, b, r0, r1, n, m, d = 3) => { const u = pcNorm(pcSub(b, a)), x = pcNorm(pcCross(u, Math.abs(u[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), y = pcCross(u, x), at = (c, r, i) => { const t = i / n * 6.2832; return add(add(c, x, r * Math.cos(t)), y, r * Math.sin(t)); }; for (let i = 0; i < n; i++) quad([at(a, r0, i), at(a, r0, i + 1), at(b, r1, i + 1), at(b, r1, i)], m, [[i / n, 0], [(i + 1) / n, 0], [(i + 1) / n, len(a, b) / 2], [i / n, len(a, b) / 2]], d, o.round ? q => { const t = (i + q) / n * 6.2832; return add(x.map(v => v * Math.cos(t)), y, Math.sin(t)); } : undefined); };
        const cut = (o, u, v, m, size) => { const p = [o, add(o, u, 1), add(add(o, u, 1), v, 1), add(o, v, 1)].map(T), a = Math.hypot(...u) / size, b = Math.hypot(...v) / size, n = pcNorm(pcCross(pcSub(p[1], p[0]), pcSub(p[3], p[0]))); [0, 1, 2, 0, 2, 3].forEach(i => cuts.push(...p[i], ...n, m, 0, 0, [0, a, a, 0][i], [0, 0, b, b][i])); };
        const own = (i, f) => { const a = faces.length; f(); spans[i] = [a, faces.length]; };
        return Object.assign({ spot, spans, faces, cuts, rnd, pick, add, len, place, home, quad, flat, pic, box, tube, cut, own }, o);
    }
    // What stands about in more than one place. Its pictures: rkCarArt.
    function rkProps({ spot, lamp, faces, rnd, pick, add, place, home, quad, box, tube }) {
        const RUBBER = rkInk(0, '#4C4C4E'), DARK = rkInk(8, '#2B2D31'), brick = h => rkInk(2, h), stone = h => rkInk(3, h);
        // A concrete barrier, 2 m along y, where place() says.
        const barrier = m => { const q = [[0.3, 0], [0.3, 0.1], [0.17, 0.34], [0.1, 0.84]]; for (const s of [1, -1]) { for (let i = 1; i < 4; i++) { const [a, z0] = q[i - 1], [b, z1] = q[i]; quad(s > 0 ? [[a, -1, z0], [a, 1, z0], [b, 1, z1], [b, -1, z1]] : [[-a, 1, z0], [-a, -1, z0], [-b, -1, z1], [-b, 1, z1]], m, [[0, z0], [1, z0], [1, z1], [0, z1]], 6); quad(s > 0 ? [[a, 1, z0], [-a, 1, z0], [-b, 1, z1], [b, 1, z1]] : [[-a, -1, z0], [a, -1, z0], [b, -1, z1], [-b, -1, z1]], m, [[0, z0], [0.3, z0], [0.3, z1], [0, z1]], 5); } } quad([[-0.1, -1, 0.84], [0.1, -1, 0.84], [0.1, 1, 0.84], [-0.1, 1, 0.84]], m, [[0, 0], [0.1, 0], [0.1, 1], [0, 1]], 5); };
        // A barrel. A red one, which blows up: closed, a yellow band, the sign for what burns on three sides.
        const drum = (x, y, m, lid) => { tube([x, y, 0], [x, y, 0.88], 0.29, 0.29, 12, m, 6); [0.02, 0.3, 0.58, 0.85].forEach(z => tube([x, y, z], [x, y, z + 0.035], 0.305, 0.305, 12, m, 3)); quad([[x - 0.27, y - 0.2, 0.8], [x + 0.27, y - 0.2, 0.8], [x + 0.27, y + 0.2, 0.8], [x - 0.27, y + 0.2, 0.8]], lid, [[0, 0], [0.3, 0], [0.3, 0.3], [0, 0.3]], 4); };
        const bomb = (x, y, i = 0) => {
            const m = rkInk(8, '#E63226'), z0 = 0.335, z1 = 0.58; drum(x, y, m, m); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.2832, b = (k + 1) / 12 * 6.2832, L = 0.86; quad([[x, y, L], [x + 0.29 * Math.cos(a), y + 0.29 * Math.sin(a), L], [x + 0.29 * Math.cos(b), y + 0.29 * Math.sin(b), L], [x, y, L]], m, [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0]], 4, [0, 0, 1]); }
            tube([x, y, z0], [x, y, z1], 0.294, 0.294, 12, rkInk(8, '#FFD23C'), 5);
            for (let s = 0; s < 3; s++) for (let k = 0; k < 2; k++) { const at = q => { const a = (s * 4 + q + (i % 3)) / 12 * 6.2832; return [x + 0.298 * Math.cos(a), y + 0.298 * Math.sin(a)]; }, A = at(k), B = at(k + 1); quad([[...A, z0 - 0.02], [...B, z0 - 0.02], [...B, z1 + 0.02], [...A, z1 + 0.02]], rkInk(16, '#FFFFFF'), [spot('flam', k / 2, 0), spot('flam', (k + 1) / 2, 0), spot('flam', (k + 1) / 2, 1), spot('flam', k / 2, 1)], 8); }
        };
        // A rubbish bag; a lump of masonry; a heap where a wall came down; a cone; a tyre lying; a bare tree.
        const bag = (x, y, r) => { const n = 9, m = rkInk(10, pick(['#5C6068', '#4C5450'])), sq = 0.75 + 0.35 * rnd(), at = (i, j) => { const a = i / n * 6.2832, t = j / 5 * 1.5708, q = r * (j === 5 ? 0.05 : j === 4 ? 0.16 : Math.pow(Math.cos(t), 0.7) * (0.9 + 0.13 * Math.sin(a * 3 + x * 9 + j) + 0.10 * Math.sin(a * 5 - j * 2 + y * 7))); return [x + q * Math.cos(a), y + q * Math.sin(a) * sq, r * (j === 5 ? 1.12 : j === 4 ? 0.90 : 0.86 * Math.sin(t))]; }; for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) quad([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], m, [[i / n, j / 5], [(i + 1) / n, j / 5], [(i + 1) / n, (j + 1) / 5], [i / n, (j + 1) / 5]], 5); };
        const chunk = (x, y, z, s) => { place(x, y, rnd() * 6, z); box(-s, s, -s * (0.5 + 0.5 * rnd()), s * 0.6, 0, s * (0.6 + 0.5 * rnd()), pick([brick('#C9AFA2'), stone('#A9A498'), stone('#8E897E')]), { d: 6, size: 1 }); home(); };
        const heap = (x, y, rx, ry, h) => { const N = 9, at = (i, j) => { const a = i / N * 2 - 1, b = j / N * 2 - 1, d = Math.max(0, 1 - a * a - b * b), k = Math.sin(i * 12.9 + j * 78.2 + x) * 43758.5; return [x + a * rx, y + b * ry, d <= 0 ? -0.02 : h * Math.pow(d, 0.8) * (0.7 + 0.6 * (k - Math.floor(k)))]; }; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; if (p.some(q => q[2] > 0)) quad(p, rkInk(7, '#D6CEC2'), p.map(q => [q[0] / 1.6, q[1] / 1.6]), 6); } for (let i = 0; i < 16 * rx; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()); chunk(x + 1.15 * rx * r * Math.cos(a), y + 1.15 * ry * r * Math.sin(a), Math.max(0, h * (1 - r * r) * 0.6 - 0.05), 0.07 + 0.12 * rnd()); } };
        const cone = (x, y) => { const m = rkInk(8, '#E0632A'); box(x - 0.17, x + 0.17, y - 0.17, y + 0.17, 0, 0.03, m, { d: 5 }); tube([x, y, 0.03], [x, y, 0.62], 0.12, 0.025, 8, m, 5); tube([x, y, 0.28], [x, y, 0.42], 0.083, 0.055, 8, rkInk(8, '#F2F0E8'), 4); };
        const tyre = (x, y, z = 0) => { tube([x, y, z], [x, y, z + 0.19], 0.33, 0.33, 12, RUBBER, 5); for (let i = 0; i < 12; i++) { const at = (i, r) => [x + r * Math.cos(i * 0.5236), y + r * Math.sin(i * 0.5236), z + (r > 0.25 ? 0.19 : 0.12)]; quad([at(i, 0.17), at(i, 0.33), at(i + 1, 0.33), at(i + 1, 0.17)], RUBBER, [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], 5); } };
        const grow = (p, d, l, r, n) => { const e = add(p, d, l); tube(p, e, r, r * 0.68, n > 3 ? 7 : 4, rkInk(6, '#6A5A4C'), n > 3 ? 4 : 1.5); if (n) for (let i = 0; i < (n > 3 ? 3 : 2); i++) { const a = rnd() * 6.28, k = 0.45 + 0.35 * rnd(); grow(e, pcNorm([d[0] + k * Math.cos(a), d[1] + k * Math.sin(a), d[2] + 0.15 * rnd()]), l * (0.68 + 0.14 * rnd()), r * 0.64, n - 1); } };
        // A car: art its side on the sheet, kind: 'cop' with lights on its roof, 'burnt' on bare rims. A wheel's face, twelve corners round.
        const S = [[2.24, 0.3], [2.33, 0.52], [2.27, 0.76], [1.12, 0.94], [0.4, 1.38], [-0.74, 1.42], [-1.44, 1.01], [-2.2, 0.96], [-2.31, 0.62], [-2.24, 0.3]], HW = [0.8, 0.85, 0.86, 0.88, 0.66, 0.66, 0.88, 0.86, 0.85, 0.8];
        const wheel = (x, y, z, r, s, ink) => { const at = i => { const a = i / 12 * 6.2832; return [Math.cos(a), Math.sin(a)]; }; for (let i = 0; i < 12; i += 2) { const q = [[0, 0], at(i), at(i + 1), at(i + 2)]; quad(q.map(([a, b]) => [x, y + s * a * r, z + b * r]), rkInk(16, ink), q.map(([a, b]) => spot('wheel', 0.5 + 0.48 * a, 0.5 + 0.48 * b)), 6); } };
        const car = (x, y, yaw, art, ink, kind) => {
            place(x, y, yaw); const m = rkInk(8, ink), glass = rkInk(10, kind === 'burnt' ? '#3A3026' : '#C4D4DA'), at = (i, s) => [s * HW[i], S[i][0], S[i][1]], uv = (y, z) => spot(art, (y + 2.4) / 4.8, (z - 0.16) / 1.32);
            for (let i = 1; i < S.length; i++) { const p = [at(i - 1, 1), at(i - 1, -1), at(i, -1), at(i, 1)], l = Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]) / 2; if (i < 3 || i > 7) { const c = i < 3 ? 'nose' : 'tail', v = z => Math.min(1, (z - 0.3) / 0.5); quad(p, rkInk(16, i < 3 && kind === 'burnt' ? '#4A3A32' : ink), i < 3 ? [[0, v(S[i - 1][1])], [1, v(S[i - 1][1])], [1, v(S[i][1])], [0, v(S[i][1])]].map(q => spot(c, ...q)) : [[1, v(S[i - 1][1])], [0, v(S[i - 1][1])], [0, v(S[i][1])], [1, v(S[i][1])]].map(q => spot(c, ...q)), 6); } else quad(p, i === 4 || i === 6 ? glass : m, [[0, 0], [0.88, 0], [0.88, l], [0, l]], 6); }
            for (const s of [1, -1]) {
                const side = (a, b, c, d) => { const p = [a, b, c, d].map(([yy, z, xx]) => [s * xx, yy, z]), t = [a, b, c, d].map(([yy, z]) => uv(yy, z)); if (s > 0) quad(p, rkInk(16, ink), t, 6); else quad([p[1], p[0], p[3], p[2]], rkInk(16, ink), [t[1], t[0], t[3], t[2]], 6); };
                side([-2.28, 0.3, 0.82], [2.28, 0.3, 0.82], [2.3, 0.62, 0.88], [-2.31, 0.62, 0.88]); side([-2.31, 0.62, 0.88], [2.3, 0.62, 0.88], [2.27, 0.76, 0.87], [-2.2, 0.96, 0.87]); side([-2.2, 0.96, 0.87], [2.27, 0.76, 0.87], [1.12, 0.94, 0.88], [-1.44, 1.01, 0.88]); side([-1.44, 1.01, 0.88], [1.12, 0.94, 0.88], [0.4, 1.38, 0.66], [-0.74, 1.42, 0.66]);
                for (const yy of [1.42, -1.42]) { const flatTyre = rnd() < 0.4 || kind === 'burnt', r = 0.33, z = flatTyre ? 0.27 : 0.33; tube([s * 0.66, yy, z], [s * 0.9, yy, z], r, r, 12, RUBBER, 4); wheel(s * 0.905, yy, z, r, s, kind === 'burnt' ? '#5A4438' : '#FFFFFF'); }
            }
            quad([[-0.8, -2.2, 0.28], [0.8, -2.2, 0.28], [0.8, 2.2, 0.28], [-0.8, 2.2, 0.28]], DARK, [[0, 0], [1, 0], [1, 2], [0, 2]], 2, [0, 0, -1]);
            if (kind === 'cop') { box(-0.56, 0.56, -0.32, -0.08, 1.42, 1.53, DARK, { d: 5 }); [[-0.55, '#FF3A30'], [0.09, '#3A6CFF']].forEach(([a, c]) => box(a, a + 0.46, -0.31, -0.09, 1.44, 1.56, rkInk(16, c), { d: 4 })); faces.slice(-10).forEach(f => { f.uv = () => lamp; }); }
            home();
        };
        return { barrier, drum, bomb, bag, chunk, heap, cone, tyre, grow, wheel, car };
    }
    // What a build answers (range-gl.js): its pieces with their light laid out, how high things stand (for the light; 4 m and more: a house), the lamps as a wet floor mirrors them.
    // K: the kit; o: { box: [x0, y0, x1, y1] the ground, its first piece; lamps: [[x, y, z]]; fires: [[x, y, z, how big]]; glows, 8 at most: [[x, y, z, strength, r, g, b, how fast they fade]];
    // sun: as rkSun wants it; day: with a sun that throws crisp shadows (rkDay); air: the haze's colour; haze: how thick; reach: how far you see; look, sky: its programs; and whatever else rglDraw knows }.
    // Two flat pieces in one plane flicker where they overlap: neither is in front. Each goes a hair towards the side it faces, by less than you see at its edges: one laid on another 2 mm above it, 4 a large
    // one, the two sides of a sheet 6 out each (50 m off the depth is no finer), a thing on what it stands on half a millimetre. aim-dev/flicker.js looks for what is left.
    function rkSettle(faces) {
        const all = [];
        for (let i = 1; i < faces.length; i++) {
            const f = faces[i]; if (f.n.call) continue; const [A, B, C, D] = f.p || [f.at(0, 0), f.at(1, 0), f.at(1, 1), f.at(0, 1)], x = C[0] - A[0], y = C[1] - A[1], z = C[2] - A[2], X = D[0] - B[0], Y = D[1] - B[1], Z = D[2] - B[2]; let a = y * Z - z * Y, b = z * X - x * Z, c = x * Y - y * X, l = Math.sqrt(a * a + b * b + c * c);
            if (l < 0.004) continue; a /= l; b /= l; c /= l; if (Math.abs(a * (B[0] - A[0]) + b * (B[1] - A[1]) + c * (B[2] - A[2])) > 1e-3) continue;    // under 20 cm², or not flat
            const k = Math.abs(c) > 0.7 ? 2 : Math.abs(b) > 0.7 ? 1 : 0, s = [a, b, c][k] < 0 ? -1 : 1, d = s * (a * A[0] + b * A[1] + c * A[2]), g = (k + 1) % 3, h = (k + 2) % 3, q = [A[g], A[h], B[g], B[h], C[g], C[h], D[g], D[h]], turn = a * f.n[0] + b * f.n[1] + c * f.n[2] < 0 ? -1 : 1;
            all.push({ f, i, big: l > 1, by: (((k * 401 + Math.round(s * a * 200) + 200) * 401 + Math.round(s * b * 200) + 200) * 401 + Math.round(s * c * 200) + 200) * 1e6 + (d + 400) * 1000, side: s * turn, n: [a * turn, b * turn, c * turn], d, q, x0: Math.min(q[0], q[2], q[4], q[6]), x1: Math.max(q[0], q[2], q[4], q[6]), y0: Math.min(q[1], q[3], q[5], q[7]), y1: Math.max(q[1], q[3], q[5], q[7]), up: 0, on: null });
        }
        all.sort((a, b) => a.by - b.by);    // by plane: which way, then how far off in mm
        // Do two of them overlap by more than a hair? No line along a side of either lies between them.
        const between = (P, Q) => { for (let i = 0; i < 8; i += 2) { const x = P[i], y = P[i + 1], X = P[(i + 2) % 8] - x, Y = P[(i + 3) % 8] - y, l = Math.sqrt(X * X + Y * Y); if (l < 1e-4) continue; let a = 1e9, A = -1e9, b = 1e9, B = -1e9; for (let j = 0; j < 8; j += 2) { const u = ((P[j] - x) * Y - (P[j + 1] - y) * X) / l, v = ((Q[j] - x) * Y - (Q[j + 1] - y) * X) / l; if (u < a) a = u; if (u > A) A = u; if (v < b) b = v; if (v > B) B = v; } if (a > B - 0.004 || b > A - 0.004) return true; } return false; };
        const sheet = (P, Q) => { for (let i = 0; i < 8; i += 2) { let near = false; for (let j = 0; j < 8; j += 2) near = near || Math.abs(P[i] - Q[j]) + Math.abs(P[i + 1] - Q[j + 1]) < 0.02; if (!near) return false; } return true; };
        for (let i = 0; i < all.length; i++) for (let j = i + 1, A = all[i]; j < all.length && all[j].by - A.by < 1; j++) { const B = all[j]; if (A.x0 < B.x1 && B.x0 < A.x1 && A.y0 < B.y1 && B.y0 < A.y1 && !between(A.q, B.q) && !between(B.q, A.q)) { const [E, F] = A.i < B.i ? [A, B] : [B, A]; (F.on = F.on || []).push(E); } }
        all.sort((a, b) => a.i - b.i);
        for (const F of all) if (F.on) for (const E of F.on) if (E.side === F.side) F.up = Math.max(F.up, E.up + (F.big ? 0.004 : 0.002)); else { const e = sheet(E.q, F.q) ? 0.006 : 0.0006; E.up = Math.max(E.up, e); F.up = Math.max(F.up, e); }
        for (const { f, n, up } of all) if (up) { const at = f.at; f.at = (a, b) => at(a, b).map((v, k) => v + n[k] * up); }
    }
    function rkDone(K, w, o) {
        rkSettle(K.faces); const [x0, y0, x1, y1] = o.box, fires = o.fires || [], lamps = o.lamps && o.lamps.length ? o.lamps : [[x0, y0, -60]];    // one always: the first carries how thick the air is
        const { out, bake, floor, used } = rgPatches(K.faces, x1 - x0, y1 - y0);
        const gw = Math.ceil((x1 - x0) * 8), gh = Math.ceil((y1 - y0) * 8), grid = new Uint8Array(gw * gh * 2);
        w.casts.forEach(([X, Y, a, hx, hy, h]) => { const c = Math.cos(a), q = Math.sin(a), r = Math.hypot(hx, hy); for (let j = Math.max(0, Math.floor((Y - r - y0) * 8)); j < Math.min(gh, (Y + r - y0) * 8 + 1); j++) for (let i = Math.max(0, Math.floor((X - r - x0) * 8)); i < Math.min(gw, (X + r - x0) * 8 + 1); i++) { const u = x0 + (i + 0.5) / 8 - X, v = y0 + (j + 0.5) / 8 - Y; if (Math.abs(u * c - v * q) < hx && Math.abs(u * q + v * c) < hy) grid[(j * gw + i) * 2] = Math.max(grid[(j * gw + i) * 2], Math.min(255, h / 4 * 255)); } });
        w.solids.forEach(s => { if (s.soft) return;
            for (let j = Math.max(0, Math.floor((s.y0 - y0) * 8 + 0.3)); j < Math.min(gh, (s.y1 - y0) * 8 - 0.3); j++) for (let i = Math.max(0, Math.floor((s.x0 - x0) * 8 + 0.3)); i < Math.min(gw, (s.x1 - x0) * 8 - 0.3); i++) grid[(j * gw + i) * 2] = Math.max(grid[(j * gw + i) * 2], Math.min(255, s.h / 4 * 255)); });
        lamps.forEach(l => { const X = (l[0] - x0) * 8, Y = (l[1] - y0) * 8; for (let j = Math.max(0, Math.floor(Y - 12)); j < Math.min(gh, Y + 12); j++) for (let i = Math.max(0, Math.floor(X - 12)); i < Math.min(gw, X + 12); i++) { const k = (j * gw + i) * 2 + 1; grid[k] = Math.min(255, grid[k] + 255 * Math.exp(-((i + 0.5 - X) ** 2 + (j + 0.5 - Y) ** 2) / 64 * 2.4)); } });
        // How its fires burn at a moment; while the light is baked, how many there are.
        const air = cam => [cam ? 0.86 + 0.09 * Math.sin((cam.time || 0) * 11.3) * Math.sin((cam.time || 0) * 4.7) + 0.05 * Math.sin((cam.time || 0) * 23.1) : fires.length, ...o.air];
        const glows = (o.glows || []).flatMap(([x, y, z, k, r, g, b, f]) => [[x, y, z, k], [r, g, b, f]]); while (glows.length < 16) glows.push([0, 0, 0, 0]);
        return Object.assign({ near: 0.05, bakes: 'tbake', decals: 'decal', cut: 'cut', solid: rkSolid, glow: rkGlow }, o.day ? { light: rkLight, aim: rkAim, cast: rkCast } : {}, o, { out, bake, floor, used, lamps, fires, glows, grid, gw, gh, air, sun: rkSun(o.sun, o.day, [x0, y0, x1 - x0, y1 - y0]), box: [x0, y0, x1 - x0, y1 - y0], spans: K.spans, cuts: K.cuts, cells: K.cells, lamp: K.lamp });
    }
    // The light of the sky as the programs read it (Sun): dir: where the moon or the sun stands; on: its light on somebody, air: the sky's from all round, rim: along his edge, hand: on your own
    // hands; bake: on walls and ground, and how far its shadows reach; shade: the sky's there. fourth: the colour of the light map's fourth number (fires, if not said).
    // By day only dir, on and bake count, and fourth is nothing.
    const rkSun = (q, day, box) => (day ? [[...q.dir, 2], [...q.on, 0], [0, 0, 0, 0], [0, 0, 0, 0], [...q.bake, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], ...rkRows(q.dir, box, day.top), [0, 0, 0, 5], [1 / RK_DAY.sun, 0.0004, 0, 0], ...Array.from({ length: 8 }, () => [0, 0, 0, 0])]
        : [[...q.dir, 1], [...q.on, 0], [...q.air, 0], [...q.rim, 0], q.bake, [...q.shade, 0], [...(q.fourth || [1, 0.40, 0.11]), 0], [...q.hand, 0]]);
    // What lies on the ground, is sprayed on a wall, or glows round a sign: p, (u, v, how it is lit: 0 where it lies, 1 a glow, 2 and more a wall: 2 + the way it faces, 0 east, π/2 north).
    // rise(x, y): how much higher the ground is there. lay: a corner and two sides.
    function rkDabs(spot, rise = () => 0) {
        const out = [], SIX = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
        const dab = (name, x, y, w, h, a = 0, z = 0.008) => { const c = Math.cos(a), s = Math.sin(a); SIX.forEach(([i, j]) => { const u = (i - 0.5) * w, v = (j - 0.5) * h; out.push(x + u * c + v * s, y - u * s + v * c, z + rise(x, y), ...spot(name, i, j), 0, 0); }); };
        const lay = (name, o, u, v, kind) => SIX.forEach(([i, j]) => out.push(...o.map((c, n) => c + u[n] * i + v[n] * j), ...spot(name, i, j), kind, 0));
        return { out, dab, lay };
    }

    // ── What it is made of ────────────────────────────────────────────
    // The brush for a sheet: c its colours, g what glows or how solid it is. at(name, f(w, h)) works inside one picture.
    function rkBrush(c, g, cells, seed) {
        const rnd = ppRandom(seed), both = [c, g], pick = l => l[Math.floor(rnd() * l.length)], at = (name, f) => { const [x, y, w, h] = cells[name]; both.forEach(q => { q.save(); q.beginPath(); q.rect(x, y, w, h); q.clip(); q.translate(x, y); }); f(w, h); both.forEach(q => q.restore()); };
        const box = (ink, x, y, w, h, q = c) => { q.fillStyle = ink; q.fillRect(x, y, w, h); }, grey = v => 'rgb(' + [v, v, v].map(k => Math.round(255 * k)).join() + ')', lit = (ink, k, x, y, w, h) => { box(ink, x, y, w, h); box(grey(k), x, y, w, h, g); };
        const fade = (stops, x, y, w, h, across, q = c) => { const d = across ? q.createLinearGradient(x, 0, x + w, 0) : q.createLinearGradient(0, y, 0, y + h); stops.forEach(([t, k]) => d.addColorStop(t, k)); box(d, x, y, w, h, q); };
        const shape = (ink, p, q = c, line) => { q.beginPath(); p.forEach((a, i) => (i ? q.lineTo(...a) : q.moveTo(...a))); if (line) { q.strokeStyle = ink; q.lineWidth = line; q.stroke(); } else { q.closePath(); q.fillStyle = ink; q.fill(); } }, disc = (ink, x, y, r, q = c) => { q.beginPath(); q.arc(x, y, r, 0, 7); q.fillStyle = ink; q.fill(); };
        const FACE = '"Arial Narrow", Bahnschrift, Arial, sans-serif', words = (t, x, y, w, h, ink, k, o = {}) => both.forEach((q, i) => { if (i && k === undefined) return; q.save(); q.font = (o.style || '900') + ' 100px ' + (o.face || FACE); q.textAlign = 'center'; q.textBaseline = 'middle'; const m = Math.max(1, q.measureText(t).width); q.translate(x, y); q.rotate(o.turn || 0); q.scale(w / m, h / 74); q.fillStyle = i ? grey(k) : ink; q.globalAlpha = o.a || 1; q.fillText(t, 0, 4); q.restore(); });
        // Glass tubes: a wide soft glow, the tube, its white heart.
        const neon = (t, x, y, w, h, ink, k = 1, o = {}) => both.forEach((q, i) => { q.save(); q.font = (o.style || '700') + ' 100px ' + (o.face || FACE); q.textAlign = 'center'; q.textBaseline = 'middle'; q.lineJoin = 'round'; q.translate(x, y); q.scale(w / Math.max(1, q.measureText(t).width), h / 74); [[ink, 13, 0.25], [ink, 7, 0.8], ['#FFF4F0', 2.6, 0.95]].forEach(([s, l, a]) => { q.strokeStyle = i ? grey(k * a) : k < 0.3 ? '#4A3A3E' : s; q.globalAlpha = i ? 1 : a; q.lineWidth = l; q.strokeText(t, 0, 4); }); q.restore(); });
        const dirt = (w, h, n, a = 0.16) => { for (let i = 0; i < n; i++) { const x = rnd() * w, y = rnd() * h, r = (0.03 + 0.12 * rnd()) * w, d = c.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, 'rgba(26,20,15,' + a * rnd() + ')'); d.addColorStop(1, 'rgba(26,20,15,0)'); box(d, x - r, y - r, 2 * r, 2 * r); } for (let i = 0; i < n; i++) { const x = rnd() * w, l = h * (0.1 + 0.6 * rnd()); fade([[0, 'rgba(20,16,12,' + a * 1.2 * rnd() + ')'], [1, 'rgba(20,16,12,0)']], x, rnd() * h * 0.4, 1 + 5 * rnd(), l); } };
        const star = (x, y, r, ink = 'rgba(206,220,224,.8)') => { disc('#050608', x, y, r * 0.16); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.28 + rnd(), p = [[x, y]]; let l = r * (0.4 + 0.6 * rnd()); for (let k = 1; k < 5; k++) p.push([x + Math.cos(a + 0.16 * (rnd() - 0.5)) * l * k / 4, y + Math.sin(a + 0.16 * (rnd() - 0.5)) * l * k / 4]); shape(ink, p, c, 1.2); } };
        const hole = (x, y, r, ink = '#07080B') => { const n = 9 + Math.floor(5 * rnd()), p = Array.from({ length: n }, (_, i) => { const a = i / n * 6.28, k = r * (i % 2 ? 0.45 + 0.2 * rnd() : 0.8 + 0.4 * rnd()); return [x + Math.cos(a) * k, y + Math.sin(a) * k * 1.1]; }); shape(ink, p); shape('rgba(200,216,220,.55)', p.concat([p[0]]), c, 1.4); shape('#000', p, g); };
        const spray = (t, x, y, w, h, ink, turn = 0) => { for (let i = 0; i < 5; i++) words(t, x + 4 * (rnd() - 0.5), y + 4 * (rnd() - 0.5), w, h, ink, undefined, { a: 0.34, turn, face: '"Segoe Print", "Comic Sans MS", cursive', style: '700' }); };
        const pane = (x, y, w, h, top = '#1D252C', low = '#0B0E12') => { fade([[0, top], [1, low]], x, y, w, h); c.save(); c.globalAlpha = 0.10; shape('#AFC6D2', [[x + w * 0.1, y + h], [x + w * 0.45, y], [x + w * 0.66, y], [x + w * 0.3, y + h]]); c.restore(); };
        const planks = (x, y, w, n) => { for (let i = 0; i < n; i++) { const yy = y + i * 62 + 12 * rnd(), a = 0.10 * (rnd() - 0.5); c.save(); c.translate(x + w / 2, yy); c.rotate(a); fade([[0, '#8A6C4C'], [0.5, '#6E5439'], [1, '#4A3725']], -w * 0.54, -17, w * 1.08, 34); for (let k = 0; k < 5; k++) box('rgba(30,20,12,.35)', -w * 0.5 + w * rnd() * 0.6, -14 + 28 * rnd(), w * 0.35, 1.4); [-0.48, 0.48].forEach(k => disc('#201812', w * k, 0, 3)); c.restore(); } };
        const shutter = (x, y, w, h, ink) => { for (let i = 0; i < h; i += 13) { fade([[0, ink[0]], [0.7, ink[1]], [1, '#15171A']], x, y + i, w, 13); } dirt(w, h, 16, 0.3); };
        const frame = (w, h, ink = '#2A2320') => { box(ink, 0, 0, w, h); };
        return { c, g, rnd, pick, at, box, grey, lit, fade, shape, disc, words, neon, dirt, star, hole, spray, pane, planks, shutter, frame };
    }
    // The pictures rkProps needs: a car from the side (4.8 m by 1.32, its nose to the right), a police car, a burnt one, nose, tail, wheel (cells sedan, cop, wreck: 640 × 176; nose, tail: 256 × 128; wheel: 128 × 128), the sign for
    // what burns (flam: 128 × 128).
    function rkCarArt({ c, g, rnd, pick, at, box, fade, shape, disc, words, star, hole, dirt }) {
        const X = y => (y + 2.4) / 4.8 * 640, Y = z => (1 - (z - 0.16) / 1.32) * 176, side = (name, f) => at(name, (w, h) => { fade([[0, '#D8D8D8'], [0.42, '#FFFFFF'], [0.56, '#C9C9C9'], [0.62, '#EDEDED'], [1, '#6E6E6E']], 0, 0, w, h); f.base && f.base(w, h); const glass = f.glass || ['#26323A', '#0C1014'];
            [[[0.98, 0.99], [0.34, 1.33], [-0.12, 1.345], [-0.12, 0.99]], [[-0.2, 0.99], [-0.2, 1.345], [-0.68, 1.35], [-1.24, 1.03]]].forEach(p => { const q = p.map(([a, b]) => [X(a), Y(b)]), d = c.createLinearGradient(0, Y(1.35), 0, Y(0.98)); d.addColorStop(0, glass[0]); d.addColorStop(1, glass[1]); shape(d, q); shape('rgba(12,12,12,.8)', q.concat([q[0]]), c, 3); });
            c.strokeStyle = 'rgba(20,20,20,.6)'; c.lineWidth = 2; [[1.02, 0.94], [-0.16, 0.96], [-1.2, 0.97]].forEach(([a, z]) => { c.beginPath(); c.moveTo(X(a), Y(z)); c.lineTo(X(a), Y(0.36)); c.stroke(); }); box('rgba(255,255,255,.35)', X(-2.2), Y(0.72), X(2.1) - X(-2.2), 2); box('rgba(10,10,10,.75)', X(-2.3), Y(0.56), X(2.28) - X(-2.3), 6); [[0.06], [-1.06]].forEach(([a]) => box('#3A3A3A', X(a), Y(0.86), 24, 5));
            [1.42, -1.42].forEach(a => { disc('#0A0A0A', X(a), Y(0.33), 56); }); f.over && f.over(w, h); dirt(w, h, 18, 0.3); });
        side('sedan', { over: () => { hole(X(0.4), Y(1.14), 24); for (let i = 0; i < 9; i++) box('rgba(96,54,28,' + (0.2 + 0.4 * rnd()) + ')', X(-2.2 + 4.3 * rnd()), Y(0.44 + 0.1 * rnd()), 30 * rnd(), 5 + 9 * rnd()); shape('rgba(30,24,20,.5)', [[X(0.9), Y(0.8)], [X(0.3), Y(0.7)], [X(0.32), Y(0.68)], [X(0.92), Y(0.77)]]); } });
        side('cop', { base: () => { box('#17181B', 0, 0, X(-1.2), 176); box('#17181B', X(1.02), 0, 640, 176); }, over: () => { words('POLICE', X(-0.1), Y(0.76), 190, 26, '#15161A'); disc('#C8A23A', X(1.3), Y(0.8), 11); words('27', X(-1.72), Y(0.8), 26, 18, '#E8E8E8'); star(X(0.4), Y(1.16), 34); [0.2, -0.3, -0.9, 0.7].forEach(a => { disc('#6E6E6E', X(a), Y(0.5 + 0.24 * rnd()), 5); disc('#0A0A0A', X(a), Y(0.6), 3); }); } });
        side('wreck', { glass: ['#0B0908', '#050404'], over: (w, h) => { for (let i = 0; i < 60; i++) { const x = rnd() * w, y = rnd() * h, r = 14 + 46 * rnd(), d = c.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, pick(['rgba(20,14,11,.7)', 'rgba(120,62,30,.55)', 'rgba(40,32,28,.7)', 'rgba(150,140,130,.25)'])); d.addColorStop(1, 'rgba(20,14,11,0)'); box(d, x - r, y - r, 2 * r, 2 * r); } } });
        at('nose', (w, h) => { fade([[0, '#EDEDED'], [0.5, '#BDBDBD'], [1, '#6A6A6A']], 0, 0, w, h); box('#121315', 62, 34, 132, 34); for (let i = 0; i < 6; i++) box('#8D9094', 62, 37 + i * 6, 132, 2); [[14, 34], [200, 34]].forEach(([x, y], i) => { box('#D7DEE0', x, y, 42, 34); box('#8FA0A6', x + 5, y + 5, 32, 24); if (i) hole(x + 20, y + 16, 14); }); fade([[0, '#9A9C9E'], [1, '#4A4C4E']], 0, 84, w, 26); words('KT 404', 128, 98, 56, 16, '#22252A'); dirt(w, h, 10, 0.3); });
        at('tail', (w, h) => { fade([[0, '#E4E4E4'], [0.5, '#B4B4B4'], [1, '#626262']], 0, 0, w, h); [[10, 34], [186, 34]].forEach(([x, y]) => { box('#8E1C18', x, y, 60, 28); box('#C8A070', x + 22, y, 14, 28); }); box('#E8E6DA', 96, 40, 64, 26); words('KT 404', 128, 53, 52, 15, '#22252A'); fade([[0, '#9A9C9E'], [1, '#4A4C4E']], 0, 84, w, 26); dirt(w, h, 12, 0.3); });
        at('flam', (w, h) => { box('#E9B62C', 0, 0, w, h); shape('#F4EFE4', [[64, 2], [126, 64], [64, 126], [2, 64]]); shape('#C4201A', [[64, 9], [119, 64], [64, 119], [9, 64]]); const f = [[64, 24], [78, 44], [86, 60], [82, 80], [64, 90], [46, 80], [42, 62], [54, 52], [58, 38]]; shape('#1A1412', f); shape('#C4201A', [[64, 54], [72, 68], [70, 80], [64, 84], [57, 79], [56, 68]]); box('#1A1412', 42, 94, 44, 5); dirt(w, h, 7, 0.35); });
        at('wheel', (w, h) => { box('#0B0B0C', 0, 0, w, h); disc('#1C1C1E', 64, 64, 62); disc('#8C9094', 64, 64, 38); disc('#4B4E52', 64, 64, 30); for (let i = 0; i < 8; i++) disc('#1A1B1D', 64 + 21 * Math.cos(i * 0.785), 64 + 21 * Math.sin(i * 0.785), 5); disc('#A9ADB0', 64, 64, 9); dirt(w, h, 8, 0.6); });
    }

    // ── Its programs ──────────────────────────────────────────────────
    const RKL_NOISE = `
uniform highp sampler3D tNoise;
float R(vec2 p,float z){return texture(tNoise,vec3(p,z)*.0625).x;}
float G(vec2 p,float z){return texture(tNoise,vec3(p,z)*.0625).y;}`;
    const RKL_VERT = RGL_HEAD + `layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float m;layout(location=3) in vec2 l;layout(location=4) in vec2 t;invariant gl_Position;out vec3 P,N;out vec2 U,T;flat out vec4 K;
void main(){P=p;N=n;U=l;T=t;float q=floor(m/32.);vec3 c=vec3(mod(q,32.),mod(floor(q/32.),32.),floor(q/1024.))/31.;K=vec4(c*c,m-q*32.);gl_Position=M*vec4(p,1);}`;
    const RKL_WHOLE = RGL_HEAD + 'layout(location=0) in vec3 p;out vec2 Q;void main(){Q=p.xy*.5+.5;gl_Position=vec4(p.xy,1,1);}';
    // Surfaces, 512 px of each, in the shader's words: u where on it, f, s, t a slow, a fine, the finest noise; c its colour, a how wet, glossy or solid it is there. rkTiles(list, more): the program
    // that paints them, the place's number 0 first; an entry: one of these or its own; more: functions those need.
    const RKL_TILE = {
        tarmac: `{vec3 k=cell(u*5.+.35*(f-.5),5.);float m=smoothstep(.40,.56,G(u*16.,5.)),e=k.y+.05*(s-.5);c=vec3(.215,.218,.225)*(.74+.30*f+.34*(s-.5)+.40*(t-.5));vec2 b=abs(u-vec2(.31,.62))-vec2(.17,.11);c*=mix(.70,1.,smoothstep(-.003,.003,max(b.x,b.y)+.012*(f-.5)));c*=1.-.55*m*smoothstep(.034,.006,e);c*=1.+.22*m*smoothstep(.09,.05,e)*smoothstep(.03,.05,e);a=G(u*16.,9.);}`,
        pave: `{vec2 g=u*2.,q=abs(fract(g)-.5),i=floor(g);float j=smoothstep(.482,.493,max(q.x,q.y));vec3 k=cell(u*3.+.4*(f-.5),3.);c=vec3(.40,.39,.37)*(.86+.18*hs(i,2.))*(.72+.42*f+.22*(s-.5)+.16*(t-.5));c*=1.-.6*j;c*=1.-.5*smoothstep(.03,.006,k.y+.03*(s-.5))*step(.5,hs(i,7.));k=cell(u*14.,14.);c*=1.-.45*smoothstep(.13,.09,k.x)*step(.72,k.z);a=.45*f+.2;}`,
        brick: `c=brick(u,f,s)*(.70+.55*f);`,
        concrete: `{vec2 q=abs(fract(u*vec2(2.,2.))-.5);c=vec3(.45,.44,.42)*(.72+.44*f+.16*(s-.5));c*=1.-.35*smoothstep(.488,.496,max(q.x,q.y));c*=1.-.26*smoothstep(.50,.72,G(vec2(u.x*48.,u.y*16.),6.));}`,
        plaster: `{float w=G(u*16.,14.)+.02*(s-.5),m=smoothstep(.655,.665,w);c=vec3(.62,.58,.50)*(.72+.42*f+.10*(s-.5));vec3 k=cell(u*4.+.5*(f-.5),4.);c*=1.-.45*smoothstep(.02,.004,k.y)*step(.45,f);c*=1.-.24*smoothstep(.50,.72,G(vec2(u.x*48.,u.y*16.),6.));c=mix(c,brick(u*2.,f,s)*.9,m);c*=1.-.40*smoothstep(.615,.640,w)*(1.-m);}`,
        shutter: `{float y=fract(u.y*32.);c=vec3(.46,.47,.48)*(.45+.75*smoothstep(.0,.55,y)*smoothstep(1.,.75,y))*(.8+.4*f);c=mix(c,vec3(.33,.17,.09)*(.6+.8*s),smoothstep(.55,.68,G(u*16.,8.)));a=.3;}`,
        boards: `{float x=u.x*8.,i=floor(x),q=fract(x);c=mix(vec3(.46,.35,.24),vec3(.33,.25,.18),hs(vec2(i),3.))*(.68+.5*R(vec2(u.x*128.,u.y*16.),i*3.)+.2*(s-.5));c*=smoothstep(.0,.05,q)*smoothstep(1.,.95,q)*.8+.2;}`,
        rubble: `{vec3 k=cell(u*9.,9.),j=cell(u*24.+3.,24.);c=mix(vec3(.46,.43,.39),mix(vec3(.42,.24,.19),vec3(.55,.53,.49),step(.5,k.z)),.8)*(.55+.5*k.z)*(.7+.5*s);c*=smoothstep(.0,.16,k.y)*.8+.2;c*=smoothstep(.0,.10,j.y)*.35+.65;}`,
        metal: `{float r=smoothstep(.63,.70,G(u*16.,7.)+.08*(s-.5));c=vec3(.80)*(.80+.26*f+.08*(t-.5));c=mix(c,vec3(.40,.22,.13)*(.55+.9*s),r);c*=1.-.25*smoothstep(.70,.9,R(vec2(u.x*64.,u.y*16.),4.));c+=.12*smoothstep(.97,.99,R(vec2(u.x*32.,u.y*240.),9.));a=.5*(1.-r);}`,
        cloth: `{float w=abs(fract(u.x*4.)-.5);c=vec3(.72)*(.72+.5*f)*(.9+.2*sin(u.y*400.)*sin(u.x*400.));c*=mix(.62,1.,smoothstep(.245,.255,w));}`,
        glass: `{c=vec3(.19,.20,.215)*(.6+.8*f);a=.8;}`,
        link: `{vec2 g=vec2(u.x+u.y,u.x-u.y)*8.,q=abs(fract(g)-.5);float w=smoothstep(.43,.47,max(q.x,q.y));c=vec3(.62)*(.7+.5*s);a=w;}`
    };
    const rkTiles = (list, more = '') => [RKL_WHOLE, RKL_NOISE + `uniform int L;in vec2 Q;
float hs(vec2 c,float s){return fract(sin(dot(c,vec2(127.1,311.7))+s*74.7)*43758.5453);}
vec3 cell(vec2 p,float n){vec2 i=floor(p),f=p-i;float a=9.,b=9.,id=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 u=vec2(x,y),c=mod(i+u,n),d=u+vec2(hs(c,1.),hs(c,2.))-f;float l=dot(d,d);if(l<a){b=a;a=l;id=hs(c,3.);}else if(l<b)b=l;}return vec3(sqrt(a),sqrt(b)-sqrt(a),id);}
// Bricks, 8 by 24 a tile, each lit a little from above.
vec3 brick(vec2 u,float f,float s){float y=u.y*24.,r=floor(y),x=u.x*8.+.5*mod(r,2.);vec2 id=vec2(mod(floor(x),8.),r),q=vec2(fract(x),fract(y));float h=hs(id,4.),e=min(min(q.x,1.-q.x)*3.,min(q.y,1.-q.y)),m=smoothstep(.06,.13,e+.05*(s-.5));vec3 c=mix(vec3(.47,.25,.19),vec3(.31,.17,.14),h)*(.82+.36*s)*(.86+.28*q.y);if(hs(id,9.)>.93)c*=.55;return mix(vec3(.30,.285,.265)*(.7+.5*s),c,m);}
${more}void main(){vec2 u=Q;vec3 c=vec3(.5);float a=.2,f=G(u*16.,1.+float(L)*3.),s=R(u*128.,2.+float(L)),t=R(u*256.,3.);
${list.map((t, i) => (i ? ' else ' : ' ') + (i < list.length - 1 ? 'if(L==' + i + ')' : '') + t).join('\n').replace(/ else \{/g, ' else{')}
 o=vec4(clamp(c,0.,1.),a);}`];
    // A surface under its light. floor: what the place's ground does with it (a its colour, l the light, t its tile, V to your eye, F how much it mirrors at that slant; N.z>.7 and K.w<1.5: the ground), as
    // an if … else, which goes on to everything else; cut: a cut-out.
    const rkLook = ({ floor = '', cut }) => `uniform sampler2DArray tTown;uniform sampler2D tFront,tGlow;in vec3 P,N;in vec2 U,T;flat in vec4 K;
void main(){vec4 t=K.w<15.5?texture(tTown,vec3(T,K.w)):texture(tFront,T);vec3 a=t.rgb*t.rgb*K.rgb,V=eye.xyz-P;float d=length(V);V/=d;
${cut ? ' float k=clamp((t.a-.5)/max(fwidth(t.a),.04)+.5,0.,1.)*.9;if(k<EDGE(.05))discard;vec3 l=lightAt(P.xy)*.6+.02,c=a*l;' : ` vec4 q=texture(tLight,U);q*=q*4.;vec3 l=(q.rgb+Sun[6].rgb*q.a*Air.x)*misc.w,c;
 if(K.w>15.5)c=a*l*(1.-t.a)+a*t.a*2.1;
 else{float nv=max(dot(N,V),0.),F=.03+.97*pow(1.-nv,5.);
  ${floor}{c=a*l;if(K.w>9.5&&K.w<10.5)c+=min(F,.35)*vec3(.06,.08,.11)*(.6+.4*N.z)+.10*pow(max(dot(reflect(-V,N),normalize(vec3(.2,.1,1.))),0.),12.)*l;else if(K.w>7.5&&K.w<8.5)c+=.35*F*l;}}`}
 vec3 f=flash.xyz-P;float e2=dot(f,f);c+=(a+.012)*vec3(1.,.66,.32)*flash.w*(max(dot(N,f*inversesqrt(e2)),0.)*.8+.2)/(1.+e2*.55);
 o=vec4(fin(haze(c,d)),${cut ? 'k' : '1'});}`;
    // What is behind it all: body works out c, the colour in the direction d, h how high that is; tSky, noise G and R.
    const rkSky = body => [RKL_WHOLE, `uniform sampler2D tSky;${RKL_NOISE}
void main(){vec3 d=normalize(fw.xyz*fw.w+rt.xyz*(gl_FragCoord.x-rt.w*.5)+up.xyz*(gl_FragCoord.y-up.w*.5));float h=max(d.z,0.);
${body}o=vec4(fin(c),1);}`];
    // The programs all places share: the sheet put together, its light, cut-outs, marks, flames, explosions.
    const RKL_SRC = {
        front: [RKL_WHOLE, 'uniform sampler2D tPaint,tMask;void main(){ivec2 q=ivec2(gl_FragCoord.xy);o=vec4(texelFetch(tPaint,q,0).rgb,texelFetch(tMask,q,0).r);}'],
        tbake: [RGL_WORLD + 'void main(){P=p;N=n;K=m;U=l;T=t;gl_Position=vec4(l*2.-1.,0,1);}', `in vec3 P,N;flat in float K;
float top(vec2 p){ivec2 z=textureSize(tGrid,0);float h=texelFetch(tGrid,clamp(ivec2((p-hall.xy)/hall.zw*vec2(z)),ivec2(0),z-1),0).r*4.;return h>3.9?99.:h;}
float clear(vec3 a,vec3 b){vec3 d=b-a;float n=clamp(ceil(length(d.xy)*6.),3.,90.);for(float i=0.;i<90.;i++){if(i>=n)break;vec3 q=a+d*((i+.6)/n);if(q.z<top(q.xy)-.03)return 0.;}return 1.;}
// Light from a point, near or all round: how much of it, softened by where it is seen from.
float reach(vec3 a,vec3 n,vec3 l,float fall,float soft){vec3 d=l-a;float d2=dot(d,d),w=max(dot(n,d*inversesqrt(d2))*.82+.18,0.)/(1.+d2*fall);if(w<.003)return 0.;float v=0.;for(int k=0;k<5;k++){float g=float(k)*2.4;v+=clear(a,l+vec3(cos(g),sin(g),0.)*soft*sqrt((float(k)+.5)/5.));}return w*v*.2;}
void main(){vec3 n=normalize(N),a=P+n*(n.z>.5?.03:.16),c=vec3(0);float f=0.;
 for(int i=0;i<int(misc.x);i++){vec3 l=La[i].xyz-P;float d2=dot(l,l);if(d2>420.)continue;vec3 u=l*inversesqrt(d2);float w=max(dot(n,u),0.)*smoothstep(.22,.66,u.z)/(1.+d2*.13);if(w<.0015)continue;float v=0.;for(int k=0;k<6;k++){float g=float(k)*2.4;v+=clear(a,La[i].xyz+vec3(cos(g),sin(g),0.)*.30*sqrt((float(k)+.5)/6.));}c+=vec3(1.,.77,.52)*w*v*(4.6/6.);}
 for(int i=0;i<int(Air.x);i++){vec4 l=La[int(misc.x)+i];f+=reach(a,n,l.xyz+vec3(0,0,l.w*.6),.30/max(l.w,.4),.35*l.w)*3.4*sqrt(l.w);}
 for(int i=0;i<8;i++){vec4 l=Mt[2*i],k=Mt[2*i+1];c+=k.rgb*l.w*reach(a,n,l.xyz,k.w,.4);}
 c+=Sun[4].rgb*max(dot(n,Sun[0].xyz),0.)*clear(a,a+Sun[0].xyz*Sun[4].w);
 float q=0.;for(int k=0;k<10;k++){float g=.62832*float(k)+.3;vec2 e=vec2(cos(g),sin(g));float h=0.;for(int j=1;j<5;j++){float r=.13*float(j*j);h=max(h,(min(top(P.xy+n.xy*.17+e*r),6.)-P.z-.02)/(r+.12));}q+=clamp(h,0.,1.6)/16.;}
 if(abs(n.z)<.5)q+=.45*exp(-P.z*4.);float s=1.-.72*min(q,1.);c=c*(1.-.36*q)+Sun[5].rgb*s*(.75+.4*n.z);o=vec4(sqrt(c/4.),sqrt(f*(1.-.3*q)/4.));}`],
        cut: [RKL_VERT, rkLook({ cut: true })],
        decal: [RGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;out vec3 P,T;void main(){P=p;T=n;gl_Position=M*vec4(p,1);}', `uniform sampler2D tFront;in vec3 P,T;void main(){vec4 s=texture(tFront,T.xy);float a=s.a;if(a<.01)discard;vec2 g=P.xy+(T.z>1.5?.5*vec2(cos(T.z-2.),sin(T.z-2.)):vec2(0.));float d=distance(eye.xyz,P);if(T.z>.5&&T.z<1.5){o=vec4(s.rgb*a*.42*exp(-d*La[0].w*.6),0);return;}vec3 l=mapAt(g);if(Sun[0].w>1.5){vec3 n=T.z>1.5?vec3(cos(T.z-2.),sin(T.z-2.),0.):vec3(0,0,1);float k=dot(n,Sun[0].xyz);if(k>0.){vec3 q=sunOf(P+n*.02);k*=sunBy(q);if(k>0.)k*=menBy(q);l+=Sun[4].rgb*k;}}o=vec4(fin(haze(s.rgb*s.rgb*l*misc.w,d))*a,a);}`],
        // Fire: two sheets always turned to you, their shape a noise that rises; its smoke; a glow round it.
        // Fi: where and how big; a size below 0: only flames, no smoke and glow of its own.
        flame: [RGL_HEAD + `layout(location=0) in vec3 p;uniform vec4 Fi[24];out vec2 Q;flat out vec2 S;out float D;void main(){int i=gl_InstanceID/4,j=gl_InstanceID%4;vec4 l=Fi[i];if(HI==0&&(j==1||j==2)){gl_Position=vec4(2,2,2,1);Q=vec2(0);S=vec2(0);D=0.;return;}if(l.w<0.){l.w=-l.w;if(j>1){gl_Position=vec4(2,2,2,1);Q=vec2(0);S=vec2(0);D=0.;return;}}vec2 q=vec2(p.x,p.y*.5+.5);S=vec2(float(gl_InstanceID)*1.7,j);
 vec3 c=l.xyz+vec3(rt.xy*(j==0?0.:j==1?.30*sin(float(i)*2.4+1.):0.)*l.w,0.);if(j==3){Q=p.xy;c.z+=l.w*.7;vec3 P=c+(rt.xyz*p.x+up.xyz*p.y)*(1.1+1.5*l.w);D=distance(eye.xyz,P);gl_Position=M*vec4(P,1);return;}vec2 z=j<2?vec2(j==0?.95:.55,j==0?1.9:1.45)*l.w:vec2(1.5,7.5)*max(l.w,.6);vec3 P=c+vec3(rt.xy,0.)*q.x*z.x*(j<2?1.:.5+q.y)+vec3(0,0,1)*(q.y*z.y+(j<2?0.:l.w*1.2))+(j<2?vec3(0):vec3(.9,.25,0.)*q.y*q.y*2.);Q=q;D=distance(eye.xyz,P);gl_Position=M*vec4(P,1);}`,
            RKL_NOISE + `in vec2 Q;flat in vec2 S;in float D;void main(){float t=eye.w,y=Q.y;if(S.y>2.5){float g=max(1.-length(Q),0.);o=vec4(vec3(1.,.42,.13)*g*g*.34*Air.x*exp(-D*La[0].w),0.);return;}
 if(S.y>1.5){float n=G(vec2(Q.x*2.2+S.x,y*3.4-t*.55),t*.12+S.x),k=smoothstep(1.,.25,abs(Q.x)+.7*(n-.5))*smoothstep(0.,.18,y)*smoothstep(1.,.35,y)*smoothstep(.30,.62,n+.10);vec3 c=mix(vec3(.10,.045,.02)*Air.x*2.,vec3(.030,.032,.038),smoothstep(0.,.35,y));o=vec4(fin(haze(c,D)),1.)*k*.50;return;}
 float n=G(vec2(Q.x*3.+S.x,y*4.2-t*3.1),t*.6+S.x*3.),m=R(vec2(Q.x*7.+S.x*2.,y*8.-t*5.2),t*1.1),x=Q.x+(n-.5)*1.7*y+(m-.5)*.5*y,w=mix(.70,.14,pow(y,.75)),k=smoothstep(1.,.15,abs(x)/w)*smoothstep(1.02,.35,y+(n-.5)*1.1+(m-.5)*.35)*smoothstep(0.,.10,y+.10*(1.-abs(x)/w));
 vec3 c=mix(vec3(1.,.20,.02),vec3(1.,.72,.28),smoothstep(.25,.95,k))*k*1.5*exp(-D*La[0].w*.7);o=vec4(pow(c,vec3(.6)),k*(Sun[0].w>1.5?.85:.35));}`]
    };
    // An explosion: lobes that shoot out, swell, rise and turn from white fire to black smoke, and a ring of dust along the ground. Bo: [x, y, z, how big], [age in s, a number of
    // its own, how many lobes (13 at most), 0], four of them at most.
    RKL_SRC.boom = [RGL_HEAD + `layout(location=0) in vec3 p;uniform vec4 Bo[8];out vec2 Q;out vec3 P;flat out vec4 S;
float h(float a){return fract(sin(a*127.1+S.y*311.7)*43758.5453);}
void main(){int i=gl_InstanceID/14,j=gl_InstanceID%14;vec4 b=Bo[i*2];float t=Bo[i*2+1].x,k=float(j);S=vec4(t,Bo[i*2+1].y,k,b.w);Q=p.xy;
 if(j<13&&k>=Bo[i*2+1].z){gl_Position=vec4(2,2,2,1);return;}
 if(j==13){float r=b.w*(.30+1.25*(1.-exp(-t*5.)));P=vec3(b.xy+p.xy*r,.05);if(t>.7)P=vec3(0,0,-9);gl_Position=M*vec4(P,1);return;}
 float a=h(k+1.)*6.2832,u=.10+.9*h(k+2.),s=.35+.65*h(k+3.),late=max(t-.04*h(k+5.),0.);vec3 d=normalize(vec3(cos(a),sin(a),u*1.1));if(j<3)d=vec3(cos(a)*.25,sin(a)*.25,.35+.3*k);
 vec3 c=b.xyz+d*b.w*(.12+.62*s)*(1.-exp(-late*7.))+vec3(.10,.03,1.)*late*(.35+.75*h(k+4.))*(1.+.10*b.w)*(j<3?1.6:1.);float r=b.w*((j<3?.40:.24)+.14*h(k+6.))*(1.-exp(-late*11.))+.34*late*(j<3?1.6:1.);
 P=c+(rt.xyz*p.x+up.xyz*p.y)*r;gl_Position=late<=0.?vec4(2,2,2,1):M*vec4(P,1);}`, RKL_NOISE + `in vec2 Q;in vec3 P;flat in vec4 S;
void main(){float t=S.x,d=length(Q),D=distance(eye.xyz,P);if(d>1.)discard;
 if(S.z>12.5){float n=G(P.xy*1.7,t*2.),k=smoothstep(.55,.93,d+.2*(n-.5))*smoothstep(1.,.94,d)*exp(-t*6.5)*.55;o=vec4(fin(haze(vec3(.16,.13,.10)*(1.+3.*exp(-t*9.)),D)),1.)*k;return;}
 float n=G(Q*1.9+S.z*3.7+S.y*9.,t*.9+S.z)*.62+G(Q*4.6-S.z*1.9,t*1.7+S.z)*.38,e=d+(n-.5)*1.25,big=S.w/3.4,k=smoothstep(1.,.38,e)*smoothstep(2.7,.7,t+.7*(n-.5))*smoothstep(0.,.30,P.z);
 if(k<.004)discard;float q=clamp(1.45-t*(2.3/big)-.62*d+(n-.5)*2.1,0.,1.);
 vec3 f=mix(mix(vec3(.55,.045,.004),vec3(1.,.34,.05),smoothstep(.15,.55,q)),vec3(1.,.86,.52),smoothstep(.60,.98,q))*(q*q*3.2),s=mix(vec3(.007,.0065,.007),vec3(.028,.026,.025),smoothstep(-.8,.9,Q.y+(n-.5)*1.6))*(1.+2.5*exp(-t*3.));
 float hot=smoothstep(.06,.42,q);o=vec4(fin(haze(mix(s,f,hot),D))*k,k*mix(.86,Sun[0].w>1.5?.96:.55,hot));}`];
    // By day: the place as the sun sees it, or a bit of the sky; that bit of sky on every surface; all of it with the lamps and what the ground throws back; people as the sun sees them.
    const RKL_BAKE = RGL_WORLD + 'void main(){P=p;N=n;K=m;U=l;T=t;gl_Position=vec4(l*2.-1.,0,1);}', RKL_NEAR = RKL_SRC.tbake[1].slice(RKL_SRC.tbake[1].indexOf('float top('), RKL_SRC.tbake[1].indexOf('void main()'));
    const RKL_DAY = {
        suncast: [RGL_HEAD + 'layout(location=0) in vec3 p;void main(){vec4 q=vec4(p,1);gl_Position=vec4(vec3(dot(Sun[8],q),dot(Sun[9],q),dot(Sun[10],q))*2.-1.,1);}', 'void main(){o=vec4(0);}'],
        daysky: [RKL_BAKE, 'in vec3 P,N;flat in float K;void main(){vec3 n=normalize(N);float k=dot(n,Sun[0].xyz);if(k<=0.)discard;o=vec4(Sun[4].rgb*k*sunBy(sunOf(P+n*.08)),0);}'],
        daybake: [RKL_BAKE, 'uniform sampler2D tPaint;in vec3 P,N;flat in float K;\n' + RKL_NEAR + `void main(){vec3 n=normalize(N),a=P+n*(n.z>.5?.03:.16),c=texelFetch(tPaint,ivec2(gl_FragCoord.xy),0).rgb,g=vec3(0);float sky=dot(c,vec3(.33));
 for(int i=0;i<int(misc.x);i++){vec3 l=La[i].xyz-P;float d2=dot(l,l);if(d2>420.)continue;vec3 u=l*inversesqrt(d2);float w=max(dot(n,u)*.9+.1,0.)*smoothstep(.12,.6,u.z)/(1.+d2*.13);if(w<.0015)continue;float v=0.;for(int k=0;k<6;k++){float f=float(k)*2.4;v+=clear(a,La[i].xyz+vec3(cos(f),sin(f),0.)*.30*sqrt((float(k)+.5)/6.));}c+=vec3(1.,.77,.52)*w*v*(Sun[5].w/6.);}
 for(int i=0;i<8;i++){vec4 l=Mt[2*i],k=Mt[2*i+1];c+=k.rgb*l.w*reach(a,n,l.xyz,k.w,.4);}
 // 24 ways from here, more of them the straighter they go: those that end on the ground bring its light along.
 for(int i=0;i<24;i++){float z=1.-(float(i)+.5)/12.,f=float(i)*2.39996,r=sqrt(max(1.-z*z,0.));vec3 d=normalize(n*1.02+vec3(cos(f)*r,sin(f)*r,z));if(d.z>-.07)continue;float t=a.z/-d.z;if(t>14.)continue;vec3 q=a+d*t;if(clear(a,q+vec3(0,0,.04))<.5)continue;g+=textureLod(tPaint,floorUV.xy+(q.xy-hall.xy)*floorUV.zw,0.).rgb+Sun[3].rgb*sunBy(sunOf(vec3(q.xy,.03)));}
 c+=Sun[1].rgb*g/24.+Sun[2].rgb*(.75+.25*n.z);o=vec4(sqrt(c/4.),sqrt(sky/4.));}`],
        men: [RGL_HEAD + 'uniform highp sampler2D tPose;uniform int who[16];layout(location=0) in vec3 p;layout(location=2) in vec4 s;out vec2 Q;\n' + RBL_LOST + `void main(){int r=who[gl_InstanceID],a=int(s.x)*3,b=int(s.y)*3;vec4 q=vec4(p,1),w;for(int i=0;i<3;i++)w[i]=dot(mix(texelFetch(tPose,ivec2(b+i,r),0),texelFetch(tPose,ivec2(a+i,r),0),s.z),q);vec4 h=gone(r,int(s.x),p.z);if(h.w>.5)w=h;w.w=1.;
 vec4 c=Sun[13+(r>>1)];Q=(vec2(dot(Sun[8],w),dot(Sun[9],w))-((r&1)==0?c.xy:c.zw))*Sun[11].yz;gl_Position=vec4((vec2(r&3,r>>2)+.5+Q)*.5-1.,dot(Sun[10],w)*2.-1.,1);}`, 'in vec2 Q;void main(){if(max(abs(Q.x),abs(Q.y))>.5)discard;o=vec4(0);}'],
        // What somebody holds: Th: its place and turn, three rows; whose square.
        held: [RGL_HEAD + `layout(location=0) in vec3 p;uniform vec4 Th[4];out vec2 Q;void main(){vec4 q=vec4(p,1),w=vec4(dot(Th[0],q),dot(Th[1],q),dot(Th[2],q),1);int r=int(Th[3].x);vec4 c=Sun[13+(r>>1)];Q=(vec2(dot(Sun[8],w),dot(Sun[9],w))-((r&1)==0?c.xy:c.zw))*Sun[11].yz;gl_Position=vec4((vec2(r&3,r>>2)+.5+Q)*.5-1.,dot(Sun[10],w)*2.-1.,1);}`, 'in vec2 Q;void main(){if(max(abs(Q.x),abs(Q.y))>.5)discard;o=vec4(0);}']
    };
    Object.assign(RZ_SRC, RKL_SRC); RZ_UNITS.push('tTown', 'tFront', 'tGlow', 'tSky', 'tPaint', 'tMask');

    // ── On the graphics chip ──────────────────────────────────────────
    // A place's own programs, linked in the background as the zombies' are (rzReady); a step that needs them waits first in the queue.
    function rkLinked(G, q) {
        const gl = G.gl; if (q.linked || G.bad || !pglReady(G)) return q.linked;
        if (!q.all) { const sh = (type, s) => { const o = gl.createShader(type); gl.shaderSource(o, s); gl.compileShader(o); return o; }; q.all = Object.entries(q.P.src).map(([k, [v, f]]) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, RGL_FRAG + f)); gl.linkProgram(p); return { k, p, u: {} }; }); return false; }
        if (!rzReady(G) || (G.par && !q.all.every(o => gl.getProgramParameter(o.p, G.par.COMPLETION_STATUS_KHR)))) return false;
        const bad = q.all.find(o => !gl.getProgramParameter(o.p, gl.LINK_STATUS)); if (bad) { if (!gl.isContextLost()) console.warn('Range:', bad.k, gl.getAttachedShaders(bad.p).map(s => gl.getShaderInfoLog(s)).join(' '), gl.getProgramInfoLog(bad.p)); G.bad = true; return false; }
        q.all.forEach(o => { G.prog[o.k] = o; gl.useProgram(o.p); gl.uniformBlockBinding(o.p, gl.getUniformBlockIndex(o.p, 'Fr'), 0); G.units.forEach((t, i) => { const l = gl.getUniformLocation(o.p, t); if (l) gl.uniform1i(l, i); }); }); return (q.linked = true);
    }
    const rkStep = (G, q, f) => { const g = mk => { if (rkLinked(G, q)) f(mk); else if (!G.bad) G.todo.unshift(g); }; g.paint = true; G.todo.push(g); };
    // Everything a place is made of, once, as steps to run one a frame; after rblInit, whose noise it paints with. G.places[id].enter: its textures on their units again (rglLoad).
    function rkInit(G, id) {
        if (G.places && G.places[id]) return; const P = RK_PLACES[id], q = { P, tex: [], linked: false }; (G.places = G.places || {})[id] = q;
        const gl = G.gl, N = 512, sheet = 2048, unit = n => gl.TEXTURE0 + G.units.indexOf(n), step = (f, paint) => { if (paint) rkStep(G, q, f); else G.todo.push(f); }, mk = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }); let fbo, tiles, front, cv;
        const own = (name, kind) => { const t = gl.createTexture(); q.tex.push([name, kind, t]); gl.activeTexture(unit(name)); gl.bindTexture(kind, t); return t; }; q.enter = () => q.tex.forEach(([n, kind, t]) => { gl.activeTexture(unit(n)); gl.bindTexture(kind, t); });
        const draw = (target, w, h, prog, set) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); target(); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.useProgram(G.prog[prog].p); if (set) set(G.prog[prog].p); gl.bindVertexArray(G.mesh.whole.vao); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };
        step(() => { fbo = gl.createFramebuffer(); tiles = own('tTown', gl.TEXTURE_2D_ARRAY); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, gl.RGBA8, N, N, P.tiles); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); rglSharp(G, gl.TEXTURE_2D_ARRAY, 6); });
        for (let i = 0; i < P.tiles; i += 2) step(() => [i, i + 1].forEach(l => { if (l < P.tiles) draw(() => gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tiles, 0, l), N, N, P.tile, p => gl.uniform1i(gl.getUniformLocation(p, 'L'), l)); }), true);
        step(() => { gl.activeTexture(unit('tTown')); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); rglHalf(G, gl.TEXTURE_2D_ARRAY); cv = [mk(sheet, sheet), mk(sheet, sheet)]; const [c, g] = cv.map(q => q.getContext('2d')); g.fillStyle = '#000'; g.fillRect(0, 0, sheet, sheet); G.todo.unshift(...P.sheet(rkBrush(c, g, P.cells, P.seed || 31))); }, true);
        step(() => {
            ['tPaint', 'tMask'].forEach((n, i) => { gl.activeTexture(unit(n)); gl.bindTexture(gl.TEXTURE_2D, G.tex[n] = gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv[i]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); });
            front = own('tFront', gl.TEXTURE_2D); gl.texStorage2D(gl.TEXTURE_2D, 8, gl.RGBA8, sheet, sheet); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)); rglSharp(G, gl.TEXTURE_2D, 6);
        }, true);
        step(() => { draw(() => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, front, 0), sheet, sheet, 'front'); gl.activeTexture(unit('tFront')); gl.generateMipmap(gl.TEXTURE_2D); rglHalf(G, gl.TEXTURE_2D); ['tPaint', 'tMask'].forEach(n => gl.deleteTexture(G.tex[n])); cv = null; gl.deleteFramebuffer(fbo); }, true);
        step(() => [['tSky', P.sky, gl.REPEAT], ['tGlow', P.shine, gl.CLAMP_TO_EDGE]].forEach(([n, make, round]) => { if (!make) return; own(n, gl.TEXTURE_2D); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, make(mk)); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, round); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (G.aniso) gl.texParameterf(gl.TEXTURE_2D, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }));
        rkLinked(G, q);
    }
    // For an event's ready(G): asks for the bodies and the place, once; true when you can stand in it.
    function rkReady(G, id) { if (!G) return false; rzReady(G); if (!G.body) rblInit(G); if (!G.places || !G.places[id]) rkInit(G, id); return G.body.ready && G.at === id; }
    // ── By day ────────────────────────────────────────────────────────
    // day of rkDone: { top: how high things go, sky: d => [r, g, b] what the sky gives from the direction d, ground: [r, g, b] how much of its light the ground throws back, least: [r, g, b] in the darkest corner, lamps: how strong }.
    // Its programs are RKL_DAY, in the place's src. px of the sun's picture, of one bit of the sky's, of people's; how many bits the sky has; how wide a man's square is, in m.
    const RK_DAY = { sun: 2048, sky: 1024, men: 1024, ways: 63, wide: 2.8 };
    // Three rows that turn a point into its place on a picture seen from the direction s (0–1 across, up and deep), so that all that stands on the ground's box [x0, y0, w, h] is on it.
    function rkRows(s, [x0, y0, w, h], top, pad = 1) {
        const r = pcNorm(Math.abs(s[2]) > 0.98 ? [1, 0, 0] : [-s[1], s[0], 0]), u = pcCross(s, r), q = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? x0 + w + pad : x0 - pad, i & 2 ? y0 + h + pad : y0 - pad, i & 4 ? top : -0.5]);
        const [[a, b], [c, d], [e, f]] = [r, u, s].map(v => { const l = q.map(p => pcDot(p, v)), lo = Math.min(...l); return [lo, Math.max(...l) - lo]; });
        return [[...r.map(v => v / b), -a / b], [...u.map(v => v / d), -c / d], [...s.map(v => -v / f), (e + f) / f]];
    }
    // What to draw a depth picture into; the place as the frame block's sun sees it, into that.
    function rkDeep(G, t) { const gl = G.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { t, f }; }
    function rkShade(G, to, n, f) {
        const gl = G.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, n, n); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 2); if (f) f(); else { gl.useProgram(G.prog.suncast.p); gl.bindVertexArray(G.mesh.world.vao); gl.drawArrays(gl.TRIANGLES, 0, G.mesh.world.n); } gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    // Its light, once, in n steps (rglLoad): the sun's picture; the sky, bit by bit; the light map, in strips.
    function rkLight(G, i, n) {
        const gl = G.gl, B = G.hall, C = B.day, D = G.day || (G.day = {}), R = B.sun, N = G.low ? 21 : RK_DAY.ways, strips = 6, ways = n - 1 - strips, sun = gl.TEXTURE0 + G.units.indexOf('tSun'), mesh = p => { gl.useProgram(G.prog[p].p); gl.bindVertexArray(G.mesh.bake.vao); gl.drawArrays(gl.TRIANGLES, 0, G.mesh.bake.n); };
        const frame = rows => { B.sun = R.map((v, k) => rows[k] || v); rglBlock(G, null, B, 1, 1); B.sun = R; }, open = f => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, RG_ATLAS, RG_ATLAS); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true); };
        if (!i) {
            if (!D.sun) { D.sun = rkDeep(G, rglDepth(G, 'tSun', RK_DAY.sun)); D.men = rkDeep(G, rglDepth(G, 'tMen', RK_DAY.men)); } gl.activeTexture(sun); gl.bindTexture(gl.TEXTURE_2D, D.sun.t); frame({}); rkShade(G, D.sun, RK_DAY.sun);
            D.sky = rkDeep(G, rglDepth(G, 'tSun', RK_DAY.sky)); D.sum = gl.createTexture(); D.into = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0 + G.units.indexOf('tPaint')); gl.bindTexture(gl.TEXTURE_2D, D.sum); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, RG_ATLAS, RG_ATLAS);
            [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); gl.bindFramebuffer(gl.FRAMEBUFFER, D.into); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, D.sum, 0); open(D.into); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        } else if (i <= ways) for (let k = i - 1; k < N; k += ways) {
            // Evenly over the half dome; each counts for as much of it as it stands for.
            const z = (k + 0.5) / N, a = k * 2.39996, r = Math.sqrt(1 - z * z), d = [r * Math.cos(a), r * Math.sin(a), z]; gl.activeTexture(sun); gl.bindTexture(gl.TEXTURE_2D, D.sky.t);
            frame({ 0: [...d, 2], 4: [...C.sky(d).map(v => v * 2 / N), 0], ...Object.fromEntries(rkRows(d, B.box, C.top).map((v, j) => [8 + j, v])), 11: [0, 0, 0, 1], 12: [1 / RK_DAY.sky, 0.0012, 0, 0] }); rkShade(G, D.sky, RK_DAY.sky);
            open(D.into); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); mesh('daysky'); gl.disable(gl.BLEND);
        } else {
            const h = Math.ceil(Math.min(RG_ATLAS, B.used) / strips); gl.activeTexture(sun); gl.bindTexture(gl.TEXTURE_2D, D.sun.t); frame({ 1: [...C.ground, 0], 2: [...C.least, 0], 3: [...R[4].slice(0, 3).map(v => v * R[0][2]), 0], 5: [0, 0, 0, C.lamps || 4.6] });
            open(G.fbo); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, (i - 1 - ways) * h, RG_ATLAS, h); mesh('daybake'); gl.disable(gl.SCISSOR_TEST); if (i === n - 1) { [D.sum, D.sky.t].forEach(t => gl.deleteTexture(t)); [D.into, D.sky.f].forEach(f => gl.deleteFramebuffer(f)); gl.activeTexture(sun); gl.bindTexture(gl.TEXTURE_2D, D.sun.t); }
        }
        gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    // Before a frame: where on the sun's picture everybody is, those in sight and near first; then their pictures.
    function rkAim(G, view) {
        const R = G.hall.sun, o = G.body && G.body.rows, n = view.bodies && G.body.ready && !G.low ? Math.min(16, G.body.many || 0) : 0, at = p => [8, 9].map(k => R[k][0] * p[0] + R[k][1] * p[1] + R[k][2] * p[2] + R[k][3]), side = k => 1 / (Math.hypot(R[k][0], R[k][1], R[k][2]) * RK_DAY.wide);
        for (let i = 0; i < n; i++) { const k = i * RBL_WIDE * 4, hip = o[k + 10] || o[k + 8] || o[k + 9] ? [0, 4, 8].map(j => 0.95 * o[k + j + 2] - 0.01 * o[k + j + 1] + o[k + j + 3]) : [o[k + 228], o[k + 229], 0.4], q = at(hip); R[13 + (i >> 1)].splice(i & 1 ? 2 : 0, 2, ...q); }
        R[11][0] = n; R[11][1] = side(8); R[11][2] = side(9);
    }
    function rkCast(G, things) {
        const gl = G.gl, D = G.day, B = G.hall, n = B.sun[11][0]; if (B.stale) { B.stale = false; rkShade(G, D.sun, RK_DAY.sun); } if (!n) return;
        gl.activeTexture(gl.TEXTURE0 + G.units.indexOf('tPose')); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RBL_WIDE, n, gl.RGBA, gl.FLOAT, G.body.rows.subarray(0, n * RBL_WIDE * 4));
        rkShade(G, D.men, RK_DAY.men, () => {
            // Soldiers with helmet and vest, by a mesh of their own.
            const P = G.prog.men, rows = Array.from({ length: n }, (_, i) => i), mate = i => G.body.worn[i] > 3 && G.mesh['mate-cast']; gl.useProgram(P.p); if (P.who === undefined) P.who = gl.getUniformLocation(P.p, 'who');
            [['mate-cast', rows.filter(mate)], ['body-cast', rows.filter(i => !mate(i))]].forEach(([k, who]) => { if (!who.length) return; const m = G.mesh[k]; gl.bindVertexArray(m.vao); gl.uniform1iv(P.who, who); gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, who.length); });
            const h = G.prog.held, R = B.sun; if (!h) return; if (h.Th === undefined) h.Th = gl.getUniformLocation(h.p, 'Th'); gl.useProgram(h.p);
            things.forEach(t => { const far = G.mesh[t.mesh.replace(/-open$|-far$/, '') + '-far'] || G.mesh[t.mesh]; if (!t.gun || !far) return; const at = [8, 9].map(k => R[k][0] * t.p[0] + R[k][1] * t.p[1] + R[k][2] * t.p[2] + R[k][3]); let who = -1, near = 0.45; for (let i = 0; i < n; i++) { const c = R[13 + (i >> 1)], j = i & 1 ? 2 : 0, d = Math.max(Math.abs(at[0] - c[j]) * R[11][1], Math.abs(at[1] - c[j + 1]) * R[11][2]); if (d < near) { near = d; who = i; } } if (who < 0) return;
                const s = t.s || 1; gl.uniform4fv(h.Th, [0, 1, 2].flatMap(k => [t.m[k * 3] * s, t.m[k * 3 + 1] * s, t.m[k * 3 + 2] * s, t.p[k]]).concat([who, 0, 0, 0])); gl.bindVertexArray(far.vao); gl.drawElements(gl.TRIANGLES, far.body || far.n, gl.UNSIGNED_INT, 0); });
        });
    }
    // The cut-outs, before the bodies; the fires and their smoke, among what you can see through.
    function rkSolid(G, use) {
        const gl = G.gl, B = G.hall; if (!B.cuts.length) return; if (!B.fenced) { rglMesh(G, 'cuts', B.cuts, [[0, 3], [1, 3], [2, 1], [3, 2], [4, 2]]); B.fenced = true; }
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); use(B.cut, 'cuts'); gl.drawArrays(gl.TRIANGLES, 0, G.mesh.cuts.n); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    }
    // G.blaze, G.booms: what burns and what has just blown up besides (range-blast.js); a slow PC gets fewer lobes.
    function rkGlow(G, use) {
        const gl = G.gl, at = G.spots || (G.spots = { Fi: gl.getUniformLocation(G.prog.flame.p, 'Fi'), Bo: gl.getUniformLocation(G.prog.boom.p, 'Bo') }), own = G.hall.fires, F = own.concat((G.blaze || []).slice(own.length - 24)), B = (G.booms || []).filter(b => b[4] < 2.8).slice(-4);
        if (F.length) { use('flame', 'whole'); gl.uniform4fv(at.Fi, F.flat()); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, F.length * 4); }
        if (B.length) { use('boom', 'whole'); gl.uniform4fv(at.Bo, B.flatMap(([x, y, z, s, t, n]) => [x, y, z, s, t, n, G.body && G.body.ease ? 8 : 13, 0])); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, B.length * 14); }
    }
    // A car burnt out, a red barrel torn open: their corners in the place's mesh, moved and blackened; gone false: as they were built. Its pictures: rkCarArt's.
    function rkWreck(G, t, gone) {
        const B = G.hall, C = B.cells, [a, b] = B.spans[t.i], n = 11, out = new Float32Array(B.out.slice(a * 6 * n, b * 6 * n)), c = Math.cos(t.yaw), s = Math.sin(t.yaw), car = t.kind === 'car', gl = G.gl, INK = car ? { 0: '#24211F', 8: '#3B302A', 10: '#1E1A18', 16: '#5E4E46' } : { 8: '#2C231F', 16: '#2C231F' };
        if (gone) for (let i = 0; i < out.length; i += n) {
            const dx = out[i] - t.x, dy = out[i + 1] - t.y, z = out[i + 2]; let u = dx * c - dy * s, v = dx * s + dy * c, w = z; const h = k => { const q = Math.sin(Math.round(u * 25) * 12.9 + Math.round(v * 25) * 78.2 + Math.round(z * 25) * 37.7 + k * 9.1) * 43758.5; return q - Math.floor(q) - 0.5; }, e = [h(1), h(2), h(3)], tile = out[i + 6] % 32;
            if (car) { w -= 0.07 * Math.min(1, z / 0.3); if (z > 1.2) w -= 0.13 + 0.12 * e[2]; if (z > 0.7 && v > 1.2) w += 0.15 * (v - 1.12) / 1.15; if (z > 0.5 && z < 1.2) { u += 0.10 * e[0]; v += 0.08 * e[1]; w += 0.05 * e[2]; } }
            else { const r = 1.12 + 0.5 * z * (0.6 + e[0]); u *= r; v *= r; w = z < 0.45 ? z * 0.6 : 0.27 + (z - 0.45) * 0.35 + 0.16 * Math.max(0, e[2]); }
            out[i] = t.x + u * c + v * s; out[i + 1] = t.y - u * s + v * c; out[i + 2] = w; const flank = Math.abs(out[i + 3] * c - out[i + 4] * s) > 0.5; if (INK[tile]) out[i + 6] = rkInk(tile, car && tile === 16 && !flank ? '#2C2420' : INK[tile]);
            if (car && tile === 16) { const X = out[i + 9] * 2048, Y = out[i + 10] * 2048, q = flank && [C.sedan, C.cop].find(q => q && X >= q[0] && X < q[0] + q[2] && Y > q[1] && Y < q[1] + q[3]); if (q) { out[i + 9] += (C.wreck[0] - q[0]) / 2048; out[i + 10] += (C.wreck[1] - q[1]) / 2048; } else if (Math.abs(X - 2048 * B.lamp[0]) < 2 && Math.abs(Y - 2048 * B.lamp[1]) < 2) { out[i + 9] = (C.wreck[0] + 317.44) / 2048; out[i + 10] = (C.wreck[1] + 77.44) / 2048; } }
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, G.mesh.world.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, a * 6 * n * 4, out); B.stale = !!B.day;
    }
