// Verification for the Snake v2 engine and its integration into
// AttendanceTimeCheckerPlus.js.
//
// The headless half drives the real engine: stage connectivity, the edge rules,
// growth arithmetic, the golden-bite timer. The static half audits the wiring
// the plan says must exist, so a missed switch case or a leaderboard mismatch is
// caught here rather than in the portal.
//
//   node snake-dev/snake-verify.js
const fs   = require('fs');
const path = require('path');
const load = require('./load');

const TARGET = path.join(__dirname, '..', 'AttendanceTimeCheckerPlus.js');
const src = fs.readFileSync(TARGET, 'utf8');

let pass = 0, fail = 0;
const ok = (name, cond, detail) => {
    if (cond) { pass++; console.log('  ✓ ' + name); }
    else { fail++; console.log('  ✗ ' + name + (detail ? ' — ' + detail : '')); }
};
const has  = s => src.indexOf(s) !== -1;
const all  = arr => arr.every(has);
const head = t => console.log('\n── ' + t + ' ' + '─'.repeat(Math.max(0, 44 - t.length)));

const S = load();

// Is every free cell reachable from every other?
function connected(walls, wrap) {
    const N = S.snakeGridSize, free = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!walls.has(S.snakeKey(x, y))) free.push({ x, y });
    const seen = new Set([S.snakeKey(free[0].x, free[0].y)]), queue = [free[0]];
    for (let i = 0; i < queue.length; i++) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = S.snakeStepCell(queue[i], { x, y }, wrap, walls), k = c.ok && S.snakeKey(c.x, c.y); if (k && !seen.has(k)) { seen.add(k); queue.push(c); } }
    return seen.size === free.length;
}

// ═══════════════════════════════════════════════════════════════════════
head('Stage table');

ok('twelve stages', S.SNAKE_STAGES.length === 12, 'got ' + S.SNAKE_STAGES.length);
ok('every stage has a name, goal and wrap rule',
   S.SNAKE_STAGES.every(st => st.name && st.goal > 0 &&
       ['all', 'lr', 'tb', 'none'].indexOf(st.wrap) !== -1));
ok('goals rise monotonically',
   S.SNAKE_STAGES.every((st, i) => i === 0 || st.goal >= S.SNAKE_STAGES[i - 1].goal));
ok('all four wrap rules are used across the campaign',
   new Set(S.SNAKE_STAGES.map(st => st.wrap)).size === 4);

// The one that matters: a stage with a sealed-off pocket is unwinnable the
// moment food spawns inside it, and the player has no way to know why.
S.SNAKE_STAGES.forEach((st, i) => {
    const walls = S.snakeExpandWalls(st.walls);
    const wrap  = S.snakeWrapFlags(st.wrap);
    const label = 'stage ' + (i + 1) + ' "' + st.name + '"';

    const inBounds = [...walls].every(k => {
        const [x, y] = k.split(',').map(Number);
        return x >= 0 && x < S.snakeGridSize && y >= 0 && y < S.snakeGridSize;
    });
    ok(label + ': walls in bounds', inBounds);

    const free = S.snakeGridSize * S.snakeGridSize - walls.size;
    ok(label + ': leaves room to play', free >= 200, free + ' free cells');

    ok(label + ': every free cell reachable',
       connected(walls, wrap));

    // The spawn search runs against live module state, so point it at this stage.
    S.walls = walls; S.wrap = wrap;
    const spawn = S.snakeSpawn().body[0];
    ok(label + ': spawn is not inside a wall',
       !walls.has(S.snakeKey(spawn.x, spawn.y)));
    ok(label + ': spawn has somewhere to go',
       [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]
           .some(d => S.snakeStepCell(spawn, d, wrap, walls).ok));
});

// ═══════════════════════════════════════════════════════════════════════
head('Edge rules');

const noWalls = new Set();
const W = S.snakeGridSize;

ok('Endless wraps all four edges', (() => {
    const w = S.snakeWrapFlags('all');
    const l = S.snakeStepCell({ x: 0, y: 5 },     { x: -1, y: 0 }, w, noWalls);
    const r = S.snakeStepCell({ x: W - 1, y: 5 }, { x: 1,  y: 0 }, w, noWalls);
    const t = S.snakeStepCell({ x: 5, y: 0 },     { x: 0,  y: -1 }, w, noWalls);
    const b = S.snakeStepCell({ x: 5, y: W - 1 }, { x: 0,  y: 1 }, w, noWalls);
    return l.ok && l.x === W - 1 && r.ok && r.x === 0 &&
           t.ok && t.y === W - 1 && b.ok && b.y === 0;
})());

ok('Walled kills at all four edges', (() => {
    const w = S.snakeWrapFlags('none');
    return !S.snakeStepCell({ x: 0, y: 5 },     { x: -1, y: 0 }, w, noWalls).ok &&
           !S.snakeStepCell({ x: W - 1, y: 5 }, { x: 1,  y: 0 }, w, noWalls).ok &&
           !S.snakeStepCell({ x: 5, y: 0 },     { x: 0,  y: -1 }, w, noWalls).ok &&
           !S.snakeStepCell({ x: 5, y: W - 1 }, { x: 0,  y: 1 }, w, noWalls).ok;
})());

ok("'lr' wraps sideways only", (() => {
    const w = S.snakeWrapFlags('lr');
    return S.snakeStepCell({ x: 0, y: 5 }, { x: -1, y: 0 }, w, noWalls).ok &&
          !S.snakeStepCell({ x: 5, y: 0 }, { x: 0, y: -1 }, w, noWalls).ok;
})());

ok("'tb' wraps vertically only", (() => {
    const w = S.snakeWrapFlags('tb');
    return S.snakeStepCell({ x: 5, y: 0 }, { x: 0, y: -1 }, w, noWalls).ok &&
          !S.snakeStepCell({ x: 0, y: 5 }, { x: -1, y: 0 }, w, noWalls).ok;
})());

