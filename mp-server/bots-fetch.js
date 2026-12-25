// What a bot goes for when its bag runs low: the nearest bag or box that is worth the way.
//
//   const want = fetch(X, p, m, quiet);     // X: the rules (rules.js or a tab) with rlNeed, rlHigh, rlHad, RL_KINDS; quiet: nobody is after it just now
//   want: null or { x, y, box, near }       // near: so close that it need only stand there (a box: fetch.loot)
//   fetch.hurt(p, quiet)                    // time to put a healing pack on; fetch.busy(p): it is doing so, hands off the trigger
//   fetch.best(X, p, d)                     // the special gun it carries, if that has rounds and suits the distance
const far = (l, p) => Math.hypot(l.x - p.x, l.y - p.y);
module.exports = (X, p, m, quiet) => {
    if (!p.bag || p.state !== 'up') return null; const need = X.rlNeed(p), room = p.arms.some(a => !X.RG_GUNS[a].nade && (p.bag[a] || 0) < 0.8 * X.RG_GUNS[a].keep), sore = !!p.kits && p.kits.n < 3 && (p.hp < 70 || !p.kits.n); if (!room && !sore) return null; let best = null, cost = 1e9;
    for (const l of m.loot || []) {
        if (l.kind === 'pile') continue;
        const K = X.RL_KINDS[l.kind], d = far(l, p); if (l.done !== undefined || X.rlHad(l, p) || (K.box && X.rlHigh(l) > 4) || (l.kind === 'cache' && m.kind === 'teams') || (l.z || 0) > p.z + 0.6 || !(l.kind === 'med' ? sore : room)) continue;
        // A bag on the way is always taken; further off only when it is quiet or needed; a box in a break, or when little is left.
        if (K.box ? !(m.calm > 0 || need > 0.35 || (quiet && need > 0.1) || m.kind === 'teams') : d > (need > 0.5 || (l.kind === 'med' && p.hp < 50) ? 16 : quiet ? 9 : 3.5)) continue; if (d < cost) { cost = d; best = l; }
    }
    return best && { x: best.x, y: best.y, box: !!X.RL_KINDS[best.kind].box, near: far(best, p) < (X.RL_KINDS[best.kind].box ? 1.35 : 0.5), id: best.id };
};
// All it can use out of the box beside it, and a special gun if it has none. ask(op): how it does something with its inventory.
module.exports.loot = (X, p, id, ask) => { ask(['open']); ask(['all']); if (!p.arms.some(a => ['saw', 'bolt', 'lynx'].includes(a))) ask(['take', id, 'gun', 'saw']); ask(['shut']); };
module.exports.hurt = (p, quiet) => !!p.kits && p.kits.n > 0 && !p.mend && quiet && p.hp < 55;
module.exports.busy = p => !!p.mend;
module.exports.best = (X, p, d) => p.arms.find(a => (a === 'saw' ? d > 3 : (a === 'bolt' || a === 'lynx') && d > 9) && X.rgRounds(p, a) > 0);
