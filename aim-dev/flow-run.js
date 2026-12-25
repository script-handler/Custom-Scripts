// Plays the range as a hand does, inside the actual widget: real mouse and key events over CDP, and the mouse lock, which headless
// Chrome never grants, emulated as Chrome 159 behaves. Covers starting, Esc and Resume, alt-tab, held buttons, the magazine, the end,
// Max, settings, other games and panels, kept data, reduced motion, and a whole course on foot. host-run.js checks the look.
//
//   "C:/Program Files/nodejs/node.exe" aim-dev/flow-run.js [part…]      # parts: lock hands panel course moves rifles sure bag (all at once by default)
const { boot, sleep, INSIDE } = require('./host-run'), { lend } = require('../tools/games'), { route, R } = require('./range-bot');
const S = 'window.__rg.S', only = process.argv.slice(2);

// Refusals, their order (the promise first, its event a task later) and a second request while one is pending were measured in Chrome;
// the 1.25 s after Esc and the need for a gesture are its published rules.
const SHIM = `
    (() => {
        const L = window.__lock = { on: null, wait: null, last: false, esc: -1e9, own: false, lag: 8, noRaw: false, none: false, asks: [], mute: 0, late: [] };
        const later = window.setTimeout, tell = t => later(() => document.dispatchEvent(new Event(t, { bubbles: true })), 0), err = n => new DOMException('refused', n);
        window.setTimeout = function (f, ...a) { const id = later.call(window, f, ...a); if (/rgLock\\(true\\)/.test(String(f))) L.late.push(id); return id; };   // so one flow's retries do not reach into the next
        L.drop = own => { if (!L.on) return; L.on = null; L.own = !!own; tell('pointerlockchange'); };
        Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => L.on });
        Element.prototype.requestPointerLock = function (o) {
            const el = this, raw = !!(o && o.unadjustedMovement), act = navigator.userActivation.isActive, own = L.own, ask = { raw }; L.asks.push(ask);
            const no = n => { ask.ans = n; tell('pointerlockerror'); return Promise.reject(err(n)); };
            if (!el.isConnected) return no('WrongDocumentError');
            // Pending: the same options answer with a change event and no element, others are refused.
            if (L.on || L.wait) { if (raw !== L.last) { if (!L.on) return no('InUseAttributeError'); L.last = raw; } ask.ans = 'again'; tell('pointerlockchange'); return Promise.resolve(); }
            L.own = false;
            return new Promise((yes, nope) => { L.wait = later(() => { L.wait = null;
                const why = !document.hasFocus() ? 'WrongDocumentError' : !own && !act ? 'NotAllowedError' : performance.now() - L.esc < 1250 ? 'SecurityError' : L.none ? 'UnknownError' : raw && L.noRaw ? 'NotSupportedError' : '';
                ask.ans = why || 'yes'; if (why) { nope(err(why)); tell('pointerlockerror'); return; }
                L.on = el; L.last = raw; yes(); tell('pointerlockchange');
            }, L.lag); });
        };
        Document.prototype.exitPointerLock = function () { if (L.on) later(() => L.drop(true), L.lag); };
        L.userEsc = () => { if (!L.on) return false; L.esc = performance.now(); L.drop(); return true; };
        window.addEventListener('blur', e => { if (e.target === window) later(() => L.drop(), L.lag); }, true);
        new MutationObserver(rs => { if (L.on && rs.some(r => [...r.removedNodes].some(n => n.contains(L.on)))) L.drop(); }).observe(document, { childList: true, subtree: true });
        // A locked cursor has no edges: the driver's way back to the middle is not a movement.
        ['pointermove', 'mousemove'].forEach(t => window.addEventListener(t, e => { if (L.mute && e.isTrusted) { e.stopImmediatePropagation(); if (t === 'mousemove') L.mute = 0; } }, true));
        // What the canvas printed last, and the browser menus nobody stopped.
        const ink = window.__ink = { now: [] }, C = CanvasRenderingContext2D.prototype, clear = C.clearRect, fill = C.fillText;
        C.clearRect = function (...a) { if (this.canvas.className === 'rg-cv') ink.now = []; return clear.apply(this, a); };
        C.fillText = function (t, ...a) { if (this.canvas.className === 'rg-cv') ink.now.push(String(t)); return fill.call(this, t, ...a); };
        window.__menus = []; window.addEventListener('contextmenu', e => { const o = {}; window.__menus.push(o); later(() => { o.stopped = e.defaultPrevented; }, 0); }, true);
    })();
`;
const KEYS = { Escape: ['Escape', 27], Space: [' ', 32, ' '], Enter: ['Enter', 13, '\r'], ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], ArrowRight: ['ArrowRight', 39], ShiftLeft: ['Shift', 16] };
const keyOf = c => KEYS[c] || [c.slice(-1).toLowerCase(), c.charCodeAt(c.length - 1), c.slice(-1).toLowerCase()], BIT = { left: 1, right: 2, middle: 4, back: 8 };

