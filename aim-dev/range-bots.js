    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — TEAM DEATHMATCH WITH BOTS (no server: you, those with you and those against you, all in this tab)
    // ═══════════════════════════════════════════════════════════════════
    //   RG_MORE.bots   the event, under Teams: the rules of range-teams.js, the looks of range-sides.js. Practice: nothing of it is kept
    //   rqBegin        seats are places in m.players: you, those with you, those against you
    //   rqPicks, rqAct its choices in the menu, one pressed
    const RQ_NAMES = ['Bilal', 'Sana', 'Omar', 'Zara', 'Idris', 'Mina', 'Yusuf'], RQ_HEARD = { shot: 1, step: 1 }, RQ_BAG = ['rifle', 'smg', 'shotgun', 'bolt', 'lynx', 'saw', 'pistol', 'eagle'];
    const RQ_PICKS = { side: ['Your side', [['red', 'Red'], ['blue', 'Blue']]], mates: ['With you', [[0, 'Nobody'], [1, 1], [2, 2], [3, 3]]], foes: ['Against you', [[0, 'Nobody'], [1, 1], [2, 2], [3, 3], [4, 4]]], skill: ['The bots', [['fair', 'Fair'], ['good', 'Good'], ['best', 'Best']]] };
    // As you chose it last; odd values left in the browser fall back.
    function rqSet() { const S = rgS, old = S.set.bots && typeof S.set.bots === 'object' ? S.set.bots : {}, o = { side: 'red', mates: 1, foes: 2, skill: 'fair' }; Object.keys(RQ_PICKS).forEach(k => { if (RQ_PICKS[k][1].some(([v]) => v === old[k])) o[k] = old[k]; }); if (RV_PICK.includes(old.gun)) o.gun = old.gun; return (S.set.bots = o); }
    const rqPicks = () => { const o = rqSet(), row = (name, l, act, now) => '<div><b>' + name + '</b><div class="rg-opts" role="radiogroup" aria-label="' + name + '">' + l.map(([v, t]) => '<button type="button" class="rg-opt" role="radio" data-act="' + act + v + '" aria-checked="' + (now === v) + '" aria-pressed="' + (now === v) + '">' + t + '</button>').join('') + '</div></div>'; return '<div class="rg-picks">' + Object.entries(RQ_PICKS).map(([k, [name, l]]) => row(name, l, 'rq:' + k + ':', o[k])).join('') + row('Sidearm', RG_HIPS.map(k => [k, RG_GUNS[k].name]), 'hip:', rgS.set.hip) + '</div>'; };
    function rqAct(rest) { const [k, v] = rest.split(':'), o = rqSet(); o[k] = /^\d$/.test(v) ? +v : v; rgSave(); rgUi(); const b = rgS.ui.querySelector('[data-act="rq:' + rest + '"]'); if (b) b.focus({ preventScroll: true }); }
    function rqBegin(r) {
        const o = rqSet(), m = rvNew(r.w, r.rnd), X = { rmWays, rgEye, rmClear, rvBody, rlNeed, rlHigh, rlHad, RL_KINDS, RG_GUNS, rgRounds, rlDo }, seed = 1 + Math.floor(r.rnd() * 1e6), names = RQ_NAMES.slice().sort(() => r.rnd() - 0.5);
        Object.assign(r, { name: 'You', hip: rlHip0(), duel: o, bots: [], noise: [0, 0] }); rvJoin(m, r, 0, o.side); if (o.gun) { r.pick = o.gun; rvArm(r); }
        for (let i = 0; i < o.mates + o.foes; i++) { const p = rgNew('more', 'bots', r.rnd, r.w); p.phase = 'run'; p.name = names[i]; rvJoin(m, p, i + 1, i < o.mates ? o.side : raOther(o.side)); p.think = rqMind(X, () => ({ p, m }), seed + i, o.skill); r.bots.push(p); }
        // Nobody against you: the yard to walk about in, at once, with every gun.
        if (!o.foes) { m.calm = r.wait = 0; r.arms = RQ_BAG.slice(); r.arms.forEach(g => { r.bag[g] = RG_GUNS[g].keep; }); r.mags = {}; r.nades.n = r.nades.most; r.arm = ''; rgTake(r, 'rifle'); r.before = 'rifle'; rgSay(r, 'begun'); }
    }
    // Bots move by the same steps as you; what they do reaches you as it does over the line ('mate'), and each hears the others.
    function rqStep(r, dt, inp) {
        RG_MORE.teams.step(r, dt, inp); if (!r.bots) return; const m = r.match, o = r.duel, tell = (seat, k) => r.bots.forEach(b => { if (b.seat !== seat) b.think.hear(seat, k); }), step = Math.floor(r.walked / 0.85), [shots, feet] = r.noise; r.noise = [r.shots, step]; if (r.shots !== shots) tell(0, 'shot'); if (step !== feet && !r.duck) tell(0, 'step'); if (o.foes && o.gun !== r.pick) { o.gun = r.pick; rgSave(); }
        for (const p of r.bots) { rgStep(p, dt, p.think(dt)); let n = 0; for (const e of p.ev) { if (RQ_HEARD[e.k]) tell(p.seat, e.k); if (RN_SEEN.includes(e.k) && !(e.k === 'pellet' && ++n > 7)) rgSay(r, 'mate', { seat: p.seat, e: Object.assign({}, e) }); } p.ev.length = 0; }
        if (o.foes) rvStep(m, dt); else { rlTick(m, dt); r.hp = Math.min(r.most, r.hp + 10 * dt); if (r.state === 'dead' && (r.back -= dt) <= 0) { rvSet(r, rvPlace(m, r)); rvArm(r); rgSay(r, 'back', { seat: 0 }); } } if (!m.over) rxWorld(m, dt);
    }
    if (RG_MORE.teams) RG_MORE.bots = Object.assign({}, RG_MORE.teams, {
        name: 'Against Bots', with: 'alone, no server', par: null, award: null, lobby: false, now: true, world: w => w || rwWorld(), begin: rqBegin, step: rqStep, picks: rqPicks,
        about: () => { const o = rqSet(); return o.foes ? o.mates + 1 + ' v ' + o.foes + ', first to ' + RV_TO[Math.max(o.mates + 1, o.foes)] + ' or 8 minutes. No XP.' : 'The yard to yourself, with every gun.'; },
        event(e, S) { const was = raEvent(e, S); if (e.k === 'begun' && !S.run.duel.foes) S.say = { text: 'The yard is yours', sub: 'Every gun is in your bag', t: 0, life: 2.4 }; return was; },
        // fail: nothing is counted, and rgFinish keeps nothing of it.
        result(r) { return Object.assign(raResult(r), { fail: true, value: 0, sub: r.match.win ? RA_NAME[r.match.win] + ' wins' : 'Nobody wins' }); }
    });
