// Keystorm in headless Chrome on a stand-in panel (the widget's tokens, a Max modal like the host's), typed
// through CDP key events (trusted, as a real keyboard). Every mode, the ghost, focus, Max, themes; PNGs.
//   "C:/Program Files/nodejs/node.exe" typist-dev/harness-run.js [outDir]
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const load = require('./load');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'ks-harness'));
const CHROME = require('../pool-dev/browser').browserPath();
const sleep = ms => new Promise(r => setTimeout(r, ms));

const TOKENS = `
#total-time-summary { --att-panel: #24202F; --att-border: rgba(255,255,255,.09); --att-text: #EEEAF6; --att-muted: #A8A2B8; --att-accent: #8B78F0; --att-on-accent: #14111F; --att-ink: #B3A6FF;
  --att-track: #2E2A3B; --att-inner: rgba(255,255,255,.045); --att-inner-b: rgba(255,255,255,.07); --att-display: 'Sora', system-ui, sans-serif; --att-ok: #5FD3A1; --att-danger: #FF8A95; }
#total-time-summary.light { --att-panel: #F6F4FC; --att-border: rgba(109,91,208,.18); --att-text: #1E1B2E; --att-muted: #5B5670; --att-accent: #6D5BD0; --att-on-accent: #FFFFFF; --att-ink: #5A47BF;
  --att-track: #D9D5E8; --att-inner: rgba(255,255,255,.6); --att-inner-b: rgba(109,91,208,.14); --att-ok: #1E8A5A; --att-danger: #B3261E; }
#total-time-summary.retro-theme { --att-panel: rgba(4,5,12,.94); --att-border: rgba(255,242,0,.38); --att-text: #fff200; --att-muted: rgba(255,242,0,.72); --att-accent: #fff200; --att-on-accent: #07091a;
  --att-ink: #fff200; --att-track: rgba(255,242,0,.16); --att-inner: rgba(255,242,0,.05); --att-inner-b: rgba(255,242,0,.38); --att-display: 'Chakra Petch', 'Sora', sans-serif; }
body { margin: 0; padding: 24px; background: #15131c; } body.light { background: #e9e6f3; }
.pool-modal-overlay { visibility: hidden; } .pool-modal-overlay.active { visibility: visible; } .pool-modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.65); z-index: 9999; display: flex; align-items: center; justify-content: center; }`;

// The host's Max modal as far as Keystorm uses it: build/unbuild, a close on Escape that reaches the document.
const HOST = `
function lsJSON(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (_) { return fallback; } }
const userXP = { totalXP: 0 }; const __xp = [], __btn = [];
function awardGameXP(type, perf) { __xp.push({ type, perf }); userXP.totalXP += 25; }
function updateGameScoreBtn(game, cur, best) { __btn.push({ game, cur, best }); }
function sfxTone() {}
const __max = {};
function toggleGameMaxModal(cfg) {
  const open = __max[cfg.canvasId];
  if (!open) { const o = document.createElement('div'), p = document.createElement('div'); o.className = 'pool-modal-overlay'; requestAnimationFrame(() => o.classList.add('active')); p.className = 'pool-modal-panel ' + cfg.panelClass; o.appendChild(p); document.body.appendChild(o);
    cfg.build(p); o._esc = e => { if (e.key === 'Escape') cfg.onToggle(); }; document.addEventListener('keydown', o._esc); __max[cfg.canvasId] = o; return true; }
  open.remove(); document.removeEventListener('keydown', open._esc); delete __max[cfg.canvasId]; cfg.unbuild(); return false;
}`;

function page() {
    const css = fs.readFileSync(path.join(__dirname, 'typist-theme.css'), 'utf8');
    return `<!doctype html><html><head><meta charset="utf-8"><title>Keystorm harness</title><style>${TOKENS}\n${css}</style></head><body>
<div id="total-time-summary" class="attendance-summary" style="width: 368px"><div id="typist-root" class="typist-root"></div></div>
<script>(function () {${HOST}\n${load.source()}\nwindow.__ks = { S: ksS, initKeystorm, ksDetach, ksToggleMax, ksOnThemeChange, ksLoad, xp: __xp, btn: __btn, max: __max }; })();</script></body></html>`;
}

