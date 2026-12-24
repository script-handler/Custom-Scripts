    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE YARD (a freight yard in the late sun, for Team Deathmatch; a place of range-place.js)
    // ═══════════════════════════════════════════════════════════════════
    // Red starts in the west (small x), blue in the east. Turned half round its middle it is the same yard: what stands is written down once, for the west, and turned for the east (rwBoth);
    // only colours, signs and dirt differ. Three ways: through the warehouse, and round it north and south; each side lane is tight at one side's end and open at the other's.
    const RW_SIZE = [52, 32], rwTurn = ([x, y, yaw = 0, ...more]) => [52 - x, 32 - y, yaw + Math.PI, ...more], rwBoth = l => l.concat(l.map(rwTurn));
    // Containers [x, y, yaw, half its length, open: 0 shut, 1 at both ends]; crates [x, y, yaw, half across, half along, how high]; barriers; sandbags [x, y, yaw, half along]; pallets [x, y, yaw, how high].
    const RW_CANS = rwBoth([[10.6, 15.4, 0, 3.03, 0], [22.6, 27.75, 1.5708, 3.03, 1], [12, 28, 0.7854, 3.03, 0], [14, 6.9, 0.2, 3.03, 0]]);
    const RW_CRATES = rwBoth([[17.3, 23.35, 0, 0.6, 0.7, 2.4], [16.9, 8.8, 0, 0.8, 0.7, 2.4], [13.2, 24.6, 0.3, 0.6, 0.6, 1.2], [15.2, 17.4, 0, 0.6, 0.6, 1.2], [20.8, 15.6, 0, 0.6, 0.6, 1.2], [28.9, 21.1, 0, 0.7, 1.25, 2.4]]).concat([[26, 16, -0.42, 0.75, 2.1, 2.5]]);
    const RW_WALLS = rwBoth([[14.4, 20.4, 1.4], [9.4, 23.4, 1.1]]), RW_BAGS = rwBoth([[16.4, 26.6, -0.5, 1.1], [43.6, 24.6, 1.3, 1.2]]), RW_PALLETS = rwBoth([[28.2, 25, 0, 1.05], [21.2, 11, 0.2, 0.9]]), RW_REELS = rwBoth([[35.3, 28.3, 0, 0.45, 1.05]]);
    const RW_DRUMS = rwBoth([[19.2, 23]]), RW_BOMBS = rwBoth([[29.9, 28.3], [14.2, 16.6], [6.2, 5]]), RW_CARS = rwBoth([[8, 3, 1.9]]);
    // Racks; cabins (the lamp room by the side door); wagons [x, y, yaw, half across, half along]; the crane's four legs; cable drums (RW_REELS) stand on edge, 2.1 m across; the long containers, two high,
    // that close the open corners (RW_ENDS), and the fence at the tight ones [x0, x1, y0, y1].
    const RW_RACKS = rwBoth([[22.4, 19.4, 1.5708, 0.5, 2.7]]), RW_CABINS = rwBoth([[32, 24.4, 0, 1.2, 1.75]]), RW_WAGONS = rwBoth([[25.7, 30.55, 1.5708, 1.45, 5.3]]), RW_LEGS = rwBoth([[33.6, 29.3, 0, 0.5, 0.5], [18.4, 29.3, 0, 0.5, 0.5]]), RW_ENDS = rwBoth([[3.64, 3.64, 2.3562, 1.22, 6.1]]), RW_FENCE = [[6.85, 7.15, 22.65, 25.4], [7.15, 10.9, 25.2, 25.4], [13.2, 15.4, 31, 32]];
    // Walls [x0, y0, x1, y1, [from, to] of each way through, along it].
    const RW_ROOMS = [
        [0, 9.5, 0, 22.5], [0, 22.5, 7, 22.5], [0, 9.5, 7, 9.5, [1.6, 3.4]], [7, 9.5, 7, 22.5, [1.5, 3.3], [9.9, 11.7]], [4.8, 12.6, 4.8, 19.5],
        [18, 9.5, 18, 22.5, [2, 4.8]], [18, 22.5, 34, 22.5, [3.6, 6.3]]
    ];

    function rwWorld() {
        const [W, H] = RW_SIZE, w = { W, H, solids: [], casts: [], targets: [], call: {}, finish: [], start: [2, 16], face: 1.5708, soft: true, first: [], gates: [] }, { solid, at, turned } = rkStand(w), slabs = [];
        // Its corners are cut; outside is what lies wholly behind that.
        const cut = (x, y) => x + y < 9 || (y > 23 && x < 7) || (y > 25.4 && y - x > 17.4); w.at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H || cut(x + 0.5, y + 0.5) || cut(W - x - 0.5, H - y - 0.5) ? ' ' : '.');
        [[-2, W + 2, -2, 0], [-2, W + 2, H, H + 2], [-2, 0, 0, H], [W, W + 2, 0, H]].forEach(q => solid(...q, 5, 'stone'));
        const wall = ([x0, y0, x1, y1, ...ways], turn) => { const long = x1 > x0 ? x1 - x0 : y1 - y0, flat = x1 > x0, put = (a, b) => { if (b - a < 0.01) return; let q = flat ? [x0 + a, x0 + b, y0 - 0.15, y0 + 0.15] : [x0 - 0.15, x0 + 0.15, y0 + a, y0 + b]; if (turn) q = [W - q[1], W - q[0], H - q[3], H - q[2]]; solid(...q, 4.5, 'metal'); }; let from = 0; ways.forEach(([a, b]) => { put(from, a); from = b; }); put(from, long); };
        RW_ROOMS.forEach(q => { wall(q); wall(q, true); });
        // At a right angle it is one box; else squares along its edge, for whoever walks into it, and bigger ones inside, so that no bullet finds a way between them.
        const lay = (x, y, yaw, hx, hy, h, kind, thing) => {
            const k = Math.round(yaw / 1.5708), c = Math.cos(yaw), s = Math.sin(yaw), more = thing === undefined ? {} : { thing }; if (Math.abs(yaw - k * 1.5708) < 0.02) return at(x, y, k % 2 ? hy : hx, k % 2 ? hx : hy, h, kind, false, more);
            slabs.push([x, y, yaw, hx, hy, h]); w.casts.push(slabs[slabs.length - 1]); const put = (u, v, r) => at(x + u * c + v * s, y - u * s + v * c, r, r, h, kind, true, Object.assign({ part: true }, more)), big = Math.min(hx, hy) / (Math.abs(c) + Math.abs(s)), n = Math.ceil((hy - big) / big), r = 0.25, a = Math.ceil(hx / 0.5), b = Math.ceil(hy / 0.5);
            for (let i = 0; i <= n; i++) put(0, (hy - big * (Math.abs(c) + Math.abs(s))) * (2 * i / Math.max(1, n) - 1), big); for (let i = 0; i <= a; i++) [-1, 1].forEach(e => put((hx - r) * (2 * i / a - 1), e * (hy - r), r)); for (let i = 1; i < b; i++) [-1, 1].forEach(e => put(e * (hx - r), (hy - r) * (2 * i / b - 1), r));
        };
        RW_ENDS.forEach(([x, y, a, hx, hy]) => { const c = Math.cos(a), s = Math.sin(a); slabs.push([x, y, a, hx, hy, 5.2]); w.casts.push(slabs[slabs.length - 1]); for (let i = 0; i <= 17; i++) { const v = (hy - 0.35) * (2 * i / 17 - 1), u = -hx + 0.35; at(x + u * c + v * s, y - u * s + v * c, 0.35, 0.35, 5.2, 'metal', true, { part: true }); } });
        RW_FENCE.forEach(([a, b, c, d]) => { solid(a, b, c, d, 3, 'fence', true); solid(W - b, W - a, H - d, H - c, 3, 'fence', true); });
        RW_CANS.forEach(([x, y, a, l, open]) => { if (!open) return lay(x, y, a, 1.22, l, 2.6, 'metal'); const s = Math.sin(a), c = Math.cos(a); [-1.17, 1.17].forEach(u => lay(x + u * c, y - u * s, a, 0.05, l, 2.6, 'metal')); });
        RW_CRATES.forEach(([x, y, a, hx, hy, h]) => lay(x, y, a, hx, hy, h, 'crate')); RW_WALLS.forEach(([x, y, a]) => turned(x, y, a, 0.22, 1, 0.84, 'stone', 0.8)); RW_BAGS.forEach(([x, y, a, l]) => lay(x, y, a, 0.32, l, 1.02, 'bags')); RW_PALLETS.forEach(([x, y, a, h]) => lay(x, y, a, 0.5, 0.6, h, 'crate'));
        RW_RACKS.forEach(([x, y, a, hx, hy]) => lay(x, y, a, hx, hy, 3.2, 'crate')); RW_CABINS.forEach(([x, y, a, hx, hy]) => lay(x, y, a, hx, hy, 2.7, 'metal')); RW_WAGONS.forEach(([x, y, a, hx, hy]) => lay(x, y, a, hx, hy, 3.7, 'metal')); RW_LEGS.forEach(([x, y, a, hx, hy]) => lay(x, y, a, hx, hy, 5, 'metal')); RW_REELS.forEach(([x, y, a, hx, hy]) => lay(x, y, a, hx, hy, 2.1, 'crate'));
        RW_DRUMS.forEach(([x, y]) => at(x, y, 0.27, 0.27, 0.9, 'barrel')); RW_BOMBS.forEach(([x, y], i) => at(x, y, 0.27, 0.27, 0.9, 'barrel', false, { thing: 20 + i }));
        RW_CARS.forEach(([x, y, a], i) => [[-1.6, 0.68, 0.98, 0.9], [-0.15, 0.78, 1.4, 1.36], [1.55, 0.74, 0.92, 0.82]].forEach(([t, l, h, c]) => turned(x + Math.sin(a) * t, y + Math.cos(a) * t, a, 0.8, l, h, 'metal', c, i)));
        w.things = RW_CARS.map(([x, y, yaw], i) => ({ kind: 'car', i, x, y, yaw })).concat(RW_BOMBS.map(([x, y], i) => ({ kind: 'barrel', i: 20 + i, x, y, yaw: 0 })));
        const red = [1.3, 3.1].flatMap(x => [13.2, 14.9, 16.6, 18.3].map(y => [x, y, 1.5708])); w.starts = { red, blue: red.map(rwTurn) };
        w.spots = rwBoth([[3.4, 7.9, 0.9], [9, 21.8, 1.57], [8.2, 24.4, 1.57], [16.2, 30.9, 1.7], [12.6, 1.3, 1.2], [16.4, 15.6, 1.57], [20.4, 25, 1.57], [10.4, 8.6, 1.57]]); w.top = rkTop(w, { cars: RW_CARS, walls: RW_WALLS, slabs }); return w;
    }
    RK_PLACES.yard = { name: 'The Yard', world: rwWorld };

    // ── What stands there ─────────────────────────────────────────────