// A hand on one page: { send, ev, errors } in, the driver out.
function hand(P) {
    const { send, ev } = P, D = Object.assign({ at: [5, 5], held: 0, pass: 0, fail: 0, out: [] }, P);
    D.ok = (n, c, d) => { if (c) D.pass++; else D.fail++; D.out.push('  ' + (c ? '✓ ' : '✗ ') + n + (c || d === undefined ? '' : ' — ' + JSON.stringify(d))); return !!c; };
    D.head = t => D.out.push('\n── ' + t);
    D.until = async (x, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 5000)) { if (await ev(x)) return true; await sleep(25); } return false; };
    D.st = () => ev('(() => { const S = ' + S + ', r = S.run || {}, g = v => Math.round(v * 1e4) / 1e4; return { state: S.state, paused: S.paused, locked: S.locked, el: !!document.pointerLockElement, sheet: S.sheet, max: S.max, hover: S.hover, pick: S.pick, mode: r.mode, phase: r.phase, count: g(r.count), clock: g(r.clock), shots: r.shots, ammo: r.ammo, reload: g(r.reload), ads: S.ads, fire: S.fire, keys: Object.keys(S.keys).filter(k => S.keys[k]).join(), yaw: g(r.yaw), pitch: g(r.pitch), y: g(r.y), draw: r.draw, round: r.round, fs: r.fs, times: r.times, raise: g(S.raise), slide: g(S.slide) }; })()');
    D.rect = sel => ev('(() => { const e = document.querySelector(' + JSON.stringify(sel) + '); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; })()');
    const mouse = (type, button, n, o) => send('Input.dispatchMouseEvent', Object.assign({ type, x: D.at[0], y: D.at[1], button: button || 'none', buttons: D.held, clickCount: n || 0 }, o));
    D.go = (x, y) => { D.at = [x, y]; return mouse('mouseMoved', D.held & 1 ? 'left' : D.held & 2 ? 'right' : 'none'); };
    D.over = async sel => { await ev('(() => { const e = document.querySelector(' + JSON.stringify(sel) + '); if (e && e.closest(".rg-sheet") && !/rg-set$/.test(' + JSON.stringify(sel) + ')) e.scrollIntoView({ block: "nearest" }); })()'); const r = await D.rect(sel); if (!r) throw new Error('not there: ' + sel); await D.go(r[0] + r[2] / 2, r[1] + r[3] / 2); };
    D.down = (b = 'left', n = 1) => { D.held |= BIT[b]; return mouse('mousePressed', b, n); };
    D.up = (b = 'left', n = 1) => { D.held &= ~BIT[b]; return mouse('mouseReleased', b, n); };
    D.tap = async (b, n) => { await D.down(b, n); await D.up(b, n); };
    D.click = async (sel, n) => { await D.over(sel); await D.tap('left', n); };
    D.wheel = dy => mouse('mouseWheel', 'none', 0, { deltaX: 0, deltaY: dy });
    D.key = async (code, how) => { const [key, vk, text] = keyOf(code), o = { code, key, windowsVirtualKeyCode: vk }; if (how !== 'up') await send('Input.dispatchKeyEvent', Object.assign({ type: text ? 'keyDown' : 'rawKeyDown' }, o, text ? { text } : {})); if (how !== 'down') await send('Input.dispatchKeyEvent', Object.assign({ type: 'keyUp' }, o)); };
    // Esc: the browser's while it holds the lock (the page gets no key), else the page's.
    D.esc = async () => { if (await ev('window.__lock.userEsc()')) await sleep(25); else await D.key('Escape'); };
    // Locked: a movement, in steps the view has room for.
    D.turn = async (dx, dy) => { const v = await D.rect('.rg-view'), c = [Math.round(v[0] + v[2] / 2), Math.round(v[1] + v[3] / 2)]; dx = Math.round(dx); dy = Math.round(dy);
        while (dx || dy) { if (D.at[0] !== c[0] || D.at[1] !== c[1]) { await ev('window.__lock.mute = 1'); await D.go(...c); await D.until('!window.__lock.mute', 400); } const k = Math.max(1, Math.abs(dx) / v[2] / 0.42, Math.abs(dy) / v[3] / 0.42), x = Math.round(dx / k), y = Math.round(dy / k); await D.go(c[0] + x, c[1] + y); dx -= x; dy -= y; } };
    // Another window takes the focus (headless has none to take, so the page is told); another tab is a real one.
    D.away = async () => { await ev("document.hasFocus = () => false; window.dispatchEvent(new Event('blur')); 1"); await sleep(40); }; D.back = () => ev("delete document.hasFocus; window.dispatchEvent(new Event('focus')); 1");
    D.ink = () => ev('window.__ink.now');
    D.open = async () => { await D.until("!!document.getElementById('aim-root') && typeof window.switchGame === 'function' && !!window.__lock", 20000); await send('Emulation.setFocusEmulationEnabled', { enabled: true }); await ev("window.switchGame('aim')"); return D.until('!!' + S + ' && ' + S + '.lit >= 1', 15000); };
    D.again = async () => { await ev("window.switchGame('snake'); window.switchGame('aim')"); await D.until("!!window.__rg.gameMods.aim && " + S + '.on'); await D.over('.rg-view'); };
    // A clean menu, whatever went before, the mouse over it.
    D.menu = async id => { D.held = 0; await ev('(() => { const L = window.__lock, S = ' + S + '; L.late.splice(0).forEach(clearTimeout); L.drop(true); Object.assign(L, { none: false, noRaw: false, lag: 8, esc: -1e9, asks: [], mute: 0 }); if (S.max) window.__rg.rgToggleMax(); S.sheet = false; S.pick = ' + JSON.stringify(id || 'alley') + '; window.__rg.rgMenu(); return 1; })()'); await sleep(25); await D.over('.rg-view'); for (let i = 0; i < 20 && !(await ev(S + '.hover')); i++) { await sleep(40); await D.go(D.at[0] + (i % 2 ? 1 : -1), D.at[1]); } };   // Max fades out over the panel
    // A run on its feet: Space, the count cut short (unless asked not to).
    D.begin = async (id, count) => { await D.menu(id); await D.key('Space'); await D.until(S + '.locked'); if (count === undefined) { await ev(S + '.run.count = 0.02'); await D.until(S + ".run.phase === 'run'"); } };
    D.finish = async () => { await ev('(() => { const r = ' + S + '.run; r.hits = r.hits || 1; window.__rg.rgEnd(r); })()'); return D.until(S + ".state === 'done'", 1500); };
    D.ran = async () => { const a = await D.st(); return a.state === 'run' && a.locked && !a.paused; };
    return D;
}

// Before the other pages open: a new tab covers only the window it lands in. Focus emulation would keep the page "visible".
async function anotherTab(D) {
    const { ev, ok, head, until, st, click, begin, ran, send } = D; let a;
    head('another tab');
    await begin(); await sleep(100); await send('Emulation.setFocusEmulationEnabled', { enabled: false }); const t = (await send('Target.createTarget', { url: 'about:blank' })).result.targetId; await sleep(350); const vis = await ev('document.visibilityState'); await send('Target.closeTarget', { targetId: t }); await send('Page.bringToFront'); await send('Emulation.setFocusEmulationEnabled', { enabled: true }); await sleep(120); a = await st(); ok('another tab mid-run: paused', vis === 'hidden' && a.paused && !a.locked, [vis, a]); await click('[data-act="resume"]'); ok('…Resume goes on from the same clock', await until(S + '.locked', 1000) && (await st()).clock < a.clock + 0.4 && await ran());
}

