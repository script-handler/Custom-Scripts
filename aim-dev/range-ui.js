    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE GAME (panel, loop, input, HUD, menus, Max)
    // ═══════════════════════════════════════════════════════════════════
    // Host API: initRange() · rgDetach() · rgToggleMax() · rgOnThemeChange() · rgLbMode() · rgSyncScoreBtn() · rgLive()
    // A run draws every frame: the hall by range-gl.js, the numbers on a 2D canvas over it (a text change in the page
    // restyles all of it). Menus are elements; behind one, nothing is drawn unless something moves.
    const RG_LIST = ['alley', 'loop', 'depot', 'line', 'draw'], RG_RANK = ['No medal', 'Bronze', 'Silver', 'Gold'];
    const RG_KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run', KeyR: 'reload' };
    // Each gun (camera space, metres): held at the hip, sighted, where its muzzle is (forward, up), how much sights enlarge.
    const RG_HOLD = { pistol: { hip: [0.115, 0.33, -0.135], aim: [0, 0.3, -0.0595], tip: [0.11, 0.038], zoom: 1.22 }, smg: { hip: [0.12, 0.35, -0.15], aim: [0, 0.27, -0.0705], tip: [0.268, 0.029], zoom: 1.32 } };
    const RG_XH = { cross: 'Cross', dot: 'Dot', crossdot: 'Cross + dot', circle: 'Circle' }, RG_INKS = ['#FFFFFF', '#4CF0B0', '#FFE15A', '#4FACFE', '#FF4FD8', '#FF5D73'];
    const RG_ICON = {
        set: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0', max: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', min: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5', close: 'M6 6l12 12M18 6L6 18'
    };
    const rgIcon = k => '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + RG_ICON[k] + '"></path></svg>';
    const rgCard = id => (id === 'line' ? RG_LINE : id === 'draw' ? RG_DRAW : RG_COURSES[id]), rgHallOf = id => (RG_COURSES[id] ? id : 'line');
    const rgTag = id => (id === 'line' ? '60 seconds' : id === 'draw' ? RG_DRAW.rounds + ' draws' : RG_COURSES[id].tag) + ' · ' + RG_GUNS[rgCard(id).gun].name;
    const rgNum = (id, v) => (id === 'line' ? Math.round(v).toLocaleString('en-US') : id === 'draw' ? String(Math.round(v)) : (v / 1000).toFixed(2)), rgUnit = id => (id === 'line' ? 'pts' : id === 'draw' ? 'ms' : 's');
    const rgBest = id => rgS.bests[id] || 0, rgBeats = (id, v, old) => v > 0 && (!old || (id === 'line' ? v > old : v < old));
    const rgDisc = (m, big) => '<i class="rg-m' + (big ? ' is-big' : '') + '" data-m="' + m + '" title="' + RG_RANK[m] + '"></i>';

    const rgS = { root: null, el: null, view: null, gl: null, cv: null, ctx: null, ui: null, G: null, on: false, raf: 0, last: 0, W: 0, H: 0, dpr: 1, max: false, locked: false, raw: false, hover: false,
        state: 'menu', paused: false, sheet: false, pick: 'alley', run: null, res: null, set: null, bests: null, tok: null, keys: {}, ads: false, fire: false, trig: null, tap: false,
        fly: 0, lit: 0, raise: 0, dash: 0, kick: 0, slide: 0, flash: 0, turn: 0, sway: [0, 0], swing: [0, 0], fx: [], holes: [], pops: [], mark: null, foot: 1, say: null, split: null, due: 0, drew: '', boards: [], puffs: [] };
    const rgLive = () => rgS.on && rgS.state === 'run' && !rgS.paused;

    // ── Kept in this browser: how you like to aim, and your bests (the account's; the host syncs them) ──
    function rgLoad() {
        const S = rgS, old = lsJSON('aimLab', null) || {}, set = old.set || {}, x = old.xh || {};
        S.set = Object.assign({ sens: +set.sens || 1, fov: 95, invY: !!set.invY, hold: true, xh: RG_XH[x.xs] ? x.xs : 'cross', ink: x.color || RG_INKS[0], size: 1 }, lsJSON('rangeSettings', null));
        // Odd values left in the browser never reach the mouse or the sheet.
        [['sens', 0.1, 5, 1], ['fov', 75, 115, 95], ['size', 0.6, 2, 1]].forEach(([k, a, b, d]) => { S.set[k] = Math.max(a, Math.min(b, +S.set[k] || d)); });
        if (!/^#[0-9a-f]{6}$/i.test(S.set.ink)) S.set.ink = RG_INKS[0]; if (!RG_XH[S.set.xh]) S.set.xh = 'cross';
        rgBests();
        if (RG_LIST.indexOf(S.set.pick) >= 0) S.pick = S.set.pick;
    }
    const rgBests = () => { const b = lsJSON('rangeBests', null); rgS.bests = b && typeof b === 'object' && !Array.isArray(b) ? b : {}; };
    const rgSave = () => localStorage.setItem('rangeSettings', JSON.stringify(rgS.set));

    // ── The panel ─────────────────────────────────────────────────────
    function initRange() {
        const S = rgS, root = document.getElementById('aim-root');
        if (!root) return;
        rgLoad();
        if (!S.el || !root.contains(S.el)) {
            S.el = document.createElement('div'); S.el.className = 'rg-hud';
            S.el.innerHTML = '<div class="rg-view"><canvas class="rg-gl"></canvas><canvas class="rg-cv"></canvas><div class="rg-ui"></div></div>';
            root.innerHTML = ''; root.appendChild(S.el); S.root = root;
            S.view = S.el.firstChild; [S.gl, S.cv, S.ui] = S.view.children; S.ctx = S.cv.getContext('2d');
            S.G = pglOpen(S.gl, rglInit); S.at = '';
            S.el.addEventListener('click', rgClick); S.el.addEventListener('input', rgInput);
            // In a run the page stays where it is: no menu, no scrolling, no going back on a side button. A driver reset is drawn over.
            ['contextmenu', 'wheel', 'mousedown', 'mouseup'].forEach(t => S.view.addEventListener(t, e => { if (t === 'contextmenu' ? S.state !== 'menu' : rgLive() && !e.target.closest('button')) e.preventDefault(); }, { passive: false }));
            S.gl.addEventListener('webglcontextrestored', rgWake);
            ['pointerenter', 'pointerleave'].forEach((t, i) => S.view.addEventListener(t, () => { S.hover = !i; }));
        }
        if (S.on) return;
        S.on = true; S.calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
        rgListen('addEventListener');
        if (window.ResizeObserver) { S.ro = new ResizeObserver(rgSize); S.ro.observe(S.view); }
        rgOnThemeChange(); rgSize(); rgMenu();
    }
    function rgListen(f) {
        RG_ON.forEach(([on, type, fn, cap]) => (on === 'view' ? rgS.view : on === 'doc' ? document : window)[f](type, fn, cap));
    }
    // mousedown and up, not the pointer's: those tell only the first button down and the last one up.
    const RG_ON = [['view', 'mousedown', rgDown], ['win', 'mouseup', rgUp], ['win', 'resize', rgSize], ['win', 'pointermove', rgMouse], ['win', 'keydown', rgKey, true], ['win', 'keyup', rgKeyUp, true], ['win', 'blur', rgAway], ['doc', 'visibilitychange', rgAway], ['doc', 'pointerlockchange', rgLockChange], ['doc', 'pointerlockerror', rgLockError]];
    // Leaving the panel: a run is dropped, Max and the lock close, the GPU's buffers go back.
    function rgDetach() {
        const S = rgS;
        if (S.max) rgToggleMax();
        if (!S.on) return;
        S.on = S.locked = S.hover = false; cancelAnimationFrame(S.raf); S.raf = 0; clearTimeout(S.relock);
        rgLock(false); rgListen('removeEventListener'); if (S.ro) { S.ro.disconnect(); S.ro = null; }
        sndScene(''); S.state = 'menu'; S.run = null; S.sheet = false; S.gl.width = S.gl.height = 1;
    }
    function rgSize() {
        const S = rgS, W = S.view.clientWidth, H = S.view.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
        if ((!W || !H) && rgLive()) rgPause();    // Game Mode went off under a run
        if (!W || !H || !S.on) return;
        if (W !== S.W || H !== S.H || dpr !== S.dpr || S.cv.width < 2) { Object.assign(S, { W, H, dpr }); S.cv.width = Math.round(W * dpr); S.cv.height = Math.round(H * dpr); }
        rgWake();
    }
    // What the canvas prints with: the theme's face and accent, read when the theme changes.
    function rgOnThemeChange() {
        const S = rgS; if (!S.el) return;
        const w = document.getElementById('total-time-summary'), p = S.max && S.el.parentNode, cyber = !!(w && w.classList.contains('retro-theme'));
        if (p) { p.classList.toggle('retro-theme', cyber); try { (cyber ? [applyCyberTokens, applyCyberShape] : [clearCyberTokens, clearCyberShape]).forEach(f => f(p)); } catch (_) {} }
        S.tok = { font: getComputedStyle(S.el).getPropertyValue('--rg-font').trim() || 'sans-serif', lite: getComputedStyle(S.ui).color, hot: '#FF7D8E', gold: '#FFCE57', good: '#6EF0B4' }; rgWake();
    }

    // ── Max: the panel's own box, as large as the window allows ───────
    function rgToggleMax() {
        const S = rgS; if (!S.el) return;
        S.max = toggleGameMaxModal({ canvasId: 'aim-root', title: 'Shooting Range', panelClass: 'rg-max-panel', onToggle: rgToggleMax,
            build: p => { S.max = true; p.appendChild(S.el); rgOnThemeChange(); }, unbuild: () => { S.max = S.hover = false; S.root.appendChild(S.el); rgOnThemeChange(); } });
        rgSize(); rgUi();
    }

    // ── The run's flow ────────────────────────────────────────────────
    function rgMenu() {
        const S = rgS; rgBests();
        Object.assign(S, { state: 'menu', paused: false, res: null, run: rgNew(RG_COURSES[S.pick] ? 'course' : S.pick, S.pick), fly: 0, raise: 0, fx: [], holes: [], pops: [], say: null });
        // The first boards stand up for the picture.
        S.run.w.targets.forEach(t => { if (t.zone < 2 && !t.no) t.up = 1; });
        rgSwitch(); rgLock(false); sndScene(''); rgUi(); rgSyncScoreBtn(); rgWake();
    }
    function rgSwitch() { const S = rgS, id = rgHallOf(S.pick); if (S.at !== id) { S.at = id; S.lit = 0; } }
    function rgPlay(id) {
        const S = rgS;
        if (!S.G) return;
        if (id) S.pick = id;
        S.set.pick = S.pick; rgSave();
        Object.assign(S, { state: 'run', paused: false, res: null, sheet: false, run: rgNew(RG_COURSES[S.pick] ? 'course' : S.pick, S.pick), fly: S.state === 'menu' ? 0 : 1, raise: 0, dash: 0, kick: 0, flash: 0, sway: [0, 0], swing: [0, 0], fx: [], holes: [], pops: [], mark: null, say: null, split: null, slide: 0, fire: false, trig: null, ads: false, keys: {} });
        if (typeof toggleGameLeaderboard === 'function') toggleGameLeaderboard('aim', false);
        rgSize(); rgSwitch(); sndScene('range'); rgLock(true); rgUi(); rgSyncScoreBtn(); rgWake();
    }
    function rgPause() { const S = rgS; if (!rgLive()) return; Object.assign(S, { paused: true, keys: {}, fire: false, ads: false, trig: null }); sndScene(''); rgLock(false); rgUi(); rgWake(); }
    function rgResume() { const S = rgS; if (S.state !== 'run' || !S.paused) return; S.paused = false; S.sheet = false; if (S.run.mode === 'draw' && S.run.phase === 'run' && S.run.draw !== 'hit') { S.run.round--; rgRound(S.run); } sndScene('range'); rgLock(true); rgUi(); rgWake(); }
    function rgFinish() {
        // The cloud or another tab may have brought better ones since.
        rgBests();
        const S = rgS, r = S.run, id = S.pick, q = rgResult(r), old = rgBest(id), best = !q.fail && r.hits > 0 && rgBeats(id, q.value, old), B = S.bests, clean = r.mode === 'course' && !q.left && !r.nos;
        if (best) { B[id] = q.value; if (r.mode === 'course') (B.splits = B.splits || {})[id] = r.splits; }
        if (q.medal === 3) B.golds = (B.golds || 0) + 1;
        if (clean && id === 'depot') B.clean = 1;
        localStorage.setItem('rangeBests', JSON.stringify(B));
        const was = typeof userXP === 'object' && userXP ? userXP.totalXP || 0 : 0;
        if (!q.fail) awardGameXP('aim', { mode: id, name: r.C.name, medal: q.medal, value: q.value, text: rgNum(id, q.value) + ' ' + rgUnit(id), accuracy: q.acc, hits: r.hits, clean, isHighScore: best, medals: RG_LIST.map(k => rgMedal(k, B[k])) });
        Object.assign(S, { state: 'done', ended: performance.now(), res: Object.assign(q, { id, old, best, xp: Math.max(0, (typeof userXP === 'object' && userXP ? userXP.totalXP || 0 : 0) - was) }), ads: false, fire: false });
        rgLock(false); if (q.medal) sndPlay('bell', q.medal / 3, '', { at: 420 }); rgUi(); rgSyncScoreBtn();
        setTimeout(() => { if (S.state === 'done') sndScene(''); }, 3500);
    }
    // The header's button and its board: the course picked, your last and your best.
    const rgLbMode = () => rgS.pick;
    function rgSyncScoreBtn() {
        const S = rgS, id = S.pick, of = v => (!v ? null : RG_COURSES[id] ? +(v / 1000).toFixed(2) : v);
        if (S.bests && typeof updateGameScoreBtn === 'function') updateGameScoreBtn('aim', S.res && !S.res.fail ? of(S.res.value) : null, of(rgBest(id)), id === 'line' ? '' : ' ' + rgUnit(id));
    }

    // ── The mouse ─────────────────────────────────────────────────────
    // Raw movement first, as pool does; else the browser's. Chrome refuses a new lock for a second or so after Esc let the last go.
    function rgLock(on) {
        const S = rgS, v = S.view; clearTimeout(S.relock);
        if (!on) { if (document.pointerLockElement === v) document.exitPointerLock(); return; }
        if (document.pointerLockElement === v || !v.requestPointerLock) return;
        const go = raw => { S.raw = raw; S.lockTry = raw; const p = v.requestPointerLock(raw ? { unadjustedMovement: true } : undefined); if (p && p.catch) p.catch(() => { if (raw) try { go(false); } catch (_) {} }); };
        try { go(true); } catch (_) { try { go(false); } catch (_) {} }
    }
    function rgLockChange() {
        const S = rgS, on = document.pointerLockElement === S.view, was = S.locked;
        if (was && !on) S.freed = performance.now();
        S.locked = on; S.lockTry = false; S.last = 0;
        // It may arrive after you paused, or a refused try may say "no lock" before the real one comes.
        if (on && !rgLive()) rgLock(false); if (was && !on && rgLive()) rgPause(); else if (S.state === 'run') { rgUi(); rgWake(); }
    }
    function rgLockError() {
        const S = rgS;
        if (S.lockTry || !rgLive()) { S.lockTry = false; return; }
        const wait = 1400 - (performance.now() - (S.freed || 0));
        clearTimeout(S.relock);
        if (wait > 0) S.relock = setTimeout(() => { if (rgLive() && !S.locked) rgLock(true); }, wait); else rgUi();
    }
    function rgMouse(e) {
        const S = rgS;
        if (!S.locked) S.hover = S.view.contains(e.target);    // enter and leave miss a panel shown or moved under a still mouse
        if (!S.locked || !rgLive() || !S.run) return;
        const x = e.movementX || 0, y = e.movementY || 0;
        if (!S.raw && (Math.abs(x) > 500 || Math.abs(y) > 500)) return;    // Chrome's lock spike; raw input has none
        const r = S.run, k = 0.08 * S.set.sens * Math.PI / 180 / (1 + (RG_HOLD[r.C.gun].zoom - 1) * r.ads);
        r.yaw += x * k; r.pitch = Math.max(-1.3, Math.min(1.3, r.pitch + (S.set.invY ? y : -y) * k)); S.swing[0] += x * k; S.swing[1] += y * k;
    }
    function rgDown(e) {
        const S = rgS;
        if (!rgLive() || (e.target.closest && e.target.closest('button'))) return;
        e.preventDefault();
        if (!S.locked) { rgLock(true); return; }
        if (e.button === 2) { S.ads = S.set.hold || !S.ads; return; }
        if (e.button !== 0) return;
        // Shot at the press, not at the next frame; one a moment early waits for the gun.
        const r = S.run, d = Math.max(0, Math.min(0.05, ((e.timeStamp || performance.now()) - S.last) / 1000)), n = r.shots;
        S.fire = true;
        if (r.reload) { sndPlay('dry', 1); return; }
        r.t += d; rgFire(r); r.t -= d; S.trig = r.shots === n && r.cool > 0 ? { till: r.t + 0.15, n } : null; rgEvents();
    }
    function rgUp(e) { if (e.button === 0) rgS.fire = false; else if (e.button === 2 && rgS.set && rgS.set.hold) rgS.ads = false; }
    function rgAway() { if ((document.hidden || !document.hasFocus()) && rgLive()) rgPause(); }

    // ── The keys ──────────────────────────────────────────────────────
    function rgKey(e) {
        const S = rgS, t = e.target;
        if (!S.on || (t && (/^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && t.type !== 'range') || t.isContentEditable)) || !(S.max || S.hover || S.locked || S.view.contains(t)) || !S.W) return;
        const take = () => { e.preventDefault(); e.stopImmediatePropagation(); }, own = t && t.closest && t.closest('.rg-ico'), enter = !own && (e.code === 'Space' || (e.key === 'Enter' && !(t && t.tagName === 'BUTTON')));
        if (S.sheet) { if (e.key === 'Escape') { take(); rgSheet(false); } return; }
        if (rgLive()) {
            if (e.ctrlKey || e.metaKey || /^F\d+$/.test(e.key)) return;
            take(); if (e.key === 'Escape') { rgPause(); return; }
            const k = RG_KEYS[e.code]; if (k) S.keys[k] = true;
            if (k === 'reload') S.tap = true;
            return;
        }
        if (e.repeat && !/^Arrow/.test(e.key)) { if (enter) take(); return; }
        if (S.state === 'menu') {
            if (enter) { take(); rgPlay(); }
            else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { take(); rgPick(RG_LIST[(RG_LIST.indexOf(S.pick) + (e.key === 'ArrowUp' ? 4 : 1)) % 5]); }
        } else if (S.state === 'run') { if (enter) { take(); rgResume(); } else if (e.code === 'KeyR') { take(); rgPlay(); } else if (e.key === 'Escape') { take(); rgMenu(); } }
        else if (enter) { take(); rgPlay(); } else if (e.code === 'KeyN') { take(); rgNext(); } else if (e.key === 'Escape') { take(); rgMenu(); }
    }
    function rgKeyUp(e) { const k = RG_KEYS[e.code]; if (k) rgS.keys[k] = false; }
    const rgNextId = () => RG_LIST[(RG_LIST.indexOf(rgS.pick) + 1) % RG_LIST.length];
    function rgNext() { rgPlay(rgNextId()); }
    function rgPick(id) { const S = rgS; if (S.pick === id) return; S.pick = id; S.set.pick = id; rgSave(); rgMenu(); }
    function rgSheet(on) { rgS.sheet = on; rgUi(); }
    function rgClick(e) {
        const b = e.target.closest('[data-act], [data-pick]'), S = rgS;
        if (!b || !S.el.contains(b) || (S.state === 'done' && performance.now() - S.ended < 600)) return;
        if (b.dataset.pick) { if (S.pick === b.dataset.pick && e.detail > 1) rgPlay(); else rgPick(b.dataset.pick); return; }
        const [act, arg] = b.dataset.act.split(':');
        ({ play: () => rgPlay(), next: rgNext, resume: rgResume, menu: rgMenu, max: rgToggleMax, set: () => rgSheet(true), shut: () => rgSheet(false),
            xh: () => { S.set.xh = arg; rgSave(); rgUi(); }, ink: () => { S.set.ink = arg; rgSave(); rgUi(); }, hold: () => { S.set.hold = arg === '1'; rgSave(); rgUi(); } })[act]();
        // By keyboard, the focus stays on what was pressed.
        if (S.sheet && !e.detail) { const f = S.ui.querySelector('[data-act="' + (act === 'set' ? 'shut' : b.dataset.act) + '"]'); if (f) f.focus(); }
    }
    function rgInput(e) {
        const S = rgS, el = e.target, k = el.dataset && el.dataset.set; if (!k) return;
        S.set[k] = el.type === 'checkbox' ? el.checked : +el.value; rgSave();
        const o = S.el.querySelector('[data-out="' + k + '"]'); if (o) o.textContent = rgSetText(k);
        if (k === 'size') rgXhShow(); if (k === 'fov') rgWake();
    }

    // ── What happened, told to the eye and the ear ────────────────────
    // Where a sound comes from: its side, how far, and how long it takes to arrive.
    function rgEar(p) { const r = rgS.run, x = p[0] - r.x, y = p[1] - r.y, d = Math.hypot(x, y); return { pan: 0.8 * (x * Math.cos(r.yaw) - y * Math.sin(r.yaw)) / Math.max(1, d), far: Math.min(1, d / 26), at: d / 0.343 }; }
    const rgPuff = o => { const S = rgS; S.fx.push(Object.assign({ v: [0, 0, 0], s: 0.1, grow: 0, a: 0, n: [0, 0, 0], k: 0, g: 0, t: 0, life: 0.4, turn: Math.random() * 0.99 }, o)); if (S.fx.length > 90) S.fx.shift(); };
    const rgRnd = a => (Math.random() * 2 - 1) * a, rgOff = (p, n, k, j) => p.map((v, i) => v + n[i] * k + rgRnd(j || 0));
    // k: what was hit → its hole [colour, size] (or none), its dust, its chips, its sound.
    const RG_HIT = {
        wood: { hole: [[0.55, 0.42, 0.26], 0.03], dust: [0.5, 0.4, 0.27], chip: [0.68, 0.47, 0.26], snd: 'ply' }, floor: { hole: [[0.3, 0.28, 0.27], 0.034], dust: [0.45, 0.42, 0.4], chip: [0.4, 0.38, 0.36], snd: 'stone' },
        barrel: { spark: true, snd: 'drum' }, target: { chip: [0.72, 0.55, 0.34], snd: 'board' }, roof: { snd: 'stone' }, none: {}
    };
    function rgImpact(e, head) {
        const S = rgS, h = RG_HIT[e.kind] || RG_HIT.wood, n = e.n;
        if (h.snd) sndPlay(h.snd, e.kind === 'target' ? (head ? 1 : 0.5) : Math.random(), '', rgEar(e.p));
        if (h.hole) { S.holes.push([...rgOff(e.p, n, 0.012), h.hole[1], ...h.hole[0], 1, ...n, 2 + Math.random() * 0.99]); if (S.holes.length > 110) S.holes.shift(); }
        if (h.dust) rgPuff({ p: rgOff(e.p, n, 0.08), v: n.map(v => v * 0.5), s: 0.09, grow: 0.55, c: h.dust, a: 0.34, life: 0.55 });
        if (h.chip) for (let i = 0; i < 6; i++) rgPuff({ p: rgOff(e.p, n, 0.04), v: n.map((v, j) => v * (0.8 + Math.random()) + rgRnd(1.1) + (j === 2 ? 0.7 : 0)), s: 0.012 + 0.014 * Math.random(), c: h.chip, a: 1, k: 3, g: 8, life: 0.5 });
        if (h.spark) { for (let i = 0; i < 7; i++) rgPuff({ p: rgOff(e.p, n, 0.03), v: n.map(v => v * 2 * Math.random() + rgRnd(2.2)), s: 0.024, c: [1, 0.5, 0.14], g: 7, life: 0.16 + 0.2 * Math.random() }); rgPuff({ p: rgOff(e.p, n, 0.05), s: 0.16, c: [1, 0.7, 0.3], life: 0.07 }); }
    }
    const rgTally = (text, ink) => rgS.pops.push({ text, ink, t: 0 });
    function rgEvents() {
        const S = rgS, r = S.run, line = r.mode === 'line';
        r.ev.splice(0).forEach((e, i, all) => {
            if (e.k === 'count') sndPlay('timer', 0.4);
            else if (e.k === 'go') { sndPlay('timer', 1); S.say = { text: r.mode === 'draw' ? 'Wait for the target' : 'Go', t: 0, life: r.mode === 'draw' ? 1.4 : 0.6 }; }
            else if (e.k === 'call') { if (e.z && r.mode === 'course') { const t = Math.round(rgNow(r) * 1000), was = ((S.bests.splits || {})[S.pick] || {})[e.z]; r.splits[e.z] = t; S.split = was ? { d: (t - was) / 1000, t: 0 } : null; } }
            else if (e.k === 'pop') sndPlay('popup', 1, '', rgEar([e.t.x, e.t.y]));
            else if (e.k === 'shot') {
                const f = r.yaw, side = [Math.cos(f), -Math.sin(f), 0], fwd = [Math.sin(f), Math.cos(f), 0], eye = [r.x, r.y, RG_EYE];
                sndPlay(r.C.gun, 1, '', { pan: 0.06 * (1 - r.ads) }); if (r.C.gun === 'pistol' || r.ammo % 3 === 0) sndPlay('brass', 1, '', { pan: 0.55, at: 360 + 140 * Math.random() });
                S.flash = S.kick = S.slide = 1; S.turn = Math.random();
                rgPuff({ p: eye.map((v, j) => v + fwd[j] * 0.42 + side[j] * 0.13 * (1 - r.ads) + (j === 2 ? -0.07 : 0)), v: side.map((v, j) => v * (1.1 + 0.5 * Math.random()) + rgRnd(0.2) + (j === 2 ? 1.3 : 0)), s: 0.0048, c: [0.95, 0.58, 0.16], a: 1, k: 3, g: 9.8, life: 0.7 });
                rgImpact(e, all.some(q => q.k === 'hit' && q.head));
            }
            else if (e.k === 'hit') { S.mark = { t: 0, head: e.head }; if (e.pts) rgTally('+' + e.pts, e.head ? 'gold' : 'white'); else if (e.head && r.mode === 'course') rgTally('−' + RG_HEAD + ' s', 'gold');
                if (r.mode === 'course' && r.w.targets.every(t => t.no || t.st === 'hit')) { S.say = { text: 'All down', sub: 'On to the finish', t: 0, life: 1.4 }; sndPlay('bell', 1 / 3, '', { at: 160 }); } }
            else if (e.k === 'no') { S.mark = { t: 0, bad: true }; sndPlay('nope', 1); rgTally(line ? '−50' : '+' + RG_NO + ' s', 'hot'); }
            else if (e.k === 'step') { S.foot = -S.foot; sndPlay('step', e.run ? 1 : 0.4, '', { pan: 0.14 * S.foot }); }
            else if (e.k === 'reload') sndPlay('reload', r.C.gun === 'pistol' ? 1 : 0.5);
            else if (e.k === 'tick') sndPlay('timer', 0.3);
            else if (e.k === 'early') { sndPlay('nope', 1); S.say = { text: 'Too early', sub: e.n + ' of ' + RG_FALSE + ' false starts', hot: true, t: 0, life: 1.3 }; }
            else if (e.k === 'drawn') S.say = { text: e.ms + ' ms', sub: 'Draw ' + r.round + ' of ' + r.C.rounds, t: 0, life: 0.9 };
            else if (e.k === 'end') { sndPlay('timer', 1); rgFinish(); }
        });
    }

    // ── The loop ──────────────────────────────────────────────────────
    function rgWake() { const S = rgS; if (S.on && !S.raf) S.raf = requestAnimationFrame(rgLoop); }
    function rgLoop(ts) {
        const S = rgS; S.raf = 0;
        if (!S.on || !S.run || !S.W) return;
        const gap = S.last ? (ts - S.last) / 1000 : 0, beat = getFrameInterval() / 1000, r = S.run, run = rgLive() && S.locked, dt = Math.min(gap, r.mode === 'draw' && run ? 0.5 : 0.05), k = S.keys; S.last = ts;
        if (run) {
            rgStep(r, dt, { f: (k.f ? 1 : 0) - (k.b ? 1 : 0), s: (k.r ? 1 : 0) - (k.l ? 1 : 0), run: !!k.run, ads: S.ads, fire: S.fire, trig: !!S.trig, reload: S.tap || !!k.reload });
            S.tap = false; if (S.trig && (r.shots !== S.trig.n || r.t > S.trig.till)) S.trig = null;
            if (S.drew === 'go') rgShown(r);
            rgEvents();
        }
        // Quick draw: the gun waits low, unless you hold the sights up.
        const low = r.mode === 'draw' && S.state === 'run' && r.draw !== 'go' && r.draw !== 'hit' && !S.ads ? 0.66 : 1;
        const fade = (v, to, s) => (to > v ? Math.min(to, v + dt / s) : Math.max(to, v - dt / s)), calm = S.calm;
        if (S.state !== 'menu') { S.fly = calm ? 1 : fade(S.fly, 1, 1.5); if (S.fly > 0.75) S.raise = fade(S.raise, low, S.raise < low && r.mode === 'draw' && r.phase === 'run' ? 0.12 : 0.35); }
        S.dash = fade(S.dash, run && r.sprint ? 1 : 0, 0.18); S.kick *= Math.exp(-15 * dt);
        // The slide: back with each shot, and it stays back on an empty magazine till the new one is in.
        S.slide = r.phase !== 'ready' && r.ammo === 0 && (!r.reload || r.reload > 0.15 * r.gun.reload) ? 1 : Math.max(0, S.slide - dt / 0.08);
        S.flash = Math.max(0, S.flash - dt / 0.05);
        // The hands trail the turn.
        [0, 1].forEach(i => { S.sway[i] += (Math.max(-0.05, Math.min(0.05, S.swing[i])) - S.sway[i]) * Math.min(1, dt * 12); S.swing[i] *= Math.exp(-14 * dt); });
        S.fx = S.fx.filter(f => { f.t += dt; f.v[2] -= f.g * dt; f.p = f.p.map((v, i) => v + f.v[i] * dt); return f.t < f.life && f.p[2] > 0; });
        S.pops = S.pops.filter(p => (p.t += dt) < 0.9); if (S.mark && (S.mark.t += dt) > 0.22) S.mark = null; if (S.say && (S.say.t += dt) > S.say.life) S.say = null; if (S.split && (S.split.t += dt) > 1.8) S.split = null;
        // ⚙️ Game FPS: the run goes on every frame, the picture as often as asked, to the nearest frame the screen has.
        S.due += gap; if (run && S.due + Math.min(gap, 0.017) / 2 < beat) { rgWake(); return; }
        const since = S.due; S.due = 0; S.drew = r.draw;
        const ok = rgPaint(since > 1.4 * beat && since < 0.4), lights = ok && S.lit < 1;
        if (lights) S.lit = calm ? 1 : Math.min(1, S.lit + Math.max(dt, 0.008) / 0.45);
        rgPrint();
        if (run || (rgLive() && S.fly < 1) || ok === false || lights || S.fx.length || S.state === 'done' && (S.fly < 1 || S.flash > 0)) rgWake(); else S.last = 0;
    }
    // Where you look from: over the course in the menu, down to your eyes as a run starts.
    function rgCam() {
        const S = rgS, r = S.run, w = r.w, H = RG_HOLD[r.C.gun], a = r.ads * r.ads * (3 - 2 * r.ads), step = r.walked / 0.85 * Math.PI, amp = S.calm ? 0 : Math.min(1.3, Math.hypot(r.vx, r.vy) / 3.7) * (1 - 0.8 * a), area = Math.sqrt(S.W * S.H), e = S.fly * S.fly * (3 - 2 * S.fly);
        const mix = (p, q) => p + (q - p) * a, bob = Math.abs(Math.sin(step)), eye = [r.x, r.y, RG_EYE - 0.03 * amp * bob], look = [r.yaw + r.kick[1], r.pitch + r.kick[0]], dip = r.reload ? Math.pow(Math.sin(Math.PI * (1 - r.reload / r.gun.reload)), 0.6) : 0, low = 1 - S.raise, k = S.kick;
        const [sx, sy] = w.start, over = [sx, Math.max(0.4, sy - 1.3), 3.35], turn = 0.55 * Math.atan2(w.W / 2 - sx, w.H / 2 - sy), sway = S.sway.map(v => v * (1 - 0.85 * a));
        const cam = { eye: eye.map((v, i) => over[i] + (v - over[i]) * e), yaw: turn + (look[0] - turn) * e, pitch: -0.23 + (look[1] + 0.23) * e, roll: 0.006 * amp * Math.sin(step), focal: 0.6325 * area / Math.tan(S.set.fov * Math.PI / 360) * (1 + (H.zoom - 1) * a), dim: S.lit * (S.state === 'done' ? 0.45 : S.paused ? 0.6 : 1), time: r.t };
        const o = [mix(H.hip[0], H.aim[0]) - sway[0] * 0.35 + 0.006 * amp * Math.sin(step), mix(H.hip[1], H.aim[1]) - 0.032 * k, mix(H.hip[2], H.aim[2]) + sway[1] * 0.3 - 0.006 * amp * bob - 0.1 * dip - 0.3 * low - 0.025 * S.dash];
        const rot = [mix(0.02, 0) + 0.085 * k * (1 - 0.55 * a) - 0.5 * dip - 0.7 * low - 0.16 * S.dash, mix(-0.03, 0) + sway[0] * 1.1 + 0.55 * S.dash, 0.32 * dip + sway[0] * 1.4 - 0.12 * S.dash];
        const lit = Math.min(1, S.G.hall ? 0.75 + 0.35 * Math.min(1, S.G.hall.lamps.reduce((s, l) => s + Math.exp(-((l[0] - r.x) ** 2 + (l[1] - r.y) ** 2) / 9), 0)) : 1);
        S.focal = cam.focal; if (S.raise > 0) cam.gun = { o, r: rot, focal: 0.632 * area, light: lit * cam.dim, slide: 0.027 * Math.min(1, S.slide * 1.5) };
        return cam;
    }
    function rgPaint(late) {
        const S = rgS, r = S.run;
        if (S.G && S.G.bad) { S.G = null; rgUi(); }
        if (!S.G) return null;
        rglLoad(S.G, r.w, S.at);
        const cam = rgCam(), F = cam.gun, H = RG_HOLD[r.C.gun], boards = S.boards, puffs = S.puffs;
        boards.length = 0; puffs.length = 0;
        r.w.targets.forEach(t => {
            if (!(t.up > 0)) return;
            // It overshoots a little and shivers; knocked, it carries the hole down with it.
            const q = r.t - t.at - 0.14, shake = t.st === 'up' && t.up >= 1 && q < 1 && S.state !== 'menu' ? -0.05 * Math.exp(-7 * q) * Math.sin(30 * q) : 0, m = t.mark && t.mark[0], nx = Math.sin(t.dir), ny = Math.cos(t.dir);
            boards.push([t.x, t.y, t.dir, 1 - (1 - t.up) * (1 - t.up), t.z, t.no ? 3 : Math.floor(Math.abs(t.id) * 7) % 3, shake, 0, m ? (m[0] - t.x) * ny - (m[1] - t.y) * nx : 0, m ? m[2] - t.z : 0, m ? 1 : 0, 0]);
        });
        S.holes.forEach(h => puffs.push(h));
        S.fx.forEach(f => { const q = 1 - f.t / f.life, c = f.a ? f.c : f.c.map(v => v * q); puffs.push([...f.p, f.s + f.grow * f.t, ...c, f.a * q, ...f.n, f.k + f.turn]); });
        if (S.flash > 0 && F) {
            // The flame stands where the muzzle shows, a step out in the hall, and lights it.
            const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), D = 0.95, ty = F.o[1] + H.tip[0], q = F.focal / cam.focal / ty * D, x = F.o[0] * q, z = (F.o[2] + H.tip[1] + F.r[0] * H.tip[0]) * q, f = S.flash, big = r.C.gun === 'smg' ? 0.85 : 1;
            const at = [sy * cp * D + cy * x - sy * sp * z, cy * cp * D - sy * x - cy * sp * z, sp * D + cp * z].map((v, i) => cam.eye[i] + v), t = S.turn;
            puffs.push([...at, 0.36 * big, f, 0.42 * f, 0.1 * f, 0, 0, 0, 0, 1 + t * 0.99], [...at, 0.2 * big, f, 0.8 * f, 0.4 * f, 0, 0, 0, 0, 1 + (t * 7) % 0.99], [...at, 0.3 * big, 0.5 * f, 0.2 * f, 0.05 * f, 0, 0, 0, 0, 0]);
            cam.flash = [...at, 3 * f];
            if (f === 1) rgPuff({ p: at, v: [sy * 0.4, cy * 0.4, 0.28], s: 0.09, grow: 0.5, c: [0.42, 0.41, 0.42], a: 0.16, life: 0.6 });
        }
        return rglDraw(S.G, { W: S.W, H: S.H, dpr: S.dpr, late, makeCanvas: (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }) }, cam, boards, puffs, F ? r.C.gun : '');
    }
