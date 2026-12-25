// ATC game file · pool · fit 8df9ddf2 · made by tools/games.js from pool-dev/: edit there, not here.
// The widget (AttendanceTimeCheckerPlus.js) fetches this when the game's panel opens and runs it inside its own scope: what the game asks
// of the widget it calls by its plain name; what the widget may call is the answer at the end.
(() => {
    'use strict';

    // ═══════════════════════════════════════════════════════════════════
    // GAME KIT — the few small things pool and the shooting range both build on
    // ═══════════════════════════════════════════════════════════════════
    // Each game's file (ATCPool.js, ATCRange.js) begins with its own copy. Pure.

    // mulberry32, so a seed replays a frame. The physics never draws from it; racks and the CPU do.
    function ppRandom(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    const pcSub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    const pcDot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const pcCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const pcNorm = p => { const l = Math.hypot(p[0], p[1], p[2]) || 1; return [p[0] / l, p[1] / l, p[2] / l]; };
    const pcEase = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
    const pgUnit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

    function pgRgb(hex, k) {
        const n = parseInt(hex.slice(1), 16);
        const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.min(255, Math.round(v * k)));
        return 'rgb(' + c.join(', ') + ')';
    }
    function pgRgba(hex, a) {
        const n = parseInt(hex.slice(1), 16);
        return 'rgba(' + ((n >> 16) & 255) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255) + ', ' + a + ')';
    }

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — PHYSICS (v2)
    // ═══════════════════════════════════════════════════════════════════
    // Pure and deterministic (no DOM, canvas or Math.random), so the CPU can
    // clone a world and run the real physics, and tests replay shots exactly.
    // World frame: x right, y up, z up, table units; the playfield is
    // 1000 × 500 centred on the origin, R = 14. The renderer flips y.
    // Each motion state has a closed form, so balls advance exactly:
    //   sliding   contact slips; friction slows v and drives ω toward natural roll
    //   rolling   no slip; constant rolling-resistance deceleration
    //   spinning  v = 0, only ω_z (English) left, decaying
    // Collisions are found by time of impact per sub-step and resolved one
    // at a time, so nothing tunnels or overlaps.

    const PP_DEFAULTS = {
        // Geometry, table units
        halfLength: 500,          // playfield half-length to the cushion noses
        halfWidth: 250,
        ballR: 14,
        railWidth: 48,            // cushion + rail, for the off-table fail-safe
        // Pockets, built from the mouth back (the user, 2026-11-27: real pockets): the hole on the pocket's outward line,
        // holeW balls wide, its front edge shelf·R behind the mouth; each jaw runs from its nose tangent onto the hole.
        // A ball drops once its centre is inside the hole.
        cushionWidth: 12,         // nose line to rail line
        cornerNose: 36,           // nose end, from the corner along each cushion (mouth 36·√2; 39 before: tighter, the user, 2026-11-27)
        sideNose: 32,             // nose end, either side of the side pocket's centre (mouth 64; 68 before)
        cornerHoleW: 1.7, cornerShelf: 0.25,     // tuned on pocket-probe.js: takes balls as the old hole did
        sideHoleW: 1.8, sideShelf: -0.9,
        // Cloth and collisions
        gravity: 3862,            // 9.81 m/s² in table units (1 u = 2.54 mm)
        muSlide: 0.2,             // ball–cloth sliding friction
        muRoll: 0.016,            // rolling resistance, tuned for feel (real cloth ~0.01)
        muSpin: 0.044,            // ω_z decay
        ballE: 0.95,              // ball–ball restitution
        muBall: 0.05,             // ball–ball friction: throw
        cushionE: 0.8,            // ball–cushion restitution
        muCushion: 0.3,           // effective: includes the cloth friction under the ball during the impact
        noseRise: 0.27,           // cushion contact height above the ball centre, in R
        squirt: 0.035,            // cue-ball deflection, radians per unit of side offset
        maxTip: 0.6,              // miscue radius, in R
        maxSpeed: 3200,           // break speed, u/s (≈ 8 m/s)
        // Integration
        subSteps: 4,
        maxEventsPerSubStep: 256,
    };

    const PP_EPS_V = 1e-3;        // below this a speed is zero, u/s
    const PP_EPS_W = 1e-3;        // below this an angular speed is zero, rad/s
    const PP_EPS_T = 1e-9;        // time-of-impact tolerance, s
    const PP_CONTACT = 1e-3;      // contact tolerance, table units

    // ── Table geometry ────────────────────────────────────────────────
    // Every collider is a one-sided segment (normal onto the playable side) or
    // a point (nose or jaw tip). Jaws end on the pocket's capture circle, which
    // closes the throat: a ball in it either drops or comes back out.
    //
    // A pocket is built from its mouth back, as a real one (the user, 2026-11-27): the hole on the pocket's outward
    // line u (a corner's diagonal, a middle's normal), holeW balls wide, its front edge shelf·R behind the mouth's
    // middle; each jaw is the line touching its nose and the hole, so the throat runs into the hole's sides.
    function ppHole(cfg, kind, sx, sy, mouth) {
        const R = cfg.ballR, corner = kind === 'corner';
        const r = (corner ? cfg.cornerHoleW : cfg.sideHoleW) * R, k = (corner ? cfg.cornerShelf : cfg.sideShelf) * R + r;
        const u = corner ? [sx * Math.SQRT1_2, sy * Math.SQRT1_2] : [0, sy];
        return { kind, x: (mouth[0] + mouth[2]) / 2 + u[0] * k, y: (mouth[1] + mouth[3]) / 2 + u[1] * k, r, sx, sy, u, mouth, jaws: [] };
    }
    // The jaw from a nose (centre cx, cy, radius rc; 0 for a point) onto hole h: the line with the nose on one side and
    // the hole on the other, the one facing the table rather than off it (o). n: its normal onto the playable side;
    // a: where it leaves the nose, b: where it meets the hole. Null when the nose reaches the hole.
    function ppJawLine(cx, cy, rc, h, ox, oy) {
        const vx = h.x - cx, vy = h.y - cy, L = Math.hypot(vx, vy), k = h.r + rc;
        if (L <= k) return null;
        const g = Math.acos(k / L), base = Math.atan2(vy, vx);
        const n = [base + g, base - g].map(t => [Math.cos(t), Math.sin(t)]).reduce((p, q) => (q[0] * ox + q[1] * oy < p[0] * ox + p[1] * oy ? q : p));
        return { n, a: [cx + n[0] * rc, cy + n[1] * rc], b: [h.x - n[0] * h.r, h.y - n[1] * h.r] };
    }

    function ppBuildTable(cfg) {
        if (cfg.pocketStyle === 'rounded') return ppBuildRoundedTable(cfg);
        const HL = cfg.halfLength, HW = cfg.halfWidth;
        const segments = [], points = [], pockets = [];

        const addSeg = (ax, ay, bx, by, nx, ny, kind) => {
            const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
            segments.push({ ax, ay, bx, by, tx: dx / len, ty: dy / len, len, nx, ny, kind });
        };
        const addPoint = (x, y, kind) => points.push({ x, y, kind });

        // A jaw leaves nose point (px, py) and runs onto the hole; (ox, oy) points off the table.
        const addJaw = (px, py, ox, oy, pocket) => {
            const j = ppJawLine(px, py, 0, pocket, ox, oy);
            if (!j) throw new Error('pool table: a nose reaches its pocket; check the pocket settings');
            addSeg(px, py, j.b[0], j.b[1], j.n[0], j.n[1], 'jaw');
            addPoint(j.b[0], j.b[1], 'jawEnd');
            pocket.jaws.push([px, py, j.b[0], j.b[1]]);
        };

        const c = cfg.cornerNose, s = cfg.sideNose;

        // Pocket indices are fixed: TL, top-side, TR, BL, bottom-side, BR (y up: top is +HW).
        const corner = (sx, sy) => ppHole(cfg, 'corner', sx, sy, [sx * (HL - c), sy * HW, sx * HL, sy * (HW - c)]);
        const side = sy => ppHole(cfg, 'side', 0, sy, [-s, sy * HW, s, sy * HW]);
        pockets.push(corner(-1, 1), side(1), corner(1, 1), corner(-1, -1), side(-1), corner(1, -1));

        // Long cushions (top and bottom), two runs each, split by the side pocket.
        [1, -1].forEach(sy => {
            const y = sy * HW, ny = -sy;
            addSeg(-HL + c, y, -s, y, 0, ny, 'cushion');
            addSeg(s, y, HL - c, y, 0, ny, 'cushion');
        });
        [-1, 1].forEach(sx => {
            const x = sx * HL;
            addSeg(x, -HW + c, x, HW - c, -sx, 0, 'cushion');
        });

        pockets.forEach(p => {
            const [ax, ay, bx, by] = p.mouth;
            addPoint(ax, ay, 'nose'); addPoint(bx, by, 'nose');
            if (p.kind === 'corner') {
                addJaw(ax, ay, 0, p.sy, p);                          // the long cushion's
                addJaw(bx, by, p.sx, 0, p);                          // the short cushion's
            } else {
                addJaw(ax, ay, 0, p.sy, p);
                addJaw(bx, by, 0, p.sy, p);
            }
        });

        return {
            halfLength: HL, halfWidth: HW, R: cfg.ballR, segments, points, pockets,
            headX: -HL / 2, footX: HL / 2,             // head string and foot spot
            limitX: HL + cfg.railWidth, limitY: HW + cfg.railWidth,
        };
    }

    // Snooker's table (pocketStyle 'rounded'; only it has arcs): each cushion rounds off in a nose of radius
    // noseRound, and its jaw leaves the round on the line touching it and the hole. The nose is an arc collider (met
    // at R + noseRound, only from the nose line round to the jaw), tangent at both ends so there is no tip.
    function ppBuildRoundedTable(cfg) {
        const HL = cfg.halfLength, HW = cfg.halfWidth, RHO = cfg.noseRound;
        const c = cfg.cornerNose, s = cfg.sideNose;
        const segments = [], pockets = [], arcs = [];
        const addSeg = (ax, ay, bx, by, nx, ny, kind) => {
            const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
            segments.push({ ax, ay, bx, by, tx: dx / len, ty: dy / len, len, nx, ny, kind: kind || 'cushion' });
        };
        const corner = (sx, sy) => Object.assign(ppHole(cfg, 'corner', sx, sy, [sx * (HL - c), sy * HW, sx * HL, sy * (HW - c)]), { cuts: [] });
        const side = sy => Object.assign(ppHole(cfg, 'side', 0, sy, [-s, sy * HW, s, sy * HW]), { cuts: [] });
        pockets.push(corner(-1, 1), side(1), corner(1, 1), corner(-1, -1), side(-1), corner(1, -1));

        // The noses, each stopping one nose radius short of its end.
        [1, -1].forEach(sy => {
            const y = sy * HW;
            addSeg(-HL + c + RHO, y, -s - RHO, y, 0, -sy);
            addSeg(s + RHO, y, HL - c - RHO, y, 0, -sy);
        });
        [-1, 1].forEach(sx => addSeg(sx * HL, -HW + c + RHO, sx * HL, HW - c - RHO, -sx, 0));

        // A cushion end at (ex, ey) on the nose line: (ox, oy) points off the table, (dx, dy)
        // along the cushion toward the pocket.
        const addEnd = (ex, ey, ox, oy, dx, dy, pocket) => {
            const cx = ex - dx * RHO + ox * RHO, cy = ey - dy * RHO + oy * RHO;
            const j = ppJawLine(cx, cy, RHO, pocket, ox, oy);
            if (!j) throw new Error('snooker table: a nose reaches its pocket; check the pocket settings');
            const a0 = Math.atan2(-oy, -ox), a1 = Math.atan2(j.n[1], j.n[0]);
            let sp = a1 - a0;
            sp -= 2 * Math.PI * Math.round(sp / (2 * Math.PI));
            const arc = { cx, cy, r: RHO, mid: a0 + sp / 2, half: Math.abs(sp) / 2, pocket: pockets.indexOf(pocket) };
            arcs.push(arc);
            pocket.cuts.push(arc);
            addSeg(j.a[0], j.a[1], j.b[0], j.b[1], j.n[0], j.n[1], 'jaw');
            pocket.jaws.push(segments[segments.length - 1]);
        };
        pockets.forEach(p => {
            const [ax, ay, bx, by] = p.mouth;
            if (p.kind === 'corner') {
                addEnd(ax, ay, 0, p.sy, p.sx, 0, p);                 // on the long cushion
                addEnd(bx, by, p.sx, 0, 0, p.sy, p);                 // on the short cushion
            } else {
                addEnd(ax, ay, 0, p.sy, 1, 0, p);
                addEnd(bx, by, 0, p.sy, -1, 0, p);
            }
        });

        return {
            halfLength: HL, halfWidth: HW, R: cfg.ballR, segments, points: [], arcs, pockets,
            headX: -HL / 2, footX: HL / 2,
            limitX: HL + cfg.railWidth, limitY: HW + cfg.railWidth,
        };
    }

    // Is (x, y) off the arc's centre in a direction the quarter-round really covers?
    function ppOnArc(a, x, y) {
        let d = Math.atan2(y - a.cy, x - a.cx) - a.mid;
        d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
        return Math.abs(d) <= a.half + 1e-9;
    }

    // ── World ─────────────────────────────────────────────────────────
    function ppCreateWorld(overrides) {
        const cfg = Object.assign({}, PP_DEFAULTS, overrides);
        return { cfg, table: ppBuildTable(cfg), balls: [], t: 0, log: [], escapes: 0 };
    }

    function ppMakeBall(id, x, y) {
        return { id, x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, q: [1, 0, 0, 0], state: 'stationary', pocket: -1 };
    }

    // Deep copy of the moving parts. cfg and the table are shared: they never change mid-shot.
    function ppCloneWorld(w) {
        return {
            cfg: w.cfg, table: w.table, t: w.t, log: [], escapes: w.escapes,
            balls: w.balls.map(b => Object.assign({}, b, { q: b.q.slice() })),
        };
    }

    // 8-ball rack: apex on the foot spot, the 8 mid third row, a solid and a stripe
    // in the back corners; `rng` shuffles the rest and jitters each ball by a hair.
    function ppRack(w, rng) {
        const R = w.cfg.ballR, t = w.table;
        const gap = 0.02;                               // a hair between balls, so contacts are unambiguous
        const d = 2 * R + gap;
        const shuffle = a => {
            for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
            return a;
        };
        const solids = shuffle([1, 2, 3, 4, 5, 6, 7]);
        const stripes = shuffle([9, 10, 11, 12, 13, 14, 15]);
        const ids = new Array(15).fill(0);
        ids[4] = 8;
        if (rng() < 0.5) { ids[10] = solids.pop(); ids[14] = stripes.pop(); }
        else { ids[10] = stripes.pop(); ids[14] = solids.pop(); }
        const rest = shuffle(solids.concat(stripes));
        for (let i = 0; i < 15; i++) if (!ids[i]) ids[i] = rest.pop();

        w.balls = [ppMakeBall(0, t.headX, 0)];
        let i = 0;
        for (let row = 0; row < 5; row++) {
            for (let col = 0; col <= row; col++) {
                // ±0.004 u each way: under a quarter of the gap, so jitter never closes it.
                const jx = (rng() - 0.5) * 0.008, jy = (rng() - 0.5) * 0.008;
                w.balls.push(ppMakeBall(ids[i++], t.footX + row * d * Math.sqrt(3) / 2 + jx, (col - row / 2) * d + jy));
            }
        }
        w.t = 0; w.log = []; w.escapes = 0;
        return w;
    }

    // ── Small vector helpers (3D where spin needs it) ─────────────────
    const ppCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const ppDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

    function ppMoving(b) { return b.state !== 'stationary' && b.state !== 'pocketed' && (b.vx !== 0 || b.vy !== 0); }

    // Contact-point slip against the cloth: u = v + ω × (−R ẑ).
    function ppSlip(b, R) { return [b.vx - R * b.wy, b.vy + R * b.wx]; }

    // Re-derives the motion state from v and ω. Called after every impulse.
    function ppClassify(b, R) {
        if (b.state === 'pocketed') return;
        if (Math.hypot(b.vx, b.vy) < PP_EPS_V) { b.vx = 0; b.vy = 0; }
        const u = ppSlip(b, R);
        if (Math.hypot(u[0], u[1]) > PP_EPS_V) { b.state = 'sliding'; return; }
        if (b.vx !== 0 || b.vy !== 0) {
            b.wx = -b.vy / R; b.wy = b.vx / R;                   // snap exactly onto natural roll
            b.state = 'rolling';
            return;
        }
        b.wx = 0; b.wy = 0;
        b.state = Math.abs(b.wz) > PP_EPS_W ? 'spinning' : 'stationary';
        if (b.state === 'stationary') b.wz = 0;
    }

    // Render-only: turns the orientation quaternion by ω over dt.
    function ppTurn(b, wx, wy, wz, dt) {
        const ang = Math.hypot(wx, wy, wz) * dt;
        if (ang < 1e-12) return;
        const s = Math.sin(ang / 2) / (ang / dt), c = Math.cos(ang / 2);
        const r = [c, wx * s, wy * s, wz * s], q = b.q;
        b.q = [
            r[0] * q[0] - r[1] * q[1] - r[2] * q[2] - r[3] * q[3],
            r[0] * q[1] + r[1] * q[0] + r[2] * q[3] - r[3] * q[2],
            r[0] * q[2] - r[1] * q[3] + r[2] * q[0] + r[3] * q[1],
            r[0] * q[3] + r[1] * q[2] - r[2] * q[1] + r[3] * q[0],
        ];
        const n = Math.hypot(b.q[0], b.q[1], b.q[2], b.q[3]);
        b.q = b.q.map(x => x / n);
    }

    // ω_z decays on its own in every state.
    function ppSpinDecay(b, cfg, dt) {
        if (!b.wz) return;
        const k = 5 * cfg.muSpin * cfg.gravity / (2 * cfg.ballR) * dt;
        b.wz = Math.abs(b.wz) <= k ? 0 : b.wz - Math.sign(b.wz) * k;
    }

    // Exact motion of one ball over dt, through any state changes on the way.
    function ppAdvanceBall(b, cfg, dt) {
        const R = cfg.ballR, g = cfg.gravity;
        let rem = dt, guard = 0;
        while (rem > 0 && guard++ < 8) {
            if (b.state === 'pocketed' || b.state === 'stationary') return;
            if (b.state === 'spinning') {
                ppTurn(b, 0, 0, b.wz, rem);
                ppSpinDecay(b, cfg, rem);
                if (!b.wz) b.state = 'stationary';
                return;
            }
            if (b.state === 'rolling') {
                const sp = Math.hypot(b.vx, b.vy), a = cfg.muRoll * g;
                if (sp === 0) { ppClassify(b, R); continue; }       // no direction to roll in
                const ux = b.vx / sp, uy = b.vy / sp;
                const tStop = sp / a, h = Math.min(rem, tStop);
                const sp2 = h === tStop ? 0 : sp - a * h;
                const dist = sp * h - 0.5 * a * h * h;
                const wz0 = b.wz;
                b.x += ux * dist; b.y += uy * dist;
                ppTurn(b, -(uy * (sp + sp2) / 2) / R, (ux * (sp + sp2) / 2) / R, wz0, h);
                ppSpinDecay(b, cfg, h);
                b.vx = ux * sp2; b.vy = uy * sp2;
                b.wx = -b.vy / R; b.wy = b.vx / R;
                rem -= h;
                if (h === tStop) { b.vx = 0; b.vy = 0; ppClassify(b, R); }
                continue;
            }
            // sliding
            const u = ppSlip(b, R), us = Math.hypot(u[0], u[1]);
            if (us === 0) { ppClassify(b, R); if (b.state === 'sliding') b.state = 'rolling'; continue; }
            const ux = u[0] / us, uy = u[1] / us;
            const a = cfg.muSlide * g, k = 5 * a / (2 * R);
            const tRoll = 2 * us / (7 * a), h = Math.min(rem, tRoll);
            const wx0 = b.wx, wy0 = b.wy;
            b.x += b.vx * h - 0.5 * a * ux * h * h;
            b.y += b.vy * h - 0.5 * a * uy * h * h;
            b.vx -= a * ux * h; b.vy -= a * uy * h;
            b.wx -= k * uy * h; b.wy += k * ux * h;
            ppTurn(b, (wx0 + b.wx) / 2, (wy0 + b.wy) / 2, b.wz, h);
            ppSpinDecay(b, cfg, h);
            rem -= h;
            if (h === tRoll) {
                // Slip is gone: land on natural roll or rest. Speed is settled first and
                // spin derived from it, so a crawl rounding to zero leaves no fake slip.
                if (Math.hypot(b.vx, b.vy) < PP_EPS_V) { b.vx = 0; b.vy = 0; }
                b.wx = -b.vy / R; b.wy = b.vx / R;
                if (b.vx || b.vy) b.state = 'rolling';
                else if (Math.abs(b.wz) > PP_EPS_W) b.state = 'spinning';
                else { b.state = 'stationary'; b.wz = 0; }
            }
        }
    }

    // ── Time of impact (linear motion over the remaining sub-step) ─────
    // Deceleration over a 4 ms sub-step moves a ball by < 0.01 u, so a straight
    // line is exact enough to find the event; the ball is then advanced exactly.
    function ppToiCircle(px, py, vx, vy, cx, cy, r) {
        const ox = px - cx, oy = py - cy;
        const a = vx * vx + vy * vy;
        if (a < 1e-12) return Infinity;
        const b = 2 * (ox * vx + oy * vy);
        if (b >= 0) return Infinity;                     // not approaching
        const c = ox * ox + oy * oy - r * r;
        if (c <= 0) return 0;                            // already touching and closing
        const disc = b * b - 4 * a * c;
        if (disc < 0) return Infinity;
        return (-b - Math.sqrt(disc)) / (2 * a);
    }

    function ppToiSegment(b, s, R) {
        const vn = b.vx * s.nx + b.vy * s.ny;
        if (vn >= 0) return Infinity;
        const d0 = (b.x - s.ax) * s.nx + (b.y - s.ay) * s.ny - R;
        if (d0 < -R) return Infinity;                    // behind the segment
        const t = d0 <= 0 ? 0 : -d0 / vn;
        const along = (b.x + b.vx * t - s.ax) * s.tx + (b.y + b.vy * t - s.ay) * s.ty;
        return along >= 0 && along <= s.len ? t : Infinity;
    }

    // ── Collision response ────────────────────────────────────────────
    // Unit mass throughout; I = (2/5) R².
    function ppResolveBalls(A, B, cfg) {
        const R = cfg.ballR, I = 0.4 * R * R;
        let nx = B.x - A.x, ny = B.y - A.y;
        const dist = Math.hypot(nx, ny) || 1;
        nx /= dist; ny /= dist;
        const vrel = (A.vx - B.vx) * nx + (A.vy - B.vy) * ny;
        if (vrel <= 0) return false;
        const jn = (1 + cfg.ballE) / 2 * vrel;
        A.vx -= jn * nx; A.vy -= jn * ny;
        B.vx += jn * nx; B.vy += jn * ny;

        // Throw: friction at the contact point, capped at the impulse that stops the slip.
        const n = [nx, ny, 0];
        const rA = [R * nx, R * ny, 0], rB = [-R * nx, -R * ny, 0];
        const cA = ppCross([A.wx, A.wy, A.wz], rA), cB = ppCross([B.wx, B.wy, B.wz], rB);
        const u = [A.vx + cA[0] - B.vx - cB[0], A.vy + cA[1] - B.vy - cB[1], cA[2] - cB[2]];
        const un = ppDot(u, n);
        const ut = [u[0] - un * nx, u[1] - un * ny, u[2]];
        const uts = Math.hypot(ut[0], ut[1], ut[2]);
        if (uts > 1e-9) {
            const f = Math.min(cfg.muBall * jn, uts / 7);
            const F = [-f * ut[0] / uts, -f * ut[1] / uts, -f * ut[2] / uts];   // on A; B gets −F
            A.vx += F[0]; A.vy += F[1];
            B.vx -= F[0]; B.vy -= F[1];
            const tA = ppCross(rA, F), tB = ppCross(rB, [-F[0], -F[1], -F[2]]);
            A.wx += tA[0] / I; A.wy += tA[1] / I; A.wz += tA[2] / I;
            B.wx += tB[0] / I; B.wy += tB[1] / I; B.wz += tB[2] / I;
        }
        ppClassify(A, R); ppClassify(B, R);
        return true;
    }

    // ── Touching clusters (the break) ──────────────────────────────────
    // Pairwise resolution is right for two balls or a line, but in a tight rack
    // the impulse must fan out through the triangle (pairwise, only the back
    // corners move). So a hit on a touching group simulates the contact: stiff
    // springs over ~0.1 ms, damped to the ball–ball restitution. Only the
    // velocity change is kept (positions snap back); spin and throw stay pairwise.
    const PP_CLUSTER_GAP = 0.5;       // balls closer than this count as touching, table units
    const PP_CONTACT_TIME = 1e-4;     // duration of one ball–ball contact, s
    const PP_CLUSTER_MAX_T = 5e-3;    // give up on the micro-sim after this, s

    function ppCluster(w, A, B) {
        // A table with smaller balls sets its own gap (snooker's scales with R).
        const R2 = 2 * w.cfg.ballR + (w.cfg.clusterGap !== undefined ? w.cfg.clusterGap : PP_CLUSTER_GAP);
        const live = w.balls.filter(b => b.state !== 'pocketed');
        const members = [A, B], seen = new Set([A, B]);
        for (let i = 0; i < members.length; i++) {
            const m = members[i];
            for (const b of live) {
                if (seen.has(b)) continue;
                if ((b.x - m.x) ** 2 + (b.y - m.y) ** 2 <= R2 * R2) { seen.add(b); members.push(b); }
            }
        }
        return members;
    }

    function ppResolveCluster(w, members) {
        const cfg = w.cfg, R = cfg.ballR, n = members.length;
        const meff = 0.5;                                              // two unit masses
        const k = Math.PI * Math.PI * meff / (PP_CONTACT_TIME * PP_CONTACT_TIME);
        const L = Math.log(cfg.ballE);
        const zeta = -L / Math.sqrt(Math.PI * Math.PI + L * L);
        const c = 2 * zeta * Math.sqrt(k * meff);
        const dt = PP_CONTACT_TIME / 30;                               // 30 steps per contact
        const x = members.map(b => b.x), y = members.map(b => b.y);
        const vx = members.map(b => b.vx), vy = members.map(b => b.vy);
        const ke = () => vx.reduce((a, v, i) => a + v * v + vy[i] * vy[i], 0);
        const ke0 = ke();
        const touched = new Set(), order = [];
        let quiet = 0, t = 0, contacted = false;
        const fx = new Float64Array(n), fy = new Float64Array(n);
        while (t < PP_CLUSTER_MAX_T) {
            fx.fill(0); fy.fill(0);
            let any = false;
            for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
                const dx = x[j] - x[i], dy = y[j] - y[i];
                const d2 = dx * dx + dy * dy;
                if (d2 >= 4 * R * R) continue;
                const d = Math.sqrt(d2) || 1e-9, nx = dx / d, ny = dy / d;
                const sep = (vx[j] - vx[i]) * nx + (vy[j] - vy[i]) * ny;   // + when separating
                const f = Math.max(0, k * (2 * R - d) - c * sep);
                fx[i] -= f * nx; fy[i] -= f * ny; fx[j] += f * nx; fy[j] += f * ny;
                any = true;
                const key = i * n + j;
                if (!touched.has(key)) { touched.add(key); order.push([members[i].id, members[j].id]); }
            }
            for (let i = 0; i < n; i++) {
                vx[i] += fx[i] * dt; vy[i] += fy[i] * dt;
                x[i] += vx[i] * dt; y[i] += vy[i] * dt;
            }
            t += dt;
            if (any) { contacted = true; quiet = 0; } else if (contacted && ++quiet > 20) break;
        }
        // Semi-implicit Euler with damping dissipates, but guard the invariant
        // anyway: an impact never adds kinetic energy.
        const ke1 = ke();
        const s = ke1 > ke0 && ke1 > 0 ? Math.sqrt(ke0 / ke1) : 1;
        members.forEach((b, i) => {
            b.vx = vx[i] * s; b.vy = vy[i] * s;
            ppClassify(b, R);
        });
        order.forEach(([a, b]) => w.log.push({ type: 'ball', t: w.t, a, b }));
    }

    // Cushion, jaw or tip; n points into the ball. The nose meets the ball noseRise·R
    // above centre, so friction there couples English and follow/draw into the rebound.
    function ppResolveCushion(b, nx, ny, cfg) {
        const R = cfg.ballR, I = 0.4 * R * R;
        const vn = b.vx * nx + b.vy * ny;
        if (vn >= 0) return false;
        const jn = -(1 + cfg.cushionE) * vn;
        b.vx += jn * nx; b.vy += jn * ny;

        const s = cfg.noseRise, c = Math.sqrt(1 - s * s);
        const r = [-nx * c * R, -ny * c * R, s * R];
        const N = [-r[0] / R, -r[1] / R, -r[2] / R];
        const cw = ppCross([b.wx, b.wy, b.wz], r);
        const u = [b.vx + cw[0], b.vy + cw[1], cw[2]];
        const uN = ppDot(u, N);
        const ut = [u[0] - uN * N[0], u[1] - uN * N[1], u[2] - uN * N[2]];
        const uts = Math.hypot(ut[0], ut[1], ut[2]);
        if (uts > 1e-9) {
            const t = [ut[0] / uts, ut[1] / uts, ut[2] / uts];
            const rt = ppDot(r, t);
            const K = 1 + (R * R - rt * rt) / I;            // inverse effective mass along t
            const f = Math.min(cfg.muCushion * jn, uts / K);
            const F = [-f * t[0], -f * t[1], -f * t[2]];
            b.vx += F[0]; b.vy += F[1];                      // the vertical part is absorbed by the table
            const tq = ppCross(r, F);
            b.wx += tq[0] / I; b.wy += tq[1] / I; b.wz += tq[2] / I;
        }
        ppClassify(b, R);
        return true;
    }

    // ── Cue strike ────────────────────────────────────────────────────
    // shot = { angle (rad, world frame), speed (u/s), tipX, tipY }. tipX is
    // side offset (+ = right of centre from the shooter's view), tipY is
    // height (+ = above centre, 0.4 = natural roll), both in R, clamped to
    // the miscue circle. Right English is ω_z > 0 and squirts the ball left.
    function ppStrike(w, shot) {
        const cfg = w.cfg, R = cfg.ballR;
        const cue = w.balls.find(b => b.id === 0);
        let a = shot.tipX || 0, bt = shot.tipY || 0;
        // A cue's own reach (shot.cap, shot.tipMax) stands in for the table's.
        const m = Math.hypot(a, bt), tm = shot.tipMax || cfg.maxTip;
        if (m > tm) { a *= tm / m; bt *= tm / m; }
        const v0 = Math.max(0, Math.min(shot.cap || cfg.maxSpeed, shot.speed));
        const th = shot.angle + cfg.squirt * a;                 // squirt: away from the English
        const dx = Math.cos(shot.angle), dy = Math.sin(shot.angle);
        const k = 5 * v0 / (2 * R);
        cue.vx = Math.cos(th) * v0; cue.vy = Math.sin(th) * v0;
        cue.wx = -dy * k * bt; cue.wy = dx * k * bt; cue.wz = k * a;
        ppClassify(cue, R);
        w.log.push({ type: 'strike', t: w.t, ball: 0, angle: shot.angle, speed: v0, tipX: a, tipY: bt });
        return cue;
    }

    // ── Stepping ──────────────────────────────────────────────────────
    function ppPocket(w, b, pi) {
        b.state = 'pocketed'; b.pocket = pi;
        b.vx = b.vy = b.wx = b.wy = b.wz = 0;
        w.log.push({ type: 'pocket', t: w.t, ball: b.id, pocket: pi });
    }

    // Inside a capture circle drops. A ball that left the table drops into the nearest
    // pocket and is counted in escapes, so a geometry bug is loud in the tests.
    function ppCheckPockets(w) {
        const t = w.table;
        for (const b of w.balls) {
            if (b.state === 'pocketed') continue;
            let hit = -1;
            for (let i = 0; i < t.pockets.length; i++) {
                const p = t.pockets[i];
                if ((b.x - p.x) ** 2 + (b.y - p.y) ** 2 < p.r * p.r) { hit = i; break; }
            }
            if (hit === -1 && (Math.abs(b.x) > t.limitX || Math.abs(b.y) > t.limitY)) {
                let best = Infinity;
                t.pockets.forEach((p, i) => { const d = Math.hypot(b.x - p.x, b.y - p.y); if (d < best) { best = d; hit = i; } });
                w.escapes++;
            }
            if (hit !== -1) ppPocket(w, b, hit);
        }
    }

    // Earliest event in [0, horizon] among moving balls, or null.
    function ppNextEvent(w, horizon) {
        const R = w.cfg.ballR, t = w.table, balls = w.balls;
        let best = { t: horizon, kind: null };
        for (let i = 0; i < balls.length; i++) {
            const A = balls[i];
            if (A.state === 'pocketed') continue;
            const aMoves = ppMoving(A);
            // Rails, tips and pockets all lie on or beyond the cushion lines: skip
            // them for a ball that cannot get that far within the horizon.
            const reach = R + Math.hypot(A.vx, A.vy) * horizon + 1;
            const nearRail = Math.abs(A.x) > t.halfLength - reach || Math.abs(A.y) > t.halfWidth - reach;
            if (aMoves && nearRail) {
                for (const s of t.segments) {
                    const tt = ppToiSegment(A, s, R);
                    if (tt < best.t) best = { t: tt, kind: 'cushion', a: A, nx: s.nx, ny: s.ny, seg: s };
                }
                for (const p of t.points) {
                    const tt = ppToiCircle(A.x, A.y, A.vx, A.vy, p.x, p.y, R);
                    if (tt < best.t) best = { t: tt, kind: 'point', a: A, p };
                }
                if (t.arcs) for (const arc of t.arcs) {
                    const tt = ppToiCircle(A.x, A.y, A.vx, A.vy, arc.cx, arc.cy, arc.r + R);
                    if (tt < best.t && ppOnArc(arc, A.x + A.vx * tt, A.y + A.vy * tt)) best = { t: tt, kind: 'arc', a: A, arc };
                }
                for (let k = 0; k < t.pockets.length; k++) {
                    const p = t.pockets[k];
                    const tt = ppToiCircle(A.x, A.y, A.vx, A.vy, p.x, p.y, p.r);
                    if (tt < best.t) best = { t: tt, kind: 'pocket', a: A, pocket: k };
                }
            }
            for (let j = i + 1; j < balls.length; j++) {
                const B = balls[j];
                if (B.state === 'pocketed' || (!aMoves && !ppMoving(B))) continue;
                const tt = ppToiCircle(A.x, A.y, A.vx - B.vx, A.vy - B.vy, B.x, B.y, 2 * R);
                if (tt < best.t) best = { t: tt, kind: 'ball', a: A, b: B };
            }
        }
        return best.kind ? best : null;
    }

    function ppAdvanceAll(w, dt) {
        if (dt <= 0) return;
        for (const b of w.balls) ppAdvanceBall(b, w.cfg, dt);
        w.t += dt;
    }

    function ppSubStep(w, h) {
        const cfg = w.cfg, R = cfg.ballR;
        let t = 0, events = 0;
        while (t < h - PP_EPS_T) {
            const ev = ppNextEvent(w, h - t);
            if (!ev || events >= cfg.maxEventsPerSubStep) { ppAdvanceAll(w, h - t); break; }
            ppAdvanceAll(w, ev.t);
            t += ev.t;
            events++;
            const A = ev.a;
            if (A.state === 'pocketed') continue;
            // The linear TOI slightly overshoots a decelerating ball, so a contact
            // counts within PP_CONTACT of touching; beyond that the balls never met.
            if (ev.kind === 'ball') {
                const B = ev.b;
                if (B.state === 'pocketed') continue;
                if (Math.hypot(B.x - A.x, B.y - A.y) <= 2 * R + PP_CONTACT) {
                    const group = ppCluster(w, A, B);
                    if (group.length > 2) ppResolveCluster(w, group);
                    else if (ppResolveBalls(A, B, cfg)) w.log.push({ type: 'ball', t: w.t, a: A.id, b: B.id });
                }
            } else if (ev.kind === 'cushion') {
                const s = ev.seg;
                const d = (A.x - s.ax) * s.nx + (A.y - s.ay) * s.ny;
                if (d <= R + PP_CONTACT && ppResolveCushion(A, s.nx, s.ny, cfg)) {
                    w.log.push({ type: 'cushion', t: w.t, ball: A.id, kind: s.kind });
                }
            } else if (ev.kind === 'point') {
                const p = ev.p;
                const dx = A.x - p.x, dy = A.y - p.y, d = Math.hypot(dx, dy);
                if (d <= R + PP_CONTACT && d > 0 && ppResolveCushion(A, dx / d, dy / d, cfg)) {
                    w.log.push({ type: 'cushion', t: w.t, ball: A.id, kind: p.kind });
                }
            } else if (ev.kind === 'arc') {
                const c = ev.arc;
                const dx = A.x - c.cx, dy = A.y - c.cy, d = Math.hypot(dx, dy);
                if (d <= c.r + R + PP_CONTACT && d > 0 && ppResolveCushion(A, dx / d, dy / d, cfg)) {
                    w.log.push({ type: 'cushion', t: w.t, ball: A.id, kind: 'jaw' });
                }
            } else if (ev.kind === 'pocket') {
                // Resolved here rather than by the distance test: at the exact
                // boundary a float can land a hair outside and stall the loop.
                const p = w.table.pockets[ev.pocket];
                if (Math.hypot(A.x - p.x, A.y - p.y) <= p.r + PP_CONTACT) ppPocket(w, A, ev.pocket);
            }
            ppCheckPockets(w);
        }
        ppSeparate(w);
        ppCheckPockets(w);
    }

    // Linear TOI misses deceleration differences (or an over-spun ball speeding
    // into a rail) by up to ~0.015 u, leaving slight overlaps. This pushes them
    // back to touching and resolves any still closing. Pushing one pair can press
    // into a third, so it repeats; only balls that moved can overlap.
    function ppSeparate(w) {
        const cfg = w.cfg, R = cfg.ballR, D = 2 * R, t = w.table;
        const live = w.balls.filter(b => b.state !== 'pocketed');
        const active = live.map(ppMoving);
        if (!active.some(Boolean)) return;
        for (let pass = 0; pass < 8; pass++) {
            let moved = false;
            for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
                if (!active[i] && !active[j]) continue;
                const A = live[i], B = live[j];
                const dx = B.x - A.x, dy = B.y - A.y;
                if (dx >= D || dx <= -D || dy >= D || dy <= -D) continue;
                const d = Math.hypot(dx, dy);
                if (d >= D - 1e-9 || d === 0) continue;
                const nx = dx / d, ny = dy / d, push = (D - d) / 2;
                A.x -= nx * push; A.y -= ny * push; B.x += nx * push; B.y += ny * push;
                active[i] = active[j] = true;
                moved = true;
                if (ppResolveBalls(A, B, cfg)) w.log.push({ type: 'ball', t: w.t, a: A.id, b: B.id });
            }
            for (let i = 0; i < live.length; i++) {
                if (!active[i]) continue;
                const b = live[i];
                // Cushions only matter within a ball's reach of the rails.
                if (Math.abs(b.x) < t.halfLength - R && Math.abs(b.y) < t.halfWidth - R) continue;
                for (const s of t.segments) {
                    const along = (b.x - s.ax) * s.tx + (b.y - s.ay) * s.ty;
                    if (along < 0 || along > s.len) continue;
                    const d = (b.x - s.ax) * s.nx + (b.y - s.ay) * s.ny;
                    if (d >= R - 1e-9 || d < -R) continue;
                    b.x += s.nx * (R - d); b.y += s.ny * (R - d);
                    moved = true;
                    if (ppResolveCushion(b, s.nx, s.ny, cfg)) w.log.push({ type: 'cushion', t: w.t, ball: b.id, kind: s.kind });
                }
                for (const p of t.points) {
                    const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy);
                    if (d >= R - 1e-9 || d === 0) continue;
                    b.x = p.x + dx / d * R; b.y = p.y + dy / d * R;
                    moved = true;
                    if (ppResolveCushion(b, dx / d, dy / d, cfg)) w.log.push({ type: 'cushion', t: w.t, ball: b.id, kind: p.kind });
                }
                if (t.arcs) for (const arc of t.arcs) {
                    const dx = b.x - arc.cx, dy = b.y - arc.cy, d = Math.hypot(dx, dy), D2 = arc.r + R;
                    if (d >= D2 - 1e-9 || d === 0 || !ppOnArc(arc, b.x, b.y)) continue;
                    b.x = arc.cx + dx / d * D2; b.y = arc.cy + dy / d * D2;
                    moved = true;
                    if (ppResolveCushion(b, dx / d, dy / d, cfg)) w.log.push({ type: 'cushion', t: w.t, ball: b.id, kind: 'jaw' });
                }
            }
            if (!moved) break;
        }
    }

    // One logic frame. The game calls this at 60 Hz with dt = 1/60.
    function ppStep(w, dt) {
        const n = w.cfg.subSteps, h = dt / n;
        for (let i = 0; i < n; i++) ppSubStep(w, h);
    }

    function ppSettled(w) {
        return w.balls.every(b => b.state === 'pocketed' || (b.vx === 0 && b.vy === 0));
    }

    // Runs a shot to rest (or maxT seconds). Returns simulated seconds.
    function ppSimulate(w, maxT) {
        const cap = maxT || 60, t0 = w.t;
        while (!ppSettled(w) && w.t - t0 < cap) ppStep(w, 1 / 60);
        for (const b of w.balls) if (b.state === 'spinning') { b.wz = 0; b.state = 'stationary'; }
        return w.t - t0;
    }

    // Kinetic energy, translational + rotational, unit mass.
    function ppEnergy(w) {
        const I = 0.4 * w.cfg.ballR * w.cfg.ballR;
        let e = 0;
        for (const b of w.balls) {
            if (b.state === 'pocketed') continue;
            e += 0.5 * (b.vx * b.vx + b.vy * b.vy) + 0.5 * I * (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz);
        }
        return e;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — RULES (v2)
    // ═══════════════════════════════════════════════════════════════════
    // WPA 8-ball with Miniclip-style choices:
    //   - the break is from the kitchen, never called; legal if a ball drops or
    //     four object balls reach a rail, else a foul
    //   - the table stays open after the break; an 8 on the break is re-spotted
    //   - on an open table any solid or stripe may be hit first (not the 8);
    //     the first counted pot decides the groups
    //   - the 8 is always called; call-every-shot is optional (pro forces it)
    //   - after any foul the opponent has ball in hand anywhere
    // Pure: the judge reads a settled world and its log and returns a verdict
    // plus the next state; the table helpers at the bottom do the mutating.
    // Seats are 1 and 2.

    const PR_FOUL_TEXT = {
        scratch: 'Scratch',
        noContact: 'No ball hit',
        wrongBall: "Hit opponent's ball first",
        lowest: 'Hit the lowest ball first',
        eightFirst: 'Hit the 8 first',
        notEight: 'Must hit the 8 first',
        noRail: 'No rail after contact',
        illegalBreak: 'Illegal break',
        timeout: 'Out of time',
    };

    const prGroupOf = id => (id >= 1 && id <= 7 ? 'solids' : id >= 9 && id <= 15 ? 'stripes' : null);
    const prOtherGroup = g => (g === 'solids' ? 'stripes' : 'solids');

    // opts: { breaker: 1|2, callEvery: bool }
    function prNewFrame(opts) {
        const o = opts || {};
        const breaker = o.breaker === 2 ? 2 : 1;
        return {
            v: 1, breaker, turn: breaker, isBreak: true,
            groups: { 1: null, 2: null }, callEvery: !!o.callEvery,
            ballInHand: 'kitchen', shots: 0, over: false, winner: 0,
        };
    }

    // The last shot from the physics log: first ball hit, a rail after it, object
    // balls railed (the break count), pots in order. Jaws count as cushion.
    function prSummarize(log) {
        let start = 0;
        for (let i = log.length - 1; i >= 0; i--) if (log[i].type === 'strike') { start = i + 1; break; }
        let first = -1, railAfterFirst = false;
        const railed = new Set(), pots = [];
        for (let i = start; i < log.length; i++) {
            const e = log[i];
            if (e.type === 'ball') {
                if (first === -1 && (e.a === 0 || e.b === 0)) first = e.a === 0 ? e.b : e.a;
            } else if (e.type === 'cushion') {
                if (e.ball !== 0) railed.add(e.ball);
                if (first !== -1) railAfterFirst = true;
            } else if (e.type === 'pocket') {
                pots.push({ ball: e.ball, pocket: e.pocket });
            }
        }
        return { first, railAfterFirst, objectRails: railed.size, pots, scratch: pots.some(p => p.ball === 0) };
    }

    // A seat's position in the frame; `onTable` lists object-ball ids still in play.
    function prStatusFrom(state, seat, onTable) {
        const group = state.groups[seat];
        const left = group ? onTable.filter(id => prGroupOf(id) === group).length : 7;
        const onThe8 = !!group && left === 0;
        return { group, open: !group, left, onThe8, callRequired: !state.isBreak && (state.callEvery || onThe8) };
    }

    function prStatus(state, world, seat) {
        const on = world.balls.filter(b => b.id !== 0 && b.state !== 'pocketed').map(b => b.id);
        return prStatusFrom(state, seat || state.turn, on);
    }

    // `call` is the called pocket index (0–5) or -1/undefined; verdict.next is the state to play on.
    function prJudge(state, world, call) {
        const s = prSummarize(world.log);
        const me = state.turn, them = 3 - me;
        const potted = new Set(s.pots.map(p => p.ball));
        // Everything that was on the table when the shot started.
        const before = world.balls
            .filter(b => b.id !== 0 && (b.state !== 'pocketed' || potted.has(b.id)))
            .map(b => b.id);
        const st = prStatusFrom(state, me, before);
        const group = st.group;
        const called = st.callRequired && Number.isInteger(call) && call >= 0 ? call : -1;

        let foul = null;
        if (s.scratch) foul = 'scratch';
        else if (s.first === -1) foul = state.isBreak ? 'illegalBreak' : 'noContact';
        else if (!state.isBreak) {
            if (st.onThe8) { if (s.first !== 8) foul = 'notEight'; }
            else if (s.first === 8) foul = 'eightFirst';
            else if (group && prGroupOf(s.first) !== group) foul = 'wrongBall';
        }
        const objectPots = s.pots.filter(p => p.ball !== 0);
        if (!foul) {
            if (state.isBreak) { if (!objectPots.length && s.objectRails < 4) foul = 'illegalBreak'; }
            else if (!objectPots.length && !s.railAfterFirst) foul = 'noRail';
        }

        const v = {
            shooter: me, foul, reason: foul, frameOver: false, winner: 0,
            continues: false, nextTurn: them, ballInHand: foul ? 'anywhere' : null,
            respot8: false, assigned: null, counted: [], notice: null,
            callRequired: st.callRequired, call: called, onThe8: st.onThe8,
            wasBreak: state.isBreak, legalBreak: state.isBreak ? foul !== 'illegalBreak' : null,
            summary: s,
        };

        // The 8 decides the frame, except on the break, where it comes back.
        if (potted.has(8) && !state.isBreak) {
            const eight = s.pots.find(p => p.ball === 8);
            let reason;
            if (!st.onThe8) reason = 'eightEarly';
            else if (foul) reason = foul === 'scratch' ? 'eightScratch' : 'eightFoul';
            else if (eight.pocket !== called) reason = 'eightWrongPocket';
            else reason = 'eightPotted';
            v.reason = reason;
            v.frameOver = true;
            v.winner = reason === 'eightPotted' ? me : them;
            v.nextTurn = 0;
            v.ballInHand = null;
            v.next = Object.assign({}, state, {
                groups: Object.assign({}, state.groups), isBreak: false, shots: state.shots + 1,
                ballInHand: null, over: true, winner: v.winner,
            });
            return v;
        }

        const groups = Object.assign({}, state.groups);
        if (state.isBreak) {
            v.respot8 = potted.has(8);
            v.continues = !foul && objectPots.length > 0;
        } else {
            const mine = objectPots.filter(p => p.ball !== 8 && (!group || prGroupOf(p.ball) === group));
            // A foul counts nothing: the balls stay down but earn no turn.
            const counted = foul ? [] : st.callRequired ? mine.filter(p => p.pocket === called) : mine;
            v.counted = counted.map(p => p.ball);
            v.continues = counted.length > 0;
            if (!foul && mine.length && !counted.length) v.notice = 'wrongPocket';
            if (v.continues && !group) {
                const g = prGroupOf(counted[0].ball);
                groups[me] = g; groups[them] = prOtherGroup(g);
                v.assigned = g;
            }
        }
        if (v.respot8 && !foul) v.notice = 'respot8';
        v.nextTurn = v.continues ? me : them;
        v.next = Object.assign({}, state, {
            groups, turn: v.nextTurn, isBreak: false, shots: state.shots + 1,
            ballInHand: v.ballInHand,
        });
        return v;
    }

    // Shot clock ran out: a foul (ball in hand anywhere), except on the break, which passes across.
    function prTimeout(state) {
        const me = state.turn, them = 3 - me;
        const brk = state.isBreak;
        return {
            shooter: me, foul: 'timeout', reason: 'timeout', frameOver: false, winner: 0,
            continues: false, nextTurn: them, ballInHand: brk ? 'kitchen' : 'anywhere',
            respot8: false, assigned: null, counted: [], notice: null,
            callRequired: false, call: -1, onThe8: false, wasBreak: brk, legalBreak: null,
            summary: null,
            next: Object.assign({}, state, { groups: Object.assign({}, state.groups), turn: them, ballInHand: brk ? 'kitchen' : 'anywhere' }),
        };
    }

    // Seat-aware copy for the toast and the frame result. names = { 1, 2 };
    // the name 'You' gets second-person grammar ("You win").
    function prText(v, names) {
        const n = seat => names[seat];
        const you = seat => n(seat) === 'You';
        if (v.frameOver) {
            const who = n(v.shooter);
            const sub = v.reason === 'eightPotted' ? 'Potted the 8 in the called pocket.'
                : v.reason === 'eightEarly' ? who + ' potted the 8 early.'
                : v.reason === 'eightScratch' ? who + ' scratched on the 8.'
                : v.reason === 'eightFoul' ? who + ' potted the 8 on a foul (' + PR_FOUL_TEXT[v.foul].toLowerCase() + ').'
                : who + ' potted the 8 in the wrong pocket.';
            return { kind: 'frame', title: you(v.winner) ? 'You win' : n(v.winner) + ' wins', sub };
        }
        if (v.foul === 'timeout' && v.wasBreak) {
            return { kind: 'foul', title: PR_FOUL_TEXT.timeout, sub: (you(v.nextTurn) ? 'Your break' : n(v.nextTurn) + ' breaks') };
        }
        if (v.foul) {
            return {
                kind: 'foul', title: 'Foul · ' + PR_FOUL_TEXT[v.foul],
                sub: 'Ball in hand to ' + (you(v.nextTurn) ? 'you' : n(v.nextTurn)),
            };
        }
        const shoots = seat => (you(seat) ? 'Your shot' : n(seat) + ' to shoot');
        if (v.notice === 'respot8') return { kind: 'notice', title: 'The 8 is re-spotted', sub: shoots(v.nextTurn) };
        if (v.notice === 'wrongPocket') return { kind: 'notice', title: 'Not in the called pocket', sub: shoots(v.nextTurn) };
        if (v.assigned) {
            return { kind: 'notice', title: (you(v.shooter) ? "You're" : n(v.shooter) + ' is') + ' on ' + v.assigned, sub: shoots(v.nextTurn) };
        }
        return null;
    }

    // ── Table helpers (these do mutate the world) ─────────────────────
    // Why a cue-ball spot is refused, or null: 'outside', 'kitchen' (behind the head
    // string only), 'D' (snooker, lines included) or 'overlap'.
    function prCanPlace(world, x, y, zone) {
        const t = world.table, R = world.cfg.ballR;
        if (!(Math.abs(x) <= t.halfLength - R && Math.abs(y) <= t.halfWidth - R)) return 'outside';
        if (zone === 'kitchen' && x > t.headX) return 'kitchen';
        if (zone === 'D' && !prInD(t, x, y)) return 'D';
        for (const b of world.balls) {
            if (b.id === 0 || b.state === 'pocketed') continue;
            if ((b.x - x) ** 2 + (b.y - y) ** 2 < 4 * R * R) return 'overlap';
        }
        return null;
    }

    // Inside snooker's D (behind baulk, within the half-circle), with float slack on the lines.
    function prInD(t, x, y) {
        const m = t.marks;
        return !!m && x <= m.baulkX + 1e-9 && (x - m.baulkX) ** 2 + y * y <= m.dR * m.dR + 1e-6;
    }

    // The nearest [x, y] the zone allows, so a dragged cue ball slides along the limits instead of
    // crossing them, and rests against another ball instead of in it (other balls are never pushed).
    function prClampZone(world, x, y, zone) {
        const t = world.table, R = world.cfg.ballR;
        const hx = t.halfLength - R, hy = t.halfWidth - R;
        const p = [Math.max(-hx, Math.min(zone === 'kitchen' ? Math.min(hx, t.headX) : hx, x)), Math.max(-hy, Math.min(hy, y))];
        if (zone === 'D' && t.marks) {
            const m = t.marks;
            p[0] = Math.min(p[0], m.baulkX);
            const dx = p[0] - m.baulkX, d = Math.hypot(dx, p[1]);
            if (d > m.dR) { p[0] = m.baulkX + dx / d * m.dR; p[1] = p[1] / d * m.dR; }
        }
        return p;
    }
    function prClampPlace(world, x, y, zone) {
        const want = prClampZone(world, x, y, zone);
        if (prCanPlace(world, want[0], want[1], zone) !== 'overlap') return want;
        const gap = 2 * world.cfg.ballR + 0.05, others = world.balls.filter(b => b.id !== 0 && b.state !== 'pocketed');
        // Out of each ball along the line from its centre, then back into the zone; a few rounds settle a pair.
        let p = want;
        for (let i = 0; i < 8; i++) {
            let moved = false;
            others.forEach(b => {
                const dx = p[0] - b.x, dy = p[1] - b.y, d = Math.hypot(dx, dy);
                if (d >= gap) return;
                const ux = d > 1e-6 ? dx / d : -1, uy = d > 1e-6 ? dy / d : 0;
                p = [b.x + ux * gap, b.y + uy * gap]; moved = true;
            });
            p = prClampZone(world, p[0], p[1], zone);
            if (!moved) break;
        }
        if (prCanPlace(world, p[0], p[1], zone) === null) return p;
        // Wedged (a cluster, a ball on the cushion or the D's line): the nearest free spot touching a ball near it.
        let best = null, bd = Infinity;
        others.forEach(b => {
            if (Math.hypot(b.x - want[0], b.y - want[1]) > 4 * gap) return;
            for (let k = 0; k < 72; k++) {
                const a = k / 72 * Math.PI * 2, q = [b.x + Math.cos(a) * gap, b.y + Math.sin(a) * gap];
                const d = Math.hypot(q[0] - want[0], q[1] - want[1]);
                if (d < bd && prCanPlace(world, q[0], q[1], zone) === null) { best = q; bd = d; }
            }
        });
        return best || want;
    }

    function prPlaceCue(world, x, y) {
        let cue = world.balls.find(b => b.id === 0);
        if (!cue) { cue = ppMakeBall(0, x, y); world.balls.unshift(cue); }
        Object.assign(cue, { x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, state: 'stationary', pocket: -1 });
        return cue;
    }

    // On the foot spot, or as close behind it (toward the foot rail) as room allows, else in front.
    function prSpotBall(world, id) {
        const t = world.table, R = world.cfg.ballR, b = world.balls.find(o => o.id === id);
        const free = x => world.balls.every(o => o === b || o.state === 'pocketed' || (o.x - x) ** 2 + o.y ** 2 >= (2 * R + 0.02) ** 2);
        let x = null;
        for (let cx = t.footX; cx <= t.halfLength - R && x === null; cx += 0.5) if (free(cx)) x = cx;
        for (let cx = t.footX; cx >= -t.halfLength + R && x === null; cx -= 0.5) if (free(cx)) x = cx;
        Object.assign(b, { x: x === null ? t.footX : x, y: 0, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, state: 'stationary', pocket: -1 });
        return b;
    }

    // ═══════════════════════════════════════════════════════════════════
    // SNOOKER — TABLE (v2 engine)
    // ═══════════════════════════════════════════════════════════════════
    // Snooker on pool's physics, cameras and renderer: the table's config, balls,
    // markings and rack, and below them its rules.
    // True scale on the same 1000 × 500 bed (1 u = 3.569 mm): 52.5 mm balls are R 7.36.
    // The design's y points down; ours points up, so yellow sits at y < 0.
    // Ball ids: 0 the cue ball; a colour's id is its value (yellow 2 … black 7); reds are
    // 8 upward (8–22 with 15 reds). No id means what it means in pool.

    const PS_TABLE = {
        game: 'snooker',
        ballR: 7.36,
        // Cushions stop 15.5 u from each corner and 12.5 u either side of a middle pocket (17 and 14.5 before: tighter, the
        // user, 2026-11-27); each
        // end is a nose of radius 6, then a jaw onto the hole (pool-physics.js, ppHole).
        pocketStyle: 'rounded',
        cornerNose: 15.5, sideNose: 12.5, noseRound: 6,
        cornerHoleW: 1.55, cornerShelf: -0.5, sideHoleW: 1.65, sideShelf: -0.9,   // tuned on pocket-probe.js
        // Pool's 8 m/s top speed; snooker cloth's lower rolling resistance (a feel number).
        gravity: 2749,                                  // 9.81 m/s² at 3.569 mm/u
        maxSpeed: 2240,
        muRoll: 0.011,
        clusterGap: 0.26,                               // pool's 0.5, scaled with R
        // Pool's rail and nose heights (a nose at 1.36 R is near real), explicit so wide shots fit the rail.
        railZ: 16, noseZ: 10,
        diamonds: false,
    };

    const PS_RED = 8;                                   // the first red's id
    const PS_COLOURS = [2, 3, 4, 5, 6, 7];              // yellow … black, by value
    const PS_NAMES = { 0: 'cue ball', 2: 'yellow', 3: 'green', 4: 'brown', 5: 'blue', 6: 'pink', 7: 'black' };
    const PS_REDS = [15, 10, 6];                        // the frame lengths offered

    // The baulk line (206.5 u from the baulk cushion), the D's radius, each colour's spot.
    const PS_BAULK_X = -293.5, PS_D_R = 81.8;
    const PS_SPOTS = {
        2: [PS_BAULK_X, -PS_D_R],                       // yellow
        3: [PS_BAULK_X, PS_D_R],                        // green
        4: [PS_BAULK_X, 0],                             // brown
        5: [0, 0],                                      // blue
        6: [250, 0],                                    // pink
        7: [409.2, 0],                                  // black
    };

    const psIsRed = id => id >= PS_RED;
    const psValue = id => (id >= PS_RED ? 1 : PS_COLOURS.indexOf(id) >= 0 ? id : 0);
    const psName = id => (psIsRed(id) ? 'red' : PS_NAMES[id] || '');
    const psRedsOf = n => (PS_REDS.indexOf(n) >= 0 ? n : 15);

    // The markings pgDrawMarks draws, plus the numbers the rules and ball in hand read.
    function psMarks(cfg) {
        const HW = cfg.halfWidth;
        return {
            baulkX: PS_BAULK_X, dR: PS_D_R, spotOf: PS_SPOTS,
            spots: PS_COLOURS.map(id => ({ x: PS_SPOTS[id][0], y: PS_SPOTS[id][1], r: 2 })),
            lines: [[[PS_BAULK_X, -HW], [PS_BAULK_X, HW]]],
            arcs: [{ x: PS_BAULK_X, y: 0, r: PS_D_R, a0: Math.PI / 2, a1: 3 * Math.PI / 2 }],
        };
    }

    function psCreateWorld(overrides) {
        const w = ppCreateWorld(Object.assign({}, PS_TABLE, overrides));
        w.table.marks = psMarks(w.cfg);
        return w;
    }

    // Reds in a pyramid (5, 4 or 3 rows) just behind the pink, colours on their spots, the cue
    // ball in the D. `rng` jitters each red by a hair; colours are never jittered.
    function psRack(w, rng, reds) {
        const R = w.cfg.ballR, n = psRedsOf(reds);
        const d = 2 * R + 0.02;                         // a hair between balls, as pool's rack
        const rows = n === 15 ? 5 : n === 10 ? 4 : 3;
        const apex = PS_SPOTS[6][0] + 2 * R + 0.05;
        w.balls = [ppMakeBall(0, -320, -30)];           // the design's break-off spot, in the D
        PS_COLOURS.forEach(id => w.balls.push(ppMakeBall(id, PS_SPOTS[id][0], PS_SPOTS[id][1])));
        let id = PS_RED;
        for (let row = 0; row < rows; row++) {
            for (let col = 0; col <= row; col++) {
                const jx = (rng() - 0.5) * 0.008, jy = (rng() - 0.5) * 0.008;
                w.balls.push(ppMakeBall(id++, apex + row * d * Math.sqrt(3) / 2 + jx, (col - row / 2) * d + jy));
            }
        }
        w.t = 0; w.log = []; w.escapes = 0;
        return w;
    }

    // ═══════════════════════════════════════════════════════════════════
    // SNOOKER — RULES (v2 engine)
    // ═══════════════════════════════════════════════════════════════════
    // Snooker to the 147:
    //   - the break-off is from the D, on reds; no other break rule
    //   - on reds any red(s) first, 1 each; then a nominated colour, re-spotted; after the
    //     last red any colour once, then the clearance, yellow to black, balls stay down
    //   - a foul costs max(4, ball on, every ball involved) capped at 7, never a sum; a foul
    //     before nominating is 7. Reds stay down, colours come back. The incoming player
    //     chooses: play, put the offender back in, or (snookered, not in-off) a free ball.
    //     No miss rule, no re-racks
    //   - a cue ball in-off is ball in hand in the D for whoever plays next
    //   - the frame ends on a cleared table, a foul with only the black left, or a
    //     concession; a tie re-spots the black, first player drawn by the seeded lot
    // Pure, as prJudge: the caller applies re-spots (psApplySpots) and places the cue ball.
    // frame ={ v, game, reds, breaker, turn, isBreak, lot, scores {1, 2}, brk, high {1, 2},
    //   fouls {1, 2}, shots, phase 'reds' | 'colour' | 'clearance', next (the clearance's ball
    //   on, 2–7), freeBall, ballInHand 'D' | null, touching [ids], pending, respotBlack, over,
    //   winner, conceded }
    // pending = { offender, chooser, options: ['play', 'back'(, 'free')], penalty }

    const PS_FOUL_TEXT = {
        inOff: 'In-off',
        noContact: 'No ball hit',
        noNomination: 'No colour nominated',
        timeout: 'Out of time',
        freeSnooker: 'Snookered behind the free ball',
    };
    // The toast names the foul that set the penalty; on equal values, the first here.
    const PS_FOUL_ORDER = ['wrongFirst', 'wrongPot', 'wrongPocket', 'noContact', 'inOff', 'noNomination', 'freeSnooker', 'timeout'];
    const PS_TOUCH_GAP = 0.1;                           // a ball this close to the cue ball is touching it
    // Call pocket: 'off' (rules as written), 'colours' (colours called, reds not) or 'all'. A ball
    // on potted with none in the called pocket is a foul on its value. The break-off is never called.
    const PS_CALLS = ['off', 'colours', 'all'];
    const psCallNeeded = state => !state.isBreak && (state.call === 'all' || (state.call === 'colours' && state.phase !== 'reds'));

    // opts: { breaker: 1|2, reds: 15|10|6, seed, call: 'off'|'colours'|'all' }
    function psNewFrame(opts) {
        const o = opts || {};
        const breaker = o.breaker === 2 ? 2 : 1;
        return {
            v: 1, game: 'snooker', reds: psRedsOf(o.reds), breaker, turn: breaker, isBreak: true,
            lot: (o.seed >>> 0) || 1,
            scores: { 1: 0, 2: 0 }, brk: 0, high: { 1: 0, 2: 0 }, fouls: { 1: 0, 2: 0 }, shots: 0,
            phase: 'reds', next: 2, freeBall: false, ballInHand: 'D', touching: [],
            pending: null, respotBlack: false, over: false, winner: 0, conceded: 0,
            call: PS_CALLS.indexOf(o.call) >= 0 ? o.call : 'off',
        };
    }

    const psLiveIds = balls => balls.filter(b => b.id !== 0 && b.state !== 'pocketed').map(b => b.id);

    // The colours a player may nominate now: any colour after a red (or after the last red);
    // on a free ball, any colour that is not the ball on.
    function psNominable(state, live) {
        const cols = PS_COLOURS.filter(id => live.indexOf(id) >= 0);
        if (state.freeBall) return state.phase === 'clearance' ? cols.filter(id => id !== state.next) : cols;
        return state.phase === 'colour' ? cols : [];
    }

    // What the shooter is on. ids: may be hit first and potted; also: what a free ball may go
    // with (reds, or the clearance's ball on); value: a foul's minimum (a free ball takes the
    // value it stands for; a missing nomination is 7).
    function psBallOn(state, live, nominated) {
        const nominable = psNominable(state, live);
        const needsNomination = state.freeBall || state.phase === 'colour';
        const nom = needsNomination && nominable.indexOf(nominated) >= 0 ? nominated : -1;
        const reds = live.filter(psIsRed);
        if (state.freeBall) {
            const also = state.phase === 'clearance' ? [state.next] : reds;
            return { ids: nom >= 0 ? [nom] : [], also, value: nom >= 0 ? (state.phase === 'clearance' ? state.next : 1) : 7, freeId: nom, nominated: nom, needsNomination, nominable };
        }
        if (state.phase === 'reds') return { ids: reds, also: [], value: 1, freeId: -1, nominated: -1, needsNomination, nominable };
        if (state.phase === 'colour') return { ids: nom >= 0 ? [nom] : [], also: [], value: nom >= 0 ? nom : 7, freeId: -1, nominated: nom, needsNomination, nominable };
        return { ids: [state.next], also: [], value: state.next, freeId: -1, nominated: -1, needsNomination, nominable };
    }

    // The ball(s) the cue ball met first (all at that instant), what dropped, and whether the cue
    // ball went in. A ball touching the cue ball at rest is left out: playing away is not a hit.
    function psSummarize(log, touching) {
        const touch = touching || [];
        let start = 0;
        for (let i = log.length - 1; i >= 0; i--) if (log[i].type === 'strike') { start = i + 1; break; }
        let firstT = null;
        const first = [], pots = [];
        for (let i = start; i < log.length; i++) {
            const e = log[i];
            if (e.type === 'ball' && (e.a === 0 || e.b === 0)) {
                const other = e.a === 0 ? e.b : e.a;
                if (touch.indexOf(other) >= 0) continue;
                if (firstT === null) firstT = e.t;
                if (Math.abs(e.t - firstT) < 1e-9 && first.indexOf(other) < 0) first.push(other);
            } else if (e.type === 'pocket') pots.push({ ball: e.ball, pocket: e.pocket });
        }
        return { firstT, first, pots, cueDown: pots.some(p => p.ball === 0) };
    }

    // The balls after re-spots (no cue ball when in hand), for the snookered and touching tests.
    function psAfter(world, spots, cueInHand) {
        const at = {};
        (spots || []).forEach(s => { at[s.id] = s; });
        return world.balls.filter(b => at[b.id] || (b.state !== 'pocketed' && !(cueInHand && b.id === 0)))
            .map(b => (at[b.id] ? { id: b.id, x: at[b.id].x, y: at[b.id].y, state: 'stationary' } : b));
    }

    // Is the cue ball snookered on `onIds`? Its path is a band 2R either side of the centre
    // line, blocked by any ball not on (cushions ignored). 'free': snookered unless some ball
    // on can be hit on both extreme edges. 'full': only if no part of any ball on can be hit.
    function psSnookered(balls, R, onIds, mode) {
        const cue = balls.find(b => b.id === 0 && b.state !== 'pocketed');
        const on = balls.filter(b => b.state !== 'pocketed' && onIds.indexOf(b.id) >= 0);
        if (!cue || !on.length) return false;
        const others = balls.filter(b => b.id !== 0 && b.state !== 'pocketed' && onIds.indexOf(b.id) < 0);
        const R2 = 2 * R;
        // The line from the cue ball that passes `off` from the object ball's centre (|off| < 2R),
        // up to where the cue ball would meet it: is any other ball within 2R of that path?
        const blocked = (o, off, extra) => {
            const dx = o.x - cue.x, dy = o.y - cue.y, d = Math.hypot(dx, dy);
            if (d <= R2 + 1e-9) return false;                              // touching: it can be hit
            const a = Math.atan2(dy, dx) + Math.asin(off / d);
            const vx = Math.cos(a), vy = Math.sin(a);
            const len = d * Math.cos(Math.asin(off / d)) - Math.sqrt(Math.max(0, R2 * R2 - off * off));
            return others.concat(extra || []).some(b => {
                const px = b.x - cue.x, py = b.y - cue.y, s = Math.max(0, Math.min(len, px * vx + py * vy));
                return (px - s * vx) ** 2 + (py - s * vy) ** 2 < (R2 - 1e-6) ** 2;
            });
        };
        const edge = R2 - 1e-3;
        if (mode === 'full') {
            const offs = [];
            for (let k = 0; k <= 40; k++) offs.push(-edge + 2 * edge * k / 40);
            return on.every(o => offs.every(off => blocked(o, off)));
        }
        return !on.some(o => !blocked(o, edge) && !blocked(o, -edge));
    }

    function psTouching(balls, R) {
        const cue = balls.find(b => b.id === 0 && b.state !== 'pocketed');
        if (!cue) return [];
        return balls.filter(b => b.id !== 0 && b.state !== 'pocketed' && Math.hypot(b.x - cue.x, b.y - cue.y) <= 2 * R + PS_TOUCH_GAP).map(b => b.id);
    }

    // Re-spots, highest value first, each taking its place before the next: its own spot; else
    // the highest-value free spot; else as close behind its spot (toward the top cushion) as
    // fits; else in front. Solved on the line exactly, not stepped.
    function psSpotPositions(world, ids) {
        const R = world.cfg.ballR, gap = 2 * R + 0.02, hx = world.table.halfLength - R;
        const occ = world.balls.filter(b => b.state !== 'pocketed' && ids.indexOf(b.id) < 0).map(b => [b.x, b.y]);
        const free = (x, y) => occ.every(([ox, oy]) => (ox - x) ** 2 + (oy - y) ** 2 >= gap * gap - 1e-9);
        return ids.slice().sort((a, b) => b - a).map(id => {
            const own = PS_SPOTS[id];
            let p = null;
            if (free(own[0], own[1])) p = own.slice();
            for (let k = PS_COLOURS.length - 1; k >= 0 && !p; k--) { const s = PS_SPOTS[PS_COLOURS[k]]; if (free(s[0], s[1])) p = s.slice(); }
            if (!p) {
                // On the line through its own spot, each ball near it rules out an interval.
                const cuts = occ.filter(([, oy]) => Math.abs(oy - own[1]) < gap)
                    .map(([ox, oy]) => { const h = Math.sqrt(gap * gap - (oy - own[1]) ** 2); return [ox - h, ox + h]; });
                const walk = (x, dir) => {
                    for (let moved = true; moved;) {
                        moved = false;
                        for (const [lo, hi] of cuts) if (x > lo + 1e-9 && x < hi - 1e-9) { x = dir > 0 ? hi : lo; moved = true; }
                    }
                    return x;
                };
                const back = walk(own[0], 1), front = walk(own[0], -1);
                p = [back <= hx ? back : front >= -hx ? front : own[0], own[1]];
            }
            occ.push(p);
            return { id, x: p[0], y: p[1] };
        });
    }

    // Puts the verdict's re-spotted colours back on the table (this mutates the world).
    function psApplySpots(world, spots) {
        (spots || []).forEach(s => {
            const b = world.balls.find(o => o.id === s.id);
            if (b) Object.assign(b, { x: s.x, y: s.y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, state: 'stationary', pocket: -1 });
        });
    }

    // Points left: 8 per red plus the colours (27), +7 after a red; in the clearance, the ball on onward.
    function psRemaining(state, live) {
        if (state.respotBlack) return 7;
        if (state.phase === 'clearance') { let s = 0; for (let c = state.next; c <= 7; c++) s += c; return s; }
        return live.filter(psIsRed).length * 8 + 27 + (state.phase === 'colour' ? 7 : 0);
    }

    // How many snookers `seat` needs: none while the points left can still level it, else
    // enough fouls on the lowest ball on (at least 4 each) to close the rest.
    function psSnookersRequired(state, live, seat) {
        const lead = state.scores[3 - seat] - state.scores[seat], rem = psRemaining(state, live);
        if (lead <= rem) return 0;
        const low = state.phase === 'clearance' ? state.next : 1;
        return Math.ceil((lead - rem) / Math.max(4, low));
    }

    // The frame for the HUD and the CPU. `nominated` is the colour tapped so far (or -1).
    function psStatus(state, world, seat, nominated) {
        const live = psLiveIds(world.balls);
        const on = psBallOn(state, live, nominated === undefined ? -1 : nominated);
        return {
            on, needsNomination: on.needsNomination && on.nominated < 0, nominable: on.nominable,
            remaining: psRemaining(state, live),
            snookersRequired: { 1: psSnookersRequired(state, live, 1), 2: psSnookersRequired(state, live, 2) },
            pending: state.pending, scores: state.scores, brk: state.brk, high: state.high,
            phase: state.phase, next: state.next, freeBall: state.freeBall, respotBlack: state.respotBlack,
            redsLeft: live.filter(psIsRed).length,
            colours: PS_COLOURS.map(id => ({ id, down: live.indexOf(id) < 0 })),
            seat: seat || state.turn, turn: state.turn, ballInHand: state.ballInHand,
            callRequired: psCallNeeded(state), call: state.call || 'off',
        };
    }

    // The higher score wins; a tie re-spots the black, played from the D by the lot's pick.
    function psEndFrame(v, state, next) {
        if (next.scores[1] !== next.scores[2]) {
            v.frameOver = true; v.winner = next.scores[1] > next.scores[2] ? 1 : 2;
            v.continues = false; v.nextTurn = 0; v.ballInHand = null; v.options = [];
            Object.assign(next, { over: true, winner: v.winner, pending: null, turn: 0, ballInHand: null, brk: 0 });
            return;
        }
        const first = ppRandom(state.lot + state.shots)() < 0.5 ? 1 : 2;
        v.respotBlack = true; v.notice = 'respotBlack'; v.continues = false; v.nextTurn = first; v.ballInHand = 'D'; v.options = [];
        v.spots = v.spots.filter(s => s.id !== 7).concat([{ id: 7, x: PS_SPOTS[7][0], y: PS_SPOTS[7][1] }]);
        Object.assign(next, { respotBlack: true, phase: 'clearance', next: 7, turn: first, ballInHand: 'D', pending: null, brk: 0, freeBall: false, touching: [] });
    }

    // After a foul: the points to the other seat, the colours back, and the choice.
    function psFoulOutcome(v, state, world, next, fouls, onValue) {
        const me = state.turn, them = 3 - me;
        const worst = fouls.reduce((m, f) => Math.max(m, f.value), onValue);
        v.penalty = Math.min(7, Math.max(4, worst));
        const top = fouls.slice().sort((a, b) => b.value - a.value || PS_FOUL_ORDER.indexOf(a.code) - PS_FOUL_ORDER.indexOf(b.code))[0];
        v.foul = top.code; v.reason = top.code; v.foulBall = top.ball; v.fouls = fouls;
        v.continues = false; v.nextTurn = them; v.points = 0; v.scored = [];
        next.scores = Object.assign({}, state.scores, { [them]: state.scores[them] + v.penalty });
        next.fouls = Object.assign({}, state.fouls, { [me]: state.fouls[me] + 1 });
        next.brk = 0; next.turn = them; next.freeBall = false;
        const liveAfter = psLiveIds(psAfter(world, v.spots, v.ballInHand === 'D'));
        const reds = liveAfter.filter(psIsRed).length;
        if (state.respotBlack || (state.phase === 'clearance' && state.next === 7)) {
            next.phase = 'clearance'; next.next = 7;
            psEndFrame(v, state, next);
            return;
        }
        next.phase = reds ? 'reds' : 'clearance';
        next.next = state.phase === 'clearance' ? state.next : 2;
        const options = ['play', 'back'];
        if (v.ballInHand !== 'D') {
            const after = psAfter(world, v.spots, false);
            const onNext = next.phase === 'reds' ? liveAfter.filter(psIsRed) : [next.next];
            if (psSnookered(after, world.cfg.ballR, onNext, 'free')) options.push('free');
        }
        v.options = options;
        next.pending = { offender: me, chooser: them, options, penalty: v.penalty };
    }

    // `nominated`: the colour tapped, or -1; `called`: the pocket called, or -1. verdict.next is the state to play on.
    function psJudge(state, world, nominated, called) {
        const call = Number.isInteger(called) && called >= 0 ? called : -1;
        const me = state.turn, them = 3 - me;
        const s = psSummarize(world.log, state.touching);
        const potted = new Set(s.pots.map(p => p.ball));
        // Everything that was on the table when the shot started.
        const before = world.balls.filter(b => b.id !== 0 && (b.state !== 'pocketed' || potted.has(b.id))).map(b => b.id);
        const on = psBallOn(state, before, nominated);
        const free = on.freeId >= 0;
        const legalPot = new Set(on.ids.concat(free ? on.also : []));
        const v = {
            shooter: me, foul: null, fouls: [], reason: null, penalty: 0, points: 0, scored: [],
            frameOver: false, winner: 0, continues: false, nextTurn: them, ballInHand: s.cueDown ? 'D' : null,
            options: [], freeBall: state.freeBall, respotBlack: false, spots: [], notice: null,
            on, nominated: on.nominated, summary: s, wasBreak: state.isBreak, foulBall: -1,
            callRequired: psCallNeeded(state), called: call,
        };
        const next = Object.assign({}, state, {
            scores: Object.assign({}, state.scores), high: Object.assign({}, state.high), fouls: Object.assign({}, state.fouls),
            isBreak: false, shots: state.shots + 1, freeBall: false, pending: null, ballInHand: v.ballInHand,
        });
        v.next = next;

        // Fouls, each with the value of the balls it involves.
        const fouls = [];
        const add = (code, ids) => {
            const ball = ids.reduce((m, id) => (psValue(id) > psValue(m) ? id : m), ids.length ? ids[0] : -1);
            fouls.push({ code, ball, value: ids.reduce((m, id) => Math.max(m, psValue(id)), 0) });
        };
        if (on.needsNomination && on.nominated < 0) add('noNomination', [7]);
        const touchingOn = (state.touching || []).some(id => on.ids.indexOf(id) >= 0);
        if (!s.first.length) { if (!touchingOn) add('noContact', []); }
        else {
            const firstOk = free ? s.first.indexOf(on.freeId) >= 0 && s.first.every(id => id === on.freeId || on.also.indexOf(id) >= 0)
                : s.first.every(id => on.ids.indexOf(id) >= 0);
            if (!firstOk) {
                const wrong = s.first.filter(id => (free ? id !== on.freeId && on.also.indexOf(id) < 0 : on.ids.indexOf(id) < 0));
                add('wrongFirst', wrong.length ? wrong : s.first);
            }
        }
        const badPots = s.pots.map(p => p.ball).filter(id => id !== 0 && !legalPot.has(id));
        if (badPots.length) add('wrongPot', badPots);
        if (s.cueDown) add('inOff', []);
        // The call: a ball on went down, and none of them in the pocket called. Other reds
        // that drop beside a red in the called pocket still count, as reds do.
        const onPots = s.pots.filter(p => p.ball !== 0 && legalPot.has(p.ball));
        if (v.callRequired && onPots.length && !onPots.some(p => p.pocket === call)) add('wrongPocket', onPots.map(p => p.ball));

        const colourPots = s.pots.map(p => p.ball).filter(id => PS_COLOURS.indexOf(id) >= 0);
        if (fouls.length) {
            // Every colour that went down comes back; reds stay down.
            v.spots = psSpotPositions(world, colourPots);
            psFoulOutcome(v, state, world, next, fouls, on.value);
            next.touching = psTouching(psAfter(world, v.spots, v.ballInHand === 'D'), world.cfg.ballR);
            return v;
        }

        // A fair shot.
        const scored = s.pots.map(p => p.ball).filter(id => legalPot.has(id));
        const liveReds = psLiveIds(world.balls).filter(psIsRed).length;
        let points = 0, spotIds = [];
        if (state.phase === 'reds') {
            points = scored.length;                                    // a red, or the free ball as one, 1 each
            if (free && scored.indexOf(on.freeId) >= 0) spotIds = [on.freeId];
            next.phase = points ? 'colour' : liveReds ? 'reds' : 'clearance';
            next.next = 2;
        } else if (state.phase === 'colour') {
            points = scored.length ? psValue(scored[0]) : 0;
            spotIds = scored.slice();
            next.phase = liveReds ? 'reds' : 'clearance';
            next.next = 2;
        } else {
            // Clearance: the ball on (or a free ball for it) scores once; a free ball comes back.
            points = scored.length ? state.next : 0;
            if (free && scored.indexOf(on.freeId) >= 0) spotIds = [on.freeId];
            if (scored.indexOf(state.next) >= 0) next.next = state.next + 1;
            next.phase = 'clearance';
        }
        v.points = points; v.scored = scored; v.continues = points > 0;
        v.spots = psSpotPositions(world, spotIds);
        v.nextTurn = v.continues ? me : them;
        next.turn = v.nextTurn;
        next.scores[me] += points;
        if (v.continues) {
            next.brk = state.brk + points;
            next.high[me] = Math.max(next.high[me], next.brk);
            if (state.brk < 100 && next.brk >= 100) v.notice = 'century';
            if (state.brk < 147 && next.brk >= 147) v.notice = 'maximum';
        } else next.brk = 0;

        // Snookered behind the free ball: a foul, unless only the pink and black are left.
        if (free && !v.continues) {
            const after = psAfter(world, [], false), live = psLiveIds(after);
            const onNext = live.some(psIsRed) ? live.filter(psIsRed) : [next.next];
            const pinkBlack = !live.some(psIsRed) && live.every(id => id >= 6);
            if (!pinkBlack && psSnookered(after, world.cfg.ballR, onNext, 'full') &&
                !psSnookered(after.filter(b => b.id !== on.freeId), world.cfg.ballR, onNext, 'full')) {
                Object.assign(next, { scores: Object.assign({}, state.scores), brk: 0 });
                psFoulOutcome(v, state, world, next, [{ code: 'freeSnooker', ball: on.freeId, value: 0 }], on.value);
                next.touching = psTouching(after, world.cfg.ballR);
                return v;
            }
        }
        // The table cleared (or the re-spotted black taken): the frame is decided.
        if ((state.respotBlack && points) || next.next > 7) {
            next.next = Math.min(next.next, 7);
            psEndFrame(v, state, next);
        }
        next.touching = psTouching(psAfter(world, v.spots, v.ballInHand === 'D'), world.cfg.ballR);
        return v;
    }

    // The incoming player's choice after a foul: 'play', 'back' (the offender plays again,
    // from where the balls lie; no free ball) or 'free'.
    function psChoose(state, choice) {
        const p = state.pending;
        if (!p || p.options.indexOf(choice) < 0) return state;
        return Object.assign({}, state, { pending: null, turn: choice === 'back' ? p.offender : p.chooser, freeBall: choice === 'free', brk: 0 });
    }

    // Shot clock ran out: a foul on the ball on (7 if a needed nomination is missing); nothing moved.
    function psTimeout(state, world, nominated) {
        const me = state.turn, them = 3 - me;
        const on = psBallOn(state, psLiveIds(world.balls), nominated === undefined ? -1 : nominated);
        const v = {
            shooter: me, foul: null, fouls: [], reason: null, penalty: 0, points: 0, scored: [],
            frameOver: false, winner: 0, continues: false, nextTurn: them, ballInHand: state.ballInHand,
            options: [], freeBall: state.freeBall, respotBlack: false, spots: [], notice: null,
            on, nominated: on.nominated, summary: null, wasBreak: state.isBreak, foulBall: -1,
        };
        const next = Object.assign({}, state, { scores: Object.assign({}, state.scores), fouls: Object.assign({}, state.fouls), shots: state.shots + 1, pending: null });
        v.next = next;
        const value = on.needsNomination && on.nominated < 0 ? 7 : on.value;
        psFoulOutcome(v, state, Object.assign({}, world, { balls: state.ballInHand === 'D' ? world.balls.filter(b => b.id !== 0) : world.balls }), next, [{ code: 'timeout', ball: -1, value }], on.value);
        if (v.ballInHand === 'D' && v.options.indexOf('free') >= 0) v.options.splice(v.options.indexOf('free'), 1);
        next.isBreak = state.isBreak;                     // the break-off is still to be played
        return v;
    }

    function psConcede(state, seat) {
        const winner = 3 - seat;
        const next = Object.assign({}, state, { over: true, winner, conceded: seat, pending: null, turn: 0, ballInHand: null });
        return {
            shooter: seat, foul: null, fouls: [], reason: 'concede', penalty: 0, points: 0, scored: [],
            frameOver: true, winner, continues: false, nextTurn: 0, ballInHand: null, options: [],
            freeBall: false, respotBlack: false, spots: [], notice: null, conceded: seat, summary: null, next,
        };
    }

    // Seat-aware toast copy, as prText's; the name 'You' gets second-person grammar.
    function psText(v, names) {
        const n = seat => names[seat];
        const you = seat => n(seat) === 'You';
        const nx = v.next;
        if (v.frameOver) {
            const w = v.winner, sc = nx.scores, line = sc[w] + '–' + sc[3 - w];
            const how = v.reason === 'concede' ? (you(v.conceded) ? 'you conceded' : n(v.conceded) + ' conceded')
                : v.foul ? 'foul on the black' : nx.respotBlack ? 'potted the re-spotted black' : 'potted the black';
            return { kind: 'frame', title: you(w) ? 'You win' : n(w) + ' wins', sub: line + ' · ' + how };
        }
        if (v.respotBlack) return { kind: 'notice', title: 'Scores level · re-spotted black', sub: (you(v.nextTurn) ? 'You have' : n(v.nextTurn) + ' has') + ' ball in hand in the D' };
        if (v.foul) {
            const why = v.foul === 'wrongFirst' ? 'Hit the ' + psName(v.foulBall) + ' first'
                : v.foul === 'wrongPot' ? 'Potted the ' + psName(v.foulBall)
                : v.foul === 'wrongPocket' ? 'Potted the ' + psName(v.foulBall) + ' in the wrong pocket'
                : PS_FOUL_TEXT[v.foul];
            return {
                kind: 'foul', title: 'Foul · ' + v.penalty + ' to ' + (you(v.nextTurn) ? 'you' : n(v.nextTurn)),
                sub: why + (v.options.indexOf('free') >= 0 ? ' · Free ball' : ''),
            };
        }
        const keeps = (you(v.shooter) ? 'You keep' : n(v.shooter) + ' keeps') + ' the break going';
        if (v.notice === 'maximum') return { kind: 'notice', icon: 'trophy', title: 'Maximum break · ' + nx.brk, sub: v.frameOver ? '' : keeps };
        if (v.notice === 'century') return { kind: 'notice', icon: 'trophy', title: 'Century break · ' + nx.brk, sub: keeps };
        // A free ball potted: it scores as the ball on and goes back on its spot.
        const fid = v.on && v.on.freeId;
        if (fid >= 0 && v.scored.indexOf(fid) >= 0) {
            const as = v.on.also.length === 1 ? psName(v.on.also[0]) : 'red';
            return { kind: 'notice', title: 'Free ball · the ' + psName(fid) + ' counts as the ' + as,
                sub: v.points + (v.points === 1 ? ' point' : ' points') + ' · the ' + psName(fid) + ' is re-spotted' + (as === 'red' ? '' : ', the ' + as + ' is still on') };
        }
        return null;
    }

    // The choice after a foul, as buttons: { id, label, short } in the order offered.
    function psChoiceText(pending, names) {
        const off = names[pending.offender];
        return pending.options.map(id => (id === 'play' ? { id, label: 'Play', short: 'Play' }
            : id === 'back' ? { id, label: off === 'You' ? 'Make you play again' : 'Make ' + off + ' play again', short: 'Put back' }
            : { id, label: 'Free ball', short: 'Free ball' }));
    }

    // The chooser's decision as a notice, when it was not the viewer.
    // Under a free ball's notice: what it means, so a colour off the order doesn't look like a miss.
    const psFreeNote = state => 'Any colour may stand in for the ' + (state.phase === 'clearance' ? psName(state.next) : 'red');
    function psChoiceNotice(pending, choice, names) {
        const who = names[pending.chooser], me = who === 'You', off = names[pending.offender];
        if (choice === 'back') return (me ? 'You put ' : who + ' puts ') + (off === 'You' ? 'you' : off) + ' back in';
        if (choice === 'free') return (me ? 'You take' : who + ' takes') + ' the free ball';
        return (me ? 'You play on' : who + ' plays on');
    }

    // The frame-over dialog's words: reason, score in seat order, the high break and who made it.
    function psResultText(v, names) {
        const n = seat => (names[seat] === 'You' ? 'You' : names[seat]);
        const nx = v.next, sc = nx.scores, h = nx.high;
        const reason = v.reason === 'concede' ? n(v.conceded) + ' conceded.'
            : v.foul ? n(v.shooter) + ' fouled on the black.'
            : nx.respotBlack ? n(v.winner) + ' won on the re-spotted black.' : 'Potted the black.';
        const top = h[2] > h[1] ? 2 : 1;
        return { reason, score: sc[1] + '–' + sc[2], high: h[top] ? h[top] + ' · ' + n(top) : '0' };
    }

    // ── The cue ball in hand ─────────────────────────────────────────────
    // A free spot in the D: the break-off spot, else a walk out over the D.
    function psCueHome(w) {
        const tries = [[-320, -30], [-330, 0], [-320, 30]];
        for (let r = 10; r <= 80; r += 10) for (let a = 0; a < 12; a++) tries.push([PS_BAULK_X - r * Math.sin(a * Math.PI / 12 + 0.01), r * Math.cos(a * Math.PI / 12 + 0.01)]);
        return tries.find(([x, y]) => !prCanPlace(w, x, y, 'D')) || tries[0];
    }

    // ═══════════════════════════════════════════════════════════════════
    // 9-BALL AND QUICK FIRE — RULES
    // ═══════════════════════════════════════════════════════════════════
    // Diamond rack (1 apex, 9 centre); break from the kitchen, the 1 first, a pot or 4 rails.
    // A foul gives ball in hand anywhere and a 9 potted on it is re-spotted. Pure, on pool-rules.js.

    const pnLowest = w => w.balls.reduce((m, b) => (b.id && b.state !== 'pocketed' && b.id < m ? b.id : m), 99);

    function pnRack(w, rng) {
        const R = w.cfg.ballR, t = w.table, d = 2 * R + 0.02, ids = [2, 3, 4, 5, 6, 7, 8];
        for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
        const order = [1, ids[0], ids[1], ids[2], 9, ids[3], ids[4], ids[5], ids[6]];
        w.balls = [ppMakeBall(0, t.headX, 0)];
        let i = 0;
        [1, 2, 3, 2, 1].forEach((n, row) => {
            for (let col = 0; col < n; col++) w.balls.push(ppMakeBall(order[i++], t.footX + row * d * Math.sqrt(3) / 2 + (rng() - 0.5) * 0.008, (col - (n - 1) / 2) * d + (rng() - 0.5) * 0.008));
        });
        w.t = 0; w.log = []; w.escapes = 0;
        return w;
    }

    const pnNewFrame = o => Object.assign(prNewFrame({ breaker: o.breaker }), { game: 'nine' });
    const pnStatus = (f, w) => ({ group: null, open: false, left: w.balls.filter(b => b.id && b.state !== 'pocketed').length, onThe8: false, callRequired: false, lowest: pnLowest(w) });

    function pnJudge(state, world) {
        const s = prSummarize(world.log), me = state.turn, them = 3 - me;
        const potted = new Set(s.pots.map(p => p.ball));
        const before = world.balls.filter(b => b.id !== 0 && (b.state !== 'pocketed' || potted.has(b.id))).map(b => b.id);
        const objectPots = s.pots.filter(p => p.ball !== 0);
        let foul = null;
        if (s.scratch) foul = 'scratch';
        else if (s.first === -1) foul = state.isBreak ? 'illegalBreak' : 'noContact';
        else if (s.first !== Math.min(...before)) foul = 'lowest';
        else if (state.isBreak ? !objectPots.length && s.objectRails < 4 : !objectPots.length && !s.railAfterFirst) foul = state.isBreak ? 'illegalBreak' : 'noRail';
        const win = !foul && potted.has(9);
        const continues = !foul && !win && objectPots.length > 0;
        const v = {
            shooter: me, foul, reason: win ? 'ninePotted' : foul, frameOver: win, winner: win ? me : 0,
            continues, nextTurn: win ? 0 : continues ? me : them, ballInHand: foul ? 'anywhere' : null,
            respot8: false, respot9: !!foul && potted.has(9), assigned: null, counted: foul ? [] : objectPots.map(p => p.ball), notice: null,
            callRequired: false, call: -1, onThe8: false, wasBreak: state.isBreak, legalBreak: state.isBreak ? foul !== 'illegalBreak' : null, summary: s,
        };
        v.next = Object.assign({}, state, { turn: v.nextTurn, isBreak: false, shots: state.shots + 1, ballInHand: v.ballInHand, over: win, winner: v.winner });
        return v;
    }

    function pnText(v, names) {
        if (v.frameOver) return { kind: 'frame', title: names[v.winner] === 'You' ? 'You win' : names[v.winner] + ' wins', sub: 'Potted the 9.' };
        const t = prText(v, names);
        return t && v.respot9 ? Object.assign(t, { sub: t.sub + ' · 9 re-spotted' }) : t;
    }

    // Quick Fire: a solo 2:00 run on the 8-ball rack, every ball counts. A pot scores 100 × the multiplier,
    // +10 s and a streak step; 5 in a row add 0.5. A shot that pots nothing costs 0.5 (floor 1) and the
    // streak, a scratch 30 s. The qf record rides in the frame (drops mutate it, the judge settles the shot).
    const PN_QF = { time: 120, bonus: 10, scratch: 30, run: 5, step: 0.5, pot: 100 };
    const pnQuickFrame = () => Object.assign(prNewFrame({ breaker: 1 }), { game: 'quick', qf: { left: PN_QF.time, mult: 1, streak: 0, score: 0, pots: 0, top: 1, shotPots: 0, fresh: true, run: [] } });
    function pnQuickDrop(f, id) {
        const q = f.qf, gain = Math.round(PN_QF.pot * q.mult);
        q.score += gain; q.left += PN_QF.bonus; q.pots++; q.shotPots++;
        const up = ++q.streak >= PN_QF.run;
        q.run.push(id || 0);
        if (up) { q.streak = 0; q.run = []; q.mult += PN_QF.step; q.top = Math.max(q.top, q.mult); }
        return { gain, up, bonus: PN_QF.bonus };
    }
    function pnQuickJudge(f, w) {
        const s = prSummarize(w.log), q = f.qf, scratch = s.scratch, miss = !q.shotPots && !q.fresh;
        const broke = miss ? q.streak : 0, pot = q.shotPots > 0 && !scratch, cleared = !w.balls.some(b => b.id && b.state !== 'pocketed');
        if (scratch) q.left -= PN_QF.scratch;
        if (miss) { q.mult = Math.max(1, q.mult - PN_QF.step); q.streak = 0; q.run = []; }
        q.shotPots = 0; q.fresh = cleared;
        const bih = scratch ? 'anywhere' : null;
        const v = {
            shooter: 1, foul: scratch ? 'scratch' : null, reason: null, frameOver: false, winner: 0, continues: true, nextTurn: 1, ballInHand: bih,
            respot8: false, respot9: false, assigned: null, counted: [], notice: null, callRequired: false, call: -1, onThe8: false,
            wasBreak: f.isBreak, legalBreak: null, summary: s, pot, qBroke: broke, rerack: cleared,
        };
        v.next = Object.assign({}, f, { turn: 1, isBreak: false, shots: f.shots + 1, ballInHand: bih });
        return v;
    }
    // A cleared table racks again; the cue ball stays put unless the rack lands on it, then the kitchen's centre.
    function pnQuickApply(w, v) {
        if (!v.rerack) return;
        const c = w.balls[0], keep = c.state !== 'pocketed', x = c.x, y = c.y, d = 2 * w.cfg.ballR + 0.02;
        ppRack(w, ppRandom((v.next.shots * 2654435761) >>> 0));
        const q = w.balls[0];
        if (!keep) return;
        q.x = x; q.y = y;
        if (w.balls.some(b => b.id && Math.hypot(b.x - x, b.y - y) < d)) { q.x = (w.table.headX - w.table.halfLength) / 2; q.y = 0; }
    }
    const pnQuickEnd = f => ({ shooter: 1, foul: null, reason: 'time', frameOver: true, winner: 1, continues: false, nextTurn: 0, ballInHand: null, counted: [], notice: null, pot: false, next: Object.assign({}, f, { over: true, winner: 1 }) });
    const pnQuickText = v => (v.frameOver ? { kind: 'frame', title: 'Time!', sub: '' } : v.foul ? { kind: 'foul', title: 'Scratch · −' + PN_QF.scratch + 's', sub: 'Ball in hand' } : null);

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — TOURNAMENT MODEL (v2)
    // ═══════════════════════════════════════════════════════════════════
    // A single-elimination bracket for 3–16 humans on one computer. Pure plain
    // objects, so it is tested in Node and saved as JSON.
    //   size   S = next power of two ≥ N (min 4); the S − N byes go to the top seeds
    //   seeds  seed s meets 2n+1−s, every other pair flipped (1v8, 4v5, 3v6, 2v7)
    //   play   round by round, left to right; match j feeds j >> 1, side j & 1
    //   breaks the lower seed (higher number) first, then alternating
    // A tournament: { v, id, game, seed, name, created, settings, slots, size,
    // rounds, matches: [{ id, round, index, a, b, raceTo, frames, points, high,
    // winner, status }], snapshot }. a/b index `slots` (a the upper line). A save
    // with no game is pool's. Snooker matches also keep per-frame points ([a, b])
    // and the high break ({ slot, frame, value }); its raceTo reads as best of 2N − 1.

    const PT_VERSION = 1;
    const PT_MIN = 3, PT_MAX = 16;
    const PT_NAMES = { 4: 'Club Cup', 8: 'City Open', 16: 'Masters' };
    // Race-to by round, as setup defaults them: the semi and final longer.
    const PT_RACE_DEFAULT = { 4: [2, 3], 8: [1, 2, 3], 16: [1, 1, 2, 3] };

    const ptSizeFor = n => (n <= 4 ? 4 : n <= 8 ? 8 : 16);
    const ptGameOf = x => (x && (x.game === 'snooker' || x.game === 'nine') ? x.game : 'pool');
    const ptRaceText = (t, n) => (ptGameOf(t) === 'snooker' ? 'Best of ' + (2 * n - 1) : 'Race to ' + n);
    // Settings normalised for the game: race 1–5 per round, clock 0/30/45 (/60 snooker),
    // guideline, pool's call (8 or every), snooker's reds and call pocket.
    function ptSettings(game, s0, rounds, size) {
        const s = s0 || {}, snk = game === 'snooker';
        const race = (Array.isArray(s.race) && s.race.length === rounds ? s.race : PT_RACE_DEFAULT[size]).map(x => Math.max(1, Math.min(5, x | 0 || 1)));
        const out = {
            race, clock: [0, 30, 45].concat(snk ? [60] : []).indexOf(s.clock) >= 0 ? s.clock : 30,
            guide: s.guide === 'short' || s.guide === 'off' ? s.guide : 'full', shuffle: !!s.shuffle,
        };
        if (snk) { out.reds = [15, 10, 6].indexOf(s.reds) >= 0 ? s.reds : 15; out.call = ['off', 'colours', 'all'].indexOf(s.call) >= 0 ? s.call : 'off'; }
        else out.call = s.call === 'every' ? 'every' : '8';
        return out;
    }
    const ptRoundsFor = size => Math.round(Math.log2(size));

    function ptRoundName(rounds, r) {
        const fromEnd = rounds - 1 - r;
        return fromEnd === 0 ? 'Final' : fromEnd === 1 ? 'Semi-final' : fromEnd === 2 ? 'Quarter-final' : 'Round of ' + Math.pow(2, fromEnd + 1);
    }
    // Setup's short column names: the rounds before the semi share one race.
    function ptRaceColumns(size) {
        const rounds = ptRoundsFor(size);
        return rounds === 2 ? [{ label: 'Semi', rounds: [0] }, { label: 'Final', rounds: [1] }]
            : [{ label: rounds === 3 ? 'Quarter' : 'Round 1', rounds: Array.from({ length: rounds - 2 }, (_, i) => i) },
               { label: 'Semi', rounds: [rounds - 2] }, { label: 'Final', rounds: [rounds - 1] }];
    }

    // Bracket positions by seed: order(2) = [1, 2]; order(2n) pairs each seed s
    // of order(n) with 2n+1−s, flipping every other pair.
    function ptSeedOrder(size) {
        let order = [1, 2];
        while (order.length < size) {
            const n2 = order.length * 2 + 1, next = [];
            order.forEach((s, i) => { if (i % 2 === 0) next.push(s, n2 - s); else next.push(n2 - s, s); });
            order = next;
        }
        return order;
    }

    // A reproducible shuffle (Fisher–Yates on mulberry32), so a seed replays the draw.
    function ptShuffle(list, seed) {
        const rng = ppRandom(seed >>> 0), a = list.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
        return a;
    }

    // opts: { game, names: [...], you: the account owner's slot (or -1), settings (see
    //         ptSettings, plus shuffle), name, seed, created (ms) }
    function ptCreate(opts) {
        const o = opts || {};
        const names = (o.names || []).map(n => String(n || '').trim().slice(0, 16)).slice(0, PT_MAX);
        if (names.length < PT_MIN) throw new Error('a tournament needs at least ' + PT_MIN + ' players');
        const size = ptSizeFor(names.length), rounds = ptRoundsFor(size);
        const seed = (o.seed === undefined ? Date.now() : o.seed) >>> 0;
        const game = ptGameOf(o), set = ptSettings(game, o.settings, rounds, size), race = set.race;
        // Seeding: entry order, or the shuffled order. Seed k is slot k − 1.
        const entries = names.map((name, i) => ({ name: name || 'Player ' + (i + 1), you: i === (o.you === undefined ? 0 : o.you) }));
        const seeded = set.shuffle ? ptShuffle(entries, seed) : entries;
        const slots = seeded.map((e, i) => ({ name: e.name, seed: i + 1, you: e.you }));
        const t = {
            v: PT_VERSION, id: 't' + seed.toString(36), game, seed, name: String(o.name || '').trim().slice(0, 24) || PT_NAMES[size],
            created: o.created || Date.now(), settings: set, slots, size, rounds, matches: [], snapshot: null,
        };
        const order = ptSeedOrder(size);
        for (let r = 0, count = size / 2; r < rounds; r++, count /= 2) {
            for (let j = 0; j < count; j++) {
                t.matches.push({ id: 'r' + r + 'm' + j, round: r, index: j, a: null, b: null, raceTo: race[r], frames: [], points: [], high: null, winner: null, status: 'pending' });
            }
        }
        // Round one: the better seed on the upper line; a seed past N is a bye.
        for (let j = 0; j < size / 2; j++) {
            const s1 = order[2 * j], s2 = order[2 * j + 1];
            const hi = Math.min(s1, s2), lo = Math.max(s1, s2);
            const m = ptMatch(t, 0, j);
            m.a = hi <= slots.length ? hi - 1 : null;
            m.b = lo <= slots.length ? lo - 1 : null;
            if (m.b === null) { m.status = 'bye'; m.winner = m.a; ptAdvance(t, m); }
        }
        return t;
    }

    const ptMatch = (t, round, index) => t.matches.find(m => m.round === round && m.index === index);
    const ptById = (t, id) => t.matches.find(m => m.id === id);

    function ptAdvance(t, m) {
        if (m.round === t.rounds - 1) return;
        const next = ptMatch(t, m.round + 1, m.index >> 1);
        if (m.index % 2 === 0) next.a = m.winner; else next.b = m.winner;
    }

    // Matches in play order, byes left out.
    const ptPlayable = t => t.matches.filter(m => m.status !== 'bye').sort((x, y) => x.round - y.round || x.index - y.index);
    function ptNext(t) {
        return ptPlayable(t).find(m => m.status !== 'done' && m.a !== null && m.b !== null) || null;
    }
    function ptMatchNumber(t, m) {
        const list = ptPlayable(t);
        return { n: list.indexOf(m) + 1, of: list.length };
    }
    function ptScore(m) {
        return [m.frames.filter(w => w === m.a).length, m.frames.filter(w => w === m.b).length];
    }
    function ptBreaker(t, m, k) {
        const aSeed = t.slots[m.a].seed, bSeed = t.slots[m.b].seed;
        const lower = aSeed > bSeed ? m.a : m.b, upper = lower === m.a ? m.b : m.a;
        return k % 2 === 0 ? lower : upper;
    }

    // Pure (t is copied). extra (snooker): { points: [a, b], high: [a, b] } for the frame.
    function ptRecordFrame(t0, matchId, winnerSlot, extra) {
        const t = JSON.parse(JSON.stringify(t0));
        const m = ptById(t, matchId);
        if (!m || m.status === 'done' || m.status === 'bye' || (winnerSlot !== m.a && winnerSlot !== m.b)) return { t: t0, matchOver: false, winner: null };
        m.frames.push(winnerSlot);
        if (extra && Array.isArray(extra.points)) {
            if (!Array.isArray(m.points)) m.points = [];
            m.points[m.frames.length - 1] = extra.points.map(n => Math.max(0, n | 0));
        }
        if (extra && Array.isArray(extra.high)) {
            const hi = extra.high.map(n => Math.max(0, n | 0)), side = hi[1] > hi[0] ? 1 : 0;
            if (hi[side] > 0 && (!m.high || hi[side] > m.high.value)) m.high = { slot: side ? m.b : m.a, frame: m.frames.length, value: hi[side] };
        }
        m.status = 'live';
        const [sa, sb] = ptScore(m);
        let matchOver = false;
        if (sa >= m.raceTo || sb >= m.raceTo) {
            m.winner = sa > sb ? m.a : m.b;
            m.status = 'done';
            matchOver = true;
            ptAdvance(t, m);
        }
        t.snapshot = null;
        return { t, matchOver, winner: matchOver ? m.winner : null };
    }

    function ptChampion(t) {
        const f = ptMatch(t, t.rounds - 1, 0);
        return f && f.status === 'done' ? f.winner : null;
    }
    // The round a player went out in, or null.
    function ptOut(t, slot) {
        const lost = t.matches.find(m => m.status === 'done' && (m.a === slot || m.b === slot) && m.winner !== slot);
        return lost ? lost.round : null;
    }
    // A player's run, round by round: bye, a win, or the loss that ended it.
    function ptRun(t, slot) {
        const out = [];
        for (let r = 0; r < t.rounds; r++) {
            const m = t.matches.find(x => x.round === r && (x.a === slot || x.b === slot));
            if (!m) break;
            const name = ptRoundName(t.rounds, r);
            if (m.status === 'bye') { out.push({ round: r, name, kind: 'bye', text: 'Bye as top seed', score: '' }); continue; }
            if (m.status !== 'done') { out.push({ round: r, name, kind: 'pending', text: '', score: '' }); break; }
            const [sa, sb] = ptScore(m), mine = m.a === slot ? sa : sb, theirs = m.a === slot ? sb : sa;
            const opp = t.slots[m.a === slot ? m.b : m.a].name;
            if (m.winner === slot) out.push({ round: r, name, kind: 'won', text: 'beat ' + opp, score: mine + '–' + theirs });
            else { out.push({ round: r, name, kind: 'lost', text: 'lost to ' + opp, score: mine + '–' + theirs }); break; }
        }
        return out;
    }
    function ptFrames(t, slot) {
        let won = 0, lost = 0;
        t.matches.forEach(m => { if (m.a === slot || m.b === slot) m.frames.forEach(w => { if (w === slot) won++; else lost++; }); });
        return { won, lost };
    }

    // A resumable save for `game`, or null. Checked field by field: a half-loaded
    // bracket is worse than none.
    function ptValidate(x, game) {
        try {
            if (!x || typeof x !== 'object' || x.v !== PT_VERSION) return null;
            if (game && ptGameOf(x) !== ptGameOf({ game })) return null;
            if (!Array.isArray(x.slots) || x.slots.length < PT_MIN || x.slots.length > PT_MAX) return null;
            if ([4, 8, 16].indexOf(x.size) === -1 || x.rounds !== ptRoundsFor(x.size) || x.slots.length > x.size) return null;
            if (!Array.isArray(x.matches) || x.matches.length !== x.size - 1) return null;
            const ok = s => s === null || (Number.isInteger(s) && s >= 0 && s < x.slots.length);
            for (const m of x.matches) {
                if (!ok(m.a) || !ok(m.b) || !ok(m.winner) || !Array.isArray(m.frames) || !m.frames.every(ok)) return null;
                if (['pending', 'live', 'done', 'bye'].indexOf(m.status) === -1 || !(m.raceTo >= 1 && m.raceTo <= 5)) return null;
                if (m.points !== undefined && !(Array.isArray(m.points) && m.points.every(p => p === null || (Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))))) return null;
                if (m.high !== undefined && m.high !== null && !(ok(m.high.slot) && Number.isFinite(m.high.value) && Number.isInteger(m.high.frame))) return null;
            }
            if (!x.slots.every(s => s && typeof s.name === 'string' && Number.isInteger(s.seed))) return null;
            x.game = ptGameOf(x);
            x.settings = ptSettings(x.game, x.settings, x.rounds, x.size);
            return x;
        } catch (_) { return null; }
    }

    // ── Trophy cabinet (local only) ───────────────────────────────────
    // { v, titles: { key: { name, 4, 8, 16 } }, recent: [{ name, date, players, size, champ }] }.
    // A player is their name trimmed and lowercased, so Ayesha and ayesha are one person.
    const PT_RECENT = 20;
    const ptKey = name => String(name || '').trim().toLowerCase();
    function ptCabinetEmpty() { return { v: 1, titles: {}, recent: [] }; }
    function ptCabinetAdd(cab0, t) {
        const cab = cab0 && cab0.v === 1 && cab0.titles && Array.isArray(cab0.recent) ? JSON.parse(JSON.stringify(cab0)) : ptCabinetEmpty();
        const c = ptChampion(t);
        if (c === null || cab.recent.some(r => r.id === t.id)) return cab;
        const name = t.slots[c].name, k = ptKey(name);
        const row = cab.titles[k] || (cab.titles[k] = { name, 4: 0, 8: 0, 16: 0 });
        row.name = name;
        row[t.size]++;
        cab.recent.unshift({ id: t.id, name: t.name, date: Date.now(), players: t.slots.length, size: t.size, champ: name });
        cab.recent = cab.recent.slice(0, PT_RECENT);
        return cab;
    }
    function ptCabinetRows(cab) {
        return Object.keys((cab && cab.titles) || {}).map(k => {
            const r = cab.titles[k];
            return { name: r.name, 4: r[4] || 0, 8: r[8] || 0, 16: r[16] || 0, total: (r[4] || 0) + (r[8] || 0) + (r[16] || 0) };
        }).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    }

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — CAMERA (v2)
    // ═══════════════════════════════════════════════════════════════════
    // Poses, projection and unprojection, plus the director that moves between them.
    //   chase      over the cue, behind the cue ball; lean 0–100 runs the Cue / Stand / High stops
    //              (PC_CHASE, in ball diameters), dolly-zoomed toward far targets
    //   broadcast  high over the table, framed like 2D; eased to while balls run
    //   survey     the whole table from the shooter's side at 58° (Stay 3D while balls run)
    //   ortho      the 2D top-down view, 8 px margin
    // World frame is the physics frame (right-handed, so unlike the design's y-down
    // frame the 3D view is not mirrored). Screen space is CSS px, y down. Pure: no DOM.

    const PC_NEAR = 4;                 // near plane, table units in front of the eye
    const PC_MARGIN = 8;               // 2D fit margin, px

    const pcLerp = (a, b, t) => a + (b - a) * t;
    const pcLerp3 = (a, b, t) => [pcLerp(a[0], b[0], t), pcLerp(a[1], b[1], t), pcLerp(a[2], b[2], t)];

    // Outer size, rails included.
    function pcTableExtent(cfg) {
        return { OX: cfg.halfLength + cfg.railWidth, OY: cfg.halfWidth + cfg.railWidth };
    }

    // The rail top wide shots fit: the table's own (snooker), else R + 2 (pool's 16).
    const pcRailTop = cfg => (cfg.railZ !== undefined ? cfg.railZ : cfg.ballR + 2);

    // Lean stops Cue / Stand / High: elevation (°), eye distance (ball diameters), cue ball below centre (·H).
    const PC_LEAN_AT = [0, 45, 100];
    const PC_CHASE = { phi: [12, 27, 50], dist: [7, 11, 16], drop: [0.08, 0.15, 0.2] };
    const PC_CHASE_F = 1.25;           // focal length, ·H
    // Dolly-zoom on far targets: focus (ball diameters) from..to maps zoom 1..max (fading out toward High).
    // Framing may undo it but never goes wider than 1 (the user: widening sends the pockets far away).
    const PC_ZOOM = { from: 6, to: 26, max: 1.7 };
    const PC_DROP_MAX = 0.27;          // the cue ball may sink this far to keep the target in view
    const PC_FAR_TOP = 0.16;           // the shot's far end (rail, pocket) sits at least this far down, ·H
    // Far points count inside a cone round the aim (|across| ≤ CONE·along), fading out over its outer FADE,
    // so a pocket drifting in or out never makes the view jump.
    const PC_FAR_CONE = 0.5, PC_FAR_FADE = 0.7;
    const PC_PULL_MAX = 4;             // the eye may pull back to this many times the stop's distance

    // Bridging off the cushion: near a rail the cue rises to rest on fingers above the rail top, and the eye stays over it.
    const PC_CUE_SLOPE = 0.1;          // the cue's own rise, per unit back from the ball
    const PC_BRIDGE = { up: 0.8, back: 1 };   // fingers above the rail top, hand in from its inner edge (·R)
    const PC_EYE_OVER = 6 * Math.PI / 180;    // the eye's elevation over the cue's

    // The cue's slope at the ball: its own, or steeper to clear the rail behind it.
    function pcCueRise(cue, aim, cfg) {
        if (!cfg || !cue) return PC_CUE_SLOPE;
        const R = cfg.ballR, K = R / 14, IX = cfg.halfLength + cfg.cushionWidth, IY = cfg.halfWidth + cfg.cushionWidth;
        const bx = -Math.cos(aim), by = -Math.sin(aim);
        const tx = bx > 1e-9 ? (IX - cue[0]) / bx : bx < -1e-9 ? (IX + cue[0]) / -bx : Infinity;
        const ty = by > 1e-9 ? (IY - cue[1]) / by : by < -1e-9 ? (IY + cue[1]) / -by : Infinity;
        const tB = Math.max(2 * R, Math.min(tx, ty) + PC_BRIDGE.back * R);
        return Math.max(PC_CUE_SLOPE, (pcRailTop(cfg) + PC_BRIDGE.up * R - R - 1.5 * K) / (tB - R));
    }

    function pcLeanLerp(v, lean) {
        const l = Math.max(0, Math.min(100, lean)), A = PC_LEAN_AT;
        const i = l <= A[1] ? 0 : 1;
        return pcLerp(v[i], v[i + 1], (l - A[i]) / (A[i + 1] - A[i]));
    }
    const pcZoom = (focus, D) => (focus > 0 ? 1 + (PC_ZOOM.max - 1) * Math.max(0, Math.min(1, (focus / D - PC_ZOOM.from) / (PC_ZOOM.to - PC_ZOOM.from))) : 1);

    // A perspective pose: eye, target, up hint and focal length. Sized in ball diameters, so
    // snooker frames like pool. focus: cue ball to contact, table units (none: no zoom).
    // far: [[along, across], …] aim-frame points (the far rail, the object ball's pocket) kept in view.
    // clear: px at the top the HUD's header takes (0 without one); the same in the poses below.
    function pcChase(cue, aim, lean, W, H, cfg, focus, far, clear) {
        const R = cfg ? cfg.ballR : 14, D = 2 * R, lean0 = Math.max(0, Math.min(100, lean));
        const z0 = 1 + (pcZoom(focus, D) - 1) * (1 - lean0 / 100);
        const phi = Math.max(pcLeanLerp(PC_CHASE.phi, lean0) * Math.PI / 180, Math.atan(pcCueRise(cue, aim, cfg)) + PC_EYE_OVER), dist0 = pcLeanLerp(PC_CHASE.dist, lean0) * D, drop0 = pcLeanLerp(PC_CHASE.drop, lean0);
        let z = z0, u = 1, drop, F, back, up;
        // [along, across, pad, top, side room]; a far point's demands ease in with its cone weight.
        const m = { side: PC_SURVEY_MARGIN.side, top: Math.max(PC_SURVEY_MARGIN.top, clear || 0) }, pts = [];
        if (focus > 0) pts.push([focus, 0, 1.6 * R, m.top, W / 2 - m.side]);
        (far || []).forEach(([a, s]) => {
            const t = Math.max(0, Math.min(1, (PC_FAR_CONE * a - Math.abs(s)) / (PC_FAR_FADE * PC_FAR_CONE * a))), k = t * t * (3 - 2 * t);
            if (a > 0 && k > 0) pts.push([a, s, 2 * R, Math.max(m.top, PC_FAR_TOP * H) - (1 - k) * H / 2, W / 2 - m.side + (1 - k) * W / 2]);
        });
        // Keep the contact below the top overlays and the far end in the middle, at the stop's own angle and
        // never wider than its lens: sink the cue ball, then pull back along the shot (up to PC_PULL_MAX),
        // then undo the far-target zoom. Solved, not stepped, so the view moves smoothly as the aim sweeps.
        const fits = (uu, zz) => {
            F = PC_CHASE_F * H * zz; back = dist0 * zz * uu * Math.cos(phi); up = dist0 * zz * uu * Math.sin(phi);
            let lim = Infinity;
            for (const [a, , pad, top] of pts) lim = Math.min(lim, Math.atan(up / (back + a)) + Math.atan((H / 2 - top - pad * F / (back + a)) / F));
            const want = lim < phi ? Math.tan(phi - lim) * F / H : 0;
            drop = Math.max(drop0, Math.min(PC_DROP_MAX, want));
            const p0 = phi - Math.atan(drop * H / F);
            return want <= PC_DROP_MAX && pts.every(([a, s, pad, , room]) => Math.abs(s) + pad <= room * ((back + a) * Math.cos(p0) + up * Math.sin(p0)) / F);
        };
        // The value in [lo, hi] nearest `from` that passes; the far end when nothing does.
        const seek = (from, to, pass) => {
            if (pass(from)) return from;
            if (!pass(to)) return to;
            for (let i = 0; i < 24; i++) { const mid = (from + to) / 2; if (pass(mid)) to = mid; else from = mid; }
            return to;
        };
        if (pts.length) {
            u = seek(1, PC_PULL_MAX, uu => fits(uu, z0));
            if (u === PC_PULL_MAX) z = seek(z0, 1, zz => fits(u, zz));
        }
        fits(u, z);
        const pitch = phi - Math.atan(drop * H / F);
        const d = [Math.cos(aim), Math.sin(aim)];
        const eye = [cue[0] - d[0] * back, cue[1] - d[1] * back, R + up];
        const f = [d[0] * Math.cos(pitch), d[1] * Math.cos(pitch), -Math.sin(pitch)];
        const k = eye[2] / Math.sin(pitch);       // where the centre ray meets the felt
        return { kind: 'persp', eye, target: [eye[0] + f[0] * k, eye[1] + f[1] * k, 0], up: [0, 0, 1], F, W, H };
    }

    // Straight down, screen-up = +y. The long focal length keeps it near
    // orthographic, so the cut to and from 2D barely moves anything.
    function pcBroadcast(W, H, cfg, clear) {
        const { OX, OY } = pcTableExtent(cfg);
        const F = 4 * H, top = pcRailTop(cfg), c = clear || 0;    // fit the rail top
        const h = top + F * Math.max(OX / (W / 2 - PC_MARGIN), OY / ((H - c) / 2 - PC_MARGIN)), y = c / 2 * h / F;
        return { kind: 'persp', eye: [0, y, h], target: [0, y, 0], up: [0, 1, 0], F, W, H };
    }

    // Standing up after the shot: facing the way it went, high and pulled back
    // so the whole table fits, centred on its projected bounds.
    const PC_SURVEY_PITCH = 58 * Math.PI / 180;
    // px kept clear; the top also clears the camera toggle and group pill
    const PC_SURVEY_MARGIN = { side: 14, top: 52, bottom: 14 };
    const PC_APRON_Z = -46;            // the apron's bottom edge, as the renderer draws it

    function pcSurvey(aim, W, H, cfg, clear) {
        const { OX, OY } = pcTableExtent(cfg);
        const top = pcRailTop(cfg), F = 1.1 * H, m = Object.assign({}, PC_SURVEY_MARGIN, clear > PC_SURVEY_MARGIN.top ? { top: clear } : null);
        const cx = W / 2, cy = (m.top + H - m.bottom) / 2;     // the middle of the clear box
        const corners = [];
        [top, PC_APRON_Z].forEach(z => [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => corners.push([a * OX, b * OY, z])));
        const back = [-Math.cos(aim) * Math.cos(PC_SURVEY_PITCH), -Math.sin(aim) * Math.cos(PC_SURVEY_PITCH), Math.sin(PC_SURVEY_PITCH)];
        const at = (T, d) => ({ kind: 'persp', eye: [T[0] + back[0] * d, T[1] + back[1] * d, back[2] * d], target: T, up: [0, 0, 1], F, W, H });
        const bounds = pose => {
            const v = pcView(pose);
            let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
            for (const c of corners) {
                const p = pcProject(v, c);
                if (!p) return null;
                x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
            }
            return { v, x0, x1, y0, y1 };
        };
        const fits = b => b && b.x1 - b.x0 <= W - 2 * m.side && b.y1 - b.y0 <= H - m.top - m.bottom;
        let T = [0, 0, 0], d = 1000;
        for (let pass = 0; pass < 3; pass++) {
            let lo = 150, hi = 8000;
            for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (fits(bounds(at(T, mid)))) hi = mid; else lo = mid; }
            d = hi;
            // Slide over the felt until the bounds sit mid clear box.
            const b = bounds(at(T, d));
            const p = b.v.unproject((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, 0), q = b.v.unproject(cx, cy, 0);
            if (p && q) T = [T[0] + p[0] - q[0], T[1] + p[1] - q[1], 0];
        }
        return at(T, d);
    }

    function pcOrtho(W, H, cfg) {
        const { OX, OY } = pcTableExtent(cfg);
        return { kind: 'ortho', s: Math.min((W - 2 * PC_MARGIN) / (2 * OX), (H - 2 * PC_MARGIN) / (2 * OY)), W, H };
    }

    // Heading, elevation and distance of the eye around its target (upright poses).
    function pcOrbit(pose) {
        const o = pcSub(pose.eye, pose.target), d = Math.hypot(o[0], o[1], o[2]);
        return { az: Math.atan2(o[1], o[0]), el: Math.asin(o[2] / d), d };
    }
    const pcUpright = p => p.up[0] === 0 && p.up[1] === 0 && p.up[2] === 1;

    // Perspective poses blend; ortho cuts at the midpoint. Two upright poses
    // orbit the short way round rather than cutting across the table.
    function pcBlend(a, b, t) {
        if (t <= 0) return a;
        if (t >= 1) return b;
        if (a.kind !== 'persp' || b.kind !== 'persp') return t < 0.5 ? a : b;
        if (pcUpright(a) && pcUpright(b)) {
            const A = pcOrbit(a), B = pcOrbit(b);
            let da = B.az - A.az;
            da -= 2 * Math.PI * Math.round(da / (2 * Math.PI));
            const T = pcLerp3(a.target, b.target, t), az = A.az + da * t, el = pcLerp(A.el, B.el, t);
            const d = Math.exp(pcLerp(Math.log(A.d), Math.log(B.d), t));
            const eye = [T[0] + Math.cos(az) * Math.cos(el) * d, T[1] + Math.sin(az) * Math.cos(el) * d, T[2] + Math.sin(el) * d];
            return { kind: 'persp', eye, target: T, up: [0, 0, 1], F: pcLerp(a.F, b.F, t), W: b.W, H: b.H };
        }
        return {
            kind: 'persp', eye: pcLerp3(a.eye, b.eye, t), target: pcLerp3(a.target, b.target, t),
            up: pcNorm(pcLerp3(a.up, b.up, t)), F: pcLerp(a.F, b.F, t), W: b.W, H: b.H,
        };
    }

    // A view is a pose made usable: toCam (world → camera, z = depth),
    // toScr (camera → [sx, sy, px-per-unit]), project, unproject.
    function pcView(pose) {
        const W = pose.W, H = pose.H;
        if (pose.kind === 'ortho') {
            const s = pose.s;
            return {
                pose, W, H, ortho: true, eye: null,
                right: [1, 0, 0], upv: [0, 1, 0], fwd: [0, 0, -1],
                toCam: p => [p[0], p[1], 1000 - p[2]],
                toScr: c => [W / 2 + s * c[0], H / 2 - s * c[1], s],
                // The point on the plane z = h under a screen pixel.
                unproject: (sx, sy) => [(sx - W / 2) / s, (H / 2 - sy) / s],
                toViewer: () => [0, 0, 1],
            };
        }
        const eye = pose.eye, F = pose.F;
        const f = pcNorm(pcSub(pose.target, eye));
        let r = pcCross(f, pose.up);
        if (Math.hypot(r[0], r[1], r[2]) < 1e-9) r = pcCross(f, [0, 1, 0]);
        r = pcNorm(r);
        const u = pcCross(r, f);
        const toCam = p => { const q = pcSub(p, eye); return [pcDot(q, r), pcDot(q, u), pcDot(q, f)]; };
        return {
            pose, W, H, ortho: false, eye, right: r, upv: u, fwd: f,
            toCam,
            toScr: c => [W / 2 + F * c[0] / c[2], H / 2 - F * c[1] / c[2], F / c[2]],
            unproject: (sx, sy, h) => {
                const a = (sx - W / 2) / F, b = (H / 2 - sy) / F;
                const dir = [r[0] * a + u[0] * b + f[0], r[1] * a + u[1] * b + f[1], r[2] * a + u[2] * b + f[2]];
                if (Math.abs(dir[2]) < 1e-12) return null;
                const t = ((h || 0) - eye[2]) / dir[2];
                return t > 0 ? [eye[0] + dir[0] * t, eye[1] + dir[1] * t] : null;
            },
            toViewer: p => pcNorm(pcSub(eye, p)),
        };
    }

    // World point → [sx, sy, px-per-unit, depth], or null behind the near plane.
    function pcProject(view, p) {
        const c = view.toCam(p);
        if (c[2] < PC_NEAR) return null;
        const s = view.toScr(c);
        return [s[0], s[1], s[2], c[2]];
    }

    // World polygon → screen [[sx, sy], …], near-clipped; under 3 points means nothing to draw.
    function pcPoly(view, pts) {
        const cam = pts.map(view.toCam), out = [];
        for (let i = 0; i < cam.length; i++) {
            const A = cam[i], B = cam[(i + 1) % cam.length];
            const ain = A[2] >= PC_NEAR, bin = B[2] >= PC_NEAR;
            if (ain) out.push(A);
            if (ain !== bin) {
                const t = (PC_NEAR - A[2]) / (B[2] - A[2]);
                out.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1]), PC_NEAR]);
            }
        }
        return out.map(c => { const s = view.toScr(c); return [s[0], s[1]]; });
    }

    // World segment → [[sx, sy], [sx, sy]] clipped at the near plane, or null.
    function pcSeg(view, p, q) {
        let A = view.toCam(p), B = view.toCam(q);
        if (A[2] < PC_NEAR && B[2] < PC_NEAR) return null;
        const cut = (X, Y) => { const t = (PC_NEAR - X[2]) / (Y[2] - X[2]); return [X[0] + t * (Y[0] - X[0]), X[1] + t * (Y[1] - X[1]), PC_NEAR]; };
        if (A[2] < PC_NEAR) A = cut(A, B);
        if (B[2] < PC_NEAR) B = cut(B, A);
        const a = view.toScr(A), b = view.toScr(B);
        return [[a[0], a[1]], [b[0], b[1]]];
    }

    // ── Director ──────────────────────────────────────────────────────
    // Picks each frame's pose and eases between them:
    //   aim     chase (or 2D if picked)
    //   moving  ease to broadcast, or stand up into the survey (Stay 3D)
    //   rest    back to chase; from the survey, after a beat
    //   bih     ball in hand always cuts to 2D
    //   peek    the Eye view: chase from behind the object ball along its line (input.peek)
    // input = { camera: '3d'|'2d', shotCam: 'overhead'|'3d', phase: 'aim'|'moving'|'bih', cue, aim, lean, focus?, far?,
    //           peek?: { at, angle, focus, far } }
    const PC_TWEEN_MS = { moving: 650, aim: 500, survey: 900, back: 750, eye: 750 };
    const PC_SURVEY_DWELL_MS = 450;
    const PC_FOCUS_MS = 250;           // the zoom's low-pass, so sweeping near and far balls doesn't pump
    // Hold Z: a long lens from the same eye (focal ×2.2, ~44° → ~20° tall), turned onto the target.
    const PC_HOLD_ZOOM = 2.2, PC_HOLD_MS = 110;

    function pcDirector(W, H, cfg) {
        return { W, H, cfg, clear: 0, key: null, from: null, t: 1, ms: 1, pose: null, base: null, survey: null, focus: 0, far: null, farKey: 'chase', peekAngle: 0, zoom: 0 };
    }

    // The lens at k (0–1): focal up to PC_HOLD_ZOOM, the centre ray swung onto `at` (none: straight ahead). Eye unmoved.
    function pcHoldZoom(pose, at, k) {
        if (!(k > 0) || !pose || pose.kind !== 'persp') return pose;
        const e = pose.eye, f0 = pcNorm(pcSub(pose.target, e));
        const f = at ? pcNorm(pcLerp3(f0, pcNorm(pcSub(at, e)), k)) : f0;
        // The target stays on the felt, as chase poses keep it.
        const t = f[2] < -1e-6 ? -e[2] / f[2] : Math.hypot(...pcSub(pose.target, e));
        return Object.assign({}, pose, { target: [e[0] + f[0] * t, e[1] + f[1] * t, e[2] + f[2] * t], F: pose.F * (1 + (PC_HOLD_ZOOM - 1) * k) });
    }
    // The focal scale now: 1, up to PC_HOLD_ZOOM while Z is held.
    const pcZoomNow = dir => 1 + (PC_HOLD_ZOOM - 1) * pcEase((dir && dir.zoom) || 0);

    // The Eye view applies: aiming in 3D with a peek handed in.
    const pcPeekOn = input => !!input.peek && input.phase === 'aim';

    // Eases dir.focus, dir.far (and the Eye view's angle) toward the input's; snaps within half a unit
    // so the pose comes to rest, and on a switch between the cue and Eye views.
    function pcFocus(dir, input, dtMs) {
        const k = typeof dtMs === 'number' ? 1 - Math.exp(-dtMs / PC_FOCUS_MS) : 1;
        const ease = (v, to, fresh) => { if (fresh) return to; const n = v + (to - v) * k; return Math.abs(to - n) < 0.5 ? to : n; };
        const pk = pcPeekOn(input) ? input.peek : null, mode = pk ? 'peek' : 'chase', snap = dir.farKey !== mode, src = pk || input;
        dir.farKey = mode;
        const f = src.focus;
        if (f > 0) dir.focus = ease(dir.focus, f, snap || !(dir.focus > 0));
        if (pk) {
            let d = pk.angle - dir.peekAngle;
            d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
            dir.peekAngle = snap || Math.abs(d * (1 - k)) < 1e-3 ? pk.angle : dir.peekAngle + d * k;
        }
        const far = src.far;
        if (!far || !far.length) { dir.far = null; return; }
        const fresh = snap || !dir.far || dir.far.length !== far.length;
        dir.far = far.map((p, i) => p.map((v, j) => ease(fresh ? v : dir.far[i][j], v, fresh)));
    }

    function pcTarget(dir, input) {
        const two = input.camera === '2d' || input.phase === 'bih';
        // The Eye view comes first: in 2D too it swings into 3D behind the target ball.
        // Z's zoom centres the target: the contact (the Eye view: the pocket), else the rail ahead.
        const R = dir.cfg ? dir.cfg.ballR : 14;
        const ahead = (o, a) => { const s = dir.focus > 0 ? dir.focus : dir.far && dir.far[0] ? dir.far[0][0] : 0; return s > 0 ? [o[0] + Math.cos(a) * s, o[1] + Math.sin(a) * s, R] : null; };
        if (pcPeekOn(input)) return { key: 'peek', zoomAt: ahead(input.peek.at, dir.peekAngle), pose: pcChase(input.peek.at, dir.peekAngle, input.lean, dir.W, dir.H, dir.cfg, dir.focus, dir.far, dir.clear) };
        if (two) return { key: 'ortho', pose: pcOrtho(dir.W, dir.H, dir.cfg) };
        if (input.phase === 'moving') {
            if (input.shotCam !== '3d') return { key: 'broadcast', pose: pcBroadcast(dir.W, dir.H, dir.cfg, dir.clear) };
            // Stay in 3D: face the way the shot was played, fixed for the whole shot.
            if (dir.key !== 'survey') dir.survey = pcSurvey(input.aim, dir.W, dir.H, dir.cfg, dir.clear);
            return { key: 'survey', pose: dir.survey };
        }
        return { key: 'chase', zoomAt: ahead(input.cue, input.aim), pose: pcChase(input.cue, input.aim, input.lean, dir.W, dir.H, dir.cfg, dir.focus, dir.far, dir.clear) };
    }

    // Advances by dtMs. A chase target is live (follows aim, lean and focus), so the
    // blend heads where the camera should be now, not where it was.
    function pcDirect(dir, input, dtMs) {
        pcFocus(dir, input, dtMs);
        const tg = pcTarget(dir, input);
        if (dir.key !== tg.key) {
            // 2D ↔ the Eye view swings through the broadcast pose (2D's look in perspective), not a cut.
            const viaTop = !!dir.pose && ((dir.key === 'ortho' && tg.key === 'peek') || (dir.key === 'peek' && tg.key === 'ortho'));
            const cut = !viaTop && (!dir.pose || tg.key === 'ortho' || dir.key === 'ortho');
            const fromSurvey = dir.key === 'survey';
            // A soft shot barely stood up, so it gets a shorter beat back.
            const risen = fromSurvey ? pcEase(dir.t) : 0;
            dir.from = viaTop && dir.key === 'ortho' ? pcBroadcast(dir.W, dir.H, dir.cfg) : dir.base || dir.pose;
            dir.down = viaTop && tg.key === 'ortho';
            dir.key = tg.key;
            dir.ms = viaTop ? PC_TWEEN_MS.eye : tg.key === 'broadcast' ? PC_TWEEN_MS.moving : tg.key === 'survey' ? PC_TWEEN_MS.survey
                : fromSurvey ? PC_TWEEN_MS.back : PC_TWEEN_MS.aim;
            // A negative t is the beat: the pose stays put until t passes 0.
            dir.t = cut ? 1 : fromSurvey && tg.key === 'chase' ? -PC_SURVEY_DWELL_MS * risen / dir.ms : 0;
        } else {
            dir.t = Math.min(1, dir.t + (dtMs || 0) / dir.ms);
        }
        // Back down into 2D: blend to the broadcast, and cut to 2D when it lands.
        const to = dir.down && dir.t < 1 ? pcBroadcast(dir.W, dir.H, dir.cfg) : tg.pose;
        dir.base = dir.t >= 1 ? tg.pose : pcBlend(dir.from, to, pcEase(dir.t));
        // Z's zoom eases in and out over the unzoomed pose, so blends never start from a long lens.
        const want = input.zoom && (tg.key === 'chase' || tg.key === 'peek') ? 1 : 0;
        const zk = typeof dtMs === 'number' ? 1 - Math.exp(-dtMs / PC_HOLD_MS) : 1;
        const z0 = dir.zoom || 0;
        dir.zoom = Math.abs(want - z0) < 1e-3 ? want : z0 + (want - z0) * zk;
        dir.pose = pcHoldZoom(dir.base, tg.zoomAt, pcEase(dir.zoom));
        return dir.pose;
    }

    function pcResize(dir, W, H) {
        dir.W = W; dir.H = H; dir.key = null; dir.pose = null; dir.base = null;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — CUES
    // ═══════════════════════════════════════════════════════════════════
    // The cue collection (POOL_V2_PLAN.md, Cues): the design's materials and cues as data,
    // their stats and mastery levels, and pqDraw, the one renderer for the table and the picker.

    // Materials: [base, shadow edge, highlight line], then the average colour and the rod width
    // (px) under which the texture is drawn as that average, then the texture (sizes in mm).
    // Mirror metal and neon carry their own shading across the rod (PQ_OWN).
    const PQ_MATS = {
        tipBlue: ['#3E73B8', '#22447A', '#7FA5DA'], tipBrown: ['#7A5233', '#42291A', '#A67E5A'], ferrule: ['#F1ECE0', '#BDB4A1', '#FFFFFF'],
        brassFerr: ['#C9A55A', '#7D6128', '#F3DE9E'], lacquer: ['#1A1B1D', '#060607', '#5A5D62'], rubber: ['#1C1D1F', '#0B0B0C', '#3A3C40'],
        brass: ['#C8A050', '#7A5C22', '#F5E2A6'], silver: ['#C9CDD2', '#7C838C', '#FFFFFF'], turquoise: ['#3FB5A9', '#1E6E66', '#8BE0D5'],
        maple: ['#E8D3A6', '#B08C5C', '#FAF0D8', '#E2CB9C', 28, { t: 'grain', c: '#CDAE78', w: 0.25, s: 1.6, wave: 0.6 }],
        birdseye: ['#E4C998', '#A9824F', '#F7E8C8', '#DCC08D', 36, { t: 'grain', c: '#C9A56E', w: 0.25, s: 1.8, wave: 0.5, eye: '#8E6A3A', eyeR: 0.55 }],
        ebony: ['#1E1A18', '#0A0908', '#4A423D', '#201C1A', 44, { t: 'grain', c: '#332C27', w: 0.3, s: 2.2, wave: 0.3 }],
        rosewood: ['#5E2A1C', '#30120A', '#8E4C36', '#52241A', 22, { t: 'stripe', c: '#2A0F08', w: 0.8, s: 3.0, wave: 1.8 }],
        tulipwood: ['#D98A6A', '#9A5034', '#F2B79C', '#D07F60', 22, { t: 'stripe', c: '#B9654A', w: 0.7, s: 2.8, wave: 1.2 }],
        ash: ['#E7D7B4', '#AE9568', '#F8EFD9', '#DFCDA6', 30, { t: 'ash', c: '#C3A675', w: 0.35, s: 3.0, ang: 26 }],
        walnut: ['#3B2318', '#1C0F09', '#6A4634', '#36201A', 36, { t: 'grain', c: '#2A170E', w: 0.4, s: 2.0, wave: 0.6 }],
        linenBlack: ['#1F2023', '#0B0B0C', '#44464B', '#26282B', 40, { t: 'linen', c: '#3A3C41', p: 0.9 }],
        linenNavy: ['#2F4060', '#152035', '#6A7FA3', '#56647E', 40, { t: 'linen', c: '#C8CED8', p: 0.9 }],
        pebble: ['#6B4529', '#33200F', '#9C7150', '#603D24', 40, { t: 'pebble', c: '#4E301A', size: 0.9 }],
        lizardBlk: ['#2A2C2F', '#0D0E0F', '#5C6066', '#232528', 40, { t: 'lizard', c: '#121315', size: 1.8 }],
        stitchBlk: ['#1D1C1B', '#0A0A09', '#4A4744', '#2A2826', 28, { t: 'stitched', c: '#E9DFC8', s: 3.2 }],
        carbon: ['#1E2023', '#08090A', '#6E757D', '#24272B', 14, { t: 'carbon', c: '#30343A', c2: '#121315', cell: 1.6 }],
        pearl: ['#EDE7DE', '#B7AFA4', '#FFFFFF', '#ECE9E2', 0, { t: 'pearl', c: '#E4EEF0', c2: '#F2E4EC', c3: '#E7ECD6' }],
        abalone: ['#4F8A86', '#234240', '#BFE3D6', '#5A8580', 0, { t: 'pearl', c: '#3E8E8A', c2: '#7A5BA8', c3: '#6FA65A' }],
        malachite: ['#1F7A52', '#0C3E28', '#6CCB9C', '#1D7049', 14, { t: 'bands', c: '#0B4A30', s: 2.4 }],
        // Polished metal: a dark horizon c, a white-hot line c2, a mid tone c3.
        chrome: ['#B4BDC7', '#2E343B', '#FFFFFF', '#A9B2BC', 4, { t: 'mirror', c: '#2A3038', c2: '#FFFFFF', c3: '#9AA4AF' }],
        goldPol: ['#E0B547', '#5E420A', '#FFF7D6', '#D8AC40', 4, { t: 'mirror', c: '#5A3D08', c2: '#FFF8DE', c3: '#C99528' }],
        copper: ['#C9794A', '#4E220C', '#FFE2CC', '#BF6F42', 4, { t: 'mirror', c: '#4A200C', c2: '#FFE8D6', c3: '#A9592E' }],
        anodViolet: ['#6E4FD0', '#2A1A62', '#CDBBFF', '#6A4CC6', 18, { t: 'brushed', c: '#A58EF5', p: 0.3, s: 40 }],
        filigree: ['#121214', '#040405', '#6A6456', '#3A3122', 16, { t: 'filigree', c: '#E6BD52', size: 9, w: 0.5 }],
        dragon: ['#15120E', '#050403', '#6E6248', '#56451F', 16, { t: 'scales', c: '#EDC458', c2: '#8A6A22', size: 8 }],
        // Neon: edge, colour and a white-hot core across the rod, lit on every side; never a glow outside it.
        neonCyan: ['#1AD4F2', '#0B6A80', '#E8FDFF', '#46DEF5', 0, { t: 'neon', core: '#F2FEFF', c: '#1AD4F2', edge: '#0A5266' }],
        neonMagenta: ['#FF3DC8', '#7A145E', '#FFE6F7', '#FF5CD0', 0, { t: 'neon', core: '#FFF2FB', c: '#FF3DC8', edge: '#5E0C46' }],
        circuit: ['#2F353B', '#0E1013', '#77818B', '#33404A', 16, { t: 'circuit', c: '#3CC6DC', pad: '#B4F4FF', seam: '#121518', cell: 5 }],
        holo: ['#CFC8EE', '#5E5294', '#FFFFFF', '#C2BCE6', 10, { t: 'holo', c: '#FF9ADF', c2: '#86ECFF', c3: '#FFF29A', c4: '#B896FF', s: 36 }],
        galaxy: ['#160F3A', '#060416', '#6A5CC0', '#2C1E62', 12, { t: 'galaxy', c: '#FF3DC8', c2: '#1AD4F2', star: '#FFFFFF', s: 16 }],
        magma: ['#2A0E07', '#0D0402', '#7A3418', '#8A2E10', 14, { t: 'magma', c: '#FF6A18', core: '#FFD86A', s: 10 }],
    };
    // Sections: [from %, to %, material, part], measured from the tip; a named part can catch the sheen.
    const pqStd = (sh, joint, fore, wrap, butt, ferr) => [[0, 0.9, 'tipBlue'], [0.9, 2.5, ferr || 'ferrule'], [2.5, 50, sh, 'shaft'],
        [50, 51.5, joint, 'joint'], [51.5, 72, fore, 'forearm'], [72, 90, wrap], [90, 99, butt, 'butt'], [99, 100, 'rubber']];
    // Points and splices point at the tip, edged by veneers (outside in, [colour or material, mm]).
    const pqPts = (n, apex, w, core, veneers, o) => Object.assign({ n, apex, base: 71.5, rot: 0, w, core, veneers }, o);
    // Inlays set around the rod at a % of its length: diamond, window or dot, size in mm.
    const pqIn = (at, n, shape, size, mat, rot) => ({ at, n, shape, size, mat, rot: rot || 0 });
    // bars: [power, aim, spin, time] at level 1 and at level 5. Rarity sets how strong a mastered
    // cue is, scaled as 8 Ball Pool's are (the user, 2026-10-13): see PQ_RARITY. A cue keeps its
    // character in its best bar, and the rarer it is, the more its levels add.
    // need: [game, tier, wins for levels 2, 3, 4 and 5]: the better the cue, the harder its wins
    // and the longer its climb (the user, 2026-10-05). See pqCounts.
    // The look by rarity (the design's rarity ladder, 2026-10-15): Common is plain wood, Rare one
    // exotic accent, Epic exotic surfaces and a slow 9 s sheen, Legendary nothing that reads as
    // wood and its own sheen. sheen: c [core, fringe, second fringe], s seconds a cycle, band % of
    // the cue, and the parts it crosses (joint, shaft, forearm, butt, rings, points, windows, inlays).
    const PQ_SET = [
        { id: 'standard', name: 'Standard', cond: 'Always yours · the house cue', blurb: 'Maple shaft · black linen wrap', rarity: 'common', bars: [[4, 4, 4, 4], [5, 5, 5, 5]], need: ['pool', 'easy', [5, 7, 10, 15]],
            sections: pqStd('maple', 'brass', 'lacquer', 'linenBlack', 'walnut') },
        { id: 'tulipwood', name: 'Tulipwood', cond: 'Team Player · join the leaderboard', ach: 'teamPlayer', blurb: 'Tulipwood forearm · navy linen', rarity: 'common', bars: [[5, 5, 4, 4], [6, 6, 6, 6]], need: ['pool', 'easy', [5, 7, 11, 16]],
            sections: pqStd('maple', 'silver', 'tulipwood', 'linenNavy', 'tulipwood'), rings: [[72, 0.8, 'silver'], [90, 0.8, 'silver']] },
        { id: 'birdseye', name: 'Birdseye', cond: 'Office Gamer · earn XP in 50 game sessions', ach: 'gamer', blurb: 'Birdseye maple · pearl windows', rarity: 'rare', bars: [[5, 6, 5, 5], [7, 8, 7, 7]], need: ['pool', 'normal', [5, 8, 11, 16]],
            sections: pqStd('maple', 'ebony', 'birdseye', 'pebble', 'birdseye'), rings: [[51.5, 0.8, 'brass'], [72, 0.8, 'brass'], [90, 0.8, 'brass'], [98.5, 0.8, 'brass']],
            inlays: [pqIn(61.5, 4, 'window', 14, 'pearl'), pqIn(94.5, 4, 'window', 10, 'pearl', 45)] },
        { id: 'ember', name: 'Ember', cond: 'On Fire · keep a 7-day work streak', ach: 'streak7', blurb: 'Magma forearm · copper rings', rarity: 'rare', bars: [[7, 5, 3, 5], [10, 7, 6, 6]], need: ['pool', 'normal', [5, 8, 12, 17]],
            sections: pqStd('maple', 'copper', 'magma', 'lizardBlk', 'magma'), rings: [[51.5, 1, 'copper'], [72, 1.4, 'copper'], [90, 1.4, 'copper'], [98.5, 1, 'copper']],
            points: [pqPts(4, 55, 0.72, 'ebony', [['copper', 0.7]])] },
        { id: 'rosewood6', name: 'Rosewood Six', cond: 'Level 25 · reach level 25', ach: 'level25', blurb: '6 rosewood points · pearl windows', rarity: 'rare', bars: [[4, 7, 5, 6], [6, 10, 6, 8]], need: ['pool', 'hard', [5, 8, 12, 17]],
            sections: pqStd('maple', 'silver', 'maple', 'stitchBlk', 'rosewood'), rings: [[72, 0.8, 'silver'], [90, 0.8, 'silver']],
            points: [pqPts(6, 53, 0.82, 'rosewood', [['#121212', 0.5], ['#2C6E49', 0.5], ['#F2EEE4', 0.5]], { inlay: { shape: 'window', mat: 'pearl', size: 9, at: 0.4 } })],
            inlays: [pqIn(94.5, 6, 'dot', 5, 'pearl')] },
        { id: 'carbonfin', name: 'Carbon Fin', cond: 'Pool Shark · win 100 pool games against the CPU', ach: 'poolShark', blurb: 'Carbon · chrome fins · cyan neon', rarity: 'epic', bars: [[6, 5, 7, 5], [9, 7, 10, 7]], need: ['pool', 'hard', [5, 9, 13, 18]],
            sections: pqStd('carbon', 'chrome', 'carbon', 'circuit', 'carbon', 'chrome'), rings: [[72, 1.6, 'neonCyan'], [90, 1, 'chrome'], [98.5, 1, 'chrome']],
            points: [pqPts(4, 54, 0.62, 'chrome', [['#0A0B0C', 0.6]])], inlays: [pqIn(94.5, 4, 'diamond', 8, 'chrome', 45)],
            sheen: { c: ['#EFFCFF', '#7FE3F5'], s: 9, band: 4, on: 'joint rings points inlays' } },
        { id: 'malachite', name: 'Malachite', cond: 'Called It · beat the Pro pool CPU', ach: 'calledIt', blurb: 'Malachite · gold · turquoise', rarity: 'epic', bars: [[5, 7, 6, 5], [7, 9, 9, 8]], need: ['pool', 'hard', [5, 9, 13, 18]],
            sections: pqStd('maple', 'goldPol', 'malachite', 'lizardBlk', 'malachite'), rings: [[72, 1.2, 'goldPol'], [90, 1.2, 'goldPol'], [98.5, 1, 'goldPol']],
            points: [pqPts(4, 54, 0.55, 'ebony', [['goldPol', 0.6]], { rot: 45, inlay: { shape: 'window', mat: 'turquoise', size: 9, at: 0.42 } })],
            inlays: [pqIn(94.5, 4, 'window', 10, 'turquoise')], sheen: { c: ['#FFF9E2', '#8FE3B8'], s: 9, band: 4, on: 'joint rings windows inlays' } },
        { id: 'centuryash', name: 'Century Ash', cond: 'Century · make a century break against the snooker CPU', ach: 'snookerCentury', blurb: 'Ash · gold and abalone splices', rarity: 'epic', bars: [[5, 8, 5, 6], [8, 10, 8, 8]], need: ['snooker', 'hard', [5, 9, 14, 19]],
            sections: [[0, 0.9, 'tipBrown'], [0.9, 2.5, 'brassFerr'], [2.5, 70, 'ash'], [70, 99, 'ebony'], [99, 100, 'rubber']],
            rings: [[70, 2.4, 'abalone'], [76, 1, 'goldPol'], [98.5, 1, 'goldPol']],
            points: [pqPts(4, 40, 0.92, 'ebony', [['goldPol', 0.6], ['#121212', 0.4]], { base: 70 }), pqPts(4, 61, 0.6, 'abalone', [['goldPol', 0.5]], { base: 70, rot: 45 })],
            inlays: [pqIn(95, 4, 'window', 10, 'abalone')], sheen: { c: ['#FFFBEF', '#DCC48C'], s: 9, band: 4, on: 'rings points inlays' } },
        { id: 'crown', name: 'Black Crown', cond: 'Maximum · make a 147 against the snooker CPU', ach: 'snookerMaximum', blurb: 'Gold filigree · dragon-scale wrap', rarity: 'legendary', bars: [[7, 7, 6, 6], [10, 10, 9, 8]], need: ['snooker', 'pro', [5, 10, 14, 19]],
            sections: pqStd('lacquer', 'goldPol', 'filigree', 'dragon', 'filigree', 'brassFerr'), rings: [[51.5, 1.2, 'goldPol'], [72, 1.6, 'goldPol'], [90, 1.6, 'goldPol'], [98.5, 1.2, 'goldPol']],
            points: [pqPts(6, 56, 0.7, 'goldPol', [['goldPol', 0.4], ['#050506', 0.9]], { inlay: { shape: 'window', mat: 'pearl', size: 7, at: 0.3 } })],
            inlays: [pqIn(94.5, 6, 'diamond', 8, 'goldPol')], sheen: { c: ['#FFF6DE', '#E9C46A'], s: 7, band: 6, on: 'joint rings points windows inlays' } },
        { id: 'collector', name: 'Collector', cond: 'Master 5 cues', blurb: 'Galaxy · holo shaft · neon points', rarity: 'legendary', bars: [[8, 7, 7, 6], [10, 10, 10, 10]], need: ['snooker', 'pro', [5, 10, 15, 20]],
            sections: pqStd('holo', 'chrome', 'galaxy', 'anodViolet', 'galaxy', 'chrome'), rings: [[51.5, 1.4, 'neonMagenta'], [72, 1.6, 'neonCyan'], [90, 1.6, 'neonMagenta'], [98.5, 1, 'chrome']],
            points: [pqPts(2, 55, 0.5, 'neonMagenta', [['chrome', 0.6]], { rot: -45 }), pqPts(2, 55, 0.5, 'neonCyan', [['chrome', 0.6]], { rot: 45 })],
            inlays: [pqIn(94.5, 4, 'diamond', 8, 'neonCyan', 45)], sheen: { c: ['#FFFFFF', '#FF7AD9', '#6FE6FF'], s: 6, band: 8, on: 'joint shaft forearm butt rings points inlays' } },
    ];
    // Rarity, as 8 Ball Pool's collection shows it: [label, the fewest and most bar points a
    // mastered cue totals, the lowest bar it keeps]. Its Legendary cues max at 37–40 of 40 (Inferno
    // 10/10/9/8, Excalibur 10/10/10/10), Epic at about 34 (Gengis Khan 9/8/9/8), Rare at about 30.
    const PQ_RARITY = { common: ['Common', 20, 24, 5], rare: ['Rare', 28, 30, 6], epic: ['Epic', 32, 34, 7], legendary: ['Legendary', 36, 40, 8] };
    const PQ_PEEK = { common: 1, rare: 2, epic: 3, legendary: 4 };    // Eye-view peeks a frame
    const PQ_LAND = { epic: 8.1, legendary: 6.48 };                     // landing preview: its blur's radius, in ball radii
    const pqById = id => PQ_SET.find(q => q.id === id) || PQ_SET[0];
    // [length, tip, butt] in ball diameters, and the ball in mm.
    const PQ_GAME = { pool: [25.7, 0.23, 0.52, 57], snooker: [27.6, 0.19, 0.55, 52.5] };
    // Diameter (D) at s = 0..1 from the tip: level through tip and ferrule, a 1.25-power taper,
    // and the bumper at 92 % of the butt.
    function pqDia(G, s) {
        if (s <= 0.025) return G[1];
        if (s >= 0.99) return G[2] * 0.92;
        return G[1] + (G[2] - G[1]) * Math.pow((s - 0.025) / 0.965, 1.25);
    }

    // ── Stats and mastery ─────────────────────────────────────────────
    // Wins against the CPU with a cue raise it a level, but only wins at its tier or above, and
    // for a snooker cue only snooker's (pool cues take snooker wins too: the harder game).
    const PQ_TIERS = ['easy', 'normal', 'hard', 'pro'];
    const pqSteps = q => q.need[2].reduce((out, n) => out.concat(out[out.length - 1] + n), [0]);
    const pqLevel = (wins, q) => pqSteps(q).filter(n => (wins || 0) >= n).length;
    const pqCounts = (q, game, tier) => PQ_TIERS.indexOf(tier) >= PQ_TIERS.indexOf(q.need[1]) && (q.need[0] === 'pool' || game === 'snooker');
    // "Hard+ wins", "Pro snooker wins", or "CPU wins" when any counts.
    function pqNeedText(q) {
        const t = q.need[1], T = t.charAt(0).toUpperCase() + t.slice(1) + (t === 'pro' ? '' : '+');
        return q.need[0] === 'snooker' ? T + ' snooker wins' : t === 'easy' ? 'CPU wins' : T + ' wins';
    }
    // Each bar above or below 4 moves its stat a step: Standard (4/4/4/4) is the game as it was.
    // Steps felt at every level (the user, 2026-10-27: 2.5 % power a bar went unnoticed): +5 % top
    // speed, +12.5 % guideline (half a ball, the cue ball's path too), +7 % spin reach, +10 % shot
    // clock. A 10 is +30 % power, +75 % aim, +42 % spin, +60 % time.
    const PQ_STEP = [0.05, 0.125, 0.07, 0.1];
    // What a level adds, from bars a to bars b: "+5% power · +0.5 ball guideline". The guideline is
    // 4 ball diameters at aim 4 (POOL_GUIDE_FULL).
    const PQ_GAIN = [n => '+' + Math.round(n * PQ_STEP[0] * 100) + '% power', n => '+' + n * PQ_STEP[1] * 4 + ' ball guideline',
        n => '+' + Math.round(n * PQ_STEP[2] * 100) + '% spin', n => '+' + Math.round(n * PQ_STEP[3] * 100) + '% shot clock'];
    const pqGains = (a, b) => [0, 1, 2, 3].filter(i => b[i] > a[i]).map(i => PQ_GAIN[i](b[i] - a[i])).join(' · ');
    // Every level-up adds at least one bar point. (Rounding the straight line from level 1 to 5
    // lost some: a bar gaining 1 moved only at level 3.) The cue's gains are dealt out one at a
    // time, round-robin, its biggest first; level n has round(total × (n − 1) / 4) of them.
    function pqStats(id, wins, level) {
        const q = pqById(id), lv = level || pqLevel(wins, q), bars = q.bars[0].slice();
        const left = q.bars[1].map((v, i) => Math.max(0, v - bars[i])), total = left.reduce((a, b) => a + b, 0);
        const order = [0, 1, 2, 3].sort((a, b) => left[b] - left[a] || a - b), steps = [];
        while (steps.length < total) order.forEach(i => { if (left[i] > 0) { left[i]--; steps.push(i); } });
        steps.slice(0, Math.round(total * (lv - 1) / 4)).forEach(i => { bars[i]++; });
        const m = bars.map((b, i) => 1 + PQ_STEP[i] * (b - 4));
        return { id: q.id, level: lv, bars, power: m[0], aim: m[1], spin: m[2], time: m[3] };
    }
    // The CPU's cue for its tier (the user, 2026-10-05): only power and spin change its play.
    const PQ_CPU = { easy: ['standard', 1], normal: ['tulipwood', 3], hard: ['malachite', 3], pro: ['crown', 5] };
    const pqCpuStats = (tier, game) => {
        const c = tier === 'hard' && game === 'snooker' ? ['centuryash', 3] : PQ_CPU[tier] || PQ_CPU.easy;
        return pqStats(c[0], 0, c[1]);
    };
    const pqMastered = rec => PQ_SET.filter(q => q.id !== 'collector' && pqLevel(rec && rec[q.id], q) >= 5).length;
    // Achievements unlock the designed cues; mastering five unlocks Collector.
    const pqUnlocked = (q, achievements, rec) => (q.ach ? (achievements || []).indexOf(q.ach) >= 0 : q.id !== 'collector' || pqMastered(rec) >= 5);

    // ── The renderer ──────────────────────────────────────────────────
    // A 10-sided rod lit from above: five facets face the viewer. Their edges across the rod's
    // width, and their normals from the viewer toward +w.
    const PQ_EDGES = [0, 0.095, 0.345, 0.655, 0.905, 1];
    const PQ_FACETS = [72, 36, 0, -36, -72].map(d => d * Math.PI / 180);
    const PQ_TILES = new Map();
    const pqMix = (a, b, t) => {
        const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16);
        return '#' + [16, 8, 0].map(s => { const x = (p >> s) & 255; return Math.round(x + (((q >> s) & 255) - x) * t).toString(16).padStart(2, '0'); }).join('');
    };

    // Mirror metal and neon: their own stops across the rod, edge to edge, instead of a texture
    // and the facet shading (the design's mirror and neon fills).
    const PQ_OWN = {
        mirror: T => [[0, T.c3], [0.09, T.c2], [0.17, T.c2], [0.26, T.c3], [0.42, T.c], [0.53, T.c], [0.64, T.c3], [0.76, pqMix(T.c3, T.c2, 0.65)], [0.85, T.c3], [1, T.c]],
        neon: T => [[0, T.edge], [0.2, T.c], [0.37, pqMix(T.c, T.core, 0.6)], [0.45, T.core], [0.55, T.core], [0.63, pqMix(T.c, T.core, 0.6)], [0.8, T.c], [1, T.edge]],
    };

    // A texture's repeating tile, once per material and scale: x along the rod, y across it.
    function pqTile(key, m, q, mk) {
        const id = key + '@' + q;
        if (PQ_TILES.has(id)) return PQ_TILES.get(id);
        const T = m[5], rows = Math.max(1, Math.ceil(6 / (T.s || 6)));
        const size = {
            grain: [24, T.s * rows], ash: [T.s, 8], linen: [T.p, T.p], pebble: [T.size, T.size], lizard: [T.size * 1.2, T.size], stitched: [T.s, 11],
            carbon: [T.cell * 2.83, T.cell * 2.83], bands: [T.s * 8, T.s * 4], pearl: [12, 1], brushed: [T.s, T.p], filigree: [T.size, T.size],
            scales: [T.size * 0.62, T.size], circuit: [T.cell * 12, 24], holo: [T.s, T.s], galaxy: [T.s * 2, 24], magma: [T.s * 2, T.s * 1.5],
        }[T.t === 'stripe' ? 'grain' : T.t];
        const W = Math.max(2, Math.round(size[0] * q)), H = Math.max(2, Math.round(size[1] * q));
        const cv = mk(W, H), c = cv.getContext('2d'), tw = size[0], th = size[1];
        c.scale(W / tw, H / th);
        c.fillStyle = m[0]; c.fillRect(0, 0, tw, th);
        const rgba = (a, hex) => pgRgba(hex || T.c, a);
        const dot = (x, y, r, style) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = style; c.fill(); };
        // A soft round light fading out from its centre, repeated either side so the tile wraps.
        const glow = (x, y, r, stops) => [-tw, 0, tw].forEach(o => {
            const g = c.createRadialGradient(x + o, y, 0, x + o, y, r);
            stops.forEach(s => g.addColorStop(s[0], s[1]));
            dot(x + o, y, r, g);
        });
        const line = (pts, lw, style) => {
            c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0] * tw, p[1] * th) : c.moveTo(p[0] * tw, p[1] * th)));
            c.lineWidth = lw; c.strokeStyle = style; c.stroke();
        };
        // Bands where (x ∓ y) mod L lies in [L/2, L), for twills and weaves.
        const diag = (L, flip, style) => {
            c.fillStyle = style; c.beginPath();
            for (let k = -2; k <= 2; k++) {
                const d1 = k * L + L / 2, d2 = d1 + L / 2, Y = y => (flip ? th - y : y);
                c.moveTo(d1 - L * 3, Y(-L * 3)); c.lineTo(d1 + L * 3, Y(L * 3)); c.lineTo(d2 + L * 3, Y(L * 3)); c.lineTo(d2 - L * 3, Y(-L * 3)); c.closePath();
            }
            c.fill();
        };
        const wave = (y, amp, ph, lw, style) => {
            c.beginPath();
            for (let x = 0; x <= tw + 0.01; x += tw / 24) { const yy = y + amp * Math.sin(2 * Math.PI * x / tw + ph); x ? c.lineTo(x, yy) : c.moveTo(x, yy); }
            c.lineWidth = lw; c.strokeStyle = style; c.stroke();
        };
        const t = T.t;
        if (t === 'grain' || t === 'stripe') {
            const a = t === 'stripe' ? 0.8 : 0.5;
            for (let i = 0; i < rows; i++) {
                [-th, 0, th].forEach(o => {
                    wave(o + (i + 0.3) * T.s, T.wave * 0.35, i * 1.7, T.w, rgba(a));
                    wave(o + (i + 0.8) * T.s, T.wave * 0.25, i * 2.3 + 1, T.w * 0.7, rgba(a * 0.6));
                });
            }
            if (T.eye) for (let i = 0; i < 4; i++) dot((i * 0.27 + (i % 2) * 0.5) % 1 * tw, (i + 0.5) / 4 * th, T.eyeR, rgba(0.85, T.eye));
        } else if (t === 'ash') {
            const d = th / 2 * Math.tan(T.ang * Math.PI / 180);
            [-tw, 0, tw].forEach(o => { c.beginPath(); c.moveTo(o, 0); c.lineTo(o + d, th / 2); c.lineTo(o, th); c.lineWidth = T.w; c.strokeStyle = rgba(0.55); c.stroke(); });
        } else if (t === 'linen') {
            diag(tw, false, rgba(0.5)); diag(tw, true, rgba(0.35));
        } else if (t === 'pebble') {
            dot(tw / 2, th / 2, tw * 0.3, rgba(0.65)); dot(tw * 0.35, th * 0.35, tw * 0.18, 'rgba(255, 255, 255, 0.16)');
        } else if (t === 'lizard') {
            [[tw / 2, 0], [0, th / 2], [tw, th / 2], [tw / 2, th]].forEach(([x, y]) => {
                c.beginPath(); c.ellipse(x, y, tw * 0.42, th * 0.4, 0, 0, Math.PI); c.lineWidth = th * 0.12; c.strokeStyle = rgba(0.75); c.stroke();
            });
        } else if (t === 'stitched') {
            c.fillStyle = rgba(0.9); c.fillRect(tw * 0.45, 3, tw * 0.55, 0.5); c.fillRect(tw * 0.45, 8, tw * 0.55, 0.5);
        } else if (t === 'carbon') {
            c.fillStyle = T.c; c.fillRect(0, 0, tw, th); diag(tw, false, T.c2); diag(tw, true, 'rgba(0, 0, 0, 0.28)');
        } else if (t === 'bands') {
            for (let i = 0; i < 4; i++) [-th, 0, th].forEach(o => wave(o + (i + 0.5) * T.s, T.s * 0.4, i, T.s * 0.5, rgba(0.7)));
        } else if (t === 'pearl' || t === 'holo') {
            const g = c.createLinearGradient(0, 0, tw, 0), cs = t === 'holo' ? [T.c, T.c3, T.c2, T.c4, T.c] : [T.c, T.c2, T.c3, T.c];
            cs.forEach((col, i) => g.addColorStop(t === 'holo' ? i / 4 : [0, 0.35, 0.65, 1][i], col));
            c.fillStyle = g; c.fillRect(0, 0, tw, th);
            // Holo's diffraction lines, a third of the tile apart so they wrap.
            if (t === 'holo') for (let x = -tw; x <= tw; x += tw / 3) line([[x / tw, 0], [x / tw + 1, 1]], tw * 0.04, 'rgba(255, 255, 255, 0.3)');
        } else if (t === 'brushed') {
            // Fine lines along the rod, and a broad soft highlight.
            c.fillStyle = rgba(0.24); c.fillRect(0, 0, tw, th / 2);
            const g = c.createLinearGradient(0, 0, tw, 0);
            [[0, 0], [0.5, 0.16], [1, 0]].forEach(s => g.addColorStop(s[0], 'rgba(255, 255, 255, ' + s[1] + ')'));
            c.fillStyle = g; c.fillRect(0, 0, tw, th);
        } else if (t === 'filigree') {
            // Interlocking rings with a small ring and a dot at each rosette.
            c.lineWidth = T.w; c.strokeStyle = rgba(0.95);
            [[0.5, 0.5, 0.2], [0.5, 0.5, 0.5], [0, 0, 0.5], [1, 0, 0.5], [0, 1, 0.5], [1, 1, 0.5]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x * tw, y * th, r * tw - T.w / 2, 0, Math.PI * 2); c.stroke(); });
            [0, tw].forEach(x => dot(x, th / 2, tw * 0.07, rgba(0.95)));
        } else if (t === 'scales') {
            // Overlapping scales, convex toward the butt: gold rim, a warm sheen inside, rows half offset.
            [[tw / 2, 0], [tw / 2, th], [0, th / 2], [tw, th / 2]].forEach(([x, y]) => {
                const g = c.createRadialGradient(x, y, 0, x, y, th / 2);
                [[0.44, rgba(0, T.c2)], [0.76, rgba(0.45, T.c2)], [0.9, rgba(0.95)], [1, rgba(0.95)]].forEach(s => g.addColorStop(s[0], s[1]));
                dot(x, y, th / 2, g);
            });
        } else if (t === 'circuit') {
            // Trace rows at 28 % and 72 %, a link between them every 6 cells, pads every 3, a seam per tile.
            const C = T.cell, w = 0.32, y1 = th * 0.28, y2 = th * 0.72;
            c.fillStyle = rgba(0.8);
            for (let x = -6 * C; x < tw; x += 6 * C) { c.fillRect(x - 0.5 * C, y1 - w / 2, 4.5 * C, w); c.fillRect(x + 2.5 * C, y2 - w / 2, 4.5 * C, w); c.fillRect(x + 1.5 * C - w / 2, y1, w, y2 - y1); }
            for (let x = 1.5 * C; x < tw; x += 3 * C) { dot(x, y1, 0.55, T.pad); dot(x, y2, 0.55, T.pad); }
            c.fillStyle = T.seam; c.fillRect(0, 0, 0.3, th);
        } else if (t === 'galaxy') {
            // Two nebulae and stars of three sizes.
            [[0.25, 0.4, T.c, 0.62], [0.75, 0.62, T.c2, 0.5]].forEach(([x, y, col, a]) => glow(x * tw, y * th, th * 0.45, [[0, pgRgba(col, a)], [1, pgRgba(col, 0)]]));
            for (let i = 0; i < 24; i++) dot((i * 0.618) % 1 * tw, (i * 0.382 + 0.1) % 1 * th, 0.12 + (i % 3) * 0.08, rgba(0.6 + (i % 3) * 0.2, T.star));
        } else if (t === 'magma') {
            // Dark crust, molten pools, and glowing cracks that meet across the tile's edges.
            glow(0.3 * tw, 0.35 * th, T.s * 0.62, [[0, rgba(0.95, T.core)], [0.35, rgba(0.8)], [1, rgba(0)]]);
            glow(0.78 * tw, 0.78 * th, T.s * 0.5, [[0, rgba(0.6)], [1, rgba(0)]]);
            [[[0, 0.3], [0.2, 0.45], [0.45, 0.2], [0.7, 0.5], [1, 0.3]], [[0.6, 0], [0.55, 0.3], [0.8, 0.6], [0.6, 1]]].forEach(p => { line(p, 0.9, rgba(0.9)); line(p, 0.3, T.core); });
        }
        const tile = { cv, sx: tw / W, sy: th / H };
        PQ_TILES.set(id, tile);
        return tile;
    }

    // Where the sheen is at t ms, [from, to] along the cue, or null: it moves for 72 % of each cycle.
    function pqBand(cue, t) {
        if (!cue.sheen || t == null) return null;
        const T = cue.sheen.s * 1000, p = (t % T) / T / 0.72, w = cue.sheen.band / 100, x = -w + (1 + w) * p * p * (3 - 2 * p);
        return p < 1 ? [x, x + w] : null;
    }

    // Draws a cue. V maps it to the screen:
    //   pt(s, w)    the rod's point at s (0 tip … 1 butt), w ball diameters to the side
    //   scr(p)      that point on screen as [x, y], or null; poly(pts) a polygon to screen points
    //   light       [toward the viewer, toward +w]: where the light sits in the cross-section
    //   t           ms, for the sheen (null: none); mk(w, h) a canvas, for textures (else flat)
    function pqDraw(ctx, cue, game, V) {
        const G = PQ_GAME[game] || PQ_GAME.pool, Lmm = G[0] * G[3];
        const r = s => pqDia(G, s) / 2;
        const lam = Math.atan2(V.light[1], V.light[0]);
        const M = k => PQ_MATS[k] || [k, k, k];
        const trace = pts => {
            const p = V.poly(pts);
            if (p.length < 3) return false;
            ctx.beginPath(); pgTrace(ctx, p);
            return true;
        };
        // The rod's frame at s on screen: the side (+w) edge, the far edge, and px per mm.
        const frame = s => {
            const a = V.scr(V.pt(s, r(s))), b = V.scr(V.pt(s, -r(s)));
            return a && b ? { a, b, px: Math.hypot(b[0] - a[0], b[1] - a[1]) } : null;
        };
        const pattern = (key, m, f, s) => {
            if (!f || !m[5] || PQ_OWN[m[5].t] || f.px < m[4] || !V.mk || !ctx.createPattern) return null;
            const k = f.px / (2 * r(s) * G[3]), q = Math.min(16, Math.max(2, Math.pow(2, Math.ceil(Math.log2(k)))));
            const tile = pqTile(key, m, q, V.mk), pat = ctx.createPattern(tile.cv, 'repeat');
            const o = V.scr(V.pt(s, 0)), o2 = V.scr(V.pt(Math.min(1, s + 0.01), 0));
            if (!pat || !o || !o2 || typeof DOMMatrix !== 'function') return pat;
            const ax = o2[0] - o[0], ay = o2[1] - o[1], al = Math.hypot(ax, ay) || 1;
            const ex = [ax / al, ay / al], ey = [(f.b[0] - f.a[0]) / f.px, (f.b[1] - f.a[1]) / f.px];
            pat.setTransform(new DOMMatrix([ex[0] * k * tile.sx, ex[1] * k * tile.sx, ey[0] * k * tile.sy, ey[1] * k * tile.sy, f.a[0], f.a[1]]));
            return pat;
        };
        // Material at s, turned c (cos) toward the viewer: its texture, else its flat colour.
        const paint = (key, f, s, c) => {
            const m = M(key);
            return pattern(key, m, f, s) || pqMix(m[3] || m[0], m[1], Math.max(0, 1 - c) * 0.55);
        };
        const shade = (m, f, textured) => {
            const g = ctx.createLinearGradient(f.a[0], f.a[1], f.b[0], f.b[1]);
            PQ_FACETS.forEach((n, i) => {
                const c = Math.cos(n - lam), hi = c >= 0.6, a = Math.min(1, hi ? (c - 0.6) / 0.4 : (0.6 - c) / 1.1) * (textured ? 0.6 : 1);
                const col = pgRgba(hi ? m[2] : m[1], Math.round(a * 1000) / 1000);
                g.addColorStop(PQ_EDGES[i] + (i ? 0.01 : 0), col);
                g.addColorStop(PQ_EDGES[i + 1] - (i < 4 ? 0.01 : 0), col);
            });
            return g;
        };
        // The cue's sheen: one band along the parts it names; Epic's at three quarters of Legendary's strength.
        const SH = cue.sheen, glint = p => !!SH && SH.on.split(' ').indexOf(p) >= 0, band = pqBand(cue, V.t);
        const sheen = (a, b, on) => {
            if (!on || !band || b < band[0] || a > band[1]) return;
            const p = V.scr(V.pt(band[0], 0)), q = V.scr(V.pt(band[1], 0));
            if (!p || !q) return;
            const g = ctx.createLinearGradient(p[0], p[1], q[0], q[1]), k = cue.rarity === 'legendary' ? 1 : 0.75, f2 = SH.c[2] || SH.c[1];
            [[0, SH.c[1], 0], [0.3, SH.c[1], 0.4], [0.5, SH.c[0], 0.92], [0.7, f2, 0.4], [1, f2, 0]].forEach(st => g.addColorStop(st[0], pgRgba(st[1], st[2] * k)));
            ctx.fillStyle = g; ctx.fill();
        };
        // A stretch of rod, a dome on the tip and a bumper on the butt, its taper in short steps.
        const part = (a, b, key, glint) => {
            a = Math.max(0, a); b = Math.min(1, b);
            if (b <= a) return;
            const top = [], bot = [], n = Math.ceil((b - a) / 0.15);
            for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n; top.push(V.pt(s, r(s))); bot.unshift(V.pt(s, -r(s))); }
            const cap = (s, len, dir) => { const out = []; for (let i = 1; i < 6; i++) { const th = Math.PI * i / 6; out.push(V.pt(s + dir * len * Math.sin(th), r(s) * Math.cos(th))); } return out; };
            const pts = top.concat(b >= 1 ? cap(1, 0.45 * r(1) / G[0], 1) : [], bot, a <= 0 ? cap(0, 0.03 / G[0], -1).reverse() : []);
            if (!trace(pts)) return;
            const m = M(key), s = (a + b) / 2, f = frame(s), own = f && m[5] && f.px >= m[4] && PQ_OWN[m[5].t];
            if (own) {
                const g = ctx.createLinearGradient(f.a[0], f.a[1], f.b[0], f.b[1]);
                own(m[5]).forEach(st => g.addColorStop(st[0], st[1]));
                ctx.fillStyle = g; ctx.fill();
            } else {
                const pat = pattern(key, m, f, s);
                ctx.fillStyle = pat || m[3] || m[0]; ctx.fill();
                if (f) { ctx.fillStyle = shade(m, f, !!pat); ctx.fill(); }
            }
            sheen(a, b, glint);
        };
        // A small shape on the rod's surface: centre (s, w), half sizes along (mm) and across (D).
        const inlay = (shape, s, w, hl, hw, key, c, on) => {
            const d = hl / Lmm, k = shape === 'diamond' ? [[-1, 0], [0, 1], [1, 0], [0, -1]]
                : shape === 'dot' ? [0, 1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]) : [[-1, -1], [-1, 1], [1, 1], [1, -1]];
            if (!trace(k.map(p => V.pt(s + p[0] * d, w + p[1] * hw)))) return;
            ctx.fillStyle = paint(key, frame(s), s, c); ctx.fill();
            sheen(s - d, s + d, on);
        };
        (cue.sections || []).forEach(x => part(x[0] / 100, x[1] / 100, x[2], glint(x[3])));
        (cue.rings || []).forEach(x => { const h = x[1] / 2 / Lmm; part(x[0] / 100 - h, x[0] / 100 + h, x[2], glint('rings')); });
        (cue.points || []).forEach(P => {
            const aS = P.apex / 100, bS = P.base / 100, rB = r(bS);
            let e = P.veneers.reduce((t, v) => t + v[1], 0);
            const layers = P.veneers.map(v => { const l = { col: v[0], e }; e -= v[1]; return l; }).concat([{ col: P.core, e: 0 }]);
            for (let i = 0; i < P.n; i++) {
                const th = (P.rot + i * 360 / P.n) * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th);
                if (c < 0.08) continue;
                layers.forEach(ly => {
                    const hw = ((Math.PI * rB * G[3] / P.n) * P.w + ly.e) / G[3] * c, ap = aS - ly.e * 4 / Lmm, wc = sn * rB;
                    if (!trace([V.pt(ap, sn * r(ap)), V.pt(bS, Math.min(rB, wc + hw)), V.pt(bS, Math.max(-rB, wc - hw))])) return;
                    ctx.fillStyle = ly.col.charAt(0) === '#' ? ly.col : paint(ly.col, frame((ap + bS) / 2), (ap + bS) / 2, c); ctx.fill();
                    sheen(ap, bS, glint('points'));
                });
                if (P.inlay) {
                    const N = P.inlay, s = bS - (bS - aS) * N.at;
                    inlay(N.shape, s, sn * r(s), N.size / 2, N.size * (N.shape === 'window' ? 0.2 : 0.3) * c / G[3], N.mat, c, glint('windows'));
                }
            }
        });
        (cue.inlays || []).forEach(N => {
            const s = N.at / 100;
            for (let i = 0; i < N.n; i++) {
                const th = (N.rot + i * 360 / N.n) * Math.PI / 180, c = Math.cos(th);
                if (c >= 0.1) inlay(N.shape, s, Math.sin(th) * r(s), N.size / 2, N.size * (N.shape === 'diamond' ? 0.35 : N.shape === 'window' ? 0.2 : 0.5) * c / G[3], N.mat, c, glint('inlays'));
            }
        });
    }

    // A cue drawn flat and side on, as the picker shows it: x0..x0 + len px across, centred on cy,
    // or only the stretch from..to (0..1) blown up to fill len.
    function pqDrawFlat(ctx, cue, game, x0, cy, len, from, to, t, mk) {
        const G = PQ_GAME[game] || PQ_GAME.pool, f = from || 0, span = (to == null ? 1 : to) - f, k = len / span, D = k / G[0];
        ctx.save();
        ctx.beginPath(); ctx.rect(x0 - 2, cy - D, len + 4, 2 * D); ctx.clip();
        pqDraw(ctx, cue, game, {
            pt: (s, w) => [x0 + (s - f) * k, cy - w * D], scr: p => p, poly: p => p, light: [0.62, 0.78], t, mk,
        });
        ctx.restore();
    }

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — RENDERER (v2)
    // ═══════════════════════════════════════════════════════════════════
    // With a GPU (scene.gl) pool-gl.js draws the room, table, balls and cue on the canvas below, and this one carries
    // the marks: layer 5, the guides and rings of 6, and 8, cut out where a ball or the cue stands in front.
    // Without one, all of it is Canvas2D, painted in layers:
    //   1  table shadow, apron, felt
    //   2  rail inner face, jaw faces, nose faces
    //   3  cushion tops, rail boards and bevel, lip, sights, spots
    //   4  pocket rims, then the pocket shafts
    //   5  kitchen tint, head string
    //   6  ball shadows, guides
    //   7  balls, far to near
    //   8  ghost ball, cue, called-pocket rings, ball-in-hand ghost and hand
    // Layers 1–4 depend only on the camera, so they can be cached.
    // 2D pocket floors and ball markings are clipped as polygons (Sutherland–Hodgman),
    // not ctx.clip(), so the tests' headless rasterizer can draw them; 3D pockets clip
    // (a headless context without clip() gets the opening alone).
    // Table materials and ball colours are physical; theme colours come in via scene.theme.

    const PG_RAIL_Z = 16;              // rail top
    const PG_NOSE_Z = 10;              // cushion nose height
    const PG_POCKET_FLOOR = -64;
    // Pool's heights unless the table sets its own. Sizes drawn around a ball (cue,
    // shadow, rings) scale by pgK = R / 14, so pool's are unscaled.
    const pgRailZ = cfg => (cfg.railZ !== undefined ? cfg.railZ : PG_RAIL_Z);
    const pgNoseZ = cfg => (cfg.noseZ !== undefined ? cfg.noseZ : PG_NOSE_Z);
    const pgK = cfg => cfg.ballR / 14;

    // The cloths themselves, PG_FELTS and pgFeltFrom, are in pool-stay.js: ⚙️ shows them without the game.
    // The light on the cushions (the design, 2026-10-13): one lamp above the table's top-left, so
    // the cushions facing it (S, E) are lit and the far ones (N, W) shaded. Each top runs from a
    // bright nose to a dark rail, and a soft shadow lies on the cloth below its nose, wider and
    // darker under the far cushions: the edge reads by light and shadow, not by a drawn line.
    const PG_LIGHT_AT = [0, 0.12, 0.6, 1];
    const PG_SHADE = { far: { w: 11, stops: [[0, 0.55], [0.35, 0.22], [1, 0]] }, near: { w: 5, stops: [[0, 0.38], [1, 0]] } };
    // A cloth without its own light takes green's steps on its cushion colour (green's stops over
    // its cushion, by mean channel), no brighter than 1.31× its centre (green's nose), and a
    // shadow of its edge colour at a fifth.
    const PG_LIGHT_K = { far: [1.49, 1.11, 0.9, 0.65], near: [2.04, 1.42, 1.25, 0.97] };
    function pgLight(mat) {
        if (mat.light) return mat.light;
        const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), mean = c => (c[0] + c[1] + c[2]) / 3;
        const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
        const c = rgb(mat.cushion), cap = mean(rgb(mat.felt[0])) * 1.31;
        const step = k => { const s = c.map(v => v * k), m = mean(s); return hex(m > cap ? s.map(v => v * cap / m) : s); };
        mat.light = { far: PG_LIGHT_K.far.map(step), near: PG_LIGHT_K.near.map(step), shade: hex(rgb(mat.felt[2]).map(v => v * 0.2)) };
        return mat.light;
    }
    // ⚙️'s custom cloth ({ centre, edge }, each #rrggbb), or green if it is not one.
    function pgFeltCustom(c) {
        const ok = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
        return c && ok(c.centre) && ok(c.edge) ? pgFeltFrom(c.centre, c.edge) : 'green';
    }
    const PG_BALL_COLOURS = { 1: '#E9B825', 2: '#2457C5', 3: '#D2352B', 4: '#6A3FA0', 5: '#EE7A2E', 6: '#1F8A4C', 7: '#8C2A20', 8: '#141516' };
    // Each game's ball looks by id: { cue }, else { colour, stripe, number }. The HUD's
    // dots read it too. Snooker ids: a colour's value (yellow 2 … black 7), reds 8 upward.
    const PG_SNOOKER_COLOURS = { 2: '#E8C21E', 3: '#1F7A3F', 4: '#6B3F22', 5: '#1F4FB5', 6: '#E88FA8', 7: '#121314' };
    const PG_SNOOKER_RED = '#B3202A';
    const PG_LOOKS = {
        pool: id => (id === 0 ? { cue: true } : { colour: PG_BALL_COLOURS[id > 8 ? id - 8 : id], stripe: id > 8, number: true }),
        snooker: id => (id === 0 ? { cue: true } : { colour: id >= 8 ? PG_SNOOKER_RED : PG_SNOOKER_COLOURS[id] || PG_SNOOKER_RED, stripe: false, number: false }),
    };
    const pgLookCache = {};
    function pgBallLook(game, id) {
        const g = PG_LOOKS[game] ? game : 'pool', key = g + '|' + id;
        return pgLookCache[key] || (pgLookCache[key] = PG_LOOKS[g](id));
    }
    const PG_IVORY = '#F3EEE2';
    const PG_GUIDE = '#F4F1E8';
    const PG_GUIDE_OBJ = '#FFFFFF';    // the object ball's bar and ring: brightest, whatever the ball
    const PG_THEME = { accent: '#f093fb', hot: '#ff5d73', font: 'Inter, system-ui, sans-serif' };
    const PG_HAND = 'M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.83L7 15';
    const PG_STRIPE = 0.46;            // stripe caps start 0.46 R from the centre (a 27–73% band)
    const PG_NUMBER = 0.888;           // number disc: cos of its angular radius (0.46 of the diameter across)

    // ── Polygon helpers ───────────────────────────────────────────────
    function pgCirc(cx, cy, r, z, k) {
        const o = [];
        for (let i = 0; i < k; i++) { const t = i / k * Math.PI * 2; o.push([cx + r * Math.cos(t), cy + r * Math.sin(t), z]); }
        return o;
    }
    const pgRect = (hx, hy, z) => [[-hx, -hy, z], [hx, -hy, z], [hx, hy, z], [-hx, hy, z]];

    function pgTrace(ctx, poly) {
        if (!poly || poly.length < 3) return;
        ctx.moveTo(poly[0][0], poly[0][1]);
        for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
        ctx.closePath();
    }
    function pgFill(ctx, polys, style, alpha) {
        ctx.beginPath();
        polys.forEach(p => pgTrace(ctx, p));
        ctx.globalAlpha = alpha === undefined ? 1 : alpha;
        ctx.fillStyle = style;
        ctx.fill();
        ctx.globalAlpha = 1;
    }
    function pgBounds(polys) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        polys.forEach(p => p.forEach(q => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }));
        return { x: x0, y: y0, w: Math.max(1e-6, x1 - x0), h: Math.max(1e-6, y1 - y0) };
    }

    // Sutherland–Hodgman: `subject` clipped to the convex polygon `clip`.
    function pgClipConvex(subject, clip) {
        if (!subject || subject.length < 3 || !clip || clip.length < 3) return [];
        let area = 0;
        for (let i = 0; i < clip.length; i++) { const a = clip[i], b = clip[(i + 1) % clip.length]; area += a[0] * b[1] - b[0] * a[1]; }
        const sg = area >= 0 ? 1 : -1;
        let out = subject;
        for (let i = 0; i < clip.length && out.length; i++) {
            const A = clip[i], B = clip[(i + 1) % clip.length];
            const side = p => sg * ((B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0]));
            const cut = (S, E) => {
                const s = side(S), e = side(E), t = s / (s - e);
                return [S[0] + t * (E[0] - S[0]), S[1] + t * (E[1] - S[1])];
            };
            const input = out; out = [];
            for (let j = 0; j < input.length; j++) {
                const S = input[(j + input.length - 1) % input.length], E = input[j];
                const ein = side(E) >= 0, sin = side(S) >= 0;
                if (ein) { if (!sin) out.push(cut(S, E)); out.push(E); }
                else if (sin) out.push(cut(S, E));
            }
        }
        return out;
    }

    // ── Layers 1–4: the table ─────────────────────────────────────────
    // The cushions, traced from the physics table so they are the colliders:
    // { top, nose: [a, b], ends: [[p, q], …] } (nose face drops to the felt; end faces are jaw-coloured; the top rises
    // from nose to rail height). Each end, nose side first: the nose's round (snooker's the collider's; pool's drawn,
    // the user, 2026-10-15), the jaw onto the hole, then, if the jaw meets the hole before the rail line, the hole's
    // edge back to it (cloth turning down into the hole).
    function pgCushions(cfg, table) {
        const t = table || ppBuildTable(cfg), CU = cfg.cushionWidth, N = pgNoseZ(cfg), T = pgRailZ(cfg);
        const out = [];
        t.segments.filter(s => s.kind === 'cushion').forEach(s => {
            const o = [-s.nx, -s.ny], A = [s.ax, s.ay];                   // off the table; a point on the nose line
            const dep = (x, y) => ((x - A[0]) * o[0] + (y - A[1]) * o[1]) / CU;
            const at = (x, y) => [x, y, N + (T - N) * Math.max(0, Math.min(1, dep(x, y)))];
            const end = (E, other) => {
                const d = pgUnit(E[0] - other[0], E[1] - other[1]);
                // The pocket, and which of its mouth's ends this is.
                let p = null, k = 0, best = Infinity;
                t.pockets.forEach(q => [0, 1].forEach(i => {
                    const g = Math.hypot(q.mouth[2 * i] - (E[0] + d[0] * (cfg.noseRound || 0)), q.mouth[2 * i + 1] - (E[1] + d[1] * (cfg.noseRound || 0)));
                    if (g < best) { best = g; p = q; k = i; }
                }));
                const j = p.jaws[k], ja = Array.isArray(j) ? [j[0], j[1]] : [j.ax, j.ay], jb = Array.isArray(j) ? [j[2], j[3]] : [j.bx, j.by];
                const pts = [];
                if (p.cuts) {
                    const a = p.cuts[k], a0 = Math.atan2(-o[1], -o[0]), a1 = a0 + 2 * (a.mid - a0 - 2 * Math.PI * Math.round((a.mid - a0) / (2 * Math.PI)));
                    for (let i = 0; i <= 8; i++) { const th = a0 + (a1 - a0) * i / 8; pts.push(at(a.cx + a.r * Math.cos(th), a.cy + a.r * Math.sin(th))); }
                } else {
                    // Pool's drawn round between the nose and the jaw (the nose point collider sits within a couple of units).
                    const jl = Math.hypot(jb[0] - ja[0], jb[1] - ja[1]), u = [(jb[0] - ja[0]) / jl, (jb[1] - ja[1]) / jl], nb = [-d[0], -d[1]];
                    const half = Math.acos(Math.max(-1, Math.min(1, nb[0] * u[0] + nb[1] * u[1]))) / 2;
                    const r = Math.min(PG_NOSE_ROUND, 0.6 * jl * Math.tan(half)), dd = r / Math.tan(half);
                    const bis = pgUnit(nb[0] + u[0], nb[1] + u[1]), C = [ja[0] + bis[0] * r / Math.sin(half), ja[1] + bis[1] * r / Math.sin(half)];
                    const b0 = Math.atan2(ja[1] + nb[1] * dd - C[1], ja[0] + nb[0] * dd - C[0]), b1 = Math.atan2(ja[1] + u[1] * dd - C[1], ja[0] + u[0] * dd - C[0]);
                    let sp = b1 - b0;
                    sp -= 2 * Math.PI * Math.round(sp / (2 * Math.PI));
                    for (let i = 0; i <= 8; i++) { const th = b0 + sp * i / 8; pts.push(at(C[0] + r * Math.cos(th), C[1] + r * Math.sin(th))); }
                }
                // The jaw: to the rail line, or to the hole and round its edge to the rail line.
                const da = dep(ja[0], ja[1]), db = dep(jb[0], jb[1]);
                if (db >= 1) {
                    const f = (1 - da) / (db - da);
                    pts.push(at(ja[0] + (jb[0] - ja[0]) * f, ja[1] + (jb[1] - ja[1]) * f));
                } else {
                    // Round the pocket's body (pgPocketBody) from the jaw's end, the way that goes deeper, to the rail line.
                    pts.push(at(jb[0], jb[1]));
                    const body = pgPocketBody(cfg, p, 0, 192), nb = body.length;
                    let i0 = 0;
                    body.forEach((q, i) => { if (Math.hypot(q[0] - jb[0], q[1] - jb[1]) < Math.hypot(body[i0][0] - jb[0], body[i0][1] - jb[1])) i0 = i; });
                    const step = dep(...body[(i0 + 1) % nb]) > dep(...body[(i0 + nb - 1) % nb]) ? 1 : -1;
                    let last = [jb[0], jb[1]];
                    for (let i = 1; i < nb; i++) {
                        const [x, y] = body[(i0 + step * i + nb * 2) % nb];
                        if (dep(x, y) >= 1) {
                            const f = (1 - dep(last[0], last[1])) / (dep(x, y) - dep(last[0], last[1]));
                            pts.push(at(last[0] + (x - last[0]) * f, last[1] + (y - last[1]) * f));
                            break;
                        }
                        pts.push(at(x, y));
                        last = [x, y];
                    }
                }
                return pts;
            };
            const sa = end([s.ax, s.ay], [s.bx, s.by]), sb = end([s.bx, s.by], [s.ax, s.ay]), ends = [];
            [sa, sb].forEach(e => { for (let i = 0; i < e.length - 1; i++) ends.push([e[i], e[i + 1]]); });
            out.push({ top: sa.slice().reverse().concat(sb), nose: [sa[0], sb[0]], ends });
        });
        return out;
    }
    // The pocket as drawn: the drop (the capture circle) carried back along its outward line u to the rail's inner
    // corner (a middle: the rail line), the way a real pocket's drop runs on under the rail inside its fall. A
    // capsule of radius r + grow, xy points anticlockwise, the back half first.
    function pgPocketBody(cfg, p, grow, n) {
        const IX = cfg.halfLength + cfg.cushionWidth, IY = cfg.halfWidth + cfg.cushionWidth, u = p.u, m = (n || 48) / 2;
        const L = p.kind === 'corner' ? Math.max(0, (p.sx * IX - p.x) * u[0] + (p.sy * IY - p.y) * u[1]) : Math.max(0, IY - Math.abs(p.y));
        const r = p.r + grow, a0 = Math.atan2(u[1], u[0]), q = [p.x + u[0] * L, p.y + u[1] * L], out = [];
        for (let i = 0; i <= m; i++) { const t = a0 - Math.PI / 2 + i / m * Math.PI; out.push([q[0] + r * Math.cos(t), q[1] + r * Math.sin(t)]); }
        for (let i = 0; i <= m; i++) { const t = a0 + Math.PI / 2 + i / m * Math.PI; out.push([p.x + r * Math.cos(t), p.y + r * Math.sin(t)]); }
        return out;
    }
    const PG_NOSE_ROUND = 12;             // pool's drawn nose radius: the cushion's depth, as snooker's design

    // Which rail a cushion lies along, and the way into the table from it. The design's world is
    // ours mirrored in y: its N, the top of its 2D view and of ours, is our +y.
    const PG_INWARD = { N: [0, -1], S: [0, 1], W: [1, 0], E: [-1, 0] };
    function pgCushionSide(cfg, c) {
        const y = (c.nose[0][1] + c.nose[1][1]) / 2, x = (c.nose[0][0] + c.nose[1][0]) / 2;
        return Math.abs(y) >= cfg.halfWidth - 1e-6 ? (y > 0 ? 'N' : 'S') : x < 0 ? 'W' : 'E';
    }
    // A linear gradient across a band, from the line a–b (world points) to that line moved by
    // [dx, dy] at height z, its stripes parallel to the line as drawn; null when off screen.
    function pgBandGradient(ctx, view, a, b, dx, dy, z) {
        const p = pcProject(view, a), q = pcProject(view, b), f = pcProject(view, [(a[0] + b[0]) / 2 + dx, (a[1] + b[1]) / 2 + dy, z]);
        if (!p || !q || !f) return null;
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l;
        const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, t = (f[0] - mx) * nx + (f[1] - my) * ny;
        return Math.abs(t) < 1e-3 ? null : ctx.createLinearGradient(mx, my, mx + nx * t, my + ny * t);
    }
    // The shadow on the cloth below each cushion's nose. Its ends taper at 45° toward the pockets:
    // squared off, they read as the pocket's edge (the user, 2026-10-27).
    function pgDrawCushionShadows(ctx, view, cfg, cush, light) {
        cush.forEach(c => {
            const side = pgCushionSide(cfg, c), v = PG_INWARD[side], sh = PG_SHADE[side === 'N' || side === 'W' ? 'far' : 'near'];
            const a = [c.nose[0][0], c.nose[0][1], 0], b = [c.nose[1][0], c.nose[1][1], 0], u = pgUnit(b[0] - a[0], b[1] - a[1]), w = sh.w;
            const g = pgBandGradient(ctx, view, a, b, v[0] * w, v[1] * w, 0);
            if (!g) return;
            sh.stops.forEach(([at, op]) => g.addColorStop(at, pgRgba(light.shade, op)));
            pgFill(ctx, [pcPoly(view, [a, b, [b[0] + (v[0] - u[0]) * w, b[1] + (v[1] - u[1]) * w, 0], [a[0] + (v[0] + u[0]) * w, a[1] + (v[1] + u[1]) * w, 0]])], g);
        });
    }
    // 2D: the playing edge, each cushion's nose, rounded ends and jaws, as a dark line (the user,
    // 2026-10-27: on a pale cloth the jaws melted into it and a pocket's mouth could not be judged).
    // The rail line, where a cushion top meets the wood, is left alone.
    function pgDrawCushionEdges(ctx, view, cfg, cush) {
        const T = pgRailZ(cfg) - 1e-6;
        ctx.save();
        ctx.beginPath();
        cush.forEach(c => c.top.forEach((p, i) => {
            const q = c.top[(i + 1) % c.top.length], s = p[2] < T || q[2] < T ? pcSeg(view, p, q) : null;
            if (s) { ctx.moveTo(s[0][0], s[0][1]); ctx.lineTo(s[1][0], s[1][1]); }
        }));
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.stroke();
        ctx.restore();
    }
    // Cushion tops: each lit across its depth, nose to rail; flat where the gradient can't be had.
    function pgDrawCushionTops(ctx, view, cfg, cush, mat) {
        const light = pgLight(mat), T = pgRailZ(cfg), CU = cfg.cushionWidth;
        cush.forEach(c => {
            const side = pgCushionSide(cfg, c), v = PG_INWARD[side], stops = light[side === 'N' || side === 'W' ? 'far' : 'near'];
            const g = pgBandGradient(ctx, view, c.nose[0], c.nose[1], -v[0] * CU, -v[1] * CU, T);
            if (g) PG_LIGHT_AT.forEach((at, i) => g.addColorStop(at, stops[i]));
            pgFill(ctx, [pcPoly(view, c.top)], g || mat.cushion);
        });
    }

    // The table's own markings (snooker), else pool's foot and head spots.
    //   { spots: [{ x, y, r }], lines: [[[x, y], [x, y]]], arcs: [{ x, y, r, a0, a1 }] }
    function pgMarks(table) {
        return table.marks || { spots: [{ x: table.footX, y: 0, r: 3 }, { x: table.headX, y: 0, r: 3 }], lines: [], arcs: [] };
    }
    function pgDrawMarks(ctx, view, marks) {
        const lines = (marks.lines || []).slice();
        (marks.arcs || []).forEach(a => {
            const n = Math.max(8, Math.ceil(Math.abs(a.a1 - a.a0) / 0.08)), pts = [];
            for (let i = 0; i <= n; i++) { const t = a.a0 + (a.a1 - a.a0) * i / n; pts.push([a.x + a.r * Math.cos(t), a.y + a.r * Math.sin(t)]); }
            lines.push(pts);
        });
        lines.forEach(pts => pgStrokeLine(ctx, view, pts, 0.1, pgRgba(PG_IVORY, 0.35), 1, null, false));
        if (marks.spots && marks.spots.length) pgFill(ctx, marks.spots.map(s => pcPoly(view, pgCirc(s.x, s.y, s.r, 0.1, 10))), PG_IVORY, 0.35);
    }

    // The woodwork (the design, 2026-10-15): warm walnut for pool, deep red mahogany for snooker.
    // Each rail board runs outer edge to inner [4 stops], darker on the far rails (N, W); the
    // apron falls from rail height to its foot. A bevel at the inner edge: shade on the far
    // rails, light on the near, by alpha.
    const PG_WOOD = {
        pool: { far: ['#5C381F', '#B67E47', '#966236', '#6A4123'], near: ['#6E4426', '#D09455', '#B0753F', '#7E4F2A'], apron: ['#45291A', '#1F1209'] },
        snooker: { far: ['#2E1108', '#642B19', '#4C1D10', '#2A1007'], near: ['#3A160B', '#7A3520', '#5E2414', '#34140A'], apron: ['#2A0E06', '#120502'] },
    };
    // Pocket caps over the rail's cut-out (the user's references, 2026-11-27): pool's leather, snooker's brass fall.
    //   cap, curl: the plate and its rolled lip; seam: its edge on the wood; lip: the lit roll; drop: the liner's bands down the hole
    const PG_POCKET_CAP = {
        pool: { cap: '#7A4E2C', curl: '#A87349', seam: '#2A170C', lip: 'rgba(255, 214, 170, 0.55)', drop: ['#36231A', '#1A110B', '#090605'] },
        snooker: { cap: '#9C8559', curl: '#CDB585', seam: '#2A1A0C', lip: 'rgba(255, 240, 205, 0.6)', drop: ['#332A1E', '#17120C', '#080706'] },
    };
    const PG_FALL_W = 0.4;             // the fall plate's width round the pocket's body, ·r
    const PG_BEVEL = 5, PG_BEVEL_A = { N: 0.34, W: 0.28, S: 0.2, E: 0.16 };
    // Pool's sights, mother-of-pearl in a brass ring: [dx, dy, r, colour, alpha] (ring, pearl,
    // a blue-green and a pink tint, a highlight).
    const PG_SIGHT = [[0, 0, 4.6, '#B98F3E', 1], [0, 0, 3.5, '#ECE6DC', 1], [0.9, 0.7, 2.2, '#C9E2E6', 0.75], [-1.1, 1.2, 1.4, '#EBD3E2', 0.7], [-1.1, -1.1, 1.1, '#FFFFFF', 0.9]];
    // Wood grain over poly, running along the world line a→b as drawn: a tile of fine waving
    // streaks, dark grain with a lighter figure (the design's turbulence), made once; none
    // without a canvas to make it on.
    let PG_GRAIN = null;
    function pgGrainTile(mk) {
        if (!PG_GRAIN) {
            const W = 512, H = 64, cv = mk(W, H), c = cv.getContext('2d'), img = c.createImageData(W, H);
            let seed = 7;
            const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
            const rows = () => { const r = Array.from({ length: H }, rnd); return r.map((v, y) => (r[(y + H - 1) % H] + 2 * v + r[(y + 1) % H]) / 4); };
            const g = rows(), fig = rows(), ph = g.map(() => rnd() * 2 * Math.PI);
            for (let x = 0; x < W; x++) {
                const wv = Math.round(2.5 * Math.sin(2 * Math.PI * x / W) + 1.2 * Math.sin(6 * Math.PI * x / W + 1));
                for (let y = 0; y < H; y++) {
                    const n = g[(y + wv + H) % H], m = fig[y] * (0.5 + 0.5 * Math.sin(14 * Math.PI * x / W + ph[y]));
                    const dark = Math.max(0, Math.min(1, 2.6 * n - 1.1)) * 0.55, light = Math.max(0, Math.min(1, 3.2 * m - 1.9)) * 0.16;
                    img.data.set(dark >= light ? [15, 8, 4, dark * 255] : [255, 219, 158, light * 255], 4 * (y * W + x));
                }
            }
            c.putImageData(img, 0, 0);
            PG_GRAIN = cv;
        }
        return PG_GRAIN;
    }
    function pgGrain(ctx, view, mk, poly, a, b) {
        const p = pcProject(view, a), q = pcProject(view, b);
        if (!mk || !ctx.createPattern || typeof DOMMatrix !== 'function' || !p || !q || poly.length < 3) return;
        const pat = ctx.createPattern(pgGrainTile(mk), 'repeat'), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, cs = (q[0] - p[0]) / l, sn = (q[1] - p[1]) / l;
        if (!pat) return;
        pat.setTransform(new DOMMatrix([cs, sn, -sn, cs, p[0], p[1]]));
        pgFill(ctx, [poly], pat);
    }

    // ── The sign (3D, GPU only: pool-gl.js hangs it) ─────────────────
    // The user's picture on each end wall of the pub (pool-pub.js): the stage's backdrop, and again behind the head rail.
    const PG_SIGN = { img: null, v: 0 };
    const PG_SIGN_SRC = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAcFBgYGBQcGBgYICAcJCxIMCwoKCxcQEQ0SGxccHBoXGhkdISokHR8oIBkaJTIlKCwtLzAvHSM0ODQuNyouLy7/2wBDAQgICAsKCxYMDBYuHhoeLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi4uLi7/wAARCAFoAoADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDk269unpSZ9h+VK/3qbX1F2YC5+n5UZ+n5U2igB2fYflSZPt+VJSUxC7vp+VJk+35UUlAC5Pt+VLn6flSUuKLhYMn2/KjJ9B+VFLilcdhMn2/Kmh8OUOM9RxT8UyYDZkHDDlaicmlddC4JN2JAT7flS5Pt+VNjYOgYd6kApqV1dBy2AE+35UuT7flRRii47C5PoPypQT7flSAU0uPM8v8AiqXK25SVyXd9PypQeccZ+lUnl/duP9kn9aYZzI21TjcfmPt6Vg66RqqbNIN6Y/IUuT7flUcTKRtUYx2/+t2qUCtL3RNrBk+g/IUoJ9B+VAFOxQAZ+n5UZPt+VLilApXAAT7flSgn2/KgCnAUrgJk+35UuT7flSgUoFK4WEyfQflS5PoPyFLilxRcQgJ9B+Qpcn2/IUuKUClcVhBn0H5ClyfQfkKdilApXCwmT6D8hSjPt+QpQKcBSuKw3n0H5Cl59B+Qp2KXFK4rDefQfkKOfQfkKfijFK4hv5fkKOfQfkKdijFFybDcn0H5Cl59B+Qp2KMUXE0NyfQflS5PoPyFLilxRchoZk+g/IUZPoPyFOxRincloTJ9vyFGT6D8hS4oxRcmwZPoPyFGT6D8hS4oxRcVipc3LW7AmSIg/wDLMrg/gemfrUkM+8jDBkflDt5z3U+9SyBDGwkAKEfMCMjFYZke0kaIEbHIaJs5U46EH9D7H2qJScWbU4KpGy3N7cfb8hRuPoPyFQ2k4uYRIBg5ww9DU+KtO5zSi4uzDJ9B+QpQx9B+QpMU4Cnchhk+g/IUuT7fkKKUCglihj6D8hS5PoPyFIBSigTFyfb8hShj6D8hSds9qUUEsXcfb8hS5PoPyFJRTIF3H0H5CkLH0H5Cg0hoEBY+g/IUmT7fkKSimIXJ9vyFGT7fkKbRQFh24+35Ck3H0H5CkooCwbj6D8hTkY714HX0FMpU++v1oHY5NutNpzdfwptdZ6wUUUUAJRS0UAJS4opQKAExS4pQKcBSKSG4pcU7FLSHYbioXYI+fNG7pgjj6ZqxjNVLnyEyBkP6KePxrGu2o3NaaTdh9sw8x4wMA/MB6etWcVkq5Rgy8EdK1Y2DoGHes8NV5ly9i6sLO47FFLRiugySGbwHCdzVa5bZdRt7D+dPveEDDhl/kapzsXdWPdQa5K9Rq8Topw6hI+Mj1XH65ogBZsDPvtGSf8Kj5Jq/YQ/Pu81SBztU5rmgnORq9EXIFxGAI/L9qmApQKcBXoLRWOcbinAUoFOApXCw0CnAU7FKBU3HYaBTgKUCnAUrhYbilxT8UYpXFYbilxT8UoFK4WGAU4CnYpcUrisNxTsUoFLilcVhAKdijFOxSENxS4pcUuKBDcUYp+KMUCsNxRinYoxQKw3FGKdilxRcVhuKMU7FLii5LQzFGKfikxQS0NxRinYoxTJaIy6BtpYA+/FLkFioI3DqO4qGVp5CVjhj8vu0p4P4Vlz3DQSALNbkL0VZclD7Z7e2alzsVGjzbG0TtBJ4ArGvY0mMgi27fvPHtKsv+2AevvjrWhYXsV4mUIEgHzJ6f/Wp95C8qqUVSynKsThlPsf8aJe8tBQbpzs9GY2kXLQyXKN83y7sZ6kdT+VbkEqzKWXoDj9M/wBa5d/3V+p27Nxwy+meD+FbGjyETTRE/eCuv5c/1rOlJ/CbYqkmnURq0tIjB1DKcg96oy3mJWVgAYpAcevB/wDrfnXQ5JHBGDk7IuiRTJ5a8sM59sVJisi2uUjTz5ZSiFscctK3oB6c/ma04JTKMmCWMdvMGM1MZXHUpOJKSFUsxAUDJJ7ViPqLXk7JFlbdO/Tf7nPAH1/Wo/EF+DmyiPT/AFpH/oNVLRYUgDPY3F13ODhB+A6/jWU6l3ZHVQw6jD2klq9jTivbfON73LL358tf0OfrWnbSSTDzC0JT/pmSTn6mse2k0yU7lt5LVl6vG5G3646fiMVtwrIq7ZJBJ6PjBYe/vV022c+JjGOyafn/AFYkopaK1OKw2g0ppKYrDaSlNFMVhKKKKB2CiiigdhKVfvr9aKVPvr9aQ7HJPjdTac3X8BSV2HpiUUUtACUuKXFOxSHYaBSgU4ClFBSQgFLilxS4pDQmKMUtLilcdhjA7SF6nv6VQnSKJsA7n9OwrSqtcRRIhk2DI4Fc9eHMrm1N2djPJzWhYNmErnlTVFckbVTcx9uasafxL9flP8/6VyUHaaZtUV4mhimSOUG/hkH3h3FT49qo3RChpEyA3ySD0PY121Z8quZQjdjJyWUqTkrlc+oxkfyqkTnHsMU9nJjUe2D+H/66fBErDcyEj1LbV/OvPk+dm6VkLAikZZY/rI+B+VadsjBf3fkbf9gk022iiKl1FuFHUhSf1NPa9gT7uMevTP0FbwSgrtkvUtAU4CqcV40pIjWNsdt2D+tTNdGI/v7eSNf74wwH5Vr7RMnlLAFOAoQq6hkIZTyCO9PAouOw0CnAU4CnAUrhYYBS4p4FLilcVhgFOxTgKXFFwsNApcU4ClpXFYbilApcUoFK4rCYpcU7FGKVyRtLilxS4ouTYTFLijFKBRcLCUU7FGKQrCYoxS4pcUXCw2lApcUuKBWG4oxTsUUEtCUYpaKZLExSYp1JTIZWvgTCVEbSBuCi8bvbPYetZF7YStCJZxDGR0SFFAH1JIzXQVnXVrbyP598zOP4Y8nCj6DqaiUbl0qnKzmY3a3lWSNykqH1yDXU29wLyy82OMOTwyFtuD6ZrFvE0hoy1u80bdsISp/OotIvDaXOCC0cnBUHv2rKEuR26HTWh7WHMlqu5BfKYrhk2yIByFk6j/GrQufJfzk+9swPzbH86l1jzXBaW3nTbyC7hgPy6VnQ4Zdp9R/U1L92WhpG04Js7GKMxwJHHjKoAM9M4rmL25LXUrsNhbHy+mARj866G5lAtA7geWwAZ+oTPQkdxXJ3KbLh0HHPTrt9q1rOySRyYKF22ywEmhjS4lhEqbQFLDKqPzFakmq+TpwZF2TP8qLu3BffJ5/A1RMenx7Y2N1BOBnzJU+Vv+A+lVI5l+1iTCIvQBk3Ko+npWak47HQ6aq6yWxDGvmShXcjceWxk/lWpDZMnlsjAlvuSxNgN+PY+xH40iWXmzNatGI5cboiDkZ64z3Ujoe1a+lo0iLcD5ZMmO4QjhyON2P7386cIa6kYivaN1/X9f13IbVTcTKtznz0P7u4Vdr5HVHHr/MVsqoUBVAAHQDtSbFDl9o3EYJ9afiumKseTVqc7EopaKsxGmkpxpMUCsIabTjSUwsJRRijFA7CUU7FGKRSQ2nJ99frRinIPnX60XK5TkG60lPYc0mK7D0LCYoxTsUuKQWG4paXFLigqwgFLilApcUrjsJS01nVOvJ9BVd7iUqWVQi+p6msp1Yx3NY03ItYpcVnC4mB5kNSpdyD7yqwHUjjFZrFQZboSRdxUF0jSbI0HJ79gKlgnjm4UkN/dPWluiUgcrncflGOvNXOUZQb6CjFpmbK6rmGE4Tozd2P+FPtMA8HOHU5x9R/Wo4oGZyBtO0ZYt91acrIk2EcMDjJC4GciuFN35mb2VrGjcsFTbkbiM7ehI7496pyMZI5AxBYDBI/i7qf51ankiuEKI3z/ejbHBYdvrVBZB97ts5/A/4GtasrvyFFWK1WYSMbvLEm0felbCj6CqwGcCpoYWnlEKEbueSePwrmje5bHTXNxdbYuMZ4VRjNNiRSSv8AEV3K3r6j+f5VGm5HVgMFTn8qu3kflXLso4VhIP8Adbr+tPV6sBkMDncsZKzJyMdxnB/L+VatlK52pKvDZAPYEdRSQ27iVZFH3SrfUEYYfoDV9UUEkAcnJ+tbwjYRFBbrCziPiNuQn9098e1WAKUCnAVewrDQKcBSgU7FK4WG4pcUuKWgVhMUYp2KXFK4WG4pQKUCnYpXFYbilxTgKMUXJsJijFOxRikJoTFGKdijFFybDcUuKdijFFxWExRinYoAoCwmKMU7FGKVxWG4oAp2KMUyWJiilxSUEsSilopmbG0UtFUQxtQ3cH2iExE/KfvDON3sSO1T0uKCb2d0c5d6N5aGU3UMY/usNqj2BzWIRhiu5TjuDkV2s0FuGM8sRlfoMjcfoBWffM/lnzNLh2EdGkUP+QrCdNdDto4iWz1+5GYn2C4td07TRXI4aUZYH0zVGM+XIeQcBhkdOhqaCdreVmh/1TfKyyDcCPQ+tRTeWZcxDCn+EHIH0rNu51xjZtdGbdxOYtPktgVBCEAE9RuOcfhWNbhHnHnS7Bjlim8/lUl2/nvLJuA2nKqe4JPT/CprGJgokMM8iP18t9mPxPWqb5mZQgqcG+rIbslFWJLwXEJ5AOcqfoelV/Jl3lCh3A4xUkv724Yxl9ucKZDkj0yavW0sQhZJSqAJnOckYP3ceucfhU2TZbbhFW1NLQyJoVSYYmtGwCeu09BWsnkqx2soaQ5Iz1OOv5CuYu7pxcPPtCNIoDL6Acc+pP8AQ1YsbtYm81Yw7n78sh/QH/8AWT6YreM0tDz62GlK8+/T+vM6TFGKqWtzcTv81uFTu2cY/A8/pVzFbJ3PPlBxdmJRS4pKZDQ00lONJimFhKSnUYpXKURuKMU7FLilctQGUuKeFpcUnI0VMYFp8a/Ov1pcUqffX61Ny+RI45xzSU9xzSYr0LnTYbS4pwFLilcLDcUuKdilApFWG4pdueKeBTsUrlKJVZF5zxGvLH19qrlXmQu3yp29/Ye1X5Y/MTZ2J5+lNmj3yRxD7p6gdlH+PFc1SFzeDMooVUMe/wB33HrUiKFhMzj5c4Rf7x9alukZsy4wrNtX6Dgf1p14oB2D7sKhQPUmuXltdm17lMMwYMpO/PBFa8D/AGiE8bZF4PH3T61nQt5Q3n5WPQ4y2Pb0+tS285S4EpQrG3ysSc5981VKXK9eopxuJeDblVXEagYX+RP9BVeONzJCfmyzcYGPyrRu4gWLyErEpyT3Y+1UWLM6OkflLuwrd8+570VFaWoo7DwD5rxE58z5kbGMMOh9j2qo/wB4kcZ5q3cOSVnxhgdxHowOD/Q/jUNyFE8mw5XdkVnIpIgqezJEpZfvoN6/h1H5ZqLHNT2oaO8i3LghwCPxxUx3Auz2wLyOg4ySPxwf/ZjVya38yeNGH3oGQ/UYq4kapkAccfoMVJtG4NjkDFdXKAiLhQvoMU8ClApwFVcVhAKcBSgUoFTcdhAKXFOAoxSuFhuKXFOxRii4rCYpcUoFLikFhMUuKWlxSuTYTFLilxSgUXFYbilxTsUoFK4rDcUYp+KMUXJsNxRinYoxRcTQ3FGKdijFAhKKXFGKCWJSU6kpkMSkp1JTIYlJTqTFMhiUlOxRTJaEopaKZNhKpy6dZSkmS3VmPVsnP51cqG6lEELSHr24zz9O9J26hHmT91mJfaT9mUyWkxXcCpRyOR9f8ayclgTMCGXgSAd/Q1oyw3V87hYCWHDO5HHsWPT6CqCie3laEYy3DJkMrVzytfRaHqUb8tpO7IpmLyu7DBY7sfWl2EKWLRtgfdY8j6Ckc52jbjaMGnPNLIoWSRnA6bjnFQdFnpYjBCjvuPB9MVYL+ROA6EvHyVJyC46H8Bj8qbatHHIZJOijIHqc9KbJDMGDzxuPM+bOOTnvQTKzdmMkPyKC2WbLMff/AD/OrtvPbRqoZi7gfeYEKnsAOT+YFVk8p5Ix5YBPysN2Bn1z2/GrVzZ7BvCEEHaQRjn+6w7H0xwe1NX3RE+V+6yeC7tBKNk16rk8GMIo/wC+f8a6OyuY7iMhXYunDb02t9cVxqRFTvhJ3bd6ZGcgfeH1Fa2i3iPMqoVhlPHl/wAEn+7/AHT7dK0hNp6nHicOpRuuh0uKTFOxRiui55nIMIpMVIRRilcuNMjxS4p+KKVzVQGgUuKXvSGkVZIKSlpMUCbEpU++v1oxTkHzr9adw5WzkmHP4CkxUjDn8BRiu251KIzFKBT8UuKVyuUbilApwFPApNlKIwCnYpwFLipuUojQKUDvjmngUuKVykiGWFZFVTwFYMMe1V7q2Z/uDJaQN+mOav4oxUSimUrowJIy8zInzY4LHue5qAgk7c5xwMc1tXduiwnYpCD5nC9W9qzgkcYLzq5bpsTgL7E/0rknCzNUyaWQyWqM5/eD5QvpjqTVKRtyIDIWI/h7KKlhdSzBlzkfdH8R9z6dz9KhbJYknJpSlcEh5YtEeecg/wBD/SoadnjFC8EEgY/2ulQ9Rk84jNmhhhcBD80pHDE9q1jahriCUd/nP/jtJBby3FqwknEinGFRgVHPpjitRECqq+gxmt4xFYQCnAVBdXlvaj96/wA39xeTWTPq9xIP9HjWJCcbm5OabmkFjfwAMnAHqahe9s4zhrmIH/ezXKSSTzuBLI7segY0NFgArnDDKn1x1H1FZuo+gHUpqNgxwLpM++RVxCrLuRgynuDkVx64mtgSBvjIUn1U9D+B/nTrZ57YxT28nlhm2OD90N7j0/8Ar0Ko+oHYYoxVSxvVuS0UiGK5T70Z/mPUVdxVp3CwmKAKXFKKLhYAKXFKBS4pCsJijFLinAUhWGgUuKcBSgUXFYaBTsU4ClxU3FYbijFOxRii5NhMUmKdS4oJsMxSYqTFIRTuSxlJT8UYpktDCKSn0mKZDQ2kp+KMUyGhlFOxRTFYbijFOqhqWow2K4xvmIyEH8z6Chu24lBydkWZ5YreMyTOEQdzWHc6/wDMRbQAr/ekPX8BWe7z307y3TlljjMjAcBR2A+vFQ2cHnzRrngyKv1z1/QVk5t7HZTw0Iq89S+NcvGYKsUJJOAMH/GlGvXOfmghOD71QiTYWmP9xmUfjtH6mlS33DpgImT7nBb+Qpc0u5o6NLsWbi/kv2W3BW3iJwBuwv1J7/SobqGC2zBDdLK5+98gCj/gVTQ28phW2hhDyXMaOSw+6Mnn27VFLCljcK5RbiNWKAPwGYDn8ATQ7vVhHlT5Y/d3KJySSTk+tOjRpZEjQZZyAB70O5cgkKMDHAp1vIYp0kWQxspyGAzj8KjqdDvYYyEZz1U4Iq5ZPIY5IJAWhVd5U8lB3Ye3qO4qrO/mTSSFtxZic4xn8O1SWl1NayiSNuQpXkA8enNNOzInFyj5l+XT5HG6JP8ASUUOB1Eqev1HQ+oxW3phS5syksYYAbPmHJXqAfp0/Cm6RfRXaIjxpFPGuFUdCvqvtx0rSjjSMMFGMsWP1Nbxit0eXWnL4JLVGbLpipFG0H+thlEi57juPxFZWpaT9nuIngyokdlTB6N1X6Z6fhXVU140cKHXO1gw9iOholBMVOtOLKWkXhvLUNJxMnDj19D+NX6pQ2v2e6eVOEZjx/stzj8G5+hNXsU03bUU4x5rx2ExSU6jFBNhtJTiKMUDsxtGKfijFFxqA3FGKdiilcrlG05Pvr9RRinIPnX60rlcpyjDn8BSYqVhz+ApMYruub2GAU4Cl6ninYqblWGgU7FGKUCgpIKXFKBSgUrlWEApQKHdI0LyMFUdzWdNqLMcW6gKOruP6VEpqO40jSxRWCby7YE+ewHtgULeXYGfPOPfBrP26K5TexVG9gDugIxCgLsB/nqaqpqdwv31Rx9MVbi1O3kG2VTGffkUOpGSsJRaMmYneWzhs4IUcL7f0qNlZThlKnrgito2TvaOkDRFW+Yt1LEdAPT/AOvWO5QpHtBDAYb654/SueUbGghRxGshX5GJAPrjrVmwdTOqSz+WvQHaD+HPSo4o5ZY2k2l4oBlgWwADStIWgO23UKDjzMc49D2NJaagdJJJDaRbppFHvgAt+ArGu9XmlyluPKT1/iP+FZ4Ls4cgyEDPzc8CnlElQmMbSvUH0/8A18flVObewEYyF8373OCT1Bpx+aDI4Ifafp1H9adZlDKYZGCxyjaSeinsfzqNGCpIjdSV6exqBFmWEvpcNyo+aNzE2PTqKLf/AEuR4Bw0gDqfSQf41asru0TTpraVysjOWXK8dsfyq9ZWNsbxpbdw0fzHKnPUgj8uaq1x2MuxtpWkkgkQqXjb8iP8QK0YtNYtIjr+7mAYj0O7r+RrZMKGdZ8YdVK8ehqSqUR8pQWzZkhcnbOij5/Rhx+RHBq8B69aWlqh2EApaUCigVgFKKUUuKQrABSgUoFOxSuTYbinAUoFOAqbhYbilxTsUuKVybDcUYp2KXFFxNDMUYp+KSmS0NpMU6jFMloZSU8ikxTJaGYoxTqDTIaG4pMU7FGKZLQ3FGKWjFMmxDcSCGB5CfujjjPPb61zv2fc3mTkkysxck5+VRlz/wCyj8a37qF53UA4VOQf9o9/wGce5pJbKN1dVGB5QhUf3VzzUtXNYNRMGKFv7NmmYfvLhyx+ignH50zS4CmqWsfYR7z9duf610bWiGFYh0UED8Tmi3tI4ZTLjLAAKfbAH9KXKW6mj8zlZYz9lIA58uJfzZj/AErQW2JSZQOSkuPwVR/U1sGwtyu3b/d5+nT+dVNSvktCYrZFa45yT91M88+5x0otbcXO5aREMkWnJBJcPmRYPL8tRktg5Bx6VzlxdyXKxxvhYYznAHqeSfepyc3El3vZlwuSxySGBU/rVGI7Ukyu7K7foc5/pUSlfQ2p01HXqNbG47SSueCfSlCMY3kA+VcZP16VPetHuijiwVjiVc+p6n9TVcAkHrt4zUm6d1cmvEVJ9qgDCJkD12jNQEEdavXSCXz7pc4bDL7AsVH8qhnAaKBlHIi+f2+Y/wCIoaJi9EhsFxJD93BAORn+E+oPY112m6pb3qqm7ZPjlG4yfb1rkVgY+aDwY03ke3H+NRKSrBlJDA5BHY1UZOJnVoxqLzPRcUYrntL18HbDf8HoJgOPx/xroxggEEEHkEd62Ukzz5UpQdmNxkc9KMU/FGKLiSG0UuKKVyuUbijFOxRSuUojaXFLilxSuVyjcUYp+KMUXHyjMU5B86/UUuKcg+dfqKLj5TlmHP4Co3OOKkb7o+gqJuWNdM5aFsFyTUuKEXA6U4CnHRFpCAUoFKBTgKdykhAKiuZ0t1y3LHoo71K7BELEZ9B6mqRhJbzJT+8J69l47fQfqaiUmti0ihL589wvmkFmHyL2HOB/n2psy4QqnTqT/sg4H9TWjHAWulfbgrGXx6Hoo/AU37KXXaBwzop+nJP6YrBxY7GZJGQFXGNq5P1PNRgEnaASxPArakt1EHmTusZbLYJ55PT8uPxNZqSCGXzI8M4HDEcA+oqXGwEDq0UhRsblPPfBoRgrEtGr5HQ5GPyoIzknrQm0OpZSy55AOM1IEtrJcxu0lqH45IUZGPeq7tudmwBk5wKswXD2tz5sS45Pyk9R6GoZWEkjOECbjnavQUdBjfMfyjFuwhO4j1NSTXM00ccTECNPuqowPrUWKABkZJA7kUgDd8uMD69xQNwBI6YwatW9r9oJfzI4YF4Mkhxn8PWoZFiG/Y5baeCOhFAWIaKmjeMRujxbiejA4xTUZAhDJknr7j+h96AGxp5jFQwDYyM9/alAmgcMN8bDkMDijKgDGdyng+1P84lVVxkAEfgf/r80Aadprs8ZC3SCVP7w4b/A1s2upWd0QschDH+FlIrj1R2VmUZC/ex2oiZldSr7OeuSP5U1JjUmd7ilxWLpmrE/ublXODjzgdyj6kVuqAQCCCD0Iq0zRWY0CnAU7FLii4NDQKcBSgU4ClcloaBTgKcBS4pXFYQClxTgKWpFYQClxS4pcUrktDcUU7FLii5LRHijFSYpuKaZNhmKMU/FJVE2GYpCKfikxTJaGYpMU+jFUTYZikxT8UYoE0MxRin4oxTJsNxRinAUtA7DcUYp1I7LGjSOcIoyT6ClcOUzdYvhY2/yn99Jwg9PU1zryoUjCtv2SZZ8csNxOT74NN1Od7md5pldXbBQHp5faoAjo3lgq29c8Hpkd/Ss27s6oU1FF4RLDaIH2BX86BtzYwQ2QayomaORHXG5WBGemferl28jOzMiruPOByTgZ681WSIyyLGGUFuBuOBmky4qy1FmaJ4VO0LOHYNt6MOoP8/0qJCoVwVySMAn+HnrSlCrFWBDA4IPanROYnDhQcetIq2g+zkCyqkjYiZl3E9sHNTaghilIReHhjB9iVB/pVWVhJIzhAoY52jtW9p0a6haw7julS6Qy5/uhcD9BTWuhEvd94ybtjDe3KL6GM/TGP6VVZCFVuzdKuaqP9OlP95mb82NMK7tPR/7kxX8wD/Q0mOOyInh/cwSD/lplfxB/wDritjw/qLW0osrliIXP7tm6IfT6GseIkvFHn5RICB9cf4VbeHz5doB2iV0/E5x/SmtNRTimrM7jFFY3hzUGuYTazkmWNcqx6sv+IraxWlzicOV2YlGKUiii4+USilopFKIlLS4oxSuVyiUtGKWlcfKJSp99fqKKcg+dfqKLlKJyUhwAO+BTUG5vbOaV+n5fyp8AJJNdO7M46ySJMUoFOxSgVdzp5RoFOApwFLilctRG7RxkdKR4lcEEdRj8KkxTgKVx8owKAzN3PWs67v1TKWwBbPL9h9KL24MzeRGcJ/ER3qv5OyASFc8k/0H9ahvsZyl0RXgia6nO92Y7SxJ5NOit3eXEfUfKmfX1/rWjpUO0SSY5KgA/wCfwq5bwLCox97HJ/U1KiVGN1cx7m3gtImCjzpAcFn+6p9MdzWY2SST1rX1iRCViHRew/U1QuI0FyVj/wBWT8n0qZIT30K2KSpGUA8UmKiwhlOjQu2AQO5z6UhFPnhaGTy3wWABOO2RmkAioyuxHVP4hgipbeFRKpuBtRuQ/UDPQn2/lT7IyK4eBo/MGRsc43j0OeDXRWlvbT2oxAYvmzs/uN3x7H0ppXLjG5z91Zm3SZHXDKVdG9VJwR+BxVIFdykr8oxketdxPawzxeWyDGMD2H+RXJzWMluWYrnYR8p7ihqw5QsVShbDIuAxAA9//wBdMCksF6HOOa1tKtDMgaQ4jXD8+2f55FV9RjjFxLJEpVSysAe2ev6iixLRSVpIZG2nDcqR6+oq3b2YniVozkuCn+7IOQD7MP1p19bHzSUU5Y5/Mf4g1Hpt19kuVdsmJsBwPTOQfqDzSsJeZGiSwzROjlC43KQ2Dj04711umXM0sSh8t6M+AT+XX9KwdWhElzvtgWhLMVIHGev+NbmglXjLLvBP3wRkE+vsaa0KjvY1QKcBS4pcUXNWhAKXFLilFK4hMUoFOC04Ci5I0ClxTsUUrisJilxSgUtIVhMYpKdRQQ0NxRinUYpisMxSYp5FJTRLQzFJinkUlUKwzFJT8UmKpEtDcUmKfikxTJsNxS4p2KMUCsNApcUuKWgaQmKwfElyVRLKM/M43Pj+6Og/z6VvOyojO5wijJPoK5G0kN5rCzyj5J3ZBntxwP5VLZpCPUksxDdfZoLiLlojD83GSOVYH8xWja2MelWs08irNMD8rYyWP8OPT6VZs7ECGW3lHKS5jbHTH3WH4Yz9DVPxI0zy2ttD998kAevTP+fekPd2OZmZ2lZpH3uT8ze/eo6tTiKFPKiZXPQyD+L1x6D+dVgMnHepNkWbsblhnyCJFx7gjgg/p+GKgiiMsqRKVBY4BY4Ap29vJ8rHAYt9OMUzqMigSEkCByIyWUcBj396v6Hd/Y9QjZj+7k+R/oeh/Oq0cayOSBhEUEk+vT+ZqFwm9ghJTPBPXFANJqzOq1bS0dbbYvzFyjH3YcfqB+dYiQuml36MvzIYpR9Dkf1rqtJn+12CGTDSIdj+5Hf+RqSezWRpCqgCSLYR7hsj+ZqmjnU3HRnGyQNHdeWB9x1kHurbcfzrWnsnsLBZJOX+1bmP8v1Fas+lpJNFKpAKxCJvcAgg/pU2sRibTblSuTtyPqOlKw3O9jmV/wBBu55UGTbykj3Xfgj8jXXqyuiuhyrDIPqK5m9j2z37Efddyfp8mf51peHLgyW0lq5+e2cqPdc8f4UXCaurmrijFPIpMUXISGYoxT8UYpXLSG4pcU7FGKVyrDcUYp2KXFFx2G0qD51+tLinIPnX6ilcpROMkPIHoBUkBYkKOFHU1Gx7fT+VGWK4/hHaus5Yys7lsyRr1b8uacjo/wB1gaonHBGQe9WbYhm2nGf880XOiFVylYsgUuKdtpcUXOrlG4qrcuWBRTx0Pv6/gKugUwQrkH0x/PP86Vwcb6GVHasbiMEEAnJ/wq7eRjyY4wOC6iraRKvOOfWklTLRcfxZ/Q1NyVSshqKERVA6CobyUwwllHzHge1XNtYupSmWby1PyLkD3PencKj5YlOSAmM3ByRuIOeoPUZ+tTT2228g28xnbj6EmtaO3GHRhlJEU/iBj/CpBbKFjBwdhBUnrgdBUijSZz7QIBeo3DKdy574J4/UVQxXT6vEn2KV9g3ZByPyrBs4PtF1HCcgMeSPSk0RONnYWxspLx2VGVQoBJNWdUtibonBG98D/wAdArcsrWO0h8tOSeWY9WNPnt1maIt/A4b60W0NVS9048hUl4OVBre0u/IUpMVdOzp1H+8P61mXtq1siBh87sSf8/jSWkcpmxGyCRCCN3GSPekjJNxZ1CXdu5wJMH3GKlkgjmHzgHOBn2zmsz7M7RFypDsfuHqvtSwzS2r7Qd6dSp9PWma+0a+JFmztfstkI2yGHy5AySMnH8zWTeQrJwueSDk9eDW9Kxntg8EgCn7xPasWQEOcjHPSkiattLEkUYlBYAl1KbV9cNuP9ayLizEepzW0n3WZ1RumO4P8q3tL/wCPpecCma2iNfRsoG6Mhm9ycD+QFJrUn7FyppUM4BhLMJIzwAeo/wA/nXR2tusQLAYZwN1VNOijz5mANv3s8Y/z3FSS6pCH2QoZTnGegpPyLjaKuy+KXFZjartOGtznr1xxWhbXENwuY3UnHK55FJ3RaknsSAU4ClAp2Km4WG4FLTsUYouKwlKKUClpXFYTFFLS4ouS0IBS4p2KMUrktDcUYp1FO5NhmKbipDSGqQWIiKSpDTTVIlobSU7FJVENDaKdiimJobijFOpKZNhaKUUvA68D1pFJGH4luCsEdnGfnmOW/wB0f/X/AJVn6Lam5tlIbayzNtb0baCP5UySR7y/ursg7Vjfyx7Y2r/Oug0iyNlFIh6OVYe3y4NSabKxdjbeisVwSOR6H0rmdbdp9QkhgyWVRGSB0z1A9z0/OunlZljJjXc/RR7+/tWZd20dnaF8NNcSE9BgyO3X6ensPrSEjk5YP3q20K+ZKTj5ORn0Hr9aTb5UYOPn3Mp/3gQRW+0L6cFhixJqt1xuUcRL7elZKplbQdtx3H3DH+hoLuO+zs0c9yF/d+U4z781QgXPAGTngV2H2L7No2oW5+6PMKn1XtWD4fhWTVIw/wB1QXx6kc4oEnoys9u8drKp4+f5vw4A/Mn8qqhDW3q0Zt7W3hY/vJSZW/p+pNZmz5Qe5/lRYaZveF2+SWPGOAfqR3/Ij8q6HFcz4aJ+1smf4Sceo/ziupxQ3YwmtRmKMU/FAFK5NjPmsUeVjj5JVkEme+4KP6Vl2EEtprQUj5WHlsfUlAw/VWrpcVUvIQUaZR+8Xaw/4Cc/yz+dTc0XYnxS4pxHNAFJsSQ3FG2pMUuKnmLSIttLipMUu2lzFWIsUYqXbSYo5iiPFORfnX6in4p0Y+dfqKOYaRwpGWHGSQMUrgJmPIb/AGvSk53jBweMe1LKqKF2MW9frXccK+FsaQBxjnr9ad5fy7gflyOfQHvSbgrgj5lHQGrtmIpIWj9c5B9KDSnBTlYgiuJIm2SZZRwc9RWiuGUMpyD0NRG2RiM+mDU8UYjyF+6TnHpUtndShOOj2F20u2nAU4CpudKiM20u0elSYoxU3K5StdMY4HZfvYwPb3rAjieeRvLHHQflx/KtnWGK2u1f4jz9KTSbYxxF3HLHK/TFUnZXOSpDnqqPRFzbjijFSYpMe1Tc6+Uo6mB9gmyccD+dZOhJuvWbH3UNamttsstv99gKqeHky9w+OwFV0OWavWSNjFLinhaXbSudPKZuqWwlSN8ZKsB+Fc/LmOc7eGHP412ewHgjIrkb9CLufjADU0zkxELanS6fMLm2WTGGHysvoRRd2qFGcDBwM4746VnaTeGIPHJE7ScA47+laiX0DfLKrR5455FS7lqcJRtJmbbMbchnBMbHDD29frTb5ESX5MYPIweo9a0tQgDqrRgcjrnjH+efwrGbHIBJweD7VS11MKi5fdJbFmW6TaR179KSRlmuJZmbCls/UelJHhI3fHX5R/WogOR/WixPNpYsSSySw7EJESYG3uevU96W3jYGMvGQqvktjsf/ANRrUsLFQwmxlGX7ucg+4rSESDOEHPtUOaRtGm3qylNZJcQRjcu5ejDuKitdNa3nEiyAgNx64rTVAowqgD2p2Kz5ma+zW4gFLilApcVNx2ExRinYFGKLisJilxS4NFFwsJilFLRQS0FFLRQQ0FJTqKCbDSKaaeRTSKpBYYaaaeaYa0RLQlJiloqiGhKKKKZNhMUUtFO4rCimTRmSJowcbhjPt3qQUoqSrGTY6eAjOeAzDH+6Gz/QVr4pFAAAAwBTwKlsYgFMkCR77iTkKv5D2/z6VLimyxiWMpnGe9RcdjCjzaW93rFzhriXKxg9F7YH+egrGgjYvbgclfnx6jGf6Vs+IQX8q1jGEQDj0J4/lj86p6Cgkuou5jJH1H/6i1UnpcDodTXOmXQX/nkcfTFcr4cH/E3h/wB1v5V1upLjTLoDgCFh+lcnoAxq9t9T/I0ovRi6FvX18zUThCfKQE/0H51ltCY4t8n3icKP1P8AT8662+t1HmtsDu7Bz7gcKv4k/wA65rUTm4ZFO5If3e71Pc/ic1UXcSJdHPk6lE2eCBn6Ngf1rr8VxCbgsUy87eD+Ga7rrz61M3YTVxuKMU7FLis7isNxSbafinYpORViIrQFqTFLilcaQwClApwFOC1DZaQ3FLtp22lxgEnoKnmLURm2jaO1ZBuf7QvVt7aQeWRvdsZ+QdBj3PPPtW0qhVAHYY4GKb0Glcbtp0a/Ov1FLinR58xfqKnmLUTzw53DHXipJj5oEgGDj5hU1vb+aC5Ptj8KhbEU7K3K9GxXq3PO5HGF3syPYSm4DqcVJh4JtydVGT9M1qLHGyKVAK53DFVLiB9srnuAPwqbm8sO4K6J7e5Sbj7r/wB01ZFYpDbYmXIYZGfcGtiBxLCkn94UpHRh6rnpLckpwpBSioOtC9KrC8TcQ0bqB1PpVqmNGAjbV5PP1NJW6kzU/suxBdQrcNByNm8MTnqB0FTu6RqM4GeAPWs3OUkgzuK/MhXse4FKJxNLCXx8q857mr5DkWKS6av/AIZ/5mpilxVW9uTCAkf+sIz9BVWNbtmZ1kckEDr1qVG6ubTxMYz5Ersi8QEbYU+pqTw+mLWV8fef+QqlrDO1yA5yVUCtfRUxp0XuWP603pEzpPnrtl0ClC08CnAVlc77EZU4+XAPqa57V7MxedKXLs4ByfbJP8h+ddMBWDrtz5qNFGuAPlLk9up/kKqDdzmxKio6jbKNAlvcySKMoY2YnrxwfqOn4ildI5JSVkUqDhRnsKh0e1e4iRsEjnk9AAOP14qW4tJIIw7jg9zVq19zjlflvy6ElndLHmGdS9sxxz2pNTgaO4L4zG4BVlXC/QVWyQFV87OuO9alw0Z0+aGNi0a7ZIieu3OCPwND0dxRfNBp9DHALEKOSeBWxawRw23nXSLGyEo6sPvj0x61m2rpFcxSSglFbJAq8ZF1KeTzVkPaMIRlB67e/vRO/wAgpNL1EuNTmIxbRiKNcDkZPt9KZJdahCVJnJDdDgYq/baZIGcXDK0bLtGOM1blsUdEQ87cAkj0rPnijf2dSSu2ZcOrzLgTxB16Erwa2YZYp4xJEwZT+lZs+lsWIXlWVSSP7wOP5Gk05Jba88luFkUH26UpcrV0ODnF2lsa+KMU4CisrnQ0JijFLiigVgxSU7FFMVhMUUUUEtC0UUUENC0lLSUE2A0004001SCww00080w1ogaG0UtFUQ4iUUUUyLBS0CnYpNi5RtKKdilxU8w+UQCnAUqin4qGylEaBTgKXFKKhsdjD1mMK4YdwW/z+f8A47Wb4dBS8jbGVbKn264P5jH410l1bedIgIzvdV+ijk/596xtARkunyvIc5H+yTg/kQpq1L3WS1qbGqjGmXZ/6ZGuT0Ef8Te2+p/ka7DVkzpd2B/zyNcjoAzrFp/vH+Ropu8GKSszr7tdsLOgzLkbPdui/qa469hEXlW6nLM7MT687R/In8a7x4t2wn+Fgw+orjrqEtftJ/DHmMe+0YP65qaUwcbFfSQHfyn/AIpEC/qD+hrsYwTGmRg7Rn8q4/SQBOkhHCzKSP1B/Rq7crinVdmJK5HijFPxRisrjsNApwFGKcBUtlJCYpNtZmptew5aC58tAMmSXG1f0/QZNZ1j4jkEm2/iBhzj7RGhAB9waahJq6HpezOlC08CmeZH5Qm3gxkZDLzke2OtY8+qxRzloplaNjtOD909eQeVNRZyLskbmKytdv47ayuolOJvKOPbPH9auWdy1zZfaVQEndtUHrgkf0rjfEd0lxNO6NlHZFX6AZp043lZjk7I0vCq3EqGQx4i3bjzjce2T3x2Xp3Nbt/fJaukQG+Z+QoGTj8KzNLuotP8Pm8aHG1flOPvk9Bk9fw4rn7KM3+oPc3b3Myk7nkjhLrn6YPAq+Xmk29kK/Kkjt7aR3bEkcqsem5ML+H/ANercY+dfqKrabbmGDCzJLE3zIyJtH5Dj8sfSrsa/Ov1Fc0pK5tFHE6cubfP+1/QVUvYSk6qOd+Of51oaYubRT7mm3kLkyTngIm1B7nqa9bm94wlT5qESvpcmd0JPA5Wr0qFo3UdSCBWRZEx3cRBHPB+h4roNtKbsy8I+enZ9CgLcbJBt6MSPyp1ghS2VD1UkH86u7aFjC5AGMnNRzm6opSuiMLTgtSBacFqXI1sV5I5GA8ttprNN3NBMVZlkA6gdPwrcKBhgjg1Rl09RukBBbHU/wA6qE49TlxNOo7Om7FS5aOSNLqHqrYZSOlUo32yb8Zwc4zinBvKMqHOx1x/UVDXRFaWPIq1HKSl1/UuQRvdTGRhnc3P9R+VaE13bwNsySR1C1liZ4omjjyu77x9/SpY7ZnBEaHzFwQD/ED/APXqJRT1ex0Uq0oq1NXk9zOv3825kkwQGOQK6LTE2afbj/YzXOXHLNgdDiuvgi2QRIOiqB+lRW0SRvgG5SlJgBTLgTeXmAqGHXcM0stzBC212OR1wM4qK8ujEkTwFHVuT7j+lZJNtHdUqwUXd7dtxIZWubd1XCyg7Wx0HvST6fF9ikiRctjOcc8VHpZjN3KyEhGTcQ38ODUE93Pc3OyAuIweAnBI9arlfNZHN7ePs1Kerehd0SAw6dEjDDHJP59fyqK/eN7sxyk+XEmcDksx/wDrVpQqbe0zO2BGuST6VmWcLXFw18Ubb5rK6nspH9KiL1cmXU+GMEZ94zOyNsVA4yqqOnOOveoNzoGjOQOQQf8APtWzp9ubqaS4deFAMS9sZz/n61l3NvNGPNlBy7sCT65reM1flOGpCVufuVqt2iTCRRFujLgAP15PT6ZIqvGVEimQNt77ev4V2NiltNbK8HzIeMkYIOcke3PNTWqci2Kw9Pne5ycSyzvIJGcsF3HJORzVuyvbu1k8uUNLHkgqTyMehrpTZQGdZxGokGQSB1B7GoH0yLKsv3gQefWsXiIvRo6Vh5x1THQuk0ayxMGRhkEUpUE8gZrO09DZam9iQfLkXcnoD/kVsFKzk+VnRCXMtdyHFLipdtIVqeYuxFijFSbaTbT5hWGUU8ikxTuKwyjmnYpMGncloSloop3IaAUUUUybCU006kJpodhhppp5ppq0w5RmDRinYo21VxOI3FLilwaMU7k8oUoNABp+31qW0LlEyKcAKcqZ6Cn+XWbkhqIwAU8Cl2UoWockPlALShaeFqRUrJyHykYXvWfZWpVmIGHhuZB9UbnH6g/hWuEpyxBWZuhbBP5YqPa2DkKGpqBpl4T/AM8W/lXF+Hf+QzZ/7xH6Gu51ZA2lXqjqYW/lXBaKxTVbJh/z1WujDvmpyMaukkeiMAqluuBnFc5cW5to4y67mSPe/uT8x/Vq6jFRTQxzIyuMhgVP0NcsKnKbONzitChL3U8BHzlAQD6rtP8AjXYlfSsmysvL1qd4zhQD/Qf1rc21rVqXZnGOhBtpNtWNtN21kpj5SHbQBU2yl2U+caRm6larcQfMhcp8wQHAY+h/z0zXL3+kXHzXN3IThCUjHARR1OBwo6AAckn613Ow1Dd2aXdu9vMMxvgMAcZGc4qoV+UbgmcR4f1SewjeKfP2NgSrE8oT3HqD6D61BeW10Y5Li5VBL1QmRUyOuFH8XH4fWrXiKzeCaSGKI75XLHA+7GCFRR7E/nxWbZ7xcm3uDNv2iMJGPnb/AGN3JA+n0rrjZ++jFu3us6DwZcsQ8TAHe2Rgc8ckn25/UVzupKovmjQlkMrEDHUFuP61PbG50zUGAgeNiCEjY84Pr+We1Duv9qLPudFKiRdpw3IzgHt35pxhabkuopT91Is61PLJHb2FzI0SxDzGRo8MCfujGTnj1xjNafh201eIRyFI0teoVsZ/nxWZpnlyX8rTWQmlY52uryCP/gI5J+prt7G1jRFlW3iicj/lmpQEe6n+tY15+zjy2NKS55c1yyMDoMd6fGf3i/UUbD6U+ND5ifUV57kdljjNLH+hR/U1NcxtJEVX649fSm6WP9Bi/H+dXMY5PQV60n7zFSinSin2Odtod1yB2B2D/P410GKr2duNqSsoG7LbfTJGP0Aq5iic7snDUuSPqR7aXbUmKMVFzpsM204CnYpcUrhYhmmihxvb5j0Uck1mXV5FcqI2WREwSMjIJ7ZxWjJDAheaQ8YyxJ7Vk3RSXbJK4hg6JGoy7e5rWmk2cOKlNK116f5lIMNhjwCTyrE9Pw96aQDJw2Bn7x7flUtuoaSTauVVcsGHaoA20MAOD3711o8Z7Js14X0u3j2NJ5rHkkLnn2q1HqFht+V9uAcAqRVe00yKaPzZHLK6grt4xVfULH7NumHMf8q5rQlKzbuelzV6cOdRVv68zKjAedFPRnAx+Ndxs5rirIbr63z3lX+ddwKWJeqHla92TKGoSwRIVePe5HQcEfjWTbzRK7xSqfJkzkH+A9iK6corfeUH6is7VrFHha4i+R41OQBww71nTqR+Fm2Jo1H+8i9uhgCV13hTgMNuB6ZrT0+8hto1VLdpZmGWI4x7DNUbC2ku5HSKMOQueWwB7mtiC01eONBHJENowqlR0/Kt6zh8LODDRqX51f7rlxDb6raYRmVSQWXoRVoWyrFIicFwcn3xjNJZxPkvPAiTdN6dGFXcV5052dlsevBXV5blWGBYYkjUfdUD64FZPiQAWcSAfM0vH5Guh2isTXgHvtMt/wC9LuP5iqoyvURniLKk0Z+tWCQCN0GAwCY7ZAH+Bq94cLtbMxwy8YYdfofcevoaua7b+bp8rAZdPmX69P61m+FQ4a4Q/dODj3Fa8/PQbfQx5VDEK3U6FRzTwgNAWnAVxNnYU7m0SWSGTpJE4YN/MfrUpSrPFIVFHOxWRVKe1N2ire0UmwU+cCqVFJtq15YpDHVKYFUp7U0r7VZKUwpVKYWK5WkIqcrTdtUpBYhwKTFSlaTFVzCsR4pMVJijaTVcxPKREUhFSlDRs9qfOOxBtNJtqyE9qesQNHtEgsU9ppQh9KvBEHakwB/DS9sS0UxGT2qRYj6VY59KNpNS6rJsRBAOuKXjsual2j0pQBU+0FYi+Y9BT1Q96lAHpS/hUOoVYjCe1PEY70ZNOBPepcmFhdoFOAApoIpfxqGIbM0vlnyNnmdt+cfpVGG/kF0trexpDI/+rZWyH/DtRq93PZwo0EHmbzgnP3aqSSJqunhGZUvAMgD5cnrgH24/StoU/du1ozOU9bLc1bwZs7gH/nk38jXnmjDdqdkD/wA9V/nXdWNw93pTtKB5yo0cg9wOv41wOnbheWxT73mLj65rpwqaU4sxrNNxaPTjRRg0uK86512KtrDsZpm+++cj0yxP+H5VZpcUuKHK7BQExSGngUuPap5h8hHRSmkFAWGu6Ro0kjBVUZJrA1rUfMt2VI7+BMf6xoNqn67scfWn+K9Qe0tEjjMis5yWU4yB2yK463tdQmcxI8weVtu0Mcepz+f6GuuhRuueTMKk7PlQ63vpw586QNsYDdJkgYztB9Rn8RmqrhvlmLMCxZvMGclvTP8AnrVu9sUtbprSIeY6r8x9PUn/AA/nUcqC2jNqH8yR8F1xwh7YPc+tehG266nLK+zIoE8sLcbgQDyucE+o96l3fuhuYbyAAE6svXHsOfx/CqoO3sOe5FWbTYP3kqyeUpALxD5lJ9D0rRrqZ3O28OXISBLVbLyeMnAw31bufrW+eBk8D1NefJqepok0dhfTSW6kbWlALqDx15xz/SqJkv55GMssszhS22RiwYdxivPnhHOTk3Y7I4hRSVrnpiTQu2xJo2b+6HBNTxg+Yv1FebxWlvBqFrKwH2K52Op7hW4PPsc/lWrFLrelXVxGlyZUtSHaKQFwYyeGHfHr6VjPCr7MvvNI1+6H6WP9Ag/3auAVX0sf8S+3/wByroWuqb95nVR/hx9EMxRipNtJsNRc1I8UVJsNJtPpTuA2lxTgtPC0mwKt08cUDySLuVeQPU9hWFbW8t/K0kufnyS3p7e1bd5A1zMsQB2INzH3P/1qsWdqsEO3A3E5OPWtI1FCOm5x1aTrVFzfCvxMjU0is7ZjGMSy/Jn2xyf0/WsQYQoWG4YyV6cVq+JWxcwx9ljJ/M//AFqLyy8p7GGNA0kgyc92xwP0ropySir9Tz8TBzqy5do2/Ek8PyMVlizlQcgelTeIHCWGzu7D9KTQESOe8t925kYc+oHH86r+KWw0EXtn9f8A61Ro6x0OThgnf0/EzdGTzNUtx6Nu/IV2iiuV8Lx79TLY4SNj/SuxCVnip+/YvLI2ot92RgU8DPBGc0/ZSONkbv8A3VJ/IVycx6JhaVD5d0LmPPlyySRkdgAeK6FRVDRI/wDiVWxI5Zd/4kk1pKtVWneT8jnw9Plpq3XUVRT8UAU4Cuds2sNxWDfjzPE9hHnhF3fzNdDiucUmTxiR2RCP/Hf/AK9bUN5Psmc+J2iu7Ru3W0W0xcZUISfwGay/DMJW0aVx8zE8+3XH5/zrYkQPG6HncpGKg0yEwWEETAbwg3fXFZqpam0XKneon5FoAU7aKSlFYNmlgK0badRzS5gsM2mmlal60u0+lHOKxBt96TafWrGykMfpR7QZWKmmkVYMZpDGatVEOxWIzTSParJiNIY6pVEFitj2pNoqwVx2pAB6VXtA5SEJntTxDntUucdOKXc3c1LqPoLlGrAO4qVYE/u5oT61JuxWE5yLUUN8pMY2Cjy1H8Ipck05RWbk11Hyoj8lTyRS+SvpT5HEa7mDY/2VJ/lUNpOJoRcsyqjk7Bu4wO+fU9aOaduYOWN7Dvs696RoowO5qRWEiB0OVPQ01o2PrTU5X1YnFdEVmA7Lim4FTmJs85pDGAK3VRdzFwYwIuM4o46U8Ie2aPLY9qOcmxFj0oxU3lH0pfKPoaPaILEBqKe5trfHn3EcZPZm5/KrogY9qzp/D1nLvcBhIxDbic9KuFSnf32RJSt7qI5bqzvYJILa8haYj5ORnd2xmuWg+0WOoRS3CSKwPQNk56Gta78MNHbyTGXMgOcDPJPpisS/uJ5hHFPkyQ/KS3DP6ZHqOn5V6OGUHdU3dPc4qzlo5KzNrS7kJpesTBsYOV3dQSuMfWuWsDtvLU+kqfzFXUuc6fc2xBLyyLIT04UHP9KzolLyRoDyzAfma6YU+Vyv1/yMpTukemy6npkblXvoFOem7P8AKrkapIivGysrDIZTkGqH/CN2bRrHLubam044zzn/AB/OtaG2jgjEcShVHYV89VqUklyN3PUpxnf3kR+UtMZQvarWwUbV9BWPtDblKWaMmrh2DsKhd+flqlO/QXK+5WYU2p2JI603B9a1UiXEytQsftlzZM+TFFJvK9uBnJ/QfnVuC2hhIZEG8Mzbj1yxyatY96MCqdVtWJ9nrc529sLLT4bm8mZnaRyQB95jg7VH0Jz+FcTeS+bOZFiESuAVUHJAxjr+H612njORIrKMmQCRsqidznqfyrjbeJ7u4BkOQzYPr7AfpXqYTWHPI4cQrS5UOgguJoZ2jhUpHGXYnjaoODj8asWKG2tU1GVEntmmMTW7MRuwud3HpninbJYBHHclhJKjtKinBZDgjP4jOPY1LaIX0ue1Z1wryOnuwABA/DFbylp5GSjqa9kbXU5QtsAl1JAvmhxtLFZFIPvkdxTp9NuEvQ9vETuLKrY4ztPX6MgP41z5if7NFdqSHReCOCvBx/Kul0bxGRtt76QshA2XDADJPZvxzz+dctWE4XdPXyNoSjLSWhfOhRTW8McnyBCw29cKzE4H51o21o/nWksuGkSMwyE/xqcf4fqan81qfHMfMXK9xXmSqze53KklsjltHXdptuf9n+tXglVdCG7S4fbI/WtIJXoVJe+yqX8OPoiEJTglThKXZWfOaEGyjZVpUp3lrU+0Hcp7KNtXPKX1pPJ9MUe0QXKoWnBanMJ9KTYR2o50I4vVWF3rXlqcrvSIEfXn+tb19GH1TTlA+6zOfoBxWOibdagh2qB9scgDtjHH6Zrp/JHnNMwyQMD2FdlWajyry/4B52Hg5ubfVr8NTG0aEDUr5/oQR3zmszxW3+nhPRV/z+tdJplrLFJdTTD553DY9BjgfhXH+IZRLq9wQchW2j8OKug+as35f5GOLXJhlHu/8zS8GLuu7o9hGP512AWud8DQg2l3MPvNIF/AD/69dT5ZHauTF1F7Vo7cvjbDx/rqRBKqaufK0q8kHURN/LFaIWs7xHxod57oB+ZFYU5XnFeaOmtpTk/Jkunw+XY2yY6RL/KrYWnwoBFGvooH6U8LWUql3cqMbJIjC0u2pdtOC1DmMhCHiuX0L/SfEeo3H90MB/31j+ldZO4gt5Zm6RoW/IVzHgWIul7dt1dwn9T/ADrooytRqT9F95x1netTj6s6PbRtq1sHqKPLHqK5PaHXcq7fajbVny6TyxS9oF0QgUYqbZShM0ucRXpwNT+WtHlrScwuiLNGam2AUm0UuYWhDmkOKlKCmlKFIasRmmn6VIUNN2mqUikkRnFNO2pCD6U3HtVKRVhmBRsp+Pakwc9KfMOw3GOlOHvTgCacE9qlzCw0fSnBgtL5dBiPqKzckwE832qGc24gKvCjqflEYA+YnsKkMZHHFRtCxYNjJHTnpVR5UyWmLHcvjMtu8SdMkgkfUDt71MZVHU1W8qQ96PIf3NNxgxakxuE9aYZ19P0pogYDnNNaPA6800oCdydJkPfH4VJ5yfWqWxhTlUg0OESdS4J0/umnecP7tVhS/hUckSbssCUHtUN3fW9nH5k5IB+6FGWb6Cms4RSzkKoGSSegrl7u91DULl202HYmNiysuWI68Z+6DjPrW1HDKo9dkZVKrivMuN4lu5pHFrpLNEoJYyNg4H0HFcxqdz51yZl8yJsY8pgvy569AP5VozaXqVrBLeC4lLjkjzMH6+/0qisqXckkk7xpdorP5hHExx90joD717GHp0oPmppW+ZwVZTlpMoLHlZDjcyrnb/P8qqDjBrbsJ82+pb8IJY/mkA57naPqf0BrEHSu6Mm5NPoc7SSTR2dnNrumhYo3WVHQSJHKCeO4Bz15HFbOl68l6wgmQW9z2XOVf6H+lQaVqlrqESRYCTRqP3ROePUHuKtzWltM294l3ZB3Dg5FeBWcW2qsLPuj06cXZOEro0DIfU00uTUOaXNclkdI4k000maM1QwOaKTNLmgLhiqmqX8Om2Ul1Nzt4Ve7t2FW64vW2fWNWNoh/cwERp6M5OCf0x+Fb4ekqk/e2W5lWqcsdNzD1Ga6u5DeXJBcybN3pwCFA7AV0/hzTokjF8yBljBdeeA4GD/7N+lVLiwMGjLeyLgtNFIVPbja2a1dZeLTdAeNflacbcA88jn9K76tXniqcOrsclOHK3OXTU46eSW/u5btTmSSThc889P8KhjMynagYMGPH4cj8q0NKt45IldkbJk8lyOwf7jfgQa0Gt5ZL3VZSm+W3mSRsdfukMf611Sqxg3Ht/wxzqm5e93GabEl5CViC7WGCAMFGxx04IPrgVmNA8UNzFIhys6rtPoNxNXND/0PVrXsJFDZ74I5BrqtU0wXmTGEBIY5PdiAP5VzVK/sqlnszeFL2kLrdGL4d1ZreeOxuZC1vNnyGY/c5IAz6HFdjH/rF+orhNR0x7a3XzQSA4jBXjKKoyfzya6LwvqR1C0QSt/pMJCyf7Xo341yYuClH20Nup04abT9nMg8ODOlJ7O1awWsnwxzpn0kb+QrZArSs/fZtR/hoQLS4pwFLisLmg0UtO20baV0AzNLmnhTTwvtSckBGDTs0/FG0elRzIDlruONPGVmUHLoZHHvgjP6CumGw9q5qQeZ47jXtHb/APsp/wAa6gJzW9aWkb9kc2H+3buwwoBbAwBmvH7ifzLiVz1Zyf1r1vUZPI027mP8ELn9K8X3559a7ctWkn6Hn5rLWK9T1LwHFt0ISkf62V2H0GB/SunCKe/51l+DoAnhvTgepi3fmSf61ueWBXk4mpetJ+bPQw/u0oryRX8nPpWP4shKaDct7p/6EK6EJWH40BXw1en/AHP/AEIVGHn+9j6oqvL93L0Ze8lwBx2pNrDtV+MkxISOdo6fSkbB/hrP2jN1UbKVGasFRTCi0uYvmRleIZNmiXrf9MyPz4ql4IXbom7+9M5/kP6VH44uBBpSwDO6d8e2Byf6Vf8AC0Ri0CyHQsm8/iSa7X7uD9ZfocV1LFadEa+PelxQMijPtXDc6w5pKduFGV9aVwEoxTvl9aXA9aLiuR80ZNS7fajYfQ0uYV0R5pcZp20+lG2i4aDMUYp3Sgt7UXGRke1NI9qkJFIT7UXGrjCo9KYVFS5FIdtO5SZFspRHT+KMgUXY7sQIKXbSFwKY0uOlLVhqSYpcVWadvUVG0sh/ipqDHZl3imlkHVl/OqDMT1Oab+AqlTFYvNJCOrr+BpPPg/56VRx9KMCq9nHuMttcQD+Jj9BUTXSdkNVzimEE1pGEQSuTm5PZR+VKJ3PcflVcLTgKbUA5SUyMeppN59aZzRmkmhcgsirLG0cg3I3BB709cDgAD6Co81DePKsJWH/WyHYh/u57/gKtO+hEo21M3UZ5tTuzplqcQRkec/8AeOegPtXP39sA07QRr5Nvtidh3bufzrqbeJNK0+eTqygtk9T6Vly2xs/Dd07tl7jYx+pI/wDr16WHrKLtDa6S8+7PPrUW1eW9m/TsjNsv9Hs3kuIpBb3AdVkjPzZA7/7PPbrWNjj3r0A2Uc+iQ20g+7CCD6HGa4DtXXhayquTW9/+GOXEUnTUUzrItDE1pbX1pKySsiyYzjnHY1v2D3LwAXaASgcsOje+OxpmisP7Isv+uK1e3CvFr4mUm4y1sz06VBRSkuoUYo3ilD1y85tyDcUYNSbvpRupe0YchHijFS5Bpfwpe1FymfqdybOwnuAPmVcIP9o8D9awvD+mTrKJpRwkm7J78A/+zGuouIVnRY3UFdwYg9wKkRQihVUBQMACto4rkg4paszlS5pJvoQywpLGY5FDKcZBHXmue8YRINPhUA7h8qj2GP8A635V1GfasHxcpfTUKjEiyZU+h2mnhar9tH1CvH92zH8J28jS7mzhPldfTnIP5j+XrWjopx4j1yM85YN+v/16u6HAsaPchAPOAI9uOf6D6rVLSGA8Va0PUA/qK6p1vaOo/L9UYwp8ih6/ozD8R28lpqTsgKABWgYHptAzXWaNdm+02G4LBnxtfHGCPWk1y0iu4IN6AlJl59FJw36VmeDpo1guLNlKTRtyvYj1+tE6irYZO2sQjF061ujNbU4Fms5gy5IRsfipFczpSS2WuWzpnawRJF9Qw/xrsyAeCOKpyacnmrND/rFVQAf9lgR/KsKOIUYuEtmbVKTk1JdDO8J86fKPSX/2UVu7aw/BwzZ3Q9JR/wCgiui21viZWqyQqD/doi207bUu2l21zc5sQ7aXbUu2l20ucCMLTgtPC08CocwIttLsNS7aXAALN0HJrN1BHI6TEbjxnrFxxtgQRD6nH+Brqdh9K5f4fubtNY1Futxdnn2xn/2auwxW2JqtT5e1l+Bhhv4d+7b/ABOd8YSeR4bvz0LoEH4mvHC/yk+1ev8AxDIXwxMx7SL/AFrxjOcKO/Fevlcr0W/M8fNHesl5H0HocflaNp8fTbbxj/x0VoAmm28YjgijHREVfyFSYr5qdW8mz2o6RSANXPePXx4Wu8d2Qf8Ajwrottct8Q1H/CMy54/fR4/OtcLK9aHqjKvb2UvQ6O0JFnbg8nylyfwFSEj0qKEFYI1HZAP0pxasnLU2jHQCBTDQTSFqakaJHDfEeUhbGMejt/KuusF8mwtYsY2QouPwFcf45An1rSbbu2AR9XA/pXbkjPSu+vO2Hpx9fzOagr16j9A34o3000lcV0dth+72ozmo6KOYdiTGaXb71FmlyfWlzCsSYPZjQd/940wMfWlLGp5xWDdKP46PMm9aTJpM+tHOh2F86QdQPyo+0f7IpNy96Q7PSjnQ7LsL5w9KTzRUbY7cUw0c6KUUSl89DSFj61DnHegsafOUokhY+tIWPqaiLGk3GnzlKI/dSFqjJpM0e0HyjyRTS1N4pDT9oPkHFhSbhTc0lP2gciHFhTS3tSYpMU/aByIQtRuo20bfaqVQVkANSAGmBD6VKqPSdUlpCYpNtTBPUijYKn2pFyLbRs5B7ipttLtFHtSblK7tvtEIiP3S6lvoDn+lZvizK6QQP4pVH866DbWD4tGbK1j/AOelyg/nXVhKt60F5nPiP4cvQ1/Lxb7fSPH6V5eK9aKZ3L9RXk7DDEehIr0cnnzc/wAv1OPMPs/P9D0Pw4m/Q7Nj/cI/U1p+UKzPCrrJoVtj+Dch+uT/AI1sYryMTJqtNeb/ADO6jL93H0RF5QpPKqWisOdmt2R+XS+XT6UUczFcYFNOxS0UriuGKMUUUgDFUtWtjc2MkS/e4IHrV2iqjJxkpLoDV1ZkUUIiiWMY+UdQMZ9653SE/wCKt1n/AHR/SunzXN6P83irWn7AAfqP8K6sPJuFR+X6oxq/FD1/RnQNGGUqehGK5yzt/sfiOWLlVmLMh9eBwfz/AE+tdNUMtvFLLFK65eIkofSsqVZwTT2aNJw5rPsP2UqLh1+tLmhD86/Wsrs0Oc8FHK3qe6H9DXU4rkvBTYvLuP1iU/kf/r12OK9PHaV38vyOTDO9NDMUuKdilxXHc3GYpcU/FGKVwGAU8ClxS4qGwExVPWZfs+j38/8Act3b/wAdNXwKwfG8wt/CupOf4owg/EgUqfvTS8zOrLlg35Gf8NITH4Wjc9ZZnb9cf0rrsVieC4fJ8K6Wv96Hef8AgRJ/rW5ijET5qsn5k0Fy0oryOM+KUnl+GAv9+dR+hryLT186/tIR/wAtJkX82FeofF6XZo9lHn78xP5Af415v4UTzvE+kRet3GfyOf6V7eXvlwnN6s8THPmxNvQ+jD1NFFFfK8x7otcl8R2P9gwQg8zXcSfzrrK4/wCIx/4l2men9oRZ/WurBv8AfRMa/wDDZ1pGAF9OKaacx+Y/WozWKkdCENMNONNquY0RwmvHzvHmlwDnYY8/mWruK4FJRc/E3HURbgPqqYrvq7cY7KnH+6jmwmrnLzYhpKdikxXHzHYJRinYoxS5guNxRinYoxRzBcbikxT8UYpcwXGc0c07FJijmHcZikKmn4oxS5h3I9ppCpqSkOaXMO5CVNNKmrGKNvsKfOVzFYikxVnaP7opNn+yKXMx85WxRtqzs/2RShPYUczHzlUITS+UatbR2ApCPYUuZi5yt5dJtHpVgqxppQ0udhzEBFHFS7D6UbD6U+djuRUfhUm32pwSjnZLaGAn0py7j1HFPEZp4Q0c7IbI9vtS7TUgU04CjnIIglOEdS4o20+cWpHsrnPFfN3osGfv3QP5Ef410+2uX1n9/wCMNGtc8RKZT+p/9lrtwMv3vN2Tf4Mwr/Bbvb8zpsfN+NeT3ieXeXCf3ZWH6mvWtnvXl+vRGHWr5CMfvSR9Dz/WvRyKf7ycfL+vzObHr3Uzp/BEm7Tp4v7k2fzA/wAK6WuT8BtkX0ee6N/MV122uLMly4qa/rY6MI70ojaSnbaNpriudI2il2mjaapMBM0ZowaMH0p3QWDNGaMH0owadwsGaM0lJmgLC5rndBIPiDXH/wBsD9TXQjqK5rws3mX2rzf3pv6tXXQX7mq/JfmjGr/EgvN/kdNmjNJmjNch0WA0qffX602lT76/WgLHI+HC1p4iWBuCwaJh74z/AErvMVw94PI8aZHA+0ofzA/xrvdtevmGsoz7o87DOycezI8Uu2pNtLtrzjpuRbaXFSbaXbSFzEYFLipNtLtqWLmI8VyPxPby/CNwfWWMfrXZba4n4sf8isq/3rlB+hrTDr97EwxMv3UvQ6PQofJ0PTYv7ltGP/HRV/FLBH5dvCn91FH5Cn4rGSu2zWOiSPJfjRMRNpFvnjbJIfzUVyvw7j83xppS9Qrs/wCSMa2/jPMDr1hBnlLXP5sf8Kz/AITR+Z4zgb/nnbyt+gH9a9ul7mBfo/1PCqvmxnzR7vRS0V8zynvDTXIfEn5dCtpOyXsRP612BBrkviUufCN039ySNv8Ax4f41vhVatH1M6/8KXodS3Jz60wimWz+ZawP/ejVvzAp5rCzTsdEdhppvenGk70FnmHhVvtHj65mPpM364/rXpleW+ACX8X3L/8ATKU/+PCvU69HMv4yXkjkwP8ADv5iYoopa887QxRRSigQlLS4oxQAmBRgUuBRigBMUYp1JxSFcbto207IoyKQ7jNlG2n5FGRRYLsZto2in5FHFOwXGbaNo9afx60YHrTsFyPAHek4qTaKNgosx3IuKQ1NspNgpcrDmRFSVNsHrRsHrS5WPmRCaTFTbB60m0VNmPmI8H0owR2qXbS4osLmGL0oxUmOKMVVhXI9ppQtPxSYosFxMUtLSUxBXIQf6R8RJ26i3t8fT5QP/Zq7ACuL8Jn7V4p1+9/hDeWD/wAC/wAFrtwnuwqy/u2+9owrayivM7OvOfGihdfkI/iiQn8sf0r0avNfGjE+IJQe0aAflXVkn+8v0f6GWO/h/Mt+BZduqTxf89IT+hH+Nd7mvMfCs/ka9aEnhyYz+I/xxXpuarOqdsRzd0h4F3pW7MWim7qN1eTY7RTRSZpM07AKaTNBpuaaQxaKTNJmnYQEU3FKc0c1QxrHarMewJrmvBSkwXs39+QD9M/1re1GUQ6fdSk42xN/KsrwemzR93d5WP5YH9K7qWmEqPu0vzZzT1rxXZM3aMUtFcJ0hilQfOv1pKcn31+tAHJ+Kf3HidpOn+qf9B/hXoWM81w/j6DbqkEoH+sgA/EH/wCvXaWD+dY20vXfErfoK9jF+9QpS8rHlUXackSYoxUmKXFeeb8xHilxT8Uu2kHMMAoxUm2jFAuYjxXC/Fj/AJAVgn9++jH6Gu+xXnvxdfbp2kL63yn8h/8AXrWgv3iMMS/3bO+I7UYp5HJpMVjY3ueAfF2Xf4xlUf8ALOCNf0z/AFq58Fo9/ie8k/552bfq61jfEyQS+MNQf/b2f98gCum+BsedS1iX+7BGv5sT/SvaqaYS3kjw6T5sXfzZ7FikxT6Q14PKe9cYRXNfECPf4O1UY6RhvyYV0xNYnjFPM8K6un/Ts5/IZ/pVUlapF+aJq/A/QsaK3maLp0nXdbRn/wAdFWyKy/CMnm+FtIc/8+qD8hj+laxrOpC0maU3eKZGRSYp5FJjms3E1ueVfDpf+Krv/aGT/wBDFeo15j8OMnxTqZIwfKfj/toK9QrtzFXr/JHLgf4Q3FJipMUYrh5TruRgU7FOxRijlC43FGKdRT5QuNowfSnUlFgEwfSkI9qdzRSsFxmDSYNPzSE1LQ0xlJzT6SpsVcbzS0UE0ALilxTMmjJ9aLhYloqHcfWl3U+cXKSUmaZuo3UnILD80lN3ClytFxi0lOGz1pwVT3FNRbFcYKWn7RS7arkYrjBS07bRijlYrjaSn4oxRysLjMUYp+KQ0rBcguZhb2807fdiRnP4DNcZ8MVZ7DULpuss45+gyf8A0Ktvxvcm18L6g4OGdBEP+BED+Wai8BWv2bwvZkjDT7pj+J4/QCuyHu4Sb/maX3amMtaq8kdDXnHjtduuq396BT+pFekYrz74hpjUrN/70BH5N/8AXrfJnbFJd0yMYr0jE0HnW9PH/Tdf516yQPSvH9LkEWp2cpOAs6En/gQr2IjBrpz2/tIPyM8B8LQzAowKdRXh3O8bgUbRTqKLgN2j0o2j0p1FFwGFR6Um0U+j8Kd2AzaKNop/4UlF2BjeKT5eh3Jz97av5sKk0G3EOjWa9zHuP1PP9aqeNH26IVx9+VR/M/0rX0/AsLUY/wCWKfyFehJuOCj5yf4JGC1rt9kSbKTYakyKMiuLmZ0XI9ppyA71+tO4pVxvX60XYXM/x9ADb2dx3Vyh+hXP9K1fDD+boVme6qU/IkVB46TOjq392VD+hFJ4Ik8zRTH3ilYfng/1r25e9g15M8lO0zdxS7akxRivPNeYYFpcU/FGKBXGYoxT8UUBcZivNvjJxY6N/wBfZ/kK9MxXm3xnXGmaM3pe/wDstbYf+IjHEa02ei4pAvIqTFAGDmsTe58ueNJ/P8T6k/8A03f/ANCNeg/AqPMeuS/7UKfoxryzVpDNql7KerTuf/HjXr/wIj/4lOsSetyi/kn/ANevZxSth2vQ8XCO9dP1PT9lBQ1LijFeLY9zmKxQ1meJIi/h7VV9bSX/ANBNbZHtVDWlB0bUQe9tL/6AaIr3kEpXizC8B/P4O0hv+mGPyY10G32rn/hv83gjSSf7jD/x9q6bbTqx99+oUZfu4+hXKUgXkVY2UbDkVnymvOeS+ASI/GuqQ92SUD8HFen4ryrwc2z4jzr/AH2uF/mf6V62RXXjo/vb+Rz4OX7u3mQ4oqXaKaRiuPlOxMZiinUUcoXG0Yp3FGaLIY3FJtp2aM0mkFxuKTbTsmm81DsMQimkU6jioaGMxSYp/FIcVDQ7jMUYp3FGKgoZikxUmBS7arlC5FikxUu2jZS5Q5iLmjmptlGyjkYcyIQDS4qXZRtPpS5GHMRBTTgpqTafSlA9qpQFzDACO1LlvSn8elLVKJNxm4+lOyfSloqrPuITJpaKTNMAoxRmipA4H4p3f+iWGmI3zzy+Yw9AOB+p/Su3tLdbW0gto/uRRqg+gGK8415DqvxJtbMfMkLRBh6BRvavTTyc124pKFGnDyv95jS1nKXyExXEfEeIbNPn/wBp0P5A/wBK7iuT+IabtHt5P7lwP1U0stly4qD/AK2DEq9JnneSMFeo5FezWFwLuxt7leksav8AmK8ZHua9N8DzGXw/GrHPlSOg+mc/1r188p3pRn2f5/8ADHJgZWm49zoKSnUV8xc9QbRS4pKYAaSloxTGJRS4oxQAlBpcUhFFxHL+OT/xLYB6zf8AsprdtOLS3H/TJf5Cue8dn/RrNPV2P6f/AF66SFCsMa+iAfpXqVdMHS83I5qf8efyH5oyKTFGK4dDpFzQp+dfqKAKcg+dfrQBe8W2zzaDd4QkoiyDj0wf5Vh/D5mK30G1uCjjj6iiivbpa4Sa8/8AI8a/vJnZ+W/91vyo8t/7rflRRXn2L5mHlv8A3W/Kjy3/ALjflRRQHMw8t/7rflR5b/3D+VFFFg5mHlv/AHT+VeY/G7cmk6SCpH+lMenolFFa0F+8RlXk+RnpUSu0MbbW5UHp7USq6wyNsbhSentRRWdtTXmdj5FvQftcxweWJr234ExN/wAI5qThTze46eiLRRXsYz+CzycH/FR6dsf+635UbH/uN+VFFeKexzMQo/8Acb8qqapE76Zersbm3kHT/ZNFFNbg5aHN/C9TJ4G0w7Tx5g6f7bV1Zhb+635UUVVVe+xUpPkQnlP/AHW/Kk2SAj5D+VFFZ2NOZniWjl7b4mxja2TfSIRj13D+te07W/ut+VFFdmN+KL8jHCvR+ohRv7p/KozG390/lRRXEdikxPLf+635Uhjf+6fyoopWK5mJ5bf3D+VGxv7p/Kiiiw+Zhsb+6fypNjf3T+VFFFg5mJsb+6fypNjf3W/KiispIakxpRv7rflQUf8Aut+VFFS0VzMTY/8Adb8qYUf+635UUVlNWGpMTa/91vyoCv8A3W/KiiudPUrmHhH/ALrflTgjf3T+VFFdESXIXY390/lR5bf3T+VFFaInmYvlv/dP5UoR/wC4fyooq0hczF2N/dP5UbG/un8qKKYczE2t/dP5UbW/un8qKKm4XDa390/lSbG/un8qKKm47hsb+6fypNjf3T+VFFDDmYbG/un8qTy2/un8qKKmw+ZibH/un8qNjdwcfSiipsPmZ574GifUvE+ta4VJQOyRnH94/wDxKj869C2P/dP5UUV15h/Ha7WX4GVF+4Gx/wC6fyrnvG9u8vhy4baf3TJJ09Dj+tFFZ4R2xEGu6/MdV3g15HlwVv7pr0H4dOzWF5Bg/JMGx9R/9aiivp82SeFl8vzPOwrtVR2Gxv7p/KjY391vyoor449bmYbG/ut+VJ5bf3T+VFFAczDY390/lS7G/un8qKKA5mJsb+6fyo2N/dP5UUUBzBsb+6fypNjf3T+VFFMOY5DxwrGXTotpySxxj3Arq/LccbW49qKK9TEaYWh/29+Zz0n+9n8vyDY/90/lQEf+4fyoorgOm4uxv7rflTkR96/K3X0oopCbP//Z';
    // The picture once decoded, else null (and starts it); v bumps on load, so cached frames redraw.
    function pgSignImage() {
        const img = PG_SIGN.img;
        if (img) return img.complete && img.naturalWidth ? img : null;
        if (typeof Image !== 'function') return null;
        PG_SIGN.img = new Image();
        PG_SIGN.img.onload = () => { PG_SIGN.v++; };
        PG_SIGN.img.src = PG_SIGN_SRC;
        return null;
    }
    const pgSignVersion = () => PG_SIGN.v;

    // cloth: a preset's name, or a cloth (pgFeltFrom). mk(w, h): a canvas, for the grain.
    function pgDrawTable(ctx, view, cfg, table, cloth, mk) {
        const P = pts => pcPoly(view, pts);
        const mat = cloth && typeof cloth === 'object' && Array.isArray(cloth.felt) ? cloth : PG_FELTS[cloth] || PG_FELTS.green;
        const HL = cfg.halfLength, HW = cfg.halfWidth, CU = cfg.cushionWidth, RL = cfg.railWidth - cfg.cushionWidth;
        const TZ = pgRailZ(cfg), OX = HL + CU + RL, OY = HW + CU + RL, IX = HL + CU, IY = HW + CU;
        const eye = view.eye, wood = PG_WOOD[cfg.game] || PG_WOOD.pool;

        // 1. Shadow, felt (the apron after the rails, step 3).
        const shadow = view.ortho ? P(pgRect(OX + 4, OY + 4, -1).map(p => [p[0], p[1] - 12, p[2]])) : P(pgRect(OX + 30, OY + 30, -90));
        ctx.save();
        if ('filter' in ctx) ctx.filter = 'blur(9px)';
        pgFill(ctx, [shadow], '#000000', 0.55);
        ctx.restore();
        const felt = P(pgRect(IX, IY, 0));
        // Radial at (50%, 46%), r 62% of the felt's bounding box (again through a pocket's cut, step 4).
        const drawFelt = () => {
            if (felt.length < 3) return;
            const b = pgBounds([felt]);
            ctx.save();
            ctx.beginPath(); pgTrace(ctx, felt);
            ctx.translate(b.x + b.w / 2, b.y + b.h * 0.46);
            ctx.scale(1, b.h / b.w);
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.62 * b.w);
            g.addColorStop(0, mat.felt[0]); g.addColorStop(0.6, mat.felt[1]); g.addColorStop(1, mat.felt[2]);
            ctx.fillStyle = g;
            ctx.fill();
            ctx.restore();
        };
        drawFelt();

        // 2. The cushions' shadows on the cloth, rail inner faces, jaw faces, nose faces.
        const cush = pgCushions(cfg, table);
        pgDrawCushionShadows(ctx, view, cfg, cush, pgLight(mat));
        if (eye) {
            const ri = [];
            if (eye[0] < IX) ri.push(P([[IX, -IY, TZ], [IX, IY, TZ], [IX, IY, 0], [IX, -IY, 0]]));
            if (eye[0] > -IX) ri.push(P([[-IX, -IY, TZ], [-IX, IY, TZ], [-IX, IY, 0], [-IX, -IY, 0]]));
            if (eye[1] < IY) ri.push(P([[-IX, IY, TZ], [IX, IY, TZ], [IX, IY, 0], [-IX, IY, 0]]));
            if (eye[1] > -IY) ri.push(P([[-IX, -IY, TZ], [IX, -IY, TZ], [IX, -IY, 0], [-IX, -IY, 0]]));
            pgFill(ctx, ri, '#24150D');
            const jaws = [];
            cush.forEach(c => c.ends.forEach(([p, q]) => jaws.push(P([p, q, [q[0], q[1], 0], [p[0], p[1], 0]]))));
            pgFill(ctx, jaws, mat.jaw);
        }
        pgFill(ctx, cush.map(c => P([c.nose[0], c.nose[1], [c.nose[1][0], c.nose[1][1], 0], [c.nose[0][0], c.nose[0][1], 0]])), mat.nose);

        // 3. Cushion tops, rail boards and bevel, mitres, lip, sights, spots.
        pgDrawCushionTops(ctx, view, cfg, cush, mat);
        // A side's strip of rail top from k0 to k1 units out from the cloth: [outer ×2, inner ×2].
        const strip = (side, k0, k1) => {
            const v = PG_INWARD[side], sg = -(v[0] + v[1]), ns = !v[0];
            const at = (u, k) => (ns ? [u * (IX + k), sg * (IY + k), TZ] : [sg * (IX + k), u * (IY + k), TZ]);
            return [at(-1, k1), at(1, k1), at(1, k0), at(-1, k0)];
        };
        ['N', 'S', 'W', 'E'].forEach(side => {
            const far = side === 'N' || side === 'W', v = PG_INWARD[side], q = strip(side, 0, RL), board = P(q), st = wood[far ? 'far' : 'near'];
            const g = pgBandGradient(ctx, view, q[0], q[1], v[0] * RL, v[1] * RL, TZ);
            if (g) [0, 0.34, 0.62, 1].forEach((at, i) => g.addColorStop(at, st[i]));
            pgFill(ctx, [board], g || st[2]);
            pgGrain(ctx, view, mk, board, q[0], q[1]);
            pgFill(ctx, [P(strip(side, 0, PG_BEVEL))], far ? '#000000' : '#FFE4BC', PG_BEVEL_A[side]);
        });
        ctx.beginPath();
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => {
            const a = pcProject(view, [sx * OX, sy * OY, TZ]), b = pcProject(view, [sx * IX, sy * IY, TZ]);
            if (a && b) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
        });
        ctx.strokeStyle = 'rgba(26, 12, 6, 0.7)'; ctx.lineWidth = 1; ctx.stroke();
        [[PG_BEVEL, 'rgba(255, 233, 200, 0.18)', 0.75], [0, 'rgba(243, 238, 226, 0.12)', 1]].forEach(([k, style, w]) => {
            ctx.beginPath(); pgTrace(ctx, P(pgRect(IX + k, IY + k, TZ)));
            ctx.strokeStyle = style; ctx.lineWidth = w; ctx.stroke();
        });
        if (cfg.diamonds !== false) {
            const at = [];
            [-375, -250, -125, 125, 250, 375].forEach(x => at.push([x, -(IY + RL / 2)], [x, IY + RL / 2]));
            [-125, 0, 125].forEach(y => at.push([-(IX + RL / 2), y], [IX + RL / 2, y]));
            PG_SIGHT.forEach(([dx, dy, r, col, a]) => pgFill(ctx, at.map(([x, y]) => P(pgCirc(x + dx, y + dy, r, TZ + 0.1, 12))), col, a));
        }
        pgDrawMarks(ctx, view, pgMarks(table));
        // The aprons (the rails' outer sides, turned to the eye): last, as nothing on the table is in front of them. Drawn
        // first, the cloth and cushions hidden behind the rail painted over them from a low eye outside it (the user's
        // sweep, 2026-11-27).
        if (eye) {
            const lo = -46;
            [[OX, -OY, OX, OY, eye[0] > OX], [-OX, -OY, -OX, OY, eye[0] < -OX], [-OX, OY, OX, OY, eye[1] > OY], [-OX, -OY, OX, -OY, eye[1] < -OY]].forEach(([x0, y0, x1, y1, seen]) => {
                if (!seen) return;
                const a = [x0, y0, TZ], b = [x1, y1, TZ], face = P([a, b, [x1, y1, lo], [x0, y0, lo]]), g = pgBandGradient(ctx, view, a, b, 0, 0, lo);
                if (g) wood.apron.forEach((c, i) => g.addColorStop(i, c));
                pgFill(ctx, [face], g || wood.apron[1]);
                pgGrain(ctx, view, mk, face, a, b);
            });
        }

        // 4. Pockets. Each is its body (pgPocketBody: the drop carried back under the rail), wrapped on the rail by the
        // fall plate (seam, plate, rolled lip), then the opening (the user, 2026-11-27: real pockets, refs).
        const capK = pgK(cfg), cap = PG_POCKET_CAP[cfg.game] || PG_POCKET_CAP.pool;
        // Points cut back to the rail (outside the cloth's inner edge): those over the cloth go to the nearest edge,
        // through the corner when that edge changes (a straight cut across it drew a "D", the user, 2026-11-27).
        // chord: cut straight across the corner instead (the opening from behind, which covers the cushions' corner).
        const clampRail = (pts, p, z, chord) => {
            const out = [], cx = Math.sign(p.x) * IX, cy = Math.sign(p.y) * IY, corner = !chord && p.kind === 'corner';
            let edge = null;
            pts.forEach(([x, y]) => {
                if (Math.abs(x) > IX || Math.abs(y) > IY) { out.push([x, y, z]); edge = null; return; }
                const e = IX - Math.abs(x) < IY - Math.abs(y) ? 'x' : 'y';
                if (corner && edge && e !== edge) out.push([cx, cy, z]);
                out.push(e === 'x' ? [Math.sign(x) * IX, y, z] : [x, Math.sign(y) * IY, z]);
                edge = e;
            });
            return out;
        };
        const at = (pts, z) => pts.map(([x, y]) => [x, y, z]);
        const fall = p => PG_FALL_W * p.r;
        const plates = table.pockets.map(p => P(clampRail(pgPocketBody(cfg, p, fall(p), 48), p, TZ + 0.2)));
        pgFill(ctx, table.pockets.map(p => P(clampRail(pgPocketBody(cfg, p, fall(p) + 1.2 * capK, 48), p, TZ + 0.15))), cap.seam);
        pgFill(ctx, plates, cap.cap);
        // The rolled lip round the opening, inside the plate (without clip, none).
        if (typeof ctx.clip === 'function') table.pockets.forEach((p, i) => {
            if (plates[i].length < 3) return;
            ctx.save(); ctx.beginPath(); pgTrace(ctx, plates[i]); ctx.clip();
            pgFill(ctx, [P(clampRail(pgPocketBody(cfg, p, 3.5 * capK, 48), p, TZ + 0.25))], cap.curl);
            ctx.restore();
        });
        const bandZ = [[TZ + 0.3, 0], [0, -22], [-22, PG_POCKET_FLOOR]];
        // The walls: the fall's liner curling in, then the drop, then the bag; dark below the lip, so from the table
        // the back wall reads as the pocket's inside, not a varnished barrel (the user, 2026-11-27).
        const bandRGB = cap.drop;
        const lit = [0.55, 0.8, 1.08];
        // In 3D (pool and snooker): the opening's edge is at rail height over the rail and drops to the felt across the
        // mouth; the wall's top band shows only over the rail. The cushions are then redrawn in front of the openings.
        if (eye) {
            const over = (x, y) => Math.abs(x) > IX || Math.abs(y) > IY, holes = [], backs = [];
            // A cushion face turned toward the eye (its outward normal: away from the cushion's middle), and a face as drawn.
            const seen = (c, a, b) => {
                const cx = c.top.reduce((s, t) => s + t[0], 0) / c.top.length, cy = c.top.reduce((s, t) => s + t[1], 0) / c.top.length;
                const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
                let nx = b[1] - a[1], ny = a[0] - b[0];
                if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
                return (eye[0] - mx) * nx + (eye[1] - my) * ny > 0;
            };
            const face = (a, b) => P([a, b, [b[0], b[1], 0], [a[0], a[1], 0]]);
            const faces = () => {
                const jaws = [], noses = [];
                cush.forEach(c => {
                    c.ends.forEach(([a, b]) => { if (seen(c, a, b)) jaws.push(face(a, b)); });
                    if (seen(c, c.nose[0], c.nose[1])) noses.push(face(c.nose[0], c.nose[1]));
                });
                pgFill(ctx, jaws, mat.jaw);
                pgFill(ctx, noses, mat.nose);
            };
            table.pockets.forEach(p => {
                // The opening is the pocket's body (the user, 2026-11-27: a round hole with a fall sloping behind it read as a
                // sink gutter, the pocket gone; the long pockets back).
                const body = pgPocketBody(cfg, p, 0, 72), nb = body.length;
                // Behind: the eye outside the table beyond a rail this pocket's body cuts (a corner's both, a middle's own).
                // Tested on the hole, a hole just inside the rail's edge was drawn over the rail in front of it (the user,
                // 2026-11-27: "they clip through").
                const behind = (p.kind === 'corner' && Math.abs(eye[0]) > IX && eye[0] * p.x > 0) || (Math.abs(eye[1]) > IY && eye[1] * p.y > 0 && (p.kind === 'corner' || Math.abs(p.y) + p.r > IY));
                // lid: the rail top's opening, closed along the inner edge (straight across the corner from behind, for the
                // no-clip fallback); mouth: the loop dropping to the felt across the mouth.
                const lid = clampRail(body, p, TZ + 0.3, behind), mouth = [];
                for (let i = 0; i < nb; i++) {
                    const [x0, y0] = body[i], [x1, y1] = body[(i + 1) % nb], o0 = over(x0, y0), o1 = over(x1, y1);
                    mouth.push([x0, y0, o0 ? TZ + 0.3 : 0.05]);
                    if (o0 !== o1) { const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2; mouth.push([xm, ym, o0 ? TZ + 0.3 : 0.05], [xm, ym, o1 ? TZ + 0.3 : 0.05]); }
                }
                // The opening is both: seen from the side the mouth's felt edge rises above the lid's inner edge, and the
                // lid alone left a D of the cap across the mouth (the user, 2026-11-27). From behind, a sightline through the
                // body at rail height lands in it up to its far felt edge, and on the bed past it: the mouth cut to that
                // outline (the lid there drew a chord nothing makes; low, it shrinks to the rail's cut, no wedges).
                const aps = (behind ? [P(mouth)] : [P(lid), P(mouth)]).filter(a => a.length >= 3);
                if (!aps.length) return;
                const cut = behind ? P(at(body, TZ + 0.3)) : null;
                if (!behind) holes.push(...aps);
                else if (cut.length >= 3) backs.push({ p, cut, ap: aps[0] });
                // The opening need not be convex, so this uses clip(); without it, the rail's cut alone (from behind).
                if (typeof ctx.clip !== 'function') { pgFill(ctx, behind ? [P(lid)] : aps, '#040303'); return; }
                ctx.save();
                if (cut && cut.length >= 3) {
                    // Through the rail's cut: the bed and the cushions past the hole (a shading trick here drew a dark
                    // blob over the cloth up close, the user's sweep, 2026-11-27); not the bed under the body, the drop.
                    ctx.beginPath(); pgTrace(ctx, cut); ctx.clip();
                    const under = P(at(body, 0));
                    pgFill(ctx, [cut], '#040303');
                    ctx.save();
                    if (under.length >= 3) { ctx.beginPath(); ctx.rect(0, 0, view.W, view.H); pgTrace(ctx, under.slice().reverse()); ctx.clip('evenodd'); }
                    drawFelt();
                    ctx.restore();
                    faces();
                    pgDrawCushionTops(ctx, view, cfg, cush, mat);
                }
                pgFill(ctx, aps, '#040303');
                ctx.beginPath(); aps.forEach(a => pgTrace(ctx, a)); ctx.clip();
                // The walls round the body (inward faces turned to the eye), and the cloth rolling over the bed's edge into
                // the drop where the body crosses the bed.
                const cloth = [[], [], []], CF = 0.45 * cfg.ballR, cl = Math.hypot(p.x, p.y) || 1;
                const walls = [[], [], [], [], [], [], [], [], []];
                for (let i = 0; i < nb; i++) {
                    const [x0, y0] = body[i], [x1, y1] = body[(i + 1) % nb], l = Math.hypot(x1 - x0, y1 - y0) || 1;
                    const nx = -(y1 - y0) / l, ny = (x1 - x0) / l, px = (x0 + x1) / 2, py = (y0 + y1) / 2;
                    if ((eye[0] - px) * nx + (eye[1] - py) * ny <= 0) continue;
                    const lt = Math.max(0, nx * (-p.x / cl) + ny * (-p.y / cl)), bi = lt > 0.66 ? 2 : lt > 0.25 ? 1 : 0;
                    bandZ.forEach((bz, band) => {
                        if (band === 0 && !over(px, py)) return;              // no rail wall above the felt across the mouth
                        walls[band * 3 + bi].push(P([[x0, y0, bz[0]], [x1, y1, bz[0]], [x1, y1, bz[1]], [x0, y0, bz[1]]]));
                    });
                    if (!over(px, py)) cloth[bi].push(P([[x0, y0, 0.05], [x1, y1, 0.05], [x1, y1, -CF], [x0, y0, -CF]]));
                }
                walls.forEach((w, i) => { if (w.length) pgFill(ctx, w, pgRgb(bandRGB[Math.floor(i / 3)], lit[i % 3])); });
                pgFill(ctx, [P(at(pgPocketBody(cfg, p, -0.14 * p.r, 36), PG_POCKET_FLOOR))], '#1E140E');
                pgFill(ctx, [P(at(pgPocketBody(cfg, p, -0.34 * p.r, 36), PG_POCKET_FLOOR))], '#020303');
                cloth.forEach((c, i) => { if (c.length) pgFill(ctx, c, pgRgb(mat.cushion, [0.55, 0.7, 0.85][i])); });
                ctx.restore();
                // The rolled lip where the fall turns into the drop, over the rail only.
                ctx.beginPath();
                let pen = false;
                for (let i = 0; i <= nb; i++) {
                    const [x, y] = body[i % nb], s = over(x, y) && pcProject(view, [x, y, TZ + 0.3]);
                    if (s) { if (pen) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); }
                    pen = !!s;
                }
                ctx.strokeStyle = cap.lip; ctx.lineWidth = 1.4; ctx.stroke();
            });
            // The cushions in front of the openings, and only there (clipped to them): elsewhere step 2–3 drew them in
            // order. Only faces turned toward the eye (back faces painted over the rail, the user, 2026-11-27).
            ctx.save();
            if (typeof ctx.clip === 'function') { ctx.beginPath(); holes.forEach(h => pgTrace(ctx, h)); ctx.clip(); }
            faces();
            pgDrawCushionTops(ctx, view, cfg, cush, mat);
            ctx.restore();
            // From behind: only the jaw faces over the drop, where they turn down into it. No tops: drawn there they laid
            // the cloth flat across the hole (the user, 2026-11-27).
            if (typeof ctx.clip === 'function') backs.forEach(({ p, cut, ap }) => {
                const hang = [];
                cush.forEach(c => c.ends.forEach(([a, b]) => {
                    if (seen(c, a, b) && Math.hypot((a[0] + b[0]) / 2 - p.x, (a[1] + b[1]) / 2 - p.y) < p.r) hang.push(face(a, b));
                }));
                if (!hang.length) return;
                ctx.save();
                ctx.beginPath(); pgTrace(ctx, cut); ctx.clip();
                ctx.beginPath(); pgTrace(ctx, ap); ctx.clip();
                pgFill(ctx, hang, mat.jaw);
                ctx.restore();
            });
            return;
        }
        // 2D: the cushions' playing edge, then the opening from above, its floor inside it.
        pgDrawCushionEdges(ctx, view, cfg, cush);
        table.pockets.forEach(p => {
            const aperture = P(at(pgPocketBody(cfg, p, 0, 48), TZ + 0.3));
            if (aperture.length < 3) return;
            pgFill(ctx, [aperture], '#3A281C');
            pgFill(ctx, [pgClipConvex(P(at(pgPocketBody(cfg, p, -0.14 * p.r, 36), PG_POCKET_FLOOR)), aperture)], '#1E140E');
            pgFill(ctx, [pgClipConvex(P(at(pgPocketBody(cfg, p, -0.34 * p.r, 36), PG_POCKET_FLOOR)), aperture)], '#020303');
        });
    }

    // ── Balls ─────────────────────────────────────────────────────────
    // Body frame: x = the number's pole, z = the stripe axis (digits' up), y = z × x.
    // A fixed per-id "print" shows a fresh rack's numbers from above, each turned a
    // little; the physics quaternion rolls it from there.
    const pgPrintCache = {};
    function pgPrint(id) {
        if (pgPrintCache[id]) return pgPrintCache[id];
        const rot = ((id * 53) % 50 - 25) * Math.PI / 180, tilt = ((id * 37) % 24 - 12) * Math.PI / 180;
        const A0 = [-Math.sin(rot), Math.cos(rot), 0];                     // stripe axis, on the felt plane
        const Nn = [Math.cos(rot) * Math.sin(tilt), Math.sin(rot) * Math.sin(tilt), Math.cos(tilt)];
        const Y = pcNorm(pcCross(A0, Nn)), A = pcCross(Nn, Y);
        return (pgPrintCache[id] = [Nn, Y, A]);                            // columns: body x, y, z in the world
    }

    function pgQuatApply(q, v) {
        const [w, x, y, z] = q;
        const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
        return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
    }

    // The visible part of a spherical cap (axis `a` in view coordinates,
    // boundary at a·p = h) as a screen polygon, or null when it is behind.
    function pgCap(a, h, cx, cy, rad) {
        const rho = Math.sqrt(Math.max(0, 1 - h * h));
        let e1 = Math.abs(a[2]) < 0.9 ? pcCross(a, [0, 0, 1]) : pcCross(a, [1, 0, 0]);
        e1 = pcNorm(e1);
        const e2 = pcCross(a, e1), K = 40, rim = [];
        for (let i = 0; i < K; i++) {
            const t = i / K * Math.PI * 2, c = Math.cos(t) * rho, s = Math.sin(t) * rho;
            rim.push([h * a[0] + c * e1[0] + s * e2[0], h * a[1] + c * e1[1] + s * e2[1], h * a[2] + c * e1[2] + s * e2[2]]);
        }
        const vis = rim.map(p => p[2] >= 0);
        const scr = p => [cx + p[0] * rad, cy - p[1] * rad];
        if (vis.every(Boolean)) return rim.map(scr);
        if (!vis.some(Boolean)) return null;
        // Start where the rim comes into view, walk the visible arc, then close
        // along the silhouette on the cap's side.
        let s0 = 0;
        while (!(vis[s0] && !vis[(s0 + K - 1) % K])) s0++;
        const onSil = (P, Q) => {
            const t = P[2] / (P[2] - Q[2]);
            const x = P[0] + t * (Q[0] - P[0]), y = P[1] + t * (Q[1] - P[1]), l = Math.hypot(x, y) || 1;
            return [x / l, y / l, 0];
        };
        const pts = [onSil(rim[(s0 + K - 1) % K], rim[s0])];
        let i = s0;
        while (vis[i % K]) { pts.push(rim[i % K]); i++; }
        pts.push(onSil(rim[(i - 1) % K], rim[i % K]));
        const th0 = Math.atan2(pts[pts.length - 1][1], pts[pts.length - 1][0]), th1 = Math.atan2(pts[0][1], pts[0][0]);
        let ccw = th1 - th0; while (ccw < 0) ccw += Math.PI * 2;
        const mid = d => { const t = th0 + d / 2; return Math.cos(t) * a[0] + Math.sin(t) * a[1]; };
        const span = mid(ccw) >= mid(ccw - Math.PI * 2) ? ccw : ccw - Math.PI * 2;
        const n = Math.max(2, Math.ceil(Math.abs(span) / 0.15));
        for (let k = 1; k < n; k++) { const t = th0 + span * k / n; pts.push([Math.cos(t), Math.sin(t), 0]); }
        return pts.map(scr);
    }

    // A ball's number as a cached sprite per id, size and font: fillText is the dearest
    // call on the canvas. At 2× so foreshortening does not blur it; null without a canvas.
    function pgDigit(sprites, make, id, fs, font) {
        if (!sprites || !make) return null;
        // Quarter-octave sizes (drawn scaled), so a turning camera reuses sprites instead of baking new ones.
        const px = Math.pow(2, Math.ceil(Math.log2(Math.max(fs, 4)) * 4) / 4), key = id + '|' + px + '|' + font;
        let s = sprites.get(key);
        if (!s) {
            const w = Math.ceil(px * 1.5) * 2, h = Math.ceil(px * 1.3) * 2;
            const c = make(w, h), g = c.getContext && c.getContext('2d');
            if (!g) return null;
            g.scale(2, 2);
            g.fillStyle = '#15191B';
            g.font = '700 ' + px.toFixed(1) + 'px ' + font;
            g.textAlign = 'center'; g.textBaseline = 'middle';
            g.fillText(String(id), w / 4, h / 4);
            s = { c, w: w / 2, h: h / 2, px };
            if (sprites.size > 400) sprites.clear();
            sprites.set(key, s);
        }
        return s;
    }

    // `v` is the view basis at the ball: right, up and toward the viewer, in world vectors.
    function pgDrawBall(ctx, b, cx, cy, rad, v, theme, alpha) {
        const dd = rad * 2, id = b.id;
        const local = w => [pcDot(w, v.r), pcDot(w, v.u), pcDot(w, v.t)];
        ctx.globalAlpha = alpha === undefined ? 1 : alpha;
        const disc = () => { ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.closePath(); };
        const look = pgBallLook(theme.game, id);
        if (look.cue) {
            disc();
            const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
            g.addColorStop(0, '#F8F4EB'); g.addColorStop(1, '#E6DFCF');
            ctx.fillStyle = g; ctx.fill();
        } else if (!look.stripe && !look.number) {
            // Plain (snooker's): nothing printed to roll.
            disc(); ctx.fillStyle = look.colour; ctx.fill();
        } else {
            disc(); ctx.fillStyle = look.colour; ctx.fill();
            const M = pgPrint(id), q = b.q || [1, 0, 0, 0];
            const N = local(pgQuatApply(q, M[0])), Y = local(pgQuatApply(q, M[1])), A = local(pgQuatApply(q, M[2]));
            const ivory = [];
            if (look.stripe) {
                ivory.push(pgCap(A, PG_STRIPE, cx, cy, rad), pgCap([-A[0], -A[1], -A[2]], PG_STRIPE, cx, cy, rad));
            }
            if (look.number) [N, [-N[0], -N[1], -N[2]]].forEach(n => ivory.push(pgCap(n, PG_NUMBER, cx, cy, rad)));
            ctx.beginPath(); ivory.forEach(p => pgTrace(ctx, p));
            ctx.fillStyle = PG_IVORY; ctx.fill();
            // Digits on the facing disc, foreshortened; hidden on small balls, faded as it turns away.
            if (look.number && dd >= 15) {
                [[N, 1], [[-N[0], -N[1], -N[2]], -1]].forEach(([n, sgn]) => {
                    const facing = n[2];
                    if (facing < 0.3) return;
                    const fs = Math.max(dd * 0.27, 6);
                    ctx.save();
                    ctx.globalAlpha = (alpha === undefined ? 1 : alpha) * Math.min(1, (facing - 0.3) / 0.25);
                    // Text x along body y (mirrored on the far pole so it reads the right way), text down = −z.
                    ctx.transform(sgn * Y[0], -sgn * Y[1], -A[0], A[1], cx + n[0] * rad, cy - n[1] * rad);
                    const spr = pgDigit(theme.sprites, theme.makeCanvas, id, fs, theme.font);
                    if (spr) {
                        const k = fs / spr.px;
                        ctx.drawImage(spr.c, -spr.w * k / 2, -spr.h * k / 2 + fs * 0.04, spr.w * k, spr.h * k);
                    } else {
                        ctx.fillStyle = '#15191B';
                        ctx.font = '700 ' + fs.toFixed(1) + 'px ' + theme.font;
                        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                        ctx.fillText(String(id), 0, fs * 0.04);
                    }
                    ctx.restore();
                });
            }
        }
        // Lamp highlight and rim shade, fixed to the view.
        disc();
        const hx = cx - 0.34 * rad, hy = cy - 0.46 * rad, hl = 0.991 * dd;
        const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, hl);
        hg.addColorStop(0, 'rgba(255, 255, 255, 0.9)'); hg.addColorStop(0.14, 'rgba(255, 255, 255, 0.22)'); hg.addColorStop(0.34, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = hg; ctx.fill();
        const sy = cy - 0.16 * rad, sl = 0.766 * dd;
        const sg = ctx.createRadialGradient(cx, sy, 0, cx, sy, sl);
        sg.addColorStop(0.48, 'rgba(0, 0, 0, 0)'); sg.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
        ctx.fillStyle = sg; ctx.fill();
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)'; ctx.lineWidth = 0.5; ctx.stroke();
        ctx.globalAlpha = 1;
    }

    function pgViewBasis(view, p) {
        const t = view.toViewer(p);
        let r = view.right;
        r = pcNorm([r[0] - pcDot(r, t) * t[0], r[1] - pcDot(r, t) * t[1], r[2] - pcDot(r, t) * t[2]]);
        return { r, u: pcCross(t, r), t };
    }

    // ── Guides ────────────────────────────────────────────────────────
    // The shot's opening on the real physics: the cue ball's path to first contact
    // (squirt included), the object ball's line (throw included), and where the cue
    // ball goes next, so draw visibly bends back. reach: how far that last path is followed, table units.
    // objPath: also follow the object ball alone, off the cushions, into out.objPath (Hawkeye).
    function pgGuide(world, shot, reach = 200, objPath = false) {
        const w = ppCloneWorld(world);
        w.log = [];
        const cue0 = w.balls.find(b => b.id === 0);
        const start = [cue0.x, cue0.y];
        ppStrike(w, shot);
        const first = () => w.log.find(e => (e.type === 'ball' && (e.a === 0 || e.b === 0)) || (e.type === 'cushion' && e.ball === 0) || (e.type === 'pocket' && e.ball === 0));
        let ev = null, snap = null;
        for (let i = 0; i < 360 && !ev; i++) {
            snap = ppCloneWorld(w); snap.log = w.log.slice();
            ppStep(w, 1 / 60);
            ev = first();
            if (!ev && ppSettled(w)) break;
        }
        const out = { start, contact: null, hit: -1, cushion: false, pocketed: false, obj: null, after: [] };
        const cueOf = W => W.balls.find(b => b.id === 0);
        if (!ev) { const c = cueOf(w); out.contact = [c.x, c.y]; return out; }
        // Re-run the frame that held the contact in fine steps, to place it within ~1.5 u.
        const fine = snap;
        let fev = null;
        for (let i = 0; i < 32 && !fev; i++) {
            ppStep(fine, 1 / 1920);
            fev = fine.log.find(e => (e.type === 'ball' && (e.a === 0 || e.b === 0)) || (e.type === 'cushion' && e.ball === 0) || (e.type === 'pocket' && e.ball === 0));
        }
        const W2 = fev ? fine : w, e2 = fev || ev, c = cueOf(W2);
        out.contact = [c.x, c.y];
        if (e2.type === 'pocket') { out.pocketed = true; return out; }
        if (e2.type === 'cushion') out.cushion = true;
        else {
            out.hit = e2.a === 0 ? e2.b : e2.a;
            const ob = W2.balls.find(b => b.id === out.hit);
            const sp = Math.hypot(ob.vx, ob.vy);
            if (sp > 1e-6) out.obj = { x: ob.x, y: ob.y, dx: ob.vx / sp, dy: ob.vy / sp };
        }
        // One ball alone: where its spin takes it, not later collisions (and far cheaper). A ball
        // that drops ends at its pocket.
        const follow = (W, id) => {
            const pts = [], ball = () => W.balls[0];
            W.balls = [W.balls.find(b => b.id === id)];
            let len = 0, px = ball().x, py = ball().y;
            pts.push([px, py]);
            for (let i = 0; i < 240 * reach / 200 && len < reach; i++) {
                ppStep(W, 1 / 120);
                const b = ball();
                if (b.state === 'pocketed') { if (id !== 0 && W.table.pockets[b.pocket]) pts.push([W.table.pockets[b.pocket].x, W.table.pockets[b.pocket].y]); break; }
                len += Math.hypot(b.x - px, b.y - py); px = b.x; py = b.y;
                pts.push([px, py]);
                if (b.vx === 0 && b.vy === 0) break;
            }
            return pts;
        };
        if (objPath && out.obj) out.objPath = follow(ppCloneWorld(W2), out.hit);
        // The cue ball, far enough for the longest drawn path (3.5 diameters at a 10 aim's 1.75, pool).
        out.after = follow(W2, 0);
        return out;
    }

    function pgTrim(pts, maxLen) {
        const out = [pts[0]];
        let len = 0;
        for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1], b = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (len + d >= maxLen) { const t = (maxLen - len) / d; out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); break; }
            len += d; out.push(b);
        }
        return out;
    }

    function pgStrokeLine(ctx, view, pts, z, style, width, dash, underlay) {
        const segs = [];
        for (let i = 1; i < pts.length; i++) {
            const s = pcSeg(view, [pts[i - 1][0], pts[i - 1][1], z], [pts[i][0], pts[i][1], z]);
            if (s) segs.push(s);
        }
        if (!segs.length) return;
        const path = () => {
            ctx.beginPath();
            segs.forEach((s, i) => { if (i === 0 || s[0][0] !== segs[i - 1][1][0]) ctx.moveTo(s[0][0], s[0][1]); ctx.lineTo(s[1][0], s[1][1]); });
        };
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        if (underlay) {
            path(); ctx.setLineDash(dash || []); ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)'; ctx.lineWidth = width + 2; ctx.stroke();
        }
        path(); ctx.setLineDash(dash || []); ctx.strokeStyle = style; ctx.lineWidth = width; ctx.stroke();
        ctx.setLineDash([]);
    }

    // A ball's swept corridor on the felt along pts (x, y), half-width hw, GTA-style: solid edges and a
    // gradient between them, both fading from alpha a0 at the start to a1 at the end. Drawn a segment at a
    // time, so a path that bends (off a cushion) fades along its own length.
    function pgBand(ctx, view, pts, hw, colour, a0, a1, holes) {
        const z = 0.3, n = pts.length, cum = [0];
        if (n < 2) return;
        // Cut out of the rings (even-odd), so a bar ends on its ring's curve; a context without clip() draws it whole.
        const cut = !!(holes && holes.length && typeof ctx.clip === 'function');
        if (cut) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, view.W, view.H); holes.forEach(h => pgTrace(ctx, h)); ctx.clip('evenodd'); }
        for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const total = cum[n - 1];
        if (total < 1e-6) return;
        const side = pts.map((p, i) => {
            const q0 = pts[Math.max(0, i - 1)], q1 = pts[Math.min(n - 1, i + 1)], dx = q1[0] - q0[0], dy = q1[1] - q0[1], l = Math.hypot(dx, dy) || 1;
            return [[p[0] - dy / l * hw, p[1] + dx / l * hw, z], [p[0] + dy / l * hw, p[1] - dx / l * hw, z]];
        });
        const alpha = i => a0 + (a1 - a0) * cum[i] / total;
        ctx.lineCap = 'round';
        for (let i = 1; i < n; i++) {
            const axis = pcSeg(view, [pts[i - 1][0], pts[i - 1][1], z], [pts[i][0], pts[i][1], z]);
            const quad = pcPoly(view, [side[i - 1][0], side[i][0], side[i][1], side[i - 1][1]]);
            if (!axis || quad.length < 3) continue;
            const grad = k => {
                const g = ctx.createLinearGradient(axis[0][0], axis[0][1], axis[1][0], axis[1][1]);
                const c0 = Math.min(1, alpha(i - 1) * k), c1 = Math.min(1, alpha(i) * k);
                g.addColorStop(0, pgRgba(colour, c0)); g.addColorStop(0.5, pgRgba(colour, (c0 + c1) / 2)); g.addColorStop(1, pgRgba(colour, c1));
                return g;
            };
            ctx.beginPath(); pgTrace(ctx, quad); ctx.fillStyle = grad(0.32); ctx.fill();
            ctx.beginPath();
            [0, 1].forEach(e => { const sg = pcSeg(view, side[i - 1][e], side[i][e]); if (sg) { ctx.moveTo(sg[0][0], sg[0][1]); ctx.lineTo(sg[1][0], sg[1][1]); } });
            ctx.strokeStyle = grad(1); ctx.lineWidth = 2; ctx.stroke();
        }
        if (cut) ctx.restore();
    }
    // A path resampled every step units (the followed paths come in 1/120 s steps).
    function pgResample(pts, step) {
        const out = [pts[0]];
        let acc = 0;
        for (let i = 1; i < pts.length; i++) {
            acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
            if (acc >= step || i === pts.length - 1) { out.push(pts[i]); acc = 0; }
        }
        return out;
    }

    // Felt rings sit inside a ball's footprint: the ghost and its target touch at 2 R, so theirs never meet (GTA's).
    const PG_RING = 0.84;               // ·R
    const PG_RING_GAP = 0.3;           // ·R, the least gap between two rings
    const PG_BAR = 0.62;               // ·R, a guide bar's half-width: narrower than the rings it runs between
    // A ring on the felt round (x, y): an ellipse in perspective.
    const pgRingPoly = (view, x, y, r) => pcPoly(view, pgCirc(x, y, r, 0.35, 36));
    function pgFeltRing(ctx, ring, stroke, width, fill) {
        if (!ring || ring.length < 3) return;
        ctx.beginPath(); pgTrace(ctx, ring);
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)'; ctx.lineWidth = width + 1.5; ctx.stroke();
        ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke();
    }

    // The 2D painter's table.
    function pgTableLayer(ctx, scene, theme, dpr) {
        const view = scene.view, w = scene.world, cfg = w.cfg, table = w.table;
        // Layers 1–4, cached per camera pose. While the camera moves a cache would be
        // thrown away each frame, so the table draws straight to screen until the pose holds.
        const key = JSON.stringify([view.pose, scene.felt, dpr, theme.game, pgSignVersion()]);
        const moving = !!scene.cache && scene.cache.lastKey !== undefined && scene.cache.lastKey !== key;
        if (scene.cache) scene.cache.lastKey = key;
        if (scene.cache && scene.makeCanvas && moving && scene.cache.key !== key) {
            pgDrawTable(ctx, view, cfg, table, scene.felt, scene.makeCanvas);
        } else if (scene.cache && scene.makeCanvas) {
            const c = scene.cache;
            if (c.key !== key) {
                if (!c.canvas || c.canvas.width !== Math.round(view.W * dpr) || c.canvas.height !== Math.round(view.H * dpr)) {
                    c.canvas = scene.makeCanvas(Math.round(view.W * dpr), Math.round(view.H * dpr));
                }
                const tc = c.canvas.getContext('2d');
                tc.setTransform(1, 0, 0, 1, 0, 0);
                tc.clearRect(0, 0, c.canvas.width, c.canvas.height);
                tc.setTransform(dpr, 0, 0, dpr, 0, 0);
                pgDrawTable(tc, view, cfg, table, scene.felt, scene.makeCanvas);
                c.key = key;
            }
            ctx.drawImage(c.canvas, 0, 0, view.W, view.H);
        } else {
            pgDrawTable(ctx, view, cfg, table, scene.felt, scene.makeCanvas);
        }
    }
    // The cue's axis behind the cue ball: s (0 tip … 1 butt) → a point. The tip sits off the ball by the pull-back, the
    // butt rises a tenth of the length; near a rail it is raised over it on a fixed line. ax: its direction.
    function pgCueRod(a, cue, cfg) {
        const R = cfg.ballR, K = pgK(cfg), d = [Math.cos(a.angle), Math.sin(a.angle)], len = (PQ_GAME[cfg.game] || PQ_GAME.pool)[0] * 2 * R;
        const gap = (a.gap !== undefined ? a.gap : 8 + (a.power || 0) * 1.1) * K, slope = PC_CUE_SLOPE;
        const m = pcCueRise([cue.x, cue.y], a.angle, cfg), fix = Math.min(1, (m - slope) / 0.05);
        return Object.assign(s => [cue.x - d[0] * (R + gap + s * len), cue.y - d[1] * (R + gap + s * len),
            R + 1.5 * K + slope * s * len + (m - slope) * (gap + s * len) + fix * slope * gap], { ax: pcNorm([-d[0], -d[1], m]) });
    }
    // A potted ball on its way down: over the pocket's lip, then falling (d.t 0–1).
    function pgDropAt(d, p, R) {
        const t = Math.max(0, Math.min(1, d.t)), k = Math.min(1, t * 1.6);
        return { b: d.ball, p: [d.ball.x + (p.x - d.ball.x) * k, d.ball.y + (p.y - d.ball.y) * k, R - 5 * R * t * t] };
    }
    // Cuts out of the marks what stands in front of them on the GPU's canvas: each ball's outline and the cue's.
    function pgCutOut(ctx, view, shown, R, rod, game) {
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
        ctx.beginPath();
        shown.forEach(({ p }) => { const s = pcProject(view, p); if (s && s[3] > PC_NEAR + R) { ctx.moveTo(s[0] + R * s[2], s[1]); ctx.arc(s[0], s[1], R * s[2], 0, 2 * Math.PI); } });
        ctx.fill();
        if (rod) {
            const G = PQ_GAME[game] || PQ_GAME.pool, a = [], b = [];
            for (let i = -1; i <= 12; i++) {
                // From the tip's dome (i = -1) to the butt.
                const s = i < 0 ? -0.045 / G[0] : i / 12, p = rod(s), e = pcNorm(pcCross(rod.ax, view.ortho ? [0, 0, 1] : pcSub(view.eye, p))), r = pqDia(G, s) * R * (i < 0 ? 0.45 : 1);
                a.push(p.map((v, j) => v + e[j] * r)); b.unshift(p.map((v, j) => v - e[j] * r));
            }
            ctx.beginPath(); pgTrace(ctx, pcPoly(view, a.concat(b))); ctx.fill();
        }
        ctx.restore();
    }

    // ── The frame ─────────────────────────────────────────────────────
    // scene = {
    //   view, world, felt, theme, cache,            cache = {} kept by the caller, or null
    //   makeCanvas(w, h),                            offscreen canvas for the table layer
    //   dpr,                                         backing-store scale of ctx
    //   gl, late,                                    pglCreate(…), its canvas under ctx's | null; this frame came late
    //   aim: { angle, power, gap, dragging, hot, idle } | null, null hides the cue and the guides; dragging fills the power
    //   arc, idle shows it empty (yours to shoot)
    //   cue: a PQ_SET cue (Standard if absent), cueT: ms for its sheen,
    //   guide: pgGuide(…) | null, guideMode: 'full' | 'short' | 'off' (aim line and ghost ball only), illegal,
    //   guideLen: the object ball's line in full mode, table units (default 4 ball diameters; 0 draws no paths),
    //   pathK: the cue's aim, stretching the cue ball's path in full mode (default 1),
    //   bih: { x, y, valid, reason } | null, zone: 'kitchen' | 'D' | null (or legacy kitchen),
    //   call: { called } | null, ring: the nominated ball's id (snooker; ⚙️ Ball Ring off: null) | null,
    //   drops: [{ ball, pocket, t }],
    // }
    // Returns false when nothing was drawn (the GPU's programs are still linking): call again.
    function pgRender(ctx, scene) {
        const view = scene.view, w = scene.world, cfg = w.cfg, table = w.table, R = cfg.ballR, K = pgK(cfg);
        const theme = Object.assign({}, PG_THEME, scene.theme, { game: cfg.game || 'pool' });
        if (scene.cache && scene.makeCanvas) { theme.sprites = scene.cache.digits || (scene.cache.digits = new Map()); theme.makeCanvas = scene.makeCanvas; }
        const dpr = scene.dpr || 1;
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const cue = w.balls.find(b => b.id === 0), live = w.balls.filter(b => b.state !== 'pocketed' && !(scene.bih && b.id === 0));
        const rod = scene.aim && cue && cue.state !== 'pocketed' && !scene.bih ? pgCueRod(scene.aim, cue, cfg) : null;
        const shown = scene.gl ? live.map(b => ({ b, p: [b.x, b.y, R] })).concat((scene.drops || []).filter(d => table.pockets[d.pocket]).map(d => pgDropAt(d, table.pockets[d.pocket], R))) : [];
        const gpu = scene.gl ? pglDraw(scene.gl, scene, rod, shown) : null;
        if (scene.gl && scene.gl.canvas.hidden !== (gpu === null)) scene.gl.canvas.hidden = gpu === null;
        if (gpu === false) { ctx.restore(); return false; }
        ctx.clearRect(0, 0, view.W, view.H);
        if (!gpu) pgTableLayer(ctx, scene, theme, dpr);

        // 5. The ball-in-hand zone.
        const zone = scene.zone || (scene.kitchen ? 'kitchen' : null);
        if (zone === 'kitchen') {
            pgFill(ctx, [pcPoly(view, [[-cfg.halfLength, -cfg.halfWidth, 0.2], [table.headX, -cfg.halfWidth, 0.2], [table.headX, cfg.halfWidth, 0.2], [-cfg.halfLength, cfg.halfWidth, 0.2]])], theme.accent, 0.12);
            pgStrokeLine(ctx, view, [[table.headX, -cfg.halfWidth], [table.headX, cfg.halfWidth]], 0.3, pgRgba(theme.accent, 0.8), 1.5, [6, 5], true);
        } else if (zone === 'D' && table.marks) {
            const m = table.marks, arc = [];
            for (let i = 0; i <= 24; i++) { const t = Math.PI / 2 + i / 24 * Math.PI; arc.push([m.baulkX + m.dR * Math.cos(t), m.dR * Math.sin(t)]); }
            pgFill(ctx, [pcPoly(view, arc.map(q => [q[0], q[1], 0.2]))], theme.accent, 0.12);
            pgStrokeLine(ctx, view, arc.concat([[m.baulkX, m.dR]]), 0.3, pgRgba(theme.accent, 0.8), 1.5, [6, 5], true);
        }

        // The zone's tint stops at the pockets.
        if (gpu && zone) { ctx.save(); ctx.globalCompositeOperation = 'destination-out'; pgFill(ctx, table.pockets.map(p => pcPoly(view, pgPocketBody(cfg, p, 0, 40).map(([x, y]) => [x, y, 0]))), '#000'); ctx.restore(); }

        // Pocket drops: sinking into the hole, under everything still in play.
        if (!gpu) (scene.drops || []).forEach(d => {
            const p = table.pockets[d.pocket], t = Math.max(0, Math.min(1, d.t));
            if (!p) return;
            const x = d.ball.x + (p.x - d.ball.x) * t, y = d.ball.y + (p.y - d.ball.y) * t;
            const s = pcProject(view, [x, y, R - 2.2 * R * t]);
            if (s) pgDrawBall(ctx, d.ball, s[0], s[1], R * s[2] * (1 - 0.35 * t), pgViewBasis(view, [x, y, R]), theme, 1 - t);
        });

        // 6. Shadows, then guides and the rings on the felt.
        if (!gpu) pgFill(ctx, live.map(b => pcPoly(view, pgCirc(b.x + 4 * K, b.y - 5 * K, R * 1.08, 0.3, 20))), '#000000', 0.38);
        // Landing preview (Epic, Legendary): 2D on the cloth; 3D has its mini-map (layer 8).
        const land = scene.aim ? scene.landing : null, ls = land && view.ortho ? pcProject(view, [land.x, land.y, 0.3]) : null;
        if (ls) pgLandBlur(ctx, ls[0], ls[1], land.r * ls[2]);
        // 'off' (a tournament's) is ⚙️ Guideline None: the corridor and the ghost ball, nothing past the contact.
        const g = scene.aim && scene.guide ? scene.guide : null;
        let ghost = null;
        const ink = scene.illegal ? theme.hot : PG_GUIDE;
        // The rings' outlines first: the bars are cut where they pass inside one, then the rings are stroked over them.
        const holes = [], ringAt = (x, y, r) => { const p = pgRingPoly(view, x, y, r); if (p.length >= 3) holes.push(p); return p; };
        const ghostOn = !!(g && g.contact && !g.pocketed), hit = g && g.hit > 0 ? w.balls.find(b => b.id === g.hit) : null;
        let cueRing = null;
        if (rod) {
            // The cue ball's ring is wider (it shows round the ball), but gives way to the ghost's and the target's when close.
            const near = Math.min(ghostOn ? Math.hypot(g.contact[0] - cue.x, g.contact[1] - cue.y) : Infinity, hit ? Math.hypot(hit.x - cue.x, hit.y - cue.y) : Infinity);
            cueRing = ringAt(cue.x, cue.y, R * Math.max(PG_RING, Math.min(1.18, near / R - PG_RING - PG_RING_GAP)));
        }
        const hitRing = hit ? ringAt(hit.x, hit.y, R * PG_RING) : null, ghostRing = ghostOn ? ringAt(g.contact[0], g.contact[1], R * PG_RING) : null;
        if (g && g.contact) {
            // Lengths are in ball diameters, so snooker's small balls get as much line as pool's.
            const short = scene.guideMode === 'short', D = 2 * R;
            const L = scene.guideMode === 'off' ? 0 : short ? 2 * D : typeof scene.guideLen === 'number' ? scene.guideLen : 4 * D;
            const dx = g.contact[0] - g.start[0], dy = g.contact[1] - g.start[1], dl = Math.hypot(dx, dy) || 1;
            const ux = dx / dl, uy = dy / dl;
            // Three bars (GTA's), each narrower than the rings and fading as it goes: the cue ball to the ghost, the
            // object ball in bright white, the cue ball's deflection off it.
            const bar = (pts, colour, a0, a1) => pgBand(ctx, view, pts, R * PG_BAR, colour, a0, a1, holes);
            if (dl > 2.3 * R) bar([g.start, g.contact], ink, 0.9, 0.45);
            const objInk = hit ? PG_GUIDE_OBJ : theme.accent;
            // Hawkeye's object ball runs its followed path, off the cushions; otherwise L past its edge.
            if (g.obj && L > 0 && g.objPath && g.objPath.length > 1) bar(pgResample(g.objPath, R), objInk, 0.95, 0.15);
            else if (g.obj && L > 0) bar([[g.obj.x, g.obj.y], [g.obj.x + g.obj.dx * (R + L), g.obj.y + g.obj.dy * (R + L)]], objInk, 0.95, 0);
            if (g.after.length > 1 && L > 0) {
                const tail = pgTrim(g.after, (short ? 1.5 : (g.cushion ? 3.5 : 2.5) * (scene.pathK || 1)) * D + R);
                if (tail.length > 1) bar(pgResample(tail, R), PG_GUIDE, 0.7, 0);
            }
            if (hitRing) pgFeltRing(ctx, hitRing, pgRgba(scene.illegal ? theme.hot : objInk, 0.9), 1.5);
            // The ghost ball is its ring on the felt; the prohibition sign across it when that ball may not be hit first.
            if (ghostRing) {
                pgFeltRing(ctx, ghostRing, pgRgba(ink, 0.95), 1.75, pgRgba(ink, 0.14));
                if (scene.illegal) {
                    const k = R * 0.8;
                    pgStrokeLine(ctx, view, [[g.contact[0] - (ux - uy) * k, g.contact[1] - (uy + ux) * k], [g.contact[0] + (ux - uy) * k, g.contact[1] + (uy + ux) * k]], 0.4, theme.hot, 2);
                }
                const q = pcProject(view, [g.contact[0], g.contact[1], R]);
                if (q && q[3] > PC_NEAR + R) ghost = [q[0], q[1], R * q[2]];
            }
        }
        if (cueRing) pgFeltRing(ctx, cueRing, pgRgba(PG_GUIDE, 0.5), 1.25);

        // 7. Balls, far to near.
        if (gpu) pgCutOut(ctx, view, shown, R, rod, theme.game);
        const drawn = gpu ? [] : live.map(b => ({ b, c: view.toCam([b.x, b.y, R]) })).filter(o => o.c[2] >= PC_NEAR + R).sort((p, q) => q.c[2] - p.c[2]);
        drawn.forEach(({ b, c }) => {
            const s = view.toScr(c), rad = R * s[2];
            if (rad < 0.8) return;
            pgDrawBall(ctx, b, s[0], s[1], rad, pgViewBasis(view, [b.x, b.y, R]), theme);
        });

        // 8. Cue, power ring, called-pocket rings, ball in hand.
        if (rod) {
            // The shooter's cue (scene.cue, else Standard) at the game's scale.
            const a = scene.aim, D = 2 * R, ax = rod.ax;
            if (!gpu) {
                const toEye = p => (view.ortho ? [0, 0, 1] : pcNorm(pcSub(view.eye, p)));
                // The silhouette's sides, square to the rod and the line of sight.
                const side = p => pcNorm(pcCross(ax, toEye(p)));
                const mid = rod(0.5), v = toEye(mid), lit = pcNorm([v[0] * 0.8, v[1] * 0.8, 1 + v[2] * 0.8]), av = pcDot(ax, v);
                const e1 = pcNorm([v[0] - ax[0] * av, v[1] - ax[1] * av, v[2] - ax[2] * av]);
                pqDraw(ctx, scene.cue || PQ_SET[0], theme.game, {
                    pt: (s, wd) => { const p = rod(s), e = side(p); return [p[0] + e[0] * wd * D, p[1] + e[1] * wd * D, p[2] + e[2] * wd * D]; },
                    scr: p => { const q = pcProject(view, p); return q && [q[0], q[1]]; },
                    poly: pts => pcPoly(view, pts), light: [pcDot(lit, e1), pcDot(lit, side(mid))], t: scene.cueT, mk: scene.makeCanvas,
                });
            }
            // The power arc beside the cue ball (3D; 2D has the gauge): filled from its foot as the cue is drawn back.
            const cs = (a.dragging || a.idle) && !view.ortho ? pgAnchor(view, w, scene) : null;
            if (cs) {
                const rad = cs[2], rr = Math.max(15, Math.min(34, 0.5 * rad)), p = Math.max(0, Math.min(100, a.power || 0)), from = 0.42 * Math.PI, turn = 2 * from;
                const x = Math.min(view.W - rr - 26, cs[0] + rad + rr + 10), y = Math.max(rr + 8, Math.min(view.H - rr - 8, cs[1] - 0.1 * rad)), lw = Math.max(3.5, rr * 0.16);
                const arc = (t, ink, wd) => { ctx.beginPath(); ctx.arc(x, y, rr, from, from - turn * t, true); ctx.strokeStyle = ink; ctx.lineWidth = wd; ctx.stroke(); };
                ctx.lineCap = 'butt';
                arc(1, 'rgba(0, 0, 0, 0.28)', lw + 2); arc(1, 'rgba(255, 255, 255, ' + (a.dragging ? 0.34 : 0.24) + ')', lw);
                if (p > 0) arc(p / 100, a.hot ? theme.hot : theme.accent, lw);
                ctx.shadowColor = 'rgba(0, 0, 0, 0.7)'; ctx.shadowBlur = 4; ctx.fillStyle = ctx.strokeStyle = '#FFFFFF';
                if (a.dragging) { ctx.font = '700 ' + Math.round(rr * 0.66) + 'px ' + theme.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(Math.round(p)), x, y + 1); }
                else {
                    // Idle: "pull back".
                    const h = rr * 0.42; ctx.globalAlpha = 0.85; ctx.lineWidth = Math.max(1.6, rr * 0.09); ctx.lineCap = ctx.lineJoin = 'round';
                    ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x, y + h); ctx.moveTo(x - h * 0.7, y + h * 0.3); ctx.lineTo(x, y + h); ctx.lineTo(x + h * 0.7, y + h * 0.3); ctx.stroke(); ctx.globalAlpha = 1;
                }
                ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
            }
        }
        if (land && !view.ortho && cue && cue.state !== 'pocketed' && !scene.bih) pgLandMap(ctx, view, w, scene, theme);
        if (scene.ring) {
            // Snooker's nominated ball: a see-through accent ring at r + max(3 px, 0.4 r).
            const b = w.balls.find(o => o.id === scene.ring && o.state !== 'pocketed');
            const s = b && pcProject(view, [b.x, b.y, R]);
            if (s && s[3] > PC_NEAR + R) {
                const rad = R * s[2], rr = rad + Math.max(3, rad * 0.4);
                // It steps aside where the ghost ball sits on it, so the aim stays readable.
                const cut = ghost ? pgRingGap(s[0], s[1], rr, ghost[0], ghost[1], ghost[2] + 4) : null;
                ctx.beginPath();
                if (cut) ctx.arc(s[0], s[1], rr, cut[0], cut[1]); else ctx.arc(s[0], s[1], rr, 0, Math.PI * 2);
                ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)'; ctx.lineWidth = 3; ctx.stroke();
                ctx.strokeStyle = pgRgba(theme.accent, 0.6); ctx.lineWidth = 1.5; ctx.stroke();
            }
        }
        // Pocket rings: the called one lit, the rest dashed. Snooker's are lighter so its small
        // pockets and a ball in their jaws still read.
        if (scene.call) {
            const lite = theme.game === 'snooker';
            table.pockets.forEach((p, i) => {
                const ring = pcPoly(view, pgCirc(p.x, p.y, p.r + 12 * K, pgRailZ(cfg) + 0.5, 32));
                if (ring.length < 3) return;
                ctx.beginPath(); pgTrace(ctx, ring);
                if (i === scene.call.called) {
                    ctx.fillStyle = pgRgba(theme.accent, lite ? 0.1 : 0.22); ctx.fill();
                    ctx.strokeStyle = lite ? pgRgba(theme.accent, 0.75) : theme.accent; ctx.lineWidth = lite ? 2.25 : 3; ctx.stroke();
                } else {
                    ctx.setLineDash([4, 3]); ctx.strokeStyle = pgRgba(theme.accent, lite ? 0.45 : 0.9); ctx.lineWidth = lite ? 1.5 : 1.75; ctx.stroke(); ctx.setLineDash([]);
                }
            });
        }
        if (scene.bih) {
            const s = pcProject(view, [scene.bih.x, scene.bih.y, R]);
            if (s && s[3] > PC_NEAR + R) {
                const gr = R * s[2], ok = scene.bih.valid !== false;
                ctx.beginPath(); ctx.arc(s[0], s[1], gr, 0, Math.PI * 2);
                ctx.fillStyle = ok ? pgRgba(PG_IVORY, 0.6) : pgRgba(theme.hot, 0.4); ctx.fill();
                ctx.setLineDash(ok ? [3, 2] : []);
                ctx.strokeStyle = ok ? theme.accent : theme.hot; ctx.lineWidth = 2; ctx.stroke();
                ctx.setLineDash([]);
                ctx.beginPath(); ctx.arc(s[0], s[1], gr + 5, 0, Math.PI * 2);
                ctx.strokeStyle = pgRgba(ok ? theme.accent : theme.hot, 0.35); ctx.lineWidth = 1; ctx.stroke();
                if (typeof Path2D === 'function') {
                    ctx.save();
                    ctx.translate(s[0] + gr * 0.2, s[1] + gr * 0.1); ctx.scale(0.95, 0.95);
                    const hand = new Path2D(PG_HAND);
                    ctx.fillStyle = '#15191B'; ctx.fill(hand);
                    ctx.strokeStyle = PG_IVORY; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(hand);
                    ctx.restore();
                }
            }
        }
        ctx.restore();
    }

    // What the 3D power ring and landing map sit beside, [x, y, radius px]: the cue ball, else (the Eye view) the target ball, else low centre.
    function pgAnchor(view, w, scene) {
        const R = w.cfg.ballR, g = scene.guide;
        const at = b => {
            const s = b && b.state !== 'pocketed' ? pcProject(view, [b.x, b.y, R]) : null;
            return s && s[3] > PC_NEAR + R && s[0] >= 0 && s[0] <= view.W && s[1] >= 0 && s[1] <= view.H ? [s[0], s[1], R * s[2]] : null;
        };
        return at(w.balls.find(b => b.id === 0)) || at(g && g.hit > 0 ? w.balls.find(b => b.id === g.hit) : null) || [view.W / 2, view.H * 0.72, Math.min(view.W, view.H) * 0.06];
    }
    // The landing blur: dark at the stop, gone by r (wider than the ball, so only roughly where).
    function pgLandBlur(ctx, x, y, r) {
        const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(0, 0, 0, 0.8)'); gr.addColorStop(0.4, 'rgba(0, 0, 0, 0.55)'); gr.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = gr; ctx.fill();
    }
    // 3D's landing mini-map: the table from above as 2D shows it (x right, y up), left of the cue behind the cue ball.
    function pgLandMap(ctx, view, w, scene, theme) {
        const cfg = w.cfg, R = cfg.ballR, HL = cfg.halfLength, HW = cfg.halfWidth, land = scene.landing;
        const cue = w.balls.find(b => b.id === 0), cs = pgAnchor(view, w, scene);
        const cw = Math.max(120, Math.min(200, view.W * 0.3)), k = cw / (2 * HL), ch = 2 * HW * k, pad = 6, bw = cw + 2 * pad, bh = ch + 2 * pad;
        const x0 = Math.round(Math.max(8, Math.min(view.W - bw - 8, cs[0] - Math.max(0.9 * cs[2], 16) - 12 - bw)));
        const y0 = Math.round(Math.max(8, Math.min(view.H - bh - 56, cs[1] + 0.6 * cs[2])));
        const mx = x => x0 + pad + (x + HL) * k, my = y => y0 + pad + (HW - y) * k, br = Math.max(3, 1.5 * R * k);
        const dot = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(mx(x), my(y), r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); };
        const F = typeof scene.felt === 'string' ? PG_FELTS[scene.felt] || PG_FELTS.green : scene.felt || PG_FELTS.green;
        ctx.save();
        // A plate, then the cloth and its pockets.
        const r = 4;
        ctx.beginPath();
        ctx.arc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5); ctx.arc(x0 + bw - r, y0 + r, r, Math.PI * 1.5, Math.PI * 2);
        ctx.arc(x0 + bw - r, y0 + bh - r, r, 0, Math.PI / 2); ctx.arc(x0 + r, y0 + bh - r, r, Math.PI / 2, Math.PI); ctx.closePath();
        ctx.fillStyle = 'rgba(15, 12, 20, 0.84)'; ctx.fill();
        ctx.fillStyle = F.felt[1]; ctx.fillRect(x0 + pad, y0 + pad, cw, ch);
        w.table.pockets.forEach(p => dot(p.x, p.y, Math.max(2.2, p.r * k), '#050607'));
        // The blur under the balls, the aim to the ghost ball, the balls, the cue ball on top.
        if (land) pgLandBlur(ctx, mx(land.x), my(land.y), Math.max(3, land.r * k));
        const g = scene.guide;
        if (g && g.contact) {
            ctx.beginPath(); ctx.moveTo(mx(cue.x), my(cue.y)); ctx.lineTo(mx(g.contact[0]), my(g.contact[1]));
            ctx.strokeStyle = pgRgba(PG_GUIDE, 0.6); ctx.lineWidth = 1; ctx.stroke();
        }
        // Balls rimmed for any cloth; stripes white with a band; the shooter's legal targets ringed, the rest dimmed.
        const legal = scene.legal || null;
        w.balls.forEach(b => {
            if (!b.id || b.state === 'pocketed') return;
            const look = pgBallLook(theme.game, b.id), on = !legal || legal.indexOf(b.id) >= 0, x = mx(b.x), y = my(b.y);
            ctx.globalAlpha = on ? 1 : 0.6;
            dot(b.x, b.y, br + 0.9, 'rgba(0, 0, 0, 0.6)');
            dot(b.x, b.y, br, look.stripe ? PG_IVORY : look.colour || PG_IVORY);
            if (look.stripe) { ctx.fillStyle = look.colour; ctx.fillRect(x - 0.92 * br, y - 0.4 * br, 1.84 * br, 0.8 * br); }
            ctx.globalAlpha = 1;
            if (legal && on) { ctx.beginPath(); ctx.arc(x, y, br + 2.2, 0, Math.PI * 2); ctx.strokeStyle = theme.accent; ctx.lineWidth = 1.25; ctx.stroke(); }
        });
        dot(cue.x, cue.y, br + 0.8, 'rgba(0, 0, 0, 0.6)');
        dot(cue.x, cue.y, br, PG_IVORY);
        ctx.restore();
        return [x0, y0, bw, bh];
    }

    // The part of a ring (centre x, y, radius r) left clear of a circle (gx, gy, gr), as the arc
    // [from, to] drawn clockwise, or null when they do not meet (the whole ring).
    function pgRingGap(x, y, r, gx, gy, gr) {
        const d = Math.hypot(gx - x, gy - y);
        if (d >= r + gr || d + r <= gr || d + gr <= r) return null;
        const half = Math.acos(Math.max(-1, Math.min(1, (d * d + r * r - gr * gr) / (2 * d * r)))), a = Math.atan2(gy - y, gx - x);
        return [a + half, a - half + 2 * Math.PI];
    }

    // Pocket screen positions for hit-testing a call; off-screen ones are called from the mini-map.
    function pgPocketMarks(view, table, cfg) {
        const Z = cfg ? pgRailZ(cfg) : PG_RAIL_Z, K = table.R / 14;
        return table.pockets.map((p, i) => {
            const s = pcProject(view, [p.x, p.y, Z]);
            const inView = !!s && s[0] > 10 && s[0] < view.W - 10 && s[1] > 10 && s[1] < view.H - 10;
            return { i, x: s ? s[0] : 0, y: s ? s[1] : 0, r: s ? (p.r + 12 * K) * s[2] : 0, inView };
        });
    }

    // ═══════════════════════════════════════════════════════════════════
    // GAME GPU — the WebGL2 layer pool, snooker and the shooting range draw with
    // ═══════════════════════════════════════════════════════════════════
    //   pglOpen, pglPrograms, pglReady   a context, its programs (linked in the background) and its frame block; pglShut: gone
    //   pglMesh, pglTex, pglGrid …       geometry and images on it
    //   pglFit, pglPace                  the canvas's size: a view's own, its resolution following late frames
    //   pglBrush, pglBuild               a room made once: surfaces painted with their light on, props already lit
    // No library. A game brings its shaders, its room and its draw; without WebGL2 it paints in 2D.
    const PGL_SLOW = 7, PGL_Q = [0.55, 0.15];    // ms a frame; the lowest resolution and a step

    // null without WebGL2 (or with only a software one). init: the game's own, again after a lost context comes back.
    function pglOpen(canvas, init) {
        const gl = canvas.getContext && canvas.getContext('webgl2', { alpha: true, antialias: true, depth: true, stencil: false, failIfMajorPerformanceCaveat: true });
        if (!gl || !gl.createVertexArray) return null;
        const G = { gl, canvas, q: 1, top: 1, ms: 0, n: 0, late: 0, gap: 0, was: 0, good: 1, free: 0, then: 0, rose: false, size: '', kept: {}, lost: false };
        canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); G.lost = true; });
        canvas.addEventListener('webglcontextrestored', () => { G.lost = false; init(G); });
        init(G);
        return G;
    }
    // The game goes: the driver gets its memory back now, not when the page's garbage is next collected.
    function pglShut(G) {
        const x = G.gl.getExtension('WEBGL_lose_context');
        G.canvas.width = G.canvas.height = 1; if (x) x.loseContext();
    }
    // src: { name: [vertex, fragment] }, frag put before every fragment shader. floats: the frame block's size (Fr, std140).
    // units: sampler names, each its own texture unit; names: the programs' other uniforms.
    function pglPrograms(G, src, frag, floats, units, names) {
        const gl = G.gl, sh = (type, s) => { const o = gl.createShader(type); gl.shaderSource(o, s); gl.compileShader(o); return o; };
        Object.assign(G, { ready: false, bad: false, since: performance.now(), tex: {}, key: {}, mesh: {}, prog: {}, query: null, units, names,
            par: gl.getExtension('KHR_parallel_shader_compile'), timer: gl.getExtension('EXT_disjoint_timer_query_webgl2'), aniso: gl.getExtension('EXT_texture_filter_anisotropic') });
        Object.keys(src).forEach(k => {
            const p = gl.createProgram();
            gl.attachShader(p, sh(gl.VERTEX_SHADER, src[k][0])); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, frag + src[k][1]));
            gl.linkProgram(p); G.prog[k] = { p, u: {} };
        });
        G.data = new Float32Array(floats);
        G.ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, G.ubo); gl.bufferData(gl.UNIFORM_BUFFER, G.data.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, G.ubo);
    }
    // Linked and usable? They link in the background; a game draws nothing till then.
    function pglReady(G) {
        const gl = G.gl, all = Object.keys(G.prog).map(k => G.prog[k]);
        if (G.ready || G.bad) return G.ready;
        if (G.par && !all.every(o => gl.getProgramParameter(o.p, G.par.COMPLETION_STATUS_KHR))) return false;
        G.bad = !all.every(o => gl.getProgramParameter(o.p, gl.LINK_STATUS) || (gl.isContextLost() || console.warn('Game GPU:', gl.getAttachedShaders(o.p).map(s => gl.getShaderInfoLog(s)).join(' '), gl.getProgramInfoLog(o.p)), false));
        if (G.bad) return false;
        all.forEach(o => {
            gl.useProgram(o.p); gl.uniformBlockBinding(o.p, gl.getUniformBlockIndex(o.p, 'Fr'), 0);
            G.units.forEach((t, i) => { const l = gl.getUniformLocation(o.p, t); if (l) gl.uniform1i(l, i); });
            G.names.forEach(n => { o.u[n] = gl.getUniformLocation(o.p, n); });
        });
        return (G.ready = true);
    }

    // ── Geometry and images ───────────────────────────────────────────
    // rows: [[position, normal], …] each; quads between neighbours. Vertices are position, normal, material (or the point's own third).
    function pglGrid(out, rows, mat) {
        const v = q => out.push(q[0][0], q[0][1], q[0][2], q[1][0], q[1][1], q[1][2], q[2] === undefined ? mat : q[2]);
        for (let i = 1; i < rows.length; i++) for (let j = 1; j < rows[i].length; j++) {
            const a = rows[i - 1][j - 1], b = rows[i - 1][j], c = rows[i][j], d = rows[i][j - 1];
            if (a && b && c && d) [a, b, c, a, c, d].forEach(v);
        }
    }
    const pglQuad = (x, y) => [[-x, -y], [x, -y], [x, y], [-x, -y], [x, y], [-x, y]].reduce((a, p) => a.concat(p, [0, 0, 0, 1, 0]), []);
    function pglSphere(nu, nv) {
        const out = [];
        pglGrid(out, Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => { const t = j / nv * Math.PI, a = i / nu * 2 * Math.PI, p = [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)]; return [p, p]; })), 0);
        return out;
    }
    function pglMesh(G, name, verts, inst) {
        const gl = G.gl, m = G.mesh[name] || (G.mesh[name] = { vao: gl.createVertexArray(), vbo: gl.createBuffer() });
        gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
        [[0, 3, 0], [1, 3, 12], [2, 1, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 28, o); });
        if (inst) {
            gl.bindBuffer(gl.ARRAY_BUFFER, G.inst); gl.bufferData(gl.ARRAY_BUFFER, G.axes.byteLength, gl.DYNAMIC_DRAW);
            [3, 4].forEach((l, i) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 24, i * 12); gl.vertexAttribDivisor(l, 1); });
        }
        gl.bindVertexArray(null);
        m.n = verts.length / 7;
    }
    // An image as a mipmapped texture on its unit, remade when its key changes.
    function pglTex(G, name, key, make, srgb, clamp) {
        if (G.key[name] === key) return;
        const gl = G.gl, src = make();
        G.key[name] = key;
        gl.activeTexture(gl.TEXTURE0 + G.units.indexOf(name));
        gl.bindTexture(gl.TEXTURE_2D, G.tex[name] || (G.tex[name] = gl.createTexture()));
        gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        if (clamp) [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(w => gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE));
        if (G.aniso) gl.texParameterf(gl.TEXTURE_2D, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    }
    const pglRgb = hex => [1, 3, 5].map(i => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2));
    function pglNoise(mk) {
        const n = 256, cv = mk(n, n), c = cv.getContext('2d'), img = c.createImageData(n, n), rnd = ppRandom(5);
        for (let i = 0; i < n * n; i++) { const v = 64 + rnd() * 127; img.data.set([v, v, v, 255], i * 4); }
        c.putImageData(img, 0, 0);
        return cv;
    }

    // ── Size and pace ─────────────────────────────────────────────────
    // The canvas for a W × H view: [width, height, whether pglPace is timing this frame]. Each view size keeps its own
    // resolution: 2D, 3D, docked and Max take turns.
    function pglFit(G, W, H, dpr, late) {
        const size = W + 'x' + H;
        if (size !== G.size) { G.kept[G.size] = [G.q, G.top, G.good, G.free]; G.size = size; [G.q, G.top, G.good, G.free] = G.kept[size] || [1, 1, 1, 0]; G.n = G.late = G.ms = G.gap = G.was = 0; G.rose = false; }
        const timed = pglPace(G, late), k = dpr * G.q, w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
        if (G.canvas.width !== w || G.canvas.height !== h) { G.canvas.width = w; G.canvas.height = h; }
        return [w, h, timed];
    }
    // Late frames steer the resolution: a step down when they keep coming and the GPU is what is slow, a step back up after a
    // smooth spell. A step up that brings them back is not tried again for a minute or so (top). GPU time alone misleads:
    // an idle one lowers its clock. When there is nothing left to gain and frames are still late, the screen itself is slow
    // (30 Hz, Remote Desktop, a battery saver): back to the last step that helped, and left there (free: that pace).
    function pglPace(G, late) {
        const gl = G.gl, T = G.timer, now = performance.now(), gap = now - G.then;
        G.then = now; if (gap < 400) G.gap = G.n < 4 ? gap : G.gap + (gap - G.gap) * 0.06;
        G.late += ((late ? 1 : 0) - G.late) * 0.06; G.n++;
        if (G.late < 0.02 && G.n > 360) G.free = 0;
        if (G.late > 0.25 && G.n > 20 && G.gap > G.free * 1.15) {
            if (G.gap < G.was * 0.9) G.good = G.q;
            if (G.q > PGL_Q[0] && (!T || G.ms > PGL_SLOW)) { G.was = G.gap; G.q = Math.max(PGL_Q[0], G.q - PGL_Q[1]); if (G.rose && G.n < 300) G.top = G.q; }
            else if (G.was) { G.free = G.gap; G.q = G.top = G.good; G.was = 0; }
            G.rose = false; G.n = G.late = 0;
        } else if (G.late < 0.02 && G.n > 360 && G.q < G.top) { G.q = Math.min(G.top, G.q + PGL_Q[1]); G.rose = true; G.n = 0; }
        else if (G.n > 4000) { G.top = 1; G.n = 0; }
        if (!T) return false;
        if (G.query) {
            if (!gl.getQueryParameter(G.query, gl.QUERY_RESULT_AVAILABLE)) return false;
            const ms = gl.getQueryParameter(G.query, gl.QUERY_RESULT) / 1e6;
            gl.deleteQuery(G.query); G.query = null;
            if (!gl.getParameter(T.GPU_DISJOINT_EXT)) G.ms += (Math.min(ms, 40) - G.ms) * 0.1;
        }
        G.query = gl.createQuery(); gl.beginQuery(T.TIME_ELAPSED_EXT, G.query);
        return true;
    }

    // ── A room made once ──────────────────────────────────────────────
    // A painter. A sheet has three layers: what is there; the light on it (`light`: a quarter the size, multiplied on); then
    // what glows (`glow`, `shine`, `neon`, `after`). open: its size in px and its transform; answers both contexts.
    function pglBrush(mk, rnd) {
        let cv, lm, c, l, last;
        const open = (w, h, a, d, e, f) => {
            cv = mk(w, h); lm = mk(w / 4, h / 4); c = cv.getContext('2d'); l = lm.getContext('2d'); last = [];
            c.setTransform(a, 0, 0, d, e, f); l.setTransform(a / 4, 0, 0, d / 4, e / 4, f / 4);
            return [c, l];
        };
        const after = f => last.push(f);
        const shut = () => {
            c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.drawImage(lm, 0, 0, cv.width, cv.height); c.restore();
            last.forEach(f => f());
            return cv;
        };
        const box = (ink, x, z, w, h) => { c.fillStyle = ink; c.fillRect(x, z, w, h); };
        const disc = (ink, x, z, rx, rz) => { c.fillStyle = ink; c.beginPath(); c.ellipse(x, z, rx, rz || rx, 0, 0, 7); c.fill(); };
        const ring = (ink, w, x, z, r) => { c.strokeStyle = ink; c.lineWidth = w; c.beginPath(); c.ellipse(x, z, r, r, 0, 0, 7); c.stroke(); };
        const shape = (ink, pts, w) => {
            c.beginPath(); pts.forEach((p, i) => (p.length > 2 ? c.quadraticCurveTo(...p) : i ? c.lineTo(...p) : c.moveTo(...p)));
            if (w) { c.strokeStyle = ink; c.lineWidth = w; c.stroke(); } else { c.fillStyle = ink; c.fill(); }
        };
        const words = (t, x, z, font, ink, w) => {
            c.save(); c.translate(x, z); c.scale(1, -1); c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
            if (w) { c.strokeStyle = ink; c.lineWidth = w; c.strokeText(t, 0, 0); } else { c.fillStyle = ink; c.fillText(t, 0, 0); }
            c.restore();
        };
        // Soft spots, added on: light falls on what is painted, a glow lies over the finished sheet.
        const spot = (g, ink, a, x, z, rx, rz) => {
            const d = g.createRadialGradient(0, 0, 0, 0, 0, 1);
            [[0, 1], [0.3, 0.62], [0.65, 0.18], [1, 0]].forEach(([t, k]) => d.addColorStop(t, pgRgba(ink, a * k)));
            g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, z); g.scale(rx, rz || rx); g.fillStyle = d; g.fillRect(-1, -1, 2, 2); g.restore();
        };
        const light = (ink, a, ...s) => spot(l, ink, a * 0.62, ...s), glow = (...s) => after(() => spot(c, ...s));
        const shine = f => after(() => { c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round'; f(); c.restore(); });
        const neon = (ink, x, z, r, draw) => { light(ink, 0.45, x, z, r * 1.9, r * 1.7); glow(ink, 0.36, x, z, r, r * 0.75); after(() => [[pgRgba(ink, 0.35), 20], [ink, 10], ['#FFF6F2', 0]].forEach(s => draw(...s))); };
        const planks = (ink, x0, x1, z0, z1, w, flat) => {
            box(pgRgb(ink, 0.5), x0, z0, x1 - x0, z1 - z0);
            for (let a = flat ? z0 : x0, e = flat ? z1 : x1; a < e; a += w) {
                const k = pgRgb(ink, 0.86 + 0.22 * rnd()), b = Math.min(w, e - a) - 4;
                if (flat) box(k, x0, a, x1 - x0, b); else box(k, a, z0, b, z1 - z0);
            }
        };
        return { open, shut, after, box, disc, ring, shape, words, spot, light, glow, shine, neon, planks };
    }
    // A builder of props for pglMesh, their colour (24 bits, sRGB) in place of the material: albedo times the lamps' light
    // worked out per corner, or a glow (hot). lamps: [x, y, z, colour, strength, reach]; dim: the light with no lamp; z is up.
    function pglBuild(lamps, dim) {
        const out = [], ring = 2 * Math.PI, pack = c => c.reduce((s, v) => s * 256 + Math.round(255 * Math.pow(Math.min(1, v), 1 / 2.2)), 0), hot = ink => () => pack(pglRgb(ink));
        const all = lamps.map(q => q.concat([pglRgb(q[3])]));
        const lit = ink => {
            const a = pglRgb(ink);
            return (p, n) => {
                const e = dim.map(v => v * (1 + 0.5 * n[2]));
                all.forEach(([x, y, z, , k, r, h]) => {
                    const d = [x - p[0], y - p[1], z - p[2]], q = Math.hypot(...d), w = Math.max(0, pcDot(n, d) / q + 0.25) / 1.25 * k / (1 + q * q / r / r);
                    for (let i = 0; i < 3; i++) e[i] += h[i] * w;
                });
                return pack(a.map((v, i) => v * e[i]));
            };
        };
        let at = p => p;                 // where the piece being built stands: a chair is turned to its table
        const grid = (rows, tone) => pglGrid(out, rows.map(r => r.map(([p, n]) => { const o = at([0, 0, 0]), q = at(p), m = pcSub(at(n), o); return [q, m, tone(q, m)]; })));
        const face = (o, u, v, n, tone, a, b) => grid(Array.from({ length: b + 1 }, (_, j) => Array.from({ length: a + 1 }, (_, i) => [o.map((k, t) => k + u[t] * i / a + v[t] * j / b), n])), tone);
        const box = (x, y, z, w, d, h, ink, a = 1, b = 1) => {
            const X = [w, 0, 0], Y = [0, d, 0], Z = [0, 0, h], o = [x - w / 2, y - d / 2, z], t = typeof ink === 'string' ? lit(ink) : ink;
            face([o[0], o[1], z + h], X, Y, [0, 0, 1], t, a, b); face(o, X, Y, [0, 0, -1], t, a, b);
            face(o, X, Z, [0, -1, 0], t, a, 1); face([o[0], y + d / 2, z], X, Z, [0, 1, 0], t, a, 1); face(o, Y, Z, [-1, 0, 0], t, b, 1); face([x + w / 2, o[1], z], Y, Z, [1, 0, 0], t, b, 1);
        };
        // Turned on a lathe: [radius, z] from the bottom up.
        const turned = (x, y, prof, ink, n = 14) => {
            grid(prof.map(([r, z], i) => {
                const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], m = pgUnit(b[1] - a[1], a[0] - b[0]);
                return Array.from({ length: n + 1 }, (_, j) => { const c = Math.cos(j / n * ring), s = Math.sin(j / n * ring); return [[x + r * c, y + r * s, z], [m[0] * c, m[0] * s, m[1]]]; });
            }), typeof ink === 'string' ? lit(ink) : ink);
        };
        const disc = (x, y, z0, z1, r, ink, n) => turned(x, y, [[0, z0], [r, z0], [r, z0], [r, z1], [r, z1], [0, z1]], ink, n);
        return { out, pack, hot, lit, grid, face, box, turned, disc, turn: f => { at = f || (p => p); } };
    }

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

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — GPU RENDERER (WebGL2)
    // ═══════════════════════════════════════════════════════════════════
    // Table, balls, cue and room as lit meshes on their own canvas under the 2D one, which keeps the guides, rings and
    // marks (pgRender). Without WebGL2, pgRender paints the scene itself.
    //   light       three lamps over the table: area-light shadows in closed form, reflected in balls, wood and cue
    //   room        a box round the table (pool-pub.js paints its walls and floor), seen directly and in every reflection
    //   order       cloth, shadows (multiplied on), table, balls, cue, what stands in the room, then the room where nothing was drawn
    //   resolution  steps down while frames come late, and back (pool-gpu.js: pglPace)
    const PGL_BALLS = 24;
    const PGL_HEAD = `#version 300 es
precision highp float;precision highp int;
layout(std140) uniform Fr{mat4 M;vec4 eye,rt,up,fw,tab,rail,pc,ps,pr,f0,f1,wood,cap,mk;vec4 sp[6];vec4 B[24];vec4 C[24];};
const float LH=300.,LS=310.;
`;
    // eye.w ortho · rt.w, up.w canvas px · fw.w focal/px · tab HL HW IX IY · rail OX OY top R · pc, ps corner and middle pocket
    // (drop, back) · pr radii, nose, balls · f0 f1 cloth centre and edge · f0.w vignette · f1.w sign on · mk baulk, D, snooker, spots
    const PGL_FRAG = PGL_HEAD + `
uniform sampler2D tWall,tFloor,tSign,tAO,tNoise,tGrain;out vec4 o;
vec3 toEye(vec3 p){return eye.w>.5?vec3(0,0,1):normalize(eye.xyz-p);}
float lit(vec3 p,vec3 n,float w){float e=0.;for(int i=-1;i<2;i++){vec3 l=vec3(float(i)*LS,0,LH)-p;float d=dot(l,l),k=inversesqrt(d);e+=max((dot(n,l)*k+w)/(1.+w),0.)*max(l.z,0.)*k*LH*LH/d;}return e*.7;}
float lamps(vec3 p,vec3 r,float soft){if(r.z<.03)return 0.;float t=(LH-p.z)/r.z;vec2 q=p.xy+r.xy*t;q.x-=LS*clamp(floor(q.x/LS+.5),-1.,1.);vec2 d=abs(q)-vec2(78,16);float s=length(max(d,0.))+min(max(d.x,d.y),0.)-22.;return smoothstep(soft,-soft,s);}
// A row of wide lamps lights the table evenly: half as bright in a corner as in the middle.
float even(float e){return 1.6*e/(e+.6);}
vec3 cloth(float e){e=even(e);return mix(f1.rgb,f0.rgb,smoothstep(.0,.95,e))*(.38+.68*e);}
float seg(vec2 p,vec2 a,vec2 b,float r){vec2 h=b-a,g=p-a;return length(g-h*clamp(dot(g,h)/max(dot(h,h),1e-4),0.,1.))-r;}
float hole(vec2 p){p=abs(p);return min(seg(p,pc.xy,pc.zw,pr.x),seg(p,ps.xy,ps.zw,pr.y));}
// The walls side by side in tWall, each left to right as seen from the table: +x, -y, -x, +y.
vec3 wall(vec3 q,vec3 sg,bool X,float lod){float s=X?-q.y/1350.*sg.x:q.x/1500.*sg.y,k=X?(sg.x>0.?0.:2.):(sg.y>0.?3.:1.);return textureLod(tWall,vec2((k+.5+.5*s)*.25,1.-(q.z+300.)/792.),lod).rgb;}
// What a ray from p meets in the room; lod: how far out of focus.
vec3 room(vec3 p,vec3 d,float lod){
 vec3 c=p-vec3(0,0,250),sg=vec3(d.x<0.?-1.:1.,d.y<0.?-1.:1.,d.z<0.?-1.:1.),t=(vec3(1500,1350,550)-c*sg)/max(abs(d),1e-5);
 float m=max(min(t.x,min(t.y,t.z)),0.);vec3 q=p+d*m;if(eye.w<.5)lod=max(lod,log2(m*.4/fw.w)+.3);
 if(t.z<=min(t.x,t.y)){
  if(d.z>0.)return vec3(.060,.042,.032);
  vec2 g=(vec2(1500,1350)-q.xy*sg.xy)/max(abs(d.xy),1e-5);bool Y=g.x<g.y;
  return textureLod(tFloor,q.xy/vec2(3000,2700)+.5,lod).rgb+wall(q+vec3(d.xy,-d.z)*min(g.x,g.y),sg,Y,5.5)*(.05+.5*pow(1.+d.z,4.));}
 bool X=t.x<t.y;vec3 w=wall(q,sg,X,lod);
 if(X&&f1.w>.5){vec2 h=vec2(288,162),g=vec2(-sg.x*q.y,q.z-102.),e=abs(g)-h;float ds=length(max(e,0.))+min(max(e.x,e.y),0.);
  w+=vec3(.55,.16,.30)*exp(-max(ds,0.)/90.)*.35;
  vec3 im=textureLod(tSign,vec2(.5,.5)+vec2(g.x,-g.y)/(2.*h),max(lod+1.2,0.)).rgb;float b=1.3*exp2(lod);
  w=mix(w,vec3(.008,.005,.008),smoothstep(b,-b,ds-14.));w=mix(w,vec3(1.,.36,.66)*1.5,smoothstep(2.+b,0.,abs(ds-14.)));w=mix(w,im*.95,smoothstep(b,-b,ds));}
 return w;}
vec3 fin(vec3 c){vec2 v=gl_FragCoord.xy/vec2(rt.w,up.w)-vec2(.5,.45);c*=1.-f0.w*smoothstep(.08,.62,dot(v,v)*1.5);
 vec3 x=max(c-.7,0.);c=min(c,.7)+.3*(1.-exp(-x/.3));
 return pow(c,vec3(.4545))+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;}
// Balls as occluders of a point: x what is left of the sky, y of the nearest lamp.
vec2 balls(vec3 p,vec3 n,int me){vec2 a=vec2(1);float R=rail.w,x=clamp(p.x,-LS,LS);vec3 L=normalize(vec3(x,0,LH)-p);
 for(int i=0;i<int(pr.w);i++){if(i==me)continue;vec3 q=B[i].xyz-p;float d=dot(q,q);if(d>150.*R*R)continue;
  a.x*=1.-clamp(dot(n,q)*inversesqrt(d),0.,1.)*min(R*R/d,1.);float b=dot(q,L);
  if(b>0.)a.y*=smoothstep(-.25,.25,(sqrt(max(d-b*b,0.))-R)/(b+R));}
 return a;}
`;
    const PGL_VERT = PGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float m;out vec3 P,N;flat out float K;void main(){P=p;N=n;K=m;gl_Position=M*vec4(p,1);}';
    const PGL_SRC = {
        // The bed: worsted cloth, cushion shade (tAO), chalk lines and spots, holes cut by coverage.
        bed: [PGL_VERT, `in vec3 P;void main(){vec2 p=P.xy;float h=hole(p),a=clamp(h/max(fwidth(h),1e-4)+.5,0.,1.);if(a<=0.)discard;
 vec3 V=toEye(P);float ao=texture(tAO,p/(2.*tab.zw)+.5).r,e=lit(P,vec3(0,0,1),0.);
 float n=texture(tNoise,p/54.).r+texture(tNoise,p.yx/23.).r-1.,w=texture(tNoise,p/760.).r-.5;
 vec3 c=cloth(e*mix(.12,1.,ao))*mix(.62,1.,ao)*(1.+.20*n+.16*w);
 c+=f0.rgb*pow(1.-V.z,4.)*.16*e;
 float px=max(length(fwidth(p)),.05),k=0.;
 if(mk.z>.5){k=smoothstep(.7+px,.7-px*.2,abs(p.x-mk.x));vec2 d=p-vec2(mk.x,0);if(d.x<0.)k=max(k,smoothstep(.7+px,.7-px*.2,abs(length(d)-mk.y)));}
 for(int i=0;i<int(mk.w);i++)k=max(k,smoothstep(sp[i].z+px*.7,sp[i].z-px*.7,length(p-sp[i].xy)));
 c=mix(c,vec3(.80,.76,.66)*(.25+.6*even(e)),k*.42);c*=.35+.65*smoothstep(-.5,4.5,h);o=vec4(fin(c),a);}`],
        // One quad per ball, multiplied onto the cloth: contact shade and a soft shadow from each lamp.
        shade: [PGL_HEAD + 'layout(location=0) in vec3 p;out vec2 Q;flat out int I;void main(){I=gl_InstanceID;vec3 c=B[I].xyz;Q=c.xy+p.xy*rail.w*7.;gl_Position=c.z<rail.w*.8?vec4(2,2,2,1):M*vec4(Q,0,1);}',
            `in vec2 Q;flat in int I;void main(){float R=rail.w;vec3 q=B[I].xyz-vec3(Q,0);float d=dot(q,q),ao=1.-q.z*inversesqrt(d)*min(R*R/d,1.),v=0.,W=0.;
 for(int i=-1;i<2;i++){vec3 l=vec3(float(i)*LS,0,LH)-vec3(Q,0);float dl=dot(l,l),k=inversesqrt(dl);l*=k;float w=l.z*l.z/dl,b=max(dot(q,l),1e-3),a=sqrt(max(d-b*b,0.))/b,r=R/b,s=.17;
  v+=w*(1.-min(1.,r*r/(s*s))*(1.-smoothstep(abs(r-s),r+s,a)));W+=w;}
 vec2 g=abs(Q-B[I].xy)/(7.*R);float f=mix(.80*v/W+.20*ao,1.,smoothstep(.7,1.,max(g.x,g.y)));f*=mix(.55,1.,smoothstep(0.,1.,ao*1.3));o=vec4(vec3(pow(max(f,.02),.4545)),1);}`],
        // The cue's shadow: its axis thrown onto the cloth from each lamp, softer the higher it runs.
        cueShade: [PGL_HEAD + 'layout(location=0) in vec3 p;uniform vec4 a,b;out vec2 Q;void main(){vec2 d=normalize(b.xy-a.xy),n=vec2(-d.y,d.x);Q=mix(a.xy-d*30.,b.xy+d*60.,p.x*.5+.5)+n*p.y*(p.x<0.?50.:150.);gl_Position=M*vec4(Q,0,1);}',
            `in vec2 Q;uniform vec4 a,b;void main(){float v=0.,W=0.;
 for(int i=-1;i<2;i++){vec3 l=vec3(float(i)*LS,0,LH);vec2 s=a.xy+(a.xy-l.xy)*a.z/(LH-a.z),e=b.xy+(b.xy-l.xy)*b.z/(LH-b.z),h=e-s;
  float t=clamp(dot(Q-s,h)/dot(h,h),0.,1.),r=mix(a.w,b.w,t),z=mix(a.z,b.z,t)*.17,d=length(Q-s-h*t);vec3 u=l-vec3(Q,0);float w=1./dot(u,u);w*=w;
  v+=w*min(1.,r/z)*(1.-smoothstep(max(r-z,0.),r+z,d));W+=w;}
 o=vec4(vec3(pow(1.-.72*v/W,.4545)),1);}`],
        // Cushions, wood, pocket collars and pocket walls: one mesh, by material K.
        table: [PGL_VERT, `in vec3 P,N;flat in float K;void main(){vec3 n=normalize(N),V=toEye(P);float a=1.;if(dot(n,V)<0.&&K<2.5)n=normalize(n-V*dot(n,V)*1.02);vec3 R=reflect(-V,n),c;
 vec2 q=abs(P.xy)-tab.zw;bool S=q.x>q.y;vec2 u=(S?P.yx:P.xy)*vec2(1./420.,1./52.);if(abs(n.z)<.5)u.y=P.z/52.;u+=S?vec2(.31,.17):vec2(P.y>0.?.6:0.);
 vec4 g=texture(tGrain,u);float h=hole(P.xy),e=lit(P,n,.15),ev=even(e),nz=texture(tNoise,vec2(P.x+P.y,P.z*1.4+P.x-P.y)/54.).r-.5;
 if(K<.5){vec2 b=balls(P,n,-1);c=cloth(e*1.12*b.y)*mix(.42,1.,smoothstep(-2.,pr.z,P.z))*mix(.6,1.,b.x)*(1.+.4*nz);c+=f0.rgb*pow(1.-max(dot(n,V),0.),4.)*.12;}
 else if(K<1.5){a=clamp(h/max(fwidth(h),1e-4)+.5,0.,1.);if(a<=0.)discard;
  c=mix(wood.rgb,g.rgb*g.rgb,g.a*(g.r>.5?.45:.9));c*=(.16+1.15*ev)*(1.+.25*nz);
  float F=.04+.5*pow(1.-max(dot(n,V),0.),5.);c+=F*room(P,R,6.5)*1.6+F*lamps(P,R,46.)*vec3(4.2,3.5,2.7);
  if(mk.z<.5&&n.z>.8){vec2 s=abs(P.xy),m=tab.zw+.5*(rail.xy-tab.zw),d=S?vec2(s.x-m.x,s.y<62.5?s.y:s.y-125.):vec2(s.x-125.*clamp(floor(s.x/125.+.5),1.,3.),s.y-m.y);
   float r=length(d),f=fwidth(r)+.05;vec3 pl=mix(vec3(.80,.77,.70),vec3(.62,.80,.82),.5+.5*sin(d.x*.9+d.y*1.3+V.x*6.))*(.45+.95*ev)+lamps(P,R,60.)*.35;
   c=mix(c,vec3(.45,.27,.08)*(.3+e),smoothstep(4.7+f,4.7-f,r));c=mix(c,pl,smoothstep(3.7+f,3.7-f,r));}
  c*=mix(.45,1.,smoothstep(.2,3.,max(q.x,q.y)))*mix(.35,1.,smoothstep(3.,16.,h))*(1.-.45*smoothstep(.7,.1,abs(q.x-q.y))*step(0.,min(q.x,q.y)));c*=mix(.25,1.,smoothstep(-48.,4.,P.z));}
 else if(K<2.5){float m=cap.w,F=m>.5?1.:.05+.4*pow(1.-max(dot(n,V),0.),5.);vec3 r=(room(P,R,8.)*1.5+lamps(P,R,m>.5?34.:70.)*vec3(3.4,2.9,2.3))*smoothstep(rail.z-5.,rail.z+.6,P.z);
  c=m>.5?cap.rgb*(r+.10+.35*e):cap.rgb*(.12+e)*(1.+.7*nz)+F*r;c*=mix(.12,1.,smoothstep(rail.z-9.,rail.z+1.,P.z));}
 else{float d=smoothstep(-34.,rail.z,P.z);c=K>3.5?vec3(0):cap.rgb*.13*d*d*(.3+max(dot(n,vec3(-sign(P.xy)*.6,0.)),0.))+(K>3.5?cap.rgb*.10*pow(smoothstep(-22.,2.,h),2.):vec3(0));}
 o=vec4(fin(c),a);}`],
        // Balls: body colours turned by the physics, clear-coat reflections of lamps, cloth, other balls and the room.
        ball: [PGL_HEAD + `layout(location=0) in vec3 p;layout(location=3) in vec3 ax;layout(location=4) in vec3 az;out vec3 P;flat out vec3 X,Z;flat out int I;void main(){I=gl_InstanceID;X=ax;Z=az;vec3 c=B[I].xyz;P=c+p*rail.w;
 if(eye.w>.5){gl_Position=M*vec4(P,1);return;}vec3 t=normalize(eye.xyz-c),r=normalize(rt.xyz-t*dot(rt.xyz,t)),u=cross(t,r);
 vec4 q=M*vec4(c,1);float d=q.w-rail.w*dot(p,t);q.z=(1.000444-4.000889/d)*q.w;q.xy+=vec2(dot(p,r)/rt.w,dot(p,u)/up.w)*2.*rail.w*fw.w;gl_Position=q;}`,
            `in vec3 P;flat in vec3 X,Z;flat in int I;uniform sampler2D tNum;void main(){float R=rail.w;vec3 ctr=B[I].xyz,n=normalize(P-ctr),V=toEye(P),r=reflect(eye.w>.5||fw.z<-.97?vec3(.62,-.78,0):-V,n),c=C[I].rgb;float kind=B[I].w,id=C[I].w;
 vec3 ivory=vec3(.86,.82,.72);float x=dot(n,X),z=dot(n,Z),s=x<0.?-1.:1.;vec2 uv=vec2(dot(n,cross(Z,X))*s,-z)/.92+.5,cell=vec2(mod(id,4.),floor(id*.25));
 float ink=textureLod(tNum,(cell+clamp(uv,.02,.98))*.25,clamp(log2(max(length(dFdx(n)),length(dFdy(n)))*278.),0.,5.)).r;
 if(kind>1.5){float f=fwidth(z);c=mix(c,ivory,smoothstep(.46-f,.46+f,abs(z)));}
 if(kind>.5){float f=fwidth(x);c=mix(c,mix(vec3(.012),ivory,ink),smoothstep(.888-f,.888+f,abs(x)));}
 vec2 oc=balls(P,n,I);float best=1e9;int hit=-1;
 for(int i=0;i<int(pr.w);i++){if(i==I)continue;vec3 q=B[i].xyz-P;float b=dot(q,r);if(b<=0.)continue;float h=b*b-dot(q,q)+R*R;if(h>0.){float t=b-sqrt(h);if(t<best){best=t;hit=i;}}}
 vec3 rc;float la=0.,bl=clamp(log2(1400./(R*(eye.w>.5?length(vec2(M[0][0],M[1][0]))*rt.w*.5:fw.w/distance(eye.xyz,ctr)))),2.,7.);
 if(hit>=0){vec3 q=P+r*best,m=(q-B[hit].xyz)/R;rc=C[hit].rgb*(.12+lit(q,m,.3))*(.4+.6*smoothstep(-1.,.2,m.z));}
 else if(r.z<0.){vec3 q=P-r*P.z/r.z;vec2 w=abs(q.xy);
  if(w.x<tab.x&&w.y<tab.y)rc=cloth(lit(q,vec3(0,0,1),0.))*smoothstep(.1,1.7,length(q.xy-ctr.xy)/R)*step(0.,hole(q.xy));
  else if(w.x<tab.z&&w.y<tab.w)rc=f1.rgb*.8;else if(w.x<rail.x&&w.y<rail.y)rc=wood.rgb*.5;else rc=room(P,r,bl);}
 else{rc=room(P,r,bl)*1.5;la=lamps(P,r,5.)*oc.y;}
 float nv=max(dot(n,V),0.),F=.045+.75*pow(1.-nv,5.),up=n.z*.5+.5,low=smoothstep(-1.05,.35,n.z);
 vec3 bounce=cloth(lit(vec3(ctr.xy,0),vec3(0,0,1),0.));
 vec3 amb=mix(bounce*.75,vec3(.17,.145,.125),up)*oc.x*mix(.25,1.,low);
 c=c*(lit(P,n,.32)*1.02*mix(.35,1.,oc.y)*mix(.55,1.,low)+amb)+c*c*.05;
 c+=F*rc*mix(.6,1.,oc.x)+la*vec3(1.25,1.16,1.02)*(.75+F)+lamps(P,r,70.)*.055*oc.y;c*=smoothstep(-4.,.6,ctr.z/R);o=vec4(fin(c),1);}`],
        // The cue: a tapered rod wearing its unrolled map (pglCueMap): tC colours, tK metal, glow, rough.
        cue: [PGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;uniform vec4 a,b;uniform vec3 e1,e2;out vec3 P,N;out vec2 U;void main(){vec3 x=normalize(b.xyz-a.xyz),s=e1*cos(p.z)+e2*sin(p.z);P=mix(a.xyz,b.xyz,p.x)+s*p.y;N=s*n.y+x*n.x;U=vec2(p.x,p.z/6.2831853+.5);gl_Position=M*vec4(P,1);}',
            `in vec3 P,N;in vec2 U;uniform sampler2D tC,tK;uniform vec4 band;uniform vec3 s0,s1,s2;void main(){vec3 n=normalize(N),V=toEye(P),r=reflect(-V,n),c=texture(tC,U).rgb,k=texture(tK,U).rgb;
 float rough=smoothstep(.75,1.,k.b),gl=1.-smoothstep(.2,.35,abs(k.b-.5)),nv=max(dot(n,V),0.),F=(.045+.7*pow(1.-nv,5.))*(1.-.85*rough),e=lit(P,n,.3);
 float hz=k.r>.5?smoothstep(-.10,.14,r.z):smoothstep(-.5,.7,r.z);vec3 rm=mix(cloth(.6)*.8,k.r>.5?room(P,vec3(r.xy,max(r.z,.02)),6.)*1.6:vec3(.24,.17,.17),hz),la=(k.r>.5?lamps(P,r,14.):.42*pow(max(dot(n,normalize(V+vec3(0,0,1))),0.),mix(90.,14.,rough)))*vec3(1.5,1.36,1.15);
 vec3 dif=c*(e*.92+mix(cloth(.5)*.5,vec3(.17,.15,.13),n.z*.5+.5))+F*rm+la*(1.-.9*rough)*.75;
 vec3 met=c*(rm*1.9+.12+.5*e*e)+c*la*2.2+F*.3;c=mix(mix(dif,met,k.r),c*1.35+.25*pow(nv,6.),k.g);
 if(band.y>band.x){float t=(U.x-band.x)/(band.y-band.x);if(t>0.&&t<1.)c+=mix(mix(s1,s2,step(.5,t)),s0,smoothstep(.45,.0,abs(t-.5)))*pow(sin(t*3.14159),2.)*band.z*gl;}
 o=vec4(fin(c),1);}`],
        // The room, where nothing was drawn; and 2D's table shadow, the only thing drawn into alpha there.
        room: [PGL_HEAD + 'layout(location=0) in vec3 p;out vec3 D;void main(){D=fw.xyz+rt.xyz*p.x*.5*rt.w/fw.w+up.xyz*p.y*.5*up.w/fw.w;gl_Position=vec4(p.xy,1,1);}',
            'in vec3 D;void main(){o=vec4(fin(room(eye.xyz,normalize(D),.7)),1);}'],
        // What stands in it, lit when it was built; its lamps and string lights, a bright spot in a halo (m: the bulb's radius).
        prop: [PGL_HEAD + 'layout(location=0) in vec3 p;layout(location=2) in float m;out vec3 L;void main(){L=pow(vec3(floor(m/65536.),mod(floor(m/256.),256.),mod(m,256.))/255.,vec3(2.2));gl_Position=M*vec4(p,1);}',
            'in vec3 L;void main(){o=vec4(fin(L),1);}'],
        bulb: [PGL_HEAD + 'layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float m;out vec3 L;void main(){L=n;gl_Position=M*vec4(p,1);gl_PointSize=min(m*10.*fw.w/max(gl_Position.w,1.),up.w*.4);}',
            'in vec3 L;void main(){float d=length(gl_PointCoord-.5)*2.,f=max(fwidth(d),.04);vec2 v=gl_FragCoord.xy/vec2(rt.w,up.w)-vec2(.5,.45);o=vec4((mix(L,vec3(1),.5)*smoothstep(.2+f,.2-f,d)+L*.5*pow(max(1.-d,0.),2.5))*(1.-f0.w*smoothstep(.08,.62,dot(v,v)*1.5)),1);}'],
        back: [PGL_HEAD + 'layout(location=0) in vec3 p;out vec2 Q;void main(){Q=p.xy*(rail.xy+60.);gl_Position=M*vec4(Q,-60,1);}',
            'in vec2 Q;void main(){vec2 d=abs(Q)-rail.xy+22.,e=abs(Q+vec2(0,9))-rail.xy+22.;float s=length(max(d,0.))+min(max(d.x,d.y),0.)-21.,t=length(max(e,0.))-22.;o=vec4(0,0,0,s<0.?1.:.5*smoothstep(34.,0.,t));}'],
    };

    // ── Meshes ────────────────────────────────────────────────────────
    // Ear clipping: a simple polygon's triangles, as point indices.
    function pglEars(pts) {
        const X = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        let ix = pts.map((_, i) => i), out = [], area = 0;
        pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; });
        if (area < 0) ix.reverse();
        while (ix.length > 3) {
            const n = ix.length;
            let k = ix.findIndex((_, i) => {
                const t = [ix[(i + n - 1) % n], ix[i], ix[(i + 1) % n]], [a, b, c] = t.map(j => pts[j]);
                return X(a, b, c) > 1e-6 && !ix.some(j => t.indexOf(j) < 0 && X(a, b, pts[j]) >= 0 && X(b, c, pts[j]) >= 0 && X(c, a, pts[j]) >= 0);
            });
            if (k < 0) k = 0;
            out.push(ix[(k + n - 1) % n], ix[k], ix[(k + 1) % n]);
            ix.splice(k, 1);
        }
        return out.concat(ix);
    }
    function pglTableMesh(cfg, table) {
        const out = [], T = pgRailZ(cfg), N = pgNoseZ(cfg), CU = cfg.cushionWidth, RL = cfg.railWidth - CU, IX = cfg.halfLength + CU, IY = cfg.halfWidth + CU;
        // Cushions: a rounded nose over an undercut face, swept along the collider's outline; the top sloping up to the rail.
        pgCushions(cfg, table).forEach(c => {
            const v = PG_INWARD[pgCushionSide(cfg, c)], pts = c.top.filter((p, i) => !i || Math.hypot(p[0] - c.top[i - 1][0], p[1] - c.top[i - 1][1]) > 0.02), n = pts.length;
            const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sg = area > 0 ? 1 : -1;
            const nrm = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; return pgUnit((b[1] - a[1]) * sg, (a[0] - b[0]) * sg); });
            const topAt = (x, y) => N + (T - N) * Math.max(0, Math.min(1, -((x - c.nose[0][0]) * v[0] + (y - c.nose[0][1]) * v[1]) / CU)), k = (T - N) / CU, U = pcNorm([v[0] * k, v[1] * k, 1]);
            const row = (off, dz, f) => pts.map((p, i) => { const m = nrm[i], x = p[0] - m[0] * off, y = p[1] - m[1] * off; return [[x, y, topAt(x, y) + dz], f(m)]; });
            const lip = row(2.4, 0, () => U);
            pglGrid(out, [lip, row(0.8, -0.25, m => pcNorm([U[0] + m[0] * 0.7, U[1] + m[1] * 0.7, U[2]])), row(0, -1.5, m => pcNorm([m[0], m[1], 0.2])), row(0, -3, m => pcNorm([m[0], m[1], -0.2])),
                pts.map((p, i) => { const u = 3.2 * Math.max(0, 1 - (topAt(p[0], p[1]) - N) / (T - N) * 1.5); return [[p[0] - nrm[i][0] * u, p[1] - nrm[i][1] * u, -8], pcNorm([nrm[i][0], nrm[i][1], -0.35])]; })], 0);
            const poly = [[pts[0], U]].concat(lip, [[pts[n - 1], U]]);
            pglEars(poly.map(q => q[0])).forEach(i => out.push(poly[i][0][0], poly[i][0][1], topAt(poly[i][0][0], poly[i][0][1]), U[0], U[1], U[2], 0));
        });
        // The rail: one profile (k out from the cloth, z, normal) round a frame, mitred inside and rounded outside.
        const rc = 24, prof = [[0, -10, -1, 0], [0, T + 0.1, -0.8, 0.6], [0.8, T + 0.35, -0.1, 1], [RL - 9, T + 0.35, 0, 1]];
        for (let i = 1; i <= 6; i++) { const t = i * Math.PI / 12; prof.push([RL - 9 + 9 * Math.sin(t), T - 8.65 + 9 * Math.cos(t), Math.sin(t), Math.cos(t)]); }
        prof.push([RL, -14, 1, 0], [RL - 3, -40, 0.97, -0.24], [RL - 12, -52, 0.7, -0.7]);
        pglGrid(out, prof.map(([k, z, nk, nz]) => {
            const row = [];
            [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], q) => {
                for (let i = 0; i <= 8; i++) {
                    const t = (q + i / 8) * Math.PI / 2, d = [Math.cos(t), Math.sin(t)], r = k - (RL - rc);
                    row.push([r > 0 ? [sx * (IX + RL - rc) + d[0] * r, sy * (IY + RL - rc) + d[1] * r, z] : [sx * (IX + k), sy * (IY + k), z], [d[0] * nk, d[1] * nk, nz]]);
                }
            });
            return row.concat([row[0]]);
        }), 1);
        // Pockets: walls and floor, and over the rail a rolled collar.
        table.pockets.forEach(p => {
            // The body's outline g out, its straight sides cut as finely as its curves (one count for every g).
            const raw = g => { const b = pgPocketBody(cfg, p, g, 64); return b.concat([b[0]]); }, cuts = raw(0).map((q, i, a) => (i ? Math.max(1, Math.ceil(Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) / 1.5)) : 0));
            const ring = g => raw(g).reduce((o, q, i, a) => { for (let j = i ? 1 : 0; j <= cuts[i]; j++) { const t = i ? j / cuts[i] : 1, f = i ? a[i - 1] : q; o.push([f[0] + (q[0] - f[0]) * t, f[1] + (q[1] - f[1]) * t]); } return o; }, []), b0 = ring(0), b1 = ring(1), w = ring(0.5), k = p.r / 24;
            const past = m => b0.map(([x, y]) => Math.abs(x) > IX - m || Math.abs(y) > IY - m), over = past(0.5), high = past(1), dir = b0.map((q, i) => pgUnit(b1[i][0] - q[0], b1[i][1] - q[1]));
            const wall = z => w.map((q, i) => [[q[0], q[1], z === null ? (high[i] ? T - 0.2 : -0.2) : z], [-dir[i][0], -dir[i][1], 0]]);
            pglGrid(out, [wall(null), wall(-20), wall(PG_POCKET_FLOOR)], 3);
            pglGrid(out, [wall(PG_POCKET_FLOOR), w.map(() => [[p.x, p.y, PG_POCKET_FLOOR], [0, 0, 1]])], 4);
            pglGrid(out, [[8, 0.05, 0.8, 0.5], [7.3, 0.8, 0.5, 0.85], [5.4, 1.25, 0.1, 1], [2.8, 1.3, -0.1, 1], [1, 0.8, -0.6, 0.8], [0.1, -0.5, -0.95, 0.3], [0, -9, -1, 0]].map(([g, z, nr, nz]) =>
                ring(g * k).map((q, i) => (over[i] ? [[q[0], q[1], T + (z > 0 ? z * k : z)], pcNorm([dir[i][0] * nr, dir[i][1] * nr, nz])] : null))), 2);
        });
        return out;
    }
    // The rod along the cue: position (s, radius, angle), normal (along, out). D: a ball's diameter.
    function pglCueMesh(game, D) {
        const G = PQ_GAME[game] || PQ_GAME.pool, L = G[0], rows = [], r = s => pqDia(G, s) / 2 * D;
        for (let i = 0; i <= 4; i++) { const t = i * Math.PI / 8; rows.push([-0.05 / L * Math.cos(t), r(0) * Math.sin(t), -Math.cos(t), Math.sin(t)]); }
        for (let i = 1; i <= 24; i++) { const s = i / 24 * 0.985; rows.push([s, r(s), -(pqDia(G, s + 0.01) - pqDia(G, s - 0.01)) / 0.04 / L, 1]); }
        for (let i = 0; i <= 4; i++) { const t = i * Math.PI / 8; rows.push([1 + 0.12 / L * Math.sin(t) - 0.12 / L, r(1) * Math.cos(t), Math.sin(t), Math.cos(t)]); }
        const out = [];
        pglGrid(out, rows.map(q => Array.from({ length: 33 }, (_, i) => [[q[0], q[1], (i / 32 - 0.5) * 2 * Math.PI], [q[2], q[3], 0]])), 0);
        return out;
    }

    // ── Textures, painted once ────────────────────────────────────────
    // The cue unrolled: x tip to butt, y round the rod (its top in the middle). kinds: material flags instead of colours.
    function pglCueMap(cue, game, mk, W, H, kinds) {
        const G = PQ_GAME[game] || PQ_GAME.pool, mm = G[0] * G[3], kx = W / mm, cv = mk(W, H), c = cv.getContext('2d'), ky = s => H / (Math.PI * pqDia(G, s) * G[3]);
        const glint = p => !!cue.sheen && cue.sheen.on.split(' ').indexOf(p) >= 0;
        const paint = (key, s, part) => {
            const m = PQ_MATS[key] || [key], t = m[5] ? m[5].t : '';
            if (kinds) return t === 'mirror' || t === 'brushed' || /^(brass|silver)/.test(key) ? (glint(part) ? '#FF0080' : '#FF0000') : t === 'neon' ? '#00FF00' : /linen|pebble|lizard|stitched/.test(t) || /^(tip|rubber)/.test(key) ? '#0000FF' : glint(part) ? '#000080' : '#000000';
            if (t === 'neon') return m[5].c;
            if (!t || t === 'mirror' || typeof DOMMatrix !== 'function') return m[0];
            const tile = pqTile(key, m, 8, mk), pat = c.createPattern(tile.cv, 'repeat');
            pat.setTransform(new DOMMatrix([kx * tile.sx, 0, 0, ky(s) * tile.sy, 0, 0]));
            return pat;
        };
        const band = (a, b, key, part) => { c.fillStyle = paint(key, (a + b) / 2, part); c.fillRect(a * W, 0, (b - a) * W + 0.5, H); };
        // Shapes repeat a turn either side, so those over the seam meet.
        const shape = (pts, style) => { c.fillStyle = style; [-H, 0, H].forEach(o => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1] + o) : c.moveTo(p[0], p[1] + o))); c.closePath(); c.fill(); }); };
        const inlay = (N, s, th, hw, part) => {
            const x = s * W, y = (th + 0.5) * H, a = N.size / 2 * kx, b = hw * ky(s), n = N.shape === 'diamond' ? 4 : 16;
            shape(N.shape === 'window' ? [[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b]] : Array.from({ length: n }, (_, i) => [x + a * Math.cos(i / n * 2 * Math.PI), y + b * Math.sin(i / n * 2 * Math.PI)]), paint(N.mat, s, part));
        };
        const turn = d => { const t = d / 360; return t - Math.round(t); };
        (cue.sections || []).forEach(x => band(x[0] / 100, x[1] / 100, x[2], x[3]));
        (cue.rings || []).forEach(x => band(x[0] / 100 - x[1] / 2 / mm, x[0] / 100 + x[1] / 2 / mm, x[2], 'rings'));
        (cue.points || []).forEach(P => {
            const aS = P.apex / 100, bS = P.base / 100;
            for (let i = 0; i < P.n; i++) {
                const th = turn(P.rot + i * 360 / P.n), y = (th + 0.5) * H;
                let e = P.veneers.reduce((t, v) => t + v[1], 0);
                P.veneers.map(v => { const l = [v[0], e]; e -= v[1]; return l; }).concat([[P.core, 0]]).forEach(([col, w]) => {
                    const hw = (Math.PI * pqDia(G, bS) / 2 * G[3] / P.n * P.w + w) * ky(bS);
                    shape([[(aS - w * 4 / mm) * W, y], [bS * W, y - hw], [bS * W, y + hw]], paint(col, (aS + bS) / 2, 'points'));
                });
                if (P.inlay) inlay(P.inlay, bS - (bS - aS) * P.inlay.at, th, P.inlay.size * (P.inlay.shape === 'window' ? 0.2 : 0.3), 'windows');
            }
        });
        (cue.inlays || []).forEach(N => { for (let i = 0; i < N.n; i++) inlay(N, N.at / 100, turn(N.rot + i * 360 / N.n), N.size * (N.shape === 'diamond' ? 0.35 : N.shape === 'window' ? 0.2 : 0.5), 'inlays'); });
        return cv;
    }
    // Cushion shade on the cloth: the cushions from above, blurred.
    function pglShadeMap(cfg, table, mk) {
        const IX = cfg.halfLength + cfg.cushionWidth, IY = cfg.halfWidth + cfg.cushionWidth, W = 1024, k = W / (2 * IX), H = Math.round(2 * IY * k), cv = mk(W, H), c = cv.getContext('2d');
        c.fillStyle = '#FFF'; c.fillRect(0, 0, W, H);
        [[17, 0.75], [4, 0.6]].forEach(([b, a]) => {
            c.save(); c.filter = 'blur(' + b * k + 'px)'; c.globalAlpha = a; c.fillStyle = c.strokeStyle = '#000'; c.lineWidth = 60 * k;
            c.beginPath(); pgCushions(cfg, table).forEach(q => pgTrace(c, q.top.map(p => [(p[0] + IX) * k, (p[1] + IY) * k]))); c.fill();
            c.strokeRect(-30 * k, -30 * k, W + 60 * k, H + 60 * k); c.restore();
        });
        return cv;
    }
    function pglNumbers(mk, font) {
        const cv = mk(1024, 1024), c = cv.getContext('2d');
        c.fillStyle = '#FFF'; c.fillRect(0, 0, 1024, 1024); c.fillStyle = '#000';
        c.font = '700 150px ' + font; c.textAlign = 'center'; c.textBaseline = 'middle';
        for (let i = 1; i < 16; i++) { const x = i % 4 * 256 + 128, y = (i >> 2) * 256 + 128; c.fillText(String(i), x, y + 6); if (i === 6 || i === 9) c.fillRect(x - 38, y + 68, 76, 11); }
        return cv;
    }

    // ── The renderer ──────────────────────────────────────────────────
    const pglCreate = canvas => pglOpen(canvas, pglInit);
    const PGL_UNITS = ['tWall', 'tSign', 'tAO', 'tNoise', 'tGrain', 'tNum', 'tC', 'tK', 'tFloor'];
    function pglInit(G) {
        const gl = G.gl;
        pglPrograms(G, PGL_SRC, PGL_FRAG, 16 + 14 * 4 + 6 * 4 + PGL_BALLS * 8, PGL_UNITS, ['a', 'b', 'e1', 'e2', 'band', 's0', 's1', 's2']);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texStorage2D(gl.TEXTURE_2D, 13, gl.SRGB8_ALPHA8, 4096, 512);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        G.hung = 0; G.pub = null;
        G.inst = gl.createBuffer(); G.axes = new Float32Array(PGL_BALLS * 6);
        pglMesh(G, 'quad', pglQuad(1, 1));
        pglMesh(G, 'ball', pglSphere(56, 28), true);
    }
    // The pub, a piece a frame while the programs link: four walls, the floor, then its bulbs and what stands in it.
    const PGL_PUB = 6;
    function pglHang(G, mk) {
        const gl = G.gl, n = G.hung++, piece = (G.pub = G.pub || pglPub(mk)).next().value;
        gl.activeTexture(gl.TEXTURE0);
        if (n < 4) { gl.texSubImage2D(gl.TEXTURE_2D, 0, n * 1024, 0, gl.RGBA, gl.UNSIGNED_BYTE, piece); if (n === 3) gl.generateMipmap(gl.TEXTURE_2D); }
        else if (n === 4) pglTex(G, 'tFloor', 1, () => piece, true);
        else { pglMesh(G, 'bulb', piece.reduce((a, [x, y, z, r, ink]) => a.concat([x, y, z], pglRgb(ink).map(v => Math.pow(v, 1 / 2.2)), r), [])); pglMesh(G, 'prop', pglProps()); G.pub = null; }
    }
    // Draws pgRender's scene. true: drawn; false: not yet (still linking); null: cannot, the 2D painter takes over.
    // rod: pgCueRod's, or null. shown: [{ b, p }], each ball and where it is.
    function pglDraw(G, scene, rod, shown) {
        if (!G || G.lost || G.bad) return null;
        const ready = pglReady(G) && G.hung === PGL_PUB;
        if (!G.bad && G.hung < PGL_PUB) try { pglHang(G, scene.makeCanvas); } catch (e) { G.bad = true; console.warn('Pool pub:', e); }
        if (!ready) return G.bad || performance.now() - G.since > 6000 ? null : false;
        const gl = G.gl, view = scene.view, w = scene.world, cfg = w.cfg, table = w.table, game = cfg.game || 'pool', mk = scene.makeCanvas, D = G.data, ortho = view.ortho;
        const [cw, ch, timed] = pglFit(G, view.W, view.H, scene.dpr || 1, scene.late);
        // Textures and meshes, when what they show changes.
        const font = (scene.theme && scene.theme.font) || PG_THEME.font, img = pgSignImage(), cue = scene.cue || PQ_SET[0];
        pglTex(G, 'tNoise', 1, () => pglNoise(mk)); pglTex(G, 'tGrain', 1, () => pgGrainTile(mk));
        // The numbers again once a web font has arrived.
        const fontIn = G.key.tNum === font + true || typeof document === 'undefined' || !document.fonts || document.fonts.check('700 20px ' + font);
        pglTex(G, 'tNum', font + fontIn, () => pglNumbers(mk, font));
        if (img) pglTex(G, 'tSign', 1, () => img, true, true);
        const IX = cfg.halfLength + cfg.cushionWidth, IY = cfg.halfWidth + cfg.cushionWidth;
        if (G.key.mesh !== game) {
            G.key.mesh = game;
            pglMesh(G, 'table', pglTableMesh(cfg, table)); pglMesh(G, 'cue', pglCueMesh(game, 2 * cfg.ballR)); pglMesh(G, 'bed', pglQuad(IX, IY));
        }
        pglTex(G, 'tAO', game, () => pglShadeMap(cfg, table, mk), false, true);
        if (rod) { pglTex(G, 'tC', cue.id + game, () => pglCueMap(cue, game, mk, 4096, 256, false), true); pglTex(G, 'tK', cue.id + game, () => pglCueMap(cue, game, mk, 1024, 64, true)); }

        // The frame block, in PGL_HEAD's order.
        const F = view.pose.F, r = view.right, u = view.upv, f = view.fwd, e = view.eye || [0, 0, 1000], dot = a => pcDot(a, e), n = 2, z = 9000;
        if (ortho) { const s = view.pose.s; D.set([2 * s / view.W, 0, 0, 0, 0, 2 * s / view.H, 0, 0, 0, 0, -0.001, 0, 0, 0, 0, 1]); }
        else {
            const a = 2 * F / view.W, b = 2 * F / view.H, c = (z + n) / (z - n), d = -2 * z * n / (z - n);
            for (let i = 0; i < 3; i++) D.set([r[i] * a, u[i] * b, f[i] * c, f[i]], i * 4);
            D.set([-dot(r) * a, -dot(u) * b, -dot(f) * c + d, -dot(f)], 12);
        }
        const mat = scene.felt && typeof scene.felt === 'object' ? scene.felt : PG_FELTS[scene.felt] || PG_FELTS.green, cap = pglRgb((PG_POCKET_CAP[game] || PG_POCKET_CAP.pool).cap);
        const hole = q => { const L = q.kind === 'corner' ? Math.max(0, (IX - Math.abs(q.x)) * Math.abs(q.u[0]) + (IY - Math.abs(q.y)) * Math.abs(q.u[1])) : Math.max(0, IY - Math.abs(q.y)); return [Math.abs(q.x), Math.abs(q.y), Math.abs(q.x) + Math.abs(q.u[0]) * L, Math.abs(q.y) + Math.abs(q.u[1]) * L]; };
        const pc = table.pockets.find(q => q.kind === 'corner'), ps = table.pockets.find(q => q.kind !== 'corner'), marks = pgMarks(table), spots = (marks.spots || []).slice(0, 6), nb = Math.min(PGL_BALLS, shown.length);
        const put = [e.concat(ortho ? 1 : 0), r.concat(cw), u.concat(ch), f.concat((F || 1) * cw / view.W), [cfg.halfLength, cfg.halfWidth, IX, IY], [cfg.halfLength + cfg.railWidth, cfg.halfWidth + cfg.railWidth, pgRailZ(cfg), cfg.ballR],
            hole(pc), hole(ps), [pc.r, ps.r, pgNoseZ(cfg), nb], pglRgb(mat.felt[0]).concat(ortho ? 0 : 0.42), pglRgb(mat.felt[2]).concat(img ? 1 : 0), pglRgb((PG_WOOD[game] || PG_WOOD.pool).near[2]).concat(1), cap.concat(game === 'snooker' ? 1 : 0),
            [marks.baulkX || 0, marks.dR || 0, marks.baulkX !== undefined ? 1 : 0, spots.length]];
        put.forEach((v, i) => D.set(v, 16 + i * 4));
        spots.forEach((s, i) => D.set([s.x, s.y, s.r, 0], 72 + i * 4));
        for (let i = 0; i < nb; i++) {
            const { b, p } = shown[i], look = pgBallLook(game, b.id), M = pgPrint(b.id), q = b.q || [1, 0, 0, 0];
            D.set([p[0], p[1], p[2], look.stripe ? 2 : look.number ? 1 : 0], 96 + i * 4);
            D.set((look.cue ? [0.88, 0.85, 0.77] : pglRgb(look.colour)).concat(b.id), 96 + (PGL_BALLS + i) * 4);
            G.axes.set(pgQuatApply(q, M[0]), i * 6); G.axes.set(pgQuatApply(q, M[2]), i * 6 + 3);
        }
        gl.bindBuffer(gl.UNIFORM_BUFFER, G.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, D);
        gl.bindBuffer(gl.ARRAY_BUFFER, G.inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, G.axes);

        // The passes. Alpha is the clear's (3D) or the table's own outline (2D); nothing else writes it.
        const use = (p, m) => { gl.useProgram(G.prog[p].p); gl.bindVertexArray(G.mesh[m].vao); return G.prog[p].u; }, tris = (m, c) => (c === undefined ? gl.drawArrays(gl.TRIANGLES, 0, G.mesh[m].n) : gl.drawArraysInstanced(gl.TRIANGLES, 0, G.mesh[m].n, c));
        gl.viewport(0, 0, cw, ch);
        gl.colorMask(true, true, true, true); gl.depthMask(true); gl.clearColor(0, 0, 0, ortho ? 0 : 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
        if (ortho) { use('back', 'quad'); tris('quad'); }
        gl.colorMask(true, true, true, false);
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        use('bed', 'bed'); tris('bed');
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
        use('shade', 'quad'); tris('quad', nb);
        const rad = s => pqDia(PQ_GAME[game] || PQ_GAME.pool, s) * cfg.ballR, ends = rod && [rod(0).concat(rad(0)), rod(1).concat(rad(0.98))];
        if (rod) { const c = use('cueShade', 'quad'); gl.uniform4fv(c.a, ends[0]); gl.uniform4fv(c.b, ends[1]); tris('quad'); }
        gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        use('table', 'table'); tris('table');
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        use('ball', 'ball'); tris('ball', nb);
        if (rod) {
            const c = use('cue', 'cue'), ax = pcNorm(pcSub(ends[1], ends[0])), side = pcNorm(pcCross(ax, [0, 0, 1])), SH = cue.sheen, band = pqBand(cue, scene.cueT);
            gl.uniform4fv(c.a, ends[0]); gl.uniform4fv(c.b, ends[1]); gl.uniform3fv(c.e1, pcCross(side, ax)); gl.uniform3fv(c.e2, side);
            gl.uniform4fv(c.band, band ? [band[0], band[1], cue.rarity === 'legendary' ? 1.1 : 0.8, 0] : [0, 0, 0, 0]);
            if (SH) [SH.c[0], SH.c[1], SH.c[2] || SH.c[1]].forEach((h, i) => gl.uniform3fv(c['s' + i], pglRgb(h)));
            tris('cue');
        }
        if (!ortho) {
            use('prop', 'prop'); tris('prop');
            use('room', 'quad'); tris('quad');
            gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); use('bulb', 'bulb'); gl.drawArrays(gl.POINTS, 0, G.mesh.bulb.n);
        }
        gl.bindVertexArray(null);
        if (timed) gl.endQuery(G.timer.TIME_ELAPSED_EXT);
        return true;
    }

    // ═══════════════════════════════════════════════════════════════════
    // GAME SOUND — struck, rolled and echoed, not beeped (pool, snooker, the shooting range)
    // ═══════════════════════════════════════════════════════════════════
    // Nothing is a recording. A hit is worked out as it lands, from how hard it was: the push while the two things touch, what
    // that sets ringing (the table, the rail, the cue), then the room's echo; so no two are alike. No files, no permission.
    //   sndPlay     a sound by name, how hard (0–1), and where: { pan -1–1, far 0–1, at ms from now }
    //   sndRoll     the balls rolling on the cloth, steered every frame
    //   sndScene    the room: its echo, and the band playing in it, looped and quiet
    // Level, Off and hidden tabs are the host's (sfxCtx, sfxS.out).
    const sndS = { ac: null, lim: null, wet: null, live: [], scene: '', loops: {}, loop: null, roll: null };
    // Rooms: size in metres, how long the echo takes to die (s, its low and its high end), how much of it is heard.
    const SND_ROOMS = { pub: { size: [7, 7.8, 2.9], low: 0.62, high: 0.28, wet: 0.5 }, range: { size: [11, 30, 5], low: 1.5, high: 0.7, wet: 0.8 } };
    const sndVary = a => 1 + (Math.random() * 2 - 1) * a;

    // ── The desk ──────────────────────────────────────────────────────
    // Every voice goes to a soft ceiling (a break is loud), and by its distance to the room's echo. Not a compressor: the
    // browser's flattens a click to a sixth.
    function sndDesk() {
        const ac = typeof sfxCtx === 'function' ? sfxCtx() : null;
        if (!ac) return null;
        if (sndS.ac !== ac) {
            const lim = ac.createGain(), top = ac.createWaveShaper(), wet = ac.createConvolver();
            lim.gain.value = 0.5; top.curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = i / 256 - 2, a = Math.abs(x); return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38)); });
            lim.connect(top); top.connect(sfxS.out); wet.connect(lim);
            Object.assign(sndS, { ac, lim, top, wet, live: [], kept: {}, loop: null, roll: null });
            sndRoom(sndS.scene || 'pub');
        } else if (sndS.scene && sndS.room !== SND_ROOMS[sndS.scene]) sndRoom(sndS.scene);
        return ac;
    }
    function sndRoom(name) {
        const ac = sndS.ac, R = SND_ROOMS[name], r = ac.sampleRate, n = Math.ceil(R.low * 1.1 * r), b = ac.createBuffer(2, n, r);
        for (let ch = 0; ch < 2; ch++) {
            const o = b.getChannelData(ch);
            // The first bounces, off each pair of walls, the floor and the ceiling; then a wash that loses its top as it fades.
            R.size.forEach((d, i) => [0.41, 0.59].forEach((at, j) => { const m = 2 * d * at; o[Math.round((m / 343 + (ch ^ j) * 0.0004) * r)] += (j ? -0.5 : 0.5) / (1 + 0.3 * m); }));
            for (let i = Math.round(0.005 * r), lp = 0; i < n; i++) {
                const t = i / r;
                lp += (Math.random() * 2 - 1 - lp) * (0.1 + 0.55 * Math.exp(-6.9 * t / R.high));
                o[i] += lp * 0.3 * Math.exp(-6.9 * t / R.low) * Math.min(1, t / 0.015);
            }
        }
        sndS.wet.buffer = b; sndS.room = R;
    }
    // One sound: samples (or [left, right]), its loudness, where it is. At most 32 at once; the quiet ones give way.
    function sndVoice(data, vol, w) {
        const ac = sndDesk(), now = ac && ac.currentTime;
        if (!ac || vol < 0.002) return;
        sndS.live = sndS.live.filter(t => t > now);
        // Before the first click the browser holds sound back: a few may wait, not a whole game.
        if (sndS.live.length > (ac.state === 'suspended' ? 3 : 31) || (sndS.live.length > 18 && vol < 0.08)) return;
        const two = Array.isArray(data) ? data : [data], b = ac.createBuffer(two.length, two[0].length, ac.sampleRate), far = Math.max(0, Math.min(1, w.far || 0));
        two.forEach((d, i) => b.copyToChannel(d, i));
        const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(), e = ac.createGain(), at = now + Math.max(0, w.at || 0) / 1000;
        s.buffer = b; g.gain.value = vol * (1 - 0.55 * far); if (p.pan) p.pan.value = Math.max(-1, Math.min(1, w.pan || 0)); e.gain.value = sndS.room.wet * (w.wet === undefined ? 0.5 : w.wet) * (0.6 + 0.9 * far);
        s.connect(g); g.connect(p); p.connect(sndS.lim); p.connect(e); e.connect(sndS.wet);
        s.start(at); sndS.live.push(at + b.duration);
    }

    // ── What sound is made of (t, ms: milliseconds) ───────────────────
    const sndNew = ms => new Float32Array(Math.ceil(ms / 1000 * sndS.ac.sampleRate));
    // What a push sends out: one swing, as long as the two things touch.
    function sndPush(o, ms, a, t) { const r = sndS.ac.sampleRate / 1000, n = Math.max(3, ms * r), i0 = Math.round((t || 0) * r); for (let i = 0; i < n && i0 + i < o.length; i++) o[i0 + i] += a * Math.sin(6.2832 * i / n); }
    // A ring: Hz, the ms it takes to die, how loud.
    function sndRing(o, f, ms, a, t) {
        const r = sndS.ac.sampleRate, k = Math.exp(-6.9 / (ms / 1000 * r)), w = 6.2832 * f / r, c = 2 * k * Math.cos(w), d = k * k;
        // Each sample from the two before it: a dying sine without a sine a sample.
        for (let i = Math.round((t || 0) / 1000 * r), e = a, x = 0, p = -a * Math.sin(w) / k; i < o.length && e > 2e-5; i++, e *= k) { o[i] += x; const q = c * x - d * p; p = x; x = q; }
    }
    const sndRings = (o, list, a, t, p) => list.forEach(([f, ms, v]) => sndRing(o, f * (p || 1) * sndVary(0.015), ms * sndVary(0.12), v * a, t));
    // Noise between two pitches: dying away (a scrape's burst), or swelling and falling (`rub`).
    function sndHiss(o, lo, hi, ms, a, t, rub) {
        const r = sndS.ac.sampleRate, n = ms / 1000 * r, i0 = Math.round((t || 0) / 1000 * r), kl = 1 - Math.exp(-6.2832 * hi / r), kh = 1 - Math.exp(-6.2832 * lo / r);
        for (let i = 0, x = 0, y = 0, z = 0; i < n && i0 + i < o.length; i++) {
            x += (Math.random() * 2 - 1 - x) * kl; y += (x - y) * kl; z += (y - z) * kh;
            o[i0 + i] += (y - z) * a * (rub ? Math.pow(Math.max(0, Math.sin(3.1416 * i / n)), 1.5) : Math.exp(-5 * i / n));
        }
    }
    function sndMix(o, d, a, t) { const i0 = Math.round((t || 0) / 1000 * sndS.ac.sampleRate); for (let i = 0; i < d.length && i0 + i < o.length; i++) o[i0 + i] += d[i] * a; }

    // ── The sounds: (how hard, pitch) → samples ───────────────────────
    const SND_MAKE = {
        // Two balls. They touch for a quarter of a millisecond, less the harder they meet (Hertz); both send the click out, and it
        // comes back off the slate, then the rails.
        clack(k, p) {
            const o = sndNew(80), T = Math.min(0.8, 0.26 / p * Math.pow(k, -0.4));
            [[0.3, 1], [0.52, -0.6], [0.47, 0.5], [0.68, -0.34], [1.25, 0.24], [2, -0.18], [3.2, 0.13], [5.4, -0.09], [8.6, 0.06]].forEach(([t, a]) => sndPush(o, T, a * sndVary(0.2), t * sndVary(0.08)));
            sndRings(o, [[5900, 5.5, 0.15], [8400, 3.6, 0.09]], Math.pow(k, 0.3), 0.3, p); sndRings(o, [[176, 70, 0.06], [415, 40, 0.05], [910, 22, 0.045]], 1, 0.4);
            return o;
        },
        // The cue: a soft tip pushes for over a millisecond, and the shaft answers.
        strike(k, p) {
            const o = sndNew(150);
            sndPush(o, 1.45 / p * Math.pow(k, -0.12), 0.95, 0.3); sndPush(o, 0.42, 0.34 * k, 0.6);
            sndRings(o, [[228, 85, 0.2], [545, 60, 0.27], [1130, 40, 0.25], [1950, 25, 0.16], [3200, 14, 0.1]], 1, 0.3, p);
            sndHiss(o, 2500, 9000, 3, 0.4 * k + 0.05, 0.2); sndHiss(o, 200, 1000, 80, 0.05, 4);
            return o;
        },
        // Rubber, and the wood behind it.
        cushion(k) { const o = sndNew(190); sndPush(o, 6.2 * Math.pow(k, -0.08), 0.85, 0); sndRings(o, [[94, 120, 0.26], [143, 95, 0.32], [238, 66, 0.3], [402, 42, 0.2], [760, 18, 0.08]], 1, 0); sndHiss(o, 500, 2800, 24, 0.22 * k, 0.5); return o; },
        // In the jaws: off one side, then the other.
        jaw(k) {
            const o = sndNew(260);
            [0, 44 * sndVary(0.2), 92 * sndVary(0.2)].forEach((t, i) => { const a = [1, 0.62, 0.36][i]; sndPush(o, 1.7, 0.8 * a, t); sndRings(o, [[305, 60, 0.3], [700, 30, 0.26], [1500, 14, 0.15]], a, t, 1 + 0.04 * i); sndHiss(o, 900, 5000, 5, 0.3 * k * a, t); });
            return o;
        },
        // Down: onto the leather, a bounce, then along the return under the table to the balls already there. Snooker's hangs in a net.
        pocket(k, p) {
            const net = p > 1, o = sndNew(net ? 700 : 1250), end = net ? 330 : 860 * sndVary(0.15);
            [[62, 1], [148 * sndVary(0.1), 0.4]].forEach(([t, a]) => { sndPush(o, net ? 9 : 5, 0.8 * a, t); sndRings(o, net ? [[88, 130, 0.4], [170, 80, 0.3], [420, 30, 0.08]] : [[116, 130, 0.5], [204, 95, 0.4], [342, 60, 0.26], [610, 30, 0.12]], a, t); sndHiss(o, 200, 1400, 60, 0.35 * a, t); });
            sndHiss(o, 60, net ? 300 : 340, end - 190, 0.42, 190, true);
            if (!net) for (let t = 230; t < end - 40; t += 62 * sndVary(0.3)) sndRings(o, [[150, 40, 0.07], [310, 22, 0.05]], sndVary(0.5), t);
            const c = SND_MAKE.clack(0.12, p); sndMix(o, c, 0.4, end); sndRings(o, [[160, 80, 0.1], [370, 45, 0.06]], 1, end);
            return o;
        },
        // Chalk on the tip; a ball put down on the cloth; the balls gathered in the triangle.
        chalk() { const o = sndNew(620); [0, 190, 360].forEach((t, i) => sndHiss(o, 2300 + 300 * i, 7500, 130 * sndVary(0.15), 0.5, t * sndVary(0.06), true)); return o; },
        place(k, p) { const o = sndNew(140); sndPush(o, 7, 0.5, 0); sndRings(o, [[128, 90, 0.4], [250, 50, 0.2], [900, 12, 0.05]], 1, 0, p); return o; },
        rack(k, p) {
            const o = sndNew(1000);
            sndHiss(o, 150, 700, 430, 0.2, 0, true); sndHiss(o, 150, 600, 260, 0.2, 520, true);
            for (let i = 0; i < 15; i++) sndMix(o, SND_MAKE.clack(0.03 + 0.1 * Math.random(), p), 0.16 + 0.2 * Math.random(), i < 9 ? 60 + 400 * Math.random() : 690 + 45 * Math.random());
            sndRings(o, [[120, 110, 0.12], [260, 60, 0.08]], 1, 720);
            return o;
        },
        // The house: a double knock for a foul, a wooden tick for the clock, a soft rising chord for a win.
        foul() { const o = sndNew(420); [0, 150].forEach((t, i) => { sndPush(o, 2.6, 0.5, t); sndRings(o, [[196, 150, 0.5], [392, 80, 0.22], [640, 40, 0.12]], 1, t, i ? 0.84 : 1); }); return o; },
        clock(k) { const o = sndNew(90); sndPush(o, 0.32, 0.6, 0); sndRings(o, [[2300, 18, 0.4], [1460, 28, 0.32], [690, 40, 0.16]], 1, 0, k >= 1 ? 1.18 : 1); return o; },
        win: () => sndChord([220, 277.2, 329.6], 1900), century: () => sndChord([220, 277.2, 329.6, 440], 2300), champion: () => sndChord([220, 277.2, 329.6, 440, 554.4, 659.3], 3000),
        lose() { const o = sndNew(1900); [[0, 220], [340, 185]].forEach(([t, f]) => sndRings(o, [[f, 1300, 0.4], [2 * f, 700, 0.12], [3.01 * f, 380, 0.05]], 1, t)); return o; }
    };
    // A win: the notes one after another, let ring together. Hz, and the ms the last one takes to die.
    function sndChord(notes, ms) {
        const o = sndNew(ms + 130 * notes.length);
        notes.forEach((f, i) => [[1, 1, 0.3], [2, 0.5, 0.08], [3, 0.28, 0.03]].forEach(([n, len, a]) => sndRing(o, f * n, ms * len, a, 130 * i)));
        return o;
    }
    // How loud each is at its hardest, and how much of the room it wakes.
    const SND_LEVEL = { clack: [0.95, 0.55], strike: [0.62, 0.45], cushion: [0.36, 0.5], jaw: [0.46, 0.55], pocket: [0.55, 0.5], chalk: [0.14, 0.4], place: [0.22, 0.4], rack: [0.4, 0.5], foul: [0.3, 0.6], clock: [0.16, 0.5], win: [0.2, 0.9], century: [0.2, 0.9], champion: [0.2, 1], lose: [0.16, 0.9] };
    const SND_HITS = ['clack', 'strike', 'cushion', 'jaw'];
    // Those that come many a second are made this many times, then taken in turn.
    const SND_KEEP = {};
    function sndTake(name, k, p) {
        const n = SND_KEEP[name]; if (!n) return SND_MAKE[name](k, p);
        const a = sndS.kept[name + k] || (sndS.kept[name + k] = []); if (a.length < n) a.push(SND_MAKE[name](k, p)); else a.unshift(a.pop());
        return a[a.length < n ? a.length - 1 : 0];
    }
    // Answers whether it knows the sound; the host's own bank plays the rest.
    function sndPlay(name, k, game, w) {
        if (!SND_MAKE[name] || !SND_LEVEL[name]) return false;
        if (!sndDesk()) return true;
        k = Math.max(0.02, Math.min(1, k === undefined ? 1 : k));
        const [vol, wet] = SND_LEVEL[name];
        sndVoice(sndTake(name, k, game === 'snooker' ? 1.1 : 1), vol * (SND_HITS.indexOf(name) >= 0 ? Math.pow(k, 1.15) : 1), Object.assign({ wet }, w));
        if (sndS.scene && !sndS.loop) sndTune();
        return true;
    }

    // ── What goes on: rolling, and the room ───────────────────────────
    // v: how much is rolling, 0–1; call it every frame, 0 when all is still.
    function sndRoll(v) {
        if (!sndS.roll && !(v > 0.01)) return;
        const ac = sndDesk(); if (!ac) { if (sndS.roll) { try { sndS.roll.s.stop(); } catch (_) {} sndS.roll = null; } return; }
        if (!sndS.roll) {
            const o = sndNew(3000), b = ac.createBuffer(1, o.length, ac.sampleRate), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
            sndHiss(o, 45, 900, 6000, 1, 0); const n = o.length, e = Math.round(0.2 * ac.sampleRate), base = i => Math.exp(5 * i / (2 * n));
            for (let i = 0; i < n; i++) o[i] *= base(i); for (let i = 0; i < e; i++) o[i] = o[i] * i / e + o[n - e + i] * (1 - i / e);
            b.copyToChannel(o.subarray(0, n - e), 0); s.buffer = b; s.loop = true; s.loopEnd = (n - e) / ac.sampleRate; f.type = 'lowpass'; g.gain.value = 0;
            s.connect(f); f.connect(g); g.connect(sndS.lim); s.start(); sndS.roll = { f, g, s };
        }
        v = Math.min(1, v); sndS.roll.g.gain.setTargetAtTime(0.34 * Math.pow(v, 1.3), ac.currentTime, 0.05); sndS.roll.f.frequency.setTargetAtTime(110 + 520 * v, ac.currentTime, 0.05);
    }
    // name: the room the game is in, '' to leave it.
    function sndScene(name) {
        const S = sndS;
        if (name && !S.onHide && typeof document === 'object') document.addEventListener('visibilitychange', S.onHide = () => { if (!S.ac) return; if (document.hidden) S.ac.suspend(); else if (S.scene) S.ac.resume(); });
        S.scene = name;
        if (!name) sndRoll(0);
        sndTune();
    }
    // The room's loop on or off, as the scene and ⚙️ (Game Sounds, Room Sounds) have it. Made once, off the page's thread; it fades in and out.
    function sndTune() {
        const S = sndS, name = S.scene, on = !!name && !!SND_LOOPS[name] && typeof OfflineAudioContext === 'function' && userPreferences.gameAmbience !== 'off' && !!sndDesk();
        if (S.loop && (!on || S.loop.name !== name)) { const { g, s } = S.loop, t = S.ac.currentTime; g.gain.setTargetAtTime(0, t, 0.25); try { s.stop(t + 1.5); } catch (_) {} S.loop = null; }
        if (!on || S.loop || S.making === name) return;
        S.making = name;
        Promise.resolve(S.loops[name] || SND_LOOPS[name]()).then(b => {
            S.loops[name] = b; S.making = '';
            if (S.scene !== name || S.loop || userPreferences.gameAmbience === 'off' || !sndDesk()) return;
            const ac = S.ac, s = ac.createBufferSource(), g = ac.createGain();
            s.buffer = b; s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(1, ac.currentTime, 1.2); s.connect(g); g.connect(S.lim); s.start(); S.loop = { s, g, name };
        }).catch(() => { S.making = ''; });
    }
    // The game goes: its voices stop, and nothing here stays hooked to the page or to the widget's sound.
    function sndShut() {
        const S = sndS;
        S.scene = ''; if (S.onHide) document.removeEventListener('visibilitychange', S.onHide);
        [S.loop, S.roll].forEach(l => { if (l) try { l.s.stop(); } catch (_) {} }); [S.lim, S.top, S.wet].forEach(n => { if (n) n.disconnect(); });
        Object.assign(S, { ac: null, lim: null, top: null, wet: null, live: [], kept: {}, loops: {}, loop: null, roll: null, onHide: null });
    }
    const SND_LOOPS = { pub: sndPub };
    // A bench to record a loop on, off the page's thread. node: a node wired on, its settings made; note: a tone that swells and
    // dies, anything past the end coming round to the start, so the loop has no seam.
    function sndStage(secs, seed, level) {
        const rate = 22050, ac = new OfflineAudioContext(2, secs * rate, rate), rnd = ppRandom(seed), out = ac.createGain(); out.gain.value = level; out.connect(ac.destination);
        const node = (type, set, to) => { const n = ac[type](); Object.keys(set).forEach(k => { if (n[k] instanceof AudioParam) n[k].value = set[k]; else n[k] = set[k]; }); n.connect(to); return n; };
        const note = (type, f, t, len, a, to, f2) => { t %= secs; const g = node('createGain', { gain: 0 }, to), o = node('createOscillator', { type, frequency: f }, g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + len); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + len); o.start(t); o.stop(t + len + 0.02); };
        return { ac, secs, rate, rnd, out, node, note };
    }
    // The pub, 32 s: a trio on the stage playing a slow blues, and nobody talking over it.
    async function sndPub() {
        const { ac, rate, rnd, out, node, note } = sndStage(32, 21, 0.3), beat = 60 / 90, echo = ac.createConvolver(), dry = node('createGain', { gain: 0.5 }, out), low = node('createBiquadFilter', { type: 'lowpass', frequency: 2100 }, dry);
        const ir = ac.createBuffer(2, rate * 0.7, rate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * Math.exp(-7 * i / d.length); }
        echo.buffer = ir; low.connect(echo); echo.connect(out);
        // Twelve bars in A, slow and swung: bass and brushes, an electric piano on the off-beats.
        const stage = node('createStereoPanner', { pan: -0.15 }, low), A = 55, bars = [0, 0, 0, 0, 5, 5, 0, 0, 7, 5, 0, 7], walk = [0, 4, 7, 9], hush = ac.createBuffer(1, rate, rate), h = hush.getChannelData(0); for (let i = 0; i < rate; i++) h[i] = rnd() * 2 - 1;
        for (const [bar, deg] of bars.entries()) { await new Promise(r => setTimeout(r, 5)); for (let q = 0; q < 4; q++) {
            const t = (bar * 4 + q) * beat, f = A * Math.pow(2, (deg + walk[bar % 2 ? 3 - q : q]) / 12);
            note('triangle', f, t, beat * 0.9, 0.42, stage); note('sine', f * 2, t, beat * 0.5, 0.08, stage);
            if (q % 2 === 0) note('sine', 105, t, 0.16, 0.5, stage, 44);
            [0, 0.667].forEach((off, i) => { const s = ac.createBufferSource(), e = node('createGain', { gain: 0 }, node('createBiquadFilter', { type: 'highpass', frequency: 1300 }, stage)), at = t + off * beat, len = q % 2 && !i ? 0.17 : 0.06; s.buffer = hush; s.connect(e); e.gain.setValueAtTime(q % 2 && !i ? 0.17 : 0.07, at); e.gain.exponentialRampToValueAtTime(0.001, at + len); s.start(at, rnd() * 0.7, len + 0.02); });
            if (q % 2 && rnd() < 0.85) [4, 10, 14].forEach(n => note('sine', A * 4 * Math.pow(2, (deg + n) / 12), t + 0.667 * beat, 0.9, 0.055, stage));
        } }
        return ac.startRendering();
    }

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — HUD (v2)
    // ═══════════════════════════════════════════════════════════════════
    // The panel around the table: player cards (group trackers, shot clock), the frame count,
    // the viewport's overlays, the frame-over dialog, and the footer or the seat hand-off.
    // Snooker adds a score and third line per card, the tracker row, the colour chips, the
    // choice after a foul and the concede question (phSnookerModel).
    //
    // Three layers, so the logic can be tested without a browser:
    //   phModel(game)      pure: game snapshot → view model (everything the HUD shows)
    //   phBuild(root, …)   DOM: builds the HUD once, compact or Max
    //   phRender(hud, vm)  DOM: applies a view model, touching only what changed
    // Colours come only from pool-theme.css (--pool-*); the canvas cannot read CSS, so
    // phThemeTokens() is the renderer's bridge.

    const PH_POCKETS = ['Top left', 'Top side', 'Top right', 'Bottom left', 'Bottom side', 'Bottom right'];
    const PH_SPINS = [
        { label: 'Center', x: 0, y: 0 },
        { label: 'Follow', x: 0, y: 0.45 },
        { label: 'Draw', x: 0, y: -0.55 },
        { label: 'Left', x: -0.45, y: 0 },
        { label: 'Right', x: 0.45, y: 0 },
    ];
    // The tip strikes anywhere inside the miscue ring, 0.6 R from centre (PP_DEFAULTS.maxTip).
    const PH_TIP_MAX = 0.6;
    const PH_TIP_DEAD = 0.05;        // closer to the centre than this reads as Center
    function phClampTip(x, y) {
        x = Number(x) || 0; y = Number(y) || 0;
        const m = Math.hypot(x, y);
        return m > PH_TIP_MAX ? { x: x * PH_TIP_MAX / m, y: y * PH_TIP_MAX / m } : { x, y };
    }
    // "Follow · Right" for the button; the popover's readout adds how much.
    function phSpinLabel(t) {
        const v = t.y > PH_TIP_DEAD ? 'Follow' : t.y < -PH_TIP_DEAD ? 'Draw' : '';
        const h = t.x > PH_TIP_DEAD ? 'Right' : t.x < -PH_TIP_DEAD ? 'Left' : '';
        return [v, h].filter(Boolean).join(' · ') || 'Center';
    }
    function phSpinReadout(t) {
        const pct = a => Math.round(Math.abs(a) / PH_TIP_MAX * 100) + '%';
        const parts = [];
        if (Math.abs(t.y) > PH_TIP_DEAD) parts.push((t.y > 0 ? 'Follow ' : 'Draw ') + pct(t.y));
        if (Math.abs(t.x) > PH_TIP_DEAD) parts.push((t.x > 0 ? 'Right ' : 'Left ') + pct(t.x));
        return parts.join(' · ') || 'Center ball';
    }
    // The Game mode sheet's difficulty list, in order.
    const PH_DIFFS = [
        { key: 'adaptive', name: 'Adaptive', desc: 'Matches your form, frame by frame' },
        { key: 'easy', name: 'Easy', desc: 'Takes simple pots · misses often' },
        { key: 'normal', name: 'Normal', desc: 'Solid potting · little position play' },
        { key: 'hard', name: 'Hard', desc: 'Plays position · rarely leaves a shot' },
        { key: 'pro', name: 'Pro', desc: 'Hardly misses · call every shot' },
    ];
    // Snooker's: the same tiers, snooker's words.
    const PH_SNK_DIFFS = [
        { key: 'adaptive', name: 'Adaptive', desc: 'Matches your form, frame by frame' },
        { key: 'easy', name: 'Easy', desc: 'Pots the simple ones · leaves chances' },
        { key: 'normal', name: 'Normal', desc: 'Builds small breaks · plays some safe' },
        { key: 'hard', name: 'Hard', desc: 'Position and safety · call the colours' },
        { key: 'pro', name: 'Pro', desc: 'Hardly misses · call every ball' },
    ];
    // Snooker's colours, by id (= value), for the tracker and the chips.
    const PH_SNK = [[2, 'yellow'], [3, 'green'], [4, 'brown'], [5, 'blue'], [6, 'pink'], [7, 'black']].map(([id, name]) => ({ id, name }));
    const phSnkName = id => { const c = PH_SNK.find(b => b.id === id); return c ? c.name : 'red'; };
    const phCap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const PH_SNK_SHORT = { 'YOUR CHOICE': 'CHOICE', 'BALL IN HAND': 'IN HAND', CHOOSING: 'CHOOSING' };
    const PH_CLOCK_HOT = 5;          // seconds left when the clock goes hot
    const PH_POWER_HOT = 85;         // % at which the gauge goes hot
    const PH_PEEK_RUN = 5;           // the Eye ring's segments: pots in a row without a peek that earn one
    // The ring round the Eye button: five arcs with gaps, and the "+1" that floats off it.
    const PH_EYE_RING = (() => {
        const p = a => (20 + 18 * Math.cos(a)).toFixed(2) + ' ' + (20 + 18 * Math.sin(a)).toFixed(2), D = Math.PI / 180, n = PH_PEEK_RUN;
        const seg = i => '<path class="ph-seg" d="M' + p((-90 + i * 360 / n + 6) * D) + ' A18 18 0 0 1 ' + p((-90 + (i + 1) * 360 / n - 6) * D) + '"></path>';
        return '<svg class="ph-eye-ring" viewBox="0 0 40 40" aria-hidden="true">' + Array.from({ length: n }, (_, i) => seg(i)).join('') + '</svg><span class="ph-eye-plus" aria-hidden="true">+1</span>';
    })();
    // The camera's lean stops (pool-camera.js PC_LEAN_AT): V cycles them, the rail's dots jump to them.
    const PH_LEAN_STOPS = [0, 45, 100], PH_LEAN_NAMES = ['Cue', 'Stand', 'High'];
    const phLeanStop = v => { let b = 0; PH_LEAN_STOPS.forEach((s, i) => { if (Math.abs(s - v) < Math.abs(PH_LEAN_STOPS[b] - v)) b = i; }); return b; };
    const PH_BIH_NOTE = { overlap: 'Overlaps a ball', kitchen: 'Behind the head string only', outside: 'Keep it on the felt', D: 'Inside the D only' };

    const phWins = (name) => (name === 'You' ? 'You win' : name + ' wins');


    // ── View model ────────────────────────────────────────────────────
    // game = {
    //   layout: 'compact' | 'max', mode: 'cpu' | 'pvp' | 'tour', game: 'pool' | 'snooker',
    //   names: { 1, 2 }, records: { 1, 2 }, frames: [a, b], trophies, title (Max header),
    //   frame (rules state), status (the shooter's position, poolRules().status), world,
    //   phase: 'aim' | 'strike' | 'moving' | 'bih' | 'over',
    //   camera: '3d' | '2d', lean, power, dragging, called,
    //   tip: { x, y },               the cue tip in R (follow +y, right +x); else
    //   spin,                        a PH_SPINS index
    //   spinOpen,                    the big spin picker is open
    //   clock: { left, total } | null, toast: prText(…) | null, fouled: seat | 0,
    //   handoff: seat | 0,           "Pass to …" while seats swap
    //   bih: { valid, reason, placed, sx, sy, sr } | null,
    //   canReplace,                  the placed cue ball may be picked up again
    //   cpuTurn,                     the CPU is at the table: its own hint, no human controls
    //   sheet: { open, mode, note, names: [{ value, placeholder }], rules: { call, guides } },   the Game mode sheet
    //   difficulty, diffs,           the picked difficulty; this game's list (PH_DIFFS)
    //   pots: { 1: [ids], 2: [ids] } each seat's potted balls, shown while the table is open
    //   tour: { kicker, title, frame } | null   header strip; the footer becomes Bracket / Pause / Max
    //   tourSheet: { saved, name }   the sheet's Tournament tab
    //   net: poolNetModel() | null   online: the sheet's tab (server, players, invites) and an
    //                                invite over the table; cpuTurn is also the other tab's turn
    //   primaryLabel,                overrides the frame-over dialog's first button
    //   reactOpen,                   online: the React tray is open (net.said: { 1, 2 } each seat's bubble)
    //   start: { label, sub } | null  Vs CPU: PLAY (or RESUME) over the table until pressed
    //   rails: { top, bottom, left, right, pocket, bandTop, bandBottom } | null   2D: the controls sit on the rails (or in the empty band past them)
    //   adaptiveTier,                the tier adaptive would play now (the NOW chip)
    //   secondaryLabel,              overrides the frame-over dialog's second button
    //   result: { win, title, reason, recordLabel, record, delta, note, stats? } | null,
    //   cueName, the equipped cue; cues: poolCueModel() | null, the collection open;
    //   cueNew: a just-unlocked cue's id | null,
    //   snooker: nom (nominated colour or -1), confirm (concede question open),
    //            choice: { chooser, cpu, options: [{ id, label, short }] } | null
    // }
    function phModel(g) {
        const st = g.status;
        const over = g.phase === 'over';
        const bih = g.phase === 'bih';
        const moving = g.phase === 'moving';
        const toast = g.toast || null;
        const aiming = g.phase === 'aim' || g.phase === 'strike';
        const callNeeded = aiming && st.callRequired && !(g.called >= 0);
        const max = g.layout === 'max';
        const sheetOpen = !!(g.sheet && g.sheet.open);
        const sheetMode = (g.sheet && g.sheet.mode) || (g.mode === 'pvp' || g.mode === 'net' ? g.mode : 'cpu');
        const onTable = new Set(g.world.balls.filter(b => b.state !== 'pocketed').map(b => b.id));
        // The big spin picker: only while you are the one aiming.
        const pickerOpen = !!g.spinOpen && aiming && !g.cpuTurn && !g.handoff && !toast && !g.dragging && !sheetOpen;

        const cards = [1, 2].map(seat => {
            const active = !over && g.frame.turn === seat;
            const clockLeft = g.clock && active ? g.clock.left : null;
            const hot = clockLeft !== null && clockLeft <= PH_CLOCK_HOT;
            let tag = '';
            if (!over) {
                if (g.fouled === seat) tag = 'FOUL';
                else if (active && bih) tag = g.frame.ballInHand === 'kitchen' ? 'TO BREAK' : 'BALL IN HAND';
                else if (active && clockLeft !== null) tag = Math.ceil(clockLeft) + 's';
                else if (active) tag = 'TO SHOOT';
            }
            const group = g.frame.groups ? g.frame.groups[seat] : null;
            const ids = group === 'solids' ? [1, 2, 3, 4, 5, 6, 7] : group === 'stripes' ? [9, 10, 11, 12, 13, 14, 15] : g.game === 'nine' ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : [];
            return {
                seat, name: g.names[seat], rec: g.records[seat] || '',
                active, hot, tag, tagHot: g.fouled === seat || hot, tagPulse: hot,
                // The short form, for when the name would not fit beside the long one.
                tagShort: { 'BALL IN HAND': 'IN HAND', 'TO BREAK': 'BREAK', 'TO SHOOT': 'SHOOT' }[tag] || '',
                clock: clockLeft !== null && g.clock.total > 0 ? Math.max(0, Math.min(100, clockLeft / g.clock.total * 100)) : 0,
                open: !group && g.game !== 'nine', group: ids.map(id => ({ id, down: !onTable.has(id) })),
                // On an open table the card shows what this player has potted, so the break's
                // balls are known before the groups are. Beyond three the balls carry it alone.
                potted: !group && g.pots ? (g.pots[seat] || []).filter(id => !onTable.has(id)) : [],
                cpu: g.mode === 'cpu' && seat === 2,
            };
        });

        // The pill names what the shooter is on: state only. What to do about it (call a
        // pocket) is the hint's, or in 3D the call card's, so it is never said twice.
        const shooterGroup = g.frame.groups ? g.frame.groups[g.frame.turn] : null;
        let pill;
        if (bih) pill = g.frame.ballInHand === 'kitchen' ? 'Break · kitchen only' : 'Ball in hand';
        else if (g.frame.isBreak) pill = 'Break';
        else if (g.game === 'nine') pill = 'On the ' + st.lowest;
        else if (st.onThe8) pill = 'On the 8';
        else pill = shooterGroup ? shooterGroup[0].toUpperCase() + shooterGroup.slice(1) : 'Open table';
        if (max && !bih && !g.frame.isBreak) {
            const who = g.names[g.frame.turn];
            pill = (who === 'You' ? 'Your shot' : who + "'s shot") + ' · ' + pill;
        }

        let hint = null;
        // The CPU's (or online, the other player's) ball in hand: theirs to place, not yours.
        if (bih && g.cpuTurn) hint = { text: (g.names[g.frame.turn] || 'CPU') + ' has ball in hand', tone: '' };
        else if (bih) {
            if (g.bih && g.bih.placed) hint = { text: 'Placed · aim', tone: '' };
            else if (g.bih && g.bih.valid === false) hint = { text: 'Drop on open felt', tone: 'hot' };
            else hint = { text: g.frame.ballInHand === 'kitchen' ? 'Place in kitchen' : 'Drag to place', tone: '' };
        } else if (aiming && g.cpuTurn) {
            hint = { text: 'Wait your turn', tone: '' };
        } else if (aiming) {
            const pw = Math.round(g.power || 0);
            // Inside the dead zone (0%) a release calls the stroke off, and it says so.
            if (g.dragging) hint = { text: pw > 0 ? 'Release to shoot' + (g.camera === '3d' ? '' : ' · ' + pw + '%') : 'Release to cancel', tone: pw >= PH_POWER_HOT ? 'hot' : 'power' };
            else if (callNeeded) hint = { text: 'Click a pocket to call it', tone: 'call' };
            else if (st.callRequired && g.called >= 0) hint = { text: PH_POCKETS[g.called] + ' called', tone: '', dots: true };
            else hint = { text: g.frame.isBreak ? 'Drag back to break' : 'Drag back to shoot', tone: '', dots: true };
        }

        // The call card (3D): pocket map and hint in one, bottom right; the lit pocket names the
        // call, so the caption says what comes next. It steps aside for the spin picker.
        const card = aiming && st.callRequired && g.camera === '3d' && !g.cpuTurn && !g.handoff && !toast && !pickerOpen && !sheetOpen;
        const pwr = Math.round(g.power || 0);
        const cardCap = g.dragging ? { text: pwr > 0 ? 'Release · ' + pwr + '%' : 'Release to cancel', tone: pwr >= PH_POWER_HOT ? 'hot' : 'power' }
            : callNeeded ? { text: 'Click a pocket', tone: 'call' } : { text: 'Drag to shoot', tone: '' };

        const spin = g.tip ? phClampTip(g.tip.x, g.tip.y)
            : PH_SPINS[((g.spin || 0) % PH_SPINS.length + PH_SPINS.length) % PH_SPINS.length];
        const lean = Math.max(0, Math.min(100, Math.round(g.lean || 0)));
        const is3d = g.camera === '3d' && !bih;
        const note = bih && !g.cpuTurn && g.bih && g.bih.valid === false && g.bih.sx !== undefined
            ? { text: PH_BIH_NOTE[g.bih.reason] || PH_BIH_NOTE.overlap, x: g.bih.sx, y: g.bih.sy + (g.bih.sr || 5) + 26 } : null;

        const vm = {
            layout: max ? 'max' : 'compact',
            game: g.game || 'pool', title: g.title || '8-Ball Pool',
            cards,
            frames: (g.frames ? g.frames[0] : 0) + '–' + (g.frames ? g.frames[1] : 0),
            trophies: g.trophies || 0,
            cam: {
                show: !toast, is3d,
                // Short, so the switch fits on the rail (2D) or in a corner (3D).
                label2d: bih ? '2D · AUTO' : '2D',
                label3d: '3D',
            },
            pill: { show: !toast && !over, text: pill },
            toast: toast ? { show: true, foul: toast.kind === 'foul', title: toast.title, sub: toast.sub, icon: toast.icon || '', choices: [], chooser: '' } : { show: false, choices: [] },
            lean: {
                // It stays for a call: the call card sits bottom right, clear of the slider.
                show: is3d && !over && !moving && !sheetOpen,
                value: lean,
                // The nearest stop's name; its dot is lit.
                label: PH_LEAN_NAMES[phLeanStop(lean)], stop: phLeanStop(lean),
            },
            // The Eye view under the slider: lit while on, greyed with no target or no peeks left.
            // In 2D it rides in the 2D / 3D switch (solo); pressed, the view swings up into 3D behind the target.
            eye: (() => {
                const e = g.eye || {}, left = Math.max(0, e.left || 0), on = !!e.on;
                const enabled = on || (!!e.can && (!!e.paid || left > 0));
                const show = !over && !moving && !sheetOpen && !bih, solo = show && !is3d;
                // The ring: pots in a row without a peek (of PH_PEEK_RUN), and its last flash (+1) or dimming.
                const run = Math.max(0, Math.min(PH_PEEK_RUN - 1, e.run || 0)), fx = e.fx && e.fx.id ? { id: e.fx.id, kind: e.fx.kind, from: e.fx.from, plus: !!e.fx.plus } : null;
                return { show, solo, on, left, enabled, run, fx,
                    label: 'Target view (X) · ' + left + (left === 1 ? ' peek' : ' peeks') + ' left · ' + run + ' of ' + PH_PEEK_RUN + ' pots to the next' };
            })(),
            // The corner keys: for the player at the table.
            keys: !g.cpuTurn && !g.handoff && !g.dragging && !toast && !pickerOpen,
            // 2D only: in 3D the arc beside the cue ball shows the power.
            gauge: {
                show: aiming && !is3d,
                power: Math.max(0, Math.min(100, g.power || 0)),
                live: !!g.dragging || (!!g.cpuTurn && (g.power || 0) > 0), hot: (g.power || 0) >= PH_POWER_HOT, locked: callNeeded,
            },
            spin: {
                show: !bih && !over && !toast && !moving && !sheetOpen, label: phSpinLabel(spin), readout: phSpinReadout(spin), x: spin.x, y: spin.y,
                open: pickerOpen,
                preset: PH_SPINS.findIndex(p => Math.abs(p.x - spin.x) < 1e-6 && Math.abs(p.y - spin.y) < 1e-6),
            },
            hint: { show: !!hint && !over && !toast && !sheetOpen && !card && !pickerOpen, text: hint ? hint.text : '', tone: hint ? hint.tone : '',
                // GTA-style view dots beside the aim hint (3D): the lit one is the lean stop.
                dots: hint && hint.dots && is3d ? phLeanStop(lean) : -1 },
            bihNote: note ? { show: true, text: note.text, x: note.x, y: note.y } : { show: false },
            // Back to placing: only before the shot, and never mid-stroke.
            replace: { show: !!g.canReplace && g.phase === 'aim' && !g.dragging && !g.handoff && !over },
            mini: { show: card, called: g.called >= 0 ? g.called : -1, caption: cardCap.text, tone: cardCap.tone },
            dialog: over && g.result ? Object.assign({ show: true, kicker: 'FRAME OVER · ' + (g.frames ? g.frames[0] + '–' + g.frames[1] : ''),
                primary: g.primaryLabel || (g.mode === 'tour' ? 'NEXT FRAME' : 'NEW FRAME'),
                secondary: g.secondaryLabel || (g.mode === 'cpu' ? 'Change difficulty' : g.mode === 'tour' ? 'Bracket' : 'Change mode') }, g.result) : { show: false },
            foot: { show: !g.handoff, tour: g.mode === 'tour', net: g.mode === 'net', modeLabel: g.mode === 'cpu' ? 'Vs CPU' : g.mode === 'tour' ? 'Tournament' : g.mode === 'net' ? 'Online' : '2 Players' },
            tour: g.tour ? { show: true, kicker: g.tour.kicker, title: g.tour.title, frame: g.tour.frame } : { show: false },
            handoff: g.handoff ? {
                show: true, to: 'Pass to ' + g.names[g.handoff],
                from: g.names[3 - g.handoff] + ', swap seats',
                ready: (g.names[g.handoff] || '').toUpperCase() + "'S READY",
            } : { show: false },
            cursor: bih && !g.cpuTurn ? 'placing' : g.dragging ? 'dragging' : '',
            // The shot in view pixels (segments and circles), for phShy.
            shot: g.shot || null,
            maxBars: max && !!g.maxBars,
            sheet: sheetOpen ? {
                show: true, mode: g.game === 'quick' ? 'quick' : sheetMode, best: g.trophies || 0,
                diffs: (g.diffs || PH_DIFFS).map(d => ({ key: d.key, name: d.name, desc: d.desc, checked: (g.difficulty || 'adaptive') === d.key })),
                chip: 'NOW ' + String(g.adaptiveTier || 'normal').toUpperCase(),
                note: (g.sheet && g.sheet.note) || '',
                // 2 Players' names: what was typed, and the default an empty one plays as.
                names: [0, 1].map(i => {
                    const n = (g.sheet && g.sheet.names && g.sheet.names[i]) || {};
                    return { value: String(n.value || ''), placeholder: n.placeholder || 'Player ' + (i + 1) };
                }),
                tour: g.tourSheet && g.tourSheet.saved ? { saved: true, cta: 'RESUME ' + String(g.tourSheet.name || 'TOURNAMENT').toUpperCase(), sub: g.tourSheet.where || '' }
                    : { saved: false, cta: 'SET UP TOURNAMENT', sub: '' },
                net: g.net || null,
                game: g.game, rules: (g.sheet && g.sheet.rules) || {}, help: phSheetHelp(sheetMode, g.net),
            } : { show: false },
            invite: phInvite(g.net, sheetOpen),
            // Online: the React button and tray, and what each seat just said (a bubble under its card).
            react: { show: !!(g.net && g.net.inRoom) && !over, open: !!(g.net && g.net.inRoom && g.reactOpen) && !over },
            start: g.start && !over ? { show: true, label: g.start.label, sub: g.start.sub } : { show: false },
            // 2D: the cloth's edges on screen (px from each side) and the corner pocket's size.
            rails: g.rails || null,
            said: [1, 2].map(seat => (g.net && g.net.inRoom && g.net.said && g.net.said[seat]) || ''),
            cueName: g.cueName || 'Standard', cues: g.cues || null, help: !!g.help,
            cueNew: g.cueNew && !sheetOpen && !toast && !phInvite(g.net, sheetOpen).show ? g.cueNew : null,
            // Snooker's parts; hidden for pool.
            track: { show: false }, chips: { show: false }, concede: { show: false },
        };
        return vm.game === 'snooker' ? phSnookerModel(g, vm) : vm.game === 'quick' ? phQuickModel(g, vm) : vm;
    }

    // Quick Fire on snooker's scored cards: you (score, multiplier, streak) and the TIME card.
    const phClock = t => Math.floor(Math.max(0, t) / 60) + ':' + ('0' + Math.floor(Math.max(0, t) % 60)).slice(-2);
    function phQuickModel(g, vm) {
        const q = g.frame.qf, best = Math.max(g.trophies || 0, q.score), mult = '×' + q.mult.toFixed(1), c = vm.cards, bare = { open: false, group: [], potted: [], tagShort: '', tagPulse: false, active: true };
        Object.assign(c[0], bare, { rec: 'Best ' + best, tag: 'RUN ' + q.streak + '/' + PH_PEEK_RUN, tagHot: false, hot: false, score: String(q.score), clock: 0 });
        Object.assign(c[1], bare, { name: 'TIME', rec: '', tag: '', tagHot: q.left <= 10, hot: q.left <= 10, score: phClock(q.left), clock: Math.min(100, q.left / 120 * 100), cpu: false });
        vm.frames = mult; vm.framesLabel = 'MULT';
        vm.pill.text = 'Ball in hand';
        if (g.phase !== 'bih') vm.pill.spots = Array.from({ length: PH_PEEK_RUN }, (_, i) => i < q.streak ? q.run[i] || 0 : -1);
        vm.foot.modeLabel = 'Quick Fire';
        if (vm.dialog.show) Object.assign(vm.dialog, { kicker: 'TIME UP', primary: 'PLAY AGAIN', secondary: 'Change game', recordLabel: 'BEST SCORE', record: String(best), delta: '+' + q.score });
        return vm;
    }

    // Online: the oldest invite, over the table, while the sheet (which lists them all) is shut.
    function phInvite(net, sheetOpen) {
        const i = net && !net.inRoom && !sheetOpen && net.invites && net.invites[0];
        if (!i) return { show: false };
        return { show: true, id: i.id, title: i.name + ' challenges you', text: phGameName(i.game) + (i.bestOf > 1 ? ' · best of ' + i.bestOf : ' · one frame') +
            ' · ' + phRulesText(i.game, i.rules) };
    }
    const phGameName = g => (g === 'snooker' ? 'Snooker' : g === 'nine' ? '9-Ball' : '8-Ball');
    // A match's table rules in words: "Call every shot · No guidelines". Without "call every
    // shot", 8-ball still calls the 8.
    const phRulesText = (game, r) => {
        r = r || {};
        return (r.call ? 'Call every shot' : game === 'snooker' || game === 'nine' ? 'No calls' : 'Call the 8 only') + ' · ' + (r.guides === false ? 'No guidelines' : 'Guidelines on');
    };
    // The match rules' switches (2 Players, and Online before a challenge); off while one waits.
    function phRulesHTML(game, r, off) {
        r = r || {};
        const rows = [['call', 'Call every shot', game === 'snooker' ? 'Name the pocket for every pot' : 'Name the pocket for every ball, not just the 8'],
            ['guides', 'Guidelines', 'The aim line and the ghost ball']].filter(x => game !== 'nine' || x[0] !== 'call');
        return '<div class="ph-rules" role="group" aria-label="Match rules"><span class="ph-sheet-l ph-label">MATCH RULES</span>' + rows.map(([k, t, d]) =>
            '<div class="ph-rule"><span class="ph-rule-t" id="ph-rule-' + k + '">' + t + '<span class="ph-net-sub">' + d + '</span></span>' +
            '<button type="button" class="pu-switch" role="switch" data-ph-rule="' + k + '" aria-labelledby="ph-rule-' + k + '" aria-checked="' + (r[k] === true || (k === 'guides' && r[k] !== false)) + '"' +
            (off ? ' disabled' : '') + '><span><span></span></span></button></div>').join('') + '</div>';
    }
    const phEsc = v => String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    // The Online tab's status line: the connection, else why not, and the last challenge's news.
    function phNetStatus(n) {
        if (!n) return { text: '', tone: '' };
        const k = (n.players || []).length;
        const base = n.state === 'open' ? 'Connected · ' + (k ? k + (k === 1 ? ' player' : ' players') + ' online' : 'no one else online')
            : n.state === 'connecting' ? 'Connecting…' : (n.err && n.err.split('. ')[0]) || (n.state === 'down' ? 'Reconnecting…' : 'Not connected');
        return { text: base + (n.note && n.state === 'open' ? ' · ' + n.note : ''), tone: n.state === 'open' ? 'ok' : n.err ? 'hot' : '' };
    }
    // Each tab's help, behind the sheet header's ⓘ: what the mode is; for Online, how to get on,
    // under the whole of the last error with its link live. Vs CPU's choices explain themselves.
    function phSheetHelp(mode, n) {
        const link = s => phEsc(s).replace(/https?:\/\/[^\s<]*[^\s<.,]/g, u => '<a href="' + u + '" target="_blank" rel="noopener">' + u + '</a>');
        if (mode === 'pvp') return { html: '<p>Hot-seat on this computer. Hand the panel over after each turn; the game tells you whose shot it is.</p>', hot: false };
        if (mode === 'tour') return { html: '<p>Knockout bracket for 3 to 16 people taking turns on this computer. Humans only, no CPU players.</p>', hot: false };
        if (mode !== 'net') return null;
        const err = n && n.state !== 'open' && n.err;
        return { html: (err ? '<p class="is-hot">' + link(err) + '</p>' : '') + '<p>Join a listed server, or enter its address and Connect. Others join from Game mode › Online the same way.</p>', hot: !!err };
    }
    // The servers to join, over the address field, while not connected.
    function phNetFindHTML(n) {
        const f = n && n.find;
        if (!f || n.inRoom || (n.state !== 'off' && n.state !== 'down')) return '';
        return '<div class="ph-net-list">' + f.servers.map(s => '<div class="ph-net-row"><span class="ph-net-name">' + phEsc(s.name) + '<span class="ph-net-sub">' + phEsc(s.text) + '</span></span>' +
            (s.state === 'down' ? '<a class="ph-btn" data-ph-net="trust" href="https://' + phEsc(s.addr) + '/" target="_blank" rel="noopener">Open</a>'
                : '<button type="button" class="ph-btn is-go" data-ph-net="join" data-id="' + phEsc(s.addr) + '"' + (s.state === 'up' ? '' : ' disabled') + '>Join</button>') + '</div>').join('') +
            '<div class="ph-net-row"><span class="ph-net-name"><span class="ph-net-sub" role="status">' + phEsc(f.text) + '</span></span><button type="button" class="ph-btn" data-ph-net="find"' + (f.busy ? ' disabled' : '') + '>Refresh</button></div></div>';
    }
    // The Online tab's body: in a match, a way out; else invites, your challenge, the players and
    // (only once there is someone to challenge) the match length.
    function phNetBodyHTML(n) {
        if (!n) return '';
        const btn = (act, id, label, cls, off) => '<button type="button" class="ph-btn' + (cls ? ' ' + cls : '') + '" data-ph-net="' + act + '"' +
            (id !== undefined ? ' data-id="' + phEsc(id) + '"' : '') + (off ? ' disabled' : '') + '>' + label + '</button>';
        const game = phGameName;
        const len = b => (b > 1 ? 'best of ' + b : '1 frame');
        if (n.inRoom) return '<span class="ph-net-sub">In a match. Leaving concedes the frame.</span><div class="ph-sheet-links">' + btn('leave', undefined, 'Leave match', 'is-hot') + '</div>';
        if (n.state !== 'open') return '';
        let h = '';
        if (n.invites.length) h += '<div class="ph-net-list">' + n.invites.map(i => '<div class="ph-net-row is-invite"><span class="ph-net-name">' + phEsc(i.name) +
            '<span class="ph-net-sub">' + game(i.game) + ' · ' + len(i.bestOf) + ' · ' + phRulesText(i.game, i.rules) + '</span></span>' +
            btn('accept', i.id, 'Accept', 'is-go') + btn('decline', i.id, 'Decline') + '</div>').join('') + '</div>';
        if (n.outgoing) h += '<div class="ph-net-row"><span class="ph-net-name">Challenge sent<span class="ph-net-sub">Waiting for ' + phEsc(n.outgoing) + '…</span></span>' + btn('cancel', undefined, 'Cancel') + '</div>';
        if (!n.players.length) return h + '<span class="ph-net-sub">Waiting for players.</span>';
        h += '<div class="ph-net-bo" role="radiogroup" aria-label="Match length"><span class="ph-sheet-l ph-label">MATCH · ' + game(n.game).toUpperCase() + '</span>' +
            [1, 3, 5].map(b => '<button type="button" role="radio" class="ph-btn" data-ph-net="bo" data-id="' + b + '" aria-checked="' + (n.bestOf === b ? 'true' : 'false') + '">' + (b > 1 ? 'Best of ' + b : '1 frame') + '</button>').join('') + '</div>' +
            phRulesHTML(n.game, n.rules, !!n.outgoing);
        h += '<div class="ph-net-list">' + n.players.map(p => '<div class="ph-net-row"><span class="ph-net-name">' + phEsc(p.name) + (p.busy ? '<span class="ph-net-sub">In a match</span>' : '') + '</span>' +
            (p.busy ? '' : btn('challenge', p.id, 'Challenge', 'is-go', !!n.outgoing)) + '</div>').join('') + '</div>';
        return h;
    }

    // Snooker's parts over the shared model (see the file header).
    function phSnookerModel(g, vm) {
        const st = g.status, on = st.on || {}, f = g.frame;
        const over = g.phase === 'over', bih = g.phase === 'bih', aiming = g.phase === 'aim' || g.phase === 'strike';
        const max = g.layout === 'max', sheetOpen = !!(g.sheet && g.sheet.open), toast = g.toast || null, ch = g.choice || null;
        const nom = g.nom >= 0 ? g.nom : -1, seat = f.turn;
        vm.cards.forEach((c, i) => {
            const s = i + 1;
            let tag = '', hot = false;
            if (!over) {
                if (g.fouled === s) { tag = 'FOUL'; hot = true; }
                else if (ch && ch.chooser === s) tag = ch.cpu ? 'CHOOSING' : 'YOUR CHOICE';
                else if (c.active && bih) tag = f.isBreak ? 'TO BREAK' : 'BALL IN HAND';
                else if (c.active && c.hot) { tag = Math.ceil(g.clock.left) + 's'; hot = true; }
                else if (c.active && st.brk > 0) tag = 'BREAK ' + st.brk;
            }
            Object.assign(c, { tag, tagShort: '', tagHot: hot, score: String(st.scores ? st.scores[s] : 0), open: false, group: [], potted: [] });
        });
        // The tracker: reds, the six colours (the ball on ringed), and what is left to score.
        const need = !over && seat ? (st.snookersRequired || {})[seat] || 0 : 0;
        const ringId = over ? -1 : st.phase === 'clearance' || st.respotBlack ? st.next : nom;
        const left = (st.colours || []).filter(c => !c.down).map(c => phSnkName(c.id));
        vm.track = {
            show: true, reds: st.redsLeft || 0,
            dots: (st.colours || []).map(c => ({ id: c.id, down: c.down, on: c.id === ringId && !c.down })),
            snookers: need,
            concede: need > 0 && !g.cpuTurn && !g.handoff && (g.phase === 'aim' || g.phase === 'bih') && !g.confirm,
            rem: need ? st.remaining + ' LEFT' : (over ? 0 : st.remaining) + ' REMAINING',
            aria: 'Reds left ' + (st.redsLeft || 0) + ', colours ' + (left.length ? left.join(', ') : 'none') + ', ' + (over ? 0 : st.remaining) + ' points remaining' +
                (need ? '; ' + g.names[seat] + ' needs ' + need + (need > 1 ? ' snookers' : ' snooker') : ''),
        };
        let pill;
        if (bih) pill = f.isBreak ? 'Break-off · in the D' : st.respotBlack ? 'Re-spotted black' : 'Ball in hand · the D';
        else if (st.freeBall) pill = nom >= 0 ? 'Free ball · ' + phCap(phSnkName(nom)) : 'Free ball';
        else if (st.phase === 'colour') pill = nom >= 0 ? 'On the ' + phSnkName(nom) : 'Nominate a colour';
        else if (st.phase === 'reds') pill = 'On a red';
        else pill = 'On the ' + phSnkName(st.next);
        if (max && !bih) { const who = g.names[seat]; pill = (who === 'You' ? 'Your shot' : who + "'s shot") + ' · ' + pill; }
        vm.pill = { show: !toast && !over, text: pill };
        // Read out once a shot is over: what the shooter is on, the score, the tracker. Null
        // while balls run (the last reading stays), so a pot mid-shot does not interrupt.
        const settled = g.phase !== 'moving' && g.phase !== 'strike', sc = st.scores || { 1: 0, 2: 0 };
        vm.track.say = !settled ? null : (over ? 'Frame over' : pill) + '. ' + g.names[1] + ' ' + sc[1] + ', ' + g.names[2] + ' ' + sc[2] + '. ' + vm.track.aria + '.';
        // The chips: while a colour is to be nominated (the gauge padlocks until one is).
        const chips = aiming && !!on.needsNomination && !g.cpuTurn && !g.handoff && !toast && !sheetOpen && !vm.spin.open && !g.confirm;
        const pw = Math.round(g.power || 0);
        // Folded to one chip: the colour the aim (or a hand pick) nominates, else the grey "?"; it opens the selector.
        const folded = !g.chipsOpen, callNeeded = aiming && !!st.callRequired && !(g.called >= 0);
        vm.chips = chips ? {
            show: true, folded, auto: nom < 0,
            label: !folded ? (st.freeBall ? 'Nominate the free ball' : 'Nominate a colour')
                : nom < 0 ? 'No colour nominated. Aim at one, or press to pick'
                : (st.freeBall ? 'Free ball: the ' : 'Nominated: the ') + phSnkName(nom) + '. Press it to change',
            items: PH_SNK.map(b => ({ id: b.id, name: b.name, live: (on.nominable || []).indexOf(b.id) >= 0, checked: nom === b.id })),
            caption: !folded ? 'Click a colour' : nom < 0 ? 'Aim at a colour' : g.dragging ? (pw > 0 ? 'Release · ' + pw + '%' : 'Release to cancel') : callNeeded ? 'Click a pocket' : 'Drag to shoot',
            tone: nom < 0 ? '' : g.dragging ? (pw >= PH_POWER_HOT ? 'hot' : 'power') : callNeeded ? 'call' : 'set',
            // With a call to make, the folded chips carry the pocket map in 3D (2D taps the table).
            pad: folded && !!st.callRequired && g.camera === '3d', called: g.called >= 0 ? g.called : -1,
        } : { show: false };
        // The padlock: until a colour is nominated, and (pool's) until a pocket is called.
        vm.gauge = Object.assign({}, vm.gauge, { locked: vm.gauge.locked || (aiming && !!on.needsNomination && nom < 0) });
        // The chips hold the corner, and the call with them: no call card beside them.
        if (chips) vm.mini = Object.assign({}, vm.mini, { show: false });
        // The hint: the D, and none while the chips carry the caption.
        if (bih && !(g.bih && (g.bih.placed || g.bih.valid === false))) vm.hint = Object.assign({}, vm.hint, { text: 'Place in the D', tone: '' });
        if (chips) vm.hint = Object.assign({}, vm.hint, { show: false });
        // The choice after a foul: its buttons for a human chooser, once the seat is taken.
        if (vm.toast.show && ch) {
            const who = g.names[ch.chooser];
            vm.toast.chooser = who + ', choose how play continues';
            vm.toast.choices = !ch.cpu && !g.handoff ? ch.options.map((o, i) => ({ id: o.id, label: o.label, short: o.short, primary: i === 0 })) : [];
            if (g.handoff) vm.toast.sub = who + ' chooses how play continues';
        }
        // While the choice is open the lean slider steps aside for the toast's buttons.
        if (g.phase === 'choice') { vm.lean = Object.assign({}, vm.lean, { show: false }); vm.eye = Object.assign({}, vm.eye, { show: false, solo: false }); }
        const other = 3 - seat;
        vm.concede = g.confirm && seat ? { show: true, text: phWins(g.names[other]) + ' ' + st.scores[other] + '–' + st.scores[seat] } : { show: false };
        return vm;
    }

    // ── DOM ───────────────────────────────────────────────────────────
    const PH_ICON = {
        warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9.5 16.5h-19L12 3z"></path><path d="M12 10v4M12 17.2v.1"></path></svg>',
        info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 11v5M12 8v.1"></path></svg>',
        up: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"></path></svg>',
        down: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg>',
        lock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path></svg>',
        eye: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle></svg>',
        trophy: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"></path></svg>',
        cross: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M9 9l6 6M15 9l-6 6"></path></svg>',
        chip: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"></rect><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"></path></svg>',
        people: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"></circle><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8"></path><circle cx="17" cy="9" r="2.6"></circle><path d="M16 14.3c2.4.1 4 1.6 4.5 4.2"></path></svg>',
        reset: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"></path><path d="M3 4v5h5"></path></svg>',
        max: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"></path></svg>',
        exit: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5"></path></svg>',
        swap: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h13l-3-3M20 16H7l3 3"></path></svg>',
        hand: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v7.5a6.5 6.5 0 0 1-6.5 6.5h-.6a6 6 0 0 1-4.6-2.2L3.6 15a1.6 1.6 0 0 1 2.4-2l2 2"></path></svg>',
        bracket: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h5v5H3M3 14h5v5H3M8 7.5h4v9H8M12 12h4M16 9h5v6h-5z"></path></svg>',
        pause: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5v14M15 5v14"></path></svg>',
        close: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>',
        cup: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"></path></svg>',
        flag: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4"></path><path d="M5 4h12l-2.5 4L17 12H5"></path></svg>',
        chat: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4V5z"></path><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01"></path></svg>',
        net: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 9a14 14 0 0 1 19 0M5.8 12.6a9.2 9.2 0 0 1 12.4 0M9.1 16.2a4.4 4.4 0 0 1 5.8 0M12 19.6v.1"></path></svg>',
        cue: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20L16.5 7.5M15 6l3 3M17.6 4.4a1.4 1.4 0 0 1 2 2"></path></svg>',
    };

    // Online: the quick reactions in the React tray (a message is free text, up to 30 characters).
    const PH_REACTIONS = ['👍', '👏', '😂', '😮', '🔥', '😅', '😤', 'GG'];

    // ── The cue collection ────────────────────────────────────────────
    // Each cue's stroke icon: its achievement's (the design's), Standard's check, Collector's star.
    const PH_CUE_ICON = {
        standard: 'M5 12.5l4.5 4.5L19 7.5',
        tulipwood: 'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5M16 4.5a3.2 3.2 0 0 1 0 6.2M18 14.8c2 .6 3.2 2.4 3.5 5.2',
        birdseye: 'M7 8h10a4 4 0 0 1 4 4v2.5a2.5 2.5 0 0 1-4.6 1.4L15 14H9l-1.4 1.9A2.5 2.5 0 0 1 3 14.5V12a4 4 0 0 1 4-4zM8 10.5v3M6.5 12h3M15.5 11.5h.01M17.5 13h.01',
        ember: 'M12 3c.8 3.2 5 5.2 5 10a5 5 0 0 1-10 0c0-2 .8-3.4 2-4.5.2 1.6 1 2.6 2.2 3C10.6 8.6 11.4 5.6 12 3z',
        rosewood6: 'M12 3l7 3v5c0 4.4-3 8.2-7 10-4-1.8-7-5.6-7-10V6l7-3zM8.5 12.5L12 9l3.5 3.5M8.5 16L12 12.5l3.5 3.5',
        carbonfin: 'M3 17c2 0 2-1.5 4.5-1.5S10 17 12 17s2-1.5 4.5-1.5S19 17 21 17M7 15.5C9 11 11.5 6.5 16 5c-1.2 3.3-1.5 7-.8 10.5',
        malachite: 'M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18zM12 16.5a4.5 4.5 0 1 0 0-9a4.5 4.5 0 0 0 0 9zM12 12.8a.8.8 0 1 0 0-1.6a.8.8 0 0 0 0 1.6z',
        centuryash: 'M8 3l2.5 5M16 3l-2.5 5M12 21a6 6 0 1 0 0-12a6 6 0 0 0 0 12zM10.5 13.5L12 12.5v5',
        crown: 'M4 18h16M5 18L3.5 8l5 4L12 6l3.5 6 5-4L19 18',
        collector: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6l-5.4 2.9 1.2-6-4.5-4.2 6.1-.7L12 3z',
        lock: 'M7.5 11V8a4.5 4.5 0 0 1 9 0v3M6.5 11h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-7A1.5 1.5 0 0 1 6.5 11z',
    };
    const phSvg = (d, n, w) => '<svg width="' + n + '" height="' + n + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"></path></svg>';
    const PH_BARS = ['Power', 'Aim', 'Spin', 'Time'];
    // m: poolCueModel(). The equipped cue up top (a close-up of its forearm, then all of it), then
    // every cue: its look, its rarity, how it is earned, its four bars (filled to its level,
    // outlined: what the next level adds).
    function phCuesHTML(m) {
        const eq = m.list.find(c => c.eq) || m.list[0];
        const tick = phSvg(PH_CUE_ICON.standard, 13, 2.4);
        const bars = c => '<div class="ph-cue-bars">' + PH_BARS.map((b, i) => '<span class="ph-cue-bar" role="img" aria-label="' + b + ' ' + c.bars[i] + ' of 10' +
            (c.top[i] !== c.bars[i] ? ', ' + c.top[i] + ' at level ' + (c.level + 1) : '') + '"><span class="ph-label">' + b + '</span><span class="ph-cue-segs">' +
            [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => '<i' + (k < c.bars[i] ? ' class="on"' : k < c.top[i] ? ' class="up"' : '') + '></i>').join('') +
            '</span><span class="ph-num">' + c.bars[i] + '</span></span>').join('') + '</div>';
        const level = c => '<span class="ph-cue-lv">' + (c.level >= 5 ? 'Level 5 · mastered · ' + c.wins + ' wins' : 'Level ' + c.level + ' · ' + c.have + ' of ' + c.need + ' ' + c.counts + ' to level ' + (c.level + 1)) + '</span>' +
            (c.next ? '<span class="ph-cue-next">Level ' + (c.level + 1) + ': ' + c.next + '</span>' : '');
        const rarity = c => '<span class="ph-cue-rar ph-label" data-rarity="' + c.rarity + '">' + c.rarityName + '</span>';
        // Epic and Legendary's landing preview.
        const perk = c => (PQ_LAND[c.rarity] ? '<span class="ph-cue-perk">Landing preview · drawing power shows roughly where the cue ball stops</span>' : '');
        const card = c => '<div class="ph-cue-card' + (c.eq ? ' is-eq' : '') + (c.open ? '' : ' is-locked') + '" role="listitem" aria-label="' + c.name + ', ' + c.rarityName + ', ' +
            (c.eq ? 'equipped' : c.open ? 'unlocked' : 'locked. ' + c.cond) + '">' +
            '<canvas class="ph-cue-cv" data-cue="' + c.id + '" aria-hidden="true"></canvas>' +
            '<div class="ph-cue-row"><span class="ph-cue-icon">' + phSvg(PH_CUE_ICON[c.id], 17) + '</span>' +
            '<span class="ph-cue-t"><span class="ph-cue-n">' + c.name + rarity(c) + (c.isNew ? '<span class="ph-cue-new ph-label">NEW</span>' : '') + '</span>' +
            '<span class="ph-cue-d">' + (c.open ? c.blurb : c.cond) + '</span></span>' +
            (c.eq ? '<span class="ph-cue-tag ph-label">' + tick + 'EQUIPPED</span>'
                : c.open ? '<button type="button" class="ph-btn ph-cue-eq" data-ph-equip="' + c.id + '" aria-label="Equip ' + c.name + '">Equip</button>'
                    : '<span class="ph-cue-tag is-lock ph-label">' + phSvg(PH_CUE_ICON.lock, 14, 2) + 'LOCKED</span>') + '</div>' +
            bars(c) + perk(c) + (c.open && c.id !== eq.id ? level(c) : '') + '</div>';
        // All, Owned or Locked: the equipped cue heads the first two.
        const f = m.filter || 'all', shown = m.list.filter(c => f === 'all' || (f === 'owned') === c.open);
        const chip = (k, t, n) => '<button type="button" class="ph-btn" data-ph-cuef="' + k + '" aria-pressed="' + (f === k) + '">' + t + ' · ' + n + '</button>';
        return '<div class="ph-cues-head"><span class="ph-cues-t"><span class="ph-cues-title">Cue collection</span>' +
            '<span class="ph-cues-sub">' + (m.who ? m.who + '’s cue for this match · from your ' + m.open + ' unlocked' : m.open + ' of ' + m.list.length + ' unlocked · every shot you play, pool and snooker') + '</span></span>' +
            '<button type="button" class="ph-btn" data-ph-cuesx aria-label="Close the cue collection">' + PH_ICON.close + '</button></div>' +
            '<div class="ph-cues-filter" role="group" aria-label="Show">' + chip('all', 'All', m.list.length) + chip('owned', 'Owned', m.open) + chip('locked', 'Locked', m.list.length - m.open) + '</div>' +
            '<div class="ph-cues-list" role="list" aria-label="' + { all: 'All cues', owned: 'Owned cues', locked: 'Locked cues' }[f] + '">' + (f === 'locked' ? '' :
            '<div class="ph-cue-card is-hero' + (m.just === eq.id ? ' is-just' : '') + '"><div class="ph-cue-row is-head"><span class="ph-cue-t"><span class="ph-cue-n">' + eq.name + rarity(eq) + '</span>' +
            '<span class="ph-cue-d">' + eq.blurb + '</span></span><span class="ph-cue-tag ph-label">' + tick + 'EQUIPPED</span></div>' +
            '<div class="ph-cue-show"><canvas class="ph-cue-cv is-detail" data-cue="' + eq.id + '" data-span="0.48,0.77" aria-hidden="true"></canvas>' +
            '<canvas class="ph-cue-cv is-full" data-cue="' + eq.id + '" aria-hidden="true"></canvas></div>' + bars(eq) + perk(eq) + level(eq) +
            (m.just === eq.id ? '<span class="ph-cue-just" role="status">' + tick + eq.name + ' equipped · ' + (m.who ? m.who + '’s' : 'your') + ' next shot uses it</span>' : '') + '</div>') +
            (shown.map(card).join('') || '<div class="ph-cues-foot">Every cue is yours.</div>') +
            '<div class="ph-cues-foot">The CPU plays a cue for its level: Easy Standard, Normal Tulipwood, Hard Malachite (Century Ash at snooker), Pro Black Crown.</div></div>';
    }
    // Draws every cue in the open collection at its canvas's size.
    function phCuesDraw(root, game) {
        const dpr = window.devicePixelRatio || 1, mk = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
        root.querySelectorAll('canvas[data-cue]').forEach(cv => {
            const w = cv.clientWidth, h = cv.clientHeight, span = (cv.getAttribute('data-span') || '0,1').split(',').map(Number);
            if (!w || !h) return;
            cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
            const c = cv.getContext('2d');
            c.setTransform(dpr, 0, 0, dpr, 0, 0);
            pqDrawFlat(c, pqById(cv.getAttribute('data-cue')), game, 10, h / 2, w - 20, span[0], span[1], null, mk);
        });
    }

    function phCardHTML(seat, max) {
        const top = '<div class="ph-card-top"><span class="ph-name" data-ph="name"></span>' +
            (max ? '<span class="ph-rec" data-ph="rec"></span>' : '<span class="ph-tag ph-label" data-ph="tag"></span>') + '</div>';
        const group = '<div class="ph-group" data-ph="group" role="img"></div><div class="ph-open" data-ph="open" role="img" aria-label="Open table"><span class="ph-open-l" data-ph="openl">Open table</span><span class="ph-open-balls" data-ph="openb"></span></div>';
        // Snooker's third line (its tag, or BREAK 34) and its score; hidden for pool.
        const l3 = '<span class="ph-l3 ph-label" data-ph="l3"></span>', score = '<span class="ph-score ph-num" data-ph="score"></span>';
        const body = max
            ? '<div class="ph-card-body">' + top + l3 + group + '</div>' + score
            : top + '<div class="ph-rec" data-ph="rec"></div>' + l3 + group + score;
        return '<div class="ph-card" data-seat="' + seat + '">' + body + '<div class="ph-clock" data-ph="clock"></div></div>';
    }
    // Snooker's tracker row: REDS × n, the colours, what is left, SNOOKERS REQ. n and Concede.
    function phTrackHTML() {
        return '<div class="ph-track" data-ph="track" hidden><span class="ph-track-reds ph-label"><i class="ph-track-red" data-ph="trred"></i><span data-ph="trreds"></span></span>' +
            '<span class="ph-track-dots" role="img" data-ph="trdots"></span><span class="ph-track-gap"></span>' +
            '<span class="ph-track-snk ph-label" data-ph="trsnk" hidden></span>' +
            '<button type="button" class="ph-track-concede" data-ph="trconcede" hidden>Concede</button>' +
            '<span class="ph-track-rem ph-label" data-ph="trrem"></span>' +
            '<span class="ph-sr" data-ph="trlive" aria-live="polite" aria-atomic="true"></span></div>';
    }

    const PH_CUES_ROOT = '<div class="ph-cues" role="dialog" aria-label="Cue collection" data-ph="cues" hidden></div>';
    // ── Controls help ─────────────────────────────────────────────────
    const PH_HELP_ROOT = '<div class="ph-cues ph-ctrls" role="dialog" aria-label="Controls" data-ph="ctrls" hidden></div>';
    // Mouse glyphs: the body, plus the part in use (button, wheel, or movement).
    const PH_MOUSE = {
        click: '<path d="M7 9h10M12 3v6"></path><path d="M12 3a5 5 0 0 0-5 5v1h5z" fill="currentColor" stroke="none"></path>',
        drag: '<path d="M7 9h10M12 3v6"></path><path d="M12 3a5 5 0 0 0-5 5v1h5z" fill="currentColor" stroke="none"></path><path d="M20.5 9v8M18.5 15l2 2 2-2"></path>',
        wheel: '<path d="M12 6.5v4" stroke-width="3"></path>',
        move: '<path d="M12 7v3M4.5 12H1.5M3 10.5L1.5 12 3 13.5M19.5 12h3M21 10.5l1.5 1.5-1.5 1.5"></path>',
    };
    const phKey = k => '<kbd class="ph-kbd' + (PH_MOUSE[k] ? ' is-mouse' : '') + '">' + (PH_MOUSE[k]
        ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="3" width="10" height="17" rx="5"></rect>' + PH_MOUSE[k] + '</svg>'
        : k) + '</kbd>';
    // game: 'pool' or 'snooker'. Each row: its keys (joined by +, or / between alternatives), what it does.
    function phHelpHTML(game) {
        const mouseName = { click: 'Click', drag: 'Press and drag', wheel: 'Scroll wheel', move: 'Move the mouse' };
        const keys = (ks, cl) => ks.map(g => g.map(k => phKey(k)).join(cl ? '' : '<span class="ph-kbd-j">+</span>')).join('<span class="ph-kbd-j">/</span>');
        const said = (ks, cl) => ks.map(g => g.map(k => mouseName[k] || k).join(cl ? ' ' : ' + ')).join(' or ');
        // cl: a cluster (the arrows), any one of them, so no "+".
        const row = (ks, t, cl) => '<div class="ph-ctrl-row" role="listitem" aria-label="' + said(ks, cl) + ': ' + t.replace(/<[^>]+>/g, '') + '"><span class="ph-ctrl-k" aria-hidden="true">' + keys(ks, cl) + '</span><span class="ph-ctrl-t">' + t + '</span></div>';
        const sec = (t, rows) => '<div class="ph-ctrl-sec"><div class="ph-ctrl-h ph-label">' + t + '</div><div role="list">' + rows.join('') + '</div></div>';
        return '<div class="ph-cues-head"><span class="ph-cues-t"><span class="ph-cues-title">Controls</span>' +
            '<span class="ph-cues-sub">Keyboard and mouse · press ? any time</span></span>' +
            '<button type="button" class="ph-btn" data-ph-helpx aria-label="Close the controls">' + PH_ICON.close + '</button></div>' +
            '<div class="ph-cues-list">' +
            sec('AIM', [
                row([['move']], 'Turn the cue. In 2D it points at the cursor'),
                row([['Shift', 'move']], 'Fine aim'),
                row([['←'], ['→']], 'Fine-tune the guideline: tap for one step, hold to sweep'),
            ]) +
            sec('SHOOT', [
                row([['drag']], 'Pull back for power, let go to shoot'),
                row([['Esc']], 'While pulling: cancel the stroke'),
                row([['click']], 'SPIN: open the picker, or drag its dot'),
                row([['↑', '↓', '←', '→']], 'In the spin picker: move the tip. <b>Enter</b> confirms', true),
            ]) +
            sec('CAMERA', [
                row([['C']], 'Switch between 2D and 3D'),
                row([['V']], '3D view: Cue → Stand → High'),
                row([['wheel']], 'Lean the 3D view (Max, or mouse locked)'),
                row([['Z']], 'Hold to zoom in on the target ball (Eye view: its pocket)'),
                row([['X']], 'Target view: behind the object ball (uses a peek)'),
                row([['L']], 'Lock the mouse to the table. L or Esc lets it go'),
            ]) +
            sec('TABLE', [
                row([['drag']], 'Ball in hand: place the cue ball'),
                game === 'snooker'
                    ? row([['click']], 'Nominate a colour: click it on the table, or pick a chip')
                    : game === 'nine' || game === 'quick' ? '' : row([['click']], 'Call a pocket: click it when the shot needs a call'),
                row([['Esc']], 'Close this panel, the spin picker or the Game mode sheet'),
            ]) + '</div>';
    }
    function phViewHTML(max) {
        // The six pocket targets on a 52 × 26 table: the call card's, and the folded chips'.
        const pad = attr => [[0, 0], [26, 0], [52, 0], [0, 26], [26, 26], [52, 26]]
            .map((p, i) => '<button type="button" ' + attr + '="' + i + '" style="left:' + p[0] + 'px;top:' + p[1] + 'px" aria-label="Call ' + PH_POCKETS[i].toLowerCase() + ' pocket" aria-pressed="false"><span></span></button>')
            .join('');
        const mini = pad('data-ph-call');
        return '<div class="ph-view" data-ph="view"><canvas class="ph-canvas" data-ph="canvas"></canvas><div class="ph-layer">' +
            '<div class="ph-cam ph-print" data-ph="cam"><button type="button" data-ph="cam2d" aria-pressed="false"><span data-ph="cam2dl">2D</span></button>' +
            '<button type="button" data-ph="cam3d" aria-pressed="true"><span data-ph="cam3dl">3D</span></button><span class="ph-key" aria-hidden="true">C</span>' +
            // 2D's Eye button: up into 3D behind the target ball.
            '<button type="button" class="ph-cam-eye" data-ph="eye2" aria-pressed="false" title="Target view (X)" hidden>' + PH_ICON.eye + PH_EYE_RING + '<span class="ph-eye-n ph-num" data-ph="eye2n"></span></button></div>' +
            '<div class="ph-pill ph-print" data-ph="pill"><span class="ph-pill-dot"></span><span data-ph="pillt"></span></div>' +
            // An event: a flat plate, and what follows from it on the strip below.
            '<div class="ph-toast" role="status" data-ph="toast" hidden><span class="ph-toast-title" data-ph="toastt"></span><span class="ph-toast-sub" data-ph="toasts"></span>' +
            '<div class="ph-toast-acts" role="group" data-ph="toastacts" hidden></div></div>' +
            '<div class="ph-lean ph-print" data-ph="lean" title="V cycles the view"><label class="ph-key" for="ph-lean-' + (max ? 'm' : 'c') + '" aria-label="View">V</label>' +
            '<div class="ph-rng"><div class="ph-rng-track"></div><div class="ph-rng-fill" data-ph="leanf"></div><div class="ph-rng-thumb" data-ph="leant"></div>' +
            '<input id="ph-lean-' + (max ? 'm' : 'c') + '" type="range" min="0" max="100" step="1" data-ph="leani">' +
            PH_LEAN_STOPS.map((v, i) => '<button type="button" class="ph-stop" data-ph="stop' + i + '" style="bottom:' + v + '%" aria-label="' + PH_LEAN_NAMES[i] + ' view" aria-pressed="false"></button>').join('') +
            '</div><span class="ph-lean-v" data-ph="leanv"></span></div>' +
            // What else the keys do now, bottom right: the Eye view (its ring: the run to the next peek; the number: peeks left), the zoom.
            '<div class="ph-keys" data-ph="keys"><button type="button" class="ph-eye ph-print" data-ph="eye" aria-pressed="false" title="Target view (X)"><span>Target<span class="ph-w"> view</span></span>' +
            '<span class="ph-eye-n" data-ph="eyen"></span><span class="ph-key">X' + PH_EYE_RING + '</span></button>' +
            (max ? '<span class="ph-print" title="Hold Z">Zoom<span class="ph-key">Z</span></span>' : '') + '</div>' +
            '<div class="ph-gauge" data-ph="gauge" aria-hidden="true"><div class="ph-gauge-fill" data-ph="gaugef"></div></div>' +
            '<div class="ph-lock" data-ph="lock" hidden>' + PH_ICON.lock + '</div>' +
            '<button type="button" class="ph-spin ph-print" data-ph="spin" aria-haspopup="dialog" aria-expanded="false"><span class="ph-spin-ball" data-ph="spinball"><span class="ph-spin-dot" data-ph="spind"></span></span>' +
            '<span class="ph-spin-text"><span class="ph-spin-l">Spin</span><span class="ph-spin-v" data-ph="spinv"></span></span></button>' +
            // The big picker: drag the dot anywhere inside the miscue ring, or take a preset.
            '<div class="ph-spinpop ph-glass" data-ph="spinpop" role="dialog" aria-label="Cue ball spin" hidden>' +
            '<div class="ph-spinpop-read ph-num" data-ph="spinr"></div>' +
            '<div class="ph-spinpop-body"><div class="ph-spinpop-ball" data-ph="spinbig" tabindex="0" role="group" aria-label="Where the cue strikes the ball. Press or drag to set it; arrow keys move it, Enter confirms">' +
            '<span class="ph-spinpop-ring"></span><span class="ph-spin-dot" data-ph="spinbigd"></span></div>' +
            '<div class="ph-spinpop-chips">' + PH_SPINS.map((p, i) => '<button type="button" class="ph-btn" data-ph-tip="' + i + '" aria-pressed="false">' + p.label + '</button>').join('') + '</div></div>' +
            '</div>' +
            '<div class="ph-hint" data-ph="hint"><span class="ph-dots" data-ph="hintd" aria-hidden="true" hidden><i></i><i></i><i></i></span><span data-ph="hintt"></span></div>' +
            '<div class="ph-cuenew ph-glass" role="status" data-ph="cuenew" hidden><span class="ph-cuenew-i">' + PH_ICON.cue + '</span>' +
            '<span class="ph-cuenew-t"><span class="ph-label">NEW CUE</span><span data-ph="cuenewn"></span></span>' +
            '<button type="button" class="ph-btn" data-ph="cuenewgo">Equip</button><button type="button" class="ph-btn is-icon" data-ph="cuenewx" aria-label="Dismiss">' + PH_ICON.close + '</button></div>' +
            '<div class="ph-cuenew ph-invite ph-glass" role="alertdialog" aria-label="Online challenge" data-ph="invite" hidden><span class="ph-cuenew-i">' + PH_ICON.net + '</span>' +
            '<span class="ph-cuenew-t"><span class="ph-label" data-ph="invitek"></span><span data-ph="invitet"></span></span>' +
            '<button type="button" class="ph-btn" data-ph="invitego">Accept</button><button type="button" class="ph-btn is-icon" data-ph="invitex" aria-label="Decline">' + PH_ICON.close + '</button></div>' +
            '<div class="ph-bihnote ph-label" data-ph="bihnote" hidden></div>' +
            // Vs CPU: the table waits behind PLAY until it is pressed.
            '<div class="ph-scrim ph-start-scrim" data-ph="start" hidden><div class="ph-start"><button type="button" class="ph-primary ph-label ph-start-go" data-ph="startgo">' +
            '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"></path></svg><span data-ph="startl">PLAY</span></button>' +
            '<span class="ph-start-sub" data-ph="startsub"></span></div></div>' +
            // Online: what each player just sent, under their card; the React tray.
            '<span class="ph-bubble" data-seat="1" data-ph="bubble1" role="status" aria-live="polite" hidden></span>' +
            '<span class="ph-bubble" data-seat="2" data-ph="bubble2" role="status" aria-live="polite" hidden></span>' +
            '<div class="ph-react ph-glass" role="dialog" aria-label="Send a reaction" data-ph="react" hidden>' +
            '<div class="ph-react-quick" role="group" aria-label="Quick reactions">' + PH_REACTIONS.map(r => '<button type="button" class="ph-react-q" data-ph-react="' + r + '">' + r + '</button>').join('') + '</div>' +
            '<form class="ph-react-form" data-ph="reactform"><input type="text" class="ph-react-in" maxlength="30" autocomplete="off" spellcheck="false" placeholder="Say something (30 max)" aria-label="Message, up to 30 characters" data-ph="reacti">' +
            '<button type="submit" class="ph-btn ph-react-send">Send</button></form></div>' +
            '<button type="button" class="ph-replace ph-print" data-ph="replace" hidden>' + PH_ICON.hand + '<span>Move<span class="ph-n"> cue</span> ball</span></button>' +
            '<div class="ph-mini ph-glass" data-ph="mini" hidden><span class="ph-mini-cap" data-ph="minicap"></span>' +
            '<div class="ph-mini-pad"><div class="ph-mini-table"></div>' + mini + '</div></div>' +
            // Snooker's colour chips: a 3 × 2 grid, each ball carrying its value.
            '<div class="ph-chips ph-glass" role="group" data-ph="chips" hidden><div class="ph-chips-grid" role="radiogroup" data-ph="chipgrid">' +
            // The grey "?": nothing nominated (folded), or back to following the aim (open).
            '<button type="button" role="radio" class="ph-chip ph-chip-q" data-ph="chipQ" aria-checked="false" aria-label="Follow my aim"><span>?</span></button>' +
            PH_SNK.map(b => '<button type="button" role="radio" class="ph-chip" data-ph-nom="' + b.id + '" aria-checked="false" aria-label="' + phCap(b.name) + ', ' + b.id + ' points"><span>' + b.id + '</span></button>').join('') +
            '</div><span class="ph-chips-cap" data-ph="chipcap"></span>' +
            '<div class="ph-mini-pad ph-chips-pad" data-ph="chippad" hidden><div class="ph-mini-table"></div>' + pad('data-ph-ccall') + '</div></div>' +
            '<div class="ph-scrim" data-ph="scrim" hidden><div class="ph-dialog" role="dialog" aria-label="Frame over" data-ph="dialog">' +
            '<div class="ph-dialog-head"><span class="ph-dialog-icon" data-ph="dlgi"></span><span style="display:flex;flex-direction:column;gap:2px">' +
            '<span class="ph-dialog-kicker ph-label" data-ph="dlgk"></span><span class="ph-dialog-title" data-ph="dlgt"></span></span></div>' +
            '<div class="ph-dialog-reason" data-ph="dlgr"></div>' +
            '<div class="ph-dialog-stats" data-ph="dlgstats" hidden></div>' +
            '<div class="ph-dialog-rec" data-ph="dlgrec"><span style="display:flex;flex-direction:column;gap:2px"><span class="ph-dialog-rec-l ph-label" data-ph="dlgrl"></span>' +
            '<span class="ph-dialog-rec-v ph-num" data-ph="dlgrv"></span></span><span class="ph-dialog-delta ph-label" data-ph="dlgd"></span></div>' +
            '<div class="ph-dialog-note" data-ph="dlgn">' + PH_ICON.chip + '<span data-ph="dlgnt"></span></div>' +
            '<div class="ph-dialog-actions"><button type="button" class="ph-primary ph-label" data-ph="dlgp"></button><button type="button" class="ph-btn" data-ph="dlgs"></button></div>' +
            '</div></div>' +
            // Snooker: the concede question.
            '<div class="ph-scrim" data-ph="cscrim" hidden><div class="ph-dialog is-alert" role="alertdialog" aria-label="Concede the frame" data-ph="cdlg">' +
            '<span class="ph-dialog-icon">' + PH_ICON.flag + '</span>' +
            '<span class="ph-cdlg-t"><span class="ph-dialog-title">Concede the frame?</span><span class="ph-dialog-reason" data-ph="cdlgt"></span></span>' +
            '<div class="ph-dialog-actions"><button type="button" class="ph-primary ph-label is-hot" data-ph="cdlgy">CONCEDE</button><button type="button" class="ph-btn" data-ph="cdlgn">Keep playing</button></div>' +
            '</div></div>' +
            '</div></div>';
    }

    // The Game mode sheet: Vs CPU with the difficulty list, 2 Players with its names, or Tournament.
    function phSheetHTML() {
        const diffs = PH_DIFFS.map(d => '<button type="button" role="radio" class="ph-sheet-diff" data-ph-diff="' + d.key + '" aria-checked="false">' +
            '<span class="ph-sheet-radio"><span></span></span><span class="ph-sheet-dt"><span class="ph-sheet-dn"><span>' + d.name + '</span>' +
            // The NOW chip rides on the name line, so the description keeps the full width.
            (d.key === 'adaptive' ? '<span class="ph-sheet-chip ph-label" data-ph="sheetchip"></span>' : '') +
            '</span><span class="ph-sheet-dd">' + d.desc + '</span></span></button>').join('');
        return '<div class="ph-sheet-scrim" data-ph="sheetscrim" hidden></div>' +
            '<div class="ph-sheet" role="dialog" aria-label="Game mode" data-ph="sheet" hidden>' +
            '<div class="ph-sheet-head"><span class="ph-sheet-title">Game mode</span><span class="ph-sheet-acts">' +
            '<button type="button" class="ph-btn is-icon ph-sheet-help" data-ph="sheethelp" aria-label="About this mode" aria-expanded="false" aria-controls="ph-sheet-pop" hidden>' + PH_ICON.info + '</button>' +
            '<button type="button" class="ph-btn is-icon" data-ph="sheetx" aria-label="Close">' + PH_ICON.close + '</button></span>' +
            '<div class="ph-sheet-pop" id="ph-sheet-pop" role="note" data-ph="sheetpop" hidden></div></div>' +
            '<div class="ph-sheet-games" role="radiogroup" aria-label="Game" data-ph="sheetgames">' + [['pool', '8-Ball'], ['nine', '9-Ball'], ['quick', 'Quick Fire']].map(g =>
                '<button type="button" role="radio" class="ph-sheet-mode" data-ph-game="' + g[0] + '" aria-checked="false"><span>' + g[1] + '</span></button>').join('') + '</div>' +
            '<div class="ph-sheet-modes" role="radiogroup" aria-label="Mode" data-ph="sheetmodes">' +
            '<button type="button" role="radio" class="ph-sheet-mode" data-ph-mode="cpu" aria-checked="false">' + PH_ICON.chip + '<span>Vs CPU</span></button>' +
            '<button type="button" role="radio" class="ph-sheet-mode" data-ph-mode="pvp" aria-checked="false">' + PH_ICON.people + '<span>2 Players</span></button>' +
            '<button type="button" role="radio" class="ph-sheet-mode" data-ph-mode="tour" aria-checked="false">' + PH_ICON.bracket + '<span>Tournament</span></button>' +
            '<button type="button" role="radio" class="ph-sheet-mode" data-ph-mode="net" aria-checked="false">' + PH_ICON.net + '<span>Online</span></button></div>' +
            '<div class="ph-sheet-cpu" data-ph="sheetcpu"><div class="ph-sheet-l ph-label">CPU DIFFICULTY</div>' +
            '<div class="ph-sheet-diffs" role="radiogroup" aria-label="CPU difficulty">' + diffs + '</div>' +
            '<div class="ph-sheet-note" data-ph="sheetnote" hidden></div></div>' +
            '<div class="ph-sheet-pvp" data-ph="sheetquick" hidden><div class="ph-sheet-note" data-ph="sheetqinfo"></div><button type="button" class="ph-primary ph-label" data-ph="sheetqgo">START QUICK FIRE</button></div>' +
            '<div class="ph-sheet-pvp" data-ph="sheettour" hidden>' +
            '<button type="button" class="ph-primary ph-label is-two" data-ph="sheettourgo"><span data-ph="sheettourcta">SET UP TOURNAMENT</span><span class="ph-primary-sub" data-ph="sheettoursub"></span></button>' +
            '<div class="ph-sheet-links"><button type="button" class="ph-btn" data-ph="sheetcab">' + PH_ICON.cup + '<span>Trophy cabinet</span></button>' +
            '<button type="button" class="ph-btn is-hot" data-ph="sheetabandon" hidden><span>Abandon</span></button></div></div>' +
            '<div class="ph-sheet-pvp" data-ph="sheetpvp" hidden>' +
            '<div class="ph-sheet-names">' + [1, 2].map(seat => '<label class="ph-sheet-name"><span class="ph-sheet-l ph-label">PLAYER ' + seat + '</span>' +
                '<input type="text" class="ph-sheet-input" maxlength="16" autocomplete="off" spellcheck="false" data-ph="sheetp' + seat + '" aria-label="Player ' + seat + ' name"></label>').join('') + '</div>' +
            '<div data-ph="sheetrules"></div><button type="button" class="ph-primary ph-label" data-ph="sheetstart">START 2-PLAYER FRAME</button></div>' +
            // Online: the servers found, the server, its status, then what phNetBodyHTML lists.
            '<div class="ph-sheet-pvp ph-sheet-net" data-ph="sheetnet" hidden><div data-ph="sheetnetfind"></div><div class="ph-net-srv"><label class="ph-sheet-name"><span class="ph-sheet-l ph-label">SERVER</span>' +
            '<input type="text" class="ph-sheet-input" maxlength="120" autocomplete="off" spellcheck="false" placeholder="e.g. 172.16.3.132" data-ph="sheetnetsrv" aria-label="Pool server address"></label>' +
            '<button type="button" class="ph-btn ph-net-go" data-ph="sheetnetgo">Connect</button></div>' +
            '<div class="ph-net-st" role="status" data-ph="sheetnetst"></div><div class="ph-net-body" data-ph="sheetnetbody"></div></div>' +
            '</div>';
    }

    // A tournament match: "CITY OPEN" over "Semi-final · race to 2", and a FRAME n pill.
    function phTourHeadHTML() {
        return '<div class="ph-tourhead" data-ph="tourhead" hidden><span class="ph-tourhead-t"><span class="ph-tourhead-k ph-label" data-ph="tourk"></span>' +
            '<span class="ph-tourhead-n" data-ph="tourn"></span></span><span class="ph-tourhead-f ph-label" data-ph="tourf"></span></div>';
    }

    function phHandoffHTML() {
        return '<div class="ph-handoff" data-ph="handoff" hidden><span class="ph-handoff-icon">' + PH_ICON.swap + '</span>' +
            '<span class="ph-handoff-text"><span class="ph-handoff-to" data-ph="hot"></span><span class="ph-handoff-from" data-ph="hof"></span></span>' +
            '<button type="button" class="ph-primary ph-label" data-ph="ready"></button></div>';
    }

    // on: the controller's handlers by name (poolOn in pool-game.js); a missing one is a no-op.
    function phBuild(root, opts) {
        const o = opts || {}, max = o.layout === 'max', on = o.on || {};
        const cards = phCardHTML(1, max) + '<div class="ph-frames"><span class="ph-frames-n" data-ph="frames">0–0</span><span class="ph-frames-l ph-label" data-ph="framesl">FRAMES</span>' +
            '<button type="button" class="ph-helpq" data-ph="helpq" aria-haspopup="dialog" aria-expanded="false" aria-label="Help: controls" title="Help (?)">?</button></div>' + phCardHTML(2, max);
        let html;
        if (max) {
            // The cue button rides beside the title (or a tournament's head), where there is room.
            html = '<div class="ph-top"><div class="ph-lead"><div class="ph-title" data-ph="title">' + (o.title || '8-Ball Pool') + '</div>' + phTourHeadHTML() +
                '<button type="button" class="ph-btn is-icon" data-ph="cue" aria-haspopup="dialog">' + PH_ICON.cue + '</button></div><div class="ph-cards">' + cards + '</div>' +
                '<div class="ph-actions"><span class="ph-trophy" data-ph="trophy">' + PH_ICON.cup + '<span class="ph-num" data-ph="trophies">0</span></span>' +
                '<button type="button" class="ph-btn" data-ph="mode" aria-haspopup="dialog">' + PH_ICON.people + '<span data-ph="model"></span></button>' +
                '<button type="button" class="ph-btn is-icon" data-ph="reset" aria-label="Reset rack" title="Reset rack">' + PH_ICON.reset + '</button>' +
                '<button type="button" class="ph-btn is-icon" data-ph="reactbtn" aria-haspopup="dialog" aria-label="React" title="React" hidden>' + PH_ICON.chat + '</button>' +
                '<button type="button" class="ph-btn" data-ph="bracket" hidden>' + PH_ICON.bracket + '<span>Bracket</span></button>' +
                '<button type="button" class="ph-btn is-icon" data-ph="pause" aria-label="Pause" title="Pause" hidden>' + PH_ICON.pause + '</button>' +
                '<button type="button" class="ph-btn is-icon" data-ph="max" aria-label="Exit full view" title="Exit full view">' + PH_ICON.exit + '</button></div></div>' +
                phTrackHTML() + phViewHTML(true) + phHandoffHTML() + phSheetHTML() + PH_CUES_ROOT + PH_HELP_ROOT;
        } else {
            html = phTourHeadHTML() + '<div class="ph-cards">' + cards + '</div>' + phTrackHTML() + phViewHTML(false) +
                '<div class="ph-foot" data-ph="foot">' +
                '<button type="button" class="ph-btn" data-ph="mode" aria-haspopup="dialog">' + PH_ICON.people + '<span data-ph="model"></span></button>' +
                '<button type="button" class="ph-btn" data-ph="reset">' + PH_ICON.reset + '<span>Reset</span></button>' +
                '<button type="button" class="ph-btn" data-ph="reactbtn" aria-haspopup="dialog" hidden>' + PH_ICON.chat + '<span>React</span></button>' +
                '<button type="button" class="ph-btn" data-ph="bracket" hidden>' + PH_ICON.bracket + '<span>Bracket</span></button>' +
                '<button type="button" class="ph-btn" data-ph="pause" hidden>' + PH_ICON.pause + '<span>Pause</span></button>' +
                '<button type="button" class="ph-btn" data-ph="max">' + PH_ICON.max + '<span>Max</span></button></div>' +
                phHandoffHTML() + phSheetHTML() + PH_CUES_ROOT + PH_HELP_ROOT;
        }
        const el = document.createElement('div');
        el.className = 'pool-hud';
        el.setAttribute('data-layout', max ? 'max' : 'compact');
        el.innerHTML = html;
        root.appendChild(el);

        const q = (sel, scope) => (scope || el).querySelector(sel);
        const ref = n => q('[data-ph="' + n + '"]');
        const hud = { el, layout: max ? 'max' : 'compact', last: {}, theme: null };
        ['view', 'canvas', 'frames', 'trophies', 'cam', 'cam2d', 'cam3d', 'cam2dl', 'cam3dl', 'pill', 'pillt', 'toast', 'toastt', 'toasts',
            'lean', 'leanv', 'leanf', 'leant', 'leani', 'stop0', 'stop1', 'stop2', 'keys', 'eye', 'eyen', 'eye2', 'eye2n', 'gauge', 'gaugef', 'lock', 'spin', 'spind', 'spinv', 'spinball', 'spinpop', 'spinr', 'spinbig', 'spinbigd',
            'hint', 'hintt', 'hintd', 'bihnote', 'replace',
            'mini', 'minicap', 'scrim', 'dialog', 'dlgi', 'dlgk', 'dlgt', 'dlgr', 'dlgrec', 'dlgrl', 'dlgrv', 'dlgd', 'dlgn', 'dlgnt', 'dlgp', 'dlgs',
            'foot', 'mode', 'model', 'reset', 'max', 'handoff', 'hot', 'hof', 'ready',
            'framesl', 'sheetgames', 'sheetmodes', 'sheetquick', 'sheetqinfo', 'sheetqgo', 'sheet', 'sheetscrim', 'sheetx', 'sheetchip', 'sheetcpu', 'sheetpvp', 'sheetnote', 'sheetstart', 'sheetp1', 'sheetp2', 'sheetrules', 'sheethelp', 'sheetpop',
            'sheettour', 'sheettourgo', 'sheettourcta', 'sheettoursub', 'sheetcab', 'sheetabandon', 'bracket', 'pause', 'tourhead', 'tourk', 'tourn', 'tourf', 'title', 'trophy',
            'toastacts', 'track', 'trred', 'trreds', 'trdots', 'trsnk', 'trconcede', 'trrem', 'trlive', 'chips', 'chipgrid', 'chipQ', 'chipcap', 'chippad', 'dlgstats', 'cscrim', 'cdlg', 'cdlgt', 'cdlgy', 'cdlgn',
            'cue', 'cues', 'cuenew', 'cuenewn', 'cuenewgo', 'cuenewx', 'helpq', 'ctrls',
            'sheetnet', 'sheetnetfind', 'sheetnetsrv', 'sheetnetgo', 'sheetnetst', 'sheetnetbody', 'invite', 'invitek', 'invitet', 'invitego', 'invitex',
            'bubble1', 'bubble2', 'react', 'reactform', 'reacti', 'reactbtn', 'start', 'startgo', 'startl', 'startsub'].forEach(n => { hud[n] = ref(n); });
        if (o.canvas) { hud.canvas.replaceWith(o.canvas); o.canvas.classList.add('ph-canvas'); hud.canvas = o.canvas; }
        hud.cards = [1, 2].map(seat => {
            const c = q('.ph-card[data-seat="' + seat + '"]');
            const r = n => q('[data-ph="' + n + '"]', c);
            return { el: c, name: r('name'), tag: r('tag'), rec: r('rec'), group: r('group'), open: r('open'), openl: r('openl'), openb: r('openb'), clock: r('clock'), l3: r('l3'), score: r('score'), dots: [] };
        });
        hud.miniButtons = Array.prototype.slice.call(el.querySelectorAll('[data-ph-call]'));

        const fire = (name, arg) => { if (typeof on[name] === 'function') on[name](arg); };
        hud.cam2d.addEventListener('click', () => fire('camera', '2d'));
        hud.cam3d.addEventListener('click', () => fire('camera', '3d'));
        hud.leani.addEventListener('input', e => fire('lean', +e.target.value));
        PH_LEAN_STOPS.forEach((v, i) => hud['stop' + i].addEventListener('click', () => fire('lean', v)));
        hud.eye.addEventListener('click', () => fire('eye'));
        hud.eye2.addEventListener('click', () => fire('eye'));
        // Spin: dragging the small ball's dot moves the tip; a click (no drag) opens the big
        // picker, where a press puts the dot under the pointer at once. Both map the pointer
        // onto the ball face (radius R), clamped to the miscue ring.
        const tipAt = (el, e) => {
            const b = el.getBoundingClientRect(), r = b.width / 2 || 1;
            return phClampTip((e.clientX - b.left - r) / r, -(e.clientY - b.top - r) / r);
        };
        let spinDrag = null, spinDragged = false;
        const spinDown = (el, immediate) => e => {
            if (e.button) return;
            spinDrag = { el, x: e.clientX, y: e.clientY, moved: immediate };
            try { el.setPointerCapture(e.pointerId); } catch (_) {}
            if (immediate) fire('tip', tipAt(el, e));
            e.preventDefault();
        };
        const spinMove = e => {
            if (!spinDrag || e.currentTarget !== spinDrag.el) return;
            if (!spinDrag.moved && Math.hypot(e.clientX - spinDrag.x, e.clientY - spinDrag.y) < 3) return;
            spinDrag.moved = true;
            fire('tip', tipAt(spinDrag.el, e));
        };
        const spinUp = e => {
            if (!spinDrag || e.currentTarget !== spinDrag.el) return;
            // A drag on the small ball is not also a click that opens the picker.
            spinDragged = spinDrag.moved && spinDrag.el === hud.spinball;
            // Letting go on the big ball is the choice: it confirms and closes.
            const big = spinDrag.el === hud.spinbig && e.type === 'pointerup';
            spinDrag = null;
            if (big) fire('spinClose');
        };
        [[hud.spinball, false], [hud.spinbig, true]].forEach(([el, now]) => {
            el.addEventListener('pointerdown', spinDown(el, now));
            el.addEventListener('pointermove', spinMove);
            el.addEventListener('pointerup', spinUp);
            el.addEventListener('pointercancel', spinUp);
        });
        hud.spin.addEventListener('click', () => { if (spinDragged) { spinDragged = false; return; } fire('spinToggle'); });
        hud.spinbig.addEventListener('keydown', e => {
            // Arrows nudge the tip; Enter (or Space) confirms, Esc closes: both keep the tip.
            if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { fire('spinClose'); hud.spin.focus(); e.preventDefault(); e.stopPropagation(); return; }
            const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
            if (!d) return;
            e.preventDefault(); e.stopPropagation();
            fire('tipStep', { x: d[0] * 0.05, y: d[1] * 0.05 });
        });
        hud.tipButtons = Array.prototype.slice.call(el.querySelectorAll('[data-ph-tip]'));
        hud.tipButtons.forEach(b => b.addEventListener('click', () => {
            const p = PH_SPINS[+b.getAttribute('data-ph-tip')];
            fire('tip', { x: p.x, y: p.y });
            fire('spinClose');
        }));
        hud.mode.addEventListener('click', () => fire('mode'));
        hud.reset.addEventListener('click', () => fire('reset'));
        hud.max.addEventListener('click', () => fire('max'));
        hud.ready.addEventListener('click', () => fire('ready'));
        hud.replace.addEventListener('click', () => fire('replace'));
        hud.dlgp.addEventListener('click', () => fire('primary'));
        hud.dlgs.addEventListener('click', () => fire('secondary'));
        hud.miniButtons.forEach(b => b.addEventListener('click', () => fire('call', +b.getAttribute('data-ph-call'))));
        // Snooker: the chips, the choice after a foul, Concede and its question.
        hud.chipButtons = Array.prototype.slice.call(el.querySelectorAll('[data-ph-nom]'));
        hud.chipButtons.forEach(b => {
            // The balls' colours are materials, the same in every theme.
            const id = +b.getAttribute('data-ph-nom'), s = b.firstChild;
            s.style.background = phDotStyle(id, 'snooker');
            s.style.color = phInkOn(pgBallLook('snooker', id).colour);
            b.addEventListener('click', () => fire('nominate', id));
        });
        hud.chipQ.addEventListener('click', () => fire('nominate', -1));
        hud.chipCallButtons = Array.prototype.slice.call(el.querySelectorAll('[data-ph-ccall]'));
        hud.chipCallButtons.forEach(b => b.addEventListener('click', () => fire('call', +b.getAttribute('data-ph-ccall'))));
        hud.toastacts.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-ph-choose]'); if (b) fire('choose', b.getAttribute('data-ph-choose')); });
        hud.trconcede.addEventListener('click', () => fire('concede'));
        hud.cdlgy.addEventListener('click', () => fire('concedeYes'));
        hud.cdlgn.addEventListener('click', () => fire('concedeNo'));
        hud.cdlg.addEventListener('keydown', e => { if (e.key === 'Escape') { fire('concedeNo'); e.preventDefault(); e.stopPropagation(); } });
        // The Game mode sheet.
        hud.modeButtons = Array.prototype.slice.call(el.querySelectorAll('[data-ph-mode]'));
        hud.diffButtons = Array.prototype.slice.call(el.querySelectorAll('[data-ph-diff]'));
        hud.modeButtons.forEach(b => b.addEventListener('click', () => fire('sheetTab', b.getAttribute('data-ph-mode'))));
        hud.diffButtons.forEach(b => b.addEventListener('click', () => fire('difficulty', b.getAttribute('data-ph-diff'))));
        hud.gameButtons = Array.prototype.slice.call(el.querySelectorAll('[data-ph-game]'));
        hud.gameButtons.forEach(b => b.addEventListener('click', () => fire('sheetGame', b.getAttribute('data-ph-game'))));
        hud.sheetqgo.addEventListener('click', () => fire('startQuick'));
        hud.sheetx.addEventListener('click', () => fire('sheetClose'));
        // The ⓘ popover is the HUD's own: a click elsewhere in the sheet or Esc closes it.
        hud.helpPop = on => { hud.helpOpen = on; phShow(hud.sheetpop, on); hud.sheethelp.setAttribute('aria-expanded', on ? 'true' : 'false'); };
        hud.sheethelp.addEventListener('click', () => hud.helpPop(!hud.helpOpen));
        hud.sheet.addEventListener('click', e => { if (hud.helpOpen && !hud.sheetpop.contains(e.target) && !hud.sheethelp.contains(e.target)) hud.helpPop(false); });
        hud.sheet.addEventListener('keydown', e => { if (e.key === 'Escape' && hud.helpOpen) { hud.helpPop(false); hud.sheethelp.focus(); e.preventDefault(); e.stopPropagation(); } });
        hud.sheetscrim.addEventListener('click', () => fire('sheetClose'));
        hud.sheetstart.addEventListener('click', () => fire('startPvp'));
        hud.sheet.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-ph-rule]'); if (b && !b.disabled) fire('matchRule', b.getAttribute('data-ph-rule')); });
        [1, 2].forEach(seat => {
            const inp = hud['sheetp' + seat];
            inp.addEventListener('input', () => fire('pvpName', { seat, value: inp.value }));
            // Enter in a name starts the frame, as the button does.
            inp.addEventListener('keydown', e => { if (e.key === 'Enter') { fire('startPvp'); e.preventDefault(); } });
        });
        hud.sheettourgo.addEventListener('click', () => fire('tourGo'));
        hud.sheetcab.addEventListener('click', () => fire('tourCabinet'));
        hud.sheetabandon.addEventListener('click', () => fire('tourAbandon'));
        hud.bracket.addEventListener('click', () => fire('tourBracket'));
        hud.pause.addEventListener('click', () => fire('tourPause'));
        hud.sheet.addEventListener('keydown', e => { if (e.key === 'Escape') { fire('sheetClose'); hud.mode.focus(); e.preventDefault(); e.stopPropagation(); } });
        // The cue collection and the "New cue" notice.
        if (hud.cue) hud.cue.addEventListener('click', () => fire('cues'));
        hud.cues.addEventListener('click', e => {
            const t = e.target.closest && e.target.closest('[data-ph-equip], [data-ph-cuesx], [data-ph-cuef]');
            if (!t) return;
            if (t.hasAttribute('data-ph-cuesx')) fire('cuesClose');
            else if (t.hasAttribute('data-ph-cuef')) fire('cueFilter', t.getAttribute('data-ph-cuef'));
            else fire('cueEquip', t.getAttribute('data-ph-equip'));
        });
        hud.cues.addEventListener('keydown', e => { if (e.key === 'Escape') { fire('cuesClose'); e.preventDefault(); e.stopPropagation(); } });
        // Controls help: the frames column's "?", closed by its ✕, Esc or the button again.
        hud.helpq.addEventListener('click', () => fire('help'));
        hud.ctrls.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-ph-helpx]')) fire('helpClose'); });
        hud.ctrls.addEventListener('keydown', e => { if (e.key === 'Escape') { fire('helpClose'); e.preventDefault(); e.stopPropagation(); } });
        hud.cuenewgo.addEventListener('click', () => fire('cueEquip', hud.cueNewId));
        hud.cuenewx.addEventListener('click', () => fire('cueNewX'));
        // Online: the server field (Enter connects), Connect / Disconnect, the list's buttons, the invite.
        hud.sheetnetsrv.addEventListener('input', () => fire('netServer', hud.sheetnetsrv.value));
        hud.sheetnetsrv.addEventListener('keydown', e => { if (e.key === 'Enter') { fire('netServer', hud.sheetnetsrv.value); fire('netConnect'); e.preventDefault(); } });
        hud.sheetnetgo.addEventListener('click', () => fire(hud.netOn ? 'netDisconnect' : 'netConnect'));
        hud.sheetnet.addEventListener('click', e => {
            const b = e.target.closest && e.target.closest('[data-ph-net]');
            if (!b || b.disabled) return;
            const act = b.getAttribute('data-ph-net'), id = b.getAttribute('data-id');
            const map = { challenge: 'netChallenge', accept: 'netAccept', decline: 'netDecline', cancel: 'netCancel', leave: 'netLeave', bo: 'netBestOf', join: 'netJoin', find: 'netFind', trust: 'netTrust' };
            if (map[act]) fire(map[act], act === 'bo' ? +id : id);
        });
        // Online reactions: the button, a quick one, or a message (Enter sends, Esc closes).
        hud.startgo.addEventListener('click', () => fire('start'));
        hud.reactbtn.addEventListener('click', () => fire('react'));
        hud.react.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-ph-react]'); if (b) fire('reactSend', b.getAttribute('data-ph-react')); });
        hud.reactform.addEventListener('submit', e => { e.preventDefault(); const v = hud.reacti.value; hud.reacti.value = ''; fire('reactSend', v); });
        hud.reacti.addEventListener('keydown', e => { if (e.key === 'Escape') { fire('reactClose'); hud.reactbtn.focus(); e.preventDefault(); e.stopPropagation(); } });
        hud.invitego.addEventListener('click', () => fire('netAccept', hud.inviteId));
        hud.invitex.addEventListener('click', () => fire('netDecline', hud.inviteId));
        return hud;
    }

    // Writes only on change, so a 60 Hz render costs nothing when nothing moved.
    function phSet(hud, key, value, apply) {
        if (hud.last[key] === value) return;
        hud.last[key] = value;
        apply(value);
    }
    const phShow = (el, on) => { if (el) el.hidden = !on; };

    // Dark or light ink on a ball's colour: whichever reads better (WCAG relative luminance).
    function phInkOn(hex) {
        const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
        if (!m) return '#ffffff';
        const lin = v => { const c = parseInt(v, 16) / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
        const L = 0.2126 * lin(m[1]) + 0.7152 * lin(m[2]) + 0.0722 * lin(m[3]);
        return (L + 0.05) / 0.05 > 1.05 / (L + 0.05) ? '#101214' : '#ffffff';
    }
    function phDotStyle(id, game) {
        const look = pgBallLook(game, id), c = look.colour;
        const hi = 'radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.75) 0%, rgba(255, 255, 255, 0) 48%)';
        return look.stripe
            ? hi + ', linear-gradient(180deg, ' + PG_IVORY + ' 0%, ' + PG_IVORY + ' 28%, ' + c + ' 28%, ' + c + ' 72%, ' + PG_IVORY + ' 72%, ' + PG_IVORY + ' 100%)'
            : hi + ', ' + c;
    }

    function phRender(hud, vm) {
        const s = (k, v, f) => phSet(hud, k, v, f);
        s('game', vm.game, v => hud.el.setAttribute('data-game', v));
        if (hud.cue) s('cuel', vm.cueName, v => { hud.cue.title = 'Cue: ' + v; hud.cue.setAttribute('aria-label', 'Cue: ' + v + '. Open the cue collection'); });
        const iv = vm.invite || { show: false };
        s('invite', iv.show ? iv.id + '|' + iv.title + '|' + iv.text : '', () => {
            phShow(hud.invite, iv.show); hud.invitek.textContent = iv.show ? iv.title : ''; hud.invitet.textContent = iv.show ? iv.text : ''; hud.inviteId = iv.show ? iv.id : null;
        });
        s('cuenew', vm.cueNew, v => { phShow(hud.cuenew, !!v); hud.cuenewn.textContent = v ? pqById(v).name : ''; hud.cueNewId = v; });
        // The collection is rebuilt when its model changes (poolCueModel is cached until then).
        s('cues', vm.cues, m => {
            const was = !hud.cues.hidden;
            phShow(hud.cues, !!m);
            if (!m) { hud.cues.innerHTML = ''; return; }
            // A new filter starts at the top, with focus kept on its button.
            const top = hud.cues.querySelector('.ph-cues-list'), y = top && hud.cueF === m.filter ? top.scrollTop : 0, a = document.activeElement, fk = a && a.getAttribute && a.getAttribute('data-ph-cuef');
            hud.cueF = m.filter;
            hud.cues.innerHTML = phCuesHTML(m);
            phCuesDraw(hud.cues, m.game);
            if (fk) hud.cues.querySelector('[data-ph-cuef="' + fk + '"]').focus();
            if (was) hud.cues.querySelector('.ph-cues-list').scrollTop = y; else hud.cues.querySelector('[data-ph-cuesx]').focus();
        });
        s('help', vm.help ? vm.game : '', g => {
            // Closing with focus inside hands it back to the "?".
            if (!g && hud.ctrls.contains(document.activeElement)) hud.helpq.focus();
            phShow(hud.ctrls, !!g);
            hud.helpq.setAttribute('aria-expanded', g ? 'true' : 'false');
            hud.ctrls.innerHTML = g ? phHelpHTML(g) : '';
            if (g) hud.ctrls.querySelector('[data-ph-helpx]').focus();
        });
        vm.cards.forEach((c, i) => {
            const r = hud.cards[i], k = 'c' + i + '.';
            s(k + 'name', c.name, v => { r.name.textContent = v; });
            s(k + 'rec', c.rec, v => { r.rec.textContent = v; });
            if (r.score) s(k + 'score', c.score || '', v => { r.score.textContent = v; });
            if (r.l3) {
                // The widget's column shows the short form (YOUR CHOICE → CHOICE) where there is one.
                s(k + 'l3', vm.game === 'snooker' || vm.game === 'quick' ? c.tag : '', v => {
                    const sh = PH_SNK_SHORT[v];
                    r.l3.textContent = '';
                    if (!sh) { r.l3.textContent = v; return; }
                    const long = document.createElement('span'), short = document.createElement('span');
                    long.className = 'ph-l3-long'; long.textContent = v; short.className = 'ph-l3-short'; short.textContent = sh;
                    r.l3.append(long, short);
                });
                s(k + 'l3hot', !!c.tagHot, v => r.l3.classList.toggle('is-hot', v));
            }
            if (r.tag) {
                s(k + 'tag', c.tag + '|' + c.tagShort, () => {
                    r.tag.textContent = '';
                    if (!c.tagShort) { r.tag.textContent = c.tag; return; }
                    const long = document.createElement('span'), short = document.createElement('span');
                    long.className = 'ph-tag-long'; long.textContent = c.tag;
                    short.className = 'ph-tag-short'; short.textContent = c.tagShort;
                    r.tag.append(long, short);
                });
                s(k + 'tagHot', c.tagHot, v => r.tag.classList.toggle('is-hot', v));
                s(k + 'tagPulse', c.tagPulse, v => r.tag.classList.toggle('is-pulse', v));
                // A name cut off beside the tag gets the short tag (TO SHOOT → SHOOT); measured on change,
                // a theme's font (Cyberpunk's is wider) and a web font finishing its load included.
                s(k + 'fit', c.name + '|' + c.tag + '|' + hud.el.clientWidth + '|' + getComputedStyle(r.name).fontFamily + '|' + (document.fonts ? document.fonts.status : ''), () => {
                    r.el.classList.remove('is-tight');
                    if (c.tagShort && r.name.scrollWidth > r.name.clientWidth + 1) r.el.classList.add('is-tight');
                });
            }
            s(k + 'active', c.active, v => r.el.classList.toggle('is-active', v));
            s(k + 'hot', c.hot, v => r.el.classList.toggle('is-hot', v));
            s(k + 'clock', c.clock, v => { r.clock.style.width = v + '%'; });
            s(k + 'open', c.open, v => { phShow(r.open, v); phShow(r.group, !v); });
            const ids = c.group.map(d => d.id).join();
            // A new group rebuilds the dots, each drawn potted or not, and resets the per-dot cache:
            // the old frame's values would match and skip the update, leaving a potted ball lit.
            s(k + 'ids', ids, () => {
                r.group.innerHTML = c.group.map(d => '<i class="ph-dot' + (d.down ? ' is-down' : '') + '" style="background:' + phDotStyle(d.id, vm.game) + '"></i>').join('');
                r.dots = Array.prototype.slice.call(r.group.children);
                for (let j = 0; j < 7; j++) delete hud.last[k + 'down' + j];
                c.group.forEach((d, j) => { hud.last[k + 'down' + j] = d.down; });
            });
            // For screen readers, and anyone who can't tell the colours apart: left and down, by number.
            const left = c.group.filter(d => !d.down).map(d => d.id), gone = c.group.filter(d => d.down).map(d => d.id);
            s(k + 'grpLabel', c.group.length ? (vm.game === 'nine' ? 'Balls' : c.group[0].id < 8 ? 'Solids' : 'Stripes') + ': ' + (left.length ? left.join(', ') + ' on the table' : 'all down') + (gone.length ? '; ' + gone.join(', ') + ' potted' : '') : '',
                v => r.group.setAttribute('aria-label', v));
            s(k + 'openLabel', c.potted.length ? 'Open table; potted ' + c.potted.join(', ') : 'Open table', v => r.open.setAttribute('aria-label', v));
            s(k + 'openl', c.potted.length ? (c.potted.length > 3 ? '' : 'Potted') : 'Open table', v => { r.openl.textContent = v; phShow(r.openl, !!v); });
            s(k + 'openb', c.potted.join(), () => { r.openb.innerHTML = c.potted.map(id => '<i class="ph-dot" style="background:' + phDotStyle(id, vm.game) + '"></i>').join(''); });
            c.group.forEach((d, j) => s(k + 'down' + j, d.down, v => r.dots[j] && r.dots[j].classList.toggle('is-down', v)));
        });
        s('frames', vm.frames, v => { hud.frames.textContent = v; });
        s('framesl', vm.framesLabel || 'FRAMES', v => { hud.framesl.textContent = v; });
        if (hud.trophies) s('trophies', vm.trophies, v => { hud.trophies.textContent = v; });

        s('cam.show', vm.cam.show, v => phShow(hud.cam, v));
        s('cam.is3d', vm.cam.is3d, v => {
            hud.cam3d.setAttribute('aria-pressed', v ? 'true' : 'false');
            hud.cam2d.setAttribute('aria-pressed', v ? 'false' : 'true');
            hud.view.classList.toggle('is-2d', !v);
        });
        // "2D · AUTO": the suffix is its own span, so a narrow panel can drop it.
        s('cam.l2', vm.cam.label2d, v => {
            const i = v.indexOf(' · ');
            hud.cam2dl.textContent = i === -1 ? v : v.slice(0, i);
            if (i !== -1) { const more = document.createElement('span'); more.className = 'ph-cam-more'; more.textContent = v.slice(i); hud.cam2dl.appendChild(more); }
        });
        s('cam.l3', vm.cam.label3d, v => { hud.cam3dl.textContent = v; });
        s('pill.show', vm.pill.show, v => phShow(hud.pill, v));
        s('pill.text', vm.pill.text + '|' + (vm.pill.spots || ''), () => {
            const sp = vm.pill.spots;
            hud.pill.classList.toggle('has-spots', !!sp);
            if (sp) hud.pillt.innerHTML = sp.map(id => '<i class="ph-spot' + (id < 0 ? '' : ' is-full') + '"' + (id > 0 ? ' style="background:' + phDotStyle(id, vm.game) + '"' : '') + '></i>').join('');
            else hud.pillt.textContent = vm.pill.text;
        });

        s('toast.show', vm.toast.show, v => phShow(hud.toast, v));
        if (vm.toast.show) {
            s('toast.foul', !!vm.toast.foul, v => hud.toast.classList.toggle('is-foul', v));
            s('toast.title', vm.toast.title, v => { hud.toastt.textContent = v; });
            s('toast.sub', vm.toast.sub || '', v => { hud.toasts.textContent = v; });
        }
        // The choice after a foul (snooker): 44 px buttons, the first primary. A long label
        // ("Make Ayesha play again") falls back to its short form when the row would overflow.
        const acts = vm.toast.show ? vm.toast.choices || [] : [];
        s('toast.acts', acts.map(a => a.id + ':' + a.label).join('|') + '|' + (vm.toast.chooser || ''), () => {
            hud.toastacts.innerHTML = acts.map(a => '<button type="button" data-ph-choose="' + a.id + '" class="' + (a.primary ? 'ph-primary' : 'ph-btn') + (a.label.length > 12 ? ' is-grow' : '') + '">' +
                '<span class="ph-act-l">' + a.label + '</span><span class="ph-act-s">' + (a.short || a.label) + '</span></button>').join('');
            hud.toastacts.setAttribute('aria-label', vm.toast.chooser || 'Choose how play continues');
            phShow(hud.toastacts, acts.length > 0);
            delete hud.last['toast.fit'];
        });
        if (acts.length) s('toast.fit', hud.el.clientWidth, () => {
            hud.toastacts.classList.remove('is-tight');
            if (hud.toastacts.scrollWidth > hud.toastacts.clientWidth + 1) hud.toastacts.classList.add('is-tight');
        });

        // Snooker's tracker row.
        const tr = vm.track;
        s('track.show', !!tr.show, v => phShow(hud.track, v));
        if (tr.show) {
            s('track.reds', tr.reds, v => { hud.trreds.innerHTML = '<span class="ph-track-word">REDS </span>× ' + v; hud.trreds.setAttribute('aria-hidden', 'true'); hud.trred.classList.toggle('is-down', !v); });
            s('track.redc', 1, () => { hud.trred.style.background = phDotStyle(8, 'snooker'); });
            s('track.dots', tr.dots.map(d => d.id + (d.down ? 'd' : '') + (d.on ? 'o' : '')).join(), () => {
                hud.trdots.innerHTML = tr.dots.map(d => '<i class="ph-track-dot' + (d.down ? ' is-down' : '') + (d.on ? ' is-on' : '') + '" style="background:' + phDotStyle(d.id, 'snooker') + '"></i>').join('');
            });
            s('track.aria', tr.aria, v => hud.trdots.setAttribute('aria-label', v));
            s('track.snk', tr.snookers, v => { phShow(hud.trsnk, v > 0); hud.trsnk.textContent = 'SNOOKERS REQ. ' + v; hud.track.classList.toggle('is-snk', v > 0); });
            s('track.concede', !!tr.concede, v => phShow(hud.trconcede, v));
            s('track.rem', tr.rem, v => { hud.trrem.textContent = v; });
            if (tr.say !== null && tr.say !== undefined) s('track.say', tr.say, v => { hud.trlive.textContent = v; });
        }
        // Snooker's colour chips.
        const ch = vm.chips;
        s('chips.show', !!ch.show, v => { phShow(hud.chips, v); hud.view.classList.toggle('is-nominating', v); });
        s('chips.fold', !!(ch.show && ch.folded), v => { hud.chips.toggleAttribute('data-fold', v); hud.view.classList.toggle('is-nomfold', v); });
        s('chips.pad', !!(ch.show && ch.pad), v => { phShow(hud.chippad, v); hud.chips.toggleAttribute('data-pad', v); hud.view.classList.toggle('is-nompad', v); });
        s('maxbars', !!vm.maxBars, v => hud.el.toggleAttribute('data-bars', v));
        if (ch.show) {
            s('chips.label', ch.label, v => { hud.chips.setAttribute('aria-label', v); hud.chipgrid.setAttribute('aria-label', v); });
            s('chips.state', ch.items.map(it => (it.live ? 1 : 0) + '' + (it.checked ? 1 : 0)).join(''), () => hud.chipButtons.forEach((b, i) => {
                const it = ch.items[i];
                b.disabled = !it.live;
                b.setAttribute('aria-checked', it.checked ? 'true' : 'false');
            }));
            s('chips.auto', !!ch.auto, v => hud.chipQ.setAttribute('aria-checked', v ? 'true' : 'false'));
            s('chips.cap', ch.caption, v => { hud.chipcap.textContent = v; });
            s('chips.called', ch.called === undefined ? -1 : ch.called, v => hud.chipCallButtons.forEach((b, i) => b.setAttribute('aria-pressed', i === v ? 'true' : 'false')));
            s('chips.tone', ch.tone || '', v => { hud.chips.className = 'ph-chips ph-glass' + (v ? ' is-' + v : ''); });
        }
        const cq = vm.concede;
        s('concede.show', !!cq.show, v => phShow(hud.cscrim, v));
        if (cq.show) s('concede.text', cq.text, v => { hud.cdlgt.textContent = v; });

        s('lean.show', vm.lean.show, v => phShow(hud.lean, v));
        s('eye.solo', !!vm.eye.solo, v => phShow(hud.eye2, v));
        s('keys.show', !!(vm.eye.show && !vm.eye.solo && vm.keys), v => phShow(hud.keys, v));
        // Max in 3D: the scene runs to the frame's edges, under the header.
        s('bleed', vm.layout === 'max' && vm.cam.is3d && !vm.maxBars, v => hud.el.toggleAttribute('data-bleed', v));
        s('lean.value', vm.lean.value, v => {
            if (+hud.leani.value !== v) hud.leani.value = v;
            hud.leanf.style.height = v + '%';
            hud.leant.style.bottom = v + '%';
        });
        s('lean.label', vm.lean.label, v => { hud.leanv.textContent = v; hud.leani.setAttribute('aria-valuetext', v + ' view'); });
        s('lean.stop', vm.lean.stop, v => PH_LEAN_STOPS.forEach((_, i) => {
            hud['stop' + i].classList.toggle('is-on', i === v); hud['stop' + i].setAttribute('aria-pressed', i === v ? 'true' : 'false');
        }));

        // The Eye button: under the slider (3D) and in the 2D / 3D switch (2D), one state.
        const eyes = [hud.eye, hud.eye2];
        s('eye.on', vm.eye.on, v => eyes.forEach(b => { b.classList.toggle('is-on', v); b.setAttribute('aria-pressed', v ? 'true' : 'false'); }));
        s('eye.enabled', vm.eye.enabled, v => eyes.forEach(b => { b.classList.toggle('is-off', !v); b.setAttribute('aria-disabled', v ? 'false' : 'true'); }));
        s('eye.left', vm.eye.left, v => { hud.eyen.textContent = hud.eye2n.textContent = String(v); });
        s('eye.label', vm.eye.label, v => eyes.forEach(b => b.setAttribute('aria-label', v)));
        // The ring: the run's segments lit; a new event flashes them all away (+1) or dims the lit ones, once.
        const ring = n => eyes.forEach(b => b.querySelectorAll('.ph-seg').forEach((p, i) => p.classList.toggle('is-lit', i < n)));
        hud.eyeRun = vm.eye.run;
        s('eye.run', vm.eye.run, v => { if (!hud.eyeFxT) ring(v); });
        const fx = vm.eye.fx, fxId = fx ? fx.id : 0;
        if (hud.eyeFxSeen === undefined) hud.eyeFxSeen = fxId;      // a fresh HUD never replays an old one
        else if (fxId > hud.eyeFxSeen) {
            hud.eyeFxSeen = fxId;
            const cls = ['is-grant', 'is-break', 'is-plus'];
            ring(fx.kind === 'grant' ? PH_PEEK_RUN : fx.from);
            eyes.forEach(b => {
                b.classList.remove(...cls); void b.offsetWidth;
                b.classList.add(fx.kind === 'grant' ? 'is-grant' : 'is-break');
                if (fx.plus) b.classList.add('is-plus');
            });
            clearTimeout(hud.eyeFxT);
            hud.eyeFxT = setTimeout(() => { hud.eyeFxT = 0; eyes.forEach(b => b.classList.remove(...cls)); ring(hud.eyeRun); }, 1200);
        }

        s('gauge.show', vm.gauge.show, v => phShow(hud.gauge, v));
        s('gauge.power', vm.gauge.power, v => { hud.gaugef.style.height = v + '%'; });
        s('gauge.live', vm.gauge.live, v => hud.gauge.classList.toggle('is-live', v));
        s('gauge.hot', vm.gauge.hot, v => hud.gauge.classList.toggle('is-hot', v));
        s('gauge.locked', vm.gauge.locked && vm.gauge.show, v => { hud.gauge.classList.toggle('is-locked', v); phShow(hud.lock, v); });

        s('spin.show', vm.spin.show, v => phShow(hud.spin, v));
        s('spin.label', vm.spin.label, v => {
            // "Follow · Right"; the narrow column shows "Follow R" (the dot shows the rest).
            const i = v.indexOf(' · ');
            hud.spinv.textContent = i === -1 ? v : v.slice(0, i);
            if (i !== -1) {
                const side = v.slice(i + 3), long = document.createElement('span'), short = document.createElement('span');
                long.className = 'ph-spin-side'; long.textContent = ' · ' + side;
                short.className = 'ph-spin-side-s'; short.textContent = ' ' + side[0];
                hud.spinv.append(long, short);
            }
            hud.spin.setAttribute('aria-label', 'Cue ball spin: ' + vm.spin.readout + '. Drag the dot, or open the spin picker');
        });
        // The dot sits where the tip strikes, on a face whose radius is R: follow is above centre.
        s('spin.pos', vm.spin.x.toFixed(4) + ',' + vm.spin.y.toFixed(4), () => {
            [hud.spind, hud.spinbigd].forEach(d => { d.style.left = (50 + vm.spin.x * 50) + '%'; d.style.top = (50 - vm.spin.y * 50) + '%'; });
        });
        s('spin.open', vm.spin.open, v => { phShow(hud.spinpop, v); hud.spin.setAttribute('aria-expanded', v ? 'true' : 'false'); hud.spin.classList.toggle('is-open', v); });
        s('spin.read', vm.spin.readout, v => { hud.spinr.textContent = v; });
        s('spin.preset', vm.spin.preset, v => hud.tipButtons.forEach((b, i) => b.setAttribute('aria-pressed', i === v ? 'true' : 'false')));

        s('hint.show', vm.hint.show, v => phShow(hud.hint, v));
        s('hint.text', vm.hint.text, v => { hud.hintt.textContent = v; });
        s('hint.tone', vm.hint.tone, v => { hud.hint.className = 'ph-hint' + (v ? ' is-' + v : ''); });
        s('hint.dots', vm.hint.dots, v => { hud.hintd.hidden = v < 0; hud.hintd.setAttribute('data-on', String(v)); });

        s('bih.show', vm.bihNote.show, v => phShow(hud.bihnote, v));
        if (vm.bihNote.show) {
            s('bih.text', vm.bihNote.text, v => { hud.bihnote.textContent = v; });
            s('bih.pos', vm.bihNote.x.toFixed(1) + ',' + vm.bihNote.y.toFixed(1), () => { hud.bihnote.style.left = vm.bihNote.x + 'px'; hud.bihnote.style.top = vm.bihNote.y + 'px'; });
        }

        s('replace.show', vm.replace.show, v => phShow(hud.replace, v));

        // While the call card holds the corner, the gauge steps up and Move cue ball goes left.
        s('mini.show', vm.mini.show, v => { phShow(hud.mini, v); hud.view.classList.toggle('is-calling', v); });
        s('mini.cap', vm.mini.caption || '', v => { hud.minicap.textContent = v; });
        s('mini.tone', vm.mini.tone || '', v => { hud.mini.className = 'ph-mini ph-glass' + (v ? ' is-' + v : ''); });
        s('mini.called', vm.mini.called, v => hud.miniButtons.forEach((b, i) => b.setAttribute('aria-pressed', i === v ? 'true' : 'false')));

        s('dlg.show', vm.dialog.show, v => phShow(hud.scrim, v));
        if (vm.dialog.show) {
            const d = vm.dialog;
            s('dlg.win', d.win, v => { hud.dialog.classList.toggle('is-loss', v === false); hud.dlgi.innerHTML = v === false ? PH_ICON.cross : PH_ICON.trophy; });
            s('dlg.kicker', d.kicker, v => { hud.dlgk.textContent = v; });
            s('dlg.title', d.title, v => { hud.dlgt.textContent = v; });
            s('dlg.reason', d.reason || '', v => { hud.dlgr.textContent = v; });
            // Snooker: SCORE 72–41 and HIGH BREAK 58 · You, two up.
            s('dlg.stats', JSON.stringify(d.stats || null), () => {
                const st = d.stats || [];
                hud.dlgstats.innerHTML = st.map(x => '<div class="ph-dialog-stat"><span class="ph-dialog-stat-l ph-label">' + x.label + '</span><span class="ph-dialog-stat-v ph-num">' + x.value + '</span></div>').join('');
                phShow(hud.dlgstats, st.length > 0);
            });
            s('dlg.rec', !!d.record, v => phShow(hud.dlgrec, v));
            s('dlg.recl', d.recordLabel || '', v => { hud.dlgrl.textContent = v; });
            s('dlg.recv', d.record || '', v => { hud.dlgrv.textContent = v; });
            s('dlg.delta', d.delta || '', v => { hud.dlgd.textContent = v; });
            s('dlg.note', d.note || '', v => { hud.dlgnt.textContent = v; phShow(hud.dlgn, !!v); });
            s('dlg.p', d.primary, v => { hud.dlgp.textContent = v; });
            s('dlg.s', d.secondary, v => { hud.dlgs.textContent = v; });
        }

        if (hud.foot) s('foot.show', vm.foot.show, v => phShow(hud.foot, v));
        // In a tournament match: Bracket / Pause in place of the mode and Reset.
        // Online: no Reset (a rack is the room's), the mode button leads to the Online tab.
        s('foot.tour', vm.foot.tour + '|' + !!vm.foot.net, () => { const v = vm.foot.tour; phShow(hud.mode, !v); phShow(hud.reset, !v && !vm.foot.net); phShow(hud.bracket, v); phShow(hud.pause, v); if (hud.trophy) phShow(hud.trophy, !v); });
        // 2D: the controls move onto the rails, sized to them (pool-theme.css, .is-rails).
        const rl = vm.rails;
        // A band of 36 px or more past the wood takes them instead, in its corners.
        s('rails', rl ? [rl.top, rl.bottom, rl.left, rl.right, rl.pocket, rl.bandTop, rl.bandBottom].join() : '', () => {
            hud.view.classList.toggle('is-rails', !!rl);
            hud.view.classList.toggle('is-band-t', !!rl && rl.bandTop >= 36);
            hud.view.classList.toggle('is-band-b', !!rl && rl.bandBottom >= 36);
            ['top', 'bottom', 'left', 'right', 'pocket', 'bandTop', 'bandBottom'].forEach(k => {
                const p = '--rail-' + k.replace(/[A-Z]/, c => '-' + c.toLowerCase());
                if (rl) hud.view.style.setProperty(p, (rl[k] || 0) + 'px'); else hud.view.style.removeProperty(p);
            });
        });
        const st = vm.start || { show: false };
        s('start.show', !!st.show, v => phShow(hud.start, v));
        if (st.show) {
            s('start.label', st.label, v => { hud.startl.textContent = v; });
            s('start.sub', st.sub, v => { hud.startsub.textContent = v; hud.startgo.setAttribute('aria-label', st.label.charAt(0) + st.label.slice(1).toLowerCase() + ': ' + v); });
        }
        const rx = vm.react || { show: false, open: false };
        s('react.show', !!rx.show, v => phShow(hud.reactbtn, v));
        s('react.open', !!rx.open, v => {
            phShow(hud.react, v); hud.reactbtn.setAttribute('aria-expanded', v ? 'true' : 'false'); hud.reactbtn.classList.toggle('is-open', v);
            if (v) hud.reacti.focus();
        });
        (vm.said || []).forEach((t, i) => s('said' + i, t, v => { const b = hud['bubble' + (i + 1)]; b.textContent = v; phShow(b, !!v); }));
        s('title', vm.title, v => { if (hud.title) hud.title.textContent = v; });
        s('tour.show', vm.tour.show, v => { phShow(hud.tourhead, v); if (hud.title) phShow(hud.title, !v); });
        if (vm.tour.show) {
            s('tour.k', vm.tour.kicker, v => { hud.tourk.textContent = v; });
            s('tour.n', vm.tour.title, v => { hud.tourn.textContent = v; });
            s('tour.f', vm.tour.frame, v => { hud.tourf.textContent = v; });
        }
        s('foot.mode', vm.foot.modeLabel, v => { hud.model.textContent = v; });
        const sh = vm.sheet;
        s('sheet.show', sh.show, v => { phShow(hud.sheet, v); phShow(hud.sheetscrim, v); hud.mode.setAttribute('aria-expanded', v ? 'true' : 'false'); if (!v) hud.helpPop(false); });
        if (sh.show) {
            s('sheet.mode', sh.mode, v => {
                hud.modeButtons.forEach(b => b.setAttribute('aria-checked', b.getAttribute('data-ph-mode') === v ? 'true' : 'false'));
                phShow(hud.sheetcpu, v === 'cpu'); phShow(hud.sheetpvp, v === 'pvp'); phShow(hud.sheettour, v === 'tour'); phShow(hud.sheetnet, v === 'net');
                phShow(hud.sheetquick, v === 'quick'); phShow(hud.sheetmodes, v !== 'quick');
            });
            s('sheet.game', vm.game, v => { phShow(hud.sheetgames, v !== 'snooker'); hud.gameButtons.forEach(b => b.setAttribute('aria-checked', b.getAttribute('data-ph-game') === v ? 'true' : 'false')); });
            s('sheet.qinfo', sh.best, v => { hud.sheetqinfo.textContent = 'A 2:00 solo run. Every pot scores 100 × your multiplier and adds 10 s; five in a row add ×0.5, a miss takes it back. A scratch costs 30 s. Best: ' + v; });
            const nt = sh.net;
            if (nt && sh.mode === 'net') {
                // The field is never written back under the caret.
                s('sheet.netsrv', nt.server, v => { if (hud.sheetnetsrv.ownerDocument.activeElement !== hud.sheetnetsrv) hud.sheetnetsrv.value = v; });
                s('sheet.netgo', nt.state === 'off' ? 'Connect' : 'Disconnect', v => { hud.sheetnetgo.textContent = v; hud.netOn = v === 'Disconnect'; });
                s('sheet.netfind', phNetFindHTML(nt), v => { hud.sheetnetfind.innerHTML = v; phShow(hud.sheetnetfind, !!v); });
                const st = phNetStatus(nt);
                s('sheet.netst', st.text + '|' + st.tone, () => { hud.sheetnetst.textContent = st.text; hud.sheetnetst.className = 'ph-net-st' + (st.tone ? ' is-' + st.tone : ''); });
                s('sheet.netbody', JSON.stringify([nt.state, nt.inRoom, nt.invites, nt.outgoing, nt.players, nt.bestOf, nt.game, nt.rules]), () => { hud.sheetnetbody.innerHTML = phNetBodyHTML(nt); });
            }
            // The list is built once; its words follow the game being played.
            s('sheet.words', sh.diffs.map(d => d.name + '|' + d.desc).join(';'), () => hud.diffButtons.forEach((b, i) => {
                const d = sh.diffs[i];
                if (!d) return;
                const n = b.querySelector('.ph-sheet-dn > span'), dd = b.querySelector('.ph-sheet-dd');
                if (n) n.textContent = d.name;
                if (dd) dd.textContent = d.desc;
            }));
            s('sheet.diff', sh.diffs.map(d => d.checked ? 1 : 0).join(''), () => hud.diffButtons.forEach((b, i) => b.setAttribute('aria-checked', sh.diffs[i].checked ? 'true' : 'false')));
            s('sheet.chip', sh.chip, v => { hud.sheetchip.textContent = v; });
            s('sheet.helpmode', sh.mode, () => hud.helpPop(false));
            s('sheet.help', JSON.stringify(sh.help), () => {
                phShow(hud.sheethelp, !!sh.help); hud.sheethelp.classList.toggle('is-hot', !!(sh.help && sh.help.hot));
                hud.sheetpop.innerHTML = sh.help ? sh.help.html : '';
                if (!sh.help) hud.helpPop(false);
            });
            s('sheet.rules', JSON.stringify([sh.game, sh.rules]), () => { hud.sheetrules.innerHTML = phRulesHTML(sh.game, sh.rules); });
            s('sheet.note', sh.note, v => { hud.sheetnote.textContent = v; phShow(hud.sheetnote, !!v); });
            // A name being typed is never written back under the caret.
            sh.names.forEach((n, i) => {
                const inp = hud['sheetp' + (i + 1)];
                if (!inp) return;
                s('sheet.p' + i, n.value, v => { if (inp.ownerDocument.activeElement !== inp) inp.value = v; });
                s('sheet.ph' + i, n.placeholder, v => { inp.placeholder = v; });
            });
            s('sheet.tour', sh.tour.cta + '|' + sh.tour.sub + '|' + sh.tour.saved, () => {
                hud.sheettourcta.textContent = sh.tour.cta; hud.sheettoursub.textContent = sh.tour.sub; phShow(hud.sheettoursub, !!sh.tour.sub); phShow(hud.sheetabandon, sh.tour.saved);
            });
        }
        s('ho.show', vm.handoff.show, v => phShow(hud.handoff, v));
        if (vm.handoff.show) {
            s('ho.to', vm.handoff.to, v => { hud.hot.textContent = v; });
            s('ho.from', vm.handoff.from, v => { hud.hof.textContent = v; });
            s('ho.ready', vm.handoff.ready, v => {
                hud.ready.textContent = '';
                const long = document.createElement('span'), short = document.createElement('span');
                long.className = 'ph-ready-long'; long.textContent = v;
                short.className = 'ph-ready-short'; short.textContent = 'READY';
                hud.ready.append(long, short);
            });
            // When a name would be cut off, the button says READY alone (the line beside names them).
            s('ho.fit', vm.handoff.to + '|' + vm.handoff.ready + '|' + hud.el.clientWidth, () => {
                hud.handoff.classList.remove('is-tight');
                if (hud.hot.scrollWidth > hud.hot.clientWidth + 1 || hud.hof.scrollWidth > hud.hof.clientWidth + 1) hud.handoff.classList.add('is-tight');
            });
        }
        s('cursor', vm.cursor, v => {
            hud.canvas.classList.toggle('is-dragging', v === 'dragging');
            hud.canvas.classList.toggle('is-placing', v === 'placing');
        });
        // A prompt waiting on the player (the chips before a colour, the call card before a
        // pocket) stays up; everything else gets out of the way of the shot.
        phShy(hud, vm.shot, { chips: !!(vm.chips.show && !vm.chips.folded), mini: !!(vm.mini.show && vm.mini.called < 0) });
    }

    // ── Out of the way of the shot ────────────────────────────────────
    // At snooker's true scale the corner overlays cover pockets and balls. While the shot (aim
    // line, object ball's path, contact, target pocket) passes under one, it gets data-shy and
    // pool-theme.css fades it (in 3D, back under the pointer). Max keeps its corner overlays in
    // bars above and below the table, so there it only ever touches the lean slider.
    const PH_SHY = ['cam', 'pill', 'lean', 'spin', 'hint', 'keys', 'mini', 'chips', 'replace'];
    const PH_SHY_PAD = 6;
    // Does the segment (x0, y0)–(x1, y1) cross the box { l, t, r, b }? (Liang–Barsky)
    function phSegInBox(x0, y0, x1, y1, q) {
        const dx = x1 - x0, dy = y1 - y0, p = [-dx, dx, -dy, dy], d = [x0 - q.l, q.r - x0, y0 - q.t, q.b - y0];
        let t0 = 0, t1 = 1;
        for (let i = 0; i < 4; i++) {
            if (p[i] === 0) { if (d[i] < 0) return false; continue; }
            const t = d[i] / p[i];
            if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
            else { if (t < t0) return false; if (t < t1) t1 = t; }
        }
        return true;
    }
    // Pure: the names of the boxes ({ name: { x, y, w, h } }) the shot passes under.
    function phShyHits(shot, rects, pad) {
        if (!shot) return [];
        pad = pad === undefined ? PH_SHY_PAD : pad;
        return Object.keys(rects).filter(n => {
            const r = rects[n], q = { l: r.x - pad, t: r.y - pad, r: r.x + r.w + pad, b: r.y + r.h + pad };
            return shot.segs.some(s => phSegInBox(s[0], s[1], s[2], s[3], q)) ||
                shot.dots.some(c => Math.hypot(c[0] - Math.max(q.l, Math.min(q.r, c[0])), c[1] - Math.max(q.t, Math.min(q.b, c[1]))) < c[2]);
        });
    }
    function phShy(hud, shot, keep) {
        const on = {};
        if (shot && hud.view) {
            // In canvas pixels, as the shot is (Max's canvas sits under its top bar; Max may be scaled).
            const vr = hud.canvas.getBoundingClientRect(), k = vr.width / (hud.canvas.clientWidth || vr.width || 1) || 1, rects = {};
            PH_SHY.forEach(n => {
                const el = hud[n];
                if (!el || el.hidden || (keep && keep[n])) return;
                const r = el.getBoundingClientRect();
                if (r.width && r.height) rects[n] = { x: (r.left - vr.left) / k, y: (r.top - vr.top) / k, w: r.width / k, h: r.height / k };
            });
            phShyHits(shot, rects).forEach(n => { on[n] = true; });
        }
        PH_SHY.forEach(n => { const el = hud[n]; if (el && el.hasAttribute('data-shy') !== !!on[n]) el.toggleAttribute('data-shy', !!on[n]); });
    }

    // ── Canvas bridge ─────────────────────────────────────────────────
    // The renderer's theme colours, from the HUD's computed --pool-* values as #rrggbb.
    // Cached until phThemeChanged(), which the host calls on every theme or colour change.
    function phColour(css, fallback) {
        const v = String(css || '').trim();
        let m = /^#([0-9a-f]{3})$/i.exec(v);
        if (m) return '#' + m[1].split('').map(c => c + c).join('').toLowerCase();
        m = /^#([0-9a-f]{6})/i.exec(v);
        if (m) return '#' + m[1].toLowerCase();
        m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(v);
        if (m) return '#' + [m[1], m[2], m[3]].map(x => Math.max(0, Math.min(255, Math.round(+x))).toString(16).padStart(2, '0')).join('');
        return fallback;
    }

    function phThemeTokens(hud) {
        if (hud.theme) return hud.theme;
        const cs = getComputedStyle(hud.el);
        const read = n => cs.getPropertyValue(n).trim();
        hud.theme = {
            accent: phColour(read('--pool-felt-accent'), PG_THEME.accent),
            hot: phColour(read('--pool-hot'), PG_THEME.hot),
            font: read('--pool-canvas-font') || PG_THEME.font,
        };
        return hud.theme;
    }

    function phThemeChanged(hud) { if (hud) hud.theme = null; }

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — TOURNAMENT SCREENS (v2)
    // ═══════════════════════════════════════════════════════════════════
    // The tournament screens (setup, bracket, intro, result, champion, cabinet and
    // the in-match dialogs) over the pool HUD; snooker's say it in its own words.
    //   puTree(t, opts)     the bracket as HTML + SVG: column (W − champ − rounds·gap)
    //                       / rounds, card min(64, slot − 12), elbows mid-gutter
    //   pu*HTML(model)      each screen as HTML
    //   puMount / puSync    one overlay per HUD, re-rendered only when its key changes;
    //                       clicks and edits return via data-pu-act / data-pu-in
    // Names are typed by people, so everything that goes into HTML is escaped.

    const puEsc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const PU_ICON = {
        back: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"></path></svg>',
        minus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"></path></svg>',
        plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>',
        bracket: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h5v5H3M3 14h5v5H3M8 7.5h4v9H8M12 12h4M16 9h5v6h-5z"></path></svg>',
        cup: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"></path></svg>',
        cupBig: '<svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" fill="currentColor" fill-opacity="0.1"></path><path d="M9.5 7.2v1.6a2.5 2.5 0 0 0 1.4 2.2" stroke-opacity="0.6"></path></svg>',
        you: '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4 21c1-4.5 4.2-7 8-7s7 2.5 8 7"></path></svg>',
        check: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>',
        play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"></path></svg>',
        pause: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 5v14M15 5v14"></path></svg>',
        warn: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9.5 16.5h-19L12 3z"></path><path d="M12 10v4M12 17.2v.1"></path></svg>',
        exit: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5"></path></svg>',
        close: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>',
        ball: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#F3EEE2"></circle><circle cx="8.8" cy="8.6" r="2" fill="#FFFFFF" fill-opacity="0.8"></circle></svg>',
    };

    // "QF", "SF", "F", "R16" for the TBD lines: "Winner QF 2".
    function puShort(rounds, r) {
        const fromEnd = rounds - 1 - r;
        return fromEnd === 0 ? 'F' : fromEnd === 1 ? 'SF' : fromEnd === 2 ? 'QF' : 'R' + Math.pow(2, fromEnd + 1);
    }
    function puState(t, m, liveId) {
        if (m.status === 'bye') return 'bye';
        if (m.status === 'done') return 'done';
        if (m.id === liveId || m.status === 'live') return 'live';
        const n = ptNext(t);
        return n && n.id === m.id ? 'next' : '';
    }
    // The player, the bye, or who the line is waiting for.
    function puLine(t, m, side) {
        const slot = side === 'a' ? m.a : m.b;
        if (slot !== null) return { name: t.slots[slot].name, seed: String(t.slots[slot].seed), tbd: false };
        if (m.round === 0) return { name: 'Bye', seed: '', tbd: true };
        const feeder = ptMatch(t, m.round - 1, 2 * m.index + (side === 'a' ? 0 : 1));
        if (feeder && feeder.status === 'bye') return { name: t.slots[feeder.a].name, seed: String(t.slots[feeder.a].seed), tbd: false };
        return { name: 'Winner ' + puShort(t.rounds, m.round - 1) + ' ' + (2 * m.index + (side === 'a' ? 1 : 2)), seed: '', tbd: true };
    }
    // For narrow columns.
    function puRoundShort(rounds, r) {
        const fromEnd = rounds - 1 - r;
        return fromEnd === 0 ? 'Final' : fromEnd === 1 ? 'Semis' : fromEnd === 2 ? 'Quarters' : 'Last ' + Math.pow(2, fromEnd + 1);
    }
    // The path to highlight: the champion's, else the YOU player's while still in.
    function puPath(t) {
        const champ = ptChampion(t);
        let slot = champ;
        if (slot === null) { const y = t.slots.findIndex(s => s.you); slot = y >= 0 && ptOut(t, y) === null ? y : null; }
        const ids = new Set();
        if (slot === null) return { ids, champ: false, name: '' };
        // Every match they won, and the one they are in now.
        t.matches.forEach(m => {
            if (m.a !== slot && m.b !== slot) return;
            if (((m.status === 'done' || m.status === 'bye') && m.winner === slot) || m.status === 'pending' || m.status === 'live') ids.add(m.id);
        });
        return { ids, champ: champ !== null, name: t.slots[slot].name };
    }

    // About 30 px per first-round card.
    const puMiniH = t => Math.max(160, t.size / 2 * 30);
    // opts: { w, h, mini, liveId }
    function puTree(t, opts) {
        const o = opts || {}, W = o.w || 900, H = o.h || 520, mini = !!o.mini;
        const fx = v => Math.round(v * 10) / 10;
        const cols = t.rounds, n0 = t.size / 2;
        const hdr = mini ? 0 : 30, champW = mini ? 78 : 188, gap = mini ? 16 : 40;
        const cardW = (W - champW - cols * gap) / cols;
        const slotH = (H - hdr) / n0;
        const cardH = mini ? Math.min(40, slotH - 6) : Math.min(64, slotH - 12);
        const pos = (r, j) => { const cy = hdr + slotH * (j + 0.5) * Math.pow(2, r); return { x: r * (cardW + gap), y: cy - cardH / 2, cy }; };
        const path = puPath(t);
        let lines = '', hi = '', cards = '';
        t.matches.forEach(m => {
            const p = pos(m.round, m.index), st = puState(t, m, o.liveId);
            const a = puLine(t, m, 'a'), b = puLine(t, m, 'b');
            const [sa, sb] = ptScore(m), showScore = st === 'done' || st === 'live';
            const aWin = (st === 'done' && m.winner === m.a) || st === 'bye', bWin = st === 'done' && m.winner === m.b;
            const row = (L, score, win, lose) => '<div class="pu-tr-row' + (win ? ' is-win' : '') + (lose ? ' is-lose' : '') + (L.tbd ? ' is-tbd' : '') + '">' +
                (mini ? '' : '<span class="pu-tr-seed">' + puEsc(L.seed) + '</span>') +
                '<span class="pu-tr-name">' + puEsc(L.name) + '</span><span class="pu-tr-score">' + (showScore ? score : '') + '</span></div>';
            cards += '<div class="pu-tr-card is-' + (st || 'wait') + (path.ids.has(m.id) ? ' is-path' : '') + '" style="left:' + fx(p.x) + 'px;top:' + fx(p.y) + 'px;width:' + fx(cardW) + 'px;height:' + fx(cardH) + 'px">' +
                row(a, sa, aWin, st === 'done' && !aWin) + row(b, sb, bWin, st === 'done' && !bWin) +
                (st && !mini ? '<span class="pu-chip is-' + st + '">' + st.toUpperCase() + '</span>' : '') + '</div>';
            if (m.round > 0) [2 * m.index, 2 * m.index + 1].forEach(fj => {
                const f = pos(m.round - 1, fj), x1 = f.x + cardW, mx = x1 + gap / 2;
                const d = 'M' + fx(x1) + ' ' + fx(f.cy) + 'H' + fx(mx) + 'V' + fx(p.cy) + 'H' + fx(p.x);
                if (path.ids.has(ptMatch(t, m.round - 1, fj).id) && path.ids.has(m.id)) hi += d; else lines += d;
            });
        });
        const fp = pos(cols - 1, 0), chH = mini ? cardH : Math.max(cardH, 104), chX = cols * (cardW + gap);
        const cd = 'M' + fx(fp.x + cardW) + ' ' + fx(fp.cy) + 'H' + fx(chX);
        if (path.champ) hi += cd; else lines += cd;
        const champ = ptChampion(t);
        const heads = mini ? '' : Array.from({ length: cols }, (_, r) => '<div class="pu-tr-head" style="left:' + fx(r * (cardW + gap)) + 'px;width:' + fx(cardW) + 'px">' +
            puEsc((cardW < 190 ? puRoundShort(t.rounds, r) : ptRoundName(t.rounds, r)).toUpperCase() + ' · ' + ptRaceText(t, t.settings.race[r]).toUpperCase()) + '</div>').join('') +
            '<div class="pu-tr-head" style="left:' + fx(chX) + 'px;width:' + fx(champW) + 'px">CHAMPION</div>';
        return '<div class="pu-tree' + (mini ? ' is-mini' : '') + '" role="img" aria-label="Tournament bracket" style="width:' + W + 'px;height:' + H + 'px">' + heads +
            '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><path class="pu-tr-line" d="' + lines + '" stroke-width="' + (mini ? 1.25 : 1.5) + '"></path>' +
            '<path class="pu-tr-hi" d="' + hi + '" stroke-width="' + (mini ? 1.25 : 1.5) + '"></path></svg>' + cards +
            '<div class="pu-tr-champ' + (champ !== null ? ' is-won' : '') + '" style="left:' + fx(chX) + 'px;top:' + fx(fp.cy - chH / 2) + 'px;width:' + fx(champW) + 'px;height:' + fx(chH) + 'px">' +
            PU_ICON.cup + (mini ? '' : '<span class="pu-tr-champ-l">CHAMPION</span>') + '<span class="pu-tr-champ-n">' + puEsc(champ !== null ? t.slots[champ].name : 'TBD') + '</span></div></div>';
    }

    // ── Screens ───────────────────────────────────────────────────────
    const puHead = (kicker, title, back, right) => '<div class="pu-head">' +
        (back ? '<button type="button" class="pu-iconbtn" data-pu-act="' + back + '" aria-label="Back">' + PU_ICON.back + '</button>' : '') +
        '<div class="pu-head-t"><span class="pu-kicker">' + puEsc(kicker) + '</span><span class="pu-title">' + puEsc(title) + '</span></div>' + (right || '') + '</div>';
    const puPill = text => '<span class="pu-pill">' + puEsc(text) + '</span>';
    const puSeg = (label, key, opts, cur) => '<div class="pu-seg-row" role="radiogroup" aria-label="' + puEsc(label) + '"><span class="pu-seg-l">' + puEsc(label) + '</span>' +
        '<div class="pu-seg" style="grid-template-columns:repeat(' + opts.length + ',minmax(0,1fr))">' +
        opts.map(o => '<button type="button" role="radio" aria-checked="' + (o[0] === cur ? 'true' : 'false') + '" data-pu-act="set" data-pu-arg="' + key + ':' + o[0] + '">' + puEsc(o[1]) + '</button>').join('') + '</div></div>';

    // s = { game, n, names, name, race: [per column], clock, guide, call, calls, reds, shuffle }
    function puSetupHTML(s) {
        const size = ptSizeFor(s.n), byes = size - s.n, cols = ptRaceColumns(size);
        const rows = s.names.slice(0, s.n).map((nm, i) => '<div class="pu-player"><label class="pu-seedl" for="pu-p' + i + '">' + String(i + 1).padStart(2, '0') + '</label>' +
            '<div class="pu-player-in"><input id="pu-p' + i + '" class="pu-input' + (i === 0 ? ' is-you' : '') + '" type="text" maxlength="16" placeholder="Player name" value="' + puEsc(nm) + '" data-pu-in="name:' + i + '" aria-label="' + (i === 0 ? 'Player 1 name (you)' : 'Player ' + (i + 1) + ' name') + '">' +
            (i === 0 ? '<span class="pu-you">' + PU_ICON.you + 'YOU</span>' : '') + '</div></div>').join('');
        const snk = s.game === 'snooker';
        // Snooker counts frames as best of 2N − 1; what is stored is still race to N.
        const races = cols.map((c, ci) => '<label class="pu-race"><span>' + c.label + '</span><select data-pu-in="race:' + ci + '" aria-label="' + c.label + (snk ? ', best of' : ', race to') + '">' +
            [1, 2, 3, 4, 5].map(v => '<option value="' + v + '"' + (v === s.race[ci] ? ' selected' : '') + '>' + (snk ? 2 * v - 1 : v) + '</option>').join('') + '</select></label>').join('');
        return '<div class="pu-screen-in">' + puHead(snk ? 'SNOOKER · HUMANS ONLY' : 'TOURNAMENT · HUMANS ONLY', 'New tournament', 'close') +
            '<div class="pu-body">' +
            '<label class="pu-field"><span class="pu-seg-l">Name</span><input class="pu-input" type="text" maxlength="24" placeholder="' + puEsc(PT_NAMES[size]) + '" value="' + puEsc(s.name) + '" data-pu-in="tname" aria-label="Tournament name"></label>' +
            '<div class="pu-count"><span class="pu-count-t"><span class="pu-strong">Contestants</span><span class="pu-note">Bracket of ' + size + (byes ? ' · ' + byes + (byes === 1 ? ' bye' : ' byes') + ' to top seeds' : '') + '</span></span>' +
            '<div class="pu-stepper" role="group" aria-label="Contestants"><button type="button" data-pu-act="count" data-pu-arg="-1" aria-label="Fewer contestants"' + (s.n <= PT_MIN ? ' disabled' : '') + '>' + PU_ICON.minus + '</button>' +
            '<span class="pu-count-n" aria-live="polite">' + s.n + '</span><button type="button" data-pu-act="count" data-pu-arg="1" aria-label="More contestants"' + (s.n >= PT_MAX ? ' disabled' : '') + '>' + PU_ICON.plus + '</button></div></div>' +
            '<div class="pu-players">' + rows + '</div>' +
            '<div class="pu-group"><span class="pu-kicker">FRAMES PER ROUND · ' + (snk ? 'BEST OF' : 'RACE TO') + '</span><div class="pu-races" style="grid-template-columns:repeat(' + cols.length + ',minmax(0,1fr))">' + races + '</div></div>' +
            puSeg('Shot clock', 'clock', snk ? [[30, '30s'], [45, '45s'], [60, '60s'], [0, 'Off']] : [[30, '30s'], [45, '45s'], [0, 'Off']], s.clock) +
            (snk ? puSeg('Reds', 'reds', [[15, '15'], [10, '10'], [6, '6']], s.reds) : '') +
            puSeg('Guideline', 'guide', [['full', 'Full'], ['short', 'Short'], ['off', 'None']], s.guide) +
            // Snooker passes its own options (the game's tourDefaults).
            (s.game === 'nine' ? '' : puSeg('Call pocket', 'call', s.calls || [['8', '8 only'], ['every', 'Every shot']], s.call)) +
            '<div class="pu-count"><span class="pu-count-t"><span class="pu-strong" id="pu-shuf">Shuffle seeds</span><span class="pu-note">Off keeps the list order as seeding</span></span>' +
            '<button type="button" class="pu-switch" role="switch" aria-checked="' + (s.shuffle ? 'true' : 'false') + '" aria-labelledby="pu-shuf" data-pu-act="shuffle"><span><span></span></span></button></div>' +
            '</div>' +
            '<button type="button" class="pu-primary" data-pu-act="start">' + PU_ICON.bracket + 'START TOURNAMENT</button></div>';
    }

    function puMatchCard(t, m, liveId) {
        const st = puState(t, m, liveId), [sa, sb] = ptScore(m), showScore = st === 'done' || st === 'live';
        const code = puShort(t.rounds, m.round) + (t.rounds - 1 - m.round === 0 ? 'INAL' : ' ' + (m.index + 1));
        const race = ptRaceText(t, m.raceTo).toUpperCase();
        const title = code === 'FINAL' ? 'FINAL · ' + race : st === 'bye' ? code + ' · BYE' : code + ' · ' + race;
        const a = puLine(t, m, 'a'), b = st === 'bye' ? { name: 'Advances to ' + ptRoundName(t.rounds, m.round + 1).toLowerCase(), seed: '', tbd: true } : puLine(t, m, 'b');
        const row = (L, score, win, lose) => '<div class="pu-mrow' + (win ? ' is-win' : '') + (lose ? ' is-lose' : '') + (L.tbd ? ' is-tbd' : '') + '"><span class="pu-mseed">' + puEsc(L.seed) + '</span>' +
            '<span class="pu-mname">' + puEsc(L.name) + '</span><span class="pu-mscore">' + (showScore ? score : '') + '</span></div>';
        return '<div class="pu-match is-' + (st || 'wait') + '"><div class="pu-match-h"><span class="pu-kicker">' + puEsc(title) + '</span>' +
            (st ? '<span class="pu-chip is-' + st + '">' + st.toUpperCase() + '</span>' : '') + '</div>' +
            row(a, sa, st === 'bye' || (st === 'done' && m.winner === m.a), st === 'done' && m.winner !== m.a) +
            row(b, sb, st === 'done' && m.winner === m.b, st === 'done' && m.winner !== m.b) + '</div>';
    }
    // The CTA line under PLAY NEXT MATCH: "Ayesha vs Bilal · Semi-final".
    function puNextLine(t) {
        const n = ptNext(t);
        return n ? t.slots[n.a].name + ' vs ' + t.slots[n.b].name + ' · ' + ptRoundName(t.rounds, n.round) : '';
    }
    // v = { t, tab, liveId, layout, miniW, maxW, maxH (the full tree's box in Max) }
    function puBracketHTML(v) {
        const t = v.t, next = ptNext(t), live = v.liveId && ptById(t, v.liveId);
        const cta = live ? { act: 'resume', title: 'RESUME MATCH', sub: t.slots[live.a].name + ' vs ' + t.slots[live.b].name + ' · ' + ptRoundName(t.rounds, live.round) }
            : next ? { act: 'play', title: 'PLAY NEXT MATCH', sub: puNextLine(t) } : { act: 'champion', title: 'SEE THE CHAMPION', sub: '' };
        if (v.layout === 'max') {
            const played = ptPlayable(t).filter(m => m.status === 'done').length, cur = next || live;
            const stage = cur ? ptRoundName(t.rounds, cur.round) + ' · ' + played + ' of ' + ptPlayable(t).length + ' played' : 'Complete';
            const path = puPath(t);
            return '<div class="pu-screen-in is-max"><div class="pu-maxhead"><div class="pu-head-t"><span class="pu-kicker">' + puEsc(t.name.toUpperCase() + ' · ' + (ptGameOf(t) === 'snooker' ? 'SNOOKER · ' : '') + t.slots.length + ' PLAYERS') + '</span>' +
                '<span class="pu-title is-big">' + puEsc(stage) + '</span></div>' +
                '<div class="pu-legend"><span><span class="pu-chip is-live">LIVE</span>At the table</span><span><span class="pu-chip is-next">NEXT</span>Up next</span>' +
                (path.name ? '<span><span class="pu-legend-line"></span>' + puEsc((path.champ ? 'Champion\'s path · ' : 'Your path · ') + path.name) + '</span>' : '') + '</div>' +
                '<div class="pu-maxacts"><button type="button" class="pu-primary is-inline" data-pu-act="' + cta.act + '">' + PU_ICON.play + puEsc(cta.act === 'champion' ? cta.title : cta.title.replace(' MATCH', '') + (cta.sub ? ' · ' + cta.sub.split(' · ')[0].toUpperCase() : '')) + '</button>' +
                '<button type="button" class="pu-iconbtn" data-pu-act="' + (live ? 'resume' : 'close') + '" aria-label="' + (live ? 'Back to the match' : 'Leave the bracket') + '">' + PU_ICON.back + '</button></div></div>' +
                '<div class="pu-maxtree">' + puTree(t, { w: v.maxW || 1232, h: v.maxH || 672, liveId: v.liveId }) + '</div></div>';
        }
        const tabs = Array.from({ length: t.rounds }, (_, r) => {
            const done = t.matches.filter(m => m.round === r).every(m => m.status === 'done' || m.status === 'bye');
            return '<button type="button" role="tab" aria-selected="' + (r === v.tab ? 'true' : 'false') + '" data-pu-act="tab" data-pu-arg="' + r + '">' + (done ? PU_ICON.check : '') + puEsc(t.rounds > 3 ? puRoundShort(t.rounds, r) : ptRoundName(t.rounds, r)) + '</button>';
        }).join('');
        const page = t.matches.filter(m => m.round === v.tab).map(m => puMatchCard(t, m, v.liveId)).join('');
        return '<div class="pu-screen-in">' + puHead(t.name.toUpperCase() + (ptGameOf(t) === 'snooker' ? ' · SNOOKER' : ''), 'Bracket', live ? 'resume' : 'close', puPill(t.slots.length + ' PLAYERS')) +
            '<div class="pu-tabs" role="tablist" aria-label="Rounds" style="grid-template-columns:repeat(' + t.rounds + ',minmax(0,1fr))">' + tabs + '</div>' +
            '<div class="pu-body" role="tabpanel">' + page +
            (v.tab > 0 ? '<div class="pu-group"><span class="pu-kicker">WHOLE BRACKET</span><div class="pu-mini">' + puTree(t, { w: v.miniW || 336, h: puMiniH(t), mini: true, liveId: v.liveId }) + '</div></div>' : '') + '</div>' +
            '<button type="button" class="pu-primary is-two" data-pu-act="' + cta.act + '"><span>' + cta.title + '</span>' + (cta.sub ? '<span class="pu-primary-sub">' + puEsc(cta.sub) + '</span>' : '') + '</button></div>';
    }

    // Seed and route, for the intro: "Seed 4 · beat Zara 1–0", "Seed 1 · bye in QF".
    function puRoute(t, slot, round) {
        const bits = ['Seed ' + t.slots[slot].seed];
        const prev = t.matches.find(m => m.round === round - 1 && (m.a === slot || m.b === slot));
        if (prev && prev.status === 'bye') bits.push('bye in ' + puShort(t.rounds, prev.round));
        else if (prev && prev.status === 'done') { const r = ptRun(t, slot)[round - 1]; if (r) bits.push(r.text + ' ' + r.score); }
        return bits.join(' · ');
    }
    // v = { t, matchId }
    function puIntroHTML(v) {
        const t = v.t, m = ptById(t, v.matchId), num = ptMatchNumber(t, m);
        const A = t.slots[m.a], B = t.slots[m.b], br = t.slots[ptBreaker(t, m, m.frames.length)];
        const side = (S, slot, cls) => '<div class="pu-vs-side ' + cls + '"><div class="pu-avatar' + (slot === m.a ? ' is-lead' : '') + '">' + puEsc((S.name[0] || '?').toUpperCase()) + '</div>' +
            '<span class="pu-vs-name">' + puEsc(S.name) + '</span><span class="pu-note">' + puEsc(puRoute(t, slot, m.round)) + '</span></div>';
        return '<div class="pu-screen-in is-intro">' + puHead(t.name.toUpperCase() + ' · MATCH ' + num.n + ' OF ' + num.of, '', 'bracket') +
            '<div class="pu-body is-center"><div class="pu-round"><span class="pu-round-n">' + puEsc(ptRoundName(t.rounds, m.round).toUpperCase()) + '</span><span class="pu-round-r">' + puEsc(ptRaceText(t, m.raceTo)) + '</span></div>' +
            '<div class="pu-vs">' + side(A, m.a, 'is-a') + '<span class="pu-vs-x">VS</span>' + side(B, m.b, 'is-b') + '</div>' +
            '<div class="pu-breaks">' + PU_ICON.ball + (ptGameOf(t) === 'snooker'
                ? '<span><strong>' + puEsc(br.name) + ' breaks off</strong><span class="pu-note"> · ' + t.settings.reds + ' reds</span></span></div></div>'
                : '<span><strong>' + puEsc(br.name) + ' breaks</strong><span class="pu-note"> · breaks alternate after</span></span></div></div>') +
            '<div class="pu-foot"><span class="pu-note is-center">' + puEsc(A.name + ' and ' + B.name + ', take the seat when it\'s your shot.') + '</span>' +
            '<button type="button" class="pu-primary" data-pu-act="ready">READY</button></div></div>';
    }

    // v = { t, matchId }
    function puResultHTML(v) {
        const t = v.t, m = ptById(t, v.matchId), num = ptMatchNumber(t, m), [sa, sb] = ptScore(m);
        const W = t.slots[m.winner], L = t.slots[m.winner === m.a ? m.b : m.a];
        const final = m.round === t.rounds - 1, next = ptNext(t);
        const snk = ptGameOf(t) === 'snooker';
        const frames = m.frames.map((w, i) => '<div class="pu-frame' + (w === m.winner ? ' is-win' : '') + '"><span class="pu-kicker">FRAME ' + (i + 1) + '</span><span>' + puEsc(t.slots[w].name) + '</span></div>').join('');
        // Snooker: a row per frame, points winner-first, the loser's frames muted; then the high break.
        const pts = (i, w) => { const p = (m.points || [])[i]; if (!p) return ''; const a = w === m.a ? p[0] : p[1], b = w === m.a ? p[1] : p[0]; return a + '–' + b; };
        const frows = m.frames.map((w, i) => '<div class="pu-frow' + (w === m.winner ? '' : ' is-lost') + '"><span class="pu-frow-l pu-kicker">FRAME ' + (i + 1) + '</span>' +
            '<span class="pu-frow-n">' + puEsc(t.slots[w].name) + '</span><span class="pu-frow-p">' + puEsc(pts(i, w)) + '</span></div>').join('') +
            (m.high ? '<div class="pu-frow is-high"><span class="pu-frow-l pu-kicker">HIGH BREAK</span><span class="pu-frow-n">' + puEsc(t.slots[m.high.slot].name + ' · frame ' + m.high.frame) + '</span>' +
                '<span class="pu-frow-p">' + m.high.value + '</span></div>' : '');
        return '<div class="pu-screen-in">' + puHead(t.name.toUpperCase(), ptRoundName(t.rounds, m.round) + ' · ' + ptRaceText(t, m.raceTo).toLowerCase(), '', puPill('MATCH ' + num.n + ' OF ' + num.of)) +
            '<div class="pu-body"><div class="pu-won"><div class="pu-won-top"><div class="pu-avatar is-lead">' + puEsc((W.name[0] || '?').toUpperCase()) + '</div>' +
            '<div class="pu-won-t"><span class="pu-kicker is-accent">' + (final ? 'CHAMPION' : 'MATCH WON') + '</span><span class="pu-won-n">' + puEsc(W.name) + '</span></div>' +
            '<span class="pu-won-s">' + Math.max(sa, sb) + '–' + Math.min(sa, sb) + '</span></div>' +
            (snk ? '<div class="pu-frows">' + frows + '</div>' : '<div class="pu-frames" style="grid-template-columns:repeat(' + Math.min(3, m.frames.length) + ',minmax(0,1fr))">' + frames + '</div>') + '</div>' +
            '<div class="pu-out"><span class="pu-avatar is-small">' + puEsc((L.name[0] || '?').toUpperCase()) + '</span><span class="pu-out-t">' + puEsc(L.name + ' is out') + '</span><span class="pu-note">' + puEsc(ptRoundName(t.rounds, m.round) + ' finish') + '</span></div>' +
            '<div class="pu-group"><span class="pu-kicker">' + puEsc(final ? W.name.toUpperCase() + ' WINS ' + t.name.toUpperCase() : W.name.toUpperCase() + ' ADVANCES TO THE ' + ptRoundName(t.rounds, m.round + 1).toUpperCase()) + '</span>' +
            '<div class="pu-mini">' + puTree(t, { w: v.miniW || 336, h: snk ? 112 : puMiniH(t), mini: true }) + '</div></div></div>' +
            '<button type="button" class="pu-primary is-two" data-pu-act="' + (final ? 'champion' : 'bracket') + '"><span>CONTINUE</span><span class="pu-primary-sub">' +
            puEsc(final ? 'The champion' : next ? 'Next: ' + t.slots[next.a].name + ' vs ' + t.slots[next.b].name + ' · ' + ptRoundName(t.rounds, next.round) : '') + '</span></button></div>';
    }

    const puDate = ms => { try { return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); } catch (_) { return ''; } };
    // v = { t, layout }
    function puChampionHTML(v) {
        const t = v.t, c = ptChampion(t), C = t.slots[c], fr = ptFrames(t, c);
        const run = ptRun(t, c).map(r => '<div class="pu-run' + (r.round === t.rounds - 1 ? ' is-final' : '') + '"><span class="pu-kicker">' + puEsc(puRoundShort(t.rounds, r.round).toUpperCase()) + '</span>' +
            '<span class="pu-run-t' + (r.kind === 'bye' ? ' is-muted' : '') + '">' + puEsc(r.text) + '</span><span class="pu-run-s">' + puEsc(r.score || '—') + '</span></div>').join('');
        // A no-break space before each dot, so a wrapped line never starts with one.
        const meta = t.slots.length + ' players\u00a0· ' + puDate(t.created) + '\u00a0· ' + fr.won + ' frames won, ' + fr.lost + ' lost';
        const x = '<button type="button" class="pu-iconbtn pu-champ-x" data-pu-act="close" aria-label="Close">' + PU_ICON.close + '</button>';
        const hero = '<div class="pu-hero"><span class="pu-hero-cup">' + PU_ICON.cupBig + '</span><span class="pu-kicker is-accent is-wide">' + puEsc('CHAMPION · ' + t.name.toUpperCase()) + '</span>' +
            '<span class="pu-hero-n">' + puEsc(C.name) + '</span><span class="pu-note">' + puEsc(meta) + '</span></div>';
        const acts = '<div class="pu-champ-acts"><button type="button" class="pu-primary" data-pu-act="new">NEW TOURNAMENT</button>' +
            '<button type="button" class="pu-btn" data-pu-act="cabinet">' + PU_ICON.cup + 'Trophy cabinet</button></div>';
        if (v.layout === 'max') {
            return '<div class="pu-screen-in is-max is-champ">' + x + '<div class="pu-champ-grid"><div class="pu-champ-l">' + hero + '<div class="pu-runs">' + run + '</div>' + acts + '</div>' +
                '<div class="pu-champ-r"><div class="pu-mini is-big">' + puTree(t, { w: 724, h: 520 }) + '</div></div></div></div>';
        }
        return '<div class="pu-screen-in is-champ">' + x + '<div class="pu-body">' + hero + '<div class="pu-runs">' + run + '</div>' +
            '<div class="pu-group"><span class="pu-kicker">FINAL BRACKET</span><div class="pu-mini">' + puTree(t, { w: v.miniW || 336, h: puMiniH(t), mini: true }) + '</div></div></div>' + acts + '</div>';
    }

    // v = { cab, game }
    function puCabinetHTML(v) {
        const rows = ptCabinetRows(v.cab);
        const cell = n => '<span class="pu-cab-c' + (n ? '' : ' is-zero') + '">' + (n || '–') + '</span>';
        const table = rows.length ? rows.map((r, i) => '<div class="pu-cab-row" role="row"><span role="rowheader" class="pu-cab-name">' + (i === 0 ? '<span class="pu-crown">' + PU_ICON.cup + '</span>' : '<span class="pu-crown"></span>') +
            puEsc(r.name) + '</span>' + cell(r[4]) + cell(r[8]) + cell(r[16]) + '<span class="pu-cab-t">' + r.total + '</span></div>').join('')
            : '<div class="pu-empty">No titles yet. The first tournament you finish lands here.</div>';
        const recent = (v.cab.recent || []).map(r => '<div class="pu-recent" role="listitem"><span class="pu-recent-s">' + r.size + '</span><span class="pu-recent-t"><span class="pu-strong">' + puEsc(r.name) + '</span>' +
            '<span class="pu-note">' + puEsc(puDate(r.date) + ' · ' + r.players + ' players') + '</span></span><span class="pu-recent-c">' + PU_ICON.cup + puEsc(r.champ) + '</span></div>').join('');
        const snk = v.game === 'snooker';
        return '<div class="pu-screen-in">' + puHead(snk ? 'TROPHY CABINET · THIS COMPUTER' : 'SAVED ON THIS COMPUTER', snk ? 'Snooker' : 'Trophy cabinet', 'cabinetBack') +
            '<div class="pu-body"><div class="pu-group"><span class="pu-kicker">TITLES BY BRACKET SIZE</span><div class="pu-cab" role="table" aria-label="Titles by bracket size">' +
            '<div class="pu-cab-row is-head" role="row"><span>PLAYER</span><span>4</span><span>8</span><span>16</span><span class="is-accent">TOTAL</span></div>' + table + '</div></div>' +
            (recent ? '<div class="pu-group"><span class="pu-kicker">RECENT TOURNAMENTS</span><div class="pu-recents" role="list">' + recent + '</div></div>' : '') + '</div></div>';
    }

    // The dialogs over the table: resume, abandon, pause. v = { t, liveId }
    function puDialogHTML(kind, v) {
        const t = v.t;
        if (kind === 'pause') return '<div class="pu-dlg" role="dialog" aria-label="Paused"><span class="pu-dlg-icon">' + PU_ICON.pause + '</span>' +
            '<span class="pu-dlg-t"><span class="pu-kicker">' + puEsc(t.name.toUpperCase()) + '</span><span class="pu-dlg-title">Paused</span><span class="pu-note">The shot clock is stopped.</span></span>' +
            '<div class="pu-dlg-acts"><button type="button" class="pu-primary" data-pu-act="unpause">RESUME</button>' +
            '<button type="button" class="pu-btn" data-pu-act="leave">Leave for now</button></div>' +
            '<span class="pu-note is-center">Leaving keeps the match saved. Resume it from Game mode.</span></div>';
        const live = (v.liveId && ptById(t, v.liveId)) || ptNext(t);
        const where = live ? ptRoundName(t.rounds, live.round) : 'Final';
        if (kind === 'abandon') return '<div class="pu-dlg is-hot" role="alertdialog" aria-label="Abandon tournament"><span class="pu-dlg-icon">' + PU_ICON.warn + '</span>' +
            '<span class="pu-dlg-t"><span class="pu-dlg-title">' + puEsc('Abandon ' + t.name + '?') + '</span><span class="pu-note">' + puEsc('The bracket and every result for all ' + t.slots.length + ' players will be deleted from this computer. This can\'t be undone.') + '</span></span>' +
            '<div class="pu-dlg-acts"><button type="button" class="pu-btn" data-pu-act="keep">Keep tournament</button><button type="button" class="pu-primary is-hot" data-pu-act="abandonYes">ABANDON TOURNAMENT</button></div></div>';
        const score = live ? ptScore(live) : [0, 0];
        return '<div class="pu-dlg" role="dialog" aria-label="Tournament in progress"><span class="pu-dlg-icon">' + PU_ICON.bracket + '</span>' +
            '<span class="pu-dlg-t"><span class="pu-kicker">TOURNAMENT IN PROGRESS</span><span class="pu-dlg-title">' + puEsc(t.name + ' · ' + where) + '</span>' +
            (live ? '<span class="pu-note">' + puEsc(t.slots[live.a].name + ' vs ' + t.slots[live.b].name + ', frame ' + (live.frames.length + 1)) + '</span>' : '') + '</span>' +
            (live ? '<div class="pu-dlg-score"><span>' + puEsc(t.slots[live.a].name) + '</span><span class="pu-dlg-n">' + score[0] + '–' + score[1] + '</span><span>' + puEsc(t.slots[live.b].name) + '</span></div>' : '') +
            '<div class="pu-dlg-acts"><button type="button" class="pu-primary" data-pu-act="resumeTour">RESUME</button><button type="button" class="pu-btn is-hot" data-pu-act="abandon">Abandon</button></div></div>';
    }

    // ── Mounting ──────────────────────────────────────────────────────
    function puMount(hud, on) {
        if (hud.pu) return hud.pu;
        const screen = document.createElement('div'), dialog = document.createElement('div');
        screen.className = 'pu-screen'; screen.hidden = true;
        dialog.className = 'pu-scrim'; dialog.hidden = true;
        hud.el.appendChild(screen); hud.el.appendChild(dialog);
        const act = e => {
            const b = e.target.closest && e.target.closest('[data-pu-act]');
            if (!b || b.disabled || !hud.el.contains(b)) return;
            const f = on[b.getAttribute('data-pu-act')];
            if (typeof f === 'function') f(b.getAttribute('data-pu-arg'));
        };
        const edit = e => {
            const f = e.target.getAttribute && e.target.getAttribute('data-pu-in');
            if (f && typeof on.edit === 'function') on.edit(f, e.target.value);
        };
        screen.addEventListener('click', act); dialog.addEventListener('click', act);
        screen.addEventListener('input', edit); screen.addEventListener('change', edit);
        // Keys typed into a field stay there: the host's number-key game shortcuts skip
        // inputs but not selects, so "3" in a race-to select would switch to Tetris.
        screen.addEventListener('keydown', e => { if (e.target.closest && e.target.closest('input, select, textarea')) e.stopPropagation(); });
        hud.pu = { screen, dialog, key: { screen: null, dialog: null } };
        return hud.pu;
    }
    // view = { screen: html | '', dialog: html | '', key: { screen, dialog } }
    function puSync(hud, on, view) {
        const pu = puMount(hud, on);
        if (pu.key.screen !== view.key.screen) {
            pu.key.screen = view.key.screen;
            // Keep keyboard focus on the same control across a re-render.
            const a = document.activeElement, had = a && pu.screen.contains(a) && a.getAttribute('data-pu-act');
            const sel = had ? '[data-pu-act="' + had + '"]' + (a.getAttribute('data-pu-arg') !== null ? '[data-pu-arg="' + a.getAttribute('data-pu-arg') + '"]' : '') : null;
            pu.screen.innerHTML = view.screen || '';
            pu.screen.hidden = !view.screen;
            const again = sel && pu.screen.querySelector(sel);
            if (again) again.focus({ preventScroll: true });
        }
        if (pu.key.dialog !== view.key.dialog) {
            pu.key.dialog = view.key.dialog;
            pu.dialog.innerHTML = view.dialog || '';
            pu.dialog.hidden = !view.dialog;
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — CPU (v2)
    // ═══════════════════════════════════════════════════════════════════
    // Four tiers on one planner:
    //   1  geometric candidates (direct, one-rail banks and kicks, two-ball
    //      combos), each with a make probability for the tier's aim error
    //   2  the best are played out on a cloned world and judged by prJudge, so
    //      scratches, fouls and early 8s are dropped unhit; the aim is first
    //      corrected for throw and squirt from the object ball's real departure
    //   3  survivors are tried with the tier's spins and speeds, scored on the
    //      best next shot from where the cue ball stops (pro: the best two)
    //   4  when no pot is likely enough, the safety that leaves the least
    //   5  execution noise per tier
    // Time-sliced: paPlan() returns a job; job.step(ms) works until the budget
    // is spent (a full trial is one shot to rest, about 3 ms).

    const PA_DEG = Math.PI / 180;
    // Tip offsets, in R (follow +y, right +x).
    const PA_TIPS = {
        stun: { x: 0, y: 0 }, follow: { x: 0, y: 0.35 }, draw: { x: 0, y: -0.45 },
        left: { x: -0.3, y: 0 }, right: { x: 0.3, y: 0 },
        followLeft: { x: -0.25, y: 0.3 }, followRight: { x: 0.25, y: 0.3 },
        drawLeft: { x: -0.25, y: -0.35 }, drawRight: { x: 0.25, y: -0.35 },
    };
    // aim: σ in degrees on direct pots, aimAlt on banks, kicks and combos; power: σ
    // as a fraction. top: candidates played out; keep: survivors given the spin ×
    // speed search; refine: aim corrections. safeBelow: play safe when the best
    // pot's make probability is under it. robust: the top three lines are replayed
    // this many times with the tier's noise, marking down any that foul or lose
    // when missed (zero-noise tiers play what they verified); robustSafe: the same
    // for safeties and escapes. sweep: with no pot or legal safety, turn the cue
    // round in 1° steps and play out the middle of each legal-first-hit gap.
    const PA_TIERS = {
        easy:   { label: 'Easy',   desc: 'Takes simple pots · misses often',     top: 4,  keep: 1, refine: 0, spins: ['stun'], speeds: [1],
                  position: 0, bank: false, kick: false, combo: false, safeBelow: 0,    aim: 1.2, aimAlt: 1.8, power: 0.12 },
        normal: { label: 'Normal', desc: 'Solid potting · little position play', top: 10, keep: 3, refine: 1, spins: ['stun', 'follow', 'draw'], speeds: [1, 1.4],
                  position: 1, bank: true,  kick: false, combo: false, safeBelow: 0.25, aim: 0.5, aimAlt: 0.8, power: 0.06, robust: 2 },
        hard:   { label: 'Hard',   desc: 'Plays position · rarely leaves a shot', top: 20, keep: 4, refine: 2, spins: ['stun', 'follow', 'draw', 'left', 'right'], speeds: [1, 1.4],
                  position: 1, bank: true,  kick: true,  combo: true,  safeBelow: 0.4,  aim: 0.2, aimAlt: 0.4, power: 0.02, robust: 3, sweep: true },
        pro:    { label: 'Pro',    desc: 'Hardly misses · call every shot',      top: 24, keep: 5, refine: 2,
                  spins: ['stun', 'follow', 'draw', 'left', 'right', 'followLeft', 'followRight', 'drawLeft', 'drawRight'], speeds: [1, 1.4],
                  position: 2, bank: true,  kick: true,  combo: true,  safeBelow: 0.5,  aim: 0,   aimAlt: 0.15, power: 0.0025, callEvery: true, robustSafe: 3, sweep: true },
    };
    const PA_TIER_NAMES = ['easy', 'normal', 'hard', 'pro'];
    // A hair of error even at zero noise; small, as the planner verifies on the physics it plays.
    const PA_SIGMA_FLOOR = 0.02 * PA_DEG;
    // Candidates are ORDERED as a steady club player would rate them, so every
    // tier tries the easy lines first; DECISIONS use the tier's own error.
    const PA_SIGMA_RANK = 0.35 * PA_DEG;
    const PA_MAX_CUT = 78 * PA_DEG;
    const PA_PLACE_BACK = [110, 170];         // ball in hand: this far behind the ghost ball

    // Standard normal from a uniform rng (Box–Muller).
    function paGauss(rng) {
        const u = Math.max(1e-12, rng()), v = rng();
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    // erf, Abramowitz and Stegun 7.1.26 (|error| < 1.5e-7).
    function paErf(x) {
        const s = x < 0 ? -1 : 1; x = Math.abs(x);
        const t = 1 / (1 + 0.3275911 * x);
        const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
        return s * y;
    }
    const paAngDiff = (a, b) => { let d = a - b; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); return d; };

    // Is a→b clear of every ball not in `skip`? A ball blocks when its centre comes within `gap`.
    function paClear(balls, ax, ay, bx, by, skip, gap) {
        const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
        for (const b of balls) {
            if (b.state === 'pocketed' || skip.indexOf(b.id) !== -1) continue;
            const t = Math.max(0, Math.min(1, ((b.x - ax) * dx + (b.y - ay) * dy) / L2));
            if (Math.hypot(ax + dx * t - b.x, ay + dy * t - b.y) < gap) return false;
        }
        return true;
    }

    // The balls the shooter may legally hit first, and the ones that count when potted.
    function paTargets(world, frame, seat) {
        const on = world.balls.filter(b => b.id !== 0 && b.state !== 'pocketed');
        if (frame.game === 'nine') return on.filter(b => b.id === pnLowest(world));
        const st = prStatusFrom(frame, seat, on.map(b => b.id));
        if (st.onThe8) return on.filter(b => b.id === 8);
        return on.filter(b => b.id !== 8 && (!st.group || prGroupOf(b.id) === st.group));
    }

    // Where to send a ball into pocket p: a fixed depth past the mouth's middle on the pocket's outward line, ·R: where
    // halfway to the old holes' centres was (the pockets rebuilt from the mouth, 2026-11-27, keep the CPU's aim).
    const PA_AIM = { corner: 1.1872, side: 0.5714 };
    function paAimPoint(p) {
        const mx = (p.mouth[0] + p.mouth[2]) / 2, my = (p.mouth[1] + p.mouth[3]) / 2, k = PA_AIM[p.kind] * PP_DEFAULTS.ballR;
        return { x: mx + p.u[0] * k, y: my + p.u[1] * k };
    }
    // How far off line a ball arriving along (dx, dy) can be and still drop;
    // corners forgive more than sides, both less as the approach flattens.
    function paPocketTol(p, dx, dy) {
        const nx = p.kind === 'corner' ? p.sx / Math.SQRT2 : 0, ny = p.kind === 'corner' ? p.sy / Math.SQRT2 : p.sy;
        const c = Math.max(0, (dx * nx + dy * ny) / (Math.hypot(dx, dy) || 1));
        // Scaled with the tighter pockets (pocket-probe.js drops: corners ×0.84, middles ×0.87; 11 and 15 before).
        return p.kind === 'corner' ? 9.3 * (0.55 + 0.45 * c) : Math.max(0, 13 * (c - 0.25) / 0.75);
    }
    // Aim error times the cut's gain (dθ_object / dθ_cue = d / (2R cos cut)),
    // against the pocket's angular tolerance seen from the object ball.
    function paMakeProb(dcg, cut, lop, tol, sigma, R) {
        if (tol <= 0) return 0;
        const gain = dcg / (2 * R * Math.max(0.15, Math.cos(cut)));
        const s = Math.max(sigma, PA_SIGMA_FLOOR) * gain;
        const p = paErf((tol / Math.max(lop, 1)) / (Math.SQRT2 * s));
        return p * (1 - 0.08 * Math.min(1, (dcg + lop) / 1400));
    }

    // Base speed: the object ball reaches the pocket with a little pace left.
    function paBaseSpeed(cfg, dcg, cut, lop) {
        const a = cfg.muRoll * cfg.gravity;
        const vObj = 1.4 * Math.sqrt(200 * 200 + 2 * a * lop);
        const vc = vObj / Math.max(0.2, Math.cos(cut));
        return Math.max(450, Math.min(cfg.maxSpeed * 0.85, 1.4 * Math.sqrt(vc * vc + 2 * a * dcg)));
    }

    // Every pot from (cx, cy), best first.
    function paCandidates(world, frame, seat, cx, cy, tier, directOnly) {
        const T = directOnly ? Object.assign({}, PA_TIERS[tier] || PA_TIERS.normal, { bank: false, kick: false, combo: false }) : (PA_TIERS[tier] || PA_TIERS.normal);
        const R = world.cfg.ballR, t = world.table, cfg = world.cfg, out = [];
        const targets = paTargets(world, frame, seat);
        const sigma = T.aim * PA_DEG, sigmaAlt = T.aimAlt * PA_DEG;
        const gap = 2 * R - 0.5;
        // p: the tier's make probability (decides); rank: a steady player's (orders).
        const odds = (dcg, cut, lop, tol, sig, k) => ({ p: k * paMakeProb(dcg, cut, lop, tol, sig, R), rank: k * paMakeProb(dcg, cut, lop, tol, Math.max(sig, PA_SIGMA_RANK), R) });
        const push = (c) => { if (c.rank > 0.01) out.push(c); };
        const direct = (b, p, pi, fromX, fromY, kind, extra) => {
            const ap = paAimPoint(p);
            const tx = ap.x - b.x, ty = ap.y - b.y, tl = Math.hypot(tx, ty);
            const gx = b.x - tx / tl * 2 * R, gy = b.y - ty / tl * 2 * R;
            const ax = gx - fromX, ay = gy - fromY, al = Math.hypot(ax, ay);
            if (al < 1) return null;
            const cut = Math.acos(Math.max(-1, Math.min(1, (ax * tx + ay * ty) / (al * tl))));
            if (cut > PA_MAX_CUT) return null;
            if (!paClear(world.balls, fromX, fromY, gx, gy, [0, b.id].concat(extra || []), gap)) return null;
            if (!paClear(world.balls, b.x, b.y, ap.x, ap.y, [0, b.id].concat(extra || []), gap)) return null;
            return { kind: kind || 'direct', ball: b.id, pocket: pi, angle: Math.atan2(ay, ax), gx, gy, dcg: al, cut, lop: tl,
                want: Math.atan2(ty, tx), tol: paPocketTol(p, tx, ty) };
        };
        // Cushion lines for a ball's centre: x = ±(HL − R), y = ±(HW − R).
        const rails = [{ axis: 'x', v: t.halfLength - R }, { axis: 'x', v: -(t.halfLength - R) }, { axis: 'y', v: t.halfWidth - R }, { axis: 'y', v: -(t.halfWidth - R) }];
        const mirror = (x, y, r) => (r.axis === 'x' ? { x: 2 * r.v - x, y } : { x, y: 2 * r.v - y });
        const railHit = (ax, ay, bx, by, r) => {
            // Where the line from a to b's mirror crosses the rail line, if it does between them.
            const m = mirror(bx, by, r);
            const da = r.axis === 'x' ? r.v - ax : r.v - ay, dm = r.axis === 'x' ? m.x - ax : m.y - ay;
            if (Math.abs(dm) < 1e-9 || da / dm <= 0 || da / dm >= 1) return null;
            const k = da / dm, hx = ax + (m.x - ax) * k, hy = ay + (m.y - ay) * k;
            // Keep clear of the pockets: a bank off a jaw is a guess.
            if (r.axis === 'x' ? Math.abs(hy) > t.halfWidth - 50 : Math.abs(hx) > t.halfLength - 50 || Math.abs(hx) < 45) return null;
            return { x: hx, y: hy, m };
        };

        // Cue ball → a → b into the pocket. The first ball hit is a, so a must be legal (it is).
        const comboTry = (a, b, p, pi) => {
            if (a === b) return;
            const ap = paAimPoint(p);
            const tx = ap.x - b.x, ty = ap.y - b.y, tl = Math.hypot(tx, ty);
            const gbx = b.x - tx / tl * 2 * R, gby = b.y - ty / tl * 2 * R;       // where a must hit b
            const ux = gbx - a.x, uy = gby - a.y, ul = Math.hypot(ux, uy);
            if (ul < 1 || ul > 350) return;
            const cutB = Math.acos(Math.max(-1, Math.min(1, (ux * tx + uy * ty) / (ul * tl))));
            if (cutB > 35 * PA_DEG) return;
            const gx = a.x - ux / ul * 2 * R, gy = a.y - uy / ul * 2 * R;
            const ax = gx - cx, ay = gy - cy, al = Math.hypot(ax, ay);
            const cutA = Math.acos(Math.max(-1, Math.min(1, (ax * ux + ay * uy) / (al * ul))));
            if (cutA > 45 * PA_DEG) return;
            if (!paClear(world.balls, cx, cy, gx, gy, [0, a.id], gap) || !paClear(world.balls, a.x, a.y, gbx, gby, [0, a.id, b.id], gap) ||
                !paClear(world.balls, b.x, b.y, ap.x, ap.y, [0, a.id, b.id], gap)) return;
            const oB = odds(ul, cutB, tl, paPocketTol(p, tx, ty), sigmaAlt, 1), oA = odds(al, cutA, ul, 2 * R * 0.35, sigmaAlt, 1);
            push({ kind: 'combo', ball: a.id, pots: b.id, pocket: pi, angle: Math.atan2(ay, ax), gx, gy, dcg: al, cut: cutA, lop: ul, want: Math.atan2(uy, ux),
                tol: 2 * R * 0.35, p: 0.8 * oA.p * oB.p, rank: 0.8 * oA.rank * oB.rank, speed: paBaseSpeed(cfg, al, cutA, (ul + tl) / Math.max(0.3, Math.cos(cutB))) });
        };
        for (const b of targets) {
            t.pockets.forEach((p, pi) => {
                const d = direct(b, p, pi, cx, cy);
                if (d) { Object.assign(d, odds(d.dcg, d.cut, d.lop, d.tol, sigma, 1)); d.speed = paBaseSpeed(cfg, d.dcg, d.cut, d.lop); push(d); }
                if (T.bank) rails.forEach(r => {
                    // Object ball off one rail into the pocket: aim it at the pocket's mirror.
                    const ap = paAimPoint(p), h = railHit(b.x, b.y, ap.x, ap.y, r);
                    if (!h) return;
                    if (!paClear(world.balls, b.x, b.y, h.x, h.y, [0, b.id], gap) || !paClear(world.balls, h.x, h.y, ap.x, ap.y, [0, b.id], gap)) return;
                    const tx = h.x - b.x, ty = h.y - b.y, tl = Math.hypot(tx, ty);
                    const gx = b.x - tx / tl * 2 * R, gy = b.y - ty / tl * 2 * R;
                    const ax = gx - cx, ay = gy - cy, al = Math.hypot(ax, ay);
                    const cut = Math.acos(Math.max(-1, Math.min(1, (ax * tx + ay * ty) / (al * tl))));
                    if (cut > 60 * PA_DEG || !paClear(world.balls, cx, cy, gx, gy, [0, b.id], gap)) return;
                    const lop = tl + Math.hypot(ap.x - h.x, ap.y - h.y);
                    const tol = paPocketTol(p, ap.x - h.x, ap.y - h.y) * 0.7;
                    push({ kind: 'bank', ball: b.id, pocket: pi, angle: Math.atan2(ay, ax), gx, gy, dcg: al, cut, lop, want: Math.atan2(ty, tx), tol,
                        ...odds(al, cut, lop, tol, sigmaAlt, 0.75), speed: paBaseSpeed(cfg, al, cut, tl + (lop - tl) / 0.64) });
                });
                if (T.kick) rails.forEach(r => {
                    // Cue ball off one rail onto the ghost ball.
                    const ap = paAimPoint(p);
                    const tx = ap.x - b.x, ty = ap.y - b.y, tl = Math.hypot(tx, ty);
                    const gx = b.x - tx / tl * 2 * R, gy = b.y - ty / tl * 2 * R;
                    if (!paClear(world.balls, b.x, b.y, ap.x, ap.y, [0, b.id], gap)) return;
                    const h = railHit(cx, cy, gx, gy, r);
                    if (!h || !paClear(world.balls, cx, cy, h.x, h.y, [0], gap) || !paClear(world.balls, h.x, h.y, gx, gy, [0, b.id], gap)) return;
                    const ix = gx - h.x, iy = gy - h.y, il = Math.hypot(ix, iy);
                    const cut = Math.acos(Math.max(-1, Math.min(1, (ix * tx + iy * ty) / (il * tl))));
                    if (cut > 50 * PA_DEG) return;
                    const dcg = Math.hypot(h.x - cx, h.y - cy) + il;
                    push({ kind: 'kick', ball: b.id, pocket: pi, angle: Math.atan2(h.y - cy, h.x - cx), gx, gy, dcg, cut, lop: tl, want: Math.atan2(ty, tx),
                        tol: paPocketTol(p, tx, ty), ...odds(dcg, cut, tl, paPocketTol(p, tx, ty), sigmaAlt, 0.55), speed: paBaseSpeed(cfg, dcg / 0.8, cut, tl) });
                });
                if (T.combo) targets.forEach(a => comboTry(a, b, p, pi));
            });
        }
        // 9-ball: the lowest ball into any other, the 9 above all; normal tier up
        if (frame.game === 'nine' && !directOnly && tier !== 'easy') world.balls.forEach(b => b.id && b.state !== 'pocketed' && t.pockets.forEach((p, pi) => targets.forEach(a => comboTry(a, b, p, pi))));
        return out.sort((a, b) => b.rank - a.rank);
    }

    // The pots left for `seat` from the cue ball (direct only, so cheap): what position is worth.
    function paNextShots(world, frame, seat, tier) {
        const cue = world.balls.find(b => b.id === 0);
        if (!cue || cue.state === 'pocketed') return [];
        // Steady-player ranks: at zero noise every p is near 1, and position means an easy shot.
        return paCandidates(world, frame, seat, cue.x, cue.y, tier === 'pro' ? 'hard' : tier, true).map(c => c.rank);
    }

    // The first ball the cue ball touches on this shot, or -1 (none before it stops).
    function paFirstContact(world, shot) {
        const w = ppCloneWorld(world);
        ppStrike(w, shot);
        for (let i = 0; i < 400; i++) {
            ppStep(w, 1 / 60);
            const hit = w.log.find(e => e.type === 'ball' && (e.a === 0 || e.b === 0));
            if (hit) return hit.a === 0 ? hit.b : hit.a;
            if (ppSettled(w)) return -1;
        }
        return -1;
    }

    // The angle the first object ball actually leaves at, or null.
    function paDeparture(world, shot, ballId) {
        const w = ppCloneWorld(world);
        ppStrike(w, shot);
        const t0 = w.t;
        for (let i = 0; i < 360 && w.t - t0 < 4; i++) {
            ppStep(w, 1 / 60);
            if (w.log.some(e => e.type === 'ball' && (e.a === 0 || e.b === 0))) {
                const hit = w.log.find(e => e.type === 'ball' && (e.a === 0 || e.b === 0));
                const other = hit.a === 0 ? hit.b : hit.a;
                if (other !== ballId) return null;
                const b = w.balls.find(o => o.id === ballId);
                return Math.hypot(b.vx, b.vy) > 1 ? Math.atan2(b.vy, b.vx) : null;
            }
            if (ppSettled(w)) return null;
        }
        return null;
    }
    // Corrects for throw and squirt: the departure error over the cut's gain moves the cue.
    function paRefine(world, cand, shot, n, R) {
        if (cand.kind === 'kick') return shot;
        let s = shot;
        const gain = cand.dcg / (2 * R * Math.max(0.15, Math.cos(cand.cut)));
        for (let i = 0; i < n; i++) {
            const dep = paDeparture(world, s, cand.ball);
            if (dep === null) break;
            const err = paAngDiff(dep, cand.want);
            if (Math.abs(err) < 0.05 * PA_DEG) break;
            // Turning the cue one way sends the object ball the other: dθ_object = −gain · dθ_cue.
            s = Object.assign({}, s, { angle: s.angle + err / gain });
        }
        return s;
    }

    function paTrial(world, frame, seat, shot) {
        const w = ppCloneWorld(world);
        ppStrike(w, shot);
        ppSimulate(w);
        return { w, v: (frame.game === 'nine' ? pnJudge : prJudge)(frame, w, shot.call) };
    }
    // `p` is the aimed line's make probability; position is the next shot's.
    function paScore(r, seat, tier, p) {
        const v = r.v, T = PA_TIERS[tier];
        if (v.frameOver) return v.winner === seat ? 1e6 : -1e6;
        if (v.foul) return -1000;
        if (!v.continues) return -500;
        let pos = 0;
        if (T.position) {
            const next = paNextShots(r.w, v.next, seat, tier).sort((a, b) => b - a);
            pos = (next[0] || 0) + (T.position > 1 ? 0.5 * (next[1] || 0) : 0);
        }
        return 1000 * p + 300 * pos;
    }
    // A safety's worth: the opponent's best chance after it, as low as possible.
    function paSafetyScore(r, seat) {
        const v = r.v;
        if (v.frameOver) return v.winner === seat ? 1e6 : -1e6;
        if (v.foul) return -1000;
        if (v.continues) return 600;          // a pot on a safety is a bonus
        const opp = 3 - seat;
        const best = Math.max(0, ...paNextShots(r.w, v.next, opp, 'normal'));
        return 400 * (1 - best);
    }

    // opts: { tier, rng, noise (default true), aimDeg / powerFrac (override the tier's
    // execution noise) }. job.shot = { angle, speed, tipX, tipY, call }; job.plan is
    // 'break' | 'pot' | 'safety' | 'escape' | 'fallback'; job.kind the line.
    function paPlan(world, frame, opts) {
        const o = opts || {}, seat = frame.turn, cfg = world.cfg, R = cfg.ballR;
        const tier = PA_TIERS[o.tier] ? o.tier : 'normal', T = PA_TIERS[tier];
        const cue = world.balls.find(b => b.id === 0);
        const st = prStatus(frame, world, seat);
        const job = { done: false, shot: null, tried: 0, plan: '', tier };
        let lineKind = 'direct';
        const finish = (shot, plan) => {
            const s = Object.assign({ tipX: 0, tipY: 0, call: -1 }, shot);
            if (o.noise !== false && o.rng) {
                const aim = (o.aimDeg !== undefined ? o.aimDeg : lineKind === 'direct' ? T.aim : T.aimAlt) * PA_DEG;
                const pw = o.powerFrac !== undefined ? o.powerFrac : T.power;
                s.angle += paGauss(o.rng) * aim;
                s.speed = Math.max(150, Math.min(cfg.maxSpeed, s.speed * (1 + paGauss(o.rng) * pw)));
            }
            job.shot = s; job.plan = plan; job.kind = plan === 'break' ? 'break' : lineKind; job.done = true;
        };

        // The break: near full power at the head ball, never called.
        if (frame.isBreak) {
            const apex = world.balls.filter(b => b.id !== 0 && b.state !== 'pocketed').sort((a, b) => a.x - b.x)[0];
            job.step = () => {
                finish({ angle: Math.atan2(apex.y - cue.y, apex.x - cue.x), speed: cfg.maxSpeed * (tier === 'easy' ? 0.82 : 0.96) }, 'break');
                return true;
            };
            return job;
        }

        const cands = paCandidates(world, frame, seat, cue.x, cue.y, tier).slice(0, T.top);
        const call = c => (st.callRequired ? c.pocket : -1);
        const legal = new Set(paTargets(world, frame, seat).map(b => b.id));
        const stageA = cands.map(c => ({ c }));
        const good = [], variants = [], safeties = [], scored = [], robustQ = [], safeScored = [], safeQ = [];
        let stage = 'A', bestPot = null, bestSafe = null, bestEscape = null, swept = false;
        const sweep = [], escapes = [];
        const safeReps = T.robustSafe || T.robust;

        // Safeties: each legal ball full and half-ball either side, soft; and one-rail kicks at it.
        const makeSafeties = () => {
            const tg = paTargets(world, frame, seat)
                .sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y)).slice(0, 3);
            tg.forEach(b => {
                const base = Math.atan2(b.y - cue.y, b.x - cue.x), dist = Math.hypot(b.x - cue.x, b.y - cue.y);
                const half = Math.asin(Math.min(1, R / Math.max(dist, 2 * R)));
                [0, half, -half].forEach(off => [0.45, 0.7].forEach(k => {
                    if (!paClear(world.balls, cue.x, cue.y, b.x, b.y, [0, b.id], 2 * R - 0.5)) return;
                    safeties.push({ angle: base + off, speed: Math.max(500, Math.min(1900, k * 1.4 * Math.sqrt(2 * cfg.muRoll * cfg.gravity * (dist + 400)))), call: -1 });
                }));
                const t = world.table;
                [['x', t.halfLength - R], ['x', -(t.halfLength - R)], ['y', t.halfWidth - R], ['y', -(t.halfWidth - R)]].forEach(([axis, v]) => {
                    const m = axis === 'x' ? { x: 2 * v - b.x, y: b.y } : { x: b.x, y: 2 * v - b.y };
                    const da = axis === 'x' ? v - cue.x : v - cue.y, dm = axis === 'x' ? m.x - cue.x : m.y - cue.y;
                    if (Math.abs(dm) < 1e-9 || da / dm <= 0 || da / dm >= 1) return;
                    const k = da / dm, hx = cue.x + (m.x - cue.x) * k, hy = cue.y + (m.y - cue.y) * k;
                    if (!paClear(world.balls, cue.x, cue.y, hx, hy, [0], 2 * R - 0.5) || !paClear(world.balls, hx, hy, b.x, b.y, [0, b.id], 2 * R - 0.5)) return;
                    const ang = Math.atan2(hy - cue.y, hx - cue.x), len = Math.hypot(hx - cue.x, hy - cue.y) + Math.hypot(b.x - hx, b.y - hy);
                    [1.1, 1.5].forEach(q => safeties.push({ angle: ang, speed: Math.min(2400, q * 1.4 * Math.sqrt(2 * cfg.muRoll * cfg.gravity * (len / 0.8 + 300))), call: -1 }));
                });
            });
        };

        const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
        job.step = budgetMs => {
            if (job.done) return true;
            const t0 = now();
            const spent = () => budgetMs !== undefined && now() - t0 >= budgetMs;
            while (!spent()) {
                if (stage === 'A') {
                    // Stage A: does the line pot, cleanly, with stun at its base speed?
                    const item = stageA.shift();
                    if (!item) {
                        stage = 'B';
                        good.sort((a, b) => b.c.rank - a.c.rank).slice(0, T.keep).forEach(g => T.spins.forEach(sp => T.speeds.forEach(k => variants.push({ c: g.c, base: g.shot, sp, k }))));
                        continue;
                    }
                    const c = item.c;
                    let shot = { angle: c.angle, speed: c.speed, tipX: 0, tipY: 0, call: call(c) };
                    shot = paRefine(world, c, shot, T.refine, R);
                    const r = paTrial(world, frame, seat, shot);
                    job.tried++;
                    if (r.v.frameOver && r.v.winner === seat) { lineKind = c.kind; finish(shot, 'pot'); return true; }
                    if (!r.v.foul && r.v.continues && !r.v.frameOver) good.push({ c, shot, r });
                } else if (stage === 'B') {
                    // Stage B: the survivors, with the tier's spins and speeds, for position.
                    const item = variants.shift();
                    if (!item) {
                        // Robustness: the best three lines, replayed with the tier's noise.
                        if (T.robust && o.rng && o.noise !== false && scored.length) {
                            scored.sort((a, b) => b.score - a.score).slice(0, 3).forEach(e => { e.bad = 0; e.n = 0; for (let i = 0; i < T.robust; i++) robustQ.push(e); });
                            stage = 'R';
                            continue;
                        }
                        // No pot: every tier looks for an escape; an unlikely pot: safe tiers look for a safety.
                        const needSafe = !bestPot || bestPot.score <= 0 || (T.safeBelow > 0 && bestPot.c.p < T.safeBelow);
                        if (needSafe) { makeSafeties(); stage = 'S'; } else stage = 'done';
                        continue;
                    }
                    const tip = PA_TIPS[item.sp];
                    // From stage A's corrected aim; spin changes throw and squirt, so one more correction.
                    let shot = { angle: item.base.angle, speed: Math.min(cfg.maxSpeed * 0.9, item.c.speed * item.k), tipX: tip.x, tipY: tip.y, call: call(item.c) };
                    shot = paRefine(world, item.c, shot, Math.min(1, T.refine), R);
                    const r = paTrial(world, frame, seat, shot);
                    job.tried++;
                    const score = paScore(r, seat, tier, item.c.p);
                    scored.push({ c: item.c, shot, score });
                    if (!bestPot || score > bestPot.score) bestPot = { c: item.c, shot, score };
                } else if (stage === 'R') {
                    const e = robustQ.shift();
                    if (!e) {
                        // Marked down by how often the line fouls or loses the frame when missed.
                        scored.slice(0, 3).forEach(x => { if (x.n) x.score -= 900 * x.bad / x.n; });
                        bestPot = scored.slice(0, 3).reduce((m, x) => (!m || x.score > m.score ? x : m), null);
                        const needSafe = !bestPot || bestPot.score <= 0 || (T.safeBelow > 0 && bestPot.c.p < T.safeBelow);
                        if (needSafe) { makeSafeties(); stage = 'S'; } else stage = 'done';
                        continue;
                    }
                    const aim = (e.c.kind === 'direct' ? T.aim : T.aimAlt) * PA_DEG;
                    const shot = Object.assign({}, e.shot, { angle: e.shot.angle + paGauss(o.rng) * aim, speed: e.shot.speed * (1 + paGauss(o.rng) * T.power) });
                    const r = paTrial(world, frame, seat, shot);
                    job.tried++;
                    e.n++;
                    if (r.v.foul || (r.v.frameOver && r.v.winner !== seat)) e.bad += r.v.frameOver ? 2 : 1;
                } else if (stage === 'S') {
                    const shot = safeties.shift();
                    if (!shot) {
                        // Replay the best three with noise: one that fouls when slightly off is no safety.
                        if (safeReps && o.rng && o.noise !== false && safeScored.length) {
                            safeScored.sort((a, b) => b.score - a.score).slice(0, 3).forEach(e => { e.bad = 0; e.n = 0; for (let i = 0; i < safeReps; i++) safeQ.push(e); });
                            stage = 'SR';
                        } else stage = 'done';
                        continue;
                    }
                    const r = paTrial(world, frame, seat, shot);
                    job.tried++;
                    const score = paSafetyScore(r, seat);
                    safeScored.push({ shot, score });
                    if (!bestSafe || score > bestSafe.score) bestSafe = { shot, score };
                } else if (stage === 'SR') {
                    const e = safeQ.shift();
                    if (!e) {
                        safeScored.slice(0, 3).forEach(x => { if (x.n) x.score -= 1200 * x.bad / x.n; });
                        bestSafe = safeScored.slice(0, 3).reduce((m, x) => (!m || x.score > m.score ? x : m), null);
                        stage = 'done';
                        continue;
                    }
                    const shot = Object.assign({}, e.shot, { angle: e.shot.angle + paGauss(o.rng) * T.aimAlt * PA_DEG, speed: e.shot.speed * (1 + paGauss(o.rng) * T.power) });
                    const r = paTrial(world, frame, seat, shot);
                    job.tried++;
                    e.n++;
                    if (r.v.foul || (r.v.frameOver && r.v.winner !== seat)) e.bad += r.v.frameOver ? 2 : 1;
                } else if (stage === 'K') {
                    // The sweep: the first ball hit, one degree at a time.
                    const a = sweep.length;
                    if (a < 360) { sweep.push(legal.has(paFirstContact(world, { angle: a * PA_DEG, speed: 1800, tipX: 0, tipY: 0 }))); continue; }
                    // Legal gaps, widest first; each gap's middle forgives the most aim error.
                    const gaps = [];
                    const start = sweep.indexOf(false);
                    if (start === -1) gaps.push({ mid: 0, n: 360 });
                    else for (let i = 1, run = 0; i <= 360; i++) {
                        const at = (start + i) % 360;
                        if (sweep[at] && i < 360) { run++; continue; }
                        if (run) gaps.push({ mid: at - 1 - (run - 1) / 2, n: run });
                        run = 0;
                    }
                    gaps.sort((x, y) => y.n - x.n).slice(0, 10).forEach(g => [1400, 2300].forEach(sp =>
                        escapes.push({ angle: g.mid * PA_DEG, speed: Math.min(cfg.maxSpeed, sp), tipX: 0, tipY: 0, call: -1 })));
                    stage = 'K2';
                } else if (stage === 'K2') {
                    const shot = escapes.shift();
                    if (!shot) { stage = 'done'; continue; }
                    const r = paTrial(world, frame, seat, shot);
                    job.tried++;
                    if (r.v.foul || (r.v.frameOver && r.v.winner !== seat)) continue;
                    const score = paSafetyScore(r, seat);
                    if (!bestEscape || score > bestEscape.score) bestEscape = { shot, score };
                } else {
                    // Nothing pots and no legal safety: sweeping tiers look for an escape first.
                    const settled = (bestPot && bestPot.score > 0) || (bestSafe && bestSafe.score > 0) || good.length;
                    if (!settled && (T.sweep || frame.game === 'nine') && !swept) { swept = true; stage = 'K'; continue; }
                    // A likely pot; else a safety that leaves little; else the best pot; else a
                    // stage A survivor; else an escape; else a roll.
                    const potOk = bestPot && bestPot.score > 0;
                    if (potOk && (bestPot.c.p >= T.safeBelow || !bestSafe || bestSafe.score < 250)) { lineKind = bestPot.c.kind; finish(bestPot.shot, 'pot'); }
                    else if (bestSafe && bestSafe.score > 0) { lineKind = 'safety'; finish(bestSafe.shot, 'safety'); }
                    else if (potOk) { lineKind = bestPot.c.kind; finish(bestPot.shot, 'pot'); }
                    else if (good.length) { lineKind = good[0].c.kind; finish(good[0].shot, 'pot'); }
                    else if (bestEscape) { lineKind = 'safety'; finish(bestEscape.shot, 'escape'); }
                    else {
                        // Nothing clean at all: roll a legal ball, the nearest, softly.
                        const b = paTargets(world, frame, seat).sort((x, y) => Math.hypot(x.x - cue.x, x.y - cue.y) - Math.hypot(y.x - cue.x, y.y - cue.y))[0];
                        const near = b ? world.table.pockets.reduce((m, p, i) => (Math.hypot(p.x - b.x, p.y - b.y) < Math.hypot(world.table.pockets[m].x - b.x, world.table.pockets[m].y - b.y) ? i : m), 0) : -1;
                        lineKind = 'safety';
                        finish(b ? { angle: Math.atan2(b.y - cue.y, b.x - cue.x), speed: 1200, call: st.callRequired ? near : -1 } : { angle: 0, speed: 1200 }, 'fallback');
                    }
                    return true;
                }
            }
            return false;
        };
        return job;
    }

    // Ball in hand: behind the easiest pot's ghost ball, straight or slightly angled;
    // on the break, mid kitchen.
    function paPlace(world, frame, rng, tier) {
        const t = world.table, R = world.cfg.ballR, zone = frame.ballInHand;
        if (zone === 'kitchen') {
            const y = rng ? (rng() - 0.5) * 120 : 0;
            return [t.headX - 60, y];
        }
        const T = PA_TIERS[tier] || PA_TIERS.normal;
        const sigma = T.aim * PA_DEG;
        let best = null;
        for (const b of paTargets(world, frame, frame.turn)) {
            t.pockets.forEach(p => {
                const ap = paAimPoint(p);
                const tx = ap.x - b.x, ty = ap.y - b.y, tl = Math.hypot(tx, ty), ux = tx / tl, uy = ty / tl;
                const gx = b.x - ux * 2 * R, gy = b.y - uy * 2 * R;
                if (!paClear(world.balls, b.x, b.y, ap.x, ap.y, [0, b.id], 2 * R - 0.5)) return;
                const tol = paPocketTol(p, tx, ty);
                PA_PLACE_BACK.forEach(D => [0, 12, -12].forEach(deg => {
                    const a = Math.atan2(uy, ux) + deg * PA_DEG;
                    const x = gx - Math.cos(a) * D, y = gy - Math.sin(a) * D;
                    if (prCanPlace(world, x, y, zone)) return;
                    if (!paClear(world.balls, x, y, gx, gy, [0, b.id], 2 * R - 0.5)) return;
                    // A slight angle is worth a little: the cue ball can be steered after it.
                    const score = paMakeProb(D, Math.abs(deg) * PA_DEG, tl, tol, sigma, R) + (deg ? 0.02 : 0);
                    if (!best || score > best.score) best = { x, y, score };
                }));
            });
        }
        if (best) return [best.x, best.y];
        // Nowhere clean: the first free spot on a coarse grid.
        for (let x = -400; x <= 400; x += 50) for (let y = -200; y <= 200; y += 50) if (!prCanPlace(world, x, y, zone)) return [x, y];
        return [t.headX - 60, 0];
    }

    // Adaptive difficulty from your record, as Ludo's. Never climbs to pro on its
    // own (pro calls every shot for you too); a pinned tier wins.
    function paAdaptiveTier(rec) {
        const wins = (rec && rec.wins) || 0, losses = (rec && rec.losses) || 0, games = wins + losses;
        if (games < 5) return 'normal';
        const rate = wins / games;
        if (rate < 0.35) return 'easy';
        if (rate <= 0.65) return 'normal';
        return 'hard';
    }
    function paTierFor(pref, rec) {
        return PA_TIERS[pref] ? pref : paAdaptiveTier(rec);
    }

    // ═══════════════════════════════════════════════════════════════════
    // SNOOKER — CPU
    // ═══════════════════════════════════════════════════════════════════
    // pool-ai.js's pipeline on snooker's rules:
    //   A  each ball on (with its nomination and called pocket) into each pocket that
    //      takes it, played out on a copy with the aim corrected, judged by psJudge
    //   B  survivors with the tier's spins and paces, in points expected:
    //      p·(points + γ·position) − (1−p)·what a miss leaves − fouls·(penalty + 3)
    //   R  the best lines replayed with the tier's noise: fouls, and the leave on a miss
    //   S  safeties (nearest three balls on, full/half/thin and one-rail kicks), scored
    //      by the opponent's best shot after them, then refined
    //   K  snookered: pool's sweep for gaps that meet a ball on (pro 1°, easy 6°)
    // The break-off is a script per reds count (snooker-break-tune.js) with a local
    // search fallback. Time-sliced like paPlan; each tier caps its trials (5–8 ms each).

    // aim / power: execution σ (degrees, fraction); top: candidates played out; keep:
    // survivors given the spin × pace search; refine: aim corrections; robust: noisy
    // replays; safeTrials: safeties tried; gamma: position's worth; miss: weight of the
    // leave on a miss; attack: points of bias toward the pot; safeBelow: look for a
    // safety under this p; trials: cap on shots played out; maxMs: thinking time once a
    // legal shot is in hand. When picked, hard calls the colours and pro every ball (lockCall).
    const PA_SN_TIERS = {
        easy:   { label: 'Easy',   aim: 0.28, power: 0.10,  top: 5,  keep: 1, refine: 1, spins: ['stun'], speeds: [1],
                  robust: 0, safeTrials: 8,  gamma: 0,   miss: 0.2, attack: 3,   safeBelow: 0.1,  trials: 16,  maxMs: 250,  sweepStep: 6 },
        normal: { label: 'Normal', aim: 0.2,  power: 0.07,  top: 8,  keep: 2, refine: 1, spins: ['stun', 'follow', 'draw'], speeds: [1, 1.3],
                  robust: 2, safeTrials: 12, gamma: 0.5, miss: 0.6, attack: 1,   safeBelow: 0.5,  trials: 36,  maxMs: 600,  sweepStep: 3 },
        hard:   { label: 'Hard',   aim: 0.09, power: 0.033, top: 12, keep: 3, refine: 2, spins: ['stun', 'follow', 'draw', 'left', 'right'], speeds: [0.8, 1, 1.3],
                  robust: 3, safeTrials: 20, gamma: 0.8, miss: 1,   attack: 0.3, safeBelow: 0.7,  trials: 70,  maxMs: 1000, sweepStep: 1.5, call: 'colours' },
        pro:    { label: 'Pro',    aim: 0.0425, power: 0.015, top: 14, keep: 4, refine: 2,
                  spins: ['stun', 'follow', 'draw', 'left', 'right', 'followLeft', 'followRight', 'drawLeft', 'drawRight'], speeds: [0.8, 1, 1.3],
                  robust: 3, safeTrials: 28, gamma: 1,   miss: 1,   attack: 0,   safeBelow: 0.8,  trials: 120, maxMs: 1400, sweepStep: 1, call: 'all' },
    };
    const PA_SN_NAMES = ['easy', 'normal', 'hard', 'pro'];
    // What a steady club player's odds are: candidates are ordered, and leaves judged, by it.
    const PA_SN_RANK = 0.12 * PA_DEG;
    // Break-offs (tuned by snooker-break-tune.js: no foul on 4 racks × ±0.1° × both sides):
    // cue ball at (x, y·side) in the D, the back red on that side hit `off` R wide, at
    // `speed`, tip (tipX·side, tipY); side mirrors it.
    const PA_SN_BREAKS = {
        15: { x: -305, y: 45, off: 1.6, speed: 1100, tipX: 0, tipY: 0 },
        10: { x: -305, y: 15, off: 1.6, speed: 1100, tipX: 0, tipY: 0 },
        6:  { x: -335, y: 15, off: 1.45, speed: 1250, tipX: 0, tipY: 0 },
    };

    // A fixed depth past the mouth's middle on the pocket's outward line, ·R: where 0.35 r in from the old holes' centres
    // was (the pockets rebuilt from the mouth, 2026-11-27, keep the CPU's aim).
    const PA_SN_AIM = { corner: 1.1616, side: 0.4857 };
    function paSnAimPoint(p) {
        const k = PA_SN_AIM[p.kind] * PS_TABLE.ballR, m = p.mouth;
        return { x: (m[0] + m[2]) / 2 + p.u[0] * k, y: (m[1] + m[3]) / 2 + p.u[1] * k };
    }
    // Drop tolerance as snooker-verify §1 measures it: a corner takes about ±6 u down its
    // diagonal (±8 off a jaw), even along the cushion; a middle pocket ±8 square on,
    // closing as the angle opens.
    function paSnPocketTol(p, dx, dy) {
        const L = Math.hypot(dx, dy) || 1;
        if (p.kind === 'corner') {
            const c = (dx * p.sx + dy * p.sy) / (Math.SQRT2 * L);
            return c < Math.cos(55 * PA_DEG) ? 0 : 6.1 * (0.35 + 0.65 * c);     // tighter pockets: ×0.87 (7 before)
        }
        const c = dy * p.sy / L;
        return c < Math.cos(70 * PA_DEG) ? 0 : 7.6 * Math.pow(c, 0.7);         // ×0.9 (8.5 before)
    }
    // What potting the ball on is worth now; paSnFollow adds a little for what it opens.
    function paSnPoints(frame, id) {
        if (frame.freeBall) return frame.phase === 'clearance' ? frame.next : 1;
        if (frame.phase === 'reds') return 1;
        if (frame.phase === 'colour') return psValue(id);
        return frame.next;
    }
    const paSnFollow = frame => (frame.phase === 'reds' && !frame.freeBall ? 2.5 : frame.phase === 'clearance' ? 0.4 * Math.min(7, frame.next + 1) : 0);

    // Every direct pot from (cx, cy) (each nominable colour with its nomination), best first
    // by a steady player's odds; p is the make probability at `sigma`.
    function paSnCandidates(world, frame, cx, cy, sigma) {
        const R = world.cfg.ballR, t = world.table, cfg = world.cfg, gap = 2 * R - 0.05, out = [];
        const st = psStatus(frame, world, frame.turn, -1);
        const ids = st.on.needsNomination ? st.nominable : st.on.ids;
        for (const id of ids) {
            const b = world.balls.find(o => o.id === id);
            if (!b || b.state === 'pocketed') continue;
            const points = paSnPoints(frame, id);
            t.pockets.forEach((p, pi) => {
                const ap = paSnAimPoint(p);
                const tx = ap.x - b.x, ty = ap.y - b.y, tl = Math.hypot(tx, ty);
                const tol = paSnPocketTol(p, tx, ty);
                if (tol <= 0) return;
                const gx = b.x - tx / tl * 2 * R, gy = b.y - ty / tl * 2 * R;
                const ax = gx - cx, ay = gy - cy, al = Math.hypot(ax, ay);
                if (al < 1) return;
                const cut = Math.acos(Math.max(-1, Math.min(1, (ax * tx + ay * ty) / (al * tl))));
                if (cut > 75 * PA_DEG) return;
                if (!paClear(world.balls, cx, cy, gx, gy, [0, b.id], gap) || !paClear(world.balls, b.x, b.y, ap.x, ap.y, [0, b.id], gap)) return;
                const rank = paMakeProb(al, cut, tl, tol, PA_SN_RANK, R), p1 = sigma === PA_SN_RANK ? rank : paMakeProb(al, cut, tl, tol, sigma, R);
                if (rank < 0.01 && p1 < 0.05) return;
                out.push({
                    kind: 'direct', ball: b.id, pocket: pi, nominate: st.on.needsNomination ? b.id : -1, points,
                    angle: Math.atan2(ay, ax), gx, gy, dcg: al, cut, lop: tl, want: Math.atan2(ty, tx), tol,
                    p: p1, rank, speed: paBaseSpeed(cfg, al, cut, tl) * 0.9,
                });
            });
        }
        return out.sort((a, b) => b.rank * (b.points + 1) - a.rank * (a.points + 1));
    }

    // What a leave is worth to whoever plays next: their best pot in points expected (from
    // anywhere in the D with ball in hand). Tight on a cushion is harder to cue: 0.75.
    function paSnLeave(world, frame) {
        if (frame.over) return 0;
        const cue = world.balls.find(b => b.id === 0), R = world.cfg.ballR, t = world.table;
        const best = (x, y) => paSnCandidates(world, frame, x, y, PA_SN_RANK).reduce((m, c) => Math.max(m, c.rank * (c.points + paSnFollow(frame))), 0);
        if (frame.ballInHand === 'D' || !cue || cue.state === 'pocketed') {
            let m = 0;
            [[-300, 0], [-320, 40], [-320, -40], [-340, 60], [-340, -60], [-360, 0]].forEach(([x, y]) => { if (!prCanPlace(world, x, y, 'D')) m = Math.max(m, best(x, y)); });
            return m;
        }
        const tight = t.halfLength - Math.abs(cue.x) < R + 5 || t.halfWidth - Math.abs(cue.y) < R + 5;
        return best(cue.x, cue.y) * (tight ? 0.75 : 1);
    }

    function paSnSnookered(world, frame) {
        if (frame.over || frame.ballInHand === 'D') return false;
        const st = psStatus(frame, world, frame.turn, -1), ids = st.on.needsNomination ? st.nominable : st.on.ids;
        return ids.length > 0 && psSnookered(world.balls, world.cfg.ballR, ids, 'full');
    }

    // A break-off's (or safety's) leave, with the cue ball back in baulk. Shared with snooker-break-tune.js.
    function paSnBreakScore(r) {
        if (r.v.foul) return -100;
        const cue = r.w.balls.find(b => b.id === 0);
        const home = cue && cue.state !== 'pocketed' && cue.x < PS_BAULK_X ? 3 : 0;
        const deep = cue && cue.state !== 'pocketed' ? (cue.x + r.w.table.halfLength) / 100 : 5;
        return home - deep - 3 * paSnLeave(r.w, r.v.next);
    }

    // opts: { tier, rng, noise (default true), aimDeg / powerFrac (override the tier's noise),
    // safeRun (safeties in a row: from 3 it leans to the pot so frames do not stall),
    // timeCap (default true: stop at maxMs once something legal is found; off makes results
    // machine-independent) }. job.shot = { angle, speed, tipX, tipY, nominate, call }.
    function paSnPlan(world, frame, opts) {
        const o = opts || {}, cfg = world.cfg, R = cfg.ballR, seat = frame.turn;
        const tier = PA_SN_TIERS[o.tier] ? o.tier : 'normal', T = PA_SN_TIERS[tier];
        const cue = world.balls.find(b => b.id === 0);
        const f0 = Object.assign({}, frame, { touching: psTouching(world.balls, R) });
        const st = psStatus(f0, world, seat, -1);
        const callOf = pocket => (st.callRequired ? pocket : -1);
        // trialMs: a trial's recent cost, so a slice stops before one that would overrun it.
        const job = { done: false, shot: null, tried: 0, plan: '', kind: '', tier, ev: 0, ms: 0, trialMs: 0 };
        const noisy = o.noise !== false && !!o.rng;
        const aimSig = (o.aimDeg !== undefined ? o.aimDeg : T.aim) * PA_DEG, powSig = o.powerFrac !== undefined ? o.powerFrac : T.power;
        const clampSpeed = v => Math.max(150, Math.min(cfg.maxSpeed, v));
        const finish = (shot, plan, kind, ev) => {
            const s = Object.assign({ tipX: 0, tipY: 0, nominate: -1, call: -1 }, shot);
            if (noisy) { s.angle += paGauss(o.rng) * aimSig; s.speed = clampSpeed(s.speed * (1 + paGauss(o.rng) * powSig)); }
            job.shot = s; job.plan = plan; job.kind = kind || plan; job.ev = ev || 0; job.done = true;
        };
        const trial = shot => {
            const t = now(), w = ppCloneWorld(world);
            w.log = [];
            ppStrike(w, shot);
            ppSimulate(w, 40);
            job.tried++;
            const dt = now() - t;
            job.trialMs = job.trialMs ? 0.7 * job.trialMs + 0.3 * dt : dt;
            return { w, v: psJudge(f0, w, shot.nominate === undefined ? -1 : shot.nominate, shot.call === undefined ? -1 : shot.call) };
        };
        const jitter = shot => Object.assign({}, shot, { angle: shot.angle + paGauss(o.rng) * aimSig, speed: clampSpeed(shot.speed * (1 + paGauss(o.rng) * powSig)) });
        const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
        const onIds = st.on.needsNomination ? st.nominable : st.on.ids;
        const nomFor = id => (st.on.needsNomination && st.nominable.indexOf(id) >= 0 ? id : -1);
        const nearPocket = b => world.table.pockets.reduce((bi, p, pi, all) => (Math.hypot(p.x - b.x, p.y - b.y) < Math.hypot(all[bi].x - b.x, all[bi].y - b.y) ? pi : bi), 0);

        // ── The break-off: the script for the reds count, then a local search round it.
        if (frame.isBreak) {
            const S0 = PA_SN_BREAKS[frame.reds] || PA_SN_BREAKS[15];
            const side = cue.y >= 0 ? 1 : -1;
            const reds = world.balls.filter(b => psIsRed(b.id) && b.state !== 'pocketed');
            const back = reds.reduce((a, b) => (b.x > a.x + 1 || (Math.abs(b.x - a.x) <= 1 && b.y * side > a.y * side) ? b : a), reds[0]);
            const shotOf = (off, speed, tipX, tipY) => ({ angle: Math.atan2(back.y + side * off * R - cue.y, back.x - cue.x), speed, tipX: tipX * side, tipY, nominate: -1, call: -1 });
            const queue = [shotOf(S0.off, S0.speed, S0.tipX, S0.tipY)];
            [[0.1, 1], [-0.1, 1], [0, 1.1], [0, 0.9], [0.2, 1], [-0.2, 1], [0.1, 1.1], [-0.1, 0.9]].forEach(([d, k]) => queue.push(shotOf(S0.off + d, S0.speed * k, S0.tipX, S0.tipY)));
            let best = null;
            job.step = budgetMs => {
                const t0 = now();
                while (queue.length && job.tried < 24) {
                    const s = queue.shift(), r = trial(s), sc = paSnBreakScore(r);
                    if (!best || sc > best.sc) best = { s, sc };
                    // The script (or a near neighbour) is good: legal, the cue ball home, little on.
                    if (best.sc > 0.5 && job.tried <= 2) break;
                    if (budgetMs !== undefined && now() - t0 >= budgetMs && queue.length) return false;
                }
                finish(best.s, 'break', 'break', best.sc);
                return true;
            };
            return job;
        }

        const snookered = psSnookered(world.balls, R, onIds, 'full');
        // Needing snookers, it plays for them: pot points count little (they cannot close
        // the gap), a snooker laid counts a lot, and safeties are always looked at.
        const needSnk = psSnookersRequired(f0, world.balls.filter(b => b.id !== 0 && b.state !== 'pocketed').map(b => b.id), seat);
        const ptsW = needSnk > 0 ? 0.25 : 1, snkBonus = needSnk > 0 ? 5 : 1.5;
        const cands = snookered ? [] : paSnCandidates(world, f0, cue.x, cue.y, Math.max(aimSig, 0.02 * PA_DEG)).slice(0, T.top);
        const pen = id => Math.min(7, Math.max(4, psValue(id)));
        const good = [], variants = [], scored = [], robustQ = [], safeties = [], safeScored = [], safeQ = [], sweep = [], escapes = [];
        let stage = cands.length ? 'A' : 'S0', bestPot = null, bestSafe = null, bestEscape = null, swept = false;
        const attack = T.attack + ((o.safeRun || 0) >= 3 ? 2 : 0);
        const budgetLeft = reserve => job.tried < T.trials - reserve;

        const potEV = (c, r) => {
            const v = r.v;
            if (v.frameOver) return v.winner === seat ? 1000 : -1000;
            if (v.foul || !v.continues) return null;
            return ptsW * v.points + T.gamma * paSnLeave(r.w, v.next);
        };
        const safeEV = r => {
            const v = r.v;
            if (v.frameOver) return v.winner === seat ? 1000 : -1000;
            if (v.foul) return -(v.penalty + 3) - paSnLeave(r.w, v.next);
            if (v.continues) return ptsW * v.points + T.gamma * paSnLeave(r.w, v.next);
            return -paSnLeave(r.w, v.next) + (paSnSnookered(r.w, v.next) ? snkBonus : 0);
        };
        // Unblocked contacts are tried first; one-rail kicks lead only when the direct way is blocked.
        const makeSafeties = () => {
            const mu = cfg.muRoll * cfg.gravity;
            const tg = world.balls.filter(b => onIds.indexOf(b.id) >= 0 && b.state !== 'pocketed')
                .sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y)).slice(0, 3);
            const direct = [], rest = [];
            tg.forEach(b => {
                const dist = Math.hypot(b.x - cue.x, b.y - cue.y), base = Math.atan2(b.y - cue.y, b.x - cue.x);
                const clear = paClear(world.balls, cue.x, cue.y, b.x, b.y, [0, b.id], 2 * R - 0.05);
                // Each contact checked on its own path, so a thin contact past a blocker still counts.
                const open = off => {
                    const s = dist * Math.sin(off), t = dist * Math.cos(off) - Math.sqrt(Math.max(0, 4 * R * R - s * s)), a = base + off;
                    return t > 0 && paClear(world.balls, cue.x, cue.y, cue.x + t * Math.cos(a), cue.y + t * Math.sin(a), [0, b.id], 2 * R - 0.05);
                };
                const half = Math.asin(Math.min(1, R / Math.max(dist, 2 * R))), thin = Math.asin(Math.min(0.97, 1.8 * R / Math.max(dist, 2 * R)));
                const pace = k => clampSpeed(k * 1.4 * Math.sqrt(2 * mu * (dist + 500)));
                [[0, 0.6], [half, 0.6], [-half, 0.6], [thin, 0.8], [-thin, 0.8]].forEach(([off, k]) => { if (open(off)) direct.push({ angle: base + off, speed: pace(k), nominate: nomFor(b.id), call: callOf(nearPocket(b)) }); });
                [[0, 0.9], [half, 0.9], [-half, 0.9], [thin, 0.5], [-thin, 0.5], [0, 0.4], [half, 1.2], [-half, 1.2]].forEach(([off, k]) => { if (open(off)) rest.push({ angle: base + off, speed: pace(k), nominate: nomFor(b.id), call: callOf(nearPocket(b)) }); });
                const t = world.table;
                [['x', t.halfLength - R], ['x', -(t.halfLength - R)], ['y', t.halfWidth - R], ['y', -(t.halfWidth - R)]].forEach(([axis, v]) => {
                    const m = axis === 'x' ? { x: 2 * v - b.x, y: b.y } : { x: b.x, y: 2 * v - b.y };
                    const da = axis === 'x' ? v - cue.x : v - cue.y, dm = axis === 'x' ? m.x - cue.x : m.y - cue.y;
                    if (Math.abs(dm) < 1e-9 || da / dm <= 0 || da / dm >= 1) return;
                    const k = da / dm, hx = cue.x + (m.x - cue.x) * k, hy = cue.y + (m.y - cue.y) * k;
                    if (!paClear(world.balls, cue.x, cue.y, hx, hy, [0], 2 * R - 0.05) || !paClear(world.balls, hx, hy, b.x, b.y, [0, b.id], 2 * R - 0.05)) return;
                    const len = Math.hypot(hx - cue.x, hy - cue.y) + Math.hypot(b.x - hx, b.y - hy);
                    [1, 1.4].forEach(q => (clear ? rest : direct).push({ angle: Math.atan2(hy - cue.y, hx - cue.x), speed: clampSpeed(q * 1.4 * Math.sqrt(2 * mu * (len / 0.8 + 300))), nominate: nomFor(b.id), call: callOf(nearPocket(b)) }));
                });
            });
            direct.concat(rest).slice(0, T.safeTrials).forEach(s => safeties.push(s));
        };

        const capped = t0 => o.timeCap !== false && job.ms + now() - t0 >= T.maxMs && (bestPot || bestSafe || bestEscape || good.length || scored.length);
        job.step = budgetMs => {
            if (job.done) return true;
            const t0 = now();
            // A slice ends before a trial that would overrun the budget, after at least one.
            const tried0 = job.tried;
            const spent = () => budgetMs !== undefined && job.tried > tried0 && now() - t0 + job.trialMs >= budgetMs;
            try {
            while (!spent()) {
                // Out of time with something legal in hand: value what is scored, and choose.
                if (capped(t0) && stage !== 'done') { if (!bestPot && scored.length && (stage === 'A' || stage === 'B' || stage === 'R')) { stage = 'P'; } else if (stage !== 'P') stage = 'done'; }
                if (stage === 'A') {
                    // A: does the line pot fairly with stun at its base pace?
                    const c = cands.shift();
                    if (!c || !budgetLeft(3 * T.robust + T.safeTrials)) {
                        stage = 'B';
                        good.sort((a, b) => b.ev - a.ev).slice(0, T.keep).forEach(g => T.spins.forEach(sp => T.speeds.forEach(k => {
                            if (sp === 'stun' && k === 1) return;             // played in A
                            variants.push({ c: g.c, base: g.shot, sp, k });
                        })));
                        good.forEach(g => scored.push({ c: g.c, shot: g.shot, ev0: g.ev }));
                        continue;
                    }
                    let shot = { angle: c.angle, speed: c.speed, tipX: 0, tipY: 0, nominate: c.nominate, call: callOf(c.pocket) };
                    shot = paRefine(world, c, shot, T.refine, R);
                    const r = trial(shot), ev = potEV(c, r);
                    if (r.v.frameOver && r.v.winner === seat) { finish(shot, 'pot', 'direct', 1000); return true; }
                    if (ev !== null) good.push({ c, shot, ev });
                } else if (stage === 'B') {
                    // B: the survivors with the tier's spins and paces, for position.
                    const item = variants.shift();
                    if (!item || !budgetLeft(3 * T.robust + (T.safeBelow > 0 ? T.safeTrials : 0))) {
                        scored.sort((a, b) => b.c.p * b.ev0 - a.c.p * a.ev0);
                        if (T.robust && noisy && scored.length) {
                            scored.slice(0, 3).forEach(e => { e.fouls = 0; e.miss = 0; e.missLeave = 0; e.n = 0; for (let i = 0; i < T.robust; i++) robustQ.push(e); });
                            stage = 'R';
                        } else stage = 'P';
                        continue;
                    }
                    const tip = PA_TIPS[item.sp];
                    let shot = { angle: item.base.angle, speed: Math.min(cfg.maxSpeed * 0.9, item.c.speed * item.k), tipX: tip.x, tipY: tip.y, nominate: item.c.nominate, call: callOf(item.c.pocket) };
                    shot = paRefine(world, item.c, shot, Math.min(1, T.refine), R);
                    const ev = potEV(item.c, trial(shot));
                    if (ev !== null) scored.push({ c: item.c, shot, ev0: ev });
                } else if (stage === 'R') {
                    // R: the best lines with the tier's noise: fouls, and the leave on a miss.
                    const e = robustQ.shift();
                    if (!e) { stage = 'P'; continue; }
                    const r = trial(jitter(e.shot));
                    e.n++;
                    if (r.v.foul) e.fouls++;
                    else if (!r.v.continues) { e.miss++; e.missLeave += paSnLeave(r.w, r.v.next); }
                } else if (stage === 'P') {
                    // The pots, valued: p·(points + γ·position) − (1−p)·leave − fouls·(penalty + 3).
                    scored.forEach(e => {
                        const p = e.c.p, M = e.miss ? e.missLeave / e.miss : 2.5, f = e.n ? e.fouls / e.n : 0;
                        e.ev = p * e.ev0 - (1 - p) * T.miss * M - f * (pen(e.c.ball) + 3);
                        if (!bestPot || e.ev > bestPot.ev) bestPot = e;
                    });
                    stage = !bestPot || bestPot.c.p < T.safeBelow || needSnk > 0 ? 'S0' : 'done';
                } else if (stage === 'S0') {
                    makeSafeties();
                    stage = 'S';
                } else if (stage === 'S') {
                    const shot = safeties.shift();
                    if (!shot || (!budgetLeft(0) && bestSafe)) {
                        // Refine the best: a hair either way, a little firmer and softer.
                        if (bestSafe && budgetLeft(-4)) [[0.4, 1], [-0.4, 1], [0, 1.12], [0, 0.88]].forEach(([d, k]) => safeQ.push({ refine: true, shot: Object.assign({}, bestSafe.shot, { angle: bestSafe.shot.angle + d * PA_DEG, speed: clampSpeed(bestSafe.shot.speed * k) }) }));
                        stage = 'SF';
                        continue;
                    }
                    const r = trial(shot), ev = safeEV(r);
                    safeScored.push({ shot, ev, foul: !!r.v.foul });
                    if (!r.v.foul && (!bestSafe || ev > bestSafe.ev)) bestSafe = { shot, ev };
                } else if (stage === 'SF') {
                    const item = safeQ.shift();
                    if (!item) {
                        // The best safety replayed with the tier's noise: one that fouls a little off is no safety.
                        if (bestSafe && noisy && T.robust) { bestSafe.n = 0; bestSafe.fouls = 0; for (let i = 0; i < T.robust; i++) safeQ.push({ check: true }); stage = 'SR'; }
                        else stage = 'done';
                        continue;
                    }
                    const r = trial(item.shot), ev = safeEV(r);
                    if (!r.v.foul && ev > bestSafe.ev) bestSafe = { shot: item.shot, ev };
                } else if (stage === 'SR') {
                    const item = safeQ.shift();
                    if (!item) { if (bestSafe.n) bestSafe.ev -= (bestSafe.fouls / bestSafe.n) * 6; stage = 'done'; continue; }
                    const r = trial(jitter(bestSafe.shot));
                    bestSafe.n++;
                    if (r.v.foul) bestSafe.fouls++;
                } else if (stage === 'K') {
                    // The sweep: the first ball met, a degree at a time.
                    const n = Math.round(360 / T.sweepStep), a = sweep.length;
                    if (a < n) { sweep.push(onIds.indexOf(paFirstContact(world, { angle: a * T.sweepStep * PA_DEG, speed: 1600, tipX: 0, tipY: 0 })) >= 0); continue; }
                    const gaps = [], start = sweep.indexOf(false);
                    if (start === -1) gaps.push({ mid: 0, n });
                    else for (let i = 1, run = 0; i <= n; i++) {
                        const at = (start + i) % n;
                        if (sweep[at] && i < n) { run++; continue; }
                        if (run) gaps.push({ mid: at - 1 - (run - 1) / 2, n: run });
                        run = 0;
                    }
                    gaps.sort((x, y) => y.n - x.n).slice(0, 8).forEach(g => [1100, 1800].forEach(sp => escapes.push({ angle: g.mid * T.sweepStep * PA_DEG, speed: sp, tipX: 0, tipY: 0, nominate: -1, call: -1 })));
                    stage = 'K2';
                } else if (stage === 'K2') {
                    const shot = escapes.shift();
                    if (!shot) { stage = 'done'; continue; }
                    // What it met first decides the nomination; played out as a safety.
                    const first = paFirstContact(world, shot);
                    const s = Object.assign({}, shot, { nominate: nomFor(first), call: first > 0 ? callOf(nearPocket(world.balls.find(b => b.id === first))) : -1 });
                    const r = trial(s);
                    if (r.v.foul) continue;
                    const ev = safeEV(r);
                    if (!bestEscape || ev > bestEscape.ev) bestEscape = { shot: s, ev };
                } else {
                    // Snookered with nothing legal found: the sweep before a roll.
                    if (!bestPot && !bestSafe && !swept) { swept = true; stage = 'K'; continue; }
                    // Needing snookers, a pot cannot win the frame, so a fair safety is preferred.
                    if (bestPot && (!bestSafe || (needSnk === 0 && bestPot.ev + attack >= bestSafe.ev))) finish(bestPot.shot, 'pot', bestPot.c.kind, bestPot.ev);
                    else if (bestSafe) finish(bestSafe.shot, 'safety', 'safety', bestSafe.ev);
                    else if (bestEscape) finish(bestEscape.shot, 'escape', 'safety', bestEscape.ev);
                    else if (good.length) finish(good[0].shot, 'pot', good[0].c.kind, good[0].ev);
                    else {
                        // Nothing clean: roll up to the nearest ball on.
                        const b = world.balls.filter(x => onIds.indexOf(x.id) >= 0 && x.state !== 'pocketed').sort((x, y) => Math.hypot(x.x - cue.x, x.y - cue.y) - Math.hypot(y.x - cue.x, y.y - cue.y))[0];
                        finish(b ? { angle: Math.atan2(b.y - cue.y, b.x - cue.x), speed: 800, nominate: nomFor(b.id), call: callOf(nearPocket(b)) } : { angle: 0, speed: 800 }, 'fallback', 'safety');
                    }
                    return true;
                }
            }
            return false;
            } finally { job.ms += now() - t0; }
        };
        return job;
    }

    // Break-off: the script's spot; else the D grid point with the best pot, else psCueHome.
    function paSnPlace(world, frame, rng) {
        const S0 = PA_SN_BREAKS[frame.reds] || PA_SN_BREAKS[15];
        if (frame.isBreak) {
            const side = rng && rng() < 0.5 ? -1 : 1;
            return !prCanPlace(world, S0.x, S0.y * side, 'D') ? [S0.x, S0.y * side] : psCueHome(world);
        }
        let best = null;
        for (let x = PS_BAULK_X - 3; x >= PS_BAULK_X - PS_D_R; x -= 9) {
            for (let y = -PS_D_R; y <= PS_D_R; y += 9) {
                if (prCanPlace(world, x, y, 'D')) continue;
                const c = paSnCandidates(world, frame, x, y, PA_SN_RANK)[0];
                const s = c ? c.rank * (c.points + 0.5) : 0;
                if (c && (!best || s > best.s)) best = { x, y, s };
            }
        }
        return best ? [best.x, best.y] : psCueHome(world);
    }

    // After a foul against it: a free ball with a pot to play; else play on, or put the
    // offender back in when the table is bad (snookered, nothing on).
    function paSnChoose(frame, world) {
        const p = frame.pending;
        if (!p) return 'play';
        const as = id => psChoose(frame, id);
        const mine = id => paSnLeave(world, as(id));
        if (p.options.indexOf('free') >= 0 && mine('free') >= 0.3) return 'free';
        const play = mine('play'), stuck = paSnSnookered(world, as('play'));
        if (p.options.indexOf('back') >= 0 && (stuck || play < 0.15) && !(p.options.indexOf('free') >= 0)) return 'back';
        return p.options.indexOf('free') >= 0 && stuck ? 'free' : 'play';
    }

    // Concede? Easy never; the others only past 3 snookers needed (up to 3 it plays for them).
    const PA_SN_CONCEDE_PAST = 3;
    function paSnConcede(frame, world, tier) {
        if (tier === 'easy' || frame.over || frame.isBreak) return false;
        const live = world.balls.filter(b => b.id !== 0 && b.state !== 'pocketed').map(b => b.id);
        return psSnookersRequired(frame, live, frame.turn) > PA_SN_CONCEDE_PAST;
    }

    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — GAME (v2)
    // ═══════════════════════════════════════════════════════════════════
    // The controller: runs the match and ties physics, rules, camera, renderer, HUD and CPU
    // into the host's panel. Pool and snooker share it; what differs is one profile in
    // POOL_GAMES, and poolRules() is the one being played.
    //
    // The widget calls POOL_FACE (at the end), and nothing else:
    //   initPoolGame(kept)    switchGame opened the panel: build once, keep the frame, attach; kept: what poolDrop() answered
    //   poolDetach()          switchGame left: stop the loop, drop window listeners, close Max
    //   poolBusy()            an online match is on: this file has to stay
    //   poolDrop()            out of the page; answers what the next copy needs to go on, as plain data
    //   resetPoolGame()       a fresh rack
    //   togglePoolMode()      Vs CPU ⇄ 2 Players (from a tournament: the mode before it)
    //   togglePoolMaximize()  the Max view, through the shared toggleGameMaxModal
    //   poolOnThemeChange()   applyPreferences ran: re-read the theme tokens
    //   poolWinsByTier()      CPU wins by each frame's locked tier (leaderboard, achievements)
    //   poolSetVariant(game)  'pool' | 'snooker': parks this frame, brings the other's back
    //   poolToggleVariant()   the header's switch, remembered (poolVariant)
    //   poolOnPrefChange(p)   a ⚙️ setting changed (CPU difficulty, shot clock, cloth, snooker's reds)
    //   poolRenderTitle(el)   the panel header: the game's name behind the 🎱 | 🔴 switch
    //   poolMode, poolGamesWon, poolMaximized, poolRecord, poolCpuTier
    //
    // Input:
    //   3D     sideways mouse turns the aim, even off the table, at one rate per screen px (no
    //          acceleration: it made slow moves crawl); Shift turns finely
    //   2D     point at the target; with Shift held, sideways mouse turns finely from there
    //   power  press, then pull back or push along the shot line; under 3% or Esc cancels
    //   ←/→    fine aim while the table has the mouse or Max is open: a tap is one step, a
    //          hold turns on, slow at first and faster the longer it is held (poolAimHoldTick)
    //   C / L  flip the camera 2D/3D / lock the mouse (as an FPS: the aim turns with it, 2D too)
    //   ball in hand: drag the cue ball; it stops at the cushions (and the head string on the break)
    // Tournaments (pool-tour.js, pool-tour-ui.js): poolMode 'tour' while a match is on the
    // table; the bracket is saved after every frame, with a table snapshot after every shot.
    // Escape never resets the frame: it cancels a power drag, else Max's own handler closes Max.

    const POOL_CLOCK_S = 30;                 // shot clock for human turns, in seconds
    const POOL_AIM_REACH = 240;              // px past the table's edge the aim keeps following
    // Power drag dead zone (px either side of the press): power stays 0%, and a release there cancels.
    const POOL_DEAD_PX = 20;
    const POOL_STRIKE_MS = 90;               // the cue's forward stroke before the ball launches
    const POOL_TOAST_MS = 2200;
    const POOL_POT_XP = 5;
    // Frame XP: a CPU win by its tier, 2 Players pays Player 1, a tournament match the YOU seat only.
    const POOL_WIN_XP = { easy: 60, normal: 80, hard: 100, pro: 120 };
    const POOL_LOSS_XP = 15, POOL_PVP_WIN_XP = 80, POOL_TOUR_WIN_XP = 80;
    // Snooker: a CPU win by tier and reds, a loss 20, plus a bonus for your best break, won or
    // lost. At most 180 + 50 = 230 a frame, inside the bot's 250 a game. No pot pays.
    const POOL_SNK_WIN_XP = {
        15: { easy: 90, normal: 120, hard: 150, pro: 180 },
        10: { easy: 75, normal: 100, hard: 125, pro: 150 },
        6: { easy: 60, normal: 80, hard: 100, pro: 120 },
    };
    const POOL_SNK_LOSS_XP = 20;
    const poolSnkBreakBonus = h => (h >= 147 ? 50 : h >= 100 ? 25 : h >= 50 ? 10 : 0);
    // A break can be no bigger than a 15-red frame with a free ball (8 + 15 × 8 + 27).
    const POOL_SNK_BREAK_CAP = 155;
    const POOL_MAX_W = 1280, POOL_MAX_H = 800;
    const POOL_DEG = Math.PI / 180;
    const POOL_RESULT_MS = 1100;             // the last pot drops before the match result covers the table

    // ── Games ─────────────────────────────────────────────────────────
    // Everything the controller asks of a game. Nothing below this block names a game's
    // rules, CPU or storage directly (pool-verify.js checks it).
    const POOL_GAMES = {
        pool: {
            id: 'pool', title: '8-Ball Pool', icon: 'g-pool', lb: 'pool', xpType: 'pool', diffPref: 'poolDifficulty', diffs: PH_DIFFS,
            // ⚙️ Table Cloth: [its pick, its custom colours].
            felt: ['poolTableColor', 'poolFeltCustom'],
            keys: { cpuRec: 'poolCpuRecord', byTier: 'poolWinsByTier', tour: 'poolTournament', cab: 'poolTrophyCabinet', frame: 'poolFrame' },
            clock: POOL_CLOCK_S,
            // ⚙️ Shot Clock choices for a quick frame (0 is off).
            clockPref: 'poolClock', clocks: [30, 45, 0],
            // Aim steps, in degrees: a ←/→ tap (the finest step), and the Shift fine aim per px.
            aimKey: 0.05, aimFine: 0.05,
            // Mouse aim, degrees per screen px: [with Shift, without] (3D; 2D turns only with Shift).
            aimMouse: [0.02, 0.12],
            record: () => poolRecord,
            // ⚙️ Cloth Speed: rolling resistance. A ball rolling its last table length to rest takes
            // 5.7 s on napped wool (the feel number, POOL_V2_PLAN.md), 6.5 on club worsted, 7.2 on
            // tournament worsted (Dr. Dave: real cloth 0.005–0.015, 7 s a competition table).
            clothPref: 'poolCloth', cloth: 'napped', cloths: { napped: 0.016, worsted: 0.012, tournament: 0.010 },
            world: () => ppCreateWorld({ muRoll: poolClothMu(POOL_GAMES.pool) }),
            rack: (w, rng) => ppRack(w, rng),
            // Inside the kitchen, not on its line, so a press on the ball never rounds past it.
            cueHome: w => [w.table.headX - 80, 0],
            newFrame: o => prNewFrame({ breaker: o.breaker, callEvery: o.callEvery }),
            status: (f, w, seat) => prStatus(f, w, seat),
            judge: (f, w, pick) => prJudge(f, w, pick.call),
            // The frame's call rule: every shot at pro, or as the tournament sets it.
            lockCall: (f, tier) => { f.callEvery = poolS.callEvery || (poolMode === 'cpu' && !!tier.callEvery); },
            // After the verdict, before the next turn: the 8 potted on the break comes back.
            apply: (w, v) => { if (v.respot8) prSpotBall(w, 8); },
            timeout: f => prTimeout(f),
            text: (v, names) => prText(v, names),
            // May this ball be hit first? (the aim-at-nearest pick and the illegal-target sign)
            legal: (f, w, id) => {
                const st = prStatus(f, w);
                if (f.isBreak) return true;
                if (st.onThe8) return id === 8;
                if (id === 8) return false;
                return !st.group || prGroupOf(id) === st.group;
            },
            canPlace: (w, x, y, zone) => prCanPlace(w, x, y, zone),
            clampPlace: (w, x, y, zone) => prClampPlace(w, x, y, zone),
            placeCue: (w, x, y) => prPlaceCue(w, x, y),
            // Balls a card lists as potted on an open table (the 8 comes back on the break).
            tracksPot: id => id > 0 && id < 16 && id !== 8,
            ballCount: () => 16,
            validFrame: f => !!f && f.v === 1 && (f.turn === 1 || f.turn === 2) && !f.over,
            tourDefaults: { game: 'pool', call: '8', calls: [['8', '8 only'], ['every', 'Every shot']] },
            cpu: { tiers: PA_TIERS, names: PA_TIER_NAMES, plan: paPlan, place: paPlace, tierFor: paTierFor, adaptive: paAdaptiveTier },
            potXP: POOL_POT_XP,
            frameXP: c => (!c.won ? POOL_LOSS_XP : c.vsCPU ? POOL_WIN_XP[c.tier] || POOL_WIN_XP.normal : POOL_PVP_WIN_XP),
            xpPerf: () => ({}),
            // Quick-frame records, through the host's storage helpers. Seat 1 is you.
            fileResult: (w, vsCPU, tier) => {
                if (!poolRecord) poolRecord = loadPoolRecord();
                // Seed the per-mode split before the all-time count moves; seeded after,
                // it would copy this win in and then count it again.
                loadPoolWinsByMode();
                if (w === 1) {
                    poolGamesWon++;
                    savePoolHighScore(poolGamesWon);
                    savePoolWinByMode(poolMode);
                    // Filed before the award: the award's achievement check and the wins button read it.
                    if (vsCPU) poolRecordTierWin(tier);
                    poolRecord.p1Wins++; poolRecord.p2Losses++;
                    savePoolRecord(poolRecord);
                } else if (w === 2) {
                    poolRecord.p2Wins++; poolRecord.p1Losses++;
                    savePoolRecord(poolRecord);
                }
            },
            // Online (pool-net.js): your frames won and lost, and a win counts all-time too.
            netRecord: () => poolStoreRead('poolNetRecord', { wins: 0, losses: 0 }),
            fileNet: won => {
                loadPoolWinsByMode();
                const rec = poolStoreRead('poolNetRecord', { wins: 0, losses: 0 });
                if (won) { poolGamesWon++; savePoolHighScore(poolGamesWon); savePoolWinByMode('net'); rec.wins++; } else rec.losses++;
                poolStoreWrite('poolNetRecord', rec);
            },
            // The wins button: the tier being played, 2 Players, or (a tournament has no board) all CPU wins.
            wins: () => {
                const byMode = loadPoolWinsByMode();
                if (poolMode === 'net') return byMode.online;
                if (poolMode === 'pvp') return byMode.pvp;
                if (poolMode === 'cpu') return poolWinsByTier()[poolCpuTier] || 0;
                return byMode.cpu;
            },
        },
        // Snooker (pool-snooker.js; CPU pool-snooker-ai.js): 147 rules, a nominated colour, the
        // choice after a foul, and a quick frame that survives a reload.
        snooker: {
            id: 'snooker', title: 'Snooker', icon: 'snooker', lb: 'snooker', xpType: 'snooker', diffPref: 'snookerDifficulty', diffs: PH_SNK_DIFFS,
            // Its own cloth once picked; until then pool's.
            felt: ['snookerTableColor', 'snookerFeltCustom', 'poolTableColor', 'poolFeltCustom'],
            keys: { cpuRec: 'snookerCpuRecord', byTier: 'snookerWinsByTier', tour: 'snookerTournament', cab: 'snookerTrophyCabinet', frame: 'snookerFrame' },
            // True scale: aiming is slower, so a longer clock and finer aim steps.
            clock: 45, aimKey: 0.0125, aimFine: 0.0125, aimMouse: [0.005, 0.04],
            clockPref: 'snookerClock', clocks: [30, 45, 60, 0],
            // ⚙️ Ball Ring: 'off' hides the nominated ball's ring.
            ringPref: 'snookerRing',
            rackPref: 'snookerReds',
            aimClear: true,
            // ⚙️ Cloth Speed: last length to rest in 7.2 s (club), 8.1 (the default), 9.0 (heated championship).
            clothPref: 'snookerCloth', cloth: 'standard', cloths: { club: 0.014, standard: 0.011, championship: 0.009 },
            world: () => psCreateWorld({ muRoll: poolClothMu(POOL_GAMES.snooker) }),
            rack: (w, rng) => psRack(w, rng, POOL_GAMES.snooker.framesReds()),
            cueHome: w => psCueHome(w),
            newFrame: o => psNewFrame({ breaker: o.breaker, reds: POOL_GAMES.snooker.framesReds(), seed: o.seed }),
            status: (f, w, seat) => psStatus(f, w, seat || f.turn, poolS.nom),
            judge: (f, w, pick) => psJudge(f, w, pick.nominate, pick.call),
            // Call pocket: a picked tier's (Adaptive changes no rule), else the table's (poolQuickRules, poolTourApply).
            lockCall: (f, tier) => { f.call = poolMode !== 'cpu' ? poolS.callMode : poolDifficulty() !== 'adaptive' ? (tier.call || 'off') : 'off'; },
            apply: (w, v) => psApplySpots(w, v.spots),
            timeout: (f, w) => psTimeout(f, w, poolS.nom),
            text: (v, names) => psText(v, names),
            // Just before the strike: the balls touching the cue ball at rest (touching ball).
            prime: (f, w) => Object.assign({}, f, { touching: psTouching(w.balls, w.cfg.ballR) }),
            // May be hit first: the ball on; before a nomination, any nominable one (for aim-at-nearest).
            legal: (f, w, id) => {
                const on = psStatus(f, w, f.turn, poolS.nom).on;
                return on.needsNomination && on.nominated < 0 ? on.nominable.indexOf(id) >= 0 : on.ids.indexOf(id) >= 0;
            },
            canPlace: (w, x, y, zone) => prCanPlace(w, x, y, zone),
            clampPlace: (w, x, y, zone) => prClampPlace(w, x, y, zone),
            placeCue: (w, x, y) => prPlaceCue(w, x, y),
            tracksPot: () => false,
            ballCount: f => 7 + psRedsOf(f && f.reds),
            validFrame: f => !!f && f.v === 1 && f.game === 'snooker' && (f.turn === 1 || f.turn === 2) && !f.over && PS_REDS.indexOf(f.reds) >= 0 && (f.call === undefined || PS_CALLS.indexOf(f.call) >= 0),
            tourDefaults: { game: 'snooker', reds: 15, call: 'off', calls: [['off', 'Off'], ['colours', 'Colours'], ['all', 'All balls']] },
            // A tournament frame's score and best breaks, for the bracket's result screen.
            tourFrame: v => ({ points: [v.next.scores[1], v.next.scores[2]], high: [v.next.high[1], v.next.high[2]] }),
            // The reds a frame racks: the tournament's own, else ⚙️'s.
            framesReds: () => psRedsOf(poolMode === 'tour' && poolS.tour.t && poolS.tour.t.settings.reds ? poolS.tour.t.settings.reds
                : poolMode === 'net' && poolS.netRoom ? poolS.netRoom.reds : +userPreferences.snookerReds),
            // After a foul, and giving the frame away.
            choose: (f, id) => psChoose(f, id),
            choices: (p, names) => psChoiceText(p, names),
            choiceNotice: (p, id, names) => psChoiceNotice(p, id, names),
            choiceSub: (f, id) => (id === 'free' ? psFreeNote(f) : ''),
            concede: (f, seat) => psConcede(f, seat),
            resultText: (v, names) => psResultText(v, names),
            // A CPU trial is 5–8 ms at 22 balls, so it thinks in 12 ms slices (the still table
            // costs next to nothing to draw); it concedes by tier.
            cpu: { tiers: PA_SN_TIERS, names: PA_SN_NAMES, plan: paSnPlan, place: paSnPlace, choose: (f, w) => paSnChoose(f, w), concede: paSnConcede, slice: 12,
                tierFor: (pref, rec) => (PA_SN_TIERS[pref] ? pref : paAdaptiveTier(rec)), adaptive: rec => paAdaptiveTier(rec) },
            potXP: 0,
            frameXP: c => {
                if (!c.vsCPU) return c.won ? POOL_PVP_WIN_XP : POOL_LOSS_XP;
                const byTier = POOL_SNK_WIN_XP[c.frame && c.frame.reds] || POOL_SNK_WIN_XP[15];
                const high = c.frame && c.frame.high ? c.frame.high[1] || 0 : 0;
                return (c.won ? byTier[c.tier] || byTier.normal : POOL_SNK_LOSS_XP) + poolSnkBreakBonus(high);
            },
            // The reds and your best break go with the award: Century and Maximum read them.
            xpPerf: f => ({ reds: f ? f.reds : 15, highBreak: f && f.high ? Math.min(POOL_SNK_BREAK_CAP, f.high[1] || 0) : 0 }),
            record: () => poolStoreRead('snookerRecord', { p1Wins: 0, p1Losses: 0, p2Wins: 0, p2Losses: 0 }),
            fileResult: (w, vsCPU, tier, f) => {
                // Your best break vs the CPU at every frame end, lost or conceded too. 2 Players'
                // breaks are not kept: either seat is this account.
                if (vsCPU && f && f.high) {
                    const best = poolStoreNum('snookerHighBreak'), mine = Math.min(POOL_SNK_BREAK_CAP, f.high[1] || 0);
                    if (mine > best) poolStoreWrite('snookerHighBreak', mine);
                }
                const rec = poolStoreRead('snookerRecord', { p1Wins: 0, p1Losses: 0, p2Wins: 0, p2Losses: 0 });
                const byMode = poolStoreRead('snookerWinsByMode', { cpu: 0, pvp: 0, online: 0 });
                if (w === 1) {
                    byMode[poolMode === 'pvp' ? 'pvp' : 'cpu']++;
                    if (vsCPU) poolRecordTierWin(tier);
                    rec.p1Wins++; rec.p2Losses++;
                } else if (w === 2) { rec.p2Wins++; rec.p1Losses++; }
                poolStoreWrite('snookerRecord', rec);
                poolStoreWrite('snookerWinsByMode', byMode);
            },
            netRecord: () => poolStoreRead('snookerNetRecord', { wins: 0, losses: 0 }),
            fileNet: won => {
                const rec = poolStoreRead('snookerNetRecord', { wins: 0, losses: 0 });
                const byMode = poolStoreRead('snookerWinsByMode', { cpu: 0, pvp: 0, online: 0 });
                if (won) { byMode.online++; rec.wins++; } else rec.losses++;
                poolStoreWrite('snookerNetRecord', rec);
                poolStoreWrite('snookerWinsByMode', byMode);
            },
            wins: () => {
                const byMode = poolStoreRead('snookerWinsByMode', { cpu: 0, pvp: 0, online: 0 });
                if (poolMode === 'net') return byMode.online;
                if (poolMode === 'pvp') return byMode.pvp;
                if (poolMode === 'cpu') return poolWinsByTier()[poolCpuTier] || 0;
                return byMode.cpu;
            },
        },
    };
    // 9-Ball (pool-modes.js): pool's table, cloth, clock and CPU on its own rack, judge and records.
    const poolNineRec = () => poolStoreRead('nineRecord', { p1Wins: 0, p1Losses: 0, p2Wins: 0, p2Losses: 0 });
    const poolNineModes = () => poolStoreRead('nineWinsByMode', { cpu: 0, pvp: 0, online: 0 });
    POOL_GAMES.nine = Object.assign({}, POOL_GAMES.pool, {
        id: 'nine', title: '9-Ball', lb: 'nine', xpType: 'nineball', diffPref: 'nineDifficulty',
        keys: { cpuRec: 'nineCpuRecord', byTier: 'nineWinsByTier', tour: 'nineTournament', cab: 'nineTrophyCabinet', frame: 'nineFrame' },
        rack: (w, rng) => pnRack(w, rng), newFrame: o => pnNewFrame(o), status: (f, w) => pnStatus(f, w), judge: (f, w) => pnJudge(f, w),
        lockCall: () => {}, apply: (w, v) => { if (v.respot9) prSpotBall(w, 9); }, text: (v, names) => pnText(v, names),
        legal: (f, w, id) => id === pnLowest(w), tracksPot: id => id > 0 && id < 10, ballCount: () => 10,
        validFrame: f => !!f && f.v === 1 && f.game === 'nine' && (f.turn === 1 || f.turn === 2) && !f.over,
        tourDefaults: { game: 'nine', calls: [] },
        record: poolNineRec,
        fileResult: (w, vsCPU, tier) => {
            const rec = poolNineRec(), by = poolNineModes();
            if (w === 1) { by[poolMode === 'pvp' ? 'pvp' : 'cpu']++; if (vsCPU) poolRecordTierWin(tier); rec.p1Wins++; rec.p2Losses++; } else if (w === 2) { rec.p2Wins++; rec.p1Losses++; }
            poolStoreWrite('nineRecord', rec); poolStoreWrite('nineWinsByMode', by);
        },
        netRecord: () => poolStoreRead('nineNetRecord', { wins: 0, losses: 0 }),
        fileNet: won => {
            const rec = poolStoreRead('nineNetRecord', { wins: 0, losses: 0 }), by = poolNineModes();
            if (won) { by.online++; rec.wins++; } else rec.losses++;
            poolStoreWrite('nineNetRecord', rec); poolStoreWrite('nineWinsByMode', by);
        },
        wins: () => (poolMode === 'net' ? poolNineModes().online : poolMode === 'pvp' ? poolNineModes().pvp : poolMode === 'cpu' ? poolWinsByTier()[poolCpuTier] || 0 : poolNineModes().cpu),
    });
    // Quick Fire (pool-modes.js): a solo timed run on pool's table. No CPU turn and no shot clock; the run's clock is in the frame.
    POOL_GAMES.quick = Object.assign({}, POOL_GAMES.pool, {
        id: 'quick', title: 'Quick Fire', lb: 'quick', xpType: 'quickfire', solo: true, diffPref: 'quickDifficulty', clock: 0, clocks: [0], clockPref: 'quickClock',
        keys: { cpuRec: 'quickCpuRecord', byTier: 'quickWinsByTier', tour: 'quickTournament', cab: 'quickCabinet', frame: 'quickFrame' },
        newFrame: () => pnQuickFrame(), status: () => ({ group: null, open: false, left: 0, onThe8: false, callRequired: false }), judge: (f, w) => pnQuickJudge(f, w),
        lockCall: () => {}, apply: (w, v) => pnQuickApply(w, v), text: v => pnQuickText(v), legal: () => true, tracksPot: () => false,
        validFrame: f => !!f && f.v === 1 && f.game === 'quick' && !!f.qf && !f.over,
        drop: (f, id) => pnQuickDrop(f, id), timeUp: f => f.qf.left <= 0, end: f => pnQuickEnd(f),
        record: () => null, wins: () => poolStoreNum('poolQuickBest'),
        fileResult: (w, vsCPU, tier, f) => { const q = f.qf; if (q.score > poolStoreNum('poolQuickBest')) { poolStoreWrite('poolQuickBest', q.score); q.newBest = true; } },
        frameXP: c => Math.round(c.frame.qf.score / 100), xpPerf: f => ({ score: f.qf.score, isHighScore: !!f.qf.newBest }),
        resultText: v => {
            const q = v.next.qf, prev = poolStoreNum('poolQuickBest');
            return { reason: (q.score > prev ? 'New best! ' : '') + 'Final score ' + q.score, stats: [{ label: 'SCORE', value: q.score }, { label: 'BEST', value: Math.max(prev, q.score) },
                { label: 'POTS', value: q.pots }, { label: 'TOP MULTIPLIER', value: '×' + q.top.toFixed(1) }] };
        },
    });
    // A small localStorage record, every field a whole number (corrupt or missing: the defaults).
    function poolStoreRead(key, defaults) {
        const out = Object.assign({}, defaults);
        try {
            const raw = JSON.parse(localStorage.getItem(key) || 'null');
            if (raw && typeof raw === 'object') Object.keys(defaults).forEach(k => { out[k] = parseInt(raw[k], 10) || 0; });
        } catch (_) {}
        return out;
    }
    function poolStoreNum(key) { try { return Math.max(0, parseInt(localStorage.getItem(key) || '0', 10) || 0); } catch (_) { return 0; } }
    function poolStoreWrite(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} }
    const poolRules = () => POOL_GAMES[poolS.game] || POOL_GAMES.pool;
    // This game's table config, with a fresh camera and cache; the frame is the caller's business.
    function poolUseGame(game) {
        const S = poolS;
        // Each game has its own tournament (bracket, screens, saved key).
        S.tours[S.game] = S.tour;
        S.game = POOL_GAMES[game] ? game : 'pool'; S.cpuRec = null;
        S.tour = S.tours[S.game] || (S.tours[S.game] = poolTourFresh());
        S.cfg = poolRules().world().cfg;
        if (poolMode !== 'tour') S.clockTotal = poolQuickClock();
        S.director = null; S.cache = {}; S.W = S.H = 0; S.drawKey = ''; S.guide = null; S.guideKey = '';
    }
    const poolTourFresh = () => ({ t: null, screen: null, dialog: null, dlgBack: null, tab: 0, matchId: null, setup: null, cab: null, cabBack: null,
        prevMode: 'cpu', pending: 0, rev: 0, checked: false });
    // A quick frame's shot clock: ⚙️'s pick for this game (0 is off), else the game's own.
    function poolQuickClock() { const R = poolRules(), v = userPreferences[R.clockPref]; return R.clocks.indexOf(v) >= 0 ? v : R.clock; }
    // A game's cloth: ⚙️'s pick, but online the game's own, as both tabs must play the same physics.
    const poolClothMu = g => g.cloths[poolMode === 'net' ? g.cloth : userPreferences[g.clothPref]] || g.cloths[g.cloth];

    let poolMode = 'cpu';                    // 'cpu' | 'pvp' | 'tour' | 'net' (online, pool-net.js)
    let poolGamesWon = 0;                    // all-time wins, as stored by savePoolHighScore
    let poolRecord = null;                   // { p1Wins, p1Losses, p2Wins, p2Losses }
    let poolMaximized = false;
    // The CPU's tier, locked when the frame starts so it cannot shift mid-frame.
    let poolCpuTier = 'normal';

    // The panel and match live in one object, so a reset is a reassignment, not thirty lets.
    const poolS = {
        game: 'pool',                        // the game on the table: a key of POOL_GAMES
        root: null, hudC: null, hudM: null, hud: null, canvas: null, ctx: null, gl: null, maxFrame: null, maxPanel: null,
        W: 0, H: 0, dpr: 1, cfg: null, director: null, cache: {},
        world: null, frame: null, rackId: 0, awardedRack: -1, breaker: 1, frames: [0, 0], seed: 0, rng: null,
        phase: 'aim', aim: 0, power: 0, tip: { x: 0, y: 0 }, spinOpen: false, called: -1, guide: null, guideKey: '',
        // Snooker: the nominated colour (-1: none), the concede question; each game's parked frame.
        nom: -1, confirm: false, parked: {}, tours: {},
        // Snooker: the colour selector open (else folded to one chip); a colour picked by hand (-1: follow the aim).
        chipsOpen: false, nomPin: -1,
        // The CPU's safeties in a row this frame (snooker's CPU attacks after three).
        cpuSafeRun: 0,
        drops: [], down: new Set(), drag: null, strikeT: 0, shot: null,
        // The object balls each seat has potted this frame (cards show them on an open table).
        pots: { 1: [], 2: [] },
        // The Eye view: peeks left per seat, on for this shot, this shot's peek spent, pots in a row without one.
        peeks: { 1: 0, 2: 0 }, eye: false, eyePaid: false, peekRun: { 1: 0, 2: 0 }, peekFx: null,
        // Landing preview (Epic, Legendary): the cue ball's rest, its inputs, when it was run.
        land: null, landKey: '', landAt: -Infinity,
        toast: null, toastMs: 0, fouled: 0, handoff: 0, result: null, placed: false, clockLeft: POOL_CLOCK_S,
        cpu: null, wins: 0,
        // Cues: the picker open, the wins per cue (cached), a cue just unlocked or equipped, the frame card's line.
        // p2Cue: 2 Players' second seat's pick; pill: the header pill's last label.
        cues: false, help: false, zoom: false, cueRec: null, cueJust: null, cueView: null, cueLine: '', p2Cue: null, pill: '', cueShots: {},
        // Your record against the CPU (adaptive difficulty reads it), and the Game mode sheet.
        cpuRec: null, sheet: { open: false, mode: 'cpu' },
        // Table settings (guide full | short | off, call rules, clock): tournaments and tiers set them.
        guideMode: 'full', callEvery: false, callMode: 'off', clockTotal: POOL_CLOCK_S,
        // The tournament: bracket (t.current: the match in progress), screen, dialog, setup, cabinet.
        tour: { t: null, screen: null, dialog: null, dlgBack: null, tab: 0, matchId: null, setup: null, cab: null, cabBack: null,
            prevMode: 'cpu', pending: 0, rev: 0, checked: false },
        // Online (pool-net.js): the room as this table plays it (seat, names, seed; closed once
        // the server ends it), the frame number in the room, the best-of picked for challenges,
        // and while a move plays: replayed from the log (no animation, no awards) or ours.
        // netStep counts the frame's turns (each verdict and choice), so a settled table is only
        // ever compared with the same step here.
        // Vs CPU: the table waits behind PLAY (or RESUME) until it is pressed, so the CPU never
        // breaks on its own when the panel opens. 'play' | 'resume' | null.
        awaitStart: null,
        reactOpen: false, netRoom: null, netFrameNo: 0, netStep: 0, netBestOf: 1, netReplay: false, netLocal: false, netResyncs: 0,
        // phase 'choice': after a snooker foul the table waits for the incoming player's pick.
        running: false, raf: null, lastMs: 0, acc: 0, sinceDraw: 0, drawKey: '',
        attached: false, armed: false, lastX: null, leanSave: null, nameSave: null, scheme: null,
        // A held ←/→: { dir, key, t ms held }, turned on in poolAimHoldTick.
        aimHold: null,
        // Mouse aim: the smoothed pointer speed (px/ms) and the last move's time.
    };

    // ── Seats, names, records ─────────────────────────────────────────
    // 2 Players' names, as the Game mode sheet sets them (16 characters, as a tournament's).
    const POOL_PVP_NAME_PREFS = { 1: 'poolP1Name', 2: 'poolP2Name' };
    const poolPvpName = seat => String(userPreferences[POOL_PVP_NAME_PREFS[seat]] || '').trim().slice(0, 16);
    // An unnamed seat: Player 1 is you, by your leaderboard name.
    const poolPvpDefault = seat => (seat === 1 ? poolMe() || 'Player 1' : 'Player 2');
    function poolNames() {
        const me = poolMe(), m = poolTourMatch();
        if (m) return { 1: poolS.tour.t.slots[m.a].name, 2: poolS.tour.t.slots[m.b].name };
        if (poolMode === 'net') { const r = poolS.netRoom; return { 1: (r && r.names[0]) || 'Player 1', 2: (r && r.names[1]) || 'Player 2' }; }
        return poolMode === 'cpu' ? { 1: me || 'You', 2: 'CPU' } : { 1: poolPvpName(1) || poolPvpDefault(1), 2: poolPvpName(2) || poolPvpDefault(2) };
    }
    // The picked difficulty: 'adaptive' (the default) or a pinned tier.
    const poolDifficulty = () => { const R = poolRules(), d = userPreferences[R.diffPref]; return R.cpu.tiers[d] ? d : 'adaptive'; };
    function poolLoadCpuRecord() {
        let r = null;
        try { r = JSON.parse(localStorage.getItem(poolRules().keys.cpuRec) || 'null'); } catch (_) {}
        return { wins: (r && parseInt(r.wins, 10)) || 0, losses: (r && parseInt(r.losses, 10)) || 0 };
    }
    function poolSaveCpuRecord(r) { try { localStorage.setItem(poolRules().keys.cpuRec, JSON.stringify(r)); } catch (_) {} }
    const poolCpuRec = () => poolS.cpuRec || (poolS.cpuRec = poolLoadCpuRecord());
    // Locks the tier for the frame, and with it the frame's call rule (for both seats).
    function poolLockTier() {
        const S = poolS;
        const cpu = poolRules().cpu;
        poolCpuTier = cpu.tierFor(poolDifficulty(), poolCpuRec());
        poolRules().lockCall(S.frame, cpu.tiers[poolCpuTier]);
        poolRefreshScoreBtn();
    }
    // Nothing has been hit yet in this frame, so a new difficulty can apply to it.
    const poolFrameFresh = () => !!poolS.frame && poolS.frame.isBreak && poolS.phase !== 'moving' && poolS.phase !== 'strike';

    function poolRecordText(seat) {
        const m = poolTourMatch();
        if (m) return 'Seed ' + poolS.tour.t.slots[seat === 1 ? m.a : m.b].seed;
        if (poolMode === 'net') return poolNetRecordText(seat);
        const r = poolRules().record() || { p1Wins: 0, p1Losses: 0, p2Wins: 0, p2Losses: 0 };
        if (poolMode === 'cpu' && seat === 2) {
            const label = poolRules().cpu.tiers[poolCpuTier].label;
            return poolDifficulty() === 'adaptive' ? 'Adaptive · ' + label : label;
        }
        return seat === 1 ? r.p1Wins + 'W · ' + r.p1Losses + 'L' : r.p2Wins + 'W · ' + r.p2Losses + 'L';
    }
    // Your CPU wins by tier, keyed on the tier locked when each frame started, so a pick
    // changed mid-frame cannot re-file a win. Not seeded from the all-time count: those
    // wins' difficulty was never recorded, so they stay on the All-time board.
    function poolWinsByTier() {
        const R = poolRules(), out = {};
        R.cpu.names.forEach(t => { out[t] = 0; });
        try {
            const raw = JSON.parse(localStorage.getItem(R.keys.byTier) || 'null');
            if (raw && typeof raw === 'object') R.cpu.names.forEach(t => { out[t] = parseInt(raw[t], 10) || 0; });
        } catch (_) { /* corrupt storage reads as no wins, never as a throw */ }
        return out;
    }
    function poolRecordTierWin(tier) {
        const R = poolRules();
        if (R.cpu.names.indexOf(tier) === -1) return;
        const byTier = poolWinsByTier();
        byTier[tier]++;
        try { localStorage.setItem(R.keys.byTier, JSON.stringify(byTier)); } catch (_) { /* quota */ }
    }
    const poolWins = () => poolRules().wins();
    // The header button and Max trophy count only change when a frame ends or the mode flips,
    // so it is cached here rather than read every frame.
    function poolRefreshScoreBtn() { poolS.wins = poolWins(); updateGameScoreBtn(poolRules().lb, null, poolS.wins); }
    const poolCpuTurn = () => poolMode === 'cpu' && poolS.frame && poolS.frame.turn === 2 && !poolS.frame.over;
    // Online: the seat that acts now (snooker's chooser after a foul, else the shooter), and
    // whether that is the other tab's. Its moves arrive through poolNetPump.
    const poolActor = () => (poolS.phase === 'choice' && poolS.frame.pending ? poolS.frame.pending.chooser : poolS.frame.turn);
    const poolRemoteTurn = () => poolMode === 'net' && !!poolS.netRoom && !!poolS.frame && !poolS.frame.over && poolS.phase !== 'over' && poolActor() !== poolS.netRoom.seat;
    const poolCueBall = () => poolS.world.balls[0];
    const poolTip = () => poolS.tip;

    // ── Cues (pool-cues.js) ───────────────────────────────────────────
    // Each human seat plays its own cue, and may change it during the match, as 8 Ball Pool
    // allows. Your seat's is ⚙️'s poolCue; another human seat (2 Players' second, a tournament's
    // other names) picks from your collection, starting from yours. The CPU plays its tier's.
    // Frames won against the CPU level the cue that won them (poolCueRecord, synced).
    const POOL_CUE_KEY = 'poolCueRecord';
    const poolCueRec = () => poolS.cueRec || (poolS.cueRec = poolStoreRead(POOL_CUE_KEY, Object.fromEntries(PQ_SET.map(q => [q.id, 0]))));
    const poolCueOpen = q => pqUnlocked(q, userXP && userXP.achievements, poolCueRec());
    const poolCueId = () => { const q = pqById(userPreferences.poolCue); return poolCueOpen(q) ? q.id : 'standard'; };
    // The human at the table (you, while the CPU plays): whose cue the picker sets.
    const poolPickSeat = () => (poolMode === 'net' && poolS.netRoom ? poolS.netRoom.seat : !poolS.frame || poolCpuTurn() ? 1 : poolS.frame.turn);
    // A tournament seat's slot (it keeps its cue in the saved bracket), else null.
    const poolSeatSlot = seat => { const m = poolTourMatch(); return m ? poolS.tour.t.slots[seat === 1 ? m.a : m.b] : null; };
    const poolSeatMine = seat => {
        if (poolMode === 'net' && poolS.netRoom) return seat === poolS.netRoom.seat;
        const sl = poolSeatSlot(seat); return sl ? !!sl.you : !(poolMode === 'pvp' && seat === 2);
    };
    function poolSeatCueId(seat) {
        // Online, the other seat's cue is the one its tab streams with its aim (only drawn).
        if (poolMode === 'net' && !poolSeatMine(seat)) return pqById(poolNet.peerCue).id;
        const sl = poolSeatSlot(seat), own = poolSeatMine(seat) ? null : sl ? sl.cue : poolS.p2Cue;
        const q = pqById(own || userPreferences.poolCue);
        return poolCueOpen(q) ? q.id : 'standard';
    }
    const poolHumanStats = () => { const id = poolSeatCueId(poolPickSeat()); return pqStats(id, poolCueRec()[id]); };
    // The shooter's cue: the CPU's on its turn, else the human's at the table.
    const poolCueStats = () => (poolCpuTurn() ? pqCpuStats(poolCpuTier, poolS.game) : poolHumanStats());
    // A shot with that cue: its power cap and spin reach.
    const poolCueShot = (shot, st) => Object.assign({}, shot, { cap: poolS.cfg.maxSpeed * st.power, tipMax: poolS.cfg.maxTip * st.spin });
    // Your shot at p % power: the spin pad's edge reaches as far as the cue spins.
    function poolHumanShot(p) {
        const st = poolCueStats(), t = poolTip();
        return poolCueShot({ angle: poolS.aim, speed: poolS.cfg.maxSpeed * st.power * p / 100, tipX: t.x * st.spin, tipY: t.y * st.spin }, st);
    }
    // The turn's clock: the table's (0 is off), stretched by the shooter's cue.
    const poolTurnClock = () => (poolS.clockTotal ? Math.round(poolS.clockTotal * poolHumanStats().time) : 0);
    // A win against the CPU at the cue's tier or above levels it; a fifth mastered cue unlocks
    // Collector. The cue is the one that played most of your shots this frame (a cue changed on
    // the last shot doesn't take the win). Returns the frame card's line about it.
    function poolCueWin(tier) {
        const S = poolS, rec = Object.assign({}, poolCueRec()), shots = S.cueShots;
        const id = Object.keys(shots).reduce((a, k) => (shots[k] > (shots[a] || 0) ? k : a), poolCueId()), q = pqById(id), was = pqLevel(rec[id], q);
        if (was >= 5) return '';
        if (!pqCounts(q, S.game, tier)) return q.name + ' levels on ' + pqNeedText(q) + ', not ' + tier + ' ' + (S.game === 'snooker' ? 'snooker' : 'pool');
        const had = pqMastered(rec);
        rec[id] = (rec[id] || 0) + 1;
        poolStoreWrite(POOL_CUE_KEY, rec);
        S.cueRec = rec; S.cueView = null;
        // Cue wins live on this device until a sync: count them for the merge and send them up.
        syncNote(l => { l.cue[id] = (l.cue[id] || 0) + 1; });
        queueScoreSync();
        if (had < 5 && pqMastered(rec) >= 5) poolCueUnlocked('collector');
        const lv = pqLevel(rec[id], q), steps = pqSteps(q);
        if (lv > was) return (lv >= 5 ? q.name + ' mastered' : q.name + ' reached level ' + lv) + ': ' + pqGains(pqStats(id, 0, was).bars, pqStats(id, 0, lv).bars);
        return q.name + ': ' + (rec[id] - steps[lv - 1]) + ' of ' + q.need[2][lv - 1] + ' ' + pqNeedText(q) + ' to level ' + (lv + 1);
    }
    function poolCueEquip(id) {
        const S = poolS, q = pqById(id), seat = poolPickSeat();
        if (!poolCueOpen(q)) return;
        if (poolSeatMine(seat)) { userPreferences.poolCue = q.id; savePreferences(); }
        else { const sl = poolSeatSlot(seat); if (sl) { sl.cue = q.id; poolTourSave(); } else S.p2Cue = q.id; }
        S.cueJust = q.id; poolNews.cue = null; S.cueView = null;
        poolCueClock();
        poolSyncChrome();
    }
    // A new cue's clock, now: the turn under way keeps what it has left, within the new limit.
    function poolCueClock() {
        const S = poolS;
        if (S.clockTotal) S.clockLeft = Math.min(S.clockLeft, poolTurnClock());
    }
    // The header pill: the cue of the human at the table, refreshed as the turn passes.
    function poolCuePill() {
        const S = poolS, b = typeof document !== 'undefined' && document.getElementById('pool-cue-pill');
        if (!b) return;
        const seat = poolPickSeat(), n = pqById(poolSeatCueId(seat)).name, who = poolSeatMine(seat) ? 'Your cue' : poolNames()[seat] + "'s cue";
        if (S.pill === who + n) return;
        S.pill = who + n;
        b.innerHTML = PH_ICON.cue + '<span>' + n + '</span>';
        b.title = who + ': ' + n;
        b.setAttribute('aria-label', who + ': ' + n + '. Open the cue collection');
    }
    // The open collection's model, for the seat it serves (it changes hands with the turn).
    function poolCueView() {
        const S = poolS, k = poolPickSeat() + poolMode;
        if (!S.cueView || S.cueViewKey !== k) { S.cueView = poolCueModel(); S.cueViewKey = k; }
        return S.cueView;
    }
    // The picker's model: rebuilt when a cue, a level or an unlock changes.
    function poolCueModel() {
        const S = poolS, rec = poolCueRec(), seat = poolPickSeat(), eq = poolSeatCueId(seat), who = poolSeatMine(seat) ? null : poolNames()[seat];
        const list = PQ_SET.map(q => {
            const wins = rec[q.id] || 0, st = pqStats(q.id, wins), open = poolCueOpen(q), steps = pqSteps(q), top = pqStats(q.id, 0, Math.min(5, st.level + 1)).bars;
            const cond = q.id === 'collector' ? q.cond + ' · ' + Math.min(5, pqMastered(rec)) + ' of 5' : q.cond;
            // Progress within the level: "4 of 7 Hard+ wins to level 3".
            return { id: q.id, name: q.name, blurb: q.blurb, rarity: q.rarity, rarityName: PQ_RARITY[q.rarity][0], cond, open, eq: q.id === eq, isNew: q.id === poolNews.cue, level: st.level, wins,
                have: wins - steps[st.level - 1], need: q.need[2][st.level - 1], counts: pqNeedText(q), bars: st.bars, top, next: pqGains(st.bars, top) };
        });
        return { eq, who, just: S.cueJust, game: S.game, filter: S.cueFilter || 'all', open: list.filter(c => c.open).length, list };
    }

    // ── Frames ────────────────────────────────────────────────────────
    // seed: online, the room's for this frame, so both tabs rack the same table.
    // The table rules of a quick match, set as each frame racks (a tournament's come from its
    // settings, poolTourApply): 2 Players plays the sheet's switches, Online the room's (the
    // challenger's, shown on the invite), Vs CPU the plain game (its tiers add their own calls).
    const poolPrefRules = () => ({ call: userPreferences.poolMatchCall === true && poolS.game !== 'nine', guides: userPreferences.poolMatchGuides !== false });
    function poolQuickRules() {
        const S = poolS, r = poolMode === 'net' && S.netRoom ? S.netRoom.rules : poolMode === 'pvp' ? poolPrefRules() : { call: false, guides: true };
        S.guideMode = r.guides ? 'full' : 'off'; S.callEvery = r.call; S.callMode = r.call ? 'all' : 'off';
    }
    function poolNewFrame(breaker, seed, quiet) {
        const S = poolS, R = poolRules();
        if (!S.cfg) poolUseGame(S.game);
        if (poolMode !== 'tour') poolQuickRules();
        S.seed = seed !== undefined ? seed >>> 0 : (Date.now() ^ (S.rackId * 2654435761)) >>> 0;
        S.rng = ppRandom(S.seed);
        S.world = R.rack(R.world(), S.rng);
        S.breaker = breaker === 2 ? 2 : 1;
        S.frame = R.newFrame({ breaker: S.breaker, callEvery: S.callEvery, seed: S.seed });
        poolLockTier();
        S.rackId++;
        if (S.attached && !quiet) poolSfx('rack');
        const home = R.cueHome(S.world);
        S.world.balls[0].x = home[0]; S.world.balls[0].y = home[1];
        S.down = new Set(); S.drops = []; S.called = -1; S.guide = null; S.guideKey = ''; S.pots = { 1: [], 2: [] }; S.cpuSafeRun = 0; S.cueShots = {};
        S.peeks = { 1: poolPeekStart(1), 2: poolPeekStart(2) }; S.eye = false; S.eyePaid = false; S.peekRun = { 1: 0, 2: 0 };
        S.aim = 0; S.power = 0; S.tip = { x: 0, y: 0 }; S.spinOpen = false; S.phase = 'bih'; S.placed = false; S.drag = null; S.shot = null;
        S.toast = null; S.toastMs = 0; S.fouled = 0; S.result = null; S.cpu = null; S.nom = -1; S.nomPin = -1; S.chipsOpen = false; S.confirm = false;
        // A tournament's later frames start with the breaker taking the seat.
        const tm = poolTourMatch();
        S.handoff = tm && tm.frames.length > 0 ? S.breaker : 0; S.clockLeft = poolTurnClock() || POOL_CLOCK_S;
        // Only with the panel up: headless (the verify suites) there is no button to press.
        S.awaitStart = poolMode === 'cpu' && !!S.hudC && !S.startNow ? 'play' : null;
        S.startNow = false;
        S.drawKey = '';
    }

    function resetPoolGame() {
        if (!poolS.cfg) poolUseGame(poolS.game);
        // A tournament frame is not re-rackable: that would undo a lost frame.
        if (poolMode === 'tour' && poolTourMatch()) return;
        poolNewFrame(poolS.breaker);
    }

    function togglePoolMode() {
        if (poolMode === 'tour') { poolLeaveTour(); return; }
        if (poolMode === 'net') { poolNetQuit(); return; }
        poolMode = poolMode === 'cpu' ? 'pvp' : 'cpu';
        poolS.awaitStart = null;
        poolS.frames = [0, 0]; poolS.p2Cue = null;
        poolNewFrame(1);
        poolRefreshScoreBtn();
    }

    // The frame is over: record it once per rack, however it ended.
    function poolEndFrame(v) {
        const S = poolS, w = v.winner, R = poolRules();
        if (S.awardedRack === S.rackId) return;
        S.awardedRack = S.rackId;
        // Against the CPU or online, the stinger is yours to win or lose; in hot-seat it is the winner's.
        const mine = poolMode === 'cpu' ? 1 : poolMode === 'net' && S.netRoom ? S.netRoom.seat : w;
        poolSfx(w === mine ? 'win' : 'lose');
        // A frame that survives a reload is gone once it is decided, before anything is paid.
        poolClearSaved();
        // Tournament frames go to the bracket, not to the quick-match records or XP.
        if (poolMode === 'tour') { poolTourFrameOver(w, v); return; }
        if (poolMode === 'net') { poolNetFrameOver(w, v); return; }
        const vsCPU = poolMode === 'cpu' && !R.solo, tier = poolCpuTier, f = v.next || S.frame;
        R.fileResult(w, vsCPU, tier, f);
        S.cueLine = vsCPU && w === 1 ? poolCueWin(tier) : '';
        if (w === 1 || w === 2) {
            const won = w === 1;
            awardGameXP(R.xpType, Object.assign({ won, vsCPU, tier: vsCPU ? tier : null, xp: R.frameXP({ won, vsCPU, tier, frame: f }) }, R.xpPerf(f)));
        }
        if (vsCPU) {
            const rec = poolCpuRec();
            if (w === 1) rec.wins++; else rec.losses++;
            poolSaveCpuRecord(rec);
        }
        S.frames[w - 1]++;
        poolRefreshScoreBtn();
    }

    // XP per legal pot, for your pots against the CPU only: in 2 Players it would land on this
    // account whoever potted.
    function poolAwardPots(seat, n) {
        const per = poolRules().potXP;
        if (!n || !per || poolMode !== 'cpu' || seat !== 1 || !xpSystemReady) return;
        const xpGained = n * per;
        userXP.currentXP += xpGained;
        userXP.totalXP += xpGained;
        syncNote(l => { l.xp += xpGained; });
        checkLevelUp();
        saveUserXP(userXP);
        showXPNotification('+' + xpGained + ' XP (' + (n === 1 ? '1 pot' : n + ' pots') + ')', 'game', poolRules().icon);
        updateXPDisplay();
    }

    // What the frame-over dialog says about the next frame's CPU, when adaptive.
    function poolAdaptiveNote() {
        if (poolMode !== 'cpu' || poolRules().solo || poolDifficulty() !== 'adaptive') return '';
        const cpu = poolRules().cpu, now = poolCpuTier, next = cpu.adaptive(poolCpuRec()), label = cpu.tiers[next].label;
        const d = cpu.names.indexOf(next) - cpu.names.indexOf(now);
        return d > 0 ? 'Adaptive steps up to ' + label + ' next frame' : d < 0 ? 'Adaptive eases to ' + label + ' next frame' : 'Adaptive stays at ' + label;
    }

    function poolShowToast(t) { poolS.toast = t; poolS.toastMs = t && t.kind !== 'foul' ? POOL_TOAST_MS : 0; }

    const poolPeekFx = (seat, kind, from, plus) => { const S = poolS; S.peekFx = { id: (S.peekFx ? S.peekFx.id : 0) + 1, seat, step: S.netStep, kind, from, plus: !!plus }; };
    // Applies a verdict (a judged shot or a timeout) and sets up the next turn.
    function poolAfterTurn(v) {
        const S = poolS, R = poolRules(), shooter = v.shooter;
        S.netStep++;
        // A pot: no foul, and the table kept or the frame won. A peeked one gets its peek back; five in a row
        // without a peek earn one, up to the frame's starting count. A miss, a foul or a peek starts the run over.
        const pot = v.pot !== undefined ? v.pot : !v.foul && (v.frameOver ? v.winner === shooter : v.next.turn === shooter && !v.next.pending);
        const run0 = S.peekRun[shooter];
        // The ring round the Eye button plays it: flashed away on the fifth (with +1 if it paid), dimmed away if broken.
        const fx = (kind, from, plus) => poolPeekFx(shooter, kind, from, plus);
        if (S.eyePaid) { if (pot) S.peeks[shooter]++; S.peekRun[shooter] = 0; }
        else if (!pot) S.peekRun[shooter] = 0;
        else if (++S.peekRun[shooter] >= POOL_PEEK_RUN) {
            const plus = S.peeks[shooter] < poolPeekStart(shooter);
            S.peekRun[shooter] = 0; if (plus) S.peeks[shooter]++;
            fx('grant', POOL_PEEK_RUN, plus);
        }
        // Broken: the run had begun and fell to 0 other than by a grant (a miss, a foul, a peeked shot).
        if (run0 > 0 && S.peekRun[shooter] === 0 && !(pot && !S.eyePaid)) fx('break', run0);
        S.eye = false; S.eyePaid = false;
        S.frame = v.next; S.called = -1; S.nom = -1; S.nomPin = -1; S.chipsOpen = false; S.confirm = false; S.tip = { x: 0, y: 0 }; S.spinOpen = false; S.power = 0; S.cpu = null; S.shot = null;
        if (v.frameOver) {
            const w = v.winner, t = R.text(v, poolNames());
            const you = poolMode === 'cpu' ? w === 1 : null;
            // Snooker's dialog says why in a sentence, with the score and high break beside it.
            const more = R.resultText ? R.resultText(v, poolNames()) : null;
            poolEndFrame(v);
            if (poolMode === 'tour') { poolTourResult(t); return; }
            if (poolMode === 'net') { poolNetResultDialog(w, t, more); return; }
            S.result = {
                win: you === null ? true : you, title: t.title, reason: more ? more.reason : t.sub,
                recordLabel: (poolMode === 'cpu' ? poolNames()[1] : poolNames()[w]).toUpperCase() + ' · RECORD',
                record: poolRecordText(poolMode === 'cpu' ? 1 : w),
                delta: poolMode === 'cpu' ? (you ? '+1 WIN' : '+1 LOSS') : '+1 WIN',
                note: [S.cueLine, poolAdaptiveNote()].filter(Boolean).join('. '),
            };
            if (more) S.result.stats = more.stats || [{ label: 'SCORE', value: more.score }, { label: 'HIGH BREAK', value: more.high }];
            S.phase = 'over'; S.toast = null;
            return;
        }
        S.fouled = v.foul ? shooter : 0;
        // Hot-seat: when the table changes hands, the next player takes the seat first.
        if ((poolMode === 'pvp' || poolMode === 'tour') && S.frame.turn !== shooter) S.handoff = S.frame.turn;
        if (S.frame.pending) { S.phase = 'choice'; S.clockLeft = poolTurnClock() || POOL_CLOCK_S; }
        else poolStartTurn();
        // A shot boundary: the table is still, so this is the state a reload comes back to.
        poolTourSnapshot();
        poolSaveFrame();
    }

    // The player at the table starts a turn: with the cue ball in hand (placed at home when it
    // went down, or when snooker's D needs it back), or from where it lies.
    function poolStartTurn() {
        const S = poolS, R = poolRules();
        if (S.frame.ballInHand) {
            const c = poolCueBall();
            if (c.state === 'pocketed' || (S.frame.ballInHand === 'D' && R.canPlace(S.world, c.x, c.y, 'D'))) { const home = R.cueHome(S.world); R.placeCue(S.world, home[0], home[1]); }
            S.phase = 'bih'; S.placed = false;
        } else { S.phase = 'aim'; poolAimAtNearest(); if (!poolCpuTurn() && !poolRemoteTurn() && S.attached && Math.random() < 0.6) poolSfx('chalk'); }
        S.clockLeft = poolTurnClock() || POOL_CLOCK_S;
    }

    // The incoming player's choice after a snooker foul (psChoose). A CPU's is named in a
    // notice; in hot-seat, a change of seat is handed over first.
    function poolChoose(id, byCpu) {
        const S = poolS, R = poolRules(), p = S.frame && S.frame.pending;
        if (!p || !R.choose || p.options.indexOf(id) < 0) return;
        const before = S.frame.turn;
        S.frame = R.choose(S.frame, id);
        S.netStep++;
        S.fouled = 0; S.nom = -1; S.nomPin = -1; S.chipsOpen = false;
        poolShowToast(byCpu ? { kind: 'notice', title: R.choiceNotice(p, id, poolNames()), sub: R.choiceSub ? R.choiceSub(S.frame, id) : '' } : null);
        // The CPU's free ball stays up until it strikes: its colour is off the order on purpose.
        if (byCpu && id === 'free') S.toastMs = 0;
        if ((poolMode === 'pvp' || poolMode === 'tour') && S.frame.turn !== before) S.handoff = S.frame.turn;
        poolStartTurn();
        poolTourSnapshot();
        poolSaveFrame();
    }

    function poolSettle() {
        const S = poolS, R = poolRules();
        const v = R.judge(S.frame, S.world, { call: S.called, nominate: S.nom });
        if (R.solo && R.timeUp(S.frame)) { v.frameOver = true; v.winner = 1; v.next.over = true; v.next.winner = 1; }
        poolShowToast(R.text(v, poolNames()));
        if (v.foul) poolSfx('foul');
        else if (v.notice === 'century' || v.notice === 'maximum') poolSfx('century');
        R.apply(S.world, v);
        if (!v.foul && v.counted) poolAwardPots(v.shooter, v.counted.length);
        poolAfterTurn(v);
        // Online: the shooter's table at rest goes after its strike; the other tab checks it.
        if (poolMode === 'net' && S.netLocal && !S.netReplay) poolNetMove({ k: 'settled', n: S.netFrameNo, s: S.netStep, h: poolNetHash(), snap: poolTableSnap() });
        S.netLocal = false;
    }

    // ── Aim helpers ───────────────────────────────────────────────────
    const poolLegalTarget = id => poolRules().legal(poolS.frame, poolS.world, id);
    function poolAimAtNearest() {
        const S = poolS, c = poolCueBall();
        const cands = S.world.balls.filter(b => b.id !== 0 && b.state !== 'pocketed' && poolLegalTarget(b.id));
        if (!cands.length) return;
        cands.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y));
        // Snooker's balls sit in each other's way (the brown between the D and the pack): the
        // nearest one with a clear line, if any.
        let pick = cands[0];
        if (poolRules().aimClear) {
            const R2 = 2 * S.cfg.ballR;
            const clear = t => S.world.balls.every(b => {
                if (b === t || b.id === 0 || b.state === 'pocketed') return true;
                const dx = t.x - c.x, dy = t.y - c.y, L2 = dx * dx + dy * dy || 1, s = Math.max(0, Math.min(1, ((b.x - c.x) * dx + (b.y - c.y) * dy) / L2));
                return (b.x - c.x - s * dx) ** 2 + (b.y - c.y - s * dy) ** 2 >= R2 * R2;
            });
            pick = cands.find(clear) || pick;
        }
        S.aim = Math.atan2(pick.y - c.y, pick.x - c.x);
    }
    function poolRefreshGuide() {
        const S = poolS;
        if (S.phase !== 'aim' && S.phase !== 'strike') { S.guide = null; return; }
        const p = S.drag ? Math.max(S.power, 5) : 50, t = poolTip();
        const hawk = poolHawk();
        const key = [S.aim.toFixed(5), Math.round(p), t.x, t.y, S.world.t, poolSeatCueId(poolPickSeat()), hawk].join();
        if (key !== S.guideKey) {
            S.guideKey = key;
            S.guide = pgGuide(S.world, poolHumanShot(p), hawk ? POOL_HAWK_REACH * S.cfg.halfLength : undefined, hawk);
            // Aimed off the target, the Eye view switches off (still paid: on again is free), not back and forth.
            if (S.eye && S.phase === 'aim' && !S.guide.obj) S.eye = false;
        }
        poolAutoNom();
    }
    // Snooker: the colour to nominate follows the aim (the first ball it meets), unless one was picked by hand.
    function poolAutoNom() {
        const S = poolS;
        if (S.game !== 'snooker' || S.phase !== 'aim' || !poolCanAct()) return;
        // Only when the aim, the pick or the turn changed: the status is not free every frame.
        const key = [S.guideKey, S.nomPin, S.frame.turn, S.frame.phase, S.frame.freeBall, S.nom].join();
        if (key === S.autoNomKey) return;
        S.autoNomKey = key;
        const on = poolRules().status(S.frame, S.world).on;
        if (!on || !on.needsNomination) return;
        const hit = S.guide ? S.guide.hit : -1;
        S.nom = S.nomPin >= 0 ? S.nomPin : on.nominable.indexOf(hit) >= 0 ? hit : -1;
    }
    // The shot on screen, for the HUD to keep its overlays off (phShy): the aim line to the
    // contact, the object ball's path to its pocket (else the cushion), and those points as
    // circles. The cue ball is not a circle: in 3D it sits bottom centre, clear of the overlays.
    function poolShotPath(v) {
        const S = poolS, g = S.guide, cfg = S.cfg, R = cfg.ballR, c = poolCueBall();
        if (!g || !g.contact || !c || c.state === 'pocketed') return null;
        const segs = [], dots = [], pockets = S.world.table.pockets;
        const line = (a, b) => {
            const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 40));
            let prev = null;
            for (let i = 0; i <= n; i++) {
                const q = pcProject(v, [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, R]);
                if (q && prev) segs.push([prev[0], prev[1], q[0], q[1]]);
                prev = q;
            }
        };
        const dot = (x, y, r) => { const q = pcProject(v, [x, y, R]); if (q) dots.push([q[0], q[1], r * q[2]]); };
        line([c.x, c.y], g.contact);
        dot(g.contact[0], g.contact[1], R);
        // ⚙️ Aim Guide None draws nothing past the contact (a tournament's Short still does).
        if (!poolHawk() && (S.guideMode === 'off' || (!poolGuideLen() && S.guideMode === 'full'))) return { segs, dots };
        if (g.pocketed) {
            const p = pockets.slice().sort((a, b) => Math.hypot(a.x - g.contact[0], a.y - g.contact[1]) - Math.hypot(b.x - g.contact[0], b.y - g.contact[1]))[0];
            if (p) dot(p.x, p.y, p.r);
        }
        if (g.objPath) {
            // Hawkeye: the object ball's followed path, off the cushions.
            for (let i = 1; i < g.objPath.length; i += 6) line(g.objPath[i - 1], g.objPath[Math.min(i + 5, g.objPath.length - 1)]);
            dot(g.obj.x, g.obj.y, R);
        } else if (g.obj) {
            const o = g.obj, { end, hit } = poolObjEnd(o);
            if (hit) dot(hit.x, hit.y, hit.r);
            dot(o.x, o.y, R);
            line([o.x, o.y], end);
        }
        return { segs, dots };
    }
    // Where the object ball's line ends: the first pocket it runs into (hit), else the cushion.
    function poolObjEnd(o) {
        const cfg = poolS.cfg, R = cfg.ballR;
        let hit = null, best = Infinity;
        poolS.world.table.pockets.forEach(p => {
            const t = (p.x - o.x) * o.dx + (p.y - o.y) * o.dy, d = Math.abs((p.x - o.x) * o.dy - (p.y - o.y) * o.dx);
            if (t > 0 && d < p.r + R && t < best) { best = t; hit = p; }
        });
        if (hit) return { end: [hit.x, hit.y], hit };
        const lim = (s, d, h) => d > 1e-9 ? (h - s) / d : d < -1e-9 ? (-h - s) / d : Infinity;
        const t = Math.max(0, Math.min(lim(o.x, o.dx, cfg.halfLength - R), lim(o.y, o.dy, cfg.halfWidth - R)));
        return { end: [o.x + o.dx * t, o.y + o.dy * t], hit: null };
    }
    const poolCanAct = () => !poolS.awaitStart && !poolS.handoff && !poolCpuTurn() && !poolRemoteTurn() && poolS.phase !== 'over' && poolS.phase !== 'choice' && !poolS.confirm && !poolS.sheet.open && !poolTourBlocked();

    // ── The CPU's turn ────────────────────────────────────────────────
    // Wait, place the ball if in hand, think (time-sliced), turn onto the line, draw back, strike.
    function poolCpuTick(dt) {
        const S = poolS, R = poolRules();
        if (!poolCpuTurn() || S.awaitStart || poolTourBlocked() || S.phase === 'moving' || S.phase === 'strike') return;
        const c = S.cpu || (S.cpu = { stage: 'wait', t: 0 });
        c.t += dt;
        // Fouled against: a beat (its card reads CHOOSING), then its choice.
        if (S.phase === 'choice') {
            if (c.t >= 700) { S.cpu = null; poolChoose(R.cpu.choose(S.frame, S.world), true); }
            return;
        }
        if (S.phase === 'bih') {
            if (c.t < 550) return;
            const p = R.cpu.place(S.world, S.frame, S.rng, poolCpuTier);
            R.placeCue(S.world, p[0], p[1]);
            S.phase = 'aim'; S.placed = true; poolAimAtNearest();
            S.cpu = { stage: 'wait', t: 0 };
            return;
        }
        if (S.phase !== 'aim') return;
        if (c.stage === 'wait') {
            if (c.t < 350) return;
            if (R.cpu.concede && R.concede && R.cpu.concede(S.frame, S.world, poolCpuTier)) { S.cpu = null; poolAfterTurn(R.concede(S.frame, S.frame.turn)); return; }
            S.tip = { x: 0, y: 0 }; S.spinOpen = false;
            // It plans with its cue's reach.
            const st = poolCueStats(), cfg = S.world.cfg;
            const w = Object.assign({}, S.world, { cfg: Object.assign({}, cfg, { maxSpeed: cfg.maxSpeed * st.power, maxTip: cfg.maxTip * st.spin }) });
            c.job = R.cpu.plan(w, S.frame, { rng: S.rng, tier: poolCpuTier, safeRun: S.cpuSafeRun });
            c.stage = 'think'; c.t = 0;
        } else if (c.stage === 'think') {
            if (!c.job.step(R.cpu.slice || 3)) return;
            c.shot = c.job.shot; c.from = S.aim; c.stage = 'turn'; c.t = 0;
            // Safeties in a row: from three, snooker's CPU leans to the pot.
            S.cpuSafeRun = c.job.plan === 'safety' ? S.cpuSafeRun + 1 : 0;
            if (c.shot.call >= 0) S.called = c.shot.call;
            if (c.shot.nominate >= 0) S.nom = c.shot.nominate;
        } else if (c.stage === 'turn') {
            const k = Math.min(1, c.t / 650);
            let d = c.shot.angle - c.from;
            d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
            S.aim = c.from + d * pcEase(k);
            if (k >= 1 && c.t > 900) { c.stage = 'draw'; c.t = 0; }
        } else if (c.stage === 'draw') {
            const target = Math.min(100, c.shot.speed / (S.cfg.maxSpeed * poolCueStats().power) * 100);
            S.power = target * Math.min(1, c.t / 380);
            if (c.t >= 560) { S.shot = c.shot; S.phase = 'strike'; S.strikeT = 0; }
        }
    }

    // ── The loop ──────────────────────────────────────────────────────
    function poolCamInput() {
        const S = poolS, c = poolCueBall(), g = S.guide && S.guide.contact;
        return {
            camera: userPreferences.poolCamera === '2d' ? '2d' : '3d',
            shotCam: userPreferences.poolShotCam === '3d' ? '3d' : 'overhead',
            phase: S.phase === 'moving' ? 'moving' : S.phase === 'bih' ? 'bih' : 'aim',
            cue: [c.x, c.y], aim: S.aim, lean: poolLean(),
            focus: g ? Math.hypot(g[0] - c.x, g[1] - c.y) : 0,
            far: poolShotFar(c, S.aim, poolObjShown() ? poolObjTail() : null),
            peek: poolPeekInput(),
            zoom: !!S.zoom,
        };
    }
    const poolObjShown = () => poolHawk() || !(poolS.guideMode === 'off' || (!poolGuideLen() && poolS.guideMode === 'full'));
    // Where the object ball's line ends: Hawkeye's followed path, else its pocket or cushion.
    function poolObjTail() {
        const g = poolS.guide;
        return g && g.obj ? (g.objPath ? g.objPath[g.objPath.length - 1] : poolObjEnd(g.obj).end) : null;
    }
    // What the chase camera keeps in view past the contact, in the frame of a line from `o` at `angle`
    // ([along, across]): the rail it runs into, every pocket, and `end`. The camera counts only those
    // near the line (PC_FAR_CONE), so the list never switches.
    function poolShotFar(o, angle, end) {
        const S = poolS, cfg = S.cfg, dx = Math.cos(angle), dy = Math.sin(angle);
        const lim = (s, d, h) => (d > 1e-9 ? (h - s) / d : d < -1e-9 ? (-h - s) / d : Infinity);
        const t = Math.max(0, Math.min(lim(o.x, dx, cfg.halfLength), lim(o.y, dy, cfg.halfWidth))) + cfg.railWidth / 2;
        const frame = p => [(p[0] - o.x) * dx + (p[1] - o.y) * dy, (p[1] - o.y) * dx - (p[0] - o.x) * dy];
        const rail = [o.x + dx * t, o.y + dy * t];
        return [rail, end || rail].concat(S.world.table.pockets.map(p => [p.x, p.y])).map(frame);
    }

    // ── The Eye view (peeks) ──────────────────────────────────────────
    // Behind the target ball along its line, bought with a peek and refunded by a pot.
    // A frame's peeks: by the seat's cue rarity alone, any tier or mode.
    const POOL_PEEK_RUN = 5;                 // pots in a row without a peek that earn one back
    const POOL_LAND_MS = 90;                 // landing preview: at most one run-ahead per this while power moves
    function poolPeekStart(seat) {
        if (poolMode === 'cpu' && seat === 2) return 0;
        return PQ_PEEK[pqById(poolSeatCueId(seat)).rarity] || 1;
    }
    // Can the shooter look now: aiming (2D or 3D), theirs to play, a target ball on the line.
    function poolEyeCan() {
        const S = poolS;
        return S.phase === 'aim' && poolCanAct() && !!(S.guide && S.guide.obj);
    }
    // The Eye view is on screen: on, a target on the line, aiming or striking (power drawn keeps it; the landing map shows the cue ball).
    const poolEyeLive = () => poolS.eye && (poolS.phase === 'aim' || poolS.phase === 'strike') && !!(poolS.guide && poolS.guide.obj);
    function poolPeekInput() {
        const S = poolS;
        if (!poolEyeLive()) return null;
        const o = S.guide.obj, angle = Math.atan2(o.dy, o.dx), end = poolObjTail();
        return { at: [o.x, o.y], angle, focus: end ? Math.hypot(end[0] - o.x, end[1] - o.y) : 0, far: poolShotFar(o, angle, end) };
    }
    // The button and X: off is free; on spends a peek, once per shot.
    function poolEyeToggle() {
        const S = poolS, seat = S.frame.turn;
        if (S.eye) { S.eye = false; return; }
        if (!poolEyeCan()) return;
        if (!S.eyePaid) {
            if (!(S.peeks[seat] > 0)) return;
            S.peeks[seat]--; S.eyePaid = true;
        }
        S.eye = true;
    }
    // Epic and Legendary cues: roughly where the cue ball stops, while power is drawn (the shot run on a copy).
    function poolLanding() {
        const S = poolS;
        if (S.phase !== 'aim' || !(S.drag && S.drag.kind === 'power') || !(S.power > 0) || !poolCanAct()) return (S.land = null);
        const id = poolSeatCueId(poolPickSeat()), k = PQ_LAND[pqById(id).rarity];
        if (!k) return (S.land = null);
        const t = poolTip(), key = [S.aim.toFixed(5), S.power.toFixed(1), t.x, t.y, S.world.t, id].join(), now = Date.now();
        if (key === S.landKey || (S.land && now - S.landAt < POOL_LAND_MS)) return S.land;
        const w = ppCloneWorld(S.world);
        ppStrike(w, poolHumanShot(S.power));
        ppSimulate(w, 60);
        const c = w.balls.find(b => b.id === 0);
        S.landKey = key; S.landAt = now;
        return (S.land = { x: c.x, y: c.y, r: k * S.cfg.ballR, down: c.state === 'pocketed' });
    }
    const poolLean = () => { const v = Number(userPreferences.poolLean); return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 0; };

    // The cue strikes: the shot handed in (the CPU's, or online the other tab's exact strike),
    // else yours at the gauge's power, which online goes to the other tab as it is played.
    function poolStrikeNow() {
        const S = poolS, R = poolRules();
        if (R.prime) S.frame = R.prime(S.frame, S.world);
        S.world.log = [];
        const raw = S.shot && S.shot.raw, shot = raw || (S.shot ? poolCueShot(S.shot, poolCueStats()) : poolHumanShot(S.power));
        S.netLocal = poolMode === 'net' && !raw;
        if (S.netLocal) { const c = poolCueBall(); poolNetMove({ k: 'strike', n: S.netFrameNo, shot, cue: [c.x, c.y], called: S.called, nom: S.nom }); }
        ppStrike(S.world, shot);
        const st = S.world.log[S.world.log.length - 1];
        poolSfx('strike', st && st.type === 'strike' ? st.speed / S.cfg.maxSpeed : 0.5, poolCueBall());
        S.sndAt = S.world.log.length;
        // Your shots against the CPU, by cue: the frame's win goes to the one that played most.
        if (poolMode === 'cpu' && !poolCpuTurn()) { const id = poolSeatCueId(1); S.cueShots[id] = (S.cueShots[id] || 0) + 1; }
        S.shot = null;
        S.phase = 'moving'; S.acc = 0; S.toast = null; S.fouled = 0; S.placed = false;
    }
    // Quick Fire: a ball down scores now; the fifth in a row raises the multiplier (the pill's spots, not the Eye ring).
    function poolQuickPot(id) {
        const S = poolS, r = poolRules().drop(S.frame, id);
        poolShowToast({ kind: 'notice', title: '+' + r.gain, sub: (r.up ? 'Multiplier ×' : '×') + S.frame.qf.mult.toFixed(1) + ' · +' + r.bonus + 's' });
    }
    // One 60 Hz step of a shot in flight; true once it is judged.
    function poolStepMoving() {
        const S = poolS;
        ppStep(S.world, 1 / 60);
        poolSfxLog();
        S.world.balls.forEach(b => {
            if (b.state === 'pocketed' && !S.down.has(b.id)) {
                S.down.add(b.id);
                // The shooter's, whatever the verdict: a ball down on a foul stays down.
                // Pool leaves the 8 out; on the break it comes back.
                if (poolRules().tracksPot(b.id)) S.pots[S.frame.turn].push(b.id);
                if (poolRules().solo && b.id) poolQuickPot(b.id);
                if (!S.netReplay) S.drops.push({ ball: Object.assign({}, b, { q: b.q.slice() }), pocket: b.pocket, t: 0 });
            }
        });
        if (!ppSettled(S.world)) return false;
        ppSimulate(S.world, 0.001); poolSettle();
        return true;
    }
    // Sound (pool-sound.js, through the host's sfxPlay): the table's own events, never a replayed or fast-forwarded table.
    // at: the ball it comes from; ms: how far into this step.
    function poolSfx(name, k, at, ms) { if (typeof sfxPlay === 'function' && !poolS.netReplay && !(poolS.canvas && poolS.canvas.clientWidth === 0)) sfxPlay(name, k, poolS.game, at && poolEar(at, ms)); }
    // As the camera hears it: across the view, and with distance fainter and more of the room.
    function poolEar(at, ms) {
        const S = poolS, pose = S.director && S.director.pose, v = pose && S.W ? pcView(pose) : null, p = v && pcProject(v, [at.x, at.y, S.cfg.ballR]);
        return { pan: p ? 0.75 * Math.max(-1, Math.min(1, 2 * p[0] / S.W - 1)) : 0, far: !v || v.ortho ? 0.35 : Math.min(1, Math.hypot(v.eye[0] - at.x, v.eye[1] - at.y, v.eye[2]) / 2200), at: ms || 0 };
    }
    // The shot's contacts since the last step, from the physics log, each when it happened and by how hard it was: two balls part
    // along their line as fast as they met, less a little; a ball leaves a cushion a little slower. Against half a break; the eight loudest.
    function poolSfxLog() {
        const S = poolS, log = S.world.log, from = S.sndAt || 0;
        if (log.length <= from) { S.sndAt = log.length; return; }
        S.sndAt = log.length;
        const V = S.cfg.maxSpeed * 0.5, t0 = S.world.t - 1 / 60, of = id => S.world.balls.find(q => q.id === id) || S.world.balls[0], sp = b => Math.hypot(b.vx, b.vy) / V;
        const met = (a, b) => { const x = b.x - a.x, y = b.y - a.y; return Math.max(Math.abs((b.vx - a.vx) * x + (b.vy - a.vy) * y) / (Math.hypot(x, y) || 1) / V, 0.12 * (sp(a) + sp(b))); };
        log.slice(from).map(e => [e.type === 'ball' ? 'clack' : e.type === 'pocket' ? 'pocket' : e.type === 'cushion' ? (e.kind === 'cushion' ? 'cushion' : 'jaw') : '', e.type === 'ball' ? met(of(e.a), of(e.b)) : e.type === 'pocket' ? 1 : e.type === 'cushion' ? sp(of(e.ball)) : 0, of(e.type === 'ball' ? e.a : e.ball), (e.t - t0) * 1000])
            .filter(e => e[1] > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 8)
            // The physics breaks a rack in one instant; the hit really runs from ball to ball, and that is the crack.
            .forEach((e, i, all) => { const n = all.slice(0, i).filter(q => q[3] === e[3]).length; poolSfx(e[0], Math.sqrt(Math.min(1, e[1])), e[2], e[3] + n * (0.5 + 1.1 * Math.random())); });
    }
    // What goes on under the hits: the balls rolling, and the pub, which fades out once nobody has touched the table for a while.
    const POOL_ROOM_MS = 25000;
    function poolHear(dt) {
        const S = poolS;
        let v = 0;
        if (S.phase === 'moving' && !S.netReplay) for (const b of S.world.balls) if (b.state !== 'pocketed') v += Math.hypot(b.vx, b.vy);
        sndRoll(v / (S.cfg.maxSpeed * 0.7));
        if ((S.hearIn = (S.hearIn || 0) - dt) > 0) return;
        S.hearIn = 1000; if (S.phase === 'moving') S.touched = performance.now();
        const room = S.canvas.clientWidth > 0 && performance.now() - (S.touched || -1e9) < POOL_ROOM_MS ? 'pub' : '';
        if (sndS.scene !== room) sndScene(room);
    }
    // The shot clock ran out on the player at the table.
    function poolTimeout() {
        const S = poolS, R = poolRules();
        if (poolMode === 'net' && !poolRemoteTurn()) poolNetMove({ k: 'timeout', n: S.netFrameNo, nom: S.nom });
        const v = R.timeout(S.frame, S.world);
        poolShowToast(R.text(v, poolNames()));
        poolSfx('foul');
        poolAfterTurn(v);
    }

    // Quick Fire's clock runs through everything but the PLAY card, the sheet and the end; the last five seconds tick.
    function poolQuickTick(dt) {
        const S = poolS, q = S.frame.qf, was = Math.ceil(q.left);
        q.left -= dt / 1000;
        if (Math.ceil(q.left) !== was && q.left > 0 && q.left <= 5) poolSfx('clock', Math.ceil(q.left) === 1 ? 1 : 0.5);
        // At zero the shot in flight is judged first; otherwise the run ends here.
        if (q.left <= 0 && S.phase !== 'moving' && S.phase !== 'strike') poolAfterTurn(poolRules().end(S.frame));
    }
    function poolTick(dt) {
        const S = poolS;
        if (poolMode === 'net') poolNetTick(dt);
        if (S.phase === 'strike') {
            S.strikeT += dt;
            if (S.strikeT >= POOL_STRIKE_MS) poolStrikeNow();
        } else if (S.phase === 'moving') {
            S.acc += dt;
            while (S.acc >= 1000 / 60) {
                S.acc -= 1000 / 60;
                if (poolStepMoving()) break;
            }
        } else if (S.phase === 'aim' && poolCanAct() && !S.drag && S.clockTotal) {
            // The clock waits for the hand-off and ball in hand; a tournament can turn it off.
            // The last five seconds tick, as the bar turns hot; the last one higher.
            const was = Math.ceil(S.clockLeft);
            S.clockLeft -= dt / 1000;
            const now = Math.ceil(S.clockLeft);
            if (now !== was && now >= 1 && now <= 5) poolSfx('clock', now === 1 ? 1 : 0.5);
            if (S.clockLeft <= 0) poolTimeout();
        }
        if (poolRules().solo && !S.awaitStart && !S.sheet.open && !S.handoff && S.phase !== 'over') poolQuickTick(dt);
        poolAimHoldTick(dt);
        poolCpuTick(dt);
        // A match just ended: its result covers the table once the last ball has dropped.
        if (S.tour.pending > 0) { S.tour.pending -= dt; if (S.tour.pending <= 0) { S.tour.pending = 0; S.tour.screen = 'result'; poolTourBump(); } }
        if (S.toastMs) { S.toastMs -= dt; if (S.toastMs <= 0) { S.toastMs = 0; if (!S.handoff) S.toast = null; } }
        S.drops.forEach(d => { d.t += dt / 250; });
        S.drops = S.drops.filter(d => d.t < 1);
        if (S.phase !== 'moving') S.down = new Set(S.world.balls.filter(b => b.state === 'pocketed').map(b => b.id));
    }

    const POOL_HEAD = 104;                   // px the header takes over Max's full-bleed scene
    function poolFit() {
        const S = poolS, c = S.canvas;
        const w = Math.round(c.clientWidth), h = Math.round(c.clientHeight);
        if (!w || !h) return false;
        if (w === S.W && h === S.H) return true;
        S.W = w; S.H = h;
        c.width = Math.round(w * S.dpr); c.height = Math.round(h * S.dpr);
        if (!S.director) S.director = pcDirector(w, h, S.cfg);
        pcResize(S.director, w, h);
        S.director.clear = S.hud.el.hasAttribute('data-bleed') ? POOL_HEAD : 0;
        S.cache = {}; S.drawKey = '';
        return true;
    }

    // The cloth for the game on the table (⚙️ Table Cloth): a preset's name, or the custom cloth.
    function poolFelt() {
        const f = poolRules().felt, U = userPreferences, own = !!U[f[0]] || !f[2];
        const kind = own ? U[f[0]] : U[f[2]], custom = own ? U[f[1]] : U[f[3]];
        return kind === 'custom' ? pgFeltCustom(custom) : PG_FELTS[kind] ? kind : 'green';
    }

    // ⚙️ Aim Guide: Full or None, no lengths to pick (the user, 2026-10-13), so a cue's line is the
    // same for everyone who plays it, online too. Full runs the object ball's line 4 ball diameters,
    // stretched by the cue's aim (a mastered Legendary's 1.75 is 7, about 8 Ball Pool's longest, the
    // user, 2026-10-15, buffed from 3 the same day); in diameters, so snooker's small balls get no longer a line than pool's.
    // None (0) draws no object-ball or cue-ball path: the aim line to the contact and the ghost
    // ball there. The old Long, Medium and Short read as Full.
    const POOL_GUIDE_FULL = 4;
    const poolGuideLen = () => (userPreferences.poolGuideLen === 'none' ? 0 : Math.round(POOL_GUIDE_FULL * 2 * poolS.cfg.ballR * poolHumanStats().aim));
    // Hawkeye: hidden cheat code "deadshot" toggles max guides (both balls followed off cushions). Local only, off online.
    const POOL_HAWK_WORD = 'deadshot', POOL_HAWK_LS = 'poolHawk', POOL_HAWK_REACH = 4;
    let poolHawkOn = (() => { try { return localStorage.getItem(POOL_HAWK_LS) === '1'; } catch (e) { return false; } })();
    let poolHawkTyped = '';
    const poolHawk = () => poolHawkOn && poolMode !== 'net';
    function poolHawkKey(e) {
        if (!e.key || e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey || poolTyping(e)) return;
        poolHawkTyped = (poolHawkTyped + e.key.toLowerCase()).slice(-POOL_HAWK_WORD.length);
        if (poolHawkTyped !== POOL_HAWK_WORD) return;
        poolHawkTyped = '';
        poolHawkOn = !poolHawkOn;
        try { if (poolHawkOn) localStorage.setItem(POOL_HAWK_LS, '1'); else localStorage.removeItem(POOL_HAWK_LS); } catch (e2) { /* this tab only */ }
        if (!poolS.toast && poolS.phase !== 'over') {
            poolShowToast({ kind: 'notice', title: poolHawkOn ? 'Cheat Activated' : 'Cheat Deactivated', sub: poolHawkOn && poolMode === 'net' ? 'Not in online matches' : '' });
        }
    }
    function poolDraw(dt) {
        const S = poolS, R = poolRules();
        if (!poolFit()) return;
        const pose = pcDirect(S.director, poolCamInput(), dt);
        const v = pcView(pose);
        poolRefreshGuide();
        const st = R.status(S.frame, S.world);
        const aiming = (S.phase === 'aim' || S.phase === 'strike') && !S.handoff;
        const pull = 8 + S.power * 1.1;
        const gap = S.phase === 'strike' ? pull + (1 - pull) * Math.min(1, S.strikeT / POOL_STRIKE_MS) : pull;
        const c = poolCueBall();
        const bihBad = S.phase === 'bih' ? R.canPlace(S.world, c.x, c.y, S.frame.ballInHand) : null;
        const felt = poolFelt();
        const theme = phThemeTokens(S.hud);
        // The shooter's cue; an Epic or Legendary cue's sheen moves unless motion is reduced.
        const cue = pqById(poolRemoteTurn() ? poolSeatCueId(S.frame.turn) : poolCueStats().id);
        poolCuePill();
        const cueT = cue.sheen && aiming ? Math.floor(Date.now() / 40) * 40 : null;
        // Nothing on the table moved and the camera is still: keep last frame's pixels.
        // The 3D power ring: your drag, or the CPU drawing back.
        const dragging = !!(S.drag && S.drag.kind === 'power') || (poolCpuTurn() && S.power > 0);
        const land = aiming ? poolLanding() : null;
        const key = JSON.stringify([land && [land.x, land.y], pose, S.world.t, c.x, c.y, S.aim, S.power, gap, dragging, S.phase, S.called, S.handoff, felt, theme, S.drops.length, S.guideKey, S.guideMode, S.W, S.H, S.nom, userPreferences.poolGuideLen, userPreferences[R.ringPref], cue.id, cueT, pgSignVersion()]);
        if (key !== S.drawKey || S.drops.length) {
            S.drawKey = key;
            // Hawkeye: full paths; never 0, which reads as Guideline None and hides the cue ball's path.
            const guideLen = poolHawk() ? POOL_HAWK_REACH * S.cfg.halfLength : poolGuideLen();
            const drawn = pgRender(S.ctx, {
                view: v, world: S.world, felt, dpr: S.dpr, gl: S.gl, late: dt > 1.4 * getFrameInterval() && dt < 400, cache: S.cache, theme,
                makeCanvas: (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }),
                aim: aiming ? { angle: S.aim, power: S.power, gap, dragging, hot: S.power >= PH_POWER_HOT, idle: S.phase === 'aim' && !poolCpuTurn() && !poolRemoteTurn() } : null, cue, cueT,
                guide: aiming ? S.guide : null, guideMode: poolHawk() ? 'full' : S.guideMode, guideLen, pathK: poolHawk() ? 1e3 : poolHumanStats().aim,
                illegal: !!(S.guide && S.guide.hit > 0 && !poolLegalTarget(S.guide.hit)),
                bih: S.phase === 'bih' ? { x: c.x, y: c.y, valid: !bihBad } : null,
                zone: S.phase === 'bih' ? S.frame.ballInHand : null,
                call: aiming && st.callRequired ? { called: S.called } : null,
                ring: aiming && S.nom >= 0 && userPreferences[R.ringPref] !== 'off' ? S.nom : null,
                drops: S.drops, landing: land,
                legal: land ? S.world.balls.filter(b => b.id && b.state !== 'pocketed' && poolLegalTarget(b.id)).map(b => b.id) : null,
            });
            if (drawn === false) S.drawKey = '';
        }
        const gs = S.phase === 'bih' ? pcProject(v, [c.x, c.y, S.cfg.ballR]) : null;
        // Top-down, the cloth is a rectangle: its edges (to the cushion line) and the corner
        // pocket's reach on screen. The HUD puts its controls on the rails around it.
        let rails = null;
        if (pose.kind === 'ortho') {
            const HL = S.cfg.halfLength + S.cfg.cushionWidth, HW = S.cfg.halfWidth + S.cfg.cushionWidth;
            const a = pcProject(v, [-HL, -HW, 0]), b = pcProject(v, [HL, HW, 0]);
            const ow = S.cfg.halfWidth + S.cfg.railWidth, oa = pcProject(v, [0, -ow, 0]), ob = pcProject(v, [0, ow, 0]);
            const pk = (S.world.table.pockets || []).reduce((m, p) => Math.max(m, p.r || 0), 0);
            if (a && b) rails = { top: Math.round(Math.min(a[1], b[1])), bottom: Math.round(S.H - Math.max(a[1], b[1])),
                left: Math.round(Math.min(a[0], b[0])), right: Math.round(S.W - Math.max(a[0], b[0])), pocket: Math.round(pk * 2 * a[2]),
                    // The empty band between the view's edge and the wood (the widget letterboxes 2D).
                    bandTop: oa && ob ? Math.max(0, Math.round(Math.min(oa[1], ob[1]))) : 0, bandBottom: oa && ob ? Math.max(0, Math.round(S.H - Math.max(oa[1], ob[1]))) : 0 };
        }
        // The other tab's turn reads as the CPU's does: its cue moves, yours stays down.
        const cpuTurn = poolCpuTurn() || poolRemoteTurn();
        phRender(S.hud, phModel({
            layout: S.hud.layout, game: S.game, title: R.title, status: st, rails, diffs: R.diffs, mode: poolMode, names: poolNames(), records: { 1: poolRecordText(1), 2: poolRecordText(2) },
            frames: S.frames, trophies: S.wins,
            frame: S.frame, world: S.world, phase: S.phase, camera: userPreferences.poolCamera === '2d' ? '2d' : '3d',
            lean: poolLean(), power: S.power, dragging: !!(S.drag && S.drag.kind === 'power'), tip: S.tip,
            eye: { on: S.eye, left: S.peeks[poolPickSeat()] || 0, can: poolEyeCan(), paid: S.eyePaid, run: S.peekRun[poolPickSeat()] || 0, fx: S.peekFx && S.peekFx.seat === poolPickSeat() && S.peekFx.step === S.netStep ? S.peekFx : null }, spinOpen: S.spinOpen, called: S.called,
            clock: !cpuTurn && S.clockTotal ? { left: Math.max(0, S.clockLeft), total: poolTurnClock() } : null,
            toast: S.toast, fouled: S.fouled, handoff: S.handoff,
            bih: S.phase === 'bih' ? { valid: !bihBad, reason: bihBad, placed: S.placed, sx: gs && gs[0], sy: gs && gs[1], sr: gs ? S.cfg.ballR * gs[2] : 0 } : null,
            result: S.result,
            canReplace: !!S.frame.ballInHand && S.placed && poolCanAct(),
            cpuTurn,
            sheet: { open: S.sheet.open, mode: S.sheet.mode, note: poolSheetNote(), rules: poolPrefRules(),
                names: [1, 2].map(seat => ({ value: String(userPreferences[POOL_PVP_NAME_PREFS[seat]] || ''), placeholder: poolPvpDefault(seat) })) },
            difficulty: poolDifficulty(), adaptiveTier: R.cpu.adaptive(poolCpuRec()),
            tour: poolTourHead(), tourSheet: poolTourSheet(),
            pots: S.pots,
            // The cue collection (open, else null), its pill's name, and a "New cue" notice.
            cueName: pqById(poolSeatCueId(poolPickSeat())).name,
            cues: S.cues ? poolCueView() : null, help: S.help,
            cueNew: poolNews.cue && !S.cues ? poolNews.cue : null,
            nom: S.nom, confirm: S.confirm, chipsOpen: S.chipsOpen,
            shot: aiming ? poolShotPath(v) : null,
            // ⚙️ Max View: the table between bars, or the full table (the default).
            maxBars: userPreferences.poolMaxLayout === 'bars',
            // Snooker's choice after a foul: the buttons (for a human chooser), or CHOOSING.
            choice: S.phase === 'choice' && S.frame.pending && R.choices ? {
                chooser: S.frame.pending.chooser, cpu: cpuTurn,
                options: R.choices(S.frame.pending, poolNames()),
            } : null,
            // Online: the sheet's tab, an invite over the table, and the frame-over buttons.
            net: poolNetModel(),
            primaryLabel: poolMode === 'net' ? poolNetPrimaryLabel() : null,
            reactOpen: poolMode === 'net' && S.reactOpen,
            // Vs CPU's PLAY / RESUME over the table, saying who breaks or is to play.
            start: poolMode === 'cpu' && S.awaitStart && S.phase !== 'over' ? {
                label: S.awaitStart === 'resume' ? 'RESUME' : 'PLAY',
                sub: S.awaitStart === 'resume' ? (S.frame.turn === 2 ? poolNames()[2] + ' to play' : 'Your shot')
                    : R.solo ? '2:00 · every pot counts' : S.frame.turn === 2 ? poolNames()[2] + ' breaks' : 'You break',
            } : null,
            secondaryLabel: poolMode === 'net' ? 'Leave match' : null,
        }));
        poolTourSync();
    }

    // Under the difficulty list: when the pick cannot apply to the frame being played.
    function poolSheetNote() {
        if (poolMode !== 'cpu' || poolFrameFresh() || poolS.phase === 'over') return '';
        const cpu = poolRules().cpu, next = cpu.tierFor(poolDifficulty(), poolCpuRec());
        return next !== poolCpuTier ? cpu.tiers[next].label + ' from the next frame; this one stays ' + cpu.tiers[poolCpuTier].label : '';
    }

    function poolLoop(ms) {
        const S = poolS;
        if (!S.running) return;
        S.raf = requestAnimationFrame(poolLoop);
        const dt = S.lastMs ? Math.min(100, Math.max(0, ms - S.lastMs)) : 16;
        S.lastMs = ms;
        // Out of sight (Game Mode off, another portal page) a frame waits, as in a background tab; an online one goes on, unheard.
        if (S.canvas.clientWidth === 0 && poolMode !== 'net') { S.lastMs = S.hearIn = 0; sndRoll(0); if (sndS.scene) sndScene(''); return; }
        poolTick(dt); poolHear(dt);
        // Logic runs every animation frame; drawing honours the FPS setting, to the nearest frame the screen has.
        S.sinceDraw += dt;
        if (S.sinceDraw + Math.min(dt, 17) / 2 < getFrameInterval()) return;
        const elapsed = S.sinceDraw;
        S.sinceDraw = 0;
        poolDraw(elapsed);
    }

    // ── Input ─────────────────────────────────────────────────────────
    function poolView() { return pcView(poolS.director.pose || pcDirect(poolS.director, poolCamInput(), 0)); }
    function poolLocal(e) {
        const S = poolS, r = S.canvas.getBoundingClientRect(), k = r.width / S.W || 1;
        return [(e.clientX - r.left) / k, (e.clientY - r.top) / k];
    }
    const poolClamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const poolIsControl = el => !!(el && el.closest && el.closest('button, input, select, label, a, textarea'));
    function poolDisarm() { poolS.armed = false; poolS.lastX = null; poolS.aimHold = null; poolS.zoom = false; }
    const poolTyping = e => { const t = e.target; return !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || !!t.isContentEditable); };
    // Mouse lock (L), as an FPS aims: the cursor hides, held at the table's centre, and movement only
    // turns the aim, in 2D too. An unseen pointer from there serves the power pull, and from the cue
    // ball, its placing. L, not Ctrl: a lone modifier is no user gesture, and the browser refuses a
    // lock without one.
    // Raw movement first (no OS acceleration: one inch is one turn, however fast); without it, the plain lock.
    function poolLockSet(on) {
        const S = poolS, go = o => { const p = S.canvas.requestPointerLock(o); return p && p.catch ? p : null; };
        if (!on) { if (document.pointerLockElement === S.canvas) document.exitPointerLock(); return; }
        S.lockTry = true;
        try {
            const p = go({ unadjustedMovement: true });
            if (p) p.catch(() => { S.lockTry = false; try { const q = go(); if (q) q.catch(() => {}); } catch (_) {} }); else S.lockTry = false;
        } catch (_) { S.lockTry = false; try { go(); } catch (_) {} }
    }
    function poolOnLockChange() {
        const S = poolS, on = document.pointerLockElement === S.canvas;
        S.lockTry = false;
        S.lock = on ? poolLockAt() : null;
        if (on) { S.armed = true; S.lastX = null; }
    }
    function poolOnLockError() { if (!poolS.lockTry) showXPNotification('The browser refused the mouse lock. Click the table, then press L', 'game', 'lock'); }
    // ⚙️ Mouse Lock Aim: a share of the unlocked rate, as nothing stops a locked sweep at a screen edge.
    // A single reading past POOL_LOCK_SPIKE px is Chrome's known pointer-lock glitch, not a hand: dropped.
    const POOL_LOCK_GAIN = { slow: 0.25, medium: 0.5, fast: 1 }, POOL_LOCK_SPIKE = 250;
    // The unseen pointer's start, in client px: the table's centre, or the cue ball's spot (top-down).
    function poolLockAt(ball) {
        const S = poolS, r = S.canvas.getBoundingClientRect(), k = r.width / S.W || 1, c = ball && poolCueBall();
        const q = c && pcProject(pcView(pcOrtho(S.W, S.H, S.cfg)), [c.x, c.y, S.cfg.ballR]);
        return q ? { x: r.left + q[0] * k, y: r.top + q[1] * k } : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    // While locked, events carry the virtual pointer's position and the raw movement (mx).
    const poolPt = e => poolS.lock ? { clientX: poolS.lock.x, clientY: poolS.lock.y, target: poolS.canvas, shiftKey: e.shiftKey, pointerId: e.pointerId, mx: e.movementX || 0 } : e;

    // Power: only movement along the shot line counts, back or forward; full power fits the canvas.
    function poolShotAxis() {
        const S = poolS, v = poolView(), c = poolCueBall(), R = S.cfg.ballR;
        const a = pcProject(v, [c.x, c.y, R]), b = pcProject(v, [c.x + Math.cos(S.aim) * 60, c.y + Math.sin(S.aim) * 60, R]);
        if (!a || !b) return [0, -1];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    }
    function poolRoom(px, py, ux, uy) {
        const S = poolS;
        let t = Infinity;
        if (ux > 1e-9) t = Math.min(t, (S.W - px) / ux); else if (ux < -1e-9) t = Math.min(t, -px / ux);
        if (uy > 1e-9) t = Math.min(t, (S.H - py) / uy); else if (uy < -1e-9) t = Math.min(t, -py / uy);
        return Math.max(0, t);
    }
    // The ball stops at the cushions (and the head string on the break), so it can be dragged along them.
    function poolPlace(sx, sy) {
        const S = poolS, R = poolRules();
        const p = pcView(pcOrtho(S.W, S.H, S.cfg)).unproject(sx, sy);
        const q = R.clampPlace(S.world, p[0], p[1], S.frame.ballInHand);
        R.placeCue(S.world, q[0], q[1]);
    }

    function poolOnEnter(e) { poolS.armed = true; poolS.lastX = e.clientX; }
    function poolOnDown(e) {
        const S = poolS;
        S.spinOpen = false; S.touched = performance.now();
        // The clock runs while the collection is open; a press on the table (Max) closes it.
        if (S.cues || S.help) { S.cues = S.help = false; return; }
        if (!poolCanAct() || !S.W) return;
        // Locked, a press starts from the centre, or (placing) from the ball, which then moves relatively.
        if (S.lock) S.lock = poolLockAt(S.phase === 'bih');
        e = poolPt(e);
        const [sx, sy] = poolLocal(e);
        try { S.canvas.setPointerCapture(e.pointerId); } catch (_) {}
        S.armed = true; S.lastX = e.clientX;
        if (S.phase === 'bih') { S.drag = { kind: 'place' }; S.placed = false; if (!S.lock) poolPlace(sx, sy); return; }
        if (S.phase !== 'aim') return;
        const st = poolRules().status(S.frame, S.world);
        // Snooker: a press on a colour that may be nominated picks it by hand (before any call).
        if (st.needsNomination) {
            const id = poolBallAt(sx, sy, st.nominable);
            if (id >= 0) { S.nom = S.nomPin = id; S.chipsOpen = false; return; }
        }
        if (st.callRequired) {
            const hit = pgPocketMarks(poolView(), S.world.table, S.cfg).find(m => m.inView && Math.hypot(m.x - sx, m.y - sy) < Math.max(22, m.r));
            if (hit) { S.called = hit.i; return; }
            if (S.called < 0) return;
        }
        // Snooker: no power until a colour is nominated (the padlock).
        if (st.needsNomination) return;
        const ax = poolShotAxis();
        const reach = poolClamp(Math.max(poolRoom(sx, sy, ax[0], ax[1]), poolRoom(sx, sy, -ax[0], -ax[1])) - 6, 40, S.W > 1000 ? 220 : 140);
        S.drag = { kind: 'power', x: sx, y: sy, ax, reach };
        S.power = 0;
    }
    // The ball under the pointer among `ids`, or -1. The target is at least 12 px across the
    // centre, so the 2D view's small balls can still be pressed.
    function poolBallAt(sx, sy, ids) {
        const S = poolS, v = poolView(), R = S.cfg.ballR;
        let best = -1, bd = Infinity;
        S.world.balls.forEach(b => {
            if (b.state === 'pocketed' || ids.indexOf(b.id) < 0) return;
            const q = pcProject(v, [b.x, b.y, R]);
            if (!q) return;
            const d = Math.hypot(q[0] - sx, q[1] - sy);
            if (d < Math.max(12, R * q[2]) && d < bd) { bd = d; best = b.id; }
        });
        return best;
    }
    function poolOnMove(e) {
        const S = poolS;
        if (!S.W) return;
        if (S.armed) S.touched = performance.now();
        if (S.lock) {
            if (Math.abs(e.movementX || 0) > POOL_LOCK_SPIKE || Math.abs(e.movementY || 0) > POOL_LOCK_SPIKE) return;
            const r = S.canvas.getBoundingClientRect();
            S.lock.x = poolClamp(S.lock.x + (e.movementX || 0), r.left, r.right); S.lock.y = poolClamp(S.lock.y + (e.movementY || 0), r.top, r.bottom);
        }
        e = poolPt(e);
        const [sx, sy] = poolLocal(e);
        if (S.drag && S.drag.kind === 'place') { poolPlace(sx, sy); return; }
        if (S.drag && S.drag.kind === 'power') {
            const px = poolClamp(sx, 0, S.W), py = poolClamp(sy, 0, S.H);
            const along = Math.abs((px - S.drag.x) * S.drag.ax[0] + (py - S.drag.y) * S.drag.ax[1]);
            S.power = Math.min(100, Math.max(0, along - POOL_DEAD_PX) / (S.drag.reach - POOL_DEAD_PX) * 100);
            return;
        }
        if (!S.armed) return;
        const far = sx < -POOL_AIM_REACH || sx > S.W + POOL_AIM_REACH || sy < -POOL_AIM_REACH || sy > S.H + POOL_AIM_REACH;
        if (far || poolIsControl(e.target)) { poolDisarm(); return; }
        // In screen px, so the scaled-down Max view turns no faster than the panel.
        const dx = S.lock ? e.mx * (POOL_LOCK_GAIN[userPreferences.poolLockSpeed] || POOL_LOCK_GAIN.medium) : S.lastX === null ? 0 : e.clientX - S.lastX;
        S.lastX = e.clientX;
        if (S.phase !== 'aim' || !poolCanAct()) return;
        // 3D, the Eye view (and any view, locked) turn with the mouse; 2D points at the target, or with Shift turns finely from there.
        const g = poolRules().aimMouse;
        // Zoomed (Z), the turn slows by the lens's magnification, as a scope does.
        if (S.lock || userPreferences.poolCamera !== '2d' || poolEyeLive()) S.aim -= poolAimSign() * dx * g[e.shiftKey ? 0 : 1] * POOL_DEG / pcZoomNow(S.director);
        else if (e.shiftKey) S.aim -= dx * g[0] * POOL_DEG;
        else {
            const p = poolView().unproject(sx, sy, S.cfg.ballR), c = poolCueBall();
            if (p && Math.hypot(p[0] - c.x, p[1] - c.y) > 2) S.aim = Math.atan2(p[1] - c.y, p[0] - c.x);
        }
    }
    function poolOnUp() {
        const S = poolS;
        if (!S.drag) return;
        const d = S.drag; S.drag = null;
        if (d.kind === 'place') {
            const c = poolCueBall();
            if (!poolRules().canPlace(S.world, c.x, c.y, S.frame.ballInHand)) {
                S.placed = true; S.phase = 'aim'; poolAimAtNearest(); poolSfx('place', 1, poolCueBall());
                // The foul toast has no timer; left up, it would hide the spin control, hint and
                // call card for the whole shot (against the CPU no hand-off clears it).
                if (S.toast && S.toast.kind === 'foul') S.toast = null;
            }
            return;
        }
        if (S.power <= 0) { S.power = 0; return; }
        S.phase = 'strike'; S.strikeT = 0;
    }
    function poolOnCancel() { if (poolS.drag && poolS.drag.kind === 'power') { poolS.drag = null; poolS.power = 0; } else poolOnUp(); }
    function poolOnWindowDown(e) {
        if (e.target !== poolS.canvas) poolDisarm();
        // A press anywhere but the spin control or its picker closes the picker.
        const t = e.target;
        if (poolS.spinOpen && !(t && t.closest && t.closest('.ph-spinpop, .ph-spin'))) poolS.spinOpen = false;
    }
    function poolOnKey(e) {
        const S = poolS;
        if (!S.attached || typeof currentGame !== 'undefined' && currentGame !== 'pool') return;
        // The spin picker takes its own keys (arrows move the tip, Esc closes it).
        if (e.target && e.target.closest && e.target.closest('.ph-spinpop')) return;
        poolHawkKey(e);
        // ? opens or closes the controls; while open, only Esc gets past it.
        if (e.key === '?' && !e.ctrlKey && !e.altKey && !e.metaKey && !poolTyping(e)) { poolOn.help(); e.preventDefault(); return; }
        if (S.help) { if (e.key === 'Escape') { S.help = false; e.preventDefault(); e.stopImmediatePropagation(); } return; }
        // Esc closes the React tray (online), and nothing else sees it.
        if (e.key === 'Escape' && S.reactOpen) { S.reactOpen = false; e.preventDefault(); e.stopImmediatePropagation(); return; }
        // Esc closes the Game mode sheet first, and nothing else sees it.
        if (e.key === 'Escape' && S.sheet.open) { S.sheet.open = false; e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (S.cues) { if (e.key === 'Escape') { S.cues = false; e.preventDefault(); e.stopImmediatePropagation(); } return; }
        // Esc resumes from Pause, and backs out of the abandon question.
        if (e.key === 'Escape' && (S.tour.dialog === 'pause' || S.tour.dialog === 'abandon')) {
            poolTourOn[S.tour.dialog === 'pause' ? 'unpause' : 'keep'](); e.preventDefault(); e.stopImmediatePropagation(); return;
        }
        // Esc folds snooker's open colour selector.
        if (e.key === 'Escape' && S.chipsOpen) { S.chipsOpen = false; e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (e.key === 'Escape' && S.drag && S.drag.kind === 'power') {
            // Cancel the stroke, and nothing else: not the Max modal, not a reset.
            S.drag = null; S.power = 0;
            e.preventDefault(); e.stopImmediatePropagation();
            return;
        }
        // C flips the camera between 2D and 3D; L locks the mouse to the table, or lets it go.
        if ((e.code === 'KeyC' || e.code === 'KeyL') && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && !poolTyping(e)) {
            if (e.code === 'KeyC') poolOn.camera(userPreferences.poolCamera === '2d' ? '3d' : '2d'); else poolLockSet(!S.lock);
            e.preventDefault(); return;
        }
        // V steps the 3D view up its stops (Cue → Stand → High), then back to Cue.
        if (e.code === 'KeyV' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && !poolTyping(e) && userPreferences.poolCamera !== '2d') {
            const l = poolLean(), next = PH_LEAN_STOPS.find(v => v > l + 0.5);
            poolOn.lean(next === undefined ? PH_LEAN_STOPS[0] : next);
            e.preventDefault(); return;
        }
        // X: the Eye view, behind the target ball (spends a peek).
        if (e.code === 'KeyX' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && !poolTyping(e)) {
            poolEyeToggle(); e.preventDefault(); return;
        }
        // Z held: zoom in on the target (a long lens; the camera decides where it applies).
        if (e.code === 'KeyZ' && !e.ctrlKey && !e.altKey && !e.metaKey && !poolTyping(e)) {
            S.zoom = true; e.preventDefault(); return;
        }
        if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && S.phase === 'aim' && poolCanAct() && (S.armed || poolMaximized)) {
            if (poolTyping(e)) return;
            e.preventDefault();
            // A tap is one fine step; holding turns on in poolAimHoldTick, so the OS's key
            // repeat is ignored.
            const dir = e.key === 'ArrowLeft' ? 1 : -1;
            if (e.repeat || (S.aimHold && S.aimHold.dir === dir)) return;
            S.aim += poolAimSign() * dir * poolRules().aimKey * POOL_DEG;
            S.aimHold = { dir, key: e.key, t: 0 };
        }
    }
    // The wheel leans the 3D view in Max or locked; over the compact table the portal still scrolls.
    function poolOnWheel(e) {
        if (userPreferences.poolCamera === '2d' || !(poolMaximized || poolS.lock) || !e.deltaY) return;
        e.preventDefault();
        poolOn.lean(Math.max(0, Math.min(100, Math.round(poolLean() - Math.sign(e.deltaY) * 5))));
    }
    // A middle press over the table starts no autoscroll (it fought the wheel lean).
    function poolOnMiddle(e) { if (e.button === 1) e.preventDefault(); }
    function poolOnKeyUp(e) {
        if (poolS.aimHold && e.key === poolS.aimHold.key) poolS.aimHold = null;
        if (e.code === 'KeyZ') poolS.zoom = false;
    }
    // A held ←/→: after a beat, the aim turns at a rate that eases up from a crawl to a sweep,
    // in aim steps a second (pool's step 0.05°: 1°/s to 30°/s; snooker's a quarter of that).
    const POOL_HOLD_DELAY = 260, POOL_HOLD_RAMP = 1500, POOL_HOLD_RATE = [20, 600];
    function poolAimHoldTick(dt) {
        const S = poolS, h = S.aimHold;
        if (!h) return;
        if (S.phase !== 'aim' || !poolCanAct()) { S.aimHold = null; return; }
        const t0 = h.t;
        h.t += dt;
        const from = Math.max(t0, POOL_HOLD_DELAY), to = h.t;
        if (to <= from) return;
        // The rate at the middle of this slice: quadratic ease from the slowest to the fastest.
        const k = Math.min(1, ((from + to) / 2 - POOL_HOLD_DELAY) / POOL_HOLD_RAMP);
        const rate = POOL_HOLD_RATE[0] + (POOL_HOLD_RATE[1] - POOL_HOLD_RATE[0]) * k * k;
        S.aim += poolAimSign() * h.dir * rate * (to - from) / 1000 * poolRules().aimKey * POOL_DEG;
    }
    // In the Eye view the input turns the target ball's line, not the cue: the line swings the other
    // way and k times as far (k = dφ/dθ of the cut, 10–30 near the edge), so the cue turns −1/k.
    const poolAimSign = () => (poolEyeLive() ? -1 / poolEyeTurn() : 1);
    function poolEyeTurn() {
        const S = poolS, b = S.world.balls.find(x => x.id === S.guide.hit), c = poolCueBall(), D = 2 * S.cfg.ballR;
        if (!b) return 1;
        const dx = b.x - c.x, dy = b.y - c.y, L = Math.hypot(dx, dy), th = S.aim - Math.atan2(dy, dx);
        const s = Math.max(-1, Math.min(1, L * Math.sin(th) / D));
        return Math.max(1, L * Math.cos(th) / (D * Math.max(0.1, Math.sqrt(1 - s * s))));
    }

    // ── HUD wiring ────────────────────────────────────────────────────
    const poolOn = {
        camera: m => { userPreferences.poolCamera = m === '2d' ? '2d' : '3d'; savePreferences(); },
        lean: v => {
            userPreferences.poolLean = v;
            // The slider fires on every step; save once it settles.
            clearTimeout(poolS.leanSave);
            poolS.leanSave = setTimeout(savePreferences, 400);
        },
        eye: () => poolEyeToggle(),
        // Spin: anywhere inside the miscue ring. The tip resets to the centre after every shot.
        tip: t => { if (poolCanAct()) poolS.tip = phClampTip(t.x, t.y); },
        tipStep: d => { if (poolCanAct()) poolS.tip = phClampTip(poolS.tip.x + d.x, poolS.tip.y + d.y); },
        spinToggle: () => { poolS.spinOpen = !poolS.spinOpen && poolCanAct(); },
        spinClose: () => { poolS.spinOpen = false; },
        // The cue collection, from the header's cue pill (Max: its own button) or a "New cue" notice.
        cues: () => { const S = poolS; S.cues = !S.cues; S.cueRec = null; S.cueView = null; S.cueJust = null; S.sheet.open = false; S.spinOpen = false; S.help = false; },
        cuesClose: () => { poolS.cues = false; },
        // Controls help, from the frames column's "?" or the ? key.
        help: () => { const S = poolS; S.help = !S.help; S.cues = false; S.sheet.open = false; S.spinOpen = false; S.chipsOpen = false; },
        helpClose: () => { poolS.help = false; },
        cueEquip: id => poolCueEquip(id),
        cueNewX: () => { poolNews.cue = null; poolS.cueView = null; },
        cueFilter: f => { poolS.cueFilter = f === 'owned' || f === 'locked' ? f : 'all'; poolS.cueView = null; },
        // The footer's mode button and the frame-over dialog's second button open the Game mode sheet.
        mode: () => { const S = poolS; S.sheet = { open: !S.sheet.open, mode: poolMode }; S.spinOpen = false; S.help = false; },
        sheetTab: m => { poolS.sheet.mode = m === 'pvp' || m === 'tour' || m === 'net' ? m : 'cpu'; },
        sheetClose: () => { poolS.sheet.open = false; },
        // The sheet's game row: 8-Ball, 9-Ball or Quick Fire, remembered, the sheet kept open for its mode and difficulty.
        sheetGame: g => {
            if (!POOL_GAMES[g] || g === 'snooker') return;
            poolSetVariant(g);
            if (poolS.game === g) { userPreferences.poolVariant = g; savePreferences(); }
            poolS.sheet.open = true; poolS.sheet.mode = poolMode;
        },
        // Quick Fire's START: a fresh run behind the PLAY card.
        startQuick: () => { poolS.sheet.open = false; poolNewFrame(1); },
        // A difficulty: remembered (the same setting as ⚙️), in force now if nothing has
        // been hit yet, else from the next frame. From 2 Players it switches to Vs CPU.
        difficulty: d => {
            const S = poolS, R = poolRules();
            userPreferences[R.diffPref] = R.cpu.tiers[d] ? d : 'adaptive';
            savePreferences();
            if (poolMode !== 'cpu') { poolSetMode('cpu'); S.sheet.open = false; return; }
            if (poolFrameFresh()) { poolLockTier(); S.sheet.open = false; }
        },
        startPvp: () => { poolSetMode('pvp'); poolS.sheet.open = false; },
        // The match rules on the 2 Players and Online tabs. Calls start with the next frame;
        // guidelines change at once in 2 Players. A challenge sends them with it.
        matchRule: k => {
            if (k !== 'call' && k !== 'guides') return;
            const r = poolPrefRules();
            r[k] = !r[k];
            userPreferences.poolMatchCall = r.call; userPreferences.poolMatchGuides = r.guides;
            savePreferences();
            if (poolMode === 'pvp') poolS.guideMode = r.guides ? 'full' : 'off';
        },
        // A 2 Players name, as it is typed: the cards follow at once; saved once it settles.
        pvpName: d => {
            const key = d && POOL_PVP_NAME_PREFS[d.seat];
            if (!key) return;
            userPreferences[key] = String(d.value === undefined || d.value === null ? '' : d.value).slice(0, 16);
            clearTimeout(poolS.nameSave);
            poolS.nameSave = setTimeout(savePreferences, 400);
        },
        // The sheet's Tournament tab, and the tournament footer.
        tourGo: () => {
            const T = poolS.tour;
            poolS.sheet.open = false;
            if (poolMode === 'net') poolNetQuit();
            if (T.t && T.t.current) { poolTourResume(); return; }
            if (T.t) { T.screen = 'bracket'; T.tab = poolTourTab(); } else { T.setup = poolTourSetupFresh(); T.screen = 'setup'; }
            poolTourBump();
        },
        tourCabinet: () => { const T = poolS.tour; poolS.sheet.open = false; T.cabBack = null; T.screen = 'cabinet'; poolTourBump(); },
        tourAbandon: () => { const T = poolS.tour; poolS.sheet.open = false; if (!T.t) return; T.dlgBack = null; T.dialog = 'abandon'; poolTourBump(); },
        tourBracket: () => { const T = poolS.tour; if (!T.t) return; poolS.spinOpen = false; T.screen = 'bracket'; T.tab = poolTourTab(); poolTourBump(); },
        tourPause: () => { const T = poolS.tour; if (!T.t) return; poolS.spinOpen = false; poolS.drag = null; poolS.power = 0; T.dialog = 'pause'; poolTourBump(); },
        reset: () => { if (poolMode !== 'net') resetPoolGame(); },
        max: () => togglePoolMaximize(),
        call: i => { if (poolCanAct()) poolS.called = i; },
        // While a choice after a foul is pending, its toast and the fouled card's tag stay.
        ready: () => {
            const S = poolS;
            S.handoff = 0;
            if (!(S.frame && S.frame.pending)) { S.toast = null; S.fouled = 0; }
            S.clockLeft = poolTurnClock() || POOL_CLOCK_S;
        },
        // Snooker: a colour chip, or the "?" (-1), before the stroke.
        nominate: id => {
            const S = poolS;
            if (!poolCanAct() || S.phase !== 'aim' || S.drag) return;
            const st = poolRules().status(S.frame, S.world);
            if (!st.on) return;
            // The folded "?" opens the selector; the open one goes back to following the aim.
            if (id === -1) { if (S.chipsOpen) { S.nomPin = -1; S.chipsOpen = false; poolAutoNom(); } else S.chipsOpen = true; return; }
            if (st.on.nominable.indexOf(id) < 0) return;
            // The folded chip opens the selector; the colour picked again closes it.
            if (id === S.nom && (!S.chipsOpen || id === S.nomPin)) { S.chipsOpen = !S.chipsOpen; return; }
            S.nomPin = id; S.nom = id; S.chipsOpen = false; poolAimAtNearest(); poolAutoNom();
        },
        choose: id => {
            const S = poolS;
            if (S.phase !== 'choice' || S.handoff || poolCpuTurn() || poolRemoteTurn() || poolTourBlocked()) return;
            if (poolMode === 'net') poolNetMove({ k: 'choice', n: S.netFrameNo, id });
            poolChoose(id, false);
        },
        // Concede: asked, then confirmed, only by the player at the table.
        concede: () => { const S = poolS; if (poolRules().concede && poolCanAct() && (S.phase === 'aim' || S.phase === 'bih')) { S.confirm = true; S.drag = null; S.power = 0; } },
        concedeNo: () => { poolS.confirm = false; },
        concedeYes: () => {
            const S = poolS, R = poolRules();
            if (!S.confirm || !R.concede) return;
            S.confirm = false;
            if (poolMode === 'net') poolNetMove({ k: 'concede', n: S.netFrameNo });
            poolAfterTurn(R.concede(S.frame, S.frame.turn));
        },
        // Pick the cue ball up again. The clock pauses in hand and resumes, so this buys no time.
        replace: () => { const S = poolS; if (S.phase === 'aim' && S.frame.ballInHand && poolCanAct() && !S.drag) { S.phase = 'bih'; S.placed = false; S.power = 0; } },
        // NEW FRAME is itself the start: that rack does not wait behind PLAY.
        primary: () => { if (poolMode === 'tour') poolTourNextFrame(); else if (poolMode === 'net') poolNetNextFrame(); else { poolS.startNow = true; poolNewFrame(3 - poolS.breaker); } },
        start: () => { poolS.awaitStart = null; poolS.clockLeft = poolTurnClock() || POOL_CLOCK_S; },
        secondary: () => { if (poolMode === 'tour') poolOn.tourBracket(); else if (poolMode === 'net') poolNetQuit(true); else poolS.sheet = { open: true, mode: poolMode }; },
        // Online (the sheet's tab and the invite over the table).
        netServer: v => { userPreferences.poolNetServer = String(v || '').trim().slice(0, 120); clearTimeout(poolS.nameSave); poolS.nameSave = setTimeout(savePreferences, 400); },
        netConnect: () => { userPreferences.poolNetAuto = true; savePreferences(); poolNetConnect(userPreferences.poolNetServer); },
        netJoin: addr => { userPreferences.poolNetServer = addr; poolOn.netConnect(); },
        netFind: () => poolNetFind(true),
        netTrust: () => poolNetTrust(),
        netDisconnect: () => { if (poolMode === 'net') poolNetQuit(); userPreferences.poolNetAuto = false; savePreferences(); poolNetDisconnect(); },
        netBestOf: n => { poolS.netBestOf = [1, 3, 5].indexOf(+n) >= 0 ? +n : 1; poolNetBump(); },
        netChallenge: id => poolNetChallenge(id, Object.assign({ game: poolS.game, bestOf: poolS.netBestOf, reds: poolRules().framesReds ? poolRules().framesReds() : 15 }, poolPrefRules())),
        netCancel: () => poolNetCancel(),
        netAccept: id => { poolS.sheet.open = false; poolNetAnswer(id, true); },
        netDecline: id => poolNetAnswer(id, false),
        netLeave: () => { poolS.sheet.open = false; poolNetQuit(true); },
        // Online reactions: the tray, and one sent (an emoji closes the tray; so does a message).
        react: () => { const S = poolS; if (poolMode !== 'net' || !S.netRoom || S.netRoom.closed) return; S.reactOpen = !S.reactOpen; S.spinOpen = false; S.sheet.open = false; },
        reactClose: () => { poolS.reactOpen = false; },
        reactSend: text => { if (poolNetSay(text)) poolS.reactOpen = false; },
    };

    function poolBuild(root) {
        const S = poolS;
        root.innerHTML = '';
        S.root = root;
        S.canvas = document.createElement('canvas');
        S.ctx = S.canvas.getContext('2d');
        S.hudC = phBuild(root, { layout: 'compact', on: poolOn, canvas: S.canvas });
        S.hud = S.hudC;
        // The GPU's canvas, under the marks': one for the page's life (browsers cap contexts).
        if (S.gl === null) S.gl = pglCreate(Object.assign(document.createElement('canvas'), { className: 'ph-gl' })) || false;
        // A driver reset: an idle table is drawn again, in 2D meanwhile.
        if (S.gl && !S.glHooked) { S.glHooked = true; ['webglcontextlost', 'webglcontextrestored'].forEach(t => S.gl.canvas.addEventListener(t, () => { S.drawKey = ''; })); }
        poolSeatGl();
        S.W = S.H = 0;
    }

    const poolSeatGl = () => { if (poolS.gl) poolS.canvas.before(poolS.gl.canvas); };

    // ── Lifecycle ─────────────────────────────────────────────────────
    function initPoolGame(kept) {
        const root = document.getElementById('pool-root');
        if (!root) return;
        const S = poolS;
        poolGamesWon = loadPoolHighScore();
        loadPoolWinsByMode();   // seeds the per-mode split on first run
        poolRecord = loadPoolRecord();
        if (!S.cfg) poolUseGame(userPreferences.poolVariant);
        poolS.cpuRec = poolLoadCpuRecord();
        // A reload keeps a Quick Fire run's clock as it stood.
        if (!S.onHide) window.addEventListener('pagehide', S.onHide = () => { if (S.attached) poolSaveFrame(); });
        if (!S.hudC || !root.contains(S.hudC.el)) poolBuild(root);
        // A frame in progress survives switching games, and a reload.
        if (!S.world && kept) poolTakeUp(kept);
        else if (!S.world && !poolRestoreTable(poolLoadSaved())) poolNewFrame(1);
        // Once per page: a tournament saved last time is offered back.
        if (!S.tour.checked) {
            S.tour.checked = true;
            const t = poolTourLoad();
            if (t) { S.tour.t = t; S.tour.dialog = 'resume'; poolTourBump(); }
        }
        poolAttach();
        poolSyncChrome();
        // Online: the engine's hooks, and the server you used last time.
        Object.assign(poolNet.on, { start: poolNetStart, closed: poolNetClosed });
        // A match that began (or came back) while this file was not there: its moves so far wait in the inbox.
        if (poolNet.room && !S.netRoom) poolNetStart(poolNet.room, false);
        if (userPreferences.poolNetAuto && userPreferences.poolNetServer && poolNet.state === 'off' && !poolNet.wanted) poolNetConnect(userPreferences.poolNetServer);
    }

    function poolAttach() {
        const S = poolS;
        if (S.attached) return;
        S.attached = true;
        S.dpr = Math.min(window.devicePixelRatio || 1, 2);
        const c = S.canvas;
        c.addEventListener('pointerenter', poolOnEnter);
        c.addEventListener('pointerdown', poolOnDown);
        c.addEventListener('pointerup', poolOnUp);
        c.addEventListener('pointercancel', poolOnCancel);
        c.addEventListener('wheel', poolOnWheel, { passive: false });
        c.addEventListener('mousedown', poolOnMiddle);
        window.addEventListener('pointermove', poolOnMove);
        window.addEventListener('pointerdown', poolOnWindowDown, true);
        window.addEventListener('keydown', poolOnKey, true);
        window.addEventListener('keyup', poolOnKeyUp, true);
        window.addEventListener('blur', poolDisarm);
        document.documentElement.addEventListener('pointerleave', poolDisarm);
        document.addEventListener('pointerlockchange', poolOnLockChange);
        document.addEventListener('pointerlockerror', poolOnLockError);
        if (window.matchMedia) {
            S.scheme = window.matchMedia('(prefers-color-scheme: dark)');
            if (S.scheme.addEventListener) S.scheme.addEventListener('change', poolOnThemeChange);
        }
        S.running = true; S.lastMs = 0; S.sinceDraw = Infinity; S.drawKey = '';
        S.raf = requestAnimationFrame(poolLoop);
    }

    function poolDetach() {
        const S = poolS;
        poolTourSnapshot();
        poolSaveFrame();
        if (poolMaximized) togglePoolMaximize();
        S.running = false;
        if (S.raf) { cancelAnimationFrame(S.raf); S.raf = null; }
        if (!S.attached) return;
        S.attached = false; S.hearIn = 0; sndScene('');
        // Another game is up: hand back the GPU's frame buffers (the next draw sizes them again).
        if (S.gl) S.gl.canvas.width = S.gl.canvas.height = 1;
        const c = S.canvas;
        c.removeEventListener('pointerenter', poolOnEnter);
        c.removeEventListener('pointerdown', poolOnDown);
        c.removeEventListener('pointerup', poolOnUp);
        c.removeEventListener('pointercancel', poolOnCancel);
        c.removeEventListener('wheel', poolOnWheel);
        c.removeEventListener('mousedown', poolOnMiddle);
        window.removeEventListener('pointermove', poolOnMove);
        window.removeEventListener('pointerdown', poolOnWindowDown, true);
        window.removeEventListener('keydown', poolOnKey, true);
        window.removeEventListener('keyup', poolOnKeyUp, true);
        window.removeEventListener('blur', poolDisarm);
        document.documentElement.removeEventListener('pointerleave', poolDisarm);
        poolLockSet(false); S.lock = null;
        document.removeEventListener('pointerlockchange', poolOnLockChange);
        document.removeEventListener('pointerlockerror', poolOnLockError);
        if (S.scheme && S.scheme.removeEventListener) S.scheme.removeEventListener('change', poolOnThemeChange);
        S.scheme = null;
        S.drag = null; S.power = S.phase === 'strike' ? S.power : 0;
        poolDisarm();
    }

    // ── Put away, and taken up again ──────────────────────────────────
    // Another game took the panel, so the widget drops this file. The frame, or the tournament's match, is saved as for a
    // reload; what a reload would forget goes to the next copy as plain data.
    const poolBusy = () => poolMode === 'net' && !!poolS.netRoom && !poolS.netRoom.closed;
    function poolDrop() {
        const S = poolS, T = S.tour;
        let kept = null;
        if (S.world) {
            if (poolMode === 'net') poolNetQuit();
            poolPlayOut(); poolTourSnapshot(); poolSaveFrame();
            // next: who breaks after a frame that is decided; play: nobody has pressed PLAY yet; ask: the saved tournament waits for an answer.
            kept = { mode: poolMode, next: S.phase === 'over' && poolMode !== 'tour' ? 3 - S.breaker : 0, frames: S.frames, play: S.awaitStart === 'play', p2Cue: S.p2Cue, cueShots: S.cueShots,
                family: S.family, ask: T.dialog === 'resume', setup: T.screen === 'setup' ? T.setup : null };
        }
        poolDetach();
        if (S.onHide) window.removeEventListener('pagehide', S.onHide);
        delete poolNet.on.start; delete poolNet.on.closed;
        const pill = document.getElementById('pool-cue-pill');
        if (pill) pill.remove();
        if (S.gl) pglShut(S.gl);
        sndShut();
        return kept && JSON.parse(JSON.stringify(kept));
    }
    function poolTakeUp(k) {
        const S = poolS, T = S.tour;
        S.family = k.family;
        if (k.next) { if (k.mode === 'pvp') poolMode = 'pvp'; poolNewFrame(k.next); S.frames = k.frames; }
        else if (poolRestoreTable(poolLoadSaved())) { S.cueShots = k.cueShots; if (k.play) S.awaitStart = 'play'; } else poolNewFrame(1);
        S.p2Cue = k.p2Cue;
        // The saved tournament is offered once a page: here its match just goes on.
        T.checked = true; T.t = poolTourLoad();
        if (T.t && k.ask) T.dialog = 'resume'; else if (T.t && k.mode === 'tour') poolTourResume();
        if (k.setup) { T.setup = k.setup; T.screen = 'setup'; }
        poolTourBump();
    }

    // ── The two games ─────────────────────────────────────────────────
    // The header's switch picks the game. Each keeps its own frame: switching parks the one
    // on the table and brings the other back as it was left (or racks a fresh one).

    // The whole table at rest (balls, rules state, mode, tier, frames, clock); null mid-shot or decided.
    function poolSnapshotTable() {
        const S = poolS;
        if (!S.world || !S.frame || S.frame.over || S.phase === 'over' || S.phase === 'moving' || S.phase === 'strike') return null;
        return Object.assign(poolTableSnap(), { v: 1, game: S.game, mode: poolMode === 'pvp' ? 'pvp' : 'cpu', tier: poolCpuTier, frames: S.frames.slice() });
    }
    // What a quick frame and a tournament's match both save, and put back.
    function poolTableSnap() {
        const S = poolS;
        return {
            breaker: S.breaker, frame: JSON.parse(JSON.stringify(S.frame)),
            balls: S.world.balls.map(b => ({ id: b.id, x: b.x, y: b.y, q: b.q.slice(), state: b.state, pocket: b.pocket })),
            clockLeft: S.clockLeft, fouled: S.fouled, pots: { 1: S.pots[1].slice(), 2: S.pots[2].slice() }, peeks: { 1: S.peeks[1], 2: S.peeks[2] }, peekRun: { 1: S.peekRun[1], 2: S.peekRun[2] },
        };
    }
    function poolApplySnap(snap, world) {
        const S = poolS, R = poolRules();
        poolNewFrame(snap.breaker === 2 ? 2 : 1, undefined, true);
        S.world = world; S.frame = JSON.parse(JSON.stringify(snap.frame));
        S.fouled = snap.fouled === 1 || snap.fouled === 2 ? snap.fouled : 0;
        const potsOf = a => (Array.isArray(a) ? a.filter(id => Number.isInteger(id) && R.tracksPot(id)) : []);
        S.pots = { 1: potsOf(snap.pots && snap.pots[1]), 2: potsOf(snap.pots && snap.pots[2]) };
        const pk = n => (Number.isInteger(n) && n >= 0 && n <= 20 ? n : null);
        if (snap.peeks) [1, 2].forEach(s => { const n = pk(snap.peeks[s]); if (n !== null) S.peeks[s] = n; });
        if (snap.peekRun) [1, 2].forEach(s => { const n = pk(snap.peekRun[s]); if (n !== null) S.peekRun[s] = Math.min(n, POOL_PEEK_RUN - 1); });
    }
    // The clock it was left on, within today's limit: ⚙️ may have lowered it since.
    const poolSnapClock = snap => { const full = poolTurnClock() || POOL_CLOCK_S; return snap.clockLeft > 0 ? Math.min(snap.clockLeft, full) : full; };
    const poolDownSet = () => new Set(poolS.world.balls.filter(b => b.state === 'pocketed').map(b => b.id));
    // A world rebuilt from a snapshot's balls, or null if any of them is not a ball.
    function poolWorldFrom(snap) {
        const R = poolRules();
        try {
            if (!Array.isArray(snap.balls) || snap.balls.length !== R.ballCount(snap.frame)) return null;
            const world = R.world();
            world.balls = snap.balls.map(b => {
                if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) throw new Error('ball');
                const ball = ppMakeBall(b.id | 0, b.x, b.y);
                ball.state = b.state === 'pocketed' ? 'pocketed' : 'stationary';
                ball.pocket = b.pocket | 0;
                if (Array.isArray(b.q) && b.q.length === 4 && b.q.every(Number.isFinite)) ball.q = b.q.slice();
                return ball;
            });
            return world;
        } catch (_) { return null; }
    }
    // Puts a parked or saved quick frame back as it was left; false if not this game's or not a frame.
    function poolRestoreTable(snap) {
        const S = poolS, R = poolRules();
        if (!snap || snap.v !== 1 || snap.game !== S.game || !R.validFrame(snap.frame)) return false;
        if (poolMode !== 'tour') poolQuickRules();
        const world = poolWorldFrom(snap);
        if (!world) return false;
        if (poolMode !== 'tour') poolMode = snap.mode === 'pvp' ? 'pvp' : 'cpu';
        poolApplySnap(snap, world);
        if (Array.isArray(snap.frames) && snap.frames.length === 2 && snap.frames.every(n => Number.isInteger(n) && n >= 0)) S.frames = snap.frames.slice();
        // The tier stays the one the frame was locked to.
        if (poolMode === 'cpu' && R.cpu.tiers[snap.tier]) { poolCpuTier = snap.tier; poolRefreshScoreBtn(); }
        S.down = poolDownSet();
        if (S.frame.pending) S.phase = 'choice'; else poolStartTurn();
        S.clockLeft = poolSnapClock(snap);
        // In hot-seat, whoever is to act takes the seat.
        S.handoff = poolMode === 'pvp' ? S.frame.turn : 0;
        S.awaitStart = poolMode === 'cpu' && !!S.hudC ? 'resume' : null;
        S.drawKey = '';
        return true;
    }
    // A quick frame survives a reload, under its game's key: written at every shot boundary,
    // removed once the frame is decided (before the award).
    function poolSaveFrame() {
        const key = poolRules().keys.frame;
        // An online frame comes back from the server's log instead.
        if (!key || poolMode === 'tour' || poolMode === 'net') return;
        const snap = poolSnapshotTable();
        if (snap) poolStoreWrite(key, snap);
    }
    function poolLoadSaved() {
        const key = poolRules().keys.frame;
        if (!key) return null;
        try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { return null; }
    }
    function poolClearSaved() {
        const key = poolRules().keys.frame;
        if (key) { try { localStorage.removeItem(key); } catch (_) {} }
    }
    // The header follows the game: the title, the switcher's tooltip, and which wins button shows.
    function poolSyncChrome() {
        const R = poolRules();
        if (typeof currentGame === 'undefined' || currentGame === 'pool') {
            const t = document.getElementById('game-title');
            if (t) poolRenderTitle(t);
        }
        const sw = document.getElementById('game-switch-pool');
        if (sw) sw.title = R.title;
        // The cue pill, before the wins buttons: the equipped cue; it opens the collection.
        const sb = document.getElementById('pool-scoreboard');
        if (sb) {
            let b = document.getElementById('pool-cue-pill');
            if (!b) {
                b = Object.assign(document.createElement('button'), { type: 'button', id: 'pool-cue-pill', className: 'snake-score pool-cue-pill' });
                b.setAttribute('aria-haspopup', 'dialog');
                b.addEventListener('click', () => poolOn.cues());
                sb.insertBefore(b, sb.firstChild);
            }
            poolS.pill = '';
            poolCuePill();
        }
        Object.keys(POOL_GAMES).forEach(g => { const b = document.getElementById(POOL_GAMES[g].lb + '-lb-btn'); if (b) b.style.display = g === poolS.game ? '' : 'none'; });
        poolRefreshScoreBtn();
    }
    // The panel header: a switch between the two games (the one on the table lit), then its
    // name. The host's other games write plain text here, which drops the switch.
    function poolRenderTitle(el) {
        const S = poolS, snk = S.game === 'snooker', next = POOL_GAMES[snk ? S.family || 'pool' : 'snooker'].title;
        el.innerHTML = '<button type="button" class="pool-cue-switch" data-game="' + S.game + '" aria-label="Switch to ' + next + '" title="Switch to ' + next + '">' +
            ['pool', 'snooker'].map(g => '<span class="pool-cue-opt' + ((g === 'snooker') === snk ? ' is-on' : '') + '">' + (typeof attIcon === 'function' ? attIcon(POOL_GAMES[g].icon) : '') + '</span>').join('') +
            '</button><span class="pool-cue-name">' + poolRules().title + '</span>';
        el.firstChild.addEventListener('click', poolToggleVariant);
    }
    // The header's switch: the other game, remembered for next time.
    function poolToggleVariant() {
        // The 🎱 side is whichever of 8-Ball, 9-Ball or Quick Fire was last on the table.
        if (poolS.game !== 'snooker') poolS.family = poolS.game;
        userPreferences.poolVariant = poolS.game === 'snooker' ? poolS.family || 'pool' : 'snooker';
        savePreferences();
        poolSetVariant(userPreferences.poolVariant);
    }
    // A shot in flight is run to rest and judged; one not struck yet is taken back.
    function poolPlayOut() {
        const S = poolS;
        if (S.world && S.phase === 'strike') { S.phase = 'aim'; S.power = 0; S.shot = null; }
        if (!S.world || S.phase !== 'moving') return;
        ppSimulate(S.world, 60);
        // Quick Fire: balls that drop in the fast-forward still score.
        if (poolRules().solo) S.world.balls.forEach(b => { if (b.id && b.state === 'pocketed' && !S.down.has(b.id)) { S.down.add(b.id); poolRules().drop(S.frame, b.id); } });
        poolSettle();
    }
    // The cue game. Works with the panel closed too. A shot in flight is played out first;
    // a tournament match is saved as it stands (it resumes from the sheet).
    function poolSetVariant(game) {
        const S = poolS;
        if (!POOL_GAMES[game]) game = 'pool';
        if (game === S.game && S.cfg) { poolSyncChrome(); return; }
        // An online match keeps its game: the header's switch waits until you leave.
        if (poolMode === 'net' && S.netRoom && !S.netRoom.closed) { poolSyncChrome(); return; }
        if (poolMaximized) togglePoolMaximize();
        poolPlayOut();
        if (poolMode === 'tour') {
            const T = S.tour;
            poolTourSnapshot();
            poolMode = T.prevMode === 'pvp' ? 'pvp' : 'cpu';
            T.matchId = null; T.pending = 0; T.screen = null; T.dialog = null;
            S.parked[S.game] = null;
        } else if (S.world) {
            S.parked[S.game] = poolSnapshotTable();
            poolSaveFrame();
        }
        if (POOL_GAMES[game].solo) poolMode = 'cpu';
        poolUseGame(game);
        S.sheet.open = false; S.spinOpen = false; S.drag = null; S.power = 0; S.toast = null; S.handoff = 0;
        const snap = S.parked[game] || poolLoadSaved();
        S.parked[game] = null;
        S.world = null;
        if (S.hudC || S.frame) { S.frames = [0, 0]; if (!poolRestoreTable(snap)) poolNewFrame(1); }
        // This game's saved tournament, once per page, as the panel offers pool's.
        if (S.hudC && !S.tour.checked) {
            S.tour.checked = true;
            const t = poolTourLoad();
            if (t) { S.tour.t = t; S.tour.dialog = 'resume'; poolTourBump(); }
        }
        poolSyncChrome();
    }
    // ⚙️ settings: the CPU difficulty (now if nothing has been hit, else next frame), the shot
    // clock and the cloth (now), snooker's reds (a fresh rack, if nothing has been hit). Others are ignored.
    function poolOnPrefChange(pref) {
        const S = poolS, R = poolRules();
        if (!S.frame) return;
        if (pref === 'poolCue') { S.cueView = null; poolCueClock(); poolSyncChrome(); return; }
        if (pref === R.diffPref) { if (poolMode === 'cpu' && poolFrameFresh()) poolLockTier(); return; }
        // ⚙️ Cloth Speed, now: the next shot rolls on it (online keeps the game's own).
        if (pref === R.clothPref) { S.world.cfg.muRoll = poolClothMu(R); return; }
        // ⚙️ Shot Clock, now: the turn under way keeps what it has left, within the new limit
        // (from Off, it starts full). A tournament keeps its own.
        if (pref === R.clockPref) {
            if (poolMode === 'tour') return;
            const was = S.clockTotal;
            S.clockTotal = poolQuickClock();
            S.clockLeft = was && S.clockTotal ? Math.min(S.clockLeft, poolTurnClock()) : poolTurnClock() || POOL_CLOCK_S;
            return;
        }
        if (R.rackPref && pref === R.rackPref && poolMode !== 'tour' && poolFrameFresh()) poolNewFrame(S.breaker);
    }

    // ── Tournament ────────────────────────────────────────────────────
    // The bracket lives in poolS.tour.t; poolMode is 'tour' only while one of its matches is
    // on the table (tour.matchId). Screens and dialogs stop the clock and all input under them.
    const poolTourMatch = () => { const T = poolS.tour; return poolMode === 'tour' && T.t && T.matchId ? ptById(T.t, T.matchId) || null : null; };
    const poolTourBlocked = () => !!(poolS.tour.screen || poolS.tour.dialog || poolS.tour.pending);
    function poolTourBump() { poolS.tour.rev++; }
    // Seat 1 is the match's upper line (a), seat 2 the lower (b).
    const poolTourBreakerSeat = m => (ptBreaker(poolS.tour.t, m, m.frames.length) === m.a ? 1 : 2);
    // The round the bracket opens on: the match in progress, else the next one, else the final.
    function poolTourTab() {
        const t = poolS.tour.t, m = (t.current && ptById(t, t.current)) || ptNext(t);
        return m ? m.round : t.rounds - 1;
    }

    // A finished tournament is not kept: it is in the cabinet, and there is nothing to resume.
    function poolTourSave() {
        const t = poolS.tour.t;
        try {
            const key = poolRules().keys.tour;
            if (t && ptChampion(t) === null) localStorage.setItem(key, JSON.stringify(t));
            else localStorage.removeItem(key);
        } catch (_) {}
    }
    // The saved tournament, or null. A corrupt or outdated one is dropped behind a toast, never half-loaded.
    function poolTourLoad() {
        let raw = null;
        const key = poolRules().keys.tour;
        try { raw = localStorage.getItem(key); } catch (_) { return null; }
        if (!raw) return null;
        let t = null;
        try { t = ptValidate(JSON.parse(raw), poolS.game); } catch (_) { t = null; }
        if (t && t.current) {
            const m = ptById(t, t.current);
            if (!m || m.status === 'done' || m.status === 'bye' || m.a === null || m.b === null) t.current = null;
        }
        if (t && ptChampion(t) === null) return t;
        try { localStorage.removeItem(key); } catch (_) {}
        if (!t) poolShowToast({ kind: 'notice', title: "Couldn't resume the tournament", sub: 'The saved bracket was damaged or out of date' });
        return null;
    }
    function poolCabinet() {
        const T = poolS.tour;
        if (!T.cab) {
            let c = null;
            try { c = JSON.parse(localStorage.getItem(poolRules().keys.cab) || 'null'); } catch (_) {}
            T.cab = c && c.v === 1 && c.titles && typeof c.titles === 'object' && Array.isArray(c.recent) ? c : ptCabinetEmpty();
        }
        return T.cab;
    }

    // The table after a shot: the balls, the rules state and the clock. Written only when
    // nothing is moving; restored only into the same frame of the same match.
    function poolTourSnapshot() {
        const S = poolS, T = S.tour, m = poolTourMatch();
        if (!m || !T.t.current || !S.world || S.phase === 'moving' || S.phase === 'strike' || S.phase === 'over' || S.frame.over) return;
        T.t.snapshot = Object.assign(poolTableSnap(), { match: m.id, frames: m.frames.length });
        poolTourSave();
    }
    function poolTourRestore(snap, m) {
        const S = poolS, R = poolRules();
        if (!snap || snap.match !== m.id || snap.frames !== m.frames.length || !Array.isArray(snap.balls) || !R.validFrame(snap.frame)) return false;
        const world = poolWorldFrom(snap);
        if (!world) return false;
        poolApplySnap(snap, world);
        S.clockLeft = poolSnapClock(snap);
        if (poolCueBall().state === 'pocketed') { const home = R.cueHome(S.world); R.placeCue(S.world, home[0], home[1]); }
        S.down = poolDownSet();
        if (S.frame.pending) S.phase = 'choice';
        else if (S.frame.ballInHand) { S.phase = 'bih'; S.placed = false; } else { S.phase = 'aim'; poolAimAtNearest(); }
        S.drawKey = '';
        return true;
    }

    // The table follows the tournament's settings while one of its matches is on.
    function poolTourApply() {
        const S = poolS, set = S.tour.t.settings;
        S.guideMode = set.guide === 'short' || set.guide === 'off' ? set.guide : 'full';
        S.callEvery = set.call === 'every';
        S.callMode = set.call === 'colours' || set.call === 'all' ? set.call : 'off';
        S.clockTotal = poolTourClock();
    }
    const poolTourClock = () => { const c = poolS.tour.t.settings.clock; return c === 45 || c === 60 ? c : c === 0 ? 0 : POOL_CLOCK_S; };
    // Puts a match on the table: from the start, or from its snapshot.
    function poolTourSeat(m, fromSnapshot) {
        const S = poolS, T = S.tour;
        if (poolMode !== 'tour') T.prevMode = poolMode;
        poolMode = 'tour';
        T.matchId = m.id; T.t.current = m.id;
        poolTourApply();
        S.frames = ptScore(m); S.sheet.open = false; S.spinOpen = false;
        if (!(fromSnapshot && poolTourRestore(T.t.snapshot, m))) poolNewFrame(poolTourBreakerSeat(m));
        poolTourSave();
    }
    // Back to quick matches (the mode before, or the one asked for). The tournament stays saved.
    function poolLeaveTour(mode) {
        const S = poolS, T = S.tour;
        poolTourSnapshot();
        poolMode = mode === 'pvp' || mode === 'cpu' ? mode : T.prevMode === 'pvp' ? 'pvp' : 'cpu';
        T.matchId = null; T.pending = 0;
        S.clockTotal = poolQuickClock();
        S.frames = [0, 0];
        poolNewFrame(1);
        poolRefreshScoreBtn();
    }
    function poolSetMode(mode) {
        if (poolMode === 'tour') poolLeaveTour(mode);
        else if (poolMode === 'net') { poolNetQuit(); if (mode === 'pvp') togglePoolMode(); }
        else if (poolMode !== mode) togglePoolMode();
    }
    // Resume: the match in progress as of its last shot, the shooter seated; with none, the bracket.
    function poolTourResume() {
        const S = poolS, T = S.tour, t = T.t;
        T.dialog = null; T.screen = null; poolTourBump();
        const m = t && t.current && ptById(t, t.current);
        if (!m) { if (t) { T.screen = 'bracket'; T.tab = poolTourTab(); } return; }
        if (poolTourMatch() === m) return;
        poolTourSeat(m, true);
        S.handoff = S.frame.turn;
    }

    // From poolEndFrame: the frame (with snooker's points and breaks) goes into the bracket.
    function poolTourFrameOver(seat, v) {
        const S = poolS, T = S.tour, m = poolTourMatch(), R = poolRules();
        if (!m || (seat !== 1 && seat !== 2)) return;
        const r = ptRecordFrame(T.t, m.id, seat === 1 ? m.a : m.b, R.tourFrame && v && v.next ? R.tourFrame(v) : null);
        T.t = r.t;
        S.frames = ptScore(ptById(T.t, m.id));
        if (r.matchOver) {
            T.t.current = null;
            // Match XP for the YOU seat only, once per match. Other names' matches, byes and
            // titles pay nothing (the bracket is farmable).
            const mm = ptById(T.t, m.id), mine = [mm.a, mm.b].find(s => T.t.slots[s] && T.t.slots[s].you);
            if (mine !== undefined) {
                const won = mm.winner === mine;
                awardGameXP(poolRules().xpType, { won, vsCPU: false, tour: true, round: ptRoundName(T.t.rounds, mm.round), xp: won ? POOL_TOUR_WIN_XP : POOL_LOSS_XP });
            }
            if (ptChampion(T.t) !== null) {
                T.cab = ptCabinetAdd(poolCabinet(), T.t);
                try { localStorage.setItem(poolRules().keys.cab, JSON.stringify(T.cab)); } catch (_) {}
            }
        }
        poolTourSave();
        poolTourBump();
    }
    // The frame-over dialog mid-match; a won match goes to its result screen once the last ball drops.
    function poolTourResult(text) {
        const S = poolS, m = poolTourMatch();
        S.phase = 'over'; S.toast = null;
        if (!m) return;
        if (m.status === 'done') { S.result = null; S.tour.pending = POOL_RESULT_MS; return; }
        S.result = {
            win: true, title: text.title, reason: text.sub,
            recordLabel: 'MATCH · ' + ptRaceText(S.tour.t, m.raceTo).toUpperCase(), record: S.frames[0] + '–' + S.frames[1],
            delta: '+1 FRAME', note: '',
        };
    }
    function poolTourNextFrame() {
        const m = poolTourMatch();
        if (m && m.status !== 'done') poolNewFrame(poolTourBreakerSeat(m));
    }

    // Setup's draft: four players (the smallest full bracket), you in slot 1.
    function poolTourSetupFresh() {
        const names = Array.from({ length: PT_MAX }, () => '');
        names[0] = poolMe();
        return poolTourSetupRace(Object.assign({ n: 4, names, name: '', clock: 30, guide: 'full', shuffle: false, size: 0, race: [] }, poolRules().tourDefaults));
    }
    // The race-to columns follow the bracket size; a new size starts from its defaults.
    function poolTourSetupRace(d) {
        const size = ptSizeFor(d.n);
        if (d.size !== size) { d.size = size; d.race = ptRaceColumns(size).map(c => PT_RACE_DEFAULT[size][c.rounds[0]]); }
        return d;
    }
    function poolTourStart() {
        const T = poolS.tour, d = T.setup, cols = ptRaceColumns(d.size);
        const race = Array.from({ length: ptRoundsFor(d.size) }, (_, r) => d.race[cols.findIndex(c => c.rounds.indexOf(r) !== -1)]);
        T.t = ptCreate({ game: d.game, names: d.names.slice(0, d.n), you: 0, name: d.name, settings: { race, clock: d.clock, guide: d.guide, call: d.call, reds: d.reds, shuffle: d.shuffle } });
        T.t.current = null;
        T.setup = null;
        poolTourSave();
        T.screen = 'bracket'; T.tab = 0;
        poolTourBump();
    }

    // The screens' and dialogs' buttons (pool-tour-ui.js data-pu-act, and edits).
    const poolTourOn = {
        edit: (field, value) => {
            const d = poolS.tour.setup;
            if (!d) return;
            const v = String(value === undefined || value === null ? '' : value);
            if (field === 'tname') d.name = v.slice(0, 24);
            else if (field.indexOf('name:') === 0) d.names[+field.slice(5)] = v.slice(0, 16);
            else if (field.indexOf('race:') === 0) d.race[+field.slice(5)] = Math.max(1, Math.min(5, parseInt(v, 10) || 1));
            // No re-render: the field keeps its caret, and nothing else depends on it.
        },
        count: arg => { const d = poolS.tour.setup; if (!d) return; d.n = Math.max(PT_MIN, Math.min(PT_MAX, d.n + (+arg || 0))); poolTourSetupRace(d); poolTourBump(); },
        set: arg => {
            const d = poolS.tour.setup, i = String(arg).indexOf(':');
            if (!d || i < 0) return;
            const k = String(arg).slice(0, i), v = String(arg).slice(i + 1);
            if (k === 'clock') d.clock = v === '45' ? 45 : v === '60' && d.game === 'snooker' ? 60 : v === '0' ? 0 : 30;
            else if (k === 'reds') d.reds = [15, 10, 6].indexOf(+v) >= 0 ? +v : 15;
            else if (k === 'guide') d.guide = v === 'short' || v === 'off' ? v : 'full';
            else if (k === 'call') { const opts = (d.calls || [['8'], ['every']]).map(c => c[0]); d.call = opts.indexOf(v) >= 0 ? v : opts[0]; }
            poolTourBump();
        },
        shuffle: () => { const d = poolS.tour.setup; if (d) { d.shuffle = !d.shuffle; poolTourBump(); } },
        start: () => { if (poolS.tour.setup) poolTourStart(); },
        tab: arg => { poolS.tour.tab = Math.max(0, +arg || 0); poolTourBump(); },
        play: () => { const T = poolS.tour, n = T.t && ptNext(T.t); if (!n) return; T.introId = n.id; T.screen = 'intro'; poolTourBump(); },
        ready: () => {
            const T = poolS.tour, m = T.t && T.introId && ptById(T.t, T.introId);
            if (!m || m.status === 'done') return;
            T.screen = null; poolTourBump();
            poolTourSeat(m, false);
        },
        resume: () => poolTourResume(),
        resumeTour: () => poolTourResume(),
        bracket: () => { const T = poolS.tour; if (!T.t) return; T.screen = 'bracket'; T.tab = poolTourTab(); poolTourBump(); },
        champion: () => { const T = poolS.tour; if (T.t && ptChampion(T.t) !== null) { T.screen = 'champion'; poolSfx('champion'); poolTourBump(); } },
        // Leaving a screen: from the champion the tournament is let go; with no match in
        // progress, a tournament table goes back to quick matches.
        close: () => {
            const T = poolS.tour;
            if (T.screen === 'champion' || (T.t && ptChampion(T.t) !== null)) T.t = null;
            T.screen = null; T.setup = null; poolTourBump();
            if (poolMode === 'tour' && !(T.t && T.t.current)) poolLeaveTour();
        },
        new: () => {
            const T = poolS.tour;
            T.t = null; poolTourSave();
            if (poolMode === 'tour') poolLeaveTour();
            T.setup = poolTourSetupFresh(); T.screen = 'setup'; poolTourBump();
        },
        cabinet: () => { const T = poolS.tour; T.cabBack = T.screen; T.screen = 'cabinet'; poolTourBump(); },
        cabinetBack: () => { const T = poolS.tour; T.screen = T.cabBack || null; T.cabBack = null; poolTourBump(); },
        unpause: () => { poolS.tour.dialog = null; poolTourBump(); },
        // Pause → Leave for now: the match is saved as it stands, to be resumed later.
        leave: () => { const T = poolS.tour; T.dialog = null; poolTourBump(); poolLeaveTour(); },
        abandon: () => { const T = poolS.tour; T.dlgBack = T.dialog; T.dialog = 'abandon'; poolTourBump(); },
        keep: () => { const T = poolS.tour; T.dialog = T.dlgBack || null; T.dlgBack = null; poolTourBump(); },
        abandonYes: () => {
            const T = poolS.tour;
            T.t = null; T.dialog = null; T.dlgBack = null; T.screen = null; poolTourSave(); poolTourBump();
            if (poolMode === 'tour') poolLeaveTour();
        },
    };

    // The HUD's tournament header: "CITY OPEN" over "Semi-final · race to 2", FRAME n.
    function poolTourHead() {
        const S = poolS, m = poolTourMatch();
        if (!m) return null;
        const n = S.phase === 'over' ? m.frames.length : m.frames.length + 1;
        return { kicker: S.tour.t.name.toUpperCase(), title: ptRoundName(S.tour.t.rounds, m.round) + ' · ' + ptRaceText(S.tour.t, m.raceTo).toLowerCase(), frame: 'FRAME ' + Math.max(1, n) };
    }
    // The Game mode sheet's Tournament tab: resume the saved one, or set one up.
    function poolTourSheet() {
        const t = poolS.tour.t;
        if (!t) return { saved: false };
        const m = (t.current && ptById(t, t.current)) || ptNext(t);
        return { saved: true, name: t.name, where: m ? t.slots[m.a].name + ' vs ' + t.slots[m.b].name + ' · ' + ptRoundName(t.rounds, m.round) : '' };
    }
    // Renders the screen and dialog over whichever HUD is showing, only when either changed.
    function poolTourSync() {
        const S = poolS, T = S.tour, hud = S.hud, max = hud.layout === 'max';
        const pu = puMount(hud, poolTourOn);
        const miniW = (hud.miniW && hud.miniW.w === hud.el.clientWidth && hud.miniW.v) || (max ? 440 : Math.max(240, Math.min(388, (hud.el.clientWidth || 368) - 34)));
        const liveId = T.t && T.t.current;
        const needsT = T.screen && T.screen !== 'setup' && T.screen !== 'cabinet';
        const screen = T.screen && !(needsT && !T.t) && !(T.screen === 'setup' && !T.setup) ? T.screen : null;
        const dialog = T.dialog && T.t ? T.dialog : null;
        // Max: the full tree takes the HUD's width and what the 64 px header leaves of its height.
        const maxW = max ? hud.el.clientWidth || 1232 : 0, maxH = max ? Math.max(300, (hud.el.clientHeight || 752) - 80) : 0;
        const key = { screen: screen ? screen + '|' + T.rev + '|' + miniW + '|' + maxW + 'x' + maxH : '', dialog: dialog ? dialog + '|' + T.rev : '' };
        if (pu.key.screen === key.screen && pu.key.dialog === key.dialog) return;
        let html = '';
        if (screen === 'setup') html = puSetupHTML(T.setup);
        else if (screen === 'bracket') html = puBracketHTML({ t: T.t, tab: Math.min(T.tab, T.t.rounds - 1), liveId, layout: hud.layout, miniW, maxW, maxH });
        else if (screen === 'intro') html = puIntroHTML({ t: T.t, matchId: T.introId });
        else if (screen === 'result') html = puResultHTML({ t: T.t, matchId: T.matchId, miniW });
        else if (screen === 'champion') html = puChampionHTML({ t: T.t, layout: hud.layout, miniW });
        else if (screen === 'cabinet') html = puCabinetHTML({ cab: poolCabinet(), game: S.game });
        puSync(hud, poolTourOn, { screen: html, dialog: dialog ? puDialogHTML(dialog, { t: T.t, liveId }) : '', key });
        hud.el.classList.toggle('is-pu', !!screen);
        // The mini tree needs its box's real width (minus the scrollbar): measured after the
        // render, and drawn again once if it was off.
        const box = screen && pu.screen.querySelector('.pu-mini:not(.is-big)');
        if (box && box.clientWidth && Math.abs(box.clientWidth - miniW) > 0.5) { hud.miniW = { w: hud.el.clientWidth, v: box.clientWidth }; pu.key.screen = null; }
    }

    // ── Online (pool-net.js) ──────────────────────────────────────────
    // poolMode 'net' while a room is on the table. Both tabs rack frame n from the room's seed
    // and play every move through the same physics and rules, so they stay in step on inputs
    // alone; the shooter's table at rest follows each strike, and a tab that disagrees takes
    // it. Moves wait in poolNet.inbox until the table is still. Each tab files its own result.
    const poolNetSeedFor = n => (poolS.netRoom.seed + Math.imul(n, 2654435761)) >>> 0;
    // Seat 1 (the challenger) breaks the first frame, then the break alternates.
    function poolNetBeginFrame(n) {
        const S = poolS;
        S.netFrameNo = n; S.netStep = 0;
        poolNewFrame(n % 2 === 0 ? 1 : 2, poolNetSeedFor(n));
        S.handoff = 0;
        S.clockTotal = poolQuickClock();
        S.clockLeft = poolTurnClock() || POOL_CLOCK_S;
    }
    // The server put us in a room (a new one, or ours again after a reload: its log follows).
    function poolNetStart(room, again) {
        const S = poolS;
        if (again && S.netRoom && S.netRoom.id === room.id && !S.netRoom.closed) return;
        if (poolMode === 'tour') poolLeaveTour('cpu');
        // The quick frame on the table waits for us, as switching games parks it.
        if (poolMode !== 'net' && S.world) S.parked[S.game] = poolSnapshotTable();
        if (S.game !== room.game) { S.netRoom = null; poolMode = 'cpu'; poolSetVariant(room.game); }
        poolMode = 'net';
        S.netRoom = { id: room.id, seed: room.seed, game: room.game, bestOf: room.bestOf, seat: room.seat, names: room.names.slice(), reds: room.reds,
            rules: room.rules || { call: false, guides: true }, closed: false };
        S.frames = [0, 0]; S.result = null; S.sheet.open = false; S.cues = false; S.help = false; S.spinOpen = false; S.drag = null; S.power = 0; S.netResyncs = 0;
        poolNetBeginFrame(0);
        // Both tables say what the challenger set.
        poolShowToast({ kind: 'notice', title: 'Match rules', sub: phRulesText(room.game, S.netRoom.rules) });
        poolRefreshScoreBtn();
        poolSyncChrome();
    }
    // The room is over at the server: the other player left or never came back (a win by
    // forfeit if the frame was live), or ours ran out while we were away.
    function poolNetClosed(info) {
        const S = poolS, room = S.netRoom;
        if (poolMode !== 'net' || !room || room.closed) return;
        room.closed = true;
        const them = 3 - room.seat, name = poolNames()[them];
        const theyWent = info.by === them && (info.reason === 'left' || info.reason === 'timeout');
        const why = info.reason === 'left' ? name + ' left the match' : info.reason === 'timeout' && theyWent ? name + " didn't come back in time" : 'The match ended';
        if (theyWent && S.phase !== 'over' && S.frame && !S.frame.over) {
            // In flight: the shot is played out first, as switching games does.
            if (S.phase === 'strike') { S.phase = 'aim'; S.shot = null; }
            if (S.phase === 'moving') { ppSimulate(S.world, 60); S.phase = 'aim'; }
            S.frames[room.seat - 1]++; poolSfx('win');
            if (poolNetMarkAwarded(room.id, S.netFrameNo)) {
                const R = poolRules();
                R.fileNet(true);
                awardGameXP(R.xpType, { won: true, vsCPU: false, online: true, forfeit: true, opponent: name, tier: null, xp: R.frameXP({ won: true, vsCPU: false, frame: S.frame }) });
                poolRefreshScoreBtn();
            }
            const rec = poolRules().netRecord();
            S.result = { win: true, title: 'You win', reason: why, recordLabel: 'ONLINE · RECORD', record: rec.wins + 'W · ' + rec.losses + 'L', delta: '+1 WIN', note: 'Won by forfeit' };
            S.phase = 'over'; S.toast = null;
            return;
        }
        if (S.phase === 'over' && S.result) { S.result = Object.assign({}, S.result, { note: why }); return; }
        poolNetQuit();
        poolShowToast({ kind: 'notice', title: why, sub: 'Back to Vs CPU' });
    }
    // Out of the room, back to the quick frame we left (or a fresh one). A frame still live
    // is lost: leaving is conceding it.
    function poolNetQuit() {
        const S = poolS, room = S.netRoom;
        if (room && !room.closed && S.phase !== 'over' && S.frame && !S.frame.over && poolNetMarkAwarded(room.id, S.netFrameNo)) poolRules().fileNet(false);
        if (poolNet.room) poolNetLeave();
        S.netRoom = null; S.netFrameNo = 0; S.result = null; S.frames = [0, 0]; S.reactOpen = false;
        poolMode = 'cpu';
        const snap = S.parked[S.game];
        S.parked[S.game] = null;
        if (!poolRestoreTable(snap)) poolNewFrame(1);
        poolRefreshScoreBtn();
        poolSyncChrome();
    }

    // Every frame: the other tab's moves (once the table is still), and the live cue both ways.
    function poolNetTick(dt) {
        const S = poolS, N = poolNet;
        if (!S.netRoom || S.netRoom.closed) return;
        while (N.inbox.length && S.phase !== 'strike' && S.phase !== 'moving') poolNetPlay(N.inbox.shift());
        if (S.phase !== 'aim' && S.phase !== 'bih' && S.phase !== 'strike') return;
        if (!poolRemoteTurn()) {
            const c = poolCueBall(), bih = S.phase === 'bih';
            poolNetAim({ a: S.aim, p: S.power, tx: S.tip.x, ty: S.tip.y, cx: bih ? Math.round(c.x * 100) / 100 : null, cy: bih ? Math.round(c.y * 100) / 100 : null, q: poolSeatCueId(S.netRoom.seat), ph: S.phase });
            return;
        }
        const A = N.aim;
        if (!A || S.phase === 'strike') return;
        // Eased, so 10 updates a second still turn smoothly.
        let d = A.a - S.aim;
        d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
        S.aim += d * Math.min(1, dt / 80);
        S.power = Math.max(0, Math.min(100, A.p));
        const t = A.tip || {};
        if (Number.isFinite(t.x) && Number.isFinite(t.y)) S.tip = phClampTip(t.x, t.y);
        if (t.ph === 'bih' && S.frame.ballInHand && Number.isFinite(t.cx) && Number.isFinite(t.cy)) {
            // Only drawn: the strike carries where it was really placed.
            const c = poolCueBall();
            c.x = t.cx; c.y = t.cy; c.state = 'stationary';
            if (S.phase !== 'bih') { S.phase = 'bih'; S.placed = false; }
        } else if (t.ph === 'aim' && S.phase === 'bih') { S.phase = 'aim'; S.placed = true; }
    }
    const poolNetShotOk = s => !!s && ['angle', 'speed', 'tipX', 'tipY', 'cap', 'tipMax'].every(k => Number.isFinite(s[k]));
    // One move from the room's log. Replayed ones (after a reload) play to rest at once.
    function poolNetPlay(e) {
        const S = poolS, R = poolRules(), m = (e && e.m) || {};
        if (!S.netRoom) return;
        S.netReplay = !!e.replay;
        try {
            if (m.k === 'frame') {
                if (m.n > S.netFrameNo) { if (m.rematch) S.frames = [0, 0]; S.result = null; poolNetBeginFrame(m.n); }
                return;
            }
            // A move of a frame this table has already left behind.
            if (m.n !== S.netFrameNo) return;
            if (m.k === 'strike') {
                if ((S.phase !== 'aim' && S.phase !== 'bih') || !poolNetShotOk(m.shot)) return;
                if (Array.isArray(m.cue) && Number.isFinite(m.cue[0]) && Number.isFinite(m.cue[1])) R.placeCue(S.world, m.cue[0], m.cue[1]);
                S.called = Number.isInteger(m.called) ? m.called : -1;
                S.nom = Number.isInteger(m.nom) ? m.nom : -1;
                S.shot = { raw: m.shot }; S.aim = m.shot.angle;
                if (e.replay) {
                    poolStrikeNow();
                    for (let i = 0; i < 36000 && S.phase === 'moving'; i++) if (poolStepMoving()) break;
                } else { S.phase = 'strike'; S.strikeT = 0; }
            } else if (m.k === 'timeout') {
                if (S.phase !== 'aim' && S.phase !== 'bih') return;
                S.nom = Number.isInteger(m.nom) ? m.nom : -1;
                const v = R.timeout(S.frame, S.world);
                poolShowToast(R.text(v, poolNames())); poolSfx('foul');
                poolAfterTurn(v);
            } else if (m.k === 'concede') {
                if (R.concede && !S.frame.over && S.phase !== 'over') poolAfterTurn(R.concede(S.frame, S.frame.turn));
            } else if (m.k === 'choice') {
                if (S.phase === 'choice') poolChoose(m.id, true);
            } else if (m.k === 'settled') {
                // Only against the table after that same step: once a later one has been played
                // here (the next player was quicker than the message), it is out of date.
                if (m.s === S.netStep && m.h !== poolNetHash()) poolNetResync(m.snap);
            }
        } finally { S.netReplay = false; }
    }
    // The table at rest, as a short digest both tabs can compare.
    function poolNetHash() {
        const S = poolS, f = S.frame || {};
        const s = S.world.balls.map(b => b.id + (b.state === 'pocketed' ? 'p' : '') + Math.round(b.x * 1e3) + ',' + Math.round(b.y * 1e3)).join('|') +
            '#' + f.turn + (f.scores ? ':' + f.scores[1] + ',' + f.scores[2] : '') + (f.groups ? ':' + f.groups[1] : '') + ':' + !!f.over;
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        return (h >>> 0).toString(36);
    }
    // The shooter's table, where ours drifted from it.
    function poolNetResync(snap) {
        const S = poolS, R = poolRules();
        if (!snap || !snap.frame || snap.frame.over || !R.validFrame(snap.frame)) return;
        const world = poolWorldFrom(snap);
        if (!world) return;
        S.world = world; S.frame = JSON.parse(JSON.stringify(snap.frame));
        S.fouled = snap.fouled === 1 || snap.fouled === 2 ? snap.fouled : 0;
        if (snap.pots) S.pots = { 1: (snap.pots[1] || []).slice(), 2: (snap.pots[2] || []).slice() };
        S.down = poolDownSet();
        if (S.frame.pending) S.phase = 'choice'; else poolStartTurn();
        S.netResyncs++; S.drawKey = '';
    }
    // A frame is over: the count, our own record and XP (your break, from either seat).
    function poolNetFrameOver(w, v) {
        const S = poolS, R = poolRules(), room = S.netRoom;
        if (!room || (w !== 1 && w !== 2)) return;
        S.frames[w - 1]++;
        poolNetResult(S.netFrameNo, w);
        // Filed already: before a reload (its replay), or by a forfeit.
        if (!poolNetMarkAwarded(room.id, S.netFrameNo)) return;
        const won = w === room.seat, f = v.next || S.frame;
        const mine = room.seat === 2 && f && f.high ? Object.assign({}, f, { high: { 1: f.high[2], 2: f.high[1] } }) : f;
        R.fileNet(won);
        awardGameXP(R.xpType, Object.assign({ won, vsCPU: false, online: true, opponent: poolNames()[3 - room.seat], tier: null, xp: R.frameXP({ won, vsCPU: false, frame: mine }) }, R.xpPerf(mine)));
        poolRefreshScoreBtn();
    }
    const poolNetNeed = () => Math.ceil((poolS.netRoom ? poolS.netRoom.bestOf : 1) / 2);
    const poolNetMatchOver = () => Math.max(poolS.frames[0], poolS.frames[1]) >= poolNetNeed();
    function poolNetResultDialog(w, t, more) {
        const S = poolS, room = S.netRoom, won = !!room && w === room.seat, rec = poolRules().netRecord();
        const names = poolNames(), b = room ? room.bestOf : 1;
        let note = '';
        if (b > 1) note = poolNetMatchOver() ? (S.frames[(room.seat) - 1] >= poolNetNeed() ? 'You win the match ' : names[3 - room.seat] + ' wins the match ') + S.frames[0] + '–' + S.frames[1]
            : 'Best of ' + b + ' · ' + S.frames[0] + '–' + S.frames[1];
        S.result = { win: won, title: t.title, reason: more ? more.reason : t.sub, recordLabel: 'ONLINE · RECORD', record: rec.wins + 'W · ' + rec.losses + 'L', delta: won ? '+1 WIN' : '+1 LOSS', note };
        if (more) S.result.stats = [{ label: 'SCORE', value: more.score }, { label: 'HIGH BREAK', value: more.high }];
        S.phase = 'over'; S.toast = null;
    }
    const poolNetPrimaryLabel = () => (!poolS.netRoom || poolS.netRoom.closed ? 'BACK TO CPU' : poolNetMatchOver() ? 'REMATCH' : 'NEXT FRAME');
    // The frame-over dialog's button: the next frame (or a rematch) for both tabs; either may press it.
    function poolNetNextFrame() {
        const S = poolS;
        if (!S.netRoom || S.netRoom.closed) { poolNetQuit(); return; }
        const n = S.netFrameNo + 1, rematch = poolNetMatchOver();
        poolNetMove({ k: 'frame', n, rematch });
        if (rematch) S.frames = [0, 0];
        S.result = null;
        poolNetBeginFrame(n);
    }
    // The cards' second line: your online record, and the other player's state.
    function poolNetRecordText(seat) {
        const S = poolS, room = S.netRoom;
        if (!room) return '';
        if (seat === room.seat) { const r = poolRules().netRecord(); return 'You · ' + r.wins + 'W ' + r.losses + 'L'; }
        if (room.closed) return 'Left';
        if (poolNet.peer === 'away') { const s = Math.max(0, Math.ceil((poolNet.peerUntil - Date.now()) / 1000)); return 'Reconnecting ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
        return poolNet.state === 'open' ? 'Online' : 'Offline';
    }
    // The HUD's online parts: the sheet's tab and an invite over the table.
    function poolNetModel() {
        const N = poolNet, S = poolS;
        if (S.sheet.open && S.sheet.mode === 'net' && (N.state === 'off' || N.state === 'down')) poolNetFind();
        return {
            find: { text: poolNetFindText(N), busy: N.finding, servers: (N.servers || []).map(s => ({ addr: s.addr, name: s.name, state: s.state, text: poolNetServerText(s) })) },
            state: N.state, err: N.err, note: N.note, server: String(userPreferences.poolNetServer || ''),
            players: N.lobby.map(p => ({ id: p.id, name: p.name, busy: p.status === 'playing' })),
            invites: N.invites.map(i => ({ id: i.id, name: i.name, game: i.game, bestOf: i.bestOf, rules: i.rules })),
            outgoing: N.outgoing ? N.outgoing.name || 'them' : '',
            bestOf: S.netBestOf, game: S.game, rules: poolPrefRules(),
            inRoom: poolMode === 'net' && !!S.netRoom && !S.netRoom.closed,
            said: poolNetSaying(),
            rev: N.rev,
        };
    }

    // ── Theme ─────────────────────────────────────────────────────────
    // The Max view is body-level: give it the widget's theme classes and tokens (as the host
    // does for its PiP clone) so Cyberpunk resolves there.
    function poolSyncMaxTheme() {
        const f = poolS.maxFrame;
        if (!f) return;
        const widget = document.getElementById('total-time-summary');
        const cyber = !!(widget && widget.classList.contains('retro-theme'));
        f.classList.toggle('retro-theme', cyber);
        if (cyber) { applyCyberTokens(f); applyCyberShape(f); }
        else { clearCyberTokens(f); clearCyberShape(f); }
    }

    function poolOnThemeChange() {
        const S = poolS;
        if (!S.hudC) return;
        poolSyncMaxTheme();
        phThemeChanged(S.hudC); phThemeChanged(S.hudM);
        S.cache = {}; S.drawKey = '';
    }

    // ── Max ───────────────────────────────────────────────────────────
    // 1280 × 800 design pixels, scaled to fit the window; poolLocal() maps the pointer back.
    function poolFitMax() {
        const S = poolS;
        if (!S.maxFrame || !S.maxPanel) return;
        const k = Math.min(1, (window.innerWidth - 32) / POOL_MAX_W, (window.innerHeight - 32) / POOL_MAX_H);
        S.maxPanel.style.width = Math.round(POOL_MAX_W * k) + 'px';
        S.maxPanel.style.height = Math.round(POOL_MAX_H * k) + 'px';
        S.maxFrame.style.transform = 'scale(' + k + ')';
    }
    function poolBuildMax(panel) {
        const S = poolS;
        S.maxPanel = panel;
        S.maxFrame = document.createElement('div');
        // Snooker's full view is a little tighter at the top, for the tracker row.
        S.maxFrame.className = 'pool-max-frame' + (S.game === 'snooker' || S.game === 'quick' ? ' is-snooker' : '');
        panel.appendChild(S.maxFrame);
        S.hudM = phBuild(S.maxFrame, { layout: 'max', on: poolOn, canvas: S.canvas, title: poolRules().title });
        S.hud = S.hudM;
        poolSeatGl();
        poolSyncMaxTheme();
        poolFitMax();
        window.addEventListener('resize', poolFitMax);
        S.W = S.H = 0; S.drawKey = '';
    }
    function poolUnbuildMax() {
        const S = poolS;
        window.removeEventListener('resize', poolFitMax);
        S.hudC.view.insertBefore(S.canvas, S.hudC.view.firstChild);
        poolSeatGl();
        S.hudM = null; S.hud = S.hudC; S.maxFrame = null; S.maxPanel = null;
        S.W = S.H = 0; S.drawKey = '';
    }
    function togglePoolMaximize() {
        if (!poolS.hudC) return;
        poolMaximized = toggleGameMaxModal({
            canvasId: 'pool-root',
            title: poolRules().title,
            panelClass: 'pool-max-panel',
            build: poolBuildMax,
            unbuild: poolUnbuildMax,
            onToggle: togglePoolMaximize,
        });
    }

    // ── What the widget may call ──────────────────────────────────────
    // ATCPool.js answers with this; the widget knows nothing else of the game.
    const POOL_FACE = {
        start: initPoolGame, stop: poolDetach, busy: poolBusy, drop: poolDrop,
        live: () => poolS.phase !== 'over' && !poolS.awaitStart,
        theme: () => { if (sndS.scene) sndTune(); poolOnThemeChange(); },
        now: () => ({ mode: poolMode, tier: poolCpuTier }),       // which board a win goes to
        score: poolRefreshScoreBtn, sound: sndPlay, pref: poolOnPrefChange, title: poolRenderTitle,
        cues: () => { poolS.cueRec = poolS.cueView = null; }      // the cues' record or an unlock changed outside
    };

    return Object.assign(POOL_FACE, { css: String.raw`
            /* ═══════════════════════════════════════════════════════════════
               8-BALL POOL — HUD THEME (v2)
               ═══════════════════════════════════════════════════════════════
               Colour, type and shape come from the widget's presets. Rules below
               the token blocks read only --pool-* properties, mapped only in:
                 1  Glassmorphic Aurora, dark (the default)
                 2  Glassmorphic Aurora, light (prefers-color-scheme)
                 3  Cyberpunk HUD (user-picked colours, so no light variant)
               Overlays sit on the felt, so they stay dark glass in light mode.
               Never clip-path or filter on .ph-view or around it: the canvas
               and its popovers live inside.
               Scope is ".retro-theme .pool-hud": the body-level Max modal copies
               the widget's theme classes, so Cyberpunk tokens resolve there too.
               Cyberpunk follows the light block and redefines all it sets. */

            .pool-hud {
                --pool-card: rgba(255, 255, 255, 0.08);
                --pool-card-line: rgba(255, 255, 255, 0.16);
                --pool-control: rgba(255, 255, 255, 0.08);
                --pool-control-line: rgba(255, 255, 255, 0.14);
                --pool-hover: rgba(255, 255, 255, 0.16);
                --pool-hover-text: var(--pool-text);
                --pool-text: rgba(255, 255, 255, 0.92);
                --pool-muted: rgba(255, 255, 255, 0.66);
                --pool-faint: rgba(255, 255, 255, 0.56);
                --pool-hover-text-inv: #141119;
                --pool-primary: #f4f1f7;
                --pool-primary-text: #141119;
                /* On the picture: an event's plate, a key's cap, the soft shade under print. */
                --pool-plate: var(--pool-accent-lite);
                --pool-plate-text: #141119;
                --pool-key: #ffffff;
                --pool-key-text: #141119;
                --pool-ink: 0 1px 2px rgba(0, 0, 0, 0.75), 0 0 12px rgba(0, 0, 0, 0.45);
                --pool-accent: var(--aurora-3);
                /* The accent and hot red read under 4.5:1 at tag size on the dark panel, so their
                   text forms are lifted toward white; --pool-accent-lite does it on dark glass. */
                --pool-accent-lite: color-mix(in srgb, var(--pool-accent) 62%, #ffffff);
                --pool-accent-ink: var(--pool-accent-lite);
                --pool-hot-ink: color-mix(in srgb, var(--pool-hot) 58%, #ffffff);
                --pool-hot-lite: color-mix(in srgb, var(--pool-hot) 62%, #ffffff);
                /* A hot button's fill: deep enough for white text (the hot red is 3:1). */
                --pool-hot-fill: #cf3049;
                --pool-felt-accent: var(--aurora-3);
                --pool-hot: #ff5d73;
                --pool-hot-rgb: 255, 93, 115;
                --pool-hot-edge: none;
                --pool-glow: 0 0 24px color-mix(in srgb, var(--pool-accent) 16%, transparent);
                --pool-overlay: rgba(15, 12, 20, 0.84);
                --pool-overlay-strong: rgba(15, 12, 20, 0.94);
                --pool-overlay-line: rgba(255, 255, 255, 0.10);
                --pool-overlay-text: rgba(255, 255, 255, 0.92);
                --pool-overlay-muted: rgba(255, 255, 255, 0.62);
                --pool-track: rgba(255, 255, 255, 0.14);
                /* Windows' own condensed face; no download. .pool-hud asks for its narrow width. */
                --pool-display: 'Bahnschrift', 'Barlow Condensed', 'Arial Narrow', 'Inter', system-ui, sans-serif;
                --pool-display-weight: 700;
                --pool-body: 'Inter', system-ui, sans-serif;
                --pool-num: var(--pool-display);
                --pool-canvas-font: 'Inter', system-ui, sans-serif;
                --pool-label-case: uppercase;
                --pool-radius: 10px;
                --pool-radius-sm: 6px;
                --pool-backdrop-3d: radial-gradient(ellipse 80% 70% at 50% 28%, #251f33 0%, #101315 55%, #06080a 100%);
                --pool-backdrop-2d: radial-gradient(ellipse 75% 75% at 50% 50%, #1d1a26 0%, #0b0d0f 80%);
                --pool-backdrop-grid: none;
                /* The tournament screens: opaque, over the whole panel. */
                --pool-screen: linear-gradient(180deg, #16151f 0%, #0b0c11 100%);
                --pool-scheme: dark;
            }

            @media (prefers-color-scheme: light) {
                .pool-hud {
                    --pool-card: rgba(0, 0, 0, 0.04);
                    --pool-card-line: rgba(0, 0, 0, 0.10);
                    --pool-control: rgba(0, 0, 0, 0.04);
                    --pool-control-line: rgba(0, 0, 0, 0.10);
                    --pool-hover: rgba(0, 0, 0, 0.08);
                    --pool-text: rgba(0, 0, 0, 0.86);
                    --pool-muted: rgba(0, 0, 0, 0.60);
                    --pool-faint: rgba(0, 0, 0, 0.56);
                    --pool-glow: 0 0 20px color-mix(in srgb, var(--pool-accent) 18%, transparent);
                    --pool-accent-ink: color-mix(in srgb, var(--pool-accent) 52%, #14051c);
                    --pool-hot-ink: #a81d35;
                    --pool-hover-text-inv: #ffffff;
                    --pool-primary: #1b1722;
                    --pool-primary-text: #ffffff;
                    --pool-screen: linear-gradient(180deg, #faf9fd 0%, #f3f2fa 100%);
                    --pool-scheme: light;
                }
                .pool-hud:not(.retro-theme .pool-hud) :is(.ph-layer, .ph-sheet, .ph-cues, .pu-scrim) { --pool-primary: #f4f1f7; --pool-primary-text: #141119; }
            }

            .retro-theme .pool-hud {
                --pool-card: var(--rt-panel-strong);
                --pool-card-line: var(--rt-border);
                --pool-control: var(--rt-panel-strong);
                --pool-control-line: var(--rt-border);
                --pool-hover: var(--rt-text);
                --pool-hover-text: var(--rt-bg-1);
                --pool-text: var(--rt-text);
                --pool-muted: var(--rt-text-dim);
                /* Cyberpunk's faint tone is decoration-grade; text that means something takes dim. */
                --pool-faint: var(--rt-text-dim);
                /* The one allowed inversion: --rt-text fill, --rt-bg-1 type. Never an accent fill with text. */
                --pool-hover-text-inv: var(--rt-bg-1);
                --pool-primary: var(--rt-text);
                --pool-primary-text: var(--rt-bg-1);
                --pool-ink: 0 1px 2px rgba(0, 0, 0, 0.85), 0 0 10px rgba(0, 0, 0, 0.5);
                --pool-plate: var(--rt-text);
                --pool-plate-text: var(--rt-bg-1);
                --pool-key: var(--rt-text);
                --pool-key-text: var(--rt-bg-1);
                --pool-accent: var(--rt-accent);
                --pool-accent-ink: var(--rt-accent);
                --pool-accent-lite: var(--rt-accent);
                --pool-hot-ink: var(--pool-hot);
                --pool-hot-lite: var(--pool-hot);
                --pool-hot-fill: #c42a45;
                --pool-felt-accent: var(--rt-accent);
                --pool-hot: #ff4d6d;
                --pool-hot-rgb: 255, 77, 109;
                /* User colours can land on any hue, so hot never relies on hue alone. */
                --pool-hot-edge: var(--rt-hazard);
                --pool-glow: var(--rt-glow-soft);
                --pool-overlay: var(--rt-panel-strong);
                --pool-overlay-strong: var(--rt-panel-strong);
                --pool-overlay-line: var(--rt-border);
                --pool-overlay-text: var(--rt-text);
                --pool-overlay-muted: var(--rt-text-dim);
                --pool-track: rgba(var(--rt-border-rgb), 0.25);
                --pool-display: 'Orbitron', sans-serif;
                --pool-display-weight: 700;
                --pool-body: 'Share Tech Mono', monospace;
                --pool-num: 'Share Tech Mono', monospace;
                --pool-canvas-font: 'Share Tech Mono', monospace;
                --pool-radius: var(--rt-radius);
                --pool-radius-sm: var(--rt-radius-sm);
                --pool-backdrop-3d: radial-gradient(ellipse 80% 70% at 50% 28%, var(--rt-bg-2) 0%, var(--rt-bg-1) 100%);
                --pool-backdrop-2d: radial-gradient(ellipse 75% 75% at 50% 50%, var(--rt-bg-2) 0%, var(--rt-bg-1) 100%);
                --pool-backdrop-grid:
                    linear-gradient(var(--rt-grid) 1px, transparent 1px) 0 0 / 24px 24px,
                    linear-gradient(90deg, var(--rt-grid) 1px, transparent 1px) 0 0 / 24px 24px;
                --pool-screen: linear-gradient(135deg, var(--rt-bg-1), var(--rt-bg-2));
                --pool-scheme: dark;
            }

            /* ── Components ─────────────────────────────────────────────── */
            /* The compact HUD is fluid (the side panel is 316 px up to 1400, full width
               below 1200): the viewport keeps 368:412, overlays anchor to its height,
               below 360 px the camera toggle drops "AUTO", and it stops at 420 px wide
               so a stacked layout's table is never taller than the screen. */
            .pool-hud {
                display: flex;
                flex-direction: column;
                gap: 12px;
                color: var(--pool-text);
                font-family: var(--pool-body);
                font-stretch: 75%;
                container: pool-hud / inline-size;
            }
            .pool-hud[data-layout="compact"] { max-width: 420px; margin: 0 auto; }
            .pool-hud button { font: inherit; color: inherit; }
            .pool-hud .ph-label {
                font-family: var(--pool-display);
                font-weight: var(--pool-display-weight);
                text-transform: var(--pool-label-case);
                letter-spacing: 0.06em;
            }
            .pool-hud .ph-num { font-family: var(--pool-num); font-variant-numeric: tabular-nums; }

                        /* Player cards: a scoreboard, not boxes. The line under each player is the shot clock, lit on their turn. */
            .pool-hud .ph-cards { height: 72px; display: grid; grid-template-columns: minmax(0, 1fr) 56px minmax(0, 1fr); gap: 10px; }
            .pool-hud .ph-card {
                position: relative; overflow: hidden; box-sizing: border-box; min-width: 0; padding: 3px 0 11px; color: var(--pool-muted);
                display: flex; flex-direction: column; justify-content: space-between; transition: color 0.2s ease;
            }
            .pool-hud .ph-card[data-seat="2"] { align-items: flex-end; }
            .pool-hud .ph-card.is-active { color: var(--pool-text); }
            .pool-hud .ph-card::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: var(--pool-control-line); }
            .pool-hud .ph-clock { position: absolute; bottom: 0; left: 0; z-index: 1; height: 3px; width: 0; background: var(--pool-accent-ink); }
            .pool-hud .ph-card[data-seat="2"] .ph-clock { left: auto; right: 0; }
            .pool-hud .ph-card.is-hot .ph-clock { background: var(--pool-hot); }
            .pool-hud .ph-card-top { display: flex; align-items: baseline; justify-content: space-between; gap: 6px; width: 100%; }
            .pool-hud .ph-card[data-seat="2"] .ph-card-top { flex-direction: row-reverse; }
            .pool-hud .ph-name { font-family: var(--pool-display); font-size: 19px; font-weight: var(--pool-display-weight); line-height: 1.15; letter-spacing: 0.01em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
            .pool-hud .ph-tag { text-transform: none; font-size: 12px; color: var(--pool-accent-ink); white-space: nowrap; flex-shrink: 0; letter-spacing: 0.04em; }
            .pool-hud .ph-tag.is-hot { color: var(--pool-hot-ink); }
            .pool-hud .ph-tag.is-pulse { animation: ph-pulse 1s ease-in-out infinite; }
            @keyframes ph-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } }
            .pool-hud .ph-rec { font-size: 11px; color: var(--pool-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
            .pool-hud .ph-group { display: flex; gap: 5px; }
            .pool-hud .ph-dot { width: 12px; height: 12px; border-radius: 50%; flex-shrink: 0; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.16); transition: opacity 0.25s ease; }
            .pool-hud .ph-dot.is-down { opacity: 0.2; }
            .pool-hud[data-game="nine"][data-layout="compact"] .ph-group { gap: 3px; }
            .pool-hud[data-game="nine"][data-layout="compact"] .ph-dot { width: 10px; height: 10px; }
            .pool-hud .ph-open { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 11px; font-weight: 500; color: var(--pool-muted); white-space: nowrap; }
            .pool-hud .ph-card[data-seat="2"] .ph-open { flex-direction: row-reverse; }
            .pool-hud .ph-open-balls { display: flex; gap: 3px; }
            .pool-hud .ph-open-balls:empty { display: none; }
            .pool-hud .ph-frames { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; }
            .pool-hud .ph-frames-n { font-family: var(--pool-display); font-weight: var(--pool-display-weight); white-space: nowrap; font-size: 26px; line-height: 1; font-variant-numeric: tabular-nums; }
            .pool-hud .ph-frames-l { font-size: 10px; color: var(--pool-muted); letter-spacing: 0.1em; }
            /* Controls help: a small "?" under FRAMES; its hit area reaches 28px. */
            .pool-hud .ph-helpq { position: relative; width: 18px; height: 18px; margin-top: 5px; padding: 0; flex-shrink: 0; display: flex; align-items: center; justify-content: center; border-radius: 4px; border: 0; background: var(--pool-control-line); color: var(--pool-text); font: 700 11px/1 var(--pool-body); cursor: pointer; }
            .pool-hud .ph-helpq::after { content: ''; position: absolute; inset: -5px; }
            .pool-hud .ph-helpq:hover, .pool-hud .ph-helpq[aria-expanded="true"] { background: var(--pool-text); color: var(--pool-hover-text-inv); }

            /* The table viewport */
            .pool-hud .ph-view {
                position: relative;
                width: 100%;
                aspect-ratio: 368 / 412;
                border-radius: var(--pool-radius);
                overflow: hidden;
                border: 1px solid var(--pool-card-line);
                box-sizing: border-box;
                flex-shrink: 0;
                background: var(--pool-backdrop-grid), var(--pool-backdrop-3d);
                touch-action: none;
                user-select: none;
            }
            .pool-hud .ph-view.is-2d { background: var(--pool-backdrop-grid), var(--pool-backdrop-2d); }
            .pool-hud .ph-canvas, .pool-hud .ph-gl { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; cursor: crosshair; }
            .pool-hud .ph-canvas.is-dragging { cursor: grabbing; }
            .pool-hud .ph-canvas.is-placing { cursor: grab; }
            .pool-hud .ph-layer { position: absolute; inset: 0; pointer-events: none; }
            .pool-hud .ph-layer > * { position: absolute; }
            .pool-hud .ph-glass {
                background: var(--pool-overlay);
                border: 1px solid var(--pool-overlay-line);
                color: var(--pool-overlay-text);
            }
            .pool-hud [hidden] { display: none !important; }
                        /* phShy: whatever the shot passes under fades but stays usable. In 3D hover brings it back (3D aim follows mouse
               movement); in 2D the pointer is the aim, so it stays see-through. Focus brings it back in both. */
            .pool-hud .ph-layer > * { transition: opacity 0.15s ease; }

            .pool-hud .ph-layer > [data-shy] { opacity: 0.22; }
            .pool-hud .ph-view:not(.is-2d) .ph-layer > [data-shy]:hover, .pool-hud .ph-layer > [data-shy]:focus-visible, .pool-hud .ph-layer > [data-shy]:has(:focus-visible) { opacity: 1; }
            .pool-hud .ph-canvas.is-dragging ~ .ph-layer > [data-shy] { opacity: 0.22; }

                        /* ── The match HUD: print on the picture ────────────────────── */
            /* No panels: a status, one objective, and the keys that apply now, white on the scene with soft shade at its top and
               foot. Only what opens (spin picker, chips, call card) gets a plate. --e: edge; --head: the first row's top. */
            .pool-hud .ph-view { --ctl: 24px; --ctl-max: 24px; --e: 10px; --head: 8px; --fs: 14px; }
            .pool-hud[data-layout="max"] .ph-view { --ctl: 30px; --ctl-max: 30px; --e: 18px; --head: 12px; --fs: 18px; }
            .pool-hud[data-bleed] .ph-view { --e: 28px; --head: 100px; }
            .pool-hud .ph-view:not(.is-2d) .ph-layer { background: linear-gradient(180deg, rgba(9, 6, 13, 0.6), rgba(9, 6, 13, 0.34) 44px, rgba(9, 6, 13, 0) 112px), linear-gradient(0deg, rgba(9, 6, 13, 0.72), rgba(9, 6, 13, 0.42) 34px, rgba(9, 6, 13, 0) 96px); }
            .pool-hud[data-bleed] .ph-view .ph-layer { background: linear-gradient(180deg, rgba(9, 6, 13, 0.82), rgba(9, 6, 13, 0.6) 92px, rgba(9, 6, 13, 0) 176px), linear-gradient(0deg, rgba(9, 6, 13, 0.7), rgba(9, 6, 13, 0.36) 52px, rgba(9, 6, 13, 0) 130px); }
            .pool-hud .ph-print {
                display: flex; align-items: center; gap: 0.5em; height: var(--ctl); padding: 0; border: 0; background: none; color: #ffffff; text-shadow: var(--pool-ink); text-align: left;
                font-family: var(--pool-display); font-size: var(--fs); font-weight: var(--pool-display-weight); letter-spacing: 0.03em; text-transform: uppercase; white-space: nowrap;
            }
            .pool-hud button.ph-print { pointer-events: auto; cursor: pointer; }
            .pool-hud button.ph-print:hover { color: var(--pool-accent-lite); }
            .pool-hud .ph-key {
                position: relative; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 1.45em; height: 1.45em; padding: 0 0.3em; border-radius: 0.32em;
                background: var(--pool-key); color: var(--pool-key-text); font-family: var(--pool-display); font-size: 0.8em; font-weight: 700; letter-spacing: 0; line-height: 1; text-shadow: none; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.55);
            }
            .pool-hud .ph-cam { left: var(--e); top: var(--head); gap: 0.7em; }
            .pool-hud .ph-cam button { position: relative; height: 100%; padding: 0; border: 0; background: none; color: rgba(255, 255, 255, 0.72); font: inherit; letter-spacing: inherit; text-transform: inherit; text-shadow: inherit; cursor: pointer; pointer-events: auto; }
            .pool-hud .ph-cam button:hover { color: #ffffff; }
            .pool-hud .ph-cam button[aria-pressed="true"]:not(.ph-cam-eye) { color: #ffffff; box-shadow: inset 0 -2px 0 var(--pool-accent); }
            .pool-hud .ph-pill { right: var(--e); top: var(--head); pointer-events: none; }

            .pool-hud .ph-pill.has-spots .ph-pill-dot { display: none; }
            .pool-hud .ph-pill.has-spots [data-ph="pillt"] { display: flex; gap: 5px; }
            .pool-hud .ph-spot { width: 14px; height: 14px; border-radius: 50%; background: rgba(255, 255, 255, 0.18); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14); transition: background 0.2s; }
            .pool-hud .ph-spot.is-full { background: #F2EEE4; box-shadow: none; }
            .pool-hud[data-layout="max"] .ph-spot { width: 18px; height: 18px; }
                        .pool-hud .ph-pill-dot { width: 0.5em; height: 0.5em; border-radius: 50%; background: var(--pool-accent); }

                        /* An event: a flat plate, its consequence on the strip under it. */
            .pool-hud .ph-toast { left: var(--e); right: var(--e); top: var(--head); display: flex; flex-direction: column; align-items: flex-start; }
            .pool-hud .ph-toast-title { box-sizing: border-box; max-width: 100%; padding: 5px 11px 4px; background: var(--pool-plate); color: var(--pool-plate-text); font-family: var(--pool-display); font-size: calc(var(--fs) + 4px); font-weight: var(--pool-display-weight); line-height: 1.15; letter-spacing: 0.02em; text-transform: uppercase; animation: ph-plate 0.22s ease-out; }
            .pool-hud .ph-toast.is-foul .ph-toast-title { background: var(--pool-hot-edge) left top / 4px 100% no-repeat, var(--pool-hot-fill); color: #ffffff; }
            .pool-hud .ph-toast-sub { box-sizing: border-box; max-width: 100%; padding: 5px 11px 6px; background: var(--pool-overlay-strong); color: var(--pool-overlay-text); font-size: 12.5px; font-weight: 500; }
            .pool-hud .ph-toast-sub:empty { display: none; }
            @keyframes ph-plate { from { opacity: 0; transform: translateX(-14px); } to { opacity: 1; transform: none; } }
            @media (prefers-reduced-motion: reduce) { .pool-hud .ph-toast-title { animation: none; } }

            /* Snooker's choice after a foul: a row of 44 px buttons, the first primary. */
            .pool-hud .ph-toast-acts { display: flex; gap: 6px; pointer-events: auto; min-width: 0; }
            .pool-hud .ph-toast-acts button { height: 44px; padding: 0 12px; flex-shrink: 0; white-space: nowrap; font-family: var(--pool-body); font-size: 12px; font-weight: 600; letter-spacing: 0; }
            .pool-hud .ph-toast-acts button.is-grow { flex-grow: 1; flex-shrink: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .ph-toast-acts .ph-btn { color: var(--pool-overlay-text); background: rgba(255, 255, 255, 0.06); border-color: var(--pool-overlay-line); }
            .pool-hud .ph-act-s { display: none; }
            .pool-hud .ph-toast-acts.is-tight .ph-act-l { display: none; }
            .pool-hud .ph-toast-acts.is-tight .ph-act-s { display: inline; }

            /* Read by screen readers, never seen (snooker's tracker readout). */
            .pool-hud .ph-sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
                        /* The view: a hairline with a mark at each stop (a click jumps there), the thumb between them. */
            .pool-hud .ph-lean { left: var(--e); top: calc(var(--head) + var(--ctl) + 18px); width: 30px; height: min(186px, calc(100% - var(--head) - var(--ctl) - 112px)); flex-direction: column; gap: 9px; pointer-events: auto; }
            .pool-hud .ph-lean-v { font-size: 0.86em; }
            .pool-hud .ph-lean .ph-key { cursor: help; }
            .pool-hud .ph-rng { position: relative; width: 30px; flex-grow: 1; }
            .pool-hud .ph-rng-track, .pool-hud .ph-rng-fill { position: absolute; left: 14px; bottom: 0; width: 2px; height: 100%; background: rgba(255, 255, 255, 0.55); box-shadow: 0 0 3px rgba(0, 0, 0, 0.6); }
            .pool-hud .ph-rng-fill { background: var(--pool-accent); }
            .pool-hud .ph-rng-thumb { position: absolute; left: 8px; width: 14px; height: 14px; margin-bottom: -7px; border-radius: 50%; background: #ffffff; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.6); }
            .pool-hud .ph-stop { position: absolute; left: 24px; width: 8px; height: 2px; margin: 0 0 -1px; padding: 0; z-index: 1; border: 0; background: rgba(255, 255, 255, 0.8); box-shadow: 0 0 3px rgba(0, 0, 0, 0.6); cursor: pointer; }
            .pool-hud .ph-stop::after { content: ''; position: absolute; inset: -9px -8px; }
            .pool-hud .ph-stop.is-on { width: 12px; background: var(--pool-accent); }
            .pool-hud .ph-rng:focus-within .ph-rng-thumb { box-shadow: 0 0 0 3px var(--pool-accent), 0 1px 4px rgba(0, 0, 0, 0.6); }
            .pool-hud .ph-rng input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; opacity: 0; cursor: ns-resize; writing-mode: vertical-lr; direction: rtl; }
            /* The keys that apply now, bottom right; the Eye view's ring is the run to its next peek, the number the peeks left. */
            .pool-hud .ph-keys { right: var(--e); bottom: calc(var(--e) - 5px); display: flex; flex-direction: column; align-items: flex-end; }
            .pool-hud .ph-eye .ph-key { width: 1.45em; padding: 0; margin: 0 1px 0 5px; border-radius: 50%; }
            .pool-hud .ph-eye-ring { position: absolute; left: -5px; top: -5px; width: calc(100% + 10px); height: calc(100% + 10px); overflow: visible; pointer-events: none; }
            .pool-hud .ph-eye-n { font-size: 0.86em; }
            .pool-hud .ph-eye-n::before { content: '×'; }
            .pool-hud .ph-eye.is-on { color: var(--pool-accent-lite); }
            .pool-hud .ph-eye.is-off, .pool-hud .ph-cam .ph-cam-eye.is-off { opacity: 0.5; cursor: default; }

            .pool-hud .ph-cam .ph-cam-eye .ph-eye-ring { left: 8px; top: 50%; width: 26px; height: 26px; transform: translate(-50%, -50%); }
            .pool-hud .ph-seg { fill: none; stroke: var(--pool-track); stroke-width: 2.5; stroke-linecap: round; transition: stroke 0.25s; }
            .pool-hud .ph-seg.is-lit { stroke: var(--pool-accent); }
            .pool-hud .is-grant .ph-seg { animation: ph-seg-flash 1.1s ease-out forwards; }
            .pool-hud .is-break .ph-seg.is-lit { animation: ph-seg-dim 1s ease-in forwards; }
            .pool-hud .ph-eye-plus {
                position: absolute; left: 50%; top: -6px; transform: translateX(-50%); opacity: 0; pointer-events: none;
                font-size: 11px; font-weight: 800; color: var(--pool-accent-lite); text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6);
            }
            .pool-hud .is-plus .ph-eye-plus { animation: ph-eye-plus 1.2s ease-out forwards; }
            @keyframes ph-seg-flash { 0% { stroke: #FFFFFF; opacity: 1; } 35% { stroke: var(--pool-accent); opacity: 1; } 100% { stroke: var(--pool-accent); opacity: 0; } }
            @keyframes ph-seg-dim { 0% { opacity: 1; } 30% { stroke: var(--pool-hot); opacity: 0.9; } 100% { stroke: var(--pool-hot); opacity: 0; } }
            @keyframes ph-eye-plus { 0% { opacity: 0; transform: translate(-50%, 4px); } 20% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -18px); } }
            @media (prefers-reduced-motion: reduce) { .pool-hud .is-grant .ph-seg, .pool-hud .is-break .ph-seg.is-lit, .pool-hud .is-plus .ph-eye-plus { animation-duration: 0.01s; } }
            /* 2D: the Eye button rides in the 2D / 3D switch, its badge the peeks left. */
                        /* 2D: the Eye button rides in the 2D / 3D switch. */
            .pool-hud .ph-cam .ph-cam-eye { display: flex; align-items: center; gap: 0.5em; margin-left: 0.5em; color: #ffffff; }
            .pool-hud .ph-cam .ph-cam-eye[hidden] { display: none; }

                        /* 2D's power gauge, on the right rail. */
            .pool-hud .ph-gauge { right: 12px; bottom: 82px; width: 5px; height: min(140px, calc(100% - 232px)); overflow: hidden; background: rgba(255, 255, 255, 0.3); box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35); opacity: 0.55; }
            .pool-hud .ph-gauge.is-live { opacity: 1; }
            .pool-hud .ph-gauge.is-locked { opacity: 0.3; }
            .pool-hud .ph-gauge-fill { position: absolute; left: 0; bottom: 0; width: 100%; height: 0; background: var(--pool-accent); }
            .pool-hud .ph-gauge.is-hot .ph-gauge-fill { background: var(--pool-hot); }
            .pool-hud .ph-lock { right: 6px; bottom: calc(86px + min(140px, calc(100% - 232px))); width: 20px; height: 18px; display: flex; align-items: center; justify-content: center; color: var(--pool-overlay-muted); }
            .pool-hud:not([data-bars]) .ph-view.is-rails .ph-gauge { right: calc(var(--rail-right) * 0.5 - 3px); top: calc(var(--rail-top) + var(--rail-pocket) + 16px); bottom: calc(var(--rail-bottom) + var(--rail-pocket)); height: auto; }
            .pool-hud:not([data-bars]) .ph-view.is-rails .ph-lock { right: calc(var(--rail-right) * 0.5 - 10px); top: calc(var(--rail-top) + var(--rail-pocket) - 6px); bottom: auto; }
            .pool-hud[data-layout="max"] .ph-gauge { right: 20px; top: 226px; bottom: auto; width: 7px; height: 220px; }
            .pool-hud[data-layout="max"] .ph-lock { right: 14px; top: 202px; bottom: auto; }

                        /* Spin: the cue ball, its dot where the tip strikes (it can be dragged there). */
            .pool-hud .ph-spin { --d: 32px; left: var(--e); bottom: calc(var(--e) - 2px); height: auto; gap: 9px; }
            .pool-hud[data-layout="max"] .ph-spin { --d: 48px; gap: 12px; }
            .pool-hud .ph-spin-ball {
                position: relative; width: var(--d); height: var(--d); border-radius: 50%; flex-shrink: 0; cursor: grab; touch-action: none;
                background: radial-gradient(circle at 36% 26%, #ffffff 0%, #ede7da 42%, #b3ab9a 88%, #8d8676 100%); box-shadow: 0 2px 7px rgba(0, 0, 0, 0.5);
            }
            .pool-hud .ph-spin-ball:active { cursor: grabbing; }
            .pool-hud .ph-spin-ball::before, .pool-hud .ph-spin-ball::after { content: ''; position: absolute; left: 50%; top: 50%; background: rgba(20, 25, 27, 0.2); transform: translate(-50%, -50%); }
            .pool-hud .ph-spin-ball::before { width: 1px; height: 60%; }
            .pool-hud .ph-spin-ball::after { width: 60%; height: 1px; }
            .pool-hud .ph-spin-dot { position: absolute; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: #d2352b; box-shadow: 0 0 0 2px rgba(210, 53, 43, 0.25); transition: left 0.15s ease, top 0.15s ease; }
            .pool-hud[data-layout="max"] .ph-spin .ph-spin-dot { width: 11px; height: 11px; margin: -5.5px 0 0 -5.5px; }
            .pool-hud .ph-spin-text { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; line-height: 1.1; }
            .pool-hud .ph-spin-l { font-size: 0.78em; color: rgba(255, 255, 255, 0.78); }
            .pool-hud .ph-spin.is-open { color: var(--pool-accent-lite); }

            /* The spin picker: a big ball face with the miscue ring (0.6 R), presets beside it. */
            .pool-hud .ph-spinpop {
                left: 10px; bottom: 62px; z-index: 3; box-sizing: border-box; padding: 10px;
                display: flex; flex-direction: column; gap: 8px; border-radius: var(--pool-radius);
                background: var(--pool-overlay-strong); pointer-events: auto;
                box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
            }
            .pool-hud .ph-spinpop-read { font-size: 11px; font-weight: 600; color: var(--pool-overlay-text); white-space: nowrap; }
            .pool-hud .ph-spinpop-body { display: flex; gap: 10px; align-items: center; }
            .pool-hud .ph-spinpop-ball {
                position: relative; width: 112px; height: 112px; border-radius: 50%; flex-shrink: 0;
                background: radial-gradient(circle at 35% 30%, #ffffff 0%, #ede7da 45%, #bdb6a6 100%);
                box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.15), 0 6px 14px rgba(0, 0, 0, 0.35);
                cursor: crosshair; touch-action: none; outline: none;
            }
            .pool-hud .ph-spinpop-ball::before, .pool-hud .ph-spinpop-ball::after { content: ''; position: absolute; left: 50%; top: 50%; background: rgba(20, 25, 27, 0.18); }
            .pool-hud .ph-spinpop-ball::before { width: 1px; height: 80%; transform: translate(-50%, -50%); }
            .pool-hud .ph-spinpop-ball::after { width: 80%; height: 1px; transform: translate(-50%, -50%); }
            .pool-hud .ph-spinpop-ball:focus-visible { box-shadow: 0 0 0 3px color-mix(in srgb, var(--pool-accent) 55%, transparent), 0 6px 14px rgba(0, 0, 0, 0.35); }
            .pool-hud .ph-spinpop-ring {
                position: absolute; left: 20%; top: 20%; width: 60%; height: 60%; box-sizing: border-box;
                border-radius: 50%; border: 1px dashed rgba(20, 25, 27, 0.35); pointer-events: none;
            }
            .pool-hud .ph-spinpop-ball .ph-spin-dot { width: 14px; height: 14px; margin: -7px 0 0 -7px; box-shadow: 0 0 0 3px rgba(210, 53, 43, 0.25); transition: none; pointer-events: none; }
            .pool-hud .ph-spinpop-chips { display: flex; flex-direction: column; gap: 4px; }
            .pool-hud .ph-spinpop-chips .ph-btn { height: 20px; padding: 0 10px; font-size: 10px; color: var(--pool-overlay-text); background: transparent; border-color: var(--pool-overlay-line); }
            .pool-hud .ph-spinpop-chips .ph-btn[aria-pressed="true"] { border-color: var(--pool-accent); color: var(--pool-accent); }
            .pool-hud .ph-spinpop-chips .ph-btn:hover { background: var(--pool-hover); color: var(--pool-hover-text); }

                        /* The objective: what to do now, one line, bottom centre in 3D; over it the view dots, the lit one the lean stop. */
            .pool-hud .ph-hint { left: 50%; bottom: calc(var(--e) - 1px); transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 5px; color: #ffffff; text-shadow: var(--pool-ink); font-family: var(--pool-body); font-size: 13px; font-weight: 600; line-height: 1.2; white-space: nowrap; pointer-events: none; }
            .pool-hud[data-layout="max"] .ph-hint { font-size: 16px; gap: 7px; }
            .pool-hud .ph-dots { display: flex; gap: 5px; }
            .pool-hud .ph-dots i { width: 4px; height: 4px; border-radius: 50%; background: #ffffff; opacity: 0.45; box-shadow: 0 0 3px rgba(0, 0, 0, 0.7); }
            .pool-hud .ph-dots[data-on="0"] i:nth-child(1), .pool-hud .ph-dots[data-on="1"] i:nth-child(2), .pool-hud .ph-dots[data-on="2"] i:nth-child(3) { opacity: 1; transform: scale(1.35); }
            .pool-hud .ph-hint.is-call { color: var(--pool-accent-lite); }
            .pool-hud .ph-hint.is-hot { color: var(--pool-hot-lite); }

            .pool-hud .ph-bihnote {
                transform: translateX(-50%); height: 24px; padding: 0 10px; border-radius: 12px; display: flex; align-items: center;
                background: var(--pool-overlay-strong); border: 1px solid rgba(var(--pool-hot-rgb), 0.7); color: var(--pool-hot);
                font-size: 11px; letter-spacing: 0.06em; white-space: nowrap;
            }

                        /* Back to ball in hand: over the corner keys; bottom left while the call card or the chips hold that corner. */
            .pool-hud .ph-replace { right: var(--e); bottom: calc(var(--e) + var(--ctl)); }
            .pool-hud[data-layout="max"] .ph-replace { bottom: calc(var(--e) + 2 * var(--ctl)); }
            .pool-hud .ph-view:is(.is-calling, .is-nominating) .ph-replace { right: auto; left: var(--e); bottom: calc(var(--e) + 44px); }
            .pool-hud[data-layout="max"] .ph-view:is(.is-calling, .is-nominating) .ph-replace { bottom: calc(var(--e) + 60px); }
            .pool-hud .ph-view.is-nominating .ph-keys { bottom: calc(var(--e) + var(--ctl) + 10px); }
            .pool-hud .ph-view:is(.is-calling, .is-nompad) .ph-keys { bottom: calc(var(--e) + 84px); }
            .pool-hud[data-layout="max"] .ph-view:is(.is-calling, .is-nompad) .ph-keys { bottom: calc(var(--e) + 66px); }

            /* The call card (3D): the hint's corner holds the hint and the pocket map (six 24 px
               targets on a 52 x 26 table); bottom right is the near rail, clear of the shot. */
            .pool-hud .ph-mini {
                right: 10px; bottom: 10px; min-width: 88px; width: max-content; box-sizing: border-box; padding: 5px 6px 6px; border-radius: var(--pool-radius-sm);
                display: flex; flex-direction: column; align-items: center; gap: 3px; pointer-events: auto;
            }
            .pool-hud .ph-mini-cap { max-width: 100%; font-size: 11px; font-weight: 600; line-height: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .ph-mini.is-call { border-color: color-mix(in srgb, var(--pool-accent) 60%, transparent); }
            .pool-hud .ph-mini.is-call .ph-mini-cap, .pool-hud .ph-mini.is-power .ph-mini-cap { color: var(--pool-accent); }
            .pool-hud .ph-mini.is-hot { border-color: rgba(var(--pool-hot-rgb), 0.6); background: var(--pool-hot-edge) left top / 3px 100% no-repeat, var(--pool-overlay); }
            .pool-hud .ph-mini.is-hot .ph-mini-cap { color: var(--pool-hot); }
            .pool-hud .ph-mini-pad { position: relative; width: 76px; height: 50px; }
            .pool-hud .ph-mini-table { position: absolute; left: 12px; top: 12px; width: 52px; height: 26px; box-sizing: border-box; border-radius: 3px; background: #1d6e55; border: 3px solid #553220; }
            .pool-hud .ph-mini-pad button {
                position: absolute; width: 24px; height: 24px; padding: 0; border: 0; background: transparent;
                display: flex; align-items: center; justify-content: center; cursor: pointer;
            }
            .pool-hud .ph-mini-pad button span {
                width: 12px; height: 12px; box-sizing: border-box; border-radius: 50%; display: flex; align-items: center; justify-content: center;
                border: 2px solid color-mix(in srgb, var(--pool-accent) 55%, transparent); background: var(--pool-overlay);
            }
            .pool-hud .ph-mini-pad button[aria-pressed="true"] span { border-color: var(--pool-accent); background: color-mix(in srgb, var(--pool-accent) 25%, transparent); }
            .pool-hud .ph-mini-pad button:hover span { border-color: var(--pool-accent); }
            /* With the card in the corner, the gauge and padlock step up over it and Move cue ball
               goes bottom left (the lean slider is hidden). */

            .pool-hud .ph-mini-pad button[aria-pressed="true"] span::after { content: ''; width: 4px; height: 4px; border-radius: 50%; background: var(--pool-accent); }

            /* Frame-over dialog */
            .pool-hud .ph-scrim { inset: 0; background: rgba(7, 9, 10, 0.62); backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px); display: flex; align-items: center; justify-content: center; pointer-events: auto; }
            .pool-hud .ph-dialog {
                width: min(320px, calc(100% - 32px)); box-sizing: border-box; padding: 20px; border-radius: var(--pool-radius);
                background: linear-gradient(var(--pool-accent), var(--pool-accent)) 0 0 / 100% 3px no-repeat, var(--pool-overlay-strong);
                box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55); display: flex; flex-direction: column; gap: 14px; color: var(--pool-overlay-text); overflow: hidden;
            }
            .pool-hud .ph-dialog.is-loss { background: linear-gradient(var(--pool-hot), var(--pool-hot)) 0 0 / 100% 3px no-repeat, var(--pool-hot-edge) left top / 4px 100% no-repeat, var(--pool-overlay-strong); }
            .pool-hud .ph-dialog-head { display: flex; align-items: center; gap: 12px; }
            .pool-hud .ph-dialog-icon { width: 36px; flex-shrink: 0; display: flex; justify-content: center; color: var(--pool-accent); }
            .pool-hud .ph-dialog-icon svg { width: 30px; height: 30px; }
            .pool-hud .ph-dialog.is-loss .ph-dialog-icon { color: var(--pool-hot); }
            .pool-hud .ph-dialog-kicker { font-size: 10px; letter-spacing: 0.14em; color: var(--pool-overlay-muted); }
            .pool-hud .ph-dialog-title { font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 30px; line-height: 1.05; text-transform: uppercase; overflow-wrap: anywhere; }
            .retro-theme .pool-hud .ph-dialog-title { font-size: 22px; }
            .pool-hud .ph-dialog-reason { font-size: 13px; color: var(--pool-overlay-muted); }
            .pool-hud .ph-dialog-rec { display: flex; align-items: center; justify-content: space-between; padding: 10px 12px; border-radius: var(--pool-radius-sm); background: rgba(255, 255, 255, 0.06); }
            .pool-hud .ph-dialog-rec-l { font-size: 9px; letter-spacing: 0.14em; color: var(--pool-overlay-muted); }
            .pool-hud .ph-dialog-rec-v { font-size: 18px; font-weight: 600; }
            .pool-hud .ph-dialog-delta { font-size: 12px; letter-spacing: 0.08em; color: var(--pool-accent); }
            .pool-hud .ph-dialog.is-loss .ph-dialog-delta { color: var(--pool-hot); }
            .pool-hud .ph-dialog-note { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--pool-overlay-muted); }
            .pool-hud .ph-dialog-actions { display: flex; flex-direction: column; gap: 8px; }

            /* Buttons: the primary fill, and the footer's control tiles */
            .pool-hud .ph-primary {
                height: 48px; border: 0; border-radius: var(--pool-radius-sm); cursor: pointer;
                background: var(--pool-primary); color: var(--pool-primary-text);
                font-size: 15px; letter-spacing: 0.08em; transition: filter 0.15s ease, transform 0.1s ease;
            }
            .pool-hud .ph-primary:hover { filter: brightness(1.07); }
            .pool-hud .ph-primary:active, .pool-hud .ph-btn:active { transform: translateY(1px); }
            .pool-hud .ph-btn {
                border: 1px solid var(--pool-control-line); border-radius: var(--pool-radius-sm); cursor: pointer;
                background: var(--pool-control); color: var(--pool-text); font-family: var(--pool-display); font-size: 13px; font-weight: 600; letter-spacing: 0.03em; text-transform: uppercase;
                transition: background 0.15s ease, color 0.15s ease, transform 0.1s ease;
            }
            .pool-hud .ph-btn:hover { background: var(--pool-hover); color: var(--pool-hover-text); }
            .pool-hud .ph-dialog .ph-btn { height: 44px; font-size: 13px; color: var(--pool-overlay-text); }
            .pool-hud button:focus-visible { outline: 2px solid var(--pool-accent); outline-offset: 2px; }

                        .pool-hud .ph-foot { height: 52px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
            .pool-hud .ph-foot .ph-btn { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0; border-color: transparent; font-size: 14px; }

            .pool-hud .ph-handoff {
                height: 52px; box-sizing: border-box; padding: 4px 4px 4px 10px; display: flex; align-items: center; gap: 10px;
                border-radius: var(--pool-radius-sm); background: linear-gradient(var(--pool-accent), var(--pool-accent)) 0 0 / 3px 100% no-repeat, var(--pool-control);
            }
            .pool-hud .ph-handoff-icon { width: 28px; flex-shrink: 0; display: flex; justify-content: center; color: var(--pool-accent-ink); }
            .pool-hud .ph-handoff-text { display: flex; flex-direction: column; gap: 1px; flex-grow: 1; min-width: 0; }
            .pool-hud .ph-handoff-to { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .ph-handoff-from { font-size: 11px; color: var(--pool-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .ph-handoff .ph-primary { height: 44px; padding: 0 14px; font-size: 13px; letter-spacing: 0.06em; white-space: nowrap; }

            /* Cyberpunk: buttons get the .snake-btn corner cut; panels keep only the radius. */
            .retro-theme .pool-hud .ph-btn,
            .retro-theme .pool-hud .ph-primary {
                clip-path: polygon(7px 0, 100% 0, 100% 100%, 0 100%, 0 7px);
            }
            .retro-theme .pool-hud .ph-btn { border-color: var(--rt-border-strong); text-shadow: var(--rt-glow-soft); }
            .retro-theme .pool-hud .ph-btn:hover { text-shadow: none; }
            .retro-theme .pool-hud .ph-view { border-color: var(--rt-border); }
                        /* Orbitron runs wide: names and tags in it lose their letters. */
            .retro-theme .pool-hud .ph-name { font-size: 13px; letter-spacing: 0; }
            .retro-theme .pool-hud .ph-tag { font-family: var(--pool-num); letter-spacing: 0.08em; font-size: 10px; }
            .retro-theme .pool-hud .ph-print, .retro-theme .pool-hud .ph-key, .retro-theme .pool-hud .ph-toast-title { font-family: var(--pool-num); letter-spacing: 0; }
            .retro-theme .pool-hud .ph-print { font-size: calc(var(--fs) - 1px); }

            /* ── Max layout ─────────────────────────────────────────────── */
            .pool-hud[data-layout="max"] { gap: 16px; height: 100%; }
                        .pool-hud[data-layout="max"] .ph-top { height: 64px; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 24px; }
            .pool-hud[data-layout="max"] .ph-title { font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 28px; line-height: 1; text-transform: uppercase; white-space: nowrap; }
            .pool-hud[data-layout="max"] .ph-cards { height: 64px; display: flex; align-items: stretch; gap: 22px; }
            .pool-hud[data-layout="max"] .ph-card { width: 236px; flex-direction: row; align-items: center; gap: 14px; padding: 0 0 9px; }
            .pool-hud[data-layout="max"] .ph-card[data-seat="2"] { flex-direction: row-reverse; }
            .pool-hud[data-layout="max"] .ph-card-body { display: flex; flex-direction: column; gap: 6px; flex-grow: 1; min-width: 0; }
            .pool-hud[data-layout="max"] .ph-card[data-seat="2"] .ph-card-body { align-items: flex-end; }
            .pool-hud[data-layout="max"] .ph-name { font-size: 25px; line-height: 1.05; }
            .pool-hud[data-layout="max"] .ph-rec { font-size: 12px; }
            .pool-hud[data-layout="max"] .ph-dot { width: 15px; height: 15px; }
            .pool-hud[data-layout="max"] .ph-frames { width: 84px; }
            .pool-hud[data-layout="max"] .ph-frames-n { font-size: 36px; }
            .pool-hud[data-layout="max"] .ph-frames-l { font-size: 11px; }
            .pool-hud[data-layout="max"] .ph-actions { display: flex; align-items: center; justify-content: flex-end; gap: 4px; }
            .pool-hud[data-layout="max"] :is(.ph-actions, .ph-lead) .ph-btn { height: 44px; min-width: 44px; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0 12px; border-color: transparent; background: none; font-size: 16px; flex-shrink: 0; }
            .pool-hud[data-layout="max"] :is(.ph-actions, .ph-lead) .ph-btn:hover { background: var(--pool-hover); }
            .pool-hud[data-layout="max"] :is(.ph-actions, .ph-lead) .ph-btn.is-icon { padding: 0; width: 44px; }
            .pool-hud[data-layout="max"] .ph-lead { display: flex; align-items: center; gap: 8px; min-width: 0; }
            .pool-hud[data-layout="max"] .ph-lead > .ph-tourhead { flex: 1; min-width: 0; }
            .pool-hud[data-layout="max"] .ph-trophy { display: flex; align-items: center; gap: 7px; height: 44px; padding: 0 10px; font-size: 18px; font-weight: 700; }
            .pool-hud[data-layout="max"] .ph-view { aspect-ratio: 1232 / 672; border: 0; border-radius: 12px; flex: 1 1 auto; }
            .pool-hud[data-layout="max"] .ph-toast { right: auto; max-width: 460px; }
            .pool-hud[data-layout="max"] .ph-toast-sub { font-size: 14px; }
            .pool-hud[data-layout="max"] .ph-spinpop { padding: 14px; gap: 10px; }
            .pool-hud[data-layout="max"] .ph-spinpop-read { font-size: 13px; }
            .pool-hud[data-layout="max"] .ph-spinpop-ball { width: 160px; height: 160px; }
            .pool-hud[data-layout="max"] .ph-spinpop-ball .ph-spin-dot { width: 18px; height: 18px; margin: -9px 0 0 -9px; }
            .pool-hud[data-layout="max"] .ph-spinpop-chips { gap: 6px; }
            .pool-hud[data-layout="max"] .ph-spinpop-chips .ph-btn { height: 26px; padding: 0 14px; font-size: 12px; }
            /* 3D: the scene fills the frame to its edges and the header prints on it (white in every scheme). */
            .pool-hud[data-bleed] .ph-view { position: absolute; inset: calc(-1 * var(--pt)) calc(-1 * var(--px)) calc(-1 * var(--pb)); width: auto; height: auto; aspect-ratio: auto; border-radius: 0; }
            .pool-hud[data-bleed] :is(.ph-top, .ph-track) {
                position: relative; z-index: 2; color: #ffffff; text-shadow: var(--pool-ink); --pool-text: #ffffff; --pool-muted: rgba(255, 255, 255, 0.78); --pool-accent-ink: var(--pool-accent-lite); --pool-hot-ink: var(--pool-hot-lite);
                --pool-control: rgba(255, 255, 255, 0.12); --pool-control-line: rgba(255, 255, 255, 0.3); --pool-card-line: rgba(255, 255, 255, 0.3); --pool-hover: rgba(255, 255, 255, 0.16); --pool-hover-text-inv: #141119;
            }
            .pool-hud[data-bleed] .ph-top .ph-btn { text-shadow: inherit; }
            .pool-hud[data-bleed] .ph-handoff { margin-top: auto; position: relative; z-index: 2; background: var(--pool-overlay-strong); color: var(--pool-overlay-text); --pool-muted: var(--pool-overlay-muted); }
            .pool-hud[data-bleed] :is(.ph-sheet-scrim, .pu-scrim, .pu-screen) { inset: calc(-1 * var(--pt)) calc(-1 * var(--px)) calc(-1 * var(--pb)); border-radius: 0; }
            .pool-hud[data-layout="max"][data-bleed] .pu-screen { padding: var(--pt) var(--px) var(--pb); }

            .pool-hud[data-layout="max"] .ph-handoff { width: 520px; align-self: center; }

            /* ── The Max view's surface ─────────────────────────────────── */
            /* Pool fills toggleGameMaxModal's panel with its own 1280 x 800 frame, scaled by
               poolFitMax(); body-level, it copies the widget's theme classes. */
            .pool-modal-panel.pool-max-panel {
                position: relative;
                width: auto;
                padding: 0;
                overflow: visible;
                background: none;
                border: 0;
                border-radius: 0;
                box-shadow: none;
                backdrop-filter: none;
                -webkit-backdrop-filter: none;
            }
            .pool-max-frame {
                position: absolute;
                left: 0;
                top: 0;
                width: 1280px;
                height: 800px;
                box-sizing: border-box;
                --pt: 24px; --px: 24px; --pb: 24px;
                padding: var(--pt) var(--px) var(--pb);
                border-radius: 20px;
                transform-origin: 0 0;
                overflow: hidden;
                background: linear-gradient(180deg, #17131d 0%, #0d0b11 100%);
                border: 1px solid rgba(255, 255, 255, 0.12);
                box-shadow: 0 24px 80px rgba(0, 0, 0, 0.5);
            }
            @media (prefers-color-scheme: light) {
                .pool-max-frame {
                    background: linear-gradient(180deg, #faf8fc 0%, #efecf3 100%);
                    border-color: rgba(0, 0, 0, 0.08);
                    box-shadow: 0 24px 80px rgba(0, 0, 0, 0.25);
                }
            }
            .pool-max-frame.retro-theme {
                border-radius: var(--rt-radius);
                background: var(--rt-brackets), linear-gradient(135deg, var(--rt-bg-1), var(--rt-bg-2));
                border-color: var(--rt-border);
                box-shadow: var(--rt-glow-soft);
            }

            /* ── The widget's narrow column (316 px on screens up to 1400) ── */
            @container pool-hud (max-width: 359px) {
                /* More room for a name beside its tag: a slimmer frames column, tighter padding. */
                .pool-hud .ph-cards { grid-template-columns: minmax(0, 1fr) 44px minmax(0, 1fr); gap: 6px; }
                .pool-hud .ph-card-top { gap: 4px; }
                /* The hand-off strip: the READY button gives the "Pass to" text its room. */
                .pool-hud .ph-handoff { gap: 8px; padding-left: 8px; }
                .pool-hud .ph-handoff-icon { width: 22px; }
                .pool-hud .ph-handoff .ph-primary { padding: 0 10px; font-size: 11px; letter-spacing: 0.03em; }
            }
            /* phRender marks a card is-tight when its name would be cut off beside the tag. */
            .pool-hud .ph-tag-short { display: none; }
            .pool-hud .ph-card.is-tight .ph-tag-long { display: none; }
            .pool-hud .ph-card.is-tight .ph-tag-short { display: inline; }
            .pool-hud .ph-spin-side-s { display: none; }
            /* Cyberpunk's wider face: snooker's break-off pill would meet "2D · AUTO", so the toggle says 2D. */
            .retro-theme .pool-hud[data-game="snooker"][data-layout="compact"] .ph-cam-more { display: none; }
            .pool-hud[data-layout="compact"] .ph-spin-side { display: none; }
            .pool-hud[data-layout="compact"] .ph-spin-side-s { display: inline; }
            .pool-hud .ph-ready-short { display: none; }
            .pool-hud .ph-handoff.is-tight .ph-ready-long { display: none; }
            .pool-hud .ph-handoff.is-tight .ph-ready-short { display: inline; }

            /* ── The Game mode sheet ─────────────────────────────────────── */
            /* A bottom sheet: the modes, then the CPU's difficulty (Adaptive shows its
               current tier) or the 2 Players explainer. */
            .pool-hud { position: relative; }
            .pool-hud .ph-sheet-scrim {
                position: absolute; inset: 0; z-index: 8; border-radius: var(--pool-radius);
                background: rgba(7, 9, 10, 0.6); backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px);
            }
            .pool-hud .ph-sheet {
                position: absolute; left: 0; right: 0; bottom: 0; z-index: 9; box-sizing: border-box; padding: 16px;
                display: flex; flex-direction: column; gap: 12px; border-radius: 20px;
                background: var(--pool-overlay-strong); border-top: 1px solid var(--pool-overlay-line);
                box-shadow: 0 -18px 40px rgba(0, 0, 0, 0.5); color: var(--pool-overlay-text);
            }
            .pool-hud .ph-sheet-head { position: relative; height: 44px; display: flex; align-items: center; justify-content: space-between; }
            .pool-hud .ph-sheet-acts { display: flex; gap: 8px; }
            /* The ⓘ: red while Online has an error to explain. Its popover drops under the header,
               the sheet's glass over solid dark (the sheet is dark in every theme) so nothing shows through. */
            .pool-hud .ph-sheet-head .ph-sheet-help.is-hot { color: var(--pool-hot-lite); border-color: var(--pool-hot-lite); }
            .pool-hud .ph-sheet-pop {
                position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 2; box-sizing: border-box; padding: 12px 14px;
                border-radius: var(--pool-radius); border: 1px solid var(--pool-overlay-line); background: linear-gradient(var(--pool-overlay-strong), var(--pool-overlay-strong)), rgb(14, 17, 19);
                box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5); font-size: 13px; line-height: 1.45; color: var(--pool-overlay-text); overflow-wrap: anywhere;
            }
            .pool-hud .ph-sheet-pop p { margin: 0; }
            .pool-hud .ph-sheet-pop p + p { margin-top: 8px; }
            .pool-hud .ph-sheet-pop .is-hot { color: var(--pool-hot-lite); }
            .pool-hud .ph-sheet-pop a { color: var(--pool-accent-lite); }
            .pool-hud .ph-sheet-title { font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 18px; }
            .pool-hud .ph-sheet-head .ph-btn { width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; padding: 0; color: var(--pool-overlay-text); background: transparent; border-color: var(--pool-overlay-line); }
            .pool-hud .ph-sheet-modes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
            .pool-hud .ph-sheet-mode {
                height: 64px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; padding: 0;
                border-radius: var(--pool-radius-sm); border: 1px solid var(--pool-overlay-line); background: transparent;
                color: var(--pool-overlay-text); font-size: 12px; font-weight: 600; cursor: pointer;
            }
            .pool-hud .ph-sheet-mode[aria-checked="true"] { border-color: var(--pool-accent); background: color-mix(in srgb, var(--pool-accent) 12%, transparent); }
            .pool-hud .ph-sheet-mode:hover { background: color-mix(in srgb, var(--pool-accent) 8%, transparent); }
            .pool-hud .ph-sheet-l { font-size: 10px; letter-spacing: 0.14em; color: var(--pool-overlay-muted); margin-bottom: 8px; }
            .pool-hud .ph-sheet-diffs { display: flex; flex-direction: column; gap: 4px; }
            .pool-hud .ph-sheet-diff {
                height: 44px; display: flex; align-items: center; gap: 12px; padding: 0 12px; box-sizing: border-box;
                border-radius: var(--pool-radius-sm); border: 1px solid transparent; background: transparent;
                color: var(--pool-overlay-text); text-align: left; cursor: pointer;
            }
            .pool-hud .ph-sheet-diff:hover { background: color-mix(in srgb, var(--pool-accent) 6%, transparent); }
            .pool-hud .ph-sheet-diff[aria-checked="true"] { border-color: color-mix(in srgb, var(--pool-accent) 45%, transparent); background: color-mix(in srgb, var(--pool-accent) 8%, transparent); }
            .pool-hud .ph-sheet-radio {
                width: 18px; height: 18px; flex-shrink: 0; box-sizing: border-box; border-radius: 50%;
                border: 2px solid var(--pool-overlay-muted); display: flex; align-items: center; justify-content: center;
            }
            .pool-hud .ph-sheet-radio span { width: 8px; height: 8px; border-radius: 50%; background: var(--pool-accent); opacity: 0; }
            .pool-hud .ph-sheet-diff[aria-checked="true"] .ph-sheet-radio { border-color: var(--pool-accent); }
            .pool-hud .ph-sheet-diff[aria-checked="true"] .ph-sheet-radio span { opacity: 1; }
            .pool-hud .ph-sheet-dt { display: flex; flex-direction: column; gap: 1px; flex-grow: 1; min-width: 0; }
            .pool-hud .ph-sheet-dn { font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
            .pool-hud .ph-sheet-dd { font-size: 11px; color: var(--pool-overlay-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .ph-sheet-chip {
                display: inline-flex; align-items: center; height: 16px; padding: 0 6px; border-radius: 8px; white-space: nowrap;
                border: 1px solid color-mix(in srgb, var(--pool-accent) 45%, transparent); color: var(--pool-accent-lite); font-size: 8px; letter-spacing: 0.12em;
            }
            .pool-hud .ph-sheet-note { font-size: 11px; color: var(--pool-overlay-muted); padding: 6px 12px 0; }
            .pool-hud .ph-sheet-pvp {
                padding: 14px; border-radius: var(--pool-radius); border: 1px solid var(--pool-overlay-line);
                display: flex; flex-direction: column; gap: 12px; font-size: 13px; color: var(--pool-overlay-text);
            }
            .pool-hud .ph-sheet-pvp .ph-primary { height: 48px; font-size: 14px; }
            /* 2 Players' names, side by side. The sheet is dark glass in every theme. */
            .pool-hud .ph-sheet-names { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
            .pool-hud .ph-sheet-name { display: flex; flex-direction: column; min-width: 0; }
            .pool-hud .ph-sheet-name .ph-sheet-l { margin-bottom: 4px; }
            .pool-hud .ph-sheet-input {
                width: 100%; height: 40px; box-sizing: border-box; padding: 0 10px; border-radius: var(--pool-radius-sm);
                border: 1px solid var(--pool-overlay-line); background: transparent; color: var(--pool-overlay-text);
                font: inherit; font-size: 13px; outline: none;
            }
            .pool-hud .ph-sheet-input::placeholder { color: var(--pool-overlay-muted); }
            .pool-hud .ph-sheet-input:focus { border-color: var(--pool-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--pool-accent) 20%, transparent); }
            .pool-hud[data-layout="max"] .ph-sheet { left: 50%; right: auto; width: 520px; transform: translateX(-50%); bottom: 24px; }
            .pool-hud[data-layout="max"] .ph-sheet-scrim { border-radius: 20px; }
            @container pool-hud (max-width: 359px) {
                .pool-hud .ph-sheet { padding: 12px; gap: 9px; }
                .pool-hud .ph-sheet-diff { gap: 10px; padding: 0 10px; }
            }

            /* ── Tournament: the in-match header, footer and the sheet's tab ─ */
            .pool-hud .ph-sheet-modes { grid-template-columns: repeat(3, minmax(0, 1fr)); }
            .pool-hud .ph-tourhead { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 40px; }
            .pool-hud .ph-tourhead-t { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
            .pool-hud .ph-tourhead-k { font-size: 10px; letter-spacing: 0.14em; color: var(--pool-accent-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .ph-tourhead-n { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .ph-tourhead-f {
                display: flex; align-items: center; height: 24px; padding: 0 10px; border-radius: 12px; flex-shrink: 0; white-space: nowrap;
                border: 1px solid color-mix(in srgb, var(--pool-accent) 35%, transparent); color: var(--pool-accent-ink); font-size: 10px;
            }
            .pool-hud[data-layout="max"] .ph-tourhead { justify-content: flex-start; gap: 14px; }
            .pool-hud[data-layout="max"] .ph-tourhead-n { font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 20px; line-height: 1.1; white-space: normal; text-wrap: balance; }
            .pool-hud[data-layout="max"] .ph-tourhead-f { height: 30px; padding: 0 14px; border-radius: 15px; font-size: 11px; }
            .pool-hud .ph-primary.is-two { height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; }
            .pool-hud .ph-primary-sub { font-family: var(--pool-body); font-size: 11px; font-weight: 500; letter-spacing: 0; text-transform: none; }
            .pool-hud .ph-sheet-links { display: flex; gap: 8px; }
            .pool-hud .ph-sheet-links .ph-btn {
                flex: 1 1 0; height: 40px; display: flex; align-items: center; justify-content: center; gap: 6px;
                color: var(--pool-overlay-text); background: transparent; border-color: var(--pool-overlay-line); font-size: 12px;
            }
            .pool-hud .ph-sheet-links .ph-btn.is-hot { color: var(--pool-hot-lite); border-color: rgba(var(--pool-hot-rgb), 0.5); }

            /* ── Online: the sheet's fourth tab and the invite over the table ── */
            /* Four modes in a row; in the widget's column, two rows of two, icon beside label. */
            .pool-hud .ph-sheet-modes { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
            .pool-hud .ph-sheet-mode span { max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            @container pool-hud (max-width: 439px) {
                .pool-hud .ph-sheet-modes { grid-template-columns: repeat(2, minmax(0, 1fr)); }
                .pool-hud .ph-sheet-mode { height: 44px; flex-direction: row; gap: 8px; font-size: 12px; }
            }
            .pool-hud .ph-sheet-games { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-bottom: 8px; }
            .pool-hud .ph-sheet-games .ph-sheet-mode { height: 40px; }
            .pool-hud .ph-net-srv { display: flex; align-items: flex-end; gap: 8px; }
            .pool-hud .ph-net-srv .ph-sheet-name { flex: 1 1 auto; }
            .pool-hud .ph-net-go, .pool-hud .ph-net-row .ph-btn, .pool-hud .ph-net-bo .ph-btn {
                height: 40px; padding: 0 12px; flex-shrink: 0; font-size: 12px;
                color: var(--pool-overlay-text); background: rgba(255, 255, 255, 0.06); border-color: var(--pool-overlay-line);
            }
            .pool-hud .ph-net-row .ph-btn.is-go { color: var(--pool-accent-lite); border-color: color-mix(in srgb, var(--pool-accent) 60%, transparent); background: color-mix(in srgb, var(--pool-accent) 12%, transparent); }
            .pool-hud .ph-net-row a.ph-btn { display: inline-flex; align-items: center; text-decoration: none; }
            .pool-hud .ph-net-row .ph-btn:disabled { opacity: 0.45; cursor: default; }
            .pool-hud .ph-net-st { font-size: 12px; color: var(--pool-overlay-muted); min-height: 16px; }
            .pool-hud .ph-net-st.is-ok { color: var(--pool-accent-lite); }
            .pool-hud .ph-net-st.is-hot { color: var(--pool-hot-lite); }
            .pool-hud .ph-net-body { display: flex; flex-direction: column; gap: 10px; }
            .pool-hud .ph-net-list { display: flex; flex-direction: column; gap: 6px; max-height: 188px; overflow-y: auto; }
            .pool-hud .ph-net-row {
                min-height: 48px; display: flex; align-items: center; gap: 6px; padding: 4px 4px 4px 12px; box-sizing: border-box;
                border-radius: var(--pool-radius-sm); border: 1px solid var(--pool-overlay-line);
            }
            .pool-hud .ph-net-row.is-invite { border-color: color-mix(in srgb, var(--pool-accent) 55%, transparent); background: color-mix(in srgb, var(--pool-accent) 8%, transparent); }
            .pool-hud .ph-net-name { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .ph-net-sub { font-size: 11px; font-weight: 500; color: var(--pool-overlay-muted); white-space: normal; }
            .pool-hud .ph-net-bo { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
            .pool-hud .ph-net-bo .ph-sheet-l { flex: 1 0 100%; margin: 0; white-space: nowrap; }
            /* Match rules: a label, then a switch per rule with its line of help. */
            .pool-hud .ph-rules { display: flex; flex-direction: column; gap: 8px; }
            .pool-hud .ph-rules > .ph-sheet-l { margin: 0; }
            .pool-hud .ph-rule { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
            .pool-hud .ph-rule-t { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: 13px; font-weight: 600; }
            .pool-hud .ph-rule .pu-switch:disabled { opacity: 0.5; cursor: default; }
            .pool-hud .ph-net-bo .ph-btn { flex: 1 1 0; min-width: 0; padding: 0 6px; white-space: nowrap; }
            /* Vs CPU: PLAY over the dimmed table, until the player starts the frame. */
            .pool-hud .ph-start-scrim { display: flex; align-items: center; justify-content: center; z-index: 7; }
            .pool-hud .ph-start-scrim[hidden] { display: none; }
            .pool-hud .ph-start { display: flex; flex-direction: column; align-items: center; gap: 10px; }
            .pool-hud .ph-start-go { height: 52px; min-width: 156px; padding: 0 28px; display: inline-flex; align-items: center; justify-content: center; gap: 10px; font-size: 16px; letter-spacing: 0.12em; box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45); }
            .pool-hud .ph-start-sub { font-size: 13px; font-weight: 600; color: var(--pool-overlay-text); text-shadow: 0 1px 6px rgba(0, 0, 0, 0.6); }
            /* Online reactions: a small bubble under each player's card, and the React tray. */
            .pool-hud .ph-bubble {
                position: absolute; top: 52px; z-index: 4; max-width: calc(50% - 16px); box-sizing: border-box; padding: 5px 9px;
                border-radius: 10px; background: var(--pool-overlay-strong); border: 1px solid color-mix(in srgb, var(--pool-accent) 55%, transparent);
                color: var(--pool-overlay-text); font-size: 11px; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere;
                box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35); pointer-events: none; animation: ph-bubble-in 0.18s ease-out;
            }
            .pool-hud .ph-bubble[data-seat="1"] { left: 10px; border-top-left-radius: 3px; }
            .pool-hud .ph-bubble[data-seat="2"] { right: 10px; border-top-right-radius: 3px; }
            @keyframes ph-bubble-in { from { opacity: 0; transform: translateY(-4px) scale(0.96); } to { opacity: 1; transform: none; } }
            .pool-hud[data-layout="max"] .ph-bubble { top: 64px; font-size: 12px; max-width: 320px; }
            .pool-hud .ph-react {
                position: absolute; left: 10px; right: 10px; bottom: 10px; z-index: 6; box-sizing: border-box; padding: 8px;
                display: flex; flex-direction: column; gap: 8px; border-radius: var(--pool-radius); background: var(--pool-overlay-strong); pointer-events: auto;
            }
            .pool-hud[data-layout="max"] .ph-react { left: 50%; right: auto; width: 420px; transform: translateX(-50%); bottom: 16px; }
            .pool-hud .ph-react-quick { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 4px; }
            .pool-hud .ph-react-q {
                height: 36px; padding: 0; border-radius: var(--pool-radius-sm); border: 1px solid var(--pool-overlay-line); background: rgba(255, 255, 255, 0.04);
                color: var(--pool-overlay-text); font: 600 16px var(--pool-body, system-ui), system-ui, sans-serif; cursor: pointer;
            }
            .pool-hud .ph-react-q:hover { background: color-mix(in srgb, var(--pool-accent) 14%, transparent); }
            .pool-hud .ph-react-q:focus-visible, .pool-hud .ph-react-in:focus { outline: none; border-color: var(--pool-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--pool-accent) 20%, transparent); }
            .pool-hud .ph-react-form { display: flex; gap: 6px; }
            .pool-hud .ph-react-in {
                flex: 1 1 auto; min-width: 0; height: 36px; box-sizing: border-box; padding: 0 10px; border-radius: var(--pool-radius-sm);
                border: 1px solid var(--pool-overlay-line); background: transparent; color: var(--pool-overlay-text); font: inherit; font-size: 12px;
            }
            .pool-hud .ph-react-in::placeholder { color: var(--pool-overlay-muted); }
            .pool-hud .ph-react .ph-react-send { height: 36px; padding: 0 12px; flex-shrink: 0; font-size: 12px; color: var(--pool-overlay-text); background: rgba(255, 255, 255, 0.06); border-color: var(--pool-overlay-line); }
            .pool-hud [data-ph="reactbtn"].is-open { border-color: var(--pool-accent); }
            /* The invite takes the "New cue" notice's place; its buttons get a row of their own so
               the challenger's name and the match read in full in the widget's column. */
            .pool-hud .ph-cuenew.ph-invite { flex-wrap: wrap; row-gap: 6px; padding-bottom: 6px; z-index: 8; }
            .pool-hud .ph-invite .ph-cuenew-t { flex: 1 1 calc(100% - 52px); }
            .pool-hud .ph-invite [data-ph="invitego"] { flex: 1 1 auto; margin-left: 42px; }
            .pool-hud .ph-net-bo .ph-btn[aria-checked="true"] { border-color: var(--pool-accent); background: color-mix(in srgb, var(--pool-accent) 16%, transparent); color: var(--pool-accent-lite); }

            /* ── Tournament screens (pool-tour-ui.js) ───────────────────── */
            /* Each screen covers the panel; its body scrolls, its primary button stays pinned.
               Dialogs sit on the table in dark glass. */
            .pool-hud .pu-screen {
                position: absolute; inset: 0; z-index: 12; overflow: hidden; border-radius: var(--pool-radius);
                background: var(--pool-screen); color: var(--pool-text); color-scheme: var(--pool-scheme);
                border: 1px solid var(--pool-card-line); box-sizing: border-box;
            }
            .pool-hud .pu-screen-in { position: relative; height: 100%; box-sizing: border-box; padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 12px; }
            .pool-hud .pu-head { display: flex; align-items: center; gap: 10px; min-height: 44px; flex-shrink: 0; }
            .pool-hud .pu-head-t { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex-grow: 1; }
            .pool-hud .pu-kicker {
                font-family: var(--pool-display); font-weight: var(--pool-display-weight); text-transform: var(--pool-label-case);
                font-size: 10px; letter-spacing: 0.14em; color: var(--pool-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            }
            .pool-hud .pu-kicker.is-accent { color: var(--pool-accent-ink); }
            .pool-hud .pu-kicker.is-wide { letter-spacing: 0.2em; }
            .pool-hud .pu-title { font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 18px; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-title.is-big { font-size: 26px; }
            .pool-hud .pu-title:empty { display: none; }
            .pool-hud .pu-pill {
                display: flex; align-items: center; height: 24px; padding: 0 10px; border-radius: 12px; flex-shrink: 0; white-space: nowrap;
                border: 1px solid color-mix(in srgb, var(--pool-accent) 35%, transparent); color: var(--pool-accent-ink);
                font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 9px; letter-spacing: 0.12em;
            }
            .pool-hud .pu-body {
                flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; display: flex; flex-direction: column; gap: 14px;
                margin: 0 -6px; padding: 2px 6px; scrollbar-width: thin; scrollbar-color: var(--pool-faint) transparent; overscroll-behavior: contain;
            }
            .pool-hud .pu-body.is-center { justify-content: center; align-items: stretch; text-align: center; gap: 20px; }
            .pool-hud .pu-note { font-size: 11px; color: var(--pool-muted); }
            .pool-hud .pu-note.is-center { text-align: center; }
            .pool-hud .pu-strong { font-size: 13px; font-weight: 600; }
            .pool-hud .pu-group { display: flex; flex-direction: column; gap: 8px; flex-shrink: 0; }

            .pool-hud .pu-primary {
                flex-shrink: 0; width: 100%; height: 48px; border: 0; border-radius: var(--pool-radius-sm); cursor: pointer;
                display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0 16px; box-sizing: border-box;
                background: var(--pool-primary); color: var(--pool-primary-text);
                font-family: var(--pool-display); font-weight: var(--pool-display-weight); text-transform: var(--pool-label-case);
                font-size: 14px; letter-spacing: 0.08em; transition: filter 0.15s ease, transform 0.1s ease;
            }
            .pool-hud .pu-primary:hover { filter: brightness(1.07); }
            .pool-hud .pu-primary:active, .pool-hud .pu-btn:active, .pool-hud .pu-iconbtn:active { transform: translateY(1px); }
            .pool-hud .pu-primary.is-two { height: 56px; flex-direction: column; gap: 2px; }
            .pool-hud .pu-primary-sub {
                font-family: var(--pool-body); font-size: 11px; font-weight: 500; letter-spacing: 0; text-transform: none;
                max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            }
            .pool-hud .pu-primary.is-inline { width: auto; height: 44px; }
            .pool-hud .pu-primary.is-hot { background: var(--pool-hot-fill); color: #ffffff; }
            .pool-hud .pu-btn, .pool-hud .pu-iconbtn {
                height: 44px; border: 1px solid var(--pool-control-line); border-radius: var(--pool-radius-sm); cursor: pointer;
                background: var(--pool-control); color: var(--pool-text); font-size: 13px; font-weight: 600;
                display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0 14px; box-sizing: border-box;
                transition: background 0.15s ease, color 0.15s ease, transform 0.1s ease;
            }
            .pool-hud .pu-iconbtn { width: 44px; padding: 0; flex-shrink: 0; }
            .pool-hud .pu-btn:hover, .pool-hud .pu-iconbtn:hover { background: var(--pool-hover); color: var(--pool-hover-text); }
            .pool-hud .pu-btn.is-hot { color: var(--pool-hot-ink); border-color: rgba(var(--pool-hot-rgb), 0.5); }
            .pool-hud .pu-screen button:focus-visible, .pool-hud .pu-scrim button:focus-visible { outline: 2px solid var(--pool-accent); outline-offset: 2px; }
            .pool-hud .pu-screen button:disabled { opacity: 0.35; cursor: default; }

            /* Setup */
            .pool-hud .pu-field { display: flex; flex-direction: column; gap: 6px; flex-shrink: 0; }
            .pool-hud .pu-seg-l { font-size: 11px; font-weight: 600; color: var(--pool-muted); }
            .pool-hud .pu-input {
                width: 100%; height: 40px; box-sizing: border-box; padding: 0 12px; border-radius: var(--pool-radius-sm);
                border: 1px solid var(--pool-control-line); background: var(--pool-control); color: var(--pool-text);
                font: inherit; font-size: 13px; outline: none;
            }
            .pool-hud .pu-input::placeholder { color: var(--pool-faint); }
            .pool-hud .pu-input:focus { border-color: var(--pool-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--pool-accent) 20%, transparent); }
            .pool-hud .pu-input.is-you { padding-right: 64px; }
            .pool-hud .pu-count { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0; }
            .pool-hud .pu-count-t { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
            .pool-hud .pu-stepper { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
            .pool-hud .pu-stepper button {
                width: 36px; height: 36px; padding: 0; display: flex; align-items: center; justify-content: center; cursor: pointer;
                border: 1px solid var(--pool-control-line); border-radius: var(--pool-radius-sm); background: var(--pool-control); color: var(--pool-text);
            }
            .pool-hud .pu-stepper button:hover:not(:disabled) { background: var(--pool-hover); color: var(--pool-hover-text); }
            .pool-hud .pu-count-n { width: 32px; text-align: center; font-family: var(--pool-num); font-variant-numeric: tabular-nums; font-size: 18px; font-weight: 700; }
            .pool-hud .pu-players {
                display: flex; flex-direction: column; gap: 6px; flex-shrink: 0;
            }
            .pool-hud .pu-player { display: grid; grid-template-columns: 24px minmax(0, 1fr); align-items: center; gap: 8px; }
            .pool-hud .pu-seedl { font-family: var(--pool-num); font-variant-numeric: tabular-nums; font-size: 11px; color: var(--pool-faint); }
            .pool-hud .pu-player-in { position: relative; }
            .pool-hud .pu-you {
                position: absolute; right: 8px; top: 50%; transform: translateY(-50%); display: flex; align-items: center; gap: 4px;
                height: 20px; padding: 0 7px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--pool-accent) 40%, transparent); color: var(--pool-accent-ink);
                font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 9px; letter-spacing: 0.12em; pointer-events: none;
            }
            .pool-hud .pu-races { display: grid; gap: 8px; }
            .pool-hud .pu-race { display: flex; flex-direction: column; gap: 4px; font-size: 11px; color: var(--pool-muted); }
            .pool-hud .pu-race select {
                height: 36px; padding: 0 8px; border-radius: var(--pool-radius-sm); border: 1px solid var(--pool-control-line);
                background: var(--pool-control); color: var(--pool-text); font: inherit; font-size: 13px; cursor: pointer;
            }
            .pool-hud .pu-race select:focus-visible { outline: 2px solid var(--pool-accent); outline-offset: 2px; }
            .pool-hud .pu-seg-row { display: flex; flex-direction: column; gap: 6px; flex-shrink: 0; }
            .pool-hud .pu-seg { display: grid; gap: 2px; padding: 3px; border-radius: 11px; background: var(--pool-control); border: 1px solid var(--pool-control-line); }
            .pool-hud .pu-seg button {
                height: 30px; border: 0; border-radius: 8px; background: transparent; color: var(--pool-muted);
                font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;
            }
            .pool-hud .pu-seg button:hover { color: var(--pool-text); }
            .pool-hud .pu-seg button[aria-checked="true"] { background: var(--pool-primary); color: var(--pool-primary-text); }
            .pool-hud .pu-switch { width: 44px; height: 26px; padding: 0; border: 0; background: transparent; cursor: pointer; flex-shrink: 0; }
            .pool-hud .pu-switch > span {
                position: relative; display: block; width: 44px; height: 26px; box-sizing: border-box; border-radius: 13px;
                background: var(--pool-track); border: 1px solid var(--pool-control-line); transition: background 0.15s ease;
            }
            .pool-hud .pu-switch > span > span {
                position: absolute; left: 3px; top: 3px; width: 18px; height: 18px; border-radius: 50%;
                background: var(--pool-text); transition: transform 0.15s ease;
            }
            .pool-hud .pu-switch[aria-checked="true"] > span { background: var(--pool-accent); border-color: var(--pool-accent); }
            .pool-hud .pu-switch[aria-checked="true"] > span > span { transform: translateX(18px); background: #ffffff; }

            /* Bracket: round tabs and match cards */
            .pool-hud .pu-tabs { display: grid; gap: 2px; padding: 3px; border-radius: 11px; background: var(--pool-control); border: 1px solid var(--pool-control-line); flex-shrink: 0; }
            .pool-hud .pu-tabs button {
                height: 32px; min-width: 0; padding: 0 4px; border: 1px solid transparent; border-radius: 8px; background: transparent;
                color: var(--pool-muted); font-size: 11px; font-weight: 600; cursor: pointer;
                display: flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap; overflow: hidden;
            }
            .pool-hud .pu-tabs button svg { color: var(--pool-accent-ink); flex-shrink: 0; }
            .pool-hud .pu-tabs button[aria-selected="true"] { background: var(--pool-card); border-color: color-mix(in srgb, var(--pool-accent) 50%, transparent); color: var(--pool-text); }
            .pool-hud .pu-match {
                display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; border-radius: var(--pool-radius-sm);
                background: var(--pool-card); border: 1px solid var(--pool-card-line); flex-shrink: 0;
            }
            .pool-hud .pu-match.is-live { border-color: var(--pool-accent); box-shadow: var(--pool-glow); }
            .pool-hud .pu-match.is-next { border-color: color-mix(in srgb, var(--pool-accent) 55%, transparent); }
            .pool-hud .pu-match-h { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
            .pool-hud .pu-mrow { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; align-items: center; gap: 8px; font-size: 13px; }
            .pool-hud .pu-mseed { font-family: var(--pool-num); font-size: 11px; color: var(--pool-faint); }
            .pool-hud .pu-mname { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-mscore { font-family: var(--pool-num); font-variant-numeric: tabular-nums; font-weight: 700; }
            .pool-hud .pu-mrow.is-win .pu-mname { font-weight: 600; }
            .pool-hud .pu-mrow.is-lose { color: var(--pool-muted); }
            .pool-hud .pu-mrow.is-tbd { color: var(--pool-faint); font-style: italic; }
            .pool-hud .pu-chip {
                display: inline-flex; align-items: center; height: 16px; padding: 0 6px; border-radius: 8px; white-space: nowrap; flex-shrink: 0; box-sizing: border-box;
                border: 1px solid var(--pool-control-line); color: var(--pool-muted); background: var(--pool-screen);
                font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 8px; letter-spacing: 0.12em; font-style: normal;
            }
            .pool-hud .pu-chip.is-live { border-color: var(--pool-accent); color: var(--pool-accent-ink); }
            .pool-hud .pu-chip.is-next { border-color: color-mix(in srgb, var(--pool-accent) 50%, transparent); color: var(--pool-accent-ink); }
            .pool-hud .pu-chip.is-bye { color: var(--pool-faint); }

            /* The tree (laid out by puTree) */
            .pool-hud .pu-mini { overflow: hidden; flex-shrink: 0; }
            .pool-hud .pu-tree { position: relative; flex-shrink: 0; }
            .pool-hud .pu-tree > svg { position: absolute; left: 0; top: 0; overflow: visible; }
            .pool-hud .pu-tr-line { fill: none; stroke: var(--pool-card-line); }
            .pool-hud .pu-tr-hi { fill: none; stroke: var(--pool-accent); }
            .pool-hud .pu-tr-head {
                position: absolute; top: 0; height: 18px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
                font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 9px; letter-spacing: 0.14em; color: var(--pool-muted);
            }
            .pool-hud .pu-tr-card {
                position: absolute; box-sizing: border-box; display: flex; flex-direction: column; justify-content: center; padding: 0 8px;
                border-radius: 8px; border: 1px solid var(--pool-card-line); background: var(--pool-screen);
            }
            .pool-hud .pu-tr-card::before { content: ''; position: absolute; inset: 0; border-radius: inherit; background: var(--pool-card); pointer-events: none; }
            .pool-hud .pu-tr-card.is-path { border-color: color-mix(in srgb, var(--pool-accent) 55%, transparent); }
            .pool-hud .pu-tr-card.is-live { border-color: var(--pool-accent); box-shadow: var(--pool-glow); }
            .pool-hud .pu-tr-card.is-next { border-color: color-mix(in srgb, var(--pool-accent) 55%, transparent); }
            .pool-hud .pu-tr-card .pu-chip { position: absolute; right: 6px; top: -8px; }
            .pool-hud .pu-tr-row { position: relative; display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; align-items: center; gap: 6px; font-size: 12px; min-height: 0; flex: 1 1 0; }
            .pool-hud .pu-tr-seed { font-family: var(--pool-num); font-size: 10px; color: var(--pool-faint); }
            .pool-hud .pu-tr-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-tr-score { font-family: var(--pool-num); font-variant-numeric: tabular-nums; font-weight: 700; }
            .pool-hud .pu-tr-row.is-win .pu-tr-name { font-weight: 600; }
            .pool-hud .pu-tr-row.is-lose { color: var(--pool-muted); }
            .pool-hud .pu-tr-row.is-tbd { color: var(--pool-faint); font-style: italic; }
            .pool-hud .pu-tree.is-mini .pu-tr-card { padding: 0 5px; border-radius: 6px; }
            .pool-hud .pu-tree.is-mini .pu-tr-row { grid-template-columns: minmax(0, 1fr) auto; gap: 4px; font-size: 9px; line-height: 1; }
            .pool-hud .pu-tr-champ {
                position: absolute; box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
                padding: 0 8px; border-radius: var(--pool-radius-sm); border: 1px solid var(--pool-card-line); background: var(--pool-card); color: var(--pool-muted);
            }
            .pool-hud .pu-tr-champ.is-won { border-color: var(--pool-accent); color: var(--pool-accent-ink); box-shadow: var(--pool-glow); }
            .pool-hud .pu-tr-champ-l { font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 9px; letter-spacing: 0.14em; }
            .pool-hud .pu-tr-champ-n { max-width: 100%; font-size: 13px; font-weight: 600; color: var(--pool-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-tree.is-mini .pu-tr-champ { gap: 2px; padding: 0 4px; border-radius: 6px; }
            .pool-hud .pu-tree.is-mini .pu-tr-champ svg { width: 12px; height: 12px; }
            .pool-hud .pu-tree.is-mini .pu-tr-champ-n { font-size: 9.5px; }

            /* Match intro */
            .pool-hud .pu-round { display: flex; flex-direction: column; align-items: center; gap: 4px; }
            .pool-hud .pu-round-n { font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 22px; letter-spacing: 0.06em; }
            .pool-hud .pu-round-r { font-size: 12px; color: var(--pool-muted); }
            .pool-hud .pu-vs { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 10px; }
            .pool-hud .pu-vs-side { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
            .pool-hud .pu-vs-name { max-width: 100%; font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-vs-x { font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 13px; letter-spacing: 0.14em; color: var(--pool-faint); }
            .pool-hud .pu-avatar {
                width: 56px; height: 56px; border-radius: 50%; flex-shrink: 0; display: flex; align-items: center; justify-content: center; box-sizing: border-box;
                background: var(--pool-control); border: 1px solid var(--pool-control-line); color: var(--pool-muted);
                font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 20px;
            }
            .pool-hud .pu-avatar.is-lead { background: var(--pool-primary); color: var(--pool-primary-text); border-color: transparent; }
            .pool-hud .pu-avatar.is-small { width: 28px; height: 28px; font-size: 12px; }
            .pool-hud .pu-breaks {
                display: flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 12px; border-radius: var(--pool-radius-sm);
                background: var(--pool-card); border: 1px solid var(--pool-card-line); font-size: 12px; text-align: left;
            }
            .pool-hud .pu-breaks svg { flex-shrink: 0; }
            .pool-hud .pu-foot { display: flex; flex-direction: column; gap: 10px; flex-shrink: 0; }

            /* Match result */
            .pool-hud .pu-won {
                display: flex; flex-direction: column; gap: 12px; padding: 14px; border-radius: var(--pool-radius);
                border: 1px solid color-mix(in srgb, var(--pool-accent) 45%, transparent); background: color-mix(in srgb, var(--pool-accent) 8%, transparent); flex-shrink: 0;
            }
            .pool-hud .pu-won-top { display: flex; align-items: center; gap: 12px; }
            .pool-hud .pu-won-top .pu-avatar { width: 44px; height: 44px; font-size: 17px; }
            .pool-hud .pu-won-t { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex-grow: 1; }
            .pool-hud .pu-won-n { font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 20px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-won-s { font-family: var(--pool-num); font-variant-numeric: tabular-nums; font-size: 28px; font-weight: 700; flex-shrink: 0; }
            .pool-hud .pu-frames { display: grid; gap: 6px; }
            .pool-hud .pu-frame {
                display: flex; flex-direction: column; gap: 2px; min-width: 0; padding: 8px 10px; border-radius: var(--pool-radius-sm);
                background: var(--pool-control); border: 1px solid var(--pool-control-line); font-size: 12px;
            }
            .pool-hud .pu-frame > span:last-child { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-frame.is-win { border-color: color-mix(in srgb, var(--pool-accent) 45%, transparent); }
            /* Snooker's result: a 28 px row per frame (its points, winner first), then the high break. */
            .pool-hud .pu-frows { display: flex; flex-direction: column; gap: 4px; }
            .pool-hud .pu-frow { height: 28px; display: flex; align-items: center; gap: 10px; padding: 0 10px; border-radius: var(--pool-radius-sm); background: var(--pool-control); min-width: 0; }
            .pool-hud .pu-frow-l { min-width: 58px; flex-shrink: 0; }
            .pool-hud .pu-frow .pu-frow-l { white-space: nowrap; }
            .pool-hud .pu-frow-n { flex-grow: 1; min-width: 0; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-frow-p { font-family: var(--pool-num); font-variant-numeric: tabular-nums; font-size: 14px; font-weight: 600; flex-shrink: 0; }
            .pool-hud .pu-frow.is-lost .pu-frow-n, .pool-hud .pu-frow.is-lost .pu-frow-p { color: var(--pool-muted); font-weight: 500; }
            .pool-hud .pu-frow.is-high { background: transparent; border: 1px solid color-mix(in srgb, var(--pool-accent) 35%, transparent); }
            .pool-hud .pu-frow.is-high .pu-frow-l { color: var(--pool-accent-ink); }
            .pool-hud .pu-frow.is-high .pu-frow-p { font-weight: 700; }
            .pool-hud .pu-out {
                display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: var(--pool-radius-sm);
                background: var(--pool-card); border: 1px solid var(--pool-card-line); flex-shrink: 0;
            }
            .pool-hud .pu-out-t { flex-grow: 1; min-width: 0; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-out .pu-note { flex-shrink: 0; }

            /* Champion: a quiet rise, the run, the final bracket */
            .pool-hud .pu-champ-x { position: absolute; right: 12px; top: 12px; z-index: 1; }
            .pool-hud .pu-hero { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 10px 44px 4px; text-align: center; flex-shrink: 0; animation: pu-rise 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) both; }
            .pool-hud .pu-hero-cup { display: flex; padding: 10px; border-radius: 50%; color: var(--pool-accent-ink); background: radial-gradient(circle, color-mix(in srgb, var(--pool-accent) 20%, transparent) 0%, color-mix(in srgb, var(--pool-accent) 0%, transparent) 70%); }
            .pool-hud .pu-hero .pu-note { text-wrap: balance; }
            .pool-hud .pu-hero-n { max-width: 100%; font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 28px; line-height: 1.15; overflow-wrap: anywhere; }
            @keyframes pu-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
            .pool-hud .pu-runs { display: flex; flex-direction: column; gap: 6px; flex-shrink: 0; }
            .pool-hud .pu-run {
                display: grid; grid-template-columns: 84px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 8px 12px;
                border-radius: var(--pool-radius-sm); background: var(--pool-card); border: 1px solid var(--pool-card-line);
            }
            .pool-hud .pu-run.is-final { border-color: color-mix(in srgb, var(--pool-accent) 45%, transparent); }
            .pool-hud .pu-run-t { font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-run-t.is-muted { color: var(--pool-muted); }
            .pool-hud .pu-run-s { font-family: var(--pool-num); font-variant-numeric: tabular-nums; font-weight: 700; font-size: 13px; }
            .pool-hud .pu-champ-acts { display: flex; flex-direction: column; gap: 8px; flex-shrink: 0; }

            /* Trophy cabinet */
            .pool-hud .pu-cab { display: flex; flex-direction: column; border-radius: var(--pool-radius-sm); border: 1px solid var(--pool-card-line); overflow: hidden; flex-shrink: 0; }
            .pool-hud .pu-cab-row {
                display: grid; grid-template-columns: minmax(0, 1fr) 34px 34px 34px 46px; align-items: center; gap: 2px;
                min-height: 40px; padding: 0 12px; border-top: 1px solid var(--pool-card-line); font-size: 13px;
            }
            .pool-hud .pu-cab-row.is-head {
                min-height: 32px; border-top: 0; background: var(--pool-control); color: var(--pool-muted);
                font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 9px; letter-spacing: 0.12em;
            }
            .pool-hud .pu-cab-row.is-head > span:not(:first-child) { text-align: center; }
            .pool-hud .pu-cab-row .is-accent { color: var(--pool-accent-ink); }
            .pool-hud .pu-cab-name { display: flex; align-items: center; gap: 6px; min-width: 0; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-crown { width: 16px; flex-shrink: 0; display: flex; color: var(--pool-accent-ink); }
            .pool-hud .pu-cab-c { text-align: center; font-family: var(--pool-num); font-variant-numeric: tabular-nums; }
            .pool-hud .pu-cab-c.is-zero { color: var(--pool-faint); }
            .pool-hud .pu-cab-t { text-align: center; font-family: var(--pool-num); font-variant-numeric: tabular-nums; font-weight: 700; color: var(--pool-accent-ink); }
            .pool-hud .pu-empty { padding: 18px 14px; font-size: 12px; color: var(--pool-muted); text-align: center; border-top: 1px solid var(--pool-card-line); }
            .pool-hud .pu-recents { display: flex; flex-direction: column; gap: 6px; }
            .pool-hud .pu-recent {
                display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 8px 12px;
                border-radius: var(--pool-radius-sm); background: var(--pool-card); border: 1px solid var(--pool-card-line);
            }
            .pool-hud .pu-recent-s {
                width: 28px; height: 28px; border-radius: 8px; display: flex; align-items: center; justify-content: center;
                background: var(--pool-control); font-family: var(--pool-num); font-weight: 700; font-size: 12px;
            }
            .pool-hud .pu-recent-t { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
            .pool-hud .pu-recent-t > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-recent-c { display: flex; align-items: center; gap: 5px; max-width: 120px; font-size: 12px; font-weight: 600; color: var(--pool-accent-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-recent-c svg { flex-shrink: 0; }

            /* Resume, abandon and pause: on the table, like the frame-over dialog */
            .pool-hud .pu-scrim {
                position: absolute; inset: 0; z-index: 13; border-radius: var(--pool-radius); display: flex; align-items: center; justify-content: center;
                background: rgba(7, 9, 10, 0.62); backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px);
            }
            .pool-hud .pu-dlg {
                width: min(320px, calc(100% - 32px)); box-sizing: border-box; padding: 20px; border-radius: var(--pool-radius);
                background: var(--pool-overlay-strong); border: 1px solid color-mix(in srgb, var(--pool-accent) 45%, transparent); color: var(--pool-overlay-text);
                box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55); display: flex; flex-direction: column; gap: 14px;
            }
            .pool-hud .pu-dlg.is-hot { border-color: rgba(var(--pool-hot-rgb), 0.5); background: var(--pool-hot-edge) left top / 4px 100% no-repeat, var(--pool-overlay-strong); }
            .pool-hud .pu-dlg-icon { width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--pool-accent) 14%, transparent); color: var(--pool-accent); }
            .pool-hud .pu-dlg.is-hot .pu-dlg-icon { background: rgba(var(--pool-hot-rgb), 0.16); color: var(--pool-hot); }
            .pool-hud .pu-dlg-t { display: flex; flex-direction: column; gap: 4px; }
            .pool-hud .pu-dlg-title { font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 20px; line-height: 1.2; overflow-wrap: anywhere; }
            .pool-hud .pu-dlg .pu-kicker, .pool-hud .pu-dlg .pu-note { color: var(--pool-overlay-muted); }
            .pool-hud .pu-dlg .pu-note { font-size: 12px; }
            .pool-hud .pu-dlg-score {
                display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 10px; padding: 10px 12px;
                border-radius: var(--pool-radius-sm); background: rgba(255, 255, 255, 0.06); font-size: 13px; font-weight: 600;
            }
            .pool-hud .pu-dlg-score > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .pu-dlg-score > span:last-child { text-align: right; }
            .pool-hud .pu-dlg-n { font-family: var(--pool-num); font-variant-numeric: tabular-nums; font-size: 20px; font-weight: 700; }
            .pool-hud .pu-dlg-acts { display: flex; flex-direction: column; gap: 8px; }
            .pool-hud .pu-dlg .pu-btn { color: var(--pool-overlay-text); background: transparent; border-color: var(--pool-overlay-line); }
            .pool-hud .pu-dlg .pu-btn:hover { background: rgba(255, 255, 255, 0.08); color: var(--pool-overlay-text); }
            .pool-hud .pu-dlg .pu-btn.is-hot { color: var(--pool-hot-lite); border-color: rgba(var(--pool-hot-rgb), 0.5); }

            /* Max: the bracket and champion have full layouts; the rest keep the column, centred. */
            .pool-hud[data-layout="max"] .pu-screen { border-radius: 18px; border: 0; }
            .pool-hud[data-layout="max"] .pu-screen-in:not(.is-max) { width: 456px; margin: 0 auto; padding: 24px 8px; }
            .pool-hud[data-layout="max"] .pu-screen-in.is-max { padding: 0; gap: 16px; }
            .pool-hud .pu-maxhead { height: 64px; display: flex; align-items: center; gap: 28px; flex-shrink: 0; padding: 0 20px; }
            .pool-hud .pu-maxhead .pu-head-t { flex-grow: 0; min-width: 240px; }
            .pool-hud .pu-legend { display: flex; align-items: center; gap: 18px; font-size: 12px; color: var(--pool-muted); flex-grow: 1; min-width: 0; overflow: hidden; }
            .pool-hud .pu-legend > span { display: flex; align-items: center; gap: 7px; white-space: nowrap; }
            .pool-hud .pu-legend-line { display: inline-block; width: 20px; height: 2px; border-radius: 1px; background: var(--pool-accent); }
            .pool-hud .pu-maxacts { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
            .pool-hud .pu-maxacts .pu-primary { max-width: 440px; }
            .pool-hud .pu-maxtree { flex: 1 1 auto; min-height: 0; overflow: hidden; }
            .pool-hud[data-layout="max"] .pu-screen-in.is-max.is-champ { padding: 32px 40px; }
            .pool-hud .pu-champ-grid { display: grid; grid-template-columns: 420px minmax(0, 1fr); gap: 40px; align-items: center; height: 100%; }
            .pool-hud .pu-champ-l { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
            .pool-hud .pu-champ-r { display: flex; align-items: center; justify-content: center; min-width: 0; }
            .pool-hud .pu-mini.is-big { overflow: visible; }
            .pool-hud[data-layout="max"] .pu-hero-n { font-size: 40px; }
            .pool-hud[data-layout="max"] .pu-dlg { width: 380px; }

            /* Cyberpunk: the corner cut on buttons, the glow on text, as the HUD */
            .retro-theme .pool-hud .pu-primary, .retro-theme .pool-hud .pu-btn, .retro-theme .pool-hud .pu-iconbtn,
            .retro-theme .pool-hud .pu-stepper button {
                clip-path: polygon(7px 0, 100% 0, 100% 100%, 0 100%, 0 7px);
            }
            .retro-theme .pool-hud .pu-btn, .retro-theme .pool-hud .pu-iconbtn { border-color: var(--rt-border-strong); text-shadow: var(--rt-glow-soft); }
            .retro-theme .pool-hud .pu-screen { border-color: var(--rt-border); }
            @container pool-hud (max-width: 359px) {
                .pool-hud .pu-screen-in { padding: 12px; gap: 10px; }
                .pool-hud .pu-title { font-size: 16px; }
                .pool-hud .pu-run { grid-template-columns: 76px minmax(0, 1fr) auto; gap: 8px; padding: 8px 10px; }
                .pool-hud .pu-cab-row { grid-template-columns: minmax(0, 1fr) 28px 28px 28px 40px; padding: 0 10px; }
                .pool-hud .pu-tabs button { font-size: 10px; }
                .pool-hud .ph-sheet-mode { font-size: 11px; }
            }

            /* ── Snooker ────────────────────────────────────────────────── */
            /* data-game="snooker": a tighter rhythm for the tracker row, scored cards, colour
               chips, frame stats and concede. Ball colours are set inline from the renderer's. */
            .pool-hud:not([data-game="snooker"]):not([data-game="quick"]) .ph-l3, .pool-hud:not([data-game="snooker"]):not([data-game="quick"]) .ph-score { display: none; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"]) .ph-tag, .pool-hud:is([data-game="snooker"], [data-game="quick"]) .ph-group, .pool-hud:is([data-game="snooker"], [data-game="quick"]) .ph-open { display: none !important; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="compact"] { gap: 8px; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"]) .ph-cards { grid-template-columns: minmax(0, 1fr) 44px minmax(0, 1fr); gap: 6px; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"]) .ph-frames-n { font-size: 20px; }
            .pool-hud[data-game="snooker"] .ph-foot, .pool-hud[data-game="snooker"] .ph-handoff, .pool-hud[data-game="quick"][data-layout="max"] :is(.ph-foot, .ph-handoff) { height: 48px; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="compact"] .ph-card {
                display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto auto auto;
                column-gap: 8px; row-gap: 3px; align-content: center; justify-items: start;
            }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="compact"] .ph-card[data-seat="2"] { grid-template-columns: auto minmax(0, 1fr); justify-items: end; text-align: right; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="compact"] .ph-card-top { grid-column: 1; grid-row: 1; min-width: 0; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="compact"] .ph-rec { grid-column: 1; grid-row: 2; font-size: 10px; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="compact"] .ph-l3 { grid-column: 1; grid-row: 3; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="compact"] .ph-card[data-seat="2"] :is(.ph-card-top, .ph-rec, .ph-l3) { grid-column: 2; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="compact"] .ph-score { grid-column: 2; grid-row: 1 / 4; align-self: center; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="compact"] .ph-card[data-seat="2"] .ph-score { grid-column: 1; }
            .pool-hud .ph-l3 { min-height: 11px; font-size: 9px; color: var(--pool-accent-ink); white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .ph-l3.is-hot { color: var(--pool-hot-ink); }
            .pool-hud .ph-l3-short { display: none; }
            @container pool-hud (max-width: 359px) {
                .pool-hud .ph-l3-long { display: none; }
                .pool-hud .ph-l3-short { display: inline; }
            }
            .pool-hud .ph-score { font-size: 28px; font-weight: 700; line-height: 1; }
            .pool-hud .ph-card.is-active .ph-score { color: var(--pool-accent-ink); }
            .retro-theme .pool-hud .ph-l3 { font-family: var(--pool-num); letter-spacing: 0.08em; font-size: 10px; }

            /* The tracker row (20 px): reds, the colours (the ball on ringed), points left. */
            .pool-hud .ph-track { height: 20px; flex-shrink: 0; display: flex; align-items: center; gap: 8px; padding: 0 4px; min-width: 0; }
            .pool-hud .ph-track-reds { display: flex; align-items: center; gap: 5px; font-size: 10px; letter-spacing: 0.12em; white-space: nowrap; }
            .pool-hud .ph-track-red { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
            .pool-hud .ph-track-red.is-down { opacity: 0.22; }
            .pool-hud .ph-track-dots { display: flex; align-items: center; gap: 4px; }
            .pool-hud .ph-track-dot { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; transition: opacity 0.25s ease; }
            .pool-hud .ph-track-dot.is-down { opacity: 0.22; }
            .pool-hud .ph-track-dot.is-on { box-shadow: 0 0 0 1.5px var(--pool-card-line), 0 0 0 3px var(--pool-accent); }
            .pool-hud .ph-track-gap { flex-grow: 1; }
            .pool-hud .ph-track-snk {
                display: flex; align-items: center; height: 18px; padding: 0 7px; border-radius: 9px; white-space: nowrap;
                background: rgba(var(--pool-hot-rgb), 0.16); border: 1px solid rgba(var(--pool-hot-rgb), 0.7); color: var(--pool-hot-ink); font-size: 9px; letter-spacing: 0.1em;
            }
            /* Concede keeps the drawn 20 px look with a 44 px target (an invisible pad above and below). */
            .pool-hud .ph-track-concede {
                position: relative; height: 20px; padding: 0 8px; border-radius: 10px; cursor: pointer; flex-shrink: 0;
                background: var(--pool-control); border: 1px solid var(--pool-control-line); color: var(--pool-text); font-size: 11px; font-weight: 600;
            }
            .pool-hud .ph-track-concede::after { content: ''; position: absolute; left: 0; right: 0; top: -12px; bottom: -12px; }
            .pool-hud .ph-track-concede:hover { background: var(--pool-hover); color: var(--pool-hover-text); }
            .pool-hud .ph-track-rem { font-size: 10px; letter-spacing: 0.12em; color: var(--pool-muted); white-space: nowrap; }
            .pool-hud .ph-track > * { flex-shrink: 0; }
            .pool-hud .ph-track > .ph-track-gap { flex-shrink: 1; }
            /* With SNOOKERS REQ. and Concede in the row, reds shrink to "● × 2"; in the column the colour dots go too. */
            .pool-hud[data-layout="compact"] .ph-track.is-snk { gap: 6px; padding: 0 2px; }
            .pool-hud[data-layout="compact"] .ph-track.is-snk .ph-track-word { display: none; }
            /* Cyberpunk's wider label face needs 12 px more than the row has: its dots give way too. */
            .retro-theme .pool-hud[data-layout="compact"] .ph-track.is-snk .ph-track-dots { display: none; }
            @container pool-hud (max-width: 359px) {
                .pool-hud .ph-track.is-snk .ph-track-dots { display: none; }
                .pool-hud .ph-track { gap: 6px; padding: 0 2px; }
            }

            /* The colour chips (160 px card, bottom right): 44 px rows, 30 px balls with their value. */
            .pool-hud .ph-chips {
                right: 10px; bottom: 10px; width: 160px; box-sizing: border-box; padding: 8px 8px 10px; border-radius: var(--pool-radius);
                display: flex; flex-direction: column; gap: 4px; pointer-events: auto;
            }
            .pool-hud .ph-chips.is-set, .pool-hud .ph-chips.is-power { border-color: color-mix(in srgb, var(--pool-accent) 55%, transparent); }
            .pool-hud .ph-chips.is-hot { border-color: rgba(var(--pool-hot-rgb), 0.6); }
            .pool-hud .ph-chips-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-auto-rows: 44px; }
            .pool-hud .ph-chip { height: 44px; padding: 0; border: 0; background: transparent; display: flex; align-items: center; justify-content: center; cursor: pointer; }
            .pool-hud .ph-chip span {
                width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
                font-family: var(--pool-num); font-size: 14px; font-weight: 700; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25);
            }
            .pool-hud .ph-chip[aria-checked="true"] span { box-shadow: 0 0 0 2px var(--pool-overlay-strong), 0 0 0 4px var(--pool-accent); }
            .pool-hud .ph-chip:disabled { cursor: default; }
            .pool-hud .ph-chip:disabled span { opacity: 0.22; }
            /* The grey "?": no colour nominated yet (folded), or follow the aim (open). */
            .pool-hud .ph-chip-q span { background: var(--pool-track); color: var(--pool-overlay-muted); box-shadow: inset 0 0 0 1px var(--pool-overlay-muted); }
            .pool-hud .ph-chips-cap { text-align: center; font-size: 12px; font-weight: 600; color: var(--pool-overlay-text); white-space: nowrap; }
            .pool-hud .ph-chips.is-set .ph-chips-cap, .pool-hud .ph-chips.is-power .ph-chips-cap { color: var(--pool-accent-lite); }
            .pool-hud .ph-chips.is-hot .ph-chips-cap { color: var(--pool-hot-lite); }
            .pool-hud .ph-chips.is-call { border-color: color-mix(in srgb, var(--pool-accent) 60%, transparent); }
            .pool-hud .ph-chips.is-call .ph-chips-cap { color: var(--pool-accent-lite); }
            /* Folded with a call to make (3D): the pocket map beside the chip, the caption under
               them in compact (a 144 x 78 card, gauge stepped up over it); Max keeps a row. */
            .pool-hud .ph-chips-pad { flex-shrink: 0; }
            .pool-hud[data-layout="compact"] .ph-chips[data-fold][data-pad] {
                display: grid; grid-template-columns: auto auto; grid-template-areas: "chip pad" "cap cap"; align-items: center; justify-items: center; gap: 2px 6px; padding: 5px 8px 6px;
            }
            .pool-hud[data-layout="compact"] .ph-chips[data-fold][data-pad] .ph-chips-grid { grid-area: chip; }
            .pool-hud[data-layout="compact"] .ph-chips[data-fold][data-pad] .ph-chips-cap { grid-area: cap; }
            .pool-hud[data-layout="compact"] .ph-chips[data-fold][data-pad] .ph-chips-pad { grid-area: pad; }

            /* Folded once nominated: that chip and the caption in a row; the chip reopens the six. */
            .pool-hud .ph-chips[data-fold] { width: max-content; flex-direction: row; align-items: center; gap: 4px; padding: 6px 14px 6px 6px; }
            .pool-hud .ph-chips[data-fold] .ph-chips-grid { display: flex; }
            .pool-hud .ph-chips[data-fold] .ph-chip { width: 44px; }
            .pool-hud .ph-chips[data-fold] .ph-chip:not([aria-checked="true"]) { display: none; }

            /* The frame-over dialog: tighter, with SCORE and HIGH BREAK two up. */
            .pool-hud:is([data-game="snooker"], [data-game="quick"]) .ph-dialog { padding: 16px; gap: 10px; }
            .pool-hud .ph-dialog-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
            .pool-hud .ph-dialog-stat { padding: 8px 12px; border-radius: var(--pool-radius-sm); background: rgba(255, 255, 255, 0.06); display: flex; flex-direction: column; gap: 2px; min-width: 0; }
            .pool-hud .ph-dialog-stat-l { font-size: 9px; letter-spacing: 0.14em; color: var(--pool-overlay-muted); }
            /* A long name under HIGH BREAK wraps rather than being cut; the widget's column takes it smaller. */
            .pool-hud .ph-dialog-stat-v { font-size: 18px; font-weight: 600; overflow-wrap: anywhere; }
            @container pool-hud (max-width: 359px) { .pool-hud .ph-dialog-stat-v { font-size: 15px; } }

            /* Concede the frame?: an alert dialog, CONCEDE hot. */
            .pool-hud .ph-dialog.is-alert { width: min(300px, calc(100% - 32px)); padding: 20px; gap: 14px; border-color: rgba(var(--pool-hot-rgb), 0.55); background: var(--pool-hot-edge) left top / 4px 100% no-repeat, var(--pool-overlay-strong); }
            .pool-hud .ph-dialog.is-alert .ph-dialog-icon { color: var(--pool-hot); }
            .pool-hud .ph-cdlg-t { display: flex; flex-direction: column; gap: 6px; }
            .pool-hud .ph-cdlg-t .ph-dialog-title { font-size: 22px; line-height: 1.15; }
            .pool-hud .ph-primary.is-hot { background: var(--pool-hot-fill); color: #ffffff; font-size: 14px; }

            /* Max. */
            .pool-max-frame.is-snooker { --pt: 12px; --pb: 16px; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="max"] { gap: 8px; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="max"] .ph-frames { width: 80px; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="max"] .ph-frames-n { font-size: 28px; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="max"] .ph-card { width: 250px; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="max"] .ph-card-top { flex-direction: column; align-items: flex-start; gap: 3px; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="max"] .ph-card[data-seat="2"] .ph-card-top { flex-direction: column; align-items: flex-end; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="max"] .ph-card-body { gap: 3px; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="max"] .ph-l3 { font-size: 10px; min-height: 12px; }
            .pool-hud:is([data-game="snooker"], [data-game="quick"])[data-layout="max"] .ph-score { font-size: 34px; }
            .pool-hud[data-game="quick"][data-layout="max"] .ph-view { margin-top: 28px; }
            .pool-hud[data-layout="max"] .ph-track { justify-content: center; gap: 16px; }
            .pool-hud[data-layout="max"] .ph-track-gap { display: none; }
            .pool-hud[data-layout="max"] .ph-track-reds, .pool-hud[data-layout="max"] .ph-track-rem { font-size: 11px; }
            .pool-hud[data-layout="max"] .ph-track-red { width: 10px; height: 10px; }
            .pool-hud[data-layout="max"] .ph-track-dots { gap: 6px; }
            .pool-hud[data-layout="max"] .ph-track-dot { width: 11px; height: 11px; }
            .pool-hud[data-layout="max"] .ph-chips { right: 16px; bottom: 16px; }
            .pool-hud[data-layout="max"] .ph-chip span { width: 42px; height: 42px; font-size: 18px; }
            .pool-hud[data-layout="max"] .ph-chips-cap { font-size: 14px; }

                        /* Max: the chips and the call card in rows. ⚙️ Max View "bars" lays the table between two bars that take the controls. */
            .pool-hud[data-layout="max"] .ph-mini { flex-direction: row; gap: 10px; padding: 3px 6px 3px 14px; }
            .pool-hud[data-layout="max"] .ph-mini-cap { font-size: 13px; }
            .pool-hud[data-layout="max"][data-bars] { --ph-bar-t: 60px; --ph-bar-b: 68px; }
            .pool-hud[data-layout="max"][data-bars] .ph-canvas, .pool-hud[data-layout="max"][data-bars] .ph-gl { top: var(--ph-bar-t); height: calc(100% - var(--ph-bar-t) - var(--ph-bar-b)); }
            .pool-hud[data-layout="max"][data-bars] .ph-view .ph-layer { background: none; }
            .pool-hud[data-layout="max"][data-bars] .ph-bihnote { margin-top: var(--ph-bar-t); }
            .pool-hud[data-layout="max"][data-bars] :is(.ph-cam, .ph-pill) { top: 15px; }
            .pool-hud[data-layout="max"][data-bars] .ph-lean { top: calc(var(--ph-bar-t) + 20px); }
            .pool-hud[data-layout="max"][data-bars] .ph-spin { bottom: 10px; }
            .pool-hud[data-layout="max"][data-bars] .ph-hint { bottom: 16px; }
            .pool-hud[data-layout="max"][data-bars] .ph-view .ph-keys { bottom: 4px; }
            .pool-hud[data-layout="max"][data-bars] .ph-view:is(.is-nominating, .is-calling) .ph-keys { right: 380px; }
            .pool-hud[data-layout="max"][data-bars] .ph-view :is(.ph-mini, .ph-chips) { bottom: 6px; }
            .pool-hud[data-layout="max"][data-bars] .ph-view .ph-spinpop { bottom: calc(var(--ph-bar-b) + 8px); }
            .pool-hud[data-layout="max"][data-bars] .ph-view .ph-replace { left: 200px; right: auto; bottom: 19px; transform: none; }

            /* The pool panel's title (poolRenderTitle): 🎱 | 🔴, the game on the table lit, then its name.
               The 8-ball is black: fainter than 0.6 and it disappears on the dark panel. */
            .pool-cue-switch { display: inline-flex; align-items: center; gap: 2px; padding: 2px; margin-right: 8px; vertical-align: middle; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.18); background: rgba(255, 255, 255, 0.06); font: inherit; line-height: 1; cursor: pointer; }
            .pool-cue-opt { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 20px; border-radius: 999px; font-size: 0.8rem; opacity: 0.6; transition: background 0.2s ease, opacity 0.2s ease; }
            .pool-cue-opt.is-on { opacity: 1; background: color-mix(in srgb, var(--aurora-5) 45%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--aurora-6) 70%, transparent); }
            .pool-cue-switch:hover .pool-cue-opt:not(.is-on) { opacity: 0.85; }
            .pool-cue-switch:focus-visible { outline: 2px solid color-mix(in srgb, var(--aurora-6) 90%, transparent); outline-offset: 2px; }
            .pool-cue-name { vertical-align: middle; }
            @media (prefers-color-scheme: light) {
                .attendance-summary:not(.retro-theme) .pool-cue-switch { border-color: rgba(0, 0, 0, 0.14); background: rgba(0, 0, 0, 0.04); }
                .attendance-summary:not(.retro-theme) .pool-cue-opt.is-on { background: color-mix(in srgb, var(--aurora-5) 20%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--aurora-5) 55%, transparent); }
            }
            /* ── The cue collection ─────────────────────────────────────── */
            /* Dark glass over the panel, as the Game mode sheet; Max centres it as a column. */
            .pool-hud .ph-cues { position: absolute; inset: 0; z-index: 9; box-sizing: border-box; padding: 12px; display: flex; flex-direction: column; gap: 8px; overflow: hidden; border-radius: var(--pool-radius); background: var(--pool-overlay-strong); border: 1px solid var(--pool-overlay-line); color: var(--pool-overlay-text); }
            .pool-hud[data-layout="max"] .ph-cues { inset: 72px auto 16px 50%; width: min(520px, calc(100% - 32px)); transform: translateX(-50%); box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55); }
            .pool-hud .ph-cues-head { flex-shrink: 0; min-height: 44px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
            .pool-hud .ph-cues-t, .pool-hud .ph-cue-t { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex-grow: 1; }
            .pool-hud .ph-cues-t { padding-left: 4px; }
            .pool-hud .ph-cues-title { font-family: var(--pool-display); font-weight: var(--pool-display-weight); font-size: 18px; }
            .pool-hud .ph-cues-sub, .pool-hud .ph-cue-d, .pool-hud .ph-cue-lv, .pool-hud .ph-cues-foot { font-size: 11px; color: var(--pool-overlay-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .ph-cues-foot { flex-shrink: 0; white-space: normal; padding: 2px 4px; }
            /* A locked cue's goal is the point of its card: it wraps rather than cut off. */
            .pool-hud .is-locked .ph-cue-d { white-space: normal; }
            .pool-hud .ph-cues-head .ph-btn { width: 44px; height: 44px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; padding: 0; color: var(--pool-overlay-text); background: transparent; border-color: var(--pool-overlay-line); }
            .pool-hud .ph-cues-filter { flex-shrink: 0; display: flex; gap: 6px; padding-left: 4px; }
            .pool-hud .ph-cues-filter .ph-btn { height: 32px; padding: 0 12px; font-size: 11px; color: var(--pool-overlay-text); background: transparent; border-color: var(--pool-overlay-line); }
            .pool-hud .ph-cues-filter .ph-btn[aria-pressed="true"] { border-color: var(--pool-accent); color: var(--pool-accent); }
            .pool-hud .ph-cues-filter .ph-btn:hover { background: var(--pool-hover); color: var(--pool-hover-text); }
            .pool-hud .ph-cues-list { flex-grow: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; scrollbar-width: thin; scrollbar-color: var(--pool-overlay-line) transparent; }
            .pool-hud .ph-cue-card { flex-shrink: 0; padding: 8px; display: flex; flex-direction: column; gap: 6px; border-radius: var(--pool-radius); border: 1px solid var(--pool-overlay-line); background: rgba(255, 255, 255, 0.04); }
            .pool-hud .ph-cue-card.is-eq, .pool-hud .ph-cue-card.is-hero { border-color: color-mix(in srgb, var(--pool-accent) 45%, transparent); }
            .pool-hud .ph-cue-card.is-just { border-color: color-mix(in srgb, var(--pool-accent) 80%, transparent); }
            /* The cues are materials: the same in every theme, on a dark strip. */
            .pool-hud .ph-cue-cv { display: block; width: 100%; height: 24px; border-radius: 10px; background: rgba(0, 0, 0, 0.28); }
            .pool-hud .ph-cue-show { display: flex; flex-direction: column; gap: 4px; padding: 4px 0; border-radius: 10px; background: rgba(0, 0, 0, 0.28); }
            .pool-hud .ph-cue-show .ph-cue-cv { background: none; }
            .pool-hud .ph-cue-cv.is-detail { height: 30px; }
            .pool-hud .ph-cue-cv.is-full { height: 18px; }
            .pool-hud .ph-cue-card.is-locked .ph-cue-cv { opacity: 0.5; }
            .pool-hud .ph-cue-row { min-height: 44px; display: flex; align-items: center; gap: 10px; }
            .pool-hud .ph-cue-row.is-head { min-height: 32px; }
            .pool-hud .ph-cue-icon { width: 32px; height: 32px; flex-shrink: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--pool-accent) 14%, transparent); color: var(--pool-accent-lite); }
            .pool-hud .is-locked .ph-cue-icon { background: rgba(255, 255, 255, 0.06); color: var(--pool-overlay-muted); }
            .pool-hud .ph-cue-n { display: flex; align-items: center; gap: 6px; font-family: var(--pool-display); font-size: 15px; font-weight: 600; white-space: nowrap; }
            .pool-hud .ph-cue-tag { flex-shrink: 0; height: 32px; padding: 0 10px; display: flex; align-items: center; gap: 5px; border-radius: var(--pool-radius-sm); font-size: 10px; letter-spacing: 0.12em; color: var(--pool-accent-lite); background: color-mix(in srgb, var(--pool-accent) 12%, transparent); }
            .pool-hud .ph-cue-tag.is-lock { padding: 0 4px; background: transparent; color: var(--pool-overlay-muted); }
            .pool-hud .ph-cue-new { height: 16px; padding: 0 6px; display: inline-flex; align-items: center; border-radius: 8px; font-size: 8px; letter-spacing: 0.12em; border: 1px solid color-mix(in srgb, var(--pool-accent) 55%, transparent); color: var(--pool-accent-lite); }
            /* Rarity in 8 Ball Pool's colours: Common grey, Rare blue, Epic purple, Legendary gold. */
            .pool-hud .ph-cue-rar { font-size: 8px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--pool-overlay-muted); }
            .pool-hud .ph-cue-rar[data-rarity="rare"] { color: #6CB4F5; }
            .pool-hud .ph-cue-rar[data-rarity="epic"] { color: #C18CF7; }
            .pool-hud .ph-cue-rar[data-rarity="legendary"] { color: #F5C542; }
            .pool-hud .ph-cue-eq { flex-shrink: 0; height: 44px; min-width: 76px; padding: 0 14px; font-size: 13px; color: var(--pool-overlay-text); background: rgba(255, 255, 255, 0.06); border-color: var(--pool-overlay-line); }
            /* Four 10-step bars: filled to the cue's level, outlined to level 5. */
            .pool-hud .ph-cue-bars { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 14px; }
            .pool-hud .ph-cue-bar { display: flex; align-items: center; gap: 6px; }
            .pool-hud .ph-cue-bar .ph-label { width: 38px; flex-shrink: 0; font-size: 9px; letter-spacing: 0.1em; color: var(--pool-overlay-muted); }
            .pool-hud .ph-cue-segs { flex-grow: 1; display: flex; gap: 2px; }
            .pool-hud .ph-cue-segs i { flex: 1; height: 6px; border-radius: 2px; background: rgba(255, 255, 255, 0.1); }
            .pool-hud .ph-cue-segs i.up { background: transparent; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--pool-accent) 60%, transparent); }
            .pool-hud .ph-cue-segs i.on { background: var(--pool-accent); }
            .pool-hud .ph-cue-bar .ph-num { width: 16px; text-align: right; font-size: 11px; font-weight: 600; }
            .pool-hud .ph-cue-just { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--pool-accent-lite); }
            /* What the next level adds, under the progress line. */
            .pool-hud .ph-cue-next { display: block; font-size: 11px; font-weight: 600; color: var(--pool-accent-lite); }
            .pool-hud .ph-cue-perk { display: block; font-size: 11px; font-weight: 600; line-height: 15px; color: var(--pool-accent-lite); }
            /* Cyberpunk's panel colour is see-through: the collection sits on its screen instead. */
            .retro-theme .pool-hud .ph-cues { background: var(--pool-screen); }
            .retro-theme .pool-hud .ph-cues, .retro-theme .pool-hud .ph-cue-card, .retro-theme .pool-hud .ph-cue-cv, .retro-theme .pool-hud .ph-cue-show,
            .retro-theme .pool-hud .ph-cue-tag, .retro-theme .pool-hud .ph-cue-segs i { border-radius: 0; }
            /* ── Controls help: the cue collection's panel, rows of keycaps ── */
            .pool-hud .ph-ctrls .ph-cues-list { gap: 12px; padding-bottom: 4px; }
            .pool-hud .ph-ctrl-sec { flex-shrink: 0; padding: 8px 10px; border-radius: var(--pool-radius); border: 1px solid var(--pool-overlay-line); background: rgba(255, 255, 255, 0.04); }
            .pool-hud .ph-ctrl-h { font-size: 9px; letter-spacing: 0.14em; color: var(--pool-accent-lite); margin-bottom: 4px; }
            .pool-hud .ph-ctrl-row { min-height: 32px; display: grid; grid-template-columns: 112px minmax(0, 1fr); align-items: center; gap: 10px; }
            .pool-hud .ph-ctrl-row + .ph-ctrl-row { border-top: 1px solid var(--pool-overlay-line); }
            .pool-hud .ph-ctrl-k { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; }
            .pool-hud .ph-ctrl-t { font-size: 12px; line-height: 1.35; color: var(--pool-overlay-text); padding: 4px 0; }
            .pool-hud .ph-ctrl-t b { font-weight: 600; }
            .pool-hud .ph-kbd { min-width: 24px; height: 24px; box-sizing: border-box; padding: 0 6px; display: inline-flex; align-items: center; justify-content: center; border-radius: 6px; border: 1px solid var(--pool-overlay-line); border-bottom-width: 2px; background: rgba(255, 255, 255, 0.07); color: var(--pool-overlay-text); font: 600 11px/1 var(--pool-num); white-space: nowrap; }
            .pool-hud .ph-kbd.is-mouse { padding: 0 3px; color: var(--pool-accent-lite); }
            .pool-hud .ph-kbd-j { font-size: 10px; color: var(--pool-overlay-muted); }
            .retro-theme .pool-hud .ph-ctrls { background: var(--pool-screen); }
            .retro-theme .pool-hud .ph-ctrl-sec, .retro-theme .pool-hud .ph-kbd, .retro-theme .pool-hud .ph-helpq { border-radius: 0; }
            /* "New cue": over the table, below the camera toggle, until equipped or dismissed. */
            .pool-hud .ph-cuenew { left: 10px; right: 10px; top: 50px; box-sizing: border-box; padding: 6px 6px 6px 12px; display: flex; align-items: center; gap: 10px; border-radius: var(--pool-radius); background: var(--pool-overlay-strong); border-color: color-mix(in srgb, var(--pool-accent) 60%, transparent); box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45); pointer-events: auto; z-index: 3; }
            .pool-hud[data-layout="max"] .ph-cuenew { left: 16px; right: auto; top: 16px; width: 420px; }
            .pool-hud .ph-cuenew-i { width: 32px; height: 32px; flex-shrink: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--pool-accent) 16%, transparent); color: var(--pool-accent); }
            .pool-hud .ph-cuenew-t { flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .pool-hud .ph-cuenew-t .ph-label { font-size: 9px; letter-spacing: 0.14em; color: var(--pool-accent-lite); }
            .pool-hud .ph-cuenew .ph-btn { flex-shrink: 0; height: 44px; padding: 0 14px; font-size: 12px; color: var(--pool-overlay-text); background: rgba(255, 255, 255, 0.06); border-color: var(--pool-overlay-line); }
            .pool-hud .ph-cuenew .ph-btn.is-icon { width: 44px; padding: 0; display: flex; align-items: center; justify-content: center; }
            /* The header's cue pill, in the host's scoreboard (Max has its own button). */
            .pool-cue-pill { display: inline-flex; align-items: center; gap: 5px; height: 26px; max-width: 128px; padding: 0 10px; box-sizing: border-box; border-radius: 13px; border: 1px solid rgba(255, 255, 255, 0.16); background: rgba(255, 255, 255, 0.06); color: inherit; font: inherit; font-size: 0.75rem; font-weight: 600; white-space: nowrap; cursor: pointer; }
            .pool-cue-pill span { overflow: hidden; text-overflow: ellipsis; }
            .pool-cue-pill svg { flex-shrink: 0; }
            .pool-cue-pill:hover { background: rgba(255, 255, 255, 0.12); }
            .pool-cue-pill:focus-visible { outline: 2px solid color-mix(in srgb, var(--aurora-6) 90%, transparent); outline-offset: 2px; }
            .attendance-summary.retro-theme .pool-cue-pill { border-radius: 0; border-color: var(--rt-border); background: var(--rt-panel-strong); }
            @media (prefers-color-scheme: light) {
                .attendance-summary:not(.retro-theme) .pool-cue-pill { border-color: rgba(0, 0, 0, 0.14); background: rgba(0, 0, 0, 0.04); }
                .attendance-summary:not(.retro-theme) .pool-cue-pill:hover { background: rgba(0, 0, 0, 0.08); }
            }

                        /* ── In the corners, and 2D's rails ─────────────────────────── */
            .pool-hud .ph-view .ph-mini { right: var(--e); bottom: var(--e); }
            .pool-hud .ph-view .ph-spinpop { left: var(--e); bottom: calc(var(--e) + 42px); }
            .pool-hud[data-layout="max"] .ph-view .ph-spinpop { bottom: calc(var(--e) + 62px); }
            /* Snooker's colour chips: one row of small balls, the caption beside them. */
            .pool-hud .ph-view .ph-chips { right: var(--e); bottom: var(--e); width: max-content; flex-direction: row; align-items: center; gap: 6px; padding: 2px 10px 2px 3px; border-radius: 4px; }
            .pool-hud .ph-view .ph-chips-grid { display: flex; gap: 2px; grid-auto-rows: auto; }
            .pool-hud .ph-view .ph-chip, .pool-hud .ph-view .ph-chips[data-fold] .ph-chip { width: var(--ctl); height: var(--ctl); }
            .pool-hud .ph-view .ph-chip span { width: calc(var(--ctl) - 4px); height: calc(var(--ctl) - 4px); font-size: 11px; }
            .pool-hud .ph-view .ph-chip[aria-checked="true"] span { box-shadow: 0 0 0 1px var(--pool-overlay-strong), 0 0 0 2px var(--pool-accent); }
            .pool-hud .ph-view .ph-chips-cap { font-size: 12px; }
            /* The widget's open chips take spin's side of the foot too, so the status alone asks for the colour. */
            .pool-hud[data-layout="compact"] .ph-chips:not([data-fold]) .ph-chips-cap { display: none; }
            .pool-hud[data-layout="compact"] .ph-chips:not([data-fold]) { padding: 2px 3px; }

            /* 2D: on the rails. phRender sets --rail-top/bottom/left/right (the cloth's edges, px
               from each side) and --rail-pocket; each control takes the rail's height (18 to 30 px),
               centred on it, and starts a pocket's width past the corner pocket. */
            .pool-hud .ph-view.is-2d .ph-hint { left: auto; right: var(--e); transform: none; flex-direction: row; height: var(--ctl); font-size: 12px; }
            .pool-hud .ph-view.is-2d .ph-spin { --d: calc(var(--ctl) - 4px); height: var(--ctl); gap: 6px; }
            .pool-hud .ph-view.is-2d .ph-spin-l { display: none; }
            .pool-hud .ph-view.is-2d .ph-spin .ph-spin-dot { width: 6px; height: 6px; margin: -3px 0 0 -3px; box-shadow: none; }
            .pool-hud .ph-view.is-2d :is(.ph-cam, .ph-pill, .ph-spin, .ph-replace) { font-size: min(var(--fs), calc(var(--ctl) * 0.62)); }
            .pool-hud:not([data-bars]) .ph-view.is-rails { --ctl-t: clamp(18px, calc(var(--rail-top) - 6px), var(--ctl-max)); --ctl-b: clamp(18px, calc(var(--rail-bottom) - 6px), var(--ctl-max)); --in-l: calc(var(--rail-left) + var(--rail-pocket) + 6px); --in-r: calc(var(--rail-right) + var(--rail-pocket) + 6px); --y-t: max(2px, calc((var(--rail-top) - var(--ctl-t)) / 2)); --y-b: max(2px, calc((var(--rail-bottom) - var(--ctl-b)) / 2)); }
            /* A letterboxed table (the widget's 2D): the band past the wood takes them, in its corners. */
            .pool-hud:not([data-bars]) .ph-view.is-rails.is-band-t { --ctl-t: var(--ctl-max); --y-t: calc((var(--rail-band-top) - var(--ctl-max)) / 2); }
            .pool-hud:not([data-bars]) .ph-view.is-rails.is-band-b { --ctl-b: var(--ctl-max); --y-b: calc((var(--rail-band-bottom) - var(--ctl-max)) / 2); }
            .pool-hud:not([data-bars]) .ph-view.is-rails :is(.ph-cam, .ph-pill) { --ctl: var(--ctl-t); top: var(--y-t); }
            .pool-hud:not([data-bars]) .ph-view.is-rails :is(.ph-spin, .ph-hint, .ph-chips, .ph-mini, .ph-replace) { --ctl: var(--ctl-b); bottom: var(--y-b); }
            .pool-hud:not([data-bars]) .ph-view.is-rails:not(.is-band-t) .ph-cam, .pool-hud:not([data-bars]) .ph-view.is-rails:not(.is-band-b) .ph-spin { left: var(--in-l); }
            .pool-hud:not([data-bars]) .ph-view.is-rails:not(.is-band-t) .ph-pill, .pool-hud:not([data-bars]) .ph-view.is-rails:not(.is-band-b) :is(.ph-hint, .ph-chips, .ph-mini) { right: var(--in-r); }
            /* On the wood they need a ground to read on. */
            .pool-hud:not([data-bars]) .ph-view.is-rails:not(.is-band-t) :is(.ph-cam, .ph-pill), .pool-hud:not([data-bars]) .ph-view.is-rails:not(.is-band-b) :is(.ph-spin, .ph-hint, .ph-replace) { padding: 0 9px; border-radius: 4px; background: rgba(12, 9, 15, 0.72); }
            .pool-hud:not([data-bars]) .ph-view.is-rails:not(.is-band-b) .ph-spin { padding-left: 2px; }
            .pool-hud:not([data-bars]) .ph-view.is-rails:not(.is-band-b) .ph-spinpop { left: var(--in-l); bottom: calc(var(--rail-bottom) + 6px); }
            /* Move cue ball on the rail, ending short of the middle pocket; in a band, centred in it,
               or above spin while the colour chips take the band's width. */
            .pool-hud:not([data-bars]) .ph-view.is-rails:not(.is-band-b) .ph-replace { left: auto; right: calc(50% + var(--rail-pocket) / 2 + 8px); }
            .pool-hud:not([data-bars]) .ph-view.is-rails.is-band-b .ph-replace { left: 50%; right: auto; transform: translateX(-50%); }
            .pool-hud:not([data-bars]) .ph-view.is-rails.is-band-b.is-nominating .ph-replace { left: var(--e); transform: none; bottom: calc(var(--y-b) + var(--ctl-max) + 6px); }
            .pool-hud[data-layout="compact"] :is(.ph-cam-more, .ph-w) { display: none; }
            @container pool-hud (max-width: 359px) {
                .pool-hud .ph-view { --fs: 13px; }
                .pool-hud .ph-hint { font-size: 12px; }
            }
            @container pool-hud (max-width: 330px) {
                .pool-hud .ph-view:not(.is-2d) .ph-hint { bottom: calc(var(--e) + 32px); }
                .pool-hud .ph-n { display: none; }
            }
` });
})()
// end of ATC game file
