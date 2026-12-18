// Evaluates typist-core.js + typist-ui.js as one unit against stub host helpers and returns the internals.
// Both files are indented blocks of the userscript's IIFE body, so a Function wrapper runs the same source.
const fs = require('fs');
const path = require('path');

const FILES = ['typist-core.js', 'typist-ui.js'];
const source = () => FILES.map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n\n');

function stubEnvironment(store) {
    global.localStorage = {
        _s: store || {},
        getItem(k) { return Object.prototype.hasOwnProperty.call(this._s, k) ? this._s[k] : null; },
        setItem(k, v) { this._s[k] = String(v); },
        removeItem(k) { delete this._s[k]; }
    };
    if (typeof global.performance !== 'object') global.performance = { now: () => Date.now() };
}

// The host helpers Keystorm calls, as the userscript defines them.
const HOST = `
    function lsJSON(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (_) { return fallback; } }
    const userXP = { totalXP: 0 };
    const __xp = [], __btn = [];
    function awardGameXP(type, perf) { __xp.push({ type, perf }); userXP.totalXP += 25; }
    function updateGameScoreBtn(game, cur, best) { __btn.push({ game, cur, best }); }
`;

module.exports = function load(opts) {
    opts = opts || {};
    stubEnvironment(opts.store);
    return new Function(HOST + source() + `
        return { KS_SECS, KS_TIERS, KS_MODES, KS_DESC, KS_WORDS, KS_QUOTES, KS_CODE, ksRng, ksCodeWords, ksDrillPool, ksFill, ksNewRun, ksDone, ksPassages, ksGhostKey, ksKey, ksNetChars, ksWpm, ksAcc, ksScore,
            ksSample, ksGhostAt, ksWordState, ksSummary, ksWrap, ksBestKey, ksLoad, ksSave, ksRecord, ksWeak, ksMissRate,
            initKeystorm, ksDetach, ksToggleMax, ksOnThemeChange, ksSyncScoreBtn, ksLbMode, ksLbDim, ksS, xp: __xp, btn: __btn };
    `)();
};
module.exports.source = source;
module.exports.FILES = FILES;
