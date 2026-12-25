    // ═══════════════════════════════════════════════════════════════════
    // SNAKE: RULES
    // ═══════════════════════════════════════════════════════════════════
    // 20 × 20 cells. The three modes differ only in their edges and obstacles (snakeApplyRules). Picture and loop: snake-ui.js.
    let snakeCanvas, snakeCtx, snakeAnimFrame = null;
    let snakeBody = [{ x: 10, y: 10 }], snakeLeft = null;      // head first; the cell the tail left in the last tick (null: it grew)
    let snakeDir = { x: 0, y: 0 }, snakeDirQueue = [];         // the turns to come, see snakeQueueDir
    let snakeFood = { x: 15, y: 15 }, snakeBigFood = null;     // the golden bite: { x, y, left: moves until it goes }
    let snakeScore = 0, snakePendingGrowth = 0, snakeFoodsSinceBig = 0;
    let snakeBulges = [];                                      // [{ pos, size }]: what was swallowed, on its way to the tail
    let snakeGameRunning = false, snakeGamePaused = false;
    let snakeMoving = false, snakeMoved = false;               // the first arrow is in; the body has made a step (there is one to draw)
    let snakeDying = false, snakeDeathT = 0, snakeEnd = null;  // the end being played, for how many ms; how it ended
    let snakeTickInterval = 190, snakeAccumulatorMs = 0;

    let snakeMode = 'walled', snakeStageIdx = 0, snakeStageEaten = 0;
    let snakeStagesCleared = 0, snakeBigEaten = 0, snakeMaxLength = 1;                  // this run
    let snakeWrap = { left: false, right: false, top: false, bottom: false }, snakeWalls = new Set();       // "x,y"

    const snakeGridSize = 20, SNAKE_START_LEN = 4, SNAKE_MIN_RUNWAY = 4;
    // The golden bite: worth 3 points and 3 segments, there for 45 moves (moves, not seconds: as far at any speed), at least 3 foods apart.
    const SNAKE_BIG_FOOD_TICKS = 45, SNAKE_BIG_FOOD_CHANCE = 0.22, SNAKE_BIG_FOOD_VALUE = 3, SNAKE_BIG_MIN_GAP = 3;
    const SNAKE_DEATH_MS = 950;
    // One up whenever scoring changes: every synced record carries it.
    const SNAKE_RULESET_VERSION = 2;

    const SNAKE_MODES = ['endless', 'walled', 'levels'];
    const SNAKE_MODE_META = {
        endless: { icon: 'endless', label: 'Endless', desc: 'Edges wrap around' },
        walled:  { icon: 'walled',  label: 'Walled',  desc: 'Walls are lethal' },
        levels:  { icon: 'levels',  label: 'Levels',  desc: '12 designed stages' }
    };
    const snakeModeHtml = (meta, text) => attIcon(meta.icon) + ' ' + text;

    // Which edges lead to the other side instead of killing: 'all' | 'lr' | 'tb' | 'none'.
    const snakeWrapFlags = spec => { const across = spec === 'all' || spec === 'lr', upDown = spec === 'all' || spec === 'tb'; return { left: across, right: across, top: upDown, bottom: upDown }; };

    // Walls as runs, both ends in it: ['h', y, x0, x1], ['v', x, y0, y1]. snake-verify.js floods every stage: no sealed pocket, or food in it could not be reached.
    const SNAKE_STAGES = [
        { name: 'Open Road', goal: 5, wrap: 'all', walls: [] },
        { name: 'The Gate', goal: 6, wrap: 'lr', walls: [['v', 10, 0, 7], ['v', 10, 12, 19]] },
        { name: 'Crossroads', goal: 7, wrap: 'lr', walls: [['h', 10, 1, 7], ['h', 10, 12, 18], ['v', 10, 1, 7], ['v', 10, 12, 18]] },
        { name: 'Pillars', goal: 7, wrap: 'all', walls: [['v', 5, 4, 8], ['v', 14, 4, 8], ['v', 5, 11, 15], ['v', 14, 11, 15]] },
        { name: 'Corridor', goal: 8, wrap: 'tb', walls: [['h', 6, 1, 18], ['h', 13, 1, 18]] },
        { name: 'Chambers', goal: 8, wrap: 'none', walls: [['v', 9, 0, 7], ['v', 9, 12, 19], ['h', 9, 0, 7], ['h', 9, 12, 19]] },
        { name: 'Zigzag', goal: 9, wrap: 'lr', walls: [['h', 4, 0, 13], ['h', 9, 6, 19], ['h', 14, 0, 13]] },
        { name: 'The Combs', goal: 9, wrap: 'tb', walls: [['v', 3, 0, 12], ['v', 8, 7, 19], ['v', 13, 0, 12], ['v', 17, 7, 19]] },
        { name: 'Diamond', goal: 10, wrap: 'all', walls: [['h', 5, 7, 12], ['h', 14, 7, 12], ['v', 6, 7, 12], ['v', 13, 7, 12]] },
        { name: 'The Lattice', goal: 10, wrap: 'lr', walls: [['h', 3, 2, 6], ['h', 3, 13, 17], ['h', 9, 2, 6], ['h', 9, 13, 17], ['h', 15, 2, 6], ['h', 15, 13, 17]] },
        { name: 'Bottleneck', goal: 11, wrap: 'tb', walls: [['v', 6, 0, 8], ['v', 6, 11, 19], ['v', 13, 0, 8], ['v', 13, 11, 19]] },
        // The gaps at 9 and 10 have to stay: closed, the middle could not be reached.
        { name: 'The Vault', goal: 12, wrap: 'none', walls: [['h', 4, 4, 8], ['h', 4, 11, 15], ['h', 15, 4, 8], ['h', 15, 11, 15], ['v', 4, 5, 8], ['v', 4, 11, 14], ['v', 15, 5, 8], ['v', 15, 11, 14], ['h', 9, 8, 11], ['h', 10, 8, 11]] }
    ];

    const snakeKey = (x, y) => x + ',' + y;
    function snakeExpandWalls(runs) {
        const set = new Set();
        (runs || []).forEach(([kind, at, from, to]) => { for (let i = from; i <= to; i++) set.add(kind === 'h' ? snakeKey(i, at) : snakeKey(at, i)); });
        return set;
    }

    // The one place where edges and obstacles count: the next cell, or { ok: false }.
    function snakeStepCell(from, dir, wrap = snakeWrap, walls = snakeWalls) {
        const N = snakeGridSize; let x = from.x + dir.x, y = from.y + dir.y;
        if ((x < 0 && !wrap.left) || (x >= N && !wrap.right) || (y < 0 && !wrap.top) || (y >= N && !wrap.bottom)) return { ok: false };
        x = (x + N) % N; y = (y + N) % N;
        return walls.has(snakeKey(x, y)) ? { ok: false } : { ok: true, x, y };
    }
    function snakeApplyRules() {
        const stage = snakeMode === 'levels' ? SNAKE_STAGES[snakeStageIdx] : { wrap: snakeMode === 'endless' ? 'all' : 'none' };
        snakeWrap = snakeWrapFlags(stage.wrap); snakeWalls = snakeExpandWalls(stage.walls);
    }

    // ── The start ──
    const SNAKE_DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
    // The cells one after another in a direction, n at most, until a wall, an edge or a cell in taken.
    function snakeWalk(from, dir, n, taken) {
        const out = [];
        for (let c = from; out.length < n; out.push(c)) { const s = snakeStepCell(c, dir); if (!s.ok || taken.has(snakeKey(s.x, s.y))) break; c = { x: s.x, y: s.y }; taken.add(snakeKey(c.x, c.y)); }
        return out;
    }
    // On the free cell with the most room nearest the middle, facing where most cells are clear: then as long as fits. (A short snake
    // before open ground can be played, a whole one before a wall cannot.) The facing is snakeDir from the start: no first key turns it round.
    function snakeSpawn() {
        const mid = (snakeGridSize - 1) / 2; let head = { x: 0, y: 0 }, top = -Infinity;
        for (let y = 0; y < snakeGridSize; y++) for (let x = 0; x < snakeGridSize; x++) {
            if (snakeWalls.has(snakeKey(x, y))) continue;
            const v = SNAKE_DIRS.filter(d => snakeStepCell({ x, y }, d).ok).length * 100 - Math.abs(x - mid) - Math.abs(y - mid); if (v > top) { top = v; head = { x, y }; }
        }
        return SNAKE_DIRS.map(dir => {
            const taken = new Set([snakeKey(head.x, head.y)]), tail = snakeWalk(head, { x: -dir.x, y: -dir.y }, SNAKE_START_LEN - 1, taken);
            return { dir, body: [head, ...tail], rank: snakeWalk(head, dir, SNAKE_MIN_RUNWAY, taken).length * 100 + tail.length };
        }).reduce((a, b) => (b.rank > a.rank ? b : a));
    }
    // A board with a fresh snake on it; what was scored stays.
    function snakePlace() {
        snakeApplyRules(); const s = snakeSpawn(); snakeBody = s.body; snakeDir = s.dir;
        snakeDirQueue = []; snakeBulges = []; snakeLeft = snakeBigFood = null; snakeMoving = snakeMoved = false;
        snakePendingGrowth = snakeStageEaten = snakeAccumulatorMs = 0; snakeTickInterval = snakeGetInterval(); spawnFood();
    }

    // ── Storage ──
    // A best is only ever raised, and the cloud brings it back: a wrong one goes by raising its mode's number here, which clears it on every PC.
    const SNAKE_RESET_FLAGS = { endless: 0, walled: 0, levels: 0 }, snakeResetFlagKey = mode => 'snakeReset_' + mode + '_' + SNAKE_RESET_FLAGS[mode];
    const snakeModeInvalidated = mode => SNAKE_RESET_FLAGS[mode] > 0 && !!localStorage.getItem(snakeResetFlagKey(mode));
    function snakeLoadHighScores() {
        // Without the modes' own bests: the one from before them, which was played with walls.
        const raw = lsJSON('snakeHighScores', null) || { walled: lsInt('snakeHighScore') }, out = {};
        SNAKE_MODES.forEach(m => { out[m] = snakeModeInvalidated(m) ? 0 : parseInt(raw[m], 10) || 0; }); return out;
    }
    // snakeHighScore stays the best of all: the cloud and the badges read it.
    function snakeSaveHighScores(scores) {
        localStorage.setItem('snakeHighScores', JSON.stringify(scores));
        const best = Math.max(...SNAKE_MODES.map(m => scores[m] || 0)); if (best > lsInt('snakeHighScore')) localStorage.setItem('snakeHighScore', String(best));
    }
    const snakeModeBest = mode => snakeLoadHighScores()[mode] || 0, snakeLoadLevelsBest = () => lsInt('snakeLevelsBest');
    function snakeMigrateStorage() {
        SNAKE_MODES.filter(m => SNAKE_RESET_FLAGS[m] > 0 && !snakeModeInvalidated(m)).forEach(m => { localStorage.setItem(snakeResetFlagKey(m), '1'); snakeSaveHighScores(snakeLoadHighScores()); });
        if (!localStorage.getItem('snakeHighScores')) snakeSaveHighScores(snakeLoadHighScores());
        localStorage.setItem('snakeRulesetVer', String(SNAKE_RULESET_VERSION));
    }

    function snakeSetMode(mode) {
        if (!SNAKE_MODES.includes(mode)) return snakeMode;
        snakeMode = userPreferences.snakeMode = mode; savePreferences(); resetSnakeGame(); return mode;
    }
    const cycleSnakeMode = () => snakeSetMode(SNAKE_MODES[(SNAKE_MODES.indexOf(snakeMode) + 1) % SNAKE_MODES.length]);

    // ── Input ──
    // Up to two turns wait, so that ↑ and ← within one tick both count. Each is checked against the one before it: never straight back.
    function snakeQueueDir(nd) {
        const prev = snakeDirQueue[snakeDirQueue.length - 1] || snakeDir;
        if (snakeDirQueue.length < 2 && !(prev.x === nd.x && prev.y === nd.y) && !(prev.x === -nd.x && prev.y === -nd.y)) snakeDirQueue.push(nd);
    }
    const SNAKE_KEYS = { ArrowRight: 0, d: 0, D: 0, ArrowLeft: 1, a: 1, A: 1, ArrowDown: 2, s: 2, S: 2, ArrowUp: 3, w: 3, W: 3 };
    function handleSnakeKeyPress(e) {
        const nd = SNAKE_DIRS[SNAKE_KEYS[e.key]]; if (!nd || snakeGamePaused || snakeDying || gkNotOurs(e)) return;
        // An arrow is another run for ten seconds after the last; later it scrolls the page again.
        if (!snakeGameRunning) { if (!snakeEnd || performance.now() - snakeEnd.at > 10000) return; startSnakeGame(); }
        e.preventDefault?.();
        // Any arrow but the one straight back sets it off, the forward one too, which as a turn would be none.
        if (nd.x !== -snakeDir.x || nd.y !== -snakeDir.y) snakeMoving = true;
        snakeQueueDir(nd);
    }
    function handleSnakeVisibility() { if (document.hidden && snakeGameRunning && !snakeGamePaused) pauseSnakeGame(); }

    // Ms a cell: from 14 points on the ramp it always had, before that never as slow as it used to start; in Levels by the stage.
    const snakeGetInterval = () => snakeMode === 'levels' ? gkClamp(260 - snakeStageIdx * 14, 80, 190) : gkClamp(300 - snakeScore * 8, 60, 190);

    // ── A run ──
    function startSnakeGame() {
        if (snakeGameRunning) return;
        if (snakeEnd) resetSnakeGame();
        snakeGameRunning = true; snakeWake(); sfxPlay('ready');
    }
    function pauseSnakeGame() { if (!snakeGameRunning || snakeDying) return; snakeGamePaused = !snakeGamePaused; snakeWake(); }
    // Levels starts at stage 1 again: all twelve in one run means one run.
    function resetSnakeGame() {
        cancelAnimationFrame(snakeAnimFrame);
        snakeScore = snakeStageIdx = snakeStagesCleared = snakeBigEaten = snakeFoodsSinceBig = snakeDeathT = 0;
        snakeGameRunning = snakeGamePaused = snakeDying = false; snakeEnd = null;
        snakePlace(); snakeMaxLength = snakeBody.length; snakeFresh();
    }
    // Away from the panel: a run that was just ending still counts.
    function leaveSnakeGame() {
        if (snakeDying) try { snakeFinalizeDeath(); } catch (_) {}
        cancelAnimationFrame(snakeAnimFrame); snakeGameRunning = snakeGamePaused = false;
        document.removeEventListener('keydown', handleSnakeKeyPress); document.removeEventListener('visibilitychange', handleSnakeVisibility);
        toggleSnakeSkinTray(false);
    }

    // ── Food ──
    function snakeFreeCells() {
        const taken = new Set(snakeBody.map(s => snakeKey(s.x, s.y))), cells = []; if (snakeBigFood) taken.add(snakeKey(snakeBigFood.x, snakeBigFood.y));
        for (let y = 0; y < snakeGridSize; y++) for (let x = 0; x < snakeGridSize; x++) if (!snakeWalls.has(snakeKey(x, y)) && !taken.has(snakeKey(x, y))) cells.push({ x, y });
        return cells;
    }
    // False on a full board, which is won: Levels goes on to the next stage, the others end there, and so does the tick that asked.
    function spawnFood() {
        const cells = snakeFreeCells();
        if (!cells.length) { if (snakeMode === 'levels') snakeAdvanceStage(); else snakeGameOver('cleared'); return false; }
        snakeFood = cells[Math.floor(Math.random() * cells.length)]; snakeFoodT = 0; return true;
    }
    function snakeMaybeSpawnBigFood() {
        if (snakeBigFood || snakeFoodsSinceBig < SNAKE_BIG_MIN_GAP || Math.random() > SNAKE_BIG_FOOD_CHANCE) return;
        const cells = snakeFreeCells().filter(c => c.x !== snakeFood.x || c.y !== snakeFood.y); if (!cells.length) return;
        snakeBigFood = { ...cells[Math.floor(Math.random() * cells.length)], left: SNAKE_BIG_FOOD_TICKS }; snakeFoodsSinceBig = 0;
    }
    function snakeAdvanceStage() {
        snakeStagesCleared++; if (snakeStageIdx + 1 > snakeLoadLevelsBest()) localStorage.setItem('snakeLevelsBest', String(snakeStageIdx + 1));
        if (snakeStageIdx >= SNAKE_STAGES.length - 1) { snakeGameOver('conquered'); return; }
        snakeStageIdx++; snakePlace(); snakeStageUp(); updateSnakeScoreDisplay();
    }

    // ── A tick ──
    function snakeTick() {
        if (snakeGamePaused || snakeDying) return;
        if (snakeDirQueue.length) { snakeDir = snakeDirQueue.shift(); snakeMoving = true; }
        if (!snakeMoving) return;
        const head = snakeStepCell(snakeBody[0], snakeDir); if (!head.ok) { snakeGameOver('wall'); return; }
        const eats = head.x === snakeFood.x && head.y === snakeFood.y, eatsBig = !!snakeBigFood && head.x === snakeBigFood.x && head.y === snakeBigFood.y;
        // The tail moves out of its cell in this very tick, unless it grows: following it is allowed.
        const solid = eats || eatsBig || snakePendingGrowth > 0 ? snakeBody.length : snakeBody.length - 1;
        if (snakeBody.some((s, i) => i < solid && s.x === head.x && s.y === head.y)) { snakeGameOver('self'); return; }

        snakeBody.unshift({ x: head.x, y: head.y }); snakeMoved = true;
        if (eats || eatsBig) {
            const worth = eatsBig ? SNAKE_BIG_FOOD_VALUE : 1;
            snakeScore += worth; snakePendingGrowth += worth; snakeStageEaten++; snakeBulges.push({ pos: 0, size: eatsBig ? 1 : 0 }); snakeAte(head, eatsBig);
            if (eatsBig) { snakeBigFood = null; snakeBigEaten++; }
            else { snakeFoodsSinceBig++; if (!spawnFood()) return; snakeMaybeSpawnBigFood(); }
        }
        if (snakePendingGrowth > 0) { snakePendingGrowth--; snakeLeft = null; } else snakeLeft = snakeBody.pop();
        snakeMaxLength = Math.max(snakeMaxLength, snakeBody.length);
        snakeBulges.forEach(b => { b.pos++; }); snakeBulges = snakeBulges.filter(b => b.pos < snakeBody.length);
        if (snakeBigFood && !eats && --snakeBigFood.left <= 0) snakeBigFood = null;
        if (!eats && !eatsBig) return;
        updateSnakeScoreDisplay(); snakeTickInterval = snakeGetInterval();
        if (snakeMode === 'levels' && snakeStageEaten >= SNAKE_STAGES[snakeStageIdx].goal) snakeAdvanceStage();
    }

    // ── The end ──
    // It is played first (SNAKE_DEATH_MS); the score and the XP follow in snakeFinalizeDeath. won: the board or all stages cleared.
    function snakeGameOver(cause) {
        if (snakeDying) return;
        snakeDying = true; snakeDeathT = 0; snakeDirQueue = []; snakeEnd = { cause, won: cause === 'cleared' || cause === 'conquered', at: 0 };
        sfxPlay(snakeEnd.won ? 'won' : 'crash', 0); updateSnakePlayButton();
    }
    function snakeFinalizeDeath() {
        snakeDying = snakeGameRunning = false; cancelAnimationFrame(snakeAnimFrame);
        // More than the best before it: as much is no record.
        const scores = snakeLoadHighScores(), high = snakeScore > scores[snakeMode]; if (high) { scores[snakeMode] = snakeScore; snakeSaveHighScores(scores); }
        snakeEnd = Object.assign(snakeEnd || {}, { high, at: performance.now() });
        updateSnakeScoreDisplay(); updateSnakePlayButton();
        // Stages cleared, not reached: only those are kept (snakeLevelsBest), so that every badge can be given again from it.
        awardGameXP('snake', { score: snakeScore, isHighScore: high, mode: snakeMode, stagesCleared: snakeStagesCleared, bigEaten: snakeBigEaten, maxLength: snakeMaxLength, allStages: snakeStagesCleared >= SNAKE_STAGES.length });
        drawSnakeGame();
    }
