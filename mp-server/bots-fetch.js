// What a bot goes for when its bag runs low: the game's own (aim-dev/range-mind.js), as a module.
//
//   const want = fetch(X, p, m, quiet);     // X: the rules (rules.js or a tab); null or { x, y, box, near, id }
//   fetch.loot, .hurt, .busy, .best
const fs = require('fs'), path = require('path'), M = new Function(fs.readFileSync(path.join(__dirname, '../aim-dev/range-mind.js'), 'utf8') + '\nreturn { rqMind, RQ_SKILL, rqFetch, rqLoot, rqHurt, rqBusy, rqBest };')();
module.exports = Object.assign((...a) => M.rqFetch(...a), { loot: M.rqLoot, hurt: M.rqHurt, busy: M.rqBusy, best: M.rqBest, mind: M.rqMind, SKILL: M.RQ_SKILL });
