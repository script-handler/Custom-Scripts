    // ═══════════════════════════════════════════════════════════════════
    // SNAKE: PICTURE, SKINS, LOOP
    // ═══════════════════════════════════════════════════════════════════
    // In units of 368 (GK_N, the game kit). The ground with its walls and the fruits are pictures; a frame draws the snake over them.
    // The stone frame stands in the margin, not in cells: the field is 20 × 20 in every mode.
    const SNAKE_WALL_PX = 7;
    let snakeSkinTime = 0, snakeFoodT = 0, snakeBannerT = 0, snakePics = {}, snakeBits = [], snakePops = [], snakeClock = {};

    // Skins: [light, body, dark]. What unlocks one is on the player's honour, nothing depends on it.
    const SNAKE_SKINS = {
        emerald:  { name: 'Emerald Green', colors: ['#9CF5D2', '#2FC795', '#0B5A45'], pattern: 'none', unlock: null },
        ruby:     { name: 'Ruby Red', colors: ['#FFB3AE', '#E5484D', '#6B0F1E'], pattern: 'dots', unlock: 'snakeEndless' },
        sapphire: { name: 'Sapphire Blue', colors: ['#A9D6FF', '#3D8BF2', '#0F3672'], pattern: 'stripes', unlock: 'snakeWalled' },
        gold:     { name: 'Gold', colors: ['#FFF0B8', '#F5BC42', '#7D5209'], pattern: 'dots', unlock: 'snakeGourmand' },
        prism:    { name: 'Prism', colors: null, pattern: 'stripes', unlock: 'snakeConqueror', legendary: true }
    };
    const snakeSkinUnlocked = id => !!SNAKE_SKINS[id] && (!SNAKE_SKINS[id].unlock || (userXP.achievements || []).includes(SNAKE_SKINS[id].unlock));
    // Emerald while the saved one is locked: from the cloud the settings can come before the badges.
    const snakeActiveSkinId = () => (snakeSkinUnlocked(userPreferences.snakeSkin) ? userPreferences.snakeSkin : 'emerald');
    function snakeSetSkin(id) { if (!snakeSkinUnlocked(id)) return; userPreferences.snakeSkin = id; savePreferences(); renderSnakeSkinTray(); drawSnakeGame(); }
    // The three colours idx cells behind the head: darker towards the tail in 12 steps, or (Prism) a rainbow running along it.
    const snakeTones = {};
    function snakeSegmentColors(skin, idx, total) {
        if (skin.legendary) { const h = (((snakeSkinTime * 60 - idx * 9) % 360) + 360) % 360; return [`hsl(${h},95%,80%)`, `hsl(${h},85%,58%)`, `hsl(${(h + 320) % 360},70%,26%)`]; }
        const p = Math.min(12, Math.round(idx / Math.max(14, total - 1) * 12)), [a, b, c] = skin.colors, id = b + p;
        return snakeTones[id] || (snakeTones[id] = [gkTone(a, -p * 0.024), gkTone(b, -p * 0.034), c]);
    }

    function snakeBoardMetrics() { const pad = Object.values(snakeWrap).every(Boolean) ? 0 : SNAKE_WALL_PX; return { pad, cs: (GK_N - pad * 2) / snakeGridSize }; }
    const snakePic = (id, w, h, draw) => snakePics[id] || (snakePics[id] = gkPic(w, h, snakeCanvas.k, draw));

    // ── The ground ──
    // A lagoon at night in two tones; walls of pale stone that stand up from it; open edges shine.
    function snakeGround(g, m) {
        const N = GK_N, { pad, cs } = m, at = i => pad + i * cs; let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
        g.fillStyle = '#123039'; g.fillRect(0, 0, N, N); g.fillStyle = '#163843';
        for (let y = 0; y < 20; y++) for (let x = y % 2; x < 20; x += 2) g.fillRect(at(x), at(y), cs, cs);
        for (let i = 0; i < 150; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(120,220,205,.07)' : 'rgba(0,0,0,.10)'; g.beginPath(); g.ellipse(rnd() * N, rnd() * N, 1 + rnd() * 3, 0.7 + rnd(), 0, 0, 7); g.fill(); }
        const v = g.createRadialGradient(N / 2, N * 0.42, N * 0.2, N / 2, N / 2, N * 0.74); v.addColorStop(0, 'rgba(110,235,215,.09)'); v.addColorStop(1, 'rgba(3,8,18,.5)'); g.fillStyle = v; g.fillRect(0, 0, N, N);
        const stone = (x, y, w, h) => { g.fillStyle = '#D3B79B'; g.fillRect(x, y, w, h); for (let i = 0; i < w * h / 26; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(90,55,45,.16)' : 'rgba(255,245,225,.24)'; g.fillRect(x + rnd() * (w - 1.5), y + rnd() * (h - 1.5), 1.5, 1.2); } };
        // Shadows, then fronts, then tops: neighbours join into one wall.
        const cells = [...snakeWalls].map(c => c.split(',').map(Number)), lift = 4;
        g.fillStyle = 'rgba(2,8,14,.42)'; cells.forEach(([x, y]) => g.fillRect(at(x) + 2, at(y) + 4, cs + 2, cs + 2));
        g.fillStyle = '#7F5E52'; cells.forEach(([x, y]) => g.fillRect(at(x), at(y) + 2, cs, cs));
        cells.forEach(([x, y]) => {
            const has = (dx, dy) => snakeWalls.has(snakeKey(x + dx, y + dy)), X = at(x), Y = at(y); stone(X, Y - 1, cs + 0.3, has(0, 1) ? cs + 1.3 : cs + 2 - lift);
            g.fillStyle = 'rgba(255,248,232,.7)'; if (!has(0, -1)) g.fillRect(X, Y - 1, cs, 1.3); if (!has(-1, 0)) g.fillRect(X, Y - 1, 1, cs - lift + 2);
            g.fillStyle = 'rgba(95,62,52,.4)'; if ((x + y) % 2) { if (has(-1, 0)) g.fillRect(X, Y, 0.9, cs - lift); } else if (has(0, -1)) g.fillRect(X, Y - 0.5, cs, 0.9);
        });
        [['left', 0, 0, 0, 1], ['right', N, 0, -1, 1], ['top', 0, 0, 1, 0], ['bottom', 0, N, 1, -1]].forEach(([id, x, y, dx, dy]) => {
            const side = id === 'left' || id === 'right', far = id === 'right' || id === 'bottom';
            if (snakeWrap[id]) {
                const l = side ? g.createLinearGradient(x, 0, x + (far ? -16 : 16), 0) : g.createLinearGradient(0, y, 0, y + (far ? -16 : 16)); l.addColorStop(0, 'rgba(120,240,225,.6)'); l.addColorStop(0.2, 'rgba(120,240,225,.24)'); l.addColorStop(1, 'rgba(120,240,225,0)');
                g.fillStyle = l; g.fillRect(side && far ? N - 16 : 0, !side && far ? N - 16 : 0, side ? 16 : N, side ? N : 16); return;
            }
            const X = side && far ? N - pad : 0, Y = !side && far ? N - pad : 0, w = side ? pad : N, h = side ? N : pad;
            if (!far) { g.fillStyle = 'rgba(2,8,14,.4)'; g.fillRect(pad, pad, side ? 3 : N - 2 * pad, side ? N - 2 * pad : 4); }
            stone(X, Y, w, h); g.fillStyle = 'rgba(95,62,52,.4)'; for (let i = 1; i < 10; i++) g.fillRect(side ? X : i * N / 10, side ? i * N / 10 : Y, side ? w : 1, side ? 1 : h);
            g.fillStyle = far ? 'rgba(255,248,232,.6)' : '#7F5E52'; g.fillRect(side ? (far ? X : pad - 1.4) : 0, side ? 0 : far ? Y : pad - 1.6, side ? 1.4 : N, side ? N : 1.6);
        });
    }
    // An orange with its leaf; the golden bite is a golden one.
    function snakeFruit(g, gold) {
        const [a, b, c] = gold ? ['#FFF8D2', '#FFCB3D', '#A86A08'] : ['#FFD59A', '#FF8A2B', '#B8420E'], l = g.createRadialGradient(9.4, 10, 0.6, 12, 13, 8.4);
        l.addColorStop(0, a); l.addColorStop(0.4, b); l.addColorStop(1, c); g.fillStyle = l; g.beginPath(); g.arc(12, 13, 7.6, 0, 7); g.fill();
        g.fillStyle = 'rgba(120,45,0,.24)'; [[14, 10], [16, 14], [12.4, 15], [9, 17], [15, 17.6], [8, 13.4]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 0.5, 0, 7); g.fill(); });
        g.fillStyle = 'rgba(255,255,255,.72)'; g.beginPath(); g.ellipse(9.2, 9.6, 2.1, 1.2, -0.7, 0, 7); g.fill();
        g.strokeStyle = '#5B3A1E'; g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath(); g.moveTo(12, 6.2); g.quadraticCurveTo(12, 4.6, 12.8, 3.6); g.stroke();
        g.fillStyle = '#5FD07A'; g.beginPath(); g.moveTo(12.4, 5); g.quadraticCurveTo(15, 0.8, 19.6, 3); g.quadraticCurveTo(16.4, 7, 12.4, 5); g.fill();
    }
    function snakeDrawFood(m, cell, gold, age, left) {
        const g = snakeCtx, x = m.pad + (cell.x + 0.5) * m.cs, y = m.pad + (cell.y + 0.5) * m.cs, p = Math.min(1, age * 4), s = Math.max(0, 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2) * (m.cs / 18) * (gold ? 1.12 : 1), bob = Math.sin(snakeSkinTime * 3.2) * 0.7;
        if (gold) gkGlow(g, x, y, 22, '#FFCB3D', 0.55 + 0.15 * Math.sin(snakeSkinTime * 6));
        g.fillStyle = 'rgba(2,8,14,.4)'; g.beginPath(); g.ellipse(x + 1, y + 7.4, 6.6 * s, 2.4 * s, 0, 0, 7); g.fill();
        g.drawImage(snakePic(gold ? 'gold' : 'fruit', 24, 24, c => snakeFruit(c, gold)), x - 12 * s, y - 12.6 * s + bob, 24 * s, 24 * s);
        // The moves left run out round it, red at the last third.
        if (gold) { g.strokeStyle = left > 0.35 ? '#FFFFFF' : '#FF5A6E'; g.lineWidth = 1.8; g.lineCap = 'butt'; g.beginPath(); g.arc(x, y, 12.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); g.stroke(); }
    }
    const snakeBigFoodRemaining = t => (snakeBigFood ? gkClamp((snakeBigFood.left - t) / SNAKE_BIG_FOOD_TICKS, 0, 1) : 0);

    // ── The snake ──
    // As it lies t of the way (0–1) through a tick: points a quarter cell apart, head first, { x, y } in cells and d, cells behind the
    // head. Only its two ends move, the rest keeps to its cells, and a turn is a curve. Cells run on past an edge ({ x: 20 }, { x: -1 }), so a wrap
    // is no gap: snakeInk puts each piece where it belongs.
    function snakeSpine(t) {
        const step = (a, b) => { const d = b - a; return d > 1 ? -1 : d < -1 ? 1 : d; }, u = [{ ...snakeBody[0] }], raw = snakeMoved && snakeLeft ? [...snakeBody, snakeLeft] : snakeBody;
        for (let i = 1; i < raw.length; i++) u.push({ x: u[i - 1].x + step(raw[i - 1].x, raw[i].x), y: u[i - 1].y + step(raw[i - 1].y, raw[i].y) });
        const from = snakeMoved && !snakeDying ? 1 - t : 0, to = snakeBody.length - 1 + (snakeMoved && snakeLeft ? from : 0), out = [];
        const place = s => {
            const i = Math.min(u.length - 1, Math.round(s)), f = s - i, C = u[i], A = u[i - 1] || (u[i + 1] ? { x: 2 * C.x - u[i + 1].x, y: 2 * C.y - u[i + 1].y } : C), B = u[i + 1] || { x: 2 * C.x - A.x, y: 2 * C.y - A.y };
            const E = f < 0 ? A : B, q = Math.abs(f), k = f + 0.5, w = gkClamp(Math.min(s - from, to - s) * 1.6, 0, 1);       // the ends go through the middle of a cell, or they would jump at the next tick
            const line = n => C[n] + (E[n] - C[n]) * q, bend = n => (1 - k) ** 2 * (A[n] + C[n]) / 2 + 2 * k * (1 - k) * C[n] + k * k * (B[n] + C[n]) / 2;
            return { x: line('x') * (1 - w) + bend('x') * w, y: line('y') * (1 - w) + bend('y') * w, d: s - from };
        };
        for (let s = from; s < to; s += 0.25) out.push(place(s));
        out.push(place(to)); return out;
    }
    // How thick it is d cells behind the head: a neck, thinner over the last three cells, swollen where something goes down.
    const snakeTaper = (d, total) => Math.min(1, 0.3 + 0.7 * gkClamp((total - 1 - d) / 3, 0, 1) ** 0.7, 0.7 + d * 0.2);
    const snakeBulgeScale = (d, t) => 1 + snakeBulges.reduce((most, b) => Math.max(most, (1 - Math.abs(b.pos - 1 + t - d) / 1.6) * (b.size ? 0.45 : 0.3)), 0);
    // Where to draw what lies at v (0–20): there, and on the far side too if it reaches over an open edge.
    const snakeTwice = (v, halfWide, open) => (!open ? [0] : v < halfWide ? [0, snakeGridSize] : v > snakeGridSize - halfWide ? [0, -snakeGridSize] : [0]);
    // Strokes along the points in one colour and width at a time, drawn again on the far side where the body lies across an edge.
    function snakeInk(pts, m, r, look, dx = 0, dy = 0) {
        const g = snakeCtx, N = snakeGridSize; let id = '';
        for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1], b = pts[i], [col, w] = look(a), now = col + w.toFixed(1); if (now !== id) { if (id) g.stroke(); id = now; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); }
            const mx = (a.x + b.x) / 2 + 0.5, my = (a.y + b.y) / 2 + 0.5, ox = Math.floor(mx / N) * N, oy = Math.floor(my / N) * N, X = mx - ox, Y = my - oy;
            for (const sx of snakeTwice(X, r, snakeWrap.left)) for (const sy of snakeTwice(Y, r, snakeWrap.top)) {
                const px = m.pad + (0.5 - ox + sx) * m.cs + dx, py = m.pad + (0.5 - oy + sy) * m.cs + dy; g.moveTo(px + a.x * m.cs, py + a.y * m.cs); g.lineTo(px + b.x * m.cs, py + b.y * m.cs);
            }
        }
        if (id) g.stroke();
    }
    function snakeDrawBody(m, t) {
        const g = snakeCtx, N = snakeGridSize, skin = SNAKE_SKINS[snakeActiveSkinId()], total = snakeBody.length, R = m.cs * 0.43, tones = d => snakeSegmentColors(skin, d, total);
        // A death eats it up from the head; a win leaves it whole.
        const gone = snakeEnd && !snakeEnd.won ? gkClamp((snakeDeathT - 180) / (SNAKE_DEATH_MS - 260), 0, 1) * total : 0, all = snakeSpine(t), pts = gone ? all.filter(p => p.d >= gone) : all;
        const wide = p => 2 * R * snakeTaper(p.d, total) * snakeBulgeScale(p.d, snakeDying ? 1 : t), on = p => [m.pad + ((p.x + 0.5) % N + N) % N * m.cs, m.pad + ((p.y + 0.5) % N + N) % N * m.cs];
        g.save(); g.beginPath(); g.rect(m.pad, m.pad, GK_N - 2 * m.pad, GK_N - 2 * m.pad); g.clip(); g.lineCap = g.lineJoin = 'round';
        // Its shadow, its dark rim, the body, the light along its back.
        snakeInk(pts, m, 1, () => ['rgba(2,8,14,.36)', R * 1.8], 1.5, 3.5);
        snakeInk(pts, m, 0.6, p => [tones(p.d)[2], wide(p)]);
        snakeInk(pts, m, 0.6, p => [tones(p.d)[1], wide(p) * 0.8], -0.3, -0.7);
        if (skin.pattern !== 'none') for (let i = 6; i < pts.length - 4; i += skin.pattern === 'dots' ? 4 : 3) {
            const p = pts[i], [x, y] = on(p), w = wide(p) / 2, dx = pts[i + 1].x - pts[i - 1].x, dy = pts[i + 1].y - pts[i - 1].y, l = Math.hypot(dx, dy) || 1; g.fillStyle = g.strokeStyle = tones(p.d)[2]; g.globalAlpha = 0.6;
            if (skin.pattern === 'dots') { g.save(); g.translate(x, y); g.rotate(Math.atan2(dy, dx)); g.beginPath(); g.ellipse(0, -0.6, w * 0.52, w * 0.4, 0, 0, 7); g.fill(); g.restore(); }
            else { g.lineWidth = 2; g.beginPath(); g.moveTo(x + dy / l * w * 0.66, y - dx / l * w * 0.66 - 0.6); g.lineTo(x - dy / l * w * 0.66, y + dx / l * w * 0.66 - 0.6); g.stroke(); }
        }
        g.globalAlpha = 1; snakeInk(pts.filter(p => p.d > 0.5), m, 0.6, p => [tones(p.d)[0], wide(p) * 0.2], -m.cs * 0.09, -m.cs * 0.16);
        if (gone && snakeGameRunning && pts.length) { const [x, y] = on(pts[0]); gkBurst(snakeBits, x, y, skin.legendary ? '#FFC85C' : skin.colors[1], 2, 110); }
        // The head looks along the first third of a cell, so that it turns with the body.
        if (!gone) { const a = all[0], b = all[Math.min(2, all.length - 1)], turn = Math.hypot(a.x - b.x, a.y - b.y) > 0.01 ? Math.atan2(a.y - b.y, a.x - b.x) : Math.atan2(snakeDir.y, snakeDir.x), [x, y] = on(a), r = m.cs * 0.6;
            for (const sx of snakeTwice((x - m.pad) / m.cs, 1.3, snakeWrap.left)) for (const sy of snakeTwice((y - m.pad) / m.cs, 1.3, snakeWrap.top)) snakeDrawHead(x + sx * m.cs, y + sy * m.cs, turn, r, tones(0), snakeBiteOpen(t)); }
        g.restore();
    }
    // How far the jaws are open: they shut as the head reaches the bite.
    function snakeBiteOpen(t) {
        const s = snakeMoving && !snakeDying && snakeStepCell(snakeBody[0], snakeDirQueue[0] || snakeDir); if (!s || !s.ok) return 0;
        return [snakeFood, snakeBigFood].some(f => f && f.x === s.x && f.y === s.y) ? gkClamp(0.25 + t, 0, 1) : 0;
    }
    // Seen from above, as the rest: broad at the jaws, narrow at the snout, the eyes out on the sides. The mouth opens in front: the skull
    // tips back and the lower jaw shows ahead of it, with the fangs over it. open: 0–1.
    function snakeDrawHead(x, y, turn, r, [light, body, dark], open) {
        const g = snakeCtx, T = snakeSkinTime, hurt = snakeEnd && !snakeEnd.won, tip = r * (1.14 - 0.3 * open), oval = (X, Y, w, h, a, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(X, Y, w, h, a, 0, 7); g.fill(); };
        // Half the outline from the nape to the snout and back on the other side; e: a rim that much wider.
        const skull = e => { g.beginPath(); g.moveTo(-r * 1.3, -r * 0.5 - e); for (const s of [-1, 1]) { const P = [[-1.02, 0.62], [-0.86, 1], [-0.34, 0.96], [0.14, 0.9], [0.4, 0.62], [0.72, 0.52]].map(([X, Y]) => [r * X, s * (r * Y + e)]), nose = [[tip - r * 0.06, s * (r * 0.44 + e)], [tip + e, s * r * 0.26], [tip + e, 0]];
            if (s < 0) { g.bezierCurveTo(...P[0], ...P[1], ...P[2]); g.bezierCurveTo(...P[3], ...P[4], ...P[5]); g.bezierCurveTo(...nose[0], ...nose[1], ...nose[2]); } else { g.bezierCurveTo(...nose[1], ...nose[0], ...P[5]); g.bezierCurveTo(...P[4], ...P[3], ...P[2]); g.bezierCurveTo(...P[1], ...P[0], -r * 1.3, r * 0.5 + e); } } g.closePath(); };
        g.save(); g.translate(x, y); g.rotate(turn); g.lineCap = g.lineJoin = 'round';
        if (open) {
            const jaw = r * (1.05 + 0.72 * open), U = (w, end) => { g.beginPath(); g.moveTo(-r * 0.2, -w); g.bezierCurveTo(r * 0.7, -w, end, -w * 0.86, end, 0); g.bezierCurveTo(end, w * 0.86, r * 0.7, w, -r * 0.2, w); g.closePath(); };
            g.fillStyle = dark; U(r * 0.74, jaw + 1); g.fill(); g.fillStyle = body; U(r * 0.68, jaw); g.fill();
            const l = g.createLinearGradient(tip - r * 0.2, 0, jaw, 0); l.addColorStop(0, '#5E0F28'); l.addColorStop(0.55, '#D8496B'); l.addColorStop(1, '#FF9DB0'); g.fillStyle = l; U(r * 0.54, jaw - r * 0.14); g.fill();
        }
        // The tongue, now and then, from the notch of the closed mouth.
        const lick = !open && !hurt && T % 2.4 < 0.9 ? Math.max(0, Math.sin((T % 2.4) * 7)) : 0;
        if (lick > 0.05) { const l = tip + r * 0.75 * lick; g.strokeStyle = '#FF4F7B'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(tip - 1, 0); g.lineTo(l, 0); g.quadraticCurveTo(l + 1.6, -0.4, l + 3.4, -2.3); g.moveTo(l, 0); g.quadraticCurveTo(l + 1.6, 0.4, l + 3.4, 2.3); g.stroke(); }
        if (open > 0.3) for (const s of [-1, 1]) { const f = r * 0.42 * open; g.fillStyle = '#FFFFFF'; g.beginPath(); g.moveTo(tip - r * 0.16, s * r * 0.38); g.lineTo(tip + f, s * r * 0.22); g.lineTo(tip - r * 0.04, s * r * 0.14); g.closePath(); g.fill(); }
        g.fillStyle = dark; skull(0.9); g.fill();
        const l = g.createRadialGradient(-r * 0.1, -r * 0.1, r * 0.1, -r * 0.05, 0, r * 1.25); l.addColorStop(0, light); l.addColorStop(0.5, body); l.addColorStop(1, body); g.fillStyle = l; skull(0); g.fill();
        // Its marks: a dark streak from each eye to the nape, the shield on the crown, the nostrils.
        g.strokeStyle = dark; g.globalAlpha = 0.5;
        for (const s of [-1, 1]) { g.lineWidth = r * 0.17; g.beginPath(); g.moveTo(r * 0.12, s * r * 0.62); g.quadraticCurveTo(-r * 0.45, s * r * 0.8, -r * 1.05, s * r * 0.42); g.stroke(); }
        g.lineWidth = 0.7; g.globalAlpha = 0.4; g.beginPath(); g.moveTo(r * 0.5, 0); g.lineTo(r * 0.3, -r * 0.24); g.lineTo(-r * 0.3, -r * 0.3); g.lineTo(-r * 0.62, 0); g.lineTo(-r * 0.3, r * 0.3); g.lineTo(r * 0.3, r * 0.24); g.closePath(); g.stroke(); g.globalAlpha = 1;
        for (const s of [-1, 1]) oval(tip - r * 0.2, s * r * 0.19, r * 0.07, r * 0.05, 0, dark);
        // Eyes: amber, the pupil a slit that turns to the fruit; shut for a moment every few seconds; crossed out at the end.
        const F = snakeBigFood || snakeFood, to = Math.atan2(F.y - snakeBody[0].y, F.x - snakeBody[0].x) - turn, ex = r * (0.34 - 0.1 * open), er = r * 0.235;
        for (const s of [-1, 1]) {
            const ey = s * r * 0.56;
            if (hurt) { const q = er * 0.8; g.strokeStyle = '#FFFFFF'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(ex - q, ey - q); g.lineTo(ex + q, ey + q); g.moveTo(ex + q, ey - q); g.lineTo(ex - q, ey + q); g.stroke(); continue; }
            oval(ex, ey, er * 1.32, er * 1.1, s * -0.35, dark); if (T % 3.7 < 0.13) continue;
            oval(ex, ey, er * 1.1, er * 0.88, s * -0.35, '#FFD75E'); oval(ex + Math.cos(to) * er * 0.28, ey + Math.sin(to) * er * 0.2, er * 0.68, er * 0.34, s * -0.35, '#14101F'); oval(ex + er * 0.3, ey - er * 0.34, er * 0.22, er * 0.18, 0, '#FFFFFF');
        }
        g.restore();
    }

    // ── A frame ──
    function snakeAte(cell, gold) {
        const m = snakeBoardMetrics(), x = m.pad + (cell.x + 0.5) * m.cs, y = m.pad + (cell.y + 0.5) * m.cs;
        gkBurst(snakeBits, x, y, gold ? '#FFCB3D' : '#FF9A3C', gold ? 18 : 8, gold ? 170 : 120); snakePops.push({ x, y: y - 8, t: 0, s: gold ? '+3' : '+1' }); sfxPlay('bite', gold ? 1 : 0);
    }
    function snakeStageUp() { snakeBannerT = 1.5; sfxPlay('won', 0); }
    function snakeFresh() { snakeBits = []; snakePops = []; snakeBannerT = 0; updateSnakeScoreDisplay(); updateSnakePlayButton(); drawSnakeGame(); }
    function drawSnakeGame(t = 1, dt = 0) {
        const g = snakeCtx; if (!g) return;
        const m = snakeBoardMetrics(), N = GK_N, k = snakeCanvas.k, jolt = snakeDying && !snakeEnd.won && !gkStill() ? Math.max(0, 1 - snakeDeathT / 220) * 3 : 0;
        g.setTransform(k, 0, 0, k, Math.sin(snakeDeathT / 9) * jolt * k, 0);
        g.drawImage(snakePic([m.pad, snakeMode === 'levels' ? snakeStageIdx : snakeMode, snakeWalls.size].join(), N, N, c => snakeGround(c, m)), 0, 0, N, N);
        snakeDrawFood(m, snakeFood, false, dt ? snakeFoodT : 1, 1);
        if (snakeBigFood) snakeDrawFood(m, snakeBigFood, true, (SNAKE_BIG_FOOD_TICKS - snakeBigFood.left + t) * 0.12, snakeBigFoodRemaining(t));
        snakeDrawBody(m, t); gkBits(g, snakeBits, dt, 260);
        snakePops = snakePops.filter(p => { p.t += dt * 1.6; g.globalAlpha = gkClamp(2 - p.t * 2, 0, 1); gkWord(g, p.s, p.x, p.y - gkOut(Math.min(1, p.t)) * 14, 12); g.globalAlpha = 1; return p.t < 1; });
        if (snakeMode === 'levels') gkBar(g, 0, N - 2.5, N, snakeStageEaten / SNAKE_STAGES[snakeStageIdx].goal, GK_PINK);
        // Over the board only while nothing moves on it: a new stage's name, what to press.
        if (snakeBannerT > 0) { g.globalAlpha = gkClamp(Math.min(snakeBannerT * 3, (1.5 - snakeBannerT) * 6), 0, 1); g.fillStyle = 'rgba(8,7,16,.66)'; g.fillRect(0, 64, N, 62); gkWord(g, 'Stage ' + (snakeStageIdx + 1), 184, 88, 24, '#FFFFFF', 0.5, 700); gkWord(g, SNAKE_STAGES[snakeStageIdx].name, 184, 112, 13, '#FFC8DA'); g.globalAlpha = 1; }
        else if (snakeGameRunning && !snakeMoving && !snakeGamePaused) gkWord(g, 'Press an arrow key', 184, 330, 12);
        const rows = [['Score', snakeScore], ['Best', snakeModeBest(snakeMode)], snakeMode === 'levels' ? ['Stage', snakeStageIdx + 1 + ' of ' + SNAKE_STAGES.length] : ['Length', snakeMaxLength]];
        if (snakeGamePaused) gkCard(g, 'Paused', rows, 'P or Play to go on');
        else if (snakeEnd && !snakeDying) gkCard(g, snakeEnd.cause === 'conquered' ? 'All stages cleared' : snakeEnd.won ? 'Board cleared' : 'Game over', rows, 'An arrow key or Play for another', snakeEnd.high && 'New best');
        else if (!snakeGameRunning) gkCard(g, 'Snake', [['Turn', 'Arrows or W A S D'], ['Pause', 'P'], ['Golden bite', '3 points']], 'Click or Play to start');
    }
    // Frames run while there is something to see: none in a pause, none after the end.
    function snakeWake() { cancelAnimationFrame(snakeAnimFrame); snakeClock.was = 0; updateSnakePlayButton(); if (snakeGamePaused) drawSnakeGame(gkClamp(snakeAccumulatorMs / snakeTickInterval, 0, 1)); else if (snakeGameRunning) snakeAnimFrame = requestAnimationFrame(snakeRenderLoop); }
    function snakeRenderLoop(now) {
        if (!snakeGameRunning || snakeGamePaused) return;
        snakeAnimFrame = requestAnimationFrame(snakeRenderLoop);
        const dt = gkPace(snakeClock, now, 0.1); if (!dt) return;
        snakeSkinTime += dt; snakeFoodT += dt; snakeBannerT = Math.max(0, snakeBannerT - dt);
        if (snakeDying) { snakeDeathT += dt * 1000; if (snakeEnd.won && Math.random() < 0.3) gkBurst(snakeBits, 40 + Math.random() * 288, 60 + Math.random() * 160, ['#FF4F8B', '#FFC85C', '#4FD0A5'][Math.floor(Math.random() * 3)], 10, 200); if (snakeDeathT >= SNAKE_DEATH_MS) { snakeFinalizeDeath(); return; } }
        else for (snakeAccumulatorMs += dt * 1000; snakeAccumulatorMs >= snakeTickInterval && !snakeDying;) { snakeAccumulatorMs -= snakeTickInterval; snakeTick(); }
        drawSnakeGame(snakeDying ? 1 : gkClamp(snakeAccumulatorMs / snakeTickInterval, 0, 1), dt);
    }

    // ── The panel ──
    // The stage stands on the mode chip, not on the board, where the snake can be anywhere.
    function updateSnakeScoreDisplay() {
        const mode = document.getElementById('snake-mode-chip'), meta = SNAKE_MODE_META[snakeMode], stage = SNAKE_STAGES[snakeStageIdx];
        if (mode && snakeMode === 'levels') { mode.innerHTML = snakeModeHtml(meta, 'Stage ' + (snakeStageIdx + 1) + '/' + SNAKE_STAGES.length); mode.title = stage.name + ' · ' + snakeStageEaten + '/' + stage.goal + ' eaten'; }
        else if (mode) { mode.innerHTML = snakeModeHtml(meta, meta.label); mode.title = meta.desc; }
        updateGameScoreBtn('snake', snakeScore, snakeModeBest(snakeMode));
    }
    function updateSnakePlayButton() { const b = document.getElementById('snake-play-btn'), on = snakeGameRunning && !snakeGamePaused; if (b) b.innerHTML = on ? attIcon('pause') + ' Pause' : attIcon('play') + ' Play'; }
    function updateSnakeModeButton() {
        const b = document.getElementById('snake-mode-btn'), meta = SNAKE_MODE_META[snakeMode]; if (b) { b.innerHTML = snakeModeHtml(meta, meta.label); b.title = meta.desc; }
        updateSnakeScoreDisplay();
    }

    // Skins: swatches in CSS; a locked one stays in sight and names the badge that earns it.
    function snakeSwatchStyle(id) {
        const { colors: c, pattern, legendary } = SNAKE_SKINS[id]; if (legendary) return 'background:linear-gradient(90deg,#ff5f6d,#ffc371,#47e5bc,#5b7cfa,#c56cf0,#ff5f6d);background-size:300% 100%;animation:gradientFlow 3s linear infinite;';
        const over = pattern === 'dots' ? `radial-gradient(circle,${c[2]} 24%,transparent 27%) 0 0/11px 11px,` : pattern === 'stripes' ? `repeating-linear-gradient(105deg,${c[2]} 0 3px,transparent 3px 10px),` : '';
        return `background:${over}linear-gradient(180deg,${c[0]},${c[1]} 45%,${c[2]} 125%);`;
    }
    function renderSnakeSkinTray() {
        const tray = document.getElementById('snake-skin-tray'); if (!tray) return;
        tray.innerHTML = '<div class="snake-skin-title">' + attIcon('f-skins') + ' Snake Skins</div><div class="snake-skin-grid">' + Object.entries(SNAKE_SKINS).map(([id, skin]) => {
            const open = snakeSkinUnlocked(id), hint = open ? (skin.legendary ? 'Legendary' : 'Unlocked') : (ACHIEVEMENTS[skin.unlock] || { name: 'Locked' }).name;
            return `<button class="snake-skin-card${open ? '' : ' locked'}${id === snakeActiveSkinId() ? ' active' : ''}" data-snake-skin="${id}"${open ? '' : ' disabled'} title="${escapeHtml(skin.name + ' — ' + hint)}"><span class="snake-skin-swatch" style="${snakeSwatchStyle(id)}">${open ? '' : attIcon('lock')}</span>` +
                `<span class="snake-skin-name">${escapeHtml(skin.name)}</span><span class="snake-skin-hint">${escapeHtml(hint)}</span></button>`;
        }).join('') + '</div>';
        tray.onclick = e => { const c = e.target.closest('[data-snake-skin]'); if (c && !c.disabled) snakeSetSkin(c.dataset.snakeSkin); };
    }
    function toggleSnakeSkinTray(force) {
        const tray = document.getElementById('snake-skin-tray'); if (!tray) return;
        const show = typeof force === 'boolean' ? force : tray.style.display !== 'block';
        if (show) { renderSnakeSkinTray(); toggleGameLeaderboard('snake', false); }          // they share this corner
        tray.style.display = show ? 'block' : 'none';
    }

    function initSnakeGame() {
        snakeCanvas = document.getElementById('snake-canvas'); if (!snakeCanvas) return;
        snakeCtx = snakeCanvas.getContext('2d');
        snakeMigrateStorage(); if (SNAKE_MODES.includes(userPreferences.snakeMode)) snakeMode = userPreferences.snakeMode;
        document.addEventListener('keydown', handleSnakeKeyPress); document.addEventListener('visibilitychange', handleSnakeVisibility);
        snakeCanvas.onclick = () => { if (!snakeGameRunning) startSnakeGame(); else if (snakeGamePaused) pauseSnakeGame(); };
        gkSharp(snakeCanvas, () => { snakePics = {}; drawSnakeGame(gkClamp(snakeAccumulatorMs / snakeTickInterval, 0, 1)); });
        updateSnakeModeButton(); resetSnakeGame();
    }
