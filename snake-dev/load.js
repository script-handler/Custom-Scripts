// Shared loader: evaluates snake-core.js + snake-ui.js as one unit and hands
// back their internals. Both files are indented blocks of the userscript's IIFE
// body, so they have no exports of their own — wrapping them in a Function is
// what makes the same source both drop-in-able and testable.
//
// Concatenation order mirrors how the block is inserted:
//   snake-core.js  state, modes, stages, rules, food, growth, scoring
//   snake-ui.js    skins, geometry, rendering, animation, lifecycle
const fs   = require('fs');
const path = require('path');

const DEFAULT_PREFS = { gameFps: 60, snakeMode: 'walled', snakeSkin: 'emerald' };

// What the engine takes from the widget: the game kit and the two safe readers of localStorage, as they stand there.
function hostParts() {
    const src = fs.readFileSync(path.join(__dirname, '..', 'AttendanceTimeCheckerPlus.js'), 'utf8').replace(/\r\n/g, '\n');
    const part = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); if (a < 0 || b < 0) throw new Error('not in the widget: ' + from); return src.slice(a, b); };
    return part('    // ═══ GAME KIT', '    // ═══ END GAME KIT') + part('    function lsJSON(', '    // TODAY') + part('    function lsInt(', '    // A whole number kept');
}

