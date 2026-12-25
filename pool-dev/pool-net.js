    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — ONLINE (LAN)
    // ═══════════════════════════════════════════════════════════════════
    // The client side of mp-server/: a lobby, challenges, and a room whose moves are relayed
    // between two portal tabs. The physics is deterministic (fixed 60 Hz steps, a seeded rack),
    // so a move is an input, not a table: the exact strike, a choice, a timeout. Both tabs
    // play every move through the same rules; the shooter's settled table is sent alongside,
    // and a tab that disagrees takes it (poolNetResync in pool-game.js).
    //
    //   poolNetConnect()          ⚙️'s server (wss://, port 7777 by default), with backoff, then gives up
    //   poolNetDisconnect()       and stay off
    //   poolNetChallenge(id, o)   { game, bestOf, reds, call, guides } → the server's `challenged` at the other end
    //   poolNetAnswer(id, yes)    an invite; yes starts the room (pool-game.js poolNetStart)
    //   poolNetMove(m)            a move in this room: numbered, kept until acked, resent on reconnect
    //   poolNetAim(a)             the live cue, throttled; the other tab draws it
    //   poolNetLeave()            out of the room
    //   poolNetFind(again)        the servers the gist lists, each asked if it is up (again: Refresh)
    //   poolNetSay(text)          a reaction or message (30 characters), shown on both tables for 4 s
    // Stays in the widget, whichever game is there: the engines hook in through poolNet.on (pool-game.js start and closed, ludo, range).
    // poolNet.transport is a test seam: (url, handlers) → { send, close }.

    const POOL_NET_PORT = 7777;
    const POOL_NET_BEAT_MS = 15000;
    // Retries before giving up: a server never reached gets 3, a lost one a minute, or a room's
    // whole hold (mp-server's holdMs). Each failed WebSocket logs an error the page cannot hide, so
    // a server that stays off filled the console (the user, 2026-10-13).
    const POOL_NET_FIRST_TRIES = 3, POOL_NET_LOST_MS = 60000, POOL_NET_HOLD_MS = 3 * 60 * 1000;
    const POOL_NET_AIM_MS = 100;
    const POOL_NET_ID_KEY = 'poolNetId', POOL_NET_SECRET_KEY = 'poolNetKey';
    const POOL_NET_SAY_MAX = 30, POOL_NET_SAY_MS = 4000, POOL_NET_SAY_GAP = 1200;

    const poolNet = {
        state: 'off',            // off | connecting | open | down
        url: '', ws: null, err: '', tries: 0, retryT: null, beat: null, wanted: false, everOpen: false, downAt: 0,
        id: '', key: '', lobby: [], invites: [], outgoing: null, note: '',
        room: null,              // { id, seed, game, bestOf, seat, names, ids, reds, rules: { call, guides } }
        known: 0,                // the room's last move seq this tab has seen or had acked
        out: [],                 // our moves not acked yet: { seq, m }
        inbox: [],               // moves to play, in order: { seq, m, seat, replay }
        peer: 'here', peerUntil: 0,
        aim: null, peerCue: '', aimSent: '', aimAt: 0,
        said: {}, sayAt: 0,     // each seat's last reaction { text, at }, and when we last sent one
        rev: 0,
        servers: null, finding: false, foundAt: 0, findErr: false,     // null: not looked yet; else [{ addr, name, at, state: checking | up | down, players }]
        registry: null, health: null,     // test seams: async () => the gist's view; async addr => its /health
        transport: null,
        plusProof: null,          // test seam: async () => this browser's Plus secret (else the host's plusProof)
        on: {},
        hold: false,             // Ludo's online game is on: keep trying as long as for a room
    };
    const poolNetBump = () => { poolNet.rev++; };
    const poolNetGame = g => (g === 'snooker' || g === 'nine' ? g : 'pool');

    // This browser's id and secret: made once, kept. The server binds the id to the secret,
    // so another tab cannot take your seat by claiming your id.
    function poolNetIdentity() {
        const N = poolNet;
        if (N.id && N.key) return;
        const rand = n => {
            const a = new Uint8Array(n);
            if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a); else for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
            return Array.prototype.map.call(a, b => (b < 16 ? '0' : '') + b.toString(16)).join('');
        };
        try { N.id = localStorage.getItem(POOL_NET_ID_KEY) || ''; N.key = localStorage.getItem(POOL_NET_SECRET_KEY) || ''; } catch (_) {}
        if (!/^[\w-]{8,64}$/.test(N.id) || N.key.length < 16) {
            N.id = 'p-' + rand(8); N.key = rand(24);
            try { localStorage.setItem(POOL_NET_ID_KEY, N.id); localStorage.setItem(POOL_NET_SECRET_KEY, N.key); } catch (_) {}
        }
    }

    // ⚙️'s server: an address ("172.16.3.132", "pc-name:7777") or a full wss:// URL.
    function poolNetUrl(raw) {
        const s = String(raw || '').trim();
        if (!s) return '';
        if (/^wss?:\/\//i.test(s)) return s.replace(/\/+$/, '') + '/';
        const host = s.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
        return 'wss://' + (/:\d+$/.test(host) ? host : host + ':' + POOL_NET_PORT) + '/';
    }
    // The page that accepts the server's certificate, for the "can't reach" note.
    const poolNetCertPage = () => poolNet.url.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');

    // Finding a server: the gist lists those that announced themselves (mp-server/announce.js), and
    // each is asked for /health. Looked up again every minute while the screen is open; one that did
    // not answer is asked again on Refresh or a new announcement (at), as each miss logs an error.
    // Joining is always a click.
    const POOL_NET_FIND_MS = 60000;
    const poolNetFind = async again => {
        const N = poolNet, now = Date.now(), read = N.registry || (typeof fetchRegistry === 'function' ? fetchRegistry : null);
        if (!read || N.finding || now - N.foundAt < (again ? 2000 : POOL_NET_FIND_MS)) return;
        N.finding = true; N.foundAt = now; poolNetBump();
        const reg = await Promise.resolve(read()).catch(() => null), had = N.servers || [];
        N.finding = false; N.findErr = !reg;
        if (reg) N.servers = (reg.servers || []).map(s => had.find(h => h.addr === s.addr && h.at === s.at) || { addr: s.addr, name: s.name, at: s.at, state: 'checking', players: 0 });
        poolNetBump();
        await Promise.all((N.servers || []).filter(s => again || s.state !== 'down').map(poolNetProbe));
    };
    const poolNetHealth = addr => fetch('https://' + addr + '/health', { cache: 'no-store', signal: AbortSignal.timeout(4000) }).then(r => r.json());
    const poolNetProbe = async s => {
        const h = await Promise.resolve().then(() => (poolNet.health || poolNetHealth)(s.addr)).catch(() => null);
        s.state = h && h.ok ? 'up' : 'down'; s.players = (h && +h.players) || 0;
        poolNetBump();
    };
    // Off to accept a certificate: ask again on the way back.
    const poolNetTrust = () => window.addEventListener('focus', () => poolNetFind(true), { once: true });
    const poolNetServerText = s => (s.state === 'up' ? (s.players ? s.players + ' online' : 'Nobody online yet') : s.state === 'down' ? 'No answer. If it is running, open it once to trust it' : 'Checking…');
    const poolNetFindText = n => (n.finding ? 'Looking for servers…' : n.findErr ? "Can't load the server list" : n.servers && n.servers.length ? 'Not listed? Enter its address' : 'No servers listed. Enter an address');

    function poolNetConnect(raw) {
        const N = poolNet;
        // A Connect (or the panel's auto-connect) starts a fresh round of retries.
        if (raw !== undefined) { N.url = poolNetUrl(raw); N.tries = 0; N.downAt = 0; }
        if (!N.url) { N.state = 'off'; N.err = 'Enter the server address'; poolNetBump(); return; }
        poolNetIdentity();
        N.wanted = true;
        clearTimeout(N.retryT); N.retryT = null;
        if (N.ws) { const old = N.ws; N.ws = null; try { old.close(); } catch (_) {} }
        N.state = 'connecting'; N.err = '';
        poolNetBump();
        let sock = null;
        const handlers = {
            open: () => {
                N.state = 'open'; N.tries = 0; N.downAt = 0; N.everOpen = true; N.err = '';
                // Online play is Plus: the hello carries this browser's Plus proof (its secret).
                const proof = N.plusProof || (typeof plusProof === 'function' ? plusProof : null);
                Promise.resolve(proof ? proof() : '').catch(() => '').then(plus =>
                    poolNetRaw({ t: 'hello', clientId: N.id, key: N.key, name: poolNetName(), build: 2, plus }));
                clearInterval(N.beat);
                N.beat = setInterval(() => poolNetRaw({ t: 'ping' }), POOL_NET_BEAT_MS);
                poolNetBump();
            },
            message: text => { let m = null; try { m = JSON.parse(text); } catch (_) {} if (m && typeof m.t === 'string') poolNetOnMsg(m); },
            close: () => {
                if (N.ws !== sock) return;
                N.ws = null; clearInterval(N.beat); N.beat = null;
                if (!N.wanted) { N.state = 'off'; poolNetLudoLost(); poolNetBump(); return; }
                N.state = 'down';
                if (!N.downAt) N.downAt = Date.now();
                if (!N.everOpen) N.err = "Can't reach the server. Open " + poolNetCertPage() + ' once and accept its certificate, then Connect';
                if (!N.everOpen ? N.tries >= POOL_NET_FIRST_TRIES : Date.now() - N.downAt > (N.room || N.hold ? POOL_NET_HOLD_MS : POOL_NET_LOST_MS)) {
                    // Give up: off, so the button offers Connect, with the reason. A room the server
                    // has dropped by now ends as its timeout would.
                    N.wanted = false; N.state = 'off';
                    if (N.everOpen) N.err = 'Lost the server. Connect to try again';
                    const r = N.room;
                    if (r) { poolNetEnd(); if (N.on.closed) N.on.closed({ reason: 'lost', room: r }); }
                    poolNetLudoLost();
                    poolNetBump();
                    return;
                }
                // Back off: 1, 2, 4, 8 s, then every 10 s.
                N.retryT = setTimeout(() => poolNetConnect(), Math.min(10000, 1000 * Math.pow(2, N.tries++)));
                poolNetBump();
            },
        };
        try { sock = N.transport ? N.transport(N.url, handlers) : poolNetSocket(N.url, handlers); }
        catch (e) { N.state = 'down'; N.err = 'Bad server address'; N.wanted = false; poolNetBump(); return; }
        N.ws = sock;
    }
    const poolNetLudoLost = () => { ['ludo', 'range'].forEach(k => { if (poolNet.on[k]) poolNet.on[k]({ a: 'closed', reason: 'lost' }); }); };
    function poolNetSocket(url, h) {
        const ws = new WebSocket(url);
        ws.onopen = h.open;
        ws.onmessage = e => h.message(e.data);
        ws.onclose = h.close;
        return { send: s => { if (ws.readyState === 1) ws.send(s); }, close: () => ws.close() };
    }
    function poolNetDisconnect() {
        const N = poolNet;
        N.wanted = false;
        clearTimeout(N.retryT); N.retryT = null;
        clearInterval(N.beat); N.beat = null;
        if (N.ws) { const ws = N.ws; N.ws = null; try { ws.close(); } catch (_) {} }
        N.state = 'off'; N.lobby = []; N.invites = []; N.outgoing = null;
        poolNetLudoLost();
        poolNetBump();
    }
    const poolNetRaw = msg => { if (poolNet.ws && poolNet.state === 'open') poolNet.ws.send(JSON.stringify(msg)); };
    // Your leaderboard name, else the one 2 Players knows you by.
    const poolNetName = () => (typeof poolMe === 'function' && poolMe()) || String(userPreferences.poolP1Name || '').trim().slice(0, 16) || 'Player';

    function poolNetOnMsg(m) {
        const N = poolNet, on = N.on;
        switch (m.t) {
        case 'welcome':
            // Our room ended while we were gone (the hold ran out): the engine hears it as closed.
            if (!m.room && N.room) { const r = N.room; poolNetEnd(); if (on.closed) on.closed({ reason: 'gone', room: r }); }
            // Moves still waiting for an ack go again; the server drops what it already has.
            N.out.forEach(o => poolNetRaw({ t: 'move', room: N.room && N.room.id, seq: o.seq, m: o.m }));
            break;
        case 'lobby':
            N.lobby = (m.players || []).filter(p => p.id !== N.id);
            // An invite from someone who left goes with them.
            N.invites = N.invites.filter(i => N.lobby.some(p => p.id === i.from));
            break;
        case 'challenged':
            N.invites = N.invites.filter(i => i.from !== m.from).concat([{ id: m.id, from: m.from, name: m.name, game: m.game, bestOf: m.bestOf, reds: m.reds, rules: poolNetRules(m), until: Date.now() + (m.expiresMs || 30000) }]);
            if (on.invite) on.invite(m);
            break;
        case 'challenge':
            if (m.state === 'sent') { const p = N.lobby.find(x => x.id === m.to); N.outgoing = { id: m.id, to: m.to, name: p ? p.name : '' }; N.note = ''; }
            else {
                const mine = N.outgoing && N.outgoing.id === m.id, who = mine ? N.outgoing.name : '';
                if (mine) N.outgoing = null;
                N.invites = N.invites.filter(i => i.id !== m.id);
                if (mine) N.note = m.state === 'declined' ? who + ' declined' : m.state === 'expired' ? who + " didn't answer" : m.state === 'unavailable' ? who + ' is busy' : '';
            }
            break;
        case 'start': {
            const again = !!(N.room && N.room.id === m.room);
            N.room = { id: m.room, seed: m.seed >>> 0, game: poolNetGame(m.game), bestOf: m.bestOf || 1, seat: m.seat === 2 ? 2 : 1, names: m.names || ['', ''], ids: m.ids || [], reds: [15, 10, 6].indexOf(m.reds) >= 0 ? m.reds : 15, rules: poolNetRules(m) };
            N.invites = []; N.outgoing = null; N.note = ''; N.peer = 'here'; N.aim = null;
            if (!again) { N.known = 0; N.out = []; N.inbox = []; }
            if (on.start) on.start(N.room, again);
            break;
        }
        case 'move':
            if (!N.room || m.seq <= N.known) break;
            N.known = m.seq;
            N.inbox.push({ seq: m.seq, m: m.m, seat: m.seat, replay: !!m.replay });
            break;
        case 'ack':
            N.out = N.out.filter(o => o.seq !== m.seq);
            if (m.seq > N.known) N.known = m.seq;
            break;
        case 'resync':
            // Our numbering ran ahead of the room's (a move crossed ours): renumber what is
            // still unsent from the room's count and send it again.
            N.known = Math.max(N.known, m.have || 0);
            N.out = N.out.filter(o => o.seq > (m.have || 0)).map((o, i) => ({ seq: N.known + 1 + i, m: o.m }));
            N.out.forEach(o => poolNetRaw({ t: 'move', room: N.room && N.room.id, seq: o.seq, m: o.m }));
            break;
        case 'aim':
            N.aim = { a: +m.aim || 0, p: +m.power || 0, tip: m.tip || null, at: Date.now() };
            if (m.tip && typeof m.tip.q === 'string') N.peerCue = m.tip.q;
            break;
        case 'say':
            if (N.room && (m.seat === 1 || m.seat === 2)) poolNetHeard(m.seat, m.text);
            break;
        case 'peer':
            N.peer = m.state === 'away' ? 'away' : 'here';
            N.peerUntil = N.peer === 'away' ? Date.now() + (m.holdMs || 180000) : 0;
            break;
        case 'closed': {
            const r = N.room;
            poolNetEnd();
            if (on.closed) on.closed({ reason: m.reason, by: m.by, room: r });
            break;
        }
        case 'ludo': if (on.ludo) on.ludo(m); break;     // ludo-net.js
        case 'range': if (on.range) on.range(m); return;    // range-net.js, 30 times a second
        case 'error':
            if (m.code === 'identity') { try { localStorage.removeItem(POOL_NET_ID_KEY); localStorage.removeItem(POOL_NET_SECRET_KEY); } catch (_) {} N.id = N.key = ''; poolNetConnect(); return; }
            if (m.code === 'replaced') { N.wanted = false; N.err = 'Online in another tab'; }
            else if (m.code === 'plus') { N.wanted = false; N.err = 'Online play is part of Plus. Click the face at the top to activate it.'; }
            else if (m.code === 'plus-check') { N.wanted = false; N.err = m.msg || "Can't check Plus right now. Try again in a minute."; }
            else N.note = m.msg || '';
            break;
        }
        poolNetBump();
    }
    function poolNetEnd() { const N = poolNet; N.room = null; N.out = []; N.inbox = []; N.known = 0; N.peer = 'here'; N.aim = null; N.said = {}; }

    // A challenge's table rules; a server from before them sends none: no calls, guidelines on.
    const poolNetRules = m => ({ call: m.call === true, guides: m.guides !== false });
    function poolNetChallenge(to, o) {
        o = o || {};
        poolNetRaw(Object.assign({ t: 'challenge', to, game: poolNetGame(o.game), bestOf: [1, 3, 5].indexOf(o.bestOf) >= 0 ? o.bestOf : 1,
            reds: [15, 10, 6].indexOf(o.reds) >= 0 ? o.reds : 15 }, poolNetRules(o)));
    }
    function poolNetCancel() { const N = poolNet; if (N.outgoing) poolNetRaw({ t: 'cancel', id: N.outgoing.id }); N.outgoing = null; poolNetBump(); }
    function poolNetAnswer(id, yes) {
        const N = poolNet;
        poolNetRaw({ t: 'answer', id, accept: !!yes });
        N.invites = N.invites.filter(i => i.id !== id);
        poolNetBump();
    }
    // A move in the room: played here at once, numbered after the last one this tab knows.
    function poolNetMove(m) {
        const N = poolNet;
        if (!N.room) return;
        const seq = Math.max(N.known, N.out.length ? N.out[N.out.length - 1].seq : 0) + 1;
        N.out.push({ seq, m });
        poolNetRaw({ t: 'move', room: N.room.id, seq, m });
    }
    // The live cue, while it is ours to play: only when it changed, at most every 100 ms.
    function poolNetAim(a) {
        const N = poolNet, now = Date.now();
        if (!N.room || now - N.aimAt < POOL_NET_AIM_MS) return;
        const tip = { x: a.tx, y: a.ty, cx: a.cx, cy: a.cy, q: a.q, ph: a.ph };
        const key = [a.a.toFixed(4), Math.round(a.p), a.tx, a.ty, a.cx, a.cy, a.q, a.ph].join();
        if (key === N.aimSent) return;
        N.aimSent = key; N.aimAt = now;
        poolNetRaw({ t: 'aim', room: N.room.id, aim: a.a, power: a.p, tip });
    }
    // Reactions: one line of up to 30 characters (an emoji counts as one), no control characters.
    const poolNetSayText = t => Array.from(String(t || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()).slice(0, POOL_NET_SAY_MAX).join('');
    function poolNetHeard(seat, text) {
        const t = poolNetSayText(text);
        if (!t) return;
        poolNet.said[seat] = { text: t, at: Date.now() };
        poolNetBump();
    }
    // Send one; shown on our own table at once. False if empty, not in a room, or too soon after the last.
    function poolNetSay(text) {
        const N = poolNet, t = poolNetSayText(text), now = Date.now();
        if (!t || !N.room || now - N.sayAt < POOL_NET_SAY_GAP) return false;
        N.sayAt = now;
        poolNetRaw({ t: 'say', room: N.room.id, text: t });
        poolNetHeard(N.room.seat, t);
        return true;
    }
    // What each seat is saying now (a bubble lasts 4 s): { 1: text | '', 2: text | '' }.
    const poolNetSaying = () => { const out = {}, now = Date.now(); [1, 2].forEach(s => { const w = poolNet.said[s]; out[s] = w && now - w.at < POOL_NET_SAY_MS ? w.text : ''; }); return out; };
    // Each frame of a room (pool's, or a game of Ludo) is filed once on this browser, a reload's replay included.
    function poolNetMarkAwarded(roomId, n) {
        let rec = null;
        try { rec = JSON.parse(localStorage.getItem('poolNetAwarded') || 'null'); } catch (_) {}
        if (!rec || rec.room !== roomId || !Array.isArray(rec.frames)) rec = { room: roomId, frames: [] };
        if (rec.frames.indexOf(n) >= 0) return false;
        rec.frames.push(n);
        try { localStorage.setItem('poolNetAwarded', JSON.stringify(rec)); } catch (_) {}
        return true;
    }
    function poolNetResult(frame, winner) { const N = poolNet; if (N.room) poolNetRaw({ t: 'result', room: N.room.id, frame, winner }); }
    function poolNetLeave() {
        const N = poolNet;
        if (N.room) poolNetRaw({ t: 'leave', room: N.room.id });
        poolNetEnd();
        poolNetBump();
    }
