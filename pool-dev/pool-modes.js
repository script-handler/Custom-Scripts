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
