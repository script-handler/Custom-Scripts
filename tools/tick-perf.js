// What the widget's once-a-second tick costs a game that is being played: script, style, layout, and the late frames beside it; and every element it
// writes to. The real userscript in headless Chrome on this PC's GPU. On a saved portal page (--page, with today's punches put in) the numbers are
// the portal's; on the stand-in page they are too small. Run it alone: anything else on the PC spoils it.
//
//   "C:/Program Files/nodejs/node.exe" tools/tick-perf.js pool|aim [--page file.html [--css bootstrap.css]] [--secs 60] [--slow 4] [--theme liquid] [--max] [--every] [--writes] [--why] [--late]
//
// --css: what a saved page has only a link to; without Bootstrap its closed dialogs lie open. --slow: the processor so many times slower; --every: every frame of the screen (VSync); --writes: the elements written to; --late: what each late frame was doing; --why: what made the browser look at the styles again.
const { boot, sleep } = require('../aim-dev/host-run'), fs = require('fs'), path = require('path');
const A = process.argv.slice(2), GAME = A[0], arg = (n, d) => { const i = A.indexOf('--' + n); return i < 0 ? d : A[i + 1]; }, has = n => A.includes('--' + n);
const SECS = +arg('secs', 60), SLOW = +arg('slow', 1), THEME = arg('theme', 'glassmorphic'), PAGE = arg('page', ''), CSS = arg('css', ''), ROOT = path.join(__dirname, '..');

// The saved page in place of the stand-in's body, the widget's scripts kept; an "In" of today at the top of its table.
const PUNCH = `(() => { const n = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' })), late = n.getHours() < 7, d = new Date(n - (late ? 864e5 : 0)), p = x => String(x).padStart(2, '0');
    const day = p(d.getMonth() + 1) + '/' + p(d.getDate()) + '/' + d.getFullYear(), row = (t, k) => '<tr><td>1</td><td>' + day + '</td><td>Mon</td><td>' + t + '</td><td>' + k + '</td><td></td><td></td><td></td></tr>', tb = document.querySelector('.main-attendance-table tbody');
    const h = late ? 18 : Math.max(7, n.getHours() - 5); tb.insertAdjacentHTML('afterbegin', row(p(h) + ':00:00', 'In') + (h + 2 < n.getHours() ? row(p(h + 1) + ':30:00', 'Out') + row(p(h + 1) + ':45:00', 'In') : '')); })();`;
