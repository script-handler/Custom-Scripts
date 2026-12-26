    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — CARGO (what ammunition lies about in: bags, boxes, the parachute one comes down on, its flare and red smoke; on range-world.js and range-gl.js)
    // ═══════════════════════════════════════════════════════════════════

    // ── The things ────────────────────────────────────────────────────
    // rgClay, told in metres and built k times smaller, so that its light and its cloth fit things half a metre long: they are drawn with s: k.
    function rlClay(k, seed = 7) {
        const C = rgClay(), rnd = ppRandom(seed), P = p => p.map(v => v / k), size = r => (Array.isArray(r) ? r.map(v => v / k) : r / k), L = { C, k, rnd, some: (a, b) => a + (b - a) * rnd(), pick: l => l[Math.floor(rnd() * l.length)] };
        // A colour, lighter or darker; by chance as well.
        L.tint = (hex, f = 1, by = 0) => { const h = typeof hex === 'number' ? hex : parseInt(hex.slice(1), 16), g = f * (1 + by * (2 * rnd() - 1)); return [16, 8, 0].reduce((s, i) => s * 256 + Math.max(0, Math.min(255, Math.round((h >> i & 255) * g))), 0); };
        L.box = (x0, x1, y0, y1, z0, z1, ink, g = 'poly', b = 0.004) => C.bar([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(P), y0 / k, y1 / k, ink, g, b / k);
        L.bar = (pts, y0, y1, ink, g = 'poly', b = 0.003) => C.bar(pts.map(P), y0 / k, y1 / k, ink, g, b / k);
        L.plate = (pts, x0, x1, ink, g = 'poly', b = 0.003) => C.plate(pts.map(P), (x1 - x0) / k, ink, g, (x0 + x1) / 2 / k, b / k);
        L.rod = (a, b, r0, r1, ink, g = 'poly', n = 8, c = 0) => C.rod(P(a), P(b), r0 / k, r1 / k, ink, g, n, c / k);
        L.tube = (path, r, o) => C.tube(path.map(P), (q, i) => size(typeof r === 'function' ? r(q, i) : r), Object.assign({}, o, o.bulge ? { bulge: (q, t) => o.bulge(q, t) / k } : {}));
        L.skin = (rows, o) => C.skin(rows.map(r => r.map(P)), o.inn ? Object.assign({}, o, { inn: P(o.inn) }) : o);
        L.face = (a, b, c, d, n, ink, g = 'poly') => C.face(P(a), P(b), P(c), P(d), n, ink, g);
        // The same with a slope of its own at each corner.
        L.quad = (a, b, c, d, N, ink, g = 'poly') => { L.face(a, b, c, d, N[0], ink, g); const r = C.raw(), f = g === 'steel' ? 2 : 1, n = C.count() - 6; [0, 1, 2, 0, 2, 3].forEach((q, i) => N[q].forEach((v, j) => { r[(n + i) * 7 + 3 + j] = v * f; })); };
        // The sides of an oblong, those named only: w e (x), s n (y), b t (z). Cheap: two triangles each.
        L.sides = (x0, x1, y0, y1, z0, z1, ink, g = 'poly', of = 'wesnt') => [...of].forEach(s => { const i = 'wesnbt'.indexOf(s), a = i >> 1, lo = [x0, y0, z0], hi = [x1, y1, z1], n = [0, 0, 0], [b, c] = [[1, 2], [0, 2], [0, 1]][a], at = (p, q) => { const o = []; o[a] = i & 1 ? hi[a] : lo[a]; o[b] = p; o[c] = q; return o; }; n[a] = i & 1 ? 1 : -1; L.face(at(lo[b], lo[c]), at(hi[b], lo[c]), at(hi[b], hi[c]), at(lo[b], hi[c]), n, ink, g); });
        // A board or a plate that looks towards a side (as above): its face, and the rounded edges round it, b wide. o: g its stuff; deep: its sides too; wear 0–1: along how much of its edges the paint is off, bare: what shows there; edge: how much lighter the rest of them is.
        L.pad = (side, x0, x1, y0, y1, z0, z1, b, ink, o = {}) => {
            const i = 'wesnbt'.indexOf(side), a = i >> 1, s = i & 1 ? 1 : -1, W = [[1, 2], [0, 2], [0, 1]][a], lo = [x0, y0, z0], hi = [x1, y1, z1], f = s > 0 ? hi[a] : lo[a], end = s > 0 ? lo[a] : hi[a], ax = (k, v) => { const n = [0, 0, 0]; n[k] = v; return n; }, at = (p, x, y, h) => { const o = []; o[a] = h; o[p] = x; o[W[0] + W[1] - p] = y; return o; }, F = ax(a, s), g = o.g, [u, v] = W;
            L.quad(at(u, lo[u] + b, lo[v] + b, f), at(u, hi[u] - b, lo[v] + b, f), at(u, hi[u] - b, hi[v] - b, f), at(u, lo[u] + b, hi[v] - b, f), [F, F, F, F], ink, g);
            for (const [p, q] of [[u, v], [v, u]]) for (const e of [0, 1]) {
                const n = ax(q, e ? 1 : -1), out = e ? hi[q] : lo[q], inn = out + (e ? -b : b), l = hi[p] - lo[p], m = o.wear ? Math.max(1, Math.round(l / 0.13)) : 1; let c = 0;
                for (let j = 1; j <= m; j++) { const d = j < m ? (j + L.some(-0.35, 0.35)) / m : 1, X = t => lo[p] + l * t, I = t => lo[p] + b + (l - 2 * b) * t; L.quad(at(p, I(c), inn, f), at(p, I(d), inn, f), at(p, X(d), out, f - s * b), at(p, X(c), out, f - s * b), [F, F, n, n], o.wear && rnd() < o.wear ? L.tint(o.bare || RL_WOOD, 0.85, 0.2) : L.tint(ink, o.edge || 1.12, 0.06), g); c = d; }
                if (o.deep) L.quad(at(p, lo[p], out, f - s * b), at(p, hi[p], out, f - s * b), at(p, hi[p], out, end), at(p, lo[p], out, end), [n, n, n, n], ink, g);
            }
        };
        // A flat patch of any outline, painted on: at(u, v) where that is on the thing.
        L.patch = (pts, at, n, ink, g) => { for (let i = 1; i + 1 < pts.length; i += 2) { const q = [pts[0], pts[i], pts[i + 1], pts[Math.min(i + 2, pts.length - 1)]].map(p => at(...p)); L.face(q[0], q[1], q[2], q[3], n, ink, g); } };
        // Done: tone(p, n) says how much of the light gets there besides what the builder found out (in the thing's own metres).
        L.done = (tone, bare) => {
            if (!bare) C.shade(0, [0]); const m = C.done(), a = m.all; m.k = k; if (tone) for (let i = 0; i < a.length; i += m.wide) { const ao = a[i + 10] % 2, l = Math.hypot(a[i + 3], a[i + 4], a[i + 5]) || 1; a[i + 10] += Math.max(0.03, Math.min(1, ao * tone([a[i] * k, a[i + 1] * k, a[i + 2] * k], [a[i + 3] / l, a[i + 4] / l, a[i + 5] / l]))) - ao; } return m;
        };
        return L;
    }
    // 0–1, always the same for the same numbers.
    const rlHash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    // What of an outline lies between two heights (v).
    const rlSlice = (pts, v0, v1) => [[v0, 1], [v1, -1]].reduce((p, [v, s]) => p.flatMap((a, i) => { const b = p[(i + 1) % p.length], x = (a[1] - v) * s, y = (b[1] - v) * s, m = [a[0] + (b[0] - a[0]) * x / (x - y), v]; return x >= 0 ? (y >= 0 ? [b] : [m]) : y >= 0 ? [m, b] : []; }), pts);
    // Stencils: each letter as pieces with the bridges a stencil needs, 1 high; its width first.
    const RL_CUT = {
        A: [0.82, [0, 0, 0.215, 0, 0.385, 1, 0.28, 1], [0.605, 0, 0.82, 0, 0.54, 1, 0.435, 1], [0.29, 0.22, 0.53, 0.22, 0.497, 0.39, 0.323, 0.39]],
        M: [1, [0, 0, 0.2, 0, 0.2, 1, 0, 1], [0.8, 0, 1, 0, 1, 1, 0.8, 1], [0.24, 0.62, 0.475, 0.12, 0.475, 0.5, 0.24, 1], [0.525, 0.12, 0.76, 0.62, 0.76, 1, 0.525, 0.5]],
        O: [0.86, ...[1, -1].flatMap(s => { const a = [[0.03, 0], [0.24, 0], [0.43, 0.2], [0.43, 0.8], [0.24, 1], [0.03, 1]], b = [[0.03, 0.2], [0.155, 0.2], [0.22, 0.27], [0.22, 0.73], [0.155, 0.8], [0.03, 0.8]]; return [0, 1, 2, 3, 4].map(i => [a[i], a[i + 1], b[i + 1], b[i]].flatMap(([x, y]) => [0.43 + s * x, y])); })],
        // A cartridge standing: its case, its bullet.
        '|': [0.3, [0, 0, 0.3, 0, 0.3, 0.07, 0, 0.07], [0.02, 0.1, 0.28, 0.1, 0.28, 0.6, 0.02, 0.6], [0.05, 0.66, 0.25, 0.66, 0.25, 0.8, 0.05, 0.8], [0.05, 0.8, 0.25, 0.8, 0.19, 0.94, 0.11, 0.94], [0.11, 0.94, 0.19, 0.94, 0.15, 1, 0.15, 1]]
    };
    // Small print: strokes on a field 1 wide, 2 high.
    const RL_PEN = { 0: [[0, 0, 1, 0], [1, 0, 1, 2], [1, 2, 0, 2], [0, 2, 0, 0]], 2: [[0, 2, 1, 2], [1, 2, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0], [0, 0, 1, 0]], 4: [[0, 2, 0, 1], [0, 1, 1, 1], [1, 2, 1, 0]], 5: [[1, 2, 0, 2], [0, 2, 0, 1.1], [0, 1.1, 1, 1.1], [1, 1.1, 1, 0], [1, 0, 0, 0]], 6: [[1, 2, 0, 2], [0, 2, 0, 0], [0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1]], 7: [[0, 2, 1, 2], [1, 2, 0.4, 0]], 8: [[0, 0, 1, 0], [1, 0, 1, 2], [1, 2, 0, 2], [0, 2, 0, 0], [0, 1, 1, 1]], M: [[0, 0, 0, 2], [0, 2, 0.5, 1], [0.5, 1, 1, 2], [1, 2, 1, 0]], R: [[0, 0, 0, 2], [0, 2, 1, 2], [1, 2, 1, 1], [1, 1, 0, 1], [0.4, 1, 1, 0]], D: [[0, 0, 0, 2], [0, 2, 0.6, 2], [0.6, 2, 1, 1.5], [1, 1.5, 1, 0.5], [1, 0.5, 0.6, 0], [0.6, 0, 0, 0]], S: [[1, 2, 0, 2], [0, 2, 0, 1], [0, 1, 1, 1], [1, 1, 1, 0], [1, 0, 0, 0]], P: [[0, 0, 0, 2], [0, 2, 1, 2], [1, 2, 1, 1], [1, 1, 0, 1]], O: [[0, 0, 1, 0], [1, 0, 1, 2], [1, 2, 0, 2], [0, 2, 0, 0]], L: [[0, 2, 0, 0], [0, 0, 1, 0]], I: [[0.5, 0, 0.5, 2]], C: [[1, 2, 0, 2], [0, 2, 0, 0], [0, 0, 1, 0]], E: [[1, 2, 0, 2], [0, 2, 0, 0], [0, 0, 1, 0], [0, 1, 0.8, 1]], '.': [[0.35, 0.1, 0.65, 0.1]] };
    // Painted on: at(u, v) where on the thing, u to the reader's right from the middle, v up; h how high the letters are, v where they stand; boards: the heights between which there is something to paint on.
    const rlStencil = (L, text, at, n, h, v, ink, boards) => { const w = [...text].map(c => (RL_CUT[c][0] + 0.2) * h), all = w.reduce((s, q) => s + q, 0) - 0.2 * h; let x = -all / 2; [...text].forEach((c, i) => { RL_CUT[c].slice(1).forEach(q => { const p = [0, 2, 4, 6].map(j => [x + q[j] * h, v + q[j + 1] * h]); (boards || [[-9, 9]]).forEach(([a, b]) => { const s = rlSlice(p, a, b); if (s.length > 2) L.patch(s, at, n, L.tint(ink, 1, 0.06)); }); }); x += w[i]; }); };
    const rlSmall = (L, text, at, n, h, v, ink, bold = 0.16) => { const k = h / 2, all = text.length * 1.5 - 0.5; [...text].forEach((c, i) => (RL_PEN[c] || []).forEach(([a, b, c, d]) => { const l = Math.hypot(c - a, d - b), e = [(c - a) / l * bold, (d - b) / l * bold], x = i * 1.5 - all / 2, P = (p, q, s, m) => at((x + p - e[1] * s + e[0] * m) * k, v + (q + e[0] * s + e[1] * m) * k); L.face(P(a, b, -1, -1), P(c, d, -1, 1), P(c, d, 1, 1), P(a, b, 1, -1), n, ink); })); };
    // Years of use on a board: thin cracks along it, and patches where the paint is off, down to `bare`. u along the board.
    const rlWorn = (L, at, n, [u0, u1], [v0, v1], cracks, chips, ink = '#262915', bare = RL_WOOD) => {
        for (let i = 0; i < cracks; i++) { const l = L.some(0.05, 0.3), u = L.some(u0, Math.max(u0, u1 - l)), v = L.some(v0 + 0.006, v1 - 0.006), w = L.some(0.0006, 0.0014), d = L.some(-0.002, 0.002), e = Math.min(u1, u + l); L.face(at(u, v - w), at(e, v + d), at(e, v + d), at(u + 0.01, v + w), n, L.tint(ink, 1, 0.2)); }
        for (let i = 0; i < chips; i++) { const l = L.some(0.012, 0.045), h = L.some(0.002, 0.007), u = L.some(u0 + l, u1 - l), v = L.some(v0 + h, v1 - h); L.patch([[u - l, v], [u - 0.4 * l, v - h], [u + 0.5 * l, v - h * 0.7], [u + l, v + 0.2 * h], [u + 0.3 * l, v + h], [u - 0.5 * l, v + 0.5 * h]], at, n, L.tint(bare, 0.8, 0.25)); }
    };

    // The supply box, of boards: half across, half along, the tub's rim, the lid's top. Its front is towards -x; the lid turns about the back edge of the rim.
    const RL_BOX = { x: 0.275, y: 0.475, rim: 0.332, top: 0.45, k: 3 };
    const RL_OLIVE = '#474D2B', RL_WHITE = '#DBD7C7', RL_IRON = '#4B4D50', RL_WOOD = '#96784D', RL_ROPE = '#9C875C', RL_BRASS = '#C2923E', RL_COPPER = '#A5603A';
    const RL_BOARDS = [[0.036, 0.132], [0.135, 0.232], [0.235, 0.328]], rlBoth = f => [-1, 1].forEach(f);
    function rlBox(fine) {
        const L = rlClay(RL_BOX.k, 11), { pad, face, tint } = L, X = RL_BOX.x, Y = RL_BOX.y, Z = RL_BOX.rim, w = 0.016, iron = '#35373A', board = { wear: fine ? 0.2 : 0 }, thick = { wear: fine ? 0.25 : 0, deep: true };
        const side = (s, a, b, ...q) => pad(s < 0 ? 'w' : 'e', ...(s < 0 ? [-b, -a] : [a, b]), ...q), end = (s, a, b, x0, x1, ...q) => pad(s < 0 ? 's' : 'n', x0, x1, ...(s < 0 ? [-b, -a] : [a, b]), ...q);
        // Runners; the walls, three boards each, no two alike; bare wood within.
        rlBoth(s => { const x = s * 0.18; L.sides(x - 0.03, x + 0.03, -Y + 0.012, Y - 0.012, 0, 0.034, tint('#5A482F', 1, 0.1), 'poly', 'wesn'); });
        rlBoth(s => { L.sides(...(s < 0 ? [-X + 0.0045, -X + w] : [X - w, X - 0.0045]), -Y + 0.004, Y - 0.004, 0.034, Z - 0.004, '#17180E', 'poly', s < 0 ? 'w' : 'e'); L.sides(-X + w, X - w, ...(s < 0 ? [-Y + 0.0085, -Y + w] : [Y - w, Y - 0.0085]), 0.034, Z - 0.004, '#17180E', 'poly', s < 0 ? 's' : 'n'); });
        RL_BOARDS.forEach(([a, b], i) => rlBoth(s => {
            const j = L.some(0, 0.0025); side(s, X - w, X - j, -Y + 0.002, Y - 0.002, a, b, 0.0045, tint(RL_OLIVE, 1, 0.11), board); end(s, Y - w, Y - 0.004 - j, -X + 0.006, X - 0.006, a, b, 0.0045, tint(RL_OLIVE, 0.95, 0.11), board);
            const c = a - (i ? 0.001 : 0), d = b + 0.001; L.sides(...(s < 0 ? [-X, -X + w] : [X - w, X]), -Y + w, Y - w, c, d, tint(RL_WOOD, 0.8, 0.12), 'poly', s < 0 ? 'e' : 'w'); L.sides(-X + w, X - w, ...(s < 0 ? [-Y, -Y + w] : [Y - w, Y]), c, d, tint(RL_WOOD, 0.8, 0.12), 'poly', s < 0 ? 'n' : 's');
        }));
        L.sides(-X + 0.004, X - 0.004, -Y + 0.004, Y - 0.004, 0.034, 0.05, '#4A3C28', 'poly', 'bt'); rlBoth(s => { L.sides(...(s < 0 ? [-X + 0.0045, -X + w] : [X - w, X - 0.0045]), -Y + 0.004, Y - 0.004, 0, 0.3285, RL_WOOD, 'poly', 't'); L.sides(-X + w, X - w, ...(s < 0 ? [-Y + 0.008, -Y + w] : [Y - w, Y - 0.008]), 0, 0.3285, RL_WOOD, 'poly', 't'); });
        // Upright battens at the ends, nails in them; a grip across each end, its rope out of one hole and into the other.
        rlBoth(s => rlBoth(t => {
            side(s, X - 0.005, X + 0.013, t * 0.437 - 0.036, t * 0.437 + 0.036, 0.034, Z - 0.002, 0.004, tint(RL_OLIVE, 0.86, 0.06), thick); end(t, Y - 0.009, Y + 0.013, s * 0.245 - 0.031, s * 0.245 + 0.031, 0.034, Z - 0.002, 0.004, tint(RL_OLIVE, 0.86, 0.06), thick);
            if (fine) RL_BOARDS.forEach(([a, b]) => [0.3, 0.7].forEach((q, i) => { const z = a + (b - a) * q, y = t * 0.437 + (i ? 0.013 : -0.013), x = s * (X + 0.0142); L.face([x, y - 0.004, z], [x, y, z - 0.004], [x, y + 0.004, z], [x, y, z + 0.004], [s, 0, 0], tint('#2A2723', 1, 0.2)); }));
        }));
        rlBoth(t => {
            end(t, Y - 0.006, Y + 0.022, -0.2, 0.2, 0.205, 0.262, 0.006, tint(RL_OLIVE, 0.9, 0.05), thick); rlBoth(s => { const y = t * (Y + 0.0228), p = (i, r) => [s * 0.115 + r * Math.cos(i * 1.0472), y, 0.233 + r * Math.sin(i * 1.0472)]; [0, 2, 4].forEach(i => face(p(0, 0), p(i, 0.0155), p(i + 1, 0.0155), p(i + 2, 0.0155), [0, t, 0], '#0C0B08')); });
            const N = 17; L.tube(Array.from({ length: N }, (_, i) => { const q = i / (N - 1) * 2 - 1, h = 1 - q * q; return [0.115 * q * (1 + 0.14 * h), t * (Y + 0.014 + 0.038 * Math.pow(h, 0.45)), 0.235 - 0.100 * Math.pow(h, 0.8)]; }), 0.0108, { side: [0, 0, 1], n: 6, g: (i, j) => [(i + j) % 3 ? tint(RL_ROPE, 1, 0.08) : tint(RL_ROPE, 0.5), 'knit'], ends: 0 });
        });
        // The catches' lower halves; the hinges'.
        rlBoth(t => {
            const y = t * 0.2; pad('w', -X - 0.004, -X + 0.002, y - 0.02, y + 0.02, 0.284, Z - 0.003, 0.0015, iron, { g: 'steel', deep: true }); if (fine) { L.bar([[-X - 0.004, 0.291], [-X - 0.016, 0.292], [-X - 0.0115, Z + 0.012], [-X - 0.0055, Z + 0.012]], y - 0.012, y + 0.012, RL_IRON, 'steel', 0.0015); rlBoth(e => L.rod([-X - 0.012, y + e * 0.016, 0.302], [-X - 0.0135, y + e * 0.016, Z + 0.03], 0.0022, 0.0022, '#77797B', 'steel', 5)); L.rod([-X - 0.0135, y - 0.018, Z + 0.03], [-X - 0.0135, y + 0.018, Z + 0.03], 0.0022, 0.0022, '#77797B', 'steel', 5); }
            pad('e', X - 0.002, X + 0.004, t * 0.25 - 0.022, t * 0.25 + 0.022, 0.262, Z - 0.004, 0.0015, iron, { g: 'steel', deep: true }); if (fine) L.rod([X + 0.006, t * 0.25 - 0.03, Z], [X + 0.006, t * 0.25 + 0.03, Z], 0.0065, 0.0065, RL_IRON, 'steel', 7);
        });
        // What is in it, to be read from either side; the years, over the letters too.
        rlBoth(s => { const at = h => (u, v) => [s * (X + h), s * u, v], n = [s, 0, 0]; rlStencil(L, 'AMMO', at(0.0017), n, 0.150, 0.141, RL_WHITE, RL_BOARDS.map(([a, b]) => [a + 0.004, b - 0.004])); if (fine) { rlSmall(L, '5.56 MM  840 RDS', at(0.0017), n, 0.027, 0.074, tint(RL_WHITE, 0.9)); RL_BOARDS.forEach(b => { rlWorn(L, at(0.0011), n, [-0.39, 0.39], b, 5, 2); rlWorn(L, at(0.0026), n, [-0.33, 0.33], b, 3, 3, RL_OLIVE, '#4F5530'); }); } });
        if (fine) rlBoth(t => RL_BOARDS.forEach(b => rlWorn(L, (u, v) => [u, t * (Y - 0.0028), v], [0, t, 0], [-0.21, 0.21], b, 2, 1)));
        return L.done(p => (0.42 + 0.58 * Math.min(1, Math.max(0, p[2] - 0.005) / 0.13)) * (0.80 + 0.20 * rlHash(Math.round(p[1] * 60), Math.round(p[2] * 40 + p[0] * 90))));
    }
    // Its lid, told from the hinge: the box's front edge lies at -2 (x + 6 mm).
    function rlLid(fine) {
        const L = rlClay(RL_BOX.k, 23), { pad, face, tint } = L, X = 2 * RL_BOX.x + 0.012, Y = RL_BOX.y + 0.012, H = RL_BOX.top - RL_BOX.rim, w = 0.016, iron = '#35373A', top = H - 0.013, board = { wear: fine ? 0.22 : 0 }, thick = { wear: fine ? 0.25 : 0, deep: true };
        // A frame of four boards, five more over it, a batten across them near each end.
        rlBoth(s => { pad(s < 0 ? 'w' : 'e', ...(s < 0 ? [-X, -X + w] : [-w, 0]), -Y, Y, 0.003, H - 0.029, 0.0045, tint(RL_OLIVE, 1, 0.08), board); pad(s < 0 ? 's' : 'n', -X, 0, ...(s < 0 ? [-Y, -Y + w] : [Y - w, Y]), 0.003, H - 0.029, 0.0045, tint(RL_OLIVE, 0.95, 0.08), board); });
        const cuts = [0, 0.19, 0.415, 0.6, 0.815, 1].map(q => -X - 0.004 + q * (X + 0.008)), boards = cuts.slice(1).map((b, i) => [cuts[i] + 0.0014, b - 0.0014]);
        L.sides(-X, 0, -Y, Y, H - 0.031, top - 0.005, '#17180E', 'poly', 't');
        boards.forEach(([a, b]) => pad('t', a, b, -Y - 0.004 + L.some(0, 0.005), Y + 0.004 - L.some(0, 0.005), H - 0.031, top - L.some(0, 0.0025), 0.005, tint(RL_OLIVE, 1.03, 0.11), thick));
        rlBoth(t => { pad('t', -X + 0.012, -0.012, t * 0.37 - 0.034, t * 0.37 + 0.034, top - 0.003, H, 0.005, tint(RL_OLIVE, 0.88, 0.05), thick); if (fine) boards.forEach(([a, b]) => [0.3, 0.7].forEach((q, i) => { const x = a + (b - a) * q, y = t * 0.37 + (i ? 0.013 : -0.013), z = H + 0.0012; face([x - 0.004, y, z], [x, y - 0.004, z], [x + 0.004, y, z], [x, y + 0.004, z], [0, 0, 1], tint('#2A2723', 1, 0.2)); })); });
        // Corners shod with iron; catches and hinges, their upper halves.
        rlBoth(s => rlBoth(t => { const x = s < 0 ? -X : 0, o = { g: 'steel', deep: true }; pad(t < 0 ? 's' : 'n', ...(s < 0 ? [x - 0.003, x + 0.045] : [x - 0.045, x + 0.003]), ...(t < 0 ? [-Y - 0.0055, -Y] : [Y, Y + 0.0055]), 0.012, H - 0.034, 0.0015, tint(iron, 1, 0.1), o); pad(s < 0 ? 'w' : 'e', ...(s < 0 ? [x - 0.0045, x] : [x, x + 0.0045]), ...(t < 0 ? [-Y - 0.003, -Y + 0.045] : [Y - 0.045, Y + 0.003]), 0.012, H - 0.034, 0.0015, tint(iron, 1, 0.1), o); }));
        rlBoth(t => { pad('w', -X - 0.005, -X, t * 0.2 - 0.02, t * 0.2 + 0.02, 0.008, 0.062, 0.0015, iron, { g: 'steel', deep: true }); if (fine) L.bar([[-X - 0.005, 0.024], [-X - 0.017, 0.026], [-X - 0.017, 0.032], [-X - 0.005, 0.036]], t * 0.2 - 0.016, t * 0.2 + 0.016, RL_IRON, 'steel', 0.001); pad('e', 0, 0.005, t * 0.25 - 0.022, t * 0.25 + 0.022, 0.006, 0.066, 0.0015, iron, { g: 'steel', deep: true }); });
        // On top five cartridges, so that it says the same from above.
        const at = h => (u, v) => [-X / 2 + v, -u, top + h], n = [0, 0, 1], on = boards.map(([a, b]) => [a + X / 2 + 0.006, b + X / 2 - 0.006]); rlStencil(L, '|||||', at(0.0016), n, 0.27, -0.135, RL_WHITE, on);
        if (fine) { on.forEach(b => { rlWorn(L, at(0.0009), n, [-0.33, 0.33], b, 6, 3); rlWorn(L, at(0.0025), n, [-0.24, 0.24], b, 3, 3, RL_OLIVE, '#4F5530'); }); rlWorn(L, (u, v) => [-X - 0.0011, u, v], [-1, 0, 0], [-0.44, 0.44], [0.003, H - 0.03], 5, 3); rlWorn(L, (u, v) => [0.0011, u, v], [1, 0, 0], [-0.44, 0.44], [0.003, H - 0.03], 5, 3); }
        // Its inside: bare wood, two battens.
        boards.forEach(([a, b]) => L.sides(Math.max(-X + w, a - 0.0014), Math.min(-w, b + 0.0014), -Y + w, Y - w, H - 0.033, H - 0.03, tint(RL_WOOD, 0.75, 0.14), 'poly', 'b')); rlBoth(t => { pad('b', -X + 0.03, -0.03, t * 0.28 - 0.03, t * 0.28 + 0.03, H - 0.046, H - 0.031, 0.003, tint(RL_WOOD, 0.95), { deep: true }); });
        L.sides(-X + w, -w, -Y + w, Y - w, 0.003, H - 0.03, tint(RL_WOOD, 0.7), 'poly', ''); rlBoth(s => { L.sides(...(s < 0 ? [-X, -X + w] : [-w, 0]), -Y + w, Y - w, 0.003, H - 0.03, tint(RL_WOOD, 0.75, 0.1), 'poly', s < 0 ? 'e' : 'w'); L.sides(-X + w, -w, ...(s < 0 ? [-Y, -Y + w] : [Y - w, Y]), 0.003, H - 0.03, tint(RL_WOOD, 0.75, 0.1), 'poly', s < 0 ? 'n' : 's'); L.sides(...(s < 0 ? [-X + 0.0045, -X + w] : [-w, -0.0045]), -Y, Y, 0.003, H, RL_WOOD, 'poly', 'b'); L.sides(-X + w, -w, ...(s < 0 ? [-Y + 0.0045, -Y + w] : [Y - w, Y - 0.0045]), 0.003, H, RL_WOOD, 'poly', 'b'); });
        return L.done(p => 0.82 + 0.18 * rlHash(Math.round(p[1] * 60), Math.round(p[0] * 90 + p[2] * 40)));
    }

    // Half of something round that lies about, the half you see: from a along d, up the way it faces; prof: [how far along, how thick, colour of the piece up to there, its stuff].
    const rlHalf = (L, a, d, up, prof, m = 4) => { const s = rgTurn(d, up); L.skin(prof.map(([h, r]) => Array.from({ length: m + 1 }, (_, i) => { const t = i / m * Math.PI; return a.map((v, j) => v + d[j] * h + r * (Math.cos(t) * s[j] + Math.sin(t) * up[j])); })), { open: true, inn: a.map((v, j) => v + d[j] * prof[prof.length >> 1][0] - up[j]), g: i => [prof[i][2], prof[i][3] || 'steel'] }); };
    const RL_ROUND = [[0, 0.0100], [0.088, 0.0096, RL_BRASS], [0.098, 0.0067, RL_BRASS], [0.112, 0.0060, RL_COPPER], [0.131, 0.0006, RL_COPPER]];
    // What lies in it, seen once the lid is up: magazines in rows, a belt folded twice, grenades, shotgun shells; the cords that hold the lid. How far that swings back.
    const RL_SWING = 1.85;
    function rlLoad() {
        const L = rlClay(RL_BOX.k, 5), { sides, tint, some } = L, X = RL_BOX.x - 0.017, Y = RL_BOX.y - 0.017, dark = '#26282B', poly = '#33342F';
        sides(-X, X, -Y, Y, 0.1, 0.21, '#15120D', 'poly', 't'); [-0.158, 0.162].forEach(y => sides(-X, X, y - 0.006, y + 0.006, 0.05, 0.305, tint(RL_WOOD, 0.9, 0.06), 'poly', 'snt'));
        // Magazines on end, close together; some have been taken.
        for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) {
            const x = -0.19 + i * 0.127 + some(-0.003, 0.003), y = -0.436 + j * 0.0355, z = 0.282 + some(-0.007, 0.007); if (i === 1 && j > 5 || i === 2 && j === 7 || i === 3 && j > 6) continue;
            sides(x - 0.052, x + 0.052, y - 0.0155, y + 0.0155, 0.18, z, tint(j % 3 ? poly : dark, 1, 0.12), 'guard', 'wst'); L.face([x - 0.047, y - 0.0105, z + 0.0008], [x + 0.044, y - 0.0105, z + 0.0008], [x + 0.044, y + 0.0105, z + 0.0008], [x - 0.047, y + 0.0105, z + 0.0008], [0, 0, 1], '#08080A');
            rlHalf(L, [x + 0.042, y, z - 0.001], [-1, 0, 0], [0, 0, 1], [[0, 0.0088], [0.062, 0.0085, RL_BRASS], [0.070, 0.0055, RL_BRASS], [0.088, 0.0008, RL_COPPER]], 3);
        }
        // The belt: its rounds side by side, points to the front, in a bow from one layer to the next.
        for (let i = 0; i < 22; i++) { const back = i > 10, q = back ? 21 - i : i, y = -0.133 + q * 0.0262 + some(-0.0015, 0.0015), z = (back ? 0.272 : 0.262) + 0.010 * Math.sin(q * 0.9 + (back ? 2 : 0)), x = back ? 0.236 : 0.082, t = some(-0.03, 0.03); rlHalf(L, [x, y, z], pcNorm([-1, t, some(-0.03, 0.03)]), [0, 0, 1], RL_ROUND, 3); if (i % 2) L.face([x - 0.030, y - 0.014, z + 0.0085], [x - 0.052, y - 0.014, z + 0.0085], [x - 0.052, y + 0.014, z + 0.0085], [x - 0.030, y + 0.014, z + 0.0085], [0, 0, 1], '#2B2C2F', 'steel'); }
        // Grenades.
        [[-0.195, 0.222], [-0.10, 0.222], [-0.195, 0.318], [-0.10, 0.318], [-0.195, 0.412], [-0.10, 0.412]].forEach(([x, y], i) => {
            if (i === 3) return; const z = 0.235, r = 0.040, a = some(0, 6), c = Math.cos(a), s = Math.sin(a); L.skin([0, 0.55, 1.0, 1.3].map(f => Array.from({ length: 9 }, (_, j) => { const t = j / 9 * 6.2832; return [x + r * Math.cos(f) * Math.cos(t), y + r * Math.cos(f) * Math.sin(t), z + r * Math.sin(f)]; })), { ink: tint('#4E5230', 1, 0.08), g: 'poly' });
            L.rod([x, y, z + 0.036], [x, y, z + 0.056], 0.0145, 0.0135, '#6C6E66', 'steel', 6); L.quad([x - s * 0.0065, y + c * 0.0065, z + 0.060], [x + s * 0.0065, y - c * 0.0065, z + 0.060], [x + c * 0.034 + s * 0.006, y + s * 0.034 - c * 0.006, z + 0.043], [x + c * 0.034 - s * 0.006, y + s * 0.034 + c * 0.006, z + 0.043], [[0, 0, 1], [0, 0, 1], [c * 0.6, s * 0.6, 0.8], [c * 0.6, s * 0.6, 0.8]], '#7C8062', 'steel');
        });
        // Shotgun shells in their carton.
        sides(-0.045, 0.245, 0.176, 0.452, 0.19, 0.258, '#8C7750', 'poly', 'wt'); for (let j = 0; j < 9; j++) for (let i = 0; i < 2; i++) { if (i === 1 && j > 6) continue; const y = 0.196 + j * 0.0293, x = i ? 0.232 : 0.092; rlHalf(L, [x, y, 0.259 + some(0, 0.002)], [-1, 0, 0], [0, 0, 1], [[0, 0.0135], [0.026, 0.0132, RL_BRASS], [0.118, 0.0126, tint('#A32018', 1, 0.12), 'poly'], [0.124, 0.006, '#7A1812', 'poly']], 3); }
        // The lid's cords.
        const c = Math.cos(RL_SWING), s = Math.sin(RL_SWING), lid = [RL_BOX.x + 0.006 - 0.36 * c + 0.03 * s, RL_BOX.rim + 0.36 * s + 0.03 * c]; rlBoth(t => L.tube([0, 0.3, 0.65, 1].map(q => [-0.02 + (lid[0] + 0.02) * q, t * (Y - 0.004), 0.318 + (lid[1] - 0.318) * q - 0.05 * Math.sin(Math.PI * q)]), 0.0042, { side: [0, 1, 0], n: 5, ink: tint(RL_ROPE, 0.85), g: 'knit', ends: 0 }));
        return L.done(p => Math.min(1, 0.25 + 0.75 * Math.max(0, (p[2] - 0.2) / 0.075)) * (0.55 + 0.45 * Math.min(1, (X + 0.01 - Math.abs(p[0])) / 0.05, (Y + 0.01 - Math.abs(p[1])) / 0.05)));
    }

    // Two straps round it, for the parachute's four risers; below it the cord its flare hangs on while it falls.
    function rlStraps() {
        const L = rlClay(RL_BOX.k, 3), X = RL_BOX.x + 0.0145, x = RL_BOX.x + 0.021, Z = RL_BOX.top + 0.0025, ink = '#7E7350';
        rlBoth(t => { L.tube([[-X, 0.004], [-X, 0.31], [-x, 0.336], [-x, 0.425], [-x + 0.012, Z], [x - 0.012, Z], [x, 0.425], [x, 0.336], [X, 0.31], [X, 0.004]].map(([a, b]) => [a, t * 0.37, b]), [0.019, 0.0018], { side: [0, 1, 0], n: 4, ink, g: 'web', ends: 0 }); rlBoth(s => { L.sides(s * 0.235 - 0.024, s * 0.235 + 0.024, t * 0.37 - 0.024, t * 0.37 + 0.024, Z, Z + 0.006, RL_IRON, 'steel'); L.tube([[-0.016, 0], [-0.016, 0.03], [0.016, 0.03], [0.016, 0]].map(([a, b]) => [s * 0.235, t * 0.37 + a, Z + b]), 0.003, { side: [1, 0, 0], n: 4, ink: '#6E7072', g: 'steel', ends: 0 }); }); });
        L.tube([[0, 0, 0.03], [0, 0, -0.26]], 0.004, { side: [1, 0, 0], n: 3, ink: RL_ROPE, g: 'knit', ends: 0 }); return L.done(null);
    }
    // The parachute, told from the middle of the box's floor: a round one of twelve gores, taut between its seams, a hole at the top; its lines to a ring, from there four risers to the box.
    const RL_DOME = { gores: 12, r: 1.5, hem: 3.75, ring: 1.45, k: 4 }, RL_CLOTH = '#B4AD93';
    const rlGore = (i, u, f) => { const a = 0.13 + 1.68 * f, s = Math.sin(a), h = 4 * u * (1 - u), r = RL_DOME.r * Math.pow(s, 0.88) * (0.985 + 0.075 * h * s), t = (i + u) / RL_DOME.gores * 6.2832; return [r * Math.cos(t), r * Math.sin(t), RL_DOME.hem + 0.14 + 1.05 * Math.cos(a) + (0.05 + 0.11 * f * f) * h * f]; };
    function rlDome() {
        const L = rlClay(RL_DOME.k, 9), N = RL_DOME.gores, ring = [0, 0, RL_DOME.ring], top = [0, 0, 4.2];
        for (let i = 0; i < N; i++) {
            const ink = L.tint(i % 3 ? RL_CLOTH : '#7D7A55', 1, 0.05), rows = [0, 0.14, 0.32, 0.52, 0.73, 0.9, 1].map(f => [0, 0.33, 0.67, 1].map(u => rlGore(i, u, f)));
            L.skin(rows, { open: true, inn: top.map((v, j) => (j < 2 ? 0 : v - 1.2)), ink, g: 'knit' }); L.skin(rows.map(r => r.map(p => [p[0] * 0.993, p[1] * 0.993, p[2] - 0.006])), { open: true, inn: [9 * rows[3][1][0], 9 * rows[3][1][1], 14], ink: L.tint(ink, 0.92), g: 'knit' });
            const hem = rlGore(i, 0, 1); L.tube([hem, [hem[0] * 0.03, hem[1] * 0.03, ring[2] + 0.03]], 0.0055, { side: [0, 0, 1], n: 3, ink: '#8F8970', g: 'knit', ends: 0 });
        }
        L.rod([0, 0, ring[2] - 0.02], [0, 0, ring[2] + 0.05], 0.05, 0.05, RL_IRON, 'steel', 8); rlBoth(s => rlBoth(t => L.tube([[s * 0.03, t * 0.03, ring[2]], [s * 0.235, t * 0.37, RL_BOX.top + 0.03]], [0.013, 0.004], { side: [0, 1, 0], n: 4, ink: '#7E7350', g: 'web', ends: 0 })));
        return L.done((p, n) => (n[2] < 0 || p[0] * n[0] + p[1] * n[1] < 0 ? 0.72 : 1), true);
    }
    // The same when it has come down, lying away from the box towards +x: a mound of cloth in folds that run out from where its top is, its lines back to the ring.
    function rlHeap() {
        const L = rlClay(RL_DOME.k, 31), N = RL_DOME.gores, M = N * 3, top = [2.72, 0.06], dark = '#7D7A55', put = (t, q) => {
            const r = 1.18 * (1 - 0.30 * Math.cos(t)) * (1 + 0.07 * Math.sin(3 * t + 1) + 0.05 * Math.sin(5 * t + 2)) * Math.pow(q, 0.85), x = top[0] + r * Math.cos(t), y = top[1] + r * Math.sin(t), pleat = Math.pow(Math.abs(Math.sin(t * N / 2)), 0.75), slow = 0.5 + 0.5 * Math.sin(x * 2.9 + 1.4 * Math.sin(y * 2.1 + 0.6)) * Math.cos(y * 2.3 + 0.4 * x);
            return [x, y, q > 0.99 ? -0.02 : (0.05 + 0.13 * slow) * (1 - 0.72 * q * q) + pleat * (0.025 + 0.085 * q * (1.15 - q)) * (0.6 + 0.7 * slow) + 0.05 * Math.exp(-((q / 0.22) ** 2))];
        };
        L.skin([0.05, 0.14, 0.27, 0.42, 0.57, 0.72, 0.85, 0.95, 1].map(q => Array.from({ length: M }, (_, j) => put((j + 0.0) / M * 6.2832, q))), { inn: [2.4, 0, -3], g: (i, j) => [i === 1 ? '#5E5C44' : L.tint(Math.floor(j / 3) % 3 ? RL_CLOTH : dark, 1, 0.04), 'knit'] }); L.sides(top[0] - 0.05, top[0] + 0.05, top[1] - 0.05, top[1] + 0.05, 0, 0.10, '#23241A', 'knit', 't');
        // Its lines, gathered towards the ring that lies by the box.
        for (let i = 0; i < 7; i++) { const a = put((4 + i * 1.02 / 1) / N * 6.2832 * 1.0, 0.97), o = [0.64, 0.016 * (i - 3)]; L.tube([0, 0.22, 0.45, 0.72, 1].map(q => [a[0] + (o[0] - a[0]) * q, a[1] + (o[1] - a[1]) * q + 0.075 * Math.sin(q * 7 + i * 1.7) * (1 - q), q ? 0.010 : 0.03]), 0.0055, { side: [0, 0, 1], n: 3, ink: '#8F8970', g: 'knit', ends: 0 }); }
        L.tube(Array.from({ length: 9 }, (_, j) => [0.60 + 0.045 * Math.cos(j / 8 * 6.2832), 0.045 * Math.sin(j / 8 * 6.2832), 0.012]), 0.007, { side: [0, 0, 1], n: 4, ink: '#6E7072', g: 'steel', ends: 0 });
        return L.done((p, n) => { const t = Math.atan2(p[1] - top[1], p[0] - top[0]); return p[0] < 1.2 ? 1 : (0.45 + 0.55 * Math.pow(Math.abs(Math.sin(t * N / 2)), 0.6)) * (0.55 + 0.45 * Math.min(1, Math.max(0, p[2]) / 0.09)); }, true);
    }
    // How steeply the flare stands; where its hot end is.
    const RL_STICK = 0.56, RL_TIP = [0, Math.cos(RL_STICK) * 0.272 - 0.17, Math.sin(RL_STICK) * 0.272 + 0.016];
    // A hand flare on its wire stand, its hot end towards +y and up; told from where the stand is on the ground.
    function rlFlare() {
        const L = rlClay(1, 2), e = RL_STICK, at = h => [0, Math.cos(e) * h - 0.17, Math.sin(e) * h + 0.016];
        [[0, 0.028, 0.0150, '#1C1C1E'], [0.028, 0.075, 0.0138, '#A81F18'], [0.075, 0.125, 0.0141, '#D8D2C2'], [0.125, 0.225, 0.0138, '#A81F18'], [0.225, 0.240, 0.0143, '#D8D2C2'], [0.240, 0.262, 0.0146, '#8E8C84'], [0.262, 0.272, 0.0118, '#140C0A']].forEach(([a, b, r, ink], i) => L.rod(at(a), at(b), r, r, ink, i === 5 ? 'steel' : 'poly', 8));
        rlBoth(s => L.tube([at(0.19), [s * 0.050, at(0.19)[1] + 0.020, 0.002], [s * 0.056, at(0.19)[1] + 0.055, 0.002]], 0.0016, { side: [1, 0, 0], n: 3, ink: '#8A8C8E', g: 'steel', ends: 0 })); return L.done(null);
    }

    // ── Bags ──────────────────────────────────────────────────────────
    // How cloth buckles at an angle t and a height z, -1 to 1: long soft folds with sharp crests.
    const rlCrease = (t, z, i = 0) => { const f = v => 1 - 2 * Math.abs(Math.sin(v)) ** 0.7, a = f(t * 1.5 + z * 17 + i) * 0.55 + f(t * 3.5 - z * 29 + 1.3 * i) * 0.45; return a; };
    // A sewn bag's wall: rings from the floor up, [height, half across (x), half along (y), leans by], n corners round, how square (e: 2 round); folds: how far the cloth buckles; sag: how much lower its rim hangs between the corners.
    const rlWall = (L, rings, n, e, folds, look, sag = 0) => L.skin(rings.map(([z, a, b, lean = 0], i) => Array.from({ length: n }, (_, j) => { const t = (j + 0.5) / n * 6.2832, c = Math.cos(t), s = Math.sin(t), w = (Math.abs(c) ** e + Math.abs(s) ** e) ** (-1 / e), q = i / (rings.length - 1), f = folds * Math.sin(Math.PI * Math.min(1, 0.12 + q)) * rlCrease(t, z, 0); return [lean + (a + f) * c * w, (b + f) * s * w, z - sag * q * q * (1 - Math.abs(s * w) ** 3) * (1 + 0.4 * Math.sin(3 * t + 1))]; })), look);
    // A flat band: path of [x, y, z, which way its width lies (3)], half as wide as w; seen from both sides.
    const rlBand = (L, path, w, ink, g = 'web') => { const P = path.map(([x, y, z, a, b, c], i) => { const l = Math.hypot(a, b, c) || 1, d = [a, b, c].map(v => v / l * w); return [[x - d[0], y - d[1], z - d[2]], [x + d[0], y + d[1], z + d[2]]]; }), mid = i => rgAdd(P[i][0], P[i][1]).map(v => v / 2), n = P.map((q, i) => { const f = rgAdd(mid(Math.min(P.length - 1, i + 1)), mid(Math.max(0, i - 1)), -1), s = rgOne(rgTurn(f, rgAdd(q[1], q[0], -1))); return s; }), put = (k, h) => { for (let i = 1; i < P.length; i++) { const o = (j, e) => rgAdd(P[j][e], n[j], h * k), N = [i - 1, i].map(j => n[j].map(v => v * k)); L.quad(o(i - 1, 0), o(i - 1, 1), o(i, 1), o(i, 0), [N[0], N[0], N[1], N[1]], L.tint(ink, 1, 0.05), g); } }; put(1, 0.0012); put(-1, 0.0012); };
    // Points and the way the band lies there, bent softly from one to the next.
    const rlSoft = (pts, k = 3) => { const out = []; for (let i = 0; i + 1 < pts.length; i++) { const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]]; for (let j = 0; j < k; j++) { const t = j / k; out.push(b.map((v, m) => 0.5 * (2 * v + (c[m] - a[m]) * t + (2 * a[m] - 5 * v + 4 * c[m] - d[m]) * t * t + (3 * v - a[m] - 3 * c[m] + d[m]) * t * t * t))); } } out.push(pts[pts.length - 1]); return out; };
    // A magazine for a rifle, its broad side to the front (-x), leaning by a: x its middle, [y, z] its foot, so high; its topmost round.
    const rlClip = (L, x, y, z, high, a, ink = '#2A2C2F') => {
        const c = Math.cos(a), s = Math.sin(a), at = (u, v) => [y + u * c + v * s, z - u * s + v * c], w = 0.031, d = 0.0125; L.plate([at(-w, 0), at(w, 0), at(w, high), at(-w, high)], x - d, x + d, L.tint(ink, 1, 0.12), 'guard', 0.003);
        [-0.012, 0.012].forEach(u => { const q = [at(u - 0.0022, high * 0.4), at(u + 0.0022, high * 0.4), at(u + 0.0022, high * 0.93), at(u - 0.0022, high * 0.93)]; rlBoth(t => L.face(...q.map(p => [x + t * (d + 0.0006), ...p]), [t, 0, 0], '#101113', 'guard')); });
        rlHalf(L, [x, ...at(w - 0.005, high + 0.003)], [0, -c, s], [0, s, c], [[0, 0.0068], [0.044, 0.0066, RL_BRASS], [0.050, 0.0042, RL_BRASS], [0.0545, 0.0036, RL_COPPER], [0.063, 0.0006, RL_COPPER]], 3);
    };
    // Rounds in loops along a band: at(u) a point of the cloth and the way it looks there, u from -1 to 1.
    const rlLoops = (L, n, at, z, ink) => {
        for (let i = 0; i < n; i++) { const [p, d] = at((i + 0.5) / n * 2 - 1); rlHalf(L, [p[0] + d[0] * 0.003, p[1] + d[1] * 0.003, z - 0.030 + L.some(-0.002, 0.002)], [0, 0, 1], d, [[0, 0.0088], [0.052, 0.0084, RL_BRASS], [0.059, 0.0056, RL_BRASS], [0.066, 0.0050, RL_COPPER], [0.079, 0.0006, RL_COPPER]], 4); }
        const m = n * 4, row = (h, o) => Array.from({ length: m + 1 }, (_, j) => { const [p, d] = at(j / m * 2 - 1), k = o + 0.0095 * Math.abs(Math.sin(j / m * n * Math.PI)); return [p[0] + d[0] * k, p[1] + d[1] * k, h]; }); L.skin([row(z - 0.012, 0.0015), row(z - 0.010, 0.0032), row(z + 0.010, 0.0032), row(z + 0.012, 0.0015)], { open: true, inn: [0, 0, z], ink, g: 'web' });
    };
    // How cloth takes the light: less near the ground, less in its folds.
    const rlShady = (p, from = 0.5, high = 0.09) => (from + (1 - from) * Math.min(1, p[2] / high)) * (0.86 + 0.14 * rlCrease(Math.atan2(p[1], p[0]), p[2]));
    // The satchel a zombie drops, stood where it fell, its flap thrown back: magazines in it, rounds in loops across its front, its strap trailing. o: its cloth, its webbing; police: whose it was, on its front.
    function rlSatchel(o) {
        const L = rlClay(2, 17), { tint } = L, H = 0.215, cloth = o.cloth, web = o.web, N = 26, E = 3.2, sag = 0.022;
        // The wall, a stouter foot, its hem, its dark inside.
        rlWall(L, [[0, 0.052, 0.148], [0.007, 0.068, 0.166], [0.032, 0.078, 0.175], [0.072, 0.085, 0.181, -0.002], [0.112, 0.086, 0.180, -0.004], [0.15, 0.081, 0.174, -0.006], [0.185, 0.074, 0.168, -0.008], [H, 0.071, 0.166, -0.009]], N, E, 0.0052, { g: i => [tint(cloth, i < 3 ? 0.70 : 1, 0.03), 'knit'] }, sag);
        L.skin([[-0.014, 0.0735], [0.002, 0.0745], [0.004, 0.069], [-0.13, 0.066]].map(([z, a], k) => Array.from({ length: N }, (_, j) => { const t = (j + 0.5) / N * 6.2832, c = Math.cos(t), s = Math.sin(t), w = (Math.abs(c) ** E + Math.abs(s) ** E) ** (-1 / E); return [-0.009 + a * c * w, (a + 0.0955) * s * w, H + z - sag * (1 - Math.abs(s * w) ** 3) * (1 + 0.4 * Math.sin(3 * t + 1))]; })), { g: i => (i < 3 ? [web, 'web'] : ['#0D0D0A', 'knit']) });
        L.sides(-0.06, 0.045, -0.145, 0.145, 0.1, H - 0.10, '#0A0A08', 'knit', 't');
        // Magazines, no two straight.
        [[-0.040, -0.104, -0.10, 0.300], [-0.036, -0.018, 0.05, 0.312], [-0.041, 0.078, 0.16, 0.294], [0.008, -0.062, 0.07, 0.330], [0.006, 0.034, -0.06, 0.322], [0.012, 0.118, 0.10, 0.306]].forEach(([x, y, a, top]) => rlClip(L, x, y - a * 0.2, 0.12, top - 0.12, a));
        // The front: rounds in their loops, and on the officer's whose bag it was.
        const at = u => { const y = u * 0.128; return [[-0.0885 * Math.pow(1 - Math.pow(Math.abs(y) / 0.182, E), 1 / E) - 0.0035, y], pcNorm([-1, 0.5 * u ** 3, 0])]; };
        rlLoops(L, 9, at, o.police ? 0.066 : 0.106, web);
        if (o.police) { const q = (u, v) => [-0.0925 + 0.07 * Math.max(0, v - 0.13), -u, v], n = [-1, 0, 0.05]; L.face(q(-0.112, 0.116), q(0.112, 0.116), q(0.112, 0.172), q(-0.112, 0.172), n, '#15171B', 'web'); rlSmall(L, 'POLICE', (u, v) => { const p = q(u, v); return [p[0] - 0.0015, p[1], p[2]]; }, n, 0.038, 0.125, '#D9DBDE', 0.24); }
        // The flap, thrown back over it and down behind; its two straps and their buckles.
        const flap = [[0.060, H - 0.012], [0.072, H + 0.012], [0.095, H + 0.014], [0.114, H - 0.012], [0.121, H - 0.058], [0.125, H - 0.107], [0.130, H - 0.152], [0.137, H - 0.184]].map(([x, z], i) => Array.from({ length: 9 }, (_, j) => { const u = j / 4 - 1, q = i / 7; return [x + (0.007 * Math.sin(u * 5 + i * 0.8) + 0.004 * Math.sin(u * 11 - i)) * q, u * (0.161 + 0.010 * q), z - 0.020 * u * u * q - 0.012 * (1 - q) * (1 - u * u)]; }));
        L.skin(flap, { open: true, inn: [0.02, 0, 0.02], ink: tint(cloth, 1.12), g: 'knit' }); L.skin(flap.map(r => r.map(p => [p[0] - 0.004, p[1], p[2] - 0.004])), { open: true, inn: [0.4, 0, 0.3], ink: tint(cloth, 0.8), g: 'knit' });
        rlBoth(s => { rlBand(L, flap.slice(1).map(r => [r[4][0] + 0.005, s * 0.088, r[s < 0 ? 2 : 6][2] + 0.003, 0, 1, 0]).concat([[0.152, s * 0.090, 0.010, 0, 1, 0], [0.195, s * 0.096, 0.004, 0.2 * s, 1, 0]]), 0.014, web); L.box(0.1395, 0.1465, s * 0.0885 - 0.018, s * 0.0885 + 0.018, 0.028, 0.050, '#77705A', 'steel', 0.0015); });
        // The strap: from one side, up, over and along the ground to the other, turning over once.
        rlBand(L, rlSoft([[-0.005, -0.170, H - 0.045, 1, 0, 0], [0, -0.183, H + 0.004, 1, 0, 0.1], [-0.018, -0.215, H - 0.025, 0.9, -0.2, 0.4], [-0.045, -0.236, 0.105, 0.8, -0.5, 0.2], [-0.085, -0.262, 0.022, 0.6, -0.8, 0.3], [-0.15, -0.265, 0.004, 0.55, 0.85, 0], [-0.222, -0.185, 0.004, 0.9, 0.4, 0], [-0.205, -0.07, 0.006, 1, -0.2, 0.05], [-0.238, 0.05, 0.020, 0.5, 0.2, 0.8], [-0.225, 0.165, 0.005, 0.95, 0.35, 0], [-0.150, 0.252, 0.004, 0.5, 0.85, 0], [-0.07, 0.262, 0.022, 0.6, 0.8, 0.2], [-0.025, 0.228, 0.112, 0.9, 0.3, 0], [0, 0.186, H - 0.004, 1, 0, 0], [-0.005, 0.170, H - 0.045, 1, 0, 0]], 2), 0.0175, web);
        return L.done(p => rlShady(p));
    }
    // The brute's: a duffel on its side along y, stuffed till it will not shut: magazines, a belt of large rounds that hangs out of it and across the ground.
    function rlDuffel() {
        const L = rlClay(3, 41), { tint, some } = L, cloth = '#4C5136', web = '#7E7350', R = 0.165, half = 0.36, N = 22, gape = 0.62;
        // Its skin: open along the top between the ends (gape: half that gap, as an angle), flat where it lies.
        const ring = (y, k, i) => Array.from({ length: N + 1 }, (_, j) => { const q = j / N * 2 - 1, open = gape * Math.pow(Math.max(0, 1 - (y / 0.27) ** 2), 0.5), t = q * (Math.PI - open), f = 0.008 * k * rlCrease(t * 1.4, y * 1.3, 2), x = Math.sin(t) * (R * k * 1.12 + f), z = -Math.cos(t) * (R * k + f); return [x, y, Math.max(0.002, z + R * 0.86 * (0.35 + 0.65 * k) - 0.02 * (1 - (y / half) ** 2) * (Math.cos(t) < -0.3 ? 1 : 0))]; });
        const rows = [[-half - 0.004, 0.30], [-half - 0.002, 0.72], [-half + 0.012, 0.93], [-0.30, 1], [-0.24, 1.02], [-0.16, 1.03], [-0.08, 1.0], [0, 1.02], [0.08, 1.03], [0.16, 1.0], [0.24, 1.03], [0.30, 1], [half - 0.012, 0.93], [half + 0.002, 0.72], [half + 0.004, 0.30]].map(([y, k], i) => ring(y, k, i));
        L.skin(rows, { open: true, inn: [0, 0, 0.12], g: i => [tint(cloth, i < 4 || i > 11 ? 0.72 : 1, 0.04), 'knit'] }); rlBoth(s => L.face(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * 0.048, s * (half + 0.0035), 0.10 + b * 0.045]), [0, s, 0], tint(cloth, 0.7), 'knit'));
        L.sides(-0.12, 0.12, -0.27, 0.27, 0.1, 0.17, '#0B0B09', 'knit', 't'); rlBoth(s => L.skin([rows.slice(2, 13).map(r => r[s < 0 ? 0 : N]).map(p => [p[0] - s * 0.003, p[1], p[2] - 0.002]), rows.slice(2, 13).map(r => [s * 0.15, r[0][1], 0.15])], { open: true, inn: [s * 3, 0, 0.3], ink: '#14150F', g: 'knit' }));
        // The two lips of the opening, with their zip.
        rlBoth(s => rlBand(L, rows.slice(3, 12).map(r => { const p = r[s < 0 ? 0 : N]; return [p[0] - s * 0.004, p[1], p[2] + 0.002, s * 0.8, 0, 0.6]; }), 0.012, '#26261F'));
        // What is in it.
        [[-0.045, -0.175, -0.32, 0.15], [0.03, -0.15, 0.30, 0.165], [-0.02, -0.10, 0.12, 0.17], [0.05, 0.14, -0.35, 0.16], [-0.05, 0.175, 0.32, 0.155]].forEach(([x, y, a, h]) => rlClip(L, x, y, 0.135, h, a));
        // The belt: out over the front, down and away.
        const way = rlSoft([[0.03, 0.015, 0.215], [-0.02, 0.01, 0.262], [-0.085, 0.005, 0.274], [-0.150, 0, 0.222], [-0.200, -0.005, 0.135], [-0.222, -0.012, 0.05], [-0.262, -0.03, 0.016], [-0.33, -0.07, 0.013], [-0.39, -0.14, 0.013], [-0.41, -0.22, 0.013]].map(p => p), 6), seg = []; let left = 0; for (let i = 1; i < way.length; i++) { const l = Math.hypot(...rgAdd(way[i], way[i - 1], -1)); while (left < l) { seg.push([way[i - 1].map((v, m) => v + (way[i][m] - v) * left / l), pcNorm(rgAdd(way[i], way[i - 1], -1))]); left += 0.0215; } left -= l; }
        seg.forEach(([p, d], i) => { const up = pcNorm(rgTurn([0, 1, 0.12 * d[0]], d)).map(v => v), u = up[2] < 0 && Math.abs(d[2]) < 0.9 ? up.map(v => -v) : up, side = pcNorm(rgTurn(u, d)), w = side[1] < 0 ? side : side.map(v => -v), a = p.map((v, m) => v - w[m] * 0.066 + u[m] * 0.002); rlHalf(L, a, w, u, RL_ROUND, 3); if (i % 2) { const c = p.map((v, m) => v - w[m] * 0.022 + u[m] * 0.0122); L.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([e, f]) => c.map((v, m) => v + w[m] * 0.011 * e + d[m] * 0.013 * f)), [u, u, u, u], '#2B2C2F', 'steel'); } });
        // Its handles, one fallen each way; the strap round it.
        rlBoth(s => { const x = R * 1.12; rlBand(L, rlSoft([[s * x * 0.72, -0.135, 0.255, 0, 1, 0], [s * x * 0.98, -0.125, 0.235, 0, 1, 0.2], [s * (x + 0.055), -0.075, 0.150, 0, 0.8, 0.6], [s * (x + 0.075), 0.01, 0.115, 0, 0.1, 1], [s * (x + 0.055), 0.085, 0.155, 0, -0.8, 0.6], [s * x * 0.98, 0.128, 0.235, 0, -1, 0.2], [s * x * 0.72, 0.135, 0.255, 0, -1, 0]], 2), 0.017, web); });
        rlBoth(t => rlBand(L, Array.from({ length: 13 }, (_, j) => { const a = -2.35 + 4.7 * j / 12, k = R * 1.12 + 0.012; return [Math.sin(a) * k, t * 0.135, Math.max(0.002, R * 0.86 - Math.cos(a) * (R + 0.012)), 0, 1, 0]; }), 0.019, web));
        return L.done(p => rlShady(p, 0.42, 0.11));
    }
    // A fallen player's pack, sat on the ground against nothing, its lid open: magazines, a roll tied on top.
    function rlRuck() {
        const L = rlClay(2, 29), { tint } = L, web = '#3E4130', H = 0.34, N = 24, E = 3.0, sag = 0.014;
        rlWall(L, [[0, 0.062, 0.118], [0.008, 0.082, 0.140], [0.05, 0.094, 0.152], [0.12, 0.098, 0.156, 0.004], [0.19, 0.093, 0.152, 0.010], [0.26, 0.084, 0.146, 0.018], [0.31, 0.078, 0.141, 0.024], [H, 0.075, 0.138, 0.027]], N, E, 0.0050, { g: i => (i < 2 ? ['#2E3124', 'knit'] : ['#4B5038', 'camo']) }, sag);
        L.skin([[-0.012, 0.0785], [0.003, 0.0795], [0.005, 0.073], [-0.15, 0.069]].map(([z, a]) => Array.from({ length: N }, (_, j) => { const t = (j + 0.5) / N * 6.2832, c = Math.cos(t), s = Math.sin(t), w = (Math.abs(c) ** E + Math.abs(s) ** E) ** (-1 / E); return [0.028 + a * c * w, (a + 0.063) * s * w, H + z - sag * (1 - Math.abs(s * w) ** 3) * (1 + 0.4 * Math.sin(3 * t + 1))]; })), { g: i => (i < 3 ? [web, 'web'] : ['#0C0D09', 'knit']) });
        L.sides(-0.02, 0.075, -0.115, 0.115, 0.1, H - 0.11, '#0A0A08', 'knit', 't');
        [[0.002, -0.070, -0.12, 0.405], [0.0, 0.012, 0.04, 0.418], [0.004, 0.082, 0.14, 0.398], [0.046, -0.035, 0.05, 0.430], [0.048, 0.050, -0.07, 0.425]].forEach(([x, y, a, top]) => rlClip(L, x, y - a * 0.2, 0.22, top - 0.22, a));
        // Pockets: one across the front, one at each side; their lids.
        const pocket = (x0, x1, y0, y1, z0, z1, side) => { L.pad(side, x0, x1, y0, y1, z0, z1, 0.012, tint('#4B5038', 1), { g: 'camo', deep: true, edge: 1 }); };
        pocket(-0.142, -0.05, -0.098, 0.098, 0.045, 0.195, 'w'); L.pad('w', -0.149, -0.06, -0.103, 0.103, 0.150, 0.205, 0.008, web, { g: 'knit', deep: true }); L.box(-0.156, -0.147, -0.014, 0.014, 0.132, 0.160, '#1B1C18', 'guard', 0.003);
        rlBoth(s => { L.pad(s < 0 ? 's' : 'n', -0.045, 0.06, ...(s < 0 ? [-0.190, -0.1] : [0.1, 0.190]), 0.04, 0.20, 0.014, '#4B5038', { g: 'camo', deep: true, edge: 1 }); L.pad(s < 0 ? 's' : 'n', -0.050, 0.065, ...(s < 0 ? [-0.196, -0.1] : [0.1, 0.196]), 0.165, 0.21, 0.008, web, { g: 'knit', deep: true }); });
        // Its lid, thrown back; what holds it on a back: two padded straps, one lying out to the side.
        const lid = [[0.095, H - 0.004], [0.112, H + 0.012], [0.136, H - 0.004], [0.150, H - 0.045], [0.156, H - 0.10], [0.160, H - 0.15]].map(([x, z], i) => Array.from({ length: 7 }, (_, j) => { const u = j / 3 - 1, q = i / 5; return [x + 0.006 * Math.sin(u * 5 + i) * q, u * (0.132 + 0.008 * q), z - 0.016 * u * u * q]; })); L.skin(lid, { open: true, inn: [0.02, 0, 0.1], ink: '#4B5038', g: 'camo' }); L.skin(lid.map(r => r.map(p => [p[0] - 0.005, p[1], p[2] - 0.004])), { open: true, inn: [0.5, 0, 0.4], ink: '#2E3124', g: 'knit' });
        rlBoth(s => rlBand(L, rlSoft([[0.108, s * 0.055, 0.275, 0, 1, 0], [0.155, s * 0.070, 0.235, 0, 1, 0], [0.190, s * 0.098, 0.13, 0.1, 1, 0], [0.205, s * 0.130, 0.035, 0.3, 1, 0.1], [0.190, s * 0.165, 0.006, 0.7, 0.7, 0], [0.120, s * 0.178, 0.022, 1, 0.3, 0.2]], 2), 0.024, web));
        rlBand(L, rlSoft([[-0.02, -0.196, 0.10, 0.2, 0, 1], [-0.05, -0.235, 0.03, 0.9, 0.2, 0.3], [-0.12, -0.265, 0.004, 0.8, -0.6, 0], [-0.21, -0.235, 0.004, 0.6, -0.8, 0], [-0.26, -0.15, 0.005, 1, 0, 0]], 2), 0.013, web);
        // The roll, tied across under its lid.
        L.tube([-0.172, -0.165, -0.08, 0.02, 0.10, 0.165, 0.172].map(y => [-0.106, y, 0.262 + 0.004 * Math.sin(y * 31)]), (q, i) => (i === 0 || i === 6 ? 0.030 : 0.046 + 0.002 * Math.sin(i * 2.6)), { side: [0, 0, 1], n: 10, ink: '#5B5D3E', g: 'knit', ends: 0 }); rlBoth(s => { L.rod([-0.106, s * 0.171, 0.262], [-0.106, s * 0.1735, 0.262], 0.030, 0.030, '#33351F', 'knit', 10); L.tube(Array.from({ length: 9 }, (_, j) => { const a = -1.9 + 3.8 * j / 8; return [-0.106 - Math.cos(a) * 0.0495, s * 0.075, 0.262 + Math.sin(a) * 0.0495]; }), [0.0095, 0.0014], { side: [0, 1, 0], n: 4, ink: web, g: 'web', ends: 0 }); });
        return L.done(p => rlShady(p));
    }

    // For the sun: the corners of each mesh's larger triangles, kept as it is made (rlShade).
    // A healing pack: a green pouch with a white cross on its lid and its front, a grey zip, a handle.
    function rlMedic() {
        const L = rgClay(), green = '#1D7A4E', white = '#F1EEE4', web = '#33363A'; L.bar(L.round(-0.098, 0.098, 0.002, 0.108, 0.022, 4), -0.066, 0.066, green, 'web', 0.012); [-1, 1].forEach(s => L.bar(L.round(-0.060, 0.060, 0.016, 0.070, 0.014, 3), s * 0.066, s * 0.082, '#176140', 'web', 0.006));
        L.bar([[-0.0995, 0.080], [0.0995, 0.080], [0.0995, 0.086], [-0.0995, 0.086]], -0.068, 0.068, '#8E9094', 'steel', 0.001); L.tube([[-0.034, 0, 0.106], [-0.030, 0, 0.126], [0, 0, 0.133], [0.030, 0, 0.126], [0.034, 0, 0.106]], () => [0.010, 0.004], { side: [0, 1, 0], n: 8, ink: web, g: 'web' });
        const cross = (o, u, v, n) => [[0.034, 0.011], [0.011, 0.034]].forEach(([a, b]) => { const p = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([i, j]) => [0, 1, 2].map(k => o[k] + u[k] * i + v[k] * j + n[k] * 0.0012)); L.face(p[0], p[1], p[2], p[3], n, white, 'poly'); }); cross([0, 0, 0.1085], [1, 0, 0], [0, 1, 0], [0, 0, 1]); [-1, 1].forEach(s => cross([0, s * 0.0822, 0.043], [s, 0, 0], [0, 0, 0.72], [0, s, 0]));
        L.shade(0, [0]); return Object.assign(L.done(), { k: 2 });
    }
    const RL_CAST = {}, rlKeep = (name, m) => { const a = m.all, w = m.wide, k = m.k, out = []; for (let i = 0; i < m.at.length; i += 3) { const [p, q, r] = [0, 1, 2].map(j => m.at[i + j] * w), n = rgTurn([a[q] - a[p], a[q + 1] - a[p + 1], a[q + 2] - a[p + 2]], [a[r] - a[p], a[r + 1] - a[p + 1], a[r + 2] - a[p + 2]]); if (Math.hypot(...n) * k * k > 0.0005) out.push(a[p], a[p + 1], a[p + 2], a[q], a[q + 1], a[q + 2], a[r], a[r + 1], a[r + 2]); } RL_CAST[name] = new Float32Array(out); return m; };
    const RL_MADE = { 'rl-box': () => rlBox(true), 'rl-lid': () => rlLid(true), 'rl-box-far': () => rlBox(false), 'rl-lid-far': () => rlLid(false), 'rl-load': rlLoad, 'rl-strap': rlStraps, 'rl-dome': rlDome, 'rl-heap': rlHeap, 'rl-flare': rlFlare, 'rl-bag': () => rlSatchel({ cloth: '#5A5A38', web: '#7E7350' }), 'rl-kit': () => rlSatchel({ cloth: '#2A2E35', web: '#3B4048', police: true }), 'rl-sack': rlDuffel, 'rl-med': rlMedic, 'rl-pack': rlRuck }, RL_GOODS = Object.keys(RL_MADE); RL_GOODS.forEach(k => { const f = RL_MADE[k]; RL_MADE[k] = () => rlKeep(k, f()); });

    // ── To the eye ────────────────────────────────────────────────────
    // What each kind looks like: its mesh, how large it is drawn; how high it stands (for its shadow, and to sink out of sight).
    const RL_LOOKS = { med: ['rl-med', 2, 0.3], bag: ['rl-bag', 2, 0.32], kit: ['rl-kit', 2.55, 0.42], sack: ['rl-sack', 3, 0.33], fallen: ['rl-pack', 2.1, 0.45] };
    // The wind, as the fires' smoke has it. How a flare burns at a moment, about 1: never twice the same, all but still if less motion is wanted.
    const RL_WIND = [0.963, 0.268], rlBurn = (t, i, calm) => (calm ? 0.95 + 0.05 * Math.sin(t * 1.7 + i) : 0.88 + 0.09 * Math.sin(t * 31 + i) * Math.sin(t * 17.3 + 2 * i) + 0.08 * Math.sin(t * 53 + 3 * i) * Math.sin(t * 4.1));
    const rlRamp = (v, a, b) => { const q = Math.max(0, Math.min(1, (v - a) / (b - a))); return q * q * (3 - 2 * q); };
    // Which way the eye looks: to the right, up, ahead.
    const rlSight = cam => { const a = Math.sin(cam.yaw), b = Math.cos(cam.yaw), p = Math.cos(cam.pitch), q = Math.sin(cam.pitch), k = Math.cos(cam.roll || 0), l = Math.sin(cam.roll || 0), r = [b, -a, 0], u = [-a * q, -b * q, p]; return { r: r.map((v, i) => v * k + u[i] * l), u: u.map((v, i) => v * k - r[i] * l), f: [a * p, b * p, q] }; };

    // How one lies, worked out once: n a number of its own, m its turn, way: where its parachute falls (as much down the wind as there is room), flare: where that burns, as far from the cloth as it goes, turned outwards.
    function rlSite(S, l) {
        const M = S.run.match; if (!S.cargo || S.cargo.of !== M) S.cargo = { of: M, all: new Map() }; const all = S.cargo.all, had = all.get(l.id); if (had && had.x === l.x && had.y === l.y) return had; if (all.size > 80) all.clear();
        const n = typeof l.id === 'number' ? l.id % 9973 : [...String(l.id)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7), top = S.run.w.top || (() => 0), blocked = (a, list) => { const c = Math.cos(a), s = Math.sin(a); return list.filter(([u, v]) => top(l.x + u * c - v * s, l.y + u * s + v * c) > 0.12).length; };
        const best = (from, cost) => { let b = [1e9, from]; for (let i = 0; i < 16; i++) { const a = from + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * 0.3927, c = cost(a, i); if (c < b[0]) b = [c, a]; } return b[1]; };
        const wind = Math.atan2(RL_WIND[1], RL_WIND[0]), way = best(wind, (a, i) => blocked(a, [[1.5, 0], [2.4, 0], [3.4, 0], [2.4, 1.1], [2.4, -1.1], [1.8, 0.7], [1.8, -0.7]]) * 2 + 0.25 * i), off = way + 2.2 + 1.6 * rlHash(n, 3), at = best(off, (a, i) => blocked(a, [[0.7, 0], [0.95, 0], [1.25, 0]]) * 3 + 0.3 * i), c = Math.cos(at), s = Math.sin(at), yaw = 6.2832 * rlHash(n, 1);
        const q = { x: l.x, y: l.y, n, yaw, m: rbTurn(0, 0, yaw), way, flare: { p: [l.x + 0.86 * c, l.y + 0.86 * s, 0], m: rbTurn(0, 0, Math.atan2(c, s) + 0.5), }, open: undefined, lit: undefined }; all.set(l.id, q); return q;
    }
    // A point of a thing where that stands.
    const rlPlace = (p, m, v) => rglMul(m, v).map((q, i) => q + p[i]);

    // How much light there is in the air at a point: the sky's, the lamps'.
    function rlAirlight(G, p) { const B = G.hall, s = B.sun || []; if (B.day) return 1; const sky = s[5] ? (s[5][0] + s[5][1] + s[5][2]) / 3 : 0.06; return Math.min(1, 0.20 + 1.2 * sky + (B.lamps || []).reduce((q, l) => { const d = (l[0] - p[0]) ** 2 + (l[1] - p[1]) ** 2 + (l[2] - p[2]) ** 2; return q + (d < 160 ? 0.5 / (1 + d * 0.16) : 0); }, 0)); }
    // One sheet of red smoke: at, R how wide, al how thick, a how long it has been in the air, own: how much of the flare's light it holds; seed: its shape. Two pieces: a soft one, and on the light's side one with an outline, which turns over slowly.
    // It is a signal: by night it takes more light the further off you are, and the haze swallows half as much of it.
    function rlSheet(E, at, R, al, a, own, seed, tall = 1) {
        const d = Math.hypot(at[0] - E.eye[0], at[1] - E.eye[1], at[2] - E.eye[2]), k = al * rlRamp(d - 0.35 * R, 0.6, 2.6); if (k < 0.008) return; const L = rlAirlight(E.G, at) * (0.8 + 0.4 * rlHash(seed, 5)) * (E.day ? 1 : 1 + 1.1 * rlRamp(d, 10, 26)), far = 1 - Math.exp(-0.5 * d * E.thick), col = [0.82 * L + 0.95 * own, 0.062 * L + 0.10 * own, 0.060 * L + 0.075 * own], ink = f => col.map((v, i) => v * f * (1 - far) + E.air[i + 1] * far);
        const ex = E.eye[0] - at[0], ey = E.eye[1] - at[1], l = Math.hypot(ex, ey) || 1, N = tall > 1.1 ? [ex / l * tall, ey / l * tall, 0] : [0, 0, 0], edge = k * (E.day ? 0.25 : 0.34) * rlRamp(R, 0.30, 0.62) * (1 - 0.6 * rlRamp(R, 0.9, 1.6)); E.out.push([...at, R * 1.15, ...ink(0.70), k * 0.86, ...N, 0]);
        // Never one of thickness 0: that would be all light.
        if (edge > 0.01) E.out.push([...at.map((v, i) => v + E.sun[i] * 0.27 * R), R * 0.88, ...ink(1.12), edge, 0, 0, 0, 6 + (rlHash(seed, 9) * 0.9 + a * E.stir) % 0.99]);
    }
    // The column over a flare that lies there: s how long it has burnt, over: how long ago it went out. Each sheet is let go at its own moment and is somewhere by its age alone.
    function rlSmoke(E, p, s, over, many, n) {
        const T = 7.4, dt = T / many, last = Math.floor(s / dt); for (let i = Math.max(0, last - many + 1); i <= last; i++) {
            const a = s - i * dt; if (a < 0.02 || a < over) continue; const h = j => rlHash(i + n, j), q = a / T, z = 8.4 * Math.pow(q, 1.25), sway = 0.04 + 0.075 * z, lean = 0.030 * z * z + 0.02 * z;
            rlSheet(E, [p[0] + RL_WIND[0] * lean + sway * (0.8 * Math.sin(i * 2.4) + 0.4 * Math.sin(a * 1.3 + h(1) * 6.3)), p[1] + RL_WIND[1] * lean + sway * (0.8 * Math.cos(i * 2.4) + 0.4 * Math.cos(a * 1.1 + h(2) * 6.3)), p[2] + z], (0.18 + 0.175 * z) * (0.85 + 0.35 * h(3)), rlRamp(a, 0, 0.3) * Math.pow(1 - q, 0.7) * (0.85 + 0.3 * h(4)), a, Math.exp(-z / 1.5) * (over ? 0 : E.day ? 0.4 : 0.9), i + n, 1 + 1.6 * Math.exp(-z / 0.8));
        }
    }
    // The trail of one that falls: where it burnt a moment ago, carried off by the wind since. back(a): where that was.
    function rlTrail(E, t, back, n) { const T = 3.4, dt = 0.30; for (let i = Math.floor(t / dt), k = 0; k < 11; k++, i--) { const a = t - i * dt; if (a < 0.03 || i < 0) continue; const p = back(a); if (!p) continue; const b = 0.10 * a; rlSheet(E, [p[0] + RL_WIND[0] * 0.55 * a + b * Math.sin(i * 2.4), p[1] + RL_WIND[1] * 0.55 * a + b * Math.cos(i * 2.4), p[2] + 0.35 * a], 0.21 + 0.17 * a, 0.85 * Math.pow(Math.max(0, 1 - a / T), 0.9) * rlRamp(a, 0, 0.15), a, 0.7 * Math.exp(-a * 1.6), i + n, 1.15 + 2.6 * Math.exp(-a * 0.8)); } }
    // The flame: p its hot end, d which way it spits; its light on the ground (low) and round it; its sparks.
    function rlGlare(E, low, p, d, t, n, calm) {
        const f = rlBurn(t, n, calm), D = Math.hypot(p[0] - E.eye[0], p[1] - E.eye[1], p[2] - E.eye[2]), big = (s, k) => Math.max(s, D * k), dim = E.day ? 0.5 : 1, put = (h, s, r, g, b, k = 0) => E.out.push([p[0] + d[0] * h, p[1] + d[1] * h, p[2] + d[2] * h, s, r * f, g * f, b * f, 0, 0, 0, 0, k]);
        if (p[2] < 3) { const k = f * (1 - p[2] / 3) * dim; [[3.1, 0.150], [1.15, 0.36], [0.40, 0.75]].forEach(([R, a], i) => low.push([p[0], p[1], 0.018 + 0.002 * i, R, a * k, a * a * 0.22 * k, a * a * 0.15 * k, 0, 0, 0, 1, 0])); }
        // Round it the air is red: wider than high near the ground, so that no line shows where the two meet.
        const R = big(1.25, 0.032), e = [E.eye[0] - p[0], E.eye[1] - p[1]], l = Math.hypot(...e) || 1, k = p[2] < R ? Math.max(0.34, Math.min(1, p[2] / R + 0.42)) : 1; E.out.push([p[0], p[1], Math.max(p[2], R * k * 0.92), R, 0.17 * f, 0.010 * f, 0.007 * f, 0, ...(k < 1 ? [e[0] / l * k, e[1] / l * k, 0] : [0, 0, 0]), 0]);
        put(0.075, big(0.21, 0.013), 0.72, 0.085, 0.060); put(0.055, big(0.115, 0.0085), 1.0, 0.34, 0.24); put(0.03, big(0.21, 0.016) * (0.75 + 0.35 * f), 0.62, 0.26, 0.20, 1 + (calm ? 0.1 : (Math.floor(t * 23) * 0.37 + n * 0.1) % 0.99)); put(0.055, big(0.050, 0.0045), 1.1, 0.92, 0.82); put(0.018, big(0.038, 0.0045), 1.2, 1.1, 1.0);
        if (!calm && D < 14) for (let j = 0; j < 6; j++) {
            const T = 0.34 + 0.07 * j, u = t / T + 0.17 * j, i = Math.floor(u), a = (u - i) * T, h = k => rlHash(i * 1.7 + k, j + n), v = [0, 1, 2].map(k => 2.5 * (d[k] * (0.4 + 0.8 * h(1)) + (h(2 + k) - 0.5) * 1.0)); v[2] += 0.5; const q = p.map((w, k) => w + v[k] * a - (k === 2 ? 4.9 * a * a : 0)); if (q[2] < 0.01) continue;
            v[2] -= 9.8 * a; const x = rgDot3(v, E.r), y = rgDot3(v, E.u), g = 1 - a / T; E.out.push([...q, 0.020 + 0.010 * Math.hypot(x, y), g * 1.3, g * 0.55, g * 0.26, 0, 0, 0, 0, 4 + (((Math.atan2(-x, y) / 6.2832) % 1 + 1) % 1) * 0.99]);
        }
    }
    // The parachute from the moment its box has landed, q 0–1: it goes over the way it falls, its lines slack, its round folding flat. Its place and its turn (rl-dome's own ring stays by the box).
    function rlTopple(q, x, y, yaw, way) {
        const e = q * q * (3 - 2 * q), a = 1.52 * q * q * (1.6 - 0.6 * q), long = 1 - 0.36 * e, flat = 1 - 0.88 * e, c = Math.cos(way), s = Math.sin(way), up = [c * Math.sin(a), s * Math.sin(a), Math.cos(a)], over = [c * Math.cos(a), s * Math.cos(a), -Math.sin(a)], beside = [-s, c, 0], r = -yaw - way, k = Math.cos(r), l = Math.sin(r);    // r: from the way it falls to how it hung
        const m = [0, 1, 2].flatMap(i => { const u = over[i] * flat, v = beside[i] * (1 + 0.06 * e); return [u * k + v * l, v * k - u * l, up[i] * long]; }), ring = [0, 0, RL_DOME.ring], at = [x + c * 0.62 * e, y + s * 0.62 * e, RL_DOME.ring * (1 - e) + 0.05 * e]; return { p: rlPlace(at, m.map(v => -v), ring), m };
    }
    // By day what lies there throws a shadow as the place does: put into the sun's picture of it, anew whenever something has come or gone (sorted, for they come by how far off they are). list: [mesh, place, turn, size].
    function rlShade(G, list) {
        const B = G.hall, D = G.day, gl = G.gl; if (!B.day || !D || !D.sun || !G.prog.suncast || !G.mesh.world) return; list = list.filter(q => RL_CAST[q[0]]); const key = list.map(q => q[0] + q[1].map(v => v.toFixed(2)) + q[2][8].toFixed(2)).sort().join(' '); if (key === (B.cargo || '') && !(B.stale && key)) return; B.cargo = key; B.stale = false;
        const out = new Float32Array(list.reduce((s, q) => s + RL_CAST[q[0]].length, 0)); let n = 0; list.forEach(([k, p, m, s]) => { const v = RL_CAST[k]; for (let i = 0; i < v.length; i += 3) for (let j = 0; j < 3; j++) out[n++] = p[j] + s * (m[j * 3] * v[i] + m[j * 3 + 1] * v[i + 1] + m[j * 3 + 2] * v[i + 2]); });
        if (out.length) rglMesh(G, 'rl-cast', out, [[0, 3]]); rkShade(G, D.sun, RK_DAY.sun, () => { gl.useProgram(G.prog.suncast.p); ['world', 'rl-cast'].forEach((k, i) => { if (i && !out.length) return; gl.bindVertexArray(G.mesh[k].vao); gl.drawArrays(gl.TRIANGLES, 0, G.mesh[k].n); }); });
    }

    // A gun as it lies there: what a mate would hold. Made ahead, for it takes a moment.
    function rlLies(G, a) { const n = 'mate-' + a; if (!G.arms[n]) { G.arms[n] = 'due'; G.todo.push(() => { if (G.arms[n] !== 'made') rglLean(G, () => rsArm(G, a)); }); } return G.arms[n] === 'made' ? n : ''; }
    // Everything of the supplies in one picture: the things to cam.things, shadows and glows to puffs, what lies over all else (smoke, sparks) to S.haze.
    function rlPaint(S, G, cam, puffs) {
        const r = S.run, loot = r && r.match && r.match.loot, haze = S.haze = [], things = cam.things || (cam.things = []); if (!loot || !G || !G.hall || G.at !== G.want) return;
        const B = G.hall, now = r.t, calm = !!S.calm, sight = rlSight(cam), wide = S.W && cam.focal ? Math.hypot(S.W, S.H) / 2 / cam.focal : 1.3, E = Object.assign({ out: haze, G, eye: cam.eye, air: B.air ? B.air(cam) : RGL_AIR, thick: B.haze || 0.02, day: !!B.day, sun: B.day ? B.sun[0] : [0.25, -0.15, 0.95], stir: calm ? 0.0006 : 0.0016 }, sight), office = G.body && G.body.ease >= 1;
        // Is a ball of that size about p in the picture? In a somersault everything may be.
        const seen = (p, R) => { if (cam.spin) return true; const d = rgAdd(p, cam.eye, -1), z = rgDot3(d, sight.f); return z > -R && Math.sqrt(Math.max(0, rgDot3(d, d) - z * z)) < Math.max(0, z) * wide + R * Math.hypot(1, wide); };
        const add = (mesh, p, m, s) => { if (things.length < 40) things.push({ mesh, p, m, s }); }, far = l => Math.hypot(l.x - cam.eye[0], l.y - cam.eye[1]), ground = (x, y, R, c, a, z = 0.012) => puffs.push([x, y, z, R, ...c, a, 0, 0, 1, 0]), cast = []; let fires = 0, bags = 0;
        // A soft amber light: a pool on the ground, and low over it a haze that is wider than high, so that no line shows where it meets the ground.
        const amber = (l, R, a, w, b, d) => { const e = [cam.eye[0] - l.x, cam.eye[1] - l.y], q = Math.hypot(...e) || 1, W = Math.max(w, d * 0.017); ground(l.x, l.y, R, [a, 0.44 * a, 0.055 * a], 0, (l.z || 0) + 0.006); haze.push([l.x, l.y, (l.z || 0) + 0.42 * W, W, b, 0.44 * b, 0.055 * b, 0, e[0] / q * 0.45, e[1] / q * 0.45, 0, 0]); };
        // The flare on its cord under a box that hangs there: its hot end straight down.
        const hangs = (m, on) => { const q = rbTurn(1.5708 + RL_STICK, 0, 0), end = rglMul(q, [0, -0.17, 0.016]); return { m: rbMul(m, q), p: on([-end[0], -end[1], -0.25 - end[2]]) }; };
        loot.map(l => [far(l), l, l.kind === 'drop' || l.kind === 'cache' ? 0 : 1]).sort((a, b) => a[2] - b[2] || a[0] - b[0]).forEach(([d, l]) => {
            const Q = rlSite(S, l), guns = l.kind === 'pile' ? rlGuns(l) : [], gone = l.done >= 0 ? l.done : 0, fade = 1 - rlRamp(gone, 0, 1.7), kind = guns.length ? null : RL_LOOKS[l.kind === 'pile' ? 'bag' : l.kind], low = l.z || 0, at = [l.x, l.y, low]; if (l.done >= 1.9) return;
            // Guns somebody has put down, on their sides, a glow over them.
            if (guns.length) {
                if (d > 45 || gone || !seen(at, 1)) return; guns.slice(0, 3).forEach((a, i) => { const mesh = rlLies(G, a), t = Q.yaw + 1.15 * i, o = [0, 0.32, 0.34][i]; if (mesh) add(mesh + (d > 9 ? '-far' : ''), [l.x + o * Math.cos(t + 1.9), l.y + o * Math.sin(t + 1.9), low + 0.03 + 0.012 * i], rbMul(rbTurn(0, 0, t), rbTurn(0, 1.5708, 0)), 1); });
                ground(l.x, l.y, 0.7, [0.003, 0.003, 0.004], E.day ? 0.3 : 0.42, low + 0.01); amber(l, 0.95, 0.30 * (0.84 + 0.16 * Math.sin(now * 2.6 + Q.n)) * (E.day ? 0.36 : 1), 0.6, 0.10 * (E.day ? 0.4 : 1), d); return;
            }
            if (kind) {
                // A bag: let go, it turns over once and lies; it glows softly, and blinks when its time is nearly up.
                if (d > 45 || !seen(at, 0.8)) { if (!gone && l.t > 0.6) cast.push([kind[0], at, Q.m, kind[1]]); return; } const [mesh, s, high] = kind, T = 0.42, air = l.t < T ? 0.86 * (1 - (l.t / T) ** 2) : l.t < T + 0.2 ? 0.05 * Math.sin((l.t - T) / 0.2 * Math.PI) : 0, turn = calm ? 0 : 1 - rlRamp(l.t, 0, T + 0.05), lasts = ((typeof RL_KINDS === 'object' && RL_KINDS[l.kind]) || {}).lasts || 1e9, left = lasts - l.t;
                if (d < 32) add(mesh, [l.x, l.y, low + air - high * 1.1 * (1 - fade)], turn ? rbMul(Q.m, rbTurn(1.9 * turn, 1.1 * turn, 0)) : Q.m, s * (0.4 + 0.6 * fade)); if (!gone && l.t > 0.6) cast.push([mesh, at, Q.m, s]);
                const w = high + 0.12; ground(l.x, l.y, w * 1.25, [0.003, 0.003, 0.004], (E.day ? 0.45 : 0.62) * fade * (1 - air), low + 0.012);
                if (bags++ < 9) { const blink = left > 9 || calm ? 1 : (left * (left < 4 ? 2.6 : 1.5)) % 1 < 0.55 ? 1.15 : 0.18, g = fade * blink * (0.84 + 0.16 * Math.sin(now * 2.6 + Q.n)) * rlRamp(l.t, 0.3, 0.9) * (l.done === undefined || l.done >= 0 ? 1 : 0) * (E.day ? 0.36 : 1); if (g > 0.02) { amber(l, 0.55 + high, 0.30 * g, 0.42 + 0.5 * high, (d < 6 ? 0.05 + 0.10 * rlRamp(d, 2, 6) : 0.15) * g, d); } }
                return;
            }
            // A box: in the air, or s seconds on the ground.
            const z = Math.max(0, rlHigh(l)), drop = l.kind === 'drop', fell = drop ? RL_FALL : 0, s = l.t - fell, down = z <= 0, lit = l.lit > 0 && l.done === undefined, stir = calm || down ? 0 : 0.10 * Math.min(1, z / 4), hang = (t, h) => { const k = calm ? 0 : 0.10 * Math.min(1, h / 4); return rbTurn(k * Math.sin(t * 2.05 + Q.n), 0.8 * k * Math.sin(t * 1.63 + 2 * Q.n), Q.yaw + 0.05 * h); };
            // Where it is t seconds after it was let go: it swings from a point in its parachute.
            const where = (t, h) => { const m = h > 0 ? hang(t, h) : Q.m, P = [0, 0, 4.4]; return { m, p: rlPlace([l.x, l.y, h + P[2]], m, [0, 0, -P[2]]) }; }, now_ = where(l.t, z), m = now_.m, p = down ? [l.x, l.y, -1.0 * (1 - fade) + (s < 0.32 && drop && !calm ? 0.05 * Math.sin(s / 0.32 * Math.PI) : 0)] : now_.p, up = z + 2, k = RL_BOX.k, on = (v, o = p, q = m) => rlPlace(o, q, v);
            // How far its lid is up: swung open when somebody does it, long since open for who comes later.
            if (Q.open === undefined) Q.open = l.open ? -9 : null; else if (l.open && Q.open === null) Q.open = now; const lid = l.open ? RL_SWING * (calm ? 1 : Math.min(1, 1.06 * rlRamp(now - Q.open, 0, 0.42) - 0.06 * rlRamp(now - Q.open, 0.42, 0.6))) : 0;
            const plain = d > 15 || office && d > 10 ? '-far' : '';
            if (d < 45 && seen([p[0], p[1], p[2] + 0.4], 0.9)) { add('rl-box' + plain, p, m, k); add('rl-lid' + plain, on([RL_BOX.x + 0.006, 0, RL_BOX.rim]), rbMul(m, rbTurn(0, lid, 0)), k); if (lid) add('rl-load', p, m, k); else if (drop && d < 26) add('rl-strap', p, m, k); }
            if (down && !gone) { cast.push(['rl-box', at, Q.m, k], ['rl-lid', rlPlace(at, Q.m, [RL_BOX.x + 0.006, 0, RL_BOX.rim]), rbMul(Q.m, rbTurn(0, l.open ? RL_SWING : 0, 0)), k]); }
            if (down) { const a = (E.day ? 0.36 : 0.52) * fade; [-0.27, 0, 0.27].forEach(v => { const q = on([0, v, 0]); ground(q[0], q[1], 0.60, [0.003, 0.003, 0.004], a); }); }
            else if (z < 14) { const o = E.day ? E.sun : [0, 0, 1], h = z / o[2]; ground(l.x - o[0] * h, l.y - o[1] * h, 0.5 + 0.06 * z, [0.004, 0.004, 0.006], (E.day ? 0.6 : 0.5) * (1 - z / 14)); }
            // Its parachute: over it, going over beside it, a heap of cloth.
            if (drop) {
                const c = Math.cos(Q.way), q = Math.sin(Q.way), D = RL_DOME.k; if (!down) { if (seen(on([0, 0, 3.6]), 2.4)) add('rl-dome', p, m, D); }
                else if (seen([l.x + 2.2 * c, l.y + 2.2 * q, 0.4], 2.4) && d < 45) { const e = calm ? 1 : s / 1.75; if (e < 1) { const o = rlTopple(e, l.x, l.y, Q.yaw, Q.way); add('rl-dome', o.p, o.m, D); } if (e > 0.62) { const f = rlRamp(e, 0.62, 1.15) * fade; add('rl-heap', [l.x, l.y, -0.02], [c, -q, 0, q, c, 0, 0, 0, Math.max(0.02, f)], D); ground(l.x + 2.35 * c, l.y + 2.35 * q, 1.75, [0.003, 0.003, 0.004], (E.day ? 0.30 : 0.45) * f); } }
            }
            // Its flare: under it on a cord while it falls, thrown clear when it lands; the stick lies on when it has burnt out.
            const slide = drop && down ? rlRamp(s, 0, 0.4) : 1, F = down ? { m: Q.flare.m, p: [0, 1, 2].map(i => p[i] + (Q.flare.p[i] - p[i]) * slide + (i === 2 ? 0.35 * Math.sin(Math.PI * slide) - (1 - fade) * 0.2 : 0)) } : hangs(m, on), tip = on(RL_TIP, F.p, F.m), jet = rglMul(F.m, [0, Math.cos(RL_STICK), Math.sin(RL_STICK)]);
            if (d < 18 && seen(F.p, 0.3)) add('rl-flare', F.p, F.m, 1);
            if (lit) Q.lit = now; const over = lit ? 0 : Q.lit === undefined ? 1e9 : now - Q.lit, first = fires;
            if (over < 7.4 && fires < 4) {
                const many = Math.round((office ? 9 : 11) * (fires ? 0.6 : 1) * (d > 30 ? 0.8 : 1)); if (down && seen([l.x + 0.9, l.y + 0.2, 4.2], 5.5)) rlSmoke(E, tip, s, over, many, Q.n); if (drop && s < 3.4 && seen([l.x, l.y, z + 4], 7 + Math.min(8, z))) rlTrail(E, l.t, a => { const t = l.t - a; if (t < 0 || t >= RL_FALL || a < over) return null; const h = rlHigh(Object.assign({}, l, { t })), w = where(t, h); return rlPlace(w.p, w.m, [0, 0, -0.55]); }, Q.n); fires++;
            }
            if (lit && first < 4 && seen(tip, 3)) { rlGlare(E, puffs, tip, jet, now, Q.n, calm); const e = Math.hypot(tip[0] - cam.eye[0], tip[1] - cam.eye[1], tip[2] - cam.eye[2]), w = 1.1 * rlBurn(now, Q.n, calm) * rlRamp(e, 1.7, 2.8) * (1 - rlRamp(e, 8, 12)) * (E.day ? 0.4 : 1); if (w > 0.02 && !(cam.flash && cam.flash[3] > w)) cam.flash = [tip[0], tip[1], tip[2] + 0.12, w]; }
            // No flare: a faint glow for as long as something is in it for you.
            if (!lit && l.done === undefined && rlFor(l, r) && down && d < 45 && seen(at, 1.2)) { const g = (0.85 + 0.15 * Math.sin(now * 2.1 + Q.n)) * (E.day ? 0.4 : 0.85); amber(l, 1.15, 0.24 * g, 0.85, 0.11 * g, d); }
            // Dust as it comes down.
            if (drop && down && s < 1 && !calm) for (let i = 0; i < 6; i++) { const a = i * 1.047 + Q.n, R = 0.35 + 1.1 * (1 - Math.exp(-s * 4)), g = [0.17, 0.155, 0.14].map(v => v * (E.day ? 2.2 : 0.7)); haze.push([l.x + Math.cos(a) * R, l.y + Math.sin(a) * R, 0.24 + 0.5 * s, 0.30 + 0.55 * s, ...g, 0.42 * (1 - s) * rlRamp(s, 0, 0.06), 0, 0, 0, 0]); }
        });
        if (B.day) rlShade(G, cast);
    }
