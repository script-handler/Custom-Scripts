// Players who are no persons, for Team Deathmatch: the game's own (aim-dev/range-mind.js), as a module.
//
//   const think = mind(X, () => ({ p, m }), seed, skill), inp = think(dt); think.hear(seat, k);
const { mind, SKILL } = require('./bots-fetch');
module.exports = { mind, SKILL };
