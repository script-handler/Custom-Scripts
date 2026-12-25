// Executes the real AttendanceTimeCheckerPlus.js under a minimal DOM and plays
// a full Ludo match through the integrated code path.
//
// The static audit proves the wiring exists; this proves it *runs* — that the
// Ludo block resolves every host symbol it references (awardGameXP,
// getFrameInterval, AC_MAX_XP_PER_GAME, userPreferences...) and that XP,
// achievements and localStorage all land where they should.
//
// Needs a Node new enough for optional chaining:
//   <node22> ludo-dev/host-smoke.js
const fs = require('fs');
const path = require('path');

// AttendanceTimeCheckerPlus.js uses optional chaining, so parsing it needs
// Node 14+. This repo's default node is 10, so find a newer one via Volta and
// re-exec into it; if there isn't one, skip loudly rather than fail the suite.
(function ensureModernNode() {
    if (parseInt(process.versions.node.split('.')[0], 10) >= 14) return;
    const root = path.join(process.env.LOCALAPPDATA || '', 'Volta', 'tools', 'image', 'node');
    let exe = null;
    if (fs.existsSync(root)) {
        for (const v of fs.readdirSync(root).sort().reverse()) {
            const cand = path.join(root, v, 'node.exe');
            if (parseInt(v, 10) >= 14 && fs.existsSync(cand)) { exe = cand; break; }
        }
    }
    if (!exe) {
        console.log('\n  SKIP host-smoke — needs Node 14+, found ' + process.versions.node + '\n');
        process.exit(0);
    }
    try {
        require('child_process').execFileSync(exe, [__filename], { stdio: 'inherit' });
        process.exit(0);
    } catch (e) {
        process.exit(e.status == null ? 1 : e.status);
    }
})();

const TARGET = path.join(__dirname, '..', 'AttendanceTimeCheckerPlus.js');

let pass = 0, fail = 0;
const ok = (name, cond, detail) => {
    if (cond) { pass++; console.log('  ✓ ' + name); }
    else { fail++; console.log('  ✗ ' + name + (detail ? ' — ' + detail : '')); }
};
const head = t => console.log('\n── ' + t + ' ' + '─'.repeat(Math.max(0, 44 - t.length)));

// ── Minimal DOM ────────────────────────────────────────────────────────
const store = {};
const canvasStub = require('./canvas-stub');
const elements = {};
let anonSeq = 0;

// Tracks real parent/child links, because toggleGameMaxModal genuinely moves the
// canvas between the panel and the overlay and puts it back again — a stub that
// no-ops appendChild would let a broken modal pass.
function makeEl(id, tag) {
    const el = {
        id, tagName: (tag || 'div').toUpperCase(),
        style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' }, dataset: {}, children: [], _l: {}, _parent: null,
        className: '', textContent: '', innerHTML: '',
        width: 0, height: 0,
        classList: {
            _s: new Set(),
            add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
            toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
            contains(c) { return this._s.has(c); },
        },
        _attrs: {},
        setAttribute(k, v) { this._attrs[k] = String(v); },
        getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; },
        getContext: () => canvasStub(344, 416).ctx,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 344, height: 416 }),
        addEventListener(t, f) { (this._l[t] = this._l[t] || []).push(f); },
        removeEventListener(t, f) {
            if (this._l[t]) this._l[t] = this._l[t].filter(x => x !== f);
        },
        appendChild(c) {
            if (c._parent) c._parent.children = c._parent.children.filter(x => x !== c);
            this.children.push(c); c._parent = this; return c;
        },
        insertBefore(c, ref) {
            if (c._parent) c._parent.children = c._parent.children.filter(x => x !== c);
            const at = ref ? this.children.indexOf(ref) : -1;
            if (at === -1) this.children.push(c); else this.children.splice(at, 0, c);
            c._parent = this; return c;
        },
        removeChild(c) {
            this.children = this.children.filter(x => x !== c); c._parent = null; return c;
        },
        querySelector(sel) {
            const want = String(sel).replace(/^\./, '');
            const walk = n => {
                for (const c of n.children) {
                    if (c.className && String(c.className).split(/\s+/).indexOf(want) !== -1) return c;
                    const deep = walk(c);
                    if (deep) return deep;
                }
                return null;
            };
            return walk(this);
        },
        querySelectorAll: () => [],
        insertAdjacentHTML() {}, insertAdjacentElement() {}, append() {}, prepend() {}, before() {}, after() {},
        closest() { return this._container || null; },
        remove() { if (this._parent) this._parent.removeChild(this); },
        get offsetWidth() { return 300; },
        get offsetHeight() { return 363; },
        get parentNode() { return this._parent; },
    };
    if (id) elements[id] = el;
    return el;
}

// A game panel that holds Pool's canvas and Ludo's root.
const gamePanel = makeEl('game-panel');
const ludoCanvas = makeEl('ludo-canvas', 'canvas');
const poolCanvas = makeEl('pool-canvas', 'canvas');
ludoCanvas._container = gamePanel;
poolCanvas._container = gamePanel;
const ludoRoot = makeEl('ludo-root');
ludoRoot.appendChild(ludoCanvas);
gamePanel.appendChild(ludoRoot);
gamePanel.appendChild(poolCanvas);

['ludo-tier-label', 'ludo-home-label', 'ludo-turn-label', 'ludo-mode-btn',
 'game-title', 'ludo-controls', 'ludo-scoreboard'].forEach(id => makeEl(id));

global.window = {
    location: { href: 'https://globalportal.mtbc.com/#/time-absence/attendence-record' },
    addEventListener() {}, removeEventListener() {},
    matchMedia: () => ({ matches: false, addListener() {}, addEventListener() {} }),
    setTimeout, clearTimeout, setInterval, clearInterval,
};
// Off the Attendance route, so boot() leaves the page alone; the game is started by hand below.
global.location = { host: 'globalportal.mtbc.com', hash: '', href: window.location.href, reload() {} };
global.document = {
    getElementById: id => elements[id] || gamePanel.children.find(c => c.id === id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: tag => makeEl(null, tag),
    addEventListener() {}, removeEventListener() {},
    body: makeEl('body'),
    head: makeEl('head'),
    documentElement: makeEl('html'),
    readyState: 'complete',
};
global.localStorage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
    clear: () => { Object.keys(store).forEach(k => delete store[k]); },
};
global.navigator = { userAgent: 'node' };
global.requestAnimationFrame = () => 1;
global.cancelAnimationFrame = () => {};
global.fetch = () => Promise.reject(new Error('offline in smoke test'));
global.MutationObserver = function () { return { observe() {}, disconnect() {} }; };
global.getComputedStyle = () => ({ getPropertyValue: () => '' });