const PARTS = {
    async lock(D) {
        const { ev, ok, head, until, st, key, click, tap, esc, turn, menu, begin, away, back, ink, send, ran } = D; let a, b;
        head('starting');
        await menu(); await click('[data-act="play"]'); ok('Shoot, by a click: the mouse is taken, raw input first', await until(S + '.locked', 1000) && await ev('window.__lock.asks[0].raw && window.__lock.asks.length === 1'), await st());
        await menu(); await key('Space'); ok('…by Space', await until(S + '.locked', 1000) && await ran());
        await menu(); await click('.rg-row[data-pick="alley"]'); ok('one click on the picked row does nothing', (await st()).state === 'menu'); await tap('left', 2); ok('…a double click plays it', await until(S + '.locked', 1000) && await ran());
        await menu(); await click('.rg-row[data-pick="depot"]'); a = await st(); await tap('left', 2); ok('a double click on another row picks it, then plays it', a.pick === 'depot' && a.state === 'menu' && await until(S + '.locked', 1000) && (await st()).pick === 'depot', a);
        await menu(); await ev('window.__lock.noRaw = true'); await key('Space'); ok('no raw input here: the plain lock', await until(S + '.locked', 1000) && await ran()); a = await st(); await turn(50, 0); await sleep(80); ok('…and it turns', (await st()).yaw > a.yaw + 0.05);
        await menu(); await ev('window.__lock.none = true'); await key('Space'); await until("window.__ink.now.includes('Click to take aim')", 2000); a = await st(); ok('both refused: the clock stands, the screen says to click', a.state === 'run' && !a.locked && a.count === 3 && (await ink()).includes('Click to take aim'), a); await ev('window.__lock.none = false'); await tap(); ok('…and a click takes it', await until(S + '.locked', 1000) && await ran());

        head('Esc');
        await begin(); await sleep(150); await esc(); a = await st(); ok('Esc pauses', a.paused && !a.locked, a); await key('Space'); await sleep(700); b = await st(); ok('Space at once: refused, and the clock stands', !b.paused && !b.locked && b.clock === a.clock, b); ok('…it takes the mouse by itself and goes on', await until(S + '.locked', 1500) && await until(S + '.run.clock > ' + a.clock, 500) && await ran());
        await begin(); await esc(); await click('[data-act="resume"]'); ok('…the same by a click on Resume', await until(S + '.locked', 1800) && await ran()); await sleep(80); ok('…for good', await ran());
        await begin(); await esc(); await key('Space'); await sleep(250); await tap(); await sleep(1500); a = await st(); ok('…and a click in between, as the screen asks: it still goes on', a.locked && !a.paused, a);
        await begin(); await esc(); await key('Space'); await sleep(200); await esc(); await key('Space'); await sleep(1600); a = await st(); ok('Esc, Space, Esc, Space: it goes on', a.locked && !a.paused, a);
        await begin(); await esc(); await key('Space'); await sleep(200); await esc(); await sleep(1500); a = await st(); ok('Esc while it waits: paused, and the mouse stays free', a.paused && !a.locked && !a.el, a);
        await begin(); await esc(); await esc(); ok('Esc twice is the menu', (await st()).state === 'menu'); await key('Space'); ok('…and Space there starts again', await until(S + '.locked', 1800) && await ran());
        await menu(); await ev('window.__lock.lag = 90'); await key('Space'); await key('Escape'); await sleep(250); a = await st(); ok('Esc before the lock came: paused, the mouse not kept', a.paused && !a.el, a);

        head('leaving the window');
        await begin('alley', false); await sleep(300); await away(); a = await st(); await sleep(150); b = await st(); ok('in the count: paused, the count held, the mouse free', a.paused && !b.el && a.phase === 'ready' && b.count === a.count, [a, b]); await back(); await key('Space'); ok('…Space goes on at once, from there', await until(S + '.locked', 700) && (await st()).count > a.count - 0.6, [a.count, (await st()).count]);
        await begin(); await tap(); await sleep(170); await key('KeyR'); await sleep(200); await away(); a = await st(); await sleep(150); b = await st(); ok('mid-reload: it holds', a.reload > 0 && a.reload === b.reload, [a.reload, b.reload]); await back(); await key('Space'); ok('…and ends after Resume', await until(S + '.run.ammo === 15', 2500));

        head('the quick draw');
        await begin('draw'); await until(S + '.raise > 0.6', 1500); await sleep(450); a = await st(); ok('the gun waits low', Math.abs(a.raise - 0.66) < 0.01, a.raise); await D.down('right'); ok('…up when the sights are held', await until(S + '.raise === 1', 800)); await D.up('right'); ok('…low again', await until('Math.abs(' + S + '.raise - 0.66) < 0.01', 800));
        a = await st(); await away(); await back(); await key('Space'); await until(S + '.locked'); await sleep(60); b = await st(); ok('away before the board: the round starts again', b.draw === 'wait' && b.round === a.round && b.fs === 0, [a, b]);
        const show = async () => { await ev(S + '.run.until = ' + S + '.run.t'); return until(S + ".run.draw === 'go'", 1000); };
        await show(); ok('the board shows: the gun comes up', await until(S + '.raise === 1', 600)); await away(); a = await st(); await back(); await key('Space'); await until(S + '.locked'); await sleep(80); b = await st(); ok('away after the board: a new wait, no time taken, no false start', a.draw === 'go' && b.draw === 'wait' && b.round === a.round && !b.times.length && b.fs === 0 && await ev(S + ".run.w.targets.every(t => t.st !== 'up')"), [a, b]);
        await tap(); await sleep(50); a = await st(); await away(); await back(); await key('Space'); await until(S + '.locked'); await sleep(50); b = await st(); ok('away in a false start: counted once, the same round', a.fs === 1 && a.draw === 'early' && b.fs === 1 && b.round === a.round && b.draw === 'wait', [a, b]);
    },

    async hands(D) {
        const { ev, ok, head, until, st, key, click, down, up, tap, esc, menu, begin, away, back, ran, finish, rect, go, send } = D; let a, b;
        head('buttons together');
        await begin(); await down('right'); ok('right held: the sights come up', await until(S + '.run.ads > 0.8', 1000)); a = await st(); await tap(); await sleep(60); ok('…and a left click shoots', (await st()).shots === a.shots + 1, await st()); await up('right'); await sleep(40); ok('…let go: they go down', !(await st()).ads);
        await begin('depot'); await down(); await sleep(150); await down('right'); await sleep(60); a = await st(); ok('SMG firing, right pressed on top: it aims and fires', a.ads && a.fire && a.shots > 0, a); await up(); await sleep(60); a = await st(); await sleep(250); b = await st(); ok('…left let go: it stops', b.shots === a.shots, [a.shots, b.shots]); await up('right'); await sleep(60); a = await st(); await sleep(250); b = await st(); ok('…nothing held: nothing fires', b.shots === a.shots && !b.fire, [a.shots, b.shots]);
        await begin(); await ev(S + '.set.hold = false'); await tap('right'); a = await st(); await tap('right'); b = await st(); ok('Toggle: one right click up, the next down', a.ads && !b.ads, [a.ads, b.ads]); await tap('right'); await away(); await back(); a = await st(); await key('Space'); await until(S + '.locked'); await tap('right'); ok('…down after a pause, one click raises them', !a.ads && (await st()).ads); await ev(S + '.set.hold = true');

        head('held across a pause');
        await begin(); await key('KeyW', 'down'); await until(S + '.run.y > 1.6', 1500); a = await st(); await away(); b = await st(); ok('W held, the window left: it stops', a.keys === 'f' && a.y > 1.6 && b.paused && b.keys === '', [a, b]); await back(); await key('Space'); await until(S + '.locked'); await sleep(350); a = await st(); await sleep(200); b = await st(); ok('…let go outside, it does not walk on', Math.abs(a.y - b.y) < 0.03, [a.y, b.y]); await key('KeyW', 'down'); await sleep(200); ok('…W again walks', (await st()).y > b.y + 0.2); await key('KeyW', 'up');
        await begin('depot'); await down(); await sleep(150); await away(); await back(); await key('Space'); await until(S + '.locked'); a = await st(); await sleep(200); b = await st(); ok('fire held into a pause does not fire after it', b.shots === a.shots && !b.fire, [a, b]); await up(); await down(); await sleep(150); ok('…a new press does', (await st()).shots > b.shots); await up();
        await begin(); await down('right'); await key('KeyW', 'down'); await sleep(80); await away(); await back(); await key('KeyR'); await until(S + '.locked'); a = await st(); ok('R in the pause starts again, nothing held over', a.phase === 'ready' && !a.ads && a.keys === '' && !a.fire && await ran(), a); await up('right'); await key('KeyW', 'up');

        head('the magazine');
        await begin('depot'); await ev(S + '.run.ammo = 3'); await down(); ok('SMG held: empty, it reloads', await until(S + '.run.reload > 0', 1500)); ok('…and goes on firing', await until(S + '.run.ammo > 20 && ' + S + '.run.ammo < 30', 3500)); await up();
        await begin(); await ev(S + '.run.ammo = 1'); await tap(); ok('the last round: the slide stays back while it reloads', await until(S + '.run.reload > 0', 1000) && await until(S + '.run.reload < 0.8', 1500) && (await st()).slide === 1, await st()); await tap(); await sleep(60); await tap(); ok('…closes on the new magazine', await until(S + '.run.ammo === 15 && ' + S + '.slide === 0', 2000), await st()); await sleep(200); a = await st(); ok('clicks while reloading fire nothing, then or later', a.ammo === 15 && a.shots === 1, a);
        await sleep(100); await tap(); await sleep(15); await tap(); await sleep(350); ok('a press just after a shot waits, then fires once', (await st()).shots === 3, (await st()).shots);

        head('the end');
        await begin('depot'); await down(); await sleep(100); await finish(); await sleep(60); a = await st(); ok('the end while firing: it stops, the mouse is free', !a.fire && !a.el, a); await up(); await click('[data-act="play"]'); ok('a click still in the air starts nothing', (await st()).state === 'done'); await sleep(650); await click('[data-act="play"]'); ok('…later it does', await until(S + '.locked', 800) && await ran());
        await begin('line'); await down('right'); await ev(S + '.run.clock = 59.9'); await until(S + ".state === 'done'"); await sleep(60); await ev('window.__menus = []; 1'); await up('right'); await sleep(60); a = await ev('window.__menus'); ok('sights held into the end: letting go opens no browser menu', a.length > 0 && a.every(m => m.stopped), a);
        await sleep(600); await key('Space'); ok('Space plays it again', await until(S + '.locked', 800) && (await st()).mode === 'line' && await ran()); await menu('alley'); await key('Space'); await until(S + '.locked');
        const went = []; for (let i = 0; i < 6; i++) { await finish(); await sleep(60); await key('KeyN'); await until(S + ".state === 'run' && " + S + '.locked', 1500); went.push((await st()).pick + (await ran() ? '' : '!')); } ok('N goes through all six and round', went.join() === 'loop,depot,line,long,draw,alley', went); await finish(); await sleep(40); await esc(); ok('Esc from the result is the menu', (await st()).state === 'menu');

        head('the page behind');
        await begin(); await ev("history.pushState({}, '', '#/time-absence/elsewhere'); 1"); await tap('back'); await sleep(300); a = await ev('location.hash'); ok("the mouse's back button does not leave the page mid-run", a === '#/time-absence/elsewhere', a);
        await begin(); a = (await st()).shots; await tap('middle'); await sleep(40); ok('the middle button does nothing', (await st()).shots === a && await ran());

        head('Max');
        await menu(); await click('[data-act="max"]'); await sleep(350); ok('it opens', (await st()).max); await click('[data-act="set"]'); await key('Escape'); a = await st(); ok('Esc in settings closes only them', !a.sheet && a.max && a.state === 'menu', a);
        await key('Space'); await until(S + '.locked'); ok('Space starts in it', await ran()); await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false }); await sleep(200); a = await ev('({ W: ' + S + '.W, w: document.querySelector(".rg-view").clientWidth, c: ' + S + '.cv.width, win: innerWidth })'); ok('the window resized mid-run: the picture follows, the run goes on', a.W === a.w && a.c === a.w && a.w < a.win && await ran(), a); await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
        await esc(); a = await st(); ok('Esc in a run: paused, still Max', a.paused && a.max); await click('[data-act="set"]'); await key('Escape'); b = await st(); ok('…settings from there close back to the pause', b.paused && b.max && !b.sheet && b.state === 'run', b); await click('[data-act="max"]'); await sleep(350); a = await st(); ok('…Max closes from the pause, the run kept', !a.max && a.paused, a); await click('[data-act="max"]'); await sleep(350); await ev('window.__lock.esc = -1e9'); await key('Space'); ok('…opens again, and Space goes on', await until(S + '.locked', 1800) && (await st()).max && await ran());
        await finish(); await sleep(60); ok('the result shows in Max', (await st()).max && !!(await rect('.rg-btns'))); await esc(); a = await st(); await esc(); await sleep(350); b = await st(); ok('Esc: the menu first, then out of Max', a.state === 'menu' && a.max && !b.max, [a, b]);
        await menu(); await click('[data-act="max"]'); await sleep(350); await go(1300, 30); await sleep(50); await key('Escape'); await sleep(400); await go(1290, 60); await sleep(60); await go(1295, 65); await sleep(60); await key('Space'); await sleep(60); a = await st(); ok('out of Max with the mouse elsewhere: Space on the page starts nothing', a.state === 'menu' && !a.hover, a);
        await menu(); await click('[data-act="max"]'); await sleep(350); await D.over('#total-time-summary .rg-view, .rg-view'); const v = await ev('(() => { const b = document.getElementById("aim-root").getBoundingClientRect(); return [b.left + b.width / 2, b.top + 200]; })()'); await go(...v); await key('Escape'); await sleep(400); await go(v[0] + 3, v[1] + 3); await sleep(80); await key('Space'); ok('…with the mouse over the panel, it does', await until(S + '.locked', 800));
        await menu(); await send('Emulation.setDeviceMetricsOverride', { width: 933, height: 667, deviceScaleFactor: 1.5, mobile: false }); await sleep(200); a = await ev('[' + S + '.dpr, ' + S + '.cv.width / ' + S + '.W]'); ok('the page zoomed to 150%: drawn as sharp', a[0] === 1.5 && Math.abs(a[1] - 1.5) < 0.01, a); await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
    },

    async panel(D) {
        const { ev, ok, head, until, st, key, click, down, up, tap, esc, turn, menu, begin, away, back, ran, finish, rect, go, send, errors } = D; let a, b;
        const kept = k => ev('(JSON.parse(localStorage.getItem("rangeSettings")) || {})[' + JSON.stringify(k) + ']'), drag = async (k, to) => { const r = await rect('[data-set="' + k + '"]'); await go(r[0] + r[2] * 0.3, r[1] + r[3] / 2); await down(); await go(r[0] + r[2] * to, r[1] + r[3] / 2); await up(); await sleep(40); return ev(S + '.set.' + k); };
        const yawFor = async px => { a = await st(); await turn(px, 0); await sleep(70); return (await st()).yaw - a.yaw; };
        head('settings');
        await menu(); await click('[data-act="set"]'); a = await drag('sens', 0.5); ok('the sensitivity slider drags, and is kept', a > 2 && a < 3 && await kept('sens') === a, a); await key('ArrowRight'); b = await st(); ok('arrows on it move it, not the list', Math.abs(await kept('sens') - a - 0.05) < 1e-6 && b.pick === 'alley' && b.sheet, [a, await kept('sens'), b.pick]);
        a = await drag('fov', 0.95); ok('field of view', a > 105 && await kept('fov') === a, a); await D.over('.rg-sheet .rg-set'); await D.wheel(300); await sleep(250); a = await drag('size', 0.8); ok('crosshair size', a > 1.4 && await kept('size') === a, a);
        await click('[data-act="hold:0"]'); await click('[data-set="invY"]'); await click('[data-act="xh:circle"]'); await click('[data-act="ink:#4CF0B0"]'); ok('sights, inversion, crosshair and colour', await kept('hold') === false && await kept('invY') === true && await kept('xh') === 'circle' && await kept('ink') === '#4CF0B0', await ev('localStorage.getItem("rangeSettings")')); await click('[data-act="shut"]');
        const sens = await kept('sens'); await menu(); await key('Space'); await until(S + '.locked'); await ev(S + '.run.count = 0.02'); await until(S + ".run.phase === 'run'"); const y = await yawFor(100); ok('they take effect: how far it turns', Math.abs(y - 100 * 0.08 * sens * Math.PI / 180) < 0.01, [y, sens]); a = await st(); await turn(0, 40); await sleep(70); ok('…up is down', (await st()).pitch > a.pitch); await tap('right'); ok('…the sights stay up', (await st()).ads); await tap('right'); await sleep(400);
        const green = await ev('(() => { const c = ' + S + '.cv, d = ' + S + '.ctx.getImageData(c.width / 2 - 60, c.height / 2 - 60, 120, 120).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && Math.abs(d[i] - 76) + Math.abs(d[i + 1] - 240) + Math.abs(d[i + 2] - 176) < 30) n++; return n; })()'); ok('…the crosshair has its colour', green > 10, green);
        await away(); await back(); await click('[data-act="set"]'); a = await ev(S + '.set.sens'); b = await drag('sens', 0.8); ok('from the pause too, the slider drags', b !== a && b > 3.4, [a, b]); const box = await ev('(() => { const s = document.querySelector(".rg-sheet"); return [s.scrollHeight, s.clientHeight]; })()'); if (box[0] > box[1] + 2) { await D.over('.rg-sheet .rg-set'); await D.wheel(200); await sleep(250); ok('…and the wheel scrolls the sheet', await ev('document.querySelector(".rg-sheet").scrollTop > 0'), box); } await key('Escape');

        head('other games, other panels');
        await begin('loop'); await esc(); await click('#game-switch-snake'); await sleep(80); ok('to another game from a pause', await ev('window.__rg.currentGame === "snake" && !' + S + '.on && !document.pointerLockElement')); await click('#game-switch-aim'); await until(S + '.on'); a = await st(); ok('…and back: the menu, the same course', a.state === 'menu' && a.pick === 'loop' && !a.locked, a);
        await begin('alley'); await ev("window.switchGame('snake'); 1"); await sleep(60); await ev("window.switchGame('aim'); 1"); await until("!!window.__rg.gameMods.aim && " + S + '.on'); await sleep(60); await go(700, 850); await sleep(40); a = await st(); ok('taken away mid-run: the mouse is not thought held', !a.locked && !a.el, a);
        await menu(); await begin(); await away(); await back(); await click('.settings-button'); await sleep(350); a = await st(); for (const k of ['Space', 'KeyR', 'KeyW', 'ArrowDown']) await key(k); b = await st(); ok('the gear over a pause: keys there leave the range alone', b.paused && b.state === 'run' && b.pick === a.pick && b.phase === a.phase && !b.locked, b); await key('Escape'); await sleep(350); b = await st(); ok('…Esc closes the gear only', b.paused && b.state === 'run' && !(await ev("!!document.querySelector('#attendance-settings-modal.active')")), b);
        await menu(); await ev("(() => { const i = document.createElement('input'); i.id = 'flow-in'; document.body.appendChild(i); i.focus(); })()"); await key('KeyN'); await key('Space'); await key('KeyR'); a = await st(); ok('a text field with the mouse over the range: Space types', await ev("document.getElementById('flow-in').value === 'n r'") && a.state === 'menu', a); await ev("document.getElementById('flow-in').remove()");
        await click('#aim-lb-btn'); await sleep(80); const shown = () => ev("getComputedStyle(document.getElementById('game-lb-overlay')).display !== 'none'"); const wasUp = await shown(); await click('.game-lb-close'); ok('the board opens over the menu, and closes', wasUp && !(await shown()));
        await click('#aim-lb-btn'); const r = await rect('.rg-view'); await go(r[0] + 60, r[1] + r[3] - 5); await sleep(40); await key('Space'); await until(S + '.locked', 800); a = await st(); ok('a run started under the board closes it', a.state !== 'run' || !(await shown()), a); await ev('window.closeGameLeaderboard(); 1');

        head('kept data, odd or broken');
        const set = (k, v) => ev('localStorage.setItem(' + JSON.stringify(k) + ', ' + JSON.stringify(v) + '); 1');
        await menu(); for (const v of ['{', 'null', '[]', '5']) { await set('rangeBests', v); await D.again(); await begin(); const done = await finish(); a = await ev('localStorage.getItem("rangeBests")'); ok('rangeBests ' + v + ': a run ends and its time is kept', done && /"alley":\d+/.test(a), a); }
        for (const [n, v] of [['sens 0', '{"sens":0}'], ['sens "2"', '{"sens":"2"}'], ['sens null', '{"sens":null}'], ['an unknown course', '{"pick":"moon"}'], ['a list', '[]'], ['half a file', '{"sens":']]) { await menu(); await set('rangeSettings', v); await D.again(); await sleep(30); errors.length = 0; await click('[data-act="set"]'); await sleep(30); const sheet = !!(await rect('.rg-sheet')); await ev(S + '.sheet = false; 1'); await begin(); const t = await yawFor(60); ok('rangeSettings, ' + n + ': the sheet opens, the mouse turns', sheet && t > 0.004 && !errors.length, [sheet, t, errors.map(e => e.split('\n')[0])]); errors.length = 0; }

        head('motion');
        const motion = async on => { await menu(); await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }, { name: 'prefers-reduced-motion', value: on ? 'reduce' : 'no-preference' }] }); await D.again(); await key('Space'); await until(S + '.locked'); await sleep(80); return ev('({ calm: ' + S + '.calm, fly: ' + S + '.fly })'); };
        a = await motion(true); ok('reduced: no flight to your eyes, the gun still comes up', a.calm && a.fly === 1 && await until(S + '.raise === 1', 1500), a); a = await motion(false); ok('full: it flies there, then the gun', !a.calm && a.fly < 1 && await until(S + '.raise === 1', 3500), a);

        head('a reload');
        await set('rangeSettings', '{}'); await set('rangeBests', '{"alley":14500,"wide":1}'); await D.again(); await menu(); await click('[data-act="set"]'); await click('[data-act="xh:dot"]'); a = await drag('sens', 0.6); await click('[data-act="shut"]'); await click('.rg-row[data-pick="line"]'); await send('Page.reload'); await sleep(500); await D.open(); b = await ev('({ s: ' + S + '.set, pick: ' + S + '.pick, best: ' + S + '.bests.alley })'); ok('settings, the course and the bests are still there', b.s.sens === a && b.s.xh === 'dot' && b.pick === 'line' && b.best > 0, [a, b]);
    },

    // The Alley on foot in Max: W, Shift and the mouse, every board shot by a click. The way comes from range-bot.js.
    async course(D) {
        const { ev, ok, head, until, st, key, click, down, up, tap, turn, menu, begin, finish } = D;
        head('a whole course'); await ev(S + '.set.sens = 2; ' + S + '.bests = {}; 1'); await menu(); await click('[data-act="max"]'); await sleep(350); await key('Space'); await until(S + '.locked'); await ev('window.__say = []; (() => { const S = ' + S + '; let v = S.say; Object.defineProperty(S, "say", { configurable: true, get: () => v, set: x => { v = x; if (x) window.__say.push(x.text); } }); })()');
        await until(S + ".run.phase === 'run'", 6000); const w = R.rgWorld(R.RG_COURSES.alley.map), zones = Object.keys(w.call).map(Number).sort((a, b) => a - b), ways = {}, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); let walk = false, q; const t0 = Date.now(), step = async on => { if (on !== walk) { walk = on; await key('KeyW', on ? 'down' : 'up'); } };
        const look = () => ev('(() => { const S = ' + S + ', r = S.run || {}; return { over: S.state !== "run", x: r.x, y: r.y, yaw: r.yaw, pitch: r.pitch, ads: r.ads, busy: !!r.reload || r.cool > 0, called: Object.keys(r.called), up: r.w.targets.filter(t => !t.no && t.st === "up" && t.up > 0.5).map(t => [t.x, t.y, t.z]) }; })()');
        while (!(q = await look()).over && Date.now() - t0 < 90000) {
            const k = 0.08 * 2 * Math.PI / 180 / (1 + 0.22 * q.ads), see = q.up.filter(([x, y, z]) => { const d = [x - q.x, y - q.y, z + 0.6 - R.RG_EYE], l = Math.hypot(...d); return R.rgCast(w, [q.x, q.y, R.RG_EYE], d.map(v => v / l)).d > l - 0.15; }).sort((a, b) => Math.hypot(a[0] - q.x, a[1] - q.y) - Math.hypot(b[0] - q.x, b[1] - q.y))[0];
            if (see) { await step(false); const l = Math.hypot(see[0] - q.x, see[1] - q.y), a = wrap(Math.atan2(see[0] - q.x, see[1] - q.y) - q.yaw), p = Math.atan2(see[2] + 0.5 - R.RG_EYE, l) - q.pitch; if (Math.abs(a) < 0.1 / l && Math.abs(p) < 0.15 / l) { if (q.busy) await sleep(20); else { await tap(); await sleep(50); } } else { await turn(a / k, -p / k); await sleep(25); } continue; }
            const z = zones.find(z => !q.called.includes(String(z))), [, x, y] = (ways[z] = ways[z] || route(w, z === undefined ? w.finish : w.call[z]))(q.x, q.y), a = wrap(Math.atan2(x - q.x, y - q.y) - q.yaw); if (Math.abs(a) > 0.6) await step(false); if (Math.abs(a) > 0.05) await turn(a / k, q.pitch / k); if (Math.abs(a) <= 0.6) await step(true); await sleep(15);
        }
        await step(false); const e = await ev('({ st: ' + S + '.state, res: ' + S + '.res && { v: ' + S + '.res.value, left: ' + S + '.res.left }, hits: ' + S + '.run.hits, say: window.__say, saved: JSON.parse(localStorage.getItem("rangeBests")) })'), n = w.targets.filter(t => !t.no).length;
        ok('walked and shot by hand to the finish, none left standing', e.st === 'done' && e.hits === n && e.res.left === 0, e); ok('…"All down" once the last one fell', e.say.filter(t => t === 'All down').length === 1, e.say); ok('…the time and its stages kept', e.saved && e.saved.alley === e.res.v && zones.every(z => e.saved.splits.alley[z] > 0), e.saved); D.out.push('    (' + (e.res ? (e.res.v / 1000).toFixed(2) + ' s' : 'no time') + ')');
        // A second run against it: over the first call's floor, quicker, then slower.
        for (const [clock, sign] of [[0.5, '−'], [99, '+']]) { await begin(); await ev('(() => { const r = ' + S + '.run, c = r.w.call[1][0]; r.x = c[0] + 4; r.y = c[1] - 0.4; r.clock = ' + clock + '; return 1; })()'); await key('KeyW', 'down'); const t = await until('window.__ink.now.some(t => /^\\' + sign + '\\d+\\.\\d\\d$/.test(t))', 1500); await key('KeyW', 'up'); ok('a stage ' + (sign === '+' ? 'slower' : 'quicker') + ' than the best shows ' + sign, t, [await D.ink(), await st(), await ev(S + '.bests')]); }
        await finish(); ok('…a slower run leaves the best and its stages', JSON.stringify(await ev('JSON.parse(localStorage.getItem("rangeBests")).splits')) === JSON.stringify(e.saved.splits));
    },

    async moves(D) {
        const { ev, ok, head, until, st, key, tap, begin, finish, ran, send } = D, Q = S + '.run', w = R.rgWorld(R.RG_COURSES.alley.map), low = w.solids.find(b => b.kind === 'low'); let a, b;
        const spot = (x, y, yaw = 0) => ev('(() => { Object.assign(' + Q + ', { x: ' + x + ', y: ' + y + ', yaw: ' + yaw + ', pitch: 0, vx: 0, vy: 0 }); return 1; })()'), act = k => until(Q + '.act && ' + Q + ".act.k === '" + k + "'", 600), still = () => until('!' + Q + '.act && ' + Q + '.z === 0', 1500);
        head('jump and vault');
        await begin(); await key('Space'); ok('Space jumps', await until(Q + '.z > 0.45', 700)); ok('…and you come down again', await still());
        await key('Space', 'down'); await until(Q + '.z > 0.3', 600); await still(); for (let i = 0; i < 8; i++) { await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', text: ' ', windowsVirtualKeyCode: 32, autoRepeat: true }); await sleep(30); } ok('held down, it jumps once', (await ev(Q + '.z')) === 0); await key('Space', 'up');
        await spot((low.x0 + low.x1) / 2, low.y0 - 0.9); await key('KeyW', 'down'); await sleep(40); await key('Space'); ok('at a low wall it goes over', await act('vault')); await still(); await key('KeyW', 'up'); ok('…to the other side', (await st()).y > low.y1 + 0.25, [(await st()).y, low.y1]);
        head('crouch');
        const eye = () => ev(Q + '.duck'); await key('KeyC', 'down'); ok('C held: down', await until(Q + '.duck > 0.95', 700)); await sleep(150); ok('…for as long as you hold it', await eye() > 0.95); await key('KeyC', 'up'); ok('…let go: up', await until(Q + '.duck < 0.05', 700));
        await key('KeyC', 'down'); await until(Q + '.duck > 0.9', 700); await key('KeyG'); ok('G rolls out of it', await act('roll')); await still(); ok('…and it ends in it', await eye() > 0.9); await key('KeyC', 'up'); await sleep(200);
        head('roll');
        await begin(); await spot(5.5, 1.5); a = (await st()).y; await key('KeyG'); ok('G rolls', await act('roll')); await still(); b = (await st()).y; ok('…forward, over two metres', b - a > 2.3 && b - a < 2.9, b - a);
        // The view goes right over: upside down half way, unless you ask for the gentle one.
        const over = async () => { await sleep(420); await ev('(() => { window.__up = 1; const f = window.__rg.S; let on = 0; const t = setInterval(() => { const u = f.G.data[26]; window.__up = Math.min(window.__up, u); if (f.run.act) on = 1; else if (on) clearInterval(t); }, 4); return 1; })()'); await key('KeyG'); await act('roll'); await still(); await sleep(30); return ev('window.__up'); }; await spot(5.5, 1.5);
        await ev(S + '.set.spin = true'); a = await over(); ok('…and the view goes right over with you', a < -0.9, a); await spot(5.5, 1.5); await ev(S + '.set.spin = false'); a = await over(); ok('…or only dips, if you set it so', a > 0.5, a); await ev('delete ' + S + '.set.spin');
        await sleep(400); a = (await st()).shots; await key('KeyG'); await until(Q + '.act && ' + Q + '.act.t > 0.1', 500); await tap(); await still(); await sleep(60); b = (await st()).shots; ok('a click early in it does not fire', b === a, [a, b]);
        head('melee');
        await begin(); await until(Q + ".w.targets.some(t => t.st === 'up' && t.up === 1 && !t.no)", 1500); await ev('(() => { const r = ' + Q + ", t = window.__t = r.w.targets.find(t => t.st === 'up' && !t.no); Object.assign(r, { x: t.x, y: t.y - 1.1, yaw: 0, vx: 0, vy: 0 }); return 1; })()");
        await key('KeyF'); ok('F cuts the board in front of you down', await until("window.__t.st === 'hit'", 700)); a = await st(); ok('…without a round', a.ammo === 15 && a.shots === 0, a);
        await still(); a = await ev(Q + '.t'); for (let i = 0; i < 4; i++) { await key('KeyF'); await sleep(20); } ok('…and hammering F does nothing till the gun is settled', await ev('!' + Q + '.act || ' + Q + '.t - ' + a + ' > 0.2')); await sleep(300); await key('KeyF'); ok('…then it cuts again', await act('blow')); await still();
        head('where they do nothing');
        await finish(); await key('Space'); await sleep(80); ok('Space as you cross the line does not skip the result', (await st()).state === 'done'); await sleep(620); await key('Space'); ok('…a moment later it plays again', await until(S + '.locked', 900) && await ran());
        await begin('line'); await key('Space'); await key('KeyG'); await key('KeyF'); await key('KeyC', 'down'); await sleep(80); ok('behind the booth your feet stay put', await ev(Q + '.z === 0 && !' + Q + '.act && !' + Q + '.duck') && await ran()); await key('KeyC', 'up');
    }
};

