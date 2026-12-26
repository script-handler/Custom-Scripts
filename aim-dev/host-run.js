// Runs the REAL userscript in Chrome and plays the shooting range inside the actual widget: a course, the firing line, the
// quick draw, pause, results, the board, settings, Max and Cyberpunk, with PNGs. Hidden, on the real GPU (the game needs it).
//
//   "C:/Program Files/nodejs/node.exe" aim-dev/host-run.js [outDir]
//
// Same stand-in portal as pool-dev/host-run.js (the portal URL is intercepted, everything else
// fails at once, but for the games' own files). Test-only probes inside the widget and inside ATCRange.js read their state.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');

const ROOT = path.join(__dirname, '..'), { serve } = require('../tools/games');
const OUT = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(os.tmpdir(), 'range-host-run'));
const PORTAL = 'https://globalportal.mtbc.com/#/time-absence/attendence-record';
const CHROME = require('../pool-dev/browser').browserPath();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SECRET = '5eed'.repeat(16), TAG = crypto.createHash('sha256').update(SECRET).digest('hex').slice(0, 32);
const registry = () => JSON.stringify({ files: { 'attendance_widget_registry.json': { content: JSON.stringify({ lastUpdated: new Date().toISOString(), players: [], gamesUnlock: { n: 1, tags: { [TAG]: { at: new Date().toISOString(), n: 0 } }, grants: {} } }) } } });

// The page, and the widget in it: written into it, or (from: an address) fetched by the loader that INSTALLATION.md gives.
function page(extra, from, change) {
    let script = fs.readFileSync(path.join(ROOT, 'AttendanceTimeCheckerPlus.js'), 'utf8');
    const end = script.lastIndexOf('})();');
    const probe = `
    window.__rg = { gameMods, rgMedal, collectGameModeBests, ACHIEVEMENTS, awardGameXP, setBoard(a) { leaderboardData = a; }, get xp() { return userXP; }, get currentGame() { return currentGame; }, get prefs() { return userPreferences; }, applyPreferences };
`;
    script = script.slice(0, end) + probe + (extra || '') + script.slice(end); if (change) script = change(script);
    const run = from ? `(async () => { const url = "${from}?v=" + Date.now(); const res = await fetch(url); const code = await res.text(); eval(code); })();` : script.replace(/<\/script/gi, '<\\/script');
    page.script = script; return `<!doctype html><html><head><meta charset="utf-8"><title>Attendance</title></head>
<style>body { margin: 0; background: #1b1d2a; } @media (prefers-color-scheme: light) { body { background: #eef1f6; } }</style>
<body><div class="main-attendance-table"><table><tbody id="rows"></tbody></table></div>
<script>(function () { const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' })), h = now.getHours(); if (h < 5) now.setDate(now.getDate() - 1);    // at night: yesterday's evening shift
const d = String(now.getMonth() + 1).padStart(2, '0') + '/' + String(now.getDate()).padStart(2, '0') + '/' + now.getFullYear();
document.getElementById('rows').innerHTML = '<tr><td>1</td><td>' + d + '</td><td>Mon</td><td>' + (h < 5 ? '18' : h < 9 ? '05' : '09') + ':00:00</td><td>In</td></tr>'; })();
window.$ = sel => ({ before: el => { const t = document.querySelector(sel); if (t) t.parentNode.insertBefore(el, t); } });</script>
<script>localStorage.setItem("atc_games_secret", "${SECRET}"); localStorage.setItem("atc_games_ok", String(Date.now() + 864e5));</script>
<script>${run}</script></body></html>`;
}

