// ATCChat.js: chat between the leaderboard's players. The widget (AttendanceTimeCheckerPlus.js, loadChat) runs it as new Function('ATC', code).
// A message goes to the sync bot (chat-send, one run for up to 8), which puts it, locked for its two people, into the chat's own gist
// (chat.json on the board says which). This reads that gist, opens what is this account's, and draws the window.
//   ATC.chat = { open(clientId | ''), close(), state }
// Kept in this browser, under atcChat: { queue, run, sends, seen: { clientId: ms }, all }. Several tabs share it.
const D = document, KEEP = 7 * 864e5, LONG = 500, BATCH = 8, GAP = 30000, A_DAY = 40, KEY = 'atcChat';
const S = { gist: '', etag: '', msgs: [], known: null, noise: new Set(), opened: new Map(), key: null, keyText: '', used: 0, at: 0, rest: 0, reading: null, asked: 0, to: '', pick: false, find: '', drafts: {}, el: null, sig: {}, back: null, trouble: '' };
const time = { open: 10000, shut: 60000, gap: GAP, look: 45000, again: 90000, tick: 1000 };        // a test shortens them
const QUICK = ['👍', '👏', '😂', '😮', '🔥', '😅', '😤', 'GG'];
const esc = t => ATC.esc(String(t == null ? '' : t)).replace(/"/g, '&quot;'), me = () => ATC.me();
const player = id => ATC.players().find(p => p.clientId === id), nameOf = id => (player(id) || {}).displayName || 'Not on the board any more';

function load() { let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch (_) {} return Object.assign({ queue: [], run: null, sends: [], seen: {}, all: 0 }, d && typeof d === 'object' ? d : {}); }
function change(f) { const d = load(), was = JSON.stringify(d); if (!ATC.plus()) return d; f(d); const now = JSON.stringify(d); if (now !== was) try { localStorage.setItem(KEY, now); } catch (_) {} return d; }

// ── Locks: AES-GCM, iv · text · tag, as the bot's chatSeal makes them ──
const utf = t => new TextEncoder().encode(t), bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const aes = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
async function unseal(key, about, b64) { const b = bytes(b64); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: utf(about) }, key, b.subarray(12)))); }
// This account's key, wrapped by the bot with this browser's own secret.
async function takeKey(text) {
    if (S.key && text === S.keyText) return;
    S.key = null; S.keyText = text;
    try {
        const mac = await crypto.subtle.importKey('raw', utf(await ATC.proof()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
        const k = await unseal(await aes(await crypto.subtle.sign('HMAC', mac, utf('atc-chat-wrap'))), 'chat-key', JSON.parse(text).k);
        if (k.id === me()) { S.key = await aes(bytes(k.key)); S.noise.clear(); S.opened.clear(); }
    } catch (_) {}
}

// ── Reading ──
function read() { return S.reading || (S.reading = readNow().catch(e => { S.trouble = 'Can’t reach GitHub right now'; console.warn('ATCChat: read', e); }).finally(() => { S.reading = null; S.at = Date.now(); draw(); })); }
async function readNow() {
    if (!ATC.social.chat) { await ATC.reg(); if (!ATC.social.chat) { ATC.social.needKey = true; return; } }
    const id = ATC.social.chat.id;
    if (id !== S.gist) { S.gist = id; S.etag = ''; }
    const r = await ATC.gist(id, S.etag);
    if (r.status === 304) { S.trouble = ''; return; }
    if (r.status === 404) { S.gist = ''; await ATC.reg(); return; }                       // its weekly renewal: the board knows the new one
    if (r.status === 403 || r.status === 429) { S.rest = Date.now() + 300000; throw new Error('resting, ' + r.status); }
    if (!r.ok) throw new Error(String(r.status));
    const files = (await r.json()).files || {}, month = new Date().toISOString().slice(0, 7), list = []; let used = 0;
    const text = async f => (f.truncated && f.raw_url ? (await fetch(f.raw_url, { cache: 'no-store' })).text() : f.content);
    const mine = files['k-' + await ATC.tag() + '.json']; if (mine) await takeKey(await text(mine)); else S.key = null;
    ATC.social.needKey = !S.key;
    for (const n of Object.keys(files)) if (/^o-/.test(n)) {
        let d = null; try { d = JSON.parse(await text(files[n])); } catch (_) {} if (!d) continue;
        if (d.runs && d.runs.m === month) used += +d.runs.n || 0;
        (d.msgs || []).forEach(m => { if (Date.now() - Date.parse(m.at) < KEEP) list.push(m); });
    }
    S.used = used;
    if (S.key) await Promise.all(list.map(async m => {
        if (S.noise.has(m.id) || S.opened.has(m.id)) return;
        for (const box of [m.r, m.s]) try { const x = await unseal(S.key, m.id, box); if (x.from === me() || x.to === me()) { S.opened.set(m.id, { id: m.id, at: Date.parse(m.at), from: x.from, to: x.to, text: String(x.text) }); return; } } catch (_) {}
        S.noise.add(m.id);
    }));
    S.msgs = list.map(m => S.opened.get(m.id)).filter(Boolean).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    S.etag = r.headers.get('ETag') || ''; S.trouble = '';                                  // only now: a read that broke off is done again
    settle(); tell();
}
const other = m => (m.from === me() ? m.to : m.from), floor = d => Math.max(d.all || 0, +(player(me()) || {}).chatSeen || 0);
const unreadOf = (d, id) => S.msgs.filter(m => m.from !== me() && (!id || m.from === id) && m.at > Math.max(floor(d), d.seen[m.from] || 0)).length;
const looking = id => !!S.el && S.el.classList.contains('active') && !D.hidden && S.to === id && !S.pick;
// The conversation on screen is read; with nothing unread left, one mark stands for all (it also goes along with a score sync).
function seen() {
    const d = change(d => {
        const last = id => Math.max(0, ...S.msgs.filter(m => m.from !== me() && (!id || m.from === id)).map(m => m.at));
        if (S.to && looking(S.to) && last(S.to) > (d.seen[S.to] || 0)) d.seen[S.to] = last(S.to);
        if (S.key && last() > floor(d) && !unreadOf(d)) { d.all = last(); d.seen = {}; }
    });
    ATC.social.unread = unreadOf(d); return d;
}
// What came since the last look, if it is not on screen already. The first look of a page only counts.
function tell() {
    const d = seen(), first = !S.known, was = S.known || new Set(); S.known = new Set(S.msgs.map(m => m.id));
    if (first || !S.key) return;
    const fresh = S.msgs.filter(m => m.from !== me() && !was.has(m.id) && m.at > Math.max(floor(d), d.seen[m.from] || 0) && !looking(m.from)); if (!fresh.length) return;
    const m = fresh[fresh.length - 1], t = m.text.replace(/\s+/g, ' ');
    ATC.say(fresh.length > 1 && fresh.some(x => x.from !== m.from) ? fresh.length + ' new messages' : nameOf(m.from) + ': ' + (t.length > 60 ? t.slice(0, 59) + '…' : t), 'game', 'chat');
}

// ── Sending ──
// A queued message: { id, to, text, at, st: new | out | sent | bad, why, n, ok }. It leaves the queue a minute after the gist has shown it.
function settle() {
    const has = new Set(S.msgs.map(m => m.id)), now = Date.now();
    change(d => {
        d.queue.forEach(q => { if (has.has(q.id)) { if (q.st !== 'sent') { q.st = 'sent'; q.ok = now; } } else if (q.st === 'sent') q.st = 'new'; });
        d.queue = d.queue.filter(q => !(q.st === 'sent' && now - q.ok > 60000) && now - q.at < KEEP);
        if (d.run && (d.run.ids.length ? !d.queue.some(q => d.run.ids.includes(q.id) && q.st === 'out') : !!S.key)) d.run = null;
    });
}
function say(text) {
    text = Array.from(text.replace(/\r\n?/g, '\n').trim()).slice(0, LONG).join(''); const to = S.to; if (!text || !player(to) || shut()) return false;
    const a = crypto.getRandomValues(new Uint8Array(8));
    change(d => { d.queue.push({ id: Array.from(a, b => b.toString(16).padStart(2, '0')).join(''), to, text, at: Date.now(), st: 'new', n: 0 }); });
    draw(true); return true;
}
// Why nothing can be sent now, or ''.
function shut() { const c = ATC.social.chat; return c && c.cap === 0 ? 'Chat is switched off for now.' : c && S.used >= c.cap ? ATC.problem({ error: 'chat_rest' }) : ''; }
const fail = (d, ids, why) => d.queue.forEach(q => { if (ids.includes(q.id) && q.st !== 'sent') { q.st = 'bad'; q.why = why; } });
async function pumpNow() {
    let d = load(); const now = Date.now(), run = d.run;
    if (run) {
        // No sign of it: a refusal is on the board; else GitHub lost it, and it goes once more.
        const age = now - run.at, due = run.looks ? time.again : time.look; if (age < due) return;
        if ((run.looks || 0) < 2) {
            const reg = await ATC.reg(), st = reg && reg.status[await ATC.tag()];
            if (st && st.rid === run.rid && !st.ok) {
                const gone = st.code === 'chat_to' ? String(st.msg).split(',') : run.ids;
                change(d => { fail(d, gone, st.code === 'chat_to' ? 'This player is not on the board any more.' : ATC.problem({ error: st.code, msg: st.msg })); if (st.code !== 'chat_to' || !d.queue.some(q => run.ids.includes(q.id) && q.st === 'out')) d.run = null; });
                S.trouble = run.ids.length ? '' : ATC.problem({ error: st.code, msg: st.msg }); draw(); return;
            }
            const d2 = change(d => { if (d.run && d.run.rid === run.rid) d.run.looks = (d.run.looks || 0) + 1; }); if (!d2.run || (d2.run.looks || 0) < 2) return;
        }
        d = change(d => { d.queue.forEach(q => { if (run.ids.includes(q.id) && q.st === 'out') { if (q.n >= 2) { q.st = 'bad'; q.why = 'GitHub has not answered.'; } else q.st = 'new'; } }); d.run = null; }); draw();
    }
    const batch = d.queue.filter(q => q.st === 'new').slice(0, BATCH), wantsKey = !S.key && S.el && S.el.classList.contains('active') && S.at && now - S.asked > 600000;
    if ((!batch.length && !wantsKey) || shut()) return;
    if (batch.length && now - Math.max(...batch.map(q => q.at)) < 1200) return;                 // two lines in a row are one run
    d.sends = d.sends.filter(t => now - t < 864e5); if (now - Math.max(0, ...d.sends) < time.gap) return;
    if (d.sends.length >= A_DAY) { change(d => fail(d, batch.map(q => q.id), 'That was a lot of messages for one day. Try again tomorrow.')); draw(); return; }
    const ids = batch.map(q => q.id), rid = ATC.rid(); if (!S.key) S.asked = now;
    change(d => { d.sends = d.sends.filter(t => now - t < 864e5).concat(now); d.run = { rid, at: now, ids }; d.queue.forEach(q => { if (ids.includes(q.id)) { q.st = 'out'; q.n++; } }); });
    const ok = await ATC.bot('chat-send', { tag: await ATC.tag(), rid, msgs: batch.map(({ id, to, text }) => ({ id, to, text })), ...(S.key ? {} : { need_key: true }) });
    if (!ok) { change(d => { if (d.run && d.run.rid === rid) d.run = null; fail(d, ids, 'Can’t reach GitHub. Check your connection.'); }); S.asked = 0; }
    draw();
}
// One tab at a time.
let pumping = false;
async function pump() { if (pumping) return; pumping = true; try { await (navigator.locks ? navigator.locks.request('atcChat', { ifAvailable: true }, l => (l ? pumpNow() : null)) : pumpNow()); } catch (e) { console.warn('ATCChat: send', e); } finally { pumping = false; } }

function tick() {
    if (D.hidden || !ATC.onAtt() || !me() || !ATC.plus()) return;
    const d = load(), open = !!S.el && S.el.classList.contains('active');
    if (open || d.run || d.queue.some(q => q.st === 'new')) pump();
    if (Date.now() > S.rest && Date.now() - S.at > (open || d.run ? time.open : time.shut)) read();
}

// ── The window ──
const I = { close: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', send: 'M5 12h13M12 5.5l6.5 6.5-6.5 6.5', find: 'M11 18a7 7 0 1 0 0-14a7 7 0 0 0 0 14zM16 16l4.5 4.5', talk: 'M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.6-4.9A8.5 8.5 0 1 1 21 11.5zM8.5 11.5h.01M12.5 11.5h.01M16.5 11.5h.01' };
const face = id => '<em class="cht-av">' + esc(ATC.initials(nameOf(id))) + '</em>';
const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayOf = t => { const d = new Date(t), n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' }); };
const short = t => { const d = dayOf(t); return d === 'Today' ? clock(t) : d === 'Yesterday' ? d : new Date(t).toLocaleDateString([], { weekday: 'short' }); };
const linked = t => esc(t).replace(/https?:\/\/[^\s<"]+/g, u => '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + u + '</a>');
const big = t => /^(?:\p{Extended_Pictographic}[\u200d\ufe0f\p{Emoji_Modifier}]*\s*){1,3}$/u.test(t);
// All there is to show: the gist's, and what is still on its way.
function all(d) { const has = new Set(S.msgs.map(m => m.id)); return S.msgs.concat(d.queue.filter(q => !has.has(q.id)).map(q => ({ id: q.id, from: me(), to: q.to, text: q.text, at: q.at, st: q.st, why: q.why }))); }

function build() {
    if (S.el) return;
    if (!D.getElementById('atc-chat-css')) D.head.appendChild(Object.assign(D.createElement('style'), { id: 'atc-chat-css', textContent: CSS }));
    S.over = Object.assign(D.createElement('div'), { className: 'achievements-modal-overlay', onclick: close });
    const el = S.el = Object.assign(D.createElement('div'), { id: 'atc-chat', className: 'achievements-modal ach-ui cht' });
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Chat');
    const b = (act, d, label, n = 18) => '<button type="button" class="cht-ib" data-cht="' + act + '" aria-label="' + label + '" title="' + label + '">' + ATC.svg(d, n, 2) + '</button>';
    el.innerHTML = '<aside class="cht-side"><div class="cht-head"><b class="cht-title">Chat</b>' + b('pick', I.plus, 'New chat') + '</div>' +
        '<label class="cht-find">' + ATC.svg(I.find, 15, 2) + '<input type="search" placeholder="Search people" aria-label="Search people" autocomplete="off" spellcheck="false"></label><div class="cht-list"></div></aside>' +
        '<section class="cht-main"><div class="cht-head">' + b('back', I.back, 'Back to all chats') + '<div class="cht-who"></div>' + b('close', I.close, 'Close') + '</div>' +
        '<div class="cht-log" role="log" aria-live="polite" tabindex="0" aria-label="Messages"></div>' +
        '<div class="cht-foot"><div class="cht-quick" role="group" aria-label="Quick reactions">' + QUICK.map(q => '<button type="button" data-cht="quick" data-q="' + q + '">' + q + '</button>').join('') + '</div>' +
        '<form class="cht-form"><textarea rows="1" maxlength="' + LONG + '" placeholder="Write a message" aria-label="Message"></textarea><button type="submit" class="cht-send" aria-label="Send" title="Send">' + ATC.svg(I.send, 18, 2.2) + '</button></form></div>' +
        '<div class="cht-note"></div></section>';
    D.body.append(S.over, el);
    const box = el.querySelector('textarea'), find = el.querySelector('.cht-find input'), go = () => { if (say(box.value)) { box.value = ''; S.drafts[S.to] = ''; fit(); } };
    el.querySelector('form').onsubmit = e => { e.preventDefault(); go(); box.focus(); };
    box.oninput = () => { S.drafts[S.to] = box.value; fit(); };
    find.oninput = () => { S.find = find.value; draw(); };
    el.onkeydown = e => {
        e.stopPropagation();                                                               // the games listen too
        if (e.key === 'Escape') { if (S.pick || S.find) { S.pick = false; S.find = find.value = ''; draw(); } else close(); }
        else if (e.key === 'Enter' && e.target === box && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); }
        else if (e.key === 'Enter' && e.target === find) { e.preventDefault(); const f = el.querySelector('.cht-row'); if (f) f.click(); }
        else if (e.key === 'Tab') { const f = [...el.querySelectorAll('button, input, textarea, a, [tabindex="0"]')].filter(x => !x.disabled && x.getClientRects().length), at = e.shiftKey ? 0 : f.length - 1; if (D.activeElement === f[at]) { e.preventDefault(); f[at ? 0 : f.length - 1].focus(); } }
    };
    el.onclick = e => {
        const row = e.target.closest('.cht-row'), a = e.target.closest('[data-cht]'), act = a && a.dataset.cht;
        if (row) { pickUp(row.dataset.id); return; }
        if (act === 'close') close();
        else if (act === 'pick') { S.pick = !S.pick; S.find = find.value = ''; if (S.pick) el.classList.remove('is-thread'); draw(); if (S.pick) find.focus(); }
        else if (act === 'back') { S.to = ''; el.classList.remove('is-thread'); draw(); }
        else if (act === 'quick') { if (box.value.trim()) { box.value = (box.value + ' ' + a.dataset.q).slice(0, LONG); box.oninput(); } else say(a.dataset.q); box.focus(); }
        else if (act === 'again') { change(d => d.queue.forEach(q => { if (q.id === a.dataset.id) { q.st = 'new'; q.n = 0; q.why = ''; } })); draw(); }
        else if (act === 'drop') { change(d => { d.queue = d.queue.filter(q => q.id !== a.dataset.id); }); draw(); }
    };
}
function fit() { const b = S.el.querySelector('textarea'); b.style.height = 'auto'; b.style.height = Math.min(120, b.scrollHeight + 2) + 'px'; S.el.querySelector('.cht-send').disabled = !b.value.trim() || b.disabled; }
function pickUp(id) {
    S.to = id; S.pick = false; S.find = S.el.querySelector('.cht-find input').value = ''; S.el.classList.toggle('is-thread', !!id);
    draw(true); const b = S.el.querySelector('textarea'); b.value = S.drafts[id] || ''; fit(); if (id && !b.disabled) b.focus({ preventScroll: true });
}
const put = (k, sel, html) => { if (S.sig[k] === html) return false; S.sig[k] = html; S.el.querySelector(sel).innerHTML = html; return true; };
function draw(toEnd) {
    const d = seen(); if (!S.el || !S.el.classList.contains('active')) return;
    const list = all(d), talks = new Map(); list.forEach(m => talks.set(other(m), m));
    const f = S.find.trim().toLowerCase(), people = S.pick || f ? ATC.players().filter(p => p.clientId !== me() && String(p.displayName || '').toLowerCase().includes(f)).sort((a, b) => String(a.displayName).localeCompare(String(b.displayName))).map(p => p.clientId)
        : [...talks.keys()].sort((a, b) => talks.get(b).at - talks.get(a).at);
    S.el.classList.toggle('is-pick', S.pick);
    put('list', '.cht-list', (S.pick || f ? '<span class="cht-cap">' + (f ? 'Found' : 'New chat with') + '</span>' : '') + (people.map(id => {
        const m = talks.get(id), n = unreadOf(d, id), p = player(id);
        return '<button type="button" class="cht-row' + (id === S.to ? ' is-on' : '') + (n ? ' is-new' : '') + '" data-id="' + esc(id) + '">' + face(id) + '<span><b>' + esc(nameOf(id)) + '</b><small>' + (m ? (m.from === me() ? 'You: ' : '') + esc(m.text.replace(/\s+/g, ' ').slice(0, 80)) : p ? ATC.title(p.level) + ' · Level ' + (+p.level || 1) : '') + '</small></span>' +
            (m ? '<i><time>' + short(m.at) + '</time>' + (n ? '<u aria-label="' + n + ' unread">' + n + '</u>' : '') + '</i>' : '') + '</button>';
    }).join('') || '<p class="cht-none">' + (f ? 'Nobody by that name.' : 'No chats yet. Press + to start one.') + '</p>'));
    const p = player(S.to), why = shut(), off = !p || !!why, box = S.el.querySelector('textarea');
    put('who', '.cht-who', S.to ? face(S.to) + '<span><b>' + esc(nameOf(S.to)) + '</b>' + (p ? '<small>' + ATC.title(p.level) + ' · Level ' + (+p.level || 1) + '</small>' : '') + '</span>' : '');
    S.el.querySelector('.cht-foot').hidden = !S.to;
    if (box.disabled !== off) { box.disabled = off; S.el.querySelectorAll('.cht-quick button').forEach(b => { b.disabled = off; }); fit(); }
    const wait = !S.key && !S.trouble && !why ? 'Getting chat ready on this computer. This takes about 30 seconds.' : '';
    put('note', '.cht-note', esc(why || S.trouble || wait || 'Arrives in about 30 seconds, deleted after 7 days. The admin can read it.'));
    const log = S.el.querySelector('.cht-log'), low = log.scrollHeight - log.scrollTop - log.clientHeight < 60, here = S.to ? list.filter(m => other(m) === S.to) : [];
    let html = '', day = '', was = null;
    here.forEach((m, i) => {
        const mine = m.from === me(), next = here[i + 1], same = (a, b) => a && b && a.from === b.from && Math.abs(b.at - a.at) < 300000 && dayOf(a.at) === dayOf(b.at);
        if (dayOf(m.at) !== day) { day = dayOf(m.at); html += '<div class="cht-day"><span>' + day + '</span></div>'; }
        const st = m.st, last = !same(m, next) || st === 'bad' || (next && !!next.st !== !!st);
        html += '<div class="cht-m' + (mine ? ' is-mine' : '') + (same(was, m) ? '' : ' is-first') + (big(m.text) ? ' is-big' : '') + (st && st !== 'sent' ? ' is-' + st : '') + '"><p>' + linked(m.text) + '</p>' + (st === 'bad'
            ? '<small class="cht-bad">Not sent. ' + esc(m.why || '') + ' <button type="button" data-cht="again" data-id="' + m.id + '">Try again</button> <button type="button" data-cht="drop" data-id="' + m.id + '">Delete</button></small>'
            : last ? '<small>' + (st === 'new' || st === 'out' ? 'Sending…' : clock(m.at) + (mine ? ' · Sent' : '')) + '</small>' : '') + '</div>';
        was = m;
    });
    if (!here.length) html = '<div class="cht-empty">' + ATC.svg(I.talk, 34, 1.5) + (S.to ? '<b>Say hello to ' + esc(nameOf(S.to)) + '</b><span>They will see it the next time their attendance page is open.</span>' : '<b>Chat with your colleagues</b><span>Everybody on the leaderboard is here.</span><button type="button" data-cht="pick">New chat</button>') + '</div>';
    if (put('log', '.cht-log', html) && (toEnd || low || S.shown !== S.to)) log.scrollTop = log.scrollHeight;
    S.shown = S.to;
}
function open(id) {
    build(); S.back = D.activeElement; S.sig = {}; S.shown = null; S.el.querySelectorAll('.cht-list, .cht-log, .cht-who, .cht-note').forEach(e => { e.innerHTML = ''; });
    S.over.classList.add('active'); S.el.classList.add('active');
    pickUp(id || (S.to && player(S.to) && S.el.clientWidth > 600 ? S.to : ''));
    if (!S.to) S.el.querySelector('.cht-find input').focus({ preventScroll: true });
    read();
}
function close() { if (!S.el) return; S.over.classList.remove('active'); S.el.classList.remove('active'); if (S.back && S.back.isConnected) try { S.back.focus({ preventScroll: true }); } catch (_) {} S.back = null; }

const CSS = `
.achievements-modal.cht { width: min(820px, calc(100vw - 32px)); height: min(600px, calc(100vh - 48px)); padding: 0; --cht-b: color-mix(in srgb, var(--ach-text) 9%, var(--ach-track)); flex-direction: row; gap: 0; overflow: hidden; font-size: 14px; line-height: 1.4; }
.cht button { font: inherit; color: inherit; cursor: pointer; } .cht button:disabled { cursor: default; opacity: .45; }
.cht :is(button, input, textarea, .cht-log):focus-visible { outline: 2px solid var(--ach-focus); outline-offset: -2px; }
.cht-side { width: 270px; flex-shrink: 0; min-height: 0; display: flex; flex-direction: column; border-right: 1px solid var(--ach-inner-border); background: var(--ach-inner); }
.cht-main { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
.cht-head { height: 60px; flex-shrink: 0; box-sizing: border-box; padding: 0 10px 0 16px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.cht-main .cht-head { border-bottom: 1px solid var(--ach-inner-border); }
.cht-title { font: 600 18px/1.1 var(--ach-display); }
.cht-ib { width: 36px; height: 36px; flex-shrink: 0; padding: 0; border: 0; border-radius: 10px; background: none; display: flex; align-items: center; justify-content: center; }
.cht-ib:hover { background: var(--ach-track); } .cht-ib[data-cht="back"] { display: none; } .cht-ib[data-cht="pick"] { background: var(--ach-accent); color: var(--ach-on-accent); }
.cht.is-pick .cht-ib[data-cht="pick"] svg { transform: rotate(45deg); }
.cht-find { margin: 0 12px 8px; height: 36px; box-sizing: border-box; padding: 0 10px; border: 1px solid var(--ach-inner-border); border-radius: 10px; background: var(--ach-surface); color: var(--ach-muted); display: flex; align-items: center; gap: 8px; }
.cht-find input { flex: 1; min-width: 0; border: 0; padding: 0; background: none; color: var(--ach-text); font: 400 13px/1 var(--ach-font); outline: none; } .cht-find:focus-within { border-color: var(--ach-focus); }
.cht .cht-find input:focus-visible { outline: none; }
.cht :is(.cht-find input, .cht-form textarea)::placeholder { color: var(--ach-muted); opacity: 1; }
.cht-list { flex: 1; min-height: 0; overflow-y: auto; padding: 0 8px 8px; display: flex; flex-direction: column; gap: 2px; }
.cht-list, .cht-log { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--ach-text) 24%, transparent) transparent; }
.cht-cap { padding: 6px 8px; font-size: 12px; color: var(--ach-muted); } .cht-none { margin: 0; padding: 8px; font-size: 13px; color: var(--ach-muted); }
.cht-row { width: 100%; flex-shrink: 0; padding: 8px; border: 0; border-radius: 12px; background: none; display: flex; align-items: center; gap: 10px; text-align: left; }
.cht-row:hover { background: var(--ach-inner); } .cht-row.is-on { background: var(--cht-b); }
.cht-av { width: 36px; height: 36px; flex-shrink: 0; border-radius: 50%; background: var(--cht-b); display: flex; align-items: center; justify-content: center; font: 600 12px/1 var(--ach-font); font-style: normal; }
.cht-row.is-on .cht-av { background: var(--ach-surface); }
.cht-row > span, .cht-who > span { flex: 1; min-width: 0; } .cht :is(.cht-row, .cht-who) > span > :is(b, small) { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cht-row b { font-weight: 600; font-size: 13px; } .cht-row small, .cht-who small { font-size: 12px; color: var(--ach-muted); } .cht-row.is-new small { color: var(--ach-text); font-weight: 600; }
.cht-row > i { flex-shrink: 0; align-self: stretch; display: flex; flex-direction: column; align-items: flex-end; justify-content: space-between; font-style: normal; font-size: 11px; color: var(--ach-muted); }
.cht-row u { min-width: 18px; box-sizing: border-box; padding: 0 5px; border-radius: 999px; background: var(--ach-accent); color: var(--ach-on-accent); font: 700 11px/18px var(--ach-font); text-align: center; text-decoration: none; }
.cht-who { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; } .cht-who b { font: 600 15px/1.25 var(--ach-display); }
.cht-log { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 18px; display: flex; flex-direction: column; gap: 3px; } .cht-log > :first-child { margin-top: auto; }
.cht-day { padding: 12px 0 6px; text-align: center; font-size: 12px; color: var(--ach-muted); }
.cht-m { align-self: flex-start; max-width: 76%; display: flex; flex-direction: column; align-items: flex-start; } .cht-m.is-first { margin-top: 8px; } .cht-m.is-mine { align-self: flex-end; align-items: flex-end; }
.cht-m p { margin: 0; padding: 8px 12px; border-radius: 16px; background: var(--cht-b); white-space: pre-wrap; overflow-wrap: anywhere; } .cht-m.is-mine p { background: var(--ach-accent); color: var(--ach-on-accent); }
.cht-m a { color: inherit; text-decoration: underline; } .cht-m:is(.is-new, .is-out) p { opacity: .7; }
.cht-m.is-big p { padding: 0; background: none; font-size: 34px; line-height: 1.25; }
.cht-m small { padding: 3px 4px 0; font-size: 11px; color: var(--ach-muted); } .cht .cht-bad { color: #E5566B; } .cht-bad button { padding: 0; border: 0; background: none; color: var(--ach-text); text-decoration: underline; }
.cht-empty { margin: auto; padding: 20px; max-width: 280px; display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; color: var(--ach-muted); font-size: 13px; } .cht .cht-log > .cht-empty { margin: auto; }
.cht-empty b { color: var(--ach-text); font: 600 16px/1.3 var(--ach-display); overflow-wrap: anywhere; } .cht-empty button { margin-top: 8px; height: 36px; padding: 0 16px; border: 0; border-radius: 10px; background: var(--ach-accent); color: var(--ach-on-accent); font-weight: 600; }
.cht-foot { padding: 4px 14px 0; } .cht-foot[hidden] { display: none; }
.cht-quick { display: flex; gap: 2px; margin-bottom: 6px; } .cht-quick button { min-width: 34px; height: 32px; padding: 0 6px; border: 0; border-radius: 8px; background: none; font-size: 17px; line-height: 1; } .cht-quick button:last-child { font-size: 13px; font-weight: 700; } .cht-quick button:hover:not(:disabled) { background: var(--ach-track); }
.cht-form { display: flex; align-items: flex-end; gap: 8px; } .cht-form textarea { flex: 1; min-width: 0; min-height: 42px; box-sizing: border-box; padding: 10px 14px; border: 1px solid var(--ach-inner-border); border-radius: 14px; background: var(--ach-inner); color: var(--ach-text); font: 400 14px/1.4 var(--ach-font); resize: none; }
.cht-send { width: 42px; height: 42px; flex-shrink: 0; padding: 0; border: 0; border-radius: 14px; background: var(--ach-accent); display: flex; align-items: center; justify-content: center; } .cht .cht-send { color: var(--ach-on-accent); }
.cht-note { padding: 8px 18px 12px; font-size: 12px; color: var(--ach-muted); }
@media (max-width: 640px) { .cht-side { width: 100%; border: 0; } .cht-main { display: none; } .cht.is-thread .cht-side { display: none; } .cht.is-thread .cht-main { display: flex; } .cht-ib[data-cht="back"] { display: flex; } }
`;

ATC.chat = { open, close, state: S, time, tick, read };
setInterval(tick, 1000);
D.addEventListener('visibilitychange', () => { if (!D.hidden) { S.at = Math.min(S.at, Date.now() - time.open); tick(); } });
window.addEventListener('storage', e => { if (e.key === KEY) draw(); });
read();
