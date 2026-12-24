    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE HALL (3D, on pool-gpu.js)
    // ═══════════════════════════════════════════════════════════════════
    // A course as things to draw: plywood walls, barrels, crates and lamps in a dark hall, from the same solids the rules use.
    // Every face gets its own patch of one light map, which range-gl.js fills once: lamps, their shadows, dark corners.
    //   rgBuild      a world's mesh, the mesh that bakes it, its lamps and its height field
    //   rgSurfaces   what things are made of: tiles for one texture array
    //   rgBoards     the targets' boards; rgSigns the floor's marks and the hall's neon
    //   rgGunMesh    the gun in your hands
    // Materials: [r, g, b, tile (+16: it glows)], in RG_MAT's order.
    const RG_MAT = [['#A8A29A', 0], ['#E6C592', 1], ['#8E7F86', 2], ['#C2452F', 4], ['#2F6F9E', 4], ['#D9A566', 3], ['#B98F5C', 1], ['#3A3740', 4], ['#FFE9C4', 16], ['#FF4F9A', 16], ['#35D6FF', 16], ['#2C2A2E', 4], ['#E8B62C', 4], ['#4E8F5E', 4]];
    const RG_ATLAS = 1024, RG_EDGE = 2.5, RG_LAMP = 3.9;

    function rgBuild(w) {
        const faces = [], T = RG_EDGE, x0 = -T, x1 = w.W + T, y0 = -T, y1 = w.H + T, long = w.H > 60, K = long ? 0.66 : 1, add = (a, b, k) => a.map((v, i) => v + b[i] * k), len = a => Math.hypot(a[0], a[1], a[2]);
        // A flat piece: a corner, its two sides, where it faces, what of, texture repeats, light-map texels a metre.
        const face = (o, u, v, n, m, tu, tv, d) => faces.push({ o, u, v, n, m, t: [tu === undefined ? len(u) / 2.44 : tu, tv === undefined ? len(v) / 2.44 : tv], w: Math.max(2, Math.ceil(len(u) * (d || 8) * K)), h: Math.max(2, Math.ceil(len(v) * (d || 8) * K)) });
        const box = (a0, a1, b0, b1, c0, c1, side, top, tile, d) => {
            const X = a1 - a0, Y = b1 - b0, Z = c1 - c0, r = tile ? [1, 1] : [];
            face([a0, b0, c0], [X, 0, 0], [0, 0, Z], [0, -1, 0], side, r[0], r[1], d); face([a1, b1, c0], [-X, 0, 0], [0, 0, Z], [0, 1, 0], side, r[0], r[1], d);
            face([a0, b1, c0], [0, -Y, 0], [0, 0, Z], [-1, 0, 0], side, r[0], r[1], d); face([a1, b0, c0], [0, Y, 0], [0, 0, Z], [1, 0, 0], side, r[0], r[1], d);
            face([a0, b0, c1], [X, 0, 0], [0, Y, 0], [0, 0, 1], top, r[0], r[1], d);
            if (c0 > 0.02) face([a0, b1, c0], [X, 0, 0], [0, -Y, 0], [0, 0, -1], top, r[0], r[1], d);
        };
        // Round things: [radius, z] up the side, n sides.
        const round = (x, y, prof, n, m, d) => { for (let i = 1; i < prof.length; i++) for (let k = 0; k < n; k++) {
            const [r0, z0] = prof[i - 1], [r1, z1] = prof[i], a = k / n * 6.2832, b = (k + 1) / n * 6.2832, q = (r, t) => [x + r * Math.cos(t), y + r * Math.sin(t)], p0 = q(r0, a), p1 = q(r0, b), mid = (a + b) / 2, dr = r1 - r0, dz = z1 - z0, l = Math.hypot(dr, dz) || 1;
            if (Math.abs(r0 - r1) < 0.2 || r1 < 0.01) face([p0[0], p0[1], z0], [p1[0] - p0[0], p1[1] - p0[1], 0], [(r1 - r0) * Math.cos(a), (r1 - r0) * Math.sin(a), dz], [Math.cos(mid) * dz / l, Math.sin(mid) * dz / l, -dr / l], m, 0.2, 0.3, d);
        } };
        // The hall: floor, four walls, the roof and its trusses; a tube of neon down each side.
        face([x0, y0, 0], [x1 - x0, 0, 0], [0, y1 - y0, 0], [0, 0, 1], 0, (x1 - x0) / 4, (y1 - y0) / 4, 10);
        [[[x0, y1, 0], [x1 - x0, 0, 0], [0, -1, 0]], [[x1, y0, 0], [x0 - x1, 0, 0], [0, 1, 0]], [[x0, y0, 0], [0, y1 - y0, 0], [1, 0, 0]], [[x1, y1, 0], [0, y0 - y1, 0], [-1, 0, 0]]].forEach(([o, u, n]) => face(o, u, [0, 0, RG_ROOF], n, 2, len(u) / 3, RG_ROOF / 3, 4));
        face([x0, y1, RG_ROOF], [x1 - x0, 0, 0], [0, y0 - y1, 0], [0, 0, -1], 7, (x1 - x0) / 2, (y1 - y0) / 2, 2);
        for (let y = y0 + 3; y < y1; y += 5.2) { box(x0, x1, y - 0.07, y + 0.07, 5.55, 5.72, 11, 11, false, 2); box(x0, x1, y - 0.05, y + 0.05, 4.95, 5.05, 11, 11, false, 2); for (let x = x0 + 1.3; x < x1; x += 2.6) box(x - 0.04, x + 0.04, y - 0.04, y + 0.04, 5.05, 5.55, 11, 11, false, 2); }
        [[x0 + 0.12, 9], [x1 - 0.12, 10]].forEach(([x, m]) => box(x - 0.03, x + 0.03, y0 + 1, y1 - 1, 4.4, 4.46, m, m, false, 1));
        // What the rules bump into: walls with a post at each end, low ones capped in yellow, barrels, crates.
        w.solids.forEach((s, i) => {
            if (s.kind === 'wall') { box(s.x0, s.x1, s.y0, s.y1, 0, s.h, 1, 6); [[s.x0, s.y0], [s.x1, s.y1]].forEach(([x, y], k) => box(x - 0.05 + (k ? 0 : -0.01), x + 0.05 + (k ? 0.01 : 0), y - 0.05 + (k ? 0 : -0.01), y + 0.05 + (k ? 0.01 : 0), 0, s.h + 0.08, 6, 6, false, 5)); }
            else if (s.kind === 'low') { box(s.x0, s.x1, s.y0, s.y1, 0, s.h - 0.05, 1, 6); box(s.x0 - 0.04, s.x1 + 0.04, s.y0 - 0.04, s.y1 + 0.04, s.h - 0.05, s.h, 12, 12); }
            else if (s.kind === 'barrel') { const x = (s.x0 + s.x1) / 2, y = (s.y0 + s.y1) / 2, m = i % 3 ? 3 : 4; round(x, y, [[0.29, 0], [0.29, 0.27], [0.31, 0.29], [0.29, 0.31], [0.29, 0.57], [0.31, 0.59], [0.29, 0.61], [0.29, 0.86], [0.27, 0.88]], 12, m, 6); round(x, y, [[0.27, 0.85], [0.001, 0.851]], 12, m, 6); }
            else for (let z = 0, k = 0; z < s.h - 0.1; z += 0.9, k++) { const j = k ? 0.05 : 0; box(s.x0 + j, s.x1 - 0.04 + j, s.y0 + 0.02 - j / 2, s.y1 - 0.02 - j / 2, z, z + 0.88, 5, 5, true, 10); }
        });
        // The long range's plates hang on two wires each.
        rgPlates(w).forEach(([x, y]) => [0.2, 1.4].forEach(a => box(x + a - 0.008, x + a + 0.008, y - 0.008, y + 0.008, 2.75, 5, 11, 11, false, 1)));
        // Lamps over the floor you can stand on: a dome on a cable, bright underneath.
        const lamps = [], open = (x, y) => { const c = w.at(Math.floor(x), Math.floor(y)); return c !== ' ' && c !== '#'; };
        const cols = Math.max(1, Math.round(w.W / 6.4));
        if (w.lamps) w.lamps.forEach(([x, y]) => lamps.push([x, y, RG_LAMP])); else for (let y = 2.8; y < w.H; y += 5.4) for (let i = 0, x; (x = w.W / cols * (i + 0.5)) < w.W; i++) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1.2], [0, -1.2]]) if (open(x + a, y + b)) { lamps.push([x + a, y + b, RG_LAMP]); break; }
        lamps.length = Math.min(lamps.length, 24);
        lamps.forEach(([x, y, z]) => { round(x, y, [[0.33, z], [0.3, z + 0.1], [0.17, z + 0.2], [0.05, z + 0.24], [0.04, z + 0.34]], 12, 11, 3); round(x, y, [[0.3, z + 0.015], [0.001, z - 0.03]], 12, 8, 1); box(x - 0.01, x + 0.01, y - 0.01, y + 0.01, z + 0.34, RG_ROOF, 11, 11, false, 1); });

        // Patches of light map, tallest first on shelves; the drawn corners sit on texel middles, the baked quad covers them all.
        const N = RG_ATLAS, out = [], bake = []; let sx = 0, sy = 0, sh = 0, floor = null;
        faces.slice().sort((a, b) => b.h - a.h).forEach(f => { if (sx + f.w > N) { sx = 0; sy += sh; sh = 0; } f.x = sx; f.y = sy; sx += f.w; sh = Math.max(sh, f.h); });
        if (sy + sh > N) console.warn('Range: the light map is full', sy + sh);
        faces.forEach((f, i) => {
            const at = (a, b) => add(add(f.o, f.u, a), f.v, b), ea = 0.5 / (f.w - 1), eb = 0.5 / (f.h - 1);
            [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].forEach(([a, b]) => {
                out.push(...at(a, b), ...f.n, f.m, (f.x + 0.5 + a * (f.w - 1)) / N, (f.y + 0.5 + b * (f.h - 1)) / N, a * f.t[0], b * f.t[1]);
                bake.push(...at(a ? 1 + ea : -ea, b ? 1 + eb : -eb), ...f.n, f.m, (f.x + a * f.w) / N, (f.y + b * f.h) / N);
            });
            if (!i) floor = [(f.x + 0.5) / N, (f.y + 0.5) / N, (f.w - 1) / N / (x1 - x0), (f.h - 1) / N / (y1 - y0)];
        });
        // Two maps from above in one, 8 a metre: how high things stand, for the bake's shadows (0–255 for 0–4 m), and the lamps as
        // a dull floor mirrors them.
        const gw = Math.ceil((x1 - x0) * 8), gh = Math.ceil((y1 - y0) * 8), grid = new Uint8Array(gw * gh * 2);
        w.solids.forEach(s => { for (let j = Math.floor((s.y0 - y0) * 8 + 0.3); j < (s.y1 - y0) * 8 - 0.3; j++) for (let i = Math.floor((s.x0 - x0) * 8 + 0.3); i < (s.x1 - x0) * 8 - 0.3; i++) grid[(j * gw + i) * 2] = Math.max(grid[(j * gw + i) * 2], Math.min(255, s.h / 4 * 255)); });
        lamps.forEach(l => { const X = (l[0] - x0) * 8, Y = (l[1] - y0) * 8; for (let j = Math.max(0, Math.floor(Y - 14)); j < Math.min(gh, Y + 14); j++) for (let i = Math.max(0, Math.floor(X - 14)); i < Math.min(gw, X + 14); i++) { const k = (j * gw + i) * 2 + 1; grid[k] = Math.min(255, grid[k] + 255 * Math.exp(-((i + 0.5 - X) ** 2 + (j + 0.5 - Y) ** 2) / 64 * 1.6)); } });
        // near, reach: what the picture's depth spans; haze: how thick the air is.
        return { out, bake, lamps, floor, grid, gw, gh, box: [x0, y0, x1 - x0, y1 - y0], used: sy + sh, near: long ? 0.25 : 0.05, reach: long ? w.H + 20 : 90, haze: long ? 0.0045 : 0.013 };
    }

    // ── What things are made of ───────────────────────────────────────
    const RG_TILE = 512;
    // Tiles 0–4: concrete, plywood, brick, a crate's side, plain steel. Each repeats without a seam; colour comes from RG_MAT.
    function rgSurfaces(mk) {
        const S = RG_TILE, rnd = ppRandom(4);
        return ['concrete', 'ply', 'brick', 'crate', 'steel'].map(what => {
            const cv = mk(S, S), c = cv.getContext('2d'), all = f => [-S, 0, S].forEach(a => [-S, 0, S].forEach(b => { c.save(); c.translate(a, b); f(); c.restore(); })), line = (ink, w, pts) => { c.strokeStyle = ink; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke(); };
            const grain = (n, a, w, h) => { for (let i = 0; i < n; i++) { c.fillStyle = (rnd() < 0.5 ? 'rgba(0,0,0,' : 'rgba(255,255,255,') + a * rnd() + ')'; c.fillRect(rnd() * S, rnd() * S, w, h); } };
            const blots = (n, a, r) => { for (let i = 0; i < n; i++) { const x = rnd() * S, y = rnd() * S, q = r * (0.4 + rnd()), dark = rnd() < 0.6; all(() => { const g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, (dark ? 'rgba(0,0,0,' : 'rgba(255,255,255,') + a + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, 2 * q, 2 * q); }); } };
            c.fillStyle = { concrete: '#C9C5C0', ply: '#E2CDA8', brick: '#8D8684', crate: '#D8BE95', steel: '#DCDCDE' }[what]; c.fillRect(0, 0, S, S);
            if (what === 'concrete') {
                blots(46, 0.1, 90); grain(9000, 0.16, 1.5, 1.5);
                for (let i = 0; i < 5; i++) { let x = rnd() * S, y = rnd() * S; const pts = [[x, y]]; for (let k = 0; k < 9; k++) pts.push([x += 26 * (rnd() - 0.3), y += 26 * (rnd() - 0.5)]); all(() => line('rgba(40,36,34,.4)', 1.1, pts)); }
                line('rgba(30,28,28,.7)', 3, [[0, 1], [S, 1]]); line('rgba(30,28,28,.7)', 3, [[1, 0], [1, S]]);
            } else if (what === 'ply') {
                blots(20, 0.06, 80);
                for (let i = 0; i < 150; i++) { const x = rnd() * S, a = 6 * (rnd() - 0.5), b = 5 + 9 * rnd(); all(() => line('rgba(120,78,36,' + (0.05 + 0.16 * rnd()) + ')', 0.7 + 1.6 * rnd(), Array.from({ length: 17 }, (_, k) => [x + a * Math.sin(k / 16 * 6.2832) + b * Math.sin(k / 8 * 6.2832) * 0.3, k * S / 16]))); }
                for (let i = 0; i < 5; i++) { const x = rnd() * S, y = rnd() * S; all(() => { c.fillStyle = 'rgba(96,58,26,.5)'; c.beginPath(); c.ellipse(x, y, 4, 7, 0, 0, 7); c.fill(); }); }
                [0, S / 2].forEach(x => { line('rgba(60,38,18,.85)', 3, [[x + 1, 0], [x + 1, S]]); for (let y = 26; y < S; y += 66) [x + 11, x + S - 9].forEach(q => { c.fillStyle = 'rgba(50,44,40,.7)'; c.beginPath(); c.arc(q % S, y, 2.2, 0, 7); c.fill(); }); });
                line('rgba(60,38,18,.7)', 3, [[0, 1], [S, 1]]);
            } else if (what === 'brick') {
                for (let r = 0; r < 16; r++) for (let k = -1; k < 6; k++) { const v = 0.75 + 0.4 * rnd(); c.fillStyle = 'rgb(' + [150 * v, 112 * v, 104 * v].map(Math.round) + ')'; c.fillRect(k * S / 5 + (r % 2) * S / 10 + 2, r * S / 16 + 2, S / 5 - 4, S / 16 - 4); }
                blots(26, 0.12, 80); grain(6000, 0.2, 2, 2);
            } else if (what === 'crate') {
                for (let i = 0; i < 6; i++) { const v = 0.82 + 0.25 * rnd(); c.fillStyle = 'rgb(' + [214 * v, 184 * v, 138 * v].map(Math.round) + ')'; c.fillRect(0, i * S / 6, S, S / 6 - 4); }
                for (let i = 0; i < 90; i++) { const y = rnd() * S; line('rgba(110,70,30,' + 0.2 * rnd() + ')', 1.4, [[0, y], [S, y + 8 * (rnd() - 0.5)]]); }
                [[0, 0, S, 52], [0, S - 52, S, 52], [0, 0, 52, S], [S - 52, 0, 52, S]].forEach(q => { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(q[0] - 3, q[1] - 3, q[2] + 6, q[3] + 6); c.fillStyle = '#CFAE7C'; c.fillRect(...q); });
                c.fillStyle = 'rgba(40,34,30,.8)'; [26, S - 26].forEach(x => [26, S / 2, S - 26].forEach(y => { c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); })); grain(3000, 0.14, 2, 1);
            } else { blots(16, 0.07, 110); grain(2600, 0.1, 6, 1); for (let i = 0; i < 14; i++) { const x = rnd() * S, y = rnd() * S; line('rgba(40,30,26,.28)', 1.4, [[x, y], [x + 30 * rnd(), y + 26 * (rnd() - 0.5)]]); } }
            return cv;
        });
    }
    // The targets: three gunmen and a no-shoot, painted boards on a stake. 0.9 × 1.8 m, the board's foot 0.6 m up.
    function rgBoards(mk) {
        const W = 512, H = 1024, k = W / 0.9;
        return [['#C8402E', '#F2E6D2', 0], ['#D9742A', '#F2E6D2', 1], ['#A8323E', '#F2E6D2', 2], ['#3E8FC4', '#FFFFFF', 3]].map(([ink, paper, who]) => {
            const cv = mk(W, H), c = cv.getContext('2d'); c.translate(W / 2, H - 0.6 * k); c.scale(k, -k);
            const cut = g => { c.beginPath(); for (let i = 0; i <= 40; i++) { const v = i / 40 * 0.62; c.lineTo(0.17 + 0.13 * v + g, v - (i ? 0 : g)); } for (let i = 0; i <= 14; i++) { const v = 0.62 + i / 14 * 0.235; c.lineTo(Math.max(0.06, 0.25 * Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.62) / 0.24, 2)))) + g, v); } c.lineTo(0.06 + g, 0.92); c.arc(0, 1.02, 0.13 + g, -0.95, Math.PI + 0.95); c.lineTo(-0.06 - g, 0.86); for (let i = 14; i >= 0; i--) { const v = 0.62 + i / 14 * 0.235; c.lineTo(-Math.max(0.06, 0.25 * Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.62) / 0.24, 2)))) - g, v); } for (let i = 40; i >= 0; i--) { const v = i / 40 * 0.62; c.lineTo(-0.17 - 0.13 * v - g, v - (i ? 0 : g)); } c.closePath(); };
            const blob = (col, x, y, rx, ry, r) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, r || 0, 0, 7); c.fill(); }, ring = (r, w, y) => { c.strokeStyle = paper; c.lineWidth = w; c.beginPath(); c.arc(0, y, r, 0, 7); c.stroke(); };
            c.fillStyle = '#A88455'; c.fillRect(-0.035, -0.62, 0.07, 0.8);
            c.fillStyle = paper; cut(0); c.fill(); c.save(); cut(-0.012); c.clip(); c.fillStyle = ink; c.fillRect(-0.5, -0.1, 1, 1.4);
            const dark = 'rgba(20,14,18,.55)', pale = 'rgba(255,240,220,.5)';
            blob(dark, 0, 0.3, 0.035, 0.62); [-1, 1].forEach(s => blob(dark, s * 0.24, 0.3, 0.05, 0.42, s * 0.1));
            blob('#E3B48C', 0, 1, 0.1, 0.125);
            if (who === 0) { c.fillStyle = '#241C22'; c.fillRect(-0.2, 1.04, 0.4, 0.12); c.fillRect(-0.12, 1.02, 0.24, 0.035); }
            if (who === 1) { c.fillStyle = '#2B3A2E'; c.fillRect(-0.2, 0.88, 0.4, 0.09); blob('#2A1E18', 0, 1.13, 0.13, 0.07); }
            if (who === 2) { blob('#3A2A24', 0, 1.12, 0.14, 0.08); c.fillStyle = '#15121A'; c.fillRect(-0.1, 1.005, 0.2, 0.04); }
            if (who === 3) { blob('#6A452C', 0, 1.11, 0.14, 0.09); [-1, 1].forEach(s => { blob('#E3B48C', s * 0.17, 0.62, 0.045, 0.06); }); c.strokeStyle = '#FFFFFF'; c.lineWidth = 0.05; c.beginPath(); c.arc(0, 0.34, 0.12, 0, 7); c.moveTo(-0.085, 0.255); c.lineTo(0.085, 0.425); c.stroke(); }
            else { blob('#17141A', 0.02, 0.42, 0.13, 0.035, 0.12); blob('#17141A', 0.12, 0.38, 0.03, 0.07, 0.2); ring(0.1, 0.012, 0.36); ring(0.045, 0.012, 0.36); ring(0.055, 0.009, 1.02); }
            blob(pale, -0.1, 0.62, 0.05, 0.16, 0.3); c.restore();
            c.lineWidth = 0.012; c.strokeStyle = 'rgba(30,20,20,.7)'; cut(0); c.stroke();
            return cv;
        });
    }
    // Marks, one sheet of 4 × 5: the numbers 1–9, an arrow, the house rules, the finish; the hall's neon across the fourth row; the long
    // range's distances, two to a cell, in the last.
    function rgSigns(mk) {
        const S = 1024, q = S / 4, cv = mk(S, S * 1.25), c = cv.getContext('2d'), at = (i, f) => { c.save(); c.translate(i % 4 * q, (i >> 2) * q); f(); c.restore(); };
        c.textAlign = 'center'; c.textBaseline = 'middle';
        for (let i = 0; i < 9; i++) at(i, () => { c.fillStyle = '#F2C230'; c.font = "700 220px 'Bahnschrift', 'Arial Narrow', sans-serif"; c.fillText(String(i + 1), q / 2, q / 2 + 12); });
        at(9, () => { c.fillStyle = '#F2C230'; [40, 120].forEach(y => { c.beginPath(); c.moveTo(q / 2, y); c.lineTo(q - 34, y + 78); c.lineTo(q - 34, y + 122); c.lineTo(q / 2, y + 46); c.lineTo(34, y + 122); c.lineTo(34, y + 78); c.fill(); }); });
        // The house rules, by the start.
        at(10, () => { c.fillStyle = '#F4EBD8'; c.fillRect(6, 6, q - 12, q - 12); c.fillStyle = '#1D1A20'; c.fillRect(6, 6, q - 12, 54); c.textAlign = 'left'; const t = (s, y, k, z) => { c.fillStyle = k; c.font = '700 ' + z + "px 'Bahnschrift', 'Arial Narrow', sans-serif"; c.fillText(s, 20, y); }; t('HOUSE RULES', 36, '#F4EBD8', 32); t('HEAD', 90, '#1D1A20', 30); t('LEFT UP', 134, '#1D1A20', 30); t('BLUE', 178, '#1F6FA8', 30); c.textAlign = 'right'; [['−0.5 s', 90, '#1F7A45'], ['+3 s', 134, '#B5322C'], ['+5 s', 178, '#B5322C']].forEach(([s, y, k]) => { c.fillStyle = k; c.fillText(s, q - 20, y); }); c.textAlign = 'left'; t('Do not shoot the blue ones', 222, '#5A5148', 18); });
        at(11, () => { for (let i = 0; i < 64; i++) { c.fillStyle = (i + (i >> 3)) % 2 ? '#F4F0E8' : '#1C1A1E'; c.fillRect(i % 8 * 32, (i >> 3) * 32, 32, 32); } });
        RG_LONG.far.forEach((m, i) => { c.save(); c.translate(i % 4 * q, 4 * q + (i >> 2) * q / 2); c.fillStyle = '#17151B'; c.fillRect(4, 4, q - 8, q / 2 - 8); c.strokeStyle = '#F2C230'; c.lineWidth = 6; c.strokeRect(11, 11, q - 22, q / 2 - 22); c.fillStyle = '#F2C230'; c.font = "700 92px 'Bahnschrift', 'Arial Narrow', sans-serif"; c.fillText(m + ' m', q / 2, q / 4 + 6); c.restore(); });
        c.save(); c.translate(S / 2, 3.5 * q + 6); c.lineJoin = 'round'; c.font = "400 150px 'Segoe Script', 'Brush Script MT', cursive";
        [['rgba(255,79,154,.25)', 34], ['rgba(255,79,154,.55)', 18], ['#FF4F9A', 9]].forEach(([k, w]) => { c.strokeStyle = k; c.lineWidth = w; c.strokeText('The Range', 0, -8); }); c.fillStyle = '#FFF4F6'; c.fillText('The Range', 0, -8);
        [['rgba(53,214,255,.3)', 22], ['#35D6FF', 9], ['#F2FDFF', 3]].forEach(([k, w]) => { c.strokeStyle = k; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(-390, 92); c.quadraticCurveTo(0, 70, 390, 88); c.stroke(); }); c.restore();
        return cv;
    }
    // The long range's rows say how far they are, on a plate at either side: [x, y, which].
    const rgPlates = w => (w.signs || []).flatMap((m, i) => [1.8, w.W - 3.4].map(x => [x, w.start[1] + m - 0.4, i]));
    // Where the marks go: [corner, side, side, cell, columns, glow]. An arrow and the number at each call, pointing the way on; the finish; the neon.
    function rgMarks(w) {
        const out = [], S = 4, D = {}, q = [], free = (x, y) => !w.solids.some(b => Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), y - Math.max(b.y0, Math.min(b.y1, y))) < 0.3);
        const put = (o, u, v, cell, cols, glow, half) => { const s0 = cell % 4 / 4, t0 = (cell >> 2) / 5 + (half === 1 ? 0.1 : 0), sw = cols / 4, th = half === undefined ? 0.2 : 0.1; [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].forEach(([a, b]) => out.push(...[0, 1, 2].map(i => o[i] + u[i] * a + v[i] * b), s0 + a * sw, t0 + (1 - b) * th, glow ? 1 : 0, 1)); };
        w.finish.forEach(([x, y]) => { const i = Math.round(x * S + 2), j = Math.round(y * S + 2); D[i + ',' + j] = 0; q.push([i, j]); put([x, y, 0.006], [1, 0, 0], [0, 1, 0], 11, 1); });
        for (let h = 0; h < q.length; h++) { const [i, j] = q[h], d = D[i + ',' + j]; [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => { const k = (i + a) + ',' + (j + b); if (k in D || i + a < 0 || j + b < 0 || i + a > w.W * S || j + b > w.H * S || !free((i + a) / S, (j + b) / S)) return; D[k] = d + Math.hypot(a, b); q.push([i + a, j + b]); }); }
        // The way from the start, downhill to the finish. A number faces who walks up to it; its arrow points on from there.
        const path = []; for (let i = Math.round(w.start[0] * S), j = Math.round(w.start[1] * S), n = 0; n < 900; n++) { path.push([i / S, j / S]); let b = null; for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const v = D[(i + a) + ',' + (j + c)]; if (v !== undefined && (!b || v < b[0])) b = [v, i + a, j + c]; } if (!b || (b[1] === i && b[2] === j)) break; i = b[1]; j = b[2]; }
        const lay = (m, a, cell, on, s) => { const n = [Math.sin(a), Math.cos(a)], r = [n[1], -n[0]]; put([m[0] + n[0] * on - r[0] * s / 2, m[1] + n[1] * on - r[1] * s / 2, 0.007], [r[0] * s, r[1] * s, 0], [n[0] * s, n[1] * s, 0], cell, 1); };
        Object.keys(w.call).forEach(z => { const c = w.call[z], m = c.reduce((s, p) => [s[0] + p[0] + 0.5, s[1] + p[1] + 0.5], [0, 0]).map(v => v / c.length), at = path.reduce((b, p, i) => { const d = Math.hypot(p[0] - m[0], p[1] - m[1]); return d < b[0] ? [d, i] : b; }, [99, 0])[1], to = (i, j) => { const a = path[Math.max(0, i)], b = path[Math.min(path.length - 1, j)]; return Math.atan2(b[0] - a[0], b[1] - a[1]); };
            lay(m, to(at - 7, at), +z, -0.95, 0.9); lay(m, to(at, at + 9), 9, 0.15, 1.1); });
        // The firing line's lanes are numbered.
        if (!w.finish.length) for (let i = 0; i < 5; i++) lay([3.5 + 2 * i, w.start[1] + 5], 0, i, 0, 1);
        rgPlates(w).forEach(([x, y, i]) => put([x, y, 1.95], [1.6, 0, 0], [0, 0, 0.8], 16 + i % 4, 1, false, i >> 2));
        const [sx, sy] = w.start, wall = rgCast(w, [sx, sy + 2.4, 1.6], [-1, 0, 0]); if (w.finish.length && wall.d < 9) put([sx - wall.d + 0.012, sy + 1.85, 1.05], [0, 1.1, 0], [0, 0, 1.1], 10, 1);
        const wide = Math.min(9, w.W * 0.6); put([w.W / 2 - wide / 2, w.H + RG_EDGE - 0.04, 3.35], [wide, 0, 0], [0, 0, wide / 4], 12, 4, true);
        return out;
    }

    // ── The gun in your hands ─────────────────────────────────────────
    // 'pistol1', 'smg1': the right hand alone on it. 'knife': the left fist round a knife, from the elbow on.
    // Forward along y, metres. For pglMesh: position, normal, colour (24 bits). A normal is 1 long on plain parts, 2 on bare metal, 3 on what glows; 3 more on what a shot moves: the pistol's slide, the bolt (and the hand on it: 'boltw'), the .50's barrel.
    function rgGunMesh(kind) {
        const out = [], num = hex => parseInt(hex.slice(1), 16), tri = (a, b, c, n, k, g) => { const m = n.map(v => v * (g || 1)); [a, b, c].forEach(p => out.push(...p, ...m, k)); };
        const flat = (pts, n, k, g) => { for (let i = 2; i < pts.length; i++) tri(pts[0], pts[i - 1], pts[i], n, k, g); };
        // A bar: a convex outline (x, z) run from y0 to y1. A plate: an outline (y, z), w thick across.
        const run = (pts, lift, k, g, ends) => { const [A, B] = lift, n = pts.length, area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1; pts.forEach((p, i) => { const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, m = ends[2]((q[1] - p[1]) / l * area, -(q[0] - p[0]) / l * area); flat([A(p), A(q), B(q), B(p)], m, k, g); }); flat(pts.map(A), ends[0], k, g); flat(pts.map(B), ends[1], k, g); };
        const bar = (pts, y0, y1, ink, g) => run(pts, [p => [p[0], y0, p[1]], p => [p[0], y1, p[1]]], num(ink), g, [[0, -1, 0], [0, 1, 0], (a, b) => [a, 0, b]]);
        const plate = (pts, w, ink, g, x = 0) => run(pts, [p => [x - w / 2, p[0], p[1]], p => [x + w / 2, p[0], p[1]]], num(ink), g, [[-1, 0, 0], [1, 0, 0], (a, b) => [0, a, b]]);
        const slab = (w, z0, z1, c) => [[-w, z0], [w, z0], [w, z1 - c], [w - c, z1], [c - w, z1], [-w, z1 - c]];
        // A round length between two points, its ends domed; a chain of them makes a finger.
        const rod = (a, b, r0, r1, ink, g, n = 10) => {
            const d = [0, 1, 2].map(i => b[i] - a[i]), l = Math.hypot(...d) || 1, f = d.map(v => v / l), s = Math.abs(f[2]) < 0.9 ? [f[1], -f[0], 0] : [1 - f[0] * f[0], -f[0] * f[1], -f[0] * f[2]], sl = Math.hypot(...s), e1 = s.map(v => v / sl), e2 = [f[1] * e1[2] - f[2] * e1[1], f[2] * e1[0] - f[0] * e1[2], f[0] * e1[1] - f[1] * e1[0]], k = num(ink);
            // q: how far round the dome (0 its rim, ±1 its tip).
            const ringAt = (o, r, q) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * 6.2832, c = Math.sqrt(1 - q * q), m = [0, 1, 2].map(j => (e1[j] * Math.cos(t) + e2[j] * Math.sin(t)) * c + f[j] * q); return [[0, 1, 2].map(j => o[j] + m[j] * r), m]; }), rows = [-0.97, -0.75, -0.4, 0].map(q => ringAt(a, r0, q)).concat([0, 0.4, 0.75, 0.97].map(q => ringAt(b, r1, q)));
            for (let i = 1; i < rows.length; i++) for (let j = 1; j <= n; j++) { const [p, q, u, v] = [rows[i - 1][j - 1], rows[i - 1][j], rows[i][j], rows[i][j - 1]]; [[p, q, u], [p, u, v]].forEach(t => t.forEach(([x, m]) => out.push(...x, ...m.map(c => c * (g || 1)), k))); }
            flat(rows[7].slice(0, n).map(q => q[0]), f, k, g); flat(rows[0].slice(0, n).map(q => q[0]), f.map(v => -v), k, g);
        };
        const chain = (pts, r, ink, g = 1) => { for (let i = 1; i < pts.length; i++) rod(pts[i - 1], pts[i], r, r * 0.94, ink, g, 8); };
        const one = kind.slice(-1) === '1'; if (one) kind = kind.slice(0, -1);
        const steel = '#4A4D55', black = '#1D1E22', glove = '#4A4640', seam = '#7A4A30', cuff = '#3C5A86', smg = kind === 'smg', work = kind === 'boltw', bolt = work || kind === 'bolt', lynx = kind === 'lynx';
        // Gloves and a sleeve: the wrist, where the cuff starts, the elbow.
        const arm = (a, b, c, g = 1) => { rod(a, b, 0.0255, 0.0275, glove, g, 16); rod(b, b.map((v, i) => v + (c[i] - v) * 0.07), 0.0345, 0.035, seam, g, 16); rod(b.map((v, i) => v + (c[i] - v) * 0.012), c, 0.037, 0.058, cuff, g, 16); };
        if (kind === 'knife') {
            // s runs up the blade, t to its edge, m out of its flat.
            const c = [0, 0.3, 0.012], b = [0, 0.8, 0.6], m = [0, 0.6, -0.8], K = (s, t = 0, q = 0) => [c[0] + t, c[1] + b[1] * s + m[1] * q, c[2] + b[2] * s + m[2] * q], cut = [[0.066, -0.0135, 0, 0.0135], [0.085, -0.0135, 0, 0.0148], [0.17, -0.0135, -0.001, 0.0142], [0.207, -0.0125, -0.003, 0.0098], [0.234, -0.0086, -0.0045, 0.0028], [0.25, -0.004, -0.004, -0.004]];
            for (let i = 1; i < cut.length; i++) { const [p, q] = [cut[i - 1], cut[i]], w = 0.0021; [1, -1].forEach(o => { flat([K(p[0], p[1], o * w), K(q[0], q[1], o * w), K(q[0], q[2], o * w), K(p[0], p[2], o * w)], m.map(v => v * o), num('#7C808A'), 2); flat([K(p[0], p[2], o * w), K(q[0], q[2], o * w), K(q[0], q[3]), K(p[0], p[3])], [0.42, m[1] * o * 0.9, m[2] * o * 0.9], num('#DDE1E8'), 2); }); flat([K(p[0], p[1], w), K(q[0], q[1], w), K(q[0], q[1], -w), K(p[0], p[1], -w)], [-1, 0, 0], num('#5A5D66'), 2); }
            rod(K(0.06, -0.02), K(0.06, 0.022), 0.0062, 0.0062, black, 2, 8); rod(K(-0.056), K(0.055), 0.0125, 0.0125, '#2A2320', 1, 12); rod(K(-0.063), K(-0.057), 0.0136, 0.0136, steel, 2, 12);
            rod(K(-0.034, -0.022, 0.004), K(0.036, -0.022, 0.004), 0.0185, 0.0195, glove, 1, 14); rod(K(-0.028, -0.018), [0, 0.236, -0.012], 0.0215, 0.0245, glove, 1, 14);
            for (let i = 0; i < 4; i++) { const s = -0.033 + i * 0.0205; chain([K(s, -0.026, 0.014), K(s, -0.002, 0.0265), K(s, 0.0235, 0.014), K(s, 0.024, -0.008)], 0.0098, glove); }
            chain([K(0.03, -0.024, -0.012), K(0.043, -0.002, -0.0245), K(0.036, 0.02, -0.02)], 0.0102, glove); arm([0, 0.25, -0.008], [0, 0.21, -0.016], [0, -0.13, -0.05]);
            return out;
        }
        // A telescopic sight: its eyepiece at y0, its middle at height z, k times the size.
        const scope = (y0, z, k) => {
            const at = y => y0 + y * k, tube = (a, b, r0, r1, g = 1) => rod([0, at(a), z], [0, at(b), z], r0 * k, r1 * k, black, g, 18);
            tube(0, 0.03, 0.0205, 0.0205); tube(0.03, 0.085, 0.0195, 0.0135); tube(0.085, 0.3, 0.0135, 0.0135); tube(0.3, 0.355, 0.0135, 0.0245); tube(0.355, 0.405, 0.0255, 0.0255); rod([0, at(0.408), z], [0, at(0.411), z], 0.0215 * k, 0.0215 * k, '#43589E', 3, 18); rod([0, at(-0.012), z], [0, at(-0.01), z], 0.016 * k, 0.016 * k, '#0B0D14', 1, 18);
            rod([0, at(0.185), z + 0.013 * k], [0, at(0.185), z + 0.03 * k], 0.0105 * k, 0.0105 * k, '#2C2D33', 2, 14); rod([0.013 * k, at(0.185), z], [0.029 * k, at(0.185), z], 0.0105 * k, 0.0105 * k, '#2C2D33', 2, 14);
            [0.115, 0.265].forEach(y => bar([[-0.0075, 0.045], [0.0075, 0.045], [0.017 * k, z], [0.012 * k, z + 0.0155 * k], [-0.012 * k, z + 0.0155 * k], [-0.017 * k, z]], at(y) - 0.011, at(y) + 0.011, '#2C2D33', 2));
        };
        if (bolt) {
            const olive = '#6A7050', dark = '#4B5139';
            rod([0, 0.15, 0.036], [0, 0.72, 0.036], 0.0125, 0.0098, '#3A3C42', 2, 14); rod([0, 0.72, 0.036], [0, 0.8, 0.036], 0.0165, 0.0165, '#2C2D33', 2, 14); [0.735, 0.757, 0.779].forEach(y => [-1, 1].forEach(s => plate([[y - 0.005, 0.028], [y + 0.005, 0.028], [y + 0.005, 0.044], [y - 0.005, 0.044]], 0.002, '#08080A', 1, s * 0.0162))); rod([0, 0.799, 0.036], [0, 0.8035, 0.036], 0.0062, 0.0062, '#050506');
            bar(slab(0.0185, 0.012, 0.054, 0.008), -0.125, 0.16, steel, 2); plate([[-0.035, 0.03], [0.062, 0.03], [0.062, 0.05], [-0.035, 0.05]], 0.001, '#0A0A0C', 1, 0.0185); bar(slab(0.0125, 0.052, 0.0585, 0.002), -0.11, 0.15, black);
            bar(slab(0.0245, -0.02, 0.026, 0.009), 0.09, 0.43, olive); bar(slab(0.023, -0.022, 0.02, 0.005), -0.13, 0.09, olive); for (let i = 0; i < 5; i++) [-1, 1].forEach(s => plate([[0.29 + i * 0.026, -0.008], [0.304 + i * 0.026, -0.008], [0.304 + i * 0.026, 0.01], [0.29 + i * 0.026, 0.01]], 0.001, dark, 1, s * 0.0246));
            plate([[-0.12, 0.03], [-0.42, 0.036], [-0.42, -0.012], [-0.3, -0.012], [-0.12, -0.012]], 0.036, olive); plate([[-0.3, -0.01], [-0.42, -0.01], [-0.42, -0.1], [-0.37, -0.1]], 0.036, olive); plate([[-0.1, -0.084], [-0.38, -0.098], [-0.38, -0.076], [-0.09, -0.066]], 0.03, olive); plate([[-0.42, 0.036], [-0.438, 0.034], [-0.438, -0.1], [-0.42, -0.1]], 0.038, black); bar(slab(0.02, 0.034, 0.05, 0.007), -0.36, -0.19, dark);
            plate([[-0.085, 0.006], [-0.032, 0.006], [-0.05, -0.09], [-0.106, -0.09]], 0.031, dark); plate([[0.022, -0.018], [0.098, -0.018], [0.098, -0.072], [0.026, -0.066]], 0.026, '#26272C');
            [-1, 1].forEach(s => rod([s * 0.013, 0.41, -0.024], [s * 0.017, 0.2, -0.034], 0.0052, 0.0052, '#2C2D33', 2, 8)); scope(-0.2, 0.098, 1);
            // The bolt: its handle down at rest, up and in the hand when worked.
            const h = work ? [[0.019, -0.062, 0.04], [0.047, -0.07, 0.053], [0.053, -0.072, 0.056]] : [[0.019, -0.062, 0.036], [0.043, -0.074, 0.016], [0.048, -0.077, 0.011]]; rod(h[0], h[1], 0.0048, 0.0048, '#8A8D96', 5, 10); rod(h[1], h[2], 0.0098, 0.0098, '#1D1E22', 4, 12); rod([0, -0.13, 0.038], [0, -0.155, 0.038], 0.0125, 0.011, '#8A8D96', 5, 14);
        } else if (lynx) {
            const tan = '#A2906A', dark = '#7F7050';
            // The whole barrel slides home into the shroud with each shot.
            rod([0, 0.18, 0.022], [0, 0.74, 0.022], 0.0155, 0.0142, '#3A3C42', 5, 16); bar([[-0.03, 0.006], [-0.02, -0.004], [0.02, -0.004], [0.03, 0.006], [0.03, 0.038], [0.02, 0.048], [-0.02, 0.048], [-0.03, 0.038]], 0.735, 0.855, '#2C2D33', 5); [0.757, 0.789, 0.821].forEach(y => [-1, 1].forEach(s => plate([[y - 0.009, 0.01], [y + 0.007, 0.01], [y + 0.012, 0.034], [y - 0.004, 0.034]], 0.002, '#060608', 4, s * 0.0302))); rod([0, 0.854, 0.022], [0, 0.8585, 0.022], 0.0085, 0.0085, '#050506', 4);
            bar(slab(0.027, -0.022, 0.06, 0.011), -0.43, 0.1, tan); bar(slab(0.0285, -0.014, 0.054, 0.011), 0.1, 0.38, dark); for (let i = 0; i < 4; i++) [-1, 1].forEach(s => plate([[0.135 + i * 0.056, 0.008], [0.168 + i * 0.056, 0.008], [0.176 + i * 0.056, 0.032], [0.143 + i * 0.056, 0.032]], 0.001, '#14130F', 1, s * 0.0286));
            bar(slab(0.0125, 0.058, 0.07, 0.002), -0.2, 0.34, black); plate([[-0.42, 0.058], [-0.23, 0.058], [-0.245, 0.074], [-0.41, 0.074]], 0.038, black); plate([[-0.43, 0.06], [-0.455, 0.056], [-0.455, -0.07], [-0.43, -0.074]], 0.046, black); plate([[-0.43, -0.018], [-0.43, -0.074], [-0.37, -0.066], [-0.33, -0.018]], 0.042, tan);
            plate([[-0.245, -0.02], [-0.14, -0.02], [-0.13, -0.122], [-0.238, -0.13]], 0.038, '#26272C'); plate([[-0.24, 0.022], [-0.15, 0.022], [-0.15, 0.046], [-0.24, 0.046]], 0.001, '#0A0A0C', 1, 0.0272); plate([[-0.085, 0.004], [-0.03, 0.004], [-0.048, -0.09], [-0.104, -0.09]], 0.031, black);
            chain([[0, 0.24, 0.058], [0, 0.25, 0.1], [0, 0.35, 0.1], [0, 0.365, 0.05]], 0.0062, black); [-1, 1].forEach(s => rod([s * 0.021, 0.36, -0.016], [s * 0.025, 0.14, -0.03], 0.0062, 0.0062, '#2C2D33', 2, 8)); scope(-0.2, 0.112, 1.12);
        } else if (!smg) {
            bar(slab(0.0128, 0.023, 0.053, 0.0045), -0.088, 0.102, steel, 5); bar(slab(0.0118, 0.004, 0.0235, 0.002), -0.074, 0.088, black);
            for (let i = 0; i < 6; i++) [-1, 1].forEach(s => plate([[-0.082 + i * 0.0052, 0.026], [-0.0795 + i * 0.0052, 0.026], [-0.0795 + i * 0.0052, 0.048], [-0.082 + i * 0.0052, 0.048]], 0.0008, black, 4, s * 0.0131));
            plate([[0.002, 0.039], [0.034, 0.039], [0.034, 0.0505], [0.002, 0.0505]], 0.001, '#0C0C0E', 4, 0.0128); rod([0, 0.04, 0.038], [0, 0.104, 0.038], 0.0068, 0.0068, '#6A6D76', 2); rod([0, 0.1035, 0.038], [0, 0.1095, 0.038], 0.0046, 0.0046, '#050506');
            plate([[-0.079, 0.012], [-0.03, 0.012], [-0.045, -0.086], [-0.1, -0.086]], 0.0265, black); plate([[-0.103, -0.085], [-0.042, -0.085], [-0.044, -0.094], [-0.104, -0.094]], 0.029, '#2C2D33');
            bar([[-0.0022, 0.0525], [0.0022, 0.0525], [0.0022, 0.0595], [-0.0022, 0.0595]], 0.088, 0.094, black, 4); rod([0, 0.0872, 0.0572], [0, 0.0876, 0.0572], 0.0013, 0.0013, '#7CFFB0', 6, 6);
            [-1, 1].forEach(s => { bar([[s * 0.0036, 0.0525], [s * 0.0092, 0.0525], [s * 0.0092, 0.0598], [s * 0.0036, 0.0598]], -0.082, -0.074, black, 4); rod([s * 0.0062, -0.0828, 0.0566], [s * 0.0062, -0.0824, 0.0566], 0.0011, 0.0011, '#7CFFB0', 6, 6); });
        } else {
            bar(slab(0.019, 0.004, 0.05, 0.007), -0.15, 0.12, steel, 2); bar(slab(0.016, 0.012, 0.044, 0.006), 0.12, 0.2, black); rod([0, 0.2, 0.029], [0, 0.262, 0.029], 0.0085, 0.0085, '#34363C', 2); rod([0, 0.261, 0.029], [0, 0.268, 0.029], 0.0058, 0.0058, '#050506');
            for (let i = 0; i < 4; i++) [-1, 1].forEach(s => plate([[0.128 + i * 0.017, 0.02], [0.138 + i * 0.017, 0.02], [0.138 + i * 0.017, 0.036], [0.128 + i * 0.017, 0.036]], 0.001, '#0C0C0E', 1, s * 0.0163));
            plate([[-0.085, 0.006], [-0.035, 0.006], [-0.05, -0.088], [-0.102, -0.088]], 0.028, black); plate([[0.03, 0.006], [0.064, 0.006], [0.074, -0.13], [0.042, -0.134]], 0.02, '#26272C'); plate([[-0.15, 0.044], [-0.15, 0.006], [-0.26, -0.03], [-0.27, 0.044]], 0.018, black);
            bar([[-0.011, 0.05], [0.011, 0.05], [0.011, 0.055], [-0.011, 0.055]], -0.06, 0.01, black);
            [-1, 1].forEach(s => bar([[s * 0.0125, 0.054], [s * 0.0155, 0.054], [s * 0.0155, 0.086], [s * 0.0125, 0.086]], -0.03, 0, black)); bar([[-0.0155, 0.086], [0.0155, 0.086], [0.0155, 0.089], [-0.0155, 0.089]], -0.03, 0, black); rod([0, -0.0152, 0.07], [0, -0.0148, 0.07], 0.0012, 0.0012, '#FF3B4E', 3, 6);
        }
        chain([[0, -0.028, 0.006], [0, -0.03, -0.022], [0, 0.012, -0.026], [0, 0.024, -0.006], [0, 0.024, 0.006]], 0.0032, black); chain([[0, -0.006, 0.006], [0, -0.01, -0.016]], 0.0026, '#3A3B42');
        // Gloves: the right hand round the grip, a finger on the trigger; the left cupped under it, or on the fore-end.
        if (work) {
            rod([0.066, -0.104, 0.05], [0.074, -0.096, 0.0], 0.0205, 0.0215, glove, 4, 14); for (let i = 0; i < 4; i++) { const z = 0.062 - i * 0.0175; chain([[0.071, -0.084, z], [0.06, -0.054, z + 0.002], [0.042, -0.058, z + 0.002]], 0.0094, glove, 4); }
            chain([[0.058, -0.106, 0.066], [0.046, -0.092, 0.07], [0.04, -0.078, 0.066]], 0.0096, glove, 4); arm([0.072, -0.108, 0.01], [0.082, -0.128, -0.018], [0.17, -0.22, -0.4], 4);
        } else {
        rod([0.011, -0.09, -0.004], [0.017, -0.083, -0.062], 0.0205, 0.0215, glove, 1, 14); rod([0.024, -0.07, -0.006], [0.026, -0.066, -0.066], 0.0125, 0.012, glove, 1, 12);
        for (let i = 0; i < 3; i++) { const z = -0.026 - i * 0.0185, y = -0.004 * i; chain([[0.027, -0.064 + y, z], [0.0225, -0.034 + y, z + 0.001], [0.004, -0.02 + y, z + 0.001]], 0.0094, glove); }
        chain([[0.024, -0.068, 0.0], [0.0185, -0.034, 0.005], [0.0165, -0.008, 0.002], [0.006, 0.0, -0.008]], 0.0086, glove); chain([[-0.006, -0.094, 0.004], [-0.0195, -0.068, 0.012], [-0.0195, -0.03, 0.0135]], 0.0096, glove);
        arm([0.018, -0.094, -0.042], [0.027, -0.109, -0.062], [0.12, -0.17, -0.42]);
        }
        if (one) return out;
        if (smg || bolt || lynx) {
            // How far out, how much wider, how much lower than on the SMG.
            const [f, k, d] = smg ? [0, 1, 0] : bolt ? [0.13, 1.28, 0.026] : [0.08, 1.45, 0.02], P = (x, y, z) => [x * k, y + f, z - d];
            for (let i = 0; i < 4; i++) { const y = 0.112 + i * 0.0195; chain([P(-0.027, y - 0.004, 0.004), P(-0.014, y, -0.0095), P(0.01, y + 0.002, -0.009), P(0.0225, y + 0.003, 0.01)], 0.0094, glove); }
            chain([P(-0.026, 0.094, 0.01), P(-0.0245, 0.125, 0.028), P(-0.021, 0.155, 0.036)], 0.0094, glove); rod(P(-0.022, 0.1, -0.006), P(-0.02, 0.165, -0.012), 0.0165, 0.015, glove, 1, 14); arm(P(-0.026, 0.09, -0.016), P(-0.04, 0.068, -0.05), P(-0.16, -0.03, -0.42));
        } else {
            rod([-0.029, -0.06, -0.012], [-0.031, -0.054, -0.07], 0.0185, 0.0195, glove, 1, 14);
            for (let i = 0; i < 4; i++) { const z = -0.018 - i * 0.0185, y = -0.004 * i; chain([[-0.032, -0.04 + y, z], [-0.021, -0.012 + y, z], [0.004, -0.004 + y, z], [0.0235, -0.018 + y, z]], 0.0094, glove); }
            chain([[-0.03, -0.056, 0.0], [-0.0245, -0.022, 0.0035], [-0.0185, 0.01, 0.0055]], 0.0094, glove); arm([-0.034, -0.068, -0.05], [-0.046, -0.086, -0.07], [-0.15, -0.15, -0.42]);
        }
        return out;
    }
