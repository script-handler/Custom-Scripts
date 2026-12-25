// Writes pool where it goes: ATCPool.js, and the little of it that stays in the widget. The work is tools/games.js's, which does the
// shooting range's file as well, because that one carries pool's graphics and sound.
//
//   node pool-dev/reinsert.js           # write
//   node pool-dev/reinsert.js --check   # exit 1 if a file is not what pool-dev/ says
const games = require('../tools/games'), { locate, trim, eolOf, TARGET } = games;

// The splices other folders do (ludo-dev/) use these.
module.exports = { locate, trim, eolOf, TARGET };
if (require.main === module) games.main();
