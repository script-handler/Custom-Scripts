    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE HALL (3D, on pool-gpu.js)
    // ═══════════════════════════════════════════════════════════════════
    // A course as things to draw: plywood walls, barrels, crates and lamps in a dark hall, from the same solids the rules use.
    // Every face gets its own patch of one light map, which range-gl.js fills once: lamps, their shadows, dark corners.
    //   rgBuild      a world's mesh, the mesh that bakes it, its lamps and its height field
    //   rgSurfaces   what things are made of: tiles for one texture array
    //   rgBoards     the dummies, painted; rgSigns the floor's marks and the hall's neon
    //   rgGunMesh    the gun in your hands
    // Materials: [r, g, b, tile (+16: it glows)], in RG_MAT's order.
    const RG_MAT = [['#A8A29A', 0], ['#E6C592', 1], ['#8E7F86', 2], ['#C2452F', 4], ['#2F6F9E', 4], ['#D9A566', 3], ['#B98F5C', 1], ['#3A3740', 4], ['#FFE9C4', 16], ['#FF4F9A', 16], ['#35D6FF', 16], ['#2C2A2E', 4], ['#E8B62C', 4], ['#4E8F5E', 4]];
    const RG_ATLAS = 1024, RG_EDGE = 2.5, RG_LAMP = 3.9;

    function rgBuild(w) {
        const faces = [], T = RG_EDGE, x0 = -T, x1 = w.W + T, y0 = -T, y1 = w.H + T, long = w.H > 100, K = long ? 0.66 : 1, add = (a, b, k) => a.map((v, i) => v + b[i] * k), len = a => Math.hypot(a[0], a[1], a[2]);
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
        const wide = w.W > 15, cols = Math.max(1, Math.round(w.W / (wide ? 7.8 : 6.4)));
        if (w.lamps) w.lamps.forEach(([x, y]) => lamps.push([x, y, RG_LAMP])); else for (let y = 2.8; y < w.H; y += wide ? 7 : 5.4) for (let i = 0, x; (x = w.W / cols * (i + 0.5)) < w.W; i++) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1.2], [0, -1.2]]) if (open(x + a, y + b)) { lamps.push([x + a, y + b, RG_LAMP]); break; }
        lamps.length = Math.min(lamps.length, RGL_LAMPS);
        lamps.forEach(([x, y, z]) => { round(x, y, [[0.33, z], [0.3, z + 0.1], [0.17, z + 0.2], [0.05, z + 0.24], [0.04, z + 0.34]], 12, 11, 3); round(x, y, [[0.3, z + 0.015], [0.001, z - 0.03]], 12, 8, 1); box(x - 0.01, x + 0.01, y - 0.01, y + 0.01, z + 0.34, RG_ROOF, 11, 11, false, 1); });

        const { out, bake, floor, used } = rgPatches(faces.map(f => Object.assign(f, { at: (a, b) => add(add(f.o, f.u, a), f.v, b), uv: (a, b) => [a * f.t[0], b * f.t[1]] })), x1 - x0, y1 - y0);
        // Two maps from above in one, 8 a metre: how high things stand, for the bake's shadows (0–255 for 0–4 m), and the lamps as
        // a dull floor mirrors them.
        const gw = Math.ceil((x1 - x0) * 8), gh = Math.ceil((y1 - y0) * 8), grid = new Uint8Array(gw * gh * 2);
        w.solids.forEach(s => { for (let j = Math.floor((s.y0 - y0) * 8 + 0.3); j < (s.y1 - y0) * 8 - 0.3; j++) for (let i = Math.floor((s.x0 - x0) * 8 + 0.3); i < (s.x1 - x0) * 8 - 0.3; i++) grid[(j * gw + i) * 2] = Math.max(grid[(j * gw + i) * 2], Math.min(255, s.h / 4 * 255)); });
        lamps.forEach(l => { const X = (l[0] - x0) * 8, Y = (l[1] - y0) * 8; for (let j = Math.max(0, Math.floor(Y - 14)); j < Math.min(gh, Y + 14); j++) for (let i = Math.max(0, Math.floor(X - 14)); i < Math.min(gw, X + 14); i++) { const k = (j * gw + i) * 2 + 1; grid[k] = Math.min(255, grid[k] + 255 * Math.exp(-((i + 0.5 - X) ** 2 + (j + 0.5 - Y) ** 2) / 64 * 1.6)); } });
        // near, reach: what the picture's depth spans; haze: how thick the air is; strong: its lamps, further apart in a wide hall.
        return { out, bake, lamps, floor, grid, gw, gh, box: [x0, y0, x1 - x0, y1 - y0], used, near: long ? 0.25 : 0.05, reach: long ? w.H + 20 : 90, haze: long ? 0.0045 : wide ? 0.0095 : 0.013, strong: wide ? 1.35 : 1 };
    }

    // Patches of light map for flat pieces, tallest first on shelves; the drawn corners sit on texel middles, the baked quad covers them all. A piece: at(a, b)
    // its place, uv(a, b) its picture's, n where it faces, m what of, w × h its texels. The first is the floor, sizeX × sizeY metres.
    function rgPatches(faces, sizeX, sizeY) {
        const N = RG_ATLAS, out = [], bake = []; let sx = 0, sy = 0, sh = 0, floor = null;
        faces.slice().sort((a, b) => b.h - a.h).forEach(f => { if (sx + f.w > N) { sx = 0; sy += sh; sh = 0; } f.x = sx; f.y = sy; sx += f.w; sh = Math.max(sh, f.h); });
        if (sy + sh > N) console.warn('Range: the light map is full', sy + sh);
        faces.forEach((f, i) => {
            const ea = 0.5 / (f.w - 1), eb = 0.5 / (f.h - 1);
            [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]].forEach(([a, b]) => {
                const n = f.n.call ? f.n(a, b) : f.n; out.push(...f.at(a, b), ...n, f.m, (f.x + 0.5 + a * (f.w - 1)) / N, (f.y + 0.5 + b * (f.h - 1)) / N, ...f.uv(a, b));
                bake.push(...f.at(a ? 1 + ea : -ea, b ? 1 + eb : -eb), ...n, f.m, (f.x + a * f.w) / N, (f.y + b * f.h) / N);
            });
            if (!i) floor = [(f.x + 0.5) / N, (f.y + 0.5) / N, (f.w - 1) / N / sizeX, (f.h - 1) / N / sizeY];
        });
        return { out, bake, floor, used: sy + sh };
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
    // The dummies, painted on their poses (RG_DUMMY): faceted and lit from the upper left like an arcade's figures, on wood cut to shape. 0.9 × 1.8 m each, its zero 0.6 m up.
    // Clothes: [top, sleeves, trousers, shoes, gloves or skin].
    const RG_CLOTHES = { ninja: ['#23242B', '#23242B', '#1D1E25', '#121317', '#C98A55'], navy: ['#3A4152', '#3A4152', '#2D3342', '#15161B', '#C98A55'], mask: ['#D9B63A', '#24221F', '#3F67A6', '#3A2A1E', '#D9A273'], red: ['#C9C2B0', '#8E2722', '#6B6A4A', '#221C18', '#D9A273'], suit: ['#2C86A8', '#2C86A8', '#2A7FA0', '#15161B', '#E2AE84'] };
    function rgBoards(mk) {
        const W = 512, H = 1024, k = W / 0.9;
        return RG_DUMMY.map(D => {
            const cv = mk(W, H), c = cv.getContext('2d'), [hx, hy, hr] = D.head, B = D.body, [top, sleeve, legs, shoe, skin] = RG_CLOTHES[D.look], ninja = D.look === 'ninja' || D.look === 'navy', suit = D.look === 'suit'; c.translate(W / 2, H - 0.6 * k); c.scale(k, -k); c.lineJoin = c.lineCap = 'round';
            const tone = (hex, f) => 'rgb(' + [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f); }) + ')';
            // A round length, g wider than it is; shaded across.
            const path = ([x, y, X, Y, p, q], g = 0) => { const d = Math.hypot(X - x, Y - y), t = Math.atan2(Y - y, X - x), f = Math.acos(Math.max(-1, Math.min(1, (p - q) / (d || 1)))); c.beginPath(); c.arc(x, y, p + g, t + f, t - f + 6.2832); c.arc(X, Y, q + g, t - f, t + f); c.closePath(); };
            const limb = (l, ink, hi = 1.22, lo = 0.42) => { const [x, y, X, Y, p, q] = l, d = Math.hypot(X - x, Y - y) || 1; let n = [-(Y - y) / d, (X - x) / d]; if (n[0] * -0.8 + n[1] * 0.6 < 0) n = n.map(v => -v); const r = Math.max(p, q), g = c.createLinearGradient(x + n[0] * r, y + n[1] * r, x - n[0] * r, y - n[1] * r); [[0.05, 0.86], [0.17, 0.86], [0.19, hi], [0.40, hi * 0.96], [0.42, 0.92], [0.62, 0.84], [0.64, 0.64], [0.82, 0.58], [0.84, lo]].forEach(([s, f]) => g.addColorStop(s, tone(ink, f))); path(l); c.fillStyle = g; c.fill(); };
            const shape = (ink, ...p) => { c.fillStyle = ink; c.beginPath(); p.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); c.fill(); }, line = (ink, w, ...p) => { c.strokeStyle = ink; c.lineWidth = w; c.beginPath(); p.forEach(([x, y]) => c.lineTo(x, y)); c.stroke(); }, blob = (ink, x, y, a, b = a, r = 0) => { c.fillStyle = ink; c.beginPath(); c.ellipse(x, y, a, b, r, 0, 7); c.fill(); };
            const ball = (ink, x, y, a, b = a, hi = 1.25, lo = 0.5) => { const g = c.createRadialGradient(x - a * 0.4, y + b * 0.4, 0, x, y, Math.max(a, b) * 1.15); g.addColorStop(0, tone(ink, hi)); g.addColorStop(0.55, tone(ink, 0.95)); g.addColorStop(1, tone(ink, lo)); blob(g, x, y, a, b); };
            const all = B.concat([[hx, hy, hx, hy + 1e-3, hr, hr]]), n = B.length, L = B.slice(n - 6), arms = B.slice(4, n - 6);
            // The wood he is cut from: its foot, its edge, a pale rim.
            c.fillStyle = '#7C5A35'; c.fillRect((suit ? 0.05 : 0) - 0.3, -0.6, 0.6, 0.055); [['#2A1D16', RG_BACK + 0.004], ['#EBDCBE', RG_BACK - 0.006]].forEach(([ink, g]) => all.forEach(l => { path(l, g); c.fillStyle = ink; c.fill(); }));
            // Legs, shoes; folds at the knees.
            [2, 5].forEach(i => { const s = L[i]; limb([s[0], s[1] + 0.03, s[2], s[3], s[4], s[5]], shoe, 1.3, 0.4); }); [1, 0, 4, 3].forEach(i => limb(L[i], legs)); [0, 3].forEach(i => { const [, , x, y, , r] = L[i]; line(tone(legs, 0.45), 0.006, [x - r * 0.8, y + 0.02], [x + r * 0.3, y - 0.012]); line(tone(legs, 0.5), 0.005, [x - r * 0.4, y - 0.03], [x + r * 0.7, y - 0.05]); });
            // The body, the neck.
            limb(B[0], ninja ? top : skin, 1.05, 0.5); limb(B[1], top, 1.25, 0.5); limb(B[2], top, 1.18, 0.4); if (!suit) limb(B[3], legs);
            const [cx, cy] = [B[2][0], B[2][1]], wy = B[2][3], bx = B[2][2];
            if (ninja) { shape('rgba(0,0,0,.35)', [cx - 0.02, cy + 0.14], [cx + 0.09, cy - 0.02], [cx + 0.05, wy], [cx - 0.02, wy]); line(tone(top, 1.3), 0.007, [cx - 0.1, cy + 0.12], [cx + 0.05, cy - 0.12]); line(tone(top, 1.3), 0.007, [cx + 0.1, cy + 0.12], [cx + 0.01, cy - 0.02]); c.fillStyle = D.look === 'navy' ? '#A3282C' : '#0E0E12'; c.fillRect(bx - 0.135, wy - 0.05, 0.27, 0.05); shape(c.fillStyle, [bx + 0.03, wy - 0.03], [bx + 0.09, wy - 0.2], [bx + 0.05, wy - 0.2], [bx, wy - 0.03]); }
            else if (suit) {
                // Shirt, tie, lapels, a button.
                shape('#EDEBE6', [-0.055, 0.735], [0.055, 0.735], [0.012, 0.43], [0, 0.42]); shape('#17171C', [-0.017, 0.72], [0.017, 0.72], [0.022, 0.5], [0.004, 0.45], [-0.012, 0.5]); line('#6E7078', 0.005, [-0.014, 0.66], [0.018, 0.62]); line('#6E7078', 0.005, [-0.012, 0.58], [0.02, 0.54]);
                [-1, 1].forEach(s => { shape(tone(top, s < 0 ? 1.3 : 0.72), [s * 0.05, 0.745], [s * 0.105, 0.68], [s * 0.075, 0.62], [s * 0.095, 0.6], [0.005, 0.42]); line(tone(top, 0.4), 0.004, [s * 0.105, 0.68], [s * 0.075, 0.62], [s * 0.095, 0.6], [0.005, 0.42]); line(tone(top, 0.45), 0.006, [s * 0.07, 0.36], [s * 0.14, 0.345]); }); line(tone(top, 0.45), 0.005, [0.005, 0.42], [0.012, 0.26], [0.0, 0.14]); blob('#101014', 0.012, 0.39, 0.009); [[-0.162, -0.09, 0.95], [-0.09, 0.01, 1.12], [0.01, 0.1, 0.84], [0.1, 0.184, 0.52]].forEach(([a, b, f]) => shape(tone(top, f), [a * 0.86, 0.33], [b * 0.86 + 0.002, 0.33], [b + 0.002, 0.13], [a, 0.13])); shape(tone(legs, 0.3), [-0.02, 0.13], [0.04, 0.13], [0.012, 0.2]); line(tone(top, 0.4), 0.005, [0.008, 0.4], [0.012, 0.2]);
            } else {
                // An open jacket over a shirt, a harness, a belt.
                const j = sleeve; [-1, 1].forEach(s => { const g = c.createLinearGradient(cx + s * 0.05, 0, cx + s * 0.19, 0); g.addColorStop(0, tone(j, 1.35)); g.addColorStop(0.35, tone(j, 1)); g.addColorStop(1, tone(j, 0.45)); shape(g, [cx + s * 0.05, cy + 0.13], [cx + s * 0.13, cy + 0.125], [cx + s * 0.185, cy], [bx + s * 0.14, wy - 0.05], [bx + s * 0.065, wy - 0.05], [cx + s * 0.075, cy - 0.05]); line(tone(j, 1.6), 0.005, [cx + s * 0.05, cy + 0.12], [cx + s * 0.075, cy - 0.05], [bx + s * 0.065, wy - 0.05]); });
                line(tone(top, 0.5), 0.006, [cx - 0.05, cy - 0.09], [cx + 0.03, cy - 0.12]); line(tone(top, 0.5), 0.006, [cx + 0.05, cy - 0.17], [cx - 0.02, cy - 0.21]); c.fillStyle = '#5A3A22'; c.fillRect(bx - 0.135, wy - 0.075, 0.27, 0.036); c.fillStyle = '#D8C27A'; c.fillRect(bx - 0.018, wy - 0.077, 0.04, 0.04);
            }
            // The head.
            if (ninja) {
                ball(top, hx, hy, hr * 0.94, hr); shape(skin, [hx - 0.078, hy + 0.034], [hx + 0.078, hy + 0.034], [hx + 0.07, hy - 0.018], [hx, hy - 0.03], [hx - 0.07, hy - 0.018]); shape('rgba(60,24,10,.45)', [hx - 0.078, hy + 0.034], [hx + 0.078, hy + 0.034], [hx + 0.075, hy + 0.018], [hx, hy + 0.01], [hx - 0.075, hy + 0.018]);
                [-1, 1].forEach(s => { blob('#F4EFE6', hx + s * 0.034, hy + 0.003, 0.017, 0.009); blob('#0C0A0A', hx + s * 0.032, hy + 0.003, 0.008); line('#1A0F0A', 0.009, [hx + s * 0.056, hy + 0.025], [hx + s * 0.013, hy + 0.012]); }); line(tone(top, 1.35), 0.006, [hx - 0.06, hy - 0.05], [hx, hy - 0.066], [hx + 0.06, hy - 0.05]); if (D.look === 'navy') { shape('#A3282C', [hx - 0.105, hy + 0.066], [hx + 0.105, hy + 0.066], [hx + 0.108, hy + 0.036], [hx - 0.108, hy + 0.036]); shape('#7E1C20', [hx + 0.1, hy + 0.05], [hx + 0.13, hy + 0.0], [hx + 0.115, hy - 0.05], [hx + 0.095, hy + 0.03]); }
            } else {
                const hair = suit ? '#C79A45' : D.look === 'mask' ? '#C8622A' : '#2A211C', K = hr / 0.115, P = (a, b) => [hx + a * K, hy + b * K]; ball(skin, hx, hy - 0.006, hr * 0.8, hr * 0.98, 1.15, 0.62); [-1, 1].forEach(s => blob(tone(skin, s < 0 ? 0.95 : 0.7), ...P(s * 0.092, -0.008), 0.013 * K, 0.022 * K));
                shape(hair, P(-0.096, 0.02), P(-0.1, 0.07), P(-0.075, 0.108), P(-0.045, 0.112), P(-0.02, 0.124), P(0.02, 0.116), P(0.05, 0.12), P(0.085, 0.095), P(0.1, 0.06), P(0.094, 0.02), P(0.078, 0.052), P(0.03, 0.062), P(-0.01, 0.054), P(-0.05, 0.066), P(-0.08, 0.05)); [-0.06, -0.02, 0.025, 0.06].forEach(a => line(tone(hair, 1.35), 0.006, P(a, 0.068), P(a - 0.012, 0.106)));
                if (suit) {
                    // Afraid: brows up in the middle, the mouth open.
                    [-1, 1].forEach(s => { blob('#FAF6EE', ...P(s * 0.036, 0.012), 0.017 * K, 0.0115 * K); blob('#23303A', ...P(s * 0.034, 0.011), 0.0075 * K); line('#8A6224', 0.007, P(s * 0.06, 0.032), P(s * 0.018, 0.045)); }); line(tone(skin, 0.6), 0.006, P(0.004, 0.005), P(0.012, -0.025), P(-0.004, -0.029)); blob('#5A1F1A', ...P(0, -0.058), 0.021 * K, 0.0125 * K); c.fillStyle = '#F0E8DC'; c.fillRect(hx - 0.013 * K, hy - 0.053 * K, 0.026 * K, 0.006 * K);
                } else {
                    // Goggles and the mask's snout with its filter, straps round the head.
                    const G = '#3E4A40'; line('#1B1D1B', 0.017, P(-0.095, 0.018), P(0.095, 0.018)); shape(G, P(-0.076, 0.044), P(0.076, 0.044), P(0.086, -0.006), P(0.062, -0.075), P(0.022, -0.102), P(-0.022, -0.102), P(-0.062, -0.075), P(-0.086, -0.006)); shape(tone(G, 1.25), P(-0.076, 0.044), P(-0.01, 0.044), P(-0.014, -0.02), P(-0.055, -0.07), P(-0.086, -0.006)); [-1, 1].forEach(s => { blob('#14181A', ...P(s * 0.038, 0.012), 0.032 * K, 0.026 * K); ball(D.look === 'mask' ? '#7FA58E' : '#B9853C', hx + s * 0.038 * K, hy + 0.012 * K, 0.025 * K, 0.02 * K, 1.6, 0.35); }); ball('#23272A', hx, hy - 0.062 * K, 0.034 * K, 0.031 * K, 1.5, 0.5); blob('#0E1011', hx, hy - 0.062 * K, 0.021 * K, 0.019 * K); [-0.01, 0, 0.01].forEach(a => line('#4A5256', 0.003, P(a - 0.0001, -0.049), P(a, -0.076)));
                }
            }
            // The arms over all that; the hands; what is in them.
            const glove = (x, y, r) => ball(skin, x, y, r, r * 0.95, 1.2, 0.55);
            if (suit) {
                [0, 3].forEach(i => { limb(arms[i], sleeve); limb(arms[i + 1], sleeve, 1.3, 0.45); const [x, y, X, Y] = arms[i + 2], s = i ? 1 : -1; c.fillStyle = '#EDEBE6'; c.fillRect(x - 0.04, y - 0.045, 0.08, 0.016); ball(skin, x, y + 0.018, 0.034, 0.04, 1.2, 0.7); [-0.024, -0.008, 0.008, 0.024].forEach((a, j) => limb([x + a, y + 0.045, X + a * 1.35, Y + [0.008, 0.022, 0.018, 0.0][s < 0 ? j : 3 - j], 0.0088, 0.0076], skin, 1.2, 0.7)); limb([x - s * 0.026, y + 0.01, x - s * 0.052, y + 0.048, 0.0095, 0.008], skin, 1.2, 0.7); line(tone(skin, 0.7), 0.004, [x - 0.02, y + 0.022], [x + 0.02, y + 0.03]); });
            } else if (D.body.length === RG_POSE.aim.body.length) {
                // Both hands on a pistol that looks at you.
                [0, 2].forEach(i => { limb(arms[i], sleeve, 1.35, 0.45); limb(arms[i + 1], sleeve, 1.5, 0.5); }); glove(-0.032, 0.705, 0.042); glove(0.034, 0.7, 0.044); [-0.018, 0, 0.018].forEach(a => line(tone(skin, 0.5), 0.005, [-0.055, 0.703 + a], [0.055, 0.699 + a])); shape('#15161A', [-0.024, 0.795], [0.024, 0.795], [0.026, 0.715], [-0.026, 0.715]); shape('#3A3C44', [-0.024, 0.795], [0.024, 0.795], [0.02, 0.783], [-0.02, 0.783]); blob('#5A5D66', 0, 0.76, 0.0155); blob('#030304', 0, 0.76, 0.0105);
            } else {
                // A machine pistol held up by his shoulder, the other arm across.
                limb(arms[0], sleeve, 1.45, 0.45); const g = arms[4]; limb(arms[2], sleeve, 1.45, 0.45); shape('#1A1B1F', [0.165, 0.79], [0.255, 0.775], [0.265, 0.93], [0.18, 0.945]); shape('#34363D', [0.165, 0.79], [0.19, 0.786], [0.205, 0.94], [0.18, 0.945]); line('#1A1B1F', 0.022, [0.225, 0.93], [g[2], g[3]]); line('#4A4D55', 0.006, [0.219, 0.93], [g[2] - 0.006, g[3]]); line('#101114', 0.03, [0.19, 0.86], [0.13, 0.84]); limb(arms[3], sleeve, 1.45, 0.5); glove(0.203, 0.775, 0.046); [-0.018, 0, 0.018].forEach(a => line(tone(skin, 0.5), 0.005, [0.165, 0.772 + a], [0.238, 0.778 + a])); limb(arms[1], sleeve, 1.45, 0.5); glove(0.035, 0.562, 0.043); [-0.015, 0.002, 0.018].forEach(a => line(tone(skin, 0.5), 0.005, [0.03, 0.56 + a], [0.074, 0.565 + a]));
            }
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
        at(10, () => { c.fillStyle = '#F4EBD8'; c.fillRect(6, 6, q - 12, q - 12); c.fillStyle = '#1D1A20'; c.fillRect(6, 6, q - 12, 54); c.textAlign = 'left'; const t = (s, y, k, z) => { c.fillStyle = k; c.font = '700 ' + z + "px 'Bahnschrift', 'Arial Narrow', sans-serif"; c.fillText(s, 20, y); }; t('HOUSE RULES', 36, '#F4EBD8', 32); t('HEAD', 90, '#1D1A20', 30); t('LEFT UP', 134, '#1D1A20', 30); t('BLUE', 178, '#1F6FA8', 30); c.textAlign = 'right'; [['−0.5 s', 90, '#1F7A45'], ['+3 s', 134, '#B5322C'], ['+5 s', 178, '#B5322C']].forEach(([s, y, k]) => { c.fillStyle = k; c.fillText(s, q - 20, y); }); c.textAlign = 'left'; t('Blue suit, hands up: let him be', 222, '#5A5148', 16); });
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

    // ── Your arms, and what is in them ────────────────────────────────
    // A mesh is 7 numbers a corner: place, normal (× 1, metal 2, glowing 3), colour; beside it (.more) 4: where on its cloth (cm), stuff + 32 × part + 256 × how far it goes with the forearm (of 32), how open to
    // the light (+ 2 on a worn edge). .all, .at: the same for the graphics chip. .load, .clear: corners before the arm that loads, before the glass. .mid: what each part turns about; .limbs: the arms, their wrists.
    // Parts: 0 the gun, 1 slide or bolt, 2 magazine, 3 the left arm as it holds, 4 the arm that loads, 5 the right arm, 6 pump or bolt handle, 7 a round in the fingers.
    const RG_STUFF = { poly: 0, steel: 1, knit: 2, hide: 3, guard: 4, camo: 5, web: 6, glow: 7, glass: 8, dark: 9, dial: 10, paint: 11, wood: 12, grain: 13, rubber: 14 };
    const rgAdd = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], rgDot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], rgTurn = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], rgOne = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    // A rounded oblong.
    rgClay.round = (y0, y1, z0, z1, r, k = 3) => [[y1 - r, z1 - r], [y0 + r, z1 - r], [y0 + r, z0 + r], [y1 - r, z0 + r]].flatMap(([a, b], q) => Array.from({ length: k + 1 }, (_, i) => { const t = (q + i / k) * 1.5708; return [a + r * Math.cos(t), b + r * Math.sin(t)]; }));
    function rgClay() {
        let v = new Float32Array(7 * 24000), m = new Float32Array(4 * 24000), w = new Float32Array(3 * 24000), n = 0; const late = [];
        const S = RG_STUFF, num = h => (typeof h === 'number' ? h : parseInt(h.slice(1), 16)), C = { part: 0, mid: [], limbs: [], ink: 0, stuff: 0 };
        const put = (p, q, x, y, e = 0) => {
            if (n * 7 === v.length) [v, m, w] = [v, m, w].map(a => { const b = new Float32Array(a.length * 2); b.set(a); return b; });
            const g = C.stuff === S.steel ? 2 : C.stuff === S.glow || C.stuff === S.dial ? 3 : 1, i = n * 7, j = n++ * 4;
            v[i] = p[0]; v[i + 1] = p[1]; v[i + 2] = p[2]; v[i + 3] = q[0] * g; v[i + 4] = q[1] * g; v[i + 5] = q[2] * g; v[i + 6] = C.ink; m[j] = x; m[j + 1] = y; m[j + 2] = C.stuff + 32 * C.part; m[j + 3] = 1 + e; w.set(p, i / 7 * 3);
        };
        // On a flat face the cloth lies as the face does.
        const flat = (p, q, e) => { const x = Math.abs(q[0]) > 0.7, z = Math.abs(q[2]) > 0.7; put(p, q, p[x ? 1 : 0] * 100, p[x || !z ? 2 : 1] * 100, e); };
        const quad = (a, b, c, d, na, nb, nc, nd, e, U) => { if (!U) { flat(a, na, e); flat(b, nb, e); flat(c, nc, e); flat(a, na, e); flat(c, nc, e); flat(d, nd, e); return; } const [[x0, x1], [y0, y1]] = U; put(a, na, x0, y0, e); put(b, nb, x1, y0, e); put(c, nc, x1, y1, e); put(a, na, x0, y0, e); put(c, nc, x1, y1, e); put(d, nd, x0, y1, e); };
        const fan = (pts, q) => { const c = pts.reduce((s, p) => rgAdd(s, p, 1 / pts.length), [0, 0, 0]); pts.forEach((p, i) => { flat(c, q); flat(p, q); flat(pts[(i + 1) % pts.length], q); }); };
        // g: a stuff by name, or 1 plain, 2 metal, 3 glowing, + 3 if it goes with the slide.
        const use = (ink, g) => { C.ink = num(ink); C.stuff = S[typeof g === 'string' ? g : ['', 'poly', 'steel', 'glow', 'poly', 'steel', 'glow'][g || 1]]; return typeof g === 'number' && g > 3; };
        // A block: an outline run from h0 to h1, every edge taken off by b; the bevels' normals lean from face to face, so they shine as a rounded edge does.
        const block = (pts, to, h0, h1, ink, g, b, up) => {
            pts = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 1e-6; });
            const own = C.part; if (use(ink, g)) C.part = 1;
            const N = pts.length, turn = pts.reduce((s, p, i) => { const q = pts[(i + 1) % N]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1, O = [], len = i => Math.hypot(pts[(i + 1) % N][0] - pts[i][0], pts[(i + 1) % N][1] - pts[i][1]) || 1e-6;
            const nor = pts.map((p, i) => { const q = pts[(i + 1) % N], l = len(i); return [(q[1] - p[1]) / l * turn, -(q[0] - p[0]) / l * turn]; }); b = Math.min(b, Math.abs(h1 - h0) * 0.4);
            pts.forEach((p, i) => { const a = (i + N - 1) % N, la = len(a), lb = len(i), ca = Math.min(b, la * 0.36), cb = Math.min(b, lb * 0.36), pa = pts[a], pb = pts[(i + 1) % N]; O.push([[p[0] + (pa[0] - p[0]) / la * ca, p[1] + (pa[1] - p[1]) / la * ca], nor[a]], [[p[0] + (pb[0] - p[0]) / lb * cb, p[1] + (pb[1] - p[1]) / lb * cb], nor[i]]); });
            const K = O.length, L = h => O.map(o => to(o[0], h)), I = h => O.map(o => to([o[0][0] - o[1][0] * b, o[0][1] - o[1][1] * b], h)), d = h1 > h0 ? b : -b, R = [I(h0), L(h0 + d), L(h1 - d), I(h1)], side = O.map(o => up(o[1])), e0 = up(null, -1), e1 = up(null, 1);
            for (let i = 0; i < K; i++) { const j = (i + 1) % K; quad(R[1][i], R[1][j], R[2][j], R[2][i], side[i], side[j], side[j], side[i], i % 2 ? 0 : 2); if (b > 0) { quad(R[0][i], R[0][j], R[1][j], R[1][i], e0, e0, side[j], side[i], 2); quad(R[2][i], R[2][j], R[3][j], R[3][i], side[i], side[j], e1, e1, 2); } }
            fan(R[0], e0); fan(R[3], e1); C.part = own;
        };
        // A bar: an outline (x, z) from y0 to y1. A plate: an outline (y, z), w thick across.
        C.bar = (pts, y0, y1, ink, g, b = 0.0012) => block(pts, (p, h) => [p[0], h, p[1]], y0, y1, ink, g, b, (q, e) => (q ? [q[0], 0, q[1]] : [0, y1 > y0 ? e : -e, 0]));
        C.plate = (pts, w, ink, g, x = 0, b) => block(pts, (p, h) => [h, p[0], p[1]], x - w / 2, x + w / 2, ink, g, b === undefined ? Math.min(0.0012, w * 0.3) : b, (q, e) => (q ? [0, q[0], q[1]] : [e, 0, 0]));
        C.slab = (w, z0, z1, c, c0 = 0) => (c0 ? [[c0 - w, z0], [w - c0, z0], [w, z0 + c0]] : [[-w, z0], [w, z0]]).concat([[w, z1 - c], [w - c, z1], [c - w, z1], [-w, z1 - c]], c0 ? [[-w, z0 + c0]] : []);
        C.round = rgClay.round;
        // A window's frame: an outline with a hole in it, both of as many points, from y0 to y1.
        C.frame = (out, inn, y0, y1, ink, g, b = 0.0008) => {
            use(ink, g); const N = out.length, at = (p, y) => [p[0], y, p[1]], F = [0, -1, 0], B = [0, 1, 0], mv = (p, q) => [p[0] - q[0] * b, p[1] - q[2] * b], dir = (l, k) => l.map((_, i) => { const a = l[(i + N - 1) % N], c = l[(i + 1) % N]; return rgOne([(c[1] - a[1]) * k, 0, -(c[0] - a[0]) * k]); }), A = dir(out, 1), D = dir(inn, -1);
            for (let i = 0; i < N; i++) { const j = (i + 1) % N, [p, q, u, w] = [out[i], out[j], inn[i], inn[j]]; quad(at(p, y0 + b), at(q, y0 + b), at(q, y1 - b), at(p, y1 - b), A[i], A[j], A[j], A[i], 0); quad(at(u, y0 + b), at(w, y0 + b), at(w, y1 - b), at(u, y1 - b), D[i], D[j], D[j], D[i], 0);
                [[y0, y0 + b, F], [y1, y1 - b, B]].forEach(([y, z, f]) => { const P = mv(p, A[i]), Q = mv(q, A[j]), U = mv(u, D[i]), W = mv(w, D[j]); quad(at(p, z), at(q, z), at(Q, y), at(P, y), A[i], A[j], f, f, 2); quad(at(P, y), at(Q, y), at(W, y), at(U, y), f, f, f, f, 0); quad(at(u, z), at(w, z), at(W, y), at(U, y), D[i], D[j], f, f, 2); }); }
        };
        // A block whose outline changes on its way: rings of points, all of as many. Its edges are taken off by b; where two faces nearly lie in one line, across or along, it is round there. raw: ends that are not, for another piece goes on there.
        C.loft = (rows, ink, g, b = 0.0012, raw = [0, 0]) => {
            const own = C.part; if (use(ink, g)) C.part = 1; const N = rows[0].length, L = rows.length - 1, len = v => Math.hypot(...v) || 1e-6, mid = r => r.reduce((s, p) => rgAdd(s, p, 1 / N), [0, 0, 0]), M = rows.map(mid), next = (i, d = 1) => (i + d + N) % N;
            const face = r => { const m = mid(r); return rgOne(r.reduce((s, p, i) => rgAdd(s, rgTurn(rgAdd(p, m, -1), rgAdd(r[next(i)], m, -1))), [0, 0, 0])); }, way = rgAdd(M[1], M[0], -1), sign = rgDot3(face(rows[0]), way) > 0 ? 1 : -1, ends = [face(rows[0]).map(v => -v * sign), face(rows[L]).map(v => v * sign)];
            const cut = rows.map(r => r.flatMap((p, i) => [-1, 1].map(d => { const v = rgAdd(r[next(i, d)], p, -1), l = len(v); return rgAdd(p, v, Math.min(b, l * 0.36) / l); }))), inset = (r, c, e, k) => c.map((p, j) => { const i = j % 2 ? j >> 1 : next(j >> 1, -1), q = rgOne(rgTurn(rgAdd(r[next(i)], r[i], -1), e)); return rgAdd(p, q, -b * sign * k); });
            const [b0, b1] = raw.map(v => (v ? 0 : 1)), R = [inset(rows[0], cut[0], ends[0], -b0), cut[0].map(p => rgAdd(p, ends[0], -b * b0)), ...cut.slice(1, L), cut[L].map(p => rgAdd(p, ends[1], -b * b1)), inset(rows[L], cut[L], ends[1], b1)];
            const Q = R.slice(1, -2).map((r, s) => rows[0].map((_, i) => { const a = 2 * i + 1, c = (2 * i + 2) % (2 * N), up = R[s + 2]; return rgOne(rgTurn(rgAdd(rgAdd(r[c], up[c]), rgAdd(r[a], up[a]), -1), rgAdd(rgAdd(up[a], up[c]), rgAdd(r[a], r[c]), -1)).map(v => v * sign)); }));
            const along = (s, t, i) => (Q[t] && t !== s && rgDot3(Q[s][i], Q[t][i]) > 0.8 ? rgOne(rgAdd(Q[s][i], Q[t][i])) : Q[s][i]), at = (s, t, j) => { const i = j >> 1, [a, c] = (j % 2 ? [i, next(i, -1)] : [next(i, -1), i]).map(f => along(s, t, f)); return rgDot3(a, c) > 0.8 ? rgOne(rgAdd(a, c)) : a; };
            for (let j = 0; j < 2 * N; j++) {
                const k = (j + 1) % (2 * N), i = j >> 1; Q.forEach((q, s) => quad(R[s + 1][j], R[s + 1][k], R[s + 2][k], R[s + 2][j], at(s, s - 1, j), at(s, s - 1, k), at(s, s + 1, k), at(s, s + 1, j), j % 2 || rgDot3(q[i], q[next(i, -1)]) > 0.8 ? 0 : 2));
                const e = L - 1, [p, q] = ends; if (b0) quad(R[0][j], R[0][k], R[1][k], R[1][j], p, p, at(0, 0, k), at(0, 0, j), 2); if (b1) quad(R[e + 2][j], R[e + 2][k], R[e + 3][k], R[e + 3][j], at(e, e, j), at(e, e, k), q, q, 2);
            }
            fan(R[0], ends[0]); fan(R[L + 2], ends[1]); C.part = own;
        };
        // A round length, its ends' edges taken off.
        C.rod = (a, b, r0, r1, ink, g, N = 12, c) => {
            const own = C.part; if (use(ink, g)) C.part = 1; const ab = rgAdd(b, a, -1), f = rgOne(ab), l = Math.hypot(...ab), e1 = rgOne(rgTurn(f, Math.abs(f[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), e2 = rgTurn(f, e1), k = c === undefined ? Math.min(0.0012, l * 0.3, r0 * 0.3, r1 * 0.3) : c, q = Array.from({ length: N }, (_, i) => { const t = i / N * 6.2832; return rgAdd(e1.map(x => x * Math.cos(t)), e2, Math.sin(t)); }), ring = (h, r) => q.map(d => rgAdd(rgAdd(a, f, h), d, r)), R = [ring(0, r0 - k), ring(k, r0), ring(l - k, r1), ring(l, r1 - k)], F = f.map(x => -x), P = Math.max(1, Math.round(314 * (r0 + r1)));
            for (let i = 0; i < N; i++) { const j = (i + 1) % N, U = [[i / N * P, (i + 1) / N * P], [0, l * 100]]; quad(R[1][i], R[1][j], R[2][j], R[2][i], q[i], q[j], q[j], q[i], 0, U); if (k > 0) { quad(R[0][i], R[0][j], R[1][j], R[1][i], F, F, q[j], q[i], 2, U); quad(R[2][i], R[2][j], R[3][j], R[3][i], q[i], q[j], f, f, 2, U); } }
            fan(R[0], F); fan(R[3], f); C.part = own;
        };
        // A skin over rows of points, smooth. o: ink and g, or g(row, column) → both; open: the rows do not close, inn: a point behind it.
        C.skin = (rows, o) => {
            const R = rows.length, N = rows[0].length, W = o.open ? N - 1 : N, at = (i, j) => rows[Math.max(0, Math.min(R - 1, i))][o.open ? Math.max(0, Math.min(N - 1, j)) : (j + N) % N], mid = rows.map(r => r.reduce((s, p) => rgAdd(s, p, 1 / N), [0, 0, 0])), Q = []; let sign = 0;
            for (let i = 0; i < R; i++) for (let j = 0; j < N; j++) { const q = rgTurn(rgAdd(at(i, j + 1), at(i, j - 1), -1), rgAdd(at(i + 1, j), at(i - 1, j), -1)), l = Math.hypot(...q); if (l < 1e-11) { Q.push(null); continue; } const u = q.map(x => x / l); sign += rgDot3(u, rgAdd(at(i, j), o.inn || mid[i], -1)); Q.push(u); }
            Q.forEach((q, k) => { if (q) { if (sign < 0) Q[k] = q.map(x => -x); } else { const i = Math.floor(k / N); Q[k] = rgOne(rgAdd(rgAdd(mid[i], mid[i ? i - 1 : 1], -1), [0, 0, 1e-9])); } });
            const r = rows[R >> 1], per = r.reduce((s, p, i) => s + (o.open && !i ? 0 : Math.hypot(...rgAdd(p, r[(i + N - 1) % N], -1))), 0) * 100, P = o.open ? per : Math.max(1, Math.round(per)); let y = 0; if (typeof o.g !== 'function') use(o.ink, o.g);
            for (let i = 1; i < R; i++) { const a = o.open ? rows[i][N >> 1] : mid[i], b = o.open ? rows[i - 1][N >> 1] : mid[i - 1], y1 = y + 100 * Math.hypot(...rgAdd(a, b, -1)); for (let j = 0; j < W; j++) { if (typeof o.g === 'function') use(...o.g(i, j)); const k = (j + 1) % N; quad(rows[i - 1][j], rows[i - 1][k], rows[i][k], rows[i][j], Q[(i - 1) * N + j], Q[(i - 1) * N + k], Q[i * N + k], Q[i * N + j], 0, [[j / W * P, (j + 1) / W * P], [y, y1]]); } y = y1; }
        };
        // A tube along points. r(k, i): how wide and high it is there (k 0–1); side: which way its width lies; bulge(k, angle): added to that; ends: rounded, unless 0.
        C.tube = (path, r, o) => {
            const L = path.length, N = o.n || 10, rows = [], ring = (c, f, a, b, k) => { const e1 = rgOne(rgAdd(o.side, f, -rgDot3(o.side, f))), e2 = rgTurn(e1, f); return Array.from({ length: N }, (_, j) => { const t = j / N * 6.2832, w = o.bulge ? o.bulge(k, t) : 0; return rgAdd(rgAdd(c, e1, Math.cos(t) * (a + w)), e2, Math.sin(t) * (b + w)); }); };
            path.forEach((p, i) => { const f = rgOne(rgAdd(path[Math.min(L - 1, i + 1)], path[Math.max(0, i - 1)], -1)), k = i / (L - 1), q = r(k, i), [a, b] = Array.isArray(q) ? q : [q, q], cap = s => [[0.96, 0.28], [0.76, 0.65], [0.42, 0.9], [0.02, 1]].map(([w, h]) => ring(rgAdd(p, f, s * h * Math.min(a, b)), f, a * w, b * w, k)); if (!i && o.ends !== 0) rows.push(...cap(-1).reverse()); rows.push(ring(p, f, a, b, k)); if (i === L - 1 && o.ends !== 0) rows.push(...cap(1)); }); C.skin(rows, o);
        };
        C.chain = (pts, r, ink, g = 1, n = 8) => C.tube(rgBend(pts, 0.4, 4), () => r, { ink, g, n, side: [1, 0, 0] });
        // A lit face (or, late, a pane) with its own corner-to-corner measure. A pane is drawn after all else.
        C.face = (a, b, c, d, q, ink, g) => { use(ink, g); quad(a, b, c, d, q, q, q, q, 0, [[0, 1], [0, 1]]); };
        C.tri = (a, b, c, q, ink) => { use(ink, 2); flat(a, q); flat(b, q); flat(c, q); };
        C.late = f => late.push([C.part, f]);
        C.count = () => n; C.raw = () => v.subarray(0, n * 7);
        // The corners from a on have a second shape, those of clay D: .both, and .all then carries 6 more numbers.
        const alt = []; C.also = (a, D) => alt.push([a, D.raw()]);
        // From corner a on an arm: how far each goes with the forearm (0 the hand, 1 all of it), across the cuff; and its cloth is measured on the arm itself, so that
        // it is the same arm wherever it is made. line: from the wrist to the middle knuckle.
        C.joint = (a, s, W, Y, Z, line) => { const X = rgTurn(Y, Z).map(q => q * s); for (let c = a; c < n; c++) { const d = [v[c * 7] - W[0], v[c * 7 + 1] - W[1], v[c * 7 + 2] - W[2]], y = rgDot3(d, Y), q = Math.max(0, Math.min(1, (0.004 - y) / 0.036)); m[c * 4 + 2] += 256 * Math.round(32 * q * q * (3 - 2 * q)); w[c * 3] = rgDot3(d, X) + s; w[c * 3 + 1] = y; w[c * 3 + 2] = rgDot3(d, Z); } C.limbs.push({ part: C.part, w: W, y: Y, z: Z, line, hub: rgAdd(W, Y, -0.014) }); };
        // How open each corner from a on is to the light: a coarse grid of what is solid (the parts `by`), then up to ten ways out from the corner.
        C.shade = (a, by) => {
            const s = 0.005, X = 70, Y = 250, Z = 80, B = new Uint8Array(X * Y * Z), cell = (x, y, z) => { const i = Math.floor((x + 0.17) / s), j = Math.floor((y + 0.36) / s), k = Math.floor((z + 0.23) / s); return i < 0 || j < 0 || k < 0 || i >= X || j >= Y || k >= Z ? -1 : i + X * (j + Y * k); };
            for (let t = 0; t < n; t += 3) { if (!by.includes(Math.floor(m[t * 4 + 2] % 256 / 32))) continue; const i = t * 7, e = k => Math.hypot(v[i + 7 * k] - v[i], v[i + 7 * k + 1] - v[i + 1], v[i + 7 * k + 2] - v[i + 2]), q = Math.min(24, Math.ceil(Math.max(e(1), e(2)) / 0.0048)) || 1; for (let u = 0; u <= q; u++) for (let w = 0; w <= q - u; w++) { const b = u / q, c = w / q, d = 1 - b - c, k = cell(v[i] * d + v[i + 7] * b + v[i + 14] * c, v[i + 1] * d + v[i + 8] * b + v[i + 15] * c, v[i + 2] * d + v[i + 9] * b + v[i + 16] * c); if (k >= 0) B[k] = 1; } }
            const ways = Array.from({ length: 14 }, (_, i) => { const z = 1 - (i + 0.5) / 7, r = Math.sqrt(1 - z * z); return [r * Math.cos(2.4 * i), r * Math.sin(2.4 * i), z]; });
            for (let c = a; c < n; c++) { const i = c * 7, g = Math.hypot(v[i + 3], v[i + 4], v[i + 5]) || 1, x = v[i + 3] / g, y = v[i + 4] / g, z = v[i + 5] / g; let all = 0, hit = 0, twin = 0; for (const o of [3, 2, 5, 9]) { const j = i - o * 7; if (c - o >= a && v[j] === v[i] && v[j + 1] === v[i + 1] && v[j + 2] === v[i + 2] && v[j + 3] === v[i + 3] && v[j + 4] === v[i + 4]) { twin = o; break; } } if (twin) { m[c * 4 + 3] += m[(c - twin) * 4 + 3] % 2 - 1; continue; } for (const d of ways) { const k = d[0] * x + d[1] * y + d[2] * z; if (k < 0.2) continue; all += k; for (let h = 0.007; h < 0.03; h += 0.0085) { const e = cell(v[i] + x * 0.006 + d[0] * h, v[i + 1] + y * 0.006 + d[1] * h, v[i + 2] + z * 0.006 + d[2] * h); if (e >= 0 && B[e]) { hit += k * (1.12 - h * 22); break; } } } m[c * 4 + 3] += Math.max(0.12, 1 - 0.95 * hit / all) - 1; }
        };
        C.done = () => { const clear = n; late.forEach(([p, f]) => { C.part = p; f(); }); const o = v.slice(0, n * 7); o.more = m.slice(0, n * 4);
            // For the graphics chip: every corner once (.all: .wide numbers, 11 to 13 where its pattern is measured, after them its second shape) and which make each triangle (.at).
            const at = o.at = new Uint32Array(n), own = new Uint32Array(n); let u = 0; for (let c = 0; c < n; c++) { at[c] = c; for (const k of [3, 2, 5, 9]) { const d = c - k; if (d < 0) continue; let same = true; for (let i = 0; i < 7 && same; i++) same = v[c * 7 + i] === v[d * 7 + i]; for (let i = 0; i < 4 && same; i++) same = m[c * 4 + i] === m[d * 4 + i]; if (same) { at[c] = at[d]; break; } } if (at[c] === c) own[c] = u++; }
            const wide = o.wide = alt.length ? 20 : 14, all = o.all = new Float32Array(u * wide); for (let c = 0; c < n; c++) { if (at[c] === c) { const j = own[c] * wide; for (let i = 0; i < 7; i++) all[j + i] = v[c * 7 + i]; for (let i = 0; i < 4; i++) all[j + 7 + i] = m[c * 4 + i]; for (let i = 0; i < 3; i++) all[j + 11 + i] = w[c * 3 + i]; if (wide > 14) { const [a, z] = alt.find(q => c >= q[0] && c < q[0] + q[1].length / 7) || [0, v]; for (let i = 0; i < 6; i++) all[j + 14 + i] = z[(c - a) * 7 + i]; } } at[c] = own[at[c]]; }
            // Every triangle wound the way it faces, so that the far sides of things can be left out.
            for (let t = 0; t < n; t += 3) { const a = t * 7, b = a + 7, c = a + 14, x1 = v[b] - v[a], y1 = v[b + 1] - v[a + 1], z1 = v[b + 2] - v[a + 2], x2 = v[c] - v[a], y2 = v[c + 1] - v[a + 1], z2 = v[c + 2] - v[a + 2]; if ((y1 * z2 - z1 * y2) * (v[a + 3] + v[b + 3] + v[c + 3]) + (z1 * x2 - x1 * z2) * (v[a + 4] + v[b + 4] + v[c + 4]) + (x1 * y2 - y1 * x2) * (v[a + 5] + v[b + 5] + v[c + 5]) < 0) { const q = at[t]; at[t] = at[t + 1]; at[t + 1] = q; } }
            o.clear = clear; o.load = C.load || clear; o.mid = C.mid; o.limbs = C.limbs; return o; };
        return C;
    }
    // A line of points with its corners rounded: q of the shorter side is given to each bend, in k steps.
    function rgBend(pts, q = 0.4, k = 4) {
        const out = [pts[0]]; for (let i = 1; i < pts.length - 1; i++) { const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], ba = rgAdd(a, b, -1), bc = rgAdd(c, b, -1), la = Math.hypot(...ba), lc = Math.hypot(...bc), d = q * Math.min(la, lc), p = rgAdd(b, ba, d / la), r = rgAdd(b, bc, d / lc); for (let j = 0; j <= k; j++) { const t = j / k; out.push([0, 1, 2].map(x => p[x] * (1 - t) * (1 - t) + 2 * b[x] * t * (1 - t) + r[x] * t * t)); } }
        out.push(pts[pts.length - 1]); return out;
    }
    // An arm in its kit, straight from elbow to knuckles: it bends at the wrist when it is drawn (rglReach). s: 1 right, -1 left; W its wrist, Y from there to the knuckles, Z out
    // of the back of the hand. near(p): how far p is from what it holds: the fingers close round it, joint after joint, as far as they go. o: seat: the palm goes to it first;
    // bend { finger: its three bends }, thumb (its two joints and tip, or told on the hand: at => them), nail: which way its back looks, watch: where round the wrist it sits, from the back of the arm; long: how much of the arm there is.
    function rgArm(C, s, W, Y, Z, near, o) {
        Y = rgOne(Y); Z = rgOne(rgAdd(Z, Y, -rgDot3(Z, Y))); const X = rgTurn(Y, Z).map(v => v * s), from = C.count(), knit = '#565040', hide = '#2B2824', guard = '#202225', tape = '#4A412F', at = (x, y, z) => rgAdd(rgAdd(rgAdd(W, X, x), Y, y), Z, z);
        const wide = y => 0.0285 + 0.0135 * Math.sin(Math.min(1, Math.max(0, y) / 0.075) * 1.5708), deep = y => 0.0205 - 0.0045 * Math.min(1, Math.max(0, y) / 0.08);
        if (o.seat) { const gap = () => { let g = 1; for (let y = 0.02; y < 0.09; y += 0.012) for (let x = -0.028; x < 0.03; x += 0.011) g = Math.min(g, near(at(x, y, -deep(y)))); return g; }; for (let i = 0; i < 60; i++) { const g = gap(); if (Math.abs(g - 0.0005) < 0.0004) break; W = rgAdd(W, Z, g > 0 ? -0.8 * g : 0.0012 - g); } }
        // The hand: narrow at the wrist, broad and flat at the knuckles, thick at the ball of the thumb.
        const N = 18, bow = v => Math.sign(v) * Math.pow(Math.abs(v), 0.8);
        const ring = (y, k, dz) => Array.from({ length: N }, (_, j) => { const t = j / N * 6.2832, c = Math.cos(t), e = Math.sin(t), x = wide(y) * k * bow(c), z = deep(y) * k * bow(e) + dz, ball = e < 0.3 && c < 0.2 ? 0.0065 * Math.exp(-(((y - 0.034) / 0.022) ** 2)) * Math.min(1, (0.3 - e) * 1.4) * (0.4 - c) : 0; return at(x - 0.4 * ball, y - 0.16 * Math.max(0, x) * Math.min(1, y / 0.06), z - ball); });
        C.skin([-0.012, 0.004, 0.018, 0.032, 0.046, 0.06, 0.073, 0.084].map(y => ring(y, 1, 0)).concat([[0.092, 0.93], [0.098, 0.72], [0.1, 0.05]].map(([y, k]) => ring(y, k, -0.001))), { g: (i, j) => (j >= N / 2 ? [hide, 'hide'] : [knit, 'knit']) });
        // Fingers: where each starts, its three lengths, how thick, how far it leans out. The little one keeps with the one beside it.
        const kept = [];
        [[-0.0305, 0.089, [0.043, 0.026, 0.02], 0.0098, -0.05], [-0.0102, 0.094, [0.047, 0.03, 0.021], 0.0102, -0.01], [0.0102, 0.09, [0.044, 0.028, 0.02], 0.0098, 0.03], [0.0292, 0.081, [0.035, 0.021, 0.018], 0.0089, 0.09]].forEach(([x, y, long, r, lean], f) => {
            const set = (o.bend || {})[f], D = rgOne(rgAdd(Y, X, lean + ((o.lean || {})[f] || 0))), J = [at(x, y - 0.024, -0.001), at(x, y, 0.0005)], most = f === 3 ? kept.map(b => b + 0.3) : [1.6, 1.75, 1.1], way = a => rgAdd(D.map(v => v * Math.cos(a)), Z, -Math.sin(a)), dirs = []; let a = 0;
            long.forEach((l, j) => { const p = J[J.length - 1]; let b = set ? set[j] : Math.min(most[j], [1.6, 1.75, 1.1][j]); if (!set) for (; b > [-0.1, 0.05, 0.05][j]; b -= 0.04) if ([0.25, 0.5, 0.75, 1].every(q => near(rgAdd(p, way(a + b), l * q)) > r * 0.86)) break; a += b; kept[j] = b; dirs.push(way(a)); J.push(rgAdd(p, dirs[j], l)); });
            const path = rgBend(J, 0.36, 4), L = path.length, n = 12;
            C.tube(path, (k, i) => { const kn = [3, 8, 13].reduce((t, q) => t + 0.0007 * Math.exp(-(((i - q) / 1.1) ** 2)), 0); return [r * (1.02 - 0.14 * k) + kn * 0.6, r * (0.98 - 0.16 * k) + kn]; }, { side: X.map(v => v * s), n, g: (i, j) => (j >= 1 && j < n / 2 - 1 && i <= L + 1 ? [knit, 'knit'] : [hide, 'hide']) });
            // Pads over the first two bones; the joints between them stay free to bend.
            [[1, 0.24, 0.86, 1], [2, 0.26, 0.8, 0.86]].forEach(([i, q0, q1, k]) => { const d = dirs[i - 1], up = rgOne(rgTurn(X, d).map(v => v * s)); C.tube([q0, (q0 + q1) / 2, q1].map(q => rgAdd(rgAdd(J[i], d, long[i - 1] * q), up, r * 0.5 * k)), () => [r * 0.74 * k, r * 0.68 * k], { side: X, n: 10, ink: guard, g: 'guard' }); });
        });
        // The thumb, from its ball; nail: which way its back looks.
        { const J = [at(-0.02, 0.012, -0.006), ...(typeof o.thumb === 'function' ? o.thumb(at) : o.thumb)], path = rgBend(J, 0.36, 4), L = path.length, d = rgOne(rgAdd(J[2], J[1], -1)), nail = o.nail || Z, up = rgOne(rgAdd(nail, d, -rgDot3(nail, d))), side = rgTurn(up, d); C.tube(path, k => [0.0165 - 0.0062 * Math.min(1, k * 1.35), 0.0158 - 0.0066 * Math.min(1, k * 1.35)], { side: side.map(v => -v), n: 12, g: (i, j) => (j >= 1 && j < 5 && i < L + 1 ? [knit, 'knit'] : [hide, 'hide']) }); C.tube([0.2, 0.5, 0.82].map(q => rgAdd(rgAdd(J[1], rgAdd(J[2], J[1], -1), q), up, 0.0066)), () => [0.0082, 0.0066], { side, n: 10, ink: guard, g: 'guard' }); }
        // The guard over the knuckles: one moulded shell, a hump a knuckle, its rim let into the glove.
        C.skin(Array.from({ length: 11 }, (_, i) => Array.from({ length: 26 }, (_, j) => { const k = j / 12.5 - 1, q = i / 10, x = k * 0.0405 * Math.cbrt(Math.max(0.02, 1 - Math.pow(Math.abs(2 * q - 1), 7))) + 0.0004, y = 0.054 + 0.05 * q - 0.16 * Math.max(0, x), edge = Math.max(0, Math.min(1, 6 * q, 5 * (1 - q), 7 * (1 - Math.abs(k)))), hump = [-0.0305, -0.0102, 0.0102, 0.0292].reduce((t, c) => Math.max(t, Math.exp(-(((x - c) / 0.0068) ** 2))), 0) * Math.exp(-(((q - 0.66) / 0.3) ** 2)); return at(x, y, deep(y) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / (wide(y) + 0.001), 2.5)), 0.4) - 0.0035 + 0.0065 * Math.pow(edge, 0.6) + 0.0052 * hump - 0.013 * (Math.max(0, q - 0.66) / 0.34) ** 2); })), { open: true, inn: at(0, 0.07, -0.05), ink: guard, g: 'guard' });
        C.skin(Array.from({ length: 15 }, (_, i) => Array.from({ length: 11 }, (_, j) => { const q = i / 14, k = j / 5 - 1, x = k * (0.017 + 0.008 * q) + 0.002, y = 0.004 + 0.044 * q, e = Math.max(0, Math.min(1, 9 * q, 9 * (1 - q), 5 * (1 - Math.abs(k)))); return at(x, y, deep(y) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / wide(y), 2.5)), 0.4) - 0.002 + e * (0.0036 + 0.0013 * Math.sin(q * 25))); })), { open: true, inn: at(0, 0.03, -0.05), ink: '#34322C', g: 'guard' });
        [0, N / 2].forEach(j => C.tube([0.004, 0.018, 0.032, 0.046, 0.06, 0.073].map(y => { const p = ring(y, 1, 0)[j]; return rgAdd(p, X, (j ? -1 : 1) * 0.0002); }), () => 0.001, { side: Z, n: 5, ink: '#8A7A58', g: 'web', ends: 0 }));
        // The sleeve, d metres behind the wrist: slim there, thick below the elbow. on(d, t, h): on it, t round from the back of the arm, h off it.
        const long = o.long || 0.42, up = Z, out = rgTurn(Y, Z).map(v => -v), T = d => at(0, -d, 0), swell = d => { const q = Math.min(1, Math.max(0, d - 0.03) / 0.19); return q * q * (3 - 2 * q); }, ra = d => 0.0305 + 0.0175 * swell(d), rb = d => 0.0245 + 0.0205 * swell(d), on = (d, t, h = 0) => rgAdd(rgAdd(T(d), up, Math.cos(t) * (rb(d) + h)), out, Math.sin(t) * (ra(d) + h));
        const fold = (d, t) => { const c = Math.exp(-(d - 0.028) / 0.035); return 0.0019 * c * Math.sin(d * 430 + 1.6 * Math.sin(t + 1) + 0.8 * Math.sin(2 * t)) + 0.0017 * (1 - c) * Math.sin(d * 95 + 2 * t + 1.4 * Math.sin(t * 2 + d * 30)) + 0.0011 * (1 - c) * Math.sin(d * 60 - 3 * t); }, hoop = (rows, n, look, fine) => C.skin(rows.map(([d, h]) => Array.from({ length: n }, (_, j) => { const t = j / n * 6.2832; return on(d, t, h + (fine ? fine(d, t) : 0)); })), look);
        const M = 36; hoop(Array.from({ length: M }, (_, i) => [0.027 + (long - 0.027) * Math.pow(i / (M - 1), 1.5), 0]), 24, { ink: '#8A7B5C', g: 'camo' }, fold);
        // The cuff: a stretch band, a strap round it with its tab.
        C.tube([0.008, 0.001, -0.012, -0.026, -0.0335, -0.0345].map(y => at(0, y, 0)), (k, i) => [[0.0288, 0.0212], [0.0302, 0.0226], [0.0308, 0.0236], [0.0324, 0.0262], [0.0326, 0.0266], [0.0306, 0.0246]][i], { side: X.map(v => v * s), n: 20, ink: hide, g: 'knit', ends: 0 });
        C.tube([-0.0045, -0.0068, -0.0182, -0.0205].map(y => at(0, y, 0)), (k, i) => (i % 3 ? [0.0328, 0.0252] : [0.0308, 0.0232]), { side: X.map(v => v * s), n: 20, ink: tape, g: 'web', ends: 0 });
        C.skin(Array.from({ length: 5 }, (_, i) => Array.from({ length: 9 }, (_, j) => { const q = i / 4, k = j / 8, e = Math.min(1, 5 * k, 5 * (1 - k), 4 * q, 4 * (1 - q)), t = 0.95 + 1.15 * k; return at(Math.cos(t) * (0.0332 + 0.0018 * e), -0.0036 - 0.0178 * q, Math.sin(t) * (0.0255 + 0.0024 * e)); })), { open: true, inn: at(0, -0.012, 0), ink: guard, g: 'guard' });
        // Guards on the forearm and the elbow, and what straps them on.
        const strap = d => hoop([[d - 0.0105, 0.001], [d - 0.009, 0.0038], [d + 0.009, 0.0038], [d + 0.0105, 0.001]], 24, { ink: tape, g: 'web' }), shell = (d0, d1, a, lift, n, form) => C.skin(Array.from({ length: n + 1 }, (_, i) => Array.from({ length: 17 }, (_, j) => { const k = i / n, w = j / 8 - 1, e = Math.max(0, Math.min(1, 7 * k, 7 * (1 - k), 6 * (1 - Math.abs(w)))); return on(d0 + (d1 - d0) * k, w * a * (1 - 0.22 * k), lift * Math.pow(e, 0.6) + form(k, w) * e - 0.002); })), { open: true, inn: T((d0 + d1) / 2), ink: guard, g: 'guard' });
        strap(0.142); strap(0.222); shell(0.115, 0.25, 1.12, 0.008, 20, (k, w) => 0.0034 * Math.exp(-((w / 0.2) ** 2)) + 0.0016 * Math.sin(k * 31) * (Math.abs(w) > 0.3 ? 1 : 0.2)); shell(0.285, 0.36, 1.5, 0.011, 7, (k, w) => 0.007 * Math.sin(Math.PI * k) * (1 - w * w));
        // The wrist unit: a case on the sleeve close behind the cuff, set askew so that you can read it with the arm out, its face lit.
        if (o.watch) {
            const d = o.far || 0.064, t = o.watch, F = Y.map(v => -v), u = rgOne(rgAdd(up.map(v => v * Math.cos(t) / rb(d)), out, Math.sin(t) / ra(d))), w = rgTurn(F, u), c = on(d, t), P = (a, b, h) => rgAdd(rgAdd(rgAdd(c, F, a * 0.866 + b * 0.5), w, b * 0.866 - a * 0.5), u, h), lid = (a, b, r1, h0, h1, ink, g) => C.skin([[1, h0], [1, h1 - 0.0012], [0.965, h1 - 0.0003], [0.93, h1], [0.02, h1]].map(([k, h]) => C.round(-a, a, -b, b, r1, 3).map(([x, y]) => P(x * k, y * k, h))), { ink, g });
            strap(d); lid(0.0186, 0.017, 0.0055, -0.009, 0.007, guard, 'guard'); lid(0.0152, 0.0138, 0.003, 0.0045, 0.008, '#0B0D10', 'poly'); C.face(P(0.0126, -0.0114, 0.0084), P(0.0126, 0.0114, 0.0084), P(-0.0126, 0.0114, 0.0084), P(-0.0126, -0.0114, 0.0084), u, '#8FF0C0', 'dial'); [0.0052, -0.006].forEach(a => C.tube([P(a, -0.0165, 0.002), P(a, -0.0198, 0.002)], () => 0.0024, { side: F, n: 8, ink: '#5A5C62', g: 'steel' }));
        }
        C.joint(from, s, W, Y, Z, rgOne(rgAdd(at(-0.0102, 0.094, 0.0005), W, -1)));
    }
    // How far a point is from a box leaning by a in the plane of y and z.
    const rgBox = (c, h, a = 0) => { const k = Math.cos(a), s = Math.sin(a); return p => { const x = Math.abs(p[0] - c[0]) - h[0], b = p[1] - c[1], d = p[2] - c[2], y = Math.abs(b * k + d * s) - h[1], z = Math.abs(d * k - b * s) - h[2]; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(0, Math.max(x, y, z)); }; };
    // The guns, in their own space (metres): x right, y along the barrel, z up. RG_SIGHT: how high the red dot's window sits; RG_WATCH: where round the left wrist its unit is.
    const RG_SIGHT = 0.0885, RG_WATCH = 2.72;
    // The rifle's scope, a short one with a fixed 4×: how high its glass sits, where along the gun, how wide; hide: half the square of its housing that nothing is seen through; power: what it enlarges. Its picture is drawn into the glass (rglDraw, cam.lens).
    const RG_ACOG = { z: 0.0965, y: -0.0565, r: 0.0166, hide: 0.0205, power: 4 };
    // Made in steps, a step a frame: the gun, then each arm. done(mesh) at the end.
    function rgGunMesh(kind) { let m; rgGunSteps(kind, x => { m = x; }).forEach(f => f()); return m; }
    function rgGunSteps(kind, done) {
        if (kind === 'nade') return rgNadeSteps(done); if (kind === 'saw') return rgSawSteps(done); if (typeof RL_MADE === 'object' && RL_MADE[kind]) return [() => done(RL_MADE[kind]())];
        kind = { boltw: 'bolt' }[kind] || kind; const B = {}, H = RG_GRASP[kind], K = RG_GRASP[kind + '+'], all = [0, 1, 2, 3, 5, 6]; if (kind === 'knife') return [() => done(rgGunBody(kind))];
        const arm = (part, by, f, from) => () => { const C = B.C, n = C.count(); if (part === 4) C.load = n; C.part = part; f(C); C.part = 0; C.shade(n, by); if (from) C.limbs[C.limbs.length - 1].from = from; };
        // Whose hands: on the grip, on the fore-end, and the one that loads.
        return [() => { Object.assign(B, rgGunBody(kind)); B.C.shade(0, [0, 1, 2, 6]); },
            arm(5, all, C => rgArm(C, 1, [kind === 'lynx' ? 0.013 : 0.004, -0.139, RG_HIPS.includes(kind) ? -0.03 : -0.036], [0.33, 0.93, 0.1], [0.9, -0.36, 0.2], B.near, { bend: { 0: [0.28, 0.62, 0.5] }, lean: { 0: -0.12 }, thumb: [[-0.0165, -0.098, 0.002], [-0.0245, -0.066, 0.0085], [-0.0235, -0.036, 0.0105]], nail: [-0.7, -0.3, 0.6] })),
            arm(3, all, C => rgArm(C, -1, H.w, H.y, H.z, B.fore, { seat: H.seat, thumb: H.thumb, nail: H.nail || [-0.75, -0.2, 0.6], watch: H.watch || RG_WATCH, far: H.far }), H.from),
            arm(4, [2, 4, 7], C => rgArm(C, K.s || -1, K.w, K.y, K.z, K.on, { thumb: K.thumb, bend: K.bend, nail: K.nail || [-0.6, -0.4, 0.6], watch: K.s ? null : H.watch || RG_WATCH, far: H.far }), H.from), () => done(B.C.done())];
    }
    function rgGunBody(kind) {
        if (kind === 'saw') return rgSawBody(rgClay());
        const C = rgClay(), { bar, plate, slab, round, frame, rod, chain, tube } = C, both = f => [-1, 1].forEach(f), row = (n, f) => { for (let i = 0; i < n; i++) f(i); };
        const steel = '#4A4D55', black = '#1D1E22', grey = '#2C2D33', hole = '#060608', brass = '#B98A3C', smg = kind === 'smg', bolt = kind === 'bolt', lynx = kind === 'lynx', rifle = kind === 'rifle', shot = kind === 'shotgun', in_ = (p, f) => { const o = C.part; C.part = p; f(); C.part = o; };
        C.mid = [[0, 0, 0], [0, 0, 0], [0, 0.05, -0.02], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
        if (kind === 'knife') {
            // s runs up the blade, t to its edge, q out of its flat.
            const c = [0, 0.3, 0.012], b = [0, 0.8, 0.6], m = [0, 0.6, -0.8], K = (s, t = 0, q = 0) => [c[0] + t, c[1] + b[1] * s + m[1] * q, c[2] + b[2] * s + m[2] * q], cut = [[0.066, -0.0135, 0, 0.0135], [0.085, -0.0135, 0, 0.0148], [0.17, -0.0135, -0.001, 0.0142], [0.207, -0.0125, -0.003, 0.0098], [0.234, -0.0086, -0.0045, 0.0028], [0.25, -0.004, -0.004, -0.004]], face = (p, n, k) => { for (let i = 2; i < p.length; i++) C.tri(p[0], p[i - 1], p[i], n, k); };
            for (let i = 1; i < cut.length; i++) { const [p, q] = [cut[i - 1], cut[i]], w = 0.0021; [1, -1].forEach(o => { face([K(p[0], p[1], o * w), K(q[0], q[1], o * w), K(q[0], q[2], o * w), K(p[0], p[2], o * w)], m.map(v => v * o), '#3E4048'); face([K(p[0], p[2], o * w), K(q[0], q[2], o * w), K(q[0], q[3]), K(p[0], p[3])], rgOne([0.42, m[1] * o * 0.9, m[2] * o * 0.9]), '#DDE1E8'); }); face([K(p[0], p[1], w), K(q[0], q[1], w), K(q[0], q[1], -w), K(p[0], p[1], -w)], [-1, 0, 0], '#5A5D66'); }
            rod(K(0.06, -0.022), K(0.06, 0.024), 0.0066, 0.0066, black, 2, 12); tube([K(-0.056), K(-0.03), K(0), K(0.03), K(0.055)], (k, i) => [[0.0135, 0.011], [0.0122, 0.0102], [0.0135, 0.0112], [0.0122, 0.0102], [0.013, 0.011]][i], { side: [1, 0, 0], n: 14, ink: '#26231F', g: 'guard' }); rod(K(-0.066), K(-0.057), 0.0125, 0.0136, steel, 2, 14);
            // The fist round it, the thumb along its back.
            const g = p => { const d = rgAdd(p, c, -1), s = Math.max(-0.06, Math.min(0.06, rgDot3(d, b))); return Math.hypot(...rgAdd(d, b, -s)) - 0.0115; };
            C.shade(0, [0]); const n = C.count(); C.part = 3; rgArm(C, -1, [-0.051, 0.246, 0.04], [0.35, 0.8, -0.48], [-0.864, 0.21, -0.28], g, { long: 0.36, thumb: [-0.012, 0.024, 0.05].map((s, i) => K(s, -0.013 + 0.004 * i, -0.0205)), nail: [-0.4, -0.55, 0.75], watch: RG_WATCH }); C.shade(n, [0, 3]); C.limbs[0].elbow = [-0.07, -0.08, -0.01];
            return C.done();
        }
        // A telescopic sight: its eyepiece at y0, its middle at height z, k times the size.
        const scope = (y0, z, k) => {
            const at = y => y0 + y * k, pipe = (a, b, r0, r1, g = 1, c) => rod([0, at(a), z], [0, at(b), z], r0 * k, r1 * k, black, g, 22, c);
            pipe(0, 0.03, 0.0205, 0.0205, 'guard'); pipe(0.03, 0.085, 0.0195, 0.0135, 2, 0); pipe(0.085, 0.3, 0.0135, 0.0135, 2, 0); pipe(0.3, 0.355, 0.0135, 0.0245, 2, 0); pipe(0.355, 0.405, 0.0255, 0.0255, 2); rod([0, at(0.4045), z], [0, at(0.4058), z], 0.0218 * k, 0.0218 * k, '#43589E', 3, 22); rod([0, at(-0.0008), z], [0, at(0.001), z], 0.0172 * k, 0.0172 * k, '#0B0D14', 1, 22); row(9, i => rod([0, at(0.036 + i * 0.0034), z], [0, at(0.0376 + i * 0.0034), z], (0.0199 - i * 0.0004) * k, (0.0199 - i * 0.0004) * k, grey, 1, 22));
            rod([0, at(0.185), z + 0.013 * k], [0, at(0.185), z + 0.03 * k], 0.0105 * k, 0.0105 * k, grey, 2, 18); rod([0.013 * k, at(0.185), z], [0.029 * k, at(0.185), z], 0.0105 * k, 0.0105 * k, grey, 2, 18); rod([-0.013 * k, at(0.185), z], [-0.027 * k, at(0.185), z], 0.0115 * k, 0.0115 * k, grey, 2, 18);
            [0.115, 0.265].forEach(y => { bar([[-0.0075, 0.045], [0.0075, 0.045], [0.017 * k, z], [0.012 * k, z + 0.0155 * k], [-0.012 * k, z + 0.0155 * k], [-0.017 * k, z]], at(y) - 0.011, at(y) + 0.011, grey, 2); both(s => [-0.006, 0.006].forEach(d => rod([s * 0.0125 * k, at(y) + d, z + 0.013 * k], [s * 0.0125 * k, at(y) + d, z + 0.0185 * k], 0.0024, 0.0024, steel, 2, 8))); });
        };
        // A rail on top: a rib with teeth across it. Slots down both sides of a handguard, x out.
        const rail = (y0, y1, z, ink = black) => { bar([[-0.0085, z - 0.004], [0.0085, z - 0.004], [0.0105, z], [-0.0105, z]], y0, y1, ink, 2, 0.0006); for (let y = y0 + 0.003; y < y1 - 0.004; y += 0.01) bar([[-0.0105, z - 0.0005], [0.0105, z - 0.0005], [0.0093, z + 0.0032], [-0.0093, z + 0.0032]], y, y + 0.0053, ink, 2, 0.0005); };
        const slots = (y0, n, x, z, long = 0.028, step = 0.036) => both(s => row(n, i => { const y = y0 + i * step; plate(round(y - 0.0018, y + long + 0.0018, z - 0.0055, z + 0.0055, 0.0055), 0.0006, black, 1, s * x, 0.0002); plate(round(y, y + long, z - 0.0038, z + 0.0038, 0.0038), 0.0008, hole, 'dark', s * (x + 0.0001), 0); }));
        // The red dot: a housing on a mount, two panes, its wheel and battery. The dot itself is drawn on the screen, where the bullet goes.
        const dot = (y, z0) => {
            const z = RG_SIGHT, box = (w, a, b, r, k) => round(-w, w, a, b, r, k).map(p => p);
            bar([[-0.0125, z0], [0.0125, z0], [0.0125, z0 + 0.006], [0.0105, z0 + 0.0085], [-0.0105, z0 + 0.0085], [-0.0125, z0 + 0.006]], y - 0.024, y + 0.026, black, 2); bar([[-0.0155, z0 - 0.002], [-0.0115, z0 - 0.002], [-0.0115, z0 + 0.006], [-0.0155, z0 + 0.006]], y - 0.012, y + 0.014, steel, 2); rod([-0.0155, y + 0.001, z0 + 0.002], [-0.0195, y + 0.001, z0 + 0.002], 0.0052, 0.0052, grey, 2, 12);
            frame(box(0.0262, z - 0.0215, z + 0.0208, 0.0075, 4), box(0.0218, z - 0.0165, z + 0.0168, 0.0052, 4), y - 0.017, y + 0.02, '#25262B', 'guard', 0.0013); frame(box(0.0276, z - 0.0222, z + 0.0222, 0.0082, 4), box(0.0232, z - 0.0178, z + 0.018, 0.006, 4), y + 0.012, y + 0.029, black, 'guard', 0.0013);
            rod([0.0262, y + 0.002, z + 0.002], [0.0335, y + 0.002, z + 0.002], 0.0078, 0.0078, grey, 2, 18); rod([0.0333, y + 0.002, z + 0.002], [0.0342, y + 0.002, z + 0.002], 0.0044, 0.0044, black, 1, 12); bar(slab(0.0045, z + 0.0198, z + 0.0238, 0.001), y - 0.006, y + 0.006, grey, 2); both(s => rod([-0.0262, y + s * 0.0055, z - 0.004], [-0.0276, y + s * 0.0055, z - 0.004], 0.0036, 0.0036, '#3A3B40', 'guard', 10));
            const pane = (q, w, h, k) => () => C.face([-w, q, z - h], [w, q, z - h], [w, q, z + h], [-w, q, z + h], [0, -1, 0], k, 'glass'); C.late(pane(y + 0.018, 0.0226, 0.0174, '#8CB8E8')); C.late(pane(y - 0.012, 0.0219, 0.0167, '#E89A5A'));
        };
        // The rifle's scope: a squared eyepiece held by four screws, a prism housing with a cap above and one on the right, a hooded front glass, the red light pipe along its top; two thumb screws clamp it to the rail.
        const acog = z0 => {
            const { z: Z, y: Y, r } = RG_ACOG, sq = (h, q) => round(-h, h, Z - h, Z + h, q, 9), ring = q => sq(q, q);
            bar([[-0.0125, z0 - 0.002], [0.0125, z0 - 0.002], [0.0145, z0 + 0.004], [0.0125, z0 + 0.0085], [-0.0125, z0 + 0.0085], [-0.0145, z0 + 0.004]], -0.05, 0.052, black, 2, 0.0014); bar([[-0.011, z0 + 0.008], [0.011, z0 + 0.008], [0.0085, Z - 0.012], [-0.0085, Z - 0.012]], -0.036, 0.044, '#202126', 'guard', 0.002);
            [-0.03, 0.032].forEach(y => { rod([-0.0135, y, z0 + 0.0035], [-0.0235, y, z0 + 0.0035], 0.0076, 0.0076, grey, 2, 16, 0.001); row(8, i => { const t = i * 0.7854, q = [Math.cos(t) * 0.0078, Math.sin(t) * 0.0078]; rod([-0.0155, y + q[0], z0 + 0.0035 + q[1]], [-0.0225, y + q[0], z0 + 0.0035 + q[1]], 0.0009, 0.0009, black, 2, 5, 0); }); plate([[y - 0.0055, z0 + 0.0028], [y + 0.0055, z0 + 0.0028], [y + 0.0055, z0 + 0.0042], [y - 0.0055, z0 + 0.0042]], 0.0006, hole, 'dark', -0.0236, 0); });
            // From the eye forward.
            frame(sq(0.0238, 0.0085), ring(r + 0.0012), Y - 0.0065, Y + 0.0045, '#26272C', 'guard', 0.0016); frame(ring(r + 0.0014), ring(r - 0.0004), Y - 0.0048, Y + 0.004, black, 'guard', 0.0006); both(s => both(q => { const x = s * 0.0178, z = Z + q * 0.0178; rod([x, Y - 0.006, z], [x, Y - 0.0088, z], 0.0042, 0.0039, steel, 2, 14, 0.0007); rod([x, Y - 0.0087, z], [x, Y - 0.0091, z], 0.0021, 0.0021, hole, 'dark', 6, 0); }));
            rod([0, Y - 0.0002, Z], [0, Y + 0.0006, Z], r, r, '#0C1019', 1, 28, 0); rod([0, Y + 0.004, Z], [0, -0.026, Z], 0.0178, 0.0202, '#202126', 'guard', 24, 0.001); rod([0, -0.027, Z], [0, 0.03, Z], 0.0212, 0.0212, '#232429', 'guard', 24, 0.002); rod([0, 0.029, Z], [0, 0.058, Z], 0.0205, 0.0252, '#202126', 'guard', 24, 0.001); rod([0, 0.057, Z], [0, 0.092, Z], 0.0258, 0.0265, '#232429', 'guard', 24, 0.0016); rod([0, 0.0915, Z], [0, 0.0924, Z], 0.0228, 0.0228, '#35456F', 1, 24, 0);
            rod([0, -0.028, Z + 0.019], [0, -0.028, Z + 0.0335], 0.0125, 0.0125, grey, 2, 20, 0.0012); rod([0, -0.028, Z + 0.033], [0, -0.028, Z + 0.0385], 0.0112, 0.0108, black, 'guard', 20, 0.0012); rod([0.0195, -0.004, Z], [0.0325, -0.004, Z], 0.0112, 0.0112, grey, 2, 18, 0.0012); rod([-0.0195, -0.004, Z], [-0.0245, -0.004, Z], 0.0088, 0.0084, black, 2, 16, 0.001);
            tube([[0, -0.012, Z + 0.0212], [0, 0.03, Z + 0.0222], [0, 0.058, Z + 0.0268], [0, 0.084, Z + 0.0276]], () => [0.0032, 0.0022], { side: [1, 0, 0], n: 8, ink: black, g: 'guard' }); tube([[0, -0.006, Z + 0.0232], [0, 0.03, Z + 0.0242], [0, 0.057, Z + 0.0288], [0, 0.08, Z + 0.0296]], () => [0.0014, 0.0012], { side: [1, 0, 0], n: 6, ink: '#E0322C', g: 3 });
        };
        // A magazine, curved along its way down: rows of [y middle, z, half its depth].
        const mag = (rows, w, ink, rib = 5) => in_(2, () => {
            const top = rows[0], n = rows.length - 1, out = (i, k = 1) => { const [y, z, h] = rows[i], a = rows[Math.min(n, i + 1)], b = rows[Math.max(0, i - 1)], t = Math.atan2(a[0] - b[0], b[1] - a[1]); return round(-h * k, h * k, -w * k, w * k, 0.004, 3).map(([p, x]) => [x, y + p * Math.cos(t), z + p * Math.sin(t)]); };
            C.skin(rows.map((_, i) => out(i)), { ink, g: 'guard' }); for (let i = 1; i < rib; i++) { const t = 0.3 + 0.62 * i / rib, q = t * n, j = Math.min(n - 1, Math.floor(q)), f = q - j, [a, b] = [rows[j], rows[j + 1]], [y, z, h] = a.map((v, m) => v + (b[m] - v) * f), k = Math.atan2(b[0] - a[0], a[1] - b[1]); both(s => rod([s * w, y - h * 0.62 * Math.cos(k), z - h * 0.62 * Math.sin(k)], [s * w, y + h * 0.62 * Math.cos(k), z + h * 0.62 * Math.sin(k)], 0.0014, 0.0014, ink, 'guard', 6)); }
            const b = rows[n], a = rows[n - 1], k = Math.atan2(b[0] - a[0], a[1] - b[1]), foot = (h, z) => round(-b[2] - h, b[2] + h, -w - 0.0022, w + 0.0022, 0.0045, 3).map(([p, x]) => [x, b[0] + p * Math.cos(k) + z * Math.sin(k), b[1] + p * Math.sin(k) - z * Math.cos(k)]); C.skin([foot(-0.004, -0.001), foot(0.002, 0), foot(0.0035, 0.004), foot(0.003, 0.011), foot(-0.002, 0.0128), foot(-b[2] + 0.0002, 0.013)], { ink: black, g: 'guard' });
            C.skin([out(0, 1), out(0, 0.94), out(0, 0.02)].map((r, i) => r.map(p => [p[0], p[1], p[2] + (i ? 0.0006 : 0)])), { ink: hole, g: 'dark' }); row(2, i => { const z = top[1] + 0.001 - i * 0.004, x = i ? -0.003 : 0.003; rod([x, top[0] - top[2] * 0.82, z], [x, top[0] + top[2] * 0.3, z], 0.0046, 0.0046, brass, 2, 10); rod([x, top[0] + top[2] * 0.3, z], [x, top[0] + top[2] * 0.82, z], 0.0042, 0.0016, '#A5603A', 2, 10); });
        });
        const grip = (y, ink = black, w = 0.029) => { const P = (a, z) => [y + a, z]; plate([P(0.026, 0.008), P(0.021, -0.012), P(0.021, -0.03), P(0.0115, -0.062), P(0.008, -0.088), P(-0.0395, -0.09), P(-0.042, -0.083), P(-0.03, -0.045), P(-0.0235, -0.012), P(-0.031, 0.008)], w, ink, 'guard', 0, 0.0052); };
        const guard = (y, z, ink = black) => { tube(rgBend([[0, y, z], [0, y - 0.002, z - 0.03], [0, y + 0.046, z - 0.033], [0, y + 0.058, z - 0.012], [0, y + 0.058, z]], 0.4, 4), () => [0.0052, 0.0022], { side: [1, 0, 0], n: 10, ink, g: 2 }); chain([[0, y + 0.027, z + 0.002], [0, y + 0.021, z - 0.012], [0, y + 0.026, z - 0.022]], 0.0028, '#3A3B42', 2); };
        let held = [rgBox([0, -0.068, -0.04], [0.0135, 0.0245, 0.05], -0.17)], fore = null;
        // The short one and the long one are built alike: L.
        const carbine = L => {
            const { tan, g0, g1, muz, y0 } = L, z = 0.029;
            bar(slab(0.0178, 0.012, 0.0515, 0.008, 0.002), y0, g0, L.top, 2, 0.0016); bar(slab(0.0165, -0.013, 0.014, 0.002, 0.004), -0.118, 0.012, L.low, L.stuff, 0.0018); bar([[-0.0182, -0.052], [0.0182, -0.052], [0.0172, 0.013], [-0.0172, 0.013]], 0.012, 0.012 + L.well, L.low, L.stuff, 0.002); bar([[-0.0196, -0.058], [0.0196, -0.058], [0.0186, -0.046], [-0.0186, -0.046]], 0.009, 0.015 + L.well, L.low, L.stuff, 0.002);
            // Handguard, rail, barrel, muzzle.
            bar(slab(L.wide, 0.002, 0.0515, 0.0085, 0.0085), g0, g1, tan, L.stuff, 0.002); bar(slab(L.wide + 0.001, 0.004, 0.0505, 0.0085, 0.0085), g0 - 0.002, g0 + 0.007, black, 2); slots(g0 + 0.017, L.slots, L.wide, 0.0265); both(s => row(L.slots, i => rod([s * (L.wide - 0.004), g0 + 0.027 + i * 0.036, 0.0475], [s * (L.wide - 0.0015), g0 + 0.027 + i * 0.036, 0.0497], 0.0045, 0.0045, hole, 'dark', 10, 0))); rail(y0 + 0.004, g1 - 0.002, 0.0555);
            rod([0, g1 - 0.01, z], [0, muz - 0.034, z], 0.0078, 0.0078, '#34363C', 2, 16); rod([0, muz - 0.036, z], [0, muz, z], 0.0112, 0.0112, black, 2, 18, 0.0016); row(3, i => rod([0, muz - 0.028 + i * 0.0085, z], [0, muz - 0.0245 + i * 0.0085, z], 0.01135, 0.01135, hole, 'dark', 18, 0)); rod([0, muz - 0.0005, z], [0, muz + 0.0003, z], 0.0056, 0.0056, hole, 'dark', 14, 0);
            // What the hand works on the left: the charging handle in its slot, the bolt catch, the selector; on the right the port and the magazine's button.
            plate(round(0.004, g0 - 0.006, 0.0335, 0.0405, 0.0034), 0.0006, hole, 'dark', -0.0179, 0); in_(6, () => { rod([-0.014, g0 - 0.015, 0.037], [-0.029, g0 - 0.015, 0.037], 0.0036, 0.0036, steel, 2, 12); tube([[-0.0255, g0 - 0.015, 0.037], [-0.0385, g0 - 0.013, 0.037]], k => 0.0062 + 0.0008 * k, { side: [0, 1, 0], n: 12, ink: black, g: 'guard' }); });
            plate([[-0.016, -0.004], [0.004, -0.002], [0.004, 0.012], [-0.004, 0.018], [-0.016, 0.012]], 0.0036, grey, 2, -0.0182); both(s => { rod([s * 0.0165, -0.082, 0.001], [s * 0.0192, -0.082, 0.001], 0.0058, 0.0058, grey, 2, 14); plate([[-0.085, -0.002], [-0.062, 0.002], [-0.062, 0.0055], [-0.085, 0.0045]], 0.0036, grey, 2, s * 0.0198); [[-0.104, -0.004], [0.004, -0.0085]].forEach(([y, h]) => rod([s * 0.016, y, h], [s * 0.0176, y, h], 0.0034, 0.0034, steel, 2, 12)); }); rod([0.0165, 0.006, -0.006], [0.0205, 0.006, -0.006], 0.0052, 0.0052, grey, 2, 12); plate(round(-0.05, 0.022, 0.017, 0.037, 0.003), 0.0008, hole, 'dark', 0.0178, 0); plate(round(-0.047, 0.02, 0.02, 0.0345, 0.0025), 0.0008, steel, 2, 0.0179, 0.0002); plate([[-0.054, 0.015], [-0.045, 0.015], [-0.05, 0.04], [-0.062, 0.04]], 0.006, L.top, 2, 0.02);
            row(L.lines, i => both(s => plate([[y0 + 0.012 + i * 0.0125, 0.017], [y0 + 0.0155 + i * 0.0125, 0.017], [y0 + 0.0225 + i * 0.0125, 0.0325], [y0 + 0.019 + i * 0.0125, 0.0325]], 0.0008, hole, 'dark', s * 0.0178, 0)));
            grip(-0.06); guard(-0.034, -0.011); mag(L.mag, 0.0128, L.clip); if (L.dot === undefined) acog(0.0585); else dot(L.dot, 0.0585);
        };
        if (smg) {
            carbine({ y0: -0.15, g0: 0.092, g1: 0.226, muz: 0.268, wide: 0.0205, well: 0.052, slots: 3, lines: 5, tan: '#3A3C42', top: '#33353B', low: '#26272C', clip: '#2B2C31', stuff: 'poly', dot: -0.012, mag: [[0.0385, 0.004, 0.0185], [0.0385, -0.03, 0.0185], [0.0395, -0.06, 0.0185], [0.043, -0.09, 0.0182], [0.049, -0.118, 0.018], [0.0565, -0.142, 0.0178]] });
            // A folding stock: two arms, a pad.
            bar(slab(0.0168, 0.008, 0.046, 0.007, 0.004), -0.163, -0.15, black, 2, 0.002); both(s => rod([s * 0.0105, -0.16, 0.034], [s * 0.0105, -0.292, 0.034], 0.0056, 0.0056, grey, 2, 12)); plate([[-0.28, 0.048], [-0.302, 0.048], [-0.309, 0.03], [-0.306, -0.07], [-0.296, -0.078], [-0.29, -0.07], [-0.288, 0.012]], 0.031, black, 'guard', 0, 0.004); bar(slab(0.0165, 0.041, 0.0475, 0.004), -0.285, -0.2, black, 'guard', 0.002);
            fore = rgBox([0, 0.16, 0.026], [0.0205, 0.07, 0.024]);
        } else if (rifle) {
            carbine({ y0: -0.165, g0: 0.1, g1: 0.352, muz: 0.45, wide: 0.0215, well: 0.066, slots: 6, lines: 5, tan: '#8D7B58', top: '#84734F', low: '#7C6C4B', clip: '#2B2C31', stuff: 'poly', mag: [[0.0455, 0.004, 0.0255], [0.046, -0.035, 0.0255], [0.05, -0.07, 0.0253], [0.0585, -0.105, 0.025], [0.071, -0.138, 0.0247], [0.086, -0.166, 0.0243]] });
            rod([0, -0.165, 0.03], [0, -0.31, 0.03], 0.0145, 0.0145, '#34363C', 2, 18); plate([[-0.215, 0.05], [-0.372, 0.052], [-0.384, 0.044], [-0.388, -0.072], [-0.366, -0.08], [-0.33, -0.03], [-0.25, -0.004], [-0.215, 0.008]], 0.033, '#8D7B58', 'poly', 0, 0.006); plate([[-0.383, 0.05], [-0.398, 0.046], [-0.402, -0.074], [-0.386, -0.082]], 0.036, black, 'guard', 0, 0.004); bar(slab(0.018, 0.047, 0.0555, 0.006), -0.34, -0.225, '#8D7B58', 'poly', 0.003);
            // A light on its left, a vertical stop under it.
            rod([-0.029, 0.27, 0.035], [-0.029, 0.335, 0.035], 0.0088, 0.0088, black, 2, 16); rod([-0.029, 0.33, 0.035], [-0.029, 0.352, 0.035], 0.0092, 0.0118, black, 2, 16); rod([-0.029, 0.3515, 0.035], [-0.029, 0.3525, 0.035], 0.0096, 0.0096, '#5E6A7C', 'poly', 16, 0); plate([[0.29, 0.028], [0.318, 0.028], [0.318, 0.042], [0.29, 0.042]], 0.012, black, 'guard', -0.0235);
            fore = rgBox([0, 0.23, 0.026], [0.0215, 0.13, 0.025]);
        } else if (shot) {
            const olive = '#4A4C40', z = 0.036;
            bar(slab(0.0182, -0.008, 0.052, 0.012, 0.007), -0.135, 0.122, '#2E3036', 2, 0.002); rod([0, 0.12, z], [0, 0.56, z], 0.0115, 0.0112, '#34363C', 2, 18); rod([0, 0.558, z], [0, 0.5604, z], 0.0092, 0.0092, hole, 'dark', 16, 0); rod([0, 0.12, 0.006], [0, 0.515, 0.006], 0.0122, 0.0122, '#2A2B31', 2, 18); rod([0, 0.512, 0.006], [0, 0.532, 0.006], 0.0136, 0.0128, black, 2, 18); bar(slab(0.0125, -0.004, 0.046, 0.005, 0.005), 0.485, 0.499, black, 2, 0.0014);
            // The shield over the barrel, its holes; the sights: a ring behind, a lit bead in front.
            tube([[0, 0.13, z], [0, 0.44, z]], () => 0.0148, { side: [1, 0, 0], n: 20, ink: '#24262B', g: 'steel', ends: 0 }); row(9, i => [-0.9, 0, 0.9].forEach(t => { const u = [Math.sin(t), 0, Math.cos(t)], p = rgAdd([0, 0.156 + i * 0.031, z], u, 0.0142); rod(p, rgAdd(p, u, 0.0009), 0.0058, 0.0058, hole, 'dark', 10, 0); }));
            rail(-0.12, 0.075, 0.0555); bar(slab(0.012, 0.058, 0.066, 0.003), -0.098, -0.072, black, 2); frame(round(-0.0095, 0.0095, 0.064, 0.0845, 0.009, 5), round(-0.0062, 0.0062, 0.0678, 0.0802, 0.0061, 5), -0.089, -0.083, black, 2); both(s => plate([[-0.096, 0.062], [-0.076, 0.062], [-0.081, 0.084], [-0.089, 0.084]], 0.0024, black, 2, s * 0.0118));
            bar([[-0.0035, 0.046], [0.0035, 0.046], [0.0016, 0.071], [-0.0016, 0.071]], 0.532, 0.548, black, 2); rod([0, 0.5312, 0.0725], [0, 0.55, 0.0725], 0.0021, 0.0021, '#FF6A3C', 3, 8); bar(slab(0.004, 0.044, 0.05, 0.002), 0.525, 0.553, black, 2);
            // The pump, grooved, on its two bars.
            in_(6, () => { rod([0, 0.238, 0.006], [0, 0.372, 0.006], 0.0212, 0.0212, olive, 'guard', 20, 0.003); row(9, i => rod([0, 0.252 + i * 0.0125, 0.006], [0, 0.2585 + i * 0.0125, 0.006], 0.0228, 0.0228, olive, 'guard', 20, 0.0012)); both(s => bar([[s * 0.0135, 0.012], [s * 0.0165, 0.012], [s * 0.0165, 0.02], [s * 0.0135, 0.02]], 0.1, 0.24, steel, 2)); }); plate(round(-0.046, 0.034, 0.014, 0.038, 0.004), 0.0008, hole, 'dark', 0.0182, 0); in_(1, () => plate(round(-0.043, 0.031, 0.0165, 0.0355, 0.003), 0.0008, '#8A8D96', 2, 0.0184, 0.0002)); plate(round(-0.02, 0.06, -0.0102, 0.0102, 0.004).map(([y, x]) => [y, x - 0.008]), 0.016, hole, 'dark');
            // Six more on its flank.
            plate(round(-0.092, 0.062, -0.004, 0.044, 0.004), 0.004, black, 'guard', -0.0202, 0.0012); row(6, i => { const y = -0.079 + i * 0.0255; rod([-0.0315, y, -0.012], [-0.0315, y, 0.003], 0.0104, 0.0104, brass, 2, 14); rod([-0.0315, y, 0.002], [-0.0315, y, 0.052], 0.0099, 0.0099, '#8E2A22', 'poly', 14, 0.0016); }); plate(round(-0.092, 0.062, 0.012, 0.03, 0.003), 0.0032, '#2A2620', 'web', -0.0425, 0.0008);
            grip(-0.06, olive); guard(-0.034, -0.007); plate([[-0.13, 0.044], [-0.36, 0.036], [-0.366, -0.084], [-0.34, -0.092], [-0.25, -0.03], [-0.13, -0.006]], 0.034, olive, 'poly', 0, 0.007); plate([[-0.36, 0.038], [-0.382, 0.034], [-0.388, -0.086], [-0.364, -0.094]], 0.037, black, 'guard', 0, 0.005);
            in_(7, () => { rod([0.0, 0.004, -0.0185], [0.0, 0.02, -0.0185], 0.0104, 0.0104, brass, 2, 14); rod([0.0, 0.019, -0.0185], [0.0, 0.066, -0.0185], 0.0099, 0.0099, '#8E2A22', 'poly', 14, 0.0016); });
            fore = p => Math.hypot(p[0], p[2] - 0.006) - 0.0222;
        } else if (bolt) {
            const olive = '#5C6246', dark = '#444A34';
            rod([0, 0.15, 0.036], [0, 0.72, 0.036], 0.0125, 0.0098, '#3A3C42', 2, 18, 0); rod([0, 0.72, 0.036], [0, 0.8, 0.036], 0.0165, 0.0165, grey, 2, 18); [0.735, 0.757, 0.779].forEach(y => both(s => plate([[y - 0.005, 0.028], [y + 0.005, 0.028], [y + 0.005, 0.044], [y - 0.005, 0.044]], 0.002, hole, 'dark', s * 0.0162, 0))); rod([0, 0.799, 0.036], [0, 0.8005, 0.036], 0.0062, 0.0062, hole, 'dark', 12, 0);
            bar(slab(0.0185, 0.012, 0.054, 0.008), -0.125, 0.16, steel, 2, 0.0016); plate([[-0.035, 0.03], [0.062, 0.03], [0.062, 0.05], [-0.035, 0.05]], 0.001, hole, 'dark', 0.0185, 0); rail(-0.112, 0.152, 0.057);
            bar(slab(0.0245, -0.02, 0.026, 0.009, 0.007), 0.09, 0.43, olive, 'poly', 0.003); bar(slab(0.023, -0.022, 0.02, 0.005, 0.004), -0.13, 0.09, olive, 'poly', 0.002); slots(0.27, 4, 0.0246, 0.004, 0.024, 0.034);
            plate([[-0.12, 0.03], [-0.42, 0.036], [-0.42, -0.012], [-0.3, -0.012], [-0.12, -0.012]], 0.036, olive, 'poly', 0, 0.005); plate([[-0.3, -0.01], [-0.42, -0.01], [-0.42, -0.1], [-0.37, -0.1]], 0.036, olive, 'poly', 0, 0.004); plate([[-0.1, -0.084], [-0.38, -0.098], [-0.38, -0.076], [-0.09, -0.066]], 0.03, olive, 'poly', 0, 0.004); plate([[-0.42, 0.036], [-0.438, 0.034], [-0.438, -0.1], [-0.42, -0.1]], 0.038, black, 'guard', 0, 0.004); bar(slab(0.02, 0.034, 0.05, 0.007), -0.36, -0.19, dark, 'guard', 0.003);
            grip(-0.06, dark, 0.031); guard(-0.034, -0.016); plate([[0.022, -0.018], [0.098, -0.018], [0.098, -0.072], [0.026, -0.066]], 0.026, '#26272C', 'guard', 0, 0.002);
            both(s => rod([s * 0.013, 0.41, -0.024], [s * 0.017, 0.2, -0.034], 0.0052, 0.0052, grey, 2, 10)); scope(-0.2, 0.098, 1);
            // The bolt, and its handle down at rest.
            in_(1, () => { rod([0, -0.128, 0.038], [0, -0.155, 0.038], 0.0125, 0.011, '#8A8D96', 2, 18); plate([[-0.03, 0.032], [0.058, 0.032], [0.058, 0.0485], [-0.03, 0.0485]], 0.001, '#8A8D96', 2, 0.0187, 0); }); in_(6, () => { rod([0.017, -0.062, 0.038], [0.044, -0.074, 0.018], 0.0048, 0.0052, '#8A8D96', 2, 12); tube([[0.044, -0.074, 0.018], [0.05, -0.0775, 0.0125]], () => 0.0096, { side: [0, 1, 0], n: 14, ink: black, g: 'steel' }); }); C.mid[6] = [0, -0.062, 0.038];
            in_(7, () => { rod([0.034, -0.022, 0.05], [0.034, 0.02, 0.05], 0.0058, 0.0058, brass, 2, 12); rod([0.034, 0.02, 0.05], [0.034, 0.028, 0.05], 0.0058, 0.0042, brass, 2, 12, 0); rod([0.034, 0.028, 0.05], [0.034, 0.05, 0.05], 0.0041, 0.0008, '#A5603A', 2, 12, 0); });
            fore = rgBox([0, 0.27, 0.003], [0.0245, 0.17, 0.023]);
        } else if (lynx) {
            const tan = '#8F7D58', dark = '#75674A';
            // The whole barrel slides home into the shroud with each shot.
            in_(1, () => { rod([0, 0.18, 0.022], [0, 0.74, 0.022], 0.0155, 0.0142, '#3A3C42', 2, 18, 0); bar([[-0.03, 0.006], [-0.02, -0.004], [0.02, -0.004], [0.03, 0.006], [0.03, 0.038], [0.02, 0.048], [-0.02, 0.048], [-0.03, 0.038]], 0.735, 0.855, grey, 2, 0.002); [0.757, 0.789, 0.821].forEach(y => both(s => plate([[y - 0.009, 0.01], [y + 0.007, 0.01], [y + 0.012, 0.034], [y - 0.004, 0.034]], 0.002, hole, 'dark', s * 0.0302, 0))); rod([0, 0.854, 0.022], [0, 0.8555, 0.022], 0.0085, 0.0085, hole, 'dark', 14, 0); });
            bar(slab(0.027, -0.022, 0.06, 0.011, 0.004), -0.43, 0.1, tan, 2, 0.0024); bar(slab(0.0285, -0.014, 0.054, 0.011, 0.008), 0.1, 0.38, dark, 'poly', 0.003); slots(0.135, 4, 0.0286, 0.02, 0.034, 0.056);
            rail(-0.2, 0.34, 0.063); plate([[-0.42, 0.058], [-0.23, 0.058], [-0.245, 0.074], [-0.41, 0.074]], 0.038, black, 'guard', 0, 0.005); plate([[-0.43, 0.06], [-0.455, 0.056], [-0.455, -0.07], [-0.43, -0.074]], 0.046, black, 'guard', 0, 0.006); plate([[-0.43, -0.018], [-0.43, -0.074], [-0.37, -0.066], [-0.33, -0.018]], 0.042, tan, 2, 0, 0.003);
            in_(2, () => { plate([[-0.243, 0.0], [-0.142, 0.0], [-0.13, -0.122], [-0.238, -0.13]], 0.036, '#3A3C42', 2, 0, 0.004); plate([[-0.24, -0.126], [-0.128, -0.118], [-0.127, -0.13], [-0.24, -0.139]], 0.041, black, 'guard', 0, 0.003); both(s => row(3, i => plate([[-0.226 + i * 0.03, -0.03], [-0.22 + i * 0.03, -0.03], [-0.216 + i * 0.03, -0.112], [-0.222 + i * 0.03, -0.112]], 0.002, '#3A3C42', 2, s * 0.018, 0.0008))); rod([0, -0.232, 0.004], [0, -0.18, 0.004], 0.0098, 0.0098, brass, 2, 14); rod([0, -0.18, 0.004], [0, -0.148, 0.004], 0.0066, 0.0016, '#A5603A', 2, 12); }); C.mid[2] = [0, -0.19, -0.03];
            both(s => plate([[-0.262, -0.02], [-0.246, -0.02], [-0.246, -0.044], [-0.258, -0.04]], 0.006, tan, 2, s * 0.022)); plate(round(-0.17, 0.05, 0.03, 0.042, 0.005), 0.0008, hole, 'dark', -0.0271, 0); in_(6, () => { rod([-0.02, 0.03, 0.036], [-0.045, 0.03, 0.036], 0.0052, 0.0052, '#8A8D96', 2, 14); tube([[-0.038, 0.03, 0.036], [-0.058, 0.032, 0.036]], () => 0.0088, { side: [0, 1, 0], n: 14, ink: black, g: 'guard' }); });
            grip(-0.058, black, 0.031); guard(-0.034, -0.018); chain([[0, 0.24, 0.058], [0, 0.25, 0.1], [0, 0.35, 0.1], [0, 0.365, 0.05]], 0.0062, black, 'guard', 12); both(s => rod([s * 0.021, 0.36, -0.016], [s * 0.025, 0.14, -0.03], 0.0062, 0.0062, grey, 2, 10)); scope(-0.2, 0.112, 1.12);
            fore = rgBox([0, 0.24, 0.02], [0.0285, 0.14, 0.034]);
        } else if (kind === 'eagle') {
            // The big one, in brushed steel: a wedge of a barrel that stands still, vents at its muzzle and teeth along its top; the slide is a tall block behind it, with an arm along each flank.
            const satin = '#A9ADB5', shade = '#8E929B', dim = '#5C6068', ring = (y, p, f = () => 0) => p.concat(p.slice().reverse().map(([x, z]) => [-x, z])).map(([x, z]) => [x, y + f(z), z]);
            const wedge = [[0.0128, 0.0240], [0.0163, 0.0300], [0.0163, 0.0440], [0.0088, 0.0655]], barrel = [[0.0142, 0.0300], [0.0142, 0.0450], [0.0085, 0.0650]], breech = [[0.0158, 0.0300], [0.0158, 0.0565], [0.0083, 0.0646]];
            C.loft([ring(0.118, wedge), ring(0.1425, wedge, z => (z - 0.024) * 0.217)], satin, 2, 0.0013); C.loft([ring(-0.012, breech), ring(0.0165, breech), ring(0.0290, barrel), ring(0.1185, barrel)], satin, 2, 0.0013);
            rod([0, 0.139, 0.0465], [0, 0.1487, 0.0465], 0.0094, 0.0092, shade, 2, 22, 0.0008); rod([0, 0.1480, 0.0465], [0, 0.1491, 0.0465], 0.0064, 0.0064, hole, 'dark', 18, 0); rod([0, 0.139, 0.0312], [0, 0.1452, 0.0312], 0.0052, 0.0050, dim, 2, 14);
            row(4, i => both(s => bar([[s * 0.01476, 0.0490], [s * 0.01005, 0.0625], [s * 0.0080, 0.0620], [s * 0.0127, 0.0485]], 0.1262 + i * 0.0058, 0.1290 + i * 0.0058, hole, 'dark', 0)));
            bar([[-0.0084, 0.0640], [0.0084, 0.0640], [0.0079, 0.0664], [-0.0079, 0.0664]], 0.031, 0.1255, satin, 2, 0.0005); row(13, i => bar([[-0.0079, 0.0660], [0.0079, 0.0660], [0.0070, 0.0690], [-0.0070, 0.0690]], 0.0325 + i * 0.0072, 0.0367 + i * 0.0072, shade, 2, 0.0006));
            // The slide: g 4 and 5 go with it. Its rear falls away to the hammer; what goes round the hammer is dark.
            const back = k => [[0.0172, 0.0246], [0.0172, 0.0535], [0.0144, 0.0608], [0.0088, 0.0665]].map(([x, z]) => [x, 0.0246 + (z - 0.0246) * k]);
            C.loft([[-0.0125, 1], [-0.0800, 1], [-0.0880, 0.955], [-0.0942, 0.84], [-0.0984, 0.62], [-0.1008, 0.30]].map(([y, k]) => ring(y, back(k))), satin, 5, 0.0014); both(s => bar([[s * 0.0128, 0.0246], [s * 0.0172, 0.0246], [s * 0.0172, 0.0436], [s * 0.0152, 0.0462], [s * 0.0128, 0.0462]], -0.013, 0.1176, satin, 5, 0.0009));
            in_(1, () => { plate([[-0.0905, 0.0638], [-0.0950, 0.0598], [-0.0991, 0.0504], [-0.1014, 0.0374], [-0.1014, 0.0252], [-0.0900, 0.0252], [-0.0850, 0.0500]], 0.0092, hole, 'dark', 0, 0); plate([[-0.0890, 0.0648], [-0.0912, 0.0634], [-0.0860, 0.0560]], 0.0064, hole, 'dark', 0, 0); rod([0, -0.0940, 0.0560], [0, -0.0982, 0.0548], 0.0021, 0.0019, '#8A8D96', 5, 12, 0.0004); both(s => bar([[s * 0.0046, 0.0318], [s * 0.0128, 0.0318], [s * 0.0128, 0.0326], [s * 0.0046, 0.0326]], -0.1015, -0.0990, hole, 4, 0)); rod([0, -0.0130, 0.0480], [0, 0.0060, 0.0480], 0.0096, 0.0092, '#8A8D96', 2, 18, 0.0008); }); plate(round(-0.0110, 0.0150, 0.0462, 0.0560, 0.0015), 0.0008, hole, 'dark', 0.0157, 0); plate(round(-0.0085, 0.0135, 0.0478, 0.0548, 0.0012), 0.0008, '#C9CCD2', 2, 0.0159, 0);
            // Its ribs, slanted; the safety, a wing on either side that turns on a disc, a red dot under it.
            both(s => {
                plate([[-0.0194, 0.0526], [-0.0582, 0.0526], [-0.0660, 0.0258], [-0.0272, 0.0258]], 0.0006, dim, 5, s * 0.0171, 0); row(9, i => plate([[-0.0199 - i * 0.00435, 0.0522], [-0.0226 - i * 0.00435, 0.0522], [-0.0302 - i * 0.00435, 0.0262], [-0.0275 - i * 0.00435, 0.0262]], 0.0018, satin, 5, s * 0.0174, 0.0005));
                plate([[-0.0560, 0.0580], [-0.0685, 0.0588], [-0.0795, 0.0597], [-0.0872, 0.0558], [-0.0884, 0.0500], [-0.0835, 0.0446], [-0.0735, 0.0446], [-0.0645, 0.0486], [-0.0568, 0.0508]], 0.0044, black, 5, s * 0.0192, 0.0012); rod([s * 0.0172, -0.0795, 0.0520], [s * 0.0226, -0.0795, 0.0520], 0.0062, 0.0058, grey, 5, 18); plate([[-0.0838, 0.0514], [-0.0752, 0.0514], [-0.0752, 0.0526], [-0.0838, 0.0526]], 0.0005, hole, 4, s * 0.0226, 0); rod([s * 0.0168, -0.0672, 0.0418], [s * 0.0176, -0.0672, 0.0418], 0.0012, 0.0012, '#C8382E', 4, 10, 0);
            });
            // The hammer, its spur up; the tail over your hand and the bow under it.
            plate([[-0.0985, 0.0300], [-0.0980, 0.0495], [-0.1022, 0.0540], [-0.1100, 0.0582], [-0.1128, 0.0560], [-0.1085, 0.0475], [-0.1065, 0.0300]], 0.0084, black, 2, 0, 0.0012); row(6, i => plate([[-0.1131 + i * 0.00075, 0.0549 - i * 0.0014], [-0.1127 + i * 0.00075, 0.0549 - i * 0.0014], [-0.1127 + i * 0.00075, 0.0556 - i * 0.0014], [-0.1131 + i * 0.00075, 0.0556 - i * 0.0014]], 0.0080, '#4A4D55', 1, 0, 0));
            tube([[0, -0.088, 0.0205], [0, -0.103, 0.0214], [0, -0.117, 0.0200], [0, -0.1275, 0.0212]], k => [0.0118 - 0.0046 * k, 0.0034 - 0.0016 * k], { side: [1, 0, 0], n: 16, ink: shade, g: 2 }); tube(rgBend([[0, -0.1080, 0.0186], [0, -0.0940, 0.0085], [0, -0.0862, -0.0150]], 0.45, 5), k => [0.0098 + 0.0008 * k, 0.0030], { side: [1, 0, 0], n: 16, ink: shade, g: 2 });
            // The frame, a rail for a lamp under it, the squared guard.
            bar(slab(0.0126, 0.0095, 0.0250, 0.002, 0.003), -0.0945, 0.0165, shade, 2, 0.0014); bar(slab(0.0126, 0.0180, 0.0250, 0.002, 0.002), 0.0150, 0.1290, shade, 2, 0.0012); bar([[-0.0100, 0.0152], [0.0100, 0.0152], [0.0116, 0.0170], [0.0116, 0.0186], [-0.0116, 0.0186], [-0.0116, 0.0170]], 0.0175, 0.1270, '#34363C', 2, 0.0006); row(14, i => bar([[-0.0094, 0.0128], [0.0094, 0.0128], [0.0104, 0.0140], [0.0104, 0.0156], [-0.0104, 0.0156], [-0.0104, 0.0140]], 0.0210 + i * 0.0074, 0.0254 + i * 0.0074, '#34363C', 2, 0.0005));
            tube(rgBend([[0, 0.0112, 0.0190], [0, 0.0116, -0.0142], [0, -0.0262, -0.0142], [0, -0.0370, -0.0080]], 0.22, 4), () => [0.0054, 0.0023], { side: [1, 0, 0], n: 12, ink: shade, g: 2 }); chain([[0, -0.0195, 0.0165], [0, -0.0258, 0.0020], [0, -0.0182, -0.0092]], 0.0031, black, 2);
            plate([[-0.0225, 0.0130], [-0.0322, -0.0085], [-0.0368, -0.0200], [-0.0444, -0.0780], [-0.1000, -0.0780], [-0.0880, -0.0380], [-0.0850, -0.0100], [-0.0930, 0.0130]], 0.0226, shade, 2, 0, 0.0046); plate([[-0.0436, -0.0775], [-0.1020, -0.0775], [-0.1030, -0.0862], [-0.0418, -0.0862]], 0.0326, shade, 2, 0, 0.0026);
            // One piece of pebbled rubber from cheek to cheek round the back; screws; what the fingers work.
            const rub = [[-0.0370, 0.0105], [-0.0415, -0.0200], [-0.0484, -0.0772], [-0.1022, -0.0772], [-0.0965, -0.0560], [-0.0908, -0.0330], [-0.0882, -0.0090], [-0.0915, 0.0105]], inn = (d, x) => rub.map(([y, z]) => { const cy = -0.0665 + 0.15 * (z + 0.034), cz = -0.034; return [x, y + (cy - y) * d / 0.026, z + (cz - z) * d / 0.044]; });
            C.loft([inn(0.0060, -0.0176), inn(0.0018, -0.0166), inn(0, -0.0135), inn(0, 0.0135), inn(0.0018, 0.0166), inn(0.0060, 0.0176)], '#202125', 'rubber', 0.0016); both(s => { rod([s * 0.0172, -0.0830, -0.0640], [s * 0.0180, -0.0830, -0.0640], 0.0030, 0.0028, dim, 2, 12); rod([s * 0.0120, 0.0100, 0.0135], [s * 0.0148, 0.0100, 0.0135], 0.0044, 0.0042, black, 2, 14); });
            plate([[-0.0275, 0.0208], [-0.0535, 0.0228], [-0.0650, 0.0208], [-0.0650, 0.0166], [-0.0335, 0.0155]], 0.0036, black, 2, -0.0142, 0.0008); rod([-0.0110, -0.0325, -0.0085], [-0.0152, -0.0325, -0.0085], 0.0046, 0.0044, black, 2, 14); rod([0.0110, -0.0325, -0.0085], [0.0124, -0.0325, -0.0085], 0.0034, 0.0032, black, 2, 12);
            in_(2, () => { plate([[-0.0750, 0.004], [-0.0370, 0.004], [-0.0510, -0.0870], [-0.0890, -0.0870]], 0.0225, dim, 2, 0, 0.002); plate(round(-0.0985, -0.0462, -0.0945, -0.0866, 0.0025), 0.0296, black, 'guard', 0, 0.002); rod([0, -0.069, 0.008], [0, -0.044, 0.009], 0.0068, 0.0068, brass, 2, 12); rod([0, -0.044, 0.009], [0, -0.033, 0.0095], 0.0064, 0.0036, '#A5603A', 2, 12); }); C.mid[2] = [0, -0.06, -0.02];
            // Its sights: a wide low block, its ears cut, its face ribbed; the post in front with an orange ring round its light.
            const lamp = (x, y, z, q, ring_, ink, g) => { rod([x, y, z], [x, y - 0.0004, z], q, q, ring_, g ? 4 : 1, 14, 0); rod([x, y - 0.0003, z], [x, y - 0.0006, z], q * 0.6, q * 0.6, ink, g ? 6 : 3, 10, 0); };
            bar([[-0.0124, 0.0640], [0.0124, 0.0640], [0.0118, 0.0664], [-0.0118, 0.0664]], -0.0830, -0.0690, black, 4, 0.0006); plate([[-0.0835, 0.0650], [-0.0835, 0.0686], [-0.0765, 0.0686], [-0.0695, 0.0660]], 0.0062, black, 4, 0, 0); both(s => { C.loft([[0.0030, 0], [0.0078, 0], [0.0117, 0.0034]].map(([x, d]) => [[-0.0835, 0.0650], [-0.0835, 0.0730 - d], [-0.0775, 0.0730 - d], [-0.0695, 0.0660]].map(([y, z]) => [s * x, y, z])), black, 4, 0.0004, [1, 0]); row(8, i => bar([[s * 0.0031, 0.0656 + i * 0.0008], [s * 0.0104, 0.0656 + i * 0.0008], [s * 0.0104, 0.0659 + i * 0.0008], [s * 0.0031, 0.0659 + i * 0.0008]], -0.0836, -0.0834, '#34363C', 4, 0)); lamp(s * 0.0066, -0.0835, 0.0702, 0.0016, '#D9DCE2', '#3BE58A', 1); });
            plate([[0.1320, 0.0650], [0.1445, 0.0650], [0.1430, 0.0692], [0.1385, 0.0728], [0.1325, 0.0728]], 0.0058, black, 2, 0, 0.0005); lamp(0, 0.1323, 0.0702, 0.0021, '#FF7A1C', '#D8FFB0');
            held = [rgBox([0, -0.0665, -0.04], [0.0158, 0.0262, 0.05], -0.15)]; fore = rgBox([0.003, -0.068, -0.045], [0.0290, 0.046, 0.05], -0.15);
        } else {
            // The 1911: blued steel, walnut on its grip. zc, r: the middle and the size of its bore's bed, round over the top.
            const blue = '#363A43', frm = '#2D3037', pin = '#4A4E57', bright = '#B4B7BF', wood = '#65402C', zc = 0.0405, r = 0.012, arc = (a, b, n, q = r, z = zc) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [q * Math.cos(t), z + q * Math.sin(t)]; }), ring = (y, p, f = () => 0) => p.map(([x, z]) => [x, y + f(z), z]);
            // The slide: g 4 and 5 go with it. Whole behind, a window on its right, and in front cut back at the sides, down to the tube of its spring.
            const whole = [[r, 0.0262], ...arc(0, 3.1416, 10), [-r, 0.0262]], open = [[r, 0.0262], [r, 0.0378], [0.00705, 0.0378], ...arc(0.9425, 3.1416, 7), [-r, 0.0262]], nose = t => [[0.0088, 0.0262], [t, 0.0263], [t, 0.0332], [r, 0.0352], ...arc(0, 3.1416, 10), [-r, 0.0352], [-t, 0.0332], [-t, 0.0263], [-0.0088, 0.0262], ...arc(3.1416, 6.2832, 6, 0.0088, 0.0268).slice(1, -1)];
            C.loft([ring(-0.0755, whole, z => 0.38 * (z - 0.0262)), ring(-0.0600, whole), ring(-0.0122, whole)], blue, 5, 0.0009, [0, 1]); C.loft([ring(-0.0122, open), ring(0.0195, open)], blue, 5, 0.0006, [1, 1]); C.loft([ring(0.0195, nose(r)), ring(0.0500, nose(r)), ring(0.0600, nose(0.0088)), ring(0.1140, nose(0.0088))], blue, 5, 0.0009, [1, 0]);
            in_(1, () => both(s => row(13, i => { const y = -0.0628 + i * 0.0024, p = [[r, 0.0282], ...arc(0, 0.62, 4)].map(([x, z]) => [s * (x + 0.0002), z]); C.skin([y, y + 0.0011].map(q => p.map(([x, z]) => [x, q, z])), { open: true, inn: [0, y, 0.036], ink: '#121317', g: 1 }); })));
            // Its back: the channel the hammer falls into, with the firing pin; the extractor's round end beside it; where it rides on the frame.
            const rear = (p, d, q, ink, g, b) => C.loft([d, q].map(v => p.map(([x, z]) => [x, -0.0755 + 0.38 * (z - 0.0262) - v, z])), ink, g, b), disc = (x, z, q) => Array.from({ length: 16 }, (_, i) => [x + q * Math.cos(i * 0.3927), z + q * Math.sin(i * 0.3927)]);
            in_(1, () => rear([[0.0043, 0.0264], [0.0043, 0.0512], [-0.0043, 0.0512], [-0.0043, 0.0264]], -0.0004, 0.0003, hole, 'dark', 0)); rear(disc(0, 0.0452, 0.0014), 0, 0.0007, bright, 5, 0.0002); rear(disc(0.0079, 0.0405, 0.0035), -0.0002, 0.0003, hole, 4, 0); rear(disc(0.0079, 0.0405, 0.0031), 0, 0.0006, pin, 5, 0.0003); both(s => { rear([[s * 0.0043, 0.0318], [s * 0.0098, 0.0318], [s * 0.0098, 0.0323], [s * 0.0043, 0.0323]], -0.0002, 0.0003, hole, 4, 0); rear([[s * 0.0093, 0.0264], [s * 0.0098, 0.0264], [s * 0.0098, 0.0322], [s * 0.0093, 0.0322]], -0.0002, 0.0003, hole, 4, 0); });
            // Its barrel, seen in the window and at the muzzle; the bushing round it, the plug under it.
            rod([0, -0.0118, 0.0400], [0, 0.0191, 0.0400], 0.0088, 0.0088, bright, 2, 20, 0.0004); rod([0, 0.0190, zc], [0, 0.1168, zc], 0.0072, 0.0072, bright, 2, 20, 0.0007); rod([0, 0.1160, zc], [0, 0.1172, zc], 0.0056, 0.0056, hole, 'dark', 18, 0); rod([0, 0.1130, zc], [0, 0.1156, zc], 0.0102, 0.0099, pin, 5, 22, 0.0007); rod([0, 0.1130, 0.0268], [0, 0.1151, 0.0268], 0.0072, 0.0068, pin, 5, 16, 0.0007); rod([0, 0.1146, 0.0268], [0, 0.1154, 0.0268], 0.0034, 0.0034, hole, 4, 10, 0);
            // The frame: its rails, the grip, the round guard, the trigger with three holes.
            bar([[-0.0066, 0.0166], [0.0066, 0.0166], [0.0099, 0.0196], [0.0099, 0.0264], [-0.0099, 0.0264], [-0.0099, 0.0196]], -0.0800, 0.0687, frm, 2, 0.0013); plate([[-0.0230, 0.0190], [-0.0262, -0.0045], [-0.0362, -0.0193], [-0.0490, -0.0818], [-0.1036, -0.0742], [-0.0872, -0.0256], [-0.0812, -0.0133], [-0.0812, -0.0010], [-0.0858, 0.0096], [-0.0870, 0.0190]], 0.0194, frm, 2, 0, 0.0042);
            tube(rgBend([[0, 0.0172, 0.0180], [0, 0.0170, 0.0010], [0, 0.0112, -0.0110], [0, -0.0010, -0.0136], [0, -0.0170, -0.0134], [0, -0.0300, -0.0095]], 0.45, 5), () => [0.0050, 0.0021], { side: [1, 0, 0], n: 12, ink: frm, g: 2 }); plate([[-0.0146, 0.0175], [-0.0207, 0.0175], [-0.0207, -0.0096], [-0.0172, -0.0110], [-0.0152, -0.0045], [-0.0143, 0.0043]], 0.0074, '#8E929B', 2, 0, 0.0010); row(3, i => both(s => rod([s * 0.0030, -0.0178, 0.0098 - i * 0.0050], [s * 0.0039, -0.0178, 0.0098 - i * 0.0050], 0.0015, 0.0015, hole, 'dark', 10, 0)));
            // What the thumb works on its left: the slide stop, the magazine's button, the safety; their pins on the right.
            plate([[0.0124, 0.0229], [0.0089, 0.0256], [-0.0140, 0.0256], [-0.0164, 0.0200], [0.0089, 0.0198]], 0.0026, pin, 2, -0.0110, 0.0007); plate([[-0.0130, 0.0261], [-0.0305, 0.0255], [-0.0305, 0.0194], [-0.0143, 0.0194]], 0.0044, pin, 2, -0.0119, 0.0008); row(4, i => plate([[-0.0165 - i * 0.0034, 0.0202], [-0.0178 - i * 0.0034, 0.0202], [-0.0178 - i * 0.0034, 0.0250], [-0.0165 - i * 0.0034, 0.0250]], 0.0005, hole, 1, -0.0141, 0));
            rod([-0.0095, 0.0089, 0.0222], [-0.0136, 0.0089, 0.0222], 0.0034, 0.0032, pin, 2, 14); rod([0.0095, 0.0089, 0.0222], [0.0112, 0.0089, 0.0222], 0.0030, 0.0028, pin, 2, 12); rod([-0.0092, -0.0281, -0.0060], [-0.0134, -0.0281, -0.0060], 0.0043, 0.0041, pin, 2, 16); rod([0.0092, -0.0281, -0.0060], [0.0108, -0.0281, -0.0060], 0.0038, 0.0036, pin, 2, 14);
            both(s => { plate([[-0.0608, 0.0229], [-0.0685, 0.0243], [-0.0904, 0.0190], [-0.0920, 0.0155], [-0.0875, 0.0132], [-0.0721, 0.0178], [-0.0633, 0.0192]], 0.0036, pin, 2, s * 0.0116, 0.0008); plate([[-0.0606, 0.0234], [-0.0690, 0.0248], [-0.0785, 0.0228], [-0.0785, 0.0194], [-0.0633, 0.0200]], 0.0082, pin, 2, s * 0.0141, 0.0011); row(5, i => rod([s * (0.0114 + i * 0.0014), -0.0787, 0.0205], [s * (0.0114 + i * 0.0014), -0.0787, 0.0220], 0.0004, 0.0004, hole, 1, 5, 0)); row(6, i => bar([[s * 0.0108, 0.0245 - i * 0.00035], [s * 0.0178, 0.0245 - i * 0.00035], [s * 0.0178, 0.0252 - i * 0.00035], [s * 0.0108, 0.0252 - i * 0.00035]], -0.0705 - i * 0.0014, -0.0700 - i * 0.0014, hole, 1, 0)); rod([s * 0.0095, -0.0877, 0.0162], [s * 0.0142, -0.0877, 0.0162], 0.0040, 0.0037, pin, 2, 14); });
            // The hammer's spur; the grip safety, its tail over the web of your hand; the ribbed housing down the back.
            plate([[-0.0750, 0.0240], [-0.0749, 0.0330], [-0.0806, 0.0408], [-0.0890, 0.0462], [-0.0950, 0.0478], [-0.0950, 0.0446], [-0.0892, 0.0412], [-0.0852, 0.0352], [-0.0832, 0.0240]], 0.0076, pin, 2, 0, 0.0011); row(5, i => bar(slab(0.0039, 0.0461 + i * 0.0004, 0.0472 + i * 0.0004, 0.0002), -0.0890 - i * 0.0013, -0.0884 - i * 0.0013, hole, 'dark', 0));
            tube([[0, -0.0800, 0.0178], [0, -0.0880, 0.0160], [0, -0.0970, 0.0142], [0, -0.1050, 0.0150]], k => [0.0092 - 0.0032 * k, 0.0034 - 0.0016 * k], { side: [1, 0, 0], n: 14, ink: frm, g: 2 }); tube(rgBend([[0, -0.0950, 0.0122], [0, -0.0838, 0.0040], [0, -0.0812, -0.0110], [0, -0.0868, -0.0262]], 0.45, 5), () => [0.0080, 0.0028], { side: [1, 0, 0], n: 14, ink: frm, g: 2 }); tube([[0, -0.0866, -0.0272], [0, -0.0948, -0.0505], [0, -0.1022, -0.0730]], () => [0.0076, 0.0026], { side: [1, 0, 0], n: 14, ink: '#24262B', g: 'web' });
            // Walnut, checkered but for a diamond round each screw.
            const cheek = [[-0.0315, 0.0162], [-0.0602, 0.0170], [-0.0922, -0.0706], [-0.0592, -0.0776], [-0.0446, -0.0256]], inn = (d, x) => cheek.map(([y, z]) => { const cz = -0.030, cy = -0.0612 + 0.33 * (z - cz); return [x, y + (cy - y) * d / 0.0155, z + (cz - z) * d / 0.045]; });
            both(s => { C.loft([inn(0, s * 0.0092), inn(0, s * 0.0128), inn(0.0014, s * 0.0150), inn(0.0044, s * 0.0162)], wood, 'wood', 0.0010); [[[-0.0410, 0.0112], [-0.0528, 0.0116], [-0.0545, 0.0060], [-0.0486, -0.0100], [-0.0424, 0.0040]], [[-0.0732, -0.0440], [-0.0808, -0.0600], [-0.0798, -0.0668], [-0.0692, -0.0690], [-0.0664, -0.0620]]].forEach(d => plate(d, 0.0016, '#7E5138', 'grain', s * 0.0163, 0.0005)); [[-0.0482, 0.0050], [-0.0740, -0.0608]].forEach(([y, z]) => { rod([s * 0.0160, y, z], [s * 0.0174, y, z], 0.0033, 0.0030, bright, 2, 16, 0.0004); plate([[y - 0.0026, z - 0.0013], [y - 0.0021, z - 0.0019], [y + 0.0026, z + 0.0013], [y + 0.0021, z + 0.0019]], 0.0003, hole, 1, s * 0.0174, 0); }); });
            // An extended magazine, for fifteen: it stands out below, a row of holes down its sides that show the rounds; a funnel for it at the foot of the grip.
            plate([[-0.0478, -0.0802], [-0.1046, -0.0722], [-0.1056, -0.0774], [-0.0480, -0.0855]], 0.0226, frm, 2, 0, 0.0016); in_(2, () => { plate([[-0.0674, 0.004], [-0.0380, 0.004], [-0.0764, -0.1277], [-0.1056, -0.1237]], 0.0142, '#A2A5AD', 2, 0, 0.0022); both(s => row(11, i => { const z = -0.0100 - i * 0.0108, y = -0.0539 + 0.295 * z; rod([s * 0.0068, y, z], [s * 0.0073, y, z], 0.0021, 0.0021, hole, 'dark', 10, 0); rod([s * 0.0070, y, z], [s * 0.0075, y, z], 0.0013, 0.0013, brass, 2, 8, 0); })); plate([[-0.0745, -0.1250], [-0.1070, -0.1205], [-0.1090, -0.1292], [-0.0755, -0.1340]], 0.0206, black, 'guard', 0, 0.0024); rod([0, -0.0640, 0.0066], [0, -0.0460, 0.0084], 0.0058, 0.0058, brass, 2, 12); rod([0, -0.0460, 0.0084], [0, -0.0370, 0.0092], 0.0056, 0.0030, '#A5603A', 2, 12); }); C.mid[2] = [0, -0.06, -0.02];
            // Its sights: a low block with a square notch, its face ribbed against glare; a post on a ramp. Three dots, white round a green light.
            const lamp = (x, y, z, q, ring_, ink, g) => { rod([x, y, z], [x, y - 0.0004, z], q, q, ring_, g ? 4 : 1, 14, 0); rod([x, y - 0.0003, z], [x, y - 0.0006, z], q * 0.6, q * 0.6, ink, g ? 6 : 3, 10, 0); };
            bar([[-0.0112, 0.0502], [0.0112, 0.0502], [0.0106, 0.0530], [-0.0106, 0.0530]], -0.0660, -0.0515, black, 4, 0.0006); plate([[-0.0665, 0.0520], [-0.0665, 0.0556], [-0.0600, 0.0556], [-0.0520, 0.0525]], 0.0062, black, 4, 0, 0); both(s => { C.loft([[0.0030, 0], [0.0088, 0], [0.0104, 0.0022]].map(([x, d]) => [[-0.0665, 0.0520], [-0.0665, 0.0598 - d], [-0.0612, 0.0598 - d], [-0.0520, 0.0526]].map(([y, z]) => [s * x, y, z])), black, 4, 0.0004, [1, 0]); row(8, i => bar([[s * 0.0031, 0.0524 + i * 0.0008], [s * 0.0100, 0.0524 + i * 0.0008], [s * 0.0100, 0.0527 + i * 0.0008], [s * 0.0031, 0.0527 + i * 0.0008]], -0.0666, -0.0664, '#34363C', 4, 0)); lamp(s * 0.0066, -0.0665, 0.0570, 0.0016, '#D9DCE2', '#3BE58A', 1); });
            plate([[0.0985, 0.0515], [0.0990, 0.0595], [0.1035, 0.0595], [0.1100, 0.0515]], 0.0054, black, 4, 0, 0.0004); lamp(0, 0.0988, 0.0572, 0.0018, '#F2F4F8', '#3BE58A', 1);
            held = [rgBox([0, -0.0665, -0.04], [0.0148, 0.0255, 0.05], -0.285)]; fore = rgBox([0.003, -0.068, -0.045], [0.0275, 0.045, 0.05], -0.285);
        }
        return { C, near: held[0], fore };
    }
    // The grenade, its middle at the origin. Parts: 2 its body (what flies: up to .body), 1 the spoon, 6 the ring and its pin. u: towards the spoon, which lies under the thumb
    // of the right hand; the ring is across from the palm, where the left one finds it.
    const RG_FUSE = -1.02, RG_RING = (() => { const c = Math.cos(RG_FUSE), s = Math.sin(RG_FUSE); return (u, w, z) => [u * c - w * s, u * s + w * c, z]; })();
    function rgNadeBody(C) {
        const { rod, tube } = C, at = RG_RING, R = 0.0318, olive = '#4E5230', gold = '#C99A1E', side = at(0, 1, 0), ball = (t, f, h = 0) => { const r = R + h; return [r * Math.cos(f) * Math.cos(t), r * Math.cos(f) * Math.sin(t), r * Math.sin(f) * 0.97]; };
        C.part = 2; const lat = [-88, -76, -64, -52, -40, -29, -19, -10, -2.4, -1, 1, 2.4, 9, 17, 25, 32, 32.4, 41.6, 42, 50, 59, 68].map(d => d * Math.PI / 180);
        // Two halves welded, a yellow band above the seam.
        C.skin(lat.map((f, i) => Array.from({ length: 30 }, (_, j) => ball(j / 30 * 6.2832, f, i === 9 || i === 10 ? 0.0007 : 0))), { g: i => [i >= 16 && i <= 17 ? gold : olive, 'paint'] });
        // Stencilled on it, towards you.
        const mark = (text, t0, f0, h) => { const F = { F: [[0, 0, 0, 2], [0, 2, 1, 2], [0, 1.1, 0.8, 1.1]], R: [[0, 0, 0, 2], [0, 2, 1, 2], [1, 2, 1, 1], [0, 1, 1, 1], [0.4, 1, 1, 0]], A: [[0, 0, 0.5, 2], [0.5, 2, 1, 0], [0.2, 0.7, 0.8, 0.7]], G: [[1, 2, 0, 2], [0, 2, 0, 0], [0, 0, 1, 0], [1, 0, 1, 1], [0.5, 1, 1, 1]], M: [[0, 0, 0, 2], [0, 2, 0.5, 1], [0.5, 1, 1, 2], [1, 2, 1, 0]], 6: [[1, 2, 0, 2], [0, 2, 0, 0], [0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1]], 7: [[0, 2, 1, 2], [1, 2, 0.4, 0]] };
            [...text].forEach((c, i) => (F[c] || []).forEach(([x0, y0, x1, y1]) => { const k = h / 2, x = i * 1.55 - text.length * 0.775 + 0.27, a = [(x + x0) * k, y0 * k], b = [(x + x1) * k, y1 * k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * 0.00042, (b[0] - a[0]) / l * 0.00042], e = [(b[0] - a[0]) / l * 0.0003, (b[1] - a[1]) / l * 0.0003], P = (p, s, m) => ball(t0 + (p[0] + n[0] * s + e[0] * m) / R / Math.cos(f0), f0 + (p[1] + n[1] * s + e[1] * m) / R, 0.00016), q = rgOne(P(a, 0, 0)); C.face(P(a, -1, -1), P(b, -1, 1), P(b, 1, 1), P(a, 1, -1), q, gold, 'paint'); })); };
        mark('FRAG', -1.95, 0.2, 0.0062); mark('M67', -1.95, -0.06, 0.0056);
        // The fuse: a threaded neck, a collar with flats, its head with two ears for the spoon.
        rod([0, 0, 0.0268], [0, 0, 0.0325], 0.0128, 0.0122, '#5B5D52', 2, 18, 0); [0.0288, 0.0304].forEach(z => rod([0, 0, z], [0, 0, z + 0.0008], 0.0134, 0.0134, '#4A4C44', 2, 18, 0)); rod([0, 0, 0.032], [0, 0, 0.0362], 0.0142, 0.0142, '#6C6E66', 2, 6, 0.0009); rod([0, 0, 0.036], [0, 0, 0.0462], 0.0112, 0.0106, '#6C6E66', 2, 18, 0.0008);
        [-1, 1].forEach(s => { const P = (u, z) => at(u, s * 0.0078, z), pts = [[-0.0066, 0.045], [0.0074, 0.045], [0.0074, 0.0515], [0.0052, 0.0546], [-0.0046, 0.0546], [-0.0066, 0.0525]], f = side.map(v => v * s), hub = [0, 1, 2].map(i => pts.reduce((t, p) => t + P(...p)[i] / 6, 0)); pts.forEach((p, i) => { const q = pts[(i + 1) % 6], a = P(...p), b = P(...q), e = f.map(v => v * -0.0022); C.tri(hub, a, b, f, '#6C6E66'); C.tri(a, b, rgAdd(b, e), rgOne(rgAdd(rgAdd(a, b), hub, -2)), '#6C6E66'); C.tri(a, rgAdd(b, e), rgAdd(a, e), rgOne(rgAdd(rgAdd(a, b), hub, -2)), '#6C6E66'); }); }); rod(at(-0.0035, -0.0084, 0.0522), at(-0.0035, 0.0084, 0.0522), 0.0011, 0.0011, '#8A8C84', 2, 8);
        C.body = C.count();
        // The spoon: over the head and down the side, a rib pressed into it.
        C.part = 1; const lever = rgBend([[-0.0072, 0.0532], [-0.0042, 0.0563], [0.0098, 0.0566], [0.0226, 0.0478], [0.0345, 0.0265], [0.0378, 0.006], [0.0368, -0.0125], [0.0372, -0.0205]].map(([u, z]) => at(u, 0, z)), 0.42, 3);
        tube(lever, k => [0.0064 - 0.0009 * k, 0.00095], { side, n: 10, ink: '#6A6E50', g: 'steel' }); tube(lever.slice(9, -3).map(p => rgAdd(p, rgOne([p[0], p[1], 0.3 * p[2]]), 0.0007)), () => [0.0017, 0.0009], { side, n: 6, ink: '#6A6E50', g: 'steel' });
        // The ring, and the pin through both ears, its ends bent apart.
        C.part = 6; const eye = [0.0036, -0.0142, 0.0508], hang = 0.32, c = [eye[0], eye[1] - 0.0128 * Math.cos(hang), eye[2] - 0.0128 * Math.sin(hang)]; tube(Array.from({ length: 27 }, (_, i) => { const t = (i - 1) / 24 * 6.2832; return at(c[0], c[1] + 0.0128 * Math.cos(t), c[2] + 0.0128 * Math.sin(t)); }), () => 0.00125, { side: at(1, 0, 0), n: 7, ink: '#A9ABA2', g: 'steel', ends: 0 });
        rod(at(...eye), at(eye[0], 0.0112, eye[2]), 0.00115, 0.00105, '#A9ABA2', 2, 8); [[1, 0.0012], [-1, 0.0009]].forEach(([s, r]) => rod(at(eye[0], 0.0108, eye[2]), at(eye[0] + s * 0.0022, 0.0162, eye[2] + s * 0.0008), r, 0.0007, '#A9ABA2', 2, 6)); tube([[0, -0.0142], [0.0014, -0.0156], [0, -0.017], [-0.0014, -0.0156], [0, -0.0142]].map(([u, w]) => at(eye[0] + u, w, eye[2])), () => 0.0009, { side: [0, 0, 1], n: 6, ink: '#A9ABA2', g: 'steel', ends: 0 });
        C.part = 0; C.mid = [[0, 0, 0], at(-0.0035, 0, 0.0522), [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], at(c[0], c[1], c[2]), [0, 0, 0]];
    }
    // Both arms round it, each in two shapes: closed (as they rest on it) and open (thrown, or held out to aim).
    function rgNadeSteps(done) {
        const C = rgClay(), ball = p => Math.hypot(...p) - 0.0322, both = p => Math.hypot(p[0] + 0.004, p[1] - 0.008, p[2] + 0.008) - 0.046, arm = (part, by, f) => () => { const n = C.count(), D = rgClay(); C.part = D.part = part; f(C, 0); f(D, 1); C.also(n, D); C.part = 0; C.shade(n, by); };
        const R = [[0.052, -0.058, -0.014], [-0.12, 0.86, 0.5], [0.93, -0.1, 0.36]], L = [[-0.06, -0.017, -0.052], [0.42, 0.86, 0.28], [-0.61, 0.498, -0.615]];
        return [() => { rgNadeBody(C); C.shade(0, [1, 2, 6]); },
            arm(5, [1, 2, 5], (c, open) => rgArm(c, 1, ...R, ball, open ? { bend: { 0: [0.16, 0.3, 0.2], 1: [0.12, 0.26, 0.2], 2: [0.18, 0.3, 0.22], 3: [0.26, 0.36, 0.26] }, thumb: at => [at(-0.046, 0.044, -0.012), at(-0.061, 0.074, -0.016), at(-0.069, 0.099, -0.015)], nail: [-0.5, -0.4, 0.7] } : { thumb: [[0.024, -0.043, 0.02], [-0.001, -0.0455, 0.0215], [-0.0235, -0.037, 0.019]], nail: [-0.1, -0.8, 0.5] })),
            arm(3, [1, 2, 3, 5], (c, open) => rgArm(c, -1, ...L, both, Object.assign({ watch: RG_WATCH, nail: [-0.7, -0.4, 0.5] }, open ? { bend: { 0: [0.06, 0.16, 0.1], 1: [0.16, 0.3, 0.2], 2: [0.26, 0.4, 0.26], 3: [0.36, 0.48, 0.32] }, thumb: at => [at(-0.047, 0.042, -0.01), at(-0.062, 0.072, -0.014), at(-0.071, 0.097, -0.014)] } : { bend: { 0: [1.02, 1.4, 0.55] }, thumb: at => [at(-0.043, 0.046, -0.02), at(-0.047, 0.075, -0.034), at(-0.041, 0.096, -0.05)] }))),
            () => { const m = C.done(); m.body = C.body; done(m); }];
    }
    // Where the left hand holds each gun, and (+) the hand that loads it, as it is when the magazine is home: wrist, to the knuckles, back of the hand, thumb.
    // watch: where round the wrist its watch sits, if not at RG_WATCH, far: how far behind it (0.064); from: where that forearm comes from, at the hip and aimed, if not as RGL_ELBOW says; how far a wrist bends is the same for every gun.
    // Under the fore-end and against its left side, the fingers up its right one, the thumb along it. y: how far along the gun; x: half its width; z: its underside.
    const RG_GRASP = (() => {
        const hold = (y, x, z) => ({ seat: true, w: [-0.55 * x - 0.042, y - 0.029, z - 0.032], y: [0.64, 0.75, 0.14], z: [-0.239, 0.371, -0.893], thumb: [[-x - 0.0185, y + 0.012, z + 0.01], [-x - 0.0125, y + 0.042, z + 0.024], [-x - 0.009, y + 0.068, z + 0.032]] });
        const clip = (y, z, x, on) => ({ w: [-x - 0.034, y - 0.078, z - 0.01], y: [0.25, 0.95, 0.12], z: [-0.95, 0.26, -0.1], on, thumb: [[-x - 0.017, y - 0.02, z + 0.014], [-x - 0.0125, y + 0.004, z + 0.035], [-x - 0.0105, y + 0.012, z + 0.056]] });
        // The same for a long gun, turned round the magazine and its fingers up along it, so that the forearm runs on from the hand.
        const feed = (y, z, x, on) => Object.assign(clip(y, z, x, on), { w: [-x - 0.0468, y - 0.059, z - 0.036], y: [0.42, 0.8, 0.4], z: [-0.84, 0.505, -0.14], thumb: [[-x - 0.0226, y - 0.0146, z + 0.0045], [-x - 0.017, y + 0.0019, z + 0.0315], [-x - 0.017, y + 0.004, z + 0.054]] });
        return {
            smg: Object.assign(hold(0.128, 0.0205, 0.002), { from: [[-0.4, 0.09, -0.4], [-0.4, -0.05, -0.3]] }), 'smg+': feed(0.045, -0.1, 0.0128, rgBox([0, 0.046, -0.09], [0.0128, 0.0185, 0.06], 0.12)),
            rifle: Object.assign(hold(0.245, 0.0215, 0.002), { thumb: [[-0.0405, 0.257, 0.012], [-0.036, 0.287, 0.012], [-0.0335, 0.312, 0.013]], far: 0.077, from: [[-0.4, 0.09, -0.4], [-0.42, -0.02, -0.28]] }), 'rifle+': feed(0.062, -0.115, 0.0128, rgBox([0, 0.062, -0.1], [0.0128, 0.025, 0.075], 0.25)),
            shotgun: Object.assign(hold(0.272, 0.0225, -0.0168), { far: 0.11, watch: 2.45, from: [[-0.4, 0.09, -0.4], [-0.45, 0.16, -0.32]] }), 'shotgun+': { w: [-0.03, -0.051, -0.09], y: [0.22, 0.77, 0.6], z: [-0.35, 0.65, -0.69], on: p => Math.hypot(p[0], p[2] + 0.0185) - 0.0104, bend: { 2: [0.75, 1.2, 0.8], 3: [0.95, 1.3, 0.9] }, thumb: [[-0.027, -0.025, -0.049], [-0.014, -0.009, -0.0315], [-0.004, 0.0, -0.022]] },
            bolt: hold(0.24, 0.0245, -0.02), 'bolt+': { s: 1, w: [0.092, -0.135, 0.0], y: [-0.36, 0.85, 0.36], z: [0.5, -0.1, 0.86], on: p => Math.hypot(p[0] - 0.047, p[1] + 0.076, p[2] - 0.015) - 0.0096, thumb: [[0.056, -0.108, 0.0], [0.045, -0.092, -0.006], [0.04, -0.08, 0.0]], nail: [-0.4, -0.5, -0.6] },
            lynx: hold(0.22, 0.0285, -0.014), 'lynx+': clip(-0.185, -0.105, 0.018, rgBox([0, -0.187, -0.07], [0.018, 0.052, 0.065], 0.08)),
            pistol: { watch: -2.05, from: [[-0.3, 0.04, -0.3], [-0.3, 0.04, -0.3]], w: [-0.0872, -0.1212, -0.0508], y: [0.489, 0.846, 0.181], z: [-0.854, 0.489, 0.049], thumb: [[-0.0315, -0.07, -0.006], [-0.029, -0.036, 0.0015], [-0.0225, -0.005, 0.0045]] }, 'pistol+': Object.assign(clip(-0.084, -0.105, 0.0125, rgBox([0, -0.0831, -0.1], [0.0085, 0.0160, 0.07], -0.285)), { w: [-0.0775, -0.1229, -0.1316], y: [0.679, 0.641, 0.328], z: [-0.677, 0.722, -0.019] }),
            eagle: { watch: -2.05, from: [[-0.3, 0.04, -0.3], [-0.3, 0.04, -0.3]], w: [-0.0887, -0.1212, -0.0508], y: [0.489, 0.846, 0.181], z: [-0.854, 0.489, 0.049], thumb: [[-0.033, -0.07, -0.006], [-0.0305, -0.036, 0.0015], [-0.024, -0.005, 0.0045]] }, 'eagle+': Object.assign(clip(-0.072, -0.108, 0.015, rgBox([0, -0.07, -0.083], [0.0135, 0.0205, 0.05], -0.17)), { w: [-0.0802, -0.1101, -0.1345], y: [0.679, 0.641, 0.328], z: [-0.677, 0.722, -0.019], bend: { 3: [1.6, 1.75, 1.2] } })
        };
    })();
