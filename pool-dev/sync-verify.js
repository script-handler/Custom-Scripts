// The sync bot (github-actions-bot/.github/workflows/sync.yml), run headless.
//
//   node pool-dev/sync-verify.js
//
// The bot's logic is an inline actions/github-script block. This lifts that block
// out of the YAML verbatim and runs it as the action would (an async function of
// core, fetch and process), against an in-memory gist, so what is tested is what
// ships. It covers the gameModeBests merge Pool v2's tier boards need (Phase 8):
// shape validation, the monotonic per-key merge, and the tier-win growth bound,
// plus the gates that were already there (build token, XP budget, counters), and
// snooker's (S6): its tier and mode bounds, and the high break's 155 cap and session rule;
// Game Mode's access keys: one use each, rotating, surviving every other write; recovery codes
// retired (dropped from the board on any write); and
// login (name + password, checked against a private store): enrol, log in, rest, change, reset;
// and Plus in the cloud: no licensed browser's secret, no leaderboard, password or recovery;
// and tamper bans: a browser that opened Game Mode with an edited script bans only itself;
// and the admin page's events: replies by rid, browser bans and restores, revokes that hold,
// and account bans through blocked.json;
// and the server list (server-announce): the host key, private addresses only, off on a stop.
//
// The bot lives in its own repository, checked out beside this one; without it
// the suite says so and passes, as there is nothing to test.
const fs = require('fs'), path = require('path');

const YML = path.join(__dirname, '..', 'github-actions-bot', '.github', 'workflows', 'sync.yml');
let pass = 0, fail = 0;
const ok = (name, cond, detail) => {
    if (cond) { pass++; console.log('  ✓ ' + name); }
    else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); }
};
const head = t => console.log('\n── ' + t + ' ' + '─'.repeat(Math.max(0, 50 - t.length)));

if (!fs.existsSync(YML)) {
    console.log('  · github-actions-bot/ is not checked out beside this repo; nothing to test');
    console.log('\n0 passed, 0 failed');
    process.exit(0);
}

// ── The script, lifted from the YAML ──────────────────────────────────
const lines = fs.readFileSync(YML, 'utf8').replace(/\r\n/g, '\n').split('\n');
const at = lines.findIndex(l => /^\s+script: \|\s*$/.test(l));
const indent = lines[at + 1].match(/^ */)[0].length;
const body = [];
for (let i = at + 1; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim() && l.match(/^ */)[0].length < indent) break;
    body.push(l.slice(indent));
}
const SCRIPT = body.join('\n');
// The release label the workflow stamps (its env block), and the userscript's own.
const LABEL = ((lines.find(l => /^\s+BUILD_LABEL_CURRENT:/.test(l)) || '').split(':')[1] || '').trim();
const HOST_LABEL = (fs.readFileSync(path.join(__dirname, '..', 'AttendanceTimeCheckerPlus.js'), 'utf8').match(/const BUILD_LABEL = '(v\d+)'/) || [])[1];
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const UNLOCK = 'test-unlock-secret-0123456789abcdef';
const { keyFor } = require('../tools/games-key');
// By default every dispatch comes from a licensed (Plus) browser: its secret rides along as plus
// and its tag is listed in the gist. opts.noPlus sends none. That browser owns c1 (owners.json)
// unless opts.files brings its own owners.json or opts.owned is false.
const PLUS = 'f'.repeat(64), PLUS_TAG = require('crypto').createHash('sha256').update(PLUS).digest('hex').slice(0, 32);
const FILE = 'attendance_widget_registry.json';

// One dispatch against a gist holding `players`. Returns what was written and what was logged.
// What readers see (the widget, the pool server): the board, with the account files over the
// older fields. The bot's own accountsView must agree with this.
function viewOf(files) {
    const parse = (raw, fb) => { try { return JSON.parse(raw); } catch { return fb; } };
    const reg = parse(files[FILE], { players: [] }), legacy = reg.gamesUnlock || {};
    const tags = Object.assign({}, legacy.tags || {}), grants = Object.assign({}, legacy.grants || {}), accts = {}, banned = {};
    let n = Number.isInteger(legacy.n) ? legacy.n : 0;
    for (const [name, raw] of Object.entries(files)) {
        let m;
        if ((m = /^plus-([0-9a-f]{32})\.json$/.exec(name))) { const d = parse(raw, null); if (!d || d.revoked) { if (d && d.banned) banned[m[1]] = d; delete tags[m[1]]; delete grants[m[1]]; } else { tags[m[1]] = d; if (d.grant) grants[m[1]] = d.grant; } }
        else if (name === 'keys.json') { const d = parse(raw, {}); if (Number.isInteger(d.n) && d.n > n) n = d.n; }
        else if (/^acct-.+\.json$/.test(name)) { const d = parse(raw, null); if (d && d.clientId) accts[d.clientId] = d; }
    }
    const players = (reg.players || []).map(p => { const x = accts[p.clientId]; return x ? Object.assign({}, p, { login: !!x.login }, x.loginAt ? { loginAt: x.loginAt } : {}, x.name ? { displayName: x.name } : {}) : p; });
    return Object.assign({}, reg, { players, gamesUnlock: { n, tags, grants, banned } });
}
// The private store as one object again: { logins: { lowercase name: entry } } (reset names gone).
function loginsOf(files) {
    const parse = (raw, fb) => { try { return JSON.parse(raw); } catch { return fb; } };
    const out = { logins: Object.assign({}, (parse(files['logins.json'], {}) || {}).logins || {}) };
    for (const [name, raw] of Object.entries(files)) {
        if (!/^l-[0-9a-f]{24}\.json$/.test(name)) continue;
        const d = parse(raw, null);
        if (!d) continue;
        const key = d.name ? String(d.name).trim().replace(/\s+/g, ' ').toLowerCase() : null;
        if (d.reset) { for (const k of Object.keys(out.logins)) if (require('crypto').createHash('sha256').update(k).digest('hex').slice(0, 24) === name.slice(2, 26)) delete out.logins[k]; }
        else if (key) out.logins[key] = d;
    }
    return out;
}

