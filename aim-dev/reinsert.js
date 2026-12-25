// Writes the shooting range where it goes: ATCRange.js, and the little of it that stays in the widget. The work is tools/games.js's.
//
//   node aim-dev/reinsert.js           # write
//   node aim-dev/reinsert.js --check   # exit 1 if a file is not what aim-dev/ says
if (require.main === module) require('../tools/games').main();
