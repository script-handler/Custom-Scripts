    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE ISLAND (a fishing harbour at dusk, for the zombies; on range-gl.js and range-place.js)
    // ═══════════════════════════════════════════════════════════════════
    // Wrackholm: a coast road from its broken causeway to the ferry; an inn, a chapel in its ring of graves, a cottage, a boat shed and a net yard, the sea all round, a light on
    // its skerry. x runs east, y north, metres; where you walk it is flat, what lies lower or higher is only drawn.
    //   riWorld    the place as the rules know it: what stands in the way, where you start, where they come in, the ferry out; riTop how high things look
    //   riBuild    the same as things to draw; riMarks what lies on the ground; riSheet its pictures; riGround what the ground is made of where, riSky its horizon
    //   RIL_SRC    itile (surfaces), ibake (the light, with roofs), isle, icut, isea, isky, ibeam
    // The shore, against the clock from the ferry: [x, y, what stops you from here to the next: 0 the water's edge, else rocks so high; how it looks: 0 not at all, 1 a beach, 2 rocks, 3 a slipway, 4 a cliff].
    const RI_SHORE = [[3, 1, 0, 0], [21.5, 1, 0, 0], [21.5, 5.4, 0, 2], [23.4, 4.2, 0, 2], [25, 3.5, 0, 3], [30, 3.5, 0, 1], [32.4, 4.5, 0, 1], [35.6, 3.7, 0, 1], [40.6, 3.7, 0, 1], [44, 4.9, 1.9, 4], [45.7, 7, 2.2, 4], [46.9, 10.4, 2.4, 4], [49.5, 11.2, 0, 0], [49.5, 16.2, 0, 2],
        [48.9, 17.4, 0, 2], [49.5, 22, 0, 2], [49, 27.4, 2.6, 4], [47.6, 31.2, 2.8, 4], [43.6, 33.6, 2.8, 4], [38.6, 34, 0, 2], [36.3, 33.2, 0, 2], [36.3, 28.6, 0, 2], [35.1, 27.4, 0, 2], [34.1, 28.6, 0, 2], [34.1, 33.4, 2.4, 4], [29.4, 34.2, 2.8, 4], [23, 33.6, 2.8, 4], [17, 32.9, 2.8, 4], [10.6, 32.4, 2.4, 4], [6.6, 30.6, 0, 2], [4, 27.2, 0, 2], [2.9, 23.4, 0, 2], [2.3, 20, 0, 2], [1, 17, 0, 2], [1, 12, 0, 2], [3, 10, 0, 0]];
    // The harbour's basin; the ferry's deck across its mouth; the planks over the inlet in the north: x0, x1, y0, y1.
    const RI_BASIN = [6.5, 18, 6, 10], RI_FERRY = [6.2, 18.3, 1, 6], RI_PLANKS = [34, 36.4, 30.4, 32.2];
    // The coast road's middle, from the causeway to the quay, and how wide it is.
    const RI_ROAD = [[56, 12.6], [49.5, 13.7], [43.4, 15.6], [37.6, 17.6], [32, 18.7], [26.4, 18.4], [20.6, 16.9], [14.6, 15.3], [9, 14.9], [5, 13.4], [4.7, 9.6]], RI_WIDE = 4.4;
    // Houses: x0, x1, y0, y1, how thick their walls are, how high to the eaves, which way the ridge runs, and the ways in: [side, from, to, how high its sill is].
    const RI_HOUSES = {
        inn: { at: [7, 15, 18.7, 23.7], t: 0.3, h: 2.8, ridge: 'x', gaps: [['s', 10.45, 12.05, 0], ['n', 8.95, 10.55, 0], ['w', 20.45, 21.55, 0.95]] },
        chapel: { at: [24, 31, 24.6, 28.8], t: 0.35, h: 3, ridge: 'x', gaps: [['w', 25.95, 27.55, 0], ['s', 27.95, 29.55, 0]] },
        cottage: { at: [38, 45, 23.2, 27.7], t: 0.3, h: 2.4, ridge: 'x', gaps: [['s', 41.45, 43.05, 0], ['n', 39.45, 41.05, 0], ['e', 24.95, 26.05, 0.95], ['w', 24.95, 26.05, 0.95]] },
        shed: { at: [23, 31, 6, 14.5], t: 0.2, h: 3.4, ridge: 'y', gaps: [['n', 24.95, 29.05, 0], ['s', 24.45, 30.05, 0], ['w', 10.45, 12.55, 0], ['e', 8.45, 10.55, 0]] }
    };
    // Closed ones: x, y, yaw, half across, half along, how high: the harbour office, the inn's wash-house, the cottage's store, two net sheds, a boat upside down.
    const RI_HUTS = [[2.9, 13.6, 0, 1.3, 1.2, 3], [7.5, 27.35, 0, 1.15, 1.05, 2.4], [37.9, 29.5, 0.06, 0.9, 1, 2.3], [35.9, 11.9, 0.3, 1, 1.1, 6], [40.1, 10.3, 0.3, 1, 1.1, 6.6], [45, 8.8, -0.4, 1.2, 1.7, 2.2]];
    // Walls, from point to point, 0 a gap: 'white' rendered, over your head; 'dry' stones laid without mortar, to climb: [how thick, how high].
    const RI_WALLS = [
        ['white', [7, 23.7], [6, 23.7], [5.9, 24.4], 0, [5.45, 26.8], [5.2, 28.4], [12.2, 28.85], 0, [14.5, 29.05], [18.4, 29.3], [18.2, 24.7]], ['dry', [18.1, 22.3], [17.8, 18.9], [15, 18.8]],
        ['dry', [30.7, 21.8], [28.5, 21.25], 0, [26.2, 21.15], [23.6, 21.9], [21.6, 23.7], [21, 25.5], 0, [21.05, 27.9], [21.7, 29.2], [23.8, 30.8], [27, 31.4], [29.4, 31.2]], ['dry', [33.5, 27.4], [33.4, 25.4], [32.6, 23.4], [30.7, 21.8]],
        ['dry', [38.1, 20.75], [36.4, 21.2], [36, 24.6], 0, [36.15, 27], [36.7, 28.4]], ['dry', [40.5, 20.1], [46.8, 18.4], [46.9, 24], 0, [46.65, 26.4], [46.2, 30], [43.4, 30.9], 0, [41.1, 31.1], [37, 30.9]],
        ['white', [33.4, 15.6], [35.2, 15.2], 0, [37.5, 14.5], [41, 13.4]], ['dry', [41.1, 13.4], [47, 11.6]]
    ];
    const RI_WALL = { white: [0.3, 2.1], dry: [0.44, 1] };
    // Boats on land: x, y, yaw, half across, half along, how high the gunwale is.
    const RI_BOATS = [[27, 10.4, 0.05, 1.05, 2.9, 1.95], [34.8, 7.7, 0.42, 0.95, 2.3, 1.3], [40.6, 6.8, -0.85, 1.1, 2.8, 2.05], [34.4, 5.4, 1.3, 0.8, 1.9, 0.8]];
    const RI_CARS = [[34, 17.2, 1.55, 'cop', '#9FB0A4', 'pickup'], [19.6, 17.1, -2.0, 'sedan', '#B9A98A'], [9.2, 3.5, 1.5708, 'sedan', '#6E2F2A'], [48.4, 13.5, 0.3, 'wreck', '#5A4A42', 'burnt']];
    const RI_BOMBS = [[9.6, 29.9], [16.9, 27.9], [25.2, 20.4], [34.6, 24], [48, 21.4], [38.9, 14.9], [29.8, 15.4], [34.6, 11.3], [5.9, 10.7], [17.5, 5.4], [18.6, 10.8], [19.2, 11.2], [42.6, 10], [4.9, 17]];
    const RI_BARRELS = [[22.4, 14.9], [48.8, 16.4], [31.9, 29.9]];
    // Lobster pots and fish boxes: x, y, yaw, half across, half along, how high. Graves: x, y. Net racks: from, to. Boulders to climb: x, y, half across, half along, how high.
    const RI_STACKS = [[19.9, 8.4, 0.1, 0.5, 0.95, 0.9], [7.7, 11.8, 0, 0.45, 0.75, 0.95], [16.4, 13.2, 0.5, 0.6, 0.6, 0.8], [33.1, 12.6, 0.2, 0.5, 1, 1], [16.4, 21.2, 0, 0.5, 0.5, 0.8], [4.6, 5.2, 0, 0.45, 0.8, 0.85]];
    const RI_GRAVES = [[22.6, 24.4], [22.7, 28.5], [24.4, 23], [26, 22.7], [27.4, 23.4], [29.9, 23.2], [31.3, 24], [32.3, 26], [25.1, 30], [27.6, 30.1]];
    const RI_RACKS = [[35.6, 5.5, 38.9, 5.2]];
    const RI_BOULDERS = [[15.8, 30.9, 0.9, 0.7, 1.1], [31.8, 32.2, 0.9, 0.7, 1.2], [48.2, 25.6, 0.6, 0.9, 1.2], [4.3, 22.2, 0.8, 0.6, 0.9], [2.2, 17.4, 0.7, 0.8, 1.2], [22.3, 7.1, 0.55, 0.6, 0.7]];
    // The fish market's posts; lamps [x, y, how high]; the cross on its steps, where the road is widest.
    const RI_POSTS = [[8.4, 11], [11.2, 11], [14, 11], [8.4, 13], [11.2, 13], [14, 13]], RI_LAMPS = [[21.2, 13.2, 4.2], [32.4, 15.4, 4.2], [42.2, 18.7, 4.2], [18.6, 1.5, 3.6], [5.9, 1.5, 3.6]], RI_CROSS = [29.8, 18.1];

    function riWorld() {
        const w = { W: 50, H: 35, solids: [], casts: [], targets: [], call: {}, finish: [], soft: true, start: [43.2, 15.7], face: -1.26, lift: [12.6, 15.8, 2.1, 5.8], out: { name: 'ferry', at: [14.2, 4], lamps: [[12.7, 5.9, 1.15], [14.2, 5.9, 1.15], [15.7, 5.9, 1.15], [12, 1.95, 2.4]] }, first: [[31.4, 20.4, 'officer'], [30.6, 16.8], [26.6, 19.4], [27.4, 16.8], [23.4, 18.6], [24.8, 16.6, 'crawler'], [21.6, 19.6]],
            gates: [[47.4, 29.2], [44.4, 31.9], [39, 32.8], [30.6, 33.2], [20.4, 32], [12, 31], [4.6, 26], [3.8, 20.8], [2, 15.8], [20.6, 1.9], [21.8, 6.2], [27.4, 4], [32.4, 5.8], [40.6, 4.4], [43.8, 6.6], [37.8, 13.4], [6.9, 25], [14, 22.4], [29.4, 27.9], [44.2, 26.7], [39.6, 30.2], [24, 13.6]] };
        const { solid, at, turned } = rkStand(w), block = (x, y, yaw, hx, hy, h, kind) => { if (yaw) turned(x, y, yaw, hx, hy, h, kind); else { w.casts.push([x, y, 0, hx, hy, h]); at(x, y, hx, hy, h, kind, true, { part: true }); } };
        // A long thing from a to b, t thick, in as many boxes as keep it within dev / 2 of where it is drawn.
        const run = (a, b, t, h, kind, more, dev = 0.14) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = Math.abs(b[0] - a[0]) / l, v = Math.abs(b[1] - a[1]) / l, n = Math.max(1, Math.ceil(l * u * v / dev)), p = l / n * u * v / 2; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; at(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (u * l / n + v * t) / 2 - (u > v ? 0 : p / v), (v * l / n + u * t) / 2 - (u > v ? p / u : 0), h, kind, true, Object.assign({ part: true }, more)); } };
        const cast = (a, b, t, h) => w.casts.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), t / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + t * 0.4, h]);

        // ── The shore ──
        const S = RI_SHORE, B = RI_BASIN, P = RI_PLANKS, land = new Set(), inside = (x, y) => { let odd = false; for (let i = 0, j = S.length - 1; i < S.length; j = i++) if ((S[i][1] > y) !== (S[j][1] > y) && x < (S[j][0] - S[i][0]) * (y - S[i][1]) / (S[j][1] - S[i][1]) + S[i][0]) odd = !odd; return odd; };
        for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) if (!(x >= B[0] && x + 1 <= B[1] && y >= B[2] && y + 1 <= B[3]) && [[0.5, 0.5], [0.08, 0.08], [0.92, 0.08], [0.08, 0.92], [0.92, 0.92]].some(([a, b]) => inside(x + a, y + b) || (x + a > P[0] && x + a < P[1] && y + b > P[2] && y + b < P[3]))) land.add(x + 100 * y);
        w.at = (x, y) => (land.has(x + 100 * y) ? '.' : ' ');
        // Its edge: nobody goes on, whatever flies does (open). Where the planks lie it is cut.
        const edge = (a, b, h) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), T = h || a[0] < 33 || a[0] > 37 || a[1] < 27 ? 1.5 : 1, n = [(b[1] - a[1]) / l * T / 2, (a[0] - b[0]) / l * T / 2], p = [a[0] + n[0], a[1] + n[1]], q = [b[0] + n[0], b[1] + n[1]]; run(p, q, T, h || 9, h ? 'rock' : 'sea', h ? {} : { open: true }, 0.3); if (h) cast(p, q, T, h); };
        S.forEach(([x, y, h], i) => { const [X, Y] = S[(i + 1) % S.length]; if (x === X && x > 33 && x < 37) { const d = Math.sign(Y - y), p = d > 0 ? P[2] : P[3], q = d > 0 ? P[3] : P[2]; edge([x, y], [x, p], 0); edge([x, q], [x, Y], 0); } else edge([x, y], [X, Y], h); }); [P[2], P[3]].forEach((y, i) => at((P[0] + P[1]) / 2, y + (i ? 0.1 : -0.1), (P[1] - P[0]) / 2, 0.1, 9, 'sea', true, { open: true }));
        solid(...B, 9, 'sea', true, { open: true });

        // ── Houses, huts, walls ──
        Object.values(RI_HOUSES).forEach(({ at: [x0, x1, y0, y1], t, gaps }) => {
            const side = (s, a, b, f) => { let from = a; gaps.filter(g => g[0] === s).forEach(([, g0, g1, sill]) => { f(from, g0, 6); if (sill) f(g0, g1, sill); from = g1; }); f(from, b, 6); };
            side('s', x0, x1, (a, b, h) => solid(a, b, y0, y0 + t, h, 'stone')); side('n', x0, x1, (a, b, h) => solid(a, b, y1 - t, y1, h, 'stone')); side('w', y0 + t, y1 - t, (a, b, h) => solid(x0, x0 + t, a, b, h, 'stone')); side('e', y0 + t, y1 - t, (a, b, h) => solid(x1 - t, x1, a, b, h, 'stone'));
        });
        RI_HUTS.forEach(q => block(...q, 'wood')); RI_WALLS.forEach(([k, ...l]) => { for (let i = 1; i < l.length; i++) if (l[i - 1] && l[i]) { run(l[i - 1], l[i], ...RI_WALL[k], 'stone'); cast(l[i - 1], l[i], ...RI_WALL[k]); } });
        // Inside: the bar and two tables; the pews and the altar; a table and a bed; the bench.
        [[12.7, 13.25, 19, 22, 1.05], [8, 9, 19.6, 20.3, 0.78], [8.2, 9.1, 22.3, 23, 0.78], [25.9, 26.3, 27.6, 28.45, 0.85], [27.1, 27.5, 27.6, 28.45, 0.85], [25.9, 26.3, 24.95, 25.5, 0.85], [30, 30.55, 25.9, 27.5, 0.95], [43.4, 44.6, 23.6, 24.3, 0.78], [38.4, 39.2, 26.4, 27.3, 0.6], [23.2, 23.9, 6.6, 9.6, 0.95]].forEach(q => solid(...q, 'wood'));

        // ── What stands about ──
        RI_BOATS.forEach(([x, y, a, hx, hy, h]) => turned(x, y, a, hx * 0.9, hy * 0.92, h, 'wood')); RI_STACKS.forEach(q => block(...q, 'wood')); RI_GRAVES.forEach(([x, y]) => at(x, y, 0.3, 0.09, 0.85, 'stone')); RI_BOULDERS.forEach(([x, y, a, b, h]) => at(x, y, a * 0.86, b * 0.86, h, 'rock'));
        RI_RACKS.forEach(([a, b, c, d]) => run([a, b], [c, d], 0.3, 2.2, 'net', { open: true })); RI_POSTS.forEach(([x, y]) => at(x, y, 0.09, 0.09, 2.8, 'wood', true)); RI_LAMPS.forEach(([x, y, z]) => at(x, y, 0.08, 0.08, z, 'pole', true));
        // The fish tables, the crane, the ferry's deckhouse, the cross.
        solid(8.7, 13.7, 11.55, 12.45, 0.85, 'wood'); solid(16.1, 16.9, 10.8, 11.6, 2.3, 'metal'); solid(10.6, 13.4, 1, 1.9, 5, 'metal'); at(...RI_CROSS, 0.75, 0.75, 0.55, 'stone'); at(...RI_CROSS, 0.18, 0.18, 3, 'stone');
        // How high they look is asked of all these; cars and barrels are the kit's.
        const lie = w.casts.slice(); w.things = RI_CARS.map(([x, y, yaw, , , what], i) => ({ kind: 'car', i, x, y, yaw, what })).filter(t => t.what !== 'burnt').concat(RI_BOMBS.map(([x, y], i) => ({ kind: 'barrel', i: 20 + i, x, y, yaw: 0 })));
        // A car is a boot, a cabin, a bonnet.
        RI_CARS.forEach(([x, y, a], i) => [[-1.6, 0.68, 0.98, 0.9], [-0.15, 0.78, 1.4, 1.36], [1.55, 0.74, 0.92, 0.82]].forEach(([t, l, h, c]) => turned(x + Math.sin(a) * t, y + Math.cos(a) * t, a, 0.8, l, h, 'metal', c, i)));
        RI_BARRELS.forEach(([x, y]) => at(x, y, 0.27, 0.27, 0.9, 'barrel')); RI_BOMBS.forEach(([x, y], i) => at(x, y, 0.27, 0.27, 0.9, 'barrel', false, { thing: 20 + i }));
        w.top = riTop(w, lie); return w;
    }
    // How high things stand at a point, as they look: 99 a wall or a rock face, below 0 the sea. z: from how high up you ask; over a house that is its roof, under it the floor.
    function riTop(w, lie) {
        const low = rkTop(w, { cars: RI_CARS }), roofs = Object.values(RI_HOUSES);
        return (x, y, z = 0) => {
            if (w.at(Math.floor(x), Math.floor(y)) === ' ') return y > 31 && x > 6 && (x < 34 || x > 38) ? 99 : -0.6; if (z > 2.6) for (const { at: [x0, x1, y0, y1], h, ridge } of roofs) if (x > x0 && x < x1 && y > y0 && y < y1) return h + 0.8 * (ridge === 'x' ? Math.min(y - y0, y1 - y) : Math.min(x - x0, x1 - x));
            let h = low(x, y); for (const [cx, cy, a, hx, hy, k] of lie) { const dx = x - cx, dy = y - cy; if (dx * dx + dy * dy > hx * hx + hy * hy) continue; const c = Math.cos(a), s = Math.sin(a); if (Math.abs(dx * c - dy * s) < hx && Math.abs(dx * s + dy * c) < hy) h = Math.max(h, k > 4 ? 99 : k); } return h;
        };
    }
    RK_PLACES.isle = { name: 'The Island', world: riWorld };

    // ── What stands there ─────────────────────────────────────────────
