    // ═══════════════════════════════════════════════════════════════════
    // LUDO — online tables and the game menu
    // ═══════════════════════════════════════════════════════════════════
    // Over Pool's connection (poolNet) to mp-server/ludo.js. The server rolls the dice and keeps one
    // ordered log per game; every tab, the player's own included, moves only by playing that log
    // through ludo-core's rules. An entry that is not legal where it lands is skipped by all alike.

    const ludoNet = {
        tables: null,            // open tables: [{ id, host, size, names, rules }]; null: not told yet
        table: null,             // ours, waiting or playing: { id, n, live, size, host, you, seats, rules }
        log: [], at: 0,          // this game's entries { s, m }, and how many are played here
        sent: -1, wait: 0,       // the log length our last input was for; ms with nothing to play
        said: {}, note: '', rev: 0,
        ff: false,               // catching up: no sound, no particles
    };
    const ludoMe = () => (ludoRoom ? ludoActive[ludoRoom.you] : LUDO_HUMAN_CI);
    const ludoMine = ci => (ludoRoom ? ci === ludoMe() : !ludoIsCPUSeat(ci));
    const ludoNetUp = () => typeof poolNet === 'object' && poolNet.state === 'open';
    const ludoNetRaw = (a, m) => { if (ludoNetUp()) poolNetRaw(Object.assign({ t: 'ludo', a }, m)); };
    // Filed once per browser, a reload's replay included.
    const ludoNetOnce = () => typeof poolNetMarkAwarded !== 'function' || poolNetMarkAwarded('ludo-' + ludoRoom.id, ludoRoom.n);

    function ludoNetInit() {
        if (typeof poolNet !== 'object') return;
        poolNet.on.ludo = ludoNetOn;
        if (ludoNetUp()) ludoNetRaw('sync');
        else if (userPreferences.poolNetAuto && userPreferences.poolNetServer && poolNet.state === 'off' && !poolNet.wanted) poolNetConnect(userPreferences.poolNetServer);
    }

    function ludoNetOn(m) {
        const N = ludoNet, T = N.table;
        N.rev++;
        switch (m.a) {
        case 'tables': {
            N.tables = m.list || [];
            if (T && m.you !== T.id) ludoNetClosed('gone');
            const btn = document.getElementById('ludo-mode-btn');
            if (btn && btn.classList) btn.classList.toggle('has-table', !N.table && N.tables.length > 0);
            break;
        }
        case 'table': {
            const fresh = m.live && !(ludoRoom && !ludoRoom.closed && ludoRoom.id === m.id && ludoRoom.n === m.n);
            N.table = m; N.sent = -1; N.note = '';
            if (!m.live) break;
            poolNet.hold = true;
            ludoRoom = m; N.log = m.log || [];
            if (fresh) ludoNetBegin(); else updateLudoScoreboard();
            break;
        }
        case 'seats':
            if (T) { T.seats = m.seats; T.host = m.host; updateLudoScoreboard(); }
            break;
        case 'log':
            if (T && m.i === N.log.length) N.log.push({ s: m.s, m: m.m });
            break;
        case 'say':
            if (T && T.live) N.said[ludoActive[m.s]] = { text: m.text, at: Date.now() };
            break;
        case 'closed': ludoNetClosed(m.reason); break;
        case 'note': N.note = m.msg || ''; break;
        }
        ludoMenuSync();
    }

    function ludoNetBegin() {
        const N = ludoNet;
        ludoMode = 'net';
        ludoActive = LUDO_MODE_COLORS['pvp' + ludoRoom.size].slice();
        ludoClearBoard();
        N.at = 0; N.wait = 0; N.said = {};
        ludoStarted = true;
        ludoMenuOpen(false);
        ludoBeginTurn();
        if (!N.log.length) ludoSay(ludoMine(ludoCurrentCi()) ? 'You start' : ludoName(ludoCurrentCi()) + ' starts', 'info', 1400);
    }

    // The table is over: everyone else left (a live game is ours), or the server lost it.
    function ludoNetClosed(reason) {
        const N = ludoNet, live = ludoRoom && ludoStarted && ludoPhase !== 'over';
        N.table = null; N.said = {};
        if (typeof poolNet === 'object') poolNet.hold = false;
        if (!ludoRoom) return;
        ludoRoom.closed = true;
        if (!live) return;
        if (reason === 'left') {
            const me = ludoMe();
            if (ludoPlacements.indexOf(me) < 0) ludoPlacements.push(me);     // behind anyone already home
            const first = ludoPlacements[0] === me;
            ludoClearPending(); ludoHop = null; ludoDiceSpin = 0; ludoPopover = null;
            ludoPhase = 'over'; ludoOverAt = Date.now();
            endLudoGame();
            updateLudoScoreboard();
            ludoSay('Everyone else left' + (first ? ' — you win' : ''), first ? 'good' : 'info', 2200);
        } else {
            resetLudoGame();
            ludoSay('The online game ended', 'info', 2200);
        }
    }

    // Leaving a live game loses it, unless your pieces are all home: then your place stands.
    function ludoNetLeave() {
        const live = ludoRoom && !ludoRoom.closed && ludoPhase !== 'over';
        if (live && ludoPlacements.indexOf(ludoMe()) >= 0) endLudoGame();
        ludoNetRaw('leave');
        if (live && !ludoAwarded && ludoNetOnce()) {
            const rec = ludoLoadNetRecord();
            rec.losses++;
            try { localStorage.setItem('ludoNetRecord', JSON.stringify(rec)); } catch (err) { /* quota */ }
        }
        ludoNet.table = null;
        if (typeof poolNet === 'object') poolNet.hold = false;
        if (ludoRoom) { ludoRoom.closed = true; resetLudoGame(); }
    }
    function ludoNetAgain() {
        if (ludoPhase !== 'over') return;
        if (ludoRoom.you === ludoRoom.host) ludoNetRaw('again');
    }
    const ludoNetAgainText = () => (!ludoRoom || ludoRoom.closed ? '' : ludoRoom.you === ludoRoom.host ? 'Tap for a rematch' : 'Waiting for ' + ludoRoom.seats[ludoRoom.host].name);

    // An input for the game as it stands here; one per state, and only once the log is played out.
    function ludoNetSend(a, m) {
        const N = ludoNet;
        if (N.at < N.log.length || N.sent === N.log.length) return;
        N.sent = N.log.length;
        ludoNetRaw(a, Object.assign({ n: ludoRoom.n, have: N.log.length }, m));
    }

    // One entry, once the board is still.
    function ludoNetPlay(e) {
        const m = e.m || {};
        if (ludoActive[e.s] !== ludoCurrentCi()) return;
        if (ludoPhase === 'awaitRoll') { if (m.k !== 'm') ludoDoRoll(m.v); return; }
        const pick = m.k === 'm' ? ludoLegal.filter(x => x.token.i === m.i && x.value === m.v)[0]
            : m.k === 'a' ? ludoAIChooseMove(ludoCurrentCi(), ludoLegal, 'normal') : null;
        if (pick) ludoPlayMove(pick);
    }
    function ludoNetTick(dt) {
        const N = ludoNet, R = ludoRoom;
        if (R.closed || !ludoStarted) return;
        // An only move plays itself (ludoAwaitMove), so nothing in the log is waiting on it.
        if (ludoPhase !== 'awaitRoll' && !(ludoPhase === 'awaitMove' && ludoLegal.length > 1)) return;
        if (N.at < N.log.length) { N.wait = 0; ludoTurnLeft = LUDO_TURN_CLOCK; ludoNetPlay(N.log[N.at++]); return; }
        if (N.ff) return;
        N.wait += dt;
        const mine = ludoTurn === R.you, seat = R.seats[ludoTurn];
        if (N.wait < (mine ? LUDO_TURN_CLOCK * 1000 : seat && seat.state === 'here' ? LUDO_TURN_CLOCK * 1000 + 4000 : seat && seat.state === 'away' ? 8000 : 950)) return;
        N.wait -= 1200;                                    // asked again until the log moves
        N.sent = -1;
        if (!mine) { ludoNetSend('auto', { s: ludoTurn }); N.sent = -1; }
        else if (ludoPhase === 'awaitRoll') ludoNetSend('roll');
        else { const m = ludoAIChooseMove(ludoCurrentCi(), ludoLegal, 'normal'); if (m) ludoNetSend('move', { i: m.token.i, v: m.value }); }
    }
    // Back from a reload, a hidden tab or another panel: play the backlog at once.
    function ludoNetCatchUp() {
        const N = ludoNet;
        if (N.log.length - N.at < 5) return;
        N.ff = true;
        try { for (let i = 0; i < 200000 && N.at < N.log.length && ludoPhase !== 'over' && ludoStarted; i++) ludoUpdate(80); } finally { N.ff = false; }
        ludoBanner = null;
        updateLudoScoreboard();
    }
    // Told to the server once per game, so the host can deal the next.
    function ludoNetVerdict() { if (ludoRoom && !ludoRoom.closed) ludoNetRaw('over', { n: ludoRoom.n, win: ludoActive.indexOf(ludoStandings()[0]) }); }

    // ── Menu ───────────────────────────────────────────────────────────
    // A sheet over the board: who you play, how many, and the online tables.
    const ludoMenu = { open: false, tab: 'cpu', n: 2, host: 4, rev: '', html: '' };
    const LUDO_REACTIONS = ['👍', '😂', '😮', '😤', '🔥', 'GG'];
    const ludoEsc = s => String(s === undefined ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

    function ludoMenuOpen(on) {
        const M = ludoMenu, live = ludoRoom && !ludoRoom.closed;
        if (on && !M.open) { M.tab = live || ludoNet.table ? 'net' : ludoMode.slice(0, 3); M.n = ludoMode === 'net' ? 2 : ludoActive.length; }
        M.open = !!on; M.rev = '';
        ludoMenuSync();
    }
    // Redrawn only when something it shows changed, never under a half-typed address.
    function ludoMenuSync() {
        const M = ludoMenu, box = document.getElementById('ludo-sheet'), react = document.getElementById('ludo-react');
        if (react) react.style.display = ludoRoom && !ludoRoom.closed ? '' : 'none';
        if (!box) return;
        box.style.display = M.open ? '' : 'none';
        if (ludoCanvasEl && ludoCanvasEl.style) ludoCanvasEl.style.visibility = M.open ? 'hidden' : '';     // see-through themes
        if (!M.open) return;
        if (M.tab === 'net' && !ludoNet.table && typeof poolNetFind === 'function' && (poolNet.state === 'off' || poolNet.state === 'down')) poolNetFind();
        const rev = [ludoNet.rev, typeof poolNet === 'object' ? poolNet.rev : 0, M.tab, M.n, M.host, ludoPhase === 'over', ludoPlacements.length].join();
        if (rev === M.rev) return;
        const at = document.activeElement, had = at && box.contains && box.contains(at) ? at : null;
        if (had && had.tagName === 'INPUT') return;
        M.rev = rev;
        const html = ludoMenuHTML(), key = had && had.getAttribute('data-l');
        if (html === M.html) return;
        box.innerHTML = M.html = html;
        if (key) { const el = [...box.querySelectorAll('[data-l]')].find(b => b.getAttribute('data-l') === key); if (el) el.focus(); }
    }

    function ludoRulesText(r) {
        const out = [!r.blocks && 'no blocks', r.blocks && !r.blockPassing && 'hop over blocks', !r.threeSixes && 'three 6s allowed', !r.exactHome && 'no exact roll home', r.freeRelease && 'leave base on any roll'].filter(Boolean);
        return out.length ? out.join(', ') : 'standard rules';
    }
    function ludoMenuHTML() {
        const M = ludoMenu, T = ludoNet.table;
        const btn = (act, label, cls) => '<button type="button" class="snake-btn' + (cls ? ' ' + cls : '') + '" data-l="' + ludoEsc(act) + '">' + label + '</button>';
        const seg = (label, act, cur, opts) => '<div class="ludo-row is-line">' + (act === 'tab' ? '' : '<span class="ludo-label">' + label + '</span>') + '<div class="ludo-seg" role="radiogroup" aria-label="' + label + '">' + opts.map(o =>
            '<button type="button" role="radio" aria-checked="' + (o[0] === cur) + '" data-l="' + act + ':' + o[0] + '">' + o[1] + '</button>').join('') + '</div></div>';
        const sub = t => '<p class="ludo-sub">' + t + '</p>';
        const seats = [[2, '2'], [3, '3'], [4, '4']];
        let h = '<div class="ludo-sheet-head"><b>Ludo</b><button type="button" class="ludo-x" data-l="close" aria-label="Close">✕</button></div>' +
            (T ? '' : seg('Play', 'tab', M.tab, [['cpu', 'Vs CPU'], ['pvp', 'One screen'], ['net', 'Online']]));
        if (T || M.tab === 'net') return h + ludoNetHTML(btn, seg, sub, seats);
        h += seg('Players', 'n', M.n, seats);
        if (M.tab === 'cpu') h += seg('CPU', 'tier', (userPreferences.ludoDifficulty || 'adaptive'), [['adaptive', 'Auto'], ['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]);
        return h + sub(M.tab === 'cpu' ? 'You are Blue. Wins count on the board of the level you beat.' : 'Pass the mouse: each colour plays from this screen.') + btn('go', 'Start game', 'is-primary');
    }
    function ludoNetHTML(btn, seg, sub, seats) {
        const M = ludoMenu, N = ludoNet, T = N.table, P = typeof poolNet === 'object' ? poolNet : { state: 'off' };
        const note = N.note ? '<p class="ludo-sub is-hot" role="status">' + ludoEsc(N.note) + '</p>' : '';
        const who = T && T.seats.map((s, i) => '<li><i style="background:' + LUDO_COLORS[LUDO_MODE_COLORS['pvp' + T.size][i]].hex + '"></i>' + ludoEsc(s.name) + (i === T.you ? ' <small>you</small>' : i === T.host ? ' <small>host</small>' : '') +
            (s.state === 'away' ? ' <small>reconnecting</small>' : s.state === 'cpu' && s.name !== 'CPU' ? ' <small>left, CPU plays</small>' : '') + '</li>').join('');
        if (T && T.live) return '<ul class="ludo-seats">' + who + '</ul>' + sub(ludoPhase === 'over' || ludoPlacements.indexOf(ludoMe()) >= 0 ? 'You have finished this game, so your result is safe.' : 'If you leave, you lose this game and the CPU plays your pieces.') + btn('leave', 'Leave game', 'is-hot');
        if (T) {
            const free = T.size - T.seats.length, host = T.you === T.host;
            return '<ul class="ludo-seats">' + who + '<li class="is-free">' + free + ' seat' + (free > 1 ? 's' : '') + ' open</li></ul>' +
                sub('Starts when the table is full. Colours are drawn at random; ' + ludoRulesText(T.rules) + '.') +
                (host && T.seats.length > 1 ? btn('begin', 'Start now, CPUs fill in', 'is-primary') : '') + btn('leave', 'Leave table');
        }
        if (P.state !== 'open') {
            const busy = P.state === 'connecting' || (P.state === 'down' && P.wanted);
            const found = busy || typeof poolNetFind !== 'function' ? '' : '<ul class="ludo-tables">' + (P.servers || []).map(s => '<li><span><b>' + ludoEsc(s.name) + '</b><small>' + poolNetServerText(s) + '</small></span>' +
                (s.state === 'down' ? '<a class="snake-btn" data-l="trust" href="https://' + ludoEsc(s.addr) + '/" target="_blank" rel="noopener">Open</a>' : s.state === 'up' ? btn('srv:' + s.addr, 'Join', 'is-primary') : '') + '</li>').join('') +
                '<li><span><small role="status">' + poolNetFindText(P) + '</small></span>' + btn('find', 'Refresh') + '</li></ul>';
            return '<div class="ludo-row is-line"><input type="text" id="ludo-server" aria-label="Server address" autocomplete="off" spellcheck="false" placeholder="Server address" value="' + ludoEsc(userPreferences.poolNetServer || '') + '">' + (busy ? btn('off', 'Cancel') : btn('connect', 'Connect', 'is-primary')) + '</div>' +
                (P.err ? '<p class="ludo-sub is-hot" role="status">' + ludoEsc(P.err).replace(/https:\/\/[^\s&<]+/, u => '<a href="' + u + '" target="_blank" rel="noopener">' + u + '</a>') + '</p>' : busy ? sub('Connecting…') : (P.servers || []).length ? '' : sub('Play colleagues on the office network. It is the same server as online Pool.')) + found;
        }
        if (!N.tables) return sub('Looking for tables. If nothing appears, the server needs the latest version.') + btn('off', 'Disconnect');
        return note + (N.tables.length ? '<ul class="ludo-tables">' + N.tables.map(t => '<li><span><b>' + ludoEsc(t.host) + '</b><small>' + t.names.length + ' of ' + t.size + ' seated, ' + ludoRulesText(t.rules) + '</small></span>' + btn('join:' + t.id, 'Join', 'is-primary') + '</li>').join('') + '</ul>'
            : sub('No open tables. ' + (P.lobby.length ? P.lobby.length + ' colleague' + (P.lobby.length > 1 ? 's' : '') + ' online.' : 'Nobody else is online yet.'))) +
            seg('Seats', 'host', M.host, seats) + btn('open', 'Open a table', N.tables.length ? '' : 'is-primary') + btn('off', 'Disconnect');
    }

    function ludoMenuAct(act) {
        const M = ludoMenu, i = act.indexOf(':'), a = i < 0 ? act : act.slice(0, i), v = i < 0 ? '' : act.slice(i + 1);
        const save = () => { if (typeof savePreferences === 'function') savePreferences(); };
        switch (a) {
        case 'close': ludoMenuOpen(false); return;
        case 'tab': M.tab = v; break;
        case 'n': M.n = +v; break;
        case 'host': M.host = +v; break;
        case 'tier': userPreferences.ludoDifficulty = v; M.rev = ''; save(); break;
        case 'go':
            userPreferences.ludoLastMode = M.tab + M.n; save();
            ludoRoom = null;
            ludoSetMode(M.tab + M.n);
            resetLudoGame();
            startLudoGame();
            return;
        case 'connect': {
            const el = document.getElementById('ludo-server');
            userPreferences.poolNetServer = String((el && el.value) || '').trim(); userPreferences.poolNetAuto = true; save();
            if (el) el.blur();
            poolNetConnect(userPreferences.poolNetServer);
            break;
        }
        case 'srv': userPreferences.poolNetServer = v; userPreferences.poolNetAuto = true; save(); poolNetConnect(v); break;
        case 'find': poolNetFind(true); break;
        case 'trust': poolNetTrust(); return;
        case 'off': userPreferences.poolNetAuto = false; save(); ludoNet.tables = null; poolNetDisconnect(); break;
        case 'open': ludoNetRaw('host', { size: M.host, rules: ludoRules() }); break;
        case 'join': ludoNetRaw('join', { id: v }); break;
        case 'begin': ludoNetRaw('begin'); break;
        case 'leave': ludoNetLeave(); M.tab = 'net'; M.rev = ''; break;
        case 'say': ludoNetRaw('say', { text: v }); return;
        }
        ludoMenuSync();
    }
    // One listener on the panel, bound once: the sheet's buttons and the reactions.
    function ludoMenuBind() {
        const root = document.getElementById('ludo-root'), react = document.getElementById('ludo-react');
        if (!root || !root.addEventListener || root.ludoBound) return;
        root.ludoBound = true;
        if (react) react.innerHTML = LUDO_REACTIONS.map(t => '<button type="button" data-l="say:' + t + '" aria-label="Send ' + t + '">' + t + '</button>').join('');
        root.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-l]'); if (b) ludoMenuAct(b.getAttribute('data-l')); });
        root.addEventListener('keydown', e => {
            if (!ludoMenu.open) return;
            if (e.key === 'Enter' && e.target.id === 'ludo-server') ludoMenuAct('connect');
            else if (e.key === 'Escape') ludoMenuOpen(false);
            e.stopPropagation();                           // the panel's shortcuts stay out of the menu
        });
    }