// v1 allowed head.x === -1 and head.x === snakeGridSize to survive, so with a
// drawn wall the snake passed visibly through the bricks and died a frame later.
ok('no off-grid grace buffer survives', (() => {
    const w = S.snakeWrapFlags('none');
    const step = S.snakeStepCell({ x: 0, y: 0 }, { x: -1, y: 0 }, w, noWalls);
    return step.ok === false;
})());
// Matches the v1 statement, not the comment that documents having removed it.
ok('the host no longer contains the grace-buffer check',
   !/if \(head\.x < -1/.test(src));

ok('interior walls block movement',
   !S.snakeStepCell({ x: 4, y: 4 }, { x: 1, y: 0 },
                    S.snakeWrapFlags('all'), new Set(['5,4'])).ok);

// ═══════════════════════════════════════════════════════════════════════
head('Food and growth');

(function foodChecks() {
    const G = load();
    G.mode = 'walled';
    G.resetSnakeGame();

    // A board with exactly one free cell must land food there, not spin.
    const body = [];
    for (let y = 0; y < W; y++) {
        for (let x = 0; x < W; x++) {
            if (x === W - 1 && y === W - 1) continue;
            body.push({ x, y });
        }
    }
    G.body = body;
    G.bigFood = null;

    G.moving = true;
    const free = G.snakeFreeCells();
    ok('free-cell enumeration finds the last gap',
       free.length === 1 && free[0].x === W - 1 && free[0].y === W - 1);

    G.spawnFood();
    ok('spawnFood lands on the only free cell',
       G.food.x === W - 1 && G.food.y === W - 1);

    // The v1 do…while had no exit here; this is the case that hung the tab.
    G.body = body.concat([{ x: W - 1, y: W - 1 }]);
    let hung = true;
    const timer = setTimeout(() => {}, 0); clearTimeout(timer);
    G.spawnFood();
    hung = false;
    ok('spawnFood terminates on a full board', !hung);
    ok('a full board is reported as cleared, not a crash', G.dying === true);
    ok('spawnFood reports the full board to its caller', G.spawnFood() === false);
})();

// Filling the board by EATING is the path that actually happens in play, and
// it lands mid-tick: spawnFood rebuilds the body (Levels) or ends the
// run, and the growth/pop bookkeeping further down the tick is then stale.
// Falling through popped the freshly respawned single segment and left the body
// empty. The failure was deferred and therefore nasty: snakeAdvanceStage also
// zeroes the direction, so the next tick returned early and the board simply
// rendered with no snake on it — the throw only arrived on the player's next
// keypress, one frame into a stage that already looked broken.
(function boardFilledMidTick() {
    const fillExcept = (gx, gy) => {
        const cells = [];
        for (let y = 0; y < W; y++) {
            for (let x = 0; x < W; x++) {
                if (x === gx && y === gy) continue;
                cells.push({ x, y });
            }
        }
        return cells;
    };

    const G = load();
    G.mode = 'levels';
    G.resetSnakeGame();
    G.walls = new Set();                       // open board so it can actually fill
    G.wrap = G.snakeWrapFlags('all');
    const rest = fillExcept(19, 19).filter(c => !(c.x === 18 && c.y === 19));
    G.body = [{ x: 18, y: 19 }].concat(rest);
    G.dir = { x: 1, y: 0 };
    G.food = { x: 19, y: 19 };
    G.bigFood = null;

    G.moving = true;
    const stageBefore = G.stageIdx;

    let threw = null;
    try { G.snakeTick(); } catch (e) { threw = e; }
    ok('eating the last cell does not throw', threw === null, threw && threw.message);
    ok('the body is never left empty', G.body.length > 0, 'len ' + G.body.length);
    ok('filling the board clears the Levels stage', G.stageIdx === stageBefore + 1);

    let threwRender = null;
    try { G.drawSnakeGame(0.5); } catch (e) { threwRender = e; }
    ok('the new stage renders', threwRender === null, threwRender && threwRender.message);

    // Where the deferred throw actually landed: the first tick with a real
    // direction, i.e. the moment the player presses a key on the new stage.
    G.dir = { x: 1, y: 0 };
    let threw2 = null;
    try { G.snakeTick(); } catch (e) { threw2 = e; }
    ok('the first keypress on the new stage is safe', threw2 === null, threw2 && threw2.message);

    // Outside Levels the same fill ends the run rather than advancing.
    const H = load();
    H.mode = 'endless';
    H.resetSnakeGame();
    const rest2 = fillExcept(19, 19).filter(c => !(c.x === 18 && c.y === 19));
    H.body = [{ x: 18, y: 19 }].concat(rest2);
    H.dir = { x: 1, y: 0 };
    H.food = { x: 19, y: 19 };
    H.bigFood = null;

    H.moving = true;
    let threw3 = null;
    try { H.snakeTick(); } catch (e) { threw3 = e; }
    ok('filling the board outside Levels ends the run cleanly',
       threw3 === null && H.dying === true, threw3 && threw3.message);
    ok('the winning bite still scored', H.score === 1, 'score ' + H.score);
})();

(function growthChecks() {
    const G = load();
    G.mode = 'endless';
    G.resetSnakeGame();
    G.body = [{ x: 5, y: 5 }];
    G.dir = { x: 1, y: 0 };
    G.food = { x: 6, y: 5 };
    G.bigFood = null;

    G.moving = true;
    const before = G.body.length;
    G.snakeTick();
    ok('a normal food grows by exactly 1',
       G.body.length === before + 1, 'len ' + G.body.length);
    ok('a normal food scores 1', G.score === 1, 'score ' + G.score);

    const H = load();
    H.mode = 'endless';
    H.resetSnakeGame();
    H.body = [{ x: 5, y: 5 }];
    H.dir = { x: 1, y: 0 };
    H.food = { x: 18, y: 18 };
    H.bigFood = { x: 6, y: 5, left: 40 };

    H.moving = true;
    H.snakeTick();
    ok('a golden bite scores 3', H.score === H.SNAKE_BIG_FOOD_VALUE, 'score ' + H.score);
    // +1 this tick, +2 still owed — the pending counter is what makes 3× growth
    // work at all; v1's skip-the-pop could only ever grow by one.
    ok('a golden bite owes 2 more segments after the eating tick',
       H.pendingGrowth === 2, 'pending ' + H.pendingGrowth);
    for (let i = 0; i < 2; i++) { H.food = { x: 18, y: 18 }; H.snakeTick(); }
    ok('a golden bite grows by exactly 3 in total',
       H.body.length === 4, 'len ' + H.body.length);
})();

(function tailChecks() {
    const G = load();
    G.mode = 'endless';
    G.resetSnakeGame();
    // Head about to enter the cell the tail is vacating this tick. v1 tested the
    // whole body before pop(), so this was a false death.
    G.body = [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }, { x: 6, y: 5 }];
    G.dir = { x: 1, y: 0 };
    G.food = { x: 18, y: 18 };
    G.bigFood = null;

    G.moving = true;
    G.snakeTick();
    ok('following your own tail is not a death', G.dying === false);

    const H = load();
    H.mode = 'endless';
    H.resetSnakeGame();
    H.body = [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 6 }, { x: 5, y: 6 }, { x: 4, y: 6 }];
    H.dir = { x: 0, y: 1 };   // into segment index 3
    H.food = { x: 18, y: 18 };
    H.bigFood = null;

    H.moving = true;
    H.snakeTick();
    ok('running into the middle of the body is still a death', H.dying === true);
})();

// ═══════════════════════════════════════════════════════════════════════
head('Golden bite timer');

(function bigFoodChecks() {
    const G = load();
    G.mode = 'walled';
    G.resetSnakeGame();

    // It is there for a number of MOVES, so as far at any speed, and a pause costs it nothing.
    G.foodsSinceBig = 99; G.moving = true;
    for (let guard = 0; !G.bigFood && guard < 500; guard++) G.snakeMaybeSpawnBigFood();
    ok('it comes with all its moves', !!G.bigFood && G.bigFood.left === G.SNAKE_BIG_FOOD_TICKS);
    ok('remaining fraction runs 1 → 0', G.snakeBigFoodRemaining(0) === 1 && G.snakeBigFoodRemaining(G.SNAKE_BIG_FOOD_TICKS) === 0);
    G.snakeSetMode('endless'); G.moving = true; G.food = { x: 0, y: 0 }; G.bigFood = { x: 0, y: 1, left: 3 };
    G.snakeTick(); G.paused = true; for (let i = 0; i < 9; i++) G.snakeTick();
    ok('a pause does not use its moves', G.bigFood && G.bigFood.left === 2, JSON.stringify(G.bigFood));
    G.paused = false; G.snakeTick(); ok('there until its last move', !!G.bigFood); G.snakeTick(); ok('and then gone', !G.bigFood);

    // Must never land on the snake, the normal food, or a wall.
    const H = load();
    H.mode = 'levels';
    H.stageIdx = 5;
    H.resetSnakeGame();
    let bad = 0;
    for (let i = 0; i < 300; i++) {
        H.bigFood = null;

        H.moving = true;
        H.foodsSinceBig = 99;
        H.snakeMaybeSpawnBigFood();
        if (!H.bigFood) continue;
        const k = H.snakeKey(H.bigFood.x, H.bigFood.y);
        if (H.walls.has(k)) bad++;
        if (H.bigFood.x === H.food.x && H.bigFood.y === H.food.y) bad++;
        if (H.body.some(s => s.x === H.bigFood.x && s.y === H.bigFood.y)) bad++;
    }
    ok('golden bite never spawns on a wall, food or the snake', bad === 0, bad + ' bad spawns');
})();

// ═══════════════════════════════════════════════════════════════════════
head('Input queue');

(function inputChecks() {
    const G = load();
    G.mode = 'endless';
    G.resetSnakeGame();
    G.dir = { x: 1, y: 0 };
    G.dirQueue.length = 0;

    // v1 kept one nextDirection, so the second press inside a tick was lost.
    G.snakeQueueDir({ x: 0, y: -1 });
    G.snakeQueueDir({ x: -1, y: 0 });
    ok('two turns inside one tick are both kept', G.dirQueue.length === 2);

    G.snakeQueueDir({ x: 0, y: 1 });
    ok('the queue is capped at two', G.dirQueue.length === 2);

    const H = load();
    H.resetSnakeGame();
    H.dir = { x: 1, y: 0 };
    H.dirQueue.length = 0;
    H.snakeQueueDir({ x: -1, y: 0 });
    ok('a direct 180° is rejected', H.dirQueue.length === 0);

    H.snakeQueueDir({ x: 0, y: 1 });
    H.snakeQueueDir({ x: 0, y: -1 });
    ok('a 180° against the QUEUED turn is rejected too', H.dirQueue.length === 1);
})();

// ═══════════════════════════════════════════════════════════════════════
head('Scoring, storage and stages');

(function storageChecks() {
    // A player arriving from v1 has only the legacy scalar key.
    const G = load({ store: { snakeHighScore: '37' } });
    G.snakeMigrateStorage();
    const scores = G.snakeLoadHighScores();
    ok('the legacy score migrates into Walled', scores.walled === 37,
       JSON.stringify(scores));
    ok('the other modes start clean', scores.endless === 0 && scores.levels === 0);

    G.snakeSaveHighScores({ endless: 12, walled: 37, levels: 90 });
    ok('the legacy key becomes the overall best',
       global.localStorage.getItem('snakeHighScore') === '90');
    ok('the ruleset version is stamped',
       global.localStorage.getItem('snakeRulesetVer') === String(G.SNAKE_RULESET_VERSION));
})();

