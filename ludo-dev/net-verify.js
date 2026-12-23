// Online Ludo, headless: whole engines (load.js) with pool-net.js ahead of them, talking through
// the real mp-server/ over ws://. "/c/Program Files/nodejs/node.exe" ludo-dev/net-verify.js
//
// Each tab has its own storage and is driven by ludoUpdate; needs Node 22 (global WebSocket).
const fs = require('fs'), path = require('path');
if (typeof WebSocket !== 'function') { console.log('\n  SKIP net-verify — needs Node 22 (WebSocket), found ' + process.versions.node + '\n'); process.exit(0); }
const load = require('./load');
const { createServer } = require('../mp-server/server');
const POOL_NET = fs.readFileSync(path.join(__dirname, '..', 'pool-dev', 'pool-net.js'), 'utf8') + '\n';
const { ctx } = require('./canvas-stub')(344, 416);

let pass = 0, fail = 0;
const ok = (name, cond, detail) => {
    if (cond) { pass++; console.log('  ✓ ' + name); }
    else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + detail : '')); }
};
const head = t => console.log('\n── ' + t + ' ' + '─'.repeat(Math.max(0, 46 - t.length)));
const breathe = () => new Promise(r => setImmediate(r));

function tab(name, port, store) {
    store = store || {};
    const xp = [];
    const canvas = { style: {}, width: 0, height: 0, getContext: () => ctx, getBoundingClientRect: () => ({ left: 0, top: 0, width: 344, height: 416 }), addEventListener() {}, removeEventListener() {} };
    const L = load({}, POOL_NET, {
        userPreferences: { ludoBlocks: true, ludoBlockPassing: true, ludoThreeSixes: true, ludoExactHome: true, ludoFreeRelease: false, poolNetAuto: true, poolNetServer: 'ws://127.0.0.1:' + port },
        document: { getElementById: id => (id === 'ludo-canvas' ? canvas : null), activeElement: null },
        localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
        poolMe: () => name,
        awardGameXP: (game, p) => { xp.push(p); },
        poolNetMarkAwarded: (id, n) => { const k = 'aw:' + id + ':' + n; if (store[k]) return false; store[k] = '1'; return true; },
    });
    L.initLudoGame();
    return Object.assign(L, { store, xp, who: name });
}
// Whoever's turn it is, plays the moment it may.
function act(L) {
    if (!L.room || L.room.closed || !L.started || L.active[L.turn] !== L.ludoMe()) return;
    if (L.phase === 'awaitRoll') L.ludoNetSend('roll');
    else if (L.phase === 'awaitMove' && L.legal.length > 1) { const m = L.ludoAIChooseMove(L.ludoMe(), L.legal, 'normal'); L.ludoNetSend('move', { i: m.token.i, v: m.value }); }
}
const still = L => L.ludoNet.at === L.log.length && (L.phase === 'awaitRoll' || L.phase === 'over' || (L.phase === 'awaitMove' && L.legal.length > 1));
const hash = L => [L.turn, L.phase, L.pool.join(''), L.placements.join(''), L.tokens.map(t => t.step).join()].join('|');
// Steps every tab until cond(); idle tabs only watch. Counts where two tabs at rest differ.
async function run(tabs, cond, o) {
    o = o || {};
    const end = Date.now() + (o.ms || 40000);
    let bad = 0, seen = 0;
    while (!cond()) {
        if (Date.now() > end) return { done: false, bad, seen };
        tabs.forEach(L => { if ((o.idle || []).indexOf(L) < 0) act(L); L.ludoNetCatchUp(); if (L.started || L.room) L.ludoUpdate(40); });
        const rest = tabs.filter(L => L.room && !L.room.closed && still(L));
        for (let i = 1; i < rest.length; i++) if (rest[i].log.length === rest[0].log.length) { seen++; if (hash(rest[i]) !== hash(rest[0])) bad++; }
        await breathe();
    }
    return { done: true, bad, seen };
}
const rec = L => L.ludoLoadNetRecord();
const live = n => L => !!L.room && !L.room.closed && L.room.n === n;

