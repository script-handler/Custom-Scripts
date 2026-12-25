// The shooting range's speed in real Chrome, on this PC's GPU: the real userscript on the stand-in portal (host-run's boot), a
// run of walking, turning and shooting, docked and in Max at 1× and 2×. A gate: exits 1 when frames come late or the page works too long.
// Late is by the screen's own beat, measured first: over Remote Desktop that is 32 a second, for any page.
//   "C:/Program Files/nodejs/node.exe" aim-dev/perf-check.js
const { boot, sleep } = require('./host-run');
const SECS = 3.5;
(async () => {
    const { send, ev, proc, ws, bail } = await boot({ gpu: true });
    let bad = 0;
    for (let i = 0; i < 100 && !(await ev("typeof window.switchGame === 'function' && !!window.__rg")); i++) await sleep(150);
    await ev("window.switchGame('aim')"); await sleep(2000);
    const beat = await ev("(async () => { let n = 0, t0 = 0, t1 = 0, on = true; const t = x => { if (n++ > 5) { t0 = t0 || x; t1 = x; } if (on) requestAnimationFrame(t); }; requestAnimationFrame(t); await new Promise(f => setTimeout(f, 1200)); on = false; return 1000 * (n - 7) / (t1 - t0); })()");
    console.log(`  the screen: ${beat.toFixed(1)} frames a second` + (beat < 50 ? ' (a remote or slow one: the game can only be as quick)' : ''));
    for (const [name, id, max, dpr] of [['docked 1×', 'alley', false, 1], ['docked 2×', 'alley', false, 2], ['Max 1×', 'depot', true, 1], ['Max 2×', 'depot', true, 2], ['scope 1×', 'long', true, 1], ['scope 2×', 'long', true, 2]]) {
        await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: dpr, mobile: false });
        if (await ev('window.__rg.S.max') !== max) { await ev("document.querySelector('.rg-ui [data-act=\"max\"]').click()"); await sleep(400); }
        await ev(`(() => { const q = window.__rg, S = q.S; q.rgPlay('${id}'); clearTimeout(S.relock); S.locked = true; S.run.count = 0.05; S.fly = 1; S.ads = '${id}' === 'long'; if (S.ads) S.run.arm === 'lynx' || (S.taps.two = true); q.rgWake(); return 1; })()`);
        await sleep(id === 'long' ? 2200 : 900);
        const r = await ev(`(async () => {
            const S = window.__rg.S, r = S.run, gaps = [], work = [], raf = window.requestAnimationFrame, gl = S.G.gl, end = gl.clearColor; let last = 0, on = true, drawn = 0;
            gl.clearColor = function (...a) { drawn++; return end.apply(gl, a); };
            window.requestAnimationFrame = f => raf.call(window, t => { const a = performance.now(); f(t); if (/rgFrame/.test(f.toString())) work.push(performance.now() - a); });
            const tick = t => { if (last) gaps.push(t - last); last = t; if (on) raf.call(window, tick); }; raf.call(window, tick);
            const press = (type, target) => target.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true }));
            for (let i = 0, t0 = performance.now(); performance.now() - t0 < ${SECS * 1000} && S.state === 'run'; i++) { S.keys.f = i % 60 < 30; S.keys.r = i % 90 < 30; r.yaw += 0.02 * Math.sin(i / 14); if (i % 12 === 0) { press('mousedown', S.view); press('mouseup', window); } await new Promise(f => setTimeout(f, 16)); }
            on = false; window.requestAnimationFrame = raf; gl.clearColor = end; const q = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length * p)] || 0; };
            return { hz: 1000 / q(gaps, 0.5), ran: work.length, px: S.gl.width + '×' + S.gl.height, sharp: S.G.q, gpu: S.G.ms, fps: 1000 * drawn / gaps.reduce((a, b) => a + b, 0), late: gaps.filter(g => g > ${1.5 * 1000 / beat}).length / gaps.length, work: q(work, 0.5), work95: q(work, 0.95), shots: r.shots };
        })()`);
        // 2× may give up some sharpness, never smoothness, and its page may wait for the GPU; on a slow screen it is trying whether less would help.
        // Asked for 60 a second, it draws every frame of a 60 Hz screen, every second one at 100 or 144.
        const ok = r.ran > 50 && r.fps > r.hz / Math.max(1, Math.round(r.hz / 60)) * 0.92 && r.late < 0.06 && r.work95 < (dpr > 1 ? 8 : 4) && r.shots > 2 && (dpr > 1 || beat < 50 || r.sharp === 1); if (!ok) bad++;
        console.log(`  ${ok ? '✓' : '✗'} ${name.padEnd(10)} ${r.fps.toFixed(1)} fps on ${Math.round(r.hz)} Hz · ${(100 * r.late).toFixed(1)}% late · page work ${r.work.toFixed(2)} ms, 95% under ${r.work95.toFixed(2)} · GPU ${r.gpu.toFixed(1)} ms · ${r.px} (${Math.round(100 * r.sharp)}% sharp) · ${r.shots} shots`);
        await ev("window.dispatchEvent(new Event('blur')) && window.__rg.rgMenu()"); await sleep(200);
    }
    console.log(bad ? `\n✗ ${bad} too slow` : '\n✓ fast enough everywhere'); clearTimeout(bail); try { ws.close(); proc.kill(); } catch (_) {}
    process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
