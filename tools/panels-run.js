// Snake, Breakout and the tasbih in the REAL widget, played: real clicks and keys for the controls, then a bot at speed for the rules
// (no ball in a brick or lost off the board, no jump in the snake between ticks, scores and XP once, nothing running on after the end).
//   node tools/panels-run.js [breakout|snake|tasbih]       without a name: all, two hidden browsers at a time, under a minute
// Pictures of the same panels: tools/panels-look.js. Snake's rules without a browser: snake-dev/snake-verify.js.
const { boot, sleep } = require('../aim-dev/host-run'); try { require('os').setPriority(19); } catch (_) {}

async function play(name, run) {
    const B = await boot({ gpu: true, probe: '\nwindow.__in = code => eval(code);\n' }), { send, ev, errors } = B; let bad = 0;
    for (let i = 0; i < 100 && !await ev("typeof window.switchGame === 'function'"); i++) await sleep(100);
    const inside = code => ev(`window.__in(${JSON.stringify('(() => {' + code + '\n})()')})`);
    await sleep(2500);                                     // the page's own first drawing: up to two seconds here
    await inside("userPreferences.gameModeHidden = true; applyPreferences(); applyGameMode(); window.__xp = []; const a = awardGameXP; awardGameXP = (t, p) => { window.__xp.push([t, p]); return a(t, p); };"); await sleep(300);
    const at = async (sel, fx = 0.5, fy = 0.5) => { const r = await ev(`(() => { const b = document.querySelector('${sel}').getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; })()`); return [r[0] + r[2] * fx, r[1] + r[3] * fy]; };
    const move = async (sel, fx, fy) => { const [x, y] = await at(sel, fx, fy); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); };
    const click = async (sel, fx, fy) => { const [x, y] = await at(sel, fx, fy); for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); };
    const key = async (k, code, vk) => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code: code || k, windowsVirtualKeyCode: vk || 0, text: type === 'keyDown' && k.length === 1 ? k : undefined }); };
    const ok = (n, c, d) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + name + ': ' + n + (d !== undefined && (!c || typeof d === 'string') ? ' — ' + JSON.stringify(d) : '')); };
    try { await run({ ...B, inside, move, click, key, ok, sleep }); } catch (e) { bad++; console.log('  ✗ ' + name + ' stopped: ' + e.message.slice(0, 700)); }
    ok('nothing thrown', !errors.length, [...new Set(errors)].slice(0, 3)); await send('Browser.close').catch(() => {}); setTimeout(() => process.exit(bad ? 1 : 0), 300);
}