// The first callback of each picture marks it.
const FRAMES = "<script>{ const raf = window.requestAnimationFrame.bind(window); let was = 0; window.requestAnimationFrame = f => raf(t => { if (t !== was) { was = t; performance.mark('FRAME'); } f(t); }); }</script>";
const html = own => {
    if (!PAGE) return own.replace('<body>', '<body>' + FRAMES);
    const saved = fs.readFileSync(PAGE, 'utf8'), scripts = [...own.matchAll(/<script>[\s\S]*?<\/script>/g)].map(m => m[0]).filter(s => !s.includes("getElementById('rows')")), jq = "<script>window.$ = sel => ({ before: el => { const t = document.querySelector(sel); if (t) t.parentNode.insertBefore(el, t); } });</script>";
    const at = saved.lastIndexOf('</body>'), top = saved.indexOf('<style'); return saved.slice(0, top) + (CSS ? '<style>' + fs.readFileSync(CSS, 'utf8') + '</style>' : '') + saved.slice(top, at) + FRAMES + '<script>' + PUNCH + '</script>' + jq + scripts.join('') + saved.slice(at);
};
// Thirty colleagues on the board, as at the office; the tick marked in the trace.
const PROBE = `
    window.__pp = { get prefs() { return userPreferences; }, applyPreferences, applyGameMode, gameMods, max: k => gameMods[k] };
    window.__pp.board = () => { lbRegistered = true; leaderboardData = Array.from({ length: 30 }, (_, i) => ({ clientId: 'c' + i, displayName: 'Colleague ' + i, totalXP: 90000 - i * 2500, level: 40 - i, achievements: Object.keys(ACHIEVEMENTS).slice(0, 12), login: 1 })); renderMiniBoard(); };
`;
const INSIDE = { pool: 'Object.assign(window.__pp, { pool: poolS, poolNewFrame });\n', aim: 'Object.assign(window.__pp, { range: rgS, rgPlay, rgWake });\n' };
const START = {
    pool: `(async () => { const P = window.__pp, wait = ms => new Promise(r => setTimeout(r, ms)); window.switchGame('pool'); while (!P.gameMods.pool || !P.pool) await wait(50); await wait(1500); const S = P.pool; P.poolNewFrame(1); await wait(300);
        const go = document.querySelector('#pool-root [data-ph="startgo"]'); if (go && S.awaitStart) go.click(); await wait(300); return '#pool-root canvas'; })()`,
    aim: `(async () => { const P = window.__pp, wait = ms => new Promise(r => setTimeout(r, ms)); window.switchGame('aim'); while (!P.gameMods.aim || !P.range) await wait(50); await wait(1500); const S = P.range; P.rgPlay('depot'); clearTimeout(S.relock); S.locked = true; P.rgWake(); await wait(300); return '#aim-root canvas'; })()`
};
// One move of the mouse a frame: pool aims, the range looks round; the range's course never ends.
const PLAY = `(sel => { const el = document.querySelector(sel), P = window.__pp, box = el.getBoundingClientRect(); let a = 0; window.__gaps = []; let was = 0;
    const f = t => { if (was) window.__gaps.push([t, t - was]); was = t; a += 0.02; if (window.__off) return; requestAnimationFrame(f);
        if (P.range && P.gameMods.aim && ${GAME === 'aim'}) { const S = P.range; if (S.run) S.run.yaw += 0.01 * Math.sin(a); P.rgWake(); }
        else { const x = box.left + box.width * (0.5 + 0.35 * Math.cos(a)), y = box.top + box.height * (0.5 + 0.3 * Math.sin(a * 0.7)); for (const [T, n] of [[PointerEvent, 'pointermove'], [MouseEvent, 'mousemove']]) el.dispatchEvent(new T(n, { bubbles: true, clientX: x, clientY: y, movementX: 2, movementY: 1 })); } };
    requestAnimationFrame(f); return P.gameMods[${JSON.stringify(GAME)}].live(); })`;
const WRITES = `(() => { const n = window.__w = {}, who = e => e.nodeType === 3 ? who(e.parentElement || document.body) : e.id ? '#' + e.id : e.dataset && e.dataset.ws ? '[data-ws=' + e.dataset.ws + ']' : e.tagName.toLowerCase() + '.' + String((e.className && e.className.baseVal) || e.className || '').trim().split(/\\s+/).slice(0, 2).join('.');
    new MutationObserver(M => { for (const m of M) { if (m.target.closest && m.target.closest('#pool-root, #aim-root, .pool-modal-overlay')) continue; const k = who(m.target) + (m.type === 'attributes' ? ' @' + m.attributeName : m.type === 'childList' ? ' text or children' : ' text'); n[k] = (n[k] || 0) + 1; } }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true }); })()`;

