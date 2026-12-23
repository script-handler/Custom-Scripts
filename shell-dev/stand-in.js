// The host-run stand-in portal over HTTP, for driving it from the Playwright MCP (or any browser with request routing).
//   "C:/Program Files/nodejs/node.exe" shell-dev/stand-in.js        # http://localhost:8741
// GET /?u=<url-encoded original URL> answers as host-run does (404 = blocked); POST /api {json} merges into its mock data.
// In Playwright (browser_run_code_unsafe), keep the real portal URL and proxy every request here:
//   await page.route('**/*', async r => { const u = r.request().url(); if (/fonts\.(googleapis|gstatic)/.test(u)) return r.continue();
//     const x = await fetch('http://localhost:8741/?u=' + encodeURIComponent(u)); if (x.status !== 200) return r.abort();
//     r.fulfill({ status: 200, contentType: x.headers.get('content-type'), headers: { 'Access-Control-Allow-Origin': '*' }, body: Buffer.from(await x.arrayBuffer()) }); });
//   await page.goto('https://globalportal.mtbc.com/#/time-absence/attendence-record');
const http = require('http'), { answer, api } = require('./host-run');
const PORT = +process.env.PORT || 8741;
http.createServer((q, s) => {
    if (q.method === 'POST' && q.url === '/api') { let b = ''; q.on('data', d => b += d); q.on('end', () => { try { Object.assign(api, JSON.parse(b)); s.end('ok'); } catch (e) { s.writeHead(400); s.end(String(e)); } }); return; }
    const u = new URL(q.url, 'http://x').searchParams.get('u'), a = u && answer(u);
    if (!a) { s.writeHead(404); s.end(); return; }
    s.writeHead(200, { 'Content-Type': a[0], 'Access-Control-Allow-Origin': '*' }); s.end(a[1]);
}).listen(PORT, () => console.log('stand-in on http://localhost:' + PORT));