PARTS.rifles = async D => {
    const { ev, ok, head, until, st, key, down, up, tap, turn, begin, finish, wheel, send } = D, Q = S + '.run'; let a, b;
    const lens = v => until(Q + '.ads ' + v, 1800);
    head('the scope');
    await begin('long'); await until(S + '.raise === 1', 1500); ok('it starts with the bolt gun', await ev(Q + '.arm') === 'bolt'); a = (await st()).yaw; await turn(120, 0); await sleep(60); const hip = (await st()).yaw - a;
    await down('right'); ok('right held: the eye at the scope', await lens('> 0.98')); a = (await st()).yaw; await turn(120, 0); await sleep(60); const eye = (await st()).yaw - a; ok('…and the mouse slows with what it enlarges', hip / eye > 6 && hip / eye < 16, [hip, eye, hip / eye]);
    await key('ShiftLeft', 'down'); await sleep(900); a = await ev('[' + Q + '.held, ' + Q + '.lung, ' + Q + '.amp]'); ok('Shift holds your breath, and the glass goes still', a[0] && a[1] < 0.9 && a[2] < 0.15, a); await key('ShiftLeft', 'up'); await sleep(1200); await key('Space', 'down'); await sleep(300); ok('…and so does Space', await ev(Q + '.held && ' + Q + '.z === 0')); await key('Space', 'up'); await sleep(500); b = await ev('[' + Q + '.held, ' + Q + '.amp]'); ok('…let go, it wanders again', !b[0] && b[1] > 0.7, b);
    head('the zoom'); const power = () => ev(S + ".set.power[" + Q + ".arm] || 8"); const p0 = await power(); await wheel(120); await sleep(60); ok('the wheel at the scope: one step less, the same rifle', p0 === 8 && await power() === 7 && await ev(Q + '.arm') === 'bolt', [p0, await power()]); for (let i = 0; i < 6; i++) { await wheel(120); await sleep(25); } ok('…down to 4×', await power() === 4); a = (await st()).yaw; await sleep(350); await turn(120, 0); await sleep(60); const far = (await st()).yaw - a; ok('…and the mouse is quicker with it', far / eye > 1.5 && far / eye < 2.6, [far, eye]); for (let i = 0; i < 6; i++) { await wheel(-120); await sleep(25); } ok('…up to 8× and no further, and kept', await power() === 8 && (await ev('JSON.parse(localStorage.getItem("rangeSettings")).power.bolt')) === 8); await sleep(350);
    head('the bolt');
    // The bolt is the gun's second part (rgHands): drawn back by the hand, up to 7 cm.
    await ev('window.__bolt = [...' + S + '.parts.slice(12, 24)]; 1'); await tap(); ok('a shot: the hand draws the bolt, the eye off the scope', await until(Q + '.work && ' + Q + '.ads < 0.4 && [...' + S + '.parts.slice(12, 24)].some((v, i) => Math.abs(v - window.__bolt[i]) > 0.04)', 1200)); a = (await st()).shots; await tap(); await sleep(60); ok('…no second shot meanwhile', (await st()).shots === a); ok('…then back at the scope, ready', await until('!' + Q + '.work && ' + Q + '.cool === 0 && ' + Q + '.ads > 0.9', 1500)); await up('right'); ok('let go: the scope goes down', await lens('< 0.1'));
    head('two rifles');
    await key('Digit2'); ok('2 takes the .50', await until(Q + ".arm === 'lynx' && " + Q + '.ammo === 5', 500)); await until(Q + '.cool === 0 && ' + S + '.raise === 1', 1500); await tap(); await sleep(420); await tap(); await sleep(60); a = await st(); ok('…two quick ones', a.ammo === 3 && !(await ev(Q + '.work')), a);
    await wheel(120); ok('the wheel goes back to the bolt gun, one round down', await until(Q + ".arm === 'bolt' && " + Q + '.ammo === 4', 500), await st()); await wheel(-120); ok('…and to the .50 again, two down', await until(Q + ".arm === 'lynx' && " + Q + '.ammo === 3', 500), await st());
    await key('KeyR'); ok('R fills it', await until(Q + '.reload > 0', 400) && await until(Q + '.ammo === 5', 4500));
    await finish(); await begin('long'); ok('the next run starts with the rifle you held', await ev(Q + '.arm') === 'lynx'); await begin('line'); await key('Digit1'); await wheel(120); await sleep(80); ok('on the firing line there is only the pistol', await ev(Q + '.arm') === 'pistol');
};

