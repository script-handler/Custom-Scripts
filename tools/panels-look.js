// Pictures of the small panels (Snake, Breakout, Tetris, the tasbih) in the REAL widget, on one sheet: to judge the art, not a suite.
//   node tools/panels-look.js [out.png] [--only=snake,breakout,tetris,tasbih] [--themes=glassmorphic,liquid,…] [--scheme=dark] [--scale=2] [--match=part of a scene's name]
// One hidden browser on the stand-in portal (aim-dev/host-run.js boot), lowest priority; anything thrown is printed.
const fs = require('fs'), path = require('path'), os = require('os');
const { boot, sleep } = require('../aim-dev/host-run');
try { os.setPriority(19); } catch (_) {}
const arg = (k, d) => (process.argv.find(a => a.startsWith('--' + k + '=')) || '=' + d).split('=')[1];
const OUT = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(os.tmpdir(), 'panels.png'));
const ONLY = arg('only', 'snake,breakout,tetris,tasbih').split(','), THEMES = arg('themes', 'glassmorphic').split(','), SCALE = +arg('scale', 1), COLS = +arg('cols', 4);
// Each scene: the panel, what to call it, what to do in the page (inside the widget's scope), ms to wait before the picture.
const LEVEL = n => "resetBreakoutGame(); startBreakoutGame(); brkS.level = " + n + "; brkBuild(); brkS.born = 2;", HOLD = "cancelAnimationFrame(brkS.raf); brkDraw(0.016);";
// A stack from rows of digits (the kind, . for none), a piece over it.
const WELL = (rows, kind, more) => "resetTetrisGame(); startTetrisGame(); cancelAnimationFrame(tetS.raf); " + JSON.stringify(rows.split(' ')) + ".forEach((r, i, a) => { tetS.grid[20 - a.length + i] = [...r].map(c => c === '.' ? null : +c); }); tetNext(" + kind + "); tetS.next = [4, 0, 2, 5]; " + (more || '') + "; tetS.p && Object.assign(tetS.p, { X: tetS.p.x, Y: tetS.p.y }); for (let i = 0; i < 30; i++) { const q = tetS.p && [tetS.p.X, tetS.p.Y]; tetDraw(0.016); }";
const STACK = '.......... 22......33 122....334 1100.5554. 11666.5440 0366622440 0336.22110 0035522110 0555.33440 6663322.44';
const LAY = (mode, cells, dir, more) => "snakeSetMode('" + mode + "'); startSnakeGame(); cancelAnimationFrame(snakeAnimFrame); snakeMoving = snakeMoved = true; snakeSkinTime = 0.2; snakeFoodT = 1; const cells = " + cells + "; snakeBody = cells.slice(0, -1); snakeLeft = cells[cells.length - 1]; snakeDir = " + dir + "; " + (more || '') + "; drawSnakeGame(0.5, 0.001);";
const LONG = "[[12,4],[12,5],[12,6],[11,6],[10,6],[9,6],[8,6],[7,6],[6,6],[6,7],[6,8],[6,9],[7,9],[8,9],[9,9],[10,9],[11,9],[12,9],[13,9],[14,9],[14,10],[14,11],[14,12],[13,12],[12,12],[11,12],[10,12],[10,13],[10,14],[9,14],[8,14],[7,14],[6,14]].map(([x, y]) => ({ x, y }))";
const SCENES = [
    ['breakout', 'before the start', '', 200],
    ['breakout', 'level 1, in play', LEVEL(1) + "brkS.balls = [-0.6, 0.3, 0.8].map((a, i) => { const b = { x: 120 + i * 50, y: 300 - i * 20, tail: [] }; brkAim(b, a); return b; }); brkS.fx = { wide: 5, laser: 7, slow: 3 }; for (let i = 0; i < 36; i++) { brkS.balls.forEach(b => { if (b.y > 320) b.dy = -Math.abs(b.dy); }); brkStep(0.016); brkDraw(0.016); } brkS.drops = [{ x: 90, y: 250, id: 'life' }, { x: 280, y: 214, id: 'blast' }]; brkS.combo = 5; " + HOLD],
    ['breakout', 'level 2, on fire', LEVEL(2) + "brkS.balls = [{ x: 200, y: 260, tail: [] }]; brkAim(brkS.balls[0], 0.35); brkS.fx = { fire: 5 }; for (let i = 0; i < 26; i++) { brkStep(0.016); brkDraw(0.016); } " + HOLD],
    ['breakout', 'level 4', LEVEL(4) + "brkS.wall[13].hp = 1; " + HOLD], ['breakout', 'level 3, launch', LEVEL(3) + "brkS.held = 1; " + HOLD], ['breakout', 'level 8', LEVEL(8) + HOLD],
    ['breakout', 'game over', LEVEL(6) + "brkS.score = 4820; brkS.lives = 1; brkS.balls = []; brkStep(0.016);", 1300], ['breakout', 'paused', LEVEL(5) + "brkPause(true)"],
    ['snake', 'before the start', "snakeSetMode('walled')", 200],
    ['snake', 'walled, long, about to bite', LAY('walled', LONG, '{ x: 0, y: -1 }', "snakeFood = { x: 12, y: 3 }; snakeBigFood = { x: 16, y: 5, left: 30 }; snakeBulges = [{ pos: 9, size: 1 }]")],
    ['snake', 'endless, over the edge, ruby', "userXP.achievements = Object.keys(ACHIEVEMENTS); userPreferences.snakeSkin = 'ruby';" + LAY('endless', "Array.from({ length: 13 }, (_, i) => ({ x: (2 - i + 20) % 20, y: 8 }))", '{ x: 1, y: 0 }', "snakeFood = { x: 8, y: 12 }")],
    ['snake', 'levels 4, sapphire', "userPreferences.snakeSkin = 'sapphire';" + LAY('levels', "[[9,17],[8,17],[7,17],[6,17],[5,17],[4,17],[3,17],[3,16],[3,15],[3,14],[3,13],[3,12]].map(([x, y]) => ({ x, y }))", '{ x: 1, y: 0 }', "snakeStageIdx = 3; snakeStageEaten = 4; snakeApplyRules(); snakeFood = { x: 10, y: 9 }")],
    ['snake', 'levels 12, gold', "userPreferences.snakeSkin = 'gold';" + LAY('levels', LONG.replace('[12,4],', '').replace(/\[(\d+),(\d+)\]/g, (_, x, y) => '[' + x + ',' + (+y + 3) + ']'), '{ x: 0, y: -1 }', "snakeStageIdx = 11; snakeStageEaten = 2; snakeApplyRules(); snakeFood = { x: 2, y: 2 }")],
    ['snake', 'prism', "userPreferences.snakeSkin = 'prism';" + LAY('endless', LONG, '{ x: 0, y: -1 }', "snakeFood = { x: 16, y: 15 }")],
    ['snake', 'hit the wall', "userPreferences.snakeSkin = 'emerald';" + LAY('walled', "[[19,9],[18,9],[17,9],[16,9],[15,9],[14,9],[13,9],[12,9],[11,9],[10,9]].map(([x, y]) => ({ x, y }))", '{ x: 1, y: 0 }', "snakeGameOver('wall'); snakeDeathT = 420; for (let i = 0; i < 12; i++) drawSnakeGame(1, 0.016)")],
    ['snake', 'game over', "snakeSetMode('walled'); startSnakeGame(); snakeScore = 23; snakeMaxLength = 27; snakeGameOver('wall');", 1300],
    ['snake', 'a new stage', "snakeSetMode('levels'); startSnakeGame(); snakeAdvanceStage(); snakeAdvanceStage();", 500],
    ['tetris', 'before the start', '', 200], ['tetris', 'an empty well', WELL('..........', 1, "tetS.kept = 3; tetS.swapped = true; tetS.p.y = 13")],
    ['tetris', 'level 1', WELL(STACK, 2, "tetS.p.x = 4; tetS.p.y = 4; tetS.lines = 4; tetBoard()")],
    ['tetris', 'level 2, piece at the left', WELL(STACK, 0, "tetTurn(1); tetS.p.x = -1; tetS.p.y = 2; tetS.level = 2; tetS.lines = 17; tetS.kept = 6; tetS.score = 3400; tetBoard()")],
    ['tetris', 'level 3, dropped', WELL('6......... 66.....33. 116.4.3322 1144455522 .144500022', 0, "tetS.level = 3; tetS.kept = 1; tetTurn(1); tetS.p.x = 5; tetS.p.y = 1; tetS.p.X = 5; tetDrop(); tetS.streak.t = -0.1; tetS.p = null; tetS.streak.t = -2.2")],
    ['tetris', 'four rows', WELL('.......... ..2......1 .222.55311 .466655331 .466155331 .000066633 .223344551', 0, "tetS.level = 4; tetS.lines = 36; tetTurn(1); tetS.p.x = -2; tetDrop(); if (tetS.clear) { tetS.clear.t = 0.35; tetS.word.t = 0.18; } tetS.streak = null")],
    ['tetris', 'full at the top', WELL(Array.from({ length: 19 }, (_, i) => '0123456012'.slice(i % 5) + '....'.slice(0, i % 5)).map(r => (r + '..........').slice(0, 10)).join(' '), 3, "tetS.over = 0.55; tetS.p = null")],
    ['tetris', 'game over', WELL(STACK, 3, "tetS.score = 12600; tetS.lines = 34; tetEnd(); tetS.over = 1.4; tetS.on = false")], ['tetris', 'paused', WELL(STACK, 3, "tetPause(true)")],
    ['tasbih', '0', "prayerCount = 0; updatePrayerDisplay();", 700], ['tasbih', '12', "prayerCount = 12; updatePrayerDisplay();", 700], ['tasbih', '1,020, a bead on its way', "prayerCount = 1020; initPrayerCounter(); prayerCount = 1020; tsb.at = prayerSlot(1020) - 0.5; prayerDraw(); updatePrayerDisplay = updatePrayerDisplay; document.getElementById('prayer-count-display').textContent = '1,020'; document.getElementById('prayer-round').textContent = '30 of 33';", 100],
];

