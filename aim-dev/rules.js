// The range's rules for Node, without its picture: mp-server/range.js plays a squad's match with them. The same files the
// userscript carries, in the same order; from those that also draw, only what stands above the drawing.
//
//   const X = require('../aim-dev/rules')();      // read and compiled once, then kept
//
// A name missing here, or a heading that was renamed, says so at once instead of failing in the middle of a match.
const fs = require('fs'), path = require('path');
const text = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n');
const need = (f, what, i) => { if (i < 0 || !(i >= 0)) throw new Error('rules.js: ' + f + ' has no ' + what); return i; };

// From one place to another; the lines of a few small helpers.
const upTo = (f, mark) => { const s = text(f); return s.slice(0, need(f, '"' + mark + '"', s.indexOf('    // ── ' + mark))); };
const part = (f, from, to) => { const s = text(f), a = need(f, '"' + from + '"', s.indexOf(from)); return s.slice(a, need(f, 'end of "' + from + '"', s.indexOf(to, a)) + to.length); };
const lines = (f, names) => names.map(n => part(f, '    const ' + n + ' = ', '\n')).join('');

// The places' files; without the yard's there are no teams, without the island's the zombies are met in the street only.
const PLACES = ['range-town.js', 'range-isle.js', 'range-yard.js'].filter(f => fs.existsSync(path.join(__dirname, f)));
const source = () => [
    // What the picture would lend: only named while loading, never called here.
    'const RG_HIT = { floor: {}, barrel: {} };\n',
    part('../pool-dev/pool-physics.js', '    function ppRandom(', '\n    }\n'),
    lines('../pool-dev/pool-camera.js', ['pcSub', 'pcDot', 'pcCross', 'pcNorm', 'pcEase']),
    text('range-core.js'),
    text('range-climb.js'),
    upTo('range-body.js', 'The picture'),
    upTo('range-place.js', 'To the eye'),
    ...PLACES.map(f => upTo(f, 'What stands there')),
    text('range-match.js'),
    upTo('range-blast.js', 'To the eye'),
    upTo('range-supply.js', 'To the eye'),
    text('range-horde.js'),
    upTo('range-teams.js', 'To the eye'),
    text('range-net.js'),
].join('\n');

const NAMES = ['ppRandom', 'RK_PLACES', 'RH_PLACES', 'RG_MORE', 'RG_RULES', 'rgNew', 'RM_TICK', 'rmNew', 'rmJoin', 'rmStep', 'rmShow', 'rmSay', 'rxWorld', 'RN_TICK', 'RN_FOE', 'RN_MAN', 'RN_SEEN', 'RN_FELT', 'rnFine', 'rnStep', 'rnMe', 'rnDiff', 'rnFoe', 'rnMix', 'rnMan', 'rmSpot', 'rnRules', 'rnFind', 'rnPlace', 'RN_STATES', 'RN_POSE', 'rvNew', 'rvJoin', 'rvStep', 'rlRow'];
let kept = null;
// more: other names wanted, for a test.
module.exports = more => {
    if (more) return new Function('"use strict";\n' + source() + '\nreturn { ' + NAMES.concat(more).join(', ') + ' };')();
    return kept || (kept = module.exports([]));
};
module.exports.source = source;
