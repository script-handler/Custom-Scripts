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

    const pcSub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    const pcDot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const pcCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const pcNorm = p => { const l = Math.hypot(p[0], p[1], p[2]) || 1; return [p[0] / l, p[1] / l, p[2] / l]; };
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

    const pcEase = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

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