async function main() {
    fs.mkdirSync(OUT, { recursive: true });
    const file = path.join(OUT, 'harness.html'); fs.writeFileSync(file, page());
    const port = 9500 + Math.floor(Math.random() * 300), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-chrome-'));
    const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--no-first-run', '--allow-file-access-from-files', '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore' });
    const cleanup = () => { try { require('child_process').execSync('taskkill /pid ' + proc.pid + ' /T /F', { stdio: 'ignore' }); } catch (_) {} try { fs.rmSync(prof, { recursive: true, force: true }); } catch (_) {} };
    process.on('exit', cleanup);
    const bail = setTimeout(() => { console.log('✗ TIMEOUT'); cleanup(); process.exit(2); }, 180000);
    let target;
    for (let i = 0; i < 80 && !target; i++) { await sleep(200); try { target = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find(t => t.type === 'page'); } catch (_) {} }
    if (!target) { console.log('✗ Chrome did not start'); process.exit(2); }
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener('open', r));
    let id = 0; const pending = {}, errors = [];
    const send = (method, params) => new Promise(r => { const n = ++id; pending[n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
    ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
    const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(x.slice(0, 80) + ': ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text)); return r.result?.result?.value; };
    const key = async k => {
        const named = { Enter: [13, '\r'], Backspace: [8, ''], Escape: [27, ''], Tab: [9, ''] }[k], text = named ? named[1] : k;
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: text || undefined, windowsVirtualKeyCode: named ? named[0] : k.toUpperCase().charCodeAt(0) });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: named ? named[0] : k.toUpperCase().charCodeAt(0) });
    };
    const typeStr = async s => { for (const c of s) await key(c === '\n' ? 'Enter' : c); };
    const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64')); };
    const click = sel => ev(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) throw new Error('no ${sel.replace(/'/g, '')}'); b.click(); return true; })()`);
    let pass = 0, fail = 0;
    const ok = (n, c, d) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (d !== undefined ? ' — ' + JSON.stringify(d) : '')); } };
    const head = t => console.log('\n── ' + t);
    // Next words of the run, typed right; skip=true types the first letter wrong instead.
    const words = n => ev(`(() => { const r = __ks.S.run; return r.W.slice(r.cur, r.cur + ${n}).map(w => [w.t, w.nl]); })()`);
    const typeWords = async n => { for (const [t, nl] of await words(n)) await typeStr(t + (nl ? '\n' : ' ')); };
    const jump = s => ev(`(() => { const r = __ks.S.run; r.t0 -= ${s * 1000}; return true; })()`);
    const state = () => ev(`(() => { const S = __ks.S, h = S.el; return { phase: S.phase, cur: S.run.cur, keys: S.run.keys, good: S.run.good, cls: h.className, layout: h.dataset.layout, cpl: S.cpl, cw: S.cw, top: S.top, focus: document.activeElement === S.inp,
        car: S.car && S.car.style.transform, gc: S.gc && [S.gc.style.opacity, S.gc.style.transform], lines: S.txt.querySelectorAll('.ks-l').length, over: [...S.txt.querySelectorAll('.ks-l')].some(l => l.scrollWidth > S.txt.clientWidth + 2) }; })()`);

    await send('Runtime.enable'); await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: 'file:///' + file.replace(/\\/g, '/').replace(/ /g, '%20') });
    await sleep(800);
    await ev('__ks.initKeystorm(), true'); await sleep(200);

    head('Ready');
    let s = await state();
    ok('panel built, text focused', s.focus && s.phase === 'ready', s);
    ok('three lines shown, none overflowing', s.lines === 3 && !s.over, s);
    ok('Exit drill and the heatmap card stay hidden outside a drill', await ev(`getComputedStyle(document.querySelector('.ks-xd')).display === 'none'`));
    ok('character width measured (' + s.cw.toFixed(2) + ' px, ' + s.cpl + ' per line)', s.cw > 8 && s.cw < 14 && s.cpl >= 22, s);
    await shot('k1-ready');

    head('Text · Normal');
    await typeWords(4);
    s = await state();
    ok('typing starts the run', s.phase === 'run' && s.cls.includes('is-run'), s.cls);
    ok('four clean words: cur 4, every key good', s.cur === 4 && s.keys === s.good, s);
    ok('caret moved off the origin', !/translate\(0(\.0)?px,0(\.0)?px\)/.test(s.car), s.car);
    const w = (await words(1))[0][0];
    await key(w[0] === 'z' ? 'q' : 'z'); await key('Backspace'); await key('Backspace');
    await typeStr(w.slice(0, 1)); await key(w[1] === 'q' ? 'w' : 'q');
    ok('a wrong letter shows red (class b)', await ev(`!!__ks.S.wEls[__ks.S.run.cur].querySelector('i.b')`));
    for (let i = 0; i < 6; i++) await key('x');
    ok('extras appear as x letters', await ev(`(() => { const r = __ks.S.run, n = r.inp[r.cur].length - r.W[r.cur].t.length; return n > 0 && __ks.S.wEls[r.cur].querySelectorAll('i.x').length === n; })()`));
    // The caret sits on the letters as drawn, not on col × a measured width (which drifted over long words).
    ok('the caret sits at the end of the typed letters, extras included', await ev(`(() => { const S = __ks.S, c = S.wEls[S.run.cur].children, e = c[c.length - 1], x = parseFloat(/translate\\(([-\\d.]+)px/.exec(S.car.style.transform)[1]); return Math.abs(x - (e.offsetLeft + e.offsetWidth)) < 1; })()`));
    await key(' ');
    await typeWords(14);
    s = await state();
    ok('the window scrolls with the caret (top ' + s.top + ')', s.top >= 1 && s.lines === 3 && !s.over, s);
    ok('accuracy shown as a counter (no text)', await ev(`(() => { const e = document.querySelector('.t-acc .ks-n'); return e.textContent === '' && +e.style.getPropertyValue('--n') > 50; })()`));
    const keys0 = s.keys;
    await send('Input.insertText', { text: 'pasted words here' });
    ok('inserted text is ignored', (await state()).keys === keys0 && await ev(`__ks.S.inp.value === ''`));
    await jump(58.5); await sleep(1800);
    s = await state();
    ok('the clock ends the run at 60 s', s.phase === 'done' && s.cls.includes('is-done'), s.phase);
    const res = await ev('({ r: __ks.S.res, html: document.querySelector(".ks-res").innerText, xp: __ks.xp.length, btn: __ks.btn[__ks.btn.length - 1] })');
    ok('results: score, wpm, accuracy', res.r && res.r.score > 0 && res.r.wpm > 0 && res.r.acc > 0 && res.r.acc < 100, res.r && [res.r.score, res.r.wpm, res.r.acc]);
    ok('compact results hide the Max-only heatmap and fit the panel', await ev(`getComputedStyle(document.querySelector('.ks-res .ks-heat')).display === 'none' && document.querySelector('.ks-btns').getBoundingClientRect().bottom <= document.querySelector('.ks').getBoundingClientRect().bottom - 8`));
    ok('results keep focus, so Esc and Tab+Enter still work', await ev('document.activeElement === __ks.S.inp'));
    ok('first valid run is a new best, XP paid', res.r.isBest && res.xp === 1 && /New best/.test(res.html), res.html.slice(0, 80));
    ok('score button shows it', res.btn && res.btn.game === 'typist' && res.btn.best === res.r.score, res.btn);
    await shot('k5-results');
    await click('[data-act="keys"]'); await sleep(100);
    ok('weak keys sheet opens', (await state()).cls.includes('is-sheet'));
    await shot('k6-keys');
    await click('.ks-keys [data-act="back"]');

    head('Ghost');
    const p0 = await ev('__ks.S.run.p');
    await click('[data-act="again"]'); await sleep(100);
    s = await state();
    ok('Same text replays the passage and arms its ghost', s.cls.includes('is-gh') && s.focus && await ev('__ks.S.run.p') === p0, s.cls);
    await ev('__ks.S.curve = Array.from({ length: 61 }, (_, i) => i * 4), true');
    await typeWords(3); await jump(3); await sleep(1300);
    s = await state();
    ok('ghost caret is placed and visible', s.gc && s.gc[0] !== '0' && /translate/.test(s.gc[1]), s.gc);
    ok('ghost gap counted in the footer', await ev(`getComputedStyle(document.querySelector('.ks-gl')).display !== 'none'`));
    await shot('k2-ghost');

    head('Focus');
    await ev('__ks.S.inp.blur(), true'); await sleep(100);
    s = await state();
    ok('blur pauses and shows Click to focus', s.cls.includes('is-blur') && await ev('__ks.S.paused'), s.cls);
    await shot('k4-blur');
    await click('[data-act="focus"]'); await sleep(100);
    ok('focus resumes', !(await state()).cls.includes('is-blur') && !(await ev('__ks.S.paused')));
    await key('Escape'); await sleep(50);
    ok('Esc restarts on a new text, with no ghost from the old one', (await state()).phase === 'ready' && await ev('__ks.S.run.p') !== p0 && !(await state()).cls.includes('is-gh'));
    await key('Tab'); await key('Enter');
    ok('Tab + Enter restarts too', (await state()).phase === 'ready' && (await state()).keys === 0);

    head('Code · Hard');
    await click('[data-act="mode:code"]'); await click('[data-act="tier:hard"]'); await sleep(100);
    s = await state();
    ok('code shows five lines', s.lines === 5 && s.cls.includes('is-code') && !s.over, s);
    ok('code re-measures its smaller font (' + s.cpl + ' per line)', s.cpl >= 36, s.cpl);
    ok('no code line wraps mid-statement', await ev(`[...document.querySelectorAll('.ks-l')].every(l => !/^\s*=>/.test(l.textContent))`));
    ok('indent guides drawn', await ev(`document.querySelectorAll('.ks-ind').length > 0`));
    const first = await words(12); let lineEnds = 0;
    for (const [t, nl] of first) { await typeStr(t + (nl ? '\n' : ' ')); if (nl) lineEnds++; }
    s = await state();
    ok('Enter ends code lines (' + lineEnds + ' crossed), all keys good', s.cur === 12 && s.keys === s.good, s);
    await shot('k3-code');

    head('Drill');
    await ev(`(() => { const st = __ks.S.st; st.keys = { p: [40, 12, 9000], b: [40, 8, 8000], y: [40, 5, 7000], e: [90, 1, 9000] }; return true; })()`);
    await click('[data-act="mode:text"]'); await click('[data-act="tier:normal"]');
    await typeWords(2); await jump(59.5); await sleep(1200);
    await click('[data-act="keys"]'); await sleep(50);
    ok('weakest three listed', /p[\s\S]*b[\s\S]*y/.test(await ev(`document.querySelector('.ks-wl').innerText`)));
    await click('.ks-keys [data-act="drill"]'); await sleep(100);
    s = await state();
    ok('drill runs with the practice badge', s.cls.includes('is-drill') && await ev(`getComputedStyle(document.querySelector('.ks-prac')).display`) === 'flex', s.cls);
    ok('drill text carries p, b, y', await ev(`__ks.S.run.W.slice(0, 40).filter(w => /[pby]/.test(w.t)).length >= 38`));
    await shot('k6-drill');
    await click('[data-act="undrill"]');

    head('Max');
    await click('[data-act="max"]'); await sleep(200);
    s = await state();
    ok('Max opens at 1280 × 800 with the max layout', s.layout === 'max' && await ev(`!!document.querySelector('.ks-max-frame .ks')`), s.layout);
    ok('wider lines in Max (' + s.cpl + ' per line), focus kept', s.cpl >= 40 && s.focus && !s.over, s);
    ok('Max tiles: time says left, others carry no unit', await ev(`getComputedStyle(document.querySelector('.t-time u'), '::after').content === '"left"' && getComputedStyle(document.querySelector('.t-wpm u')).display !== 'none' && getComputedStyle(document.querySelector('.t-wpm u'), '::after').content === 'none'`));
    await typeWords(3);
    await shot('m1-max');
    await key('Escape'); await sleep(50);
    ok('Esc while typing restarts instead of closing Max', (await state()).layout === 'max' && (await state()).phase === 'ready');
    await typeWords(2); await jump(59.5); await sleep(1300);
    ok('Max results show the heatmap and chart', await ev(`getComputedStyle(document.querySelector('.ks-heat')).display !== 'none' && getComputedStyle(document.querySelector('.ks-chart .c-m')).display !== 'none'`));
    await shot('m3-max-results');
    await click('.ks-mx'); await sleep(150);
    s = await state();
    ok('Exit returns the panel to the widget', s.layout === 'compact' && await ev(`document.getElementById('typist-root').contains(__ks.S.el)`), s.layout);

    head('Themes');
    await click('[data-act="restart"]'); await typeWords(5);
    for (const [cls, name] of [['light', 't1-light'], ['retro-theme', 't2-cyber']]) {
        await ev(`(() => { const w = document.getElementById('total-time-summary'); w.className = 'attendance-summary ${cls}'; document.body.className = '${cls}'; __ks.ksOnThemeChange(); return true; })()`);
        await sleep(100); await shot(name);
        const c = await ev(`getComputedStyle(document.querySelector('.ks')).backgroundColor`);
        ok(name + ' takes the widget panel colour (' + c + ')', name === 't1-light' ? c === 'rgb(246, 244, 252)' : c === 'rgba(4, 5, 12, 0.94)');
    }

    ok('no page errors', errors.length === 0, errors);
    console.log('\n' + (fail ? '✗ ' : '✓ ') + pass + ' passed, ' + fail + ' failed · PNGs in ' + OUT);
    clearTimeout(bail);
    try { await send('Browser.close'); } catch (_) {}
    ws.close(); cleanup();
    process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error('✗', e.message); process.exit(1); });
