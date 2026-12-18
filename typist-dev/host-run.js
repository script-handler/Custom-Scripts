// Runs the REAL userscript in Chrome and plays Keystorm inside the widget: the tab, hotkey safety,
// a scored run with XP and the gist figures, the board with Text | Code, achievements, Max, themes; PNGs.
//   "C:/Program Files/nodejs/node.exe" typist-dev/host-run.js [outDir]
const fs = require('fs'), path = require('path'), os = require('os');
const { boot, sleep } = require('../aim-dev/host-run');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'ks-host-run'));
const PROBE = `
    window.__ks = { S: ksS, LB_BOARDS, collectGameModeBests, awardGameXP, setBoard(a) { leaderboardData = a; }, get xp() { return userXP; }, get currentGame() { return currentGame; }, get prefs() { return userPreferences; }, applyPreferences };
`;

async function main() {
    fs.mkdirSync(OUT, { recursive: true });
    const { send, ev, errors, ws, bail } = await boot({ probe: PROBE });
    let pass = 0, fail = 0;
    const ok = (n, c, d) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (d !== undefined ? ' — ' + JSON.stringify(d) : '')); } };
    const head = t => console.log('\n── ' + t);
    const waitFor = async (x, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { if (await ev(x)) return true; await sleep(80); } return false; };
    const click = sel => ev(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return false; b.click(); return true; })()`);
    const shot = async (name, sel) => {
        const r = await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; })()`);
        if (!r) { console.log('  · no ' + sel); return; }
        const p = await send('Page.captureScreenshot', { format: 'png', clip: { x: r[0] - 8, y: r[1] - 8, width: r[2] + 16, height: r[3] + 16, scale: 1 } });
        fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(p.result.data, 'base64'));
    };
    const key = async k => {
        const named = { Enter: [13, '\r'], Backspace: [8, ''], Escape: [27, ''], Tab: [9, ''] }[k], code = named ? named[0] : k.toUpperCase().charCodeAt(0);
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: named ? named[1] || undefined : k, windowsVirtualKeyCode: code });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, windowsVirtualKeyCode: code });
    };
    const typeWords = async n => { for (const [t, nl] of await ev(`__ks.S.run.W.slice(__ks.S.run.cur, __ks.S.run.cur + ${n}).map(w => [w.t, w.nl])`)) { for (const c of t) await key(c); await key(nl ? 'Enter' : ' '); } };
    const finish = async () => { await ev('(__ks.S.run.t0 -= 59500, true)'); return waitFor("__ks.S.phase === 'done'", 4000); };

    head('Tab');
    ok('the widget renders', await waitFor("!!document.getElementById('typist-root') && typeof window.switchGame === 'function'", 20000));
    ok('Flappy is gone: no tab, no canvas, no board', await ev("!document.getElementById('game-switch-flappy') && !document.getElementById('flappy-canvas') && !__ks.LB_BOARDS.flappy"));
    ok('8 game buttons, Keystorm in Flappy\'s place', await ev("(() => { const b = [...document.querySelectorAll('.game-switcher .game-switch-btn')]; return b.length === 8 && b[1].id === 'game-switch-typist'; })()"));
    await ev("window.switchGame('typist')");
    ok('Keystorm opens, its title in the header', await waitFor("!!document.querySelector('#typist-root .ks') && __ks.currentGame === 'typist'") && (await ev("document.getElementById('game-title').textContent")).includes('Keystorm'));
    ok('its board button shows', await ev("getComputedStyle(document.getElementById('typist-scoreboard')).display !== 'none' && !!document.getElementById('typist-lb-btn')"));
    await sleep(300);
    ok('the text box has focus', await ev("document.activeElement === __ks.S.inp"));
    await shot('H1-ready', '.snake-game-container');

    head('Hotkeys stay out of the way');
    for (const k of '25719') await key(k);
    ok('digits typed into the game do not switch games', await ev("__ks.currentGame === 'typist'") && await ev("__ks.S.run.keys === 5"));
    await key('Escape');
    ok('Esc restarts the run', await ev("__ks.S.phase === 'ready' && __ks.S.run.keys === 0"));
    await ev("document.activeElement.blur(), true");
    await key('2');
    ok('outside the text box, 2 still switches to Keystorm (it is already open)', await ev("__ks.currentGame === 'typist'"));
    await ev("window.switchGame('snake')"); await key('2');
    ok('and from Snake, 2 opens Keystorm', await waitFor("__ks.currentGame === 'typist'", 2000));

    head('A scored run');
    await ev('__ks.S.inp.focus(), true');
    const xp0 = await ev('__ks.xp.totalXP');
    await typeWords(12);
    ok('typing runs the clock', await ev("__ks.S.phase === 'run'"));
    await shot('H2-typing', '.snake-game-container');
    ok('the run ends at 60 s', await finish());
    const r = await ev('__ks.S.res');
    ok('results scored (' + r.score + ' pts, ' + r.wpm + ' wpm, ' + r.acc + '%)', r.score > 0 && r.valid && r.isBest, r);
    ok('XP paid through awardGameXP', await ev('__ks.xp.totalXP') > xp0);
    ok('the board button carries the best', (await ev("document.querySelector('#typist-lb-btn .gsb-best').textContent")).replace(/,/g, '') === String(r.score));
    const g = await ev('__ks.collectGameModeBests()');
    ok('the gist gets typist:normal', g['typist:normal'] === r.score, Object.keys(g).filter(k => k.startsWith('typist')));
    await shot('H3-results', '.snake-game-container');

    head('Board');
    await ev(`__ks.setBoard([['Priya N.', 1302, 0], ['Marcus L.', 1183, 702], ['Aiko T.', 1116, 655], ['Dev R.', 841, 0]].map(([n, t, c], i) => ({ clientId: 'p' + i, displayName: n, gameBests: {}, gameModeBests: Object.assign({ 'typist:normal': t }, c ? { 'typist:hardCode': c } : {}) })))`);
    await click('#typist-lb-btn'); await sleep(300);
    const b1 = await ev("(() => { const o = document.getElementById('game-lb-overlay'); return { shown: getComputedStyle(o).display !== 'none', head: o.querySelector('.game-lb-head').textContent, tabs: [...o.querySelectorAll('.game-lb-tabs .game-lb-tab')].map(t => t.textContent.replace(/[^A-Za-z]/g, '')), dims: [...o.querySelectorAll('.game-lb-dims .game-lb-tab')].map(t => t.textContent), rows: o.querySelectorAll('.lb-board-table tbody tr').length, foot: (o.querySelector('.game-lb-foot') || {}).textContent }; })()");
    ok('Keystorm board: Easy, Normal, Hard and Text | Code', b1.shown && /Keystorm/.test(b1.head) && b1.tabs.join() === 'Easy,Normal,Hard' && b1.dims.join() === 'Text,Code', b1);
    ok('Normal Text ranks 4 colleagues', b1.rows === 4 && /11\.5/.test(b1.foot), b1);
    await shot('H4-board', '.snake-game-container');
    await ev("window.setGameLeaderboardMode('hard'); window.setGameLeaderboardDim('3d'); true"); await sleep(100);
    const b2 = await ev("[...document.querySelectorAll('#game-lb-overlay .lb-board-table tbody tr')].map(r => r.textContent.replace(/\\s+/g, ' ').trim())");
    ok('Hard Code reads typist:hardCode', b2.length === 2 && /702/.test(b2[0]) && /655/.test(b2[1]), b2);
    await ev("window.closeGameLeaderboard(), true");

    head('Achievements');
    await ev("__ks.awardGameXP('typist', { score: 1200, wpm: 104, accuracy: 97, tier: 'hard', mode: 'text', isHighScore: false }), true");
    const ach = await ev("__ks.xp.achievements || []");
    ok('Swift Keys and Storm Fingers unlock live', ach.includes('typistFast') && ach.includes('typistBlaze'), ach.filter(a => /typist/.test(a)));

    head('Max');
    await click('#typist-root .ks-mx'); await sleep(500);
    ok('Max opens in the host modal', await ev("!!document.querySelector('.ks-max-frame .ks[data-layout=\"max\"]') && document.activeElement === __ks.S.inp"));
    await typeWords(3);
    await key('Escape'); await sleep(100);
    ok('Esc while typing restarts and keeps Max open', await ev("!!document.querySelector('.ks-max-frame') && __ks.S.phase === 'ready'"));
    await typeWords(4); await sleep(200);
    await shot('H5-max', '.ks-max-frame');
    ok('Max took the widget theme tokens', await ev("getComputedStyle(document.querySelector('.ks-max-frame')).getPropertyValue('--att-accent').trim().length > 0"));
    await click('.ks-max-frame .ks-mx'); await sleep(400);
    ok('Exit puts the panel back', await ev("!document.querySelector('.ks-max-frame') && document.getElementById('typist-root').contains(__ks.S.el)"));

    head('Themes');
    for (const [t, name] of [['retro-futuristic', 'H6-cyber'], ['business', 'H7-business'], ['material', 'H8-material'], ['liquid', 'H9-liquid'], ['glassmorphic', 'H10-aurora']]) {
        await ev(`(() => { __ks.prefs.displayTheme = '${t}'; __ks.applyPreferences(); return true; })()`); await sleep(400);
        const c = await ev("[getComputedStyle(document.querySelector('.ks')).backgroundColor, getComputedStyle(document.querySelector('.ks-seg [aria-pressed=\"true\"]')).backgroundColor]");
        ok(t + ': panel and accent follow the theme (' + c.join(' / ') + ')', c[0] !== 'rgba(0, 0, 0, 0)' && c[1] !== 'rgba(0, 0, 0, 0)', c);
        await shot(name, '.snake-game-container');
        const f = await ev("getComputedStyle(document.querySelector('#typist-root .ks-w i')).fontFamily");
        ok(t + ': the text stays monospace (' + f.split(',')[0] + ')', /JetBrains Mono/.test(f), f);
        await click('#typist-root .ks-pick'); await sleep(150);
        ok(t + ': the menu opens over the panel, nothing showing through', await ev("__ks.S.menu && getComputedStyle(document.querySelector('.ks-menu')).display === 'flex' && getComputedStyle(document.querySelector('#typist-root .ks-box')).visibility === 'hidden'"));
        await shot(name + '-menu', '.snake-game-container');
        await key('Escape'); await sleep(50);
    }
    await ev("window.switchGame('snake')");
    ok('leaving drops the run, nothing left running', await ev("__ks.S.phase !== 'run' && !__ks.S.raf"));

    ok('no page errors', errors.length === 0, errors.slice(0, 3));
    console.log('\n' + (fail ? '✗ ' : '✓ ') + pass + ' passed, ' + fail + ' failed · PNGs in ' + OUT);
    clearTimeout(bail);
    try { await send('Browser.close'); } catch (_) {}
    ws.close();
    process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error('✗', e.message); process.exit(1); });
