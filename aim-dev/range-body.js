    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — BODIES (sculpted, painted and posed in code, on range-gl.js)
    // ═══════════════════════════════════════════════════════════════════
    // A person as lumps that melt into one another, turned into one mesh; the fine work (teeth, folds, wounds, blood) is painted by
    // the GPU once, into one sheet a skin. Metres; the body faces y, its right side is x, its feet are at 0.
    //   rbSculpt   the lumps: skin, shirt, trousers, shoes
    //   rbMesh     their surface as triangles, each corner tied to two bones, laid out flat on the sheet
    //   rbPose     a body's bones at a moment of its walk
    //   RBL_SRC    paint (the sheet, once), body (the picture), shade and floor (its shadow)
    // Bones: [parent, x, y, z of the joint]. A left limb is three on from the right one.
    const RB_BONES = [[-1, 0, -0.01, 0.95], [0, 0, -0.012, 1.06], [1, 0, -0.018, 1.22], [2, 0, -0.024, 1.47], [3, 0, -0.012, 1.585], [4, 0, 0.002, 1.622],
        [2, 0.178, -0.012, 1.415], [6, 0.381, -0.022, 1.213], [7, 0.553, 0.008, 1.032], [2, -0.178, -0.012, 1.415], [9, -0.381, -0.022, 1.213], [10, -0.553, 0.008, 1.032],
        [0, 0.092, -0.006, 0.915], [12, 0.112, 0.006, 0.49], [13, 0.118, -0.018, 0.085], [0, -0.092, -0.006, 0.915], [15, -0.112, 0.006, 0.49], [16, -0.118, -0.018, 0.085]];
    const RB = { hips: 0, belly: 1, chest: 2, neck: 3, head: 4, jaw: 5, arm: 6, fore: 7, hand: 8, leg: 12, shin: 13, foot: 14 };
    // The parts, each with its own place on the sheet: [texels a metre, which way it runs]. Skin 0–17, shirt 18–22 and its collar and tie 30, trousers 23–27, shoes 28–29.
    const RB_ALONG = [[0.7001, -0.0348, -0.7132], [0.6838, 0.1193, -0.7198]], RB_LAYER = g => (g < 18 ? 0 : g < 23 || g === 30 ? 1 : g < 28 ? 2 : 3), RB_SOLID = g => (g === 30 ? 4 : RB_LAYER(g));
    const RB_TWIN = g => (g > 1 && g < 10 ? g + 8 : g === 19 || g === 20 || g === 24 || g === 25 ? g + 2 : g === 28 ? 29 : g);
    const RB_PART = [[1500], [640], [440, 0], [600, 1], [800, 1], [800, 1], [800, 1], [800, 1], [800, 1], [800, 1]], RB_SHEET = [2048, 1024];
    [2, 3, 4, 5, 6, 7, 8, 9].forEach(g => { RB_PART[RB_TWIN(g)] = [RB_PART[g][0], RB_PART[g][1], 1]; });
    Object.assign(RB_PART, { 18: [430], 19: [430, 0], 20: [430, 1], 21: [430, 0, 1], 22: [430, 1, 1], 23: [380], 24: [380], 25: [380], 26: [380], 27: [380], 28: [460], 29: [460], 30: [620] });

    // ── The lumps ─────────────────────────────────────────────────────
    // { b: bone, g: part, a, r: one end and its radius, c, s: the other, k: how softly it joins what came before, n, f: flattened to f along n,
    // cut: taken away, fine: too small for the mesh, only painted, m: what of (skin: 1 teeth, 2 the mouth, 3 eyes, 4 lips; shirt: 1 tie, 2 collar) }
    function rbSculpt() {
        const P = [], mir = v => [-v[0], v[1], v[2]], H = (x, y, z) => [x, y, 1.6 + z];
        const one = (b, g, a, r, c, s, k, o = {}) => P.push({ b, g, a, r, c: c || a, s: s === undefined ? r : s, k, n: pcNorm(o.n || [0, 0, 1]), f: o.f || 1, cut: !!o.cut, fine: !!o.fine, m: o.m || 0 });
        const two = (b, g, a, r, c, s, k, o = {}) => { one(b, g, a, r, c, s, k, o); one(b > 5 ? b + 3 : b, RB_TWIN(g), mir(a), r, c && mir(c), s, k, o.n ? Object.assign({}, o, { n: mir(o.n) }) : o); };
        const { hips, belly, chest, neck, head, jaw, arm, fore, hand, leg, shin, foot } = RB;

        // Skull and face.
        one(head, 0, H(0, -0.014, 0.098), 0.0770, H(0, 0.014, 0.1), 0.0735, 0);
        one(head, 0, H(0, 0.03, 0.082), 0.061, H(0, 0.034, 0.114), 0.053, 0.03);
        one(head, 0, H(0, -0.036, 0.08), 0.063, null, undefined, 0.03);
        one(head, 0, H(0, 0.026, 0.056), 0.056, H(0, 0.036, 0.016), 0.042, 0.03);
        one(head, 0, H(0, 0.056, 0.022), 0.028, H(0, 0.057, 0.006), 0.025, 0.02);
        two(jaw, 0, H(0.0535, 0.002, 0.026), 0.012, H(0.047, 0.016, -0.02), 0.0135, 0.02);
        two(jaw, 0, H(0.047, 0.016, -0.02), 0.0135, H(0.015, 0.066, -0.043), 0.0125, 0.014);
        one(jaw, 0, H(0, 0.073, -0.043), 0.0135, null, undefined, 0.012);
        one(jaw, 0, H(0, 0.012, -0.016), 0.034, H(0, 0.052, -0.026), 0.021, 0.02);
        two(head, 0, H(0.034, 0.07, 0.043), 0.012, H(0.06, 0.038, 0.046), 0.0105, 0.018);
        two(head, 0, H(0.06, 0.038, 0.046), 0.0095, H(0.07, 0.006, 0.045), 0.008, 0.014);
        two(head, 0, H(0.011, 0.083, 0.084), 0.0088, H(0.047, 0.067, 0.087), 0.0095, 0.015);
        two(head, 0, H(0.0815, 0.046, 0.094), 0.016, null, undefined, 0.03, { cut: true });
        two(head, 0, H(0.064, 0.056, 0.008), 0.018, null, undefined, 0.026, { cut: true });
        two(head, 0, H(0.0315, 0.0935, 0.0635), 0.0168, null, undefined, 0.011, { cut: true });
        one(head, 0, H(0, 0.083, 0.068), 0.0072, H(0, 0.1035, 0.038), 0.0088, 0.012);
        one(head, 0, H(0, 0.1065, 0.0345), 0.0092, null, undefined, 0.008);
        two(head, 0, H(0.0112, 0.0945, 0.0305), 0.0066, null, undefined, 0.006);
        two(head, 0, H(0.0058, 0.1015, 0.0245), 0.0034, null, undefined, 0.003, { cut: true, fine: true });
        // The mouth hangs open: the hollow, the gums and rows of teeth in it, the lips round it.
        one(head, 0, H(-0.0165, 0.088, -0.0058), 0.0142, H(0.0165, 0.088, -0.0078), 0.0138, 0.005, { cut: true, m: 2 });
        one(jaw, 0, H(0, 0.05, -0.022), 0.016, H(0, 0.066, -0.019), 0.011, 0.004, { n: [0, 0, 1], f: 0.55, m: 2 });
        const arc = (b, y, z, w, d, r, o) => { for (let i = -2; i < 2; i++) { const p = t => H(t * w, y - d * t * t, z); one(b, 0, p(i / 2), r, p((i + 1) / 2), r, i > -2 ? 0.002 : 0.0005, o); } };
        arc(head, 0.0848, 0.0036, 0.0245, 0.0138, 0.0064, { n: [0, 1, 0], f: 0.5, m: 1 }); arc(jaw, 0.0822, -0.0192, 0.0225, 0.0128, 0.0058, { n: [0, 1, 0], f: 0.5, m: 1 });
        const lip = (b, pts, r) => { for (let i = 1; i < pts.length; i++) one(b, 0, H(...pts[i - 1]), r, H(...pts[i]), r, 0.005, { m: 4 }); };
        lip(head, [[-0.0305, 0.0725, -0.002], [-0.0185, 0.0842, 0.0098], [0, 0.0908, 0.0126], [0.0185, 0.0842, 0.0094], [0.0305, 0.0725, -0.004]], 0.0031);
        lip(jaw, [[-0.0305, 0.0725, -0.004], [-0.0185, 0.0818, -0.0232], [0, 0.0866, -0.0268], [0.0185, 0.0818, -0.0248], [0.0305, 0.0725, -0.006]], 0.0033);
        // Eyes and their lids; ears.
        two(head, 0, H(0.0312, 0.0705, 0.0632), 0.0122, null, undefined, 0, { m: 3 });
        [[[0.0165, 0.0785, 0.0622], [0.0265, 0.0848, 0.0702], [0.0385, 0.0812, 0.0702], [0.0468, 0.071, 0.0625]], [[0.0165, 0.0785, 0.0622], [0.0285, 0.0828, 0.0552], [0.0405, 0.0778, 0.0562], [0.0468, 0.071, 0.0625]]].forEach((l, j) => { for (let i = 1; i < 4; i++) two(head, 0, H(...l[i - 1]), 0.003, H(...l[i]), 0.003, 0.004, { fine: j === 1 }); });
        two(head, 0, H(0.0755, -0.012, 0.046), 0.0145, H(0.0805, -0.019, 0.073), 0.0185, 0.006, { n: [0.93, 0.36, 0], f: 0.34 });
        two(head, 0, H(0.0868, -0.006, 0.06), 0.0105, null, undefined, 0.006, { n: [0.93, 0.36, 0], f: 0.5, cut: true });

        // Neck, throat and the top of the chest.
        one(neck, 1, H(0, -0.03, -0.14), 0.056, H(0, -0.014, 0.0), 0.0485, 0.025);
        two(neck, 1, H(0.055, -0.018, 0.014), 0.009, H(0.014, 0.034, -0.143), 0.0088, 0.012);
        one(neck, 1, H(0, 0.034, -0.05), 0.0115, H(0, 0.031, -0.13), 0.0115, 0.014);
        one(neck, 1, H(0, 0.0445, -0.072), 0.0075, null, undefined, 0.01);
        two(neck, 1, H(0.018, -0.046, -0.055), 0.02, H(0.125, -0.032, -0.166), 0.026, 0.03);
        two(chest, 1, [0.052, -0.008, 1.36], 0.1, [0.048, 0.002, 1.17], 0.095, 0.03);
        two(chest, 1, [0.04, -0.02, 1.415], 0.06, [0.16, -0.015, 1.412], 0.05, 0.04);
        two(chest, 1, [0.018, 0.046, 1.452], 0.0085, [0.15, 0.012, 1.458], 0.0095, 0.014);
        two(chest, 1, [0.068, 0.058, 1.345], 0.046, [0.12, 0.035, 1.37], 0.04, 0.04);

        // Arms.
        two(arm, 2, [0.18, -0.012, 1.415], 0.046, [0.381, -0.022, 1.213], 0.034, 0.03);
        two(arm, 2, [0.176, -0.012, 1.422], 0.052, [0.235, -0.016, 1.372], 0.044, 0.03);
        two(arm, 2, [0.265, 0.002, 1.335], 0.026, [0.32, 0.0, 1.28], 0.025, 0.02);
        two(arm, 2, [0.255, -0.03, 1.336], 0.027, [0.31, -0.032, 1.28], 0.023, 0.02);
        two(fore, 3, [0.387, -0.034, 1.208], 0.026, null, undefined, 0.018);
        two(fore, 3, [0.383, -0.02, 1.211], 0.035, [0.47, -0.004, 1.12], 0.034, 0.02);
        two(fore, 3, [0.44, -0.008, 1.151], 0.036, [0.553, 0.008, 1.032], 0.0265, 0.03, { n: [-0.72, 0.1, -0.68], f: 0.8 });
        // Hands: u runs to the fingertips, v to the thumb, m out of the palm. The fingers are half curled.
        const u = pcNorm(RB_ALONG[1]), m = pcNorm(pcCross(pcCross(u, [-0.7, 0, -0.7]), u)), v = pcNorm(pcCross(u, m)), W = [0.553, 0.008, 1.032], Q = (a, b, c) => [0, 1, 2].map(i => W[i] + u[i] * a + v[i] * b + m[i] * c);
        [0.029, 0.0098, -0.0095, -0.028].forEach((y, i) => two(hand, 4, Q(0.004, y * 0.5, 0), 0.0145, Q(0.086 - 0.004 * Math.abs(i - 1), y, 0), 0.0108, 0.014));
        two(hand, 4, Q(0.02, 0.02, 0.008), 0.0145, Q(0.052, 0.036, 0.012), 0.0125, 0.014);
        const finger = (g, q, along, bend, lens, rs, side) => { let a = bend[0], p = q; lens.forEach((l, i) => { const c = p.map((w, j) => w + l * (j === 0 ? Math.cos(a) * along : j === 1 ? side : Math.sin(a))); two(hand, g, Q(...p), rs[i], Q(...c), rs[i + 1], i ? 0.0035 : 0.007); p = c; a += bend[i + 1] || 0; }); };
        [[5, 0.029, [0.039, 0.025, 0.021], 0.12], [6, 0.0098, [0.044, 0.028, 0.022], 0.03], [7, -0.0095, [0.041, 0.027, 0.022], -0.05], [8, -0.028, [0.032, 0.021, 0.019], -0.14]].forEach(([g, y, l, s], i) => finger(g, [0.087 - 0.004 * Math.abs(i - 1), y, 0], 1, [0.1 + 0.05 * i, 0.62 + 0.09 * i, 0.5], l, [0.0092, 0.0083, 0.0075, 0.0062].map(r => r * (i === 3 ? 0.9 : 1)), s));
        two(hand, 9, Q(0.03, 0.032, 0.01), 0.0125, Q(0.06, 0.056, 0.018), 0.0102, 0.01); two(hand, 9, Q(0.06, 0.056, 0.018), 0.0102, Q(0.085, 0.063, 0.027), 0.009, 0.004); two(hand, 9, Q(0.085, 0.063, 0.027), 0.009, Q(0.105, 0.064, 0.04), 0.0068, 0.004);

        // Shirt: loose over the ribs, hanging free below; its collar open, a tie pulled down.
        two(chest, 18, [0.05, -0.008, 1.355], 0.115, [0.052, 0.0, 1.2], 0.11, 0.05);
        two(chest, 18, [0.06, -0.04, 1.482], 0.036, [0.14, -0.03, 1.432], 0.044, 0.04);
        two(chest, 18, [0.04, -0.022, 1.412], 0.072, [0.158, -0.015, 1.412], 0.061, 0.05);
        two(chest, 18, [0.068, 0.054, 1.345], 0.056, [0.12, 0.033, 1.365], 0.05, 0.06);
        two(chest, 18, [0.07, -0.08, 1.38], 0.05, [0.06, -0.072, 1.27], 0.047, 0.06);
        two(belly, 18, [0.052, 0.0, 1.2], 0.11, [0.054, 0.004, 1.06], 0.106, 0.05);
        two(hips, 18, [0.054, 0.004, 1.06], 0.106, [0.072, -0.002, 0.93], 0.112, 0.05);
        two(arm, 19, [0.168, -0.013, 1.416], 0.064, [0.381, -0.022, 1.213], 0.049, 0.035);
        two(fore, 20, [0.381, -0.022, 1.213], 0.049, [0.56, 0.009, 1.024], 0.041, 0.02);
        const band = [[0, -0.094, 1.534], [0.05, -0.078, 1.532], [0.077, -0.032, 1.518], [0.072, 0.024, 1.488], [0.056, 0.074, 1.444]];
        for (let i = 1; i < band.length; i++) { const p = band[i - 1], q = band[i], w = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.02, 0.028]; two(chest, 30, p, 0.022, q, i === 4 ? 0.027 : 0.022, 0.006, { n: w, f: 0.27, m: 2 }); }
        one(chest, 30, [-0.004, 0.103, 1.385], 0.0165, [0.004, 0.116, 1.36], 0.0125, 0.004, { n: [0, 1, 0.35], f: 0.62, m: 1 });
        [[0.004, 0.121, 1.36], [0.012, 0.132, 1.27], [0.02, 0.123, 1.17], [0.03, 0.122, 1.07], [0.034, 0.122, 1.035]].forEach((q, i, l) => { if (i) one(i > 2 ? belly : chest, 30, l[i - 1], [0.0135, 0.022, 0.029, 0.035][i - 1], q, [0.022, 0.029, 0.035, 0.006][i - 1], 0.003, { n: [0, 1, i === 1 ? -0.1 : 0.08], f: 0.14, m: 1 }); });

        // Trousers.
        two(hips, 23, [0.062, -0.004, 1.03], 0.106, [0.08, -0.01, 0.93], 0.108, 0.03);
        two(hips, 23, [0.075, -0.052, 0.93], 0.088, null, undefined, 0.04);
        two(leg, 24, [0.09, -0.008, 0.92], 0.1, [0.112, 0.004, 0.49], 0.071, 0.035);
        two(shin, 25, [0.112, 0.004, 0.49], 0.071, [0.118, -0.016, 0.06], 0.066, 0.02);
        two(shin, 25, [0.114, -0.026, 0.37], 0.062, [0.116, -0.022, 0.28], 0.058, 0.04);

        // Shoes.
        const sole = { n: [0, 0, 1], f: 0.55 };
        two(foot, 28, [0.112, -0.048, 0.022], 0.036, [0.134, 0.158, 0.022], 0.045, 0.01, sole);
        two(foot, 28, [0.114, -0.03, 0.075], 0.042, [0.124, 0.05, 0.062], 0.038, 0.03);
        two(foot, 28, [0.122, 0.03, 0.062], 0.037, [0.133, 0.15, 0.036], 0.037, 0.025, { n: [0, 0.2, 1], f: 0.85 });
        return P;
    }

    // ── Their surface ─────────────────────────────────────────────────
    // A lump in 16 numbers, and how far a point is from it (to first order where it is flattened).
    const rbRow = (q, m) => [...q.a, q.r, ...q.c, q.s, ...q.n, q.f, q.k, q.cut ? -1 : 1, q.fine ? 1 : 0, m === undefined ? q.b : m];
    function rbFar(F, o, x, y, z) {
        const dx = F[o + 4] - F[o], dy = F[o + 5] - F[o + 1], dz = F[o + 6] - F[o + 2], l = dx * dx + dy * dy + dz * dz; let a = x - F[o], b = y - F[o + 1], c = z - F[o + 2];
        const t = l > 1e-9 ? Math.max(0, Math.min(1, (a * dx + b * dy + c * dz) / l)) : 0, r = F[o + 3] + (F[o + 7] - F[o + 3]) * t, f = F[o + 11];
        a -= dx * t; b -= dy * t; c -= dz * t;
        if (f === 1) return Math.sqrt(a * a + b * b + c * c) - r;
        const nx = F[o + 8], ny = F[o + 9], nz = F[o + 10], m = a * nx + b * ny + c * nz, g = m * (1 / f - 1), h = m * (1 / (f * f) - 1), p = Math.hypot(a + nx * g, b + ny * g, c + nz * g);
        return (p - r) * p / Math.max(1e-6, Math.hypot(a + nx * h, b + ny * h, c + nz * h));
    }
    // The body's surface is where this is 0; L: which lumps count (their places in F).
    function rbField(F, L, x, y, z) {
        let d = 9;
        for (let i = 0; i < L.length; i++) {
            const o = L[i], e = rbFar(F, o, x, y, z), k = F[o + 12] || 1e-6;
            if (F[o + 13] > 0) { const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; } else { const h = Math.max(k - Math.abs(d + e), 0) / k; d = Math.max(d, -e) + h * h * k * 0.25; }
        }
        return d;
    }
    // Slopes noise on a lattice of 32³ bytes, the painter's own (its texel: three bytes a corner).
    function rbNoise(v, x, y, z) {
        const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = x - X, b = y - Y, c = z - Z, f = t => t * t * t * (t * (t * 6 - 15) + 10), u = f(a), w = f(b), h = f(c), at = (i, j, k) => v[(i & 31) + 32 * ((j & 31) + 32 * (k & 31))] / 127.5 - 1; let s = 0;
        for (let n = 0; n < 8; n++) { const i = n & 1, j = (n >> 1) & 1, k = n >> 2, p = X + i, q = Y + j, r = Z + k; s += (i ? u : 1 - u) * (j ? w : 1 - w) * (k ? h : 1 - h) * (at(p, q, r) * (a - i) + at(p + 1, q, r) * (b - j) + at(p, q + 1, r) * (c - k)); }
        return s * 1.6;
    }
    // How far cloth and hair stand off the lumps, the part of it a mesh can show: RBL_CLOTH's slack, RBL_LEGS' and RBL_SKIN's relief say the same.
    const RB_FOLD = [3.1, 7.7, 1.3];
    function rbSlack(v, g, x, y, z) {
        const N = (a, b, c) => rbNoise(v, a, b, c), puff = (t, w) => Math.exp(-(t / w) * (t / w)), rise = (a, b, t) => { t = Math.max(0, Math.min(1, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
        if (g === 0) { const k = z - (1.736 - 0.078 * rise(0.082, 0.028, y) - 0.075 * rise(0.012, -0.06, y) - 0.02 * rise(0.045, 0.066, Math.abs(x)) * rise(0.04, 0, y)) - (Math.abs(x) > 0.0745 && z < 1.69 ? 1 : 0); return rise(-0.004, 0.012, k) * (0.0038 + 0.004 * N(x * 46, y * 46, z * 24) + 0.003 * N(x * 21, y * 21, z * 21)); }
        if (g < 18 || g > 27) return 0;
        const w = [0, 31.7, 71.3].map((o, i) => N(x * 7 + RB_FOLD[0] + o, y * 7 + RB_FOLD[1] + o, z * 7 + RB_FOLD[2] + o)), tube = (ax, along, round, bend, off) => { const q = [x, y, z].map((c, i) => c + w[i] * bend + off), d = q[0] * ax[0] + q[1] * ax[1] + q[2] * ax[2], r = q.map((c, i) => c * round + ax[i] * d * (along - round) + RB_FOLD[i]), t = u => Math.pow(1 - Math.min(1, Math.abs(u) * 1.5), 3); return t(N(...r)) * 0.62 + t(N(...r.map(c => c * 1.7 + 11))) * 0.38 - 0.3; };
        if (g === 18) { const k = rise(1.18, 0.9, z), n = Math.hypot(0.75, 1); return 0.0105 * tube([0, 0, 1], 4.2, 13, 0.045, 0) * (0.5 + 0.8 * k) + 0.0065 * tube([Math.sign(x) * 0.75 / n, 0, 1 / n], 5, 17, 0.03, 7) * (1 - k); }
        if (g < 23) { const t = (Math.abs(x) - 0.178) / 0.375; return 0.006 * tube(rbAxes(g)[2], 24, 8, 0.03, 0) * (0.5 + 0.9 * puff(t - 0.56, 0.15) + 0.7 * puff(t - 0.02, 0.13)); }
        return 0.0075 * tube([0, 0, 1], 7 + 14 * Math.max(puff(z - 0.49, 0.13), rise(0.24, 0.08, z)), 8.5, 0.035, 0) * (0.45 + 0.9 * puff(z - 0.49, 0.1) + 1.2 * rise(0.24, 0.07, z) + 0.6 * rise(0.72, 0.86, z));
    }
    // Surface nets: a point in every cell the surface runs through, a quad across every edge it cuts. { p, q }, corners anticlockwise from outside.
    function rbNet(F, L, lo, hi, h) {
        const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h) + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz), S = 5, R = S * h * 0.87;
        // Only blocks near the surface are worked out, and only with the lumps that reach them.
        for (let k = 0; k < nz; k += S) for (let j = 0; j < ny; j += S) for (let i = 0; i < nx; i += S) {
            const cx = lo[0] + (i + S / 2) * h, cy = lo[1] + (j + S / 2) * h, cz = lo[2] + (k + S / 2) * h, far = L.map(o => rbFar(F, o, cx, cy, cz)), least = Math.min(...far.map((e, q) => (F[L[q] + 13] > 0 ? e : 9)));
            const near = L.filter((o, q) => (F[o + 13] > 0 ? far[q] < Math.max(least, 0) + 2 * R + F[o + 12] : far[q] < R + F[o + 12])), d = least > R + 0.05 ? least : rbField(F, near, cx, cy, cz), flat = Math.abs(d) > R * 1.4 + 0.02;
            for (let c = k; c < Math.min(nz, k + S); c++) for (let b = j; b < Math.min(ny, j + S); b++) for (let a = i; a < Math.min(nx, i + S); a++) D[a + nx * (b + ny * c)] = flat ? d : rbField(F, near, lo[0] + a * h, lo[1] + b * h, lo[2] + c * h);
        }
        const at = new Int32Array(nx * ny * nz).fill(-1), p = [], q = [], sx = 1, sy = nx, sz = nx * ny;
        for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
            const o = i + nx * (j + ny * k); let m = 0, X = 0, Y = 0, Z = 0;
            for (let a = 0; a < 12; a++) { const e = RB_EDGE[a], u = D[o + e[0] * sx + e[1] * sy + e[2] * sz], v = D[o + e[3] * sx + e[4] * sy + e[5] * sz]; if (u < 0 === v < 0) continue; const t = u / (u - v); X += e[0] + (e[3] - e[0]) * t; Y += e[1] + (e[4] - e[1]) * t; Z += e[2] + (e[5] - e[2]) * t; m++; }
            if (m) { at[o] = p.length; p.push([lo[0] + (i + X / m) * h, lo[1] + (j + Y / m) * h, lo[2] + (k + Z / m) * h]); }
        }
        for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
            const o = i + nx * (j + ny * k), u = D[o] < 0;
            [[sx, sy, sz], [sy, sz, sx], [sz, sx, sy]].forEach(([a, b, c]) => { if (u === D[o + a] < 0) return; const w = [at[o - b - c], at[o - c], at[o], at[o - b]]; if (w.some(e => e < 0)) return; q.push(u ? w : w.reverse()); });
        }
        return { p, q };
    }
    const RB_EDGE = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]];

    // ── The mesh ──────────────────────────────────────────────────────
    // What is meshed at a time: [its parts, cell size near, far].
    const RB_PATCH = [[[0], 0.0072, 0.0145], [[1], 0.0115, 0.024], [[2, 3], 0.0125, 0.024], [[10, 11], 0.0125, 0.024], [[4, 5, 6, 7, 8, 9], 0.0066, 0.0125], [[12, 13, 14, 15, 16, 17], 0.0066, 0.0125], [[18, 19, 20, 21, 22], 0.0185, 0.034], [[30], 0.0078, 0.019], [[23, 24, 25, 26, 27], 0.0205, 0.036], [[28], 0.0125, 0.023], [[29], 0.0125, 0.023]];
    // How far from a bone's lumps its pull reaches.
    const RB_SOFT = [0.03, 0.035, 0.035, 0.022, 0.018, 0.009, 0.022, 0.014, 0.007, 0.022, 0.014, 0.007, 0.03, 0.02, 0.012, 0.03, 0.02, 0.012];
    // A part's own axes: across, across, along.
    const rbAxes = g => { const q = RB_PART[g]; if (q[1] === undefined) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; const w = pcNorm(RB_ALONG[q[1]].map((v, i) => (q[2] && !i ? -v : v))), y = pcNorm(pcSub([0, 1, 0], w.map(v => v * w[1]))); return [pcCross(y, w), y, w]; };
    // Starts a body: { P, F, step: [functions, to be run one after another], near, far, bake }.
    function rbMake() {
        const P = rbSculpt(), F = new Float64Array(P.length * 16), rnd = ppRandom(11), B = { P, F, nets: [], rect: {}, used: 0, lattice: new Uint8Array(32768).map(() => rnd() * 256) }; P.forEach((q, i) => F.set(rbRow(q), i * 16));
        const own = RB_PATCH.map(([gs]) => P.map((q, i) => i).filter(i => gs.includes(P[i].g)));
        const bounds = (list, m) => [0, 1, 2].map(i => Math.min(...list.map(j => Math.min(P[j].a[i] - P[j].r, P[j].c[i] - P[j].s))) - m).concat([0, 1, 2].map(i => Math.max(...list.map(j => Math.max(P[j].a[i] + P[j].r, P[j].c[i] + P[j].s))) + m));
        const patch = (j, far) => {
            const [gs, h0, h1] = RB_PATCH[j], h = far ? h1 : h0, solid = RB_SOLID(gs[0]), box = bounds(own[j].filter(i => !P[i].cut), h * 1.6), L = P.map((q, i) => i).filter(i => RB_SOLID(P[i].g) === solid && !P[i].fine).map(i => i * 16), mine = own[j].filter(i => !P[i].cut).map(i => i * 16), rest = L.filter(o => !gs.includes(P[o / 16].g) && !P[o / 16].cut);
            const N = rbNet(F, L, box.slice(0, 3), box.slice(3), h), e = Math.min(0.003, h / 4), n = [];
            const least = (list, p) => { let d = 9; for (const o of list) d = Math.min(d, rbFar(F, o, p[0], p[1], p[2])); return d; };
            // Each point drawn onto the surface, with its slope and its bones.
            const bone = N.p.map((p, i) => {
                const near = L.filter(o => rbFar(F, o, p[0], p[1], p[2]) < 0.06 + F[o + 12]), grad = q => { const g = [0, 1, 2].map(a => { const u = q.slice(), v = q.slice(); u[a] += e; v[a] -= e; return rbField(F, near, ...u) - rbField(F, near, ...v); }); return pcNorm(g); };
                for (let t = 0; t < 2; t++) { const g = grad(p), d = Math.max(-h, Math.min(h, rbField(F, near, ...p))); p = p.map((v, a) => v - g[a] * d); } const m = grad(p); n.push(m); const off = B.lattice && (gs[0] === 0 || gs[0] === 18 || gs[0] === 23) ? rbSlack(B.lattice, gs[0] === 18 && Math.abs(p[0]) > 0.2 ? (p[0] > 0 ? 19 : 21) : gs[0], ...p) : 0; N.p[i] = off ? p.map((v, a) => v + m[a] * off) : p;
                const far = []; for (const o of L) { if (F[o + 13] < 0) continue; const b = F[o + 15], d = rbFar(F, o, p[0], p[1], p[2]); if (far[b] === undefined || d < far[b]) far[b] = d; }
                const low = Math.min(...far.filter(v => v !== undefined)), w = far.map((d, b) => [Math.exp(-(d - low) / RB_SOFT[b]), b]).filter(Boolean).sort((a, b) => b[0] - a[0]); if (w.length < 2) w.push([0, w[0][1]]);
                return [w[0][1], w[1][1], w[0][0] / (w[0][0] + w[1][0])];
            });
            // A quad belongs to the part nearest its middle; pieces meshed apart overlap by about a cell.
            const quads = []; for (const c of N.q) { const mid = [0, 1, 2].map(a => c.reduce((s, i) => s + N.p[i][a], 0) / 4), d = least(mine, mid); if (rest.length && d > least(rest, mid) + h * 1.6) continue; if (gs[0] === 1 && mid[2] < (mid[1] > 0.02 ? 1.3 : 1.42)) continue; let g = gs[0], b = 9; for (const o of mine) { const v = rbFar(F, o, ...mid); if (v < b) { b = v; g = P[o / 16].g; } } quads.push([c, g, pcNorm([0, 1, 2].map(a => c.reduce((s, i) => s + n[i][a], 0)))]); }
            return { p: N.p, n, bone, quads };
        };
        const steps = [], axes = RB_PART.map((_, g) => rbAxes(g)), DIR = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 0, 2, 1], [1, 0, 2, -1], [2, 0, 1, 1], [2, 0, 1, -1]];
        // Where a point of part g, seen from side s, lies on the sheet before packing.
        const flat = (g, s, p) => { const [, a, b] = DIR[s], X = axes[g]; return [pcDot(X[a], p), pcDot(X[b], p)]; }, face = (g, s, n) => pcDot(axes[g][DIR[s][0]], n) * DIR[s][3];
        RB_PATCH.forEach((_, j) => steps.push(() => { B.nets[j] = patch(j, false); }));
        steps.push(() => { RB_PATCH.forEach((_, j) => { B.nets[j + RB_PATCH.length] = patch(j, true); }); });
        steps.push(() => {
            // The sheet: each part from six sides, tallest first on shelves.
            const R = B.rect;
            B.nets.forEach(N => N.quads.forEach(([c, g, n]) => { for (let s = 0; s < 6; s++) if (face(g, s, n) > 0.28) { const k = g * 6 + s, r = R[k] || (R[k] = { g, s, lo: [9, 9], hi: [-9, -9] }); c.forEach(i => { const f = flat(g, s, N.p[i]); [0, 1].forEach(a => { r.lo[a] = Math.min(r.lo[a], f[a]); r.hi[a] = Math.max(r.hi[a], f[a]); }); }); } }));
            const list = Object.values(R), [W, HH] = RB_SHEET;
            for (let k = 1; ; k *= 0.97) {
                list.forEach(r => { const q = r.g ? 1 : [0.85, 0.85, 1.2, 0.5, 0.5, 0.55][r.s]; r.k = RB_PART[r.g][0] * k * q; r.w = Math.ceil((r.hi[0] - r.lo[0]) * r.k) + 7; r.h = Math.ceil((r.hi[1] - r.lo[1]) * r.k) + 7; });
                let x = 0, y = 0, sh = 0; list.sort((a, b) => b.h - a.h).forEach(r => { if (x + r.w > W) { x = 0; y += sh; sh = 0; } r.x = x; r.y = y; x += r.w; sh = Math.max(sh, r.h); });
                if (y + sh <= HH) { B.scale = k; B.used = y + sh; break; }
            }
            const uv = (g, s, p) => { const r = R[g * 6 + s], f = flat(g, s, p); return [(r.x + 3.5 + Math.max(0, Math.min(1, (f[0] - r.lo[0]) / (r.hi[0] - r.lo[0]))) * (r.w - 7)) / W, (r.y + 3.5 + Math.max(0, Math.min(1, (f[1] - r.lo[1]) / (r.hi[1] - r.lo[1]))) * (r.h - 7)) / HH]; };
            const mesh = nets => { const v = [], ix = [], key = new Map(); nets.forEach((N, j) => N.quads.forEach(([c, g, n]) => {
                let s = 0, b = -9; for (let a = 0; a < 6; a++) { const f = face(g, a, n) * (a > 3 && RB_PART[g][1] !== undefined ? 0.6 : 1); if (f > b && R[g * 6 + a]) { b = f; s = a; } }
                const id = c.map(i => { const k = j + ',' + i + ',' + g + ',' + s; let w = key.get(k); if (w === undefined) { key.set(k, w = v.length / 12); v.push(...N.p[i], ...N.n[i], N.bone[i][0], N.bone[i][1], N.bone[i][2], RB_LAYER(g), ...uv(g, s, N.p[i])); } return w; });
                // Split along the shorter diagonal.
                const d = (a, b) => Math.hypot(...pcSub(N.p[c[a]], N.p[c[b]])); if (d(0, 2) < d(1, 3)) ix.push(id[0], id[1], id[2], id[0], id[2], id[3]); else ix.push(id[0], id[1], id[3], id[1], id[2], id[3]);
            })); return { v: new Float32Array(v), i: new Uint16Array(ix) }; };
            const n = RB_PATCH.length; B.near = mesh(B.nets.slice(0, n)); B.far = mesh(B.nets.slice(n));
            // For the painter: every quad on each side that sees it, nearest to that side on top.
            const bake = []; B.parts = [0, 1, 2, 3].map(() => [0, 0]); B.nets.slice(0, n).forEach((N, j) => { const from = bake.length / 10; N.quads.forEach(([c, g, nn]) => { for (let s = 0; s < 6; s++) if (face(g, s, nn) > 0.28) [0, 1, 2, 0, 2, 3].forEach(a => { const i = c[a], p = N.p[i]; bake.push(...p, ...N.n[i], g, face(g, s, p), ...uv(g, s, p)); }); }); const q = B.parts[RB_LAYER(RB_PATCH[j][0][0])]; if (!q[1]) q[0] = from; q[1] = bake.length / 10 - q[0]; });
            B.bake = new Float32Array(bake); B.nets = null;
        });
        B.step = steps;
        return B;
    }
    // The lumps as the painter reads them: a row a part (its lumps, then those that may shade it: first, count, each), then the rows themselves.
    function rbTable(B) {
        const { P } = B, rows = Array.from({ length: 32 }, () => new Array(16).fill(0)), gap = (p, q) => { const d = [0, 1, 2].map(i => Math.max(0, Math.min(p.a[i] - p.r, p.c[i] - p.s) - Math.max(q.a[i] + q.r, q.c[i] + q.s), Math.min(q.a[i] - q.r, q.c[i] - q.s) - Math.max(p.a[i] + p.r, p.c[i] + p.s))); return Math.hypot(...d); };
        RB_PART.forEach((_, g) => {
            const mine = P.filter(q => q.g === g && !q.cut), near = (q, m) => mine.some(p => gap(p, q) < m), a = P.filter(q => RB_SOLID(q.g) === RB_SOLID(g) && near(q, 0.03)), b = P.filter(q => !q.cut && !q.fine && near(q, 0.1));
            rows[g].splice(0, 8, rows.length, a.length, rows.length + a.length, b.length, ...rbAxes(g)[2], RB_LAYER(g)); a.concat(b).forEach(q => rows.push(rbRow(q, q.m)));
        });
        return new Float32Array(rows.flat());
    }

    // ── How it stands and walks ───────────────────────────────────────
    // A placing: [9 numbers of a turn, by rows, then where the origin goes].
    const rbTurn = (rx, ry, rz) => {
        // rx leans forward, ry tips to the right, rz turns right (as the range's yaw does).
        const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
        return rbMul([e, f, 0, -f, e, 0, 0, 0, 1], rbMul([c, 0, d, 0, 1, 0, -d, 0, c], [1, 0, 0, 0, a, b, 0, -b, a]));
    };
    const rbMul = (p, q) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(p[i * 3] * q[j] + p[i * 3 + 1] * q[3 + j] + p[i * 3 + 2] * q[6 + j]); return o; };
    const rbVec = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
    // The turn that lays direction a (with b beside it) onto direction c (with d beside it).
    const rbAim = (a, b, c, d) => { const f = (u, v) => { u = pcNorm(u); const w = pcNorm(pcCross(u, v)), x = pcCross(w, u); return [u, x, w]; }, p = f(a, b), q = f(c, d), o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(q[0][i] * p[0][j] + q[1][i] * p[1][j] + q[2][i] * p[2][j]); return o; };
    // Two lengths from h to t, bent towards pole: where the joint between them goes.
    function rbBend(h, t, l1, l2, pole) {
        const d = pcSub(t, h), r = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-4, Math.hypot(...d))), u = pcNorm(d), a = (l1 * l1 - l2 * l2 + r * r) / (2 * r), w = Math.sqrt(Math.max(0, l1 * l1 - a * a)), n = pcNorm(pcSub(pole, u.map(v => v * pcDot(pole, u))));
        return [h.map((v, i) => v + u[i] * a + n[i] * w), h.map((v, i) => v + u[i] * r)];
    }
    // One body's own way of moving, from a number.
    function rbStyle(seed) {
        const r = ppRandom(seed * 7919 + 13); for (let i = 0; i < 5; i++) r();
        const reach = r(), side = r() < 0.5 ? 1 : -1;
        return { seed, side, lean: 0.2 + 0.2 * r(), tip: 0.14 * (r() - 0.5), loll: side * (0.12 + 0.24 * r()), nod: 0.08 * r(), limp: r() < 0.6 ? 0.35 + 0.5 * r() : 0.1 * r(), step: 0.74 + 0.24 * r(), size: 0.95 + 0.1 * r(), wide: 0.96 + 0.1 * r(), beat: 0.85 + 0.3 * r(), ph: r() * 6.28,
            // Each arm: 0 hangs, 1 reaches.
            up: reach < 0.35 ? [0.85 + 0.2 * r(), 0.8 + 0.2 * r()] : reach < 0.8 ? (side > 0 ? [0.8 + 0.25 * r(), 0.25 * r()] : [0.25 * r(), 0.8 + 0.25 * r()]) : [0.35 * r(), 0.35 * r()] };
    }
    // Writes a body's bones, 12 numbers each, to o from place at. q: { x, y, yaw, way: metres walked, t: seconds, S: its style, go: 0 stands, 1 walks }.
    function rbPose(o, at, q) {
        const S = q.S, J = RB_BONES, k = q.go === undefined ? 1 : q.go, L = S.step, ph = q.way / L + S.ph, tau = 6.2832, half = 0.5 - 0.04 * S.limp, bad = S.side > 0 ? 0 : 1, wob = (f, p) => Math.sin(q.t * f * S.beat + S.ph * p) * 0.6 + Math.sin(q.t * f * 1.7 * S.beat + S.ph * p * 2.3) * 0.4;
        const put = (b, m, from, to) => { for (let i = 0; i < 3; i++) { o[at + b * 12 + i * 4] = m[i * 3]; o[at + b * 12 + i * 4 + 1] = m[i * 3 + 1]; o[at + b * 12 + i * 4 + 2] = m[i * 3 + 2]; o[at + b * 12 + i * 4 + 3] = to[i] - rbVec(m, from)[i]; } };
        const move = (m, from, to, p) => rbVec(m, pcSub(p, from)).map((v, i) => v + to[i]), jt = b => J[b].slice(1);
        // Feet: on the floor and carried back under the body while they stand, swung forward and a little up when they don't.
        const feet = [0, 1].map(i => {
            const u = ((ph + (i ? half : 0)) % 1 + 1) % 1, st = 0.62 + (i === bad ? -0.05 : 0.04) * S.limp, drag = i === bad ? 1 - 0.75 * S.limp : 1, w = u < st ? 0.5 - u / st : -0.5 + pcEase((u - st) / (1 - st)), lift = u < st ? 0 : Math.sin(Math.PI * (u - st) / (1 - st));
            // Heel first, then rolling off the toes; a bad leg drags its toe.
            const roll = u < st ? -0.18 * Math.max(0, 1 - u / 0.09) + 0.5 * Math.pow(Math.max(0, (u / st - 0.72) / 0.28), 2) : 0.5 * (1 - (u - st) / (1 - st)) * drag + (i === bad ? 0.35 * S.limp * lift : -0.1 * lift);
            return { y: w * st * L * k, z: (0.075 * lift * drag + 0.055 * Math.max(0, roll)) * k, roll: roll * k, on: u < st ? 1 : 0, out: (i ? -1 : 1) * (0.1 + (i === bad ? 0.35 * S.limp : 0)), u };
        });
        const sway = Math.sin(tau * (ph - 0.06)) * k, bob = Math.cos(2 * tau * (ph - 0.05)) * k;
        // Hips to head: thrown over the standing leg, bent forward, the head hanging to a side but looking up at you.
        const root = [0.034 * sway + 0.02 * S.limp * S.side * k, 0.02 * S.lean, 0.925 - 0.018 * bob - 0.03 * S.limp * k * (0.5 + 0.5 * Math.sin(tau * ph + (bad ? 3.1 : 0))) - 0.02], mh = rbTurn(0.08 + 0.12 * S.lean, -0.055 * sway - 0.03 * S.limp * S.side, 0.1 * Math.cos(tau * ph) * k);
        const spine = [[RB.belly, [0.3 * S.lean, 0.03 * sway + 0.3 * S.tip, -0.04 * Math.cos(tau * ph) * k]], [RB.chest, [0.95 * S.lean + 0.03 * wob(0.9, 1), 0.05 * sway + 0.7 * S.tip + 0.03 * wob(0.6, 2), -0.12 * Math.cos(tau * ph) * k]]];
        const M = [], T = [], F = []; M[0] = mh; F[0] = jt(0); T[0] = root;
        const child = (b, r) => { const p = J[b][0]; M[b] = rbMul(M[p], r); F[b] = jt(b); T[b] = move(M[p], F[p], T[p], F[b]); };
        spine.forEach(([b, r]) => child(b, rbTurn(...r)));
        child(RB.neck, rbTurn(0.22 - 0.25 * S.lean + 0.05 * wob(0.8, 3), S.loll * 0.45 + 0.05 * wob(0.7, 4), 0.06 * wob(0.5, 5)));
        child(RB.head, rbTurn(-0.3 - 0.85 * S.lean + S.nod + 0.06 * wob(1.1, 6), S.loll * 0.75 + 0.06 * wob(0.9, 7), 0.1 * wob(0.6, 8)));
        child(RB.jaw, rbTurn(0.1 + 0.1 * wob(1.6, 9), 0, 0.03 * wob(1.3, 1)));
        // Arms, told as directions in the chest's own space: the upper one, then the lower, and the hand that hangs off it.
        [0, 1].forEach(i => {
            const s = i ? -1 : 1, b = RB.arm + 3 * i, a = S.up[i], sw = Math.sin(tau * ph + (i ? 0 : Math.PI)) * k, w = 0.09 * wob(1.2, 3 + i), side = v => [v[0] * s, v[1], v[2]];
            const mix = (p, r, t) => p.map((v, j) => v + (r[j] - v) * t), d1 = mix([0.2, 0.02 + 0.24 * sw, -1], [0.24 + w, 0.86, -0.34 + 0.1 * sw + w], a), d2 = mix([0.1, 0.42 + 0.2 * sw, -0.95], [-0.14 + w, 0.97, 0.12 + 0.14 * w], a), d3 = mix([0.02, 0.5, -0.95], [-0.05, 0.86, -0.5 + 0.8 * w], a);
            const p0 = J[b].slice(1), e0 = J[b + 1].slice(1), h0 = J[b + 2].slice(1), rest1 = pcSub(e0, p0), rest2 = pcSub(h0, e0), rest3 = [0.6838 * s, 0.1193, -0.7198], pole = side([1, -0.3, 0.12]), pole0 = side([0.55, -0.62, 0.55]);
            const c = M[RB.chest], fc = F[RB.chest], tc = T[RB.chest], shrug = [0, 0.012 + 0.02 * a, 0.012 * a], top = move(c, fc, tc, p0.map((v, j) => v + shrug[j]));
            const m1 = rbMul(c, rbAim(rest1, pole0, side(d1), pole)), elbow = move(m1, p0, top, e0), m2 = rbMul(c, rbAim(rest2, pole0, side(d2), pole)), wrist = move(m2, e0, elbow, h0), m3 = rbMul(c, rbAim(rest3, pole0, side(d3), pole));
            M[b] = m1; F[b] = p0; T[b] = top; M[b + 1] = m2; F[b + 1] = e0; T[b + 1] = elbow; M[b + 2] = m3; F[b + 2] = h0; T[b + 2] = wrist;
            // Legs: from the hip to where the foot is, the knee forward and a little out.
            const f = feet[i], g = RB.leg + 3 * i, hip = move(M[0], F[0], T[0], jt(g)), kn = jt(g + 1), an = jt(g + 2), foot = [an[0] * 0.92 + 0.012 * S.limp * s, f.y - 0.02 + 0.03 * S.limp * (i === bad ? -1 : 0), an[2] + f.z], out = [Math.sin(f.out) * 0.9, 1, 0], [knee, ankle] = rbBend(hip, foot, Math.hypot(...pcSub(kn, jt(g))), Math.hypot(...pcSub(an, kn)), out), fwd = [0, 1, 0];
            M[g] = rbAim(pcSub(kn, jt(g)), fwd, pcSub(knee, hip), out); F[g] = jt(g); T[g] = hip; M[g + 1] = rbAim(pcSub(an, kn), fwd, pcSub(ankle, knee), out); F[g + 1] = kn; T[g + 1] = knee; M[g + 2] = rbTurn(f.roll, 0, f.out); F[g + 2] = an; T[g + 2] = ankle;
        });
        // Out into the hall.
        const Y = rbTurn(0, 0, q.yaw), z = S.size, W = Y.map((v, i) => v * z);
        for (let b = 0; b < J.length; b++) put(b, rbMul(W, M[b]), F[b], rbVec(W, T[b]).map((v, i) => v + [q.x, q.y, q.z || 0][i]));
    }

    // ── The picture ───────────────────────────────────────────────────
    //   skin, cloth, denim, hide   a point of the sheet, a program a layer: the fine surface found from the lumps and a relief, then its colour
    //           (gloss in alpha, under a half: a hole) or its slope and shade
    //   fill    the sheet's gaps, from their neighbours, so nothing bleeds in from afar
    //   body    a body, its bones in a row of tPose: the slope turned with them, two lamps, the neon, the floor's glow
    //   shade   every body flattened onto the floor from its lamp, four times for a soft edge; floor puts that over the hall
    // tPose, a row a body: 18 bones of 3, then [tint, skin], [lamp 1, how much of it gets there], [lamp 2, same], [the floor's light, how far gone].
    // Long shaders take the driver minutes: one copy of everything heavy, in loops whose length (misc.w is 1) it cannot foresee.
    const RBL_LUMP = `
uniform highp sampler2D tLump,tLattice;uniform highp sampler3D tNoise;in vec3 P,N;flat in ivec4 R;flat in vec4 A;flat in int I;float what;vec3 q[9];float r[9];
float edge(float a,float b,float v){return smoothstep(a,b,v);}
float bump(float x,float w){x/=w;return exp(-x*x);}
vec4 ns(vec3 p){return texture(tNoise,p*.0625);}
float sl(vec3 p){return ns(p).z*2.-1.;}
void many(int n){for(int k=0;k<n*int(misc.w);k++){vec3 i=floor(q[k]),f=q[k]-i,u=f*f*f*(f*(f*6.-15.)+10.);float s=0.;for(int j=0;j<8;j++){ivec3 c=ivec3(j&1,(j>>1)&1,j>>2),z=(ivec3(i)+c)&31;vec3 w=mix(1.-u,u,vec3(c));s+=w.x*w.y*w.z*dot(texelFetch(tLattice,ivec2(z.x,z.y+32*z.z),0).xyz*2.-1.,f-vec3(c));}r[k]=s*1.6;}}
float seg(vec3 p,vec3 a,vec3 b){vec3 d=b-a,v=p-a;return length(v-d*clamp(dot(v,d)/dot(d,d),0.,1.));}
float lump(vec3 p,int i){vec4 a=texelFetch(tLump,ivec2(0,i),0),c=texelFetch(tLump,ivec2(1,i),0),n=texelFetch(tLump,ivec2(2,i),0);vec3 d=c.xyz-a.xyz,v=p-a.xyz;float t=clamp(dot(v,d)/max(dot(d,d),1e-9),0.,1.);v-=d*t;
 float m=dot(v,n.xyz),l=length(v+n.xyz*m*(1./n.w-1.));return (l-mix(a.w,c.w,t))*l/max(length(v+n.xyz*m*(1./(n.w*n.w)-1.)),1e-6);}
float body(vec3 p){float d=9.,b=9.;what=0.;for(int i=R.x;i<R.x+R.y;i++){vec4 k=texelFetch(tLump,ivec2(3,i),0);float e=lump(p,i),z=max(k.x,1e-6),s=k.y,h=max(z-abs(d-s*e),0.)/z;if(s>0.?e<b:-e>d-z*.3){b=s*e;what=k.w;}d=s>0.?min(d,e)-h*h*z*.25:max(d,-e)+h*h*z*.25;}return d;}
// Wounds: how deep in one (1 its middle, 0 its edge, less outside), and whether something runs down from it here.
vec2 hurt(vec3 p){vec2 o=vec2(-9.,0.);float t=(ns(p*46.+5.).y-.5)*1.15+sl(p*170.)*.16;for(int i=8;i<8+int(misc.y);i++){vec4 w=Mt[i];vec3 d=p-w.xyz;o.x=max(o.x,1.-length(d)/w.w-t);
 vec4 h=texelFetch(tLattice,ivec2(int(floor(d.x/.011))&31,i*3),0);float L=w.w*(.8+6.*h.z*h.z),y=-d.z,a=(fract(d.x/.011)-.5-.4*(h.y-.5))*.011+.0012*sin(y*60.+h.y*20.);if(h.x<.7&&y>0.&&abs(d.x)<w.w*.8&&abs(d.y)<w.w*1.3)o.y=max(o.y,edge(.0007,-.0007,length(vec2(a,max(y-L,0.)))-.0012-.0022*h.w));}return o;}
// Runs of blood, a column each w wide: x across, y how far below their start, len the longest.
float runs(float x,float y,float w,float len,int s){vec4 h=texelFetch(tLattice,ivec2(int(floor(x/w))&31,s),0);float L=len*(.12+.88*h.z*h.z),t=clamp(y/L,0.,1.),a=(fract(x/w)-.5-.45*(h.y-.5))*w+w*.10*sin(y*52.+h.y*20.);return h.x>.66||y<0.?0.:edge(.0007,-.0007,length(vec2(a,max(y-L,0.)))-w*(.09+.17*h.w)*mix(.7,1.15,t*t));}
float drops(vec3 p,float f,float n){vec3 z=p*f;ivec3 k=ivec3(floor(z-.5));float s=0.;for(int j=0;j<8*int(misc.w);j++){ivec3 c=k+ivec3(j&1,(j>>1)&1,j>>2),e=(c+ivec3(5,9,2))&31;vec4 h=texelFetch(tLattice,ivec2(e.x,e.y+32*e.z),0);if(h.w>n)continue;s=max(s,edge(1.,.75,length(z-vec3(c)-.25-.5*h.xyz)/(.07+.36*h.x*h.x)));}return s;}
`;
    // Mt, for a skin: 0 tone, how much hair · 1 blotches, how far gone · 2 hair · 3 shirt, its pattern (0 plain, 1 stripes, 2 checks) · 4 its second
    // colour, where the right sleeve ends (0 the shoulder, 1 the wrist) · 5 trousers, 1: denim · 6 shoes, the left sleeve · 7 seed, how bloody ·
    // 8–13 wounds, their size · 14 tie, whether there is one · 15 how low the collar opens, 1: none. misc: colour or slope, wounds, steps, 1.
    // Then, once the point is found: c its colour, gl its gloss, wet and old the blood on it.
    const RBL_MAIN = `
void main(){vec3 p=P,m=normalize(N),n=m,g=vec3(0);float rel=0.,at=0.,dip=0.;
 // Four steps onto the surface, four round it for its slope, one off it for how hollow it is, one back.
 for(int i=0;i<int(misc.z);i++){vec3 k=.57735*(2.*vec3(((i+3)>>1)&1,(i>>1)&1,i&1)-1.),x=i<4||i>8?p:i<8?p+k*STEP:p+n*.0025;float d=body(x);if(i==0||i>3)rel=relief(x);d-=rel;
  if(i<4){p-=m*clamp(d,-.014,.014)*.92;at=what;}else if(i<8){g+=k*d;if(i==7)n=normalize(g+m*1e-6);}else if(i==8)dip=clamp((d-.0025)/.0012,-1.,1.);}
 float s=0.,w=1.;for(int i=0;i<6*int(misc.w);i++){float h=.004*exp2(float(i)),d=9.;for(int j=R.z;j<R.z+R.w;j++)d=min(d,lump(p+n*h,j));s+=w*max(0.,h-d)/h;w*=.8;}float ao=clamp(1.-.4*s,0.,1.);
 if(misc.x>.5){o=vec4(n*.5+.5,ao*(.80+.20*clamp(1.+dip,0.,1.)));return;}
 vec3 c,a=vec3(abs(p.x),p.yz),sd=Mt[7].xyz;float gl=.25,cut=1.,gore=Mt[7].w,wet=0.,old=0.;vec2 u=hurt(p);what=at;
 paint(p,a,n,ao,dip,sd,gore,u,c,gl,cut,wet,old);
 // Wounds, over all of it; then the blood: fresh is dark and wet, old is brown and dull.
 if(u.x>-1.5&&SOFT){float k=edge(-1.1,-.05,u.x);c=mix(c,c*vec3(.70,.44,.46),.8*k*SKIN);wet=max(wet,(1.-SKIN)*gore*edge(-.6,-.3,u.x+.3*sl(p*40.)));float i=edge(-.02,.05,u.x);
  vec3 f=mix(vec3(.36,.075,.06),vec3(.52,.17,.12),edge(-.2,.5,sl(vec3(p.xy*70.,p.z*190.))));f=mix(f,vec3(.60,.46,.30),.45*edge(.44,.62,sl(p*95.+4.)));c=mix(c,mix(f,vec3(.12,.012,.012),edge(.25,.8,u.x)),i);gl=mix(gl,.80,i);wet*=1.-.8*i;old*=1.-i;}
 wet=clamp(max(wet,u.y*gore),0.,1.);old=clamp(old,0.,1.)*(1.-wet);float dry=edge(.34,.66,ns(p*21.+7.).y);
 c=mix(c,mix(c*.4,vec3(.215,.085,.06),.75),old*.9);c=mix(c,mix(vec3(.315,.018,.018),vec3(.20,.032,.026),dry)*(.86+.28*ns(p*60.).x)+c*c*.10*(1.-SKIN),wet*.96);gl=mix(gl,mix(.86,.5,dry)*mix(.62,1.,SKIN),wet);
 o=vec4(c,cut<.5?0.:.55+.45*clamp(gl,0.,1.));}`;
    const RBL_SKIN = `
const float STEP=.0005,SKIN=1.;const bool SOFT=true;
float hairline(vec3 p){float x=abs(p.x);return p.z-(1.736-.078*edge(.082,.028,p.y)-.075*edge(.012,-.06,p.y)-.02*edge(.045,.066,x)*edge(.04,.0,p.y))-(x>.0745&&p.z<1.69?1.:0.);}
// How much hair here: thin at its edge, where the locks show, and gone in patches.
float hair(vec3 p){return edge(-.003,.005,hairline(p)+.010*r[7]+.005*r[8]+.012*sl(p*30.))*edge(.0,.22,ns(p*19.+Mt[7].yzx).y-.86+Mt[0].w*.72+.1*r[7])*step(.01,Mt[0].w);}
float vein(){return edge(.90,.985,1.-abs(r[3])*1.4)+.55*edge(.92,.99,1.-abs(r[4])*1.4);}
float peel(vec3 p){return edge(.30,.40,sl(p*27.+Mt[7].zxy)*.72+sl(p*64.)*.42+.20*(Mt[1].w-.5));}
float relief(vec3 p){if(what>2.5&&what<3.5)return 0.;vec3 sd=Mt[7].xyz,a=vec3(abs(p.x),p.yz),W=vec3(0);
 for(int t=0;t<1+int(misc.w);t++){if(t==0){q[0]=p*18.+sd;q[1]=q[0]+31.7;q[2]=q[0]+71.3;}else{W=vec3(r[0],r[1],r[2]);vec3 d=p-vec3(.004,-.026,1.70);float b=atan(d.x,d.y),e=length(d.xy);
   q[0]=p*24.+sd;q[1]=p*57.;q[2]=p*430.;q[3]=p*17.+sd+W*.5;q[4]=q[3]*2.2+3.;q[5]=I==0?vec3(p.xy*16.,p.z*92.)+.7*W:vec3(p.xy*9.,p.z*64.)+.3*W;q[6]=p*vec3(38.,38.,30.)+W;q[7]=vec3(b*13.,e*11.,p.z*8.)+W*vec3(1.1,.55,.55);q[8]=vec3(b*60.,e*16.,p.z*14.)+W*vec3(5.,.9,1.);}many(9);}
 if(what>.5&&what<1.5)return -.0024*pow(abs(cos(3.14159*p.x/.0079)),10.)+.00025*r[1];
 vec2 u=hurt(p);float m=I==0?hair(p):0.,h=.0019*r[0]+.0009*r[1]+.00016*r[2]+.0006*vein()-.0006*pow(1.-abs(r[6]),7.);
 if(I==0){h-=.0013*pow(1.-abs(r[5]),6.)*edge(1.683,1.698,p.z)*edge(1.75,1.722,p.z)*step(.02,p.y);
  vec3 c=a-vec3(.049,.064,1.665);h-=.0007*edge(.034,.006,length(c))*pow(abs(cos(atan(c.z,c.y+c.x)*7.)),5.)*step(.047,a.x);
  h-=.0026*bump(seg(a,vec3(.0165,.095,1.632),vec3(.038,.073,1.592)),.0036)+.0016*bump(length((a-vec3(.0315,.078,1.665))*vec3(.85,1.,1.))-.0215,.0026)*step(a.z,1.66);h=mix(h,.0040+.0040*r[7]+.0024*r[8],m);}
 else if(I==1){h-=.0010*pow(1.-abs(r[5]),6.)*edge(1.45,1.5,p.z);h+=.0022*sin(p.z*190.+3.*r[0])*edge(1.43,1.39,p.z)*edge(.02,.05,a.x);}
 return h-.0010*peel(p)*(1.-m)+step(-.6,u.x)*(-.0065*edge(0.,.45,u.x)+.0012*bump(u.x+.03,.07)+.0012*r[1]*edge(.0,.2,u.x));}
void paint(vec3 p,vec3 a,vec3 n,float ao,float dip,vec3 sd,float gore,vec2 u,out vec3 c,inout float gl,inout float cut,inout float wet,inout float old){float rot=Mt[1].w,at=what,v=min(1.,vein()),front=step(.0,p.y);
 c=mix(Mt[0].rgb,Mt[1].rgb,edge(.40,.62,ns(p*15.+sd).y));c=mix(c,vec3(.45,.30,.33),(.30+.35*rot)*edge(.50,.66,ns(p*10.+9.+sd).y));c=mix(c,vec3(.60,.55,.36),.3*edge(.54,.68,ns(p*19.+3.+sd).y));
 c=mix(c,vec3(.34,.31,.41),.5*v);c*=.92+.16*ns(p*330.).x;float pl=peel(p);c=mix(c,mix(vec3(.40,.20,.16),vec3(.23,.12,.10),edge(.45,.6,ns(p*60.).y)),.65*pl);gl=.30-.1*pl;
 vec3 e=a-vec3(.0315,.080,1.6645);c=mix(c,c*vec3(.34,.22,.26),.9*exp(-dot(e,e)/.00040));c*=mix(vec3(.58,.46,.43),vec3(1),edge(.15,.85,ao));c*=1.-.25*max(0.,-dip);
 if(at>.5&&at<1.5){float k=pow(abs(cos(3.14159*p.x/.0079)),8.);c=mix(vec3(.80,.73,.54),vec3(.44,.30,.16),.7*edge(.40,.66,ns(p*vec3(80.,80.,36.)).y)+.3*k);c*=1.-.6*k;gl=.72;old=.5*edge(.48,.62,ns(p*70.).y);wet=.55*gore*edge(.35,.6,sl(p*120.))*k;return;}
 if(at>1.5&&at<2.5){c=vec3(.17,.035,.035)*(.6+.8*ns(p*130.).x);gl=.80;return;}
 if(at>2.5&&at<3.5){vec3 d=normalize(a-vec3(.0312,.0705,1.6632));float t=length(d.xz-vec2(-.05,.0));c=mix(vec3(.76,.72,.60),vec3(.60,.24,.20),.65*edge(.80,.97,1.-abs(sl(p*210.)))*edge(.45,.8,t));c=mix(mix(vec3(.60,.67,.66),vec3(.74,.77,.72),ns(p*500.).x),c,edge(.42,.48,t));c=mix(c,vec3(.30,.33,.35),.75*edge(.055,.0,abs(t-.45)));c=mix(vec3(.17,.18,.19),c,edge(.13,.19,t));c*=edge(.0,.5,ao);gl=.97;return;}
 if(at>3.5){c=mix(c,vec3(.36,.20,.20),.7)*(.75+.5*ns(vec3(p.x*420.,p.yz*60.)).x);gl=.38;}
 if(I==0){float k=hair(p);c=mix(c,Mt[2].rgb*(.62+.55*edge(-.5,.6,r[8])+.25*r[7]),k);gl=mix(gl,.34,k);c=mix(c,Mt[2].rgb*1.6,.24*edge(.40,.66,ns(p*430.).x)*edge(1.628,1.60,p.z)*edge(1.54,1.555,p.z)*edge(.0,.03,p.y)*step(.35,Mt[0].w));wet+=gore*k*edge(.50,.58,ns(p*17.+sd.zxy).y)*.8;}
 if(I>3&&I<10||I>11&&I<18){float t=dot(p-vec3(sign(p.x)*.553,.008,1.032),vec3(sign(p.x)*.6838,.1193,-.7198));c=mix(c,vec3(.20,.15,.12),.6*edge(.10,.19,t)*edge(.35,.55,ns(p*50.).y));wet+=gore*edge(.0,.10,sl(p*21.+sd)*.5+sl(p*60.)*.25+1.6*edge(.05,.17,t)-.62);}
 if(I==3||I==11){wet+=gore*edge(.0,.08,sl(p*vec3(19.,19.,11.)+sd)*.6+sl(p*52.)*.25-.36+.5*edge(1.12,1.04,p.z));old+=gore*edge(.0,.1,sl(p*14.+sd.yzx)-.30);}
 // Round the mouth, down the chin and the throat.
 vec3 m=p-vec3(.004,.082,1.592);float d=length(m*vec3(1.,.55,1.05));wet+=gore*edge(.0025,-.0025,d-.027-.013*sl(p*34.+sd)-.006*sl(p*85.))*front*step(.35,abs(sl(p*vec3(150.,150.,60.)))+edge(.034,.022,d));
 if(p.z<1.582)wet+=gore*front*runs(p.x+.0015*sl(p*30.),1.582-p.z,.0105,.20,90)*edge(.034,.030,abs(m.x));wet+=.9*gore*drops(p,95.,.12)*edge(.11,.03,d);old+=.8*gore*drops(p+3.,60.,.08)*edge(.16,.05,d);}`;
    const RBL_CLOTH = `
const float STEP=.0013,SKIN=0.;const bool SOFT=true;
// Cloth hangs in soft tubes that run along x, meander and fade: a pair of noises each.
#define TUBE(i,x,along,round,bend,off) {vec3 z=p+W*bend+off;z=z*round+(x)*dot(z,x)*(along-round)+sd;q[i]=z;q[i+1]=z*1.7+11.;}
float tube(int i){return pow(1.-min(1.,abs(r[i])*1.5),3.)*.62+pow(1.-min(1.,abs(r[i+1])*1.5),3.)*.38-.3;}
float slack(vec3 p){vec3 sd=vec3(3.1,7.7,1.3),W=vec3(0);float t=(abs(p.x)-.178)/.375;for(int k=0;k<1+int(misc.w);k++){if(k==0){q[0]=p*7.+sd;q[1]=q[0]+31.7;q[2]=q[0]+71.3;}else{W=vec3(r[0],r[1],r[2]);
  if(I==18){TUBE(0,vec3(0,0,1),4.2,13.,.045,0.)vec3 x=normalize(vec3(sign(p.x)*.75,0,1.));TUBE(2,x,5.,17.,.03,7.)TUBE(4,vec3(1,0,0),4.,19.,.035,3.)}else TUBE(0,A.xyz,24.,8.,.03,0.)q[6]=p*48.;}many(7);}
 if(I==30)return what<1.5?.0004*r[6]:.0012*r[6];if(I==18){float k=edge(1.18,.9,p.z);return .0105*tube(0)*(.5+.8*k)+.0065*tube(2)*(1.-k)+.0060*tube(4)*bump(p.z-1.1,.07)+.0007*r[6];}
 return .0080*tube(0)*(.5+.9*bump(t-.56,.15)+.7*bump(t-.02,.13)+.5*edge(.8,1.,t))+.0007*r[6];}
vec3 button(vec3 p){return vec3(p.x-.004,0.,mod(p.z-.02,.088)-.044);}
float relief(vec3 p){float h=slack(p);vec2 u=hurt(p);
 if(I==18&&p.y>.03){float x=abs(p.x-.004),t=length(button(p));h+=.0011*edge(.0165,.0155,x)-.0007*bump(x-.0125,.0011)+.0016*edge(.0062,.0052,t)-.0012*edge(.0011,.0007,abs(t-.0022));vec3 k=p-vec3(.078,0.,1.335);float d=max(abs(k.x)-.038,abs(k.z)-.044+.012*abs(k.x)/.038);h+=.0009*edge(.0008,-.0008,d)-.0006*bump(d+.004,.001);}
 if(I>18&&I<23){float t=(abs(p.x)-.178)/.375;h+=.0010*edge(.952,.958,t)-.0006*bump(t-.965,.004);}
 return h+step(-.4,u.x)*(-.007*edge(.0,.22,u.x)+.0016*bump(u.x+.02,.05));}
void paint(vec3 p,vec3 a,vec3 n,float ao,float dip,vec3 sd,float gore,vec2 u,out vec3 c,inout float gl,inout float cut,inout float wet,inout float old){float t=I==18||I==30?0.:(a.x-.178)/.375,x=p.x-.004,front=edge(-.02,.06,p.y);c=Mt[3].rgb;gl=.08;
 if(I==30&&what<1.5){c=mix(Mt[14].rgb,Mt[14].rgb*.45+vec3(.16,.15,.13),.55*edge(.42,.5,abs(fract((p.z+p.x*.8)*31.)-.5)*2.));gl=.30;if(Mt[14].w<.5)cut=0.;}
 else{float v=I==18?(p.y>0.?p.x:p.x+.006):dot(p,normalize(cross(A.xyz,vec3(0,1,0)))),y=I==18?p.z:dot(p,A.xyz);if(Mt[3].w>.5&&Mt[3].w<1.5)c=mix(c,Mt[4].rgb,.8*edge(.62,.72,abs(fract(v*82.)-.5)*2.));if(Mt[3].w>1.5){float i=edge(.45,.5,abs(fract(v*17.)-.5)*2.),j=edge(.45,.5,abs(fract(y*17.)-.5)*2.);c=mix(c,Mt[4].rgb,.5*(i+j))*(1.-.25*i*j);}
  if(I==18&&p.y>.03&&p.z<1.41&&length(button(p))<.0056){c=vec3(.72,.69,.62);gl=.45;}
  float z=p.z-Mt[15].x;if(I==18&&(p.y>.02&&z>0.&&abs(x)<z*.60+.004*sl(p*60.)||p.z<.905+.030*sl(vec3(p.xy*22.,2.))+.012*sl(p*70.)))cut=0.;if(I>18&&I<23&&t>(p.x>0.?Mt[4].w:Mt[6].w)+.045*sl(p*34.+sd)+.02*sl(p*90.))cut=0.;if(I==30&&Mt[15].y>.5)cut=0.;}
 // Grime and sweat; what he had for lunch, down the front; splashes.
 c=mix(c,c*vec3(.55,.47,.36),clamp(.8*edge(.44,.66,ns(p*9.+sd).y)+.45*max(0.,-dip)+.35*edge(.62,.38,ao),0.,1.));c*=.90+.12*ns(p*420.).x;
 if(I==18||I==30){float d=length((p.xz-vec2(.008,1.385))/vec2(.078,.115))*.09-.09+.036*sl(p*11.+sd)+.017*sl(p*26.)+.007*sl(p*70.);wet+=gore*front*edge(.004,-.003,d)*(.80+.3*edge(-.006,.0,d));wet+=gore*front*runs(p.x+.002*sl(p*24.),1.335-p.z+.05*sl(vec3(p.x*30.,2.,0.)),.0165,.40,91)*edge(.078,.07,abs(p.x));}
 else wet+=gore*edge(.0,.05,sl(p*10.+sd)*.6+sl(p*28.)*.25-.42+.4*edge(.5,1.,t));old+=gore*(drops(p+sd,40.,.12)*.9+.8*edge(.0,.04,sl(p*8.+sd.zxy)*.7+sl(p*25.)*.22-.46));wet+=gore*drops(p+sd*2.,92.,.09)*.9;}`;
    const RBL_LEGS = `
const float STEP=.0013,SKIN=0.;const bool SOFT=true;
#define TUBE(i,x,along,round,bend,off) {vec3 z=p+W*bend+off;z=z*round+(x)*dot(z,x)*(along-round)+sd;q[i]=z;q[i+1]=z*1.7+11.;}
float tube(int i){return pow(1.-min(1.,abs(r[i])*1.5),3.)*.62+pow(1.-min(1.,abs(r[i+1])*1.5),3.)*.38-.3;}
float relief(vec3 p){vec3 sd=vec3(3.1,7.7,1.3),W=vec3(0);float knee=bump(p.z-.49,.13);for(int k=0;k<1+int(misc.w);k++){if(k==0){q[0]=p*7.+sd;q[1]=q[0]+31.7;q[2]=q[0]+71.3;}else{W=vec3(r[0],r[1],r[2]);float al=mix(7.,21.,max(knee,edge(.24,.08,p.z)));TUBE(0,vec3(0,0,1),al,8.5,.035,0.)q[2]=p*42.;}many(3);}
 float x=abs(p.x)-mix(.118,.09,edge(.1,.92,p.z)),h=.0090*tube(0)*(.45+.9*bump(p.z-.49,.10)+1.2*edge(.24,.07,p.z)+.6*edge(.72,.86,p.z))+.0008*r[2];vec2 u=hurt(p);
 return h+.0012*bump(x,.0035)*step(0.,p.y)*(1.-Mt[5].w)*edge(.1,.25,p.z)-.0011*Mt[5].w*bump(p.y+.004,.0016)*step(0.,x)+step(-.4,u.x)*(-.007*edge(.0,.22,u.x)+.0016*bump(u.x+.02,.05));}
void paint(vec3 p,vec3 a,vec3 n,float ao,float dip,vec3 sd,float gore,vec2 u,out vec3 c,inout float gl,inout float cut,inout float wet,inout float old){float k=ns(p*vec3(300.,300.,40.)).x,front=step(0.,p.y);c=Mt[5].rgb;gl=.07;
 if(Mt[5].w>.5){c*=.72+.5*k;c=mix(c,c*1.55+.05,.55*edge(.35,.65,ns(p*6.).y+.35*bump(p.z-.52,.12)*front-.12));}else c*=.92+.14*k;
 c=mix(c,vec3(.36,.30,.23),.62*edge(.42,.66,ns(p*8.+sd).y+.42*edge(.3,.03,p.z)+.22*bump(p.z-.47,.06)*front-.08));c*=1.-.35*max(0.,-dip);old+=gore*(drops(p+sd,30.,.12)+.8*edge(.0,.05,sl(p*7.+sd*1.7)*.7+sl(p*22.)*.25-.40));
 wet+=gore*front*runs(p.x+.002*sl(p*20.),.90-p.z,.021,.42,92)*step(.5,ns(vec3(p.x*14.,0.,0.)+sd).x)+gore*drops(p+sd*2.,80.,.06);if(p.z<.052+.020*sl(vec3(p.xy*30.,1.)+sd)+.010*sl(p*80.))cut=0.;}`;
    const RBL_HIDE = `
const float STEP=.0008,SKIN=0.;const bool SOFT=false;
float relief(vec3 p){q[0]=p*36.;q[1]=vec3(p.x*14.,p.y*70.,p.z*20.);q[2]=p*vec3(30.,90.,90.);many(3);float x=abs(p.x)-.124,h=.0009*r[0]-.0022*bump(p.z-.0185,.0022)-.0012*pow(1.-abs(r[1]),5.)*bump(p.y-.075,.03);if(p.z>.05&&p.y>.03&&p.y<.11)h+=.0021*edge(.0024,.0014,abs(mod(p.y+abs(x)*.35,.016)-.008))*edge(.022,.018,abs(x));return h;}
void paint(vec3 p,vec3 a,vec3 n,float ao,float dip,vec3 sd,float gore,vec2 u,out vec3 c,inout float gl,inout float cut,inout float wet,inout float old){float k=ns(p*20.+sd).y;c=Mt[6].rgb;gl=.50;if(p.z<.017){c=vec3(.15,.13,.12);gl=.2;}
 c=mix(c,vec3(.40,.34,.27),.6*edge(.44,.66,k+.25*edge(.09,.0,p.z)));gl*=1.-.7*edge(.47,.62,k);c=mix(c,c*2.+.04,.35*edge(.72,.9,1.-abs(r[2]))*edge(.1,.17,p.y));old+=gore*drops(p+sd,45.,.16);}`;
    const RBL_SRC = {
        ...Object.fromEntries([['skin', RBL_SKIN], ['cloth', RBL_CLOTH], ['legs', RBL_LEGS], ['hide', RBL_HIDE]].map(([k, f]) => [k, [RGL_HEAD + `uniform highp sampler2D tLump;layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec2 g;layout(location=3) in vec2 u;out vec3 P,N;flat out ivec4 R;flat out vec4 A;flat out int I;
void main(){P=p;N=n;I=int(g.x+.5);R=ivec4(texelFetch(tLump,ivec2(0,I),0)+.5);A=texelFetch(tLump,ivec2(1,I),0);gl_Position=vec4(u*2.-1.,-g.y*.4,1);}`, RBL_LUMP + f + RBL_MAIN]])),
        fill: [RGL_HEAD + 'layout(location=0) in vec3 p;void main(){gl_Position=vec4(p.xy,0,1);}', `uniform highp sampler2D tSheet;
void main(){ivec2 z=textureSize(tSheet,0),q=ivec2(gl_FragCoord.xy);o=texelFetch(tSheet,q,0);if(o!=vec4(0))return;float b=99.;for(int j=-4;j<5;j++)for(int i=-4;i<5;i++){float d=float(i*i+j*j);if(d>=b)continue;vec4 c=texelFetch(tSheet,clamp(q+ivec2(i,j),ivec2(0),z-1),0);if(c!=vec4(0)){b=d;o=c;}}}`],
        body: [RGL_HEAD + `uniform highp sampler2D tPose;uniform int row;layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec4 s;layout(location=3) in vec2 u;out vec3 P,X,Y,Z;out vec2 U;flat out vec4 V,L0,L1,Fl;
void main(){int r=row+gl_InstanceID,a=int(s.x)*3,b=int(s.y)*3;vec4 x=mix(texelFetch(tPose,ivec2(b,r),0),texelFetch(tPose,ivec2(a,r),0),s.z),y=mix(texelFetch(tPose,ivec2(b+1,r),0),texelFetch(tPose,ivec2(a+1,r),0),s.z),z=mix(texelFetch(tPose,ivec2(b+2,r),0),texelFetch(tPose,ivec2(a+2,r),0),s.z);
 X=x.xyz;Y=y.xyz;Z=z.xyz;P=vec3(dot(x,vec4(p,1)),dot(y,vec4(p,1)),dot(z,vec4(p,1)));U=u;V=texelFetch(tPose,ivec2(54,r),0);L0=texelFetch(tPose,ivec2(55,r),0);L1=texelFetch(tPose,ivec2(56,r),0);Fl=texelFetch(tPose,ivec2(57,r),0);gl_Position=M*vec4(P,1);}`,
            `uniform highp sampler2DArray tBody;in vec3 P,X,Y,Z;in vec2 U;flat in vec4 V,L0,L1,Fl;
void main(){vec4 a=texture(tBody,vec3(U,V.w*2.)),b=texture(tBody,vec3(U,V.w*2.+1.));float k=clamp((a.a-.4)/max(fwidth(a.a),.02)+.5,0.,1.);if(k<.1)discard;
 vec3 n=b.xyz*2.-1.;n=normalize(vec3(dot(X,n),dot(Y,n),dot(Z,n)));float ao=b.a,gl=clamp((a.a-.55)/.45,0.,1.),dist=distance(eye.xyz,P);if(!gl_FrontFacing){n=-n;ao*=.35;}
 vec3 c=a.rgb*a.rgb,v=(eye.xyz-P)/dist;n=normalize(n-v*min(dot(n,v)-.04,0.));float nv=max(dot(n,v),0.),ro=mix(.72,.2,gl),r2=ro*ro*ro*ro,F=pow(1.-nv,5.);
 vec3 l=vec3(.062,.052,.072)*(.7+.5*n.z)+Fl.rgb*vec3(.34,.29,.25)*(.55-.45*n.z)*.7,sp=vec3(0);
 for(int s=0;s<2;s++){vec3 t=vec3(s==0?hall.x+.16:hall.x+hall.z-.16,P.y,4.43)-P;float d=length(t);vec3 e=(s==0?vec3(1.,.13,.40):vec3(.08,.55,1.))*.85/(1.+d*d*.09);l+=e*max(dot(n,t/d)*.8+.2,0.);sp+=e*F*ao*(.2+.8*gl)*max(dot(reflect(-v,n),t/d),0.);}
 l*=ao;for(int i=0;i<2;i++){vec4 L=i==0?L0:L1;vec3 t=L.xyz-P;float d2=dot(t,t);vec3 u=t*inversesqrt(d2);vec3 e=vec3(1.,.77,.52)*4.1*smoothstep(.16,.6,u.z)/(1.+d2*.13)*L.w*misc.w;float nl=dot(n,u);
  vec3 h=normalize(u+v);float nh=max(dot(n,h),0.),lh=max(dot(u,h),.05),D=nh*nh*(r2-1.)+1.;l+=e*smoothstep(-.18,1.,nl)*smoothstep(-.18,.25,nl)*mix(ao,1.,.35);sp+=e*max(nl,0.)*r2/(D*D)*.04/(4.*lh*lh*(ro*ro+.5))*ao;}
 vec3 f=flash.xyz-P;float d2=dot(f,f);l+=vec3(1.,.66,.32)*flash.w*(max(dot(n,f*inversesqrt(d2)),0.)*.8+.2)/(1.+d2*.55);
 o=vec4(fin(haze(c*l+sp*mix(.3,1.,gl),dist)),k);}`],
        shade: [RGL_HEAD + `uniform highp sampler2D tPose;layout(location=0) in vec3 p;layout(location=2) in vec4 s;flat out vec4 C;
void main(){int r=gl_InstanceID>>2,j=gl_InstanceID&3,a=int(s.x)*3,b=int(s.y)*3;vec4 q=vec4(p,1),L=texelFetch(tPose,ivec2(55,r),0);vec3 P;for(int i=0;i<3;i++)P[i]=dot(mix(texelFetch(tPose,ivec2(b+i,r),0),texelFetch(tPose,ivec2(a+i,r),0),s.z),q);
 float t=float(j)*1.5708+.6;L.xy+=vec2(cos(t),sin(t))*.17;vec2 g=L.xy+(P.xy-L.xy)*L.z/max(L.z-P.z,.4);C=vec4(j==0,j==1,j==2,j==3)*min(1.,L.w*1.1);gl_Position=vec4((g-hall.xy)/hall.zw*2.-1.,0,1);}`, 'flat in vec4 C;void main(){o=C;}'],
        floor: [RGL_HEAD + 'layout(location=0) in vec3 p;out vec2 Q;void main(){Q=p.xy*.5+.5;gl_Position=M*vec4(hall.xy+Q*hall.zw,.004,1);}', `uniform sampler2D tShade;in vec2 Q;void main(){float s=0.;vec2 z=1./vec2(textureSize(tShade,0));for(int i=0;i<5;i++){float a=float(i)*2.513;s+=dot(texture(tShade,Q+(i==0?vec2(0):vec2(cos(a),sin(a))*1.6)*z),vec4(.25));}o=vec4(0,0,0,.72*s/5.);}`]
    };
    const RBL_ROWS = 32, RBL_WIDE = 58, RBL_FLOOR = 1024;
    // The skins. ink: tone, blotches, hair, shirt, its second colour, trousers, shoes, tie; with: hair, how far gone, shirt's pattern, right sleeve, left
    // sleeve, denim, blood, a tie, how low the collar opens, no collar; cuts: wounds, [x, y, z, size].
    const RB_SKINS = [
        { seed: 3, ink: ['#ADA48E', '#8B8F7C', '#2B211B', '#C3C6CB', '#7F96B8', '#3B3E48', '#231D1A', '#6B1F2A'], with: { hair: 0.9, rot: 0.5, pattern: 1, right: 1.1, left: 0.62, gore: 1, tie: 1, open: 1.36 }, cuts: [[0.05, 0.062, 1.612, 0.017], [-0.028, 0.075, 1.715, 0.012], [0.12, 0.09, 1.30, 0.036], [-0.16, -0.01, 1.47, 0.04], [-0.07, 0.11, 1.08, 0.045]] }
    ];
    Object.assign(RGL_SRC, RBL_SRC); RGL_UNITS.push('tLump', 'tLattice', 'tPose', 'tSheet', 'tBody', 'tShade', 'tNoise');

    const rblUnit = n => RGL_UNITS.indexOf(n);
    // A plain image: no mipmaps, no smoothing unless asked.
    function rblTex(G, unit, w, h, inner, soft) {
        const gl = G.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + rblUnit(unit)); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, inner, w, h);
        [[gl.TEXTURE_MIN_FILTER, soft ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, soft ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); return t;
    }
    // Everything a body needs, as steps to run one a frame: the mesh, then each skin painted in strips.
    function rblInit(G, skins = RB_SKINS) {
        const gl = G.gl, B = rbMake(), [W, H] = RB_SHEET, S = 16; G.body = B; B.ready = false; B.rows = new Float32Array(RBL_ROWS * RBL_WIDE * 4);
        const add = f => G.todo.push(f); B.step.forEach(add);
        add(() => {
            [['near', B.near], ['far', B.far]].forEach(([k, m]) => { rglMesh(G, 'body-' + k, m.v, [[0, 3], [1, 3], [2, 4], [3, 2]]); const q = G.mesh['body-' + k]; gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW); gl.bindVertexArray(null); q.count = m.i.length; });
            rglMesh(G, 'paint', B.bake, [[0, 3], [1, 3], [2, 2], [3, 2]]); pglMesh(G, 'whole', pglQuad(1, 1));
            const t = rbTable(B), n = 32, v = B.lattice, a = new Uint8Array(n * n * n * 4), at = (x, y, z) => v[(x & 31) + n * ((y & 31) + n * z)];
            rblTex(G, 'tLump', 4, t.length / 16, gl.RGBA32F); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 4, t.length / 16, gl.RGBA, gl.FLOAT, t);
            for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a.set([at(x, y, z), at(x + 1, y, z), at(x, y + 1, z), at(x + 1, y + 1, z)], 4 * (x + n * (y + n * z)));
            rblTex(G, 'tLattice', n, n * n, gl.RGBA8); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n * n, gl.RGBA, gl.UNSIGNED_BYTE, a);
            // Smooth noise to colour with, 4 texels a cell, 16 cells before it repeats: one, many on top of each other, slopes.
            const N = 64, V = new Float32Array(N * N * N), O = new Float32Array(N * N * N), S5 = t => t * t * t * (t * (t * 6 - 15) + 10), out = new Uint8Array(N * N * N * 4), id = (x, y, z) => (x & 63) + N * ((y & 63) + N * (z & 63)), L16 = (x, y, z) => v[(x & 15) + n * ((y & 15) + n * (z & 15))] / 255;
            for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x >> 2, Y = y >> 2, Z = z >> 2, a = (x & 3) / 4, b = (y & 3) / 4, c = (z & 3) / 4, u = S5(a), w = S5(b), h = S5(c); let s = 0, t = 0; for (let j = 0; j < 8; j++) { const i = j & 1, k = (j >> 1) & 1, l = j >> 2, m = (i ? u : 1 - u) * (k ? w : 1 - w) * (l ? h : 1 - h); s += m * L16(X + i, Y + k, Z + l); t += m * ((L16(X + i + 5, Y + k, Z + l + 3) * 2 - 1) * (a - i) + (L16(X + i, Y + k + 7, Z + l + 9) * 2 - 1) * (b - k) + (L16(X + i + 11, Y + k + 2, Z + l) * 2 - 1) * (c - l)); } V[id(x, y, z)] = s; O[id(x, y, z)] = t; }
            for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const f = [[1, 0.5], [2, 0.27], [4, 0.15], [8, 0.08]].reduce((s, [k, a]) => s + a * V[id(x * k, y * k, z * k)], 0); out.set([255 * V[id(x, y, z)], 255 * f, 127.5 + 127.5 * Math.max(-1, Math.min(1, O[id(x, y, z)] * 1.6)), 255], 4 * id(x, y, z)); }
            gl.activeTexture(gl.TEXTURE0 + rblUnit('tNoise')); gl.bindTexture(gl.TEXTURE_3D, gl.createTexture()); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, N, N, N); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, N, N, N, gl.RGBA, gl.UNSIGNED_BYTE, out); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            rblTex(G, 'tPose', RBL_WIDE, RBL_ROWS, gl.RGBA32F); B.sheet = rblTex(G, 'tSheet', W, H, gl.RGBA8);
            gl.activeTexture(gl.TEXTURE0 + rblUnit('tBody')); B.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, B.tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 7, gl.RGBA8, W, H, skins.length * 2);
            [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v)); if (G.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
            B.shadeTex = rblTex(G, 'tShade', RBL_FLOOR, RBL_FLOOR, gl.RGBA8, true);
            const fbo = (t, layer, depth) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (layer === undefined) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, layer); if (depth) { const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); return f; };
            B.fSheet = fbo(B.sheet, undefined, true); B.fShade = fbo(B.shadeTex); B.fLayer = skins.flatMap((_, i) => [fbo(B.tex, i * 2), fbo(B.tex, i * 2 + 1)]);
        });
        const begin = (f, skin, pass) => {
            const D = G.data, put = (i, v) => D.set(v, 16 + i * 4); D.fill(0); const r = ppRandom(skin.seed * 101), q = skin.with, w = [q.hair, q.rot, 0, q.pattern || 0, q.right, q.denim || 0, q.left, q.tie || 0], ink = (i, j) => put(34 + i, [...[1, 3, 5].map(k => parseInt(skin.ink[j].slice(k, k + 2), 16) / 255), w[j]]);
            for (let i = 0; i < 7; i++) ink(i, i); ink(14, 7); put(41, [9 * r(), 9 * r(), 9 * r(), q.gore]); skin.cuts.slice(0, 6).forEach((c, i) => put(42 + i, c)); put(49, [q.open, q.bare || 0, 0, 0]); put(9, [pass, Math.min(6, skin.cuts.length), 10, 1]);
            gl.bindBuffer(gl.UNIFORM_BUFFER, G.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, D); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, G.ubo);
            gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true); gl.depthMask(true);
        }, end = () => { gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); };
        skins.forEach((skin, i) => [0, 1].forEach(pass => {
            for (let s = 0; s < S; s++) add(() => {
                begin(B.fSheet, skin, pass); gl.scissor(0, s * H / S, W, H / S); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
                gl.bindVertexArray(G.mesh.paint.vao); ['skin', 'cloth', 'legs', 'hide'].forEach((k, j) => { gl.useProgram(G.prog[k].p); gl.drawArrays(gl.TRIANGLES, ...B.parts[j]); }); end();
            });
            add(() => { begin(B.fLayer[i * 2 + pass], skin, pass); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST); gl.useProgram(G.prog.fill.p); gl.bindVertexArray(G.mesh.whole.vao); gl.drawArrays(gl.TRIANGLES, 0, 6); end(); });
        }));
        add(() => { gl.activeTexture(gl.TEXTURE0 + rblUnit('tBody')); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.deleteBuffer(G.mesh.paint.vbo); B.bake = null; B.ready = true; });
    }
    // The bodies, after the hall is drawn (its depth is still there). list: [{ o: rows of bones, d: how far off }], nearest first; the frame block is the hall's.
    function rblDraw(G, bodies, cw, ch) {
        const B = G.body, gl = G.gl, n = Math.min(bodies, RBL_ROWS), use = (p, m) => { gl.useProgram(G.prog[p].p); gl.bindVertexArray(G.mesh[m].vao); }; if (!B || !B.ready || !n) return;
        gl.activeTexture(gl.TEXTURE0 + rblUnit('tPose')); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RBL_WIDE, n, gl.RGBA, gl.FLOAT, B.rows.subarray(0, n * RBL_WIDE * 4));
        // Their shadows, from above, a channel a lamp's edge.
        gl.bindFramebuffer(gl.FRAMEBUFFER, B.fShade); gl.viewport(0, 0, RBL_FLOOR, RBL_FLOOR); gl.disable(gl.DEPTH_TEST); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
        use('shade', 'body-far'); gl.drawElementsInstanced(gl.TRIANGLES, G.mesh['body-far'].count, gl.UNSIGNED_SHORT, 0, n * 4); gl.blendEquation(gl.FUNC_ADD);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); gl.enable(gl.DEPTH_TEST); gl.colorMask(true, true, true, false); gl.depthMask(false); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -1); use('floor', 'whole'); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); const p = G.prog.body; if (p.row === undefined) p.row = gl.getUniformLocation(p.p, 'row');
        [['body-near', 0, B.split], ['body-far', B.split, n]].forEach(([m, a, b]) => { if (b <= a) return; use('body', m); gl.uniform1i(p.row, a); gl.drawElementsInstanced(gl.TRIANGLES, G.mesh[m].count, gl.UNSIGNED_SHORT, 0, b - a); });
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(null);
    }
