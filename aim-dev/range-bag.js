    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE INVENTORY (what lies near you, your bag, your guns; its rules: range-supply.js)
    // ═══════════════════════════════════════════════════════════════════
    // Tab opens it and lets the mouse go; you can still walk, not shoot, and nothing waits for you. A thing is dragged where it should go, or clicked: near you, it is taken; yours, it is put down. The upgrades after a wave are picked here too.
    //   ivOpen, ivShut, ivKey     in and out; the keys while it is open
    //   ivUse                     E, without opening it: what lies before you (rlOffer)
    //   ivShow                    drawn again when something in it has changed, never under a drag
    //   ivDown                    a click or a drag
    //   ivCall, ivPrint           what the picture says of upgrades; what is left of the picture's print behind it
    const IV_ROUND = { pistol: '.45', eagle: '.50 AE', smg: '.45', shotgun: '12 gauge', rifle: '5.56 mm', saw: '5.56 mm, belted', bolt: '.338', lynx: '.50 BMG' }, IV_INK = { pistol: '#D9A441', eagle: '#E07A3C', smg: '#D9A441', shotgun: '#C8453A', rifle: '#6FA85A', saw: '#6FA85A', bolt: '#B7BDC9', lynx: '#E07A3C' };
    const ivSay = op => { const r = rgS.run; if (r.match.net) rnAsk(op.map(v => (v === undefined ? null : v))); else rlDo(r.match, r, op); }, ivNear = r => (r.match.net ? (rnNet.run && rnNet.run.near) || [] : rlNear(r.match, r));
    const ivCan = () => { const r = rgS.run; return rgLive() && !!r.match && !!r.bag && r.phase === 'run' && r.state === 'up' && !r.dying && !r.over && !(r.wait > 0); };
    const ivUse = () => { const r = rgS.run; if (ivCan() && !rlBusy(r.match, r) && rlOffer(r.match, r)) ivSay(['use']); };
    function ivOpen() {
        const S = rgS; if (S.bag || !ivCan()) return false; S.bag = { sig: '', drag: null }; Object.assign(S, { fire: false, ads: false, trig: null }); ivSay(['open']); sndPlay('cloth', 1); S.letGo = document.pointerLockElement === S.view; rgLock(false); rgUi(); ivShow(); rgWake(); return true;
    }
    // back: the mouse is taken again.
    function ivShut(back = true) { const S = rgS; if (!S.bag) return; if (S.bag.drag) S.bag.drag.end(); S.bag = null; if (S.run && S.run.match) ivSay(['shut']); if (S.state !== 'run') return; sndPlay('cloth', 0.7); rgUi(); if (back && rgLive()) rgLock(true); }
    function ivKey(e) {
        const r = rgS.run, n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code); if (e.code === 'KeyI' || e.code === 'Tab' || e.key === 'Escape') { if (!e.repeat) ivShut(); return true; }
        if (e.code === 'Space' || e.code === 'KeyE') { if (!e.repeat) ivSay(['all']); return true; } if (n && r.hand) { if (!e.repeat) ivSay(['card', n[1] - 1]); return true; } return false;
    }

    // ── What it shows ─────────────────────────────────────────────────
    // A gun from its right side, its muzzle to the left: drawn once from its own model, point by point with how near each is, twice as large as it is shown.
    const IV_PIC = {}, IV_W = 420, IV_H = 150;
    function ivPic(a) {
        const m = rgGunBody(a).C.done(), A = m.all, w = m.wide, I = m.at, W = 2 * IV_W, H = 2 * IV_H, T = []; let y0 = 9, y1 = -9, z0 = 9, z1 = -9;
        for (let i = 0; i < I.length; i += 3) { const l = [I[i] * w, I[i + 1] * w, I[i + 2] * w]; if (Math.floor(A[l[0] + 9] % 256 / 32) === 7 || l.reduce((n, k) => n + A[k + 3], 0) < -0.1) continue; T.push(l); for (const k of l) { y0 = Math.min(y0, A[k + 1]); y1 = Math.max(y1, A[k + 1]); z0 = Math.min(z0, A[k + 2]); z1 = Math.max(z1, A[k + 2]); } }
        const s = Math.min((W - 32) / (y1 - y0), (H - 24) / (z1 - z0), 1800), X = y => W / 2 - (y - (y0 + y1) / 2) * s, Y = z => H / 2 - (z - (z0 + z1) / 2) * s, near = new Float32Array(W * H).fill(-9), big = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = big.getContext('2d'), P = g.createImageData(W, H), D = P.data;
        for (const l of T) {
            const i = l[0], v = l.map(k => { return [X(A[k + 1]), Y(A[k + 2]), A[k], A[k + 3], A[k + 4], A[k + 5]]; }), [p, q, r] = v, area = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]); if (Math.abs(area) < 1e-6) continue; const ink = [A[i + 6] >> 16 & 255, A[i + 6] >> 8 & 255, A[i + 6] & 255], lo = j => Math.max(0, Math.floor(Math.min(p[j], q[j], r[j]))), hi = (j, n) => Math.min(n - 1, Math.ceil(Math.max(p[j], q[j], r[j])));
            for (let y = lo(1), ye = hi(1, H); y <= ye; y++) for (let x = lo(0), xe = hi(0, W); x <= xe; x++) {
                const b = ((x - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (y - p[1])) / area, c = ((q[0] - p[0]) * (y - p[1]) - (x - p[0]) * (q[1] - p[1])) / area, o = 1 - b - c; if (b < -0.001 || c < -0.001 || o < -0.001) continue; const at = y * W + x, d = o * p[2] + b * q[2] + c * r[2]; if (d <= near[at]) continue; near[at] = d;
                const n = [3, 4, 5].map(k => o * p[k] + b * q[k] + c * r[k]), L = Math.hypot(...n) || 1, f = 0.5 + 0.62 * Math.max(0, (0.5 * n[0] + 0.15 * n[1] + 0.8 * n[2]) / L) + 0.16 * Math.max(0, n[0] / L); for (let k = 0; k < 3; k++) D[at * 4 + k] = Math.min(255, (ink[k] * 0.95 + 26) * f); D[at * 4 + 3] = 255;
            }
        }
        g.putImageData(P, 0, 0); const cv = Object.assign(document.createElement('canvas'), { width: IV_W, height: IV_H }), c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(big, 0, 0, IV_W, IV_H); return cv;
    }
    // All of them, one at a time, while you are in the menu; what is wanted sooner is made as it is wanted.
    function ivAhead() { const seen = rgS.bag ? [...rgS.ui.querySelectorAll('canvas[data-gun]')].map(q => q.dataset.gun) : [], next = seen.concat(Object.keys(IV_ROUND)).find(a => !IV_PIC[a]); if (!next || rgS.picking) return; rgS.picking = true; const go = () => { rgS.picking = false; if (!rgS.on || IV_PIC[next]) return; rgClay.low = !!(rgS.G && rgS.G.low); try { IV_PIC[next] = ivPic(next); } catch (_) { IV_PIC[next] = document.createElement('canvas'); } rgClay.low = false; ivPaint(); ivAhead(); }; if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 3000 }); else setTimeout(go, 60); }
    function ivPaint() { const u = rgS.ui; if (u) u.querySelectorAll('canvas[data-gun]').forEach(q => { const p = IV_PIC[q.dataset.gun]; if (!p || q.dataset.done || !p.width) return; q.dataset.done = 1; q.getContext('2d').drawImage(p, 0, 0, q.width, q.height); }); }
    const ivGun = a => '<canvas data-gun="' + a + '" width="' + IV_W + '" height="' + IV_H + '" aria-hidden="true"></canvas>';
    // Three rounds; a grenade; a cross.
    const ivSign = (k, a) => '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">' + (k === 'ammo' ? [4, 10, 16].map(x => '<path fill="' + IV_INK[a] + '" d="M' + x + ' 20.5V9.6c0-2.6 1.3-4.4 2-6.1.7 1.7 2 3.500 2 6.1v10.900z"/><path fill="rgba(0,0,0,.38)" d="M' + x + ' 12h4v1.300h-4zM' + x + ' 18.500h4v2h-4z"/>').join('') : k === 'nade' ? '<path fill="#7E9A5C" d="M12 9a6.200 6.200 0 1 1 0 12.400A6.200 6.200 0 0 1 12 9z"/><path fill="#C9CFBE" d="M9.800 5h5.400v3.600H9.800zM15.400 5h1.800l2.600 6.200-1.700.7z"/>' : '<path fill="' + RD_INK.heal + '" d="M9 4h6v5h5v6h-5v5H9v-5H4V9h5z"/>') + '</svg>';
    const ivName = (k, a) => (k === 'nade' ? 'Grenades' : k === 'kit' ? 'Healing packs' : RG_GUNS[a].name + (k !== 'ammo' ? '' : '<s>' + (RG_GUNS[a].pump ? ' shells' : ' rounds') + '</s>')), ivSub = (k, a) => (k === 'gun' ? rgStyle(RG_GUNS[a]).split(' · ')[0] : k === 'ammo' ? IV_ROUND[a] : k === 'nade' ? 'Q to hold one' : 'H to put one on');
    const ivRow = (id, k, a, n, most, more) => '<li><button type="button" class="rg-it is-' + k + (more || '') + '" data-iv="' + id + '" title="' + ivName(k, a).replace(/<.?s>/g, '') + '">' + (k === 'gun' ? ivGun(a) : ivSign(k, a)) + '<span><b>' + ivName(k, a) + '</b><small>' + ivSub(k, a) + '</small></span><em>' + n + (most ? '<i>/' + most + '</i>' : '') + '</em></button></li>';
    function ivHTML() {
        const S = rgS, r = S.run, near = ivNear(r), arms = r.arms.filter(a => !RG_GUNS[a].nade), key = k => '<kbd>' + k + '</kbd>', free = rlRoom(r) - arms.filter(a => !RG_HIPS.includes(a)).length, bag = Object.keys(RG_GUNS).filter(a => r.bag[a] > 0 || (arms.includes(a) && r.bag[a] === 0));
        const lies = near.map(([id, kind, l]) => (near.length > 1 || kind !== 'pile' ? '<li class="rg-ivk">' + (kind === 'drop' ? 'Supply drop' : kind === 'cache' ? 'Supplies' : 'On the ground') + '</li>' : '') + (l.length ? l.map(([k, a, n]) => ivRow('near:' + id + ':' + k + ':' + a, k, a, n, 0, k === 'ammo' && !arms.includes(a) ? ' is-odd' : '')).join('') : '<li class="rg-ivn">Empty</li>')).join('') || '<li class="rg-ivn">Nothing within reach. What you put down lies here.</li>';
        const slot = a => { const i = r.arms.indexOf(a), G = rgGun(r, a), held = a === r.arm; return '<li data-slot="' + i + '"><button type="button" class="rg-gun' + (held ? ' is-held' : '') + '" data-iv="gun:' + a + '" title="' + G.name + (held ? ', in your hands' : ': click to hold it') + '">' + key(i + 1) + '<b>' + G.name + '</b><em>' + (held ? r.ammo : rlIn(r, a)) + '<i>/' + (r.bag[a] || 0) + '</i></em>' + ivGun(a) + '</button>' + (arms.length > 1 ? '<button type="button" class="rg-off" data-iv="off:' + a + '" title="Put it down">Drop</button>' : '') + '</li>'; }, hole = t => '<li class="rg-hole" data-slot="">' + t + '</li>';
        const cards = !r.hand ? '' : '<section class="rg-ups" aria-label="Upgrades"><h4>Pick an upgrade' + (r.draws ? '<button type="button" class="rg-off" data-iv="card:3">' + key(4) + 'Deal again (' + r.draws + ')</button>' : '') + '</h4><ul>' + r.hand.map((k, i) => { const C = RM_CARDS[k], had = r.cards[k] || 0, G = r.gun.nade ? rgGun(r, r.before) : r.gun, gain = C.tune ? rhGains(G, C).map(([n, a, b]) => n + ' ' + a + ' → ' + b).join(', ') : ''; return '<li><button type="button" class="rg-up' + (C.gun ? ' is-gun' : '') + '" data-iv="card:' + i + '">' + key(i + 1) + '<span><b>' + C.name + (had ? ' ' + 'I'.repeat(had + 1) : '') + '</b><small>' + C.say + '</small>' + (gain ? '<u>' + gain + '</u>' : '') + '</span></button></li>'; }).join('') + '</ul></section>';
        return '<div class="rg-bag' + (r.hand ? ' has-ups' : '') + '" role="dialog" aria-label="Inventory">' + cards + '<div class="rg-ivc"><section data-zone="near"><h4>Near you</h4><ul>' + lies + '</ul></section><section data-zone="bag"><h4>Your bag</h4><ul>' + bag.map(a => ivRow('bag:ammo:' + a, 'ammo', a, r.bag[a], RG_GUNS[a].keep, arms.includes(a) ? '' : ' is-odd')).join('') + ivRow('bag:nade:', 'nade', '', r.nades.n, r.nades.most) + ivRow('bag:kit:', 'kit', '', r.kits.n, RG_KIT.most) + '</ul></section>' +
            '<section data-zone="guns"><h4>Your guns</h4><ul>' + arms.filter(a => !RG_HIPS.includes(a)).map(slot).join('') + (free > 0 ? hole(free > 1 ? free + ' free slots' : 'A free slot') : '') + arms.filter(a => RG_HIPS.includes(a)).map(slot).join('') + (arms.some(a => RG_HIPS.includes(a)) ? '' : hole('No sidearm')) + '</ul></section></div>' +
            '<div class="rg-ivf"><div class="rg-ivh" title="Health"><b></b><i></i></div><button type="button" class="rg-b is-small is-go" data-iv="all"><kbd>Space</kbd>Take supplies</button><p>Drag things, or click them. With Shift: half.</p><button type="button" class="rg-b is-small" data-iv="shut"><kbd>Tab</kbd>Close</button></div></div>';
    }
    function ivShow() {
        const S = rgS, r = S.run, B = S.bag; if (!B || B.drag) return; if (!ivCan() && !(r.wait > 0)) { ivShut(); return; }
        const hp = String(Math.ceil(r.hp)), h = S.ui.querySelector('.rg-ivh'); if (h && h.firstChild.textContent !== hp) { h.firstChild.textContent = hp; h.style.setProperty('--q', Math.max(0, Math.min(1, r.hp / (r.most || 100)))); h.classList.toggle('is-hot', r.hp < 35); }
        const sig = JSON.stringify([ivNear(r), r.arms, r.arm, r.ammo, r.mags, r.bag, r.nades.n, r.kits.n, r.hand, r.draws, r.cards]); if (sig === B.sig && S.ui.firstChild) return; B.sig = sig;
        const at = document.activeElement, id = at && S.ui.contains(at) && at.dataset ? at.dataset.iv : '', top = [...S.ui.querySelectorAll('.rg-ivc ul')].map(q => q.scrollTop); S.ui.innerHTML = ivHTML(); S.ui.querySelectorAll('.rg-ivc ul').forEach((q, i) => { q.scrollTop = top[i] || 0; }); ivPaint(); ivAhead(); B.sig = sig; if (id) { const b = S.ui.querySelector('[data-iv="' + id + '"]'); if (b) b.focus({ preventScroll: true }); }
    }

    // ── What is done with it ──────────────────────────────────────────
    // id: what was clicked, or dragged; to: over what it was let go, a zone or a gun's place, null for a click. half: half of it.
    function ivDo(id, to, half) {
        const S = rgS, r = S.run, [f, ...v] = id.split(':'), part = n => (half && n > 1 ? Math.ceil(n / 2) : undefined), zone = to && to.zone; if (!S.bag) return;
        if (f === 'shut') ivShut(); else if (f === 'all') ivSay(['all']); else if (f === 'card') ivSay(['card', +v[0]]);
        else if (f === 'near') { if (zone === 'near') return; const [l, k, a] = v, q = ((ivNear(r).find(q => q[0] === +l) || [])[2] || []).find(q => q[0] === k && q[1] === a); if (q) ivSay(k === 'gun' ? ['take', +l, k, a, undefined, to && to.slot >= 0 ? to.slot : undefined] : ['take', +l, k, a, part(q[2])]); }
        else if (f === 'bag') { if (to && zone !== 'near') return; ivSay(['drop', v[0], v[1], part(rlHas(r, v[0], v[1]))]); }
        else if (f === 'off' || (f === 'gun' && zone === 'near')) ivSay(['drop', 'gun', v[0]]);
        else if (f === 'gun' && !to) S.taps['g' + r.arms.indexOf(v[0])] = true;
    }
    // Pressed on something: let go where it is, that is a click; moved, it goes with the mouse and is let go over what lights up.
    function ivDown(e) {
        const S = rgS, b = S.bag && e.button === 0 && e.target.closest('[data-iv]'); if (!b || S.bag.drag) return; e.preventDefault(); const id = b.dataset.iv, can = /^(near|bag|gun):/.test(id), x0 = e.clientX, y0 = e.clientY; let ghost = null, over = null;
        const at = q => { const z = q && q.closest && q.closest('[data-zone]'), s = q && q.closest && q.closest('[data-slot]'); return z ? { zone: z.dataset.zone, slot: s && s.dataset.slot !== '' ? +s.dataset.slot : -1, el: s && /^near:\d+:gun/.test(id) ? s : z } : null; }, light = q => { const el = q && q.zone !== (id.startsWith('near') ? 'near' : id.startsWith('bag') ? 'bag' : 'guns') ? q.el : null; if (el === over) return; if (over) over.classList.remove('is-over'); over = el; if (over) over.classList.add('is-over'); };
        const move = q => {
            if (!ghost) { if (!can || Math.hypot(q.clientX - x0, q.clientY - y0) < 6) return; const w = b.getBoundingClientRect(); ghost = b.cloneNode(true); ghost.className += ' rg-ghost'; ghost.style.width = Math.min(260, w.width) + 'px'; S.ui.firstChild.appendChild(ghost); ghost.querySelectorAll('canvas').forEach(c => { delete c.dataset.done; }); ivPaint(); b.classList.add('is-gone'); }
            const o = S.ui.firstChild.getBoundingClientRect(); ghost.style.transform = 'translate(' + (q.clientX - o.left - 24) + 'px,' + (q.clientY - o.top - 20) + 'px)'; light(at(document.elementFromPoint(q.clientX, q.clientY)));
        }, end = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', end); light(null); b.classList.remove('is-gone'); if (ghost) ghost.remove(); if (S.bag) S.bag.drag = null; }, up = q => { const to = ghost ? at(document.elementFromPoint(q.clientX, q.clientY)) : null, was = !!ghost, half = q.shiftKey; end(); if (!was) ivDo(id, null, half); else if (to) ivDo(id, to, half); rgWake(); };
        S.bag.drag = { end }; window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', end);
    }
    // By keyboard: a button pressed with Enter.
    const ivClick = e => { const b = rgS.bag && !e.detail && e.target.closest('[data-iv]'); if (b) ivDo(b.dataset.iv, null, e.shiftKey); };

    // ── On the picture ────────────────────────────────────────────────
    // Behind it: only the red when it hurts.
    const ivPrint = (c, W, H) => { const r = rgS.run; rhRed(c, W, H, Math.max(rgS.hurt * 0.75, r.hp < 35 ? 0.35 + 0.2 * Math.sin(r.t * 7) : 0)); };
    // Upgrades wait: a line under the count.
    function ivCall(r, { u, X, T, top, put, wide, cap }) { const calm = r.match.calm, t = calm > 0 && calm < 4 ? 'You get the first upgrade in ' + Math.ceil(calm) : 'Upgrade ready', y = top + 40 * u; put(t, X + 14 * u, y, 18, T.gold); cap('Tab', X - wide(t, 18) / 2 - 34 * u, y, 14); }