(function highScoreChecks() {
    const G = load({ store: { snakeHighScore: '10', snakeHighScores: '{"endless":0,"walled":10,"levels":0}' } });
    G.mode = 'walled';
    G.resetSnakeGame();
    G.score = 10;                 // exactly ties the record
    G.dying = true;
    G.running = true;
    G.snakeFinalizeDeath();
    // v1 read `score >= high` AFTER raising the record, so a tie paid the
    // new-record bonus forever.
    ok('a tie is not reported as a new high score',
       global.__lastXP && global.__lastXP.perf.isHighScore === false);

    const H = load({ store: { snakeHighScore: '10', snakeHighScores: '{"endless":0,"walled":10,"levels":0}' } });
    H.mode = 'walled';
    H.resetSnakeGame();
    H.score = 11;
    H.dying = true;
    H.running = true;
    H.snakeFinalizeDeath();
    ok('beating the record is reported as a new high score',
       global.__lastXP && global.__lastXP.perf.isHighScore === true);
    ok('the XP payload carries the mode', global.__lastXP.perf.mode === 'walled');
})();

// A one-segment start rendered as a single dot with a face on it — you could
// not tell it was a snake, or which way it pointed, until you had eaten twice.
(function spawnChecks() {
    SNAKE_MODES_CHECK: {
        const G = load();
        ['endless', 'walled', 'levels'].forEach(mode => {
            G.snakeSetMode(mode);
            ok(mode + ': starts as a snake, not a dot',
               G.body.length === 4, 'len ' + G.body.length);
            ok(mode + ': the starting body is contiguous',
               G.body.every((s, i) => i === 0 ||
                   Math.abs(s.x - G.body[i - 1].x) + Math.abs(s.y - G.body[i - 1].y) === 1));
            ok(mode + ': no segment starts inside a wall',
               G.body.every(s => !G.walls.has(G.snakeKey(s.x, s.y))));
            ok(mode + ': no segment is doubled up',
               new Set(G.body.map(s => G.snakeKey(s.x, s.y))).size === G.body.length);
            // The facing is seeded so the 180° guard has something to bite on
            // from the very first press.
            ok(mode + ': starts with a facing', !!(G.dir.x || G.dir.y));
            ok(mode + ': the body trails behind the head',
               G.body[1].x === G.body[0].x - G.dir.x && G.body[1].y === G.body[0].y - G.dir.y);
        });
    }

    // Every authored stage has to be able to seat a full-length snake.
    const H = load();
    H.SNAKE_STAGES.forEach((st, i) => {
        H.mode = 'levels';
        H.stageIdx = i;
        H.resetSnakeGame();
        ok('stage ' + (i + 1) + ' seats a full starting body', H.body.length === 4,
           'len ' + H.body.length);
    });

    // Reversing into your own neck on the first press must be refused.
    const R = load();
    R.snakeSetMode('endless');
    R.dirQueue.length = 0;
    R.snakeQueueDir({ x: -R.dir.x, y: -R.dir.y });
    ok('the first keypress cannot reverse into the starting body',
       R.dirQueue.length === 0);

    // Idle until the player actually steers, even though a facing exists.
    const I = load();
    I.snakeSetMode('endless');
    const head0 = { ...I.body[0] };
    I.snakeTick();
    ok('the snake holds still until the first key',
       I.body[0].x === head0.x && I.body[0].y === head0.y);
    // Perpendicular: queueing the direction it already faces is a no-op, so it
    // would never mark the run as started.
    I.snakeQueueDir({ x: I.dir.y, y: I.dir.x || 1 });
    I.snakeTick();
    ok('and moves once steered',
       I.body[0].x !== head0.x || I.body[0].y !== head0.y);

    // Every spawn must leave room straight ahead. Without it the snake can be
    // placed nose-to-wall, and on a stage that also walls the two turns there
    // is no opening key that doesn't kill you.
    const P = load();
    P.SNAKE_STAGES.forEach((st, i) => {
        P.mode = 'levels';
        P.stageIdx = i;
        P.resetSnakeGame();
        let runway = 0, cur = P.body[0];
        const occupied = new Set(P.body.map(s => P.snakeKey(s.x, s.y)));
        for (let n = 0; n < 4; n++) {
            const step = P.snakeStepCell(cur, P.dir);
            if (!step.ok || occupied.has(P.snakeKey(step.x, step.y))) break;
            cur = { x: step.x, y: step.y };
            occupied.add(P.snakeKey(cur.x, cur.y));
            runway++;
        }
        ok('stage ' + (i + 1) + ' spawns with room straight ahead',
           runway >= 4, runway + ' clear cells');
    });
})();

// The forward key has to start the run. Routing "start" through snakeQueueDir
// meant its no-op guard swallowed it, so only the two turns could begin a run —
// and a stage walled above and below made both of those fatal.
(function openingKeyChecks() {
    const press = key => ({ key, preventDefault() {} });
    const dirKey = d => d.x === 1 ? 'ArrowRight' : d.x === -1 ? 'ArrowLeft'
                      : d.y === 1 ? 'ArrowDown'  : 'ArrowUp';
    const opposite = d => ({ x: -d.x, y: -d.y });

    const G = load();
    G.snakeSetMode('endless');
    G.running = true;
    const facing = { ...G.dir };
    const head0 = { ...G.body[0] };
    G.handleSnakeKeyPress(press(dirKey(facing)));
    ok('the forward key starts the run', G.moving === true);
    G.snakeTick();
    ok('and the snake actually moves forward',
       G.body[0].x === head0.x + facing.x && G.body[0].y === head0.y + facing.y);

    // A straight reversal is not a move, so it must not start anything either.
    const H = load();
    H.snakeSetMode('endless');
    H.running = true;
    H.handleSnakeKeyPress(press(dirKey(opposite(H.dir))));
    ok('the reverse key does not start the run', H.moving === false);
    const hHead = { ...H.body[0] };
    H.snakeTick();
    ok('and the snake stays put', H.body[0].x === hHead.x && H.body[0].y === hHead.y);

    // Both perpendicular turns still work as openings.
    ['left', 'right'].forEach((side, i) => {
        const T = load();
        T.snakeSetMode('endless');
        T.running = true;
        const perp = i === 0 ? { x: T.dir.y, y: -T.dir.x } : { x: -T.dir.y, y: T.dir.x };
        T.handleSnakeKeyPress(press(dirKey(perp)));
        ok('turning ' + side + ' also starts the run', T.moving === true);
    });

    const L = load();
    L.snakeSetMode('endless'); L.running = true; L.handleSnakeKeyPress(press({ ArrowRight: 'd', ArrowLeft: 'a', ArrowDown: 's', ArrowUp: 'w' }[dirKey(L.dir)]));
    ok('W A S D are arrows too', L.moving === true);

    // Other keys must not start it.
    const N = load();
    N.snakeSetMode('endless');
    N.running = true;
    N.handleSnakeKeyPress(press('x'));
    ok('any other key does not start the run', N.moving === false);
    // W A S D with Ctrl are the browser's, and in a text field letters.
    let took = 0; const held = more => Object.assign(press('w'), { preventDefault() { took++; } }, more);
    [{ ctrlKey: true }, { metaKey: true }, { target: { tagName: 'INPUT' } }, { target: { tagName: 'DIV', isContentEditable: true } }].forEach(m => N.handleSnakeKeyPress(held(m)));
    ok('shortcuts and typing stay the page\'s', !took && N.moving === false);

    // After the end an arrow is another run; with none played it is the page's.
    const E = load(), key = press('ArrowUp'); let taken = 0; key.preventDefault = () => { taken++; };
    E.snakeSetMode('walled'); E.handleSnakeKeyPress(key); ok('before a run the arrows scroll the page', !E.running && !taken);
    E.running = true; E.snakeGameOver('wall'); E.snakeFinalizeDeath(); E.handleSnakeKeyPress(key); ok('after one an arrow starts the next', E.running && taken === 1 && E.end === null);
})();

