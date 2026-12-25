    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — UP AND DOWN (what there is to stand on, climbing onto it, and the dead who come up after you; for places with w.soft)
    // ═══════════════════════════════════════════════════════════════════
    // A box of w.solids goes from b.lo (0, if it stands on the ground) up to b.h. w.decks: roofs, canopies, landings: { x, y, a: turned as a yaw, hx, hy: half across, half along, z: how high the top of its middle is,
    // sx, sy: how much it rises a metre across and along, t: how thick (0.12), kind, reach: from how far below you get onto it, if by a ladder }. The halls have neither: there everything is as it was.
    //   rgIndex, rgStand, rgTop   what is near a point; the highest you can stand on there from a height; what a thing at that height would come down on
    //   rgFits, rgCeil            is there room for a body; what is over a head
    //   rgGo, rgClimb             along at a height; up onto what is ahead, or over it
    //   rmField                   the way to everybody for the dead, over the floor, up walls, across roofs
    //   rmScale, rmScaled         one of them up a wall
    const RG_STEP = 0.42, RG_MAN = 1.72, RG_SOLE = 0.16, RG_GRAB = 2.78, RG_HURTS = 8.9;    // what you walk up; how tall you are; how wide you stand; how high up an edge you can still reach; how fast you may land unhurt
    // Squares of 2 m, each with all that reaches into it or half a metre near it.
    function rgIndex(w) {
        const I = w.index; if (I && I.of === w.solids) return I; const N = 8, nx = Math.ceil(w.W / 2) + 2 * N, ny = Math.ceil(w.H / 2) + 2 * N, S = Array.from({ length: nx * ny }, () => ({ s: [], d: [] })), all = (x0, x1, y0, y1, f) => { for (let j = Math.max(0, Math.floor((y0 - 0.5) / 2) + N); j <= Math.min(ny - 1, Math.floor((y1 + 0.5) / 2) + N); j++) for (let i = Math.max(0, Math.floor((x0 - 0.5) / 2) + N); i <= Math.min(nx - 1, Math.floor((x1 + 0.5) / 2) + N); i++) f(S[i + nx * j]); }, none = { s: [], d: [] };
        w.solids.forEach(b => all(b.x0, b.x1, b.y0, b.y1, q => q.s.push(b))); (w.decks || []).forEach(d => { d.c = Math.cos(d.a || 0); d.s = Math.sin(d.a || 0); if (d.t === undefined) d.t = 0.12; const r = Math.abs(d.hx * d.c) + Math.abs(d.hy * d.s), q = Math.abs(d.hx * d.s) + Math.abs(d.hy * d.c); all(d.x - r, d.x + r, d.y - q, d.y + q, k => k.d.push(d)); });
        return (w.index = { of: w.solids, at: (x, y) => { const i = Math.floor(x / 2) + N, j = Math.floor(y / 2) + N; return i < 0 || j < 0 || i >= nx || j >= ny ? none : S[i + nx * j]; } });
    }
    // How high a deck's top is over a point, or -99 beside it.
    const rgDeck = (d, x, y) => { const p = x - d.x, q = y - d.y, u = p * d.c - q * d.s, v = p * d.s + q * d.c; return Math.abs(u) > d.hx || Math.abs(v) > d.hy ? -99 : d.z + (d.sx || 0) * u + (d.sy || 0) * v; };
    const rgIn = (w, x, y) => w.at(Math.floor(x), Math.floor(y)) !== ' ';
    // A car and a heap are round where their boxes are square: their top as it is drawn, near enough to the box.
    const rgOwn = (w, b, x, y) => (b.kind === 'heap' ? Math.min(b.h + 0.6, Math.max(0, w.top(x, y))) : b.thing < 20 ? Math.max(b.h - 0.2, Math.min(b.h + 0.05, w.top(x, y))) : b.h);
    // The highest thing to stand on at (x, y) that is no higher than z; R: how wide the feet stand. -99: there is nothing, not even ground.
    function rgStand(w, x, y, z, R = RG_SOLE) {
        const N = rgIndex(w).at(x, y); let best = rgIn(w, x, y) ? 0 : -99;
        for (const b of N.s) { if (b.open || b.h > z + 0.6 || b.h <= best - 0.6 || x <= b.x0 - R || x >= b.x1 + R || y <= b.y0 - R || y >= b.y1 + R) continue; const t = rgOwn(w, b, x, y); if (t <= z && t > best) best = t; }
        for (const d of N.d) { let t = rgDeck(d, x, y); if (t < -9 && R) for (const [a, c] of [[R, 0], [-R, 0], [0, R], [0, -R]]) if ((t = rgDeck(d, x + a, y + c)) > -9) break; if (t <= z && t > best) best = t; } return best;
    }
    // What a thing z high over (x, y) would come down on, or is inside of: as it is drawn (w.top), and the decks under it.
    function rgTop(w, x, y, z) { let h = w.top(x, y); if (w.decks) for (const d of rgIndex(w).at(x, y).d) { const t = rgDeck(d, x, y); if (t > h && t - d.t <= Math.max(z, h) + 0.05) h = t; } return h; }
    // The lowest thing over (x, y) that hangs above z.
    function rgCeil(w, x, y, z) { const N = rgIndex(w).at(x, y); let c = 99; for (const b of N.s) if (b.lo > z && b.lo < c && x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) c = b.lo; for (const d of N.d) { const t = rgDeck(d, x, y) - d.t; if (t > z && t < c) c = t; } return c; }
    // Is there room at (x, y) for a body that stands on z and is so tall? step: what it would simply walk up.
    function rgFits(w, x, y, z, tall, R = 0.24, step = RG_STEP) {
        const N = rgIndex(w).at(x, y); for (const b of N.s) if (b.h > z + step && (b.lo || 0) < z + tall && Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), y - Math.max(b.y0, Math.min(b.y1, y))) < R) return false;
        for (const d of N.d) { const t = rgDeck(d, x, y); if (t > z + step && t - d.t < z + tall) return false; } return true;
    }

    // ── On foot ───────────────────────────────────────────────────────
    // As rgSlide, at any height: what is under your feet or over your head does not stop you; where there is nothing to stand on you do not go.
    function rgGo(r, dx, dy, step) {
        const w = r.w, tall = RG_MAN - 0.55 * r.duck;
        for (let n = Math.ceil(Math.hypot(dx, dy) / 0.1), k = 0; k < n; k++) {
            const x = r.x, y = r.y; let near = 9; r.x += dx / n; r.y += dy / n; const S = rgIndex(w).at(r.x, r.y).s;
            for (let i = 0; i < 3; i++) { near = 9; for (const b of S) {
                if (r.x <= b.x0 - RG_BODY || r.x >= b.x1 + RG_BODY || r.y <= b.y0 - RG_BODY || r.y >= b.y1 + RG_BODY || b.h <= r.z + step || (b.lo || 0) >= r.z + tall) continue;
                const px = Math.max(b.x0, Math.min(b.x1, r.x)), py = Math.max(b.y0, Math.min(b.y1, r.y)), ex = r.x - px, ey = r.y - py, d = Math.hypot(ex, ey); near = Math.min(near, d);
                if (d < RG_BODY && i < 2) { if (d > 1e-6) { r.x = px + ex / d * RG_BODY; r.y = py + ey / d * RG_BODY; } else { const o = [r.x - b.x0, b.x1 - r.x, r.y - b.y0, b.y1 - r.y], q = o.indexOf(Math.min(...o)); if (q < 2) r.x = q ? b.x1 + RG_BODY : b.x0 - RG_BODY; else r.y = q > 2 ? b.y1 + RG_BODY : b.y0 - RG_BODY; } }
            } }
            const no = () => rgStand(w, r.x, r.y, r.z + step) < -9 || rgIndex(w).at(r.x, r.y).d.some(d => { const t = rgDeck(d, r.x, r.y); return t > r.z + step && t - d.t < r.z + tall; }); if (near < RG_BODY - 0.004) { r.x = x; r.y = y; }
            // Against the edge of something that hangs or slopes: along it, one way or the other.
            else if (no()) { const X = r.x, Y = r.y; r.y = y; if (no()) { r.x = x; r.y = Y; if (no()) r.y = y; } }
        }
    }
    // Up or down to where the ground is after a step: small steps are walked, with your eyes a moment behind; over an edge you fall.
    function rgSettle(r, dt, up) {
        const w = r.w; if (!up && !(r.vz > 0)) { const g = rgStand(w, r.x, r.y, r.z + RG_STEP), d = g - r.z; if (g > -9 && d > -RG_STEP) { if (Math.abs(d) > 0.07) r.lag = Math.max(-0.5, Math.min(0.5, (r.lag || 0) - d)); r.z = g; r.vz = 0; return; } }
        const was = r.z, tall = RG_MAN - 0.55 * r.duck; r.z += (r.vz - RG_FALL * dt / 2) * dt; r.vz -= RG_FALL * dt; if (r.vz > 0) { const c = rgCeil(w, r.x, r.y, was + 0.6); if (r.z + tall > c) { r.z = Math.max(was, c - tall); r.vz = 0; } return; }
        const g = rgStand(w, r.x, r.y, was + 0.2); if (r.z <= g) { const v = -r.vz; r.lag = (r.lag || 0) - Math.max(0, g - was); r.z = g; r.vz = 0; rgSay(r, 'land', { v }); if (v > RG_HURTS && r.C.fell) r.C.fell(r, v); }
    }
    // What stands before a body at (x, y) whose feet are at z: how high you would have to go to be on it, by whatever is stacked there; null: nothing in the way.
    function rgRise(w, x, y, z) {
        const N = rgIndex(w).at(x, y), l = []; for (const b of N.s) if (!b.open && x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) l.push([b.lo || 0, rgOwn(w, b, x, y), b.kind]); for (const d of N.d) { const t = rgDeck(d, x, y); if (t > -9) l.push([t - d.t, t, d.kind]); } let t = z + 0.22, on = null; if (!l.some(q => q[0] < z + 1.45 && q[1] > t)) return null;
        for (let i = 0; i < 6; i++) { const q = l.find(q => q[1] > t + 1e-6 && q[0] < t + (on ? 1.1 : 1.24)); if (!q) break; t = q[1]; on = q[2]; } return on ? { top: t, on } : null;
    }
    const RG_ONTO = ['metal', 'crate', 'bags', 'rock', 'heap'];
    // Space before something, or in the air against it: onto it; over it, if it is thin and you walk on. way: where to, push: you are walking there, air: you are in the air. An act for rgMove, or null.
    function rgClimb(r, way, push, air) {
        const w = r.w, z = r.z, pace = Math.hypot(r.vx, r.vy), reach = RG_BODY + (air ? 0.34 : 0.42 + 0.1 * pace), at = d => [r.x + way[0] * d, r.y + way[1] * d]; let hit = null;
        for (let d = 0.2; d <= reach && !hit; d += 0.05) for (const s of [0, 0.14, -0.14]) {
            const [x, y] = [r.x + way[0] * d + way[1] * s, r.y + way[1] * d - way[0] * s]; let q = rgRise(w, x, y, z);
            // An edge that hangs over your head: a canopy, an awning, a landing.
            if (!q) for (const D of rgIndex(w).at(x, y).d) { const t = rgDeck(D, x, y); if (t > z + 1.3 && t <= z + (D.reach || RG_GRAB) && t - D.t >= z + 1.2 && (!q || t < q.top)) q = { top: t, on: D.kind, reach: D.reach }; }
            if (q) { hit = Object.assign(q, { d, s }); break; }
        }
        if (!hit || hit.top - z > (hit.reach || RG_GRAB) || hit.top - z < 0.2) return null; const high = hit.top - z, side = d => [r.x + way[0] * d + way[1] * hit.s, r.y + way[1] * d - way[0] * hit.s];
        // A slope or a step one simply walks up is no edge.
        if (!air && high < 1) { let g = z; for (let d = 0.1; d < hit.d + 0.1; d += 0.1) g = rgStand(w, ...side(Math.min(d, hit.d)), g + RG_STEP, 0); if (g > hit.top - 0.1) return null; }
        // Is the way up free? Under an eave you go round its edge: a step back is enough, or it is no way.
        let back = 0; while (rgCeil(w, ...at(-back), z + 0.9) < hit.top + 0.9) { back += 0.1; if (back > 0.65 || !rgFits(w, ...at(-back), z, 1.2)) return null; }
        // How far it goes on up there, about as high.
        let long = 0, top = hit.top; for (let d = hit.d; d < hit.d + 1.4; d += 0.07) { const g = rgStand(w, ...side(d), top + 0.36, 0); if (g < top - 0.36) break; long = d - hit.d + 0.07; top = g; }
        // A low wall, a barrier, a fence, a barrel, and you walk on: over it; standing before it you get up on it. Cars, crates, sandbags, rocks: always up.
        const from = [r.x, r.y], thin = long < 0.66 && high < 1.35 && !RG_ONTO.includes(hit.on), first = long < 0.16 || (push && thin);
        const over = () => { for (let d = hit.d + long + 0.3; d < hit.d + long + 0.95; d += 0.07) { const to = side(d), g = rgStand(w, ...to, hit.top + 0.1); if (g < -9 || !rgFits(w, ...to, Math.max(g, hit.top - 1.5), 1.3)) continue; const drop = hit.top - g > 1.6 ? hit.top : g, l = Math.hypot(to[0] - from[0], to[1] - from[1]); return { k: 'vault', t: 0, T: Math.max(0.34 + 0.12 * high, Math.min(0.9, l / Math.max(3.1, Math.min(5.4, pace)))), from, to, z, z1: drop, lift: Math.max(0.1, 0.55 * (hit.top - Math.max(z, drop))), on: hit.on }; } return null; };
        // Onto it: a little way in, or on the middle of what is narrow.
        const onto = () => { for (const d of long > 0.8 ? [0.45, 0.35, 0.26, 0.6] : [long / 2, Math.min(0.45, long)]) { const to = side(hit.d + d), g = rgStand(w, ...to, hit.top + 0.5); if (g < hit.top - 0.4 || !rgFits(w, ...to, g, 1.15, 0.2)) continue; return { k: 'climb', t: 0, T: 0.34 + 0.35 * Math.max(0, g - z), from, to, back, z, z1: g, lift: 0, on: hit.on }; } return null; };
        return first ? over() || onto() : onto() || (thin ? over() : null);
    }
    // Where that has brought you, q 0–1: up along the edge first, then over it.
    function rgRising(r, A, q) {
        const e = v => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); }, h = A.z1 - A.z; if (A.k === 'vault') { [r.x, r.y] = [0, 1].map(i => A.from[i] + (A.to[i] - A.from[i]) * q); r.z = A.z1 + (A.z - A.z1) * (1 - q) * (1 - q) + A.lift * Math.sin(Math.PI * q); return; }
        const up = e(q / 0.8), on = e((q - 0.46) / 0.54), l = Math.hypot(A.to[0] - A.from[0], A.to[1] - A.from[1]) || 1, out = A.back * e(q / 0.3) * (1 - on); [r.x, r.y] = [0, 1].map(i => A.from[i] + (A.to[i] - A.from[i]) * on - (A.to[i] - A.from[i]) / l * out); r.z = A.z + h * up + (h > 0.3 ? 0.06 * Math.sin(Math.PI * q) : 0);
    }

    // ── The dead ──────────────────────────────────────────────────────
    // The floor in half-metre squares, each with the height of what is there, and of a second floor over it, if there is a roof; and from every one the way to whoever is nearest. Nothing is too high for them, it only takes them longer.
    function rmField(w) {
        const W = w.W * 2, H = w.H * 2, N = W * H, Z = new Float32Array(2 * N), C = new Float32Array(N), far = new Int32Array(2 * N), row = Array.from({ length: 128 }, () => []), at = (x, y) => Math.max(0, Math.min(W - 1, Math.floor(x * 2))) + W * Math.max(0, Math.min(H - 1, Math.floor(y * 2)));
        const cell = (i, j) => {
            const x = i / 2 + 0.25, y = j / 2 + 0.25, c = i + W * j, Q = rgIndex(w).at(x, y); let z = rgIn(w, x, y) ? 0 : -99, up = -99, low = 99;
            for (const b of Q.s) { if (b.lo > 0) continue; const e = Math.hypot(x - Math.max(b.x0, Math.min(b.x1, x)), y - Math.max(b.y0, Math.min(b.y1, y))); if (e >= (b.h > RG_CLIMB ? 0.26 : 0.2)) continue; if (b.kind === 'sea') { z = -99; break; } z = Math.max(z, b.kind === 'heap' ? 0.4 : b.h > 7.5 ? 99 : b.h); } if (z > 90) z = -99;
            for (const d of Q.d) { const t = rgDeck(d, x, y); if (t < -9) continue; if (t - d.t > Math.max(0, z) + 1.3) { if (t < up || up < -9) { up = t; low = t - d.t; } } else z = Math.max(z, t); } Z[c] = z; Z[c + N] = up; C[c] = low;
        };
        for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) cell(i, j);
        const redo = (x, y) => { const a = Math.floor(x * 2), b = Math.floor(y * 2); for (let j = Math.max(0, b - 2); j <= Math.min(H - 1, b + 2); j++) for (let i = Math.max(0, a - 2); i <= Math.min(W - 1, a + 2); i++) cell(i, j); };
        // Which floor of a square somebody at z is on; what it costs to go from floor a to its neighbour b, 0: no way (a roof between them).
        const floor = (c, z) => (Z[c + N] > -9 && (Z[c] < -9 || Math.abs(Z[c + N] - z) < Math.abs(Z[c] - z)) ? c + N : c), cost = (a, b) => { const p = Z[a], q = Z[b]; if (p < -9 || q < -9) return 0; const d = q - p; if (Math.abs(d) < 0.32) return 1; const l = d > 0 ? a : b; if (l < N && C[l] < Math.max(p, q) + 0.25) return 0; return d > 0 ? Math.min(120, 4 + Math.round(5 * d)) : 2 + Math.round(-d); };
        const flood = (from, f = far) => {
            let left = 0; f.fill(1e6); row.forEach(q => { q.length = 0; }); const put = (n, d) => { if (Z[n] > -9 && d < f[n]) { f[n] = d; row[d].push(n); left++; } };
            for (const [x, y, z] of from) { const c = at(x, y), n = floor(c, z || 0); if (Z[n] > -9 && Math.abs(Z[n] - (z || 0)) < 0.9) put(n, 0); else for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const k = at(x + i / 2, y + j / 2), n = floor(k, z || 0); if (Z[n] > -9 && Math.abs(Z[n] - (z || 0)) < 1.2) put(n, 1); } }
            for (let d = 0; left > 0; d++) { const q = row[d & 127]; for (let i = 0; i < q.length; i++) { const n = q[i]; left--; if (f[n] !== d) continue; const c = n % N; for (const o of [1, -1, W, -W]) { const e = c + o; if (e < 0 || e >= N || (o === 1 && e % W === 0) || (o === -1 && c % W === 0)) continue; for (const k of [e, e + N]) { const p = cost(k, n); if (p && d + p < f[k]) { f[k] = d + p; row[(d + p) & 127].push(k); left++; } } } } q.length = 0; }
        };
        // From (x, y, z) the next step: { x, y: that way, z: how high it is there }, or null.
        const down = (x, y, z, f = far) => { const c = at(x, y), n = floor(c, z); let best = f[n], o = null; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { if (!i && !j) continue; const e = c + i + W * j; if (e < 0 || e >= N || Math.abs(e % W - c % W) > 1) continue; for (const k of [e, e + N]) { if (!(f[k] < best) || !cost(n, k)) continue; if (i && j && [c + i, c + W * j].some(q => { const m = floor(q, z); return Z[m] < -9 || Z[m] > Math.max(z, Z[k]) + 0.35; })) continue; best = f[k]; o = { x: Math.floor(x * 2) / 2 + 0.25 + i / 2 - x, y: Math.floor(y * 2) / 2 + 0.25 + j / 2 - y, z: Z[k] }; } } return o; };
        return { at, far, Z, flood, down, redo, floor };
    }
    // Up a wall that is ahead: it leans onto it, sticks to it and goes up by its arms, pulls itself over the edge and gets up. u: which way, high: how high its top is.
    // level: how high it is there where it wants to go. Where only an edge hangs at that height (a canopy, an awning, an eave over a door or a window), or the wall behind it goes on far above: a leap up to that edge.
    function rmScale(m, b, u, high, level = high) {
        const at = d => [b.x + u[0] * d, b.y + u[1] * d], edge = d => { const [x, y] = at(d); let best = 0; for (const D of rgIndex(m.w).at(x, y).d) { const t = rgDeck(D, x, y); if (t > b.z + 0.4 && t - D.t > b.z + 1.2 && Math.abs(t - level) < Math.min(0.9, best ? Math.abs(best - level) : 9)) best = t; } return best; };
        let d = 0.1, e = 0; while (d < 1.3 && !rgRise(m.w, ...at(d), b.z)) { if (!e && edge(d)) e = d; d += 0.04; } const q = d < 1.3 && rgRise(m.w, ...at(d + 0.03), b.z), leap = e && !(q && d - e < 0.7 && Math.abs(q.top - level) < 0.9); if (leap) d = e; if (d >= 1.3) return false; const top = leap ? edge(e + 0.03) || edge(e) : q ? q.top : high; if (top - b.z < 0.3 || top - b.z > 14) return false;
        // Under an eave: out round its edge.
        let out = 0; while (rgCeil(m.w, b.x + u[0] * (d - 0.12 - out), b.y + u[1] * (d - 0.12 - out), b.z + 0.7) < top + 0.4) { out += 0.1; if (out > 0.9) return false; } const p = [b.x + u[0] * d, b.y + u[1] * d], n = rgStand(m.w, p[0] + u[0] * 0.4, p[1] + u[1] * 0.4, top + 0.5), z1 = n > top - 0.5 ? n : top, s = b.S.size, deep = [0.48, 0.4, 0.32, 0.24].find(l => rgFits(m.w, p[0] + u[0] * l, p[1] + u[1] * l, z1, 1, 0.26) && rgStand(m.w, p[0] + u[0] * l, p[1] + u[1] * l, z1 + 0.3, 0.12) > z1 - 0.4) || 0.16, v = (0.95 + 0.35 * (b.id * 0.29 % 1)) * (b.brute ? 1.5 : 1) * (b.low ? 0.8 : 1);
        b.wall = { t: 0, a: [b.x, b.y], p, u, z0: b.z, z1, deep, low: b.low, foot: Math.min(top - 0.06, b.z + 0.82 * s), out, T0: b.low ? 0.3 : 0.42, T1: Math.max(0, top - 0.06 - Math.min(top - 0.06, b.z + 0.82 * s)) / (leap ? 3.5 * v : v), T2: b.low ? 0.5 : 0.85, ph: b.ph }; b.st = 'walk'; b.bite = 0; rmSay(m, 'scrape', { p: [b.x, b.y, b.z + 1], metal: q && q.on === 'metal' }); return true;
    }
    // On by dt. Answers true while it is on its way.
    function rmScaled(m, b, dt) {
        const c = b.wall, e = pcEase, was = c.t, mix = (p, q, k) => p + (q - p) * k; if (b.st === 'stagger') { b.at -= dt; if (b.at <= 0) b.st = 'walk'; if (b.sore > 40 && c.t > c.T0 && c.t < c.T0 + c.T1) { b.wall = null; b.vz = 0; b.x -= c.u[0] * 0.35; b.y -= c.u[1] * 0.35; return false; } } else c.t += dt * (1 + 0.9 * b.rage);
        const t = c.t, A = c.T0, B = A + c.T1, D = B + c.T2, lean = c.low ? 1 : 0; b.yaw += Math.atan2(Math.sin(Math.atan2(c.u[0], c.u[1]) - b.yaw), Math.cos(Math.atan2(c.u[0], c.u[1]) - b.yaw)) * Math.min(1, 10 * dt); b.go += (0 - b.go) * Math.min(1, 6 * dt);
        if (t < A) { const k = e(t / A); b.x = mix(c.a[0], c.p[0], k); b.y = mix(c.a[1], c.p[1], k); b.z = mix(c.z0, c.foot, k * k); b.tilt = k; b.flat = Math.max(lean, k); }
        else if (t < B) { const k = (t - A) / c.T1, top = c.z1 - 0.06, o = c.out * e(Math.max(0, 1 - (1 - k) * c.T1 / 0.5)); b.x = c.p[0] - c.u[0] * o; b.y = c.p[1] - c.u[1] * o; b.z = mix(c.foot, top, k); b.tilt = b.flat = 1; b.ph = c.ph + (b.z - c.foot) / 0.62; if (Math.floor(b.ph * 2) !== Math.floor((b.phs || 0) * 2)) rmSay(m, 'scrape', { p: [b.x, b.y, b.z], metal: true }); b.phs = b.ph; }
        else { const k = Math.min(1, (t - B) / c.T2), over = e(k / 0.5), up = e((k - 0.45) / 0.55), l = mix(0.12, c.deep, k); b.x = c.p[0] + c.u[0] * (mix(-c.out, 0.12, over) + l * over); b.y = c.p[1] + c.u[1] * (mix(-c.out, 0.12, over) + l * over); b.z = mix(c.z1 - 0.06, c.z1, over); b.tilt = 1 - over; b.flat = lean || 1 - up; }
        if (t >= D) { b.wall = null; b.tilt = 0; b.flat = lean; b.z = rgStand(m.w, b.x, b.y, c.z1 + 0.4); if (b.z < -9) b.z = c.z1; b.rest = 0.2; b.past = b.here = null; return false; } if (was < B && t >= B) rmSay(m, 'scrape', { p: [b.x, b.y, b.z], metal: true }); return true;
    }
    // Its feet after a step: on what is under them, or falling. Answers whether it stands.
    function rmFooted(m, b, dt) {
        const g = rgStand(m.w, b.x, b.y, b.z + 0.45, 0.12), d = (g < -9 ? 0 : g) - b.z; if (d > -0.4 && !(b.vz < 0)) { b.z += d * Math.min(1, 10 * dt); return true; } b.vz = (b.vz || 0) - 9.8 * dt; b.z += b.vz * dt; const h = Math.max(0, rgStand(m.w, b.x, b.y, b.z - b.vz * dt + 0.1, 0.12)); if (b.z > h) return false;
        const v = -b.vz; b.z = h; b.vz = 0; rmSay(m, 'thump', { p: [b.x, b.y, h] }); if (v > 5 && !b.brute && b.st === 'walk') { b.st = 'stagger'; b.at = 0.35 + 0.05 * v; } return true;
    }
