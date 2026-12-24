// Lists this server in the leaderboard gist, so the widget's Online screens can offer it.
// Opt-in: only with the host key (the bot's SERVER_HOST_KEY secret) in certs/host-key.txt or
// ATC_HOST_KEY. The sync bot writes the entry (sync.yml, server-announce): on start, once a day
// (the widget drops entries over 2 days old), and off again on a clean stop.
const fs = require('fs');
const path = require('path');
const os = require('os');

const DAY = 24 * 60 * 60 * 1000;
const DISPATCH_URL = 'https://api.github.com/repos/script-handler/github-actions-bot/dispatches';

// The office address: the first real adapter's, virtual switches (Hyper-V, WSL, VMs) last.
function lanAddress(nets = os.networkInterfaces()) {
    const all = Object.entries(nets).flatMap(([name, list]) => (list || []).filter(a => a.family === 'IPv4' && !a.internal)
        .map(a => ({ ip: a.address, virtual: /vethernet|virtual|vmware|wsl|hyper-v/i.test(name) })));
    const best = all.find(a => !a.virtual) || all[0];
    return best ? best.ip : '';
}

function hostKey() {
    if (process.env.ATC_HOST_KEY) return process.env.ATC_HOST_KEY.trim();
    try { return fs.readFileSync(path.join(__dirname, 'certs', 'host-key.txt'), 'utf8').trim(); } catch { return ''; }
}
// The low-privilege dispatcher token, from the userscript beside this folder (its one home).
function dispatchToken() {
    const src = fs.readFileSync(path.join(__dirname, '..', 'AttendanceTimeCheckerPlus.js'), 'utf8');
    return String.fromCharCode(...src.match(/GH_DISPATCHER_PAT = String\.fromCharCode\(([\d,\s]+)\)/)[1].split(',').map(Number));
}

// → { up, stop }. up() lists the server and keeps it listed; stop() takes it off.
function createAnnouncer({ key, token, addr, name, fetch: get = fetch, say = console.log }) {
    let timer = null;
    const post = async down => {
        const r = await get(DISPATCH_URL, {
            method: 'POST',
            headers: { 'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json', 'User-Agent': 'atc-pool-server' },
            body: JSON.stringify({ event_type: 'server-announce', client_payload: { host_key: key, addr, name, down } }),
        });
        if (!r.ok) throw new Error('dispatch ' + r.status);
    };
    const send = down => post(down).then(() => true, e => { say("Server list: can't reach the bot (" + e.message + ').'); return false; });
    return {
        up() { clearInterval(timer); timer = setInterval(() => send(false), DAY); timer.unref(); return send(false); },
        stop() { clearInterval(timer); return send(true); },
    };
}

module.exports = { createAnnouncer, lanAddress, hostKey, dispatchToken };
