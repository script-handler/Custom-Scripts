    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE RULES (no DOM, no drawing)
    // ═══════════════════════════════════════════════════════════════════
    // Three ways to shoot, after GTA VI's ranges: a course run against the clock, a firing line for points, a quick draw.
    // Metres and seconds; x right, y forward, z up. rgNew starts a run, rgStep moves it on, rgFire shoots; what happens is
    // told in run.ev, for the picture, the sound and the HUD.
    const RG_EYE = 1.62, RG_BODY = 0.3, RG_WALL = 2.8, RG_LOW = 1.05, RG_ROOF = 6;
    // gap: s between shots; kick: degrees a shot lifts the aim; spread, bloom: degrees of scatter, at rest and added by a shot.
    const RG_GUNS = {
        pistol: { name: 'Pistol', mag: 15, gap: 0.13, reload: 1.25, auto: false, kick: 1.15, spread: 0.22, bloom: 0.55 },
        smg:    { name: 'SMG', mag: 30, gap: 0.08, reload: 1.7, auto: true, kick: 0.5, spread: 0.4, bloom: 0.3 }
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
    const RG_LINE = { name: 'Firing Line', gun: 'pistol', secs: 60, par: [3200, 1900, 900] }, RG_DRAW = { name: 'Quick Draw', gun: 'pistol', rounds: 5, par: [520, 650, 850] };
    const RG_HALL = ['###############'].concat(Array(27).fill('#.............#'), ['#------.------#', '#.............#', '#......S......#', '#.............#', '###############']);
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
    // mode: 'course' (id says which), 'line' or 'draw'.
    function rgNew(mode, id, rnd) {
        const C = mode === 'course' ? RG_COURSES[id] : mode === 'line' ? RG_LINE : RG_DRAW, w = rgWorld(C.map || RG_HALL), gun = RG_GUNS[C.gun];
        return { mode, id: mode === 'course' ? id : mode, C, w, gun, rnd: rnd || Math.random, phase: 'ready', count: 3, t: 0, clock: 0, x: w.start[0], y: w.start[1], vx: 0, vy: 0, yaw: 0, pitch: 0, walked: 0, ads: 0,
            ammo: gun.mag, reload: 0, cool: 0, kick: [0, 0], bloom: 0, held: false, shots: 0, hits: 0, heads: 0, nos: 0, streak: 0, best: 0, score: 0, called: {}, over: false, ev: [], next: 0,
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
    // On by dt. inp: { f, s (-1–1: forward, right), run, ads, fire (held), trig (pressed now), reload }.
    function rgStep(r, dt, inp) {
        r.t += dt;
        r.kick[0] *= Math.exp(-9 * dt); r.kick[1] *= Math.exp(-9 * dt); r.bloom = Math.max(0, r.bloom - 4.5 * dt); r.cool = Math.max(0, r.cool - dt);
        r.ads += ((inp.ads && !r.reload ? 1 : 0) - r.ads) * Math.min(1, dt * 14);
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
            if (t.slide && t.st === 'up') { const s = 1.05 * Math.sin((r.t - t.at) * 1.5 + t.ph); t.x = t.x0 + Math.cos(t.dir) * s; t.y = t.y0 - Math.sin(t.dir) * s; }
        }
        if (r.mode === 'line') rgLine(r, dt); else if (r.mode === 'draw') rgDraw(r);
        if (inp.trig || (inp.fire && r.gun.auto)) rgFire(r);
    }
    function rgReload(r) { r.reload = r.gun.reload; rgSay(r, 'reload', { empty: r.ammo === 0 }); }
    // On foot: quick to start and stop, slower aiming, faster running forward; walls and boxes push back.
    function rgMove(r, dt, inp) {
        const l = Math.hypot(inp.f || 0, inp.s || 0) || 1, f = (inp.f || 0) / l, s = (inp.s || 0) / l, on = !!(inp.f || inp.s), sprint = inp.run && f > 0.5 && !inp.ads;
        const v = (sprint ? 5.8 : 3.7) * (1 - 0.42 * r.ads), c = Math.cos(r.yaw), n = Math.sin(r.yaw), k = Math.min(1, dt * 11);
        r.vx += ((on ? (n * f + c * s) * v : 0) - r.vx) * k; r.vy += ((on ? (c * f - n * s) * v : 0) - r.vy) * k; r.sprint = sprint;
        r.x += r.vx * dt; r.y += r.vy * dt;
        for (let i = 0; i < 2; i++) for (const b of r.w.solids) {
            const px = Math.max(b.x0, Math.min(b.x1, r.x)), py = Math.max(b.y0, Math.min(b.y1, r.y)), dx = r.x - px, dy = r.y - py, d = Math.hypot(dx, dy);
            if (d >= RG_BODY) continue;
            if (d > 1e-6) { r.x = px + dx / d * RG_BODY; r.y = py + dy / d * RG_BODY; } else r.y = b.y0 - RG_BODY;
        }
        const was = Math.floor(r.walked / 0.85); r.walked += Math.hypot(r.vx, r.vy) * dt;
        if (Math.floor(r.walked / 0.85) !== was) rgSay(r, 'step', { run: sprint });
        const cx = Math.floor(r.x), cy = Math.floor(r.y), z = RG_CALL.indexOf(r.w.at(cx, cy));
        if (z >= 0) rgCallUp(r, z);
        if (r.w.at(cx, cy) === 'F') rgEnd(r);
    }
    // A shot: where the aim is, plus the scatter; the first thing on its way. Answers what it hit.
    function rgFire(r) {
        if (r.phase !== 'run' || r.cool > 0 || r.reload) return null;
        if (r.mode === 'draw' && r.draw !== 'go') { rgFalse(r); return null; }
        if (r.ammo <= 0) return null;
        r.ammo--; r.cool = r.gun.gap; r.shots++;
        const G = r.gun, move = Math.min(1, Math.hypot(r.vx, r.vy) / 5.8), sc = (G.spread + 1.5 * move + r.bloom) * (1 - 0.8 * r.ads) * Math.PI / 180, a = r.rnd() * 6.2832, q = Math.sqrt(r.rnd()) * sc;
        const o = [r.x, r.y, RG_EYE], d = rgDir(r.yaw + r.kick[1] + Math.cos(a) * q, r.pitch + r.kick[0] + Math.sin(a) * q), wall = rgCast(r.w, o, d);
        r.kick[0] += G.kick * (1 - 0.35 * r.ads) * Math.PI / 180; r.kick[1] += G.kick * 0.35 * (r.rnd() * 2 - 1) * Math.PI / 180; r.bloom = Math.min(2.4, r.bloom + G.bloom);
        let hit = null, zone = 0, far = wall.d;
        for (const t of r.w.targets) {
            if (t.st !== 'up' || t.up < 0.5) continue;
            const nx = Math.sin(t.dir), ny = Math.cos(t.dir), k = d[0] * nx + d[1] * ny;
            if (Math.abs(k) < 1e-6) continue;
            const s = ((t.x - o[0]) * nx + (t.y - o[1]) * ny) / k;
            if (s <= 0 || s >= far) continue;
            const z = rgZone((o[0] + d[0] * s - t.x) * ny - (o[1] + d[1] * s - t.y) * nx, o[2] + d[2] * s - t.z);
            if (z) { hit = t; zone = z; far = s; }
        }
        const p = [0, 1, 2].map(i => o[i] + d[i] * far);
        rgSay(r, 'shot', { p, n: hit ? [Math.sin(hit.dir), Math.cos(hit.dir), 0] : wall.n, kind: hit ? 'target' : wall.kind, d: far });
        if (!hit) { r.streak = 0; return { p, kind: wall.kind }; }
        hit.st = 'hit'; hit.at = r.t; hit.mark = [p, zone];
        if (hit.no) { r.nos++; r.streak = 0; if (r.mode === 'line') r.score = Math.max(0, r.score - 50); rgSay(r, 'no', { t: hit, p }); return { p, t: hit }; }
        r.hits++; r.streak++; r.best = Math.max(r.best, r.streak); if (zone === 2) r.heads++;
        if (r.mode === 'line') { const pts = Math.round((zone === 2 ? 20 : 10) * (1 + (hit.y - r.y) / 25) * rgMult(r.streak)); r.score += pts; rgSay(r, 'hit', { t: hit, p, head: zone === 2, pts }); }
        else rgSay(r, 'hit', { t: hit, p, head: zone === 2 });
        if (r.mode === 'draw') rgDrawn(r);
        return { p, t: hit, head: zone === 2 };
    }
    const rgMult = s => Math.min(3, 1 + Math.floor(s / 5) * 0.5);

    // ── The firing line: a minute of boards in the lanes, more at once and for less long ──
    function rgLine(r, dt) {
        const left = r.C.secs - r.clock;
        if (left <= 0) { rgEnd(r); return; }
        if (Math.ceil(left) <= 5 && Math.ceil(left) !== Math.ceil(left + dt)) rgSay(r, 'tick', { n: Math.ceil(left) });
        const k = r.clock / r.C.secs, life = 2.7 - 1.1 * k, all = r.w.targets;
        all.forEach(t => { if (t.st === 'up' && r.t - t.at > life) { t.st = 'gone'; if (!t.no) { r.streak = 0; rgSay(r, 'gone', { t }); } } });
        r.w.targets = all.filter(t => t.st === 'up' || t.up > 0);
        if (r.t < r.next || r.w.targets.filter(t => t.st === 'up').length >= 2 + Math.floor(k * 2.99)) return;
        for (let i = 0; i < 20; i++) {
            const x = 3.5 + 2 * Math.floor(r.rnd() * 5), y = r.y + [7, 9, 12, 16, 21][Math.floor(r.rnd() * 5)];
            if (r.w.targets.some(t => Math.abs(t.x0 - x) < 1.2)) continue;
            const t = { id: r.next, zone: 0, x, y, x0: x, y0: y, dir: Math.PI, z: r.rnd() < 0.3 ? 0.25 : 0.55, ph: 6 * r.rnd(), slide: k > 0.35 && r.rnd() < 0.35, no: r.clock > 6 && r.rnd() < 0.15 };
            r.w.targets.push(t); rgPop(r, t); break;
        }
        r.next = r.t + 0.28 + 0.3 * r.rnd();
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
    function rgMedal(id, v) { const C = id === 'line' ? RG_LINE : id === 'draw' ? RG_DRAW : RG_COURSES[id], i = v > 0 ? C.par.findIndex(p => (id === 'line' ? v >= p : (id === 'draw' ? v : v / 1000) <= p)) : -1; return i < 0 ? 0 : 3 - i; }
    // { value (what the board ranks), low (less is better), medal 0–3, lines [[label, text]] }. A course: the clock, less heads, plus what was left or hit wrongly.
    function rgResult(r) {
        const acc = r.shots ? Math.round(100 * (r.hits + r.nos) / r.shots) : 0, s = v => v.toFixed(2) + ' s';
        if (r.mode === 'line') return { value: r.score, low: false, medal: rgMedal('line', r.score), acc, lines: [['Hits', String(r.hits)], ['Heads', String(r.heads)], ['Best streak', String(r.best)]].concat(r.nos ? [['Blue ones hit', String(r.nos)]] : []) };
        if (r.mode === 'draw') { const avg = r.times.length ? Math.round(r.times.reduce((a, b) => a + b, 0) / r.times.length) : 0; return { value: r.fail ? 0 : avg, low: true, fail: !!r.fail, medal: r.fail ? 0 : rgMedal('draw', avg), acc, lines: (r.times.length ? [['Draws', r.times.join(' · ')]] : []).concat([['False starts', r.fs + ' of ' + RG_FALSE]]) }; }
        const left = r.w.targets.filter(t => !t.no && t.st !== 'hit').length, time = Math.max(1, r.clock - RG_HEAD * r.heads + RG_MISS * left + RG_NO * r.nos);
        return { value: Math.round(time * 1000), low: true, medal: rgMedal(r.id, Math.round(time * 1000)), acc, left, lines: [['Clock', s(r.clock)]].concat([[r.heads, r.heads === 1 ? ' head' : ' heads', '−', RG_HEAD], [left, ' left standing', '+', RG_MISS], [r.nos, r.nos === 1 ? ' blue one hit' : ' blue ones hit', '+', RG_NO]].filter(l => l[0]).map(l => [l[0] + l[1], l[2] + s(l[0] * l[3])])) };
    }
