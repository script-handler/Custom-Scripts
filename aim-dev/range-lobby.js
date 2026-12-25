    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE SQUAD'S LOBBY (the part of the menu under "Squad"; what it says comes from range-net.js, the connection is Pool's)
    // ═══════════════════════════════════════════════════════════════════
    //   ryHTML, ryAct    what it shows, what its buttons do
    //   ryGo             Space or Enter: the one thing to do next
    //   ryOn             range-net.js tells: 'change', 'begin'
    const ryS = { size: 4 }, ryEsc = s => String(s === undefined ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), rySave = () => { if (typeof savePreferences === 'function') savePreferences(); };
    // Picked in the menu: say so to the server, or look for one.
    function ryEnter() { if (typeof rnInit === 'function') rnInit(); const N = typeof poolNet === 'object' ? poolNet : null; if (N && typeof poolNetFind === 'function' && (N.state === 'off' || N.state === 'down') && !N.wanted) poolNetFind(); }
    function ryHTML() {
        const st = typeof rnState === 'function' ? rnState() : { line: 'off', servers: [], tables: [], table: null }, N = typeof poolNet === 'object' ? poolNet : { state: 'off', servers: [] }, T = st.table;
        const btn = (act, t, go) => '<button type="button" class="rg-b is-small' + (go ? ' is-go' : '') + '" data-act="' + ryEsc(act) + '">' + t + '</button>', sub = (t, hot) => '<p class="rg-note' + (hot ? ' is-hot' : '') + '" role="status">' + t + '</p>', row = (a, b, c) => '<li><span><b>' + a + '</b><small>' + b + '</small></span>' + c + '</li>', list = h => '<ul class="rg-list">' + h + '</ul>';
        const note = st.note ? sub(ryEsc(st.note), 1) : '', C = rgCard(rgS.pick), teams = C.kind === 'teams', h = { btn, sub, row, list, note };
        // At a table of the other kind: say so, and nothing else to do here.
        if (T && (T.kind === 'teams') !== teams) return note + sub('You sit in ' + (teams ? 'a squad' : 'a game of teams') + '.') + '<div class="rg-foot">' + btn('ry:leave', 'Leave it') + '</div>';
        if (T && teams) return rySides(st, T, h);
        if (T) {
            const free = T.size - T.seats.length, seats = T.seats.map((s, i) => '<li><i style="background:' + RH_SEAT[i] + '"></i><span><b>' + ryEsc(s.name) + '</b></span><small>' + (i === T.you ? 'you' : s.state === 'away' ? 'reconnecting' : i === T.host ? 'host' : '') + '</small></li>').join('') + (free > 0 ? '<li class="is-free"><i></i><span>' + (free > 1 ? free + ' seats' : 'A seat') + ' free</span></li>' : '');
            // Out by the lift before the others: nothing to go back to until they are done.
            if (T.live) return note + list(seats) + (st.on ? '' : sub('The others are still out there. You are in again when they start over.')) + '<div class="rg-foot">' + btn('ry:leave', 'Leave') + (st.on ? btn('ry:play', 'Back in', 1) : '') + '</div>';
            const host = T.you === T.host, ready = T.seats.length > 1; return note + list(seats) + sub(!ready ? 'Tell a colleague: Shooting Range, Zombies, Squad.' : host ? 'Start when you are ready. Others can still join later, between waves.' : ryEsc(T.seats[T.host].name) + ' starts the shift.') + '<div class="rg-foot">' + btn('ry:leave', 'Leave') + (host ? (ready ? btn('ry:begin', 'Start', 1) : '') : '') + '</div>';
        }
        if (N.state !== 'open') {
            const busy = N.state === 'connecting' || (N.state === 'down' && N.wanted), found = busy || typeof poolNetFind !== 'function' ? '' : list((N.servers || []).map(s => row(ryEsc(s.name), poolNetServerText(s), s.state === 'down' ? '<a class="rg-b is-small" data-act="ry:trust" href="https://' + ryEsc(s.addr) + '/" target="_blank" rel="noopener">Open</a>' : s.state === 'up' ? btn('ry:srv:' + s.addr, 'Join', 1) : '')).join('') + '<li><span><small role="status">' + poolNetFindText(N) + '</small></span>' + btn('ry:find', 'Refresh') + '</li>');
            return note + '<div class="rg-line"><input type="text" class="rg-in" id="rg-server" aria-label="Server address" autocomplete="off" spellcheck="false" placeholder="Server address" value="' + ryEsc(userPreferences.poolNetServer || '') + '">' + (busy ? btn('ry:off', 'Cancel') : btn('ry:connect', 'Connect', !(N.servers || []).length)) + '</div>' +
                (N.err ? sub(ryEsc(N.err).replace(/https:\/\/[^\s&<]+/, u => '<a href="' + u + '" target="_blank" rel="noopener">' + u + '</a>'), 1) : busy ? sub('Connecting …') : (N.servers || []).length ? '' : sub('Play colleagues on the office network. It is the same server as online Pool and Ludo.')) + found;
        }
        if (!st.tables) return note + sub('Looking for squads. If nothing appears, the server needs the latest version.') + '<div class="rg-foot">' + btn('ry:off', 'Disconnect') + '</div>';
        if (teams) return rySides(st, null, h);
        const others = (N.lobby || []).length, open = st.tables.filter(t => t.kind !== 'teams' && t.names.length < t.size);
        return note + (open.length ? list(open.map(t => row(ryEsc(t.host), (rhAt(t.place) === t.place && RH_PLACES.length > 1 ? RK_PLACES[t.place].name + ', ' : '') + t.names.length + ' of ' + t.size + (t.live ? ', on wave ' + (t.wave || 1) : ', waiting to start'), btn('ry:join:' + t.id, 'Join', 1))).join('')) : sub('No open squads. ' + (others ? others + ' colleague' + (others > 1 ? 's' : '') + ' online.' : 'Nobody else is online yet.'))) +
            rgWhere(C) + rgHips(C) + '<div class="rg-foot"><div class="rg-opts" role="radiogroup" aria-label="Seats">' + [2, 3, 4].map(n => '<button type="button" class="rg-opt" role="radio" data-act="ry:size:' + n + '" aria-checked="' + (ryS.size === n) + '" aria-pressed="' + (ryS.size === n) + '">' + n + '</button>').join('') + '</div>' + btn('ry:host', 'Open a squad', !open.length) + '</div>';
    }
    // Drawn again when something changed, never under a half-typed address; the focus stays where it was.
    function ryShow() {
        const S = rgS; if (S.state !== 'menu' || !rgCard(S.pick).lobby || S.sheet || !S.ui) return; const at = document.activeElement, had = at && S.ui.contains(at) ? at : null; if (had && had.tagName === 'INPUT') return;
        const act = had && had.dataset.act; rgUi(); if (act) { const b = [...S.ui.querySelectorAll('[data-act]')].find(q => q.dataset.act === act); if (b) b.focus({ preventScroll: true }); }
    }
    const ryId = () => { const T = typeof rnState === 'function' && rnState().table; return T && T.kind === 'teams' ? 'teams' : 'squad'; };
    function ryOn(what) { const S = rgS; if (what === 'begin') { if (S.on && S.state !== 'run') rgPlay(ryId()); } else if (rgOnline() && !rnRun()) rgMenu(); else if (S.on && S.state === 'menu' && rgCard(S.pick).lobby && rgHallOf(S.pick) !== S.at) rgMenu(); else ryShow(); }    // the table's place is another: there at once, so that it is made before it begins
    function ryGo() { const st = typeof rnState === 'function' ? rnState() : null, T = st && st.table; if (!T) return; if (T.live) { if (st.on) rgPlay(ryId()); } else if (T.you === T.host && (T.kind === 'teams' ? ['red', 'blue'].every(s => T.seats.some(q => q && q.name && q.side === s)) : T.seats.length > 1)) rnBegin(); }
    function ryAct(rest) {
        const i = rest.indexOf(':'), a = i < 0 ? rest : rest.slice(0, i), v = i < 0 ? '' : rest.slice(i + 1);
        if (a === 'connect') { const el = document.getElementById('rg-server'); userPreferences.poolNetServer = String((el && el.value) || '').trim(); userPreferences.poolNetAuto = true; rySave(); if (el) el.blur(); poolNetConnect(userPreferences.poolNetServer); }
        else if (a === 'srv') { userPreferences.poolNetServer = v; userPreferences.poolNetAuto = true; rySave(); poolNetConnect(v); } else if (a === 'find') poolNetFind(true); else if (a === 'trust') { poolNetTrust(); return; }
        else if (a === 'off') { userPreferences.poolNetAuto = false; rySave(); poolNetDisconnect(); } else if (a === 'size') ryS.size = +v; else if (a === 'host') { if (rgCard(rgS.pick).kind === 'teams') rnHost(8, 'teams'); else rnHost(ryS.size, 'squad', rhPlace()); } else if (a === 'sit') rnSit(v.split(':')[0], +v.split(':')[1]); else if (a === 'join') rnJoin(v); else if (a === 'begin') rnBegin(); else if (a === 'leave') rnLeave(); else if (a === 'play') { ryGo(); return; }
        ryShow();
    }
