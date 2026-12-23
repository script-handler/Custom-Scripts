// host-run.js in parallel: the same file split at its "── section" headers into groups, each in its own browser (5 at a time): the shared
// setup, its sections, the tail. Every section runs exactly once; a group that crashes fails the run. GROUPS names the sections that may
// start one; the rest lean on the page or the helpers of the section before.
//   "C:/Program Files/nodejs/node.exe" shell-dev/host-parts.js [browsers] [outDir]
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const FILE = path.join(__dirname, 'host-run.js'), MARK = "    console.log('\\n── ";
const GROUPS = /^(Timeline, Glass|Every theme|Material You|Cyberpunk, user|Glassmorphic palettes|Modals in dark|Clear Crystal|Popovers over|A modal inside|Portal data)/;
if (process.env.HOST_PART) { // a child: the cut-down source, compiled under host-run's own name
    const Module = require('module'), cut = fs.readFileSync(FILE, 'utf8').split(MARK), [a, b] = process.env.HOST_PART.split('-').map(Number), last = cut.length - 1;
    const at = cut[last].indexOf('\n    console.log(`\\n${fail'), tail = cut[last].slice(at); if (at < 0) throw new Error('host-run.js: no summary line'); cut[last] = cut[last].slice(0, at);
    const body = cut[0] + cut.slice(1).slice(a, b).map(x => MARK + x).join('') + tail, m = new Module(FILE);
    m.filename = FILE; m.paths = Module._nodeModulePaths(__dirname); process.argv = [process.argv[0], FILE, process.env.HOST_OUT];
    m._compile(body.replace('if (require.main === module) main()', 'if (true) main()'), FILE);
} else {
    const n = +process.argv[2] || 5, out = path.resolve(process.argv[3] || path.join(os.tmpdir(), 'shell-host-run')), secs = fs.readFileSync(FILE, 'utf8').split(MARK).slice(1);
    const starts = secs.map((x, i) => !i || GROUPS.test(x) ? i : -1).filter(i => i >= 0), queue = starts.map((x, k) => [x, starts[k + 1] || secs.length]), groups = queue.length, t0 = Date.now();
    let pass = 0, fail = 0, crashed = 0;
    const run = ([x, y]) => new Promise(done => {
        const t = Date.now(), c = spawn(process.execPath, [__filename], { env: { ...process.env, HOST_PART: x + '-' + y, HOST_OUT: out } }); let log = '';
        c.stdout.on('data', d => log += d); c.stderr.on('data', d => log += d);
        c.on('exit', code => { const r = /(\d+) passed, (\d+) failed/.exec(log); if (r) { pass += +r[1]; fail += +r[2]; } else crashed++;
            console.log(`${log.trimEnd()}\n[sections ${x + 1}–${y}: ${Math.round((Date.now() - t) / 1000)} s${r ? '' : ', CRASHED exit ' + code}]`); done(); }); });
    const worker = async () => { while (queue.length) await run(queue.shift()); };
    Promise.all(Array.from({ length: n }, worker)).then(() => {
        console.log(`\nTOTAL ${pass} passed, ${fail} failed, ${crashed} crashed · ${secs.length} sections in ${groups} groups · ${Math.round((Date.now() - t0) / 1000)} s`); process.exit(fail || crashed ? 1 : 0); });
}