// Inside ATCRange.js: gone with it, and there again with the next copy.
const INSIDE = 'if (window.__rg) Object.assign(window.__rg, { S: rgS, rgPlay, rgPause, rgMenu, rgEnd, rgShown, rgWake, sndS });\n';
// Headless Chrome on the stand-in portal, the real userscript loaded: { send, ev, errors, proc, ws, bail }.
// Keystorm's run and tools/page-perf.js boot through this too; gpu: true keeps the GPU (real compositing, canvas and WebGL).
// from: the address the published loader fetches the widget from (else it is written into the page); probe: code inside the widget; inside: { pool, aim } inside the games' files; files: (url) => text, or a number to answer with, in place of the real ones; script, html: the widget's source and the page, changed as you like; through: addresses that may go to the net (web fonts).
async function boot(opts) {
    const gpu = opts && opts.gpu;
    const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'aim-host-'));
    // Chrome must be dead before its profile can go (Windows keeps the files locked): kill it synchronously.
    process.on('exit', () => { try { require('child_process').execSync('taskkill /pid ' + proc.pid + ' /T /F', { stdio: 'ignore' }); } catch (_) {} try { fs.rmSync(prof, { recursive: true, force: true }); } catch (_) {} });
    const proc = spawn(CHROME, ['--headless=new', ...(gpu ? ['--enable-gpu-rasterization', '--ignore-gpu-blocklist'] : ['--disable-gpu']), '--mute-audio', '--remote-debugging-port=0', '--user-data-dir=' + prof,
        // The stand-in portal has no address, so Chrome takes it for a public page and keeps it from this PC's own server; the real one is on the office network.
        '--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessChecksWebSockets', '--no-first-run', '--no-default-browser-check', '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore' });
    const bail = setTimeout(() => { console.log('✗ TIMEOUT'); try { proc.kill(); } catch (_) {} process.exit(2); }, 300000);
    // Port 0: a free one of Chrome's own choice, written into its profile. Two suites that drew the same number shared one browser.
    let target;
    for (let i = 0; i < 80 && !target; i++) { await sleep(200); try { const port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0].trim(); target = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find(t => t.type === 'page'); } catch (_) {} }
    if (!target) { console.log('✗ Chrome did not start'); process.exit(2); }
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener('open', r));
    let id = 0;
    const pending = {}, errors = [], own = page(opts && opts.probe, opts && opts.from, opts && opts.script), html = opts && opts.html ? opts.html(own) : own;
    // A suite still waiting for an answer when the browser goes would wait for ever; one that is done may close it as it likes.
    const gone = () => { console.log('✗ the browser went away'); process.exit(2); };
    const send = (method, params) => new Promise(r => { if (ws.readyState !== 1) gone(); const n = ++id; pending[n] = r; r.for = method; ws.send(JSON.stringify({ id: n, method, params })); });
    ws.addEventListener('close', () => { if (Object.values(pending).some(r => r.for.startsWith('Runtime.'))) gone(); });
    ws.addEventListener('message', e => {
        const m = JSON.parse(e.data);
        if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; return; }
        if (m.method === 'Fetch.requestPaused') {
            const u = m.params.request.url, rid = m.params.requestId;
            if (u.startsWith('https://globalportal.mtbc.com/')) send('Fetch.fulfillRequest', { requestId: rid, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }], body: Buffer.from(html).toString('base64') });
            else if (u.startsWith('https://api.github.com/gists/')) {
                const cors = [{ name: 'Access-Control-Allow-Origin', value: 'https://globalportal.mtbc.com' }, { name: 'Access-Control-Allow-Headers', value: 'Authorization, Accept' }, { name: 'Access-Control-Allow-Methods', value: 'GET, OPTIONS' }];
                if (m.params.request.method === 'OPTIONS') send('Fetch.fulfillRequest', { requestId: rid, responseCode: 204, responseHeaders: cors });
                else send('Fetch.fulfillRequest', { requestId: rid, responseCode: 200, responseHeaders: cors.concat([{ name: 'Content-Type', value: 'application/json' }]), body: Buffer.from(registry()).toString('base64') });
            } else if (opts && opts.through && opts.through.test(u)) send('Fetch.continueRequest', { requestId: rid });
            else {
                const own = opts && opts.from && u.startsWith(opts.from) ? page.script : opts && opts.files && opts.files(u), text = own === undefined || own === null || own === false ? serve(u, Object.assign({ aim: INSIDE }, opts && opts.inside)) : own;
                if (text === null) send('Fetch.failRequest', { requestId: rid, errorReason: 'BlockedByClient' });
                else send('Fetch.fulfillRequest', { requestId: rid, responseCode: typeof text === 'number' ? text : 200, responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Content-Type', value: 'text/plain; charset=utf-8' }], body: Buffer.from(String(text)).toString('base64') });
            }
        }
        if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    });
    await send('Runtime.enable'); await send('Page.enable');
    await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    await send('Page.navigate', { url: PORTAL });
    const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(x.slice(0, 90) + ': ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text)); return r.result?.result?.value; };
    return { send, ev, errors, proc, ws, bail };
}