// The zombies: to leave a run, or to start it over, asks first. And Performance mode, there and back.
// The recoil under a held mouse, and with one that pulls down; the inventory: E, the free cursor, dragging, clicking, the keys; docked and in Max.
PARTS.bag = async D => {
        const { ev, ok, head, until, key, down, up, turn, go, click, send } = D, Q = S + '.run', B = S + '.bag', at = async q => { await ev('document.querySelector(' + JSON.stringify(q) + ')?.scrollIntoView({ block: "nearest" })'); const r = await D.rect(q); return r && [r[0] + r[2] / 2, r[1] + r[3] / 2]; }, drag = async (a, b) => { const p = await at(a); await go(...p); await down(); const q = await at(b); for (let i = 1; i < 7; i++) { await go(p[0] + (q[0] - p[0]) * i / 6, p[1] + (q[1] - p[1]) * i / 6); await sleep(16); } await up(); await sleep(120); }, arms = () => ev(Q + '.arms.join()'), deg = async () => 57.2958 * await ev(Q + '.pitch');
        const calm = () => ev('(() => { const r = ' + Q + ', m = r.match; m.next = 1e9; m.foes.length = 0; m.loot.length = 0; m.due = 5; r.hp = r.most; r.ammo = r.gun.mag; r.pitch = 0; return 1; })()');
        head('recoil'); await D.menu('horde'); await until(S + '.G && ' + S + '.run.C.ready(' + S + '.G)', 40000); await D.begin('horde'); await calm(); const p0 = await deg(); await down(); await sleep(1500); const top = await deg(); ok('a burst climbs, two degrees or more', top - p0 > 1.8 && top - p0 < 7, [p0, top]); await up(); await sleep(900); const back = await deg(); ok('…and comes back by itself', Math.abs(back - p0) < 0.35, [top, back]);
        await calm(); await sleep(100); await down(); let most = 0; for (let i = 0; i < 16; i++) { await turn(0, 2); await sleep(75); most = Math.max(most, Math.abs(await deg())); } await up(); await sleep(60); const held = await deg(); await sleep(800); const after = await deg(); ok('pulled down against, it stays near', most < 1.7, most); ok('…and what you held down is not taken from you again', Math.abs(after - held) < 1.3 && after > -1.8, [held, after]);
        for (const big of [false, true]) {
            head(big ? 'the inventory, in Max' : 'the inventory, docked'); if (big) { await D.menu('horde'); await click('[data-act="max"]'); await sleep(300); await key('Space'); await until(S + '.locked'); await ev(Q + '.count = 0.02'); await until(Q + ".phase === 'run'"); } await calm();
            await ev('(() => { const r = ' + Q + '; window.__rg.rlLay(r.match, "pile", r.x + 0.3, r.y + 0.5, { goods: [["gun", "saw", 60], ["ammo", "saw", 80], ["ammo", "smg", 40]] }); return 1; })()'); await sleep(80); ok('what lies there says what E does', (await D.ink()).some(t => /M249/.test(t)), await D.ink());
            await key('KeyE'); ok('E opens it and lets the mouse go', await until(B + ' && !document.pointerLockElement', 800) && !(await D.st()).paused); await sleep(150); const over = await ev('(() => { const v = document.querySelector(".rg-view").getBoundingClientRect(); return [...document.querySelectorAll(".rg-bag button, .rg-bag h4")].filter(b => { const r = b.getBoundingClientRect(), u = b.closest("ul"), w = u && u.getBoundingClientRect(); return r.width && (r.left < v.left - 1 || r.right > v.right + 1 || (w && (r.right > w.right + 1 || b.scrollWidth > b.clientWidth + 1))); }).map(b => b.textContent.slice(0, 30)); })()'); ok('nothing sticks out', !over.length, over);
            const xy = () => ev('[' + Q + '.x, ' + Q + '.y]'), y0 = await xy(), shots = await ev(Q + '.shots'); await key('KeyS', 'down'); await sleep(250); await key('KeyS', 'up'); await go(...await at('.rg-bag h4')); await down(); await sleep(120); await up(); { const y1 = await xy(), n = await ev(Q + '.shots'); ok('you can walk, not shoot', Math.hypot(y1[0] - y0[0], y1[1] - y0[1]) > 0.2 && n === shots, [y0, y1, n, shots]); } await ev('(() => { const r = ' + Q + ', l = r.match.loot[0]; r.x = l.x - 0.3; r.y = l.y - 0.5; return 1; })()'); await sleep(150);
            await drag('[data-iv^="near:"][data-iv$=":gun:saw"]', '[data-iv="gun:smg"]'); ok('a gun dragged onto another takes its place', await arms() === 'saw,pistol' && await ev(Q + '.match.loot[0].goods.some(q => q[1] === "smg" && q[0] === "gun")'), await arms()); await key('Space'); await sleep(120); ok('Space takes the rest: no guns, no rounds for one you have not', await ev(Q + '.bag.saw') === 80 && await ev(Q + '.match.loot[0].goods.every(q => q[1] === "smg")'), await ev('JSON.stringify([' + Q + '.bag, ' + Q + '.match.loot[0].goods])'));
            await click('[data-iv^="near:"][data-iv$=":gun:smg"]'); await sleep(120); ok('a click takes one too', await arms() === 'saw,pistol,smg', await arms()); await drag('[data-iv="gun:pistol"]', '[data-zone="near"] h4'); ok('dragged out, it lies there', await arms() === 'saw,smg', await arms()); await go(...await at('[data-iv="bag:ammo:saw"]')); await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'ShiftLeft', key: 'Shift', windowsVirtualKeyCode: 16, modifiers: 8 }); const m = D.at; for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: m[0], y: m[1], button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1, modifiers: 8 }); await key('ShiftLeft', 'up'); await sleep(120); ok('with Shift, half of it', await ev(Q + '.bag.saw') === 40, await ev(Q + '.bag.saw'));
            await ev('(() => { const r = ' + Q + '; r.hand = ["heart", "steady", "legs"]; r.match.calm = 9; return 1; })()'); await until('!!document.querySelector(".rg-up")', 600); await click('[data-iv="card:1"]'); await sleep(120); ok('an upgrade is picked here', await ev(Q + '.cards.steady') === 1 && !(await ev(Q + '.hand')), await ev('JSON.stringify(' + Q + '.cards)'));
            await key('KeyE'); ok('E shuts it, and you aim again', await until('!' + B + ' && ' + S + '.locked', 900) && await D.ran()); await down(); await sleep(200); await up(); ok('…and shoot', await ev(Q + '.shots') > shots); await key('KeyI'); ok('I opens it as well', await until('!!' + B, 800), await ev('(() => { const r = ' + Q + ', S = ' + S + '; return [r.state, r.phase, r.dying, r.wait, r.match.players.length, S.paused, S.locked, r.match.wave, r.match.foes.length, r.hp]; })()')); await key('Escape'); await sleep(250); { const q = await D.st(); ok('Esc shuts it too, without a pause', !(await ev('!!' + B)) && !q.paused, [q.state, q.paused, q.locked, await ev('!!' + B)]); } await until(S + '.locked', 900); await key('KeyE'); await until('!!' + B, 500); await D.away(); await sleep(100); ok('another window: paused, it is shut', (await D.st()).paused && !(await ev('!!' + B))); await D.back();
        }
        ok('it told of no mistake', !(await ev(S + '.told || ""')), await ev(S + '.told'));
};
PARTS.sure = async D => {
    const { ev, ok, head, until, key } = D, now = () => ev('[' + S + '.state, ' + S + '.paused, ' + S + ".ask || '', " + S + '.run.t > 1].join()'), says = () => ev("(document.querySelector('.rg-mid') || {}).textContent || ''");
    const go = async () => { await ev("window.__rg.rgPlay('horde'); (() => { const S = " + S + '; clearTimeout(S.relock); S.locked = true; S.run.count = 0.05; S.last = 0; window.__rg.rgWake(); })(); 1'); await until(S + '.run.t > 1.2', 8000); };
    head('leaving asks first'); await ev(S + ".pick = 'horde'; window.__rg.rgMenu(); 1"); ok('the street is made', await until(S + ".G.at === 'town' && " + S + '.G.body && ' + S + '.G.body.ready && ' + S + '.lit >= 1', 60000)); await go(); ok('a run', await now() === 'run,false,,true', await now());
    await key('Escape'); ok('Esc pauses', await now() === 'run,true,,true'); await key('Escape'); ok('…and again: it asks, the run is still there', await now() === 'run,true,quit,true' && /progress will be lost.*sure/i.test(await says()), await says()); await key('Escape'); ok('Esc there: back to the pause', await now() === 'run,true,,true');
    await key('KeyR'); ok('R asks too', await now() === 'run,true,play,true'); await key('Space'); ok('Space: on with it', (await now()).startsWith('run,false,') && await ev(S + '.run.t > 1')); await ev(S + '.locked = true; 1');
    // From here on paused by hand: with the mouse really held, an Esc sent like this counts for the browser and for the page. The pointer is over the game, as a player's is.
    const halt = async () => { await ev('window.__rg.rgPause(); 1'); await sleep(60); await until('!document.pointerLockElement', 1500); await ev(S + '.hover = true; 1'); }; await halt(); await key('KeyR'); await key('KeyY'); ok('R, then Y: a fresh run', await until(S + ".state === 'run' && !" + S + '.paused && ' + S + '.run.t < 1', 2000), await now()); await ev('(() => { const S = ' + S + '; clearTimeout(S.relock); S.locked = true; S.run.count = 0.05; S.last = 0; window.__rg.rgWake(); })(); 1'); await until(S + '.run.t > 0.3', 5000); await halt(); await key('Escape'); await key('KeyY'); ok('Esc, Esc, Y: out', (await now()).startsWith('menu,'), await now());
    await ev(S + ".pick = 'alley'; window.__rg.rgMenu(); 1"); await until(S + '.lit >= 1', 9000); await ev("window.__rg.rgPlay('alley'); " + S + '.locked = true; 1'); await sleep(300); await halt(); await key('Escape'); ok('a course of half a minute asks nothing', (await now()).startsWith('menu,'));
    head('Performance mode'); await ev(S + ".pick = 'horde'; window.__rg.rgMenu(); 1"); await until(S + ".G.at === 'town' && " + S + '.lit >= 1', 20000); await go(); const look = () => ev('[' + S + '.G.canvas.width / ' + S + '.W, ' + S + '.G.body.ease, ' + S + '.G.thrift || 0]'); const full = await look(); await ev(S + '.set.fast = true; 1'); await sleep(400); const fast = await look(); await ev(S + '.set.fast = false; 1'); await sleep(400); const back = await look();
    ok('on: three quarters of the sharpness, the least of the bodies', Math.abs(fast[0] / full[0] - 0.75) < 0.01 && fast[1] === 2 && fast[2] === 1, [full, fast]); ok('…off: all of it again', JSON.stringify(back) === JSON.stringify(full), [full, back]);
    head('sounds are made once'); const made = () => ev('Object.values(window.__rg.sndS.kept).reduce((n, a) => n + a.length, 0)'); await ev("window.__rg.sndPlay('horn', 1); 1"); const n = await made(); for (let i = 0; i < 5; i++) await ev("window.__rg.sndPlay('horn', 1); 1"); ok('the horn, six times: made once', await ev("window.__rg.sndS.kept.horn1.length") === 1, [n, await made()]);
};