(async () => {
    const s = createServer({ log: false, holdMs: 3000, ludoClockMs: 0, ludoAbsentMs: 0, ratePerSec: 1e6 });
    const port = await s.listen(0, '127.0.0.1');
    const A = tab('Ayesha', port), B0 = tab('Bilal', port);
    let B = B0;

    head('A table');
    ok('both tabs connect and hear of the tables', (await run([A, B], () => A.ludoNet.tables && B.ludoNet.tables, { ms: 3000 })).done);
    A.ludoMenuAct('host:3'); A.ludoMenuAct('open');
    ok('an open table reaches the other tab', (await run([A, B], () => A.ludoNet.table && B.ludoNet.tables.length === 1, { ms: 3000 })).done);
    ok('its menu lists the host, escaped', /Ayesha/.test((B.ludoMenuAct('tab:net'), B.ludoMenuHTML())) && /data-l="join:/.test(B.ludoMenuHTML()));
    B.ludoMenuAct('join:' + B.ludoNet.tables[0].id);
    ok('joined, and waiting', (await run([A, B], () => B.ludoNet.table && A.ludoNet.table.seats.length === 2, { ms: 3000 })).done && !A.room);
    A.ludoMenuAct('begin');
    ok('it starts on both, a CPU in the third seat', (await run([A, B], () => live(1)(A) && live(1)(B), { ms: 3000 })).done && A.room.seats.filter(x => x.state === 'cpu').length === 1);
    ok('each player has their own colour', A.ludoMe() !== B.ludoMe() && A.ludoName(B.ludoMe()) === 'Bilal' && B.ludoName(A.ludoMe()) === 'Ayesha');

    head('A whole game');
    let r = await run([A, B], () => A.phase === 'over' && B.phase === 'over');
    ok('it plays to the end on both', r.done, A.phase + '/' + B.phase + ' at ' + A.ludoNet.at + '/' + B.ludoNet.at);
    ok('the boards match whenever both rest', r.bad === 0 && r.seen > 20, r.bad + ' of ' + r.seen);
    ok('the same finishing order', A.ludoStandings().join() === B.ludoStandings().join());
    ok('one result and one award each, one winner at most', [A, B].every(L => rec(L).wins + rec(L).losses === 1 && L.xp.length === 1 && L.xp[0].online) && rec(A).wins + rec(B).wins <= 1);
    ok('nothing went on the CPU record or the dice audit', [A, B].every(L => !L.store.ludoGamesWon && !L.store.ludoRecord));

    head('A rematch, a reload, an idle player');
    const host = A.room.you === A.room.host ? A : B;
    await run([A, B], () => [...s.state.ludo.values()][0].over, { ms: 3000 });
    host.startLudoGame();
    ok('the host deals the next game', (await run([A, B], () => live(2)(A) && live(2)(B), { ms: 3000 })).done);
    await run([A, B], () => A.log.length > 40);
    B.disconnect();
    ok('a dropped tab shows as away', (await run([A], () => A.room.seats.some(x => x.state === 'away'), { ms: 3000 })).done);
    B = tab('Bilal', port, B0.store);
    ok('a reloaded one is back in its seat', (await run([A, B], () => live(2)(B) && A.room.seats.every(x => x.state !== 'away'), { ms: 3000 })).done);
    r = await run([A, B], () => still(A) && still(B) && A.log.length === B.log.length, { ms: 5000 });
    ok('and has replayed to the same board, unpaid', r.done && hash(A) === hash(B) && B.xp.length === 0, hash(A) + '  ' + hash(B));
    r = await run([A, B], () => A.phase === 'over' && B.phase === 'over', { idle: [B], ms: 40000 });
    ok('a player who never acts is played for, and it still ends the same', r.done && r.bad === 0 && A.ludoStandings().join() === B.ludoStandings().join(), A.phase + '/' + B.phase + ', ' + r.bad + ' differ');

    head('Leaving');
    A.ludoMenuAct('leave');
    await run([A, B], () => !B.ludoNet.table, { ms: 3000 });
    ok('leaving a finished game costs nothing', rec(A).wins + rec(A).losses === 2);
    const duel = async () => {
        A.ludoMenuAct('host:2'); A.ludoMenuAct('open');
        await run([A, B], () => B.ludoNet.tables.length === 1, { ms: 3000 });
        B.ludoMenuAct('join:' + B.ludoNet.tables[0].id);
        return (await run([A, B], () => live(1)(A) && live(1)(B), { ms: 3000 })).done;
    };
    ok('a full table starts by itself', await duel());
    let wa = rec(A).wins, lb = rec(B).losses;
    B.ludoMenuAct('leave');
    ok('leaving loses the game, and the one left wins it', (await run([A], () => A.phase === 'over', { ms: 3000 })).done && rec(A).wins === wa + 1 && rec(B).losses === lb + 1 && !B.room);
    await duel();
    let wb = rec(B).wins; lb = rec(B).losses;
    B.placements.push(B.ludoMe());
    B.ludoMenuAct('leave');
    ok('leaving with every piece home keeps the win', rec(B).wins === wb + 1 && rec(B).losses === lb);
    await run([A], () => A.phase === 'over', { ms: 3000 });
    await duel();
    wa = rec(A).wins;
    A.placements.push(B.ludoMe());
    B.ludoMenuAct('leave');
    await run([A], () => A.phase === 'over', { ms: 3000 });
    ok('the last one at the table is ranked behind anyone already home', rec(A).wins === wa);

    head('A lost connection');
    await duel();
    A.disconnect();
    ok('disconnecting ends the game on this tab', A.room === null && A.phase === 'idle');

    [A, B].forEach(L => L.disconnect());
    await s.close();
    console.log('\n' + '='.repeat(52) + '\n  ' + pass + ' passed, ' + fail + ' failed\n' + '='.repeat(52) + '\n');
    process.exit(fail ? 1 : 0);
})();
