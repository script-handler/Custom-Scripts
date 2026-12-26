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
    // Gear, on a sheet of its own: helmet 31, vest 32–34 (front, back, sides and straps), shoulder guards 35–36, knees and shins 37–38, belt 39, visor 40.
    const RB_ALONG = [[0.7001, -0.0348, -0.7132], [0.6838, 0.1193, -0.7198]], RB_LAYER = g => (g < 18 ? 0 : g < 23 || g === 30 ? 1 : g < 28 ? 2 : g < 30 ? 3 : 4), RB_SOLID = g => (g === 30 ? 4 : g > 30 ? (g === 33 || g === 34 ? 32 : g) : RB_LAYER(g));
    const RB_TWIN = g => (g > 1 && g < 10 ? g + 8 : g === 19 || g === 20 || g === 24 || g === 25 ? g + 2 : g === 28 || g === 35 || g === 37 ? g + 1 : g);
    const RB_PART = [[1500], [640], [440, 0], [600, 1], [800, 1], [800, 1], [800, 1], [800, 1], [800, 1], [800, 1]], RB_SHEET = [2048, 1024];
    [2, 3, 4, 5, 6, 7, 8, 9].forEach(g => { RB_PART[RB_TWIN(g)] = [RB_PART[g][0], RB_PART[g][1], 1]; });
    Object.assign(RB_PART, { 18: [430], 19: [430, 0], 20: [430, 1], 21: [430, 0, 1], 22: [430, 1, 1], 23: [380], 24: [380], 25: [380], 26: [380], 27: [380], 28: [460], 29: [460], 30: [620], 31: [760], 32: [760], 33: [640], 34: [520], 35: [520, 0], 36: [520, 0, 1], 37: [460], 38: [460], 39: [520], 40: [760] });

    // ── The lumps ─────────────────────────────────────────────────────
    // { b: bone, g: part, a, r: one end and its radius, c, s: the other, k: how softly it joins what came before, n, f: flattened to f along n,
    // cut: taken away, fine: too small for the mesh, only painted, m: what of (skin: 1 teeth, 2 the mouth, 3 eyes, 4 lips; shirt: 1 tie, 2 collar;
    // gear: 1 nylon, 2 webbing, 3 hard plastic, 4 the helmet's paint, 5 rubber, 6 metal) }. f 2: a rounded box, c its half sizes, turned to n, bent back by s.
    // The ways to put them down: one; two: it and its mirror image on the left, of the part twin(g); box and both: the same for a rounded box.
    function rbClay(twin) {
        const P = [], mir = v => [-v[0], v[1], v[2]], left = b => (b > 5 ? b + 3 : b);
        const one = (b, g, a, r, c, s, k, o = {}) => P.push({ b, g, a, r, c: c || a, s: s === undefined ? r : s, k, n: pcNorm(o.n || [0, 0, 1]), f: o.f || 1, cut: !!o.cut, fine: !!o.fine, m: o.m || 0 });
        const two = (b, g, a, r, c, s, k, o = {}) => { one(b, g, a, r, c, s, k, o); one(left(b), twin(g), mir(a), r, c && mir(c), s, k, o.n ? Object.assign({}, o, { n: mir(o.n) }) : o); };
        const box = (b, g, a, h, r, n, k, m, o = {}) => P.push({ b, g, a, r, c: h, s: o.bend || 0, k, n: pcNorm(n), f: 2, cut: !!o.cut, fine: false, m }), both = (b, g, a, h, r, n, k, m, o) => { box(b, g, a, h, r, n, k, m, o); box(left(b), twin(g), mir(a), h, r, mir(n), k, m, o); };
        return { P, mir, one, two, box, both };
    }
    function rbSculpt(grain) {
        const { P, mir, one, two, box, both } = rbClay(RB_TWIN), H = (x, y, z) => [x, y, 1.6 + z];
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
        two(chest, 18, [0, -0.066, 1.482], 0.036, [0.075, -0.056, 1.478], 0.036, 0.03);
        two(chest, 18, [0.04, -0.022, 1.412], 0.072, [0.158, -0.015, 1.412], 0.061, 0.05);
        two(chest, 18, [0.068, 0.054, 1.345], 0.056, [0.12, 0.033, 1.365], 0.05, 0.06);
        two(chest, 18, [0.07, -0.08, 1.38], 0.05, [0.06, -0.072, 1.27], 0.047, 0.06);
        two(belly, 18, [0.052, 0.0, 1.2], 0.11, [0.054, 0.004, 1.06], 0.106, 0.05);
        two(hips, 18, [0.054, 0.004, 1.06], 0.106, [0.072, -0.002, 0.93], 0.112, 0.05);
        two(arm, 19, [0.168, -0.013, 1.416], 0.064, [0.381, -0.022, 1.213], 0.049, 0.035);
        two(fore, 20, [0.381, -0.022, 1.213], 0.049, [0.56, 0.009, 1.024], 0.041, 0.02);
        const band = [[0, -0.094, 1.534], [0.05, -0.078, 1.532], [0.077, -0.032, 1.518], [0.072, 0.024, 1.488], [0.056, 0.074, 1.444]];
        const bend = t => { const i = Math.min(3, Math.floor(t)), u = t - i, [a, b, c, d] = [i ? band[i - 1] : mir(band[1]), band[i], band[i + 1], band[i + 2] || band[4]]; return b.map((v, k) => v + 0.5 * u * (c[k] - a[k] + u * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + u * (3 * (v - c[k]) + d[k] - a[k])))); };
        for (let t = 0; t < 4; t += 0.5) { const p = bend(t), q = bend(t + 0.5), r = Math.max(0, t - 2.5) * 0.004; two(chest, 30, p, 0.022 + r, q, 0.022 + r + 0.001, 0.012, { n: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 0.02, 0.028], f: 0.27, m: 2 }); }
        // The tie lies on the shirt: out(x, z) is where its front is, folds and all.
        const cloth = P.filter(q => q.g === 18), rows = cloth.map((_, i) => i * 16), C = new Float64Array(cloth.length * 16); cloth.forEach((q, i) => C.set(rbRow(q), i * 16));
        const out = (x, z) => Math.max(...[-0.018, 0, 0.018].map(e => { let y = 0.3; for (let t = 0; t < 30; t++) y -= rbField(C, rows, x + e, y, z); return y + rbSlack(grain, 18, x + e, y, z); })), on = (x, z, r) => [x, out(x, z) + r, z];
        one(chest, 30, on(-0.002, 1.394, 0.004), 0.0165, on(0.004, 1.366, 0.009), 0.0125, 0.004, { n: [0, 1, 0.35], f: 0.62, m: 1 });
        two(chest, 30, on(0.008, 1.392, 0.004), 0.0095, on(0.052, 1.452, 0.003), 0.0105, 0.003, { n: [0.25, 1, 0.5], f: 0.55, m: 1 });
        [[0.004, 1.37, 0.0135], [0.008, 1.32, 0.0185], [0.012, 1.26, 0.023], [0.016, 1.2, 0.0265], [0.022, 1.14, 0.03], [0.028, 1.08, 0.0335], [0.031, 1.035, 0.036], [0.034, 0.995, 0.004]].forEach(([x, z, r], i, l) => { if (i) { const [a, b, q] = l[i - 1]; one(i > 4 ? belly : chest, 30, on(a, b, 0.008), q, on(x, z, 0.008), r, 0.003, { n: [0, 1, 0], f: Math.min(0.5, 0.0062 / Math.max(q, r)), m: 1 }); } });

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
        rbGear(one, two, box, both);
        return P;
    }
    // What a dead riot officer still wears, over all of the above.
    function rbGear(one, two, box, both) {
        const { hips, belly, chest, head, arm, leg, shin } = RB;
        // Helmet: a shell that comes down over the ears, open at the face, a rubber edge.
        one(head, 31, [0, -0.024, 1.695], 0.114, [0, 0.014, 1.699], 0.1115, 0, { m: 4 });
        two(head, 31, [0.074, -0.022, 1.668], 0.045, [0.07, 0.002, 1.672], 0.042, 0.03, { m: 4 });
        one(head, 31, [0, -0.07, 1.658], 0.058, null, undefined, 0.04, { m: 4 });
        one(head, 31, [0, -0.022, 1.688], 0.0985, [0, 0.014, 1.69], 0.0975, 0.004, { cut: true, m: 5 });
        two(head, 31, [0.06, -0.02, 1.655], 0.0405, null, undefined, 0.01, { cut: true, m: 5 });
        box(head, 31, [0, 0.135, 1.6], [0.2, 0.108, 0.106], 0.012, [0, 1, 0.1], 0.004, 5, { cut: true });
        box(head, 31, [0, 0, 1.52], [0.3, 0.3, 0.112], 0.01, [0, 1, 0], 0.004, 5, { cut: true });
        const rim = [[0, 0.126, 1.709], [0.045, 0.115, 1.708], [0.083, 0.082, 1.704], [0.106, 0.036, 1.697]]; rim.forEach((p, i) => { if (i) two(head, 31, rim[i - 1], 0.0068, p, 0.0068, 0.003, { m: 5 }); });
        // What the visor turns on; a rail along the top.
        both(head, 31, [0.117, 0.004, 1.706], [0.02, 0.009, 0.02], 0.007, [1, 0, 0], 0.003, 6);
        box(head, 31, [0, 0.102, 1.768], [0.024, 0.012, 0.018], 0.004, [0, 1, 1.05], 0.003, 3);

        // Vest: plates before and behind, held by the sides and over the shoulders.
        box(chest, 32, [0, 0.124, 1.262], [0.142, 0.036, 0.15], 0.02, [0, 1, 0.03], 0, 1, { bend: 1.5 });
        box(chest, 32, [0, 0.112, 1.402], [0.102, 0.03, 0.062], 0.018, [0, 1, 0.24], 0.02, 1, { bend: 1.5 });
        box(chest, 33, [0, -0.132, 1.268], [0.15, 0.034, 0.158], 0.02, [0, -1, 0.02], 0.004, 1, { bend: 1.2 });
        box(chest, 33, [0, -0.12, 1.43], [0.108, 0.028, 0.055], 0.018, [0, -1, 0.2], 0.02, 1, { bend: 1.2 });
        both(chest, 34, [0.176, -0.004, 1.2], [0.125, 0.015, 0.078], 0.01, [1, 0, 0], 0.006, 2, { bend: 2.6 });
        [[0.078, 0.108, 1.44], [0.088, 0.055, 1.512], [0.094, -0.02, 1.543], [0.09, -0.085, 1.522], [0.082, -0.125, 1.462]].forEach((p, i, l) => { if (i) two(chest, 34, l[i - 1], 0.031, p, 0.031, 0.016, { n: [0.25, (p[1] + l[i - 1][1]) * 5, 1], f: 0.42, m: 1 }); });
        // On its front: three pouches with flaps, a radio and its aerial, a torch.
        [-0.082, 0, 0.082].forEach(x => { const y = 0.168 - 1.5 * x * x; box(belly, 32, [x, y, 1.182], [0.034, 0.02, 0.058], 0.007, [x * 1.5, 1, 0], 0.002, 1); box(belly, 32, [x, y + 0.004, 1.225], [0.036, 0.022, 0.022], 0.005, [x * 1.5, 1, 0], 0.0015, 2); });
        box(chest, 32, [-0.108, 0.148, 1.362], [0.024, 0.02, 0.05], 0.006, [-0.3, 1, 0.1], 0.002, 3); one(chest, 32, [-0.12, 0.14, 1.405], 0.0058, [-0.126, 0.118, 1.52], 0.0045, 0.002, { m: 5 });
        one(chest, 32, [0.114, 0.144, 1.33], 0.0105, [0.114, 0.148, 1.39], 0.011, 0.002, { m: 3 }); one(chest, 32, [0.114, 0.149, 1.392], 0.0135, [0.114, 0.15, 1.404], 0.0135, 0.001, { m: 6 });

        // Hard guards: shoulders, knees, shins.
        both(arm, 35, [0.257, -0.014, 1.412], [0.068, 0.017, 0.088], 0.012, [0.705, 0, 0.709], 0, 3, { bend: 5.2 });
        both(arm, 35, [0.292, -0.016, 1.366], [0.05, 0.016, 0.04], 0.012, [0.705, 0, 0.709], 0.004, 3, { bend: 5.6 });
        both(shin, 37, [0.113, 0.09, 0.492], [0.056, 0.018, 0.07], 0.014, [0, 1, 0.04], 0, 3, { bend: 5.5 });
        both(shin, 37, [0.115, 0.074, 0.3], [0.052, 0.014, 0.125], 0.011, [0, 1, -0.06], 0.006, 3, { bend: 6 });
        both(shin, 37, [0.115, 0.0, 0.4], [0.075, 0.009, 0.014], 0.005, [1, 0, 0], 0.002, 2, { bend: 5 });

        // A belt over the shirt, its buckle, two pouches; a holster low on the right leg.
        const ring = i => { const a = i / 20 * 6.2832; return [0.196 * Math.sin(a), 0.006 + 0.15 * Math.cos(a), 1.012 - 0.012 * Math.cos(a)]; };
        for (let i = 0; i < 20; i++) { const p = ring(i), q = ring(i + 1); one(hips, 39, p, 0.025, q, 0.025, 0.014, { n: [(p[0] + q[0]) / 0.196, (p[1] + q[1]) / 0.15, 0], f: 0.36, m: 2 }); }
        box(hips, 39, [0, 0.165, 1.0], [0.028, 0.007, 0.022], 0.004, [0, 1, 0], 0.001, 6); both(hips, 39, [0.135, 0.13, 1.005], [0.032, 0.022, 0.042], 0.007, [0.75, 1, 0], 0.002, 1); box(hips, 39, [-0.1, -0.158, 1.0], [0.045, 0.022, 0.04], 0.007, [-0.4, -1, 0], 0.002, 1);
        box(leg, 39, [0.196, 0.004, 0.785], [0.05, 0.02, 0.095], 0.011, [1, 0.05, 0.05], 0, 3, { bend: 1 }); box(leg, 39, [0.202, 0.012, 0.885], [0.024, 0.014, 0.034], 0.008, [1, 0, 0], 0.002, 5); one(leg, 39, [0.2, 0.004, 0.86], 0.017, [0.194, 0.0, 0.99], 0.017, 0.004, { n: [1, 0, 0], f: 0.35, m: 2 });
        for (let i = 0; i < 10; i++) { const at = i => { const a = i / 10 * 6.2832; return [0.098 + 0.098 * Math.cos(a), -0.004 + 0.102 * Math.sin(a), 0.8]; }, p = at(i), q = at(i + 1); one(leg, 39, p, 0.017, q, 0.017, 0.01, { n: [Math.cos((i + 0.5) / 10 * 6.2832), Math.sin((i + 0.5) / 10 * 6.2832), 0], f: 0.38, m: 2 }); }
    }

    // ── Their surface ─────────────────────────────────────────────────
    // A lump in 16 numbers, and how far a point is from it (to first order where it is flattened).
    const rbSpan = q => { const l = q.f > 1.5 ? Math.hypot(...q.c) : 0; return [0, 1, 2].map(i => (l ? q.a[i] - l : Math.min(q.a[i] - q.r, q.c[i] - q.s))).concat([0, 1, 2].map(i => (l ? q.a[i] + l : Math.max(q.a[i] + q.r, q.c[i] + q.s)))); };
    function rbBox(F, o, x, y, z) {
        const a = x - F[o], b = y - F[o + 1], c = z - F[o + 2], r = F[o + 3], n = F[o + 8], m = F[o + 9], k = F[o + 10], l = Math.sqrt(n * n + m * m), X = l > 1e-3 ? m / l : 1, Y = l > 1e-3 ? -n / l : 0, u = a * X + b * Y, w = a * Y * k - b * X * k + c * (X * m - Y * n), v = a * n + b * m + c * k + F[o + 7] * u * u;
        const p = Math.abs(u) - F[o + 4] + r, q = Math.abs(v) - F[o + 5] + r, s = Math.abs(w) - F[o + 6] + r, P = Math.max(p, 0), Q = Math.max(q, 0), S = Math.max(s, 0); return Math.sqrt(P * P + Q * Q + S * S) + Math.min(Math.max(p, q, s), 0) - r;
    }
    const rbRow = (q, m) => [...q.a, q.r, ...q.c, q.s, ...q.n, q.f, q.k, q.cut ? -1 : 1, q.fine ? 1 : 0, m === undefined ? q.b : m];
    function rbFar(F, o, x, y, z) {
        if (F[o + 11] > 1.5) return rbBox(F, o, x, y, z);
        const dx = F[o + 4] - F[o], dy = F[o + 5] - F[o + 1], dz = F[o + 6] - F[o + 2], l = dx * dx + dy * dy + dz * dz; let a = x - F[o], b = y - F[o + 1], c = z - F[o + 2];
        const t = l > 1e-9 ? Math.max(0, Math.min(1, (a * dx + b * dy + c * dz) / l)) : 0, r = F[o + 3] + (F[o + 7] - F[o + 3]) * t, f = F[o + 11];
        a -= dx * t; b -= dy * t; c -= dz * t;
        if (f === 1) return Math.sqrt(a * a + b * b + c * c) - r;
        const nx = F[o + 8], ny = F[o + 9], nz = F[o + 10], m = a * nx + b * ny + c * nz, g = m * (1 / f - 1), h = m * (1 / (f * f) - 1), u = a + nx * g, v = b + ny * g, w = c + nz * g, p = Math.sqrt(u * u + v * v + w * w); a += nx * h; b += ny * h; c += nz * h;
        return (p - r) * p / Math.max(1e-6, Math.sqrt(a * a + b * b + c * c));
    }
    // One lump more, at e, joined to what was d away.
    const rbJoin = (F, o, d, e) => { const k = F[o + 12] || 1e-6; if (F[o + 13] > 0) { const h = Math.max(k - Math.abs(d - e), 0) / k; return Math.min(d, e) - h * h * k * 0.25; } const h = Math.max(k - Math.abs(d + e), 0) / k; return Math.max(d, -e) + h * h * k * 0.25; };
    // The body's surface is where this is 0; L: which lumps count (their places in F).
    function rbField(F, L, x, y, z) { let d = 9; for (let i = 0; i < L.length; i++) d = rbJoin(F, L[i], d, rbFar(F, L[i], x, y, z)); return d; }
    // Slopes noise on a lattice of 32³ bytes, the painter's own (its texel: three bytes a corner).
    function rbNoise(v, x, y, z) {
        const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = x - X, b = y - Y, c = z - Z, u = a * a * a * (a * (a * 6 - 15) + 10), w = b * b * b * (b * (b * 6 - 15) + 10), h = c * c * c * (c * (c * 6 - 15) + 10); let s = 0;
        for (let n = 0; n < 8; n++) { const i = n & 1, j = (n >> 1) & 1, k = n >> 2, p = (X + i) & 31, q = 32 * ((Y + j) & 31), r = 1024 * ((Z + k) & 31); s += (i ? u : 1 - u) * (j ? w : 1 - w) * (k ? h : 1 - h) * ((v[p + q + r] / 127.5 - 1) * (a - i) + (v[((p + 1) & 31) + q + r] / 127.5 - 1) * (b - j) + (v[p + ((q + 32) & 1023) + r] / 127.5 - 1) * (c - k)); }
        return s * 1.6;
    }
    // How far cloth and hair stand off the lumps, the part of it a mesh can show: RBL_CLOTH's slack, RBL_LEGS' and RBL_SKIN's relief say the same.
    const RB_FOLD = [3.1, 7.7, 1.3];
    function rbSlack(v, g, x, y, z) {
        const N = (a, b, c) => rbNoise(v, a, b, c), puff = (t, w) => Math.exp(-(t / w) * (t / w)), rise = (a, b, t) => { t = Math.max(0, Math.min(1, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
        if (g === 0) { const k = z - (1.736 - 0.078 * rise(0.082, 0.028, y) - 0.052 * rise(0.012, -0.06, y) - 0.02 * rise(0.045, 0.066, Math.abs(x)) * rise(0.04, 0, y)) - (Math.abs(x) > 0.0745 && z < 1.697 ? 1 : 0); return rise(-0.004, 0.012, k) * (0.0038 + 0.004 * N(x * 46, y * 46, z * 24) + 0.003 * N(x * 21, y * 21, z * 21)); }
        if (g < 18 || g > 27) return 0;
        const w = [0, 31.7, 71.3].map((o, i) => N(x * 7 + RB_FOLD[0] + o, y * 7 + RB_FOLD[1] + o, z * 7 + RB_FOLD[2] + o)), tube = (ax, along, round, bend, off) => { const q = [x, y, z].map((c, i) => c + w[i] * bend + off), d = q[0] * ax[0] + q[1] * ax[1] + q[2] * ax[2], r = q.map((c, i) => c * round + ax[i] * d * (along - round) + RB_FOLD[i]), t = u => Math.pow(1 - Math.min(1, Math.abs(u) * 1.5), 3); return t(N(...r)) * 0.62 + t(N(...r.map(c => c * 1.7 + 11))) * 0.38 - 0.3; };
        if (g === 18) { const k = rise(1.18, 0.9, z), n = Math.hypot(0.75, 1); return 0.0105 * tube([0, 0, 1], 4.2, 13, 0.045, 0) * (0.5 + 0.8 * k) + 0.0065 * tube([Math.sign(x) * 0.75 / n, 0, 1 / n], 5, 17, 0.03, 7) * (1 - k) * rise(0, 0.035, Math.abs(x)); }
        if (g < 23) { const t = (Math.abs(x) - 0.178) / 0.375; return 0.006 * tube(rbAxes(g)[2], 24, 8, 0.03, 0) * (0.5 + 0.9 * puff(t - 0.56, 0.15) + 0.7 * puff(t - 0.02, 0.13)); }
        return 0.0075 * tube([0, 0, 1], 7 + 14 * Math.max(puff(z - 0.49, 0.13), rise(0.24, 0.08, z)), 8.5, 0.035, 0) * (0.45 + 0.9 * puff(z - 0.49, 0.1) + 1.2 * rise(0.24, 0.07, z) + 0.6 * rise(0.72, 0.86, z));
    }
    // Surface nets: a point in every cell the surface runs through, a quad across every edge it cuts, corners anticlockwise from outside.
    // Flat lists: p points, q corners, b each point's block; near: the lumps that reach a block, mid: its middle, up: the big block it is in, R: how far its corners are.
    // fat: laid that far outside, so that what is thinner than a cell is not lost; rbBind draws it back in.
    function rbNet(F, L, lo, hi, h, fat = 0) {
        const [nx, ny, nz] = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / h) + 1), sy = nx, sz = nx * ny, D = new Float32Array(sz * nz), far = new Float64Array(L.length), near = [], mid = [], up = [], big = [], live = [], p = [], q = [], b = [], cell = [];
        // Halved, down to two cells, where the surface may run.
        const split = (i, j, k, s, from) => {
            const x = lo[0] + (i + s / 2) * h, y = lo[1] + (j + s / 2) * h, z = lo[2] + (k + s / 2) * h, R = s * h * 0.87, list = []; let least = 9, d = 9;
            for (let n = 0; n < from.length; n++) { const o = from[n], e = far[n] = rbFar(F, o, x, y, z); if (F[o + 13] > 0 && e < least) least = e; }
            for (let n = 0; n < from.length; n++) { const o = from[n]; if (far[n] < (F[o + 13] > 0 ? Math.max(least, 0) + 2 * R : R) + F[o + 12] + 1.5 * h + fat) { list.push(o); d = rbJoin(F, o, d, far[n]); } }
            const X = Math.min(nx, i + s), Y = Math.min(ny, j + s), Z = Math.min(nz, k + s); d -= fat;
            if (Math.abs(d) > R * 1.2 + 1.2 * h) { for (let c = k; c < Z; c++) for (let e = j; e < Y; e++) D.fill(d, i + sy * e + sz * c, X + sy * e + sz * c); return; }
            if (s === 8) big.push([x, y, z]);
            if (s > 2) { const t = s / 2; for (let c = k; c < Z; c += t) for (let e = j; e < Y; e += t) for (let a = i; a < X; a += t) split(a, e, c, t, list); return; }
            near.push(list); mid.push([x, y, z]); up.push(big.length - 1); live.push(i, j, k);
            for (let c = k; c < Z; c++) for (let e = j; e < Y; e++) for (let a = i; a < X; a++) D[a + sy * e + sz * c] = rbField(F, list, lo[0] + a * h, lo[1] + e * h, lo[2] + c * h) - fat;
        };
        for (let k = 0; k < nz; k += 8) for (let j = 0; j < ny; j += 8) for (let i = 0; i < nx; i += 8) split(i, j, k, 8, L);
        const at = new Int32Array(sz * nz).fill(-1), turn = [[1, sy, sz], [sy, sz, 1], [sz, 1, sy]];
        for (let B = 0; B < near.length; B++) for (let k = live[B * 3 + 2], c = 0; c < 2 && k < nz - 1; c++, k++) for (let j = live[B * 3 + 1], e = 0; e < 2 && j < ny - 1; e++, j++) for (let i = live[B * 3], a = 0; a < 2 && i < nx - 1; a++, i++) {
            const o = i + sy * j + sz * k, s = (D[o] < 0) + (D[o + 1] < 0) + (D[o + sy] < 0) + (D[o + sy + 1] < 0) + (D[o + sz] < 0) + (D[o + sz + 1] < 0) + (D[o + sz + sy] < 0) + (D[o + sz + sy + 1] < 0); if (!s || s === 8) continue;
            let m = 0, X = 0, Y = 0, Z = 0;
            for (let n = 0; n < 12; n++) { const g = RB_EDGE[n], u = D[o + g[0] + g[1] * sy + g[2] * sz], v = D[o + g[3] + g[4] * sy + g[5] * sz]; if (u < 0 === v < 0) continue; const t = u / (u - v); X += g[0] + (g[3] - g[0]) * t; Y += g[1] + (g[4] - g[1]) * t; Z += g[2] + (g[5] - g[2]) * t; m++; }
            at[o] = b.length; p.push(lo[0] + (i + X / m) * h, lo[1] + (j + Y / m) * h, lo[2] + (k + Z / m) * h); b.push(B); if (i && j && k) cell.push(o);
        }
        // An edge that is cut starts in a cell with a point.
        for (const o of cell) { const u = D[o] < 0; for (const [a, c, e] of turn) { if (u === D[o + a] < 0) continue; const w0 = at[o - c - e], w1 = at[o - e], w2 = at[o], w3 = at[o - c]; if (w0 < 0 || w1 < 0 || w3 < 0) continue; if (u) q.push(w0, w1, w2, w3); else q.push(w3, w2, w1, w0); } }
        return { p, q, b, near, mid, up, big, R: 1.74 * h };
    }
    // For a block of a net: the lumps no more than reach(lump) further off than the nearest one.
    function rbRound(F, N, list, reach) {
        const pick = (from, c, R) => { const d = from.map(o => rbFar(F, o, c[0], c[1], c[2])); let m = 9; for (const e of d) if (e < m) m = e; return from.filter((o, i) => d[i] < m + 2 * R + reach(o)); }, wide = [], kept = [];
        return b => kept[b] || (kept[b] = pick(wide[N.up[b]] || (wide[N.up[b]] = pick(list, N.big[N.up[b]], 4 * N.R)), N.mid[b], N.R));
    }
    // A net's points drawn onto the surface; their slopes, n; their bones: one, the other, how much of the first. pull: the lumps whose bones
    // count; slack: how far off the surface a point stands.
    function rbBind(F, N, h, pull, slack, fat = 0) {
        const { p, b } = N, m = b.length, n = N.n = new Float32Array(m * 3), bone = N.bone = new Float32Array(m * 3), e = Math.min(0.0015, h / 5), far = new Float64Array(18), pulls = rbRound(F, N, pull, o => 3 * RB_SOFT[F[o + 15]]);
        for (let i = 0; i < m; i++) {
            const near = [], j = i * 3; let x = p[j], y = p[j + 1], z = p[j + 2], gx = 0, gy = 0, gz = 0; for (const o of N.near[b[i]]) if (rbFar(F, o, x, y, z) < h + 0.004 + F[o + 12] + fat) near.push(o);
            // Four samples give the slope and, between them, the distance.
            for (let t = 0; t < 2; t++) { const a = rbField(F, near, x + e, y - e, z - e), c = rbField(F, near, x - e, y - e, z + e), d = rbField(F, near, x - e, y + e, z - e), f = rbField(F, near, x + e, y + e, z + e), s = Math.max(-h, Math.min(h, (a + c + d + f) / 4)); gx = a - c - d + f; gy = d + f - a - c; gz = c + f - a - d; const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l; x -= gx * s; y -= gy * s; z -= gz * s; }
            const off = slack(x, y, z); n[j] = gx; n[j + 1] = gy; n[j + 2] = gz; p[j] = x + gx * off; p[j + 1] = y + gy * off; p[j + 2] = z + gz * off;
            // The two strongest, each less the third: no jump where one takes over from another.
            far.fill(9); let low = 9, u = 0, v = 0, w = 0, A = 0, B = 0; for (const o of pulls(b[i])) { const k = F[o + 15], d = rbFar(F, o, x, y, z); if (d < far[k]) far[k] = d; if (d < low) low = d; }
            for (let k = 0; k < 18; k++) { if (far[k] > 8) continue; const s = Math.exp((low - far[k]) / RB_SOFT[k]); if (s > u) { w = v; v = u; B = A; u = s; A = k; } else if (s > v) { w = v; v = s; B = k; } else if (s > w) w = s; }
            bone[j] = A; bone[j + 1] = v ? B : A; bone[j + 2] = u - w > 1e-6 ? (u - w) / (u + v - 2 * w) : 1;
        }
        return N;
    }
    const RB_EDGE = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]];

    // ── The mesh ──────────────────────────────────────────────────────
    // What is meshed at a time: [its parts, cell size near, further, far, how far outside each its net is laid (fat), how far it stands off what it lies on, if not as the thing itself asks for].
    const RB_PATCH = [[[0], 0.0076, 0.0165, 0.032], [[1], 0.015, 0.03, 0.054], [[2, 3], 0.0165, 0.031, 0.05], [[10, 11], 0.0165, 0.031, 0.05], [[4, 5, 6, 7, 8, 9], 0.0075, 0.0165, 0.034], [[12, 13, 14, 15, 16, 17], 0.0075, 0.0165, 0.034], [[18, 19, 20, 21, 22], 0.0215, 0.041, 0.056], [[30], 0.0098, 0.024, 0.044], [[23, 24, 25, 26, 27], 0.026, 0.048, 0.074], [[28], 0.0165, 0.032, 0.052], [[29], 0.0165, 0.032, 0.052],
        [[31], 0.0115, 0.023, 0.04], [[40]], [[32, 33, 34], 0.0148, 0.029, 0.05], [[35], 0.0145, 0.028, 0.046], [[36], 0.0145, 0.028, 0.046], [[37], 0.0145, 0.028, 0.05], [[38], 0.0145, 0.028, 0.05], [[39], 0.0145, 0.031, 0.056]], RB_WORN = 11, RB_HEADGEAR = 2;    // the body's own, before the gear; of that, the helmet and its visor first
    // How tall a body stands in the picture, in px, down to which it gets the first mesh, and the second; by B.ease.
    const RB_TALL = [[560, 190], [1000, 250], [9999, 330]];
    // How far from a bone's lumps its pull reaches.
    const RB_SOFT = [0.03, 0.035, 0.035, 0.022, 0.018, 0.009, 0.022, 0.014, 0.007, 0.022, 0.014, 0.007, 0.03, 0.02, 0.012, 0.03, 0.02, 0.012];
    // A part's own axes: across, across, along.
    const rbAxes = (g, part = RB_PART) => { const q = part[g]; if (q[1] === undefined) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; const w = pcNorm(RB_ALONG[q[1]].map((v, i) => (q[2] && !i ? -v : v))), y = pcNorm(pcSub([0, 1, 0], w.map(v => v * w[1]))); return [pcCross(y, w), y, w]; };
    // The visor is no lump but a sheet bent round the face, across by up quarters.
    function rbVisor(across, up) {
        const N = { p: [], n: [], bone: [], c: [], g: [], m: [] }, at = (i, j) => { const a = 1.27 * (2 * i / across - 1), v = j / up, s = 0.93 + 0.07 * v; return [0.1215 * s * Math.sin(a), -0.006 + 0.139 * s * Math.cos(a), 1.594 + 0.122 * v - 0.012 * (1 - v) * Math.abs(a)]; };
        for (let j = 0; j <= up; j++) for (let i = 0; i <= across; i++) { const p = at(i, j); N.p.push(...p); N.n.push(...pcNorm([p[0] / 0.1215, (p[1] + 0.006) / 0.139, -0.12])); N.bone.push(RB.head, RB.head, 1); }
        for (let j = 0; j < up; j++) for (let i = 0; i < across; i++) { const a = i + (across + 1) * j, b = a + across + 1; N.c.push(a + 1, a, b, b + 1); N.g.push(40); N.m.push(...[0, 1, 2].map(k => (N.n[a * 3 + k] + N.n[(b + 1) * 3 + k]) / 2)); }
        return N;
    }
    // What a body is made from; the zombies' own, a teammate's is in range-squad.js. part, patch: as above, worn: the first patch of what it wears; solid(g): parts of one number melt into one another; layer(g): which of the programs in
    // paint does part g; kind(g): what the picture's shader is told of it (0 a face, 1 dyed by colour, 2 and 3 by brightness, 4 gear, 5 glass; the gear has a sheet of its own);
    // over(g, q): lump q does not shade part g; hides(g, x, y, z): part g is never seen there; face: the parts with more of the sheet for what looks ahead; cast: it has a mesh for its shadow: true, or which parts are in it (then a finer one, for a low sun).
    const RB_KIT = { sculpt: rbSculpt, part: RB_PART, patch: RB_PATCH, worn: RB_WORN, cast: true, face: [0], hides: (g, x, y, z) => g === 1 && z < (y > 0.02 ? 1.3 : 1.42), solid: RB_SOLID, layer: RB_LAYER, paint: ['skin', 'cloth', 'legs', 'hide', 'gear'], kind: g => (g === 40 ? 5 : g ? RB_LAYER(g) || 0.5 : 0),
        // Clothes worn over a part do not shade it: where it shows, they are open or torn.
        over: (g, q) => { const k = RB_LAYER(g), l = RB_LAYER(q.g); return k < 4 && (l === 4 || (k === 0 ? l > 0 : k === 2 ? l === 1 : g !== 30 && q.g === 30 && q.m === 1)); } };
    // Starts a body: { P, F, step: [functions, to be run one after another], near, mid, far, cast, gear: the same three of what an armoured one wears (from: where each of its patches begins), bake,
    // runs: [which program, first corner, how many] of that }.
    function rbMake(K = RB_KIT) {
        const rnd = ppRandom(11), lattice = new Uint8Array(32768).map(() => rnd() * 256), P = K.sculpt(lattice), F = new Float64Array(P.length * 16), B = { K, P, F, nets: [], rect: {}, used: 0, lattice }; P.forEach((q, i) => F.set(rbRow(q), i * 16));
        const own = K.patch.map(([gs]) => P.map((q, i) => i).filter(i => gs.includes(P[i].g)));
        const bounds = (list, m) => { const s = list.map(j => rbSpan(P[j])); return [0, 1, 2, 3, 4, 5].map(i => (i < 3 ? Math.min(...s.map(q => q[i])) - m : Math.max(...s.map(q => q[i])) + m)); };
        const patch = (j, far) => {
            if (K.patch[j].length < 2) return rbVisor([18, 10, 6][far], [5, 3, 2][far]);
            const gs = K.patch[j][0], h = K.patch[j][far + 1], solid = K.solid(gs[0]), box = bounds(own[j].filter(i => !P[i].cut), h * 1.6), L = P.map((q, i) => i).filter(i => K.solid(P[i].g) === solid && !P[i].fine).map(i => i * 16), full = L.filter(o => F[o + 13] > 0), mine = P.map(q => gs.includes(q.g));
            // The tie, the collar and the vest bend with the shirt they lie on, and stand off its coarse mesh a little more.
            const worn = solid === 4 || solid === 32, pull = worn ? P.map((q, i) => i * 16).filter((o, i) => K.solid(P[i].g) === 1 && (solid === 4 || P[i].b < 3)) : full, fat = K.patch[j][4] ? K.patch[j][4][far] : solid === 4 || solid > 30 || gs[0] === 4 || gs[0] === 12 ? Math.max(0, 0.62 * h - 0.0055) : 0, off = K.patch[j][5] ? K.patch[j][5][far] : worn ? [0, 0.009, 0.02][far] * (solid === 4 ? 1 : 0.5) : 0, loose = gs[0] === 0 || gs[0] === 18 || gs[0] === 23;
            const N = rbBind(F, rbNet(F, L, box.slice(0, 3), box.slice(3), h, fat), h, pull, (x, y, z) => (loose ? rbSlack(lattice, gs[0] === 18 && Math.abs(x) > 0.2 ? (x > 0 ? 19 : 21) : gs[0], x, y, z) : off), fat), { p, q, n } = N, parts = rbRound(F, N, full, () => 1.7 * h);
            // A quad belongs to the part nearest its middle; pieces meshed apart overlap by about a cell. c: its corners, g: its part, m: its slope.
            const c = N.c = [], g = N.g = [], m = N.m = [];
            for (let i = 0; i < q.length; i += 4) {
                const a = q[i] * 3, b = q[i + 1] * 3, e = q[i + 2] * 3, f = q[i + 3] * 3, x = (p[a] + p[b] + p[e] + p[f]) / 4, y = (p[a + 1] + p[b + 1] + p[e + 1] + p[f + 1]) / 4, z = (p[a + 2] + p[b + 2] + p[e + 2] + p[f + 2]) / 4; if (K.hides(gs[0], x, y, z)) continue;
                let d = 9, rest = 9, k = gs[0]; for (const o of parts(N.b[q[i]])) { const v = rbFar(F, o, x, y, z); if (!mine[o / 16]) { if (v < rest) rest = v; } else if (v < d) { d = v; k = P[o / 16].g; } }
                if (d > rest + h * 1.6) continue; const X = n[a] + n[b] + n[e] + n[f], Y = n[a + 1] + n[b + 1] + n[e + 1] + n[f + 1], Z = n[a + 2] + n[b + 2] + n[e + 2] + n[f + 2], l = Math.sqrt(X * X + Y * Y + Z * Z) || 1; c.push(q[i], q[i + 1], q[i + 2], q[i + 3]); g.push(k); m.push(X / l, Y / l, Z / l);
            }
            return N;
        };
        const steps = [], n = K.patch.length, R = B.rect, [W, HH] = RB_SHEET, axes = K.part.map((_, g) => rbAxes(g, K.part).flat()), DIR = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 0, 2, 1], [1, 0, 2, -1], [2, 0, 1, 1], [2, 0, 1, -1]];
        // A point or a slope on part g's own axes, put into o; side s sees one of them end on and lies along the other two.
        const turn = (o, i, g, v, j) => { const X = axes[g], x = v[j], y = v[j + 1], z = v[j + 2]; o[i] = X[0] * x + X[1] * y + X[2] * z; o[i + 1] = X[3] * x + X[4] * y + X[5] * z; o[i + 2] = X[6] * x + X[7] * y + X[8] * z; }, f = new Float64Array(3), e = new Float64Array(12);
        K.patch.forEach((_, j) => steps.push(() => { B.nets[j] = patch(j, 0); }));
        [[0, 4, 1], [4, K.worn, 1], [K.worn, n, 1], [0, K.worn, 2], [K.worn, n, 2]].forEach(([a, b, far]) => steps.push(() => { for (let j = a; j < b; j++) B.nets[j + n * far] = patch(j, far); }));
        // For the shadow: all of it in one, coarse.
        if (K.cast) steps.push(() => {
            const pick = K.cast.call, h = pick ? 0.04 : 0.05, all = P.map((q, i) => i).filter(i => (pick ? K.cast(P[i].g) : P[i].g < 31) && !P[i].cut && !P[i].fine && P[i].r > 0.0125), box = bounds(all, 0.06), L = all.map(i => i * 16), { p, q, bone } = rbBind(F, rbNet(F, L, box.slice(0, 3), box.slice(3), h), h, L, () => 0), v = [], ix = [];
            for (let i = 0; i < p.length; i += 3) v.push(p[i], p[i + 1], p[i + 2], 0, 0, 1, bone[i], bone[i + 1], bone[i + 2], 0, 0, 0); for (let i = 0; i < q.length; i += 4) ix.push(q[i], q[i + 1], q[i + 2], q[i], q[i + 2], q[i + 3]);
            B.cast = { v: new Float32Array(v), i: new Uint16Array(ix) };
        });
        steps.push(() => {
            // The sheet: each part from six sides, tallest first on shelves.
            B.sides = 0; B.nets.forEach((N, j) => { for (let i = 0; i < N.g.length; i++) {
                const g = N.g[i]; turn(f, 0, g, N.m, i * 3); for (let k = 0; k < 4; k++) turn(e, k * 3, g, N.p, N.c[i * 4 + k] * 3);
                for (let s = 0; s < 6; s++) { const [a, u, v, k] = DIR[s]; if (f[a] * k <= 0.28) continue; B.sides++; const { lo, hi } = R[g * 6 + s] || (R[g * 6 + s] = { g, s, lo: [9, 9], hi: [-9, -9] }); for (let t = 0; t < 12; t += 3) { const x = e[t + u], y = e[t + v]; if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; } }
            } });
            // The gear has a sheet of its own.
            [B.used, B.usedGear] = [r => K.kind(r.g) < 4, r => K.kind(r.g) > 3].map(which => { const list = Object.values(R).filter(which); for (let k = 1; ; k *= 0.97) {
                list.forEach(r => { const q = K.face.includes(r.g) ? [0.85, 0.85, 1.2, 0.5, 0.5, 0.55][r.s] : 1; r.k = K.part[r.g][0] * k * q; r.w = Math.ceil((r.hi[0] - r.lo[0]) * r.k) + 7; r.h = Math.ceil((r.hi[1] - r.lo[1]) * r.k) + 7; });
                let x = 0, y = 0, sh = 0; list.sort((a, b) => b.h - a.h).forEach(r => { if (x + r.w > W) { x = 0; y += sh; sh = 0; } r.x = x; r.y = y; x += r.w; sh = Math.max(sh, r.h); });
                if (y + sh <= HH) return [k, y + sh];
            } });
        });
        // Where a point (at i in o, on its part's axes) lies on the sheet: across, up.
        const across = (r, o, i) => (r.x + 3.5 + Math.max(0, Math.min(1, (o[i + DIR[r.s][1]] - r.lo[0]) / (r.hi[0] - r.lo[0]))) * (r.w - 7)) / W, along = (r, o, i) => (r.y + 3.5 + Math.max(0, Math.min(1, (o[i + DIR[r.s][2]] - r.lo[1]) / (r.hi[1] - r.lo[1]))) * (r.h - 7)) / HH;
        const mesh = nets => { const v = [], ix = [], id = [0, 0, 0, 0], from = []; nets.forEach(({ p, n, bone, c, g, m }) => { from.push(ix.length); const key = new Map(), apart = (a, b) => (p[a] - p[b]) ** 2 + (p[a + 1] - p[b + 1]) ** 2 + (p[a + 2] - p[b + 2]) ** 2; for (let i = 0; i < g.length; i++) {
            const G = g[i]; turn(f, 0, G, m, i * 3); let s = 0, b = -9; for (let a = 0; a < 6; a++) { const e = f[DIR[a][0]] * DIR[a][3] * (a > 3 && K.part[G][1] !== undefined ? 0.6 : 1); if (e > b && R[G * 6 + a]) { b = e; s = a; } }
            for (let k = 0; k < 4; k++) { const j = c[i * 4 + k], q = (j * 64 + G) * 6 + s, r = R[G * 6 + s], a = j * 3; let w = key.get(q); if (w === undefined) { key.set(q, w = v.length / 12); turn(e, 0, G, p, a); v.push(p[a], p[a + 1], p[a + 2], n[a], n[a + 1], n[a + 2], bone[a], bone[a + 1], bone[a + 2], K.kind(G), across(r, e, 0), along(r, e, 0)); } id[k] = w; }
            // Split along the shorter diagonal.
            const [A, B2, C, D] = id; if (apart(c[i * 4] * 3, c[i * 4 + 2] * 3) < apart(c[i * 4 + 1] * 3, c[i * 4 + 3] * 3)) ix.push(A, B2, C, A, C, D); else ix.push(A, B2, D, B2, C, D);
        } }); return { v: new Float32Array(v), i: new Uint16Array(ix), first: from[RB_HEADGEAR], from }; }, three = (a, b) => [0, 1, 2].map(i => mesh(B.nets.slice(i * n + a, i * n + b)));
        steps.push(() => { [B.near, B.mid, B.far] = three(0, K.worn); }, () => { B.gear = three(K.worn, n); });
        steps.push(() => {
            // For the painter: every quad on each side that sees it, nearest to that side on top; those of the lighter meshes under all that, for their edges.
            const o = B.bake = new Float32Array(B.sides * 60), six = [0, 1, 2, 0, 2, 3]; let t = 0; B.runs = [];
            K.patch.forEach(([[first]], j) => {
                const from = t / 10; for (let far = 0; far < 3; far++) { const N = B.nets[j + n * far], { p, c } = N; for (let i = 0; i < N.g.length; i++) {
                    const g = N.g[i]; turn(f, 0, g, N.m, i * 3); for (let k = 0; k < 4; k++) turn(e, k * 3, g, p, c[i * 4 + k] * 3);
                    for (let s = 0; s < 6; s++) { const a = DIR[s][0], k = DIR[s][3], r = R[g * 6 + s]; if (f[a] * k <= 0.28) continue; for (const q of six) { const x = c[i * 4 + q] * 3; for (let l = 0; l < 3; l++) { o[t + l] = p[x + l]; o[t + 3 + l] = N.n[x + l]; } o[t + 6] = g; o[t + 7] = e[q * 3 + a] * k - (far && 1); o[t + 8] = across(r, e, q * 3); o[t + 9] = along(r, e, q * 3); t += 10; } }
                } }
                const k = K.layer(first), l = B.runs[B.runs.length - 1]; if (l && l[0] === k) l[2] = t / 10 - l[1]; else B.runs.push([k, from, t / 10 - from]);
            });
            B.nets = null;
        });
        B.step = steps;
        return B;
    }
    // The lumps as the painter reads them: a row a part (its lumps, then those that may shade it: first, count, each), then the rows themselves.
    function rbTable(B) {
        const { P, K } = B, rows = Array.from({ length: Math.max(48, K.part.length) }, () => new Array(16).fill(0)), span = new Map(P.map(q => [q, rbSpan(q)])), gap = (p, q) => { const a = span.get(p), b = span.get(q); return Math.hypot(...[0, 1, 2].map(i => Math.max(0, a[i] - b[i + 3], b[i] - a[i + 3]))); };
        K.part.forEach((_, g) => {
            const mine = P.filter(q => q.g === g && !q.cut), near = (q, m) => mine.some(p => gap(p, q) < m), a = P.filter(q => K.solid(q.g) === K.solid(g) && near(q, 0.03)), b = P.filter(q => !q.cut && !q.fine && !K.over(g, q) && near(q, 0.1));
            rows[g].splice(0, 8, rows.length, a.length, rows.length + a.length, b.length, ...rbAxes(g, K.part)[2], K.layer(g)); a.concat(b).forEach(q => rows.push(rbRow(q, q.m)));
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
    // Ways to walk, over what a number gives anyone. rock: how far it throws itself from leg to leg; knee: how high the feet come; dip: how deep it sinks on the bad
    // leg; out: how far that foot is turned; swing: of hanging arms; surge: how the trunk pitches with each step.
    const RB_GAITS = {
        shamble: () => ({}),
        limp: (r, side) => ({ limp: 1, step: 0.58 + 0.08 * r(), lean: 0.24 + 0.1 * r(), tip: side * 0.2, rock: 1.7, dip: 2.6, out: 1.8, beat: 0.9 + 0.1 * r(), up: side > 0 ? [0.1 * r(), 0.7 + 0.3 * r()] : [0.7 + 0.3 * r(), 0.1 * r()] }),
        stiff: (r, side) => ({ limp: 0.05, step: 0.48 + 0.08 * r(), lean: 0.03, tip: 0, loll: side * (0.2 + 0.2 * r()), rock: 3, knee: 0.5, beat: 1.1, up: [0.98 + 0.08 * r(), 0.94 + 0.1 * r()] }),
        hunch: (r, side) => ({ limp: 0.12, step: 0.74 + 0.1 * r(), lean: 0.6 + 0.12 * r(), nod: -0.12, loll: side * 0.1, rock: 0.7, swing: 2.2, beat: 1.15 + 0.15 * r(), up: [0.05 + 0.1 * r(), 0.05 + 0.1 * r()] }),
        lurch: (r, side) => ({ limp: 0.4, step: 0.9 + 0.1 * r(), lean: 0.3, loll: side * (0.34 + 0.14 * r()), rock: 1.9, surge: 0.17, swing: 1.5, beat: 0.8 + 0.1 * r(), up: [0.35 * r(), 0.35 * r()] })
    };
    // One body's own way of moving, from a number; gait: one of those, else by the number too; 'heavy' is the riot officer's.
    function rbStyle(seed, gait) {
        const heavy = gait === 'heavy' || gait === true;
        const r = ppRandom(seed * 7919 + 13); for (let i = 0; i < 5; i++) r();
        const reach = r(), side = r() < 0.5 ? 1 : -1;
        if (heavy) return { seed, side, lean: 0.2 + 0.08 * r(), tip: 0.1 * (r() - 0.5), loll: side * (0.1 + 0.12 * r()), nod: 0.04 * r(), limp: 0.25 * r(), step: 0.8 + 0.1 * r(), size: 1.03 + 0.04 * r(), wide: 1.06 + 0.05 * r(), beat: 0.78 + 0.12 * r(), ph: r() * 6.28, up: side > 0 ? [0.55 + 0.3 * r(), 0.12 * r()] : [0.12 * r(), 0.55 + 0.3 * r()] };
        const own = { seed, side, gait: RB_GAITS[gait] ? gait : 'shamble', lean: 0.2 + 0.2 * r(), tip: 0.14 * (r() - 0.5), loll: side * (0.12 + 0.24 * r()), nod: 0.08 * r(), limp: r() < 0.6 ? 0.35 + 0.5 * r() : 0.1 * r(), step: 0.74 + 0.24 * r(), size: 0.95 + 0.1 * r(), wide: 0.94 + 0.14 * r(), beat: 0.85 + 0.3 * r(), ph: r() * 6.28,
            // Each arm: 0 hangs, 1 reaches.
            up: reach < 0.35 ? [0.85 + 0.2 * r(), 0.8 + 0.2 * r()] : reach < 0.8 ? (side > 0 ? [0.8 + 0.25 * r(), 0.25 * r()] : [0.25 * r(), 0.8 + 0.25 * r()]) : [0.35 * r(), 0.35 * r()] };
        return Object.assign(own, RB_GAITS[own.gait](r, side));
    }
    // A smooth curve through keys [t, v] that never swings beyond them.
    const rbCurve = (K, t) => { let i = 1; while (i < K.length - 1 && t > K[i][0]) i++; const s = j => (j < 1 || j >= K.length ? 0 : (K[j][1] - K[j - 1][1]) / Math.max(1e-6, K[j][0] - K[j - 1][0])), m = j => { const a = s(j), b = s(j + 1); return a * b <= 0 ? 0 : 2 * a * b / (a + b); }, h = Math.max(1e-6, K[i][0] - K[i - 1][0]), u = Math.max(0, Math.min(1, (t - K[i - 1][0]) / h)), v = u * u * (3 - 2 * u); return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * v + h * u * (1 - u) * (m(i - 1) * (1 - u) - m(i) * u); };
    // How one gets over something, worked out before it starts. top(P): how high things are P metres along its way (d long), e0 and e1 where they begin and end; lead 0 or 1: the leg
    // that goes first; low: it crawls. In stages: hands on the edge, heaved up with one leg dangling, on hands and knees across, headfirst off the far side, up again.
    // { T: seconds, ta … te: when each stage ends, at(t): { p: how far along, base: how far off the ground it counts as, root: its hips over that, bend, roll, turn, w: how much of the
    // pose is this, hands, legs: how much their limbs are, H, F: where hands and feet are [across, along, up, how flat], all in metres } }.
    function rbOver(d, e0, e1, top, lead, low, size = 1) {
        const across = Math.max(0.12, (e1 - e0 - 0.42) / 0.74), peak = (a, b) => { let h = 0, at = a; for (let P = a; P <= b; P += 0.04) if (top(P) > h + 0.03) { h = top(P); at = P; } return [at, h]; }, [E, edge] = peak(e0 + 0.03, Math.min(e1 - 0.03, e0 + 0.36)), lift = P => 0.55 * Math.max(top(P - 0.12), top(P), top(P + 0.12)) + 0.45 * Math.max(top(P - 0.3), top(P + 0.3), top(P));
        const ta = low ? 0.5 + Math.max(0, e0 - 0.45) / 0.55 : 0.42, tb = ta + (low ? 1 : 0.62) + 0.5 * edge, tc = tb + across, td = tc + 0.5, te = td + (low ? 0.35 : 0.95), B = tb - ta, on = (low ? 0.2 : 0.46) * size, up = (low ? 0.165 : 0.905) * size, pc = Math.max(e0 + 0.3, e1 - 0.1), s = lead ? -1 : 1;
        // Along the way, over the ground, how far bent (0 upright, 1.57 flat on its belly).
        const P = [[0, 0], [ta, Math.max(0.02, e0 - 0.3)], [ta + 0.55 * B, e0 - 0.08], [tb, e0 + 0.3], [tc, pc], [td, Math.max(pc + 0.28, e1 + 0.32)], [te, Math.max(d, e1 + 0.34)]], G = [[0, 0], [ta, 0.03], [ta + 0.4 * B, 0.42 * edge], [ta + 0.56 * B, 0.40 * edge - 0.03], [tb, lift(e0 + 0.3)]], hip = low ? [[0, up], [ta, up + 0.05], [tb, on], [tc, on], [td, up], [te, up]] : [[0, up], [ta, up - 0.06 * size], [ta + 0.5 * B, up - 0.2 * size], [tb, on], [tc, on + 0.02], [tc + 0.3, on - 0.06], [td, 0.33 * size], [td + 0.16, 0.36 * size], [td + 0.5, 0.56 * size], [te, up]];
        const bend = low ? [[0, 1.44], [ta, 0.75], [ta + 0.6 * B, 0.6], [tb, 1.3], [tc, 1.42], [tc + 0.24, 1.95], [td, 1.62], [te, 1.44]] : [[0, 0.12], [ta, 0.5], [ta + 0.5 * B, 0.78], [tb, 1.24], [tc, 1.3], [tc + 0.24, 1.85], [td, 1.66], [td + 0.18, 1.4], [td + 0.5, 0.98], [te, 0.14]], down = low ? [[tc, 1], [tc + 0.12, 0.93], [td, 0]] : [[tc, 1], [tc + 0.14, 0.9], [td - 0.04, 0]];
        const p = t => rbCurve(P, t), ground = t => (t < tb ? rbCurve(G, t) : t < tc ? lift(p(t)) : t < td ? lift(pc) * rbCurve(down, t) : 0);
        // Where each hand and foot goes and when: [lifted at, down at, across, along, up]. The first entry is where it was.
        const reach = (t, a) => { const q = p(t) + a; return q > e1 - 0.05 ? [Math.max(q, e1 + 0.2), 0] : [Math.max(q, e0 + 0.06), top(Math.max(q, e0 + 0.06))]; }, hand = [0, 1].map(i => { const x = (i ? -1 : 1) * 0.23, f = i === lead, late = f ? 0 : 0.1, L = [[0, 0, x, 0.3, 0.75], [0.04 + late, ta - 0.1 + late, x, E, edge]], a = ta + (f ? 0.56 : 0.36) * B; L.push([a, a + 0.26 * B, x, ...reach(tb, f ? 0.42 : 0.5)]); return L; });
        const foot = [0, 1].map(i => { const x = (i ? -1 : 1) * 0.12, f = i === lead, L = [[0, 0, x, f ? 0.04 : -0.08, 0]]; if (f) L.push([ta + 0.08 * B, ta + 0.55 * B, x * 1.9, Math.max(E, e0 + 0.12), top(Math.max(E, e0 + 0.12))]); else L.push([tb - 0.3 * B, tb + 0.12, x * 1.5, e0 + 0.1, Math.max(top(e0 + 0.1), top(e0 + 0.16))]); return L; });
        // Across: a hand and the other knee together, turn about.
        const beat = 0.36; for (let t = tb + 0.04, k = 0; t + beat < tc + 0.1; t += beat, k++) { const h = k % 2 ? lead : 1 - lead, x = (h ? -1 : 1) * 0.22, F = foot[1 - h], z = Math.min(p(t + beat) - 0.3, e1 - 0.1); hand[h].push([t, t + beat * 0.8, x, ...reach(t + beat, 0.55)]); if (z > F[F.length - 1][3] + 0.06) F.push([t + 0.05, t + beat * 0.9, -x * 0.62, z, top(z)]); }
        // Down: the hands go for the ground, the feet slide off after; then one foot under it, the other, and it stands.
        hand.forEach((L, i) => L.push([tc + 0.03 + (i === lead ? 0 : 0.07), td - (i === lead ? 0.14 : 0.07), (i ? -1 : 1) * 0.25, e1 + (i === lead ? 0.86 : 0.7), 0])); const F = (i, ...q) => foot[i].push(...q.map(([a, b, x, y]) => [a, b, (i ? -1 : 1) * x, y, 0])), end = P[6][1]; F(lead, [td - 0.16, td + 0.08, 0.16, e1 + 0.06], [td + 0.24, td + 0.46, 0.14, end + 0.1]); F(1 - lead, [td - 0.04, td + 0.2, 0.17, e1 + 0.02], [td + 0.54, te - 0.08, 0.12, end - 0.08]);
        const limb = (L, t) => { let a = L[0], b = null; for (let i = 1; i < L.length; i++) { if (t >= L[i][1]) a = L[i]; else if (t > L[i][0]) { b = L[i]; break; } } if (!b) return [a[2], a[3], a[4], 1]; const u = (t - b[0]) / (b[1] - b[0]), rise = b[4] > a[4], e = q => pcEase(Math.max(0, Math.min(1, q))), h = e(rise ? u * 1.7 : u * 1.7 - 0.7), g = e(rise ? u * 1.5 - 0.5 : u * 1.4); return [a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * g, a[4] + (b[4] - a[4]) * h + 0.09 * Math.sin(Math.PI * u), 1 - Math.sin(Math.PI * u)]; };
        const ramp = (t, a, b) => pcEase(Math.max(0, Math.min(1, (t - a) / (b - a)))), climbs = t => (t > tb && t < tc ? Math.sin(Math.PI * (t - tb - 0.04) / beat) : 0) * s;
        return { T: te, ta, tb, tc, td, e0, e1, low, end, top, at(t) { const g = ground(t), h = rbCurve(hip, t), base = Math.max(0, g + h - up), k = climbs(t); return { p: p(t), base, root: g + h - base, bend: rbCurve(bend, t), roll: 0.24 * s * (ramp(t, ta, ta + 0.4 * B) - ramp(t, tb - 0.2 * B, tb + 0.1)) - 0.30 * s * (ramp(t, tc, td - 0.1) - ramp(t, td + 0.05, td + 0.5)) + 0.07 * k, turn: 0.16 * k + 0.22 * s * (ramp(t, ta, tb - 0.3 * B) - ramp(t, tb - 0.3 * B, tb + 0.1)), w: ramp(t, 0, 0.3) * (1 - ramp(t, te - (low ? 0.2 : 0.4), te)), arms: ramp(t, 0.02, ta - 0.1) * (1 - ramp(t, td + (low ? 0 : 0.36), te - 0.1)), legs: low ? 0 : ramp(t, 0, 0.2) * (1 - ramp(t, te - 0.12, te)), H: hand.map(L => limb(L, t)), F: foot.map(L => limb(L, t)) }; } };
    }
    // Writes a body's bones, 12 numbers each, to o from place at. q: { x, y, yaw, way: metres walked, t: seconds, S: its style, go: 0 stands, 1 walks }.
    // Besides: jolt [forward, aside, round]: a blow it is still taking; bite 0–1; fall { u: 0–1, way: -1 onto its back, 1 onto its face, s: to which side };
    // ph: how many double steps so far, if the way alone does not tell; rage 0–1: runs, arms out; climb { O: rbOver's plan, t: s since it began }; crawl 1: on its
    // belly, by its arms, between them (rbTrip): going over onto it; tilt 1: that belly on a wall, its head up; lost: bones that are gone, a bit each (its limbs end there).
    const RB_TRIP = [0, 1].map(() => new Float32Array(216)), rbTrip = t => [Math.min(1, t / 0.55), pcEase(Math.max(0, (t - 0.55) / 0.45))];
    function rbPose(o, at, q) {
        if (q.crawl > 0 && q.crawl < 1) { const [u, w] = rbTrip(q.crawl), [A, B] = RB_TRIP; if (q.fall) return rbPose(o, at, Object.assign({}, q, { crawl: w > 0 ? 1 : 0 })); rbPose(A, 0, Object.assign({}, q, { crawl: 0, fall: { u: 0.9 * u, way: 1, s: q.S.side > 0 ? 1 : -1 } })); if (w > 0) rbPose(B, 0, Object.assign({}, q, { crawl: 1 })); for (let i = 0; i < 216; i++) o[at + i] = w > 0 ? A[i] + (B[i] - A[i]) * w : A[i]; return; }
        const S = q.S, J = RB_BONES, D = q.fall, u = D ? Math.min(1, D.u) : 0, drop = pcEase(Math.min(1, u * 1.12)), tip = u * u * (1 + 0.35 * Math.sin(Math.PI * u) * (1 - u)), over = D ? D.way : 0, alive = 1 - drop, bite = (q.bite || 0) * alive, jolt = q.jolt || [0, 0, 0], k = (q.go === undefined ? 1 : q.go) * (1 - Math.min(1, u * 3)), rage = (q.rage || 0) * alive, C = q.climb ? q.climb.O.at(q.climb.t) : null, hang = C ? C.w * alive : 0, prone = q.crawl ? 1 : 0, L = S.step * (1 + 1.05 * rage), ph = (q.ph === undefined ? q.way / (L * S.size) : q.ph) + S.ph, tau = 6.2832, half = 0.5 - 0.04 * S.limp * (1 - rage), bad = S.side > 0 ? 0 : 1, wob = (f, p) => (Math.sin(q.t * f * S.beat + S.ph * p) * 0.6 + Math.sin(q.t * f * 1.7 * S.beat + S.ph * p * 2.3) * 0.4) * alive;
        const put = (b, m, from, to) => { for (let i = 0; i < 3; i++) { o[at + b * 12 + i * 4] = m[i * 3]; o[at + b * 12 + i * 4 + 1] = m[i * 3 + 1]; o[at + b * 12 + i * 4 + 2] = m[i * 3 + 2]; o[at + b * 12 + i * 4 + 3] = to[i] - rbVec(m, from)[i]; } };
        const move = (m, from, to, p) => rbVec(m, pcSub(p, from)).map((v, i) => v + to[i]), jt = b => J[b].slice(1);
        // Feet: on the floor and carried back under the body while they stand, swung forward and a little up when they don't.
        const feet = [0, 1].map(i => {
            const u = ((ph + (i ? half : 0)) % 1 + 1) % 1, st = 0.62 - 0.18 * rage + (i === bad ? -0.05 : 0.04) * S.limp, drag = i === bad ? 1 - 0.75 * S.limp : 1, w = u < st ? 0.5 - u / st : -0.5 + pcEase((u - st) / (1 - st)), lift = u < st ? 0 : Math.sin(Math.PI * (u - st) / (1 - st));
            // Heel first, then rolling off the toes; a bad leg drags its toe.
            const roll = u < st ? -0.18 * Math.max(0, 1 - u / 0.09) + 0.5 * Math.pow(Math.max(0, (u / st - 0.72) / 0.28), 2) : 0.5 * (1 - (u - st) / (1 - st)) * drag + (i === bad ? 0.35 * S.limp * lift : -0.1 * lift);
            // Dead, the feet stay about where they are and turn up, or under.
            // On its belly they trail.
            if (prone && q.tilt > 0.02) { const w = Math.min(1, q.tilt), g = Math.sin(tau * (ph + (i ? half : 0))); return { y: -0.79 + w * (0.17 + 0.17 * g), z: -0.02 + 0.03 * w, roll: 1.35 - 0.5 * w, on: 0, out: (i ? -1 : 1) * (0.35 + 0.75 * w), u }; }
            if (prone) return { y: -0.79 + 0.04 * Math.sin(tau * ph + 2 * i) - 0.03 * i, z: -0.02, roll: 1.35, on: 0, out: (i ? -1 : 1) * 0.35, u };
            return { y: w * st * L * k * alive + (over < 0 ? 0.1 + 0.05 * i : -0.12 - 0.06 * i) * drop, z: ((0.075 * (S.knee || 1) + 0.13 * rage) * lift * drag + 0.055 * Math.max(0, roll)) * k + (over > 0 ? 0.02 : 0) * drop, roll: roll * k + (over < 0 ? -0.75 : 1.15) * tip, on: u < st ? 1 : 0, out: (i ? -1 : 1) * (0.1 + (i === bad ? 0.35 * S.limp * (S.out || 1) : 0)), u };
        });
        const sway = Math.sin(tau * (ph - 0.06)) * k, bob = Math.cos(2 * tau * (ph - 0.05)) * k;
        // Hips to head: thrown over the standing leg, bent forward, the head hanging to a side but looking up at you.
        const rock = (S.rock || 1) * (1 - 0.5 * rage), root = [0.034 * sway * rock + 0.02 * S.limp * S.side * k, 0.02 * S.lean, 0.925 - 0.035 * rage - (0.018 + 0.03 * rage) * bob - 0.03 * S.limp * (S.dip || 1) * k * (0.5 + 0.5 * Math.sin(tau * ph + (bad ? 3.1 : 0))) - 0.02], mh = rbTurn((prone ? 1.44 : (0.08 + 0.12 * S.lean + 0.14 * rage) * alive) * (1 - hang) + (C ? C.bend * hang : 0) + (prone ? (over < 0 ? -2.9 * tip : 0) : over * 1.5 * tip) + 0.35 * jolt[0], -0.055 * sway * rock * (prone ? 1.8 : 1) - 0.03 * S.limp * S.side + 0.3 * jolt[1] + (D ? D.s * 0.35 * tip : 0) + (C ? C.roll * hang : 0), 0.1 * Math.cos(tau * ph) * k + 0.3 * jolt[2] + (D ? D.s * 0.5 * drop : 0) + (C ? C.turn * hang : 0));
        // Down: the knees give first, then all of it goes over; the hips end a hand's width off the floor.
        if (prone) { root[0] = 0.05 * Math.sin(tau * ph); root[1] = 0; root[2] = 0.165 - 0.035 * drop; }
        if (C) root[2] += (C.root / S.size - root[2]) * hang;
        if (D && !prone) { root[2] += (0.128 - root[2]) * Math.pow(drop, 1.25); root[1] += over * 0.60 * tip; root[0] += D.s * 0.12 * tip; }
        const curl = over * 0.5 * Math.sin(Math.PI * u) * (1 - u), flat = C ? Math.min(1.25, C.bend / 1.3) * hang : 0, trunk = prone ? [-0.1, -0.3 - 0.3 * bite, -0.4, -0.55].map(v => v * (1 - hang) + v * flat) : [0.10 * flat, 0.24 * flat + (0.3 * rage + (S.surge || 0) * Math.sin(2 * tau * ph) * k) * (1 - hang), -0.36 * flat - 0.1 * rage * (1 - hang), -0.62 * flat - 0.22 * rage * (1 - hang)].map(v => v * alive), spine = [[RB.belly, [trunk[0] + (prone ? 0 : 0.3 * (1 - hang)) * S.lean * alive * (1 - bite) + 0.4 * jolt[0] + curl, 0.03 * sway + 0.3 * S.tip + 0.3 * jolt[1], -0.04 * Math.cos(tau * ph) * k + 0.3 * jolt[2]]], [RB.chest, [trunk[1] + (prone ? 0 : 0.95 * (1 - hang)) * S.lean * alive * (1 - 0.85 * bite) + 0.03 * wob(0.9, 1) + 0.7 * jolt[0] + 0.16 * bite + curl, 0.05 * sway * rock + 0.7 * S.tip * alive + 0.03 * wob(0.6, 2) + 0.5 * jolt[1], -0.12 * Math.cos(tau * ph) * k + 0.6 * jolt[2]]]];
        const M = [], T = [], F = []; M[0] = mh; F[0] = jt(0); T[0] = root;
        const child = (b, r) => { const p = J[b][0]; M[b] = rbMul(M[p], r); F[b] = jt(b); T[b] = move(M[p], F[p], T[p], F[b]); };
        spine.forEach(([b, r]) => child(b, rbTurn(...r)));
        child(RB.neck, rbTurn(trunk[2] + (prone ? 0 : (0.22 - 0.25 * S.lean) * (1 - hang)) * alive + 0.05 * wob(0.8, 3) + 0.5 * jolt[0] + 0.2 * bite + (over > 0 ? -0.15 : 0.05) * drop, S.loll * 0.45 + 0.05 * wob(0.7, 4) + 0.6 * jolt[1], 0.06 * wob(0.5, 5) + (D ? 0.35 * D.s * drop : 0)));
        child(RB.head, rbTurn(trunk[3] + (prone ? 0 : (-0.3 - 0.85 * S.lean * (1 - 0.8 * bite) + S.nod) * (1 - hang)) * alive + 0.06 * wob(1.1, 6) + 0.8 * jolt[0] - 0.02 * bite, S.loll * 0.75 + 0.06 * wob(0.9, 7) + 0.8 * jolt[1], 0.1 * wob(0.6, 8) + 0.6 * jolt[2] + (D ? 0.6 * D.s * drop : 0)));
        child(RB.jaw, rbTurn(0.1 + 0.1 * wob(1.6, 9) + 0.42 * bite + 0.12 * drop + 0.24 * rage, 0, 0.03 * wob(1.3, 1)));
        // Arms, told as directions in the chest's own space: the upper one, then the lower, and the hand that hangs off it.
        [0, 1].forEach(i => {
            const s = i ? -1 : 1, b = RB.arm + 3 * i, a = Math.max(S.up[i] * alive, bite, 0.82 * rage), sw = Math.sin(tau * ph + (i ? 0 : Math.PI)) * k * (S.swing || 1) * (1 + 1.6 * rage), w = 0.09 * wob(1.2, 3 + i), side = v => [v[0] * s, v[1], v[2]];
            const mix = (p, r, t) => p.map((v, j) => v + (r[j] - v) * t), pull = ((ph + 0.5 * i) % 1 + 1) % 1, out_ = pull < 0.4 ? pcEase(pull / 0.4) : 1 - (pull - 0.4) / 0.6, r1 = mix([0.75, 0.43, -0.36], [0.25, 0.56, 0.72], out_), r2 = mix([-0.12, 0.68, 0.48], [-0.06, 0.66, 0.74], out_), r3 = [0.05, 0.5, 0.85],
                low = (p, c) => (prone ? c : p), limp = (p, back, front) => (D && !prone ? mix(p, over < 0 ? back : front, drop) : p), d1 = limp(low(mix([0.2, 0.02 + 0.24 * sw, -1], [0.24 + w, 0.86, -0.34 + (0.1 + 0.16 * rage) * sw + w], a), r1), i ? [0.86, 0.02, -0.4] : [0.7, 0.06, -0.62], i ? [0.6, 0.1, 0.72] : [0.8, 0.04, -0.3]), d2 = limp(low(mix([0.1, 0.42 + 0.2 * sw, -0.95], [-0.14 + w, 0.97, 0.12 + 0.14 * w], a), r2), i ? [0.62, 0.02, 0.7] : [0.35, 0.12, -0.9], i ? [-0.25, 0.06, 0.95] : [0.5, 0.05, 0.7]), d3 = limp(low(mix([0.02, 0.5, -0.95], [-0.05, 0.86, -0.5 + 0.8 * w], a), r3), i ? [0.5, 0.1, 0.8] : [0.3, 0.1, -0.9], i ? [-0.2, 0.05, 0.95] : [0.4, 0.0, 0.8]);
            const p0 = J[b].slice(1), e0 = J[b + 1].slice(1), h0 = J[b + 2].slice(1), rest1 = pcSub(e0, p0), rest2 = pcSub(h0, e0), rest3 = [0.6838 * s, 0.1193, -0.7198], pole = side([1, -0.3, 0.12]), pole0 = side([0.55, -0.62, 0.55]);
            const c = M[RB.chest], fc = F[RB.chest], tc = T[RB.chest], shrug = [0, 0.012 + 0.02 * a, 0.012 * a], top = move(c, fc, tc, p0.map((v, j) => v + shrug[j]));
            let m1 = rbMul(c, rbAim(rest1, pole0, side(d1), pole)), elbow = move(m1, p0, top, e0), m2 = rbMul(c, rbAim(rest2, pole0, side(d2), pole)), wrist = move(m2, e0, elbow, h0), m3 = rbMul(c, rbAim(rest3, pole0, side(d3), pole));
            // A hand that is on something stays there: elbow and wrist follow from where it is.
            if (C && C.arms * alive > 0.01) {
                const g = C.arms * alive, z = S.size, T = [C.H[i][0], (C.H[i][1] - C.p) / z, (C.H[i][2] - C.base) / z + 0.045], to = wrist.map((v, j) => v + (T[j] - v) * g), out = pcNorm([0.8 * s, -0.25, 0.42]), [e1, w1] = rbBend(top, to, Math.hypot(...rest1), Math.hypot(...rest2), out), grip = pcNorm([0.12 * s, 0.94, -0.10 - 0.55 * (1 - C.H[i][3])]), back = pcNorm([0.25 * s, 0.12, 0.96]);
                const lie = rbVec(rbMul(c, rbAim(rest3, pole0, side(d3), pole)), pcNorm(rest3)); m1 = rbAim(rest1, pole0, pcSub(e1, top), out); elbow = e1; m2 = rbAim(rest2, pole0, pcSub(w1, e1), out); wrist = w1; m3 = rbAim(rest3, pole0, lie.map((v, j) => v + (grip[j] - v) * g), rbVec(m3, pcNorm(pole0)).map((v, j) => v + (back[j] - v) * g));
            }
            M[b] = m1; F[b] = p0; T[b] = top; M[b + 1] = m2; F[b + 1] = e0; T[b + 1] = elbow; M[b + 2] = m3; F[b + 2] = h0; T[b + 2] = wrist;
            // Legs: from the hip to where the foot is, the knee forward and a little out.
            const f = feet[i], g = RB.leg + 3 * i, hip = move(M[0], F[0], T[0], jt(g)), kn = jt(g + 1), an = jt(g + 2), foot = [an[0] * 0.92 + 0.012 * S.limp * s, f.y - 0.02 + 0.03 * S.limp * (i === bad ? -1 : 0), an[2] + f.z], out = D || prone ? rbVec(M[0], [Math.sin(f.out) * 0.9, 1, 0]) : [Math.sin(f.out) * 0.9, 1, 0]; let turn = f.roll;
            // Over something: the foot where it was put; a knee that is ahead of the hips goes out to its side, one behind them under it. Without legs to speak of they trail the hips.
            if (C && (C.legs > 0 || C.low)) {
                const g = (C.low ? hang : C.legs * alive), z = S.size, back = rbVec(M[0], [0.03 * s, 0, -0.80]), q = C.low ? hip.map((v, j) => v + back[j]) : [C.F[i][0], (C.F[i][1] - C.p) / z, (C.F[i][2] - C.base) / z + an[2]], ahead = C.low ? 0 : Math.max(0, Math.min(1, (C.F[i][1] - C.p + 0.12) / 0.3)), way = C.low ? rbVec(M[0], [0.1 * s, 1, 0]) : [0.35 * s + 1.15 * s * ahead, 1 - 0.45 * ahead, 0.28 * ahead];
                q.forEach((v, j) => { foot[j] += (v - foot[j]) * g; }); way.forEach((v, j) => { out[j] += (v - out[j]) * g; }); const far = Math.hypot(...pcSub(foot, hip)); turn += ((C.low ? 1.35 : far > 0.86 ? 0.85 : 1.25 * (1 - ahead) * Math.min(1, C.bend / 0.9)) - turn) * g;
            }
            const [knee, ankle] = rbBend(hip, foot, Math.hypot(...pcSub(kn, jt(g))), Math.hypot(...pcSub(an, kn)), out), fwd = [0, 1, 0];
            M[g] = rbAim(pcSub(kn, jt(g)), fwd, pcSub(knee, hip), out); F[g] = jt(g); T[g] = hip; M[g + 1] = rbAim(pcSub(an, kn), fwd, pcSub(ankle, knee), out); F[g + 1] = kn; T[g + 1] = knee; M[g + 2] = rbTurn(turn, 0, f.out); F[g + 2] = an; T[g + 2] = ankle;
        });
        // Out into the hall.
        const Y = q.tilt > 0.001 ? rbMul(rbTurn(0, 0, q.yaw), rbTurn(-1.5708 * q.tilt, 0, 0)) : rbTurn(0, 0, q.yaw), z = S.size, W = Y.map((v, i) => v * z * (i % 3 ? 1 : S.wide));
        for (let b = 0; b < J.length; b++) put(b, rbMul(W, M[b]), F[b], rbVec(W, T[b]).map((v, i) => v + [q.x, q.y, q.z || 0][i]));
    }

    // ── The picture ───────────────────────────────────────────────────
    //   skin, cloth, legs, hide, gear   a point of the sheet, a program a layer: the fine surface found from the lumps and a relief, then its colour
    //           (gloss in alpha, under a half: a hole) or its slope and shade
    //   fill    the sheet's gaps, from their neighbours, so nothing bleeds in from afar
    //   body    a body, its bones in a row of tPose: the slope turned with them, two lamps, the neon, the floor's glow
    //   speck   one far off: lit by the corner, not by the pixel
    //   shade   every body flattened onto the floor from its two lamps, twice each for a soft edge; floor puts that over the hall
    // tPose, a row a body: 18 bones of 3, then [the shirt's tint, skin], [lamp 1, how much of it gets there, 2 more for a fire], [lamp 2, same], [where it stands, -, how much lighter its trousers are], then three fresh
    // wounds [where, as it was sculpted, how wide; under 0: in its gear], then [which bones are gone, a bit each].
    // Long shaders take the driver minutes: one copy of everything heavy, in loops whose length (misc.w is 1) it cannot foresee.
    const RBL_LUMP = `
uniform highp sampler2D tLump,tLattice;uniform highp sampler3D tNoise;in vec3 P,N;flat in ivec4 R;flat in vec4 A;flat in int I;float what;vec3 q[9];float r[9];
float edge(float a,float b,float v){return smoothstep(a,b,v);}
float bump(float x,float w){x/=w;return exp(-x*x);}
vec4 ns(vec3 p){return texture(tNoise,p*.0625);}
float sl(vec3 p){return ns(p).z*2.-1.;}
void many(int n){for(int k=0;k<n*int(misc.w);k++){vec3 i=floor(q[k]),f=q[k]-i,u=f*f*f*(f*(f*6.-15.)+10.);float s=0.;for(int j=0;j<8;j++){ivec3 c=ivec3(j&1,(j>>1)&1,j>>2),z=(ivec3(i)+c)&31;vec3 w=mix(1.-u,u,vec3(c));s+=w.x*w.y*w.z*dot(texelFetch(tLattice,ivec2(z.x,z.y+32*z.z),0).xyz*2.-1.,f-vec3(c));}r[k]=s*1.6;}}
float seg(vec3 p,vec3 a,vec3 b){vec3 d=b-a,v=p-a;return length(v-d*clamp(dot(v,d)/dot(d,d),0.,1.));}
float lump(vec3 p,int i){vec4 a=texelFetch(tLump,ivec2(0,i),0),c=texelFetch(tLump,ivec2(1,i),0),n=texelFetch(tLump,ivec2(2,i),0);/*box*/vec3 d=c.xyz-a.xyz,v=p-a.xyz;float t=clamp(dot(v,d)/max(dot(d,d),1e-9),0.,1.);v-=d*t;
 float m=dot(v,n.xyz),l=length(v+n.xyz*m*(1./n.w-1.));return (l-mix(a.w,c.w,t))*l/max(length(v+n.xyz*m*(1./(n.w*n.w)-1.)),1e-6);}
float body(vec3 p){if(R.y<1)return dot(p-P,normalize(N));float d=9.,b=9.;what=0.;for(int i=R.x;i<R.x+R.y;i++){vec4 k=texelFetch(tLump,ivec2(3,i),0);float e=lump(p,i),z=max(k.x,1e-6),s=k.y,h=max(z-abs(d-s*e),0.)/z;if(s>0.?e<b:-e>d-z*.3){b=s*e;what=k.w;}d=s>0.?min(d,e)-h*h*z*.25:max(d,-e)+h*h*z*.25;}return d;}
// Wounds: how deep in one (1 its middle, 0 its edge, less outside), and whether something runs down from it here.
vec2 hurt(vec3 p){vec2 o=vec2(-9.,0.);float t=(ns(p*46.+5.).y-.5)*1.15+sl(p*170.)*.16;for(int i=8;i<8+int(misc.y);i++){vec4 w=Mt[i];vec3 d=p-w.xyz;o.x=max(o.x,1.-length(d)/w.w-t);
 vec4 h=texelFetch(tLattice,ivec2(int(floor(d.x/.011))&31,i*3),0);float L=w.w*(.8+6.*h.z*h.z),y=-d.z,a=(fract(d.x/.011)-.5-.4*(h.y-.5))*.011+.0012*sin(y*60.+h.y*20.);if(h.x<.7&&y>0.&&abs(d.x)<w.w*.8&&abs(d.y)<w.w*1.3)o.y=max(o.y,edge(.0007,-.0007,length(vec2(a,max(y-L,0.)))-.0012-.0022*h.w));}return o;}
// Runs of blood, a column each w wide: x across, y how far below their start, len the longest.
float runs(float x,float y,float w,float len,int s){vec4 h=texelFetch(tLattice,ivec2(int(floor(x/w))&31,s),0);float L=len*(.12+.88*h.z*h.z),t=clamp(y/L,0.,1.),a=(fract(x/w)-.5-.45*(h.y-.5))*w+w*.10*sin(y*52.+h.y*20.);return h.x>.66||y<0.?0.:edge(.0007,-.0007,length(vec2(a,max(y-L,0.)))-w*(.09+.17*h.w)*mix(.7,1.15,t*t));}
// How far open the shirt is: over 0 skin shows. The V of a collar, or a round neck.
float gap(vec3 p){if(Mt[15].y>.5)return p.z-Mt[15].x+.6*(p.y+.05)-5.*p.x*p.x;float z=p.z-Mt[15].x;return p.y>.02?min(z,z*.6-abs(p.x-.004)):-1.;}
float sleeve(vec3 p){return (abs(p.x)-.178)/.375-(p.x>0.?Mt[4].w:Mt[6].w);}
float drops(vec3 p,float f,float n){vec3 z=p*f;ivec3 k=ivec3(floor(z-.5));float s=0.;for(int j=0;j<8*int(misc.w);j++){ivec3 c=k+ivec3(j&1,(j>>1)&1,j>>2),e=(c+ivec3(5,9,2))&31;vec4 h=texelFetch(tLattice,ivec2(e.x,e.y+32*e.z),0);if(h.w>n)continue;s=max(s,edge(1.,.75,length(z-vec3(c)-.25-.5*h.xyz)/(.07+.36*h.x*h.x)));}return s;}
`;
    // Mt, for a skin: 0 tone, how much hair · 1 blotches, how far gone · 2 hair · 3 shirt, its pattern (0 plain, 1 stripes, 2 checks, 3 a band) · 4 its second
    // colour, where the right sleeve ends (0 the shoulder, 1 the wrist) · 5 trousers, 1: denim · 6 shoes, the left sleeve · 7 seed, how bloody ·
    // 8–13 wounds, their size · 14 tie, whether there is one · 15 how low the collar opens, 1: none, a round neck. misc: colour or slope, wounds, steps, 1.
    // Then, once the point is found: c its colour, gl its gloss, wet and old the blood on it.
    const RBL_MAIN = `
void main(){vec3 p=P,m=normalize(N),n=m,g=vec3(0);float rel=0.,at=0.,dip=0.;
 // Four steps onto the surface, four round it for its slope, one off it for how hollow it is, one back.
 for(int i=0;i<int(misc.z);i++){vec3 k=.57735*(2.*vec3(((i+3)>>1)&1,(i>>1)&1,i&1)-1.),x=i<4||i>8?p:i<8?p+k*STEP:p+n*OFF;float d=body(x);if(i==0||i>3)rel=relief(x);d-=rel;
  if(i<4){p-=m*clamp(d,-.014,.014)*.92;at=what;}else if(i<8){g+=k*d;if(i==7)n=normalize(g+m*1e-6);}else if(i==8)dip=clamp((d-OFF)/.0012,-1.,1.);}
 float s=0.,w=1.;for(int i=0;i<6*int(misc.w);i++){float h=.004*exp2(float(i)),d=9.;for(int j=R.z;j<R.z+R.w;j++)d=min(d,lump(p+n*h,j));s+=w*max(0.,h-d)/h;w*=.8;}float ao=clamp(1.-.4*s,0.,1.);
 if(misc.x>.5){o=vec4(n*.5+.5,ao*(.80+.20*clamp(1.+dip,0.,1.)));return;}
 vec3 c,a=vec3(abs(p.x),p.yz),sd=Mt[7].xyz;float gl=.25,cut=1.,gore=Mt[7].w,wet=0.,old=0.;vec2 u=hurt(p);what=at;
 paint(p,a,n,ao,dip,sd,gore,u,c,gl,cut,wet,old);
 // Wounds, over all of it; then the blood: fresh is dark and wet, old is brown and dull.
 if(u.x>-1.5&&SOFT){float k=edge(-1.1,-.05,u.x);c=mix(c,c*vec3(.70,.44,.46),.8*k*SKIN);wet=max(wet,(1.-SKIN)*gore*edge(-.6,-.3,u.x+.3*sl(p*40.)));float i=edge(-.02,.05,u.x);
  vec3 f=mix(vec3(.27,.05,.042),vec3(.40,.115,.085),edge(-.2,.5,sl(vec3(p.xy*70.,p.z*190.))));f=mix(f,vec3(.46,.33,.21),.4*edge(.44,.62,sl(p*95.+4.)));c=mix(c,mix(f,vec3(.12,.012,.012),edge(.25,.8,u.x)),i);gl=mix(gl,.62,i);wet*=1.-.8*i;old*=1.-i;}
 wet=clamp(max(wet,u.y*gore),0.,1.);old=clamp(old,0.,1.)*(1.-wet);float dry=edge(.34,.66,ns(p*21.+7.).y);
 c=mix(c,mix(c*.4,vec3(.215,.085,.06),.75),old*.9);c=mix(c,mix(vec3(.27,.016,.016),vec3(.175,.030,.024),dry)*mix(.66+.34*ns(p*60.).x,.86+.28*ns(p*60.).x,SKIN),wet*.96);gl=mix(gl,mix(.86,.5,dry)*mix(.36,1.,SKIN),wet);
 o=vec4(c,cut<.5?0.:.55+.45*clamp(gl,0.,1.));}`;
    const RBL_SKIN = `
const float STEP=.0005,OFF=.0025,SKIN=1.;const bool SOFT=true;
// A riot officer's hood, torn open round the mouth and over a cheek, and his gloves: 1 where they still cover.
float hood(vec3 p){if(Mt[15].z<.5||I>1)return 0.;if(I==1)return edge(-.0015,.0015,p.z-1.476-.008*sl(p*40.));if(p.y<0.)return 1.;
 float n=.013*sl(p*26.+Mt[7].zxy)+.005*sl(p*70.),e=length(vec2(max(abs(p.x)-.036,0.),(p.z-1.665)*1.1))-.0205,m=length((p-vec3(-.012,.085,1.590))*vec3(.78,.55,.95))-.040,k=length(p-vec3(.058,.05,1.625))-.033;return edge(-.0012,.0012,min(e,min(m,k)-n));}
float glove(vec3 p){if(Mt[15].w<.5||!(I>3&&I<10||I>11))return 0.;float s=sign(p.x);return edge(.003,-.003,dot(p-vec3(s*.553,.008,1.032),vec3(s*.6838,.1193,-.7198))-.146-.03*sl(p*19.+Mt[7].xyz)-.012*sl(p*60.));}
float hairline(vec3 p){float x=abs(p.x);return p.z-(1.736-.078*edge(.082,.028,p.y)-.052*edge(.012,-.06,p.y)-.02*edge(.045,.066,x)*edge(.04,.0,p.y))-(x>.0745&&p.z<1.697?1.:0.);}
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
  h-=.0026*bump(seg(a,vec3(.0165,.095,1.632),vec3(.038,.073,1.592)),.0036)+.0016*bump(length((a-vec3(.0315,.078,1.665))*vec3(.85,1.,1.))-.0215,.0026)*step(a.z,1.66);h=mix(h,.0040+.0022*r[7]+.0009*r[8],m);}
 else if(I==1){h-=.0010*pow(1.-abs(r[5]),6.)*edge(1.45,1.5,p.z);h+=.0022*sin(p.z*190.+3.*r[0])*edge(1.43,1.39,p.z)*edge(.02,.05,a.x);}
 float k=max(hood(p),glove(p));
 return mix(h-.0010*peel(p)*(1.-m),.0019+.0011*r[0]+.0004*r[1]+.00018*sin(p.z*2100.)*sin(p.x*2100.),k)+step(-.6,u.x)*(-.0065*edge(0.,.45,u.x)+.0012*bump(u.x+.03,.07)+.0012*r[1]*edge(.0,.2,u.x));}
void paint(vec3 p,vec3 a,vec3 n,float ao,float dip,vec3 sd,float gore,vec2 u,out vec3 c,inout float gl,inout float cut,inout float wet,inout float old){float rot=Mt[1].w,at=what,v=min(1.,vein()),front=step(.0,p.y);
 c=mix(Mt[0].rgb,Mt[1].rgb,edge(.40,.62,ns(p*15.+sd).y));c=mix(c,vec3(.45,.30,.33),(.30+.35*rot)*edge(.50,.66,ns(p*10.+9.+sd).y));c=mix(c,vec3(.60,.55,.36),.3*edge(.54,.68,ns(p*19.+3.+sd).y));
 c=mix(c,vec3(.34,.31,.41),.5*v);c*=.92+.16*ns(p*330.).x;float pl=peel(p);c=mix(c,mix(vec3(.40,.20,.16),vec3(.23,.12,.10),edge(.45,.6,ns(p*60.).y)),.65*pl);gl=.30-.1*pl;
 vec3 e=a-vec3(.0315,.080,1.6645);c=mix(c,c*vec3(.34,.22,.26),.9*exp(-dot(e,e)/.00040));c*=mix(vec3(.58,.46,.43),vec3(1),edge(.15,.85,ao));c*=1.-.25*max(0.,-dip);
 if(at>.5&&at<1.5){float k=pow(abs(cos(3.14159*p.x/.0079)),8.);c=mix(vec3(.80,.73,.54),vec3(.44,.30,.16),.7*edge(.40,.66,ns(p*vec3(80.,80.,36.)).y)+.3*k);c*=1.-.6*k;gl=.72;c=mix(c,vec3(.20,.055,.05),edge(.0028,.0056,abs(p.z-(p.z>1.592?1.6034:1.5810))));old=.5*edge(.48,.62,ns(p*70.).y);wet=.55*gore*edge(.35,.6,sl(p*120.))*k;return;}
 if(at>1.5&&at<2.5){c=vec3(.17,.035,.035)*(.6+.8*ns(p*130.).x);gl=.80;return;}
 if(at>2.5&&at<3.5){vec3 d=normalize(a-vec3(.0312,.0705,1.6632));float t=length(d.xz-vec2(-.05,.0));c=mix(vec3(.76,.72,.60),vec3(.60,.24,.20),.65*edge(.80,.97,1.-abs(sl(p*210.)))*edge(.45,.8,t));c=mix(mix(vec3(.60,.67,.66),vec3(.74,.77,.72),ns(p*500.).x),c,edge(.42,.48,t));c=mix(c,vec3(.30,.33,.35),.75*edge(.055,.0,abs(t-.45)));c=mix(vec3(.17,.18,.19),c,edge(.13,.19,t));c*=edge(.0,.5,ao);gl=.97;return;}
 if(at>3.5){c=mix(c,vec3(.33,.22,.20),.6)*(.75+.5*ns(vec3(p.x*420.,p.yz*60.)).x);gl=.38;}
 if(I==0){float k=hair(p);c=mix(c,Mt[2].rgb*(.62+.55*edge(-.5,.6,r[8])+.25*r[7]),k);gl=mix(gl,.14,k);c=mix(c,Mt[2].rgb*1.6,.24*edge(.40,.66,ns(p*430.).x)*edge(1.628,1.60,p.z)*edge(1.54,1.555,p.z)*edge(.0,.03,p.y)*step(.35,Mt[0].w));wet+=gore*k*edge(.50,.58,ns(p*17.+sd.zxy).y)*.8;}
 if(I>3&&I<10||I>11&&I<18){float t=dot(p-vec3(sign(p.x)*.553,.008,1.032),vec3(sign(p.x)*.6838,.1193,-.7198));c=mix(c,vec3(.20,.15,.12),.6*edge(.10,.19,t)*edge(.35,.55,ns(p*50.).y));wet+=gore*edge(.0,.10,sl(p*21.+sd)*.5+sl(p*60.)*.25+1.6*edge(.05,.17,t)-.62);}
 if(I==3||I==11){wet+=gore*edge(.0,.08,sl(p*vec3(19.,19.,11.)+sd)*.6+sl(p*52.)*.25-.36+.5*edge(1.12,1.04,p.z));old+=gore*edge(.0,.1,sl(p*14.+sd.yzx)-.30);}
 // Round the mouth, down the chin and the throat.
 vec3 m=p-vec3(.004,.082,1.583);float d=length(m*vec3(1.,.55,.9));wet+=gore*edge(.0025,-.0025,d-.022-.024*sl(p*30.+sd)-.008*sl(p*85.))*front*step(.35,abs(sl(p*vec3(150.,150.,60.)))+edge(.034,.022,d))*(at>3.5?.55:1.);
 if(p.z<1.582)wet+=gore*front*runs(p.x+.0015*sl(p*30.),1.582-p.z,.0105,.20,90)*edge(.034,.030,abs(m.x));wet+=.9*gore*drops(p,95.,.12)*edge(.11,.03,d);old+=.8*gore*drops(p+3.,60.,.08)*edge(.16,.05,d);
 // Under cloth there is nothing to see; at its edge, its shadow.
 float k=I==1?gap(p):sleeve(p);if(I==1){if(k<-.045&&(p.z<1.44||a.x>.095))cut=0.;c*=mix(.5,1.,max(edge(-.04,.03,k),edge(1.45,1.49,p.z)));}else if(I==2||I==3||I==10||I==11){if(k<-.14)cut=0.;c*=mix(.5,1.,edge(-.03,.12,k));}
 k=max(hood(p),glove(p));c=mix(c,(I<2?vec3(.094,.098,.108):vec3(.10,.092,.086))*(.74+.5*ns(p*vec3(200.,200.,80.)).x)*(1.-.3*max(0.,-dip)),k);c=mix(c,vec3(.27,.24,.20),.3*k*edge(.5,.68,ns(p*16.+sd).y));gl=mix(gl,I<2?.05:.3,k);}`;
    const RBL_CLOTH = `
const float STEP=.0013,OFF=.0025,SKIN=0.;const bool SOFT=true;
// Cloth hangs in soft tubes that run along x, meander and fade: a pair of noises each.
#define TUBE(i,x,along,round,bend,off) {vec3 z=p+W*bend+off;z=z*round+(x)*dot(z,x)*(along-round)+sd;q[i]=z;q[i+1]=z*1.7+11.;}
float tube(int i){return pow(1.-min(1.,abs(r[i])*1.5),3.)*.62+pow(1.-min(1.,abs(r[i+1])*1.5),3.)*.38-.3;}
float slack(vec3 p){vec3 sd=vec3(3.1,7.7,1.3),W=vec3(0);float t=(abs(p.x)-.178)/.375;for(int k=0;k<1+int(misc.w);k++){if(k==0){q[0]=p*7.+sd;q[1]=q[0]+31.7;q[2]=q[0]+71.3;}else{W=vec3(r[0],r[1],r[2]);
  if(I==18){TUBE(0,vec3(0,0,1),4.2,13.,.045,0.)vec3 x=normalize(vec3(sign(p.x)*.75,0,1.));TUBE(2,x,5.,17.,.03,7.)TUBE(4,vec3(1,0,0),4.,19.,.035,3.)}else TUBE(0,A.xyz,24.,8.,.03,0.)q[6]=p*48.;}many(7);}
 if(I==30)return what<1.5?.0004*r[6]:.0012*r[6];if(I==18){float k=edge(1.18,.9,p.z);return .0105*tube(0)*(.5+.8*k)+.0065*tube(2)*(1.-k)*edge(0.,.035,abs(p.x))+.0060*tube(4)*bump(p.z-1.1,.07)+.0007*r[6];}
 return .0080*tube(0)*(.5+.9*bump(t-.56,.15)+.7*bump(t-.02,.13)+.5*edge(.8,1.,t))+.0007*r[6];}
vec3 button(vec3 p){return vec3(p.x-.004,0.,mod(p.z-.02,.088)-.044);}
float relief(vec3 p){float h=slack(p);vec2 u=hurt(p);
 if(I==18&&Mt[15].y>.5)h+=.0013*edge(-.021,-.019,gap(p))*(1.+.35*sin(atan(p.x,p.y+.03)*150.));
 if(I==18&&p.y>.03&&Mt[15].y<.5){float x=abs(p.x-.004),t=length(button(p));h+=.0011*edge(.0165,.0155,x)-.0007*bump(x-.0125,.0011)+.0016*edge(.0062,.0052,t)-.0012*edge(.0011,.0007,abs(t-.0022));vec3 k=p-vec3(.078,0.,1.335);float d=max(abs(k.x)-.038,abs(k.z)-.044+.012*abs(k.x)/.038);h+=.0009*edge(.0008,-.0008,d)-.0006*bump(d+.004,.001);}
 if(I>18&&I<23){float t=(abs(p.x)-.178)/.375;h+=.0010*edge(.952,.958,t)-.0006*bump(t-.965,.004);}
 return h+step(-.4,u.x)*(-.007*edge(.0,.22,u.x)+.0016*bump(u.x+.02,.05));}
void paint(vec3 p,vec3 a,vec3 n,float ao,float dip,vec3 sd,float gore,vec2 u,out vec3 c,inout float gl,inout float cut,inout float wet,inout float old){float t=I==18||I==30?0.:(a.x-.178)/.375,front=edge(-.02,.06,p.y);c=Mt[3].rgb;gl=.08;
 if(I==30&&what<1.5){c=mix(Mt[14].rgb,Mt[14].rgb*.45+vec3(.16,.15,.13),.55*edge(.42,.5,abs(fract((p.z+p.x*.8)*31.)-.5)*2.));gl=.30;if(Mt[14].w<.5)cut=0.;}
 else{float v=I==18?(p.y>0.?p.x:p.x+.006):dot(p,normalize(cross(A.xyz,vec3(0,1,0)))),y=I==18?p.z:dot(p,A.xyz);if(Mt[3].w>.5&&Mt[3].w<1.5)c=mix(c,Mt[4].rgb,.8*edge(.62,.72,abs(fract(v*82.)-.5)*2.));if(Mt[3].w>2.5&&I==18)c=mix(c,Mt[4].rgb,edge(.003,-.003,abs(abs(p.z-1.29)-.032)-.022));if(Mt[3].w>1.5&&Mt[3].w<2.5){float i=edge(.45,.5,abs(fract(v*17.)-.5)*2.),j=edge(.45,.5,abs(fract(y*17.)-.5)*2.);c=mix(c,Mt[4].rgb,.5*(i+j))*(1.-.25*i*j);}
  if(I==18&&p.y>.03&&p.z<1.41&&Mt[15].y<.5&&length(button(p))<.0056){c=vec3(.72,.69,.62);gl=.45;}
  if(I==18&&(gap(p)+.004*sl(p*60.)>0.||p.z<.905+.030*sl(vec3(p.xy*22.,2.))+.012*sl(p*70.)))cut=0.;if(I>18&&I<23&&sleeve(p)>.045*sl(p*34.+sd)+.02*sl(p*90.))cut=0.;if(I==30&&Mt[15].y>.5)cut=0.;}
 // Grime and sweat; what he had for lunch, down the front; splashes.
 c=mix(c,c*vec3(.55,.47,.36),clamp(.8*edge(.44,.66,ns(p*9.+sd).y)+.45*max(0.,-dip)+.35*edge(.62,.38,ao),0.,1.));c*=.90+.12*ns(p*420.).x;
 if(I==18||I==30){float d=length((p.xz-vec2(.008,1.385))/vec2(.078,.115))*.09-.09+.036*sl(p*11.+sd)+.017*sl(p*26.)+.007*sl(p*70.);wet+=gore*front*edge(.004,-.003,d)*(.93+.1*edge(-.006,.0,d));wet+=gore*front*runs(p.x+.002*sl(p*24.),1.335-p.z+.05*sl(vec3(p.x*30.,2.,0.)),.0165,.40,91)*edge(.078,.07,abs(p.x));}
 else wet+=gore*edge(.0,.05,sl(p*10.+sd)*.6+sl(p*28.)*.25-.42+.4*edge(.5,1.,t));old+=gore*(drops(p+sd,40.,.12)*.9+.8*edge(.0,.04,sl(p*8.+sd.zxy)*.7+sl(p*25.)*.22-.46));wet+=gore*drops(p+sd*2.,92.,.09)*.9;}`;
    const RBL_LEGS = `
const float STEP=.0013,OFF=.0025,SKIN=0.;const bool SOFT=true;
#define TUBE(i,x,along,round,bend,off) {vec3 z=p+W*bend+off;z=z*round+(x)*dot(z,x)*(along-round)+sd;q[i]=z;q[i+1]=z*1.7+11.;}
float tube(int i){return pow(1.-min(1.,abs(r[i])*1.5),3.)*.62+pow(1.-min(1.,abs(r[i+1])*1.5),3.)*.38-.3;}
float relief(vec3 p){vec3 sd=vec3(3.1,7.7,1.3),W=vec3(0);float knee=bump(p.z-.49,.13);for(int k=0;k<1+int(misc.w);k++){if(k==0){q[0]=p*7.+sd;q[1]=q[0]+31.7;q[2]=q[0]+71.3;}else{W=vec3(r[0],r[1],r[2]);float al=mix(7.,21.,max(knee,edge(.24,.08,p.z)));TUBE(0,vec3(0,0,1),al,8.5,.035,0.)q[2]=p*42.;}many(3);}
 float x=abs(p.x)-mix(.118,.09,edge(.1,.92,p.z)),h=.0090*tube(0)*(.45+.9*bump(p.z-.49,.10)+1.2*edge(.24,.07,p.z)+.6*edge(.72,.86,p.z))+.0008*r[2];vec2 u=hurt(p);
 return h+.0012*bump(x,.0035)*step(0.,p.y)*(1.-Mt[5].w)*edge(.1,.25,p.z)-.0011*Mt[5].w*bump(p.y+.004,.0016)*step(0.,x)+step(-.4,u.x)*(-.007*edge(.0,.22,u.x)+.0016*bump(u.x+.02,.05));}
void paint(vec3 p,vec3 a,vec3 n,float ao,float dip,vec3 sd,float gore,vec2 u,out vec3 c,inout float gl,inout float cut,inout float wet,inout float old){float k=ns(p*vec3(300.,300.,40.)).x,front=step(0.,p.y);c=Mt[5].rgb;gl=.07;
 if(Mt[5].w>.5){c*=.72+.5*k;c=mix(c,c*1.55+.05,.55*edge(.35,.65,ns(p*6.).y+.35*bump(p.z-.52,.12)*front-.12));}else c*=.92+.14*k;
 c=mix(c,vec3(.36,.30,.23),.62*edge(.42,.66,ns(p*8.+sd).y+.42*edge(.3,.03,p.z)+.22*bump(p.z-.47,.06)*front-.08));c*=(1.-.35*max(0.,-dip))*mix(.55,1.,edge(.93,.865,p.z));old+=gore*(drops(p+sd,30.,.12)+.8*edge(.0,.05,sl(p*7.+sd*1.7)*.7+sl(p*22.)*.25-.40));
 wet+=gore*front*runs(p.x+.002*sl(p*20.),.90-p.z,.021,.42,92)*step(.5,ns(vec3(p.x*14.,0.,0.)+sd).x)+gore*drops(p+sd*2.,80.,.06);if(p.z<.052+.020*sl(vec3(p.xy*30.,1.)+sd)+.010*sl(p*80.))cut=0.;}`;
    const RBL_HIDE = `
const float STEP=.0008,OFF=.0025,SKIN=0.;const bool SOFT=false;
float relief(vec3 p){q[0]=p*36.;q[1]=vec3(p.x*14.,p.y*70.,p.z*20.);q[2]=p*vec3(30.,90.,90.);many(3);float x=abs(p.x)-.124,h=.0009*r[0]-.0022*bump(p.z-.0185,.0022)-.0012*pow(1.-abs(r[1]),5.)*bump(p.y-.075,.03);if(p.z>.05&&p.y>.03&&p.y<.11)h+=.0021*edge(.0024,.0014,abs(mod(p.y+abs(x)*.35,.016)-.008))*edge(.022,.018,abs(x));return h;}
void paint(vec3 p,vec3 a,vec3 n,float ao,float dip,vec3 sd,float gore,vec2 u,out vec3 c,inout float gl,inout float cut,inout float wet,inout float old){float k=ns(p*20.+sd).y;c=Mt[6].rgb;gl=.50;if(p.z<.017){c=vec3(.15,.13,.12);gl=.2;}
 c=mix(c,vec3(.40,.34,.27),.6*edge(.44,.66,k+.25*edge(.09,.0,p.z)));gl*=1.-.7*edge(.47,.62,k);c=mix(c,c*2.+.04,.35*edge(.72,.9,1.-abs(r[2]))*edge(.1,.17,p.y));old+=gore*drops(p+sd,45.,.16);}`;
    // Mt, for the gear: 0 nylon · 1 webbing · 2 plastic · 3 the helmet · 4 rubber · 5 metal · 7 seed, how bloody · 8–13 where it was hit, how wide · 15 how often.
    const RBL_GEAR = `
uniform sampler2D tWord;const float STEP=.0008,OFF=-.0035,SKIN=0.;const bool SOFT=false;
float word(vec2 u,float row){return u.x<0.||u.x>1.||u.y<0.||u.y>1.?0.:textureLod(tWord,vec2(u.x,(row+1.-u.y)*.5),0.).a;}
// What is printed on it: chest, back, a number on the helmet's sides.
float says(vec3 p){if(I==32&&p.y>.1)return word(vec2(.086-p.x,p.z-1.342)/vec2(.172,.044),0.);if(I==33)return word(vec2(p.x+.13,p.z-1.336)/vec2(.26,.068),0.);
 if(I==31&&abs(p.x)>.06){vec2 u=vec2((p.x>0.?p.y:-p.y)+.066,p.z-1.722)/vec2(.066,.042);return u.x>1.?0.:word(vec2(u.x*.25,u.y),1.);}return 0.;}
float relief(vec3 p){vec3 sd=Mt[7].xyz;q[0]=p*11.+sd;q[1]=p*64.;q[2]=p*vec3(13.,13.,110.)+sd;many(3);if(I==40)return 0.;float h=0.;int w=int(what+.5);
 if(w==1){h=.0013*r[0]+.0003*r[1]+.00012*sin(p.x*2500.)*sin(p.z*2500.);if((I==32||I==33)&&p.z<1.325)h+=.0013*edge(.0128,.0116,abs(mod(p.z,.038)-.019))*(1.-bump(mod(p.x,.038)-.019,.0016));}
 else if(w==2)h=.0008+.0002*sin(p.z*1700.)+.0004*r[1];
 else if(w==3)h=.0004*r[0]-.0017*bump(mod(I==35||I==36?dot(p,A.xyz):p.z,.036)-.018,.0017)-.0005*edge(.93,.99,1.-abs(r[2]));
 else if(w==4)h=.0005*r[0]-.0004*edge(.93,.985,1.-abs(r[2]));else if(w==5)h=.0003*r[1];
 h+=.0005*says(p);for(int i=0;i<int(Mt[15].x)*int(misc.w);i++){vec4 m=Mt[8+i];float l=length(p-m.xyz)/m.w;h+=m.w*(.2*bump(l-1.2,.28)-.7*edge(1.,.35,l));}return h;}
void paint(vec3 p,vec3 a,vec3 n,float ao,float dip,vec3 sd,float gore,vec2 u,out vec3 c,inout float gl,inout float cut,inout float wet,inout float old){int w=int(what+.5);float k=ns(p*24.+sd).y;
 // The visor: clear where gl is over .85; starred by a shot, a piece of it gone.
 if(I==40){float s=atan(p.x,p.y+.006)*.13,l=length(vec2(s+.030,p.z-1.668)),t=atan(p.z-1.668,s+.030),y=abs(fract(t*1.75+.09*sin(l*95.+sd.x)+.05*sin(l*260.))-.5)/1.75*l,e=edge(.0013,.0004,y)*edge(.075,.035,l+.03*k);
  e=max(e,edge(.0012,.0004,abs(l-.017-.003*sin(t*5.)))*step(.42,fract(t*1.1)));e=max(e,.8*edge(.0012,.0004,abs(l-.036-.005*sin(t*4.+1.)))*step(.55,fract(t*.9+.3)));
  if(l<.0052||p.z<1.600+.034*edge(-.022,.030,s)-.004*edge(-.05,-.10,s)+.020*abs(fract(s*29.+.2)-.5)*2.)cut=0.;c=vec3(.10,.118,.135);gl=.97;if(e>.3){c=vec3(.74,.79,.82);gl=.3;}if(p.z>1.708){c=vec3(.07);gl=.35;}
  wet=gore*max(drops(p,64.,.16),.9*drops(p+sd,34.,.05));return;}
 c=w==1?Mt[0].rgb:w==2?Mt[1].rgb:w==3?Mt[2].rgb:w==4?Mt[3].rgb:w==5?Mt[4].rgb:Mt[5].rgb;gl=w==1?.10:w==2?.16:w==3?.44:w==4?.40:w==5?.24:.78;c*=.86+.26*ns(p*90.).x;
 // Worn pale along its edges, scratched, dusty; what is printed on it, flaking.
 float e=edge(.15,.8,dip+.8*(k-.5))*(w==5?.15:1.);c=mix(c,w==1||w==2?c*1.9+.03:vec3(.36,.36,.35),.6*e);if(w==3||w==4)c=mix(c,vec3(.42,.41,.39),.7*edge(.94,.985,1.-abs(r[2]))*step(.5,ns(p*13.).x));
 c=mix(c,vec3(.37,.32,.26),.27*edge(.44,.64,k+.12*n.z-.04));c=mix(c,vec3(.82,.81,.76)*(.78+.34*ns(p*70.).x),says(p)*edge(.32,.44,ns(p*44.+2.).y));
 for(int i=0;i<int(Mt[15].x)*int(misc.w);i++){vec4 m=Mt[8+i];vec3 d=p-m.xyz;float l=length(d)/m.w;c=mix(c,vec3(.45,.44,.42),.85*edge(1.9,1.15,l+.5*sl(p*150.)));c=mix(c,vec3(.03),edge(.62,.35,l));}
 c*=1.-.4*max(0.,-dip);wet+=gore*edge(.0,.05,sl(p*9.+sd)*.6+sl(p*30.)*.25-.44);wet+=gore*drops(p+sd,58.,.10);old+=gore*drops(p+sd*2.,30.,.10);if(I==32)wet+=gore*step(.05,p.y)*runs(p.x+.002*sl(p*20.),1.455-p.z,.021,.30,93)*edge(.09,.07,abs(p.x));}`;
    const RB_BOX = 'if(n.w>1.5){vec3 q=p-a.xyz,w=n.xyz;float l=length(w.xy);vec3 X=l>1e-3?vec3(w.y,-w.x,0.)/l:vec3(1,0,0);float u=dot(q,X);vec3 e=abs(vec3(u,dot(q,w)+c.w*u*u,dot(q,cross(X,w))))-c.xyz+a.w;return length(max(e,0.))+min(max(e.x,max(e.y,e.z)),0.)-a.w;}';
    // A corner on a bone that is gone goes to the joint where the limb ends: what is left closes over it like a lid, C 0 at its rim, 1 in the middle. Texel 61: the bones that are
    // gone, a bit each; for a piece that has come off, the joint it came off at, plus one: there all the rest of the body goes. The neck is cut straight through, z up it.
    const RBL_LOST = 'const vec3 JT[18]=vec3[18](' + RB_BONES.map(b => 'vec3(' + b.slice(1).map(v => v.toFixed(3)).join() + ')').join() + ');vec4 gone(int r,int a,float z){vec4 l=texelFetch(tPose,ivec2(61,r),0);int m=int(l.x);if(m==0)return vec4(0);bool c=((m>>a)&1)==1,h=l.y>4.5&&l.y<5.5;if(a==3&&(h||(((m>>4)&1)==1&&l.y<.5)))c=h?z<1.55:z>1.55;if(!c)return vec4(0);int s=a<6?4:a<9?6:a<12?9:a<15?12:15,t=l.y>.5?int(l.y)-1:((m>>s)&1)==1?s:((m>>(s+1))&1)==1?s+1:s+2;vec4 j=vec4(JT[t],1);if(t==4)j.z=1.546;return vec4(dot(texelFetch(tPose,ivec2(t*3,r),0),j),dot(texelFetch(tPose,ivec2(t*3+1,r),0),j),dot(texelFetch(tPose,ivec2(t*3+2,r),0),j),1);}\n';
    const RBL_SRC = {
        ...Object.fromEntries([['skin', RBL_SKIN], ['cloth', RBL_CLOTH], ['legs', RBL_LEGS], ['hide', RBL_HIDE], ['gear', RBL_GEAR]].map(([k, f]) => [k, [RGL_HEAD + `uniform highp sampler2D tLump;layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec2 g;layout(location=3) in vec2 u;out vec3 P,N;flat out ivec4 R;flat out vec4 A;flat out int I;
void main(){P=p;N=n;I=int(g.x+.5);R=ivec4(texelFetch(tLump,ivec2(0,I),0)+.5);A=texelFetch(tLump,ivec2(1,I),0);gl_Position=vec4(u*2.-1.,-g.y*.4,1);}`, (k === 'gear' ? RBL_LUMP.replace('/*box*/', RB_BOX) : RBL_LUMP) + f + RBL_MAIN]])),
        fill: [RGL_HEAD + 'layout(location=0) in vec3 p;void main(){gl_Position=vec4(p.xy,0,1);}', `uniform highp sampler2D tSheet;
void main(){ivec2 z=textureSize(tSheet,0),q=ivec2(gl_FragCoord.xy);o=texelFetch(tSheet,q,0);if(o!=vec4(0))return;float b=99.;for(int j=-4;j<5;j++)for(int i=-4;i<5;i++){float d=float(i*i+j*j);if(d>=b)continue;vec4 c=texelFetch(tSheet,clamp(q+ivec2(i,j),ivec2(0),z-1),0);if(c!=vec4(0)){b=d;o=c;}}}`],
        body: [RGL_HEAD + `uniform highp sampler2D tPose;uniform int who[40];layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec4 s;layout(location=3) in vec2 u;out vec3 P,X,Y,Z;out vec2 U;out vec4 R;out float C;flat out int B;
`+RBL_LOST+`void main(){int r=who[gl_InstanceID],a=int(s.x)*3,b=int(s.y)*3;vec4 x=mix(texelFetch(tPose,ivec2(b,r),0),texelFetch(tPose,ivec2(a,r),0),s.z),y=mix(texelFetch(tPose,ivec2(b+1,r),0),texelFetch(tPose,ivec2(a+1,r),0),s.z),z=mix(texelFetch(tPose,ivec2(b+2,r),0),texelFetch(tPose,ivec2(a+2,r),0),s.z);
 X=x.xyz;Y=y.xyz;Z=z.xyz;P=vec3(dot(x,vec4(p,1)),dot(y,vec4(p,1)),dot(z,vec4(p,1)));U=u;R=vec4(p,s.w);B=r;vec4 g=gone(r,int(s.x),p.z);C=g.w;if(g.w>.5)P=g.xyz;gl_Position=M*vec4(P,1);}`,
            `uniform highp sampler2DArray tBody;uniform highp sampler2D tPose;in vec3 P,X,Y,Z;in vec2 U;in vec4 R;in float C;flat in int B;
// How deep in the mouth: behind the teeth or between the rows, where the sheet shows what is before it.
float deep(){vec3 p=R.xyz;if(R.w>.1||abs(p.x)>.031||p.z<1.568||p.z>1.61)return 0.;float y=.0835-23.*p.x*p.x-p.y;return max(smoothstep(.003,.0065,y),smoothstep(.0088,.0062,abs(p.z-1.5922))*smoothstep(-.002,.001,y));}
void main(){vec4 V=texelFetch(tPose,ivec2(54,B),0),L0=texelFetch(tPose,ivec2(55,B),0),L1=texelFetch(tPose,ivec2(56,B),0),Fl=texelFetch(tPose,ivec2(57,B),0);float y=R.w>3.5?float(textureSize(tBody,0).z-2):V.w*2.;vec4 a=texture(tBody,vec3(U,y)),b=texture(tBody,vec3(U,y+1.));float k=clamp((a.a-.4)/max(fwidth(a.a),.02)+.5,0.,1.);if(C>.01)k=1.;if(k<.1)discard;if(R.w>4.5&&a.a>.93)k*=.42;
 vec3 n=b.xyz*2.-1.;n=normalize(vec3(dot(X,n),dot(Y,n),dot(Z,n)));float ao=b.a,gl=clamp((a.a-.55)/.45,0.,1.),dist=distance(eye.xyz,P);if(!gl_FrontFacing){n=-n;ao*=.35;}
 float in_=deep(),dye=R.w<.8||R.w>3.5?0.:smoothstep(.45,.8,a.g/max(a.r,.01))*(R.w>1.2&&R.w<1.4?Fl.w:1.);vec3 c=a.rgb*a.rgb;if(R.w>1.2&&R.w<1.4)c=mix(c,vec3(dot(c,vec3(.4,.45,.15))*1.12),Fl.w);c=mix(c*mix(vec3(1),R.w<1.5?V.rgb:vec3(1.+Fl.w),dye),vec3(.022,.004,.004),in_);vec3 v=(eye.xyz-P)/dist;ao*=1.-.6*in_;gl*=1.-in_;bool day=Sun[0].w>1.5;vec3 sk=day?max(mapAt(Fl.xy),vec3(.03)):vec3(0);Fl.rgb=lightAt(Fl.xy);
 // Where a limb ends: torn skin, flesh, the bone.
 if(C>.01){float q=fract(sin(dot(floor(R.xyz*190.),vec3(12.9,78.2,37.7)))*43758.5);c=mix(c,mix(vec3(.105,.008,.007),vec3(.028,.0015,.0015),q),smoothstep(.02,.16,C+.05*q));c=mix(c,vec3(.36,.29,.19)*(.7+.4*q),smoothstep(.80,.88,C+.03*q));gl=mix(gl,.5,smoothstep(.02,.2,C));vec3 f=normalize(cross(dFdx(P),dFdy(P))+1e-9);if(dot(f,v)<0.)f=-f;n=normalize(mix(n,f,smoothstep(0.,.2,C))+.35*(q-.5));ao=max(ao,.7);}
 for(int i=0;i<3;i++){vec4 w=texelFetch(tPose,ivec2(58+i,B),0);if(w.w==0.||(w.w<0.)!=(R.w>3.5))continue;vec3 q=R.xyz-w.xyz;float d=length(q)/abs(w.w)+.22*sin(atan(q.z,q.x+q.y)*5.+w.x*90.)+.12*sin(atan(q.z,q.x+q.y)*11.+w.z*70.);
  if(w.w<0.){c=mix(c,vec3(.30),smoothstep(1.35,.9,d)*.8);c=mix(c,vec3(.004),smoothstep(.75,.5,d));}
  else{float s=smoothstep(1.15,.75,d),r=smoothstep(.0,-.02,q.z)*smoothstep(1.,.6,abs(q.x+.004*sin(q.z*60.))/(abs(w.w)*.34))*smoothstep(-9.*w.w,-1.5*w.w,q.z);s=max(s,r*.9);c=mix(c,vec3(.050,.0012,.0012),s*.94);c=mix(c,vec3(.006,.0005,.0005),smoothstep(.42,.2,d));gl=mix(gl,.72,s);}}n=normalize(n-v*min(dot(n,v)-.04,0.));float nv=max(dot(n,v),0.),ro=mix(.72,.2,gl),r2=ro*ro*ro*ro,F=pow(1.-nv,5.);
 // Under a roof its neon from both sides; in the open the moon.
 bool sky=Sun[0].w>0.;vec3 l=Sun[2].rgb*(.7+.5*n.z)+Fl.rgb*vec3(.34,.29,.25)*(.55-.45*n.z)*.7,sp=vec3(0);
 if(day){l=sk*(.74+.36*n.z+.55*pow(1.-nv,3.))+Fl.rgb*vec3(.36,.32,.28)*(.5-.5*n.z);sp+=sk*F*ao*(.25+.75*gl)*smoothstep(-.5,.4,reflect(-v,n).z);}
 else if(sky){float m=dot(n,Sun[0].xyz);l+=Sun[1].rgb*(m*.5+.5);sp+=Sun[3].rgb*F*ao*(.25+.75*gl)*smoothstep(-.6,.6,m);}
 else for(int s=0;s<2;s++){vec3 t=vec3(s==0?hall.x+.16:hall.x+hall.z-.16,P.y,4.43)-P;float d=length(t);vec3 e=(s==0?vec3(1.,.13,.40):vec3(.08,.55,1.))*.85/(1.+d*d*.09);l+=e*max(dot(n,t/d)*.8+.2,0.);sp+=e*F*ao*(.2+.8*gl)*max(dot(reflect(-v,n),t/d),0.);}
 l*=ao;if(day){float m=dot(n,Sun[0].xyz);if(m>0.){vec3 q=sunOf(P+n*.03+Sun[0].xyz*.05);float s=sunBy(q);if(s>0.)s*=menBy(q);vec3 e=Sun[1].rgb*s,h=normalize(Sun[0].xyz+v);float nh=max(dot(n,h),0.),lh=max(dot(v,h),.05),D=nh*nh*(r2-1.)+1.;l+=e*m*mix(ao,1.,.5);sp+=e*m*r2/(D*D)*.04/(4.*lh*lh*(ro*ro+.5))*ao;}}
 for(int i=0;i<2;i++){vec4 L=i==0?L0:L1;vec3 t=L.xyz-P;float d2=dot(t,t);vec3 u=t*inversesqrt(d2);vec3 e=L.w>1.5?FIRE*3.6*(L.w-2.)*Air.x/(1.+d2*.35):vec3(1.,.77,.52)*4.1*smoothstep(.16,.6,u.z)/(1.+d2*.13)*L.w*misc.w;float nl=dot(n,u);
  vec3 h=normalize(u+v);float nh=max(dot(n,h),0.),lh=max(dot(u,h),.05),D=nh*nh*(r2-1.)+1.;l+=e*smoothstep(-.18,1.,nl)*smoothstep(-.18,.25,nl)*mix(ao,1.,.35);sp+=e*max(nl,0.)*r2/(D*D)*.04/(4.*lh*lh*(ro*ro+.5))*ao;}
 vec3 f=flash.xyz-P;float d2=dot(f,f);l+=vec3(1.,.66,.32)*flash.w*(max(dot(n,f*inversesqrt(d2)),0.)*.8+.2)/(1.+d2*.55);
 o=vec4(fin(haze(c*l+sp*mix(.3,1.,gl),dist)),k);}`],
        speck: [RGL_HEAD + `uniform highp sampler2D tPose;uniform sampler2D tLight;uniform highp sampler2DArray tBody;uniform int who[40];layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec4 s;layout(location=3) in vec2 u;out vec3 L;out vec3 U;flat out vec4 Y;out float Z,C;out vec4 Dy;
`+RBL_LOST+`void main(){int r=who[gl_InstanceID],a=int(s.x)*3,b=int(s.y)*3;vec4 x=mix(texelFetch(tPose,ivec2(b,r),0),texelFetch(tPose,ivec2(a,r),0),s.z),y=mix(texelFetch(tPose,ivec2(b+1,r),0),texelFetch(tPose,ivec2(a+1,r),0),s.z),z=mix(texelFetch(tPose,ivec2(b+2,r),0),texelFetch(tPose,ivec2(a+2,r),0),s.z),V=texelFetch(tPose,ivec2(54,r),0),W=texelFetch(tPose,ivec2(57,r),0);
 vec3 P=vec3(dot(x,vec4(p,1)),dot(y,vec4(p,1)),dot(z,vec4(p,1))),m=normalize(vec3(dot(x.xyz,n),dot(y.xyz,n),dot(z.xyz,n)));vec4 g=gone(r,int(s.x),p.z);C=g.w;if(g.w>.5)P=g.xyz;vec4 f=textureLod(tLight,floorUV.xy+(W.xy-hall.xy)*floorUV.zw,0.);f*=f*4.;bool sky=Sun[0].w>0.;
 L=Sun[2].rgb*(.7+.5*m.z)+(f.rgb+Sun[6].rgb*f.a*Air.x)*vec3(.34,.29,.25)*(.55-.45*m.z)*.7;
 Dy=vec4(P+(m+Sun[0].xyz)*.05,Sun[0].w>1.5?max(dot(m,Sun[0].xyz),0.):0.);if(Sun[0].w>1.5)L=max(f.rgb,vec3(.03))*(.78+.34*m.z)+(f.rgb+Sun[4].rgb*Sun[0].z*.45)*vec3(.34,.30,.26)*(.5-.5*m.z);else if(sky)L+=Sun[1].rgb*(dot(m,Sun[0].xyz)*.5+.5);else for(int i=0;i<2;i++){vec3 t=vec3(i==0?hall.x+.16:hall.x+hall.z-.16,P.y,4.43)-P;float d=length(t);L+=(i==0?vec3(1.,.13,.40):vec3(.08,.55,1.))*.85/(1.+d*d*.09)*max(dot(m,t/d)*.8+.2,0.);}
 for(int i=0;i<2;i++){vec4 l=texelFetch(tPose,ivec2(55+i,r),0);vec3 t=l.xyz-P;float d=dot(t,t);t*=inversesqrt(d);float k=dot(m,t);L+=(l.w>1.5?vec3(1.,.40,.11)*3.6*(l.w-2.)*Air.x/(1.+d*.35):vec3(1.,.77,.52)*4.1*smoothstep(.16,.6,t.z)/(1.+d*.13)*l.w*misc.w)*smoothstep(-.18,1.,k)*smoothstep(-.18,.25,k);}
 vec3 t=flash.xyz-P;float d=dot(t,t);L+=vec3(1.,.66,.32)*flash.w*(max(dot(m,t*inversesqrt(d)),0.)*.8+.2)/(1.+d*.55);
 U=vec3(u,s.w>3.5?float(textureSize(tBody,0).z-2):V.w*2.);Y=s.w<.8||s.w>3.5?vec4(1,1,1,s.w>4.5?2:0):vec4(s.w<1.5?V.rgb:vec3(1.+W.w),s.w>1.2&&s.w<1.4?W.w:1.);Z=distance(eye.xyz,P);gl_Position=M*vec4(P,1);}`,
            `uniform highp sampler2DArray tBody;in vec3 L,U;flat in vec4 Y;in float Z,C;in vec4 Dy;
void main(){vec4 a=texture(tBody,U);float k=clamp((a.a-.4)/max(fwidth(a.a),.02)+.5,0.,1.);if(C>.01)k=1.;if(k<EDGE(.1))discard;if(Y.w>1.5&&a.a>.93)k*=.42;
 vec3 l=L;if(Dy.w>0.){vec3 q=sunOf(Dy.xyz);float s=sunBy(q);if(s>0.)s*=menBy(q);l+=Sun[1].rgb*Dy.w*s;}
 vec3 c=a.rgb*a.rgb;if(Y.w<.95)c=mix(c,vec3(dot(c,vec3(.4,.45,.15))*1.12),Y.w);c*=mix(vec3(1),Y.rgb,Y.w>1.5?0.:Y.w*smoothstep(.45,.8,a.g/max(a.r,.01)))*l*mix(texture(tBody,U+vec3(0,0,1)).a,1.,.3);c=mix(c,vec3(.08,.005,.005)*l,smoothstep(.05,.3,C));o=vec4(fin(haze(c,Z)),k);}`],
        shade: [RGL_HEAD + `uniform highp sampler2D tPose;layout(location=0) in vec3 p;layout(location=2) in vec4 s;flat out vec4 C;uniform int per;
float much(vec4 L,vec2 f){vec3 t=vec3(L.xy-f,L.z);float d=dot(t,t);return L.w>1.5?0.:L.w*smoothstep(.16,.6,t.z*inversesqrt(d))/(1.+d*.13);}
`+RBL_LOST+`void main(){int r=gl_InstanceID/per,j=gl_InstanceID%per*(4/per),a=int(s.x)*3,b=int(s.y)*3;vec4 q=vec4(p,1),L=texelFetch(tPose,ivec2(55+(j>>1),r),0),O=texelFetch(tPose,ivec2(56-(j>>1),r),0),F=texelFetch(tPose,ivec2(57,r),0);float e=much(L,F.xy);vec3 P;for(int i=0;i<3;i++)P[i]=dot(mix(texelFetch(tPose,ivec2(b+i,r),0),texelFetch(tPose,ivec2(a+i,r),0),s.z),q);vec4 h=gone(r,int(s.x),p.z);if(h.w>.5)P=h.xyz;
 float t=float(j)*3.1416+float(j>>1)*1.2+.6;L.xy+=vec2(cos(t),sin(t))*.15;vec2 g=L.xy+(P.xy-L.xy)*L.z/max(L.z-P.z,.4);C=(per<4?vec4(j<2,j<2,j>1,j>1):vec4(j==0,j==1,j==2,j==3))*e/(e+much(O,F.xy)+.05);gl_Position=vec4((g-hall.xy)/hall.zw*2.-1.,0,1);}`, 'flat in vec4 C;void main(){o=C;}'],
        floor: [RGL_HEAD + 'layout(location=0) in vec3 p;out vec2 Q;void main(){Q=p.xy*.5+.5;gl_Position=M*vec4(hall.xy+Q*hall.zw,.004,1);}', `uniform sampler2D tShade;in vec2 Q;void main(){float s=0.;vec2 z=1./vec2(textureSize(tShade,0));for(int i=0;i<5;i++){float a=float(i)*2.513;s+=dot(texture(tShade,Q+(i==0?vec2(0):vec2(cos(a),sin(a))*1.6)*z),vec4(.5));}o=vec4(0,0,0,min(.85,.9*s/5.));}`]
    };
    const RBL_ROWS = 40, RBL_WIDE = 62, RBL_FLOOR = 1024;
    // The skins. ink: tone, blotches, hair, shirt, its second colour, trousers, shoes, tie; with: hair, how far gone, shirt's pattern, right sleeve, left
    // sleeve, denim, blood, a tie, how low the collar opens, no collar, hood, gloves; gear: wears all of RB_GEAR; cuts: wounds, [x, y, z, size]; dyes: colours its shirt comes in.
    const RB_SKINS = [
        { seed: 3, dyes: [[1, 1, 1], [0.6, 0.8, 1.12], [1.1, 0.8, 0.7], [0.8, 1.04, 0.76]], ink: ['#ADA48E', '#8B8F7C', '#2B211B', '#C3C6CB', '#7F96B8', '#3B3E48', '#231D1A', '#6B1F2A'], with: { hair: 0.9, rot: 0.5, pattern: 1, right: 1.1, left: 0.62, gore: 1, tie: 1, open: 1.36 }, cuts: [[0.05, 0.062, 1.612, 0.017], [-0.028, 0.075, 1.715, 0.012], [0.12, 0.09, 1.30, 0.036], [-0.16, -0.01, 1.47, 0.04], [-0.07, 0.11, 1.08, 0.045]] },
        { seed: 8, dyes: [[0.3, 0.52, 0.4], [0.86, 0.2, 0.16], [0.28, 0.4, 0.78], [0.8, 0.56, 0.24]], ink: ['#A08F76', '#7B745F', '#17130F', '#9A9C95', '#34373A', '#4A5F78', '#4A3324', '#000000'], with: { hair: 1, rot: 0.4, pattern: 2, right: 0.52, left: 0.46, gore: 0.85, denim: 1, open: 1.4 }, cuts: [[-0.047, 0.064, 1.625, 0.018], [-0.1, 0.1, 1.24, 0.042], [0.17, -0.01, 1.45, 0.034], [0.05, -0.12, 1.28, 0.05], [0.11, 0.09, 0.62, 0.03]] },
        { seed: 21, dyes: [[0.44, 0.44, 0.3], [0.22, 0.31, 0.5], [0.52, 0.34, 0.2], [0.4, 0.42, 0.43]], ink: ['#735C4A', '#4F463B', '#1A1614', '#B4B4AA', '#000000', '#2F333B', '#1C1917', '#000000'], with: { hair: 0, rot: 0.75, right: 0.3, left: 1.1, gore: 1, open: 1.34 }, cuts: [[0.02, 0.055, 1.735, 0.02], [-0.05, 0.062, 1.608, 0.014], [0.06, 0.12, 1.16, 0.05], [-0.13, 0.08, 1.34, 0.03], [-0.1, -0.1, 1.2, 0.045]] },
        { seed: 34, dyes: [[0.77, 0.49, 0.13], [0.6, 0.17, 0.15], [0.26, 0.48, 0.5], [0.95, 0.95, 0.92]], ink: ['#B7AE9D', '#8D9787', '#6A5436', '#C9C6BE', '#5C5957', '#61758C', '#8A857B', '#000000'], with: { hair: 0.62, rot: 0.6, pattern: 3, right: 0.36, left: 0.33, gore: 0.9, denim: 1, open: 1.495, bare: 1 }, cuts: [[0.052, 0.055, 1.632, 0.02], [0.03, 0.125, 1.2, 0.04], [-0.12, 0.085, 1.12, 0.036], [-0.44, -0.01, 1.14, 0.026], [-0.12, 0.09, 0.66, 0.034]] },
        { seed: 55, gear: true, dyes: [[1, 1, 1]], ink: ['#A79F8C', '#7F8673', '#1C1815', '#333D50', '#000000', '#262C38', '#19191B', '#000000'], with: { hair: 0, rot: 0.65, right: 1.1, left: 0.66, gore: 0.7, open: 1.42, hood: 1, gloves: 1 }, cuts: [[0.062, 0.05, 1.622, 0.017], [-0.13, 0.05, 0.7, 0.034], [-0.46, 0.0, 1.13, 0.03]] }
    ], RB_GEAR = { seed: 91, ink: ['#2A2E35', '#3A3D34', '#1E2125', '#2F3742', '#161618', '#7C7A74', '#000000', '#000000'], with: { hair: 0, rot: 0, right: 0, left: 0, gore: 0.75 }, cuts: [[-0.045, 0.158, 1.292, 0.0085], [0.03, 0.155, 1.315, 0.0085], [0.088, 0.148, 1.27, 0.008], [0.052, 0.1, 1.755, 0.0075], [-0.262, 0.012, 1.43, 0.008], [0.06, -0.165, 1.28, 0.0085]] };
    // The programs only the zombies need: made when somebody goes there, in the background; whoever never does has nothing to do with them.
    const RZ_SRC = Object.assign({}, RBL_SRC), RZ_UNITS = ['tLump', 'tLattice', 'tPose', 'tSheet', 'tBody', 'tShade', 'tNoise', 'tWord'];
    function rzReady(G) {
        const gl = G.gl, Z = G.zoo || (G.units = RGL_UNITS.concat(RZ_UNITS), G.zoo = { ready: false, all: [] }); if (Z.ready || G.bad || !pglReady(G)) return Z.ready;
        if (!Z.all.length) {
            const sh = (type, s) => { const o = gl.createShader(type); gl.shaderSource(o, s); gl.compileShader(o); return o; };
            Object.keys(RZ_SRC).forEach(k => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, RZ_SRC[k][0])); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, RGL_FRAG + RZ_SRC[k][1])); gl.linkProgram(p); Z.all.push(G.prog[k] = { p, u: {} }); }); Object.values(G.places || {}).forEach(q => rkLinked(G, q)); return false;
        }
        if (G.par && !Z.all.every(o => gl.getProgramParameter(o.p, G.par.COMPLETION_STATUS_KHR))) return false;
        const bad = Z.all.find(o => !gl.getProgramParameter(o.p, gl.LINK_STATUS)); if (bad) { if (!gl.isContextLost()) console.warn('Range:', gl.getAttachedShaders(bad.p).map(s => gl.getShaderInfoLog(s)).join(' '), gl.getProgramInfoLog(bad.p)); G.bad = true; return false; }
        Z.all.forEach(o => { gl.useProgram(o.p); gl.uniformBlockBinding(o.p, gl.getUniformBlockIndex(o.p, 'Fr'), 0); G.units.forEach((t, i) => { const l = gl.getUniformLocation(o.p, t); if (l) gl.uniform1i(l, i); }); }); return (Z.ready = true);
    }
    // A step that needs them: it stays first in the queue until they are there.
    const rzStep = (G, f) => { const g = mk => { if (rzReady(G)) f(mk); else if (!G.bad) G.todo.unshift(g); }; g.paint = true; G.todo.push(g); };

    const rblUnit = n => RGL_UNITS.length + RZ_UNITS.indexOf(n);
    // A plain image: no mipmaps, no smoothing unless asked.
    function rblTex(G, unit, w, h, inner, soft) {
        const gl = G.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + rblUnit(unit)); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, inner, w, h);
        [[gl.TEXTURE_MIN_FILTER, soft ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, soft ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); return t;
    }
    // What is printed on the gear.
    function rbWords(mk) {
        const cv = mk(512, 256), c = cv.getContext('2d'), put = (t, x, y, w, h) => { c.font = '900 120px "Arial Narrow", Bahnschrift, Arial, sans-serif'; const m = c.measureText(t); c.save(); c.translate(x, y + h); c.scale(w / m.width, h / 86); c.fillText(t, 0, 0); c.restore(); }; c.fillStyle = '#fff'; put('POLICE', 8, 10, 496, 108); put('27', 6, 138, 116, 108); return cv;
    }
    // How much of all this an office PC gets: 0 everything, 1 its own share, 2 the least. A body is corners more than pixels, so its detail goes down before the picture's
    // sharpness does (pglPace), while frames come late, and comes back after a smooth spell. With low graphics it is always the least (rgThrift).
    const RB_OFFICE = /Intel|Iris|UHD|Radeon\(TM\) (Vega |R\d |)\d* ?Graphics|Mali|Adreno|SwiftShader|Basic Render/i;
    function rblEase(G) {
        const B = G.body, now = performance.now(); if (B.keep !== undefined) { B.ease = B.keep; return; }
        // Only when it is the chip that is busy: over Remote Desktop every picture is late, and it idles.
        if (G.late > 0.12 && G.n > 14 && B.ease < 2 && !(G.timer && G.ms < 0.7 * G.gap)) { B.ease++; B.until = now + (B.rose ? 120000 : 25000); B.rose = false; G.n = G.late = 0; }
        else if (G.late < 0.01 && G.n > 500 && B.ease > B.least && G.q === 1 && now > B.until) { B.ease--; B.rose = true; G.n = 0; }
    }
    // A body's meshes, name-near and so on; the table its painters read; its sheets, a colour and a slope for each of n skins, the gear's last. How large those are; strips: in how many they are painted.
    function rblMeshes(G, B, name) {
        const gl = G.gl; [['near', B.near], ['mid', B.mid], ['far', B.far], ['cast', B.cast], ['near-gear', B.gear[0]], ['mid-gear', B.gear[1]], ['far-gear', B.gear[2]]].forEach(([k, m]) => { if (!m) return; rglMesh(G, name + '-' + k, m.v, [[0, 3], [1, 3], [2, 4], [3, 2]]); const q = G.mesh[name + '-' + k]; q.first = m.first; q.from = m.from; gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW); gl.bindVertexArray(null); q.count = m.i.length; });
        rglMesh(G, name + '-paint', B.bake, [[0, 3], [1, 3], [2, 2], [3, 2]]); const t = rbTable(B); rblTex(G, 'tLump', 4, t.length / 16, gl.RGBA32F); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 4, t.length / 16, gl.RGBA, gl.FLOAT, t);
    }
    const rblSize = office => ({ W: RB_SHEET[0] / (office ? 2 : 1), H: RB_SHEET[1] / (office ? 2 : 1), strips: office ? 8 : 16 });
    function rblFrame(G, t, layer, depth) { const gl = G.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (layer === undefined) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, layer); if (depth) { const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, ...depth); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); return f; }
    function rblSheets(G, B, n, { W, H }) {
        const gl = G.gl; gl.activeTexture(gl.TEXTURE0 + rblUnit('tBody')); B.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, B.tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 7, gl.RGBA8, W, H, n * 2);
        [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v)); rglSharp(G, gl.TEXTURE_2D_ARRAY, 4);
        B.fLayer = Array.from({ length: n * 2 }, (_, i) => rblFrame(G, B.tex, i));
    }
    // Paints them, a strip a step: all: the skins, the last one the gear's; mesh: their quads (B.bake); step: how a step that needs the programs is put in the queue.
    function rblPaint(G, B, all, mesh, { W, H, strips }, step, done) {
        const gl = G.gl, last = all.length - 1, begin = (f, skin, gear, pass) => {
            const D = G.data, put = (i, v) => D.set(v, 16 + i * 4); D.fill(0); const r = ppRandom(skin.seed * 101), q = skin.with, w = [q.hair, q.rot, 0, q.pattern || 0, q.right, q.denim || 0, q.left, q.tie || 0], ink = (i, j) => put(10 + RGL_LAMPS + i, [...[1, 3, 5].map(k => parseInt(skin.ink[j].slice(k, k + 2), 16) / 255), w[j]]);
            for (let i = 0; i < 7; i++) ink(i, i); ink(14, 7); put(17 + RGL_LAMPS, [9 * r(), 9 * r(), 9 * r(), q.gore]); skin.cuts.slice(0, 6).forEach((c, i) => put(18 + RGL_LAMPS + i, c)); put(25 + RGL_LAMPS, gear ? [skin.cuts.length, 0, 0, 0] : [q.open, q.bare || 0, q.hood || 0, q.gloves || 0]); put(9, [pass, gear ? 0 : Math.min(6, skin.cuts.length), 10, 1]);
            gl.bindBuffer(gl.UNIFORM_BUFFER, G.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, D); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, G.ubo);
            gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true); gl.depthMask(true);
        }, end = () => { gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null); };
        all.forEach((skin, i) => [0, 1].forEach(pass => {
            for (let s = 0; s < strips; s++) step(() => {
                begin(G.body.fSheet, skin, i === last, pass); gl.scissor(0, s * H / strips, W, H / strips); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
                gl.bindVertexArray(G.mesh[mesh].vao); B.runs.forEach(([k, a, n]) => { if (k < 4 === (i === last)) return; gl.useProgram(G.prog[B.K.paint[k]].p); gl.drawArrays(gl.TRIANGLES, a, n); }); end();
            });
            step(() => { begin(B.fLayer[i * 2 + pass], skin, i === last, pass); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST); gl.useProgram(G.prog.fill.p); gl.bindVertexArray(G.mesh.whole.vao); gl.drawArrays(gl.TRIANGLES, 0, 6); end(); });
        }));
        step(() => { gl.activeTexture(gl.TEXTURE0 + rblUnit('tBody')); gl.bindTexture(gl.TEXTURE_2D_ARRAY, B.tex); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.bindTexture(gl.TEXTURE_2D_ARRAY, G.body.tex); gl.deleteBuffer(G.mesh[mesh].vbo); B.bake = null; B.ready = true; if (done) done(); });
    }
    // Everything a body needs, as steps to run one a frame: the mesh, then each skin painted in strips.
    function rblInit(G, skins = RB_SKINS) {
        rzReady(G); const gl = G.gl, office = !!G.low, B = rbMake(), size = rblSize(office), { W, H } = size;
        Object.assign(G.body = B, { ready: false, size, rows: new Float32Array(RBL_ROWS * RBL_WIDE * 4), worn: new Uint8Array(RBL_ROWS), ease: office ? 1 : 0, least: office ? 1 : 0, until: 0, rose: false });
        const add = f => G.todo.push(f), all = [...skins, RB_GEAR]; B.step.forEach(add);
        add(() => {
            rblMeshes(G, B, 'body'); pglMesh(G, 'whole', pglQuad(1, 1));
            const n = 32, v = B.lattice, a = new Uint8Array(n * n * n * 4), at = (x, y, z) => v[(x & 31) + n * ((y & 31) + n * z)];
            pglTex(G, 'tWord', 1, () => rbWords((w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })), false, true);
            for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a.set([at(x, y, z), at(x + 1, y, z), at(x, y + 1, z), at(x + 1, y + 1, z)], 4 * (x + n * (y + n * z)));
            rblTex(G, 'tLattice', n, n * n, gl.RGBA8); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n * n, gl.RGBA, gl.UNSIGNED_BYTE, a);
            // Smooth noise to colour with, 4 texels a cell, 16 cells before it repeats: one, many on top of each other, slopes.
            const N = 64, V = new Float32Array(N * N * N), O = new Float32Array(N * N * N), S5 = t => t * t * t * (t * (t * 6 - 15) + 10), out = new Uint8Array(N * N * N * 4), id = (x, y, z) => (x & 63) + N * ((y & 63) + N * (z & 63)), L16 = (x, y, z) => v[(x & 15) + n * ((y & 15) + n * (z & 15))] / 255;
            for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x >> 2, Y = y >> 2, Z = z >> 2, a = (x & 3) / 4, b = (y & 3) / 4, c = (z & 3) / 4, u = S5(a), w = S5(b), h = S5(c); let s = 0, t = 0; for (let j = 0; j < 8; j++) { const i = j & 1, k = (j >> 1) & 1, l = j >> 2, m = (i ? u : 1 - u) * (k ? w : 1 - w) * (l ? h : 1 - h); s += m * L16(X + i, Y + k, Z + l); t += m * ((L16(X + i + 5, Y + k, Z + l + 3) * 2 - 1) * (a - i) + (L16(X + i, Y + k + 7, Z + l + 9) * 2 - 1) * (b - k) + (L16(X + i + 11, Y + k + 2, Z + l) * 2 - 1) * (c - l)); } V[id(x, y, z)] = s; O[id(x, y, z)] = t; }
            for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const f = [[1, 0.5], [2, 0.27], [4, 0.15], [8, 0.08]].reduce((s, [k, a]) => s + a * V[id(x * k, y * k, z * k)], 0); out.set([255 * V[id(x, y, z)], 255 * f, 127.5 + 127.5 * Math.max(-1, Math.min(1, O[id(x, y, z)] * 1.6)), 255], 4 * id(x, y, z)); }
            gl.activeTexture(gl.TEXTURE0 + rblUnit('tNoise')); gl.bindTexture(gl.TEXTURE_3D, gl.createTexture()); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, N, N, N); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, N, N, N, gl.RGBA, gl.UNSIGNED_BYTE, out); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            rblTex(G, 'tPose', RBL_WIDE, RBL_ROWS, gl.RGBA32F); B.sheet = rblTex(G, 'tSheet', W, H, gl.RGBA8);
            rblSheets(G, B, all.length, size); B.shadeTex = rblTex(G, 'tShade', RBL_FLOOR, RBL_FLOOR, gl.RGBA8, true); B.fSheet = rblFrame(G, B.sheet, undefined, [W, H]); B.fShade = rblFrame(G, B.shadeTex);
        });
        // Paint waits for the programs: before that their textures are not hooked up.
        rblPaint(G, B, all, 'body-paint', size, f => rzStep(G, f));
    }
    // The two lamps that light a body, into its row: the strongest it can see, one fading into the next. b: { x, y }; w: its world; dt: seconds since
    // the last time, none: at once.
    function rblLight(G, w, row, b, dt) {
        const o = G.body.rows, k = row * RBL_WIDE * 4, H = G.hall, n = H.lamps.length, L = H.lights || (H.lights = H.lamps.concat((H.fires || []).map(f => [f[0], f[1], f[2] + 0.5 * f[3], Math.sqrt(f[3])]))), now = dt === undefined || !b.lamps; if (now) { b.lamps = [{ i: -1, a: 0 }, { i: -1, a: 0 }]; b.look = row; }
        if (now || ++b.look % 16 === 0) b.best = L.map((l, i) => { const t = [l[0] - b.x, l[1] - b.y, l[2] - 1.2], d = Math.hypot(...t), u = t[2] / d; return [i, (i < n && u < 0.2) || d > 22 || rgCast(w, [b.x, b.y, 1.2], t.map(v => v / d)).d < d - 0.3 ? 0 : i < n ? pcEase((u - 0.16) / 0.44) / (1 + d * d * 0.13) : 0.88 * l[3] / (1 + d * d * 0.35)]; }).filter(q => q[1] > 0).sort((p, q) => q[1] - p[1]).slice(0, 2).map(q => q[0]);
        b.lamps.forEach((s, j) => { const keep = b.best.includes(s.i); if (!keep) { s.a = now ? 0 : Math.max(0, s.a - 3 * dt); if (!s.a) { const n = b.best.find(i => i !== b.lamps[1 - j].i); s.i = n === undefined ? -1 : n; if (now && s.i >= 0) s.a = 1; } } else s.a = Math.min(1, s.a + 3 * dt); const l = L[s.i] || [0, 0, 9]; o.set([l[0], l[1], l[2], s.i < 0 ? 0 : s.i < n ? s.a : 2 + s.a * l[3]], k + 220 + 4 * j); });
        o.set([b.x, b.y, 0, b.legs || 0], k + 228);
    }
    // A crowd made ready for a picture: list, each { x, y, z, yaw, S, way, t, go, … as rbPose wants it, skin, worn, dye, legs, cuts: fresh wounds } or a helmet on its own
    // { x, y, z, m: its turn, 9 numbers }, or a piece that came off { part: { M: the bones as they were, from its middle, R: its turn since, j: the joint it came off at }, lost: all the other bones }, or a teammate { mate: which look (RS_LOOK), … as rsPose wants him }. eye, yaw, focal (px), W, H: where from. Those in sight come first, near before far. dt: seconds since the last, none: a still.
    // Posed anew every so many pictures; in between it stands as it was, where it is now, with what it holds. pose: by whom.
    function rbLazy(B, k, b, every, pose = rbPose) {
        const R = B.rows, P = b.posed || (b.posed = { o: new Float32Array(216), n: Math.floor(Math.random() * 6), t: -9 }); if (every < 2 || ++P.n % every === 0 || B.turn - P.t > every) { pose(R, k, b); P.o.set(R.subarray(k, k + 216)); P.x = b.x; P.y = b.y; P.z = b.z || 0; P.t = B.turn; P.held = b.held && b.held.map(h => h.p); P.top = b.top; return; }
        const by = [b.x - P.x, b.y - P.y, (b.z || 0) - P.z]; R.set(P.o, k); for (let j = 0; j < 216; j += 4) R[k + j + 3] += by[(j >> 2) % 3];
        const on = p => [p[0] + by[0], p[1] + by[1], p[2] + by[2]]; if (P.held) b.held.forEach((h, i) => { h.p = on(P.held[i]); }); if (P.top) b.top = on(P.top);
    }
    function rblCrowd(G, w, list, eye, yaw, focal, W, H, dt) {
        const B = G.body, f = [Math.sin(yaw), Math.cos(yaw)], half = W / 2 / focal, side = Math.sqrt(1 + half * half);
        list.forEach(b => { const x = b.x - eye[0], y = b.y - eye[1], a = x * f[0] + y * f[1]; b.d = Math.hypot(x, y) * (b.part ? 2.2 : 1); b.in = !b.ghost && a > -1.2 && Math.abs(x * f[1] - y * f[0]) < a * half + 1.3 * side; });
        const seen = list.slice().sort((p, q) => q.in - p.in || p.d - q.d).slice(0, RBL_ROWS), c = RB_BONES[RB.head], near = B.thrift ? 0.45 : 1; B.rows.fill(0); B.turn = (B.turn || 0) + 1;
        seen.forEach((b, i) => {
            const k = i * RBL_WIDE * 4;
            if (b.m) { const m = b.m, o = [0, 0, 1.7]; for (let r = 0; r < 3; r++) B.rows.set([m[r * 3], m[r * 3 + 1], m[r * 3 + 2], [b.x, b.y, b.z][r] - m[r * 3] * o[0] - m[r * 3 + 1] * o[1] - m[r * 3 + 2] * o[2]], k + RB.head * 12 + r * 4); B.worn[i] = 3; }
            else if (b.part) { const { M, R } = b.part, to = [b.x, b.y, b.z]; for (let j = 0; j < 216; j += 12) for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) B.rows[k + j + r * 4 + c] = R[r * 3] * M[j + c] + R[r * 3 + 1] * M[j + 4 + c] + R[r * 3 + 2] * M[j + 8 + c] + (c > 2 ? to[r] : 0); B.worn[i] = b.worn || 0; }
            else { const mate = b.mate !== undefined; if (b.rest) for (let j = 0; j < 18; j++) B.rows.set([1, 0, 0, b.x, 0, 1, 0, b.y, 0, 0, 1, 0], k + j * 12); else if (mate) rbLazy(B, k, b, dt === undefined ? 1 : !b.in ? (B.thrift ? 4 : 2) : !B.thrift || b.d < 7 ? 1 : b.d < 18 ? 2 : 3, rsPose); else rbLazy(B, k, b, dt === undefined ? 1 : !b.in ? (b.d > 6 * near ? 4 : 2) : b.d > 22 * near ? 3 : b.d > 9 * near ? 2 : 1); B.worn[i] = mate ? 4 + b.mate : b.worn || 0; }
            const dyes = RB_SKINS[b.skin || 0].dyes; B.rows.set(b.mate !== undefined ? [...RS_LOOK[b.mate].ink, 0] : [...dyes[(b.dye || 0) % dyes.length], b.skin || 0], k + 216); rblLight(G, w, i, b, dt); (b.cuts || []).slice(-3).forEach((q, j) => B.rows.set(q, k + 232 + j * 4)); B.rows[k + 244] = b.lost || 0; B.rows[k + 245] = b.part ? b.part.j + 1 : 0;
        });
        // Those one can see through the rifle's glass.
        B.inner = B.sharp > 1 ? seen.map(b => { const x = b.x - eye[0], y = b.y - eye[1], go = x * f[0] + y * f[1]; return go > -1 && Math.abs(x * f[1] - y * f[0]) < 1.4 + 0.1 * go; }) : null;
        B.feet = seen; B.many = seen.length; B.seen = seen.filter(b => b.in).length; B.split = RB_TALL[B.ease].map(px => seen.filter(b => b.in && 1.8 * focal * (B.sharp || 1) / Math.max(0.1, b.d) > px).length); return seen;
    }
    // The bodies, after the hall (its depth is still there) and before the light in its air: the first B.split[0] in the near mesh, up to B.split[1] in the second, up to
    // B.seen in the far one; those after that only cast a shadow. B.worn, a row each: 1 the vest and guards, 2 the helmet too, 3 a helmet without anybody, 4 and more a teammate (rsDraw). port: the picture is cut to a scope.
    // twice: again in the same picture (through a glass): what is worked out once a picture is there already.
    function rblDraw(G, bodies, cw, ch, port, twice) {
        const B = G.body, gl = G.gl, n = Math.min(bodies, RBL_ROWS), use = (p, m) => { gl.useProgram(G.prog[p].p); gl.bindVertexArray(G.mesh[m].vao); }; if (!B || !B.ready || !n) return;
        if (!twice) { gl.activeTexture(gl.TEXTURE0 + rblUnit('tPose')); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RBL_WIDE, n, gl.RGBA, gl.FLOAT, B.rows.subarray(0, n * RBL_WIDE * 4)); }
        // Their shadows, from above, a channel a lamp's edge; by day the sun has them already (rkCast).
        if (!G.hall.day && !G.low) { if (!twice) { if (port) gl.disable(gl.SCISSOR_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, B.fShade); gl.viewport(0, 0, RBL_FLOOR, RBL_FLOOR); gl.disable(gl.DEPTH_TEST); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
        const per = [4, 2, 2][B.ease], q = G.prog.shade; if (q.per === undefined) q.per = gl.getUniformLocation(q.p, 'per'); use('shade', 'body-cast'); gl.uniform1i(q.per, per); gl.drawElementsInstanced(gl.TRIANGLES, G.mesh['body-cast'].count, gl.UNSIGNED_SHORT, 0, Math.min(n, [40, 40, 12][B.ease]) * per); gl.blendEquation(gl.FUNC_ADD);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); if (port) gl.enable(gl.SCISSOR_TEST); } gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.colorMask(true, true, true, false); gl.depthMask(false); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -1); use('floor', 'whole'); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.disable(gl.POLYGON_OFFSET_FILL); }
        gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); ['body', 'speck'].forEach(k => { const p = G.prog[k]; if (p.who === undefined) p.who = gl.getUniformLocation(p.p, 'who'); });
        // Their bodies, then the gear of those who wear it; the helmet is its first part. Far off nobody looks into a sleeve: only what faces you, simply lit.
        const put = (m, who, from, to) => { if (!who.length || to <= from) return; const far = G.low || /far/.test(m), k = far ? 'speck' : 'body'; if (far || B.ease) gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE); use(k, m); gl.uniform1iv(G.prog[k].who, who); gl.drawElementsInstanced(gl.TRIANGLES, to - from, gl.UNSIGNED_SHORT, from * 2, who.length); };
        [['body-near', 0, B.split[0]], ['body-mid', B.split[0], B.split[1]], ['body-far', B.split[1], Math.min(n, B.seen)]].forEach(([m, a, b]) => {
            const all = []; for (let i = a; i < b; i++) if (B.worn[i] < 4 && (!twice || !B.inner || B.inner[i])) all.push(i); const q = G.mesh[m + '-gear'], who = all.filter(i => B.worn[i] < 3), vest = who.filter(i => B.worn[i]), hats = all.filter(i => B.worn[i] > 1);
            put(m, who, 0, G.mesh[m].count); if (hats.length === vest.length && who.length === all.length) put(m + '-gear', vest, 0, q.count); else { put(m + '-gear', vest, q.first, q.count); put(m + '-gear', hats, 0, q.first); }
        });
        if (G.squad && G.squad.ready) rsDraw(G, n, put);
        gl.disable(gl.CULL_FACE); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(null);
    }
