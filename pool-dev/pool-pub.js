    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — THE PUB (3D, GPU only)
    // ═══════════════════════════════════════════════════════════════════
    // The room round the table, made once as it opens: a frame then costs a texture look-up a pixel and one small mesh.
    //   pglPub      paints four walls and the floor: what is there, the light on it (multiplied on), then what glows
    //   pglProps    what stands in the room, its light worked out once per corner: the next table, seats, lamps
    // Table units: z 0 is the bed, -300 the floor; a wall's x runs left to right as seen from the table.
    const PGL_NEXT = [60, 1010];                                                              // the next table's middle
    const PGL_SEATS = [[-1120, -790, 1], [1130, -770, 1], [-1130, 780, 0], [1120, 790, 0]];    // x, y, high (or low) table; a lamp over each,
    const pglLampZ = high => 118 + 57 * high;                                                 // its lowest point

    // Yields each wall in turn (the stage, the bar, the head wall, the windows), then the floor; returns the bulbs:
    // [x, y, z, radius, colour]. A wall is drawn life-size, then hung at PGL_ART of that, so what is on it fits the views.
    const PGL_ART = 0.72;
    function* pglPub(mk) {
        const rnd = ppRandom(11), bulbs = [], HUE = ['#C24A33', '#D99A34', '#35919A', '#8A63BD'];
        const { open, shut, after, box, disc, ring, shape, words, spot, light, glow, shine, neon, planks } = pglBrush(mk, rnd);
        let c, l, wall;
        // A wall of boards, darker below the rail, in the room's own light.
        const hang = (i, ink, low) => {
            const L = (i % 2 ? 3000 : 2700) / PGL_ART;
            wall = i; [c, l] = open(1024, 512, 1024 / L, -512 / 1100, 0, 512 * 8 / 11);
            const g = l.createLinearGradient(0, 800, 0, -300); [[0, '#40363A'], [0.25, '#7C6C66'], [0.6, '#8E7B6F'], [1, '#6A5E59']].forEach(s => g.addColorStop(...s));
            l.fillStyle = g; l.fillRect(0, -300, L, 1100);
            planks(ink, 0, L, 60, 800, 52); planks(low, 0, L, -300, 52, 44); box('#5A3F2C', 0, 52, L, 18);
        };
        const bulb = (x, z, off, r, ink) => { const s = x * PGL_ART; bulbs.push([[1500 - off, 1350 - s], [1500 - s, off - 1350], [off - 1500, s - 1350], [s - 1500, 1350 - off]][wall].concat((z + 300) * PGL_ART - 300, r, ink)); };
        // Things on the walls.
        const frame = (x, z, w, h, sky, land) => {
            box('#33231A', x - 11, z - 11, w + 22, h + 22); box('#E2D8C2', x - 2, z - 2, w + 4, h + 4); box(sky, x + 8, z + 8, w - 16, h - 16); box(land, x + 8, z + 8, w - 16, h * 0.32);
            disc(pgRgb(sky, 1.5), x + w * 0.66, z + h * 0.62, w * 0.09);
        };
        const poster = (x, z, ink) => {
            box('#DCCDAA', x, z, 112, 158); box('#2E2623', x + 7, z + 68, 98, 82); disc('#B59A7C', x + 56, z + 120, 15, 19); disc('#8C745C', x + 56, z + 76, 32, 24);
            box('#DCCDAA', x + 7, z + 60, 98, 9); box(ink, x + 7, z + 40, 98, 19); [29, 19, 9].forEach(k => box('#93836A', x + 16, z + k, 80, 5));
        };
        const posters = (x0, z, n, hue) => { for (let i = 0; i < n; i++) poster(x0 + i * 126, z + i % 2 * 8, HUE[(i + hue) % 4]); };
        const sconce = (x, z, a) => {
            shape('#14100F', [[x, z + 90], [x + 5, z + 50], [x, z + 10]], 6); shape('#1D1614', [[x - 40, z - 2], [x - 17, z + 26], [x + 17, z + 26], [x + 40, z - 2]]);
            light('#FFD0A0', a, x, z - 180, 330, 400); glow('#FFD7A0', 0.8, x, z - 8, 60, 32); bulb(x, z - 8, 26, 8, '#FFDCA8');
        };
        // Someone from behind, or on stage against the light: shoulders at z; standing, or on a stool with their arms on the bar.
        const person = (x, z, s, shirt, hair, rim, stool) => {
            const g = c.createLinearGradient(-80, 0, 80, 0); [[0, 0.5], [0.4, 1], [0.7, 0.85], [1, 0.45]].forEach(([t, k]) => g.addColorStop(t, pgRgb(shirt, k)));
            c.save(); c.translate(x, z); c.scale(s, s); c.lineCap = 'round';
            if (stool) {
                shape('#1A1412', [[0, -230], [0, -495]], 12); shape('#2A2326', [[-56, -232], [-60, -190], [60, -190], [56, -232]]);
                [-1, 1].forEach(k => shape('#2A2326', [[k * 34, -215], [k * 62, -300, k * 30, -400]], 34)); box('#7A2E2A', -52, -246, 104, 18);
            } else [-1, 1].forEach(k => shape('#241F26', [[k * 24, -210], [k * 30, -545]], 44));
            [-1, 1].forEach(k => shape(pgRgb(shirt, 0.62), [[k * 68, -34], [k * 98, -100, k * 84, -128], [k * 62, -160, k * 40, stool ? -112 : -172]], 32));
            shape(g, [[-48, -232], [-52, -130], [-78, -40], [-78, -4, -30, 8], [30, 8], [78, -4, 78, -40], [52, -130], [48, -232]]);
            box('#8A5F45', -15, 0, 30, 32); disc('#8A5F45', 0, 60, 34, 30); disc(hair, 0, 68, 32, 41); c.restore();
            shine(() => { c.translate(x, z); c.scale(s, s); [[[24, 4], [76, -6, 78, -44], [66, -90]], [[4, 108], [36, 102, 31, 58]]].forEach(q => shape(pgRgba(rim, 0.45), q, 5)); });
        };
        // A screen showing pool, of course.
        const tv = (x, z, w, h) => {
            box('#0A0909', x - 9, z - 9, w + 18, h + 18); light('#9FD8C4', 0.55, x + w / 2, z, w * 1.2, h * 1.8); glow('#7FD9BC', 0.22, x + w / 2, z + h / 2, w, h * 1.2);
            after(() => {
                box('#1B2A33', x, z, w, h); shape('#35A886', [[x + w * 0.2, z + h * 0.8], [x + w * 0.8, z + h * 0.8], [x + w * 0.98, z + h * 0.2], [x + w * 0.02, z + h * 0.2]]); box('#F1EDE2', x, z, w, h * 0.13);
                ['#F6F2E6', '#F0B73A', '#3A6BD9', '#111111', '#E0483A', '#E07A2E'].forEach((k, i) => disc(k, x + w * [0.5, 0.52, 0.72, 0.6, 0.3, 0.44][i], z + h * [0.36, 0.6, 0.42, 0.68, 0.5, 0.66][i], w * 0.022));
            });
        };
        // Bulbs on a sagging wire; and round a doorway.
        const string = (x0, x1, z, sag, spans, off) => {
            for (let i = 0; i <= spans * 6; i++) {
                const f = i % 6 / 6, x = x0 + (x1 - x0) * i / spans / 6, y = z - sag * 4 * f * (1 - f);
                bulb(x, y, off, 5, i % 7 === 3 ? '#E4ECFF' : '#FFC27D'); if (i % 2) light('#FFBE80', 0.3, x, y - 50, 190, 210);
            }
        };
        const marquee = (x, w, top) => {
            const h = top + 300;
            for (let i = 0; i <= 50; i++) { const p = i / 50 * (2 * h + w); bulb(p < h ? x : p < h + w ? x + p - h : x + w, p < h ? p - 300 : p < h + w ? top : 2 * h + w - p - 300, 8, 4, '#FF9A3C'); }
            light('#FF9A50', 0.6, x + w / 2, top - 160, w * 1.5, 520);
        };

        // The stage; the lit sign, its backdrop, is the shader's (1475–2275, 33–483).
        hang(0, '#CDC4B4', '#35605E');
        box('#0D0A0D', 1090, -300, 1570, 860); planks('#B88E82', 1110, 2640, -190, 530, 38, true);
        for (let i = 0; i < 28; i++) box(pgRgb('#7E3A92', 0.5 + 0.75 * rnd()), (i < 14 ? 1110 : 2404) + i % 14 * 17, -190, 16, 720);
        planks('#4E3728', 1080, 2670, -300, -188, 70); planks('#5E4433', 1060, 2690, 524, 606, 41, true);
        light('#FF3A52', 0.8, 1390, 220, 520, 560); light('#FF4FB0', 0.85, 2380, 160, 480, 560); light('#8A4BFF', 0.9, 2600, 280, 380, 560); light('#34E0AE', 0.45, 1600, 420, 260, 380);
        [[1400, '#4FF0C0', 1620], [2330, '#FF6AC8', 2080], [1800, '#FFC46B', 1380]].forEach(([x, k, to]) => {
            shape('#0A0809', [[x - 28, 526], [x - 20, 484], [x + 20, 484], [x + 28, 526]]);
            const g = c.createLinearGradient(x, 494, to, -180); g.addColorStop(0, pgRgba(k, 0.42)); g.addColorStop(1, pgRgba(k, 0));
            shine(() => shape(g, [[x - 16, 492], [x + 16, 492], [to + 150, -180], [to - 150, -180]]));
        });
        person(1345, 200, 0.8, '#5A3A3E', '#1A1012', '#FF7A8E'); person(2370, 262, 0.84, '#5A3450', '#22131C', '#FF86D0'); person(2555, 246, 0.82, '#3A3560', '#15101E', '#B99BFF');
        box('#120E10', 2260, 66, 230, 20); [2300, 2450].forEach(x => shape('#120E10', [[x - 52, -190], [x + 52, 66]], 8)); [[1215, 110, 66], [1440, 60, 50]].forEach(([x, z, r]) => { box('#C99A4A', x - r, z, 2 * r, 7); shape('#1A1412', [[x, z], [x, -190]], 5); });
        disc('#1A1013', 1285, -88, 102); disc('#C7A24A', 1285, -88, 95); after(() => { disc('#FFB9E4', 1285, -88, 80); spot(c, '#FF5FB8', 0.7, 1285, -88, 240, 220); });
        [950, 2690].forEach(x => { box('#151215', x, 120, 122, 270); disc('#2E292C', x + 61, 196, 46); disc('#2E292C', x + 61, 318, 27); shape('#151215', [[x + 61, 120], [x + 61, -300]], 9); }); string(1040, 2710, 566, 34, 6, 60);
        sconce(470, 530, 0.95); posters(110, 112, 6, 0); frame(180, 318, 176, 128, '#8FB0AE', '#3E6A5A'); frame(420, 312, 116, 146, '#D9A15A', '#7A4A2E'); frame(610, 322, 170, 116, '#A8B4C0', '#4A5A6E');
        box('#1A1220', 2960, -300, 300, 760); marquee(2948, 324, 470); neon('#4F7BFF', 3110, 300, 180, (k, w) => words('OPEN', 3110, 300, "300 98px 'Bahnschrift'", k, w)); tv(3390, 300, 270, 154); posters(3400, 100, 2, 1);
        yield shut();

        // The bar: lit shelves either side of its name, the counter and its regulars.
        hang(1, '#8E7157', '#43301F');
        box('#271A12', 700, 110, 2767, 470); light('#FFD9A8', 0.8, 2083, 330, 560, 330);
        [740, 2527].forEach(x => {
            box('#D9AE74', x, 130, 900, 430); light('#FFD9A4', 0.95, x + 450, 350, 620, 330);
            [130, 272, 414].forEach(z => {
                box('#46301F', x, z - 10, 900, 14);
                for (let b = x + 14; b < x + 872; b += 21 + rnd() * 11) {
                    const k = ['#3E7A4C', '#94462A', '#CDAA60', '#E4DECF', '#4A6E9A', '#A04450', '#2A5434'][Math.floor(rnd() * 7)], h = 48 + rnd() * 30;
                    box(k, b, z + 4, 16, h); box(k, b + 5, z + h, 6, 26); box('rgba(255, 246, 224, 0.55)', b + 3, z + 12, 2.5, h - 18);
                }
            });
        });
        disc('#2E1C12', 2083, 344, 372, 112); disc('#6A452E', 2083, 344, 352, 95); words('THE BREAK ROOM', 2083, 340, "700 70px Georgia, serif", '#F6DDAA'); [1910, 1990, 2170, 2250].forEach(x => { shape('#B9A06A', [[x, 122], [x, 214]], 12); box('#2A1C14', x - 9, 204, 18, 44); });
        planks('#5E4433', 560, 3607, 566, 650, 42, true); string(580, 3587, 574, 30, 10, 80);
        box('#3E2A1D', 620, -300, 2927, 404); for (let x = 640; x < 3500; x += 205) { box('#6A4B35', x, -250, 178, 316); box('#7F5C42', x + 16, -230, 146, 276); box('#94704F', x + 16, 40, 146, 6); }
        box('#A9794F', 590, 104, 2987, 22); light('#FFCF98', 0.75, 2083, 70, 1900, 150); shape('#C9A860', [[620, -236], [3547, -236]], 10);
        [[930, 1, '#4C6B84'], [1190, 0.95, '#9A927E'], [1610, 1.02, '#8A4838'], [2540, 0.97, '#56704E'], [2790, 1, '#9A7A44'], [3260, 0.96, '#5C5278']].forEach(([x, s, k], i) => person(x, 212, s, k, ['#2A1A12', '#5E4430', '#1A1412'][i % 3], '#FFD6A0', true));
        [[1190, '#4FBF5E'], [1700, '#F0B84A'], [2466, '#5580E8'], [2977, '#E0584A']].forEach(([x, k]) => {
            shape('#1A1210', [[x, 566], [x, 530]], 5);
            after(() => { shape(k, [[x - 78, 468], [x - 30, 530], [x + 30, 530], [x + 78, 468]]); spot(c, k, 0.4, x, 490, 180, 130); spot(c, '#FFE9C4', 0.9, x, 466, 72, 24); });
        });
        tv(170, 270, 300, 170); tv(3697, 270, 300, 170);
        yield shut();

        // The head wall, the sign again: the cue rack, frames and posters, a fan, darts, a jukebox.
        hang(2, '#CDC4B4', '#35605E');
        [350, 860, 2560, 3110].forEach((x, i) => sconce(x, 560, i % 2 ? 0.8 : 0.95)); string(80, 3670, 640, 40, 9, 70);
        planks('#5A4030', 220, 480, 112, 520, 40); for (let i = 0; i < 8; i++) { box('#E3CBA0', 243 + i * 28, 128, 8, 372); box('#2A2220', 241 + i * 28, 122, 12, 150); } [124, 484].forEach(z => box('#7A5840', 210, z, 280, 22));
        frame(580, 330, 190, 140, '#8FB0AE', '#3E6A5A'); frame(820, 326, 128, 160, '#D9A15A', '#7A4A2E'); posters(560, 112, 4, 1);
        const on = (x, z, r, a) => [x + r * Math.cos(a), z + r * Math.sin(a)];
        [118, 90, 62, 34].forEach(r => ring('#221C1A', 7, 1230, 350, r)); for (let i = 0; i < 16; i++) shape('#221C1A', [[1230, 350], on(1230, 350, 118, i * Math.PI / 8)], 4);
        disc('#14100F', 1230, 350, 26); box('#33261E', 2446, 210, 246, 276); disc('#17120F', 2569, 348, 114);
        for (let i = 0; i < 20; i++) shape(i % 2 ? '#E8D9B4' : '#1C1715', [[2569, 348], on(2569, 348, 90, i * Math.PI / 10), on(2569, 348, 90, i * Math.PI / 10 + 0.32)]);
        ring('#B5302A', 8, 2569, 348, 85); ring('#2E7A4A', 8, 2569, 348, 52); disc('#B5302A', 2569, 348, 9);
        frame(2780, 210, 216, 270, '#C9A878', '#5E4632'); posters(3060, 270, 3, 0);
        shape('#5E3428', [[3390, -300], [3390, 60], [3390, 238, 3540, 244], [3690, 238, 3690, 60], [3690, -300]]); box('#2E1C18', 3440, -250, 200, 170);
        after(() => {
            [['#FFB547', 0], ['#FF4F9A', 22]].forEach(([k, d]) => shape(k, [[3406 + d, -290], [3406 + d, 60], [3408 + d, 224 - d, 3540, 228 - d], [3672 - d, 224 - d, 3674 - d, 60], [3674 - d, -290]], 11));
            shape('#F2C98C', [[3458, -50], [3458, 60], [3462, 166, 3540, 170], [3618, 166, 3622, 60], [3622, -50]]); [126, 96, 66, 36].forEach(z => box('#A8483A', 3486, z, 108, 11));
            box('#4A2A20', 3458, 4, 164, 14); spot(c, '#FF8AB0', 0.4, 3540, 20, 380, 420);
        });
        yield shut();

        // The windows: dusk and palms outside, a long bench under them.
        hang(3, '#B4B8AC', '#35605E');
        [[440, 820], [2900, 860]].forEach(([x, w]) => {
            box('#241A16', x - 26, 96, w + 52, 470); light('#9A62F0', 0.55, x + w / 2, 280, w, 540);
            after(() => {
                const g = c.createLinearGradient(0, 540, 0, 120); [[0, '#231A62'], [0.45, '#6A35AE'], [0.8, '#D9558F'], [1, '#F08A6A']].forEach(s => g.addColorStop(...s));
                c.fillStyle = g; c.fillRect(x, 120, w, 422); box('#1C1030', x, 120, w, 34);
                // Palms: a trunk, and fronds drawn twice, the second a thick dashed stroke whose dashes are the leaves.
                [[0.14, 320], [0.42, 420], [0.66, 300], [0.88, 372]].forEach(([t, z]) => {
                    const p = x + w * t; shape('#150B26', [[p - 16, 120], [p + 12, 200, p, z]], 10);
                    for (let k = 0; k < 9; k++) {
                        const r = 78 + 26 * (k * 7 % 4) / 3, u = r * Math.cos(k * 0.52 - 0.5), v = r * Math.sin(k * 0.52 - 0.5), q = [[p, z], [p + 0.62 * u, z + 0.62 * v + 26, p + u, z + v - 24]];
                        shape('#150B26', q, 5); c.setLineDash([4, 4]); shape('#150B26', q, 22); c.setLineDash([]);
                    }
                });
                for (let i = 1; i < 4; i++) box('#241A16', x + w * i / 4 - 7, 120, 14, 422); box('#241A16', x, 330, w, 13); spot(c, '#8A4BE0', 0.25, x + w / 2, 320, w * 0.85, 410);
            });
        });
        sconce(1500, 560, 0.9); sconce(2680, 560, 0.85); posters(1360, 112, 3, 2); frame(1370, 326, 190, 132, '#8FB0AE', '#3E6A5A'); frame(1610, 320, 118, 148, '#D9A15A', '#7A4A2E'); frame(2560, 210, 210, 250, '#C9A878', '#5E4632');
        string(80, 4087, 640, 38, 10, 70);
        neon('#FF4F9A', 2140, 280, 270, (k, w) => words('Pool', 2140, 286, "400 190px 'Segoe Script', 'Brush Script MT', cursive", k, w)); neon('#3AD8FF', 2140, 164, 190, (k, w) => shape(k, [[1960, 158], [2140, 184, 2320, 168]], w || 4));
        for (let x = 380; x < 3800; x += 146) { box('#6E2A2C', x, -150, 140, 206); box('#964040', x + 9, 18, 122, 28); } box('#4A1E20', 366, -300, 3440, 160);
        yield shut();

        // The floor, from above: old painted boards worn back to the wood, in the lamps' pools; the tables' shade on it.
        [c, l] = open(1024, 1024, 1024 / 3000, 1024 / 2700, 512, 512); l.fillStyle = '#827570'; l.fillRect(-1500, -1350, 3000, 2700); planks('#6A7C76', -1500, 1500, -1350, 1350, 62, true);
        for (let i = 0; i < 1500; i++) {
            const y = Math.floor(rnd() * 44) * 62 - 1350, x = rnd() * 3000 - 1500, w = 60 + rnd() * 240, h = 6 + rnd() * 26;
            disc(pgRgba(['#A0805E', '#86684A', '#4E6A66'][i % 3], 0.14 + 0.2 * rnd()), x, y + 4 + h / 2 + rnd() * (50 - h), w, h / 2);
        }
        light('#FFE0B8', 1, 0, 0, 1350, 1050); light('#FF5F94', 0.5, 1500, 0, 480, 800); light('#FFC98A', 0.55, 0, -1350, 1500, 360); light('#FF7AA8', 0.5, -1500, 1200, 330);
        [-890, 860].forEach(x => light('#8A55E8', 0.55, x, 1350, 480, 420)); light('#D8FFE0', 0.5, PGL_NEXT[0], PGL_NEXT[1], 620, 420);
        PGL_SEATS.forEach(([x, y]) => light('#FFD6A4', 0.75, x, y, 430));
        [[0, 0, 470, 250], [PGL_NEXT[0], PGL_NEXT[1], 330, 160]].concat(PGL_SEATS.map(([x, y]) => [x, y, 60, 60])).forEach(([x, y, a, b]) => {
            for (let e = -30; e < 60; e += 12) { c.fillStyle = 'rgba(8, 6, 8, 0.18)'; c.beginPath(); c.roundRect(x - a - e, y - b - e, 2 * (a + e), 2 * (b + e), 40 + e); c.fill(); }
        });
        yield shut();
        return bulbs.concat(PGL_SEATS.map(([x, y, high]) => [x, y, pglLampZ(high) + 18, 30, '#FFC27A']));
    }

    // Vertices for pglMesh, their colour (24 bits, sRGB) in place of the material: albedo times the lamps' light, or a glow.
    function pglProps() {
        // [x, y, z, colour, strength, reach]: over the table, over the next one and each seat, then the bar, the stage, the windows.
        const { out, pack, hot, lit, grid, face, box, turned, disc, turn } = pglBuild([[0, 0, 300, '#FFE2BC', 1.3, 520], [PGL_NEXT[0], PGL_NEXT[1], 170, '#FFF4DC', 1.9, 190]].concat(PGL_SEATS.map(([x, y, high]) => [x, y, pglLampZ(high) + 42, '#FFCF96', 1.5, 220]),
            [[0, -1230, 330, '#FFB266', 0.9, 420], [1330, 0, 250, '#FF5A9A', 0.8, 400], [-890, 1230, 260, '#9A62F0', 0.6, 400], [860, 1230, 260, '#9A62F0', 0.6, 400]]), [0.085, 0.07, 0.062]), ring = 2 * Math.PI;

        // The next table, its lamp of green glass over it.
        const [nx, ny] = PGL_NEXT;
        face([nx - 300, ny - 135, 0], [600, 0, 0], [0, 270, 0], [0, 0, 1], lit('#45C49B'), 14, 7);
        [-1, 1].forEach(s => { box(nx, ny + s * 151, -2, 664, 32, 16, '#B98A5C', 12); box(nx + s * 316, ny, -2, 32, 270, 16, '#B98A5C', 1, 6); [-1, 1].forEach(q => box(nx + s * 262, ny + q * 104, -300, 44, 44, 242, '#4A2F20')); });
        box(nx, ny, -58, 640, 306, 56, '#5E3B27', 10); box(nx, ny, -110, 540, 220, 52, '#3A2418', 6);
        [-1, 0, 1].forEach(i => [-1, 1].forEach(j => disc(nx + i * 300, ny + j * 135, 14, 14.5, i ? 17 : 14, hot('#0B0807'), 10)));
        [['#F2EDDF', -170, 20], ['#D9A02E', 60, -40], ['#B5302A', 110, 30], ['#2A4FA8', 170, -10], ['#101010', 128, -8], ['#6A3F9E', 30, 70], ['#D9682A', -60, -76]]
            .forEach(([k, x, y]) => turned(nx + x, ny + y, Array.from({ length: 7 }, (_, i) => [11 * Math.sin(i * Math.PI / 6), 11 - 11 * Math.cos(i * Math.PI / 6)]), k, 10));
        const glass = p => pack(pcLerp3(pglRgb('#1F8F42'), pglRgb('#8CF59A'), Math.pow(Math.max(0, 1 - (p[2] - 150) / 62), 1.4) * (1 - 0.45 * Math.pow(Math.abs(p[0] - nx) / 200, 2))));
        // A point on the shade: u across a side (-1–1), t up it (0–1), i j which side it is, e out from the glass.
        const side = (u, t, i, j, e) => { const a = 196 - 52 * t, b = 62 - 44 * t + e; return [[nx + (i ? i * a : u * a), ny + (j ? j * b : u * b), 150 + 62 * t], [i, j, 0]]; };
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([i, j]) => grid([0, 0.5, 1].map(t => Array.from({ length: 9 }, (_, k) => side(k / 4 - 1, t, i, j, 0))), glass));
        face([nx - 190, ny - 56, 151], [380, 0, 0], [0, 112, 0], [0, 0, -1], hot('#FFF6D8'), 1, 1);
        [-1, 1].forEach(s => {
            box(nx, ny + s * 62, 146, 396, 4, 6, hot('#E0BC66')); box(nx + s * 196, ny, 146, 4, 124, 6, hot('#E0BC66')); box(nx + s * 120, ny, 212, 3, 3, 588, '#2A2220');
            grid([0.25, 0.75].map(t => [-0.4, 0.4].map(u => side(u, t, 0, s, 1.5))), hot('#FFF1C4'));
        });

        // Seats: a tall table and stools, or a low one and odd painted chairs; a caged lamp over each.
        PGL_SEATS.forEach(([x, y, high], q) => {
            const lz = pglLampZ(high), top = high ? 40 : -12, bowl = [[0, lz], [28, lz + 3], [54, lz + 15], [72, lz + 38]];
            turned(x, y, bowl, p => pack(pcLerp3(pglRgb('#FFFCEE'), pglRgb('#FFBE6B'), Math.pow(Math.hypot(p[0] - x, p[1] - y) / 72, 2.5))), 20);
            turned(x, y, [[76, 36], [74, 46], [46, 66], [14, 76], [10, 94]].map(([r, z]) => [r, lz + z]), '#5A4A3E', 20); box(x, y, lz + 94, 3, 3, 706 - lz, '#2A2220');
            for (let k = 0; k < 12; k++) { const c = Math.cos(k * ring / 12), s = Math.sin(k * ring / 12); grid(bowl.map(([r, z]) => [-1.2, 1.2].map(w => [[x + c * (r + 2) - s * w, y + s * (r + 2) + c * w, z - 2], [c, s, 0]])), hot('#4A3018')); }
            if (high) {
                disc(x, y, top - 9, top, 92, '#A5683C', 22); disc(x, y, -290, top - 9, 7, '#2A2422', 8); disc(x, y, -300, -290, 54, '#2A2422');
                [0.4, 2.5, 4.6].forEach(a => { const u = x + 168 * Math.cos(a + q), v = y + 168 * Math.sin(a + q); disc(u, v, -78, -62, 37, '#B5473F'); disc(u, v, -292, -78, 5, '#6A6058', 8); disc(u, v, -300, -292, 34, '#3A3230'); });
            } else {
                box(x, y, -24, 160, 160, 12, '#8A5836', 2, 2); [-1, 1].forEach(i => [-1, 1].forEach(j => box(x + i * 66, y + j * 66, -300, 12, 12, 276, '#5A3823')));
                [['#A8D2B4', 0.3], ['#C2503F', 1.9], ['#E0B84E', 3.6]].forEach(([k, a0]) => {
                    const a = a0 + q, c = Math.cos(a), s = Math.sin(a);
                    turn(p => [x + c * (p[0] + 118) - s * p[1], y + s * (p[0] + 118) + c * p[1], p[2]]);
                    box(0, 0, -134, 84, 84, 9, k); [-1, 1].forEach(i => { box(-36, i * 36, -300, 8, 8, 166, k); box(38, i * 36, -300, 8, 8, 350, k); });
                    [-84, -36, 14].forEach(z => box(38, 0, z, 6, 66, 24, k));
                    turn();
                });
            }
            // Two bottles and a glass.
            [[-30, 22, '#3E8A4C'], [34, -20, '#8A4A22'], [8, 44, '#D9A24A']].forEach(([i, j, k], n) => turned(x + i, y + j, (n < 2 ? [[9, 0], [9, 34], [3.5, 46], [3.5, 66], [0, 66]] : [[10, 0], [13, 34], [0, 34]]).map(([r, z]) => [r, z + top]), k, 9));
        });
        return out;
    }
