// Try Team Deathmatch alone: a server on this PC only (no certificate, no Plus check) and bots on both sides, who come to whatever
// table you open and fill it up to the split you name.
//
//   "/c/Program Files/nodejs/node.exe" aim-dev/teams-local.js            # 2v2 with you: one bot beside you, two against you
//   … teams-local.js 1v3 good                                            # red v blue, then fair (default), good or best
//
// It opens the game. In it: Zombies, Teams, Open a table, take a seat, wait a moment for them, Start. Ctrl+C ends it. A colleague on
// the network cannot get in here: for that there is mp-server/server.js.
const path = require('path'), { spawn } = require('child_process'), { createServer } = require('../mp-server/server'), { tab } = require('../mp-server/test-range'), { bot } = require('../mp-server/test-teams');
const NAMES = ['Bilal', 'Sana', 'Omar', 'Zara', 'Idris', 'Mina', 'Yusuf'].map(n => n + ' (bot)'), PORT = 7791, OTHER = { red: 'blue', blue: 'red' };

async function local({ red = 2, blue = 2, skill = 'fair', port = PORT, log = true }) {
    const s = createServer({ port, log, plusTags: null }), at = await s.listen(port, '127.0.0.1').catch(() => s.listen(0, '127.0.0.1')), url = 'ws://127.0.0.1:' + at, want = { red, blue };
    const bots = NAMES.slice(0, red + blue - 1).map((name, i) => { const t = tab(name); bot(t, i + 1 + Math.floor(Math.random() * 1e4), skill); t.rnInit(); t.poolNetConnect(url); return t; }), isBot = name => NAMES.includes(name);
    // One without a table joins the first that a person has opened; when no person is left at his, he goes too. Before it begins they spread themselves as wanted.
    const seek = setInterval(() => {
        for (const t of bots) {
            const st = t.rnState(); if (st.line !== 'open') continue;
            if (st.table) { if (!st.table.seats.some(q => q.name && !isBot(q.name) && q.state !== 'left' && q.state !== 'free')) t.rnLeave(); continue; }
            const open = (st.tables || []).find(q => q.kind === 'teams' && q.names.length < red + blue && q.names.some(x => !isBot(x))); if (open) { t.rnJoin(open.id); break; }
        }
        const T = bots.map(t => [t, t.rnState().table]).filter(q => q[1] && !q[1].live); if (!T.length) return; const seats = T[0][1].seats, n = side => seats.filter(q => q.name && q.side === side).length;
        for (const side of ['red', 'blue']) { const o = OTHER[side], one = T.find(q => seats[q[1].you] && seats[q[1].you].side === side), free = seats.findIndex(q => !q.name && q.side === o); if (n(side) > want[side] && n(o) < 4 && one && free >= 0) { one[0].rnSit(o, free % 4); break; } }
    }, 500);
    let was = performance.now(); const beat = setInterval(() => { const now = performance.now(), dt = (now - was) / 1000; was = now; bots.forEach(t => { try { t.play(Math.min(0.25, dt)); } catch (e) { console.log(t.name, e.stack); } }); }, 15);
    return { url, s, bots, close: async () => { clearInterval(seek); clearInterval(beat); bots.forEach(t => t.poolNetDisconnect()); await s.close(); } };
}
module.exports = local;

if (require.main === module) (async () => {
    if (!require('./rules')().rnRules('teams')) { console.log('No yard on this disk (aim-dev/range-yard.js), so no teams yet.'); process.exit(1); }
    const [split = '2v2', skill = 'fair', quiet] = process.argv.slice(2), m = /^([1-4])v([1-4])$/i.exec(split); if (!m || !['fair', 'good', 'best'].includes(skill)) { console.log('How: teams-local.js [1v1 … 4v4] [fair | good | best]'); process.exit(1); }
    const L = await local({ red: +m[1], blue: +m[2], skill }), page = 'file:///' + path.join(__dirname, 'zombies.html').replace(/\\/g, '/').replace(/ /g, '%20') + '?pick=teams&name=' + encodeURIComponent(process.env.NAME || 'You') + '&server=' + L.url;
    console.log('Server for this PC only: ' + L.url + '\nRed against blue, ' + split + ' with you, bots: ' + L.bots.map(t => t.name).join(', ') + '\nThe game: ' + page + '\nIn it: Open a table, take a seat, then Start. Ctrl+C here ends it.');
    if (quiet !== 'quiet') spawn(require('../pool-dev/browser').browserPath(), ['--new-window', page], { stdio: 'ignore', detached: true }).unref();
})().catch(e => { console.log(e.stack); process.exit(1); });
