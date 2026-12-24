    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE RULES (no DOM, no drawing)
    // ═══════════════════════════════════════════════════════════════════
    // Ways to shoot, after GTA VI's ranges: a course run against the clock, a firing line and a long range for points, a quick draw.
    // Metres and seconds; x right, y forward, z up. rgNew starts a run, rgStep moves it on, rgFire shoots; what happens is
    // told in run.ev, for the picture, the sound and the HUD.
    const RG_EYE = 1.62, RG_BODY = 0.3, RG_WALL = 2.8, RG_LOW = 1.05, RG_ROOF = 6;
    // A jump's first speed, and the pull down; a roll: how long, its first speed; a slash of the knife: how long till the gun is back in
    // both hands, when it lands, its reach, the rest before the next.
    const RG_LEAP = 3.5, RG_FALL = 11, RG_ROLL = [0.72, 5.2], RG_BLOW = [0.8, 0.17, 1.55, 0.25], RG_DUCK = 0.62;    // how far a crouch takes your eyes down
    // gap: s between shots; kick: degrees a shot lifts the aim; spread, bloom: degrees of scatter, at rest and added by a shot.
    // tight: what the sights leave of the scatter (0.2); sight, settle: how fast they come up (14), how fast the kick dies (9).
    // A scoped rifle: sway: the degrees its scope wanders as you breathe; bolt: worked by hand after a shot, the eye off the scope.
    const RG_GUNS = {
        pistol: { name: 'Pistol', mag: 15, gap: 0.13, reload: 1.25, auto: false, kick: 1.15, spread: 0.22, bloom: 0.55 },
        smg:    { name: 'SMG', mag: 30, gap: 0.08, reload: 1.7, auto: true, kick: 0.5, spread: 0.4, bloom: 0.3 },
        bolt:   { name: 'Bolt-action', mag: 5, gap: 1.2, reload: 2.3, auto: false, kick: 2.6, spread: 3.2, bloom: 0, tight: 0.002, sight: 10, settle: 9, sway: 0.075, bolt: true },
        lynx:   { name: 'Semi-auto .50', mag: 5, gap: 0.36, reload: 3.4, auto: false, kick: 5.4, spread: 4, bloom: 1.5, tight: 0.005, sight: 8, settle: 5, sway: 0.105 }
    };
    // Course maps, a metre a letter, the far end first:
    //   # wall  - low wall  o barrel  x crate  X two crates  S start  F finish
    //   a–i a target of zone 1–9, A–I one that slides, 1–9 a no-shoot of that zone; ! @ $ % ^ & * + = the floor that calls zone 1–9 up
    // par: gold, silver, bronze (s).
    const RG_CALL = '!@$%^&*+=';
    const RG_COURSES = {
        alley: { name: 'The Alley', gun: 'pistol', tag: 'Short', par: [11, 16, 26], map: [
            '###########', '#FFFFFFFFF#', '#.........#', '#.e..e..5.#', '#....x....#', '#.........#', '#.........#', '#^^^^^^^^^#',
            '######...##', '#.........#', '#.d..o..D.#', '#.........#', '#....--...#', '#.........#', '#%%%%%%%%%#',
            '##...######', '#.........#', '#.c..3..c.#', '#..o...x..#', '#.........#', '#.........#', '#$$$$$$$$$#',
            '######...##', '#.........#', '#.b..b..b.#', '#.........#', '#..--.--..#', '#.........#', '#@@@@@@@@@#',
            '###...#####', '#.........#', '#.a.....a.#', '#.........#', '#...a.....#', '#.o....o..#', '#.........#', '#.........#', '#....S....#', '###########'] },
        loop: { name: 'The Loop', gun: 'pistol', tag: 'Medium', par: [16, 24, 40], map: [
            '#########################', '#..........%............#', '#.c....C...%...d..x..d..#', '#..........%............#', '#....3..o..%......D.....#', '#.c........%............#',
            '#$$$$$$#########^^^^^^^##', '#......#       #........#', '#.b..o.#       #.e..o.e.#', '#......#       #........#', '#...B..#       #....5...#', '#.--...#       #...--...#',
            '#......#       #........#', '#.b....#       #......e.#', '#......#       #........#', '#@@@@@@#########&&&&&&&&#', '#......#................#', '#.o....#FF..f..o........#',
            '#......#FF.......6...o..#', '#.a..a.#FF..f...........#', '#......#.......x........#', '#...a..##################', '#......#', '#.x..o.#', '#......#', '#..S...#', '########'] },
        depot: { name: 'The Depot', gun: 'smg', tag: 'Long', par: [26, 38, 60], map: [
            '###########################', '#.........#.......#.......#', '#.f..X..f.&...e...^..d..X.#', '#.........&.......^.......#', '#...6.....&.o...E.^.D...d.#',
            '#.........&.......^.......#', '#.f..X....#..x..5.#..X....#', '#.........#.......#.......#', '#****################%%%###', '#.......#.........#.......#',
            '#..X....#.h..X..h.#.c..X..#', '#.......#.........#.......#', '#g...o..+..H..8...#...C...#', '#.......+.........#.......#', '#...7...+.h.X...h.#.o..3c.#',
            '#.......#.........#.......#', '#.G...x.####===####.......#', '#.......#.........#$$$$$$$#', '#########.i..o..i.###...###', '        #...9.....#.......#',
            '        #..I...--.#.b.X.b.#', '        #.........#.......#', '        #FFF......#...B...#', '        #FFF......#.......#', '        ###########@@@@@@@#',
            '                  ###...###', '                  #.a...a.#', '                  #...X...#', '                  #..A....#', '                  #.o...o.#',
            '                  #.......#', '                  #...S...#', '                  #########'] }
    };
    // The firing line and the quick draw share a hall: booths, then lanes running out to the backstop.
    // far: how many metres out the boards stand; life: s each stays up, less that much by the end; up: how many at once, and more by the
    // end; next: s to the following one, and as much again by chance; slide: from when, how often; glide: m to a side, how fast; step: hits to the next multiplier.
    const RG_LINE = { name: 'Firing Line', gun: 'pistol', secs: 60, par: [3200, 1900, 900], far: [7, 9, 12, 16, 21], life: [2.7, 1.1], up: [2, 2.99], next: [0.28, 0.3], slide: [0.35, 0.35], step: 5 }, RG_DRAW = { name: 'Quick Draw', gun: 'pistol', rounds: 5, par: [520, 650, 850] };
    const RG_HALL = ['###############'].concat(Array(27).fill('#.............#'), ['#------.------#', '#.............#', '#......S......#', '#.............#', '###############']);
    // The long range: a tunnel, two rifles on the bench. A lamp (l) stands two metres before each row of boards, and cover a metre before.
    const RG_LONG = { name: 'Long Range', gun: 'bolt', arms: ['bolt', 'lynx'], secs: 75, par: [4200, 2300, 1000], far: [30, 50, 70, 90, 110], life: [8, 2.5], up: [2, 1.99], next: [0.5, 0.7], slide: [0.3, 0.35], glide: [2, 0.6], step: 3, room: 'tunnel',
        map: Array.from({ length: 119 }, (_, i) => { const y = 118 - i; return { 0: '###############', 118: '###############', 3: '#...l..S..l...#', 4: '#-------------#', 32: '#.---......o..#', 52: '#....x.....x..#', 72: '#..o....---...#', 92: '#.X....x....X.#', 112: '#....--....o..#' }[y] || (y > 5 && y % 10 === 1 ? '#...l.....l...#' : y % 20 === 6 && y > 9 ? '##...........##' : '#.............#'); }) };
    const rgCard = id => (id === 'line' ? RG_LINE : id === 'long' ? RG_LONG : id === 'draw' ? RG_DRAW : RG_COURSES[id]), rgPts = id => id === 'line' || id === 'long';    // rgPts: ranked by points, more is better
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
        // Each faces the floor that calls it (the first zone: the start), so it is met head on; those behind something low stand lower.
        w.targets.forEach((t, i) => {
            const c = w.call[t.zone] ? w.call[t.zone].reduce((s, q) => [s[0] + q[0] + 0.5, s[1] + q[1] + 0.5], [0, 0]).map(v => v / w.call[t.zone].length) : w.start;
            Object.assign(t, { id: i, dir: Math.atan2(c[0] - t.x, c[1] - t.y), z: i % 3 === 1 ? 0.25 : 0.55, up: 0, st: 'down', at: 0, x0: t.x, y0: t.y, ph: i * 1.7 });
        });
        return w;
    }
    // A target's board, from its foot: chest and shoulders, and the head over them. 2 head, 1 body, 0 past it.
    function rgZone(u, v) {
        if (Math.hypot(u, v - 1.02) < 0.13) return 2;
        const a = Math.abs(u);
        return (v >= 0 && v < 0.62 && a < 0.17 + 0.13 * v) || (v >= 0.62 && v < 0.84 && a < 0.25 * Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.62) / 0.24, 2)))) || (v >= 0.8 && v < 0.92 && a < 0.06) ? 1 : 0;
    }
    // Along a ray: the first solid, floor or roof. { d, n, kind }
    function rgCast(w, o, d) {
        let best = { d: 200, n: [0, 0, 1], kind: 'none' };
        if (d[2] < 0) best = { d: -o[2] / d[2], n: [0, 0, 1], kind: 'floor' }; else if (d[2] > 0) best = { d: (RG_ROOF - o[2]) / d[2], n: [0, 0, -1], kind: 'roof' };
        for (const s of w.solids) {
            let a = 0, b = best.d, ax = -1;
            for (let i = 0; i < 3 && a <= b; i++) {
                const lo = i === 0 ? s.x0 : i === 1 ? s.y0 : 0, hi = i === 0 ? s.x1 : i === 1 ? s.y1 : s.h;
                if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo || o[i] > hi) a = Infinity; continue; }
                const t0 = (lo - o[i]) / d[i], t1 = (hi - o[i]) / d[i], n = Math.min(t0, t1), f = Math.max(t0, t1);
                if (n > a) { a = n; ax = i; } if (f < b) b = f;
            }
            if (a <= b && ax >= 0 && a < best.d) { const n = [0, 0, 0]; n[ax] = d[ax] > 0 ? -1 : 1; best = { d: a, n, kind: s.kind }; }
        }
        return best;
    }
    const rgDir = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)];

    // ── A run ─────────────────────────────────────────────────────────
    const rgMode = id => (RG_COURSES[id] ? 'course' : rgPts(id) ? 'line' : 'draw');
    // mode: 'course' (id says which), or an event by its own name: 'line', 'long', 'draw'.
    function rgNew(mode, id, rnd) {
        id = id || mode; mode = rgMode(id); const C = rgCard(id), w = rgWorld(C.map || RG_HALL), gun = RG_GUNS[C.gun]; w.signs = C.map && C.far;
        return { mode, id, C, w, gun, arm: C.gun, mags: {}, work: false, sway: [0, 0], lung: 1, gasp: 0, held: false, amp: 1, rnd: rnd || Math.random, phase: 'ready', count: 3, t: 0, clock: 0, x: w.start[0], y: w.start[1], z: 0, vx: 0, vy: 0, vz: 0, act: null, leap: 0, rest: 0, spent: 0, low: false, duck: 0, yaw: 0, pitch: 0, walked: 0, ads: 0,
            ammo: gun.mag, reload: 0, cool: 0, kick: [0, 0], bloom: 0, shots: 0, hits: 0, heads: 0, nos: 0, struck: 0, streak: 0, best: 0, score: 0, called: {}, over: false, ev: [], next: 0,
            splits: {}, round: 0, times: [], fs: 0, draw: 'idle', until: 0, goAt: 0, last: -1 };
    }
    const rgSay = (r, k, o) => r.ev.push(Object.assign({ k }, o));
    const rgTargets = r => r.w.targets.filter(t => !t.no).length;
    function rgPop(r, t) { t.st = 'up'; t.at = r.t; t.up = 0; rgSay(r, 'pop', { t }); }
    function rgStart(r) {
        r.phase = 'run'; rgSay(r, 'go');
        if (r.mode === 'course') rgCallUp(r, 0);
        if (r.mode === 'draw') rgRound(r);
    }
    function rgCallUp(r, z) { if (r.called[z]) return; r.called[z] = true; rgSay(r, 'call', { z }); r.w.targets.filter(t => t.zone === z).forEach((t, i) => { t.st = 'due'; t.at = r.t + 0.05 + 0.09 * i; }); }
    // On by dt. inp: { f, s (-1–1: forward, right); held: run (a breath, at a scope), duck, ads, fire, reload; pressed now: trig, jump,
    // roll, melee, arm (0, 1 or 'next': a gun off the bench) }.
    function rgStep(r, dt, inp) {
        r.t += dt;
        const G = r.gun, die = Math.exp(-(G.settle || 9) * dt); r.kick[0] *= die; r.kick[1] *= die; r.bloom = Math.max(0, r.bloom - 4.5 * dt); r.cool = Math.max(0, r.cool - dt);
        // The bolt is worked with the eye off the scope, once you have seen where the shot went.
        if (r.work && !r.cool) r.work = false;
        r.ads += ((inp.ads && !r.reload && !r.act && !(r.work && r.cool > 0.42 && r.cool < G.gap - 0.16) ? 1 : 0) - r.ads) * Math.min(1, dt * (G.sight || 14));
        if (G.sway) rgBreathe(r, dt, inp.run);
        if (inp.arm !== undefined && r.C.arms) rgTake(r, r.C.arms[inp.arm === 'next' ? (r.C.arms.indexOf(r.arm) + 1) % r.C.arms.length : inp.arm]);
        if (r.phase === 'ready') { const was = Math.ceil(r.count); r.count -= dt; if (r.count <= 0) rgStart(r); else if (Math.ceil(r.count) !== was) rgSay(r, 'count', { n: Math.ceil(r.count) }); return; }
        if (r.phase !== 'run') return;
        r.clock += dt;
        if (r.mode === 'course') rgMove(r, dt, inp);
        if (r.reload) { r.reload = Math.max(0, r.reload - dt); if (!r.reload) { r.ammo = r.gun.mag; rgSay(r, 'loaded'); } }
        else if ((inp.reload && r.ammo < r.gun.mag) || (r.ammo === 0 && r.cool === 0)) rgReload(r);
        for (const t of r.w.targets) {
            if (t.st === 'due' && r.t >= t.at) rgPop(r, t);
            if (t.st === 'up') t.up = Math.min(1, t.up + dt / 0.14);
            else if (t.up > 0) t.up = Math.max(0, t.up - dt / 0.22);
            if (t.slide && t.st === 'up') { const [far, fast] = r.C.glide || [1.05, 1.5], s = far * Math.sin((r.t - t.at) * fast + t.ph); t.x = t.x0 + Math.cos(t.dir) * s; t.y = t.y0 - Math.sin(t.dir) * s; }
        }
        if (r.mode === 'line') rgLine(r, dt); else if (r.mode === 'draw') rgDraw(r);
        if (inp.trig || (inp.fire && r.gun.auto)) rgFire(r);
    }
    function rgReload(r) { r.reload = r.gun.reload; rgSay(r, 'reload', { empty: r.ammo === 0 }); }
    // The other gun off the bench, as you left it.
    function rgTake(r, arm) {
        if (!RG_GUNS[arm] || arm === r.arm || r.phase === 'done') return;
        r.mags[r.arm] = r.ammo; Object.assign(r, { arm, gun: RG_GUNS[arm], ammo: arm in r.mags ? r.mags[arm] : RG_GUNS[arm].mag, reload: 0, ads: 0, cool: 0.4, bloom: 0, work: false, sway: [0, 0] }); rgSay(r, 'arm');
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
        const l = Math.hypot(inp.f || 0, inp.s || 0) || 1, f = (inp.f || 0) / l, s = (inp.s || 0) / l, on = !!(inp.f || inp.s), up = r.z > 0 || r.vz > 0, c = Math.cos(r.yaw), n = Math.sin(r.yaw), way = on ? [n * f + c * s, c * f - n * s] : [n, c];
        if (inp.jump) r.leap = r.t + 0.13;    // a press a moment early counts
        if (!r.act || r.act.k === 'blow') {
            // Space: over what is low and ahead of you, else a jump; a jump that meets something low goes over it too.
            const go = r.leap > r.t, over = (go || (up && on)) && (!on || f > 0.5) ? rgOver(r, way, go ? 0.65 + 0.11 * Math.hypot(r.vx, r.vy) : 0.45) : null;
            if (over) { r.act = over; r.leap = 0; rgSay(r, 'vault', { on: over.on }); }
            else if (go && !up) { r.vz = RG_LEAP; r.leap = 0; rgSay(r, 'jump'); }
            else if (inp.roll && !up && r.t >= r.rest) { r.act = { k: 'roll', t: 0, T: RG_ROLL[0], way, side: on ? s : 0, ahead: on ? f : 1 }; rgSay(r, 'roll'); }
            else if (inp.melee && !r.act && r.t >= r.spent) { r.act = { k: 'blow', t: 0, T: RG_BLOW[0] }; r.spent = r.t + RG_BLOW[0] + RG_BLOW[3]; rgSay(r, 'swing'); }
        }
        // Crouched for as long as you hold it: slower, steadier, no running. A jump or a vault gets you up.
        const A = r.act, q = A ? Math.min(1, (A.t += dt) / A.T) : 0, low = !!inp.duck && !up && !r.vz && !(A && A.k === 'vault'), sprint = inp.run && f > 0.5 && !inp.ads && !low && !(A && A.k === 'roll');
        if (low !== r.low) { r.low = low; if (!A && !up && !r.vz) rgSay(r, 'duck'); }
        r.duck += ((low ? 1 : 0) - r.duck) * Math.min(1, dt * 13);
        if (A && A.k === 'vault') {
            [r.x, r.y] = [0, 1].map(i => A.from[i] + (A.to[i] - A.from[i]) * q); r.z = A.z * (1 - q) * (1 - q) + A.lift * Math.sin(Math.PI * q);
            [r.vx, r.vy] = [0, 1].map(i => (A.to[i] - A.from[i]) / A.T); r.vz = 0;
        } else {
            const v = (sprint ? 5.8 : 3.7) * (1 - 0.42 * r.ads) * (1 - 0.5 * r.duck), k = Math.min(1, dt * (up ? 2 : 11));
            if (A && A.k === 'roll') { const w = RG_ROLL[1] * (1 - 0.6 * q); r.vx = A.way[0] * w; r.vy = A.way[1] * w; } else { r.vx += ((on ? way[0] * v : 0) - r.vx) * k; r.vy += ((on ? way[1] * v : 0) - r.vy) * k; }
            rgSlide(r, r.vx * dt, r.vy * dt);
            if (up || r.vz > 0) { r.z += (r.vz - RG_FALL * dt / 2) * dt; r.vz -= RG_FALL * dt; if (r.z <= 0 && r.vz <= 0) { rgSay(r, 'land', { v: -r.vz }); r.z = r.vz = 0; } }
            else if (!A || A.k === 'blow') { const was = Math.floor(r.walked / 0.85); r.walked += Math.hypot(r.vx, r.vy) * dt; if (Math.floor(r.walked / 0.85) !== was) rgSay(r, 'step', { run: sprint, low }); }
        }
        r.sprint = sprint;
        if (A && A.k === 'blow' && !A.fell && A.t >= RG_BLOW[1]) { A.fell = true; rgBlow(r); }
        if (A && q === 1) { r.act = null; if (A.k === 'vault') { r.z = 0; rgSay(r, 'land', { v: 2 }); } else if (A.k === 'roll') r.rest = r.t + 0.35; }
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
                const px = Math.max(b.x0, Math.min(b.x1, r.x)), py = Math.max(b.y0, Math.min(b.y1, r.y)), ex = r.x - px, ey = r.y - py, d = Math.hypot(ex, ey); near = Math.min(near, d);
                if (d < RG_BODY && d > 1e-6 && i < 2) { r.x = px + ex / d * RG_BODY; r.y = py + ey / d * RG_BODY; }
            } }
            if (near < RG_BODY - 0.004) { r.x = x; r.y = y; }
        }
    }
    // How high your eyes are: down behind a low wall in a crouch, to the floor and back in a roll.
    const rgEye = r => RG_EYE + r.z - Math.max(RG_DUCK * r.duck, r.act && r.act.k === 'roll' ? 1.15 * Math.pow(Math.max(0, Math.sin(Math.PI * r.act.t / r.act.T)), 0.8) : 0);
    // Over a low wall, a barrel, a crate: where you come down, if it is near and in the way and there is room behind it.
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
        const n = [Math.sin(r.yaw), Math.cos(r.yaw)]; let hit = null, near = RG_BLOW[2];
        for (const t of r.w.targets) { const x = t.x - r.x, y = t.y - r.y, d = Math.hypot(x, y) || 1e-6; if (t.st === 'up' && t.up >= 0.5 && d < near && x * n[0] + y * n[1] > 0.6 * d && rgCast(r.w, [r.x, r.y, 1.25], [x / d, y / d, 0]).d > d - 0.05) { hit = t; near = d; } }
        if (hit) { const p = [hit.x, hit.y, hit.z + 0.55]; r.struck++; rgSay(r, 'blow', { p, on: 'target' }); rgKnock(r, hit, p, 1, [p, 1, true]); return; }
        // Where you look, if that is near enough; else what stands low before you.
        const o = [r.x, r.y, rgEye(r)], at = (o, d) => { const w = rgCast(r.w, o, d); return Object.assign(w, { p: o.map((v, i) => v + d[i] * w.d) }); }; let w = at(o, rgDir(r.yaw, r.pitch)); if (w.d > 1.3) w = at([r.x, r.y, 0.8], [n[0], n[1], 0]);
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
    const rgSpread = r => (r.gun.spread + 1.5 * Math.min(1, Math.hypot(r.vx, r.vy) / 5.8) + (r.z > 0 ? 2 : 0) + r.bloom) * (1 - (1 - (r.gun.tight || 0.2)) * (r.gun.sway ? rgLens(r) : r.ads)) * (1 - 0.3 * r.duck);
    // Along a line of sight: the nearest standing board before the first solid. { far, hit, zone, wall }
    function rgTrace(r, o, d) {
        const wall = rgCast(r.w, o, d); let hit = null, zone = 0, far = wall.d;
        for (const t of r.w.targets) {
            if (t.st !== 'up' || t.up < 0.5) continue;
            const nx = Math.sin(t.dir), ny = Math.cos(t.dir), k = d[0] * nx + d[1] * ny;
            if (Math.abs(k) < 1e-6) continue;
            const s = ((t.x - o[0]) * nx + (t.y - o[1]) * ny) / k;
            if (s <= 0 || s >= far) continue;
            const z = rgZone((o[0] + d[0] * s - t.x) * ny - (o[1] + d[1] * s - t.y) * nx, o[2] + d[2] * s - t.z);
            if (z) { hit = t; zone = z; far = s; }
        }
        return { far, hit, zone, wall };
    }
    // A shot: where the aim is, plus the scatter; the first thing on its way. Answers what it hit.
    function rgFire(r) {
        if (r.phase !== 'run' || r.cool > 0 || r.reload || r.act) return null;
        if (r.mode === 'draw' && r.draw !== 'go') { rgFalse(r); return null; }
        if (r.ammo <= 0) return null;
        const G = r.gun; r.ammo--; r.cool = G.gap; r.shots++; if (G.bolt) { r.work = r.ammo > 0; if (!r.work) r.cool = 0.35; }
        const sc = rgSpread(r) * Math.PI / 180, a = r.rnd() * 6.2832, q = Math.sqrt(r.rnd()) * sc;
        const o = [r.x, r.y, rgEye(r)], d = rgDir(r.yaw + r.kick[1] + r.sway[0] + Math.cos(a) * q, r.pitch + r.kick[0] + r.sway[1] + Math.sin(a) * q), { far, hit, zone, wall } = rgTrace(r, o, d);
        r.kick[0] += G.kick * (1 - 0.35 * r.ads) * Math.PI / 180; r.kick[1] += G.kick * 0.35 * (r.rnd() * 2 - 1) * Math.PI / 180; r.bloom = Math.min(2.4, r.bloom + G.bloom);
        const p = [0, 1, 2].map(i => o[i] + d[i] * far);
        rgSay(r, 'shot', { p, n: hit ? [Math.sin(hit.dir), Math.cos(hit.dir), 0] : wall.n, kind: hit ? 'target' : wall.kind, d: far });
        if (!hit) { r.streak = 0; return { p, kind: wall.kind }; }
        rgKnock(r, hit, p, zone, [p, zone]);
        if (hit.no) return { p, t: hit };
        if (r.mode === 'draw') rgDrawn(r);
        return { p, t: hit, head: zone === 2 };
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
            const t = { id: r.next, zone: 0, x, y, x0: x, y0: y, dir: Math.PI, z: r.rnd() < 0.3 ? 0.25 : 0.55, ph: 6 * r.rnd(), slide: k > C.slide[0] && r.rnd() < C.slide[1], no: r.clock > 6 && r.rnd() < 0.15 };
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
    // A result's medal: 3 gold, 2 silver, 1 bronze, 0. v: ms, or the line's points.
    function rgMedal(id, v) { const i = v > 0 ? rgCard(id).par.findIndex(p => (rgPts(id) ? v >= p : (id === 'draw' ? v : v / 1000) <= p)) : -1; return i < 0 ? 0 : 3 - i; }
    // { value (what the board ranks), low (less is better), medal 0–3, lines [[label, text]] }. A course: the clock, less heads, plus what was left or hit wrongly.
    function rgResult(r) {
        const acc = r.shots ? Math.round(100 * (r.hits + r.nos - r.struck) / r.shots) : 0, s = v => v.toFixed(2) + ' s';
        if (r.mode === 'line') return { value: r.score, low: false, medal: rgMedal(r.id, r.score), acc, lines: [['Hits', String(r.hits)], ['Heads', String(r.heads)], r.C.arms ? ['Longest hit', Math.round(r.long || 0) + ' m'] : ['Best streak', String(r.best)]].concat(r.nos ? [['Blue ones hit', String(r.nos)]] : []) };
        if (r.mode === 'draw') { const avg = r.times.length ? Math.round(r.times.reduce((a, b) => a + b, 0) / r.times.length) : 0; return { value: r.fail ? 0 : avg, low: true, fail: !!r.fail, medal: r.fail ? 0 : rgMedal('draw', avg), acc, lines: (r.times.length ? [['Draws', r.times.join(' · ')]] : []).concat([['False starts', r.fs + ' of ' + RG_FALSE]]) }; }
        const left = r.w.targets.filter(t => !t.no && t.st !== 'hit').length, time = Math.max(1, r.clock - RG_HEAD * r.heads + RG_MISS * left + RG_NO * r.nos);
        return { value: Math.round(time * 1000), low: true, medal: rgMedal(r.id, Math.round(time * 1000)), acc, left, lines: [['Clock', s(r.clock)]].concat([[r.heads, r.heads === 1 ? ' head' : ' heads', '−', RG_HEAD], [left, ' left standing', '+', RG_MISS], [r.nos, r.nos === 1 ? ' blue one hit' : ' blue ones hit', '+', RG_NO]].filter(l => l[0]).map(l => [l[0] + l[1], l[2] + s(l[0] * l[3])])) };
    }
