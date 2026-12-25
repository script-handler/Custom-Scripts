// Pool and the range as files of their own, in the REAL userscript in hidden Chrome: fetched when their panel first opens, standing still
// while another game has it, and there again at once, just as they were left. Also what happens when a file cannot come, when you switch before it is there, and what a resting game costs.
//
//   "C:/Program Files/nodejs/node.exe" tools/games-run.js [part…]      parts, side by side in browsers of their own: load, beside, back, more, fail, pool, range
const { boot, sleep } = require('../aim-dev/host-run'), { GAMES } = require('./games'), { spawn } = require('child_process');
const only = process.argv.slice(2).filter(a => !a.startsWith('--'));

// The games are only looked at through weak references: the page itself must not be what keeps them.
const WIDGET = `window.__w = { gameMods, gameTick, gameLeave, GAME_FILES, poolNet, get now() { return currentGame; }, get prefs() { return userPreferences; }, get xp() { return userXP; }, unlockAchievement, poolNews, lbMode: gameLbMode };\n`;
const INSIDE = {
    pool: `poolS.look = { mode: () => poolMode, setMode: m => { poolMode = m; }, on: poolOn, snap: poolTableSnap, strike: poolStrikeNow, newFrame: poolNewFrame, wins: () => poolGamesWon, tourMatch: poolTourMatch, ptCreate, seat: poolTourSeat, ptNext, sheet: poolTourSheet }; window.__pool = new WeakRef(poolS);\n`,
    aim: `rgS.look = { play: rgPlay, net: rnNet }; window.__range = new WeakRef(rgS);\n`
};

async function page(files, from) {
    const t0 = Date.now();
    const asked = [], B = await boot({ gpu: true, from, probe: WIDGET, inside: INSIDE, files: u => { const g = /\/(ATC\w+\.js)\?v=(\w+)/.exec(u); if (g && g[1] !== 'ATCShell.js') asked.push(g[1] + ' ' + g[2]); return files ? files(u) : null; } }), { ev, send } = B;
    const until = async (x, ms = 9000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(x)) return true; await sleep(30); } return false; };
    let pass = 0, fail = 0; const ok = (n, c, d) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' — ' + JSON.stringify(d))); };
    const P = x => `(() => { const S = window.__pool && window.__pool.deref(); return ${x}; })()`, R = x => `(() => { const S = window.__range && window.__range.deref(); return ${x}; })()`;
    await until("!!document.getElementById('pool-root') && typeof window.switchGame === 'function'", 20000);
    const open = async key => { await ev(`window.switchGame('${key}')`); return until(key === 'pool' ? P('!!S && S.running && !!S.hudC') : key === 'aim' ? R('!!S && S.on') : `window.__w.now === '${key}'`); };
    // The panel off the page, as on another portal page, and back. Without its table the widget does not put it back by itself.
    const off = () => ev("(() => { const w = document.getElementById('total-time-summary'), t = document.querySelector('.main-attendance-table'); window.__box = w; window.__at = document.createComment('panel'); w.replaceWith(window.__at); window.__table = t; t.className = 'gone'; })(); 1"), back = () => ev("window.__table.className = 'main-attendance-table'; if (!window.__box.isConnected) window.__at.replaceWith(window.__box); 1");
    const text = sel => ev(`(document.querySelector('${sel}') || {}).textContent || ''`);
    const end = () => { ok('no page errors', B.errors.length === 0, B.errors.slice(0, 3)); console.log(pass + ' passed, ' + fail + ' failed · ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s'); clearTimeout(B.bail); try { B.ws.close(); B.proc.kill(); } catch (_) {} process.exit(fail ? 1 : 0); };
    return { ...B, asked, until, ok, P, R, open, off, back, text, end };
}