(function stageChecks() {
    const G = load();
    G.mode = 'levels';
    G.resetSnakeGame();
    ok('Levels starts on stage 1', G.stageIdx === 0);

    G.stageEaten = G.SNAKE_STAGES[0].goal;
    const scoreBefore = G.score = 7;
    G.snakeAdvanceStage();
    ok('clearing a stage advances the index', G.stageIdx === 1);
    ok('score carries across the stage boundary', G.score === scoreBefore);
    ok('the stage counter resets', G.stageEaten === 0);
    ok('the new stage layout is loaded',
       G.walls.size === G.snakeExpandWalls(G.SNAKE_STAGES[1].walls).size);
    ok('best stage is persisted', G.snakeLoadLevelsBest() >= 1);

    // A death has to cost the run, or "clear all 12 in one run" is farmable by
    // dying repeatedly on stage 11.
    G.resetSnakeGame();
    ok('reset returns the campaign to stage 1', G.stageIdx === 0);
    ok('reset clears the run stage count', G.stagesCleared === 0);
    ok('the furthest stage still survives a reset', G.snakeLoadLevelsBest() >= 1);

    // Clearing the last stage ends the run rather than running off the table.
    const H = load();
    H.mode = 'levels';
    H.resetSnakeGame();
    H.stageIdx = H.SNAKE_STAGES.length - 1;
    H.snakeAdvanceStage();
    ok('clearing the final stage ends the run', H.dying === true);
    ok('the final stage does not overflow the table',
       H.stageIdx === H.SNAKE_STAGES.length - 1);
})();

(function speedChecks() {
    const G = load();
    G.mode = 'levels';
    G.resetSnakeGame();
    const first = G.snakeGetInterval();
    G.stageIdx = 11;
    const last = G.snakeGetInterval();
    ok('Levels ramps per stage, not per food', last < first, first + 'ms → ' + last + 'ms');
    ok('the final stage is still playable', last >= 80, last + 'ms');

    G.mode = 'endless';
    G.score = 0;  const slow = G.snakeGetInterval();
    G.score = 40; const fast = G.snakeGetInterval();
    ok('open modes ramp per food, never slower than 190 ms a cell', slow === 190 && fast === 60);
    // From 14 points on it is the ramp every score so far was made on: old bests can be compared, and beaten.
    ok('from 14 points on the ramp is the old one', Array.from({ length: 40 }, (_, i) => i + 14).every(n => { G.score = n; return G.snakeGetInterval() === Math.max(60, 300 - n * 8); }));
})();

// ═══════════════════════════════════════════════════════════════════════
head('Skins');

ok('five skins ship', Object.keys(S.SNAKE_SKINS).length === 5);
ok('emerald is unlocked by default', S.SNAKE_SKINS.emerald.unlock === null);
ok('every other skin names an achievement',
   Object.keys(S.SNAKE_SKINS).filter(k => k !== 'emerald')
       .every(k => typeof S.SNAKE_SKINS[k].unlock === 'string'));
// A skin gated on a key that no longer exists is permanently unobtainable and
// nothing else would report it.
ok('every unlock key exists in ACHIEVEMENTS',
   Object.keys(S.SNAKE_SKINS)
       .filter(k => S.SNAKE_SKINS[k].unlock)
       .every(k => !!global.ACHIEVEMENTS[S.SNAKE_SKINS[k].unlock]));
ok('non-legendary skins have a three-colour preset',
   Object.keys(S.SNAKE_SKINS)
       .filter(k => !S.SNAKE_SKINS[k].legendary)
       .every(k => Array.isArray(S.SNAKE_SKINS[k].colors) && S.SNAKE_SKINS[k].colors.length === 3));
ok('both patterns are used',
   new Set(Object.keys(S.SNAKE_SKINS).map(k => S.SNAKE_SKINS[k].pattern))
       .size >= 3);   // none + dots + stripes

(function skinLockChecks() {
    const G = load({ prefs: { snakeSkin: 'prism' }, achievements: [] });
    ok('a locked skin falls back to emerald', G.snakeActiveSkinId() === 'emerald');
    const H = load({ prefs: { snakeSkin: 'prism' }, achievements: ['snakeConqueror'] });
    ok('an earned skin is selectable', H.snakeActiveSkinId() === 'prism');
    ok('the legendary swatch reuses the widget gradientFlow keyframe',
       H.snakeSwatchStyle('prism').indexOf('gradientFlow') !== -1);
    // The hue must actually move, or "RGB flow" is just a static rainbow.
    H.skinTime = 0;   const a = H.snakeSegmentColors(H.SNAKE_SKINS.prism, 0, 10)[0];
    H.skinTime = 1.5; const b = H.snakeSegmentColors(H.SNAKE_SKINS.prism, 0, 10)[0];
    ok('the legendary hue advances with time', a !== b, a + ' vs ' + b);
    ok('the legendary hue also varies along the body',
       H.snakeSegmentColors(H.SNAKE_SKINS.prism, 0, 10)[0] !==
       H.snakeSegmentColors(H.SNAKE_SKINS.prism, 6, 10)[0]);
})();

// ═══════════════════════════════════════════════════════════════════════
head('Rendering geometry');

(function geometryChecks() {
    // initSnakeGame is what binds snakeCanvas; the metrics are only ever
    // reached from drawSnakeGame, which is guarded on the context existing.
    const G = load({ prefs: { snakeMode: 'walled' } });
    G.initSnakeGame();
    const walled = G.snakeBoardMetrics();
    ok('Walled insets the board for the brick frame', walled.pad === G.SNAKE_WALL_PX);
    // The frame must live in canvas margin: if it consumed grid cells the
    // playfield would shrink and every pre-v2 score would stop being comparable.
    ok('the playfield is still 20 cells wide',
       Math.abs(walled.pad * 2 + walled.cs * G.snakeGridSize - 368) < 0.001);

    G.mode = 'endless';
    G.resetSnakeGame();
    const endless = G.snakeBoardMetrics();
    ok('Endless draws no frame', endless.pad === 0);
    ok('Endless fills the canvas', Math.abs(endless.cs * G.snakeGridSize - 368) < 0.001);

    // The body as it is drawn: points in cells, head first, running on past an edge instead of crossing the board.
    G.snakeSetMode('endless');
    const near = (a, b) => Math.abs(a - b) < 1e-6, gaps = pts => Math.max(...pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y)));
    G.body = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }]; G.left = { x: 7, y: 10 }; G.moved = true;
    const at = f => { const p = G.snakeSpine(f); return [p[0], p[p.length - 1]]; };
    ok('the head starts the tick at its cell before', near(at(0)[0].x, 9)); ok('is between the two in the middle', near(at(0.5)[0].x, 9.5)); ok('and on the new one at the end', near(at(1)[0].x, 10));
    ok('the tail comes after by as much', near(at(0)[1].x, 7) && near(at(0.5)[1].x, 7.5) && near(at(1)[1].x, 8));
    G.left = null; ok('while it grows the tail stays', near(at(0)[1].x, 8) && near(at(1)[1].x, 8));

    G.body = [{ x: 0, y: 5 }, { x: 19, y: 5 }, { x: 18, y: 5 }]; G.left = { x: 17, y: 5 };
    ok('over an edge there is no gap and no way across the board', gaps(G.snakeSpine(0.5)) < 0.3);
    ok('what reaches over an open edge is drawn on both sides, over a wall it is not', G.snakeTwice(0.2, 0.6, true).join() === '0,20' && G.snakeTwice(19.8, 0.6, true).join() === '0,-20' && G.snakeTwice(0.2, 0.6, false).join() === '0' && G.snakeTwice(9, 0.6, true).join() === '0');
    G.body = [{ x: 6, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 6 }, { x: 5, y: 7 }, { x: 5, y: 8 }]; G.left = { x: 5, y: 9 };
    const bend = G.snakeSpine(1);
    ok('a turn is a curve: it cuts the corner, by less than a quarter cell', bend.every(p => Math.hypot(p.x - 5, p.y - 5) > 0.05) && Math.min(...bend.map(p => Math.hypot(p.x - 5, p.y - 5))) < 0.25);

    G.body = [{ x: 9, y: 9 }]; ok('nothing swallowed, nothing swollen', G.snakeBulgeScale(0, 0) === 1);
    // The tail thins, the middle does not: a body thinner all along looks like a worm.
    ok('only the neck and the last few cells taper', G.snakeTaper(2, 20) === 1 && G.snakeTaper(10, 20) === 1 && G.snakeTaper(19, 20) < 0.5 && G.snakeTaper(18, 20) < 1 && G.snakeTaper(0, 20) > 0.6);
})();