const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; }, top = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0; }, f1 = x => x.toFixed(1), sum = a => a.reduce((x, y) => x + y, 0);
(async () => {
    const shell = fs.readFileSync(path.join(ROOT, 'ATCShell.js'), 'utf8');
    const { send, ev, ws, proc, bail, errors } = await boot({ gpu: true, through: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//, probe: PROBE, inside: INSIDE, html, script: s => s.replace('function insertAndCalculate() {', "function insertAndCalculate() { performance.mark('TICK');"),
        files: u => (/ATCShell\.js/.test(u) ? shell : null) });
    const done = () => { clearTimeout(bail); try { ws.close(); proc.kill(); } catch (_) {} process.exit(0); };
    for (let i = 0; i < 150 && !(await ev("typeof window.switchGame === 'function' && !!window.__pp && !!document.getElementById('total-time-summary')")); i++) await sleep(100);
    await ev(`(() => { const p = window.__pp.prefs; p.displayTheme = '${THEME}'; p.gameModeHidden = true; ${has('every') ? 'p.gameFps = 0;' : ''} window.__pp.applyPreferences(); window.__pp.applyGameMode(); })()`); await sleep(1200);
    const sel = await ev(START[GAME]); await ev(`document.querySelector('${GAME === 'aim' ? '#aim-root' : '#pool-root'}').scrollIntoView({ block: 'center' })`); await sleep(300); if (has('max')) { await ev(`document.querySelector(${GAME === 'aim' ? `'.rg-ui [data-act="max"], #aim-root [data-act="max"]'` : `'#pool-root [data-ph="max"]'`})?.click()`); await sleep(1200); }
    await send('Emulation.setFocusEmulationEnabled', { enabled: true }); if (SLOW > 1) await send('Emulation.setCPUThrottlingRate', { rate: SLOW });
    if (!(await ev(PLAY + '(' + JSON.stringify(sel) + ')'))) console.log('  ! the game is not live'); if (has('writes')) await ev(WRITES);
    await ev('window.__pp.board()'); await sleep(2500); const got = []; let over = false; ws.addEventListener('message', m => { const d = JSON.parse(m.data); if (d.method === 'Tracing.dataCollected') got.push(...d.params.value); if (d.method === 'Tracing.tracingComplete') over = true; });
    if (has('writes')) await ev('(() => { for (const k in window.__w) delete window.__w[k]; })()');
    await send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'blink.user_timing', ...(has('why') ? ['disabled-by-default-devtools.timeline.invalidationTracking'] : [])], recordMode: 'recordAsMuchAsPossible' } });
    await sleep(400); await ev('window.__gaps.length = 0'); await sleep(SECS * 1000); const live = await ev(`window.__pp.gameMods['${GAME}'].live()`), w = has('writes') && await ev('window.__w'); await send('Tracing.end'); for (let i = 0; i < 300 && !over; i++) await sleep(100);
    const tick0 = got.find(e => e.name === 'TICK'); if (!tick0) { console.log('no tick seen', errors.slice(0, 2)); return done(); }
    const E = got.filter(e => e.pid === tick0.pid && e.tid === tick0.tid).sort((a, b) => a.ts - b.ts), ms = e => (e.dur || 0) / 1000;
    // A frame: from one picture's callbacks to the next one's.
    const at = E.filter(e => e.name === 'FRAME').map(e => e.ts);
    const frames = at.slice(0, -1).map((t, i) => ({ t, end: at[i + 1], gap: (at[i + 1] - t) / 1000, tick: 0, script: 0, style: 0, layout: 0, paint: 0, el: 0, wide: 0 }));
    let k = 0; const box = e => { while (k < frames.length - 1 && frames[k].end <= e.ts) k++; return frames[k] && e.ts >= frames[k].t ? frames[k] : null; };
    for (const e of E) { const f = box(e); if (!f) continue;
        if (e.name === 'TICK') f.tick = 1; else if (e.name === 'UpdateLayoutTree') { const n = (e.args.elementCount || 0); f.style += ms(e); f.el += n; if (n > 150) f.wide++; } else if (e.name === 'Layout') f.layout += ms(e); else if (/^(PrePaint|Paint|Layerize|Commit|UpdateLayer)$/.test(e.name)) { f.paint += ms(e); (f.parts = f.parts || {})[e.name] = (f.parts[e.name] || 0) + ms(e); } }
    k = 0; for (const e of E) if (e.name === 'FireAnimationFrame' || e.name === 'TimerFire') { const f = box(e); if (f) f.script += ms(e); }
    const pieces = E.filter(e => e.name === 'TimerFire' || e.name === 'FireAnimationFrame').map(ms), beat = med(frames.map(f => f.gap)), T = frames.filter(f => f.tick), O = frames.filter((f, i) => !f.tick && !(frames[i - 1] && frames[i - 1].tick)), late = frames.filter(f => f.gap > beat * 1.6), near = f => { const i = frames.indexOf(f); return f.tick || (i && frames[i - 1].tick) || (frames[i + 1] && frames[i + 1].tick); };
    // The frame of the tick and the next: what it wrote may be worked out in either.
    const two = q => T.map(f => { const n = frames[frames.indexOf(f) + 1]; return f[q] + (n ? n[q] : 0); }), row = q => f1(med(two(q))) + ' (' + f1(2 * med(O.map(f => f[q]))) + ')';
    console.log(`${GAME}${has('max') ? ' Max' : ' docked'} · ${THEME} · ${SLOW > 1 ? '1/' + SLOW + ' speed' : 'full speed'} · ${Math.round(sum(frames.map(f => f.gap)) / 1000)} s, ${T.length} ticks${live ? '' : ' · GAME OVER BEFORE THE END'} · screen ${f1(beat)} ms`);
    console.log(`  a tick, ms, beside (the same two frames without one):  script ${row('script')} · style ${row('style')} · layout ${row('layout')} · paint ${row('paint')}`);
    console.log(`  the dearest: style ${f1(Math.max(0, ...two('style')))} · layout ${f1(Math.max(0, ...two('layout')))} · elements looked at ${med(two('el'))} (${2 * med(O.map(f => f.el))}) · page-wide style work at ${T.filter(f => { const n = frames[frames.indexOf(f) + 1]; return f.wide || (n && n.wide); }).length} of ${T.length} ticks`);
    console.log(`  late frames: ${late.length}, ${late.filter(near).length} of them beside a tick; the longest there ${f1(Math.max(0, ...late.filter(near).map(f => f.gap)))} ms, elsewhere ${f1(Math.max(0, ...late.filter(f => !near(f)).map(f => f.gap)))} ms`);
    console.log('  the longest stretches of script: ' + pieces.sort((a, b) => b - a).slice(0, 5).map(f1).join(', ') + ' ms');
    for (const f of late) { const n = E.filter(e => e.ts >= f.t - 2000 && e.ts < f.end && ms(e) > 0.25 * f.gap && e.name !== 'RunTask').sort((x, y) => ms(y) - ms(x)).slice(0, 4); if (has('late')) console.log('    late ' + f1(f.gap) + ' ms at ' + f1((f.t - frames[0].t) / 1e6) + ' s' + (near(f) ? ' (tick)' : '') + ': ' + (n.map(e => e.name + ' ' + f1(ms(e)) + (e.args.data && e.args.data.functionName ? ' ' + e.args.data.functionName : '')).join(', ') || 'nothing long on the page')); }
    console.log('  painting, by step: ' + ['PrePaint', 'Paint', 'Layerize', 'Commit'].map(p => p + ' ' + f1(med(T.map(f => { const n = frames[frames.indexOf(f) + 1]; return ((f.parts || {})[p] || 0) + ((n && n.parts && n.parts[p]) || 0); })))).join(' · '));
    if (w) console.log('  written to, times in ' + SECS + ' s:\n    ' + Object.entries(w).sort((a, b) => b[1] - a[1]).map(([a, b]) => String(b).padStart(5) + '  ' + a).join('\n    '));
    if (has('why')) { const why = {}; for (const e of E) if (/^(StyleRecalcInvalidationTracking|StyleInvalidatorInvalidationTracking|ScheduleStyleInvalidationTracking|LayoutInvalidationTracking)$/.test(e.name)) { const d = (e.args && e.args.data) || {}, k2 = e.name.replace(/Tracking|Invalidation/g, '') + ' · ' + (d.nodeName || '').slice(0, 70) + ' · ' + (d.reason || d.invalidatedSelectorId || '') + ' ' + (d.extraData || d.changedClass || d.changedAttribute || '') + ' ' + ((d.selectorPart || '') + (d.selectors ? JSON.stringify(d.selectors).slice(0, 200) : '')); why[k2] = (why[k2] || 0) + 1; } console.log('  why:\n    ' + Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 45).map(([a, b]) => String(b).padStart(5) + '  ' + a).join('\n    ')); }
    if (errors.length) console.log('  errors: ' + errors.slice(0, 3).join(' | ').slice(0, 400));
    done();
})().catch(e => { console.error(e); process.exit(2); });