async function main() {
    fs.mkdirSync(OUT, { recursive: true });
    const { send, ev, errors, proc, ws, bail } = await boot({ gpu: true });
    let pass = 0, fail = 0;
    const ok = (n, c, d) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (d !== undefined ? ' — ' + JSON.stringify(d) : '')); } }, head = t => console.log('\n── ' + t);
    const waitFor = async (x, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 6000)) { if (await ev(x)) return true; await sleep(60); } return false; };
    const rect = sel => ev('(() => { const e = document.querySelector(' + JSON.stringify(sel) + '); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; })()');
    const shot = async (name, sel) => { const r = await rect(sel || '.snake-game-container'); if (!r) return; const p = await send('Page.captureScreenshot', { format: 'png', clip: { x: r[0], y: r[1], width: r[2], height: r[3], scale: 1 } }); fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(p.result.data, 'base64')); };
    const mouse = (type, x, y, button) => send('Input.dispatchMouseEvent', { type, x, y, button: button || 'none', buttons: button ? 1 : 0, clickCount: button ? 1 : 0 });
    const clickOn = async (sel, button) => { const r = await rect(sel); if (!r) throw new Error('no ' + sel); const x = r[0] + r[2] / 2, y = r[1] + r[3] / 2; await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, button || 'left'); await mouse('mouseReleased', x, y, button || 'left'); };
    const VK = { Escape: 27, Space: 32, Enter: 13, ArrowDown: 40, ArrowUp: 38 }, press = async (code, up = true, down = true) => { const key = code === 'Space' ? ' ' : code.replace(/^Key/, '').toLowerCase().replace(/^(escape|enter|arrow)/, m => m[0].toUpperCase() + m.slice(1)).replace('Arrowd', 'ArrowD').replace('Arrowu', 'ArrowU'), o = { code, key, windowsVirtualKeyCode: VK[code] || code.charCodeAt(code.length - 1) }; if (down) await send('Input.dispatchKeyEvent', Object.assign({ type: 'keyDown' }, o)); if (up) await send('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp' }, o)); };
    // Headless grants no mouse lock: the probe says it did. aim: at the nearest board up; the shot is a real click.
    const lock = () => ev('(() => { const S = window.__rg.S; clearTimeout(S.relock); S.locked = true; S.last = 0; window.__rg.rgWake(); return true; })()');
    const aim = h => ev('(() => { const S = window.__rg.S, r = S.run, t = r.w.targets.filter(t => t.st === "up" && !t.no && t.up > 0.5).sort((a, b) => Math.hypot(a.x - r.x, a.y - r.y) - Math.hypot(b.x - r.x, b.y - r.y))[0]; if (!t) return false; const dx = t.x - r.x, dy = t.y - r.y; r.yaw = Math.atan2(dx, dy); r.pitch = Math.atan2(t.z + ' + (h ? 1.02 : 0.45) + ' - 1.62, Math.hypot(dx, dy)); r.vx = r.vy = 0; S.ads = true; r.ads = 1; r.bloom = 0; return true; })()');
    const S = 'window.__rg.S';

    head('the panel');
    ok('the widget renders', await waitFor("!!document.getElementById('aim-root') && typeof window.switchGame === 'function'", 20000));
    await ev("window.switchGame('aim')");
    ok('the range opens', await waitFor("!!document.querySelector('#aim-root .rg-hud') && window.__rg.currentGame === 'aim'"));
    ok('…named Shooting Range, in the title and on its button', (await ev("document.getElementById('game-title').textContent + '|' + document.getElementById('game-switch-aim').title")).split('|').every(t => /Shooting Range/.test(t)));
    ok('the hall is built and lit in the background', await waitFor('!!' + S + ' && ' + S + '.lit >= 1', 8000), await ev('({ G: !!' + S + '.G, at: ' + S + '.G && ' + S + '.G.at, lit: ' + S + '.lit })'));
    ok('six things to shoot, one picked', await ev("document.querySelectorAll('.rg-row').length === 6 && document.querySelectorAll('.rg-row[aria-selected=\"true\"]').length === 1"));
    await sleep(80); const idle0 = await ev(S + '.raf'); await sleep(300);
    ok('the menu asks for no frames once drawn', await ev(S + '.raf === 0'), idle0);
    await shot('1-menu');
    await clickOn('.rg-row[data-pick="loop"]');
    ok('a click picks a course, and the picture follows', await ev(S + ".pick === 'loop'") && await waitFor(S + ".G.at === 'loop' && " + S + '.lit >= 1'));
    await press('ArrowUp'); ok('so do the arrow keys', await ev(S + ".pick === 'alley'"));

    head('a course');
    await waitFor(S + ".G.at === 'alley'"); await press('Space');
    ok('Space starts it, on a count of three', await ev(S + ".state === 'run' && " + S + ".run.phase === 'ready'"));
    await sleep(250); ok('it waits for the mouse', await ev(S + '.run.count === 3 && !' + S + '.locked'));
    await lock(); await sleep(900); await shot('2-count');
    ok('the run starts', await waitFor(S + ".run.phase === 'run'", 5000)); await ev(S + '.flown = ' + S + '.fly');
    const y0 = await ev(S + '.run.y'); await press('KeyW', false); await sleep(500); await press('KeyW', true, false);
    const y1 = await ev(S + '.run.y'); ok('W walks forward', y1 > y0 + 0.8, [y0, y1]);
    await press('ArrowUp', false); await sleep(120); ok('…and the page behind does not scroll or change game', await ev("window.scrollY === 0 && window.__rg.currentGame === 'aim'")); await press('ArrowUp', true, false);
    await waitFor(S + '.run.w.targets.some(t => t.st === "up" && t.up > 0.9)');
    ok('the wheel does not scroll the page mid-run', await ev("!document.querySelector('.rg-view').dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }))"));
    // The mouse is brought over the view first: locked, its way there would turn the aim.
    const over = await ev("(() => { const b = document.querySelector('.rg-view').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })()"), was = await ev(S + '.run.pitch'); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: over[0], y: over[1] }); await sleep(40); console.log('    (the way there turns the view by ' + (57.3 * (await ev(S + '.run.pitch') - was)).toFixed(1) + '° up or down)');
    await aim(true); await sleep(60); await clickOn('.rg-view'); await sleep(40); await shot('3-shot');
    const a = await ev('({ h: ' + S + '.run.hits, n: ' + S + '.run.shots, a: ' + S + '.run.ammo, heads: ' + S + '.run.heads })'); ok('a click shoots what is in the sights, in the head', a.h === 1 && a.n === 1 && a.a === 14 && a.heads === 1, a);
    await ev(S + '.ads = false'); await press('KeyR'); await sleep(120); ok('R reloads', await ev(S + '.run.reload > 0')); await shot('4-reload');
    await press('Escape'); ok('Esc pauses', await ev(S + ".paused && document.querySelector('.rg-hud').dataset.state === 'pause'")); await sleep(80);
    const c0 = await ev(S + '.run.clock'); await shot('5-paused'); await sleep(300); ok('…and the clock stands still', await ev(S + '.run.clock') === c0);
    await press('Space'); await lock(); ok('Space goes on', await waitFor('!' + S + '.paused && ' + S + '.run.clock > ' + c0, 2000), await ev('({ paused: ' + S + '.paused, locked: ' + S + '.locked, phase: ' + S + '.run.phase, on: ' + S + '.run.clock - ' + c0 + ' })'));
    const xp0 = await ev('window.__rg.xp.totalXP');
    await ev('(() => { const r = ' + S + ".run, t = r.w.targets.filter(t => !t.no); t.forEach((q, i) => { if (q.st !== 'hit' && i < t.length - 1) { q.st = 'hit'; r.hits++; r.shots++; } }); r.clock = 22; window.__rg.rgEnd(r); return 1; })()");
    ok('the end shows the result', await waitFor(S + ".state === 'done' && !!document.querySelector('.rg-big')", 2000)); await ev("document.querySelector('.rg-btns [data-act=\"play\"]').click()"); ok('…and a click still in the air does not start another', await ev(S + ".state === 'done'")); await sleep(650); await shot('6-result');
    const res = await ev('({ v: ' + S + '.res.value, medal: ' + S + '.res.medal, best: ' + S + ".res.best, text: document.querySelector('.rg-big').textContent, saved: JSON.parse(localStorage.getItem('rangeBests') || '{}'), gmb: window.__rg.collectGameModeBests()['reflex:rangeAlleyWide'] })");
    ok('22.00 s, less a head, plus one left standing: 24.50 s, silver, a new best', res.v === 24500 && res.medal === 2 && res.best && /24\.50/.test(res.text), res);
    ok('…kept, and in what the team board gets', res.saved.alley === 24500 && res.gmb === 24500, res);
    ok('…and paid', await ev('window.__rg.xp.totalXP') === xp0 + 80, [xp0, await ev('window.__rg.xp.totalXP')]);
    ok('the header shows the best in seconds', /24\.50 s/.test(await ev("document.getElementById('aim-lb-btn').textContent")), await ev("document.getElementById('aim-lb-btn').textContent"));

    head('the board');
    await ev("window.__rg.setBoard([{ clientId: 'a', displayName: 'Slow', gameModeBests: { 'reflex:rangeAlleyWide': 21340, 'aim:rangeLine': 900 } }, { clientId: 'b', displayName: 'Quick', gameModeBests: { 'reflex:rangeAlleyWide': 11050, 'aim:rangeLine': 2400 } }, { clientId: 'd', displayName: 'Small course only', gameModeBests: { 'reflex:rangeAlley': 9000 } }, { clientId: 'c', displayName: 'AimLab only', gameBests: { aim: 500 }, gameModeBests: { 'aim:chaos': 500 } }]), window.openGameLeaderboard('aim')");
    await sleep(200); const lb = await ev("({ tabs: [...document.querySelectorAll('#game-lb-overlay .game-lb-tab')].map(t => t.textContent.replace('•', '').trim()), on: document.querySelector('#game-lb-overlay .game-lb-tab.is-active').textContent, rows: [...document.querySelectorAll('#game-lb-overlay .lb-board-table tr')].map(r => r.textContent.replace(/\\s+/g, ' ').trim()) })");
    ok('eleven tabs, on the course being shot', lb.tabs.length === 11 && /Alley/.test(lb.on), lb); ok('the quickest first, in seconds; no AimLab score among them, nor a time from the small courses', lb.rows.length === 2 && /Quick 11\.05 s/.test(lb.rows[0]) && /Slow 21\.34 s/.test(lb.rows[1]), lb.rows); await shot('7-board');
    await ev("window.setGameLeaderboardMode('line')"); ok('the firing line ranks the most points first', /Quick 2,400 pts/.test(await ev("document.querySelector('#game-lb-overlay .lb-board-table tr').textContent.replace(/\\s+/g, ' ')")));
    await ev('window.closeGameLeaderboard()');

    head('the firing line and the quick draw');
    await press('Escape'); ok('Esc goes back to the menu', await ev(S + ".state === 'menu'"));
    await clickOn('.rg-row[data-pick="line"]'); await waitFor(S + ".G.at === 'line'"); await clickOn('[data-act="play"]'); await lock(); await ev(S + '.run.count = 0.05'); await waitFor(S + '.run.w.targets.some(t => t.up > 0.8 && !t.no)');
    for (let i = 0; i < 4; i++) { await waitFor(S + '.run.w.targets.some(t => t.st === "up" && t.up > 0.6 && !t.no)', 3000); await aim(i % 2); await sleep(40); await clickOn('.rg-view'); await sleep(170); }
    const l = await ev('({ hits: ' + S + '.run.hits, score: ' + S + '.run.score, streak: ' + S + '.run.streak })'); ok('boards come up and pay', l.hits >= 3 && l.score > 30, l); await shot('8-line');
    await ev(S + '.run.clock = 59.8'); ok('a minute ends it', await waitFor(S + ".state === 'done'", 3000)); ok('…and is kept as points', await ev("JSON.parse(localStorage.getItem('rangeBests')).line === " + S + '.res.value && ' + S + '.res.value > 0'));
    // The long range: the tunnel, a scope on the right button, two rifles.
    await press('KeyN'); ok('N goes on to the long range', await ev(S + ".run.id === 'long'") && await waitFor(S + ".G.at === 'long' && " + S + '.lit >= 1', 9000)); await lock(); await ev(S + '.run.count = 0.05'); await waitFor(S + ".run.phase === 'run' && " + S + '.raise === 1'); await sleep(200); await shot('8b-long'); ok('…in the tunnel\'s sound', await ev("window.__rg.sndS.scene === 'tunnel'"));
    await ev(S + '.ads = true'); ok('the scope comes up', await waitFor(S + '.run.ads > 0.95', 2000)); await waitFor(S + '.run.w.targets.some(t => t.st === "up" && t.up > 0.9 && !t.no)', 4000);
    const far = await ev('(() => { const r = ' + S + '.run, t = r.w.targets.filter(t => t.st === "up" && !t.no).sort((a, b) => b.y - a.y)[0], l = t.y - r.y; r.yaw = Math.atan2(t.x - r.x, l) - r.sway[0]; r.pitch = Math.atan2(t.z + 1.02 - 1.62, l) - r.sway[1]; return Math.round(l); })()'); await sleep(30); await shot('8c-scope'); await clickOn('.rg-view'); ok('a shot through it hits', await waitFor(S + '.run.hits === 1', 500), [far, await ev(S + '.run.shots')]);
    await press('Digit2'); ok('2 takes the other rifle', await waitFor(S + ".run.arm === 'lynx' && " + S + '.run.ammo === 5', 500)); await waitFor(S + '.raise === 1'); await ev(S + '.ads = false'); await sleep(500); await shot('8d-lynx');
    await ev(S + '.run.clock = 74.8'); ok('75 seconds end it, kept as points', await waitFor(S + ".state === 'done'", 3000) && await ev("JSON.parse(localStorage.getItem('rangeBests')).long === " + S + '.res.value && ' + S + '.res.value > 0')); ok('…and the rifle is remembered', await ev("JSON.parse(localStorage.getItem('rangeSettings')).arm === 'lynx'"));
    await press('KeyN'); ok('N goes on to the quick draw', await ev(S + ".run.mode === 'draw'")); await lock(); await ev(S + '.run.count = 0.05'); await waitFor(S + ".run.phase === 'run'"); await sleep(120);
    await clickOn('.rg-view'); ok('a shot before the board is a false start', await ev(S + '.run.fs === 1'));
    for (let i = 0; i < 5; i++) { await waitFor(S + ".run.draw === 'wait'", 4000); await ev(S + '.run.until = ' + S + '.run.t'); await waitFor(S + ".run.draw === 'go'", 2000); await aim(false); await sleep(130); await clickOn('.rg-view'); await waitFor(S + '.run.times.length > ' + i + ' || ' + S + ".state === 'done'", 2000); }
    ok('five draws end it', await waitFor(S + ".state === 'done'", 4000)); const d = await ev('({ t: ' + S + '.run.times, v: ' + S + '.res.value })'); ok('…timed from the frame that showed the board', d.t.length === 5 && d.t.every(v => v > 100 && v < 1200) && d.v === Math.round(d.t.reduce((a, b) => a + b, 0) / 5), d); await shot('9-draw');

    head('settings, Max, themes');
    await press('Escape'); await clickOn('[data-act="set"]'); ok('the settings open', await ev("!!document.querySelector('.rg-sheet')")); await shot('10-settings');
    await ev("(() => { const i = document.querySelector('[data-set=\"sens\"]'); i.value = 2.5; i.dispatchEvent(new Event('input', { bubbles: true })); })()"); ok('a change is kept', await ev("JSON.parse(localStorage.getItem('rangeSettings')).sens === 2.5")); await press('Escape'); ok('Esc closes them', await ev("!document.querySelector('.rg-sheet')"));
    await clickOn('[data-act="max"]'); await sleep(450); const m = await ev("(() => { const p = document.querySelector('.rg-max-panel'), b = p && p.getBoundingClientRect(); return p && { in: p.contains(document.querySelector('.rg-hud')), w: b.width, h: b.height, W: " + S + '.W }; })()'); ok('Max opens as large as the window allows', m && m.in && m.w > 1300 && m.h > 900 && Math.abs(m.W - m.w) < 2, m); await shot('11-max', '.rg-max-panel');
    await ev("(() => { const P = window.__rg.prefs; window.__was = P.displayTheme; P.displayTheme = 'retro-futuristic'; window.__rg.applyPreferences(); return 1; })()"); await sleep(400); ok('Cyberpunk gives it its own face, in Max too', /Share Tech/.test(await ev(S + '.tok.font')), await ev(S + '.tok')); await shot('12-max-cyber', '.rg-max-panel');
    await press('Escape'); await sleep(400); ok('Esc leaves Max, and the game goes home', await ev("!document.querySelector('.rg-max-panel') && !!document.querySelector('#aim-root .rg-hud')")); await shot('13-cyber');
    await ev("(() => { window.__rg.prefs.displayTheme = window.__was; window.__rg.applyPreferences(); return 1; })()");

    head('a graphics driver reset');
    await ev("(() => { const S = " + S + "; window.__lose = S.G.gl.getExtension('WEBGL_lose_context'); window.__lose.loseContext(); return 1; })()"); await sleep(150); ok('the menu lives through it', await ev(S + ".G.lost && !!document.querySelector('.rg-row')"));
    await ev('window.__lose.restoreContext()'); ok('…and the hall comes back by itself', await waitFor('!' + S + ".G.lost && " + S + ".G.at === 'line' && " + S + '.raf === 0', 6000), await ev('({ at: ' + S + '.G.at, want: ' + S + '.G.want, todo: ' + S + '.G.todo.length })')); await sleep(100); await shot('14-restored');

    head('leaving');
    await ev("window.__rg.rgPlay('depot')"); await lock(); await sleep(150); ok('a run has the hall\'s sound', await ev("window.__rg.sndS.scene === 'range'"));
    await ev("window.switchGame('snake')"); await sleep(200); ok('leaving mid-run drops it, its sound and its frames', await ev('!' + S + '.on && ' + S + ".run === null && window.__rg.sndS.scene === '' && " + S + '.raf === 0'));
    await ev("window.switchGame('aim')"); ok('coming back opens the menu', await waitFor("!!window.__rg.gameMods.aim && " + S + ".on && " + S + ".state === 'menu' && " + S + '.lit >= 1'));
    ok('AimLab\'s badges are retired, the range has seven', await ev("(() => { const A = window.__rg.ACHIEVEMENTS; return ['sharpshooter', 'lightning', 'aimSprinter', 'aimSurvivor', 'aimGiantSlayer', 'aimCampaigner'].every(k => A[k].retired) && Object.keys(A).filter(k => /^range/.test(k) && !A[k].retired).length === 7; })()"));
    ok('no page errors', errors.length === 0, errors.slice(0, 5));

    console.log(`\n${fail ? '✗' : '✓'} ${pass} passed, ${fail} failed · PNGs in ${OUT}`);
    clearTimeout(bail); try { ws.close(); proc.kill(); } catch (_) {}
    process.exit(fail ? 1 : 0);
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(2); });
module.exports = { boot, sleep, INSIDE };
