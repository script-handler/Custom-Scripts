// Local test server for the live portal: serves the widget WITH the bridge (applied in memory, the file on disk is untouched) and what
// it fetches from beside itself, the shell and the games' files, all read fresh on every request, so an edit shows on the next reload.
// (A change in pool-dev/ or aim-dev/ shows after node tools/games.js.)
// Nothing is pushed; only a browser whose loader opts in (localStorage.atcDev, see README) runs these copies.
//
//   "C:/Program Files/nodejs/node.exe" shell-dev/serve.js [port]
const http = require('http'), fs = require('fs'), path = require('path');
const { bridge } = require('./bridge');
const ROOT = path.join(__dirname, '..'), PORT = +process.argv[2] || 8737, ORIGIN = 'http://localhost:' + PORT, BESIDE = ['/ATCShell.js', '/ATCPool.js', '/ATCRange.js'];
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

http.createServer((req, res) => {
    // CORS + Chrome's private-network preflight: an https page fetching localhost.
    const head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Allow-Headers': '*', 'Cache-Control': 'no-store' };
    if (req.method === 'OPTIONS') { res.writeHead(204, head); return res.end(); }
    const p = req.url.split('?')[0];
    try {
        const body = p === '/AttendanceTimeCheckerPlus.js' ? bridge(read(p)) : BESIDE.includes(p) ? read(p) : null;
        if (body == null) { res.writeHead(404, head); return res.end('not found'); }
        res.writeHead(200, { ...head, 'Content-Type': 'text/javascript; charset=utf-8' }); res.end(body);
        console.log(new Date().toLocaleTimeString(), 'served', p);
    } catch (e) { res.writeHead(500, head); res.end(String(e)); console.error(e.message); }
}).listen(PORT, '127.0.0.1', () => console.log(`ATC dev server on ${ORIGIN}  (Ctrl+C to stop)`));
