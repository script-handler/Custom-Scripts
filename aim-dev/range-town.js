    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE TOWN (a ruined block at night, for the zombies; on range-gl.js)
    // ═══════════════════════════════════════════════════════════════════
    // One street under quarantine: shops, a cinema, a hotel, a petrol station, an alley, a building site with the lift out. A place as range-place.js puts them together. Its light is baked
    // like a hall's; only its fires move. x runs along the street, y across it, metres.
    //   rtWorld    the place as the rules know it: what stands in the way, where you start, where they come in
    //   rtBuild    the same as things to draw; rtMarks what lies on the ground
    //   rtFronts   its pictures: shopfronts, signs, papers; rtSky its outline; rtShine what its wet ground mirrors
    const RT_CARS = [
        // x, y, yaw, which side picture, colour, what it is
        [17.2, 12.7, 1.42, 'sedan', '#8C3A30'], [26.2, 17.4, -1.05, 'sedan', '#B9B39C', 'lit'], [32.6, 13.2, 0.62, 'cop', '#E8E8E8', 'cop'], [9.2, 16.2, 1.9, 'wreck', '#5A4A42', 'burnt'],
        [38.6, 18.1, 1.62, 'sedan', '#4E6A72'], [35.2, 3.4, 1.5, 'sedan', '#A8913C']
    ];
    // Concrete barriers [x, y, yaw], bins, barrels (1: burning), crates, sandbags.
    const RT_WALLS = [[21.4, 15.8, 0.2], [21.2, 13.7, -0.15], [29.6, 11.6, 1.5], [12.6, 11.4, 0.05], [12.9, 18.9, 1.45], [36.2, 15.6, 0.9], [24.4, 21.2, 1.57], [27.6, 21.2, 1.57], [5.4, 12.2, 0.1], [5.2, 14.4, -0.12]];
    const RT_BINS = [[13.75, 5.6, 0, '#3E5A48'], [16.3, 2.6, 0, '#4A4F57'], [22.9, 24.6, 0.06, '#3E5A48'], [29.1, 9.0, 1.57, '#5A4636']];
    const RT_BARRELS = [[20.4, 20.9], [30.6, 9.1], [14.6, 1.3]];
    // The red ones, which blow up. The heaps of rubble [x, y, half across, half along, how high].
    const RT_BOMBS = [[23.2, 27.6], [23.9, 27.9], [42.8, 6.4], [34.4, 15.9], [30.3, 18.2], [24.0, 14.9], [19.3, 18.4], [14.6, 11.9], [12.4, 14.3], [16.2, 8.7], [37.2, 10.6], [6.4, 18.9], [31.2, 5.2]], RT_HEAPS = [[2.6, 20.9, 2.6, 1.5, 1.3], [1.0, 9.6, 1.6, 1.9, 1.1], [28.6, 27.4, 1.5, 1.6, 0.9]];
    const RT_LAMPS = [[11.4, 19.9, 5.3, 1], [33.4, 19.9, 5.3, 1], [19.4, 10.1, 5.3, -1], [41.6, 10.1, 5.3, -1], [3.2, 10.1, 5.3, -1]], RT_DEAD = [[27.2, 10.1, 5.3, -1], [2.6, 19.9, 5.3, 1]];
    // Fires [x, y, z, how big]; lights of signs [x, y, z, strength, r, g, b, how fast they fade].
    const RT_FIRES = [[20.4, 20.9, 0.95, 0.5], [30.6, 9.1, 0.95, 0.5], [14.6, 1.3, 0.95, 0.45], [9.5, 16.3, 0.85, 1.25], [24.0, 12.1, 0.1, 0.8], [4.3, 7.2, 1.1, 1.3], [-2.6, 15.0, 0.6, 2.2]];
    const RT_GLOWS = [[9.7, 20.6, 7.2, 1.5, 1, 0.16, 0.36, 0.10], [16, 19.9, 3.1, 1.9, 1, 0.80, 0.52, 0.16], [22.4, 9.0, 2.9, 1.2, 0.12, 0.95, 0.85, 0.16], [40.6, 21.0, 3.2, 1.2, 0.16, 1, 0.34, 0.16], [35.6, 4.6, 4.0, 1.9, 0.78, 0.92, 1, 0.11], [34.0, 21.0, 3.2, 0.9, 1, 0.22, 0.14, 0.18], [26, 27.6, 3.0, 0.9, 1, 0.12, 0.08, 0.16], [41.6, 9.2, 5.6, 0.7, 1, 0.45, 0.12, 0.20]];

    // What there is to climb, as the rules know it and as it is drawn. Ledges over the shops [from x, to x, side: 1 north of the street, -1 south], awnings [from x, side], each 4 m long.
    const RT_LEDGES = [[0, 10, 1], [10, 22, 1], [30, 44, 1], [0, 13, -1], [17, 28, -1]], RT_SHADES = [[0.667, 1], [30.5, 1], [8.75, -1], [18, -1]], RT_Y = s => (s > 0 ? 22 : 8);
    // The lowest landings of the fire escapes [x0, x1, side].
    const RT_BALCONIES = [[2.4, 5.8, -1], [31.6, 35, 1]];

    function rtWorld() {
        const w = { W: 44, H: 30, solids: [], targets: [], call: {}, finish: [], start: [40.4, 16.1], face: -1.5708, lift: [24.4, 27.6, 26.2, 29], out: { name: 'lift', open: 'The lift is open', leave: 'Doors closing', clear: 'The street is clear', at: [26, 27.6], lamps: [[24.8, 28.35, 2.45], [25.6, 28.35, 2.45], [26.4, 28.35, 2.45], [27.2, 28.35, 2.45]] }, first: [[28.8, 15.9, 'officer'], [28.4, 19.3], [23.3, 12.6], [25.0, 13.8], [19.2, 17.2], [21.6, 19.0, 'crawler'], [16.4, 14.6]], gates: [[13.7, 1.9], [15.8, 4.4], [15.9, 6.6], [22.7, 26.3], [29.3, 25.3], [23.4, 23], [1.5, 11.6], [1.7, 14.8], [1.5, 17.9], [29, 0.9], [42.4, 1.2], [10.8, 8.7], [31.2, 21.4]],
            // Where a box of ammunition may stand after a wave; where one may come down from a plane.
            caches: [[26, 24.8], [40.4, 3.2], [3.8, 18.9], [42.2, 20.6], [22.2, 9.3], [16.6, 20.8], [7.4, 10.1], [35.6, 21], [39.2, 12.8], [28.9, 3.4], [12.2, 17.2]], drops: [[14, 16.8], [19.4, 15.4], [28.2, 14.1], [37.4, 13.4], [9.9, 12.4], [32.4, 17.4], [4, 16.4]] };
        const { solid, at, turned } = rkStand(w);
        w.casts = []; w.decks = []; w.soft = true; w.at = (x, y) => (x >= 0 && x < 44 && ((y >= 8 && y < 22) || (y >= 22 && y < 29 && x >= 22 && x < 30) || (y >= 0 && y < 8 && ((x >= 13 && x < 17) || x >= 28))) ? '.' : ' ');
        // The houses; the bus; the fence, and nobody beyond it.
        [[-2, 22, 22, 36], [30, 46, 22, 36], [22, 30, 29, 36], [-2, 13, -8, 8], [17, 28, -8, 8], [13, 17, -8, 0], [28, 46, -8, 0]].forEach(q => solid(...q, 12, 'stone'));
        solid(-2, 0.5, 9.4, 20.6, 3.05, 'metal', true); w.casts.push([-0.75, 15, 0, 1.1, 5.5, 3]); solid(43.4, 43.85, 0, 22, 3.3, 'fence', true); solid(43.85, 46, 0, 22, 40, 'fence', true, { open: true, part: true });
        // ── Up there ── boards to stand on: a middle, a yaw, half across, half along, how high, its rise a metre each way, how thick; what hangs from lo to h.
        const deck = (x, y, a, hx, hy, z, sx, sy, t, kind, more) => w.decks.push(Object.assign({ x, y, a, hx, hy, z, sx, sy, t, kind }, more)), slab = (a, b, c, d, z, t, kind, sy = 0) => deck((a + b) / 2, (c + d) / 2, 0, (b - a) / 2, (d - c) / 2, z, 0, sy, t, kind), hang = (a, b, c, d, lo, h, kind) => solid(a, b, c, d, h, kind, true, { lo, part: true }), rail = (a, b, c, d, z) => hang(a - 0.02, b + 0.02, c - 0.02, d + 0.02, z + 0.45, z + 0.98, 'metal');
        RT_LEDGES.forEach(([a, b, s]) => slab(a, b, RT_Y(s) - (s > 0 ? 0.55 : 0), RT_Y(s) + (s > 0 ? 0 : 0.55), 3.95, 0.23, 'stone')); RT_SHADES.forEach(([a, s]) => slab(a, a + 4, RT_Y(s) - (s > 0 ? 1.35 : -0.55), RT_Y(s) + (s > 0 ? -0.55 : 1.35), 2.66, 0.2, 'cloth', s * 0.522)); RT_SHADES.forEach(([a, s]) => hang(a, a + 4, RT_Y(s) - (s > 0 ? 0.5 : 0), RT_Y(s) + (s > 0 ? 0 : 0.5), 2.4, 3.72, 'wood'));
        // The cinema's marquee, the hotel's sign, coolers under the windows; the station's roof, its board of prices; the tent.
        slab(12.2, 19.8, 19.75, 21.98, 4.45, 1.15, 'metal'); hang(12.2, 19.8, 19.75, 21.98, 3.3, 4.4, 'metal'); hang(9.52, 9.72, 20.72, 21.92, 4.6, 9.4, 'metal'); [20.8, 35.83].forEach(x => hang(x - 0.36, x + 0.36, 21.58, 22, 4.57, 5.05, 'metal'));
        slab(30.6, 40.6, 2.2, 7.4, 4.75, 0.6, 'metal'); hang(30.6, 40.6, 2.2, 7.4, 4.15, 4.7, 'metal'); hang(41.2, 43, 9.08, 9.32, 4.3, 8.4, 'metal');
        [-1, 1].forEach(e => slab(22, 25.3, 25.6 + 0.625 * e - 0.625, 25.6 + 0.625 * e + 0.625, 0.95, 0.12, 'cloth', -1.52 * e));
        // The landings, with the rail along them.
        RT_BALCONIES.forEach(([a, b, s]) => { const y = RT_Y(s) - s * 1.05; slab(a, b, Math.min(y, RT_Y(s)), Math.max(y, RT_Y(s)), 4.4, 0.05, 'metal'); rail(a, b, y, y, 4.4); });
        // A car is a boot, a cabin, a bonnet.
        w.things = RT_CARS.map(([x, y, yaw, , , what], i) => ({ kind: 'car', i, x, y, yaw, what })).filter(t => t.what !== 'burnt').concat(RT_BOMBS.map(([x, y], i) => ({ kind: 'barrel', i: 20 + i, x, y, yaw: 0 })));
        RT_CARS.forEach(([x, y, a], i) => [[-1.6, 0.68, 0.98, 0.9], [-0.15, 0.78, 1.4, 1.36], [1.55, 0.74, 0.92, 0.82]].forEach(([t, l, h, c]) => turned(x + Math.sin(a) * t, y + Math.cos(a) * t, a, 0.8, l, h, 'metal', c, i)));
        RT_WALLS.forEach(([x, y, a]) => turned(x, y, a, 0.22, 1, 0.84, 'stone', 0.8)); [[2.3, 20.95, 2.1, 0.95], [1.15, 9.4, 1.05, 1.4], [28.7, 27.4, 0.9, 1.0]].forEach(([x, y, a, b]) => at(x, y, a, b, 0.7, 'heap', true));
        RT_BINS.forEach(([x, y, a]) => turned(x, y, a, 0.92, 0.46, 1.25, 'metal', 1.1)); RT_BARRELS.forEach(([x, y]) => at(x, y, 0.27, 0.27, 0.9, 'barrel')); RT_BOMBS.forEach(([x, y], i) => at(x, y, 0.27, 0.27, 0.9, 'barrel', false, { thing: 20 + i })); [[33.6, 5.9], [37.6, 5.9]].forEach(([x, y]) => at(x, y, 0.45, 0.32, 1.6, 'metal'));
        RT_LAMPS.concat(RT_DEAD).forEach(([x, y, , q]) => at(x, y + (q > 0 ? 0.55 : -0.55), 0.09, 0.09, 5, 'pole', true)); [[31.6, 5.9], [39.6, 5.9]].forEach(([x, y]) => at(x, y, 0.18, 0.18, 4, 'pole', true)); [[24.45, 27.6], [27.55, 27.6]].forEach(([x, y]) => at(x, y, 0.12, 1.2, 3.2, 'cage', true));
        // The hydrant, the letter box, the trees.
        [[24.8, 9.7, 0.12, 0.12, 0.74, 'metal'], [36.975, 20.425, 0.275, 0.225, 1.25, 'metal'], [24.6, 9, 0.13, 0.13, 5, 'wood'], [7.6, 20.8, 0.12, 0.12, 5, 'wood']].forEach(q => at(...q, true));
        w.top = rtTop(w); return w;
    }
    // Over the bus it is its roof.
    const rtTop = w => { const low = rkTop(w, { cars: RT_CARS, walls: RT_WALLS, bins: RT_BINS, heaps: RT_HEAPS }); return (x, y) => { const h = low(x, y); return h < 99 ? h : x > -2 && x < 0.5 && y > 9.4 && y < 20.6 ? 3.05 : 99; }; };
    RK_PLACES.town = { name: 'The Street', room: 'street', world: rtWorld };

    // ── What stands there ─────────────────────────────────────────────
    // Tiles: 0 tarmac, 1 pavement, 2 brick, 3 concrete, 4 plaster, 5 shutter, 6 boards, 7 rubble, 8 painted metal, 9 cloth, 10 dark glass, 11 chain link.
    // Places on that sheet, px of 2048: [x, y, w, h].
    const RT_CELL = Object.assign({ sedan: [0, 1008, 640, 176], cop: [640, 1008, 640, 176], wreck: [1280, 1008, 640, 176], nose: [0, 1184, 256, 128], tail: [256, 1184, 256, 128], bulbs: [512, 1184, 256, 128], bags: [768, 1184, 256, 128], busnose: [1536, 1184, 256, 288], hotel: [1792, 1184, 160, 640],
        bus: [0, 1312, 1024, 288], marquee: [0, 1600, 1024, 144], blade: [1024, 1600, 256, 144], diner: [0, 1744, 384, 112], pawn: [384, 1744, 384, 112], laundry: [768, 1744, 384, 112], pharmacy: [1152, 1744, 384, 112], cover: [1536, 1856, 128, 128], bar: [1664, 1856, 64, 192], line: [1728, 1984, 64, 64], prices: [1856, 1856, 192, 192], door: [1280, 768, 160, 240], cooler: [1440, 768, 160, 120], vent: [1440, 888, 160, 120], site: [1600, 768, 448, 240], wheel: [1024, 1312, 128, 128], lift: [1152, 1312, 384, 288], flam: [1344, 1856, 128, 128], graf0: [1536, 1472, 256, 128], graf1: [1536, 1600, 256, 128], graf2: [1280, 1600, 256, 128] },
        ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ ['shop' + i]: [i % 4 * 512, i > 3 ? 384 : 0, 512, 384], ['win' + i]: [i * 160, 768, 160, 240] })), ...[0, 1, 2, 3].map(i => ({ ['blood' + i]: [i * 192, 1856, 192, 192], ['poster' + i]: [1024 + i * 128, 1184, 128, 128], ['halo' + i]: [1728 + (i & 1) * 64, 1856 + (i >> 1) * 64, 64, 64] })), ...Array.from({ length: 12 }, (_, i) => ({ ['paper' + i]: [768 + i % 6 * 96, 1856 + (i > 5 ? 96 : 0), 96, 96] })));
    const rtSpot = rkSpot(RT_CELL);

    function rtBuild(w) {
        const K = rkKit({ seed: 77, cells: RT_CELL, lamp: [0.28, 0.6] }), { faces, rnd, pick, add, place, home, quad, flat, pic, box, tube, cut, own } = K, { barrier, drum, bomb, bag, chunk, heap, cone, tyre, grow, wheel, car } = rkProps(K);
        const RUBBER = rkInk(0, '#4C4C4E'), TAR = rkInk(0, '#FFFFFF'), PAVE = rkInk(1, '#F2EEE6'), STEEL = rkInk(8, '#5A5F66'), DARK = rkInk(8, '#2B2D31'), GREY = rkInk(3, '#B9B4AA');

        // The ground: the first piece is what the light map answers for.
        const x0 = -3, x1 = 47, y0 = -3, y1 = 33; quad([[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]], TAR, [[0, 0], [(x1 - x0) / 4, 0], [(x1 - x0) / 4, (y1 - y0) / 4], [0, (y1 - y0) / 4]], 9);
        [[-34, x0], [x1, 74]].forEach(([a, b]) => flat([a, 2, 0], [b - a, 0, 0], [0, 26, 0], TAR, 4, 0.7));
        [[-3, 47, 8, 10.4], [-3, 47, 19.6, 22], [22, 30, 22, 29]].forEach(([a, b, c, e]) => { for (let x = a; x < b; x += 10) { const k = Math.min(b, x + 10); quad([[x, c, 0.012], [k, c, 0.012], [k, e, 0.012], [x, e, 0.012]], PAVE, [[x / 3, c / 3], [k / 3, c / 3], [k / 3, e / 3], [x / 3, e / 3]], 7); } });
        [[10.4, 10.52], [19.48, 19.6]].forEach(([a, b]) => box(-3, 47, a, b, 0, 0.03, GREY, { size: 1.5, d: 3 }));

        // ── Houses ──
        // side 1: north of the street, facing south; -1: the other. floors above the shops, wall: tile and colour, shops: pictures left to right as you face them, sign over each.
        const front = (x0, x1, side, floors, wall, trim, shops, o = {}) => {
            const Y = side > 0 ? 22 : 8, L = x1 - x0, W = [side, 0, 0], O = side > 0 ? [x0, Y, 0] : [x1, Y, 0], out = [0, -side, 0], at = (s, z, off = 0) => [O[0] + W[0] * s, Y + out[1] * off, z], top = 3.8 + floors * 3.2, U = k => [W[0] * k, 0, 0], up = k => [0, 0, k];
            const slab = (s0, s1, z0, z1, off, m, size, d) => { const a = at(s0, z0, off), b = at(s1, z0, off), c = at(s0, z0), e = at(s1, z0), h = up(z1 - z0); flat(a, U(s1 - s0), h, m, size, d); flat(c, [0, out[1] * off, 0], h, m, size, 2); flat(b, [0, -out[1] * off, 0], h, m, size, 2); flat(add(a, h, 1), U(s1 - s0), [0, -out[1] * off, 0], m, size, 2); if (z0 > 0.5) flat(c, U(s1 - s0), [0, out[1] * off, 0], m, size, 2); };
            flat(at(0, 0), U(L), up(3.8), wall, 2, 4); for (let f = 0; f < floors; f++) flat(at(0, 3.8 + f * 3.2), U(L), up(3.2), wall, 2, f ? 1.6 : 3);
            const n = shops.length, W1 = n ? Math.min(4, (L - 0.4) / n) : 0, gap = n ? (L - n * W1) / (n + 1) : 0;
            shops.forEach(([shop, sign, awning], i) => {
                const s = gap + i * (W1 + gap); if (shop) pic(at(s, 0.02, 0.03), U(W1), up(3), shop, '#FFFFFF', 7);
                slab(s - 0.16, s + 0.02, 0, 3.15, 0.16, trim, 2, 4); slab(s + W1 - 0.02, s + W1 + 0.16, 0, 3.15, 0.16, trim, 2, 4); slab(s - 0.1, s + W1 + 0.1, 3.05, 3.75, 0.2, trim, 2, 4);
                if (sign) pic(at(s + W1 / 2 - 1.3, 3.1, 0.23), U(2.6), up(0.6), sign, '#FFFFFF', 5);
                if (awning) { const a = at(s, 3.05, 0.2), b = at(s, 2.45, 1.35), m = rkInk(9, awning); quad([b, add(b, U(W1), 1), add(a, U(W1), 1), a], m, [[0, 0], [W1 / 2, 0], [W1 / 2, 0.6], [0, 0.6]], 5); flat(add(b, up(-0.22), 1), U(W1), up(0.22), m, 2, 4); quad([add(b, U(W1), 1), b, a, add(a, U(W1), 1)], m, [[0, 0], [W1 / 2, 0], [W1 / 2, 0.6], [0, 0.6]], 4); }
            });
            // Windows, a sill and a lintel each; some hold a cooler.
            const cols = Math.max(1, Math.round(L / 2.3)); for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
                const s = (c + 0.5) * L / cols, z = 4.55 + f * 3.2; if (o.skip && o.skip(f, c)) continue; const k = o.lit && rnd() < o.lit ? pick(['win3', 'win4']) : pick(['win0', 'win0', 'win1', 'win1', 'win2', 'win5', 'win6']);
                pic(at(s - 0.58, z, 0.02), U(1.16), up(1.74), o.burn && f === 0 && c === o.burn - 1 ? 'win7' : k, '#FFFFFF', f ? 2 : 4); if (f < 3) { slab(s - 0.7, s + 0.7, z - 0.13, z, 0.13, trim, 2, 2); slab(s - 0.7, s + 0.7, z + 1.74, z + 1.92, 0.07, trim, 2, 2); }
                if (f < 2 && rnd() < 0.2) { slab(s - 0.36, s + 0.36, z + 0.02, z + 0.5, 0.42, STEEL, 2, 3); pic(at(s - 0.36, z + 0.02, 0.43), U(0.72), up(0.48), 'cooler', '#FFFFFF', 4); }
            }
            slab(-0.05, L + 0.05, 3.72, 3.95, 0.55, trim, 2, 3); slab(-0.1, L + 0.1, top - 0.25, top + 0.2, 0.42, trim, 2, 2); slab(0, L, top + 0.2, top + 0.75, 0.1, wall, 2, 1.5);
            return { at, U, up, top, out, slab };
        };
        const brick = h => rkInk(2, h), plaster = h => rkInk(4, h), stone = h => rkInk(3, h);
        const N2 = front(0, 10, 1, 5, brick('#E2C6BA'), stone('#C9C1B2'), [['shop6', '', '#6E2B2B'], ['shop5', 'pawn', '']], { lit: 0.14 });
        front(10, 22, 1, 3, plaster('#D8CDB8'), stone('#A79C8A'), [['', '', ''], ['shop4', '', ''], ['', '', '']], { skip: (f, c) => c > 0 && c < 4 && f < 1 });
        front(30, 44, 1, 4, brick('#C4B0A6'), stone('#9B958A'), [['shop0', 'diner', '#7A2E2A'], ['shop7', '', ''], ['shop2', 'pharmacy', '']], { lit: 0.16 });
        front(0, 13, -1, 4, brick('#B59C8C'), stone('#8F877A'), [['shop2', '', '#3C4A3A'], ['shop7', '', ''], ['shop1', '', '']], { lit: 0.08, burn: 5 });
        front(17, 28, -1, 3, stone('#CFC9BD'), stone('#8E8A82'), [['shop5', '', ''], ['shop3', 'laundry', '#31545A']], { lit: 0.1 });
        // Further off, for the fog.
        [[-14, 0, 1, 4, brick('#9C877C')], [-34, -14, 1, 6, stone('#8C877E')], [-16, 0, -1, 5, stone('#8F887C')], [-34, -16, -1, 4, brick('#8A756B')], [44, 58, 1, 5, stone('#8F887C')], [58, 74, 1, 4, brick('#8A756B')], [44, 60, -1, 4, brick('#9C877C')], [60, 74, -1, 6, stone('#8C877E')]].forEach(([a, b, s, f, m]) => front(a, b, s, f, m, stone('#77726A'), [], { lit: 0.1 }));
        // The walls round the site, the alley and the forecourt.
        const side = (x, ya, yb, face, h, m) => { const l = Math.abs(yb - ya), o = [x, face > 0 ? Math.min(ya, yb) : Math.max(ya, yb), 0]; flat(o, [0, face * l, 0], [0, 0, 4], m, 2, 4); flat(add(o, [0, 0, 4], 1), [0, face * l, 0], [0, 0, h - 4], m, 2, 1.5); };
        side(22, 22, 29, 1, 13.4, plaster('#CBBFA9')); side(30, 22, 29, -1, 16.6, brick('#B7A198')); side(13, 0, 8, 1, 16.6, brick('#A8907F')); side(17, 0, 8, -1, 13.4, stone('#B9B3A7')); side(28, 0, 8, 1, 13.4, stone('#C4BEB2'));
        quad([[17, 0, 0], [13, 0, 0], [13, 0, 9], [17, 0, 9]], brick('#8F7A6D'), [[0, 0], [2, 0], [2, 4.5], [0, 4.5]], 3);
        pic([15.9, 0.03, 0], [-1.3, 0, 0], [0, 0, 2.2], 'door', '#A05A50', 6);
        [[22.03, 26.8, 5], [22.03, 24, 5]].forEach(([x, y, z]) => pic([x, y, z], [0, 1.1, 0], [0, 0, 1.7], pick(['win0', 'win5', 'win3']), '#FFFFFF', 3));

        // The hotel's sign down its corner, the cinema's roof over the pavement, a fire escape.
        box(9.52, 9.72, 20.72, 21.92, 4.6, 9.4, DARK, { d: 2 }); pic([9.73, 20.72, 4.6], [0, 1.2, 0], [0, 0, 4.8], 'hotel', '#FFFFFF', 2); pic([9.51, 21.92, 4.6], [0, -1.2, 0], [0, 0, 4.8], 'hotel', '#FFFFFF', 2);
        box(12.2, 19.8, 19.75, 21.98, 3.3, 4.45, DARK, { d: 3, under: rkInk(16, '#FFFFFF') }); faces.pop(); quad([[12.2, 21.98, 3.3], [19.8, 21.98, 3.3], [19.8, 19.75, 3.3], [12.2, 19.75, 3.3]], rkInk(16, '#FFFFFF'), [rtSpot('bulbs', 0, 0), rtSpot('bulbs', 1, 0), rtSpot('bulbs', 1, 1), rtSpot('bulbs', 0, 1)], 3, [0, 0, -1]);
        pic([12.2, 19.73, 3.32], [7.6, 0, 0], [0, 0, 1.1], 'marquee', '#FFFFFF', 4); pic([19.82, 19.75, 3.32], [0, 2.2, 0], [0, 0, 1.1], 'blade', '#FFFFFF', 4); pic([12.18, 21.95, 3.32], [0, -2.2, 0], [0, 0, 1.1], 'blade', '#FFFFFF', 4);
        [[31.6, 1], [2.4, -1]].forEach(([x, s]) => { const Y = s > 0 ? 22 : 8; for (let f = 0; f < 3; f++) { const z = 4.35 + f * 3.2; box(x, x + 3.4, Math.min(Y, Y - s * 1.05), Math.max(Y, Y - s * 1.05), z, z + 0.05, DARK, { d: 2 }); const y = Y - s * 1.05; for (const h of [0.5, 0.95]) box(x, x + 3.4, y - 0.015, y + 0.015, z + h, z + h + 0.03, DARK, { d: 1, open: 1 }); for (let i = 0; i <= 8; i++) tube([x + 3.4 * i / 8, y, z], [x + 3.4 * i / 8, y, z + 0.98], 0.014, 0.014, 3, DARK, 1); if (f) { const a = [x + 0.5, y + s * 0.3, z - 3.15], b = [x + 2.9, y + s * 0.3, z]; [0, 0.5].forEach(k => tube(add(a, [0, s * k, 0], 1), add(b, [0, s * k, 0], 1), 0.03, 0.03, 4, DARK, 1)); for (let i = 1; i < 11; i++) { const p = a.map((v, j) => v + (b[j] - v) * i / 11); box(p[0] - 0.12, p[0] + 0.12, Math.min(p[1], p[1] + s * 0.5), Math.max(p[1], p[1] + s * 0.5), p[2], p[2] + 0.03, DARK, { d: 1 }); } } } });

        // ── The petrol station ──
        box(30.6, 40.6, 2.2, 7.4, 4.15, 4.75, rkInk(8, '#C9CDD2'), { d: 3, under: rkInk(8, '#E9EEF2') }); [[31.6, 5.9], [39.6, 5.9]].forEach(([x, y]) => box(x - 0.17, x + 0.17, y - 0.17, y + 0.17, 0, 4.15, rkInk(8, '#D8D2C2'), { d: 5, open: 1 }));
        [32.4, 35.6, 38.8].forEach((x, i) => { if (i !== 2) quad([[x - 0.7, 5.2, 4.14], [x + 0.7, 5.2, 4.14], [x + 0.7, 4.4, 4.14], [x - 0.7, 4.4, 4.14]], rkInk(16, '#FFFFFF'), [[0.255, 0.585], [0.36, 0.585], [0.36, 0.63], [0.255, 0.63]], 2, [0, 0, -1]); });
        [[33.6, 5.9], [37.6, 5.9]].forEach(([x, y], i) => { box(x - 1.1, x + 1.1, y - 0.5, y + 0.5, 0, 0.14, GREY, { d: 5 }); place(x, y, i ? 0.16 : 0, 0.14); box(-0.4, 0.4, -0.26, 0.26, 0, 1.45, rkInk(8, i ? '#A8443A' : '#C8C4B8'), { d: 7 }); box(-0.3, 0.3, -0.27, 0.27, 0.85, 1.25, rkInk(10, '#9AB0B8'), { d: 4 }); tube([0.42, 0, 1.2], [0.46, 0.1, 0.5], 0.02, 0.02, 4, DARK); home(); });
        flat([44, 0.02, 0], [-16, 0, 0], [0, 0, 3.6], stone('#B8B2A5'), 2, 4); pic([39.4, 0.05, 0.02], [-4, 0, 0], [0, 0, 3], 'shop0', '#D8E4EE', 6); pic([34.6, 0.05, 0.02], [-1.3, 0, 0], [0, 0, 2.2], 'door', '#8AA0A8', 5); flat([44, 0.02, 3.6], [-16, 0, 0], [0, 0, 6], brick('#8F7A6D'), 2, 1);
        [[41.4, 9.2], [42.8, 9.2]].forEach(([x, y]) => tube([x, y, 0], [x, y, 6.4], 0.07, 0.07, 6, STEEL)); box(41.2, 43, 9.08, 9.32, 4.3, 6.4, DARK, { d: 3 }); pic([41.22, 9.06, 4.32], [1.76, 0, 0], [0, 0, 2.06], 'prices'); pic([42.98, 9.34, 4.32], [-1.76, 0, 0], [0, 0, 2.06], 'prices');

        // ── The site, and the lift out ──
        flat([22, 28.98, 0], [8, 0, 0], [0, 0, 3.2], rkInk(5, '#7C8790'), 2, 4); flat([22, 28.98, 3.2], [8, 0, 0], [0, 0, 11], stone('#8B867C'), 2, 1); pic([22.3, 28.95, 3.4], [7.4, 0, 0], [0, 0, 1.9], 'site', '#FFFFFF', 4);
        [[24.45, 26.4], [27.55, 26.4], [24.45, 28.8], [27.55, 28.8]].forEach(([x, y]) => box(x - 0.09, x + 0.09, y - 0.09, y + 0.09, 0, 11, rkInk(8, '#B08A2E'), { d: 3, open: 1 })); for (let z = 3.3; z < 11; z += 2.5) { box(24.4, 27.6, 26.34, 26.46, z, z + 0.12, rkInk(8, '#B08A2E'), { d: 2 }); box(24.4, 27.6, 28.74, 28.86, z, z + 0.12, rkInk(8, '#B08A2E'), { d: 2 }); [24.45, 27.55].forEach(x => { box(x - 0.05, x + 0.05, 26.4, 28.8, z, z + 0.1, rkInk(8, '#B08A2E'), { d: 2 }); tube([x, 26.4, z], [x, 28.8, z + 2.4], 0.035, 0.035, 4, rkInk(8, '#B08A2E'), 1); }); }
        box(24.55, 27.45, 26.5, 28.7, 0.02, 0.2, rkInk(8, '#8D8A80'), { d: 6 }); pic([24.6, 28.6, 0.2], [2.8, 0, 0], [0, 0, 2.1], 'lift', '#FFFFFF', 6); box(25.75, 26.25, 26.3, 26.4, 3.0, 3.3, DARK, { d: 3 });
        // A field tent, sandbags before it.
        place(23.6, 25.6, 1.57); { const m = stone('#6E7D52'), L = 1.7; [[-1, 1], [1, -1]].forEach(([s]) => quad(s < 0 ? [[-1.25, L, 0], [-1.25, -L, 0], [0, -L, 1.9], [0, L, 1.9]] : [[1.25, -L, 0], [1.25, L, 0], [0, L, 1.9], [0, -L, 1.9]], m, [[0, 0], [1.7, 0], [1.7, 1.1], [0, 1.1]], 5)); quad([[-1.25, -L, 0], [1.25, -L, 0], [0, -L, 1.9], [0, -L, 1.9]], m, [[0, 0], [1.2, 0], [0.6, 1], [0.6, 1]], 4); home(); }

        // ── Street furniture ──
        RT_LAMPS.map(l => [...l, 1]).concat(RT_DEAD.map(l => [...l, 0])).forEach(([x, y, z, s, on]) => { const P = y + (s > 0 ? 0.55 : -0.55); tube([x, P, 0], [x, P, 0.9], 0.13, 0.09, 8, STEEL); tube([x, P, 0.9], [x, P, z + 0.25], 0.08, 0.05, 7, STEEL); tube([x, P, z + 0.25], [x, y - s * 0.55, z + 0.18], 0.045, 0.04, 5, STEEL); box(x - 0.16, x + 0.16, Math.min(y - s * 0.95, y - s * 0.25), Math.max(y - s * 0.95, y - s * 0.25), z + 0.06, z + 0.2, STEEL, { d: 3 }); if (on) quad([[x - 0.13, y - 0.9 * s, z + 0.055], [x + 0.13, y - 0.9 * s, z + 0.055], [x + 0.13, y - 0.3 * s, z + 0.055], [x - 0.13, y - 0.3 * s, z + 0.055]], rkInk(16, '#FFE2B0'), [[0.255, 0.585], [0.3, 0.585], [0.3, 0.6], [0.255, 0.6]], 2, [0, 0, -1]); });
        RT_WALLS.forEach(([x, y, a], i) => { place(x, y, a); barrier(stone(i % 4 === 1 ? '#8FA3C4' : '#CFCAC0')); }); home();
        RT_BINS.forEach(([x, y, a, ink]) => { place(x, y, a); const m = rkInk(8, ink); box(-0.92, 0.92, -0.46, 0.46, 0.12, 1.12, m, { d: 6 }); quad([[-0.95, -0.5, 1.12], [0.95, -0.5, 1.12], [0.95, 0.5, 1.32], [-0.95, 0.5, 1.32]], rkInk(8, '#33363B'), [[0, 0], [1, 0], [1, 0.5], [0, 0.5]], 6); [-0.45, 0, 0.45].forEach(k => box(k - 0.04, k + 0.04, -0.5, -0.46, 0.14, 1.1, m, { d: 5 })); }); home();
        // Barrels, burning ones and red ones.
        RT_BARRELS.forEach(([x, y]) => drum(x, y, rkInk(8, '#6B4B38'), rkInk(7, '#4A2A1A')));
        RT_BOMBS.forEach(([x, y], i) => own(20 + i, () => bomb(x, y, i)));
        // Rubbish bags, bricks, cones, tyres.
        [[14.9, 6.9], [15.4, 6.4], [13.6, 3.9], [13.7, 3.2], [16.4, 4.2], [18.4, 8.5], [18.9, 8.8], [19.3, 8.4], [11.2, 21.5], [10.7, 21.2], [28.4, 8.5], [30.3, 21.4], [30.8, 21.6], [22.6, 23.2], [1.6, 9.0], [2.2, 8.6], [1.5, 21.2]].forEach(([x, y]) => bag(x, y, 0.26 + 0.14 * rnd()));
        RT_HEAPS.forEach(q => heap(...q));
        for (let i = 0; i < 70; i++) { const x = 1 + 42 * rnd(), y = 8.3 + 13.4 * rnd(); chunk(x, y, 0, 0.03 + 0.05 * rnd()); }
        [[22.6, 15.2], [22.9, 13.4], [30.4, 12.9], [13.9, 11.9], [35.4, 16.6]].forEach(q => cone(...q));
        [[16.6, 6.6, 0], [16.6, 6.6, 0.2], [23.0, 10.9, 0], [31.0, 1.0, 0], [31.0, 1.0, 0.2], [31.7, 1.2, 0]].forEach(q => tyre(...q));
        // A hydrant, a letter box, a bare tree.
        tube([24.8, 9.7, 0], [24.8, 9.7, 0.62], 0.12, 0.1, 8, rkInk(8, '#B0382C'), 7); tube([24.8, 9.7, 0.62], [24.8, 9.7, 0.74], 0.12, 0.03, 8, rkInk(8, '#B0382C'), 5); tube([24.62, 9.7, 0.45], [24.98, 9.7, 0.45], 0.05, 0.05, 6, rkInk(8, '#B0382C'), 4); box(36.7, 37.25, 20.2, 20.65, 0.2, 1.25, rkInk(8, '#2F4F86'), { d: 6 });
        grow([24.6, 9.0, 0], [0.04, 0.02, 1], 2.3, 0.15, 5); grow([7.6, 20.8, 0], [-0.05, -0.04, 1], 2.1, 0.13, 5);

        // ── Cars, and the bus across the street ──
        RT_CARS.forEach((c, i) => own(i, () => car(...c)));
        place(-0.75, 15, 0); { const L = 5.6, W = 1.25, Hb = 3.05, m = rkInk(8, '#C7C2B4'), z = 0.42; pic([W, -L, z], [0, 2 * L, 0], [0, 0, Hb - z], 'bus', '#FFFFFF', 5); pic([-W, L, z], [0, -2 * L, 0], [0, 0, Hb - z], 'bus', '#FFFFFF', 2); pic([W, L, z], [-2 * W, 0, 0], [0, 0, Hb - z], 'busnose', '#FFFFFF', 4); pic([-W, -L, z], [2 * W, 0, 0], [0, 0, Hb - z], 'busnose', '#FFFFFF', 4); flat([-W, -L, Hb], [2 * W, 0, 0], [0, 2 * L, 0], m, 2, 2); for (const yy of [-3.4, 3.6]) for (const s of [1, -1]) { tube([s * 0.95, yy, 0.47], [s * 1.27, yy, 0.47], 0.47, 0.47, 14, RUBBER, 4); wheel(s * 1.275, yy, 0.47, 0.47, s, '#FFFFFF'); } } home();

        // ── The fence at the other end: barriers, posts, chain link, coils on top; behind it a searchlight ──
        for (let y = 9; y < 22; y += 2.02) { place(43.7, y, 0); barrier(stone('#C7C2B8')); } home(); for (let y = 0; y <= 22; y += 2.75) tube([43.75, y, 0], [43.75, y, 3.3], 0.035, 0.035, 5, STEEL, 2);
        for (let y = 0; y < 22; y += 2.75) cut([43.75, y, 0.05], [0, 2.75, 0], [0, 0, 3.1], rkInk(11, '#B8BEC4'), 0.9); [3.12, 3.28].forEach(z => box(43.74, 43.76, 0, 22, z, z + 0.015, STEEL, { d: 1 }));
        // Wires across the street.
        [[6, 9.4], [15, 6.8], [29, 8.2], [37, 7.4]].forEach(([x, z]) => { for (let i = 0; i < 9; i++) { const at = t => [x + 1.6 * t, 8 + 14 * t, z - 1.1 * 4 * t * (1 - t)]; tube(at(i / 9), at((i + 1) / 9), 0.014, 0.014, 3, DARK, 0.5); } });

        return rkDone(K, w, { box: [x0, y0, x1, y1], lamps: RT_LAMPS.map(([x, y, z, s]) => [x, y - s * 0.6, z]).concat([[26, 25.2, 4.6]]), fires: RT_FIRES, glows: RT_GLOWS, sun: RT_MOON, air: [0.026, 0.033, 0.043], haze: 0.02, reach: 110, look: 'town', sky: 'sky' });
    }
    // What lies on the ground, what is sprayed on walls, the glow round the signs.
    function rtMarks() {
        const rnd = ppRandom(9), { out, dab, lay } = rkDabs(rtSpot, (x, y) => (y < 10.4 || y > 19.6 ? 0.012 : 0));
        for (let x = -30; x < 72; x += 4) if (x < 27 || x > 31) [-0.13, 0.13].forEach(k => dab('line', x + 2, 15 + k, 4, 0.13)); for (let y = 11.1; y < 19.3; y += 1.02) dab('bar', 29, y, 3, 0.5, 0); dab('bar', 31.2, 13, 0.35, 4);
        [[14.5, 14], [34.6, 16.4], [23, 19]].forEach(([x, y]) => dab('cover', x, y, 0.8, 0.8, rnd() * 6));
        [[19.6, 14.6, 2.6], [23.8, 16.4, 1.9], [28.2, 13.4, 2.2], [31, 16.6, 2.8], [35.6, 12.4, 2], [15, 17.2, 2.4], [12, 13.2, 2], [25.6, 23.6, 2.2], [15, 4.6, 2.2], [20.6, 9.2, 1.6], [37.4, 5.2, 2], [39.4, 16.2, 1.7]].forEach(([x, y, s], i) => dab('blood' + i % 4, x, y, s, s, rnd() * 6, 0.01));
        for (let i = 0; i < 260; i++) { const near = rnd() < 0.55, x = 0.5 + 43 * rnd(), y = near ? (rnd() < 0.5 ? 8.3 + 2.8 * rnd() : 18.9 + 2.9 * rnd()) : 10.5 + 9 * rnd(), s = 0.18 + 0.26 * rnd(); dab('paper' + Math.floor(rnd() * 12), x, y, s, s, rnd() * 6, 0.012 + 0.004 * rnd()); }
        [['graf0', 13.02, 2.2, 3, 1.5], ['graf1', 22.02, 23.2, 3.4, 1.7], ['graf2', 28.02, 1.8, 4, 2]].forEach(([n, x, y, a, b]) => lay(n, [x, y, 0.5], [0, a, 0], [0, 0, b], 2));
        const halo = (k, o, u, v) => lay('halo' + k, o, u, v, 1);
        halo(0, [9.76, 18.6, 2.8], [0, 5.4, 0], [0, 0, 8.4]); halo(0, [9.48, 18.6, 2.8], [0, 5.4, 0], [0, 0, 8.4]); halo(2, [10.6, 19.6, 1.9], [10.8, 0, 0], [0, 0, 4]); halo(1, [19.9, 8.4, 1.8], [5, 0, 0], [0, 0, 3.4]); halo(3, [38.2, 21.6, 1.8], [5, 0, 0], [0, 0, 3.4]); halo(0, [31.6, 21.6, 1.8], [5, 0, 0], [0, 0, 3.4]); halo(2, [40.2, 8.9, 3.4], [3.8, 0, 0], [0, 0, 3.9]);
        return out;
    }

    // ── What it is made of ────────────────────────────────────────────
    // The shopfronts' sheet, a group a step.
    function rtFronts(b) {
        const { c, g, rnd, pick, at, box, grey, lit, fade, shape, disc, words, neon, dirt, star, hole, spray, pane, planks, shutter, frame } = b;
        return [
            () => {
                at('shop0', (w, h) => { frame(w, h, '#6E2A26'); pane(18, 26, 330, 250); lit('#C98A4A', 0.30, 18, 26, 330, 90); fade([[0, 'rgba(18,12,10,0)'], [1, 'rgba(8,8,10,.95)']], 18, 60, 330, 216); box('#1A1210', 18, 196, 330, 80); for (let i = 0; i < 5; i++) { disc('#120D0C', 60 + i * 62, 190, 18); box('#120D0C', 56 + i * 62, 190, 8, 60); } [90, 200, 310].forEach((x, i) => { box('#0D0A09', x - 1, 26, 3, 30); shape('#E8B06A', [[x - 20, 74], [x - 8, 54], [x + 8, 54], [x + 20, 74]]); if (i !== 1) shape(grey(0.9), [[x - 20, 74], [x - 8, 54], [x + 8, 54], [x + 20, 74]], g); }); box('#57211E', 182, 26, 8, 250); star(120, 160, 90); hole(264, 206, 46); box('#4C1D1A', 0, 276, w, 108); for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) box((i + j) % 2 ? '#B9AFA0' : '#7A2E29', 10 + i * 22, 290 + j * 24, 20, 22); box('#40201D', 366, 14, 132, h); pane(380, 30, 104, 216, '#33291F', '#0C0D10'); box('#C9B27A', 380, 256, 104, 8); neon('OPEN 24H', 108, 60, 110, 24, '#FF5A3C', 0.95); words('PUSH', 432, 280, 40, 12, '#C9B27A'); dirt(w, h, 26); });
                at('shop1', (w, h) => { frame(w, h, '#1B1512'); [[14, 20, 230], [258, 20, 240]].forEach(([x, y, k]) => { fade([[0, '#3A0F06'], [0.35, '#B3370C'], [0.7, '#FF9A2E'], [1, '#FFE28A']], x, y, k, 262); fade([[0, grey(0.18)], [0.4, grey(0.6)], [1, grey(1)]], x, y, k, 262, false, g); for (let i = 0; i < 26; i++) { const X = x + rnd() * k, l = 60 + 140 * rnd(); shape('rgba(255,226,130,.30)', [[X - 14, 282], [X - 5 + 10 * rnd(), 282 - l * 0.5], [X, 282 - l], [X + 7, 282 - l * 0.45], [X + 14, 282]]); } [90, 160].forEach(y2 => { box('#180A06', x + 14, y + y2, k - 28, 7); box('#000', x + 14, y + y2, k - 28, 7, g); for (let i = 0; i < 7; i++) { const X = x + 20 + rnd() * (k - 60), H = 14 + 26 * rnd(); box('#140805', X, y + y2 - H, 18, H); box('#000', X, y + y2 - H, 18, H, g); } }); }); [[14, 150], [372, 6]].forEach(([x]) => { box('#0E0A08', x + 116, 20, 7, 262); box('#000', x + 116, 20, 7, 262, g); }); hole(120, 90, 34, '#FFB347'); box('#2A1A14', 0, 282, w, 102); dirt(w, h, 40, 0.4); });
                at('shop2', (w, h) => { frame(w, h, '#3B463B'); pane(18, 26, 320, 256); pane(374, 26, 116, 300); planks(10, 58, 336, 4); planks(366, 70, 132, 4); box('#2E382F', 0, 290, 350, 94); spray('KEEP OUT', 180, 178, 260, 60, '#C22A22', -0.06); dirt(w, h, 26, 0.25); });
                at('shop3', (w, h) => { frame(w, h, '#20383C'); pane(16, 26, 350, 260, '#153036', '#081114'); lit('#BFF6EC', 1, 60, 44, 120, 6); lit('#5D7C7A', 0.22, 210, 44, 110, 6); fade([[0, 'rgba(110,240,220,.30)'], [1, 'rgba(60,160,150,0)']], 16, 50, 350, 190); fade([[0, grey(0.16)], [1, grey(0)]], 16, 50, 350, 190, false, g); for (let i = 0; i < 6; i++) { box('#7F9A9A', 26 + i * 57, 172, 51, 108); disc('#1A2A2C', 51 + i * 57, 226, 20); c.strokeStyle = '#B9CCCB'; c.lineWidth = 4; c.stroke(); } star(280, 120, 80); box('#182B2E', 0, 288, w, 96); box('#152629', 384, 14, 112, h); pane(396, 30, 88, 250, '#17353A', '#0A1518'); dirt(w, h, 20); });
            }, () => {
                at('shop4', (w, h) => { frame(w, h, '#4A2320'); fade([[0, '#D79A55'], [1, '#6B3A20']], 96, 16, 320, 360); fade([[0, grey(0.75)], [1, grey(0.3)]], 96, 16, 320, 360, false, g); for (let i = 0; i < 4; i++) { const x = 96 + i * 80; c.strokeStyle = '#B08A3A'; c.lineWidth = 7; c.strokeRect(x + 3, 16, 74, 362); g.strokeStyle = '#000'; g.lineWidth = 7; g.strokeRect(x + 3, 16, 74, 362); box('#D8B65A', x + (i % 2 ? 12 : 58), 180, 8, 60); box('#1A0E0A', x + 6, 300, 68, 76); box(grey(0.1), x + 6, 300, 68, 76, g); } hole(296, 120, 40, '#3A2013'); [[8, 40], [424, 40]].forEach(([x, y], i) => { box('#C8A24A', x, y, 80, 130); lit(i ? '#5A1713' : '#16324A', 0.55, x + 6, y + 6, 68, 118); words(i ? 'LAST' : 'NIGHT', x + 40, y + 36, 54, 18, '#F6E8C8', 0.9); words(i ? 'SHIFT' : 'ROUTE', x + 40, y + 60, 54, 18, '#F6E8C8', 0.9); disc('#E8C46A', x + 40, y + 96, 14); }); dirt(w, h, 16); });
                at('shop5', (w, h) => { frame(w, h, '#3A3632'); shutter(14, 14, w - 28, h - 26, ['#8C9096', '#5C6066']); spray('THEY HEAR YOU', 256, 150, 420, 74, '#D8402E', 0.03); spray('RUN', 390, 270, 120, 60, '#E6E2D6', -0.12); box('#23211F', 0, h - 14, w, 14); });
                at('shop6', (w, h) => { frame(w, h, '#7B4A3C'); for (let i = 0; i < h; i += 16) for (let j = -1; j < 17; j++) box(pick(['#83503F', '#744435', '#6A3D30']), j * 32 + (i / 16 % 2) * 16 + 1, i + 1, 30, 14); box('#C7BBA2', 118, 6, 276, h); box('#3B2217', 136, 40, 240, h); [146, 262].forEach(x => { pane(x, 54, 104, 214, '#5A3C22', '#1A120D'); fade([[0, grey(0.35)], [1, grey(0.05)]], x, 54, 104, 214, false, g); box('#D2AE5C', x + (x < 200 ? 90 : 6), 190, 7, 46); }); words('HOTEL', 256, 24, 120, 20, '#4A2A1C'); [[72, 120], [440, 120]].forEach(([x, y]) => { box('#2A2622', x - 4, y - 34, 8, 20); disc('#FFE0A0', x, y, 20); disc('#fff', x, y, 20, g); }); dirt(w, h, 20); });
                at('shop7', (w, h) => { frame(w, h, '#4A4843'); shutter(24, 30, w - 48, h - 40, ['#6E7A72', '#46504A']); for (let i = 0; i < 26; i++) shape(i % 2 ? '#1A1A1A' : '#C99A2A', [[i * 24 - 20, 26], [i * 24 + 4, 26], [i * 24 + 24, 4], [i * 24, 4]]); words('NO PARKING', 256, 150, 250, 40, '#D8D2C2'); spray('X', 420, 250, 80, 90, '#C8322A'); });
            }, () => {
                for (let k = 0; k < 8; k++) at('win' + k, (w, h) => { box('#9A9284', 0, 0, w, h); box('#4E463C', 8, 8, w - 16, h - 16); [[14, 14, w - 28, h / 2 - 20], [14, h / 2 + 4, w - 28, h / 2 - 20]].forEach(([x, y, a, b], i) => {
                    pane(x, y, a, b, '#232C34', '#0A0D11'); if (k === 3) { lit('#E9B566', 0.8, x, y, a, b); fade([[0, 'rgba(90,40,14,.1)'], [1, 'rgba(60,24,8,.7)']], x, y, a, b); if (!i) box('rgba(80,44,22,.55)', x, y, a * 0.3, b); } if (k === 4) { lit('#A9CBD6', 0.62, x, y, a, b); if (i) { shape('#0B0D10', [[x + 40, y + b], [x + 44, y + 40], [x + 58, y + 14], [x + 74, y + 14], [x + 86, y + 40], [x + 92, y + b]]); shape('#000', [[x + 40, y + b], [x + 44, y + 40], [x + 58, y + 14], [x + 74, y + 14], [x + 86, y + 40], [x + 92, y + b]], g); } }
                    if (k === 1 && i) box('#5F5A50', x, y, a, b * 0.7); if (k === 2) { hole(x + a * (0.3 + 0.4 * rnd()), y + b * 0.5, 36); } if (k === 7) { fade([[0, '#7A2408'], [0.6, '#FF8A24'], [1, '#FFE08A']], x, y, a, b); fade([[0, grey(0.5)], [1, grey(1)]], x, y, a, b, false, g); }
                    c.strokeStyle = '#2E2923'; c.lineWidth = 5; c.strokeRect(x, y, a, b); }); if (k === 5) planks(6, 50, w - 12, 3); if (k === 6) { box('#7E7466', 14, 14, w - 28, h - 28); for (let i = 0; i < 12; i++) box('rgba(30,26,20,.35)', 14 + i * 11, 14, 3, h - 28); hole(90, 150, 30); } if (k === 7) fade([[0, 'rgba(10,6,4,.9)'], [1, 'rgba(10,6,4,0)']], 0, 0, w, 60); dirt(w, h, 7, 0.22); });
                at('door', (w, h) => { frame(w, h, '#8C8880'); box('#A8A49A', 14, 12, w - 28, h - 12); [[28, 28], [28, 128]].forEach(([x, y]) => { c.strokeStyle = 'rgba(40,36,30,.6)'; c.lineWidth = 4; c.strokeRect(x, y, w - 56, 84); }); disc('#3A3630', w - 32, 132, 6); dirt(w, h, 12, 0.3); });
                at('cooler', (w, h) => { frame(w, h, '#A7A9A4'); for (let i = 0; i < 9; i++) box('#5B5D5A', 10, 12 + i * 11, 92, 5); disc('#3A3C3B', 128, 60, 24); dirt(w, h, 8, 0.4); }); at('vent', (w, h) => { frame(w, h, '#6A6C6C'); for (let i = 0; i < 8; i++) box('#26282A', 12, 12 + i * 13, w - 24, 7); });
                at('site', (w, h) => { frame(w, h, '#D9D4C6'); box('#B5281E', 0, 0, w, 84); words('QUARANTINE ZONE', w / 2, 44, w - 50, 46, '#FFF6EA'); words('EXIT BY LIFT ONLY', w / 2, 128, w - 120, 38, '#1E1C1A'); words('CURFEW 20:00 – 06:00', w / 2, 184, w - 170, 22, '#1E1C1A'); for (let i = 0; i < 22; i++) shape(i % 2 ? '#1A1A1A' : '#E0A92C', [[i * 24 - 24, h], [i * 24, h], [i * 24 + 22, h - 22], [i * 24 - 2, h - 22]]); dirt(w, h, 22, 0.3); });
            }, () => {
                rkCarArt(b);
                at('bulbs', (w, h) => { box('#3A2A1C', 0, 0, w, h); box(grey(0.35), 0, 0, w, h, g); for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) { const on = rnd() < 0.86; disc(on ? '#FFF0C8' : '#5A4A38', 8 + i * 16, 8 + j * 16, 5.5); disc(on ? '#fff' : '#000', 8 + i * 16, 8 + j * 16, 5.5, g); } }); at('bags', (w, h) => { box('#8C7E60', 0, 0, w, h); for (let j = 0; j < 4; j++) for (let i = -1; i < 5; i++) fade([[0, '#A89A78'], [1, '#4E4632']], i * 60 + (j % 2) * 30, j * 32, 57, 30); });
                at('lift', (w, h) => { box('#1B1D20', 0, 0, w, h); for (let i = -20; i < 44; i++) { shape('#6C7076', [[i * 16, 0], [i * 16 + 288, 288]], c, 1.6); shape('#6C7076', [[i * 16, 288], [i * 16 + 288, 0]], c, 1.6); } for (let i = 0; i < 40; i++) [[0, 0], [0, h - 26]].forEach(([x, y]) => shape(i % 2 ? '#15161A' : '#E0A92C', [[x + i * 26 - 26, y + 26], [x + i * 26, y + 26], [x + i * 26 + 26, y], [x + i * 26, y]])); box('#23262B', 120, 90, 144, 84); words('LIFT', 192, 122, 96, 40, '#F2E9D2', 0.5); lit('#FF2A1C', 1, 160, 150, 64, 14); });
            }, () => {
                at('bus', (w, h) => { box('#D9D6CC', 0, 0, w, h); box('#2C6B72', 0, 176, w, 44); box('#17191C', 0, 40, w, 112); for (let i = 0; i < 9; i++) { const x = 14 + i * 112; pane(x, 46, 102, 100, '#2B353C', '#0B0E12'); if (rnd() < 0.5) hole(x + 50, 98, 38); else if (rnd() < 0.4) star(x + 50, 90, 44); } [[250, 100], [700, 100]].forEach(([x, k]) => { box('#22262A', x, 34, k, 236); pane(x + 6, 44, k / 2 - 9, 214); pane(x + k / 2 + 3, 44, k / 2 - 9, 214); }); box('#0C0D0F', 372, 6, 280, 28); words('OUT OF SERVICE', 512, 20, 230, 18, '#FFB347', 0.95); [205, 845].forEach(x => disc('#08090A', x, 288, 62)); words('7', 60, 198, 24, 32, '#F2EFE4'); words('DOWNTOWN', 470, 198, 190, 26, '#F2EFE4'); spray('NO ONE LEFT', 560, 246, 240, 34, '#B8261E', -0.02); dirt(w, h, 40, 0.3); });
                at('busnose', (w, h) => { box('#D2CFC4', 0, 0, w, h); pane(16, 44, w - 32, 122); star(96, 110, 80); box('#0C0D0F', 40, 10, w - 80, 26); words('7 DOWNTOWN', w / 2, 23, 140, 16, '#FFB347', 0.95); box('#2C6B72', 0, 184, w, 36); [[18, 226], [198, 226]].forEach(([x, y]) => box('#DCE2E2', x, y, 40, 26)); box('#2A2C2F', 0, 260, w, 28); dirt(w, h, 14, 0.35); });
                at('hotel', (w, h) => { box('#1A1316', 0, 0, w, h); c.strokeStyle = '#6E2436'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); [...'HOTEL'].forEach((t, i) => neon(t, w / 2, 74 + i * 123, 74, 88, '#FF2E62', i === 2 ? 0.12 : 1)); });
                at('marquee', (w, h) => { box('#2A1A16', 0, 0, w, h); lit('#FFF3D6', 0.72, 14, 14, w - 28, h - 28); for (let i = 0; i < 4; i++) box('#8A7A60', 14, 44 + i * 27, w - 28, 1.5); words('TONIGHT', 180, 72, 220, 50, '#A3221A', 0.5); words('LAST SH FT', 600, 72, 500, 76, '#17130F', 0.05); words('SOLD OUT', 936, 52, 90, 24, '#17130F', 0.05); for (let i = 0; i < 64; i++) [5, h - 5].forEach(y => { const on = rnd() < 0.8; disc(on ? '#FFE9B8' : '#4A3A2A', 8 + i * 16, y, 4.4); disc(on ? '#fff' : '#000', 8 + i * 16, y, 4.4, g); }); dirt(w, h, 12, 0.2); });
                at('blade', (w, h) => { box('#2A1A16', 0, 0, w, h); box('#43201B', 10, 10, w - 20, h - 20); neon('PALACE', w / 2, h / 2 + 2, 190, 62, '#FFB03A', 1); });
                [['diner', '#FF3B2A', 'Diner', '"Segoe Script", "Brush Script MT", cursive'], ['pawn', '#FFC23A', 'PAWN'], ['laundry', '#35F0DC', 'LAUNDRY'], ['pharmacy', '#3CFF7A', 'PHARMACY']].forEach(([n, ink, t, face], i) => at(n, (w, h) => { box('#15161A', 0, 0, w, h); if (i === 3) { box(ink, 26, 42, 60, 22); box(ink, 45, 23, 22, 60); box('#fff', 26, 42, 60, 22, g); box('#fff', 45, 23, 22, 60, g); neon(t, 232, 54, 250, 50, ink, 1); } else neon(t, w / 2, 56, i ? 280 : 230, i ? 58 : 76, ink, 1, face ? { face } : {}); }));
                at('prices', (w, h) => { box('#1B2A3A', 0, 0, w, h); box('#C9322A', 0, 0, w, 44); words('FUEL', w / 2, 24, 90, 26, '#FFF4E6', 0.65); [['REG', '4.04'], ['SUP', '5.00'], ['DSL', '5.03']].forEach(([a, b], i) => { const y = 52 + i * 46; box('#0A0C0E', 74, y, 108, 38); words(a, 38, y + 20, 44, 20, '#E8E6DA', 0.4); words(b, 128, y + 20, 86, 30, '#FFB02E', 1, { face: 'Consolas, monospace' }); }); });
            }, () => {
                // Cut-outs: a plain colour, and in g how solid it is.
                [['graf0', 'NO WAY OUT', '#D7D2C4', 236, 62], ['graf1', 'DO NOT RUN', '#C93A2C', 230, 58], ['graf2', 'STAY OFF THE STREET', '#E0B63A', 246, 42]].forEach(([n, t, ink, a, b]) => at(n, (w, h) => { box(ink, 0, 0, w, h); for (let i = 0; i < 4; i++) words(t, w / 2 + 4 * (rnd() - 0.5), h / 2 + 4 * (rnd() - 0.5), a, b, ink, 0.62, { a: 0.62, turn: -0.04, face: '"Segoe Print", "Comic Sans MS", cursive', style: '700' }); }));
                [0, 1, 2, 3].forEach(i => at('blood' + i, (w, h) => { box(i > 1 ? '#1D0706' : '#300908', 0, 0, w, h); for (let k = 0; k < 40; k++) disc('rgba(10,3,3,.35)', rnd() * w, rnd() * h, 6 + 20 * rnd()); for (let k = 0; k < 14; k++) disc('rgba(90,18,14,.25)', rnd() * w, rnd() * h, 4 + 14 * rnd()); const x = w / 2, y = h / 2; for (let k = 0; k < 26; k++) { const a = rnd() * 6.28, r = 54 * Math.sqrt(rnd()) * (0.6 + 0.4 * rnd()), s = (14 + 20 * rnd()) * (1 - r / 90); disc('rgba(255,255,255,' + (0.35 + 0.4 * rnd()) + ')', x + r * Math.cos(a), y + r * Math.sin(a) * 0.8, Math.max(2, s), g); } for (let k = 0; k < 40; k++) { const a = rnd() * 6.28, r = 40 + 50 * rnd(); disc('rgba(255,255,255,.8)', x + r * Math.cos(a), y + r * Math.sin(a), 1 + 4 * rnd() * rnd(), g); } if (i % 2) { g.fillStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 5; k++) g.fillRect(x - 90, y - 14 + k * 7, 120 + 30 * rnd(), 3 + 3 * rnd()); } }));
                for (let i = 0; i < 12; i++) at('paper' + i, (w, h) => { const card = i % 4 === 3, ink = card ? '#7A6044' : pick(['#C9C4B4', '#B8B2A0', '#D6D2C6']); box(ink, 0, 0, w, h); const p = [[14 + 10 * rnd(), 12 + 14 * rnd()], [w - 14 - 12 * rnd(), 10 + 10 * rnd()], [w - 10 - 14 * rnd(), h - 12 - 14 * rnd()], [12 + 14 * rnd(), h - 10 - 10 * rnd()]]; shape('rgba(255,255,255,.96)', p, g); if (!card) for (let k = 0; k < 9; k++) box('rgba(40,38,34,.55)', 24, 24 + k * 6, 20 + 28 * rnd(), 2); if (i % 5 === 0) box('#3A3834', 26, 20, 40, 10); shape('rgba(0,0,0,.22)', [p[0], [w / 2, h / 2], p[3]]); });
                at('cover', (w, h) => { box('#2E2E30', 0, 0, w, h); disc('#fff', 64, 64, 60, g); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) box('#17181A', 18 + i * 16, 18 + j * 16, 9, 9); c.strokeStyle = '#4A4A4C'; c.lineWidth = 5; c.beginPath(); c.arc(64, 64, 56, 0, 7); c.stroke(); });
                const worn = (name, ink) => at(name, (w, h) => { box(ink, 0, 0, w, h); box('rgba(255,255,255,.82)', 0, 0, w, h, g); for (let i = 0; i < w * h / 60; i++) { g.fillStyle = 'rgba(0,0,0,' + (0.3 + 0.7 * rnd()) + ')'; g.fillRect(rnd() * w, rnd() * h, 1 + 5 * rnd(), 1 + 4 * rnd()); } }); worn('bar', '#BDBBB2'); worn('line', '#C79A2E');
                [['#FF2458', 0], ['#2BE8D4', 1], ['#FFB765', 2], ['#38FF80', 3]].forEach(([ink, i]) => at('halo' + i, (w, h) => { box(ink, 0, 0, w, h); const d = g.createRadialGradient(32, 32, 0, 32, 32, 30); [[0, 0.8], [0.3, 0.42], [0.65, 0.12], [1, 0]].forEach(([t, a]) => d.addColorStop(t, grey(a))); box(d, 0, 0, w, h, g); }));
                [['MISSING', '#E9E4D2', '#1C1A18'], ['CURFEW', '#C62B22', '#FFF2E2'], ['STAY INSIDE', '#E3B93A', '#1C1A18'], ['LAST SHIFT', '#1C2E44', '#F0D9A4']].forEach(([t, a, b], i) => at('poster' + i, (w, h) => { box(a, 0, 0, w, h); words(t, w / 2, 24, w - 24, 22, b); if (!i) { box('#6A6458', 34, 42, 60, 60); disc('#A89F8E', 64, 68, 16); } else for (let k = 0; k < 5; k++) box(b, 20, 50 + k * 12, w - 40 - 30 * rnd(), 4); dirt(w, h, 5, 0.4); }));
            }
        ];
    }
    // The dead town's outline: 360 degrees across, 20 up from the horizon. The night over it is worked out in the shader.
    function rtSky(mk) {
        const W = 2048, H = 128, cv = mk(W, H), c = cv.getContext('2d'), rnd = ppRandom(4);
        for (let r = 0; r < 2; r++) for (let x = 0; x < W;) { const w = 14 + 34 * rnd(), h = (r ? 12 : 26) + (r ? 34 : 46) * rnd() * rnd(); c.fillStyle = r ? '#12161D' : '#20262F'; c.fillRect(x, H - h, w, h); if (rnd() < 0.3) { c.beginPath(); c.moveTo(x, H - h); c.lineTo(x + w * 0.4, H - h - 9); c.lineTo(x + w * 0.6, H - h + 3); c.lineTo(x + w, H - h - 5); c.lineTo(x + w, H - h + 6); c.lineTo(x, H - h + 6); c.fill(); } for (let i = 0; i < 5 * r; i++) if (rnd() < 0.35) { c.fillStyle = rnd() < 0.8 ? 'rgba(255,196,110,.65)' : 'rgba(170,210,230,.6)'; c.fillRect(x + 3 + rnd() * (w - 7), H - h + 4 + rnd() * (h - 8), 2, 2.4); } x += w + (rnd() < 0.2 ? 6 * rnd() : 0); }
        return cv;
    }
    // Both sides of the street as the wet ground mirrors them, 50 m by 8: only what shines. The south side above, the north below.
    function rtShine(mk) {
        const cv = mk(512, 128), c = cv.getContext('2d'); c.fillStyle = '#04060A'; c.fillRect(0, 0, 512, 128); const at = (north, x0, x1, z0, z1, ink, a = 1) => { const X = x => (x + 3) / 50 * 512, Y = z => (north ? 64 : 0) + (1 - z / 8) * 64; c.globalAlpha = a; c.fillStyle = ink; c.fillRect(X(x0), Y(z1), X(x1) - X(x0), Y(z0) - Y(z1)); }; c.filter = 'blur(2px)';
        at(1, 9, 10.4, 4.6, 8, '#FF2E62'); at(1, 12.2, 19.8, 3.3, 4.4, '#FFE6B8'); at(1, 14.4, 17.6, 0.2, 2.9, '#B0702E', 0.8); at(1, 31.5, 34, 3.1, 3.7, '#FF3B2A'); at(1, 30.8, 33.6, 1.6, 2.8, '#8A5426', 0.7); at(1, 40, 42.4, 3.1, 3.7, '#3CFF7A'); at(1, 6, 8.6, 3.1, 3.7, '#FFC23A', 0.7); at(0, 8.9, 12.6, 0.7, 2.9, '#FF8A24'); at(0, 24, 26.6, 3.1, 3.7, '#35F0DC'); at(0, 23.4, 26, 1.8, 2.8, '#2A8076', 0.7); at(0, 35.6, 39.2, 0.8, 2.8, '#6A7F8A', 0.7); at(0, 41.2, 43, 4.4, 6.2, '#E08A2A', 0.8); return cv;
    }

    // ── Its programs ──────────────────────────────────────────────────
    // The moon behind the clouds: where it stands, what it does to people, to your hands, to walls and ground.
    const RT_MOON = { dir: [-0.862, 0.086, 0.499], on: [0.056, 0.074, 0.104], air: [0.046, 0.056, 0.076], rim: [0.16, 0.20, 0.27], hand: [0.34, 0.46, 0.66], bake: [0.105, 0.135, 0.185, 15], shade: [0.046, 0.056, 0.075] };
    const RTL_SRC = {
        tile: rkTiles(['tarmac', 'pave', 'brick', 'concrete', 'plaster', 'shutter', 'boards', 'rubble', 'metal', 'cloth', 'glass', 'link'].map(k => RKL_TILE[k])),
        town: [RKL_VERT, rkLook({ floor: `// Wet ground: puddles by a slow noise, in them the lamps, and both sides of the street.
  if(N.z>.7&&K.w<1.5){float w=smoothstep(.44,.60,textureLod(tTown,vec3(P.xy*.034+.13,0.),3.5).a)*(K.w<.5?1.:.5),g=mix(.30,1.,w);a*=mix(1.,.52,w);c=a*l;vec3 R=reflect(-V,normalize(vec3((vec2(t.a,t.g*2.)-.5)*mix(.12,.03,w),1.)));
   float s=((R.y>0.?22.:8.)-P.y)/(abs(R.y)<1e-3?1e-3:R.y);vec2 h=vec2(P.x+R.x*s,R.z*s);vec3 e=textureLod(tGlow,vec2((h.x+3.)/50.,(R.y>0.?.5:0.)+clamp(1.-h.y/8.,.02,.98)*.5),mix(3.6,2.,w)).rgb;e*=e*smoothstep(8.,6.,h.y);
   s=(5.35-P.z)/max(R.z,.02);float m=texture(tGrid,(P.xy+R.xy*s-hall.xy)/hall.zw).g;c+=F*g*(e*3.4+vec3(1.,.78,.50)*m*m*1.6+vec3(.026,.033,.045));}
  else` })],
        sky: rkSky(` // Dark overhead, a dirty glow low down, most of it where the town burns; clouds with the moon behind them.
 vec3 c=mix(vec3(.062,.052,.052),vec3(.021,.030,.046),smoothstep(0.,.30,h));c=mix(c,vec3(.007,.010,.018),smoothstep(.25,.95,h));vec2 w=normalize(d.xy+1e-5);
 c+=vec3(.20,.075,.022)*(pow(max(-w.x,0.),10.)+.5*pow(max(dot(w,vec2(.5,-.86)),0.),16.))*exp(-h*7.)*(.8+.2*Air.x);
 vec2 q=d.xy/(h+.16);float n=G(q*2.2+eye.w*.006,3.)*.6+G(q*5.+9.,7.)*.4,k=smoothstep(.44,.66,n),m=max(dot(d,Sun[0].xyz),0.);
 c+=vec3(.55,.66,.82)*(smoothstep(.99958,.99972,m)*1.3*(1.-.75*k)+pow(m,1200.)*.35+pow(m,40.)*.055+pow(m,8.)*.022);c=mix(c,c*.45+vec3(.030,.037,.050)*(1.+5.*pow(m,14.)),k*.75);
 vec4 s=textureLod(tSky,vec2(atan(d.x,d.y)*.15915+.5,1.-clamp(h*2.9,.01,1.)),0.);c=mix(c,s.rgb*s.rgb*1.3,s.a*step(h,.34));c=mix(c,Air.yzw,smoothstep(.09,-.01,d.z)*.85);`),
    };
    Object.assign(RK_PLACES.town, { build: rtBuild, marks: rtMarks, src: RTL_SRC, tile: 'tile', tiles: 12, cells: RT_CELL, sheet: rtFronts, sky: rtSky, shine: rtShine });
    // As range-horde.js and body-look.html call them.
    function rtInit(G) { rkInit(G, 'town'); G.town = true; }
    const rtWreck = rkWreck;

