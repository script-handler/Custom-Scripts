// ATCShell.js on a stand-in portal: the REAL userscript + the REAL EGP stylesheets (bootstrap 5.0.2, style.css,
// EnhancedStyle.css from the Global Portal repo), the portal URL, the time API and the shell's GitHub URL intercepted.
// Checks the SPA boot, chip + popover, Timeline time card, the v2 M3 tokens per widget theme and scheme, Material You; PNGs of each state.
//
//   "C:/Program Files/nodejs/node.exe" shell-dev/host-run.js [outDir]
const { spawn } = require('child_process');
const { bridge } = require('./bridge');
const fs = require('fs'), path = require('path'), os = require('os');

const ROOT = path.join(__dirname, '..'), EGP = process.env.EGP_WEB || 'C:/Users/HASSANNASIR2/GIT/Global Portal/Global Employee Web/Content';
const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'shell-host-run'));
const BASE = 'https://globalportal.mtbc.com/', TL = BASE + '#/home/Timeline';
const CHROME = require('../pool-dev/browser').browserPath();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const api = { checkout: '-', start: '09:00', end: '17:00', leave: [], miss: [], ls: [], ec: [], vp: [], rs: '', att: [], bucket: {}, meet: [], cnic: 0, notices: [], me: { userPermissions: [], office_id: '500', gender: 'M', probationCompleted: true }, loginFailed: false };

const css = ['bootstrap5/css/bootstrap.min.css', 'css/style.css', 'css/EnhancedStyle.css'].map(f => { try { return fs.readFileSync(path.join(EGP, f), 'utf8'); } catch (_) { console.log('  (missing ' + f + ')'); return ''; } }).join('\n');
const icons = ['Assign Practice', '☆', '◎', '⚑', '⚙'].map((t, i) => `<div class="${i ? 'bg-icon' : 'bg-iconWider'} cursor-pointer"><a class="icon-link">${t}</a></div>`).join('');
const box = (t, body, c = '') => `<div class="col-4 mb-3"><div class="box-widget h-100 ${c}"><span class="box-widget-title">${t}</span>${body}</div></div>`;
const TLV = `<section class="body_content"><div class="upper-text gp-users-detail"><span>Thu, Oct 29 · Islamabad Active Users on eGP: 54</span></div><div class="inside-section position-relative" id="inside-section-toggle"><div class="row">`
    + box('Hassan Nasir', `<app-personal-info-widget><div class="gp-user-horizontal-fig"><div class="fig-pod lg user-status"><img class="Profile-img" width="72" height="72" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'%3E%3Crect width='1' height='1' fill='%23889'/%3E%3C/svg%3E"></div><figcaption><h5><b>Hassan Nasir</b> <small>Senior Software Engineer</small></h5></figcaption></div><div class="time-check d-flex justify-content-between mt-2"><span class="fs-sm fw-bold">Last Check In: 1:55 PM</span><span class="fs-sm fw-bold">Last Check Out: -</span></div>`
        + `<div class="time-check d-flex justify-content-between mt-2"><span class="fs-sm fw-bold">Actual Time: 6:20:25</span><span class="fs-sm fw-bold">Active Time: 6:17:25</span></div></app-personal-info-widget>`)
    + box('Performance', `<div class="d-flex gap-2 my-2"><button class="nav-link active text-black">Performance</button><button class="nav-link text-black">Disciplinary Status</button></div><div class="circle-progress-inner d-flex gap-3">${[81, 66].map(v => '<div><div class="circular-progress" style="position:relative"><svg viewBox="0 0 100 100"><circle class="progress-bg" cx="50" cy="50" r="40"></circle><circle class="progress" cx="50" cy="50" r="40" style="stroke-dashoffset:' + (251.2 * (1 - v / 100)) + '"></circle></svg><span class="progress-inner-text">' + v + '%</span></div></div>').join('')}</div>`)
    + box('Health', `<app-health-widget><ul class="list-unstyled my-3 p-0 d-flex justify-content-around">${['Height', 'Weight', 'Blood Pressure', 'BMI'].map(k => '<li class="text-center"><img width="28" height="28" src="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath fill=%27%231a60a8%27 d=%27M4 4h16v16H4z%27/%3E%3C/svg%3E" alt=""><span class="d-block">' + k + '</span></li>').join('')}</ul></app-health-widget>`)
    + box('Careers', '<span class="d-block fs-2 pointer-cr timline-font-color">3</span><span>Internal</span>')
    + '<div class="col-4 mb-3"><div class="box-widget h-100 list-widget"><span class="box-widget-title">HR & Compliance</span><ul class="m-0 ps-3 news-scroll">' + ['Phishing uses fake sites posing as trusted organisations.', 'Never share passwords or security codes.', 'Daylight Saving Time ends on Sunday.'].map(t => '<li style="list-style: disc;color:#666; font-size:11px;">' + t + '</li>').join('') + '</ul></div></div>'
    + box('Prayer Time', '<div class="d-flex justify-content-around">' + [['F', '5:10'], ['Z', '1:30'], ['A', '4:00'], ['M', '5:25'], ['I', '7:15'], ['J', '1:30']].map(([k, t]) => '<div class="prayer-col text-center"><small class="fs-md fw-bold">' + k + '</small><small class="fs-md d-block">' + t + '</small></div>').join('') + '</div>')
    + box('Stock Price', '<p>CCLD:$1.77</p><ul><li>CareCloud to Announce Third Quarter 2026 Results</li></ul>', 'news-widget') + '</div></div></section>';
const ATTV = `<div class="collapse-sidebar" style="display:block"><i class="fa">»</i></div><div class="row"><div class="col-2"><div class="side-nav-tab admin-nav-tab text-center"><div class="nav nav-tabs collapse-nav-tabs"><ul class="ps-0"><li class="slide-header"><a class="custom-collapse">Leave Record</a></li><li class="slide-header"><a class="custom-collapse">Attendance Record</a></li></ul></div></div></div><div class="col-10">`
    + `<section class="body_content" id="attendence-record-tab"><div class="attendance-details-wrapper p-3"><div class="attendence-inner"><h6>Attendance</h6><div class="d-flex gap-2 mb-3"><div class="form-floating-label w-25"><autocompleteextender><div style="position:relative"><input class="form-control" type="text" placeholder="Search Employee"></div></autocompleteextender><label>Select Member</label></div><select class="form-select w-25"><option>Month to Date</option></select><button class="gp-btn gp-btn-primary btn">Submit</button></div>`
    + `<div class="attendence-outer d-flex gap-2 mb-3">${['Last Check-In|07:59 AM', 'Last Check-Out|05:29 PM', 'Total Hours|7'].map(s => `<div class="attendence-box bgAttendancebox"><div class="attendence-box-inner text-center"><small>${s.split('|')[0]}</small><br><strong>${s.split('|')[1]}</strong></div></div>`).join('')}</div>`
    + `<div class="emp-list-table"><div class="table-responsive table-theme main-attendance-table"><table class="table table-striped"><thead class="sticky-top"><tr><th>Sr #</th><th>Date</th><th>Day</th><th>Time</th><th>Check In/Out</th><th>Actual hour(s)</th></tr></thead><tbody id="rows"></tbody></table></div></div></div></div></section></div></div>`;

