// Ludo's UI in the REAL widget, in headless Chrome with real fonts: no text may leave its box.
//   "C:/Program Files/nodejs/node.exe" ludo-dev/ui-browser.js [outDir] [--scheme=dark|light] [--width=1400]
//
// Every theme, dark and light, docked and in Max, with worst-case names, messages and errors.
// Canvas: each fillText is measured against the box drawn under it, the canvas and its neighbours.
// DOM: each text node against its control, the panel and its siblings. Nothing leaves the machine:
// the portal's page is a stand-in; Google's fonts are fetched once by curl and kept in %TEMP%, and
// every other request fails. Needs Node 22 and Chrome or Edge.
const { spawn, execSync, execFile } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
if (typeof WebSocket !== 'function') { console.log('\n  SKIP ui-browser — needs Node 22 (WebSocket), found ' + process.versions.node + '\n'); process.exit(0); }

const ROOT = path.join(__dirname, '..');
const arg = (k, d) => (process.argv.find(a => a.startsWith('--' + k + '=')) || '=' + d).split('=')[1];
const SCHEMES = arg('scheme', 'dark,light').split(','), WIDTH = +arg('width', 1400);
const OUT = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(os.tmpdir(), 'ludo-ui'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SECRET = '5eed'.repeat(16), TAG = require('crypto').createHash('sha256').update(SECRET).digest('hex').slice(0, 32);
const registry = JSON.stringify({ files: { 'attendance_widget_registry.json': { content: JSON.stringify({ lastUpdated: new Date().toISOString(), players: [], gamesUnlock: { n: 1, tags: { [TAG]: { at: new Date().toISOString(), n: 0 } }, grants: {} } }) } } });

// The widget's own web fonts: a fallback's widths would prove nothing.
const FONTS = path.join(os.tmpdir(), 'ludo-ui-fonts');
const font = u => new Promise(r => {
    const f = path.join(FONTS, require('crypto').createHash('sha1').update(u).digest('hex'));
    if (fs.existsSync(f)) return r(fs.readFileSync(f));
    fs.mkdirSync(FONTS, { recursive: true });
    execFile('curl', ['-sSf', '-m', '20', '-A', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', u], { encoding: 'buffer', maxBuffer: 1 << 25 }, (e, out) => { if (e) return r(null); fs.writeFileSync(f, out); r(out); });
});

// Runs inside the userscript's closure (test only).
const PROBE = `
    window.__ludo = (() => {
        const W = LUDO_CANVAS_W, H = LUDO_CANVAS_H;
        let boxes = [], texts = [], on = false, docked = '';
        const box0 = ludoBox;
        ludoBox = function (ctx, x, y, w, h) { if (on) boxes.push({ x, y, w, h }); return box0.apply(this, arguments); };
        const fill0 = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (t, x, y) {
            if (on && this.canvas.id === 'ludo-canvas') {
                const m = this.measureText(t), s = this.canvas.width / W, T = this.getTransform(), X = (T.a * x + T.e) / s, Y = (T.d * y + T.f) / s, k = T.a / s;
                texts.push({ t: String(t), l: X - m.actualBoundingBoxLeft * k, r: X + m.actualBoundingBoxRight * k, u: Y - m.actualBoundingBoxAscent * k, d: Y + m.actualBoundingBoxDescent * k, n: boxes.length });
            }
            return fill0.apply(this, arguments);
        };
        function canvas() {
            boxes = []; texts = []; on = true;
            try { ludoRender(); } finally { on = false; }
            const bad = [], q = v => Math.round(v * 10) / 10;
            texts.forEach(t => {
                if (t.r <= t.l) return;
                const cx = (t.l + t.r) / 2, cy = (t.u + t.d) / 2;
                if (t.l < 0 || t.r > W || t.u < 0 || t.d > H) bad.push('off canvas: ' + t.t + ' [' + q(t.l) + '..' + q(t.r) + ']');
                if (/^\\d$/.test(t.t)) return;                       // a stack badge sits on a pawn
                // The last box drawn before it that holds its start.
                t.b = boxes.slice(0, t.n).filter(b => t.l + 1 >= b.x && t.l + 1 <= b.x + b.w && cy >= b.y && cy <= b.y + b.h).pop();
                if (!t.b) bad.push('in no box: ' + t.t);
                else if (t.l < t.b.x + 2 || t.r > t.b.x + t.b.w - 2 || t.u < t.b.y + 1 || t.d > t.b.y + t.b.h - 1) bad.push('spills: ' + t.t + ' [' + q(t.l) + '..' + q(t.r) + '] of [' + q(t.b.x) + '..' + q(t.b.x + t.b.w) + ']');
            });
            texts.forEach((a, i) => texts.slice(i + 1).forEach(b => {
                if (ludoBanner && (a.t === texts[texts.length - 1].t || b.t === texts[texts.length - 1].t)) return;    // the banner lies over the board
                if (a.b && b.b && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.u < b.d - 0.5 && b.u < a.d - 0.5) bad.push('overlap: ' + a.t + ' / ' + b.t);
            }));
            return { bad, n: texts.length };
        }
        function dom() {
            const bad = [], root = document.getElementById('ludo-root'), sheet = document.getElementById('ludo-sheet');
            const vis = e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
            const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className).split(' ').join('.'));
            const R = root.getBoundingClientRect(), S = sheet.getBoundingClientRect(), open = vis(sheet);
            let n = 0;
            const board = document.getElementById('ludo-scoreboard'), hosts = [root].concat(root.closest('.ludo-max') ? [] : [board]);
            hosts.forEach(h => {
                if (!vis(h)) { bad.push('not shown: ' + name(h)); return; }
                const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
                for (let t; (t = w.nextNode());) {
                    if (!t.nodeValue.trim() || !vis(t.parentElement)) continue;
                    n++;
                    const g = document.createRange(); g.selectNodeContents(t);
                    const r = g.getBoundingClientRect(), box = t.parentElement.closest('button, li, .snake-score, p, .ludo-sheet-head, .ludo-row, .ludo-sheet') || h, b = box.getBoundingClientRect();
                    if (getComputedStyle(t.parentElement).textOverflow === 'ellipsis' ? r.top < b.top - 2 || r.bottom > b.bottom + 2 : r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 2 || r.bottom > b.bottom + 2) bad.push('spills ' + name(box) + ': ' + t.nodeValue.trim().slice(0, 40) + ' ' + [r.left - b.left, r.right - b.right, r.top - b.top, r.bottom - b.bottom].map(Math.round));
                    const cut = getComputedStyle(t.parentElement).textOverflow === 'ellipsis' && t.parentElement.scrollWidth > t.parentElement.clientWidth;
                    if (cut && /^(Your turn|Press Play)$/.test(t.nodeValue)) bad.push('cut short: ' + t.nodeValue);
                    const o = h.getBoundingClientRect();
                    if (!cut && (r.left < o.left - 1 || r.right > o.right + 1)) bad.push('outside ' + name(h) + ': ' + t.nodeValue.trim().slice(0, 40));
                    if (box.tagName === 'BUTTON' && [...g.getClientRects()].some(q => q.top > r.top + 6)) bad.push('wraps: ' + t.nodeValue.trim().slice(0, 40));
                }
                [...h.querySelectorAll('button, li, p, .snake-score, .ludo-seg')].filter(vis).forEach(e => { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && getComputedStyle(e).textOverflow !== 'ellipsis') bad.push('clipped ' + name(e) + ': ' + e.textContent.trim().slice(0, 40) + ' ' + e.scrollWidth + '>' + e.clientWidth); });
                // Neighbours never overlap.
                [...h.querySelectorAll('.snake-controls, .ludo-seg, .ludo-react, .ludo-sheet')].concat(h === board ? [board] : []).filter(vis).forEach(p => {
                    const k = [...p.children].filter(vis).map(e => [e, e.getBoundingClientRect()]);
                    k.forEach(([e, a], i) => { const x = k[i + 1]; if (x && a.left < x[1].right - 1 && x[1].left < a.right - 1 && a.top < x[1].bottom - 1 && x[1].top < a.bottom - 1) bad.push('overlap in ' + name(p) + ': ' + name(e) + ' / ' + name(x[0])); });
                });
            });
            // The header: the title whole, the score line inside it, and clear of each other.
            if (!root.closest('.ludo-max')) {
                const t = document.getElementById('game-title'), a = t.getBoundingClientRect(), b = board.getBoundingClientRect(), hd = t.parentElement.getBoundingClientRect();
                if (t.scrollWidth > t.clientWidth + 1) bad.push('the title is cut: ' + t.clientWidth + ' of ' + t.scrollWidth);
                if (b.left < a.right - 1 || b.right > hd.right + 1) bad.push('the score line leaves the header');
            } else if (getComputedStyle(sheet).fontFamily !== docked) bad.push('Max has another font: ' + getComputedStyle(sheet).fontFamily);
            if (open !== (getComputedStyle(document.getElementById('ludo-canvas')).visibility === 'hidden')) bad.push(open ? 'the board shows through the menu' : 'the board is hidden');
            if (getComputedStyle(document.getElementById('ludo-mode-btn')).position !== 'relative') bad.push('the tables dot is not on its button');
            // Starting a game never needs a scroll; long lists of tables may.
            const go = open && !root.closest('.ludo-max') && [...sheet.querySelectorAll('[data-l="go"], [data-l="connect"]')][0];
            if (go && go.getBoundingClientRect().bottom > S.bottom) bad.push('below the fold: ' + go.textContent);
            if (open && sheet.scrollWidth > sheet.clientWidth + 1) bad.push('the menu scrolls sideways');
            return { bad, n, scrolls: open && sheet.scrollHeight > sheet.clientHeight + 1 ? sheet.scrollHeight - sheet.clientHeight : 0, w: Math.round(R.width) };
        }
        // Common names stay whole on a player's label, the current player's bold included.
        function names() {
            reset(); net(4, 0); ludoBanner = null;
            ['Muhammad Abdul-Rahman', 'Hassan Nasir', 'Ayesha Khan', 'Abdullah'].forEach((n, i) => { ludoRoom.seats[i].name = n; });
            canvas();
            return ['Muhammad', 'Hassan', 'Ayesha', 'Abdullah'].filter(n => !texts.some(t => t.t.indexOf(n) === 0));
        }
        const seats = (names, st) => names.map((x, i) => ({ name: x, state: (st || {})[i] || 'here', human: true }));
        const LONG = ['WWWWWWWWWWWWWWWWWWWWWWWW', 'Muhammad Abdul-Rahman Kh', '\\u0645\\u062d\\u0645\\u062f \\u0639\\u0628\\u062f\\u0627\\u0644\\u0644\\u0647 \\u062e\\u0627\\u0646', 'Zoë 😂😂😂😂😂😂😂😂😂😂'];
        const rules = { blocks: false, blockPassing: false, threeSixes: false, exactHome: false, freeRelease: true };
        function reset() {
            ludoMenuOpen(false); ludoRoom = null; ludoNet.table = null; ludoNet.tables = null; ludoNet.note = ''; ludoNet.said = {}; ludoNet.log = []; ludoNet.at = 0;
            poolNet.state = 'off'; poolNet.err = ''; poolNet.lobby = []; poolNet.wanted = false; poolNet.hold = false; poolNet.servers = null; poolNet.registry = async () => null;
            userPreferences.ludoRotation = 0; ludoSetMode('cpu2'); resetLudoGame();
        }
        function net(size, you, st) {
            const m = { a: 'table', id: 'ui' + Math.random(), n: 1, live: true, size, host: 0, you, seats: seats(LONG.slice(0, size), st), rules, log: [] };
            ludoNetOn(m);
            return m;
        }
        const menu = tab => { ludoMenuOpen(true); ludoMenuAct('tab:' + tab); };
        const up = () => { poolNet.state = 'open'; };
        const STATES = {
            start2: () => {}, start3: () => { ludoSetMode('cpu3'); resetLudoGame(); }, start4: () => { ludoSetMode('pvp4'); resetLudoGame(); },
            cpus: () => { ludoSetMode('cpu4'); resetLudoGame(); startLudoGame(); ludoCpuTier = 'normal'; ludoBanner = { text: 'Rolled 6, 6, 5 — no moves', tone: 'info', ttl: 1400 }; updateLudoScoreboard(); },
            onlineAway: () => { net(4, 0, { 1: 'away', 2: 'away', 3: 'away' }); [0, 1, 2, 3].forEach(i => { ludoNet.said[i] = { text: 'W'.repeat(30), at: Date.now() + 1e6 }; }); ludoBanner = { text: LONG[0] + ' starts', tone: 'info', ttl: 1400 }; updateLudoScoreboard(); },
            onlineMeAway: () => { net(4, 1, { 0: 'away' }); ludoBanner = null; [2, 3].forEach(i => { ludoNet.said[i] = { text: 'GG', at: Date.now() + 1e6 }; }); },
            overOnline: () => { net(4, 1); ludoBanner = null; ludoPlacements = [0, 3, 1]; ludoPhase = 'over'; updateLudoScoreboard(); },
            overCpu: () => { ludoSetMode('cpu4'); resetLudoGame(); ludoStarted = true; ludoPlacements = [2, 1, 3]; ludoPhase = 'over'; updateLudoScoreboard(); },
            menuCpu: () => menu('cpu'), menuOneScreen: () => menu('pvp'), menuOffline: () => menu('net'),
            menuError: () => { userPreferences.poolNetServer = 'a-very-long-computer-name.office.example.internal:7777'; poolNet.err = "Can't reach the server. Open https://a-very-long-computer-name.office.example.internal:7777/ once and accept its certificate, then Connect"; menu('net'); },
            menuServers: () => { poolNet.foundAt = Date.now(); poolNet.servers = [['up', 12], ['down', 0], ['checking', 0]].map(([state, players], i) => ({ addr: '172.16.3.13' + i + ':7777', name: 'W'.repeat(24), state, players })); menu('net'); },
            menuNoTables: () => { up(); ludoNet.tables = []; menu('net'); },
            menuTables: () => { up(); document.getElementById('ludo-mode-btn').classList.add('has-table'); ludoNet.tables = LONG.map((h, i) => ({ id: 't' + i, host: h, size: 4, names: [h, 'x'], rules })); ludoNet.note = 'That table has just filled up'; menu('net'); },
            menuWaiting: () => { up(); ludoNet.table = { id: 'w', n: 0, live: false, size: 4, host: 0, you: 0, seats: seats(LONG.slice(0, 3)), rules, log: [] }; ludoMenuOpen(true); },
            menuPlaying: () => { up(); net(4, 0, { 1: 'away', 2: 'cpu' }); ludoMenuOpen(true); },
        };
        return { STATES: Object.keys(STATES), go(k) { reset(); STATES[k](); ludoMenuSync(); }, check: () => ({ canvas: canvas(), dom: dom() }), names, reset,
            theme(t) { userPreferences.displayTheme = t; applyPreferences(); }, max: () => { if (!ludoMaximized) docked = getComputedStyle(document.getElementById('ludo-root')).fontFamily; toggleLudoMaximize(); }, get maxed() { return ludoMaximized; },
            stop() { cancelAnimationFrame(ludoAnimFrame); ludoAnimFrame = null; ludoReadInk(); }, on() { userPreferences.gameModeHidden = true; applyGameMode(); } };
    })();
`;

function page() {
    let s = fs.readFileSync(path.join(ROOT, 'AttendanceTimeCheckerPlus.js'), 'utf8');
    const end = s.lastIndexOf('})();');
    s = s.slice(0, end) + PROBE + s.slice(end);
    return `<!doctype html><html><head><meta charset="utf-8"><title>Attendance</title></head><style>body{margin:0;background:#1b1d2a}@media(prefers-color-scheme:light){body{background:#eef1f6}}</style><body>
<div class="main-attendance-table"><table><tbody id="rows"></tbody></table></div><script>
(() => { const n = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' })), p = v => String(v).padStart(2, '0');
document.getElementById('rows').innerHTML = '<tr><td>1</td><td>' + p(n.getMonth() + 1) + '/' + p(n.getDate()) + '/' + n.getFullYear() + '</td><td>Mon</td><td>09:00:00</td><td>In</td></tr>'; })();
window.$ = q => ({ before: el => { const t = document.querySelector(q); if (t) t.parentNode.insertBefore(el, t); } });
localStorage.setItem('atc_games_secret', '${SECRET}'); localStorage.setItem('atc_games_ok', String(Date.now() + 864e5));
</script><script>${s.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
}

async function main() {
    fs.mkdirSync(OUT, { recursive: true });
    const port = 9750 + Math.floor(Math.random() * 200), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ludo-ui-'));
    const proc = spawn(require('../pool-dev/browser').browserPath(), ['--headless=new', '--disable-gpu', '--remote-debugging-port=' + port, '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore' });
    process.on('exit', () => { try { execSync('taskkill /pid ' + proc.pid + ' /T /F', { stdio: 'ignore' }); } catch (_) {} try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch (_) {} });
    setTimeout(() => { console.log('✗ TIMEOUT'); process.exit(2); }, 100000 * SCHEMES.length).unref();
    let target;
    for (let i = 0; i < 80 && !target; i++) { await sleep(200); try { target = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find(t => t.type === 'page'); } catch (_) {} }
    if (!target) { console.log('✗ Chrome did not start'); process.exit(2); }
    const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
    let id = 0; const pending = {}, errors = [], html = Buffer.from(page()).toString('base64');
    const send = (method, params) => new Promise(r => { const n = ++id; pending[n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
    ws.addEventListener('message', e => {
        const m = JSON.parse(e.data);
        if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; return; }
        if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
        if (m.method !== 'Fetch.requestPaused') return;
        const requestId = m.params.requestId, u = m.params.request.url, cors = [{ name: 'Access-Control-Allow-Origin', value: 'https://globalportal.mtbc.com' }, { name: 'Access-Control-Allow-Headers', value: 'Authorization, Accept' }];
        if (u.startsWith('https://globalportal.mtbc.com/')) send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }], body: html });
        else if (u.startsWith('https://api.github.com/gists/')) send('Fetch.fulfillRequest', { requestId, responseCode: m.params.request.method === 'OPTIONS' ? 204 : 200, responseHeaders: cors.concat([{ name: 'Content-Type', value: 'application/json' }]), body: Buffer.from(m.params.request.method === 'OPTIONS' ? '' : registry).toString('base64') });
        else if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) font(u).then(b => b ? send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Content-Type', value: /googleapis/.test(u) ? 'text/css' : 'font/woff2' }], body: b.toString('base64') }) : send('Fetch.failRequest', { requestId, errorReason: 'Failed' }));
        else send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
    });
    const ev = async e => {
        const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true });
        if (r.result && r.result.exceptionDetails) throw new Error(e.slice(0, 80) + ': ' + ((r.result.exceptionDetails.exception || {}).description || r.result.exceptionDetails.text));
        return r.result && r.result.result ? r.result.result.value : undefined;
    };
    const shot = async (name, sel) => {
        const c = await ev(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return { x: Math.max(0, r.left - 12 + scrollX), y: Math.max(0, r.top - 60 + scrollY), width: r.width + 24, height: r.height + 72, scale: 1 }; })()`);
        const r = await send('Page.captureScreenshot', { format: 'png', clip: c, captureBeyondViewport: true });
        fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64'));
    };
    const frame = () => ev('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))');
    let pass = 0, fail = 0;
    const ok = (name, cond, detail) => { if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail ? ' — ' + detail : '')); } };

    await send('Runtime.enable'); await send('Page.enable'); await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: 'https://globalportal.mtbc.com/#/time-absence/attendence-record' });
    for (let i = 0; i < 60; i++) { await sleep(150); try { if (await ev("!!(window.__ludo && document.getElementById('ludo-root'))")) break; } catch (_) {} }
    await ev("__ludo.on(); window.switchGame('ludo')"); await sleep(500);
    await ev('__ludo.stop()');
    const states = await ev('__ludo.STATES'), scrolls = {};
    console.log('\n── No text outside its box ───────────────────────');
    await ev("Promise.all(['600 12px Sora', '12px \"Share Tech Mono\"', '12px Inter'].map(f => document.fonts.load(f)))");
    ok('the widget\'s own fonts are in (Sora, Share Tech Mono)', await ev("[...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/\"/g, '')).join()").then(s => /Sora/.test(s) && /Share Tech Mono/.test(s)));
    const cutNames = await ev('__ludo.names()');
    ok('common first names are shown whole', !cutNames.length, cutNames.join(', '));
    for (const scheme of SCHEMES) {
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
        for (const theme of ['glassmorphic', 'liquid', 'retro-futuristic', 'business', 'material']) {
            await ev(`__ludo.reset(); __ludo.theme('${theme}')`); await sleep(250); await ev('document.fonts.ready.then(() => __ludo.stop())');
            for (const max of [false, true]) {
                if (max) { await ev('__ludo.reset(); __ludo.max()'); await sleep(350); }
                const bad = []; let n = 0, w = 0;
                for (const s of states) {
                    await ev(`__ludo.go('${s}')`); await frame();
                    const r = await ev('__ludo.check()');
                    n += r.canvas.n + r.dom.n; w = r.dom.w;
                    r.canvas.bad.concat(r.dom.bad).forEach(b => bad.push(s + ': ' + b));
                    if (r.dom.scrolls) scrolls[s] = Math.max(scrolls[s] || 0, r.dom.scrolls);
                    if (scheme === 'dark' ? /onlineAway|menuTables|menuServers|overOnline|menuCpu/.test(s) : /cpus|menuError/.test(s)) await shot([theme, scheme, max ? 'max' : 'docked', s].join('-'), max ? '.ludo-max' : '#ludo-root');
                }
                ok(`${theme}, ${scheme}, ${max ? 'Max' : 'docked'}: ${n} texts at ${w} px`, !bad.length && n > 100, '\n      ' + [...new Set(bad)].slice(0, 40).join('\n      '));
                if (max) { await ev('__ludo.reset(); __ludo.max()'); await sleep(350); }
            }
        }
    }
    ok('nothing threw', !errors.length, errors.slice(0, 3).join(' | '));
    if (Object.keys(scrolls).length) console.log('  · menus taller than the board scroll: ' + Object.entries(scrolls).map(([k, v]) => k + ' ' + v + ' px').join(', '));
    console.log('  · screenshots: ' + OUT);
    console.log('\n  ' + pass + ' passed, ' + fail + ' failed\n');
    process.exit(fail ? 1 : 0);
}
main().catch(e => { console.log('✗ ' + e.stack); process.exit(1); });
