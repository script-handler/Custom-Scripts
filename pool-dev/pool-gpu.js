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
