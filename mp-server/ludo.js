// Online Ludo tables: 2–4 seats, joined from an open list, on the same server as Pool.
//
// Every face is rolled here, so no tab can choose its dice. A game is an ordered log; each tab
// plays the log through the same rules (ludo-dev/ludo-core.js), and an entry that is not legal
// where it lands is skipped by all of them alike. The server therefore never needs the rules.
//
//   client → server   { t: 'ludo', a, ... }
//     sync                              the open tables, and your own table if you have one
//     host  { size, rules }             open a table (2–4 seats)
//     join  { id }                      a full table starts by itself
//     begin                             host: start now, CPUs take the empty seats
//     leave                             in a game your pieces go to the CPU
//     roll  { n, have }                 n: the table's game number; have: entries you hold
//     move  { n, have, i, v }           token i spends die v
//     auto  { n, have, s }              seat s is absent, or out of time: roll or move for it
//     say   { text }                    30 characters, 1 a second
//     over  { n, win }                  this tab saw the game end; two agreeing seats settle it
//     again                             host, once settled: the next game
//   server → client   { t: 'ludo', a, ... }
//     tables { list, you }   table { id, n, live, size, host, you, seats, rules, log }
//     seats { seats, host }  log { i, s, m: { k: 'r', v } | { k: 'm', i, v } | { k: 'a', v } }
//     say { s, text }        closed { reason }   note { msg }
const crypto = require('crypto');

const CLOCK_MS = 23000;     // the client's 20 s turn clock, plus grace
const ABSENT_MS = 900;      // a CPU or absent seat is played for this soon
const LOG_MAX = 6000;
const RULES = { blocks: true, blockPassing: true, threeSixes: true, exactHome: true, freeRelease: false };