const PARTS = {
    // When what is fetched, and what the panel shows meanwhile.
    async load() {
        const D = await page(), { ev, until, ok, P, R, open, off, back, text, asked } = D;
        ok('the page itself brings neither game', asked.length === 0 && await ev("Object.keys(window.__w.gameMods).length === 0 && !document.querySelector('style[id^=\"atc-game-\"]')"), asked);
        for (const k of ['ludo', 'typist', 'tetris', 'breakout', 'prayer', 'snake']) await open(k);
        ok('…nor does any other game', asked.length === 0, asked);
        ok('pool’s board has its tabs without the game', await ev("(() => { window.openGameLeaderboard('pool'); const t = document.querySelectorAll('.game-lb-tab').length; window.closeGameLeaderboard(); return t >= 6 && window.__w.lbMode('pool') === 'normal'; })()"));
        const V = await ev('window.__w.GAME_FILES'); ok('opening pool fetches its file, this very version', await open('pool') && asked.join() === 'ATCPool.js ' + V.pool.v, asked);
        ok('…with its theme behind the widget’s own and ahead of Just Business', (await ev("[...document.head.querySelectorAll('style')].map(s => s.id).filter(Boolean).join()")) === 'attendance-modern-styles,atc-game-pool,att-biz-styles');
        ok('…and the header’s switch, cue and wins', /8-Ball Pool/.test(await text('#game-title')) && await ev("!!document.querySelector('#game-title .pool-cue-switch') && !!document.getElementById('pool-cue-pill') && document.getElementById('pool-lb-btn').offsetWidth > 0"));
        ok('the range takes over: pool stands still, its panel hidden', await open('aim') && await ev("!window.__w.gameMods.pool.on && document.getElementById('pool-root').style.display === 'none'") && await ev(P('!S.running && !S.raf && !S.attached')));
        ok('…and is asked for once', asked.length === 2 && asked[1] === 'ATCRange.js ' + V.aim.v, asked);
        ok('its light rules reach Just Business', await ev("document.getElementById('att-biz-styles').textContent.length > 1000"));
        await open('snake'); ok('Snake: neither runs', await ev("Object.values(window.__w.gameMods).length === 2 && Object.values(window.__w.gameMods).every(g => !g.on)"));
        ok('back to both: neither is asked for again', await open('pool') && await open('aim') && asked.length === 2, asked); await open('snake');
        // Off the page while it is on its way: it waits for its panel.
        await off(); await ev("window.switchGame('aim')"); await sleep(1200); ok('the panel is off the page: the game waits', await ev(R('!!S && !S.on')));
        await back(); ok('…and begins when the panel is back', await until(R('S.on')));
        await open('snake'); await off(); await ev("window.switchGame('pool')"); await sleep(100); await ev("window.switchGame('snake')"); await back(); await sleep(1200); ok('left again before it could start: it stays off', await ev(P('!S.running')) && await ev('!window.__w.gameMods.pool.on'));
        await ev("document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '7', bubbles: true })); 1"); ok('its number key opens pool', await until(P('!!S && S.running')) && await ev("window.__w.now === 'pool'"));
        D.end();
    },
    // As colleagues have it: the published loader fetches the widget, and what else there is comes from beside it, a branch's from the branch.
    async beside() {
        const G = 'https://raw.githubusercontent.com/script-handler/Custom-Scripts/', at = []; let pass = 0; const all = [];
        await Promise.all([['refs/heads/main/', ''], ['refs/heads/feat/some-branch/', 'a branch: '], ['main/', 'the short address: ']].map(async ([dir, say]) => {
            const urls = [], D = await page(u => { if (/\/ATC\w+\.js/.test(u)) urls.push(u.split('?')[0]); return null; }, G + dir + 'AttendanceTimeCheckerPlus.js'), up = await D.open('pool') && await D.open('aim') && await D.ev(D.R('!!S.G'));
            all.push([say + 'both games run in the loader’s own eval', up], [say + 'the shell and both games come from ' + dir, ['ATCShell.js', 'ATCPool.js', 'ATCRange.js'].every(f => urls.includes(G + dir + f)) && urls.every(u => u.startsWith(G + dir)), urls], [say + 'no page errors', D.errors.length === 0, D.errors.slice(0, 2)]); clearTimeout(D.bail); try { D.ws.close(); D.proc.kill(); } catch (_) {}
        }));
        let fail = 0; all.forEach(([n, c, d]) => { if (c) pass++; else fail++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (c || d === undefined ? '' : ' — ' + JSON.stringify(d))); }); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
    },
    // What you come back to.
    async back() {
        const D = await page(), { ev, until, ok, P, open, asked } = D, look = P("({ balls: S.world.balls.map(b => [b.id, +b.x.toFixed(3), +b.y.toFixed(3), b.state]), turn: S.frame.turn, brk: S.frame.isBreak, frames: S.frames, clock: Math.round(S.clockLeft), wait: S.awaitStart, phase: S.phase, mode: S.look.mode(), pots: S.pots, game: S.game })");
        const away = async (to = 'snake') => { await open(to); await until("!window.__w.gameMods.pool.on"); }, rest = () => until(P("S.phase !== 'moving' && S.phase !== 'strike'"), 20000), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
        await open('pool'); await ev(P('(S.mark = 7, 1)')); await away(); await open('pool'); ok('a table nobody has played on: still PLAY', (await ev(look)).wait === 'play');
        await ev(P("(S.look.on.start(), 1)")); const cpu = await ev(look); await away(); await open('pool'); const cpu2 = await ev(look); ok('against the CPU: on at once, nothing to press', cpu.wait === null && cpu2.wait === null && cpu2.mode === 'cpu', [cpu.wait, cpu2.wait, cpu2.mode]);
        // A frame under way, two players, some shots in. One fixed rack: on a random one in 30, the third shot sinks the cue ball at once.
        await ev(P("(S.look.on.startPvp(), S.look.on.pvpName({ seat: 2, value: 'Bea' }), S.look.newFrame(1, 40), 1)")); const shoot = async a => { await ev(P(`(S.handoff = 0, S.phase = 'aim', S.aim = ${a}, S.shot = { raw: { angle: ${a}, speed: S.cfg.maxSpeed * 0.8, tipX: 0, tipY: 0, cap: S.cfg.maxSpeed, tipMax: S.cfg.maxTip } }, S.look.strike(), 1)`)); };
        await shoot(0.004); await rest(); await shoot(1.1); await rest(); await ev(P('(S.frames = [2, 1], S.look.on.ready(), S.clockLeft = 17, 1)'));
        await away('ludo'); const was = await ev(look), left = await ev(P('S.clockLeft')); await sleep(1500); ok('away, its clock stands still', await ev(P('S.clockLeft')) === left && left > 16); await open('pool'); const now = await ev(look);
        ok('a frame of two players comes back as it was left: every ball, the turn, the score, the potted, the clock', same({ ...was, clock: 0 }, { ...now, clock: 0 }) && now.mode === 'pvp' && Math.abs(now.clock - 17) <= 1, [was, now]);
        // Left in the middle of a shot: it hangs in the air till you are back.
        await shoot(2.4); await sleep(60); await away(); const mid = await ev(look); await sleep(700); const still = await ev(look); await open('pool'); await sleep(250); const on = await ev(look); await rest(); const end = await ev(look);
        ok('left in the middle of a shot: the balls stand still meanwhile', mid.phase === 'moving' && same(mid, still), [mid.phase, still.phase]); ok('…and roll on when you are back, to their end', on.phase === 'moving' && !same(on.balls, still.balls) && end.phase !== 'moving' && end.balls.every(b => b[3] !== 'sliding' && b[3] !== 'rolling'), [on.phase, end.phase]);
        ok('all the while the same copy of the game, fetched once', await ev(P('S.mark === 7')) && asked.length === 1, asked);
        // A decided frame: its result is still up.
        await ev(P("(S.frames = [3, 1], S.phase = 'over', S.frame.over = true, 1)")); await away(); await open('pool'); const over = await ev(look); ok('a decided frame: still decided, the score kept', over.phase === 'over' && over.frames.join() === '3,1' && over.mode === 'pvp', over);
        D.end();
    },
    async more() {
        const D = await page(), { ev, until, ok, P, R, open } = D, look = P("({ mode: S.look.mode(), game: S.game })"), away = async (to = 'snake') => { await open(to); await until("!window.__w.gameMods.pool.on"); }; await open('pool');
        // Snooker, and back to it.
        await ev("document.querySelector('#game-title .pool-cue-switch').click()"); await until(P("S.game === 'snooker'")); await away(); ok('the title says Snooker at once', await ev("(() => { window.switchGame('pool'); return document.getElementById('game-title').textContent.includes('Snooker'); })()")); await until(P('!!S && S.running')); ok('snooker comes back as snooker', (await ev(look)).game === 'snooker'); await ev("document.querySelector('#game-title .pool-cue-switch').click()"); await until(P("S.game === 'pool'"));
        // A tournament's match goes on, with no question first.
        await ev(P("(S.look.on.tourGo(), S.tour.t = S.look.ptCreate({ name: 'Office Open', names: ['You', 'Ali', 'Bea', 'Cem'], you: 0, seed: 5, game: 'pool' }), S.look.seat(S.look.ptNext(S.tour.t)), S.tour.screen = null, 1)"));
        const tour = await ev(P("[S.look.mode(), S.tour.t && S.tour.t.name, S.tour.matchId]")); await away(); await open('pool'); const on = await ev(P("[S.look.mode(), S.tour.t && S.tour.t.name, S.tour.matchId, S.tour.dialog, S.tour.screen]"));
        ok('a tournament’s match goes on, with no question first', tour[0] === 'tour' && on[0] === 'tour' && on[1] === 'Office Open' && on[2] === tour[2] && !on[3] && !on[4], [tour, on]);
        // A cue won while the game is away.
        await away(); await ev("window.__w.xp.achievements = window.__w.xp.achievements.filter(k => k !== 'streak7'); window.__w.unlockAchievement('streak7'); 1"); ok('a cue earned meanwhile is told at once', /New cue · Ember/.test(await ev("[...document.querySelectorAll('.xp-milestone-notification')].map(n => n.textContent).join('|')")));
        await open('pool'); ok('…and waits on the table', await until("(() => { const e = document.querySelector('#pool-root [data-ph=\"cuenewn\"]'); return !!e && e.textContent === 'Ember'; })()", 4000) || await ev("window.__w.poolNews.cue === 'ember'"));
        // An online match: you are still in it when you are back.
        await ev(P("(S.look.setMode('net'), S.netRoom = { id: 'x', seat: 1, names: ['You', 'Bea'], closed: false, seed: 1 }, 1)")); await open('snake'); await ev('window.__w.gameTick(); 1'); await open('pool'); ok('an online match: still in it when you are back', await ev(P("S.look.mode() === 'net' && S.netRoom.id === 'x'"))); await ev(P("(S.netRoom = null, S.look.setMode('cpu'), 1)"));
        await open('aim'); await ev(R("(S.look.net.table = { id: 't', live: true, seats: [], kind: 'squad' }, 1)")); await open('snake'); await ev('window.__w.gameTick(); 1'); ok('a squad’s match: its table is kept', await ev(R("S.look.net.table.id === 't'"))); await ev(R('(S.look.net.table = null, 1)'));
        D.end();
    },
    // A file that cannot come, or not in time.
    async fail() {
        let how = null; const real = require('./games').serve, D = await page(u => { if (!how || !/ATC(Pool|Range)\.js/.test(u)) return null; return how(u); }), { ev, until, ok, P, R, open, off, back, asked } = D, again = async () => { const n = asked.length; await ev("document.querySelector('.game-wait button').click()"); for (let i = 0; i < 200 && asked.length === n; i++) await sleep(20); await until("!!document.querySelector('.game-wait.is-stuck')"); }, card = () => ev("(() => { const e = document.querySelector('.game-wait'); if (!e) return null; const b = e.getBoundingClientRect(), g = document.querySelector('.snake-game-container').getBoundingClientRect(); return { text: e.textContent, btn: (e.querySelector('button') || {}).textContent, h: b.height, inside: b.left >= g.left && b.right <= g.right }; })()");
        how = () => 404; await ev("window.switchGame('pool')"); await until("!!document.querySelector('.game-wait.is-stuck')"); let c = await card(); ok('no such file: the panel says so, with a way on', /Couldn’t load 8-Ball Pool/.test(c.text) && c.btn === 'Try again' && c.inside, c);
        await again(); ok('…trying again without luck says it again', /Couldn’t load/.test((await card()).text) && asked.length === 2, asked);
        how = u => real(u).slice(0, 400000); await again(); ok('half a file is not run', /Couldn’t load/.test((await card() || { text: '' }).text) && await ev('!window.__w.gameMods.pool'));
        how = () => '<!doctype html><title>Sign in</title>'; await again(); ok('…nor a page put in its place', /Couldn’t load/.test((await card()).text));
        how = u => real(u).replace(/· fit \w+ ·/, '· fit 00000000 ·'); await again(); c = await card(); ok('one made for another widget: reload, it says', /ATC has been updated/.test(c.text) && c.btn === 'Reload', c);
        // One that breaks as it starts, from the tick: the panel says so, and the widget's clock goes on.
        await ev("window.switchGame('snake')"); how = u => real(u).replace('function initPoolGame() {', "function initPoolGame() { throw new Error('broken on purpose');"); await off(); await ev("window.switchGame('pool')"); await until('!!window.__w.gameMods.pool');
        await back(); await until("/Couldn’t load/.test((document.querySelector('.game-wait') || {}).textContent || '')", 4000); const clock = () => ev("document.getElementById('remaining-time').textContent"), c1 = await clock(); await sleep(2300); ok('a game that breaks as it starts: the panel says so, the clock goes on', /Couldn’t load/.test((await card() || { text: '' }).text) && await ev('!window.__w.gameMods.pool') && c1 !== await clock(), [await card(), c1, await clock()]);
        how = null; await ev("window.switchGame('snake')"); ok('with the file there it opens as ever', await open('pool')); await open('snake');
        // Changed your mind while it is coming. The answer is held back by hand.
        let let_go; const held = new Promise(r => { let_go = r; }); await ev("window.__fetch = window.fetch; window.__go = null; window.fetch = (u, o) => (/ATCRange/.test(u) ? new Promise(r => { window.__go = r; }).then(() => window.__fetch(u, o)) : window.__fetch(u, o)); window.switchGame('aim'); 1"); let_go(); await held; await sleep(400); c = await card(); ok('while it comes: “Loading Shooting Range…”, as tall as the panel', /Loading Shooting Range…/.test(c.text) && c.h > 380 && c.h < 640, c);
        await ev("window.switchGame('snake'); window.__go(); 1"); await sleep(700); ok('switched away before it came: it is not started', await ev("!window.__w.gameMods.aim && window.__w.now === 'snake'"));
        await ev("window.switchGame('aim'); 1"); await sleep(50); await ev("window.switchGame('snake'); window.switchGame('aim'); window.__go(); 1"); ok('there and back while it comes: one game, started once', await until(R('!!S && S.on')) && await ev("document.querySelectorAll('#aim-root .rg-hud').length === 1"));
        D.end();
    },
    // What a resting game costs: nothing that runs, and a page that opens games all day keeps its size.
    pool: () => rests('pool', '__pool'),
    range: () => rests('aim', '__range')
};
// The page's script memory after a thorough sweep, in MB.
async function scales({ send }) { await send('HeapProfiler.enable'); return async () => { for (let i = 0; i < 4; i++) { await send('HeapProfiler.collectGarbage'); await sleep(60); } return (await send('Runtime.getHeapUsage')).result.usedSize / 1e6; }; }
async function rests(key, ref) {
    const D = await page(), { ev, until, ok, open } = D, heap = await scales(D), file = GAMES[key].file, S = `window.${ref}.deref()`; await sleep(400);
    // Everybody who listens to the window or the document from here on; but for the sound's one listener, which stays and only mutes a hidden page.
    await ev("(() => { const on = {}, E = EventTarget.prototype, add = E.addEventListener, del = E.removeEventListener, name = t => (t === window ? 'window' : t === document ? 'document' : t === document.documentElement ? 'html' : ''); window.__on = on; E.addEventListener = function (t, f, o) { const n = name(this); if (n) (on[n + ' ' + t] = on[n + ' ' + t] || new Set()).add(f); return add.call(this, t, f, o); }; E.removeEventListener = function (t, f, o) { const n = on[name(this) + ' ' + t]; if (n) n.delete(f); return del.call(this, t, f, o); }; })(); 1");
    const hooks = () => ev("Object.entries(window.__on).filter(e => e[1].size).map(e => e[0]).filter(k => (k !== 'document keydown' || window.__w.now !== 'snake') && k !== 'document visibilitychange').join()"), bare = await heap(); await open('tetris'); const plain = await hooks();
    await open(key); if (key === 'aim') { await until(S + '.lit >= 1'); await ev(S + ".look.play('alley'); 1"); } await sleep(700); const had = (await hooks()).split(',').length; await ev(`window.__gl = (${S}.G || ${S}.gl).gl; 1`);
    await open('tetris'); await sleep(200); ok(file + ': every listener it had on the page is off (' + had + ')', had > 3 && (await hooks()) === plain, await hooks());
    ok('…nothing of it is drawn, and its picture’s memory is given back', await ev(`!${S}.raf && window.__gl.canvas.width === 1 && window.__gl.canvas.height === 1`)); await sleep(500);
    const once = await heap(); ok('…it takes a few MB, no more', once < bare + 6, [bare, once]);
    // Back and forth, the other big game too, once both have made all they make on a first visit.
    const other = key === 'pool' ? 'aim' : 'pool'; for (const k of [other, key, other]) { await open(k); await sleep(900); } await open('tetris'); await sleep(300); const both = await heap(); for (let i = 0; i < 10; i++) { await open(key); await sleep(60); await open(i % 2 ? other : 'tetris'); await sleep(60); } await open('tetris'); await sleep(500); const after = await heap();
    ok('ten times back and forth: nothing piles up', after < both + 1 && (await hooks()) === plain, [both, after]); await open(key); ok('…and it still has its 3D, the same one', await ev(`(${S}.G || ${S}.gl).gl === window.__gl && !window.__gl.isContextLost()`));
    console.log('    ' + bare.toFixed(1) + ' MB before, ' + once.toFixed(1) + ' while it rests, ' + both.toFixed(1) + ' with both games resting, ' + after.toFixed(1) + ' after ten more visits'); D.end();
}

if (only.length === 1 && PARTS[only[0]]) PARTS[only[0]]().catch(e => { console.log('  ✗ ran to its end — ' + e.message.slice(0, 400)); process.exit(2); });
else {
    // Three at a time: each has a 3D game in it.
    const names = only.length ? only.filter(n => PARTS[n]) : Object.keys(PARTS), out = {}; let bad = 0;
    const lane = async () => { while (names.length) { const n = names.shift(); await new Promise(done => { const p = spawn(process.execPath, [__filename, n]); let t = ''; p.stdout.on('data', d => { t += d; }); p.stderr.on('data', d => { t += d; }); p.on('exit', c => { if (c) bad++; console.log('── ' + n + '\n' + t.trimEnd()); done(); }); }); } };
    Promise.all([lane(), lane(), lane()]).then(() => { console.log(bad ? '\n✗ ' + bad + ' part(s) failing' : '\n✓ all parts pass'); process.exit(bad ? 1 : 0); });
}
