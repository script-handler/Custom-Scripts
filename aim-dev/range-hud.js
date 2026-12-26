    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE PRINT (the run's numbers on a canvas, the menus as elements)
    // ═══════════════════════════════════════════════════════════════════
    // Pool's look: white print on the picture, no panels; one accent, plates only for what is picked or new.
    // The crosshair, gap: px from its middle. In a run it opens as far as a shot can stray; its size in the settings scales all of it.
    function rgCross(c, x, y, set, z, gap) {
        const s = z * set.size, l = 7 * s, w = 2 * s, k = set.xh;
        [['rgba(0,0,0,.65)', w + 2 * z], [set.ink, w]].forEach(([ink, t], i) => {
            const e = i ? 0 : z, seg = (a, b) => { c.moveTo(x + a * (gap - e), y + b * (gap - e)); c.lineTo(x + a * (gap + l + e), y + b * (gap + l + e)); };
            c.strokeStyle = c.fillStyle = ink; c.lineWidth = t; c.beginPath();
            if (k === 'cross' || k === 'crossdot') [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(q => seg(...q)); else if (k === 'circle') c.arc(x, y, gap + 5 * s, 0, 7);
            c.stroke(); if (k !== 'cross') { c.beginPath(); c.arc(x, y, (k === 'circle' ? 1.3 : 1.8) * s + e, 0, 7); c.fill(); }
        });
    }
    // The red dot, k: its shape, s: px a unit: a bright line on its own soft glow.
    function rgDot(c, x, y, k, ink, s) {
        const go = f => { [[ink + '40', 4.6], [ink, 1.7], ['rgba(255,255,255,.4)', 0.5]].forEach(([q, w]) => { c.strokeStyle = c.fillStyle = q; c.lineWidth = w * s; f(w); }); }, line = l => go(() => { c.beginPath(); l.forEach(p => p.forEach(([a, b], i) => (i ? c.lineTo(x + a * s, y + b * s) : c.moveTo(x + a * s, y + b * s)))); c.stroke(); }), spot = r => go(w => { c.beginPath(); c.arc(x, y, (r + (w - 1.7) * 0.55) * s, 0, 7); c.fill(); });
        c.lineCap = 'round'; c.lineJoin = 'round';
        if (k === 'ring') { go(() => { c.beginPath(); c.arc(x, y, 13 * s, 0, 7); c.stroke(); }); line([[[0, -13], [0, -16.5]], [[0, 13], [0, 16.5]], [[-13, 0], [-16.5, 0]], [[13, 0], [16.5, 0]]]); }
        if (k === 'cross') line([[[0, -4.5], [0, -13]], [[0, 4.5], [0, 13]], [[-4.5, 0], [-13, 0]], [[4.5, 0], [13, 0]]]); if (k === 'corners') line([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [[a * 6.5, b * 11], [a * 11, b * 11], [a * 11, b * 6.5]]));
        if (k === 'chevron') line([[[-7.5, 8.5], [0, 0], [7.5, 8.5]]]); else spot(k === 'dot' ? 2.7 : 1.9); c.lineCap = 'butt';
    }
    // It hangs as far off as what you aim at: always where the bullet goes, seen only through the sight's window, wherever that has moved.
    function rgDotShow(c, u) {
        const S = rgS, r = S.run, g = S.gun; if (!g || S.away || !rgHold(r).dot || r.ads < 0.5) return;
        const [a, b, q] = g.r, turn = (t, x, y) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)], spin = p => { let [x, y, z] = p; [y, z] = turn(a, y, z); [x, y] = turn(b, x, y); [x, z] = turn(q, x, z); return [x, y, z]; }, d = spin([0, 1, 0]), al = Math.min(1, (r.ads - 0.5) * 3) * Math.max(0, Math.min(1, (0.14 - Math.hypot(d[0], d[2])) * 14)); if (al <= 0) return;
        const T = rgHold(r).dot; c.save(); T.y.forEach(y => { c.beginPath(); T.in.forEach(([x, z], j) => { const p = spin([x, y, z + RG_SIGHT]).map((v, k) => v + g.o[k]), k = g.focal / Math.max(0.02, p[1]); c[j ? 'lineTo' : 'moveTo'](S.W / 2 + p[0] * k, S.H / 2 - p[2] * k); }); c.closePath(); c.clip(); });
        c.globalAlpha = al * 0.95; rgDot(c, S.W / 2, S.H / 2, S.set.dot, S.set.dotInk, Math.max(1, u) * 1.05); c.restore();
    }
    // Through the rifle's scope: a lit chevron, its point where the bullet goes, a fine post below it; what lies round the scope a little darker.
    function rgAcog(c, u) {
        const S = rgS, L = S.lens; if (!L || rgS.run.ads < 0.7) return; const [x, y, R] = L, X = S.W / 2, Y = S.H / 2, a = Math.min(1, (S.run.ads - 0.7) * 5), k = R / 100, ink = S.set.dotInk;
        const g = c.createRadialGradient(x, y, 1.5 * R, x, y, 4.2 * R); g.addColorStop(0, 'rgba(4,4,8,0)'); g.addColorStop(1, 'rgba(4,4,8,' + (0.34 * a).toFixed(3) + ')'); c.fillStyle = g; c.fillRect(0, 0, S.W, S.H);
        c.save(); c.beginPath(); c.arc(x, y, R * 0.97, 0, 7); c.clip(); c.globalAlpha = a; c.lineCap = 'butt'; c.lineJoin = 'miter';
        const line = (x0, y0, x1, y1, w) => [['rgba(255,255,255,.22)', w + 1.2], ['#0A0A0C', w]].forEach(([i, t]) => { c.strokeStyle = i; c.lineWidth = t; c.beginPath(); c.moveTo(X + x0 * k, Y + y0 * k); c.lineTo(X + x1 * k, Y + y1 * k); c.stroke(); }), w = Math.max(1, 1.5 * k);
        line(0, 15, 0, 100, w); [[24, 11], [36, 8.5], [48, 6.5], [60, 5]].forEach(([d, h]) => line(-h, d, h, d, w));
        [['rgba(0,0,0,.5)', 6.2], [ink, 3.6]].forEach(([i, t]) => { c.strokeStyle = i; c.lineWidth = Math.max(1.4, t * k); c.beginPath(); c.moveTo(X - 7.5 * k, Y + 12 * k); c.lineTo(X, Y + 1.5 * k); c.lineTo(X + 7.5 * k, Y + 12 * k); c.stroke(); }); c.restore();
    }
    // What the keys do here, by what they are for: [group, [[key, what, 1: one you would not guess]]].
    function rgKeys(r) {
        const arms = rgArms(r) || [], foot = r.mode === 'course' || r.mode === 'more', many = !!r.match && r.match.players.length > 1 && r.match.kind !== 'teams', some = (q, l) => (q ? l : []);
        return [['Move', some(foot, [['WASD', 'Walk'], ['Shift', 'Run'], ['Space', r.mode === 'more' ? 'Jump, climb' : 'Jump, vault', 1], ['C', 'Crouch'], ['G', 'Roll', 1]])],
            ['Fight', [['Left click', 'Shoot'], ['Right click', r.gun.sway ? 'Scope' : 'Aim']].concat(some(r.gun.sway, [['Wheel', 'Zoom, 4× to 8×', 1], ['Space', 'Hold breath', 1]]), [['R', r.nades ? 'Reload, cook a grenade' : 'Reload']], some(arms.length > 1, [['1 – ' + arms.length, 'Change gun']]), some(r.nades, [['Q', 'Grenade', 1]]), some(foot, [['F', 'Knife', 1]]))],
            ['Supplies', some(r.bag, [['Tab', 'Inventory', 1], ['E', many ? 'Take, help up' : 'Take what lies there', 1], ['H', 'Healing pack', 1], ['V', r.match && r.match.kind === 'teams' ? 'The score' : 'Guns and cards']])]].filter(g => g[1].length);
    }
    const rgKeyHTML = r => '<div class="rg-keys">' + rgKeys(r).map(([g, l]) => '<section><b>' + g + '</b>' + l.map(([k, t]) => '<kbd>' + k + '</kbd><span>' + t + '</span>').join('') + '</section>').join('') + '</div>';
    // The same in the countdown, at the same place: along the foot, a column a group. In the narrow column only what you would not guess, two and two.
    function rgKeyShow(r, P) {
        const { c, u, W, H, e, X, put, wide, plate } = P, px = 14, row = 23 * u, cells = [], all = rgKeys(r), fits = W > 640 * u && H > 520 * u; if (fits) all.forEach(([g, l], i) => { cells.push([i, 0, '', g]); l.forEach(([k, t], j) => cells.push([i, j + 1, k, t])); }); else { const l = all.flatMap(g => g[1]).filter(k => k[2] || all.length < 2), n = Math.ceil(l.length / 2); l.forEach(([k, t], j) => cells.push([Math.floor(j / n), j % n, k, t])); }
        const kw = k => Math.max(20 * u, wide(k, 13) + 10 * u), cols = [...new Set(cells.map(q => q[0]))].map(i => { const l = cells.filter(q => q[0] === i); return [Math.max(...l.filter(q => q[2]).map(q => kw(q[2]))), Math.max(...l.filter(q => q[2]).map(q => wide(q[3], px)))]; }), gap = (fits ? 44 : 22) * u, all_ = cols.reduce((s, [a, b]) => s + a + 9 * u + b + gap, -gap), n = 1 + Math.max(...cells.map(q => q[1])), pad = 14 * u, y0 = H - e - n * row - pad;
        plate(X - all_ / 2 - 1.6 * pad, y0 - pad, all_ + 3.2 * pad, n * row + 2 * pad, 'rgba(9,6,13,.6)'); cells.forEach(([i, j, k, t]) => { const x = X - all_ / 2 + cols.slice(0, i).reduce((s, [a, b]) => s + a + 9 * u + b + gap, 0), y = y0 + (j + 0.68) * row, [a] = cols[i]; if (!k) { put(t.toUpperCase(), x + a + 9 * u, y, 13, P.T.lite, 'left'); return; } const w = kw(k); c.fillStyle = 'rgba(255,255,255,.14)'; c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = Math.max(1, u); c.beginPath(); c.roundRect(x + a - w, y - 14.5 * u, w, 19 * u, 4 * u); c.fill(); c.stroke(); put(k, x + a - w / 2, y, 13); put(t, x + a + 9 * u, y, px, null, 'left'); });
    }
    // A grenade in a few strokes, h px high, x its middle, y its foot.
    function rgSign(c, x, y, h, ink) {
        const r = h * 0.34; c.strokeStyle = c.fillStyle = ink; c.lineJoin = 'round'; c.beginPath(); c.arc(x, y - r, r, 0, 7); c.rect(x - r * 0.42, y - h * 0.84, r * 0.84, h * 0.2); c.fill();
        c.lineWidth = Math.max(1.1, h * 0.085); c.beginPath(); c.moveTo(x - r * 0.5, y - h * 0.9); c.lineTo(x + r * 0.55, y - h * 0.9); c.quadraticCurveTo(x + r * 1.45, y - h * 0.8, x + r * 1.32, y - h * 0.3); c.stroke(); c.beginPath(); c.arc(x - r * 0.98, y - h * 0.8, h * 0.115, 0, 7); c.stroke();
    }
    // The browser builds a small program for each way of drawing when it first meets it, up to a quarter of a second: all of them once in the menu, all but unseen.
    function rgWarm(c) {
        const g = c.createRadialGradient(60, 60, 5, 60, 60, 60); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, 'rgba(255,0,0,1)'); rhRed(c, rgS.W, rgS.H, 0.004); c.save(); c.globalAlpha = 0.012; c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = '#444444'; for (const px of [120, 40]) { c.font = '700 ' + px + 'px ' + rgS.tok.font; c.strokeText('3', 20, 160); c.fillText('3', 20, 160); } c.strokeText('Wave 2', 20, 60); c.fillStyle = '#ffffff'; c.fillText('Wave 2', 20, 60); c.font = '700 14px ' + rgS.tok.font; c.strokeText('30', 20, 90); c.fillText('30', 20, 90);
        c.fillRect(10, 10, 40, 4); c.strokeRect(10, 20, 30, 12); for (const cap of ['butt', 'round']) { c.lineCap = cap; c.beginPath(); c.arc(80, 80, 26, 0, 7); c.stroke(); c.beginPath(); c.moveTo(10, 10); c.lineTo(60, 44); c.quadraticCurveTo(90, 50, 80, 90); c.stroke(); } c.beginPath(); c.arc(80, 80, 6, 0, 7); c.fill(); c.beginPath(); c.roundRect(20, 100, 60, 20, 5); c.fill(); c.stroke(); c.beginPath(); c.moveTo(10, 10); c.lineTo(60, 44); c.lineTo(20, 70); c.closePath(); c.fill();
        c.save(); c.beginPath(); c.arc(90, 90, 40, 0, 7); c.clip(); c.fillStyle = g; c.fillRect(0, 0, 160, 160); c.fillRect(40, 40, 20, 20); c.restore(); c.fillStyle = g; c.fillRect(0, 0, 200, 200); c.beginPath(); c.arc(80, 80, 40, 0, 7); c.fill(); if (rgS.map && rgS.map.cv) c.drawImage(rgS.map.cv, 0, 0, 60, 60); c.restore(); rgWake();
    }
    function rgPrint() {
        const S = rgS, c = S.ctx, W = S.W, H = S.H, r = S.run, T = S.tok;
        c.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); c.clearRect(0, 0, W, H);
        // A place that takes a while to make on the first visit says how far it is.
        const made = r && S.G && ((r.C.ready && !r.C.ready(S.G)) || (S.state === 'run' && !rgOnline() && !rgMade())) ? (S.steps = Math.max(S.steps || 1, S.G.todo.length), Math.min(99, Math.round(100 * (1 - S.G.todo.length / S.steps)))) : -1;
        if (!rgLive() && !(made >= 0 && S.state === 'menu')) { if (S.warm !== 1 && S.lit >= 1) rgWarm(c, S.warm = 1); return; }
        const u = Math.max(0.76, Math.min(1.35, Math.sqrt(W * H) / 900)), e = 20 * u, X = W / 2, Y = H / 2, ink = { white: '#FFFFFF', gold: T.gold, hot: T.hot };
        if (c.fontStretch && c.fontStretch !== 'condensed') c.fontStretch = 'condensed'; c.textBaseline = 'alphabetic'; c.lineCap = 'butt';
        // A font is dear to set and a text to measure: only when it is another, its size in half pixels (large ones in whole), so that one that grows is not a new font each picture.
        if (S.wide === undefined || S.wide.of !== T || S.wide.size > 600) { S.wide = new Map(); S.wide.of = T; } c.face = '';
        const face = px => { const s = px * u, f = '700 ' + (s > 30 ? 2 * Math.round(s / 2) : Math.round(2 * s) / 2) + 'px ' + T.font; if (c.face !== f) c.face = c.font = f; }, wide = (t, px) => { face(px); const k = c.face + t; let w = S.wide.get(k); if (w === undefined) S.wide.set(k, w = c.measureText(t).width); return w; };
        const put = (t, x, y, px, k, al, a) => { face(px); c.textAlign = al || 'center'; c.globalAlpha = a === undefined ? 1 : a; c.lineJoin = 'round'; c.lineWidth = Math.min(4, px * 0.16) * u; c.strokeStyle = 'rgba(6,4,10,.72)'; c.strokeText(t, x, y + 0.6 * u); c.fillStyle = k || '#FFFFFF'; c.fillText(t, x, y); c.globalAlpha = 1; };
        // A clock's digits each in their own place, so it does not shake.
        const clock = (t, y, px, k) => { const w = wide('0', px), n = [...t].map(q => (/\d/.test(q) ? w : w * 0.52)); let x = X - n.reduce((a, b) => a + b, 0) / 2; [...t].forEach((q, i) => { put(q, x + n[i] / 2, y, px, k); x += n[i]; }); };
        const cap = (t, x, y, px) => { const w = Math.max(px * 1.5 * u, wide(t, px) + 9 * u), h = px * 1.5 * u; c.fillStyle = '#FFFFFF'; c.beginPath(); c.roundRect(x, y - h * 0.76, w, h, 4 * u); c.fill(); c.textAlign = 'center'; c.fillStyle = '#141119'; c.fillText(t, x + w / 2, y); return w; };
        // Over the menu: in the middle where there is room, in the small panel in its free corner.
        if (!rgLive()) { const big = W > 640 * u, x = big ? X - 80 * u : e, y = big ? H * 0.24 : e + 8 * u, w = (big ? 160 : 118) * u; put('Making ' + ((RK_PLACES[S.at] || {}).name || 'the hall').toLowerCase(), big ? X : e, y, big ? 19 : 14, null, big ? null : 'left'); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(x, y + (big ? 12 : 8) * u, w, 4 * u); c.fillStyle = T.lite; c.fillRect(x, y + (big ? 12 : 8) * u, w * made / 100, 4 * u); return; }
        const top = e + 34 * u, line = r.mode === 'line', course = r.mode === 'course', idle = !!r.match && r.state !== 'up';

        if (S.bag) { ivPrint(c, W, H); return; }
        const lens = rgLens(r); if (lens > 0) rgScope(c, u, lens, put); if (S.gun) { rgDotShow(c, u); rgAcog(c, u); }
        if (r.phase === 'ready') {
            const n = Math.ceil(r.count), q = n - r.count, wait = r.C.ready && !r.C.ready(S.G);
            if (wait) { put('Getting it ready' + (made >= 0 ? ' … ' + made + '%' : ' …'), X, Y + 26 * u, 24); return; }
            put(r.C.name.toUpperCase(), X, Y - 92 * u, 24); if (S.locked) put(String(n), X, Y + 26 * u, 112 * (1.18 - 0.18 * Math.min(1, q * 5)), T.lite);
            // In the narrow column a sentence a line.
            const say = r.C.say || (line ? 'Heads count double. Hands up: hold your fire.' : course ? 'Every gunman down, then the finish. Hands up: hold your fire.' : 'Shoot when the target shows, not before');
            (wide(say, 17) < W - 24 ? [say] : say.split(/(?<=\.) /)).forEach((t, i) => put(t, X, Y + (70 + 23 * i) * u, 17 * Math.min(1, (W - 24) / wide(t, 17))));
            // Shift holds the breath too, but five of those in a row wake Windows' Sticky Keys.
            rgKeyShow(r, { c, u, W, H, e, X, T, put, wide, plate: (x, y, w, h, k) => { c.fillStyle = k; c.beginPath(); c.roundRect(x, y, w, h, 8 * u); c.fill(); } });
        } else {
            if (r.C.print) r.C.print({ c, u, e, W, H, X, Y, T, top, put, wide, clock, cap });
            else if (course) {
                rdPrint({ c, u, W, H, e }, r, null);
                clock(rgNow(r).toFixed(1), top, 44);
                // A mark for each target: down, or still to do.
                const all = r.w.targets.filter(t => !t.no), n = all.length, w = Math.min(9 * u, (W * 0.62) / n), done = all.filter(t => t.st === 'hit' || (t.st === 'up' && t.up === 0)).length;
                for (let i = 0; i < n; i++) { c.fillStyle = 'rgba(6,4,10,.5)'; c.fillRect(X - n * w / 2 + i * w, top + 12 * u, w - 2 * u, 6 * u); c.fillStyle = i < done ? T.lite : 'rgba(255,255,255,.38)'; c.fillRect(X - n * w / 2 + i * w, top + 11 * u, w - 2 * u, 5 * u); }
                if (S.split) put((S.split.d > 0 ? '+' : '−') + Math.abs(S.split.d).toFixed(2), X, top + 42 * u, 24, S.split.d > 0 ? T.hot : T.good, null, Math.min(1, S.split.t * 8, (1.8 - S.split.t) * 4));
            } else if (line) {
                const left = Math.max(0, r.C.secs - r.clock), s = Math.ceil(left), m = rgMult(r.streak, r.C.step); clock(Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), top, 44, s <= 10 ? T.hot : null);
                const pts = r.score.toLocaleString('en-US'), w = wide(pts, 24); put(pts, X, top + 30 * u, 24); if (m > 1) put('×' + m, X + w / 2 + 10 * u, top + 30 * u, 18, T.lite, 'left');
                const n = r.C.step; for (let i = 0; i < n; i++) { c.fillStyle = i < (m >= 3 ? n : r.streak % n) ? T.lite : 'rgba(255,255,255,.3)'; c.fillRect(X + (i - n / 2) * 16 * u + u, top + 39 * u, 14 * u, 3 * u); }
            } else {
                const n = r.C.rounds, w = Math.min(74 * u, (W - 2 * e) / n);
                for (let i = 0; i < n; i++) { const x = X + (i - (n - 1) / 2) * w, v = r.times[i]; put(v ? String(v) : i === r.round - 1 ? '···' : '–', x, top - 6 * u, 22, v ? '#FFFFFF' : i === r.round - 1 ? T.lite : null, null, v || i === r.round - 1 ? 1 : 0.5); c.fillStyle = i === r.round - 1 ? T.lite : 'rgba(255,255,255,.3)'; c.fillRect(x - w / 2 + 4 * u, top + 5 * u, w - 8 * u, 3 * u); }
            }
            // What is in the gun; nobody shoots while down or out.
            const bx = W - e, by = H - e; if (!idle) { put(r.gun.name.toUpperCase(), bx, by - 44 * u, 14, null, 'right', 0.8);
            const others = (rgArms(r) || []).map((g, i) => [g, i]).filter(([g]) => g !== r.arm).reverse(); others.forEach(([g, o], i) => { const n = r.bag ? rgRounds(r, g) : 1, t = RG_GUNS[g].name + (r.bag ? '  ' + n : ''), y = by - (66 + 21 * i) * u; put(t, bx, y, 13, !n ? T.hot : r.bag && RG_SPECIAL.includes(g) ? T.gold : null, 'right', n ? 0.6 : 0.9); c.globalAlpha = 0.75; cap(String(o + 1), bx - wide(t, 13) - 25 * u, y, 12); c.globalAlpha = 1; });
            // Grenades have a key of their own, beside the guns.
            if (r.nades && !r.gun.nade) { const n = String(r.nades.n), x = bx - (r.bag ? 124 : 98) * u, y = by - 66 * u, w = wide(n, 16), no = r.t - (S.none === undefined ? -9 : S.none), al = r.nades.n || (no >= 0 && no < 0.7) ? 1 : 0.4; put(n, x, y, 16, no >= 0 && no < 0.7 ? T.hot : null, 'right', 0.95 * al); c.globalAlpha = 0.9 * al; rgSign(c, x - w - 11 * u, y + u, 17 * u, '#FFFFFF'); c.globalAlpha = 0.75 * al; cap('Q', x - w - 42 * u, y, 12); c.globalAlpha = 1; }
            if (r.gun.nade) { const N = r.nades || { n: 0, most: 0 }, m = '/' + N.most, w = wide(m, 20), n = String(N.n); put(m, bx, by - 3 * u, 20, null, 'right', 0.75); put(n, bx - w - 5 * u, by - 3 * u, 42, null, 'right'); c.globalAlpha = 0.9; rgSign(c, bx - w - wide(n, 42) - 24 * u, by - 4 * u, 27 * u, '#FFFFFF'); c.globalAlpha = 1;
                // R, what it does now; and what is left of one that burns in your hand, under the crosshair.
                const q = r.toss, x = bx - w - wide(n, 42) - 50 * u, t = q && q.live ? 'Pin back in' : 'Cook'; if (N.n > 0 && (!q || q.k === 'pull' || q.k === 'hold')) { put(t, x, by - 6 * u, 13, null, 'right', 0.85); c.globalAlpha = 0.85; cap('R', x - wide(t, 13) - 25 * u, by - 6 * u, 12); c.globalAlpha = 1; }
                if (q && q.cook > 0) { const l = 92 * u, y = Y + 34 * u, k = q.cook < 1.5 ? T.hot : '#FFFFFF'; c.fillStyle = 'rgba(6,4,10,.5)'; c.fillRect(X - l / 2 - u, y - u, l + 2 * u, 6 * u); c.fillStyle = k; c.fillRect(X - l / 2, y, l * q.cook / RX_NADE.fuse, 4 * u); put(q.cook.toFixed(1), X, y + 24 * u, 18, k); } }
            else if (r.reload && !r.load) { const w = 92 * u; put('RELOADING', bx, by - 14 * u, 19, null, 'right'); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(bx - w, by - 5 * u, w, 4 * u); c.fillStyle = T.lite; c.fillRect(bx - w, by - 5 * u, w * (1 - r.reload / r.gun.reload), 4 * u); }
            else { const left = rgLeft(r), low = r.ammo <= Math.ceil(r.gun.mag / 5) && !r.load, m = '/' + (r.bag ? left : r.gun.mag), w = wide(m, 20); put(m, bx, by - 3 * u, 20, !left ? T.hot : left < r.gun.mag ? T.gold : null, 'right', left < r.gun.mag ? 1 : 0.75); put(String(r.ammo), bx - w - 5 * u, by - 3 * u, 42, low ? T.hot : null, 'right'); if (low && left > 0) { face(15); cap('R', bx - w - 5 * u - wide(String(r.ammo), 42) - 32 * u, by - 6 * u, 15); } if (r.load) { const L = r.load, l = 92 * u; c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(bx - l, by + 5 * u, l, 4 * u); c.fillStyle = T.lite; c.fillRect(bx - l, by + 5 * u, l * Math.min(1, (L.i + 1 - r.reload / L.T) / L.n), 4 * u); } } }
            // The crosshair steps aside for the gun's own sights.
            const a = idle ? 0 : Math.max(0, Math.min(1, (0.7 - r.ads) / 0.35)) * (r.act ? 0.3 : 1) * (1 - Math.min(1, 3 * lens)), sc = rgSpread(r) * Math.PI / 180;    // faint while you cannot shoot
            if (a > 0) { c.globalAlpha = a; rgCross(c, X, Y, S.set, Math.max(1, u), Math.max(3 * u, S.focal * Math.tan(sc)) * S.set.size); c.globalAlpha = 1; }
        }
        // The knife's trail: the strip its blade has just swept, thinning out behind it.
        if (r.act && r.act.k === 'blow' && r.act.t > 0.1 && r.act.t < 0.33 && !S.calm) {
            const F = 0.632 * Math.sqrt(W * H), at = (t, s) => { const q = rgPath(RG_SLASH, t), turn = (a, b, v) => [b * Math.cos(a) - v * Math.sin(a), b * Math.sin(a) + v * Math.cos(a)]; let [x, y, z] = [0, 0.3 + 0.8 * s, 0.012 + 0.6 * s]; [y, z] = turn(q[3], y, z); [x, y] = turn(q[4], x, y); [x, z] = turn(q[5], x, z); return [X + (x + q[0]) / (y + q[1]) * F, Y - (z + q[2]) / (y + q[1]) * F]; };
            for (let i = 0; i < 10; i++) { const t = r.act.t - 0.007 * i, a = 0.3 * (1 - i / 10) * Math.min(1, (0.33 - r.act.t) * 12); if (t < 0.107) break; const s = 0.12 + 0.0125 * i, p = [at(t, s), at(t, 0.25), at(t - 0.007, 0.25), at(t - 0.007, s + 0.0125)]; c.fillStyle = 'rgba(236,242,255,' + a + ')'; c.beginPath(); p.forEach((q, j) => (j ? c.lineTo(...q) : c.moveTo(...q))); c.fill(); }
        }
        if (S.mark) { const q = 1 - S.mark.t / 0.22, a = 7 * u, b = (13 + 5 * (1 - q)) * u; c.globalAlpha = q; [['rgba(0,0,0,.6)', 4.5], [S.mark.bad ? T.hot : S.mark.head ? T.gold : S.mark.steel ? '#8FB8E8' : '#FFFFFF', 2.4]].forEach(([k, w]) => { c.strokeStyle = k; c.lineWidth = w * u; c.beginPath(); [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([i, j]) => { c.moveTo(X + a * i, Y + a * j); c.lineTo(X + b * i, Y + b * j); }); c.stroke(); }); c.globalAlpha = 1; }
        S.pops.forEach(p => put(p.text, X + 26 * u, Y - (14 + 34 * p.t) * u, 23, ink[p.ink], 'left', Math.min(1, (0.9 - p.t) * 4)));
        if (S.say && S.locked && !S.keys.list) { const q = S.say, a = Math.min(1, q.t * 12, (q.life - q.t) * 6); put(q.text, X, H * 0.3, 40 * Math.min(1, (W - 24) / wide(q.text, 40)), q.hot ? T.hot : null, null, a); if (q.sub) put(q.sub, X, H * 0.3 + 26 * u, 17, null, null, a); }
        if (!S.locked && S.fly > 0.5) put('Click to take aim', X, Y + 26 * u, 26, T.lite);
    }

    // Through a scope: the dark round the glass, the wires (the bolt gun's fine cross, the .50's lit chevron), how far off what you aim at is,
    // and the breath you hold.
    function rgScope(c, u, q, put) {
        const S = rgS, r = S.run, T = S.tok, W = S.W, H = S.H, X = W / 2, Y = H / 2, [ox, oy, R] = rgGlass(r, q);
        c.save(); c.globalAlpha = Math.min(1, q * 2.4); c.fillStyle = '#050407'; c.beginPath(); c.rect(0, 0, W, H); c.moveTo(ox + R, oy); c.arc(ox, oy, R, 0, 6.2832, true); c.fill('evenodd');
        const g = c.createRadialGradient(ox, oy, R * 0.8, ox, oy, R + 1); g.addColorStop(0, 'rgba(5,4,7,0)'); g.addColorStop(0.75, 'rgba(5,4,7,.45)'); g.addColorStop(1, 'rgba(5,4,7,1)'); c.fillStyle = g; c.beginPath(); c.arc(ox, oy, R + 1, 0, 6.2832); c.fill();
        c.strokeStyle = 'rgba(120,150,255,.2)'; c.lineWidth = 1.5 * u; c.beginPath(); c.arc(ox, oy, R * 0.985, 3.5, 5.2); c.stroke();
        c.globalAlpha = Math.max(0, 2 * q - 1); c.beginPath(); c.arc(ox, oy, R * 0.97, 0, 6.2832); c.clip();
        const line = (x0, y0, x1, y1, w, k) => [['rgba(255,255,255,.2)', w + 1.6], [k || '#08070A', w]].forEach(([ink, t]) => { c.strokeStyle = ink; c.lineWidth = t; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }), z = Math.max(1, u), m = 0.085 * R;
        if (r.gun.bolt) {
            [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { line(X + a * 0.03 * R, Y + b * 0.03 * R, X + a * R, Y + b * R, 1.1 * z); if (b >= 0) line(X + a * 0.56 * R, Y + b * 0.56 * R, X + a * R, Y + b * R, 4.4 * z); for (let i = 1; i < 6; i++) { const s = (i % 2 ? 0.014 : 0.026) * R; line(X + a * i * m - b * s, Y + b * i * m - a * s, X + a * i * m + b * s, Y + b * i * m + a * s, 1.1 * z); } });
            c.fillStyle = S.set.ink; c.beginPath(); c.arc(X, Y, 1.5 * z, 0, 7); c.fill();
        } else {
            const red = '#FF4353'; [[-1, 0], [1, 0]].forEach(([a]) => { line(X + a * 0.2 * R, Y, X + a * 0.5 * R, Y, 1.4 * z); line(X + a * 0.5 * R, Y, X + a * R, Y, 5 * z); }); line(X, Y + 0.56 * R, X, Y + R, 5 * z);
            c.lineJoin = 'miter'; [['rgba(0,0,0,.55)', 4 * z], [red, 2 * z]].forEach(([k, t]) => { c.strokeStyle = k; c.lineWidth = t; c.beginPath(); c.moveTo(X - 0.055 * R, Y + 0.06 * R); c.lineTo(X, Y); c.lineTo(X + 0.055 * R, Y + 0.06 * R); c.stroke(); });
            [2, 3, 4, 5].forEach(i => line(X - (0.075 - 0.01 * i) * R, Y + i * m, X + (0.075 - 0.01 * i) * R, Y + i * m, 1.3 * z, red));
        }
        c.restore();
        if (q < 1) return;
        const far = rgTrace(r, [r.x, r.y, rgEye(r)], rgDir(r.yaw + r.sway[0], r.pitch + r.sway[1])); if (far.far < r.w.H) put(Math.round(far.far) + ' m', X + 0.34 * R, Y + 0.42 * R, 17, far.hit && !far.hit.no ? T.lite : null, 'left', 0.95); put((S.set.power[r.arm] || rgHold(r).zoom) + '×', X - 0.34 * R, Y + 0.42 * R, 17, null, 'right', 0.85);
        // What the wheel does, while it matters: a slim scale, where on it you are.
        if (S.dial > 0) { const [a, b] = RG_POWER, x = X - 0.62 * R, h = 0.36 * R, at = v => Y + h / 2 - h * (v - a) / (b - a); c.globalAlpha = Math.min(1, 4 * S.dial); c.fillStyle = 'rgba(6,4,10,.45)'; c.fillRect(x - u, at(b) - u, 3 * u, h + 2 * u); c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x, at(b), u, h); for (let v = a; v <= b; v++) c.fillRect(x - 4 * u, at(v) - u / 2, 9 * u, u); c.fillStyle = T.lite; c.fillRect(x - 7 * u, at(rgPower(r)) - 1.5 * u, 15 * u, 3 * u); c.globalAlpha = 1; put(b + '×', x - 12 * u, at(b) + 5 * u, 13, null, 'right', Math.min(0.85, 4 * S.dial)); put(a + '×', x - 12 * u, at(a) + 5 * u, 13, null, 'right', Math.min(0.85, 4 * S.dial)); }
        // The breath, along the glass's lower edge.
        if (r.lung < 0.999 || r.gasp) { const b = R * 0.9, a = 0.42; c.lineCap = 'round'; [['rgba(255,255,255,.28)', 1], [r.gasp ? T.hot : T.lite, r.lung]].forEach(([k, v]) => { if (v < 0.01) return; c.strokeStyle = k; c.lineWidth = 5 * u; c.beginPath(); c.arc(X, Y, b, 1.5708 - a * v, 1.5708 + a * v); c.stroke(); }); c.lineCap = 'butt'; if (r.gasp) put('Out of breath', X, Y + 0.8 * R, 15, T.hot); }
    }

    // ── The menus ─────────────────────────────────────────────────────
    // Where to: a choice, if an event has more than one place.
    const rgWhere = C => (C.places && C.places.length > 1 ? '<div class="rg-opts rg-where is-map" role="radiogroup" aria-label="Where">' + C.places.map(k => { const on = C.place() === k; return '<button type="button" class="rg-opt" role="radio" data-act="place:' + k + '" aria-checked="' + on + '" aria-pressed="' + on + '"><span>' + RK_PLACES[k].name + '<small>' + (rgBest(rgS.pick, k) ? 'Best ' + rgNum(rgS.pick, rgBest(rgS.pick, k)) : 'No best yet') + '</small></span></button>'; }).join('') + '</div>' : '');
    // Which sidearm, where there are both.
    const rgHips = C => (C.guns && C.guns.includes('eagle') ? '<div class="rg-opts rg-where" role="radiogroup" aria-label="Sidearm">' + RG_HIPS.map(k => { const on = rgS.set.hip === k; return '<button type="button" class="rg-opt" role="radio" data-act="hip:' + k + '" aria-checked="' + on + '" aria-pressed="' + on + '">' + RG_GUNS[k].name + '</button>'; }).join('') + '</div>' : '');
    const rgSetText = k => { const v = rgS.set[k]; return k === 'fov' ? v + '°' : k === 'size' ? Math.round(v * 100) + '%' : v.toFixed(2); };
    function rgUi() {
        const S = rgS, id = S.pick, C = rgCard(id), state = !S.G ? 'none' : S.sheet ? 'set' : S.state === 'run' ? S.paused ? 'pause' : S.bag ? 'bag' : 'run' : S.state;
        const btn = (act, k, t, go) => '<button type="button" class="rg-b' + (go ? ' is-go' : '') + '" data-act="' + act + '"><kbd>' + k + '</kbd>' + t + '</button>', ico = (act, k, t) => '<button type="button" class="rg-ico" data-act="' + act + '" aria-label="' + t + '" title="' + t + '">' + rgIcon(k) + '</button>';
        const pars = () => '<div class="rg-pars">' + [3, 2, 1].map((m, i) => '<span>' + rgDisc(m) + (!rgPts(id) ? C.par[i] : C.par[0] < 10000 ? C.par[i].toLocaleString('en-US') : C.par[i] / 1000 + 'K') + '</span>').join('') + '<span>' + rgUnit(id) + '</span></div>';
        const top = t => '<div class="rg-top"><b>' + t + '</b><span>' + ico('set', 'set', 'Settings') + (S.max ? ico('max', 'min', 'Leave the large view') : ico('max', 'max', 'Large view')) + '</span></div>';
        let h = '';
        if (state === 'none') h = '<div class="rg-mid"><div class="rg-h">No 3D graphics</div><p>The range needs graphics acceleration. In the browser’s Settings, under System, turn on “Use graphics acceleration when available”, then restart it.</p></div>';
        else if (state === 'menu') h = top(S.max ? 'Shooting Range' : '') + '<div class="rg-low">' + (rgGroups().length > 1 ? '<div class="rg-tabs" role="tablist">' + rgGroups().map((g, i) => '<button type="button" role="tab" class="rg-tab" data-act="group:' + i + '" aria-selected="' + g[1].includes(id) + '">' + g[0] + '</button>').join('') + '</div>' : '') + '<div class="rg-menu" role="listbox" aria-label="What to shoot">' + rgGroupOf(id)[1].map(k => { const v = rgBest(k), m = rgMedal(k, v); return '<button type="button" role="option" class="rg-row" data-pick="' + k + '" aria-selected="' + (k === id) + '"><span class="rg-n">' + rgCard(k).name + '<small>' + rgTag(k) + '</small></span><span class="rg-v">' + (v ? rgNum(k, v) + ' <u>' + (v === 1 ? rgUnit(k).replace(/^wins$/, 'win') : rgUnit(k)) + '</u>' : '') + '</span>' + (rgCard(k).par ? rgDisc(m) : '') + '</button>'; }).join('') + '</div>' + (C.about ? '<p class="rg-about">' + (typeof C.about === 'function' ? C.about() : C.about) + '</p>' : '') + (C.lobby ? ryHTML() : (C.picks ? C.picks() : rgWhere(C) + rgHips(C)) + '<div class="rg-foot">' + (C.par ? pars() : '<span></span>') + btn('play', 'Space', 'Shoot', 1) + '</div>') + '</div>';
        else if (state === 'pause' && S.ask) h = top('') + '<div class="rg-halt"><div class="rg-mid" role="alertdialog" aria-label="Are you sure?"><div class="rg-kick">' + C.name + '</div><div class="rg-h">' + (S.ask === 'quit' ? 'Leave?' : 'Start again?') + '</div><p>' + (C.lobby ? 'The match goes on without you, and what you did in it is lost.' : 'Your progress will be lost.') + ' Are you sure?</p><div class="rg-col">' + btn('resume', 'Space', 'Keep playing', 1) + btn('sure', 'Y', S.ask === 'quit' ? 'Yes, leave' : 'Yes, start again') + '</div></div></div>';
        else if (state === 'pause') h = top('') + '<div class="rg-halt"><div class="rg-mid"><div class="rg-kick">' + C.name + '</div><div class="rg-h">' + (C.lobby ? 'It goes on' : 'Paused') + '</div>' + (C.lobby ? '<p>Online nothing pauses. After five seconds nothing can hurt you, but you are no help either.</p>' : '') + '<div class="rg-col">' + btn('resume', 'Space', C.lobby ? 'Back in' : 'Resume', 1) + (C.lobby ? '' : btn('again', 'R', 'Start again')) + btn('quit', 'Esc', C.lobby ? C.leave || 'Leave the squad' : 'Leave') + '</div>' + '</div>' + rgKeyHTML(S.run) + '</div>';
        else if (state === 'done') {
            const q = S.res, want = q.medal < 3 && !q.fail ? C.par[2 - q.medal] : 0, v = RG_COURSES[id] ? q.value / 1000 : q.value, off = Math.abs(want - v);
            h = top('') + '<div class="rg-mid" role="status"><div class="rg-kick">' + C.name + '</div>' + (q.title ? '<div class="rg-h">' + q.title + '</div><div class="rg-big"><b>' + q.big + '</b></div>' : q.fail ? '<div class="rg-h">Three false starts</div>' : '<div class="rg-big">' + rgDisc(q.medal, 1) + '<b>' + rgNum(id, q.value) + '</b><u>' + rgUnit(id) + '</u></div>') +
                (q.sub ? '<div class="rg-sub">' + q.sub + '</div>' : q.best ? '<div class="rg-plate">New best</div>' : '<div class="rg-sub">' + (q.old ? 'Best ' + rgNum(id, q.old) + ' ' + rgUnit(id) : rgPts(id) ? 'No best yet' : 'Not timed') + '</div>') +
                '<dl class="rg-lines">' + q.lines.concat(S.run.shots ? [['Accuracy', q.acc + '%']] : [], q.xp ? [['XP', '+' + q.xp]] : []).map(l => '<div><dt>' + l[0] + '</dt><dd>' + l[1] + '</dd></div>').join('') + '</dl>' +
                (want ? '<div class="rg-sub">' + (C.unit ? Math.ceil(off) + ' ' + (off > 1 ? C.unit : C.unit.replace(/s$/, '')) : rgPts(id) ? Math.ceil(off).toLocaleString('en-US') + ' pts' : id === 'draw' ? Math.ceil(off) + ' ms' : off.toFixed(2) + ' s') + ' to ' + RG_RANK[q.medal + 1] + '</div>' : '') +
                '<div class="rg-btns">' + (C.lobby ? btn('menu', 'Space', C.again || 'To the squad', 1) : btn('play', 'Space', 'Again', 1)) + (rgNextId() === id ? '' : btn('next', 'N', rgCard(rgNextId()).name)) + (C.lobby ? '' : btn('menu', 'Esc', 'Menu')) + '</div></div>';
        } else if (state === 'set') {
            const s = S.set, bar = (k, t, a, b, n) => '<label class="rg-set"><span>' + t + '<b data-out="' + k + '">' + rgSetText(k) + '</b></span><input type="range" data-set="' + k + '" min="' + a + '" max="' + b + '" step="' + n + '" value="' + s[k] + '"></label>';
            const pick = (act, v, t, on) => '<button type="button" class="rg-opt" data-act="' + act + ':' + v + '" aria-pressed="' + !!on + '">' + t + '</button>';
            h = '<div class="rg-sheet" role="dialog" aria-label="Settings"><div class="rg-top"><b>Settings</b><span>' + ico('shut', 'close', 'Close') + '</span></div>' +
                '<div class="rg-set"><span>Graphics</span><div class="rg-opts">' + pick('gfx', 'low', 'Low', rgLow()) + pick('gfx', 'high', 'High', !rgLow()) + '</div><small>Low is for a slow PC: simpler guns and textures, no reflections or light rays. High has everything on.</small></div>' +
                bar('sens', 'Sensitivity', 0.1, 5, 0.05) + bar('fov', 'Field of view', 75, 115, 1) +
                '<div class="rg-set"><span>Sights (right click)</span><div class="rg-opts">' + pick('hold', 1, 'Hold', s.hold) + pick('hold', 0, 'Toggle', !s.hold) + '</div></div>' +
                '<div class="rg-set"><span>Camera in a roll (G)</span><div class="rg-opts">' + pick('spin', 1, 'Full turn', rgSpin()) + pick('spin', 0, 'Gentle', !rgSpin()) + '</div></div>' +
                '<label class="rg-set is-row"><span>Invert up and down</span><input type="checkbox" data-set="invY"' + (s.invY ? ' checked' : '') + '></label>' +
                '<div class="rg-set"><span>Crosshair</span><div class="rg-opts">' + Object.keys(RG_XH).map(k => pick('xh', k, '<canvas class="rg-xh" data-xh="' + k + '" width="68" height="68" role="img" aria-label="' + RG_XH[k] + '"></canvas>', s.xh === k)).join('') + '</div><div class="rg-inks">' + RG_INKS.map(k => '<button type="button" class="rg-inkb" data-act="ink:' + k + '" aria-pressed="' + (s.ink.toUpperCase() === k) + '" aria-label="Colour ' + k + '" style="--k:' + k + '"></button>').join('') + '</div></div>' + bar('size', 'Crosshair size', 0.6, 2, 0.1) +
                '<div class="rg-set"><span>Red dot (SMG, M249)</span><div class="rg-opts">' + Object.keys(RG_DOTS).map(k => pick('dot', k, '<canvas class="rg-xh" data-dot="' + k + '" width="68" height="68" role="img" aria-label="' + RG_DOTS[k] + '"></canvas>', s.dot === k)).join('') + '</div><div class="rg-inks">' + RG_DOTINKS.map(k => '<button type="button" class="rg-inkb" data-act="dotink:' + k + '" aria-pressed="' + (s.dotInk.toUpperCase() === k) + '" aria-label="Colour ' + k + '" style="--k:' + k + '"></button>').join('') + '</div></div>' +
                (RG_MORE[id] ? '<div class="rg-set"><span>Blood</span><div class="rg-opts">' + pick('blood', 1, 'On', s.blood !== false) + pick('blood', 0, 'Off', s.blood === false) + '</div></div>' : '') + '</div>';
        }
        if (state === 'bag') { h = ivHTML(); S.bag.sig = ''; }
        S.el.dataset.state = state; S.ui.innerHTML = h; if (state === 'bag') ivPaint();
        if (state === 'set') rgXhShow();
        if ((state === 'pause' || state === 'done') && (S.max || S.hover)) { const b = S.ui.querySelector('.is-go'); if (b) b.focus({ preventScroll: true }); }
    }
    function rgXhShow() { rgS.ui.querySelectorAll('.rg-xh').forEach(cv => { const c = cv.getContext('2d'); c.clearRect(0, 0, 68, 68); if (cv.dataset.dot) rgDot(c, 34, cv.dataset.dot === 'chevron' ? 27 : 34, cv.dataset.dot, rgS.set.dotInk, 1.55); else rgCross(c, 34, 34, Object.assign({}, rgS.set, { xh: cv.dataset.xh }), 2, 7); }); }
