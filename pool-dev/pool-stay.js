    // ═══════════════════════════════════════════════════════════════════
    // 8-BALL POOL — WHAT STAYS IN THE WIDGET
    // ═══════════════════════════════════════════════════════════════════
    // The game is a file of its own (ATCPool.js), there only while its panel is open. ⚙️'s cloths and the cues that
    // achievements earn are needed without it. Online play's connection (pool-net.js) stays too: Ludo and the range use it.

    const PG_FELTS = {
        green:     { felt: ['#2E8F70', '#1D6E55', '#114534'], cushion: '#185F4B', jaw: '#0F4234', nose: '#0E3B2F',
            light: { far: ['#2E8A69', '#1C6A51', '#155842', '#0E4130'], near: ['#4DB28C', '#2A8564', '#22765A', '#185E47'], shade: '#03110C' } },
        red:       { felt: ['#9C3E3B', '#7A2C2B', '#491719'], cushion: '#6B2626', jaw: '#4E1A1B', nose: '#451617' },
        blue:      { felt: ['#3272AB', '#245B8D', '#143659'], cushion: '#1F4F7D', jaw: '#163C5F', nose: '#133453' },
        lightgrey: { felt: ['#A3AEB8', '#86929D', '#59636D'], cushion: '#707C87', jaw: '#56606A', nose: '#4C565F' },
        purple:    pgFeltFrom('#7A55B5', '#2B1847'),
        teal:      pgFeltFrom('#2A9A98', '#0D4644'),
        charcoal:  pgFeltFrom('#50565F', '#1B1E23'),
    };
    // A cloth from two colours, the centre and the edge of its radial gradient: the cushions
    // sit between the middle and the edge, the jaws and noses darker still (as the presets).
    function pgFeltFrom(centre, edge) {
        const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
        const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
        const a = rgb(centre), b = rgb(edge), mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t), mid = mix(a, b, 0.5);
        return { felt: [hex(a), hex(mid), hex(b)], cushion: hex(mix(mid, b, 0.4)), jaw: hex(b.map(v => v * 0.94)), nose: hex(b.map(v => v * 0.85)) };
    }

    // You, as the leaderboard knows you: at the table, and to the others online.
    const poolMe = () => (typeof lbDisplayName === 'string' && lbDisplayName.trim() ? lbDisplayName.trim().slice(0, 16) : '');

    // Every cue: its id, its name and the achievement that earns it. The rest of them is PQ_SET (pool-verify.js holds the two together).
    const POOL_CUES = [
        ['standard', 'Standard'], ['tulipwood', 'Tulipwood', 'teamPlayer'], ['birdseye', 'Birdseye', 'gamer'], ['ember', 'Ember', 'streak7'], ['rosewood6', 'Rosewood Six', 'level25'],
        ['carbonfin', 'Carbon Fin', 'poolShark'], ['malachite', 'Malachite', 'calledIt'], ['centuryash', 'Century Ash', 'snookerCentury'], ['crown', 'Black Crown', 'snookerMaximum'], ['collector', 'Collector']
    ].map(([id, name, ach]) => ({ id, name, ach }));
    // The cue just unlocked: the table says so until it is equipped or dismissed.
    const poolNews = { cue: null };
    // From unlockAchievement (an achievement's id), or a fifth mastery (the cue's own): the cue it earns, or null.
    function poolCueUnlocked(key) {
        const q = POOL_CUES.find(c => c.id === key || c.ach === key);
        if (!q) return null;
        poolNews.cue = q.id;
        return q;
    }