// What goes inside ATCRange.js.
const FILES = { aim: INSIDE + 'Object.assign(window.__rg, { rgToggleMax, sndPlay, rlLay, rlDo, rgTake });\n' };
// Another page in the same browser, its storage its own.
async function more(first, html) {
    const top = new WebSocket((await (await fetch('http://' + new URL(first.ws.url).host + '/json/version')).json()).webSocketDebuggerUrl); await new Promise(r => top.addEventListener('open', r));
    const ask = (method, params) => new Promise(r => { top.onmessage = e => r(JSON.parse(e.data).result); top.send(JSON.stringify({ id: 1, method, params })); });
    const { browserContextId } = await ask('Target.createBrowserContext'), { targetId } = await ask('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true });
    const ws = new WebSocket(first.ws.url.replace(/[^/]+$/, targetId)), wait = {}, errors = []; let id = 0; await new Promise(r => ws.addEventListener('open', r));
    const send = (method, params) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); }), body = Buffer.from(html).toString('base64');
    ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id) { wait[m.id](m); delete wait[m.id]; } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
        else if (m.method === 'Fetch.requestPaused') { const { requestId, request } = m.params; if (request.url.startsWith('https://globalportal.mtbc.com/')) send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }], body }); else if (!lend(send, requestId, request.url, FILES)) send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }); } });
    await send('Runtime.enable'); await send('Page.enable'); await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }); await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: 'https://globalportal.mtbc.com/#/time-absence/attendence-record' });
    const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(x.slice(0, 120) + ': ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text)); return r.result?.result?.value; };
    return { send, ev, errors, ws };
}

