// Splices the ludo-dev/ engine into AttendanceTimeCheckerPlus.js.
//
//   node ludo-dev/reinsert.js           # splice
//   node ludo-dev/reinsert.js --check   # exit 1 if the userscript's copy differs
//
// The same sentinel splice as pool-dev/ and snake-dev/ (its helpers are pool-dev/reinsert.js's):
// missing, doubled or out-of-order sentinels change nothing.
const fs = require('fs');
const path = require('path');
const { FILES } = require('./load');
const { locate, trim, eolOf, TARGET } = require('../pool-dev/reinsert');

const SPEC = {
    name: 'ludo engine',
    open:  '    // ═══ LUDO ENGINE — generated from ludo-dev/, do not edit here ═══',
    close: '    // ═══ END LUDO ENGINE ═══',
};
const devBlock = eol => FILES.map(f => trim(fs.readFileSync(path.join(__dirname, f), 'utf8'))).join('\n\n').replace(/\n/g, eol);

if (require.main === module) {
    const src = fs.readFileSync(TARGET, 'utf8'), eol = eolOf(src);
    let where;
    try { where = locate(src, SPEC); } catch (e) { console.error('✗ ' + e.message); process.exit(1); }
    const block = devBlock(eol), old = src.slice(where.bodyStart, where.closeAt);
    if (trim(old) === trim(block)) { console.log('· ludo engine: already up to date'); process.exit(0); }
    if (process.argv.includes('--check')) { console.error('✗ ludo engine: the userscript copy differs from ludo-dev/'); process.exit(1); }
    fs.writeFileSync(TARGET, src.slice(0, where.bodyStart) + block + eol + src.slice(where.closeAt), 'utf8');
    const delta = trim(block).split('\n').length - trim(old).split('\n').length;
    console.log('✓ ludo engine: replaced (' + (delta >= 0 ? '+' : '') + delta + ' lines). Now run: node ludo-dev/verify-all.js');
}
module.exports = { SPEC, devBlock };
