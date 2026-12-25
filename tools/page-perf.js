// Frame cost of the whole widget, per theme, while each game is played (PERF_PLAN.md). The userscript runs on
// the shooting range's stand-in portal (aim-dev/host-run.js boot) in headless Chrome with GPU rasterisation. A 1000 Hz pointer
// is fired at the game's canvas, so Pool and Snooker aim (a full repaint per frame) and the range looks round.
// Per sample: FPS, frame p95, style recalcs and layouts per second and their ms, script ms.
// Headless timings are an upper bound; the comparisons between rows hold.
//
//   "C:/Program Files/nodejs/node.exe" tools/page-perf.js             every theme × every scene
//   "C:/Program Files/nodejs/node.exe" tools/page-perf.js --probes    A/B probes on Cyberpunk HUD and Business
const { boot, sleep } = require('../aim-dev/host-run');

const SECS = 2.5, PROBES = process.argv.includes('--probes');
const THEMES = { glassmorphic: 'Default', 'retro-futuristic': 'Cyberpunk', liquid: 'Liquid', material: 'Material', business: 'Business' };
const EXPOSE = `
    window.__pp = { get prefs() { return userPreferences; }, applyPreferences, applyGameMode, gameMods,
        stopTick() { cancelAnimationFrame(animationFrameId); }, startTick() { cancelAnimationFrame(animationFrameId); startUpdateLoop(); } };
`;
// Inside the games' own files.
const INSIDE = { pool: 'Object.assign(window.__pp, { pool: poolS, poolNewFrame });\n', aim: 'Object.assign(window.__pp, { range: rgS, rgPlay, rgWake });\n' };
// Page-wide A/B probes; each is undone after its sample.
const PROBE = {
    none: ['', ''],
    noAnim: ["document.head.insertAdjacentHTML('beforeend', '<style id=pp-x>*,*::before,*::after{animation:none!important;transition:none!important}</style>')", "document.getElementById('pp-x').remove()"],
    noGlass: ["document.head.insertAdjacentHTML('beforeend', '<style id=pp-x>*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;filter:none!important}</style>')", "document.getElementById('pp-x').remove()"],
    noTick: ['window.__pp.stopTick()', 'window.__pp.startTick()'],
    noGlow: ["Object.defineProperty(CanvasRenderingContext2D.prototype, 'shadowBlur', { set() {}, get() { return 0; }, configurable: true })", 'delete CanvasRenderingContext2D.prototype.shadowBlur'],
    dpr2: ['', ''],
    noPointer: ['', ''],
    // Every rule whose selector holds :has(), taken out and put back where it was.
    noHas: ["window.__has = []; for (const sh of document.styleSheets) { let r; try { r = sh.cssRules; } catch (_) { continue; } for (let i = r.length - 1; i >= 0; i--) if (r[i].selectorText && r[i].selectorText.includes(':has(')) { window.__has.push([sh, i, r[i].cssText]); sh.deleteRule(i); } }",
        'for (const [sh, i, t] of window.__has.reverse()) sh.insertRule(t, i)'],
};

// Each scene: set up the game (returns the element the pointer plays on), in page.
const SCENE = {
    idle: `(async () => { const p = window.__pp.prefs; p.gameModeHidden = false; window.__pp.applyGameMode(); return '#total-time-summary'; })()`,
    pool: `(async () => { const p = window.__pp.prefs; p.gameModeHidden = true; p.poolCamera = '3d'; window.__pp.applyPreferences(); window.__pp.applyGameMode();
        window.switchGame('pool'); while (!window.__pp.gameMods.pool) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 400)); const S = window.__pp.pool;
        if (S.game !== 'pool') { const b = document.querySelector('#game-title .pool-cue-switch'); if (b) b.click(); await new Promise(r => setTimeout(r, 300)); }
        window.__pp.poolNewFrame(1); await new Promise(r => setTimeout(r, 300)); const go = document.querySelector('#pool-root [data-ph="startgo"]'); if (go && S.awaitStart) go.click(); return '#pool-root canvas'; })()`,
    snooker: `(async () => { window.switchGame('pool'); while (!window.__pp.gameMods.pool) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 300)); const S = window.__pp.pool;
        if (S.game !== 'snooker') { const b = document.querySelector('#game-title .pool-cue-switch'); if (b) b.click(); await new Promise(r => setTimeout(r, 400)); }
        window.__pp.poolNewFrame(1); await new Promise(r => setTimeout(r, 300)); const go = document.querySelector('#pool-root [data-ph="startgo"]'); if (go && S.awaitStart) go.click(); return '#pool-root canvas'; })()`,
    range: `(async () => { window.switchGame('aim'); while (!window.__pp.gameMods.aim) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 1200)); const S = window.__pp.range; window.__pp.rgPlay('depot'); clearTimeout(S.relock); S.locked = true; window.__pp.rgWake();
        for (let i = 0; i < 60 && S.run.phase !== 'run'; i++) await new Promise(r => setTimeout(r, 100)); return '#aim-root canvas'; })()`,
    breakout: `(async () => { window.switchGame('breakout'); await new Promise(r => setTimeout(r, 400)); window.startBreakoutGameBtn(); const c = document.getElementById('breakout-canvas'), b = c.getBoundingClientRect(); c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: b.left + b.width / 2, clientY: b.top + 9 })); return '#breakout-canvas'; })()`,
};