const breakout = async ({ ev, inside, move, click, key, ok, sleep }) => {
    const st = () => inside("return { on: brkS.on, paused: brkS.paused, x: brkS.pad.x, ball: brkS.balls[0] && [brkS.balls[0].x, brkS.balls[0].y, brkS.balls[0].on], label: document.getElementById('breakout-play').textContent, cur: brkS.cv.style.cursor }"), cv = '#breakout-canvas';
    await ev("window.switchGame('breakout')"); await sleep(150);
    await click(cv); await sleep(400); let s = await st(); ok('a click starts it, the ball waits on the paddle', s.on && s.ball[2] !== null && s.label === 'Pause' && s.cur === 'none', s);
    await move(cv, 0.8, 0.5); await sleep(80); s = await st(); ok('the paddle is where the hand is', Math.abs(s.x - 0.8 * 368) < 2, s);
    await key(' ', 'Space', 32); await sleep(250); s = await st(); ok('Space launches', s.ball[2] === null && s.ball[1] < 320, s);
    await key('p', 'KeyP', 80); await sleep(60); const a = await st(); await sleep(200); const b = await st(); ok('P holds everything still', a.paused && a.ball[1] === b.ball[1] && a.label === 'Play', b);
    await click(cv); await sleep(120); s = await st(); ok('a click goes on', !s.paused && s.ball[1] !== b.ball[1], s);
    await inside("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); return 1"); const x0 = (await st()).x; await sleep(150); const x1 = (await st()).x; await inside("document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); return 1"); await sleep(150); const x2 = (await st()).x; ok('the arrows move it', x2 < x0 - 30, [x0, x1, x2]);
    const kept = await inside("const go = m => { const e = new KeyboardEvent('keydown', Object.assign({ key: 'a', bubbles: true, cancelable: true }, m)); document.body.dispatchEvent(e); document.body.dispatchEvent(new KeyboardEvent('keyup', { key: 'a', bubbles: true })); return e.defaultPrevented; }; return [go({}), go({ ctrlKey: true })]"); ok('A moves it, Ctrl+A stays the browser\'s', kept[0] && !kept[1], kept);
    // The bot: Six runs at speed, no picture but now and then.
    const r = await inside(`cancelAnimationFrame(brkS.raf); const out = { runs: [], nan: 0, inside: 0, flat: 1, dry: 0, count: 0, took: {}, off: 0 }, take = brkTake; brkTake = (id, x) => { out.took[id] = (out.took[id] || 0) + 1; take(id, x); };
        for (let run = 0; run < 6; run++) { resetBreakoutGame(); brkS.on = true; brkS.mx = null; let n = 0, dry = 0, left = brkS.left, err = 0;
            const skill = [0.15, 0.3, 0.55][run % 3];
            for (; n < 60 * 60 * 9 && !brkS.over; n++) {
                if (n % 20 === 0) err = (Math.random() - 0.5) * brkS.pad.w * (1 + skill);
                const down = brkS.balls.filter(b => b.dy > 0 || b.on !== null).sort((a, b) => b.y - a.y)[0]; if (down) brkS.pad.to = brkS.pad.x + gkClamp(down.x + err - brkS.pad.x, -11, 11);
                if (brkS.balls.some(b => b.on !== null) && brkS.held > 0.3) brkPress();
                const level = brkS.level; brkStep(1 / 60); if (n % 90 === 0) brkDraw(1 / 60); else { brkS.bits.length = 0; brkS.pops.length = 0; }
                dry = brkS.left === left && level === brkS.level ? dry + 1 : 0; left = brkS.left; out.dry = Math.max(out.dry, dry);
                for (const b of brkS.balls) { if (!(b.x > -8 && b.x < 376 && b.y > -8)) out.nan++; if (b.on === null) { out.flat = Math.min(out.flat, Math.abs(b.dy)); const i = brkCell(b.x, b.y); if (i >= 0 && brkS.wall[i] && !brkS.fx.fire) { const [cx, cy] = brkAt(i); if (Math.abs(b.x - cx) < BRK.w / 2 - 1 && Math.abs(b.y - cy) < BRK.h / 2 - 1) out.inside++; } } }
                if (brkS.left !== brkS.wall.filter(Boolean).length) out.count++; if (brkS.pad.x < brkS.pad.w / 2 - 0.1 || brkS.pad.x > 368 - brkS.pad.w / 2 + 0.1) out.off++;
            }
            out.runs.push([brkS.level, brkS.score, Math.round(n / 60) + ' s', brkS.over ? 'over' : 'time']); }
        brkTake = take; return out;`);
    ok('no ball leaves the board or gets into a brick', !r.nan && !r.inside, [r.nan, r.inside]); ok('no ball flies flat', r.flat > 0.4, r.flat); ok('the count of bricks is right, the paddle stays on the board', !r.count && !r.off, [r.count, r.off]);
    ok('all ten power-ups were caught', Object.keys(r.took).length === 10, r.took); console.log('    runs [level, score, time]: ' + JSON.stringify(r.runs) + ' · longest without a brick ' + (r.dry / 60).toFixed(1) + ' s');
    await inside("window.__xp.length = 0; resetBreakoutGame(); startBreakoutGame(); brkS.score = 999999; brkS.lives = 1; brkS.balls = []; return 1"); await sleep(2200);
    const e = await inside("return { on: brkS.on, over: brkS.over, best: lsInt('breakoutHighScore'), xp: window.__xp, btn: document.querySelector('#breakout-scoreboard .game-score-btn').textContent.trim(), raf: atcGamePlaying() }"); ok('the end: best kept, XP once, nothing runs on', !e.on && e.best === 999999 && e.xp.length === 1 && e.xp[0][1].isHighScore && !e.raf, e);
    await click(cv); await sleep(150); ok('a click is another run', (await st()).on); await key('Escape', 'Escape', 27); await sleep(60); ok('Escape resets', !(await st()).on);
    await inside("startBreakoutGame(); return 1"); await ev("window.switchGame('snake')"); await sleep(100); ok('leaving stops it', !(await inside('return brkS.on')));
};

