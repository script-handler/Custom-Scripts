    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — RED AGAINST BLUE (how a Team Deathmatch looks, sounds and reads; its rules: range-teams.js)
    // ═══════════════════════════════════════════════════════════════════
    //   raEvent, raDraw, raPrint, raResult, raAward   what RG_MORE.teams is given beside its rules
    //   rySides                                       its part of the lobby: two columns of seats
    const RA_INK = { red: '#FF5A4F', blue: '#4C9DFF' }, RA_NAME = { red: 'Red', blue: 'Blue' }, RA_GUNS = ['smg', 'shotgun', 'rifle'];
    const raOther = s => (s === 'red' ? 'blue' : 'red'), raClock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'), raOf = (m, s) => m.players.filter(p => p && p.side === s && p.state !== 'gone'), raName = p => (p && p.name) || 'Player';

    // ── To the eye and the ear ────────────────────────────────────────
    function raEvent(e, S) {
        const r = S.run, m = r.match; if (!m) return false; if (rxEvent(e, S) || rlEvent(e, S)) return true; const me = r.seat, who = m.players[e.who], by = m.players[e.by];
        if (e.k === 'mate') { rhHeard(S, r, m.players[e.seat], e.e); return true; }
        // A hit: blood where it struck; your own is marked, one on you says from where.
        if (e.k === 'hit') {
            if (e.p && e.d && e.who !== me) { const mine = e.by === me; RG_MORE.horde.event({ k: 'foe', by: mine ? r.seat : -1, b: {}, what: 'flesh', head: e.head, p: e.p, d: e.d }, S); } else if (e.by === me) S.mark = { t: 0, head: e.head }; return true;
        }
        if (e.k === 'struck') { S.hurt = Math.min(1, 0.35 + e.n / 60); S.jolt = Math.max(S.jolt || 0, 0.7); if (e.from) S.from = { p: e.from, at: r.t }; sndPlay('flesh', 1); return true; }
        if (e.k === 'kill') {
            (S.feed = S.feed || []).push({ by: e.by, who: e.who, gun: e.gun, head: !!e.head, at: r.t }); if (S.feed.length > 5) S.feed.shift();
            if (e.by === me && e.who !== me) { rgTally((e.head ? 'Head  ' : '') + raName(who), e.head ? 'gold' : 'white'); sndPlay('fall', 0.6, '', { at: 260 }); } if (who && e.who !== me) sndPlay('fall', 1, '', Object.assign(rgEar([who.x, who.y, 0.4]), { at: 420 })); return true;
        }
        if (e.k === 'died') { Object.assign(S, { fire: false, ads: false, by: e.by, with: e.gun, headed: !!e.head, hurt: 1, feet: 0 }); sndPlay('bitten', 0.6); return true; }
        if (e.k === 'back') { if (e.seat === undefined || e.seat === me) { S.raise = 0; S.feet = 1; S.from = null; sndPlay('gear', 0.8); } return true; }
        if (e.k === 'point') { if (e.side !== r.side) sndPlay('refuse', 0.35); return true; }
        if (e.k === 'last') { S.say = { text: 'Match point', sub: RA_NAME[e.side] + ' needs one more', hot: e.side !== r.side, t: 0, life: 2.4 }; sndPlay('horn', 0.5); return true; }
        if (e.k === 'sudden') { S.say = { text: 'The next kill wins', hot: true, t: 0, life: 3 }; sndPlay('horn', 0.8); return true; }
        if (e.k === 'left') { S.say = { text: raName(m.players[e.seat]) + ' has left', t: 0, life: 2 }; return true; }
        if (e.k === 'count') { sndPlay('shuffle', 0.4); return true; } if (e.k === 'go' || e.k === 'begun') { S.feed = []; S.from = null; S.feet = 1; S.say = { text: 'You are ' + RA_NAME[r.side].toLowerCase(), sub: 'First to ' + m.to, t: 0, life: 2.4 }; sndPlay('begin', 1); return true; } if (e.k === 'end') { rgFinish(); return true; }
        return false;
    }
    // Everybody but you: those who stand and those who have just fallen. ready: whether bodies and place are made. Answers what draws them.
    function raDraw(S, cam, puffs) {
        const r = S.run, G = S.G, m = r.match; if (!m || !G.hall || G.at !== 'yard' || !G.body || !G.body.ready || !G.squad || !G.squad.ready) return null; rblEase(G);
        // Fallen: you see it from the ground, turned to who it was.
        const dead = r.state === 'dead', dt = S.spent || 0.016; S.feet = (S.feet === undefined ? 1 : S.feet) + ((dead ? 0 : 1) - (S.feet === undefined ? 1 : S.feet)) * Math.min(1, 7 * dt); const down = 1 - S.feet;
        if (down > 0.01) { cam.eye[2] += (0.36 - cam.eye[2]) * down; cam.roll = (cam.roll || 0) + 0.55 * down; if (cam.gun) cam.gun.o[2] -= 0.6 * down; const q = m.players[S.by]; if (dead && q && q !== r && q.state === 'up') { const a = Math.atan2(q.x - r.x, q.y - r.y), t = Math.atan2(Math.sin(a - r.yaw), Math.cos(a - r.yaw)); S.look = (S.look || 0) + (t - (S.look || 0)) * Math.min(1, 5 * dt); cam.yaw += S.look * down; } } else S.look = 0;
        const all = m.players.filter(p => p && p !== r && (p.state === 'up' || p.state === 'dead')).map(p => Object.assign(rhFigure(r, p), { mate: raLook(p), down: 0, dead: p.state === 'dead' ? 1 : 0 })), me = G.hall.day && !G.low && r.state === 'up' ? Object.assign(rhFigure(r, r), { mate: raLook(r), down: 0, dead: 0, ghost: true }) : null, seen = rblCrowd(G, r.w, me ? all.concat(me) : all, cam.eye, cam.yaw, cam.focal, S.W, S.H, dt);
        if (me) cam.unseen = (me.held || []).filter(h => h.gun);    // your own shadow
        rxPaint(S, G, cam, puffs); rlPaint(S, G, cam, puffs); rlHear(S); cam.things = (cam.things || []).concat(rsThings(all, cam.eye, G.body.ease)); S.mates = m.players.filter(p => p && p !== r && p.side === r.side && p.state === 'up').map(p => p.figure).filter(Boolean); S.shows = S.eyes = rsView(cam, S.W, S.H);
        // One who has just come back cannot be hurt: a shimmer round him.
        all.forEach((q, i) => { const p = m.players.find(o => o && o.figure === q); if (p && p.safe > 0) for (let k = 0; k < 5; k++) { const a = r.t * 3 + k * 1.257, c = p.side === 'red' ? [0.9, 0.2, 0.15] : [0.15, 0.4, 1]; puffs.push([p.x + 0.42 * Math.cos(a), p.y + 0.42 * Math.sin(a), p.z + 0.3 + 0.32 * k, 0.05, ...c.map(v => v * 0.7), 0, 0, 0, 0, 0]); } });
        return (cw, ch, port, twice) => rblDraw(G, seen.length, cw, ch, port, twice);
    }
    // Which soldier: his side's colours, his seat's mask (range-squad.js, RS_LOOK).
    const raLook = p => (typeof rsSide === 'function' ? rsSide(p.side, p.seat) : p.side === 'red' ? 1 : 0);
    // The score above, who shot whom on the right, your health below; when you are down, by whom and what you come back with.
    function raPrint({ c, u, e, W, H, X, Y, T, top, put, wide, cap }) {
        const S = rgS, r = S.run, m = r.match; if (!m) return; const plate = (x, y, w, h, ink) => { c.fillStyle = ink; c.fillRect(x, y, w, h); }, P = { c, u, W, H, X, e, T, put, wide, plate, cap }, dead = r.state === 'dead', net = m.net && typeof rnState === 'function' ? rnState() : null;
        rhRed(c, W, H, dead ? 0.75 : Math.max(S.hurt * 0.75, r.hp < 35 ? 0.35 + 0.2 * Math.sin(r.t * 7) : 0));
        // Where the shot came from: an arc round the middle.
        if (S.from && !dead) { const t = r.t - S.from.at; if (t > 1.3 || t < 0) S.from = null; else { const a = Math.atan2(S.from.p[0] - r.x, S.from.p[1] - r.y) - r.yaw - Math.PI / 2, R = Math.min(W, H) * 0.19; c.globalAlpha = Math.min(1, (1.3 - t) * 2); c.strokeStyle = T.hot; c.lineWidth = 6 * u; c.lineCap = 'round'; c.beginPath(); c.arc(X, Y, R, a - 0.24, a + 0.24); c.stroke(); c.lineCap = 'butt'; c.globalAlpha = 1; } }
        const w = 54 * u, h = 31 * u, y = top - 33 * u; [['red', X - 36 * u - w], ['blue', X + 36 * u]].forEach(([s, x]) => { plate(x, y, w, h, RA_INK[s]); put(String(m.score[s]), x + w / 2, y + 23.5 * u, 24); if (s === r.side) plate(x, y + h + 3 * u, w, 3 * u, '#FFFFFF'); });
        put(m.sudden ? 'NEXT KILL' : raClock(Math.max(0, m.left)), X, y + 17 * u, m.sudden ? 13 : 20, m.sudden || m.left < 30 ? T.hot : null); put('to ' + m.to, X, y + 31 * u, 12, null, null, 0.7);
        // Who shot whom, the last five seconds.
        const right = W - e; let line = top + (W > 640 * u ? 12 : 42) * u; (S.feed || []).filter(q => r.t - q.at < 5).slice(-4).forEach(q => { const a = m.players[q.by], b = m.players[q.who], bits = [[raName(b), b && RA_INK[b.side]], [' ' + (q.head ? '◎ ' : '') + ((RG_GUNS[q.gun] || {}).name || (q.gun === 'knife' ? 'Knife' : q.gun === 'fall' ? 'Fall' : q.gun === 'car' || q.gun === 'barrel' ? 'Blast' : 'Grenade')) + ' ', null]].concat(a && a !== b ? [[raName(a), RA_INK[a.side]]] : []); let x = right; const al = Math.min(1, (5 - (r.t - q.at)) * 2); bits.forEach(([t, ink]) => { put(t, x, line, 14, ink, 'right', ink ? al : 0.8 * al); x -= wide(t, 14); }); line += 19 * u; });
        S.mapBox = null; if (!dead || W > 900 * u) rdPrint(P, r, m); rlPrint(S, r, m, P); if (S.mates && S.mates.length && !S.keys.list) rsSigns(c, S.mates, S.shows, r.ads, r.t);
        if (net && net.line !== 'open') { put('Reconnecting …', X, H * 0.42, 22, T.hot); put('Your seat is kept for 3 minutes', X, H * 0.42 + 20 * u, 14, null, null, 0.85); }
        if (dead) { const q = m.players[S.by]; if (!S.keys.list) { put(q && q !== r ? raName(q) + ' got you' : 'That was your own', X, H * 0.3, 32, q && q !== r ? RA_INK[q.side] : T.hot); put('Back in ' + Math.max(1, Math.ceil(r.back || 0)), X, H * 0.3 + 28 * u, 18); } raPicks(r, P); }
        else if (m.calm > 0) { put('Starts in ' + Math.ceil(m.calm), X, H * 0.3, 32); put(RA_NAME[r.side] + ', first to ' + m.to, X, H * 0.3 + 26 * u, 16, RA_INK[r.side]); raPicks(r, P); rhHealth(r, P); }
        else { rhHealth(r, P); if (r.safe > 0) put('Protected until you shoot', X, H * 0.7, 15, RA_INK[r.side]); }
        if (S.keys.list) raList(r, m, P, net);
    }
    // What you come back with: three guns on 1 to 3, the sidearm on 4.
    function raPicks(r, P) {
        const { u, W, H, X, put, plate } = P, n = RA_GUNS.length, w = Math.min(176 * u, (W - 32 * u) / n - 8 * u), h = (w > 130 * u ? 92 : 40) * u, y = H - h - 58 * u, x0 = X - (n * (w + 8 * u) - 8 * u) / 2, now = r.pick || 'smg', side = 'Sidearm: ' + RG_GUNS[r.hip || 'pistol'].name; if (r.hip && r.hip !== rgS.set.hip) { rgS.set.hip = r.hip; rgSave(); } put(side, X + 12 * u, H - 30 * u, 16); P.cap('4', X - P.wide(side, 16) / 2 - 18 * u, H - 30 * u, 13); put(r.state === 'dead' ? 'Come back with' : 'Start with', X, y - 12 * u, 14, null, null, 0.85);
        RA_GUNS.forEach((g, i) => { const x = x0 + i * (w + 8 * u), on = g === now; plate(x, y, w, h, 'rgba(8,6,12,.82)'); if (on) { P.c.globalAlpha = 0.62; plate(x, y, w, h, RA_INK[r.side]); P.c.globalAlpha = 1; plate(x, y + h, w, 3 * u, '#FFFFFF'); } else plate(x, y, 3 * u, h, RA_INK[r.side]); put(String(i + 1), x + 13 * u, y + 23 * u, 14, null, 'left', 0.75); put(RG_GUNS[g].name, x + 27 * u, y + 23.5 * u, 17, null, 'left'); if (h > 60 * u) { const v = rgStats(RG_GUNS[g]); RG_STATS.forEach((t, k) => { const Y = y + (38 + 13 * k) * u, L = 58 * u; put(t, x + 13 * u, Y + 6 * u, 11, null, 'left', 0.8); plate(x + 13 * u + L, Y, w - L - 26 * u, 4 * u, 'rgba(255,255,255,.22)'); plate(x + 13 * u + L, Y, (w - L - 26 * u) * v[k] / 10, 4 * u, '#FFFFFF'); }); } });
    }
    // Everybody, while V is held.
    function raList(r, m, P, net) {
        const { u, W, H, X, put, wide, plate } = P, fit = (t, px, most) => { if (wide(t, px) <= most) return t; const l = [...t]; while (l.length > 1 && wide(l.join('') + '…', px) > most) l.pop(); return l.join('').trim() + '…'; }, side = W > 560 * u, w = side ? Math.min(300 * u, W / 2 - 16 * u) : W - 28 * u, row = 32 * u, h = row * 5 + 8 * u; ['red', 'blue'].forEach((s, i) => {
            const x = side ? (i ? X + 5 * u : X - 5 * u - w) : X - w / 2, y = H * 0.2 + (side ? 0 : i * (h + 8 * u)); plate(x, y, w, h, 'rgba(8,6,12,.82)'); plate(x, y, w, 3 * u, RA_INK[s]); put(RA_NAME[s], x + 13 * u, y + 23 * u, 17, RA_INK[s], 'left'); put(String(m.score[s]), x + 62 * u, y + 23 * u, 17, null, 'left'); ['Kills', 'Heads', 'Deaths'].forEach((t, k) => put(t, x + w - (118 - 52 * k) * u, y + 22 * u, 12, null, 'right', 0.7));
            raOf(m, s).sort((a, b) => b.tally.kills - a.tally.kills || a.tally.deaths - b.tally.deaths).slice(0, 4).forEach((p, k) => { const Y = y + row * (k + 1) + 21 * u; put(fit(raName(p), 16, w - 160 * u), x + 13 * u, Y, 16, p === r ? '#FFE27A' : null, 'left', p.state === 'dead' || p.away ? 0.55 : 1); [p.tally.kills, p.tally.heads, p.tally.deaths].forEach((t, j) => put(String(t), x + w - (118 - 52 * j) * u, Y, 16, null, 'right')); });
        }); if (net && side) put(net.ping + ' ms', X, H * 0.2 + h + 18 * u, 12, null, null, 0.6);
    }
    function raResult(r) {
        const m = r.match, me = r.side, won = m.win === me, t = r.tally; return { any: true, medal: 0, value: rgBest('teams') + (won ? 1 : 0), title: m.win ? (won ? 'Victory' : 'Defeat') : 'No result', big: m.score.red + ' : ' + m.score.blue, sub: !m.win ? 'Too short to count' : won ? (rgBest('teams') + 1).toLocaleString('en-US') + (rgBest('teams') ? ' wins' : ' win') : RA_NAME[raOther(me)] + ' wins', lines: [['Kills', String(t.kills)], ['Deaths', String(t.deaths)], ['By the head', String(t.heads)]] };
    }
    // For XP and badges: fair: it counted (people on both sides, two minutes of it); under: won with fewer than they were.
    function raAward(r, B) { const m = r.match, won = m.win === r.side, a = { won, fair: !!m.win, kills: r.tally.kills, under: won && raOf(m, r.side).length < raOf(m, raOther(r.side)).length }; if (a.under) B.under = 1; return a; }
    if (RG_MORE.teams) Object.assign(RG_MORE.teams, { name: 'Team Deathmatch', tag: 'Teams', kind: 'teams', unit: 'wins', with: 'online, 1 to 4 a side', about: 'Red against blue. The first side to its kills wins, or whoever leads after eight minutes. The fallen leave ammunition; planes drop more.', say: 'Stay in cover. You choose your gun each time you come back.', par: RG_PAR.teams, lobby: true, leave: 'Leave the game', again: 'To the teams', event: raEvent, draw: raDraw, print: raPrint, result: raResult, award: raAward });

    // ── The lobby's part ──────────────────────────────────────────────
    // T: your table, or none. h: the lobby's own pieces (range-lobby.js).
    function rySides(st, T, { btn, sub, row, list, note }) {
        if (T) {
            // Eight seats, the first four red; one without a name is free.
            const of = s => T.seats.map((q, i) => [q, i]).filter(([q]) => q && q.side === s), n = s => of(s).filter(([q]) => q.name).length, a = n('red'), b = n('blue'), host = T.you === T.host, big = Math.max(a, b), ready = a > 0 && b > 0;
            const half = s => '<section class="is-' + s + '"><b>' + RA_NAME[s] + '</b><ul>' + of(s).filter(([q]) => q.name).map(([q, i]) => '<li' + (i === T.you ? ' class="is-you"' : '') + '>' + ryEsc(q.name) + (q.state === 'away' ? ' <small>away</small>' : i === T.host ? ' <small>host</small>' : '') + '</li>').join('') + (n(s) < 4 && !(T.seats[T.you] && T.seats[T.you].side === s) ? '<li><button type="button" class="rg-seat" data-act="ry:sit:' + s + ':' + of(s).findIndex(([q]) => !q.name) + '">Sit here</button></li>' : '') + '</ul></section>';
            return note + '<div class="rg-sides">' + half('red') + half('blue') + '</div>' + (T.live ? (st.on ? '' : sub('You come in with the next return.')) : sub(!ready ? 'Each side needs a player.' : a + ' v ' + b + ', first to ' + RV_TO[big] + (host ? '.' : '. ' + ryEsc((T.seats[T.host] || {}).name || 'The host') + ' starts it.'))) +
                '<div class="rg-foot">' + btn('ry:leave', 'Leave') + (T.live ? (st.on ? btn('ry:play', 'Back in', 1) : '') : host && ready ? btn('ry:begin', 'Start', 1) : '') + '</div>';
        }
        const open = (st.tables || []).filter(t => t.kind === 'teams' && (t.red.length < 4 || t.blue.length < 4)); return note + (open.length ? list(open.map(t => row(ryEsc(t.host), t.red.length + ' v ' + t.blue.length + (t.live ? ', playing' + (t.score ? ' ' + t.score.red + ' : ' + t.score.blue : '') : ', waiting to start'), btn('ry:join:' + t.id, 'Join', 1))).join('')) : sub('No open games. Open one, and tell your colleagues.')) + rgHips(RG_MORE.teams) + '<div class="rg-foot"><span></span>' + btn('ry:host', 'Open a game', !open.length) + '</div>';
    }