(async () => {
    const { send, ev, errors, proc } = await boot({ gpu: true, probe: '\nwindow.__in = code => eval(code);\n' });
    await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 1100, deviceScaleFactor: SCALE, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: arg('scheme', 'dark') }] });
    for (let i = 0; i < 100 && !await ev("typeof window.switchGame === 'function'"); i++) await sleep(100);
    const inside = code => ev(`window.__in(${JSON.stringify('(() => {' + code + '\n})()')})`), shots = [], px = [];
    for (const theme of THEMES) {
        await inside(`userPreferences.displayTheme = '${theme}'; userPreferences.gameModeHidden = true; applyPreferences(); applyGameMode();`); await sleep(500);
        for (const [panel, name, code, wait] of SCENES.filter(s => ONLY.includes(s[0]) && s[1].includes(arg('match', '')))) {
            await ev(`window.switchGame('${panel === 'tasbih' ? 'prayer' : panel}')`); await sleep(120);
            try { await inside(code); } catch (e) { console.log('✗ ' + name + ': ' + e.message.slice(0, 400)); }
            await sleep(wait || 100);
            const r = await ev("(() => { const b = document.querySelector('.snake-game-container').getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; })()");
            const p = await send('Page.captureScreenshot', { format: 'png', clip: { x: r[0], y: r[1], width: r[2], height: r[3], scale: 1 } });
            px.push(await ev("[...document.querySelectorAll('.snake-game-container canvas')].filter(c => c.clientWidth).map(c => c.width + '/' + Math.round(c.clientWidth * devicePixelRatio)).join()"));
            shots.push([theme + ' · ' + name, p.result.data]);
        }
    }
    await send('Emulation.setDeviceMetricsOverride', { width: COLS * 400 + 20, height: 900, deviceScaleFactor: SCALE, mobile: false });
    const tree = await send('Page.getFrameTree');
    await send('Page.setDocumentContent', { frameId: tree.result.frameTree.frame.id, html: `<body style="margin:0;padding:10px;background:#20222c;display:grid;grid-template-columns:repeat(${COLS},1fr);gap:10px;font:12px sans-serif;color:#ccc">` + shots.map(([n, d]) => `<figure style="margin:0"><figcaption style="padding:2px 0 4px">${n}</figcaption><img style="width:100%" src="data:image/png;base64,${d}"></figure>`).join('') });
    await sleep(400);
    if (process.argv.includes('--px')) console.log('canvas pixels: ' + px.join(', '));
    const h = await ev('document.body.scrollHeight'), s = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: COLS * 400 + 20, height: h, scale: 1 } });
    fs.writeFileSync(OUT, Buffer.from(s.result.data, 'base64'));
    console.log(shots.length + ' pictures → ' + OUT); if (errors.length) console.log('✗ thrown:\n' + [...new Set(errors)].slice(0, 5).join('\n'));
    await send('Browser.close').catch(() => {}); setTimeout(() => process.exit(errors.length ? 1 : 0), 400);
})().catch(e => { console.log('✗ ' + e.stack); process.exit(1); });