// ── Load the userscript ────────────────────────────────────────────────
// It is an IIFE that returns early unless the URL matches, and it exposes
// nothing. Append a return so we can reach the internals under test.
const raw = fs.readFileSync(TARGET, 'utf8');
const open = raw.indexOf('(function() {');
const close = raw.lastIndexOf('})();');
if (open === -1 || close === -1) { console.error('could not find the IIFE wrapper'); process.exit(1); }

const body = raw.slice(open + '(function() {'.length, close);
const EXPORTS = `
    return {
        initLudoGame, startLudoGame, resetLudoGame, cleanupLudoGame,
        endLudoGame, ludoMenuAct, toggleLudoMaximize, updateLudoScoreboard,
        ludoUpdate, ludoRender, ludoSetMode, ludoRollDice, ludoDoRoll, ludoPlayMove,
        ludoBlockRings, ludoLegalMoves, ludoStepToRing, ludoSeat, ludoResetTokens,
        toggleGameMaxModal, awardGameXP, checkGameAchievements,
        revalidateAchievements, collectGameBests, buildPlayerSnapshot,
        applyPlayerRecordToLocal, cloudReconcile, todayTasks, updateXPDisplay, ACHIEVEMENTS, ACHIEVEMENT_XP, achTier, achMedal, achRarestFirst,
        collectGameModeBests, applySnakeModeBests, LB_BOARDS,
        ACCOUNT_KEYS, RG_LIST, gameMods, achOn, lbBoardRowsHtml, atcGamePlaying,
        set board(v) { leaderboardData = v; }, set me(v) { lbClientId = v; }, set game(v) { currentGame = v; },
        AC_MAX_XP_PER_GAME, LUDO_CANVAS_W, LUDO_CANVAS_H, LUDO_SAFE_RING,
        get userXP() { return userXP; }, get ready() { return xpSystemReady; }, set ready(v) { xpSystemReady = v; },
        get prefs() { return userPreferences; },
        get phase() { return ludoPhase; },
        get legal() { return ludoLegal; },
        get pool() { return ludoPool; },
        get tokens() { return ludoTokens; },
        get active() { return ludoActive; },
        get turn() { return ludoTurn; },
        set turn(v) { ludoTurn = v; },
        get cpuTier() { return ludoCpuTier; },
        set cpuTier(v) { ludoCpuTier = v; },
        get placements() { return ludoPlacements; },
        get stats() { return ludoStats; },
        get gameOver() { return ludoGameOver; },
        place(ci, i, step) {
            const t = ludoTokens.find(x => x.ci === ci && x.i === i);
            t.inBase = step < 0; t.step = step; t.home = step === LUDO_HOME_STEP;
            return t;
        },
    };
`;

let H;
try {
    H = new Function(body + EXPORTS)();
} catch (e) {
    console.error('\n  ✗ userscript failed to evaluate: ' + e.message);
    console.error(e.stack.split('\n').slice(0, 6).join('\n'));
    process.exit(1);
}

head('Userscript evaluates with Ludo inside');
ok('IIFE body ran without throwing', !!H);
ok('host globals the engine depends on are reachable',
   typeof H.awardGameXP === 'function' && typeof H.AC_MAX_XP_PER_GAME === 'number');
ok('Ludo lifecycle is callable', typeof H.initLudoGame === 'function');
ok('shared Max modal helper is callable', typeof H.toggleGameMaxModal === 'function');

head('Achievements registered in the host');
ok('all three Ludo achievements in ACHIEVEMENTS',
   ['ludoChamp', 'ludoFlawless', 'ludoHunter'].every(k => H.ACHIEVEMENTS[k]));
ok('each has a glyph and a name',
   ['ludoChamp', 'ludoFlawless', 'ludoHunter']
       .every(k => H.ACHIEVEMENTS[k].d && H.ACHIEVEMENTS[k].name));
ok('each has an XP value',
   ['ludoChamp', 'ludoFlawless', 'ludoHunter'].every(k => H.ACHIEVEMENT_XP[k] > 0));
// 30 before Snake v2, which added six (snakeEndless, snakeWalled,
// snakeGourmand, snakeCampaign, snakeConqueror, snakeLong); Pool v2 added Called It, and
// snooker (S6) Century and Maximum; AimLab's ranked modes Sprinter, Survivor, Giant Slayer, Campaigner (all six of AimLab's now retired); Keystorm its two; the
// shooting range six.
const total = Object.keys(H.ACHIEVEMENTS).length;
ok('achievement grid total is 57, 7 of them retired', total === 57 && Object.values(H.ACHIEVEMENTS).filter(a => a.retired).length === 7, 'got ' + total);