module.exports = function createLudo({ o, clients, send, lobby, say, shortId, sayText }) {
    const tables = new Map();   // id → { id, n, live, over, size, host, rules, seats: [{ id, name, state }], log, at, verdicts, timers }
    const clock = o.ludoClockMs || CLOCK_MS, absent = o.ludoAbsentMs === undefined ? ABSENT_MS : o.ludoAbsentMs;
    const tell = (c, a, m) => send(c, Object.assign({ t: 'ludo', a }, m));
    const humans = t => t.seats.filter(s => s.id);
    const cast = (t, a, m) => humans(t).forEach(s => tell(clients.get(s.id), a, m));
    const seatOf = (t, id) => t.seats.findIndex(s => s.id === id);
    const pub = t => t.seats.map(s => ({ name: s.name, state: s.state, human: !!s.id }));
    const view = (t, id) => ({ id: t.id, n: t.n, live: t.live, size: t.size, host: seatOf(t, t.host), you: seatOf(t, id), seats: pub(t), rules: t.rules, log: t.log });
    const show = t => humans(t).forEach(s => tell(clients.get(s.id), 'table', view(t, s.id)));
    const list = () => [...tables.values()].filter(t => !t.live).map(t => ({ id: t.id, host: (t.seats.find(s => s.id === t.host) || {}).name || '', size: t.size, names: t.seats.map(s => s.name), rules: t.rules }));
    const announce = () => { const l = list(); clients.forEach(c => tell(c, 'tables', { list: l, you: c.ludo || null })); };

    function close(t, reason) {
        tables.delete(t.id);
        t.timers.forEach(x => clearTimeout(x));
        humans(t).forEach(s => {
            const c = clients.get(s.id);
            if (!c) return;
            c.ludo = null;
            if (c.ws) tell(c, 'closed', { reason }); else if (!c.room) clients.delete(s.id);
        });
        say('ludo', t.id, 'closed:', reason);
    }

    function deal(t) {
        for (let i = t.seats.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [t.seats[i], t.seats[j]] = [t.seats[j], t.seats[i]]; }
        t.live = true; t.over = false; t.n++; t.log = []; t.at = Date.now(); t.verdicts = new Map();
        say('ludo', t.id, 'game', t.n, t.seats.map(s => s.name).join(', '));
        show(t);
    }
    function begin(t) {
        while (t.seats.length < t.size) t.seats.push({ id: null, name: 'CPU', state: 'cpu' });
        deal(t);
        announce(); lobby();
    }

    // Out of the table for good: an open one frees the seat, a game hands it to the CPU.
    function vacate(t, id) {
        const i = seatOf(t, id), c = clients.get(id);
        if (i < 0) return;
        clearTimeout(t.timers.get(id)); t.timers.delete(id);
        if (c) { c.ludo = null; if (!c.ws && !c.room) clients.delete(id); }
        if (t.live) t.seats[i] = { id: null, name: t.seats[i].name, state: 'cpu' }; else t.seats.splice(i, 1);
        const left = humans(t);
        if (t.host === id && left.length) t.host = left[0].id;
        if (!left.length) close(t, 'empty');
        else if (t.live && left.length < 2) close(t, 'left');
        else if (t.live) cast(t, 'seats', { seats: pub(t), host: seatOf(t, t.host) });
        else show(t);
        announce(); lobby();
    }

    function push(t, s, m) {
        if (t.log.length >= LOG_MAX) return close(t, 'too long');
        t.log.push({ s, m }); t.at = Date.now();
        cast(t, 'log', { i: t.log.length - 1, s, m });
    }
    const face = () => crypto.randomInt(1, 7);
    const cleanRules = r => { const out = {}; Object.keys(RULES).forEach(k => { out[k] = r && typeof r[k] === 'boolean' ? r[k] : RULES[k]; }); return out; };

    function onMessage(c, m) {
        const t = tables.get(c.ludo), s = t ? seatOf(t, c.id) : -1;
        const current = t && t.live && m.n === t.n && m.have === t.log.length;     // no stale or doubled inputs
        switch (m.a) {
        case 'sync': return onHello(c);
        case 'host':
            if (c.ludo || c.room) return tell(c, 'note', { msg: 'Finish your match first' });
            {
                const id = shortId();
                tables.set(id, { id, n: 0, live: false, over: false, size: [2, 3, 4].includes(m.size) ? m.size : 4, host: c.id, rules: cleanRules(m.rules),
                    seats: [{ id: c.id, name: c.name, state: 'here' }], log: [], at: 0, verdicts: new Map(), timers: new Map() });
                c.ludo = id;
                show(tables.get(id));
            }
            announce(); lobby();
            return;
        case 'join': {
            const to = tables.get(m.id);
            if (c.ludo || c.room) return tell(c, 'note', { msg: 'Finish your match first' });
            if (!to || to.live || to.seats.length >= to.size) return tell(c, 'note', { msg: 'That table has just filled up' });
            to.seats.push({ id: c.id, name: c.name, state: 'here' });
            c.ludo = to.id;
            if (to.seats.length === to.size) return begin(to);
            show(to); announce(); lobby();
            return;
        }
        case 'begin':
            if (t && !t.live && t.host === c.id && t.seats.length > 1) begin(t);
            return;
        case 'leave': if (t) vacate(t, c.id); return;
        case 'roll': if (current) push(t, s, { k: 'r', v: face() }); return;
        case 'move':
            if (current && Number.isInteger(m.i) && m.i >= 0 && m.i < 4 && Number.isInteger(m.v) && m.v > 0 && m.v < 7) push(t, s, { k: 'm', i: m.i, v: m.v });
            return;
        case 'auto': {
            const seat = current && Number.isInteger(m.s) && t.seats[m.s];
            if (seat && Date.now() - t.at >= (seat.state === 'here' ? clock : absent)) push(t, m.s, { k: 'a', v: face() });
            return;
        }
        case 'say': {
            const text = sayText(m.text);
            if (!t || !text || Date.now() - (c.sayAt || 0) < 1000) return;
            c.sayAt = Date.now();
            cast(t, 'say', { s, text });
            return;
        }
        case 'over': {
            if (!t || !t.live || m.n !== t.n || !Number.isInteger(m.win)) return;
            t.verdicts.set(c.id, m.win);
            const v = [...t.verdicts.values()];
            if (v.some(x => x !== v[0])) say('ludo', t.id, 'game', t.n, 'DISAGREES', JSON.stringify(v));
            t.over = v.some((x, i) => v.indexOf(x) !== i);
            return;
        }
        case 'again': if (t && t.live && t.over && t.host === c.id) deal(t); return;
        }
    }

    // Connected (again): the open tables, and the seat kept for a tab that dropped.
    function onHello(c) {
        const t = tables.get(c.ludo), i = t ? seatOf(t, c.id) : -1;
        if (i >= 0) {
            clearTimeout(t.timers.get(c.id)); t.timers.delete(c.id);
            const back = t.seats[i].state !== 'here';
            t.seats[i].state = 'here';
            tell(c, 'table', view(t, c.id));
            if (back) cast(t, 'seats', { seats: pub(t), host: seatOf(t, t.host) });
        } else c.ludo = null;
        tell(c, 'tables', { list: list(), you: c.ludo || null });
    }
    // Dropped. True while the seat is held, so the server keeps the client.
    function onClose(c) {
        const t = tables.get(c.ludo);
        if (!t) return false;
        if (!t.live) { vacate(t, c.id); return false; }
        t.seats[seatOf(t, c.id)].state = 'away';
        cast(t, 'seats', { seats: pub(t), host: seatOf(t, t.host) });
        t.timers.set(c.id, setTimeout(() => vacate(t, c.id), o.holdMs));
        return true;
    }

    return { onMessage, onHello, onClose, tables, closeAll: () => tables.forEach(t => close(t, 'shutdown')) };
};