function source() {
    return [hostParts()].concat(['snake-core.js', 'snake-ui.js']
        .map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')))
        .join('\n\n');
}

// Minimal browser surface. Nothing here tries to be faithful — the tests drive
// snakeTick and drawSnakeGame directly rather than through real frames.
function stubEnvironment(store) {
    const noop = () => {};
    const canvas = {
        width: 368, height: 368,
        getContext: () => new Proxy({}, {
            get: (t, k) => {
                if (k === 'canvas') return canvas;
                if (k === 'createLinearGradient' || k === 'createRadialGradient') {
                    return () => ({ addColorStop: noop });
                }
                if (k === 'measureText') return () => ({ width: 10 });
                return noop;
            },
            set: () => true
        })
    };

    global.localStorage = {
        _s: store || {},
        getItem(k) { return Object.prototype.hasOwnProperty.call(this._s, k) ? this._s[k] : null; },
        setItem(k, v) { this._s[k] = String(v); },
        removeItem(k) { delete this._s[k]; },
        clear() { this._s = {}; }
    };

    global.document = {
        hidden: false,
        getElementById: id => (id === 'snake-canvas' ? canvas : null),
        addEventListener: noop,
        removeEventListener: noop,
        createElement: tag => tag === 'canvas' ? { width: 1, height: 1, getContext: canvas.getContext } : ({ set textContent(v) { this._t = v; }, get innerHTML() { return this._t || ''; } })
    };

    if (typeof global.performance !== 'object') global.performance = { now: () => 0 };
    if (typeof global.requestAnimationFrame !== 'function') {
        global.requestAnimationFrame = () => 1;
        global.cancelAnimationFrame  = noop;
    }

    Object.assign(global, { window: global, addEventListener: noop, devicePixelRatio: 1, matchMedia: () => ({ matches: false }), ResizeObserver: class { observe() {} },
        attIcon: () => '', attDrawIcon: noop, updateGameScoreBtn: noop, toggleGameLeaderboard: noop, sfxPlay: noop });

    global.userPreferences = Object.assign({}, DEFAULT_PREFS);
    global.savePreferences = noop;
    global.userXP = { achievements: [] };
    global.ACHIEVEMENTS = {
        snakeEndless:   { name: 'Round Trip',    desc: 'Score 40+ in Endless mode' },
        snakeWalled:    { name: 'Wallflower',    desc: 'Score 40+ in Walled mode' },
        snakeGourmand:  { name: 'Gourmand',      desc: 'Eat 10 golden bites in one run' },
        snakeCampaign:  { name: 'Pathfinder',    desc: 'Clear stage 6 in Levels mode' },
        snakeConqueror: { name: 'Grand Serpent', desc: 'Clear all 12 stages in one run' },
        snakeLong:      { name: 'Long Boy',      desc: 'Reach a length of 60 segments' }
    };
    global.escapeHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    global.getFrameInterval = () => 16.67;
    global.awardGameXP = (type, perf) => { global.__lastXP = { type, perf }; };
    global.__lastXP = null;
}

module.exports = function load(opts) {
    opts = opts || {};
    stubEnvironment(opts.store);
    if (opts.prefs) Object.assign(global.userPreferences, opts.prefs);
    if (opts.achievements) global.userXP.achievements = opts.achievements.slice();

    return new Function(source() + `
        return {
            SNAKE_MODES, SNAKE_MODE_META, SNAKE_STAGES, SNAKE_SKINS,
            SNAKE_BIG_FOOD_TICKS, SNAKE_BIG_FOOD_VALUE, SNAKE_BIG_MIN_GAP,
            SNAKE_DEATH_MS, SNAKE_RULESET_VERSION, SNAKE_WALL_PX, snakeGridSize,

            snakeKey, snakeExpandWalls, snakeWrapFlags, snakeStepCell, snakeApplyRules, snakeSpawn, snakeFreeCells,
            snakeQueueDir, snakeGetInterval, snakeTick, spawnFood, snakeMaybeSpawnBigFood, snakeBigFoodRemaining, snakeAdvanceStage,
            snakeGameOver, snakeFinalizeDeath, leaveSnakeGame, snakeSetMode, cycleSnakeMode, snakeLoadHighScores, snakeSaveHighScores,
            snakeModeBest, snakeMigrateStorage, snakeLoadLevelsBest, resetSnakeGame, startSnakeGame, pauseSnakeGame, initSnakeGame,
            handleSnakeKeyPress, handleSnakeVisibility,

            snakeSkinUnlocked, snakeActiveSkinId, snakeSetSkin, snakeSegmentColors, snakeBoardMetrics, snakeBulgeScale, snakeBiteOpen,
            snakeSpine, snakeTaper, snakeTwice, drawSnakeGame, snakeRenderLoop, snakeSwatchStyle,
            renderSnakeSkinTray, toggleSnakeSkinTray, updateSnakeScoreDisplay,

            get mode()        { return snakeMode; },
            set mode(v)       { snakeMode = v; },
            get body()        { return snakeBody; },
            set body(v)       { snakeBody = v; },
            get food()        { return snakeFood; },
            set food(v)       { snakeFood = v; },
            get bigFood()     { return snakeBigFood; },
            set bigFood(v)    { snakeBigFood = v; },
            get dir()         { return snakeDir; },
            set dir(v)        { snakeDir = v; },
            get dirQueue()    { return snakeDirQueue; },
            get score()       { return snakeScore; },
            set score(v)      { snakeScore = v; },
            get pendingGrowth() { return snakePendingGrowth; },
            set pendingGrowth(v) { snakePendingGrowth = v; },
            get bulges()      { return snakeBulges; },
            get walls()       { return snakeWalls; },
            set walls(v)      { snakeWalls = v; },
            get wrap()        { return snakeWrap; },
            set wrap(v)       { snakeWrap = v; },
            get stageIdx()    { return snakeStageIdx; },
            set stageIdx(v)   { snakeStageIdx = v; },
            get stageEaten()  { return snakeStageEaten; },
            set stageEaten(v) { snakeStageEaten = v; },
            get stagesCleared() { return snakeStagesCleared; },
            get bigEaten()    { return snakeBigEaten; },
            get maxLength()   { return snakeMaxLength; },
            get dying()       { return snakeDying; },
            set dying(v)      { snakeDying = v; },
            get deathT()      { return snakeDeathT; },
            set deathT(v)     { snakeDeathT = v; },
            get running()     { return snakeGameRunning; },
            set running(v)    { snakeGameRunning = v; },
            get paused()      { return snakeGamePaused; },
            set paused(v)     { snakeGamePaused = v; },
            get moving()      { return snakeMoving; },
            set moving(v)     { snakeMoving = v; },
            get startLen()    { return SNAKE_START_LEN; },
            get tickInterval() { return snakeTickInterval; },
            set tickInterval(v) { snakeTickInterval = v; },
            set foodsSinceBig(v) { snakeFoodsSinceBig = v; },
            get left()        { return snakeLeft; },
            set moved(v)      { snakeMoved = v; },
            set left(v)       { snakeLeft = v; },
            get end()         { return snakeEnd; },
            set skinTime(v)   { snakeSkinTime = v; }
        };
    `)();
};

module.exports.source = source;
