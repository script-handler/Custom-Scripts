    // ═══ Keystorm UI: panel, input, caret and ghost, HUD, results, weak keys, Max ═══
    const KS_I = {
        kb: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
        ghost: '<path d="M5 21V11a7 7 0 0 1 14 0v10l-2.3-1.6L14.3 21 12 19.4 9.7 21l-2.4-1.6Z"/><circle cx="9.5" cy="11" r="1"/><circle cx="14.5" cy="11" r="1"/>',
        max: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', exit: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
        trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7"/>',
        restart: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>'
    };
    const ksSvg = (k, cls) => `<svg class="ks-i${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${KS_I[k]}</svg>`;
    const ksEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const KS_TOK = ['panel', 'border', 'inner', 'inner-b', 'track', 'text', 'muted', 'accent', 'on-accent', 'ink', 'ok', 'danger', 'display'];
    const KS_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
    const ksS = { root: null, el: null, st: null, run: null, phase: 'ready', paused: false, raf: 0, cw: 10, lh: 36, cpl: 30, top: 0, starts: [0], wEls: {}, cum: [], tabAt: 0, res: null, max: false, lastSec: 0 };
    const ksQ = s => ksS.el.querySelector(s);
    const ksNum = (el, v) => { if (el && el._v !== v) { el._v = v; el.style.setProperty('--n', Math.abs(v)); el.classList.toggle('is-neg', v < 0); } };

    // ── Build ─────────────────────────────────────────────────────────
    function ksBuild(root) {
        const h = document.createElement('div'), tile = (k, l) => `<div class="ks-tile t-${k}"><span class="l">${l}</span><span class="v"><b class="ks-n"></b><u></u></span><i class="ks-bar"><i></i></i></div>`;
        h.className = 'ks'; h.dataset.layout = 'compact';
        h.innerHTML =
            `<div class="ks-top"><span class="ks-brand"><i>${ksSvg('kb')}</i><b>Keystorm</b></span>` +
            `<div class="ks-seg" role="group" aria-label="Mode"><button type="button" data-act="mode:text">Text</button><button type="button" data-act="mode:code">Code</button></div>` +
            `<div class="ks-tiers" role="group" aria-label="Difficulty">${Object.keys(KS_TIERS).map(t => `<button type="button" data-act="tier:${t}">${KS_TIERS[t].name}</button>`).join('')}</div>` +
            `<span class="ks-prac"><b>Practice</b><span>Drilling <em class="ks-dk"></em> · no records saved</span></span>` +
            `<span class="ks-rt"><button type="button" class="ks-b ks-gh" data-act="ghost">${ksSvg('ghost')}Ghost</button><button type="button" class="ks-b ks-xd" data-act="undrill">Exit drill</button>` +
            `<span class="ks-best">${ksSvg('trophy')}<b></b><i>best</i></span><button type="button" class="ks-b ks-mx" data-act="max" aria-label="Max view" title="Max view">${ksSvg('max', 'is-in')}${ksSvg('exit', 'is-out')}<span>Exit</span></button></span></div>` +
            `<div class="ks-hud">${tile('time', 'Time') + tile('wpm', 'WPM') + tile('acc', 'Accuracy') + tile('gh', 'Ghost')}</div>` +
            `<div class="ks-box"><div class="ks-prompt">Start typing. The clock starts on your first key.</div><div class="ks-txt"></div>` +
            `<div class="ks-focus"><button type="button" class="ks-b is-p" data-act="focus">${ksSvg('kb')}Click to focus</button><span></span></div>` +
            `</div>` +
            `<div class="ks-res"></div><div class="ks-keys" role="dialog" aria-label="Weak keys"></div>` +
            `<div class="ks-foot"><span class="ks-fl"></span><span class="ks-gl">${ksSvg('ghost')}<b class="ks-n"></b> wpm <i class="a">ahead of</i><i class="z">behind</i> your ghost</span><span><kbd>Esc</kbd>restart</span></div>` +
            // The input sits on the panel, not in the text box, so results keep Esc and Tab+Enter.
            `<textarea class="ks-in" aria-label="Type the text shown" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>`;
        root.innerHTML = ''; root.appendChild(h);
        ksS.root = root; ksS.el = h; ksS.inp = ksQ('.ks-in'); ksS.txt = ksQ('.ks-txt');
        ksS.n = { time: ksQ('.t-time .ks-n'), bar: ksQ('.t-time .ks-bar i'), wpm: ksQ('.t-wpm .ks-n'), acc: ksQ('.t-acc .ks-n'), gh: ksQ('.t-gh .ks-n'), gl: ksQ('.ks-gl .ks-n') };
        h.addEventListener('click', ksOnClick);
        const i = ksS.inp;
        i.addEventListener('keydown', ksOnKey);
        i.addEventListener('focus', () => ksFocus(true)); i.addEventListener('blur', () => ksFocus(false));
        ['paste', 'drop', 'cut'].forEach(ev => i.addEventListener(ev, e => e.preventDefault()));
        i.addEventListener('input', () => { i.value = ''; });
        ksQ('.ks-box').addEventListener('mousedown', e => { if (!e.target.closest('button')) { e.preventDefault(); i.focus({ preventScroll: true }); } });
        if (window.ResizeObserver) new ResizeObserver(() => ksMeasure() && ksRender()).observe(ksQ('.ks-box'));
        if (document.fonts) document.fonts.addEventListener('loadingdone', () => ksMeasure() && ksRender());
    }

    // ── Lifecycle ─────────────────────────────────────────────────────
    function initKeystorm() {
        const root = document.getElementById('typist-root'); if (!root) return;
        if (!ksS.st) ksS.st = ksLoad();
        if (!ksS.el || !root.contains(ksS.el)) { if (!ksS.max) ksBuild(root); }
        if (!ksS.run) ksNew();
        ksSync(); ksMeasure(); ksRender();
        ksS.inp.focus({ preventScroll: true });
    }
    // Leaving the panel: Max closes and a run in progress is dropped (no XP).
    function ksDetach() {
        if (ksS.max) ksToggleMax();
        if (ksS.raf) cancelAnimationFrame(ksS.raf); ksS.raf = 0;
        if (ksS.phase === 'run') ksNew();
    }
    // same: replay the last passage (race its ghost); otherwise a random one, never the last.
    function ksNew(drill, same) {
        const st = ksS.st, o = ksS.run, n = ksPassages(st.mode, st.tier), last = o && !o.drill && o.mode === st.mode && o.tier === st.tier ? o.p : -1;
        let p = same && last >= 0 ? last : Math.floor(Math.random() * (last >= 0 ? n - 1 : n)); if (!same && last >= 0 && p >= last) p++;
        ksS.run = ksNewRun(st.mode, drill ? 'normal' : st.tier, drill ? { drill } : { p });
        ksS.phase = 'ready'; ksS.paused = false; ksS.top = 0; ksS.lastSec = 0; ksS.res = null; ksS.cum = [];
        const g = !drill && st.gh && st.gs[ksGhostKey(ksS.run)]; ksS.curve = g ? g[1] : null;
        if (ksS.raf) cancelAnimationFrame(ksS.raf); ksS.raf = 0;
        if (ksS.el) { ksQ('.ks-res').innerHTML = ''; ksSheet(false); ksSync(); ksMeasure(); ksRender(); ksHud(0); }
    }
    const ksRestart = () => { ksNew(ksS.run && ksS.run.drill); ksS.inp.focus({ preventScroll: true }); };

    // Classes, labels and the best: everything that only changes with the state.
    function ksSync() {
        const S = ksS, st = S.st, run = S.run, h = S.el; if (!h) return;
        const drill = !!run.drill, code = run.mode === 'code';
        h.classList.toggle('is-run', S.phase === 'run'); h.classList.toggle('is-done', S.phase === 'done');
        h.classList.toggle('is-drill', drill); h.classList.toggle('is-code', code); h.classList.toggle('is-gh', !!S.curve);
        h.querySelectorAll('[data-act^="mode:"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.act === 'mode:' + st.mode));
        h.querySelectorAll('[data-act^="tier:"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.act === 'tier:' + st.tier));
        ksQ('.ks-gh').setAttribute('aria-pressed', st.gh);
        if (drill) ksQ('.ks-dk').textContent = run.drill.join(' · ');
        const b = st.bests[ksBestKey(st.mode, st.tier)];
        ksQ('.ks-best b').textContent = b ? b.score.toLocaleString('en-US') : '—';
        ksQ('.ks-fl').textContent = drill ? 'Weighted toward your weakest keys' : code && S.phase !== 'ready' ? 'Enter ends a line · indents are auto'
            : st.gh && !S.curve ? 'No ghost on this text yet: finish it to set one' : 'Best · ' + KS_MODES[st.mode] + ' ' + KS_TIERS[st.tier].name + ' · ' + (b ? b.score.toLocaleString('en-US') + ' pts' : 'none yet');
        ksSyncScoreBtn();
    }
    function ksSyncScoreBtn() {
        const S = ksS; if (!S.st || typeof updateGameScoreBtn !== 'function') return;
        const b = S.st.bests[ksBestKey(S.st.mode, S.st.tier)];
        updateGameScoreBtn('typist', S.res && S.res.valid ? S.res.score : null, b ? b.score : null);
    }
    const ksLbMode = () => ksS.st ? ksS.st.tier : 'normal';
    const ksLbDim = () => ksS.st ? ksS.st.mode : 'text';

    // ── Text window: measured once per layout, redrawn when the current word leaves its line ──
    function ksMeasure() {
        const S = ksS, t = S.txt; if (!t || !t.offsetWidth) return false;
        const p = document.createElement('span'); p.className = 'ks-probe'; p.textContent = '0123456789'.repeat(10); t.appendChild(p);
        const cw = p.offsetWidth / 100, lh = parseFloat(getComputedStyle(t).lineHeight) || 36; p.remove();
        const cpl = Math.max(12, Math.floor(t.clientWidth / cw) - 1), ch = cpl !== S.cpl || Math.abs(cw - S.cw) > 0.01 || lh !== S.lh;
        S.cw = cw; S.lh = lh; S.cpl = cpl;
        return ch;
    }
    const ksRows = () => ksS.run.mode === 'code' ? 5 : 3;
    function ksLineOf(w) { const s = ksS.starts; let lo = 0, hi = s.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m] <= w) lo = m; else hi = m - 1; } return lo; }
    function ksRender() {
        const S = ksS, run = S.run, t = S.txt; if (!t || !run) return;
        S.starts = ksWrap(run.W, S.cpl);
        const rows = ksRows(), cur = ksLineOf(run.cur), keep = run.mode === 'code' ? 2 : 1;
        S.top = Math.max(0, Math.min(S.top, cur), cur - keep);
        let html = '';
        S.wEls = {};
        for (let l = S.top; l < S.top + rows && l < S.starts.length; l++) {
            const a = S.starts[l], b = l + 1 < S.starts.length ? S.starts[l + 1] : run.W.length;
            html += '<div class="ks-l">' + '<span class="ks-ind"></span>'.repeat(run.W[a].ind);
            for (let w = a; w < b; w++) html += (w > a ? ' ' : '') + `<span class="ks-w" data-w="${w}">` + ksWordState(run, w).map(c => `<i class="${c[1]}">${ksEsc(c[0])}</i>`).join('') + '</span>';
            html += (run.W[b - 1].nl ? '<span class="ks-nl">↵</span>' : '') + '</div>';
        }
        t.innerHTML = html + '<i class="ks-car"></i><i class="ks-gc"><b>PB</b></i>';
        t.querySelectorAll('.ks-w').forEach(e => { S.wEls[e.dataset.w] = e; });
        S.car = t.querySelector('.ks-car'); S.gc = t.querySelector('.ks-gc'); S.gcAt = null;
        ksCaret(); ksGhost();
    }
    // A word's letters: classes change, extras come and go.
    function ksPaint(w) {
        const el = ksS.wEls[w]; if (!el) return;
        const st = ksWordState(ksS.run, w);
        while (el.children.length > st.length) el.lastChild.remove();
        st.forEach((c, i) => {
            let e = el.children[i];
            if (!e) { e = document.createElement('i'); el.appendChild(e); }
            if (e.className !== c[1]) e.className = c[1];
            if (c[1] === 'x' && e.textContent !== c[0]) e.textContent = c[0];
        });
    }
    // Column of a word's first letter on its line: displayed widths (extras push the rest along).
    function ksCol(w) {
        const run = ksS.run, a = ksS.starts[ksLineOf(w)];
        let c = run.W[a].ind * 2;
        for (let i = a; i < w; i++) c += Math.max(run.W[i].t.length, (run.inp[i] || '').length) + 1;
        return c;
    }
    // x from the letter itself when it is drawn (a measured width drifts over a long word if the font settles late); else col × width.
    const ksXY = (row, col, w, k) => { const c = ksS.wEls[w] && ksS.wEls[w].children, n = c ? c.length : 0, x = !n ? col * ksS.cw : k < n ? c[k].offsetLeft : c[n - 1].offsetLeft + c[n - 1].offsetWidth; return `translate(${x.toFixed(1)}px,${(row * ksS.lh).toFixed(1)}px)`; };
    function ksCaret() {
        const S = ksS, run = S.run; if (!S.car) return;
        S.car.style.transform = ksXY(ksLineOf(run.cur) - S.top, ksCol(run.cur) + (run.inp[run.cur] || '').length, run.cur, (run.inp[run.cur] || '').length);
    }
    // The ghost reads its best run's characters at this moment and walks the same text.
    function ksGhost() {
        const S = ksS, run = S.run, gc = S.gc; if (!gc) return;
        if (!S.curve) { gc.style.opacity = '0'; return; }
        const W = run.W, cum = S.cum;
        while (cum.length <= W.length) cum.push(cum.length ? cum[cum.length - 1] + W[cum.length - 1].t.length + 1 : 0);
        const g = ksGhostAt(S.curve, S.phase === 'run' ? run.el : 0);
        let lo = 0, hi = W.length - 1;
        while (lo < hi) { const m = (lo + hi + 1) >> 1; if (cum[m] <= g) lo = m; else hi = m - 1; }
        const row = ksLineOf(lo) - S.top, at = row < 0 || row >= ksRows() ? null : ksXY(row, ksCol(lo) + Math.min(W[lo].t.length, Math.floor(g - cum[lo])), lo, Math.min(W[lo].t.length, Math.floor(g - cum[lo])));
        if (at === S.gcAt) return;
        S.gcAt = at; gc.style.opacity = at ? '' : '0'; if (at) gc.style.transform = at;
    }

    // ── Input ─────────────────────────────────────────────────────────
    function ksOnKey(e) {
        const S = ksS, now = performance.now(), k = e.key;
        if (!e.isTrusted || e.isComposing || e.altKey || e.metaKey) return;
        if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); ksRestart(); return; }
        if (k === 'Tab') { e.preventDefault(); S.tabAt = now; return; }
        if (k === 'Enter' && now - S.tabAt < 1000) { e.preventDefault(); S.tabAt = 0; ksRestart(); return; }
        if (e.ctrlKey && k !== 'Backspace') return;
        if (k.length !== 1 && k !== 'Enter' && k !== 'Backspace') return;
        e.preventDefault();
        if (S.phase === 'done' || S.paused) return;
        if (S.phase === 'ready') { if (k === 'Backspace' || k === 'Enter') return; S.phase = 'run'; S.run.t0 = now; S.run.lastAt = now; ksSync(); S.raf = requestAnimationFrame(ksLoop); }
        const run = S.run, ch = ksKey(run, e.ctrlKey ? 'Clear' : k, now);
        if (!ch) return;
        const cur = ksLineOf(run.cur);
        if (cur - S.top > (run.mode === 'code' ? 2 : 1) || cur < S.top || run.W.length > S.starts[S.starts.length - 1] + 40) ksRender();
        else { ch.forEach(ksPaint); ksCaret(); }
        ksNum(S.n.acc, Math.round(ksAcc(run) * 100));
    }
    // Focus: blurring a live run pauses the clock; focusing again resumes it.
    function ksFocus(on) {
        const S = ksS; if (!S.el) return;
        const now = performance.now(), live = S.phase === 'run';
        S.el.classList.toggle('is-blur', !on && S.phase !== 'done');
        if (!on) ksQ('.ks-focus span').textContent = (live ? 'Paused at ' + ksClock(KS_SECS * 1000 - (now - S.run.t0)) + ' · k' : 'K') + 'eys reach the game only while it has focus';
        if (!live) return;
        if (!on && !S.paused) { S.paused = true; S.run.el = now - S.run.t0; if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; }
        if (on && S.paused) { S.paused = false; S.run.t0 = now - S.run.el; S.raf = requestAnimationFrame(ksLoop); }
    }
    const ksClock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

    function ksOnClick(e) {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const S = ksS, st = S.st, [act, arg] = b.dataset.act.split(':');
        if (act === 'mode' || act === 'tier') { st[act] = arg; ksSave(st); ksNew(); }
        else if (act === 'ghost') { st.gh = !st.gh; ksSave(st); ksNew(); }
        else if (act === 'restart') ksNew(S.res && S.res.drill);
        else if (act === 'again') ksNew(null, true);
        else if (act === 'undrill') ksNew();
        else if (act === 'drill') { const w = ksWeak(st).map(x => x.k); if (w.length) ksNew(w); }
        else if (act === 'keys') ksSheet(true);
        else if (act === 'back') ksSheet(false);
        else if (act === 'max') { ksToggleMax(); return; }
        if (act !== 'keys' && S.inp) S.inp.focus({ preventScroll: true });
    }

    // ── Clock and HUD: live numbers are custom properties (counters), never text ──
    function ksLoop(ts) {
        const S = ksS, run = S.run; S.raf = 0;
        if (S.phase !== 'run' || S.paused) return;
        run.el = ts - run.t0;
        const sec = Math.min(KS_SECS, Math.floor(run.el / 1000));
        if (sec > S.lastSec) { S.lastSec = sec; ksSample(run, sec); ksHud(sec); }
        if (run.el >= KS_SECS * 1000) { ksFinish(); return; }
        ksGhost();
        S.raf = requestAnimationFrame(ksLoop);
    }
    function ksHud(sec) {
        const S = ksS, run = S.run, left = KS_SECS - sec, N = S.n, tm = N.time;
        tm.style.setProperty('--m', Math.floor(left / 60)); tm.style.setProperty('--s', left % 60);
        N.bar.style.transform = `scaleX(${(sec / KS_SECS).toFixed(3)})`;
        const net = run.net[sec] || 0, wpm = sec ? Math.round(ksWpm(net, sec * 1000)) : 0;
        ksNum(N.wpm, wpm); ksNum(N.acc, Math.round(ksAcc(run) * 100));
        S.el.classList.toggle('is-live', sec > 0);
        if (S.curve && sec) {
            const d = Math.round(ksWpm(net - ksGhostAt(S.curve, sec * 1000), sec * 1000));
            ksNum(N.gh, d); ksNum(N.gl, d);
            S.el.classList.toggle('is-behind', d < 0);
        }
    }

    // ── Results ───────────────────────────────────────────────────────
    function ksXp(fn) { const x0 = typeof userXP === 'object' && userXP ? userXP.totalXP || 0 : 0; try { fn(); } catch (_) {} return Math.max(0, (typeof userXP === 'object' && userXP ? userXP.totalXP || 0 : 0) - x0); }
    function ksFinish() {
        const S = ksS, run = S.run, st = S.st;
        ksSample(run, KS_SECS);
        const sm = ksSummary(run), rec = ksRecord(st, run, sm), gw = S.curve ? Math.round(ksWpm(S.curve[KS_SECS] || 0, KS_SECS * 1000)) : null;
        const xp = rec.valid ? ksXp(() => awardGameXP('typist', { score: sm.score, wpm: sm.wpm, accuracy: sm.acc, tier: run.tier, mode: run.mode, isHighScore: rec.isBest })) : 0;
        S.res = Object.assign({ drill: run.drill, mode: run.mode, tier: run.tier, xp, ghostW: gw, ghostC: S.curve }, sm, rec);
        S.phase = 'done'; S.el.classList.remove('is-blur');
        if (typeof sfxTone === 'function') sfxTone(rec.isBest ? 1320 : 740, 220, 'triangle', 0.07);
        ksQ('.ks-res').innerHTML = ksResHtml(S.res);
        ksSync();
    }
    function ksChart(r, W, H, cls) {
        const X = i => (W * 0.06 + i * (W * 0.94 - 4) / KS_SECS).toFixed(1), wp = (c, i) => i ? ksWpm(c, i * 1000) : 0;
        const ys = r.curve.map(wp).slice(1), gs = r.ghostC ? r.ghostC.map(wp).slice(1) : [], hi = Math.min(300, Math.max(60, ...ys.slice(2), ...gs.slice(2)) * 1.1), lo = Math.min(...ys.slice(4), ...gs.slice(4), hi) * 0.8;
        const Y = v => (H - 6 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo) * (H - 14)).toFixed(1), line = a => a.map((v, i) => X(i + 1) + ',' + Y(v)).join(' ');
        const g = [Math.ceil(lo / 20) * 20, Math.floor(hi / 20) * 20].filter((v, i, a) => v > lo && v < hi && a.indexOf(v) === i);
        return `<svg class="${cls}" viewBox="0 0 ${W} ${H}" role="img" aria-label="WPM each second, ending at ${r.wpm}">` +
            g.map(v => `<line x1="0" x2="${W}" y1="${Y(v)}" y2="${Y(v)}"/><text x="0" y="${Y(v) - 3}">${v}</text>`).join('') +
            (gs.length ? `<polyline class="g" points="${line(gs)}"/>` : '') + `<polyline class="y" points="${line(ys)}"/>` +
            r.errs.slice(1).map((n, i) => n ? `<circle cx="${X(i + 1)}" cy="${Y(ys[i])}" r="3.5"/>` : '').join('') + '</svg>';
    }
    function ksHeat(big) {
        const st = ksS.st, weak = ksWeak(st).map(x => x.k);
        return `<div class="ks-kb${big ? ' is-big' : ''}" role="img" aria-label="Keyboard heatmap${weak.length ? ': ' + weak.join(', ') + ' are missed most' : ''}">` +
            KS_ROWS.map((r, i) => `<div style="padding-left:${i * (big ? 16 : 10) + (i > 1 ? 12 : 0)}px">` + r.split('').map(k =>
                `<span class="${weak.includes(k) ? 'is-w' : ''}" style="--h:${Math.min(45, Math.round(ksMissRate(st, k) * 340))}%">${k}</span>`).join('') + '</div>').join('') + '</div>';
    }
    function ksResHtml(r) {
        const fmt = n => n.toLocaleString('en-US'), weak = ksWeak(ksS.st), wk = weak.map(x => x.k).join(' · ');
        const gv = r.ghostW === null ? '' : r.wpm >= r.ghostW ? `<span class="is-ok">${ksSvg('ghost')}Beat your ghost by +${r.wpm - r.ghostW} wpm</span>` : `<span class="is-bad">${ksSvg('ghost')}Ghost won by ${r.ghostW - r.wpm} wpm</span>`;
        const tag = r.drill ? '<span class="ks-nb">Practice</span>' : !r.valid ? '<span class="ks-nb is-bad">Not saved</span>' : r.isBest ? '<span class="ks-nb is-ok">New best</span>' : '';
        const delta = r.drill || !r.valid ? '' : r.prev ? `<em class="${r.score >= r.prev ? 'is-ok' : ''}">${r.score >= r.prev ? '+' : '−'}${fmt(Math.abs(r.score - r.prev))} vs your best</em>` : '<em>First best set</em>';
        return `<div class="ks-rl"><div class="ks-rh"><span class="ks-chip">${r.drill ? 'Drill' : KS_MODES[r.mode] + ' · ' + KS_TIERS[r.tier].name} · ${KS_SECS} s</span>${tag}</div>` +
            `<div class="ks-score"><b>${fmt(r.score)}</b><i>pts</i>${delta}</div>` +
            `<div class="ks-t4">${[['WPM', r.wpm, 1], ['Accuracy', r.acc + '%'], ['Raw', r.raw], ['Consistency', r.cons + '%']].map(t => `<div${t[2] ? ' class="is-ink"' : ''}><span>${t[0]}</span><b>${t[1]}</b></div>`).join('')}</div>` +
            `<div class="ks-chars"><b>${r.chars[0]}</b> correct · <b>${r.chars[1]}</b> wrong · <b>${r.chars[2]}</b> extra · <b>${r.chars[3]}</b> missed</div>` +
            `<div class="ks-gv">${gv}${r.xp ? `<span class="ks-xp">+${r.xp} XP</span>` : ''}</div>` +
            `<div class="ks-btns"><button type="button" class="ks-b is-p" data-act="restart">${ksSvg('restart')}Restart</button>${r.drill ? '' : `<button type="button" class="ks-b" data-act="again">${ksSvg('ghost')}Same text</button>`}` +
            `<button type="button" class="ks-b is-cmp" data-act="keys">${ksSvg('kb')}Weak keys</button><button type="button" class="ks-b is-mx" data-act="drill"${weak.length ? '' : ' disabled'}>${weak.length ? 'Drill ' + wk : 'Drill: play more first'}</button></div></div>` +
            `<div class="ks-rr"><div class="ks-card ks-chart"><div class="ks-lg"><b>WPM each second</b><span class="y">You</span>${r.ghostC ? '<span class="g">Ghost</span>' : ''}<span class="e">Error</span></div>${ksChart(r, 346, 96, 'c-s')}${ksChart(r, 674, 220, 'c-m')}</div>` +
            `<div class="ks-card ks-heat"><div class="ks-lg"><b>Weak keys</b><span class="n">Miss rate per key, recent runs count most${wk ? ' · ' + wk + ' missed most' : ''}</span></div>${ksHeat(true)}</div></div>`;
    }
    // Compact: the weak-keys sheet over the results.
    function ksSheet(on) {
        const S = ksS, box = ksQ('.ks-keys'); S.el.classList.toggle('is-sheet', on);
        if (!on) { box.innerHTML = ''; return; }
        const weak = ksWeak(S.st);
        box.innerHTML = `<div class="ks-kh"><div><b>Weak keys</b><span>Miss rate per key, recent runs count most</span></div><button type="button" class="ks-b" data-act="back" aria-label="Close">${ksSvg('x')}</button></div>` + ksHeat(false) +
            `<div class="ks-leg">Miss rate <span>0%</span>${[0, 3, 6, 9, 12].map(p => `<i style="--h:${Math.round(p * 3.4)}%"></i>`).join('')}<span>12%+</span></div>` +
            (weak.length ? '<div class="ks-wl"><span class="ks-cap">Weakest three</span>' + weak.map(x => `<div><kbd>${x.k}</kbd><b>${Math.round(x.rate * 100)}% missed</b><i>${x.ms} ms avg</i></div>`).join('') + '</div>'
                : '<p class="ks-cap">Play a few runs to find your weak keys.</p>') +
            `<div class="ks-btns"><button type="button" class="ks-b is-p" data-act="drill"${weak.length ? '' : ' disabled'}>Drill ${weak.map(x => x.k).join(' · ')}</button><button type="button" class="ks-b" data-act="back">Back</button></div>`;
    }

    // ── Max: 1280 × 800, scaled to fit; the panel moves in whole and copies the widget's theme tokens ──
    function ksOnThemeChange() { ksSyncMaxTheme(); if (ksS.el && ksMeasure()) ksRender(); }
    function ksSyncMaxTheme() {
        const f = ksS.maxFrame, src = document.getElementById('total-time-summary'); if (!f || !src) return;
        const cs = getComputedStyle(src);
        KS_TOK.forEach(k => f.style.setProperty('--att-' + k, cs.getPropertyValue('--att-' + k)));
        f.classList.toggle('retro-theme', src.classList.contains('retro-theme'));
    }
    function ksFitMax() {
        const S = ksS; if (!S.maxFrame) return;
        const k = Math.min(1, (window.innerWidth - 32) / 1280, (window.innerHeight - 32) / 800);
        S.maxPanel.style.width = Math.round(1280 * k) + 'px'; S.maxPanel.style.height = Math.round(800 * k) + 'px';
        S.maxFrame.style.transform = 'scale(' + k + ')';
    }
    // The host's overlay fades in (0.3 s), and focus cannot land in a hidden element: retry until it sticks.
    function ksLayout(max) { const S = ksS, f = (n) => { S.inp.focus({ preventScroll: true }); if (document.activeElement !== S.inp && n < 12) setTimeout(f, 50, n + 1); }; S.el.dataset.layout = max ? 'max' : 'compact'; S.max = max; ksMeasure(); ksRender(); f(0); }
    function ksBuildMax(panel) {
        const S = ksS;
        S.maxPanel = panel; S.maxFrame = document.createElement('div'); S.maxFrame.className = 'ks-max-frame';
        panel.appendChild(S.maxFrame); S.maxFrame.appendChild(S.el);
        ksSyncMaxTheme(); ksFitMax(); window.addEventListener('resize', ksFitMax); ksLayout(true);
    }
    function ksUnbuildMax() {
        const S = ksS;
        window.removeEventListener('resize', ksFitMax);
        if (S.root) S.root.appendChild(S.el);
        S.maxFrame = null; S.maxPanel = null; ksLayout(false);
    }
    function ksToggleMax() {
        if (!ksS.el || typeof toggleGameMaxModal !== 'function') return;
        ksS.max = toggleGameMaxModal({ canvasId: 'typist-root', title: 'Keystorm', panelClass: 'ks-max-panel', build: ksBuildMax, unbuild: ksUnbuildMax, onToggle: ksToggleMax });
    }
