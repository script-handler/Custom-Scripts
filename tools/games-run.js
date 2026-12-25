// Pool and the range as files of their own, in the REAL userscript in hidden Chrome: fetched when their panel opens, gone when another game takes it, and
// back as they were left. Also what happens when a file cannot come, when you switch before it is there, and whether anything of it stays in memory.
//
//   "C:/Program Files/nodejs/node.exe" tools/games-run.js [part…]      parts, side by side in browsers of their own: load, beside, back, more, fail, pool, range, often
const { boot, sleep } = require('../aim-dev/host-run'), { GAMES } = require('./games'), { spawn } = require('child_process');
const only = process.argv.slice(2).filter(a => !a.startsWith('--'));

// The games are only looked at through weak references: the page itself must not be what keeps them.
const WIDGET = `window.__w = { gameMods, gameKept, gameTick, gameLeave, GAME_FILES, poolNet, get now() { return currentGame; }, get prefs() { return userPreferences; }, get xp() { return userXP; }, unlockAchievement, poolNews, lbMode: gameLbMode };\n`;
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
        ok('the range takes over: pool is gone, theme, panel, cue and all', await open('aim') && await ev("Object.keys(window.__w.gameMods).join() === 'aim' && !document.getElementById('atc-game-pool') && document.getElementById('pool-root').innerHTML === '' && !document.getElementById('pool-cue-pill')"));
        ok('…and is asked for once', asked.length === 2 && asked[1] === 'ATCRange.js ' + V.aim.v, asked);
        ok('its light rules reach Just Business', await ev("document.getElementById('att-biz-styles').textContent.length > 1000"));
        await open('snake'); ok('Snake: neither is there', await ev("Object.keys(window.__w.gameMods).length === 0 && document.getElementById('aim-root').innerHTML === ''"));
        // Off the page while it is on its way: it waits for its panel.
        await off(); await ev("window.switchGame('aim')"); await until("!!window.__w.gameMods.aim"); await sleep(1200); ok('the panel is off the page: the game is there and waits', await ev(R('!!S && !S.on')));
        await back(); ok('…and begins when the panel is back', await until(R('S.on')));
        // Left again before it could start: what it had left the last time is still kept.
        await open('pool'); await ev(P('(S.p2Cue = "ember", S.look.setMode("pvp"), 1)')); await open('snake'); await off(); await ev("window.switchGame('pool')"); await until('!!window.__w.gameMods.pool'); await ev("window.switchGame('snake')"); await back(); ok('left again before it could start: nothing kept is lost', await ev("(window.__w.gameKept.pool || {}).p2Cue === 'ember'"), await ev('window.__w.gameKept'));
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
        const D = await page(), { ev, until, ok, P, R, open } = D, look = P("({ balls: S.world.balls.map(b => [b.id, +b.x.toFixed(3), +b.y.toFixed(3), b.state]), turn: S.frame.turn, brk: S.frame.isBreak, frames: S.frames, clock: Math.round(S.clockLeft), wait: S.awaitStart, phase: S.phase, mode: S.look.mode(), pots: S.pots, game: S.game })");
        const away = async (to = 'snake') => { await open(to); await until("!window.__w.gameMods.pool"); }, rest = () => until(P("S.phase !== 'moving' && S.phase !== 'strike'"), 20000), same = (a, b, ks) => ks.every(k => JSON.stringify(a[k]) === JSON.stringify(b[k]));
        await open('pool'); await away(); await open('pool'); ok('a table nobody has played on: PLAY again, not RESUME', (await ev(look)).wait === 'play');
        // A frame under way, two players, some shots in. One fixed rack: on a random one in 30, the third shot sinks the cue ball at once.
        await ev(P("(S.look.on.startPvp(), S.look.on.pvpName({ seat: 2, value: 'Bea' }), S.look.newFrame(1, 40), 1)")); const shoot = async a => { await ev(P(`(S.handoff = 0, S.phase = 'aim', S.aim = ${a}, S.shot = { raw: { angle: ${a}, speed: S.cfg.maxSpeed * 0.8, tipX: 0, tipY: 0, cap: S.cfg.maxSpeed, tipMax: S.cfg.maxTip } }, S.look.strike(), 1)`)); };
        await shoot(0.004); await rest(); await shoot(1.1); await rest(); await ev(P('(S.frames = [2, 1], S.clockLeft = 17, S.look.on.ready(), S.clockLeft = 17, 1)'));
        const was = await ev(look); await away('ludo'); await open('pool'); const now = await ev(look);
        ok('a frame of two players comes back as it was left: every ball, the turn, the score, the potted', same(was, now, ['balls', 'turn', 'brk', 'frames', 'mode', 'pots', 'game']) && now.mode === 'pvp', [was, now]); ok('…and the clock', Math.abs(now.clock - 17) <= 1, now.clock);
        // Left in the middle of a shot: it is played out.
        await shoot(2.4); await sleep(60); const mid = await ev(look); await away(); await open('pool'); const after = await ev(look);
        ok('left in the middle of a shot: it was played out, and judged', mid.phase === 'moving' && after.phase !== 'moving' && JSON.stringify(mid.balls) !== JSON.stringify(after.balls) && after.balls.every(b => b[3] !== 'sliding' && b[3] !== 'rolling'), [mid.phase, after.phase]);
        // A decided frame: the next one, the other to break, the score kept.
        const f = await ev(P("(S.frames = [3, 1], S.phase = 'over', S.frame.over = true, S.breaker)")); await away(); await open('pool'); const next = await ev(look); ok('after a decided frame: the next one, the score kept, the other breaks', next.brk && next.frames.join() === '3,1' && next.turn === 3 - f && next.mode === 'pvp', [f, next]);
        D.end();
    },
    async more() {
        const D = await page(), { ev, until, ok, P, R, open } = D, look = P("({ mode: S.look.mode(), game: S.game })"), away = async (to = 'snake') => { await open(to); await until("!window.__w.gameMods.pool"); }; await open('pool');
        // Snooker, and back to it.
        await ev("document.querySelector('#game-title .pool-cue-switch').click()"); await until(P("S.game === 'snooker'")); await away(); ok('the title says Snooker while it loads', await ev("(() => { window.switchGame('pool'); return document.getElementById('game-title').textContent.includes('Snooker'); })()")); await until(P('!!S && S.running')); ok('snooker comes back as snooker', (await ev(look)).game === 'snooker'); await ev("document.querySelector('#game-title .pool-cue-switch').click()"); await until(P("S.game === 'pool'"));
        // A tournament's match goes on without being offered again.
        await ev(P("(S.look.on.tourGo(), S.tour.t = S.look.ptCreate({ name: 'Office Open', names: ['You', 'Ali', 'Bea', 'Cem'], you: 0, seed: 5, game: 'pool' }), S.look.seat(S.look.ptNext(S.tour.t)), S.tour.screen = null, 1)"));
        const tour = await ev(P("[S.look.mode(), S.tour.t && S.tour.t.name, S.tour.matchId]")); await away(); await open('pool'); const on = await ev(P("[S.look.mode(), S.tour.t && S.tour.t.name, S.tour.matchId, S.tour.dialog, S.tour.screen]"));
        ok('a tournament’s match goes on, with no question first', tour[0] === 'tour' && on[0] === 'tour' && on[1] === 'Office Open' && on[2] === tour[2] && !on[3] && !on[4], [tour, on]);
        // A cue won while the game is away.
        await away(); await ev("window.__w.xp.achievements = window.__w.xp.achievements.filter(k => k !== 'streak7'); window.__w.unlockAchievement('streak7'); 1"); ok('a cue earned meanwhile is told at once', /New cue · Ember/.test(await ev("[...document.querySelectorAll('.xp-milestone-notification')].map(n => n.textContent).join('|')")));
        await open('pool'); ok('…and waits on the table', await until("(() => { const e = document.querySelector('#pool-root [data-ph=\"cuenewn\"]'); return !!e && e.textContent === 'Ember'; })()", 4000) || await ev("window.__w.poolNews.cue === 'ember'"));
        // An online match keeps the file here until it is over.
        await ev(P("(S.look.setMode('net'), S.netRoom = { id: 'x', seat: 1, names: ['You', 'Bea'], closed: false, seed: 1 }, 1)")); await open('snake'); await ev('window.__w.gameTick(); 1'); ok('an online match: pool stays while you look elsewhere', await ev("!!window.__w.gameMods.pool"));
        await ev(P('(S.netRoom.closed = true, 1)')); await ev('window.__w.gameTick(); 1'); ok('…and goes once it is over', await ev("!window.__w.gameMods.pool")); await open('pool'); ok('…back at the table: no longer online', (await ev(look)).mode !== 'net');
        await open('aim'); await ev(R("(S.look.net.table = { id: 't', live: true, seats: [], kind: 'squad' }, 1)")); await open('snake'); await ev('window.__w.gameTick(); 1'); ok('a squad’s match: the range stays', await ev("!!window.__w.gameMods.aim")); await ev(R('(S.look.net.table = null, 1)')); await ev('window.__w.gameTick(); 1'); ok('…and goes with it', await ev("!window.__w.gameMods.aim"));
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
        await ev("window.switchGame('snake')"); how = u => real(u).replace('function initPoolGame(kept) {', "function initPoolGame(kept) { throw new Error('broken on purpose');"); await off(); await ev("window.switchGame('pool')"); await until('!!window.__w.gameMods.pool');
        await back(); await until("/Couldn’t load/.test((document.querySelector('.game-wait') || {}).textContent || '')", 4000); const clock = () => ev("document.getElementById('remaining-time').textContent"), c1 = await clock(); await sleep(2300); ok('a game that breaks as it starts: the panel says so, the clock goes on', /Couldn’t load/.test((await card() || { text: '' }).text) && await ev('!window.__w.gameMods.pool') && c1 !== await clock(), [await card(), c1, await clock()]);
        how = null; await ev("window.switchGame('snake')"); ok('with the file there it opens as ever', await open('pool')); await open('snake');
        // Changed your mind while it is coming. The answer is held back by hand.
        let let_go; const held = new Promise(r => { let_go = r; }); await ev("window.__fetch = window.fetch; window.__go = null; window.fetch = (u, o) => (/ATCRange/.test(u) ? new Promise(r => { window.__go = r; }).then(() => window.__fetch(u, o)) : window.__fetch(u, o)); window.switchGame('aim'); 1"); let_go(); await held; await sleep(400); c = await card(); ok('while it comes: “Loading Shooting Range…”, as tall as the panel', /Loading Shooting Range…/.test(c.text) && c.h > 380 && c.h < 640, c);
        await ev("window.switchGame('snake'); window.__go(); 1"); await sleep(700); ok('switched away before it came: it is not started', await ev("!window.__w.gameMods.aim && window.__w.now === 'snake'"));
        await ev("window.switchGame('aim'); 1"); await sleep(50); await ev("window.switchGame('snake'); window.switchGame('aim'); window.__go(); 1"); ok('there and back while it comes: one game, started once', await until(R('!!S && S.on')) && await ev("document.querySelectorAll('#aim-root .rg-hud').length === 1"));
        D.end();
    },
    // Nothing of it stays: no listener, no timer, no closure. A page that opens games all day keeps its size.
    pool: () => gone('pool', '__pool'),
    range: () => gone('aim', '__range'),
    async often() {
        const D = await page(), { ev, until, ok, open } = D, heap = await scales(D); await open('aim'); await open('snake'); const t0 = await heap(); for (let i = 0; i < 9; i++) { await open(i % 2 ? 'pool' : 'aim'); await sleep(120); }
        ok('opened nine times over, the ninth still has its 3D', await until("!!window.__range.deref().G && !window.__range.deref().G.lost && window.__range.deref().lit >= 1")); await open('snake'); await sleep(400); const t1 = await heap(); ok('…and leaves nothing behind', t1 < t0 + 3, [t0, t1]);
        D.end();
    }
};
// The page's script memory after a thorough sweep, in MB.
async function scales({ send }) { await send('HeapProfiler.enable'); return async () => { for (let i = 0; i < 4; i++) { await send('HeapProfiler.collectGarbage'); await sleep(60); } return (await send('Runtime.getHeapUsage')).result.usedSize / 1e6; }; }
async function gone(key, ref) {
    const D = await page(), { ev, until, ok, open } = D, heap = await scales(D), file = GAMES[key].file; await sleep(400);
    // Everybody who listens to the window or the document from here on.
    await ev("(() => { const on = {}, E = EventTarget.prototype, add = E.addEventListener, del = E.removeEventListener, name = t => (t === window ? 'window' : t === document ? 'document' : t === document.documentElement ? 'html' : ''); window.__on = on; E.addEventListener = function (t, f, o) { const n = name(this); if (n) (on[n + ' ' + t] = on[n + ' ' + t] || new Set()).add(f); return add.call(this, t, f, o); }; E.removeEventListener = function (t, f, o) { const n = on[name(this) + ' ' + t]; if (n) n.delete(f); return del.call(this, t, f, o); }; })(); 1");
    const hooks = () => ev("Object.entries(window.__on).filter(e => e[1].size).map(e => e[0]).filter(k => k !== 'document keydown' || window.__w.now !== 'snake').join()"), bare = await heap(); await open('tetris'); const plain = await hooks();
    await open(key); if (key === 'aim') { await until("window.__range.deref().lit >= 1"); await ev("window.__range.deref().look.play('alley'); 1"); } await sleep(700); const full = await heap(), had = (await hooks()).split(',').length, gl = await ev(`(() => { const S = window.${ref}.deref(); window.__gl = new WeakRef((S.G || S.gl).gl); return !window.__gl.deref().isContextLost(); })()`);
    await open('tetris'); await sleep(200); ok(file + ': its graphics are handed back at once', gl && await ev('!window.__gl.deref() || window.__gl.deref().isContextLost()'));
    ok('…every listener it had on the page is off (' + had + ')', had > 3 && (await hooks()) === plain, await hooks()); await sleep(1000);
    const now = await heap(); ok('…nothing keeps it in memory', await ev(`window.${ref}.deref() === undefined`)); ok('…and the page is as small as before', now < bare + 2, [bare, full, now]);
    console.log('    ' + bare.toFixed(1) + ' MB before, ' + full.toFixed(1) + ' with it, ' + now.toFixed(1) + ' after'); D.end();
}

if (only.length === 1 && PARTS[only[0]]) PARTS[only[0]]().catch(e => { console.log('  ✗ ran to its end — ' + e.message.slice(0, 400)); process.exit(2); });
else {
    // Three at a time: each has a 3D game in it.
    const names = only.length ? only.filter(n => PARTS[n]) : Object.keys(PARTS), out = {}; let bad = 0;
    const lane = async () => { while (names.length) { const n = names.shift(); await new Promise(done => { const p = spawn(process.execPath, [__filename, n]); let t = ''; p.stdout.on('data', d => { t += d; }); p.stderr.on('data', d => { t += d; }); p.on('exit', c => { if (c) bad++; console.log('── ' + n + '\n' + t.trimEnd()); done(); }); }); } };
    Promise.all([lane(), lane(), lane()]).then(() => { console.log(bad ? '\n✗ ' + bad + ' part(s) failing' : '\n✓ all parts pass'); process.exit(bad ? 1 : 0); });
}