const snake = async ({ ev, inside, click, key, ok, sleep }) => {
    const cv = '#snake-canvas', st = () => inside("return { run: snakeGameRunning, moving: snakeMoving, paused: snakeGamePaused, dying: snakeDying, end: !!snakeEnd, head: snakeBody[0], len: snakeBody.length, label: document.getElementById('snake-play-btn').textContent.trim(), dir: snakeDir }");
    await ev("window.switchGame('snake')"); await sleep(150); await click(cv); await sleep(100); let s = await st(); ok('a click starts it, and it waits for a key', s.run && !s.moving && s.label === 'Pause', s);
    const h = s.head; await key('ArrowUp', 'ArrowUp', 38); await sleep(600); s = await st(); ok('an arrow sets it off', s.moving && s.head.y !== h.y, s);
    await key('p', 'KeyP', 80); await sleep(50); const a = await st(); await sleep(450); const b = await st(); ok('P holds it', a.paused && a.head.y === b.head.y, b); await key('p', 'KeyP', 80); await sleep(4500); s = await st(); ok('into the wall: it ends, and nothing runs', s.end && !s.run && s.label === 'Play', s);
    await key('ArrowLeft', 'ArrowLeft', 37); await sleep(60); s = await st(); ok('an arrow is another run', s.run && !s.end, s);
    await inside("window.__xp.length = 0; snakeScore = 7; snakeGameOver('wall'); return 1"); await ev("window.switchGame('prayer')"); const x = await inside('return window.__xp'); ok('leaving while it ends still counts the run, once', x.length === 1 && x[0][1].score === 7, x);
    // The bot goes the shortest way to the bite; between ticks neither end of the body may jump.
    await ev("window.switchGame('snake')");
    for (const mode of ['endless', 'walled', 'levels']) {
        const r = await inside(`const out = { jump: 0, tail: 0, ticks: 0, best: 0, stage: 0, long: 0, ms: 0, frames: 0 }, near = (a, b) => { const d = Math.abs(a - b) % 20; return Math.min(d, 20 - d); }, dist = (p, q) => Math.hypot(near(p.x, q.x), near(p.y, q.y));
            snakeSetMode('${mode}'); const end = performance.now() + 5000;
            while (performance.now() < end) { resetSnakeGame(); snakeGameRunning = true; snakeMoving = true;
                for (let n = 0; n < 6000 && !snakeDying && performance.now() < end; n++) {
                    const goal = snakeBigFood || snakeFood, taken = new Set(snakeBody.slice(0, -1).map(c => snakeKey(c.x, c.y))), seen = new Map([[snakeKey(snakeBody[0].x, snakeBody[0].y), null]]), q = [[snakeBody[0], null]]; let first = null, any = null;
                    for (let i = 0; i < q.length && !first; i++) for (const d of SNAKE_DIRS) { const c = snakeStepCell(q[i][0], d); if (!c.ok) continue; const k = snakeKey(c.x, c.y); if (seen.has(k) || taken.has(k)) continue; seen.set(k, 1); const f = q[i][1] || d; any = any || f; if (c.x === goal.x && c.y === goal.y) { first = f; break; } q.push([c, f]); }
                    const d = first || any; if (d) { snakeDirQueue = []; snakeQueueDir(d); }
                    const was = snakeSpine(1), stage = snakeStageIdx; snakeTick(); out.ticks++;
                    if (!snakeDying && stage === snakeStageIdx) { const now = snakeSpine(0); out.jump = Math.max(out.jump, dist(was[0], now[0])); out.tail = Math.max(out.tail, dist(was[was.length - 1], now[now.length - 1])); }
                    if (n % 6 === 0) { const t0 = performance.now(); drawSnakeGame(Math.random(), 0.016); out.ms += performance.now() - t0; out.frames++; } }
                out.best = Math.max(out.best, snakeScore); out.long = Math.max(out.long, snakeMaxLength); out.stage = Math.max(out.stage, snakeStagesCleared); snakeDying = snakeGameRunning = false; }
            resetSnakeGame(); return out;`);
        ok(mode + ': neither end of the body jumps between ticks', r.jump < 0.01 && r.tail < 0.01, [r.jump, r.tail]); console.log(`    ${r.ticks} ticks, best ${r.best}, longest ${r.long}, stages cleared ${r.stage}, ${(r.ms / r.frames).toFixed(2)} ms a drawing`);
    }
};

