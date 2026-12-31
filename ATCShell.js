// ATCShell.js: portal-wide companion to AttendanceTimeCheckerPlus.js, run by its loadShell() as new Function('ATC', code).
// Design: ATC Shell v2 (M3 Expressive). Navbar time chip + popover, the Timeline time card, the web theme (Plus, pref
// webTheme: every page and the loader follow the widget's Display Theme) and Material You for the widget panel.
// ATC is the widget's bridge: prefs() shift() fmt() att() onAtt() plus() perm(); this file adds tick(att), apply() and target() (the portal shift, Plus).
'use strict';
const D = document, H = D.documentElement, P = () => ATC.prefs();
const style = (id, css) => { let s = D.getElementById(id); if (css == null) { if (s) s.remove(); return; } if (!s) { s = D.createElement('style'); s.id = id; D.head.appendChild(s); } if (s.textContent !== css) s.textContent = css; };
const put = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
const cls = (el, v) => { if (el && el.className !== v) el.className = v; };
const route = () => { const h = location.hash.split('?')[0]; return ATC.onAtt() ? 'att' : /^#\/home(\/Timeline)?$/i.test(h) ? 'tl' : /^#\/time-absence\/leave-record$/i.test(h) ? 'lr' : ''; };
const hms = s => s == null ? '–:––:––' : ATC.fmt(Math.max(0, Math.round(s))).replace(/^0(?=\d)/, '');
const hm = s => hms(s).replace(/:\d\d$/, '');
const clock = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const lsJSON = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (_) { return {}; } };

// TIME: today's Actual/Active from the Home dashboard API (the host's personal-info card). "H.MM" strings, a
// 1-digit minute ×10 like the host. Ticks on locally while checked in, never after check-out (the host's L419 bug does).
const SNAP = 'attSnap', AGE = 300000;
let snap = null, busy = false, due = 0, err = false;
try { snap = JSON.parse(sessionStorage.getItem(SNAP)); } catch (_) {}
const hmSec = s => { if (!s || s === '-') return null; const [h, m = '0'] = String(s).split('.'); return (+h * 60 + (m.length === 1 ? +m * 10 : +m)) * 60; };
function pull() {
    const tok = sessionStorage.getItem('authToken'); if (busy || !tok) return; busy = true;
    const d = new Date(), ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + d.getDate();
    fetch('/api/Home/getDashboardPerformanceRecord', { method: 'POST', body: JSON.stringify({ from_date: ds, food_menu_date: ds }),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok, currentUser: sessionStorage.getItem('authUser') || '' } })
        .then(r => r.ok ? r.json() : Promise.reject(r.status))
        .then(j => { const a = (j._ActualActiveTime || [])[0] || {}, c = (j._Total_Checkin_Hours || [])[0] || {};
            snap = { act: hmSec(a.Actual_Time), actv: hmSec(a.Active_Time), live: !!c.checkin && c.checkin !== '-' && (!c.checkout || c.checkout === '-'), out: c.checkout && c.checkout !== '-' ? c.checkout : '', t: Date.now() };
            err = false; try { sessionStorage.setItem(SNAP, JSON.stringify(snap)); } catch (_) {} })
        .catch(e => { err = true; console.warn('ATCShell: time fetch', e); }).finally(() => { busy = false; });
}
// On Attendance the widget's own scrape is exact for Actual and the live state; Active is the API's either way.
// st: live | over | out | none | wait (first fetch) | error (no times newer than 15 min).
function times() {
    const a = ATC.att(), onA = ATC.onAtt() && a.worked >= 0, live = onA ? a.live : !!(snap && snap.live);
    const el = live && snap ? (Date.now() - snap.t) / 1000 : 0, act = onA ? a.worked : snap && snap.act != null ? snap.act + el : null;
    const actv = snap && snap.actv != null ? Math.min(snap.actv + el, act == null ? Infinity : act) : null;
    const shift = ATC.shift(), left = act == null ? null : shift - act, stale = err && !onA && (!snap || Date.now() - snap.t > 900000);
    const st = stale ? 'error' : !onA && !snap ? 'wait' : live ? (left <= 0 ? 'over' : 'live') : act ? 'out' : 'none';
    return { act, actv, live, shift, left, st };
}

// EGP API (Plus): own data only, the server takes the employee from the login. Cached per login in localStorage, shared by
// tabs, fetched only while visible; the last value stands on errors. "Login Failed." arrives as HTTP 200: signed out.
const egpBusy = {}, egpBad = {}; let egpOut = 0;
function egp(path, body, ttl) {
    const tok = sessionStorage.getItem('authToken'), user = sessionStorage.getItem('authUser') || '';
    if (!tok || !(ATC.plus && ATC.plus()) || Date.now() < egpOut) return null;
    const key = 'atcEgp:' + user + ':' + path + (body ? ':' + JSON.stringify(body) : ''), c = lsJSON(key), day = new Date().toDateString();
    if (!(c.t && c.day === day && Date.now() - c.t < ttl) && !egpBusy[path] && !(egpBad[key] > Date.now()) && (D.visibilityState === 'visible' || egpBg)) {
        egpBusy[path] = 1;
        fetch('/api/' + path, { method: body === null ? 'GET' : 'POST', body: body === null ? undefined : JSON.stringify(body || {}), headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok, currentUser: user } })
            .then(r => r.ok ? r.text() : Promise.reject(r.status))
            .then(t => { if (/Login Failed/i.test(t.slice(0, 40))) { egpOut = Date.now() + 300000; return; }
                try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), day, d: JSON.parse(t) })); } catch (_) {} })
            .catch(e => { egpBad[key] = Date.now() + 300000; console.warn('ATCShell: ' + path, e); }).finally(() => { delete egpBusy[path]; });
    }
    return c.d === undefined ? null : c.d;
}
// AUTO SHIFT: office start→end from getLastCheckins (the Timeline's own call), less today's approved short leave.
// The widget's Shift Duration 'auto' reads ATC.target(); null (no Plus, no data) leaves it on 8h.
const secOf = s => { const m = /(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP])?/i.exec(s || ''); if (!m) return null;
    const h = m[3] ? +m[1] % 12 + (/p/i.test(m[3]) ? 12 : 0) : +m[1]; return h < 24 && +m[2] < 60 ? h * 3600 + +m[2] * 60 : null; };
const dayOf = s => { const d = new Date(s); return isNaN(d) ? '' : d.toDateString(); };
let siT = 0, si = null; const LEAVE_Q = { EmployeeId: '', LeaveType: 0, DateRange: '2' };
function shiftInfo() {
    if (Date.now() - siT < 2000) return si; siT = Date.now(); si = null;
    const o = egp('Home/getLastCheckins', {}, 216e5), rows = egp('timeandabsence/searchLeaveRecord', LEAVE_Q, 18e5);
    const a = secOf(o && o.office_start_timings), b = secOf(o && o.office_end_timings), today = new Date().toDateString();
    if (a == null || b == null) return null;
    const win = (b - a + 86400) % 86400; if (win < 10800 || win > 54000) return null;
    const sl = (Array.isArray(rows) ? rows : []).filter(r => /^(approved|confirmed by gm)$/i.test(String(r.LEAVE_STATUS || '').trim()) && dayOf(r.LEAVE_DATE_FROM) === today)
        .reduce((s, r) => s + (parseFloat(r.Short_leave_Hours) || 0), 0) * 3600;
    return si = { a, b, win, sl, target: Math.max(3600, win - sl) };
}
ATC.target = () => { const s = shiftInfo(); return s ? s.target : null; };
// The Settings option names the portal shift; the Punch Log's "TGT" (drawn once, often before the shell loads) follows it.
function autoLabel() {
    const s = shiftInfo(), h = x => Math.round(x / 360) / 10 + 'h', t = x => clock(new Date().setHours(0, 0, x, 0));
    const o = D.querySelector('select[data-pref=shiftDuration] option[value=auto]'), mt = P().shiftDuration === 'auto' && D.querySelector('#total-time-summary .rt-sec-meta');
    if (o) put(o, s ? `Auto — portal · ${h(s.target)} · ${t(s.a)}–${t(s.b)}${s.sl ? ' · −' + h(s.sl) + ' short leave' : ''}` : 'Auto — 8h');
    if (mt) put(mt, mt.textContent.replace(/TGT [\d.]+H/, 'TGT ' + h(ATC.shift()).toUpperCase()));
}
// MISSING PUNCHES (Plus): month to date from getMissingCheckinout, today's open session left out.
function missing() {
    const o = egp('Home/getMissingCheckinout', {}, 18e5), t0 = new Date().setHours(0, 0, 0, 0);
    return ((o && o.listMissingChecks) || []).map(r => ({ d: new Date(r.missingDate), k: /out|^o$/i.test(String(r.checkTypeMissing || r.checkType || '')) ? 'check-out' : 'check-in' }))
        .filter(x => !isNaN(x.d) && x.d < t0).sort((x, y) => y.d - x.d);
}
const missRow = x => `Missing ${x.k} · ${x.d.toLocaleDateString([], { weekday: 'short', month: 'numeric', day: 'numeric' })}`;
const missKey = m => m.map(x => +x.d + x.k).join();
let missN = 0;
// MY REQUESTS (Plus): own leave, late sitting / early coming and vehicle pass in one list (not resignation: its endpoint
// answers "Rejected" for everyone who never resigned). A status that differs from the one last seen raises a toast (and a
// desktop notification when the user allowed them).
const ECQ = () => { const d = new Date().toLocaleDateString('en-US'); return { Criteria: '1', Date_From: d, Date_To: d }; };
const reqDay = s => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleDateString([], { month: 'short', day: 'numeric' }); };
const reqTone = s => /reject|disregard|cancel/i.test(s) ? 'no' : /unapprov|not approv|un ?issued|pending|discuss|wait|confirmed$/i.test(s) ? 'wait' : /approv|confirmed by gm|issue|complete|deliver/i.test(s) ? 'ok' : 'wait';
function requests() {
    const out = [], arr = x => Array.isArray(x) ? x : [];
    arr(egp('timeandabsence/searchLeaveRecord', LEAVE_Q, 18e5)).forEach(r => out.push({ id: 'lv' + (r.LEAVE_ID || r.LEAVE_DATE_FROM), what: (r.Leave_Type || r.LEAVETYPE || 'Leave') + ' · ' + reqDay(r.LEAVE_DATE_FROM) + (r.LEAVE_DATE_TO && dayOf(r.LEAVE_DATE_TO) !== dayOf(r.LEAVE_DATE_FROM) ? '–' + reqDay(r.LEAVE_DATE_TO) : ''), st: String(r.LEAVE_STATUS || ''), at: r.MODIFIED_DATE || r.LEAVE_DATE_FROM }));
    arr(egp('Home/getEmployeeLateSittingHistory', ECQ(), 18e5)).forEach(r => out.push({ id: 'ls' + r.DATE_FROM + r.REQUEST_TIME, what: 'Late sitting · ' + reqDay(r.DATE_FROM) + (r.REQUEST_TIME ? ' · ' + r.REQUEST_TIME : ''), st: String(r.STATUS || ''), at: r.REQUEST_DATE || r.DATE_FROM }));
    arr(egp('Home/getEmployeeEarlyComingHistory', ECQ(), 18e5)).forEach(r => out.push({ id: 'ec' + r.DATE_FROM + r.REQUEST_TIME, what: 'Early coming · ' + reqDay(r.DATE_FROM) + (r.REQUEST_TIME ? ' · ' + r.REQUEST_TIME : ''), st: String(r.STATUS || ''), at: r.REQUEST_DATE || r.DATE_FROM }));
    // One row per vehicle: the portal keeps old "Un Issued" rows beside the issued pass. An issued one is done: watched, not listed.
    const vp = {}; arr(egp('Selfcare/getMyVehiclePassRequests', {}, 36e5)).forEach(r => { const st = String(r.Status_Label || r.STATUS || '').trim(), at = r.Action_Date || r.Created_Date || '2000', id = 'vp:' + (String(r.registration_no || '').replace(/\W/g, '').toUpperCase() || r.vehicle_id), done = /^(issued|temporary issue)$/i.test(st), o = vp[id];
        if (st && (!o || done > o.done || done === o.done && (Date.parse(at) || 0) > (Date.parse(o.at) || 0))) vp[id] = { id, what: 'Vehicle pass · ' + (r.registration_no || r.vehicle_type || ''), st, at, done }; });
    out.push(...Object.values(vp));
    return out.filter(x => x.st).sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0)).slice(0, 12);
}
// Listed: not done, and from the last 30 days (leave comes that way from the portal, by leave date). The rest is still watched for a change.
const reqShown = x => !x.done && (x.id.startsWith('lv') || !(Date.parse(x.at) < Date.now() - 30 * 864e5));
// Seen statuses per login; the first look only records, so nothing old is announced.
const reqSeenK = () => 'atcReqSeen:' + (sessionStorage.getItem('authUser') || '');
function reqWatch(list) {
    if (!list.length) return;
    const k = reqSeenK(), seen = lsJSON(k), first = !Object.keys(seen).length, news = [], did = new Set(); // two rows under one id must not flip the status every poll
    list.forEach(x => { if (did.has(x.id)) return; did.add(x.id); if (!first && seen[x.id] !== undefined && seen[x.id] !== x.st) news.push(x); seen[x.id] = x.st; });
    try { localStorage.setItem(k, JSON.stringify(seen)); } catch (_) {}
    news.forEach(x => { toast(x.what + ': ' + x.st); if (window.Notification && Notification.permission === 'granted' && D.visibilityState !== 'visible') try { new Notification('Request ' + x.st.toLowerCase(), { body: x.what, tag: 'atc-' + x.id }); } catch (_) {} });
}
let toastEl = null;
function toast(msg) {
    if (!toastEl) { toastEl = D.createElement('div'); toastEl.className = 'atc-toast'; toastEl.setAttribute('role', 'status'); toastEl.title = 'Click to dismiss'; toastEl.onclick = () => toastEl.classList.remove('is-on'); }
    if (!toastEl.isConnected) D.body.appendChild(toastEl);
    toastEl.textContent = msg; toastEl.classList.add('is-on'); clearTimeout(toastEl.t); toastEl.t = setTimeout(() => toastEl.classList.remove('is-on'), 6000);
}
// LATE SITTING NUDGE: 15 min past the target with no late-sitting request today. The button opens the portal's own form
// on the Timeline with Late Sitting chosen; the user submits it there. Dismissed for the day.
function nudgeDue(tm) {
    if (!(ATC.plus && ATC.plus()) || !tm.live || tm.left == null || tm.left > -900 || localStorage.getItem('atcLsNo') === new Date().toDateString()) return false;
    const today = new Date().toDateString(), ls = egp('Home/getEmployeeLateSittingHistory', ECQ(), 18e5);
    return Array.isArray(ls) && !ls.some(r => dayOf(r.DATE_FROM) === today);
}
function openLateSitting() { sessionStorage.setItem('atcOpenLS', Date.now()); if (route() !== 'tl') location.hash = '#/home/Timeline'; else lsOpen(); }
function lsOpen() {
    const at = +sessionStorage.getItem('atcOpenLS'); if (!at) return;
    const sel = D.querySelector('#ECLS-Modal select.form-select'), link = D.querySelector('a.sidebar-icons-link[title^="Early Coming"]');
    if (Date.now() - at > 15000) { sessionStorage.removeItem('atcOpenLS'); if (link) delete link.dataset.atcHit; return; } // stale: never steer a form the user opened
    if (sel) { sessionStorage.removeItem('atcOpenLS'); if (link) delete link.dataset.atcHit; sel.value = '2'; sel.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (link && !link.dataset.atcHit) { link.dataset.atcHit = '1'; link.click(); }
}

// MY MONTH (Plus): the month from GetAttendenceLeaveWithRemarks (own rows: punches, leave, the portal's own absent marks).
// Attendance % = present ÷ (present + absent), the Ops Dashboard's present ÷ (working − leave): a day the portal marks
// neither worked, on leave nor absent (a holiday, a weekend) is not a working day. Late = first in > shift start + 15 min.
const MONTH_Q = r => ({ empID: '', DateRange: r, FromDate: '', ToDate: '' });
const okLeave = s => /^(approved|confirmed by gm)$/i.test(String(s || '').trim());
function monthData(r) {
    const rows = egp('timeandabsence/GetAttendenceLeaveWithRemarks', MONTH_Q(r), r === '3' ? 216e5 : 18e5); if (!Array.isArray(rows)) return null;
    const si = shiftInfo(), start = si ? si.a : null, days = {}, today = new Date().toDateString(), nowS = (Date.now() - new Date().setHours(0, 0, 0, 0)) / 1000;
    // The month from the range ('1' this month, '3' last), not the rows: a row from another month laid the grid out wrong.
    const tot = (rows.find(x => x && x.TotalCalculation) || {}).TotalCalculation || {}, now = new Date(), ym = new Date(now.getFullYear(), now.getMonth() - (r === '3' ? 1 : 0), 1);
    rows.forEach(x => { const k = dayOf(x.Date); if (!k) return; const xd = new Date(k); if (xd.getFullYear() !== ym.getFullYear() || xd.getMonth() !== ym.getMonth()) return; const d = days[k] || (days[k] = { k, p: [], lv: null, ab: false, ext: 0, extOk: true });
        if (x.IsAbsent) d.ab = true;
        else if (x.IsLeave) d.lv = { t: String(x.LeaveType || ''), st: String(x.LeaveStatus || '') };
        else { const t = secOf(x.Time); if (t != null) d.p.push({ t, out: /^o/i.test(String(x.Check_Type || '')) }); }
        const e = parseFloat(x.ExtHours) || 0; if (e > 0) { d.ext = Math.max(d.ext, e); if (!/^(true|1|yes)$/i.test(String(x.AreExtraHoursApproved))) d.extOk = false; } });
    const list = Object.values(days).sort((a, b) => new Date(a.k) - new Date(b.k));
    list.forEach(d => {
        let sec = 0, open = null; d.p.forEach(q => { if (!q.out) open = q.t; else if (open != null) { sec += (q.t - open + 86400) % 86400; open = null; } });
        if (open != null && d.k === today) sec += Math.max(0, nowS - open);
        d.h = sec / 3600; d.in = (d.p.find(q => !q.out) || {}).t; d.out = ([...d.p].reverse().find(q => q.out) || {}).t;
        const late = start != null && d.in != null && ((d.in - start + 86400 + 43200) % 86400) - 43200 > 900;
        const t = d.lv ? d.lv.t : '';
        d.st = d.p.length || /off ?site/i.test(t) ? (late ? 'late' : 'present') : /alternate saturday/i.test(t) ? 'off' : d.lv && okLeave(d.lv.st) ? 'leave' : d.lv || d.ab ? 'absent' : 'none';
        if (d.k === today && d.st === 'absent' && !d.ab) d.st = 'none';
    });
    const n = s => list.filter(d => s.includes(d.st)).length, pres = n(['present', 'late']), abs = n(['absent']), late = n(['late']);
    const avg = k => { const v = list.map(d => d[k]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    return { ym, list, pres, abs, late, leave: n(['leave']), pct: pres + abs ? pres / (pres + abs) : null, absPct: pres + abs ? abs / (pres + abs) : null, latePct: pres ? late / pres : null,
        hrs: pres ? list.filter(d => d.p.length).reduce((a, d) => a + d.h, 0) / pres : null, in: avg('in'), out: avg('out'), ext: parseFloat(tot.Total_Extrahours) || 0, extNo: list.filter(d => d.ext && !d.extOk).length };
}
// STREAKS (the widget's calculateStreak asks): a skipped weekday the portal shows as approved leave, an off day, or no
// working day at all (no punch, no absent mark: a holiday) doesn't break a streak. null = not fetched today yet (the
// cache key has no month, so an older copy may be last month's): the widget waits for it.
const egpDay = (path, body) => lsJSON('atcEgp:' + (sessionStorage.getItem('authUser') || '') + ':' + path + ':' + JSON.stringify(body)).day === new Date().toDateString();
ATC.excused = ds => {
    const d = new Date(ds), now = new Date(); if (isNaN(d) || !(ATC.plus && ATC.plus())) return false;
    const r = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() ? '1' : (now.getMonth() + 11) % 12 === d.getMonth() && now - d < 62 * 864e5 ? '3' : '';
    if (!r) return false;
    const m = monthData(r); if (!m || !egpDay('timeandabsence/GetAttendenceLeaveWithRemarks', MONTH_Q(r))) return null; if (!m.list.length) return false;
    const x = m.list.find(q => q.k === d.toDateString()); return x ? x.st === 'leave' || x.st === 'off' : true;
};
const tod = x => x == null ? '—' : clock(new Date().setHours(0, 0, Math.round(x), 0));
const pc = x => x == null ? '—' : Math.round(x * 100) + '%';
// LEAVE PLANNER: days a range costs. Weekdays count; a range over a weekend, or one that meets a Friday/Monday leave
// already taken, pulls Saturday and Sunday in (the sandwich rule). Short, earned, off-day and off-site leave are exempt.
function leaveCost(from, to) {
    const a = new Date(from + 'T00:00'), b = new Date(to + 'T00:00'); if (isNaN(a) || isNaN(b) || b < a) return null;
    const taken = new Set((egp('timeandabsence/searchLeaveRecord', LEAVE_Q, 18e5) || []).filter(r => !/reject|disregard/i.test(r.LEAVE_STATUS || '')).map(r => dayOf(r.LEAVE_DATE_FROM)));
    let wd = 0, sw = 0; for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) { const w = d.getDay(); if (w && w < 6) wd++; }
    for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) if (d.getDay() === 6 && d > a && new Date(d.getTime() + 2 * 864e5) <= b) sw += 2;
    const near = (d, k) => { const x = new Date(d); x.setDate(x.getDate() + k); return taken.has(x.toDateString()); };
    if (a.getDay() === 1 && near(a, -3)) sw += 2; if (b.getDay() === 5 && near(b, 3)) sw += 2;
    return { wd, sw, all: wd + sw };
}
let mo = null, moR = '1', moTab = 'month';
function openMonth() {
    if (!mo) {
        mo = D.createElement('div'); mo.className = 'atc-mo'; mo.innerHTML = '<div class="atc-mo-d" role="dialog" aria-modal="true" aria-label="My month" tabindex="-1"></div>';
        mo.addEventListener('click', e => { const a = e.target.closest('[data-mo]'); if (e.target === mo || (a && a.dataset.mo === 'x')) return closeMonth();
            if (!a) return; const v = a.dataset.mo;
            if (v === 'r1' || v === 'r3') { moR = v.slice(1); } else if (v === 'month' || v === 'leave') { moTab = v; } else if (v === 'copy' || v === 'csv') return moExport(v); else return;
            paintMonth(); });
        mo.addEventListener('input', () => { const f = mo.querySelector('[name=lf]').value, t = mo.querySelector('[name=lt]').value, c = f && t ? leaveCost(f, t) : null, o = mo.querySelector('.atc-lp-o');
            put(o, !c ? 'Pick the first and last day.' : `Counts as ${c.all} day${c.all === 1 ? '' : 's'}: ${c.wd} weekday${c.wd === 1 ? '' : 's'}${c.sw ? ` + ${c.sw} weekend days under the sandwich rule` : ''}.`); o.classList.toggle('is-on', !!c); });
        mo.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); closeMonth(); } });
    }
    if (!mo.isConnected) D.body.appendChild(mo); paintMonth(); mo.querySelector('.atc-mo-d').focus();
}
function closeMonth() { if (mo) mo.remove(); }
function moExport(kind) {
    const m = monthData(moR); if (!m) return;
    if (kind === 'copy') { const txt = [`Attendance ${pc(m.pct)} · present ${m.pres} · absent ${m.abs} · late ${m.late} · leave ${m.leave}`, `Avg ${m.hrs == null ? '—' : m.hrs.toFixed(1) + 'h'}/day · in ${tod(m.in)} · out ${tod(m.out)} · extra ${m.ext}h (${m.extNo} day(s) unapproved)`]
        .concat(m.list.filter(d => d.st !== 'none').map(d => `${new Date(d.k).toLocaleDateString()} ${d.st} ${tod(d.in)}–${tod(d.out)} ${d.h.toFixed(2)}h`)).join('\n');
        navigator.clipboard.writeText(txt).then(() => toast('Month summary copied'), () => toast('Copy failed')); return; }
    const csv = 'date,status,first in,last out,hours\n' + m.list.map(d => [new Date(d.k).toLocaleDateString('en-CA'), d.st, tod(d.in), tod(d.out), d.h.toFixed(2)].join(',')).join('\n');
    const a = D.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'attendance-' + (moR === '3' ? 'last-month' : 'this-month') + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
// Colour and icon of a leave type, the Leave Record's own (LR_TYPE).
const LT_C = { 2: 'var(--md-sys-color-primary,#2f6fe0)', low: 'var(--x-low,#9a5200)', home: 'var(--x-home,#a3365f)', ok: 'var(--x-ok,#1e8a5a)', 3: 'var(--x-void,#6b4fd8)' };
const ltOf = s => { const t = LR_TYPE.find(([re]) => re.test(s)); return { ic: icon(t[1]), c: LT_C[t[2]] }; };
// Repaints replace the dialog's body, so focus goes back to the same control (else Escape stops working).
function paintMonth() {
    if (!mo) return; const box = mo.querySelector('.atc-mo-d'), a = box.contains(D.activeElement) ? D.activeElement : null, q = a && (a.dataset.mo ? `[data-mo=${a.dataset.mo}]` : a.name ? `[name=${a.name}]` : '');
    monthBody(box); if (a) { const n = q && box.querySelector(q); (n && !n.disabled ? n : box).focus(); }
}
function monthBody(box) {
    const m = monthData(moR), tab = (k, l) => `<button type="button" data-mo="${k}" aria-pressed="${moTab === k}" class="${moTab === k ? 'is-on' : ''}">${l}</button>`;
    const tabs = `<div class="atc-mo-t"><div class="atc-mseg">${tab('month', 'My month') + tab('leave', 'Leave')}</div><button type="button" class="atc-x" data-mo="x" aria-label="Close">${sym('close')}</button></div>`;
    if (moTab === 'leave') {
        // getLeaveBucket counts days used; the left = the portal's own totals (Leave Record: 6 casual, 1 short, 15 medical) − used.
        const b = egp('timeandabsence/getLeaveBucket', { EmployeeId: '' }, 36e5) || {}, n = k => b[k] == null || b[k] === '' || isNaN(b[k]) ? null : +b[k];
        // As the portal's Leave Record shows it: "10.5 left", "Used 4.5 of 15", and a bar of what is left.
        const nf = x => +x.toFixed(2), bal = (l, used, tot) => { if (used == null || tot == null) return ''; const t = ltOf(l), left = nf(tot - used);
            return `<div class="atc-kp atc-bal${left > 0 ? '' : ' is-zero'}" style="--c:${t.c};--p:${tot > 0 ? Math.max(0, Math.min(1, left / tot)) : 0}"><i>${t.ic}${l}</i><b>${left} <small>left</small></b><span>Used ${nf(used)} of ${tot}</span><u></u></div>`; };
        const lf = box.querySelector('[name=lf]'), lt = box.querySelector('[name=lt]'), keep = [lf && lf.value, lt && lt.value];
        box.innerHTML = tabs + `<div class="atc-kps is-lv">${bal('Casual', n('CasualLeaves'), 6) + bal('Short', n('CasualShortLeaves'), 1) + bal('Medical', n('CombinedMedicalLeaves'), 15) + bal('Off days', n('TotalOffDays') == null || n('RemainingOffDays') == null ? null : n('TotalOffDays') - n('RemainingOffDays'), n('TotalOffDays')) || (mo.lbTry > 5 ? '<p>No balances from the portal.</p>' : '<p>Balances are loading…</p>')}</div>`
            + `<div class="atc-lp"><b>Plan a leave</b><div class="atc-lp-f"><label>From<input type="date" name="lf" value="${keep[0] || ''}"></label><label>To<input type="date" name="lt" value="${keep[1] || ''}"></label></div><p class="atc-lp-o" role="status">Pick the first and last day.</p>`
            + `<p class="atc-mo-n">Short, earned, off-day and off-site leave don't pull weekends in. The portal confirms the count when you apply.</p></div><a class="atc-btn" href="#/time-absence/leave-record">Open Leave Record</a>`;
        if (keep[0] && keep[1]) mo.dispatchEvent(new Event('input'));
        if (!Object.keys(b).length && (mo.lbTry = (mo.lbTry || 0) + 1) <= 6) setTimeout(() => { if (mo && mo.isConnected && moTab === 'leave') paintMonth(); }, 1500); return;
    }
    const now = new Date(), ym = new Date(now.getFullYear(), now.getMonth() - (moR === '3' ? 1 : 0), 1), y = ym.getFullYear(), mi = ym.getMonth(), step = (r, l, c) => `<button type="button" class="atc-x${c}" data-mo="r${r}" aria-label="${l}" title="${l}"${moR === r ? ' disabled' : ''}>${icon('next')}</button>`;
    const bar = `<div class="atc-mo-s">${step('3', 'Last month', ' is-prev')}<b>${ym.toLocaleDateString([], { month: 'long', year: 'numeric' })}</b>${step('1', 'This month', '')}`
        + (m ? `<span class="atc-mo-b"><button type="button" class="atc-btn is-tonal" data-mo="copy" title="Copy summary">${icon('doc')}Copy</button><button type="button" class="atc-btn is-tonal" data-mo="csv" title="Download CSV">${icon('sheet')}CSV</button></span>` : '') + '</div>';
    if (!m) { box.innerHTML = tabs + bar + '<p class="atc-mo-n">Loading your month…</p>'; setTimeout(() => { if (mo && mo.isConnected && moTab === 'month') paintMonth(); }, 1500); return; }
    const kp = (v, l, warn, c) => `<div class="atc-kp${warn ? ' is-warn' : ''}"><b>${v}</b><i>${c ? `<s class="c-${c}"></s>` : ''}${l}</i></div>`;
    const tgt = ATC.shift() / 3600, lead = (ym.getDay() + 6) % 7, nd = new Date(y, mi + 1, 0).getDate(), byDay = {}; m.list.forEach(d => { byDay[new Date(d.k).getDate()] = d; });
    // A day: its number, then the hours worked (a bar of the shift under them) or what the portal calls it.
    let cal = '<div class="atc-cal">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<i>${x}</i>`).join('') + '<span></span>'.repeat(lead);
    for (let i = 1; i <= nd; i++) { const d = byDay[i], st = d ? d.st : 'none', p = d && d.p.length, dt = new Date(y, mi, i);
        cal += `<span class="c-${st}${dt.toDateString() === now.toDateString() ? ' is-today' : ''}" style="--a:${p ? Math.min(1, d.h / tgt).toFixed(2) : 0}" title="${dt.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} · ${st === 'none' ? 'no record' : st}${p ? ' · ' + d.h.toFixed(1) + 'h · in ' + tod(d.in) : ''}"><b>${i}</b><small>${p ? d.h.toFixed(1) + 'h' : { leave: 'Leave', absent: 'Absent', off: 'Off', present: 'Off-site', late: 'Late' }[st] || ''}</small></span>`; }
    cal += '</div><div class="atc-cal-k">' + [['present', 'On time'], ['late', 'Late'], ['leave', 'Leave'], ['absent', 'Absent'], ['off', 'Off']].map(([k, l]) => `<span><s class="c-${k}"></s>${l}</span>`).join('') + '</div>';
    box.innerHTML = tabs + bar + `<div class="atc-kps is-mo"><div class="atc-kp is-hero${m.pct != null && m.pct < .8 ? ' is-warn' : ''}"><u style="--p:${m.pct || 0}"><b>${pc(m.pct)}</b></u><i>Attendance · target 80%</i></div>`
        + kp(m.abs, 'Absent · ' + pc(m.absPct) + ' (≤5%)', m.absPct > .05, 'absent') + kp(m.late, 'Late · ' + pc(m.latePct) + ' (≤10%)', m.latePct > .1, 'late') + kp(m.leave, 'Leave days', false, 'leave')
        + kp(m.hrs == null ? '—' : m.hrs.toFixed(1) + 'h', 'Avg per day worked') + kp(tod(m.in), 'Avg in · out\u00a0' + tod(m.out).replace(/\s/g, '\u00a0')) + kp(m.ext + 'h', 'Extra' + (m.extNo ? ' · ' + m.extNo + ' day(s) unapproved' : ''), m.extNo > 0) + '</div>'
        + cal + '<p class="atc-mo-n">Attendance = present ÷ (present + absent), as the Ops Dashboard counts it; holidays and weekends don\'t count. Late = in more than 15 min after your shift start.</p>';
}
// END OF SHIFT (Plus): a toast at 0:00 and at +10 min, a desktop notification too when allowed and the tab is away;
// while on shift the tab title carries the countdown.
const TT = /^⏳ [^·]+ · /;
function shiftAlerts(tm) {
    const plus = !!(ATC.plus && ATC.plus()), on = plus && (tm.st === 'live' || tm.st === 'over'), t = on ? '⏳ ' + (tm.st === 'over' ? '+' + hm(-tm.left) : hm(tm.left)) + ' · ' : '';
    const base = D.title.replace(TT, ''); if (D.title !== t + base) D.title = t + base;
    if (!on || P().shiftDuration === 'auto' && ATC.target() == null) return; const k = 'atcAlert:' + new Date().toDateString(), a = lsJSON(k), say = (id, msg) => { if (a[id]) return; a[id] = 1; try { localStorage.setItem(k, JSON.stringify(a)); } catch (_) {}
        toast(msg); if (window.Notification && Notification.permission === 'granted' && D.visibilityState !== 'visible') try { new Notification(msg, { tag: 'atc-' + id }); } catch (_) {} };
    if (tm.left <= 0 && tm.left > -600) say('end', 'Shift complete. Time to head out.'); else if (tm.left <= -600 && tm.left > -1800) say('ot', '10 minutes of overtime. Log it if it counts.');
}

// HIDDEN TAB: the widget's frame loop (and so ATC.tick) stops; once a minute (the browser's floor) recount, alert and
// poll request statuses, which may fetch while hidden: the desktop notifications are for exactly this case.
let egpBg = 0;
setInterval(() => { if (D.visibilityState !== 'hidden' || !(ATC.plus && ATC.plus())) return; egpBg = 1;
    safe('bg', () => { if (ATC.onAtt() && ATC.calc) ATC.calc(); shiftAlerts(times()); reqWatch(requests()); }); egpBg = 0; }, 30000);
// TODAY (Plus): the next meeting today, and renewals the portal flags (CNIC within 30 days, vehicle-pass notices).
function todayRows() {
    const out = [], arr = x => Array.isArray(x) ? x : [], today = new Date().toDateString(), nowS = (Date.now() - new Date().setHours(0, 0, 0, 0)) / 1000;
    const mt = arr(egp('Home/getUpcomingMeetings', {}, 9e5)).map(m => ({ m, t: secOf(m.RESERVATION_TIME) })).filter(x => dayOf(x.m.RESERVATION_DATE) === today && x.t != null && x.t > nowS - 900).sort((a, b) => a.t - b.t)[0];
    if (mt) out.push('Next meeting · ' + tod(mt.t) + (mt.m.RESERVATION_ROOM ? ' · ' + mt.m.RESERVATION_ROOM : '') + (mt.m.PROJECT_TITLE ? ' · ' + mt.m.PROJECT_TITLE : ''));
    if (+egp('Home/CheckCNICExpiry', null, 216e5) === 30) out.push('Your CNIC expires within 30 days: renew it and update HR.');
    arr(egp('Selfcare/getMyVehiclePassNotices', {}, 216e5)).slice(0, 2).forEach(n => n && n.Message && out.push('Vehicle pass' + (n.registration_no ? ' ' + n.registration_no : '') + ': ' + n.Message));
    return out;
}
// Ctrl+K (Plus): jump to any portal page. Indexes the menus' links on every page visited (kept per browser), so it
// learns the pages this user can reach; a few core ones are there from the start.
// SEARCH INDEX (Plus): what an ordinary PK employee can open in EGP, read from C-Third-option 12/22 (menus, sidebars, routes,
// their *ngIf gates). [label, target, where, synonyms]. Target: '#/…' a page; 'tl:<title>' a Timeline sidebar pop-up;
// 'tx:<text>[|<text>]' a Timeline link or button by its text (PDFs, widget buttons); 'hd:<title>' a header icon pop-up; '!…' an ATC action. A 5th item is the portal's own gate for that link, read off
// palMe(): shown only to those it lets in, hidden until getName has loaded. US/SL pages, HR/admin/lead tooling and links
// the portal has commented out are left out (other menu links are still learned by whoever sees them: palLearn).
const PE = n => m => m.p.has(n), OF = (...o) => m => o.includes(m.o);
const PAL_IDX = [
    ['My month & leave', '!month', 'ATC', 'attendance percent calendar leave balance casual medical short left planner sandwich'],
    ['My requests', '!req', 'ATC', 'request status pending approved leave status late sitting early coming vehicle pass'],
    ['Request late sitting', '!ls', 'ATC', 'late sitting overtime extra hours stay late ecls'],
    ['Float the timer', '!float', 'ATC', 'picture in picture always on top countdown window timer'],
    ['Timeline', '#/home/Timeline', 'Home', 'home dashboard feed news widgets main page start'],
    ['Attendance Record', '#/time-absence/attendence-record', 'Time & Absence', 'attendance check in check out punches timesheet clock in working hours late history'],
    ['Leave Record', '#/time-absence/leave-record', 'Time & Absence', 'leaves leave balance leave history holidays time off vacation absences'],
    ['Add Leave', 'tl:Add Leave', 'Pop-up', 'apply leave leave request time off vacation holiday sick leave casual medical short leave absence'],
    ['Resignation', 'tl:Resignation', 'Pop-up', 'resign quit notice period leaving exit separation leave company'],
    ['Salary Details', 'tl:Salary Details', 'Pop-up', 'salary payslip pay slip salary slip pay wages salary breakdown'],
    ['Report Payroll Issue', 'tl:Report Payroll Issue', 'Pop-up · days 3–25', 'payroll inquiry salary issue salary complaint deduction query payroll concern'],
    ['Provident Fund (quick view)', 'tl:Provident Fund Details', 'Pop-up', 'pf provident fund pf balance retirement fund pf loan'],
    ['Letter Request', 'tl:Letter Request', 'Pop-up', 'letter experience letter salary certificate noc employment letter bank letter visa letter certificate'],
    ['Card Request', 'tl:Card Request', 'Pop-up', 'employee card id card business card visiting card access card lost card'],
    ['Early Coming / Late Sitting', 'tl:Early Coming / Late Sitting Approval', 'Pop-up', 'ecls early coming late sitting overtime extra hours approval'],
    ['Make a Call', 'tl:Make a Call', 'Pop-up', 'call dial phone extension ring'],
    ['Team Info', 'tl:Team Info', 'Pop-up', 'my team team members coworkers colleagues lead manager supervisor'],
    ['Medical Request', 'tl:Medical Request', 'Pop-up', 'medical request doctor clinic medicine reimbursement sick', OF('507')],
    ['Employee Handbook', 'tx:Employee Handbook', 'Timeline · PDF', 'handbook policy rules employee manual hr policy guide code of conduct'],
    ['AI Resume Generator', 'tx:AI Resume Generator', 'Timeline', 'resume cv ai resume generate resume biodata', m => ['500', '507', '509'].includes(m.o) && !['5133', '5134', '50030', '50038'].includes(m.d)],
    ['Anniversary Certificate', 'tx:Aniversary Certificate', 'Timeline', 'anniversary certificate work anniversary years of service'],
    ['QA Manual', 'tx:Qa Manual', 'Timeline · PDF', 'qa manual quality policy document qa policy', m => m.d === '5002'],
    ['Job Description (JD)', 'tx:JD', 'Profile card', 'jd job description role responsibilities duties'],
    ['Bank Login', 'tx:Alfalah Login|HBL Login', 'Profile card', 'bank net banking internet banking alfalah hbl salary account'],
    ['My Documents (missing / expired)', 'tx:Missing/Expired', 'Timeline', 'documents missing documents expired documents cnic copy degree upload documents'],
    ['Personal Information', '#/personal-info', 'Profile', 'edit profile my info contact details address cnic next of kin emergency contact family bank account passport update details'],
    ['Performance History', '#/self-care/EmployeePerformanceHistory', 'Self-Care', 'performance appraisal review kpi evaluation rating my score'],
    ['Saved Resumes', '#/self-care/Saved-resumes', 'Self-Care', 'resume cv resume builder biodata curriculum vitae'],
    ['My Tailoring Orders', '#/self-care/My-Tailoring-Orders', 'Self-Care', 'tailor tailoring stitching uniform clothes suit darzi'],
    ['Food Menu & Break Timings', '#/self-care/FoodMenu', 'Self-Care', 'food lunch menu meal cafeteria canteen break time prayer timings'],
    ['Food Selection Report', '#/self-care/FoodSelection', 'Self-Care', 'lunch choice meal selection food order'],
    ['Insight Newsletter', '#/self-care/insight', 'Self-Care', 'insight newsletter daily news updates announcements bulletin'],
    ['Access Rights Request', '#/self-care/AccessRequest', 'Self-Care', 'access request permissions it access usb email access website unblock system access'],
    ['Provident Fund', '#/Pakbenefits/ProvidentFund', 'Benefits', 'pf provident fund pf balance pf loan retirement savings', PE('PF Detail')],
    ['Advance Salary', '#/Pakbenefits/AdvanceSalaryDetails', 'Benefits', 'advance salary salary advance loan cash advance', PE('PF Detail')],
    ['Dental Appointments', '#/Pakbenefits/viewDentalAppointments', 'Benefits', 'dentist dental teeth clinic my appointments', OF('507', '509')],
    ['Book a Dental Appointment', '#/Pakbenefits/scheduleDentalAppointments', 'Benefits', 'dentist dental teeth book appointment clinic schedule', OF('507', '509')],
    ['Salon Appointment', '#/self-care/add-appointment-male', 'Self-Care', 'salon barber haircut shave booking grooming', m => m.o === '507' && !m.f],
    ['Parlor Appointment', '#/self-care/add-appointment-female', 'Self-Care', 'salon beauty parlor beautician booking haircut makeup', m => m.o === '507' && m.f && !m.pr],
    ['My Salon Appointments', '#/self-care/view-cancel-salon-appointment', 'Self-Care', 'salon barber parlor cancel booking my appointments', OF('507')],
    ['Vehicle Entry Pass Request', '#/self-care/vehicle-pass-request', 'Self-Care', 'vehicle pass car sticker parking vehicle sticker gate pass bike sticker', PE('Vehicle Entry pass request')],
    ['Transportation Membership', '#/self-care/Transportation-membership', 'Self-Care', 'transport van pick and drop commute shuttle bus', PE('Transportation')],
    ['Gym Attendance', '#/self-care/gymAttendance', 'Self-Care', 'gym fitness workout exercise', m => m.p.has('GYM') && !['507', '508'].includes(m.o)],
    ['Reserve Conference Room', '#/self-care/Reserve-Conference-Room', 'Self-Care', 'conference room meeting room book room boardroom room booking reservation', m => (m.p.has('Conference Room Scheduler TL') || m.p.has('Conference Room Scheduler MO')) && m.o !== '508'],
    ['View Room Reservations', '#/self-care/Cancel-Conference-Room', 'Self-Care', 'conference room meeting room cancel booking reservations minutes of meeting', m => (m.p.has('Conference Room Scheduler TL') || m.p.has('Conference Room Scheduler MO')) && m.o !== '508'],
    ['Employee Card Request', '#/self-care/EmployeeCardRequest', 'Self-Care', 'employee card id card access card card replacement lost card office card', PE('EMP Card Request')],
    ['Business Card Request', '#/self-care/Employee-Businesscard-Request', 'Self-Care', 'business card visiting card card print name card', m => m.p.has('Business Card') && m.p.has('Business Card Request')],
    ['Question of the Day Results', '#/learning/question-of-the-day-result', 'Learning', 'learning quiz qotd daily question trivia'],
    ['Company Policies', '#/policies', 'Policies', 'policy policies handbook rules sop guidelines code of conduct'],
    ['Careers', '#/careers/careers', 'Careers', 'jobs vacancies openings internal jobs apply internal movement'],
    ['Referral Form', '#/careers/referral-form', 'Careers', 'refer a friend referral recommend candidate refer and earn'],
    ['Wall of Fame', '#/home/Wall-Of-Fame', 'Home', 'awards recognition employee of the month team of the month achievers winners'],
    ['Photo Gallery', '#/home/Photo-Gallery', 'Home', 'photos pictures albums event photos images gallery'],
    ['Market Place', '#/home/Market-Place', 'Home', 'marketplace buy sell classifieds ads second hand olx'],
    ['Car Pooling', '#/home/Car-Pooling', 'Home', 'carpool commute ride lift travel together'],
    ['Ride Share', '#/home/Ride-Share', 'Home', 'carpool lift commute bike ride car ride travel together', OF('500', '509')],
    ['Umrah Lucky Draw', '#/home/umrah-luckydraw', 'Home', 'umrah hajj pilgrimage ballot raffle lucky draw'],
    ['Boutique Shop', '#/boutique/user/product', 'Boutique', 'boutique store shop buy clothes products cart shopping'],
    ['HR Concern', 'hd:HR Concern', 'Header', 'hr complaint grievance raise issue hr issue report problem'],
    ['Innovate Hub', 'hd:Innovate Hub', 'Header', 'idea suggestion innovation suggest improvement'],
    ['Whistle Blower', 'hd:Whistle blower', 'Header', 'report misconduct anonymous report fraud complaint'],
    ['Join Hands', 'hd:Join Hands', 'Header', 'feedback survey opinion suggestion'],
    ['Reset Password', 'hd:Reset Password', 'Header', 'change password password login credentials'],
    ['Directory', 'hd:Directory', 'Header', 'extensions phone directory contacts phone numbers email list seat'],
    ['Access Request Form', 'hd:Access Request Form', 'Header', 'system access it access permissions request ms form'],
    ['Open WeSoft', 'hd:Open WeSoft', 'Header', 'wesoft websoft securesoft sso']];
const PAL_FN = { '!month': () => openMonth(), '!ls': () => openLateSitting(), '!float': () => (ATC.float || floatWin)(),
    '!req': () => { const p = D.getElementById('atc-rq-pop'); if (p) p.showPopover(); else if (chip && chip.isConnected) chip.querySelector('.atc-chip-b').click(); else location.hash = '#/time-absence/attendence-record'; } };
// Who may see what: the portal's own getName, the caller's claims (permissions, office, gender, probation), as its menus read them.
const palMe = () => { const r = egp('Home/getName', null, 216e5); return r && Array.isArray(r.userPermissions) ? { p: new Set(r.userPermissions), o: String(r.office_id || ''), d: String(r.deptID || ''), f: r.gender === 'F', pr: !!r.probationCompleted } : null; };
// On Timeline: a sidebar pop-up by its title, or a link/button by its text. From another page, go there and click the
// portal's own control once it is drawn; after 15 s, say it isn't offered (the portal hides some by office, network, date).
function tlGo(spec, label) { sessionStorage.setItem('atcOpenTl', JSON.stringify({ spec, label, at: Date.now() })); if (route() !== 'tl') location.hash = '#/home/Timeline'; else tlClick(); }
function tlClick() {
    let o = null; try { o = JSON.parse(sessionStorage.getItem('atcOpenTl')); } catch (_) {} if (!o) return; if (!o.spec) { sessionStorage.removeItem('atcOpenTl'); return; }
    if (Date.now() - o.at > 15000) { sessionStorage.removeItem('atcOpenTl'); toast((o.label || 'That') + " isn't shown to you on Timeline right now"); return; }
    const v = o.spec.slice(3), txt = v.toLowerCase().split('|'), seen = e => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
    const hit = o.spec.startsWith('tl:') ? D.querySelector(`a.sidebar-icons-link[title="${CSS.escape(v)}"]`)
        : [...D.querySelectorAll('a, button')].filter(e => txt.includes((e.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase())).sort((x, y) => seen(y) - seen(x))[0];
    if (hit) { sessionStorage.removeItem('atcOpenTl'); hit.click(); }
}
function palRun(h, label) {
    if (h[0] === '#') { location.hash = h; return; }
    if (h.startsWith('tl:') || h.startsWith('tx:')) { tlGo(h, label); return; }
    if (h.startsWith('hd:')) { const a = D.querySelector(`a.icon-link[title="${CSS.escape(h.slice(3))}"]`); if (a) a.click(); else toast(h.slice(3) + " isn't in this page's header"); return; }
    (PAL_FN[h] || (() => {}))();
}
function palLearn() {
    const k = 'atcRoutes', m = lsJSON(k); let n = 0;
    D.querySelectorAll('a[href^="#/"]').forEach(a => { const h = a.getAttribute('href').split('?')[0], t = (a.textContent || a.title || '').replace(/\s+/g, ' ').trim(); if (t && t.length < 60 && h.length < 120 && m[h] !== t) { m[h] = t; n++; } });
    if (n) try { localStorage.setItem(k, JSON.stringify(m)); } catch (_) {}
}
let pal = null;
function openPalette() {
    if (!pal) {
        pal = D.createElement('div'); pal.className = 'atc-pal'; pal.innerHTML = '<div class="atc-pal-d" role="dialog" aria-modal="true" aria-label="Search pages and actions"><input type="search" placeholder="Search pages and actions…" aria-label="Search pages and actions"><ul role="listbox"></ul></div>';
        const inp = pal.querySelector('input'), ul = pal.querySelector('ul');
        // Every typed word must match the name, place or synonyms; a hit in the name ranks first. Empty: the index's own order.
        const list = () => { const q = inp.value.trim().toLowerCase(), ws = q.split(/\s+/).filter(Boolean), seen = new Set(), rows = [], me = palMe();
            PAL_IDX.concat(Object.entries(lsJSON('atcRoutes')).map(([h, t]) => [t, h, 'Visited page', ''])).forEach(([t, h, s, k, gate]) => {
                const key = h.toLowerCase(); if (seen.has(key) || gate && !(me && gate(me))) return; seen.add(key);
                const T = t.toLowerCase(), hay = T + ' ' + s.toLowerCase() + ' ' + k + ' ' + key;
                if (ws.every(w => hay.includes(w))) rows.push([!q ? 0 : T.startsWith(q) ? 4 : T.includes(q) ? 3 : ws.every(w => T.includes(w)) ? 2 : 1, t, h, s, rows.length]); });
            if (q) rows.sort((a, b) => b[0] - a[0] || a[4] - b[4]);
            ul.innerHTML = rows.slice(0, 12).map(([, t, h, s], i) => `<li role="option" data-h="${esc(h)}"${i ? '' : ' aria-selected="true"'}>${h[0] === '#' ? '' : '<span class="atc-pal-a">' + (h[0] === '!' ? 'ATC' : 'Opens') + '</span>'}<b>${esc(t)}</b><i>${esc(s)}</i></li>`).join('') || '<li class="is-none">Nothing matches</li>'; };
        const go = li => { const h = li && li.dataset.h; if (!h) return; const label = li.querySelector('b')?.textContent || ''; closePalette(); setTimeout(() => palRun(h, label)); };
        inp.addEventListener('input', list);
        inp.addEventListener('keydown', e => { const items = [...ul.querySelectorAll('[data-h]')], i = items.findIndex(x => x.getAttribute('aria-selected'));
            if (e.key === 'Escape') { e.stopPropagation(); closePalette(); } else if (e.key === 'Enter') { e.preventDefault(); go(items[i]); }
            else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!items.length) return; items.forEach(x => x.removeAttribute('aria-selected')); const t = items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]; t.setAttribute('aria-selected', 'true'); t.scrollIntoView({ block: 'nearest' }); } });
        ul.addEventListener('click', e => go(e.target.closest('[data-h]')));
        pal.addEventListener('click', e => { if (e.target === pal) closePalette(); });
        pal.list = list;
    }
    if (!pal.isConnected) D.body.appendChild(pal); const inp = pal.querySelector('input'); inp.value = ''; pal.list(); inp.focus();
}
function closePalette() { if (pal) pal.remove(); }
D.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'k' || e.key === 'K') && ATC.plus && ATC.plus()) { e.preventDefault(); if (pal && pal.isConnected) closePalette(); else openPalette(); } });
// SETTINGS PEEK: dragging a slider in the widget's Settings fades its backdrop and the dialog away, all but that row (its
// containers keep their place, without their glass), so the change shows on the page behind; letting go brings it back.
let peekEnd = null;
D.addEventListener('pointerdown', e => {
    const s = e.target.closest && e.target.closest('#attendance-settings-modal input[type=range]'), m = s && s.closest('#attendance-settings-modal'); if (!m) return;
    if (peekEnd) peekEnd();
    const row = s.closest('.settings-option') || s.parentElement, path = [], ov = D.getElementById('settings-modal-overlay'), all = [m, ov].filter(Boolean);
    for (let p = row.parentElement; p && p !== m; p = p.parentElement) path.push(p);
    row.classList.add('atc-peek-row'); path.forEach(p => p.classList.add('atc-peek-path')); all.forEach(x => { x.classList.remove('atc-peek-out'); x.classList.add('atc-peek'); });
    peekEnd = () => { peekEnd = null; row.classList.remove('atc-peek-row'); path.forEach(p => p.classList.remove('atc-peek-path'));
        all.forEach(x => { x.classList.replace('atc-peek', 'atc-peek-out'); setTimeout(() => x.classList.remove('atc-peek-out'), 260); }); };
}, true);
['pointerup', 'pointercancel', 'blur'].forEach(t => window.addEventListener(t, () => { if (peekEnd) peekEnd(); }, true));
// <gen:tokens> from shell-dev/ref/design-v2 by shell-dev/gen-tokens.js; regenerate, don't edit.
const ROLES = 'primary on-primary primary-container on-primary-container inverse-primary secondary on-secondary secondary-container on-secondary-container tertiary on-tertiary tertiary-container on-tertiary-container error on-error error-container on-error-container surface surface-dim surface-bright surface-container-lowest surface-container-low surface-container surface-container-high surface-container-highest on-surface on-surface-variant outline outline-variant inverse-surface inverse-on-surface scrim shadow'.split(' ');
const ST = 'ok ok-container on-ok-container danger danger-container on-danger-container low low-container on-low-container tense tense-container on-tense-container void void-container on-void-container home home-container on-home-container'.split(' ');
const SCHEMES = { // ROLES, ST, then ink fill on-fill track
    'my-light': '#0B57D0 #FFFFFF #D3E3FD #041E49 #A8C7FA #00639B #FFFFFF #C2E7FF #001D35 #146C2E #FFFFFF #C4EED0 #072711 #B3261E #FFFFFF #F9DEDC #410E0B #FFFFFF #D3DBE5 #FFFFFF #FFFFFF #F8FAFD #F0F4F9 #E9EEF6 #DDE3EA #1F1F1F #444746 #747775 #C4C7C5 #303030 #F2F2F2 #000000 #000000 #1E8A5A #99FDC3 #004529 #B3261E #FFE2DD #7E0004 #1F5FBF #E0E8FF #00397F #9A5200 #FFE3D0 #5D2F00 #5B3FB8 #ECE4FF #401E9C #B0164E #FFE1E5 #7B0032 #0B57D0 #0B57D0 #FFFFFF #C2E7FF',
    'my-dark': '#A8C7FA #062E6F #0842A0 #D3E3FD #0B57D0 #7FCFFF #003355 #004A77 #C2E7FF #6DD58C #0A3818 #0F5223 #C4EED0 #F2B8B5 #601410 #8C1D18 #F9DEDC #131314 #131314 #37393B #0E0E0E #1B1B1B #1E1F20 #282A2C #333537 #E3E3E3 #C4C7C5 #8E918F #444746 #E3E3E3 #303030 #000000 #000000 #5FD3A1 #00452E #85F8C4 #FF8A95 #701B2A #FFDADB #7CB8FF #003D6C #D2E4FF #FFB86B #583300 #FFDCBC #B9A8FF #3E2E7C #E7DEFF #FF8FA3 #6E1D31 #FFD9DD #A8C7FA #A8C7FA #062E6F #004A77',
    'aurora-light': '#6D5BD0 #FFFFFF #E5DEFF #1A0063 #B3A6FF #00629F #FFFFFF #D0E4FF #001D34 #8E3B9C #FFFFFF #FFD6FE #350040 #B3261E #FFFFFF #FFDAD6 #93000A #F6F4FC #DDD8EC #FFFFFF #FFFFFF #FBFAFE #F1EEFA #EAE6F6 #E2DDF1 #1E1B2E #5B5670 #79738E #D9D5E8 #312F37 #F4EFF9 #000000 #000000 #1E8A5A #99FDC3 #004529 #B3261E #FFE2DD #7E0004 #1F5FBF #E0E8FF #00397F #9A5200 #FFE3D0 #5D2F00 #5B3FB8 #ECE4FF #401E9C #B0164E #FFE1E5 #7B0032 #5A47BF #6D5BD0 #FFFFFF #D9D5E8',
    'aurora-dark': '#8B78F0 #14111F #4730A7 #E5DEFF #6D5BD0 #9BCBFF #003256 #004A7A #D0E4FF #F8ACFF #570066 #731F82 #FFD6FE #FF8A95 #690005 #93000A #FFDAD6 #24202F #1A1724 #3E3850 #1A1724 #2A2536 #2F2A3D #363046 #3E3850 #EEEAF6 #A8A2B8 #8A8499 #46405A #E5E0EB #312F37 #000000 #000000 #5FD3A1 #00452E #85F8C4 #FF8A95 #701B2A #FFDADB #7CB8FF #003D6C #D2E4FF #FFB86B #583300 #FFDCBC #B9A8FF #3E2E7C #E7DEFF #FF8FA3 #6E1D31 #FFD9DD #B3A6FF #8B78F0 #14111F #2E2A3B',
    'biz-light': '#1E88E5 #FFFFFF #E3F2FD #0D47A1 #A2C9FF #1565C0 #FFFFFF #E3F2FD #0D47A1 #8F4A00 #FFFFFF #B35E00 #FFFBFF #B3261E #FFFFFF #FFDAD6 #93000A #FFFFFF #E3E8EF #FFFFFF #FFFFFF #F5F8FC #EEF2F6 #E8EDF3 #E3EAF3 #2B2B2B #6B7280 #8A94A3 #E3E8EF #2B2B2B #F5F8FC #000000 #000000 #1E8A5A #99FDC3 #004529 #B3261E #FFE2DD #7E0004 #1F5FBF #E0E8FF #00397F #9A5200 #FFE3D0 #5D2F00 #5B3FB8 #ECE4FF #401E9C #B0164E #FFE1E5 #7B0032 #1565C0 #1565C0 #FFFFFF #E3EAF3'
};
const SHAPES = { // x y in %, 60 points each
    'circle': '50 0,55 0,60 1,65 2,70 4,75 7,79 10,83 13,87 17,90 21,93 25,96 30,98 35,99 40,100 45,100 50,100 55,99 60,98 65,96 70,93 75,90 79,87 83,83 87,79 90,75 93,70 96,65 98,60 99,55 100,50 100,45 100,40 99,35 98,30 96,25 93,21 90,17 87,13 83,10 79,7 75,4 70,2 65,1 60,0 55,0 50,0 45,1 40,2 35,4 30,7 25,10 21,13 17,17 13,21 10,25 7,30 4,35 2,40 1,45 0',
    'square': '50 0,56 0,62 0,68 0,74 0,80 1,86 2,91 5,95 9,98 14,99 20,100 26,100 32,100 38,100 44,100 50,100 56,100 62,100 68,100 74,99 80,98 86,95 91,91 95,86 98,80 99,74 100,68 100,62 100,56 100,50 100,44 100,38 100,32 100,26 100,20 99,14 98,9 95,5 91,2 86,1 80,0 74,0 68,0 62,0 56,0 50,0 44,0 38,0 32,0 26,1 20,2 14,5 9,9 5,14 2,20 1,26 0,32 0,38 0,44 0',
    'slanted': '50 0,56 0,62 0,68 0,74 0,80 0,86 0,92 1,97 4,98 9,98 15,97 21,97 27,96 33,95 39,94 45,94 51,93 57,92 63,91 69,91 75,90 81,89 86,88 92,85 97,80 100,74 100,68 100,62 100,56 100,50 100,44 100,38 100,32 100,26 100,20 100,14 100,8 99,3 96,2 91,2 85,3 79,3 73,4 67,5 61,6 55,6 49,7 43,8 37,9 31,9 25,10 19,11 14,12 8,15 3,20 0,26 0,32 0,38 0,44 0',
    'oval': '50 5,55 3,60 1,65 0,70 0,75 0,80 1,85 3,90 6,93 9,96 13,98 18,100 23,100 28,100 34,99 39,98 44,96 49,94 53,92 58,89 62,86 67,83 71,79 75,76 78,72 82,68 85,64 88,59 91,55 93,50 95,45 97,40 99,35 100,30 100,25 100,20 99,15 97,10 94,7 91,4 87,2 82,0 77,0 72,0 66,1 61,2 56,4 51,6 47,8 42,11 38,14 33,17 29,21 25,24 22,28 18,32 15,36 12,41 9,45 7',
    'pill': '50 7,54 4,59 2,64 1,69 0,74 0,78 1,83 3,87 6,91 9,94 13,97 17,99 22,100 27,100 32,99 37,98 42,96 46,93 50,89 54,86 57,82 61,79 65,75 68,71 72,68 75,64 79,61 82,57 86,54 90,50 93,46 96,41 98,36 99,31 100,26 100,22 99,17 97,13 94,9 91,6 87,3 83,1 78,0 73,0 68,1 63,2 58,4 54,7 50,11 46,14 43,18 39,21 35,25 32,29 28,32 25,36 21,39 18,43 14,46 10',
    'diamond': '50 0,54 2,57 5,60 8,63 11,65 15,68 18,71 22,74 25,76 29,79 32,82 35,85 39,87 42,90 46,91 50,90 54,87 58,85 61,82 65,79 68,76 71,74 75,71 78,68 82,65 85,63 89,60 92,57 95,54 98,50 100,46 98,43 95,40 92,37 89,35 85,32 82,29 78,26 75,24 71,21 68,18 65,15 61,13 58,10 54,9 50,10 46,13 42,15 39,18 35,21 32,24 29,26 25,29 22,32 18,35 15,37 11,40 8,43 5,46 2',
    'pentagon': '50 2,55 3,59 6,64 9,68 12,72 15,76 18,80 21,85 24,89 27,93 30,97 33,99 38,100 43,99 48,97 53,96 58,94 63,92 67,91 72,89 77,88 82,86 87,84 92,81 96,76 98,71 98,66 98,60 98,55 98,50 98,45 98,40 98,34 98,29 98,24 98,19 96,16 92,14 87,12 82,11 77,9 72,8 67,6 63,4 58,3 53,1 48,0 43,1 38,3 33,7 30,11 27,15 24,20 21,24 18,28 15,32 12,36 9,41 6,45 3',
    'gem': '50 0,55 1,59 4,63 6,67 9,71 12,76 14,80 17,84 20,88 22,91 26,92 31,92 36,92 41,92 46,92 51,92 56,92 61,92 66,92 71,91 75,88 79,84 82,80 85,76 88,72 90,68 93,64 96,60 98,55 100,50 100,45 100,40 98,36 96,32 93,28 90,24 88,20 85,16 82,12 79,9 75,8 71,8 66,8 61,8 56,8 51,8 46,8 41,8 36,8 31,9 26,12 22,16 20,20 17,24 14,29 12,33 9,37 6,41 4,45 1',
    'sunny': '50 0,55 2,59 5,63 8,68 11,73 12,78 12,83 13,87 17,88 22,88 27,89 32,92 37,95 41,98 45,100 50,98 55,95 59,92 63,89 68,88 73,88 78,87 83,83 87,78 88,73 88,68 89,63 92,59 95,55 98,50 100,45 98,41 95,37 92,32 89,27 88,22 88,17 87,13 83,12 78,12 73,11 68,8 63,5 59,2 55,0 50,2 45,5 41,8 37,11 32,12 27,12 22,13 17,17 13,22 12,27 12,32 11,37 8,41 5,45 2',
    'cookie4': '50 0,55 1,60 2,64 5,67 8,71 12,74 16,77 19,81 23,84 26,88 29,92 33,95 36,98 40,99 45,100 50,99 55,98 60,95 64,92 67,88 71,84 74,81 77,77 81,74 84,71 88,67 92,64 95,60 98,55 99,50 100,45 99,40 98,36 95,33 92,29 88,26 84,23 81,19 77,16 74,12 71,8 67,5 64,2 60,1 55,0 50,1 45,2 40,5 36,8 33,12 29,16 26,19 23,23 19,26 16,29 12,33 8,36 5,40 2,45 1',
    'cookie6': '50 7,55 6,60 5,65 5,70 5,75 7,79 10,82 14,84 19,85 24,87 28,90 33,94 36,97 41,99 45,100 50,99 55,97 59,94 64,90 67,87 72,85 76,84 81,82 86,79 90,75 93,70 95,65 95,60 95,55 94,50 93,45 94,40 95,35 95,30 95,25 93,21 90,18 86,16 81,15 76,13 72,10 67,6 64,3 59,1 55,0 50,1 45,3 41,6 36,10 33,13 28,15 24,16 19,18 14,21 10,25 7,30 5,35 5,40 5,45 6',
    'cookie9': '49 2,54 0,59 1,63 3,67 7,71 11,76 13,81 14,86 16,89 20,90 25,90 31,92 36,95 40,98 45,99 50,98 55,95 59,92 63,90 68,90 74,89 79,87 84,82 86,77 87,72 89,68 92,64 96,60 99,54 100,49 98,45 96,40 94,34 95,29 95,24 94,20 90,18 86,15 81,12 77,7 74,3 71,1 66,1 61,3 56,4 50,3 45,1 40,1 35,3 30,7 26,11 24,15 20,17 15,19 10,23 6,28 5,33 5,39 6,44 5',
    'cookie12': '50 0,55 2,59 5,64 6,70 6,75 7,78 11,81 15,85 19,89 22,93 25,94 30,94 36,95 41,98 45,100 50,98 55,95 59,94 64,94 70,93 75,89 78,85 81,81 85,78 89,75 93,70 94,64 94,59 95,55 98,50 100,45 98,41 95,36 94,30 94,25 93,22 89,19 85,15 81,11 78,7 75,6 70,6 64,5 59,2 55,0 50,2 45,5 41,6 36,6 30,7 25,11 22,15 19,19 15,22 11,25 7,30 6,36 6,41 5,45 2',
    'clover4': '50 13,54 8,58 3,64 1,71 0,77 1,84 3,89 6,94 11,97 16,99 23,100 29,99 36,97 42,92 46,87 50,92 54,97 58,99 64,100 71,99 77,97 84,94 89,89 94,84 97,77 99,71 100,64 99,58 97,54 92,50 87,46 92,42 97,36 99,29 100,23 99,16 97,11 94,6 89,3 84,1 77,0 71,1 64,3 58,8 54,13 50,8 46,3 42,1 36,0 29,1 23,3 16,6 11,11 6,16 3,23 1,29 0,36 1,42 3,46 8',
    'burst': '50 0,53 7,56 15,63 18,68 12,74 7,74 15,72 23,77 28,85 26,93 26,88 32,82 37,85 44,93 47,100 50,93 53,85 56,82 63,88 68,93 74,85 74,77 72,72 77,74 85,74 93,68 88,63 82,56 85,53 93,50 100,47 93,44 85,37 82,32 88,26 93,26 85,28 77,23 72,15 74,7 74,12 68,18 63,15 56,7 53,0 50,7 47,15 44,18 37,12 32,7 26,15 26,23 28,28 23,26 15,26 7,32 12,37 18,44 15,47 7',
    'soft-burst': '50 10,55 8,60 4,66 2,69 7,70 13,74 17,79 19,85 19,90 21,91 26,89 32,88 38,92 42,97 45,100 50,97 55,92 58,88 62,89 68,91 74,90 79,85 81,79 81,74 83,70 87,69 93,66 98,60 96,55 92,50 90,45 92,40 96,34 98,31 93,30 87,26 83,21 81,15 81,10 79,9 74,11 68,12 62,8 58,3 55,0 50,3 45,8 42,12 38,11 32,9 26,10 21,15 19,21 19,26 17,30 13,31 7,34 2,40 4,45 8',
    'flower': '50 0,56 1,61 4,64 8,67 12,72 10,78 10,83 13,87 17,90 22,90 28,88 33,92 36,96 39,99 44,100 50,99 56,96 61,92 64,88 67,90 72,90 78,87 83,83 87,78 90,72 90,67 88,64 92,61 96,56 99,50 100,44 99,39 96,36 92,33 88,28 90,22 90,17 87,13 83,10 78,10 72,12 67,8 64,4 61,1 56,0 50,1 44,4 39,8 36,12 33,10 28,10 22,13 17,17 13,22 10,28 10,33 12,36 8,39 4,44 1',
    'puffy': '50 0,56 1,61 2,67 2,72 2,78 3,82 6,86 10,90 14,94 18,97 22,98 28,98 33,98 39,99 44,100 50,99 56,98 61,98 67,98 72,97 78,94 82,90 86,86 90,82 94,78 97,72 98,67 98,61 98,56 99,50 100,44 99,39 98,33 98,28 98,22 97,18 94,14 90,10 86,6 82,3 78,2 72,2 67,2 61,1 56,0 50,1 44,2 39,2 33,2 28,3 22,6 18,10 14,14 10,18 6,22 3,28 2,33 2,39 2,44 1',
    'puffy-diamond': '50 0,54 2,58 5,62 7,67 9,70 13,73 17,77 19,81 23,83 27,87 30,91 33,93 38,95 42,98 46,100 50,98 54,95 58,93 62,91 67,87 70,83 73,81 77,77 81,73 83,70 87,67 91,62 93,58 95,54 98,50 100,46 98,42 95,38 93,33 91,30 87,27 83,23 81,19 77,17 73,13 70,9 67,7 62,5 58,2 54,0 50,2 46,5 42,7 38,9 33,13 30,17 27,19 23,23 19,27 17,30 13,33 9,38 7,42 5,46 2',
    'pixel-circle': '50 0,56 0,63 0,69 0,70 6,73 10,80 10,86 10,90 14,90 20,90 27,94 30,100 31,100 37,100 44,100 50,100 56,100 63,100 69,94 70,90 73,90 80,90 86,86 90,80 90,73 90,70 94,69 100,63 100,56 100,50 100,44 100,37 100,31 100,30 94,27 90,20 90,14 90,10 86,10 80,10 73,6 70,0 69,0 63,0 56,0 50,0 44,0 37,0 31,6 30,10 27,10 20,10 14,14 10,20 10,27 10,30 6,31 0,37 0,44 0',
    'pixel-triangle': '50 5,56 5,60 8,60 14,60 20,62 25,68 25,74 25,80 27,80 33,80 39,81 45,87 45,93 45,99 45,100 51,100 57,100 63,100 70,100 76,100 82,100 88,99 94,93 95,87 95,81 95,75 95,69 95,62 95,56 95,50 95,44 95,38 95,31 95,25 95,19 95,13 95,7 95,1 94,0 88,0 82,0 76,0 70,0 63,0 57,0 51,1 45,7 45,13 45,19 45,20 39,20 33,20 27,26 25,32 25,38 25,40 20,40 14,40 8,44 5'
};
const WAVE = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='12'%3E%3Cpath d='M-20 6 Q-10 0 0 6 T20 6 T40 6 T60 6' fill='none' stroke='%23000' stroke-width='4' stroke-linecap='round'/%3E%3C/svg%3E\")";
// </gen:tokens>

// THEME: the widget's Display Theme picks a family; Material You and Aurora follow the browser's light/dark,
// Cyberpunk is always dark and built from the widget's 8 cyber colours, Just Business is always light.
const MQ = matchMedia('(prefers-color-scheme: dark)');
const famOf = th => ({ material: 'my', business: 'biz', 'retro-futuristic': 'cyber', liquid: 'lg' })[th] || 'aurora';
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgba = (h, a) => `rgba(${hex(h).join(',')},${a})`;
const mix = (a, b, w) => { const B = hex(b); return '#' + hex(a).map((v, i) => Math.round(v * w + B[i] * (1 - w)).toString(16).padStart(2, '0')).join(''); };
// Saturation capped at cap: toward the grey of equal lightness, hue kept.
const calm = (h, cap) => { const s = hsl(h)[1]; if (s <= cap) return h; const [r, g, b] = hex(h), y = Math.round(.299 * r + .587 * g + .114 * b).toString(16).padStart(2, '0'); return mix(h, '#' + y + y + y, cap / s); };
const lum = h => { const q = hex(h).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * q[0] + .7152 * q[1] + .0722 * q[2]; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const hsl = h => { const [r, g, b] = hex(h).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
    const hu = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [hu * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
// The USA map is a blue raster (about hsl 205° 65%): turned to the primary's hue and saturation.
const mapFilter = p => { const [h, sat] = hsl(p); return `hue-rotate(${Math.round(h - 205)}deg) saturate(${Math.max(.15, sat / .65).toFixed(2)})`; };
// Just Business, Aurora and Liquid Glass never morph, so their circles and squares are exact.
const sh = (n, flat) => flat && n === 'circle' ? 'circle(50%)' : flat && n === 'square' ? `inset(0 round ${flat === 'biz' ? '4px' : '22%'})` : `polygon(${SHAPES[n].replace(/(\d+) (\d+)/g, '$1% $2%')})`;
const SPR = { // M3 Expressive springs as CSS linear()
    es: '414ms linear(0,0.061,0.202,0.379,0.56,0.724,0.859,0.961,1.028,1.071,1.09,1.093,1.084,1.07,1.053,1.036,1.022,1.01,1.002,0.996,0.993,0.991,0.992,0.993,0.994,0.995,0.997,0.998,0.999,1,1,1.001,1)',
    ed: '478ms linear(0,0.038,0.127,0.242,0.366,0.486,0.597,0.693,0.771,0.838,0.89,0.931,0.961,0.982,0.996,1.006,1.011,1.014,1.014,1.014,1.013,1.011,1.009,1.007,1.006,1.005,1.003,1.002,1.002,1.001,1.001,1,1)',
    sf: '210ms linear(0,0.032,0.099,0.185,0.28,0.375,0.467,0.551,0.627,0.693,0.751,0.803,0.843,0.877,0.904,0.926,0.944,0.958,0.969,0.978,0.984,0.989,0.993,0.996,0.998,0.999,1,1.001,1.001,1.001,1.001,1.001,1)',
    sd: '283ms linear(0,0.026,0.088,0.166,0.257,0.351,0.437,0.522,0.599,0.664,0.725,0.777,0.818,0.856,0.886,0.91,0.931,0.948,0.96,0.971,0.979,0.985,0.99,0.993,0.996,0.998,0.999,1,1.001,1.001,1.001,1.001,1)',
    ss: '411ms linear(0,0.023,0.079,0.155,0.237,0.326,0.413,0.492,0.568,0.637,0.696,0.749,0.795,0.833,0.866,0.893,0.915,0.934,0.949,0.962,0.971,0.979,0.985,0.989,0.993,0.996,0.997,0.999,1,1.001,1.001,1.001,1)',
    xf: '193ms linear(0,0.067,0.189,0.325,0.455,0.568,0.663,0.74,0.802,0.85,0.887,0.915,0.936,0.953,0.965,0.974,0.981,0.986,0.99,0.992,0.994,0.996,0.997,0.998,0.998,0.999,0.999,0.999,1,1,1,1,1)',
    xd: '272ms linear(0,0.049,0.154,0.278,0.4,0.512,0.609,0.69,0.757,0.811,0.854,0.887,0.914,0.934,0.95,0.962,0.971,0.978,0.984,0.988,0.991,0.993,0.995,0.996,0.997,0.998,0.998,0.999,0.999,0.999,0.999,1,1)',
    xs: '360ms linear(0,0.045,0.138,0.254,0.368,0.478,0.572,0.656,0.724,0.782,0.827,0.865,0.894,0.918,0.936,0.951,0.962,0.971,0.978,0.983,0.987,0.99,0.992,0.994,0.996,0.997,0.997,0.998,0.999,0.999,0.999,0.999,1)'
};
const MSC = n => `var(--md-sys-color-${n})`;
// Material You's component tokens; the other families override.
const DEF = { page: MSC('surface-container'), region: MSC('surface'), 'r-region': '32px', card: MSC('surface-container'), 'card-border': '0 solid transparent',
    'card-shadow': '0 0 0 transparent', 'r-card': '24px', 'r-card-sm': '16px', hero: MSC('primary-container'), 'on-hero': MSC('on-primary-container'), 'hero-ink': MSC('primary'),
    'hero-shadow': '0 0 0 transparent', 'r-hero': '32px', hazard: 'none', 'hazard-h': '0px', mesh: 'none', 'mesh-d': 'none', glass: MSC('surface-container-high'), 'glass-blur': 'none',
    nav: MSC('surface-container'), 'nav-border': 'transparent', tile: MSC('surface-container-high'), 'tile-2': MSC('secondary-container'), 'on-tile-2': MSC('on-secondary-container'),
    'tile-3': MSC('tertiary-container'), 'on-tile-3': MSC('on-tertiary-container'), 'r-btn': '9999px', 'r-btn-inner': '8px', 'r-chip': '8px', 'r-field': '16px', 'btn-clip': 'none', 'card-clip': 'none',
    sh: ['cookie12', 'sunny', 'cookie9', 'cookie4', 'clover4', 'sunny', 'pill', 'cookie6', 'soft-burst', 'cookie9', 'sunny'],
    'font-display': "'Roboto Flex','Roboto',sans-serif", 'font-num': "'Roboto Flex','Roboto',sans-serif", 'font-body': "'Roboto Flex','Roboto',sans-serif",
    'num-fvs': "'wdth' 36,'wght' 720,'opsz' 144", 'num-fvs-sm': "'wdth' 60,'wght' 640", 'display-fvs': "'wdth' 100,'wght' 600", 'title-tt': 'none', 'title-ls': '0px',
    spatial: SPR.ed, 'spatial-fast': SPR.es, effects: SPR.xd, 'wavy-d': 'inline', 'flat-d': 'none', anim: 'running', drift: 'none', glow: 'none', 'glow-text': 'none' };
const SH_KEYS = ['avatar', 'avatar-2', 'i1', 'i2', 'i3', 'i4', 'i5', 'i6', 'badge', 'mood', 'mood-2'];
// The drifting mesh: four [r, g, b, a] blobs at these corners, over an optional base layer.
const meshOf = (at, stops, base) => stops.map(([r, gg, b, a], i) => `radial-gradient(${at[i]}, rgba(${r},${gg},${b},${a}) 0, transparent ${base ? 60 : 70}%)`).join(',') + (base ? ',' + base : '');
const MESH_AT = ['42% 52% at 12% 8%', '40% 50% at 88% 4%', '46% 56% at 78% 92%', '40% 48% at 20% 96%'];
const W = a => `rgba(255,255,255,${a})`;
const BIZ_SH = ['circle', 'circle', 'square', 'square', 'square', 'square', 'square', 'square', 'circle', 'circle', 'circle'];
// Glassmorphic Aurora: neutral frosted panes with the light behind them, following the browser's light/dark.
// The sky is one curtain of light in the palette's two accents (auSky): bright along its lower edge, fading upward, drawn once and still.
// P: [accent, second accent, ink, light ink, deep ink] from auroraPal; none is Classic, the original violet.
const AU_CLASSIC = ['#6D5BD0', '#4FACFE', '#1E1B2E', '#B3A6FF', '#5A47BF'];
const SKY_A = .33, skyInk = (x, d) => d ? x : mix(x, '#FFFFFF', .72);
function auSky(d, [a, b]) {
    const E = [[0, 22, .55], [-34, 70, .3], [-90, 110, .2], [-180, 170, .12]], k = d ? .78 : .8, c = x => skyInk(x, d);
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1600 900' preserveAspectRatio='xMidYMin slice'><defs><linearGradient id='g'><stop offset='0' stop-color='${c(b)}' stop-opacity='.25'/><stop offset='.32' stop-color='${c(a)}'/><stop offset='.68' stop-color='${c(b)}'/><stop offset='1' stop-color='${c(a)}' stop-opacity='.35'/></linearGradient>`
        + `<filter id='f' x='-10%' y='-60%' width='120%' height='220%'><feGaussianBlur stdDeviation='26'/></filter></defs><g fill='none' stroke='url(#g)' filter='url(#f)'>`
        + E.map(([y, w, o]) => `<path transform='translate(0 ${y})' d='M-120 300C220 430 470 170 830 236S1380 420 1740 190' stroke-width='${w}' stroke-opacity='${(o * k).toFixed(2)}'/>`).join('') + `</g></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}") center top/cover no-repeat`;
}
const AURORA = (d, P = AU_CLASSIC) => {
    const n = P[2], N = mix('#FFFFFF', n, .06), F = a => d ? rgba(N, a) : W(a), line = d ? W(.12) : rgba(n, .13), cs = d ? '0 0 0 transparent' : `0 1px 2px ${rgba(n, .06)}`, so = "'Sora','Roboto Flex',sans-serif";
    return { page: MSC('surface'), region: 'transparent', 'r-region': '0px', 'r-card': '20px', 'r-hero': '20px', 'r-card-sm': '12px', 'r-btn': '10px', 'r-btn-inner': '4px', 'r-chip': '8px', 'r-field': '10px',
        'mesh-d': 'block', mesh: auSky(d, P), 'glass-blur': 'blur(24px) saturate(130%)', line, 'line-2': d ? W(.26) : rgba(n, .28), card: F(d ? .74 : .7), 'card-border': '1px solid ' + line, 'card-shadow': cs,
        hero: F(.5), 'on-hero': MSC('on-surface'), 'hero-ink': P[d ? 3 : 4], 'hero-shadow': cs, glass: F(.62), nav: F(.62), 'nav-border': line, pop: d ? mix('#FFFFFF', n, .08) : '#FFFFFF', 'pop-shadow': d ? '0 16px 40px rgba(0,0,0,.45)' : `0 12px 32px ${rgba(n, .18)}`,
        tile: d ? W(.055) : rgba(n, .045), 'tile-2': d ? W(.09) : rgba(n, .08), 'on-tile-2': MSC('on-surface'), 'tile-3': d ? W(.1) : rgba(n, .08), 'on-tile-3': MSC('on-surface'), ...(d && { fill: mix('#FFFFFF', P[0], .88), 'on-fill': n }),
        sh: BIZ_SH, 'font-display': so, 'font-num': so, 'num-fvs': 'normal', 'num-fvs-sm': 'normal', 'display-fvs': 'normal', 'title-ls': '-.01em', spatial: SPR.xd, 'spatial-fast': SPR.xf, effects: SPR.xf, 'wavy-d': 'none', 'flat-d': 'inline', anim: 'paused' };
};
// Glassmorphic palettes (Settings › Palette): accent, second accent, ink (the dark neutral). Classic is the
// generated aurora scheme. Roles are derived per light/dark: surfaces from the ink, one accent for what you act on, the second for
// secondary/tertiary, neutral outlines, type held to 4.5:1 (lift).
const AU_PAL = { glacier: ['#4F7CAC', '#7FB7BE', '#1C2530'], sage: ['#6E8B5E', '#C8A35A', '#1E241D'],
    clay: ['#B8613F', '#6F9C9A', '#2A201C'], graphite: ['#7D8592', '#D9A441', '#1D1F23'],
    tide: ['#2E7D83', '#E07A5F', '#14262A'] };
const auPal = p => p.auPalette === 'classic' ? null : AU_PAL[p.auPalette] || AU_PAL.glacier;
const lift = (c, bg, to, k = 4.5) => { for (let i = 0; i < 40 && contrast(c, bg) < k; i++) c = mix(c, to, .9); return c; };
function auroraPal(P0, d) {
    const W = '#FFFFFF', K = '#000000', n = P0[2], acc = calm(P0[0], .6), sec = calm(P0[1], .6), ter = mix(acc, sec, .5), A = SCHEMES['aurora-' + (d ? 'dark' : 'light')].split(' ');
    const t = d ? w => mix(W, n, w) : w => mix(n, W, w), con = t(d ? .05 : .055), sur = d ? n : t(.04);
    const on = d ? t(.92) : mix(n, K, .8), hi = (x, bg) => d ? lift(mix(x, W, .7), bg, W) : lift(x, bg, K), lo = x => d ? mix(x, n, .4) : mix(x, W, .16);
    const pri = d ? hi(acc, con) : lift(lift(acc, sur, K), W, K), sc = lo(sec), tc = lo(ter), pc = lo(acc), onC = x => d ? lift(mix(x, W, .3), lo(x), W) : lift(mix(x, K, .55), lo(x), K);
    const c = { primary: pri, 'on-primary': d ? mix(acc, n, .15) : W, 'primary-container': pc, 'on-primary-container': onC(acc), 'inverse-primary': d ? mix(acc, K, .8) : mix(acc, W, .5),
        secondary: hi(sec, con), 'on-secondary': d ? n : W, 'secondary-container': sc, 'on-secondary-container': onC(sec), tertiary: hi(ter, con), 'on-tertiary': d ? n : W, 'tertiary-container': tc, 'on-tertiary-container': onC(ter),
        surface: sur, 'surface-dim': d ? mix(n, K, .85) : t(.14), 'surface-bright': d ? t(.16) : W, 'surface-container-lowest': d ? mix(n, K, .7) : W, 'surface-container-low': t(d ? .03 : .02), 'surface-container': con,
        'surface-container-high': t(.08), 'surface-container-highest': t(d ? .12 : .11), 'on-surface': on, 'on-surface-variant': lift(d ? t(.62) : t(.75), con, d ? W : K), outline: t(d ? .4 : .5), 'outline-variant': t(d ? .2 : .17),
        'inverse-surface': d ? t(.88) : mix(n, K, .9), 'inverse-on-surface': d ? n : t(.05), scrim: K, shadow: K };
    ROLES.forEach((k, i) => { if (/^(on-)?error/.test(k)) c[k] = A[i]; });
    const st = {}; ST.forEach((k, i) => st[k] = A[ROLES.length + i]);
    const ink = d ? lift(mix(acc, W, .55), con, W) : pri, x = { ink, fill: pri, 'on-fill': c['on-primary'], track: t(d ? .1 : .15), 'state-ink': on, ...AURORA(d, [acc, sec, n, ink, pri]) };
    return { c, st, x, aur: [acc, mix(acc, n, .7), ter, sec, acc, mix(acc, W, .45)] };
}
// Just Business: a ruled timesheet. White sheets on neutral grey, one blue, no shadows on the page, no motion. BIZ_C and BIZ_ST go over the generated scheme.
const SEG = "'Segoe UI','Roboto Flex','Roboto',sans-serif";
const BIZ_C = { primary: '#1565C0', 'primary-container': '#E8EEF6', 'on-primary-container': '#0D3B73', secondary: '#56606F', 'secondary-container': '#ECEEF2', 'on-secondary-container': '#1D2939', tertiary: '#56606F', 'tertiary-container': '#ECEEF2', 'on-tertiary-container': '#1D2939',
    'surface-dim': '#DDE1E7', 'surface-container-low': '#FAFBFC', 'surface-container': '#F4F5F7', 'surface-container-high': '#ECEEF2', 'surface-container-highest': '#E3E6EB', 'on-surface': '#1D2939', 'on-surface-variant': '#56606F', outline: '#858E9C', 'outline-variant': '#DDE1E7', 'inverse-surface': '#1D2939' };
const BIZ_ST = { ok: '#1B7446', tense: '#8A5200', home: '#A3184B' };
const BIZ = { page: '#F4F5F7', region: 'transparent', 'r-region': '0px', line: '#DDE1E7', 'line-2': '#B4BBC6', card: '#FFFFFF', 'card-border': '1px solid #DDE1E7', 'card-shadow': '0 0 0 transparent', 'r-card': '6px', 'r-card-sm': '4px',
    hero: '#FFFFFF', 'on-hero': '#1D2939', 'hero-ink': '#1565C0', 'hero-shadow': '0 0 0 transparent', 'r-hero': '6px', glass: '#FFFFFF', nav: '#FFFFFF', 'nav-border': '#DDE1E7', pop: '#FFFFFF', 'pop-shadow': '0 8px 24px rgba(29,41,57,.16)',
    tile: '#F7F8FA', 'tile-2': '#ECEEF2', 'on-tile-2': '#1D2939', 'tile-3': '#ECEEF2', 'on-tile-3': '#1D2939', track: '#DDE1E7', 'r-btn': '4px', 'r-btn-inner': '3px', 'r-chip': '4px', 'r-field': '4px', sh: BIZ_SH, 'font-display': SEG, 'font-num': SEG, 'font-body': SEG,
    'num-fvs': 'normal', 'num-fvs-sm': 'normal', 'display-fvs': 'normal', spatial: '0ms linear', 'spatial-fast': '0ms linear', effects: '0ms linear', 'wavy-d': 'none', 'flat-d': 'inline', anim: 'paused' };
// Type held to 4.5:1 on the toughest surface it can sit on (Aurora: a tile on the clearest pane over the sky at its brightest, SKY_A), then
// status chips as quiet tints of their own colour. For the two themes above; shell-dev/quiet-contrast.js checks every pairing.
const lay = (v, bg) => { const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(v); return m ? mix('#' + m.slice(1, 4).map(q => (+q).toString(16).padStart(2, '0')).join(''), bg, +m[4]) : v; };
function calmSt(c, st, d, x, P) {
    const to = d ? '#FFFFFF' : '#000000', V = 'on-surface-variant', sky = P ? P.slice(0, 2).map(a => mix(skyInk(a, d), c.surface, SKY_A)).sort((a, b) => contrast(c['on-surface'], a) - contrast(c['on-surface'], b))[0] : x.page, hero = lay(x.hero, sky);
    for (const b of [sky, lay(x['tile-2'], hero), lay(x['tile-2'], x.pop)]) c[V] = lift(c[V], b, to);
    x['hero-ink'] = x.ink = lift(x.ink, lay(x.tile, hero), to); for (const k of ['ok', 'danger', 'low', 'tense', 'void', 'home']) st[k] = lift(lift(st[k], lay(x.card, sky), to), x.pop, to);
    ['ok', 'danger', 'low', 'tense', 'void', 'home'].forEach(k => { const b = mix(st[k], c.surface, d ? .24 : .13), o = lift(mix(st[k], d ? '#FFFFFF' : '#000000', d ? .5 : .7), b, d ? '#FFFFFF' : '#000000');
    st[k + '-container'] = b; st['on-' + k + '-container'] = o; if (k === 'danger') { c['error-container'] = b; c['on-error-container'] = o; } });
}
// Cyberpunk: M3 roles and the HUD's component tokens from the 8 widget colours, one meaning each: Border frames, Highlight is what is
// active or measured (and the main button), Accent the countdown (--x-cd), Panel the page's horizon light, Text all type. Danger is a solid red plate, never a frame.
const CY = ['cyberBgPrimary', 'cyberBgSecondary', 'cyberAccent', 'cyberHighlight', 'cyberPanelTint', 'cyberText', 'cyberGlow', 'cyberBorder'];
const CY_DEF = ['#0a0608', '#160b10', '#fcee0a', '#5ef6ff', '#ff3b4e', '#f6ece8', '#ff3b4e', '#ff3b4e'];
const CY_ST = { ok: '#2BE5A0', low: '#6FC3FF', tense: '#FFB23E', void: '#C09BFF', home: '#FF9ADB' };
// Panel Shape as corner-shape: the shape and its four radii. Borders and shadows follow it, which a clip-path cuts off; without it, the clip.
const BEV = CSS.supports('corner-shape', 'bevel'), CY_CUT = { chamfered: ['bevel', n => `0 ${n}px 0 ${n}px`], notched: ['notch', n => `0 0 ${n}px 0`], stepped: ['notch', n => `0 ${n * .7}px 0 ${n * .7}px`], rounded: ['round', n => n * .8 + 'px'] };
const cyFx = p => /^(perf|full)$/.test(p.cyFx) ? p.cyFx : 'calm', cyCut = p => CY_CUT[p.cyberPanelShape] || CY_CUT.chamfered;
// The page background: a grid floor running to a lit horizon and a few circuit traces, drawn once from the palette.
function cyScene(bg, line, hi, glow) {
    const Y = 610, L = []; for (let i = -16; i <= 16; i++) L.push(`M${800 + i * 34} ${Y}L${800 + i * 250} 900`); for (let k = 0; k <= 9; k++) { const y = (Y + 290 * (k / 9) ** 2.1).toFixed(1); L.push(`M0 ${y}H1600`); }
    const T = ['M0 96H210L250 136H430', 'M0 150H120L176 206V330', 'M1600 84H1380L1330 134H1190', 'M1600 214H1500L1452 262V420', 'M1600 330H1556L1530 356V470'], N = [[430, 136], [176, 330], [1190, 134], [1452, 420], [1530, 470]];
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1600 900' preserveAspectRatio='xMidYMax slice'><defs><linearGradient id='f' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#fff' stop-opacity='.15'/><stop offset='1' stop-color='#fff'/></linearGradient><mask id='m'><rect y='${Y}' width='1600' height='290' fill='url(#f)'/></mask><radialGradient id='g'><stop offset='0' stop-color='${glow}' stop-opacity='.26'/><stop offset='1' stop-color='${glow}' stop-opacity='0'/></radialGradient></defs>`
        + `<ellipse cx='800' cy='${Y}' rx='900' ry='210' fill='url(#g)'/><path d='${L.join('')}' fill='none' stroke='${line}' stroke-opacity='.34' mask='url(#m)'/><path d='M0 ${Y}H1600' stroke='${line}' stroke-opacity='.5'/>`
        + `<g fill='none' stroke='${hi}' stroke-opacity='.28'><path d='${T.join('')}'/></g><g fill='${hi}' fill-opacity='.55'>${N.map(([x, y]) => `<rect x='${x - 3}' y='${y - 3}' width='6' height='6'/>`).join('')}</g></svg>`;
    return `radial-gradient(60% 42% at 86% 0%,${rgba(glow, .16)},transparent 70%),url("data:image/svg+xml,${encodeURIComponent(svg)}") center bottom/cover no-repeat,${bg}`;
}
function cyber(p) {
    const [bg, bg2, acc, hi0, panel, text, glow, border] = CY.map((k, i) => /^#[0-9a-f]{6}$/i.test(p[k]) ? p[k] : CY_DEF[i]), fx = cyFx(p), perf = fx === 'perf', full = fx === 'full';
    const gi = perf ? 0 : Math.max(0, Math.min(1, isFinite(+p.cyberGlowIntensity) ? +p.cyberGlowIntensity : .6)) / .6, W1 = '#FFFFFF', shi = mix(border, bg2, .14), hi = lift(hi0, shi, W1), cd = lift(acc, shi, W1);
    let w = .62, osv; do { osv = mix(text, bg2, w); w += .02; } while (w < 1 && contrast(osv, shi) < 4.6);
    const on = f => contrast(bg, f) >= 4.5 ? bg : contrast(W1, f) > contrast('#000000', f) ? W1 : '#000000', tint = (x, a) => mix(x, bg2, a), type = f => lift(text, f, W1), PL = '#D3122B';
    const c = { primary: hi, 'on-primary': on(hi), 'primary-container': tint(hi, .16), 'on-primary-container': lift(hi, tint(hi, .16), W1), 'inverse-primary': mix(hi, bg, .6),
        secondary: mix(text, bg2, .82), 'on-secondary': bg, 'secondary-container': tint(border, .2), 'on-secondary-container': type(tint(border, .2)), tertiary: lift(mix(hi, text, .4), shi, W1), 'on-tertiary': bg,
        'tertiary-container': tint(text, .14), 'on-tertiary-container': type(tint(text, .14)), error: lift('#FF8A96', shi, W1), 'on-error': '#2A0006', 'error-container': PL, 'on-error-container': W1,
        surface: bg, 'surface-dim': bg, 'surface-bright': tint(border, .22), 'surface-container-lowest': mix(bg, '#000000', .7), 'surface-container-low': mix(bg2, bg, .5), 'surface-container': bg2,
        'surface-container-high': tint(border, .08), 'surface-container-highest': shi, 'on-surface': type(shi), 'on-surface-variant': osv, outline: mix(border, bg, .62), 'outline-variant': mix(border, bg, .3),
        'inverse-surface': text, 'inverse-on-surface': bg, scrim: '#000000', shadow: '#000000' };
    const st = { danger: c.error, 'danger-container': PL, 'on-danger-container': W1 }; for (const k in CY_ST) { const b = mix(CY_ST[k], bg, .16); st[k] = lift(CY_ST[k], shi, W1); st[k + '-container'] = b; st['on-' + k + '-container'] = lift(CY_ST[k], b, W1); }
    const [cs, cut] = cyCut(p), R = n => BEV || cs === 'round' ? cut(n) : '2px', clip = n => BEV || cs === 'round' ? 'none' : `polygon(0 0,calc(100% - ${n}px) 0,100% ${n}px,100% 100%,${n}px 100%,0 calc(100% - ${n}px))`, no = '0 0 0 transparent';
    const x = { cd, cs, ink: hi, fill: hi, 'on-fill': on(hi), track: tint(border, .26), 'state-ink': c['on-surface'], page: bg, region: 'transparent', 'r-region': '0px', card: perf ? bg2 : rgba(bg2, .93),
        'card-border': `1px solid ${rgba(border, .42)}`, 'card-shadow': no, 'r-card': R(16), 'r-card-sm': R(10), 'card-clip': clip(14),
        hero: `linear-gradient(180deg,${rgba(border, .2)},transparent 150px),${bg2}`, 'on-hero': c['on-surface'], 'hero-ink': hi, 'hero-mute': osv, 'hero-shadow': gi ? `0 0 ${Math.round(26 * gi)}px -10px ${rgba(glow, Math.min(1, .8 * gi).toFixed(2))}` : no, 'r-hero': R(22),
        hazard: full ? `repeating-linear-gradient(-45deg,${border} 0 6px,transparent 6px 12px)` : `linear-gradient(90deg,${border} 0 72px,transparent 0)`, 'hazard-h': full ? '6px' : '3px',
        mesh: perf ? 'none' : cyScene(bg, border, hi, panel), 'mesh-d': perf && p.cyBg !== 'image' ? 'none' : 'block', drift: full ? 'atcDrift 36s ease-in-out infinite alternate' : 'none', glass: bg2, 'glass-blur': 'none', nav: bg, 'nav-border': rgba(border, .55),
        tile: tint(border, .1), 'tile-2': c['primary-container'], 'on-tile-2': c['on-primary-container'], 'tile-3': tint(text, .08), 'on-tile-3': c['on-surface'], 'r-btn': R(8), 'r-btn-inner': '0px', 'r-chip': R(6), 'r-field': '0px', 'btn-clip': clip(7),
        anim: full ? 'running' : 'paused', sh: ['gem', 'diamond', 'slanted', 'diamond', 'pixel-circle', 'gem', 'pixel-triangle', 'pentagon', 'burst', 'pixel-circle', 'gem'],
        'font-display': CYD, 'font-num': CYD, 'num-fvs': 'normal', 'num-fvs-sm': 'normal', 'display-fvs': 'normal', 'title-tt': 'none', 'title-ls': '.03em', spatial: SPR.sf, 'spatial-fast': SPR.sf, effects: SPR.xf,
        glow: gi ? `0 0 ${Math.round(12 * gi)}px ${rgba(hi, Math.min(1, .4 * gi).toFixed(2))}` : no, 'glow-text': no };
    return { c, st, x };
}
// LIQUID GLASS (Clear Crystal): sharp see-through slabs, never frosted (Aurora is the frosted one). The edge bends the wallpaper (lgEngine) and
// bright spots behind type are shaded, not blurred. One look whatever the OS scheme. Presets: accent, ink, highlight, then the mesh's deep, mid
// and light, the palette's image (Background › Palette image) and a second accent for status. Custom takes the widget's three colours.
const LG_GH = 'https://raw.githubusercontent.com/', LG_BG = LG_GH + 'script-handler/Custom-Scripts/main/glass-theme-bg/', LG_DL = LG_GH + 'dusklinux/images/main/dark/';
const LG_PAL = { ocean: ['#64B5F6', '#101B2D', '#F4F8FF', '#192A40', '#2A4566', '#A6C8E8', LG_BG + 'ocean-glass.png', '#4DD0C8'], violet: ['#6A50E0', '#140A30', '#F1EDFF', '#3A23A8', '#6B50E2', '#BFB2FB', LG_BG + 'violet-glass.png', '#F0A6CA'],
    graphite: ['#5B616B', '#0D0F12', '#F2F3F5', '#2B2E34', '#4B5059', '#B9BEC6', LG_BG + 'dark-graphite.jpg', '#7FC8D6'], teal: ['#007888', '#03222A', '#E6FBFC', '#056573', '#0F8E9C', '#97DCE0', LG_DL + '0005.jpg', '#FFC38A'],
    green: ['#2F7A5E', '#04140F', '#E4F4EC', '#1B4A3B', '#3F806A', '#9CCDB7', LG_BG + 'green.png', '#E3D27A'], dusk: ['#B05A16', '#10122E', '#FFF3E6', '#1D2A72', '#35499F', '#F4B784', LG_DL + '0003.jpg', '#8FB4FF'] };
const LG_ST = { ok: '#7FE0B4', danger: '#FF9DA8', low: '#9CC4FF', tense: '#FFC68C', void: '#C9B8FF', home: '#FFB1C8' };
const LG_KEYS = ['lgPalette', 'lgAccent', 'lgInk', 'lgHi', 'lgBg', 'lgBgUrl'];
// Squircle corners where the browser has them, tighter round ones elsewhere (the engine draws the same curve).
const SQC = CSS.supports('corner-shape', 'squircle'), LGR = n => (SQC ? n : Math.round(n * .7)) + 'px', SQ = (n, i = '!important') => `border-radius:${LGR(n)}${i}${SQC ? ';corner-shape:squircle' + i : ''}`;
// The brightest the shaded glass gets over pure white (the shader's l' = T(1-e^(-l/T)), T = .36): every text colour is lifted to 4.5:1 on it.
const LG_CAP = '#565656';
const lgPal = p => { const b = LG_PAL[p.lgPalette] || LG_PAL.violet; if (p.lgPalette !== 'custom') return b;
    const [acc, ink, hi] = ['lgAccent', 'lgInk', 'lgHi'].map((k, i) => /^#[0-9a-f]{6}$/i.test(p[k]) ? p[k] : b[i]); return [acc, ink, hi, mix(acc, ink, .6), acc, mix(acc, '#FFFFFF', .55), '', mix(acc, hi, .45)]; };
// Restraint: glass and outlines are neutral, main buttons white, the accent only tints numbers and the shade, the second accent is status.
function liquid(p) {
    const [acc, ink0, hi, deep0, mid0, light, img, sec0] = lgPal(p), onImg = p.lgBg !== 'mesh' && !!((p.lgBg === 'image' && p.lgBgUrl) || img), up = c => lift(c, LG_CAP, '#FFFFFF', 4.6), dark = c => { while (lum(c) > .02) c = mix(c, '#000000', .85); return c; }; // a light Custom tint would wash the type out
    const ink = dark(calm(ink0, .5)), deep = calm(deep0, .45), mid = calm(mid0, .4), bg = mix(deep, ink, .3), pri = up(mix(acc, '#FFFFFF', .45)), osv = mix('#FFFFFF', ink, .88), sec = up(sec0), warm = up(LG_ST.tense), bad = up(LG_ST.danger), see = rgba(ink, onImg ? .7 : .4);
    const c = { primary: pri, 'on-primary': ink, 'primary-container': mix(acc, ink, .5), 'on-primary-container': hi, 'inverse-primary': acc,
        secondary: sec, 'on-secondary': ink, 'secondary-container': mix(mid, ink, .35), 'on-secondary-container': hi, tertiary: warm, 'on-tertiary': ink,
        'tertiary-container': mix(warm, ink, .3), 'on-tertiary-container': '#FFF1D6', error: bad, 'on-error': ink, 'error-container': mix(bad, ink, .3), 'on-error-container': '#FFE0E3',
        surface: bg, 'surface-dim': bg, 'surface-bright': mix(mid, ink, .35), 'surface-container-lowest': ink, 'surface-container-low': mix(deep, ink, .2), 'surface-container': mix(deep, ink, .3),
        'surface-container-high': mix(deep, ink, .4), 'surface-container-highest': mix(mid, ink, .4), 'on-surface': '#FFFFFF', 'on-surface-variant': osv, outline: calm(mix(hi, ink, .45), .2),
        'outline-variant': W(.16), 'inverse-surface': hi, 'inverse-on-surface': ink, scrim: '#000000', shadow: '#000000' };
    const st = {}; for (const k in LG_ST) { const v = up(LG_ST[k]); st[k] = v; st[k + '-container'] = mix(LG_ST[k], ink, .28); st['on-' + k + '-container'] = mix(LG_ST[k], '#FFFFFF', .45); }
    const x = { ink: pri, fill: '#FFFFFF', 'on-fill': mix(ink, '#000000', .8), 'lg-acc': acc, track: W(.2), 'state-ink': '#FFFFFF', page: bg, region: 'transparent', 'r-region': '0px',
        card: see, 'card-border': `1px solid ${W(.16)}`, 'card-shadow': 'var(--lg-line),var(--lg-drop)', 'r-card': LGR(32), 'r-card-sm': LGR(20), hero: see, 'on-hero': '#FFFFFF', 'hero-ink': hi, 'hero-shadow': 'var(--lg-line),var(--lg-drop)', 'r-hero': LGR(32),
        mesh: meshOf(MESH_AT, [[...hex(acc), .3], [...hex(sec0), .16], [...hex(light), .12], [...hex(acc), .14]], `linear-gradient(160deg,${mix(deep, ink, .5)},${ink})`), 'mesh-d': 'block',
        glass: see, 'glass-blur': 'none', pop: dark(calm(mix(deep, ink, .16), .38)), nav: see, 'nav-border': W(.16),
        tile: W(.07), 'tile-2': W(.1), 'on-tile-2': '#FFFFFF', 'tile-3': W(.1), 'on-tile-3': sec, 'r-btn': LGR(16), 'r-btn-inner': LGR(12), 'r-chip': LGR(12), 'r-field': LGR(16),
        sh: Array(11).fill('circle'), 'font-display': "'Sora','Roboto Flex',sans-serif", 'font-num': "'Sora','Roboto Flex',sans-serif", 'num-fvs': 'normal', 'num-fvs-sm': 'normal', 'display-fvs': 'normal', 'title-ls': '-.01em',
        spatial: SPR.ss, 'spatial-fast': SPR.sd, effects: SPR.xs, drift: 'atcDrift 36s ease-in-out infinite alternate' };
    return { c, st, x };
}
// MATERIAL YOU dynamic colour: a compact port of Material Color Utilities (Apache-2.0): CAM16/HCT, tonal palettes and the 2025
// color spec (Pixel's Neutral, Soft, Bright, Bold; three contrast levels). A seed (swatch, custom or the Desk Card image) → 5 key colours → palettes → every M3 role.
const VC = (() => { const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, w = [95.047, 100, 108.883];
    const M = [[.401288, .650173, -.051461], [-.250268, 1.204414, .045854], [-.002079, .048952, .953127]], dot = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
    const La = 200 / Math.PI * 18.418651851244416 / 100, d = Math.min(1, Math.max(0, 1 - Math.exp((-La - 42) / 92) / 3.6)), wR = dot(M, w), D = wR.map(x => d * 100 / x + 1 - d);
    const k = 1 / (5 * La + 1), fl = k ** 4 * La + .1 * (1 - k ** 4) ** 2 * Math.cbrt(5 * La), n = .18418651851244416, z = 1.48 + Math.sqrt(n), nbb = .725 / n ** .2;
    const ad = x => { const f = (fl * Math.abs(x) / 100) ** .42; return Math.sign(x) * 400 * f / (f + 27.13); }, A = wR.map((x, i) => ad(x * D[i]));
    return { lin, M, D, fl, n, z, nbb, aw: (2 * A[0] + A[1] + .05 * A[2]) * nbb, ad, c: .69 }; })();
const yOfL = l => { const f = (l + 16) / 116; return 100 * (f ** 3 > 216 / 24389 ? f ** 3 : (116 * f - 16) / (24389 / 27)); };
const lOfY = y => { y /= 100; return 116 * (y > 216 / 24389 ? Math.cbrt(y) : (24389 / 27 * y + 16) / 116) - 16; };
// hex → [hue, chroma, tone]
function hctOf(h) {
    const L = hex(h).map(VC.lin).map(v => v * 100), X = [.41233895 * L[0] + .35762064 * L[1] + .18051042 * L[2], .2126 * L[0] + .7152 * L[1] + .0722 * L[2], .01932141 * L[0] + .11916382 * L[1] + .95034478 * L[2]];
    const [r, g, b] = VC.M.map((m, i) => VC.ad((m[0] * X[0] + m[1] * X[1] + m[2] * X[2]) * VC.D[i])), a = (11 * r - 12 * g + b) / 11, bb = (r + g - 2 * b) / 9;
    const hu = (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360, J = 100 * ((40 * r + 20 * g + b) / 20 * VC.nbb / VC.aw) ** (VC.c * VC.z);
    const t = 50000 / 13 * .25 * (Math.cos((hu < 20.14 ? hu + 360 : hu) * Math.PI / 180 + 2) + 3.8) * VC.nbb * Math.hypot(a, bb) / ((20 * r + 20 * g + 21 * b) / 20 + .305);
    return [hu, t ** .9 * (1.64 - .29 ** VC.n) ** .73 * Math.sqrt(J / 100), lOfY(X[1])];
}
// J, C, h → linear sRGB ×100, unclamped
function jch(J, C, h) {
    const t = (C && J ? C / Math.sqrt(J / 100) / (1.64 - .29 ** VC.n) ** .73 : 0) ** (1 / .9), r = h * Math.PI / 180, e = .25 * (Math.cos(r + 2) + 3.8);
    const p2 = VC.aw * (J / 100) ** (1 / VC.c / VC.z) / VC.nbb, g = 23 * (p2 + .305) * t / (23 * 50000 / 13 * e * VC.nbb + 11 * t * Math.cos(r) + 108 * t * Math.sin(r));
    const a = g * Math.cos(r), b = g * Math.sin(r), F = [460 * p2 + 451 * a + 288 * b, 460 * p2 - 891 * a - 261 * b, 460 * p2 - 220 * a - 6300 * b].map((x, i) => { x /= 1403;
        return Math.sign(x) * 100 / VC.fl * Math.max(0, 27.13 * Math.abs(x) / (400 - Math.abs(x))) ** (1 / .42) / VC.D[i]; });
    const X = [1.86206786 * F[0] - 1.01125463 * F[1] + .14918677 * F[2], .38752654 * F[0] + .62144744 * F[1] - .00897398 * F[2], -.0158415 * F[0] - .03412294 * F[1] + 1.04996444 * F[2]];
    return [[3.2413774792388685, -1.5376652402851851, -.49885366846268053], [-.9691452513005321, 1.8758853451067872, .04156585616912061], [.05562093689691305, -.20395524564742123, 1.0571799111220335]].map(m => m[0] * X[0] + m[1] * X[1] + m[2] * X[2]);
}
const rgbHex = L => '#' + L.map(v => Math.round(255 * Math.min(1, Math.max(0, (v /= 100) <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055))).toString(16).padStart(2, '0')).join('').toUpperCase();
// HCT → hex: J found for the tone, chroma lowered until in gamut
function hctHex(h, c, t) {
    if (t <= .5) return '#000000'; if (t >= 99.5) return '#FFFFFF';
    const Y = yOfL(t), atJ = C => { let lo = 0, hi = 100, L; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; L = jch(m, C, h); (.2126 * L[0] + .7152 * L[1] + .0722 * L[2] < Y ? lo = m : hi = m); } return L; };
    const ok = L => L.every(v => v > -.01 && v < 100.01); let L = atJ(c); if (ok(L)) return rgbHex(L);
    let lo = 0, hi = c, best = atJ(0); for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2, x = atJ(m); if (ok(x)) { lo = m; best = x; } else hi = m; }
    return rgbHex(best);
}
const tpal = (h, c) => { const m = {}; h = (h % 360 + 360) % 360; const f = (t, k = 1) => m[t + '|' + k] || (m[t + '|' + k] = hctHex(h, c * k, t)); f.h = h; f.c = c; return f; };
const rot = (h, B, A) => { for (let i = 0; i < B.length - 1; i++) if (B[i] <= h && h < B[i + 1]) return (h + A[i] + 360) % 360; return h; };
const within = (h, a, b) => h >= a && h < b, isYel = h => within(h, 105, 125), isCyan = h => within(h, 170, 207);
// The four Pixel intensities as the 2025 spec's palettes (Neutral, Tonal Spot, Vibrant, Expressive): [hue, chroma] of primary, secondary,
// tertiary, neutral, error, then the neutral's chroma ×: container-low, container, high, highest, dim, bright (dark), text.
const MY_VAR = {
    neutral: (h, d) => [[h, within(h, 250, 270) ? 12 : 8], [h, within(h, 250, 270) ? 6 : 4], [rot(h, [0, 38, 105, 161, 204, 278, 333, 360], [-32, 26, 10, -39, 24, -15, -32]), 20], [h, 1.4], 50, [1.3, 1.6, 1.9, 2.2, 2.5, 2.5, 2.2]],
    soft: (h, d) => [[h, d ? 26 : 32], [h, 16], [rot(h, [0, 20, 71, 161, 333, 360], [-40, 48, -32, 40, -32]), 28], [h, 5], 60, [1.25, 1.4, 1.5, 1.7, 1.7, 1.7, 1.7]],
    bright: (h, d) => { const V = [0, 38, 105, 140, 333, 360], A = [-14, 10, -14, 10, -14]; return [[h, 74], [rot(h, V, A), 56], [rot(h, [0, 38, 71, 105, 140, 161, 253, 333, 360], [-72, 35, 24, -24, 62, 50, 62, -72]), 56], [rot(h, V, A), 28], 80, [1.08, 1.15, 1.22, 1.29, 1.36, 1.36, 1]]; },
    bold: (h, d) => { const B = [0, 105, 140, 204, 253, 278, 300, 333, 360], n = rot(h, [0, 71, 124, 253, 278, 300, 360], [10, 0, 10, 0, 10, 0]), y = isYel(n);
        return [[h, d ? 36 : 48], [rot(h, B, [-160, 155, -100, 96, -96, -156, -165, -160]), d ? 16 : 24], [rot(h, B, [-165, 160, -105, 101, -101, -160, -170, -165]), 48], [n, d ? (y ? 6 : 14) : 18], 64, y ? [1.3, 1.6, 1.95, 2.3, 2.7, 2.7, d ? 3 : 2.3] : [1.15, 1.3, 1.45, 1.6, 1.75, 1.75, 1.6]]; } };
const styleOf = s => MY_VAR[s] ? s : 'soft';
// Contrast ratio of two tones; fgT: the tone at ratio k on bg, lighter on dark grounds, darker on light ones, the better of the two when neither reaches it.
const tcon = (a, b) => { const x = yOfL(a), y = yOfL(b); return (Math.max(x, y) + 5) / (Math.min(x, y) + 5); };
const fgT = (bg, k) => { const y = yOfL(bg), lY = k * (y + 5) - 5, dY = (y + 5) / k - 5, l = lY > 100 ? 100 : Math.min(100, lOfY(lY) + .4), dk = dY < 0 ? 0 : Math.max(0, lOfY(dY) - .4), lr = tcon(l, bg), dr = tcon(dk, bg);
    return Math.round(bg) < 60 ? (lr >= k || lr >= dr || Math.abs(lr - dr) < .1 && lr < k && dr < k ? l : dk) : dr >= k || dr >= lr ? dk : l; };
// The tone where a palette reaches its chroma, from white down (tMax) or black up (tMin)
const tSeek = {}, seek = (p, down) => { const K = p.h.toFixed(2) + '|' + p.c + down; if (tSeek[K] !== undefined) return tSeek[K]; let t = down ? 100 : 0, best = t, bc = 0;
    for (; t >= 0 && t <= 100; t += down ? -1 : 1) { const c = hctOf(p(t))[1]; if (c > bc) { bc = c; best = t; } if (bc >= p.c - .05) break; } return tSeek[K] = best; };
const clampT = (v, a, b) => Math.min(b, Math.max(a, v)), tMax = (p, a = 0, b = 100) => clampT(seek(p, true), a, b), tMin = (p, a = 0, b = 100) => clampT(seek(p, false), a, b);
// Contrast curves by default ratio: Standard, Medium, High
const CURVE = { 1.5: [1.5, 3, 5.5], 3: [3, 4.5, 7], 4.5: [4.5, 7, 11], 6: [6, 7, 11], 7: [7, 11, 21], 9: [9, 11, 21], 11: [11, 21, 21] };
// Blend.harmonize: a status colour's hue turned toward the seed, at most 15°
const harm = (a, s) => { const d = 180 - Math.abs(Math.abs(a[0] - s[0]) - 180), r = Math.min(d / 2, 15) * (((s[0] - a[0]) % 360 + 360) % 360 <= 180 ? 1 : -1); return [(a[0] + r + 360) % 360, a[1]]; };
const MY_ST = { ok: '#1E8A5A', low: '#1F5FBF', tense: '#9A5200', void: '#5B3FB8', home: '#B0164E' };
// seed, intensity, dark, contrast level 0 | 1 | 2 → every role (material-color-utilities ColorSpec2025, phone)
function m3Scheme(seed, style, d, lv = 0) {
    const s = hctOf(seed), v = styleOf(style), h = s[0], [Pp, Sp, Tp, Np, ec, M] = MY_VAR[v](h, d), P = tpal(...Pp), S = tpal(...Sp), Q = tpal(...Tp), N = tpal(...Np), E = tpal([12, 22, 32, 12, 22, 32, 22, 12][[3, 13, 23, 33, 43, 153, 273, 361].findIndex(x => h < x)], ec);
    const vib = v === 'bright', bold = v === 'bold', neu = v === 'neutral', y = isYel(N.h), cy = isCyan(P.h), T = (l, k) => d ? k : l, c = {}, W = (a, b, e) => y ? a : vib ? b : e;
    const hs = T(W(90, 85, 87), 18), ratio = k => CURVE[k][lv], bgFix = t => t >= 57 ? Math.max(65, t) : Math.min(49, t);
    const at = (t, bg, k) => tcon(bg, t) >= ratio(k) ? t : fgT(bg, ratio(k));
    // An accent and its container: the container may move for contrast, the accent stays 5 tones off it (darker in light, lighter in dark).
    const grp = (n, p, a, b, onK = 6) => { const ct = lv ? bgFix(at(b, hs, 1.5)) : b, t = bgFix(at(d ? Math.max(a, Math.min(100, ct + 5)) : Math.min(a, Math.max(0, ct - 5)), hs, 4.5));
        c[n] = p(t); c['on-' + n] = p(fgT(t, ratio(6))); c[n + '-container'] = p(ct); c['on-' + n + '-container'] = p(fgT(ct, ratio(onK))); return ct; };
    const ct = grp('primary', P, neu ? T(40, 80) : v === 'soft' ? T(tMax(P), 80) : bold ? tMax(P, 0, d ? (cy ? 88 : 98) : isYel(P.h) ? 25 : 98) : tMax(P, 0, cy ? 88 : 98),
        neu ? T(90, 30) : v === 'soft' ? (d ? tMin(P, 35, 93) : tMax(P, 0, 90)) : bold ? (d ? tMin(P, 30, 93) : tMax(P, 78, cy ? 88 : 90)) : d ? tMin(P, 66, 93) : tMax(P, 66, cy ? 88 : 93));
    grp('secondary', S, neu ? (d ? tMin(S, 0, 98) : tMax(S)) : vib ? tMax(S, 0, T(98, 90)) : d ? 80 : tMax(S), vib ? (d ? tMin(S, 30, 40) : tMax(S, 84, 90)) : bold ? (d ? 15 : tMax(S, 90, 95)) : T(90, 25));
    const qc = isCyan(Q.h); grp('tertiary', Q, vib || bold ? tMax(Q, 0, qc ? 88 : T(100, 98)) : tMax(Q, 0, T(100, 98)), neu ? tMax(Q, 0, T(96, 93)) : v === 'soft' ? tMax(Q, 0, T(100, 93)) : bold ? tMax(Q, 75, qc ? 88 : T(100, 93)) : tMax(Q, T(72, 0), T(100, 93)));
    grp('error', E, d ? tMin(E, 0, 98) : tMax(E), d ? tMin(E, 30, 93) : tMax(E, 0, 90), 4.5);
    [['surface', W(99, 97, 98), 4, 1], ['surface-dim', hs, 4, T(M[4], 1)], ['surface-bright', W(99, 97, 98), 18, T(1, M[5])], ['surface-container-lowest', 100, 0, 1], ['surface-container-low', W(98, 95, 96), 6, M[0]], ['surface-container', W(96, 92, 94), 9, M[1]],
        ['surface-container-high', W(94, 90, 92), 12, M[2]], ['surface-container-highest', W(92, 88, 90), 15, M[3]], ['inverse-surface', 4, 98, 1]].forEach(([k, l, x, m]) => c[k] = N(T(l, x), m));
    c['on-surface'] = N(vib ? at(tMax(tpal(N.h, N.c * 1.1)), hs, T(9, 11)) : fgT(hs, ratio(T(9, 11))), M[6]);
    [['on-surface-variant', T(4.5, 6)], ['outline', 3], ['outline-variant', 1.5]].forEach(([k, r]) => c[k] = N(fgT(hs, ratio(r)), M[6]));
    c['inverse-on-surface'] = N(fgT(T(4, 98), ratio(7))); c['inverse-primary'] = P(at(tMax(P), T(4, 98), 6)); c.scrim = c.shadow = '#000000';
    const st = { danger: c.error, 'danger-container': c['error-container'], 'on-danger-container': c['on-error-container'] };
    for (const k in MY_ST) { const p = tpal(...harm(hctOf(MY_ST[k]), s)), b = T(87, 25); st[k] = p(at(T(40, 80), hs, 4.5)); st[k + '-container'] = p(b); st['on-' + k + '-container'] = p(fgT(b, ratio(7))); }
    // On the hero (primary-container): tiles step away from its ink, muted text and status colours stay on the ink's side.
    const hi = fgT(ct, ratio(6)), dn = hi < ct, ht = fgT(ct, ratio(4.5)), hm = ht < ct === dn ? ht : hi, hero = { 'hero-tile': P(clampT(ct + (dn ? 6 : -6), 0, 100)), 'hero-mute': P(hm), 'hero-danger': E(hm) };
    for (const k in MY_ST) hero['hero-' + k] = tpal(...harm(hctOf(MY_ST[k]), s))(hm);
    return { c, st, x: { ink: c.primary, fill: c.primary, 'on-fill': c['on-primary'], track: c['secondary-container'], 'state-ink': c['on-surface'], ...hero } };
}
// Desk Card image → up to four seeds, as Android's wallpaper picker: a hue histogram scored like MCU Score (share in ±14°, chroma toward 48),
// then the best that sit furthest apart in hue (90° down to 15°)
function seedsFromImage(img) {
    const cv = D.createElement('canvas'), n = cv.width = cv.height = 112, g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, n, n);
    const px = g.getImageData(0, 0, n, n).data, bins = Array.from({ length: 360 }, () => [0, 0, 0]); let tot = 0;
    for (let i = 0; i < px.length; i += 12) { if (px[i + 3] < 250) continue; const [h, c, t] = hctOf('#' + [px[i], px[i + 1], px[i + 2]].map(v => v.toString(16).padStart(2, '0')).join('')), b = bins[Math.floor(h) % 360]; b[0]++; b[1] += c; b[2] += t; tot++; }
    const list = bins.map(([k, c, t], h) => { if (!k) return null; c /= k; let w = 0; for (let j = -14; j <= 14; j++) w += bins[(h + j + 360) % 360][0]; const p = w / tot; return c < 5 || p <= .01 ? null : { h, sc: p * 70 + (c - 48) * (c < 48 ? .1 : .3), hex: hctHex(h + .5, c, clampT(t / k, 30, 70)) }; }).filter(Boolean).sort((a, b) => b.sc - a.sc);
    let out = []; for (let gap = 90; gap >= 15 && out.length < 4; gap--) { out = []; for (const x of list) if (out.length < 4 && out.every(o => 180 - Math.abs(Math.abs(o.h - x.h) - 180) >= gap)) out.push(x); }
    return out.map(x => x.hex);
}
const FONT = { my: 'family=Google+Sans+Flex:opsz,wght,ROND@6..144,400..800,0..100', aurora: 'family=Roboto+Flex:opsz,wdth,wght@8..144,25..151,100..1000&family=Sora:wght@400;500;600;700',
    cyber: 'family=Roboto+Flex:opsz,wdth,wght@8..144,25..151,100..1000&family=Oxanium:wght@500..800&family=Rajdhani:wght@500;600;700&family=Chakra+Petch:wght@500;600;700&family=Share+Tech+Mono' }; // the last two: the games
FONT.lg = FONT.aurora;
// Material You seeds (Settings › Colour): swatches, Custom (mySeed), or one of the Desk Card image's four (atcMySeedImg).
const MY_SEEDS = { blue: '#1A73E8', purple: '#7E57C2', teal: '#009688', green: '#43A047', amber: '#F9A825', red: '#E53935', pink: '#D81B60' };
const okHex = v => /^#[0-9a-f]{6}$/i.test(v || ''), myHexes = () => (lsJSON('atcMySeedImg').hexes || []).filter(okHex), MC = matchMedia('(prefers-contrast: more)');
const mySeedOf = p => { const n = /^image([2-4]?)$/.exec(p.myColor), x = n && myHexes(); return MY_SEEDS[p.myColor] || (x && (x[(+n[1] || 1) - 1] || x[0])) || (okHex(p.mySeed) ? p.mySeed : MY_SEEDS.blue); };
const myLevel = p => ({ medium: 1, high: 2 })[p.myContrast] || (MC.matches ? 2 : 0); // Standard follows the OS "more contrast" setting
// Material's component tokens over DEF: tinted layers, softer corners, Google Sans Flex with its rounded axis.
const MYF = "'Google Sans Flex','Roboto Flex',Roboto,system-ui,sans-serif";
const MYX = { tile: MSC('surface-container-highest'), 'hero-ink': MSC('on-primary-container'), 'r-hero': '36px', 'r-card': '28px', 'r-chip': '12px', 'r-field': '28px', 'font-display': MYF, 'font-num': MYF, 'font-body': MYF,
    'num-fvs': "'ROND' 100", 'num-fvs-sm': "'ROND' 100", 'display-fvs': "'ROND' 60" };
// The active family's tokens on <html>; rebuilt only when the theme, the browser scheme, a cyber colour or the Material seed changes.
let tokKey = '', isDark = false;
function tokens() {
    const p = P(), fam = famOf(p.displayTheme), myd = fam === 'my' ? { light: 0, dark: 1 }[p.myMode] : undefined, seed = fam === 'my' && mySeedOf(p);
    const dark = fam === 'cyber' || fam === 'lg' || (fam !== 'biz' && (myd === undefined ? MQ.matches : !!myd));
    const key = fam + dark + (fam === 'cyber' ? CY.map(k => p[k]).join() + [p.cyberGlowIntensity, cyFx(p), p.cyberPanelShape, p.cyBg] : fam === 'lg' ? LG_KEYS.map(k => p[k]).join() : fam === 'aurora' ? p.auPalette : seed ? seed + p.myStyle + myLevel(p) : '');
    if (key === tokKey) return dark; tokKey = key;
    let c = {}, st = {}, x, aur = null; const ap = fam === 'aurora' && auPal(p);
    if (fam === 'cyber' || fam === 'lg') ({ c, st, x } = (fam === 'lg' ? liquid : cyber)(p));
    else if (seed) { ({ c, st, x } = m3Scheme(seed, p.myStyle, dark, myLevel(p))); x = { ...x, ...MYX }; }
    else if (ap) ({ c, st, x, aur } = auroraPal(ap, dark));
    else { const v = SCHEMES[fam + '-' + (dark ? 'dark' : 'light')].split(' '); ROLES.forEach((r, i) => c[r] = v[i]); ST.forEach((r, i) => st[r] = v[ROLES.length + i]);
        const [ink, fill, onFill, track] = v.slice(ROLES.length + ST.length); x = { ink, fill, 'on-fill': onFill, track, 'state-ink': c['on-surface'], ...(fam === 'aurora' ? AURORA(dark) : fam === 'biz' ? BIZ : {}) }; }
    if (fam === 'biz') { Object.assign(c, BIZ_C); Object.assign(st, BIZ_ST); x['state-ink'] = c['on-surface']; } if (fam === 'biz' || fam === 'aurora') calmSt(c, st, dark, x, fam === 'aurora' && (ap ? ap.slice(0, 2).map(h => calm(h, .6)) : AU_CLASSIC));
    const t = { ...DEF, ...x };
    const vars = Object.entries(c).map(([k, v]) => `--md-sys-color-${k}:${v}`).concat(Object.entries(st).map(([k, v]) => `--x-${k}:${v}`),
        Object.entries(t).filter(([k]) => k !== 'sh').map(([k, v]) => `--x-${k}:${v}`), t.sh.map((n, i) => `--x-sh-${SH_KEYS[i]}:${sh(n, /^(biz|lg|aurora)$/.test(fam) && fam)}`), [`--x-wave:${WAVE}`, `--x-map:${fam === 'cyber' ? 'grayscale(.85) brightness(.62) contrast(1.25)' : mapFilter(c.primary)}`]);
    // A palette also recolours what still reads --aurora-* (the games).
    style('atc-x-tokens', `html{${vars.join(';')}}` + (aur ? `:root:root{${aur.map((v, i) => `--aurora-${i + 1}:${v}`).join(';')}}` : ''));
    H.dataset.xFam = fam; H.toggleAttribute('data-x-glass', fam === 'lg' || fam === 'aurora'); H.toggleAttribute('data-x-dark', dark); isDark = dark;
    let f = D.getElementById('atc-x-fonts'); const href = FONT[fam] && 'https://fonts.googleapis.com/css2?' + FONT[fam] + '&display=swap';
    if (!href) { if (f) f.remove(); } else { if (!f) { f = D.createElement('link'); f.id = 'atc-x-fonts'; f.rel = 'stylesheet'; D.head.appendChild(f); } if (f.getAttribute('href') !== href) f.href = href; }
    return dark;
}

// RING (M3 circular progress): outer = Actual ÷ shift with the track gap and round ends, inner = Active ÷ shift (one scale: the gap is idle time).
// While checked in the outer arc is wavy: a static conic mask over a spinning wave, so the turn is a composited transform.
const RS = s => s <= 28 ? { t: 3, amp: 0, gap: 3, inner: 0 } : s <= 72 ? { t: 5, amp: 1.1, wl: 18, gap: 4, inner: 4, rg: 3 } : { t: 8, amp: 1.6, wl: 26, gap: 5, inner: 6, rg: 5 };
const WAVES = {};
const wavePath = (s, r, amp, n) => WAVES[s] || (WAVES[s] = Array.from({ length: 181 }, (_, i) => { const a = i / 180 * 2 * Math.PI, rr = r + amp * Math.sin(n * a); return (i ? 'L' : 'M') + (s / 2 + rr * Math.cos(a)).toFixed(2) + ',' + (s / 2 + rr * Math.sin(a)).toFixed(2); }).join('') + 'Z');
const ring = s => `<div class="atc-r" data-rs="${s}" style="--rs:${s}px" role="progressbar" aria-valuemin="0" aria-valuemax="100"></div>`;
function ringHTML(s, st, pO, pI) {
    const S = RS(s), c = s / 2, rO = c - S.t / 2 - S.amp, empty = /none|error|wait/.test(st), rot = `transform="rotate(-90 ${c} ${c})"`;
    if (empty) pO = pI = 0;
    let o = '';
    const arc = (r, t, p, k) => {
        const C = 2 * Math.PI * r, g = S.gap, base = `cx="${c}" cy="${c}" r="${r.toFixed(2)}" stroke-width="${t}" ${rot}`;
        if (p < 1) { const tl = p === 0 ? C : C * (1 - p) - 2 * g - t;
            if (tl > 0) o += `<circle class="tr" ${base} ${p ? `stroke-linecap="round" stroke-dasharray="${tl.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-(C * p + g + t / 2)).toFixed(2)}"` : st === 'error' ? 'stroke-dasharray="2 5"' : ''}/>`; }
        if (p > 0) o += `<circle class="${k}" ${base} stroke-linecap="${p < 1 ? 'round' : 'butt'}" stroke-dasharray="${Math.max(C * p - (p < 1 ? t : 0), .01).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${p < 1 ? -t / 2 : 0}"/>`;
    };
    arc(rO, S.t, pO, 'fo');
    if (S.inner) arc(rO - S.t / 2 - S.amp - S.rg - S.inner / 2, S.inner, pI, 'fi');
    if (s >= 100) o += `<text class="v" x="${c}" y="${c + (st === 'none' ? 9 : 6)}">${empty ? '—' : Math.round(pI * 100) + '%'}</text>` + (empty ? '' : `<text class="l" x="${c}" y="${c + 22}">active</text>`);
    const wv = S.amp && pO > 0 ? `<div class="atc-r-wv" style="--rp:${(pO * 100).toFixed(2)}%"><svg viewBox="0 0 ${s} ${s}"><path d="${wavePath(s, rO, S.amp, Math.max(6, Math.round(2 * Math.PI * rO / S.wl)))}" stroke-width="${S.t}"/></svg></div>` : '';
    return `<svg viewBox="0 0 ${s} ${s}">${o}</svg>${wv}`;
}

const ICON = { // Material icons, 24px
    palette: 'M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 9 6.5 9 8 9.67 8 10.5 7.33 12 6.5 12zm3-4C8.67 8 8 7.33 8 6.5S8.67 5 9.5 5s1.5.67 1.5 1.5S10.33 8 9.5 8zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 5 14.5 5s1.5.67 1.5 1.5S15.33 8 14.5 8zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 9 17.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z',
    image: 'M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z',
    search: 'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14',
    vis: 'M12 6c3.79 0 7.17 2.13 8.82 5.5C19.17 14.87 15.79 17 12 17s-7.17-2.13-8.82-5.5C4.83 8.13 8.21 6 12 6m0-2C7 4 2.73 7.11 1 11.5 2.73 15.89 7 19 12 19s9.27-3.11 11-7.5C21.27 7.11 17 4 12 4zm0 5c1.38 0 2.5 1.12 2.5 2.5S13.38 14 12 14s-2.5-1.12-2.5-2.5S10.62 9 12 9m0-2c-2.48 0-4.5 2.02-4.5 4.5S9.52 16 12 16s4.5-2.02 4.5-4.5S14.48 7 12 7z',
    visoff: 'M12 6c3.79 0 7.17 2.13 8.82 5.5-.59 1.22-1.42 2.27-2.41 3.12l1.41 1.41c1.39-1.23 2.49-2.77 3.18-4.53C21.27 7.11 17 4 12 4c-1.27 0-2.49.2-3.64.57l1.65 1.65C10.66 6.09 11.32 6 12 6zm-1.07 1.14L13 9.21c.57.25 1.03.71 1.28 1.28l2.07 2.07c.08-.34.14-.7.14-1.07C16.5 9.01 14.48 7 12 7c-.37 0-.72.05-1.07.14zM2.01 3.87l2.68 2.68C3.06 7.83 1.77 9.53 1 11.5 2.73 15.89 7 19 12 19c1.52 0 2.98-.29 4.32-.82l3.42 3.42 1.41-1.41L3.42 2.45 2.01 3.87zm7.5 7.5l2.61 2.61c-.04.01-.08.02-.12.02-1.38 0-2.5-1.12-2.5-2.5 0-.05.01-.08.01-.13zm-3.4-3.4l1.75 1.75c-.23.55-.36 1.15-.36 1.78 0 2.48 2.02 4.5 4.5 4.5.63 0 1.23-.13 1.77-.36l.98.98c-.88.24-1.8.38-2.75.38-3.79 0-7.17-2.13-8.82-5.5.7-1.43 1.72-2.61 2.93-3.53z',
    info: 'M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
    lock: 'M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zM9 6c0-1.66 1.34-3 3-3s3 1.34 3 3v2H9V6zm9 14H6V10h12v10zm-6-3c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z',
    down: 'M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z',
    event: 'M16.53 11.06 15.47 10l-4.88 4.88-2.12-2.12-1.06 1.06L10.59 17l5.94-5.94zM19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z',
    verified: 'm23 12-2.44-2.79.34-3.69-3.61-.82-1.89-3.2L12 2.96 8.6 1.54 6.71 4.73l-3.61.81.34 3.7L1 12l2.44 2.79-.34 3.7 3.61.82L8.6 22.5l3.4-1.47 3.4 1.46 1.89-3.19 3.61-.82-.34-3.69L23 12zm-12.91 4.72-3.8-3.81 1.48-1.48 2.32 2.33 5.85-5.87 1.48 1.48-7.33 7.35z',
    task: 'M22 5.18 10.59 16.6l-4.24-4.24 1.41-1.41 2.83 2.83 10-10L22 5.18zm-2.21 5.04c.13.57.21 1.17.21 1.78 0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8c1.58 0 3.04.46 4.28 1.25l1.44-1.44A9.9 9.9 0 0 0 12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10c0-1.19-.22-2.33-.6-3.39l-1.61 1.61z',
    cake: 'M12 6c1.11 0 2-.9 2-2 0-.38-.1-.73-.29-1.03L12 0l-1.71 2.97c-.19.3-.29.65-.29 1.03 0 1.1.9 2 2 2zm4.6 9.99-1.07-1.07-1.08 1.07c-1.3 1.3-3.58 1.31-4.89 0l-1.07-1.07-1.09 1.07C6.75 16.64 5.88 17 4.96 17c-.73 0-1.4-.23-1.96-.61V21c0 .55.45 1 1 1h16c.55 0 1-.45 1-1v-4.61c-.56.38-1.23.61-1.96.61-.92 0-1.79-.36-2.44-1.01zM18 9h-5V7h-2v2H6c-1.66 0-3 1.34-3 3v1.54c0 1.08.88 1.96 1.96 1.96.52 0 1.02-.2 1.38-.57l2.14-2.13 2.13 2.13c.74.74 2.03.74 2.77 0l2.14-2.13 2.13 2.13c.37.37.86.57 1.38.57 1.08 0 1.96-.88 1.96-1.96V12C21 10.34 19.66 9 18 9z',
    doc: 'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z',
    group: 'M8 10H5V7H3v3H0v2h3v3h2v-3h3v-2zm10 1c1.66 0 2.99-1.34 2.99-3S19.66 5 18 5c-.32 0-.63.05-.91.14.57.81.9 1.79.9 2.86s-.34 2.04-.9 2.86c.28.09.59.14.91.14zm-5 0c1.66 0 2.99-1.34 2.99-3S14.66 5 13 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm6.62 2.16c.83.73 1.38 1.66 1.38 2.84v2h3v-2c0-1.54-2.37-2.49-4.38-2.84zM13 13c-2 0-6 1-6 3v2h12v-2c0-2-4-3-6-3z',
    star: 'M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z',
    book: 'M21 5c-1.11-.35-2.33-.5-3.5-.5-1.95 0-4.05.4-5.5 1.5-1.45-1.1-3.55-1.5-5.5-1.5S2.45 4.9 1 6v14.65c0 .25.25.5.5.5.1 0 .15-.05.25-.05C3.1 20.45 5.05 20 6.5 20c1.95 0 4.05.4 5.5 1.5 1.35-.85 3.8-1.5 5.5-1.5 1.65 0 3.35.3 4.75 1.05.1.05.15.05.25.05.25 0 .5-.25.5-.5V6c-.6-.45-1.25-.75-2-1zm0 13.5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-4.15.65-5.5 1.5V8c1.35-.85 3.8-1.5 5.5-1.5 1.2 0 2.4.15 3.5.5v11.5z',
    news: 'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z',
    play: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z',
    car: 'M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z',
    bike: 'M19.44 9.03 15.41 5H11v2h3.59l2 2H5c-2.8 0-5 2.2-5 5s2.2 5 5 5c2.46 0 4.45-1.69 4.9-4h1.65l2.77-2.77c-.21.54-.32 1.14-.32 1.77 0 2.8 2.2 5 5 5s5-2.2 5-5c0-2.65-1.97-4.77-4.56-4.97zM7.82 15C7.4 16.15 6.28 17 5 17c-1.63 0-3-1.37-3-3s1.37-3 3-3c1.28 0 2.4.85 2.82 2H5v2h2.82zM19 17c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3z',
    laptop: 'M20 18c1.1 0 1.99-.9 1.99-2L22 6c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2H0v2h24v-2h-4zM4 6h16v10H4V6z',
    phone: 'M17 1.01 7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z',
    misc: 'M12 2l-5.5 9h11L12 2zM17.5 13c-2.49 0-4.5 2.01-4.5 4.5s2.01 4.5 4.5 4.5 4.5-2.01 4.5-4.5-2.01-4.5-4.5-4.5zM3 21.5h8v-8H3v8z',
    ruler: 'M21 6H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 10H3V8h2v4h2V8h2v4h2V8h2v4h2V8h2v4h2V8h2v8z',
    weight: 'M20.57 14.86 22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43L16.29 22l2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43L22 16.29z',
    heart: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
    gauge: 'M20.38 8.57l-1.23 1.85a8 8 0 0 1-.22 7.58H5.07A8 8 0 0 1 15.58 6.85l1.85-1.23A10 10 0 0 0 3.35 19a2 2 0 0 0 1.72 1h13.85a2 2 0 0 0 1.74-1 10 10 0 0 0-.27-10.44zm-9.79 6.84a2 2 0 0 0 2.83 0l5.66-8.49-8.49 5.66a2 2 0 0 0 0 2.83z',
    bell: 'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z',
    next: 'M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
    chat: 'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z',
    history: 'M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.95 8.95 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z',
    login: 'M11 7 9.6 8.4l2.6 2.6H2v2h10.2l-2.6 2.6L11 17l5-5-5-5zm9 12h-8v2h8c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-8v2h8v14z',
    logout: 'M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z',
    timer: 'M15 1H9v2h6V1zm-4 13h2V8h-2v6zm8.03-6.61 1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42A8.96 8.96 0 0 0 12 4c-4.97 0-9 4.03-9 9s4.02 9 9 9 9-4.03 9-9c0-2.12-.74-4.07-1.97-5.61zM12 20c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z',
    rise: 'M4 18h16v2H4zM5 16h14c0-3.87-3.13-7-7-7s-7 3.13-7 7zM11 3h2v3h-2zM3.52 8.1l1.41-1.41 2.12 2.12-1.41 1.41zM16.95 8.81l2.12-2.12 1.41 1.41-2.12 2.12z',
    moon: 'M12.34 2.02C6.59 1.82 2 6.42 2 12c0 5.52 4.48 10 10 10 3.71 0 6.93-2.02 8.66-5.02-7.51-.25-12.09-8.43-8.32-14.96z',
    hour: 'M6 2v6h.01L6 8.01 10 12l-4 4 .01.01H6V22h12v-5.99h-.01L18 16l-4-4 4-3.99-.01-.01H18V2H6z',
    beach: 'M13.13 14.56l1.43-1.43 6.44 6.44L19.57 21zm4.29-5.73 2.86-2.86c-3.95-3.95-10.35-3.96-14.3-.02 3.93-1.3 8.31-.25 11.44 2.88zM5.95 5.98c-3.94 3.95-3.93 10.35.02 14.3l2.86-2.86C5.7 14.29 4.65 9.91 5.95 5.98zm.02-.02-.01.01c-.38 3.01 1.17 6.88 4.3 10.02l5.73-5.73c-3.13-3.13-7.01-4.68-10.02-4.3z',
    busy: 'M9.31 17l2.44-2.44L14.19 17l1.06-1.06-2.44-2.44 2.44-2.44L14.19 10l-2.44 2.44L9.31 10l-1.06 1.06 2.44 2.44-2.44 2.44L9.31 17zM19 3h-1V1h-2v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z',
    sched: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
    home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
    office: 'M17 11V3H7v4H3v14h8v-4h2v4h8V11h-4zM7 19H5v-2h2v2zm0-4H5v-2h2v2zm0-4H5V9h2v2zm4 4H9v-2h2v2zm0-4H9V9h2v2zm0-4H9V5h2v2zm4 8h-2v-2h2v2zm0-4h-2V9h2v2zm0-4h-2V5h2v2zm4 12h-2v-2h2v2zm0-4h-2v-2h2v2z',
    search: 'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
    sheet: 'M19 7H9c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2zm0 2v2H9V9h10zm-6 6v-2h2v2h-2zm2 2v2h-2v-2h2zm-4-2H9v-2h2v2zm6-2h2v2h-2v-2zm-8 4h2v2H9v-2zm8 2v-2h2v2h-2zM6 17H5c-1.1 0-2-.9-2-2V5c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2v1h-2V5H5v10h1v2z',
    trend: 'M16 18l2.29-2.29-4.88-4.88-4 4L2 7.41 3.41 6l6 6 4-4 6.3 6.29L22 12v6z',
    add: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
    personadd: 'M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0-6c1.1 0 2 .9 2 2s-.9 2-2 2-2-.9-2-2 .9-2 2-2zm0 8c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4zm-6 4c.22-.72 3.31-2 6-2 2.7 0 5.8 1.29 6 2H9zm-3-3v-3h3v-2H6V7H4v3H1v2h3v3z',
    award: 'M9.68 13.69 12 11.93l2.31 1.76-.88-2.85L15.75 9h-2.84L12 6.19 11.09 9H8.25l2.31 1.84-.88 2.85zM20 10c0-4.42-3.58-8-8-8s-8 3.58-8 8c0 2.03.76 3.87 2 5.28V23l6-2 6 2v-7.72c1.24-1.41 2-3.25 2-5.28zm-8-6c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6 2.69-6 6-6zm0 15-4 1.02v-3.1c1.18.68 2.54 1.08 4 1.08s2.82-.4 4-1.08v3.1L12 19z',
    edit: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z',
    del: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
    work: 'M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z',
    swap: 'M6.99 11 3 15l3.99 4v-3H14v-2H6.99v-3zM21 9l-3.99-4v3H10v2h7.01v3L21 9z',
    sigma: 'M18 4H6v2l6.5 6L6 18v2h12v-3h-7l5-5-5-5h7z',
    paid: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z',
    unpaid: 'M7 11v2h10v-2H7zm5-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z',
    absent: 'M8.65 5.82a4 4 0 1 1 5.53 5.53L8.65 5.82zM20 17.17c-.02-1.1-.63-2.11-1.61-2.62-.54-.28-1.13-.54-1.77-.76L20 17.17zm1.19 4.02L2.81 2.81 1.39 4.22l8.89 8.89c-1.81.23-3.39.79-4.67 1.45A2.97 2.97 0 0 0 4 17.22V20h13.17l2.61 2.61 1.41-1.42z',
    off: 'M19.35 10.04C18.67 6.59 15.64 4 12 4c-1.48 0-2.85.43-4.01 1.17l1.46 1.46C10.21 6.23 11.08 6 12 6c3.04 0 5.5 2.46 5.5 5.5v.5H19c1.66 0 3 1.34 3 3 0 1.13-.64 2.11-1.56 2.62l1.45 1.45C23.16 18.16 24 16.68 24 15c0-2.64-2.05-4.78-4.65-4.96zM3 5.27l2.75 2.74C2.56 8.15 0 10.77 0 14c0 3.31 2.69 6 6 6h11.73l2 2L21 20.73 4.27 4 3 5.27zM7.73 10l8 8H6c-2.21 0-4-1.79-4-4s1.79-4 4-4h1.73z'
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${ICON[n]}"/></svg>`;
// SYMBOLS (Material Symbols, outlined 400, Apache-2.0; 960 grid): EGP's own icons are repainted with these through a
// mask on the host element, which keeps its box and events.
const SYM = {
    close: 'm249-207-42-42 231-231-231-231 42-42 231 231 231-231 42 42-231 231 231 231-42 42-231-231-231 231Z',
    support_agent: 'M440-120v-60h340v-304q0-123.69-87.32-209.84Q605.36-780 480-780q-125.36 0-212.68 86.16Q180-607.69 180-484v244h-20q-33 0-56.5-23.5T80-320v-80q0-21 10.5-39.5T120-469l3-53q8-68 39.5-126t79-101q47.5-43 109-67T480-840q68 0 129 24t109 66.5Q766-707 797-649t40 126l3 52q19 9 29.5 27t10.5 38v92q0 20-10.5 38T840-249v69q0 24.75-17.62 42.37Q804.75-120 780-120H440ZM338.5-418.68q-8.5-8.67-8.5-21.5 0-12.82 8.68-21.32 8.67-8.5 21.5-8.5 12.82 0 21.32 8.68 8.5 8.67 8.5 21.5 0 12.82-8.68 21.32-8.67 8.5-21.5 8.5-12.82 0-21.32-8.68Zm240 0q-8.5-8.67-8.5-21.5 0-12.82 8.68-21.32 8.67-8.5 21.5-8.5 12.82 0 21.32 8.68 8.5 8.67 8.5 21.5 0 12.82-8.68 21.32-8.67 8.5-21.5 8.5-12.82 0-21.32-8.68ZM241-462q-7-106 64-182t177-76q87 0 151 57.5T711-519q-89-1-162.5-50T434.72-698Q419-618 367.5-555.5T241-462Z',
    lightbulb: 'M422.5-103.5Q399-127 399-161h162q0 34-23.5 57.5T480-80q-34 0-57.5-23.5ZM318-223v-60h324v60H318Zm5-121q-66-43-104.5-107.5T180-597q0-122 89-211t211-89q122 0 211 89t89 211q0 81-38 145.5T637-344H323Zm22-60h271q48-32 76-83t28-110q0-99-70.5-169.5T480-837q-99 0-169.5 70.5T240-597q0 59 28 110t77 83Zm135 0Z',
    campaign: 'M730-450v-60h150v60H730Zm50 290-121-90 36-48 121 90-36 48Zm-82-503-36-48 118-89 36 48-118 89ZM210-200v-160h-70q-24.75 0-42.37-17.63Q80-395.25 80-420v-120q0-24.75 17.63-42.38Q115.25-600 140-600h180l200-120v480L320-360h-50v160h-60Zm250-146v-268l-124 74H140v120h196l124 74Zm100 0v-268q27 24 43.5 58.5T620-480q0 41-16.5 75.5T560-346ZM300-480Z',
    handshake: 'M475-140q5 0 11.5-2.5T497-149l337-338q13-13 19.5-29.67Q860-533.33 860-550q0-17-6.5-34T834-614L654-794q-13-13-30-19.5t-34-6.5q-16.67 0-33.33 6.5Q540-807 527-794l-18 18 81 82q13 14 23 32.5t10 40.5q0 38-29.5 67T526-525q-25 0-41.5-7.5t-30.19-21.34L381-627 200-446q-5 5-7 10.53-2 5.52-2 11.84 0 12.63 8.5 21.13 8.5 8.5 21.17 8.5 6.33 0 11.83-3t9.5-7l138-138 42 42-137 137q-5 5-7 11t-2 12q0 12 9 21t21 9q6 0 11.5-2.5t9.5-6.5l138-138 42 42-137 137q-4 4-6.5 10.33-2.5 6.34-2.5 12.67 0 12 9 21t21 9q6 0 11-2t10-7l138-138 42 42-138 138q-5 5-7 11t-2 11q0 14 8 22t22 8Zm.06 60Q442-80 416-104.5t-31-60.62Q351-170 328-193t-28-57q-34-5-56.5-28.5T216-335q-37-5-61-30t-24-60q0-17 6.72-34.05Q144.45-476.1 157-489l224-224 110 110q8 8 17.33 12.5 9.34 4.5 18.67 4.5 13 0 24.5-11.5t11.5-24.65q0-5.85-3.5-13.35T548-651L405-794q-13-13-30-19.5t-34-6.5q-16.67 0-33.33 6.5-16.67 6.5-29.61 19.36L126-642q-14 14-19.5 29.5t-6.5 35q-1 19.5 7.5 38T128-506l-43 43q-20-22-32.5-53T40-579q0-30 11.5-57.5T84-685l151-151q22-22 49.79-32.5 27.8-10.5 57-10.5 29.21 0 56.71 10.5T448-836l18 18 18-18q22-22 49.79-32.5 27.8-10.5 57-10.5 29.21 0 56.71 10.5T697-836l179 179q22 22 33 50.03 11 28.04 11 57 0 28.97-11 56.47T876-444L539-107q-13 13-29.53 20t-34.41 7ZM377-626Z',
    lock_reset: 'M480-80q-88 0-164-35t-130.5-94q-54.5-59-83-138T81-513h61q-7 75 16 142.5t69.5 119Q274-200 339-169.5T480-139q142 0 241-99t99-241q0-142-99-241t-241-99q-100 0-180.5 51.5T177-633h129v60H80v-227h60v109q54-86 142.5-137.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm-80-245q-14 0-24.5-10.5T365-360v-120q0-14 11.5-24.5T405-515v-45q0-31 22-53t53-22q31 0 53 22t22 53v45q17 0 28.5 10.5T595-480v120q0 14-10.5 24.5T560-325H400Zm35-190h90v-45q0-19-13-32t-32-13q-19 0-32 13t-13 32v45Z',
    contacts: 'M144-40v-60h672v60H144Zm0-820v-60h672v60H144Zm336 416q50 0 84-34t34-84q0-50-34-84t-84-34q-50 0-84 34t-34 84q0 50 34 84t84 34ZM132-160q-24 0-42-18t-18-42v-520q0-26 18-43t42-17h696q24 0 42 18t18 42v520q0 24-18 42t-42 18H132Zm88-60q51-63 121-94.5T479.5-346q68.5 0 140 31.5T740-220h88v-520H132v520h88Zm94 0h334q-31-30-72.5-48T480-286q-54 0-94.5 18T314-220Zm125.5-301Q423-538 423-562t16.34-41q16.34-17 40.5-17t40.66 17q16.5 17 16.5 41t-16.34 41q-16.34 17-40.5 17t-40.66-17Zm40.5 41Z',
    admin_panel_settings: 'M734.88-289Q753-308 753-333.88q0-25.88-18.12-44t-44-18.12Q665-396 646-377.88q-19 18.12-19 44T646-289q19 19 44.88 19 25.88 0 44-19ZM689.5-145q33.5 0 60.5-14t46-40q-26-14-51.96-21t-54-7q-28.04 0-54.54 7T584-199q19 26 45.5 40t60 14ZM480-80q-138-32-229-156.5T160-522v-239l320-120 320 120v270q-14-7-30-12.5t-30-7.5v-208l-260-96-260 96v197q0 76 24.5 140T307-269.5q38 48.5 84 80.5t89 46q6 12 18 27t20 23q-9 5-19 7.5T480-80Zm212.5 0Q615-80 560-135.5T505-267q0-78.43 54.99-133.72Q614.98-456 693-456q77 0 132.5 55.28Q881-345.43 881-267q0 76-55.5 131.5T692.5-80ZM480-479Z',
    group: 'M38-160v-94q0-35 18-63.5t50-42.5q73-32 131.5-46T358-420q62 0 120 14t131 46q32 14 50.5 42.5T678-254v94H38Zm700 0v-94q0-63-32-103.5T622-423q69 8 130 23.5t99 35.5q33 19 52 47t19 63v94H738ZM250-523q-42-42-42-108t42-108q42-42 108-42t108 42q42 42 42 108t-42 108q-42 42-108 42t-108-42Zm426 0q-42 42-108 42-11 0-24.5-1.5T519-488q24-25 36.5-61.5T568-631q0-45-12.5-79.5T519-774q11-3 24.5-5t24.5-2q66 0 108 42t42 108q0 66-42 108ZM98-220h520v-34q0-16-9.5-31T585-306q-72-32-121-43t-106-11q-57 0-106.5 11T130-306q-14 6-23 21t-9 31v34Zm324.5-346.5Q448-592 448-631t-25.5-64.5Q397-721 358-721t-64.5 25.5Q268-670 268-631t25.5 64.5Q319-541 358-541t64.5-25.5ZM358-220Zm0-411Z',
    badge: 'M140-80q-24 0-42-18t-18-42v-480q0-24 18-42t42-18h250v-140q0-24 18-42t42-18h60q24 0 42 18t18 42v140h250q24 0 42 18t18 42v480q0 24-18 42t-42 18H140Zm0-60h680v-480H570v30q0 28-18 44t-42 16h-60q-24 0-42-16t-18-44v-30H140v480Zm92-107h239v-14q0-18-9-32t-23-19q-32-11-50-14.5t-35-3.5q-19 0-40.5 4.5T265-312q-15 5-24 19t-9 32v14Zm336-67h170v-50H568v50Zm-175.5-65.5Q408-395 408-418t-15.5-38.5Q377-472 354-472t-38.5 15.5Q300-441 300-418t15.5 38.5Q331-364 354-364t38.5-15.5ZM568-427h170v-50H568v50ZM450-590h60v-230h-60v230Zm30 210Z',
    home: 'M220-180h150v-250h220v250h150v-390L480-765 220-570v390Zm-60 60v-480l320-240 320 240v480H530v-250H430v250H160Zm320-353Z',
    manage_accounts: 'M292-527q-42-42-42-108t42-108q42-42 108-42t108 42q42 42 42 108t-42 108q-42 42-108 42t-108-42ZM80-164v-94q0-35 17.5-63t50.5-43q72-32 133.5-46T400-424h23q-6 14-9 27.5t-5 32.5h-9q-58 0-113.5 12.5T172-310q-16 8-24 22.5t-8 29.5v34h269q5 18 12 32.5t17 27.5H80Zm587 44-10-66q-17-5-34.5-14.5T593-222l-55 12-25-42 47-44q-2-9-2-25t2-25l-47-44 25-42 55 12q12-12 29.5-21.5T657-456l10-66h54l10 66q17 5 34.5 14.5T795-420l55-12 25 42-47 44q2 9 2 25t-2 25l47 44-25 42-55-12q-12 12-29.5 21.5T731-186l-10 66h-54Zm85-143q22-22 22-58t-22-58q-22-22-58-22t-58 22q-22 22-22 58t22 58q22 22 58 22t58-22ZM464.5-570.5Q490-596 490-635t-25.5-64.5Q439-725 400-725t-64.5 25.5Q310-674 310-635t25.5 64.5Q361-545 400-545t64.5-25.5ZM400-635Zm9 411Z',
    call: 'M795-120q-116 0-236.5-56T335-335Q232-438 176-558.5T120-795q0-19.29 12.86-32.14Q145.71-840 165-840h140q14 0 24 10t14 25l26.93 125.64Q372-665 369.5-653.5t-10.73 19.73L259-533q26 44 55 82t64 72q37 38 78 69.5t86 55.5l95-98q10-11 23.15-15 13.15-4 25.85-2l119 26q15 4 25 16.04 10 12.05 10 26.96v135q0 19.29-12.86 32.14Q814.29-120 795-120ZM229-588l81-82-23-110H180q2 42 13.5 88.5T229-588Zm369 363q41 19 89 31t93 14v-107l-103-21-79 83ZM229-588Zm369 363Z',
    receipt_long: 'M222-80q-43.75 0-74.37-30.63Q117-141.25 117-185v-125h127v-570l59.8 60 59.8-60 59.8 60 59.8-60 59.8 60 60-60 60 60 60-60 60 60 60-60v695q0 43.75-30.62 74.37Q781.75-80 738-80H222Zm516-60q20 0 32.5-12.5T783-185v-595H304v470h389v125q0 20 12.5 32.5T738-140ZM357-622v-60h240v60H357Zm0 134v-60h240v60H357Zm333-134q-12 0-21-9t-9-21q0-12 9-21t21-9q12 0 21 9t9 21q0 12-9 21t-21 9Zm0 129q-12 0-21-9t-9-21q0-12 9-21t21-9q12 0 21 9t9 21q0 12-9 21t-21 9ZM221-140h412v-110H177v65q0 20 12.65 32.5T221-140Zm-44 0v-110 110Z',
    report: 'M480-281q14 0 24.5-10.5T515-316q0-14-10.5-24.5T480-351q-14 0-24.5 10.5T445-316q0 14 10.5 24.5T480-281Zm-30-144h60v-263h-60v263ZM330-120 120-330v-300l210-210h300l210 210v300L630-120H330Zm25-60h250l175-175v-250L605-780H355L180-605v250l175 175Zm125-300Z',
    event_busy: 'm381-218-43-43 100-99-100-99 43-43 99 100 99-100 43 43-100 99 100 99-43 43-99-100-99 100ZM180-80q-24 0-42-18t-18-42v-620q0-24 18-42t42-18h65v-60h65v60h340v-60h65v60h65q24 0 42 18t18 42v620q0 24-18 42t-42 18H180Zm0-60h600v-430H180v430Zm0-490h600v-130H180v130Zm0 0v-130 130Z',
    savings: 'M668.5-531.5Q680-543 680-560t-11.5-28.5Q657-600 640-600t-28.5 11.5Q600-577 600-560t11.5 28.5Q623-520 640-520t28.5-11.5ZM320-620h200v-60H320v60ZM180-120q-34-114-67-227.5T80-580q0-92 64-156t156-64h200q29-38 70.5-59t89.5-21q25 0 42.5 17.5T720-820q0 6-1.5 12t-3.5 11q-4 11-7.5 22.5T702-751l91 91h87v279l-113 37-67 224H480v-80h-80v80H180Zm45-60h115v-80h200v80h115l63-210 102-35v-175h-52L640-728q1-25 6.5-48.5T658-824q-38 10-72 29.5T534-740H300q-66.29 0-113.14 46.86Q140-646.29 140-580q0 103.16 29 201.58Q198-280 225-180Zm255-322Z',
    mail: 'M140-160q-24 0-42-18t-18-42v-520q0-24 18-42t42-18h680q24 0 42 18t18 42v520q0 24-18 42t-42 18H140Zm340-302L140-685v465h680v-465L480-462Zm0-60 336-218H145l335 218ZM140-685v-55 520-465Z',
    id_card: 'M580-450h180v-60H580v60Zm0-120h180v-60H580v60ZM200-320h320v-19q0-42-42.5-68.5T360-434q-75 0-117.5 26.5T200-339v19Zm211.5-195.42q21.5-21.42 21.5-51.5t-21.42-51.58q-21.42-21.5-51.5-21.5t-51.58 21.42q-21.5 21.42-21.5 51.5t21.42 51.58q21.42 21.5 51.5 21.5t51.58-21.42ZM140-160q-24 0-42-18t-18-42v-520q0-24 18-42t42-18h680q24 0 42 18t18 42v520q0 24-18 42t-42 18H140Zm0-60h680v-520H140v520Zm0 0v-520 520Z',
    logout: 'M180-120q-24 0-42-18t-18-42v-600q0-24 18-42t42-18h299v60H180v600h299v60H180Zm486-185-43-43 102-102H360v-60h363L621-612l43-43 176 176-174 174Z',
    more_time: 'M299.5-148.5q-65.5-28.5-114-77t-77-114Q80-405 80-480t28.5-140.5Q137-686 186-734.5t114.5-77Q366-840 441-840q26 0 52.5 4t54.5 12v64q-26-10-53-15t-54-5q-125 0-213 87.5T140-480q0 125 87.5 212.5T440-180q125 0 212.5-87.5T740-480q0-15-1.5-31.5T733-549h61q3 17 4.5 34.5T800-480q0 75-28.5 140.5t-77 114q-48.5 48.5-114 77T440-120q-75 0-140.5-28.5ZM556-313 404-465v-215h60v191l134 134-42 42Zm178-296v-125H608v-60h126v-126h60v126h126v60H794v125h-60Z',
    arrow_back: 'm274-450 248 248-42 42-320-320 320-320 42 42-248 248h526v60H274Z',
    thumb_up: 'M716-120H272v-512l278-288 39 31q6 5 9 14t3 22v10l-45 211h299q24 0 42 18t18 42v81.84q0 7.16 1.5 14.66T915-461L789-171q-8.88 21.25-29.59 36.12Q738.69-120 716-120Zm-384-60h397l126-299v-93H482l53-249-203 214v427Zm0-427v427-427Zm-60-25v60H139v392h133v60H79v-512h193Z',
    chat: 'M240-399h313v-60H240v60Zm0-130h480v-60H240v60Zm0-130h480v-60H240v60ZM80-80v-740q0-24 18-42t42-18h680q24 0 42 18t18 42v520q0 24-18 42t-42 18H240L80-80Zm134-220h606v-520H140v600l74-80Zm-74 0v-520 520Z',
    calendar_month: 'M180-80q-24 0-42-18t-18-42v-620q0-24 18-42t42-18h65v-60h65v60h340v-60h65v60h65q24 0 42 18t18 42v620q0 24-18 42t-42 18H180Zm0-60h600v-430H180v430Zm0-490h600v-130H180v130Zm0 0v-130 130Zm300 230q-17 0-28.5-11.5T440-440q0-17 11.5-28.5T480-480q17 0 28.5 11.5T520-440q0 17-11.5 28.5T480-400Zm-188.5-11.5Q280-423 280-440t11.5-28.5Q303-480 320-480t28.5 11.5Q360-457 360-440t-11.5 28.5Q337-400 320-400t-28.5-11.5ZM640-400q-17 0-28.5-11.5T600-440q0-17 11.5-28.5T640-480q17 0 28.5 11.5T680-440q0 17-11.5 28.5T640-400ZM480-240q-17 0-28.5-11.5T440-280q0-17 11.5-28.5T480-320q17 0 28.5 11.5T520-280q0 17-11.5 28.5T480-240Zm-188.5-11.5Q280-263 280-280t11.5-28.5Q303-320 320-320t28.5 11.5Q360-297 360-280t-11.5 28.5Q337-240 320-240t-28.5-11.5ZM640-240q-17 0-28.5-11.5T600-280q0-17 11.5-28.5T640-320q17 0 28.5 11.5T680-280q0 17-11.5 28.5T640-240Z',
    picture_in_picture_alt: 'M140-160q-24 0-42-18t-18-42v-520q0-24 18-42t42-18h680q24 0 42 18t18 42v520q0 24-18 42t-42 18H140Zm0-60h680v-520H140v520Zm0 0v-520 520Zm306-45h335v-257H446v257Zm60-60v-137h215v137H506Z',
};
const SM = n => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 -960 960 960'><path d='${SYM[n]}'/></svg>`)}")`;
const sym = n => `<svg viewBox="0 -960 960 960" aria-hidden="true"><path fill="currentColor" d="${SYM[n]}"/></svg>`;
// A host svg (or img) painted as symbol n at size s in currentColor; its own drawing is hidden.
const REPAINT = (sel, n, s) => `${sel}{-webkit-mask:${SM(n)} center/${s} ${s} no-repeat;mask:${SM(n)} center/${s} ${s} no-repeat;background-color:currentColor!important;fill:none!important;stroke:none!important}${sel}>*{visibility:hidden}`;

const MASK = n => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='${ICON[n]}'/></svg>`)}") center/contain no-repeat`;

const BASE_CSS = `
html:root{--x-r-btn-c:min(var(--x-r-btn),16px)}
.atc-modal-host{isolation:auto!important;z-index:auto!important;transform:none!important;filter:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;contain:none!important;will-change:auto!important;mix-blend-mode:normal!important}
html[data-att-skin=dark]{color-scheme:dark}
@keyframes atcSpin{to{transform:rotate(1turn)}}@keyframes atcSlide{to{transform:translateX(-40px)}}
@keyframes atcDrift{0%{transform:translate3d(-3%,-2%,0) scale(1.05)}100%{transform:translate3d(3%,2%,0) scale(1.12)}}
@keyframes atcMood{0%,100%{clip-path:var(--x-sh-mood);transform:rotate(0)}50%{clip-path:var(--x-sh-mood-2);transform:rotate(20deg)}}
@keyframes atcPop{0%{opacity:0;transform:scale(.86) translateY(-6px)}100%{opacity:1;transform:none}}
.atc-r{position:relative;width:var(--rs);height:var(--rs);flex:none;line-height:0}
.atc-r svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;fill:none}
.atc-r .tr{stroke:var(--x-track)}.atc-r .fo{stroke:var(--rc,var(--md-sys-color-primary))}.atc-r .fi{stroke:var(--md-sys-color-secondary)}
.atc-r.st-over{--rc:var(--x-tense)}.atc-r.st-error{--rc:var(--md-sys-color-error)}
.atc-r text{text-anchor:middle;fill:var(--md-sys-color-on-surface-variant);font:500 11px var(--x-font-body);letter-spacing:.5px}
.atc-r text.v{fill:var(--md-sys-color-on-surface);font:600 28px var(--x-font-num);font-variation-settings:var(--x-num-fvs-sm);letter-spacing:0}
.atc-r-wv{position:absolute;inset:0;display:none;-webkit-mask:conic-gradient(#000 var(--rp),transparent 0);mask:conic-gradient(#000 var(--rp),transparent 0)}
.atc-r-wv svg{animation:atcSpin 9s linear infinite;animation-play-state:var(--x-anim)}.atc-r-wv path{stroke:var(--rc,var(--md-sys-color-primary));stroke-linejoin:round}
.atc-r.is-wavy .atc-r-wv{display:var(--x-wavy-d)}.atc-r.is-wavy circle.fo{display:var(--x-flat-d)}
.atc-chip{position:relative;display:flex;gap:2px;height:32px;align-self:center;margin:0 6px 0 2px;font-family:var(--x-font-body);color:var(--md-sys-color-on-surface)}
.atc-chip>button{position:relative;display:flex;align-items:center;margin:0;border:0;background:var(--x-tile-2);color:var(--x-on-tile-2);cursor:pointer;clip-path:var(--x-btn-clip);box-shadow:var(--x-glow)}
.atc-chip>button::before,.atc-srch::before,.atc-btn::before{content:"";position:absolute;inset:0;border-radius:inherit;background:currentColor;opacity:0;transition:opacity var(--x-effects);pointer-events:none}
.atc-chip>button:hover::before,.atc-srch:hover::before,.atc-btn:hover::before{opacity:.08}.atc-chip>button:is(:active,:focus-visible)::before,.atc-srch:is(:active,:focus-visible)::before,.atc-btn:is(:active,:focus-visible)::before{opacity:.1}
.atc-chip>button:focus-visible,.atc-srch:focus-visible,.atc-btn:focus-visible{outline:3px solid var(--md-sys-color-secondary);outline-offset:2px}
.atc-chip-b{gap:6px;padding:0 12px 0 4px;border-radius:var(--x-r-btn-c) var(--x-r-btn-inner) var(--x-r-btn-inner) var(--x-r-btn-c);font:600 13px/20px var(--x-font-body);letter-spacing:.1px;white-space:nowrap;transition:border-radius var(--x-spatial-fast)}
.atc-chip-b:active{border-radius:var(--x-r-btn-c) min(16px,var(--x-r-btn-c)) min(16px,var(--x-r-btn-c)) var(--x-r-btn-c)}
.atc-chip-b>span{position:relative;font-family:var(--x-font-num);font-variation-settings:var(--x-num-fvs-sm);font-variant-numeric:tabular-nums}
.atc-chip-t{width:32px;justify-content:center;padding:0;border-radius:var(--x-r-btn-inner) var(--x-r-btn-c) var(--x-r-btn-c) var(--x-r-btn-inner);transition:border-radius var(--x-spatial)}
.atc-chip-t svg{width:20px;height:20px;transition:transform var(--x-spatial)}
.atc-chip.is-open .atc-chip-t{border-radius:var(--x-r-btn-c)}.atc-chip.is-open .atc-chip-t svg{transform:rotate(180deg)}
.atc-srch{position:relative;display:flex;align-items:center;gap:8px;height:32px;min-width:216px;align-self:center;box-sizing:border-box;margin:0 4px 0 2px;padding:0 5px 0 10px;border:0;border-radius:var(--x-r-btn-c);clip-path:var(--x-btn-clip);background:var(--x-tile-2);color:var(--x-on-tile-2);box-shadow:var(--x-glow);font:500 13px/20px var(--x-font-body);letter-spacing:.1px;white-space:nowrap;cursor:text}
.atc-srch svg{position:relative;width:18px;height:18px;flex:none}.atc-srch span{position:relative;flex:1;text-align:left;opacity:.72}
.atc-srch kbd{position:relative;height:22px;padding:0 7px;color:inherit;border-radius:min(8px,var(--x-r-btn-c));background:color-mix(in srgb,currentColor 12%,transparent);font:600 11px/22px var(--x-font-num,var(--x-font-body));letter-spacing:.3px;box-shadow:none}
@media (max-width:1600px){.atc-srch{min-width:0}.atc-srch span{display:none}}@media (max-width:1440px){.atc-srch{width:32px;padding:0;justify-content:center;cursor:pointer}.atc-srch kbd{display:none}}
.atc-pal li b{flex:1;min-width:0;font-weight:600}.atc-pal-a{flex:none;align-self:center;padding:0 8px;border-radius:10px;font:600 11px/18px var(--x-font-body,inherit);background:var(--md-sys-color-secondary-container,#d3e3fd);color:var(--md-sys-color-on-secondary-container,#041e49)}.atc-pal li[aria-selected] .atc-pal-a{background:var(--md-sys-color-surface,#fff)}
#settings-modal-overlay:is(.atc-peek,.atc-peek-out),#attendance-settings-modal:is(.atc-peek,.atc-peek-out),#attendance-settings-modal:is(.atc-peek,.atc-peek-out) *{transition:opacity .15s ease!important}#settings-modal-overlay.atc-peek{opacity:0!important}
#attendance-settings-modal.atc-peek,#attendance-settings-modal.atc-peek .atc-peek-path{background:transparent!important;border-color:transparent!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;-webkit-mask:none!important;mask:none!important}
#attendance-settings-modal.atc-peek::before,#attendance-settings-modal.atc-peek::after,#attendance-settings-modal.atc-peek .atc-peek-path::before,#attendance-settings-modal.atc-peek .atc-peek-path::after{opacity:0!important}
#attendance-settings-modal.atc-peek *:not(.atc-peek-path):not(.atc-peek-row):not(.atc-peek-row *){opacity:0!important}#attendance-settings-modal.atc-peek .atc-peek-row{background:color-mix(in srgb,var(--md-sys-color-surface-container,#1f2430) 90%,transparent)!important;-webkit-backdrop-filter:blur(10px)!important;backdrop-filter:blur(10px)!important;box-shadow:0 8px 28px rgba(0,0,0,.35)!important}
.atc-chip.st-over .atc-chip-b>span{color:var(--x-tense)}.atc-chip.st-error .atc-chip-b>span{color:var(--md-sys-color-error)}
.atc-pop{position:absolute;top:40px;right:0;z-index:1060;width:344px;box-sizing:border-box;padding:calc(16px + var(--x-hazard-h)) 16px 16px;display:flex;flex-direction:column;gap:14px;
 border-radius:var(--x-r-hero);background:var(--x-hero);backdrop-filter:var(--x-glass-blur);-webkit-backdrop-filter:var(--x-glass-blur);border:var(--x-card-border);
 box-shadow:var(--x-hero-shadow),0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.3);color:var(--x-on-hero);clip-path:var(--x-card-clip);text-align:left;cursor:default;
 transform-origin:top right;animation:atcPop var(--x-spatial) both;font:400 13px/18px var(--x-font-body)}
.atc-pop::before{content:"";position:absolute;left:0;right:0;top:0;height:var(--x-hazard-h);background:var(--x-hazard)}
.atc-pop[hidden]{display:none}
.atc-pop-h{display:flex;align-items:center;gap:14px}
.atc-mood{width:52px;height:52px;flex:none;display:grid;place-items:center;font-size:28px;line-height:1;background:var(--x-tile-2);clip-path:var(--x-sh-mood);animation:atcMood 7s ease-in-out infinite;animation-play-state:var(--x-anim)}
.atc-mood:empty{display:none}.atc-mood svg[data-icon^=clown]{width:100%;height:100%}
.atc-pop-m{flex:1;min-width:0;display:flex;flex-direction:column}
.atc-k{font-size:11px;line-height:16px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:var(--x-hero-ink);white-space:nowrap}
.atc-big{font-family:var(--x-font-num);font-variation-settings:var(--x-num-fvs);font-size:40px;line-height:44px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-.01em;text-shadow:var(--x-glow-text);white-space:nowrap}
.atc-pop-e{display:flex;flex-direction:column;align-items:flex-end;font-size:11px;line-height:14px;white-space:nowrap;color:var(--md-sys-color-on-surface-variant)}
.atc-pop-e b{font-family:var(--x-font-num);font-size:16px;line-height:22px;font-weight:600;color:var(--x-on-hero)}
:is(.atc-pop,.atc-time).st-over :is(.atc-k,.atc-big){color:var(--x-tense)}:is(.atc-pop,.atc-time).st-error .atc-k{color:var(--md-sys-color-error)}
:is(.atc-pop,.atc-time):is(.st-none,.st-error,.st-wait) .atc-big{color:var(--md-sys-color-on-surface-variant)}
.atc-wv{display:flex;align-items:center;gap:4px;height:12px;color:var(--md-sys-color-primary)}.st-over .atc-wv{color:var(--x-tense)}
.atc-wv-a{position:relative;flex:none;width:calc(var(--wp,0) * (100% - 12px));height:12px;overflow:hidden}
.atc-wv-a::before{content:"";position:absolute;left:0;right:0;top:4px;height:4px;border-radius:2px;background:currentColor;display:var(--x-flat-d)}
.atc-wv-a::after{content:"";position:absolute;top:0;bottom:0;left:0;right:-40px;background:currentColor;-webkit-mask:var(--x-wave) 0 50%/40px 12px repeat-x;mask:var(--x-wave) 0 50%/40px 12px repeat-x;display:var(--x-wavy-d);animation:atcSlide 1.2s linear infinite;animation-play-state:var(--x-anim)}
.atc-wv:not(.is-live) .atc-wv-a::before{display:block}.atc-wv:not(.is-live) .atc-wv-a::after{display:none}
.atc-wv-t{flex:1;height:4px;border-radius:2px;background:var(--x-track)}.atc-wv-s{width:4px;height:4px;flex:none;border-radius:50%;background:currentColor}
.atc-pop:is(.st-none,.st-wait,.st-error) .atc-wv{display:none}
.atc-err{display:none;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:var(--x-r-card-sm);background:var(--md-sys-color-error-container);color:var(--md-sys-color-on-error-container);font-size:13px;line-height:18px}
.atc-err svg{width:18px;height:18px;flex:none}.atc-pop.st-error .atc-err{display:flex}
.atc-pop-x{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;white-space:nowrap}
.atc-streak{height:28px;box-sizing:border-box;display:flex;align-items:center;gap:4px;padding:0 10px 0 6px;border-radius:var(--x-r-chip);border:1px solid var(--md-sys-color-outline-variant)}
.atc-lv{width:28px;height:28px;display:grid;place-items:center;background:var(--x-fill);color:var(--x-on-fill);clip-path:var(--x-sh-badge);font:700 11px var(--x-font-num)}
.atc-xp{margin-left:auto;font-size:11px;font-weight:400;font-variant-numeric:tabular-nums;color:var(--md-sys-color-on-surface-variant)}
.atc-btn{position:relative;height:40px;display:flex;align-items:center;justify-content:center;gap:8px;border-radius:var(--x-r-btn);clip-path:var(--x-btn-clip);background:var(--x-fill);color:var(--x-on-fill)!important;
 font:600 14px/20px var(--x-font-body);letter-spacing:.1px;text-decoration:none!important;box-shadow:var(--x-glow)}
.atc-btn svg{position:relative;width:18px;height:18px}
.atc-pop-b{display:flex;gap:8px}.atc-pop-b>a.atc-btn{flex:1}.atc-btn.is-tonal{padding:0 16px;border:0;background:var(--x-tile-2);color:var(--x-on-tile-2)!important;font:inherit;font-weight:600;cursor:pointer}
.atc-hide{display:none!important}
.atc-time{box-sizing:border-box;display:flex;align-items:center;gap:14px;margin-top:.5rem;padding:10px 14px 10px 10px;border-radius:var(--x-r-card-sm);background:var(--x-glass);border:var(--x-card-border);
 color:var(--md-sys-color-on-surface);font-family:var(--x-font-body);clip-path:var(--x-card-clip)}
.atc-tm{flex:0 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}.atc-tm>:not(.atc-big){white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.atc-tm>.atc-k{white-space:normal}
.atc-time .atc-k{color:var(--x-ink);letter-spacing:.5px}.atc-time .atc-big{font-size:34px;line-height:38px;color:var(--md-sys-color-on-surface)}
.atc-sub{font-size:12px;line-height:16px;letter-spacing:.3px;color:var(--md-sys-color-on-surface-variant);white-space:nowrap}
.atc-tg{flex:1 0 auto;display:grid;grid-template-columns:repeat(2,minmax(max-content,1fr));gap:6px 12px}.atc-tg>div{display:flex;flex-direction:column;min-width:0}
.atc-tg i{display:flex;align-items:center;gap:5px;font:500 11px/14px var(--x-font-body);letter-spacing:.4px;color:var(--md-sys-color-on-surface-variant);white-space:nowrap}
.atc-tg i::before{content:"";width:8px;height:8px;flex:none;background:var(--d);clip-path:var(--x-sh-i4)}
.atc-tg b{font-family:var(--x-font-num);font-variation-settings:var(--x-num-fvs-sm);font-size:14px;line-height:20px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--md-sys-color-on-surface)}
.atc-tg>:nth-child(1){--d:var(--md-sys-color-primary)}.atc-tg>:nth-child(2){--d:var(--md-sys-color-secondary)}.atc-tg>:nth-child(3){--d:var(--md-sys-color-outline)}
.atc-tg>:nth-child(4){--d:var(--md-sys-color-tertiary)}.atc-tg>:nth-child(4) b{color:var(--x-ink)}
.atc-time:is(.st-none,.st-error,.st-wait) .atc-tg{display:none}
/* Bonus popover: EGP pins it at top:288px, which the taller time card puts over the icon (hover flicker); skin on or off,
   it hangs under the row and never takes the pointer. ngx-popover parks it at -10000px to hide it. */
#global-portal app-evaluation-widget{display:block;position:relative}
#global-portal .performance-metrics-popover .popover{top:calc(100% + 8px)!important;left:0!important;pointer-events:none!important}
#global-portal .performance-metrics-popover .popover[style*="-10000px"]{display:none!important}
/* The theme's tooltip (tipShow): a host popover's body beside its stand-in, styled like the skin's popovers. */
.atc-tip{position:fixed;z-index:2147483000;box-sizing:border-box;max-width:min(320px,calc(100vw - 16px));padding:8px 12px;border:1px solid var(--md-sys-color-outline-variant);border-radius:var(--x-r-card-sm);
 background:var(--md-sys-color-surface-container-high);color:var(--md-sys-color-on-surface);font:500 12px/17px var(--x-font-body);text-align:left;box-shadow:0 8px 24px -8px rgba(0,0,0,.45);pointer-events:none}
.atc-tip[hidden]{display:none}.atc-tip *{color:inherit!important;background:transparent!important;font-family:inherit!important;margin:0!important;max-width:100%}
.atc-tip :is(p,div){display:block}.atc-tip img{max-height:40px}
[data-tip]{cursor:help}[data-tip]:focus-visible{outline:2px solid var(--md-sys-color-primary);outline-offset:2px;border-radius:4px}
.atc-miss{min-width:16px;height:16px;padding:0 4px;box-sizing:border-box;border-radius:8px;background:var(--x-tense);color:var(--md-sys-color-surface);font:700 10px/16px var(--x-font-body);text-align:center}
.atc-mp{display:flex;flex-direction:column;gap:4px;padding:10px 12px;border-radius:var(--x-r-card-sm);background:var(--x-tense-container);color:var(--x-on-tense-container);font-size:12px;line-height:16px}
.atc-mp ul{margin:0;padding:0 0 0 18px}.atc-miss[hidden],.atc-mp[hidden]{display:none}
.atc-mn{display:flex;gap:10px;align-items:flex-start;margin:0 0 10px;padding:10px 12px;border-radius:10px;border:1px solid var(--x-tense,#D08A2E);font-size:13px;line-height:18px}
.atc-mn svg{width:18px;height:18px;flex:none;color:var(--x-tense,#D08A2E)}.atc-mn div{display:flex;flex-direction:column;gap:2px}.atc-mn span{opacity:.8}
.atc-nudge{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:var(--x-r-card-sm,10px);background:var(--x-tense-container,#FFE3D0);color:var(--x-on-tense-container,#5D2F00);font-size:12px;line-height:16px}
.atc-nudge>div{display:flex;gap:8px;margin-top:2px}.atc-nudge .atc-btn{flex:1;height:34px;font-size:13px;border:0;cursor:pointer}.atc-nudge[hidden],.atc-rq[hidden]{display:none}
.atc-rq{display:flex;flex-direction:column;gap:6px;font-size:12px;line-height:16px}.atc-rq>b,.atc-rq>summary{font-weight:700;cursor:default}details.atc-rq>summary{cursor:pointer}
.atc-rq ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:4px;max-height:156px;overflow:auto}.atc-rq li{display:flex;gap:8px;align-items:center;justify-content:space-between}
.atc-st{flex:none;padding:1px 8px;border-radius:10px;font:600 11px/16px var(--x-font-body,inherit);font-style:normal;background:var(--x-tile-2,rgba(127,127,127,.15))}
.atc-st.is-ok{background:var(--x-ok-container,#C4EED0);color:var(--x-on-ok-container,#072711)}.atc-st.is-wait{background:var(--x-tense-container,#FFE3D0);color:var(--x-on-tense-container,#5D2F00)}.atc-st.is-no{background:var(--x-danger-container,#FFE2DD);color:var(--x-on-danger-container,#7E0004)}
.atc-lnk{align-self:flex-start;padding:0;border:0;background:none;color:var(--md-sys-color-primary,inherit);font:inherit;font-weight:600;font-size:12px;line-height:16px;cursor:pointer;text-decoration:underline}.atc-lnk[hidden]{display:none}
.atc-rn{display:flex;flex-direction:column;gap:8px;margin:0 0 10px}.atc-rn-bar{display:flex;gap:8px;flex-wrap:wrap}.atc-rn-bar .atc-btn{width:auto;height:36px;padding:0 14px;font-size:13px}
.atc-rq-n{min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;display:grid;place-items:center;font:700 11px/1 var(--x-font-num,inherit);background:var(--md-sys-color-primary,#3b5bdb);color:var(--md-sys-color-on-primary,#fff)}
.atc-rqp{position:fixed;inset:0;margin:auto;height:fit-content;width:min(400px,calc(100vw - 32px));max-height:min(70vh,560px);box-sizing:border-box;padding:16px;border:0;border-radius:var(--x-r-hero,20px);background:var(--md-sys-color-surface-container,#fff);color:var(--md-sys-color-on-surface,#1f1f1f);box-shadow:0 12px 40px rgba(0,0,0,.35);font:400 13px/18px var(--x-font-body,system-ui)}
.atc-rqp:popover-open{display:flex;flex-direction:column;gap:12px}.atc-rqp::backdrop{background:rgba(0,0,0,.25)}.atc-rqp-h{display:flex;align-items:flex-start;gap:8px}.atc-rqp-h>span,.atc-rqt{flex:1;min-width:0;display:flex;flex-direction:column}
.atc-rqp small{font-size:11px;line-height:15px;color:var(--md-sys-color-on-surface-variant,#5f6368)}.atc-rqp-h b{font-size:18px;line-height:24px}
.atc-x{width:32px;height:32px;flex:none;display:grid;place-items:center;padding:0;border:0;border-radius:50%;background:var(--md-sys-color-surface-container-high,#eef2f6);color:inherit;cursor:pointer}.atc-x svg{width:18px;height:18px}.atc-x:disabled{opacity:.35;cursor:default}.atc-x.is-prev svg{transform:scaleX(-1)}
:is(.atc-x,.atc-mseg button):focus-visible{outline:2px solid var(--md-sys-color-primary,#3b5bdb);outline-offset:2px}
.atc-rqp ul{margin:0;padding:0;list-style:none;overflow:auto;display:flex;flex-direction:column;gap:6px}.atc-rqp li:not(.atc-rqg){display:flex;align-items:center;gap:12px;padding:8px 12px 8px 8px;border-radius:var(--x-r-card-sm,12px);background:var(--md-sys-color-surface-container-high,#eef2f6)}
.atc-rqg{padding:6px 2px 0;font-size:12px;line-height:16px;font-weight:600;color:var(--md-sys-color-on-surface-variant,#5f6368)}.atc-rqg:first-child{padding-top:0}
.atc-rqi{width:36px;height:36px;flex:none;display:grid;place-items:center;border-radius:min(var(--x-r-card-sm,12px),12px);background:color-mix(in srgb,var(--c) 16%,transparent);color:color-mix(in srgb,var(--c) 80%,var(--md-sys-color-on-surface,#1f1f1f))}.atc-rqi svg{width:20px;height:20px}.atc-rqt b{font-size:14px;line-height:20px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.atc-rqp .atc-st{padding:3px 10px;border-radius:12px;font-size:12px;line-height:18px}.atc-rqp-f{display:flex;gap:8px}.atc-rqp-f .atc-btn{flex:1 1 auto;height:36px;font-size:13px;white-space:nowrap}
.atc-toast{position:fixed;left:50%;bottom:24px;z-index:2147483000;transform:translate(-50%,20px);opacity:0;pointer-events:none;max-width:min(520px,90vw);padding:10px 16px;border-radius:12px;background:var(--md-sys-color-inverse-surface,#303030);color:var(--md-sys-color-inverse-on-surface,#F2F2F2);font:500 13px/18px var(--x-font-body,system-ui);box-shadow:0 6px 20px rgba(0,0,0,.3);transition:opacity .2s,transform .2s}
.atc-toast.is-on{opacity:1;pointer-events:auto;cursor:pointer;transform:translate(-50%,0)}
.atc-mo-open{width:100%;gap:8px;border:0;cursor:pointer}.atc-mo-open[hidden]{display:none}.atc-rn>.atc-mo-open{align-self:flex-start;width:auto}
.atc-mo{position:fixed;inset:0;z-index:2147482000;display:grid;place-items:center;background:rgba(0,0,0,.42);font:400 13px/18px var(--x-font-body,system-ui)}
.atc-mo-d{width:min(560px,94vw);max-height:90vh;overflow:auto;box-sizing:border-box;padding:16px 18px 18px;border-radius:var(--x-r-hero,20px);background:var(--md-sys-color-surface-container,#fff);color:var(--md-sys-color-on-surface,#1f1f1f);box-shadow:0 12px 40px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:12px;outline:none}
.atc-mo-t,.atc-mo-s{display:flex;gap:8px;align-items:center}.atc-mo-t{justify-content:space-between}.atc-mo-s>b{min-width:128px;text-align:center;font-size:15px;line-height:20px;font-weight:700}
.atc-mseg{display:flex;gap:2px;padding:3px;border-radius:var(--x-r-btn,20px);background:var(--md-sys-color-surface-container-high,#eef2f6)}.atc-mseg button{padding:6px 18px;border:0;border-radius:var(--x-r-btn,18px);background:none;color:var(--md-sys-color-on-surface-variant,#5f6368);font:inherit;font-weight:600;cursor:pointer}
.atc-mseg button.is-on{background:var(--md-sys-color-primary,#3b5bdb);color:var(--md-sys-color-on-primary,#fff)}
.atc-mo-b{display:flex;gap:6px;margin-left:auto}.atc-mo-b .atc-btn{height:32px;padding:0 12px;gap:6px;font-size:12px}.atc-mo-b svg{width:16px;height:16px}
.atc-mo{--k:var(--md-sys-color-surface-container-high,#eef2f6);--v:var(--md-sys-color-on-surface-variant,#5f6368)}.atc-mo-d>*{flex:none}.atc-mo p{font-family:inherit!important}
.atc-kps{display:grid;gap:8px}.atc-kps p{margin:0;grid-column:1/-1}.atc-kps.is-mo{grid-template-columns:1.3fr repeat(3,minmax(0,1fr))}.atc-kps.is-lv{grid-template-columns:repeat(auto-fit,minmax(112px,1fr))}
.atc-kp{display:flex;flex-direction:column;gap:2px;min-width:0;padding:10px 12px;border-radius:var(--x-r-card-sm,12px);background:var(--k)}.atc-kp b{font-family:var(--x-font-num,inherit);font-weight:700;font-size:18px;line-height:24px;font-variant-numeric:tabular-nums}
.atc-kp i,.atc-kp span{font-style:normal;font-size:11px;line-height:15px;color:var(--v)}.atc-kp s{margin-right:5px}.atc-kp.is-warn b{color:var(--x-tense,#b3261e)}
.atc-kp.is-hero{grid-row:span 2;align-items:center;justify-content:center;gap:8px;text-align:center}.is-hero u{--c:var(--x-ok,#1e8a5a);width:88px;height:88px;display:grid;place-items:center;border-radius:50%;text-decoration:none;background:radial-gradient(closest-side,var(--k) 80%,transparent 81%),conic-gradient(var(--c) calc(var(--p)*1turn),color-mix(in srgb,var(--c) 20%,transparent) 0)}
.is-hero.is-warn u{--c:var(--x-tense,#b3261e)}.is-hero b{font-size:22px}
.atc-bal i{display:flex;align-items:center;gap:6px;font-weight:600}.atc-bal i svg{width:16px;height:16px;color:var(--c)}.atc-bal b{font-size:22px;line-height:28px}.atc-bal b small{font:inherit;font-family:var(--x-font-body,inherit);font-size:12px;font-weight:600;color:var(--v)}.atc-bal.is-zero b{color:var(--v)}
.atc-bal u{height:6px;margin-top:6px;border-radius:3px;background:linear-gradient(90deg,var(--c) calc(var(--p)*100%),color-mix(in srgb,var(--c) 18%,transparent) 0)}
.atc-mo .c-present{--c:var(--x-ok,#1e8a5a)}.atc-mo .c-late{--c:var(--x-tense,#9a5200)}.atc-mo .c-leave{--c:#2f6fe0}.atc-mo .c-absent{--c:var(--x-danger,#b3261e)}.atc-mo .c-off{--c:var(--x-void,#6b4fd8)}
.atc-mo s{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--c)}
.atc-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;text-align:center}.atc-cal>i{font-style:normal;font-size:11px;line-height:16px;font-weight:600;color:var(--v)}
.atc-cal>span{position:relative;height:44px;box-sizing:border-box;padding-bottom:3px;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;border-radius:min(var(--x-r-card-sm,10px),10px);background:color-mix(in srgb,var(--c) 16%,var(--k))}
.atc-cal b{font-family:var(--x-font-num,inherit);font-weight:700;font-size:13px;line-height:17px}.atc-cal small{font-size:10px;line-height:13px;color:var(--v)}.atc-cal>:is(:empty,.c-none){background:none}.atc-cal .c-none b{font-weight:500;color:var(--v)}.atc-cal .c-none small{display:none}
.atc-cal>:is(.c-present,.c-late)::after{content:"";position:absolute;left:0;bottom:0;height:4px;width:calc(var(--a)*100%);background:var(--c)}.atc-cal .is-today{box-shadow:inset 0 0 0 2px var(--md-sys-color-primary,#3b5bdb)}
.atc-cal-k{display:flex;gap:4px 14px;flex-wrap:wrap;font-size:11px;line-height:16px;color:var(--v)}.atc-cal-k s{margin-right:5px}
.atc-mo-n{margin:0;font-size:11px;line-height:15px;color:var(--v)}.atc-lp{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:var(--x-r-card-sm,12px);background:var(--k)}.atc-lp>b{font-size:14px;line-height:20px}
.atc-lp-f{display:grid;grid-template-columns:1fr 1fr;gap:8px}.atc-lp label{display:flex;flex-direction:column;gap:4px;margin:0;font-size:11px;line-height:15px;font-weight:600;color:var(--v)}
.atc-lp input{width:100%;height:40px;box-sizing:border-box;padding:0 12px;border:1px solid var(--md-sys-color-outline-variant,#ccc);border-radius:min(var(--x-r-card-sm,10px),10px);background:var(--md-sys-color-surface-container,#fff);color:var(--md-sys-color-on-surface,#1f1f1f);font:inherit;font-size:14px}.atc-lp input:focus{outline:2px solid var(--md-sys-color-primary,#3b5bdb);outline-offset:-1px}
.atc-lp-o{margin:0;font-size:13px;line-height:18px;color:var(--v)}.atc-lp-o.is-on{padding:10px 12px;border-radius:min(var(--x-r-card-sm,10px),10px);background:var(--x-tile-2,#d3e3fd);color:var(--x-on-tile-2,#041e49);font-weight:600}
@media (max-width:480px){.atc-kps.is-mo{grid-template-columns:repeat(3,minmax(0,1fr))}.atc-kp.is-hero{grid-row:auto;grid-column:1/-1}.atc-mo-s{flex-wrap:wrap}}
.atc-td{display:flex;flex-direction:column;gap:4px;font-size:12px;line-height:16px}.atc-td[hidden]{display:none}.atc-td ul{margin:0;padding:0 0 0 16px}
.atc-pal{position:fixed;inset:0;z-index:2147482500;display:flex;justify-content:center;align-items:flex-start;padding-top:14vh;background:rgba(0,0,0,.35);font:400 14px/20px var(--x-font-body,system-ui)}
.atc-pal-d{width:min(560px,92vw);border-radius:var(--x-r-hero,16px);overflow:hidden;background:var(--md-sys-color-surface-container-high,#fff);color:var(--md-sys-color-on-surface,#1f1f1f);box-shadow:0 16px 48px rgba(0,0,0,.4)}
.atc-pal input{text-transform:none;letter-spacing:normal;width:100%;box-sizing:border-box;padding:14px 18px;border:0;border-bottom:1px solid var(--md-sys-color-outline-variant,#ddd);background:none;color:inherit;font:500 16px/22px inherit;outline:none}
.atc-pal ul{margin:0;padding:6px;list-style:none;max-height:50vh;overflow:auto}.atc-pal li{display:flex;justify-content:space-between;gap:12px;padding:8px 12px;border-radius:10px;cursor:pointer}
.atc-pal li i{font-style:normal;font-size:12px;opacity:.55;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.atc-pal li[aria-selected],.atc-pal li:hover{background:var(--md-sys-color-secondary-container,#d3e3fd)}.atc-pal li.is-none{opacity:.6;cursor:default}`;

// LOADER (M3 loading indicator, design xLoader) over EGP's blockUI gif, every route: the img's own box is the
// indicator (gif swapped for a clear pixel), the blockMsg its container. A spring morph and quarter turn every
// 650ms over a 4666ms spin. Business morphs without overshoot; Cyberpunk uses its angular shapes. Part of the
// web theme (data-atc-web), so it is Plus too.
const spring = (z, k, ms) => { const w = Math.sqrt(k), wd = w * Math.sqrt(1 - z * z), v = [];
    for (let i = 0; i < 40; i++) { const t = i / 40 * ms / 1000; v.push(+(1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + z * w / wd * Math.sin(wd * t))).toFixed(3)); }
    return `linear(${v.join(',')},1)`; };
const LI = { my: [['soft-burst', 'cookie9', 'pentagon', 'pill', 'sunny', 'cookie4', 'oval'], spring(.6, 200, 650)],
    lg: [['soft-burst', 'cookie9', 'pentagon', 'pill', 'sunny', 'cookie4', 'oval'], spring(.75, 130, 650)],
    cyber: [['gem', 'diamond', 'pentagon', 'pixel-circle', 'burst', 'slanted', 'pixel-triangle'], spring(.5, 520, 650)],
    biz: [['square', 'circle', 'pill', 'oval'], 'cubic-bezier(.2,0,0,1)'] };
LI.aurora = LI.biz;
const GIF = 'img[src$="images/loading.gif"]', MSG = '.blockUI.blockMsg.blockPage';
const LOADER_CSS = `
@keyframes atcLiTurn{0%{rotate:0deg}25%{rotate:90deg}50%{rotate:180deg}75%{rotate:270deg}100%{rotate:360deg}}
${Object.entries(LI).map(([f, [s, e]]) => `@keyframes atcLi-${f}{${s.concat(s[0]).map((n, i) => `${+(i / s.length * 100).toFixed(3)}%{clip-path:${sh(n)}}`).join('')}}
html[data-x-fam=${f}] ${GIF}{clip-path:${sh(s[0])};animation:atcLi-${f} ${s.length * 650}ms ${e} infinite,atcLiTurn 2600ms ${e} infinite,atcSpin 4666ms linear infinite}`).join('\n')}
html[data-x-fam] ${GIF}{content:url("data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7");box-sizing:border-box;width:38px!important;height:38px!important;margin:5px;vertical-align:middle;border:0;background:var(--li,var(--md-sys-color-primary))}
html[data-x-fam=aurora]{--li:var(--md-sys-color-primary)}html[data-x-fam=lg]{--li:var(--md-sys-color-primary)}
html[data-x-fam] .blockUI.blockOverlay{background:var(--md-sys-color-surface)!important}
html[data-x-fam=aurora] .blockUI.blockOverlay{backdrop-filter:blur(8px)}
html[data-x-fam] ${MSG}{top:50%!important;left:50%!important;width:72px!important;height:72px!important;translate:-50% -50%;box-sizing:border-box;border-radius:50%;background:var(--md-sys-color-primary-container)!important;--li:var(--md-sys-color-on-primary-container)}
html[data-x-fam] ${MSG} ${GIF}{display:block;width:57px!important;height:57px!important;margin:7px auto 0}
html[data-x-fam=aurora] ${MSG}{background:var(--x-glass)!important;border:var(--x-card-border)!important;box-shadow:var(--x-card-shadow);backdrop-filter:var(--x-glass-blur);--li:var(--md-sys-color-primary)}
html[data-x-fam=aurora] ${MSG} ${GIF}{margin-top:6px}
html[data-x-fam=lg] ${MSG}{background:var(--x-pop)!important;border:0!important;box-shadow:var(--lg-line),var(--lg-drop)}html[data-x-fam=lg] ${MSG} ${GIF}{margin-top:6px}
html[data-x-fam=cyber] ${MSG}{border-radius:var(--x-r-btn);border:1px solid var(--md-sys-color-outline)!important;box-shadow:var(--x-glow);--li:var(--md-sys-color-primary)}
html[data-x-fam=cyber] ${MSG} ${GIF},html[data-x-fam=biz] ${MSG} ${GIF}{margin-top:6px}
html[data-x-fam=biz] ${MSG}{background:var(--x-card)!important;border:var(--x-card-border)!important;box-shadow:var(--x-card-shadow);--li:var(--md-sys-color-primary)}`.replace(/html\[data-x-fam/g, 'html[data-atc-web][data-x-fam');

// PORTAL THEME (data-att-skin): every route. EGP's own tokens (EnhancedStyle.css :root) are remapped first, then the
// surfaces those miss, then GEN_CSS's element rules; Timeline and Attendance add their own on top. No :has().
const R = 'html[data-att-skin]', RD = 'html[data-att-skin=dark]', NW = ':not(#total-time-summary *)', NWW = `:where(${NW})`, OS = MSC('on-surface'), OSV = MSC('on-surface-variant'), OV = MSC('outline-variant');
const LAYER = p => `color-mix(in srgb,${OS} ${p}%,transparent)`;
const AT = `${R} #global-portal #attendence-record-tab`, ATL = `${R} #global-portal :is(#attendence-record-tab,#leave-record-tab)`, EV = `${R} #global-portal app-evaluation-widget .emp-info`;
// ICONS: EGP's navbar, rail, menu, comment and calendar icons repainted as Material Symbols in theme colours (REPAINT).
// Keyed by the host's title, so an icon EGP adds later keeps its own drawing until it gets a symbol here.
const NAV_SYM = [['HR Concern', 'support_agent'], ['Innovate Hub', 'lightbulb'], ['Whistle blower', 'campaign'], ['Join Hands', 'handshake'], ['Reset Password', 'lock_reset'],
    ['Directory', 'contacts'], ['Access Request Form', 'admin_panel_settings']];
const RAIL_SYM = [['Home', 'home'], ['Edit Profile', 'manage_accounts'], ['Make a Call', 'call'], ['Salary Details', 'receipt_long'], ['Report Payroll Issue', 'report'], ['Add Leave', 'event_busy'],
    ['Provident Fund Details', 'savings'], ['Letter Request', 'mail'], ['Card Request', 'id_card'], ['Resignation', 'logout'], ['Early Coming / Late Sitting Approval', 'more_time']];
const CLEAR = 'url("data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7")';
const ICONS_CSS = `
${NAV_SYM.map(([t, n]) => REPAINT(`${R} .header-icons .icon-link[title="${t}"]>svg`, n, '20px')).join('\n')}
${R} .header-icons .icon-link[title]>svg{width:20px!important;height:20px!important}
${REPAINT(`${R} .header-icons .bg-iconWider.pointer-cr .icon-link>svg`, 'group', '20px')}${R} .header-icons .bg-iconWider.pointer-cr .icon-link>svg{width:20px!important;height:20px!important}
${R} .header-icons .bg-iconEmp .icon-link>i.fa-address-card::before{content:"";display:inline-block;width:18px;height:18px;vertical-align:-3px;background:currentColor;-webkit-mask:${SM('badge')} center/18px no-repeat;mask:${SM('badge')} center/18px no-repeat}
${RAIL_SYM.map(([t, n]) => REPAINT(`${R} #sidebarNav .sidebar-icons-link[title="${t}"]>svg`, n, '24px')).join('\n')}
${R} #sidebarNav .sidebar-icons-link[title]>svg{width:24px!important;height:24px!important;flex:none}
${R} #sidebarNav .sidebar-icons-link{color:${OSV}}${R} #sidebarNav .sidebar-icons-link:is(:hover,.selected){color:var(--x-on-tile-2)}
${REPAINT(`${R} #global-portal #sidebar-toggle-btn>svg`, 'arrow_back', '22px')}
html[data-atc-ecd] #early-coming-modal{visibility:hidden!important}
/* Modal close: Bootstrap's is a black × image at half opacity, lost on dark surfaces; here a themed icon button. */
${R} .btn-close{box-sizing:border-box;width:40px;height:40px;padding:0;border:0;border-radius:50%;background:transparent none!important;opacity:1!important;filter:none!important;color:${OSV}!important;position:relative;transition:background-color var(--x-effects)}
${R} .btn-close::before{content:"";position:absolute;inset:0;margin:auto;width:22px;height:22px;background:currentColor;-webkit-mask:${SM('close')} center/22px no-repeat;mask:${SM('close')} center/22px no-repeat}
${R} .btn-close:hover{background-color:${LAYER(8)}!important;color:${OS}!important}${R} .btn-close:focus-visible{outline:2px solid ${MSC('primary')};outline-offset:2px;box-shadow:none}
${R} #global-portal .textcolor{color:var(--x-ink)!important}${R} #global-portal .form-check-input:checked{background-color:${MSC('primary')}!important;border-color:${MSC('primary')}!important}
${R} #global-portal .box-widget :is(.carousel-control-prev,.carousel-control-next){width:28px!important;height:28px;top:50%;bottom:auto;translate:0 -50%;opacity:1;border-radius:50%;background:${MSC('surface-container-highest')};color:${OSV};transition:background-color var(--x-effects)}
${R} #global-portal .box-widget :is(.carousel-control-prev,.carousel-control-next):hover{background:var(--x-tile-2);color:var(--x-on-tile-2)}
${R} #global-portal .box-widget :is(.carousel-control-prev-icon,.carousel-control-next-icon){width:28px;height:28px;display:grid;place-items:center;background-image:none!important}
${R} #global-portal .box-widget :is(.carousel-control-prev-icon,.carousel-control-next-icon)>svg{width:18px!important;height:18px!important;-webkit-mask:${MASK('next')};mask:${MASK('next')};background-color:currentColor!important}
${R} #global-portal .box-widget :is(.carousel-control-prev-icon,.carousel-control-next-icon)>svg>*{visibility:hidden}${R} #global-portal .box-widget .carousel-control-prev-icon>svg{transform:scaleX(-1)}
${R} #global-portal :is(img[src$="comment-dots-Regular.svg"],img[src$="thumb-up-outline.svg"]){content:${CLEAR};box-sizing:border-box;width:18px!important;height:18px!important;padding:0;border:0;color:var(--x-ink)}
${REPAINT(`${R} #global-portal img[src$="comment-dots-Regular.svg"]`, 'chat', '18px')}
${REPAINT(`${R} #global-portal img[src$="thumb-up-outline.svg"]`, 'thumb_up', '16px')}
/* USA: the map is a blue raster, so a filter turns it to the theme's primary (--x-map, from tokens()); the zone clocks are chips. */
${R} #global-portal .atc-c-usa img[usemap]{filter:var(--x-map);transition:filter var(--x-effects)}
${R} #global-portal .atc-c-usa .box-widget-title small{display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:var(--x-r-chip);background:var(--x-tile)!important;color:${OSV}!important;
 font:600 11px/1 var(--x-font-num)!important;font-variation-settings:var(--x-num-fvs-sm);font-variant-numeric:tabular-nums;white-space:nowrap;box-shadow:none!important;border:0!important}
${R} #global-portal .atc-c-usa .box-widget-title small:empty{display:none}.atc-clk{display:none}${R} .atc-clk{display:inline}
${R} #global-portal .atc-c-usa .box-widget-title small>iframe{display:none!important}
${R} #global-portal .atc-c-usa .box-widget-title{display:flex!important;flex-wrap:wrap;align-items:center;gap:6px 10px;min-width:0}
${R} #global-portal .atc-c-usa .box-widget-title>span{display:flex!important;flex-wrap:wrap;gap:4px!important;margin:0!important;min-width:0}
/* Attendance, Date From / To: the input sits in an input-group, so it gets the filled field here; the calendar add-on is an icon button. */
${ATL} .form-floating-label>.input-group{position:relative;flex-wrap:nowrap;width:200px}
${ATL} .form-floating-label>.input-group>input{padding-right:48px!important}
${ATL} .form-floating-label>.input-group>input::placeholder{color:transparent!important}${ATL} .form-floating-label>.input-group>input:focus::placeholder{color:${OSV}!important}
${ATL} .form-floating-label>.input-group>.input-icon-right{position:absolute;right:6px;top:50%;translate:0 -50%;z-index:3;width:40px;height:40px;display:grid;place-items:center;margin:0!important;padding:0!important;
 border:0!important;border-radius:50%!important;background:transparent!important;color:${OSV};cursor:pointer;transition:background-color var(--x-effects)}
${ATL} .form-floating-label>.input-group>.input-icon-right:hover{background:${LAYER(8)}!important}
${ATL} .form-floating-label>.input-group>.input-icon-right>i{width:20px;height:20px;font-size:0!important;background:currentColor;-webkit-mask:${SM('calendar_month')} center/20px no-repeat;mask:${SM('calendar_month')} center/20px no-repeat}
${ATL} .form-floating-label>.input-group>.input-icon-right>i::before{content:none!important}
/* MODALS: EGP's fixed greys (#444, #363A40, #666, #333) and light panels, measured on the themed surface (contrast
   audit with every modal open). Text follows the theme everywhere; the white and cream panels give way in dark only. */
${R} .modal-content{color:${OS}}
${R} .modal-content :is(.modal-title,h1,h2,h3,h4,h5,h6,legend,sup):not(.text-danger):not(.text-success):not(.text-warning):not(.text-primary):not(.text-info):not(.badge){color:${OS}!important}
${R} .modal-content :is(label,.control-label,.egp-step-label,.eiv-step-text,.egp-mood-btn .txt):not(.text-danger):not(.text-success):not(.text-warning):not(.text-primary):not(.text-info):not(.badge){color:${OSV}!important}
${R} .modal-content :is(p,li,dd,dt,.eiv-thankyou p):not(.text-danger):not(.text-success):not(.text-warning):not(.text-primary):not(.text-info):not(.badge){color:${OS}!important}
${R} .modal-content :is(.blue,.text-blue){color:var(--x-ink)!important}
${R} .modal-content a:not(.btn):not(.gp-btn):not(.nav-link):not(.dropdown-item):not(.text-danger):not(.text-success):not(.text-warning):not(.text-primary):not(.text-info):not(.badge){color:var(--x-ink)!important}
${R} .modal :is(.btn-info,.mcq-btn){background:${MSC('primary')}!important;border-color:${MSC('primary')}!important;color:${MSC('on-primary')}!important}
${R} .modal :is(.ext-table,.table-striped)>thead>tr>th{background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important}
${RD} .modal-content :is(.modal-body>div:not([class]),.modal-body,.main-content,.modal-sidebar,.tab-content,.kb-modal-body,.kb-modal-header,fieldset>legend,.modal-header-inner-wrap>h4){background:transparent!important}
${RD} .modal-content :is(.box,.kb-card,.kb-cancel-notice,.kb-row.kb-header,.job-meta-strip,.job-meta-cell,.modal-sidebar-header,.egp-mood-btn,.eiv-step-icon,.main-heading,.row>h3,table>tbody>tr){background:var(--x-tile)!important}
${RD} .modal-content :is(.input-group-addon,.add-on){background:${MSC('surface-container-highest')}!important;border-color:transparent!important;color:${OSV}!important}
${RD} .modal-content .progress{background:var(--x-track)!important}
${RD} .modal-content .alert-info{background:var(--x-tile-2)!important;border-color:transparent!important;color:var(--x-on-tile-2)!important}
${RD} .modal-content .alert-warning{background:var(--x-tense-container)!important;border-color:transparent!important;color:var(--x-on-tense-container)!important}
${RD} .modal-content .text-success{color:var(--x-ok)!important}${RD} .modal-content .text-danger{color:var(--x-danger)!important}${RD} .modal-content .text-warning{color:var(--x-tense)!important}${RD} .modal-content :is(.text-primary,.text-info){color:var(--x-ink)!important}
${RD} .kb-modal-content{color:${OS}}${RD} .kb-modal-content [class*="kb-"]:not(button):not(.btn){color:inherit!important}
${RD} .kb-modal-content :is(.header-titles,.kb-total-label,.kb-cancel-notice,.kb-logo-sub,.kb-pickup-icon,.kb-info-icon-wrap){color:${OSV}!important}
/* RESPONSIVE: the boards are drawn at 1920; on laptops (1600 and 1440 down) crowded rows give ground. The time card
   reads its own width (a container: it holds no fixed overlays) and stays one row: ring | countdown | values. The
   countdown hugs its text and the values take the rest (four across when there is room, else two by two); narrower,
   the ring shrinks, then the countdown, then the ring goes (the "% of shift" line still tells progress). */
.atc-time{flex-wrap:nowrap;container-type:inline-size}
@container (min-width: 520px){.atc-tg{grid-template-columns:repeat(4,minmax(max-content,1fr))}}
@container (max-width: 379px){.atc-time .atc-k{letter-spacing:0}.atc-time{gap:12px}.atc-time .atc-r{--rs:52px!important}}
@container (max-width: 339px){.atc-time{gap:10px}.atc-time .atc-r{--rs:44px!important}.atc-time .atc-big{font-size:28px;line-height:32px}.atc-tg{column-gap:10px}}
@container (max-width: 299px){.atc-time .atc-r{display:none}}
@container (max-width: 259px){.atc-time{gap:8px}.atc-time .atc-big{font-size:24px;line-height:28px}.atc-time .atc-k{font-size:10px;letter-spacing:.3px}.atc-tg{column-gap:6px}.atc-tg b{font-size:13px}.atc-tg i{font-size:10px;letter-spacing:.2px}}
@media (max-width: 1600px){
 .atc-v-head{flex-wrap:wrap;row-gap:4px}
 .atc-v-seg>span{padding:0 7px;font-size:10.5px}
 .atc-v-row .atc-v-stack b{overflow-wrap:anywhere}
 ${R} #global-portal .atc-c-usa img[usemap]{zoom:.8}
 ${R} #global-portal .atc-c-usa .col-md-4 small{font-size:10px!important;line-height:14px}
 ${R} #global-portal app-health-widget .justify-content-end small,${R} #global-portal app-health-widget strong.text-end{font-size:10px!important}
 ${R} #global-portal :is(.atc-c-company-awards .box-widget-title-new,.atc-c-performance .d-flex>span){white-space:nowrap;font-size:11px!important}
 ${R} #global-portal .atc-c-performance .justify-content-between{flex-wrap:wrap;row-gap:4px}${R} #global-portal .atc-c-performance .gap-3{gap:8px!important}
 ${R} #global-portal app-health-widget li>span.timline-font-color{font-size:12px!important;letter-spacing:-.01em}${R} #global-portal app-health-widget li>span.d-block{font-size:10px}${R} #global-portal app-health-widget li{min-width:0}
 ${AT} .attendence-inner>.row.mb-2>:nth-child(1){width:260px}${AT} .attendence-inner>.row.mb-2>:nth-child(2){width:190px}
 ${ATL} .form-floating-label>.input-group{width:170px}
 ${AT} .attendence-inner>.row:not(.mb-2)>.col-lg-2{width:280px}${AT} .atc-legend{flex-wrap:wrap;row-gap:6px}.atc-lg{height:30px;font-size:12px}
}
@media (max-width: 1440px){
 ${R} .header-icons .bg-iconEmp .icon-link.icon-link{width:auto!important;font-size:0!important;gap:0;padding:0 10px}
 .atc-c-egp-knowledge .atc-v-row>.atc-v-ico{display:none}
 ${R} #global-portal .atc-view .atc-v-t{font-size:14px!important}
 ${R} #global-portal .atc-c-usa img[usemap]{zoom:.66}
 ${AT} .attendence-inner>.row:not(.mb-2)>.col-lg-2{width:240px}
 ${AT} .attendence-inner>.row.mb-2>:nth-child(1){width:220px}${AT} .attendence-inner>.row.mb-2 .gp-btn-primary{padding:0 18px 0 14px!important}
}`;
// GENERIC: keyed on the element, not the page. Paint only (colour, border, radius, icon), never size or layout, so a page
// nobody checked keeps its shape. Not inside Timeline's widgets, the footer, the module nav, the header or modals (their own rules).
const PG = `${R} #global-portal`, NB = ':not(.box-widget *,.gp-footer *,.side-nav-tab *,header *,.modal *)';
// Highcharts (Performance): categorical series in theme order. Chart.js draws on a canvas, out of CSS reach.
const HC = [MSC('primary'), MSC('tertiary'), MSC('secondary'), 'var(--x-ok)', 'var(--x-tense)', 'var(--x-home)', 'var(--x-void)', 'var(--x-low)'];
const DTP = `${R} .bootstrap-datetimepicker-widget`;
const GEN_CSS = `
${R}{--light-green:var(--x-ok);--light-red:var(--x-danger);--light-orange:var(--x-tense)}
${PG} :is(.box,.card,.panel)${NB}{background:var(--x-card)!important;border:var(--x-card-border)!important;box-shadow:var(--x-card-shadow)!important;border-radius:var(--x-r-card)!important;color:${OS}}
${PG} :is(.card-header,.card-footer,.panel-heading,.panel-footer,.box .box-head)${NB}{background:transparent!important;border-color:${OV}!important;color:${OS}!important}
${PG} :is(.section-heading :is(h1,h2,h3),.card-title,.panel-title)${NB}{color:${OS}!important;font-family:var(--x-font-display);font-variation-settings:var(--x-display-fvs);text-transform:var(--x-title-tt);letter-spacing:var(--x-title-ls)}
${PG} .table-heading${NB}{background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important;border-radius:var(--x-r-chip)}
${PG} .bg-light-grey${NB}{background:var(--x-tile)!important;color:${OS}!important}
${PG} .new-attendence-box${NB}{background:var(--x-tile)!important;color:${OS}!important;border:var(--x-card-border)!important;border-radius:var(--x-r-card-sm)!important}
${PG} .alert-success{background:var(--x-ok-container)!important;color:var(--x-on-ok-container)!important;border-color:transparent!important}
${PG} .alert-danger{background:var(--x-danger-container)!important;color:var(--x-on-danger-container)!important;border-color:transparent!important}
${PG} .alert-warning{background:var(--x-tense-container)!important;color:var(--x-on-tense-container)!important;border-color:transparent!important}
${PG} .alert-info{background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important;border-color:transparent!important}
${RD} #global-portal .text-success${NW}{color:var(--x-ok)!important}${RD} #global-portal .text-danger${NW}{color:var(--x-danger)!important}${RD} #global-portal .text-warning${NW}{color:var(--x-tense)!important}
/* Tabs: M3 secondary tabs, the active one underlined in primary. */
${PG} .nav-tabs${NB} :is(.nav-link,li>a){background:transparent!important;border:0!important;border-radius:var(--x-r-chip) var(--x-r-chip) 0 0!important;color:${OSV}!important;font-weight:600;box-shadow:none!important;transition:background-color var(--x-effects)}
${PG} .nav-tabs${NB} :is(.nav-link,li>a):hover{background:${LAYER(8)}!important;color:${OS}!important}
${PG} .nav-tabs${NB} :is(.nav-link.active,li.active>a){color:${MSC('primary')}!important;box-shadow:inset 0 -3px 0 ${MSC('primary')}!important}
/* Tables outside .emp-list-table. */
${PG} .table${NW}${NB}>thead>tr>th{background:${MSC('surface-container-high')}!important;color:${OSV}!important;border-color:${OV}!important}
${PG} .table-bordered${NW} :is(td,th){border-color:${OV}!important}
${PG} :is(table .clickable,a.clickable)${NW}{color:var(--x-ink)!important}
${PG} :is(.light-green,.light-orange,.light-red){font-weight:600}
${PG} .search-box .search-icon svg [fill]:not([fill=none]){fill:${OSV}}
${R} #suggestions>li:is(.active-item,.hovered-item){background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important}
/* Select2. */
${R} .select2-container .select2-selection{background:transparent!important;border:1px solid ${MSC('outline')}!important;border-radius:var(--x-r-field)!important}
${R} .select2-container :is(.select2-selection__rendered,.select2-search__field){color:${OS}!important;background:transparent!important}${R} .select2-selection__placeholder{color:${OSV}!important}
${R} .select2-container .select2-selection__arrow b{border-top-color:${OSV}!important}
${R} .select2-container:is(.select2-container--focus,.select2-container--open) .select2-selection{border-color:${MSC('primary')}!important}
${R} .select2-selection__choice{background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important;border:0!important;border-radius:var(--x-r-chip)!important}${R} .select2-selection__choice__remove{color:inherit!important}
${R} .select2-dropdown{background:${MSC('surface-container-high')}!important;color:${OS}!important;border-color:${OV}!important;border-radius:var(--x-r-card-sm)!important;overflow:hidden}
${R} .select2-dropdown .select2-search__field{border:1px solid ${MSC('outline')}!important;border-radius:var(--x-r-field)!important}
${R} .select2-results__option{color:${OS}}${R} .select2-results__option[aria-selected=true]{background:${LAYER(8)}!important}
${R} .select2-results__option.select2-results__option--highlighted{background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important}
/* Date picker: the field's calendar add-on as an icon, the eonasdan popup on the theme's surface. */
${PG} .input-group.date>.input-group-addon${NB}{background:transparent!important;border-color:${MSC('outline')}!important;color:${OSV}!important}
${PG} .input-group.date>.input-group-addon>i.icon-calendar{display:inline-block;width:18px;height:18px;font-size:0!important;vertical-align:middle;background:currentColor;-webkit-mask:${SM('calendar_month')} center/18px no-repeat;mask:${SM('calendar_month')} center/18px no-repeat}
${PG} .input-group.date>.input-group-addon>i.icon-calendar::before{content:none!important}
${DTP}{background:${MSC('surface-container-high')}!important;color:${OS}!important;border:1px solid ${OV}!important;border-radius:var(--x-r-card-sm)!important;box-shadow:0 8px 24px -8px rgba(0,0,0,.45)!important}
${DTP}::before{border-bottom-color:${OV}!important;border-top-color:${OV}!important}${DTP}::after{border-bottom-color:${MSC('surface-container-high')}!important;border-top-color:${MSC('surface-container-high')}!important}
${DTP} :is(table,tr,td,th){background:transparent!important;color:${OS}!important;border:0!important;text-shadow:none!important}
${DTP} :is(td.old,td.new,td.disabled,th.disabled,td span.old,td span.disabled){color:${OSV}!important;opacity:.6}
${DTP} :is(td.day,td.hour,td.minute,td.second,td span,thead tr:first-child th):hover{background:${LAYER(8)}!important;border-radius:var(--x-r-chip)}
${DTP} :is(td.active,td.active:hover,td span.active,td span.active:hover){background:var(--x-fill)!important;color:var(--x-on-fill)!important;border-radius:var(--x-r-chip)}
${DTP} td.today::before{border-bottom-color:${MSC('primary')}!important}${DTP} td.active.today::before{border-bottom-color:var(--x-on-fill)!important}
${DTP} :is(.btn,a[data-action],.picker-switch a){background:transparent!important;color:var(--x-ink)!important;border:0!important;box-shadow:none!important}
/* Charts. Highcharts writes text styles inline, hence !important on type. */
${R} :is(.highcharts-background,.highcharts-plot-background){fill:transparent!important}
${R} .highcharts-grid-line{stroke:${OV}!important}${R} :is(.highcharts-axis-line,.highcharts-tick){stroke:${MSC('outline')}!important}
${R} .highcharts-container text{fill:${OSV}!important;color:${OSV}!important}
${R} .highcharts-container :is(.highcharts-title,.highcharts-axis-title,.highcharts-legend-item,.highcharts-data-label,.highcharts-tooltip) text{fill:${OS}!important;color:${OS}!important}
${R} .highcharts-container .highcharts-legend-item-hidden text{fill:${OV}!important}${R} .highcharts-text-outline{stroke:${MSC('surface-container')}!important}
${R} .highcharts-tooltip-box{fill:${MSC('surface-container-high')}!important;fill-opacity:.95}
${R} :is(.highcharts-bar-series,.highcharts-column-series) .highcharts-point{stroke:none}
${HC.map((c, i) => `${R} :is(.highcharts-series,.highcharts-markers,.highcharts-legend-item).highcharts-color-${i} .highcharts-graph{stroke:${c}}`
    + `${R} :is(.highcharts-series,.highcharts-markers,.highcharts-legend-item).highcharts-color-${i} .highcharts-point{fill:${c}}`
    + `${R} .highcharts-tooltip.highcharts-color-${i} .highcharts-tooltip-box{stroke:${c}}`).join('\n')}
${HC.map((c, i) => `${R} .highcharts-point.highcharts-color-${i}{fill:${c}}`).join('')}`;
// LEAVE RECORD (design: Leave Record v2). The view's own parts, the host's filter row as a toolbar card, its list block as a card.
const LR = `${R} #global-portal #leave-record-tab`, HM = `var(--x-hero-mute,color-mix(in srgb,var(--x-on-hero) 74%,transparent))`;
const LR_GRID = 'grid-template-columns:150px minmax(170px,1.1fr) 100px minmax(170px,1.4fr) 136px minmax(110px,.9fr) 130px 104px;min-width:1080px';
const LR_CSS = `
:is(.atc-lr-top,.atc-lr-lh,.atc-lr-list){display:none}${LR} .atc-lr-top{display:flex;flex-direction:column;gap:16px;margin:0 0 16px}${LR} .atc-lr-lh{display:flex}${LR} .atc-lr-list{display:block}
.atc-lr-top button,.atc-lr-lh button,.atc-lr-list button{font-family:inherit;cursor:pointer}
.atc-lr-h{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:16px}
${LR} .atc-lr-h h2{margin:0;font:700 32px/40px var(--x-font-display)!important;font-variation-settings:var(--x-display-fvs);letter-spacing:var(--x-title-ls);text-transform:var(--x-title-tt);text-shadow:var(--x-glow-text);color:${OS}!important}
.atc-lr-h p{margin:4px 0 0;font-size:14px;line-height:20px;color:${OSV}}.atc-lr-acts{display:flex;flex-wrap:wrap;gap:8px}
.atc-lr-btn{height:44px;display:inline-flex;align-items:center;gap:8px;padding:0 18px;border:0;border-radius:var(--x-r-btn);clip-path:var(--x-btn-clip);background:var(--x-tile-2);color:var(--x-on-tile-2);font-size:14px;font-weight:600;transition:filter var(--x-effects)}
.atc-lr-btn svg{width:18px;height:18px}.atc-lr-btn.is-fill{padding-right:22px;background:var(--x-fill);color:var(--x-on-fill);box-shadow:var(--x-glow);font-weight:700}.atc-lr-btn:hover{filter:brightness(1.08)}
.atc-lr-bento{display:flex;flex-wrap:wrap;gap:12px;align-items:stretch}.atc-lr-bento>.atc-bg{padding:20px;gap:16px;min-width:0}.atc-lr-bal{flex:7 1 620px}.atc-lr-mon{flex:5 1 460px}
.atc-lr-gh{display:flex;align-items:baseline;justify-content:space-between;gap:12px}.atc-lr-gh span{font-size:12px;color:${OSV}}.atc-bg.is-hero .atc-lr-gh span{color:${HM}}
${LR} :is(.atc-lr-gh,.atc-lr-lh) h3{margin:0;font:600 18px/24px var(--x-font-display)!important;font-variation-settings:var(--x-display-fvs);letter-spacing:var(--x-title-ls);text-transform:var(--x-title-tt);color:inherit!important}
${LR} .atc-lr-lh{color:${OS}}
.atc-lr-rings{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.atc-lr-rt{min-width:0;box-sizing:border-box;padding:14px 10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;border-radius:var(--x-r-card-sm);clip-path:var(--x-card-clip);
 background:color-mix(in srgb,${MSC('surface')} 55%,transparent)}html[data-x-fam=biz] .atc-lr-rt{background:var(--x-tile)}.atc-lr-rt>b{font-size:13px;font-weight:600}
.atc-lr-ring{position:relative;width:108px;height:108px}.atc-lr-ring svg{display:block;width:108px;height:108px}.atc-lr-ring circle{fill:none;stroke-width:9}.atc-lr-ring .t{stroke:var(--x-track)}
.atc-lr-ring .a{stroke-linecap:round;transform:rotate(-90deg);transform-origin:50% 50%}html[data-x-fam=cyber] .atc-lr-ring .a{stroke-linecap:butt}
.atc-lr-ring>span{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
.atc-lr-ring>span>b{font:700 26px/30px var(--x-font-num);font-variation-settings:var(--x-num-fvs-sm);color:var(--x-hero-ink);text-shadow:var(--x-glow-text)}.atc-lr-ring>span>i{font-style:normal;font-size:11px;line-height:14px;font-weight:600;color:${HM}}
.atc-lr-use{display:flex;gap:10px;font-size:12px;color:${HM}}.atc-lr-use b{color:var(--x-on-hero)}
.atc-lr-link{height:28px;padding:0 12px;border:0;background:transparent;color:var(--x-hero-ink);font-size:12px;font-weight:700;text-decoration:underline}
.atc-lr-cnt{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.atc-lr-ct{min-width:0;box-sizing:border-box;padding:12px;display:flex;flex-direction:column;gap:8px;border-radius:var(--x-r-card-sm);background:var(--x-tile);clip-path:var(--x-card-clip)}.atc-lr-ct.is-total{background:var(--x-tile-2);color:var(--x-on-tile-2)}
.atc-lr-ct-h{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:34px}.atc-lr-ct .atc-v-ico{width:34px;height:34px}
.atc-lr-ct>b{font:700 28px/32px var(--x-font-num);font-variation-settings:var(--x-num-fvs-sm);font-variant-numeric:tabular-nums;text-shadow:var(--x-glow-text)}
.atc-lr-ct>span{font-size:12px;line-height:16px;font-weight:600;color:${OSV};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.atc-lr-ct.is-total>span{color:inherit}
.atc-lr-view{height:26px;padding:0 10px;border:1px solid ${OV};border-radius:var(--x-r-chip);background:transparent;color:var(--x-ink);font-size:11px;font-weight:700}
.atc-v-ico.k-2{background:var(--x-tile-2);color:var(--x-on-tile-2)}.atc-v-ico.k-3{background:var(--x-tile-3);color:var(--x-on-tile-3)}.atc-v-ico.k-fill{background:var(--x-fill);color:var(--x-on-fill)}
${['ok', 'tense', 'danger', 'void', 'low', 'home'].map(k => `.atc-v-ico.k-${k},.atc-lr-st.k-${k}{background:var(--x-${k}-container);color:var(--x-on-${k}-container)}`).join('')}
${LR} [data-atc-lr=tools]{--bs-gutter-x:0;display:flex;flex-wrap:wrap;align-items:flex-end;gap:12px;margin:0 0 16px!important;padding:16px 20px;background:var(--x-card);border:var(--x-card-border);box-shadow:var(--x-card-shadow);
 border-radius:var(--x-r-card);clip-path:var(--x-card-clip);backdrop-filter:var(--x-glass-blur)}
${LR} [data-atc-lr=tools]>[class*=col-]{flex:0 1 240px;width:auto;max-width:none;min-width:180px;padding:0;margin:0!important}${LR} [data-atc-lr=tools]>:last-child{flex:none;min-width:0}
${LR} [data-atc-lr=tools] .gp-btn-primary{height:48px;display:inline-flex;align-items:center;gap:8px;padding:0 24px 0 18px!important;font-size:15px!important;font-weight:700!important;line-height:1}
${LR} [data-atc-lr=tools] .gp-btn-primary::before{content:"";width:18px;height:18px;flex:none;background:currentColor;-webkit-mask:${MASK('search')};mask:${MASK('search')}}
${LR} [data-atc-lr=list]{display:flex;flex-wrap:wrap;align-items:center;overflow:hidden;background:var(--x-card);border:var(--x-card-border);box-shadow:var(--x-card-shadow);border-radius:var(--x-r-card);clip-path:var(--x-card-clip);backdrop-filter:var(--x-glass-blur)}
${LR} .atc-lr-lh{flex:1 1 auto;flex-wrap:wrap;align-items:center;gap:10px 16px;padding:16px 20px}.atc-lr-n{min-width:28px;height:24px;box-sizing:border-box;padding:0 8px;display:inline-grid;place-items:center;border-radius:var(--x-r-chip);
 background:var(--x-tile-2);color:var(--x-on-tile-2);font:700 12px/1 var(--x-font-num)}.atc-lr-chips{display:flex;flex-wrap:wrap;gap:8px}.atc-lr-lh .atc-lg{background:transparent;color:inherit}.atc-lr-lh .atc-lg.is-on{background:var(--x-tile-2);color:var(--x-on-tile-2)}
${LR} [data-atc-lr=list]>.row{--bs-gutter-x:0;flex:0 1 auto;display:flex;flex-wrap:nowrap;align-items:center;gap:12px;margin:0!important;padding:12px 20px}
${LR} [data-atc-lr=list]>.row>[class*=col-]{flex:none;width:auto;max-width:none;padding:0}${LR} [data-atc-lr=list]>.row>.col-lg-2{width:300px}${LR} [data-atc-lr=list]>.row .search-box{margin:0!important}
${LR} [data-atc-lr=list]>.row .gp-btn{height:48px;display:inline-flex;align-items:center;gap:8px;padding:0 18px!important;background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important;box-shadow:none!important;font-size:14px!important;font-weight:600!important;white-space:nowrap}
${LR} [data-atc-lr=list]>.row .gp-btn>svg{display:none}${LR} [data-atc-lr=list]>.row .gp-btn::before{content:"";width:18px;height:18px;flex:none;background:currentColor;-webkit-mask:${MASK('sheet')};mask:${MASK('sheet')}}
${LR} :is(.atc-lr-list,[data-atc-lr=list]>.d-flex){flex:1 1 100%;min-width:0}${LR} [data-atc-lr=list]>.d-flex{margin:0!important;padding:12px 20px;border-top:1px solid ${OV}}
.atc-lr-tbl{overflow-x:auto;font-size:13px;line-height:18px;color:${OS}}.atc-lr-g{display:grid;${LR_GRID}}
.atc-lr-g>div{min-width:0;padding:0 12px;display:flex;flex-direction:column;justify-content:center}.atc-lr-g>div:first-child{padding-left:20px}.atc-lr-g>div:last-child{padding-right:16px;flex-direction:row;align-items:center;justify-content:flex-end}
.atc-lr-g.is-h>div{height:44px;background:color-mix(in srgb,${OS} 5%,transparent);color:${OSV};font-size:12px;font-weight:600;letter-spacing:var(--x-title-ls);text-transform:var(--x-title-tt)}
.atc-lr-g.is-r{min-height:60px}.atc-lr-g.is-r>div{border-top:1px solid ${OV}}.atc-lr-g.is-r:hover>div{background:${LAYER(5)}}
.atc-lr-d{align-self:flex-start;padding:0;border:0;background:transparent;color:var(--x-ink);font-size:13px;font-weight:700;text-align:left;text-decoration:underline;text-underline-offset:3px}
.atc-lr-sub{font-size:12px;color:${OSV}}.atc-lr-by{font-weight:600}.atc-lr-num{font-family:var(--x-font-num);font-weight:600;white-space:nowrap}
.atc-lr-ty{display:inline-flex;align-items:center;gap:10px;font-weight:600}.atc-lr-ty .atc-v-ico{width:30px;height:30px}.atc-lr-ty .atc-v-ico svg{width:16px;height:16px}
.atc-lr-st{align-self:flex-start;height:26px;display:inline-flex;align-items:center;gap:6px;padding:0 10px;border-radius:var(--x-r-chip);font-size:12px;font-weight:700;white-space:nowrap}.atc-lr-st::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
.atc-lr-ib{width:40px;height:40px;display:grid;place-items:center;border:0;border-radius:50%;background:transparent;color:var(--x-ink);transition:background-color var(--x-effects)}.atc-lr-ib:hover{background:${LAYER(8)}}
.atc-lr-ib.is-del{color:var(--x-danger)}.atc-lr-ib:disabled{opacity:.38;cursor:default;background:transparent}.atc-lr-ib svg{width:18px;height:18px}
.atc-lr-empty{padding:48px 20px;border-top:1px solid ${OV};display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center}.atc-lr-empty .atc-v-ico{width:72px;height:72px;clip-path:var(--x-sh-i4)}
.atc-lr-empty b{font:600 16px/22px var(--x-font-display);text-transform:var(--x-title-tt)}.atc-lr-empty span{font-size:13px;color:${OSV}}
@media (max-width: 1365px){.atc-lr-rings,.atc-lr-cnt{grid-template-columns:repeat(2,minmax(0,1fr))}}`;
const SKIN_CSS = `
${R}{--theme-color:var(--x-fill)!important;--primary-color:var(--x-ink);--bg-grey:${MSC('surface-container')};--secondary:var(--x-fill);--color-light_blue:var(--x-tile-2);--color-sky_blue:var(--x-tile);
 --text-primary:var(--x-ink);--text-grey:${OSV};--text-light:${OS};--light:${MSC('surface-container')};--dark:${OS};--bgWhiteSmoke:var(--x-tile);--bgCyanBlue:var(--x-tile);--bgBluishCyan:var(--x-tile);
 --bgCyan:var(--x-tile);--bgBluishCyanDark:var(--x-tile-2);--bgDarkGrey:${OV};--bgYellowGreen:var(--x-ok-container);--dangerRed:var(--x-danger-container);--bgteapink:var(--x-home-container);
 --bgOrangyRose:var(--x-tense-container);--bgYellowOrange:var(--x-tense-container);--bg-yellowish:var(--x-tense-container);--text-cyanblue:var(--x-ink);scrollbar-color:${OV} var(--x-page)}
${R} body{background:var(--x-page)!important;color:${OS}}
${R} body::before{content:"";position:fixed;inset:-6%;z-index:-1;pointer-events:none;display:var(--x-mesh-d);background:var(--x-mesh);animation:var(--x-drift);animation-play-state:var(--x-anim);will-change:transform}
${R} #global-portal{background:transparent!important;color:${OS};font-family:var(--x-font-body)}
${R} nav.gp-main-navbar{background:var(--x-nav)!important;box-shadow:0 1px 0 var(--x-nav-border)!important;border:0!important}
${R} .gp-main-navbar .navbar-brand{color:${OS}!important;font-family:var(--x-font-display);font-variation-settings:var(--x-display-fvs);text-transform:var(--x-title-tt);letter-spacing:var(--x-title-ls)}
${R} .gp-main-navbar .nav-link{color:${OSV}!important;border-radius:var(--x-r-btn);font-weight:600}${R} .gp-main-navbar .nav-link:hover{background:${LAYER(8)}}
${R} .header-icons :is(.bg-icon,.bg-iconEmp) .icon-link,${R} .header-icons .fa-calendar{background-color:var(--x-tile)!important;color:${OSV}!important;border-radius:50%}
${R} .header-icons .bg-iconWider .icon-link{background-color:var(--x-tile)!important;color:${OSV}!important;border-radius:var(--x-r-btn);font-weight:600;white-space:nowrap}
${RD} .header-icons img[src*=websoft i],${RD} .header-icons .bg-iconWider.cursor-pointer .icon-link>svg:only-child{filter:brightness(0) invert(.88)}
/* Header icons: the host's coloured SVGs take the design's on-surface-variant; the avatar's dropdown button drops its default face. */
${R} .header-icons .bg-icon .icon-link{color:${OSV}!important}
${R} .header-icons .bg-icon .icon-link svg :is(path,circle,rect,ellipse,line,polyline,polygon)[fill]:not([fill=none]):not([fill^="url"]){fill:currentColor}
${R} .header-icons .bg-icon .icon-link svg :is(path,circle,rect,ellipse,line,polyline,polygon)[stroke]:not([stroke=none]){stroke:currentColor}
${R} .gp-user-profile .dropdown-toggle{background:transparent!important;color:${OSV}!important;box-shadow:none!important}
${R} #global-portal .gp-navbar-link .fa-calendar{background:transparent!important;color:${OSV}!important}
${R} #sidebarNav{background:var(--x-glass)!important;border:var(--x-card-border);box-shadow:var(--x-card-shadow)}
${R} #sidebarNav .sidebar-icons-link{background:transparent!important;clip-path:var(--x-sh-avatar);transition:clip-path var(--x-spatial),background-color var(--x-effects)}
${R} #sidebarNav .sidebar-icons-link:is(:hover,.selected){background:var(--x-tile-2)!important}${R} #sidebarNav .sidebar-icons-link:hover{clip-path:var(--x-sh-i4)}
${R} #sidebarNav .sidebar-icons-link [stroke]:not([stroke=none]){stroke:${OSV}!important}${R} #sidebarNav .sidebar-icons-link :is([fill=white i],[fill='#fff' i],[fill='#ffffff' i]){fill:${OSV}}
${R} #sidebarNav .sidebar-icons-link.selected [stroke]:not([stroke=none]){stroke:var(--x-on-tile-2)!important}
${R} :is(.body_content .inside-section,.attendance-details-wrapper,.tab-content-inner-admin,#attendence-record-tab>.attendence-inner){background:var(--x-region)!important;border:0!important;box-shadow:none!important;border-radius:var(--x-r-region)!important}
/* Bootstrap 5's border utilities force #dee2e6 !important: the white hairlines on dark themes. */
${R} #global-portal :is(.border,.border-top,.border-bottom,.border-start,.border-end){border-color:${OV}!important}
${R} #global-portal hr{border:0;height:1px;background:${OV};color:${OV};opacity:1}
/* A card inside a card (Spotlight's carousel): only the outer one draws chrome. */
${R} #global-portal .box-widget .box-widget{background:transparent!important;border:0!important;box-shadow:none!important;border-radius:0!important}
/* Footer strip (Weather | Food | Prayer): three cards, no rule line; the weather block loses its divider. */
${R} #global-portal .gp-footer .gap-footer-inner{border-top:0!important;padding-top:0!important}
${R} .gp-footer .gap-footer-inner>.row{--bs-gutter-x:12px;align-items:stretch}
${R} :is(weather-widget,app-food-menu-widget){display:block;height:100%}${R} .gp-footer .gap-footer-inner .footer-col{height:100%;box-sizing:border-box;padding:8px 14px;background:var(--x-card);border:var(--x-card-border);box-shadow:var(--x-card-shadow);border-radius:var(--x-r-card);clip-path:var(--x-card-clip)}
${R} #global-portal weather-widget .footer-title,${R} #global-portal weather-widget :is(table,tr,td,th){border:0!important}
${R} .box-widget{background:var(--x-card)!important;border:var(--x-card-border)!important;box-shadow:var(--x-card-shadow)!important;border-radius:var(--x-r-card)!important;color:${OS}}
${R} :is(.box-widget-title,.box-widget h5,.box-widget h6,#attendence-record-tab h6){font-family:var(--x-font-display);font-variation-settings:var(--x-display-fvs);text-transform:var(--x-title-tt);letter-spacing:var(--x-title-ls);color:${OS}!important}
/* #global-portal: EGP's own "#global-portal .text-black{color:#333!important}" carries an ID; the tab rules carry one more class. */
${R} #global-portal :is(.text-black,.text-dark,.text-body)${NWW}{color:${OS}!important}
${R} #global-portal :is(.text-grey,.text-secondary,.text-muted,.timline-font-color,.box-widget small)${NWW}{color:${OSV}!important}
${R} :is(.color-theme,.text-primary,.box-widget a:not(.nav-link,.btn))${NWW}{color:var(--x-ink)!important}
${RD} #global-portal :is([style*='color:#333'],[style*='color: #333'],[style*='color:#000'],[style*='color: #000'],[style*='color:black'],[style*='color: black'])${NWW}{color:${OS}!important}
${R} :is(.bg-white,.t-heading)${NW}:not(.sidebar-icons-link){background-color:var(--x-card)!important}${R} .bg-light${NW}{background-color:var(--x-tile)!important}
${R} #global-portal :is(.box-widget,.gp-footer) :is(button.nav-link,.box-widget-title-new){background:${MSC('surface-container-highest')}!important;color:${OSV}!important;border:0!important;border-radius:var(--x-r-btn-inner)!important;
 font-weight:700;clip-path:var(--x-btn-clip);transition:border-radius var(--x-spatial-fast),background-color var(--x-effects)}
${R} #global-portal :is(.box-widget,.gp-footer) :is(button.nav-link.active,.box-widget-title-new.active,span.selected){background:var(--x-fill)!important;color:var(--x-on-fill)!important;border-radius:var(--x-r-btn)!important;box-shadow:var(--x-glow)}
${R} .box-widget .highlighted-content{background:var(--x-tile)!important;color:${OS}!important;border-radius:var(--x-r-card-sm)}
${R} :is(.Profile-img,.box-widget img.rounded-circle){clip-path:var(--x-sh-avatar);border-radius:0!important;transition:clip-path var(--x-spatial)}
${R} app-personal-info-widget .Profile-img:hover{clip-path:var(--x-sh-avatar-2)}
${R} :is(.gp-user-img,.sup-img,app-gm-widget img){clip-path:var(--x-sh-avatar);border-radius:0!important;transition:clip-path var(--x-spatial)}
${R} :is(.gp-user-img,.sup-img,app-gm-widget img):hover{clip-path:var(--x-sh-avatar-2)}
${R} app-team-info-widget li:nth-child(6n+2) .gp-user-img{clip-path:var(--x-sh-i1)}${R} app-team-info-widget li:nth-child(6n+3) .gp-user-img{clip-path:var(--x-sh-i2)}${R} app-team-info-widget li:nth-child(6n+4) .gp-user-img{clip-path:var(--x-sh-i3)}${R} app-team-info-widget li:nth-child(6n+5) .gp-user-img{clip-path:var(--x-sh-i4)}${R} app-team-info-widget li:nth-child(6n+6) .gp-user-img{clip-path:var(--x-sh-i5)}
${R} #global-portal .box-widget :is(span.fs-2.timline-font-color,app-personal-info-widget .text-primary.fs-4){color:var(--x-ink)!important;font-family:var(--x-font-num);font-variation-settings:var(--x-num-fvs);font-weight:700;line-height:1.1;text-shadow:var(--x-glow-text)}
/* Health: four tiles, icon shape (mountDecor) over the value in the number font over the label; Donor joins the header row. */
${R} app-health-widget>.box-widget{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto 1fr;column-gap:8px;align-items:center}
${R} app-health-widget>.box-widget>.d-flex{grid-area:1/1}${R} app-health-widget>.box-widget>strong{grid-area:1/2;white-space:nowrap}
${R} #global-portal app-health-widget ul{grid-area:2/1/3/3;align-self:stretch;display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:8px 0 0!important}
${R} app-health-widget li{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:8px 2px;border-radius:var(--x-r-card-sm);background:var(--x-tile);min-width:0}
${R} app-health-widget li>img{display:none}
.atc-hico{display:none}${R} .atc-hico{width:36px;height:36px;display:grid;place-items:center;flex:none}${R} .atc-hico svg{width:20px;height:20px}
${R} #global-portal app-health-widget li>span.d-block{order:2;font-size:11px;font-weight:600;color:${OSV};white-space:nowrap}
${R} #global-portal app-health-widget li>span.timline-font-color{order:1;font-family:var(--x-font-num);font-size:14px!important;font-weight:700;color:var(--x-ink)!important;white-space:nowrap}
${R} #global-portal app-health-widget :is(small,strong){font-size:11px!important;font-weight:500!important;color:${OSV}!important}
/* Co-workers: 52px shaped tonal avatars, one shape each; online is a dot outside the shape. */
${R} .atc-c-co-workers .box-widget-title .atc-n{margin-left:6px;font-family:var(--x-font-body);font-size:12px;font-weight:500;color:${OSV};text-transform:none;letter-spacing:0}
${R} #global-portal .atc-c-co-workers ul.team-members-list{display:flex;flex-wrap:wrap;gap:8px;margin:0;padding:0}
${R} #global-portal .atc-c-co-workers li.team-member{margin:0!important;list-style:none}
${R} #global-portal .atc-c-co-workers .team-member .fig-pod{position:relative;width:52px!important;height:52px!important;margin:0!important;border:0!important;box-shadow:none!important;background:none!important}
${R} #global-portal .atc-c-co-workers .team-member .fig-pod img{width:52px!important;height:52px!important;border:0!important;object-fit:cover;background:var(--x-tile-2);clip-path:var(--x-sh-i1)}
${R} #global-portal .atc-c-co-workers .team-member:nth-child(6n+2) .fig-pod img{background:var(--x-tile-3);clip-path:var(--x-sh-i2)}${R} #global-portal .atc-c-co-workers .team-member:nth-child(6n+3) .fig-pod img{background:${MSC('surface-container-highest')};clip-path:var(--x-sh-i3)}
${R} #global-portal .atc-c-co-workers .team-member:nth-child(6n+4) .fig-pod img{clip-path:var(--x-sh-i4)}${R} #global-portal .atc-c-co-workers .team-member:nth-child(6n+5) .fig-pod img{background:var(--x-tile-3);clip-path:var(--x-sh-i5)}
${R} #global-portal .atc-c-co-workers .team-member:nth-child(6n) .fig-pod img{background:${MSC('surface-container-highest')};clip-path:var(--x-sh-i6)}
${R} #global-portal .atc-c-co-workers .team-member .fig-pod img:hover{clip-path:var(--x-sh-avatar-2)}
${R} .atc-c-co-workers .fig-pod.active::after{content:"";position:absolute;right:0;bottom:2px;width:10px;height:10px;border-radius:50%;background:var(--x-ok);box-shadow:0 0 0 2px var(--x-card)}
${R} .atc-c-co-workers .fig-pod::before{display:none!important}
/* Team members, empty: icon tile + line, centred (mountDecor). */
.atc-deco{display:none}${R} .atc-deco{display:flex}
${R} .atc-v-empty.is-col{flex-direction:column;justify-content:center;gap:10px;text-align:center}
${R} .atc-c-co-workers .atc-deco .atc-v-ico{width:72px;height:72px;clip-path:var(--x-sh-i3)}${R} .atc-c-co-workers .atc-deco b{font-size:14px;font-weight:600;color:${OS}}
${R} .atc-c-co-workers .flex-grow-1.justify-content-around{justify-content:center!important}
/* Awards: a tile per person, star badge on the avatar. */
${R} #global-portal .atc-c-company-awards .carousel-item>.d-flex{gap:8px;justify-content:stretch!important;margin:0!important}
${R} #global-portal .atc-c-company-awards .gp-user-vertical-fig{flex:1 1 0;width:auto!important;min-width:0;padding:12px 8px 10px;gap:4px;border-radius:var(--x-r-card-sm);background:var(--x-tile)}
${R} #global-portal .atc-c-company-awards .fig-pod{position:relative;width:52px!important;height:52px!important;margin:4px 0 0!important;border:0!important;box-shadow:none!important;background:none!important}
${R} #global-portal .atc-c-company-awards .fig-pod img{width:52px!important;height:52px!important;border:0!important;border-radius:0!important;object-fit:cover;background:${MSC('surface-container-highest')};clip-path:var(--x-sh-avatar)}
${R} .atc-c-company-awards .fig-pod::before{content:"";position:absolute;right:-8px;top:-6px;z-index:1;width:24px;height:24px;background:${MSC('tertiary')};clip-path:var(--x-sh-badge)}
${R} .atc-c-company-awards .fig-pod::after{content:"";position:absolute;right:-3px;top:-1px;z-index:2;width:14px;height:14px;background:${MSC('on-tertiary')};-webkit-mask:${MASK('star')};mask:${MASK('star')}}
${R} #global-portal .atc-c-company-awards figcaption{max-width:100%;text-transform:none!important}
${R} #global-portal .atc-c-company-awards figcaption strong{font-size:13px;line-height:17px;font-weight:700;color:${OS};overflow:hidden;text-overflow:ellipsis}
${R} #global-portal .atc-c-company-awards figcaption small{font-size:11px!important;color:${OSV}!important}
${R} .atc-c-company-awards .comments-icon{z-index:3}
/* Recognition: a plain title (the host's lone tab), 36px numbers; only Awards keeps the accent. */
${R} #global-portal .box-widget.atc-c-recognition button.nav-link.nav-link{background:transparent!important;color:${OS}!important;padding:0!important;box-shadow:none!important;clip-path:none;font:600 15px/20px var(--x-font-display)!important;font-variation-settings:var(--x-display-fvs);letter-spacing:var(--x-title-ls);text-transform:var(--x-title-tt)}
${R} #global-portal .atc-c-recognition span.fs-2{font-size:36px!important;line-height:40px}${R} #global-portal .atc-c-recognition span.fs-2:not(.pointer-cr){color:${OS}!important;text-shadow:none}
${R} #global-portal .atc-c-recognition .text-center>small{font-size:11px!important;font-weight:600}
/* Happening: each headline a tile row with an icon tile; the pane's repeated heading goes. */
${R} .atc-c-happening-around-me .tab-pane>small{display:none}
${R} #global-portal .atc-c-happening-around-me ul.news-scroll{display:flex;flex-direction:column;gap:6px;margin:4px 0 0;padding:0!important}
${R} .atc-c-happening-around-me ul.news-scroll>li{list-style:none;position:relative;display:flex;align-items:center;min-height:40px;box-sizing:border-box;padding:6px 8px 6px 46px;border-radius:var(--x-r-card-sm);background:var(--x-tile);font-size:11px;line-height:15px}
${R} .atc-c-happening-around-me ul.news-scroll>li::before{content:"";position:absolute;left:8px;top:50%;margin-top:-14px;width:28px;height:28px;background:var(--x-tile-2);clip-path:var(--x-sh-i1)}
${R} .atc-c-happening-around-me ul.news-scroll>li::after{content:"";position:absolute;left:14px;top:50%;margin-top:-8px;width:16px;height:16px;background:var(--x-on-tile-2);-webkit-mask:${MASK('news')};mask:${MASK('news')}}
${R} #global-portal .atc-c-happening-around-me ul.news-scroll a{color:${OS}!important;text-decoration:none;font-size:11px}
${R} #global-portal .atc-c-happening-around-me ul.news-scroll a:hover{color:var(--x-ink)!important}
/* Sub-header: a glass toolbar pill (menu button + links), the date, the active-users chip. */
${R} .body_content>.justify-content-between:first-child{gap:6px;padding:8px 0 4px 8px!important;white-space:nowrap}
${R} #global-portal #sidebar-toggle-btn{width:36px;height:36px;margin:0!important;padding:0;display:grid;place-items:center;border:0;border-radius:var(--x-r-btn) 4px 4px var(--x-r-btn);background:var(--x-glass)!important;color:${OSV}}
${R} #sidebar-toggle-btn svg :is([stroke]:not([stroke=none])){stroke:currentColor}${R} #sidebar-toggle-btn svg :is([fill]:not([fill=none])){fill:currentColor}
${R} #global-portal .body_content .gp-users-detail.mr-auto{height:36px;box-sizing:border-box;display:flex;align-items:center;gap:2px;margin:0 auto 0 -4px!important;padding:0 6px;border-radius:4px var(--x-r-btn) var(--x-r-btn) 4px;background:var(--x-glass)}
${R} .body_content .gp-users-detail.mr-auto>span.margin-r5{display:none}
${R} #global-portal .body_content .gp-users-detail.mr-auto>:is(a,span:not(.margin-r5)){height:28px;display:flex!important;align-items:center;gap:6px;padding:0 10px;border-radius:var(--x-r-btn);text-decoration:none;cursor:pointer;transition:background-color var(--x-effects)}
${R} .body_content .gp-users-detail.mr-auto>:is(a,span):hover{background:${LAYER(8)}}
${R} #global-portal .body_content .gp-users-detail.mr-auto>* span{margin:0!important;padding:0!important;font-size:12px!important;font-weight:600;letter-spacing:.4px;text-transform:uppercase;color:${OS}!important}
${R} #global-portal .body_content .gp-users-detail.mr-auto>* span.fs-9{font-size:10px!important;font-weight:500;letter-spacing:0;color:${OSV}!important}
${R} #global-portal .body_content .gp-users-detail.mr-auto i{margin:0!important;font-size:15px;color:var(--x-ink)!important}
${R} #global-portal .body_content .gp-users-detail.justify-content-end{gap:10px!important}
${R} #global-portal .body_content .gp-users-detail.justify-content-end :is(span.fs-md,.fa-calendar){font-size:12px!important;font-weight:500;color:${OSV}!important}
${R} #global-portal .body_content .gp-users-detail.justify-content-end>span.fs-md{height:28px;display:flex;align-items:center;gap:6px;padding:0 12px;border-radius:var(--x-r-chip);background:var(--x-tile);color:${OS}!important}
${R} #global-portal .body_content .gp-users-detail.justify-content-end>span.fs-md>.timline-font-color{font-family:var(--x-font-num);font-weight:700;color:var(--x-ink)!important}
/* Nav: the brand's badge shape; Assign Practice as a tile-3 pill. */
${R} .gp-main-navbar .navbar-brand{font-size:20px;font-weight:700}
${R} .gp-main-navbar .navbar-brand::before{content:"";display:inline-block;width:28px;height:28px;margin-right:10px;vertical-align:middle;background:var(--x-fill);clip-path:var(--x-sh-badge)}
${R} .header-icons .bg-iconEmp .icon-link.icon-link{height:36px;display:flex;align-items:center;padding:0 16px 0 12px;background:var(--x-tile-3)!important;color:var(--x-on-tile-3)!important;border-radius:var(--x-r-btn)!important;clip-path:var(--x-btn-clip);font-size:14px;font-weight:600;white-space:nowrap}
${R} .box-widget.list-widget{display:flex;flex-direction:column}${R} #global-portal .box-widget.list-widget>ul.news-scroll{flex:1 1 0;min-height:0;max-height:none;padding-left:0!important}
${R} .list-widget>ul.news-scroll>li{list-style:none!important;position:relative;min-height:30px;padding:4px 0 4px 34px;color:${OSV}!important}
${R} .list-widget>ul.news-scroll>li::before{content:"";position:absolute;left:0;top:3px;width:26px;height:26px;background:var(--x-danger-container);clip-path:var(--x-sh-i5)}
${R} .list-widget>ul.news-scroll>li::after{content:"";position:absolute;left:6px;top:9px;width:14px;height:14px;background:var(--x-on-danger-container);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z'/%3E%3C/svg%3E") center/contain no-repeat}
${R} .list-widget>ul.news-scroll>li:nth-child(3n+2)::before{background:var(--x-tile-2);clip-path:var(--x-sh-i1)}${R} .list-widget>ul.news-scroll>li:nth-child(3n+2)::after{background:var(--x-on-tile-2)}
${R} .list-widget>ul.news-scroll>li:nth-child(3n)::before{background:var(--x-tile-3);clip-path:var(--x-sh-i2)}${R} .list-widget>ul.news-scroll>li:nth-child(3n)::after{background:var(--x-on-tile-3)}
${R} app-resource-center-widget figure:nth-child(5n+1) .fig-pod img{clip-path:var(--x-sh-i1)}${R} app-resource-center-widget figure:nth-child(5n+2) .fig-pod img{clip-path:var(--x-sh-i2)}${R} app-resource-center-widget figure:nth-child(5n+3) .fig-pod img{clip-path:var(--x-sh-i3)}${R} app-resource-center-widget figure:nth-child(5n+4) .fig-pod img{clip-path:var(--x-sh-i4)}${R} app-resource-center-widget figure:nth-child(5n+0) .fig-pod img{clip-path:var(--x-sh-i5)}${R} app-resource-center-widget .fig-pod img{border-radius:0!important;transition:clip-path var(--x-spatial)}${R} app-resource-center-widget .fig-pod img:hover{clip-path:var(--x-sh-avatar-2)}
${R} specialpackages-widget .col-md-4:nth-child(3n+1) .Special-widget-Icon img{clip-path:var(--x-sh-i4)}${R} specialpackages-widget .col-md-4:nth-child(3n+2) .Special-widget-Icon img{clip-path:var(--x-sh-i1)}${R} specialpackages-widget .col-md-4:nth-child(3n+0) .Special-widget-Icon img{clip-path:var(--x-sh-i6)}${R} specialpackages-widget .Special-widget-Icon img{border-radius:0!important;transition:clip-path var(--x-spatial)}${R} specialpackages-widget .Special-widget-Icon img:hover{clip-path:var(--x-sh-avatar-2)}
${R} .prayer-col{padding:2px 6px;border-radius:var(--x-r-chip);clip-path:var(--x-btn-clip);transition:background-color var(--x-effects),color var(--x-effects)}
${R} .prayer-col.atc-now{background:var(--x-fill);color:var(--x-on-fill);box-shadow:var(--x-glow)}${R} #global-portal .prayer-col.atc-now small{color:inherit!important}
${R} #global-portal .collapse-sidebar{border:0!important}
${R} #global-portal .collapse-sidebar i{background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important;border-radius:0 999px 999px 0;box-shadow:var(--x-card-shadow);clip-path:var(--x-btn-clip);transition:background-color var(--x-effects)}
${R} #global-portal .collapse-sidebar i:hover{background:var(--x-fill)!important;color:var(--x-on-fill)!important}
/* RENDER-OVER: a card with a view hides its host content (kept, for Angular and for forwarded clicks). */
.atc-view{display:none}${R} .box-widget.atc-over>:not(.atc-view){display:none!important}
${R} .atc-over>.atc-view{display:flex;flex-direction:column;gap:8px;height:100%;min-height:100%;box-sizing:border-box;font-family:var(--x-font-body);font-size:12px;line-height:16px;color:${OS}}
${R} .atc-view [data-fwd]{cursor:pointer}
.atc-v-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
${R} #global-portal .atc-view .atc-v-t{margin:0!important;font-size:15px!important;line-height:20px!important;font-weight:600!important;color:inherit!important}${R} #global-portal .atc-view :is(small,.atc-v-sup small){color:inherit!important}
${R} #global-portal .atc-view .atc-v-link{color:var(--x-ink)!important}${R} #global-portal .atc-c-careers .atc-view .atc-v-link{color:var(--x-hero-ink)!important}
${R} #global-portal .atc-view .atc-v-news a{color:${OSV}!important}${R} #global-portal .atc-view .atc-v-news a:hover{color:${OS}!important}
.atc-v-t{margin:0;font:600 15px/20px var(--x-font-display);font-variation-settings:var(--x-display-fvs);letter-spacing:var(--x-title-ls);text-transform:var(--x-title-tt);color:inherit;white-space:nowrap}
.atc-v-link{font-weight:700;color:var(--x-ink);white-space:nowrap}.atc-v-link:hover{text-decoration:underline}
.atc-v-chip{height:24px;display:inline-flex;align-items:center;gap:6px;padding:0 10px;border-radius:var(--x-r-chip);background:var(--x-tile);font-weight:600;white-space:nowrap}
.atc-v-chip i{font-style:normal;font-weight:500;color:${OSV}}
.atc-v-big{font-family:var(--x-font-num);font-variation-settings:var(--x-num-fvs);font-weight:700;font-variant-numeric:tabular-nums;color:var(--x-ink);text-shadow:var(--x-glow-text)}
.atc-v-mute{color:${OSV}}.atc-v-strong{font-size:14px;line-height:20px;font-weight:600}
.atc-v-ico{display:grid;place-items:center;flex:none;background:var(--x-tile-2);color:var(--x-on-tile-2)}.atc-v-ico svg{width:55%;height:55%}
.atc-v-empty{flex:1;display:flex;align-items:center;gap:14px}
.atc-v-empty .atc-v-ico{width:64px;height:64px;clip-path:var(--x-sh-i4)}
.atc-c-approval .atc-v-ico{background:var(--x-ok-container);color:var(--x-on-ok-container)}.atc-c-birthday .atc-v-ico{width:48px;height:48px;background:var(--x-tile-3);color:var(--x-on-tile-3);clip-path:var(--x-sh-i2)}
.atc-v-stack{display:flex;flex-direction:column;gap:2px;min-width:0}
/* Stock (Timeline v2). */
.atc-v-stock{display:flex;align-items:baseline;gap:10px;font-family:var(--x-font-display);font-size:16px;font-weight:700}
.atc-v-stock .atc-v-big{font-size:44px;line-height:48px}
.atc-v-news{display:flex;flex-direction:column;gap:4px;font-size:11px;line-height:15px;color:${OSV}}
.atc-v-news a{display:flex;gap:6px;color:inherit!important;text-decoration:none}.atc-v-news a:hover{color:${OS}!important}
.atc-v-news a::before{content:"";width:6px;height:6px;margin-top:5px;flex:none;background:var(--x-ink);clip-path:var(--x-sh-i4)}
/* Careers: a hero card, 64px count. */
${R} .box-widget.atc-c-careers{background:var(--x-hero)!important;box-shadow:var(--x-hero-shadow)!important;color:var(--x-on-hero)}
.atc-c-careers .atc-v-link{color:var(--x-hero-ink)}
.atc-v-count{flex:1;display:flex;align-items:center;gap:10px}.atc-v-count .atc-v-big{font-size:64px;line-height:64px;color:var(--x-hero-ink)}
.atc-v-count .atc-v-strong{font-size:13px;line-height:17px}
/* Documents: the count inside a shape. */
.atc-v-doc{flex:1;display:flex;align-items:center;gap:10px}
.atc-v-doc .atc-v-ico{width:44px;height:44px;clip-path:var(--x-sh-i6);background:var(--x-ok-container);color:var(--x-on-ok-container);font:700 20px var(--x-font-num)}
.atc-v-doc .atc-v-ico.is-bad{background:var(--x-danger-container);color:var(--x-on-danger-container)}
.atc-v-doc .atc-v-strong{font-size:11px;line-height:14px}
/* Leadership + supervisor (app-gm-widget), sized by the card (a container): leader tiles share the height and line up with the
   supervisor's edges; narrow, the supervisor drops under them as a row. */
.atc-v-lw{container-type:inline-size;height:100%}
.atc-v-lead{display:grid;grid-template-columns:minmax(0,1fr) clamp(118px,34%,160px);gap:10px;height:100%}
.atc-v-leads{display:grid;grid-auto-rows:minmax(0,1fr);gap:8px;min-width:0}
.atc-v-person{display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:var(--x-r-card-sm);background:var(--x-tile);min-width:0}
.atc-v-person img,.atc-v-sup img{flex:none;object-fit:cover;background:${MSC('surface-container-highest')};clip-path:var(--x-sh-avatar)}
.atc-v-person img{width:44px;height:44px}.atc-v-person:nth-child(2) img{clip-path:var(--x-sh-i3)}
.atc-v-person b{display:block;font-size:14px;line-height:20px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.atc-v-person span{display:block;color:${OSV};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.atc-v-sup{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:8px;border-radius:var(--x-r-card-sm);background:var(--x-tile-2);color:var(--x-on-tile-2);text-align:center;min-width:0}
.atc-v-sup small{font-size:11px;font-weight:700;letter-spacing:.6px;text-transform:uppercase}
.atc-v-av{position:relative;flex:none;display:inline-flex}.atc-v-av.is-on::after{content:"";position:absolute;right:0;bottom:2px;width:10px;height:10px;border-radius:50%;background:var(--x-ok);box-shadow:0 0 0 2px var(--x-tile)}.atc-v-sup .atc-v-av.is-on::after{box-shadow:0 0 0 2px var(--x-tile-2)}
.atc-v-sup img{width:56px;height:56px}.atc-v-sup b{font-size:14px;font-weight:700;white-space:nowrap}.atc-v-sup span{font-size:11px;white-space:nowrap}
.atc-v-sup b,.atc-v-sup span{max-width:100%;overflow:hidden;text-overflow:ellipsis}
@container (max-width: 420px){.atc-v-lead{gap:8px}.atc-v-person{gap:8px;padding:8px 10px}.atc-v-person img{width:36px;height:36px}.atc-v-sup img{width:48px;height:48px}.atc-v-sup b{font-size:13px}}
@container (max-width: 340px){.atc-v-lead{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto}
 .atc-v-sup{display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-areas:"av k" "av n" "av r";align-content:center;column-gap:12px;row-gap:1px;justify-items:start;align-items:center;padding:10px 14px;text-align:left}
 .atc-v-sup small{grid-area:k}.atc-v-sup .atc-v-av{grid-area:av}.atc-v-sup b{grid-area:n}.atc-v-sup span{grid-area:r}.atc-v-sup img{width:40px;height:40px}}
/* Shared view parts: connected tab group, pager, icon action. */
.atc-v-seg{display:flex;gap:2px;min-width:0}
.atc-v-seg>span{height:26px;display:flex;align-items:center;justify-content:center;padding:0 9px;box-sizing:border-box;font-size:11px;font-weight:700;white-space:nowrap;background:${MSC('surface-container-highest')};color:${OSV};
 border-radius:var(--x-r-btn-inner);clip-path:var(--x-btn-clip);transition:border-radius var(--x-spatial-fast),background-color var(--x-effects)}
.atc-v-seg>span:first-child{border-radius:var(--x-r-btn) var(--x-r-btn-inner) var(--x-r-btn-inner) var(--x-r-btn)}.atc-v-seg>span:last-child{border-radius:var(--x-r-btn-inner) var(--x-r-btn) var(--x-r-btn) var(--x-r-btn-inner)}
.atc-v-seg>span.is-on{background:var(--x-fill);color:var(--x-on-fill);border-radius:var(--x-r-btn);box-shadow:var(--x-glow)}
.atc-v-seg.is-lg>span{height:28px;padding:0 12px;font-size:12px}.atc-v-seg.is-fill{flex:1}.atc-v-seg.is-fill>span{flex:1 1 0}.atc-v-seg.is-fill>span.is-on{flex:1.2 1 0}
.atc-v-pg{display:flex;gap:2px;flex:none}.atc-v-pg>span{width:26px;height:26px;display:grid;place-items:center;border-radius:50%;background:${MSC('surface-container-highest')};color:${OSV}}
.atc-v-pg svg{width:18px;height:18px}.atc-v-pg .is-prev svg,.atc-v-ev.is-prev svg{transform:scaleX(-1)}
.atc-v-act{width:28px;height:28px;display:grid;place-items:center;flex:none;border-radius:50%;color:${OSV};transition:background-color var(--x-effects)}.atc-v-act:hover{background:${LAYER(8)}}.atc-v-act svg{width:18px;height:18px}
/* Spotlight (design: Spotlight Card Redesign · A Focus card) at the design's sizes, from the theme's tokens and shapes so
   every Display Theme draws it its own way. Sized by the card (a container): narrower than the design's 308px of content,
   Recommend keeps its icon, then the pick and the buttons shrink (the actions row stays one line: the pager gives way),
   then, under 200px, the pick stacks over the actions and the pager on rows of their own; long text ends
   in "…" as in the design. */
.atc-v-sl{container-type:inline-size;display:flex;flex-direction:column;gap:14px;height:100%;min-height:0}
.atc-v-sl>.atc-v-head{flex-wrap:nowrap;gap:8px;min-width:0}
${R} #global-portal .atc-v-sl .atc-v-t{font-size:15px!important;line-height:20px!important;font-weight:700!important;letter-spacing:-.01em}
.atc-v-sl-date{flex:none;padding:3px 8px;border:1px solid ${OV};border-radius:var(--x-r-chip);background:${LAYER(8)};color:${OSV};font-size:11px;line-height:14px;font-weight:500;white-space:nowrap}
.atc-v-sl-rec{flex:none;margin-left:auto;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 12px;box-sizing:border-box;border:1px solid color-mix(in srgb,var(--x-on-tile-2) 30%,transparent);border-radius:var(--x-r-btn);clip-path:var(--x-btn-clip);background:var(--x-tile-2);color:var(--x-on-tile-2);font-size:12px;line-height:16px;font-weight:600;white-space:nowrap;transition:filter var(--x-effects)}
.atc-v-sl-rec:hover{filter:brightness(1.08)}.atc-v-sl-rec svg{flex:none;width:15px;height:15px}
.atc-v-sl-who{flex:1;min-height:0;display:flex;align-items:center;gap:14px}
.atc-v-sl-av{flex:none;width:56px;height:56px;padding:2px;box-sizing:border-box;clip-path:var(--x-sh-avatar);background:conic-gradient(from 200deg,${MSC('primary')},${MSC('tertiary')},${MSC('secondary')},${MSC('primary')})}
.atc-v-sl-av img{display:block;width:100%;height:100%;object-fit:cover;clip-path:var(--x-sh-avatar);background:${MSC('surface')}}
.atc-v-sl-who .atc-v-stack{flex:1;min-width:0;gap:2px}.atc-v-sl-who .atc-v-stack>*{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.atc-v-sl-who .atc-v-stack>b{font-size:16px;line-height:20px;font-weight:700;letter-spacing:-.01em}
.atc-v-sl-who .atc-v-stack>span:not(.atc-v-sl-by){font-size:12.5px;line-height:16px;color:${OSV}}
.atc-v-sl-who .atc-v-stack>.atc-v-sl-by{display:flex;align-items:center;gap:5px;margin-top:4px;font-size:11.5px;line-height:15px;color:${OSV}}
.atc-v-sl-by svg{flex:none;width:12px;height:12px;color:${MSC('tertiary')}}.atc-v-sl-by>span{min-width:0;overflow:hidden;text-overflow:ellipsis}.atc-v-sl-by b{font-weight:600;color:${OS}}
.atc-v-sl-act{display:flex;flex-wrap:nowrap;align-items:center;justify-content:space-between;gap:8px;padding-top:12px;border-top:1px solid ${OV}}
.atc-v-sl-grp{flex:none;display:flex;align-items:center;gap:6px}
.atc-v-sl-ib,.atc-v-sl-pill{flex:none;display:inline-flex;align-items:center;justify-content:center;height:30px;box-sizing:border-box;border:1px solid ${OV};border-radius:var(--x-r-btn);clip-path:var(--x-btn-clip);background:${LAYER(8)};color:${OS};transition:background-color var(--x-effects)}
.atc-v-sl-ib{width:30px}.atc-v-sl-pill{gap:6px;padding:0 10px;font-size:12px;line-height:16px;font-weight:600;font-variant-numeric:tabular-nums}
.atc-v-sl-ib:hover,.atc-v-sl-pill:hover{background:${LAYER(16)}}.atc-v-sl-ib svg{width:15px;height:15px}.atc-v-sl-pill svg{width:14px;height:14px}.atc-v-sl-ib.is-prev svg{transform:scaleX(-1)}
/* The pager: one pill (the action buttons' height, border and fill) holding ‹, the dots and ›; the only part of the row
   that gives way, so the row never wraps: the dots past the active one's neighbours go first (a narrow card with both
   arrows), then, should a long like count squeeze it further, the dots clip evenly from both ends around the active one. */
.atc-v-sl-pager{flex:0 1 auto;min-width:0;display:flex;align-items:center;gap:2px;height:30px;padding:0 2px;box-sizing:border-box;border:1px solid ${OV};border-radius:var(--x-r-btn);clip-path:var(--x-btn-clip);background:${LAYER(8)}}
.atc-v-sl-arr{flex:none;width:24px;height:24px;display:grid;place-items:center;border-radius:var(--x-r-btn);color:${OS};transition:background-color var(--x-effects)}.atc-v-sl-arr:hover{background:${LAYER(14)}}
.atc-v-sl-arr svg{width:16px;height:16px}.atc-v-sl-arr.is-prev svg{transform:scaleX(-1)}
.atc-v-sl-dots{flex:0 1 auto;min-width:0;overflow:hidden;display:flex;justify-content:center;align-items:center;gap:4px;padding:0 6px}.atc-v-sl-dots>i{flex:none;width:5px;height:5px;border-radius:999px;background:${LAYER(30)};transition:width var(--x-effects),background-color var(--x-effects)}
.atc-v-sl-dots>i.is-on{width:14px;background:${MSC('primary')}}
/* Cyberpunk clips button corners, which cuts a border: its buttons are borderless fills, as its own controls are. */
html[data-x-fam=cyber] :is(.atc-v-sl-ib,.atc-v-sl-pill,.atc-v-sl-rec,.atc-v-sl-pager){border-color:transparent}html[data-x-fam=cyber] :is(.atc-v-sl-ib,.atc-v-sl-pill,.atc-v-sl-pager){background:${LAYER(12)}}html[data-x-fam=cyber] :is(.atc-v-sl-ib,.atc-v-sl-pill):hover{background:${LAYER(20)}}
@container (max-width: 300px){.atc-v-sl-rec{width:30px;padding:0}.atc-v-sl-rec>span{display:none}}
@container (max-width: 250px){.atc-v-sl-who{gap:12px}.atc-v-sl-av{width:48px;height:48px}}
@container (max-width: 280px){.atc-v-sl-pager.has-both .atc-v-sl-dots>i.is-far{display:none}}
@container (max-width: 240px){.atc-v-sl-act{gap:6px}.atc-v-sl-grp{gap:4px}.atc-v-sl-ib{width:28px;height:28px}.atc-v-sl-pill{height:28px;padding:0 9px}.atc-v-sl-pager{height:28px}.atc-v-sl-arr{width:22px;height:22px}.atc-v-sl-dots{padding:0 3px}}
@container (max-width: 200px){.atc-v-sl{gap:12px}.atc-v-sl-act{flex-wrap:wrap;justify-content:center;row-gap:8px}.atc-v-sl-grp{flex:1 0 100%;justify-content:center}.atc-v-sl-date{display:none}
 .atc-v-sl-who{flex-direction:column;justify-content:center;gap:8px;text-align:center}.atc-v-sl-who .atc-v-stack{flex:none;width:100%;align-items:center}
 .atc-v-sl-who .atc-v-stack>*{max-width:100%;box-sizing:border-box}.atc-v-sl-who .atc-v-stack>.atc-v-sl-by{justify-content:center}}
.atc-v-bday{flex-direction:column;justify-content:center;text-align:center;gap:6px}.atc-v-bday>*{max-width:100%;overflow-wrap:anywhere}
/* eGP Knowledge: an icon tile and the item. */
.atc-v-row{flex:1;display:flex;align-items:center;gap:10px;min-width:0}.atc-v-row b{font-size:13px;line-height:17px;font-weight:700}
.atc-c-egp-knowledge .atc-v-ico{width:52px;height:52px;clip-path:var(--x-sh-i5)}
/* Promotion: people in tiles. */
.atc-v-promo{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:stretch;min-height:0}
.atc-v-pr{position:relative;display:flex;gap:8px;align-items:center;padding:6px 8px;border-radius:var(--x-r-card-sm);background:var(--x-tile);min-width:0}
.atc-v-pr img{width:40px;height:40px;flex:none;object-fit:cover;background:${MSC('surface-container-highest')};clip-path:var(--x-sh-avatar)}
.atc-v-pr :is(b,span,i){display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.atc-v-pr b{font-size:13px;line-height:17px;font-weight:700}
.atc-v-pr span{font-size:11px;line-height:14px;color:${OSV}}.atc-v-pr i{font-style:normal;font-size:11px;font-weight:700;color:var(--x-ink)}
.atc-v-pr .atc-v-act{position:absolute;right:4px;bottom:4px;width:24px;height:24px}.atc-v-pr .atc-v-act svg{width:15px;height:15px}
.atc-v-pr .atc-v-aw{flex:none;display:block;cursor:pointer}.atc-v-pr.is-award i{display:flex;align-items:center;gap:4px}.atc-v-pr.is-award i svg{width:13px;height:13px;flex:none}
/* Company awards: only the card's content gives way to the view; its add-award modal stays reachable. */
${R} .box-widget.atc-over.atc-c-company-awards>app-company-awards-widget{display:contents!important}${R} .box-widget.atc-over.atc-c-company-awards>app-company-awards-widget>:is(.gp-performers,toaster-container){display:none!important}
/* Special offers: colour tiles with a blob; the narrow last one keeps its name for hover only. */
.atc-v-offers{flex:1;display:flex;gap:6px;min-height:0}
.atc-v-offer{position:relative;min-width:0;min-height:76px;display:flex;flex-direction:column;justify-content:flex-end;padding:30px 10px 8px;border-radius:var(--x-r-card-sm);clip-path:var(--x-card-clip);overflow:hidden;font-size:12px;line-height:15px}
.atc-v-offer:nth-child(1){flex:1.3 1 0;background:var(--x-fill);color:var(--x-on-fill)}.atc-v-offer:nth-child(2){flex:1 1 0;background:var(--x-tile-2);color:var(--x-on-tile-2)}.atc-v-offer:nth-child(n+3){flex:1 1 0;background:var(--x-tile-3);color:var(--x-on-tile-3)}
.atc-v-offer>i{position:absolute;right:-12px;top:-12px;width:42px;height:42px;background:${MSC('tertiary')};clip-path:var(--x-sh-i4)}
.atc-v-offer:nth-child(2)>i{background:${MSC('primary')};clip-path:var(--x-sh-i6)}.atc-v-offer:nth-child(n+3)>i{background:${MSC('secondary')};clip-path:var(--x-sh-i2)}
.atc-v-offer>:is(b,small){position:relative;overflow:hidden;text-overflow:ellipsis}.atc-v-offer>small{white-space:nowrap}.atc-v-offer>b{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}.atc-v-offer>b{font-weight:700}.atc-v-offer>small{font-size:10px;line-height:13px;opacity:.85}
.atc-v-offer .atc-v-act{position:absolute;left:4px;top:4px;width:24px;height:24px;color:inherit}.atc-v-offer .atc-v-act svg{width:15px;height:15px}
/* Market place: icon tiles with counts. */
.atc-v-market{flex:1;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));align-items:center;text-align:center}
.atc-v-market>div{display:flex;flex-direction:column;align-items:center;gap:2px;font-size:11px;font-weight:600;white-space:nowrap}
.atc-v-market .atc-v-ico{width:42px;height:42px}.atc-v-market .atc-v-ico svg{width:22px;height:22px}.atc-v-market b{font-family:var(--x-font-num);color:var(--x-ink)}
/* Events: colour tiles, play icon over views · rating. */
.atc-v-events{flex:1;display:flex;gap:6px;min-height:0}
.atc-v-ev{position:relative;min-width:0;display:flex;flex-direction:column;justify-content:space-between;padding:8px;border-radius:var(--x-r-card-sm);clip-path:var(--x-card-clip);overflow:hidden}
.atc-v-ev.e0{flex:1.7 1 0}.atc-v-ev.e1{flex:1 1 0}.atc-v-ev.e2{flex:.6 1 0}.atc-v-ev.is-more{flex:0 0 28px;padding:8px 0;align-items:center;justify-content:center}
.atc-v-ev svg{width:22px;height:22px}.atc-v-ev span{font-family:var(--x-font-num);font-size:10px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* Profile details: the design's 4-column grid, label over value. */
.atc-pgrid{display:none}${R} .atc-pgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px 10px;margin:4px 0 2px}
.atc-pgrid>div{display:flex;flex-direction:column;min-width:0}
.atc-pgrid span{font-size:10px;line-height:13px;font-weight:500;letter-spacing:.3px;color:${OSV};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.atc-pgrid b{font-size:12px;line-height:16px;font-weight:600;color:var(--x-on-hero);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.atc-pgrid b[data-fwd]{color:var(--x-hero-ink)}
/* BONUS ROW (app-evaluation-widget, XProfile footer): EGP's svgs stay the hover/click targets, so the popover still
   anchors to them; each paints a Material icon through a mask on its own box, its paths hidden. Vault and More info
   are text buttons. The popover's placement is in BASE_CSS (it applies with the skin off too). */
/* Glass cards (isolation, backdrop-filter) are stacking contexts, so a card's popovers can't rise over the next card:
   the card in use is lifted over its neighbours. */
html[data-att-skin][data-x-glass] #global-portal :is(.box-widget,.gp-footer .footer-col):is(:hover,:focus-within){position:relative;z-index:3}
${EV}{display:flex!important;align-items:center;gap:4px;margin-top:8px!important;font-size:12px;line-height:16px}
${EV}>small{display:inline-flex!important;align-items:center;gap:2px;font-size:12px!important;font-weight:600!important;color:inherit!important;white-space:nowrap}
${EV}>small>span:first-child{margin-left:4px;color:var(--x-hero-ink)}${EV}>small>span{display:inline-flex}
${EV} svg{box-sizing:border-box;flex:none;margin:0!important;padding:0;cursor:pointer;background:${OSV};transition:background-color .15s}${EV} svg>*{visibility:hidden}
${EV}>small>svg,${EV}>small>span>svg{width:28px!important;height:28px!important;-webkit-mask:${MASK('vis')};mask:${MASK('vis')};-webkit-mask-size:18px;mask-size:18px}
${EV}>small>svg[width="16"]{-webkit-mask-image:${MASK('visoff').split(' center')[0]};mask-image:${MASK('visoff').split(' center')[0]}}
${EV}>small>span>svg{-webkit-mask-image:${MASK('info').split(' center')[0]};mask-image:${MASK('info').split(' center')[0]}}
${EV}>small>svg:hover,${EV}>small>span>svg:hover{background:var(--x-hero-ink)}
${EV}>span{display:inline-flex!important;align-items:center;gap:2px!important;margin-left:auto}
${EV}>span>span,${EV}>span>small{position:relative;display:inline-flex!important;align-items:center;gap:4px;height:28px;padding:0 8px;border-radius:var(--x-r-btn);clip-path:var(--x-btn-clip);font-size:12px;font-weight:600;color:var(--x-hero-ink);transition:background-color .15s}
${EV}>span>span:hover,${EV}>span>small:hover{background:color-mix(in srgb,var(--x-hero-ink) 10%,transparent)}
${EV}>span>span>svg{width:16px!important;height:16px!important;background:var(--x-hero-ink);-webkit-mask:${MASK('lock')};mask:${MASK('lock')}}
${EV}>span>span>small{position:static;display:inline;padding:0;height:auto}
${EV}>span a{color:var(--x-hero-ink)!important;font-size:12px;font-weight:600;text-decoration:none!important;white-space:nowrap}${EV}>span a::after{content:"";position:absolute;inset:0}
/* PROFILE HERO (XProfile): the card is tagged atc-c-profile by tagCards(). */
${R} .box-widget.atc-c-profile{position:relative;background:var(--x-hero)!important;color:var(--x-on-hero);border-radius:var(--x-r-hero)!important;box-shadow:var(--x-hero-shadow)!important}
${R} .atc-c-profile::before{content:"";position:absolute;left:0;right:0;top:0;height:var(--x-hazard-h);background:var(--x-hazard);pointer-events:none}
${R} .atc-c-profile .border-bottom{border-color:transparent!important}
${R} .atc-c-profile .border-bottom>.row{flex-wrap:nowrap;align-items:flex-start!important}${R} .atc-c-profile .border-bottom>.row>.col-md-9{flex:1 1 auto;width:auto;min-width:0}${R} .atc-c-profile .border-bottom>.row>.col-md-3{flex:none;width:auto}
${R} .atc-c-profile .gp-user-horizontal-fig{display:flex;align-items:center;gap:14px}
/* EGP stacks the photo over the name at these widths: both on the left edge. */
@media (min-width:1201px) and (max-width:1680px){${R} .atc-c-profile .gp-user-horizontal-fig{align-items:flex-start}}
${R} .atc-c-profile .fig-pod.lg{position:relative;width:76px!important;height:76px!important;flex:none}
${R} .atc-c-profile .fig-pod.lg::before{content:"";position:absolute;inset:0;background:linear-gradient(135deg,${MSC('primary')},${MSC('tertiary')});clip-path:var(--x-sh-avatar);transition:clip-path var(--x-spatial)}
${R} .atc-c-profile .fig-pod.lg:hover::before{clip-path:var(--x-sh-avatar-2)}
${R} #global-portal .atc-c-profile .fig-pod.lg .Profile-img{position:absolute;inset:4px;width:68px!important;height:68px!important;border:0!important;object-fit:cover;background:${MSC('surface-container-highest')}}
${R} .atc-c-profile .fig-pod.lg.active::after{content:"";position:absolute;right:-2px;bottom:2px;width:16px;height:16px;border-radius:50%;background:var(--x-ok);box-shadow:0 0 0 3px ${MSC('surface')}}
${R} .atc-c-profile figcaption{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
${R} .atc-c-profile figcaption h5{width:100%;margin:0}
${R} .atc-c-profile figcaption h5 b{display:block;font-size:24px;line-height:28px;font-weight:700;text-shadow:var(--x-glow-text)}
${R} #global-portal .atc-c-profile figcaption h5 small{display:block;margin-top:2px;font-size:12px;line-height:16px;color:${OSV}!important}
${R} .atc-c-profile figcaption>small.mt-1,${R} .atc-c-profile figcaption a.emp-attachment-hover,${R} .atc-pchip,${R} .atc-since{display:inline-flex;align-items:center;gap:4px;height:24px;box-sizing:border-box;margin:0!important;padding:0 9px;border-radius:var(--x-r-chip);font-size:11px;font-weight:500;white-space:nowrap}
${R} .atc-c-profile figcaption>small.mt-1,${R} .atc-c-profile figcaption a.emp-attachment-hover,${R} .atc-since{border:1px solid ${OV}}
${R} #global-portal .atc-c-profile figcaption a.emp-attachment-hover{color:var(--x-hero-ink)!important;font-weight:600}
${R} .atc-c-profile figcaption .margin-r5.margin-l5{display:none}
${R} .atc-pchip{padding-left:6px;font-weight:600;background:var(--x-ok-container);color:var(--x-on-ok-container)}
${R} .atc-pchip.is-tense{background:var(--x-tense-container);color:var(--x-on-tense-container)}${R} .atc-pchip.is-danger{background:var(--x-danger-container);color:var(--x-on-danger-container)}
${R} .atc-pchip svg{width:15px;height:15px}
${R} #global-portal .atc-c-profile .col-md-3 .text-center>.text-primary.fs-4{width:54px;height:54px;margin:0 auto 2px;display:grid!important;place-items:center;line-height:1;background:var(--x-tile-3);color:var(--x-on-tile-3)!important;clip-path:var(--x-sh-badge);font-size:26px;text-shadow:none}
${R} .atc-c-profile .col-md-3 .text-center>small{font-size:11px;font-weight:600;letter-spacing:.3px;white-space:nowrap}
${R} #global-portal .atc-c-profile table.emp-data-info td :is(span,p){font-size:inherit!important}
${R} .atc-c-profile table.emp-data-info td{padding:2px 8px 2px 0;font-size:10px!important;line-height:13px;letter-spacing:.3px;color:${OSV};vertical-align:top}
${R} #global-portal .atc-c-profile table.emp-data-info :is(b,a){font-size:12px;line-height:16px;font-weight:600;color:var(--x-on-hero)!important;letter-spacing:0}
${R} #global-portal .atc-c-profile table.emp-data-info a{color:var(--x-hero-ink)!important}
${R} #global-portal .atc-c-profile .time-check :is(small,span){font-size:11px;font-weight:500!important;color:${OSV}}
${R} #global-portal .atc-c-profile a:not(.emp-attachment-hover){color:var(--x-hero-ink)!important;font-weight:600}
${R} app-personal-info-widget figcaption h5 b{font-family:var(--x-font-display);font-variation-settings:var(--x-display-fvs);text-transform:var(--x-title-tt);letter-spacing:var(--x-title-ls);color:${OS}}
${R} .circular-progress .progress-bg{stroke:var(--x-track)!important}${R} .circular-progress circle.progress{stroke:${MSC('primary')}!important}
${R} .circle-progress-inner>:nth-child(5) circle.progress{stroke:${MSC('secondary')}!important}
${R} .circular-progress .progress-inner-text{color:${OS};font-family:var(--x-font-num);font-variation-settings:var(--x-num-fvs-sm);font-weight:700}
${R} :is(.popover,.dropdown-menu,.toast){background-color:${MSC('surface-container-high')}!important;color:${OS}!important;border-color:${OV}!important;border-radius:var(--x-r-card-sm)}
${R} .modal-content{background-color:${MSC('surface-container-high')}!important;color:${OS}!important;border:0!important;border-radius:var(--x-r-hero)}
${R} :is(.popover-title,.popover-header,.modal-header,.modal-footer){background:transparent!important;color:${OS}!important;border-color:${OV}!important}
${R} .popover.bottom>.arrow::after{border-bottom-color:${MSC('surface-container-high')}!important}${R} .popover.top>.arrow::after{border-top-color:${MSC('surface-container-high')}!important}
${R} .popover.left>.arrow::after{border-left-color:${MSC('surface-container-high')}!important}${R} .popover.right>.arrow::after{border-right-color:${MSC('surface-container-high')}!important}
${R} :is(.dropdown-item,.close,.btn-close){color:${OS}!important;text-shadow:none}${R} .dropdown-item:hover{background:${LAYER(8)}!important}
${R} :is(#calendar,.fc){background:transparent!important}${R} .fc :is(td,th,.fc-widget-content,.fc-widget-header){border-color:${OV}!important}
${R} .fc-disabled-day{background:${LAYER(4)}!important}${R} .fc-button{background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important;border:0!important;text-shadow:none!important;box-shadow:none!important}
${R} #global-portal .side-nav-tab{background:var(--x-card)!important;border:var(--x-card-border)!important;border-radius:var(--x-r-card);box-shadow:var(--x-card-shadow);padding:6px;overflow:hidden}
${R} #global-portal .side-nav-tab .nav{display:block}${R} #global-portal .side-nav-tab .nav>ul{width:100%;margin:0}${R} #global-portal .side-nav-tab ul>li>a{width:100%;box-sizing:border-box} /* Bootstrap's .nav is a flex row: the list shrank to its text, leaving the column's right side empty */
${R} #global-portal .side-nav-tab *{border:0!important;box-shadow:none!important}${R} #global-portal .side-nav-tab :is(li,.ui-state-default){background:transparent!important;margin-bottom:2px}
${R} #global-portal .side-nav-tab ul>li>a{color:${OSV}!important;border-radius:var(--x-r-card-sm)!important;font-weight:600;transition:background-color var(--x-effects)}
${R} #global-portal .side-nav-tab ul>li>a:hover{background:${LAYER(8)}}${R} #global-portal .side-nav-tab ul>li>a i{color:var(--x-ink)!important}
${R} #global-portal .side-nav-tab li:is(.ui-tabs-active,.active)>a{background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important}
${R} #global-portal .side-nav-tab li:is(.ui-tabs-active,.active)>a i{color:var(--x-on-tile-2)!important}
${R} #global-portal :is(.ui-widget-content,.ui-widget-header,.ui-tabs){background:transparent!important;color:${OS}!important;border-color:${OV}!important}
${R} :where(#global-portal) :is(.form-control,.form-select,select,textarea,input:not([type=checkbox],[type=radio],[type=color],[type=range]),.custom-search-input)${NW}{background-color:transparent!important;color:${OS}!important;
 border:1px solid ${MSC('outline')}!important;border-radius:var(--x-r-field)!important;box-shadow:none!important}
${R} :where(#global-portal) :is(.form-control,.form-select,select,textarea,input):focus${NW}{border-color:${MSC('primary')}!important;box-shadow:inset 0 0 0 1px ${MSC('primary')}!important}
${R} option{background:${MSC('surface-container-high')};color:${OS}}${R} ::placeholder{color:${OSV}!important}
${RD} .form-select${NW}{background-image:url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3e%3cpath fill='none' stroke='%23c4c7c5' stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M2 5l6 6 6-6'/%3e%3c/svg%3e")!important}
${R} .form-floating-label label{background:transparent!important;top:-18px!important;left:6px!important;color:${OSV}!important;font-weight:600}
${R} :where(#global-portal) :is(.gp-btn-primary,.btn-primary)${NW}{background:var(--x-fill)!important;border-color:transparent!important;color:var(--x-on-fill)!important;border-radius:var(--x-r-btn)!important;clip-path:var(--x-btn-clip);font-weight:600;box-shadow:var(--x-glow)!important}
${R} :where(#global-portal) :is(.btn-light,.btn-default,.btn-secondary,.btn-outline-primary)${NW}{background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important;border-color:transparent!important;border-radius:var(--x-r-btn)!important}
${R} .attendence-outer .attendence-box{background:var(--x-tile)!important;color:${OSV}!important;border:var(--x-card-border)!important;border-radius:var(--x-r-card-sm)!important;box-shadow:none!important}
${R} .attendence-outer .attendence-box:first-child{background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important}${R} .attendence-outer .attendence-box:first-child strong{color:var(--x-on-tile-2)!important}
${R} .attendence-outer .attendence-box strong{color:var(--x-ink)!important;font-family:var(--x-font-num);font-variation-settings:var(--x-num-fvs-sm);white-space:nowrap;letter-spacing:-.02em;text-shadow:var(--x-glow-text)}
${R} .emp-list-table .table-theme th{background:${MSC('surface-container-high')}!important;color:${OSV}!important;border-color:${OV}!important;font-weight:700;text-transform:var(--x-title-tt);letter-spacing:var(--x-title-ls)}
${R} .table${NW}{--bs-table-bg:transparent;--bs-table-accent-bg:transparent;--bs-table-striped-bg:${LAYER(4)};--bs-table-striped-color:${OS};--bs-table-hover-bg:${LAYER(8)};--bs-table-hover-color:${OS};color:${OS};border-color:${OV}}
${R} .table${NW}>:not(caption)>*>*{border-bottom-color:${OV}!important}${R} #global-portal .table-theme td{color:${OS}}
${R} :is(.bg-success,.bg-success>td)${NW}{background-color:color-mix(in srgb,var(--x-ok-container) 30%,transparent)!important;color:${OS}!important}
${R} #global-portal tr.bg-success>td:first-child${NW}{box-shadow:inset 5px 0 0 var(--x-ok)!important}
${R} #global-portal tr.bg-success>td[colspan] b${NW}{display:inline-block;padding:2px 12px;border-radius:var(--x-r-chip);background:var(--x-ok-container);color:var(--x-on-ok-container)!important;font-weight:600}
${R} :is(.bg-danger,.bg-danger>td)${NW}{background-color:color-mix(in srgb,var(--x-danger-container) 30%,transparent)!important;color:${OS}!important}
${R} #global-portal tr.bg-danger>td:first-child${NW}{box-shadow:inset 5px 0 0 var(--x-danger)!important}
${R} #global-portal tr.bg-danger>td[colspan] b${NW}{display:inline-block;padding:2px 12px;border-radius:var(--x-r-chip);background:var(--x-danger-container);color:var(--x-on-danger-container)!important;font-weight:600}
${R} #global-portal .set-purple${NW}{box-shadow:inset 5px 0 0 var(--x-void)!important}
${R} #global-portal :is(.bg-purple,.purple-box)${NW}{background:var(--x-void-container)!important;color:var(--x-on-void-container)!important}${R} #global-portal table .apt-reason-purple{color:var(--x-void)!important}
${R} :where(#global-portal) .page-link${NW}{background:transparent!important;color:${OS}!important;border:0!important;border-radius:var(--x-r-btn)!important;margin:0 2px}
${R} :where(#global-portal) .page-item.active .page-link${NW}{background:var(--x-fill)!important;color:var(--x-on-fill)!important}
/* Drawer (XRail drawer): 48px rows with an icon (mountAtt tags them by text). */
${R} #global-portal .side-nav-tab ul>li>a[data-atc-ico]{min-height:48px;display:flex!important;align-items:center;gap:12px;padding:0 16px!important;text-align:left;font-size:14px}
${R} .side-nav-tab a[data-atc-ico]::before{content:"";width:20px;height:20px;flex:none;background:currentColor;-webkit-mask:${MASK('event')};mask:${MASK('event')}}
${R} .side-nav-tab a[data-atc-ico=busy]::before{-webkit-mask:${MASK('busy')};mask:${MASK('busy')}}
/* ATTENDANCE (Attendance v2). Header: display title, filled fields, 48px Submit; Open in Excel moves to the top right. */
${AT} .attendence-inner{position:relative}
${AT} .attendence-inner>div:first-child{float:left;height:52px;display:flex;align-items:center;margin:0 16px 16px 4px}
${AT} .attendence-inner>div:first-child>h5{margin:0!important;font-family:var(--x-font-display);font-variation-settings:var(--x-display-fvs);font-size:30px;line-height:36px;font-weight:700;letter-spacing:var(--x-title-ls);text-transform:var(--x-title-tt);text-shadow:var(--x-glow-text);color:${OS}!important}
${AT} .attendence-inner>.row.mb-2{--bs-gutter-x:0;display:flex;flex-wrap:nowrap;align-items:center;gap:16px;margin:0 200px 16px 0!important}
${AT} .attendence-inner>.row.mb-2>[class*=col-]{flex:none;width:auto;max-width:none;padding:0;margin:0!important}
${AT} .attendence-inner>.row.mb-2>:nth-child(1){width:340px}${AT} .attendence-inner>.row.mb-2>:nth-child(2){width:220px}
${ATL} .form-floating-label{position:relative}
${ATL} .form-floating-label :is(input,select){box-sizing:border-box;width:100%;height:52px!important;padding:20px 16px 4px!important;border:0!important;border-radius:var(--x-r-card-sm) var(--x-r-card-sm) 4px 4px!important;clip-path:var(--x-btn-clip);
 background-color:${MSC('surface-container-highest')}!important;box-shadow:inset 0 -1px 0 ${OSV}!important;font-size:14px!important;line-height:20px;color:${OS}!important;transition:box-shadow var(--x-effects)}
${ATL} .form-floating-label>select{padding-right:40px!important}${ATL} .form-floating-label :is(input,select):focus{box-shadow:inset 0 -2px 0 ${MSC('primary')}!important}
${ATL} .form-floating-label>label{position:absolute;top:8px!important;left:16px!important;right:auto;margin:0;padding:0!important;transform:none!important;opacity:1;font-size:11px!important;line-height:14px;font-weight:600;color:${OSV}!important;background:transparent!important;pointer-events:none}
${ATL} .form-floating-label:focus-within>label{color:${MSC('primary')}!important}
${AT} .attendence-inner>.row.mb-2 .gp-btn-primary{height:48px;display:inline-flex;align-items:center;gap:8px;padding:0 28px 0 22px!important;font-size:16px!important;font-weight:700!important;line-height:1}
${AT} .attendence-inner>.row.mb-2 .gp-btn-primary::before{content:"";width:20px;height:20px;flex:none;background:currentColor;-webkit-mask:${MASK('search')};mask:${MASK('search')}}
${AT} li[data-atc-xl]{position:absolute;top:6px;right:0;list-style:none}
${AT} li[data-atc-xl] .gp-btn{height:40px;display:inline-flex;align-items:center;gap:8px;padding:0 16px!important;background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important;box-shadow:none!important;font-size:14px!important;font-weight:700!important;white-space:nowrap}
${AT} li[data-atc-xl] .gp-btn>svg{display:none}${AT} li[data-atc-xl] .gp-btn::before{content:"";width:18px;height:18px;flex:none;background:currentColor;-webkit-mask:${MASK('sheet')};mask:${MASK('sheet')}}
/* Bento (XBento): four group cards, the first a hero; tiles of icon shape, number + unit, label; Hours % wave. */
.atc-bento{display:none}${AT} .atc-bento .atc-v-t{margin:0!important;font-size:15px!important;line-height:20px!important;font-weight:600!important;color:inherit!important}${AT} .atc-bento{clear:both;display:grid;grid-template-columns:1.15fr 1.15fr 1fr 1.1fr;gap:12px;margin:0 0 16px;font-family:var(--x-font-body);font-size:12px;line-height:16px;color:${OS}}
.atc-bg{position:relative;box-sizing:border-box;min-width:min-content;padding:14px;display:flex;flex-direction:column;gap:12px;overflow:hidden;border-radius:var(--x-r-card);background:var(--x-card);border:var(--x-card-border);box-shadow:var(--x-card-shadow);clip-path:var(--x-card-clip)}
.atc-bg.is-hero{background:var(--x-hero);color:var(--x-on-hero);box-shadow:var(--x-hero-shadow)}.atc-bg.is-hero::before{content:"";position:absolute;left:0;right:0;top:0;height:var(--x-hazard-h);background:var(--x-hazard)}
.atc-bg-n{font-size:11px;font-weight:500;color:${OSV};white-space:nowrap}
.atc-bg-tiles{display:grid;gap:8px}
.atc-bt{position:relative;box-sizing:border-box;padding:12px;display:flex;flex-direction:column;gap:8px;border-radius:var(--x-r-card-sm);background:var(--x-tile);clip-path:var(--x-card-clip)}
.atc-bt-h{display:flex;align-items:center;justify-content:space-between}.atc-bt .atc-v-ico{width:36px;height:36px}.atc-bt .atc-v-ico svg{width:20px;height:20px}
.atc-bt-d{font-size:11px;font-weight:600;color:${OSV};white-space:nowrap}.atc-bt-d.is-ok{color:var(--x-ok)}.atc-bt-d.is-tense{color:var(--x-tense)}
.atc-bt-v{font-family:var(--x-font-num);font-variation-settings:var(--x-num-fvs);font-size:34px;line-height:38px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:-.01em;white-space:nowrap;text-shadow:var(--x-glow-text)}
.atc-bt-v small{margin-left:2px;font-size:15px;font-weight:600;color:${OSV}}
.atc-bt-k{font-size:11px;line-height:14px;font-weight:600;letter-spacing:.4px;color:${OSV};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.atc-bg-wave{display:flex;flex-direction:column;gap:6px;margin-top:auto}.atc-bg-wl{display:flex;justify-content:space-between;font-size:11px;font-weight:600;color:${OSV}}
.atc-wv.is-thick{height:20px;gap:6px}.atc-wv.is-thick .atc-wv-a{width:calc(var(--wp,0) * (100% - 20px));height:20px}.atc-wv.is-thick .atc-wv-a::before{top:6px;height:8px;border-radius:4px}
.atc-wv.is-thick .atc-wv-a::after{-webkit-mask-size:40px 20px;mask-size:40px 20px}.atc-wv.is-thick .atc-wv-t{height:8px;border-radius:4px}.atc-wv.is-thick .atc-wv-s{width:8px;height:8px}
/* Search pill + legend as filter chips with counts. */
${AT} .attendence-inner>.row:not(.mb-2){--bs-gutter-x:0;clear:both;display:flex;flex-wrap:nowrap;align-items:center;gap:12px;margin:0 0 16px!important}
${AT} .attendence-inner>.row:not(.mb-2)>[class*=col-]{flex:none;width:auto;max-width:none;padding:0;margin:0}
${AT} .attendence-inner>.row:not(.mb-2)>.col-lg-2{width:360px}${AT} .attendence-inner>.row:not(.mb-2)>.col-lg-10{flex:1 1 0;min-width:0}
${ATL} .search-box{margin:0!important}${ATL} .custom-search-input::placeholder{text-transform:none}
${ATL} .search-box .custom-search-input{box-sizing:border-box;width:100%!important;height:48px!important;padding:0 16px 0 48px!important;border:0!important;border-radius:var(--x-r-btn)!important;clip-path:var(--x-btn-clip);background-color:${MSC('surface-container-high')}!important;box-shadow:none!important;font-size:15px!important;color:${OS}!important}
${ATL} .search-box .search-icon{position:absolute;left:16px!important;right:auto!important;top:50%!important;transform:translateY(-50%);display:grid;place-items:center;color:${OSV}}
${ATL} .search-box .search-icon svg{width:22px;height:22px}${ATL} .search-box .search-icon svg [fill]:not([fill=none]){fill:currentColor}${ATL} .search-box .search-icon svg [stroke]:not([stroke=none]){stroke:currentColor}
${AT} .attendence-legends{justify-content:flex-start!important;align-items:center}${AT} .attendence-legends>ul{margin:0;padding:0}
.atc-legend{display:none}${AT} .atc-legend{flex:1;min-width:0;display:flex;align-items:center;gap:8px;margin-left:8px}
.atc-lg{height:32px;box-sizing:border-box;display:inline-flex;align-items:center;gap:8px;padding:0 12px 0 8px;border:1px solid ${OV};border-radius:var(--x-r-chip);font-size:13px;font-weight:600;white-space:nowrap;cursor:pointer;transition:background-color var(--x-effects)}
.atc-lg:hover{background:${LAYER(8)}}.atc-lg.is-on{border-color:transparent;background:var(--x-tile-2);color:var(--x-on-tile-2)}
.atc-lg i{width:14px;height:14px;flex:none}.atc-lg b{font-family:var(--x-font-num);font-size:12px;font-weight:600;opacity:.75}.atc-lg-meta{margin-left:auto;font-size:12px;color:${OSV};white-space:nowrap}
/* Panel | table while the panel is the 640px summary and the region is wide enough; the table takes the panel's height
   and scrolls. Narrower, the bento wraps 2 × 2 and the panel stays above the table (viewport queries: a size container would
   also contain the fixed-position overlays inside). */
@media (max-width: 1699px){${AT} .atc-bento{grid-template-columns:1fr 1fr}}
@media (min-width: 1560px){${AT} .atc-2col .emp-list-table{display:grid;grid-template-columns:560px minmax(0,1fr);gap:16px;align-items:start}
${AT} .atc-2col #total-time-summary{width:auto!important;max-width:none!important;margin:0!important;transform:none!important}
${AT} .atc-2col .main-attendance-table{align-self:stretch;contain:size;min-height:600px;max-height:none!important}
${AT} .atc-2col>.d-flex.justify-content-between{margin-left:576px}}
/* Table (XTable): card, tile-2 header in display type, shape markers, In/Out icons, WFH / short / extra chips, leave and absent chips. */
${AT} .main-attendance-table{height:auto!important;max-height:820px;overflow:auto;border:var(--x-card-border)!important;border-radius:var(--x-r-card)!important;background:var(--x-card)!important;box-shadow:var(--x-card-shadow);clip-path:var(--x-card-clip);font-variant-numeric:tabular-nums}
${AT} .main-attendance-table>table{margin:0!important;width:100%;border-collapse:separate;border-spacing:0}
${AT} .main-attendance-table thead th{height:44px;padding:0 8px!important;border:0!important;background:var(--x-tile-2)!important;color:var(--x-on-tile-2)!important;text-align:left!important;vertical-align:middle;white-space:nowrap;
 font-family:var(--x-font-display);font-variation-settings:var(--x-display-fvs);font-size:13px!important;font-weight:600!important;letter-spacing:var(--x-title-ls);text-transform:var(--x-title-tt)}
${AT} .main-attendance-table thead th:first-child{width:92px;padding-left:36px!important}${AT} .main-attendance-table thead th:nth-child(2){width:140px}
${AT} .main-attendance-table tbody tr{background:transparent!important}
${AT} .main-attendance-table tbody tr>td{height:36px;padding:0 8px!important;border:0!important;border-top:1px solid ${OV}!important;background:transparent!important;box-shadow:none!important;text-align:left!important;vertical-align:middle;font-size:12px!important;line-height:16px;color:${OS}!important}
${AT} .main-attendance-table tbody tr:hover>td{background:${LAYER(8)}!important}
${AT} .main-attendance-table tbody tr>td:first-child{position:relative;padding-left:36px!important;box-shadow:none!important;color:${OSV}!important}
${AT} .main-attendance-table tbody tr>td:nth-child(2),${AT} .main-attendance-table tbody tr>td:nth-child(4):not([colspan]){font-weight:500}
${AT} .main-attendance-table tbody tr>:is(td:nth-child(3),td.text-muted){color:${OSV}!important}
${AT} .main-attendance-table tr[data-atc-k]>td:first-child::before{content:"";position:absolute;left:12px;top:50%;width:12px;height:12px;margin-top:-6px}
${AT} .main-attendance-table tr[data-atc-k=leave]>td:first-child::before{background:var(--x-ok);clip-path:var(--x-sh-i2)}
${AT} .main-attendance-table tr:is([data-atc-k=absent],[data-atc-k=bad])>td:first-child::before{background:${MSC('error')};clip-path:var(--x-sh-i5)}
${AT} .main-attendance-table tr[data-atc-k=wfh]>td:first-child::before{background:${MSC('tertiary')};clip-path:var(--x-sh-i3)}
${AT} .main-attendance-table td[data-atc-io]::before{content:"";display:inline-block;width:16px;height:16px;margin-right:6px;vertical-align:-4px;background:${MSC('primary')};-webkit-mask:${MASK('login')};mask:${MASK('login')}}
${AT} .main-attendance-table td[data-atc-io=out]::before{background:${OSV};-webkit-mask:${MASK('logout')};mask:${MASK('logout')}}
${AT} .main-attendance-table tr[data-atc-t~=wfh] td[data-atc-io=in]::after{content:"WFH";display:inline-flex;align-items:center;height:20px;margin-left:6px;padding:0 8px;vertical-align:middle;border-radius:var(--x-r-chip);background:${MSC('tertiary-container')};color:${MSC('on-tertiary-container')};font-size:11px;font-weight:600}
${AT} .main-attendance-table tbody tr>td[data-atc-chip]{position:relative;z-index:0;padding-left:30px!important;font-weight:600}
${AT} .main-attendance-table td[data-atc-chip]::before{content:"";position:absolute;z-index:-1;left:4px;top:50%;width:calc(8ch + 34px);height:22px;margin-top:-11px;border-radius:var(--x-r-chip)}
${AT} .main-attendance-table td[data-atc-chip]::after{content:"";position:absolute;left:11px;top:50%;width:14px;height:14px;margin-top:-7px;background:currentColor}
${AT} .main-attendance-table tbody tr>td[data-atc-chip=bad]{color:var(--x-on-danger-container)!important}${AT} .main-attendance-table td[data-atc-chip=bad]::before{background:var(--x-danger-container)}
${AT} .main-attendance-table td[data-atc-chip=bad]::after{-webkit-mask:${MASK('trend')};mask:${MASK('trend')}}
${AT} .main-attendance-table tbody tr>td[data-atc-chip=ok]{color:var(--x-on-ok-container)!important}${AT} .main-attendance-table td[data-atc-chip=ok]::before{background:var(--x-ok-container)}
${AT} .main-attendance-table td[data-atc-chip=ok]::after{-webkit-mask:${MASK('add')};mask:${MASK('add')}}
${AT} .main-attendance-table tbody tr>td[colspan="5"]{color:${OSV}!important}
${AT} .main-attendance-table tbody tr>td[colspan] b{display:inline;padding:0!important;background:none!important;font-weight:400!important;color:${OSV}!important}
${AT} .main-attendance-table td[data-atc-same] b>span:last-child{display:none}
.atc-lchip{display:inline-flex;align-items:center;gap:6px;height:24px;margin-right:8px;padding:0 12px 0 8px;vertical-align:middle;border-radius:var(--x-r-chip);background:var(--x-ok-container);color:var(--x-on-ok-container);font-size:12px;font-weight:600;white-space:nowrap}
.atc-lchip svg{width:16px;height:16px}.atc-lchip.is-absent{background:${MSC('error-container')};color:${MSC('on-error-container')}}.atc-lchip.is-pending{background:var(--x-tense-container);color:var(--x-on-tense-container)}
${AT} .main-attendance-table tbody tr[data-atc-k=total]>td{border-top:2px solid ${OV}!important;background:var(--x-tile)!important;font-weight:700}
${AT} .main-attendance-table tbody tr[data-atc-k=none]>td{height:72px;text-align:center!important;color:${OSV}!important}
${AT} .main-attendance-table[data-atc-f=wfh] tbody tr[data-atc-k]:not([data-atc-k=total]):not([data-atc-t~=wfh]),${AT} .main-attendance-table[data-atc-f=ok] tbody tr[data-atc-k]:not([data-atc-k=total]):not([data-atc-t~=ok]),
${AT} .main-attendance-table[data-atc-f=bad] tbody tr[data-atc-k]:not([data-atc-k=total]):not([data-atc-t~=bad]){display:none}
/* Pager: a connected group, the current page filled; Show as an outlined select. */
${AT} .attendance-details-wrapper>.d-flex.justify-content-between{margin-top:10px!important}
${ATL} .pagination{gap:2px!important;margin:0}
${ATL} .pagination .page-link{min-width:36px;width:auto!important;height:36px!important;box-sizing:border-box;display:grid;place-items:center;margin:0!important;padding:0 10px!important;border:0!important;border-radius:var(--x-r-btn-inner)!important;clip-path:var(--x-btn-clip);
 background:${MSC('surface-container-highest')}!important;color:${OSV}!important;box-shadow:none!important;font-family:var(--x-font-num);font-size:13px;font-weight:700;text-align:center}
${ATL} .pagination .page-item:first-child .page-link{border-radius:var(--x-r-btn) var(--x-r-btn-inner) var(--x-r-btn-inner) var(--x-r-btn)!important}${ATL} .pagination .page-item:last-child .page-link{border-radius:var(--x-r-btn-inner) var(--x-r-btn) var(--x-r-btn) var(--x-r-btn-inner)!important}
${ATL} .pagination input.page-link{width:44px!important;background:var(--x-fill)!important;color:var(--x-on-fill)!important;border-radius:var(--x-r-btn)!important;opacity:1}
${ATL} .pagination button.page-link:disabled{opacity:.5}
${ATL} .form-inline label{margin-right:10px;font-size:12px;font-weight:500;color:${OSV}}
${ATL} .form-inline select{width:auto;height:36px!important;padding:0 28px 0 12px!important;font-size:14px!important;border:1px solid ${MSC('outline')}!important;border-radius:var(--x-r-field)!important}` + GEN_CSS + LR_CSS + ICONS_CSS;

// MATERIAL ICONS for the panel and Settings: the widget's multicolour icons masked to one colour (Material Icons, Apache-2.0; the snake,
// blocks, bricks, 8-ball and beads are ours), under this theme only.
const MI = (d, x = '') => `<path d='${d}'/>${x}`, MYI = {
    'g-snake': "<path d='M5.5 19H14a3.5 3.5 0 0 0 0-7h-4a3.5 3.5 0 0 1 0-7h5' fill='none' stroke='#000' stroke-width='3.2' stroke-linecap='round'/><circle cx='17.6' cy='5' r='2.9'/>",
    'g-typist': MI('M20 5H4a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm-9 3h2v2h-2zm0 3h2v2h-2zM8 8h2v2H8zm0 3h2v2H8zm-1 2H5v-2h2zm0-3H5V8h2zm9 7H8v-2h8zm0-4h-2v-2h2zm0-3h-2V8h2zm3 3h-2v-2h2zm0-3h-2V8h2z'),
    'g-tetris': [[3, 6], [9.3, 6], [15.6, 6], [9.3, 12.3]].map(([x, y]) => `<rect x='${x}' y='${y}' width='5.5' height='5.5' rx='1.4'/>`).join(''),
    'g-aim': "<g fill='none' stroke='#000' stroke-width='2'><circle cx='12' cy='12' r='9'/><circle cx='12' cy='12' r='5'/></g><circle cx='12' cy='12' r='2'/>",
    'g-breakout': [[3, 4], [9.3, 4], [15.6, 4], [3, 8], [9.3, 8]].map(([x, y]) => `<rect x='${x}' y='${y}' width='5.4' height='3' rx='1'/>`).join('') + "<circle cx='15.5' cy='13.5' r='1.7'/><rect x='6.5' y='18' width='11' height='3' rx='1.5'/>",
    'g-pool': MI('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10z', "<g fill='none' stroke='#000' stroke-width='1.3'><circle cx='12' cy='10.5' r='1.3'/><circle cx='12' cy='13.5' r='1.6'/></g>").replace("<path", "<path fill-rule='evenodd'"),
    'g-ludo': MI('M19 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zM7.5 18a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm0-9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm4.5 4.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm4.5 4.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm0-9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z'),
    'g-tasbih': Array.from({ length: 10 }, (_, i) => `<circle cx='${(12 + 6.6 * Math.sin(i * Math.PI / 5)).toFixed(1)}' cy='${(9 - 6.6 * Math.cos(i * Math.PI / 5)).toFixed(1)}' r='1.8'/>`).join('') + "<path d='M12 16v5.5M10 22h4' stroke='#000' stroke-width='1.8' stroke-linecap='round'/>",
    trophy: MI('M19 5h-2V3H7v2H5a2 2 0 0 0-2 2v1a5 5 0 0 0 4.39 4.94A5 5 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5 5 0 0 0 3.61-2.96A5 5 0 0 0 21 8V7a2 2 0 0 0-2-2zM5 8V7h2v3.82A3 3 0 0 1 5 8zm14 0a3 3 0 0 1-2 2.82V7h2z'),
    sparkle: MI('m19 9 1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25zm-7.5.5L9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12zM19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25z'),
    flame: MI('M13.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36A13.9 13.9 0 0 0 4 14a8 8 0 0 0 16 0C20 8.61 17.41 3.8 13.5.67zM11.71 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z'),
    'u-settings': MI('M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.47.47 0 0 0-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87a.48.48 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.48.48 0 0 0-.12-.61zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z'),
    info: MI('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-6h2zm0-8h-2V7h2z'), float: MI('M19 11h-8v6h8zm4 8V4.98A2 2 0 0 0 21 3H3a2 2 0 0 0-2 1.98V19c0 1.1.9 2 2 2h18a2 2 0 0 0 2-2zm-2 .02H3V4.97h18z'),
    monitor: MI('M21 2H3a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h7v2H8v2h8v-2h-2v-2h7a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zm0 14H3V4h18z'), 'f-skins': MI(ICON.palette), 'f-theme': MI('M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm1-17.93A8 8 0 0 1 13 19.93z'),
    smile: MI('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm3.5-9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm-7 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm3.5 6.5a5.5 5.5 0 0 0 5.11-3.5H6.89A5.5 5.5 0 0 0 12 17.5z'),
    'f-shifts': MI('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z'), 'f-cloud': MI('M19.35 10.04A7.49 7.49 0 0 0 5.35 8.04 6 6 0 0 0 6 20h13a5 5 0 0 0 .35-9.96z') };
MYI['g-board'] = MYI.trophy; MYI.spark = MYI.sparkle; MYI.gear = MYI['u-settings']; MYI.check = MI('M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z');
const MYI_CSS = Object.entries(MYI).map(([k, v]) => { const u = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>${v}</svg>`)}") center/100% no-repeat`, q = `html:is(.atc-mat,.atc-cy,.atc-liquid,.atc-aurora,.atc-biz) ${k === 'smile' ? '#attendance-settings-modal' : ':is(#total-time-summary,#attendance-settings-modal)'} svg[data-icon=${k}]`; // smile is also a mood face
    return `${q}{background:currentColor;-webkit-mask:${u};mask:${u}}${q}>*{display:none}`; }).join('');

// MATERIAL YOU: the widget panel on the M3 roles tokens() writes. Expressive layout: a primary-container hero for the countdown, tinted
// layers, segmented blocks (2px gaps, 4px inner and 20px outer corners, as M3's expressive lists), emphasized type, numbers in shapes.
const T = '#total-time-summary.mat-theme', MS = 'html.atc-mat :is(.settings-modal,.xp-milestone-notification,.ach-ui)', SCH = MSC('surface-container-highest');
const MAT_VARS = `--att-panel:${MSC('surface')};--att-card:${MSC('surface-container')};--att-border:transparent;--att-shadow:none;--att-text:${MSC('on-surface')};--att-muted:${MSC('on-surface-variant')};`
    + `--att-accent:${MSC('primary')};--att-on-accent:${MSC('on-primary')};--att-ink:${MSC('primary')};--att-track:${MSC('secondary-container')};--att-inner:${SCH};--att-inner-b:${MSC('outline-variant')};`
    + `--att-ok:var(--x-ok);--att-danger:${MSC('error')};--att-low:var(--x-low);--att-tense:var(--x-tense);--att-void:var(--x-void);--att-up:var(--x-ok);--att-run:var(--x-tense);--att-home:var(--x-home);`
    + `--m-sc:${MSC('surface-container-high')};--m-sch:${SCH};--m-out:${MSC('outline')};--att-display:${MYF};--att-scheme:light;color-scheme:light`;
const LAY = n => `linear-gradient(color-mix(in srgb,currentColor ${n}%,transparent),color-mix(in srgb,currentColor ${n}%,transparent))`;
// A pill that squares off to 12px while pressed, with an 8/10% state layer.
const PILL = s => `${s}{border:0;border-radius:999px;box-shadow:none;transform:none;transition:border-radius var(--x-spatial-fast),background-color .2s}${s}:hover{box-shadow:none;transform:none;filter:none;background-image:${LAY(8)}}${s}:active{border-radius:12px;background-image:${LAY(10)}}`;
// A connected button group: 2px gaps, 8px inner corners, the ends round; the chosen or main one a full pill.
const GROUP = (g, b, on) => `${g}{gap:2px!important}${g}>${b}{border-radius:8px}${g}>${b}:first-child{border-radius:20px 8px 8px 20px}${g}>${b}:last-child{border-radius:8px 20px 20px 8px}${g}>${b}${on}{border-radius:999px}${g}>${b}:active{border-radius:12px}`;
// The linear indicator: an active track, a 4px gap (a border in the card's colour), the stop dot at the end.
const LIN = (bar, fill, card) => `${bar}{position:relative;height:6px!important;margin:4px 0;border:0;border-radius:3px;background:var(--att-track)!important;box-shadow:none!important;overflow:visible;transform:none}`
    + `${bar}::after{content:"";display:block;position:absolute;right:0;top:0;width:6px;height:6px;border-radius:50%;background:var(--att-accent);opacity:1;animation:none}${bar}::before{display:none}`
    + `${fill}{position:relative;box-sizing:border-box;height:6px;min-width:4px;border-radius:3px;border-right:4px solid ${MSC(card)};background:var(--att-accent)!important;background-clip:padding-box!important;box-shadow:none!important;animation:none!important;transition:width var(--x-spatial)}${fill}::before,${fill}::after{display:none}`;
// On the hero colour, primary, tracks and secondary text come from its own on-colour.
const ONH = MSC('on-primary-container'), HERO = `--md-sys-color-primary:${ONH};--md-sys-color-on-primary:${MSC('primary-container')};--md-sys-color-secondary:${ONH};--md-sys-color-on-surface:${ONH};--md-sys-color-on-surface-variant:var(--x-hero-mute);--md-sys-color-error:var(--x-hero-danger);--x-tile:var(--x-hero-tile);${['danger', ...Object.keys(MY_ST)].map(k => `--x-${k}:var(--x-hero-${k});`).join('')}--x-ink:${ONH};--x-fill:${ONH};--x-on-fill:${MSC('primary-container')};--x-track:color-mix(in srgb,${ONH} 20%,transparent);--x-tile-2:color-mix(in srgb,${ONH} 13%,transparent);--x-on-tile-2:${ONH}`;
const DECO = (s, shape, box, ink) => `${s}::after{content:"";position:absolute;${box};background:${ink};opacity:.08;clip-path:var(--x-sh-${shape});pointer-events:none}`;
const MAT_CSS = `
${T},${MS}{${MAT_VARS}}html[data-x-dark] :is(${T},${MS}){--att-scheme:dark;color-scheme:dark}
${T}:is(*,:hover){background:var(--att-panel);border:0;border-radius:28px;box-shadow:none!important;backdrop-filter:none;-webkit-backdrop-filter:none;color:var(--att-text);font-family:${MYF}}
${T} :is(button,input,.ws-card,.ws-card *,.xpr *,.desk *,.ws-head *,.snake-game-header *){font-family:${MYF}}
${T}::before,${T} .rt-sweep{display:none}
${T} :is(.ws-card,.snake-game-container,.xpr){border:0;border-radius:28px;background:var(--att-card);box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;color:var(--att-text)}
${T}.game-mode-off .ws-card:not(.ws-time){border-radius:0;background:none}${T}.game-mode-off .ws-day{border-top:0;padding-top:0}${T}.game-mode-off .ws-time{padding:20px 22px;border-radius:32px}${T}.game-mode-off>.ws-center{border:0;background:var(--att-card);box-shadow:none;backdrop-filter:none;border-radius:32px}
${T} .ws-head{container-type:inline-size;gap:14px;padding:0}
${T} .ws-head .emoji-display{width:60px;height:60px;font-size:40px;background:${MSC('tertiary-container')};border:0;box-shadow:none;clip-path:var(--x-sh-mood)}
${T} .ws-head .summary-title{color:var(--att-text);font:650 28px/34px ${MYF}!important;font-variation-settings:'ROND' 60;letter-spacing:-.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${T} .ws-sub{font:500 13px/18px ${MYF};letter-spacing:.1px}
${T} .ws-head :is(.settings-button,.developer-info){width:40px;height:40px;border:0;border-radius:50%;background:${MSC('surface-container-high')};color:${MSC('on-surface-variant')};transition:border-radius var(--x-spatial-fast),background-color .2s}
${T} .ws-head :is(.settings-button,.developer-info):hover{background:var(--m-sch);transform:none}${T} .ws-head :is(.settings-button,.developer-info):active{border-radius:12px}
${T} .ws-head .pip-button{height:40px;padding:0 18px 0 14px;background:var(--att-accent);color:var(--att-on-accent);font:650 14px/20px ${MYF}}
${PILL(`${T} .ws-head .pip-button`)}
@container (max-width:520px){${T} .ws-head .pip-text{display:none}${T} .ws-head .pip-button{width:40px;padding:0;justify-content:center}${T} .ws-head .summary-title{font-size:22px!important;line-height:28px!important}}
@container (max-width:440px){${T} .ws-head .emoji-display{width:48px;height:48px;font-size:32px}${T} .ws-head .summary-title{font-size:20px!important;line-height:22px!important;white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}}
${T} .ws-time{background:${MSC('primary-container')};border-radius:36px;padding:22px 24px;overflow:hidden}${T} .ws-time{color:${ONH};--att-text:${ONH};--att-muted:${ONH};--att-ink:${ONH};--ws-tone:${ONH}!important;--ws-fill:${ONH}!important;--att-accent:${ONH};--att-track:color-mix(in srgb,${ONH} 20%,transparent);--m-sch:color-mix(in srgb,${ONH} 14%,transparent)}${T} .ws-time .ws-tl-now{background:${ONH}}
${T} .ws-time .atc-r{${HERO}}${T} .ws-time .atc-r .fi{opacity:.62}
${DECO(`${T} .ws-time`, 'i3', 'right:-60px;top:-70px;width:280px;height:280px', ONH)}
${T} .ws-time{gap:14px;container-type:inline-size}${T} .ws-time>*{position:relative;z-index:1}
${T} .ws-time-top{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"f r" "a r";align-items:end;column-gap:12px;row-gap:2px}
${T} .ws-free{grid-area:f;min-width:0}${T} .ws-at{grid-area:a;flex-direction:row;align-items:baseline;justify-content:flex-start;flex-wrap:wrap;gap:0 6px;padding:0;font:500 14px/20px ${MYF};white-space:nowrap}
${T} .ws-time-top .atc-r{grid-area:r;align-self:center;margin:0;width:clamp(96px,30cqi,120px);height:clamp(96px,30cqi,120px)}
${T} .ws-k{font:650 15px/20px ${MYF};letter-spacing:0;text-transform:none}
${T} .ws-big{font:700 clamp(38px,14.5cqi,72px)/1.05 ${MYF};font-variation-settings:'ROND' 100;letter-spacing:-.03em;white-space:nowrap}
${T} .ws-at b{font:650 20px/26px ${MYF};font-variation-settings:'ROND' 100}
${T} .ws-slot{border:0}${T} .ws-slot.is-now{background:color-mix(in srgb,${ONH} 22%,transparent);border:0;clip-path:var(--x-sh-mood);border-radius:0}
${LIN(`${T} .ws-time .progress-bar`, `${T} .ws-time .progress-fill`, 'primary-container')}
${T} .ws-time .progress-bar{background:linear-gradient(90deg,transparent calc(var(--rt-progress) + 2px),var(--att-track) 0)!important}${T} .ws-time .progress-fill{border-right:0}
${T}.atc-live .ws-time .progress-fill{height:12px;margin-top:-3px;overflow:hidden;background:transparent!important}
${T}.atc-live .ws-time .progress-fill::after{content:"";display:var(--x-wavy-d);position:absolute;top:0;bottom:0;left:0;right:-40px;background:var(--att-accent);-webkit-mask:var(--x-wave) 0 50%/40px 12px repeat-x;mask:var(--x-wave) 0 50%/40px 12px repeat-x;animation:atcSlide 1.2s linear infinite!important;animation-play-state:var(--x-anim)}
${T} .ws-day-head{font:650 20px/26px ${MYF};font-variation-settings:'ROND' 60}
${T} .ws-pill{height:32px;padding:0 14px;border:0;border-radius:999px;background:${MSC('secondary-container')};color:${MSC('on-secondary-container')};font:600 13px/20px ${MYF};white-space:nowrap;flex:none}
${T} .ws-tl-bar{height:36px;border:0;border-radius:12px;background:var(--m-sch)}
${T} .ws-tl-shift{background:color-mix(in srgb,var(--att-accent) 12%,transparent);border-color:color-mix(in srgb,var(--att-accent) 50%,transparent)}
${T} .ws-tl-work{top:4px;bottom:4px;background:var(--att-accent);background-image:none;animation:none;border-radius:9px}${T} .ws-tl-now{background:${MSC('tertiary')};width:3px}
${T} .ws-day .modern-table{border:0!important;border-radius:0;background:transparent;box-shadow:none;overflow:visible;border-collapse:separate;border-spacing:0 2px}
${T} .ws-day .modern-table :is(thead,tr,th){background:transparent!important}${T} .ws-day .modern-table th{height:28px;border:0!important;color:var(--att-muted);font:600 12px/16px ${MYF}!important;letter-spacing:.2px!important;text-transform:none!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${T} .ws-day .modern-table :is(th,td){padding-left:12px!important;padding-right:6px!important}
${T} .ws-day .modern-table tbody td{height:46px;border:0!important;background:var(--m-sch);font-weight:550}${T} .ws-day .modern-table tbody tr:hover td{background-image:${LAY(6)}}
${T} .ws-day .modern-table tbody td:first-child{border-radius:4px 0 0 4px}${T} .ws-day .modern-table tbody td:last-child{border-radius:0 4px 4px 0}
${T} .ws-day .modern-table tbody tr:first-child td:first-child{border-top-left-radius:16px}${T} .ws-day .modern-table tbody tr:first-child td:last-child{border-top-right-radius:16px}
${T} .ws-day .modern-table tbody tr:last-child td:first-child{border-bottom-left-radius:16px}${T} .ws-day .modern-table tbody tr:last-child td:last-child{border-bottom-right-radius:16px}
${T} .ws-day .modern-table tbody tr.rt-active td{background-color:${MSC('secondary-container')};color:${MSC('on-secondary-container')}!important}${T} .ws-day .modern-table tbody tr.rt-active td:first-child{border-radius:16px 0 0 16px}${T} .ws-day .modern-table tbody tr.rt-active td:last-child{border-radius:0 16px 16px 0}
${T} .ws-hint{border:0;border-radius:16px;background:var(--m-sch)}${T} .ws-rewards{height:auto;padding:14px 16px;border:0;border-radius:20px;background:var(--m-sch);flex-wrap:wrap;justify-content:space-between;gap:10px 12px}${T} .ws-rw-streak{font-weight:650}
${T} .ws-rw-xp{order:3;flex:1 0 100%}${T} .ws-rw-xp b{height:30px;background:${MSC('tertiary-container')};color:${MSC('on-tertiary-container')};border-radius:999px;font-weight:650}${T} .ws-rw-xp>span{min-width:60px}
${T} .ws-totals{container-type:inline-size;gap:2px}
${T} .ws-tot{height:68px;padding:0 0 0 14px;border:0;border-radius:4px;background:var(--m-sch);font:500 12px/16px ${MYF};min-width:0;white-space:nowrap;overflow:hidden}${T} .ws-tot:first-child{border-radius:20px 4px 4px 20px}${T} .ws-tot:last-child{border-radius:4px 20px 20px 4px}
${T} .ws-tot b{font:650 clamp(12px,4.5cqi,20px)/24px ${MYF};font-variation-settings:'ROND' 100;overflow:hidden;text-overflow:ellipsis}
${T} .game-switcher{border:0;border-radius:999px;background:var(--m-sch);padding:5px;color:${MSC('on-surface-variant')}}
${T} .game-switch-btn{border:0!important;border-radius:999px;background:none!important;color:inherit;transition:border-radius var(--x-spatial-fast),background-color .2s}${T} .game-switch-btn:hover{transform:none;background:color-mix(in srgb,currentColor 8%,transparent)!important}
${T} .game-switch-btn.active{background:var(--att-accent)!important;color:var(--att-on-accent);box-shadow:none}${T} .game-switch-btn:active{border-radius:12px}${T} .game-switch-btn svg:not(.game-crown){width:24px;height:24px}
${T} .snake-game-title{font:650 18px/24px ${MYF};font-variation-settings:'ROND' 60}
${T} .snake-btn,${T} .desk-ghost{border:0;background-color:${MSC('secondary-container')};color:${MSC('on-secondary-container')};font:600 14px/20px ${MYF}}
${T} :is(.snake-btn.is-primary,.desk-primary){background-color:var(--att-accent);color:var(--att-on-accent);font-weight:650}
${PILL(`${T} :is(.snake-btn,.desk-primary,.desk-ghost,.lb-register-btn)`)}
${GROUP(`${T} .snake-controls`, '.snake-btn', '.is-primary')}
${T} :is(.snake-mode-chip,.game-score-btn){border:0;border-radius:12px;background:var(--m-sch);color:var(--att-text)}
${T} .snake-canvas{border-radius:20px}
${T} .ws-board-head>span:first-child{font:650 18px/24px ${MYF};font-variation-settings:'ROND' 60}
${T} .ws-join-in{padding:0 20px;border:0;border-radius:999px;background:var(--m-sch);color:var(--att-text)}${T} .ws-join-in:focus{outline:2px solid var(--att-accent);outline-offset:0}
${T} .desk-body{border:0;border-radius:36px;box-shadow:none}${T} .desk-body:not(:has(.desk-img)){background:${MSC('tertiary-container')};color:${MSC('on-tertiary-container')}}
${T} .desk-body:not(:has(.desk-img)) .desk-qbg{inset:-34% -34% 24% 30%;width:auto;height:auto;background:${MSC('on-tertiary-container')};background-image:none;opacity:.08;clip-path:var(--x-sh-i2)}
${T} .desk-body:not(:has(.desk-img)) .desk-q :is(blockquote,figcaption,svg){color:${MSC('on-tertiary-container')}}${T} .desk-q blockquote{font:600 24px/30px ${MYF};font-variation-settings:'ROND' 100;font-style:normal;letter-spacing:-.2px}
${T} .desk-kebab{border:0;background:color-mix(in srgb,var(--m-sch) 85%,transparent);color:var(--att-text)}
html.atc-mat .ach-ui{--ach-surface:${MSC('surface-container-high')};--ach-panel:${MSC('surface-container')};--ach-blur:none;--ach-border:transparent;--ach-shadow:none;--ach-text:${MSC('on-surface')};--ach-muted:${MSC('on-surface-variant')};`
    + `--ach-accent:${MSC('primary')};--ach-on-accent:${MSC('on-primary')};--ach-ink:${MSC('primary')};--ach-inner:${SCH};--ach-inner-border:transparent;--ach-track:${MSC('secondary-container')};--ach-ok:var(--x-ok);--ach-focus:${MSC('primary')};--ach-font:${MYF};--ach-display:${MYF}}
${[['common', '#4F5B6B', '#B9C3CF'], ['rare', '#1F5FBF', '#7CB8FF'], ['epic', '#6B2FCB', '#C9A2FF'], ['legendary', '#8A5300', '#FFC857']].map(([k, l, d]) => `html.atc-mat .ach-t-${k}{--md-g:${l};--md-disc:color-mix(in srgb,var(--md-g) 15%,${MSC('surface-container')});--md-ring:color-mix(in srgb,var(--md-g) 50%,transparent)}html.atc-mat[data-x-dark] .ach-t-${k}{--md-g:${d}}`).join('')}
html.atc-mat .ach-t-locked{--md-g:${MSC('on-surface-variant')};--md-disc:${MSC('surface-container')};--md-ring:${MSC('outline-variant')};--md-badge:${MSC('surface-container-high')};--md-lock:${MSC('on-surface-variant')}}
${T} .xpr{gap:2px}${T} .xpr-head{margin-bottom:8px}${T} .xpr-progress{margin-bottom:12px}
${T} .xpr-title{color:var(--att-accent)}${T} .xpr-title>span{font:650 18px/24px ${MYF};font-variation-settings:'ROND' 60}
${T} .xpr-level{height:32px;padding:0 14px;background:${MSC('tertiary-container')};color:${MSC('on-tertiary-container')};border-radius:999px;font-weight:650}
${LIN(`${T} .xpr-bar`, `${T} .xpr-fill`, 'surface-container')}
${T} .xpr-row{height:44px;border:0;border-radius:4px;background:var(--m-sch)}${T} .xpr-progress+.xpr-row{border-radius:20px 20px 4px 4px}${T} .xpr-milestone[style*=none]+.xpr-row{border-radius:20px 20px 4px 4px}
${T} .xpr-flame{width:28px;height:28px;align-items:center;justify-content:center;background:${MSC('tertiary-container')};color:${MSC('on-tertiary-container')};clip-path:var(--x-sh-i2)}${T} .xpr-streak-n{font-weight:650}
${T} .xp-tasks-dots i:not([class]){background:${MSC('outline-variant')}}${T} .xpr-stats{gap:2px}${T} .xpr-stat{height:104px;gap:6px;border:0;border-radius:4px;background:var(--m-sch)}${T} .xpr-stat:first-child{border-radius:4px 4px 4px 20px}${T} .xpr-stat:last-child{border-radius:4px 4px 20px 4px}
${T} .xpr-stat-v{order:-1;min-width:64px;height:64px;box-sizing:border-box;padding:0 14px;display:grid;place-items:center;background:${MSC('primary-container')};color:${ONH};clip-path:var(--x-sh-i3);font:700 22px/1 ${MYF};font-variation-settings:'ROND' 100}
${T} .xpr-stat:last-child .xpr-stat-v{background:${MSC('tertiary-container')};color:${MSC('on-tertiary-container')};clip-path:var(--x-sh-i5)}
${T} .xp-achievements{margin-top:12px;padding:12px 12px 10px;border:0;border-radius:20px;background:var(--m-sch)}
${PILL(`${T} .xp-achievements-view-all`)}
${T} :is(.emoji-display,.progress-bar,.modern-table tr,.settings-button,.developer-info,.pip-button):hover{transform:none!important}
html.atc-mat #attendance-settings-modal.settings-modal{background:${MSC('surface-container')}!important;border:0;border-radius:32px;box-shadow:0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.3);backdrop-filter:none;-webkit-backdrop-filter:none;color:var(--att-text);font-family:${MYF}}
html.atc-mat .settings-modal .settings-title{background:none!important;-webkit-text-fill-color:currentColor!important;color:var(--att-text)!important;font:650 26px/32px ${MYF}!important;font-variation-settings:'ROND' 60;animation:none!important}
html.atc-mat .settings-modal .settings-subhead{color:var(--att-accent);font:650 13px/18px ${MYF};letter-spacing:0;text-transform:none}
html.atc-mat .settings-modal .settings-option{margin:0 0 2px!important;border:0!important;border-radius:4px;background:var(--m-sch)!important;box-shadow:none!important;backdrop-filter:none;-webkit-backdrop-filter:none;color:var(--att-text);font-family:${MYF}}
html.atc-mat .settings-modal :is(.settings-subhead+.settings-option,.settings-group>.settings-option:first-child){border-radius:20px 20px 4px 4px}/* The widget colours these by the OS scheme; Mode may differ. */
html.atc-mat .settings-modal .settings-group :is(span,small,code,label,summary,li,p):not([style*=color]){color:var(--att-text)!important}html.atc-mat .settings-modal :is(.settings-group>.settings-option:last-of-type,.settings-option:has(>[data-pref=myContrast])){border-radius:4px 4px 20px 20px}html.atc-mat .settings-modal .settings-option{gap:12px}html.atc-mat .settings-modal .toggle-switch{flex:none}
html.atc-mat .settings-modal .close-modal-button{height:44px;background:var(--att-accent)!important;color:var(--att-on-accent);font:650 15px/20px ${MYF}}
${PILL('html.atc-mat .settings-modal .close-modal-button')}
html.atc-mat .settings-modal .settings-tab{border:0;border-radius:999px;background:none;color:var(--att-muted);font:600 13px/20px ${MYF}}
html.atc-mat .settings-modal .settings-tab.is-active{background:${MSC('secondary-container')};color:${MSC('on-secondary-container')}}
html.atc-mat .settings-modal .settings-select{border:0;border-radius:999px;background-color:${MSC('surface-container')};color:var(--att-text);font-family:${MYF}}html.atc-mat .settings-modal .settings-select:focus{outline:2px solid var(--att-accent)}
html.atc-mat .settings-modal .toggle-switch{width:52px;height:32px;border-radius:16px;background:var(--m-sch);box-shadow:inset 0 0 0 2px var(--m-out)}
html.atc-mat .settings-modal .toggle-switch::after{top:8px;left:8px;width:16px;height:16px;background:var(--m-out);box-shadow:none;transition:all .2s cubic-bezier(.2,0,0,1)}
html.atc-mat .settings-modal .toggle-switch.active{background:var(--att-accent);box-shadow:none}
html.atc-mat .settings-modal .toggle-switch.active::after{top:4px;left:4px;width:24px;height:24px;background:var(--att-on-accent);transform:translateX(20px)}
.settings-modal:not(:has([data-pref=myColor] option[value=custom]:checked)) .my-seed{display:none!important}
html.atc-mat .my-seed .cyber-color-pickers,html.atc-mat .settings-option:has(>.atc-over)>select{display:none}html.atc-mat .settings-option:has(>.atc-myp){flex-wrap:wrap;row-gap:12px}
.atc-myp{display:flex;flex-wrap:wrap;gap:10px;width:100%;padding:3px}
.atc-myp button{position:relative;width:44px;height:44px;padding:0;border:0;border-radius:50%;cursor:pointer;color:#fff;background:var(--sw);transition:border-radius var(--x-spatial),transform var(--x-spatial-fast),box-shadow .2s}
.atc-myp button:hover{transform:scale(1.06)}.atc-myp button[aria-pressed=true]{border-radius:14px;box-shadow:0 0 0 3px var(--m-sch),0 0 0 5px var(--att-text)}
.atc-myp button svg{position:absolute;inset:0;margin:auto;width:20px;height:20px;filter:drop-shadow(0 1px 1px rgba(0,0,0,.5))}
.atc-seg{display:flex;margin-left:auto}.atc-seg button{height:36px;padding:0 14px;border:0;background:${MSC('surface-container')};color:var(--att-text);font:600 13px/20px ${MYF};cursor:pointer;transition:border-radius var(--x-spatial-fast),background-color .2s}.atc-seg button:hover{background-image:${LAY(8)}}
${GROUP('.atc-seg', 'button', '[aria-pressed=true]')}.atc-seg button[aria-pressed=true]{background:var(--att-accent);color:var(--att-on-accent)}
:is(.atc-seg,.atc-myp) button:focus-visible,.atc-hue:focus-visible{outline:3px solid ${MSC('secondary')};outline-offset:2px}
.atc-hue{-webkit-appearance:none;appearance:none;flex:1;min-width:160px;height:28px;margin:0 0 0 16px;border:0;border-radius:14px;background:linear-gradient(90deg,var(--hues));cursor:pointer}
.atc-hue::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:44px;border:3px solid ${MSC('surface-container')};border-radius:8px;background:var(--th);box-shadow:0 0 0 2px var(--att-text)}.atc-hue::-moz-range-thumb{width:8px;height:38px;border:3px solid ${MSC('surface-container')};border-radius:8px;background:var(--th)}
html.atc-mat .xp-milestone-notification{background:${MSC('inverse-surface')};color:${MSC('inverse-on-surface')};border:0;border-radius:16px;font-family:${MYF};box-shadow:0 4px 8px 3px rgba(0,0,0,.15),0 1px 3px rgba(0,0,0,.3)}
html.atc-mat :is(.atc-pop,.atc-c-careers,.atc-c-profile,.atc-bg.is-hero,.atc-lr-bal){${HERO}}
html.atc-mat app-food-menu-widget .highlighted-content{color:${MSC('on-secondary-container')}!important}
html.atc-mat .atc-k{font-size:13px;letter-spacing:0;text-transform:none}${T} .ws-slot .att-ico{opacity:.6}${T} .ws-slot:is(.is-past,.is-now) .att-ico{opacity:1}
html.atc-mat :is(.atc-c-profile .atc-time,.atc-lr-rt,.atc-pop .atc-btn.is-tonal){background:var(--x-tile)}
html.atc-mat :is(.atc-bg-tiles,.atc-lr-cnt){gap:2px;border-radius:20px;overflow:hidden}html.atc-mat :is(.atc-bt,.atc-lr-ct){border-radius:4px}
html.atc-mat :is(.atc-bg:not(.is-hero) .atc-bt,.atc-lr-ct:not(.is-total),.atc-lr-ty,app-health-widget li){--x-tile-2:${MSC('primary-container')};--x-on-tile-2:${ONH}}html.atc-mat .atc-lg.is-on{border-radius:999px}
${LR} .atc-lr-tbl{padding:0 12px 4px}${LR} .atc-lr-g{margin-bottom:2px}${LR} .atc-lr-g.is-h>div{height:34px;background:none}${LR} .atc-lr-g.is-r>div{border:0;background-color:var(--x-tile)}${LR} .atc-lr-g.is-r:hover>div{background-image:${LAY(6)};background-color:var(--x-tile)}
${LR} .atc-lr-g.is-r{border-radius:4px;overflow:hidden}${LR} .atc-lr-g.is-h+.is-r{border-top-left-radius:16px;border-top-right-radius:16px}${LR} .atc-lr-g.is-r:last-child{border-bottom-left-radius:16px;border-bottom-right-radius:16px}${LR} [data-atc-lr=list]>.d-flex{border-top:0}${LR} h6{font-family:${MYF}}
${AT} .attendence-outer .attendence-box{border-radius:20px!important}
${ATL} .form-floating-label :is(input,select){border-radius:26px!important;box-shadow:none!important;padding-left:22px!important}${ATL} .form-floating-label>label{left:22px!important}${ATL} .form-floating-label :is(input,select):focus{box-shadow:inset 0 0 0 2px ${MSC('primary')}!important}
${AT} .main-attendance-table{padding:0 12px 10px}${AT} .main-attendance-table>table{border-spacing:0 2px}
${AT} .main-attendance-table thead th{background:var(--x-card)!important;color:${MSC('on-surface-variant')}!important;position:sticky;top:0;z-index:2}
${AT} .main-attendance-table tbody tr>td{height:40px;border:0!important;background-color:var(--x-tile)!important;font-size:13px!important}${AT} .main-attendance-table tbody tr:hover>td{background-image:${LAY(6)}!important;background-color:var(--x-tile)!important}
${AT} .main-attendance-table tbody tr>td:first-child{border-radius:4px 0 0 4px}${AT} .main-attendance-table tbody tr>td:last-child{border-radius:0 4px 4px 0}
${AT} .main-attendance-table tbody tr:first-child>td:first-child{border-top-left-radius:16px}${AT} .main-attendance-table tbody tr:first-child>td:last-child{border-top-right-radius:16px}
${AT} .main-attendance-table tbody tr:last-child>td:first-child{border-bottom-left-radius:16px}${AT} .main-attendance-table tbody tr:last-child>td:last-child{border-bottom-right-radius:16px}
${MYI_CSS}`;

// LIQUID GLASS surfaces, injected for that theme only. --lg names a surface's kind for lgEngine; while it runs (html.lg-gl) the canvas draws the
// slab and its shadow, and the CSS fill steps aside. Without it (mesh, no WebGL, an unreadable image) the same slab is a clear dark fill with a
// lit edge. No blur on any card. What opens over other text (popovers, Settings, toasts) is solid dark glass (--x-pop).
const L = 'html[data-att-skin][data-x-fam=lg]', LH = L + ':not(.lg-nofx)', LGL = L + '.lg-gl', LP = L + ' #global-portal', LA = LP + ' #attendence-record-tab';
const LG_CARD = [`${LP} .box-widget:not(.box-widget .box-widget)`, `${LP} .gp-footer .footer-col`, `${L} .atc-bg`, `${LP} .side-nav-tab`, `${L} #sidebarNav`, `${LA} .main-attendance-table`];
const LG_TILE = [`${L} .atc-bt`, `${L} .attendence-outer .attendence-box`, `${L} app-health-widget li`, `${L} .box-widget .highlighted-content`];
const LG_CTRL = [`${LA} .pagination .page-link`, `${L} .atc-lg`, `${LA} li[data-atc-xl] .gp-btn`];
const LG_FILL = [`${LP} :is(.gp-btn-primary,.btn-primary)${NW}`, `${LA} .pagination :is(.page-item.active .page-link,input.page-link)`, `${L} .atc-lg.is-on`];
const LG_FIELD = [`${LA} .form-floating-label :is(input,select)`, `${LA} .search-box .custom-search-input`];
const LG_BAR = [`${L} nav.gp-main-navbar`], LG_HOV = LG_CARD.slice(0, 3), LG_KNOB = LG_CTRL.concat(LG_FILL);
const J = (a, s = '', f = x => x) => a.map(x => f(x) + s).join(','), hov = s => s.replace(L, LH), onGL = s => s.replace(L, LGL);
const LG_FLAT = LG_TILE.filter(t => !/attendence-box/.test(t)).concat(`${L} .atc-lr-rt`, `${L} .atc-lr-ct`), LG_SLAB = LG_CARD.concat(LG_TILE[1], `${LP} #leave-record-tab [data-atc-lr=tools]`, `${LP} #leave-record-tab [data-atc-lr=list]`);
const LG_CHIP = [`${L} .atc-lg:not(.is-on)`, LG_CTRL[2], `${L} .atc-lr-acts .atc-lr-btn:not(.is-fill)`], LGC = 'background:transparent!important;box-shadow:none!important', HAIR = 'inset 0 0 0 1px var(--lg-hair)', TOPLIT = `linear-gradient(180deg,${W(.07)},transparent 40%)`;
const LG_CSS = () => `
@property --lg-spot{syntax:'<number>';inherits:false;initial-value:0}@property --mx{syntax:'<length-percentage>';inherits:false;initial-value:50%}@property --my{syntax:'<length-percentage>';inherits:false;initial-value:0%}
html[data-x-fam=lg]{--lg-spring:cubic-bezier(.34,1.45,.55,1);--lg-hair:${W(.16)};--lg-line:inset 0 1px 0 ${W(.42)},inset 0 0 0 1px ${W(.14)};--lg-drop:0 1px 2px rgba(0,0,0,.35),0 18px 40px -20px rgba(0,0,0,.65)}
${SQC ? cutSel().map(s => `html[data-x-fam=lg] ${s}{corner-shape:squircle}`).join('') : ''}
${J(LG_SLAB)}{--lg:card;isolation:isolate;border:0!important;box-shadow:var(--lg-line),var(--lg-drop)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;${SQ(32)};
 background:radial-gradient(260px circle at var(--mx,50%) var(--my,0%),rgba(255,255,255,calc(var(--lg-spot) * .08)),transparent 70%),var(--x-card)!important}
${LG_TILE[1]}{${SQ(28)}}${J(LG_HOV.concat(LG_CARD[5]))}{position:relative}${J(LG_HOV, ':hover', hov)}{--lg-spot:1}
${J(LG_FLAT)}{background:none!important;border:0!important;box-shadow:none!important}
${J(LG_FIELD)}{--lg:control;background:var(--x-glass)!important;border:0!important;box-shadow:${HAIR}!important;color:${OS}!important;${SQ(16)}}
${J(LG_FIELD, ':focus')}{box-shadow:0 0 0 2px #FFFFFF!important}
${J(LG_KNOB)}{border:0!important;transition:transform .3s var(--lg-spring)}${J(LG_KNOB, ':hover', hov)}{transform:scale(1.04)}${J(LG_KNOB, ':active', hov)}{transform:scale(.96);transition-duration:.12s}
${J(LG_CTRL)}{background:none!important;box-shadow:${HAIR}!important;color:${OS}!important;${SQ(14)}}
${J(LG_CHIP)}{--lg:control;background:var(--x-glass)!important}${LP} #leave-record-tab :is([data-atc-lr=tools] :is(input,select),.search-box input){background:${W(.09)}!important;box-shadow:${HAIR}!important;${SQ(16)}}
${J(LG_FILL)}{background:var(--x-fill)!important;color:var(--x-on-fill)!important;box-shadow:0 6px 18px -8px rgba(0,0,0,.6)!important;${SQ(16)}}
${J(LG_BAR)}{--lg:bar;background:var(--x-nav)!important;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:inset 0 -1px 0 var(--lg-hair),var(--lg-drop)!important}
${LP} :is(.box-widget,.gp-footer) :is(button.nav-link,.box-widget-title-new){background:none!important;clip-path:none!important;box-shadow:${HAIR}!important;color:${OS}!important;${SQ(14)}}
${LP} :is(.box-widget,.gp-footer) :is(button.nav-link.active,.box-widget-title-new.active,span.selected){background:var(--x-fill)!important;color:var(--x-on-fill)!important;box-shadow:none!important;${SQ(14)}}
${L} .atc-v-seg>span:not(.is-on){background:${W(.1)};color:#FFFFFF}${LP} .box-widget.atc-c-recognition button.nav-link.nav-link.active{background:none!important;box-shadow:none!important;color:#FFFFFF!important}
/* Type on the bare wallpaper carries its own shade. */
${L} .atc-lg-meta{padding:4px 12px;background:rgba(0,0,0,.5);color:#FFFFFF;${SQ(12)}}
${LA} .attendence-inner>div:first-child>h5,${L} .atc-lr-h :is(h2,p),${LP} .body_content>.justify-content-between:first-child .justify-content-end{text-shadow:0 0 2px rgba(0,0,0,.7),0 1px 4px rgba(0,0,0,.6),0 2px 22px rgba(0,0,0,.75)!important}
${L} .header-icons :is(.bg-icon,.bg-iconEmp,.bg-iconWider) .icon-link{background:${W(.1)}!important;box-shadow:${HAIR}}
${L} #sidebarNav .sidebar-icons-link:is(:hover,.selected){background:${W(.16)}!important;color:#FFFFFF!important;${SQ(12)}}
${LA}#attendence-record-tab .main-attendance-table>table thead :is(tr,th){background:rgba(0,0,0,.24)!important}
html[data-x-fam=lg] .atc-pop{background:${TOPLIT},var(--x-pop);border:0;box-shadow:var(--lg-line),0 24px 60px -12px rgba(0,0,0,.75);${SQ(28)}}
html[data-x-fam=lg] .atc-pal-d{background:${TOPLIT},var(--x-pop);box-shadow:var(--lg-line),0 24px 60px -12px rgba(0,0,0,.75)}
${L} .atc-c-profile .atc-time{background:none;border:0;border-radius:0;box-shadow:inset 0 1px 0 var(--lg-hair)}
${J(LG_SLAB.concat(LG_FIELD, LG_BAR), '', onGL)}{${LGC}}${J(LG_CHIP, '', onGL)}{background:transparent!important}${LGL} body::before{display:none}${LGL}{background:var(--x-page)}${LGL} body{background:transparent!important}`;
// The widget panel under Liquid: its --att-* tokens from the palette (always dark), so the float follows; a glass panel with bead cards.
const TL = '#total-time-summary.lg-theme', TG = 'html[data-atc-theme=liquid] #total-time-summary';
const LSM = 'html.atc-liquid .settings-modal';
// Game Mode on: every card is its own slab, the panel around them none. Off: the panel is the one slab. Inside a slab: type, hairlines, controls.
const LW_ON = `${TG}:not(.game-mode-off)`, LW_OFF = `${TG}.game-mode-off`, LW_SLAB = `${LW_ON} :is(.ws-card,.ws-head,.snake-game-container,.xpr,.desk:not(.has-img)),${LW_OFF}`, LW_BEAD = `${TG} :is(.ws-head .settings-button,.ws-head .developer-info,.snake-btn:not(.is-primary),.game-switch-btn.active)`;
const PRISM = 'linear-gradient(90deg,#FFFFFF,#FFFFFF calc(100% - 56px),#A6ECFF calc(100% - 40px),#B9AEFF calc(100% - 26px),#FFB3DC calc(100% - 13px),#FFDDA3)', FLAT = 'border:0;background:none;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none';
const LGW_CSS = `
${TL}{--att-panel:var(--x-pop);--att-border:var(--lg-hair);--att-shadow:var(--lg-line),var(--lg-drop);--att-text:#FFFFFF;--att-muted:${OSV};--att-accent:var(--x-fill);--att-on-accent:var(--x-on-fill);--att-ink:#FFFFFF;
 --att-track:var(--x-track);--att-inner:${W(.09)};--att-inner-b:var(--lg-hair);--att-display:'Sora',system-ui,sans-serif;--att-scheme:dark;--att-card:var(--x-card);--att-ok:var(--x-ok);
 --att-danger:var(--x-danger);--att-low:var(--x-low);--att-tense:var(--x-tense);--att-void:var(--x-void);--att-up:var(--x-ok);--att-run:var(--x-tense);--att-home:var(--x-home);color-scheme:dark}
${TG}:is(*,:hover){color:var(--att-text);font-family:'Sora',system-ui,sans-serif}${LW_ON}:is(*,:hover){padding:0;${FLAT}}${LW_OFF}:is(*,:hover){padding:0;${SQ(36)}}${LW_OFF}>.ws-center{padding:24px 26px;${FLAT}}
${TG}::before,${TG} .rt-sweep{display:none}
${LW_SLAB}{--lg:card;border:0;background:var(--x-card);box-shadow:var(--lg-line),var(--lg-drop);backdrop-filter:none;-webkit-backdrop-filter:none}
${LW_ON} :is(.ws-card,.ws-head,.snake-game-container,.xpr,.desk){${SQ(32)}}${LW_ON} .ws-head{height:auto;padding:14px 20px}${LW_ON} .xpr{padding:18px 20px}${LW_ON} .left-panel .snake-game-container{padding:14px 16px}
${LW_OFF} .ws-card{--lg:none;${FLAT}}${LW_OFF} .ws-day{border-top:1px solid var(--lg-hair)}
${LW_BEAD}{--lg:bead;border:0;background:${W(.09)};box-shadow:${HAIR};color:#FFFFFF}
${TG} :is(.ws-head .settings-button,.ws-head .developer-info,.ws-head .pip-button,.snake-btn,.desk-ghost,.desk-primary,.lb-register-btn,.game-switch-btn,.xp-achievements-view-all){${SQ(16)}}
html.lg-gl :is(${LW_SLAB}),html.lg-gl :is(${LW_BEAD}){background:transparent;box-shadow:none}html.lg-gl :is(${LW_BEAD}){box-shadow:${HAIR}}
${TG} :is(.snake-btn,.game-switch-btn,.desk-ghost,.desk-primary,.lb-register-btn){transition:transform .3s var(--lg-spring)}
${TG} :is(.snake-btn.is-primary,.ws-head .pip-button,.desk-primary,.lb-register-btn,.xp-achievements-view-all){border:0;background:var(--x-fill);color:var(--x-on-fill);box-shadow:0 6px 18px -8px rgba(0,0,0,.6)}
${TG} :is(.desk-ghost,.cyber-bg-btn){border:0;background:none;box-shadow:${HAIR};color:#FFFFFF}
${TG} .game-switcher{padding:0;${FLAT}}${TG} .game-switch-btn:not(.active){border:0;background:transparent;box-shadow:none;color:#FFFFFF;opacity:.78}${TG} .game-switch-btn:not(.active):hover{background:${W(.12)};opacity:1}
${TG} :is(.snake-mode-chip,.game-score-btn,.ws-pill,.xpr-level,.ws-rw-xp b){border:0;background:none;box-shadow:${HAIR};color:#FFFFFF;${SQ(12)}}
${TG} .ws-board-sync{border:0;box-shadow:${HAIR};color:#FFFFFF;${SQ(10)}}
${TG} .ws-head .summary-title{font-size:22px;font-weight:600;letter-spacing:-.02em;white-space:nowrap}${LW_OFF} .ws-head .summary-title{font-size:19px}
${TG} .ws-big{font-size:68px;font-weight:500;letter-spacing:-.05em}${LW_OFF} .ws-big{font-size:58px}${TG} .ws-at b{font-weight:600}
${TG} .ws-time .progress-fill,${TG} .ws-rw-xp i,${TG} .xpr-bar>*{background:${PRISM}!important;box-shadow:none}
${TG} .ws-tl-work{background:#FFFFFF;animation:none}${TG} .ws-tl-bar{background:${W(.07)};border:0;box-shadow:${HAIR};${SQ(10)}}${TG} .ws-tl-shift{background:${W(.07)};border-color:${W(.6)}}
${TG} .ws-day .modern-table{border-radius:0;${FLAT}}${TG} .ws-day .modern-table :is(thead,tr,th,td),${TG} .ws-total-row td{background:none}
${TG} :is(.ws-tot,.ws-hint){border:0;border-radius:0;background:none;box-shadow:0 -1px 0 var(--lg-hair)}
${TG} :is(.xpr-info,.xpr-row,.xpr-stat,.xp-achievements){border:0;border-radius:0;background:none;box-shadow:0 -1px 0 var(--lg-hair)}${TG} .xpr-stat-v{color:#FFFFFF}
${TG} .ws-row.is-me,${TG} button.ws-row.is-me{border-color:transparent;background:${W(.16)};${SQ(14)}}${TG} button.ws-row:hover{${SQ(14)}}${TG} .ws-row em{background:none;box-shadow:${HAIR}}
${TG} :is(.settings-button,.developer-info,.pip-button,.desk-kebab){backdrop-filter:none;-webkit-backdrop-filter:none}
${TG} .att-about :is(.att-about-chips span,.att-about-ver){${SQ(12)}}
${TG} .ws-join-in{border:0;color:#FFFFFF;background:${W(.09)};box-shadow:${HAIR};${SQ(14)}}
${TG} .ach-ui,html.atc-liquid .ach-ui{--ach-surface:var(--x-pop);--ach-panel:var(--x-pop);--ach-blur:none;--ach-border:var(--lg-hair);--ach-shadow:var(--lg-line),0 24px 60px -12px rgba(0,0,0,.75);
 --ach-text:#FFFFFF;--ach-muted:${OSV};--ach-accent:var(--x-fill);--ach-on-accent:var(--x-on-fill);--ach-ink:#FFFFFF;--ach-inner:${W(.07)};--ach-inner-border:var(--lg-hair);--ach-track:var(--x-track);--ach-ok:var(--x-ok);--ach-focus:#FFFFFF}
html:not(.lg-nofx) ${TG} :is(.snake-btn,.desk-ghost,.desk-primary,.lb-register-btn,.game-switch-btn):hover{transform:scale(1.04)}html:not(.lg-nofx) ${TG} :is(.snake-btn,.desk-primary,.lb-register-btn,.game-switch-btn):active{transform:scale(.96);transition-duration:.12s}
/* pop-ups: solid dark glass */
html.atc-liquid .xp-milestone-notification{padding:12px 18px;border:0;background:${TOPLIT},var(--x-pop);box-shadow:var(--lg-line),0 16px 40px -12px rgba(0,0,0,.7);backdrop-filter:none;-webkit-backdrop-filter:none;color:#FFFFFF;font:600 14px/20px 'Sora',system-ui,sans-serif;text-shadow:none;${SQ(18)}}
html.atc-liquid .ach-toast{${SQ(22)}}
/* Settings: a solid dark slab (it opens over text), rows on hairlines, white where something is chosen. */
html.atc-liquid .settings-modal-overlay{background:rgba(0,0,0,.6);backdrop-filter:none;-webkit-backdrop-filter:none}
${LSM}{--att-accent:var(--x-fill);--att-on-accent:var(--x-on-fill);border:0;color:#FFFFFF;font-family:'Sora',system-ui,sans-serif;background:${TOPLIT},var(--x-pop);backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:var(--lg-line),0 32px 80px -16px rgba(0,0,0,.8);${SQ(40)}}
${LSM} .settings-title{background:none;color:#FFFFFF;-webkit-text-fill-color:#FFFFFF;font-weight:600;letter-spacing:-.02em}
${LSM} .settings-tabs{width:max-content;max-width:100%;gap:4px;padding:0;border:0;background:none;box-shadow:none}
${LSM} .settings-tab{border:0;background:transparent;color:${OSV};${SQ(14)}}${LSM} .settings-tab:hover{color:#FFFFFF;background:${W(.08)}}${LSM} .settings-tab.is-active{color:var(--x-on-fill);background:var(--x-fill);box-shadow:none}
${LSM} .settings-option{column-gap:16px;border:0;border-radius:0;margin:0;background:none;box-shadow:0 1px 0 var(--lg-hair)}${LSM} .settings-option:hover{transform:none;background:${W(.04)}}${LSM} .settings-option-label{color:#FFFFFF}${LSM} .settings-option>:is(.toggle-switch,select){flex:none}${LSM} svg:is([data-icon=image],[data-icon=wave]){filter:grayscale(1)}
${LSM} .toggle-switch{width:52px;height:30px;flex:none;border-radius:999px;background:${W(.12)};box-shadow:${HAIR}}${LSM} .toggle-switch.active{background:var(--x-fill)}
${LSM} .toggle-switch::after{top:3px;left:3px;width:24px;height:24px;background:#FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,.4);transition:transform .45s var(--lg-spring)}${LSM} .toggle-switch.active::after{transform:translateX(22px);background:var(--x-on-fill)}
${LSM} .settings-select,${LSM} .cyber-bg-btn{border:0;color:#FFFFFF;background-color:${W(.07)};box-shadow:${HAIR};${SQ(14)}}${LSM} .settings-select option{background:var(--x-pop);color:#FFFFFF}
${LSM} .cyber-color-pickers input[type=color]{width:40px;height:40px;border:0;box-shadow:${HAIR};${SQ(14)}}${LSM} input[type=range]{accent-color:#FFFFFF}
${LSM} .close-modal-button{border:0;color:var(--x-on-fill);background:var(--x-fill);box-shadow:none;${SQ(18)}}
.lg-optics>summary{cursor:pointer;gap:12px}.lg-optics>summary::-webkit-details-marker{display:none}.lg-optics>summary small{margin-left:auto;opacity:.75;font-size:.75rem}
.lg-optics>summary::after{content:"";flex:none;width:7px;height:7px;margin:0 4px 3px;border:solid currentColor;border-width:0 2px 2px 0;rotate:45deg;transition:rotate .2s}
.lg-optics[open]>summary::after{rotate:-135deg;margin-bottom:-3px}.lg-optics>.settings-option:not(summary){margin-left:16px}
/* Palette cards: the wallpaper's colours behind a small clear slab. */
${LSM} .settings-option:has(>.atc-lgp){flex-wrap:wrap;row-gap:12px}${LSM} .settings-option:has(>.atc-lgp)>select{display:none}
.atc-lgp{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;width:100%}
.atc-lgp button{position:relative;height:76px;padding:0;overflow:hidden;border:0;cursor:pointer;background:var(--sw);color:#FFFFFF;box-shadow:${HAIR};${SQ(20)}}
.atc-lgp button::before{content:"";position:absolute;left:12px;right:12px;top:12px;height:24px;background:rgba(0,0,0,.28);box-shadow:inset 0 1px 0 ${W(.7)},inset 0 0 0 1px ${W(.28)};${SQ(12)}}
.atc-lgp button span{position:absolute;left:12px;right:8px;bottom:9px;text-align:left;font:600 13px/18px 'Sora',system-ui,sans-serif;text-shadow:0 1px 3px rgba(0,0,0,.7)}
.atc-lgp button[aria-pressed=true]{box-shadow:inset 0 0 0 3px #FFFFFF}.atc-lgp button:focus-visible{outline:2px solid #FFFFFF;outline-offset:2px}
.settings-modal:not(:has([data-pref=lgPalette] option[value=custom]:checked)) .lg-colors{display:none!important}`;
// GLASSMORPHIC AURORA AND JUST BUSINESS share one quiet layer: one frame per block, sections on hairlines, sentence case, one weight step,
// single-colour icons, solid pop-ups. Aurora is neutral frost over a drawn sky (auSky); Business is ruled white sheets. Radii and lines are tokens.
const U = 'html:is(.atc-aurora,.atc-biz)', UR = 'html[data-att-skin]:is(.atc-aurora,.atc-biz)', UP = UR + ' #global-portal', UT = U + ' #total-time-summary', US = U + ' #attendance-settings-modal';
const A = 'html[data-att-skin][data-x-fam=aurora]', toA = s => s.replace(L, A), toAH = s => s.replace(L, A + ':not(.lg-nofx)');
const LINE = '1px solid var(--x-line)', BZ = 'html[data-att-skin].atc-biz', FLAT0 = 'border:0;border-radius:0;background:none;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none', TILE2 = 'background:var(--x-tile-2);color:var(--x-on-tile-2)';
const AU_CSS = `
${J(LG_CARD, '', toA)}{isolation:isolate;border:${LINE}!important;background:var(--lg-base,var(--x-card))!important;box-shadow:var(--x-card-shadow)!important;backdrop-filter:var(--x-glass-blur);-webkit-backdrop-filter:var(--x-glass-blur)}
${A} :is(.atc-c-profile,.atc-bg.is-hero){--lg-base:var(--x-hero)}
${J(LG_HOV, '', toA)}{transition:border-color .2s}${J(LG_HOV, ':hover', toAH)}{border-color:var(--x-line-2)!important}
${J(LG_TILE, '', toA)}{background:var(--x-tile)!important;border:0!important;box-shadow:none!important}
${toA(LG_TILE[1])}{border:${LINE}!important;background:var(--x-card)!important;backdrop-filter:var(--x-glass-blur);-webkit-backdrop-filter:var(--x-glass-blur)}${J(LG_FIELD, '', toA)}{background:var(--x-card)!important}
${J(LG_FILL, '', toA)}{background:var(--x-fill)!important;color:var(--x-on-fill)!important;border:0!important;box-shadow:none!important}
${J(LG_BAR, '', toA)}{backdrop-filter:var(--x-glass-blur);-webkit-backdrop-filter:var(--x-glass-blur)}`;
const FLOAT_M = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>${MYI.float}</svg>`)}") center/100% no-repeat`;
const UN_CSS = `
${UT} .pip-placeholder svg{background:currentColor;-webkit-mask:${FLOAT_M};mask:${FLOAT_M}}${UT} .pip-placeholder svg>*{display:none}${UT} .pip-ph-disc{color:var(--x-ink)}
${U} .atc-pop{background:var(--x-pop);backdrop-filter:none;-webkit-backdrop-filter:none;border:${LINE};box-shadow:var(--x-pop-shadow)}${U} :is(.atc-pal-d,.atc-rqp,.atc-mo-d){background:var(--x-pop);box-shadow:var(--x-pop-shadow)}
${U} .atc-k{font-size:13px;line-height:18px;font-weight:500;letter-spacing:0;text-transform:none;color:${OSV}}${U} .atc-big{font-weight:600;letter-spacing:-.02em}
@container (max-width:339px){${U} .atc-time .atc-k{font-size:12px;line-height:16px}}${U} :is(.atc-pop,.atc-time).st-over .atc-k{color:var(--x-tense)}${U} .atc-mood{background:none;clip-path:none;width:40px;height:40px;animation:none}
${U} .atc-streak{padding:0;border:0}${U} .atc-lv{${TILE2};clip-path:none;border-radius:var(--x-r-btn-inner)}${U} .atc-btn.is-tonal{border-radius:var(--x-r-btn)}
${UP} .body_content .gp-users-detail.mr-auto>* span{letter-spacing:0;text-transform:none}${UR} .atc-v-sup small{font-weight:500;letter-spacing:0;text-transform:none}
${UR} #sidebarNav{border-radius:var(--x-r-card)!important}${UR} .gp-main-navbar .navbar-brand::before{background:var(--x-ink)}
${UR} .atc-c-profile .atc-time{padding:12px 0 0;border:0;border-top:${LINE};border-radius:0;background:none}
${UR} .atc-c-profile .fig-pod.lg::before,${UR} .atc-v-sl-av{background:var(--x-line)}${UR} .atc-v-offer>i{display:none}
${UR} .atc-v-offer:nth-child(1){${TILE2}}${UR} .atc-c-company-awards .fig-pod::before{background:${OSV}}
${UR} .main-attendance-table thead :is(tr,th){background:var(--x-pop)!important}
/* Business: tiles become columns between rules. */
${BZ} :is(.atc-bt,.atc-lr-ct,.atc-lr-rt,.atc-v-person,.atc-v-pr,app-health-widget li){border-radius:0;background:none}${BZ} :is(.atc-bg-tiles,.atc-lr-cnt,.atc-lr-rings){gap:0}
${BZ} :is(.atc-bt,.atc-lr-rt,app-health-widget li)+:is(.atc-bt,.atc-lr-rt,li),${BZ} .atc-lr-ct:not(:nth-child(4n+1)){border-left:${LINE}}${BZ} .atc-lr-ct:nth-child(n+5){border-top:${LINE}}${BZ} .atc-bt:first-child{padding-left:0}${BZ} .atc-bt:not(:first-child){padding-left:16px}
${BZ} .atc-v-person+.atc-v-person{box-shadow:0 -1px 0 var(--x-line)}${BZ} .atc-v-pr+.atc-v-pr{box-shadow:-1px 0 0 var(--x-line)}${BZ} .atc-c-happening-around-me ul.news-scroll>li{border-radius:0;background:none;box-shadow:0 1px 0 var(--x-line)}
@media (max-width:1365px){${BZ} .atc-lr-ct:nth-child(2n+1){border-left:0}${BZ} .atc-lr-ct:nth-child(n+3){border-top:${LINE}}}
${U} .xp-milestone-notification{padding:12px 16px;border:${LINE};border-radius:var(--x-r-card-sm);background:var(--x-pop);box-shadow:var(--x-pop-shadow);color:${OS};font:500 14px/20px var(--x-font-body);text-shadow:none}
${U} .ach-toast{border-radius:var(--x-r-card-sm)}${U} .ach-toast-label{font-weight:500;letter-spacing:0;text-transform:none}
/* The widget: no panel of its own; the day is one pane, the games, board, rewards and desk card are one each. */
${UT}{--att-panel:var(--x-pop);--att-border:var(--x-line);--att-shadow:var(--x-card-shadow);--att-text:${OS};--att-muted:${OSV};--att-accent:var(--x-fill);--att-on-accent:var(--x-on-fill);--att-ink:var(--x-ink);--att-track:var(--x-track);
 --att-inner:var(--x-tile);--att-inner-b:var(--x-line);--att-display:var(--x-font-num);--att-card:var(--x-card);--att-ok:var(--x-ok);--att-danger:var(--x-danger);--att-low:var(--x-low);--att-tense:var(--x-tense);--att-void:var(--x-void);--att-up:var(--x-ok);--att-run:var(--x-tense);--att-home:var(--x-home)}
${U} .ach-ui{--ach-surface:var(--x-pop);--ach-panel:var(--x-pop);--ach-border:var(--x-line);--ach-shadow:var(--x-pop-shadow);--ach-text:${OS};--ach-muted:${OSV};--ach-accent:var(--x-fill);--ach-on-accent:var(--x-on-fill);--ach-ink:var(--x-ink);--ach-inner:var(--x-tile);--ach-inner-border:var(--x-line);--ach-track:var(--x-track);--ach-ok:var(--x-ok);--ach-focus:var(--x-ink)}
${UT}:is(*,:hover){padding:0;color:var(--att-text);font-family:var(--x-font-body);${FLAT0};box-shadow:none!important}${UT}::before{display:none}
/* No page skin (Web Theme off, or no Plus): the portal's own light page is behind, so panes, the chip and search are solid. */
html.atc-aurora:not([data-att-skin]){--x-card:var(--x-pop);--x-hero:var(--x-pop);--x-glass:var(--x-pop);--x-tile-2:color-mix(in srgb,${OS} 9%,var(--x-pop))}
html.atc-aurora:not([data-att-skin]) #total-time-summary:is(*,:hover){padding:20px;border-radius:24px;background:${MSC('surface')}}html.atc-aurora:not([data-att-skin]) #total-time-summary.game-mode-off:is(*,:hover){padding:0}
${UT}>.ws-center,${UT} .left-panel :is(.snake-game-container,.ws-card),${UT} .xpr,${UT} .desk-body{border:${LINE};border-radius:var(--x-r-card);background:var(--x-card);box-shadow:var(--x-card-shadow);backdrop-filter:var(--x-glass-blur);-webkit-backdrop-filter:var(--x-glass-blur)}
${UT}>.ws-center{--att-accent:var(--x-ink);gap:20px;padding:20px 24px;background:var(--x-hero)}${UT} .left-panel :is(.snake-game-container,.ws-card){padding:16px}${UT} .xpr{padding:16px 20px}
${UT}>.ws-center>.ws-card{padding:0;${FLAT0}}${UT}>.ws-center>.ws-day{padding-top:20px;border-top:${LINE}}
${UT} .ws-head{height:auto;padding:0;gap:12px;container-type:inline-size}
${UT} .ws-head .emoji-display{width:44px;height:44px;font-size:40px;border:0;background:none;filter:none}
${UT} .ws-head .summary-title{color:var(--att-text);-webkit-text-fill-color:var(--att-text)!important;font:600 20px/26px var(--x-font-display);letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}${UT} .ws-sub{font-size:13px}
${UT} .ws-head :is(.settings-button,.developer-info,.pip-button){height:36px;border:${LINE};border-radius:var(--x-r-btn);background:none;color:var(--att-text)}${UT} .ws-head :is(.settings-button,.developer-info){width:36px;color:var(--att-muted)}
${UT} .ws-head .pip-button{padding:0 12px 0 10px;font-weight:500}${UT} .ws-head :is(.settings-button,.developer-info,.pip-button):hover{background:var(--x-tile-2);color:var(--att-text)}
@container (max-width:460px){${UT} .ws-head .pip-text{display:none}${UT} .ws-head .pip-button{width:36px;padding:0;justify-content:center}}
@container (max-width:380px){${UT} .ws-head .emoji-display{display:none}${UT} .ws-head .summary-title{font-size:17px}}
${UT} .ws-k{font-size:13px;line-height:18px;font-weight:500;letter-spacing:0;text-transform:none;color:var(--att-muted)}
${UT} .ws-big{font-size:64px;font-weight:600;letter-spacing:-.035em}${UT}.game-mode-off .ws-big{font-size:56px}
${UT} .ws-at{font-size:13px}${UT} .ws-at b{font-size:20px;line-height:26px;font-weight:600;color:var(--att-text)}
${UT} .ws-slot.is-now{border-color:transparent;background:var(--x-tile-2)}
${UT} .ws-time .progress-bar{height:6px;border-radius:3px}${UT} .ws-time .progress-fill{border-radius:3px}
${UT} .ws-day-head{font-weight:600}${UT} .ws-pill{height:auto;padding:0;border:0;background:none;font-size:13px;font-weight:500}
${UT} .ws-tl-bar{border:0;border-radius:var(--x-r-btn-inner)}${UT} .ws-tl-shift{border:0;background:var(--x-tile-2)}${UT} .ws-tl-work{top:0;bottom:0;border-radius:0;background-image:none;animation:none}${UT} .ws-tl-now{top:0;bottom:0}${UT} .ws-tl-ticks span{font-size:11px}
${UT} .ws-day .modern-table{border:0;border-radius:0;overflow:visible}${UT} .ws-day .modern-table :is(tr,td){border-bottom:0}${UT} .ws-day .modern-table :is(thead,tr,th){background:none!important}
${UT} .ws-day .modern-table th{height:32px;font-size:12px;font-weight:500;letter-spacing:0;text-transform:none}${UT} .ws-day .modern-table td{height:44px;font-weight:500}${UT} .ws-day .modern-table :is(th,td):first-child{width:28px;padding-left:0}
${UT} .ws-total-row td{background:none;font-weight:600}${UT} td.gap-warning{padding:0 14px!important;border-radius:0;background:none!important;color:var(--att-tense)!important;text-align:left;animation:none}${UT} .ws-hint{min-height:0;padding:12px 0 0;border:0;border-top:${LINE};border-radius:0;justify-content:flex-start;text-align:left}
${UT} .ws-totals{gap:0;border-top:${LINE}}${UT} .ws-tot{height:auto;padding:14px 16px 0 0;font-size:12px;${FLAT0}}${UT} .ws-tot+.ws-tot{padding-left:16px;border-left:${LINE}}${UT} .ws-tot b{font-weight:600}${UT} .ws-tot.is-target b{color:var(--att-text)}
${UT} .ws-rw-streak{font-weight:600}${UT} .ws-rw-xp b{height:auto;padding:0;background:none;color:var(--att-text);font-weight:600}${UT} :is(.ws-rw-xp i,.xpr-fill,.xp-task-bar i){background:var(--x-ink)}
${UT} .game-switcher{padding:0;background:none}${UT} .game-switch-btn{border-radius:var(--x-r-btn)}${UT} .game-switch-btn.active{border-color:transparent;background:var(--x-tile-2)}
${UT} :is(.snake-game-title,.ws-board-head){font-weight:600}${UT} :is(.snake-mode-chip,.game-score-btn){border-radius:var(--x-r-chip);font-weight:500}
${UT} :is(.snake-btn,.desk-primary,.desk-ghost,.lb-register-btn,.ws-join-in){border-radius:var(--x-r-btn)}${UT} .snake-btn{height:40px;background:none}${UT} .snake-btn:hover{transform:none;border-color:var(--x-line-2);background:var(--x-tile)}
${UT} .snake-btn.is-primary{border-color:transparent;background:var(--att-accent)}${UT} :is(.snake-canvas,#breakout-canvas,#tetris-canvas,#ludo-canvas){border-radius:var(--x-r-btn);box-shadow:none}
${UT} .ws-row.is-me,${UT} button.ws-row.is-me{border-color:transparent;border-radius:var(--x-r-btn);background:linear-gradient(var(--x-tile-2),var(--x-tile-2)),var(--x-pop)}${UT} .ws-row em{background:var(--x-tile-2);font-weight:600}${UT} .ws-board-sync{border-radius:var(--x-r-chip)}
${UT} .xpr-title{color:var(--att-muted)}${UT} .xpr-level{height:auto;padding:0;background:none;color:var(--att-text)}${UT} .xpr-bar{height:6px}
${UT} :is(.xpr-row,.xpr-stat,.xp-achievements){${FLAT0}}${UT} .xpr{gap:0}${UT} .xpr-progress{padding:12px 0 14px}${UT} :is(.xpr-row,.xp-achievements){border-top:${LINE}}${UT} .xpr-row{height:44px;justify-content:flex-start;padding:0}
${UT} .xpr-stats{gap:0;border-top:${LINE}}${UT} .xpr-stat{height:68px;align-items:flex-start}${UT} .xpr-stat+.xpr-stat{padding-left:16px;border-left:${LINE}}${UT} .xpr-stat-v{font-weight:600;color:var(--att-text)}${UT} .xp-achievements{padding:14px 0 0}
${UT} .xp-achievements-view-all{border:${LINE};border-radius:var(--x-r-btn);background:none;color:var(--att-text);box-shadow:none}${UT} .xp-achievements-view-all:hover{background:var(--x-tile)}
${UT} .desk-qbg{background:none}${UT} .desk-q blockquote{font-style:normal;font-weight:500;font-size:20px;line-height:28px;letter-spacing:-.01em}${UT} .desk.has-img .desk-q blockquote{font-size:15px;line-height:22px}${UT} .desk-q svg{display:none}${UT} .desk-q{left:20px;right:20px}
${UT} .desk-menu,${UT} .att-about{border-radius:var(--x-r-card-sm);box-shadow:var(--x-pop-shadow)}${UT} .desk-ml{font-size:12px;font-weight:500;letter-spacing:0;text-transform:none}${UT} :is(.att-about-app,.att-about-x,.att-about-tile,.att-about-ver,.att-about-chips span){border:0;border-radius:var(--x-r-chip)}
${UT} :is(.emoji-display,.progress-bar,.modern-table tr,.settings-button,.developer-info,.pip-button,.game-switch-btn):hover{transform:none!important}
${UT} :is(.att-about-chips,.att-about-foot) svg{display:none}
${U} :is(.achievements-modal,.xp-tasks,.pcard){border-radius:var(--x-r-card)}${U} :is(.pc-btn,.pc-link input,.cht-ib,.cht-find,.cht-row,.cht-empty button){border-radius:var(--x-r-btn)}${U} :is(.achievements-modal-close,.ach-tab){border-radius:var(--x-r-btn)}${U} .ach-card{border-color:transparent;border-radius:var(--x-r-card-sm)}${U} .ach-card-tier{font-size:11px;font-weight:500;letter-spacing:0;text-transform:none}
/* Settings: a plain sheet, its rows on hairlines. */
${U} .settings-modal-overlay{background:rgba(0,0,0,.45);backdrop-filter:none;-webkit-backdrop-filter:none}
${US}.settings-modal{--att-accent:var(--x-fill);--att-on-accent:var(--x-on-fill);border:${LINE};border-radius:var(--x-r-card);background:var(--x-pop);box-shadow:var(--x-pop-shadow);backdrop-filter:none;-webkit-backdrop-filter:none;color:${OS};font-family:var(--x-font-body)}
${US} .settings-title{margin-bottom:16px;background:none;color:${OS};-webkit-text-fill-color:${OS};font:600 0/28px var(--x-font-display)}${US} .settings-title svg{display:none}${US} .settings-title::before{content:"Settings";font-size:20px;letter-spacing:-.01em}
${US} .settings-tabs{gap:4px;margin:0 0 12px}${US} .settings-tab{border:0;border-radius:var(--x-r-btn);background:none;color:${OSV};font-size:13px;font-weight:500}${US} .settings-tab:hover{background:var(--x-tile);color:${OS}}${US} .settings-tab.is-active{${TILE2}}
${US} .settings-subhead{margin:20px 0 4px;color:${OSV};font-size:13px;font-weight:500;letter-spacing:0;text-transform:none}${US} .settings-group>.settings-subhead:first-child{margin-top:8px}
${US} .settings-option{gap:16px;margin:0;padding:12px 0;${FLAT0};border-bottom:${LINE}}${US} .settings-option:hover{transform:none;background:none}${US} .settings-option-label{color:${OS}}${US} .settings-option>:is(.toggle-switch,select){flex:none}${US} .settings-option svg{color:${OSV}}${US} svg:is([data-icon=image],[data-icon=wave]){filter:grayscale(1)}
${US} .settings-group :is(span,small,label):not([style*=color],.settings-option-label){color:${OSV}}${US} .settings-option [class*=plus]{${TILE2}}
${US} .toggle-switch{width:40px;height:24px;border-radius:12px;background:var(--x-track);box-shadow:none}${US} .toggle-switch::after{top:3px;left:3px;width:18px;height:18px;background:#FFFFFF;box-shadow:none;transition:transform .16s}${US} .toggle-switch.active{background:var(--x-ink)}${US} .toggle-switch.active::after{transform:translateX(16px);background:var(--x-pop)}
${US} :is(.settings-select,.cyber-bg-btn){border:${LINE};border-radius:var(--x-r-btn);background-color:var(--x-tile);color:${OS}}${US} .settings-select option{background:var(--x-pop);color:${OS}}${US} input[type=range]{accent-color:var(--x-ink)}
${US} .close-modal-button{height:40px;padding:0;border:0;border-radius:var(--x-r-btn);background:var(--x-fill);color:var(--x-on-fill);box-shadow:none;transform:none}${US} .close-modal-button svg{display:none}
html.atc-biz .ws-time .ws-big,html.atc-biz .atc-pop:not(.st-over) .atc-big,html.atc-biz .atc-time:not(.st-over) .atc-big{color:var(--x-ink)}
${US} .settings-option-label [style*="0.62rem"]{padding:1px 6px!important;border-radius:var(--x-r-btn-inner)!important;background:var(--x-tile-2)!important;color:${OS}!important;font-weight:500!important;letter-spacing:0!important}`;
// CYBERPUNK on the web theme's pages. Effects (cyFx, data-cy-fx): Calm glitches once on load and on hover and boots the cards in; Full adds
// the crawling hazard band, the scan line, the drifting grid and the title bursts; Performance has none of it. Endless ones follow --x-anim
// and the widget's calm-while-playing. Full moves even under reduced motion (picking it is asking for it); Calm obeys it. Transform, opacity or a band's background-position only.
const CYD = "'Oxanium','Chakra Petch',sans-serif", CYL = "'Rajdhani','Chakra Petch',sans-serif";
const C = 'html[data-att-skin][data-x-fam=cyber]', CFX = v => `${C}[data-cy-fx=${v}]`, HZ = '16.97px', CS2 = a => `color-mix(in srgb,${MSC('primary')} ${a}%,transparent)`, CA = CS2, FR = a => `color-mix(in srgb,var(--rt-border-color) ${a}%,transparent)`;
const CY_TITLES = s => `${s} #global-portal #attendence-record-tab .attendence-inner>div:first-child>h5,${s} app-personal-info-widget figcaption h5 b`;
const CY_CARDS = s => `${s} #global-portal :is(.box-widget:not(.box-widget .box-widget),.atc-bg,.main-attendance-table,.gp-footer .footer-col)`;
const GLITCH = (x, s) => `transform:${x};text-shadow:${s ? `2px 0 ${CS2(80)},-2px 0 ${FR(90)}` : 'none'}`;
const CY_CSS = () => `
/* Every surface that cut its corners with a clip takes the palette's corner shape instead. */
${BEV ? cutSel().map(s => `html[data-x-fam=cyber] ${s}{corner-shape:var(--x-cs)}`).join('') : ''}
html[data-x-fam=cyber] .atc-chip-b{border-radius:0 0 0 8px;corner-shape:var(--x-cs)}html[data-x-fam=cyber] .atc-chip-t{border-radius:0 8px 0 0;corner-shape:var(--x-cs)}
html[data-x-fam=cyber] :is(.atc-k,.atc-btn,.atc-chip-b,.atc-srch){font-family:${CYL};font-weight:700}html[data-x-fam=cyber] .atc-k{font-size:13px;letter-spacing:.08em}@container (max-width:379px){html[data-x-fam=cyber] .atc-time .atc-k{letter-spacing:0}}@container (max-width:299px){html[data-x-fam=cyber] .atc-time .atc-k{font-size:12px;letter-spacing:0}}@container (max-width:259px){html[data-x-fam=cyber] .atc-time .atc-k{font-size:11px}}html[data-x-fam=cyber] :is(.atc-chip-b,.atc-srch,.atc-btn){font-size:15px}
html[data-x-fam=cyber] :is(.atc-pop,.atc-time) :is(.atc-k,.atc-big){color:var(--x-cd)}html[data-x-fam=cyber] :is(.atc-pop,.atc-time) .atc-big{text-shadow:0 0 calc(26px*var(--rt-glow-k,.6)) color-mix(in srgb,var(--x-cd) calc(80%*var(--rt-glow-k,.6)),transparent)}
html[data-x-fam=cyber]:root{--x-r-btn-c:0px 8px 0px 8px}html[data-x-fam=cyber] :is(.atc-srch,.atc-chip>button,.atc-btn.is-tonal){box-shadow:none}
/* pop-ups: one dark plate; the kind shows on its edge */
html.atc-cy .xp-milestone-notification{padding:12px 18px;background:linear-gradient(180deg,${FR(12)},transparent),${MSC('surface-container')};border:1px solid ${FR(60)};border-left:4px solid var(--x-cd);${BEV ? 'border-radius:0 12px 0 0;corner-shape:bevel' : 'border-radius:0'};box-shadow:0 8px 24px rgba(0,0,0,.5);backdrop-filter:none;-webkit-backdrop-filter:none;color:var(--rt-text);font:700 16px/20px ${CYL};text-shadow:none}
html.atc-cy .ach-toast{border-radius:0 12px 0 12px;corner-shape:bevel;box-shadow:0 8px 24px rgba(0,0,0,.5)}
${C} app-personal-info-widget figcaption h5 b{display:inline-block}
${C} .emp-list-table .table-theme th{font-family:${CYL};font-size:14px;letter-spacing:.08em}
${CFX('full')} body::after{content:"";position:fixed;left:0;right:0;top:-40px;bottom:0;z-index:-1;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(0,0,0,.2) 0 1px,transparent 1px 3px),repeating-linear-gradient(0deg,${FR(7)} 0 1px,transparent 1px 40px),repeating-linear-gradient(90deg,${FR(7)} 0 1px,transparent 1px 40px);-webkit-mask:linear-gradient(180deg,#000,transparent 80%);mask:linear-gradient(180deg,#000,transparent 80%)}
@keyframes atcCyCrawl{to{background-position-x:${HZ}}}
@keyframes atcCyGrid{to{transform:translateY(40px)}}
@keyframes atcCySweep{0%{transform:translateY(-100%);opacity:0}5%,34%{opacity:1}40%,100%{transform:translateY(0);opacity:0}}
@keyframes atcCyGlitch{0%,88%,97%,100%{${GLITCH('none')}}89%{${GLITCH('translate(-2px,1px) skewX(-1.4deg)', 1)}}91%{${GLITCH('translate(2px,-1px) skewX(1.2deg)', 1)}}93%{${GLITCH('translate(-1px,0)', 1)}}95%{${GLITCH('translate(1px,1px) skewX(.8deg)')}}}
${['atcCyHit', 'atcCyHov'].map(n => `@keyframes ${n}{0%,100%{${GLITCH('none')}}20%{${GLITCH('translate(-3px,1px) skewX(-3deg)', 1)}}45%{${GLITCH('translate(3px,-1px) skewX(2deg)', 1)}}70%{${GLITCH('translate(-1px,0)', 1)}}}`).join('')}
@keyframes atcCyBoot{0%{opacity:0;transform:translateY(6px)}40%{opacity:1}100%{opacity:1;transform:none}}
${CFX('full')} body::after{animation:atcCyGrid 8s linear infinite;animation-play-state:var(--x-anim);will-change:transform}
${CFX('full')} :is(.atc-c-profile,.atc-bg.is-hero)::before,html[data-x-fam=cyber][data-cy-fx=full] .atc-pop::before{background-size:${HZ} 100%;animation:atcCyCrawl 1.6s linear infinite;animation-play-state:var(--x-anim)}
${CFX('full')} :is(.atc-c-profile,.atc-bg.is-hero)::after{content:"";position:absolute;left:0;right:0;top:0;height:100%;z-index:1;pointer-events:none;opacity:0;transform:translateY(-100%);
 background:linear-gradient(180deg,transparent calc(100% - 44px),${CS2(14)} calc(100% - 2px),${CS2(60)});animation:atcCySweep 6s ease-in-out 1.2s infinite;animation-play-state:var(--x-anim)}
${CY_TITLES(CFX('full'))}{animation:atcCyGlitch 7s steps(1,end) infinite;animation-play-state:var(--x-anim)}
@media (prefers-reduced-motion:no-preference){${CY_TITLES(CFX('calm'))}{animation:atcCyHit .45s steps(1,end) .5s}${CFX('calm')} #global-portal #attendence-record-tab .attendence-inner>div:first-child>h5:hover,${CFX('calm')} app-personal-info-widget figcaption h5 b:hover{animation:atcCyHov .35s steps(1,end)}
${CY_CARDS(CFX('calm'))}{animation:atcCyBoot .4s cubic-bezier(.2,.7,.2,1) backwards}}
${CY_CARDS(CFX('full'))}{animation:atcCyBoot .4s cubic-bezier(.2,.7,.2,1) backwards}
${C} #global-portal .row>:nth-child(2) :is(.box-widget,.atc-bg){animation-delay:60ms}${C} #global-portal .row>:nth-child(3) :is(.box-widget,.atc-bg){animation-delay:120ms}${C} #global-portal .row>:nth-child(n+4) :is(.box-widget,.atc-bg){animation-delay:180ms}`;
// The selectors whose rule cuts or rounds a card, a button or a chip with the shared tokens, read from the skin itself.
let cutS = null;
const splitSel = t => { const o = ['']; let d = 0; for (const ch of t) { if (ch === '(') d++; else if (ch === ')') d--; if (ch === ',' && !d) o.push(''); else o[o.length - 1] += ch; } return o; };
const cutSel = () => cutS || (cutS = [...new Set([...(BASE_CSS + SKIN_CSS).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^{}]*var\(--x-(?:card-clip|btn-clip|r-(?:card|card-sm|btn|hero|chip))\)/g)].flatMap(m => splitSel(m[1])).map(x => x.trim().replace(/^html\[data-att-skin\]\s*/, '')).filter(x => x && !/^(html|@|:root)/.test(x)))]);
// CYBERPUNK WIDGET: today's cards on the palette. Frames are thin and dim; the countdown is the one lit block; cyan is what is running or chosen.
const Y = 'html.atc-cy #total-time-summary.retro-theme', YT = a => `color-mix(in srgb,var(--rt-text) ${a}%,transparent)`, YH = a => `color-mix(in srgb,var(--rt-cyber-hl) ${a}%,transparent)`, YA = a => `color-mix(in srgb,var(--rt-accent) ${a}%,transparent)`;
const YC = (...r) => BEV ? `border-radius:var(--cy-r${r[0]})!important;corner-shape:var(--x-cs);clip-path:none!important` : `border-radius:2px!important;clip-path:var(--cy-c${r[0]})!important`;
const GLOW = (px, col, a) => `0 0 calc(${px}px*var(--rt-glow-k)) color-mix(in srgb,${col} calc(${a}%*var(--rt-glow-k)),transparent)`;
const CYW_CSS = () => { const [cs, cut] = cyCut(P()), sz = [6, 8, 12, 16, 24]; return `
html.atc-cy{${sz.map(n => `--cy-r${n}:${cut(n)};--cy-c${n}:${cs === 'round' ? 'none' : `polygon(0 0,calc(100% - ${n}px) 0,100% ${n}px,100% 100%,${n}px 100%,0 calc(100% - ${n}px))`}`).join(';')}}
${Y}{--att-panel:var(--rt-bg-2);--att-card:var(--rt-bg-2);--att-border:${FR(42)};--att-shadow:none;--att-text:var(--rt-text);--att-muted:var(--md-sys-color-on-surface-variant);--att-accent:var(--md-sys-color-primary);--att-on-accent:var(--md-sys-color-on-primary);--att-ink:var(--md-sys-color-primary);
 --att-track:${FR(22)};--att-inner:${FR(8)};--att-inner-b:${FR(28)};--att-display:${CYD};--att-ok:var(--x-ok);--att-danger:var(--x-danger);--att-low:var(--x-low);--att-tense:var(--x-tense);--att-void:var(--x-void);--att-up:var(--x-ok);--att-run:var(--x-tense);--att-home:var(--x-home)}
${Y}:is(*,:hover){background:linear-gradient(180deg,${FR(7)},transparent 160px),var(--rt-bg-1)!important;border:1px solid ${FR(75)}!important;${YC(24)};box-shadow:${GLOW(30, 'var(--rt-glow-color)', 70)}!important}
${Y} :is(.ws-head,.ws-card,.xpr,.desk,.ws-rewards,.snake-game-header) :is(*,::before,::after){text-shadow:none!important}
${Y} :is(.ws-card,.xpr,.snake-game-container,.desk-body){position:relative;background:linear-gradient(180deg,${FR(9)},transparent 90px),var(--rt-bg-2)!important;border:1px solid ${FR(42)}!important;${YC(16)};box-shadow:none!important;backdrop-filter:none;-webkit-backdrop-filter:none;color:var(--rt-text);font-family:${CYL}}
${Y} .desk-body{position:absolute}
${Y} :is(.ws-card,.xpr)::before{content:"";position:absolute;left:-1px;top:20px;width:3px;height:28px;background:var(--rt-border-color)}
${Y} :is(.ws-card,.ws-rewards,.xpr,.desk,.ws-head) :is(button,input,textarea,span,b,em,i,small,p,label,figcaption,blockquote,a){font-family:inherit}
${Y}.game-mode-off>.ws-center{padding:18px;border:0;border-radius:0;background:none;box-shadow:none;backdrop-filter:none}${Y}.game-mode-off .ws-card{padding:16px 18px}
/* header: the title gives way to the buttons, never runs under them */
${Y} .ws-head{container-type:inline-size;gap:14px;padding:0;font-family:${CYL}}${Y} .rt-subcode,${Y} .rt-live{display:none}
${Y} .ws-head .emoji-display{width:56px;height:56px;font-size:38px;background:${YH(10)};border:1px solid ${YH(60)};${YC(12)};filter:none!important}
${Y} .ws-head .summary-title{display:block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:700 24px/30px ${CYD}!important;letter-spacing:.03em!important;text-transform:none!important;color:var(--rt-text)!important}
${Y} .ws-sub{font:600 15px/20px ${CYL};color:var(--att-muted)}
${Y} .ws-head :is(.settings-button,.developer-info){width:40px;height:40px;background:${FR(10)}!important;border:1px solid ${FR(50)}!important;${YC(8)};color:var(--rt-text)!important}${Y} .ws-head :is(.settings-button,.developer-info):hover{background:${FR(26)}!important;color:var(--rt-text)!important}
${Y} .ws-head .pip-button{height:40px;padding:0 16px 0 12px;background:var(--att-accent)!important;border:0!important;${YC(8)};color:var(--att-on-accent)!important;font:700 16px/20px ${CYL}!important;letter-spacing:.02em!important;text-transform:none!important}
${Y} .ws-head .pip-button:hover{background:color-mix(in srgb,var(--att-accent) 82%,#FFFFFF)!important;color:var(--att-on-accent)!important}
@container (max-width:520px){${Y} .ws-head .pip-text{display:none}${Y} .ws-head .pip-button{width:40px;padding:0;justify-content:center}${Y} .ws-head .summary-title{font-size:21px!important;line-height:26px!important}}
@container (max-width:440px){${Y} .ws-head .emoji-display{width:48px;height:48px;font-size:32px}${Y} .ws-head .summary-title{font-size:19px!important;line-height:21px!important;white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}}
/* the countdown: the one lit block. Its barcode is today's punches (cyBar). */
${Y} .ws-time{container-type:inline-size;padding:18px 20px;background:linear-gradient(100deg,${YA(17)},${YA(3)} 75%),var(--rt-bg-2)!important;border:1px solid var(--x-cd)!important;${YC(24)};box-shadow:${GLOW(28, 'var(--x-cd)', 70)}!important;--ws-tone:var(--x-cd)!important;--ws-fill:var(--att-accent)!important}
${Y} .ws-time::before{background:var(--x-cd)}${Y} .ws-time::after{content:"";position:absolute;right:34px;top:10px;width:96px;height:10px;background:var(--cy-bar,none) right/auto 100% no-repeat;opacity:.8;pointer-events:none}
${Y} .ws-time-top{align-items:flex-end;padding-top:4px}${Y} .ws-k{font:700 15px/20px ${CYL};letter-spacing:.08em;text-transform:none;color:var(--x-cd)}
${Y} .ws-big{font:700 clamp(38px,15cqi,68px)/1.02 ${CYD}!important;letter-spacing:-.01em;white-space:nowrap;color:var(--x-cd)!important;text-shadow:${GLOW(30, 'var(--x-cd)', 90)}!important}
${Y} .ws-at{font:600 15px/20px ${CYL};color:var(--att-muted);white-space:nowrap}${Y} .ws-at b{font:700 clamp(17px,5.4cqi,24px)/1.2 ${CYD};color:var(--rt-text)}
${Y} .ws-slot.is-now{background:${YH(14)};border:1px solid var(--att-accent);border-radius:8px;corner-shape:bevel}
${Y} .rt-hud-rail{gap:10px;margin:0 0 8px}${Y} .rt-code{font:600 13px/16px ${CYL};letter-spacing:.04em;color:var(--att-muted)}${Y} .rt-code.is-block{padding:2px 10px 2px 8px;background:var(--x-cd);color:var(--rt-bg-1);font-weight:700}
html.atc-cy:not([data-cy-fx=full]) #total-time-summary.retro-theme .rt-hud-rail>:nth-child(n+5){display:none}
${Y} .rt-ruler{font:600 12px/14px ${CYL};color:var(--att-muted)}${Y} .ws-time .progress-bar{height:10px;border-color:${FR(45)}!important}${Y} .ws-time .progress-bar::after{background:#FFFFFF}
/* today: status, timeline, punch log, totals */
${Y} .ws-day-head{font:700 19px/24px ${CYD};letter-spacing:.02em}${Y} .ws-sessions{font:600 15px/20px ${CYL};color:var(--att-accent)}
${Y} .ws-pill{background:${YH(12)};border:1px solid ${YH(55)};${YC(8)};color:var(--att-accent);font:700 15px/20px ${CYL};white-space:nowrap;flex:none}
${Y} .ws-tl-bar{border-radius:0;background:${FR(8)};border:1px solid ${FR(42)}}${Y} .ws-tl-shift{background:${YA(8)};border-color:${YA(75)}}${Y} .ws-tl-work{border-radius:0;background-color:var(--att-accent);background-image:none;box-shadow:${GLOW(14, 'var(--att-accent)', 80)}}
html.atc-cy[data-cy-fx=full] #total-time-summary.retro-theme .ws-tl-work{background-image:repeating-linear-gradient(135deg,rgba(0,0,0,.28) 0 4px,transparent 4px 8px)}
${Y} .ws-tl-now{background:#FFFFFF}${Y} .ws-tl-ticks span{font:600 12px/14px ${CYL};color:var(--att-muted)}
${Y} .ws-day .modern-table{margin:0;table-layout:fixed;background:none!important;clip-path:none!important;filter:none!important;border-collapse:separate;border-spacing:0 4px;overflow:visible}
${Y} .modern-table caption.rt-sec{background:none;border:0;color:var(--rt-text)}${Y} .rt-sec-row{padding:0 0 4px}${Y} .rt-sec-glyph{height:12px;background:var(--rt-border-color);box-shadow:none}${Y} .rt-sec-fill{height:1px;background:${FR(30)};animation:none}
${Y} .rt-sec-name{font:700 16px/20px ${CYD};letter-spacing:.02em;text-transform:none}${Y} .rt-sec-meta{font:600 13px/16px ${CYL};letter-spacing:.02em;text-transform:none;color:var(--att-muted)}${Y}.game-mode-off .modern-table caption.rt-sec,${Y} .modern-table tr:has(>.rt-tbl-foot){display:none}
${Y} .modern-table :is(thead,tr,th){background:none!important;border:0!important}
${Y} .modern-table th{padding:2px 6px 2px 12px!important;text-align:left;font:600 14px/18px ${CYL}!important;letter-spacing:.02em!important;text-transform:none!important;color:var(--att-muted)!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}${Y} .modern-table th:first-child{width:34px}
${Y} .modern-table tbody td{height:40px;padding:0 6px 0 12px!important;text-align:left;font:600 16px/20px ${CYD}!important;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--rt-text)!important;background:${FR(8)}!important;border:0!important}
${Y} .modern-table tbody td:first-child{border-left:2px solid ${FR(65)}!important;color:var(--att-muted)!important}${Y} .modern-table tbody td:nth-child(4){color:var(--att-accent)!important}${Y} .modern-table tbody td:nth-child(5){color:var(--att-muted)!important}
${Y} .modern-table tbody tr.rt-active td{background:${YH(14)}!important;color:var(--rt-text)!important}${Y} .modern-table tbody tr.rt-active td:first-child{border-left:3px solid var(--att-accent)!important}${Y} .modern-table tbody tr.rt-active td:nth-child(4){color:var(--att-accent)!important}
${Y} .modern-table tbody tr:hover td{background:${FR(16)}!important}${Y} .modern-table td.gap-warning{background:var(--x-tense-container)!important;color:var(--x-on-tense-container)!important;white-space:normal}
${Y} .ws-out-live b{font:700 15px/20px ${CYL};color:var(--att-accent)}${Y} .ws-out-live b::before{border-radius:0;background:var(--att-accent)}
${Y} .ws-total-row td{height:30px;padding:0 6px 0 12px!important;border:0!important;font:600 15px/20px ${CYD}!important;font-variant-numeric:tabular-nums;color:var(--att-muted)!important;white-space:nowrap}
${Y} :is(.ws-hint,.ws-tot,.xpr-row,.xpr-stat,.xp-achievements){background:${FR(8)};border:1px solid ${FR(26)};border-radius:0;box-shadow:none}${Y} .ws-hint{font:600 15px/20px ${CYL};color:var(--att-muted)}
${Y} .ws-totals{container-type:inline-size;gap:8px}${Y} .ws-tot{min-width:0;padding:0 0 0 14px;overflow:hidden;font:600 14px/18px ${CYL};white-space:nowrap}${Y} .ws-tot b{font:700 clamp(13px,4.6cqi,20px)/24px ${CYD};color:var(--rt-text);overflow:hidden;text-overflow:ellipsis}${Y} .ws-tot:first-child b{color:var(--att-accent)}
${Y} .ws-rewards{height:auto;padding:12px 14px;flex-wrap:wrap;justify-content:space-between;gap:10px 14px;background:${FR(8)};border:1px solid ${FR(26)};font:600 15px/20px ${CYL};color:var(--att-muted)}${Y} .ws-rw-streak{font:700 16px/20px ${CYL}}
${Y} .ws-rw-xp{order:3;flex:1 0 100%}${Y} .ws-rw-xp b,${Y} .xpr-level{height:28px;padding:0 12px;background:var(--x-cd);color:var(--rt-bg-1);${YC(8)};font:700 15px/20px ${CYL}}${Y} .ws-rw-xp>span{min-width:60px}${Y} .ws-rw-xp em{font:600 15px/20px ${CYL}}
${Y} :is(.ws-rw-xp>span,.xpr-bar){border-radius:0;background:${YA(20)}}${Y} :is(.ws-rw-xp i,.xpr-fill){border-radius:0;background:var(--x-cd);box-shadow:none}
${Y} .rt-ticker-run{font:600 13px/16px ${CYL};letter-spacing:.04em;color:var(--att-muted)}
/* rewards, leaderboard, desk */
html.atc-cy :is(.pcard,.cht,.cht-row,.cht-ib,.cht-find,.cht-m p,.cht-form textarea,.cht-send,.cht-quick button,.cht-empty button,.pc-btn,.pc-link input){border-radius:0}html.atc-cy .ach-ui{--ach-font:${CYL};--ach-display:${CYD};--ach-muted:var(--md-sys-color-on-surface-variant);--ach-accent:var(--md-sys-color-primary);--ach-on-accent:var(--md-sys-color-on-primary);--ach-ink:var(--md-sys-color-primary);--ach-bar:var(--x-cd);--ach-ok:var(--x-ok);--ach-focus:var(--md-sys-color-primary)}
${Y} .xpr-title>span,${Y} .ws-board-head>span:first-child,${Y} .snake-game-title{font:700 17px/22px ${CYD}!important;letter-spacing:.02em!important;text-transform:none!important}${Y} .snake-game-title{min-width:0;border:0!important;padding:0!important;font-size:15px!important;letter-spacing:0!important}
${Y} .xpr-title,${Y} .ws-board-head>span:first-child>svg,${Y} .snake-game-title>svg{color:var(--att-accent)}${Y} .xpr-title>span{color:var(--rt-text)}
${Y} :is(.xpr-info,.xpr-row,.xpr-streak-n,.xpr-muted,.xp-achievements,.ws-join,.ws-board-empty){font-size:14px;font-weight:600}${Y} .xpr-stat-l{font:600 14px/18px ${CYL}}${Y} .xpr-stat-v{font:700 22px/26px ${CYD};color:var(--rt-text)}
${Y} :is(.xp-achievements-view-all,.desk-primary,.lb-register-btn){background:var(--att-accent);border:0;${YC(8)};color:var(--att-on-accent);font:700 15px/20px ${CYL};box-shadow:none}${Y} .desk-ghost{background:${FR(12)};border:1px solid ${FR(45)};${YC(8)};color:var(--rt-text);font:700 15px/20px ${CYL}}
${Y} :is(.ws-join-in,.desk-edit textarea,.desk-edit input){border-radius:0;background:${FR(8)};border:1px solid ${FR(42)};color:var(--rt-text);font:600 15px/20px ${CYL}}${Y} .ws-join-in:focus{outline:1px solid var(--att-accent);outline-offset:0;border-color:var(--att-accent)}${Y} .ws-board-sync{border-radius:0}
${Y} .desk-qbg{display:none}${Y} .desk-q blockquote{font:600 21px/28px ${CYD};font-style:normal}${Y} .desk.has-img .desk-q blockquote{font-size:16px;line-height:22px}${Y} .desk-q figcaption{font:600 14px/18px ${CYL}}${Y} .desk-q svg{color:var(--att-accent)}
${Y} :is(.desk-menu,.desk-toast,.desk-empty){border-radius:0}${Y} .desk-kebab{border-radius:0;backdrop-filter:none;background:var(--rt-bg-1);border-color:${FR(50)}}${Y} .desk-mi{font:600 15px/20px ${CYL}}
/* game tabs and buttons; the games draw themselves */
${Y} .game-switch-btn,${Y} .snake-btn{background:${FR(12)}!important;border:1px solid ${FR(45)}!important;${YC(8)};color:var(--rt-text)!important}${Y} .snake-btn{font:700 15px/20px ${CYL}!important;letter-spacing:.02em!important;text-shadow:none!important}
${Y} :is(.game-switch-btn,.snake-btn):hover{background:${FR(26)}!important;color:var(--rt-text)!important}${Y} .game-switch-btn.active,${Y} .snake-btn.is-primary{background:var(--att-accent)!important;border-color:var(--att-accent)!important;color:var(--att-on-accent)!important}
${Y} .snake-btn.is-primary:hover{background:color-mix(in srgb,var(--att-accent) 82%,#FFFFFF)!important;color:var(--att-on-accent)!important}${Y} .game-switch-btn svg:not(.game-crown){width:22px;height:22px}${Y} .game-switcher{padding-top:0}
${Y} :is(.snake-mode-chip,.game-score-btn,.snake-score){border-radius:0;font:600 14px/18px ${CYL}!important}${Y} .snake-canvas{border:1px solid ${FR(42)}!important}
${Y} :is(.pip-ph-back){background:var(--att-accent);box-shadow:none;color:var(--att-on-accent);${YC(8)};font:700 15px/20px ${CYL}}
/* Performance: no shadow, blur or filter on the panel's own cards */
html.atc-cy[data-cy-fx=perf] #total-time-summary.retro-theme:is(*,:hover),html.atc-cy[data-cy-fx=perf] #total-time-summary.retro-theme :is(.ws-card,.ws-tl-work,.progress-fill,.ws-big,.emoji-display,.rt-sec-glyph){box-shadow:none!important;text-shadow:none!important;filter:none!important}
@media (prefers-reduced-motion:no-preference){html.atc-cy[data-cy-fx=calm] #total-time-summary.retro-theme .summary-title{animation:atcCyHit .45s steps(1,end) .5s!important}html.atc-cy[data-cy-fx=calm] #total-time-summary.retro-theme :is(.summary-title,.ws-big):hover{animation:atcCyHov .35s steps(1,end)!important}
html.atc-cy[data-cy-fx=calm] #total-time-summary.retro-theme.cy-over .ws-big{animation:atcCyHit .45s steps(1,end) 3}}
html.atc-cy[data-cy-fx=full] #total-time-summary.retro-theme.cy-over .ws-big{animation:atcCyHit .45s steps(1,end) 3}`; };
// Today's punches as a barcode: each digit is a bar and a gap. Rewritten only when a punch is added.
let cyBarK = '';
function cyBar(on) {
    if (!on) { if (cyBarK) { cyBarK = ''; style('atc-cy-bar', null); } return; }
    const w = D.getElementById('total-time-summary'); if (!w) return; w.classList.toggle('cy-over', times().st === 'over');
    const k = [...w.querySelectorAll('.modern-table tbody tr>td:nth-child(2),.modern-table tbody tr>td:nth-child(3)')].map(t => t.textContent.replace(/\D/g, '')).join('').slice(0, 24); if (!k || k === cyBarK) return; cyBarK = k;
    let x = 0; const st = []; for (const d of k) { const b = 1 + d % 3, g = 1 + (d > 4); st.push(`currentColor ${x}px ${x + b}px`, `transparent ${x + b}px ${x + b + g}px`); x += b + g; }
    style('atc-cy-bar', `${Y} .ws-time{--cy-bar:linear-gradient(90deg,${st.join(',').replace(/currentColor/g, 'var(--x-cd)')},transparent ${x}px)}`);
}
// CYBERPUNK SETTINGS (after Cybersense): a cut dark frame, tabs under a thin line, rows not cards, cut fields and toggles, a bar-thumb slider,
// the palettes as cards drawn from their own colours, Effects as a button group.
const CSM = 'html[data-atc-theme=retro-futuristic] .settings-modal', CF = CYL, CHAM = n => `polygon(0 0,calc(100% - ${n}px) 0,100% ${n}px,100% 100%,${n}px 100%,0 calc(100% - ${n}px))`, CUT = n => BEV ? `border-radius:0 ${n}px 0 ${n}px;corner-shape:bevel` : `border-radius:0;clip-path:${CHAM(n)}`;
const CYS_CSS = `
html[data-atc-theme=retro-futuristic] .settings-modal-overlay{background:repeating-linear-gradient(0deg,rgba(0,0,0,.25) 0 1px,transparent 1px 3px),rgba(0,0,0,.6);backdrop-filter:none;-webkit-backdrop-filter:none}
${CSM}{min-width:420px;padding:0 0 4px;border:1px solid ${FR(70)};background:linear-gradient(180deg,${FR(10)},transparent 180px),${MSC('surface')};backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 24px 60px rgba(0,0,0,.6);color:var(--rt-text);font-family:${CF};${CUT(22)};transition:opacity .18s linear,transform .18s ease-out,visibility .18s}
${CSM}::before{content:"";position:absolute;left:-1px;top:44px;width:3px;height:56px;background:var(--rt-border-color)}
${CSM} .settings-title{display:flex;align-items:center;margin:0 0 4px;padding:13px 18px;border-bottom:1px solid ${W(.13)};background:none;-webkit-text-fill-color:currentColor;color:#FFFFFF;text-shadow:none;font-size:0;line-height:1.2}
${CSM} .settings-title::before{content:"Settings";font:700 20px/26px ${CYD};letter-spacing:.02em}
${CSM} .settings-tabs{gap:0;margin:0 18px 4px;border-bottom:1px solid ${W(.09)}}
${CSM} .settings-tab{margin-bottom:-1px;padding:9px 12px 8px;border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;color:${MSC('on-surface-variant')};font:700 15px/20px ${CF};letter-spacing:.02em}
${CSM} .settings-tab:hover{color:${W(.85)}}${CSM} .settings-tab.is-active{background:${CA(12)};color:${MSC('primary')};border-color:transparent;border-bottom-color:${MSC('primary')}}${CSM} .settings-tab:focus-visible{outline:1px solid ${MSC('primary')};outline-offset:-2px}
${CSM} .att-ico{filter:grayscale(1) brightness(1.8);opacity:.7}${CSM} :is(.settings-option-label,.settings-subhead,.close-modal-button)>.att-ico{display:none}
${CSM} .settings-subhead{display:flex;align-items:center;gap:9px;margin:0;padding:14px 18px 7px;color:var(--rt-text);font:700 15px/18px ${CYD};letter-spacing:.02em;text-transform:none}${CSM} .settings-subhead::after{content:"";flex:1;height:1px;background:${FR(55)}}
${CSM} .settings-option{gap:12px;margin:0;padding:9px 18px;border:0;border-top:1px solid ${W(.05)};border-radius:0;background:transparent;box-shadow:none;transition:background .15s}${CSM} .settings-option:hover{background:${W(.03)};transform:none}
${CSM} .settings-option-label{color:var(--rt-text);font:600 16px/20px ${CF};letter-spacing:.01em}
${CSM} .settings-option-label small{display:block;margin-top:2px;font:600 13px/16px ${CF}!important;color:${MSC('on-surface-variant')};opacity:1!important}
${CSM} .settings-select{min-width:96px;padding:6px 12px;border:1px solid ${FR(60)};${CUT(7)};background:${FR(10)};color:var(--rt-text);font:600 15px/20px ${CF};text-align:right;text-align-last:right;box-shadow:none}
${CSM} .settings-select:hover{background:${FR(18)};border-color:var(--rt-border-color)}${CSM} .settings-select:focus{border-color:${MSC('primary')};box-shadow:0 0 0 1px ${MSC('primary')}}${CSM} .settings-select option{background:${MSC('surface-container')};color:#FFFFFF}
${CSM} .toggle-switch{flex:none;width:36px;height:18px;border-radius:0;background:${W(.06)};box-shadow:inset 0 0 0 1px ${W(.2)}}${CSM} .toggle-switch.active{background:${CA(22)};box-shadow:inset 0 0 0 1px ${MSC('primary')}}
${CSM} .toggle-switch::after{top:3px;left:3px;width:12px;height:12px;border-radius:0;background:${W(.55)};box-shadow:none;transition:transform .15s linear}${CSM} .toggle-switch.active::after{transform:translateX(18px);background:${MSC('primary')};box-shadow:0 0 8px ${MSC('primary')}}
${CSM} .cyber-color-pickers label{color:${MSC('on-surface-variant')};font:600 13px/16px ${CF}}
${CSM} .cyber-color-pickers input[type=color]{width:30px;height:30px;border:1px solid ${W(.2)};${CUT(6)}}${CSM} .cyber-color-pickers input[type=color]::-webkit-color-swatch{border:0;border-radius:0}
${CSM} .cy-pals{display:block}${CSM} .cy-pals>.settings-option-label{display:none}${CSM} .cyber-palette-swatches{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
${CSM} .cyber-palette-btn{position:relative;display:block;width:auto;height:74px;padding:0;overflow:hidden;border:1px solid color-mix(in srgb,var(--f) 65%,transparent);${CUT(10)};background:linear-gradient(180deg,color-mix(in srgb,var(--f) 26%,transparent),transparent 60%),var(--b);transform:none;transition:border-color .15s}
${CSM} .cyber-palette-btn i{position:absolute;left:10px;right:10px;top:10px;height:28px;background:linear-gradient(var(--a),var(--a)) 0 0/46% 14px no-repeat,linear-gradient(var(--h),var(--h)) 0 100%/72% 6px no-repeat,linear-gradient(color-mix(in srgb,var(--f) 34%,transparent),color-mix(in srgb,var(--f) 34%,transparent)) 0 100%/100% 6px no-repeat}
${CSM} .cyber-palette-btn span{position:absolute;left:10px;right:8px;bottom:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;font:700 14px/18px ${CF};color:var(--t)}
${CSM} .cyber-palette-btn:hover{transform:none;border-color:var(--f)}${CSM} .cyber-palette-btn.active{transform:none;border:2px solid var(--h);box-shadow:none}${CSM} .cyber-palette-btn:focus-visible{outline:2px solid #FFFFFF;outline-offset:2px}
html.atc-cy .settings-option:has(>.atc-cyfx)>select{display:none}.atc-cyfx{display:flex;margin-left:auto}.atc-cyfx button{height:34px;padding:0 14px;border:1px solid ${FR(60)};border-left-width:0;border-radius:0;background:${FR(10)};color:var(--rt-text);font:700 15px/20px ${CF};cursor:pointer}
.atc-cyfx button:first-child{border-left-width:1px}.atc-cyfx button:last-child{border-radius:0 8px 0 0;corner-shape:bevel}.atc-cyfx button:hover{background:${FR(22)}}.atc-cyfx button[aria-pressed=true]{background:${MSC('primary')};border-color:${MSC('primary')};color:${MSC('on-primary')}}.atc-cyfx button:focus-visible{outline:2px solid #FFFFFF;outline-offset:2px}
${CSM} .lg-optics>summary{cursor:pointer;list-style:none}${CSM} .lg-optics>summary::-webkit-details-marker{display:none}${CSM} .lg-optics>summary small{margin-left:auto;font:600 13px/16px ${CF};color:${MSC('on-surface-variant')};opacity:1}
${CSM} .lg-optics>summary::after{content:"";flex:none;width:7px;height:7px;margin:0 4px 3px 0;border:solid ${MSC('primary')};border-width:0 2px 2px 0;rotate:45deg}${CSM} .lg-optics[open]>summary::after{rotate:-135deg;margin-bottom:-3px}
${CSM} input[type=range]{-webkit-appearance:none;appearance:none;height:14px;background:transparent}${CSM} input[type=range]::-webkit-slider-runnable-track{height:6px;background:${CA(16)};border:1px solid ${W(.08)}}
${CSM} input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:3px;height:14px;margin-top:-5px;border:0;border-radius:0;background:#FFFFFF;box-shadow:0 0 10px #FFFFFF}
${CSM} .cyber-bg-opacity-label{font:600 15px/20px ${CF};color:${MSC('primary')}}${CSM} .cyber-contrast-chip{font:600 14px/18px ${CF}}
${CSM} .cyber-bg-btn{padding:6px 12px;border:1px solid ${FR(50)};${CUT(7)};background:${FR(10)};color:var(--rt-text);font:700 14px/18px ${CF};box-shadow:none}${CSM} .cyber-bg-btn:hover{color:#FFFFFF;border-color:var(--rt-border-color);background:${FR(22)};transform:none}
${CSM} .close-modal-button{display:block;width:calc(100% - 36px);margin:14px 18px 12px;padding:11px 0;border:0;border-radius:0;background:${MSC('primary')};color:${MSC('on-primary')};font:700 16px/20px ${CF};letter-spacing:.02em;${CUT(10)};box-shadow:none;transition:background .15s}
${CSM} .close-modal-button:hover{background:#FFFFFF;color:#07080B;transform:none;box-shadow:none}
@keyframes atcCySetBoot{0%{opacity:0;transform:translate(-50%,-50%) scaleY(.96)}100%{transform:translate(-50%,-50%)}}
@media (prefers-reduced-motion:no-preference){html[data-cy-fx=calm][data-atc-theme=retro-futuristic] .settings-modal.active{animation:atcCySetBoot .25s cubic-bezier(.2,.7,.2,1) backwards}}
html[data-cy-fx=full][data-atc-theme=retro-futuristic] .settings-modal.active{animation:atcCySetBoot .25s cubic-bezier(.2,.7,.2,1) backwards}`;
// Liquid Glass is dark glass under either OS scheme: the widget sheet's OS-light rules (panel, games, modal) get a zero-specificity
// :where(html:not(.atc-liquid)) guard, once per sheet, so the cascade among them is unchanged.
function lgDarkOnly() {
    const sh = D.getElementById('attendance-modern-styles')?.sheet; if (!sh || sh.atcLg) return; sh.atcLg = 1;
    const guard = s => (s = s.trim(), /^(html|:root)\b/.test(s) ? s.replace(/^(html|:root)/, '$1:where(:not(.atc-liquid))') : ':where(html:not(.atc-liquid)) ' + s);
    const walk = (rules, light) => { for (const r of rules) { if (r instanceof CSSMediaRule) walk(r.cssRules, light || r.media.mediaText.includes('prefers-color-scheme: light'));
        else if (light && r instanceof CSSStyleRule) r.selectorText = r.selectorText.split(/,(?![^(]*\))/).map(guard).join(','); } };
    walk(sh.cssRules, false);
}
// Cursor spotlight on the hovered card: one style write per frame, the rect read before it. --mx, --my and --lg-spot are registered
// non-inherited (only the rim's ::before inherits them), so a write restyles the card, not its whole subtree.
let lgEv = null;
D.addEventListener('pointermove', e => {
    if (H.dataset.xFam !== 'lg' || !H.dataset.attSkin || H.classList.contains('lg-nofx') || H.classList.contains('lg-gl')) return; // under the engine it draws the cursor light
    if (!lgEv) requestAnimationFrame(() => { const v = lgEv; lgEv = null; const el = v.target.closest && v.target.closest('.box-widget:not(.box-widget .box-widget),.gp-footer .footer-col,.atc-bg'); if (!el) return;
        const r = el.getBoundingClientRect(); el.style.setProperty('--mx', Math.round(v.clientX - r.left) + 'px'); el.style.setProperty('--my', Math.round(v.clientY - r.top) + 'px'); });
    lgEv = e;
}, { passive: true });

// LIQUID ENGINE (WebGL1), only for Liquid with an image background. The image is drawn into a texture; every --lg surface is a quad over it: squircle
// SDF → a flat middle and a rounded rim that looks into the slab, sampled in seven steps from red to blue, so the wallpaper bends and splits at the
// edge and stays sharp inside. Brightness is then capped (LG_CAP), which keeps type readable over any image. Glass on glass bends its parent's
// composite; the edge light is an additive pass. Page content stays above the canvas, so type is never bent. Renders on demand (pointer, scroll,
// resize, surface transitions, DOM changes) with a short tail, then idles.
const VSF = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FS_BG = `precision highp float;uniform vec2 u_res;uniform float u_dpr;uniform vec2 u_par;uniform sampler2D u_img;uniform vec2 u_imgSize;uniform float u_imgDim;uniform vec2 u_mouse;uniform float u_mouseOn;uniform vec3 u_glint;uniform float u_grade;
void main(){vec2 p=vec2(gl_FragCoord.x,u_res.y*u_dpr-gl_FragCoord.y)/u_dpr;float sc=max(u_res.x/u_imgSize.x,u_res.y/u_imgSize.y)*1.06;vec2 sz=u_imgSize*sc;vec2 o=(u_res-sz)*.5+u_par*vec2(-18.,-12.);
vec3 col=texture2D(u_img,clamp((p-o)/sz,0.,1.)).rgb*(1.-u_imgDim);float y=dot(col,vec3(.299,.587,.114));col=mix(col,mix(vec3(y),col,.92)*pow(max(y,.001),.75),u_grade);col+=u_glint*.05*u_mouseOn*exp(-dot(p-u_mouse,p-u_mouse)/67600.);gl_FragColor=vec4(col,1.);}`;
const FS_COPY = 'precision highp float;uniform sampler2D u_tex;uniform vec2 u_dev;void main(){gl_FragColor=texture2D(u_tex,gl_FragCoord.xy/u_dev);}';
const VSP = `attribute vec2 a_pos;attribute vec4 a_rect;attribute vec3 a_geo;attribute vec2 a_fx;attribute vec4 a_clip;uniform vec2 u_res;
varying vec2 v_p;varying vec4 v_rect;varying vec3 v_geo;varying vec2 v_fx;varying vec4 v_clip;
void main(){v_p=a_pos;v_rect=a_rect;v_geo=a_geo;v_fx=a_fx;v_clip=a_clip;gl_Position=vec4(a_pos.x/u_res.x*2.-1.,1.-a_pos.y/u_res.y*2.,0.,1.);}`;
// geo: corner radius, edge width, bend in px. The corner is CSS corner-shape:squircle (an L4 norm, its distance corrected by the gradient) or a circle.
const OPTICS = `precision highp float;varying vec2 v_p;varying vec4 v_rect;varying vec3 v_geo;varying vec2 v_fx;varying vec4 v_clip;
float sdr(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;if(q.x>0.&&q.y>0.){${SQC ? 'vec2 a=q*q;float n=max(sqrt(sqrt(dot(a,a))),.001);return(n-r)/max(length(q*a)/(n*n*n),.5);' : 'return length(q)-r;'}}return max(q.x,q.y)-r;}
vec2 sgrad(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;vec2 g=(q.x>0.&&q.y>0.)?normalize(${SQC ? 'q*q*q' : 'q'}):(q.x>q.y?vec2(1.,0.):vec2(0.,1.));return g*vec2(p.x<0.?-1.:1.,p.y<0.?-1.:1.);}
struct Surf{float d;float x;vec2 g;float r;float f;};
Surf surf(){Surf S;vec2 lp=v_p-v_rect.xy;vec2 hs=v_rect.zw;S.r=min(v_geo.x,min(hs.x,hs.y));S.d=sdr(lp,hs,S.r);S.x=clamp(-S.d/max(min(v_geo.y,min(hs.x,hs.y)-.5),1.),0.,1.);S.g=sgrad(lp,hs,S.r);S.f=dot(S.g,normalize(vec2(-.55,-.83)));return S;}
bool clipped(){return v_p.x<v_clip.x||v_p.y<v_clip.y||v_p.x>v_clip.z||v_p.y>v_clip.w;}`;
const FS_GLASS = OPTICS + `uniform sampler2D u_bg;uniform vec2 u_res;uniform float u_chroma;uniform float u_str;uniform float u_cap;uniform vec3 u_hue;
vec3 bgAt(vec2 q){return texture2D(u_bg,vec2(q.x/u_res.x,1.-q.y/u_res.y)).rgb;}
void main(){if(clipped())discard;Surf S=surf();float cov=clamp(.5-S.d,0.,1.);float ds=sdr(v_p-v_rect.xy-vec2(0.,9.),v_rect.zw,S.r);
float sh=clamp(v_fx.x*(1.-smoothstep(-8.,24.,ds))+.22*(1.-smoothstep(0.,1.8,S.d)),0.,1.);float ca=.07*exp(-pow((S.d-4.)/4.,2.))*pow(max(-S.f,0.),2.)*step(.15,v_fx.x);
if(cov<=0.){gl_FragColor=vec4(vec3(.85,.95,1.)*ca,sh);return;}
float e=1.-S.x;vec2 off=-S.g*v_geo.z*(1.-sqrt(max(1.-e*e,0.)))*u_str;vec3 col=vec3(0.);vec3 ws=vec3(0.);
if(S.x>=1.)col=bgAt(v_p);else{for(int i=0;i<7;i++){float t=float(i)/3.-1.;vec3 w=clamp(vec3(.2-t*1.25,1.-abs(t)*1.35,.2+t*1.25),0.,1.);col+=w*bgAt(v_p+off*(1.+u_chroma*t));ws+=w;}col/=ws;}
const vec3 Y=vec3(.299,.587,.114);float l=dot(col,Y);float lc=u_cap*(1.-exp(-l/u_cap));vec3 sg=mix(col*lc/max(l,.001),u_hue*lc,.6*smoothstep(.12,.7,l));
col=mix(col,sg,mix(.45,1.,smoothstep(0.,.55,S.x)))*(1.+.22*e*e*S.f);gl_FragColor=vec4(col*cov,cov)+vec4(0.,0.,0.,sh)*(1.-cov);}`;
const FS_SPEC = OPTICS + `uniform vec2 u_mouse;uniform float u_mouseOn;uniform float u_specK;
void main(){if(clipped())discard;Surf S=surf();float cov=clamp(.5-S.d,0.,1.);if(cov<=0.){gl_FragColor=vec4(0.);return;}
float a=max(S.f,0.),b=max(-S.f,0.);float rim=(1.-smoothstep(.1,1.3,-S.d))*(.14+.62*a*a+.4*b*b*b);float ed=1.-S.x;
float ml=u_mouseOn*ed*.5*exp(-dot(u_mouse-v_p,u_mouse-v_p)/14400.);gl_FragColor=vec4(mix(vec3(1.),vec3(.72,.92,1.),b)*(rim+.05*ed*ed*a+ml)*v_fx.y*u_specK*cov,0.);}`;
// Surface kinds: edge width, bend, shadow, highlight share, quad padding.
const KINDS = { card: [15, 40, .34, 1, 30], bar: [9, 22, .22, .5, 28], control: [9, 18, .16, .7, 16], bead: [9, 20, .1, .8, 14] };
const LG_SEL = J(LG_SLAB.concat(LG_FIELD, LG_BAR, LG_CHIP), '', s => s.replace(L, '')) + `,${LW_SLAB},${LW_BEAD}`;
const hv = h => hex(h).map(v => v / 255);
function lgEngine(cv, o) {
    let gl = null; try { gl = cv.getContext('webgl', { alpha: false, antialias: false }); } catch (_) {} if (!gl) return null;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; };
    const prog = (v, f) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
    let G; try { G = { bg: prog(VSF, FS_BG), copy: prog(VSF, FS_COPY), glass: prog(VSP, FS_GLASS), spec: prog(VSP, FS_SPEC) }; } catch (e) { console.warn('ATCShell liquid:', e); return null; }
    const S = 15, full = gl.createBuffer(), vbuf = gl.createBuffer(), tex = gl.createTexture(), fbo = gl.createFramebuffer(), tex2 = gl.createTexture(), fbo2 = gl.createFramebuffer(), imgTex = gl.createTexture();
    gl.bindBuffer(gl.ARRAY_BUFFER, full); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const texP = () => [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    let data = new Float32Array(S * 6 * 64), count = 0, split = 0, W = 0, Hh = 0, dpr = 1, raf = 0, until = 0, lost = false, dirty = true, surfaces = [], set = new Set(), pal = null, url = '';
    const img = { ready: false, w: 1, h: 1 }, par = { x: 0, y: 0, tx: 0, ty: 0 }, mouse = { x: -9999, y: -9999, on: 0, onT: 0 };
    function scan() {
        surfaces = []; D.querySelectorAll(LG_SEL).forEach(el => { const cs = getComputedStyle(el), k = KINDS[cs.getPropertyValue('--lg').trim()]; if (!k) return;
            surfaces.push({ el, k, bar: k === KINDS.bar, rad: parseFloat(cs.borderTopLeftRadius) || 0, pct: cs.borderTopLeftRadius.indexOf('%') > 0, level: 0 }); });
        set = new Set(surfaces.map(s => s.el)); surfaces.forEach(s => { for (let a = s.el.parentElement; a; a = a.parentElement) if (set.has(a)) { s.level = 1; break; } });
        surfaces.sort((a, b) => a.level - b.level); dirty = false;
    }
    function quad(r, s, clip) {
        if ((count + 6) * S > data.length) { const nd = new Float32Array(data.length * 2); nd.set(data); data = nd; }
        const [kb, kh, ksh, ksp, pad] = s.k, b = o.bevel, hw = r.width / 2, hh = r.height / 2, sc = s.el.offsetWidth ? r.width / s.el.offsetWidth : 1;
        const rad = Math.min(s.pct ? s.rad / 100 * Math.min(r.width, r.height) : s.rad * sc, hw, hh), bev = Math.min(kb * b, Math.max(rad, 4));
        const x0 = r.left - pad, y0 = r.top - pad, x1 = r.right + pad, y1 = r.bottom + pad + (ksh ? 8 : 0), pts = [x0, y0, x1, y0, x0, y1, x0, y1, x1, y0, x1, y1];
        for (let i = 0; i < 6; i++) data.set([pts[i * 2], pts[i * 2 + 1], r.left + hw, r.top + hh, hw, hh, rad, bev, kh * b, ksh, ksp, ...clip], (count + i) * S);
        count += 6;
    }
    function collect() {
        if (dirty) scan(); count = 0; split = -1;
        const nav = surfaces.find(s => s.bar), top = nav ? nav.el.getBoundingClientRect().bottom : -1e5;
        for (const s of surfaces) {
            if (!s.el.isConnected) { dirty = true; continue; }
            if (s.level && split < 0) split = count;
            const r = s.el.getBoundingClientRect(), pad = s.k[4];
            if (r.width < 2 || r.height < 2 || r.right < -pad || r.bottom < top - pad || r.left > W + pad || r.top > Hh + pad) continue;
            quad(r, s, [-1e5, s.bar ? -1e5 : top, 1e5, 1e5]);
        }
        if (split < 0) split = count;
    }
    function resize() {
        const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, 2); if (w === W && h === Hh && r === dpr) return; W = w; Hh = h; dpr = r;
        cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(Hh * dpr));
        [[tex, fbo], [tex2, fbo2]].forEach(([t, f]) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); texP();
            gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); });
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    const attribs = g => { gl.bindBuffer(gl.ARRAY_BUFFER, vbuf); let off = 0; [['a_pos', 2], ['a_rect', 4], ['a_geo', 3], ['a_fx', 2], ['a_clip', 4]].forEach(([n, z]) => {
        const l = gl.getAttribLocation(g.p, n); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, z, gl.FLOAT, false, S * 4, off * 4); } off += z; }); };
    const fullQ = g => { gl.bindBuffer(gl.ARRAY_BUFFER, full); const l = gl.getAttribLocation(g.p, 'a'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); };
    function copyTo(f, t) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.BLEND); gl.useProgram(G.copy.p); fullQ(G.copy);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(G.copy.u.u_tex, 0); gl.uniform2f(G.copy.u.u_dev, cv.width, cv.height); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    function glass(t, first, n) {
        if (n <= 0) return; const u = G.glass.u, v = G.spec.u;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(G.glass.p); attribs(G.glass);
        gl.uniform1i(u.u_bg, 0); gl.uniform2f(u.u_res, W, Hh); gl.uniform1f(u.u_chroma, .22 * o.chroma); gl.uniform1f(u.u_str, o.strength);
        gl.uniform1f(u.u_cap, .36 / (1 + 1.6 * (o.shade - 1))); gl.uniform3fv(u.u_hue, pal.hue); gl.drawArrays(gl.TRIANGLES, first, n);
        gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(G.spec.p); attribs(G.spec);
        gl.uniform2f(v.u_res, W, Hh); gl.uniform2f(v.u_mouse, mouse.x, mouse.y); gl.uniform1f(v.u_mouseOn, mouse.on); gl.uniform1f(v.u_specK, o.spec);
        gl.drawArrays(gl.TRIANGLES, first, n); gl.disable(gl.BLEND);
    }
    function frame(now) {
        raf = 0; if (lost || !img.ready) return; resize();
        par.x += (par.tx - par.x) * .06; par.y += (par.ty - par.y) * .06; mouse.on += (mouse.onT - mouse.on) * .15;
        collect();
        const b = G.bg.u; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.BLEND); gl.useProgram(G.bg.p); fullQ(G.bg);
        gl.uniform2f(b.u_res, W, Hh); gl.uniform1f(b.u_dpr, dpr); gl.uniform2f(b.u_par, par.x, par.y); gl.uniform2f(b.u_mouse, mouse.x, mouse.y); gl.uniform1f(b.u_mouseOn, mouse.on);
        gl.uniform3fv(b.u_glint, pal.hi); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, imgTex); gl.uniform1i(b.u_img, 1); gl.uniform2f(b.u_imgSize, img.w, img.h); gl.uniform1f(b.u_imgDim, o.dim); gl.uniform1f(b.u_grade, o.grade ? 1 : 0);
        gl.activeTexture(gl.TEXTURE0); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbuf); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, Math.max(count, 6) * S), gl.DYNAMIC_DRAW);
        copyTo(fbo2, tex); glass(tex, 0, split); copyTo(null, tex2); glass(tex2, split, count - split);
        if (now < until || Math.abs(par.tx - par.x) + Math.abs(par.ty - par.y) > .002 || Math.abs(mouse.onT - mouse.on) > .01) kick(0);
    }
    function kick(ms) { until = Math.max(until, performance.now() + ms); if (!raf && !D.hidden && !lost && img.ready) raf = requestAnimationFrame(frame); }
    // Hover Effects off (o.fx false), or over the widget panel (its games), the pointer never wakes the engine.
    const onMove = e => { if (!o.fx || (e.target.closest && e.target.closest('#total-time-summary'))) return; mouse.x = e.clientX; mouse.y = e.clientY; mouse.onT = 1; par.tx = Math.max(-1, Math.min(1, (e.clientX / (W || 1) - .5) * 2)); par.ty = Math.max(-1, Math.min(1, (e.clientY / (Hh || 1) - .5) * 2)); kick(300); };
    const onLeave = () => { mouse.onT = 0; par.tx = par.ty = 0; kick(300); }, onRun = e => { if (!set.has(e.target)) return; if (/radius/.test(e.propertyName)) dirty = true; kick(650); }, onTick = () => kick(150), onAct = () => { dirty = true; kick(400); };
    const onVis = () => { if (D.hidden) { cancelAnimationFrame(raf); raf = 0; } else kick(0); }, onLost = e => { e.preventDefault(); lost = true; H.classList.remove('lg-gl'); o.say('The graphics context was lost: showing plain glass'); };
    // Elements added, removed or reclassed can move surfaces; text ticking (the clocks) and ring redraws (fixed-size boxes) can't.
    const mo = new MutationObserver(ms => { if (ms.some(m => !(m.target.closest && m.target.closest('.atc-r')) && (m.type === 'attributes' || [...m.addedNodes, ...m.removedNodes].some(n => n.nodeType === 1)))) { dirty = true; kick(0); } }); mo.observe(D.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    const EV = [[D, 'pointermove', onMove, { passive: true }], [H, 'mouseleave', onLeave], [D, 'scroll', onTick, true], [window, 'resize', onTick], [D, 'transitionrun', onRun, true], [D, 'transitionend', onRun, true],
        [D, 'click', onAct, true], [D, 'change', onAct, true], [D, 'visibilitychange', onVis], [cv, 'webglcontextlost', onLost]];
    EV.forEach(([t, n, f, c]) => t.addEventListener(n, f, c));
    gl.bindTexture(gl.TEXTURE_2D, imgTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    return {
        set(n) { Object.assign(o, n); const a = hv(o.accent), y = Math.max(.12, .299 * a[0] + .587 * a[1] + .114 * a[2]); pal = { hi: hv(o.hi), hue: a.map(v => .35 + .65 * v / y) }; if (!o.fx) mouse.on = mouse.onT = par.x = par.y = par.tx = par.ty = 0; dirty = true; kick(0); },
        image(u) {
            if (u === url) return; url = u; img.ready = false; H.classList.remove('lg-gl'); o.say('Loading…'); const im = new Image();
            if (!/^(blob:|data:)/.test(u)) im.crossOrigin = 'anonymous';
            im.onload = () => { if (url !== u) return; try { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, imgTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); texP(); gl.activeTexture(gl.TEXTURE0); }
                catch (_) { o.say('That site blocks its images from being bent (no CORS): showing plain glass. Download it and use Choose file.'); return; }
                img.w = im.naturalWidth; img.h = im.naturalHeight; img.ready = true; H.classList.add('lg-gl'); o.say(''); kick(300); };
            im.onerror = () => { if (url === u) o.say('Couldn’t load that image. Check the address, or use Choose file.'); };
            im.src = u;
        },
        destroy() { cancelAnimationFrame(raf); raf = 0; lost = true; mo.disconnect(); EV.forEach(([t, n, f, c]) => t.removeEventListener(n, f, c)); H.classList.remove('lg-gl');
            const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); cv.remove(); }
    };
}
// Image backgrounds, one per theme on the web theme's pages: Liquid (lg* prefs, IndexedDB 'liquid'), Aurora (au*, 'aurora') and
// Cyberpunk (cy*, 'cyber': under scanlines). CSS shows the image at once; for Liquid the engine takes over when WebGL can read it.
const GLASS = { liquid: 'lg', glassmorphic: 'au', 'retro-futuristic': 'cy' }, GLASS_DB = { lg: 'liquid', au: 'aurora', cy: 'cyber' };
let lgE = null, lgSrc = '', lgObj = '', lgOpt = '', lgMsg = '';
const lgOpts = p => { const n = (v, d) => isFinite(+v) && v !== '' ? +v : d, fx = p.lgHoverFx !== false;
    const [accent, , hi] = lgPal(p);
    return { accent, hi, fx, grade: !(p.lgBg === 'image' && p.lgBgUrl), strength: n(p.lgRefract, 1), bevel: n(p.lgEdge, 1), chroma: n(p.lgChroma, 1), spec: n(p.lgSpec, 1), shade: Math.min(1.5, Math.max(1, n(p.lgLegible, 1))), dim: n(p.lgBgDim, .15) }; };
// src is "<theme key>|<url or idb:stamp>".
function lgLoad(src) {
    if (lgObj.startsWith('blob:')) URL.revokeObjectURL(lgObj); lgObj = ''; lgMsg = '';
    if (!src) { if (lgE) lgE.destroy(); lgE = null; return; }
    const k = src.slice(0, 2), url = src.slice(3);
    const got = u => {
        if (lgSrc !== src) { if (u.startsWith('blob:')) URL.revokeObjectURL(u); return; }
        if (!u) { lgMsg = 'That image isn’t saved in this browser: choose the file again.'; return; } lgObj = u;
        if (k !== 'lg') { if (lgE) lgE.destroy(); lgE = null; return; } // Aurora: CSS only
        if (!lgE) { const cv = D.createElement('canvas'); cv.id = 'atc-lg-canvas'; cv.setAttribute('aria-hidden', 'true'); cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:-1;pointer-events:none;display:block';
            D.body.appendChild(cv); lgE = lgEngine(cv, { say: m => { lgMsg = m; } }); if (!lgE) { cv.remove(); lgMsg = 'WebGL isn’t available: showing plain glass over the image.'; } }
        if (lgE) { lgOpt = ''; lgE.set(lgOpts(P())); lgE.image(u); }
    };
    if (url.startsWith('idb:')) (ATC.img ? ATC.img(GLASS_DB[k]) : Promise.resolve(null)).then(b => got(b ? URL.createObjectURL(b) : ''), () => got(''));
    // A github.com …/blob/… page link becomes its raw file: the redirect github.com answers with carries no CORS header, so WebGL can't read it.
    else if (/^https?:\/\//i.test(url)) got(url.replace(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/([^?#]+).*$/, LG_GH + '$1/$2')); else lgMsg = 'Use an http(s) address, or Choose file.';
}
// Background: 'auto' is Liquid's palette image (none: the mesh) or Aurora's aurora-glass.png, 'image' the user's URL or file (none yet: the auto image), 'mesh' the mesh.
// Cyberpunk has no auto image: 'grid' (its mesh) or 'image'.
function liquidSync(p) {
    const k = GLASS[p.displayTheme], bg = k && p[k + 'Bg'], img = !k || bg === 'mesh' ? '' : (bg === 'image' && p[k + 'BgUrl']) || (k === 'lg' ? lgPal(p)[6] : k === 'au' ? LG_BG + 'aurora-glass.png' : '') || '';
    const on = !!img && !!H.dataset.attSkin, src = on ? k + '|' + img : '';
    if (src !== lgSrc) { lgSrc = src; lgLoad(src); }
    const dim = Math.max(k === 'lg' && !(bg === 'image' && p.lgBgUrl) ? .4 : 0, Math.min(.9, +(k && p[k + 'BgDim']) || 0)).toFixed(2);
    style('atc-lg-bg', on && lgObj ? `html[data-att-skin]{--x-mesh:${k === 'cy' ? 'repeating-linear-gradient(0deg,rgba(0,0,0,.22) 0 1px,transparent 1px 3px),' : ''}linear-gradient(rgba(0,0,0,${dim}),rgba(0,0,0,${dim})),url("${lgObj.replace(/"/g, '%22')}") center/cover no-repeat}` : null);
    const o = lgE && k === 'lg' && JSON.stringify(lgOpts(p)); if (o && o !== lgOpt) { lgOpt = o; lgE.set(lgOpts(p)); }
    if (k) put(D.querySelector(`[data-bg-status=${k}]`), lgMsg);
}

// CHIP: a split button in the persistent header, its popover a mini widget. Float opens the widget's float (ATC.float),
// or the shell's own (floatWin) under a widget that has none. Angular may re-render the header,
// so it is re-mounted when detached.
let chip = null, pop = null, tcard = null, mring = null;
// SEARCH PILL (Plus): the visible way into Ctrl+K, left of the time chip on every page. Drawn from the chip's own tokens,
// so every theme shapes it the same way; it narrows to the icon when the navbar is tight.
let srch = null;
function mountSearch(on) {
    const host = on && D.querySelector('.gp-main-navbar .header-icons');
    if (!host) { if (srch) srch.remove(); return; }
    if (!srch) { srch = D.createElement('button'); srch.type = 'button'; srch.className = 'atc-srch'; srch.title = 'Search pages and actions (Ctrl+K)'; srch.setAttribute('aria-label', 'Search pages and actions'); srch.setAttribute('aria-keyshortcuts', 'Control+K');
        srch.innerHTML = `${icon('search')}<span>Search pages &amp; actions</span><kbd>${/Mac/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd>`; srch.addEventListener('click', e => { e.stopPropagation(); openPalette(); }); }
    const at = chip && chip.isConnected && chip.parentNode === host ? chip : null;
    if (at ? srch.nextSibling !== at : srch.parentNode !== host || host.firstChild !== srch) at ? at.before(srch) : host.prepend(srch);
}
function mountChip(on) {
    const host = on && D.querySelector('.gp-main-navbar .header-icons');
    if (!host) { if (chip) chip.remove(); return; }
    if (!chip) {
        chip = D.createElement('div'); chip.setAttribute('role', 'group'); chip.setAttribute('aria-label', "Today's time");
        chip.innerHTML = `<button type="button" class="atc-chip-b" aria-haspopup="dialog" aria-expanded="false">${ring(24)}<span data-k="chip">—</span><b class="atc-miss" hidden></b></button>`
            + `<button type="button" class="atc-chip-t" aria-haspopup="dialog" aria-expanded="false" aria-label="Open today's time">${icon('down')}</button>`
            + `<div class="atc-pop" role="dialog" aria-label="Today's time" hidden><div class="atc-pop-h"><div class="atc-mood"></div>`
            + `<div class="atc-pop-m"><span class="atc-k" data-k="head"></span><span class="atc-big" data-k="big"></span></div><div class="atc-pop-e"><span data-k="endl"></span><b data-k="end"></b></div></div>`
            + `<div class="atc-wv" role="progressbar" aria-label="Shift progress"><div class="atc-wv-a"></div><div class="atc-wv-t"></div><div class="atc-wv-s"></div></div>`
            + `<div class="atc-err">${icon('off')}<span>Couldn't reach attendance. Times are hidden, not stale.</span></div>`
            + `<div class="atc-pop-x"><span class="atc-streak">🔥 <span data-k="streak"></span></span><span class="atc-lv" data-k="lv"></span><span data-k="lvl"></span><span class="atc-xp" data-k="xp"></span></div>`
            + `<div class="atc-nudge" hidden><b>Past your shift</b><span>Extra time is paid only with an approved late-sitting request.</span><div><button type="button" class="atc-btn" data-act="ls">Request late sitting</button><button type="button" class="atc-btn is-tonal" data-act="lsno">Not today</button></div></div>`
            + `<div class="atc-td" hidden><b>Today</b><ul></ul></div>`
            + `<div class="atc-rq" hidden><b>My requests</b><ul></ul><button type="button" class="atc-lnk" data-act="notify" hidden>Notify me when a status changes</button></div>`
            + `<div class="atc-mp" hidden><b>Missing punches</b><ul></ul><span>They can turn into absents. Ask your supervisor to correct them.</span></div>`
            + `<div class="atc-pop-b"><a class="atc-btn" href="#/time-absence/attendence-record">${icon('event')}<span>Open attendance</span></a>`
            + ('documentPictureInPicture' in window ? `<button type="button" class="atc-btn is-tonal" data-act="float" title="Float the timer in an always-on-top window">${sym('picture_in_picture_alt')}<span>Float</span></button>` : '') + '</div>' + `<button type="button" class="atc-btn is-tonal atc-mo-open" data-act="month" hidden>${sym('calendar_month')}<span>My month &amp; leave</span></button>` + '</div>';
        pop = chip.querySelector('.atc-pop');
        const btns = chip.querySelectorAll(':scope > button'), show = v => { pop.hidden = !v; btns.forEach(b => b.setAttribute('aria-expanded', v)); chip.dataset.open = v ? '1' : ''; paint(); };
        btns.forEach(b => b.addEventListener('click', e => { e.stopPropagation(); show(pop.hidden); }));
        pop.addEventListener('click', e => { if (e.target.closest('a')) show(false); if (e.target.closest('[data-act=float]')) { show(false); (ATC.float || floatWin)(); } if (reqAct(e)) show(false); });
        D.addEventListener('click', e => { if (chip && !pop.hidden && !chip.contains(e.target)) show(false); });
        D.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { show(false); btns[0].focus(); } });
    }
    if (!chip.isConnected) host.prepend(chip);
}
// TIMELINE: the profile card's Actual/Active row becomes the time card (ring, countdown, four values).
function mountTime(on) {
    if (!on) { if (tcard) { tcard.remove(); tcard = null; D.querySelectorAll('.atc-hide').forEach(r => r.classList.remove('atc-hide')); } return; }
    if (tcard && tcard.isConnected) return;
    const row = [...D.querySelectorAll('app-personal-info-widget .time-check')].find(r => /Actual Time/.test(r.textContent)); if (!row) return;
    tcard = D.createElement('div'); tcard.setAttribute('role', 'group');
    tcard.innerHTML = ring(64) + '<div class="atc-tm"><span class="atc-k" data-k="head"></span><span class="atc-big" data-k="big"></span><span class="atc-sub" data-k="sub"></span></div>'
        + '<div class="atc-tg"><div><i>Actual</i><b data-k="act"></b></div><div><i>Active</i><b data-k="actv"></b></div><div><i>Focus</i><b data-k="foc"></b></div><div><i data-k="l4"></i><b data-k="v4"></b></div></div>';
    row.classList.add('atc-hide'); row.after(tcard);
}
// MATERIAL: the ring sits in the panel's time card, between the countdown and "Complete at"; renderFullContent may rebuild it.
function mountPanel(on) {
    if (!on) { if (mring) { mring.remove(); mring = null; } return; }
    if (mring && mring.isConnected) return;
    const at = D.querySelector('#total-time-summary .ws-time-top .ws-at'); if (!at) return;
    at.insertAdjacentHTML('beforebegin', ring(112)); mring = at.previousElementSibling;
}
// MATERIAL SETTINGS (as Pixel's Wallpaper & style): swatches over Colour, connected buttons over Intensity, Mode and Contrast, a hue slider for
// Custom. The selects and the colour input stay the source: a control sets them and fires their events. Each swatch previews its own scheme.
const myPrevC = {}, myPrev = (seed, style, d) => { const k = seed + style + d; if (!myPrevC[k]) { const c = m3Scheme(seed, style, d).c; myPrevC[k] = [c.primary, c['tertiary-container'], c['primary-container']]; } return myPrevC[k]; };
const mySel = k => D.querySelector(`#attendance-settings-modal [data-pref=${k}]`), fire = (el, v, ...ev) => { el.value = v; ev.forEach(t => el.dispatchEvent(new Event(t, { bubbles: true }))); };
const overEl = (s, cls, label) => { let w = s.parentElement.querySelector(':scope>.atc-over'); if (!w) { w = D.createElement('div'); w.className = 'atc-over ' + cls; w.setAttribute('role', 'group'); w.setAttribute('aria-label', label); s.parentElement.appendChild(w); } return w; };
const pressed = (w, v) => w.querySelectorAll('button').forEach(b => { const on = String(b.dataset.v === v); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
function mountMyPicker(on) {
    const s = mySel('myColor'); if (!s) return;
    if (!on) { D.querySelectorAll('#attendance-settings-modal .atc-over:not(.atc-cyfx,.atc-lgp)').forEach(w => w.remove()); return; }
    const p = P(), hx = myHexes(), sig = [p.myStyle, isDark, hx, p.mySeed].join(), w = overEl(s, 'atc-myp', 'Material colour');
    if (!w.onclick) w.onclick = e => { const b = e.target.closest('button'); if (b) { fire(s, b.dataset.v, 'change'); pressed(w, s.value); } };
    if (w.dataset.sig !== sig) { w.dataset.sig = sig;
        w.innerHTML = [...Object.entries(MY_SEEDS), ['custom', okHex(p.mySeed) ? p.mySeed : MY_SEEDS.blue], ...(hx.length ? hx : ['']).map((h, i) => ['image' + (i ? i + 1 : ''), h])].map(([v, seed]) => {
            const [a, b, c] = seed ? myPrev(seed, p.myStyle, isDark) : ['#9E9E9E', '#BDBDBD', '#757575'], lab = (s.querySelector(`option[value=${v}]`) || {}).textContent || v;
            return `<button type="button" data-v="${v}" title="${lab}" aria-label="${lab}" style="--sw:linear-gradient(${a} 50%,transparent 0),linear-gradient(90deg,${b} 50%,${c} 0)">${v === 'custom' ? icon('palette') : v.startsWith('image') ? icon('image') : ''}</button>`; }).join(''); }
    pressed(w, s.value);
    [['myStyle', 'Intensity'], ['myMode', 'Mode'], ['myContrast', 'Contrast']].forEach(([k, label]) => { const q = mySel(k); if (!q) return; const g = overEl(q, 'atc-seg', label);
        if (!g.onclick) { g.innerHTML = [...q.options].map(o => `<button type="button" data-v="${o.value}">${o.textContent}</button>`).join(''); g.onclick = e => { const b = e.target.closest('button'); if (b) { fire(q, b.dataset.v, 'change'); pressed(g, q.value); } }; }
        pressed(g, q.value); });
    const ci = mySel('mySeed'), row = ci && ci.closest('.settings-option'); if (!row) return;
    let hue = row.querySelector('.atc-hue');
    if (!hue) { hue = D.createElement('input'); hue.type = 'range'; hue.min = 0; hue.max = 359; hue.className = 'atc-hue'; hue.setAttribute('aria-label', 'Select a color'); row.appendChild(hue);
        hue.style.setProperty('--hues', Array.from({ length: 13 }, (_, i) => hctHex(i * 30 % 360, 56, 68)).join()); let raf = 0; const hexAt = () => hctHex(+hue.value, 60, 50);
        hue.oninput = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; hue.style.setProperty('--th', hexAt()); fire(ci, hexAt(), 'input'); }); }; hue.onchange = () => { cancelAnimationFrame(raf); raf = 0; fire(ci, hexAt(), 'change'); }; }
    if (D.activeElement !== hue && okHex(p.mySeed)) { const h = String(Math.round(hctOf(p.mySeed)[0]) % 360); if (hue.value !== h) hue.value = h; hue.style.setProperty('--th', p.mySeed); }
}
// CYBERPUNK SETTINGS: Effects as a button group over its select. The palette cards are the widget's own buttons, drawn by CYS_CSS.
function mountCyPicker(on) {
    const q = mySel('cyFx'); if (!q) return; if (!on) { const w = q.parentElement.querySelector('.atc-cyfx'); if (w) w.remove(); return; }
    const g = overEl(q, 'atc-cyfx', 'Effects'); if (!g.onclick) { g.innerHTML = [...q.options].map(o => `<button type="button" data-v="${o.value}">${o.textContent}</button>`).join(''); g.onclick = e => { const b = e.target.closest('button'); if (b) { fire(q, b.dataset.v, 'change'); pressed(g, q.value); } }; }
    pressed(g, q.value);
}
// LIQUID SETTINGS: the palettes as cards over their select, each in its wallpaper's colours.
function mountLgPicker(on) {
    const q = mySel('lgPalette'); if (!q) return; if (!on) { const w = q.parentElement.querySelector('.atc-lgp'); if (w) w.remove(); return; }
    const p = P(), sig = [p.lgAccent, p.lgInk, p.lgHi].join(), g = overEl(q, 'atc-lgp', 'Palette'); if (!g.onclick) g.onclick = e => { const b = e.target.closest('button'); if (b) { fire(q, b.dataset.v, 'change'); pressed(g, q.value); } };
    if (g.dataset.sig !== sig) { g.dataset.sig = sig; g.innerHTML = [...q.options].map(o => { const [a, ink, , deep, mid, light] = lgPal({ ...p, lgPalette: o.value }); return `<button type="button" data-v="${o.value}" style="--sw:radial-gradient(90% 120% at 85% 0%,${light},transparent 55%),radial-gradient(110% 130% at 25% 10%,${a},transparent 65%),linear-gradient(160deg,${mid},${deep} 45%,${ink})"><span>${o.textContent.split(' — ')[0]}</span></button>`; }).join(''); }
    pressed(g, q.value);
}
// Opening Settings mounts the theme controls on the next frame, not at the next one-second tick (the plain selects would flash).
D.addEventListener('click', e => { if (e.target.closest && e.target.closest('.settings-button,.settings-tab')) requestAnimationFrame(() => { const t = P().displayTheme; safe('panel', () => { mountMyPicker(t === 'material'); mountCyPicker(t === 'retro-futuristic'); mountLgPicker(t === 'liquid'); }); }); });
// FROM MY DESK IMAGE: up to four seeds from the Desk Card image, cached (atcMySeedImg) for pages without the widget.
let myImgAt = '', myImgMiss = 0;
function mySeedImg() {
    const p = P(); if (p.displayTheme !== 'material') return;
    const want = /^image/.test(p.myColor), say = m => { if (want) toast(m); }, el = D.querySelector('#total-time-summary .desk-img'), src = el && el.currentSrc || '';
    if (!src) { if (ATC.onAtt() && D.querySelector('#total-time-summary .desk-body') && !myHexes().length && want && ++myImgMiss === 5) say('Add a Desk Card image to take its colour'); return; }
    if (lsJSON('atcMySeedImg').src === src && myHexes().length || myImgAt === src) return; myImgAt = src;
    const im = new Image(); if (!/^(blob|data):/.test(src)) im.crossOrigin = 'anonymous';
    im.onload = () => { try { const hexes = seedsFromImage(im); if (hexes.length) localStorage.setItem('atcMySeedImg', JSON.stringify({ src, hexes })); else say('No clear colour in the desk image; keeping the last one'); } catch (_) { say('The desk image’s host blocks reading it; keeping the last colour'); } };
    im.onerror = () => say('Couldn’t load the desk image for its colour'); im.src = src;
}
// MISSING PUNCHES: a count on the chip and a list in its popover; on Attendance (no chip) a notice above the Punch Log.
let mnote = null;
function paintMiss(onAtt) {
    const m = missing(), k = missKey(m); missN = m.length;
    if (chip && chip.isConnected) {
        const b = chip.querySelector('.atc-miss'), l = chip.querySelector('.atc-mp');
        if (b.dataset.sig !== k) { b.dataset.sig = k; b.hidden = l.hidden = !missN; put(b, String(missN)); l.querySelector('ul').innerHTML = m.map(x => `<li>${missRow(x)}</li>`).join(''); }
    }
    const t = onAtt && missN && D.querySelector('#total-time-summary .modern-table');
    if (!t) { if (mnote) { mnote.remove(); mnote = null; } return; }
    if (!mnote) { mnote = D.createElement('div'); mnote.className = 'atc-mn'; mnote.setAttribute('role', 'status'); }
    if (mnote.dataset.sig !== k) { mnote.dataset.sig = k; mnote.innerHTML = `${icon('history')}<div><b>${missN} missing punch${missN > 1 ? 'es' : ''} this month</b><span>${m.map(missRow).join(' · ')}</span><span>They can turn into absents. Ask your supervisor to correct them.</span></div>`; }
    if (mnote.nextElementSibling !== t) t.before(mnote);
}

// REQUESTS + NUDGE: the popover's cards, and on Attendance the same above the Punch Log (requests folded).
const NUDGE_HTML = '<div class="atc-nudge" hidden><b>Past your shift</b><span>Extra time is paid only with an approved late-sitting request.</span><div><button type="button" class="atc-btn" data-act="ls">Request late sitting</button><button type="button" class="atc-btn is-tonal" data-act="lsno">Not today</button></div></div>';
function reqAct(e) {
    const a = (e.target.closest('[data-act]') || {}).dataset; const act = a && a.act; if (!act) return false;
    if (act === 'ls') { openLateSitting(); return true; }
    if (act === 'month') { openMonth(); return true; }
    if (act === 'lsno') { localStorage.setItem('atcLsNo', new Date().toDateString()); reqT = 0; return false; }
    if (act === 'notify' && window.Notification) { Notification.requestPermission().then(() => { reqT = 0; }); return false; }
    return false;
}
let reqT = 0, reqL = [], nudge = false, rnote = null, todL = [];
function paintReq(onAtt) {
    if (Date.now() - reqT > 5000) { reqT = Date.now(); const plus = !!(ATC.plus && ATC.plus()); reqL = plus ? requests() : []; reqWatch(reqL); reqL = reqL.filter(reqShown); nudge = plus && nudgeDue(times()); todL = plus ? todayRows() : []; if (plus) { palLearn(); palMe(); } }
    const tdRows = todL.map(t => `<li>${esc(t)}</li>`).join(''), rows = reqL.map(x => `<li><span>${esc(x.what)}</span><i class="atc-st is-${reqTone(x.st)}">${esc(x.st)}</i></li>`).join(''), k = rows + nudge + tdRows;
    const canAsk = !!window.Notification && Notification.permission === 'default', plusNow = !!(ATC.plus && ATC.plus());
    if (chip && chip.isConnected) {
        const n = chip.querySelector('.atc-nudge'), r = chip.querySelector('.atc-rq');
        if (r.dataset.sig !== k) { r.dataset.sig = k; r.hidden = !reqL.length; r.querySelector('ul').innerHTML = rows; n.hidden = !nudge; const td = chip.querySelector('.atc-td'); td.hidden = !todL.length; td.querySelector('ul').innerHTML = tdRows; }
        const nb = r.querySelector('[data-act=notify]'); if (nb.hidden === canAsk) nb.hidden = !canAsk;
        const mb = chip.querySelector('.atc-mo-open'); if (mb.hidden === plusNow) mb.hidden = !plusNow;
    }
    const t = onAtt && plusNow && D.querySelector('#total-time-summary .modern-table');
    if (!t) { if (rnote) { rnote.remove(); rnote = null; } return; }
    if (!rnote) { rnote = D.createElement('div'); rnote.className = 'atc-rn'; rnote.addEventListener('click', reqAct); }
    // One row of two pills (My month, Requests + pending count); the requests open in a popover, by type, newest first.
    if (rnote.dataset.sig !== k + canAsk) { rnote.dataset.sig = k + canAsk; const wait = reqL.filter(x => reqTone(x.st) === 'wait'), rest = reqL.filter(x => !wait.includes(x)), pend = wait.length, IC = { ls: ['more_time', 'low'], ec: ['more_time', 'ok'], vp: ['id_card', 'home'] };
        const li = x => { const [a, ...b] = x.what.split(' · '), i = IC[x.id.slice(0, 2)], t = i ? { ic: sym(i[0]), c: LT_C[i[1]] } : ltOf(a); return `<li><span class="atc-rqi" style="--c:${t.c}">${t.ic}</span><span class="atc-rqt"><b>${esc(a)}</b><small>${esc(b.join(' · '))}</small></span><i class="atc-st is-${reqTone(x.st)}">${esc(x.st)}</i></li>`; };
        const grp = (l, a) => a.length ? (wait.length && rest.length ? `<li class="atc-rqg">${l}</li>` : '') + a.map(li).join('') : '', items = grp('Waiting', wait) + grp('Answered', rest);
        rnote.innerHTML = `<div class="atc-rn-bar"><button type="button" class="atc-btn is-tonal atc-mo-open" data-act="month">${sym('calendar_month')}<span>My month &amp; leave</span></button>`
            + (reqL.length ? `<button type="button" class="atc-btn is-tonal atc-rq-b" popovertarget="atc-rq-pop" aria-haspopup="dialog">${sym('receipt_long')}<span>Requests</span>${pend ? `<b class="atc-rq-n" title="${pend} pending">${pend}</b>` : ''}</button>` : '') + '</div>'
            + (nudge ? NUDGE_HTML.replace(' hidden', '') : '') + (todL.length ? `<div class="atc-td"><b>Today</b><ul>${tdRows}</ul></div>` : '')
            + (reqL.length ? `<div id="atc-rq-pop" class="atc-rqp" popover role="dialog" aria-label="My requests"><div class="atc-rqp-h"><span><b>My requests</b><small>Last 30 days${pend ? ' · ' + pend + ' pending' : ''}</small></span><button type="button" popovertarget="atc-rq-pop" popovertargetaction="hide" class="atc-x" aria-label="Close">${sym('close')}</button></div><ul>${items}</ul>`
                + `<div class="atc-rqp-f">${canAsk ? `<button type="button" class="atc-btn is-tonal" data-act="notify">${icon('bell')}Notify me of changes</button>` : ''}<a class="atc-btn is-tonal" href="#/time-absence/leave-record">Leave Record</a></div></div>` : ''); }
    const before = mnote && mnote.isConnected ? mnote : t; if (rnote.nextElementSibling !== before) before.before(rnote);
}

// One pass over every mounted ring and label; writes only what changed.
// PRAYER (Timeline): mark the next prayer. The host lists F Z A M I J as 12-hour times without AM/PM; only Fajr is
// in the morning, Jumma replaces Zuhr on Friday, and after Isha the next one is tomorrow's Fajr.
// CARDS (Timeline): each .box-widget is tagged by its content, atc-c-<title slug> (atc-c-profile for the personal
// card), so the skin keys on what a card is, not on where EGP's grid puts it.
function tagCards() {
    D.querySelectorAll('.box-widget').forEach(c => {
        if (c.parentElement && c.parentElement.closest('.box-widget')) return;
        const t = c.querySelector('.box-widget-title'), own = t ? [...t.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(' ').trim() : '';
        // Untitled cards (Awards, Promotion, Market place, Performance) are named by their first tab, button or span.
        const k = c.querySelector('app-personal-info-widget') ? 'profile' : c.querySelector('app-gm-widget') ? 'leaders'
            : (own || txt(c.querySelector('.box-widget-title-new')) || txt(c.querySelector('button.nav-link')) || txt(c.querySelector('span.selected') && c.querySelector('span.selected').parentElement.firstElementChild) || txt(t)).split(/\s[-–]\s|\d/)[0].trim().toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-+|-+$/g, '');
        if (k && c.dataset.atcC !== k) { if (c.dataset.atcC) c.classList.remove('atc-c-' + c.dataset.atcC); c.dataset.atcC = k; c.classList.add('atc-c-' + k); }
    });
}
// RENDER-OVER views, by card slug: read(card) → data (null leaves the host card as it is) and html(data). Elements
// the view must act through go in data.fwd; [data-fwd=i] in the view clicks fwd[i]. Hover hints go in data.tips
// (tipShow sources); [data-tip=i] shows tips[i].
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// A view's text is only what the host shows: popover bodies hold the unmasked numbers behind the masked ones.
const SKIP = 'popover-content,.popover,script,style,[hidden]';
const txt = e => { if (!e) return ''; let t = ''; const w = D.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) if (!(n.parentElement && n.parentElement.closest(SKIP) && e.contains(n.parentElement.closest(SKIP)))) t += n.textContent;
    return t.replace(/\s+/g, ' ').trim(); };
const ico = (n, cls = '') => `<span class="atc-v-ico ${cls}">${icon(n)}</span>`;
const src = img => img ? img.getAttribute('src') || '' : '';
const btn = (i, label, body, c = '') => `<span class="${c}" role="button" tabindex="0" aria-label="${label}" data-fwd="${i}">${body}</span>`;
// The host's ‹ › carousel controls (Angular *ngIf's them), forwarded as a small pager.
const carCtl = root => ['prev', 'next'].map(k => root.querySelector('.carousel-control-' + k));
const pager = (pg, at, lb = ['Previous', 'Next']) => pg.some(Boolean) ? `<span class="atc-v-pg">${pg.map((on, i) => on ? btn(at + i, lb[i], icon('next'), i ? '' : 'is-prev') : '').join('')}</span>` : '';
// A connected button group (Timeline v2's cg): tabs forward to the host's buttons, the active one filled.
const tabsOf = (bs, short = t => t) => bs.map(b => [short(txt(b)), b.classList.contains('active')]);
const seg = (tabs, at, c = '') => `<div class="atc-v-seg ${c}" role="group">${tabs.map(([t, on], i) => `<span role="button" tabindex="0" class="${on ? 'is-on' : ''}" data-fwd="${at + i}">${esc(t)}</span>`).join('')}</div>`;
// Tile tones in turn, as Timeline v2 cycles them.
const TONE = [['var(--x-tile-2)', 'var(--x-on-tile-2)'], ['var(--x-tile-3)', 'var(--x-on-tile-3)'], [MSC('surface-container-highest'), MSC('on-surface-variant')]];
const tone = j => `background:${TONE[j % 3][0]};color:${TONE[j % 3][1]}`;
const MK = k => /car/i.test(k) ? 'car' : /bike/i.test(k) ? 'bike' : /laptop/i.test(k) ? 'laptop' : /mobile/i.test(k) ? 'phone' : 'misc';
const VIEWS = {
    'stock-price': { read: c => { const p = c.querySelector('.fs-15 .timline-font-color'); if (!p) return null; const a = [...c.querySelectorAll('ul li a')];
            return { sym: txt(p.parentElement).split(':')[0] || 'CCLD', price: txt(p), range: txt(c.querySelector('small .selected')), news: a.map(txt), fwd: a }; },
        html: d => `<div class="atc-v-head"><h3 class="atc-v-t">Stock price</h3>${d.range ? `<span class="atc-v-chip"><i>52w</i>${esc(d.range.replace('-', '–'))}</span>` : ''}</div>`
            + `<div class="atc-v-stock">${esc(d.sym)}<span class="atc-v-big">$${esc(d.price)}</span></div><div class="atc-v-news">${d.news.map((t, i) => `<a data-fwd="${i}">${esc(t)}</a>`).join('')}</div>` },
    careers: { read: c => { const n = [...c.querySelectorAll('.fs-2')]; if (!n.length) return null; const more = c.querySelector('.box-widget-title a');
            return { n: n.map(e => [txt(e), txt(e.parentElement.querySelector('small'))]), fwd: [more, ...n] }; },
        html: d => `<div class="atc-v-head"><h3 class="atc-v-t">Careers</h3><a class="atc-v-link" data-fwd="0">More</a></div>`
            + d.n.map(([v, k], i) => `<div class="atc-v-count" data-fwd="${i + 1}"><span class="atc-v-big">${esc(v)}</span><span class="atc-v-strong">${esc(k.toLowerCase())}<br>openings</span></div>`).join('') },
    documents: { read: c => { const n = c.querySelector('.fs-2'), sm = [...c.querySelectorAll('small')]; if (!n) return null;
            return { n: txt(n), k: txt(sm[0]) || 'Missing/Expired', add: txt(sm[1]) || 'Add New Document', fwd: [n, sm[1]] }; },
        html: d => `<div class="atc-v-head"><h3 class="atc-v-t">Documents</h3></div><div class="atc-v-doc" data-fwd="0"><span class="atc-v-ico ${+d.n ? 'is-bad' : ''}">${esc(d.n)}</span>`
            + `<span class="atc-v-strong">${esc(d.k.replace('/', ' /\u00a0').toLowerCase())}</span></div><a class="atc-v-link" data-fwd="1">+ ${esc(d.add.replace(/ new /i, ' '))}</a>` },
    approval: { read: c => /no records/i.test(c.textContent) ? {} : null,
        html: () => `<div class="atc-v-empty">${ico('task')}<div class="atc-v-stack"><h3 class="atc-v-t">Approval</h3><span class="atc-v-strong">All caught up</span><span class="atc-v-mute">No records waiting for your approval</span></div></div>` },
    birthday: { read: c => /no birthdays/i.test(c.textContent) ? { day: txt(c.querySelector('.box-widget-title small')) } : null,
        // The day under the title, not in it: Cyberpunk's spaced capitals don't fit "Birthdays · Oct 30" in the narrow card.
        html: d => `<div class="atc-v-empty atc-v-bday">${ico('cake')}<h3 class="atc-v-t">Birthdays</h3><span class="atc-v-mute">${d.day ? esc(d.day) + ' · ' : ''}None today</span></div>` },
    leaders: { read: c => { const f = [...c.querySelectorAll('app-gm-widget figure')]; if (f.length < 2) return null; const p = e => [e.querySelector('img') ? e.querySelector('img').getAttribute('src') : '', txt(e.querySelector('figcaption strong')), txt(e.querySelector('figcaption small')), !!e.querySelector('.fig-pod.active')];
            return { lead: f.slice(0, -1).map(p), sup: p(f[f.length - 1]), title: txt(c.querySelector('app-gm-widget .border-start > strong')) || 'Supervisor' }; },
        html: d => { const av = (s, on) => `<span class="atc-v-av${on ? ' is-on' : ''}"${on ? ' title="Online"' : ''}><img src="${esc(s)}" alt=""></span>`;
            return `<div class="atc-v-lw"><div class="atc-v-lead"><div class="atc-v-leads">${d.lead.map(([s, n, r, on]) => `<div class="atc-v-person">${av(s, on)}<div style="min-width:0"><b>${esc(n)}</b><span>${esc(r)}</span></div></div>`).join('')}</div>`
            + `<div class="atc-v-sup"><small>${esc(d.title)}</small>${av(d.sup[0], d.sup[3])}<b>${esc(d.sup[1])}</b><span>${esc(d.sup[2])}</span></div></div></div>`; } },
    // Design: Spotlight Card Redesign · A Focus card. A header (date chip, Recommend), the day's pick at full width, one
    // action row: Like, Acknowledgement (its hint in the tooltip), Message | position, pager. Days run newest first: ‹ is
    // newer, › older; the host's › stays on the last day and throws there, so it's dropped.
    spotlight: { read: c => { const its = [...c.querySelectorAll('.carousel-item')], a = its.findIndex(x => x.classList.contains('active')), it = its[a], f = it && it.querySelector('.gp-user-horizontal-fig'); if (!f) return null;
            const sm = f.querySelectorAll('figcaption small'), ci = it.querySelector('.comments-icon'), im = ci ? ci.querySelectorAll('img') : [], ctl = carCtl(c), nx = ctl[1] && a < its.length - 1 ? ctl[1] : null;
            // Acknowledgement: EGP draws the recommendation (.popover-Spotlight) only while its label is hovered.
            const ack = [...it.querySelectorAll('small')].find(s => /acknowledg/i.test(s.textContent));
            return { img: src(f.querySelector('img')), n: txt(f.querySelector('strong')), r: txt(sm[0]), by: txt(sm[1]).replace(/^Recommended By:\s*/i, ''),
                date: txt(it.querySelector('.box-widget-title > small')), likes: txt(ci && ci.querySelector('small')), at: a, of: its.length, pg: [!!ctl[0], !!nx], wish: !!im[1],
                ack: !!ack, tips: ack ? [{ host: ack, find: () => c.querySelector('.popover-Spotlight') }] : [],
                fwd: [[...it.querySelectorAll('.box-widget-title a')].pop(), im[0], im[1], ctl[0], nx] }; },
        html: d => `<div class="atc-v-sl"><div class="atc-v-head"><h3 class="atc-v-t">Spotlight</h3>${d.date ? `<span class="atc-v-sl-date">${esc(d.date)}</span>` : ''}`
            + `<span class="atc-v-sl-rec" role="button" tabindex="0" aria-label="Recommend a colleague" data-fwd="0">${icon('personadd')}<span>Recommend</span></span></div>`
            + `<div class="atc-v-sl-who"><span class="atc-v-sl-av"><img src="${esc(d.img)}" alt=""></span><div class="atc-v-stack"><b>${esc(d.n)}</b><span>${esc(d.r)}</span>`
            + (d.by ? `<span class="atc-v-sl-by">${icon('star')}<span>Recommended by <b>${esc(d.by)}</b></span></span>` : '') + '</div></div>'
            + `<div class="atc-v-sl-act"><div class="atc-v-sl-grp">${btn(1, `Like, ${esc(d.likes)} likes`, sym('thumb_up') + `<span>${esc(d.likes)}</span>`, 'atc-v-sl-pill')}`
            + (d.ack ? `<span class="atc-v-sl-ib atc-v-ack" role="button" tabindex="0" aria-label="Acknowledgement" data-tip="0">${icon('award')}</span>` : '')
            + (d.wish ? btn(2, 'Send wishes', icon('chat'), 'atc-v-sl-ib') : '') + '</div>'
            // The pager: one pill holding ‹, the day dots (the active day an elongated pill; past five days a window of five
            // slides with it) and ›. Each dot carries its distance from the active one, so a narrow card can drop the outer two.
            + (d.of > 1 || d.pg.some(Boolean) ? `<div class="atc-v-sl-pager${d.pg[0] && d.pg[1] ? ' has-both' : ''}" role="group" aria-label="Spotlight days">`
                + (d.pg[0] ? btn(3, 'Newer', icon('next'), 'atc-v-sl-arr is-prev') : '')
                + (d.of > 1 ? `<span class="atc-v-sl-dots" role="img" aria-label="Day ${d.at + 1} of ${d.of}">${(w => { const s = Math.max(0, Math.min(d.at - 2, d.of - w));
                    return Array.from({ length: w }, (_, i) => `<i class="${s + i === d.at ? 'is-on' : Math.abs(s + i - d.at) > 1 ? 'is-far' : ''}"></i>`).join(''); })(Math.min(5, d.of))}</span>` : '')
                + (d.pg[1] ? btn(4, 'Older', icon('next'), 'atc-v-sl-arr') : '') + '</div>' : '') + '</div></div>' },
    'egp-knowledge': { read: c => { const it = c.querySelector('.carousel-item.active'); if (!it) return null; const m = /(\d+)\s*\/\s*(\d+)/.exec(txt(it.querySelector('figcaption .fw-bold'))), ctl = carCtl(c);
            return { t: txt(it.querySelector('.know-knowledge')), i: m ? m[1] : '', n: m ? m[2] : '', pg: ctl.map(Boolean), fwd: [it.querySelector('.play-button-overlay'), ...ctl] }; },
        html: d => `<div class="atc-v-head"><h3 class="atc-v-t">eGP Knowledge</h3>${pager(d.pg, 1)}</div>`
            + `<div class="atc-v-row" role="button" tabindex="0" data-fwd="0">${ico('book')}<div class="atc-v-stack"><b>${esc(d.t)}</b>${d.n ? `<span class="atc-v-mute">${esc(d.i)} of ${esc(d.n)}</span>` : ''}</div></div>` },
    // Laid out as Promotion. Idea Nomination keeps the host card: its "Idea presented" popovers live in it.
    'company-awards': { read: c => { const pane = c.querySelector('#myTabContent'), bs = [...c.querySelectorAll('.box-widget-title-new')]; if (!pane || !pane.classList.contains('d-block') || bs.length < 2) return null;
            const it = pane.querySelector('.carousel-item.active'), fs = it ? [...it.querySelectorAll('.gp-user-vertical-fig')] : [], ctl = carCtl(pane);
            return { tabs: tabsOf(bs, t => /idea/i.test(t) ? 'Ideas' : 'Awards'), pg: ctl.map(Boolean), add: !!c.querySelector('#add-eom-tom-request-btn'),
                p: fs.map(f => [src(f.querySelector('.fig-pod img')), txt(f.querySelector('figcaption strong')), txt(f.querySelector('figcaption small')), !!f.querySelector('.comments-icon img')]),
                fwd: [...bs, ...ctl, c.querySelector('.gp-performers small a'), c.querySelector('#add-eom-tom-request-btn'), ...fs.map(f => f.querySelector('.fig-pod a')), ...fs.map(f => f.querySelector('.comments-icon img'))] }; },
        html: d => { const n = d.tabs.length, k = d.p.length, F = n + 4; return `<div class="atc-v-head">${seg(d.tabs, 0, 'is-fill is-lg')}${d.add ? btn(n + 3, 'Add an award', icon('add'), 'atc-v-act') : ''}<a class="atc-v-link" data-fwd="${n + 2}">More</a>${pager(d.pg, n)}</div><div class="atc-v-promo">`
            + (k ? d.p.map(([s, nm, aw, wish], i) => `<div class="atc-v-pr is-award">${btn(F + i, 'Open ' + nm, `<img src="${esc(s)}" alt="">`, 'atc-v-aw')}<div style="min-width:0"><b>${esc(nm)}</b><i>${icon('star')}${esc(aw)}</i></div>${wish ? btn(F + k + i, 'Send wishes', icon('chat'), 'atc-v-act') : ''}</div>`).join('')
                : '<span class="atc-v-mute">No awards yet</span>') + '</div>'; } },
    promotion: { read: c => { const bs = [...c.querySelectorAll('.footer-title button.nav-link')], pane = c.querySelector('.tab-pane.active'); if (!bs.length || !pane) return null;
            const it = pane.querySelector('.carousel-item.active') || pane, fs = [...it.querySelectorAll('.gp-user-horizontal-fig')], ctl = carCtl(pane), im = fs.map(f => f.querySelector('.fig-pod img'));
            // Each photo's title is the host's hover hint (promoted as …, years of service, welcome).
            const tips = im.map(m => (m && m.getAttribute('title') || '').trim() || null);
            return { tabs: tabsOf(bs, t => t.replace(/^Work /, '').replace(/ Aboard$/, '')), pg: ctl.map(Boolean),
                p: fs.map((f, i) => [src(im[i]), txt(f.querySelector('strong')), txt(f.querySelector('figcaption > small')), txt(f.querySelector('figcaption .d-flex > small')), !!tips[i]]), tips,
                fwd: [...bs, ...ctl, ...fs.map((f, i) => f.querySelector('.comments-icon img') || im[i])] }; },
        html: d => { const n = d.tabs.length; return `<div class="atc-v-head">${seg(d.tabs, 0, 'is-fill is-lg')}${pager(d.pg, n)}</div><div class="atc-v-promo">`
            + (d.p.length ? d.p.map(([s, nm, r, dt, tp], i) => `<div class="atc-v-pr"><img src="${esc(s)}" alt=""${tp ? ` data-tip="${i}" tabindex="0"` : ''}><div style="min-width:0"><b>${esc(nm)}</b><span>${esc(r)}</span><i>${esc(dt)}</i></div>${btn(n + 2 + i, 'Send wishes', icon('chat'), 'atc-v-act')}</div>`).join('')
                : '<span class="atc-v-mute">No one this month</span>') + '</div>'; } },
    'special-offers': { read: c => { const it = c.querySelector('.carousel-item.active') || c, fs = [...it.querySelectorAll('figure')]; if (!fs.length) return null;
            const bell = c.querySelector('.box-widget-title .fa-bell-o'), h = fs.map(f => f.querySelector('.fa-history'));
            return { o: fs.map((f, i) => [...f.querySelectorAll('figcaption small')].map(txt).concat(!!h[i])), fwd: [bell && bell.parentElement, ...fs.map(f => f.querySelector('.Special-widget-Icon img') || f.querySelector('.Special-widget-Icon')), ...h] }; },
        html: d => { const n = d.o.length; return `<div class="atc-v-head"><h3 class="atc-v-t">Special offers</h3>${btn(0, 'Notifications', icon('bell'), 'atc-v-act')}</div><div class="atc-v-offers" role="list">`
            + d.o.map(([a, b, hist], i) => `<div role="listitem" class="atc-v-offer" data-fwd="${1 + i}" title="${esc(a + ' ' + b)}"><i></i><small>${esc(a)}</small><b>${esc(b)}</b>${hist ? btn(1 + n + i, 'History', icon('history'), 'atc-v-act') : ''}</div>`).join('') + '</div>'; } },
    'market-place': { read: c => { const fs = [...c.querySelectorAll('figure.gp-user-vertical-fig')], bs = [...c.querySelectorAll('button.nav-link')]; if (!fs.length) return null;
            return { tabs: tabsOf(bs), m: fs.map(f => [...f.querySelectorAll('figcaption small')].map(txt)), fwd: [...bs, ...fs.map(f => f.querySelector('.fig-pod img'))] }; },
        html: d => `<div class="atc-v-head">${seg(d.tabs, 0, 'is-lg')}</div><div class="atc-v-market">`
            + d.m.map(([k, v], i) => `<div role="button" tabindex="0" data-fwd="${d.tabs.length + i}"><span class="atc-v-ico" style="${tone(i)};clip-path:var(--x-sh-i${i % 6 + 1})">${icon(MK(k))}</span><span>${esc(k)} <b>${esc(v)}</b></span></div>`).join('') + '</div>' },
    events: { read: c => { const bs = [...c.querySelectorAll('button.nav-link')], pane = c.querySelector('.tab-pane.active'); if (!pane) return null;
            const it = pane.querySelector('.carousel-item.active') || pane, vs = [...it.querySelectorAll('.video-container')].slice(0, 3), ctl = carCtl(pane);
            return { tabs: tabsOf(bs), pg: ctl.map(Boolean), v: vs.map(v => [txt(v.querySelector('.likes .fs-10')), txt(v.querySelector('.ratings .fs-10')), (v.querySelector('img') || {}).title || '']),
                fwd: [...bs, ...ctl, ...vs.map(v => v.querySelector('.play-button-overlay'))] }; },
        html: d => { const n = d.tabs.length; return `<div class="atc-v-head"><h3 class="atc-v-t">Events</h3>${seg(d.tabs, 0)}</div><div class="atc-v-events" role="list">`
            + (d.pg[0] ? `<div class="atc-v-ev is-more is-prev" role="button" tabindex="0" aria-label="Previous" data-fwd="${n}" style="${tone(2)}">${icon('next')}</div>` : '')
            + d.v.map(([l, r, t], i) => `<div role="listitem" class="atc-v-ev e${i}" data-fwd="${n + 2 + i}" title="${esc(t)}" style="${tone(i)}">${icon('play')}<span>${esc(l)}${r ? ' · ★' + esc(r) : ''}</span></div>`).join('')
            + (d.pg[1] ? `<div class="atc-v-ev is-more" role="button" tabindex="0" aria-label="Next" data-fwd="${n + 1}" style="${tone(2)}">${icon('next')}</div>` : '') + '</div>'; } }
};
function renderOver() {
    D.querySelectorAll('.box-widget[data-atc-c]').forEach(c => {
        const v = VIEWS[c.dataset.atcC]; if (!v) return;
        let d = null; try { d = v.read(c); } catch (_) {}
        let o = c.querySelector(':scope > .atc-view');
        if (!d) { if (o) { o.remove(); c.classList.remove('atc-over'); } return; }
        const { fwd, tips, ...data } = d, k = JSON.stringify(data);
        if (!o) { o = D.createElement('div'); o.className = 'atc-view'; c.appendChild(o);
            o.addEventListener('click', e => { const t = e.target.closest('[data-fwd]'), f = t && c._atcFwd && c._atcFwd[+t.dataset.fwd]; if (f) { e.preventDefault(); f.click(); } });
            o.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-fwd]')) { e.preventDefault(); e.target.click(); } }); }
        c._atcFwd = fwd || []; c._tips = tips || [];
        if (o.dataset.k !== k) { o.dataset.k = k; o.innerHTML = v.html(data); }
        if (!c.classList.contains('atc-over')) c.classList.add('atc-over');
    });
}
// TOOLTIPS: EGP's hover hints are ngx-popovers on host elements the skin hides. A stand-in marked data-tip="i" shows the
// i-th of its nearest _tips (popover bodies) in the theme's tooltip, on hover or focus, as the host would.
const HOVER = '[popoveronhover]';
// The trigger's <popover-content>: in its table row if it has one (the profile's rows keep each hint in the row, some in
// another cell); else, within its widget, the nearest sibling of the trigger or of an ancestor (templates put it before or
// after); else, wrapped deeper, the next one after the trigger or the last before it.
const popOf = e => { const tr = e && e.closest('tr'), row = tr ? [...tr.querySelectorAll('popover-content')] : [];
    let pc = row.find(p => e.compareDocumentPosition(p) & 4) || row.pop() || null, a = !pc && e && e.parentElement;
    for (let c = e; a && !pc; c = a, a = a.parentElement) { const ks = [...a.children], at = ks.indexOf(c), ps = ks.filter(k => k.tagName === 'POPOVER-CONTENT');
        if (ps.length) pc = ps.sort((x, y) => Math.abs(ks.indexOf(x) - at) - Math.abs(ks.indexOf(y) - at))[0]; else if (a.tagName.includes('-')) break; }
    if (!pc && a) { const all = [...a.querySelectorAll('popover-content')]; pc = all.find(p => e.compareDocumentPosition(p) & 4) || all.reverse().find(p => e.compareDocumentPosition(p) & 2); }
    return pc && pc.querySelector('.popover-content'); };
// A source is a popover body (its nodes are copied), a string (a host title), or live: { host, find } for a hint EGP renders
// only while its host is hovered (Spotlight's Acknowledgement): the host gets mouseenter, find() is read once Angular has
// drawn it (in the hidden host card), and mouseleave on hide.
let tipEl = null, tipAt = null, tipLive = null;
function tipPut(el, nodes) {
    if (!tipEl) { tipEl = D.createElement('div'); tipEl.className = 'atc-tip'; tipEl.id = 'atc-tip'; tipEl.setAttribute('role', 'tooltip'); D.body.appendChild(tipEl); }
    tipEl.replaceChildren(...nodes); tipEl.hidden = false; el.setAttribute('aria-describedby', 'atc-tip');
    const r = el.getBoundingClientRect(), t = tipEl.getBoundingClientRect(), up = r.top - t.height - 8 >= 8;
    tipEl.style.left = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2)) + 'px';
    tipEl.style.top = Math.max(8, up ? r.top - t.height - 8 : Math.min(r.bottom + 8, innerHeight - t.height - 8)) + 'px';
}
function tipShow(el) {
    let src = null; for (let a = el; a && !src; a = a.parentElement) if (a._tips) src = a._tips[+el.dataset.tip];
    if (!src) return; if (tipAt) tipHide(); tipAt = el;
    if (typeof src === 'string') { if (src.trim()) tipPut(el, [D.createTextNode(src)]); return; }
    if (!src.host) { if (src.textContent.trim()) tipPut(el, [...src.childNodes].map(n => n.cloneNode(true))); return; }
    tipLive = src; src.host.dispatchEvent(new MouseEvent('mouseenter'));
    let n = 0; const poll = () => { if (tipAt !== el) return; const b = src.find(); if (b && b.textContent.trim()) tipPut(el, [...b.childNodes].map(x => x.cloneNode(true))); else if (++n < 20) setTimeout(poll, 25); };
    poll();
}
function tipHide() {
    if (tipLive) { tipLive.host.dispatchEvent(new MouseEvent('mouseleave')); tipLive = null; }
    if (tipAt) tipAt.removeAttribute('aria-describedby'); tipAt = null; if (tipEl) tipEl.hidden = true;
}
const tipOf = e => e.target.closest && e.target.closest('[data-tip]');
D.addEventListener('mouseover', e => { const el = tipOf(e); if (el && el !== tipAt) tipShow(el); });
D.addEventListener('mouseout', e => { if (tipAt && !(e.relatedTarget && tipAt.contains(e.relatedTarget))) tipHide(); });
D.addEventListener('focusin', e => { const el = tipOf(e); if (el) tipShow(el); });
D.addEventListener('focusout', tipHide);
D.addEventListener('keydown', e => { if (e.key === 'Escape') tipHide(); });
addEventListener('scroll', tipHide, true);
// PROFILE DETAILS: the host's label/value table becomes the design's 4-column grid (label over value), with the
// check-in row folded in. The host rows stay, hidden; links forward, hover hints show in the tooltip.
function mountProfileGrid() {
    const w = D.querySelector('app-personal-info-widget'), t = w && w.querySelector('table.emp-data-info'); if (!t) return;
    const cells = [];
    t.querySelectorAll('tr').forEach(tr => { const td = [...tr.cells];
        for (let i = 0; i < td.length; i++) { const l = txt(td[i]), a = td[i].querySelector('a');
            if (/:$/.test(l) && td[i + 1]) { const v = txt(td[i + 1]); if (v) cells.push([l.slice(0, -1).replace('Insurance', 'Ins.'), v, td[i + 1].querySelector('a'), td[i + 1].querySelector(HOVER)]); i++; }
            else if (a && l) cells.push([l.split(' ')[0], l.split(' ').slice(1).join(' ') + ' ↗', a, td[i].querySelector(HOVER)]); } });
    const tc = w.querySelector('.time-check'); if (tc && !/Actual Time/.test(tc.textContent)) tc.querySelectorAll('small').forEach(e => { const m = /^([^:]+):\s*(.+)$/.exec(txt(e)); if (m) cells.push([m[1], m[2], null, e.querySelector(HOVER)]); });
    if (!cells.length) return;
    const tips = cells.map(c => c[3] && popOf(c[3])), k = JSON.stringify(cells.map((c, i) => [c[0], c[1], !!tips[i]]));
    let g = w.querySelector('.atc-pgrid'), host = t.closest('.row');
    if (!g) { g = D.createElement('div'); g.className = 'atc-pgrid'; host.after(g);
        g.addEventListener('click', e => { const b = e.target.closest('[data-fwd]'), f = b && g._fwd[+b.dataset.fwd]; if (f) { e.preventDefault(); f.click(); } }); }
    g._fwd = cells.map(c => c[2]); g._tips = tips;
    if (g.dataset.k !== k) { g.dataset.k = k; g.innerHTML = cells.map(([l, v, a], i) => `<div><span>${esc(l)}</span><b${a ? ` data-fwd="${i}"` : ''}${tips[i] ? ` data-tip="${i}" tabindex="0"` : ''}>${esc(v)}</b></div>`).join(''); }
    if (!host.classList.contains('atc-hide')) host.classList.add('atc-hide');
    if (tc && !/Actual Time/.test(tc.textContent) && !tc.classList.contains('atc-hide')) tc.classList.add('atc-hide');
}
// PROFILE: Employee Status as a chip under the name (the host keeps it in its details table).
function mountProfileChip() {
    const fc = D.querySelector('app-personal-info-widget figcaption'), z = D.querySelector('app-personal-info-widget [class*="zone-"]'); if (!fc || !z) return;
    let c = fc.querySelector('.atc-pchip');
    if (!c) { c = D.createElement('span'); c.innerHTML = icon('verified') + '<span></span>'; const h = fc.querySelector('h5'); if (h) h.after(c); else fc.prepend(c); }
    const z2 = /zone-red/.test(z.className) ? ' is-danger' : /zone-(yellow|orange|amber)/.test(z.className) ? ' is-tense' : '';
    cls(c, 'atc-pchip' + z2); put(c.lastChild, z.textContent.trim());
    const j = fc.querySelector(':scope > small.mt-1'), m = j && /(\d{2})\/\d{2}\/\d{2}(\d{2})/.exec(j.textContent);
    if (m) { let sc = fc.querySelector('.atc-since'); if (!sc) { sc = D.createElement('span'); sc.className = 'atc-since'; j.before(sc); } put(sc, 'Since ' + m[1] + '/' + m[2]); if (!j.classList.contains('atc-hide')) j.classList.add('atc-hide'); }
    const row = z.closest('tr') || z.closest('p'); if (row && !row.classList.contains('atc-hide')) row.classList.add('atc-hide');
    const tp = row && row.querySelector(HOVER), pb = tp && popOf(tp); c._tips = [pb];
    if (!!pb !== c.hasAttribute('data-tip')) { if (pb) { c.dataset.tip = '0'; c.tabIndex = 0; } else { c.removeAttribute('data-tip'); c.removeAttribute('tabindex'); } }
}
// DECOR (Timeline): small additions to cards restyled in place (their hover popovers stay): the co-worker count,
// the empty-team tile, Health's icon tiles.
const HICO = [['height', 'ruler'], ['weight', 'weight'], ['pressure', 'heart'], ['bmi', 'gauge']];
// USA zone clocks: EGP's are timeanddate.com iframes (a white page of their own, out of CSS reach) keyed by city id;
// ours show the same zones, written only when the minute changes.
const USA_TZ = { 137: 'America/Los_Angeles', 80: 'America/Denver', 64: 'America/Chicago', 173: 'America/New_York' }, USA_ORDER = Object.values(USA_TZ), TZF = {};
const zclock = tz => (TZF[tz] || (TZF[tz] = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz, timeZoneName: 'short' }))).format(new Date());
function mountDecor() {
    D.querySelectorAll('.atc-c-usa .box-widget-title small').forEach((sm, i) => { const f = sm.querySelector('iframe'); if (!f) return;
        const tz = USA_TZ[(/\/n(\d+)\//.exec(f.getAttribute('src') || '') || [])[1]] || USA_ORDER[i]; if (!tz) return;
        let c = sm.querySelector('.atc-clk'); if (!c) { c = D.createElement('span'); c.className = 'atc-clk'; sm.appendChild(c); }
        put(c, zclock(tz)); });
    const cw = D.querySelector('.atc-c-co-workers');
    if (cw) {
        const t = cw.querySelector('.box-widget-title');
        if (t) { let s = t.querySelector('.atc-n'); if (!s) { s = D.createElement('span'); s.className = 'atc-n'; t.appendChild(s); } put(s, String(cw.querySelectorAll('li.team-member').length)); }
        const p = [...cw.querySelectorAll('p')].find(e => /no team assigned/i.test(e.textContent)), dc = cw.querySelector('.atc-deco');
        if (p && !dc) p.insertAdjacentHTML('beforebegin', `<div class="atc-deco atc-v-empty is-col">${ico('group')}<b>No team assigned yet</b></div>`);
        else if (!p && dc) dc.remove();
        if (p && !p.classList.contains('atc-hide')) p.classList.add('atc-hide');
    }
    D.querySelectorAll('app-health-widget li').forEach((li, j) => { if (li.querySelector('.atc-hico')) return;
        const k = txt(li.querySelector('span.d-block')).toLowerCase(), h = HICO.find(([w]) => k.includes(w));
        li.insertAdjacentHTML('afterbegin', `<span class="atc-hico" style="${tone(j)};clip-path:var(--x-sh-i${(j + 1) % 6 + 1})">${icon(h ? h[1] : 'heart')}</span>`); });
}
// ATTENDANCE (Attendance v2): the bento over the host's four groups, the legend as filter chips with counts, row tags
// for the table's markers and chips, and panel | table columns while the panel is the 640px summary (game mode off).
// The host nodes stay; the shell adds data-atc-* tags and its own elements.
const BI = { login: ['i1', 1], logout: ['i2', 2], timer: ['i3', 3], rise: ['i4', 2], moon: ['i6', 2], hour: ['i5', 3], beach: ['i2', 3], busy: ['i1', 2], sched: ['i3', 2], home: ['i4', 3], office: ['i1', 1] };
const BT = [null, ['var(--x-fill)', 'var(--x-on-fill)'], TONE[0], TONE[1]];
const bIcon = (k, g) => /check-in/.test(k) ? (/avg/.test(k) ? 'rise' : 'login') : /check-out/.test(k) ? (/avg/.test(k) ? 'moon' : 'logout') : /total/.test(k) ? 'timer'
    : /working/.test(k) ? (/month/.test(g) ? 'sched' : 'hour') : /leave/.test(k) ? 'beach' : /absent/.test(k) ? 'busy' : /home/.test(k) ? 'home' : /office/.test(k) ? 'office' : 'sched';
const sentence = t => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const md = s => { const m = /^(\d{1,2})\/(\d{1,2})\/\d{4}$/.exec(s); return m ? MON[+m[1] - 1] + ' ' + +m[2] : s; };
// Legend chips: filter key (a row's data-atc-t token), label, marker colour and shape.
const LG = [['', 'All', MSC('on-surface-variant'), 'circle(50%)'], ['wfh', 'Work from home', MSC('tertiary'), 'var(--x-sh-i3)'], ['ok', 'Approved extra hours', 'var(--x-ok)', 'var(--x-sh-i2)'], ['bad', 'Short / missing', MSC('error'), 'var(--x-sh-i5)']];
function tagRow(tr) {
    const td = [...tr.cells], v = i => td[i] ? txt(td[i]) : '', t = [], lv = tr.classList.contains('bg-danger') ? 'absent' : tr.classList.contains('bg-success') ? 'leave' : '';
    let k = 'normal';
    if (!lv && td.length < 3) k = 'none';
    else if (!lv && td[0].colSpan >= 4) k = 'total';
    else {
        const m = lv && (td.find(c => c.colSpan >= 5) || td[td.length - 1]);
        if (m) { // leave / absent: a chip before the host's "Type - Status [ Reason ]"; a reason repeating the type is dropped
            k = lv; if (k === 'absent') t.push('bad');
            const b = m.querySelector('b'), sp = b ? b.querySelectorAll('span') : [], type = b && b.firstChild && b.firstChild.nodeType === 3 ? b.firstChild.textContent.trim() : '';
            if (sp.length > 1 && txt(sp[sp.length - 1]).replace(/[[\]]/g, '').trim().toLowerCase() === type.toLowerCase()) m.dataset.atcSame = '1';
            if (!m.querySelector('.atc-lchip')) m.insertAdjacentHTML('afterbegin', `<span class="atc-lchip is-${k}${k === 'leave' && m.classList.contains('text-danger') ? ' is-pending' : ''}">${icon(k === 'leave' ? 'beach' : 'busy')}${k === 'leave' ? 'Leave' : 'Absent'}</span>`);
        } else { // missing check-in/out comes from the server as text-danger on the first cells
            const bad = td.slice(0, 5).some(c => c.classList.contains('text-danger'));
            if (td[0].classList.contains('set-purple')) t.push('wfh');
            if (bad) t.push('bad');
            if (/[1-9]/.test(v(7))) { t.push('ok'); td[7].dataset.atcChip = 'ok'; }
            if (bad && v(5)) td[5].dataset.atcChip = 'bad';
            if (td[4]) td[4].dataset.atcIo = /out/i.test(v(4)) ? 'out' : 'in';
            k = bad ? 'bad' : t.includes('wfh') ? 'wfh' : 'normal';
        }
    }
    tr.dataset.atcT = t.join(' '); tr.dataset.atcK = k;
}
const bentoHTML = gs => gs.map((g, gi) => `<section class="atc-bg${gi ? '' : ' is-hero'}" aria-label="${esc(g.title)}"><div class="atc-v-head"><h3 class="atc-v-t">${esc(g.title)}</h3><span class="atc-bg-n">${esc(g.note)}</span></div>`
    + `<div class="atc-bg-tiles" style="grid-template-columns:repeat(${g.tiles.length},minmax(min-content,1fr))">` + g.tiles.map(t => { const [sh, tn] = BI[t.i];
        return `<div class="atc-bt"><div class="atc-bt-h"><span class="atc-v-ico" style="clip-path:var(--x-sh-${sh});background:${BT[tn][0]};color:${BT[tn][1]}">${icon(t.i)}</span><span class="atc-bt-d ${t.dc}">${esc(t.d)}</span></div>`
            + `<span class="atc-bt-v">${esc(t.v)}<small>${esc(t.u)}</small></span><span class="atc-bt-k">${esc(t.k)}</span></div>`; }).join('') + '</div>'
    + (g.wave ? `<div class="atc-bg-wave"><div class="atc-wv is-thick is-live" role="progressbar" aria-label="Office share of hours" aria-valuenow="${g.wave[0]}" style="--wp:${g.wave[0] / 100}"><div class="atc-wv-a"></div><div class="atc-wv-t"></div><div class="atc-wv-s"></div></div>`
        + `<div class="atc-bg-wl"><span>Office ${g.wave[0]}%</span><span>Home ${g.wave[1]}%</span></div></div>` : '') + '</section>').join('');
function mountAtt() {
    const wrap = D.querySelector('#attendence-record-tab .attendance-details-wrapper'), inner = wrap && wrap.querySelector('.attendence-inner'); if (!inner) return;
    const cols = [...inner.querySelectorAll(':scope > .row > [class*=col-]')].filter(c => c.querySelector('.attendence-outer'));
    if (cols.length) {
        const row = cols[0].parentElement, shiftH = ATC.shift() / 3600;
        const groups = cols.map(c => {
            const h = txt(c.querySelector('h6')), m = /^(.*?)\s*\((.*)\)\s*$/.exec(h), title = m ? m[1] : h, g = title.toLowerCase();
            const note = m ? m[2] : /30 days/.test(g) ? 'average' : /month/.test(g) ? MON[new Date().getMonth()] : /percent/.test(g) ? 'MTD' : '';
            const tiles = [...c.querySelectorAll('.attendence-box')].map(b => {
                const k = txt(b.querySelector('small')), kl = k.toLowerCase(), s = txt(b.querySelector('strong')), p = /^([\d.:]+)\s*(AM|PM|%)?$/i.exec(s), i = bIcon(kl, g);
                const v = p ? p[1] : s, u = p && p[2] ? p[2].toUpperCase() : p && /hour|hrs|working/.test(kl) ? 'h' : '';
                let d = '', dc = '';
                if (i === 'timer' || i === 'sched') { const x = parseFloat(v) - shiftH; if (shiftH && isFinite(x) && Math.abs(x) >= .05) { d = (x > 0 ? '+' : '−') + Math.round(Math.abs(x) * 10) / 10 + 'h'; dc = x > 0 ? 'is-ok' : 'is-tense'; } }
                if (i === 'busy' && v === '0') { d = '✓'; dc = 'is-ok'; }
                return { k: sentence(k).replace(/ hrs$/, ''), v, u, i, d, dc };
            });
            const pct = i => { const t = tiles.find(x => x.i === i); return t ? Math.round(parseFloat(t.v)) || 0 : 0; };
            return { title: sentence(title), note, tiles, wave: /percent/.test(g) ? [pct('office'), pct('home')] : null };
        });
        let b = wrap.querySelector('.atc-bento'); if (!b) { b = D.createElement('div'); b.className = 'atc-bento'; }
        if (b.nextElementSibling !== row) row.before(b);
        const k = JSON.stringify(groups); if (b.dataset.k !== k) { b.dataset.k = k; b.innerHTML = bentoHTML(groups); }
        cols.forEach(c => c.classList.contains('atc-hide') || c.classList.add('atc-hide'));
    }
    navIco();
    const si = inner.querySelector('.custom-search-input'), ph = 'Search date, day or status'; if (si && si.placeholder !== ph) { if (!('atcPh' in si.dataset)) si.dataset.atcPh = si.placeholder; si.placeholder = ph; }
    const tbl = wrap.querySelector('.main-attendance-table'), tb = tbl && tbl.querySelector('tbody');
    if (tb) for (const tr of tb.rows) if (!tr.dataset.atcK) tagRow(tr);
    const lh = inner.querySelector('.attendence-legends');
    if (lh && tb) {
        lh.querySelectorAll('ul > li').forEach(li => { if (li.querySelector('button')) { if (!li.dataset.atcXl) li.dataset.atcXl = '1'; } else if (!li.classList.contains('atc-hide')) li.classList.add('atc-hide'); });
        const rows = [...tb.rows].filter(r => r.dataset.atcK && !/^(total|none)$/.test(r.dataset.atcK)), f = tbl.dataset.atcF || '';
        const n = LG.map(([key]) => key ? rows.filter(r => (' ' + r.dataset.atcT + ' ').includes(' ' + key + ' ')).length : rows.length);
        const ds = rows.map(r => r.cells[1] ? txt(r.cells[1]) : '').filter(s => /\d\/\d/.test(s));
        const meta = rows.length + ' records' + (ds.length ? ' · ' + md(ds[0]) + ' – ' + md(ds[ds.length - 1]) : '');
        let lg = lh.querySelector('.atc-legend');
        if (!lg) { lg = D.createElement('div'); lg.className = 'atc-legend'; lg.setAttribute('role', 'group'); lg.setAttribute('aria-label', 'Filter rows'); lh.prepend(lg);
            const pick = e => { const c = e.target.closest('[data-f]'), t = c && D.querySelector('#attendence-record-tab .main-attendance-table'); if (t) { e.preventDefault(); t.dataset.atcF = c.dataset.f; mountAtt(); } };
            lg.addEventListener('click', pick); lg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') pick(e); }); }
        const k = JSON.stringify([f, n, meta]);
        if (lg.dataset.k !== k) { lg.dataset.k = k; lg.innerHTML = LG.map(([key, t, c, sh], i) => `<span role="button" tabindex="0" aria-pressed="${f === key}" class="atc-lg${f === key ? ' is-on' : ''}" data-f="${key}"><i style="background:${c};clip-path:${sh}"></i>${t}<b>${n[i]}</b></span>`).join('')
            + `<span class="atc-lg-meta">${esc(meta)}</span>`; }
    }
    const pn = D.getElementById('total-time-summary'), two = !!(pn && pn.classList.contains('game-mode-off') && wrap.contains(pn));
    if (wrap.classList.contains('atc-2col') !== two) wrap.classList.toggle('atc-2col', two);
}
// LEAVE RECORD (design: Leave Record v2), the PK offices' block: header, Balance rings and the month's counts drawn from the host's
// tiles; its filter row stays, as a toolbar card; the list drawn from the host table, filtered by status chips. Every link and
// button clicks the host's own, so its modals open as before. The host nodes stay, hidden.
const LR_TYPE = [[/casual/i, 'beach', '2'], [/short/i, 'timer', 'low'], [/medic|sick/i, 'heart', 'home'], [/trip|business/i, 'work', 'home'], [/comp/i, 'swap', 'ok'], [/./, 'event', '3']];
const LR_CNT = [[/absent/i, 'Absents', 'absent', 'danger'], [/unpaid/i, 'Unpaid', 'unpaid', 'tense'], [/paid/i, 'Paid', 'paid', 'ok'], [/unapproved/i, 'Unapproved', 'hour', 'void'],
    [/short/i, 'Short leave', 'timer', 'low'], [/trip|business/i, 'Business trip', 'work', 'home'], [/comp/i, 'Compensatory', 'swap', 'ok'], [/total/i, 'Total', 'sigma', 'fill']];
const LR_CHIP = [['', 'All', OSV], ['ok', 'Approved', 'var(--x-ok)'], ['tense', 'Pending', 'var(--x-tense)'], ['danger', 'Rejected', 'var(--x-danger)']];
const LR_RING = ['var(--x-fill)', 'var(--x-home)', 'var(--x-low)', 'var(--x-ok)'];
const lrKind = s => /reject/i.test(s) ? 'danger' : /^(approved|confirmed by gm)$/i.test(s) ? 'ok' : 'tense';
const lrDay = (s, y) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s || ''); if (!m) return s || ''; const d = new Date(+m[3], m[1] - 1, +m[2]);
    return y ? d.getDate() + ' ' + MON[d.getMonth()] + ' ' + m[3] : 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')[d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()]; };
const tipA = i => i >= 0 ? ` data-tip="${i}" tabindex="0"` : '';
const lrTopHTML = d => `<div class="atc-lr-h"><div><h2>Leave record</h2><p>${esc(d.sub)}</p></div><div class="atc-lr-acts">`
    + d.acts.map(([i, l, ic, p]) => `<button type="button" class="atc-lr-btn${p ? ' is-fill' : ''}" data-fwd="${i}">${icon(ic)}${esc(l)}</button>`).join('') + '</div></div>'
    + '<div class="atc-lr-bento"><section class="atc-bg is-hero atc-lr-bal" aria-label="Balance"><div class="atc-lr-gh"><h3>Balance</h3><span>Days left this cycle</span></div><div class="atc-lr-rings">'
    + d.bk.map(b => `<div class="atc-lr-rt"><b>${esc(b.k)}</b><div class="atc-lr-ring" role="img" aria-label="${esc(b.k)}: ${esc(b.left)} left, ${esc(b.used)} of ${esc(b.total)} used"${tipA(b.tl)}>`
        + `<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="t" cx="50" cy="50" r="40"/>${b.dash ? `<circle class="a" cx="50" cy="50" r="40" style="stroke:${b.c};stroke-dasharray:${b.dash} 251.33"/>` : ''}</svg>`
        + `<span><b>${esc(b.left)}</b><i>left</i></span></div><div class="atc-lr-use"><span${tipA(b.tu)}>Used <b>${esc(b.used)}</b></span><span${tipA(b.tt)}>of <b>${esc(b.total)}</b></span></div>`
        + (b.more >= 0 ? `<button type="button" class="atc-lr-link" data-fwd="${b.more}">Dates and reasons</button>` : '') + '</div>').join('')
    + '</div></section><section class="atc-bg atc-lr-mon" aria-label="This month"><div class="atc-lr-gh"><h3>This month</h3><span>Days and hours</span></div><div class="atc-lr-cnt">'
    + d.cnt.map(c => `<div class="atc-lr-ct${c.k === 'fill' ? ' is-total' : ''}"><div class="atc-lr-ct-h"><span class="atc-v-ico k-${c.k}" style="clip-path:var(--x-sh-i${c.sh})">${icon(c.ic)}</span>`
        + (c.v >= 0 ? `<button type="button" class="atc-lr-view" data-fwd="${c.v}" aria-label="Absent dates">View</button>` : '') + `</div><b>${esc(c.n)}</b><span>${esc(c.l)}</span></div>`).join('') + '</div></section></div>';
const lrIB = (x, l, ic, c = '') => x ? `<button type="button" class="atc-lr-ib${c}" aria-label="${l}" data-fwd="${x[0]}"${x[1] ? ' disabled' : ''}>${icon(ic)}</button>` : '';
const lrListHTML = d => '<div class="atc-lr-tbl" role="table" aria-label="Leaves"><div class="atc-lr-g is-h" role="row">'
    + ['Dates', 'Type', 'Duration', 'Reason', 'Status', 'HR remarks', 'Modified', 'Actions'].map(h => `<div role="columnheader">${h}</div>`).join('') + '</div>'
    + (d.rows.length ? d.rows.map(r => `<div class="atc-lr-g is-r" role="row"><div role="cell">${r.fd >= 0 ? `<button type="button" class="atc-lr-d" data-fwd="${r.fd}" aria-label="Day-by-day details, ${esc(r.from)}">${esc(r.from)}</button>` : `<b>${esc(r.from)}</b>`}`
        + `${r.to ? `<span class="atc-lr-sub">${esc(r.to)}</span>` : ''}</div><div role="cell"><span class="atc-lr-ty"><span class="atc-v-ico k-${r.tk}" style="clip-path:var(--x-sh-i${r.sh})">${icon(r.ic)}</span>${esc(r.type)}</span></div>`
        + `<div role="cell" class="atc-lr-num">${esc(r.dur)}</div><div role="cell">${esc(r.reason)}</div><div role="cell"><span class="atc-lr-st k-${r.k}">${esc(r.st)}</span></div>`
        + `<div role="cell" class="atc-lr-sub">${esc(r.hr)}</div><div role="cell"><span class="atc-lr-by">${esc(r.by)}</span><span class="atc-lr-sub">${esc(r.on)}</span></div>`
        + `<div role="cell">${lrIB(r.ue, 'Edit leave', 'edit')}${lrIB(r.de, 'Delete leave', 'del', ' is-del')}</div></div>`).join('')
    : `<div class="atc-lr-empty" role="row"><span class="atc-v-ico" aria-hidden="true">${icon('event')}</span><b>${d.any ? 'No leave with this status' : 'No leave in this range'}</b>`
        + `<span>${d.any ? 'Pick another status chip.' : 'Try another status or date range, or request time off.'}</span></div>`) + '</div>';
let lrF = '';
// One click handler per view part: a status chip sets the filter; [data-fwd=i] clicks the part's i-th host element.
const lrOn = el => { if (el._atcB) return; el._atcB = 1; el.addEventListener('click', e => { const c = e.target.closest('[data-f]');
    if (c) { lrF = c.dataset.f; safe('lr', mountLeave); return; } const b = e.target.closest('[data-fwd]'), f = b && el._atcFwd && el._atcFwd[+b.dataset.fwd]; if (f && !b.disabled) { e.preventDefault(); f.click(); } }); };
const lrPart = (cls, at) => { let e = at.parentElement.querySelector(':scope > .' + cls); if (!e) { e = D.createElement('div'); e.className = cls; lrOn(e); } if (at.previousElementSibling !== e) at.before(e); return e; };
const lrPut = (e, d, html, fwd, tips) => { e._atcFwd = fwd; e._tips = tips; const k = JSON.stringify(d); if (e.dataset.k !== k) { e.dataset.k = k; e.innerHTML = html(d); } };
function navIco() { D.querySelectorAll('.side-nav-tab li > a').forEach(a => { const k = /leave/i.test(a.textContent) ? 'busy' : /attend/i.test(a.textContent) ? 'event' : ''; if (k && a.dataset.atcIco !== k) a.dataset.atcIco = k; }); }
function mountLeave() {
    const wrap = D.querySelector('#leave-record-tab .attendance-details-wrapper'), inner = wrap && wrap.querySelector('.attendence-inner'); if (!inner) return;
    const boxes = inner.querySelector(':scope > .leave-record-boxes'), head = inner.querySelector(':scope > .justify-content-between'), list = inner.querySelector(':scope > div > .emp-list-table');
    if (!boxes || !head || !list) return; navIco();
    const title = head.previousElementSibling, tools = boxes.nextElementSibling, lw = list.parentElement;
    let fwd = [], tips = []; const F = e => e ? fwd.push(e) - 1 : -1, T = e => e && e.textContent.trim() ? tips.push(e) - 1 : -1;
    const acts = [...head.querySelectorAll('button')].map(b => { const s = txt(b), rq = /request/i.test(s);
        return [F(b), rq ? 'Request time off' : /off ?day/i.test(s) ? 'Add off day' : /policy/i.test(s) ? 'Leave policy' : s, rq ? 'add' : /off ?day/i.test(s) ? 'event' : /policy/i.test(s) ? 'book' : 'next', rq]; }).sort((a, b) => a[3] - b[3]);
    const bk = [...boxes.querySelectorAll('.new-attendence-box')].map((b, i) => { const v = {}, p = {};
        b.querySelectorAll('.attendence-text .d-flex').forEach(r => { const s = r.querySelectorAll('small'); if (s.length > 1) { const k = txt(s[0]).toLowerCase(); v[k] = txt(s[s.length - 1]); p[k] = r.querySelector('.popover-content'); } });
        const used = parseFloat(v.used) || 0, total = parseFloat(v.total) || 0;
        return { k: sentence(txt(b.querySelector('small')).replace(/\s*leaves?$/i, '')), used: v.used || '0', total: v.total || '0', left: v.left || '0', c: LR_RING[i % 4], dash: total > 0 ? (251.33 * Math.min(1, used / total)).toFixed(1) : 0,
            tl: T(p.left), tu: T(p.used), tt: T(p.total), more: F([...b.querySelectorAll('a')].find(a => /dates|reason/i.test(a.textContent))) }; });
    const cnt = [...boxes.querySelectorAll('.attendence-box')].map((b, i) => { const s = txt(b.querySelector('small')), m = LR_CNT.find(([re]) => re.test(s)) || [0, s, 'event', 'tense'];
        return { l: m[1], ic: m[2], k: m[3], n: txt(b.querySelector('strong')), sh: i % 6 + 1, v: F(b.querySelector('strong a')) }; });
    lrPut(lrPart('atc-lr-top', title || head), { sub: txt(head.querySelector('h6')), acts, bk, cnt }, lrTopHTML, fwd, tips);
    [title, head, boxes].forEach(e => e && !e.classList.contains('atc-hide') && e.classList.add('atc-hide'));
    if (tools && tools.querySelector('.form-floating-label') && tools.dataset.atcLr !== 'tools') tools.dataset.atcLr = 'tools';
    if (lw.dataset.atcLr !== 'list') lw.dataset.atcLr = 'list';
    const si = lw.querySelector('.custom-search-input'), ph = 'Search leaves'; if (si && si.placeholder !== ph) { if (!('atcPh' in si.dataset)) si.dataset.atcPh = si.placeholder; si.placeholder = ph; }
    // The list: cells found by their header, so a column EGP adds or moves is no matter.
    fwd = []; tips = [];
    const hd = [...list.querySelectorAll('thead th')].map(th => txt(th).toLowerCase()), col = (tr, re) => { const i = hd.findIndex(h => re.test(h)); return i < 0 ? null : tr.cells[i]; };
    const all = [...list.querySelectorAll('tbody tr')].filter(tr => tr.cells.length > 3).map((tr, i) => {
        const c = re => col(tr, re), from = txt(c(/from/)), to = txt(c(/date to/)), type = txt(c(/type/)), st = txt(c(/status/)), t = LR_TYPE.find(([re]) => re.test(type));
        const ub = (c(/update|edit/) || tr).querySelector('button'), db = (c(/delete/) || tr).querySelector('button');
        return { from: lrDay(from), to: to && to !== from ? 'to ' + lrDay(to) : '', type, ic: t[1], tk: t[2], sh: i % 6 + 1, dur: txt(c(/days|hours/)).toLowerCase(), reason: txt(c(/reason/)), st, k: lrKind(st),
            hr: txt(c(/hr/)), by: txt(c(/modified by/)), on: lrDay(txt(c(/modified date/)), 1), fd: F((c(/from/) || tr).querySelector('a')),
            ue: ub && c(/update|edit/) ? [F(ub), ub.disabled] : null, de: db && c(/delete/) ? [F(db), db.disabled] : null }; });
    const rows = all.filter(r => !lrF || r.k === lrF), lh = lrPart('atc-lr-lh', lw.querySelector(':scope > .row') || list);
    const chips = LR_CHIP.map(([k, l, c]) => [k, l, c, all.filter(r => !k || r.k === k).length]);
    lrPut(lh, { f: lrF, n: all.length, chips }, d => `<h3>Leaves</h3><span class="atc-lr-n">${d.n}</span><div class="atc-lr-chips" role="group" aria-label="Filter by status">`
        + d.chips.map(([k, l, c, n], i) => `<button type="button" class="atc-lg${d.f === k ? ' is-on' : ''}" aria-pressed="${d.f === k}" data-f="${k}"><i style="background:${c};clip-path:var(--x-sh-i${i + 1})"></i>${l}<b>${n}</b></button>`).join('') + '</div>', [], []);
    lrPut(lrPart('atc-lr-list', list), { rows, any: all.length > 0 }, lrListHTML, fwd, tips);
    if (!list.classList.contains('atc-hide')) list.classList.add('atc-hide');
}
// COLUMNS (Timeline): Careers and eGP Knowledge split their row 6/6 (EGP: 7/5); unskin() puts EGP's back.
const COLS = [['app-career-widget', 'col-md-7', 'col-md-6'], ['do-you-know-on-egp-widget', 'col-md-5', 'col-md-6']];
function mountCols() {
    COLS.forEach(([t, a, b]) => { const c = D.querySelector(t)?.parentElement; if (c && c.classList.contains(a)) { c.classList.replace(a, b); c.dataset.atcCol = a + ' ' + b; } });
}
function markPrayer() {
    const cols = D.querySelectorAll('.prayer-col'); if (!cols.length) return;
    const d = new Date(), now = d.getHours() * 60 + d.getMinutes(), fri = d.getDay() === 5;
    let next = null, at = Infinity, fajr = null;
    cols.forEach(c => { const k = (c.children[0]?.textContent || '').trim().charAt(0).toUpperCase(), m = /(\d{1,2}):(\d{2})/.exec(c.children[1]?.textContent || '');
        if (!m || (k === 'J' && !fri) || (k === 'Z' && fri)) return;
        const t = (+m[1] % 12 + (k === 'F' ? 0 : 12)) * 60 + +m[2]; if (k === 'F') fajr = c;
        if (t >= now && t < at) { at = t; next = c; } });
    next = next || fajr;
    cols.forEach(c => { if (c.classList.contains('atc-now') !== (c === next)) c.classList.toggle('atc-now', c === next); });
}
const MOOD = { live: '😊', over: '🤩', out: '😌', none: '😴', wait: '😶', error: '😶' };
// FLOAT (the chip's, under a widget without ATC.float): an always-on-top Document PiP row as the widget draws it: the
// face (it closes the window), the countdown, a label and the shift rail; colours re-read from the tokens every second.
const FLOAT_CSS = `html,body{margin:0;height:100%;overflow:hidden}body{background:var(--sc);color:var(--os);font:400 13px var(--fn),system-ui,sans-serif}
main{height:100%;box-sizing:border-box;padding:0 max(6px,4vw);display:flex;align-items:center;justify-content:center;gap:max(6px,3vw)}
.mood{width:clamp(24px,58vh,48px);aspect-ratio:1;flex:none;border:0;padding:0;border-radius:50%;display:grid;place-items:center;font-size:clamp(14px,34vh,28px);color:var(--os);background:color-mix(in srgb,var(--pr) 16%,transparent);cursor:pointer}
.mood:hover{background:color-mix(in srgb,var(--pr) 28%,transparent)}.txt{min-width:0;display:flex;flex-direction:column;gap:2px}
.time{font:700 clamp(18px,min(11.5vw,42vh),44px)/1 var(--fn),system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}
.label{font-size:clamp(8px,min(3.2vw,12vh),11px);font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--osv);white-space:nowrap}
.quiet .label{font-size:clamp(10px,min(4.8vw,15vh),13px);font-weight:500;letter-spacing:0;text-transform:none}
.rail{width:max(6px,1.6vw);height:clamp(24px,62vh,72px);flex:none;border-radius:99px;background:var(--tr);display:flex;align-items:flex-end;overflow:hidden}.rail i{width:100%;background:var(--pr);transition:height .6s ease}
@media (max-width:230px){.label{display:none}}@media (max-width:170px){.rail{display:none}}`;
let fw = null;
async function floatWin() {
    if (fw && !fw.closed) return fw.close();
    try {
        const w = fw = await documentPictureInPicture.requestWindow({ width: 240, height: 80 }), d = w.document, q = x => d.querySelector(x), fl = D.getElementById('atc-x-fonts');
        d.title = 'Time left in shift';
        d.head.innerHTML = `<meta name="color-scheme" content="light dark">${fl ? `<link rel="stylesheet" href="${esc(fl.href)}">` : ''}<style>${FLOAT_CSS}</style>`;
        d.body.innerHTML = '<main><button type="button" class="mood" title="Close the floating window" aria-label="Close the floating window"></button><span class="txt"><span class="time"></span><span class="label"></span></span><span class="rail" role="progressbar" aria-label="Shift progress"><i></i></span></main>';
        q('.mood').onclick = () => w.close();
        const tick = () => { const { st, act, left, shift } = times(), cs = getComputedStyle(H), v = n => cs.getPropertyValue(n), b = d.body;
            [['sc', '--md-sys-color-surface-container'], ['os', '--md-sys-color-on-surface'], ['osv', '--md-sys-color-on-surface-variant'], ['pr', '--md-sys-color-primary'], ['tr', '--x-track'], ['fn', '--x-font-num']]
                .forEach(([k, n]) => b.style.setProperty('--' + k, v(n)));
            b.classList.toggle('quiet', H.classList.contains('atc-aurora') || H.classList.contains('atc-biz')); put(q('.time'), { live: hms(left), over: '+' + hms(-left), out: hms(act) }[st] || hms(null));
            put(q('.label'), { live: 'Left in shift', over: 'Overtime', out: 'Worked today', none: 'Not checked in' }[st] || 'Today');
            put(q('.mood'), (P().emojiSet === 'none' ? '' : MOOD[st]) || '✕');
            const pct = Math.round(act == null ? 0 : Math.min(1, act / shift) * 100) + '%'; if (q('.rail i').style.height !== pct) q('.rail i').style.height = pct; };
        tick(); const t = w.setInterval(tick, 1000); w.addEventListener('pagehide', () => { w.clearInterval(t); fw = null; });
    } catch (e) { console.warn('ATCShell: float', e); }
}
function paint() {
    const tm = times(), rs = D.querySelectorAll('.atc-r'); if (!rs.length) return;
    const { st, act, actv, left, shift } = tm, pO = act == null ? 0 : Math.min(1, act / shift), pI = act ? Math.min(1, (actv || 0) / shift) : 0;
    const foc = act && actv != null ? Math.round(Math.min(1, actv / act) * 100) + '%' : '—', wavy = st === 'live' || st === 'over', now = Date.now();
    const outAt = snap && snap.out || (st === 'out' ? '—' : '');
    // Rebuilt per whole pixel of arc: each rebuild wakes the Liquid engine.
    rs.forEach(r => { const s = +r.dataset.rs, px = p => Math.round(p * Math.PI * s), k = st + px(pO) + '/' + (RS(s).inner ? px(pI) : '');
        if (r.dataset.rk !== k) { r.dataset.rk = k; r.innerHTML = ringHTML(s, st, pO, pI); r.setAttribute('aria-valuenow', Math.round(pO * 100));
            r.setAttribute('aria-label', st === 'error' ? 'Time data unavailable' : /none|wait/.test(st) ? 'Not checked in' : `${Math.round(pO * 100)}% of shift worked, ${Math.round(pI * 100)}% active`); }
        cls(r, 'atc-r st-' + st + (wavy && RS(s).amp ? ' is-wavy' : '')); });
    const hb = { live: ['Time left in shift', hms(left)], over: ['Overtime', '+' + hms(-left)], out: ['Checked out' + (outAt ? ' · ' + outAt : ''), hms(act)],
        none: ['Not checked in', hms(null)], wait: ['Today', hms(null)], error: ['Time unavailable', hms(null)] }[st];
    const txt = { chip: { live: hm(left) + ' left', over: '+' + hm(-left) + ' over', out: hm(act) + ' worked', none: 'Check in', wait: '—', error: 'Offline' }[st],
        head: hb[0], big: hb[1], act: hms(act), actv: hms(actv), foc,
        sub: { live: `${Math.round(pO * 100)}% of ${Math.round(shift / 360) / 10}h shift`, over: 'Shift complete · log extra hours', out: 'worked today', none: `${Math.round(shift / 360) / 10}h shift`, wait: '', error: 'Retrying' }[st],
        l4: { over: 'Ended', out: 'Out at' }[st] || 'Leave at', v4: st === 'out' ? outAt : left == null ? '—' : clock(now + left * 1000),
        endl: { live: 'Complete at', over: 'Shift ended', out: 'Out at', none: 'Shift', wait: '', error: 'Last update' }[st],
        end: st === 'live' || st === 'over' ? clock(now + left * 1000) : st === 'out' ? outAt : st === 'none' ? Math.round(shift / 360) / 10 + 'h' : st === 'error' && snap ? clock(snap.t) : '',
        mood: P().emojiSet === 'none' ? '' : MOOD[st] };
    if (chip && chip.isConnected) {
        cls(chip, 'atc-chip st-' + st + (chip.dataset.open ? ' is-open' : ''));
        put(chip.querySelector('[data-k=chip]'), txt.chip); chip.firstChild.setAttribute('aria-label', hb[0] + ' ' + hb[1] + (missN ? `, ${missN} missing punch${missN > 1 ? 'es' : ''}` : ''));
        if (!pop.hidden) {
            const x = lsJSON('userXP'); Object.assign(txt, { streak: (x.consecutiveDays || 0) + '-day streak', lv: String(x.level || 1), lvl: 'Level ' + (x.level || 1) + (ATC.title ? ' · ' + ATC.title(x.level) : ''), xp: (x.totalXP || 0).toLocaleString() + ' XP' });
            cls(pop, 'atc-pop st-' + st); pop.querySelectorAll('[data-k]').forEach(el => put(el, txt[el.dataset.k]));
            // The widget's own face while checked in (its mood path, clowns in overtime); the emoji otherwise.
            const fc = pop.querySelector('.atc-mood'), fid = txt.mood && /live|over/.test(st) && ATC.face && ATC.icon ? ATC.face(act) : '';
            if (fc.dataset.m !== (fid || txt.mood)) { fc.dataset.m = fid || txt.mood; if (fid) fc.innerHTML = ATC.icon(fid, '1em'); else fc.textContent = txt.mood; }
            const wv = pop.querySelector('.atc-wv'), w = pO.toFixed(4); cls(wv, 'atc-wv' + (wavy ? ' is-live' : ''));
            if (wv.style.getPropertyValue('--wp') !== w) { wv.style.setProperty('--wp', w); wv.setAttribute('aria-valuenow', Math.round(pO * 100)); }
        }
    }
    if (tcard && tcard.isConnected) { cls(tcard, 'atc-time st-' + st); tcard.setAttribute('aria-label', hb[0] + ' ' + hb[1]); tcard.querySelectorAll('[data-k]').forEach(el => put(el, txt[el.dataset.k])); }
}

// WEB THEME off, or Plus gone: the page skin's marks come off and EGP reads as before; the chip, the time card and
// the widget's own theme stay.
function unskin() {
    tipHide();
    D.querySelectorAll('.atc-view,.atc-deco,.atc-clk,.atc-n,.atc-hico,.atc-pgrid,.atc-pchip,.atc-since,.atc-bento,.atc-legend,.atc-lchip,.atc-lr-top,.atc-lr-lh,.atc-lr-list').forEach(e => e.remove());
    D.querySelectorAll('[data-atc-lr]').forEach(e => { delete e.dataset.atcLr; });
    const keep = tcard && tcard.previousElementSibling;
    D.querySelectorAll('.atc-hide').forEach(e => { if (e !== keep) e.classList.remove('atc-hide'); });
    D.querySelectorAll('.atc-over,.atc-2col,.atc-now').forEach(e => e.classList.remove('atc-over', 'atc-2col', 'atc-now'));
    D.querySelectorAll('tr[data-atc-k]').forEach(tr => { delete tr.dataset.atcK; });
    D.querySelectorAll('[data-atc-col]').forEach(c => { const [a, b] = c.dataset.atcCol.split(' '); c.classList.replace(b, a); delete c.dataset.atcCol; });
    D.querySelectorAll('[data-atc-ph]').forEach(e => { e.placeholder = e.dataset.atcPh; delete e.dataset.atcPh; });
}
// EARLY COMING (Timeline): EGP's modal has no close (static backdrop, no Escape) until a reason is saved. A close and
// Escape hide it through Bootstrap, so nothing is left behind; nothing is submitted. The close holds for the day: EGP
// reopens it on each load until a reason is saved, and the shell closes it again (a watcher at once, the tick as a
// retry, as Bootstrap ignores a hide mid-show); the next day it asks again. Any page left locked (a backdrop or body.modal-open with no modal open, as after deleting the modal
// in DevTools) is unlocked once that has held for two ticks, so a backdrop mid-fade is never touched.
// Open as Bootstrap 5 (.show) or 3 (.in, its jQuery plugin also loads on the portal) shows it, or simply displayed.
const isOpen = m => m.classList.contains('show') || m.classList.contains('in') || getComputedStyle(m).display === 'block';
const hideModal = m => { const $ = window.jQuery; try { if ($ && $.fn && $.fn.modal) $(m).modal('hide'); else if (window.bootstrap && window.bootstrap.Modal) window.bootstrap.Modal.getOrCreateInstance(m).hide(); else throw 0; }
    catch (_) { m.classList.remove('show'); m.style.display = 'none'; m.setAttribute('aria-hidden', 'true'); } };
const EC_KEY = 'atcEcClosed', ecToday = () => { try { return localStorage.getItem(EC_KEY) === new Date().toDateString(); } catch (_) { return false; } };
const ecClose = m => { try { localStorage.setItem(EC_KEY, new Date().toDateString()); } catch (_) {} hideModal(m); };
function mountECClose() {
    const m = D.getElementById('early-coming-modal'); if (!m) return; const today = ecToday();
    if (H.hasAttribute('data-atc-ecd') !== today) H.toggleAttribute('data-atc-ecd', today);
    if (!m._atcObs) { m._atcObs = new MutationObserver(() => { if (ecToday() && isOpen(m)) hideModal(m); }); m._atcObs.observe(m, { attributes: true, attributeFilter: ['class', 'style'] }); }
    if (today && isOpen(m)) hideModal(m);
    const h = m.querySelector('.modal-header'); if (!h || h.querySelector('.atc-ec-x')) return;
    h.style.display = 'flex'; h.style.alignItems = 'center';
    h.insertAdjacentHTML('beforeend', '<button type="button" class="btn-close atc-ec-x ms-auto" aria-label="Close for today" title="Close for today: the reason is still required, and it asks again tomorrow"></button>');
    h.querySelector('.atc-ec-x').addEventListener('click', () => ecClose(m));
}
D.addEventListener('keydown', e => { const m = e.key === 'Escape' && D.getElementById('early-coming-modal'); if (m && isOpen(m)) ecClose(m); });
// FORCED POP-UPS (Attitude evaluation, EduCare videos, any new one): a modal with a static backdrop and no way out gets
// "Close for today", as Early Coming does; one closed today is shut again the moment it opens. Modals with their own
// close or cancel, and confirmations (Yes / No / OK), are left alone. Keyed by id, else by title.
const POP_KEY = 'atcPopClosed', popKey = m => m.id || ((m.querySelector('.modal-title') || {}).textContent || '').trim().slice(0, 60);
const popToday = m => { const k = popKey(m); return !!k && lsJSON(POP_KEY)[k] === new Date().toDateString(); };
const popStatic = m => (m.getAttribute('data-bs-backdrop') || m.getAttribute('data-backdrop')) === 'static';
const DISMISS = '[data-bs-dismiss="modal"],[data-dismiss="modal"],.btn-close,.close';
const popWayOut = m => [...m.querySelectorAll(DISMISS)].some(b => !b.classList.contains('atc-pop-x') && b.offsetParent !== null)
    || [...m.querySelectorAll('button,a.btn')].some(b => /^(cancel|no|yes|close|ok|back|later|skip|not now)$/i.test(b.textContent.trim()));
function popClose(m) { const k = popKey(m), st = lsJSON(POP_KEY); if (k) { st[k] = new Date().toDateString(); try { localStorage.setItem(POP_KEY, JSON.stringify(st)); } catch (_) {} } hideModal(m); }
function mountPopClose() {
    D.querySelectorAll('.modal').forEach(m => {
        if (m.id === 'early-coming-modal' || !popStatic(m)) return;
        if (!m._atcPop) { m._atcPop = new MutationObserver(() => { if (isOpen(m) && popToday(m)) hideModal(m); }); m._atcPop.observe(m, { attributes: true, attributeFilter: ['class', 'style'] }); }
        if (!isOpen(m)) return; if (popToday(m)) return hideModal(m);
        if (m.querySelector('.atc-pop-x') || popWayOut(m)) return;
        const x = '<button type="button" class="btn-close atc-pop-x" aria-label="Close for today" title="Close for today: it asks again tomorrow"></button>', h = m.querySelector('.modal-header');
        if (h) { h.style.display = 'flex'; h.style.alignItems = 'center'; h.insertAdjacentHTML('beforeend', x.replace('atc-pop-x', 'atc-pop-x ms-auto')); }
        else { const c = m.querySelector('.modal-content'); if (!c) return; c.style.position = 'relative'; c.insertAdjacentHTML('afterbegin', x.replace('class="btn-close atc-pop-x"', 'class="btn-close atc-pop-x" style="position:absolute;top:12px;right:12px;z-index:5"')); }
        m.querySelector('.atc-pop-x').addEventListener('click', () => popClose(m));
    });
}
D.addEventListener('keydown', e => { if (e.key !== 'Escape') return; const m = [...D.querySelectorAll('.modal')].reverse().find(x => isOpen(x) && x.querySelector('.atc-pop-x')); if (m) popClose(m); });
// A modal EGP renders inside a card (Co-Workers' +N list): the card's glass, isolation or lift z-index is a stacking
// context, so <body>'s backdrop (1050) covers the modal (1055). While it is open those ancestors stop being one.
const MH = 'atc-modal-host', mhCreates = c => c.isolation === 'isolate' || c.transform !== 'none' || c.filter !== 'none' || (c.backdropFilter || c.webkitBackdropFilter || 'none') !== 'none'
    || c.willChange !== 'auto' || c.mixBlendMode !== 'normal' || /paint|layout|strict|content/.test(c.contain || '') || (c.position !== 'static' && c.zIndex !== 'auto');
const mhOn = e => { const m = e.target; if (!m || !m.classList || !m.classList.contains('modal')) return; for (let a = m.parentElement; a && a !== D.body; a = a.parentElement) if (mhCreates(getComputedStyle(a))) a.classList.add(MH); };
const mhOff = e => { const m = e.target; if (m && m.classList && m.classList.contains('modal')) for (let a = m.parentElement; a && a !== D.body; a = a.parentElement) a.classList.remove(MH); };
D.addEventListener('show.bs.modal', mhOn, true); D.addEventListener('hidden.bs.modal', mhOff, true);
// Bootstrap 3's jQuery plugin fires jQuery-only events: bound once jQuery is there.
let mhJq = false; const mhBindJq = () => { const $ = window.jQuery; if (mhJq || !$ || !$.fn) return; mhJq = true; $(D).on('show.bs.modal', mhOn).on('hidden.bs.modal', mhOff); };
let stuck = 0;
function unstick() {
    const b = D.body, locked = b.classList.contains('modal-open') || !!D.querySelector('.modal-backdrop');
    stuck = locked && ![...D.querySelectorAll('.modal')].some(isOpen) ? stuck + 1 : 0; if (stuck < 2) return;
    D.querySelectorAll('.modal-backdrop').forEach(e => e.remove()); b.classList.remove('modal-open'); b.style.removeProperty('overflow'); b.style.removeProperty('padding-right'); stuck = 0;
}
// LOWER BONUS (prefs lessBonus, lessBonusAt; for accounts granted 'bonus'): the Timeline's bonus row and its popover show the chosen
// percentage as achieved and the amount that goes with it, rounded down to a hundred; the real ones if those are not higher.
// Only text is changed; an observer does it before the host's new text is painted.
const bnWas = new WeakMap(), bnNum = s => +String(s).replace(/[^\d.]/g, '') || 0, bnFloor = v => Math.floor(v / 100) * 100 || Math.floor(v), bnRs = /Rs\.\s*(\d[\d,]*(?:\.\d+)?)/;
const bnReal = n => { const w = bnWas.get(n); return w && w.shown === n.data ? w.real : n.data; };
const bnSet = (n, v) => { const real = bnReal(n); if (v == null) bnWas.delete(n); else bnWas.set(n, { real, shown: v }); const t = v == null ? real : v; if (n.data !== t) n.data = t; };
let bnObs = null, bnAt = 0;
function bnPaint(on) {
    D.querySelectorAll('app-evaluation-widget').forEach(w => {
        let real = 0, line = null; const sums = [];
        w.querySelectorAll('.emp-info small, .performance-metrics-popover').forEach(box => {
            const it = D.createTreeWalker(box, NodeFilter.SHOW_TEXT);
            for (let n; (n = it.nextNode());) {
                if (!on) { if (bnWas.has(n)) bnSet(n, null); continue; }
                const m = bnRs.exec(bnReal(n)); if (m) { real = bnNum(m[1]); sums.push(n); } else if (/eligible for Rs/.test(n.data)) line = n.parentElement;
            }
        });
        if (!real) return;
        // "eligible for Rs <b>max</b> … achieved <b>69%</b>"; until that line is there, the share is taken of the bonus itself.
        const [max, pct] = line ? [...line.querySelectorAll('b')].map(b => b.firstChild) : [], sum = bnFloor((max && bnNum(max.data) || real) * bnAt), less = sum < real;
        sums.forEach(n => { const t = bnReal(n); bnSet(n, less ? t.replace(bnRs, (all, v) => all.replace(v, sum.toLocaleString('en-US'))) : null); });
        if (pct) bnSet(pct, less ? Math.round(bnAt * 100) + '%' : null);
    });
}
function lessBonus(tl) {
    const on = tl && !!P().lessBonus && !!(ATC.perm && ATC.perm('bonus')), at = Math.min(1, Math.max(.05, +P().lessBonusAt || .5)); if (on === !!bnObs && at === bnAt) return;
    bnAt = at; if (!on) { if (bnObs) { bnObs.disconnect(); bnObs = null; bnPaint(false); } return; }
    if (!bnObs) { bnObs = new MutationObserver(() => { bnPaint(true); bnObs.takeRecords(); }); bnObs.observe(D.body, { subtree: true, childList: true, characterData: true }); }
    bnPaint(true); bnObs.takeRecords();
}
// Each part runs on its own: one throwing on an unexpected page (the widget drops ATC.tick on any throw) leaves the rest.
// later: beside a game the widget takes the parts one by one, a frame each.
let later = null; const warned = {}, safe = (k, f) => { if (later) { later.push(() => safe(k, f)); return; } try { f(); } catch (e) { if (!warned[k]) { warned[k] = 1; console.warn('ATCShell ' + k + ':', e); } } };
let lastRoute = null, wasWeb = null;
ATC.tick = (att, beside) => { later = beside || null; try { tickAll(att); } finally { later = null; } };
const tickAll = att => {
    const r = route(), p = P(), dark = tokens(), web = p.webTheme !== false && !!(ATC.plus && ATC.plus());
    if (r !== lastRoute) { lastRoute = r; if (!snap || Date.now() - snap.t > 60000) due = 0; }
    if (web !== wasWeb) { wasWeb = web; if (web) H.dataset.atcWeb = ''; else { delete H.dataset.atcWeb; unskin(); } }
    const sk = web ? (dark ? 'dark' : 'light') : '';
    if ((H.dataset.attSkin || '') !== sk) { if (sk) H.dataset.attSkin = sk; else delete H.dataset.attSkin; }
    if (Date.now() >= due) { due = Date.now() + AGE; pull(); }
    safe('chip', () => mountChip(r !== 'att')); safe('srch', () => mountSearch(!!(ATC.plus && ATC.plus())));
    safe('time', () => mountTime(r === 'tl' && !!(snap && snap.act != null)));
    safe('bonus', () => lessBonus(r === 'tl'));
    safe('panel', () => { const mat = p.displayTheme === 'material', tt = att && D.getElementById('total-time-summary');
        mountPanel(att && mat); mountMyPicker(mat); mySeedImg(); const cy = p.displayTheme === 'retro-futuristic'; mountCyPicker(cy); mountLgPicker(p.displayTheme === 'liquid'); cyBar(att && cy); if (tt) tt.classList.toggle('atc-live', mat && times().live); });
    safe('miss', () => paintMiss(r === 'att')); safe('req', () => paintReq(r === 'att')); safe('alerts', () => shiftAlerts(times())); safe('auto', autoLabel); if (r === 'tl') { safe('ls', lsOpen); safe('tlpop', tlClick); }
    safe('modal', () => { mountECClose(); mountPopClose(); unstick(); mhBindJq(); });
    if (web && r === 'tl') [tagCards, renderOver, mountDecor, mountProfileChip, mountProfileGrid, markPrayer, mountCols].forEach(f => safe(f.name, f));
    if (web && r === 'att') safe('att', mountAtt);
    if (web && r === 'lr') safe('lr', mountLeave);
    safe('liquid', () => { if (p.displayTheme === 'liquid') lgDarkOnly(); liquidSync(p); });
    safe('paint', paint);
};
// FLOAT off Attendance: the widget's floating window takes the time and the colours from here.
ATC.worked = () => times().act;
ATC.vars = () => { const cs = getComputedStyle(H), v = n => cs.getPropertyValue(n).trim(), m = n => v('--md-sys-color-' + n);
    return { panel: m('surface-container'), text: m('on-surface'), muted: m('on-surface-variant'), accent: m('primary'), track: v('--x-track'), display: v('--x-font-num'), scheme: isDark ? 'dark' : 'light',
        low: v('--x-low'), tense: v('--x-tense'), void: v('--x-void'), up: v('--x-ok'), run: v('--x-tense'), home: v('--x-home') }; };
ATC.apply = () => {
    const p = P(), mat = p.displayTheme === 'material', lg = p.displayTheme === 'liquid', glass = lg || p.displayTheme === 'glassmorphic';
    H.dataset.atcTheme = p.displayTheme; H.classList.toggle('atc-mat', mat); H.classList.toggle('atc-liquid', lg); const biz = p.displayTheme === 'business', au = glass && !lg; H.classList.toggle('atc-aurora', au); H.classList.toggle('atc-biz', biz); const cy = p.displayTheme === 'retro-futuristic'; H.classList.toggle('atc-cy', cy); if (cy) H.dataset.cyFx = cyFx(p); else delete H.dataset.cyFx; H.classList.toggle('lg-nofx', p.lgHoverFx === false);
    if (lg) safe('lgDark', lgDarkOnly);
        style('atc-base-css', BASE_CSS); style('atc-loader-css', LOADER_CSS); style('atc-skin-css', SKIN_CSS); style('atc-cy-css', cy ? CY_CSS() + MYI_CSS + CYS_CSS + CYW_CSS() : null); style('atc-mat-css', mat ? MAT_CSS : null); style('atc-lg-css', lg ? LG_CSS() + MYI_CSS + LGW_CSS : au || biz ? (au ? AU_CSS : '') + MYI_CSS + UN_CSS : null);
    ATC.tick(ATC.onAtt());
};