head('Achievement icons (POOL_V2_PLAN.md, Achievement icons)');
{
    const keys = Object.keys(H.ACHIEVEMENTS), A = H.ACHIEVEMENTS;
    ok('every achievement is a stroke glyph, no emoji: a d of path commands and numbers only, no icon',
       keys.every(k => /^[MLHVCSQTAZmlhvcsqtaz0-9.,\s-]+$/.test(A[k].d) && !('icon' in A[k])),
       keys.filter(k => !A[k].d || 'icon' in A[k]).join());
    ok('no two share a glyph', new Set(keys.map(k => A[k].d)).size === keys.length);
    const by = {};
    keys.forEach(k => { const t = H.achTier(k); by[t] = (by[t] || 0) + 1; });
    ok('tiers follow ACHIEVEMENT_XP: 12 common, 30 rare, 13 epic, 2 legendary',
       by.common === 12 && by.rare === 30 && by.epic === 13 && by.legendary === 2, JSON.stringify(by));
    ok('Centurion and Legend are the legendary pair, Maximum is epic',
       H.achTier('centurion') === 'legendary' && H.achTier('level100') === 'legendary' && H.achTier('snookerMaximum') === 'epic');
    const leg = H.achMedal('level100', 40), lock = H.achMedal('level100', 40, true), small = H.achMedal('firstDay', 20);
    ok('a 40 px Legendary medallion: its tier class, a 2 px ring, a 22 px glyph, no padlock',
       /class="ach-md ach-t-legendary"/.test(leg) && /border-width:2px/.test(leg) && /width="22"/.test(leg) && !/ach-md-lock/.test(leg));
    ok('locked: no tier class (so no tier colour), a 1 px ring, and the padlock badge (15 px, 6% outside)',
       /class="ach-md ach-t-locked"/.test(lock) && /border-width:1px/.test(lock) && /ach-md-lock" style="width:15px;height:15px;right:-3px;bottom:-3px"/.test(lock));
    ok('a 20 px Common medallion: a 1 px ring round a 14 px glyph', /border-width:1px/.test(small) && /width="14"/.test(small));
    ok('only the toast\'s medallion draws its stroke (pathLength 1)', /pathLength="1"/.test(H.achMedal('firstDay', 40, false, true)) && !/pathLength/.test(leg));
    const order = H.achRarestFirst(['firstDay', 'retiredKey', 'week1', 'centurion', 'workdays20', 'level100']);
    ok('rarest first, ACHIEVEMENTS\' order within a tier, retired keys dropped',
       order.join() === 'centurion,level100,workdays20,week1,firstDay', order.join());
}

head('Boot and play through the host');
H.initLudoGame();
ok('init leaves the game idle', H.phase === 'idle');
ok('scoreboard populated', elements['ludo-turn-label'].textContent === 'Press Play');
ok('mode label populated', /Vs CPU/.test(elements['ludo-mode-btn'].innerHTML));

H.startLudoGame();
ok('play starts a turn', H.phase === 'awaitRoll');

// Drive a whole PvCPU match on the simulated clock. The human seat is played
// here rather than left to time out on the 20s turn clock — waiting for the
// clock converges far too slowly to bound with an iteration guard.
let guard = 0;
while (H.phase !== 'over' && guard++ < 200000) {
    H.ludoUpdate(16);
    if (H.phase === 'awaitRoll') H.ludoDoRoll();
    else if (H.phase === 'awaitMove' && H.legal.length) H.ludoPlayMove(H.legal[0]);
}
ok('a full PvCPU match completes through the host', H.phase === 'over', 'guard=' + guard);
ok('someone brought all four home', H.active.some(ci =>
    H.tokens.filter(t => t.ci === ci && t.home).length === 4));

head('XP and storage after the match');
ok('gameSessions incremented', (H.userXP.gameSessions || 0) >= 1);
ok('XP was awarded', (H.userXP.totalXP || 0) > 0, 'totalXP=' + H.userXP.totalXP);
ok('award respected the per-game clamp',
   (H.userXP.totalXP || 0) <= H.AC_MAX_XP_PER_GAME, 'totalXP=' + H.userXP.totalXP);
ok('ludoRecord persisted', !!store.ludoRecord, JSON.stringify(store.ludoRecord));
const rec = JSON.parse(store.ludoRecord || '{}');
ok('record has exactly one result', (rec.wins || 0) + (rec.losses || 0) === 1,
   JSON.stringify(rec));
ok('ludoGamesWon only set on a win',
   (rec.wins ? store.ludoGamesWon === '1' : !store.ludoGamesWon),
   'wins=' + rec.wins + ' ludoGamesWon=' + store.ludoGamesWon);

head('Anti-farm through the host');
const xpAfterMatch = H.userXP.totalXP;
H.endLudoGame(); H.endLudoGame();
ok('replaying endLudoGame awards nothing', H.userXP.totalXP === xpAfterMatch);
H.startLudoGame();
ok('Play on a finished board resets instead of re-awarding',
   H.userXP.totalXP === xpAfterMatch && H.tokens.every(t => t.inBase));

head('Cloud sync round-trip');
store.ludoGamesWon = '42';
store.ludoRecord = JSON.stringify({ wins: 42, losses: 8 });
const bests = H.collectGameBests();
ok('collectGameBests reports ludo', bests.ludo === 42, 'got ' + bests.ludo);
const snap = H.buildPlayerSnapshot();
ok('snapshot carries ludoRecord', snap.ludoRecord && snap.ludoRecord.wins === 42);
ok('snapshot gameBests carries ludo', snap.gameBests.ludo === 42);

// Wipe locally, then restore from the snapshot — both must come back.
store.ludoGamesWon = '0';
store.ludoRecord = JSON.stringify({ wins: 0, losses: 0 });
H.applyPlayerRecordToLocal(snap);
ok('restore brings back ludoGamesWon', store.ludoGamesWon === '42', store.ludoGamesWon);
ok('restore brings back ludoRecord',
   JSON.parse(store.ludoRecord).wins === 42, store.ludoRecord);

// Only-raise: a lower cloud value must not clobber a higher local one.
store.ludoGamesWon = '99';
store.ludoRecord = JSON.stringify({ wins: 99, losses: 1 });
H.applyPlayerRecordToLocal(snap);
ok('restore never lowers ludoGamesWon', store.ludoGamesWon === '99', store.ludoGamesWon);
ok('restore never lowers ludoRecord', JSON.parse(store.ludoRecord).wins === 99);
store.ludoNetRecord = JSON.stringify({ wins: 6, losses: 2 });
const netSnap = H.buildPlayerSnapshot();
ok('online wins have a board of their own', H.collectGameModeBests()['ludo:online'] === 6 && !!H.LB_BOARDS.ludo.modes.online);
store.ludoNetRecord = JSON.stringify({ wins: 1, losses: 3 });
H.applyPlayerRecordToLocal(netSnap);
ok('restore raises the online record, each side on its own', JSON.parse(store.ludoNetRecord).wins === 6 && JSON.parse(store.ludoNetRecord).losses === 3, store.ludoNetRecord);
// The wins per cue (their levels): each cue's own highest count, from either side.
store.poolCueRecord = JSON.stringify({ ember: 12, crown: 3 });
const cueSnap = H.buildPlayerSnapshot();
store.poolCueRecord = JSON.stringify({ ember: 4, malachite: 9 });
H.applyPlayerRecordToLocal(cueSnap);
const cues = JSON.parse(store.poolCueRecord);
ok('restore keeps each cue\'s highest win count', cueSnap.poolCueRecord.ember === 12 && cues.ember === 12 && cues.crown === 3 && cues.malachite === 9, store.poolCueRecord);

// Today's tasks and the cloud: what was played on another PC is not played here today. Whatever the day's three tasks are, the record brings enough to end them.
{
    makeEl('xp-daily'); makeEl('xp-tasks'); const x = H.userXP, tk = H.todayTasks(), count = tk.map(t => !t[3]), at = () => JSON.parse(store.atcDaily), left = () => tk.map((t, i) => (count[i] ? t[2]() - at().base[i] : 0)).join(), rows = () => elements['xp-tasks'].innerHTML.split(/(?=<div class="xp-task(?: is-done)?">)/).slice(1).map(h => [/^<div class="xp-task is-done/.test(h), /Done ✓/.test(h), Math.round(+/width:([\d.]+)%/.exec(h)[1])]);
    const open = over => { store.atcDaily = JSON.stringify(Object.assign({ day: tk.day, base: tk.map(t => (t[3] ? 0 : t[2]())), done: [0, 0, 0] }, over)); }, record = more => Object.assign(H.buildPlayerSnapshot(), more), agree = () => rows().length === 3 && rows().every(r => r[0] === r[1] && r[1] === (r[2] === 100));
    const ready = H.ready; H.ready = true; delete store.atc_sync_ledger; x.gameSessions = Math.max(20, x.gameSessions || 0); open(); x.gameSessions += tk.some((t, i) => count[i] && t[0] < 3) ? 0 : 2; const was = left();
    const c = record({ totalXP: x.totalXP + 900, gameSessions: x.gameSessions + 30 }); c.gameBests = Object.assign({}, c.gameBests, { pool: (c.gameBests.pool || 0) + 9, ludo: (c.gameBests.ludo || 0) + 9 });
    const paid = at().done.join(); H.cloudReconcile(c); ok('a record from the cloud ends no task', at().done.filter((d, i) => count[i] && d).length === 0 && left() === was, JSON.stringify([tk.map(t => t[1]), paid, at(), left(), was]));
    ok('…pays nothing for one', x.totalXP === c.totalXP, x.totalXP + ' against ' + c.totalXP); ok('…and "Done" and the bar say the same', agree(), JSON.stringify(rows()));
    H.applyPlayerRecordToLocal(record({ gameSessions: x.gameSessions - 10 })); ok('one that lowers the count leaves today\'s as it is', left() === was, left());
    // A day on which the old fault struck: done and paid, but not played.
    open({ done: [1, 1, 1] }); H.updateXPDisplay(); ok('a task given too early shows how far you really are', rows().every((r, i) => !count[i] || (!r[1] && r[2] === 0)) && agree(), JSON.stringify(rows()));
    const xp = x.totalXP; open({ done: [1, 1, 1], base: tk.map(t => (t[3] ? 0 : t[2]() - t[0])) }); H.updateXPDisplay(); ok('…and ends when you are there, not paid twice', rows().every((r, i) => !count[i] || r[1]) && agree() && x.totalXP === xp, JSON.stringify(rows())); H.ready = ready;
}

// A corrupt value reads as its default: the snapshot and the restore carry on.
Object.assign(store, { poolRecord: '{bad', snookerRecord: 'nope', rangeBests: '{', prayerCount: 'x', userXP: '{' });
let corrupt = null;
try { corrupt = H.buildPlayerSnapshot(); H.applyPlayerRecordToLocal(snap); } catch (e) { corrupt = e; }
ok('corrupt storage neither throws nor syncs garbage',
   corrupt && !(corrupt instanceof Error) && corrupt.poolRecord.p1Wins === 0 && corrupt.prayerCount === 0, String(corrupt));
ok('…and the restore rewrites the corrupt record whole', JSON.parse(store.snookerRecord).p1Wins === 0 && 'p2Losses' in JSON.parse(store.snookerRecord));

head('Achievement unlock paths');
store.ludoGamesWon = '150';
H.userXP.achievements = [];
H.revalidateAchievements();
ok('revalidate restores ludoChamp at 100+ wins',
   H.userXP.achievements.indexOf('ludoChamp') !== -1);

H.userXP.achievements = [];
H.checkGameAchievements('ludo', { vsCPU: true, won: true, tokensLost: 0, captures: 6, gamesWon: 120 });
ok('a flawless CPU win unlocks ludoFlawless',
   H.userXP.achievements.indexOf('ludoFlawless') !== -1);
ok('6 captures unlocks ludoHunter', H.userXP.achievements.indexOf('ludoHunter') !== -1);

H.userXP.achievements = [];
H.checkGameAchievements('ludo', { vsCPU: false, won: true, tokensLost: 0, captures: 9, gamesWon: 500 });
ok('hot-seat unlocks nothing', H.userXP.achievements.length === 0,
   H.userXP.achievements.join());

// Pool v2 (Phase 8): Called It, for a win against the Pro CPU, live and from the tier record.
ok('Called It is registered with a glyph, a name and 120 XP', !!(H.ACHIEVEMENTS.calledIt && H.ACHIEVEMENTS.calledIt.d && H.ACHIEVEMENTS.calledIt.name) && H.ACHIEVEMENT_XP.calledIt === 120);
H.userXP.achievements = [];
H.checkGameAchievements('pool', { vsCPU: true, won: true, tier: 'hard' });
H.checkGameAchievements('pool', { vsCPU: false, won: true, tier: 'pro' });
ok('a Hard win or a hot-seat win does not unlock Called It', H.userXP.achievements.indexOf('calledIt') === -1, H.userXP.achievements.join());
H.checkGameAchievements('pool', { vsCPU: true, won: true, tier: 'pro' });
ok('a Pro win unlocks Called It', H.userXP.achievements.indexOf('calledIt') !== -1);
H.userXP.achievements = [];
store.poolWinsByTier = JSON.stringify({ pro: 1 });
H.revalidateAchievements();
ok('revalidate restores Called It from poolWinsByTier', H.userXP.achievements.indexOf('calledIt') !== -1);
{
    // The tables: what storage proves comes back, silently; per-run facts never do.
    const x = H.userXP, has = id => x.achievements.indexOf(id) !== -1, xp0 = x.totalXP;
    const saved = JSON.stringify(x);
    // Today's tasks are done, or the 50 sessions set below would complete one and pay it.
    store.atcDaily = JSON.stringify(Object.assign(JSON.parse(store.atcDaily), { done: [1, 1, 1] }));
    Object.assign(x, { achievements: [], totalWorkDays: 20, level: 26, gameSessions: 50, consecutiveDays: 2, longestStreak: 8 });
    store.snakeHighScores = JSON.stringify({ endless: 41, walled: 12 });
    store.snakeLevelsBest = '6';
    H.revalidateAchievements();
    ok('revalidate restores by table: work days, levels, sessions, best streak, snake modes and stages',
       ['firstDay', 'week1', 'workdays20', 'level10', 'level25', 'gamer', 'streak7', 'snakeEndless', 'snakeCampaign'].every(has) &&
       !['centurion', 'level50', 'gamer50', 'streak30', 'snakeWalled', 'snakeConqueror', 'snakeGourmand', 'snakeLong'].some(has) && x.totalXP === xp0);
    x.achievements = [];
    H.checkGameAchievements('snooker', { vsCPU: false, highBreak: 147 });
    H.checkGameAchievements('aim', { mode: 'line', medal: 2, value: 1950, accuracy: 89, medals: [3, 3, 3, 2, 0] });
    H.checkGameAchievements('snake', { mode: 'walled', score: 40, bigEaten: 10, stagesCleared: 5 });
    ok('live checks: 2 Players\' breaks and a firing line at 89% earn nothing; a walled 40 and 10 golden bites do',
       !has('snookerCentury') && !has('rangeLine') && !has('rangeMedals') && has('snakeWalled') && has('snakeCharmer') && has('snakeGourmand') && !has('snakeEndless') && !has('snakeCampaign'));
    delete store.snakeHighScores; delete store.snakeLevelsBest;
    Object.assign(x, JSON.parse(saved));
    // The score ladders: the first step reached pays, plus that game's bonuses (and any achievement).
    const paid = (game, perf) => {
        const a0 = x.achievements.slice(), t0 = x.totalXP;
        H.awardGameXP(game, perf);
        return x.totalXP - t0 - x.achievements.filter(k => a0.indexOf(k) < 0).reduce((n, k) => n + (H.ACHIEVEMENT_XP[k] || 50), 0);
    };
    ok('XP ladders: retired Flappy and RefleX 0, breakout 99 at level 2 12 + 16; the range: silver on the Depot 60 + 15, a new best 20 more, a run past the targets nothing',
       paid('flappy', { score: 10 }) === 0 && paid('reflex', { avgTime: 200, falseStarts: 0 }) === 0 &&
       paid('breakout', { score: 99, level: 2 }) === 28 && paid('aim', { mode: 'depot', medal: 2, hits: 20 }) === 75 &&
       paid('aim', { mode: 'alley', medal: 1, hits: 9, isHighScore: true }) === 55 && paid('aim', { mode: 'alley', medal: 0, hits: 0, isHighScore: true }) === 0);
}
{
    const xp0 = H.userXP.totalXP, s0 = H.userXP.gameSessions || 0;
    H.awardGameXP('pool', { won: true, vsCPU: true, tier: 'pro', xp: 999 });
    ok('a pool award is clamped to AC_MAX_XP_PER_GAME and counts one session', H.userXP.totalXP - xp0 <= H.AC_MAX_XP_PER_GAME && (H.userXP.gameSessions || 0) === s0 + 1, H.userXP.totalXP - xp0);
    const xp1 = H.userXP.totalXP;
    H.awardGameXP('pool', { won: true, vsCPU: true, tier: 'easy' });
    ok('an award without an xp figure pays nothing (every pool call site computes one)', H.userXP.totalXP === xp1);
}

// Snooker (S6): its own XP type, Century and Maximum, the High break board and sync keys.
head('Snooker progression');
ok('Century (150 XP) and Maximum (300 XP) are registered with icons and names',
   ['snookerCentury', 'snookerMaximum'].every(k => H.ACHIEVEMENTS[k] && H.ACHIEVEMENTS[k].d && H.ACHIEVEMENTS[k].name) &&
   H.ACHIEVEMENT_XP.snookerCentury === 150 && H.ACHIEVEMENT_XP.snookerMaximum === 300);
delete store.poolWinsByTier;
H.userXP.achievements = [];
H.checkGameAchievements('snooker', { vsCPU: true, won: true, tier: 'pro', highBreak: 40 });
H.awardGameXP('snooker', { won: true, vsCPU: true, tier: 'pro', reds: 15, highBreak: 40, xp: 180 });
ok('a Pro snooker win never unlocks pool\'s Called It', H.userXP.achievements.indexOf('calledIt') === -1, H.userXP.achievements.join());
H.checkGameAchievements('snooker', { vsCPU: false, won: true, highBreak: 147 });
ok('2 Players breaks unlock nothing (either seat is this account)', !H.userXP.achievements.some(a => /^snooker/.test(a)), H.userXP.achievements.join());
H.checkGameAchievements('snooker', { vsCPU: true, won: false, highBreak: 99 });
ok('a 99 is no century', H.userXP.achievements.indexOf('snookerCentury') === -1);
H.checkGameAchievements('snooker', { vsCPU: true, won: false, highBreak: 104 });
ok('a century against the CPU unlocks Century, even in a lost frame', H.userXP.achievements.indexOf('snookerCentury') !== -1 && H.userXP.achievements.indexOf('snookerMaximum') === -1);
H.checkGameAchievements('snooker', { vsCPU: true, won: true, highBreak: 147 });
ok('a 147 unlocks Maximum', H.userXP.achievements.indexOf('snookerMaximum') !== -1);
H.userXP.achievements = [];
store.snookerHighBreak = '112';
H.revalidateAchievements();
ok('revalidate restores Century from snookerHighBreak (112), not Maximum', H.userXP.achievements.indexOf('snookerCentury') !== -1 && H.userXP.achievements.indexOf('snookerMaximum') === -1);
store.snookerHighBreak = '147';
H.revalidateAchievements();
ok('…and Maximum from a 147', H.userXP.achievements.indexOf('snookerMaximum') !== -1 && H.userXP.achievements.indexOf('calledIt') === -1);
{
    const xp0 = H.userXP.totalXP, s0 = H.userXP.gameSessions || 0;
    H.awardGameXP('snooker', { won: true, vsCPU: true, tier: 'pro', reds: 15, highBreak: 147, xp: 999 });
    ok('a snooker award is clamped to AC_MAX_XP_PER_GAME and counts one session', H.userXP.totalXP - xp0 <= H.AC_MAX_XP_PER_GAME && (H.userXP.gameSessions || 0) === s0 + 1, H.userXP.totalXP - xp0);
    const xp1 = H.userXP.totalXP;
    H.awardGameXP('snooker', { won: true, vsCPU: false, tour: true, round: 'Final', xp: 80 });
    ok('a tournament match pays its 80', H.userXP.totalXP - xp1 === 80);
}
{
    store.snookerWinsByMode = JSON.stringify({ cpu: 7, pvp: 2 });
    store.snookerWinsByTier = JSON.stringify({ easy: 3, normal: 0, hard: 3, pro: 1 });
    store.snookerHighBreak = '400';
    const g = H.collectGameModeBests();
    ok('the snapshot carries snooker:{cpu, pvp, easy, hard, pro} (no zeros) and the high break, clamped at 155',
       g['snooker:cpu'] === 7 && g['snooker:pvp'] === 2 && g['snooker:easy'] === 3 && g['snooker:pro'] === 1 && !('snooker:normal' in g) && g['snooker:highBreak'] === 155, JSON.stringify(g));
    ok('every snooker key passes the bot\'s key pattern', Object.keys(g).filter(k => /^snooker:/.test(k)).every(k => /^[a-z]+:[a-zA-Z]+$/.test(k)));
    store.snookerHighBreak = '60';
    H.applySnakeModeBests({ 'snooker:cpu': 9, 'snooker:pvp': 1, 'snooker:normal': 4, 'snooker:pro': 0, 'snooker:highBreak': 999 });
    const byMode = JSON.parse(store.snookerWinsByMode), byTier = JSON.parse(store.snookerWinsByTier);
    ok('the restore only raises: all-time 7 → 9, hot-seat stays 2, Normal 0 → 4, Pro stays 1', byMode.cpu === 9 && byMode.pvp === 2 && byTier.normal === 4 && byTier.pro === 1, JSON.stringify({ byMode, byTier }));
    ok('…and the high break never past 155', store.snookerHighBreak === '155', store.snookerHighBreak);
    H.applySnakeModeBests({ 'snooker:highBreak': 80 });
    ok('…nor down', store.snookerHighBreak === '155');
    store.snookerRecord = JSON.stringify({ p1Wins: 5, p1Losses: 2, p2Wins: 2, p2Losses: 5 });
    ok('the player snapshot carries snooker\'s seat record', JSON.stringify(H.buildPlayerSnapshot().snookerRecord) === store.snookerRecord);
    const B = H.LB_BOARDS.snooker;
    ok('the Snooker board: Pro, Hard, Normal, Easy, All-time, Hot-seat, Online and High break, points on the last',
       Object.keys(B.modes).join() === 'pro,hard,normal,easy,cpu,pvp,online,highBreak' && B.unit === 'wins' && B.units.highBreak === 'pts' && B.notes.highBreak && B.icon === 'snooker');
    ok('pool\'s and Ludo\'s boards keep their All-time notes', /predate/.test(H.LB_BOARDS.pool.notes.cpu) && /predate/.test(H.LB_BOARDS.ludo.notes.cpu));
}

head('The shooting range\'s data');
{
    const x = H.userXP, saved = JSON.stringify(x), kept = Object.assign({}, store), AIMLAB = ['sharpshooter', 'lightning', 'aimSprinter', 'aimSurvivor', 'aimGiantSlayer', 'aimCampaigner'];
    const has = id => x.achievements.indexOf(id) !== -1, mine = () => H.RG_LIST.map(m => JSON.parse(store.rangeBests)[m]).join();
    // AimLab's own keys stay in the browser: never sent, never worth a badge again.
    const old = { aimLab: '{"bests":{"sprint|2d|normal":10400},"rec":{"golds":9,"boss":1}}', aimChaosHighScore: '655', reflexHighScores: '{"screen":{"best":187}}' };
    Object.assign(store, old, { rangeBests: '{"wide":1,"alley":14320,"line":2140,"golds":3,"clean":1,"splits":{"alley":{"1":3000}}}' });
    x.achievements = ['aimSprinter']; const xp0 = x.totalXP;
    H.revalidateAchievements();
    ok('AimLab\'s badges: the one held stays, none is granted, no XP moves', AIMLAB.filter(has).join() === 'aimSprinter' && x.totalXP === xp0, x.achievements.join());
    ok('the total counts a retired badge only for who holds it', Object.keys(H.ACHIEVEMENTS).filter(k => H.achOn(k, [])).length === 50 && Object.keys(H.ACHIEVEMENTS).filter(k => H.achOn(k, x.achievements)).length === 51);
    const sent = H.collectGameModeBests();
    ok('the upload has the range\'s bests, and neither its golds, clean and splits nor AimLab\'s scores',
       Object.keys(sent).filter(k => /^(aim|reflex):/.test(k)).sort().join() === 'aim:rangeLine,reflex:rangeAlleyWide' && !/splits/.test(JSON.stringify(H.buildPlayerSnapshot())), JSON.stringify(sent));
    H.applySnakeModeBests({ 'reflex:rangeAlleyWide': 15000, 'reflex:rangeLoopWide': 22000, 'reflex:rangeDepotWide': null, 'reflex:rangeAlley': 4000, 'aim:rangeLine': 2600, 'aim:rangeLong': 3100, 'reflex:rangeDraw': -5, 'aim:sprint': 9 });
    ok('a restore lowers times, raises points and skips odd values', mine() === '14320,22000,,2600,3100,' && JSON.parse(store.rangeBests).splits.alley[1] === 3000, store.rangeBests);
    ok('AimLab\'s own keys are as they were', Object.keys(old).every(k => store[k] === old[k]));
    ok('a logout clears the bests, not the mouse feel or AimLab\'s keys', H.ACCOUNT_KEYS.includes('rangeBests') && !['rangeSettings', ...Object.keys(old)].some(k => H.ACCOUNT_KEYS.includes(k)));

    // Boards: old clients, odd values and mine.
    const P = (clientId, v, more) => Object.assign({ clientId, displayName: clientId, gameModeBests: { 'reflex:rangeAlleyWide': v, 'aim:rangeLine': v } }, more);
    H.me = 'me'; H.board = [P('slow', 21340), P('me', 14300), P('quick', 11050), P('nil', null), P('txt', 'x'), P('zero', 0), P('neg', -5), { clientId: 'old', gameBests: { aim: 700 } }, { clientId: 'lab', gameModeBests: { 'aim:chaos': 510, 'reflex:screen': 187 } }];
    const row = m => [...H.lbBoardRowsHtml('aim', m).matchAll(/<tr class="([^"]*)">[\s\S]*?lb-board-value">([^<]*) <span class="lb-board-unit">([^<]*)/g)].map(r => (r[1] ? '*' : '') + r[2] + r[3]).join(' ');
    ok('times rank low first in seconds, points high first, my row marked, old and odd records left out', row('alley') === '11.05s *14.30s 21.34s' && row('line') === '21,340pts *14,300pts 11,050pts', row('alley') + ' | ' + row('line'));
    H.board = [];

    // XP: every mode, medal, new best and hit count; a session exactly when it pays.
    x.achievements = Object.keys(H.ACHIEVEMENTS); store.atcDaily = JSON.stringify(Object.assign(JSON.parse(store.atcDaily), { done: [1, 1, 1] }));
    let bad = 0, max = 0;
    H.RG_LIST.forEach(mode => [0, 1, 2, 3].forEach(medal => [false, true].forEach(isHighScore => [0, 9, 60].forEach(hits => {
        const t = x.totalXP, s = x.gameSessions; H.awardGameXP('aim', { mode, medal, isHighScore, hits, name: mode, text: '1' });
        const got = x.totalXP - t, want = (medal ? [0, 35, 60, 90][medal] + ({ loop: 8, long: 10, depot: 15 }[mode] || 0) : Math.min(15, hits)) + (isHighScore && hits ? 20 : 0);
        max = Math.max(max, got); if (got !== want || x.gameSessions - s !== (got > 0 ? 1 : 0)) bad++;
    }))));
    ok('144 results pay by the rule, 125 at most, and count a session only when they pay', bad === 0 && max === 125, bad + ' wrong, most ' + max);

    // Badges, each at its own limit.
    const RANGE = Object.keys(H.ACHIEVEMENTS).filter(k => /^range/.test(k)), got = p => { x.achievements = []; H.checkGameAchievements('aim', p); return x.achievements.join(); };
    ok('each badge at its own limit, and not a step short', got({ mode: 'alley', medal: 3 }) === 'rangeAlley' && got({ mode: 'loop', medal: 3, clean: true }) === '' && got({ mode: 'depot', clean: true }) === 'rangeClean' &&
       got({ mode: 'line', value: 1900, accuracy: 90 }) === 'rangeLine' && got({ mode: 'line', value: 1899, accuracy: 99 }) === '' && got({ mode: 'long', far: true }) === 'rangeLong' && got({ mode: 'long', medal: 3 }) === '' && got({ mode: 'draw', medal: 3 }) === 'rangeDraw' && got({ mode: 'draw', medal: 2 }) === '' &&
       got({ mode: 'loop', medals: [1, 1, 1, 1, 1, 0] }) === '' && got({ mode: 'loop', medals: [1, 1, 1, 1, 1, 1] }) === 'rangeMedals' && got({ mode: 'loop', medals: [3, 3, 3, 3, 3, 3] }) === 'rangeMedals,rangeMaster');
    ok('Last Shift: out by the lift, wave 15, six with one blast, five mates picked up', got({ mode: 'horde', won: true, wave: 11 }) === 'hordeOut' && got({ mode: 'horde', wave: 15 }) === 'hordeLate' && got({ mode: 'horde', wave: 14, blast: 5 }) === '' && got({ mode: 'horde', wave: 3, blast: 6 }) === 'hordeChain' &&
       got({ mode: 'squad', wave: 3, helped: 5 }) === 'hordeMedic' && got({ mode: 'squad', wave: 3, helped: 4 }) === '');
    const shift = p => { x.achievements = Object.keys(H.ACHIEVEMENTS); const t = x.totalXP; H.awardGameXP('aim', Object.assign({ name: 'Last Shift', text: '1' }, p)); return x.totalXP - t; };
    ok('its XP: 10 a wave cleared, hits, the lift, a best score; a squad 8 more a mate picked up, 40 at most', shift({ mode: 'horde', wave: 11, hits: 300, won: true, isHighScore: true }) === 180 && shift({ mode: 'horde', wave: 1, hits: 4 }) === 4 && shift({ mode: 'squad', wave: 5, hits: 50, helped: 2 }) === 66 && shift({ mode: 'squad', wave: 1, hits: 0, helped: 9 }) === 40);
    ok('teams: 4 a kill up to 60, 40 for a win, 10 for a loss, nothing when it did not count; won with fewer: the badge', shift({ mode: 'teams', fair: true, kills: 9, won: true, medal: 2 }) === 76 && shift({ mode: 'teams', fair: true, kills: 40 }) === 70 && shift({ mode: 'teams', kills: 9, won: true }) === 0 && got({ mode: 'teams', won: true, under: true }) === 'teamUnder' && got({ mode: 'teams', won: true }) === '');
    x.achievements = ['rangeMedals', 'rangeMaster']; const t1 = x.totalXP; H.checkGameAchievements('aim', { mode: 'loop', medals: [3, 3, 3, 3, 3] }); ok('…and paid once', x.totalXP === t1);
    x.achievements = []; store.rangeBests = '{"wide":1,"alley":11000,"loop":16000,"depot":26000,"line":3200,"long":4200,"draw":520}'; H.revalidateAchievements();
    ok('six golds in storage bring back four, silently (Dead Eye, Clean Sweep and Far Sight they cannot prove)', RANGE.filter(has).join() === 'rangeAlley,rangeDraw,rangeMedals,rangeMaster' && x.totalXP === t1, x.achievements.join());

    // A game in play: the countdown and the run, not the menu, a pause, the results or another game.
    // The range's own word for it, if its file is there (which runs count: aim-dev/range-verify.js).
    makeEl('total-time-summary'); const live = (game, is) => { H.game = game; if (is === null) delete H.gameMods.aim; else H.gameMods.aim = { live: () => is }; return H.atcGamePlaying(); };
    ok('a run counts as a game in play', live('aim', true) && !live('aim', false) && !live('aim', null) && !live('snake', true));
    delete H.gameMods.aim; H.game = 'snake'; delete elements['total-time-summary'];
    Object.keys(store).forEach(k => { if (!(k in kept)) delete store[k]; }); Object.assign(store, kept); Object.assign(x, JSON.parse(saved));
}

head('Settings toggles reach the rules engine');
ok('defaults present in userPreferences',
   H.prefs.ludoBlocks === true && H.prefs.ludoThreeSixes === true &&
   H.prefs.ludoExactHome === true && H.prefs.ludoFreeRelease === false);
H.ludoSetMode('pvp2');
H.place(0, 0, -1);
ok('six needed to release by default', H.ludoLegalMoves(0, 3).length === 0);
H.prefs.ludoFreeRelease = true;
ok('freeRelease toggle takes effect immediately', H.ludoLegalMoves(0, 3).length > 0);
H.prefs.ludoFreeRelease = false;

head('Shared Max modal — cfg.build');
{
    // Pool brings its own Max layout: the helper hands it an empty panel and
    // leaves every canvas alone.
    const c = elements['pool-canvas'];
    c.width = 368; c.height = 368;
    const homeParent = c.parentNode, kidsBefore = gamePanel.children.length;
    let built = null, unbuilt = 0;
    const cfg = { canvasId: 'pool-canvas', title: '8-Ball Pool', panelClass: 'pool-max-panel',
        build: p => { built = p; }, unbuild: () => { unbuilt++; } };
    ok('opens through cfg.build', H.toggleGameMaxModal(cfg) === true);
    ok('build gets the modal panel, with the caller\'s class', !!built && /pool-modal-panel/.test(built.className) && /pool-max-panel/.test(built.className), built && built.className);
    ok('no placeholder, and the canvas neither moves nor resizes',
       gamePanel.children.length === kidsBefore && c.parentNode === homeParent && c.width === 368 && c.height === 368);
    ok('closes, and unbuild runs once', H.toggleGameMaxModal(cfg) === false && unbuilt === 1);
    ok('reopens cleanly after closing', H.toggleGameMaxModal(cfg) === true && H.toggleGameMaxModal(cfg) === false && unbuilt === 2);
}

head('Ludo in Max');
{
    const root = elements['ludo-root'], c = elements['ludo-canvas'], kids = gamePanel.children.length;
    H.toggleLudoMaximize();
    ok('the whole panel moves into the modal, drawn at 4x', root.parentNode !== gamePanel && /ludo-max/.test(root.parentNode.className) && c.width === H.LUDO_CANVAS_W * 4 && c.height === H.LUDO_CANVAS_H * 4, c.width + 'x' + c.height);
    ok('a placeholder keeps its place', gamePanel.children.length === kids);
    ok('it renders there', (H.ludoRender(), true));
    H.toggleLudoMaximize();
    ok('closing puts it back at 2x, the placeholder gone', root.parentNode === gamePanel && gamePanel.children.length === kids && c.width === H.LUDO_CANVAS_W * 2, c.width + 'x' + c.height);
}

head('Board rotation, through the host');
{
    // The setting is labelled by where Blue ends up, so check that against the
    // host's own pref object and its own seat function.
    const want = ['top-left', 'bottom-left', 'bottom-right', 'top-right'];
    H.ludoSetMode('cpu2');
    [0, 1, 2, 3].forEach(r => {
        H.prefs.ludoRotation = r;
        const s = H.ludoSeat(0);
        ok(`rotation ${r}: Blue sits ${want[r]}`,
           s.strip + '-' + s.side === want[r], `got ${s.strip}-${s.side}`);
    });

    // Legality must be identical at every rotation — this is the whole safety
    // claim, re-checked against the integrated copy rather than only ludo-dev/.
    H.prefs.ludoRotation = 0;
    H.ludoResetTokens();
    H.place(0, 0, 12); H.place(2, 0, 30);
    const baseline = [1, 2, 3, 4, 5, 6]
        .map(r => H.ludoLegalMoves(0, r).map(m => m.token.i + '>' + m.to).join(',')).join('|');
    let same = true;
    [1, 2, 3].forEach(r => {
        H.prefs.ludoRotation = r;
        const got = [1, 2, 3, 4, 5, 6]
            .map(x => H.ludoLegalMoves(0, x).map(m => m.token.i + '>' + m.to).join(',')).join('|');
        if (got !== baseline) same = false;
    });
    ok('legal moves are identical at every rotation', same);

    let threw = null;
    [0, 1, 2, 3].forEach(r => {
        H.prefs.ludoRotation = r;
        try { H.ludoRender(); } catch (e) { threw = 'rot ' + r + ': ' + e.message; }
    });
    ok('the board renders at every rotation', threw === null, threw);

    H.prefs.ludoRotation = 'nonsense';
    ok('a corrupt rotation pref falls back to 0 rather than throwing',
       (H.ludoRender(), H.ludoSeat(0).strip + '-' + H.ludoSeat(0).side) === 'top-left');
    H.prefs.ludoRotation = 0;
}

head('Reported bug 1 — safe squares walling the track');
H.ludoSetMode('cpu2');
H.place(2, 0, 0); H.place(2, 1, 0);        // two CPU tokens on their start (ring 26)
H.place(0, 0, 24);                          // player token on Green's gate
ok('safe square is not a block', !H.ludoBlockRings(0).has(26));
const legal = [1, 2, 3, 4, 5, 6].filter(r =>
    H.ludoLegalMoves(0, r).some(m => m.token.i === 0));
ok('all six rolls are playable', legal.length === 6, 'legal rolls: ' + legal.join());

head('Reported bug 2 — a block on the very next square');
{
    // Blue on ring 30 with a Green pair on ring 31: every roll has to cross it.
    H.ludoSetMode('cpu2');
    H.ludoResetTokens();
    const greenStep = (31 - 26 + 52) % 52;
    H.place(2, 0, greenStep); H.place(2, 1, greenStep);
    H.place(0, 0, 30);

    H.prefs.ludoBlockPassing = true;
    const walled = [1, 2, 3, 4, 5, 6].filter(r =>
        H.ludoLegalMoves(0, r).some(m => m.token.i === 0));
    ok('default rule: the token is walled in completely', walled.length === 0,
       'legal rolls: ' + walled.join());

    H.prefs.ludoBlockPassing = false;
    const free = [1, 2, 3, 4, 5, 6].filter(r =>
        H.ludoLegalMoves(0, r).some(m => m.token.i === 0));
    ok('jumping allowed: every roll but the landing one works',
       free.join() === '2,3,4,5,6', 'legal rolls: ' + free.join());
    ok('the pair still cannot be landed on',
       !H.ludoLegalMoves(0, 1).some(m => m.token.i === 0));
    ok('and still cannot be captured',
       H.ludoLegalMoves(0, 3).filter(m => m.token.i === 0)[0].captures.length === 0);
    H.prefs.ludoBlockPassing = true;
}

console.log('\n' + '='.repeat(52));
console.log('  ' + pass + ' passed, ' + fail + ' failed');
console.log('='.repeat(52) + '\n');
process.exit(fail ? 1 : 0);
