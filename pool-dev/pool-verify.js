// pool-dev verification: the v2 splice and the match. `node pool-dev/pool-verify.js`
//
// Pool is a file of its own, ATCPool.js, which the widget fetches when the panel opens
// (tools/games.js makes it). This suite checks the contract between pool-dev/ and the host:
//   1  the file, and what the widget keeps of pool, are what pool-dev/ says
//   2  nothing of v1 is left, and the file declares nothing the host has too
//   3  the host calls pool the way pool-game.js expects, and nothing else
//   4  the match, headless: frames, turns, the shot clock, ball in hand, XP,
//      records and the one-award-per-rack guard (pool-game.js on a stubbed host)
//   5  the CPU (pool-ai.js): the tiers, real pots, the throw correction, legal
//      placement, adaptive difficulty, the frame budget
//   6  the tiers in the match: the lock, pro's calls, the Game mode sheet, the record
//  10  snooker in the controller (POOL_V2_PLAN.md, Snooker, S3): the switch, nomination,
//      the choice after a foul, the D, concede, one award per rack, parking, a reload
// The DOM half of pool-game.js (the panel, input, Max, theme) needs a browser:
// host-run.js drives the real userscript in Chrome.
const fs   = require('fs');
const vm   = require('vm');
const L    = require('./load');
const games = require('../tools/games'), { trim, eolOf, TARGET } = games;

let pass = 0, fail = 0;
const ok = (name, cond, detail) => {
    if (cond) { pass++; console.log('  ✓ ' + name); }
    else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + detail : '')); }
};
const head = t => console.log('\n── ' + t + ' ' + '─'.repeat(Math.max(0, 50 - t.length)));

const host = fs.readFileSync(TARGET, 'utf8');
const src = host.replace(/\r\n/g, '\n');
const noComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');

