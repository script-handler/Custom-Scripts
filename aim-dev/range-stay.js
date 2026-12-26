    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — WHAT STAYS IN THE WIDGET
    // ═══════════════════════════════════════════════════════════════════
    // The game is a file of its own (ATCRange.js), there only while its panel is open. The boards, the badges and the cloud
    // need this much of it always; its rules, the server's too, read it here as well.
    const RG_LIST = ['alley', 'loop', 'depot', 'line', 'long', 'draw'], RG_RANK = ['No medal', 'Bronze', 'Silver', 'Gold'];
    // Everything with a board: gold, silver, bronze. A course's in seconds, the draw's in ms, all others in points. The zombies' two places have boards of their own: horde and squad are the street's, …Isle the island's.
    const RG_PAR = { alley: [18, 26, 42], loop: [24, 36, 54], depot: [44, 62, 92], line: [3200, 1900, 900], long: [4200, 2300, 1000], draw: [520, 650, 850], horde: [40000, 15000, 5000], hordeIsle: [40000, 15000, 5000], squad: [40000, 15000, 5000], squadIsle: [40000, 15000, 5000], teams: [50, 20, 5] };
    const RG_TIMED = ['alley', 'loop', 'depot', 'draw'], rgPts = id => !!RG_PAR[id] && !RG_TIMED.includes(id);    // rgPts: ranked by points, more is better
    const rgBeats = (id, v, old) => v > 0 && (!old || (rgPts(id) ? v > old : v < old));
    // The three courses were built anew, twice as large, on 2026-12-26: their times have boards of their own ('…Wide', letters only, as sync.yml wants), and a best from the small ones is not one here. wide: these bests know that.
    const RG_WIDE = ['alley', 'loop', 'depot'];
    function rgMine() { const q = lsJSON('rangeBests', null), B = q && typeof q === 'object' && !Array.isArray(q) ? q : {}; if (!B.wide) { RG_WIDE.forEach(k => { delete B[k]; if (B.splits) delete B.splits[k]; }); B.wide = 1; } return B; }
    // A result's medal: 3 gold, 2 silver, 1 bronze, 0. v: ms or points, as the board keeps it.
    function rgMedal(id, v) { const i = v > 0 && RG_PAR[id] ? RG_PAR[id].findIndex(p => (rgPts(id) ? v >= p : (id === 'draw' ? v : v / 1000) <= p)) : -1; return i < 0 ? 0 : 3 - i; }
