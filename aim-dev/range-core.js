    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE RULES (no DOM, no drawing)
    // ═══════════════════════════════════════════════════════════════════
    // Ways to shoot, after GTA VI's ranges: a course run against the clock, a firing line and a long range for points, a quick draw.
    // Metres and seconds; x right, y forward, z up. rgNew starts a run, rgStep moves it on, rgFire shoots; what happens is
    // told in run.ev, for the picture, the sound and the HUD.
    const RG_EYE = 1.62, RG_BODY = 0.3, RG_WALL = 2.8, RG_LOW = 1.05, RG_CLIMB = 1.5, RG_ROOF = 6;
    // A jump's first speed, and the pull down; a roll: how long, its first speed; a slash of the knife: how long till the gun is back in
    // both hands, when it lands, its reach, the rest before the next.
    const RG_LEAP = 3.5, RG_FALL = 11, RG_ROLL = [0.72, 5.2], RG_BLOW = [0.8, 0.17, 1.55, 0.25], RG_DUCK = 0.62;    // how far a crouch takes your eyes down
    // gap: s between shots; kick: how hard it kicks, lean: which way that wanders in a long burst, [how much, shots there and back], back: how fast the aim comes down again (7): rgRecoil; spread, bloom: degrees of scatter, at rest and added by a shot.
    // tight: what the sights leave of the scatter (0.2); sight: how fast they come up (14).
    // pellets: how many a shot throws, each with its own scatter. pump: worked by hand after a shot, the sights stay up.
    // A scoped rifle: sway: the degrees its scope wanders as you breathe; bolt: worked by hand after a shot, the eye off the scope.
    // Against the living: hurt: health a bullet, or each pellet, takes close by; range: [m to which it keeps that, m from which only a share is left, that share]; through: what is left of it
    // behind a body; pierce: what a vest lets through (0.3); draw: s until it is up; pace: how fast you are with it.
    // In a match the rounds come out of a bag (r.bag): keep: the most it holds for this gun, gets: how many you begin with. In the halls there is always more.
    const RG_GUNS = {
        pistol: { name: 'Pistol', mag: 15, gap: 0.13, reload: 1.25, auto: false, kick: 1.15, spread: 0.22, bloom: 0.55, hurt: 34, range: [14, 34, 0.55], draw: 0.28, pace: 1, keep: 150, gets: 45 },
        // The other sidearm: seven of .50. One to the head, two in the body, and it rears up with each.
        eagle:  { name: 'Desert Eagle', mag: 7, gap: 0.26, reload: 1.75, auto: false, kick: 4, back: 6.5, spread: 0.26, bloom: 1.2, tight: 0.12, sight: 12, hurt: 130, range: [18, 42, 0.6], through: 0.6, pierce: 0.5, draw: 0.42, pace: 0.97, keep: 70, gets: 28 },
        smg:    { name: 'SMG', mag: 30, gap: 0.08, reload: 1.7, auto: true, kick: 0.5, lean: [-0.75, 16], spread: 0.4, bloom: 0.3, hurt: 22, range: [16, 36, 0.5], draw: 0.4, pace: 0.98, keep: 400, gets: 150 },
        shotgun: { name: 'Shotgun', mag: 6, gap: 0.75, reload: 2.6, auto: false, kick: 4.4, spread: 2.6, bloom: 0, tight: 0.55, sight: 12, back: 6, pellets: 44, pump: true, shell: 0.46, hurt: 28, range: [5, 13, 0.15], through: 0.75, draw: 0.5, pace: 0.95, keep: 100, gets: 18 },
        rifle:  { name: 'Rifle', mag: 30, gap: 0.1, reload: 2.1, auto: true, kick: 0.82, lean: [0.85, 22], spread: 0.28, bloom: 0.2, tight: 0.1, sight: 11, hurt: 45, range: [34, 60, 0.75], through: 0.6, pierce: 0.5, draw: 0.5, pace: 0.94, keep: 350, gets: 90 },
        nade:   { name: 'Grenade', nade: true, mag: 1, gap: 0.3, reload: 0, auto: false, kick: 0, spread: 1.2, bloom: 0 },
        bolt:   { name: 'Bolt-action', mag: 5, gap: 1.2, reload: 2.3, auto: false, kick: 2.6, spread: 3.2, bloom: 0, tight: 0.002, sight: 10, sway: 0.075, bolt: true, hurt: 170, range: [90, 140, 0.8], through: 0.8, pierce: 0.8, draw: 0.6, pace: 0.9, keep: 50, gets: 15 },
        // Made to stop engines: one is enough for anybody, wherever it hits, helmet and vest or not; a brute takes one to the head or two.
        lynx:   { name: 'Anti-materiel .50', mag: 5, gap: 0.36, reload: 3.4, auto: false, kick: 5.4, spread: 4, bloom: 1.5, tight: 0.005, sight: 8, back: 5, sway: 0.105, hurt: 1200, range: [110, 160, 0.85], through: 0.9, pierce: 1, draw: 0.8, pace: 0.86, keep: 50, gets: 10 },
        // Out of an air drop only (special, as the two rifles above are in a match). belt: fed from a box of 100, its lid opened to load.
        saw:    { name: 'M249', mag: 100, gap: 0.072, reload: 5.2, auto: true, belt: true, kick: 0.6, lean: [0.65, 30], spread: 0.6, bloom: 0.13, tight: 0.16, sight: 8, hurt: 38, range: [32, 64, 0.7], through: 0.6, pierce: 0.45, draw: 0.85, pace: 0.82, keep: 500, gets: 200 }
    }, RG_SPECIAL = ['saw', 'bolt', 'lynx'], RG_HIPS = ['pistol', 'eagle'];    // RG_HIPS: what goes into a holster, one of them
    // A healing pack: how many you can carry, s to put one on (slowly on foot, no shooting), what it gives back.
    const RG_KIT = { most: 3, T: 2.6, gives: 65 };
    // What is left of a bullet's force after d metres.
    const rgForce = (G, d) => { const [a, b, k] = G.range || [998, 999, 1]; return 1 - (1 - k) * Math.max(0, Math.min(1, (d - a) / (b - a))); };
    // A gun's card: four bars of ten, worked out from the numbers above, so whatever changes those moves them. One pull of the trigger; how true it shoots; how quick it is to use; how far it carries.
    const RG_STATS = ['Damage', 'Accuracy', 'Handling', 'Range'];
    function rgStats(G) {
        const cut = v => Math.max(0.3, Math.min(10, v)), t = G.tight === undefined ? 0.2 : G.tight, [a, b] = G.range, load = G.shell ? 0.55 * G.shell * G.mag + 0.3 : G.reload;
        return [10 * (1 - Math.exp(-Math.sqrt(G.hurt * (G.pellets || 1)) / 8)), 8.6 * Math.exp(-(G.spread * (G.sway ? t : 0.5 + 0.5 * t) + 1.1 * G.bloom + 0.12 * G.kick) / 2.6), 10 - 1.6 * (load - 1) - 4 * (G.draw - 0.3) - 0.18 * (16 - (G.sight || 14)) - 20 * (1 - G.pace) - 0.35 * G.kick, 10 * (1 - Math.exp(-(0.7 * a + 0.3 * b) / 38))].map(cut);
    }
    const rgStyle = G => (G.auto ? 'Full auto' : G.bolt ? 'Bolt action' : G.pump ? 'Pump action' : 'Semi-auto') + ' · ' + Math.round(60 / G.gap) + ' a minute · ' + G.mag + (G.pump ? ' shells' : ' rounds');
    // Course maps, a metre a letter, the far end first:
    //   # wall  - low wall  o barrel  x crate  X two crates  S start  F finish
    //   a–i a target of zone 1–9, A–I one that slides, 1–9 a no-shoot of that zone; ! @ $ % ^ & * + = the floor that calls zone 1–9 up
    const RG_CALL = '!@$%^&*+=';
    // Room to move: no board comes up nearer than RG_ROOM metres to the floor that calls it; range-verify.js holds that.
    const RG_ROOM = 7;
    const RG_COURSES = {
        alley: { name: 'The Alley', gun: 'pistol', tag: 'Short', par: RG_PAR.alley, map: [
            '#################', '#FFFFFFFFFFFFFFF#', '#...............#', '#..e.........e..#', '#.........5.....#', '#.....x.........#', '#.......e.......#', '#...............#',
            '#..---.......o..#', '#...............#', '#...............#', '#...............#', '#...............#', '#^^^^^^^^^^^^^^^#', '##########....###', '#...............#',
            '#.d.........D...#', '#...............#', '#.......o.......#', '#....d..........#', '#...............#', '#........---....#', '#...............#', '#..x............#',
            '#...............#', '#...............#', '#%%%%%%%%%%%%%%%#', '###....##########', '#...............#', '#...c.........c.#', '#......3........#', '#...............#',
            '#..o.......c....#', '#...............#', '#...............#', '#....---.....x..#', '#...............#', '#...............#', '#...............#', '#$$$$$$$$$$$$$$$#',
            '##########....###', '#...............#', '#.b.............#', '#............b..#', '#...............#', '#.......b.......#', '#...............#', '#.........---...#',
            '#..---..........#', '#...............#', '#...............#', '#...............#', '#@@@@@@@@@@@@@@@#', '###....##########', '#...............#', '#............a..#',
            '#..a............#', '#...............#', '#.......a.......#', '#...............#', '#...............#', '#...........o...#', '#...o...........#', '#...............#',
            '#...............#', '#...............#', '#...............#', '#.......S.......#', '#################'] },
        loop: { name: 'The Loop', gun: 'pistol', tag: 'Medium', par: RG_PAR.loop, map: [
            '##########################################', '#...................%....................#', '#......3..........c.%...............d....#', '#.........C.........%.......d.x..........#',
            '#...c........o......%....o...............#', '#...................%...........D........#', '#...................%..............x.....#', '#...............c...%......-.............#',
            '#..o...---..........%......-..........d..#', '#...................%...o..-.............#', '#...................%....................#', '#...................%....................#',
            '#...................%....................#', '#$$$$$$$$$$$###############^^^^^^^^^^^^^##', '#...........#            #...............#', '#...........#            #...............#',
            '#.b.........#            #...............#', '#.....B.....#            #...............#', '#...........#            #..........---..#', '#...........#            #..--.o.........#',
            '#....x....b.#            #...............#', '#...........#            #............e..#', '#..b........#            #...e...........#', '#...........#            #...............#',
            '#........o..#            #.......5.......#', '#...........#            #...............#', '#.---.......#            #.........o.....#', '#......--...#            #.e.............#',
            '#...........#            #...........e...#', '#...........#            #...............#', '#@@@@@@@@@@@#            #...............#', '#...........##############&&&&&&&&&&&&&&&#',
            '#.........a.#FFF.........................#', '#.a.........#FFF.........................#', '#...........#FFF...f.....................#', '#.....a.....#FFF.....-........o..........#',
            '#...........#FFF.....-...x...............#', '#...........#FFF.....-...................#', '#...--...x..#FFF.......6.................#', '#.o.........#FFF.................x.......#',
            '#...........#FFF...f.....................#', '#...........#FFF.....................f...#', '#...........#FFF.....o......f............#', '#...........#FFF.........................#',
            '#.....S.....#FFF.........................#', '##########################################'] },
        depot: { name: 'The Depot', gun: 'smg', tag: 'Long', par: RG_PAR.depot, map: [
            '##############################################', '#.............#...............#..............#', '#.....f..o....#.......e.......#....d.........#', '#.............&...............#.x.....D......#',
            '#.............&.....5.........#..............#', '#.f...........&.........x.....#...........d..#', '#.............&...E...........#..d...........#', '#.......X.....#...............^......X.......#',
            '#..6..........#..........-....^..............#', '#.............#....x.....-....^............o.#', '#....f.....o..#..e............^.......---....#', '#.............#.......e...o...#..............#',
            '#.............#...............#..............#', '##****##################################%%%%##', '#.............#...............#..............#', '#.............#.......h.......#.....c...3....#',
            '#...........x.#.........X...h.#..............#', '#.............#...............#...........c..#', '#.o.---.......#.....X.........#.......C......#', '#.............#..........H....#..c...........#',
            '#.......X.....#.............o.#.........X....#', '#..g.......g..+...-...........#..............#', '#.............+...-....8......#.o............#', '#....G........+............h..#....--......o.#',
            '#......g......+...............#..............#', '#........7....#....o..........#..............#', '#.............#...............#..............#', '########################====####$$$$##########',
            '              #...............#..............#', '              #...............#.....b........#', '              #...............#.o.......B....#', '              #.......---.....#..............#',
            '              #.............o.#..............#', '              #.....X.........#..b........b..#', '              #..i............#......X.......#', '              #..........i....#..............#',
            '              #...............#..............#', '              #.............9.#.......---....#', '              #..o.....I......#..............#', '              #.....i.........#..............#',
            '              #...............#..............#', '              #FFFFFFFFFFFFFFF##########@@@@##', '              #FFFFFFFFFFFFFFF#..............#', '              #################.......A......#',
            '                              #..............#', '                              #...........a..#', '                              #...a..........#', '                              #.......X......#',
            '                              #..............#', '                              #............o.#', '                              #.o..---.......#', '                              #..............#',
            '                              #..............#', '                              #..............#', '                              #..............#', '                              #......S.......#',
            '                              ################'] }
    };
    // The firing line and the quick draw share a hall: booths, then lanes running out to the backstop.
    // far: how many metres out the boards stand; life: s each stays up, less that much by the end; up: how many at once, and more by the
    // end; next: s to the following one, and as much again by chance; slide: from when, how often; glide: m to a side, how fast; step: hits to the next multiplier.
    const RG_LINE = { name: 'Firing Line', gun: 'pistol', secs: 60, par: RG_PAR.line, far: [7, 9, 12, 16, 21], life: [2.7, 1.1], up: [2, 2.99], next: [0.28, 0.3], slide: [0.35, 0.35], step: 5 }, RG_DRAW = { name: 'Quick Draw', gun: 'pistol', rounds: 5, par: RG_PAR.draw };
    const RG_HALL = ['###############'].concat(Array(27).fill('#.............#'), ['#------.------#', '#.............#', '#......S......#', '#.............#', '###############']);
    // The long range: a tunnel, two rifles on the bench. A lamp (l) stands two metres before each row of boards, and cover a metre before.
    const RG_LONG = { name: 'Long Range', gun: 'bolt', arms: ['bolt', 'lynx'], secs: 75, par: RG_PAR.long, far: [30, 50, 70, 90, 110], life: [8, 2.5], up: [2, 1.99], next: [0.5, 0.7], slide: [0.3, 0.35], glide: [2, 0.6], step: 3, room: 'tunnel',
        map: Array.from({ length: 119 }, (_, i) => { const y = 118 - i; return { 0: '###############', 118: '###############', 3: '#...l..S..l...#', 4: '#-------------#', 32: '#.---......o..#', 52: '#....x.....x..#', 72: '#..o....---...#', 92: '#.X....x....X.#', 112: '#....--....o..#' }[y] || (y > 5 && y % 10 === 1 ? '#...l.....l...#' : y % 20 === 6 && y > 9 ? '##...........##' : '#.............#'); }) };
    // Events another file brings, a card each. Besides a course's name, gun, tag and par (points; its marks are in range-stay.js, for the widget's boards): world() its place; hall what the picture calls that; begin, step(r, dt),
    // shot(r, o, d, wall), blow(r), result(r): its rules; ready(G), draw(S, cam, puffs, dt), event(e, S), print(…): how it shows (range-ui.js, range-hud.js).
    const RG_MORE = {};
    const rgCard = id => RG_MORE[id] || (id === 'line' ? RG_LINE : id === 'long' ? RG_LONG : id === 'draw' ? RG_DRAW : RG_COURSES[id]);
    const RG_HEAD = 0.5, RG_MISS = 3, RG_NO = 5;                  // s off for a head; on for a target left up, for a no-shoot hit
    const RG_FALSE = 3, RG_WAIT = [1.6, 4.2], RG_BOUNCE = 0.08;   // quick draw: false starts that end it, the wait (s), a double click

    // ── The place ─────────────────────────────────────────────────────
    // What a map stands for: solids [{ x0, x1, y0, y1, h, kind }], the targets and their zones, the start and the finish.
    function rgWorld(map) {
        const H = map.length, W = Math.max(...map.map(r => r.length)), at = (x, y) => (map[H - 1 - y] || '')[x] || ' ', T = 0.08;
        const w = { W, H, solids: [], targets: [], call: {}, start: [W / 2, 2], finish: [], at };
        const run = (ch, h, kind) => {
            const done = {};
            // Letters in a line make one wall, through their middles; one alone is a post.
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y) === ch && at(x - 1, y) !== ch && at(x + 1, y) === ch) { let e = x; while (at(e + 1, y) === ch) done[(++e) + ',' + y] = 1; done[x + ',' + y] = 1; w.solids.push({ x0: x + 0.5 - T, x1: e + 0.5 + T, y0: y + 0.5 - T, y1: y + 0.5 + T, h, kind }); }
            for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (at(x, y) === ch && at(x, y - 1) !== ch && at(x, y + 1) === ch) { let e = y; while (at(x, e + 1) === ch) done[x + ',' + (++e)] = 1; done[x + ',' + y] = 1; w.solids.push({ x0: x + 0.5 - T, x1: x + 0.5 + T, y0: y + 0.5 - T, y1: e + 0.5 + T, h, kind }); }
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y) === ch && !done[x + ',' + y]) w.solids.push({ x0: x + 0.3, x1: x + 0.7, y0: y + 0.3, y1: y + 0.7, h, kind });
        };
        run('#', RG_WALL, 'wall'); run('-', RG_LOW, 'low');
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const ch = at(x, y), cx = x + 0.5, cy = y + 0.5, k = RG_CALL.indexOf(ch), z = 'abcdefghi'.indexOf(ch.toLowerCase());
            if (ch === 'o') w.solids.push({ x0: cx - 0.29, x1: cx + 0.29, y0: cy - 0.29, y1: cy + 0.29, h: 0.88, kind: 'barrel' });
            else if (ch === 'x' || ch === 'X') w.solids.push({ x0: cx - 0.45, x1: cx + 0.45, y0: cy - 0.45, y1: cy + 0.45, h: ch === 'x' ? 0.9 : 1.8, kind: 'crate' });
            else if (ch === 'S') w.start = [cx, cy];
            else if (ch === 'F') w.finish.push([x, y]);
            else if (ch === 'l') (w.lamps = w.lamps || []).push([cx, cy]);
            else if (k >= 0) (w.call[k] = w.call[k] || []).push([x, y]);
            else if (z >= 0) w.targets.push({ zone: z, x: cx, y: cy, slide: ch !== ch.toLowerCase() });
            else if (ch >= '1' && ch <= '9') w.targets.push({ zone: +ch - 1, x: cx, y: cy, no: true });
        }
        // Each faces the floor that calls it (the first zone: the start), so it is met head on.
        w.targets.forEach((t, i) => {
            const c = w.call[t.zone] ? w.call[t.zone].reduce((s, q) => [s[0] + q[0] + 0.5, s[1] + q[1] + 0.5], [0, 0]).map(v => v / w.call[t.zone].length) : w.start;
            Object.assign(t, { id: i, dir: Math.atan2(c[0] - t.x, c[1] - t.y), z: 0.55, up: 0, st: 'down', at: 0, x0: t.x, y0: t.y, ph: i * 1.7 });
        });
        return w;
    }
    // The dummies: life-size cut-outs on the floor, after the light-gun arcades. head: [u, v, r], body: round lengths [u, v, u, v, r, r], metres from a board's own zero (0.55 m up), u to the right as you see him. The picture (rgBoards) is painted on
    // these, so what you see is what you hit. look: whose clothes. The last one has his hands up: not him.
    const RG_POSE = {
        aim: { head: [0, 1.03, 0.115], body: [[0, 0.90, 0, 0.84, 0.06, 0.08], [-0.13, 0.76, 0.13, 0.76, 0.085, 0.085], [0, 0.72, 0, 0.36, 0.175, 0.13], [-0.07, 0.30, 0.07, 0.30, 0.10, 0.10], [-0.17, 0.77, -0.27, 0.58, 0.07, 0.058], [-0.27, 0.58, -0.05, 0.70, 0.056, 0.045], [0.17, 0.77, 0.27, 0.58, 0.07, 0.058], [0.27, 0.58, 0.05, 0.70, 0.056, 0.045],
            [-0.08, 0.28, -0.17, -0.10, 0.098, 0.07], [-0.17, -0.10, -0.24, -0.46, 0.068, 0.05], [-0.24, -0.50, -0.28, -0.51, 0.045, 0.045], [0.08, 0.28, 0.17, -0.10, 0.098, 0.07], [0.17, -0.10, 0.22, -0.46, 0.068, 0.05], [0.22, -0.50, 0.27, -0.51, 0.045, 0.045]] },
        high: { head: [-0.02, 1.03, 0.115], body: [[-0.02, 0.90, -0.01, 0.84, 0.06, 0.08], [-0.15, 0.76, 0.13, 0.77, 0.09, 0.09], [-0.01, 0.72, 0.01, 0.36, 0.185, 0.135], [-0.05, 0.30, 0.08, 0.30, 0.10, 0.10], [-0.19, 0.76, -0.25, 0.53, 0.075, 0.06], [-0.25, 0.53, 0.02, 0.56, 0.058, 0.046], [0.16, 0.77, 0.27, 0.57, 0.075, 0.06], [0.27, 0.57, 0.20, 0.76, 0.056, 0.046], [0.20, 0.78, 0.235, 1.02, 0.034, 0.022],
            [-0.06, 0.28, -0.12, -0.10, 0.10, 0.072], [-0.12, -0.10, -0.18, -0.46, 0.07, 0.052], [-0.18, -0.50, -0.24, -0.51, 0.045, 0.045], [0.09, 0.28, 0.17, -0.10, 0.10, 0.072], [0.17, -0.10, 0.19, -0.46, 0.07, 0.052], [0.19, -0.50, 0.24, -0.51, 0.045, 0.045]] },
        up: { head: [0, 0.86, 0.10], body: [[0, 0.75, 0, 0.70, 0.052, 0.07], [-0.12, 0.64, 0.12, 0.64, 0.085, 0.085], [0, 0.60, 0.01, 0.28, 0.17, 0.145], [-0.05, 0.20, 0.07, 0.20, 0.105, 0.105], [-0.17, 0.65, -0.28, 0.80, 0.066, 0.056], [-0.28, 0.80, -0.21, 1.00, 0.054, 0.042], [-0.21, 1.03, -0.20, 1.11, 0.04, 0.034], [0.17, 0.65, 0.29, 0.79, 0.066, 0.056], [0.29, 0.79, 0.24, 0.99, 0.054, 0.042], [0.24, 1.02, 0.24, 1.10, 0.04, 0.034],
            [-0.05, 0.20, -0.07, -0.14, 0.10, 0.075], [-0.07, -0.14, 0.01, -0.46, 0.072, 0.052], [0.01, -0.50, -0.06, -0.515, 0.042, 0.04], [0.08, 0.20, 0.15, -0.14, 0.10, 0.075], [0.15, -0.14, 0.14, -0.46, 0.072, 0.052], [0.14, -0.50, 0.21, -0.515, 0.042, 0.04]] }
    };
    const RG_DUMMY = [['aim', 'ninja'], ['high', 'mask'], ['aim', 'navy'], ['high', 'red'], ['up', 'suit']].map(([pose, look]) => Object.assign({ look }, RG_POSE[pose])), RG_BACK = 0.02;    // RG_BACK: how much wood is left round him
    const rgWho = t => (t.no ? RG_DUMMY.length - 1 : Math.floor(Math.abs(t.id) * 7) % (RG_DUMMY.length - 1));
    // Where a shot on his board went: 2 head, 1 the rest of him, 0 past him.
    function rgZone(u, v, who = 0) {
        const D = RG_DUMMY[who], [a, b, r] = D.head; if (Math.hypot(u - a, v - b) < r + RG_BACK) return 2;
        return D.body.some(([x, y, X, Y, p, q]) => { const dx = X - x, dy = Y - y, t = Math.max(0, Math.min(1, ((u - x) * dx + (v - y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(u - x - dx * t, v - y - dy * t) < p + (q - p) * t + RG_BACK; }) ? 1 : 0;
    }
    // Along a ray: the first solid, floor or roof. { d, n, kind }
    // all: what stands open, water and nets, stops it too.
    function rgCast(w, o, d, all) {
        let best = { d: 200, n: [0, 0, 1], kind: 'none' };
        if (d[2] < 0) best = { d: -o[2] / d[2], n: [0, 0, 1], kind: 'floor' }; else if (d[2] > 0 && !w.soft) best = { d: (RG_ROOF - o[2]) / d[2], n: [0, 0, -1], kind: 'roof' };
        for (const s of w.solids) {
            if (s.open && !all) continue; let a = 0, b = best.d, ax = -1;
            for (let i = 0; i < 3 && a <= b; i++) {
                const lo = i === 0 ? s.x0 : i === 1 ? s.y0 : s.lo || 0, hi = i === 0 ? s.x1 : i === 1 ? s.y1 : s.h;
                if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo || o[i] > hi) a = Infinity; continue; }
                const t0 = (lo - o[i]) / d[i], t1 = (hi - o[i]) / d[i], n = Math.min(t0, t1), f = Math.max(t0, t1);
                if (n > a) { a = n; ax = i; } if (f < b) b = f;
            }
            if (a <= b && ax >= 0 && a < best.d) { const n = [0, 0, 0]; n[ax] = d[ax] > 0 ? -1 : 1; best = { d: a, n, kind: s.kind }; }
        }
        // Roofs and all else that is a slanting board (range-climb.js).
        if (w.decks) { rgIndex(w); for (const q of w.decks) { const x = o[0] - q.x, y = o[1] - q.y, u = x * q.c - y * q.s, v = x * q.s + y * q.c, du = d[0] * q.c - d[1] * q.s, dv = d[0] * q.s + d[1] * q.c, A = q.sx || 0, B = q.sy || 0, k = d[2] - A * du - B * dv; if (Math.abs(k) < 1e-9) continue; const t = (q.z - (k > 0 ? q.t : 0) + A * u + B * v - o[2]) / k; if (t > 1e-6 && t < best.d && Math.abs(u + du * t) < q.hx && Math.abs(v + dv * t) < q.hy) { const l = (k < 0 ? 1 : -1) / Math.hypot(A, B, 1); best = { d: t, n: [-(A * q.c + B * q.s) * l, (A * q.s - B * q.c) * l, l], kind: q.kind || 'metal' }; } } }
        return best;
    }
    const rgDir = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)];

    // ── A run ─────────────────────────────────────────────────────────
    const rgMode = id => (RG_COURSES[id] ? 'course' : RG_MORE[id] ? 'more' : rgPts(id) ? 'line' : 'draw');
    // mode: 'course' (id says which), or an event by its own name: 'line', 'long', 'draw'.
    // place: where, if the event can be had in more than one.
    function rgNew(mode, id, rnd, place) {
        id = id || mode; mode = rgMode(id); const C = rgCard(id), w = C.world ? C.world(place) : rgWorld(C.map || RG_HALL), gun = RG_GUNS[C.gun]; w.signs = C.map && C.far;
        return { mode, id, C, w, gun, arm: C.gun, mags: {}, work: false, sway: [0, 0], lung: 1, gasp: 0, held: false, amp: 1, rnd: rnd || Math.random, phase: 'ready', count: 3, t: 0, clock: 0, x: w.start[0], y: w.start[1], z: 0, vx: 0, vy: 0, vz: 0, act: null, leap: 0, rest: 0, spent: 0, low: false, duck: 0, yaw: w.face || 0, pitch: 0, walked: 0, ads: 0,
            ammo: gun.mag, reload: 0, cool: 0, bloom: 0, shots: 0, hits: 0, heads: 0, nos: 0, struck: 0, streak: 0, best: 0, score: 0, called: {}, over: false, ev: [], next: 0,
            splits: {}, round: 0, times: [], fs: 0, draw: 'idle', until: 0, goAt: 0, last: -1 };
    }
    const rgSay = (r, k, o) => r.ev.push(Object.assign({ k }, o));
    const rgTargets = r => r.w.targets.filter(t => !t.no).length;
    function rgPop(r, t) { t.st = 'up'; t.at = r.t; t.up = 0; rgSay(r, 'pop', { t }); }
    function rgStart(r) {
        r.phase = 'run'; rgSay(r, 'go');
        if (r.mode === 'course') rgCallUp(r, 0);
        if (r.mode === 'draw') rgRound(r);
        if (r.C.begin) r.C.begin(r);
    }
    function rgCallUp(r, z) { if (r.called[z]) return; r.called[z] = true; rgSay(r, 'call', { z }); r.w.targets.filter(t => t.zone === z).forEach((t, i) => { t.st = 'due'; t.at = r.t + 0.05 + 0.09 * i; }); }
    // On by dt. inp: { f, s (-1–1: forward, right); held: run (a breath, at a scope), duck, ads, fire, reload; pressed now: trig, jump,
    // roll, melee, arm (0, 1 or 'next': a gun off the bench) }.
    function rgStep(r, dt, inp) {
        r.t += dt;
        if (r.C.input) r.C.input(r, inp); if (inp.nade && r.nades) { if (!r.gun.nade && !r.nades.n) rgSay(r, 'none'); else rgTake(r, r.gun.nade ? r.before : 'nade'); }
        const G = r.gun; r.bloom = Math.max(0, r.bloom - 4.5 * dt); r.cool = Math.max(0, r.cool - dt);
        // A reload, and the pump, with the sights up (rgNear). The bolt is worked with the eye off the scope, once you have seen where the shot went.
        if (r.work && !r.cool) r.work = false;
        r.ads += ((inp.ads && !G.nade && !(r.reload && !rgNear(G)) && !r.mend && !r.act && !(r.work && G.bolt && r.cool > 0.42 && r.cool < G.gap - 0.16) ? 1 : 0) - r.ads) * Math.min(1, dt * (G.sight || 14));
        if (G.sway) rgBreathe(r, dt, inp.run);
        if (r.kits) rgMend(r, dt, inp);
        const arms = rgArms(r); if (inp.arm !== undefined && arms) { let i = inp.arm; if (i === 'next') for (i = (arms.indexOf(r.arm) + 1) % arms.length; !rgHas(r, arms[i]); i = (i + 1) % arms.length); rgTake(r, arms[i]); }
        if (r.phase === 'ready') { const was = Math.ceil(r.count); r.count -= dt; if (r.count <= 0) rgStart(r); else if (Math.ceil(r.count) !== was) rgSay(r, 'count', { n: Math.ceil(r.count) }); return; }
        if (r.phase !== 'run') return;
        r.clock += dt;
        if (r.mode === 'course' || r.mode === 'more') rgMove(r, dt, inp);
        if (r.reload) { r.reload = Math.max(0, r.reload - dt); if (r.load && inp.trig) r.load.stop = true; if (!r.reload) rgLoaded(r); }
        else if (!r.gun.nade && !r.mend && ((inp.reload && r.ammo < r.gun.mag) || (r.ammo === 0 && r.cool === 0))) { if (rgLeft(r) > 0) rgReload(r); else if (!r.ammo && (inp.trig || (inp.fire && r.gun.auto))) rgDry(r); }
        for (const t of r.w.targets) {
            if (t.st === 'due' && r.t >= t.at) rgPop(r, t);
            if (t.st === 'up') t.up = Math.min(1, t.up + dt / 0.14);
            else if (t.up > 0) t.up = Math.max(0, t.up - dt / 0.22);
            if (t.slide && t.st === 'up') { const [far, fast] = r.C.glide || [1.05, 1.5], s = far * Math.sin((r.t - t.at) * fast + t.ph); t.x = t.x0 + Math.cos(t.dir) * s; t.y = t.y0 - Math.sin(t.dir) * s; }
        }
        if (r.mode === 'line') rgLine(r, dt); else if (r.mode === 'draw') rgDraw(r); else if (r.C.step) r.C.step(r, dt, inp);
        if (inp.trig || (inp.fire && r.gun.auto)) rgFire(r);
    }
    // The guns that are loaded before the eye: not a scoped rifle, nor the M249, whose cover carries its sight.
    const rgNear = G => !G.sway && !G.belt;
    function rgReload(r) {
        const G = r.gun, n = Math.min(G.mag - r.ammo, rgLeft(r)), empty = r.ammo === 0; r.load = G.shell ? { i: 0, n, T: G.shell + 0.3, empty } : null; r.reload = r.load ? r.load.T : G.reload; rgSay(r, 'reload', r.load ? { empty, shells: n } : { empty });
    }
    // How many rounds the bag still has for a gun; all there are for it, those in it too. Out of the bag into the gun.
    const rgLeft = (r, a = r.arm) => (r.bag ? r.bag[a] || 0 : 1e9), rgRounds = (r, a) => (a === r.arm ? r.ammo : a in r.mags ? r.mags[a] : rgGun(r, a).mag) + rgLeft(r, a), rgFill = (r, n) => { n = Math.min(n, rgLeft(r)); r.ammo += n; if (r.bag) r.bag[r.arm] = rgLeft(r) - n; };
    // Nothing left for it: a click, then the next gun that has something, the sidearm last. None has: there is still the knife.
    function rgDry(r) { const l = (rgArms(r) || []).filter(a => a !== r.arm && !RG_GUNS[a].nade && rgRounds(r, a) > 0), next = l.find(a => !RG_HIPS.includes(a)) || l[0]; r.cool = 0.35; rgSay(r, 'dry', { all: !next }); if (next) rgTake(r, next); }
    // A pack put on: begun by its key; shooting, or whatever takes both hands, breaks it off. What it gives is the match's to say (C.healed).
    function rgMend(r, dt, inp) {
        const M = r.mend; if (!M) { if (inp.heal && r.kits.n > 0 && !r.act && !r.gun.nade && !r.aloft) { r.mend = { t: 0, T: RG_KIT.T }; r.reload = 0; r.load = null; rgSay(r, 'mend'); } return; }
        if (inp.trig || inp.fire || inp.melee || (r.act && r.act.k !== 'x') || r.gun.nade) { r.mend = null; rgSay(r, 'unmend'); return; } M.t += dt; if (M.t < M.T) return; r.mend = null; r.kits.n--; rgSay(r, 'mended'); if (r.C.healed) r.C.healed(r);
    }
    // A magazine is in, or one more shell: those go on until the gun is full, the bag empty or you want to shoot.
    function rgLoaded(r) {
        const L = r.load; if (!L) { rgFill(r, r.gun.mag - r.ammo); rgSay(r, 'loaded'); return; }
        rgFill(r, 1); L.i++; rgSay(r, 'shell', { i: L.i, n: L.n }); if (L.i < L.n && !L.stop) { r.reload = L.T = r.gun.shell; return; } r.load = null; if (L.empty) r.cool = Math.max(r.cool, 0.4); rgSay(r, 'loaded', { pump: L.empty });
    }
    // The guns of this run, and one of them as its cards have made it.
    const rgArms = r => r.arms || r.C.arms, rgGun = (r, arm) => (r.guns && r.guns[arm]) || RG_GUNS[arm], rgHas = (r, arm) => !RG_GUNS[arm] || !RG_GUNS[arm].nade || !!(r.nades && r.nades.n);
    // The other gun off the bench, as you left it.
    function rgTake(r, arm) {
        if (!RG_GUNS[arm] || arm === r.arm || r.phase === 'done' || !rgHas(r, arm) || (r.toss && r.toss.k === 'throw')) return;
        if (!r.gun.nade) r.before = r.arm; r.mags[r.arm] = r.ammo; Object.assign(r, { arm, gun: rgGun(r, arm), ammo: arm in r.mags ? r.mags[arm] : rgGun(r, arm).mag, reload: 0, load: null, toss: null, ads: 0, cool: r.guns && rgGun(r, arm).draw || 0.4, bloom: 0, work: false, sway: [0, 0] }); rgSay(r, 'arm');
    }
    // How far the scope's picture is there, 0–1: the gun comes up to the eye first.
    const rgLens = r => (r.gun.sway ? Math.max(0, Math.min(1, (r.ads - 0.68) / 0.24)) : 0);
    // A scope wanders with your breath. Hold it and it all but stands still, for four seconds; run out and it is worse for two.
    function rgBreathe(r, dt, hold) {
        const lens = rgLens(r), on = !!hold && lens > 0.5 && !r.gasp && r.lung > 0; if (on !== r.held) { r.held = on; rgSay(r, on ? 'inhale' : 'exhale', { out: !r.lung }); }
        r.lung = Math.max(0, Math.min(1, r.lung + (on ? -dt / 4 : dt / 3))); r.gasp = on && !r.lung ? 2 : Math.max(0, r.gasp - dt); r.amp += ((on ? 0.08 : r.gasp ? 1.7 : 1) - r.amp) * Math.min(1, dt * 7);
        const a = r.gun.sway * Math.PI / 180 * lens * r.amp, t = r.t; r.sway = [a * (Math.sin(0.9 * t) + 0.5 * Math.sin(2.3 * t + 1)), a * (0.8 * Math.sin(1.7 * t + 0.5) + 0.4 * Math.sin(0.6 * t))];
    }
    // On foot: quick to start and stop, slower aiming, faster running forward; walls and boxes push back. In the air you keep your way.
    function rgMove(r, dt, inp) {
        const l = Math.hypot(inp.f || 0, inp.s || 0) || 1, f = (inp.f || 0) / l, s = (inp.s || 0) / l, on = !!(inp.f || inp.s), soft = r.w.soft, up = r.z > (soft ? rgStand(r.w, r.x, r.y, r.z + 0.1) + 0.03 : 0) || r.vz > 0, c = Math.cos(r.yaw), n = Math.sin(r.yaw), way = on ? [n * f + c * s, c * f - n * s] : [n, c];
        if (inp.jump) r.leap = r.t + 0.13;    // a press a moment early counts
        if (!r.act || r.act.k === 'blow') {
            // Space: up onto what is before you, or over it if it is low and narrow (in a hall: only over); else a jump. In the air it is enough to go for it.
            const go = r.leap > r.t, push = on && f > 0.5, over = (go || (up && push)) && (!on || push) ? soft ? rgClimb(r, way, push, up) : rgOver(r, way, go ? 0.65 + 0.11 * Math.hypot(r.vx, r.vy) : 0.45) : null;
            if (over) { r.act = over; r.leap = 0; rgSay(r, over.k, { on: over.on, h: (over.z1 || 0) - over.z }); }
            else if (go && !up) { r.vz = RG_LEAP; r.leap = 0; rgSay(r, 'jump'); }
            else if (inp.roll && !up && r.t >= r.rest) { r.act = { k: 'roll', t: 0, T: RG_ROLL[0], way, side: on ? s : 0, ahead: on ? f : 1 }; rgSay(r, 'roll'); }
            else if (inp.melee && !r.act && r.t >= r.spent) { r.act = { k: 'blow', t: 0, T: RG_BLOW[0] }; r.spent = r.t + RG_BLOW[0] + RG_BLOW[3]; rgSay(r, 'swing'); }
        }
        // Crouched for as long as you hold it: slower, steadier, no running. A jump or a vault gets you up.
        const A = r.act, q = A ? Math.min(1, (A.t += dt) / A.T) : 0, rise = !!A && (A.k === 'vault' || A.k === 'climb'), low = !!inp.duck && !up && !r.vz && !rise, sprint = inp.run && f > 0.5 && !inp.ads && !low && !r.mend && !(A && A.k === 'roll');
        if (low !== r.low) { r.low = low; if (!A && !up && !r.vz) rgSay(r, 'duck'); }
        r.duck += ((low ? 1 : 0) - r.duck) * Math.min(1, dt * 13); r.aloft = up; if (soft) r.lag = (r.lag || 0) * Math.exp(-13 * dt);
        if (rise) {
            if (soft) rgRising(r, A, q); else { [r.x, r.y] = [0, 1].map(i => A.from[i] + (A.to[i] - A.from[i]) * q); r.z = A.z * (1 - q) * (1 - q) + A.lift * Math.sin(Math.PI * q); }
            [r.vx, r.vy] = [0, 1].map(i => (A.to[i] - A.from[i]) / A.T); r.vz = 0;
        } else {
            const v = (sprint ? 5.8 : 3.7) * (r.fleet || 1) * (r.guns && r.gun.pace || 1) * (1 - 0.42 * r.ads) * (1 - 0.5 * r.duck) * (r.mend ? 0.6 : 1), k = Math.min(1, dt * (up ? 2 : 11)), air = up || r.vz > 0;
            if (A && A.k === 'roll') { const w = RG_ROLL[1] * (1 - 0.6 * q); r.vx = A.way[0] * w; r.vy = A.way[1] * w; } else { r.vx += ((on ? way[0] * v : 0) - r.vx) * k; r.vy += ((on ? way[1] * v : 0) - r.vy) * k; }
            if (soft) { rgGo(r, r.vx * dt, r.vy * dt, up ? 0.2 : RG_STEP); rgSettle(r, dt, up); } else { rgSlide(r, r.vx * dt, r.vy * dt); if (air) { r.z += (r.vz - RG_FALL * dt / 2) * dt; r.vz -= RG_FALL * dt; if (r.z <= 0 && r.vz <= 0) { rgSay(r, 'land', { v: -r.vz }); r.z = r.vz = 0; } } }
            if (!air && (!A || A.k === 'blow')) { const was = Math.floor(r.walked / 0.85); r.walked += Math.hypot(r.vx, r.vy) * dt; if (Math.floor(r.walked / 0.85) !== was) rgSay(r, 'step', { run: sprint, low }); }
        }
        r.sprint = sprint;
        if (A && A.k === 'blow' && !A.fell && A.t >= RG_BLOW[1]) { A.fell = true; rgBlow(r); }
        if (A && q === 1) { r.act = null; if (rise) { r.z = A.z1 || 0; rgSay(r, 'land', { v: 2 }); } else if (A.k === 'roll') r.rest = r.t + 0.35; }
        const floor = rgFloor(r.w, r.x, r.y), z = RG_CALL.indexOf(floor);
        if (z >= 0) rgCallUp(r, z);
        if (floor === 'F') rgEnd(r);
    }
    // The map's letter under your feet. Hugging a wall you stand in the wall's own: then the floor beside it counts.
    function rgFloor(w, x, y) {
        const at = (a, b) => w.at(Math.floor(x + a), Math.floor(y + b)), ch = at(0, 0);
        return ch === '#' ? [at(0.15, 0), at(-0.15, 0), at(0, 0.15), at(0, -0.15)].find(c => c !== '#' && c !== ' ') || ch : ch;
    }
    // Along the floor in short steps. Walls and boxes push back; where they would squeeze you through, you stay.
    function rgSlide(r, dx, dy) {
        for (let n = Math.ceil(Math.hypot(dx, dy) / 0.12), k = 0; k < n; k++) {
            const x = r.x, y = r.y; let near = 9; r.x += dx / n; r.y += dy / n;
            for (let i = 0; i < 3; i++) { near = 9; for (const b of r.w.solids) {
                if (r.x <= b.x0 - RG_BODY || r.x >= b.x1 + RG_BODY || r.y <= b.y0 - RG_BODY || r.y >= b.y1 + RG_BODY) continue;
                const px = Math.max(b.x0, Math.min(b.x1, r.x)), py = Math.max(b.y0, Math.min(b.y1, r.y)), ex = r.x - px, ey = r.y - py, d = Math.hypot(ex, ey); near = Math.min(near, d);
                if (d < RG_BODY && d > 1e-6 && i < 2) { r.x = px + ex / d * RG_BODY; r.y = py + ey / d * RG_BODY; }
            } }
            if (near < RG_BODY - 0.004) { r.x = x; r.y = y; }
        }
    }
    // How high your eyes are: down behind a low wall in a crouch, to the floor and back in a roll.
    const rgEye = r => RG_EYE + r.z + (r.lag || 0) - Math.max(RG_DUCK * r.duck, r.act && r.act.k === 'roll' ? 1.15 * Math.pow(Math.max(0, Math.sin(Math.PI * r.act.t / r.act.T)), 0.8) : 0);
    // Straight over a car, a skip, a slanting barrier; out of doors things are made of many small boxes: it is over when there is floor again. How far, or null.
    function rgAcross(w, x, y, way, most, wide = RG_BODY) {
        const X = x + way[0] * most, Y = y + way[1] * most, near = w.solids.filter(b => b.x1 > Math.min(x, X) - wide && b.x0 < Math.max(x, X) + wide && b.y1 > Math.min(y, Y) - wide && b.y0 < Math.max(y, Y) + wide);
        let on = false, top = 0; for (let d = 0.05; d < most; d += 0.07) {
            const px = x + way[0] * d, py = y + way[1] * d; let low = 0, tall = w.at(Math.floor(px), Math.floor(py)) === ' '; for (const b of near) { const e = Math.hypot(px - Math.max(b.x0, Math.min(b.x1, px)), py - Math.max(b.y0, Math.min(b.y1, py))); if (e < wide) { if (b.h > RG_CLIMB && e < wide * 0.7) tall = true; else low = Math.max(low, b.h); } }
            if (tall) return null; if (low) { on = on || d; top = Math.max(top, low); } else if (on) return { d: d + 0.05, h: top, at: on };
        }
        return null;
    }
    // In a hall, over a low wall, a barrel, a crate: where you come down, if it is near and in the way and there is room behind it.
    function rgOver(r, way, reach) {
        const free = (x, y) => r.w.at(Math.floor(x), Math.floor(y)) !== ' ' && !r.w.solids.some(b => Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), y - Math.max(b.y0, Math.min(b.y1, y))) < RG_BODY);
        // Where the way enters a thing (a hand's width added) and leaves it, and by which side.
        const span = (b, d) => { let a = 0, z = 9, ax = 0; for (let i = 0; i < 2; i++) { const o = i ? r.y : r.x, lo = (i ? b.y0 : b.x0) - 0.2, hi = (i ? b.y1 : b.x1) + 0.2; if (Math.abs(d[i]) < 1e-9) { if (o < lo || o > hi) return null; continue; } const p = (lo - o) / d[i], q = (hi - o) / d[i], e = Math.min(p, q); if (e > a) { a = e; ax = i; } z = Math.min(z, Math.max(p, q)); } return a > 0 && a < z ? { a, z, ax, b } : null; };
        let S = null; for (const b of r.w.solids) { const s = b.h < RG_LOW + 0.01 && span(b, way); if (s && s.a <= reach && (!S || s.a < S.a)) S = s; }
        // A long wall met at a slant is crossed straight.
        if (S && S.z - S.a > 1.7) { way = S.ax ? [0, Math.sign(way[1])] : [Math.sign(way[0]), 0]; S = span(S.b, way); }
        if (!S) return null;
        for (let d = S.z + 0.1; d < S.z + 0.75; d += 0.06) {
            const to = [r.x + way[0] * d, r.y + way[1] * d]; if (!free(...to)) continue;
            // Nothing tall between here and there.
            if (rgCast(r.w, [r.x, r.y, 1.3], [way[0], way[1], 0]).d < d) return null;
            return { k: 'vault', t: 0, T: Math.max(0.34, Math.min(0.6, d / Math.max(3.1, Math.min(5.2, Math.hypot(r.vx, r.vy))))), from: [r.x, r.y], to, z: r.z, lift: 0.42 * S.b.h, on: S.b.kind };
        }
        return null;
    }
    // The knife lands: on the nearest board in front of you, else on what you stand at. It takes no ammunition and is no shot.
    function rgBlow(r) {
        if (r.C.blow && r.C.blow(r)) return;
        const n = [Math.sin(r.yaw), Math.cos(r.yaw)]; let hit = null, near = RG_BLOW[2];
        for (const t of r.w.targets) { const x = t.x - r.x, y = t.y - r.y, d = Math.hypot(x, y) || 1e-6; if (t.st === 'up' && t.up >= 0.5 && d < near && x * n[0] + y * n[1] > 0.6 * d && rgCast(r.w, [r.x, r.y, 1.25], [x / d, y / d, 0]).d > d - 0.05) { hit = t; near = d; } }
        if (hit) { const p = [hit.x, hit.y, hit.z + 0.55]; r.struck++; rgSay(r, 'blow', { p, on: 'target' }); rgKnock(r, hit, p, 1, [p, 1, true]); return; }
        // Where you look, if that is near enough; else what stands low before you.
        const o = [r.x, r.y, rgEye(r)], at = (o, d) => { const w = rgCast(r.w, o, d); return Object.assign(w, { p: o.map((v, i) => v + d[i] * w.d) }); }; let w = at(o, rgDir(r.yaw, r.pitch)); if (w.d > 1.3) w = at([r.x, r.y, r.z + 0.8], [n[0], n[1], 0]);
        if (w.d < 1.3) rgSay(r, 'blow', { p: w.p, n: w.n, on: w.kind });
    }
    // A target goes down: what that counts for. mark: the hole it carries, or (true, last) the cut.
    function rgKnock(r, t, p, zone, mark) {
        t.st = 'hit'; t.at = r.t; t.mark = mark;
        if (t.no) { r.nos++; r.streak = 0; if (r.mode === 'line') r.score = Math.max(0, r.score - 50); rgSay(r, 'no', { t, p }); return; }
        r.hits++; r.streak++; r.best = Math.max(r.best, r.streak); if (zone === 2) r.heads++;
        if (r.mode === 'line') { const d = t.y - r.y, pts = Math.round((zone === 2 ? 20 : 10) * (1 + d / 25) * rgMult(r.streak, r.C.step)); r.score += pts; r.long = Math.max(r.long || 0, d); if (zone === 2 && d > 100) r.far = true; rgSay(r, 'hit', { t, p, head: zone === 2, pts, d }); }
        else rgSay(r, 'hit', { t, p, head: zone === 2 });
    }
    // How far a shot may stray, in degrees: more on the move, more yet in the air, less in a crouch, little down the sights.
    const rgSpread = r => (r.gun.spread + 1.5 * Math.min(1, Math.hypot(r.vx, r.vy) / 5.8) + ((r.w.soft ? r.aloft : r.z > 0) ? 2 : 0) + r.bloom) * (1 - (1 - (r.gun.tight || 0.2)) * (r.gun.sway ? rgLens(r) : r.ads)) * (1 - 0.3 * r.duck);
    // Along a line of sight: the nearest standing board before the first solid. { far, hit, zone, wall }
    function rgTrace(r, o, d) {
        const wall = rgCast(r.w, o, d); let hit = null, zone = 0, far = wall.d;
        for (const t of r.w.targets) {
            if (t.st !== 'up' || t.up < 0.5) continue;
            const nx = Math.sin(t.dir), ny = Math.cos(t.dir), k = d[0] * nx + d[1] * ny;
            if (Math.abs(k) < 1e-6) continue;
            const s = ((t.x - o[0]) * nx + (t.y - o[1]) * ny) / k;
            if (s <= 0 || s >= far) continue;
            const z = rgZone((o[1] + d[1] * s - t.y) * nx - (o[0] + d[0] * s - t.x) * ny, o[2] + d[2] * s - t.z, rgWho(t));
            if (z) { hit = t; zone = z; far = s; }
        }
        return { far, hit, zone, wall };
    }
    // A shot: where the aim is, plus the scatter; the first thing on its way. Answers what it hit. A shotgun's pellets each go their own way; the first is told as the
    // shot, the rest as pellets.
    function rgFire(r) {
        if (r.phase !== 'run' || r.cool > 0 || r.reload || r.act || r.mend || r.gun.nade) return null;
        if (r.mode === 'draw' && r.draw !== 'go') { rgFalse(r); return null; }
        if (r.ammo <= 0) return null;
        const G = r.gun; r.ammo--; r.cool = G.gap; r.shots++; if (G.bolt || G.pump) { r.work = r.ammo > 0; if (!r.work) r.cool = 0.35; }
        const sc = rgSpread(r) * Math.PI / 180, o = [r.x, r.y, rgEye(r)], n = G.pellets || 1, aim = [r.yaw + r.sway[0], r.pitch + r.sway[1]], ways = [];
        if (n > 1) { const t = r.rnd() * 6.2832; for (let i = 0; i < n; i++) { const a = t + i * 2.4, q = Math.sqrt((i + 0.2 + 0.6 * r.rnd()) / n) * sc; ways.push(rgDir(aim[0] + Math.cos(a) * q, aim[1] + Math.sin(a) * q)); } }
        else { const a = r.rnd() * 6.2832, q = Math.sqrt(r.rnd()) * sc; ways.push(rgDir(aim[0] + Math.cos(a) * q, aim[1] + Math.sin(a) * q)); }
        const hits = ways.map((d, i) => rgLand(r, o, d, i > 0));
        r.bloom = Math.min(2.4, r.bloom + G.bloom);
        if (!hits.some(q => q.t)) r.streak = 0; if (hits[0].t && !hits[0].t.no && r.mode === 'draw') rgDrawn(r);
        return hits.find(q => q.head) || hits.find(q => q.t) || hits[0];
    }
    // The recoil, once a picture: it moves where you look, so what the mouse does against it counts. Each shot since the last picture pushes the aim up, the first ones of a burst the most, and to the sides along
    // the gun's own way (lean); that comes over some 40 ms, not at once. When the gun rests the aim comes back down, but for what you have held down yourself. The player's own tab does this; a server only sees where he looks.
    function rgRecoil(r, dt) {
        const G = r.gun, R = r.rec || (r.rec = { n: r.shots, burst: 0, due: [0, 0], owed: [0, 0], was: [r.yaw, r.pitch], at: -9 }), hand = [r.yaw - R.was[0], r.pitch - R.was[1]];
        if (Math.hypot(...hand) > 0.6) R.due = [0, 0], R.owed = [0, 0]; else hand.forEach((h, i) => { const o = R.owed[i]; if (o * h < 0) R.owed[i] = Math.abs(h) < Math.abs(o) ? o + h : 0; });
        for (let n = Math.min(3, r.shots - R.n); n > 0; n--) {
            const h = R.burst++, k = G.kick * (G.auto ? 0.42 : 0.8) * (1 - 0.3 * r.ads) * (1 - 0.15 * r.duck) * Math.PI / 180, by = () => Math.random() * 2 - 1; R.at = r.t;
            R.due[1] += k * (G.auto ? 0.42 + 0.7 * Math.exp(-h / 9) : 1) * (1 + 0.12 * by()); R.due[0] += k * (G.lean ? G.lean[0] * Math.sin(6.2832 * Math.max(0, h - 2) / G.lean[1]) + 0.12 * by() : 0.2 * by());
        }
        R.n = r.shots; const q = 1 - Math.exp(-26 * dt), rest = r.t - R.at > (G.auto ? G.gap + 0.05 : 0.11) ? 1 - Math.exp(-(G.back || 7) * dt) : 0; if (rest) R.burst = Math.max(0, R.burst - 16 * dt);
        const go = [0, 1].map(i => { const a = R.due[i] * q, b = (R.owed[i] + a) * rest; R.due[i] -= a; R.owed[i] += a - b; return a - b; }); r.yaw += go[0]; r.pitch = Math.max(-1.3, Math.min(1.3, r.pitch + go[1])); R.was = [r.yaw, r.pitch];
    }
    // Where one bullet lands and what that does. more: one of a shot's other pellets.
    function rgLand(r, o, d, more) {
        const { far, hit, zone, wall } = rgTrace(r, o, d); if (r.C.shot) { const q = r.C.shot(r, o, d, wall, more); if (q) return q; }
        const p = [0, 1, 2].map(i => o[i] + d[i] * far); rgSay(r, more ? 'pellet' : 'shot', { p, n: hit ? [Math.sin(hit.dir), Math.cos(hit.dir), 0] : wall.n, kind: hit ? 'target' : wall.kind, d: far });
        if (!hit) return { p, kind: wall.kind };
        rgKnock(r, hit, p, zone, [p, zone]); return { p, t: hit, head: !hit.no && zone === 2 };
    }
    const rgMult = (s, step) => Math.min(3, 1 + Math.floor(s / (step || 5)) * 0.5);

    // ── The firing line, short or long: boards in the lanes, more at once and for less long ──
    function rgLine(r, dt) {
        const C = r.C, left = C.secs - r.clock;
        if (left <= 0) { rgEnd(r); return; }
        if (Math.ceil(left) <= 5 && Math.ceil(left) !== Math.ceil(left + dt)) rgSay(r, 'tick', { n: Math.ceil(left) });
        const k = r.clock / C.secs, life = C.life[0] - C.life[1] * k, all = r.w.targets;
        all.forEach(t => { if (t.st === 'up' && r.t - t.at > life) { t.st = 'gone'; if (!t.no) { r.streak = 0; rgSay(r, 'gone', { t }); } } });
        r.w.targets = all.filter(t => t.st === 'up' || t.up > 0);
        if (r.t < r.next || r.w.targets.filter(t => t.st === 'up').length >= C.up[0] + Math.floor(k * C.up[1])) return;
        for (let i = 0; i < 20; i++) {
            const x = 3.5 + 2 * Math.floor(r.rnd() * 5), y = r.y + C.far[Math.floor(r.rnd() * 5)];
            if (r.w.targets.some(t => Math.abs(t.x0 - x) < 1.2)) continue;
            const t = { id: r.next, zone: 0, x, y, x0: x, y0: y, dir: Math.PI, z: 0.55, ph: 6 * r.rnd(), slide: k > C.slide[0] && r.rnd() < C.slide[1], no: r.clock > 6 && r.rnd() < 0.15 };
            r.w.targets.push(t); rgPop(r, t); break;
        }
        r.next = r.t + C.next[0] + C.next[1] * r.rnd();
    }

    // ── The quick draw: wait for the board, then hit it. Firing before it shows is a false start; the third ends the run ──
    function rgRound(r) { r.round++; r.draw = 'wait'; r.until = r.t + RG_WAIT[0] + r.rnd() * (RG_WAIT[1] - RG_WAIT[0]); r.w.targets = r.w.targets.filter(t => t.up > 0 && t.st !== 'up'); }
    function rgDraw(r) {
        if (r.draw === 'wait' && r.t >= r.until) {
            const t = { id: r.round, zone: 0, x: 3.5 + 2 * Math.floor(r.rnd() * 5), y: r.y + 8 + 3 * r.rnd(), dir: Math.PI, z: 0.55, ph: 0 };
            t.x0 = t.x; t.y0 = t.y; r.w.targets.push(t); r.draw = 'go'; r.goAt = 0; rgPop(r, t); t.up = 0.6;
        } else if ((r.draw === 'hit' || r.draw === 'early') && r.t >= r.until) { if (r.round >= r.C.rounds && r.draw === 'hit') rgEnd(r); else { if (r.draw === 'early') r.round--; rgRound(r); } }
    }
    // The clock starts with the frame that first shows the board, not with the timer.
    function rgShown(r) { if (r.draw === 'go' && !r.goAt) r.goAt = r.t; }
    function rgFalse(r) {
        if (r.draw === 'go' || r.t - r.last < RG_BOUNCE || r.draw === 'hit') return;
        r.last = r.t; if (r.draw === 'early') return;
        r.fs++; rgSay(r, 'early', { n: r.fs });
        if (r.fs >= RG_FALSE) { r.fail = true; rgEnd(r); return; }
        r.draw = 'early'; r.until = r.t + 1.4;
    }
    function rgDrawn(r) { const ms = Math.round((r.t - (r.goAt || r.t)) * 1000); r.times.push(ms); r.draw = 'hit'; r.until = r.t + 0.9; r.last = r.t; rgSay(r, 'drawn', { ms }); }

    // ── The end, and what it is worth ─────────────────────────────────
    // A course's time so far, in seconds.
    const rgNow = r => Math.max(0, r.clock - RG_HEAD * r.heads + RG_NO * r.nos);
    function rgEnd(r) { if (r.over) return; r.over = true; r.phase = 'done'; rgSay(r, 'end'); }
    // { value (what the board ranks), low (less is better), medal 0–3, lines [[label, text]] }. A course: the clock, less heads, plus what was left or hit wrongly.
    function rgResult(r) {
        const acc = r.shots ? Math.round(100 * (r.hits + r.nos - r.struck) / r.shots) : 0, s = v => v.toFixed(2) + ' s'; if (r.C.result) return Object.assign({ low: false, acc, medal: rgMedal(r.id, r.score), value: r.score }, r.C.result(r));
        if (r.mode === 'line') return { value: r.score, low: false, medal: rgMedal(r.id, r.score), acc, lines: [['Hits', String(r.hits)], ['Heads', String(r.heads)], r.C.arms ? ['Longest hit', Math.round(r.long || 0) + ' m'] : ['Best streak', String(r.best)]].concat(r.nos ? [['Hit, hands up', String(r.nos)]] : []) };
        if (r.mode === 'draw') { const avg = r.times.length ? Math.round(r.times.reduce((a, b) => a + b, 0) / r.times.length) : 0; return { value: r.fail ? 0 : avg, low: true, fail: !!r.fail, medal: r.fail ? 0 : rgMedal('draw', avg), acc, lines: (r.times.length ? [['Draws', r.times.join(' · ')]] : []).concat([['False starts', r.fs + ' of ' + RG_FALSE]]) }; }
        const left = r.w.targets.filter(t => !t.no && t.st !== 'hit').length, time = Math.max(1, r.clock - RG_HEAD * r.heads + RG_MISS * left + RG_NO * r.nos);
        return { value: Math.round(time * 1000), low: true, medal: rgMedal(r.id, Math.round(time * 1000)), acc, left, lines: [['Clock', s(r.clock)]].concat([[r.heads, r.heads === 1 ? ' head' : ' heads', '−', RG_HEAD], [left, ' left standing', '+', RG_MISS], [r.nos, r.nos === 1 ? ' hit with his hands up' : ' hit with their hands up', '+', RG_NO]].filter(l => l[0]).map(l => [l[0] + l[1], l[2] + s(l[0] * l[3])])) };
    }