// One dispatch against a gist holding `players` (and opts.gist's extra fields, opts.files beside
// it), and the private login store (opts.logins: the older one-file shape; opts.loginFiles).
// Returns what was written and logged: written is the merged view, if anything public was written.
async function dispatch(payload, players, opts) {
    const o = opts || {};
    if (!o.noPlus && payload && payload.plus === undefined) payload = Object.assign({}, payload, { plus: PLUS });
    const log = { warnings: [], notices: [], infos: [], failed: null, written: null, patches: [] };
    const core = {
        warning: m => log.warnings.push(String(m)), notice: m => log.notices.push(String(m)),
        info: m => log.infos.push(String(m)), setFailed: m => { log.failed = String(m); },
        setSecret: m => { log.secrets = (log.secrets || []).concat(String(m)); },
    };
    const gist = Object.assign({ lastUpdated: 'x', players: JSON.parse(JSON.stringify(players || [])) }, o.gist ? JSON.parse(JSON.stringify(o.gist)) : {});
    if (!o.noPlus) { gist.gamesUnlock = gist.gamesUnlock || { n: 0, tags: {} }; gist.gamesUnlock.tags = Object.assign({ [PLUS_TAG]: { at: 'x', n: 0 } }, gist.gamesUnlock.tags || {}); }
    const owned = o.noPlus || o.owned === false ? {} : { 'owners.json': JSON.stringify({ [PLUS_TAG]: { clientId: 'c1', at: 'x' } }) };
    const pub = Object.assign({ [FILE]: JSON.stringify(gist) }, owned, o.files || {});
    const priv = Object.assign({ 'logins.json': JSON.stringify(o.logins || { logins: {} }) }, o.loginFiles || {});
    let wrotePub = false, wrotePriv = false;
    const fetch = async (url, init) => {
        const store = /logins-gist/.test(url) ? priv : pub;
        if (/^raw:\/\//.test(url)) return { ok: true, text: async () => pub[url.slice(6)] };
        if (!init || !init.method || init.method === 'GET') {
            const files = {};
            for (const [name, content] of Object.entries(store)) files[name] = store === pub && o.cut === name ? { content: content.slice(0, 40), truncated: true, raw_url: 'raw://' + name } : { content };
            return { ok: true, json: async () => ({ files, truncated: store === pub && !!o.truncated }) };
        }
        const body = JSON.parse(init.body);
        for (const [name, file] of Object.entries(body.files)) { if (file === null) delete store[name]; else store[name] = file.content; }
        if (store === priv) wrotePriv = true;
        else { log.patches.push(Object.keys(body.files)); if (Object.keys(body.files).some(n => !/^status-/.test(n))) wrotePub = true; }
        return { ok: true, text: async () => '' };
    };
    const env = Object.assign({
        GIST_PAT: 'pat', ADMIN_KEY: 'admin', BUILD_TOKEN_CURRENT: 'tok-now', BUILD_TOKEN_PREVIOUS: 'tok-old', BUILD_LABEL_CURRENT: LABEL,
        GIST_ID: 'gist', GIST_FILE: FILE, EVENT_TYPE: o.event || 'registry-update', PAYLOAD: o.context ? '' : JSON.stringify(payload), UNLOCK_SECRET: UNLOCK, LOGIN_GIST_ID: 'logins-gist',
    }, o.env);
    // github-script hands the script require() as well.
    // o.context: the payload as the real action reads it (context.payload.client_payload).
    let thrown = null;
    try { await new AsyncFunction('core', 'fetch', 'process', 'require', 'context', SCRIPT)(core, fetch, { env }, require, o.context ? { payload: { client_payload: payload } } : undefined); }
    catch (e) { thrown = e; }
    if (wrotePub) log.written = viewOf(pub);
    if (wrotePriv) log.logins = loginsOf(priv);
    log.files = pub;
    log.status = tag => { try { return JSON.parse(pub['status-' + tag + '.json']); } catch { return null; } };
    log.player = id => log.written && log.written.players.find(p => p.clientId === id);
    if (thrown) { log.thrown = thrown; if (!o.catch) throw thrown; }
    return log;
}
const DAY = 86400000;
// A stored record synced an hour ago, and the same player's next sync: `games` more sessions.
function stored(gmb, extra) {
    return Object.assign({ clientId: 'c1', displayName: 'Ayesha', totalXP: 5000, gameSessions: 100, totalWorkDays: 20, longestStreak: 5,
        achievements: [], serverSync: new Date(Date.now() - DAY / 24).toISOString() }, gmb === undefined ? {} : { gameModeBests: gmb }, extra);
}
function next(gmb, games, extra) {
    return Object.assign({ clientId: 'c1', displayName: 'Ayesha', totalXP: 5000 + 80 * (games || 0), gameSessions: 100 + (games || 0), totalWorkDays: 20, longestStreak: 5,
        achievements: [] }, gmb === undefined ? {} : { gameModeBests: gmb }, extra);
}
const send = (player, players, opts) => dispatch({ player, build_token: 'tok-now' }, players, opts);

(async () => {
    head('The script');
    ok('the inline github-script block is lifted out of sync.yml', SCRIPT.length > 2000 && /mergeSinglePlayer/.test(SCRIPT), SCRIPT.length + ' chars');
    ok('it declares the gameModeBests merge', /function mergeModeBests\(/.test(SCRIPT) && /function cleanModeBests\(/.test(SCRIPT));

    head('Gates that were already there');
    let r = await dispatch({ player: next({}, 0), build_token: 'wrong' }, [stored({})]);
    ok('an unknown build token writes nothing', r.written === null && r.warnings.some(w => /Build token mismatch/.test(w)));
    r = await dispatch({ player: next({}, 1), build_token: 'tok-old' }, [stored({})]);
    ok('the previous token is still accepted (the grace window)', !!r.player('c1'));
    r = await send(next({}, 0, { totalXP: 900000 }), [stored({})]);
    ok('an XP gain past the budget flags the player', r.player('c1').flagged === true && /xp_budget/.test(r.player('c1').flagReason));
    r = await send(next({}, 0, { gameSessions: 50, totalWorkDays: 3 }), [stored({})]);
    ok('monotonic counters cannot go back', r.player('c1').gameSessions === 100 && r.player('c1').totalWorkDays === 20);
    ok('the build label is stamped', r.written.latestBuild === LABEL);
    ok('the workflow stamps the label the userscript carries (' + HOST_LABEL + '), set in the file, not a secret', /^v\d+$/.test(LABEL) && LABEL === HOST_LABEL, LABEL + ' vs ' + HOST_LABEL);

    head('gameModeBests: shape');
    r = await send(next({ 'pool:hard': 3, 'POOL:hard': 9, 'pool:': 1, 'pool:hard:x': 1, 'snake:walled': -4, 'aim:x': 1.5, 'pool:pro': '7', 'tetris:x': null, 'reflex:screen': 187.25 }, 3), [stored({})]);
    const g1 = r.player('c1').gameModeBests;
    ok('game:mode keys with whole, non-negative numbers are kept', g1['pool:hard'] === 3);
    ok('malformed keys are dropped', !('POOL:hard' in g1) && !('pool:' in g1) && !('pool:hard:x' in g1), Object.keys(g1));
    ok('negative, fractional, string and null values are dropped', !('snake:walled' in g1) && !('aim:x' in g1) && !('pool:pro' in g1) && !('tetris:x' in g1));
    ok('RefleX milliseconds may be fractional', g1['reflex:screen'] === 187.25);
    r = await send(next(['pool:hard'], 1), [stored({ 'pool:hard': 2 })]);
    ok('an array in place of the object stores nothing new and keeps what was there', r.player('c1').gameModeBests['pool:hard'] === 2 && Object.keys(r.player('c1').gameModeBests).length === 1);

    head('gameModeBests: merged per key, never replaced');
    const before = { 'pool:cpu': 40, 'pool:pvp': 3, 'pool:hard': 5, 'ludo:easy': 2, 'snake:walled': 97, 'reflex:screen': 198 };
    r = await send(next({ 'pool:cpu': 41, 'pool:pvp': 3, 'snake:walled': 90, 'reflex:screen': 240 }, 1), [stored(before)]);
    const g2 = r.player('c1').gameModeBests;
    ok('a key the client leaves out is kept (an outdated tab cannot erase Pool\'s tiers)', g2['pool:hard'] === 5 && g2['ludo:easy'] === 2, g2);
    ok('counts and scores keep the larger value', g2['pool:cpu'] === 41 && g2['snake:walled'] === 97);
    ok('RefleX keeps the smaller (better) time', g2['reflex:screen'] === 198);
    r = await send(next({ 'reflex:screen': 181 }, 1), [stored(before)]);
    ok('…and takes a better one', r.player('c1').gameModeBests['reflex:screen'] === 181);
    r = await send(next({ 'reflex:target': 0 }, 1), [stored({ 'reflex:target': 250 })]);
    ok('a RefleX 0 (never scored) does not replace a real time', r.player('c1').gameModeBests['reflex:target'] === 250);
    // The shooting range's boards (aim-dev): its times low first by their reflex: prefix, the line's points high first. AimLab's old keys stay as they are.
    r = await send(next({ 'reflex:rangeAlley': 14320, 'reflex:rangeDepot': 41000, 'aim:rangeLine': 2140 }, 1), [stored({ 'reflex:rangeAlley': 15100, 'reflex:rangeDepot': 39800, 'aim:rangeLine': 2600, 'aim:chaos': 510 })]);
    const gr = r.player('c1').gameModeBests;
    ok('the range keeps the lower time and the higher points, and AimLab\'s scores are not lost', gr['reflex:rangeAlley'] === 14320 && gr['reflex:rangeDepot'] === 39800 && gr['aim:rangeLine'] === 2600 && gr['aim:chaos'] === 510, gr);
    r = await send(next({ 'aim:sprintFps': 9800, 'aim:levels': 41000, 'aim:levelsStage': 9, 'aim:endless': 12000, 'reflex:targetFps': 310 }, 1), [stored({ 'aim:sprintFps': 10400, 'aim:levelsStage': 7, 'reflex:targetFps': 290 })]);
    const ga = r.player('c1').gameModeBests;
    ok('AimLab keys are kept: aim:* keeps the higher, reflex:targetFps the lower', ga['aim:sprintFps'] === 10400 && ga['aim:levels'] === 41000 && ga['aim:levelsStage'] === 9 && ga['aim:endless'] === 12000 && ga['reflex:targetFps'] === 290, ga);
    r = await send(next(undefined, 1), [stored(before)]);
    ok('a client that sends no gameModeBests keeps the stored ones', JSON.stringify(r.player('c1').gameModeBests) === JSON.stringify(before));
    r = await send(next(undefined, 1), [stored(undefined)]);
    ok('with neither side carrying them the field stays absent (gameBests keeps the boards)', !('gameModeBests' in r.player('c1')));
    r = await send(next({ 'pool:hard': 2 }, 0), []);
    ok('a new player is stored as sent', r.player('c1').gameModeBests['pool:hard'] === 2);

    head('gameModeBests: tier wins grow by games played');
    r = await send(next({ 'pool:easy': 1, 'pool:hard': 7 }, 3), [stored({ 'pool:hard': 5 })]);
    ok('three games, three tier wins: accepted', r.player('c1').gameModeBests['pool:hard'] === 7 && r.player('c1').gameModeBests['pool:easy'] === 1 && !r.warnings.some(w => /clamp/.test(w)));
    r = await send(next({ 'pool:easy': 2, 'pool:hard': 7 }, 3), [stored({ 'pool:hard': 5 })]);
    const g3 = r.player('c1').gameModeBests;
    ok('four tier wins in three games: the pool tiers go back to what was stored', g3['pool:hard'] === 5 && !('pool:easy' in g3), g3);
    ok('…with a warning, and the player is not flagged', r.warnings.some(w => /gameModeBests clamp for Ayesha: pool tier wins \+4 vs 3 games/.test(w)) && !r.player('c1').flagged);
    r = await send(next({ 'pool:pro': 50, 'ludo:hard': 1 }, 1), [stored({ 'pool:pro': 0, 'ludo:hard': 0 })]);
    ok('each game is bounded on its own: Ludo\'s one win stands while Pool\'s fifty go', r.player('c1').gameModeBests['ludo:hard'] === 1 && r.player('c1').gameModeBests['pool:pro'] === 0);
    r = await send(next({ 'ludo:online': 4 }, 2), [stored({ 'ludo:online': 1 })]);
    ok('Ludo\'s online wins too: +3 in 2 games goes back to what was stored', r.player('c1').gameModeBests['ludo:online'] === 1);
    r = await send(next({ 'ludo:online': 3 }, 2), [stored({ 'ludo:online': 1 })]);
    ok('…+2 in 2 games stands', r.player('c1').gameModeBests['ludo:online'] === 3);
    r = await send(next({ 'pool:pro': 9 }, 0, { gameSessions: 90 }), [stored({ 'pool:pro': 2 })]);
    ok('a rewound session count buys no wins', r.player('c1').gameModeBests['pool:pro'] === 2);
    r = await send(next({ 'pool:cpu': 400, 'pool:hard': 12 }, 0), [stored(undefined)]);
    ok('a record adopting gameModeBests for the first time is not bounded (nothing to grow from)', r.player('c1').gameModeBests['pool:hard'] === 12 && r.player('c1').gameModeBests['pool:cpu'] === 400);
    r = await send(next({ 'pool:cpu': 400 }, 0), [stored({ 'pool:cpu': 10 })]);
    ok('the all-time and hot-seat counters are not tier keys, so the bound leaves them to the max merge', r.player('c1').gameModeBests['pool:cpu'] === 400);

head('9-Ball and Quick Fire: tier bounds, the 500,000 cap, the session rule');
    r = await send(next({ 'nine:easy': 3, 'nine:pro': 2 }, 2), [stored({ 'nine:easy': 1 })]);
    ok('9-Ball\'s tier wins are bounded by games played: +4 in 2 games goes back to what was stored', r.player('c1').gameModeBests['nine:easy'] === 1 && !('nine:pro' in r.player('c1').gameModeBests) && !r.player('c1').flagged);
    r = await send(next({ 'nine:cpu': 6, 'nine:pvp': 4 }, 3), [stored({ 'nine:cpu': 2, 'nine:pvp': 1 })]);
    ok('…and its all-time and hot-seat wins together (+7 in 3 games)', r.player('c1').gameModeBests['nine:cpu'] === 2 && r.player('c1').gameModeBests['nine:pvp'] === 1);
    r = await send(next({ 'nine:hard': 3 }, 3), [stored({ 'nine:hard': 1 })]);
    ok('three games, +2 tier wins: accepted', r.player('c1').gameModeBests['nine:hard'] === 3);
    r = await send(next({ 'quick:best': 12400 }, 1), [stored({ 'quick:best': 9000 })]);
    ok('a Quick Fire best after a game: kept', r.player('c1').gameModeBests['quick:best'] === 12400);
    r = await send(next({ 'quick:best': 500001 }, 1), [stored({ 'quick:best': 9000 })]);
    ok('…past 500,000 it is dropped, the stored best stays', r.player('c1').gameModeBests['quick:best'] === 9000);
    r = await send(next({ 'quick:best': 20000 }, 0), [stored({ 'quick:best': 9000 })]);
    ok('…and it only rises in a sync that played a game', r.player('c1').gameModeBests['quick:best'] === 9000);

    head('Snooker (S6): its bounds, the 155 cap, the session rule');
    r = await send(next({ 'snooker:pro': 1, 'snooker:hard': 2, 'snooker:cpu': 3 }, 3), [stored({ 'pool:hard': 5 })]);
    ok('three games, three snooker tier wins (and the all-time count with them): accepted',
       r.player('c1').gameModeBests['snooker:pro'] === 1 && r.player('c1').gameModeBests['snooker:cpu'] === 3 && !r.warnings.some(w => /clamp/.test(w)));
    r = await send(next({ 'snooker:easy': 3, 'snooker:pro': 2 }, 4), [stored({ 'snooker:easy': 1 })]);
    ok('snooker\'s tier wins are bounded by games played: +3 in 4 games stands', r.player('c1').gameModeBests['snooker:pro'] === 2);
    r = await send(next({ 'snooker:easy': 3, 'snooker:pro': 2 }, 2), [stored({ 'snooker:easy': 1 })]);
    ok('…+3 in 2 games goes back to what was stored', r.player('c1').gameModeBests['snooker:easy'] === 1 && !('snooker:pro' in r.player('c1').gameModeBests) && !r.player('c1').flagged);
    r = await send(next({ 'snooker:cpu': 6, 'snooker:pvp': 4 }, 3), [stored({ 'snooker:cpu': 2, 'snooker:pvp': 1 })]);
    ok('…and so are its all-time and hot-seat wins, together (+7 in 3 games)', r.player('c1').gameModeBests['snooker:cpu'] === 2 && r.player('c1').gameModeBests['snooker:pvp'] === 1);
    r = await send(next({ 'pool:cpu': 400 }, 0), [stored({ 'pool:cpu': 10 })]);
    ok('pool\'s all-time count is still left to the max merge (its older wins)', r.player('c1').gameModeBests['pool:cpu'] === 400);
    r = await send(next({ 'snooker:highBreak': 147 }, 1), [stored({ 'snooker:highBreak': 64 })]);
    ok('a high break of 147 after a game: kept', r.player('c1').gameModeBests['snooker:highBreak'] === 147);
    r = await send(next({ 'snooker:highBreak': 155 }, 1), [stored({})]);
    ok('155 (a free ball on 15 reds) is the most there is: kept', r.player('c1').gameModeBests['snooker:highBreak'] === 155);
    r = await send(next({ 'snooker:highBreak': 156 }, 1), [stored({ 'snooker:highBreak': 64 })]);
    ok('156 is dropped, and the stored 64 stays', r.player('c1').gameModeBests['snooker:highBreak'] === 64);
    r = await send(next({ 'snooker:highBreak': 900 }, 0), []);
    ok('…a new player cannot bring one in either', !('snooker:highBreak' in (r.player('c1').gameModeBests || {})));
    r = await send(next({ 'snooker:highBreak': 120 }, 0), [stored({ 'snooker:highBreak': 64 })]);
    ok('with no game played the high break cannot rise', r.player('c1').gameModeBests['snooker:highBreak'] === 64 && r.warnings.some(w => /snooker:highBreak rose with no game played/.test(w)) && !r.player('c1').flagged);
    r = await send(next({ 'snooker:highBreak': 120 }, 0), [stored({ 'pool:hard': 5 })]);
    ok('…nor appear, on a record that already has gameModeBests', !('snooker:highBreak' in r.player('c1').gameModeBests));
    r = await send(next({ 'snooker:highBreak': 30 }, 0), [stored({ 'snooker:highBreak': 64 })]);
    ok('a lower one (an old tab) keeps the stored best', r.player('c1').gameModeBests['snooker:highBreak'] === 64);

    head('Game Mode access keys');
    const TAG = 'a'.repeat(32), TAG2 = 'b'.repeat(32);
    const unlock = (tag, key, gist, extra) => dispatch(Object.assign({ tag, key, build_token: 'tok-now' }, extra), [stored({})], { event: 'games-unlock', gist });
    const k0 = keyFor(UNLOCK, 0), k1 = keyFor(UNLOCK, 1);
    ok('keys are 16 Crockford base32 characters, and differ by n', /^[0-9A-HJKMNP-TV-Z]{16}$/.test(k0) && k0 !== k1);
    r = await unlock(TAG, k0.match(/.{4}/g).join('-').toLowerCase());
    ok('key #0 (dashed, any case) unlocks the tag and moves the counter to #1',
        r.written && r.written.gamesUnlock.n === 1 && !!r.written.gamesUnlock.tags[TAG] && r.written.gamesUnlock.tags[TAG].n === 0);
    ok('…and the key is masked in the logs', (r.secrets || []).includes(k0));
    const after = { gamesUnlock: r.written.gamesUnlock };
    r = await unlock(TAG2, k0, after);
    ok('key #0 again: rejected, nothing written (one use)', r.written === null && r.warnings.some(w => /key rejected/.test(w)));
    r = await unlock(TAG2, k1, after);
    ok('key #1 is the next one, for the next browser', r.written && r.written.gamesUnlock.n === 2 && !!r.written.gamesUnlock.tags[TAG2] && !!r.written.gamesUnlock.tags[TAG]);
    r = await unlock(TAG2, keyFor(UNLOCK, 2), after);
    ok('a key from further ahead does not work yet', r.written === null);
    r = await unlock(TAG, k1, after);
    ok('an unlocked browser does not use up the key it sends', r.written === null && r.infos.some(m => /already unlocked/.test(m)));
    r = await unlock(TAG2, 'ZZZZZZZZZZZZZZZZ');
    ok('a wrong key writes nothing', r.written === null);
    r = await unlock('not-a-tag', k0);
    ok('a malformed tag is refused', r.written === null && r.warnings.some(w => /malformed/.test(w)));
    r = await unlock(TAG, 'short');
    ok('…and a malformed key', r.written === null && r.warnings.some(w => /malformed/.test(w)));
    r = await unlock(TAG, k0, null, { build_token: 'wrong' });
    ok('the build-token gate applies', r.written === null && r.warnings.some(w => /Build token mismatch/.test(w)));
    r = await dispatch({ tag: TAG, key: k0, build_token: 'tok-now' }, [], { event: 'games-unlock', env: { UNLOCK_SECRET: '' } });
    ok('with no UNLOCK_SECRET configured nothing unlocks', r.written === null && /UNLOCK_SECRET/.test(r.failed || ''));
    r = await dispatch({ player: next({}, 1), build_token: 'tok-now' }, [stored({})], { gist: after });
    ok('a leaderboard sync keeps every unlock and the counter', r.written.gamesUnlock && r.written.gamesUnlock.n === 1 && !!r.written.gamesUnlock.tags[TAG]);
    r = await dispatch({ registry: { players: [next({}, 1)] }, build_token: 'tok-now' }, [stored({})], { gist: after });
    ok('the legacy whole-registry payload is dropped, even from a licensed browser (it could rewrite every player)', r.written === null && r.warnings.some(w => /payload\.player/.test(w)));
    r = await dispatch({ tag: TAG, build_token: 'tok-now' }, [], { event: 'admin-games-revoke', gist: after });
    ok('revoke needs the admin key', r.written === null && /admin_key invalid/.test(r.failed || ''));
    r = await dispatch({ tag: TAG, admin_key: 'admin', build_token: 'tok-now' }, [], { event: 'admin-games-revoke', gist: after });
    ok('…with it, the browser is locked again; the counter stays', r.written && !r.written.gamesUnlock.tags[TAG] && r.written.gamesUnlock.n === 1);
    r = await dispatch({ admin_key: 'admin', build_token: 'tok-now' }, [], { event: 'admin-games-rotate', gist: after });
    ok('rotate kills the current key: #1 is skipped, #2 is current', r.written && r.written.gamesUnlock.n === 2);
    r = await dispatch({ build_token: 'tok-now' }, [], { event: 'admin-games-rotate', gist: after });
    ok('…and needs the admin key', r.written === null && /admin_key invalid/.test(r.failed || ''));
    {
        // The userscript derives keys on WebCrypto for atcAdminGamesKey: lifted out, it agrees with the bot.
        const host = fs.readFileSync(path.join(__dirname, '..', 'AttendanceTimeCheckerPlus.js'), 'utf8').replace(/\r\n/g, '\n');
        const from = host.indexOf('    async function gamesKeyFor(secret, n) {'), to = host.indexOf('\n    }\n', from);
        const alpha = (host.match(/const GAMES_ALPHA = '([0-9A-Z]+)';/) || [])[1];
        const clientKeyFor = from > 0 && to > from && alpha ? new Function('GAMES_ALPHA', host.slice(from, to + 6) + '\nreturn gamesKeyFor;')(alpha) : null;
        let same = !!clientKeyFor;
        for (let n = 0; same && n <= 5; n++) same = (await clientKeyFor(UNLOCK, n)) === keyFor(UNLOCK, n);
        ok('the userscript\'s keys match the bot\'s, #0 to #5', same);
        const botFrom = SCRIPT.indexOf('function gamesKeyFor(secret, n) {');
        const botKeyFor = new Function('require', 'GAMES_ALPHA', SCRIPT.slice(botFrom, SCRIPT.indexOf('\n}\n', botFrom) + 2) + '\nreturn gamesKeyFor;')(require, alpha);
        ok('…and tools/games-key.js derives them as the bot does', [0, 1, 7, 42].every(n => botKeyFor(UNLOCK, n) === keyFor(UNLOCK, n)));
    }

    head('The board gist');
    r = await dispatch(next({}, 1), [stored({})], { env: { GIST_ID: '' }, catch: true });
    ok('with no REGISTRY_GIST_ID the run fails loudly, naming the secret, and writes nothing', !r.written && r.thrown && /REGISTRY_GIST_ID/.test(r.thrown.message));

    head('Recovery codes: retired');
    {
        const rec = { v: 1, lookup: '1'.repeat(32), salt: '2'.repeat(32), verifier: '3'.repeat(64), it: 100000, setAt: 'x' };
        const withRec = [stored({}, { recovery: rec }), stored({}, { clientId: 'c2', recovery: rec })];
        r = await send(next({}, 1), withRec);
        ok('any write drops every stored recovery record from the board', r.written && r.written.players.every(p => !p.recovery));
        r = await send(next({}, 1, { recovery: rec }), [stored({})]);
        ok('a sync cannot bring one in', !r.player('c1').recovery);
        r = await dispatch({ client_id: 'c1', recovery: rec, build_token: 'tok-now' }, withRec, { event: 'recovery-set' });
        ok('recovery-set no longer writes anything', r.written === null);
        r = await dispatch({ client_id: 'c1', admin_key: 'admin', build_token: 'tok-now' }, withRec, { event: 'admin-recovery-clear' });
        ok('…nor admin-recovery-clear', r.written === null);
    }

    head('Login: name + password');
    {
        const nc = require('crypto');
        // What the browser sends: PBKDF2(password, 'atc-login:' + lowercase name), never the password.
        const pwOf = (name, password) => nc.pbkdf2Sync(password, 'atc-login:' + name.toLowerCase(), 100000, 32, 'sha256').toString('hex');
        const NEW_PLUS = 'e'.repeat(64), NEW_TAG = nc.createHash('sha256').update(NEW_PLUS).digest('hex').slice(0, 32);
        const TAG = 'c'.repeat(32), PW = pwOf('Hann', 'pool-shark-7');
        const unlocked = { gamesUnlock: { n: 1, tags: { [TAG]: { at: 'x', n: 0 } } } };
        const me = extra => [stored({}, Object.assign({ displayName: 'Hann' }, extra))];
        const call = (event, payload, players, opts) => dispatch(Object.assign({ build_token: 'tok-now' }, payload.tag === NEW_TAG && payload.plus === undefined ? { plus: NEW_PLUS } : {}, payload), players, Object.assign({ event, context: true }, opts));
        const ownC2 = { 'owners.json': JSON.stringify({ [PLUS_TAG]: { clientId: 'c2', at: 'x' } }) };

        r = await call('login-enroll', { client_id: 'c1', tag: TAG, name: 'Hann', pw: PW }, me(), { gist: unlocked, noPlus: true });
        ok('enrolling needs a Plus browser: a listed tag quoted without its secret is not enough', r.written === null && r.warnings.some(w => /no Plus license/.test(w)));
        r = await call('login-enroll', { client_id: 'nobody', tag: TAG, name: 'Hann', pw: PW }, me(), { gist: unlocked });
        ok('…and a player on the board', r.written === null && r.warnings.some(w => /no player/.test(w)));
        r = await call('login-enroll', { client_id: 'c1', tag: TAG, name: 'Hann', pw: 'not-a-hash' }, me(), { gist: unlocked });
        ok('…and a hashed password, never a raw one', r.written === null && r.warnings.some(w => /malformed/.test(w)));
        r = await call('login-enroll', { client_id: 'c1', tag: TAG, name: 'Hann', pw: PW }, me(), { gist: unlocked });
        const store = r.logins;
        ok('enrolling stores a salted hash in the private store, keyed by the lowercase name', store && store.logins.hann && store.logins.hann.clientId === 'c1' && /^[0-9a-f]{64}$/.test(store.logins.hann.hash) && store.logins.hann.hash !== PW);
        ok('…marks the public record (login: true, loginAt), with no password material in it', r.player('c1').login === true && !!r.player('c1').loginAt && !JSON.stringify(r.written).includes(store.logins.hann.hash));
        ok('…and masks what it was sent', (r.secrets || []).includes(PW));
        ok('the payload is read from the event (context), not the env the log prints', !!store);
        r = await call('login-enroll', { client_id: 'c1', tag: TAG, name: 'Hann', pw: PW }, me({ login: true }), { gist: unlocked, logins: store });
        ok('a second enrolment is refused (that is login-change)', r.written === null && r.warnings.some(w => /already has a password/.test(w)));
        r = await call('login-enroll', { client_id: 'c2', tag: TAG, name: 'HANN', pw: PW }, me().concat(stored({}, { clientId: 'c2', displayName: 'Hann' })), { gist: unlocked, logins: store, files: ownC2 });
        ok('a name another player enrolled is taken, whatever the case', r.written === null && r.warnings.some(w => /is taken/.test(w)));
        const twoNoPw = me().concat(stored({}, { clientId: 'c2', displayName: 'Bilal' }));
        r = await call('login-enroll', { client_id: 'c2', tag: TAG, name: 'Bilal', pw: pwOf('Bilal', 'x1234567') }, twoNoPw, { gist: unlocked });
        ok('a Plus browser cannot set a password on an account it does not own (the takeover: a password, then a login)', r.warnings.some(w => /does not own c2/.test(w)) && !r.written && !r.logins);
        r = await call('login-enroll', { client_id: 'c2', tag: TAG, name: 'Bilal', pw: pwOf('Bilal', 'x1234567') }, twoNoPw, { gist: unlocked, owned: false });
        ok('…nor a browser that owns no account yet', r.warnings.some(w => /does not own c2/.test(w)) && !r.written && !r.logins);
        r = await call('login-enroll', { client_id: 'c2', tag: TAG, name: 'Hann R.', pw: pwOf('Hann R.', 'x1234567') }, me().concat(stored({}, { clientId: 'c2', displayName: 'Hann' })), { gist: unlocked, logins: store, files: ownC2 });
        ok('…a different one is fine, and renames that player on the board', r.player('c2').displayName === 'Hann R.' && r.player('c2').login === true);

        const board = me({ login: true, loginAt: 'old' }), rest = { gist: unlocked, logins: store };
        r = await call('login', { tag: NEW_TAG, name: 'hann', pw: PW }, board, rest);
        ok('logging in on a new browser unlocks Game Mode there', r.written && !!r.written.gamesUnlock.tags[NEW_TAG] && r.written.gamesUnlock.tags[NEW_TAG].via === 'login');
        ok('…tells it which account to restore', r.written.gamesUnlock.grants[NEW_TAG].clientId === 'c1');
        ok('…and keeps the access-key counter and the other unlocks', r.written.gamesUnlock.n === 1 && !!r.written.gamesUnlock.tags[TAG]);
        r = await call('login', { tag: NEW_TAG, name: 'Hann', pw: pwOf('Hann', 'wrong') }, board, rest);
        ok('a wrong password writes nothing public, and counts a failed try privately', r.written === null && r.logins.logins.hann.fails.length === 1);
        r = await call('login', { tag: NEW_TAG, name: 'Nobody', pw: PW }, board, rest);
        ok('an unknown name writes nothing', r.written === null && !r.logins);
        let tired = rest.logins;
        for (let i = 0; i < 5; i++) { const x = await call('login', { tag: NEW_TAG, name: 'Hann', pw: pwOf('Hann', 'wrong' + i) }, board, { gist: unlocked, logins: tired }); tired = x.logins; }
        r = await call('login', { tag: NEW_TAG, name: 'Hann', pw: PW }, board, { gist: unlocked, logins: tired });
        ok('after 5 wrong tries the name rests: even the right password is refused', r.written === null && r.warnings.some(w => /resting/.test(w)));
        const later = JSON.parse(JSON.stringify(tired));
        later.logins.hann.fails = later.logins.hann.fails.map(t => t - 16 * 60000);
        r = await call('login', { tag: NEW_TAG, name: 'Hann', pw: PW }, board, { gist: unlocked, logins: later });
        ok('…15 minutes on, it works again and the count is cleared', !!r.written && r.logins.logins.hann.fails.length === 0);
        r = await call('login', { tag: NEW_TAG, name: 'Hann', pw: PW }, board, { gist: unlocked, logins: store });
        ok('a login writes only that browser\'s own file, never the board (so syncs cannot clash with it)', r.patches.length === 1 && r.patches[0].join() === 'plus-' + NEW_TAG + '.json');

        const PW2 = pwOf('Hann', 'new-password-9');
        r = await call('login-change', { client_id: 'c1', name: 'Hann', old_pw: pwOf('Hann', 'nope'), pw: PW2 }, board, rest);
        ok('changing the password needs the current one', r.written === null && r.logins.logins.hann.hash === store.logins.hann.hash);
        r = await call('login-change', { client_id: 'c1', name: 'Hann', old_pw: PW, pw: PW2 }, board, rest);
        ok('…with it, the new one is stored (new salt) and the old one masked', r.logins.logins.hann.hash !== store.logins.hann.hash && (r.secrets || []).includes(PW));
        ok('…and loginAt moves, so the browser can tell it went through', !!r.written && r.player('c1').loginAt && r.player('c1').loginAt !== 'old');
        r = await call('login', { tag: NEW_TAG, name: 'Hann', pw: PW2 }, board, { gist: unlocked, logins: r.logins });
        ok('…and is the one that logs in', !!r.written);

        r = await send(next({}, 1, { login: false }), board);
        ok('a sync cannot remove login: true, nor move loginAt', r.player('c1').login === true && r.player('c1').loginAt === 'old');
        r = await send(next({}, 1, { login: true }), [stored({})]);
        ok('…nor add it', !r.player('c1').login);
        r = await dispatch({ name: 'Hann', build_token: 'tok-now' }, board, { event: 'admin-login-reset', logins: store });
        ok('resetting a login needs the admin key', r.written === null && /admin_key invalid/.test(r.failed || ''));
        r = await dispatch({ name: 'HANN', admin_key: 'admin', build_token: 'tok-now' }, board, { event: 'admin-login-reset', logins: store });
        ok('…with it, the name is free and the record can enrol again', !r.logins.logins.hann && !r.player('c1').login);

        // Answers in seconds: each account request reports its outcome to its browser's status file.
        const RID = 'a1b2c3d4e5f6';
        r = await call('login', { tag: NEW_TAG, rid: RID, name: 'Hann', pw: pwOf('Hann', 'nope') }, board, rest);
        let st = r.status(NEW_TAG);
        ok('a wrong password is reported to the browser at once, with its request id', st && st.rid === RID && st.ok === false && st.code === 'wrong_password' && st.event === 'login');
        r = await call('login', { tag: NEW_TAG, rid: RID, name: 'Hann', pw: PW }, board, rest);
        st = r.status(NEW_TAG);
        ok('…and so is a success', st && st.ok === true && st.code === 'ok');
        r = await call('login', { tag: NEW_TAG, rid: RID, name: 'Nobody', pw: PW }, board, rest);
        ok('an unknown name: "no_login"', r.status(NEW_TAG).code === 'no_login');
        r = await call('login-enroll', { client_id: 'c1', tag: TAG, rid: RID, name: 'Hann', pw: PW }, me(), { gist: unlocked, noPlus: true });
        ok('enrolling without Plus: "no_plus"', r.status(TAG).code === 'no_plus' && !r.written);
        r = await call('login-enroll', { client_id: 'c2', tag: TAG, rid: RID, name: 'HANN', pw: PW }, me().concat(stored({}, { clientId: 'c2', displayName: 'Hann' })), { gist: unlocked, logins: store, files: ownC2 });
        ok('a taken name: "taken"', r.status(TAG).code === 'taken');
        r = await call('login', { tag: NEW_TAG, rid: RID, name: 'Hann', pw: PW }, board, Object.assign({}, rest, { env: { LOGIN_GIST_ID: '' }, catch: true }));
        st = r.status(NEW_TAG);
        ok('a crash (here: LOGIN_GIST_ID not set) still answers the browser, then fails the run', st && st.ok === false && st.code === 'error' && /LOGIN_GIST_ID/.test(st.msg) && !!r.thrown);
        r = await call('login', { tag: NEW_TAG, name: 'Hann', pw: PW }, board, rest);
        ok('without a request id nothing extra is written (older widgets)', !r.patches.some(p => p.some(n => /^status-/.test(n))));

        // Account actions write only their own small files, so a leaderboard sync can never clash with them.
        const enrolled = await call('login-enroll', { client_id: 'c1', tag: TAG, name: 'Hann', pw: PW }, me(), { gist: unlocked });
        ok('enrolling writes the account\'s own file and the private store, never the board', enrolled.patches.length === 1 && /^acct-c1\.json$/.test(enrolled.patches[0].join()) && !!enrolled.logins);
        const changed = await call('login-change', { client_id: 'c1', name: 'Hann', old_pw: PW, pw: PW2 }, me(), { gist: unlocked, logins: enrolled.logins });
        ok('changing a password: the same', changed.patches.length === 1 && /^acct-c1\.json$/.test(changed.patches[0].join()));
        const again = await call('login-change', { client_id: 'c1', name: 'Hann', old_pw: PW, pw: PW2, tag: TAG, rid: RID }, me(), { gist: unlocked, logins: changed.logins });
        ok('a change sent twice (a resend) is done, not a wrong try', again.status(TAG).ok === true && !(again.logins && again.logins.logins.hann.fails.length));
        const keyed = await dispatch({ tag: 'b'.repeat(32), key: keyFor(UNLOCK, 0), build_token: 'tok-now' }, [stored({})], { event: 'games-unlock' });
        ok('activating a key writes that browser\'s file and the key counter, never the board', keyed.patches.length === 1 && keyed.patches[0].sort().join() === 'keys.json,plus-' + 'b'.repeat(32) + '.json');
        ok('…and the view sees both: the browser unlocked, the next key current', keyed.written.gamesUnlock.tags['b'.repeat(32)] && keyed.written.gamesUnlock.n === 1);
        const synced = await dispatch({ player: next({}, 1), build_token: 'tok-now' }, [stored({})], { files: keyed.files });
        ok('a sync after it leaves the account files alone', synced.files['keys.json'] === keyed.files['keys.json'] && synced.files['plus-' + 'b'.repeat(32) + '.json'] === keyed.files['plus-' + 'b'.repeat(32) + '.json']);
        const revoked = await dispatch({ tag: 'b'.repeat(32), admin_key: 'admin', build_token: 'tok-now' }, [stored({})], { event: 'admin-games-revoke', files: keyed.files });
        ok('a revoke marks the file, and the view drops the browser', !revoked.written.gamesUnlock.tags['b'.repeat(32)]);

        // A new login name (also the board name): the password proves it; both names' hashes go.
        const PW_NEW = pwOf('Hann R', 'pool-shark-7');
        const ren = (extra, logins) => call('login-rename', Object.assign({ client_id: 'c1', name: 'Hann', new_name: 'Hann R', pw: PW, new_pw: PW_NEW, tag: TAG, rid: RID }, extra), me(), { gist: unlocked, logins: logins || enrolled.logins });
        r = await ren({ pw: pwOf('Hann', 'nope') });
        ok('renaming needs the password: a wrong one is refused and counted', r.status(TAG).code === 'wrong_password' && r.logins.logins.hann.fails.length === 1 && !r.logins.logins['hann r']);
        r = await ren({}, { logins: Object.assign({}, enrolled.logins.logins, { 'hann r': { clientId: 'c2', name: 'Hann R', salt: 'x', hash: 'y', it: 1 } }) });
        ok('…a name another account holds is refused', r.status(TAG).code === 'taken');
        const renamed = await ren({});
        ok('with it, the login moves to the new name and the old one is freed', renamed.status(TAG).ok === true && renamed.logins.logins['hann r'] && renamed.logins.logins['hann r'].clientId === 'c1' && !renamed.logins.logins.hann);
        ok('…the board shows the new name (the account file), and only that file is written', renamed.player('c1').displayName === 'Hann R' && renamed.patches.filter(p => !p.some(n => /^status-/.test(n))).map(p => p.join()).join() === 'acct-c1.json');
        const after2 = await call('login', { tag: NEW_TAG, name: 'hann r', pw: PW_NEW }, me(), { gist: unlocked, logins: renamed.logins });
        ok('…logging in works with the new name', !!after2.written && after2.written.gamesUnlock.grants[NEW_TAG].clientId === 'c1');
        const oldName = await call('login', { tag: NEW_TAG, rid: RID, name: 'Hann', pw: PW }, me(), { gist: unlocked, logins: renamed.logins });
        ok('…and no longer with the old one', oldName.status(NEW_TAG).code === 'no_login');
        const twice = await ren({}, renamed.logins);
        ok('a rename sent twice (a resend) is done, not a wrong try', twice.status(TAG).ok === true && !twice.logins);
        // The rename "already done" shortcut is a password check: it counts and rests (client ids are public).
        let guess = enrolled.logins;
        r = await call('login-rename', { client_id: 'c1', name: 'Zed', new_name: 'Hann', pw: PW, new_pw: pwOf('Hann', 'guess-0'), tag: TAG, rid: RID }, me(), { gist: unlocked, logins: guess });
        ok('the rename shortcut no longer guesses for free: a wrong new_pw counts a failed try on that name', !!r.logins && r.logins.logins.hann.fails.length === 1 && r.status(TAG).ok === false, r.logins && r.logins.logins.hann);
        guess = r.logins;
        for (let i = 1; i < 5; i++) guess = (await call('login-rename', { client_id: 'c1', name: 'Zed', new_name: 'Hann', pw: PW, new_pw: pwOf('Hann', 'guess-' + i), tag: TAG, rid: RID }, me(), { gist: unlocked, logins: guess })).logins;
        r = await call('login-rename', { client_id: 'c1', name: 'Zed', new_name: 'Hann', pw: PW, new_pw: PW, tag: TAG, rid: RID }, me(), { gist: unlocked, logins: guess });
        ok('…and after 5 the name rests, even for the right password', r.status(TAG).code === 'resting', r.status(TAG));
        // login: the browser is the one whose secret the request carries
        r = await call('login', { tag: NEW_TAG, plus: PLUS, rid: RID, name: 'hann', pw: PW }, board, rest);
        ok('a login naming another browser\'s tag is refused (the tag must match the secret it carries)', r.written === null && r.status(NEW_TAG).code === 'malformed', r.status(NEW_TAG));
        r = await call('login', { tag: undefined, plus: NEW_PLUS, name: 'hann', pw: PW }, board, rest);
        ok('…with no tag sent, the secret\'s own tag is the one granted', !!r.written && r.written.gamesUnlock.grants[NEW_TAG].clientId === 'c1');
        let thrown = null;
        try { await dispatch({ tag: NEW_TAG, name: 'Hann', pw: PW, build_token: 'tok-now' }, board, { event: 'login', logins: store, env: { LOGIN_GIST_ID: '' } }); } catch (e) { thrown = e; }
        ok('with no LOGIN_GIST_ID configured, logins fail loudly (the run fails)', !!thrown && /LOGIN_GIST_ID/.test(thrown.message));
    }

    head('A partial gist, and old status files');
    {
        let r = await send(next({}, 1), [stored({})], { truncated: true, catch: true });
        ok('a truncated gist listing (over 300 files): the run fails and writes nothing', !!r.thrown && /truncated/.test(r.thrown.message) && r.written === null, r.thrown && r.thrown.message);
        r = await send(next({}, 1), [stored({})], { cut: FILE });
        ok('a board file over 1 MB (cut in the listing) is read in full from raw_url', !!r.player('c1') && r.player('c1').gameSessions === 101);
        const old = { at: new Date(Date.now() - 20 * DAY).toISOString(), ok: true }, fresh = { at: new Date().toISOString(), ok: true };
        const T2 = 'a'.repeat(32), T3 = 'b'.repeat(32), T4 = '9'.repeat(32);
        r = await dispatch({ tag: T4, rid: 'abcdef12', name: 'nobody', pw: 'f'.repeat(64), build_token: 'tok-now' }, [stored({})], { event: 'login', context: true, files: { ['status-' + T2 + '.json']: JSON.stringify(old), ['status-' + T3 + '.json']: JSON.stringify(fresh), 'status-admin.json': JSON.stringify(old) } });
        ok('a status write also removes status files untouched for 14 days (not recent ones, not the admin\'s)', !('status-' + T2 + '.json' in r.files) && ('status-' + T3 + '.json' in r.files) && ('status-admin.json' in r.files), Object.keys(r.files).filter(n => /^status-/.test(n)));
    }

    head('Plus in the cloud');
    {
        const crackSync = (player, players, extra) => dispatch(Object.assign({ player, build_token: 'tok-now' }, extra), players, { noPlus: true });
        r = await crackSync(next({}, 3), [stored({})]);
        ok('a sync with no Plus proof writes nothing, even with games played (clientIds are public, so it never restricts the record it names)', r.written === null);
        ok('…and is logged', r.warnings.some(w => /no Plus license for c1/.test(w)));
        r = await crackSync(next({ 'pool:hard': 9 }, 0), [stored({ 'pool:hard': 2 })]);
        ok('…a higher game score neither', r.written === null);
        r = await crackSync(Object.assign(next({}, 1), { clientId: 'c-new', displayName: 'Cracker' }), [stored({})]);
        ok('a new player without Plus cannot join the board', r.written === null && r.warnings.some(w => /no Plus license for c-new/.test(w)));
        r = await crackSync(next({}, 2), [stored({})], { plus: 'nothex' });
        ok('…nor with a malformed secret', !r.written || r.player('c1').gameSessions === 100);
        r = await crackSync(next({}, 2), [stored({})], { plus: 'e'.repeat(64) });
        ok('…nor with a well-formed secret whose browser never got Plus', !r.written || r.player('c1').gameSessions === 100);
        ok('…which is masked in the logs either way', (r.secrets || []).includes('e'.repeat(64)));
        r = await dispatch({ registry: { players: [next({}, 2)] }, build_token: 'tok-now' }, [stored({})], { noPlus: true });
        ok('the legacy whole-registry payload writes nothing either', r.written === null);
        r = await send(next({}, 2), [stored({}, { restricted: 'no_plus', restrictedAt: 'x' })]);
        ok('a licensed sync goes through and lifts the restriction', r.player('c1').gameSessions === 102 && !r.player('c1').restricted && !r.player('c1').restrictedAt);
        r = await send(next({}, 1, { restricted: false }), [stored({}, { restricted: 'no_plus' })], { noPlus: true });
        ok('a client cannot clear its own restriction without Plus', r.player('c1') ? r.player('c1').restricted === 'no_plus' : true);
        r = await send(Object.assign(next({}, 0), { clientId: 'c-new', displayName: 'New' }), []);
        ok('a licensed new player joins as before', !!r.player('c-new'));
    }

    head('Tamper bans');
    {
        const nc = require('crypto');
        const tagOf = sec => nc.createHash('sha256').update(sec).digest('hex').slice(0, 32);
        const CRACK = 'e'.repeat(64), CRACK_TAG = tagOf(CRACK), RID = '0123456789abcdef';
        const tamper = (extra, opts) => dispatch(Object.assign({ build_token: 'tok-now', plus: CRACK, client_id: 'c1', reason: 'lock-bypass' }, extra), [stored({})], Object.assign({ event: 'games-tamper' }, opts));
        r = await tamper();
        const ban = r.written && r.written.gamesUnlock.banned[CRACK_TAG];
        ok('a tamper report bans the browser whose secret it carries', !!ban && ban.banned === 'tamper' && ban.reason === 'lock-bypass');
        ok('…in its own file only, never the board', r.patches.length === 1 && r.patches[0].join() === 'plus-' + CRACK_TAG + '.json');
        ok('…keeps the clientId it claimed for the admin, and masks the secret', ban.clientId === 'c1' && (r.secrets || []).includes(CRACK));
        ok('…and leaves that player\'s record alone (the clientId is unproven)', r.player('c1').gameSessions === 100 && !r.player('c1').restricted && !r.player('c1').flagged);
        const banned = r.files;
        r = await tamper({ tag: 'a'.repeat(32) });
        ok('a report cannot name another browser: the tag comes from the secret, not the payload', !!r.written.gamesUnlock.banned[CRACK_TAG] && !r.written.gamesUnlock.banned['a'.repeat(32)]);
        r = await tamper({ plus: undefined }, { noPlus: true });
        ok('without a secret nothing is banned', r.written === null && r.warnings.some(w => /no browser secret/.test(w)));
        r = await tamper({ plus: 'nothex' });
        ok('…nor with a malformed one', r.written === null);
        r = await tamper({}, { files: banned });
        ok('a second report changes nothing', r.written === null && r.infos.some(m => /already banned/.test(m)));
        r = await tamper({ plus: PLUS });
        ok('a licensed browser that reports itself loses Plus too', r.written && !r.written.gamesUnlock.tags[PLUS_TAG] && r.written.gamesUnlock.banned[PLUS_TAG].hadPlus === true);
        r = await tamper({ build_token: 'wrong' });
        ok('the build-token gate applies', r.written === null && r.warnings.some(w => /Build token mismatch/.test(w)));

        r = await dispatch({ tag: CRACK_TAG, key: keyFor(UNLOCK, 0), rid: RID, build_token: 'tok-now' }, [stored({})], { event: 'games-unlock', files: banned });
        ok('a banned browser cannot activate a key: refused, and told why', r.status(CRACK_TAG) && r.status(CRACK_TAG).code === 'banned' && !r.patches.some(p => p.includes('keys.json')));
        ok('…and the key stays unused for someone else', r.written === null || r.written.gamesUnlock.n === 0);

        const pwOf = (name, password) => nc.pbkdf2Sync(password, 'atc-login:' + name.toLowerCase(), 100000, 32, 'sha256').toString('hex');
        const PW = pwOf('Hann', 'pool-shark-7'), me = [stored({}, { displayName: 'Hann' })];
        const enrolled = await dispatch({ client_id: 'c1', name: 'Hann', pw: PW, build_token: 'tok-now' }, me, { event: 'login-enroll', context: true });
        r = await dispatch({ tag: CRACK_TAG, plus: CRACK, rid: RID, name: 'Hann', pw: PW, build_token: 'tok-now' }, me, { event: 'login', context: true, files: Object.assign({}, enrolled.files, banned), logins: enrolled.logins });
        ok('…nor log in, even with the right password', r.status(CRACK_TAG) && r.status(CRACK_TAG).code === 'banned' && !(r.written && r.written.gamesUnlock.tags[CRACK_TAG]));

        r = await dispatch({ tag: CRACK_TAG, build_token: 'tok-now' }, [], { event: 'admin-games-unban', files: banned });
        ok('unban needs the admin key', r.written === null && /admin_key invalid/.test(r.failed || ''));
        r = await dispatch({ tag: CRACK_TAG, admin_key: 'admin', build_token: 'tok-now' }, [], { event: 'admin-games-unban', files: banned });
        ok('…with it, the ban file goes', r.patches.length === 1 && !r.files['plus-' + CRACK_TAG + '.json']);
        const lifted = r.files;
        r = await dispatch({ tag: CRACK_TAG, key: keyFor(UNLOCK, 0), build_token: 'tok-now' }, [stored({})], { event: 'games-unlock', files: lifted });
        ok('…and a key works there again', r.written && !!r.written.gamesUnlock.tags[CRACK_TAG]);
        r = await dispatch({ tag: 'a'.repeat(32), admin_key: 'admin', build_token: 'tok-now' }, [], { event: 'admin-games-unban' });
        ok('unbanning a browser that is not banned writes nothing', r.written === null && r.warnings.some(w => /is not banned/.test(w)));
    }

    head('Admin: replies, bans, restores, account bans');
    {
        const nc = require('crypto');
        const tagOf = sec => require('crypto').createHash('sha256').update(sec).digest('hex').slice(0, 32), S1 = '1'.repeat(64), S4 = '4'.repeat(64), ARID = '0123456789abcdef', T1 = tagOf(S1), T2 = '2'.repeat(32), T3 = '3'.repeat(32), T4 = tagOf(S4);
        const adm = (event, extra, players, opts) => dispatch(Object.assign({ admin_key: 'admin', build_token: 'tok-now', rid: ARID }, extra), players || [stored({})], Object.assign({ event, catch: true }, opts));
        const reply = r => { try { return JSON.parse(r.files['status-admin.json']); } catch { return null; } };
        const plusFile = (t, d) => ({ ['plus-' + t + '.json']: JSON.stringify(d) });

        let r = await adm('admin-unflag', { client_id: 'c1', admin_key: 'nope' }, [stored({}, { flagged: true })]);
        ok('a wrong admin key answers bad_key with the rid, and changes nothing', reply(r) && reply(r).rid === ARID && reply(r).ok === false && reply(r).code === 'bad_key' && r.written === null && /admin_key invalid/.test(r.failed || ''), reply(r));
        r = await adm('admin-unflag', { client_id: 'c1' }, [stored({}, { flagged: true, flagReason: 'x' })]);
        ok('a good one answers ok, naming its event', reply(r).ok === true && reply(r).code === 'ok' && reply(r).event === 'admin-unflag' && r.player('c1').flagged === false);
        r = await adm('admin-unflag', { client_id: 'nobody' });
        ok('a failure answers error, with why', reply(r).ok === false && reply(r).code === 'error' && /player not found/.test(reply(r).msg));
        r = await adm('admin-unflag', { client_id: 'c1', rid: undefined }, [stored({}, { flagged: true })]);
        ok('without a rid it still works, and writes no reply', r.player('c1').flagged === false && !r.files['status-admin.json']);
        r = await adm('admin-rollback', { client_id: 'c1', overrides: { restricted: null, restrictedAt: null } }, [stored({}, { restricted: 'no_plus', restrictedAt: 'x' })]);
        ok('a restriction clears through rollback', !r.player('c1').restricted && reply(r).code === 'ok');

        // Revokes hold until restored.
        const revoked = plusFile(T1, { revoked: true, at: 'x' });
        r = await dispatch({ tag: T1, key: keyFor(UNLOCK, 0), rid: ARID, build_token: 'tok-now' }, [stored({})], { event: 'games-unlock', files: revoked });
        ok('a revoked browser cannot redeem a key: refused as revoked, the key unused', r.status(T1) && r.status(T1).code === 'revoked' && !r.patches.some(p => p.includes('keys.json')));
        const pwOf = (name, password) => nc.pbkdf2Sync(password, 'atc-login:' + name.toLowerCase(), 100000, 32, 'sha256').toString('hex');
        const PW = pwOf('Hann', 'pool-shark-7'), me = [stored({}, { displayName: 'Hann' })];
        const enrolled = await dispatch({ client_id: 'c1', name: 'Hann', pw: PW, build_token: 'tok-now' }, me, { event: 'login-enroll', context: true });
        r = await dispatch({ tag: T1, plus: S1, rid: ARID, name: 'Hann', pw: PW, build_token: 'tok-now' }, me, { event: 'login', context: true, files: Object.assign({}, enrolled.files, revoked), logins: enrolled.logins });
        ok('…nor log in with the right password', r.status(T1) && r.status(T1).code === 'revoked' && !(r.written && r.written.gamesUnlock.tags[T1]));
        r = await adm('admin-games-unban', { tag: T1 }, [], { files: revoked });
        ok('unban (the console\'s) lifts bans only: a revoke stays', !!r.files['plus-' + T1 + '.json'] && reply(r).code === 'already');
        r = await adm('admin-games-restore', { tag: T1 }, [], { files: revoked });
        ok('restore lifts it', !r.files['plus-' + T1 + '.json'] && reply(r).code === 'ok');
        r = await dispatch({ tag: T1, key: keyFor(UNLOCK, 0), build_token: 'tok-now' }, [stored({})], { event: 'games-unlock', files: r.files });
        ok('…and a key works there again', r.written && !!r.written.gamesUnlock.tags[T1]);

        // An admin ban of one browser.
        const granted = plusFile(T2, { at: 'x', via: 'login', grant: { clientId: 'c1', at: 'x' } });
        r = await adm('admin-games-ban', { tag: T2, reason: 'shared key' }, [stored({})], { files: granted });
        const b = r.written && r.written.gamesUnlock.banned[T2];
        ok('ban: the browser loses Plus, banned by the admin, with its account and the reason', b && b.banned === 'admin' && b.clientId === 'c1' && b.reason === 'shared key' && b.hadPlus === true && !r.written.gamesUnlock.tags[T2], b);
        r = await adm('admin-games-ban', { tag: T2 }, [stored({})], { files: r.files });
        ok('…banning it again changes nothing', reply(r).code === 'already');
        r = await adm('admin-games-restore', { tag: T2 }, [stored({})], { files: r.files });
        ok('…and restore lifts a ban too', !r.files['plus-' + T2 + '.json'] && reply(r).code === 'ok');

        // An account ban.
        const theirs = Object.assign({}, enrolled.files, granted, plusFile(T3, { at: 'x', via: 'key', n: 0, grant: { clientId: 'c1', at: 'x' } }),
            plusFile(T1, { at: 'x', via: 'login', grant: { clientId: 'c2', at: 'x' } }), { 'owners.json': '{}' });
        r = await adm('admin-account-ban', { client_id: 'c1', reason: 'cheating' }, me, { files: theirs, logins: enrolled.logins });
        const blocked = JSON.parse(r.files['blocked.json'] || '{}');
        ok('account ban: blocked.json lists it, with its name and the reason', blocked.c1 && blocked.c1.name === 'Hann' && blocked.c1.reason === 'cheating', blocked);
        ok('…it leaves the board', r.written && !r.written.players.some(p => p.clientId === 'c1'));
        ok('…both its browsers are banned; another account\'s is untouched', r.written.gamesUnlock.banned[T2].banned === 'account' && r.written.gamesUnlock.banned[T3].banned === 'account' && !!r.written.gamesUnlock.tags[T1]);
        ok('…its login is reset', r.logins && !r.logins.logins.hann && JSON.parse(r.files['acct-c1.json']).login === false);
        ok('…and the reply says what it did', reply(r).code === 'ok' && /2 browser\(s\) banned, login reset/.test(reply(r).msg), reply(r));
        const after = r.files;
        r = await dispatch({ player: next({}, 0, { displayName: 'Hann' }), build_token: 'tok-now' }, [], { files: after });
        ok('a blocked account\'s next sync is refused', r.warnings.some(w => /blocklisted clientId c1/.test(w)) && !(r.written && r.written.players.some(p => p.clientId === 'c1')));
        r = await dispatch({ tag: T4, plus: S4, rid: ARID, name: 'Hann', pw: PW, build_token: 'tok-now' }, me, { event: 'login', context: true, files: Object.assign({}, enrolled.files, { 'blocked.json': JSON.stringify({ c1: { at: 'x' } }) }), logins: enrolled.logins });
        ok('…and a blocked account cannot log in, even with its password', r.status(T4) && r.status(T4).code === 'blocked' && !(r.written && r.written.gamesUnlock.tags[T4]));
        r = await adm('admin-account-unban', { client_id: 'c1' }, [], { files: after });
        ok('account unban: off blocked.json, and the browser bans it made are lifted', !JSON.parse(r.files['blocked.json']).c1 && !r.files['plus-' + T2 + '.json'] && !r.files['plus-' + T3 + '.json'] && reply(r).code === 'ok');
        r = await dispatch({ player: next({}, 0, { displayName: 'Hann' }), build_token: 'tok-now' }, [], { files: r.files });
        ok('…so its next sync is taken again', !!r.player('c1'));
        r = await adm('admin-account-unban', { client_id: 'c9' }, []);
        ok('unbanning an account that is not banned writes nothing but the reply', reply(r).code === 'already' && r.patches.every(p => p.every(n => /^status-/.test(n))));
        r = await adm('admin-ping', {}, []);
        ok('ping answers ok and writes nothing else', reply(r).code === 'ok' && reply(r).msg === 'pong' && r.patches.length === 1);
        r = await adm('admin-ping', { build_token: 'stale' }, []);
        ok('…and with a stale build token it does not answer at all (the page says so)', !r.files['status-admin.json']);
        r = await adm('admin-games-rotate', {}, []);
        ok('rotate answers with the new key number', reply(r).code === 'ok' && reply(r).msg === 'key #1');
    }

    head('Owners: the account a key-redeemed browser syncs');
    {
        const owners = r => { try { return JSON.parse(r.files['owners.json']); } catch { return null; } };
        const ownersFile = o => ({ 'owners.json': JSON.stringify(o) });
        const boardWrite = r => r.patches.some(p => p.includes(FILE));
        const claims = r => { try { return JSON.parse(r.files['claims.json']); } catch { return {}; } };
        r = await send(next({}, 1), [], { owned: false });
        ok('a licensed browser\'s new record is taken, and owners.json records the browser\'s owner', !!r.player('c1') && owners(r)[PLUS_TAG].clientId === 'c1', owners(r));
        r = await send(next({}, 1), [stored({})], { files: r.files });
        ok('…once: the next sync from it writes the board, and owners.json no more', boardWrite(r) && !r.patches.some(p => p.includes('owners.json')));
        const c2 = next({}, 0, { clientId: 'c2', displayName: 'Bilal' }), both = [stored({}), stored({}, { clientId: 'c2', displayName: 'Bilal' })];
        const ownedC1 = ownersFile({ [PLUS_TAG]: { clientId: 'c1', at: 'x' } });
        r = await send(c2, both, { files: ownedC1 });
        ok('a browser that owns c1 cannot write c2 (another player\'s record)', !boardWrite(r) && owners(r)[PLUS_TAG].clientId === 'c1' && r.warnings.some(w => /belongs to c1, not c2/.test(w)));
        ok('…the admin sees it as a claim (claims.json)', claims(r)[PLUS_TAG] && claims(r)[PLUS_TAG].clientId === 'c2', claims(r));
        r = await send(c2, both, { files: r.files });
        ok('…noted once, not on every sync', !r.patches.some(p => p.includes('claims.json')));
        r = await send(c2, [stored({})], { files: ownedC1 });
        ok('…nor start a second account while c1 is on the board (and that is no claim)', !boardWrite(r) && !claims(r)[PLUS_TAG]);
        r = await send(c2, [], { files: ownedC1 });
        ok('…but once c1 is off the board it can move on', !!r.player('c2') && owners(r)[PLUS_TAG].clientId === 'c2');
        const OTHER = 'a'.repeat(64), OTHER_TAG = require('crypto').createHash('sha256').update(OTHER).digest('hex').slice(0, 32);
        const otherBrowser = { gamesUnlock: { n: 0, tags: { [OTHER_TAG]: { at: 'x', n: 0 } } } };
        r = await dispatch({ player: next({}, 1), plus: OTHER, build_token: 'tok-now' }, [stored({})], { gist: otherBrowser, files: ownedC1 });
        ok('a new licensed browser cannot take a record another browser owns', !boardWrite(r) && r.warnings.some(w => /owns no account, and c1 is on the board/.test(w)) && claims(r)[OTHER_TAG].clientId === 'c1');
        r = await dispatch({ player: next({}, 1), plus: OTHER, build_token: 'tok-now' }, [stored({})], { gist: otherBrowser, owned: false });
        ok('…nor an unowned one (a dormant record): a claim for the admin, not a takeover', !boardWrite(r) && !(owners(r) || {})[OTHER_TAG] && claims(r)[OTHER_TAG].clientId === 'c1');
        r = await dispatch({ player: c2, admin_key: 'admin', build_token: 'tok-now' }, both, { files: ownedC1 });
        ok('the admin key overrides (an admin restore), and the browser moves to c2', boardWrite(r) && owners(r)[PLUS_TAG].clientId === 'c2' && (r.secrets || []).includes('admin'));
        r = await dispatch({ player: c2, admin_key: 'nope', build_token: 'tok-now' }, both, { files: ownedC1 });
        ok('…a wrong admin key does not', !boardWrite(r));
        const granted = { [`plus-${PLUS_TAG}.json`]: JSON.stringify({ at: 'x', via: 'login', grant: { clientId: 'c1', at: 'x' } }) };
        r = await send(c2, both, { files: granted });
        ok('a logged-in browser writes only its login\'s account', !boardWrite(r) && r.warnings.some(w => /belongs to c1/.test(w)));
        r = await dispatch({ player: c2, admin_key: 'admin', build_token: 'tok-now' }, both, { files: granted });
        ok('…and an admin restore moves its login grant too', JSON.parse(r.files[`plus-${PLUS_TAG}.json`]).grant.clientId === 'c2' && JSON.parse(r.files[`plus-${PLUS_TAG}.json`]).via === 'login');
        r = await dispatch({ player: next({}, 0), build_token: 'tok-now' }, [stored({})], { noPlus: true });
        ok('an unlicensed sync records nothing', !r.files['owners.json'] && !r.files['claims.json']);
        r = await send(next({}, 0), [], { owned: false, files: { 'blocked.json': JSON.stringify({ c1: { at: 'x' } }) } });
        ok('…nor does a blocked account\'s', !r.files['owners.json']);

        // admin-link: the admin settles a claim.
        const LRID = 'fedcba9876543210';
        const link = (extra, players, opts) => dispatch(Object.assign({ admin_key: 'admin', build_token: 'tok-now', rid: LRID, tag: OTHER_TAG, client_id: 'c1' }, extra), players || [stored({})], Object.assign({ event: 'admin-link', catch: true, gist: otherBrowser, owned: false }, opts));
        const lreply = r => { try { return JSON.parse(r.files['status-admin.json']); } catch { return null; } };
        r = await link({}, null, { files: { 'claims.json': JSON.stringify({ [OTHER_TAG]: { clientId: 'c1', at: 'x' } }) } });
        ok('admin-link grants the browser the account and clears its claim', JSON.parse(r.files[`plus-${OTHER_TAG}.json`]).grant.clientId === 'c1' && !claims(r)[OTHER_TAG] && lreply(r).code === 'ok', lreply(r));
        r = await dispatch({ player: next({}, 2), plus: OTHER, build_token: 'tok-now' }, [stored({})], { gist: otherBrowser, files: r.files });
        ok('…and that browser\'s syncs go through from then on', boardWrite(r) && r.player('c1').gameSessions === 102);
        r = await link({ tag: 'b'.repeat(32) });
        ok('…a browser without Plus cannot be linked', lreply(r).ok === false && !r.files['plus-' + 'b'.repeat(32) + '.json']);
        r = await link({ client_id: 'c9' });
        ok('…nor to an account not on the board', lreply(r).ok === false && !r.files[`plus-${OTHER_TAG}.json`]);
        r = await link({ admin_key: 'nope' });
        ok('…and it needs the admin key', lreply(r).code === 'bad_key' && !r.files[`plus-${OTHER_TAG}.json`]);

        const T5 = '5'.repeat(32), T6 = '6'.repeat(32), ARID = '0123456789abcdef';
        const adm = (event, extra, players, opts) => dispatch(Object.assign({ admin_key: 'admin', build_token: 'tok-now', rid: ARID }, extra), players || [stored({})], Object.assign({ event, catch: true }, opts));
        const keyed = Object.assign({ ['plus-' + T5 + '.json']: JSON.stringify({ at: 'x', via: 'key', n: 3 }), ['plus-' + T6 + '.json']: JSON.stringify({ at: 'x', via: 'key', n: 4 }) },
            ownersFile({ [T5]: { clientId: 'c1', at: 'x' }, [T6]: { clientId: 'c2', at: 'x' } }));
        r = await adm('admin-games-ban', { tag: T5 }, [stored({})], { files: keyed });
        ok('a browser ban names the owner of a key-redeemed browser', r.written.gamesUnlock.banned[T5].clientId === 'c1');
        r = await adm('admin-account-ban', { client_id: 'c1' }, [stored({})], { files: keyed });
        ok('an account ban bans the key-redeemed browsers it owns, and no one else\'s', r.written.gamesUnlock.banned[T5] && r.written.gamesUnlock.banned[T5].banned === 'account' && !!r.written.gamesUnlock.tags[T6]);
        r = await adm('admin-account-unban', { client_id: 'c1' }, [], { files: r.files });
        ok('…and the unban lifts them', !r.files['plus-' + T5 + '.json']);
    }

    head('Server list: a LAN game server announces itself');
    {
        const FILE_A = 'server-172-16-3-132-7777.json';
        const announce = (extra, files) => dispatch(Object.assign({ host_key: 'host-key', addr: '172.16.3.132:7777', name: 'FCU-R8-09' }, extra), [stored({})], { event: 'server-announce', noPlus: true, files, env: { SERVER_HOST_KEY: 'host-key' } });
        r = await announce({});
        const a = JSON.parse(r.files[FILE_A] || 'null');
        ok('a host with the key is listed, build token or not', a && a.addr === '172.16.3.132:7777' && a.name === 'FCU-R8-09' && Date.now() - Date.parse(a.at) < 60000, a);
        ok('…and nothing else is written', r.patches.length === 1 && r.patches[0].join() === FILE_A, r.patches);
        ok('…the key is masked in the log', (r.secrets || []).includes('host-key'));
        r = await announce({ down: true }, { [FILE_A]: r.files[FILE_A] });
        ok('a clean stop takes it off', !(FILE_A in r.files));
        r = await announce({ down: true });
        ok('…and one never listed writes nothing', r.patches.length === 0);
        r = await announce({ host_key: 'nope' });
        ok('a wrong key is refused', !!r.failed && r.patches.length === 0);
        r = await dispatch({ host_key: '', addr: '172.16.3.132:7777' }, [stored({})], { event: 'server-announce', noPlus: true });
        ok('…and with no secret set, so is everyone', !!r.failed && r.patches.length === 0);
        for (const addr of ['8.8.8.8:7777', '172.32.0.1:7777', '10.0.0.999:7777', '172.16.3.132', '172.16.3.132:80', '172.16.3.132:7777/x', 'evil.example:7777', 5, undefined]) {
            r = await announce({ addr });
            ok('only a private address and port: ' + addr + ' refused', !!r.failed && r.patches.length === 0);
        }
        r = await announce({ name: '<img src=x>' + 'W'.repeat(60) });
        ok('the name is cleaned and cut', /^[\w .-]{1,24}$/.test(JSON.parse(r.files[FILE_A]).name));
        r = await announce({}, { 'server-10-0-0-5-7777.json': JSON.stringify({ addr: '10.0.0.5:7777', name: 'Old', at: new Date(Date.now() - 3 * 864e5).toISOString() }), 'server-10-0-0-6-7777.json': JSON.stringify({ addr: '10.0.0.6:7777', name: 'New', at: new Date().toISOString() }) });
        ok('entries over 2 days old go; fresh ones stay', !('server-10-0-0-5-7777.json' in r.files) && 'server-10-0-0-6-7777.json' in r.files && FILE_A in r.files);
    }

    head('The legacy whole-registry payload');
    r = await dispatch({ registry: { players: [next({ 'pool:easy': 1 }, 1), Object.assign(next({}, 1), { clientId: 'c2', totalXP: 1 })] }, build_token: 'tok-now' }, [stored({ 'pool:hard': 5 })]);
    ok('it is refused: one licensed browser cannot rewrite the board', r.written === null);

    console.log('\n' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
})().catch(e => { console.error('✗ ' + (e.stack || e)); process.exit(1); });
