    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE SQUAD (a teammate: his body, how he moves, his gun, his name over him; on range-body.js)
    // ═══════════════════════════════════════════════════════════════════
    // A living soldier, made as the zombies are: lumps, one mesh in three sizes, sheets painted once. He has his own of all that, made when a squad
    // comes together (rsInit), so whoever plays alone has nothing to do with it. Metres; as sculpted he faces y, his right side is x.
    //   rsSculpt   his lumps; RS_KIT what of, for rbMake; RS_SRC what paints him
    //   rsPose     his bones at a moment, from what the match knows of him
    //   rsThings   the guns the teammates hold, as cam.things wants them
    //   rsSigns    their names and health over them, on the print
    // Parts: head and neck in a ski mask, knitted 11 0 or thin and tight 48 49, gloves 4–9 and 12–17, shirt 18–22, collar 30, trousers 23–27, boots 28 29; in his colour: helmet band 42, arm bands 43 44, a panel on chest and back 45, the cap 2;
    // scarf 3, chin strap and microphone 10, the microphone alone 50, covered helmet 46. On a sheet of their own: helmet 31, vest 32–34, guards 35 36, knees 37 38, belt 39, headset 40, night vision 41, the hard masks 47 black, 1 bone.
    const RS_PART = [];
    Object.assign(RS_PART, { 0: [560], 1: [1000], 2: [560], 3: [480], 10: [340], 11: [1300], 47: [1000], 48: [1300], 49: [560], 50: [340], 18: [360], 19: [430, 0], 20: [430, 1], 21: [430, 0, 1], 22: [430, 1, 1], 23: [400], 24: [400], 25: [400], 26: [400], 27: [400], 28: [500], 29: [500], 30: [560], 31: [640], 32: [760], 33: [560], 34: [460], 35: [560, 1], 36: [560, 1, 1], 37: [520], 38: [520], 39: [520], 40: [760], 41: [760], 42: [430], 43: [400, 0], 44: [400, 0, 1], 45: [300], 46: [640] });
    for (let g = 4; g < 10; g++) { RS_PART[g] = [800, 1]; RS_PART[g + 8] = [800, 1, 1]; }
    // What each wears besides: the patches of his mesh from … to (RS_KIT.patch, after its worn), and his colour, as light.
    const RS_KIT = {
        sculpt: rsSculpt, part: RS_PART, worn: 10, cast: g => g !== 41, face: [11, 48], solid: g => (g === 50 ? 61 : g > 47 ? 48 : g > 0 && g < 4 || g === 10 ? 50 + g : RB_SOLID(g)), paint: ['rsface', 'rswear', '', '', 'rskit'],
        over: (g, q) => q.g !== g && ([1, 2, 3, 10, 31, 35, 36, 37, 38, 42, 43, 44, 45, 46, 47].includes(q.g) || (g > 47 ? q.g === 0 || q.g === 11 : q.g > 47)), hides: (g, x, y, z) => (g === 11 || g === 48 ? z > 1.742 || (y < -0.03 && z > 1.715) : (g === 0 || g === 49) && z < 1.478),
        layer: g => (g === 0 || g === 11 || g === 48 || g === 49 ? 0 : g === 1 || g === 47 || (g > 30 && g < 42) ? 4 : 1), kind: g => (g === 2 || (g > 41 && g < 46) ? 1 : (g > 17 && g < 28) || g === 30 || g === 46 || g === 3 ? 1.3 : RS_KIT.layer(g) === 4 ? 4 : 0.5),
        patch: [[[4, 5, 6, 7, 8, 9], 0.0078, 0.0165, 0.034], [[12, 13, 14, 15, 16, 17], 0.0078, 0.0165, 0.034], [[18, 19, 20, 21, 22], 0.0225, 0.042, 0.058], [[30], 0.0115, 0.025, 0.046], [[23, 24, 25, 26, 27], 0.0245, 0.047, 0.057], [[28], 0.0165, 0.032, 0.052], [[29], 0.0165, 0.032, 0.052], [[43], 0.0145, 0.030, 0.050, [0.003, 0.012, 0.024], [0.001, 0.006, 0.013]], [[44], 0.0145, 0.030, 0.050, [0.003, 0.012, 0.024], [0.001, 0.006, 0.013]], [[45], 0.0115, 0.026, 0.032, [0.004, 0.012, 0.015], [0, 0.008, 0.018]],
            [[32, 33, 34], 0.0156, 0.030, 0.052], [[35], 0.0115, 0.026, 0.046], [[36], 0.0115, 0.026, 0.046], [[37], 0.0145, 0.028, 0.050], [[38], 0.0145, 0.028, 0.050], [[39], 0.0160, 0.032, 0.056], [[40], 0.0085, 0.019, 0.036, [0.0022, 0.0075, 0.018]],
            [[47], 0.0098, 0.0190, 0.034, [0.003, 0.009, 0.016]], [[1], 0.0098, 0.0190, 0.034, [0.003, 0.009, 0.016]], [[31], 0.0115, 0.023, 0.040], [[41], 0.0082, 0.019, 0.025, [0, 0.0062, 0.010]], [[42], 0.0105, 0.023, 0.040, [0.003, 0.010, 0.020], [0, 0.003, 0.008]], [[10], 0.0082, 0.018, 0.034, [0.0045, 0.0105, 0.019], [0, 0.003, 0.006]], [[46], 0.0115, 0.023, 0.040], [[2], 0.0105, 0.021, 0.027, [0.0035, 0.0085, 0.0115], [0, 0, 0.002]], [[3], 0.0135, 0.028, 0.050],
            [[11], 0.0080, 0.0165, 0.032], [[0], 0.0145, 0.030, 0.054], [[48], 0.0080, 0.0165, 0.032, [0, 0, 0]], [[49], 0.0145, 0.030, 0.054, [0, 0, 0]], [[50], 0.0082, 0.018, 0.034, [0.0045, 0.0105, 0.019], [0, 0.003, 0.006]]]
    };

    // ── The lumps ─────────────────────────────────────────────────────
    // His hands as they hold a gun: what the player's own arm (rgArm) would sculpt on it, caught instead of drawn. s: 1 right, -1 left; w, y, z, near, o as that takes them. Answers where
    // the wrist comes to rest, its axes, and the lines of five fingers told on the hand: x to the little finger, y to the knuckles, z out of its back.
    function rsHold(s, w, y, z, near, o) {
        const lines = [], none = () => {}; let at = null; rgArm({ count: () => 0, skin: none, face: none, tube: (p, r, q) => { if (q.n === 12) lines.push(p); }, joint: (a, k, w, y, z) => { at = { w, y, z }; } }, s, w, y, z, near, o);
        const X = rgTurn(at.y, at.z).map(v => v * s); at.lines = lines.map(l => l.map(p => { const d = pcSub(p, at.w); return [X, at.y, at.z].map(a => pcDot(d, a)); })); return at;
    }
    // Where the hands are on each gun, in its own space: the right wrist lower than the player's and the left hand a little nearer, for his arms hang from shoulders, not from a camera.
    const RS_GRIP = { w: [0.004, -0.1365, -0.0555], y: [0.33, 0.86, 0.36], z: [0.9, -0.40, 0.09] }, RS_NEAR = { smg: -0.050, rifle: -0.13, shotgun: -0.040 }, rsHeld = {};
    function rsHands(arm) {
        if (rsHeld[arm]) return rsHeld[arm]; const B = rgGunBody(arm), H = RG_GRASP[arm], pistol = RG_HIPS.includes(arm), w = H.w.slice(), thumb = H.thumb.map(p => p.slice()), d = RS_NEAR[arm] || 0; w[1] += d; thumb.forEach(p => { p[1] += d; });
        return (rsHeld[arm] = { r: rsHold(1, RS_GRIP.w.map((v, i) => v + (pistol && i === 2 ? 0.006 : 0)), RS_GRIP.y, RS_GRIP.z, B.near, { bend: { 0: [0.28, 0.62, 0.5] }, lean: { 0: -0.12 }, thumb: [[-0.0165, -0.098, 0.002], [-0.0245, -0.066, 0.0085], [-0.0235, -0.036, 0.0105]], nail: [-0.7, -0.3, 0.6] }), l: rsHold(-1, w, H.y, H.z, B.fore, { seat: H.seat, thumb, nail: H.nail || [-0.75, -0.2, 0.6] }) });
    }
    // A hand's own axes as it was sculpted, the right one: to the little finger, to the knuckles, out of its back.
    const RS_PALM = (() => { const y = pcNorm(RB_ALONG[1]), z = pcNorm(pcCross(y, pcCross(y, [-0.7, 0, -0.7]))); return [pcCross(y, z), y, z]; })();

    function rsSculpt() {
        const twin = g => (g === 43 ? 44 : g < 4 ? g : RB_TWIN(g)), { P, mir, one, two, box, both } = rbClay(twin), H = (x, y, z) => [x, y, 1.6 + z], { hips, belly, chest, neck, head, arm, fore, hand, leg, shin, foot } = RB;

        // His head in a ski mask, twice: knitted, which smooths nose and mouth, open from temple to temple (11, its neck 0); thin and tight, a hole for each eye and one for the mouth, so nose, cheekbones and lips tell (48, 49).
        [[11, 0, 0], [48, 49, 1]].forEach(([g, nape, t]) => {
            one(head, g, H(0, -0.014, 0.098), 0.0780 - 0.0012 * t, H(0, 0.014, 0.1), 0.0745 - 0.0012 * t, 0); one(head, g, H(0, 0.03, 0.082), 0.0620, H(0, 0.034, 0.114), 0.0540, 0.03); one(head, g, H(0, -0.036, 0.08), 0.0640 - 0.0012 * t, null, undefined, 0.03);
            one(head, g, H(0, 0.026, 0.056), 0.0570, H(0, 0.036, 0.016), 0.0470 - 0.0010 * t, 0.03); one(head, g, H(0, 0.056, 0.022), 0.0310 - 0.0010 * t, H(0, 0.0615, -0.006), 0.0300 - 0.0014 * t, 0.024);
            two(head, g, H(0.0545, 0.002, 0.026), 0.0150 - 0.0010 * t, H(0.0500, 0.016, -0.02), 0.0170 - 0.0012 * t, 0.024); two(head, g, H(0.0500, 0.016, -0.02), 0.0170 - 0.0012 * t, H(0.019, 0.065, -0.040), 0.0160 - 0.0010 * t, 0.022); one(head, g, H(0, 0.0735, -0.0385), 0.0172, null, undefined, 0.022); one(head, g, H(0, 0.012, -0.016), 0.0390 - 0.0010 * t, H(0, 0.050, -0.022), 0.0290 - 0.0010 * t, 0.02);
            two(head, g, H(0.041, 0.050, 0.016), 0.0240 - 0.0032 * t, H(0.041, 0.043, -0.012), 0.0215 - 0.0028 * t, 0.026); two(head, g, H(0.034, 0.0695, 0.043), 0.0125, H(0.06, 0.038, 0.046), 0.0110, 0.022 - 0.004 * t); two(head, g, H(0.010, 0.0835, 0.085), 0.0085, H(0.047, 0.0675, 0.088), 0.0095, 0.018); two(head, g, H(0.0232, 0.0956, 0.0630), 0.0128, H(0.0330, 0.0960, 0.0636), 0.0152, 0.014, { cut: true });
            one(head, g, H(0, 0.0835, 0.068), 0.0078, H(0, 0.1035, 0.0385), 0.0110 - 0.0016 * t, 0.018 - 0.006 * t); one(head, g, H(0, 0.1040, 0.0340), 0.0125 - 0.0014 * t, null, undefined, 0.018 - 0.008 * t); two(head, g, H(0.0120, 0.0920, 0.0290), 0.0090 - 0.0008 * t, null, undefined, 0.016 - 0.007 * t);
            if (t) { two(head, g, H(0.0140, 0.0820, 0.0062), 0.0054, H(0.0035, 0.0862, 0.0072), 0.0058, 0.005); two(head, g, H(0.0125, 0.0822, -0.0040), 0.0062, H(0, 0.0852, -0.0046), 0.0068, 0.006); }
            // The lids, a skin over the eye, slit open; the eye in it.
            two(head, g, H(0.0312, 0.0690, 0.0632), 0.0156, null, undefined, 0.008); [[0.0186, 0.0842, 0.0617, 0.0014], [0.0220, 0.0810, 0.0621, 0.0032], [0.0290, 0.0850, 0.0628, 0.0054], [0.0444, 0.0780, 0.0632, 0.0014]].forEach((p, i, l) => { if (i) two(head, g, H(...l[i - 1]), l[i - 1][3], H(...p), p[3], 0.0012, { cut: true }); }); two(head, g, H(0.0312, 0.0690, 0.0632), 0.0140, null, undefined, 0, { m: 3 });
            one(neck, nape, H(0, -0.028, -0.14), 0.066 - 0.001 * t, H(0, -0.014, 0.0), 0.0575 - 0.001 * t, 0.025); two(neck, nape, H(0.057, -0.018, 0.012), 0.015, H(0.016, 0.034, -0.143), 0.015, 0.02); one(neck, nape, H(0, 0.038, -0.055), 0.016 - 0.001 * t, H(0, 0.034, -0.13), 0.016, 0.02); two(neck, nape, H(0.018, -0.046, -0.055), 0.028, H(0.10, -0.032, -0.150), 0.031, 0.03);
        });

        // The shirt, close to him, tucked in; its collar up.
        two(chest, 18, [0.05, -0.008, 1.355], 0.108, [0.05, 0, 1.2], 0.100, 0.05); two(chest, 18, [0.04, -0.022, 1.416], 0.072, [0.155, -0.015, 1.412], 0.062, 0.05); two(chest, 18, [0.055, -0.038, 1.478], 0.034, [0.13, -0.028, 1.436], 0.045, 0.04); two(chest, 18, [0, -0.060, 1.486], 0.040, [0.066, -0.050, 1.478], 0.038, 0.03); two(chest, 18, [0.068, 0.046, 1.345], 0.054, [0.12, 0.030, 1.365], 0.050, 0.06);
        two(belly, 18, [0.05, 0, 1.2], 0.100, [0.05, 0.004, 1.06], 0.097, 0.05); two(hips, 18, [0.05, 0.004, 1.06], 0.097, [0.058, 0, 0.99], 0.094, 0.05);
        two(arm, 19, [0.172, -0.013, 1.408], 0.0655, [0.235, -0.017, 1.352], 0.0600, 0.035); two(arm, 19, [0.235, -0.017, 1.352], 0.0600, [0.381, -0.022, 1.213], 0.0490, 0.02); two(arm, 19, [0.272, 0.000, 1.325], 0.041, [0.325, -0.002, 1.272], 0.039, 0.03);
        two(fore, 20, [0.381, -0.022, 1.213], 0.0490, [0.445, -0.010, 1.146], 0.0480, 0.02); two(fore, 20, [0.445, -0.010, 1.146], 0.0480, [0.536, 0.006, 1.050], 0.0365, 0.02);
        const band = [[0, -0.088, 1.522], [0.046, -0.076, 1.521], [0.070, -0.030, 1.516], [0.062, 0.022, 1.506], [0.034, 0.053, 1.496], [0, 0.062, 1.491]]; band.forEach((p, i) => { if (i) two(neck, 30, band[i - 1], 0.026, p, 0.024, 0.016, { n: [(p[0] + band[i - 1][0]) / 2, (p[1] + band[i - 1][1]) / 2 + 0.014, 0.012], f: 0.30 }); });

        // Trousers, a pocket on each thigh, bloused over the boots.
        two(hips, 23, [0.062, -0.004, 1.02], 0.104, [0.08, -0.01, 0.93], 0.106, 0.03); two(hips, 23, [0.074, -0.050, 0.93], 0.087, null, undefined, 0.04); two(leg, 24, [0.09, -0.008, 0.92], 0.102, [0.112, 0.004, 0.49], 0.069, 0.035); two(leg, 24, [0.098, 0.020, 0.80], 0.080, [0.106, 0.014, 0.66], 0.070, 0.04);
        both(leg, 24, [0.186, -0.010, 0.690], [0.058, 0.017, 0.078], 0.012, [1, -0.04, 0.10], 0.006, 1, { bend: 2.2 }); both(leg, 24, [0.190, -0.010, 0.755], [0.060, 0.018, 0.019], 0.008, [1, -0.04, 0.10], 0.002, 1, { bend: 2.2 });
        two(shin, 25, [0.112, 0.004, 0.49], 0.069, [0.116, -0.014, 0.30], 0.063, 0.02); two(shin, 25, [0.115, -0.030, 0.38], 0.056, [0.116, -0.026, 0.30], 0.054, 0.04); two(shin, 25, [0.116, -0.012, 0.285], 0.0665, [0.117, -0.012, 0.250], 0.0660, 0.02);
        // Boots: a sole with a heel, the toe, the shaft.
        const sole = { n: [0, 0, 1], f: 0.50, m: 1 }; two(foot, 28, [0.113, -0.046, 0.024], 0.040, [0.134, 0.150, 0.026], 0.050, 0.008, sole); two(foot, 28, [0.115, -0.034, 0.070], 0.0455, [0.123, 0.040, 0.066], 0.0430, 0.02); two(foot, 28, [0.121, 0.030, 0.064], 0.0430, [0.132, 0.138, 0.043], 0.0425, 0.025, { n: [0, 0.2, 1], f: 0.90 });
        two(foot, 28, [0.117, -0.022, 0.085], 0.0480, [0.117, -0.016, 0.130], 0.0490, 0.02); two(shin, 28, [0.117, -0.016, 0.130], 0.0490, [0.117, -0.012, 0.235], 0.0540, 0.02);

        // Gloves, the fingers as they lie on the SMG.
        const G = rsHands('smg'), rays = [[-0.0305, 0.084], [-0.0102, 0.089], [0.0102, 0.085], [0.0292, 0.076]];
        [G.r, G.l].forEach((q, side) => {
            const g0 = side ? 12 : 4, b = hand + 3 * side, W = [0.553, 0.008, 1.032], at = p => { const r = [0, 1, 2].map(i => W[i] + RS_PALM[0][i] * p[0] + RS_PALM[1][i] * p[1] + RS_PALM[2][i] * p[2]); return side ? mir(r) : r; }, dir = v => { const r = [0, 1, 2].map(i => RS_PALM[0][i] * v[0] + RS_PALM[1][i] * v[1] + RS_PALM[2][i] * v[2]); return side ? mir(r) : r; };
            rays.forEach(([x, y]) => one(b, g0, at([x * 0.62, 0.002, 0]), 0.0195, at([x, y, -0.001]), 0.0148, 0.016)); one(b, g0, at([-0.014, 0.022, -0.008]), 0.0185, at([-0.026, 0.050, -0.012]), 0.0150, 0.016); one(b - 1, g0, at([0, -0.036, 0]), 0.0315, at([0, 0.002, 0]), 0.0255, 0.016, { m: 2 });
            // The guard over the knuckles, a pad on the back of the hand; the strap at the wrist.
            box(b, g0, at([0, 0.079, 0.0135]), [0.0375, 0.0060, 0.0190], 0.005, dir([0, 0.12, 1]), 0.003, 4, { bend: 4 }); box(b, g0, at([0.002, 0.030, 0.0165]), [0.0200, 0.0042, 0.0200], 0.0035, dir([0, 0, 1]), 0.002, 4, { bend: 5 });
            q.lines.forEach((l, f) => { const own = g0 + 1 + f, r = f === 4 ? [0.0150, 0.0132, 0.0112, 0.0095] : f === 3 ? [0.0112, 0.0104, 0.0096, 0.0086, 0.0078] : [0.0122, 0.0112, 0.0104, 0.0094, 0.0084], k = f === 4 ? [0, 2.5, 6.5, 9] : [0, 2.5, 6.5, 10.5, 13], joint = c => at([0, 1, 2].map(j => (l[Math.floor(c)][j] + l[Math.ceil(c)][j]) / 2)); k.forEach((c, i) => { if (i) one(b, own, joint(k[i - 1]), r[i - 1], joint(c), r[i], i > 1 ? 0.004 : 0.008); }); });
        });
        // Where the cloth over his head is, going out from its middle at height z towards (x, y).
        const skin = P.filter(q => q.g === 11), rows = skin.map((_, i) => i * 16), C = new Float64Array(skin.length * 16); skin.forEach((q, i) => C.set(rbRow(q), i * 16));
        rsGear(one, two, box, both, (x, y, z, off) => { const l = Math.hypot(x, y); let r = 0.16; for (let i = 0; i < 40; i++) r -= 0.8 * rbField(C, rows, x / l * r, y / l * r, z); return [x / l * (r + off), y / l * (r + off), z]; }); return P;
    }
    // What he wears over it. face(x, y, z, off): off the cloth on his head, seen from its middle at height z towards x, y. m: 1 nylon, 2 webbing, 3 hard plastic, 4 the helmet's paint, 5 rubber, 6 metal, 7 glass,
    // 8 a magazine, 9 the hard mask.
    function rsGear(one, two, box, both, face) {
        const { hips, chest, neck, head, arm, fore, leg, shin } = RB, ring = (n, at, f) => { for (let i = 0; i < n; i++) f(at(i / n * 6.2832), at((i + 1) / n * 6.2832), (i + 0.5) / n * 6.2832); };
        // The helmet, cut high over the ears: bare, and once more with a cloth cover.
        [[31, 0, 4], [46, 0.0035, 0]].forEach(([g, t, m]) => {
            one(head, g, [0, -0.026, 1.692], 0.1130 + t, [0, 0.017, 1.694], 0.1105 + t, 0, { m }); one(head, g, [0, -0.070, 1.672], 0.0700 + t, null, undefined, 0.04, { m }); one(head, g, [0, -0.024, 1.686], 0.0985, [0, 0.014, 1.688], 0.0965, 0.004, { cut: true, m: 5 }); one(head, g, [0, -0.062, 1.660], 0.0580, null, undefined, 0.02, { cut: true, m: 5 }); one(head, g, [0, -0.1440 - t, 1.6760], 0.0060, null, undefined, 0, { m });
            box(head, g, [0, 0.105, 1.600], [0.2, 0.148, 0.1060 - t], 0.018, [0, 1, 0.02], 0.004, 5, { cut: true }); box(head, g, [0, 0, 1.520], [0.3, 0.3, 0.1275 - t], 0.01, [0, 1, 0], 0.004, 5, { cut: true });
            // A bead along its edge: round the brow, over the ears, down behind them, across the nape.
            const edge = [[0, 0.1265 + t, 1.7070], [0.052, 0.1140 + t, 1.7070], [0.0900, 0.0820 + t, 1.7063], [0.1100 + t, 0.0350, 1.7053], [0.1120 + t, -0.0260, 1.7035], [0.1115 + t, -0.0405, 1.6975], [0.1080 + t, -0.0465, 1.6800], [0.0930 + t, -0.0640, 1.6500], [0.0620, -0.1080 - t, 1.6490], [0, -0.1310 - t, 1.6490]]; edge.forEach((p, i) => { if (i) two(head, g, edge[i - 1], 0.0062, p, 0.0062, 0.003, { m: m ? 5 : 1 }); });
        });
        // The hard mask, black or bone: one smooth shell that stands off his face, padded behind, a ridge for the nose, buckles along its edge, the straps going back under the helmet. The holes for the eyes are painted (RS_GEARS).
        [47, 1].forEach(g => {
            const mid = [0, 0.0360, 1.6600], egg = { n: [0, -0.19, 0.98], f: 1.47 }, F = rbRow(Object.assign({ a: mid, r: 0.0895, c: mid, s: 0.0895, k: 0, b: 0 }, egg)), edge = z => 0.046 + 0.16 * (1.65 - z), rim = z => { let x = 0.12; for (let i = 0; i < 40; i++) x -= rbFar(F, 0, x, edge(z), z); return [x, edge(z), z]; };
            one(head, g, mid, 0.0895, null, undefined, 0, Object.assign({ m: 9 }, egg)); one(head, g, [0, 0.0605, 1.5360], 0.0040, null, undefined, 0.001, { m: 9 }); one(head, g, [0, 0.1190, 1.6740], 0.0080, [0, 0.1255, 1.6380], 0.0100, 0.026, { m: 9 });
            box(head, g, [0, -0.1545, 1.6175], [0.3, 0.2, 0.3], 0.004, [0, -1, -0.16], 0.003, 5, { cut: true }); box(head, g, [0, 0.05, 1.8200], [0.3, 0.3, 0.1], 0.004, [0, 1, 0], 0.002, 5, { cut: true });
            [1.692, 1.645, 1.588].forEach((z, i) => { const p = rim(z), n = pcNorm([p[0], p[1] - 0.036, 0]), t = [-n[1], n[0], 0], on = (a, b) => [p[0] + t[0] * a + n[0] * b, p[1] + t[1] * a + n[1] * b, z]; both(head, g, on(0.007, 0.0005), [0.0080, 0.0032, 0.0075], 0.0018, n, 0.001, 3); both(head, g, on(-0.005, 0.0012), [0.0022, 0.0036, 0.0098], 0.0015, n, 0.001, 6); two(head, g, on(0.002, 0.0005), 0.0088, face(1, [0.12, 0.10, 0.10][i], [1.692, 1.646, 1.592][i], 0.0045), 0.0088, 0.002, { n, f: 0.34, m: 2 }); });
            const low = [[1, 0.10, 1.592], [1, -0.25, 1.598], [1, -0.62, 1.606], [0.62, -1, 1.620], [0.10, -1, 1.636]].map(p => face(...p, 0.0045)); low.forEach((p, i) => { if (i) two(head, g, low[i - 1], 0.0088, p, 0.0088, 0.004, { n: [p[0] + low[i - 1][0], p[1] + low[i - 1][1], 0], f: 0.34, m: 2 }); });
        });
        // Its rails, the plate for the night vision, a pack behind; the goggles turned up.
        both(head, 31, [0.1120, -0.004, 1.7265], [0.050, 0.0060, 0.0100], 0.004, [1, 0, 0.18], 0.002, 3, { bend: 3.6 }); box(head, 31, [0, 0.1245, 1.7520], [0.0210, 0.0070, 0.0240], 0.004, [0, 1, 0.36], 0.002, 3); box(head, 31, [0, -0.1400, 1.7000], [0.0330, 0.0120, 0.0280], 0.006, [0, -1, 0.12], 0.002, 1);
        box(head, 41, [0, 0.1330, 1.7700], [0.0120, 0.0120, 0.0230], 0.004, [0, 1, 0.45], 0, 3); one(head, 41, [-0.031, 0.1330, 1.7930], 0.0115, [0.031, 0.1330, 1.7930], 0.0115, 0.004, { m: 3 });
        const eye = d => [0.0315, 0.1580 - 0.616 * d, 1.7800 + 0.788 * d], along = [0, -0.616, 0.788], stop = (d, s) => both(head, 41, eye(d + 0.03 * s), [0.028, 0.03, 0.028], 0.001, along, 0.0015, 3, { cut: true });
        two(head, 41, eye(-0.02), 0.0160, eye(0.02), 0.0160, 0.004, { m: 3 }); two(head, 41, eye(0.016), 0.0205, eye(0.070), 0.0205, 0.003, { m: 3 }); stop(0.066, 1); stop(-0.006, -1); two(head, 41, eye(0.0660), 0.0165, eye(0.0668), 0.0165, 0, { n: along, f: 0.14, m: 7 }); two(head, 41, eye(-0.0060), 0.0125, eye(-0.0066), 0.0125, 0, { n: along, f: 0.16, m: 7 });
        // In his colour: a band round it, one on each arm, a panel on chest and back.
        one(head, 42, [0, -0.026, 1.692], 0.1184, [0, 0.017, 1.694], 0.1159, 0); [1.6390, 1.8690].forEach(z => box(head, 42, [0, 0, z], [0.3, 0.3, 0.1], 0.002, [0, 1, 0], 0.002, 0, { cut: true }));
        const up = t => [0.178 + 0.203 * t, -0.012 - 0.010 * t, 1.415 - 0.202 * t]; two(arm, 43, up(0.47), 0.0680, up(0.62), 0.0650, 0);
        box(chest, 45, [0.012, 0.1640, 1.3880], [0.0420, 0.0030, 0.0230], 0.002, [0, 1, 0.05], 0, 0, { bend: 1.6 }); box(chest, 45, [0, -0.2040, 1.3500], [0.0760, 0.0030, 0.0480], 0.002, [0, -1, 0.05], 0, 0, { bend: 0.9 });
        // The strap under his chin.
        [[[1, 0.36, 1.712], [1, 0.42, 1.655], [1, 0.50, 1.605], [1, 0.95, 1.572], [0.45, 1, 1.557], [0.12, 1, 1.553]], [[1, -0.75, 1.664], [1, -0.40, 1.620], [1, 0.05, 1.592], [1, 0.62, 1.580]]].map(l => l.map(p => face(...p, 0.0012))).forEach(l => l.forEach((p, i) => { if (i) two(head, 10, l[i - 1], 0.0080, p, 0.0080, 0.004, { n: [p[0] + l[i - 1][0], p[1] + l[i - 1][1], 0], f: 0.28, m: 2 }); })); one(head, 10, face(-0.18, 1, 1.553, 0.002), 0.0125, face(0.18, 1, 1.553, 0.002), 0.0125, 0.004, { n: [0, 1, -0.3], f: 0.34, m: 5 });
        // Ears: cushion, shell, the arm it hangs on; the microphone before his mouth.
        both(head, 40, [0.0800, -0.002, 1.6580], [0.0310, 0.0130, 0.0390], 0.011, [1, 0.10, -0.06], 0, 5); both(head, 40, [0.0990, -0.003, 1.6570], [0.0275, 0.0120, 0.0350], 0.010, [1, 0.10, -0.06], 0.001, 3); both(head, 40, [0.1105, -0.003, 1.6565], [0.0180, 0.0030, 0.0230], 0.002, [1, 0.10, -0.06], 0.001, 1);
        two(head, 40, [0.1080, -0.004, 1.684], 0.0042, [0.1130, -0.004, 1.722], 0.0042, 0.003, { m: 6 });
        // A cap in his colour instead, the headset's band over it.
        one(head, 2, [0, -0.018, 1.7000], 0.0925, [0, 0.012, 1.7020], 0.0910, 0); one(head, 2, [0, -0.052, 1.692], 0.0680, null, undefined, 0.03); box(head, 2, [0, 0, 1.5960], [0.3, 0.3, 0.1000], 0.004, [0, 1, 0.04], 0.002, 0, { cut: true }); box(head, 2, [0, 0.1180, 1.7060], [0.0700, 0.0042, 0.0440], 0.0035, [0, 0.10, 1], 0.004, 1, { bend: 2.6 }); both(head, 2, [0.0800, 0.1690, 1.7000], [0.0500, 0.0300, 0.0600], 0.004, [0.76, 0.65, 0], 0.012, 1, { cut: true });
        ring(22, a => [0.1010 * Math.sin(a), -0.004, 1.7000 + 0.0975 * Math.cos(a)], (p, q, a) => { if (Math.cos(a) > -0.35) one(head, 2, p, 0.0110, q, 0.0110, 0.002, { n: [Math.sin(a), 0, Math.cos(a)], f: 0.30, m: 3 }); });
        // The microphone goes with the soft masks: there is no room for it under a hard one. Before the mouth that shows it stays aside.
        [[10, [-0.0820, 0.0860, 1.6040], [-0.0400, 0.1130, 1.5930], [-0.0260, 0.1165, 1.5930]], [50, [-0.0860, 0.0800, 1.5970], [-0.0520, 0.1040, 1.5800], [-0.0400, 0.1085, 1.5780]]].forEach(([g, a, b, c]) => { one(head, g, [-0.1040, 0.0200, 1.6400], 0.0036, a, 0.0034, 0.002, { m: 5 }); one(head, g, a, 0.0034, b, 0.0034, 0.002, { m: 5 }); one(head, g, b, 0.0078, c, 0.0078, 0.002, { m: 5 }); });
        // A scarf, wound twice, an end hanging down before him.
        const wind = [0.3, 2.1, 4.4]; ring(14, a => [0.082 * Math.sin(a) * (1 + 0.05 * Math.sin(3 * a + 1)), -0.018 + 0.084 * Math.cos(a), 1.500 - 0.020 * Math.cos(a) + 0.006 * Math.sin(2 * a)], (p, q, a) => one(neck, 3, p, 0.0270 + 0.004 * Math.sin(5 * a + wind[0]), q, 0.0270 + 0.004 * Math.sin(5 * a + wind[1]), 0.010)); ring(14, a => [0.094 * Math.sin(a), -0.016 + 0.098 * Math.cos(a), 1.468 - 0.024 * Math.cos(a) + 0.007 * Math.sin(2 * a + 2)], (p, q, a) => one(chest, 3, p, 0.0265 + 0.005 * Math.sin(4 * a + wind[2]), q, 0.0265 + 0.005 * Math.sin(4 * a), 0.010));
        one(chest, 3, [-0.028, 0.088, 1.452], 0.040, [-0.040, 0.140, 1.405], 0.030, 0.02, { n: [0, 1, 0.5], f: 0.40 }); one(chest, 3, [0.022, 0.090, 1.452], 0.036, [0.010, 0.142, 1.412], 0.026, 0.02, { n: [0.1, 1, 0.5], f: 0.40 });

        // The plate carrier: plates before and behind, held over the shoulders and round the sides.
        box(chest, 32, [0, 0.1160, 1.3000], [0.1290, 0.0270, 0.1450], 0.018, [0, 1, 0.03], 0, 1, { bend: 1.6 }); two(chest, 32, [0.1500, 0.150, 1.4560], 0.042, [0.1420, 0.060, 1.4560], 0.042, 0.010, { cut: true, m: 1 }); box(chest, 33, [0, -0.1220, 1.3000], [0.1310, 0.0290, 0.1500], 0.018, [0, -1, 0.02], 0.004, 1, { bend: 1.2 });
        [[0.078, 0.112, 1.432], [0.092, 0.062, 1.488], [0.099, -0.016, 1.509], [0.094, -0.080, 1.492], [0.084, -0.122, 1.448]].forEach((p, i, l) => { if (i) two(chest, 34, l[i - 1], 0.0275, p, 0.0275, 0.014, { n: [0.22, (p[1] + l[i - 1][1]) * 5, 1], f: 0.44, m: 1 }); });
        both(chest, 34, [0.1640, -0.004, 1.2150], [0.1180, 0.0120, 0.0660], 0.008, [1, 0, 0], 0.006, 2, { bend: 2.8 }); both(chest, 34, [0.1820, -0.034, 1.2000], [0.0340, 0.0150, 0.0480], 0.008, [1, -0.2, 0], 0.002, 1);
        // Three magazines in their pouches, a flat one over them, the radio and its aerial, a tourniquet on the strap.
        [-0.077, 0, 0.077].forEach(x => { const y = 0.1600 - 1.6 * x * x, n = [x * 2, 1, 0]; box(chest, 32, [x, y, 1.2120], [0.0335, 0.0175, 0.0600], 0.006, n, 0.002, 1); box(chest, 32, [x, y + 0.001, 1.2820], [0.0265, 0.0105, 0.0280], 0.004, n, 0.001, 8); box(chest, 32, [x, y + 0.001, 1.3130], [0.0100, 0.0040, 0.0110], 0.003, n, 0.001, 2); });
        box(chest, 32, [0.012, 0.1500, 1.3860], [0.0640, 0.0120, 0.0350], 0.006, [0, 1, 0.05], 0.002, 1, { bend: 1.6 }); box(chest, 32, [-0.1130, 0.1300, 1.3220], [0.0200, 0.0180, 0.0560], 0.005, [-0.5, 1, 0], 0.002, 3); box(chest, 32, [-0.1130, 0.1300, 1.2900], [0.0240, 0.0220, 0.0420], 0.006, [-0.5, 1, 0], 0.002, 1);
        one(chest, 32, [-0.1240, 0.1200, 1.3700], 0.0062, [-0.1400, 0.0780, 1.4900], 0.0048, 0.002, { m: 5 }); one(chest, 32, [0.0980, 0.1420, 1.3900], 0.0115, [0.0900, 0.1240, 1.4500], 0.0115, 0.002, { m: 2 });
        // On his back a flat pack, its lid, the handle to drag him by.
        box(chest, 33, [0, -0.1680, 1.2850], [0.1020, 0.0320, 0.1300], 0.020, [0, -1, 0.04], 0.004, 1, { bend: 0.9 }); box(chest, 33, [0, -0.1720, 1.4060], [0.0980, 0.0340, 0.0240], 0.014, [0, -1, 0.10], 0.003, 1, { bend: 0.9 }); box(chest, 33, [0, -0.2010, 1.2350], [0.0740, 0.0120, 0.0560], 0.009, [0, -1, 0.02], 0.003, 1, { bend: 0.9 }); two(chest, 33, [0, -0.1540, 1.4680], 0.0075, [0.036, -0.1500, 1.4560], 0.0075, 0.002, { m: 2 });

        // Guards on forearms and elbows, knees; a belt with what hangs on it; the pistol at his thigh.
        both(fore, 35, [0.4535, -0.0120, 1.1890], [0.0350, 0.0085, 0.0600], 0.007, [0.72, 0.02, 0.69], 0, 3, { bend: 9 }); both(fore, 35, [0.4120, -0.0500, 1.2160], [0.0340, 0.0095, 0.0230], 0.008, [0.56, -0.64, 0.53], 0.002, 3, { bend: 9 }); both(arm, 35, [0.3860, -0.0530, 1.2400], [0.0340, 0.0095, 0.0230], 0.008, [0.56, -0.64, 0.53], 0.010, 3, { bend: 9 });
        // Half of a knee's guard goes with the thigh, half with the shin, so that it bends over the knee.
        both(leg, 37, [0.1130, 0.0795, 0.5200], [0.0540, 0.0165, 0.0360], 0.014, [0, 1, 0.06], 0, 3, { bend: 5.5 }); both(shin, 37, [0.1130, 0.0790, 0.4600], [0.0520, 0.0165, 0.0380], 0.014, [0, 1, -0.02], 0.014, 3, { bend: 5.5 }); both(leg, 37, [0.1130, 0.0925, 0.5100], [0.0340, 0.0120, 0.0220], 0.010, [0, 1, 0.06], 0.004, 3, { bend: 5.5 }); both(shin, 37, [0.1130, 0.0920, 0.4760], [0.0340, 0.0120, 0.0240], 0.010, [0, 1, 0], 0.008, 3, { bend: 5.5 });
        ring(20, a => [0.1790 * Math.sin(a), -0.006 + 0.1200 * Math.cos(a), 1.0080 - 0.010 * Math.cos(a)], (p, q, a) => one(hips, 39, p, 0.0240, q, 0.0240, 0.014, { n: [Math.sin(a), Math.cos(a), 0], f: 0.36, m: 2 })); box(hips, 39, [0, 0.1220, 0.9980], [0.0260, 0.0070, 0.0200], 0.004, [0, 1, 0], 0.001, 3);
        box(hips, 39, [0.1080, 0.0980, 1.0000], [0.0260, 0.0200, 0.0400], 0.006, [0.75, 1, 0], 0.002, 1); box(hips, 39, [-0.0980, 0.1020, 1.0040], [0.0200, 0.0160, 0.0460], 0.005, [-0.7, 1, 0], 0.002, 1); box(hips, 39, [-0.1420, 0.0640, 1.0040], [0.0200, 0.0160, 0.0460], 0.005, [-1, 0.6, 0], 0.002, 1); box(hips, 39, [0.0500, -0.1420, 1.0000], [0.0540, 0.0240, 0.0420], 0.010, [0.2, -1, 0], 0.002, 1); box(hips, 39, [-0.1120, -0.1120, 0.9780], [0.0520, 0.0240, 0.0700], 0.012, [-0.8, -1, 0], 0.002, 1);
        box(leg, 39, [0.1960, 0.0040, 0.7900], [0.0460, 0.0190, 0.0880], 0.010, [1, 0.05, 0.05], 0, 3, { bend: 1 }); box(leg, 39, [0.2030, -0.0220, 0.8980], [0.0220, 0.0130, 0.0420], 0.007, [1, 0, 0.03], 0.002, 5); box(leg, 39, [0.2020, 0.0160, 0.8850], [0.0260, 0.0120, 0.0140], 0.003, [1, 0, 0.03], 0.001, 6); one(leg, 39, [0.1980, 0.004, 0.8650], 0.017, [0.1840, 0.0, 0.990], 0.017, 0.004, { n: [1, 0, 0], f: 0.35, m: 2 });
        ring(10, a => [0.098 + 0.099 * Math.cos(a), 0.004 + 0.100 * Math.sin(a), 0.800], (p, q, a) => one(leg, 39, p, 0.016, q, 0.016, 0.01, { n: [Math.cos(a), Math.sin(a), 0], f: 0.38, m: 2 }));
    }

    // ── What paints him ───────────────────────────────────────────────
    // As the zombies' painters (RBL_LUMP and RBL_MAIN round each): relief is how the fine surface stands off the lumps, paint its colour. Mt here: 0 skin, 3 the shirt's plain cloth, 4 glove, 5 its back, 6 boots.
    // The two ski masks over head and neck. Knitted: black, thick ribs up and down, one opening from temple to temple with a hem, in it eyes, brows and the skin round them. Thin and tight: dark blue, a hole for each
    // eye and one for the mouth, their edges sewn round.
    const RS_FACE = `
const float STEP=.0005,OFF=.0025,SKIN=0.;const bool SOFT=false;
bool thin(){return I>47;}
float slab(vec2 p,vec2 h,float r){vec2 d=abs(p)-h+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
float almond(vec2 p,float w,float h){p=abs(p);float R=(w*w+h*h)/(2.*h),d=R-h;return (p.x-w)*d>p.y*w?length(p-vec2(w,0.)):length(p+vec2(0.,d))-R;}
// How far it is to the edge of an opening, under 0 inside; the stitches along that edge. Over the nose the knitted one comes up between the eyes.
vec2 open(vec3 p){if(p.y<.02)return vec2(1.,0.);vec2 m=vec2(p.x,p.z-1.5998);
 if(!thin()){float d=slab(vec2(p.x,p.z-1.6690),vec2(.0640,.0260),.0235),n=.0310-length(p.xz-vec2(0.,1.6280)),h=clamp(.5-.5*(d-n)/.008,0.,1.);return vec2(mix(d,n,h)+.008*h*(1.-h),0.);}
 vec2 e=mat2(.990,-.139,.139,.990)*vec2(abs(p.x)-.0328,p.z-1.6640);float a=almond(e,.0208,.0098)-.0036,b=slab(m,vec2(.0300,.0168),.0158);return a<b?vec2(a,atan(e.y*1.5,e.x)*42.):vec2(b,atan(m.y*1.5,m.x)*58.);}
// The ribs, 92 round the head: how high one stands here, the rows of stitches across it, and each one's own number.
vec3 knit(vec3 p){float u=atan(p.x,p.y+.015)*14.642+.20*sl(p*17.),f=abs(fract(u)-.5)*2.;return vec3(1.-pow(f,2.8),.5+.5*cos(6.2832*(p.z/.0033+.42*f)),fract(sin(floor(u)*12.9898+4.)*43758.547));}
// The brow over an eye: 1 where it grows.
float brow(vec3 a){float t=(a.x-.0100)/.0440,z=1.6796+.0205*t-.0160*t*t,h=ns(vec3((a.x*.9+a.z*.45)*120.,(a.z*.9-a.x*.45)*620.,3.)).x;return t<-.1||t>1.1?0.:edge(.0011,-.0016,abs(a.z-z)-mix(.0046,.0016,t*t)+.0046*(h-.5))*edge(-.05,.08,t)*edge(1.05,.92,t);}
float relief(vec3 p){if(what>2.5&&what<3.5)return 0.;vec3 a=vec3(abs(p.x),p.yz);q[0]=p*22.;q[1]=p*60.;q[2]=p*420.;q[3]=vec3(p.xy*9.,p.z*40.)+.5*sl(p*11.);many(4);vec2 o=open(p);float s=o.x,nape=edge(1.590,1.545,p.z);
 // Bare: brows, the lid's crease, a frown between them, the lips' fine lines.
 float h=.0006*r[0]+.0004*r[1]+.00013*r[2]-.0005*bump(length((a-vec3(.0315,.0800,1.6650))*vec3(.85,1.,1.))-.0205,.0022)*step(a.z,1.657)-.0008*bump(length((a-vec3(.0312,.0690,1.6632))*vec3(1.,.94,1.10))-.0186,.0011)*edge(1.667,1.671,a.z);if(p.z>1.63)h+=.0009*brow(a)+.00025*r[2]*brow(a)-.0006*bump(a.x-.0048-.12*(p.z-1.684),.0010)*bump(p.z-1.6835,.0055);else h+=.00016*sl(vec3(p.x*420.,p.y*60.,p.z*70.))*edge(.012,.009,abs(p.z-1.6008))-.0017*bump(p.z-1.6012-.0006*cos(a.x*190.),.0013)*edge(.0250,.0200,a.x);
 // Drawn from the nose to the cheeks and under the chin, folds at the throat.
 float fold=pow(1.-min(1.,abs(r[3])*1.7),2.),pull=pow(1.-min(1.,abs(r[3])*1.6),3.)*edge(.030,.055,a.x)*edge(1.66,1.62,p.z)*step(0.,p.y),g;
 if(thin())g=.0012+.0005*r[0]+.00010*r[2]+.0030*fold*nape+.0010*pull+.0009*bump(s-.0015,.0012)*(.72+.28*sin(o.y))-.0003*bump(s-.0036,.0007);
 else{vec3 k=knit(p);float hem=edge(.0092,.0080,s);g=.0020+.0009*r[0]+k.x*mix(.0011,.0008,hem)*(.75+.5*k.z)+.00018*k.y+.0016*hem*edge(-.0005,.0020,s)-.0009*bump(s-.0094,.0010)+.0032*fold*nape+.0014*pull;}
 return mix(g,h,edge(.0010,-.0012,s));}
void paint(vec3 p,vec3 a,vec3 n,float ao,float dip,vec3 sd,float gore,vec2 u,out vec3 c,inout float gl,inout float cut,inout float wet,inout float old){vec2 o=open(p);float at=what,s=o.x;
 if(at>2.5&&at<3.5&&s<.004){vec3 d=normalize(a-vec3(.0312,.0690,1.6632));float t=length(d.xz-vec2(-.03,-.02)),i=atan(d.z+.02,d.x+.03);c=mix(vec3(.82,.79,.75),vec3(.66,.47,.41),.5*edge(.55,.95,t));vec3 x=thin()?vec3(.36,.43,.37):vec3(.46,.42,.34);c=mix(mix(x*.65,x,edge(.1,.36,t)*(.6+.4*sin(i*23.)*sin(i*9.))),c,edge(.39,.43,t));c=mix(vec3(.04),c,edge(.155,.19,t));c*=1.-.45*edge(.045,.0,abs(t-.41));c*=mix(.62,1.,edge(.0,.40,ao))*(1.-.45*edge(.15,.60,d.z));gl=.97;return;}
 // The skin, in the shade of the cloth.
 vec3 e=a-vec3(.0315,.0810,1.6610),y=a-vec3(.0312,.0690,1.6632);float f=ns(p*380.).x,l=edge(.38,.70,ns(p*13.+sd).y),w=edge(-.0005,.0007,s);c=Mt[0].rgb*(thin()?vec3(1.09,1.06,1.08):vec3(1.02))*(.92+.14*ns(p*330.).x);c=mix(c,c*vec3(1.05,.84,.80),.45*edge(.44,.70,ns(p*34.+7.).y));
 c=mix(c,vec3(.66,.36,.30),.26*edge(.026,.008,length(e)));c*=mix(vec3(.80,.70,.67),vec3(1),edge(.0,.022,length(e*vec3(.75,1.,1.1))));c*=1.-.28*bump(length(y*vec3(1.,.94,1.10))-.0186,.0012)*edge(.004,.008,y.z);
 float rim=edge(.0013,.0005,abs(length(y)-.0148));c=mix(c,vec3(.10,.070,.060),.85*rim*edge(-.0005,.0015,y.z)*edge(.0100,.0070,y.z)*edge(.0195,.0255,a.x));c=mix(c,vec3(.62,.36,.31),.6*rim*edge(.0005,-.0015,y.z));c*=mix(vec3(.62,.51,.47),vec3(1),edge(.0,.65,ao));gl=.26;
 if(p.z>1.63)c=mix(c,vec3(.135,.098,.072)*(.7+.6*f),.93*brow(a));
 else{float x=a.x/.0240,b=pow(max(0.,1.-x*x),.7),z=p.z-1.6012,m=max(z-.0088*b*(1.-.16*bump(a.x,.0035)),-.0098*b-z),j=edge(.0010,-.0010,m)*step(x,1.);c=mix(c,c*vec3(.70,.73,.77),(1.-j)*(.26+.22*ns(p*700.).x));
  c=mix(c,mix(vec3(.64,.40,.355),vec3(.56,.325,.29),step(0.,z))*(.92+.12*ns(vec3(p.x*620.,p.yz*90.)).x),.80*j);c*=1.-.78*edge(.0015,.0002,abs(z-.0006*cos(a.x*190.)))*edge(.0245,.0205,a.x);c*=1.-.22*bump(z+.0126,.0028);gl=mix(gl,.42,j);}
 c*=thin()?mix(.50,1.,edge(.0,-.0036,s)):mix(.42,1.,edge(.0,-.0075,s));
 vec3 b;if(thin()){b=vec3(.118,.150,.232)*(.86+.24*f)*(.90+.22*l)*(1.+.22*n.z);b*=1.+.24*bump(s-.0015,.0012)*sin(o.y)-.20*bump(s-.0036,.0007);b*=mix(.45,1.,edge(.05,.85,ao));}
 else{vec3 k=knit(p);b=vec3(.158,.160,.168)*(.44+.66*k.x)*(.86+.16*k.y)*(.80+.42*k.z)*(.88+.24*f)*(.92+.18*l);b*=1.-.45*bump(s-.0094,.0011);b=mix(b,vec3(.30,.285,.25),.08*edge(.5,.7,ns(p*21.+4.).y));b*=mix(.42,1.,edge(.05,.85,ao));}
 b*=1.-.35*max(0.,-dip);c=mix(c,b,w);gl=mix(gl,thin()?.20:.04,w);}`;
    // Everything of cloth, leather and rubber: the camouflage of the player's sleeves (range-gl.js), on whatever runs along x, its folds, its seams.
    const RS_WEAR = `
const float STEP=.0011,OFF=.0025,SKIN=0.;const bool SOFT=false;
vec3 camo(vec3 p){vec3 q=p*vec3(15.,15.,24.)+3.;float s=ns(q*3.1).x,a=ns(q).x+.35*s,b=ns(q*1.25+11.).x+.4*s,d=ns(q*1.1+27.).x+.45*(1.-s),g=ns(q*vec3(1.7,1.7,2.4)+41.).x+.3*s;
 vec3 c=mix(vec3(.225,.180,.105),vec3(.115,.128,.062),edge(.52,.86,a));c=mix(c,vec3(.075,.052,.032),edge(.80,.84,b));c=mix(c,vec3(.045,.058,.032),edge(.86,.90,d));return sqrt(mix(c,vec3(.36,.31,.21),edge(.90,.94,g)));}
float tube(float a,float b){return pow(1.-min(1.,abs(a)*1.5),3.)*.62+pow(1.-min(1.,abs(b)*1.5),3.)*.38-.3;}
// Folds that run along x; how far along the upper arm or the forearm; how far a leg goes.
float fold(vec3 p,vec3 x,float al,float ro){vec3 W=vec3(sl(p*7.+3.),sl(p*7.+35.),sl(p*7.+74.)),z=p+W*.03;z=z*ro+x*dot(z,x)*(al-ro)+vec3(3.1,7.7,1.3);q[0]=z;q[1]=z*1.7+11.;q[2]=p*52.;many(3);return tube(r[0],r[1]);}
float sew(float x){return -.0007*bump(x,.0011)+.0004*bump(abs(x)-.0034,.0012);}
bool glove(){return I>3&&I<10||I>11&&I<18;}
bool sleeve(){return I>18&&I<23;}
// What holds the knees' guards, round the leg.
float kneestrap(vec3 p){return edge(.0105,.0090,min(abs(p.z-.4350-.10*p.y),abs(p.z-.5450+.10*p.y)))*step(p.y,.075);}
float armhole(vec3 a){return a.x-.1600-.10*(a.z-1.41)-.5*max(0.,1.33-a.z);}
vec3 palm(vec3 p){float s=sign(p.x);vec3 d=p-vec3(s*.553,.008,1.032);return vec3(dot(d,vec3(-s*-.0844,-.9929,-.0844)),dot(d,vec3(s*.6838,.1193,-.7198)),dot(d,vec3(s*.7247,.0030,.6890)));}
float relief(vec3 p){vec3 a=vec3(abs(p.x),p.yz);int m=int(what+.5);
 if(glove()){vec3 h=palm(p);if(m==4)return .0002*sl(p*420.)-.0010*bump(abs(h.x-.0102*floor(h.x/.0204+.5)*2.)-.0102,.0014)*step(.06,h.y);return .0005*sl(p*160.)+.00025*sl(p*420.)-(h.z<-.004?.0:.0006*pow(abs(sin(h.y*330.)),6.));}
 if(I==28||I==29){float x=a.x-.124;if(m==1)return .0011*step(.5,fract(p.y*72.))*step(.0,.020-abs(p.z-.008))-.0016*bump(p.z-.030,.0016);float h=.0006*sl(p*36.)+.00025*sl(p*300.)-.0012*pow(1.-abs(sl(vec3(p.x*14.,p.y*60.,p.z*22.))),5.)*bump(p.y-.080,.03);
  float l=p.z>.10?p.y-.028:p.z-.075;if(p.y>.012&&abs(x)<.022&&p.z>.072)h+=.0022*edge(.0030,.0016,abs(fract((p.z+abs(x)*.5)*62.)-.5)/62.)*edge(.020,.016,abs(x))+.0010*edge(.022,.020,abs(x));h+=sew(p.y-.095+.4*p.z)*step(p.z,.09)+.0014*bump(p.z-.228,.008);return h;}
 if(I==30){return .0006*sl(p*50.)-.0008*bump(p.x-.002,.0022)*step(0.,p.y)+sew(p.z-1.522+.12*p.y);}
 if(I==42||I==43||I==44){float z=I==42?p.z-1.749:dot(p-vec3(sign(p.x)*.285,-.017,1.308),vec3(sign(p.x)*.7086,-.035,-.7051));return .00025*sin(p.z*2600.)*sin((p.x+p.y)*2600.)+(I==42?.0010*edge(.0045,.0035,abs(z))-.0008*edge(.92,1.,cos((atan(p.x,p.y)*9.))):sew(abs(z)-.024));}
 if(I==45)return .00025*sin(p.z*2400.)*sin(p.x*2400.)+sew(max(abs(p.x)-.070,abs(p.z-1.350)-.042));
 if(I==10||I==50)return m==2?.0002*sin(p.z*3000.)*sin(p.y*3000.):0.;
 if(I==2){if(m==3)return .0;if(m==1)return .0004*sin(p.y*900.)+.0002*sl(p*300.);return .0007*sl(p*45.)+sew(p.x)+sew(a.x-.052+.4*(1.78-p.z))-.0006*bump(p.z-1.716,.0016);}
 if(I==46)return .0006*sl(p*40.)+sew(a.x-.034)+.0020*bump(p.z-1.7180,.003)*step(-.02,p.y);
 if(I==3){float f=fold(p,vec3(.94,.0,.33),5.,20.);return .0062*f+.0008*r[2]+.0005*sin(p.x*700.)*sin(p.z*700.);}
 if(sleeve()){float t=(a.x-.178)/.375;float h=.0066*fold(p,A.xyz,24.,9.)*(.5+.9*bump(t-.56,.15)+.7*bump(t-.02,.13)+.6*edge(.70,.9,t))+.0006*r[2];
  // The two straps of the forearm's guard, a pocket on the upper arm.
  float d=dot(p-vec3(sign(p.x)*.553,.008,1.032),vec3(-sign(p.x)*.6838,-.1193,.7198));return mix(h,.0032,edge(.0105,.0085,min(abs(d-.100),abs(d-.166))))+sew(dot(p,normalize(cross(A.xyz,vec3(0,1,0))))+.02)+(I==19||I==21?sew(armhole(a)):0.);}
 if(I==18)return .0050*fold(p,vec3(0,0,1),5.,13.)+.0005*r[2]+sew(armhole(a));
 float knee=bump(p.z-.49,.12),h=.0078*fold(p,vec3(0,0,1),mix(7.,21.,max(knee,edge(.36,.27,p.z))),8.5)*(.45+.9*knee+1.0*edge(.36,.27,p.z)+.6*edge(.72,.86,p.z))+.0007*r[2];if(m==1)h=.0010*r[2]+.0016*r[0];h=mix(h,.0034,kneestrap(p));
 return h+sew(a.x-mix(.125,.165,edge(.3,.92,p.z)))*step(0.,-p.y)+sew(p.z-.60)*step(0.,p.y)+sew(p.z-.372)*step(0.,p.y);}
void paint(vec3 p,vec3 a,vec3 n,float ao,float dip,vec3 sd,float gore,vec2 u,out vec3 c,inout float gl,inout float cut,inout float wet,inout float old){int m=int(what+.5);float w=ns(p*vec3(300.,300.,300.)).x,dirt=edge(.44,.68,ns(p*9.+sd).y);gl=.07;
 if(glove()){vec3 h=palm(p);if(m==4){c=vec3(.125,.133,.145)*(.9+.3*w);gl=.42;}else if(m==2){c=vec3(.29,.255,.185)*(.86+.3*w);gl=.10;}else{c=(h.z>-.006?Mt[5].rgb:Mt[4].rgb)*(.80+.42*w);gl=h.z>-.006?.10:.24;}c=mix(c,vec3(.33,.29,.23),.22*dirt);c*=mix(.55,1.,edge(.1,.8,ao));c*=1.-.30*max(0.,-dip);return;}
 if(I==28||I==29){c=m==1?vec3(.115,.105,.095)*(.85+.3*w):Mt[6].rgb*(.84+.32*w);gl=m==1?.12:.14;if(m!=1&&p.y>.012&&abs(a.x-.124)<.021&&p.z>.072)c*=fract((p.z+abs(a.x-.124)*.5)*62.)>.28&&fract((p.z+abs(a.x-.124)*.5)*62.)<.72?1.25:.72;c=mix(c,vec3(.34,.30,.245),.55*edge(.42,.70,ns(p*13.+sd).y+.35*edge(.10,.0,p.z)));c*=mix(.5,1.,edge(.1,.8,ao));return;}
 if(I==42||I==43||I==44||I==45||(I==2&&m!=3)){c=vec3(.80)*(.90+.14*w);if(I==42){float s=cos(atan(p.x,p.y)*9.);c*=mix(1.,.55,edge(.93,.985,s));}if(I==2)c*=.92;c=mix(c,c*.72,.55*dirt);c*=mix(.55,1.,edge(.1,.8,ao));c*=1.-.35*max(0.,-dip);gl=.10;return;}
 // On the cap so dark that its dye does not show.
 if(I==10||I==50||I==2){c=I==2?vec3(.075)*(.9+.2*w):m==5?vec3(.11,.11,.115):vec3(.225,.20,.155)*(.80+.4*w);gl=m==3?.34:.10;c*=mix(.6,1.,edge(.1,.8,ao));return;}
 if(I==3){float k=(p.x*.94+p.z*.33+.012*sl(p*12.))*105.,l=(p.z*.94-p.x*.33+p.y*.4+.012*sl(p*12.+9.))*105.,x=step(.42,abs(fract(k)-.5))+step(.42,abs(fract(l)-.5));c=mix(vec3(.50,.43,.32),vec3(.20,.19,.145),min(1.,x)*.85);c*=.82+.36*w;}
 // Plain over the chest, where the vest lies; from the seam at the shoulder on in camouflage, which runs along the arm.
 else{bool arm=sleeve()||I==18;vec3 x=I==20||I==22?A.xyz:vec3(sign(p.x)*.7004,-.0348,-.7128);c=camo(arm?vec3(p.y*1.1+.4,dot(p,x)*1.05,dot(p,normalize(cross(x,vec3(0,1,0))))*.72):p)*(.90+.18*w);if(I==18||I==19||I==21)c=mix(Mt[3].rgb*(.84+.32*w),c,edge(-.0010,.0010,armhole(a)));}
 if(sleeve()){float d=dot(p-vec3(sign(p.x)*.553,.008,1.032),vec3(-sign(p.x)*.6838,-.1193,.7198)),k=edge(.0100,.0088,min(abs(d-.100),abs(d-.166)));c=mix(c,vec3(.29,.255,.185)*(.80+.4*w),k);}
 if(I>23&&I<28)c=mix(c,vec3(.135,.135,.14)*(.75+.5*w),kneestrap(p));
 c=mix(c,vec3(.35,.31,.245),(I>22&&I<28?.42:.18)*edge(.46,.70,ns(p*8.+sd).y+.30*edge(.45,.24,p.z)+.20*bump(p.z-.47,.07)*step(0.,p.y)-.05));c*=mix(vec3(.50,.47,.44),vec3(1),edge(.08,.85,ao));c*=1.-.35*max(0.,-dip);c*=.94+.10*max(0.,dip);}`;
    const RS_GEARS = `
const float STEP=.0008,OFF=-.0035,SKIN=0.;const bool SOFT=false;
// The hard mask's holes: almonds, their outer corners a little higher; under 0 inside.
float hole(vec3 p){float x=abs(p.x)-.0365,z=p.z-1.6625-.08*x;return abs(z)-.0118*pow(max(0.,1.-x*x/(.0275*.0275)),x<0.?.42:.70)+(abs(x)>.0275?.01:0.);}
bool hard(){return I==47||I==1;}
// Rows of webbing sewn down every 38 mm: how high, on the flat of what faces front or back.
float molle(vec3 p,float z){float y=abs(mod(z,.038)-.019);return .0015*edge(.0132,.0120,y)*(1.-.75*bump(mod(p.x+.019,.038)-.019,.0016));}
float sew(float x){return -.0006*bump(x,.0010)+.0004*bump(abs(x)-.0030,.0011);}
float relief(vec3 p){vec3 a=vec3(abs(p.x),p.yz);q[0]=p*12.;q[1]=p*60.;q[2]=p*vec3(13.,13.,110.);many(3);int w=int(what+.5);float h=0.;
 if(w==1){h=.0009*r[0]+.0003*r[1]+.00012*sin(p.x*2500.)*sin(p.z*2500.);if(I==33&&p.y<-.12){h+=molle(p,p.z)*step(p.z,1.300)*step(a.x,.092);h+=sew(a.x-.088)+.0014*bump(a.x-.056,.010)*step(1.18,p.z);h+=sew(p.z-1.384);}
  if(I==32&&p.y>.10){if(p.z>1.255)h+=molle(p,p.z)*step(.045,a.x)*step(p.z,1.345);h+=.0012*edge(.003,.0,abs(p.z-1.262)-.003)*step(p.z,1.27);h+=sew(abs(mod(p.x+.0385,.077)-.0385)-.029)*step(p.z,1.27);}if(I==34)h+=.0014*edge(.010,.008,abs(abs(p.x)-.086));}
 else if(w==2)h=.0006+.0002*sin((p.z+p.x*.3)*1900.)+.0003*r[1]+(I==39?sew(abs(p.z-1.008)-.018):I==34?molle(vec3(p.y,p.xz),p.z-.012):0.);
 else if(w==3)h=.0003*r[0]+.00012*sl(p*420.)-(I==37||I==38?.0014*bump(mod(p.z,.030)-.015,.0016):I==35||I==36?.0012*bump(mod(dot(p,A.xyz),.024)-.012,.0016):I==31?.0016*bump(mod(p.y+.004,.017)-.0085,.0020)*step(.10,a.x):I==40?.0010*bump(length(p.yz-vec2(-.003,1.6565))-.022,.0012):I==41?.0012*bump(mod(p.z,.0125)-.006,.0012)*step(1.826,p.z):0.);
 else if(w==4)h=.0004*r[0]+.00010*sl(p*500.)-.0011*bump(length(vec2(a.x-.026,p.z-1.7600))-.0045,.0010)*step(.05,p.y)+.0009*edge(.0012,-.0012,max(abs(abs(p.x)-.050)-.022,abs(p.y+.035)-.036))*step(1.74,p.z);
 else if(w==9){float e=p.y>.06?hole(p):1.;h=.0002*r[0]-.0030*edge(.0040,.0,e)+.0007*bump(e-.0055,.0018);if(I==1){float z=p.z-1.6000-.55*(p.x+.040);h-=.0009*bump(z+.0012*sl(p*90.),.0011)*edge(.026,.018,abs(p.x+.044));}}
 else if(w==5)h=.0002*r[1];else if(w==8)h=.0012*edge(.0032,.0020,abs(mod(p.z,.0125)-.00625))-.0010*bump(p.x-.077*floor(p.x/.077+.5),.0030);return h;}
void paint(vec3 p,vec3 a,vec3 n,float ao,float dip,vec3 sd,float gore,vec2 u,out vec3 c,inout float gl,inout float cut,inout float wet,inout float old){int w=int(what+.5);float k=ns(p*24.+sd).y,f=ns(p*300.).x;
 c=w==1?Mt[0].rgb:w==2?Mt[1].rgb:w==3?Mt[2].rgb:w==4?Mt[3].rgb:w==5?Mt[4].rgb:w==7?vec3(.10,.17,.16):w==8?Mt[6].rgb:Mt[5].rgb;gl=w==1?.09:w==2?.10:w==3?.40:w==4?.26:w==5?.20:w==7?.97:w==8?.36:.70;c*=.86+.26*(w<3?f:ns(p*90.).x);
 if(hard()){if(w==9){float t=p.y>.06?hole(p):1.,f0=ns(p*vec3(30.,30.,17.)+sd).y,s=ns(p*150.).x;gl=.50;
   // The holes: dark, a hint of an eye behind each.
   if(t<0.){vec2 e=vec2(abs(p.x)-.0335,p.z-1.6612);float r=length(e),w=max(abs(e.x)*.72,abs(e.y)*1.35+abs(e.x)*.35);c=mix(vec3(.028),vec3(.115,.080,.068),.75*edge(.0135,.0060,length(e*vec2(.62,1.))+.25*max(0.,e.y)));c=mix(c,vec3(.27,.26,.25),edge(.0085,.0062,w));c=mix(c,vec3(.115,.105,.090),edge(.0056,.0048,r)*step(w,.0085));c=mix(c,vec3(.01),edge(.0026,.0020,r));c*=edge(-.0010,-.0042,t)*mix(.45,1.,edge(.0060,-.0040,e.y));gl=0.;return;}
   // Black: satin, rubbed bare down the brow to the nose and along the rim. Bone: chipped to the dark below, a stroke of olive over one eye, a cut across a cheek.
   float line=edge(.955,.99,1.-abs(sl(vec3(p.x*95.,p.y*40.,p.z*13.)+3.)))*step(.62,ns(p*15.+8.).x),f1=ns(p*vec3(70.,70.,46.)+5.).y,rim=edge(.0050,.0008,p.y-.0465-.16*(1.65-p.z))*edge(.36,.52,ns(p*95.).y);
   if(I==47){c=vec3(.150,.157,.172)*(.88+.24*ns(p*330.).x)*(.93+.14*f0);float b=bump(p.x+.0025+.007*sl(p*26.),.0115)*edge(1.640,1.664,p.z);c=mix(c,vec3(.37,.375,.38),.55*b*edge(.30,.60,f1));c=mix(c,vec3(.76,.77,.775)*(.78+.34*s),.90*b*edge(.47,.56,ns(p*vec3(120.,120.,80.)+5.).y)+.70*edge(.645,.690,f1)*edge(.026,.006,p.y-.0465-.16*(1.65-p.z)));c=mix(c,vec3(.36,.365,.37),.40*line+.35*edge(.45,.95,dip+.35*(k-.4)));c=mix(c,vec3(.47,.475,.48),.75*rim);gl=.62;}
   else{c=vec3(.700,.665,.570)*(.90+.14*ns(p*60.).x)*(.95+.10*ns(p*330.).x);float o=edge(.0135,.0085,abs(p.x-.0365+.004*sl(vec3(p.x*20.,1.,p.z*60.)))+.003*sl(p*160.))*edge(.40,.52,ns(vec3(p.x*260.,p.y*20.,p.z*16.)).x+.22);c=mix(c,vec3(.250,.270,.170)*(.85+.3*s),.88*o);c=mix(c,vec3(.44,.40,.32),.45*edge(.56,.70,f0));
    c=mix(c,vec3(.20,.195,.19),.85*max(rim,edge(.690,.715,f1+.05*(s-.5)-.05*edge(.05,.10,p.y)))+.5*line);float z=p.z-1.6000-.55*(p.x+.040);c=mix(c,vec3(.13,.125,.12),edge(.0026,.0012,abs(z+.0012*sl(p*90.)))*edge(.026,.018,abs(p.x+.044)));}
   c=mix(c,c*.40,edge(.0030,.0008,t));c*=mix(vec3(.45,.43,.42),vec3(1),edge(.02,.60,ao));return;}
  if(w==5){c=vec3(.10)*(.9+.3*f);gl=.04;return;}if(w==2){c=vec3(.175,.175,.18)*(.70+.6*f)*(.72+.40*abs(sin(p.z*1500.)));gl=.08;c*=mix(.5,1.,edge(.05,.8,ao));return;}}
 // On the helmet strips of felt; edges worn pale; dust that lies on what looks up.
 if(w==4){float v=edge(.0012,-.0012,max(abs(a.x-.050)-.022,abs(p.y+.035)-.036))*step(1.74,p.z);c=mix(c,Mt[0].rgb*(.80+.3*f),v);gl=mix(gl,.05,v);}
 float e=edge(.2,.85,dip+.7*(k-.5))*(w==5||w==7?0.:1.);c=mix(c,w<3?c*1.55+.02:c*1.4+.10,.42*e);if(w==3||w==4||w==6)c=mix(c,c*1.5+.08,.45*edge(.95,.99,1.-abs(r[2]))*step(.55,ns(p*13.).x));
 c=mix(c,vec3(.37,.325,.26),(w==7?0.:.20)*edge(.46,.66,k+.12*n.z-.04));c*=mix(vec3(.45,.43,.42),vec3(1),edge(.05,.80,ao));c*=1.-.40*max(0.,-dip);}`;
    // His sheets: the body's, the gear's. ink, with: as RB_SKINS has them.
    const RS_SKINS = [{ seed: 12, ink: ['#C08E6C', '#B0624C', '#2E2219', '#6A6048', '#2F2C28', '#5B5544', '#7A6546', '#000000'], with: { hair: 0, rot: 0, right: 0, left: 0, gore: 0 }, cuts: [] }, { seed: 77, ink: ['#5C573E', '#4E4A36', '#22242A', '#6E6850', '#17171A', '#77787A', '#8A7850', '#000000'], with: { hair: 0, rot: 0, right: 0, left: 0, gore: 0 }, cuts: [] }];
    const RS_SRC = Object.fromEntries([['rsface', RS_FACE], ['rswear', RS_WEAR], ['rskit', RS_GEARS]].map(([k, f]) => [k, [RBL_SRC.skin[0], RBL_LUMP.replace('/*box*/', RB_BOX) + f + RBL_MAIN]]));

    // ── Making and drawing him ────────────────────────────────────────
    // Four looks: his colour as light and for the print, and what is his of the rest: pieces of his mesh after the base [from patch, to patch], in the order of RS_KIT.patch: hard mask, black 7, bone 8, helmet 9,
    // goggles 10, band 11, strap and microphone 12, covered helmet 13, cap 14, scarf 15, his head in the knitted mask 16 17 or in the thin one 18 19, the microphone alone 20.
    const RS_BASE = 7, RS_LOOK = [
        { name: 'Blue', hex: '#4FA8FF', ink: [0.055, 0.25, 1.0], wears: [[7, 8], [9, 12], [18, 20]] }, { name: 'Orange', hex: '#FF9A3D', ink: [1.2, 0.32, 0.03], wears: [[10, 14], [15, 18]] },
        { name: 'Green', hex: '#5CE07A', ink: [0.09, 0.66, 0.15], wears: [[8, 10], [11, 12], [16, 18]] }, { name: 'Violet', hex: '#B98CFF', ink: [0.50, 0.145, 1.02], wears: [[14, 15], [18, 21]] }];
    // Red against blue: the same four men in a side's colour, their camouflage dyed with it as well (cloth: how much). Seats 0 to 3 of either side; which look that is.
    [['Red', '#FF6A5E', [1.15, 0.075, 0.05]], ['Blue', '#5AA9FF', [0.12, 0.38, 1.2]]].forEach(([name, hex, ink]) => RS_LOOK.slice(0, 4).forEach(L => RS_LOOK.push({ name, hex, ink, cloth: 0.7, wears: L.wears })));
    const rsSide = (side, seat) => (side === 'blue' ? 8 : 4) + (seat & 3);
    // His programs, linked in the background while he is being meshed, as the zombies' are (rzReady); a step that needs them waits first in the queue.
    function rsReady(G) {
        const gl = G.gl, M = G.squad; if (M.linked || G.bad) return M.linked;
        if (!M.all) { const sh = (type, s) => { const o = gl.createShader(type); gl.shaderSource(o, s); gl.compileShader(o); return o; }; M.all = Object.keys(RS_SRC).map(k => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, RS_SRC[k][0])); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, RGL_FRAG + RS_SRC[k][1])); gl.linkProgram(p); return { k, p, u: {} }; }); return false; }
        if (!rzReady(G) || (G.par && !M.all.every(o => gl.getProgramParameter(o.p, G.par.COMPLETION_STATUS_KHR)))) return false;
        const bad = M.all.find(o => !gl.getProgramParameter(o.p, gl.LINK_STATUS)); if (bad) { if (!gl.isContextLost()) console.warn('Range:', gl.getAttachedShaders(bad.p).map(s => gl.getShaderInfoLog(s)).join(' '), gl.getProgramInfoLog(bad.p)); G.bad = true; return false; }
        M.all.forEach(o => { G.prog[o.k] = o; gl.useProgram(o.p); gl.uniformBlockBinding(o.p, gl.getUniformBlockIndex(o.p, 'Fr'), 0); G.units.forEach((t, i) => { const l = gl.getUniformLocation(o.p, t); if (l) gl.uniform1i(l, i); }); }); return (M.linked = true);
    }
    const rsStep = (G, f) => { const g = mk => { if (rsReady(G)) f(mk); else if (!G.bad) G.todo.unshift(g); }; g.paint = true; G.todo.push(g); };
    // Everything a teammate needs, as steps to run one a frame, after rblInit: G.squad.ready when he can be drawn.
    function rsInit(G) {
        if (G.squad) return; const M = G.squad = Object.assign(rbMake(RS_KIT), { ready: false, linked: false, all: null }), size = Object.assign({}, G.body.size, { strips: 8 }); rsReady(G); M.step.forEach(f => G.todo.push(f));
        G.todo.push(() => { rblMeshes(G, M, 'mate'); rblSheets(G, M, 2, size); G.gl.bindTexture(G.gl.TEXTURE_2D_ARRAY, G.body.tex); });
        RS_ARMS.concat('knife').forEach(k => G.todo.push(() => { if (G.arms['mate-' + k] !== 'made') rglLean(G, () => rsArm(G, k)); })); rblPaint(G, M, RS_SKINS, 'mate-paint', size, f => rsStep(G, f));
    }
    // The teammates among a crowd, by the same programs with their own meshes and sheets: B.worn 4 + his look. put: as rblDraw draws one mesh for many.
    function rsDraw(G, n, put) {
        const gl = G.gl, B = G.body, L = []; for (let i = 0; i < Math.min(n, B.seen); i++) if (B.worn[i] > 3 && B.worn[i] < 4 + RS_LOOK.length) L.push(i); if (!L.length) return; gl.activeTexture(gl.TEXTURE0 + rblUnit('tBody')); gl.bindTexture(gl.TEXTURE_2D_ARRAY, G.squad.tex);
        [['mate-near', 0, B.split[0]], ['mate-mid', B.split[0], B.split[1]], ['mate-far', B.split[1], B.seen]].forEach(([m, a, b]) => {
            const who = L.filter(i => i >= a && i < b); if (!who.length) return; const q = G.mesh[m + '-gear'], F = q.from.concat(q.count); put(m, who, 0, G.mesh[m].count); put(m + '-gear', who, 0, F[RS_BASE]);
            for (let k = RS_BASE; k < q.from.length;) { const on = j => who.filter(i => RS_LOOK[B.worn[i] - 4].wears.some(([x, y]) => j >= x && j < y)), now = on(k); let e = k + 1; while (e < q.from.length && on(e).join() === now.join()) e++; if (now.length) put(m + '-gear', now, F[k], F[e]); k = e; }
        });
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, B.tex);
    }

    // ── How he stands and moves ───────────────────────────────────────
    // Told in his own space: x to his right, y ahead of him, level, z up from the ground he stands on. A pose: r the hips' place, h, b, c, n the turns of hips, belly, chest and head [forward, to the right, round],
    // g the gun [place, round, up, over], on how much each hand holds it, a the hands where they do not [wrist, to the knuckles, back of the hand, where the elbow goes], f the feet [ankle, heel up, round, where the knee goes].
    const rsMix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => rsMix(v, b[i], t)) : a + (b - a) * t), rsRamp = (t, a, b) => pcEase((t - a) / (b - a)), rsPeak = (t, a, b, c, d) => rsRamp(t, a, b) * (1 - rsRamp(t, c, d)), rsWrap = a => Math.atan2(Math.sin(a), Math.cos(a)), rsClamp = (v, a, b) => Math.max(a, Math.min(b, v));
    // The guns: where the butt ends, how far along and how high over the barrel the sights are, how far he turns his left side forward to hold it, how far to the right the butt sits, how far the left hand may come back along it.
    const RS_GUN = { smg: { butt: [0, -0.356, -0.014], eye: [-0.03, 0.0885], turn: 0.24, seat: 0.09, slide: 0.03 }, rifle: { butt: [0, -0.360, -0.014], eye: [-0.03, 0.0885], turn: 0.48, seat: 0.08, slide: 0.07 }, shotgun: { butt: [0, -0.384, -0.022], eye: [-0.09, 0.0737], turn: 0.66, seat: 0.07, slide: 0.08 }, pistol: { eye: [-0.08, 0.0572], turn: 0.06, slide: 0 }, eagle: { eye: [-0.09, 0.0700], turn: 0.06, slide: 0 } };
    // One man's own ways, kept from picture to picture (q.S): what follows what he does, a moment behind it, is in m.
    const rsStyle = seat => ({ seat, size: [1, 1.02, 0.985, 1.01][seat & 3], ph: seat * 1.9, m: null });
    // How far a double step takes him at that speed, and which share of it a foot is on the ground; shorter backwards.
    const rsGait = (v, back) => { const L = back ? 0.66 + 0.44 * v : 0.72 + 0.5 * v; return [L, rsClamp((back ? 0.62 : 0.74) / L, 0.2, 0.62)]; };
    // What has changed since the last picture: how fast he goes, which way his hips face, how far the gun is up, where his feet are.
    function rsFollow(q, S) {
        const M = S.m || (S.m = { t: q.t, new: true }), first = M.new || Math.abs(q.t - M.t) > 1.2 || Math.hypot(q.x - M.x, q.y - M.y) > 3, dt = first ? 0 : Math.max(0, Math.min(0.1, q.t - M.t)), ease = (k, to, rate) => { M[k] = first ? to : M[k] + (to - M[k]) * (1 - Math.exp(-rate * dt)); }, go = (k, to, s) => { M[k] = first ? to : to > M[k] ? Math.min(to, M[k] + dt / s) : Math.max(to, M[k] - dt / s); };
        const act = q.act && q.act.k, low = q.down || q.help || q.dead, z0 = first ? q.z || 0 : M.z, arm = q.arm || 'smg'; if (!first && !dt) { M.dt = 0; return M; }
        ease('px', q.vx || 0, 14); ease('py', q.vy || 0, 14); const want = Math.hypot(M.px, M.py); ease('real', dt ? Math.hypot(q.x - M.x, q.y - M.y) / dt : want, 14);
        // Against a wall he wants to go and does not: his legs do what the ground says.
        const free = want > 0.3 ? rsClamp((M.real / want - 0.15) / 0.6, 0, 1) : 1; M.vx = M.px * free; M.vy = M.py * free; const v = Math.hypot(M.vx, M.vy), c = Math.cos(q.yaw), s = Math.sin(q.yaw), ahead = M.vx * s + M.vy * c, aside = M.vx * c - M.vy * s, on = v > 0.35, way = Math.atan2(aside, ahead);
        // Backwards from a little past sideways on; what is in between keeps the side it has.
        M.back = on && (Math.abs(way) > 2.05 || (M.back && Math.abs(way) > 1.75)); if (dt && q.kick > 0.3) M.hot = 0.9; else M.hot = Math.max(0, (M.hot || 0) - dt); if (first && q.kick > 0.3) M.hot = 0.9;
        go('run', on && v > 4.5 && ahead > 0.8 * v && !(q.ads > 0.3) && !M.hot ? 1 : 0, 0.22); ease('go', Math.min(1, v / 1.5), 12); ease('up', !M.run && (q.ads > 0.3 || M.hot > 0 || (q.reload < 0 && act === 'x')) ? Math.max(q.ads || 0, M.hot > 0 ? 1 : 0) : 0, 13); ease('duck', q.duck || 0, 18);
        const long = !RG_HIPS.includes(arm) && arm !== 'nade', stand = long ? 0.40 + 0.12 * M.up : 0.12, turn = M.back ? way - Math.sign(way) * Math.PI : way; ease('hip', on ? rsClamp(turn, 0.4 * (RS_GUN[arm] || RS_GUN.pistol).turn - 0.95, 0.98) * (1 - 0.15 * M.run) : stand, on ? 11 : 7);
        const clear = q.off === undefined ? q.z || 0 : q.off; ease('air', clear > 0.06 && act !== 'vault' && act !== 'climb' ? 1 : 0, 16); const fall = first || !dt ? 0 : (z0 - (q.z || 0)) / dt; if (!first && M.clear > 0.04 && !(clear > 0.02)) M.dip = Math.min(0.2, 0.045 * Math.abs(M.fall || 2)); M.clear = clear; M.dip = (M.dip || 0) * Math.exp(-9 * dt); M.fall = fall;
        if (q.down && !M.down && M.did === 'roll') M.down = 0.6; go('load', q.reload >= 0 ? 1 : 0, 0.2); ['down', 'help', 'dead'].forEach((k, i) => go(k, q[k] ? 1 : 0, [0.6, 0.45, 0.9][i]));
        // On the ground his body stays as it fell while he looks about; only when he looks further than his neck lets him does he turn over there.
        const off = first ? 0 : rsWrap(q.yaw - M.yaw), lies = !first && (M.down || M.dead); M.free = first || !lies && (M.free || Math.abs(off) < 0.06); if (M.free) M.yaw = q.yaw; else { const over = off - rsClamp(off, -1.15, 1.15); M.yaw += q.down || q.dead ? rsClamp(over, -1.4 * dt, 1.4 * dt) : off * (1 - Math.exp(-9 * dt)); } M.look = rsClamp(rsWrap(q.yaw - M.yaw), -1.15, 1.15); M.lean = M.lean || [0, 0]; const pull = first || !dt ? [0, 0] : [(q.vx || 0) - M.vx, (q.vy || 0) - M.vy]; [pull[0] * s + pull[1] * c, pull[0] * c - pull[1] * s].forEach((a, i) => { M.lean[i] += (rsClamp(a * 0.09, -0.22, 0.22) - M.lean[i]) * (1 - Math.exp(-10 * dt)); });
        // Another gun: the one he has goes down, the next comes up.
        if (first) { M.arm = arm; M.swap = 1; } else if (arm !== M.arm && M.swap >= 1) M.swap = 0; if (M.swap < 1) { const was = M.swap; M.swap = Math.min(1, M.swap + dt / 0.42); if (was < 0.45 && M.swap >= 0.45) M.arm = arm; } ease('blade', (RS_GUN[M.arm] || RS_GUN.pistol).turn, 11);
        M.dt = dt; if (first) { M.hands = M.f = M.over = M.from = M.gun = null; M.fade = M.move = 0; M.soft = {}; } rsSteps(q, M, v, dt, first || !!low || act === 'roll' || act === 'vault' || act === 'climb' || M.air > 0.4); Object.assign(M, { t: q.t, x: q.x, y: q.y, z: q.z || 0, new: false, v, way, ahead, aside, on }); return M;
    }
    // His feet, where they stand in the world: one stays put till its turn comes, then swings to where he will be. loose: they hang; they land where he stands.
    function rsSteps(q, M, v, dt, loose) {
        const A = M.yaw + M.hip, [L, st] = rsGait(v, M.back), on = v > 0.35, d = on ? [M.vx / v, M.vy / v] : [0, 0], wide = 0.135 - 0.05 * Math.min(1, v / 5), long = !RG_HIPS.includes(M.arm) && M.arm !== 'nade', kneel = M.duck * (1 - Math.min(1, v / 0.6));
        const spot = i => { const s = i ? -1 : 1, x = s * wide, y = on ? 0 : (i ? 0.15 : -0.13) * (long ? 1 : 0.5) + kneel * (i ? 0.18 : -0.26); return [q.x + x * Math.cos(A) + y * Math.sin(A), q.y - x * Math.sin(A) + y * Math.cos(A), A + s * (on ? 0.06 : 0.16)]; }, front = 0.42 * st * L;
        if (loose && M.f && dt) { const k = 1 - Math.exp(-14 * dt); M.went = false; M.f.forEach((f, i) => { const p = spot(i); f.x += q.x - M.x; f.y += q.y - M.y; f.x += (p[0] - f.x) * k; f.y += (p[1] - f.y) * k; f.a += rsWrap(p[2] - f.a) * k; f.u = -1; }); return; }
        if (loose || !M.f) { if (!M.f) M.ph = 0; M.went = on && !loose; M.f = [0, 1].map(i => { const p = spot(i), t = (M.ph + 0.5 * i) % 1, w = !on || loose ? 0 : t < st ? front - t * L : -front * 1.38 + ((t - st) / (1 - st)) * st * L; return { x: p[0] + d[0] * w, y: p[1] + d[1] * w, a: p[2], u: on && !loose && t >= st ? (t - st) / (1 - st) : -1, rate: 1 / (1 - st), from: [p[0] - d[0] * front * 1.38, p[1] - d[1] * front * 1.38, p[2]] }; }); return; }
        // Whoever stops or sets off in the middle of a step begins that step anew from where the foot is. Setting off, the foot that is behind goes first.
        if (on !== M.went) M.f.forEach(f => { if (f.u >= 0) { f.from = [f.x, f.y, f.a]; f.u = 0; f.rate = 1 / (1 - st); } });
        if (on && !M.went) M.ph = (M.f[0].x - M.f[1].x) * d[0] + (M.f[0].y - M.f[1].y) * d[1] < 0 ? 0.5 : 0; M.went = on; if (on) M.ph = (M.ph + v * dt / L) % 1;
        M.f.forEach((f, i) => {
            const p = spot(i), t = (M.ph + 0.5 * i) % 1, o = M.f[1 - i], off = Math.hypot(f.x - p[0], f.y - p[1]), turned = Math.abs(rsWrap(p[2] - f.a));
            if (f.u < 0 && (on ? (t >= st && t < 0.97) || off > 0.62 : o.u < 0 && (off > 0.09 || turned > 0.42))) { f.u = 0; f.from = [f.x, f.y, f.a]; f.rate = 1 / Math.max(0.2, 1 - t); }
            if (f.u < 0) return; f.u += on ? dt * v / L * f.rate : dt / 0.24; const e = Math.min(1, f.u), rest = on ? (1 - e) / f.rate * L / v : 0, to = [p[0] + M.vx * rest + d[0] * front, p[1] + M.vy * rest + d[1] * front], k = e * e * (3 - 2 * e) * 0.5 + e * 0.5;
            f.x = f.from[0] + (to[0] - f.from[0]) * k; f.y = f.from[1] + (to[1] - f.from[1]) * k; f.a = f.from[2] + rsWrap(p[2] - f.from[2]) * k; if (f.u >= 1) f.u = -1;
        });
    }

    // On his feet: standing, walking, running, crouched, in the air, the gun low, at his shoulder or before him as he runs.
    function rsStand(q, S, M) {
        const t = q.t, arm = M.arm, pistol = RG_HIPS.includes(arm) || arm === 'nade', v = M.v, up = M.up, run = M.run, go = M.go, duck = M.duck, air = M.air, pitch = rsClamp(q.pitch || 0, -1.3, 1.3), tau = 6.2832, [L, st] = rsGait(v, M.back), kick = q.kick || 0, idle = 1 - go, breath = Math.sin(t * 1.7 + S.ph) * (1 - 0.6 * up);
        // Lowest as a foot passes under him when he runs, highest when he walks.
        const beat = Math.cos(2 * tau * (M.ph - st / 2)) * go, sway = Math.sin(tau * (M.ph - st / 2) + 1.5708) * go, swing = Math.sin(tau * (M.ph - st / 2)) * go, trot = rsClamp((v - 1.6) / 2, 0, 1), kneel = duck * (1 - Math.min(1, v / 0.6));
        const lean = 0.05 + 0.08 * up * (pistol ? 0.7 : 1) + (0.05 + 0.13 * trot + 0.14 * run) * go * (M.back ? -0.3 : Math.max(0, Math.cos(M.way)) * 0.8 + 0.2) + duck * (0.42 + 0.14 * go), tip = 0.05 * go * Math.sin(M.way) * trot, hip = M.hip, side = Math.sin(hip);
        const r = [0.020 * sway * (1 - 0.6 * trot) + 0.03 * trot * go * Math.sin(M.way), -0.02 - 0.05 * duck + 0.04 * trot * go * Math.cos(M.way), 0.95 - 0.040 - 0.030 * go - (0.030 + (M.back ? 0.022 : 0)) * trot - 0.02 * up + (0.016 - 0.052 * trot) * beat - M.dip - 0.375 * duck + 0.003 * breath * idle];
        const h = [0.35 * lean + 0.10 * duck + 0.5 * M.lean[0], 0.4 * tip + 0.5 * M.lean[1] - 0.05 * sway * go, hip + (M.back ? 1 : -1) * -0.13 * swing], blade = M.blade + (pistol ? 0 : 0.12 * (1 - up)) + 0.14 * Math.min(0, hip), turn = blade * (1 - run) + run * (0.10 * swing);
        // The trunk goes with the aim, up and down as well; half of that the arms do.
        const c = [lean + 0.7 * M.lean[0] - (0.42 * up + 0.22) * pitch * (1 - run) + 0.012 * breath - 0.03 * kick, tip * 0.6 + 0.4 * M.lean[1], turn - 0.02 * kick], b = [0.55 * c[0] + 0.45 * h[0], 0.5 * (h[1] + c[1]), h[2] + 0.45 * rsWrap(c[2] - h[2])];
        return { r, h, b, c, n: [-pitch * (1 - 0.3 * run) + 0.06 * run, 0.10 * up * (pistol ? 0 : 1), 0], beat, sway, swing, pitch, up, run, kick, breath, idle, arm, pistol, g: null, on: [1, 1], a: null, f: rsLegs(q, S, M, v, st, trot, kneel), air };
    }
    // Feet from the world into his space; how the heel comes up and the toes do; hanging in the air.
    function rsLegs(q, S, M, v, st, trot, kneel) {
        const c = Math.cos(M.yaw), s = Math.sin(M.yaw), z = S.size, [dx, dy] = v > 0.35 ? [M.vx / v, M.vy / v] : [0, 0];
        return M.f.map((f, i) => {
            const X = (f.x - q.x) / z, Y = (f.y - q.y) / z, k = i ? -1 : 1, a = f.a - M.yaw, fw = dx * Math.sin(f.a) + dy * Math.cos(f.a), p = (M.ph + 0.5 * i) % 1, on = M.on ? 1 : 0; let roll = 0, up = 0;
            if (f.u < 0) { const u = Math.min(1, p / st); roll = on * (fw > 0 ? -0.24 * fw * Math.max(0, 1 - u / 0.16) + (0.62 + 0.2 * trot) * fw * Math.pow(Math.max(0, (u - 0.58) / 0.42), 2) : 0.42 * -fw * Math.pow(Math.max(0, 1 - u / 0.3), 2) + 0.34 * fw * Math.pow(Math.max(0, (u - 0.6) / 0.4), 2)); roll = roll * (1 - kneel) + kneel * (i ? 0 : 1.15); }
            else { const u = f.u, l = M.on ? 0.075 + 0.17 * trot + 0.12 * M.run : 0.05; up = l * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.82)), 1.3); roll = on * (fw > 0 ? fw * ((0.82 + 0.35 * trot + 0.25 * M.run) * (1 - rsRamp(u, 0.12, 0.85)) - 0.24 * rsRamp(u, 0.6, 1)) : fw * 0.34 * (1 - rsRamp(u, 0, 0.35)) - fw * 0.42 * rsRamp(u, 0.35, 1)) + (1 - on) * 0.35 * Math.sin(Math.PI * u); }
            // No foot jumps, whatever he breaks off. Heel up, it turns on its ball; toes up, on its heel: the ankle goes round that.
            const near = (n, v, most) => (f[n] = f[n] === undefined ? v : f[n] + rsClamp(v - f[n], -most * M.dt, most * M.dt)); up = near('up', up, 5); roll = near('roll', roll, 22);
            const co = Math.cos(roll), si = Math.sin(roll), on2 = roll > 0 ? 0.118 * (1 - co) + 0.085 * si : 0.045 * (co - 1) + 0.085 * si, foot = [X * c - Y * s + on2 * Math.sin(a), X * s + Y * c + on2 * Math.cos(a), up + 0.085 * co + (roll > 0 ? 0.118 : -0.045) * si + (i ? 0 : 0.035 * kneel), roll, a, Math.sin(a) + 0.16 * k + 0.10 * k * M.duck, Math.cos(a), 0];
            return M.air < 0.01 ? foot : rsMix(foot, [0.11 * k + 0.03 * Math.sin(M.hip), i ? 0.16 : -0.16, i ? 0.24 : 0.16, i ? 0.25 : 0.8, M.hip + 0.1 * k, 0.15 * k + Math.sin(M.hip), 1, 0], M.air);
        });
    }

    // ── What he does ──────────────────────────────────────────────────
    // Each lays hands on a pose D of rsStand's. A free hand: wrist, to the knuckles, back of the hand, where the elbow goes.
    const RS_HAND = { nade: { w: [0.052, -0.058, -0.014], y: [-0.12, 0.86, 0.5], z: [0.93, -0.1, 0.36], s: 1 }, knife: { w: [-0.051, 0.246, 0.04], y: [0.35, 0.8, -0.48], z: [-0.864, 0.21, -0.28], s: -1 } };
    const RS_EASY = [[0.27, 0.02, 0.90, 0.02, 0.35, -0.94, 0.94, -0.05, 0.10, 0.5, -0.9, 0], [-0.27, 0.02, 0.90, -0.02, 0.35, -0.94, -0.94, -0.05, 0.10, -0.5, -0.9, 0]];
    // Along rows [when, …], smooth through each.
    const rsWay = (rows, t) => rows[0].slice(1).map((_, i) => rbCurve(rows.map(r => [r[0], r[i + 1]]), t));
    // The throw: both hands about to pull the pin; cocked over the shoulder or low by the hip, the other arm out to aim; and away.
    const RS_TOSS = {
        rest: [[0.105, 0.300, 1.215, -0.30, 0.80, 0.50, 0.92, 0.05, 0.38, 0.8, -0.5, -0.7], [-0.075, 0.300, 1.185, 0.55, 0.72, 0.40, -0.55, 0.60, -0.58, -0.8, -0.4, -0.7]],
        off: [[0.135, 0.270, 1.290, -0.20, 0.72, 0.66, 0.95, 0.00, 0.30, 0.8, -0.5, -0.6], [-0.260, 0.300, 1.240, 0.10, 0.80, 0.55, -0.90, 0.15, 0.30, -0.8, -0.4, -0.7]],
        hold: [[0.330, -0.130, 1.600, -0.15, -0.20, 0.97, 0.55, -0.82, -0.10, 0.7, -0.3, -0.9], [-0.100, 0.600, 1.480, 0.10, 0.97, 0.12, -0.35, -0.10, 0.93, -0.5, 0, -1]],
        low: [[0.330, -0.200, 1.010, 0.05, 0.10, -0.99, 0.60, -0.80, -0.05, 0.6, -0.8, 0.2], [-0.100, 0.590, 1.430, 0.10, 0.97, 0.08, -0.35, -0.10, 0.93, -0.5, 0, -1]],
        over: [[0, 0.330, -0.130, 1.600, -0.15, -0.20, 0.97, 0.55, -0.82, -0.10], [0.45, 0.270, 0.120, 1.800, -0.12, 0.45, 0.88, 0.60, -0.60, 0.40], [1, 0.120, 0.500, 1.560, -0.18, 0.95, -0.15, 0.65, 0.15, 0.72], [2.2, -0.040, 0.360, 1.120, -0.45, 0.60, -0.66, 0.75, 0.55, 0.20]],
        under: [[0, 0.330, -0.200, 1.010, 0.05, 0.10, -0.99, 0.60, -0.80, -0.05], [0.5, 0.300, 0.140, 0.900, 0.00, 0.70, -0.70, 0.75, -0.45, -0.45], [1, 0.220, 0.440, 1.160, -0.05, 0.90, 0.42, 0.75, 0.25, -0.60], [2.2, 0.160, 0.380, 1.360, -0.10, 0.60, 0.78, 0.80, 0.10, 0.0]]
    };
    function rsToss(q, D) {
        const T = q.toss, N = RS_TOSS, w = 1 - 0.75 * D.run; D.on = [0, 0]; D.nade = !(T && T.k === 'next'); const set = (r, l, c) => { D.a = [r, l]; D.c = D.c.map((v, i) => v + c[i]); D.b = D.b.map((v, i) => v + 0.5 * c[i]); };
        if (!T) { set(N.rest[0], N.rest[1], [0, 0, 0]); if (D.run > 0) { const s = 0.10 * D.swing * D.run; D.a = D.a.map((a, i) => a.map((v, j) => v + (j === 1 ? (i ? -s : s) : 0))); } return; }
        const u = T.T ? rsClamp(T.t / T.T, 0, 1) : rsClamp(T.t / 0.2, 0, 1), at = T.low ? N.low : N.hold, twist = T.low ? [0.05, 0.08, 0.45] : [-0.14, -0.04, 0.62], thrown = T.low ? [0.16, 0, -0.20] : [0.22, 0.05, -0.42], mid = (a, b, k) => rsMix(a, b, k), turn = (a, b, k) => mid(a, b, k).map(v => v * w);
        if (T.k === 'pull') set(u < 0.5 ? mid(N.rest[0], N.off[0], rsRamp(u, 0.2, 0.5)) : mid(N.off[0], at[0], rsRamp(u, 0.55, 1)), u < 0.5 ? mid(N.rest[1], N.off[1], rsRamp(u, 0.3, 0.5)) : mid(N.off[1], at[1], rsRamp(u, 0.5, 1)), turn([0, 0, 0], twist, rsRamp(u, 0.45, 1)));
        else if (T.k === 'hold') set(at[0], at[1], turn(twist, twist, 0));
        else if (T.k === 'safe') set(mid(at[0], N.rest[0], rsRamp(u, 0, 0.7)), mid(at[1], N.rest[1], rsRamp(u, 0, 0.7)), turn(twist, [0, 0, 0], rsRamp(u, 0, 0.7)));
        else { const k = T.k === 'throw' ? u : 1 + 1.2 * u, p = rsWay(T.low ? N.under : N.over, k).concat(0.8, -0.3, -0.6), back = T.k === 'next' ? rsRamp(u, 0.55, 1) : 0; set(mid(p, RS_EASY[0], back), mid(at[1], [-0.24, 0.16, 1.12, 0.35, 0.85, 0.40, -0.85, 0.15, 0.35, -0.8, -0.5, -0.5], rsRamp(k, 0, 0.8)), turn(twist, thrown, rsRamp(k, 0, 0.9)).map(v => v * (1 - back))); }
    }
    // A slash with the knife: the left hand lets go of the gun, up on his left, across, and takes the gun again.
    const RS_CUT = [[0, -0.16, 0.34, 1.34, 0.30, 0.90, 0.10, -0.90, 0.25, 0.20], [0.09, -0.33, 0.20, 1.56, 0.10, 0.70, 0.70, -0.95, 0.10, 0.05], [0.17, -0.02, 0.52, 1.44, 0.50, 0.85, 0.05, -0.80, 0.50, 0.10], [0.25, 0.24, 0.42, 1.20, 0.85, 0.45, -0.25, -0.45, 0.85, 0.15], [0.40, 0.12, 0.30, 1.08, 0.75, 0.60, -0.20, -0.55, 0.75, 0.10], [0.60, -0.12, 0.30, 1.14, 0.45, 0.80, 0.20, -0.80, 0.40, -0.20]];
    function rsCut(q, D) {
        const t = q.act.t, on = 1 - rsPeak(t, 0, 0.07, 0.50, 0.68), k = rsPeak(t, 0.02, 0.10, 0.14, 0.24), l = rsPeak(t, 0.13, 0.22, 0.34, 0.60); D.on[1] = on; D.a = [RS_EASY[0], rsWay(RS_CUT, t).concat(-0.8, -0.3, -0.5)]; D.knife = t > 0.04 && t < 0.52;
        D.aside = Math.max(k, l, 1 - on); D.c = D.c.map((v, i) => v + [0.02, 0, -0.34][i] * k + [0.14, 0.05, 0.42][i] * l); D.b = D.b.map((v, i) => v + [0.01, 0, -0.17][i] * k + [0.07, 0.02, 0.21][i] * l);
    }
    // A new magazine: the left hand goes to the old one, down to his belt, back with the next, home; the handle. Or shell after shell, q.reload being how far this one is. In the gun's own space, but for the belt.
    function rsLoad(q, D, M) {
        const shell = D.arm === 'shotgun', u = q.reload >= 0 ? q.reload : 1, arm = D.arm, H = RG_GRASP[arm + '+'], h = rsHands(arm).l, way = p => [...p, ...H.y, ...H.z], belt = [-0.215, 0.195, 1.175, 0.88, 0.16, -0.36, -0.10, 0.94, 0.26], hold = [...h.w, ...h.y, ...h.z]; if (!H) return;
        const pose = shell ? pcEase(M.load) : rsPeak(u, 0.02, 0.14, 0.82, 0.97), G = RG_HIPS.includes(D.arm) ? [-0.18, 0.18, -0.25] : arm === 'shotgun' ? [-0.12, 0.34, -0.85] : [-0.18, 0.26, -0.62]; D.tilt = G.map(v => v * pose); D.n = D.n.map((v, i) => v + [0.34, 0.03, -0.12][i] * pose); D.lift = 0.6 * pose;
        const g = p => ({ gun: p }), b = { at: belt }, w = H.w, far = [w[0] - 0.02, w[1] - 0.01, w[2] - 0.10], mix = (p, r, t) => ({ from: p, to: r, k: t });
        if (shell) { const push = rsPeak(u, 0.50, 0.76, 0.80, 0.92); D.left = mix(g(hold), mix(b, g(way([w[0], w[1] + 0.045 * push, w[2] + 0.010 * push])), rsPeak(u, 0.02, 0.44, 0.80, 1)), pose); return; }
        const seq = [[0, g(hold)], [0.10, g(way(w))], [0.16, g(way(w))], [0.30, b], [0.36, b], [0.47, g(way(far))], [0.55, g(way(w))], [0.63, g(way(w))]].concat(RG_HIPS.includes(arm) ? [[0.88, g(hold)]] : [[0.73, g([-0.045, w[1] + 0.02, 0.035, ...H.y, ...H.z])], [0.80, g([-0.045, w[1] - 0.05, 0.035, ...H.y, ...H.z])], [0.94, g(hold)]]);
        let i = 1; while (i < seq.length - 1 && u > seq[i][0]) i++; D.left = mix(seq[i - 1][1], seq[i][1], rsRamp(u, seq[i - 1][0], seq[i][0])); D.empty = u > 0.17 && u < 0.545; D.mag = u > 0.31 && u < 0.545;
    }
    const RS_ROUND = [[0, 0], [0.10, 0.03], [0.20, 0.06], [0.28, 0.11], [0.35, 0.05], [0.44, -0.08], [0.55, -0.11], [0.66, -0.05], [0.75, -0.12], [0.85, -0.03], [1, 0]];
    // Over the ground, head over heels, the way he goes: small, then round, then up again. Over something low: a hand on it, both legs swung past to his right.
    function rsRoll(q, D, M) {
        const A = q.act, u = rsClamp(A.t / A.T, 0, 1), w = rsPeak(u, 0, 0.17, 0.76, 1), way = A.way ? rsWrap(Math.atan2(A.way[0], A.way[1]) - q.yaw) : 0; if (M.did !== 'roll') M.behind = Math.abs(way) > 2.2; const back = M.behind; D.turn = (back ? rsWrap(way + Math.PI) : way) * rsPeak(u, 0, 0.14, 0.72, 0.98); D.flip = (back ? -1 : 1) * 6.2832 * (0.12 * u + 0.88 * rsRamp(u, 0.02, 0.92)); D.hub = [0, 0.04, 0.40];
        // Round he is not: what of him is lowest just then lies on the ground.
        D.rise = rbCurve(RS_ROUND, back ? 1 - u : u);
        const E = { r: [0, -0.16, 0.36], h: [0.55, 0, 0], b: [1.25, 0, 0], c: [1.95, 0, 0], n: [2.75, 0, 0] }; Object.keys(E).forEach(k => { D[k] = rsMix(D[k], E[k], w); }); D.f = D.f.map((f, i) => rsMix(f, [i ? -0.12 : 0.12, 0.10 - 0.05 * i, 0.12, 0.5, i ? -0.1 : 0.1, i ? -0.25 : 0.25, 1, 0.4], w)); D.tuck = w;
        if (D.a) D.a = rsMix(D.a, [[0.13, 0.20, 0.38, -0.55, 0.75, 0.30, 0.80, 0.50, 0.20, 0.8, -0.4, 0.2], [-0.13, 0.20, 0.36, 0.55, 0.75, 0.30, -0.80, 0.50, 0.20, -0.8, -0.4, 0.2]], w);
    }
    function rsVault(q, D, M) {
        const A = q.act, u = rsClamp(A.t / A.T, 0, 1), w = rsPeak(u, 0, 0.22, 0.72, 1), k = rsPeak(u, 0.02, 0.20, 0.55, 0.78), top = Math.max(0.55, 1.02 - (q.z || 0)), L = rsPeak(u, 0.05, 0.36, 0.55, 0.95);
        D.on[1] = 1 - k; D.a = [RS_EASY[0], [-0.33, 0.50 - 0.85 * u, top, 0.15, 0.94, -0.10, -0.15, 0.10, 0.98, -0.75, -0.5, 0.35]]; D.aside = k; D.r = D.r.map((v, i) => v + [-0.02, 0.02, -0.05][i] * w); D.h = rsMix(D.h, [0.34, -0.42, 0.20], w); D.b = rsMix(D.b, [0.42, -0.30, 0.10], w); D.c = rsMix(D.c, [0.46, -0.16, 0], w);
        D.f = [[0.34, 0.20 - 0.40 * u, 0.66, 0.5, 0.5, 0.6, 1, 0.3], [0.20, 0.42 - 0.50 * u, 0.58, 0.4, 0.4, 0.3, 1, 0.3]].map((f, i) => rsMix([(i ? -0.10 : 0.11), i ? 0.16 : -0.10, 0.16, 0.45, 0, i ? -0.1 : 0.1, 1, 0], f, L)).map((f, i) => rsMix(D.f[i], f, rsPeak(u, 0, 0.12, 0.86, 1)));
    }
    // Up onto something: both hands to its edge, pulled up with one knee after the other, the gun on his back.
    function rsClimb(q, D) {
        const A = q.act, u = rsClamp(A.t / A.T, 0, 1), k = rsPeak(u, 0, 0.12, 0.80, 1), top = rsClamp((A.z1 || 0) - (q.z || 0), 0.25, 2.05), w = rsPeak(u, 0.05, 0.3, 0.8, 1), step = Math.sin(u * 9.4), hand = s => [0.24 * s, 0.40, top + 0.03, -0.10 * s, 0.96, -0.10, 0.10 * s, 0.10, 0.98, 0.75 * s, -0.45, top > 1.3 ? -0.6 : 0.35];
        D.on = [1 - k, 1 - k]; D.a = [hand(1), hand(-1)]; if (k > 0.35) D.slung = true; D.h = rsMix(D.h, [0.22, 0, 0], w); D.b = rsMix(D.b, [0.26, 0, 0], w); D.c = rsMix(D.c, [0.30, 0, 0], w); D.n = rsMix(D.n, [-0.35, 0, 0], w * (1 - u));
        D.f = [1, -1].map((s, i) => rsMix(D.f[i], [0.12 * s, 0.20 + 0.10 * s * step, 0.20 + 0.20 * Math.max(0, s * step), 0.55, 0.12 * s, 0.3 * s, 1, 0.25], rsPeak(u, 0.05, 0.25, 0.52, 0.8)));
    }
    // Down: on his back, propped on one hand, the other pressed to his side, looking about. Dead: flat. Over a comrade: on one knee, both hands on him.
    function rsDown(q, S, M, D) {
        const t = q.t + S.ph * 3, a = pcEase(M.down), f = pcEase(M.dead), e = pcEase(M.help), pain = Math.sin(t * 2.3) * 0.5 + Math.sin(t * 5.1) * 0.2, look = rsClamp(M.look + 0.26 * Math.sin(t * 0.8) + 0.12 * Math.sin(t * 1.9), -1.2, 1.2), to = (k, E, w) => { D[k] = rsMix(D[k], E, w); };
        if (a > 0) {
            to('r', [0.01, -0.06, 0.135], a); to('h', [-1.12, 0.02, 0.10], a); to('b', [-0.96 + 0.02 * pain, 0.02, 0.06], a); to('c', [-0.76 + 0.03 * pain, 0.03, 0.02], a); to('n', [0.05 + 0.06 * pain - 0.5 * rsClamp(q.pitch || 0, -0.5, 0.7), 0.05, look], a);
            to('f', [[0.16, 0.80, 0.080, -0.55, 0.45, 0.35, 0.4, 1], [-0.15, 0.40 + 0.015 * pain, 0.085, 0, -0.12, -0.18, 0.7, 1]], a); D.a = [[0.40, -0.50, 0.070, 0.62, -0.72, -0.10, 0.10, -0.15, 0.98, 0.55, -0.9, 0.3], [-0.055, 0.02, 0.335 + 0.006 * pain, 0.86, 0.30, -0.30, 0.18, 0.55, 0.80, -0.9, -0.2, 0.35]]; const g = rsPeak(a, 0.15, 0.6, 2, 3); D.on = D.on.map(v => v * (1 - g)); if (a > 0.22) D.lie = [0.62, 0.10, 0.022, 0.35];
        }
        if (f > 0) { to('r', [0.01, -0.10, 0.122], f); to('h', [-1.42, 0, 0.05], f); to('b', [-1.18, 0, 0.04], f); to('c', [-1.50, 0, 0.02], f); to('n', [-1.62, 0.08, 0.60], f); to('f', [[0.19, 0.74, 0.080, -0.62, 0.65, 0.5, 0.2, 1], [-0.17, 0.72, 0.080, -0.60, -0.70, -0.5, 0.2, 1]], f); const flat = [[0.56, -0.34, 0.060, 0.80, 0.55, -0.05, -0.2, 0.1, -0.97, 0.3, -1, 0.1], [-0.42, -0.10, 0.060, -0.30, 0.94, -0.05, -0.1, 0.05, 0.99, -1, 0, 0.1]]; D.a = D.a ? rsMix(D.a, flat, f) : flat; D.on = D.on.map(v => v * (1 - f)); if (f > 0.45) D.lie = [0.62, 0.10, 0.022, 0.35]; }
        if (e > 0) {
            const press = 0.5 + 0.5 * Math.sin(t * 5), z = 0.30 - 0.035 * press; to('r', [0.02, -0.12, 0.535], e); to('h', [0.40, 0, 0.18], e); to('b', [0.66 + 0.02 * press, 0, 0.10], e); to('c', [0.86 + 0.03 * press, 0, 0.02], e); to('n', [0.95 + 0.10 * Math.sin(t * 0.9), 0.04, 0.10 * Math.sin(t * 1.3)], e);
            to('f', [[0.13, -0.52, 0.170, 1.20, 0.10, 0.10, 1, -0.3], [-0.17, 0.26, 0.085, 0, -0.20, -0.30, 1, 0.3]], e); D.a = [[0.075, 0.500, z, -0.55, 0.74, -0.38, 0.30, 0.55, 0.78, 0.9, -0.2, 0.3], [-0.065, 0.500, z + 0.012, 0.60, 0.72, -0.35, -0.25, 0.52, 0.82, -0.9, -0.2, 0.3]]; D.on = D.on.map(v => v * (1 - rsRamp(e, 0.1, 0.6))); if (e > 0.14) D.slung = true;
        }
    }

    // ── His bones ─────────────────────────────────────────────────────
    const rsTurn = (lean, tip, yaw) => rbMul(rbTurn(lean, tip, 0), rbTurn(0, 0, yaw)), rsLevel = (yaw, up, over) => rbMul(rbTurn(-up, 0, yaw), rbTurn(0, over, 0));
    // Writes them to o from place at, 12 numbers each, as rbPose does. q: { x, y, z: over the ground; yaw, pitch: where he aims; vx, vy; duck 0–1; act: null or { k: 'roll' | 'vault' | 'blow', t, T, way };
    // arm: what he holds; ads 0–1; reload: -1 or 0–1; toss: as r.toss; kick 0–1: just fired; down, help, dead 0–1; t: seconds; S: his own, rsStyle(seat), made here if it is not there }. Leaves in q.held the things
    // in his hands, as rsThings gives them on, and in q.top where his name goes.
    function rsPose(o, at, q) {
        const S = q.S || (q.S = rsStyle(q.mate || 0)), M = rsFollow(q, S), D = rsStand(q, S, M), J = RB_BONES, size = S.size, act = q.act && !q.down && !q.dead && q.act.k, jt = b => J[b].slice(1), nade = D.arm === 'nade', long = !D.pistol, R = [], T = [], add = (a, m, v) => { const u = rbVec(m, v); return [a[0] + u[0], a[1] + u[1], a[2] + u[2]]; };
        if (nade) rsToss(q, D); else if (!act && !M.down && !M.help && rgSawLoad(q, D, M)); else if ((q.reload >= 0 || M.load > 0 && D.arm === 'shotgun') && !act && !M.down && !M.help) rsLoad(q, D, M); if (M.down || M.help || M.dead) rsDown(q, S, M, D); if (act === 'blow') rsCut(q, D); else if (act === 'roll') rsRoll(q, D, M); else if (act === 'vault') rsVault(q, D, M); else if (act === 'climb') rsClimb(q, D);
        // Whatever is cut short, or begins in the middle, he goes on from where he was.
        const did = act && act !== 'blow' ? act : '', part = did ? q.act.t / q.act.T : 1; if ((M.did || '') !== did && (M.did && M.part < 0.97 || did && part > 0.1)) { M.from = M.was; M.fade = 1; } M.did = did; M.part = part;
        if (M.fade > 0 && M.from) { ['r', 'h', 'b', 'c', 'n', 'f'].forEach(k => { D[k] = rsMix(D[k], M.from[k], pcEase(M.fade)); }); M.fade = Math.max(0, M.fade - M.dt / 0.2); } M.was = { r: D.r, h: D.h, b: D.b, c: D.c, n: D.n, f: D.f };
        const soft = (k, v, most) => (M.soft[k] = M.soft[k] === undefined ? v : M.soft[k] + rsClamp(v - M.soft[k], -most * M.dt, most * M.dt)); D.tuck = soft('tuck', D.tuck || 0, 14); D.aside = soft('aside', D.aside || 0, 14); D.lift = soft('lift', D.lift || 0, 9); D.tilt = (D.tilt || [0, 0, 0]).map((v, i) => soft(i, v, 9));
        const put = (b, m) => { const p = J[b][0]; R[b] = m; T[b] = p < 0 ? D.r : add(T[p], R[p], pcSub(jt(b), jt(p))); }; put(RB.hips, rsTurn(...D.h)); put(RB.belly, rsTurn(...D.b)); put(RB.chest, rsTurn(...D.c)); const C = R[RB.chest], cT = T[RB.chest], on = p => add(cT, C, pcSub(p, jt(RB.chest)));
        // The gun: at his shoulder along his aim, or low, or before him as he runs; what he does with it moves it from there.
        const U = RS_GUN[D.arm] || RS_GUN.smg, up = Math.max(D.up, D.lift) * (1 - D.run), low = rsPeak(M.swap, 0, 0.42, 0.48, 1), kick = D.kick, n0 = T[RB.neck] = on(jt(RB.neck)), head = rsTurn(...D.n), eye0 = [0.0312, 0.082, 1.663], H0 = jt(RB.head), up3 = pcSub(H0, jt(RB.neck)), nod = rsTurn(0.5 * (D.c[0] + D.n[0]) + 0.05, 0.5 * (D.c[1] + D.n[1]), 0.5 * (D.c[2] + D.n[2])); let neck = pcNorm(rbVec(nod, up3)), gun = null;
        if (!nade) {
            const { aside, tilt } = D, ang = rsMix(rsMix(long ? [-0.24, 0.55 * D.pitch - 0.62, 0.06] : [-0.06, 0.5 * D.pitch - 0.72, 0], [0, D.pitch + 0.05 * kick, 0], up), long ? [-1.02, -0.46, 0.40] : [-0.50, -0.75, 0.20], D.run).map((v, i) => v + tilt[i] + [-0.42, -0.10, 0.35][i] * aside + [-0.3, -0.75, 0.1][i] * low).map((v, i) => v + ([-1.25, 0.10, 0.10][i] - v) * D.tuck), G = rsLevel(...ang);
            let p; if (long) { const seat = on(rsMix([0.110, 0.150, 1.385], [U.seat, 0.122, 1.482], up)), butt = rbVec(G, U.butt).map(v => v / size); p = pcSub(seat, butt); } else { const e = add(add(n0, nod, up3), head, pcSub(eye0, H0)), a = rgDir(0, D.pitch); p = rsMix(on([0.015, 0.370, 1.160]), e.map((v, i) => v + a[i] * 0.485 - rbVec(G, [0, 0, U.eye[1]])[i] / size), up); }
            const sway = [0.018 * D.sway * M.go, 0, 0.012 * D.beat * M.go], run = on(long ? [0.085 + 0.02 * D.swing, 0.285, 1.225] : [0.150, 0.290, 1.200]); p = rsMix(p, run, D.run).map((v, i) => v + sway[i] * (1 - 0.7 * up) - rbVec(G, [0, 0.022 * kick, 0])[i] + [0.05, -0.02, -0.03][i] * aside + [0.02, -0.06, -0.26][i] * low); if (D.tuck) p = rsMix(p, on([0.12, 0.200, 1.210]), D.tuck); gun = { o: p, m: G };
            if (D.lie) gun = { o: D.lie.slice(0, 3), m: rsLevel(D.lie[3], 0, 1.5708) }; else if (D.slung) { const y = [-0.50, 0, -0.866], z = [0.866, 0, -0.50], x = pcCross(y, z), m = [0, 1, 2].flatMap(i => [x[i], y[i], z[i]]); gun = { o: on([0.045, -0.228, 1.310]), m: rbMul(C, m) }; }
            // Laid down, slung or taken up again it is on its way for a moment.
            const place = D.lie ? 1 : D.slung ? 2 : 0; if (M.gun && place !== M.place) { M.old = M.gun; M.move = 1; } M.place = place;
            if (M.move > 0) { const k = pcEase(M.move), col = i => pcNorm([0, 3, 6].map(j => gun.m[j + i] + (M.old.m[j + i] - gun.m[j + i]) * k)), y = col(1), z = pcNorm(pcSub(col(2), y.map(v => v * pcDot(col(2), y)))), x = pcCross(y, z); gun = { o: rsMix(gun.o, M.old.o, k), m: [0, 1, 2].flatMap(i => [x[i], y[i], z[i]]) }; M.move = Math.max(0, M.move - M.dt / 0.26); } M.gun = gun;
            // His eye to the sights: as far back along them as his neck lets him, which is where the head then is.
            if (long && up > 0.01 && !D.lie && !D.slung) { const a = [gun.m[1], gun.m[4], gun.m[7]], s = add(gun.o, gun.m, [0, U.eye[0] / size, U.eye[1] / size]), q0 = pcSub(pcSub(s, rbVec(head, pcSub(eye0, H0))), n0), b = pcDot(q0, a), l = Math.hypot(...up3), d = b * b - pcDot(q0, q0) + l * l, k = b - Math.sqrt(Math.max(0, d)); neck = pcNorm(rsMix(neck, pcNorm(q0.map((v, i) => v - a[i] * k)), up * (1 - low) * (1 - Math.min(1, Math.abs(tilt[1]) * 4)))); }
        }
        R[RB.neck] = rbAim(up3, [1, 0, 0], neck, rbVec(nod, [1, 0, 0])); T[RB.head] = add(n0, R[RB.neck], up3); R[RB.head] = head; put(RB.jaw, head);
        // Hands on the gun, or where they are told; elbows and wrists follow from there.
        const H = nade ? null : rsHands(D.arm), grip = h => ({ w: add(gun.o, gun.m, h.w.map(v => v / size)), y: rbVec(gun.m, h.y), z: rbVec(gun.m, h.z) }), free = a => ({ w: a.slice(0, 3), y: a.slice(3, 6), z: a.slice(6, 9), e: a.slice(9) }), blend = (a, b, k) => ({ w: rsMix(a.w, b.w, k), y: rsMix(pcNorm(a.y), pcNorm(b.y), k), z: rsMix(pcNorm(a.z), pcNorm(b.z), k) });
        const spot = l => (l.from ? blend(spot(l.from), spot(l.to), l.k) : l.gun ? grip({ w: l.gun.slice(0, 3), y: l.gun.slice(3, 6), z: l.gun.slice(6, 9) }) : (h => ({ w: on(h.w), y: rbVec(C, h.y), z: rbVec(C, h.z) }))(free(l.at)));
        const hands = [0, 1].map(i => { const s = i ? -1 : 1, k = D.on[i], f = D.a && free(D.a[i]); let h = gun && k > 0 ? ((i ? D.left : D.right) ? spot(i ? D.left : D.right) : grip(i ? H.l : H.r)) : f; if (f && k > 0 && k < 1) h = blend(f, h, k); const y = pcNorm(h.y); return { w: h.w, y, z: h.z, e: rsMix(f && f.e ? pcNorm(f.e) : [0, 0, 0], pcNorm([s * (i ? 0.35 : 0.62), -0.15, -0.75]).map((v, j) => v - 0.75 * y[j]), k) }; });
        hands.forEach((h, i) => {
            const s = i ? -1 : 1, b = RB.arm + 3 * i, p0 = jt(b), e0 = jt(b + 1), w0 = jt(b + 2), r1 = pcSub(e0, p0), r2 = pcSub(w0, e0), l1 = Math.hypot(...r1), l2 = Math.hypot(...r2), side = v => [v[0] * s, v[1], v[2]], tip = side([0.55, -0.62, 0.55]);
            // However suddenly he is told something else, a hand takes its time.
            const was = M.hands && M.hands[i]; if (was && M.dt > 0) { const v = pcSub(h.w, was), l = Math.hypot(...v), most = 11 * M.dt; if (l > most) h.w = was.map((x, j) => x + v[j] / l * most); } (M.hands = M.hands || [])[i] = h.w;
            // Far off, the shoulder comes along.
            let top = on(p0), d = pcSub(h.w, top), l = Math.hypot(...d); const more = rsClamp(l - 0.90 * (l1 + l2), 0, 0.085); top = top.map((v, j) => v + d[j] / l * more);
            // Still too far: that hand comes back along the gun.
            if (i && gun && !D.left && D.on[1] > 0.5 && U.slide) { const a = [gun.m[1], gun.m[4], gun.m[7]], most = 0.965 * (l1 + l2), v = pcSub(h.w, top), b = pcDot(v, a), c = b * b - pcDot(v, v) + most * most; if (pcDot(v, v) > most * most) { const k = rsClamp(b - Math.sqrt(Math.max(0, c)), 0, U.slide); h.w = h.w.map((x, j) => x - a[j] * k); } }
            const [elbow, wrist] = rbBend(top, h.w, l1, l2, h.e), m3 = rbAim(side(RS_PALM[1]), side(RS_PALM[2]), h.y, h.z), u = pcNorm(pcSub(wrist, top)), n = pcNorm(pcSub(h.e, u.map(v => v * pcDot(h.e, u))));
            R[b] = rbAim(r1, tip, pcSub(elbow, top), n); T[b] = top; R[b + 1] = rbAim(r2, tip, pcSub(wrist, elbow), rsMix(n, pcNorm(rbVec(m3, tip)), 0.5)); T[b + 1] = elbow; R[b + 2] = m3; T[b + 2] = wrist; h.at = wrist; h.m = m3;
        });
        D.f.forEach((f, i) => { const b = RB.leg + 3 * i, hip = add(T[0], R[0], pcSub(jt(b), jt(0))), k = f.slice(5), l1 = pcSub(jt(b + 1), jt(b)), l2 = pcSub(jt(b + 2), jt(b + 1)), [knee, ankle] = rbBend(hip, f.slice(0, 3), Math.hypot(...l1), Math.hypot(...l2), k), fwd = [0, 1, 0]; R[b] = rbAim(l1, fwd, pcSub(knee, hip), k); T[b] = hip; R[b + 1] = rbAim(l2, fwd, pcSub(ankle, knee), k); T[b + 1] = knee; R[b + 2] = rbTurn(f[3], 0, f[4]); T[b + 2] = ankle; });
        // Out into the street, rolled over if he rolls; stopped in the middle of it, he comes round the shorter way.
        if (D.flip) M.over = [rsWrap(D.flip), D.hub, D.rise, D.turn]; else if (M.over) { const k = Math.exp(-13 * M.dt); M.over[0] *= k; M.over[2] *= k; M.over[3] *= k; [D.flip, D.hub, D.rise, D.turn] = M.over; if (Math.abs(M.over[0]) < 0.01) M.over = null; }
        const flip = D.flip ? rbTurn(D.flip, 0, 0) : null, Y = rbTurn(0, 0, M.yaw + (D.turn || 0)), W = Y.map(v => v * size), out = p => { if (flip) p = add(D.hub, flip, pcSub(p, D.hub)); return add([q.x, q.y, (q.z || 0) + (D.rise || 0)], W, p); }, turned = m => rbMul(Y, flip ? rbMul(flip, m) : m);
        for (let b = 0; b < J.length; b++) { const m = turned(R[b]).map(v => v * size), t = out(T[b]), f = rbVec(m, jt(b)); for (let i = 0; i < 3; i++) { const k = at + b * 12 + i * 4; o[k] = m[i * 3]; o[k + 1] = m[i * 3 + 1]; o[k + 2] = m[i * 3 + 2]; o[k + 3] = t[i] - f[i]; } }
        // What is in his hands.
        const L = q.held = [], thing = (mesh, h, i) => { const G = RS_HAND[mesh === 'nade' ? 'nade' : 'knife'], y = pcNorm(G.y), z = pcNorm(pcSub(G.z, y.map(v => v * pcDot(G.z, y)))), a = [pcCross(y, z), y, z], Y1 = h.y, Z1 = pcNorm(pcSub(h.z, Y1.map(v => v * pcDot(h.z, Y1)))), b = [pcCross(Y1, Z1), Y1, Z1], m = [0, 1, 2].flatMap(r => [0, 1, 2].map(c => b[0][r] * a[0][c] + b[1][r] * a[1][c] + b[2][r] * a[2][c])); L.push({ mesh, p: out(h.at.map((v, k) => v - rbVec(m, G.w)[k] / size)), m: turned(m), s: 1 }); };
        if (gun) { const name = 'mate-' + D.arm; L.push({ mesh: name + (D.empty ? '-open' : ''), p: out(gun.o), m: turned(gun.m), s: 1, gun: true }); (D.more || []).forEach(([n, r, v]) => L.push({ mesh: name + n, p: out(add(gun.o, gun.m, v.map(x => x / size))), m: turned(rbMul(gun.m, r)), s: 1, gun: true })); if (D.mag) { const g = RG_GRASP[D.arm + '+'], h = hands[1], y = pcNorm(g.y), z = pcNorm(pcSub(g.z, y.map(v => v * pcDot(g.z, y)))), a = [pcCross(y, z), y, z], Z1 = pcNorm(pcSub(h.z, h.y.map(v => v * pcDot(h.z, h.y)))), b = [pcCross(h.y, Z1), h.y, Z1], m = [0, 1, 2].flatMap(r => [0, 1, 2].map(c => b[0][r] * a[0][c] + b[1][r] * a[1][c] + b[2][r] * a[2][c])); L.push({ mesh: name + '-mag', p: out(h.at.map((v, k) => v - rbVec(m, g.w)[k] / size)), m: turned(m), s: 1 }); } }
        if (nade && D.nade) thing('nade', hands[0]); if (D.knife) thing('mate-knife', hands[1]); q.top = out(add(T[RB.head], R[RB.head], [0, 0, 0.24])); q.legs = RS_LOOK[q.mate || 0].cloth || 0;
    }

    // ── What he holds ─────────────────────────────────────────────────
    // A gun as the player's builder makes it, without the arms, for a place out in the world: corners nearer to each other than cell that look the same way and are of the same stuff become one. Answers
    // { all, at }: corners of 14 numbers and the triangles, those keep(part) says.
    function rsThin(m, cell, keep) {
        const w = m.wide, A = m.all, id = new Map(), sum = [], own = new Int32Array(A.length / w).fill(-1), at = [];
        const of = i => {
            if (own[i] >= 0) return own[i]; const j = i * w, n = [A[j + 3], A[j + 4], A[j + 5]], a = n.map(Math.abs), k = a[0] > a[1] && a[0] > a[2] ? 0 : a[1] > a[2] ? 1 : 2, q = [0, 1, 2].map(c => Math.round(A[j + c] / cell) + 512), key = q[0] + 1024 * (q[1] + 1024 * q[2]) + 1073741824 * (k * 2 + (n[k] < 0 ? 1 : 0) + 6 * (A[j + 9] % 32));
            let c = id.get(key); if (c === undefined) { id.set(key, c = sum.length); sum.push({ n: 0, v: new Float64Array(14), spot: q.join() }); } const s = sum[c]; for (let x = 0; x < 14; x++) if (x < 6 || x > 9) s.v[x] += A[j + x]; else if (!s.n) s.v[x] = A[j + x]; s.n++; return (own[i] = c);
        };
        for (let t = 0; t < m.at.length; t += 3) { if (!keep(Math.floor(A[m.at[t] * w + 9] % 256 / 32))) continue; const q = [0, 1, 2].map(k => of(m.at[t + k])), [a, b, c] = q.map(k => sum[k].spot); if (a !== b && b !== c && a !== c) at.push(...q); }
        const all = new Float32Array(sum.length * 14); sum.forEach((s, i) => { for (let x = 0; x < 14; x++) all[i * 14 + x] = x < 6 || x > 9 ? s.v[x] / s.n : s.v[x]; }); return { all, at: new Uint32Array(at) };
    }
    // Where the muzzle of the gun in his hands is just now and which way it points, for flash and tracer; null when he holds none. After rblCrowd has posed him.
    function rsMuzzle(q) {
        const h = (q.held || []).find(h => h.gun), tip = h && (RG_HOLD[h.mesh.slice(5).replace('-open', '')] || {}).tip; if (!tip) return null; const at = v => [0, 1, 2].map(i => h.m[i * 3] * v[0] + h.m[i * 3 + 1] * v[1] + h.m[i * 3 + 2] * v[2]), p = at([0, tip[0] + 0.02, tip[1]]); return { p: h.p.map((v, i) => v + p[i]), d: at([0, 1, 0]) };
    }
    // The meshes, a gun a step: mate-smg, the same without its magazine (-open), that alone (-mag), and one for far off (-far); mate-knife.
    const RS_ARMS = ['smg', 'pistol', 'eagle', 'shotgun', 'rifle'], RS_FAR = 8;
    function rsArm(G, kind) {
        const gl = G.gl, up = (name, m) => { rglMesh(G, name, m.all, [[0, 3], [1, 3], [2, 1], [3, 4], [4, 3]]); const M = G.mesh[name]; gl.bindVertexArray(M.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.at, gl.STATIC_DRAW); gl.bindVertexArray(null); M.body = m.at.length; G.arms[name] = 'made'; }, name = 'mate-' + kind;
        if (kind === 'knife') { up(name, rsThin(rgGunBody('knife'), 0.0015, p => p === 0)); return; } if (rgSawMate(kind, up)) return;
        // Without the marks of worn edges: thinned, they would make it silver all over.
        const C = rgGunBody(kind).C; C.shade(0, [0, 1, 2, 6]); const m = C.done(); for (let j = 10; j < m.all.length; j += m.wide) m.all[j] %= 2; up(name, rsThin(m, 0.0032, p => p !== 7)); up(name + '-open', rsThin(m, 0.0032, p => p !== 7 && p !== 2)); up(name + '-mag', rsThin(m, 0.0032, p => p === 2)); up(name + '-far', rsThin(m, 0.0110, p => p !== 7));
    }
    // What the teammates in list hold, for cam.things, after rblCrowd has posed them, the nearest first. eye: where from; ease: how much detail the bodies get (G.body.ease).
    function rsThings(list, eye, ease = 0) {
        const far = q => Math.hypot(q.x - eye[0], q.y - eye[1]); return list.filter(q => q.mate !== undefined && q.held && q.in !== false).sort((a, b) => far(a) - far(b)).flatMap(q => q.held.map(h => (h.gun && far(q) > RS_FAR / (ease ? 2 : 1) ? Object.assign({}, h, { mesh: h.mesh.replace('-open', '') + '-far' }) : h)));
    }

    // ── The sign over him ─────────────────────────────────────────────
    // Where the picture shows a point of the world: [x, y in px, how far ahead, how far to the right]. cam, W, H as the picture was drawn with them; made once a picture, for rsSigns.
    function rsView(cam, W, H) {
        const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), p = Math.cos(cam.pitch), q = Math.sin(cam.pitch), k = Math.cos(cam.roll || 0), l = Math.sin(cam.roll || 0), S = cam.spin, over = v => (S ? rglMul(rglAxis([S[0], S[1], 0], S[2]), v) : v), r0 = [c, -s, 0], u0 = [-s * q, -c * q, p], f = over([s * p, c * p, q]), r = over(r0.map((v, i) => v * k + u0[i] * l)), u = over(u0.map((v, i) => v * k - r0[i] * l));
        return Object.assign(P => { const d = pcSub(P, cam.eye), z = pcDot(d, f), x = pcDot(d, r); return [W / 2 + x * cam.focal / z, H / 2 - pcDot(d, u) * cam.focal / z, z, x]; }, { W, H, u: Math.max(0.76, Math.min(1.35, Math.sqrt(W * H) / 900)), eye: cam.eye });
    }
    // Over each teammate his name, his health and his colour; an arrow at the picture's edge when he is out of it; when he is down a mark that beats, with the seconds he has left, or how far the help is. list: as rsPose
    // had them, and { name, hp, most, bleed: s left, help3: 0–1, how far somebody is with helping him }. ads: his names give way while you aim. t: seconds.
    function rsSigns(c, list, project, ads = 0, t = 0) {
        const { W, H, u } = project, T = (typeof rgS === 'object' && rgS.tok) || { font: 'sans-serif', hot: '#FF7D8E' }, rim = 'rgba(6,4,10,.72)', put = (s, x, y, px, ink, al, a) => { c.face = c.font = '700 ' + px * u + 'px ' + T.font; c.textAlign = al || 'center'; c.globalAlpha = a; c.lineJoin = 'round'; c.lineWidth = Math.min(4, px * 0.16) * u; c.strokeStyle = rim; c.strokeText(s, x, y + 0.6 * u); c.fillStyle = ink || '#FFFFFF'; c.fillText(s, x, y); c.globalAlpha = 1; };
        const shape = (pts, ink, a) => { c.globalAlpha = a; c.beginPath(); pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...p)); c.closePath(); c.lineJoin = 'round'; c.lineWidth = 3 * u; c.strokeStyle = rim; c.stroke(); c.fillStyle = ink; c.fill(); c.globalAlpha = 1; };
        // Down: a disc with a cross, the time round it.
        const mark = (q, x, y, k) => {
            const beat = 1 + 0.10 * Math.pow(0.5 + 0.5 * Math.sin(t * 6.5), 2), R = 13 * u * k * beat, part = q.help3 > 0 ? q.help3 : Math.max(0, Math.min(1, (q.bleed || 0) / 30)), ink = q.help3 > 0 ? '#7CF0A0' : T.hot; c.fillStyle = 'rgba(8,6,12,.72)'; c.beginPath(); c.arc(x, y, R + 3.5 * u, 0, 7); c.fill(); c.lineCap = 'butt'; [['rgba(255,255,255,.24)', 1], [ink, part]].forEach(([i, v]) => { c.strokeStyle = i; c.lineWidth = 3 * u; c.beginPath(); c.arc(x, y, R + 0.5 * u, -1.5708, -1.5708 + 6.2832 * v); c.stroke(); });
            const a = 0.5 * R, b = 0.17 * R; c.fillStyle = ink; c.fillRect(x - a, y - b, 2 * a, 2 * b); c.fillRect(x - b, y - a, 2 * b, 2 * a);
        };
        const all = list.filter(q => q.mate !== undefined && !q.dead).map(q => { const down = q.down > 0, top = q.top || [q.x, q.y, (q.z || 0) + 1.9], at = project(down ? [top[0], top[1], Math.max(top[2], (q.z || 0) + 0.7)] : top); return { q, down, at, d: Math.hypot(q.x - project.eye[0], q.y - project.eye[1]), seen: at[2] > 0.2 && at[0] > -10 * u && at[0] < W + 10 * u && at[1] > -40 * u && at[1] < H + 10 * u }; }).sort((a, b) => a.d - b.d);
        // The nearest keeps his place; a name that would lie on his goes over it, or, at the picture's edge, under it. The count above, the lists in the corners and what is announced stay free.
        const say = typeof rgS === 'object' && rgS.say; c.face = c.font = '700 ' + 40 * u + 'px ' + T.font; const wide = say ? Math.min(W - 24, c.measureText(say.text).width) / 2 + 4 * u : 0, map = typeof rgS === 'object' && rgS.mapBox, taken = (say ? [[W / 2 - wide, W / 2 + wide, H * 0.3 - 34 * u, H * 0.3 + 32 * u]] : []).concat(map ? [map] : []), edge = [0, 0], big = W > 520 * u, on = (a, b, p, q) => taken.find(v => a < v[1] && b > v[0] && p < v[3] && q > v[2]); all.filter(m => m.seen).concat(all.filter(m => !m.seen)).forEach(({ q, down, at, d, seen }) => {
            const L = RS_LOOK[q.mate], [, , z, side] = at, pad = 30 * u, name = q.name || L.name, secs = Math.ceil(q.bleed || 0) + ' s';
            if (seen) {
                // Seen: smaller and fainter the further he is, and out of the way where you aim.
                const k = down ? 1 : rsClamp(1.2 - d / 40, 0.72, 1), w = 46 * u * k; c.face = c.font = '700 ' + Math.round(28 * k * u) / 2 + 'px ' + T.font; const half = Math.max(down ? 78 * u : w, c.measureText(name).width) / 2 + 5 * u, x = rsClamp(at[0], half, W - half), high = (down ? 56 : 30) * u, foot = (down ? 8 : 6) * u, roof = Math.abs(x - W / 2) < half + 62 * u ? 76 * u : x - half < (big ? 152 : 78) * u ? (big ? 154 : 78) * u : x + half > W - 92 * u ? 50 * u : 0; let y = Math.min(at[1], H - 8 * u), v;
                for (let i = 0; i < 4 && (v = on(x - half, x + half, y - high, y + foot)); i++) y = v[2] - foot; if (y < roof + high) { y = roof + high; for (let i = 0; i < 4 && (v = on(x - half, x + half, y - high, y + foot)); i++) y = v[3] + high; } taken.push([x - half, x + half, y - high, y + foot]);
                const near = Math.hypot((x - W / 2) / u, (y - 14 * u - H / 2) / u), a = down ? 1 : rsClamp(1.25 - d / 42, 0.42, 1) * (0.16 + 0.84 * rsRamp(near, 34, 120)) * (1 - 0.65 * ads * (1 - rsRamp(near, 90, 260))), Y = y - 6 * u, h = 3.4 * u, hp = rsClamp((q.hp || 0) / (q.most || 100), 0, 1);
                if (down) { mark(q, x, Y - 16 * u, 1); put(name, x, Y - 38 * u, 14, null, null, 1); put(q.help3 > 0 ? 'Getting up' : secs, x, Y + 12 * u, 15, q.help3 > 0 ? '#7CF0A0' : T.hot, null, 1); return; }
                put(name, x, Y - 7 * u, 14 * k, null, null, a); c.globalAlpha = a; c.fillStyle = 'rgba(6,4,10,.6)'; c.fillRect(x - w / 2 - u, Y - u, w + 2 * u, h + 2 * u); c.fillStyle = 'rgba(255,255,255,.26)'; c.fillRect(x - w / 2, Y, w, h); c.fillStyle = hp < 0.35 ? T.hot : L.hex; c.fillRect(x - w / 2, Y, w * hp, h); c.globalAlpha = 1;
                shape([[x - 4 * u * k, Y + 6.5 * u], [x + 4 * u * k, Y + 6.5 * u], [x, Y + 11.5 * u]], L.hex, a);
            } else {
                // Out of it: at the side he is on, lower the further behind you.
                const s = side < 0 ? -1 : 1, back = rsRamp(Math.abs(Math.atan2(side, z)), 0.8, 3.0), X = s < 0 ? pad : W - pad, i = s < 0 ? 0 : 1, row = (down ? 17 : 10.5) * u, r = (down ? 10 : 8) * u; let Y = Math.max(H * (0.36 + 0.24 * back), edge[i] + row), v; for (let n = 0; n < 4 && (v = on(X - (s < 0 ? pad : 110 * u), X + (s < 0 ? 110 * u : pad), Y - row, Y + row)); n++) Y = v[3] + row; edge[i] = Y + row; const tip = 0.9 * back, turn = ([a, b]) => { const A = s * (tip * 1.1); return [X + s * (a * Math.cos(A * s) - b * Math.sin(A * s)), Y + a * Math.sin(A * s) + b * Math.cos(A * s)]; };
                shape([[r * 1.25, 0], [-r * 0.7, -r], [-r * 0.25, 0], [-r * 0.7, r]].map(turn), down ? T.hot : L.hex, 0.95); const tx = X - s * 16 * u, al = s < 0 ? 'left' : 'right'; if (down) { mark(q, X - s * 32 * u, Y, 0.8); put(name, X - s * 52 * u, Y - 1 * u, 13, null, al, 1); put(q.help3 > 0 ? 'Getting up' : secs, X - s * 52 * u, Y + 14 * u, 13, q.help3 > 0 ? '#7CF0A0' : T.hot, al, 1); } else put(name, tx, Y + 4.5 * u, 12, null, al, 0.9);
            }
        });
    }