const tasbih = async ({ ev, inside, click, ok, sleep }) => {
    await ev("window.switchGame('prayer')"); await sleep(150); const n = () => inside("return { n: prayerCount, kept: lsInt('prayerCount'), show: document.getElementById('prayer-count-display').textContent, sub: document.getElementById('prayer-round').textContent, hdr: document.getElementById('prayer-hdr-count').textContent, raf: tsb.raf, reset: document.getElementById('prayer-reset').textContent }");
    for (let i = 0; i < 5; i++) await click('.prayer-panel', 0.3 + i * 0.1, 0.4); await sleep(700); let c = await n(); ok('five taps anywhere on it are five, and it comes to rest', c.n === 5 && c.kept === 5 && c.show === '5' && c.sub === '5 of 33' && !c.raf, c);
    await inside("for (let i = 0; i < 28; i++) prayerIncrement(); return 1"); await sleep(1600); c = await n(); ok('33 is a round', c.sub === 'Round 1 complete' && c.hdr === '1' && !c.raf, c);
    await click('#prayer-controls .snake-btn'); await sleep(60); c = await n(); ok('undo takes one back', c.n === 32 && c.sub === '32 of 33', c);
    await click('#prayer-reset'); await sleep(60); c = await n(); ok('reset asks first', c.n === 32 && /\?/.test(c.reset), c); await click('#prayer-reset'); await sleep(60); c = await n(); ok('and then does it', c.n === 0 && c.kept === 0 && c.reset === 'Reset', c);
    c = await inside("const rec = v => { applyPlayerRecordToLocal({ prayerCount: v, gameBests: {}, gameModeBests: {}, totalXP: 0, achievements: [] }); return prayerCount; }; return [rec(30), rec(400)]"); ok('the cloud does not bring back what was reset, but does bring more', c[0] === 0 && c[1] === 400, c);
};

const PARTS = { breakout: ['Breakout', breakout], snake: ['Snake', snake], tasbih: ['Tasbih', tasbih] }, pick = PARTS[process.argv[2]];
if (pick) play(...pick);
else (async () => {
    const run = part => new Promise(done => require('child_process').execFile(process.execPath, [__filename, part], (e, out) => { process.stdout.write(out); done(e ? 1 : 0); }));
    const bad = await Promise.all([run('breakout'), run('snake').then(async a => a + await run('tasbih'))]); process.exit(bad.some(Boolean) ? 1 : 0);
})();