// ── 1. Splice contract ────────────────────────────────────────────────
head('Its file, and what the widget keeps');
const made = games.build(host), poolFile = fs.readFileSync(require('path').join(__dirname, '..', 'ATCPool.js'), 'utf8');
ok('ATCPool.js is what pool-dev/ says', trim(poolFile) === trim(made.files.pool), 'run node tools/games.js');
ok('…and so is what the widget keeps of the games', trim(games.renewed(host, made.block)) === trim(host), 'run node tools/games.js');
ok('the widget asks for this very version, and says what it must fit', new RegExp("pool: \\{ file: 'ATCPool\\.js', v: '\\w{12}', fit: '" + /· fit (\w+) ·/.exec(poolFile)[1] + "' \\}").test(src));
ok('a change in what the two share changes that word; one inside the game does not', (() => {
    const fit = w => /pool: \{[^}]*fit: '(\w+)'/.exec(games.build(w).block)[1];
    return fit(src) !== fit(src.replace('function updateGameScoreBtn(', 'function updateGameScoreButton(')) && fit(src) === fit(src.replace('function prayerReset(', 'function prayerBegin('));
})());
ok('the cues the widget knows are the collection\'s: ids, names, what earns them', (() => { const P = L.game({ seed: 1 }); return P.POOL_CUES.length === P.PQ_SET.length && P.PQ_SET.every((q, i) => ['id', 'name', 'ach'].every(k => P.POOL_CUES[i][k] === q[k])); })());
ok('its parts are in dependency order', L.GAME.join() === 'pool-kit.js,pool-physics.js,pool-rules.js,pool-snooker.js,pool-modes.js,pool-tour.js,pool-camera.js,pool-cues.js,pool-render.js,pool-gpu.js,pool-pub.js,pool-gl.js,pool-sound.js,pool-hud.js,pool-tour-ui.js,pool-ai.js,pool-snooker-ai.js,pool-game.js' && L.STAY.join() === 'pool-stay.js,pool-net.js');
ok('userscript has one line ending throughout', eolOf(host) === '\n' ? host.indexOf('\r') === -1 : host.split('\r\n').length === host.split('\n').length);
ok('its theme is safe inside the file\'s template', games.cssProblem(fs.readFileSync(require('path').join(__dirname, 'pool-theme.css'), 'utf8')) === null);
ok('…and goes behind the widget\'s own rules (the Cyberpunk theme among them), as pool-table.html loads them', /getElementById\('attendance-modern-styles'\)\.after\(/.test(src) && src.includes('/* ═══ END CYBERPUNK HUD THEME ═══ */') && !src.includes('.pool-hud {'));
const block = trim(poolFile);
ok('shared Max modal helper stays in the host', !/function toggleGameMaxModal\(/.test(block) && /function toggleGameMaxModal\(/.test(src));
ok('pool storage helpers stay in the host (leaderboard + restore read them)', !/function loadPoolWinsByMode\(/.test(block) && /function loadPoolWinsByMode\(/.test(src));
ok('prayerCount stays in the host (Prayer Counter owns it)', !/let prayerCount\b/.test(block) && /let prayerCount = 0;/.test(src));

// ── 2. v1 is gone, and the block is safe in the host's scope ──────────
head('v1 removed, scope safe');
const V1 = ['drawPoolFrame', 'handlePoolMouseDown', 'handlePoolTouchStart', 'poolAnimFrame', 'poolGameRunning', 'startPoolGame',
    'poolFireShot', 'poolAITakeShot', 'poolPhysicsUpdate', 'poolBalls', 'POOL_W', 'POOL_CANVAS_H', 'poolPlayer1Pocketed', 'togglePoolModeBtn', 'startPoolGameBtn'];
const code = noComments(src) + noComments(block);
V1.forEach(n => ok('no v1 "' + n + '" left in the code', !new RegExp('\\b' + n + '\\b').test(code)));
ok('the old square #pool-canvas and its CSS are gone', !/id="pool-canvas"/.test(src) && !/#pool-canvas\s*\{/.test(src));
let parsed = null;
try { new vm.Script(src, { filename: 'AttendanceTimeCheckerPlus.js' }); } catch (e) { parsed = e.message; }
ok('the whole userscript parses (a duplicated top-level name would be a SyntaxError)', parsed === null, parsed);
{
    const decl = s => { const out = new Map(); for (const m of s.matchAll(/^    (?:async\s+)?(?:function\s+([\w$]+)|(?:let|const|var|class)\s+([\w$]+))/gm)) { const n = m[1] || m[2]; out.set(n, (out.get(n) || 0) + 1); } return out; };
    const all = decl(src), mine = decl(block), dup = [...mine.keys()].filter(n => all.has(n) || mine.get(n) > 1);
    ok('every top-level name of the game is declared once, and not in the widget too', mine.size > 500 && !dup.length, dup.join(', '));
}

// ── 3. Host wiring ────────────────────────────────────────────────────
head('Host wiring');
ok('switchGame opens pool\'s file on #pool-root, with no controls row', /pool: \{ el: 'pool-root', noControls: true, icon: 'g-pool', title: \(\) => [^\n]*'8-Ball Pool'\), start: \(\) => gameOpen\('pool'\) \}/.test(src));
ok('switchGame leaves through stop(), and drops the file unless it is busy', /case 'aim':\n\s+case 'pool':\n\s+gameLeave\(currentGame\);\n\s+break;/.test(src) && /g\.on = false; g\.stop\(\);\n\s+if \(!g\.busy\(\)\) gameDrop\(key\);/.test(src));
{
    // Everything the widget calls of a game, and nothing the game does not answer with.
    const F = Object.keys(L.game({ seed: 1 }).POOL_FACE), said = new Set([...code.matchAll(/gameMods(?:\.pool|\[\w+\])\??\.(\w+)/g), ...src.matchAll(/\bg\??\.(start|stop|busy|drop|live|theme|now|score|sound|css)\b/g)].map(m => m[1]).filter(k => k !== 'css' && k !== 'on'));    // on: the widget's own note that it has started it
    ok('what the widget calls of pool is what pool answers with', said.size >= 10 && [...said].every(k => F.includes(k)), [...said].filter(k => !F.includes(k)).join(', ') || said.size);
}
ok('the panel element is #pool-root, shown and hidden with the canvases', /<div id="pool-root" class="pool-root" style="display:none;"><\/div>/.test(src));
ok('the header keeps the title and the wins button only', /<div id="pool-scoreboard" class="snake-scoreboard" style="display: none;">\n\s+\$\{gameScoreBtn\('pool', 'pool-wins'\)\}/.test(src) && !src.includes('pool-turn-label'));
ok('there is no Play button, and no controls row is shown', /<div id="pool-controls" class="snake-controls" style="display: none;"><\/div>/.test(src) &&
   !/getElementById\('pool-controls'\); if \(c\) c\.style\.display = 'flex'/.test(src));
ok('Escape no longer resets a pool frame', !/case 'pool': resetPoolGame\(\); break;/.test(src));
ok('the bridges only the old buttons used are gone', !/window\.(startPoolGameBtn|resetPoolGameBtn|togglePoolModeBtn|togglePoolMaximizeBtn) =/.test(src));
ok('userPreferences defaults poolCamera, poolLean and poolShotCam',
   /poolCamera: '3d',/.test(src) && /poolLean: 0,/.test(src) && /poolShotCam: 'overhead',/.test(src));
ok('⚙️ offers the shot camera: Overhead or Stay 3D', /sel\('poolShotCam', [^\n]*?\['overhead', [^\n]*?\['3d', /.test(src));
{
    const m = /function createSettingsModal\(\) \{[\s\S]*?\n    \}\n/.exec(src), fn = m ? m[0] : '';
    // A dropdown's values, from its sel('pref', label, [[value, text], ...]) row.
    const opts = pref => { const r = new RegExp("sel\\('" + pref + "', '(?:[^'\\\\]|\\\\.)*', \\[(.*)\\]\\]").exec(fn); return r ? [...r[1].matchAll(/\['([^']*)', /g)].map(x => x[1]).join() : null; };
    ok('⚙️ groups its rows behind a tab strip: General, Theme, Cue Games, Ludo',
       [...fn.matchAll(/data-settings-tab="(\w+)"/g)].map(x => x[1]).join() === 'general,theme,cue,ludo' &&
       [...fn.matchAll(/data-settings-group="(\w+)"/g)].map(x => x[1]).join() === 'general,theme,cue,ludo');
    ok('…the cue games\' tab heads its rows: both games, then pool, then snooker',
       /data-settings-group="cue"[\s\S]*?Both games[\s\S]*?sel\('poolShotCam'[\s\S]*?attIcon\('g-pool'\)\} 8-Ball Pool[\s\S]*?sel\('poolClock'[\s\S]*?attIcon\('snooker'\)\} Snooker[\s\S]*?sel\('snookerClock'[\s\S]*?data-settings-group="ludo"/.test(fn));
    ok('the cue game is not a ⚙️ setting any more (the header switches it)', opts('poolVariant') === null);
    ok('⚙️ Aim Guide is Full or None: no lengths to pick, so a cue\'s line is the same for everyone', opts('poolGuideLen') === 'full,none');
    const gameJs = fs.readFileSync(require('path').join(__dirname, 'pool-game.js'), 'utf8');
    ok('⚙️ Ball Ring: On or Off, on by default; Off leaves the nominated ball unringed, and redraws', opts('snookerRing') === 'on,off' && /snookerRing: 'on',/.test(src) &&
       /ringPref: 'snookerRing'/.test(gameJs) && /ring: aiming && S\.nom >= 0 && userPreferences\[R\.ringPref\] !== 'off'/.test(gameJs) && /userPreferences\[R\.ringPref\], cue\.id/.test(gameJs));
    ok('⚙️ Shot Clock: the tournament\'s choices for each game', opts('poolClock') === '30,45,0' && opts('snookerClock') === '30,45,60,0');
    ok('…read back as numbers, and the panel follows them', /numericPrefs = \[[^\]]*'poolClock', 'snookerClock'\]/.test(fn) && /\n\s*gameMods\.pool\?\.pref\(pref\);/.test(fn));
    ok('userPreferences defaults the clocks and 2 Players\' names', /poolClock: 30,/.test(src) && /snookerClock: 45,/.test(src) && /poolP1Name: '',/.test(src) && /poolP2Name: '',/.test(src));
    ok('the pool panel\'s title is the game\'s own once it is there', /if \(gameKey === 'pool' && gameMods\.pool\) gameMods\.pool\.title\(el\);/.test(src));
}
ok('applyPreferences tells the games the theme changed', /applyGameMode\(\);\n[^\n]*\n\s+Object\.values\(gameMods\)\.forEach\(g => g\.theme\(\)\);\n[^\n]*ksOnThemeChange\(\);\n    \}/.test(src));
{
    const m = /function toggleGameMaxModal\(cfg\) \{[\s\S]*?\n    \}\n/.exec(src);
    const fn = m ? m[0] : '';
    ok('toggleGameMaxModal: a cfg.build branch that hands the game an empty panel', /if \(!openState && cfg\.build\) \{[\s\S]*?cfg\.build\(panel\);[\s\S]*?return true;\n        \}/.test(fn));
    ok('toggleGameMaxModal: the build branch never moves a canvas', !/cfg\.build\) \{[\s\S]*?(canvas\.width|placeholder\.style)[\s\S]*?return true;\n        \}\n\n        if \(!openState\) \{/.test(fn));
    ok('toggleGameMaxModal: closing runs cfg.unbuild', /if \(openState\.unbuild\) openState\.unbuild\(\);/.test(fn));
    ok('toggleGameMaxModal: no canvas path left, every game brings a build', !/bufferW|placeholder/.test(fn));
}
ok('togglePoolMaximize uses the build hook on #pool-root', /canvasId: 'pool-root',[\s\S]{0,200}?build: poolBuildMax,[\s\S]{0,60}?unbuild: poolUnbuildMax/.test(block));
ok('the leaderboard asks pool for its mode and tier (snake-verify.js works them out)', (() => { const P = L.game({ seed: 1 }); P.poolMode = 'pvp'; P.poolCpuTier = 'hard'; const n = P.POOL_FACE.now(); return n.mode === 'pvp' && n.tier === 'hard'; })() && /gameMods\.pool \? gameMods\.pool\.now\(\) : \{ mode: 'cpu', tier: 'normal' \}/.test(src));
ok('Pool Shark counts the wins as they are kept, which pool writes before the award', /poolShark: lsInt\('poolGamesWon'\) >= 100,/.test(src));

// ── 3a. Put away, and taken up again ──────────────────────────────────
// Another game takes the panel: the file goes, and its next copy goes on. In a browser, with the panel: tools/games-run.js.
head('Put away and taken up again');
{
    const next = (P, prefs) => { const kept = P.poolDrop(), Q = L.game({ seed: 9, store: P.store, prefs }); Q.poolUseGame(P.poolS.game); Q.poolTakeUp(kept); return [Q, kept]; }, still = Q => Q.poolS.world.balls.map(b => [b.id, Math.round(b.x * 1e3), Math.round(b.y * 1e3), b.state]).join('|');
    const play = (P, a) => { const S = P.poolS; S.handoff = 0; S.phase = 'aim'; S.aim = a; S.shot = P.poolHumanShot ? P.poolHumanShot(70) : null; P.poolStrikeNow(); };
    let P = L.game({ seed: 4 }); P.poolUseGame('pool'); P.poolMode = 'pvp'; P.poolNewFrame(1); P.poolS.frames = [2, 1]; play(P, 0.01);
    const moving = P.poolS.phase === 'moving', [Q, k] = next(P);
    ok('left mid-shot: the shot is played out and judged, then every ball lies where it came to rest', moving && Q.poolS.phase !== 'moving' && still(Q) === still(P) && Q.poolS.frame.turn === P.poolS.frame.turn, P.poolS.phase);
    ok('…in the same mode, with the same score, and what is handed over is plain data', Q.poolMode === 'pvp' && Q.poolS.frames.join() === '2,1' && JSON.stringify(JSON.parse(JSON.stringify(k))) === JSON.stringify(k));
    P = L.game({ seed: 4 }); P.poolUseGame('pool'); P.poolMode = 'pvp'; P.poolNewFrame(2); P.poolS.frames = [1, 3]; P.poolS.frame.over = true; P.poolS.phase = 'over'; P.poolClearSaved();
    { const [N] = next(P); ok('a decided frame: the next one is racked, the other breaks, the score stands', N.poolMode === 'pvp' && N.poolS.frame.isBreak && N.poolS.breaker === 1 && N.poolS.frames.join() === '1,3'); }
    P = L.game({ seed: 6 }); P.poolUseGame('snooker'); P.poolNewFrame(1); P.poolS.frame.scores = { 1: 31, 2: 12 };
    { const [N] = next(P); ok('a snooker frame keeps its points', N.poolS.game === 'snooker' && N.poolS.frame.scores[1] === 31 && N.poolS.frame.scores[2] === 12); }
    P = L.game({ seed: 7 }); P.poolUseGame('pool'); P.poolS.tour.t = P.ptCreate({ names: ['You', 'Ali', 'Bea', 'Cem'], you: 0, seed: 3, name: 'Open' }); P.poolTourSeat(P.ptNext(P.poolS.tour.t)); play(P, 0.02);
    { const id = P.poolS.tour.matchId, [N] = next(P); ok('a tournament\'s match goes on from its last shot, unasked', N.poolMode === 'tour' && N.poolS.tour.matchId === id && !N.poolS.tour.dialog && still(N) === still(P)); }
    P = L.game({ seed: 8 }); P.poolUseGame('pool'); P.poolNewFrame(1); P.poolS.tour.t = null; P.poolS.tour.setup = { n: 5, names: ['You', 'Ali', 'Bea', 'Cem', 'Dua'] }; P.poolS.tour.screen = 'setup';
    { const [N] = next(P); ok('names typed for a tournament are still there', N.poolS.tour.screen === 'setup' && N.poolS.tour.setup.names[4] === 'Dua'); }
    P = L.game({ seed: 9 }); P.poolUseGame('pool'); P.poolNewFrame(1); P.poolMode = 'net'; P.poolS.netRoom = { id: 'r', seat: 1, names: ['A', 'B'], closed: false, seed: 1 }; const stay = P.poolBusy(); P.poolS.netRoom.closed = true;
    { const free = !P.poolBusy(), [N] = next(P); ok('online: it stays while the match is on; after it you are back on your own table', stay && free && N.poolMode === 'cpu' && !P.poolNet.on.start); }
}

// ── 3b. The game seam (POOL_V2_PLAN.md, Snooker, Phase S0) ─────────────
// Pool and snooker share the controller, HUD and renderer. What differs is one profile per
// game in POOL_GAMES; nothing else may name a game's rules, CPU, rack or storage, or the
// second game would have to be threaded through by hand. pool-fingerprint.js
// (snooker-verify.js §0) proves pool itself plays, judges, plans and draws as before.
head('Game seam');
{
    const rd = f => fs.readFileSync(require('path').join(__dirname, f), 'utf8').replace(/\r\n/g, '\n');
    const gameSrc = noComments(rd('pool-game.js'));
    const a = gameSrc.indexOf('    const POOL_GAMES = {'), b = gameSrc.indexOf('    const poolRules = ');
    const outside = a > 0 && b > a ? gameSrc.slice(0, a) + gameSrc.slice(b) : gameSrc;
    const named = (outside.match(/\b(?:pr|pa|ps|pn|PN_)[A-Z]\w*|\bP[AS]_\w*|\bPG_BALL_COLOURS\b|\bppRack\b|\bPOOL_(?:TOUR|CAB)_KEY\b|'(?:pool|snooker|nine)(?:WinsByTier|CpuRecord|Frame|Record|WinsByMode)'|userPreferences\.(?:poolDifficulty|snooker\w+)/g) || []);
    ok('pool-game.js: POOL_GAMES is the one place a game\'s rules, CPU, rack and storage are named', a > 0 && b > a && !named.length, [...new Set(named)].join(', '));
    const hudSrc = noComments(rd('pool-hud.js'));
    const rulesCalls = hudSrc.match(/\bp[rs][A-Z]\w*\(/g) || [];
    ok('pool-hud.js: the HUD takes the shooter\'s status from the controller, and calls no rules', !rulesCalls.length, rulesCalls.join(', '));
    const renderSrc = noComments(rd('pool-render.js'));
    ok('pool-render.js: ball colours only through pgBallLook', (renderSrc.match(/PG_BALL_COLOURS/g) || []).length === 2 && !/PG_BALL_COLOURS/.test(hudSrc));
    const P = L.game({ seed: 3 }), R = P.POOL_GAMES.pool;
    const need = ['id', 'title', 'icon', 'lb', 'xpType', 'diffPref', 'diffs', 'keys', 'world', 'rack', 'cueHome', 'newFrame', 'status', 'judge', 'apply', 'timeout', 'text',
        'legal', 'canPlace', 'clampPlace', 'placeCue', 'tracksPot', 'ballCount', 'validFrame', 'tourDefaults', 'cpu', 'frameXP', 'fileResult', 'wins'];
    ok('the pool profile has every part the controller asks for', need.every(k => R[k] !== undefined), need.filter(k => R[k] === undefined).join(', '));
    const SN = P.POOL_GAMES.snooker;
    ok('the snooker profile has every part the pool profile has, and its own choice, concede and reload parts',
       need.every(k => SN[k] !== undefined) && ['choose', 'choices', 'choiceNotice', 'concede', 'resultText', 'prime', 'rackPref'].every(k => SN[k]) && SN.keys.frame === 'snookerFrame' && R.keys.frame === 'poolFrame',
       need.filter(k => SN[k] === undefined).join(', '));
    ok('pool\'s storage keys are the ones the host and old saves use',
       R.keys.cpuRec === 'poolCpuRecord' && R.keys.byTier === 'poolWinsByTier' && R.keys.tour === 'poolTournament' && R.keys.cab === 'poolTrophyCabinet' && R.xpType === 'pool' && R.lb === 'pool');
    ok('poolRules() is pool by default, and for an unknown game', P.poolRules() === R && (P.poolS.game = 'nope', P.poolRules() === R));
    P.poolS.game = 'pool';
    let looks = true;
    for (let id = 0; id < 16; id++) {
        const l = P.pgBallLook('pool', id);
        if (id === 0 ? !l.cue : l.colour !== P.PG_BALL_COLOURS[id > 8 ? id - 8 : id] || l.stripe !== (id > 8) || !l.number) looks = false;
    }
    ok('pgBallLook(\'pool\') is pool\'s balls: the cue, eight colours, stripes above 8, every one numbered', looks);
    ok('an unknown game draws pool\'s balls', P.pgBallLook('nope', 9).stripe === true);
    const cfg = P.ppCreateWorld().cfg;
    ok('sizes drawn round a ball scale by R/14, which is exactly 1 at pool\'s R', P.pgK(cfg) === 1 && cfg.ballR === 14);
    ok('rail and nose heights: pool\'s 16 and 10 unless a table sets its own', P.pgRailZ(cfg) === 16 && P.pgNoseZ(cfg) === 10 && P.pcRailTop(cfg) === 16 &&
       P.pgRailZ(Object.assign({}, cfg, { railZ: 8.4 })) === 8.4 && P.pcRailTop(Object.assign({}, cfg, { railZ: 8.4 })) === 8.4);
    ok('pool\'s table has no marks of its own: the renderer draws its two spots', !P.ppCreateWorld().table.marks &&
       JSON.stringify(P.pgMarks(P.ppCreateWorld().table).spots.map(s => [s.x, s.y, s.r])) === JSON.stringify([[250, 0, 3], [-250, 0, 3]]));
    P.poolUseGame('pool');
    ok('poolUseGame sets the game and its table config, and drops the camera and cache', P.poolS.game === 'pool' && P.poolS.cfg.ballR === 14 && P.poolS.director === null);
}

// ── 4. The match, headless ────────────────────────────────────────────
head('The match (pool-game.js)');
// Seat 1 plays planner shots through the same strike path the input uses;
// seat 2 is whatever the controller does (its CPU, or a scripted second human in pvp).
function human(P, S) {
    if (S.phase === 'bih') { const p = P.paPlace(S.world, S.frame, S.rng); P.prPlaceCue(S.world, p[0], p[1]); S.placed = true; S.phase = 'aim'; }
    if (S.phase === 'aim') {
        const job = P.paPlan(S.world, S.frame, { rng: S.rng }); job.step();
        S.called = job.shot.call; S.shot = job.shot; S.phase = 'strike'; S.strikeT = 0;
    }
}
function playFrame(P, maxTicks) {
    const S = P.poolS;
    let n = 0;
    while (S.phase !== 'over' && n++ < (maxTicks || 60000)) {
        if (S.handoff) P.poolOn.ready();
        if (S.frame.turn === 1 || P.poolMode === 'pvp') human(P, S);
        P.poolTick(16);
    }
    return S;
}
{
    const P = L.game({ seed: 11 });
    const S = P.poolS;
    P.poolNewFrame(1);
    ok('a new frame racks 16 balls with ball in hand in the kitchen', S.world.balls.length === 16 && S.phase === 'bih' && S.frame.ballInHand === 'kitchen');
    ok('the cue ball starts inside the kitchen, off the head string', S.world.balls[0].x === S.world.table.headX - 80);
    ok('seat 1 is "You" without a leaderboard name; the CPU is seat 2', P.poolNames()[1] === 'You' && P.poolNames()[2] === 'CPU');
    const named = L.game({ name: 'Ayesha Khan the Magnificent' });
    ok('a registered name is used, clipped to 16 characters', named.poolNames()[1] === 'Ayesha Khan the ');

    // Ball in hand pauses the clock; aiming runs it; the hand-off holds it.
    S.clockLeft = 30;
    for (let i = 0; i < 60; i++) P.poolTick(50);
    ok('the shot clock waits while the ball is in hand', S.clockLeft === 30);
    P.prPlaceCue(S.world, S.world.table.headX - 60, 0); S.placed = true; S.phase = 'aim';
    for (let i = 0; i < 20; i++) P.poolTick(50);
    ok('the shot clock runs while you aim', Math.abs(S.clockLeft - 29) < 1e-9, S.clockLeft);
    P.poolOn.replace();
    ok('Move cue ball goes back to placing', S.phase === 'bih' && !S.placed);
    const held = S.clockLeft;
    for (let i = 0; i < 40; i++) P.poolTick(50);
    ok('…and the clock holds there, not reset and not running', S.clockLeft === held);
    S.placed = true; S.phase = 'aim';
    S.clockLeft = 0.01;
    P.poolTick(16);
    ok('out of time on the break: the break passes to the CPU, from the kitchen',
       S.frame.turn === 2 && S.phase === 'bih' && S.frame.ballInHand === 'kitchen' && S.toast && /Out of time/.test(S.toast.title));

    // The CPU's turn, left entirely to the controller.
    let t = 0, struck = false, clockMoved = false, humanCould = false;
    const cpuClock = S.clockLeft;
    while (t++ < 4000 && !struck) {
        P.poolTick(16);
        if (S.phase === 'moving') struck = true;
        else { if (S.clockLeft !== cpuClock) clockMoved = true; if (P.poolCanAct()) humanCould = true; }
    }
    ok('the CPU places the cue ball and breaks by itself', struck && S.world.balls[0].x <= S.world.table.headX, t + ' ticks');
    ok('the shot clock never runs on the CPU\'s turn', !clockMoved);
    ok('no human input is taken on the CPU\'s turn', !humanCould);
}
{
    // Whole frames against the CPU: one award each, filed where it belongs.
    let wins = 0, losses = 0, awards = 0, bad = 0, dialogBad = 0;
    for (let k = 0; k < 6; k++) {
        const P = L.game({ seed: 100 + k });
        P.poolNewFrame(1 + (k % 2));
        const S = playFrame(P);
        if (S.phase !== 'over') { bad++; continue; }
        const r = JSON.parse(P.store.poolRecord), w = S.result.win;
        awards += P.log.xp.length;
        if (w) wins++; else losses++;
        if (P.log.xp.length !== 1 || P.log.xp[0].perf.won !== w) bad++;
        if (w && (P.store.poolGamesWon !== '1' || JSON.parse(P.store.poolWinsByMode).cpu !== 1 || r.p1Wins !== 1)) bad++;
        if (!w && (P.store.poolGamesWon || '0') !== '0' && P.store.poolGamesWon !== undefined) bad++;
        if (!w && r.p2Wins !== 1) bad++;
        const seat = w ? 1 : 2;
        if (S.frames[seat - 1] !== 1 || S.frames[2 - seat] !== 0) dialogBad++;
        if (S.result.title !== (w ? 'You win' : 'CPU wins') || S.result.delta !== (w ? '+1 WIN' : '+1 LOSS')) dialogBad++;
        // The same rack cannot pay twice, however it is asked to.
        P.poolEndFrame({ winner: 1 }); P.poolEndFrame({ winner: 2 });
        if (P.log.xp.length !== 1) bad++;
    }
    ok('6 frames vs the CPU all finish, each paying exactly once and filed by result', bad === 0, 'wins ' + wins + ', losses ' + losses + ', awards ' + awards + ', bad ' + bad);
    ok('the frame count and the frame-over dialog follow the winner', dialogBad === 0, dialogBad);
}
{
    const P = L.game({ seed: 5 });
    const S = P.poolS;
    P.poolNewFrame(1);
    const before = S.rackId;
    P.resetPoolGame();
    ok('Reset mid-frame racks again and pays nothing', S.rackId === before + 1 && P.log.xp.length === 0);
    P.poolEndFrame({ winner: 1 });
    P.poolOn.primary();
    ok('NEW FRAME is a new rack, and the breaker alternates', S.rackId === before + 2 && S.frame.breaker === 2);
    P.poolEndFrame({ winner: 1 });
    ok('…so the next win pays again', P.log.xp.length === 2);
    P.togglePoolMode();
    ok('switching mode racks again, clears the frame count and updates the wins button',
       P.poolMode === 'pvp' && S.frames.join() === '0,0' && P.log.scoreBtn.length > 0 && P.log.scoreBtn[P.log.scoreBtn.length - 1].game === 'pool');
    ok('2 Players names the seats Player 1 / Player 2', P.poolNames()[1] === 'Player 1' && P.poolNames()[2] === 'Player 2');
}
{
    // Pot XP (problem 8, fixed in Phase 8): your pots against the CPU only; 2 Players pays no pots.
    const count = mode => {
        let seat1 = 0, seat2 = 0;
        for (let k = 0; k < 4; k++) {
            const P = L.game({ seed: 40 + k });
            if (mode === 'pvp') P.togglePoolMode();
            P.poolNewFrame(1);
            const S = P.poolS;
            let last = P.log.notes.length, n = 0;
            while (S.phase !== 'over' && n++ < 60000) {
                if (S.handoff) P.poolOn.ready();
                const seat = S.frame.turn;
                if (seat === 1 || P.poolMode === 'pvp') human(P, S);
                P.poolTick(16);
                if (P.log.notes.length > last) { if (seat === 1) seat1++; else seat2++; last = P.log.notes.length; }
            }
        }
        return [seat1, seat2];
    };
    const cpu = count('cpu'), pvp = count('pvp');
    ok('vs the CPU, pot XP is paid for your pots only (problem 8)', cpu[0] > 0 && cpu[1] === 0, cpu.join('/'));
    ok('in 2 Players, pots pay nothing: the XP would land on this account for either seat (problem 8)', pvp[0] === 0 && pvp[1] === 0, pvp.join('/'));
}
{
    // A foul in 2 Players hands the table over: the next player takes the seat first.
    const P = L.game({ seed: 9 });
    P.togglePoolMode();
    const S = P.poolS;
    P.poolNewFrame(1);
    P.prPlaceCue(S.world, S.world.table.headX - 60, 0); S.placed = true; S.phase = 'aim';
    S.shot = { angle: Math.PI, speed: 300, tipX: 0, tipY: 0, call: -1 };   // away from the rack: no contact, a foul
    S.phase = 'strike'; S.strikeT = 0;
    let n = 0;
    while (S.phase !== 'bih' && S.phase !== 'aim' && n++ < 4000) P.poolTick(16);
    ok('a foul in 2 Players: Pass to Player 2, and the clock waits for READY', S.handoff === 2 && S.frame.turn === 2 && S.fouled === 1);
    const c0 = S.clockLeft;
    for (let i = 0; i < 30; i++) P.poolTick(50);
    ok('…the clock does not run during the hand-off', S.clockLeft === c0);
    P.poolOn.ready();
    ok('READY clears the hand-off and restarts the clock', S.handoff === 0 && S.clockLeft === P.POOL_CLOCK_S);
}
{
    // Esc cancels a power stroke and stops there, so neither the Max modal nor a
    // host shortcut sees it. Other keys go on as normal.
    const P = L.game();
    const S = P.poolS;
    P.poolNewFrame(1);
    S.attached = true; S.phase = 'aim';
    S.drag = { kind: 'power', x: 0, y: 0, ax: [0, -1], reach: 140 }; S.power = 60;
    let stopped = 0, prevented = 0;
    P.poolOnKey({ key: 'Escape', preventDefault: () => prevented++, stopImmediatePropagation: () => stopped++, target: {} });
    ok('Esc cancels the stroke and nothing else sees the key', S.drag === null && S.power === 0 && stopped === 1 && prevented === 1);
    P.poolOnKey({ key: 'Escape', preventDefault: () => prevented++, stopImmediatePropagation: () => stopped++, target: {} });
    ok('with no stroke, Esc passes on (the Max modal closes itself)', stopped === 1);
    S.armed = true; const a0 = S.aim;
    P.poolOnKey({ key: 'ArrowLeft', preventDefault: () => prevented++, stopImmediatePropagation: () => {}, target: { tagName: 'DIV' } });
    ok('← turns the aim 0.05° while the table has the mouse', Math.abs(S.aim - a0 - 0.05 * Math.PI / 180) < 1e-12);
    P.poolOnKeyUp({ key: 'ArrowLeft' });
    P.poolOnKey({ key: 'ArrowLeft', preventDefault: () => prevented++, stopImmediatePropagation: () => {}, target: { tagName: 'INPUT' } });
    ok('…but not while a slider or field has focus', Math.abs(S.aim - a0 - 0.05 * Math.PI / 180) < 1e-12);
    {
        // Held: the OS's repeats do nothing; after a beat the aim turns, faster the longer it is held.
        const deg = () => (S.aim - a1) * 180 / Math.PI, down = { key: 'ArrowRight', preventDefault() {}, stopImmediatePropagation() {}, target: {} };
        const a1 = S.aim;
        P.poolOnKey(down);
        P.poolOnKey(Object.assign({}, down, { repeat: true }));
        P.poolOnKey(Object.assign({}, down, { repeat: true }));
        ok('a tap is one step: key repeats add nothing', Math.abs(deg() + 0.05) < 1e-9);
        P.poolAimHoldTick(250);
        ok('…and nothing more before the hold beat (260 ms)', Math.abs(deg() + 0.05) < 1e-9);
        const at = () => deg();
        for (let i = 0; i < 30; i++) P.poolAimHoldTick(16);       // ~0.5 s in
        const early = -at();
        for (let i = 0; i < 125; i++) P.poolAimHoldTick(16);      // to ~2.5 s
        const mid = -at();
        for (let i = 0; i < 30; i++) P.poolAimHoldTick(16);
        const lateRate = (-at() - mid) / 0.48;
        ok('held, the aim turns slowly at first, then sweeps (pool tops out at 30°/s)', early > 0.05 && early < 1.2 && early < lateRate / 10 && Math.abs(lateRate - 30) < 0.5, early.toFixed(3) + '° early, ' + lateRate.toFixed(2) + '°/s late');
        P.poolOnKeyUp({ key: 'ArrowRight' });
        const stop = S.aim;
        P.poolAimHoldTick(500);
        ok('letting go stops it at once', S.aim === stop && !S.aimHold);
    }
    // Free spin: the tip you place is the tip the physics strikes with.
    P.prPlaceCue(S.world, S.world.table.headX - 60, 0); S.placed = true; S.phase = 'aim';
    P.poolOn.tip({ x: 0.3, y: -0.9 });
    const clamped = S.tip;
    ok('a dragged tip is clamped to the miscue ring', Math.abs(Math.hypot(clamped.x, clamped.y) - 0.6) < 1e-12 && clamped.y < 0);
    P.poolOn.tipStep({ x: -0.05, y: 0 });
    ok('arrow steps move it and stay inside the ring', Math.hypot(S.tip.x, S.tip.y) <= 0.6 + 1e-12 && S.tip.x < clamped.x);
    const want = S.tip;
    S.power = 40; S.phase = 'strike'; S.strikeT = 0;
    for (let i = 0; i < 10 && S.phase === 'strike'; i++) P.poolTick(16);
    const strike = S.world.log.find(e => e.type === 'strike');
    ok('the strike uses exactly that tip', strike && Math.abs(strike.tipX - want.x) < 1e-12 && Math.abs(strike.tipY - want.y) < 1e-12, strike && [strike.tipX, strike.tipY]);
    for (let i = 0; i < 4000 && (S.phase === 'moving' || S.phase === 'strike'); i++) P.poolTick(16);
    ok('the tip goes back to the centre for the next shot', S.tip.x === 0 && S.tip.y === 0 && !S.spinOpen);
    // Power: a dead zone either side of the press (behind or in front of the cue) holds 0%,
    // and a release at 0% calls the stroke off; anything above 0% plays.
    S.phase = 'aim'; S.drag = { kind: 'power', x: 100, y: 100, ax: [0, -1], reach: 140 }; S.power = 0;
    P.poolOnMove({ clientX: 0, clientY: 0, target: {}, shiftKey: false });
    const inZone = S.power;
    S.drag = { kind: 'power', x: 100, y: 100, ax: [0, -1], reach: 140 };
    S.power = 0; P.poolOnUp();
    ok('a release at 0% cancels the stroke', S.phase === 'aim' && S.power === 0);
    S.drag = { kind: 'power', x: 100, y: 100, ax: [0, -1], reach: 140 }; S.power = 0.6; P.poolOnUp();
    ok('…but any power above 0% plays (it used to need 3%)', S.phase === 'strike');
    for (let i = 0; i < 4000 && (S.phase === 'moving' || S.phase === 'strike'); i++) P.poolTick(16);
    ok('the dead zone is 20 px either way', P.POOL_DEAD_PX === 20 && inZone !== undefined);
    P.poolOn.camera('2d'); P.poolOn.lean(80);
    ok('the camera and lean are remembered in userPreferences', P.host.userPreferences.poolCamera === '2d' && P.host.userPreferences.poolLean === 80 && P.log.saves >= 1);
    P.host.userPreferences.poolShotCam = '3d';
    ok('the shot camera comes from ⚙️ (userPreferences.poolShotCam)', P.poolCamInput().shotCam === '3d' && P.poolCamInput().camera === '2d');
}

{
    // A foul's toast has no timer. Against the CPU no hand-off clears it, so placing the cue
    // ball must, or the spin control (and the hint and call card) stay hidden all shot.
    const P = L.game({ seed: 12 }), S = P.poolS;
    P.poolNewFrame(1);
    Object.assign(S.frame, { isBreak: false, ballInHand: 'anywhere', turn: 1 });
    S.phase = 'bih'; S.placed = false; S.fouled = 2;
    P.poolShowToast({ kind: 'foul', title: 'Foul · scratch', sub: 'Ball in hand to You' });
    S.drag = { kind: 'place' }; P.prPlaceCue(S.world, -200, 100);
    P.poolOnUp();
    ok('ball in hand after a CPU foul: placing the ball takes the foul toast down, the FOUL tag stays',
       S.phase === 'aim' && S.placed && S.toast === null && S.fouled === 2);
    P.poolShowToast({ kind: 'notice', title: 'CPU plays on', sub: '' });
    S.phase = 'bih'; S.drag = { kind: 'place' }; P.poolOnUp();
    ok('…a notice keeps its own timer', S.toast && S.toast.kind === 'notice');
}
{
    // 2 Players' names, from the Game mode sheet.
    const P = L.game({ name: 'Ayesha' }), S = P.poolS;
    P.poolNewFrame(1); P.togglePoolMode();
    ok('2 Players, unnamed: you (by your leaderboard name) and Player 2', P.poolNames()[1] === 'Ayesha' && P.poolNames()[2] === 'Player 2');
    P.poolOn.pvpName({ seat: 1, value: '  Bilal ' }); P.poolOn.pvpName({ seat: 2, value: 'Zainab the Very Long Name' });
    ok('typed names play at once, trimmed, 16 characters at most', P.poolNames()[1] === 'Bilal' && P.poolNames()[2] === 'Zainab the Very' && P.host.userPreferences.poolP2Name.length === 16);
    P.poolOn.pvpName({ seat: 1, value: '' });
    ok('an emptied name goes back to its default', P.poolNames()[1] === 'Ayesha');
    P.togglePoolMode();
    ok('Vs CPU keeps You and CPU', P.poolNames()[1] === 'Ayesha' && P.poolNames()[2] === 'CPU');
    const before = JSON.stringify(P.host.userPreferences);
    P.poolOn.pvpName({ seat: 3, value: 'x' });
    ok('a seat that is not 1 or 2 is ignored', JSON.stringify(P.host.userPreferences) === before);
}
{
    // ⚙️ Shot Clock for quick frames, per game; a tournament keeps its own.
    const P = L.game({ prefs: { poolClock: 45, snookerClock: 0 } }), S = P.poolS;
    P.poolNewFrame(1);
    ok('⚙️ Pool Shot Clock 45: the quick frame runs a 45 s clock', S.clockTotal === 45 && S.clockLeft === 45);
    P.poolSetVariant('snooker');
    ok('⚙️ Snooker Shot Clock Off: no clock', S.clockTotal === 0);
    P.host.userPreferences.snookerClock = 60; P.poolOnPrefChange('snookerClock');
    ok('turned on mid-turn, it starts full', S.clockTotal === 60 && S.clockLeft === 60);
    S.clockLeft = 50; P.host.userPreferences.snookerClock = 30; P.poolOnPrefChange('snookerClock');
    ok('shortened mid-turn, the turn keeps what it has within the new limit', S.clockTotal === 30 && S.clockLeft === 30);
    P.host.userPreferences.snookerClock = 'nonsense'; P.poolOnPrefChange('snookerClock');
    ok('a value it does not offer falls back to the game\'s own (snooker 45)', S.clockTotal === 45);
    P.poolSetVariant('pool');
    ok('pool keeps its own pick', S.clockTotal === 45);
    S.clockLeft = 40; P.poolSetVariant('snooker'); P.host.userPreferences.poolClock = 30; P.poolSetVariant('pool');
    ok('a parked frame comes back within a clock lowered meanwhile', S.clockTotal === 30 && S.clockLeft === 30);
}
{
    // ⚙️ Aim Guide None: the shot the HUD keeps its overlays off ends at the contact.
    const P = L.game(), S = P.poolS;
    P.poolNewFrame(1);
    S.world.balls.forEach(b => { if (b.id > 1) b.state = 'pocketed'; });
    P.prPlaceCue(S.world, -300, 0);
    Object.assign(S.world.balls.find(b => b.id === 1), { x: 0, y: 0 });
    S.phase = 'aim'; S.aim = 0; S.guideKey = ''; P.poolRefreshGuide();
    const v = P.pcView(P.pcOrtho(400, 300, S.cfg));
    const full = P.poolShotPath(v);
    P.host.userPreferences.poolGuideLen = 'none';
    const none = P.poolShotPath(v);
    ok('Aim Guide None: guide length 0, and the shot path stops at the contact', P.poolGuideLen() === 0 && none.dots.length === 1 && full.dots.length > 1 && none.segs.length < full.segs.length);
    ok('an old Long, Medium or Short, or an unknown value, reads as Full', ['long', 'medium', 'short', 'bogus'].every(v => { P.host.userPreferences.poolGuideLen = v; return P.poolGuideLen() === 112; }));
    // Hawkeye: the typed word turns max guides on, past ⚙️ Guideline None, until typed again; never online.
    const type = w => [...w].forEach(k => P.poolHawkKey({ key: k, target: null }));
    const pathLen = pts => pts.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
    P.host.userPreferences.poolGuideLen = 'none';
    type('dead shot'); const half = P.poolHawk();
    type('xdeadshot'); S.guideKey = ''; P.poolRefreshGuide();
    const hawk = P.poolShotPath(v);
    ok('Hawkeye: the word turns it on (a near miss does not), kept in this browser, and None still draws the paths',
       !half && P.poolHawk() && P.store.poolHawk === '1' && hawk.segs.length > none.segs.length && hawk.dots.length >= 2 && S.guide.objPath && S.guide.objPath.length > 1);
    const bank = { angle: Math.PI / 2 - 0.3, speed: 1600, tipX: 0, tipY: 0 };
    ok('…and the cue ball\'s path is followed two table lengths, not 200 u', pathLen(P.pgGuide(S.world, bank, 4 * S.cfg.halfLength).after) > 2 * pathLen(P.pgGuide(S.world, bank).after));
    // Full ball into the end rail's middle (no pocket there): the object ball's path comes back off it.
    const xs = P.pgGuide(S.world, { angle: 0, speed: 1600, tipX: 0, tipY: 0 }, 4 * S.cfg.halfLength, true).objPath.map(p => p[0]);
    const far = Math.max(...xs);
    ok('…and the object ball\'s path banks off the cushion', far > S.cfg.halfLength - 2 * S.cfg.ballR && xs[xs.length - 1] < far - 100);
    ok('…which a normal guide does not follow', P.pgGuide(S.world, bank).objPath === undefined);
    P.poolMode = 'net';
    ok('…but not in an online match', !P.poolHawk());
    P.poolMode = 'cpu';
    type('deadshot');
    ok('…and typing it again turns it off', !P.poolHawk() && !('poolHawk' in P.store));
    P.host.userPreferences.poolGuideLen = 'full';
    const K = L.game({ seed: 5 });
    K.poolSetVariant('snooker'); K.poolNewFrame(1);
    ok('snooker\'s line is 4 of its ball diameters too, not pool\'s table units', K.poolGuideLen() === Math.round(8 * K.poolS.cfg.ballR) && K.poolGuideLen() < 70);
}
{
    // The header's 🎱 | 🔴 switch, in place of ⚙️ Cue Game.
    const P = L.game({ seed: 4 }), S = P.poolS;
    P.poolNewFrame(1);
    P.poolToggleVariant();
    ok('the header switch plays snooker and remembers it', S.game === 'snooker' && P.host.userPreferences.poolVariant === 'snooker' && P.log.saves >= 1);
    P.poolToggleVariant();
    ok('…and switches back', S.game === 'pool' && P.host.userPreferences.poolVariant === 'pool');
    const el = { innerHTML: '', firstChild: { addEventListener: (t, f) => { el.click = t === 'click' ? f : null; } } };
    P.poolRenderTitle(el);
    ok('the title: both games\' icons with pool lit, its name, and a click that switches', /class="pool-cue-switch"[^>]*aria-label="Switch to Snooker"/.test(el.innerHTML) &&
       /<span class="pool-cue-opt is-on"><\/span><span class="pool-cue-opt"><\/span>/.test(el.innerHTML) && /<span class="pool-cue-name">8-Ball Pool<\/span>/.test(el.innerHTML) && el.click === P.poolToggleVariant);
}

// ── 5. The CPU (pool-ai.js) ───────────────────────────────────────────
head('The CPU (pool-ai.js)');
{
    const P = L.ai();
    ok('four tiers, easy to pro, each with its design description', P.PA_TIER_NAMES.join() === 'easy,normal,hard,pro' &&
       P.PA_TIER_NAMES.every(t => P.PA_TIERS[t].label && P.PA_TIERS[t].desc));
    ok('only pro calls every shot', P.PA_TIER_NAMES.filter(t => P.PA_TIERS[t].callEvery).join() === 'pro');
    ok('the tiers search more, and miss less, as they go up',
       P.PA_TIER_NAMES.every((t, i, a) => !i || (P.PA_TIERS[t].top >= P.PA_TIERS[a[i - 1]].top && P.PA_TIERS[t].aim <= P.PA_TIERS[a[i - 1]].aim && P.PA_TIERS[t].spins.length >= P.PA_TIERS[a[i - 1]].spins.length)));

    // A straight pot: planned and in, for every tier, noise-free.
    const w = P.ppCreateWorld();
    w.balls = [P.ppMakeBall(0, -200, 0), P.ppMakeBall(3, 200, 0)];
    for (let id = 1; id <= 15; id++) if (id !== 3) w.balls.push(Object.assign(P.ppMakeBall(id, 0, 0), { state: 'pocketed' }));
    const st = Object.assign(P.prNewFrame({ breaker: 1 }), { isBreak: false, ballInHand: null, groups: { 1: 'solids', 2: 'stripes' } });
    // Cue ball, object ball and the top-right corner in one straight line.
    const pk = w.table.pockets[2];
    const d = Math.hypot(pk.x - 200, pk.y), ux = (pk.x - 200) / d, uy = pk.y / d;
    w.balls[0].x = 200 - ux * 300; w.balls[0].y = -uy * 300;
    const straight = P.PA_TIER_NAMES.every(t => {
        const job = P.paPlan(w, st, { noise: false, tier: t }); job.step();
        const r = P.paTrial(w, st, 1, job.shot);
        return r.v.continues && !r.v.foul && r.w.balls.find(b => b.id === 3).pocket === 2;
    });
    ok('a straight pot is planned and goes in, every tier', straight);

    // Throw and squirt: the correction takes a cut's departure error to nearly nothing.
    let raw = [], fixed = [];
    for (let k = 0; k < 12; k++) {
        const rng = P.ppRandom(900 + k), w3 = P.ppRack(P.ppCreateWorld(), rng);
        w3.balls[0].x = w3.table.headX - 60;
        P.ppStrike(w3, { angle: 0, speed: w3.cfg.maxSpeed * 0.96, tipX: 0, tipY: 0 }); P.ppSimulate(w3);
        if (w3.balls[0].state === 'pocketed') P.prPlaceCue(w3, -300, 0);
        const s3 = Object.assign(P.prNewFrame({ breaker: 1 }), { isBreak: false, ballInHand: null });
        const c = P.paCandidates(w3, s3, 1, w3.balls[0].x, w3.balls[0].y, 'hard', true).find(x => x.cut > 20 * Math.PI / 180);
        if (!c) continue;
        const shot = { angle: c.angle, speed: c.speed, tipX: 0, tipY: 0, call: -1 };
        const d0 = P.paDeparture(w3, shot, c.ball), d1 = P.paDeparture(w3, P.paRefine(w3, c, shot, 2, 14), c.ball);
        if (d0 !== null && d1 !== null) { raw.push(Math.abs(P.paAngDiff(d0, c.want))); fixed.push(Math.abs(P.paAngDiff(d1, c.want))); }
    }
    const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1] * 180 / Math.PI;
    ok('the aim correction takes out throw: the median departure error drops below 0.1°', raw.length >= 6 && med(fixed) < 0.1 && med(fixed) < med(raw) / 5,
       raw.length + ' cuts, ' + med(raw).toFixed(2) + '° → ' + med(fixed).toFixed(3) + '°');

    // Mid-frame, noise-free, hard: legal nearly always, and it pots.
    let legal = 0, pots = 0, n = 0, placeOk = 0, kitchenOk = 0, sliced = true, stepMs = [];
    for (let k = 0; k < 16; k++) {
        const rng = P.ppRandom(500 + k);
        const w3 = P.ppRack(P.ppCreateWorld(), rng);
        let s3 = P.prNewFrame({ breaker: 1 });
        w3.balls[0].x = w3.table.headX - 60;
        const b = P.paPlan(w3, s3, { rng, tier: 'hard' }); b.step();
        P.ppStrike(w3, b.shot); P.ppSimulate(w3);
        const vb = P.prJudge(s3, w3, -1);
        if (vb.respot8) P.prSpotBall(w3, 8);
        s3 = vb.next;
        if (s3.over) continue;
        if (s3.ballInHand) {
            const p = P.paPlace(w3, s3, rng, 'hard');
            if (!P.prCanPlace(w3, p[0], p[1], s3.ballInHand)) placeOk++;
            if (s3.ballInHand !== 'kitchen' || p[0] <= w3.table.headX) kitchenOk++;
            P.prPlaceCue(w3, p[0], p[1]);
        } else { placeOk++; kitchenOk++; }
        const j = P.paPlan(w3, s3, { noise: false, tier: 'hard' });
        let steps = 0;
        while (true) {
            const t0 = process.hrtime.bigint();
            const done = j.step(3);
            stepMs.push(Number(process.hrtime.bigint() - t0) / 1e6);
            if (done) break;
            if (++steps > 400) { sliced = false; break; }
        }
        const r4 = P.paTrial(w3, s3, s3.turn, j.shot);
        n++; if (!r4.v.foul) legal++; if (r4.v.continues) pots++;
    }
    ok('ball in hand: the CPU always picks a legal spot, behind the string on the break', placeOk === 16 && kitchenOk === 16, placeOk + '/' + kitchenOk);
    ok('hard, noise-free: legal ≥ 90% of the time after the break', legal / n >= 0.9, legal + '/' + n);
    ok('…and it pots ≥ 75% of the time', pots / n >= 0.75, pots + '/' + n);
    // Wall-clock: one garbage-collection pause can land in any step, so the slowest step is
    // forgiven and the next is judged. A stage that stopped slicing would run long in every
    // one of these 16 plans, so it still fails.
    stepMs.sort((a, b) => b - a);
    ok('thinking is time-sliced: no step runs far past its 3 ms budget (one trial is ~3–6 ms)', sliced && stepMs.length > 1 && stepMs[1] < 25,
       (stepMs[1] || 0).toFixed(1) + ' ms second-slowest of ' + stepMs.length + ' (slowest ' + (stepMs[0] || 0).toFixed(1) + ')');

    // Adaptive: eased off when you struggle, pushed when you win, never to pro; a pin wins.
    const rec = (w, l) => ({ wins: w, losses: l });
    ok('adaptive waits for 5 frames, then follows your win rate', P.paAdaptiveTier(rec(4, 0)) === 'normal' && P.paAdaptiveTier(rec(1, 9)) === 'easy' &&
       P.paAdaptiveTier(rec(5, 5)) === 'normal' && P.paAdaptiveTier(rec(9, 1)) === 'hard');
    ok('adaptive never climbs to pro, however well you play', P.paAdaptiveTier(rec(100, 0)) === 'hard');
    ok('a pinned tier wins over the record; anything else is adaptive', P.paTierFor('pro', rec(0, 50)) === 'pro' && P.paTierFor('easy', rec(50, 0)) === 'easy' &&
       P.paTierFor('adaptive', rec(9, 1)) === 'hard' && P.paTierFor('bogus', rec(0, 0)) === 'normal');
}

// ── 6. Tiers in the match (pool-game.js) ──────────────────────────────
head('Tiers in the match');
{
    const P = L.game({ seed: 21 });
    const S = P.poolS;
    P.poolNewFrame(1);
    ok('a new frame locks the tier: adaptive with no record plays Normal', P.poolCpuTier === 'normal' && P.poolRecordText(2) === 'Adaptive · Normal');
    P.host.userPreferences.poolDifficulty = 'hard';
    P.poolNewFrame(1);
    ok('a pinned tier is locked in at the next frame', P.poolRecordText(2) === 'Hard');
    P.host.userPreferences.poolDifficulty = 'pro';
    ok('…and changing the pin mid-frame does not change this frame', P.poolRecordText(2) === 'Hard');
    P.poolNewFrame(1);
    ok('pro calls every shot, for you too', S.frame.callEvery === true && P.poolRecordText(2) === 'Pro');
    P.host.userPreferences.poolDifficulty = 'adaptive';
    P.poolNewFrame(1);
    ok('adaptive shows on the CPU card with the tier it plays', P.poolRecordText(2) === 'Adaptive · Normal' && S.frame.callEvery === false);

    // The Game mode sheet: the footer's mode button opens it, and it takes the table.
    P.poolOn.mode();
    ok('the mode button opens the Game mode sheet on the current mode', S.sheet.open && S.sheet.mode === 'cpu' && !P.poolCanAct());
    P.poolOn.sheetTab('pvp');
    ok('the tabs switch the sheet, not the match', S.sheet.mode === 'pvp' && P.poolMode === 'cpu');
    P.poolOn.sheetTab('cpu');
    P.poolOn.difficulty('easy');
    ok('picking a difficulty before the break applies it at once and closes the sheet',
       !S.sheet.open && P.host.userPreferences.poolDifficulty === 'easy' && P.poolRecordText(2) === 'Easy' && P.log.saves > 0);
    // After the break, a new pick waits for the next frame, and the sheet says so.
    S.frame.isBreak = false;
    P.poolOn.mode(); P.poolOn.difficulty('hard');
    ok('after the break, a new pick waits for the next frame, and the sheet says so',
       S.sheet.open && P.poolRecordText(2) === 'Easy' && /Hard from the next frame/.test(P.poolSheetNote()), P.poolSheetNote());
    let stopped = 0;
    S.attached = true;                          // keys only count while the panel is up
    P.poolOnKey({ key: 'Escape', preventDefault() {}, stopImmediatePropagation() { stopped++; }, target: {} });
    S.attached = false;
    ok('Esc closes the sheet, and nothing else sees it', !S.sheet.open && stopped === 1);
    P.poolOn.mode(); P.poolOn.startPvp();
    ok('START 2-PLAYER FRAME switches to 2 Players on a fresh rack', P.poolMode === 'pvp' && !S.sheet.open && S.frame.isBreak);
    P.poolOn.mode(); P.poolOn.difficulty('normal');
    ok('a difficulty picked from 2 Players switches back to Vs CPU', P.poolMode === 'cpu' && !S.sheet.open && P.poolRecordText(2) === 'Normal');

    // The record behind adaptive: frames against the CPU only.
    P.host.userPreferences.poolDifficulty = 'adaptive';
    P.poolNewFrame(1);
    for (let i = 0; i < 8; i++) { P.poolNewFrame(1); P.poolEndFrame({ winner: 1 }); }
    const cpuRec = JSON.parse(P.store.poolCpuRecord);
    ok('frames against the CPU go into the adaptive record', cpuRec.wins === 8 && cpuRec.losses === 0);
    P.poolNewFrame(1);
    ok('…and a strong record moves adaptive up at the next frame', P.poolRecordText(2) === 'Adaptive · Hard');
    ok('the frame-over note says what adaptive will do next', P.poolAdaptiveNote() === 'Adaptive stays at Hard');
    P.togglePoolMode();
    P.poolNewFrame(1); P.poolEndFrame({ winner: 2 });
    ok('2 Players frames stay out of it', JSON.parse(P.store.poolCpuRecord).losses === 0);

    // The CPU calls its pocket when every shot must be called.
    const Q = L.game({ seed: 22, prefs: { poolDifficulty: 'pro' } });
    const T = Q.poolS;
    Q.poolNewFrame(2);                          // the CPU breaks; then play until it must call
    let calls = 0, asked = 0;
    for (let i = 0; i < 20000 && T.phase !== 'over' && asked < 3; i++) {
        if (T.frame.turn === 1) { human(Q, T); }
        const before = T.phase;
        Q.poolTick(16);
        if (before === 'aim' && T.phase === 'strike' && T.frame.turn === 2 && !T.frame.isBreak && T.frame.callEvery) { asked++; if (T.called >= 0 && T.shot && T.shot.call === T.called) calls++; }
    }
    ok('pro: the CPU names its pocket on every shot it takes', asked > 0 && calls === asked, calls + '/' + asked);
}

// ── 6b. Pots on an open table ─────────────────────────────────────────
head('Pots on an open table (pool-game.js)');
{
    const P = L.game({ seed: 1 });
    const S = P.poolS;
    P.poolNewFrame(1);
    // The break: whatever drops goes on the breaker's list (the 8 excepted).
    P.prPlaceCue(S.world, S.world.table.headX - 60, 0); S.placed = true; S.phase = 'aim'; S.aim = 0;
    S.shot = { angle: -0.01, speed: S.cfg.maxSpeed, tipX: 0, tipY: 0 }; S.phase = 'strike'; S.strikeT = 0;   // this break pots two
    const breaker = S.frame.turn;
    for (let i = 0; i < 6000 && (S.phase === 'strike' || S.phase === 'moving'); i++) P.poolTick(16);
    const down = S.world.balls.filter(b => b.id !== 0 && b.id !== 8 && b.state === 'pocketed').map(b => b.id).sort((a, b) => a - b);
    ok('the break\'s pots are the breaker\'s, and only those', down.length >= 2 && S.pots[breaker].slice().sort((a, b) => a - b).join() === down.join() && !S.pots[3 - breaker].length, S.pots[breaker].join() + ' vs ' + down.join());
    P.poolNewFrame(2);
    ok('a new frame clears them', !S.pots[1].length && !S.pots[2].length);

}

// ── 7. Tournaments in the match (pool-game.js on pool-tour.js) ────────
head('Tournament (pool-game.js)');
{
    const P = L.game({ seed: 31, name: 'Ayesha' });
    const S = P.poolS, T = S.tour, O = P.poolTourOn;
    P.poolNewFrame(1);
    P.poolOn.tourGo();
    ok('Tournament → set up: the setup screen, four players, your name in slot 1', T.screen === 'setup' && T.setup.n === 4 && T.setup.names[0] === 'Ayesha' && T.setup.names[1] === '');
    O.count('1'); O.count('1');
    ok('the stepper grows the field: six players make a bracket of 8, with three race columns', T.setup.n === 6 && T.setup.size === 8 && T.setup.race.join() === '1,2,3');
    O.count('-1'); O.count('-1'); O.count('-1'); O.count('-1');
    ok('…and stops at 3', T.setup.n === 3 && T.setup.race.join() === '2,3');
    O.count('3');
    ['Bilal', 'Hamza', 'Sana', 'Usman', 'Zara'].forEach((n, i) => O.edit('name:' + (i + 1), n));
    O.edit('race:0', '2'); O.set('clock:45'); O.set('guide:short'); O.set('call:every'); O.edit('tname', 'Office Cup');
    const rev = T.rev; O.edit('name:1', 'Bilal');
    ok('typing a name does not re-render the screen (the caret stays)', T.rev === rev);
    O.start();
    const t0 = T.t;
    ok('START TOURNAMENT: the bracket, saved to poolTournament', T.screen === 'bracket' && t0.name === 'Office Cup' && t0.slots.length === 6 && JSON.parse(P.store.poolTournament).id === t0.id);
    ok('the race columns become per-round races (Quarter, Semi, Final)', t0.settings.race.join() === '2,2,3');
    ok('quick play stays the mode until a match starts', P.poolMode === 'cpu');

    const m1 = P.ptNext(t0);
    O.play();
    ok('PLAY NEXT MATCH: the intro for the next match', T.screen === 'intro' && T.introId === m1.id);
    O.ready();
    ok('READY: the match is on the table, in tour mode', P.poolMode === 'tour' && T.matchId === m1.id && T.t.current === m1.id && T.screen === null);
    ok('the table takes the tournament\'s settings', S.guideMode === 'short' && S.callEvery && S.frame.callEvery && S.clockTotal === 45 && S.clockLeft === 45);
    const A = T.t.slots[m1.a], B = T.t.slots[m1.b];
    ok('the seats are the match\'s players, with their seeds', P.poolNames()[1] === A.name && P.poolNames()[2] === B.name && P.poolRecordText(1) === 'Seed ' + A.seed && P.poolRecordText(2) === 'Seed ' + B.seed);
    ok('the lower seed breaks the first frame', (S.breaker === 1 ? A : B).seed === Math.max(A.seed, B.seed));
    ok('nobody is at the CPU seat', !P.poolCpuTurn());
    // A seat that is not you picks its cue on its turn; the slot keeps it, in the saved bracket.
    P.host.userXP.achievements.push('streak7');
    const turn0 = S.frame.turn, guest = T.t.slots[m1.a].you ? 2 : 1, slotOf = s => T.t.slots[s === 1 ? m1.a : m1.b];
    S.frame.turn = guest;
    P.poolCueEquip('ember');
    ok('a tournament seat picks its own cue: kept on its slot and saved, your setting untouched', slotOf(guest).cue === 'ember' && P.poolSeatCueId(guest) === 'ember' &&
       JSON.parse(P.store.poolTournament).slots[guest === 1 ? m1.a : m1.b].cue === 'ember' && P.host.userPreferences.poolCue !== 'ember');
    S.frame.turn = turn0;
    const rack = S.rackId; P.resetPoolGame();
    ok('Reset is refused mid-match (it would undo a lost frame)', S.rackId === rack);

    // Pause stops the clock; unpause lets it run.
    P.prPlaceCue(S.world, S.world.table.headX - 60, 0); S.placed = true; S.phase = 'aim';
    P.poolOn.tourPause();
    for (let i = 0; i < 20; i++) P.poolTick(50);
    ok('Pause: a dialog, and the shot clock is stopped', T.dialog === 'pause' && S.clockLeft === 45 && !P.poolCanAct());
    O.unpause();
    for (let i = 0; i < 20; i++) P.poolTick(50);
    ok('RESUME: the clock runs again', T.dialog === null && Math.abs(S.clockLeft - 44) < 1e-9, S.clockLeft);

    // One shot: the table is snapshotted at the boundary.
    const shooter = S.frame.turn;
    human(P, S);
    for (let i = 0; i < 4000 && (S.phase === 'strike' || S.phase === 'moving'); i++) P.poolTick(16);
    const snap = JSON.parse(P.store.poolTournament).snapshot;
    ok('after the shot the whole table is saved: the balls, the rules state, the clock', snap && snap.match === m1.id && snap.balls.length === 16 && snap.frame.turn === S.frame.turn && snap.frames === 0);
    ok('the table changing hands shows the hand-off', S.frame.over || S.frame.turn === shooter || S.handoff === S.frame.turn);

    // A reload mid-frame: the same table comes back.
    const P2 = L.game({ seed: 32, name: 'Ayesha', store: JSON.parse(JSON.stringify(P.store)) });
    P2.poolNewFrame(1);
    const t2 = P2.poolTourLoad();
    ok('a reload finds the tournament in progress', t2 && t2.id === t0.id && t2.current === m1.id);
    P2.poolS.tour.t = t2; P2.poolS.tour.dialog = 'resume';
    P2.poolTourOn.resumeTour();
    const S2 = P2.poolS;
    const same = S2.world.balls.every((b, i) => b.id === S.world.balls[i].id && Math.abs(b.x - S.world.balls[i].x) < 1e-9 && Math.abs(b.y - S.world.balls[i].y) < 1e-9 && b.state === S.world.balls[i].state);
    ok('RESUME puts back the table as it was after the last shot', P2.poolMode === 'tour' && same && S2.frame.turn === S.frame.turn && JSON.stringify(S2.frame.groups) === JSON.stringify(S.frame.groups));
    ok('…and whoever is on the shot takes the seat first', S2.handoff === S2.frame.turn);
    ok('…with the tournament\'s settings', S2.clockTotal === 45 && S2.guideMode === 'short' && S2.callEvery);

    // Frames until the match is won: the frame-over dialog says NEXT FRAME; breaks alternate.
    const finish = w => P.poolAfterTurn({ frameOver: true, winner: w, shooter: w, reason: 'eightPotted', foul: null, next: Object.assign({}, S.frame, { over: true, winner: w }) });
    const breakers = [S.breaker];
    finish(1);
    ok('a frame that leaves the match going: the frame-over dialog, scored for the match', S.phase === 'over' && S.result && S.result.recordLabel === 'MATCH · RACE TO 2' && S.result.record === '1–0' && S.frames.join() === '1,0');
    ok('the frame is in the saved bracket', JSON.parse(P.store.poolTournament).matches.find(m => m.id === m1.id).frames.length === 1);
    ok('tournament frames pay no XP and touch no quick-match record (Phase 8)', !P.log.xp.length && !P.store.poolRecord && !P.store.poolCpuRecord);
    P.poolOn.primary();
    breakers.push(S.breaker);
    ok('NEXT FRAME: the other player breaks, and takes the seat first', breakers[1] === 3 - breakers[0] && S.handoff === S.breaker && S.phase === 'bih');
    finish(1);
    ok('the match is won: no frame dialog, the result waits for the last pot to drop', S.result === null && T.pending > 0 && T.screen === null && !P.poolCanAct());
    for (let i = 0; i < 80; i++) P.poolTick(16);
    ok('…then the match result', T.screen === 'result' && T.t.current === null && P.ptById(T.t, m1.id).winner === m1.a);
    O.bracket();
    ok('CONTINUE: the bracket, on the next match\'s round', T.screen === 'bracket' && T.tab === P.ptNext(T.t).round);
    O.close();
    ok('leaving the bracket with no match in progress goes back to quick play, the table\'s settings with it',
       P.poolMode === 'cpu' && S.clockTotal === 30 && S.guideMode === 'full' && !S.callEvery && T.t && T.t.id === t0.id);

    // Pause → Leave for now keeps the match; the sheet resumes it.
    P.poolOn.tourGo(); O.play(); O.ready();
    const m2 = T.t.current;
    P.poolOn.tourPause(); O.leave();
    ok('Pause → Leave for now: back to quick play, the match kept', P.poolMode === 'cpu' && T.t.current === m2 && JSON.parse(P.store.poolTournament).current === m2);
    ok('the sheet\'s Tournament tab offers it back', P.poolTourSheet().saved && /vs/.test(P.poolTourSheet().where));
    P.poolOn.tourGo();
    ok('RESUME from the sheet: the same match, back on the table', P.poolMode === 'tour' && T.matchId === m2);

    // The rest of the tournament, seat 1 winning every frame; the final fills the cabinet.
    for (let guard = 0; guard < 40 && P.ptChampion(T.t) === null; guard++) {
        if (P.poolMode !== 'tour' || !T.t.current) { T.screen = null; O.play(); O.ready(); }
        finish(1);
        if (T.pending) { for (let i = 0; i < 80; i++) P.poolTick(16); } else P.poolOn.primary();
    }
    const champ = P.ptChampion(T.t);
    ok('the final won: the result screen, then the champion', champ !== null && T.screen === 'result');
    O.champion();
    ok('CONTINUE on the final: the champion screen', T.screen === 'champion');
    const cab = JSON.parse(P.store.poolTrophyCabinet);
    ok('the title is in the trophy cabinet, under the champion\'s name', cab.recent[0].id === t0.id && cab.titles[T.t.slots[champ].name.toLowerCase()][8] === 1);
    ok('a finished tournament is not kept to resume', P.store.poolTournament === undefined);
    O.cabinet();
    ok('Trophy cabinet from the champion, and back', T.screen === 'cabinet' && (O.cabinetBack(), T.screen === 'champion'));
    O.close();
    ok('closing the champion lets the tournament go', T.t === null && P.poolMode === 'cpu' && T.screen === null);

    // Abandon, corrupt and old saves.
    P.poolOn.tourGo(); O.start();
    ok('NEW: setup again, then a bracket saved', T.screen === 'bracket' && !!P.store.poolTournament);
    P.poolOn.tourAbandon();
    ok('Abandon asks first', T.dialog === 'abandon' && !!P.store.poolTournament);
    O.keep();
    ok('Keep tournament keeps it', T.dialog === null && !!T.t);
    P.poolOn.tourAbandon(); O.abandonYes();
    ok('ABANDON TOURNAMENT deletes it', T.t === null && P.store.poolTournament === undefined);
    const bad = L.game({ store: { poolTournament: '{"v":1,"slots":' } });
    ok('a corrupt save is dropped behind a toast, never half-loaded', bad.poolTourLoad() === null && bad.store.poolTournament === undefined && /Couldn't resume/.test(bad.poolS.toast.title));
    const old = L.game({ store: { poolTournament: JSON.stringify(Object.assign({}, t0, { v: 0 })) } });
    ok('so is one from another version', old.poolTourLoad() === null && old.store.poolTournament === undefined);
    const stale = JSON.parse(JSON.stringify(t0)); stale.current = 'r9m9';
    const st = L.game({ store: { poolTournament: JSON.stringify(stale) } });
    const back = st.poolTourLoad();
    ok('a save pointing at a match that is not there resumes to the bracket', back && back.current === null);
    const snapBad = L.game({ seed: 5, store: JSON.parse(JSON.stringify(P2.store)) });
    const sb = JSON.parse(snapBad.store.poolTournament); sb.snapshot.balls[3].x = 'NaN'; snapBad.store.poolTournament = JSON.stringify(sb);
    snapBad.poolNewFrame(1); snapBad.poolS.tour.t = snapBad.poolTourLoad(); snapBad.poolTourOn.resumeTour();
    ok('a damaged table snapshot restarts the frame instead', snapBad.poolMode === 'tour' && snapBad.poolS.frame.isBreak && snapBad.poolS.world.balls.length === 16);
}

// ── 8. Progression (Phase 8) ──────────────────────────────────────────
head('Progression (pool-game.js)');
{
    // A CPU frame pays by the tier locked when it started: 60 / 80 / 100 / 120, 15 for a loss.
    const pay = {};
    ['easy', 'normal', 'hard', 'pro'].forEach(tier => {
        const P = L.game({ prefs: { poolDifficulty: tier } });
        P.poolNewFrame(1); P.poolEndFrame({ winner: 1 });
        P.poolNewFrame(1); P.poolEndFrame({ winner: 2 });
        pay[tier] = P.log.xp.map(x => x.perf.xp).join('/') + (P.log.xp.every(x => x.perf.vsCPU && x.perf.tier === tier) ? '' : ' (untagged)');
    });
    ok('vs the CPU a win pays 60 / 80 / 100 / 120 by tier, and a loss 15', pay.easy === '60/15' && pay.normal === '80/15' && pay.hard === '100/15' && pay.pro === '120/15', JSON.stringify(pay));

    // The win is filed under the tier the frame was locked to, whatever is picked mid-frame.
    const P = L.game({ prefs: { poolDifficulty: 'hard' } });
    const S = P.poolS;
    P.poolNewFrame(1);
    S.phase = 'aim'; S.frame.isBreak = false;                          // play has started
    P.poolOn.difficulty('easy');
    ok('a pick made mid-frame leaves this frame on its tier', P.poolCpuTier === 'hard');
    P.poolEndFrame({ winner: 1 });
    ok('…so the win is filed under Hard and pays Hard', JSON.parse(P.store.poolWinsByTier).hard === 1 && !JSON.parse(P.store.poolWinsByTier).easy && P.log.xp[0].perf.xp === 100);
    ok('the all-time totals still count it', JSON.parse(P.store.poolWinsByMode).cpu === 1 && P.store.poolGamesWon === '1');
    P.poolNewFrame(1);
    ok('the next frame takes the new pick', P.poolCpuTier === 'easy');
    ok('the wins button shows the tier being played (0 on Easy, not the Hard win)', P.log.scoreBtn[P.log.scoreBtn.length - 1].best === 0 && P.poolS.wins === 0);
    P.poolEndFrame({ winner: 2 });
    ok('a loss files nothing by tier', JSON.parse(P.store.poolWinsByTier).easy === undefined || JSON.parse(P.store.poolWinsByTier).easy === 0);
    const byTier = P.poolWinsByTier();
    ok('poolWinsByTier reads all four tiers', Object.keys(byTier).join() === 'easy,normal,hard,pro' && byTier.hard === 1);
    const corrupt = L.game({ store: { poolWinsByTier: '{not json' } });
    ok('a corrupt poolWinsByTier reads as no wins', corrupt.poolWinsByTier().pro === 0);

    // 2 Players pays Player 1 as it always has, and files nothing by tier.
    const Q = L.game({});
    Q.togglePoolMode();
    Q.poolNewFrame(1); Q.poolEndFrame({ winner: 1 });
    Q.poolNewFrame(1); Q.poolEndFrame({ winner: 2 });
    ok('2 Players: Player 1 wins 80, loses 15; nothing is filed by tier', Q.log.xp.map(x => x.perf.xp).join('/') === '80/15' && !Q.log.xp[0].perf.vsCPU && !Q.store.poolWinsByTier);
    ok('the Pro win tags the tier the achievement check reads', (() => { const R = L.game({ prefs: { poolDifficulty: 'pro' } }); R.poolNewFrame(1); R.poolEndFrame({ winner: 1 }); const p = R.log.xp[0].perf; return p.won && p.vsCPU && p.tier === 'pro'; })());
}
{
    // Tournaments: 80 / 15 per match for the YOU seat only; other matches and byes pay nothing.
    const P = L.game({ seed: 51, name: 'Ayesha' });
    const S = P.poolS, T = S.tour, O = P.poolTourOn;
    P.poolNewFrame(1);
    P.poolOn.tourGo(); O.count('1'); O.count('1');                       // six players, two byes
    ['Bilal', 'Hamza', 'Sana', 'Usman', 'Zara'].forEach((n, i) => O.edit('name:' + (i + 1), n));
    O.start();
    const finish = w => P.poolAfterTurn({ frameOver: true, winner: w, shooter: w, reason: 'eightPotted', foul: null, next: Object.assign({}, S.frame, { over: true, winner: w }) });
    const you = T.t.slots.findIndex(s => s.you);
    const pays = [];
    for (let guard = 0; guard < 60 && P.ptChampion(T.t) === null; guard++) {
        if (P.poolMode !== 'tour' || !T.t.current) { T.screen = null; O.play(); O.ready(); }
        const m = P.ptById(T.t, T.matchId), mine = m.a === you || m.b === you;
        // You win your first match and lose the next; everyone else's goes to seat 1.
        const yourSeat = m.a === you ? 1 : 2, played = pays.filter(p => p.mine).length;
        const before = P.log.xp.length;
        finish(mine ? (played === 0 ? yourSeat : 3 - yourSeat) : 1);
        const fresh = P.log.xp.slice(before);
        if (T.pending) { pays.push({ mine, xp: fresh.map(x => x.perf.xp) }); for (let i = 0; i < 80; i++) P.poolTick(16); }
        else { if (fresh.length) pays.push({ mine, stray: true }); P.poolOn.primary(); }
    }
    const mineP = pays.filter(p => p.mine), others = pays.filter(p => !p.mine);
    ok('your matches pay once each: 80 won, then 15 lost', mineP.length === 2 && mineP[0].xp.join() === '80' && mineP[1].xp.join() === '15', JSON.stringify(mineP));
    ok('matches between other names pay nothing, and no frame pays on its own', others.every(p => !p.xp || !p.xp.length) && !pays.some(p => p.stray), JSON.stringify(others));
    ok('the award says it is a tournament match, not a CPU win', P.log.xp.every(x => x.perf.tour && !x.perf.vsCPU && x.perf.round));
    ok('the title pays nothing, and no CPU tier is touched', P.log.xp.length === 2 && !P.store.poolWinsByTier && !P.store.poolCpuRecord);
}

// ── 8b. The escape sweep (Phase 9) ────────────────────────────────────
head('Escapes (pool-ai.js)');
{
    // A real position (balance play, seed 4, shot 12): the CPU is on stripes with only the 11
    // left, snookered behind the solids. The old last resort, a blind roll at the nearest legal
    // ball, hit a solid first. Hard and pro now sweep the cue round for a legal first contact.
    const P = L.ai();
    const at = [[0, 470.841, 46.233], [2, 285.277, -141.786], [1, 479.415, -83.165], [8, 455.657, -15.608], [6, 257.967, 71.712],
        [5, 127.622, 110.832], [11, -127.626, -163.325], [4, 302.415, -25.411], [3, 356.728, 29.976]];
    const w = P.ppCreateWorld();
    w.balls = at.map(([id, x, y]) => P.ppMakeBall(id, x, y));
    for (let id = 1; id <= 15; id++) if (!at.some(a => a[0] === id)) w.balls.push(Object.assign(P.ppMakeBall(id, 0, 0), { state: 'pocketed' }));
    const frame = Object.assign(P.prNewFrame({ breaker: 1 }), { turn: 2, isBreak: false, groups: { 1: 'solids', 2: 'stripes' }, ballInHand: null, shots: 12 });
    const plan = tier => { const j = P.paPlan(w, frame, { tier, noise: false }); let n = 0; while (!j.step(3) && n++ < 5000); return j; };
    const hard = plan('hard');
    const v = P.paTrial(w, frame, 2, hard.shot).v;
    ok('snookered, hard sweeps and finds a legal escape', hard.plan === 'escape' && !v.foul, hard.plan + ' / ' + v.foul);
    const T = P.PA_TIERS.hard, keep = T.sweep;
    T.sweep = false;
    const blind = plan('hard');
    T.sweep = keep;
    ok('…where the blind roll it replaces fouls', blind.plan === 'fallback' && P.paTrial(w, frame, 2, blind.shot).v.foul === 'wrongBall', blind.plan);
    ok('pro sweeps too; easy and normal keep the blind roll (their fouls are part of their level)',
       plan('pro').plan === 'escape' && plan('easy').plan === 'fallback' && P.PA_TIERS.normal.sweep !== true);
    ok('pro replays its safeties for risk (robustSafe), as hard does', P.PA_TIERS.pro.robustSafe >= 3 && P.PA_TIERS.hard.robust >= 3);
}

// ── 9. Keys (a mouse game) ────────────────────────────────────────────
head('Keys (pool-game.js)');
{
    // Pool is played with the mouse. The one key it takes is ←/→ fine aim, 0.05° a tap, while the
    // mouse is over the table or Max is open; nothing shoots, sets power or calls from the keyboard.
    const P = L.game({ seed: 61 });
    const S = P.poolS;
    P.poolNewFrame(1);
    S.attached = true; S.phase = 'aim'; S.placed = true;
    const key = (k, target) => P.poolOnKey({ key: k, shiftKey: false, target: target || {}, preventDefault() {}, stopImmediatePropagation() {} });
    const a0 = S.aim;
    key('ArrowLeft');
    ok('← does nothing unless the mouse is over the table', S.aim === a0);
    S.armed = true;
    key('ArrowLeft');
    ok('with the mouse over the table, ← turns the aim 0.05°', Math.abs((S.aim - a0) / (Math.PI / 180) - 0.05) < 1e-9);
    {
        // Mouse aim: one rate per screen px, however fast the mouse goes (no acceleration), the
        // same in a scaled-down Max view.
        const deg = Math.PI / 180;
        S.W = 400; S.H = 400; S.canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }) };
        S.phase = 'aim'; S.armed = true; S.lastX = 100; P.host.userPreferences.poolCamera = '3d';
        const m0 = S.aim;
        for (let i = 1; i <= 10; i++) P.poolOnMove({ clientX: 100 + i, clientY: 100, timeStamp: 1000 + i * 16, target: {}, shiftKey: false });
        ok('mouse aim: ten slow 1 px moves turn 1.2° (0.12°/px), counted in screen px (the view here is scaled to half)', Math.abs((m0 - S.aim) / deg - 1.2) < 1e-6, ((m0 - S.aim) / deg).toFixed(4));
        const mq = S.aim;
        P.poolOnMove({ clientX: 150, clientY: 100, timeStamp: 1176, target: {}, shiftKey: false });
        ok('…and one quick 40 px swipe turns 4.8°: the same rate, no acceleration', Math.abs((mq - S.aim) / deg - 4.8) < 1e-6, ((mq - S.aim) / deg).toFixed(4));
        const m1 = S.aim;
        P.poolOnMove({ clientX: 200, clientY: 100, timeStamp: 1300, target: {}, shiftKey: true });
        ok('…and Shift turns finely (0.02°/px)', Math.abs((m1 - S.aim) / deg - 50 * 0.02) < 1e-6);
        P.host.userPreferences.poolCamera = '2d';
        const m2 = S.aim;
        P.poolOnMove({ clientX: 210, clientY: 100, timeStamp: 1316, target: {}, shiftKey: true });
        ok('2D with Shift turns finely from the aim instead of pointing', Math.abs((m2 - S.aim) / deg - 10 * 0.02) < 1e-6);
        P.host.userPreferences.poolCamera = '3d';
    }
    ['ArrowUp', 'Enter', ' ', 'q', ']'].forEach(k => key(k));
    ok('no key sets power, shoots or calls a pocket', S.power === 0 && S.phase === 'aim' && S.called === -1);
}

// ── 10. Snooker in the controller (S3) ─────────────────────────────────
head('Snooker in the controller (pool-game.js)');
// Seat 1 (and seat 2 in 2 Players) plays the snooker CPU's easy shots, without noise (cheap and
// sure), through the strike path the
// input uses; a choice after a foul takes the free ball when there is one.
function snkHuman(P, S) {
    if (S.phase === 'choice' && !S.handoff && !P.poolCpuTurn()) P.poolOn.choose(S.frame.pending.options.indexOf('free') >= 0 ? 'free' : 'play');
    if (S.phase === 'bih' && P.poolCanAct()) { const p = P.paSnPlace(S.world, S.frame, S.rng); P.prPlaceCue(S.world, p[0], p[1]); S.placed = true; S.phase = 'aim'; }
    if (S.phase === 'aim' && P.poolCanAct()) {
        const job = P.paSnPlan(S.world, S.frame, { rng: S.rng, tier: 'easy', noise: false });
        while (!job.step(1e9));
        if (job.shot.nominate >= 0) P.poolOn.nominate(job.shot.nominate);
        S.shot = job.shot; S.phase = 'strike'; S.strikeT = 0;
    }
}
function snkFrame(P, maxTicks) {
    const S = P.poolS;
    let n = 0;
    while (S.phase !== 'over' && n++ < (maxTicks || 400000)) {
        if (S.handoff) P.poolOn.ready();
        if (S.frame.turn === 1 || P.poolMode === 'pvp') snkHuman(P, S);
        P.poolTick(16);
    }
    return S;
}
// A table set by hand on the controller: [id, x, y] balls, the rest of 6 reds down.
function snkTable(P, cue, balls, frame) {
    const S = P.poolS, w = P.psCreateWorld();
    w.balls = [P.ppMakeBall(0, cue[0], cue[1])];
    [2, 3, 4, 5, 6, 7].concat([8, 9, 10, 11, 12, 13]).forEach(id => {
        const b = balls.find(q => q[0] === id);
        w.balls.push(Object.assign(P.ppMakeBall(id, b ? b[1] : 0, b ? b[2] : 0), b ? {} : { state: 'pocketed' }));
    });
    S.world = w;
    Object.assign(S.frame, { isBreak: false, ballInHand: null }, frame);
    S.phase = 'aim'; S.placed = false; S.nom = -1;
    return w;
}
const COLOURS = [2, 3, 4, 5, 6, 7].map(id => [id].concat([[-293.5, -81.8], [-293.5, 81.8], [-293.5, 0], [0, 0], [250, 0], [409.2, 0]][id - 2]));
{
    const P = L.game({ seed: 71, prefs: { snookerReds: 6 } }), S = P.poolS;
    P.poolNewFrame(1);
    const poolBalls = JSON.stringify(S.world.balls.map(b => [b.id, b.x, b.y]));
    P.poolSetVariant('snooker');
    ok('the cue game → snooker: its table (6 reds from ⚙️, so 13 balls), ball in hand in the D, the 45 s clock, its title',
       S.game === 'snooker' && S.world.balls.length === 13 && S.phase === 'bih' && S.frame.ballInHand === 'D' && S.clockTotal === 45 && P.poolRules().title === 'Snooker' &&
       P.prCanPlace(S.world, S.world.balls[0].x, S.world.balls[0].y, 'D') === null);
    ok('the Game mode sheet lists snooker\'s words, and the CPU is snooker\'s', P.poolRules().diffs[3].desc === 'Position and safety · call the colours' && P.poolRules().cpu.tiers.hard.label === 'Hard');
    P.poolSetVariant('pool');
    ok('switching back brings pool\'s frame back exactly as it was left', S.game === 'pool' && JSON.stringify(S.world.balls.map(b => [b.id, b.x, b.y])) === poolBalls && S.world.balls.length === 16);
    P.poolSetVariant('snooker');

    // Nomination: the padlock until a colour is tapped, only colours that may be nominated.
    snkTable(P, [-100, 0], COLOURS.concat([[8, 300, 40]]), { phase: 'colour' });
    let st = P.poolRules().status(S.frame, S.world);
    ok('after a red: a colour must be nominated, and the gauge is padlocked', st.needsNomination && st.nominable.join() === '2,3,4,5,6,7');
    P.poolOn.nominate(8);
    ok('a red cannot be nominated', S.nom === -1);
    P.poolOn.nominate(6);
    st = P.poolRules().status(S.frame, S.world);
    ok('tapping the pink nominates it; the padlock opens', S.nom === 6 && !st.needsNomination && st.on.ids.join() === '6');
    // The call pocket comes with a picked tier (lockCall), in Vs CPU; Adaptive hands no rule change.
    {
        const callOf = diff => { const Q = L.game({ seed: 73, prefs: { snookerDifficulty: diff } }); Q.poolSetVariant('snooker'); Q.poolNewFrame(1); return Q.poolS.frame.call; };
        ok('Vs CPU: hard calls the colours, pro every ball; easy, normal and Adaptive none', callOf('hard') === 'colours' && callOf('pro') === 'all' && callOf('easy') === 'off' && callOf('normal') === 'off' && callOf('adaptive') === 'off');
        const Q = L.game({ seed: 74 }); Q.poolSetVariant('snooker');
        const d = Q.poolTourSetupFresh(); Q.poolS.tour.setup = d;
        ok('a snooker tournament offers Off / Colours / All balls, Off to start', d.call === 'off' && d.calls.map(c => c[0]).join() === 'off,colours,all');
        Q.poolTourOn.set('call:colours'); const c1 = d.call; Q.poolTourOn.set('call:every'); const c2 = d.call;
        ok('…a pick is kept, and pool\'s own choices are not snooker\'s', c1 === 'colours' && c2 === 'off');
        Q.poolS.tour.t = { settings: { call: 'all', clock: 30, guide: 'full' } }; Q.poolTourApply();
        ok('…and its matches play by it', Q.poolS.callMode === 'all' && !Q.poolS.callEvery);
        // A snooker tournament from setup to champion, through the controller (S5).
        {
            const G = L.game({ seed: 77 }), GS = G.poolS;
            G.poolSetVariant('snooker');
            GS.tour.setup = G.poolTourSetupFresh();
            const d = GS.tour.setup;
            ['Bilal', 'Hamza', 'Sana'].forEach((nm, i) => G.poolTourOn.edit('name:' + (i + 1), nm));
            G.poolTourOn.set('clock:60'); G.poolTourOn.set('reds:6'); G.poolTourOn.set('call:all');
            ok('snooker\'s setup: 60 s, 6 reds, calls on every ball', d.game === 'snooker' && d.clock === 60 && d.reds === 6 && d.call === 'all');
            G.poolTourOn.start();
            const T = GS.tour;
            ok('…starts a snooker tournament with them', T.t.game === 'snooker' && T.t.settings.reds === 6 && T.t.settings.clock === 60 && T.t.settings.call === 'all');
            G.poolTourOn.play(); G.poolTourOn.ready();
            ok('its matches rack 6 reds, play to its clock and call every ball', GS.world.balls.length === 13 && GS.clockTotal === 60 && GS.frame.call === 'all');
            // A reload mid-frame: the table saved, the tournament read back as snooker's, the frame restored.
            GS.world.balls[3].x += 40; GS.frame.scores = { 1: 12, 2: 5 };
            G.poolTourSnapshot();
            const back = G.poolTourLoad(), mm = back && G.ptById(back, back.current);
            const x3 = GS.world.balls[3].x;
            GS.world.balls[3].x = 0;
            const restored = !!mm && G.poolTourRestore(back.snapshot, mm);
            ok('a reload mid-frame: the saved tournament is the snooker one, and its frame comes back as it was', !!back && back.game === 'snooker' && restored &&
               Math.abs(GS.world.balls[3].x - x3) < 1e-9 && GS.frame.scores[1] === 12 && GS.frame.reds === 6);
            // Every frame won by the upper line, 70–30 with a 45 break, until there is a champion.
            for (let guard = 0; guard < 40 && G.ptChampion(T.t) === null; guard++) {
                const m = G.poolTourMatch();
                if (!m) { G.poolTourOn.play(); G.poolTourOn.ready(); continue; }
                GS.rackId++;
                G.poolEndFrame({ winner: 1, next: { scores: { 1: 70, 2: 30 }, high: { 1: 45, 2: 12 } } });
                if (G.poolTourMatch() && G.poolTourMatch().status !== 'done') G.poolTourNextFrame();
                else { T.screen = null; T.matchId = null; }
            }
            const done = T.t && G.ptChampion(T.t) !== null ? T.t : null;
            const fm = done && done.matches.find(x => x.round === done.rounds - 1);
            ok('…played to a champion, each frame\'s points and the high break kept', !!fm && fm.points.every(pp => pp[0] === 70 && pp[1] === 30) && fm.high && fm.high.value === 45,
               fm && JSON.stringify({ points: fm.points, high: fm.high }));
            ok('…and it goes into snooker\'s cabinet, not pool\'s', GS.tour.cab && GS.tour.cab.recent.length === 1 && GS.tour.cab.recent[0].id === done.id);
            ok('…each of your matches pays as pool\'s does (80 won, 15 lost) as snooker XP; no break is kept (no CPU)',
               G.log.xp.length >= 1 && G.log.xp.every(x => x.type === 'snooker' && x.perf.tour && !x.perf.vsCPU && (x.perf.xp === 80 || x.perf.xp === 15)) && !G.store.snookerHighBreak,
               G.log.xp.map(x => x.type + ' ' + x.perf.xp).join(', '));
        }
        const Pp = L.game({ seed: 75 }), dp = Pp.poolTourSetupFresh();
        ok('pool\'s tournament keeps 8 only / every shot', dp.call === '8' && dp.calls.map(c => c[0]).join() === '8,every');
    }
    P.poolOn.nominate(7);
    ok('…and another colour may be tapped before the stroke', S.nom === 7 && !S.chipsOpen);
    P.poolOn.nominate(7);
    ok('the folded chip (the colour nominated) opens the chips, keeping it', S.nom === 7 && S.chipsOpen);
    P.poolOn.nominate(7);
    ok('…pressed again, they fold back', S.nom === 7 && !S.chipsOpen);
    P.poolOn.nominate(7); P.poolOn.nominate(5);
    ok('…or another colour from them, nominated, and folded', S.nom === 5 && !S.chipsOpen);
    // The shot on screen, for the HUD to keep its overlays off: aimed at the blue on its
    // spot, the path runs on to the pocket it is heading for, which is one of the circles.
    {
        const v = P.pcView({ kind: 'ortho', W: 1000, H: 520, s: 0.9 }), cue = P.poolCueBall(), blue = S.world.balls.find(b => b.id === 5);
        const pk = S.world.table.pockets[2], L = Math.hypot(pk.x - blue.x, pk.y - blue.y), ux = (blue.x - pk.x) / L, uy = (blue.y - pk.y) / L;
        cue.x = blue.x + ux * 200; cue.y = blue.y + uy * 200;
        S.aim = Math.atan2(-uy, -ux); S.phase = 'aim'; S.guideKey = ''; P.poolRefreshGuide();
        const sp = P.poolShotPath(v), end = sp && sp.segs[sp.segs.length - 1], pq = P.pcProject(v, [pk.x, pk.y, S.cfg.ballR]);
        ok('the shot path runs from the cue ball through the blue into the top-right pocket', !!sp && sp.dots.some(d => Math.hypot(d[0] - pq[0], d[1] - pq[1]) < 0.5 && d[2] > 5) &&
           Math.hypot(end[2] - pq[0], end[3] - pq[1]) < 0.5, sp && JSON.stringify(sp.dots.map(d => d.map(n => Math.round(n)))));
        S.guide = null;
        ok('…and nothing when there is no shot to show', P.poolShotPath(v) === null);
    }

    // A foul by you against the CPU: it chooses, after a beat, and says what it chose.
    snkTable(P, [-100, 0], COLOURS.concat([[8, 300, 40], [9, 320, -60]]), { phase: 'reds', turn: 1 });
    S.world.log = [{ type: 'strike', t: 0, ball: 0 }, { type: 'ball', t: 0.1, a: 0, b: 5 }];
    P.poolSettle();
    ok('your foul: the CPU is the chooser (CHOOSING), the table waits for it', S.phase === 'choice' && S.frame.pending.chooser === 2 && S.toast && S.toast.title === 'Foul · 5 to CPU' && !P.poolCanAct());
    for (let i = 0; i < 60 && S.phase === 'choice'; i++) P.poolTick(16);
    ok('…it chooses after its beat, and a notice says so', S.phase !== 'choice' && S.frame.turn === 2 && !S.frame.pending && S.toast && /^CPU (plays on|takes the free ball)$/.test(S.toast.title), S.toast && S.toast.title);

    // The CPU gives away a frame it cannot win (hard: in the clearance, needing more than a snooker).
    {
        const Q = L.game({ seed: 76, prefs: { snookerDifficulty: 'hard' } }), QS = Q.poolS;
        Q.poolSetVariant('snooker'); Q.poolNewFrame(1);
        snkTable(Q, [-100, 0], [[6, 250, 0], [7, 409.2, 0]], { phase: 'clearance', next: 6, turn: 2, scores: { 1: 40, 2: 0 } });
        for (let i = 0; i < 80 && QS.phase !== 'over'; i++) Q.poolTick(16);
        ok('the hard CPU, needing 5 snookers on the pink and black, concedes at its turn', QS.phase === 'over' && QS.frame.winner === 1 && QS.frame.conceded === 2, QS.phase + ' ' + QS.frame.conceded);
        ok('…its CPU thinks in 12 ms slices (a snooker trial is 5–8 ms)', Q.poolRules().cpu.slice === 12 && Q.POOL_GAMES.pool.cpu.slice === undefined);
    }

    // In-off: ball in hand in the D, the cue ball there.
    snkTable(P, [440, 190], COLOURS.concat([[8, 300, 40]]), { phase: 'reds', turn: 1 });
    S.world.log = [];
    P.ppStrike(S.world, { angle: Math.PI / 4, speed: 500 });
    P.ppSimulate(S.world, 30);
    P.poolSettle();
    ok('a cue ball in-off: the CPU\'s choice waits, the ball is in hand in the D', S.frame.ballInHand === 'D' && S.phase === 'choice');
    for (let i = 0; i < 60 && S.phase === 'choice'; i++) P.poolTick(16);
    const c = S.world.balls[0];
    ok('…then whoever plays places it in the D', S.phase === 'bih' && c.state !== 'pocketed' && P.prCanPlace(S.world, c.x, c.y, 'D') === null);
}
{
    // 2 Players: the hand-off first, then the choice; put back hands the table back.
    const P = L.game({ seed: 72, prefs: { snookerReds: 6 } }), S = P.poolS;
    P.poolSetVariant('snooker');
    P.poolSetMode('pvp');
    P.poolNewFrame(1);
    snkTable(P, [-30, 0], COLOURS.concat([[8, 290, 2], [9, 306, -4], [10, 322, 7]]), { phase: 'reds', turn: 1 });
    S.world.log = [{ type: 'strike', t: 0, ball: 0 }];
    P.poolSettle();
    ok('2 Players, a miss that leaves you snookered: the hand-off to the chooser comes first', S.phase === 'choice' && S.handoff === 2 && S.frame.pending.options.join() === 'play,back,free');
    P.poolOn.choose('play');
    ok('…no choice is taken before the seat is', S.phase === 'choice');
    P.poolOn.ready();
    ok('…READY keeps the foul toast and the FOUL tag while the choice is open', S.toast && S.toast.kind === 'foul' && S.fouled === 1 && !S.handoff);
    P.poolOn.choose('back');
    ok('Put back: the offender plays again, and takes the seat back', S.frame.turn === 1 && S.handoff === 1 && S.phase === 'aim' && !S.frame.freeBall && !S.toast);
    P.poolOn.ready();
    snkTable(P, [-30, 0], COLOURS.concat([[8, 290, 2], [9, 306, -4], [10, 322, 7]]), { phase: 'reds', turn: 1 });
    S.world.log = [{ type: 'strike', t: 0, ball: 0 }];
    P.poolSettle(); P.poolOn.ready();
    P.poolOn.choose('free');
    const st = P.poolRules().status(S.frame, S.world);
    ok('Free ball: the chooser plays, nominating the free ball first', S.frame.turn === 2 && S.frame.freeBall && st.needsNomination && st.nominable.length === 6);
    // Concede, confirmed.
    snkTable(P, [100, -150], COLOURS.concat([[8, 330, 40]]), { phase: 'reds', turn: 1, scores: { 1: 10, 2: 70 } });
    S.handoff = 0;
    ok('snookers required for the player at the table (60 behind, 35 left: 7)', P.poolRules().status(S.frame, S.world).snookersRequired[1] === 7);
    P.poolOn.concede();
    ok('Concede asks first, and the table waits', S.confirm && !P.poolCanAct());
    P.poolOn.concedeNo();
    ok('Keep playing closes it', !S.confirm && P.poolCanAct());
    P.poolOn.concede(); P.poolOn.concedeYes();
    ok('CONCEDE ends the frame for the other player, the dialog says so with the score',
       S.phase === 'over' && S.result && S.result.reason === 'Player 1 conceded.' && S.result.stats[0].value === '10–70' && S.frames[1] === 1);
}
{
    // Whole frames against the snooker CPU and in 2 Players, 6 reds: one award each, filed
    // where snooker files them, paid as snooker XP (S6).
    const store = {};
    let frames = 0, bad = 0, awards = 0;
    const paid = [];
    for (let k = 0; k < 2; k++) {
        const P = L.game({ seed: 80 + k, store, prefs: { snookerReds: 6 } });
        P.poolSetVariant('snooker');
        if (k === 1) P.poolSetMode('pvp');
        P.poolNewFrame(1);
        const S = snkFrame(P);
        if (S.phase === 'over') frames++; else bad++;
        P.poolEndFrame({ winner: S.frame.winner });
        awards += P.log.xp.length;
        paid.push(...P.log.xp.map(x => Object.assign({ type: x.type, high: S.frame.high[1] }, x.perf)));
    }
    const rec = JSON.parse(store.snookerRecord || 'null'), byMode = JSON.parse(store.snookerWinsByMode || 'null');
    ok('a frame against the CPU and a 2 Players frame, 6 reds, play to the end through the controller', frames === 2 && !bad, frames + ' of 2');
    ok('each is filed once, in snooker\'s own records (the second award of a rack is refused)', rec && rec.p1Wins + rec.p1Losses === 2 && byMode && !store.poolRecord, JSON.stringify(rec));
    ok('each pays once, as snooker XP with the reds and your best break, and pool\'s counts are untouched',
       awards === 2 && paid.every(x => x.type === 'snooker' && x.xp > 0 && x.reds === 6 && x.highBreak === x.high) && !store.poolGamesWon,
       paid.map(x => x.type + ' ' + x.xp + ' ' + x.reds + ' ' + x.highBreak).join(', '));
    ok('…the frame against the CPU keeps your best break, the 2 Players one does not raise it',
       (+store.snookerHighBreak || 0) === paid[0].high && paid[1].vsCPU === false);
    ok('a decided frame leaves no saved frame behind', !store.snookerFrame);
}
{
    // Snooker's XP table (S6, the user's numbers): a CPU win by the reds and the tier, a loss
    // 20, the break bonus for your best break won or lost; 2 Players as pool.
    const P = L.game({ seed: 3 }), SN = P.POOL_GAMES.snooker;
    const fr = (reds, high) => ({ reds, high: { 1: high || 0, 2: 99 } });
    const x = (won, vsCPU, tier, f) => SN.frameXP({ won, vsCPU, tier, frame: f });
    const T = { 15: [90, 120, 150, 180], 10: [75, 100, 125, 150], 6: [60, 80, 100, 120] };
    const tiers = ['easy', 'normal', 'hard', 'pro'];
    ok('a CPU win pays by the reds and the tier: 15 reds 90–180, 10 reds 75–150, 6 reds 60–120',
       Object.keys(T).every(r => tiers.every((t, i) => x(true, true, t, fr(+r)) === T[r][i])),
       Object.keys(T).map(r => tiers.map(t => x(true, true, t, fr(+r))).join('/')).join(' · '));
    ok('a loss pays 20 at any tier and any reds', tiers.every(t => x(false, true, t, fr(15)) === 20 && x(false, true, t, fr(6)) === 20));
    const bonus = h => x(true, true, 'normal', fr(15, h)) - 120;
    ok('the break bonus: +10 from 50, +25 from 100, +50 for a 147 (the best break only)',
       [0, 49, 50, 99, 100, 146, 147, 155].map(bonus).join() === '0,0,10,10,25,25,50,50', [0, 49, 50, 99, 100, 146, 147, 155].map(bonus).join());
    ok('…won or lost: a century in a lost frame pays 45', x(false, true, 'hard', fr(15, 104)) === 45);
    ok('…only seat 1\'s break counts (the CPU\'s 99 pays you nothing)', x(true, true, 'easy', fr(10)) === 75);
    ok('the most a frame can pay is 230 (pro, 15 reds, 147+), inside the bot\'s 250 a game',
       x(true, true, 'pro', fr(15, 155)) === 230 && 230 <= 250 && tiers.every(t => [15, 10, 6].every(r => x(true, true, t, fr(r, 155)) <= 230)));
    ok('2 Players pays as pool, 80 / 15, with no break bonus', x(true, false, null, fr(15, 147)) === 80 && x(false, false, null, fr(15, 147)) === 15);
    ok('the award reports the reds and your best break, never past 155', JSON.stringify(SN.xpPerf(fr(10, 64))) === '{"reds":10,"highBreak":64}' && SN.xpPerf({ reds: 15, high: { 1: 400 } }).highBreak === 155);
    ok('pool\'s award reports nothing more, and pays as before', JSON.stringify(P.POOL_GAMES.pool.xpPerf()) === '{}' && P.POOL_GAMES.pool.frameXP({ won: true, vsCPU: true, tier: 'pro' }) === 120);
    // Through the controller: a Pro win with a 64 break, a Pro loss with a 30 break.
    const store = {};
    const Q = L.game({ seed: 4, store, prefs: { snookerDifficulty: 'pro' } }), QS = Q.poolS;
    Q.poolSetVariant('snooker'); Q.poolNewFrame(1);
    Q.poolEndFrame({ winner: 1, next: Object.assign({}, QS.frame, { high: { 1: 64, 2: 20 } }) });
    Q.poolNewFrame(2);
    Q.poolEndFrame({ winner: 2, next: Object.assign({}, QS.frame, { high: { 1: 30, 2: 88 } }) });
    ok('a Pro win with a 64 break pays 190, tagged snooker, Pro, 15 reds, the 64', Q.log.xp[0].type === 'snooker' && Q.log.xp[0].perf.xp === 190 &&
       Q.log.xp[0].perf.tier === 'pro' && Q.log.xp[0].perf.vsCPU && Q.log.xp[0].perf.reds === 15 && Q.log.xp[0].perf.highBreak === 64, JSON.stringify(Q.log.xp[0]));
    ok('…a loss with a 30 break pays 20, and the High break stays 64 (the CPU\'s 88 is not yours)', Q.log.xp[1].perf.xp === 20 && store.snookerHighBreak === '64', store.snookerHighBreak);
    ok('…filed under Pro, and nothing under pool', JSON.parse(store.snookerWinsByTier).pro === 1 && !store.poolWinsByTier && !store.poolGamesWon);
}
{
    // A reload: the saved frame at every shot boundary, and back as it was.
    const store = {};
    const P = L.game({ seed: 90, store, prefs: { snookerReds: 6 } }), S = P.poolS;
    P.poolSetVariant('snooker');
    P.poolNewFrame(1);
    snkHuman(P, S);
    for (let i = 0; i < 4000 && (S.phase === 'strike' || S.phase === 'moving'); i++) P.poolTick(16);
    const saved = store.snookerFrame && JSON.parse(store.snookerFrame);
    ok('a snooker frame is saved at the shot boundary', !!saved && saved.game === 'snooker' && saved.balls.length === 13 && saved.frame.shots === 1);
    const Q = L.game({ seed: 91, store, prefs: { snookerReds: 6 } });
    Q.poolUseGame('snooker');
    const back = Q.poolRestoreTable(Q.poolLoadSaved());
    ok('…and a reload brings it back: the balls, the score, whose turn', back && JSON.stringify(Q.poolS.world.balls.map(b => [b.id, b.x, b.y, b.state])) === JSON.stringify(S.world.balls.map(b => [b.id, b.x, b.y, b.state])) &&
       Q.poolS.frame.turn === S.frame.turn && JSON.stringify(Q.poolS.frame.scores) === JSON.stringify(S.frame.scores));
    {
        // 8-ball too: the break played, saved under its own key, and back after a reload.
        const ps = {}, G = L.game({ seed: 92, store: ps }), GS = G.poolS;
        G.poolNewFrame(1);
        GS.phase = 'aim'; GS.awaitStart = null; GS.aim = 0; GS.power = 100; GS.phase = 'strike'; GS.strikeT = 1000;
        for (let i = 0; i < 4000 && (GS.phase === 'strike' || GS.phase === 'moving'); i++) G.poolTick(16);
        const sp = ps.poolFrame && JSON.parse(ps.poolFrame);
        ok('an 8-ball frame is saved at the shot boundary too, under its own key', !!sp && sp.game === 'pool' && sp.balls.length === 16 && sp.frame.shots === 1 && !ps.snookerFrame);
        const Q2 = L.game({ seed: 93, store: ps });
        Q2.poolUseGame('pool');
        const back2 = Q2.poolRestoreTable(Q2.poolLoadSaved());
        ok('…and a reload brings it back: the balls, the groups, whose turn, ball in hand',
           back2 && JSON.stringify(Q2.poolS.world.balls.map(b => [b.id, b.x, b.y, b.state])) === JSON.stringify(GS.world.balls.map(b => [b.id, b.x, b.y, b.state])) &&
           Q2.poolS.frame.turn === GS.frame.turn && JSON.stringify(Q2.poolS.frame.groups) === JSON.stringify(GS.frame.groups) &&
           Q2.poolS.frame.ballInHand === GS.frame.ballInHand && !Q2.poolS.frame.isBreak);
        ok('…and a snooker save is never read as pool\'s', (() => { const X = L.game({ seed: 94, store: { poolFrame: ps.poolFrame.replace('"game":"pool"', '"game":"snooker"') } }); X.poolUseGame('pool'); return !X.poolRestoreTable(X.poolLoadSaved()); })());
    }
    // Switching mid-shot: the shot is run to rest and judged, then parked.
    for (let i = 0; i < 4000 && S.phase !== 'moving'; i++) { if (S.frame.turn === 1) snkHuman(P, S); P.poolTick(16); }
    const shots = S.frame.shots;
    P.poolSetVariant('pool');
    ok('switching mid-shot: the shot is run to rest and judged, then parked', S.game === 'pool' && P.poolS.parked.snooker && P.poolS.parked.snooker.frame.shots === shots + 1);
    P.poolSetVariant('snooker');
    ok('…and it is there when snooker comes back', S.game === 'snooker' && S.frame.shots === shots + 1 && !P.poolS.parked.snooker);
    // Reds from ⚙️: a fresh frame re-racks; once play has started it waits.
    P.poolNewFrame(1);
    P.host.userPreferences.snookerReds = 10; P.poolOnPrefChange('snookerReds');
    ok('⚙️ Snooker Reds re-racks a fresh frame (10 reds, 17 balls)', S.world.balls.length === 17 && S.frame.reds === 10);
    S.frame.isBreak = false;
    P.host.userPreferences.snookerReds = 15; P.poolOnPrefChange('snookerReds');
    ok('…and leaves a frame in play alone', S.world.balls.length === 17);
    // The clock: 45 s, and out of time is a foul with the choice.
    P.poolSetMode('pvp');
    snkTable(P, [-100, 0], COLOURS.concat([[8, 300, 40]]), { phase: 'reds', turn: 1 });
    S.handoff = 0; S.clockLeft = 0.01;
    P.poolTick(16);
    ok('out of time: a foul (4), the choice to the other player', S.phase === 'choice' && S.frame.pending && S.frame.scores[2] >= 4 && S.toast && /Out of time/.test(S.toast.sub));
}

head('Cues (pool-cues.js, pool-game.js)');
{
    const near = (a, b) => Math.abs(a - b) < 1e-9;
    const P = L.game({ seed: 61 }), S = P.poolS;
    P.poolNewFrame(1);
    const std = P.pqStats('standard', 999);
    const std1 = P.pqStats('standard', 0);
    ok('Standard at level 1 plays the game as it was: every multiplier 1 (the CPU\'s Easy cue)', std1.level === 1 && std1.power === 1 && std1.aim === 1 && std1.spin === 1 && std1.time === 1);
    ok('…and it levels too, to 5/5/5/5', std.level === 5 && std.bars.join('/') === '5/5/5/5');
    const total = b => b.reduce((x, y) => x + y, 0), rarities = Object.keys(P.PQ_RARITY);
    ok('every cue has a rarity, and mastered it sits in that rarity\'s band (8 Ball Pool\'s scale)', P.PQ_SET.every(q => {
        const r = P.PQ_RARITY[q.rarity], b = P.pqStats(q.id, 0, 5).bars;
        return r && total(b) >= r[1] && total(b) <= r[2] && Math.min(...b) >= r[3];
    }));
    const of = r => P.PQ_SET.filter(q => q.rarity === r), gain = q => total(q.bars[1]) - total(q.bars[0]);
    ok('a mastered cue of each rarity beats every one below it, and its levels add more', rarities.every((r, i) => !i ||
        (Math.min(...of(r).map(q => total(q.bars[1]))) > Math.max(...of(rarities[i - 1]).map(q => total(q.bars[1]))) && Math.min(...of(r).map(gain)) > Math.max(...of(rarities[i - 1]).map(gain)))));
    ok('Legendary masters like the reference: Collector 10/10/10/10, Black Crown 10/10/9/8; Century Ash is Epic at 8/10/8/8',
       P.pqStats('collector', 0, 5).bars.join('/') === '10/10/10/10' && P.pqStats('crown', 0, 5).bars.join('/') === '10/10/9/8' && P.pqById('centuryash').rarity === 'epic' && P.pqStats('centuryash', 0, 5).bars.join('/') === '8/10/8/8');
    ok('up the collection rarity never drops', P.PQ_SET.every((q, i, a) => !i || rarities.indexOf(q.rarity) >= rarities.indexOf(a[i - 1].rarity)));
    const steps = id => P.pqSteps(P.pqById(id)).join(), rank = q => P.PQ_TIERS.indexOf(q.need[1]) + (q.need[0] === 'snooker' ? 4 : 0);
    ok('the cheapest cue climbs on 5, +7, +10, +15 Easy pool wins; the dearest on 5, +10, +15, +20 Pro snooker wins',
       steps('standard') === '0,5,12,22,37' && P.pqById('standard').need.slice(0, 2).join() === 'pool,easy' && steps('collector') === '0,5,15,30,50' && P.pqById('collector').need.slice(0, 2).join() === 'snooker,pro');
    ok('up the collection the climb never gets easier or shorter', P.PQ_SET.every((q, i, a) => !i || (rank(q) >= rank(a[i - 1]) && P.pqSteps(q)[4] >= P.pqSteps(a[i - 1])[4])));
    ok('levels follow the cue\'s own ladder: Standard at 4, 5, 12, 22, 37 wins is level 1–5', [4, 5, 12, 22, 37].map(n => P.pqLevel(n, P.pqById('standard'))).join() === '1,2,3,4,5');
    ok('a pool cue takes wins at its tier or above, snooker\'s too; a snooker cue only snooker\'s', P.pqCounts(P.pqById('ember'), 'snooker', 'normal') && P.pqCounts(P.pqById('ember'), 'pool', 'pro') &&
       !P.pqCounts(P.pqById('ember'), 'pool', 'easy') && !P.pqCounts(P.pqById('crown'), 'pool', 'pro') && !P.pqCounts(P.pqById('crown'), 'snooker', 'hard') && P.pqCounts(P.pqById('crown'), 'snooker', 'pro'));
    ok('levels 2–4 fall between: Ember at level 3 is 9/6/4/6', P.pqStats('ember', 15).bars.join('/') === '9/6/4/6');
    const sum = b => b.reduce((x, y) => x + y, 0);
    ok('every level-up gives every cue at least one bar point, and level 5 is the design\'s',
       P.PQ_SET.every(q => [2, 3, 4, 5].every(l => sum(P.pqStats(q.id, 0, l).bars) > sum(P.pqStats(q.id, 0, l - 1).bars)) &&
           P.pqStats(q.id, 0, 5).bars.join() === q.bars[1].join() && P.pqStats(q.id, 0, 1).bars.join() === q.bars[0].join()));
    ok('the ghost segments show the next level: Ember at level 2 (8/5/4/5) outlines level 3 (9/6/4/6)', (() => {
        const G = L.game({ seed: 65, store: { poolCueRecord: JSON.stringify({ ember: 5 }) } });
        G.host.userXP.achievements.push('streak7');
        const c = G.poolCueModel().list.find(x => x.id === 'ember');
        return c.level === 2 && c.bars.join('/') === '8/5/4/5' && c.top.join('/') === '9/6/4/6' && c.rarity === 'rare' && c.rarityName === 'Rare';
    })());
    const used = new Set();
    ok('every cue draws from the design\'s materials (veneers, windows and inlays too), and every material is used', P.PQ_SET.every(q => {
        const keys = q.sections.concat(q.rings || []).map(x => x[2]).concat((q.inlays || []).map(n => n.mat),
            ...(q.points || []).map(p => [p.core].concat(p.veneers.map(v => v[0]), p.inlay ? [p.inlay.mat] : [])));
        keys.forEach(k => used.add(k));
        return keys.every(k => k.charAt(0) === '#' || P.PQ_MATS[k]);
    }) && Object.keys(P.PQ_MATS).every(k => used.has(k)));
    // The look by rarity (the design's rarity ladder, 2026-10-15).
    const woody = k => P.PQ_MATS[k] && P.PQ_MATS[k][5] && ['grain', 'stripe', 'ash'].indexOf(P.PQ_MATS[k][5].t) >= 0;
    ok('Common and Rare cues have no sheen; each Epic and Legendary its own colours', P.PQ_SET.every(q => !!q.sheen === /epic|legendary/.test(q.rarity)) &&
       new Set(P.PQ_SET.filter(q => q.sheen).map(q => q.sheen.c.join())).size === 5);
    ok('nothing on a Legendary cue reads as wood', P.PQ_SET.filter(q => q.rarity === 'legendary').every(q => q.sections.every(x => !woody(x[2]))));
    // Unlocks.
    P.host.userPreferences.poolCue = 'ember';
    ok('a locked cue does not play: an unearned Ember is Standard', P.poolCueId() === 'standard');
    P.host.userXP.achievements.push('streak7');
    ok('its achievement unlocks it', P.poolCueId() === 'ember');
    // Power and spin, on the shot and in the strike.
    S.phase = 'aim'; S.tip = { x: 0.6, y: 0 };
    const shot = P.poolHumanShot(100), cfg = S.cfg;
    ok('Power: Ember (7) hits 15 % harder at full power, and its cap allows it', near(shot.speed, cfg.maxSpeed * 1.15) && shot.cap === shot.speed);
    ok('Spin: Ember (3) reaches 7 % less far from the centre', near(shot.tipX, 0.558) && near(shot.tipMax, cfg.maxTip * 0.93));
    const w = P.ppCloneWorld(S.world); w.log = [];
    P.ppStrike(w, Object.assign({}, shot, { speed: 1e6, tipX: 2 }));
    ok('ppStrike holds the cue\'s cap and reach in place of the table\'s', near(w.log[0].speed, cfg.maxSpeed * 1.15) && near(w.log[0].tipX, cfg.maxTip * 0.93));
    // Aim and time.
    P.host.userXP.achievements.push('level25');
    P.poolCueEquip('rosewood6');
    ok('Aim: Rosewood Six (7) runs the guide 37.5 % longer', P.poolGuideLen() === 154);
    P.host.userPreferences.poolGuideLen = 'none';
    ok('…and None stays none', P.poolGuideLen() === 0);
    P.host.userPreferences.poolGuideLen = 'full';
    ok('Time: its 6 gives the turn 20 % more clock; the table\'s own setting stays 30', P.poolTurnClock() === 36 && S.clockTotal === 30);
    // The CPU.
    P.poolCpuTier = 'pro'; S.frame.turn = 2;
    ok('the CPU plays its tier\'s cue: Pro is Black Crown at level 5', P.poolCueStats().id === 'crown' && P.poolCueStats().level === 5);
    S.frame.turn = 1;
    ok('…Easy Standard, Normal Tulipwood, Hard Malachite (Century Ash at snooker)', P.pqCpuStats('easy', 'pool').id === 'standard' && P.pqCpuStats('normal', 'pool').id === 'tulipwood' &&
       P.pqCpuStats('hard', 'pool').id === 'malachite' && P.pqCpuStats('hard', 'snooker').id === 'centuryash');
    // Wins against the CPU, at the cue's tier or above, and only those, level the cue.
    const recOf = G => JSON.parse(G.store.poolCueRecord || '{}');
    P.host.userPreferences.poolDifficulty = 'normal';
    P.poolNewFrame(1); P.poolEndFrame({ winner: 1 });
    ok('a win under the cue\'s tier does not count, and the frame card says what does', !recOf(P).rosewood6 && S.cueLine === 'Rosewood Six levels on Hard+ wins, not normal pool');
    P.host.userPreferences.poolDifficulty = 'hard';
    P.poolNewFrame(1); P.poolEndFrame({ winner: 1 });
    ok('a Hard win counts for it, and the frame card says how far', recOf(P).rosewood6 === 1 && S.cueLine === 'Rosewood Six: 1 of 5 Hard+ wins to level 2');
    P.poolNewFrame(1); P.poolEndFrame({ winner: 2 });
    ok('a loss does not', recOf(P).rosewood6 === 1 && S.cueLine === '');
    P.poolSetMode('pvp'); P.poolNewFrame(1); P.poolEndFrame({ winner: 1 });
    ok('nor a 2 Players frame (you cannot beat yourself for a level)', recOf(P).rosewood6 === 1);
    // Collector.
    const Q = L.game({ seed: 62, prefs: { poolDifficulty: 'hard' }, store: { poolCueRecord: JSON.stringify({ standard: 37, tulipwood: 39, birdseye: 40, ember: 42, rosewood6: 41 }) } });
    Q.host.userXP.achievements.push('teamPlayer', 'gamer', 'streak7', 'level25');
    Q.host.userPreferences.poolCue = 'rosewood6';
    Q.poolNewFrame(1);
    ok('Collector stays locked with 4 mastered, and says how far', !Q.poolCueOpen(Q.pqById('collector')) && Q.poolCueModel().list.find(c => c.id === 'collector').cond === 'Master 5 cues · 4 of 5');
    Q.poolEndFrame({ winner: 1 });
    ok('the fifth mastered cue unlocks it, with the "New cue" notice', Q.poolCueOpen(Q.pqById('collector')) && Q.poolNews.cue === 'collector' && Q.poolS.cueLine === 'Rosewood Six mastered: +0.5 ball guideline · +10% shot clock');
    ok('a cue\'s card says what its next level adds, a mastered one nothing', Q.poolCueModel().list.find(c => c.id === 'malachite').next === '+5% power · +7% spin · +10% shot clock' &&
       Q.poolCueModel().list.find(c => c.id === 'rosewood6').next === '');
    ok('unlockAchievement\'s id finds its cue, and others find none', Q.poolCueUnlocked('snookerMaximum').id === 'crown' && Q.poolCueUnlocked('flapMaster') === null);
    ok('equipping a locked cue does nothing', (Q.poolCueEquip('malachite'), Q.poolCueId() === 'rosewood6'));
    // The win goes to the cue that played most of your shots: one changed late doesn't take it.
    const C = L.game({ seed: 64, prefs: { poolDifficulty: 'hard', poolCue: 'rosewood6' } }), CS = C.poolS;
    C.host.userXP.achievements.push('streak7', 'level25');
    C.poolNewFrame(1);
    CS.phase = 'strike'; CS.strikeT = 1e6; CS.power = 40;
    C.poolTick(1);
    ok('your shots against the CPU are counted by cue', CS.cueShots.rosewood6 === 1);
    CS.cueShots = { rosewood6: 5, ember: 1 }; C.host.userPreferences.poolCue = 'ember';
    C.poolEndFrame({ winner: 1 });
    ok('…and the frame\'s win goes to the one that played most, not the one held at the end', recOf(C).rosewood6 === 1 && !recOf(C).ember);

    // Each human seat its own cue, changed mid-match (8 Ball Pool's way); the CPU its tier's.
    const G = L.game({ seed: 63 }), T = G.poolS;
    G.host.userXP.achievements.push('streak7', 'level25', 'teamPlayer');
    G.host.userPreferences.poolCue = 'ember';
    G.poolSetMode('pvp'); G.poolNewFrame(1); T.handoff = 0;
    ok('2 Players: both seats start on your cue', G.poolSeatCueId(1) === 'ember' && G.poolSeatCueId(2) === 'ember');
    T.frame.turn = 2;
    G.poolCueEquip('rosewood6');
    ok('Player 2 picks on their turn: their seat changes, your setting does not', G.poolSeatCueId(2) === 'rosewood6' && G.poolSeatCueId(1) === 'ember' && G.host.userPreferences.poolCue === 'ember');
    ok('…and it plays: their aim line, their clock', G.poolGuideLen() === 154 && G.poolTurnClock() === 36 && G.poolCueStats().id === 'rosewood6');
    ok('…the collection says whose cue it sets', G.poolCueView().who === G.poolNames()[2] && G.poolCueView().eq === 'rosewood6');
    T.frame.turn = 1;
    G.poolCueEquip('tulipwood');
    ok('Player 1 is you: their pick is your setting', G.host.userPreferences.poolCue === 'tulipwood' && G.poolSeatCueId(2) === 'rosewood6' && G.poolCueView().who === null);
    G.poolSetMode('cpu');
    ok('a new mode drops the guest seat\'s pick', G.poolS.p2Cue === null);
    G.poolNewFrame(1); T.frame.turn = 2; G.poolCpuTier = 'hard';
    ok('vs CPU, on its turn the CPU plays its tier\'s cue while the collection serves you', G.poolCueStats().id === 'malachite' && G.poolPickSeat() === 1 && G.poolSeatCueId(1) === 'tulipwood');
    T.frame.turn = 1; T.phase = 'aim'; T.clockLeft = 10; T.cues = true;
    G.poolTick(1000);
    ok('the clock keeps running while the collection is open', Math.abs(T.clockLeft - 9) < 1e-9);
    T.cues = false;
}

head('Table cloth, per game');
{
    const P = L.game({ seed: 12 }), U = P.host.userPreferences, keep = JSON.stringify(U), game = P.poolS.game;
    P.poolS.game = 'pool';
    U.poolTableColor = 'red';
    ok('pool draws its own pick', P.poolFelt() === 'red');
    U.poolTableColor = 'custom'; U.poolFeltCustom = { centre: '#E03030', edge: '#601010' };
    const c = P.poolFelt();
    ok('Custom draws the two colours, centre and edge', c && c.felt && c.felt[0] === '#E03030' && c.felt[2] === '#601010');
    U.poolFeltCustom = { centre: 'nope', edge: '#601010' };
    ok('…and green if they are not colours', P.poolFelt() === 'green');
    U.poolTableColor = 'mauve';
    ok('an unknown pick draws green', P.poolFelt() === 'green');
    U.poolTableColor = 'teal'; U.snookerTableColor = '';
    P.poolS.game = 'snooker';
    ok('snooker follows pool\'s cloth until it has its own', P.poolFelt() === 'teal');
    U.snookerTableColor = 'charcoal';
    const snk = P.poolFelt();
    P.poolS.game = 'pool';
    ok('…then keeps its own, and pool keeps its', snk === 'charcoal' && P.poolFelt() === 'teal');
    P.poolS.game = 'snooker'; U.snookerTableColor = 'custom'; U.snookerFeltCustom = { centre: '#3060E0', edge: '#102060' };
    ok('snooker\'s Custom is its own pair', P.poolFelt().felt[0] === '#3060E0');
    Object.keys(U).forEach(k => delete U[k]); Object.assign(U, JSON.parse(keep)); P.poolS.game = game;
}
{
    // ⚙️ Cloth Speed: rolling resistance only, the default today's, online the game's own.
    const P = L.game({ seed: 12 }), U = P.host.userPreferences, S = P.poolS;
    P.poolNewFrame(1);
    ok('pool racks on napped wool by default, the physics default', S.world.cfg.muRoll === 0.016 && S.world.cfg.muRoll === L.physics().PP_DEFAULTS.muRoll);
    U.poolCloth = 'tournament'; P.poolOnPrefChange('poolCloth');
    ok('a pick changes the table now', S.world.cfg.muRoll === 0.010);
    P.poolNewFrame(1);
    ok('…and racks on it after', S.world.cfg.muRoll === 0.010 && S.world.cfg.muSlide === 0.2);
    U.poolCloth = 'shag'; P.poolOnPrefChange('poolCloth');
    ok('an unknown pick plays the default', S.world.cfg.muRoll === 0.016);
    U.poolCloth = 'worsted'; P.poolMode = 'net'; P.poolNewFrame(1);
    ok('online plays the default, whatever is picked', S.world.cfg.muRoll === 0.016);
    P.poolOnPrefChange('poolCloth');
    ok('…a pick mid-match too', S.world.cfg.muRoll === 0.016);
    P.poolMode = 'cpu'; P.poolSetVariant('snooker');
    ok('snooker has its own, its default the physics default', S.world.cfg.muRoll === 0.011);
    U.snookerCloth = 'championship'; P.poolOnPrefChange('snookerCloth');
    ok('…and its own pick', S.world.cfg.muRoll === 0.009);
}

head('Match rules (2 Players and Online)');
{
    // The sheet's switches: call every shot, guidelines. 2 Players plays them; Vs CPU does not.
    const G = L.game({ seed: 71 }), S = G.poolS;
    G.poolOn.matchRule('call'); G.poolOn.matchRule('guides');
    ok('the switches are saved as your settings', G.host.userPreferences.poolMatchCall === true && G.host.userPreferences.poolMatchGuides === false);
    G.poolNewFrame(1);
    ok('Vs CPU keeps the plain game whatever they say', G.poolMode === 'cpu' && !S.frame.callEvery && S.guideMode === 'full');
    G.poolOn.startPvp();
    ok('2 Players plays them: every shot called, no guidelines', G.poolMode === 'pvp' && S.frame.callEvery === true && S.guideMode === 'off');
    G.poolOn.matchRule('guides'); G.poolOn.matchRule('call');
    ok('mid-frame, guidelines come back at once; the call rule waits for the next frame', S.guideMode === 'full' && S.frame.callEvery === true);
    G.poolNewFrame(1);
    ok('…which plays without calls', S.frame.callEvery === false);
    G.poolOn.matchRule('call');
    G.poolSetVariant('snooker');
    ok('snooker in 2 Players: call every shot is every pocket called', S.game === 'snooker' && S.frame.call === 'all');
    // The sheet: the switches, the invite's words, and each tab's help behind ⓘ.
    const html = G.phRulesHTML('pool', { call: true, guides: false });
    ok('the switches say their state', /data-ph-rule="call"[^>]*aria-checked="true"/.test(html) && /data-ph-rule="guides"[^>]*aria-checked="false"/.test(html));
    ok('…and lock while a challenge waits', (G.phRulesHTML('pool', {}, true).match(/disabled/g) || []).length === 2);
    ok('rules in words: 8-ball calls the 8 without them; snooker calls nothing', G.phRulesText('pool', {}) === 'Call the 8 only · Guidelines on' && G.phRulesText('snooker', { guides: false }) === 'No calls · No guidelines');
    ok('help: 2 Players and Tournament say what they are; Vs CPU has none', /Hot-seat/.test(G.phSheetHelp('pvp').html) && /Knockout/.test(G.phSheetHelp('tour').html) && G.phSheetHelp('cpu') === null);
    const off = G.phSheetHelp('net', { state: 'off', err: "Can't reach the server. Open https://10.0.0.5:7777/ once and accept its certificate, then Connect" });
    ok('Online\'s help has the whole error, its link live, and turns the ⓘ red', off.hot && /<a href="https:\/\/10\.0\.0\.5:7777\/"/.test(off.html) && /then Connect/.test(off.html));
    ok('…while the status line keeps its first sentence', G.phNetStatus({ state: 'off', err: "Can't reach the server. Open it" }).text === "Can't reach the server");
}

// ── Sound: the table's events reach the host's bank (sfxPlay) ──
head('Sound');
{
    const G = L.game({ seed: 5 }), S = G.poolS;
    G.poolNewFrame(1);
    playFrame(G);
    const heard = new Set(G.log.sfx.map(e => e.n));
    ok('a frame strikes, clacks, hits cushions and pots', ['strike', 'clack', 'cushion', 'pocket'].every(n => heard.has(n)), [...heard]);
    ok('…and ends on a win or a loss', heard.has('win') || heard.has('lose'));
    ok('every intensity is 0–1, and each sound names the game', G.log.sfx.every(e => (e.k === undefined || (e.k >= 0 && e.k <= 1)) && e.g === S.game));
    // A break's burst of contacts: at most four a step, the loudest first.
    const B = L.game({ seed: 9 }), T = B.poolS;
    B.poolNewFrame(1); B.prPlaceCue(T.world, T.world.table.headX - 60, 0); T.placed = true; T.phase = 'aim';
    T.power = 100; T.phase = 'strike'; T.strikeT = 999; B.poolTick(16);
    let worst = 0;
    for (let i = 0; i < 400 && T.phase === 'moving'; i++) { const n0 = B.log.sfx.length; B.poolStepMoving(); worst = Math.max(worst, B.log.sfx.length - n0 - (T.phase !== 'moving' ? 2 : 0)); }
    ok('a step plays at most eight contacts', worst > 3 && worst <= 8, worst);
    ok('a full-power break strikes loud', B.log.sfx[0].n === 'strike' && B.log.sfx[0].k > 0.9, B.log.sfx[0]);
    ok('each contact says where it is, and when within its step', B.log.sfx.filter(e => e.n === 'clack').every(e => e.w && Math.abs(e.w.pan) <= 0.75 && e.w.far >= 0 && e.w.far <= 1 && e.w.at >= -0.01 && e.w.at < 30));
    // The shot clock's last five seconds tick, the last one higher; running out is a foul.
    const C = L.game({ seed: 3 }), U = C.poolS;
    C.poolNewFrame(1); C.prPlaceCue(U.world, U.world.table.headX - 60, 0); U.placed = true; U.phase = 'aim';
    U.clockLeft = 7; C.log.sfx.length = 0;
    for (let i = 0; i < 160 && U.phase === 'aim' && U.frame.turn === 1; i++) C.poolTick(50);
    const ticks = C.log.sfx.filter(e => e.n === 'clock');
    ok('the last five seconds tick, the last one higher', ticks.length === 5 && ticks[4].k === 1 && ticks[0].k === 0.5, ticks);
    ok('running out of time sounds the foul', C.log.sfx.some(e => e.n === 'foul'));
    // A replayed table (online catch-up) is silent.
    const n0 = C.log.sfx.length; U.netReplay = true; C.poolSfx('clack', 1); U.netReplay = false;
    ok('a replayed table plays nothing', C.log.sfx.length === n0);
}

// Sound switched off mid-shot, the room, a table nobody sees.
{
    const par = () => ({ value: 0, setTargetAtTime(v) { this.value = v; } }), src = [], mk = o => Object.assign({ connect() {}, disconnect() {} }, o);
    const ac = { sampleRate: 8000, currentTime: 0, createGain: () => mk({ gain: par() }), createWaveShaper: () => mk({}), createConvolver: () => mk({ buffer: null }), createStereoPanner: () => mk({ pan: par() }), createBiquadFilter: () => mk({ frequency: par() }),
        createBuffer: (c, n, r) => { const d = Array.from({ length: c }, () => new Float32Array(n)); return { duration: n / r, getChannelData: i => d[i], copyToChannel(a, i) { d[i].set(a); } }; },
        createBufferSource: () => { const s = mk({ on: false, start() { this.on = true; }, stop() { this.on = false; } }); src.push(s); return s; } };
    let on = true; global.sfxCtx = () => (on ? ac : null); global.sfxS = { out: {} };
    const G = L.game({ seed: 21 }), S = G.poolS, room = G.sndS, going = () => src.filter(s => s.loop && s.on).length;
    room.onHide = () => {}; G.poolNewFrame(1); S.canvas = { clientWidth: 300, clientHeight: 0 };
    G.sndRoll(0.8); ok('the balls roll on one loop', going() === 1);
    on = false; G.sndRoll(0.8); ok('Game Sounds off mid-shot stops it', going() === 0, going());
    G.sndScene('range'); on = true; G.sndDesk(); ok('sound back on in another room: that room\'s echo', room.room === G.SND_ROOMS.range);
    S.touched = -1e9; S.phase = 'moving'; S.hearIn = 0; G.poolHear(16); S.phase = 'aim'; S.hearIn = 0; G.poolHear(16);
    ok('the pub stays between the CPU\'s shots', room.scene === 'pub', room.scene);
    S.awaitStart = null; S.phase = 'aim'; S.clockTotal = 30; S.clockLeft = 9; S.canvas.clientWidth = 0; S.running = true; S.lastMs = 0; [16, 32, 48].forEach(t => G.poolLoop(t));
    ok('a hidden table waits: no clock, no room', S.clockLeft === 9 && room.scene === '', [S.clockLeft, room.scene]);
    delete global.sfxCtx; delete global.sfxS;
}

head('The Eye view and peeks');
{
    // A frame's peeks by the cue's rarity alone (the user, 2026-11-30): Common 1 · Rare 2 · Epic 3 · Legendary 4; the CPU none.
    const G = L.game({ seed: 81 }), S = G.poolS, U = G.host.userPreferences;
    G.host.userXP.achievements.push('streak7', 'snookerMaximum', 'calledIt');
    const start = (tier, cue) => { U.poolDifficulty = tier; U.poolCue = cue; G.poolNewFrame(1); return [S.peeks[1], S.peeks[2]].join(); };
    const got = [start('easy', 'standard'), start('pro', 'ember'), start('normal', 'malachite'), start('hard', 'crown')];
    ok('peeks at the break: Common 1, Rare 2, Epic 3, Legendary 4; the CPU 0', got.join('|') === '1,0|2,0|3,0|4,0', got);
    ok('…whatever the CPU\'s tier', start('easy', 'crown') === start('pro', 'crown') && start('easy', 'standard') === '1,0');
    U.poolCue = 'ember'; G.poolSetMode('pvp'); G.poolNewFrame(1);
    ok('2 Players: each seat by its own cue (Rare 2)', S.peeks[1] === 2 && S.peeks[2] === 2, [S.peeks[1], S.peeks[2]]);
    // The rest plays an Epic cue: 3 a frame.
    G.poolSetMode('cpu'); U.poolDifficulty = 'normal'; U.poolCue = 'malachite';

    // Aiming at the rack from behind the head string, in 3D.
    const aimAt = (game, angle) => {
        const T = game.poolS;
        game.poolNewFrame(1); T.awaitStart = null; T.handoff = 0;
        game.prPlaceCue(T.world, T.world.table.headX - 60, 0); T.placed = true; T.phase = 'aim'; T.aim = angle;
        game.host.userPreferences.poolCamera = '3d';
        game.poolRefreshGuide();
    };
    aimAt(G, 0);
    ok('aimed at the apex, the Eye view can be bought', G.poolEyeCan() && S.peeks[1] === 3);
    G.poolEyeToggle();
    ok('on spends a peek', S.eye && S.eyePaid && S.peeks[1] === 2);
    G.poolEyeToggle(); G.poolEyeToggle();
    ok('off and on again in the same shot is free', S.eye && S.peeks[1] === 2);
    const inp = G.poolCamInput(), o = S.guide.obj;
    ok('the camera is handed the target ball, along its line', inp.peek && inp.peek.at[0] === o.x && Math.abs(inp.peek.angle - Math.atan2(o.dy, o.dx)) < 1e-12 && inp.peek.far.length === inp.far.length);
    const d = G.pcDirector(368, 412, S.cfg);
    G.pcDirect(d, inp, 0);
    ok('…which the director plays as the Eye view', d.key === 'peek');
    ok('the mouse and arrows turn inverted in the Eye view, scaled to the target\'s line', G.poolAimSign() < 0 && G.poolAimSign() > -1);
    // Drawing power keeps the Eye view (the user, 2026-12-01): the landing map shows the cue ball's side.
    S.drag = { kind: 'power', x: 0, y: 0, ax: [0, -1], reach: 100 }; S.power = 40;
    G.pcDirect(d, G.poolCamInput(), 16);
    ok('drawing power stays in the Eye view', d.key === 'peek' && !!G.poolCamInput().peek);
    const spent = S.peeks[1];
    G.poolEyeToggle(); G.pcDirect(d, G.poolCamInput(), 16);
    const outKey = d.key;
    G.poolEyeToggle(); G.pcDirect(d, G.poolCamInput(), 16);
    ok('…and it toggles off and on while power is held (no second peek)', outKey === 'chase' && d.key === 'peek' && S.eye && S.peeks[1] === spent);
    S.phase = 'strike';
    ok('…and holds through the strike', !!G.poolCamInput().peek);
    S.phase = 'aim'; S.drag = null; S.power = 0;
    G.pcDirect(d, G.poolCamInput(), 16);
    ok('…and letting go at 0 leaves it on', d.key === 'peek');
    // X toggles it.
    const x = () => G.poolOnKey({ code: 'KeyX', key: 'x', target: {}, preventDefault() {}, stopImmediatePropagation() {} });
    S.attached = true;                          // keys only count while the panel is up
    x();
    ok('X turns it off', !S.eye);
    x();
    ok('…and on again (already paid)', S.eye && S.peeks[1] === 2);

    // A pot refunds the peek; a miss or a foul does not; every shot starts behind the cue ball.
    const after = (turn, foul) => G.poolAfterTurn({ shooter: 1, foul: foul || null, frameOver: false, next: Object.assign({}, S.frame, { turn, pending: null }) });
    after(1);
    ok('a pot on a peeked shot gives the peek back, and the next shot starts behind the cue ball', S.peeks[1] === 3 && !S.eye && !S.eyePaid);
    aimAt(G, 0); G.poolEyeToggle(); after(2);
    ok('a miss gives nothing back', S.peeks[1] === 2 && !S.eye);
    aimAt(G, 0); G.poolEyeToggle(); after(2, 'scratch');
    ok('a foul gives nothing back', S.peeks[1] === 2);
    aimAt(G, 0); after(1);
    ok('a pot without a peek earns nothing', S.peeks[1] === 3);
    // Five pots in a row without a peek earn one, up to the frame's starting count (the user, 2026-11-27).
    const pots = n => { for (let i = 0; i < n; i++) after(1); };
    S.peeks[1] = 1; S.peekRun[1] = 0; pots(4);
    const four = S.peeks[1];
    pots(1);
    ok('five pots in a row without a peek earn one back', four === 1 && S.peeks[1] === 2 && S.peekRun[1] === 0, [four, S.peeks[1]]);
    pots(5); pots(5);
    ok('…never past the frame\'s starting count', S.peeks[1] === 3 && G.poolPeekStart(1) === 3, S.peeks[1]);
    S.peeks[1] = 1; pots(4); after(2); pots(4);
    ok('a miss starts the run over', S.peeks[1] === 1 && S.peekRun[1] === 4);
    after(1, 'scratch'); pots(4);
    ok('…and so does a foul', S.peeks[1] === 1 && S.peekRun[1] === 4);
    S.eyePaid = true; after(1); pots(4);
    ok('…and a peeked shot (its pot only gives that peek back)', S.peeks[1] === 2 && S.peekRun[1] === 4);
    // The ring's events (the user, 2026-11-27): the fifth pot flashes it away (+1 if it paid), a broken run dims it.
    const fxOf = () => S.peekFx && { kind: S.peekFx.kind, from: S.peekFx.from, plus: S.peekFx.plus };
    S.peeks[1] = 1; S.peekRun[1] = 0; S.peekFx = null; pots(4);
    const quiet = S.peekFx === null;
    pots(1);
    ok('the ring stays quiet while the run builds, and the fifth pot flashes it (+1)', quiet && JSON.stringify(fxOf()) === '{"kind":"grant","from":5,"plus":true}', JSON.stringify(fxOf()));
    S.peeks[1] = 3; pots(5);
    ok('…at the starting count it still flashes, without the +1', JSON.stringify(fxOf()) === '{"kind":"grant","from":5,"plus":false}');
    pots(3); after(2);
    ok('a miss three pots in dims those three', JSON.stringify(fxOf()) === '{"kind":"break","from":3,"plus":false}');
    const id0 = S.peekFx.id; after(2);
    ok('…and a miss with no run plays nothing', S.peekFx.id === id0);
    pots(2); S.eyePaid = true; after(1);
    ok('a peeked shot two pots in dims those two', fxOf().kind === 'break' && fxOf().from === 2);
    S.peekRun[1] = 3;
    const snapRun = G.poolSnapshotTable();
    ok('the run rides in a saved frame', snapRun.peekRun[1] === 3);

    // From 2D (the user, 2026-11-27): the same button and X swing the view up into 3D behind the target, and back.
    {
        aimAt(G, 0); U.poolCamera = '2d';
        const d2 = G.pcDirector(368, 412, S.cfg);
        G.pcDirect(d2, G.poolCamInput(), 0);
        const flat = d2.key === 'ortho';
        G.poolEyeToggle();
        const first = G.pcDirect(d2, G.poolCamInput(), 16);
        ok('2D: aimed at a target, the Eye view can be bought there too', flat && S.eye && S.peeks[1] === 2 && G.poolAimSign() < 0);
        ok('…and the view swings up from 2D\'s top-down look, not a cut', d2.key === 'peek' && first.kind === 'persp' && first.eye[2] > 1000, Math.round(first.eye[2]));
        for (let i = 0; i < 60; i++) G.pcDirect(d2, G.poolCamInput(), 16);
        ok('…landing behind the target ball', d2.pose.kind === 'persp' && Math.abs(Math.atan2(S.guide.obj.y - d2.pose.eye[1], S.guide.obj.x - d2.pose.eye[0]) - Math.atan2(S.guide.obj.dy, S.guide.obj.dx)) < 0.01);
        S.drag = { kind: 'power', x: 0, y: 0, ax: [0, -1], reach: 100 }; S.power = 40;
        for (let i = 0; i < 60; i++) G.pcDirect(d2, G.poolCamInput(), 16);
        ok('drawing power stays in the Eye view (2D too)', d2.key === 'peek' && d2.pose.kind === 'persp');
        G.poolEyeToggle();
        const mid = G.pcDirect(d2, G.poolCamInput(), 16);
        for (let i = 0; i < 60; i++) G.pcDirect(d2, G.poolCamInput(), 16);
        ok('…and turned off, it swings back down to 2D', mid.kind === 'persp' && d2.key === 'ortho' && d2.pose.kind === 'ortho');
        S.power = 0;
        S.drag = null; S.eye = false; S.peeks[1] = 3; U.poolCamera = '3d';
    }
    // Blocked: ball in hand, the CPU's turn, no target, no peeks.
    aimAt(G, 0); S.phase = 'bih'; G.poolEyeToggle();
    ok('not with the ball in hand', !S.eye);
    aimAt(G, 0); S.frame.turn = 2; G.poolEyeToggle();
    ok('not on the CPU\'s turn', !S.eye);
    aimAt(G, Math.PI);
    ok('aimed at no ball, it cannot be bought', !(S.guide && S.guide.obj) && !G.poolEyeCan());
    aimAt(G, 0); S.peeks[1] = 0; G.poolEyeToggle();
    ok('none left, none to spend', !S.eye && S.peeks[1] === 0);
    // Bought, then swung off the ball: the Eye view switches off (no flicking back and forth), and on again is free.
    aimAt(G, 0); S.peeks[1] = 2; G.poolEyeToggle(); S.aim = Math.PI; G.poolRefreshGuide();
    ok('swung off the ball, the Eye view switches off, behind the cue ball', !S.eye && S.eyePaid && !G.poolCamInput().peek);
    S.aim = 0; G.poolRefreshGuide(); G.poolEyeToggle();
    ok('…and back on a ball, on again at no cost', S.eye && !!G.poolCamInput().peek && S.peeks[1] === 1);
    // The user's bug: turning in the Eye view flicked between the two views at the ball's edge, and the line
    // whipped round. Now the input turns the target's line at the normal rate, one way, till it leaves the ball.
    {
        const keep = S.world.balls;
        S.world.balls = keep.filter(b => b.id === 0 || b.id === 1);
        const one = S.world.balls.find(b => b.id === 1), cue = G.poolCueBall();
        one.x = cue.x + 400; one.y = cue.y; one.state = 'onTable';
        S.aim = 0.01; S.eye = false; S.eyePaid = true; G.poolRefreshGuide(); G.poolEyeToggle();
        const step = 0.05 * Math.PI / 180, rates = [];
        let flips = 0, was = S.eye, prev = Math.atan2(S.guide.obj.dy, S.guide.obj.dx);
        for (let i = 0; i < 4000 && S.eye; i++) {
            S.aim -= G.poolAimSign() * step; G.poolRefreshGuide();
            if (S.eye !== was) { flips++; was = S.eye; }
            if (S.eye) { const a = Math.atan2(S.guide.obj.dy, S.guide.obj.dx); rates.push(Math.abs(a - prev) / step); prev = a; }
        }
        rates.sort((a, b) => a - b);
        const med = rates[rates.length >> 1];
        ok('turning in the Eye view: the line turns about as the input does, and the view never flicks back on',
            flips === 1 && !S.eye && med > 0.6 && med < 1.6, 'line ' + med.toFixed(2) + '× the input (median), ' + rates.length + ' steps to the edge, ' + flips + ' switch');
        S.world.balls = keep; S.aim = 0; G.poolRefreshGuide();
    }

    // A reload keeps the peeks.
    S.eye = false; S.peeks = { 1: 5, 2: 2 };
    const snap = G.poolSnapshotTable();
    S.peeks = { 1: 0, 2: 0 };
    ok('a saved frame keeps the peeks left', G.poolRestoreTable(snap) && S.peeks[1] === 5 && S.peeks[2] === 2, [S.peeks[1], S.peeks[2]]);

    // Played for real on snooker's rules: a red potted on a peek comes back; a missed one does not.
    const K = L.game({ seed: 82 }), Z = K.poolS;
    K.poolSetVariant('snooker');
    // One red at (x, y), the cue ball 120 u behind it on the line `dir`; struck with a peek bought.
    const play = (x, y, dir, off) => {
        K.poolNewFrame(1); Z.awaitStart = null; Z.handoff = 0; Z.attached = true;
        const red = Z.world.balls.find(b => b.id >= 8);
        Z.world.balls.forEach(b => { if (b.id >= 8 && b !== red) b.state = 'pocketed'; });
        Z.down = K.poolDownSet(); Z.frame.isBreak = false; Z.frame.ballInHand = null;
        red.x = x; red.y = y;
        const cue = Z.world.balls[0]; cue.x = x - Math.cos(dir) * 120; cue.y = y - Math.sin(dir) * 120;
        Z.phase = 'aim'; Z.placed = true; Z.aim = dir; K.host.userPreferences.poolCamera = '3d';
        K.poolRefreshGuide(); K.poolEyeToggle();
        if (off) K.poolEyeToggle();
        const bought = Z.eyePaid && Z.peeks[1] === K.poolPeekStart(1) - 1;
        Z.power = 40; Z.phase = 'strike'; Z.strikeT = 999; K.poolTick(16);
        for (let i = 0; i < 4000 && (Z.phase === 'moving' || Z.phase === 'strike'); i++) K.poolStepMoving();
        return { bought, red };
    };
    K.poolNewFrame(1);
    const pk = Z.world.table.pockets[5], at =[pk.x - 120, pk.y + 60], line = Math.atan2(pk.y - at[1], pk.x - at[0]);
    const pot = play(at[0], at[1], line);
    ok('snooker: a red potted on a peek gives it back', pot.bought && pot.red.state === 'pocketed' && Z.frame.turn === 1 && Z.peeks[1] === K.poolPeekStart(1) && !Z.eye,
        [pot.bought, pot.red.state, Z.frame.turn, Z.peeks[1]]);
    const miss = play(0, 0, Math.atan2(0.3, 1));
    ok('snooker: a red missed on a peek does not', miss.bought && miss.red.state !== 'pocketed' && Z.peeks[1] === K.poolPeekStart(1) - 1, [miss.red.state, Z.peeks[1]]);
    // The user's flow (2026-12-01): peek, turn it off, play from behind the cue ball, pot: still given back.
    const back = play(at[0], at[1], line, true);
    ok('snooker: a red potted after the Eye view was turned off still gives the peek back', back.bought && !Z.eye && back.red.state === 'pocketed' && Z.peeks[1] === K.poolPeekStart(1), [back.red.state, Z.peeks[1]]);
}

head('Snooker: nominating by aim (the user, 2026-11-26)');
{
    const K = L.game({ seed: 83 }), S = K.poolS;
    K.poolSetVariant('snooker'); K.poolNewFrame(1);
    S.awaitStart = null; S.handoff = 0; S.attached = true;
    S.world.balls.forEach(b => { if (b.id >= 8) b.state = 'pocketed'; });
    S.down = K.poolDownSet(); Object.assign(S.frame, { isBreak: false, ballInHand: null, phase: 'colour' });
    const cue = S.world.balls[0]; cue.x = -150; cue.y = 150; S.phase = 'aim'; S.placed = true;
    const ball = id => S.world.balls.find(b => b.id === id);
    const aimAt = p => { S.aim = Math.atan2(p[1] - cue.y, p[0] - cue.x); K.poolRefreshGuide(); };
    aimAt([ball(5).x, ball(5).y]);
    ok('aimed straight at the blue, the blue is nominated', S.guide.hit === 5 && S.nom === 5 && S.nomPin === -1);
    aimAt([ball(6).x, ball(6).y]);
    ok('…swung onto the pink, the pink', S.guide.hit === 6 && S.nom === 6, [S.guide.hit, S.nom]);
    aimAt([-150, 600]);
    ok('…onto no colour, nothing nominated (the "?", the cue padlocked)', S.guide.hit < 0 && S.nom === -1);
    K.poolOn.nominate(-1);
    ok('the folded "?" opens the selector', S.chipsOpen && S.nom === -1);
    K.poolOn.nominate(7);
    ok('a colour picked there is nominated by hand, and the selector folds', S.nomPin === 7 && S.nom === 7 && !S.chipsOpen);
    aimAt([ball(5).x, ball(5).y]);
    ok('…and holds while the aim meets another colour first (the foul marker warns)', S.guide.hit === 5 && S.nom === 7);
    K.poolOn.nominate(7);
    ok('the folded chip opens the selector again', S.chipsOpen && S.nom === 7);
    K.poolOn.nominate(-1);
    ok('…whose "?" goes back to following the aim', S.nomPin === -1 && !S.chipsOpen && S.nom === 5);
    K.poolOn.nominate(-1);
    K.poolOnKey({ key: 'Escape', target: {}, preventDefault() {}, stopImmediatePropagation() {} });
    ok('Esc folds an open selector', !S.chipsOpen && S.nom === 5);
    K.poolOn.nominate(-1); K.poolOn.nominate(3);
    K.poolAfterTurn({ shooter: 1, foul: null, frameOver: false, next: Object.assign({}, S.frame, { turn: 1, pending: null }) });
    ok('a hand pick and an open selector reset after every shot', S.nomPin === -1 && !S.chipsOpen);
    // Not on the CPU's turn: its own nomination stands.
    S.phase = 'aim'; S.frame.turn = 2; S.nom = 3; aimAt([ball(5).x, ball(5).y]);
    ok('the CPU\'s nomination is never touched', S.nom === 3);
    // Pool has no nomination: the aim never sets one.
    const Pq = L.game({ seed: 84 }), Q = Pq.poolS;
    Pq.poolNewFrame(1); Q.awaitStart = null; Pq.prPlaceCue(Q.world, Q.world.table.headX - 60, 0); Q.placed = true; Q.phase = 'aim'; Q.aim = 0; Pq.poolRefreshGuide();
    ok('pool is untouched', Q.nom === -1 && Q.guide.hit > 0);
}

head('Controls help (the user, 2026-11-30)');
{
    const K = L.game({ seed: 85 }), S = K.poolS;
    K.poolNewFrame(1); S.awaitStart = null; S.attached = true;
    const key = (k, code) => K.poolOnKey({ key: k, code: code || '', target: {}, preventDefault() {}, stopImmediatePropagation() {} });
    K.poolOn.help();
    ok('the "?" button opens it', S.help);
    K.poolOn.help();
    ok('…and pressed again, shuts it', !S.help);
    key('?');
    ok('the ? key opens it', S.help);
    const was = K.host.userPreferences.poolCamera;
    key('c', 'KeyC');
    ok('while open, game keys are held back (C does not flip the camera)', S.help && K.host.userPreferences.poolCamera === was);
    key('Escape');
    ok('Esc shuts it', !S.help);
    K.poolOn.help(); K.poolOn.cues();
    ok('opening the cue collection shuts it', S.cues && !S.help);
    K.poolOn.help();
    ok('…and opening it shuts the collection, the sheet and the spin picker', S.help && !S.cues && !S.sheet.open && !S.spinOpen);
    K.poolOnDown({ button: 0, clientX: 0, clientY: 0 });
    ok('a press on the table shuts it, and does nothing else', !S.help && !S.drag);
}

head('Hold Z to zoom (the user, 2026-11-30)');
{
    const K = L.game({ seed: 86 }), S = K.poolS, U = K.host.userPreferences;
    K.poolNewFrame(1); S.awaitStart = null; S.handoff = 0; S.attached = true;
    K.prPlaceCue(S.world, S.world.table.headX - 60, 0); S.placed = true; S.phase = 'aim'; S.aim = 0.05; U.poolCamera = '3d';
    K.poolRefreshGuide();
    const ev = o => Object.assign({ key: '', code: '', target: {}, preventDefault() {}, stopImmediatePropagation() {} }, o);
    K.poolOnKey(ev({ key: 'z', code: 'KeyZ' }));
    ok('Z down holds the zoom; the camera is told', S.zoom && K.poolCamInput().zoom === true);
    K.poolOnKeyUp(ev({ key: 'z', code: 'KeyZ' }));
    ok('…and Z up lets it go', !S.zoom && K.poolCamInput().zoom === false);
    K.poolOnKey(ev({ key: 'z', code: 'KeyZ' })); K.poolDisarm();
    ok('leaving the window drops a held Z', !S.zoom);

    // The lens: same eye, focal ×2.2, the contact (the ghost ball) in the middle of the view.
    const W = 368, H = 412, d0 = K.pcDirector(W, H, S.cfg), d1 = K.pcDirector(W, H, S.cfg);
    const base = K.pcDirect(d0, Object.assign(K.poolCamInput(), { zoom: false }));
    const zoomed = K.pcDirect(d1, Object.assign(K.poolCamInput(), { zoom: true }));
    const c = K.poolCueBall(), g = S.guide.contact, R = S.cfg.ballR;
    const at = K.pcProject(K.pcView(zoomed), [g[0], g[1], R]);
    ok('zoomed: the eye stays put, the focal length is 2.2×', base.eye.every((v, i) => Math.abs(v - zoomed.eye[i]) < 1e-9) && Math.abs(zoomed.F / base.F - 2.2) < 1e-9, [zoomed.F / base.F]);
    ok('…and the target sits in the middle of the view', at && Math.abs(at[0] - W / 2) < 0.5 && Math.abs(at[1] - H / 2) < 0.5, at && [at[0].toFixed(1), at[1].toFixed(1)]);
    const ballPx = v => K.pcProject(K.pcView(v), [g[0], g[1], R])[2];
    ok('…drawn bigger: the target ball\'s px per unit grows', ballPx(zoomed) > 2 * ballPx(base), [ballPx(base).toFixed(2), ballPx(zoomed).toFixed(2)]);
    // Eased in and out, never a cut.
    const d2 = K.pcDirector(W, H, S.cfg), inZ = Object.assign(K.poolCamInput(), { zoom: true }), outZ = Object.assign(K.poolCamInput(), { zoom: false });
    K.pcDirect(d2, outZ, 16);
    const F1 = K.pcDirect(d2, inZ, 16).F;
    ok('it eases in (one frame is part way)', F1 > base.F * 1.01 && F1 < base.F * 2.1, (F1 / base.F).toFixed(3));
    for (let i = 0; i < 60; i++) K.pcDirect(d2, inZ, 16);
    ok('…reaches 2.2× while held', Math.abs(d2.pose.F / base.F - 2.2) < 1e-6);
    for (let i = 0; i < 60; i++) K.pcDirect(d2, outZ, 16);
    ok('…and eases back to the plain view on release', Math.abs(d2.pose.F - base.F) < 1e-6 && d2.zoom === 0);
    // 2D has no lens to change.
    const d3 = K.pcDirector(W, H, S.cfg), flat = Object.assign(K.poolCamInput(), { camera: '2d', zoom: true });
    ok('in 2D, Z does nothing', K.pcDirect(d3, flat).kind === 'ortho' && d3.zoom === 0);
    // The Eye view: the pocket (the object ball's line end) comes to the middle.
    K.poolEyeToggle();
    const d4 = K.pcDirector(W, H, S.cfg), pk = K.poolCamInput().peek;
    const eyeZ = K.pcDirect(d4, Object.assign(K.poolCamInput(), { zoom: true }));
    const end = [pk.at[0] + Math.cos(pk.angle) * pk.focus, pk.at[1] + Math.sin(pk.angle) * pk.focus, R];
    const pe = K.pcProject(K.pcView(eyeZ), end);
    ok('in the Eye view it centres the pocket', S.eye && d4.key === 'peek' && pe && Math.abs(pe[0] - W / 2) < 0.5 && Math.abs(pe[1] - H / 2) < 0.5, pe && [pe[0].toFixed(1), pe[1].toFixed(1)]);
    K.poolEyeToggle();
    // The mouse turns 2.2× slower while zoomed, so the aim stays as steady on screen.
    S.W = W; S.H = H; S.canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: H }) };
    S.armed = true; S.director = d1;
    const turn = () => { S.lastX = 100; const a = S.aim; K.poolOnMove({ clientX: 110, clientY: 200, target: {}, shiftKey: false }); return a - S.aim; };
    const zt = turn(); d1.zoom = 0; const pt = turn();
    ok('zoomed, the mouse turns the aim 2.2× slower', Math.abs(pt / zt - 2.2) < 1e-6, (pt / zt).toFixed(3));
    let mid = 0; K.poolOnMiddle({ button: 1, preventDefault() { mid++; } }); K.poolOnMiddle({ button: 0, preventDefault() { mid++; } });
    ok('a middle press over the table starts no autoscroll; a left press is left alone', mid === 1);
}

head('Landing preview: Epic and Legendary (the user, 2026-11-30)');
{
    const K = L.game({ seed: 87 }), S = K.poolS, U = K.host.userPreferences;
    K.host.userXP.achievements.push('snookerMaximum', 'calledIt', 'streak7');
    K.poolNewFrame(1); S.awaitStart = null; S.handoff = 0; S.attached = true;
    K.prPlaceCue(S.world, S.world.table.headX - 60, 0); S.placed = true; S.phase = 'aim'; S.aim = 0.05;
    K.poolRefreshGuide();
    const R = S.cfg.ballR, draw = p => { S.power = p; S.drag = p > 0 ? { kind: 'power', x: 0, y: 0, ax: [0, -1], reach: 140 } : null; S.landAt = -Infinity; return K.poolLanding(); };
    U.poolCue = 'standard';
    ok('a Common cue sees nothing while drawing power', draw(60) === null);
    U.poolCue = 'ember';
    ok('…nor a Rare one', draw(60) === null);
    U.poolCue = 'crown';
    const before = JSON.stringify(S.world.balls), t0 = S.world.t, land = draw(60);
    ok('a Legendary cue sees where the cue ball stops, blurred 6.48 balls wide (well past the ball)', !!land && land.r === 6.48 * R && land.r > R, land);
    ok('…run on a copy: the table itself does not move', JSON.stringify(S.world.balls) === before && S.world.t === t0);
    U.poolCue = 'malachite';
    const epic = draw(60);
    ok('an Epic cue sees it too, blurrier (8.1 balls)', !!epic && epic.r === 8.1 * R && epic.r > land.r);
    S.drag = { kind: 'power' }; S.power = 0;
    const zero = K.poolLanding();
    ok('nothing before power is drawn, or with the drag at 0', draw(0) === null && zero === null);
    // Throttled while the power moves: the last stop holds until the next run (the host's clock is stubbed: pin "just ran").
    const a = draw(40); S.power = 80; S.landAt = 9e15;
    const held = K.poolLanding(); S.landAt = -Infinity;
    const fresh = K.poolLanding();
    ok('while power moves it reruns at most every 90 ms', held === a && fresh !== a && (fresh.x !== a.x || fresh.y !== a.y), [a.x, fresh.x]);
    // The preview is the shot: played at that power, the cue ball stops right there (the blur is all that hides it).
    const want = draw(70);
    K.poolStrikeNow(); K.ppSimulate(S.world, 60);
    const c = K.poolCueBall();
    ok('…and it is exact: the shot played stops the cue ball where it said', Math.abs(c.x - want.x) < 1e-9 && Math.abs(c.y - want.y) < 1e-9, [c.x, want.x, c.y, want.y]);
    // Never on the CPU's turn (it draws power too).
    const K2 = L.game({ seed: 88 }), S2 = K2.poolS;
    K2.host.userXP.achievements.push('snookerMaximum'); K2.host.userPreferences.poolCue = 'crown';
    K2.poolNewFrame(1); S2.awaitStart = null; S2.handoff = 0; S2.phase = 'aim'; S2.frame = Object.assign({}, S2.frame, { turn: 2 });
    S2.power = 60; S2.drag = { kind: 'power' };
    ok('never on the CPU\'s turn', K2.poolCpuTurn() && K2.poolLanding() === null);
    // The collection says which cues have it.
    const html = K.phCuesHTML(Object.assign(K.poolCueModel(), { filter: 'all' }));
    const cards = html.split('class="ph-cue-card').slice(1), has = id => cards.filter(x => x.indexOf('data-cue="' + id + '"') >= 0).some(x => x.indexOf('ph-cue-perk') >= 0);
    ok('the cue cards name it on Epic and Legendary cues only', has('crown') && has('malachite') && has('collector') && !has('standard') && !has('ember'));
}

head('9-Ball (pool-modes.js, pool-game.js)');
{
    const P = L.game({ seed: 41 });
    const rack = P.pnRack(P.ppCreateWorld(), P.ppRandom(5)), obj = rack.balls.filter(b => b.id), t = rack.table;
    const apex = obj.reduce((m, b) => (b.x < m.x ? b : m)), mid = obj.find(b => b.id === 9);
    ok('the rack is a diamond of nine: the 1 at the apex, the 9 in the middle, the cue ball in the kitchen',
       rack.balls.length === 10 && apex.id === 1 && Math.abs(apex.x - t.footX) < 0.01 && Math.abs(mid.y) < 0.01 && Math.abs(mid.x - apex.x - 2 * (2 * 14 + 0.02) * Math.sqrt(3) / 2) < 0.02 &&
       obj.map(b => b.id).sort().join() === '1,2,3,4,5,6,7,8,9' && rack.balls[0].id === 0 && rack.balls[0].x === t.headX);
    ok('a nine-ball frame is its own: game, breaker, no groups called', P.pnNewFrame({ breaker: 2 }).game === 'nine' && P.pnNewFrame({ breaker: 2 }).turn === 2 && !P.pnNewFrame({}).callEvery);
    // A judged shot from a synthetic log: first ball hit, balls railed after, balls potted (the cue ball is 0).
    const shot = (o, first, pots, rails, brk) => {
        const w = P.pnRack(P.ppCreateWorld(), P.ppRandom(7));
        (o.gone || []).forEach(id => { w.balls.find(b => b.id === id).state = 'pocketed'; });
        pots.forEach(id => { w.balls.find(b => b.id === id).state = 'pocketed'; });
        w.log = [{ type: 'strike' }].concat(first >= 0 ? [{ type: 'ball', a: 0, b: first }] : [], (rails || []).map(ball => ({ type: 'cushion', ball, kind: 'cushion' })), pots.map(ball => ({ type: 'pocket', ball, pocket: 0 })));
        const f = Object.assign(P.pnNewFrame({ breaker: 1 }), { isBreak: !!brk });
        return P.pnJudge(f, w);
    };
    let v = shot({}, 1, [3], [], true);
    ok('a legal break: the 1 first and a ball down, the shooter plays on, and it counts', !v.foul && v.continues && v.nextTurn === 1 && v.counted.join() === '3');
    v = shot({}, 1, [], [2, 3, 4, 5], true);
    ok('…or four balls to a rail with none down', !v.foul && !v.continues && v.nextTurn === 2);
    v = shot({}, 1, [], [2, 3], true);
    ok('…but not fewer: an illegal break, ball in hand anywhere', v.foul === 'illegalBreak' && v.ballInHand === 'anywhere' && v.nextTurn === 2);
    v = shot({}, 3, [], [3]);
    ok('hitting anything but the lowest ball first is a foul', v.foul === 'lowest' && v.ballInHand === 'anywhere' && v.nextTurn === 2);
    v = shot({ gone: [1] }, 2, [], [2]);
    ok('…and the lowest moves up as balls go down: the 2 is right once the 1 is gone', !v.foul && v.nextTurn === 2 && P.pnLowest(P.pnRack(P.ppCreateWorld(), P.ppRandom(1))) === 1);
    v = shot({}, 1, [], []);
    ok('no ball down and no rail after contact is a foul', v.foul === 'noRail');
    v = shot({}, -1, [], []);
    ok('no ball hit is a foul', v.foul === 'noContact');
    v = shot({}, 1, [0], []);
    ok('a scratch is a foul, whatever else went down', v.foul === 'scratch' && v.ballInHand === 'anywhere');
    v = shot({ gone: [1, 2, 3, 4, 5, 6, 7] }, 8, [9], []);
    ok('potting the 9 wins, a combination included, and the frame is over', v.frameOver && v.winner === 1 && !v.foul && v.next.over && v.next.winner === 1 && /Potted the 9/.test(P.pnText(v, { 1: 'You', 2: 'CPU' }).sub));
    v = shot({}, 1, [9], [], true);
    ok('…on the break too', v.frameOver && v.winner === 1);
    v = shot({ gone: [1] }, 4, [9], [2]);
    ok('the 9 down on a foul is re-spotted, not a win: ball in hand to the other seat',
       !v.frameOver && v.foul === 'lowest' && v.respot9 && v.nextTurn === 2 && /re-spotted/.test(P.pnText(v, { 1: 'You', 2: 'CPU' }).sub));
    const rw = P.pnRack(P.ppCreateWorld(), P.ppRandom(3)); rw.balls.find(b => b.id === 9).state = 'pocketed';
    P.POOL_GAMES.nine.apply(rw, { respot9: true });
    const nine = rw.balls.find(b => b.id === 9);
    ok('the apply puts the 9 back on the table, on the foot spot or as near behind it as is free (the 1 sits on it)', nine.state !== 'pocketed' && nine.x >= rw.table.footX - 1e-6 &&
       rw.balls.every(b => b === nine || b.state === 'pocketed' || Math.hypot(b.x - nine.x, b.y - nine.y) >= 2 * 14 - 1e-6));

    // The profile in the controller.
    const G = P.POOL_GAMES.nine, need = ['id', 'title', 'icon', 'lb', 'xpType', 'diffPref', 'diffs', 'keys', 'world', 'rack', 'cueHome', 'newFrame', 'status', 'judge', 'apply', 'timeout', 'text',
        'legal', 'canPlace', 'clampPlace', 'placeCue', 'tracksPot', 'ballCount', 'validFrame', 'tourDefaults', 'cpu', 'frameXP', 'fileResult', 'wins'];
    ok('the nine profile has every part the controller asks for, and its own storage keys', need.every(k => G[k] !== undefined) && G.keys.frame === 'nineFrame' && G.keys.byTier === 'nineWinsByTier' && G.xpType === 'nineball' && G.lb === 'nine');
    ok('pool\'s profile is untouched by it', P.POOL_GAMES.pool.keys.frame === 'poolFrame' && P.POOL_GAMES.pool.title === '8-Ball Pool' && P.POOL_GAMES.pool.ballCount() === 16);
    P.poolNewFrame(1);
    P.poolSetVariant('nine');
    const S = P.poolS;
    ok('the cue game → nine: 10 balls, the break from the kitchen, the 30 s clock, its title', S.game === 'nine' && S.world.balls.length === 10 && S.phase === 'bih' && S.frame.ballInHand === 'kitchen' && S.clockTotal === 30 && P.poolRules().title === '9-Ball');
    S.phase = 'aim'; S.frame.isBreak = true;
    ok('the break may only be at the 1; after that only the lowest ball is a legal target', P.poolLegalTarget(1) && !P.poolLegalTarget(5));
    // The HUD: the nine balls on each card, the pill names the ball on, no call, a ball in the tracker goes dark when it drops.
    const g = Object.assign({ layout: 'compact', game: 'nine', title: '9-Ball', status: P.pnStatus(S.frame, S.world), frame: Object.assign({}, S.frame, { isBreak: false }), world: S.world, phase: 'aim', names: { 1: 'You', 2: 'CPU' }, records: { 1: '', 2: '' },
        frames: [0, 0], mode: 'cpu', trophies: 0, camera: '3d', pots: { 1: [], 2: [] }, diffs: [], tip: { x: 0, y: 0 }, sheet: { open: false } });
    const vm = P.phModel(g);
    ok('the HUD: nine dots per card, "On the 1", no "Open table"', vm.cards[0].group.length === 9 && !vm.cards[0].open && vm.pill.text === 'On the 1');
    ok('9-Ball has no call rules in the help or the rules text', P.phRulesText('nine', {}) === 'No calls · Guidelines on' && !/Call a pocket/.test(P.phHelpHTML('nine')) && P.phGameName('nine') === '9-Ball');
    ok('tournaments and online know the game', P.ptGameOf({ game: 'nine' }) === 'nine' && P.ptGameOf({ game: 'x' }) === 'pool' && P.poolNetGame('nine') === 'nine' && P.poolNetGame('quick') === 'pool');
    // Records are its own.
    const st = L.game({ seed: 3 }); st.poolSetVariant('nine'); st.poolMode = 'cpu';
    st.POOL_GAMES.nine.fileResult(1, true, 'hard'); st.POOL_GAMES.nine.fileResult(2, true, 'hard');
    ok('a nine-ball win files by mode and tier under its own keys, and pool\'s records do not move',
       JSON.parse(st.store.nineWinsByTier).hard === 1 && JSON.parse(st.store.nineWinsByMode).cpu === 1 && JSON.parse(st.store.nineRecord).p1Wins === 1 && JSON.parse(st.store.nineRecord).p1Losses === 1 && !st.store.poolRecord && !st.store.poolWinsByTier);
    // Whole frames, the CPU on both seats' worth of play: they end by the 9, and the CPU does not foul the lowest ball away.
    let done = 0, over = 0, lowest = 0;
    for (let seed = 1; seed <= 6; seed++) {
        const Q = L.game({ seed }), Z = Q.poolS;
        Q.poolSetVariant('nine'); Q.poolNewFrame(1);
        let n = 0, seenToast = null;
        while (Z.phase !== 'over' && n++ < 60000) {
            if (Z.handoff) Q.poolOn.ready();
            if (Z.frame.turn === 1) {
                if (Z.phase === 'bih') { const p = Q.paPlace(Z.world, Z.frame, Z.rng); Q.prPlaceCue(Z.world, p[0], p[1]); Z.placed = true; Z.phase = 'aim'; }
                if (Z.phase === 'aim') { const job = Q.paPlan(Z.world, Z.frame, { rng: Z.rng }); job.step(); Z.called = job.shot.call; Z.shot = job.shot; Z.phase = 'strike'; Z.strikeT = 0; }
            }
            Q.poolTick(16);
            if (Z.toast && Z.toast !== seenToast && /lowest/.test(Z.toast.title)) lowest++;
            seenToast = Z.toast;
        }
        done++; if (Z.phase === 'over' && /Potted the 9/.test(Z.result.reason)) over++;
    }
    ok('whole 9-Ball frames, planner against CPU, all end on the 9', over === done, over + '/' + done);
    ok('…and the planner sweeps for a gap when the lowest ball is hidden, so wrong-ball fouls stay rare (a few in six frames)', lowest <= 6, lowest);
}

// A 9-Ball tournament end to end: its own save, its rack, no calls, a 9 down records the frame.
{
    const P = L.game({ seed: 41, name: 'Ayesha' }), S = P.poolS, O = P.poolTourOn;
    P.poolNewFrame(1); P.poolSetVariant('nine');
    P.poolOn.tourGo(); const T = S.tour;
    ['Bilal', 'Hamza', 'Sana'].forEach((n, i) => O.edit('name:' + (i + 1), n));
    O.set('call:every'); O.start();
    ok('a 9-Ball tournament saves under its own key, never under 8-Ball', T.t && T.t.game === 'nine' && JSON.parse(P.store.nineTournament || 'null') && !P.store.poolTournament);
    const m1 = P.ptNext(T.t); O.play(); O.ready();
    ok('its match racks 9-Ball in tour mode, and a call setting never asks for a call', P.poolMode === 'tour' && S.game === 'nine' && S.world.balls.length === 10 && !P.POOL_GAMES.nine.status(S.frame, S.world, S.frame.turn).callRequired);
    const seat = S.frame.turn;
    S.world.balls.forEach(b => { if (b.id && b.id !== 9) b.state = 'pocketed'; });
    S.world.log = [{ type: 'strike' }, { type: 'ball', a: 0, b: 9 }, { type: 'pocket', ball: 9, pocket: 0 }];
    S.world.balls.find(b => b.id === 9).state = 'pocketed';
    S.frame.isBreak = false; S.down = new Set(S.world.balls.filter(b => b.id && b.id !== 9).map(b => b.id)); S.phase = 'moving';
    P.poolSettle();
    const mm = P.ptById(T.t, m1.id), slot = seat === 1 ? (T.t.slots[m1.a].you ? m1.a : m1.b) : (T.t.slots[m1.a].you ? m1.b : m1.a);
    ok('the 9 down wins the frame, and the bracket records it for that seat', mm.frames.length === 1 && [m1.a, m1.b].includes(mm.frames[0]), JSON.stringify(mm.frames) + ' seat ' + seat + ' slot ' + slot);
}

head('Quick Fire (pool-modes.js, pool-game.js)');
{
    const P = L.game({ seed: 52 }), S = P.poolS;
    const f = P.pnQuickFrame();
    ok('a run starts at 2:00, ×1.0, no streak, and the first shot is free', f.qf.left === 120 && f.qf.mult === 1 && f.qf.streak === 0 && f.qf.score === 0 && f.qf.fresh && f.game === 'quick');
    let r = P.pnQuickDrop(f);
    ok('a pot scores 100, adds 10 s and 1 to the streak', r.gain === 100 && f.qf.score === 100 && f.qf.left === 130 && f.qf.streak === 1 && f.qf.pots === 1 && !r.up);
    for (let i = 0; i < 3; i++) P.pnQuickDrop(f);
    r = P.pnQuickDrop(f);
    ok('five in a row add 0.5 to the multiplier and restart the streak', r.up && f.qf.mult === 1.5 && f.qf.streak === 0 && f.qf.score === 500 && f.qf.left === 170 && f.qf.top === 1.5);
    r = P.pnQuickDrop(f);
    ok('the next pot is worth 150', r.gain === 150 && f.qf.score === 650);
    const w = P.POOL_GAMES.quick.rack(P.POOL_GAMES.quick.world(), P.ppRandom(2));
    const judge = (fr, pots, scratch) => {
        const ww = P.ppCloneWorld(w);
        ww.log = [{ type: 'strike' }, { type: 'ball', a: 0, b: 1 }].concat(pots.map(ball => ({ type: 'pocket', ball, pocket: 0 })), scratch ? [{ type: 'pocket', ball: 0, pocket: 1 }] : []);
        return { v: P.pnQuickJudge(fr, ww), w: ww };
    };
    f.qf.fresh = false; f.qf.streak = 3; f.qf.shotPots = 0;
    let j = judge(f, [], false);
    ok('a shot that pots nothing takes 0.5 off the multiplier and the streak with it', f.qf.mult === 1 && f.qf.streak === 0 && j.v.qBroke === 3 && !j.v.pot && !j.v.foul && j.v.nextTurn === 1);
    j = judge(f, [], false);
    ok('…never below ×1.0', f.qf.mult === 1);
    f.qf.mult = 2; f.qf.left = 100; f.qf.shotPots = 1;
    j = judge(f, [], true);
    ok('a scratch takes 30 s and gives ball in hand anywhere; with a ball down it is not a miss', f.qf.left === 70 && j.v.foul === 'scratch' && j.v.ballInHand === 'anywhere' && f.qf.mult === 2 && !j.v.pot);
    f.qf.fresh = true; f.qf.mult = 2;
    j = judge(f, [], false);
    ok('the first shot of a rack costs nothing, a miss included', f.qf.mult === 2 && !f.qf.fresh);
    const clear = P.ppCloneWorld(w); clear.balls.forEach(b => { if (b.id) b.state = 'pocketed'; }); clear.log = [{ type: 'strike' }, { type: 'ball', a: 0, b: 1 }];
    f.qf.shotPots = 1;
    const vc = P.pnQuickJudge(f, clear); P.POOL_GAMES.quick.apply(clear, vc);
    const cx = clear.balls[0].x, cy = clear.balls[0].y;
    ok('a cleared table racks again, the cue ball stays where it was, no ball in hand, and the next shot is free', vc.rerack && !vc.ballInHand && clear.balls.length === 16 && clear.balls.every(b => b.state !== 'pocketed') && clear.balls[0].x === cx && clear.balls[0].y === cy && f.qf.fresh);
    const under = P.ppCloneWorld(w); under.balls.forEach(b => { if (b.id) b.state = 'pocketed'; }); under.balls[0].x = under.table.footX; under.balls[0].y = 0;
    P.POOL_GAMES.quick.apply(under, vc);
    ok('a rack landing on the cue ball sends it to the middle of the kitchen', Math.abs(under.balls[0].x - (under.table.headX - under.table.halfLength) / 2) < 1e-9 && under.balls[0].y === 0 && under.balls.every(b => !b.id || Math.hypot(b.x - under.balls[0].x, b.y) > 1));
    ok('the profile is solo with no CPU turn, no shot clock and its own storage', P.POOL_GAMES.quick.solo && P.POOL_GAMES.quick.clock === 0 && P.POOL_GAMES.quick.keys.frame === 'quickFrame' && P.POOL_GAMES.quick.xpType === 'quickfire' && !P.POOL_GAMES.pool.solo);

    // In the controller: a run on the clock.
    P.poolNewFrame(1); P.poolSetVariant('quick');
    ok('the cue game → quick: pool\'s 16 balls, ball in hand, one seat, the shot clock off', S.game === 'quick' && S.world.balls.length === 16 && S.phase === 'bih' && S.clockTotal === 0 && P.poolMode === 'cpu' && S.frame.qf.left === 120);
    S.awaitStart = 'play';
    for (let i = 0; i < 100; i++) P.poolTick(100);
    ok('the clock waits for PLAY', S.frame.qf.left === 120);
    S.awaitStart = null; S.sheet.open = true;
    for (let i = 0; i < 50; i++) P.poolTick(100);
    ok('…and for the Game mode sheet', S.frame.qf.left === 120);
    S.sheet.open = false;
    for (let i = 0; i < 100; i++) P.poolTick(100);
    ok('it runs on from there, through ball in hand too', Math.abs(S.frame.qf.left - 110) < 1e-6, S.frame.qf.left);
    // Five balls down in a flight: the multiplier rises; the Eye ring is not its display.
    const peeks0 = S.peeks[1], fx0 = S.peekFx ? S.peekFx.id : 0;
    S.frame.qf.score = 0; S.frame.qf.streak = 0; S.frame.qf.mult = 1; S.frame.qf.left = 110;
    for (let i = 0; i < 5; i++) P.poolQuickPot();
    ok('five pots lift ×1.5 without touching the Eye ring or the peeks', S.frame.qf.mult === 1.5 && (S.peekFx ? S.peekFx.id : 0) === fx0 && S.peeks[1] === peeks0 && S.frame.qf.score === 500);
    // The Eye ring keeps its own run: five potting shots earn a peek, as in every game.
    S.peeks[1] = 0; S.peekRun[1] = 0;
    const potShot = () => P.poolAfterTurn({ shooter: 1, foul: null, frameOver: false, winner: 0, nextTurn: 1, ballInHand: null, counted: [], pot: true, next: Object.assign({}, S.frame) });
    for (let i = 0; i < 4; i++) potShot();
    ok('…its run counts potting shots', S.peekRun[1] === 4 && S.peeks[1] === 0);
    potShot();
    ok('…and the fifth earns the peek, with the ring flash', S.peekRun[1] === 0 && S.peeks[1] === 1 && S.peekFx && S.peekFx.kind === 'grant' && S.peekFx.plus);
    P.poolAfterTurn({ shooter: 1, foul: null, frameOver: false, winner: 0, nextTurn: 1, ballInHand: null, counted: [], pot: false, qBroke: 3, next: Object.assign({}, S.frame) });
    ok('a miss breaks the multiplier streak without dimming an empty Eye ring', !(S.peekFx.kind === 'break' && S.peekFx.from === 3));
    const eyeRun = P.phModel(Object.assign({}, { layout: 'compact', game: 'quick', title: 'Quick Fire', status: P.POOL_GAMES.quick.status(), frame: S.frame, world: S.world, phase: 'aim', names: { 1: 'You', 2: 'CPU' }, records: { 1: '', 2: '' },
        frames: [0, 0], mode: 'cpu', trophies: 900, camera: '3d', pots: { 1: [], 2: [] }, diffs: [], tip: { x: 0, y: 0 }, sheet: { open: false }, eye: { run: S.frame.qf.streak } }));
    ok('the HUD: your score and ×1.5 on your card, the TIME card with the clock, the centre cell reads the multiplier',
       eyeRun.cards[0].score === '500' && eyeRun.cards[1].name === 'TIME' && eyeRun.cards[1].score === '2:40' && eyeRun.frames === '×1.5' && eyeRun.framesLabel === 'MULT' && eyeRun.cards[0].tag === 'RUN 0/5' && eyeRun.cards[0].rec === 'Best 900');
    const fq = P.pnQuickFrame(); P.pnQuickDrop(fq, 3); P.pnQuickDrop(fq, 12);
    const spots = P.phModel({ layout: 'compact', game: 'quick', title: 'Quick Fire', status: P.POOL_GAMES.quick.status(), frame: fq, world: S.world, phase: 'aim', names: { 1: 'You', 2: 'CPU' }, records: { 1: '', 2: '' },
        frames: [0, 0], mode: 'cpu', trophies: 0, camera: '3d', pots: { 1: [], 2: [] }, diffs: [], tip: { x: 0, y: 0 }, sheet: { open: false }, eye: {} }).pill.spots;
    ok('the pill shows the streak as five spots, the balls of the run in them', spots && spots.join() === '3,12,-1,-1,-1', spots);
    // To the end: the run stops at zero once the shot in flight is judged, once, and pays by the score.
    S.frame.qf.left = 4; S.frame.qf.score = 1250; S.frame.qf.pots = 9; S.frame.qf.top = 2;
    let n = 0;
    while (S.phase !== 'over' && n++ < 400) P.poolTick(100);
    ok('at zero the run is over: Time!, the stats, a new best saved', S.phase === 'over' && S.result.title === 'Time!' && S.result.stats.map(x => x.label).join() === 'SCORE,BEST,POTS,TOP MULTIPLIER' &&
       S.result.stats[0].value === 1250 && /New best/.test(S.result.reason) && P.store.poolQuickBest === '1250');
    ok('…paid once, 1 XP per 100 points, no CPU record and no wins counted', P.log.xp.length === 1 && P.log.xp[0].type === 'quickfire' && P.log.xp[0].perf.xp === 13 && !P.store.quickCpuRecord);
    ok('…and a new best is flagged as a high score, so the leaderboard syncs', P.log.xp[0].perf.isHighScore === true);
    const after = P.log.xp.length;
    for (let i = 0; i < 20; i++) P.poolTick(100);
    ok('a finished run cannot pay again', P.log.xp.length === after);
    // A shot in flight at zero is judged first.
    const Q = L.game({ seed: 8 }), Z = Q.poolS;
    Q.poolNewFrame(1); Q.poolSetVariant('quick'); Z.awaitStart = null; Z.placed = true; Z.phase = 'aim'; Q.poolAimAtNearest();
    Z.frame.qf.left = 0.05; Z.shot = { angle: Z.aim, speed: 900, tipX: 0, tipY: 0, call: -1 }; Z.phase = 'strike'; Z.strikeT = 0;
    let m = 0, sawMoving = false;
    while (Z.phase !== 'over' && m++ < 4000) { Q.poolTick(16); if (Z.phase === 'moving') sawMoving = true; }
    ok('a shot in flight at zero plays out and is judged before the run ends', sawMoving && Z.phase === 'over' && Z.frame.qf.left <= 0.05 + 10 * Z.frame.qf.pots);
    // The sheet and header: the game row switches, and the header's switch returns to the last ball game.
    const H = L.game({ seed: 9 }), HS = H.poolS;
    H.poolNewFrame(1);
    H.poolOn.sheetGame('nine');
    ok('the sheet\'s game row picks 9-Ball and stays open for its mode and difficulty', HS.game === 'nine' && HS.sheet.open && H.host.userPreferences.poolVariant === 'nine');
    H.poolToggleVariant();
    ok('the header\'s switch goes to snooker…', HS.game === 'snooker');
    H.poolToggleVariant();
    ok('…and back to the 🎱 game it left (9-Ball)', HS.game === 'nine' && H.host.userPreferences.poolVariant === 'nine');
    H.poolOn.sheetGame('quick');
    ok('Quick Fire from the sheet forces the solo mode', HS.game === 'quick' && H.poolMode === 'cpu');
    H.poolOn.sheetGame('pool');
    ok('…and 8-Ball comes back with its own frame', HS.game === 'pool' && HS.world.balls.length === 16 && HS.frame.game === undefined);
    // Switching away mid-shot: the fast-forward still scores what drops.
    H.poolOn.sheetGame('quick'); HS.awaitStart = null;
    Object.assign(HS.frame.qf, { score: 0, pots: 0, mult: 1, streak: 0, run: [], fresh: false });
    const qb = HS.world.balls[5]; qb.state = 'pocketed';
    HS.world.log = [{ type: 'strike' }, { type: 'ball', a: 0, b: qb.id }, { type: 'pocket', ball: qb.id, pocket: 0 }];
    HS.down = new Set(); HS.phase = 'moving';
    H.poolSetVariant('pool'); H.poolSetVariant('quick');
    ok('a ball that drops while the game is switched mid-shot still scores, and the shot is no miss', HS.frame.qf.score === 100 && HS.frame.qf.pots === 1 && HS.frame.qf.mult === 1, JSON.stringify(HS.frame.qf));
    H.poolOn.sheetGame('nine'); H.host.userPreferences.poolMatchCall = true;
    ok('9-Ball never calls, whatever the 8-Ball call switch says', H.poolPrefRules().call === false);
    H.poolOn.sheetGame('pool');
    ok('…while 8-Ball keeps it', H.poolPrefRules().call === true);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
