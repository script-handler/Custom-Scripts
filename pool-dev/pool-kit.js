    // ═══════════════════════════════════════════════════════════════════
    // GAME KIT — the few small things pool and the shooting range both build on
    // ═══════════════════════════════════════════════════════════════════
    // Each game's file (ATCPool.js, ATCRange.js) begins with its own copy. Pure.

    // mulberry32, so a seed replays a frame. The physics never draws from it; racks and the CPU do.
    function ppRandom(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    const pcSub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
    const pcDot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const pcCross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const pcNorm = p => { const l = Math.hypot(p[0], p[1], p[2]) || 1; return [p[0] / l, p[1] / l, p[2] / l]; };
    const pcEase = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
    const pgUnit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

    function pgRgb(hex, k) {
        const n = parseInt(hex.slice(1), 16);
        const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.min(255, Math.round(v * k)));
        return 'rgb(' + c.join(', ') + ')';
    }
    function pgRgba(hex, a) {
        const n = parseInt(hex.slice(1), 16);
        return 'rgba(' + ((n >> 16) & 255) + ', ' + ((n >> 8) & 255) + ', ' + (n & 255) + ', ' + a + ')';
    }