(function deathChecks() {
    const G = load();
    G.mode = 'walled';
    G.resetSnakeGame();
    G.running = true;
    G.body = [{ x: 0, y: 5 }, { x: 1, y: 5 }, { x: 2, y: 5 }];
    G.dir = { x: -1, y: 0 };
    G.moving = true;
    G.snakeTick();
    ok('hitting the wall enters the death animation', G.dying === true);
    ok('the run is still marked running during the animation', G.running === true);
    ok('death does not award XP until the animation finishes',
       global.__lastXP === null);
    G.deathT = G.SNAKE_DEATH_MS;
    G.snakeFinalizeDeath();
    ok('XP is awarded once the animation finishes', global.__lastXP !== null);
    global.__lastXP = null; const Q = load(); Q.snakeSetMode('walled'); Q.running = true; Q.score = 5; Q.snakeGameOver('wall'); Q.leaveSnakeGame();
    ok('leaving the panel while it ends still counts the run', global.__lastXP && global.__lastXP.perf.score === 5 && !Q.running && !Q.dying);
})();

// ═══════════════════════════════════════════════════════════════════════
head('Render smoke');

// The stub context swallows every draw call, so this proves nothing about how
// the board looks — but it does prove every path executes without throwing,
// which is the failure mode that would blank the panel in the portal.
(function renderSmoke() {
    const draw = (label, setup) => {
        const G = load();
        G.initSnakeGame();
        try { setup(G); G.drawSnakeGame(0.5); ok('renders: ' + label, true); }
        catch (e) { ok('renders: ' + label, false, e.message); }
    };

    draw('Endless, idle',        G => { G.snakeSetMode('endless'); });
    draw('Walled, idle',         G => { G.snakeSetMode('walled'); });
    draw('Levels stage 1',       G => { G.snakeSetMode('levels'); });
    draw('Levels mid-campaign',  G => { G.snakeSetMode('levels'); G.stageIdx = 7; G.resetSnakeGame(); });
    draw('long body, moving',    G => {
        G.snakeSetMode('endless');
        G.body = Array.from({ length: 40 }, (_, i) => ({ x: 10, y: (5 + i) % 20 }));
        G.dir = { x: 0, y: 1 };
    });
    draw('mouth open on food',   G => {
        G.snakeSetMode('endless');
        G.body = [{ x: 5, y: 5 }];
        G.dir = { x: 1, y: 0 };
        G.food = { x: 6, y: 5 };
    });
    draw('golden bite on board', G => {
        G.snakeSetMode('walled');
        G.bigFood = { x: 8, y: 8, left: 12 };
    });
    draw('mid-death',            G => { G.snakeGameOver('wall'); G.deathT = 500; });
    draw('a board cleared',      G => { G.snakeGameOver('cleared'); G.deathT = 500; });
    draw('the result',           G => { G.running = true; G.snakeGameOver('self'); G.snakeFinalizeDeath(); });
    draw('paused overlay',       G => { G.running = true; G.paused = true; });
    draw('stage banner',         G => { G.snakeSetMode('levels'); G.stageEaten = 5; G.snakeAdvanceStage(); });

    // Every skin has to survive a frame, including the legendary's hue path.
    Object.keys(S.SNAKE_SKINS).forEach(id => {
        const G = load({ prefs: { snakeSkin: id }, achievements: Object.keys(global.ACHIEVEMENTS) });
        G.initSnakeGame();
        try {
            G.body = Array.from({ length: 12 }, (_, i) => ({ x: 4 + i, y: 9 }));
            G.dir = { x: 1, y: 0 };
            G.skinTime = 2.4;
            G.drawSnakeGame(0.5);
            ok('renders: skin "' + id + '"', true);
        } catch (e) { ok('renders: skin "' + id + '"', false, e.message); }
    });

    // The tray builds its own markup; a throw here empties the panel silently.
    Object.keys(S.SNAKE_SKINS).forEach(id => {
        try {
            const css = S.snakeSwatchStyle(id);
            ok('swatch style for "' + id + '"', typeof css === 'string' && css.length > 10);
        } catch (e) { ok('swatch style for "' + id + '"', false, e.message); }
    });
})();

// ═══════════════════════════════════════════════════════════════════════
head('Host integration — engine block');

ok('the block is sentinel-wrapped',
   has('// ═══ SNAKE ENGINE — generated from snake-dev/, do not edit here ═══') &&
   has('// ═══ END SNAKE ENGINE ═══'));

const wantBlock = ['snake-core.js', 'snake-ui.js']
    .map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')
                .replace(/\r\n/g, '\n').replace(/\n+$/, ''))
    .join('\n\n');
ok('the integrated engine is byte-identical to the tested source',
   src.replace(/\r\n/g, '\n').indexOf(wantBlock) !== -1);

