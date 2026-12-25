    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE MAP (the place round you from above, bottom left over your health; on the print)
    // ═══════════════════════════════════════════════════════════════════
    // It turns with you: ahead is up. What matters further off than it shows stands at its edge.
    //   rdMake     a place from above, drawn once, when you come to it (rgPaint): its ground, what stands on it
    //   rdPrint    the piece of it round you, and the marks: you, your mates, who is after you, what lies about, the way out
    const RD_PX = 10, RD_WIDE = 36;    // px a metre of the picture; metres across the map
    const RD_INK = { out: '#17191F', sea: '#1A3040', floor: '#5D6472', low: '#3E434E', high: '#1E2128', edge: 'rgba(214,222,238,.34)', foe: '#FF4B3E', loot: '#FFC95C', flare: '#FF5A44', way: '#7CF0A0', aim: '#FF9A62', leave: '#5AA9FF', heal: '#4FD08C' };
    // w.land: where one can walk, as outlines (off: what is no land in it); without it, its squares. What stands about: the boxes the light knows, for they are not cut into squares.
    function rdMake(w) {
        const cv = Object.assign(document.createElement('canvas'), { width: Math.ceil(w.W * RD_PX), height: Math.ceil(w.H * RD_PX) }), c = cv.getContext('2d'), k = RD_PX, I = RD_INK, X = x => x * k, Y = y => (w.H - y) * k; c.fillStyle = w.wet ? I.sea : I.out; c.fillRect(0, 0, cv.width, cv.height);
        const area = (l, ink) => { c.fillStyle = ink; c.beginPath(); l.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y)))); c.fill(); }; c.fillStyle = I.floor; if (w.land) { w.land.on.forEach(l => area(l, I.floor)); w.land.off.forEach(l => area(l, I.sea)); } else for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) if (w.at(x, y) !== ' ') c.fillRect(X(x), Y(y + 1), k + 0.5, k + 0.5);
        const all = (w.casts || []).map(([x, y, a, hx, hy, h]) => ({ x, y, a, hx, hy, h })).concat(w.solids.filter(s => !s.soft && !s.open && !s.part).map(s => ({ x: (s.x0 + s.x1) / 2, y: (s.y0 + s.y1) / 2, a: 0, hx: (s.x1 - s.x0) / 2, hy: (s.y1 - s.y0) / 2, h: s.h })));
        // What is low first; then walls and all else you cannot see over, a light line round them.
        [0, 1, 2].forEach(n => all.forEach(b => { const tall = b.h > RG_CLIMB; if (tall === !n) return; c.save(); c.translate(X(b.x), Y(b.y)); c.rotate(b.a); const x = Math.max(b.hx, 0.09) * k, y = Math.max(b.hy, 0.09) * k; if (n === 1) { c.strokeStyle = I.edge; c.lineWidth = 3; c.strokeRect(-x, -y, 2 * x, 2 * y); } else { c.fillStyle = tall ? I.high : I.low; c.fillRect(-x, -y, 2 * x, 2 * y); } c.restore(); }));
        return cv;
    }
    // An ammunition box in a few strokes, s px high, its middle at (x, y).
    function rdBox(c, x, y, s, ink) { const w = 1.3 * s, h = s; c.fillStyle = 'rgba(6,4,10,.8)'; c.fillRect(x - w / 2 - 1.5, y - h / 2 - 1.5, w + 3, h + 3); c.fillStyle = ink; c.fillRect(x - w / 2, y - h / 2, w, h * 0.3); c.fillRect(x - w / 2, y - h * 0.12, w, h * 0.62); c.fillStyle = 'rgba(6,4,10,.8)'; c.fillRect(x - w * 0.1, y - h * 0.26, w * 0.2, h * 0.3); }
    // A healing pack: a cross s px high.
    function rdCross(c, x, y, s) { [['rgba(6,4,10,.8)', 1.5], [RD_INK.heal, 0]].forEach(([k, e]) => { c.fillStyle = k; c.fillRect(x - s / 2 - e, y - s / 6 - e, s + 2 * e, s / 3 + 2 * e); c.fillRect(x - s / 6 - e, y - s / 2 - e, s / 3 + 2 * e, s + 2 * e); }); }
    // P: how to print (range-hud.js). r: you; m: the match, if there is one.
    function rdPrint(P, r, m) {
        const { c, u, W, H, e } = P, S = rgS, w = r.w; if (!S.map || S.mapOf !== S.at || S.keys.list) return; const I = RD_INK, bw = Math.min(165 * u, W * 0.36), bh = Math.round(bw * 0.7), x0 = e, y0 = H - e - (m ? 50 * u : 0) - bh, X = x0 + bw / 2, Y = y0 + bh * 0.62, s = bw / RD_WIDE, q = Math.cos(r.yaw), n = Math.sin(r.yaw), now = r.t;
        S.mapBox = [x0, x0 + bw, y0, H]; c.save(); c.beginPath(); c.roundRect(x0, y0, bw, bh, 4 * u); c.globalAlpha = 0.86; c.fillStyle = w.wet ? I.sea : I.out; c.fill(); c.clip(); c.translate(X, Y); c.rotate(-r.yaw); c.scale(s / RD_PX, s / RD_PX); c.drawImage(S.map, -r.x * RD_PX, -(w.H - r.y) * RD_PX); c.restore();
        c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = Math.max(1, 1.2 * u); c.beginPath(); c.roundRect(x0, y0, bw, bh, 4 * u); c.stroke();
        // A point of the world on it; keep: at its edge, if it lies beyond.
        const at = (x, y, keep, pad = 6 * u) => { const a = x - r.x, b = y - r.y; let p = X + (a * q - b * n) * s, t = Y - (a * n + b * q) * s; const off = p < x0 + pad || p > x0 + bw - pad || t < y0 + pad || t > y0 + bh - pad; if (off) { if (!keep) return null; const k = Math.min(p === X ? 9 : ((p > X ? x0 + bw - pad : x0 + pad) - X) / (p - X), t === Y ? 9 : ((t > Y ? y0 + bh - pad : y0 + pad) - Y) / (t - Y)); p = X + (p - X) * k; t = Y + (t - Y) * k; } return [p, t, off]; };
        const dot = (p, R, ink, al = 1) => { if (!p) return; c.globalAlpha = al; c.fillStyle = 'rgba(6,4,10,.75)'; c.beginPath(); c.arc(p[0], p[1], R + 1.2, 0, 7); c.fill(); c.fillStyle = ink; c.beginPath(); c.arc(p[0], p[1], R, 0, 7); c.fill(); c.globalAlpha = 1; };
        const man = (p, yaw, R, ink, al = 1) => { if (!p) return; c.save(); c.globalAlpha = al; c.translate(p[0], p[1]); c.rotate(yaw - r.yaw); c.beginPath(); c.moveTo(0, -1.35 * R); c.lineTo(R, R); c.lineTo(0, 0.5 * R); c.lineTo(-R, R); c.closePath(); c.lineJoin = 'round'; c.strokeStyle = 'rgba(6,4,10,.85)'; c.lineWidth = 2.4 * u; c.stroke(); c.fillStyle = ink; c.fill(); c.restore(); };
        if (m) {
            // The way out while it stands open; what lies about: bags near by, a box wherever it is until you have looked in, its flare a ring that spreads.
            if (m.lift && m.calm > 0 && w.lift) { const p = at((w.lift[0] + w.lift[1]) / 2, (w.lift[2] + w.lift[3]) / 2, true, 8 * u), R = 5 * u; c.fillStyle = I.way; c.beginPath(); c.moveTo(p[0], p[1] - R); c.lineTo(p[0] + R, p[1]); c.lineTo(p[0], p[1] + R); c.lineTo(p[0] - R, p[1]); c.closePath(); c.strokeStyle = 'rgba(6,4,10,.85)'; c.lineWidth = 2.4 * u; c.stroke(); c.fill(); }
            (m.loot || []).forEach(l => {
                const K = RL_KINDS[l.kind]; if (l.done !== undefined || !rlFor(l, r)) return; const p = at(l.x, l.y, K.box && !rlHad(l, r), 9 * u); if (!p) return; if (l.kind === 'med') { rdCross(c, p[0], p[1], 8 * u); return; } if (!K.box) { rdBox(c, p[0], p[1], 5 * u, I.loot); return; }
                if (l.lit > 0) { const g = now * 0.9 % 1; c.globalAlpha = 1 - g; c.strokeStyle = I.flare; c.lineWidth = 2 * u; c.beginPath(); c.arc(p[0], p[1], (5 + 11 * g) * u, 0, 7); c.stroke(); c.globalAlpha = 1; } rdBox(c, p[0], p[1], 7.5 * u, l.lit > 0 ? I.flare : I.loot);
            });
            // The dead: those near by; the last three wherever they are.
            const live = m.foes.filter(b => !b.fall && b.x !== undefined), last = m.due === 0 && live.length < 4 && !(m.calm > 0); live.forEach(b => { const p = at(b.look && b.look.x !== undefined ? b.look.x : b.x, b.look && b.look.y !== undefined ? b.look.y : b.y, last || b.brute); if (p) dot(p, (b.brute ? 4 : b.kind === 'officer' ? 3 : 2.2) * u, I.foe, p[2] ? 0.8 : 1); });
            // The others: your side always, the other for a moment when he has fired; one who is down beats.
            m.players.forEach(p => { if (!p || p === r || p.state === 'gone' || p.state === 'out' || p.state === 'dead') return; if (p.side && p.side !== r.side) { const a = p.spot ? 1 - (now - p.spot[2]) / 1.8 : 0; if (a > 0 && a <= 1) dot(at(p.spot[0], p.spot[1]), 3 * u, RA_INK[p.side], Math.min(1, 1.6 * a)); return; } const z = at(p.x, p.y, true, 8 * u), ink = p.side ? RA_INK[p.side] : RH_SEAT[p.seat]; if (p.state === 'down') { const R = (3.6 + 1.2 * Math.sin(now * 6)) * u; c.fillStyle = '#FF7D8E'; c.fillRect(z[0] - R, z[1] - R / 3, 2 * R, 2 * R / 3); c.fillRect(z[0] - R / 3, z[1] - R, 2 * R / 3, 2 * R); } else man(z, p.yaw, 4 * u, ink); });
        } else {
            // A course: its finish, and the boards that stand.
            const f = w.finish; if (f && f.length) { const g = f.reduce((a, b) => [a[0] + b[0] / f.length, a[1] + b[1] / f.length], [0.5, 0.5]), p = at(g[0], g[1], true, 8 * u); c.fillStyle = I.way; c.fillRect(p[0] - 3.5 * u, p[1] - 3.5 * u, 7 * u, 7 * u); } w.targets.forEach(t => { if (t.st === 'up') dot(at(t.x, t.y), 2.2 * u, t.no ? I.leave : I.aim); });
        }
        if (r.state === undefined || r.state === 'up') man([X, Y], r.yaw, 4.6 * u, '#FFFFFF');
    }
