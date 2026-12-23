    // ═══════════════════════════════════════════════════════════════════
    // LUDO — presentation and interaction
    // ═══════════════════════════════════════════════════════════════════
    // Canvas-drawn, in fixed 344 × 416 space: a 58px strip of player chips and the dice, the
    // 300px board, another strip. Chips and dice sit on their quadrant's side (ludoSeat).

    // ── Board rotation ─────────────────────────────────────────────────
    // Quarter-turns, counter-clockwise. Coordinates rotate (ludoPointXY), never the model or the
    // canvas, so rules and glyphs are untouched. Online, your colour always sits bottom-left.
    function ludoRotation() {
        if (ludoRoom) return (ludoMe() + 1) % 4;
        const P = (typeof userPreferences === 'object' && userPreferences) ? userPreferences : {};
        const n = parseInt(P.ludoRotation, 10);
        return Number.isFinite(n) ? ((n % 4) + 4) % 4 : 0;
    }

    // Grid-line coordinates in [0, LUDO_GRID]: corners, cell centres (x.5) and base slots alike.
    function ludoRotateGrid(gr, gc) {
        const G = LUDO_GRID;
        switch (ludoRotation()) {
            case 1:  return { r: G - gc, c: gr };        // 90° CCW
            case 2:  return { r: G - gr, c: G - gc };    // 180°
            case 3:  return { r: gc,     c: G - gr };    // 90° CW
            default: return { r: gr,     c: gc };
        }
    }

    // The HUD slot a colour's chip belongs in, from where its quadrant ended up.
    function ludoSeat(ci) {
        const q = LUDO_COLORS[ci].quad;
        const p = ludoRotateGrid((q.r0 + q.r1) / 2, (q.c0 + q.c1) / 2);
        return { strip: p.r < LUDO_GRID / 2 ? 'top' : 'bottom', side: p.c < LUDO_GRID / 2 ? 'left' : 'right' };
    }

    // ── Interaction state ──────────────────────────────────────────────
    let ludoPhase      = 'idle';   // idle | awaitRoll | rolling | awaitMove | moving | over
    let ludoAnimFrame  = null;
    let ludoLastFrame  = 0;
    let ludoDiceFace   = 1;
    let ludoDiceTo     = 0;        // the face this tumble lands on
    let ludoDiceTurns  = [2, 2];   // and its turns about each axis
    let ludoDiceSpin   = 0;        // ms left of the tumble
    let ludoTurnLeft   = LUDO_TURN_CLOCK;
    let ludoLegal      = [];       // legal moves for the current roll
    let ludoHop        = null;     // { move, path, idx, t }
    let ludoPulse      = 0;        // drives markers, glows and the dice bob
    let ludoBanner     = null;     // { text, ttl, tone }
    let ludoPending    = null;     // { ms, fn } — loop-driven timer, see ludoAfter
    let ludoRenderPos  = new Map();// token -> drawn position, for hit-testing
    let ludoPopover    = null;     // { token } — which die to spend on that token
    let ludoAwarded    = false;    // endLudoGame idempotency guard
    let ludoStarted    = false;
    let ludoCanvasEl   = null;
    let ludoFx         = [];       // particles
    let ludoFly        = new Map();// captured token → { x, y, t } on its way back to base
    let ludoInk        = '255,255,255';   // the theme's text colour

    // Loop-driven, so cancelling the frame stops every timer too.
    function ludoAfter(ms, fn) { ludoPending = { ms, fn }; }
    function ludoClearPending() { ludoPending = null; }

    // ── Pixel geometry ─────────────────────────────────────────────────
    function ludoPointXY(r, c) {
        const p = ludoRotateGrid(r, c);
        return { x: LUDO_BOARD_X + p.c * LUDO_CELL, y: LUDO_BOARD_Y + p.r * LUDO_CELL };
    }
    function ludoCellCenter(r, c) {
        return ludoPointXY(r + 0.5, c + 0.5);
    }

    // The rect spanning grid lines [r0,r1] × [c0,c1], from both rotated corners.
    function ludoRectXY(r0, c0, r1, c1) {
        const a = ludoPointXY(r0, c0), b = ludoPointXY(r1, c1);
        return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
    }

    // Where token `i` of colour `ci` sits at any step, base (-1) and centre (56) included.
    function ludoPosForStep(ci, i, step) {
        const col = LUDO_COLORS[ci], mid = ludoPointXY(7.5, 7.5);
        if (step >= LUDO_HOME_STEP) {
            // A row across the wide end of its own triangle.
            const a = ludoPointXY((col.apex[0].r + col.apex[1].r) / 2, (col.apex[0].c + col.apex[1].c) / 2);
            const dx = (a.x - mid.x) / 30, dy = (a.y - mid.y) / 30, off = (i - 1.5) * 9;
            return { x: mid.x + dx * 21 - dy * off, y: mid.y + dy * 21 + dx * off };
        }
        if (step < 0) return ludoPointXY(col.baseSlots[i].r, col.baseSlots[i].c);
        const cell = ludoStepToCell(ci, step);
        return cell ? ludoCellCenter(cell.r, cell.c) : mid;
    }

    function ludoTokenXY(t) {
        return ludoPosForStep(t.ci, t.i, t.home ? LUDO_HOME_STEP : (t.inBase ? -1 : t.step));
    }

    // ── Colour ─────────────────────────────────────────────────────────
    function ludoMix(a, b, k) {
        const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b);
        return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
    }
    const ludoIsActive = ci => ludoActive.indexOf(ci) !== -1;
    const ludoCurrentCi = () => ludoActive[ludoTurn];
    // A colour's tones; a seat nobody plays fades into the board.
    function ludoTone(ci) {
        const c = LUDO_COLORS[ci], f = (h, k) => ludoMix(h, '#ddd3c0', k);
        return ludoIsActive(ci) ? c : { hex: f(c.hex, 0.78), deep: f(c.deep, 0.72), lite: f(c.lite, 0.7) };
    }

    function ludoRoundRect(ctx, x, y, w, h, r) {
        const k = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + k, y);
        ctx.arcTo(x + w, y,     x + w, y + h, k);
        ctx.arcTo(x + w, y + h, x,     y + h, k);
        ctx.arcTo(x,     y + h, x,     y,     k);
        ctx.arcTo(x,     y,     x + w, y,     k);
        ctx.closePath();
    }
    function ludoBox(ctx, x, y, w, h, r, fill) { ctx.fillStyle = fill; ludoRoundRect(ctx, x, y, w, h, r); ctx.fill(); }
    function ludoDot(ctx, x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
    function ludoFade(ctx, x0, y0, x1, y1, stops) {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
        return g;
    }

    // Tokens sharing a square spread apart; the last of them carries the count.
    function ludoComputeLayout() {
        const groups = new Map();
        ludoTokens.forEach(t => {
            const p = ludoTokenXY(t);
            const k = Math.round(p.x) + ':' + Math.round(p.y);
            if (!groups.has(k)) groups.set(k, []);
            groups.get(k).push({ t, p });
        });
        const pos = new Map();
        groups.forEach(list => {
            const n = list.length, spread = Math.min(7, 14 / n);
            list.forEach((entry, idx) => {
                const off = (idx - (n - 1) / 2) * spread;
                pos.set(entry.t, { x: entry.p.x + off, y: entry.p.y, scale: entry.t.home ? 0.6 : n > 1 ? 0.84 : 1, stack: n, idx });
            });
        });
        return pos;
    }

    // ── Board ──────────────────────────────────────────────────────────
    const LUDO_IVORY = '#f5eee0', LUDO_IVORY_EDGE = '#cbbd9f', LUDO_PAPER = '#fffdf8';

    // A raised tile: its edge shows along the bottom.
    function ludoDrawCell(ctx, r, c, fill, edge) {
        const q = ludoRectXY(r, c, r + 1, c + 1);
        ludoBox(ctx, q.x + 0.8, q.y + 0.8, q.w - 1.6, q.h - 1.6, 4, edge);
        ludoBox(ctx, q.x + 0.8, q.y + 0.8, q.w - 1.6, q.h - 3.2, 4, fill);
    }

    function ludoDrawStar(ctx, r, c, colour) {
        const p = ludoCellCenter(r, c), R = LUDO_CELL * 0.34;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
            const rad = i % 2 ? R * 0.46 : R, a = -Math.PI / 2 + i * Math.PI / 5;
            ctx[i ? 'lineTo' : 'moveTo'](p.x + Math.cos(a) * rad, p.y - 0.8 + Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fillStyle = colour;
        ctx.fill();
    }

    // Each start square's arrow, its heading taken from the drawn squares so it turns with the board.
    function ludoDrawStartArrow(ctx, ci) {
        const at = LUDO_COLORS[ci].startIndex, cur = LUDO_RING[at], next = LUDO_RING[(at + 1) % 52];
        const p = ludoCellCenter(cur.r, cur.c), n = ludoCellCenter(next.r, next.c), L = LUDO_CELL * 0.28;
        ctx.save();
        ctx.translate(p.x, p.y - 0.8);
        ctx.rotate(Math.atan2(n.y - p.y, n.x - p.x));
        ctx.beginPath();
        ctx.moveTo(L, 0); ctx.lineTo(-L * 0.65, -L * 0.85); ctx.lineTo(-L * 0.2, 0); ctx.lineTo(-L * 0.65, L * 0.85);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();
    }

    // The still board, painted once per size, rotation and set of colours, then copied each frame.
    const ludoCache = { key: '', cv: null };
    function ludoDrawBoard(ctx) {
        const w = ludoCanvasEl ? ludoCanvasEl.width : 0;
        if (!w || typeof document === 'undefined' || !document.createElement) ludoPaintBoard(ctx);
        else {
            const key = [w, ludoRotation(), ludoActive.join('')].join('|');
            if (ludoCache.key !== key) {
                const cv = document.createElement('canvas'), s = w / LUDO_CANVAS_W;
                cv.width = w; cv.height = Math.round(LUDO_CANVAS_H * s);
                const g = cv.getContext('2d');
                g.setTransform(s, 0, 0, s, 0, 0);
                ludoPaintBoard(g);
                ludoCache.key = key; ludoCache.cv = cv;
            }
            ctx.drawImage(ludoCache.cv, 0, 0, LUDO_CANVAS_W, LUDO_CANVAS_H);
        }
        if (!ludoDebugRing) return;
        ctx.font = '8px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#c2185b';
        LUDO_RING.forEach((cell, idx) => { const p = ludoCellCenter(cell.r, cell.c); ctx.fillText(String(idx), p.x, p.y); });
    }

    function ludoPaintBoard(ctx) {
        const X = LUDO_BOARD_X, Y = LUDO_BOARD_Y, B = LUDO_BOARD, P = 8;
        // The slab and its recessed tray.
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.34)'; ctx.shadowBlur = 9; ctx.shadowOffsetY = 3;
        ludoBox(ctx, X - P, Y - P + 2, B + P * 2, B + P * 2, 18, LUDO_IVORY_EDGE);
        ctx.restore();
        ludoBox(ctx, X - P, Y - P, B + P * 2, B + P * 2, 18, LUDO_IVORY);
        ludoBox(ctx, X - 1.5, Y - 1.5, B + 3, B + 3, 13, '#d9ccb1');

        LUDO_COLORS.forEach((col, ci) => {
            const T = ludoTone(ci), q = ludoRectXY(col.quad.r0, col.quad.c0, col.quad.r1, col.quad.c1);
            const b = ludoRectXY(col.basePanel.r0, col.basePanel.c0, col.basePanel.r1, col.basePanel.c1);
            ludoBox(ctx, q.x + 0.8, q.y + 0.8, q.w - 1.6, q.h - 1.6, 12, T.deep);
            ludoBox(ctx, q.x + 0.8, q.y + 0.8, q.w - 1.6, q.h - 4.2, 12, ludoFade(ctx, 0, q.y, 0, q.y + q.h, [ludoMix(T.hex, '#ffffff', 0.1), T.hex, ludoMix(T.hex, T.deep, 0.25)]));
            // The yard is cut in: shaded along its top edge.
            ludoBox(ctx, b.x - 1, b.y - 2, b.w + 2, b.h + 3, 17, ludoMix(T.hex, T.deep, 0.75));
            ludoBox(ctx, b.x - 1, b.y + 0.5, b.w + 2, b.h + 1.5, 16, LUDO_PAPER);
            col.baseSlots.forEach(s => {
                const p = ludoPointXY(s.r, s.c);
                ludoDot(ctx, p.x, p.y, 11.5, ludoMix(T.lite, T.hex, 0.45));
                ludoDot(ctx, p.x, p.y + 1, 10.5, T.lite);
            });
            col.homeCol.forEach(cell => ludoDrawCell(ctx, cell.r, cell.c, T.hex, T.deep));
        });

        LUDO_RING.forEach((cell, idx) => {
            const owner = LUDO_START_OWNER[idx], T = owner === undefined ? null : ludoTone(owner);
            ludoDrawCell(ctx, cell.r, cell.c, T ? T.hex : LUDO_PAPER, T ? T.deep : LUDO_IVORY_EDGE);
        });
        LUDO_SAFE_RING.forEach(idx => {
            if (LUDO_START_OWNER[idx] === undefined) ludoDrawStar(ctx, LUDO_RING[idx].r, LUDO_RING[idx].c, '#b9a47a');
        });
        LUDO_COLORS.forEach((col, ci) => ludoDrawStartArrow(ctx, ci));

        // The centre: four triangles, each darkening toward the middle.
        const mid = ludoPointXY(7.5, 7.5), cr = ludoRectXY(6, 6, 9, 9);
        ludoBox(ctx, cr.x + 0.4, cr.y + 0.4, cr.w - 0.8, cr.h - 0.8, 3, LUDO_PAPER);
        LUDO_COLORS.forEach((col, ci) => {
            const T = ludoTone(ci), pt = v => { const p = ludoPointXY(v.r, v.c); return { x: p.x + (mid.x - p.x) * 0.055, y: p.y + (mid.y - p.y) * 0.055 }; };
            const a = pt(col.apex[0]), b = pt(col.apex[1]);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(mid.x, mid.y);
            ctx.closePath();
            ctx.fillStyle = ludoFade(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2, mid.x, mid.y, [T.hex, ludoMix(T.hex, T.deep, 0.7)]);
            ctx.fill();
            ctx.strokeStyle = LUDO_PAPER; ctx.lineWidth = 1.4;
            ctx.stroke();
        });
    }

    // The yard of the player to move breathes a pale outline.
    function ludoDrawTurnGlow(ctx) {
        if (!ludoStarted || ludoPhase === 'over') return;
        const q = LUDO_COLORS[ludoCurrentCi()].quad, r = ludoRectXY(q.r0, q.c0, q.r1, q.c1);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.62 + Math.sin(ludoPulse * 4) * 0.28).toFixed(3) + ')';
        ctx.lineWidth = 2.4;
        ludoRoundRect(ctx, r.x + 3.6, r.y + 3.6, r.w - 7.2, r.h - 8.6, 9.5);
        ctx.stroke();
    }

    // ── Tokens ─────────────────────────────────────────────────────────
    // A pawn standing on (x, y): R is its foot's half-width, `lift` how far it is off the board.
    function ludoDrawPawn(ctx, x, y, R, T, lift) {
        const up = lift || 0, k = Math.max(0.5, 1 - up / 40);
        ctx.beginPath();
        ctx.ellipse(x + up * 0.12, y + R * 0.7, R * 1.02 * k, R * 0.4 * k, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(48,34,12,' + (0.32 * k).toFixed(3) + ')';
        ctx.fill();
        y -= up;
        const body = () => {
            ctx.beginPath();
            ctx.moveTo(x - R * 0.86, y + R * 0.52);
            ctx.quadraticCurveTo(x - R * 0.3, y + R * 0.12, x - R * 0.27, y - R * 0.5);
            ctx.lineTo(x + R * 0.27, y - R * 0.5);
            ctx.quadraticCurveTo(x + R * 0.3, y + R * 0.12, x + R * 0.86, y + R * 0.52);
            ctx.quadraticCurveTo(x, y + R * 1.22, x - R * 0.86, y + R * 0.52);
            ctx.closePath();
        };
        const head = () => { ctx.beginPath(); ctx.arc(x, y - R * 0.86, R * 0.56, 0, Math.PI * 2); };
        // A white rim keeps it clear of its own colour's squares.
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.4, R * 0.3); ctx.lineJoin = 'round';
        body(); ctx.stroke(); head(); ctx.stroke();
        body(); ctx.fillStyle = ludoFade(ctx, x - R * 0.8, 0, x + R * 0.8, 0, [ludoMix(T.hex, T.lite, 0.45), T.hex, T.deep]); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x, y - R * 0.42, R * 0.44, R * 0.15, 0, 0, Math.PI * 2);
        ctx.fillStyle = T.deep; ctx.fill();
        const g = ctx.createRadialGradient(x - R * 0.2, y - R * 1.06, R * 0.06, x, y - R * 0.86, R * 0.6);
        g.addColorStop(0, T.lite); g.addColorStop(0.45, T.hex); g.addColorStop(1, T.deep);
        head(); ctx.fillStyle = g; ctx.fill();
        ctx.beginPath(); ctx.ellipse(x - R * 0.2, y - R * 1.08, R * 0.15, R * 0.1, -0.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    }

    function ludoDrawToken(ctx, x, y, ci, opt) {
        const o = opt || {}, T = ludoTone(ci), R = LUDO_CELL * 0.39 * (o.scale || 1);
        ctx.save();
        if (o.ghost) {
            // Where a move lands: a dashed ring in the mover's colour.
            ludoDot(ctx, x, y - 0.8, R, 'rgba(255,255,255,0.7)');
            ctx.setLineDash([3.5, 2.5]);
            ctx.lineWidth = 1.8; ctx.strokeStyle = T.deep; ctx.stroke();
            ctx.setLineDash([]);
            ludoDot(ctx, x, y - 0.8, R * 0.34, T.hex);
            ctx.restore();
            return;
        }
        if (o.glow) {
            const g = 1.28 + Math.sin(ludoPulse * 5) * 0.12;
            ctx.beginPath(); ctx.ellipse(x, y + R * 0.55, R * g, R * g * 0.56, 0, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,196,41,0.55)'; ctx.fill();
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.3; ctx.stroke();
        }
        ludoDrawPawn(ctx, x, y, R, T, o.lift);
        if (o.stack > 1) {
            ludoDot(ctx, x + R * 0.95, y - R * 1.2, 4.6, '#ffffff');
            ludoDot(ctx, x + R * 0.95, y - R * 1.2, 3.9, '#2a2536');
            ctx.font = 'bold 6.5px system-ui, sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(String(o.stack), x + R * 0.95, y - R * 1.2 + 0.4);
        }
        ctx.restore();
    }

    // ── Die-choice popover ─────────────────────────────────────────────
    // Which die to spend on the tapped token. The draw and the hit-test share this layout.
    const LUDO_POP_D   = 22;
    const LUDO_POP_GAP = 5;
    const LUDO_POP_PAD = 5;

    function ludoPopoverLayout() {
        if (!ludoPopover) return null;
        const values = ludoValuesForToken(ludoPopover.token.ci, ludoPopover.token);
        if (values.length < 2) return null;

        const n = values.length;
        const w = n * LUDO_POP_D + (n - 1) * LUDO_POP_GAP + LUDO_POP_PAD * 2;
        const h = LUDO_POP_D + LUDO_POP_PAD * 2;
        const p = ludoRenderPos.get(ludoPopover.token) || ludoTokenXY(ludoPopover.token);

        let y = p.y - LUDO_CELL - h;
        if (y < LUDO_BOARD_Y + 2) y = p.y + LUDO_CELL * 0.7;   // flip below near the top edge
        const x = Math.max(LUDO_BOARD_X + 2,
                  Math.min(p.x - w / 2, LUDO_BOARD_X + LUDO_BOARD - w - 2));

        return {
            x, y, w, h, values,
            cells: values.map((v, i) => ({
                value: v,
                x: x + LUDO_POP_PAD + i * (LUDO_POP_D + LUDO_POP_GAP) + LUDO_POP_D / 2,
                y: y + LUDO_POP_PAD + LUDO_POP_D / 2,
            })),
        };
    }

    function ludoDrawPopover(ctx) {
        const L = ludoPopoverLayout();
        if (!L) return;
        const anchor = ludoRenderPos.get(ludoPopover.token) || ludoTokenXY(ludoPopover.token);
        const below = L.y > anchor.y, ty = below ? L.y : L.y + L.h, tx = Math.max(L.x + 8, Math.min(anchor.x, L.x + L.w - 8));
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 8;
        ludoBox(ctx, L.x, L.y, L.w, L.h, 9, '#2a2536');
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.moveTo(tx - 5, ty); ctx.lineTo(tx + 5, ty); ctx.lineTo(tx, ty + (below ? -5 : 5));
        ctx.closePath();
        ctx.fill();
        L.cells.forEach(c => ludoDrawMiniDie(ctx, c.x, c.y, LUDO_POP_D, c.value, true));
        ctx.restore();
    }

    // Bouncing chevron over a token that can move.
    function ludoDrawMarker(ctx, x, y) {
        const yy = y - LUDO_CELL * 1.02 + Math.sin(ludoPulse * 6) * 1.8;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x - 4.6, yy - 4); ctx.lineTo(x + 4.6, yy - 4); ctx.lineTo(x, yy + 2.6);
        ctx.closePath();
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#2a2536'; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.fillStyle = '#ffc429'; ctx.fill();
        ctx.restore();
    }

    function ludoDrawTokens(ctx) {
        ludoRenderPos = ludoComputeLayout();
        const mine = ludoMine(ludoCurrentCi());

        // Destinations, while the choice is narrow: one value left, or a token already picked.
        if (ludoPhase === 'awaitMove') {
            const distinct = ludoPool.filter((v, i) => ludoPool.indexOf(v) === i).length;
            const ghosts = ludoPopover
                ? ludoLegal.filter(m => m.token === ludoPopover.token)
                : (distinct <= 1 && mine ? ludoLegal : []);
            ghosts.forEach(m => {
                const p = ludoPosForStep(m.token.ci, m.token.i, m.to);
                ludoDrawToken(ctx, p.x, p.y, m.token.ci, { ghost: true, scale: m.finishes ? 0.6 : 0.95 });
            });
        }

        // Back to front, so a pawn's head covers the square behind it.
        const hopTok = ludoHop && ludoHop.move.token;
        const can = t => ludoPhase === 'awaitMove' && ludoLegal.some(m => m.token === t);
        ludoTokens.filter(t => t !== hopTok && !ludoFly.has(t))
            .sort((a, b) => ludoRenderPos.get(a).y - ludoRenderPos.get(b).y)
            .forEach(t => {
                const p = ludoRenderPos.get(t);
                ludoDrawToken(ctx, p.x, p.y, t.ci, { scale: p.scale, stack: p.idx === p.stack - 1 ? p.stack : 1, glow: can(t) });
            });
        ludoFly.forEach((f, t) => {
            const p = ludoRenderPos.get(t), k = f.t / LUDO_FLY_MS, e = k * k * (3 - 2 * k);
            ludoDrawToken(ctx, f.x + (p.x - f.x) * e, f.y + (p.y - f.y) * e, t.ci, { lift: Math.sin(k * Math.PI) * 30 });
        });
        if (hopTok) {
            const p = ludoHopXY();
            ludoDrawToken(ctx, p.x, p.y, hopTok.ci, { scale: 1.08, lift: p.lift });
        }
        if (ludoPhase === 'awaitMove' && mine) {
            ludoTokens.filter(can).forEach(t => { const p = ludoRenderPos.get(t); ludoDrawMarker(ctx, p.x, p.y); });
        }
    }

    // Position mid-hop; `lift` is its height over the square.
    function ludoHopXY() {
        const h  = ludoHop, t = h.move.token;
        const fromStep = h.idx === 0 ? (h.move.release ? -1 : h.move.from) : h.path[h.idx - 1];
        const a = ludoPosForStep(t.ci, t.i, fromStep), b = ludoPosForStep(t.ci, t.i, h.path[h.idx]);
        const k = Math.min(1, h.t / LUDO_HOP_MS);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, lift: Math.sin(k * Math.PI) * 8 };
    }

    // ── Effects ────────────────────────────────────────────────────────
    const LUDO_FLY_MS = 460;
    // No particles for reduced motion, or while an online game catches up.
    const ludoCalm = () => ludoNet.ff || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    function ludoSfx(name, k) { if (typeof sfxPlay === 'function' && !ludoNet.ff) sfxPlay(name, k); }

    function ludoBurst(x, y, cols, n, pow) {
        if (ludoCalm()) return;
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, v = pow * (0.35 + Math.random() * 0.65);
            ludoFx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - pow * 0.5, t: 0, ttl: 480 + Math.random() * 380, c: cols[i % cols.length], r: 1.3 + Math.random() * 1.7 });
        }
    }
    function ludoConfetti(cols) {
        if (ludoCalm()) return;
        for (let i = 0; i < 70; i++) {
            ludoFx.push({ x: LUDO_BOARD_X + Math.random() * LUDO_BOARD, y: LUDO_BOARD_Y - Math.random() * 90, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 60,
                t: 0, ttl: 2600 + Math.random() * 900, c: cols[i % cols.length], r: 2 + Math.random() * 1.6, sq: Math.random() * 6 });
        }
    }
    function ludoStepFx(dt) {
        ludoFly.forEach((f, t) => { f.t += dt; if (f.t >= LUDO_FLY_MS) ludoFly.delete(t); });
        if (!ludoFx.length) return;
        const s = dt / 1000;
        ludoFx = ludoFx.filter(p => { p.t += dt; p.vy += (p.sq ? 26 : 210) * s; p.x += p.vx * s; p.y += p.vy * s; return p.t < p.ttl; });
    }
    function ludoDrawFx(ctx) {
        if (!ludoFx.length) return;
        ctx.save();
        ludoFx.forEach(p => {
            ctx.globalAlpha = Math.min(1, (p.ttl - p.t) / 260);
            if (p.sq) { ctx.fillStyle = p.c; const w = p.r * 2 * Math.abs(Math.cos(p.t / 130 + p.sq)); ctx.fillRect(p.x - w / 2, p.y - p.r, w, p.r * 1.7); }
            else ludoDot(ctx, p.x, p.y, p.r, p.c);
        });
        ctx.restore();
    }

    // ── Dice ───────────────────────────────────────────────────────────
    const LUDO_PIPS = {
        1: [[0, 0]],
        2: [[-1, -1], [1, 1]],
        3: [[-1, -1], [0, 0], [1, 1]],
        4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
        5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
        6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
    };
    // Each face's normal and its two in-plane axes (y down, z toward you); opposite faces add up to 7.
    const LUDO_CUBE = {
        1: [[0, 0, 1], [1, 0, 0], [0, 1, 0]],  6: [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
        2: [[0, -1, 0], [1, 0, 0], [0, 0, 1]], 5: [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
        3: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], 4: [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    };
    // The turn about x and y that brings each face to the front.
    const LUDO_FACE_ROT = { 1: [0, 0], 6: [0, Math.PI], 2: [-Math.PI / 2, 0], 5: [Math.PI / 2, 0], 3: [0, -Math.PI / 2], 4: [0, Math.PI / 2] };
    const LUDO_DICE_TILT = [-0.27, -0.23];     // at rest it leans a little, so its top and one side show

    function ludoDrawPips(ctx, face, h, k) {
        (LUDO_PIPS[face] || []).forEach(p => ludoDot(ctx, p[0] * h * 0.52, p[1] * h * 0.52, h * k, '#2a2536'));
    }

    // A real cube: `spin` runs 1 → 0 through the tumble and ends exactly on the face.
    function ludoDrawDice(ctx, cx, cy, size, face, opts) {
        const o = opts || {}, k = o.spin || 0, e = k * k;
        const h = size / 2 * (o.glow ? 1 + Math.sin(ludoPulse * 4) * 0.05 : 1), rest = LUDO_FACE_ROT[face] || LUDO_FACE_ROT[1];
        const lift = Math.abs(Math.sin(k * Math.PI * 2.5)) * k * 12;
        const ax = rest[0] + e * ludoDiceTurns[0] * Math.PI * 2, ay = rest[1] + e * ludoDiceTurns[1] * Math.PI * 2;
        const rx = (v, a) => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
        const ry = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], v[2] * Math.cos(a) - v[0] * Math.sin(a)];
        const turn = v => rx(ry(rx(ry(v, ay), ax), LUDO_DICE_TILT[1]), LUDO_DICE_TILT[0]);

        ctx.beginPath();
        ctx.ellipse(cx, cy + h * 1.12, h * (1.1 - lift * 0.03), h * 0.3, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,' + (0.26 - lift * 0.012).toFixed(3) + ')';
        ctx.fill();
        cy -= lift;
        [1, 2, 3, 4, 5, 6].forEach(f => {
            const [n, u, v] = LUDO_CUBE[f].map(turn);
            if (n[2] < 0.03) return;
            // Lit from above, slightly left.
            const lit = Math.max(0, Math.min(1, 0.42 + n[2] * 0.4 - n[1] * 0.34 - n[0] * 0.12)), s = h * 0.92;
            ctx.save();
            ctx.transform(u[0], u[1], v[0], v[1], cx + n[0] * s, cy + n[1] * s);
            ludoBox(ctx, -s, -s, s * 2, s * 2, s * 0.16, ludoMix('#b9ad97', '#ffffff', lit * 0.75));
            ludoBox(ctx, -s * 0.96, -s * 0.96, s * 1.92, s * 1.92, s * 0.42, ludoMix('#cfc4ae', '#ffffff', lit));
            ludoDrawPips(ctx, f, s, f === 1 ? 0.27 : 0.19);
            ctx.restore();
        });
    }

    // The turn clock: a ring that runs down around the dice.
    function ludoDrawTurnRing(ctx, cx, cy, radius) {
        const frac = Math.max(0, ludoTurnLeft / LUDO_TURN_CLOCK), low = frac < 0.25;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(' + ludoInk + ',0.14)';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        if (ludoStarted) {
            ctx.beginPath();
            ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
            ctx.strokeStyle = low ? '#e5484d' : LUDO_COLORS[ludoCurrentCi()].hex;
            ctx.lineCap = 'round';
            ctx.stroke();
        }
        ctx.restore();
    }

    // ── HUD ────────────────────────────────────────────────────────────
    // 88 wide, so three recap dice fit between a chip and the dice's ring (centre ± 19).
    const LUDO_CHIP_W    = 88;
    const LUDO_CHIP_H    = 38;
    const LUDO_CHIP_PAD  = 6;
    const LUDO_RECAP_GAP = 6;
    const ludoChipX = side =>
        side === 'left' ? LUDO_CHIP_PAD : LUDO_CANVAS_W - LUDO_CHIP_W - LUDO_CHIP_PAD;

    // A seat's name: online the player's, else the CPU or the colour.
    function ludoName(ci, short) {
        if (ludoRoom) { const s = ludoRoom.seats[ludoActive.indexOf(ci)]; return s ? s.name : ''; }
        return !ludoIsCPUSeat(ci) ? LUDO_COLORS[ci].label : short || ludoActive.length < 3 ? 'CPU' : LUDO_COLORS[ci].label + ' CPU';
    }
    function ludoFit(ctx, text, w) {
        if (ctx.measureText(text).width <= w) return text;
        const a = Array.from(text);
        while (a.length > 1 && ctx.measureText(a.join('') + '…').width > w) a.pop();
        return a.join('') + '…';
    }

    // A chip's: the whole name, else the first word of it (a size down if need be), else cut.
    function ludoFitName(ctx, name, w) {
        const first = name.split(' ')[0];
        if (ctx.measureText(first).width > w) ctx.font = '600 10px system-ui, sans-serif';
        return ctx.measureText(name).width > w && ctx.measureText(first).width <= w ? first : ludoFit(ctx, name, w);
    }

    function ludoDrawChip(ctx, ci, x, y, isCurrent) {
        const col  = LUDO_COLORS[ci], home = ludoTokensHome(ci), cy = y + LUDO_CHIP_H / 2;
        const seat = ludoRoom ? ludoRoom.seats[ludoActive.indexOf(ci)] : null, gone = seat && seat.state === 'away';
        ludoBox(ctx, x, y, LUDO_CHIP_W, LUDO_CHIP_H, 12, 'rgba(' + ludoInk + (isCurrent ? ',0.12)' : ',0.05)'));
        if (isCurrent) {
            ctx.strokeStyle = col.hex; ctx.lineWidth = 1.8;
            ludoRoundRect(ctx, x + 0.9, y + 0.9, LUDO_CHIP_W - 1.8, LUDO_CHIP_H - 1.8, 11);
            ctx.stroke();
        }
        ludoDrawPawn(ctx, x + 14, cy + 3.5, 8, col);

        ctx.font = (isCurrent ? 'bold ' : '600 ') + '11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = 'rgba(' + ludoInk + (isCurrent ? ',1)' : ',0.72)');
        const name = ludoFitName(ctx, ludoName(ci, true), LUDO_CHIP_W - 31), tag = seat ? '' : ludoIsCPUSeat(ci) ? ludoCpuTier : '';
        ctx.fillText(name, x + 27, cy - 1.5);
        if (tag) {
            const nameW = ctx.measureText(name).width;
            ctx.font = '8px system-ui, sans-serif';
            ctx.fillStyle = 'rgba(' + ludoInk + ',0.6)';
            ctx.fillText(ludoFit(ctx, tag, LUDO_CHIP_W - 36 - nameW), x + 27 + nameW + 4, cy - 1.5);
        }
        if (gone) {
            ctx.font = '8.5px system-ui, sans-serif';
            ctx.fillStyle = 'rgba(' + ludoInk + ',0.7)';
            ctx.fillText(ludoFit(ctx, 'reconnecting…', LUDO_CHIP_W - 32), x + 27, cy + 11);
            return;
        }
        for (let k = 0; k < 4; k++) ludoDot(ctx, x + 30.5 + k * 9, cy + 8.5, 3.1, k < home ? col.hex : 'rgba(' + ludoInk + ',0.2)');
    }

    // The unspent pool (bright), and the recap (dimmed).
    function ludoDrawMiniDie(ctx, cx, cy, size, face, bright) {
        const half = size / 2;
        ctx.save();
        ctx.globalAlpha = bright ? 1 : 0.7;
        ludoBox(ctx, cx - half, cy - half, size, size, size * 0.26, bright ? '#c9bda6' : '#aba493');
        ludoBox(ctx, cx - half, cy - half, size, size - 1.2, size * 0.26, bright ? '#ffffff' : '#e3dccd');
        if (bright) { ctx.strokeStyle = '#ffc429'; ctx.lineWidth = 1.4; ludoRoundRect(ctx, cx - half, cy - half, size, size, size * 0.26); ctx.stroke(); }
        ctx.translate(cx, cy - 0.5);
        ludoDrawPips(ctx, face, half, 0.22);
        ctx.restore();
    }

    // A row of small dice beside a seat's chip.
    function ludoDrawDiceRow(ctx, ci, strip, faces, bright) {
        const seat = ludoSeat(ci);
        if (seat.strip !== strip) return;
        const D = faces.length <= 3 ? 15 : 11, GAP = 2, w = faces.length * D + (faces.length - 1) * GAP;   // <= 50
        const cy = (strip === 'top' ? 0 : LUDO_CANVAS_H - LUDO_STRIP_H) + LUDO_STRIP_H / 2;
        const x0 = seat.side === 'left'
            ? ludoChipX('left') + LUDO_CHIP_W + LUDO_RECAP_GAP
            : ludoChipX('right') - LUDO_RECAP_GAP - w;
        faces.forEach((f, k) => ludoDrawMiniDie(ctx, x0 + k * (D + GAP) + D / 2, cy, D, f, bright));
    }

    function ludoDrawHud(ctx) {
        const cur = ludoCurrentCi(), over = ludoPhase === 'over', curStrip = over ? null : ludoSeat(cur).strip;
        ['top', 'bottom'].forEach(strip => {
            const y0 = strip === 'top' ? 0 : LUDO_CANVAS_H - LUDO_STRIP_H;
            ludoActive.forEach(ci => {
                const seat = ludoSeat(ci);
                if (seat.strip === strip) ludoDrawChip(ctx, ci, ludoChipX(seat.side), y0 + (LUDO_STRIP_H - LUDO_CHIP_H) / 2, ci === cur && !over);
            });
            if (ludoRecap && ludoRecap.faces.length && ludoIsActive(ludoRecap.ci)) ludoDrawDiceRow(ctx, ludoRecap.ci, strip, ludoRecap.faces.slice(-4), false);
            if (ludoStarted && !over && ludoPool.length) ludoDrawDiceRow(ctx, cur, strip, ludoPool, true);
            if (strip === curStrip) {
                const cx = LUDO_CANVAS_W / 2, cy = y0 + LUDO_STRIP_H / 2;
                ludoDrawTurnRing(ctx, cx, cy, 18.5);
                ludoDrawDice(ctx, cx, cy, 21, ludoPhase === 'rolling' ? ludoDiceTo : ludoDiceFace, {
                    glow: ludoPhase === 'awaitRoll' && ludoMine(cur),
                    spin: ludoPhase === 'rolling' ? ludoDiceSpin / LUDO_DICE_MS : 0,
                });
            }
        });
        // Online: what each player just said, by their chip.
        ludoActive.forEach(ci => {
            const said = ludoRoom && ludoNet.said[ci];
            if (!said || Date.now() - said.at > 4000) return;
            const seat = ludoSeat(ci), top = seat.strip === 'top';
            ctx.font = '600 12px system-ui, sans-serif';
            const text = ludoFit(ctx, said.text, LUDO_CANVAS_W / 2 - 32), w = ctx.measureText(text).width + 18, x = seat.side === 'left' ? 10 : LUDO_CANVAS_W - 10 - w, y = top ? LUDO_STRIP_H - 6 : LUDO_CANVAS_H - LUDO_STRIP_H - 18;
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 6;
            ludoBox(ctx, x, y, w, 24, 12, '#ffffff');
            ctx.restore();
            ctx.fillStyle = '#2a2536'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(text, x + w / 2, y + 12.5);
        });
    }

    function ludoDrawBanner(ctx) {
        if (!ludoBanner) return;
        ctx.save();
        ctx.globalAlpha = Math.min(1, ludoBanner.ttl / 260);
        ctx.font = 'bold 13px system-ui, sans-serif';
        const text = ludoFit(ctx, ludoBanner.text, LUDO_CANVAS_W - 60), w = ctx.measureText(text).width + 32, x = (LUDO_CANVAS_W - w) / 2, y = LUDO_CANVAS_H / 2 - 17;
        ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 2;
        ludoBox(ctx, x, y, w, 34, 17, ludoBanner.tone === 'bad' ? '#a12a26' : ludoBanner.tone === 'good' ? '#1b6b3d' : '#2a2536');
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, LUDO_CANVAS_W / 2, y + 17.5);
        ctx.restore();
    }

    // A card over the dimmed board: the start screen and the standings.
    function ludoCard(ctx, w, h) {
        const x = (LUDO_CANVAS_W - w) / 2, y = LUDO_BOARD_Y + (LUDO_BOARD - h) / 2;
        ludoBox(ctx, LUDO_BOARD_X - 8, LUDO_BOARD_Y - 8, LUDO_BOARD + 16, LUDO_BOARD + 18, 18, 'rgba(28,23,40,0.55)');
        ludoBox(ctx, x, y + 2, w, h, 16, LUDO_IVORY_EDGE);
        ludoBox(ctx, x, y, w, h, 16, LUDO_PAPER);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        return { x, y };
    }

    function ludoDrawIdle(ctx) {
        if (ludoStarted) return;
        ctx.save();
        const { y } = ludoCard(ctx, 184, 92), cx = LUDO_CANVAS_W / 2;
        LUDO_COLORS.forEach((c, i) => { if (ludoIsActive(i)) ludoDrawPawn(ctx, cx + (ludoActive.indexOf(i) - (ludoActive.length - 1) / 2) * 24, y + 27, 8.5, c); });
        ctx.fillStyle = '#2a2536';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillText(LUDO_MODE_LABEL[ludoMode], cx, y + 52);
        ctx.font = '11.5px system-ui, sans-serif';
        ctx.fillStyle = '#6b6353';
        ctx.fillText('Tap the board to play', cx, y + 72);
        ctx.restore();
    }

    function ludoDrawGameOver(ctx) {
        if (ludoPhase !== 'over') return;
        const order = ludoStandings(), w = 212, h = 72 + order.length * 24;
        ctx.save();
        const { x, y } = ludoCard(ctx, w, h);
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillStyle = '#2a2536';
        ludoIconText(ctx, 'trophy', ludoFit(ctx, ludoName(order[0]), 120) + ' wins', x + w / 2, y + 24, 18);
        order.forEach((ci, k) => {
            const ry = y + 53 + k * 24;
            if (ludoMine(ci) && (ludoRoom || ludoVsCPU())) ludoBox(ctx, x + 10, ry - 11, w - 20, 22, 8, LUDO_IVORY);
            ludoDrawPawn(ctx, x + 40, ry + 2.5, 6.5, LUDO_COLORS[ci]);
            ctx.font = '600 11.5px system-ui, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillStyle = '#6b6353';
            ctx.fillText(String(k + 1), x + 19, ry);
            ctx.fillStyle = '#2a2536';
            const at = ludoTokensHome(ci) + '/4 home';
            ctx.fillText(ludoFit(ctx, ludoName(ci), w - 80 - ctx.measureText(at).width), x + 54, ry);
            ctx.textAlign = 'right';
            ctx.fillStyle = '#6b6353';
            ctx.fillText(at, x + w - 18, ry);
        });
        ctx.textAlign = 'center';
        ctx.font = '11.5px system-ui, sans-serif';
        ctx.fillStyle = '#6b6353';
        ctx.fillText(ludoFit(ctx, ludoNetAgainText() || 'Tap to play again', w - 28), x + w / 2, y + h - 17);
        ctx.restore();
    }

    function ludoRender() {
        const canvas = ludoCanvasEl || document.getElementById('ludo-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');

        // Drawn in 344×416 space; the backing store (2×, or 4× in Max) sets the scale.
        const s = (canvas.width || LUDO_CANVAS_W) / LUDO_CANVAS_W;
        ctx.setTransform(s, 0, 0, s, 0, 0);

        ctx.clearRect(0, 0, LUDO_CANVAS_W, LUDO_CANVAS_H);
        ludoDrawBoard(ctx);
        ludoDrawTurnGlow(ctx);
        ludoDrawTokens(ctx);
        ludoDrawPopover(ctx);
        ludoDrawHud(ctx);
        ludoDrawIdle(ctx);
        ludoDrawGameOver(ctx);
        ludoDrawFx(ctx);
        ludoDrawBanner(ctx);
    }

    // ── Turn orchestration ─────────────────────────────────────────────
    function ludoSay(text, tone, ms) {
        ludoBanner = { text, tone: tone || 'info', ttl: ms || 900 };
    }

    // Starts a turn, or a follow-up roll after a 6 or a capture.
    function ludoBeginTurn() {
        if (ludoPhase === 'over') return;
        ludoPhase    = 'awaitRoll';
        ludoTurnLeft = LUDO_TURN_CLOCK;
        ludoLegal    = [];
        ludoHop      = null;
        ludoPopover  = null;
        updateLudoScoreboard();
        if (ludoIsCPUSeat(ludoCurrentCi())) ludoAfter(LUDO_CPU_THINK_MS, () => ludoDoRoll());
    }

    // The CPU spends the pool greedily; a player's only option is played for them (online, on every tab).
    function ludoAwaitMove(moves) {
        ludoLegal   = moves;
        ludoPhase   = 'awaitMove';
        ludoPopover = null;

        const ci = ludoCurrentCi();
        if (ludoIsCPUSeat(ci)) {
            ludoAfter(LUDO_CPU_THINK_MS, () => {
                const m = ludoAIChooseMove(ci, ludoLegal, ludoCpuTier);
                if (m) ludoPlayMove(m);
            });
        } else if (ludoLegal.length === 1) {
            ludoAfter(LUDO_AUTOPLAY_MS, () => {
                if (ludoPhase === 'awaitMove' && ludoLegal.length === 1) ludoPlayMove(ludoLegal[0]);
            });
        }
    }

    // `face`: online, the server's roll.
    function ludoDoRoll(face) {
        if (ludoPhase !== 'awaitRoll') return;
        ludoDiceTo = face || ludoRollDice();
        ludoDiceTurns = [1, 2].map(() => (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 2)));
        ludoSfx('dice');
        ludoRecap = null;                 // last turn's dice clear as the new roll starts
        ludoPhase = 'rolling';
        ludoDiceSpin = LUDO_DICE_MS;
    }

    function ludoSettleRoll() {
        const ci = ludoCurrentCi();
        ludoDiceFace = ludoDiceTo || ludoRollDice();
        ludoDiceTo = 0;
        if (!ludoRoom) ludoLogRoll(ci, ludoDiceFace);          // audit trail; see ludoDiceStats
        const res = ludoRegisterRoll(ci, ludoDiceFace);

        if (res.voided) {
            ludoSfx('foul');
            ludoSay('Three sixes — turn lost', 'bad', LUDO_PASS_MS);
            ludoAfter(LUDO_PASS_MS, ludoBeginTurn);
            return;
        }
        // A 6 banks a die and hands the dice straight back.
        if (res.rollAgain) {
            ludoSay('Six — roll again', 'good', 700);
            ludoBeginTurn();
            return;
        }
        if (res.passed) {
            const stuck = ludoTokens.filter(t => t.ci === ci).every(t => t.inBase || t.home);
            // The turn has already passed, so its faces are in the recap.
            const faces = (ludoRecap && ludoRecap.ci === ci && ludoRecap.faces.length)
                ? ludoRecap.faces : [ludoDiceFace];
            const rolled = faces.slice(-LUDO_MAX_DICE).join(', ');
            ludoSay(stuck && ludoDiceFace !== 6
                ? `Rolled ${rolled} — need a 6`
                : `Rolled ${rolled} — no moves`, 'info', LUDO_PASS_MS);
            ludoAfter(LUDO_PASS_MS, ludoBeginTurn);
            return;
        }
        ludoAwaitMove(res.moves);
    }

    function ludoPlayMove(move) {
        if (ludoPhase !== 'awaitMove') return;
        ludoClearPending();
        const path = [];
        if (move.release) path.push(0);
        else for (let s = move.from + 1; s <= move.to; s++) path.push(s);

        ludoPhase   = 'moving';
        ludoLegal   = [];
        ludoPopover = null;
        ludoHop     = { move, path, idx: 0, t: 0 };
    }

    function ludoCompleteMove() {
        const move = ludoHop.move;
        ludoHop = null;

        const at     = ludoPosForStep(move.token.ci, move.token.i, move.to), T = LUDO_COLORS[move.token.ci];
        const taken  = move.captures.map(t => ({ t, p: ludoRenderPos.get(t) || ludoTokenXY(t) }));
        const result = ludoApplyMove(move);        // also spends move.value
        const after  = ludoFinishMove(result);
        if (result.captured) {
            if (!ludoCalm()) taken.forEach(c => ludoFly.set(c.t, { x: c.p.x, y: c.p.y, t: 0 }));
            ludoBurst(at.x, at.y, [T.hex, T.lite, LUDO_COLORS[taken[0].t.ci].hex, '#ffffff'], 20, 95);
            ludoSfx('capture');
        } else if (result.finished) { ludoBurst(at.x, at.y, [T.hex, T.lite, '#ffc429'], 24, 80); ludoSfx('home'); }

        if (after.gameOver) {
            ludoPhase = 'over';
            ludoOverAt = Date.now();
            ludoConfetti([0, 1, 2, 3].map(i => LUDO_COLORS[i].hex));
            endLudoGame();
            updateLudoScoreboard();
            return;
        }
        if (result.captured)      ludoSay(after.extraRoll ? 'Captured — roll again' : 'Captured!', 'good', 850);
        else if (result.finished) ludoSay(after.extraRoll ? 'Home — roll again' : 'Home!', 'good', 850);

        // Still holding dice: keep spending without re-rolling.
        if (after.continueTurn) { ludoAwaitMove(after.moves); updateLudoScoreboard(); return; }
        ludoBeginTurn();
    }

    // Clock expiry: roll for them, or play the scorer's pick.
    function ludoTimeout() {
        if (ludoPhase === 'awaitRoll') { ludoSay('Time — rolling', 'info', 700); ludoDoRoll(); return; }
        if (ludoPhase === 'awaitMove') {
            const m = ludoAIChooseMove(ludoCurrentCi(), ludoLegal, 'normal');
            ludoSay('Time — auto-move', 'info', 700);
            if (m) ludoPlayMove(m);
        }
    }

    // ── Loop ───────────────────────────────────────────────────────────
    function ludoUpdate(dt) {
        ludoPulse += dt / 1000;
        ludoStepFx(dt);

        if (ludoBanner) {
            ludoBanner.ttl -= dt;
            if (ludoBanner.ttl <= 0) ludoBanner = null;
        }
        if (ludoPending) {
            ludoPending.ms -= dt;
            if (ludoPending.ms <= 0) {
                const fn = ludoPending.fn;
                ludoPending = null;
                fn();
            }
        }
        if (ludoDiceSpin > 0) {
            ludoDiceSpin -= dt;
            if (ludoDiceSpin <= 0) { ludoDiceSpin = 0; ludoSettleRoll(); }
        }
        if (ludoHop) {
            ludoHop.t += dt;
            while (ludoHop && ludoHop.t >= LUDO_HOP_MS) {
                ludoHop.t -= LUDO_HOP_MS;
                ludoHop.idx++;
                ludoSfx('hop', ludoHop.idx / ludoHop.path.length);
                if (ludoHop.idx >= ludoHop.path.length) { ludoCompleteMove(); break; }
            }
        }
        if (ludoRoom) ludoNetTick(dt);
        if ((ludoPhase === 'awaitRoll' || ludoPhase === 'awaitMove') && ludoStarted) {
            ludoTurnLeft -= dt / 1000;
            if (ludoTurnLeft <= 0) {
                if (ludoRoom) ludoTurnLeft = 0;          // ludoNetTick acts on it
                else { ludoTurnLeft = LUDO_TURN_CLOCK; ludoTimeout(); }
            }
        }
    }

    // Full rate only while something moves: 30 fps for the glow and the clock, a slow tick when still.
    function ludoLoop(now) {
        ludoAnimFrame = requestAnimationFrame(ludoLoop);
        const moving = ludoHop || ludoDiceSpin > 0 || ludoFx.length || ludoFly.size || ludoBanner;
        const interval = moving ? ((typeof getFrameInterval === 'function') ? getFrameInterval() : 1000 / 60) : !ludoStarted || ludoPhase === 'over' ? 300 : 32;
        const elapsed = now - ludoLastFrame;
        if (elapsed < interval) return;
        ludoLastFrame = now;
        if (Date.now() - ludoInkAt > 2000) ludoReadInk();      // a theme change
        if (ludoRoom) ludoNetCatchUp();
        ludoUpdate(Math.min(elapsed, 100));
        ludoRender();
        ludoMenuSync();
    }

    // ── Input ──────────────────────────────────────────────────────────
    // Scaled: the canvas is laid out at width:100%.
    function ludoEventXY(e) {
        const canvas = ludoCanvasEl || document.getElementById('ludo-canvas');
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const src = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
        return {
            x: (src.clientX - rect.left) * (LUDO_CANVAS_W / rect.width),
            y: (src.clientY - rect.top)  * (LUDO_CANVAS_H / rect.height),
        };
    }

    function ludoDiceHit(p) {
        if (ludoPhase === 'over') return false;
        const seat = ludoSeat(ludoCurrentCi());
        const cy = seat.strip === 'top'
            ? LUDO_STRIP_H / 2
            : LUDO_CANVAS_H - LUDO_STRIP_H / 2;
        return Math.abs(p.x - LUDO_CANVAS_W / 2) <= 22 && Math.abs(p.y - cy) <= 22;
    }

    const ludoChoose = m => { if (ludoRoom) ludoNetSend('move', { i: m.token.i, v: m.value }); else ludoPlayMove(m); };

    function handleLudoPointerDown(e) {
        const p = ludoEventXY(e);
        if (!p) return;
        if (!ludoStarted || ludoPhase === 'over') {
            // The card's tap; a moment's pause so the winning move's tap cannot restart it.
            if (e.preventDefault) e.preventDefault();
            if (!ludoStarted || Date.now() - ludoOverAt > 900) startLudoGame();
            return;
        }
        const ci = ludoCurrentCi();
        if (!ludoMine(ci)) return;                   // hands off during another seat's turn

        if (ludoPhase === 'awaitRoll' && ludoDiceHit(p)) {
            if (e.preventDefault) e.preventDefault();
            if (ludoRoom) { ludoNetSend('roll'); return; }
            ludoClearPending();
            ludoDoRoll();
            return;
        }
        // Online, an only move plays itself on every tab.
        if (ludoPhase !== 'awaitMove' || (ludoRoom && ludoLegal.length < 2)) return;

        // An open popover owns the next tap: either it picks a die, or it closes.
        if (ludoPopover) {
            const L = ludoPopoverLayout();
            const r = LUDO_POP_D / 2 + 3;
            const hit = L && L.cells.filter(c =>
                Math.abs(p.x - c.x) <= r && Math.abs(p.y - c.y) <= r)[0];
            const token = ludoPopover.token;
            ludoPopover = null;
            if (hit) {
                const m = ludoLegal.filter(x => x.token === token && x.value === hit.value)[0];
                if (m) { if (e.preventDefault) e.preventDefault(); ludoChoose(m); }
                return;
            }
            // fall through — a tap outside dismisses, and may select another token
        }

        // Nearest movable token within a cell's reach wins, so near-misses still register.
        let best = null, bestD = 15 * 15;
        ludoLegal.forEach(m => {
            const rp = ludoRenderPos.get(m.token);
            if (!rp) return;
            const d = (rp.x - p.x) * (rp.x - p.x) + (rp.y - p.y) * (rp.y - p.y);
            if (d < bestD) { bestD = d; best = m.token; }
        });
        if (!best) return;
        if (e.preventDefault) e.preventDefault();

        // One playable die for this token → just move. More than one → ask.
        const values = ludoValuesForToken(best.ci, best);
        if (values.length <= 1) {
            const m = ludoLegal.filter(x => x.token === best)[0];
            if (m) ludoChoose(m);
        } else {
            ludoPopover = { token: best };
        }
    }

    // ── Host panel glue ────────────────────────────────────────────────
    // The header's scoreboard. Called at state changes only: it writes to the DOM.
    const LUDO_TIER_ICON = { easy: 'easy', normal: 'normal', hard: 'hard' };
    // The host's colour icons (attIcon / attIconText); the standalone harness has none and shows text.
    const ludoIco = id => typeof attIcon === 'function' ? attIcon(id) + ' ' : '';
    function ludoIconText(ctx, id, text, x, y, n) {
        if (typeof attIconText === 'function') attIconText(ctx, id, text, x, y, n); else ctx.fillText(text, x, y);
    }

    let ludoInkAt = 0;
    function ludoReadInk() {
        ludoInkAt = Date.now();
        const rgb = ludoCanvasEl && typeof getComputedStyle === 'function' ? /(\d+)[, ]+(\d+)[, ]+(\d+)/.exec(getComputedStyle(ludoCanvasEl).color || '') : null;
        if (rgb) ludoInk = rgb.slice(1, 4).join();
    }
    function updateLudoScoreboard() {
        const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; return el; };
        ludoReadInk();
        set('ludo-mode-btn', ludoIco('swap') + LUDO_MODE_LABEL[ludoMode]);
        const tier = LUDO_TIER_ICON[ludoCpuTier] ? ludoCpuTier : 'normal', tierEl = set('ludo-tier-label', ludoIco(LUDO_TIER_ICON[tier]) + tier);
        if (tierEl) tierEl.style.display = ludoVsCPU() ? '' : 'none';
        set('ludo-home-label', ludoIco('home') + ludoTokensHome(ludoMe()) + '/4');
        const turnEl = document.getElementById('ludo-turn-label');
        if (!turnEl) return;
        const cut = ci => { const a = Array.from(ludoName(ci)); return a.length > 10 ? a.slice(0, 9).join('') + '…' : a.join(''); };
        turnEl.textContent = ludoPhase === 'over' ? cut(ludoStandings()[0]) + ' wins!' : !ludoStarted ? 'Press Play'
            : ludoMine(ludoCurrentCi()) && (ludoRoom || ludoVsCPU()) ? 'Your turn' : 'Turn: ' + cut(ludoCurrentCi());
    }

    // ⛶ Max: the whole panel (board, menu, buttons) moves into the host's modal, theme tokens and all.
    let ludoMaximized = false, ludoOverAt = 0;
    const LUDO_SCALE = 2, LUDO_MAX_SCALE = 4;
    function ludoSizeCanvas(k) { if (ludoCanvasEl) { ludoCanvasEl.width = LUDO_CANVAS_W * k; ludoCanvasEl.height = LUDO_CANVAS_H * k; } }
    function toggleLudoMaximize() {
        const root = document.getElementById('ludo-root');
        if (typeof toggleGameMaxModal !== 'function' || !root) return;
        ludoMaximized = toggleGameMaxModal({
            canvasId: 'ludo-root', title: 'Ludo', panelClass: 'ludo-max', onToggle: toggleLudoMaximize,
            build: panel => {
                const cs = getComputedStyle(root), hold = document.createElement('div');
                panel.style.fontFamily = cs.fontFamily;
                ['panel', 'border', 'text', 'muted', 'accent', 'on-accent', 'ink', 'inner', 'inner-b', 'danger'].forEach(k => panel.style.setProperty('--att-' + k, cs.getPropertyValue('--att-' + k)));
                hold.id = 'ludo-hold'; hold.style.height = root.offsetHeight + 'px';
                root.parentNode.insertBefore(hold, root);
                panel.appendChild(root);
                ludoSizeCanvas(LUDO_MAX_SCALE);
            },
            unbuild: () => {
                const hold = document.getElementById('ludo-hold');
                if (hold) { hold.parentNode.insertBefore(root, hold); hold.parentNode.removeChild(hold); }
                ludoSizeCanvas(LUDO_SCALE);
            },
        });
        const btn = document.getElementById('ludo-max-btn');
        if (btn) btn.textContent = ludoMaximized ? '✕ Close' : '⛶ Max';
        updateLudoScoreboard();
        ludoRender();
    }

    // ── Dice audit log ─────────────────────────────────────────────────
    // Every settled offline roll per colour, so the die can be audited from real play.
    function ludoLogRoll(ci, face) {
        try {
            const log = JSON.parse(localStorage.getItem('ludoDiceLog') || '{}');
            if (!log[ci]) log[ci] = [0, 0, 0, 0, 0, 0, 0];
            log[ci][face]++;
            localStorage.setItem('ludoDiceLog', JSON.stringify(log));
        } catch (err) { /* quota or private mode — auditing is strictly optional */ }
    }

    // One row per colour: its rolls, and each face as a percentage.
    function ludoDiceStats() {
        let log = {};
        try { log = JSON.parse(localStorage.getItem('ludoDiceLog') || '{}'); } catch (err) { /* ignore */ }
        const out = {};
        Object.keys(log).forEach(ci => {
            const row = log[ci];
            const n = row.reduce((a, b) => a + b, 0);
            if (!n) return;
            const col = LUDO_COLORS[ci];
            const p = f => (100 * row[f] / n).toFixed(1) + '%';
            out[(col ? col.label : 'seat ' + ci) + (ludoIsCPUSeat(Number(ci)) ? ' (CPU)' : '')] = {
                rolls: n,
                '1': p(1), '2': p(2), '3': p(3), '4': p(4), '5': p(5), '6': p(6),
            };
        });
        return out;
    }

    // One line of six rates, for ⚙️.
    function ludoDiceSummary() {
        let log = {};
        try { log = JSON.parse(localStorage.getItem('ludoDiceLog') || '{}'); } catch (err) { /* ignore */ }
        const parts = Object.keys(log).map(ci => {
            const row = log[ci] || [];
            const n = row.reduce((a, b) => a + b, 0);
            if (!n) return null;
            const col = LUDO_COLORS[ci];
            const who = Number(ci) === LUDO_HUMAN_CI ? 'you' : (col ? col.label.toLowerCase() : 'seat ' + ci);
            return `${who} ${(100 * row[6] / n).toFixed(1)}% (${n})`;
        }).filter(Boolean);
        return parts.length ? parts.join(' · ') : 'no rolls recorded yet';
    }

    function ludoDiceReset() {
        try { localStorage.removeItem('ludoDiceLog'); } catch (err) { /* ignore */ }
        return 'dice log cleared';
    }

    // ── Lifecycle ──────────────────────────────────────────────────────
    function ludoLoadWins() {
        try { return parseInt(localStorage.getItem('ludoGamesWon') || '0', 10) || 0; }
        catch (err) { return 0; }
    }
    function ludoSaveWins(n) {
        try { localStorage.setItem('ludoGamesWon', String(n)); } catch (err) { /* quota */ }
    }
    function ludoLoadRecord() {
        try {
            return JSON.parse(localStorage.getItem('ludoRecord') || 'null') || { wins: 0, losses: 0 };
        } catch (err) { return { wins: 0, losses: 0 }; }
    }
    function ludoSaveRecord(rec) {
        try { localStorage.setItem('ludoRecord', JSON.stringify(rec)); } catch (err) { /* quota */ }
    }

    // Wins by the tier locked at match start. Never seeded from ludoGamesWon: older wins have no known tier.
    function ludoLoadWinsByTier() {
        const out = { easy: 0, normal: 0, hard: 0 };
        try {
            const raw = JSON.parse(localStorage.getItem('ludoWinsByTier') || 'null');
            if (raw && typeof raw === 'object') {
                LUDO_TIERS.forEach(t => { out[t] = parseInt(raw[t], 10) || 0; });
            }
        } catch (err) { /* corrupt storage reads as no wins, never as a throw */ }
        return out;
    }
    function ludoSaveWinsByTier(byTier) {
        try { localStorage.setItem('ludoWinsByTier', JSON.stringify(byTier)); }
        catch (err) { /* quota */ }
    }
    function ludoRecordTierWin(tier) {
        if (LUDO_TIERS.indexOf(tier) === -1) return;
        const byTier = ludoLoadWinsByTier();
        byTier[tier]++;
        ludoSaveWinsByTier(byTier);
    }
    // Online games won and lost: { wins, losses }.
    function ludoLoadNetRecord() {
        try { return JSON.parse(localStorage.getItem('ludoNetRecord') || 'null') || { wins: 0, losses: 0 }; }
        catch (err) { return { wins: 0, losses: 0 }; }
    }
    function ludoTierWins(tier) { return (tier === 'online' ? ludoLoadNetRecord().wins : ludoLoadWinsByTier()[tier]) || 0; }

    // Pays once (ludoAwarded; online, also once across a reload: ludoNetOnce).
    function endLudoGame() {
        if (ludoAwarded) return;
        ludoAwarded = true;
        ludoGameOver = true;

        const order   = ludoStandings();
        const me      = ludoMe();
        const place   = order.indexOf(me);
        const vsCPU   = ludoVsCPU(), online = !!ludoRoom;
        const home    = ludoTokensHome(me);
        const caps    = (ludoStats[me] && ludoStats[me].captures) || 0;
        const lost    = (ludoStats[me] && ludoStats[me].lost) || 0;
        const won     = place === 0;
        const bigBoard = ludoActive.length >= 3;

        if (online) {
            ludoNetVerdict();
            if (!ludoNetOnce()) return 0;
            const rec = ludoLoadNetRecord();
            rec[won ? 'wins' : 'losses']++;
            try { localStorage.setItem('ludoNetRecord', JSON.stringify(rec)); } catch (err) { /* quota */ }
        }
        if (online || vsCPU) ludoSfx(won ? 'win' : 'lose'); else ludoSfx('win');
        if (vsCPU) {
            const rec = ludoLoadRecord();
            if (won) {
                rec.wins++;
                ludoSaveWins(ludoLoadWins() + 1);
                ludoRecordTierWin(ludoCpuTier);
            }
            else rec.losses++;
            ludoSaveRecord(rec);
        }

        let xp;
        if (!vsCPU && !online) {
            xp = 20;                                    // hot-seat: nothing to beat
        } else {
            const mult = online ? 1 : { easy: 0.6, normal: 1.0, hard: 1.35 }[ludoCpuTier] || 1;
            xp = (won ? 90 : place === 1 && bigBoard ? 40 : 15)
               + Math.min(32, home * 8)
               + Math.min(18, caps * 3);
            xp = Math.round(xp * mult * (bigBoard ? 1.15 : 1));
        }
        xp = Math.max(0, Math.min(300, xp));

        if (typeof awardGameXP === 'function') {
            awardGameXP('ludo', {
                won, placement: place + 1, players: ludoActive.length,
                tokensHome: home, captures: caps, tokensLost: lost,
                tier: ludoCpuTier, vsCPU, online, xp,
                gamesWon: ludoLoadWins(),
            });
        }
        if (typeof refreshGameScoreBtn === 'function') refreshGameScoreBtn('ludo');
        return xp;
    }

    function initLudoGame() {
        ludoCanvasEl = document.getElementById('ludo-canvas');
        if (!ludoCanvasEl) return;
        ludoSizeCanvas(LUDO_SCALE);
        ludoCanvasEl.addEventListener('mousedown', handleLudoPointerDown);
        ludoCanvasEl.addEventListener('touchstart', handleLudoPointerDown, { passive: false });
        ludoMenuBind();
        ludoNetInit();
        // An online game kept running while another panel was up.
        if (!ludoRoom) {
            const P = typeof userPreferences === 'object' && userPreferences ? userPreferences : {};
            ludoSetMode(LUDO_MODE_COLORS[P.ludoLastMode] && ludoMode === 'cpu2' ? P.ludoLastMode : ludoMode);
            ludoCpuTier = ludoDifficultyTier(ludoLoadRecord());
            ludoStarted = false;
            ludoPhase   = 'idle';
        }
        updateLudoScoreboard();
        if (!ludoAnimFrame) { ludoLastFrame = 0; ludoAnimFrame = requestAnimationFrame(ludoLoop); }
    }

    // The board cleared, whatever the mode.
    function ludoClearBoard() {
        ludoClearPending();
        ludoResetTokens();
        ludoStarted  = false;
        ludoAwarded  = false;
        ludoPhase    = 'idle';
        ludoTurn     = 0;
        ludoFx       = [];
        ludoFly.clear();
        ludoDiceTo   = 0;
        ludoHop      = null;
        ludoLegal    = [];
        ludoBanner   = null;
        ludoDiceSpin = 0;
        ludoDiceFace = 1;
        ludoTurnLeft = LUDO_TURN_CLOCK;
        ludoPopover  = null;
    }

    // Reset and Escape leave an online game alone; its way out is the menu.
    function resetLudoGame() {
        if (ludoRoom && !ludoRoom.closed) { ludoMenuOpen(true); return; }
        if (ludoRoom) { ludoRoom = null; ludoSetMode('cpu2'); }
        ludoClearBoard();
        ludoCpuTier = ludoDifficultyTier(ludoLoadRecord());
        updateLudoScoreboard();
        ludoRender();
    }

    function startLudoGame() {
        if (ludoRoom && !ludoRoom.closed) { ludoNetAgain(); return; }
        ludoMenuOpen(false);
        // A finished match resets first, so ▶ Play cannot pay it again.
        if (ludoGameOver || ludoPhase === 'over' || ludoAwarded) resetLudoGame();
        if (ludoStarted && ludoPhase !== 'idle') return;
        ludoResetTokens();
        ludoAwarded = false;
        ludoCpuTier = ludoDifficultyTier(ludoLoadRecord());
        ludoStarted = true;
        ludoTurn    = 0;
        ludoBeginTurn();
    }

    function cleanupLudoGame() {
        // Max first: it holds the panel.
        if (ludoMaximized) toggleLudoMaximize();
        if (ludoAnimFrame) { cancelAnimationFrame(ludoAnimFrame); ludoAnimFrame = null; }
        if (!ludoRoom) ludoClearPending();                 // an online game goes on from where it is
        if (ludoCanvasEl) {
            ludoCanvasEl.removeEventListener('mousedown', handleLudoPointerDown);
            ludoCanvasEl.removeEventListener('touchstart', handleLudoPointerDown);
        }
        ludoCanvasEl = null;
        ludoPopover  = null;
    }
