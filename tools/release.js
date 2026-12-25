// main holds what runs, and nothing else: what every browser loads, and the game server. Sources, tests, tools and plans stay on the
// development branch. Never merge that branch into main; stand on it, commit, and run this:
//
//   node tools/release.js                        what main would get, lose and keep; changes nothing
//   node tools/release.js --commit "message"     one commit on your local main, without leaving your branch; pushing it is up to you
//
// The push is the release: every loader takes main on its next page load.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), at = process.argv.indexOf('--commit'), message = at > 0 ? process.argv[at + 1] : '';
const git = (args, opts) => execFileSync('git', args, Object.assign({ cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'] }, opts)).trim();
const stop = why => { console.log('\n✗ ' + why); process.exit(1); };

// What the server's rules are read from, by asking them.
function ruleFiles() {
    const out = new Set(), read = fs.readFileSync, rules = path.join(ROOT, 'aim-dev', 'rules.js'); out.add('aim-dev/rules.js');
    fs.readFileSync = function (f) { const p = path.relative(ROOT, String(f)).replace(/\\/g, '/'); if (/^(aim|pool)-dev\//.test(p)) out.add(p); return read.apply(this, arguments); };
    try { require(rules)(); } finally { fs.readFileSync = read; } return out;
}
const RULES = ruleFiles();
// From the branch to main; off main; whatever is neither stays on main as it is.
const RUNS = /^(AttendanceTimeCheckerPlus\.js|ATC\w+\.js|glass-theme-bg\/.*|cloudflare-worker\/.*|build-token\.js|README\.md|INSTALLATION\.md|\.gitignore|mp-server\/(?!test|tune|probe|bots-|bridge\.html).*)$/;
const DEV = /^([a-z]+-dev|tools|docs|Cyberpunk Attendance Widgets)\/|_PLAN\.md$|^mp-server\/(test|tune|probe|bots-|bridge\.html)/;
const goes = f => RUNS.test(f) || RULES.has(f), off = f => !goes(f) && DEV.test(f);

const list = ref => new Map(git(['ls-tree', '-r', '-l', '-z', ref]).split('\0').filter(Boolean).map(l => { const m = /^(\d+) blob (\w+) +(\d+)\t([\s\S]+)$/.exec(l); return [m[4], { mode: m[1], sha: m[2], size: +m[3] }]; }));
try { git(['fetch', '-q', 'origin', 'main']); } catch (_) { console.log('! main could not be fetched: going by the last one seen'); }
const main = list('origin/main'), head = list('HEAD'), next = new Map();
for (const [f, b] of main) if (!goes(f) && !off(f)) next.set(f, b);
for (const [f, b] of head) if (goes(f)) next.set(f, b);
const added = [...next.keys()].filter(f => !main.has(f)), changed = [...next.keys()].filter(f => main.has(f) && main.get(f).sha !== next.get(f).sha), gone = [...main.keys()].filter(f => !next.has(f));

const mb = m => ([...m.values()].reduce((n, b) => n + b.size, 0) / 1e6).toFixed(1) + ' MB', folders = l => { const n = {}; l.forEach(f => { const k = f.includes('/') ? f.split('/')[0] + '/' : f; n[k] = (n[k] || 0) + 1; }); return Object.entries(n).map(([k, c]) => k + (c > 1 ? ' (' + c + ')' : '')).join(', ') || 'nothing'; };
console.log('main now: ' + main.size + ' files, ' + mb(main) + '   →   ' + next.size + ' files, ' + mb(next));
console.log('  new      ' + folders(added) + '\n  changed  ' + folders(changed) + '\n  off main ' + folders(gone) + '\n  as it is ' + folders([...next.keys()].filter(f => !added.includes(f) && !changed.includes(f))));

// Nothing half done, nothing forgotten.
const dirty = git(['status', '--porcelain', '-z', '-uall']).split('\0').filter(Boolean).map(l => l.slice(3)).filter(goes);
const lost = git(['diff', '--name-only', '-z', 'origin/main', 'HEAD']).split('\0').filter(f => f && !goes(f) && !DEV.test(f));
try { execFileSync(process.execPath, [path.join(__dirname, 'games.js'), '--check'], { cwd: ROOT, stdio: 'pipe' }); } catch (e) { stop('tools/games.js --check fails: the widget and the games do not belong together\n' + String(e.stdout)); }
if (lost.length) stop('neither for main nor for the branch only, decide in tools/release.js: ' + lost.join(', '));
if (dirty.length) stop('not committed on your branch yet: ' + dirty.join(', '));

// Laid out on its own, as main will be: does the server find its rules, and are they these? Is each game the one the widget asks for?
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atc-release-')), env = Object.assign({}, process.env, { GIT_INDEX_FILE: path.join(dir, 'index') }); let tree = '';
try {
    git(['read-tree', '--empty'], { env });
    git(['update-index', '-z', '--index-info'], { env, input: [...next].map(([f, b]) => b.mode + ' ' + b.sha + '\t' + f + '\0').join('') });
    tree = git(['write-tree'], { env }); git(['checkout-index', '-a', '--prefix=' + dir.replace(/\\/g, '/') + '/out/'], { env });
    const out = path.join(dir, 'out'), ask = r => execFileSync(process.execPath, ['-e', "require('./mp-server/range'); const X = require('./aim-dev/rules')(); console.log([X.RG_RULES, X.rnRules('horde'), X.rnRules('teams')].join())"], { cwd: r, encoding: 'utf8' }).trim();
    if (ask(out) !== ask(ROOT)) stop('the server on main would play by other rules than the pages');
    const w = fs.readFileSync(path.join(out, 'AttendanceTimeCheckerPlus.js'), 'utf8').replace(/\r\n/g, '\n');
    for (const [, file, v] of w.matchAll(/file: '(\w+\.js)', v: '(\w+)'/g)) if (require('crypto').createHash('sha256').update(fs.readFileSync(path.join(out, file), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 12) !== v) stop(file + ' on main would not be the one the widget asks for');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
console.log('\n✓ whole: the widget finds its games, the server its rules');

if (at < 0) { console.log('  Nothing was changed. To make the commit: node tools/release.js --commit "message"'); process.exit(0); }
if (!message || message.startsWith('--')) stop('--commit needs a message');
if (git(['branch', '--show-current']) === 'main') stop('you are on main: go back to the development branch first');
const base = git(['rev-parse', 'origin/main']); let local = ''; try { local = git(['rev-parse', '--verify', '-q', 'refs/heads/main']); } catch (_) {}
if (local && git(['merge-base', local, base]) !== local) stop('your local main has commits that origin does not: push or drop them first');
if (tree === git(['rev-parse', base + '^{tree}'])) stop('main has all of this already');
const made = git(['commit-tree', tree, '-p', base, '-m', message]); git(['update-ref', 'refs/heads/main', made].concat(local || []));
console.log('✓ ' + made.slice(0, 7) + ' on your local main. The release itself: git push origin main');