async function sample(ctx, theme, scene, probe = 'none') {
    const { send, ev } = ctx;
    await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: probe === 'dpr2' ? 2 : 1, mobile: false });
    await ev(`(() => { const p = window.__pp.prefs; if (p.displayTheme !== '${theme}') { p.displayTheme = '${theme}'; window.__pp.applyPreferences(); } return 1; })()`);
    await sleep(300);
    const sel = await ev(SCENE[scene]);
    if (PROBE[probe][0]) await ev(PROBE[probe][0] + '; 1');
    // The rAF frame log and a 1000 Hz pointer over the game.
    await ev(`(() => { window.__stop = false; const f = window.__fr = []; const tick = t => { if (window.__stop) return; f.push(t); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
        const el = document.querySelector(${JSON.stringify(sel)}); if (!el || ${probe === 'noPointer'}) return 0; let a = 0, last = 0; const ch = new MessageChannel();
        ch.port1.onmessage = () => { if (window.__stop) return; const now = performance.now();
            if (now - last >= 1) { last = now; a += 0.01; const b = el.getBoundingClientRect(), x = b.left + b.width * (0.5 + 0.35 * Math.cos(a)), y = b.top + b.height * (0.5 + 0.3 * Math.sin(a * 0.7));
                el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y, movementX: 2, movementY: 1 }));
                el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y, movementX: 2, movementY: 1 })); }
            ch.port2.postMessage(0); };
        ch.port2.postMessage(0); return 1; })()`);
    const metrics = async () => Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value]));
    await sleep(300);
    const m0 = await metrics(), t0 = Date.now();
    await sleep(SECS * 1000);
    const m1 = await metrics(), secs = (Date.now() - t0) / 1000;
    // Calm while playing: the class, and the theme's endless animations still running outside the games.
    const calm = await ev("(() => { const keep = '#pool-root, #aim-root, #typist-root, .pool-modal-overlay'; return (document.documentElement.classList.contains('atc-playing') ? 'calm' : 'live') + ' ' + document.getAnimations().filter(a => a.playState === 'running' && a.effect.getTiming().iterations === Infinity && !(a.effect.target.closest && a.effect.target.closest(keep))).length; })()");
    const { fr, n } = await ev(`(() => { window.__stop = true; const f = window.__fr, end = f[f.length - 1], d = []; for (let i = 1; i < f.length; i++) d.push(f[i] - f[i - 1]);
        return { fr: d.slice(-300), n: f.filter(t => t > end - ${SECS * 1000}).length }; })()`);
    if (PROBE[probe][1]) await ev(PROBE[probe][1] + '; 1');
    const d = fr.slice().sort((x, y) => x - y), p95 = d.length ? +d[Math.min(d.length - 1, Math.floor(d.length * 0.95))].toFixed(1) : 0, per = k => (m1[k] - m0[k]) / secs;
    return { theme: THEMES[theme], scene, probe, calm, fps: Math.round(n / SECS), p95,
        recalcs: Math.round(per('RecalcStyleCount')), recalcMs: Math.round(per('RecalcStyleDuration') * 1000),
        layouts: Math.round(per('LayoutCount')), layoutMs: Math.round(per('LayoutDuration') * 1000), scriptMs: Math.round(per('ScriptDuration') * 1000) };
}

(async () => {
    const ctx = await boot({ gpu: true, probe: EXPOSE, inside: INSIDE });
    await ctx.send('Performance.enable');
    for (let i = 0; i < 100 && !(await ctx.ev("typeof window.switchGame === 'function' && !!window.__pp")); i++) await sleep(200);
    const rows = [];
    const jobs = PROBES
        ? ['retro-futuristic', 'business'].flatMap(t => ['idle', 'pool', 'range'].flatMap(s => Object.keys(PROBE).map(p => [t, s, p])))
        : Object.keys(THEMES).flatMap(t => Object.keys(SCENE).map(s => [t, s, 'none']));
    for (const [t, s, p] of jobs) {
        try { const r = await sample(ctx, t, s, p); rows.push(r); console.log(`  ${r.theme.padEnd(10)} ${r.scene.padEnd(9)} ${r.probe.padEnd(8)} ${r.calm.padEnd(7)} ${String(r.fps).padStart(3)} fps  p95 ${String(r.p95).padStart(5)} ms  recalc ${r.recalcs}/s ${r.recalcMs} ms  layout ${r.layouts}/s ${r.layoutMs} ms  script ${r.scriptMs} ms`); }
        catch (e) { console.log(`  ✗ ${t} ${s} ${p}: ${e.message.slice(0, 120)}`); }
    }
    console.log('\nJSON ' + JSON.stringify(rows));
    await ctx.send('Browser.close').catch(() => {}); ctx.ws.close(); process.exit(0);
})();
