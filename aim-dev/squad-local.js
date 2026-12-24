// Try the squad alone: a server on this PC only (no certificate, no Plus check) and mates played by bots, who join whatever squad you open.
//
//   "/c/Program Files/nodejs/node.exe" aim-dev/squad-local.js            # one mate; 1 to 3, then fair or good:
//   … squad-local.js 3 fair
//
// It opens the game. In it: Open a squad, wait a moment for them, Start. Ctrl+C ends it. A colleague on the network cannot get in here:
// for that there is mp-server/server.js.
const path = require('path'), { spawn } = require('child_process'), { createServer } = require('../mp-server/server'), { tab, bot } = require('../mp-server/test-range');
const [n = '1', skill = 'fair', quiet] = process.argv.slice(2), mates = Math.max(1, Math.min(3, +n || 1)), NAMES = ['Bilal (bot)', 'Sana (bot)', 'Omar (bot)'], PORT = 7790;

async function local({ mates, skill, port = PORT, log = true }) {
    const s = createServer({ port, log, plusTags: null }), at = await s.listen(port, '127.0.0.1').catch(() => s.listen(0, '127.0.0.1')), url = 'ws://127.0.0.1:' + at;
    const bots = NAMES.slice(0, mates).map((name, i) => { const t = tab(name); bot(t, i + 1, skill, { near: 8, lift: 'after' }); t.rnInit(); t.poolNetConnect(url); return t; }), isBot = name => NAMES.includes(name);
    // One without a squad joins the first that a person has opened; when no person is left in his, he goes too.
    const seek = setInterval(() => bots.forEach(t => {
        const st = t.rnState(); if (st.line !== 'open') return;
        if (st.table) { if (!st.table.seats.some(q => q.name && !isBot(q.name) && q.state !== 'left')) t.rnLeave(); return; }
        const open = (st.tables || []).find(q => q.names.length < q.size && q.names.some(x => !isBot(x))); if (open) t.rnJoin(open.id);
    }), 700);
    let was = performance.now(); const beat = setInterval(() => { const now = performance.now(), dt = (now - was) / 1000; was = now; bots.forEach(t => { try { t.play(Math.min(0.25, dt)); } catch (e) { console.log(t.name, e.stack); } }); }, 15);
    return { url, s, bots, close: async () => { clearInterval(seek); clearInterval(beat); bots.forEach(t => t.poolNetDisconnect()); await s.close(); } };
}
module.exports = local;

if (require.main === module) (async () => {
    const L = await local({ mates, skill }), page = 'file:///' + path.join(__dirname, 'zombies.html').replace(/\\/g, '/').replace(/ /g, '%20') + '?name=' + encodeURIComponent(process.env.NAME || 'You') + '&server=' + L.url;
    console.log('Server for this PC only: ' + L.url + '\nMates: ' + L.bots.map(t => t.name).join(', ') + '\nThe game: ' + page + '\nIn it: Open a squad, then Start. Ctrl+C here ends it.');
    if (quiet !== 'quiet') spawn(require('../pool-dev/browser').browserPath(), ['--new-window', page], { stdio: 'ignore', detached: true }).unref();
})().catch(e => { console.log(e.stack); process.exit(1); });