ok('no snake state is left scattered outside the block',
   !/^\s{4}let snake = \[/m.test(src) &&
   !/^\s{4}let food = \{/m.test(src) &&
   !/^\s{4}let direction = \{/m.test(src) &&
   !/^\s{4}let nextDirection = \{/m.test(src));
ok('the dead snakeCellSize constant is gone', !has('snakeCellSize'));
ok('the unprefixed gameOver() is gone', !/function gameOver\(\)/.test(src));

head('Host integration — lifecycle');

ok('cleanupCurrentGame leaves Snake by its own way out', /case 'snake':\s*leaveSnakeGame\(\);\s*break;/.test(src));
ok('which detaches both listeners', /function leaveSnakeGame\(\)[\s\S]{0,500}?removeEventListener\('keydown', handleSnakeKeyPress\)[\s\S]{0,200}?removeEventListener\('visibilitychange', handleSnakeVisibility\)/.test(src));
ok('GAME_PANELS still has a snake entry',
   /snake: \{ el: 'snake-canvas', icon: 'g-snake', title: 'Snake', start: \(\) => initSnakeGame\(\) \}/.test(src));
ok('all snake window bridges defined',
   ['snakePlayPause', 'resetSnake', 'cycleSnakeModeBtn', 'toggleSnakeSkinTrayBtn']
       .every(b => has('window.' + b + ' =')));
ok('the shared leaderboard bridges are defined',
   has('window.openGameLeaderboard =') && has('window.closeGameLeaderboard ='));
// The overlay element is shared by every panel, so it has to close on a switch
// or it would hang over the next game's board.
ok('switching games closes the shared overlay',
   /function cleanupCurrentGame\(\)[\s\S]{0,320}?toggleGameLeaderboard\(gameLbOpen, false\)/.test(src));

head('Host integration — panel');

ok('mode and skin buttons present',
   all(['id="snake-mode-btn"', 'window.cycleSnakeModeBtn()',
        'window.toggleSnakeSkinTrayBtn()']));
ok('scoreboard carries the mode chip', has('id="snake-mode-chip"'));
// Best/Score are no longer two loose labels; they live inside the button that
// opens this mode's leaderboard. Four chips in a ~340px header wrapped onto
// three lines and stranded the title.
ok('score and best are folded into the leaderboard button',
   has("gameScoreBtn('snake', 'snake-high-score', 'snake-current-score')"));
ok('the score button opens the in-game leaderboard',
   has("onclick=\"window.openGameLeaderboard('${g}')\""));
ok('the in-game leaderboard overlay exists', has('id="game-lb-overlay"'));
ok('the overlay reuses the panel row builder, not a second copy',
   has('function lbBoardRowsHtml(') &&
   /lbBoardRowsHtml\(game, mode\)/.test(src));
// The stage readout rides the mode chip. Drawn on the canvas it sat top-left,
// inside the playfield the snake spawns in and travels through, so it covered
// the gameplay it was describing.
ok('the separate stage chip is gone from the header', !has('id="snake-stage-chip"'));
ok('nothing draws a stage label onto the playfield',
   !/snakeDrawStageHud/.test(src) && /else if \(snakeGameRunning && !snakeMoving/.test(src));
ok('the mode chip carries the stage in Levels',
   /snakeMode === 'levels'[\s\S]{0,300}?mode\.innerHTML = snakeModeHtml\(meta, 'Stage '/.test(src));
ok('skin tray element present', has('id="snake-skin-tray"'));
ok('skin tray styled', all(['.snake-skin-card', '.snake-skin-swatch', '.snake-skin-grid']));
ok('the result is drawn on the board, no box over it', !has('snake-game-over') && /snakeEnd && !snakeDying\) gkCard\(/.test(src));

head('Host integration — achievements and XP');

const SNAKE_ACH = ['snakeEndless', 'snakeWalled', 'snakeGourmand',
                   'snakeCampaign', 'snakeConqueror', 'snakeLong'];
ok('all six achievements defined', SNAKE_ACH.every(k => has(k + ':')));
ok('all six have an XP value',
   SNAKE_ACH.every(k => new RegExp(k + ':\\s*\\d+').test(src)));
ok('checkGameAchievements reads the new payload fields',
   /snake: \{[\s\S]{0,600}?p\.bigEaten[\s\S]{0,200}?p\.maxLength/.test(src));
const reval = src.slice(src.indexOf('function revalidateAchievements('), src.indexOf('function checkGameAchievements('));
ok('revalidateAchievements can restore the two mode achievements', /snakeEndless:/.test(reval) && /snakeWalled:/.test(reval));
ok('per-run achievements are NOT retroactively granted', !/snakeGourmand:|snakeLong:/.test(reval));
ok('awardGameXP is mode-aware',
   /case 'snake': \{[\s\S]{0,1400}?stagesCleared/.test(src));

head('Host integration — leaderboard');

// The old table carried eight emoji game columns; they are gone, and the
// colspan must have shrunk with them or the empty state spans the wrong width.
const th = (src.match(/<th title="[^"]+">/g) || []).length;
const td = (src.match(/<td class="lb-score">/g) || []).length;
const colspan = (src.match(/colspan="(\d+)" class="lb-empty"/) || [])[1];
ok('no per-game columns remain in the main table', th === 0 && td === 0,
   th + ' headers, ' + td + ' cells');
// Derived from the header, not a literal: naming the number here is how the
// colspan drifted a column wide from the table it spans.
const thead = (src.match(/<thead><tr>[\s\S]*?<\/tr><\/thead>/) || [''])[0];
// `<th[ >]` so the enclosing `<thead>` isn't counted as a column.
const mainCols = (thead.match(/<th[ >]/g) || []).length;
// The roster is player rows now (AchPopover), so the one table left is a game board: its
// empty state spans the cells of one of its rows.
const boardFn = (src.match(/function lbBoardRowsHtml\([\s\S]*?\n    \}/) || [''])[0];
const boardCells = ((boardFn.match(/<tr class=[\s\S]*?<\/tr>/) || [''])[0].match(/<td[ >]/g) || []).length;
ok("the roster has no table, and a board's empty state spans its row",
   mainCols === 0 && boardCells > 0 && Number(colspan) === boardCells,
   'colspan=' + colspan + ', board row has ' + boardCells + ' cells, roster header ' + mainCols);
// gameModeBests is authoritative once present, so a key sourced from a
// lazily-seeded store would erase that game rather than fall back.
ok('pool bests are collected via the seeding loader, not the raw key',
   /const poolModes = loadPoolWinsByMode\(\)/.test(src));
ok('snakeCampaign is gated on stages CLEARED, matching its backfill',
   /snakeCampaign: \(p\.stagesCleared \|\| 0\) >= 6/.test(src));
ok('the board registry exists', has('const LB_BOARDS'));
ok('every game has a board', ['snake', 'tetris', 'breakout', 'typist', 'aim', 'pool', 'ludo']
   .every(g => new RegExp('\\b' + g + ':\\s*\\{[^}]*label:').test(src)));
ok('the range ranks its times low first, its points high', /lower: \{ alley: true, loop: true, depot: true, draw: true \}/.test(src));
// The per-game boards used to be a section appended under the Leaderboard
// panel, which stretched the whole widget taller than the games beside it.
// They now open over each game's own board and cost the panel no height.
ok('the leaderboard panel no longer appends a board section',
   !has('renderLbBoardSection') && !has('bindLbBoardSelectors') &&
   !has('id="lb-board-select"') && !has('data-lb-board='));
ok('the leaderboard is the left-column panel: player rows that carry their achievements (AchPopover)',
   /function renderMiniBoard\(\) \{[\s\S]*?class="ws-row[\s\S]*?data-ach-keys=/.test(src) && !has('id="leaderboard-panel"'));

// Every ranked game needs a button, or its board is unreachable now that the
// panel section is gone.
const LB_GAMES = ['snake', 'tetris', 'breakout', 'typist', 'aim', 'pool', 'ludo'];
LB_GAMES.forEach(g => {
    ok(g + ' has a scoreboard button wired to its board',
       has("${gameScoreBtn('" + g + "'"));
});
// The overlay must follow the mode actually being played, not a remembered
// preference that may have drifted from it.
ok('the overlay reads the live mode for every multi-mode game',
   /function gameLbMode\(game\)[\s\S]{0,500}?return snakeMode[\s\S]{0,200}?return gameMods\.aim\.now\(\)\.mode[\s\S]{0,400}?gameMods\.pool\.now\(\)/.test(src));
// Career-win games have no per-frame scoreboard function to hang off, and
// Ludo's lives inside the byte-identical engine block and can't be edited.
// Pool's button is filled by pool-game.js (poolRefreshScoreBtn): the tier being played.
ok('win-count buttons are refreshed from outside the engine block',
   /function refreshGameScoreBtn\(game\)[\s\S]{0,500}?ludoTierWins\([\s\S]{0,300}?gameMods\.pool\.score\(\)/.test(src));
// The button opens a board; it has to show that board's number. Showing the
// all-time total beside a per-tier ranking is how the two disagree.
ok('the Ludo button counts the tier it opens, not every win ever',
   /function refreshGameScoreBtn\(game\)[\s\S]{0,400}?ludoTierWins\(gameLbMode\('ludo'\)\)/.test(src));
ok('and refreshed when a match ends', /refreshGameScoreBtn\(gameType\)/.test(src));

// The overlay used to show exactly one board — whichever mode was being played.
// Ludo's four difficulty boards would otherwise only be reachable by changing a
// settings dropdown, which is a poor way to ask "how do I rank on hard?".
ok('the overlay carries a tab per mode', has('function gameLbTabsHtml(game, active)') &&
   has('window.setGameLeaderboardMode'));
ok('the tabs are rendered above the table',
   /function renderGameLeaderboard\(game\)[\s\S]{0,1600}?gameLbTabsHtml\(game, mode\)[\s\S]{0,120}?lbBoardRowsHtml\(game, key\)/.test(src));
ok('only a real mode of the open game can be selected',
   /setGameLeaderboardMode = \(mode\)[\s\S]{0,320}?cfg\.modes\[mode\][\s\S]{0,80}?return;/.test(src));
// A hand-picked board is for comparing, not a preference. Left set, it would
// quietly outlive the mode switch it was meant to survive — which is the exact
// drift gameLbMode reads live state to avoid.
ok('opening the overlay clears any hand-picked board',
   /function toggleGameLeaderboard\([\s\S]{0,700}?gameLbModeOverride = null;[\s\S]{0,80}?renderGameLeaderboard\(game\)/.test(src));
ok('the live board is marked so it is clear where a win lands',
   has('game-lb-live') && /m === live \? ' — playing now' : ''/.test(src));
// The old label pairs are what the button replaced.
ok('the old "Best: …" label pairs are gone',
   !/textContent = 'Best: '/.test(src) && !has('High Score: 0'));

// Rewriting eight scoreboard functions means reaching into eight games' state,
// and a plausible-but-wrong variable name throws a ReferenceError the moment
// that panel opens — which no static grep for structure would notice. Assert
// every identifier the new scoreboard code reads is actually declared.
[
    // The shooting range and pool are files of their own (tools/games.js): gameMods has the ones that are there.
    ['gameMods', 'const'], ['RG_PAR', 'const'],
    // Keystorm (typist-dev/) keeps its state in ksS.
    ['ksS', 'const'],
    ['tetrisScore', 'let'], ['tetrisLines', 'let'], ['tetrisLevel', 'let'],
    ['tetrisHighScore', 'let'], ['brkS', 'const'], ['snakeMode', 'let'],
].forEach(([name]) => {
    ok('scoreboard state "' + name + '" is declared',
       new RegExp('(?:let|const|var)\\s+' + name + '\\b').test(src));
});
['loadPoolWinsByMode', 'ludoLoadWins']
    .forEach(fn => ok('scoreboard helper "' + fn + '" is defined',
                      new RegExp('function\\s+' + fn + '\\b|const \\[' + fn + '\\b').test(src)));
ok('collectGameModeBests exists', has('function collectGameModeBests()'));
ok('the snapshot carries gameModeBests and the ruleset version',
   /gameModeBests: collectGameModeBests\(\)/.test(src) && has('rulesetVersion'));
// gameBests.snake must stay a scalar: older clients still in the wild send one,
// and turning it into an object is what would let the merge silently mangle it.
ok('gameBests.snake is still a scalar',
   /snake:\s+lsInt\('snakeHighScore'\)/.test(src));
// One definition plus two call sites: buildPlayerSnapshot and lbOwnEntry (the
// board row lbRegister and lbSync share). A pasted copy is how a new synced
// field half-ships.
const gmbSites = (src.match(/collectGameModeBests\(\)/g) || []).length;
ok('both gameModeBests call sites (snapshot + the board row)',
   gmbSites === 3, 'found ' + gmbSites + ' (expected 1 definition + 2 calls)');
ok('restore merges the per-mode blob', has('applySnakeModeBests') || has('gmb'));
ok('pool wins are split by mode', has('poolWinsByMode'));

head('Leaderboard board values (behavioural)');

// What the widget keeps of the range: which boards there are, which rank by points.
const RANGE_STAYS = fs.readFileSync(path.join(__dirname, '../aim-dev/range-stay.js'), 'utf8').replace(/\r\n/g, '\n') + '\n';

// lbBoardValue decides what number each row shows and is the subtlest piece of
// the restructure: it has to serve both v2 records and players who have never
// run this build. Lift it out of the host and actually run it rather than
// grepping for its shape.
(function boardValueChecks() {
    // Brace-balanced slice from `start` — regex can't span these safely.
    function block(start) {
        const at = src.indexOf(start);
        if (at === -1) return null;
        let depth = 0, i = src.indexOf('{', at);
        const from = i;
        for (; i < src.length; i++) {
            if (src[i] === '{') depth++;
            else if (src[i] === '}') { depth--; if (depth === 0) break; }
        }
        return src.slice(at, i + 1) + (start.indexOf('function') === 0 ? '' : ';');
    }

    const boards  = block('const LB_BOARDS = ');
    const primary = block('const LB_PRIMARY_MODE = ');
    const rangeKey = src.match(/const rangeKey = m => .*;/);
    const fn      = block('function lbBoardValue(');
    if (!boards || !primary || !rangeKey || !fn) {
        ok('lbBoardValue could be lifted out of the host', false, 'block not found');
        return;
    }
    const lbBoardValue = new Function(RANGE_STAYS + boards + '\n' + primary + '\n' + rangeKey[0] + '\n' + fn +
                                      '\nreturn lbBoardValue;')();

    // A v2 player who has only ever played Levels. Their legacy scalar is the
    // max ACROSS modes, so a per-mode fallback would print 142 under Walled.
    const v2 = {
        gameBests: { snake: 142, tetris: 9000, ludo: 14 },
        gameModeBests: { 'snake:levels': 142, 'snake:levelsStage': 8, 'ludo:cpu': 14 }
    };
    ok('a v2 record reads its own per-mode value',
       lbBoardValue(v2, 'snake', 'levels') === 142);
    ok('a v2 record does not leak one mode into another',
       lbBoardValue(v2, 'snake', 'walled') === 0,
       'got ' + lbBoardValue(v2, 'snake', 'walled'));
    ok('a v2 record still reports mode-less games from gameBests',
       lbBoardValue(v2, 'tetris', null) === 9000);
    ok('the campaign stage is readable alongside the score',
       lbBoardValue(v2, 'snake', 'levelsStage') === 8);
    ok('a single-mode game reads its mode key when present',
       lbBoardValue(v2, 'ludo', null) === 14);

    // A player who has never run this build — without the backfill every board
    // would be empty on day one.
    const v1 = { gameBests: { snake: 37, tetris: 4000, ludo: 9, aim: 510 } };
    ok('a pre-v2 record backfills into the primary mode',
       lbBoardValue(v1, 'snake', 'walled') === 37);
    ok('a pre-v2 record shows nothing for the other modes',
       lbBoardValue(v1, 'snake', 'endless') === 0 &&
       lbBoardValue(v1, 'snake', 'levels') === 0);
    ok('an AimLab score never shows on a range board',
       ['alley', 'loop', 'depot', 'line', 'draw'].every(m => lbBoardValue(v1, 'aim', m) === 0 && lbBoardValue({ gameModeBests: { 'aim:chaos': 510, 'reflex:screen': 198 } }, 'aim', m) === 0));
    ok('a pre-v2 record still reports mode-less games',
       lbBoardValue(v1, 'tetris', null) === 4000);
    ok('a pre-v2 record backfills single-mode Ludo',
       lbBoardValue(v1, 'ludo', null) === 9);

    ok('an empty record reads as no score, not NaN',
       lbBoardValue({}, 'snake', 'walled') === 0 &&
       lbBoardValue({}, 'tetris', null) === 0);

    // The range: times under 'reflex:' (sync.yml keeps the lower of two), the line's points under 'aim:'.
    const shot = { gameModeBests: { 'reflex:rangeAlleyWide': 14320, 'reflex:rangeDepot': 21000, 'aim:rangeLine': 2140, 'reflex:rangeDraw': 612 } };
    ok('the range reads each of its boards from its own key, a course not from the small one\'s',
       lbBoardValue(shot, 'aim', 'alley') === 14320 && lbBoardValue(shot, 'aim', 'line') === 2140 && lbBoardValue(shot, 'aim', 'draw') === 612 && lbBoardValue(shot, 'aim', 'depot') === 0);

    // gameLbMode reads live game state, so the board a player opens always
    // matches the mode they are playing.
    const modeFn = block('function gameLbMode(');
    if (!modeFn) { ok('gameLbMode could be lifted out', false); return; }
    const mk = (snakeMode, rangePick, poolMode, ludoCpuTier, poolCpuTier) => new Function(
        'snakeMode', 'rangePick', 'poolMode', 'ludoCpuTier', 'poolCpuTier',
        'const ludoMode = "cpu2", gameMods = { aim: { now: () => ({ mode: rangePick }) }, pool: { now: () => ({ mode: poolMode, tier: poolCpuTier }) } };\n' + boards + '\n' + modeFn + '\nreturn gameLbMode;')(snakeMode, rangePick, poolMode, ludoCpuTier, poolCpuTier || 'normal');

    const gm = mk('levels', 'depot', 'pvp', 'hard');
    ok('the snake board follows the mode being played', gm('snake') === 'levels');
    ok('the range\'s board follows the course picked', gm('aim') === 'depot');
    ok('the pool board follows the mode being played', gm('pool') === 'pvp');
    ok('a mode-less game reports no mode', gm('tetris') === null);
    ok('an unknown game reports no mode', gm('nope') === null);
    // Pool's CPU board is the tier locked for the frame, as Ludo's is; a tournament has no
    // board of its own, so it shows All-time.
    ok('the pool board follows the CPU tier being played', mk('walled', 'screen', 'cpu', 'hard', 'pro')('pool') === 'pro' &&
       mk('walled', 'screen', 'cpu', 'hard', 'easy')('pool') === 'easy');
    ok('a tournament shows the all-time board, and an unknown tier falls back to it',
       mk('walled', 'screen', 'tour', 'hard', 'pro')('pool') === 'cpu' && mk('walled', 'screen', 'cpu', 'hard', 'adaptive')('pool') === 'cpu');
    ok('9-Ball and Snooker, on pool\'s table, follow it too', mk('walled', 'screen', 'cpu', 'hard', 'pro')('snooker') === 'pro' && mk('walled', 'screen', 'net', 'hard')('nine') === 'online');
    ok('with pool\'s file not there its board is the one it opens on', new Function('const gameMods = {};\n' + boards + '\n' + modeFn + '\nreturn gameLbMode;')()('pool') === 'normal');
    ok('the pool board carries the four tiers, All-time, Hot-seat and Online, pro first',
       Object.keys(new Function(boards + '\nreturn LB_BOARDS;')().pool.modes).join() === 'pro,hard,normal,easy,cpu,pvp,online');

    // Ludo's board follows the CPU tier, which is also what decides where the
    // win is filed — the two read the same variable so they cannot disagree.
    ok('the ludo board follows the tier being played', gm('ludo') === 'hard');
    ok('a tier the boards do not carry falls back rather than blanking',
       mk('walled', 'screen', 'cpu', 'adaptive')('ludo') === 'normal' &&
       mk('walled', 'screen', 'cpu', undefined)('ludo') === 'normal');
    // 'cpu' is the pre-split all-time board. Nothing should ever *play* into it,
    // so gameLbMode must never return it — it is reachable by tab only.
    ok('the all-time board is never the live board',
       ['easy', 'normal', 'hard'].every(t => mk('walled', 'screen', 'cpu', t)('ludo') !== 'cpu'));

    // A landing player has no gameModeBests at all; the backfill is what keeps
    // their board from reading empty.
    ok('a landing player still appears on the primary-mode board',
       lbBoardValue(v1, 'snake', 'walled') === 37);
})();

head('gameModeBests collection (behavioural)');

// gameModeBests is authoritative once present, so a key sourced from a store
// that is only written when its panel is opened would erase that game from its
// board rather than fall back to gameBests.
(function collectChecks() {
    function block(start) {
        const at = src.indexOf(start);
        if (at === -1) return null;
        let depth = 0, i = src.indexOf('{', at);
        for (; i < src.length; i++) {
            if (src[i] === '{') depth++;
            else if (src[i] === '}') { depth--; if (depth === 0) break; }
        }
        return src.slice(at, i + 1);
    }

    const collect = block('function collectGameModeBests(');
    // With the host's safe storage readers, which it calls.
    const loadPool = ['function lsJSON(', 'function lsInt(', 'function loadPoolWinsByMode('].map(block).join('\n');
    if (!collect || !loadPool) {
        ok('collectGameModeBests could be lifted out of the host', false, 'block not found');
        return;
    }

    const QF = 'const QF_CAP = ' + (/QF_CAP = (\d+)/.exec(src) || [])[1] + ';\n' + RANGE_STAYS + src.match(/const rangeKey = m => .*;/)[0] + '\n';      // Quick Fire's cap and the range's keys, which both read
    const run = store => {
        const ls = {
            _s: Object.assign({}, store),
            getItem(k) { return Object.prototype.hasOwnProperty.call(this._s, k) ? this._s[k] : null; },
            setItem(k, v) { this._s[k] = String(v); }
        };
        return new Function('localStorage',
            QF + loadPool + '\n' + collect + '\nreturn collectGameModeBests();')(ls);
    };

    // Upgraded from v1, synced before ever opening the Pool panel.
    const fresh = run({ poolGamesWon: '47', snakeHighScore: '37', ludoGamesWon: '9' });
    ok('pool:cpu is emitted without the Pool panel ever being opened',
       fresh['pool:cpu'] === 47, JSON.stringify(fresh));
    ok('ludo:cpu is emitted from the legacy counter', fresh['ludo:cpu'] === 9);
    ok('Ludo\'s online wins are emitted, and only when there are some', run({ ludoNetRecord: '{"wins":4,"losses":2}' })['ludo:online'] === 4 && fresh['ludo:online'] === undefined);
    // Snake had the same trap as Pool and nobody had noticed: snakeHighScores is
    // only written once the Snake panel has been opened on this build, so a
    // player who upgraded and synced after a game of Pool emitted a
    // gameModeBests with no snake key at all — and that record is authoritative,
    // so their real score fell off the Snake board entirely.
    ok('snake:walled is emitted without the Snake panel ever being opened',
       fresh['snake:walled'] === 37, JSON.stringify(fresh));
    ok('the legacy backfill claims no mode it cannot speak for',
       fresh['snake:endless'] === undefined && fresh['snake:levels'] === undefined);

    const played = run({
        poolWinsByMode: '{"cpu":12,"pvp":3}',
        snakeHighScores: '{"endless":61,"walled":97,"levels":142}',
        snakeLevelsBest: '8',
        rangeBests: '{"wide":1,"alley":14320,"line":2140,"golds":3,"clean":1}'
    });
    ok('per-mode snake bests are collected',
       played['snake:endless'] === 61 && played['snake:walled'] === 97 &&
       played['snake:levels'] === 142);
    ok('the campaign stage is collected', played['snake:levelsStage'] === 8);
    ok('the range\'s bests are collected, times under reflex:, and nothing else of its store',
       played['reflex:rangeAlleyWide'] === 14320 && played['aim:rangeLine'] === 2140 && Object.keys(played).filter(k => /range/i.test(k)).length === 2, JSON.stringify(played));
    ok('the pool split is collected',
       played['pool:cpu'] === 12 && played['pool:pvp'] === 3);
    const tiered = run({ poolWinsByMode: '{"cpu":12,"pvp":3}', poolWinsByTier: '{"easy":2,"normal":0,"hard":5,"pro":1}' });
    ok('pool wins by tier are collected (a tier never won is left out)',
       tiered['pool:easy'] === 2 && tiered['pool:hard'] === 5 && tiered['pool:pro'] === 1 && tiered['pool:normal'] === undefined && tiered['pool:cpu'] === 12);
    ok('a corrupt poolWinsByTier collects nothing rather than throwing', run({ poolWinsByTier: '{nope' })['pool:hard'] === undefined);

    // The restore raises each tier, never lowers one.
    const restoreFn = [block('function applySnakeModeBests('), block('function rangeRaise(')].join('\n');
    if (restoreFn) {
        const restore = (store, gmb) => {
            const ls = { _s: Object.assign({}, store), getItem(k) { return Object.prototype.hasOwnProperty.call(this._s, k) ? this._s[k] : null; }, setItem(k, v) { this._s[k] = String(v); } };
            new Function('localStorage', QF + ['function lsJSON(', 'function lsInt(', 'function lsRaise('].map(block).join('\n') + '\n' + restoreFn + '\nreturn applySnakeModeBests;')(ls)(gmb);
            return ls._s;
        };
        const after = JSON.parse(restore({ poolWinsByTier: '{"easy":4,"hard":1}' }, { 'pool:easy': 2, 'pool:hard': 6, 'pool:pro': 3 }).poolWinsByTier);
        ok('restoring pool tiers only raises', after.easy === 4 && after.hard === 6 && after.pro === 3, JSON.stringify(after));
    } else ok('applySnakeModeBests could be lifted out of the host', false);

    // Zero is absent rather than present-and-zero, so lbBoardValue's
    // parseInt(undefined) || 0 and a real 0 mean the same thing downstream.
    const empty = run({});
    ok('an untouched profile emits nothing rather than zeroes',
       Object.keys(empty).length === 0, JSON.stringify(empty));
})();

head('Shooting range host wiring');

const rangeUi = fs.readFileSync(path.join(__dirname, '../aim-dev/range-ui.js'), 'utf8').replace(/\r\n/g, '\n');
ok('picking a course refreshes the button and the open board',
   /function rgPick\(id\)[\s\S]{0,400}?rgMenu\(\)/.test(rangeUi) && /function rgMenu\(\)[\s\S]{0,900}?rgSyncScoreBtn\(\)/.test(rangeUi));
ok('updateGameScoreBtn re-renders an open board',
   /function updateGameScoreBtn\([\s\S]{0,1400}?refreshGameLeaderboard\(game\)/.test(src));
// A run that failed has no time, and the times rank ascending: a 0 kept would sit at the top for good.
ok('a failed run cannot set a 0 ms record', /best = !q\.fail && \(r\.hits > 0 \|\| q\.any\) && rgBeats\(/.test(rangeUi) && /rgBeats = \(id, v, old\) => v > 0 &&/.test(RANGE_STAYS));

head('Streak invariant');

// longestStreak is a high-water mark of consecutiveDays, so it can never be the
// smaller of the two. Both places that SET consecutiveDays to 1 — a user's first
// day and a streak reset — used to skip the raise, which is why six registry
// records read "current 1, longest 0".
ok('the high-water mark has one raiser', has('function raiseLongestStreak()'));
ok('a first-ever day raises it',
   /if \(!userXP\.lastAttendanceDate\) \{[\s\S]{0,400}?consecutiveDays = 1;\s*\n\s*raiseLongestStreak\(\)/.test(src));
ok('and so does the reset path',
   /hadStreakReset = true;[\s\S]{0,600}?raiseLongestStreak\(\)/.test(src));
// The restore copies both fields independently, so a violating cloud record
// would otherwise be carried straight back in and kept.
ok('a cloud restore self-heals it, like the level state beside it',
   /reconcileLevelState\('cloud restore'\)[\s\S]{0,500}?raiseLongestStreak\(\)/.test(src));

head('Score sync');

// A personal best that never leaves localStorage is invisible to everyone else.
ok('queueScoreSync exists and is debounced', has('function queueScoreSync()') &&
   has('LB_SCORE_SYNC_DEBOUNCE_MS'));
ok('a new record queues a sync', /performance\.isHighScore\) queueScoreSync\(\)/.test(src));
ok('the queue respects the anti-cheat cooldown rather than firing into it',
   /function queueScoreSync\(\)[\s\S]{0,700}?AC_SYNC_COOLDOWN_MS/.test(src));
ok('a restore reads the range\'s bests back out of gameModeBests: times down, points up',
   (() => { const f = new Function(RANGE_STAYS + 'return rgBeats;')(); return /gmb\[rangeKey\(m\)\][\s\S]{0,120}?rgBeats\(m, v, range\[m\]\)/.test(src) && f('alley', 9000, 9500) && !f('alley', 9900, 9500) && f('line', 200, 100) && !f('line', 90, 100) && !f('line', 0, 0); })());

console.log('\n' + '='.repeat(52));
console.log('  ' + pass + ' passed, ' + fail + ' failed');
console.log('='.repeat(52) + '\n');
process.exit(fail ? 1 : 0);
