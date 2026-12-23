// Main-thread cost of the Cyberpunk theme with the real widget AND shell (page-perf.js loads the widget alone), at 4x CPU throttle;
// --theme=liquid measures Liquid Glass instead (Violet: idle, then with the pointer moving and the page scrolling, which wake its engine):
// each Effects level against another checkout (--base=<dir>, e.g. git archive HEAD | tar -x -C <dir>). Motion is on whatever the machine says.
//   "C:/Program Files/nodejs/node.exe" tools/cyber-perf.js [--base=<dir>] [--rounds=2]
const fs = require('fs'), os = require('os'), path = require('path'), { spawn, execSync } = require('child_process');
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1], base = arg('base'), rounds = +arg('rounds') || 2, SECS = 3, sleep = ms => new Promise(r => setTimeout(r, ms));
const now = require('../shell-dev/host-run').answer, old = base && require(path.resolve(base, 'shell-dev/host-run')).answer;
const LQ = arg('theme') === 'liquid', TH = LQ ? { displayTheme: 'liquid', lgV: 1, lgPalette: 'violet' } : { displayTheme: 'retro-futuristic' };
const CFG = LQ ? [...(old ? [['before', old, {}]] : []), ['now', now, {}]] : [...(old ? [['before', old, {}]] : []), ['perf', now, { cyFx: 'perf' }], ['calm', now, { cyFx: 'calm' }], ['full', now, { cyFx: 'full' }]];
const URL0 = 'https://globalportal.mtbc.com/', SCENE = { timeline: ['#/home/Timeline', {}], 'game mode off': ['#/time-absence/attendence-record', { gameModeHidden: false }], 'game mode on': ['#/time-absence/attendence-record', { gameModeHidden: true }] };
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f));
(async () => {
    const port = 9900 + Math.floor(Math.random() * 90), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cy-perf-'));
    const proc = spawn(CHROME, ['--headless=new', '--enable-gpu-rasterization', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--no-first-run', '--window-size=1600,1000', 'about:blank'], { stdio: 'ignore' });
    process.on('exit', () => { try { execSync('taskkill /pid ' + proc.pid + ' /T /F', { stdio: 'ignore' }); } catch (_) {} try { fs.rmSync(prof, { recursive: true, force: true }); } catch (_) {} });
    setTimeout(() => { console.log('✗ TIMEOUT'); process.exit(2); }, 400000).unref();
    let t; for (let i = 0; i < 60 && !t; i++) { await sleep(200); try { t = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find(x => x.type === 'page'); } catch (_) {} } if (!t) throw new Error('no browser');
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r)); let id = 0, answer = now; const wait = {};
    const send = (method, params) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); }), ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result.result.value; };
    ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) { wait[m.id](m); delete wait[m.id]; return; } if (m.method !== 'Fetch.requestPaused') return; const a = answer(m.params.request.url), requestId = m.params.requestId;
        if (a) send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: a[0] }, { name: 'Access-Control-Allow-Origin', value: '*' }], body: Buffer.from(a[1]).toString('base64') }); else send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }); });
    await send('Page.enable'); await send('Performance.enable'); await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await send('Page.navigate', { url: URL0 + '#/home/Timeline' }); await sleep(2000); const sum = {};
    const M = async () => Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map(x => [x.name, x.value]));
    for (let k = 0; k < rounds; k++) for (const [sc, [hash, extra]] of Object.entries(SCENE)) for (const [name, ans, pr] of k % 2 ? [...CFG].reverse() : CFG) {
        answer = ans; await send('Emulation.setCPUThrottlingRate', { rate: 1 });
        await ev(`localStorage.setItem('attendancePrefs', ${JSON.stringify(JSON.stringify({ ...TH, ...extra, ...pr }))}); localStorage.setItem('atc_games_ok', String(Date.now() + 864e5)); localStorage.setItem('atc_games_secret', 'harness'); location.hash = ${JSON.stringify(hash)}; 1`);
        await send('Page.reload'); await sleep(2600); const fam = await ev('document.documentElement.dataset.xFam + (document.documentElement.dataset.attSkin ? "" : " NO SKIN")'); if (fam !== (LQ ? 'lg' : 'cyber')) throw new Error(name + ' ' + sc + ': ' + fam);
        await send('Emulation.setCPUThrottlingRate', { rate: 4 }); await sleep(400);
        if (LQ && !await ev("document.documentElement.classList.contains('lg-gl')")) throw new Error(name + ' ' + sc + ': the engine is not running');
        for (const act of LQ ? ['idle', 'moving'] : ['']) {
        await ev('window.__f = []; (function f(t) { __f.push(t); window.__r = requestAnimationFrame(f); })(performance.now()); 1'); const a = await M(), t0 = Date.now(); if (act === 'moving') for (let i = 0; Date.now() - t0 < SECS * 1000; i++) { send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 120 + i * 53 % 1300, y: 120 + i * 31 % 700 }); if (i % 8 === 7) ev('scrollBy(0, ' + (i % 16 === 7 ? 60 : -60) + '); 1'); await sleep(33); } else await sleep(SECS * 1000); const b = await M(), s = (Date.now() - t0) / 1000;
        const r = await ev("(() => { cancelAnimationFrame(__r); const d = __f.slice(2).map((x, i) => x - __f[i + 1]).sort((x, y) => x - y); return { fps: Math.round(__f.length / " + SECS + "), p95: d[Math.floor(d.length * .95)], anim: document.getAnimations().filter(x => x.playState === 'running' && x.effect.getTiming().iterations === Infinity).length }; })()");
        const per = q => (b[q] - a[q]) / s * 1000, key = (act ? sc + ', ' + act : sc) + '|' + name, o = (sum[key] = sum[key] || []); o.push({ task: per('TaskDuration'), style: per('RecalcStyleDuration') + per('LayoutDuration'), script: per('ScriptDuration'), ...r }); }
    }
    console.log('scene                  level    busy ms/s  style+layout  script   fps  p95 ms  endless   (each round)');
    for (const [k, o] of Object.entries(sum)) { const [sc, n] = k.split('|'), av = q => o.reduce((x, y) => x + y[q], 0) / o.length; console.log(sc.padEnd(23) + n.padEnd(9) + String(Math.round(av('task'))).padStart(8) + String(Math.round(av('style'))).padStart(13) + String(Math.round(av('script'))).padStart(9) + String(Math.round(av('fps'))).padStart(6) + av('p95').toFixed(1).padStart(8) + String(o[0].anim).padStart(8) + '    ' + o.map(x => Math.round(x.task)).join(' / ')); }
    process.exit(0);
})().catch(e => { console.log('✗ ' + e.message); process.exit(1); });