async function main() {
    const t0 = Date.now(), B = await boot({ gpu: true, probe: SHIM, inside: FILES }), names = ['bag', 'hands', 'lock', 'panel', 'course', 'moves', 'rifles', 'sure'].filter(n => !only.length || only.includes(n)); quit.pid = B.proc.pid;
    const D0 = hand(B); D0.ok('the range opens', await D0.open()); await anotherTab(D0).catch(e => D0.ok('another tab ran to its end', false, e.message));
    const html = names.length > 1 ? await B.ev("fetch('https://globalportal.mtbc.com/').then(r => r.text())") : '', pages = [B]; for (let i = 1; i < names.length; i++) pages.push(await more(B, html));
    let pass = 0, fail = 0;
    await Promise.all(names.map(async (n, i) => { const D = i ? hand(pages[i]) : D0, t1 = Date.now(); let err; try { if (i) D.ok('the range opens', await D.open()); await PARTS[n](D); } catch (e) { err = e; } if (err) D.ok(n + ' ran to its end', false, err.message.slice(0, 400)); D.ok('no page errors', !D.errors.length, D.errors.slice(0, 3)); pass += D.pass; fail += D.fail; console.log('\n═══ ' + n + ' (' + Math.round((Date.now() - t1) / 1000) + ' s)\n' + D.out.join('\n')); }));
    console.log(`\n${Math.round((Date.now() - t0) / 1000)} s\n${pass} passed, ${fail} failed`); return fail ? 1 : 0;
}
// Chrome dead before boot's exit handler clears its profile: Windows keeps the files a moment longer.
async function quit(code) { if (quit.pid) try { require('child_process').execSync('taskkill /pid ' + quit.pid + ' /T /F', { stdio: 'ignore' }); } catch (_) {} await sleep(800); process.exit(code); }
if (require.main === module) main().catch(e => { console.error(e); return 2; }).then(quit);
module.exports = { hand, SHIM, PARTS, quit };