function page() {
    // The widget with the bridge (applied in memory while the file is not bound).
    // api.oldWidget: a published widget from before ATC.float, as under a shell-only test (atcShellUrl).
    let script = bridge(fs.readFileSync(path.join(ROOT, 'AttendanceTimeCheckerPlus.js'), 'utf8'));
    if (api.oldWidget) script = script.replace(', float: togglePictureInPicture', '');
    return `<!doctype html><html><head><meta charset="utf-8"><title>Global Portal</title><style>${css}</style></head><body>
<div id="global-portal"><header><nav class="navbar navbar-expand-xl bg-grey gp-main-navbar px-3"><a class="navbar-brand fw-bold">MTBC Employee Portal</a><ul class="navbar-nav me-auto"><li class="nav-item"><a class="nav-link">Benefits</a></li><li class="nav-item"><a class="nav-link">Self-Care</a></li></ul><div class="header-icons d-flex">${icons}</div></nav></header><div id="view" class="p-3"></div></div>
<script>sessionStorage.setItem('authToken', 'tok'); sessionStorage.setItem('authUser', '16117');
window.$ = sel => ({ before: el => { const t = document.querySelector(sel); if (t) t.parentNode.insertBefore(el, t); } });
const V = { tl: ${JSON.stringify(TLV)}, att: ${JSON.stringify(ATTV)} };
const p2 = n => String(n).padStart(2, '0'), now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' }));
const at = m => { const d = new Date(now.getTime() - m * 60000); return p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); };
const day = p2(now.getMonth() + 1) + '/' + p2(now.getDate()) + '/' + now.getFullYear();
const row = (i, t, k) => '<tr><td>' + i + '</td><td>' + day + '</td><td>Thursday</td><td>' + t + '</td><td>' + k + '</td><td></td></tr>';
function render() { const att = location.hash.startsWith('#/time-absence'); document.getElementById('view').innerHTML = att ? V.att : V.tl;
    // Like Attendence.html: until the report arrives, "No Record Found." and the totals row.
    if (att) { const tb = document.getElementById('rows'); tb.innerHTML = '<tr><td class="text-danger text-center" colspan="8">No Record Found.</td></tr><tr><td colspan="4"></td><td>Total</td><td>0</td></tr>';
        setTimeout(() => { tb.innerHTML = '<tr class="bg-success"><td colspan="6">Alternate Saturday - Approved</td></tr>' + row(1, at(300), 'In') + row(2, at(150), 'Out') + row(3, at(140), 'In') + '<tr><td class="text-center set-purple">4</td><td>10/02/2026</td><td>Friday</td><td>09:00:00</td><td>In</td><td></td></tr><tr class="bg-danger"><td>5</td><td>10/05/2026</td><td colspan="5"><b>Absent<span> - Unapproved</span></b></td></tr>'; }, 1500); } }
addEventListener('hashchange', render); render();</script>
<script>${script.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
}

// The stand-in's answer for a URL: [content type, body, hit counter] or null (blocked). Shared with stand-in.js.
function answer(u) {
    if (u.includes('/api/Home/getDashboardPerformanceRecord')) return ['application/json', JSON.stringify({ _ActualActiveTime: [{ Actual_Time: '4.5', Actual_Time2: '', Active_Time: '4.05' }], _Total_Checkin_Hours: [{ checkin: '1:55 PM', checkout: api.checkout }], _ShiftUser: [{ shift_name: 'Morning' }] }), 'api'];
    if (/\/api\/(Home\/getLastCheckins|timeandabsence\/searchLeaveRecord|Home\/getMissingCheckinout|Home\/getEmployee(LateSitting|EarlyComing)History|Selfcare\/getMyVehiclePassRequests|Selfcare\/GetStatusOfResignRequest|timeandabsence\/GetAttendenceLeaveWithRemarks|timeandabsence\/getLeaveBucket|Home\/getUpcomingMeetings|Home\/CheckCNICExpiry|Selfcare\/getMyVehiclePassNotices|Home\/getName)/.test(u)) return ['application/json', api.loginFailed ? '"Login Failed."' : JSON.stringify(/getLastCheckins/.test(u) ? { office_start_timings: api.start, office_end_timings: api.end, total_hour: '4' }
                    : /searchLeaveRecord/.test(u) ? api.leave : /LateSitting/.test(u) ? api.ls : /EarlyComing/.test(u) ? api.ec : /VehiclePassRequests/.test(u) ? api.vp : /Resign/.test(u) ? api.rs : /GetAttendenceLeaveWithRemarks/.test(u) ? api.att : /getLeaveBucket/.test(u) ? api.bucket : /getUpcomingMeetings/.test(u) ? api.meet : /CheckCNICExpiry/.test(u) ? api.cnic : /VehiclePassNotices/.test(u) ? api.notices : /getName/.test(u) ? api.me
                    : { MissingCheckinout: String(api.miss.length), listMissingChecks: api.miss }), 'egp'];
    if (u.startsWith(BASE)) return ['text/html; charset=utf-8', page()];
    if (u.includes('/ATCShell.js')) return ['text/plain', fs.readFileSync(path.join(ROOT, 'ATCShell.js'), 'utf8'), 'shell'];
    { const game = require('../tools/games').serve(u); if (game !== null) return ['text/plain', game]; }
    if (u.includes('/atc-white.svg')) return ['image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000"><path fill="#fff" d="M0 0h1600v1000H0z"/></svg>'];
    if (u.includes('/glass-theme-bg/')) { const f = u.split('/glass-theme-bg/')[1]; return [f.endsWith('.png') ? 'image/png' : 'image/jpeg', fs.readFileSync(path.join(ROOT, 'glass-theme-bg', f))]; }
    return null;
}

async function main() {
    fs.mkdirSync(OUT, { recursive: true });
    const port = 9500 + Math.floor(Math.random() * 200);
    // A throwaway profile, removed on exit (each run's is ~40-80 MB).
    const PROFILE = fs.mkdtempSync(path.join(os.tmpdir(), 'shell-host-'));
    process.on('exit', () => { try { require('child_process').execSync('taskkill /pid ' + proc.pid + ' /T /F', { stdio: 'ignore' }); } catch (_) {} try { proc.kill(); } catch (_) {} try { fs.rmSync(PROFILE, { recursive: true, force: true, maxRetries: 5 }); } catch (_) {} });
    // PERF=1 keeps the GPU: without it WebGL is software and headless is paint-bound, hiding what costs what.
    const proc = spawn(CHROME, ['--headless=new', process.env.PERF ? '--enable-gpu-rasterization' : '--disable-gpu', '--remote-debugging-port=' + port, '--user-data-dir=' + PROFILE, '--no-first-run', '--window-size=1400,1000', 'about:blank'], { stdio: 'ignore' });
    const bail = setTimeout(() => { console.log('✗ TIMEOUT'); try { proc.kill(); } catch (_) {} process.exit(2); }, process.env.PERF ? 420000 : 600000);
    let target;
    for (let i = 0; i < 80 && !target; i++) { await sleep(200); try { target = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find(t => t.type === 'page'); } catch (_) {} }
    if (!target) { console.log('✗ Chrome did not start'); process.exit(2); }
    const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener('open', r));
    let id = 0; const pending = {}, errors = [], hits = { api: 0, shell: 0, egp: 0 };
    const send = (method, params) => new Promise(r => { const n = ++id; pending[n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
    const reply = (rid, type, body, extra = []) => send('Fetch.fulfillRequest', { requestId: rid, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: type }, { name: 'Access-Control-Allow-Origin', value: '*' }].concat(extra), body: Buffer.from(body).toString('base64') });
    ws.addEventListener('message', e => {
        const m = JSON.parse(e.data);
        if (m.id && pending[m.id]) { pending[m.id](m); delete pending[m.id]; return; }
        if (m.method === 'Fetch.requestPaused') {
            const u = m.params.request.url, rid = m.params.requestId;
            const a = answer(u); if (a) { if (a[2]) hits[a[2]]++; reply(rid, a[0], a[1]); } else send('Fetch.failRequest', { requestId: rid, errorReason: 'BlockedByClient' });
        }
        if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    });
    await send('Runtime.enable'); await send('Page.enable'); await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
    const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); if (r.result && r.result.exceptionDetails) throw new Error(x.slice(0, 90) + ': ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text)); return r.result?.result?.value; };
    const scheme = (v, rm = 'no-preference') => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: v }, { name: 'prefers-reduced-motion', value: rm }] }); // not this machine's own motion setting
    const until = async (x, ms = 8000) => { for (let t = 0; t < ms; t += 150) { if (await ev(x)) return true; await sleep(150); } return false; };
    const shot = async name => { const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 1400, height: Math.min(1700, await ev('document.documentElement.scrollHeight')), scale: 1 } }); fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.result.data, 'base64')); };
    // plus: a stored Plus grant (the gist can't answer here, so it stands); the web theme is Plus.
    const go = async (url, prefs, plus = true) => { await send('Page.navigate', { url: BASE }); await sleep(300);
        await ev(`localStorage.setItem('attendancePrefs', ${JSON.stringify(JSON.stringify(prefs || {}))}); sessionStorage.removeItem('attSnap'); Object.keys(localStorage).filter(k => k.startsWith('atcEgp:')).forEach(k => localStorage.removeItem(k));
            ${plus ? "localStorage.setItem('atc_games_ok', String(Date.now() + 864e5)); localStorage.setItem('atc_games_secret', 'harness')" : "localStorage.removeItem('atc_games_ok'); localStorage.removeItem('atc_games_secret')"}; 1`);
        // A fresh query each time: BASE → BASE#/… alone is a same-document hash change, no reload.
        await send('Page.navigate', { url: url.replace('#', '?n=' + (++nav) + '#') }); await sleep(300); await until("document.readyState === 'complete'"); };
    let pass = 0, fail = 0, nav = 0;
    const ok = (n, c, d) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (d !== undefined ? ' — ' + JSON.stringify(d) : '')); } };
    const state = () => ev(`(() => { const H = document.documentElement, q = x => document.querySelector(x), cs = getComputedStyle(H), r = q('.atc-time .atc-r');
        return { skin: H.dataset.attSkin || '', theme: H.dataset.atcTheme || '', fam: H.dataset.xFam || '', primary: cs.getPropertyValue('--md-sys-color-primary').trim().toLowerCase(),
            chip: !!q('.gp-main-navbar .header-icons > .atc-chip:first-child, .gp-main-navbar .header-icons > .atc-srch:first-child + .atc-chip'), time: !!q('app-personal-info-widget .atc-time'), st: (q('.atc-time')?.className || '').replace('atc-time ', ''),
            hostHidden: [...document.querySelectorAll('app-personal-info-widget .time-check')].filter(r => /Actual Time/.test(r.textContent)).every(r => getComputedStyle(r).display === 'none'),
            pO: r && +r.getAttribute('aria-valuenow'), wavy: !!(r && r.classList.contains('is-wavy')), act: q('.atc-time [data-k=act]')?.textContent, big: q('.atc-time [data-k=big]')?.textContent,
            avatar: q('.Profile-img') ? getComputedStyle(q('.Profile-img')).clipPath.slice(0, 8) : '',
            panel: !!document.getElementById('total-time-summary'), mat: !!q('#total-time-summary.mat-theme'), mr: !!q('#total-time-summary .ws-time-top .atc-r'),
            bodyBg: getComputedStyle(document.body).backgroundColor, boxBg: getComputedStyle(q('.box-widget, .attendence-box') || document.body).backgroundColor }; })()`);
    const zoom = async (name, q, pad = 12) => { const b = await ev(`(() => { const r = document.querySelector('${q}').getBoundingClientRect(); return { x: Math.max(0, r.left - ${pad}), y: Math.max(0, r.top - ${pad}), width: r.width + ${2 * pad}, height: r.height + ${2 * pad} }; })()`);
        const r = await send('Page.captureScreenshot', { format: 'png', clip: { ...b, scale: 3 } }); if (!r.result) { console.log(`  (zoom ${name} not captured: ${JSON.stringify(r.error)} clip ${JSON.stringify(b)})`); return; } fs.writeFileSync(path.join(OUT, 'zoom-' + name + '.png'), Buffer.from(r.result.data, 'base64')); };
    // The open popover sits under the chip at the header's right end.
    const popShot = async name => { const r = await send('Page.captureScreenshot', { format: 'png', clip: { x: 900, y: 0, width: 500, height: 440, scale: 2 } }); fs.writeFileSync(path.join(OUT, 'pop-' + name + '.png'), Buffer.from(r.result.data, 'base64')); };
    const PRIMARY = { glassmorphic: ['#47709b', '#84a3c5'], material: ['#495f8b', '#b6c6ed'], business: ['#1565c0', '#1565c0'], 'retro-futuristic': ['#5ef6ff', '#5ef6ff'], liquid: ['#d3cbf5', '#d3cbf5'] };

    const ATT = BASE + '#/time-absence/attendence-record', PRIMARY_CLASSIC = ['#6d5bd0', '#8b78f0'];
    // One pass per theme and scheme over Timeline and Attendance.
    const themeRun = async list => { let s;
    for (const [th, nm] of list) {
        console.log(`\n── ${th}`);
        for (const sc of ['light', 'dark']) {
            const want = th === 'retro-futuristic' || th === 'liquid' ? 'dark' : th === 'business' ? 'light' : sc;
            await scheme(sc); await go(TL, { displayTheme: th });
            await until("!!document.querySelector('.atc-time')"); await sleep(400); s = await state();
            ok(`${sc} Timeline: ${th} → family ${nm}, skin ${want}, primary ${PRIMARY[th][+(want === 'dark')]}`, s.theme === th && s.fam === nm && s.skin === want && s.primary === PRIMARY[th][+(want === 'dark')], s);
            ok(`${sc} Timeline: the active tab (EGP text-black) takes on-fill text`, await ev("(() => { const b = document.querySelector('.box-widget button.nav-link.active'), c = document.createElement('i'); c.style.color = getComputedStyle(document.documentElement).getPropertyValue('--x-on-fill'); document.body.append(c); const r = getComputedStyle(b).color === getComputedStyle(c).color; c.remove(); return r; })()"));
            ok(`${sc} Timeline: performance value arcs take primary, the track the theme track`, await ev("(() => { const v = getComputedStyle(document.querySelector('.circular-progress circle.progress')).stroke, t = getComputedStyle(document.querySelector('.circular-progress .progress-bg')).stroke; return v !== t && v !== 'rgb(0, 139, 239)'; })()"));
            ok(`${sc} Timeline: blockUI loader is the M3 loading indicator (atcLi-${nm}) in a 72px container on a surface veil`, await ev(`(() => { document.body.insertAdjacentHTML('beforeend', '<div class="blockUI blockOverlay" style="z-index:1000;width:100%;height:100%;top:0;left:0;background-color:#000;opacity:0.6;position:fixed"></div><div class="blockUI blockMsg blockPage" style="z-index:1080;position:fixed;padding:0;margin:0;width:30%;top:40%;left:35%;text-align:center;border:none;background:none"><img src="../../../../../images/loading.gif" alt="Loading"></div>');
                const i = document.querySelector('.blockMsg img'), m = i.parentElement, o = document.querySelector('.blockOverlay'), c = getComputedStyle(i), rm = matchMedia('(prefers-reduced-motion:reduce)').matches;
                const r = c.clipPath.startsWith('polygon') && (rm ? c.animationName === 'atcSpin' : c.animationName.startsWith('atcLi-${nm},')) && c.backgroundImage + c.backgroundColor !== 'nonergba(0, 0, 0, 0)' && m.getBoundingClientRect().width === 72 && getComputedStyle(o).backgroundColor !== 'rgb(0, 0, 0)';
                document.querySelectorAll('.blockUI').forEach(e => e.remove()); return r; })()`));
            await shot(`tl-${nm}-${sc}`); await zoom(`time-${nm}-${sc}`, '.atc-time');
            await ev("document.querySelector('.atc-chip-b').click(); 1"); await sleep(600); await zoom(`chip-${nm}-${sc}`, '.atc-chip', 24); await popShot(`${nm}-${sc}`);
            await ev("document.body.click(); location.hash = '#/time-absence/attendence-record'; 1");
            await until("!!document.getElementById('total-time-summary')"); await sleep(1200); s = await state();
            if (th === 'material') ok(`${sc} Attendance: Material panel + ring in the time card`, s.mat && s.mr, s);
            if (th === 'material') ok(`${sc} Attendance: absent row is a shape marker + Absent chip on the same fill as its neighbours, not a red flood`, await ev("(() => { const r = document.querySelector('#rows tr.bg-danger'); return !!r && r.dataset.atcK === 'absent' && !!r.querySelector('.atc-lchip.is-absent') && getComputedStyle(r.cells[0], '::before').backgroundColor !== 'rgba(0, 0, 0, 0)' && getComputedStyle(r.cells[0]).backgroundColor === getComputedStyle(r.previousElementSibling.cells[0]).backgroundColor; })()"));
            if (th === 'material') ok(`${sc} Attendance: rows tagged (WFH marker, In/Out icon cells, leave chip)`, await ev("(() => { const r = [...document.querySelectorAll('#rows tr')]; const w = r.find(x => x.cells[0] && x.cells[0].classList.contains('set-purple')); return !!w && w.dataset.atcK === 'wfh' && w.cells[4].dataset.atcIo === 'in' && r.some(x => x.dataset.atcK === 'leave' && x.querySelector('.atc-lchip')); })()"));
            if (want === 'dark') ok('dark: host table text is the theme text, not #555', await ev("getComputedStyle(document.querySelector('#rows tr:nth-child(3) td:nth-child(2)')).color !== 'rgb(85, 85, 85)'"));
            await shot(`att-${nm}-${sc}`);
        }
    }
    };
    console.log('\n── Timeline, Glassmorphic Aurora (default prefs)');
    for (const sc of ['dark', 'light']) {
        await scheme(sc); await go(TL);
        ok(`${sc}: chip and time card mount`, await until("!!document.querySelector('.atc-chip') && !!document.querySelector('.atc-time')"));
        await sleep(400); const s = await state();
        if (process.env.DBG) { console.log('DBG', JSON.stringify(await ev(process.env.DBG), null, 1)); process.exit(0); }
        ok(`${sc}: skin follows the browser, Aurora tokens, primary = widget accent (${s.primary})`, s.skin === sc && s.fam === 'aurora' && s.primary === PRIMARY.glassmorphic[+(sc === 'dark')], s);
        ok(`${sc}: chip first in header-icons, host Actual/Active row hidden`, s.chip && s.hostHidden, s);
        ok(`${sc}: time card reads the API ("4.5" → 4:50 + ticks), live, wavy ring`, /^4:5\d:\d\d$/.test(s.act) && s.st === 'st-live' && s.pO > 50 && s.wavy, s);
        ok(`${sc}: profile avatar takes the theme shape (Aurora: a circle)`, s.avatar === 'circle(5', s);
        // EGP stacks the photo over the name from 1201 to 1680 px and sets it beside the name above that.
        const FIG = "(() => { const q = s => document.querySelector('.atc-c-profile ' + s).getBoundingClientRect(), p = q('.fig-pod.lg'), n = q('figcaption'); return { left: Math.round(p.left - n.left), under: n.top >= p.bottom - 1, beside: n.left >= p.right, mid: Math.round((p.top + p.bottom - n.top - n.bottom) / 2) }; })()";
        for (const w of [1280, 1680, 1920]) { await send('Emulation.setDeviceMetricsOverride', { width: w, height: 1000, deviceScaleFactor: 1, mobile: false }); await sleep(300); const f = await ev(FIG);
            ok(`${sc}, ${w} px: the profile photo is ${w > 1680 ? 'beside the name, centred on it' : 'above the name, on the same left edge'}`, w > 1680 ? f.beside && Math.abs(f.mid) <= 1 : f.under && Math.abs(f.left) <= 1, f); }
        await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false }); await sleep(300);
        ok(`${sc}: HR & Compliance rows sit behind shaped tiles; exactly one prayer marked next`, await ev("getComputedStyle(document.querySelector('.news-scroll li'), '::before').clipPath.startsWith('inset') && getComputedStyle(document.querySelector('.news-scroll li')).listStyleType === 'none' && document.querySelectorAll('.prayer-col.atc-now').length === 1"));
        await shot('tl-aurora-' + sc); await zoom('time-aurora-' + sc, '.atc-time');
        await ev("document.querySelector('.atc-chip-b').click(); 1"); await sleep(700);
        ok(`${sc}: popover opens with countdown, wave and XP row`, await ev(String.raw`(() => { const p = document.querySelector('.atc-pop'); return !p.hidden && /^\d:\d\d:\d\d$/.test(p.querySelector('[data-k=big]').textContent) && p.querySelector('.atc-wv').classList.contains('is-live') && /Level/.test(p.querySelector('[data-k=lvl]').textContent); })()`));
        await zoom('chip-aurora-' + sc, '.atc-chip', 24); await popShot('aurora-' + sc);
        await ev("document.body.click(); 1"); await sleep(200);
        ok(`${sc}: popover closes on an outside click`, await ev("document.querySelector('.atc-pop').hidden"));
    }
    console.log('\n── SPA: Timeline → Attendance (used to need a reload)');
    await scheme('light'); await go(TL); await until("!!document.querySelector('.atc-time')"); await sleep(400);
    await ev("location.hash = '#/time-absence/attendence-record'; 1");
    ok('full widget boots after in-app navigation', await until("!!document.getElementById('total-time-summary')"));
    const sessions = "(() => { const t = document.querySelector('#total-time-summary .modern-table'); return !!t && /Current/.test(t.textContent) && t.querySelectorAll('tbody tr').length === 2; })()";
    ok('the panel waits for the report: both sessions shown, not just "Day total"', await until(sessions, 6000), await ev("(t => t ? t.innerText.replace(/\\s+/g, ' ').slice(0, 240) : 'no table: ' + (document.getElementById('total-time-summary')?.innerText || 'no panel').replace(/\\s+/g, ' ').slice(0, 200))(document.querySelector('#total-time-summary .modern-table'))"));
    await ev("window.__panel = document.getElementById('total-time-summary'); location.hash = '#/home/Timeline'; 1"); await until("!!document.querySelector('.atc-time')");
    await ev("location.hash = '#/time-absence/attendence-record'; 1");
    ok('back on Attendance: the same panel (games and all) returns, sessions intact', await until("document.getElementById('total-time-summary') === window.__panel") && await until(sessions, 6000), await ev("(t => t ? t.innerText.replace(/\\s+/g, ' ').slice(0, 240) : 'no table: ' + (document.getElementById('total-time-summary')?.innerText || 'no panel').replace(/\\s+/g, ' ').slice(0, 200))(document.querySelector('#total-time-summary .modern-table'))"));
    await sleep(1200); let s = await state();
    ok('chip leaves on Attendance; skin stays', !s.chip && s.skin === 'light', s);
    ok('side-nav collapse handle takes the theme (not #1a60a8)', await ev("getComputedStyle(document.querySelector('.collapse-sidebar i')).backgroundColor !== 'rgb(26, 96, 168)'"));
    await shot('att-aurora-light');
    ok('settings modal has no separate portal rows', await ev("(() => { document.querySelector('#total-time-summary .settings-button')?.click(); const m = document.querySelector('.settings-modal'); const r = !!m && !m.innerHTML.includes('portalSkin') && !m.innerHTML.includes('portalChip') && m.innerHTML.includes('Material You'); document.querySelector('.settings-modal-overlay, .settings-overlay')?.click(); return r; })()"));

    console.log('\n── Every theme: Material, Business');
    await themeRun([['material', 'my'], ['business', 'biz']]);
    console.log('\n── Every theme: Cyberpunk, Liquid');
    await themeRun([['retro-futuristic', 'cyber'], ['liquid', 'lg']]);
    console.log('\n── Material You dynamic colour');
    const inBox = "(() => { const b = s => document.querySelector('#total-time-summary ' + s).getBoundingClientRect(), c = b('.ws-time'), r = b('.ws-time-top .atc-r'), a = b('.ws-at'); return [r, a].every(x => x.left >= c.left - 1 && x.right <= c.right + 1 && x.bottom <= c.bottom + 1); })()";
    {
    const ATT = BASE + '#/time-absence/attendence-record', role = n => ev(`getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-${n}').trim()`), prefs = () => ev("JSON.parse(localStorage.getItem('attendancePrefs'))");
    const my = async (sc, p) => { await scheme(sc); await go(ATT, { displayTheme: 'material', ...p }); await until("!!document.querySelector('#total-time-summary .ws-time .atc-r')"); await sleep(1200); };
    const themeTab = "(async () => { document.querySelector('#total-time-summary .settings-button').click(); document.querySelector('[data-settings-tab=theme]').click(); await new Promise(r => setTimeout(r, 1600)); })()";
    await my('light', { myColor: 'purple', myStyle: 'soft' });
    ok('Purple · Soft: primary is material-color-utilities\' #685688', await role('primary') === '#685688', await role('primary'));
    ok('time card: the ring and Complete at sit inside the card', await ev(inBox));
    ok('time card: a primary-container hero, its text the on-colour', await ev("(() => { const c = document.createElement('i'), t = document.querySelector('#total-time-summary .ws-time'); document.body.append(c); const v = n => { c.style.color = 'var(--md-sys-color-' + n + ')'; return getComputedStyle(c).color; }; const r = getComputedStyle(t).backgroundColor === v('primary-container') && getComputedStyle(t.querySelector('.ws-big')).color === v('on-primary-container'); c.remove(); return r; })()"));
    ok('linear indicator: a gap before the track, a stop dot, wavy while checked in', await ev("(() => { const f = document.querySelector('#total-time-summary .ws-time .progress-fill'), b = f.parentElement; return getComputedStyle(b).backgroundImage.startsWith('linear-gradient') && getComputedStyle(b, '::after').content !== 'none' && document.getElementById('total-time-summary').classList.contains('atc-live') && getComputedStyle(f, '::after').maskImage !== 'none'; })()"));
    ok('no Aurora purple left on Work Rewards', await ev("getComputedStyle(document.querySelector('#total-time-summary .xpr-fill')).backgroundColor !== 'rgb(109, 91, 208)'"));
    ok('Google Sans Flex is requested and set on the panel', await ev("/Google\\+Sans\\+Flex/.test((document.getElementById('atc-x-fonts') || {}).href) && getComputedStyle(document.querySelector('#total-time-summary .ws-big')).fontFamily.includes('Google Sans Flex')"));
    ok('game tabs are single-colour Material icons', await ev("[...document.querySelectorAll('#total-time-summary .game-switch-btn svg')].every(x => getComputedStyle(x).maskImage !== 'none' && getComputedStyle(x.firstElementChild).display === 'none')"));
    await shot('att-my-purple-light'); await ev(themeTab);
    ok('Settings › Colour: 9 swatches drive the select (Green saved and applied)', await ev("(async () => { const w = document.querySelector('.atc-myp'); if (!w || w.children.length !== 9) return false; w.querySelector('[data-v=green]').click(); await new Promise(r => setTimeout(r, 1300)); return true; })()") && (await prefs()).myColor === 'green' && await role('primary') !== '#685688');
    ok('Settings › Hue: Custom shows the slider, dragging it saves a seed', await ev("(async () => { document.querySelector('.atc-myp [data-v=custom]').click(); await new Promise(r => setTimeout(r, 1300)); const h = document.querySelector('.atc-hue'); if (!h || !h.checkVisibility()) return false; h.value = 30; h.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 200)); h.dispatchEvent(new Event('change')); return true; })()") && (p => p.myColor === 'custom' && /^#[0-9a-f]{6}$/i.test(p.mySeed) && p.mySeed.toLowerCase() !== '#1a73e8')(await prefs()));
    ok('Settings › Contrast High: on-surface goes to black, saved', await ev("(async () => { document.querySelector('.settings-option:has(>[data-pref=myContrast]) [data-v=high]').click(); await new Promise(r => setTimeout(r, 1300)); return true; })()") && (await prefs()).myContrast === 'high' && await role('on-surface') === '#000000');
    await my('light', { myColor: 'teal', myStyle: 'bright', myMode: 'dark' });
    ok('Mode Dark under a light OS: dark tokens and dark skin', await ev("document.documentElement.hasAttribute('data-x-dark') && document.documentElement.dataset.attSkin === 'dark'"));
    await ev(themeTab); ok('Mode Dark under a light OS: every settings label is light text', await ev("[...document.querySelectorAll('#attendance-settings-modal .settings-option-label')].every(e => getComputedStyle(e).color === getComputedStyle(document.querySelector('#attendance-settings-modal')).color)"));
    await shot('att-my-teal-bright-dark');
    // Lowest text contrast on the hero bento card, each text against its tile or the card.
    const heroCon = String.raw`(() => { const v = c => c.match(/[\d.]+/g).slice(0, 3).map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4), l = c => { const [r, g, b] = v(c); return .2126 * r + .7152 * g + .0722 * b + .05; };
        const h = document.querySelector('.atc-bg.is-hero'); if (!h) return 0; return Math.min(...[...h.querySelectorAll('.atc-v-t,.atc-bg-n,.atc-bt-v,.atc-bt-v small,.atc-bt-k,.atc-bt-d')].filter(e => e.textContent).map(e => {
            const a = l(getComputedStyle(e).color), b = l(getComputedStyle(e.closest('.atc-bt') || h).backgroundColor); return Math.max(a, b) / Math.min(a, b); })); })()`;
    for (const [st, mode, lv] of [['bright', 'dark', ''], ['soft', 'dark', ''], ['bold', 'dark', 'high'], ['soft', 'light', 'medium']]) {
        await my('light', { myColor: 'purple', myStyle: st, myMode: mode, myContrast: lv || 'standard' });
        // The stand-in has no summary columns: EGP's markup for one.
        await ev(`document.querySelector('.attendence-inner').insertAdjacentHTML('afterbegin', '<div class="row mb-2"><div class="col-3"><h6>Last Working Day (Dec 22)</h6><div class="attendence-outer">' + ['Last Check-In|07:59 AM', 'Last Check-Out|05:29 PM', 'Total Hours|9.5'].map(x => x.split('|')).map(([k, v]) => '<div class="attendence-box"><small>' + k + '</small><strong>' + v + '</strong></div>').join('') + '</div></div></div>')`);
        await until("!!document.querySelector('.atc-bg.is-hero .atc-bt')");
        const r = await ev(heroCon); ok(`hero card text reads on its tiles: ${st} ${mode} ${lv || 'standard'} (contrast ≥ 4.5)`, r >= 4.5, r); }
    await my('dark', { myColor: 'custom', mySeed: '#FF6F00', myStyle: 'bold', myMode: 'light' });
    ok('Mode Light under a dark OS, Custom seed · Bold: light tokens, primary #994817', !(await ev("document.documentElement.hasAttribute('data-x-dark')")) && await role('primary') === '#994817', await role('primary'));
    await my('light', { myColor: 'baseline', myStyle: 'tonal' }); ok('unknown saved colour and style fall back to Blue · Soft', await role('primary') === '#495F8B', await role('primary'));
    }
    console.log('\n── Cyberpunk, user palette (Magenta Noir)'); await scheme('dark'); // host-parts gives this section its own browser
    await go(TL, { displayTheme: 'retro-futuristic', cyberBgPrimary: '#0a0512', cyberBgSecondary: '#170a26', cyberAccent: '#ff2a6d', cyberHighlight: '#d16bff', cyberPanelTint: '#8a2be2', cyberText: '#ffd6e8', cyberGlow: '#ff2a6d', cyberBorder: '#ff5c94' });
    await until("!!document.querySelector('.atc-time')"); await sleep(400); s = await state();
    ok('Cyberpunk scheme is built from the widget palette (primary = Highlight #d16bff, page bg #0a0512)', s.primary === '#d16bff' && s.bodyBg === 'rgb(10, 5, 18)', s);
    await shot('tl-cyber-magenta'); await zoom('time-cyber-magenta', '.atc-time');
    console.log('\n── Cyberpunk motion, portal background, settings drawer');
    await go(TL, { displayTheme: 'retro-futuristic', cyFx: 'full' }); await until("!!document.querySelector('.atc-time')"); await sleep(800);
    const anims = "document.getAnimations().filter(a => a.playState === 'running').map(a => a.animationName)";
    const run = await ev(anims);
    ok('Effects Full, Timeline: hazard crawl, scan sweep, title glitch and grid drift run', ['atcCyCrawl', 'atcCySweep', 'atcCyGlitch', 'atcCyGrid'].every(n => run.includes(n)), [...new Set(run)]);
    ok('…and pause with --x-anim (Just Business-style paused)', await ev("(() => { document.documentElement.style.setProperty('--x-anim', 'paused'); const n = document.getAnimations().filter(a => /^atcCy/.test(a.animationName) && a.playState === 'running' && a.effect.getTiming().iterations === Infinity).length; document.documentElement.style.removeProperty('--x-anim'); return n === 0; })()"));
    await scheme('dark', 'reduce'); const cyNames = "[...new Set([...document.querySelectorAll('*')].flatMap(e => [null, '::before', '::after'].map(q => getComputedStyle(e, q).animationName)).filter(n => /^atcCy/.test(n)))]";
    await go(TL, { displayTheme: 'retro-futuristic', cyFx: 'full' }); await until("!!document.querySelector('.atc-time')"); await sleep(800);
    { const n = await ev(anims); ok('reduced motion, Full: the portal still moves', ['atcCyCrawl', 'atcCySweep', 'atcCyGlitch', 'atcCyGrid'].every(k => n.includes(k)), n); }
    await go(TL, { displayTheme: 'retro-futuristic', cyFx: 'calm' }); await until("!!document.querySelector('.atc-time')"); { const n = await ev(cyNames); ok('reduced motion, Calm: no Cyberpunk animation', n.length === 0, n); } await scheme('dark');
    const endless = "[...new Set(document.getAnimations().filter(a => a.playState === 'running' && a.effect.getTiming().iterations === Infinity).map(a => a.animationName))]";
    for (const fx of ['calm', 'perf']) { await go(TL, { displayTheme: 'retro-futuristic', cyFx: fx }); await until("!!document.querySelector('.atc-time')"); await sleep(900); const n = await ev(endless); ok(`Effects ${fx}, Timeline: no endless animation`, n.length === 0, n); }
    ok('Effects perf: flat background, no card glow', await ev("(() => { const c = getComputedStyle(document.documentElement); return c.getPropertyValue('--x-mesh-d').trim() === 'none' && /transparent$/.test(c.getPropertyValue('--x-hero-shadow').trim()); })()"));
    await go(TL, { displayTheme: 'retro-futuristic', cyBg: 'image', cyBgUrl: 'https://example.com/hud.png', cyBgDim: 0.4 }); await until("!!document.querySelector('.atc-time')"); await sleep(800);
    ok('portal image: the page mesh is the image under scanlines and a 40% dim', await ev("(() => { const m = getComputedStyle(document.documentElement).getPropertyValue('--x-mesh'); return m.includes('hud.png') && m.includes('repeating-linear-gradient') && m.includes('0.40'); })()"));
    await shot('tl-cyber-image');
    await go(ATT, { displayTheme: 'retro-futuristic', cyberAccent: '#121212' }); await until("!!document.getElementById('total-time-summary')"); await sleep(1200);
    ok('settings drawer: chamfered, rows not cards, Portal Background row shown, contrast guard still fails dark-on-dark', await ev(String.raw`(() => { document.querySelector('#total-time-summary .settings-button').click(); document.querySelector('.settings-tab[data-settings-tab=theme]')?.click();
        const m = document.querySelector('.settings-modal'), o = [...m.querySelectorAll('.settings-option')].find(e => e.offsetParent), pb = m.querySelector('[data-pref=cyBg]'), ch = m.querySelector('.cyber-contrast-chip');
        return (getComputedStyle(m).cornerShape || '').includes('superellipse(0)') && getComputedStyle(o).backgroundColor === 'rgba(0, 0, 0, 0)' && !!pb && !!pb.offsetParent && !!m.querySelector('#cyber-bg-file-btn') && !!ch && ch.classList.contains('is-fail'); })()`));
    await sleep(600); await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1400, height: 1000, scale: 1 } }).then(x => fs.writeFileSync(path.join(OUT, 'settings-cyber.png'), Buffer.from(x.result.data, 'base64')));
    await go(ATT, { displayTheme: 'retro-futuristic', gameModeHidden: false, cyberPanelShape: 'notched', cyberBgPrimary: '#07091a', cyberBgSecondary: '#11142b', cyberAccent: '#fff200', cyberHighlight: '#00e5ff', cyberPanelTint: '#00e5ff', cyberText: '#fff200', cyberGlow: '#fff200', cyberBorder: '#fff200' }); await until("!!document.getElementById('total-time-summary')"); await sleep(1200);
    ok('the old default colours open as Night City, Chamfered, Calm', await ev("(() => { const c = getComputedStyle(document.documentElement), t = document.getElementById('total-time-summary'); return c.getPropertyValue('--rt-border-color').trim() === '#ff3b4e' && t.classList.contains('rt-shape-chamfered') && document.documentElement.dataset.cyFx === 'calm'; })()"));
    ok('Game Mode off: the title stops before the buttons, no label is cut, the day total is whole', await ev("(() => { const q = s => document.querySelector('#total-time-summary ' + s), t = q('.summary-title').getBoundingClientRect(), b = q('.bottom-control-bar').getBoundingClientRect(), d = [...document.querySelectorAll('#total-time-summary :is(.ws-big,.ws-at b,.ws-total-row td,.ws-rewards *)')].filter(e => e.offsetParent && !e.children.length); return t.right <= b.left + 1 && d.length > 3 && d.every(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === 'inline'); })()"));
    { const n = await ev(endless); ok('Effects calm, Attendance: no endless animation', n.length === 0, n); }
    await ev("document.querySelector('#total-time-summary .settings-button').click(); document.querySelector('.settings-tab[data-settings-tab=theme]')?.click(); 1"); await sleep(700);
    ok('Settings: nine palette cards, Night City marked, Effects as three buttons on Calm', await ev("(() => { const c = [...document.querySelectorAll('.cyber-palette-btn')], g = document.querySelector('.atc-cyfx'); return c.length === 9 && c.filter(b => b.classList.contains('active')).map(b => b.dataset.palette).join() === 'nightCity' && g.children.length === 3 && g.querySelector('[aria-pressed=true]').dataset.v === 'calm'; })()"));
    await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1400, height: 1000, scale: 1 } }).then(x => fs.writeFileSync(path.join(OUT, 'settings-cyber-default.png'), Buffer.from(x.result.data, 'base64')));
    await ev("document.querySelector('.atc-cyfx [data-v=full]').click(); 1"); await sleep(900);
    ok('Effects Full from Settings: saved and applied at once', await ev("document.documentElement.dataset.cyFx === 'full' && JSON.parse(localStorage.getItem('attendancePrefs')).cyFx === 'full'"));
    await go(ATT, { displayTheme: 'retro-futuristic', cyFx: 'full', gameModeHidden: true }); await until("!!document.querySelector('#total-time-summary .progress-fill')"); await sleep(1200); // Game Mode off hides the meter
    const bp = "[...document.querySelectorAll('#total-time-summary .progress-bar > .progress-fill, #total-time-summary .rt-hazard-strip')].map(e => getComputedStyle(e).backgroundPositionX)";
    const b1 = await ev(bp); await sleep(400); const b2 = await ev(bp);
    ok('widget, Full: the meter chevrons and the hazard strip crawl', b1.length === 2 && b1.every((v, i) => v !== b2[i]), [b1, b2]);
    console.log('\n── Glassmorphic palettes');
    const contr = String.raw`(() => { const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue('--md-sys-color-' + n).trim(), L = h => { const q = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * q[0] + .7152 * q[1] + .0722 * q[2]; },
        C = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
        return { on: C(v('on-surface'), v('surface-container')), osv: C(v('on-surface-variant'), v('surface-container')), pri: C(v('primary'), v('surface')), fill: C(v('on-primary'), v('primary')), a1: cs.getPropertyValue('--aurora-1').trim() }; })()`;
    for (const pal of ['glacier', 'sage', 'clay', 'graphite', 'tide', 'classic']) for (const sc of ['dark', 'light']) {
        await scheme(sc); await go(TL, { auPalette: pal }); await until("!!document.querySelector('.atc-time')"); await sleep(500); const c = await ev(contr), st = await state();
        if (pal === 'classic') ok(`classic ${sc}: the original scheme (primary ${PRIMARY_CLASSIC[+(sc === 'dark')]})`, st.primary === PRIMARY_CLASSIC[+(sc === 'dark')], { ...c, primary: st.primary });
        else ok(`${pal} ${sc}: type ≥ 4.5:1 on cards, primary ≥ 3:1 on the page, on-primary ≥ 4.5:1`, c.on >= 4.5 && c.osv >= 4.5 && c.pri >= 3 && c.fill >= 4.5, c);
        if (pal !== 'classic') await shot(`tl-au-${pal}-${sc}`);
    }
    await scheme('dark'); await go(ATT, { auPalette: 'clay' }); await until("!!document.getElementById('total-time-summary')"); await sleep(1500);
    ok('Attendance widget under a palette: --att-accent is the palette fill, --aurora-1 the palette accent', await ev("(() => { const w = getComputedStyle(document.getElementById('total-time-summary')); return w.getPropertyValue('--att-accent').trim() === getComputedStyle(document.documentElement).getPropertyValue('--x-fill').trim() && !/^#667eea$/i.test(w.getPropertyValue('--aurora-1').trim()); })()"));
    await shot('att-au-clay-dark');
    if (process.env.PROBE) { console.log('PROBE', JSON.stringify(await ev(process.env.PROBE))); process.exit(0); }
    console.log('\n── Web Theme (Plus)');
    const web = "'atcWeb' in document.documentElement.dataset";
    const row = "(() => { document.querySelector('#total-time-summary .settings-button')?.click(); const r = document.querySelector('.settings-modal [data-plus-only]'), v = !!r && getComputedStyle(r).display !== 'none' && !!r.querySelector('[data-pref=webTheme]'); document.querySelector('.settings-modal-overlay')?.click(); return r ? v : null; })()";
    await scheme('light'); await go(TL, {}, false);
    await until("!!document.querySelector('.atc-time')"); await sleep(400); s = await state();
    ok('free tier: no page skin, views or loader theme; the chip and time card stay', !s.skin && !(await ev(web)) && !(await ev("!!document.querySelector('.atc-view,.atc-pgrid')")) && s.chip && s.time, s);
    await ev("location.hash = '#/time-absence/attendence-record'; 1"); await until("!!document.getElementById('total-time-summary')"); await sleep(800);
    ok('free tier: Settings > Theme keeps the Web Theme row hidden', await ev(row) === false);
    await go(TL, { webTheme: false });
    await until("!!document.querySelector('.atc-time')"); await sleep(400); s = await state();
    ok('Plus, Web Theme off: the page keeps EGP\'s look; tokens still follow the theme for the chip', !s.skin && !(await ev(web)) && s.fam === 'aurora' && s.chip, s);
    await go(ATT); await until("!!document.querySelector('#rows .atc-lchip')"); await sleep(600);
    ok('Plus: Settings > Theme shows the Web Theme row', await ev(row) === true);
    await ev("document.querySelector('#total-time-summary .settings-button').click(); document.querySelector('.settings-modal .toggle-switch[data-pref=webTheme]').click(); document.querySelector('.settings-modal-overlay')?.click(); 1");
    ok('switched off live: skin, row chips, tags and hidden host parts all come off', await until(`!document.documentElement.dataset.attSkin && !(${web}) && !document.querySelector('.atc-lchip,.atc-bento,.atc-legend,#attendence-record-tab .atc-hide,tr[data-atc-k]')`, 4000)
        && JSON.parse(await ev("localStorage.getItem('attendancePrefs')")).webTheme === false);
    await ev("document.querySelector('#total-time-summary .settings-button').click(); document.querySelector('.settings-modal .toggle-switch[data-pref=webTheme]').click(); document.querySelector('.settings-modal-overlay')?.click(); 1");
    ok('switched on again: the skin and row chips come back', await until(`document.documentElement.dataset.attSkin === 'light' && (${web}) && !!document.querySelector('#rows .atc-lchip')`, 4000));
    console.log('\n── Icons, USA clocks, Float, laptop layout (EGP markup injected where the stand-in has none)');
    await go(TL); await until("!!document.querySelector('.atc-chip')"); await sleep(600);
    await ev(`(() => { const row = document.querySelector('.box-widget').parentElement;
        row.insertAdjacentHTML('beforeend', '<div class="box-widget h-100" id="usa-x"><span class="box-widget-title d-flex justify-content-lg-start">USA <span class="d-flex gap-4 mx-4">'
            + [137, 80, 64, 173].map(n => '<small class="color-theme fw-bold"><iframe src="https://freesecure.timeanddate.com/clock/i6eupqji/n' + n + '/fs10/tct/pct/ts1/ta1" width="65" height="13"></iframe></small>').join('')
            + '</span></span><a class="carousel-control-next" role="button"><span class="carousel-control-next-icon"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg></span></a></div>');
        document.body.insertAdjacentHTML('afterbegin', '<div class="sidebar" id="sidebarNav"><div class="sidebar-icons"><ul class="list-unstyled"><li class="sd-icon"><a class="sidebar-icons-link" title="Early Coming / Late Sitting Approval"><svg width="21" height="6" viewBox="0 0 21 6"><path d="M0 0h21v6H0z" fill="white"/></svg></a></li></ul></div></div>');
        document.querySelector('.header-icons').insertAdjacentHTML('beforeend', '<div class="bg-iconEmp cursor-pointer"><a class="icon-link" style="width:135px"><i class="fas fa-address-card me-1"></i> Assign Practice </a></div>');
        const fig = (n, a, w) => '<div class="gp-user-vertical-fig position-relative w-45">' + (w ? '<div class="comments-icon"><img src="/Content/images/comment-dots-Regular.svg"></div>' : '') + '<div class="fig-pod"><a><img alt="..."></a></div><figcaption><strong>' + n + '</strong><small>' + a + '</small></figcaption></div>';
        row.insertAdjacentHTML('beforeend', '<div class="box-widget h-50" id="aw-x"><app-company-awards-widget><div class="gp-performers"><div class="d-flex mb-2"><div class="d-flex gap-3"><div class="box-widget-title-new active"> Company Awards <span><i id="add-eom-tom-request-btn" class="fa fa-plus"></i></span></div><div class="box-widget-title-new"> Idea Nomination </div></div><div><small><a>More Info</a></small></div></div>'
            + '<div id="myTabContent" class="tab-content d-block"><div class="tab-pane active"><div class="carousel slide"><div class="carousel-inner"><div class="carousel-item active"><div class="d-flex">' + fig('Muhammad Aasim', 'Stand OUT Performer', 0) + fig('Muzamil Manzoor', 'Star Performer', 1) + '</div></div></div></div>'
            + '<a class="carousel-control-next" role="button"><span class="carousel-control-next-icon"></span></a></div></div></div><div class="modal fade" id="add-eom-tom-modal"></div></app-company-awards-widget></div>'); return 1; })()`);
    await sleep(1600);
    ok('USA: the timeanddate iframes give way to themed zone clocks (Pacific first, as EGP orders them)', await ev(String.raw`(() => { const c = [...document.querySelectorAll('#usa-x .atc-clk')], f = document.querySelector('#usa-x iframe');
        const pac = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles', timeZoneName: 'short' }).format(new Date());
        return c.length === 4 && c.every(e => /^\d{1,2}:\d{2} [AP]M [A-Z]{2,5}$/.test(e.textContent)) && c[0].textContent === pac && getComputedStyle(f).display === 'none' && getComputedStyle(c[0].parentElement).backgroundColor !== 'rgba(0, 0, 0, 0)'; })()`));
    ok('Company Awards is laid out as Promotion (tabs, add, More, pager, person tiles); its add-award modal stays out of the hidden content', await ev("(() => { const c = document.getElementById('aw-x'), v = c.querySelector(':scope > .atc-view'); return !!v && v.querySelectorAll('.atc-v-seg > span').length === 2 && v.querySelectorAll('.atc-v-pr.is-award').length === 2 && !!v.querySelector('.atc-v-pg [aria-label=Next]') && !!v.querySelector('[aria-label=\"Add an award\"]') && v.querySelectorAll('.atc-v-pr [aria-label=\"Send wishes\"]').length === 1 && getComputedStyle(c.querySelector('.gp-performers')).display === 'none' && getComputedStyle(c.querySelector('app-company-awards-widget')).display === 'contents' && c.querySelector('#add-eom-tom-modal').parentElement.tagName === 'APP-COMPANY-AWARDS-WIDGET'; })()"));
    ok('modal close buttons: a themed close symbol at full opacity, not the Bootstrap black × image', await ev("(() => { document.body.insertAdjacentHTML('beforeend', '<div class=\"modal-header\" id=\"mc-x\"><button type=\"button\" class=\"btn-close\"></button></div>'); const b = document.querySelector('#mc-x .btn-close'), c = getComputedStyle(b), p = getComputedStyle(b, '::before'), osv = getComputedStyle(document.documentElement).getPropertyValue('--md-sys-color-on-surface-variant').trim(), probe = document.createElement('i'); probe.style.color = osv; document.body.append(probe); const want = getComputedStyle(probe).color; probe.remove(); const r = c.backgroundImage === 'none' && c.opacity === '1' && p.webkitMaskImage.includes('data:image/svg') && c.color === want; document.getElementById('mc-x').remove(); return r; })()"));
    ok('carousel arrows left in a restyled card are the 28px pager button with a symbol', await ev("(() => { const a = document.querySelector('#usa-x .carousel-control-next'), s = a.querySelector('svg'), b = a.getBoundingClientRect(); return Math.round(b.width) === 28 && getComputedStyle(a).backgroundColor !== 'rgba(0, 0, 0, 0)' && getComputedStyle(s).webkitMaskImage.includes('data:image/svg'); })()"));
    ok('rail: EC/LS (a 21 × 6 wordmark svg) draws a whole 24px symbol', await ev("(() => { const s = document.querySelector('#sidebarNav .sidebar-icons-link svg'), b = s.getBoundingClientRect(); return Math.round(b.width) === 24 && Math.round(b.height) === 24 && getComputedStyle(s).webkitMaskImage.includes('data:image/svg'); })()"));
    ok('1400 px: Assign Practice is icon-only (EGP pins it at 135px); the time card stays one row (values beside the countdown, which hugs its text), nothing clipped', await ev("(() => { const a = document.querySelector('.header-icons .bg-iconEmp .icon-link'), t = document.querySelector('.atc-time'), tm = t.querySelector('.atc-tm'), tg = t.querySelector('.atc-tg'), r = document.createRange(); r.selectNodeContents(tm.querySelector('.atc-big')); const m = tm.getBoundingClientRect(), g = tg.getBoundingClientRect(); return a.getBoundingClientRect().width < 60 && g.left >= m.right - 1 && g.top < m.bottom && m.width - r.getBoundingClientRect().width < 40 && ![...t.querySelectorAll('.atc-tm > *, .atc-tg b, .atc-tg i')].some(e => e.scrollWidth > e.clientWidth + 1); })()"));
    ok('chip Float: its label survives paint() and it sits beside Open attendance', await ev("(() => { document.querySelector('.atc-chip-b').click(); return 1; })()") && await sleep(1500) === undefined
        && await ev("(() => { const b = document.querySelector('.atc-pop [data-act=float]'); return !!b && /Float/.test(b.textContent) && !!b.querySelector('svg') && b.getBoundingClientRect().width > 50; })()"));
    // A trusted click (CDP input, so it carries user activation): the real Document Picture-in-Picture path, unstubbed.
    const fb = await ev("(() => { const r = document.querySelector('.atc-pop [data-act=float]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: fb.x, y: fb.y, button: 'left', clickCount: 1 });
    await sleep(1800);
    const real = await ev("(() => { const w = documentPictureInPicture.window; return w ? { time: (w.document.querySelector('.time') || {}).textContent, face: !!w.document.querySelector('button.mood'), w: w.innerWidth, h: w.innerHeight } : null; })()");
    ok('chip Float, real click: Chrome opens the floating window with the countdown', !!real && /^\d\d:\d\d:\d\d$/.test(real.time) && real.face, real);
    await ev("(() => { const w = documentPictureInPicture.window; if (w) w.close(); document.querySelector('.atc-chip-b').click(); return 1; })()"); await sleep(600);
    ok('chip Float opens the widget float off Attendance with the shell time; its face closes it', await ev(String.raw`(async () => {
        const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:0;top:0;width:240px;height:80px;border:0'; document.body.append(f); let closed = 0; f.contentWindow.close = () => { closed++; };
        documentPictureInPicture.requestWindow = async () => f.contentWindow; document.querySelector('.atc-pop [data-act=float]').click(); await new Promise(r => setTimeout(r, 1400));
        const d = f.contentDocument, t = d.querySelector('.time'); const r = !!t && /^\d\d:\d\d:\d\d$/.test(t.textContent) && !!d.body.style.getPropertyValue('--att-accent'); d.querySelector('.mood').click(); f.remove(); return r && closed === 1; })()`));
    api.oldWidget = true; await go(TL); await until("!!document.querySelector('.atc-chip')"); await sleep(800);
    await ev("document.querySelector('.atc-chip-b').click(); 1"); await sleep(500);
    const fo = await ev("(() => { const b = document.querySelector('.atc-pop [data-act=float]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
    if (fo) for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: fo.x, y: fo.y, button: 'left', clickCount: 1 });
    await sleep(1800);
    const sf = await ev("(() => { const w = documentPictureInPicture.window; if (!w) return null; const r = { time: w.document.querySelector('.time').textContent, label: w.document.querySelector('.label').textContent, face: w.document.querySelector('button.mood').textContent, bg: w.document.body.style.getPropertyValue('--sc') }; w.close(); return r; })()");
    ok('under a widget without ATC.float the chip still floats, in the shell\'s own window (real click)', !!fo && !!sf && /^\d+:\d\d:\d\d$/.test(sf.time) && sf.label === 'Left in shift' && !!sf.face && !!sf.bg, { fo, sf });
    api.oldWidget = false; await go(TL); await until("!!document.querySelector('.atc-chip')");
    await ev("location.hash = '#/time-absence/attendence-record'; 1"); await until("!!document.getElementById('total-time-summary')"); await sleep(1000);
    const cols = () => ev("getComputedStyle(document.getElementById('total-time-summary')).gridTemplateColumns.split(' ').length");
    ok('widget workspace at 1400 px: still three columns (320 px sides)', await cols() === 3 && /^320px/.test(await ev("getComputedStyle(document.getElementById('total-time-summary')).gridTemplateColumns")));
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 1000, deviceScaleFactor: 1, mobile: false }); await sleep(400);
    ok('widget workspace at 1366 px: the right column drops under the other two', await cols() === 2);
    await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
    // desk: a quote already there, the menu still adds another
    const addQ = async (t) => { await ev("document.querySelector('#total-time-summary .desk-kebab').click(); document.querySelector('#total-time-summary .desk-menu [data-desk=add]').click(); 1");
        return ev(`(() => { const f = document.querySelector('#total-time-summary .desk-edit'); if (!f) return null; f.querySelector('textarea').value = ${JSON.stringify(t)}; f.querySelector('[type=submit]').click(); return JSON.parse(localStorage.getItem('customQuotes') || 'null'); })()`); };
    await ev("(() => { const d = document.querySelector('#total-time-summary .desk'); if (!d.querySelector('.desk-kebab')) { d.querySelector('[data-desk=edit]').click(); const f = d.querySelector('.desk-edit'); f.querySelector('textarea').value = 'First'; f.querySelector('[type=submit]').click(); } return 1; })()");
    const n0 = await ev("JSON.parse(localStorage.getItem('customQuotes') || '[]').length"), qs = await addQ('Second line');
    const lbl = await ev("(() => { document.querySelector('#total-time-summary .desk-kebab').click(); const t = document.querySelector('#total-time-summary .desk-menu .desk-ml:last-of-type').textContent; document.querySelector('#total-time-summary .desk-kebab').click(); return t; })()");
    ok('desk card: with a quote showing, "Add another quote…" adds one (not an edit) and the menu counts them', !!qs && qs.length === Math.max(n0, 1) + 1 && qs[qs.length - 1].text === 'Second line' && /of \d+/.test(lbl), { n0, qs, lbl });
    console.log('\n── Modals in dark (EGP greys and light panels)');
    await scheme('dark'); await go(TL, { displayTheme: 'material' }); await until("!!document.querySelector('.atc-chip')"); await sleep(600);
    ok('dark: EGP modal titles, labels and light panels read on the themed surface (contrast ≥ 4.5 / 3)', await ev(String.raw`(() => {
        document.body.insertAdjacentHTML('beforeend', '<div class="modal show" id="md-x" style="display:block"><div class="modal-dialog"><div class="modal-content"><div class="modal-header"><h5 class="modal-title" style="color:#444">Change Password</h5><button type="button" class="btn-close"></button></div><div class="modal-body"><div style="background:#fff"><label class="control-label" style="color:#666">Sibling(s) working in MTBC.</label></div><p class="text-blue">Best of luck</p></div><div class="modal-footer"><button class="btn btn-info">Save</button></div></div></div></div>');
        const P = s => s.match(/[\d.]+/g).map(Number), L = c => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
        const cr = (a, b) => { const x = L(P(a)), y = L(P(b)); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }, q = x => document.querySelector('#md-x ' + x), c = (e, p) => getComputedStyle(e)[p];
        const surf = c(q('.modal-content'), 'backgroundColor'), inner = c(q('.modal-body > div'), 'backgroundColor'), lbg = P(inner)[3] === 0 ? surf : inner, btn = q('.btn-info');
        const r = cr(c(q('.modal-title'), 'color'), surf) >= 4.5 && cr(c(q('.control-label'), 'color'), lbg) >= 3 && cr(c(q('.text-blue'), 'color'), surf) >= 3 && cr(c(btn, 'color'), c(btn, 'backgroundColor')) >= 3;
        document.getElementById('md-x').remove(); return r; })()`));
    console.log('\n── Liquid Glass engine (a stripes image in IndexedDB behind the glass)');
    await go(TL, { displayTheme: 'liquid' }); await until("!!document.querySelector('.atc-time')");
    await ev(`new Promise(res => { const c = document.createElement('canvas'); c.width = c.height = 480; const x = c.getContext('2d');
        for (let i = 0; i < 20; i++) { x.fillStyle = i % 2 ? '#f2f2f2' : '#101010'; x.fillRect(i * 24, 0, 24, 480); } x.fillStyle = '#ff3c3c'; for (let y = 30; y < 480; y += 90) x.fillRect(0, y, 480, 3);
        c.toBlob(b => { const o = indexedDB.open('attendanceImageBox', 1); o.onupgradeneeded = () => o.result.createObjectStore('images');
            o.onsuccess = () => { const t = o.result.transaction('images', 'readwrite'); t.objectStore('images').put(b, 'liquid'); t.oncomplete = () => res(1); }; }); })`);
    await go(TL, { displayTheme: 'liquid', lgBg: 'image', lgBgUrl: 'idb:1' }); await until("!!document.querySelector('.atc-time')");
    ok('Liquid, image background: the WebGL engine takes the glass (html.lg-gl, one canvas)', await until("document.documentElement.classList.contains('lg-gl') && document.querySelectorAll('#atc-lg-canvas').length === 1", 8000));
    await sleep(1200); await shot('tl-lg-engine'); await zoom('lg-engine-card', '.box-widget', 30);
    ok('…and idles: no WebGL draws in 2 s without input', await ev(`new Promise(r => { const P = WebGLRenderingContext.prototype, d = P.drawArrays; let n = 0; P.drawArrays = function () { n++; return d.apply(this, arguments); };
        setTimeout(() => { P.drawArrays = d; r(n === 0 || n); }, 2000); })`) === true);
    const drawsWhileMoving = async () => { await ev("(() => { const P = WebGLRenderingContext.prototype, d = P.drawArrays; window.__n = 0; window.__d = d; P.drawArrays = function () { window.__n++; return d.apply(this, arguments); }; return 1; })()");
        for (let i = 0; i < 12; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 200 + i * 60, y: 200 + i * 20 }); await sleep(60); }
        await sleep(400); return ev("(() => { WebGLRenderingContext.prototype.drawArrays = window.__d; return window.__n; })()"); };
    ok('the pointer wakes it for the cursor light', await drawsWhileMoving() > 0);
    await ev(`localStorage.setItem('attendancePrefs', JSON.stringify({ ...JSON.parse(localStorage.getItem('attendancePrefs')), lgHoverFx: false })); dispatchEvent(new StorageEvent('storage', { key: 'attendancePrefs' })); 1`); await sleep(1500);
    const still = await drawsWhileMoving();
    ok('Hover Effects off: the pointer no longer wakes it, and the CSS hover rules switch off (html.lg-nofx)', still === 0 && await ev("document.documentElement.classList.contains('lg-nofx')"), still);
    await ev(`localStorage.setItem('attendancePrefs', JSON.stringify({ ...JSON.parse(localStorage.getItem('attendancePrefs')), displayTheme: 'material' })); dispatchEvent(new StorageEvent('storage', { key: 'attendancePrefs' })); 1`);
    ok('switching theme tears it down (no canvas, no lg-gl, no Liquid CSS)', await until("!document.getElementById('atc-lg-canvas') && !document.documentElement.classList.contains('lg-gl') && !document.getElementById('atc-lg-css')"));
    for (const pal of ['ocean', 'violet', 'graphite', 'green']) {
        await go(TL, { displayTheme: 'liquid', lgPalette: pal }); await until("!!document.querySelector('.atc-time')");
        ok(`${pal}: Background › Palette image (the default) loads its image into the engine`, await until("document.documentElement.classList.contains('lg-gl')", 8000));
        await sleep(800); await shot('tl-lg-' + pal); await send('Page.navigate', { url: BASE + '#/time-absence/attendence-record' }); await until("!!document.getElementById('total-time-summary')"); await sleep(1500); await shot('att-lg-' + pal);
    }
    await ev("document.querySelector('#total-time-summary .settings-button').click(); document.querySelector('[data-settings-tab=theme]').click(); 1"); await sleep(500); await zoom('lg-settings', '.settings-modal', 8);
    const acc = await ev("(() => { const d = document.querySelector('.lg-optics'), seen = s => document.querySelector(s).checkVisibility(); return [!!d, !!d && !d.open, !seen('[data-pref=lgRefract]'), seen('.atc-lgp'), !seen('[data-pref=lgAccent]')]; })()");
    ok('Theme tab: the sliders sit closed under Glass Optics; Glass Colors only for Custom', acc.every(Boolean), acc);
    ok('…picking Custom shows Glass Colors', await ev("(() => { const s = document.querySelector('[data-pref=lgPalette]'); s.value = 'custom'; return document.querySelector('[data-pref=lgAccent]').checkVisibility(); })()"));
    const peek = String.raw`(() => { const m = document.getElementById('attendance-settings-modal'), s = m.querySelector('[data-pref=lgRefract]'), row = s.closest('.settings-option'), o = e => +getComputedStyle(e).opacity;
        const other = [...m.querySelectorAll('.settings-option')].find(r => r !== row && !r.contains(row) && r.checkVisibility());
        return { overlay: o(document.getElementById('settings-modal-overlay')), row: o(row), other: other ? o(other) : null, bg: getComputedStyle(m).backgroundImage, blur: getComputedStyle(m).backdropFilter }; })()`;
    await ev("(d => { d.open = true; const s = document.querySelector('[data-pref=lgRefract]'); s.scrollIntoView({ block: 'center' }); const r = s.getBoundingClientRect(); s.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: r.left + 4, clientY: r.top + r.height / 2 })); return 1; })(document.querySelector('.lg-optics'))"); await until("+getComputedStyle(document.getElementById('settings-modal-overlay')).opacity === 0", 3000); await sleep(200);
    const pk = await ev(peek); await shot('settings-peek');
    ok('dragging a Settings slider: backdrop and the other rows fade out, the panel loses its glass, the dragged row stays', pk.overlay === 0 && pk.other === 0 && pk.row === 1 && pk.bg === 'none' && pk.blur === 'none', pk);
    await ev("window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); 1"); await until("+getComputedStyle(document.getElementById('settings-modal-overlay')).opacity === 1", 3000); await sleep(200);
    const pk2 = await ev(peek);
    ok('…letting go brings everything back', pk2.overlay > 0 && pk2.other === 1 && pk2.row === 1 && pk2.bg !== 'none', pk2);
    const rows = await ev(`(() => { const v = p => document.querySelector('[data-pref=' + p + ']').closest('.settings-option').checkVisibility(), t = document.getElementById('theme-selector'), was = [v('auBg'), v('lgHoverFx'), v('lgPalette')];
        t.value = 'glassmorphic'; t.dispatchEvent(new Event('change')); return was.concat(v('auBg'), v('lgHoverFx'), v('lgPalette')); })()`);
    ok("Aurora's Background rows are hidden under Liquid and show on switching; Hover Effects stays (shared); Liquid's hide", rows.join() === 'false,true,true,true,true,false', rows);
    ok('the old Neumorphic Depth / Fluid Gradients toggles are gone', await ev("!document.querySelector('[data-pref=neumorphicDepth],[data-pref=fluidGradients]')"));
    await ev("document.querySelector('.lg-optics>summary').click(); 1"); await sleep(300); await zoom('lg-settings-open', '.settings-modal', 8);
    for (const sc of ['dark', 'light']) {
        await scheme(sc); await go(TL, { auBg: 'image', auBgUrl: 'https://github.com/script-handler/Custom-Scripts/blob/main/glass-theme-bg/violet-glass.png?raw=true' }); await until("!!document.querySelector('.atc-time')");
        ok(`Aurora (${sc}): its own image (a github.com page link) sits behind frosted CSS glass, no refraction engine`, await until("/violet-glass\\.png|blob:/.test(document.getElementById('atc-lg-bg')?.textContent || '') && !document.getElementById('atc-lg-canvas') && !document.documentElement.classList.contains('lg-gl')", 8000));
        await sleep(800); await shot('tl-aurora-image-' + sc);
    }
    for (const th of ['glassmorphic', 'liquid']) {
        await go(BASE + '#/time-absence/attendence-record', { displayTheme: th, lgBg: 'mesh' }); await until("!!document.querySelector('.side-nav-tab')"); await sleep(600);
        ok(`${th}: the side nav keeps EGP's own position (fixed, or absolute as .admin-nav-tab on Time & Absence), so the page isn't pushed down`, await ev("['fixed', 'absolute'].includes(getComputedStyle(document.querySelector('#global-portal .side-nav-tab')).position)"));
    }
    await scheme('dark');
    // PERF=1: main-thread cost per second on Timeline at 4× CPU throttle while a real mouse crosses the cards (hover, spotlight) and
    // the page scrolls, then 2 s with no input: Aurora, Liquid in CSS, Liquid with the engine bending an image.
    if (process.env.PERF) {
        await send('Performance.enable');
        const metrics = async () => Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value]));
        const cost = (a, b) => { const s = b.Timestamp - a.Timestamp, f = k => ((b[k] - a[k]) / s * 1000).toFixed(0).padStart(4); return `script ${f('ScriptDuration')} · style ${f('RecalcStyleDuration')} · layout ${f('LayoutDuration')} · all tasks ${f('TaskDuration')} ms/s`; };
        const LQ = { displayTheme: 'liquid', lgBg: 'mesh' };
        for (const [label, prefs] of [['Aurora          ', {}], ['Liquid, CSS     ', LQ], ['Liquid, no hover', { ...LQ, lgHoverFx: false }], ['Liquid + engine ', { ...LQ, lgBg: 'image', lgBgUrl: 'idb:1' }]]) {
            await go(TL, prefs); await until("!!document.querySelector('.atc-time')"); await sleep(1500); await send('Emulation.setCPUThrottlingRate', { rate: 4 });
            let a = await metrics();
            for (let i = 0; i < 60; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 120 + (i * 53) % 1200, y: 120 + (i * 31) % 520 }); if (i % 15 === 14) await ev('scrollBy(0, 40); 1'); await sleep(40); }
            let b = await metrics(); console.log(`  · ${label} moving: ${cost(a, b)}`);
            await sleep(700); a = await metrics(); await sleep(2000); b = await metrics(); console.log(`  · ${label} idle:   ${cost(a, b)}`);
            await send('Emulation.setCPUThrottlingRate', { rate: 1 });
        }
    }
    await scheme('light');
    console.log('\n── Clear Crystal (Liquid Glass: no frost, readable over any wallpaper)'); await scheme('dark'); // host-parts gives this section its own browser
    { const w = fs.readFileSync(path.join(ROOT, 'AttendanceTimeCheckerPlus.js'), 'utf8'), i = w.indexOf('function lgMove(p)'), lgMove = new Function(w.slice(i, w.indexOf('    function loadPreferences', i)) + 'return lgMove;')();
        const def = { lgAccent: '#64B5F6', lgInk: '#101B2D', lgHi: '#F4F8FF', lgClarity: 'regular', lgBg: 'auto', lgBgUrl: '', lgBgDim: .15, lgRefract: 1, lgEdge: 1, lgChroma: 1, lgFrost: 1.6, lgTint: 1, lgSpec: 1, lgLegible: 1 }, to = p => lgMove({ ...p }).lgPalette;
        const got = [to({ lgPalette: 'ocean', ...def }), to({ lgPalette: 'ocean', ...def, lgBg: 'image' }), to({ lgPalette: 'ocean', ...def, lgFrost: 2 }), to({ lgPalette: 'graphite', ...def }), to({ lgPalette: 'ocean', lgV: 1, ...def }), to({ displayTheme: 'material' }), { lgPalette: 'violet', lgV: 1, ...lgMove({ lgPalette: 'ocean', ...def }) }.lgPalette, { lgPalette: 'graphite', lgV: 1, ...lgMove({}) }.lgPalette];
        ok('untouched Arctic moves to Violet once; a changed Arctic, another palette and a later pick stay; the cloud copy merges the same way', got.join() === 'violet,ocean,ocean,graphite,ocean,,violet,graphite', got); }
    // Glass alone (Teal's and Dusk's images are on another site, blocked here; liquid-contrast.js covers every palette by calculation): the page's own paint hidden, the canvas pixels inside every slab against 88% white type. Rims (14 px) carry no text.
    const glassLow = async () => { await ev("(() => { const s = document.createElement('style'); s.id = 'bare'; s.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}body *:not(#atc-lg-canvas){opacity:0!important}'; document.head.append(s); })()"); await sleep(700);
        const shotB = (await send('Page.captureScreenshot', { format: 'png' })).result.data;
        const r = await ev("(async () => { const i = new Image(); i.src = 'data:image/png;base64," + shotB + "'; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); const li = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; let low = 99, n = 0; for (const e of document.querySelectorAll('.box-widget:not(.box-widget .box-widget),.main-attendance-table,#total-time-summary:not(.game-mode-off) :is(.ws-card,.xpr),#total-time-summary.game-mode-off')) { const b = e.getBoundingClientRect(), x = Math.round(b.left + 16), y = Math.round(Math.max(b.top + 16, 64)), w = Math.round(b.width - 32), h = Math.round(Math.min(b.bottom - 16, innerHeight) - y); if (w < 20 || h < 10 || x < 0) continue; n++; const d = c.getImageData(x, y, w, h).data, v = []; for (let k = 0; k < d.length; k += 28) v.push(.2126 * li(d[k]) + .7152 * li(d[k + 1]) + .0722 * li(d[k + 2])); v.sort((p, q) => q - p); low = Math.min(low, .8 / (v[Math.floor(v.length * .02)] + .05)); } document.getElementById('bare').remove(); return { low: +low.toFixed(2), n }; })()"); return r; };
    for (const [name, prefs] of [...['violet', 'ocean', 'graphite', 'green'].map(k => [k, { lgPalette: k }]), ['a pure white image', { lgBg: 'image', lgBgUrl: 'https://example.com/atc-white.svg', lgBgDim: 0 }]]) {
        await go(TL, { displayTheme: 'liquid', ...prefs }); const on = await until("document.documentElement.classList.contains('lg-gl')", 8000); await sleep(500);
        if (!on) { ok(name + ': the engine draws the glass', false, 'no lg-gl'); continue; }
        const g = await glassLow(); ok(name + ': secondary text on every card is 4.5:1 or better on the real pixels', g.n > 3 && g.low >= 4.5, g); }
    const BLUR = "[...document.querySelectorAll('body *')].filter(e => e.checkVisibility() && /blur/.test(getComputedStyle(e).backdropFilter)).map(e => e.className || e.tagName).slice(0, 5)";
    const PILL = "[...document.querySelectorAll('body *')].filter(e => { if (!e.checkVisibility() || e.closest('.toggle-switch,.navbar-brand,.atc-r')) return false; const b = e.getBoundingClientRect(), c = getComputedStyle(e), r = parseFloat(c.borderTopLeftRadius) || 0; return b.height >= 22 && b.width > b.height * 1.3 && r >= b.height / 2 - .5 && !/superellipse\\(2\\)|squircle/.test(c.cornerShape || '') && (c.backgroundColor !== 'rgba(0, 0, 0, 0)' || c.backgroundImage !== 'none' || c.boxShadow !== 'none'); }).map(e => e.className || e.tagName).slice(0, 5)";
    await go(TL, { displayTheme: 'liquid' }); await until("document.documentElement.classList.contains('lg-gl')", 8000); await sleep(600);
    { const b = await ev(BLUR), q = await ev(PILL); ok('Timeline: nothing is frosted, no pill shapes', !b.length && !q.length, [b, q]); }
    for (const gm of [true, false]) { await go(ATT, { displayTheme: 'liquid', gameModeHidden: gm }); await until("!!document.querySelector('#total-time-summary .ws-time') && document.documentElement.classList.contains('lg-gl')", 9000); await sleep(1200);
        const b = await ev(BLUR), q = await ev(PILL); ok('Attendance, Game Mode ' + (gm ? 'on' : 'off') + ': nothing is frosted, no pill shapes', !b.length && !q.length, [b, q]);
        ok(gm ? '…each card is its own slab, the panel around them is not' : '…the panel is the one slab', await ev("(() => { const v = e => getComputedStyle(e).getPropertyValue('--lg').trim(), t = document.getElementById('total-time-summary'), k = t.querySelector('.ws-time'); return " + (gm ? "v(k) === 'card' && getComputedStyle(t).paddingTop === '0px'" : "v(t) === 'card' && v(k) === 'none'") + "; })()")); await shot('att-crystal-' + (gm ? 'on' : 'off')); }
    for (const th of ['liquid', 'glassmorphic', 'business']) { await go(ATT, { displayTheme: th, gameModeHidden: false }); await until("!!document.querySelector('#total-time-summary .ws-rewards em')", 9000); await sleep(900);
        ok(th + ', Rewards row: the XP and the achievements do not overlap', await ev("(() => { const r = q => document.querySelector('#total-time-summary ' + q).getBoundingClientRect(), a = r('.ws-rw-xp em'), b = r('.ws-rw-ach'); return a.width > 0 && b.width > 0 && (a.bottom <= b.top + 1 || b.bottom <= a.top + 1 || a.right <= b.left || b.right <= a.left); })()")); }
    // Unslopped themes: no colour gradient, coloured glow, text shadow, tracked capitals or endless motion in the chrome; solid pop-ups; one frame.
    const SLOP = `(() => { const root = [...document.querySelectorAll('#total-time-summary,.settings-modal.active,.atc-pop:not([hidden]),#global-portal .box-widget,#global-portal .atc-bg')], out = {}, N = [null, '::before', '::after'];
        const hue = c => { const m = /rgba?\\(([\\d.]+), ([\\d.]+), ([\\d.]+)(?:, ([\\d.]+))?/.exec(c); return m && (m[4] === undefined || +m[4] > .04) && Math.max(m[1], m[2], m[3]) - Math.min(m[1], m[2], m[3]) > 40; };
        for (const r of root) for (const e of [r, ...r.querySelectorAll('*')]) { if (e.closest('svg,.ach-md,.ks,.aim-hud,.pool-hud,.ludo-root') || !e.getClientRects().length) continue;
            for (const ps of N) { const c = getComputedStyle(e, ps), add = k => { const n = k + (ps || '') + ' ' + e.className; out[n] = (out[n] || 0) + 1; }; if (ps && (c.content === 'none' || c.display === 'none')) continue;
                if (/gradient/.test(c.backgroundImage) && new Set(c.backgroundImage.match(/rgba?\\([^)]*\\)/g)).size > 1) add('gradient'); if (c.textShadow !== 'none') add('text-shadow'); if (!ps && c.textTransform === 'uppercase' && parseFloat(c.letterSpacing) > .3) add('caps');
                if (c.boxShadow !== 'none' && c.boxShadow.split(/,(?![^(]*\\))/).some(s => { const b = s.match(/-?[\\d.]+px/g); return b && parseFloat(b[2]) > 3 && hue(s); })) add('glow'); if (!ps && c.animationName !== 'none' && c.animationIterationCount === 'infinite') add('loop'); } }
        return Object.keys(out); })()`;
    for (const [th, sc] of [['glassmorphic', 'dark'], ['glassmorphic', 'light'], ['business', 'light']]) { await scheme(sc);
        await go(TL, { displayTheme: th }); await until("!!document.querySelector('.atc-time')"); await ev("document.querySelector('.atc-chip-t').click(); 1"); await sleep(500); let q = await ev(SLOP);
        ok(`${th} ${sc}, Timeline: no gradients, glows, tracked capitals or endless motion`, !q.length, q);
        ok(`${th} ${sc}: the time popover is solid`, await ev("(() => { const c = getComputedStyle(document.querySelector('.atc-pop')); return /^rgb\\(/.test(c.backgroundColor) && c.backgroundImage === 'none'; })()"));
        for (const gm of [true, false]) { await go(ATT, { displayTheme: th, gameModeHidden: gm }); await until("!!document.querySelector('#total-time-summary .ws-day')", 9000); await sleep(900); if (!gm) { await ev("document.querySelector('#total-time-summary .settings-button').click(); 1"); await sleep(500); }
            q = await ev(SLOP); ok(`${th} ${sc}, widget, Game Mode ${gm ? 'on' : 'off'}: no gradients, glows, tracked capitals or endless motion`, !q.length, q);
            ok('…one frame (the panel has none), the title on one line', await ev("(() => { const t = document.getElementById('total-time-summary'), c = getComputedStyle(t), h = t.querySelector('.summary-title'); return c.borderTopWidth === '0px' && c.backgroundColor === 'rgba(0, 0, 0, 0)' && c.boxShadow === 'none' && getComputedStyle(t.querySelector('.ws-center')).borderTopWidth === '1px' && h.getBoundingClientRect().height < 30 && h.scrollWidth <= h.clientWidth + 1; })()")); await shot(`att-quiet-${th}-${sc}-${gm ? 'on' : 'off'}`); } }
    for (const [th, sc] of [['glassmorphic', 'dark'], ['glassmorphic', 'light'], ['business', 'light']]) { await scheme(sc); await go(ATT, { displayTheme: th }); await until("!!document.querySelector('#total-time-summary .pip-button')", 9000); await sleep(900);
        const f = await ev(String.raw`(async () => { const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:0;top:0;width:240px;height:80px;border:0'; document.body.append(f);
            documentPictureInPicture.requestWindow = async () => f.contentWindow; document.querySelector('#total-time-summary .pip-button').click(); await new Promise(r => setTimeout(r, 1200));
            const l = f.contentDocument.querySelector('.label'), c = getComputedStyle(l), i = [...document.querySelectorAll('.pip-placeholder svg')], m = f.contentDocument.querySelector('main');
            return { caps: c.textTransform, gap: c.letterSpacing, size: parseFloat(c.fontSize), fits: m.scrollWidth <= m.clientWidth && m.scrollHeight <= m.clientHeight, icons: i.length, plain: i.every(s => [...s.children].every(e => getComputedStyle(e).display === 'none')) }; })()`);
        ok(`${th} ${sc}: the Float label is plain text that fits, its card's icons one colour`, f.caps === 'none' && /^(normal|0px)$/.test(f.gap) && f.size >= 10 && f.fits && f.icons === 2 && f.plain, f); }
    await scheme('dark'); await go(TL, { displayTheme: 'glassmorphic', webTheme: false }); await until("!!document.querySelector('.atc-time')"); await sleep(400);
    ok('Aurora without the Web Theme: the chip, search and time card are solid on the portal page', await ev("['.atc-srch', '.atc-chip-b', '.atc-time'].every(q => !/^rgba\\(.*, 0?\\.\\d+\\)$/.test(getComputedStyle(document.querySelector(q)).backgroundColor))"));
    await go(ATT, { displayTheme: 'liquid', webTheme: true }); await until("!!document.getElementById('total-time-summary')"); await sleep(1200); await ev("document.querySelector('#total-time-summary .settings-button').click(); document.querySelector('.settings-tab[data-settings-tab=theme]')?.click(); 1"); await sleep(600);
    ok('Settings: seven palette cards with Violet marked, five Glass Optics sliders, Shade never under 100%', await ev("(() => { const g = document.querySelector('.atc-lgp'), r = [...document.querySelectorAll('.lg-optics input[type=range]')].filter(e => /^lg/.test(e.dataset.pref)); return g.children.length === 7 && g.querySelector('[aria-pressed=true]').dataset.v === 'violet' && r.length === 5 && document.querySelector('[data-pref=lgLegible]').min === '1' && !document.querySelector('[data-pref=lgClarity],[data-pref=lgFrost],[data-pref=lgTint]'); })()"));
    await ev("document.querySelector('.atc-lgp [data-v=ocean]').click(); 1"); await sleep(900);
    ok('…picking Arctic applies at once, is saved, and stays after a reload', await ev("document.documentElement.style && JSON.parse(localStorage.getItem('attendancePrefs')).lgPalette === 'ocean' && document.querySelector('.atc-lgp [aria-pressed=true]').dataset.v === 'ocean'") && (await send('Page.reload'), await until("!!document.getElementById('total-time-summary')"), await sleep(1200), await ev("JSON.parse(localStorage.getItem('attendancePrefs')).lgPalette === 'ocean'")));
    await scheme('light');
    console.log('\n── Popovers over glass cards (each glass card is a stacking context)');
    // EGP's ngx-popover (absolute, z-index 999999) inside one card, reaching over the next one; hovered with the real mouse.
    for (const th of ['liquid', 'glassmorphic', 'material']) {
        await go(TL, { displayTheme: th, lgBg: 'mesh', auBg: 'mesh' }); await until("!!document.querySelector('.atc-time')"); await sleep(400);
        const at = await ev(`(() => { const cs = [...document.querySelectorAll('#global-portal .box-widget:not(.box-widget .box-widget)')].filter(c => c.getBoundingClientRect().height > 40), a = cs[0], q = a && a.getBoundingClientRect();
            const b = a && cs.find(c => { const r = c.getBoundingClientRect(); return c !== a && r.top < innerHeight - 40 && (r.top >= q.bottom - 1 || r.left >= q.right - 1); }); if (!b) return null;
            a.insertAdjacentHTML('beforeend', '<span id="hr-pt" popoverOnHover="true" style="display:inline-block;width:24px;height:24px">i</span><popover-content><div id="hr-pp" class="popover" role="popover" style="position:absolute;z-index:999999;display:block;width:120px;height:60px"></div></popover-content>');
            const pp = document.getElementById('hr-pp'), o = pp.offsetParent.getBoundingClientRect(), r = b.getBoundingClientRect(), t = document.getElementById('hr-pt').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + Math.min(40, r.height / 2);
            pp.style.left = (x - 60 - o.left) + 'px'; pp.style.top = (y - 30 - o.top) + 'px'; return { tx: t.left + 12, ty: t.top + 12, x, y }; })()`);
        if (!at) { ok(`${th}: two stacked cards to test with`, false); continue; }
        const onTop = () => ev(`(() => { const e = document.elementFromPoint(${at.x}, ${at.y}); return !!e && e.id === 'hr-pp'; })()`);
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.tx, y: at.ty }); await sleep(250);
        ok(`${th}: with its card hovered, a card's popover paints over the next card`, await onTop());
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }); await ev("document.getElementById('hr-pt').remove(); document.getElementById('hr-pp').parentElement.remove(); 1");
    }
    // Profile hints: the details table built node by node as Angular does (Employee Status's <p> sits straight in its <tr>,
    // which re-parsed HTML would move out of the table). The theme's stand-ins must show each row's own popover.
    await go(TL, { displayTheme: 'liquid', lgBg: 'mesh' }); await until("!!document.querySelector('.atc-time')");
    await ev(`(() => { const el = (t, a, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a || {})) e.setAttribute(n, v); e.append(...k); return e; };
        const pop = (s, place = 'top') => el('popover-content', { class: 'popover-Generic', placement: place }, el('div', { class: 'popover fade', role: 'popover', style: 'display: block; top: -10000px; left: -10000px;' }, el('div', { class: 'popover-content' }, s)));
        const trig = (v, cls) => el('p', { class: 'margin-b0' }, el('span', { class: 'fs-11 text-grey', popoverOnHover: 'true' }, el('b', cls ? { class: cls } : null, v)));
        const row = (l, ...k) => el('tr', null, el('td', null, el('span', { class: 'fs-11 d-block' }, l)), ...k);
        const tb = el('tbody', null, row('Cell #: ', el('td', null, pop('0300-1234567'), trig('**34567'))), row('Emergency #: ', el('td', null, pop('0311-7654321'), trig('**54321'))),
            row('Employee Status: ', trig('Good Performer', 'zone-green'), el('td', null, pop('Date: 10/12/2026 - 10/17/2026 Productivity: 8.5', 'bottom'))),
            row('Address: ', el('td', null, pop('Flat No 3, Block B, Service Road G8/1'), trig('Flat No 3, B'))));
        document.querySelector('app-personal-info-widget .gp-user-horizontal-fig').after(el('div', { class: 'row' }, el('table', { class: 'emp-data-info' }, tb))); return 1; })()`);
    await until("!!document.querySelector('.atc-pgrid [data-tip]') && !!document.querySelector('.atc-pchip[data-tip]')");
    const stands = await ev(`[...document.querySelectorAll('.atc-pchip[data-tip], .atc-pgrid [data-tip]')].map((e, i) => { e.dataset.hrS = i; return { i, k: e.classList.contains('atc-pchip') ? 'Employee Status' : e.parentElement.querySelector('span').textContent }; })`);
    const want = { 'Cell #': '0300-1234567', 'Emergency #': '0311-7654321', 'Employee Status': 'Date: 10/12/2026 - 10/17/2026 Productivity: 8.5', Address: 'Flat No 3, Block B, Service Road G8/1' }, got = {};
    for (const s of stands) {
        const r = await ev(`(() => { const e = document.querySelector('[data-hr-s="${s.i}"]'); e.scrollIntoView({ block: 'center' }); const q = e.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; })()`);
        await sleep(150); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y }); await sleep(150); // after the scroll's event, which closes it
        got[s.k] = await ev("(() => { const t = document.getElementById('atc-tip'); return t && !t.hidden ? t.textContent.trim() : null; })()");
    }
    ok("profile hints: each stand-in (grid value, status chip) shows its own row's popover in the theme tooltip", Object.keys(want).every(k => got[k] === want[k]), got);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }); await sleep(100);
    ok('…and the tooltip hides when the pointer leaves', await ev("document.getElementById('atc-tip').hidden"));
    // Redrawn cards: Promotion's photos carry their hint as a title; Spotlight's Acknowledgement is drawn by Angular only while
    // its label is hovered (played here by a mouseenter/mouseleave pair on the hidden label).
    const PROMO = 'MUHAMMAD ARSHID-6061 is promoted as Coo Coordinator, previously he was working as Assistant Manager Procurement - ADMIN department.';
    const ACK = 'Waseem Ahmed - 16318 for employee recognition for his consistent dedication, professionalism, and positive contributions to the team.';
    await ev(`(() => { const col = h => { const d = document.createElement('div'); d.className = 'col-xl-3 col-lg-6'; d.innerHTML = h; document.querySelector('#global-portal .box-widget').parentElement.parentElement.append(d); };
        const pf = (n, r, t) => '<div class="gp-user-horizontal-fig"><div class="fig-pod"><img class="cursor-pointer" alt="..." title="' + t + '"></div><figcaption><strong>' + n + '</strong><small>' + r + '</small><div class="d-flex"><small>Nov 16</small></div></figcaption><div class="comments-icon"><img src="/Content/images/comment-dots-Regular.svg"></div></div>';
        col('<div class="box-widget h-100" id="pr-x"><div class="footer-title"><button class="nav-link active">Promotion</button><button class="nav-link">Work Anniversary</button><button class="nav-link">Welcome Aboard</button></div>'
            + '<div class="tab-content"><div class="tab-pane active"><div class="carousel-item active">' + pf('Muhammad Arshid', 'COO Coordinator', '${PROMO}') + pf('Zulfiqar Ali Javed', 'AI Project Manager', '') + '</div></div></div></div>');
        // Five days, the middle one shown, with EGP's ‹ › controls: the view shows both arrows and a full window of dots.
        const day = (n, on) => '<div class="carousel-item' + (on ? ' active' : '') + '"><div class="box-widget h-100 gp-celebrations p-0">'
            + '<span class="box-widget-title">Spotlight - <small>Nov 16</small><small class="pull-right"><a>Rec. a colleague</a></small></span><div class="gp-user-horizontal-fig mb-0 mt-1"><div class="fig-pod"><img alt="..."></div><figcaption><strong class="d-block">' + n + '</strong><small class="d-block">Software Engineer</small><small>Recommended By: Munir Akhtar</small></figcaption></div>'
            + '<div class="d-flex mt-3"><small class="timline-font-color pointer-cr"' + (on ? ' id="sp-ack"' : '') + '>Acknowledgement</small><div class="comments-icon text-end"><img src="/Content/images/thumb-up-outline.svg"><small>1,214</small><img src="/Content/images/comment-dots-Regular.svg"></div></div></div></div>';
        col('<div class="box-widget h-100 gp-celebertions" id="sp-x"><div class="carousel slide"><div class="carousel-inner">' + ['Ali Raza', 'Sana Khan', 'Waseem Ahmed', 'Omar Farooq', 'Hina Baig'].map((n, i) => day(n, i === 2)).join('')
            + '</div><a class="carousel-control-prev" role="button"></a><a class="carousel-control-next" role="button"></a></div></div>');
        const ack = document.getElementById('sp-ack'), sp = ack.closest('.carousel');
        ack.addEventListener('mouseenter', () => sp.insertAdjacentHTML('beforeend', '<div class="popover-Spotlight"><p class="fs-10 margin-b0" style="color:black">${ACK}</p></div>'));
        ack.addEventListener('mouseleave', () => sp.querySelectorAll('.popover-Spotlight').forEach(e => e.remove())); return 1; })()`);
    await until("!!document.querySelector('#pr-x > .atc-view img[data-tip]') && !!document.querySelector('#sp-x > .atc-view .atc-v-ack')");
    const hoverTip = async q => { const r = await ev(`(() => { const e = document.querySelector(${JSON.stringify(q)}); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`);
        await sleep(150); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y }); await sleep(250);
        return ev("(() => { const t = document.getElementById('atc-tip'); return t && !t.hidden ? t.textContent.trim() : null; })()"); };
    const pt = await hoverTip('#pr-x > .atc-view img[data-tip]');
    ok('Promotion / Anniversary / Welcome: a photo shows its hint (the host photo\'s title) in the theme tooltip; one without a title has none', pt === PROMO && await ev("document.querySelectorAll('#pr-x > .atc-view .atc-v-pr img[data-tip]').length === 1"), pt);
    const at = await hoverTip('#sp-x > .atc-view .atc-v-ack');
    ok('Spotlight: Acknowledgement is back, and hovering it shows the recommendation EGP draws for its hidden label', at === ACK, at);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }); await sleep(150);
    ok('…leaving hides it and tells the host label (its description is cleared)', await ev("document.getElementById('atc-tip').hidden && !document.querySelector('#sp-x .popover-Spotlight')"));
    // The actions row (Like with a long count, Acknowledgement, Message, the pager with both arrows) never wraps: the pager
    // gives way, first dropping the dots past the active one's neighbours.
    const slRow = w => ev(`new Promise(res => { const c = document.getElementById('sp-x'); Object.assign(c.style, { width: '${w}px', maxWidth: 'none', flex: 'none' });
        requestAnimationFrame(() => requestAnimationFrame(() => { const a = c.querySelector('.atc-v-sl-act'), q = c.getBoundingClientRect(), vis = e => e.getBoundingClientRect().width > 0;
            const inside = [...a.querySelectorAll('*')].filter(vis).every(e => { const r = e.getBoundingClientRect(); return r.left >= q.left - .5 && r.right <= q.right + .5; });
            res({ lines: new Set([...a.children].map(e => Math.round(e.getBoundingClientRect().top))).size, inside, arrows: [...c.querySelectorAll('.atc-v-sl-arr')].filter(vis).length,
                on: !!c.querySelector('.atc-v-sl-dots > i.is-on') && vis(c.querySelector('.atc-v-sl-dots > i.is-on')), dots: [...c.querySelectorAll('.atc-v-sl-dots > i')].filter(vis).length,
                content: Math.round(c.querySelector('.atc-v-sl').getBoundingClientRect().width) }); })); })`);
    const r250 = await slRow(250), r330 = await slRow(330);
    await ev("(() => { const c = document.getElementById('sp-x'); c.style.width = c.style.maxWidth = c.style.flex = ''; return 1; })()");
    ok('Spotlight pager with both arrows, card 250px wide: one actions row inside the card, both arrows and the active day shown, 3 dots', r250.lines === 1 && r250.inside && r250.arrows === 2 && r250.on && r250.dots === 3, r250);
    ok('…and at 330px wide: one row with all 5 dots', r330.lines === 1 && r330.inside && r330.arrows === 2 && r330.on && r330.dots === 5, r330);
    console.log('\n── Early coming modal (EGP: static, no close) and a locked page');
    await go(TL); await until("!!document.querySelector('.atc-chip')"); await sleep(400);
    await ev(`(() => { document.body.insertAdjacentHTML('beforeend', '<div class="modal fade show" id="early-coming-modal" style="display:block" data-bs-backdrop="static" data-bs-keyboard="false"><div class="modal-dialog"><div class="modal-content"><div class="modal-header"><div class="section-heading"><h2 class="pull-left">EARLY COMING</h2><div class="clearfix"></div></div></div><div class="modal-body"><textarea></textarea></div><div class="modal-footer"><button class="btn btn-info" id="ec-save">Save</button></div></div></div></div><div class="modal-backdrop fade show"></div>');
        document.body.classList.add('modal-open'); window.__saves = 0; document.getElementById('ec-save').addEventListener('click', () => window.__saves++); return 1; })()`);
    ok('early coming: the shell adds a close to the modal header', await until("!!document.querySelector('#early-coming-modal .modal-header .atc-ec-x')", 3000));
    await ev("document.querySelector('#early-coming-modal .atc-ec-x').click(); 1"); await sleep(300);
    ok('…which hides it without saving, and the page unlocks (backdrop, modal-open) two ticks on', await ev("(() => { const m = document.getElementById('early-coming-modal'); return getComputedStyle(m).display === 'none' && window.__saves === 0; })()")
        && await until("!document.querySelector('.modal-backdrop') && !document.body.classList.contains('modal-open')", 4000));
    await ev("(() => { const m = document.getElementById('early-coming-modal'); m.classList.add('show'); m.style.display = 'block'; document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return 1; })()"); await sleep(200);
    ok('early coming: Escape closes it too', await ev("getComputedStyle(document.getElementById('early-coming-modal')).display === 'none'"));
    await ev("(() => { const m = document.getElementById('early-coming-modal'); m.classList.add('show'); m.style.display = 'block'; return 1; })()"); await sleep(300);
    ok('early coming: closed for the day, EGP reopening it (as on a reload) is closed again at once and never painted', await ev("localStorage.getItem('atcEcClosed') === new Date().toDateString() && document.documentElement.hasAttribute('data-atc-ecd') && getComputedStyle(document.getElementById('early-coming-modal')).display === 'none'"));
    await ev("localStorage.removeItem('atcEcClosed'); 1");
    console.log('\n── Forced pop-ups: Close for today');
    const popM = (id, head, foot) => `<div class="modal fade show" id="${id}" data-bs-backdrop="static" data-bs-keyboard="false" style="display:block"><div class="modal-dialog"><div class="modal-content">${head ? '<div class="modal-header"><h5 class="modal-title">' + head + '</h5></div>' : ''}<div class="modal-body">Body</div><div class="modal-footer">${foot}</div></div></div></div>`;
    await ev(`(() => { document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(popM('attitude-x', 'Attitude Evaluation', '<button class="btn btn-primary">Submit</button>'))}); return 1; })()`);
    ok('a forced pop-up (static, Submit only) gets a Close for today button', await until("!!document.querySelector('#attitude-x .modal-header .atc-pop-x')", 3000));
    await ev("document.querySelector('#attitude-x .atc-pop-x').click(); 1"); await sleep(300);
    ok('…which hides it and remembers it for today', await ev("getComputedStyle(document.getElementById('attitude-x')).display === 'none' && JSON.parse(localStorage.getItem('atcPopClosed') || '{}')['attitude-x'] === new Date().toDateString()"));
    await ev("(() => { const m = document.getElementById('attitude-x'); m.classList.add('show'); m.style.display = 'block'; return 1; })()"); await sleep(300);
    ok('…and the portal reopening it the same day is shut again at once', await ev("getComputedStyle(document.getElementById('attitude-x')).display === 'none'"));
    await ev(`(() => { document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(popM('educare-x', '', '<button class="btn btn-primary">Mark as watched</button>'))}); return 1; })()`);
    ok('a forced pop-up with no header (training videos) gets the button in its corner', await until("!!document.querySelector('#educare-x .modal-content > .atc-pop-x')", 3000));
    await ev("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1"); await sleep(300);
    ok('…and Escape closes it for today', await ev("getComputedStyle(document.getElementById('educare-x')).display === 'none'"));
    await ev(`(() => { document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(popM('confirm-x', 'Confirmation', '<button class="btn">No</button><button class="btn btn-primary">Yes</button>'))}); return 1; })()`); await sleep(1600);
    ok('a confirmation (Yes / No) is left alone', await ev("!document.querySelector('#confirm-x .atc-pop-x')"));
    await ev("['attitude-x', 'educare-x', 'confirm-x'].forEach(id => document.getElementById(id)?.remove()); localStorage.removeItem('atcPopClosed'); document.querySelectorAll('.modal-backdrop').forEach(b => b.remove()); document.body.classList.remove('modal-open'); 1");
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] }); await sleep(300);
    await go(TL, { displayTheme: 'material' }); await until("!!document.querySelector('.atc-time .is-wavy')"); await sleep(400); // Material keeps the waves; Aurora and Business are flat
    ok('reduced motion (Windows animation effects off): the waves still move', await ev("(() => { const w = document.querySelector('.atc-time .atc-r.is-wavy .atc-r-wv'), a = w && getComputedStyle(w.querySelector('svg')); return !!w && getComputedStyle(w).display !== 'none' && a.animationPlayState === 'running' && a.animationName !== 'none'; })()"));
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await ev(`(() => { document.body.insertAdjacentHTML('beforeend', '<div class="modal fade in" id="bs3-x" style="display:block"></div><div class="modal-backdrop fade in"></div>'); document.body.classList.add('modal-open'); return 1; })()`); await sleep(3200);
    ok('a backdrop is left alone while another modal is open (Bootstrap 3 .in)', await ev("!!document.querySelector('.modal-backdrop') && document.body.classList.contains('modal-open')"));
    await ev("document.getElementById('bs3-x').remove(); 1");
    ok('…and once that modal is gone by hand (as users delete it in DevTools), the page unlocks', await until("!document.querySelector('.modal-backdrop') && !document.body.classList.contains('modal-open')", 4000));
    console.log('\n── A modal inside a glass card (Co-Workers +N)');
    await go(TL, { displayTheme: 'liquid' }); await until("!!document.querySelector('#global-portal .box-widget')");
    // EGP's Co-Workers card holds its +N modal (timeline.html): the same nesting, in the first card's column.
    await ev("document.querySelector('#global-portal .box-widget').insertAdjacentHTML('beforeend', '<div aria-hidden=\"true\" class=\"modal fade\" id=\"Remaining-Coworker-Modal\" tabindex=\"-1\"><div class=\"modal-dialog\"><div class=\"modal-content\"><div class=\"modal-header\"><h5 class=\"modal-title\">Co-Workers</h5></div><div class=\"modal-body\">list</div></div></div></div>'), 1");
    // Shown under <body>'s backdrop first (the bug), then show.bs.modal, which Bootstrap 5 fires before it displays.
    const mh = await ev(`(() => { const m = document.getElementById('Remaining-Coworker-Modal'); 
        document.body.insertAdjacentHTML('beforeend', '<div class="modal-backdrop fade show"></div>'); document.body.classList.add('modal-open'); m.classList.add('show'); m.style.display = 'block';
        const top = () => { const r = m.querySelector('.modal-dialog').getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + 20); return !!h && m.contains(h); };
        const before = top(); m.dispatchEvent(new Event('show.bs.modal', { bubbles: true })); const hit = top();
        return { hosts: document.querySelectorAll('.atc-modal-host').length, before, onTop: hit }; })()`);
    ok('the +N list shows above the backdrop (its card stops being a stacking context: ' + mh.hosts + ' ancestor(s))', mh.hosts > 0 && mh.onTop && !mh.before, mh);
    await shot('coworkers-modal-lg');
    ok('closing it gives the card its glass back', await ev(`(() => { const m = document.getElementById('Remaining-Coworker-Modal'); m.classList.remove('show'); m.style.display = 'none';
        document.querySelector('.modal-backdrop').remove(); document.body.classList.remove('modal-open'); m.dispatchEvent(new Event('hidden.bs.modal', { bubbles: true })); return !document.querySelector('.atc-modal-host'); })()`));
    console.log('\n── Punch Log follows new punches (games kept, no re-render loop)');
    await go(ATT); await until("!!document.querySelector('#total-time-summary .modern-table') && !!document.querySelector('#total-time-summary .left-panel')", 12000); await sleep(1500);
    const plog = () => ev("[...document.querySelectorAll('#total-time-summary .modern-table tbody tr')].filter(r => !r.querySelector('.gap-warning')).map(r => r.textContent.replace(/\\s+/g, ' ').trim())");
    const plRows = await plog();
    await ev("document.querySelector('#total-time-summary .left-panel').dataset.keep = '1'; 1");
    ok('before: the last session is on shift', plRows.length > 0 && /On shift/.test(plRows[plRows.length - 1]), plRows);
    await ev("document.getElementById('rows').insertAdjacentHTML('beforeend', row(9, at(2), 'Out')); 1");
    ok('a check-out closes the session in the Punch Log', await until("![...document.querySelectorAll('#total-time-summary .modern-table tbody tr')].some(r => /On shift/.test(r.textContent))", 5000), await plog());
    await ev("document.getElementById('rows').insertAdjacentHTML('beforeend', row(10, at(1), 'In')); 1");
    ok('a new check-in adds a row, on shift', await until(`(r => r.length === ${plRows.length + 1} && /On shift/.test(r[r.length - 1].textContent))([...document.querySelectorAll('#total-time-summary .modern-table tbody tr')].filter(r => !r.querySelector('.gap-warning')))`, 5000), await plog());
    ok('…the game panel was kept, not rebuilt', await ev("document.querySelector('#total-time-summary .left-panel')?.dataset.keep === '1'"));
    await ev("document.querySelector('#total-time-summary .main-attendance-content').dataset.keep = '1'; 1"); await sleep(3000);
    ok('…and with nothing new, no re-render for 3 s', await ev("document.querySelector('#total-time-summary .main-attendance-content')?.dataset.keep === '1'"));

    const hid = "['.left-panel', '.right-panel'].every(q => { const e = document.querySelector('#total-time-summary ' + q); return e && e.getBoundingClientRect().height === 0; })";
    await go(ATT, { displayTheme: 'material', gameModeHidden: false }); await until("!!document.querySelector('#total-time-summary .modern-table') && !!document.querySelector('#total-time-summary .right-panel')", 12000); await sleep(1500);
    ok('Game Mode off: both side panels hidden, the countdown card still filled', await ev(hid) && await ev("getComputedStyle(document.querySelector('#total-time-summary .ws-time')).backgroundColor !== 'rgba(0, 0, 0, 0)'"));
    await ev("window.__rp = document.querySelector('#total-time-summary .right-panel'); document.getElementById('rows').insertAdjacentHTML('beforeend', row(9, at(2), 'Out')); 1");
    ok('…a new punch rebuilds the right panel, and it stays hidden', await until("document.querySelector('#total-time-summary .right-panel') !== window.__rp", 5000) && (await sleep(500), await ev(hid)));
    await ev("location.hash = '#/home/Timeline'; 1"); await sleep(1500); await ev("location.hash = '#/time-absence/attendence-record'; 1"); await until("!!document.querySelector('#total-time-summary .ws-time')"); await sleep(3000);
    ok('…also after Timeline and back', await ev(hid)); await ev("(b => { b.className = 'gp-btn gp-btn-primary'; document.body.append(b); b.click(); })(document.createElement('button')); 1"); await sleep(1500);
    ok('…and after Submit', await ev(hid)); await ev("document.getElementById('game-mode-emoji-toggle').click(); 1"); await sleep(900);
    ok('Game Mode on again: both side panels show', await ev("['.left-panel', '.right-panel'].every(q => document.querySelector('#total-time-summary ' + q).getBoundingClientRect().height > 100)"));
    ok('the shell is fetched with a fresh URL, never a cached copy', await ev("performance.getEntriesByType('resource').some(e => /ATCShell\\.js\\?v=\\d{13}$/.test(e.name))"));

    console.log('\n── Search pill and smart search (every theme, light and dark)');
    await send('Emulation.setDeviceMetricsOverride', { width: 1700, height: 1000, deviceScaleFactor: 1, mobile: false });
    for (const th of ['glassmorphic', 'liquid', 'retro-futuristic', 'business', 'material']) for (const sc of ['light', 'dark']) {
        await scheme(sc); await go(TL, { displayTheme: th }); await until("!!document.querySelector('.gp-main-navbar .atc-srch')", 8000); await sleep(700);
        const s = await ev("(b => { if (!b) return null; const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), vis: r.left >= 0 && r.right <= innerWidth, text: getComputedStyle(b.querySelector('span')).display !== 'none', next: b.nextElementSibling?.className || '' }; })(document.querySelector('.gp-main-navbar .atc-srch'))");
        ok(`search pill, ${th} ${sc}: labelled, 32px tall, before the time chip, on screen`, !!s && s.vis && s.text && s.h === 32 && s.w >= 200 && /atc-chip/.test(s.next), s);
        await zoom(`nav-search-${th}-${sc}`, '.gp-main-navbar .header-icons', 10);
        // The time card's label at the card widths of a 1366 to 1920 px page: at most two lines, never cut off (fonts are blocked here, so not one-line fit).
        if (sc === 'dark') { const cut = await ev("(() => { const b = document.querySelector('.atc-c-profile'), k = document.querySelector('.atc-time .atc-k'), was = k.textContent, bad = []; for (const w of [439, 379, 330, 300]) { b.style.width = w + 'px'; for (const t of ['Time left in shift', 'Checked out · 5:00 PM']) { k.textContent = t; const h = Math.round(k.getBoundingClientRect().height / parseFloat(getComputedStyle(k).lineHeight)); if (k.scrollWidth > k.clientWidth + 1 || k.scrollHeight > k.clientHeight + 1 || h > 2) bad.push([w, t, k.scrollWidth, k.clientWidth, h].join(' ')); } } b.style.width = ''; k.textContent = was; return bad; })()");
            ok(`time card label, ${th}: never cut off on a narrow card`, !cut.length, cut); }
    }
    await scheme('light'); await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false }); await sleep(400);
    ok('search pill at 1400 px: icon only, still 32px', await ev("(b => !!b && Math.round(b.getBoundingClientRect().width) === 32 && getComputedStyle(b.querySelector('kbd')).display === 'none')(document.querySelector('.atc-srch'))"));
    await ev("document.querySelector('.atc-srch').click(); 1"); await sleep(300);
    await ev("(i => { i.value = 'month'; i.dispatchEvent(new Event('input')); return 1; })(document.querySelector('.atc-pal input'))"); await sleep(200);
    ok('smart search: "month" puts the My month & leave action first', await ev("(l => !!l && /^ATC/.test(l.textContent) && /My month/.test(l.textContent))(document.querySelector('.atc-pal li[aria-selected]'))"), await ev("document.querySelector('.atc-pal ul')?.textContent || null"));
    await shot('search-palette');
    const palTop = async q => ev(`(i => { i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event('input')); return document.querySelector('.atc-pal li[aria-selected] b')?.textContent || null; })(document.querySelector('.atc-pal input'))`);
    const palWant = { resign: 'Resignation', appraisal: 'Performance History', payslip: 'Salary Details', 'apply leave': 'Add Leave', password: 'Reset Password', lunch: 'Food Menu & Break Timings', handbook: 'Employee Handbook', team: 'Team Info', jd: 'Job Description (JD)' }, palGot = {};
    for (const q of Object.keys(palWant)) palGot[q] = await palTop(q);
    ok('the index finds employee flows by synonym: ' + Object.keys(palWant).join(', '), Object.keys(palWant).every(q => palGot[q] === palWant[q]), palGot);
    const palHas = async q => ev(`(i => { i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event('input')); return [...document.querySelectorAll('.atc-pal li b')].map(b => b.textContent); })(document.querySelector('.atc-pal input'))`);
    const g0 = { gym: await palHas('gym'), pf: await palHas('provident'), dental: await palHas('dentist') };
    ok('gated pages stay hidden without the permission or office (Islamabad, no GYM / PF Detail)', !g0.gym.includes('Gym Attendance') && !g0.pf.includes('Provident Fund') && g0.pf.includes('Provident Fund (quick view)') && !g0.dental.length, g0);
    await ev("document.querySelector('.atc-pal input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1");
    api.me = { userPermissions: ['GYM', 'PF Detail', 'Conference Room Scheduler TL'], office_id: '509', gender: 'M', probationCompleted: true };
    await ev("Object.keys(localStorage).filter(k => k.includes('Home/getName')).forEach(k => localStorage.removeItem(k)); document.querySelector('.atc-srch').click(); 1"); await sleep(1200);
    const g1 = { gym: await palHas('gym'), pf: await palHas('provident'), dental: await palHas('dentist'), room: await palHas('book room'), salon: await palHas('barber') };
    ok('…and appear for those the portal lets in (Karachi, GYM, PF Detail, Scheduler TL); Bagh salon still hidden', g1.gym.includes('Gym Attendance') && g1.pf.includes('Provident Fund') && g1.dental.includes('Dental Appointments') && g1.room.includes('Reserve Conference Room') && !g1.salon.includes('Salon Appointment'), g1);
    api.me = { userPermissions: [], office_id: '500', gender: 'M', probationCompleted: true };
    await ev("(i => { i.value = 'month'; i.dispatchEvent(new Event('input')); return 1; })(document.querySelector('.atc-pal input'))");
    await ev("document.querySelector('.atc-pal input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); 1");
    ok('…Enter runs it: the My Month dialog opens', await until("!!document.querySelector('.atc-mo')", 4000));
    await ev("document.querySelector('.atc-mo [data-mo=x]')?.click(); 1"); await sleep(300);
    console.log('\n── Portal data (Plus): auto shift, short leave, missing punches');
    const md = n => { const d = new Date(Date.now() - n * 864e5); return String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0') + '/' + d.getFullYear(); };
    const sub = () => ev("document.querySelector('.atc-time [data-k=sub]')?.textContent || ''");
    api.start = '09:00 AM'; api.end = '6:00 PM'; api.miss = [{ missingDate: md(1), missingTime: '', checkTypeMissing: 'Check Out' }, { missingDate: md(0), missingTime: '', checkTypeMissing: 'Check Out' }, { missingDate: md(3), missingTime: '', checkTypeMissing: 'Check In' }];
    await scheme('light'); await go(TL);
    ok('auto shift: 9:00 AM–6:00 PM from the portal gives a 9h target', await until("/of 9h shift/.test(document.querySelector('.atc-time [data-k=sub]')?.textContent || '')"), await sub());
    ok('missing punches: the chip counts 2 (today\'s open session left out)', await until("(b => b && !b.hidden && b.textContent === '2')(document.querySelector('.atc-chip .atc-miss'))"),
        await ev("document.querySelector('.atc-chip .atc-miss')?.outerHTML"));
    await ev("document.querySelector('.atc-chip-t').click(); 1"); await sleep(300);
    const mp = await ev("(() => { const l = document.querySelector('.atc-mp'); return { shown: !!l && !l.hidden, rows: [...(l?.querySelectorAll('li') || [])].map(x => x.textContent), aria: document.querySelector('.atc-chip-b').getAttribute('aria-label') }; })()");
    ok('…the popover lists them, newest first, and the chip label says so', mp.shown && mp.rows.length === 2 && /check-out/.test(mp.rows[0]) && /check-in/.test(mp.rows[1]) && /2 missing punches/.test(mp.aria), mp);
    await popShot('missing'); await ev("document.querySelector('.atc-chip-t').click(); 1");
    await go(ATT); await until("!!document.querySelector('#total-time-summary .modern-table')", 12000);
    ok('Attendance: a notice above the Punch Log', await until("(n => !!n && n.nextElementSibling === document.querySelector('#total-time-summary .modern-table') && /2 missing punches/.test(n.textContent))(document.querySelector('.atc-mn'))"));
    ok('…and the Punch Log target reads TGT 9H', await until("/TGT 9H/.test(document.querySelector('#total-time-summary .rt-sec-meta')?.textContent || '')"), await ev("document.querySelector('#total-time-summary .rt-sec-meta')?.textContent"));
    const opt = await ev("document.querySelector('select[data-pref=shiftDuration] option[value=auto]')?.textContent || null");
    ok('Settings › Shift Duration: the Auto option names the portal shift' + (opt === null ? ' (select not in the DOM; skipped)' : ''), opt === null || /^Auto — portal · 9h · 9:00\sAM–6:00\sPM$/.test(opt), opt);
    await shot('missing-att');
    api.leave = [{ LEAVE_DATE_FROM: md(0), LEAVE_STATUS: 'Approved', Short_leave_Hours: '2' }, { LEAVE_DATE_FROM: md(2), LEAVE_STATUS: 'Approved', Short_leave_Hours: '3' }];
    await go(TL);
    ok("short leave: today's approved 2h lowers it to 7h (another day's is ignored)", await until("/of 7h shift/.test(document.querySelector('.atc-time [data-k=sub]')?.textContent || '')"), await sub());
    api.leave = [{ LEAVE_DATE_FROM: md(0), LEAVE_STATUS: 'Unapproved', Short_leave_Hours: '2' }];
    await go(TL);
    ok('…a pending one does not', await until("/of 9h shift/.test(document.querySelector('.atc-time [data-k=sub]')?.textContent || '')"), await sub());
    api.leave = []; api.start = '21:00'; api.end = '06:00';
    await go(TL);
    ok('night shift: 21:00–06:00 wraps midnight to 9h', await until("/of 9h shift/.test(document.querySelector('.atc-time [data-k=sub]')?.textContent || '')"), await sub());
    api.start = '09:00'; api.end = '17:00';
    await go(TL); await until("/of 8h shift/.test(document.querySelector('.atc-time [data-k=sub]')?.textContent || '')"); await sleep(1500);
    const h0 = hits.egp; await send('Page.navigate', { url: TL.replace('#', '?n=' + (++nav) + '#') }); await sleep(300); await until("!!document.querySelector('.atc-chip .atc-miss:not([hidden])')"); await sleep(1500);
    ok('a reload inside the cache time asks the portal nothing', hits.egp === h0, { before: h0, after: hits.egp });
    api.loginFailed = true; await go(TL); await until("!!document.querySelector('.atc-time')"); await sleep(2500);
    const lf = await ev("({ keys: Object.keys(localStorage).filter(k => k.startsWith('atcEgp:')).length, badge: !!document.querySelector('.atc-chip .atc-miss:not([hidden])') })");
    ok('"Login Failed." (HTTP 200): nothing cached, no badge, the shift falls back to 8h', lf.keys === 0 && !lf.badge && /of 8h shift/.test(await sub()), { lf, sub: await sub() });
    api.loginFailed = false; const h1 = hits.egp;
    // go() first opens the page under the previous Plus grant, so count over a clean reload without it.
    await go(TL, {}, false); await until("!!document.querySelector('.atc-chip')"); await sleep(1500); const h2 = hits.egp;
    await send('Page.navigate', { url: TL.replace('#', '?n=' + (++nav) + '#') }); await sleep(300); await until("!!document.querySelector('.atc-chip')"); await sleep(2500);
    ok('without Plus: no portal requests, no badge, 8h', hits.egp === h2 && !(await ev("!!document.querySelector('.atc-chip .atc-miss:not([hidden])')")) && /of 8h shift/.test(await sub()), { requests: hits.egp - h2, sub: await sub() });
    api.miss = [];
    console.log('\n── My requests, status alerts, late-sitting nudge (Plus)');
    api.leave = [{ LEAVE_ID: 7, Leave_Type: 'Casual Leave', LEAVE_DATE_FROM: md(-3), LEAVE_DATE_TO: md(-3), LEAVE_STATUS: 'Unapproved', MODIFIED_DATE: md(1) }];
    api.vp = [{ vehicle_id: 3, registration_no: 'LEB-1234', Status_Label: 'Approved', Created_Date: md(9) },
        { vehicle_id: 9, registration_no: 'RIK 148', Status_Label: 'Un Issued', Created_Date: md(8) }, { vehicle_id: 9, registration_no: 'RIK-148', Status_Label: 'Issued', Created_Date: md(20) },
        { vehicle_id: 10, registration_no: 'OLD 40', Status_Label: 'Un Issued', Created_Date: md(40) }];
    api.ls = [{ DATE_FROM: md(5), REQUEST_TIME: '07:00 PM', STATUS: 'Rejected', REQUEST_DATE: md(5) }];
    api.start = '09:00'; api.end = '12:00';   // a 3h target: 4.5h worked is 1.5h over
    await go(TL); await until("!!document.querySelector('.atc-chip')"); await sleep(1500);
    await ev("document.querySelector('.atc-chip-t').click(); 1");
    const rq = async () => ev("(() => { const r = document.querySelector('.atc-pop .atc-rq'), n = document.querySelector('.atc-pop .atc-nudge'); return { shown: !!r && !r.hidden, rows: [...(r?.querySelectorAll('li') || [])].map(x => x.textContent), tones: [...(r?.querySelectorAll('.atc-st') || [])].map(x => x.className.replace('atc-st ', '')), nudge: !!n && !n.hidden }; })()");
    ok('My requests: leave, vehicle pass and late sitting in one list, coloured by status', await until("document.querySelectorAll('.atc-pop .atc-rq li').length === 3", 9000) && (r => r.tones.includes('is-wait') && r.tones.includes('is-ok') && r.tones.includes('is-no'))(await rq()), await rq());
    ok('late-sitting nudge: 1.5h past a 3h shift, no request today → the card shows', (await rq()).nudge, await rq());
    await popShot('requests');
    await ev("document.querySelector('.atc-pop [data-act=lsno]').click(); 1"); await sleep(5600);
    ok('"Not today" hides it for the day', !(await rq()).nudge && await ev("localStorage.getItem('atcLsNo') === new Date().toDateString()"));
    await ev("localStorage.removeItem('atcLsNo'); 1");
    ok('an issued pass with a stray Un Issued row, and a 40-day-old request: not listed, no toast on every poll', !(await rq()).rows.some(x => /RIK|OLD/.test(x)) && await ev("(t => !t || !/Vehicle/.test(t.textContent))(document.querySelector('.atc-toast'))"), await rq());
    api.leave = [Object.assign({}, api.leave[0], { LEAVE_STATUS: 'Approved' })];
    await ev("Object.keys(localStorage).filter(k => k.includes('searchLeaveRecord')).forEach(k => localStorage.removeItem(k)); 1");
    ok('a status change raises a toast', await until("(t => !!t && t.classList.contains('is-on') && /Casual Leave.*Approved/.test(t.textContent))(document.querySelector('.atc-toast'))", 12000), await ev("document.querySelector('.atc-toast')?.textContent || null"));
    ok('…and a click dismisses it', await ev("(t => { t.click(); return !t.classList.contains('is-on'); })(document.querySelector('.atc-toast'))"));
    api.ls = [{ DATE_FROM: md(0), REQUEST_TIME: '07:00 PM', STATUS: 'Unapproved', REQUEST_DATE: md(0) }];
    await go(TL); await until("!!document.querySelector('.atc-chip')"); await sleep(7000);
    ok('…a late-sitting request already made today: no nudge', await ev("(n => !n || n.hidden)(document.querySelector('.atc-pop .atc-nudge'))"));
    await go(ATT); await until("!!document.querySelector('#total-time-summary .modern-table')", 12000);
    ok('Attendance: the member search text sits below its label', await ev("(l => { const i = l.parentElement.querySelector('input'), r = i.getBoundingClientRect(); return r.height >= 48 && l.getBoundingClientRect().bottom <= r.top + parseFloat(getComputedStyle(i).paddingTop) + 3; })(document.querySelector('.form-floating-label > label'))"));
    ok('Attendance: a Requests pill (1 pending) beside My month, its popover lists all 3 by type', await until("(b => !!b && b.querySelector('.atc-rq-n')?.textContent === '1' && !!b.parentElement.querySelector('.atc-mo-open'))(document.querySelector('#total-time-summary .atc-rn-bar .atc-rq-b'))", 9000) && await ev("(b => { b.click(); const p = document.getElementById('atc-rq-pop'); const r = p.matches(':popover-open') && p.querySelectorAll('li .atc-rqi svg').length === 3; p.hidePopover(); return r; })(document.querySelector('.atc-rn .atc-rq-b'))"), await ev("document.querySelector('.atc-rn')?.textContent || null"));
    ok('side menu: the links fill the column (Bootstrap\'s flex .nav no longer shrinks the list)', await ev("(n => { if (!n) return null; const w = e => e.getBoundingClientRect(), u = n.querySelector('ul'), a = n.querySelector('li > a'); return Math.abs(w(n).right - w(u).right) <= 1 && Math.abs(w(a).right - w(u).right) <= 1; })(document.querySelector('.side-nav-tab .collapse-nav-tabs'))"), await ev("(n => n && [...[n, n.querySelector('ul'), n.querySelector('li > a')]].map(e => Math.round(e.getBoundingClientRect().width)))(document.querySelector('.side-nav-tab .collapse-nav-tabs'))")); await zoom('att-side-nav', '.side-nav-tab', 8);
    await zoom('att-requests', '#total-time-summary .atc-rn', 24); await ev("document.querySelector('.atc-rn .atc-rq-b').click(); 1"); await sleep(300); await shot('att-requests-pop'); await ev("document.getElementById('atc-rq-pop').hidePopover(); 1");
    api.leave = []; api.vp = []; api.ls = []; api.start = '09:00'; api.end = '17:00';
    console.log('\n── My month, leave planner, end-of-shift (Plus)');
    if (new Date().getDate() >= 6) {
        const P = (n, t, k) => ({ Date: md(n), Time: t, Check_Type: k, IsLeave: false, IsAbsent: false });
        api.att = [P(1, '09:00:00', 'In'), P(1, '17:00:00', 'Out'), P(2, '09:40:00', 'In'), P(2, '17:30:00', 'Out'), { Date: md(3), IsAbsent: true, LeaveType: 'Absent' },
            { Date: md(4), IsLeave: true, LeaveType: 'Casual Leave', LeaveStatus: 'Approved' }, Object.assign(P(1, '', ''), { TotalCalculation: { Total_Extrahours: '1' } })];
        api.bucket = { CasualLeaves: 4, CasualShortLeaves: 0, CombinedMedicalLeaves: 3, TotalOffDays: 2, RemainingOffDays: 1 }; // days used, as getLeaveBucket sends them
        await go(TL); await until("!!document.querySelector('.atc-chip')"); await sleep(1500);
        await ev("document.querySelector('.atc-chip-t').click(); 1"); await sleep(300);
        ok('the popover offers My month & leave', await until("(b => !!b && !b.hidden)(document.querySelector('.atc-pop .atc-mo-open'))"));
        await ev("document.querySelector('.atc-pop .atc-mo-open').click(); 1");
        const kps = () => ev("[...document.querySelectorAll('.atc-mo .atc-kp')].map(k => k.textContent)");
        ok('My month: 2 present, 1 absent → 67% (present ÷ (present + absent)), 1 late (in > start + 15 min)', await until("/^67%Attendance/.test(document.querySelector('.atc-mo .atc-kp')?.textContent || '')", 9000) && (k => k.some(x => /^1Late/.test(x)) && k.some(x => /^1Absent/.test(x)) && k.some(x => /^1Leave days/.test(x)))(await kps()), await kps());
        ok('…the calendar marks the days', await ev("['c-present', 'c-late', 'c-absent', 'c-leave'].every(c => !!document.querySelector('.atc-mo .atc-cal .' + c))"));
        ok('…the open tab, and only it, is filled', await ev("(b => { const c = b.map(x => getComputedStyle(x).backgroundColor); return b[0].getAttribute('aria-pressed') === 'true' && c[0] !== c[1] && c[1] === 'rgba(0, 0, 0, 0)'; })([...document.querySelectorAll('.atc-mo-t [aria-pressed]')])"));
        await shot('my-month');
        await ev("document.querySelector('.atc-mo [data-mo=leave]').click(); 1");
        ok('Leave tab: the balances, left of the portal totals', await until("/Casual2 leftUsed 4 of 6.*Medical12 leftUsed 3 of 15.*Off days1 leftUsed 1 of 2/.test(document.querySelector('.atc-mo .atc-kps')?.textContent || '')", 6000), await ev("document.querySelector('.atc-mo .atc-kps')?.textContent || null"));
        const fri = (() => { const d = new Date(); d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7 || 7)); return d; })(), mon = new Date(fri.getTime() + 3 * 864e5), iso = d => d.toLocaleDateString('en-CA');
        await ev(`(() => { const m = document.querySelector('.atc-mo'); m.querySelector('[name=lf]').value = '${iso(fri)}'; m.querySelector('[name=lt]').value = '${iso(mon)}'; m.dispatchEvent(new Event('input')); return 1; })()`);
        ok('…the planner: Friday to Monday is 2 weekdays + 2 weekend days (sandwich)', /Counts as 4 days: 2 weekdays \+ 2 weekend days/.test(await ev("document.querySelector('.atc-mo .atc-lp-o')?.textContent || ''")), await ev("document.querySelector('.atc-mo .atc-lp-o')?.textContent || ''"));
        await shot('my-leave');
        await ev("document.querySelector('.atc-mo .atc-mo-d').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); 1");
        ok('Escape closes it', await ev("!document.querySelector('.atc-mo')"));
        ok('on shift, the tab title carries the countdown', await until("/^⏳ \\S+ · /.test(document.title)"), await ev('document.title'));
        api.att = []; api.bucket = {};
    } else console.log('  (skipped: needs a few days of this month behind it)');
    console.log('\n── Today strip and Ctrl+K (Plus)');
    { const inH = new Date(Math.min(Date.now() + 3600e3, new Date().setHours(23, 59, 0, 0))), hh = inH.getHours(), mm = String(inH.getMinutes()).padStart(2, '0');
      api.meet = [{ PROJECT_TITLE: 'Sprint review', RESERVATION_ROOM: 'Room 2', RESERVATION_TIME: hh + ':' + mm, RESERVATION_DATE: md(0) }]; api.cnic = 30;
      api.notices = [{ Message: '<b>Licence</b> expires soon', registration_no: 'LEB-1234' }]; }
    await go(TL); await until("!!document.querySelector('.atc-chip')"); await sleep(1500);
    await ev("document.querySelector('.atc-chip-t').click(); 1");
    const td = () => ev("[...document.querySelectorAll('.atc-pop .atc-td li')].map(x => x.textContent)");
    ok('Today: the next meeting, the CNIC reminder and a vehicle notice (its HTML shown as text)', await until("document.querySelectorAll('.atc-pop .atc-td li').length === 3", 9000) && (t => /Next meeting · .* · Room 2 · Sprint review/.test(t[0]) && /CNIC/.test(t[1]) && /<b>Licence<\/b>/.test(t[2]))(await td()), await td());
    await ev("document.querySelector('.atc-chip-t').click(); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })); 1");
    ok('Ctrl+K opens the page palette', await until("!!document.querySelector('.atc-pal input')", 3000));
    await ev("(() => { const i = document.querySelector('.atc-pal input'); i.value = 'leave rec'; i.dispatchEvent(new Event('input')); return 1; })()");
    ok('…typing filters it to Leave Record', /Leave Record/.test(await ev("document.querySelector('.atc-pal li[aria-selected]')?.textContent || ''")));
    await ev("document.querySelector('.atc-pal input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); 1");
    ok('…and Enter goes there', await until("location.hash === '#/time-absence/leave-record' && !document.querySelector('.atc-pal')", 3000), await ev('location.hash'));
    api.meet = []; api.cnic = 0; api.notices = [];
    console.log('\n── Checked out');
    api.checkout = '5:00 PM'; await scheme('light'); await go(TL);
    await until("!!document.querySelector('.atc-time')"); await sleep(1300); s = await state();
    const a1 = s.act; await sleep(1500); s = await state();
    ok('checked out: Actual stops ticking, ring flat, "Checked out · 5:00 PM"', s.st === 'st-out' && !s.wavy && s.act === a1 && /5:00 PM/.test(await ev("document.querySelector('.atc-time [data-k=head]').textContent")), { a1, s });
    await zoom('time-out', '.atc-time');
    ok('time API called, shell fetched', hits.api > 0 && hits.shell > 0, hits);
    ok('no page exceptions', !errors.length, errors);

    console.log(`\n${fail ? '✗' : '✓'} ${pass} passed, ${fail} failed · PNGs in ${OUT}`);
    clearTimeout(bail); await send('Browser.close').catch(() => {}); ws.close(); await sleep(800); process.exit(fail ? 1 : 0);
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(2); }); else module.exports = { page, answer, api, BASE };
