    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE GAME (panel, loop, input, HUD, menus, Max)
    // ═══════════════════════════════════════════════════════════════════
    // The widget calls RG_FACE (at the end), and nothing else.
    // A run draws every frame: the hall by range-gl.js, the numbers on a 2D canvas over it (a text change in the page
    // restyles all of it). Menus are elements; behind one, nothing is drawn unless something moves.
    // The menu's groups: the range's own six, and what other files bring (RG_MORE); everything there is to pick; the group one belongs to.
    const rgGroups = () => [['Range', RG_LIST], ...[...new Set(Object.values(RG_MORE).map(C => C.tag))].map(t => [t, Object.keys(RG_MORE).filter(k => RG_MORE[k].tag === t && !RG_MORE[k].soon)])].filter(g => g[1].length), rgAll = () => rgGroups().flatMap(g => g[1]), rgGroupOf = id => rgGroups().find(g => g[1].includes(id)) || rgGroups()[0];
    const RG_KEYS = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', ShiftRight: 'run', KeyR: 'reload', Space: 'jump', KeyC: 'duck', KeyG: 'roll', KeyF: 'melee', KeyQ: 'nade', KeyE: 'help', KeyI: 'look', Tab: 'look', KeyH: 'heal', KeyV: 'list', Digit1: 'g0', Digit2: 'g1', Digit3: 'g2', Digit4: 'g3', Digit5: 'g4', Numpad1: 'g0', Numpad2: 'g1', Numpad3: 'g2', Numpad4: 'g3', Numpad5: 'g4' };
    // Each gun (camera space, metres): held at the hip, sighted, where its muzzle is (forward, up), how much sights enlarge (a scope: to begin with; optic: a glass with a picture of its own), how far
    // and how long (s) a shot moves its slide; dot: it has the red dot (an open window: RG_REFLEX); big: its flash, burn: how long that lasts (0.05 s); brake: it blows out to both sides (rgBang).
    const RG_HOLD = { pistol: { hip: [0.1, 0.48, -0.094], aim: [0, 0.43, -0.0595], tip: [0.119, 0.0405], zoom: 1.22, slide: [0.027, 0.08], big: 1 }, eagle: { hip: [0.104, 0.49, -0.1], aim: [0, 0.44, -0.0726], tip: [0.151, 0.0465], zoom: 1.28, slide: [0.036, 0.13], big: 1.45 }, smg: { hip: [0.12, 0.30, -0.15], aim: [0, 0.155, -RG_SIGHT], tip: [0.3206, 0.008], zoom: 1.32, slide: [0, 0.08], big: 0.85, dot: RG_REFLEX },
        shotgun: { hip: [0.12, 0.3, -0.146], aim: [0, 0.28, -0.0737], tip: [0.56, 0.036], zoom: 1.18, slide: [0, 0.08], big: 1.7 }, rifle: { hip: [0.122, 0.34, -0.152], aim: [0, 0.12, -RG_ACOG.z], tip: [0.548, 0.018], zoom: 1.1, slide: [0, 0.08], big: 1.1, optic: RG_ACOG },
        bolt: { hip: [0.13, 0.37, -0.165], aim: [0, 0.31, -0.098], tip: [0.872, 0.036], zoom: 8, slide: [0.07, 1], big: 1.7 }, lynx: { hip: [0.145, 0.41, -0.185], aim: [0, 0.32, -0.112], tip: [0.698, 0.022], zoom: 6, slide: [0.15, 0.26], big: 1.05, burn: 0.1, brake: true },
        nade: { hip: [0.03, 0.4, -0.105], aim: [0.03, 0.4, -0.105], tip: [0.1, 0], zoom: 1, slide: [0, 0.08], big: 1, stiff: 0.35 } };
    // A hand with a grenade, moment by moment (s): where its wrist is, where its fingers point, where its back looks (all as your eyes have it), how open it is. In both hands;
    // the forefinger through the ring and the pin drawn; kept before you while it burns; put back; held back over the shoulder, or low by the hip, the other arm out to aim; thrown; the empty hands going down.
    const RG_NADE = {
        rest: [[0.082, 0.342, -0.119, -0.12, 0.86, 0.5, 0.93, -0.1, 0.36, 0], [-0.03, 0.383, -0.157, 0.42, 0.86, 0.28, -0.61, 0.498, -0.615, 0]],
        pull: [[[0.2, 0.084, 0.34, -0.108, -0.12, 0.86, 0.5, 0.93, -0.1, 0.36, 0], [0.29, 0.102, 0.342, -0.106, -0.12, 0.86, 0.5, 0.93, -0.1, 0.36, 0], [0.45, 0.17, 0.32, -0.08, -0.12, 0.62, 0.78, 0.93, -0.2, 0.3, 0]],
            [[0.16, -0.049, 0.319, -0.134, 0.1, 0.85, 0.5, -0.96, 0, 0.2, 0], [0.225, -0.053, 0.316, -0.134, 0.1, 0.85, 0.5, -0.96, 0, 0.2, 0], [0.29, -0.1, 0.29, -0.136, 0.14, 0.84, 0.5, -0.96, 0, 0.2, 0], [0.45, -0.15, 0.33, -0.15, 0.2, 0.82, 0.54, -0.9, -0.1, 0.4, 0.25]]],
        keep: [[0.13, 0.33, -0.09, -0.12, 0.7, 0.7, 0.93, -0.2, 0.3, 0], [-0.17, 0.35, -0.17, 0.25, 0.82, 0.5, -0.88, -0.1, 0.44, 0.35]],
        safe: [[[0.18, 0.086, 0.342, -0.108, -0.12, 0.86, 0.5, 0.93, -0.1, 0.36, 0], [0.4, 0.082, 0.342, -0.119, -0.12, 0.86, 0.5, 0.93, -0.1, 0.36, 0]], [[0.18, -0.049, 0.319, -0.134, 0.1, 0.85, 0.5, -0.96, 0, 0.2, 0], [0.24, -0.047, 0.322, -0.134, 0.1, 0.85, 0.5, -0.96, 0, 0.2, 0], [0.4, -0.03, 0.383, -0.157, 0.42, 0.86, 0.28, -0.61, 0.498, -0.615, 0]]],
        hold: [[0.262, 0.262, 0, -0.1, 0.12, 0.985, 0.93, -0.35, 0.13, 0], [-0.11, 0.44, -0.075, 0.22, 0.8, 0.56, -0.8, -0.3, 0.52, 1]],
        low: [[0.243, 0.279, -0.17, -0.1, 0.85, -0.5, 0.75, -0.15, -0.64, 0], [-0.11, 0.44, -0.075, 0.22, 0.8, 0.56, -0.8, -0.3, 0.52, 1]],
        over: [[[0.075, 0.285, 0.215, 0.015, -0.08, -0.15, 0.98, 0.93, -0.36, 0.05, 0], [0.18, 0.246, 0.35, 0.09, -0.13, 0.75, 0.62, 0.85, -0.12, 0.5, 0], [0.22, 0.232, 0.392, 0.0615, -0.15, 0.96, 0.22, 0.8, 0.05, 0.6, 0.5]], [[0.22, -0.15, 0.3, -0.24, 0.35, 0.75, 0.55, -0.85, 0.1, 0.4, 0.5]]],
        under: [[[0.075, 0.26, 0.2, -0.24, -0.05, 0.6, -0.8, 0.78, -0.3, -0.55, 0], [0.22, 0.215, 0.36, -0.23, -0.1, 0.9, 0.35, 0.7, 0.2, -0.68, 0.5]], [[0.22, -0.15, 0.3, -0.24, 0.35, 0.75, 0.55, -0.85, 0.1, 0.4, 0.5]]],
        after: [[[0.09, 0.1, 0.42, -0.1, -0.35, 0.85, -0.4, 0.75, 0.1, 0.65, 1], [0.2, 0.02, 0.3, -0.36, -0.4, 0.7, -0.6, 0.8, 0, 0.6, 0.8]], [[0.2, -0.17, 0.22, -0.4, 0.4, 0.75, 0.5, -0.8, 0.2, 0.2, 0.4]]],
        rise: [[[0.09, 0.19, 0.42, -0.1, -0.1, 0.75, 0.65, 0.75, 0.3, -0.5, 1], [0.2, 0.16, 0.28, -0.38, -0.1, 0.7, 0.6, 0.85, 0.1, -0.2, 0.8]], [[0.2, -0.17, 0.22, -0.4, 0.4, 0.75, 0.5, -0.8, 0.2, 0.2, 0.4]]]
    };
    // A gun nobody has said how to hold is held as the SMG is.
    const rgHold = r => RG_HOLD[r.arm] || RG_HOLD.smg;
    // How much of a load's pose (aside, ahead, up; three turns) is left out with the sights up.
    const RG_LEVEL = [1, 0.85, 1, 0.94, 0.96, 0.74];
    // Changing a magazine, in parts of its time: the left hand lets go; the catch, the old one out (drop: it falls; else the hand takes it), gone; the new one comes, is at
    // the well, home; a tug at it; the handle taken, back, let go (or only that: the slide), if it was empty; the hand on the gun again. pose: the gun meanwhile, as
    // [x, y, z] and its turns; way: the magazine's way out; knob: how far the hand goes from there to the handle, pull: how far that comes back; low: how deep its voice is.
    const RG_LOAD = {
        pistol: { t: { go: 0.05, out: 0.13, gone: 0.4, come: 0.3, well: 0.47, home: 0.55, tug: 0.6, snap: 0.79, grip: 0.93 }, drop: true, pose: [-0.045, 0.06, 0.1, 0.12, 0.62, -0.4], way: [0, -0.278, -0.961], far: 0.07, low: 0.1 },
        eagle: { t: { go: 0.05, out: 0.13, gone: 0.4, come: 0.32, well: 0.49, home: 0.57, tug: 0.62, snap: 0.8, grip: 0.93 }, drop: true, pose: [-0.045, 0.06, 0.1, 0.12, 0.62, -0.4], way: [0, -0.17, -0.985], far: 0.07, low: 0.35 },
        smg: { t: { go: 0.04, out: 0.12, gone: 0.34, come: 0.26, well: 0.42, home: 0.49, tug: 0.56, take: 0.68, back: 0.76, snap: 0.8, grip: 0.95 }, drop: true, pose: [-0.08, 0.05, 0.1, 0.2, 0.16, -0.62], way: [0, 0.217, -0.976], far: 0.11, knob: [-0.012, 0.0205, 0.135], pull: 0.055, low: 0.4 },
        rifle: { t: { go: 0.03, out: 0.17, gone: 0.32, come: 0.38, well: 0.5, home: 0.56, tug: 0.62, take: 0.73, back: 0.8, snap: 0.84, grip: 0.96 }, pose: [-0.08, 0.06, 0.105, 0.17, 0.16, -0.62], way: [0, 0.3, -0.95], far: 0.1, knob: [-0.012, 0.022, 0.15], pull: 0.06, low: 0.6 },
        lynx: { t: { go: 0.03, out: 0.16, gone: 0.33, come: 0.42, well: 0.56, home: 0.62, tug: 0.68, take: 0.79, back: 0.87, snap: 0.9, grip: 0.97 }, pose: [-0.08, 0.2, 0.11, 0.1, 0.12, -0.6], way: [0, 0.1, -0.99], far: 0.16, knob: [-0.028, 0.21, 0.138], pull: 0.12, low: 1 }
    };
    // A slash of the knife, by seconds. The left arm (where its elbow is, how it is turned): up on the left, across, gone. The gun: aside in one
    // hand, down to be gripped again, up. Then your shoulders: a turn, a tip.
    const RG_SLASH = [[0, -0.27, -0.04, -0.5, 0.2, 0.2, 0], [0.095, -0.2, 0.1, -0.11, 0.52, 0.3, 0.3], [0.24, 0, 0.17, -0.225, -0.24, -0.86, -0.45], [0.36, 0.015, 0.14, -0.26, -0.3, -0.95, -0.5], [0.5, -0.1, -0.04, -0.6, -0.5, -0.4, 0]];
    const RG_ASIDE = [[0, 0, 0, 0, 0, 0, 0, 0, 0], [0.09, 0.07, -0.06, -0.06, -0.1, -0.3, -0.45, -0.035, 0.02], [0.24, 0.085, -0.06, -0.08, -0.12, -0.34, -0.52, 0.045, -0.035], [0.34, 0.085, -0.06, -0.09, -0.14, -0.34, -0.52, 0.03, -0.02], [0.48, 0.02, -0.05, -0.27, -0.55, -0.05, -0.1, 0, 0], [0.7, -0.012, -0.01, 0.012, 0.07, 0.05, 0.12, 0, 0], [0.8, 0, 0, 0, 0, 0, 0, 0, 0]];
    // Along such a list, eased from one row to the next.
    const rgPath = (rows, t) => { let i = 1; while (i < rows.length - 1 && t > rows[i][0]) i++; const a = rows[i - 1], b = rows[i], q = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))), e = q * q * (3 - 2 * q); return a.slice(1).map((v, j) => v + (b[j + 1] - v) * e); };
    // A roll turns the view right over, unless you, or a system that asks for less motion, would rather it only dipped.
    const rgSpin = () => (rgS.set.spin === undefined ? !rgS.calm : rgS.set.spin);
    const RG_XH = { cross: 'Cross', dot: 'Dot', crossdot: 'Cross + dot', circle: 'Circle' }, RG_INKS = ['#FFFFFF', '#4CF0B0', '#FFE15A', '#4FACFE', '#FF4FD8', '#FF5D73'];
    const RG_DOTS = { dot: 'Dot', ring: 'Circle and dot', cross: 'Cross', chevron: 'Chevron', corners: 'Corners and dot' }, RG_DOTINKS = ['#FF3B4E', '#FFB02E', '#5CFF7A', '#4FE3FF', '#FF5CE1', '#FFFFFF'];
    const RG_ICON = {
        set: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0', max: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', min: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5', close: 'M6 6l12 12M18 6L6 18'
    };
    const rgIcon = k => '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + RG_ICON[k] + '"></path></svg>';
    const rgHallOf = id => (rgCard(id).place ? rgCard(id).place() : rgCard(id).hall) || (rgCard(id).map ? id : 'line');
    const rgTag = id => { const C = rgCard(id); if (C.places) return C.with[0].toUpperCase() + C.with.slice(1) + ' · ' + RK_PLACES[C.place(id)].name; return (C.secs ? C.secs + ' seconds' : id === 'draw' ? C.rounds + ' draws' : C.tag) + ' · ' + (C.with || (C.arms ? 'Two rifles' : RG_GUNS[C.gun].name)); };
    const rgNum = (id, v) => (rgPts(id) ? Math.round(v).toLocaleString('en-US') : id === 'draw' ? String(Math.round(v)) : (v / 1000).toFixed(2)), rgUnit = id => (RG_MORE[id] && RG_MORE[id].unit) || (rgPts(id) ? 'pts' : id === 'draw' ? 'ms' : 's');
    // Where a best of it is kept: an event with several places has one for each. at: which place, if not the one chosen now.
    const rgBoard = (id, at) => { const C = rgCard(id), k = C.places && (at || C.place(id)); return k && k !== C.places[0] ? id + k[0].toUpperCase() + k.slice(1) : id; }, rgBest = (id, at) => rgS.bests[rgBoard(id, at)] || 0;
    // A run to start, its rifle the one you held last. C.now: its own countdown comes instead of the three, two, one.
    const rgFresh = () => { const S = rgS, C = rgCard(S.pick), r = rgNew(rgMode(S.pick), S.pick, undefined, C.place && C.place()); rgTake(r, r.C.arms && r.C.arms.includes(S.set.arm) ? S.set.arm : ''); r.cool = r.ev.length = 0; if (C.now) { r.phase = 'run'; C.begin(r); } return r; };
    // A scope's glass on the screen: its middle, thrown about by the kick, and its radius. q: how far it is there.
    const rgGlass = (r, q) => { const R = 0.47 * Math.min(rgS.W, rgS.H) * (1.35 - 0.35 * q), lim = v => Math.max(-0.16, Math.min(0.16, v)) * R; return [rgS.W / 2 + lim(-1.5 * rgS.buck[3]), rgS.H / 2 + lim(0.9 * rgS.buck[1]), R]; };
    // The sniper rifles' scopes go from 4× to 8× by the wheel: each as you left it (S.set.power), S.zooms on its way there.
    const RG_POWER = [4, 8], rgPower = r => rgS.zooms[r.arm] || rgS.set.power[r.arm] || rgHold(r).zoom;
    function rgWheel(dy) {
        const S = rgS, r = S.run; if (!r.gun.sway || !S.ads) { S.taps.swap = true; return; }
        S.wheel = (S.wheel || 0) * dy < 0 ? dy : (S.wheel || 0) + dy; if (Math.abs(S.wheel) < 50) return; const was = S.set.power[r.arm] || rgHold(r).zoom, now = Math.max(RG_POWER[0], Math.min(RG_POWER[1], was - Math.sign(S.wheel))); S.wheel = 0; S.dial = 1.6; if (now === was) return; S.zooms[r.arm] = S.zooms[r.arm] || was; S.set.power[r.arm] = now; sndPlay('pick', 0.35); rgSave();
    }
    // How much larger things are where you aim, for the mouse: the rifle's glass enlarges, the picture round it does not.
    const rgClose = r => { const H = rgHold(r), a = Math.max(0, Math.min(1, (r.ads - 0.55) / 0.4)); return H.optic ? 1 + (H.optic.power - 1) * a * a * (3 - 2 * a) : rgZoom(r, r.ads); };
    // How much the sights enlarge just now. A scope: a little as the gun comes up, then all at once; more in a small panel, where all is small.
    const rgZoom = (r, a) => { const H = rgHold(r); if (!r.gun.sway) return 1 + (H.zoom - 1) * a; const q = rgLens(r), big = rgPower(r) * Math.max(1, Math.min(1.6, 800 / Math.sqrt(rgS.W * rgS.H || 1))) / 1.15; return Math.pow(1.15, a) * Math.pow(big, q * q * (3 - 2 * q)); };
    // What a shot does to the gun in your hands: harder than to your view, on a spring that swings over a little. [back (m), up, over, aside (radians)]: how fast each starts; a gun that fires on its own shakes about where that leaves it.
    const RG_BUCK = { pistol: [1.0, 3.0, 0.7, 0.4], eagle: [1.7, 6.2, 1.5, 0.8], smg: [0.62, 0.9, 0.5, 0.35], rifle: [0.85, 1.15, 0.6, 0.4], saw: [0.7, 0.85, 0.55, 0.35], shotgun: [2.1, 3.4, 1.0, 0.5], bolt: [1.9, 2.6, 0.8, 0.5], lynx: [3.1, 3.2, 1.2, 0.8] };
    function rgBuck(dt) { const S = rgS, B = S.buck, V = S.buckV; for (let n = Math.ceil(dt / 0.004), h = dt / Math.max(1, n); n > 0; n--) for (let i = 0; i < 4; i++) { V[i] += (-330 * B[i] - 23 * V[i]) * h; B[i] += V[i] * h; } }
    const rgPunch = r => { const S = rgS, P = RG_BUCK[r.arm] || RG_BUCK.smg, k = r.gun.kick / (RG_GUNS[r.arm] || r.gun).kick, s = Math.random() < 0.5 ? -1 : 1; P.forEach((v, i) => { S.buckV[i] += v * k * (i > 1 ? s * (0.5 + 0.5 * Math.random()) : 0.9 + 0.2 * Math.random()); }); };
    const rgDisc = (m, big) => '<i class="rg-m' + (big ? ' is-big' : '') + '" data-m="' + m + '" title="' + RG_RANK[m] + '"></i>';

    const rgS = { root: null, el: null, view: null, gl: null, cv: null, ctx: null, ui: null, G: null, on: false, raf: 0, last: 0, W: 0, H: 0, dpr: 1, max: false, locked: false, raw: false, hover: false,
        state: 'menu', paused: false, sheet: false, pick: 'alley', run: null, res: null, set: null, bests: null, tok: null, keys: {}, taps: {}, ads: false, fire: false, trig: null,
        fly: 0, lit: 0, bag: null, raise: 0, dash: 0, kick: 0, buck: [0, 0, 0, 0], buckV: [0, 0, 0, 0], slide: 0, flash: 0, turn: 0, hang: 0, jolt: 0, hurt: 0, spent: 0, fall: null, sway: [0, 0], swing: [0, 0], fx: [], holes: [], pops: [], mark: null, foot: 1, zooms: {}, wheel: 0, dial: 0, lens: null, say: null, parts: null, pose: [0, 0, 0, 0, 0, 0], toss: null, heave: 0, away: null, held: '', draw: 0.4, tip: 0, rack: 0, cue: null, gun: null, split: null, due: 0, drew: '', boards: [], puffs: [] };
    const rgLive = () => rgS.on && rgS.state === 'run' && !rgS.paused;
    // In a squad: the match goes on elsewhere, whatever this tab does; no pause, and range-net.js takes the steps.
    const rgOnline = () => rgS.state === 'run' && !!rgS.run && !!rgS.run.C.lobby;

    // ── Kept in this browser: how you like to aim, and your bests (the account's; the host syncs them) ──
    function rgLoad() {
        const S = rgS, old = lsJSON('aimLab', null) || {}, set = old.set || {}, x = old.xh || {};
        S.set = Object.assign({ sens: +set.sens || 1, fov: 95, invY: !!set.invY, hold: true, xh: RG_XH[x.xs] ? x.xs : 'cross', ink: x.color || RG_INKS[0], size: 1, dot: 'dot', dotInk: RG_DOTINKS[0] }, lsJSON('rangeSettings', null));
        // Odd values left in the browser never reach the mouse or the sheet.
        [['sens', 0.1, 5, 1], ['fov', 75, 115, 95], ['size', 0.6, 2, 1]].forEach(([k, a, b, d]) => { S.set[k] = Math.max(a, Math.min(b, +S.set[k] || d)); });
        if (!/^#[0-9a-f]{6}$/i.test(S.set.ink)) S.set.ink = RG_INKS[0]; if (!RG_XH[S.set.xh]) S.set.xh = 'cross'; if (!RG_DOTS[S.set.dot]) S.set.dot = 'dot'; if (!RG_HIPS.includes(S.set.hip)) S.set.hip = 'pistol'; if (!/^#[0-9a-f]{6}$/i.test(S.set.dotInk)) S.set.dotInk = RG_DOTINKS[0];
        if (S.set.gfx !== 'low' && S.set.gfx !== 'high') S.set.gfx = S.set.fast === true ? 'low' : ''; delete S.set.fast;
        const power = S.set.power && typeof S.set.power === 'object' ? S.set.power : {}; S.set.power = {}; ['bolt', 'lynx'].forEach(g => { const v = Math.round(+power[g]); if (v >= RG_POWER[0] && v <= RG_POWER[1]) S.set.power[g] = v; }); S.zooms = {};
        rgBests();
        if (rgAll().includes(S.set.pick)) S.pick = S.set.pick;
    }
    const rgBests = () => { rgS.bests = rgMine(); };
    const rgSave = () => localStorage.setItem('rangeSettings', JSON.stringify(rgS.set));

    // ── The panel ─────────────────────────────────────────────────────
    function initRange() {
        const S = rgS, root = document.getElementById('aim-root');
        if (!root) return;
        rgLoad();
        if (!S.el || !root.contains(S.el)) {
            S.el = document.createElement('div'); S.el.className = 'rg-hud';
            S.el.innerHTML = '<div class="rg-view"><canvas class="rg-gl"></canvas><canvas class="rg-cv"></canvas><div class="rg-ui"></div></div>';
            root.innerHTML = ''; root.appendChild(S.el); S.root = root;
            S.view = S.el.firstChild; [S.gl, S.cv, S.ui] = S.view.children; S.ctx = S.cv.getContext('2d');
            S.G = null; rgGpu(); S.at = '';
            S.el.addEventListener('click', rgClick); S.el.addEventListener('input', rgInput); S.ui.addEventListener('pointerdown', ivDown); S.ui.addEventListener('click', ivClick);
            // In a run the page stays where it is: no menu, no scrolling, no going back on a side button. A driver reset is drawn over.
            ['contextmenu', 'wheel', 'mousedown', 'mouseup'].forEach(t => S.view.addEventListener(t, e => { if (S.bag) return; if (t === 'wheel' && rgLive() && Math.abs(e.deltaY) > 3) rgWheel(e.deltaY); if (t === 'contextmenu' ? S.state !== 'menu' : rgLive() && !e.target.closest('button')) e.preventDefault(); }, { passive: false }));
            ['pointerenter', 'pointerleave'].forEach((t, i) => S.view.addEventListener(t, () => { S.hover = !i; }));
        }
        if (S.on) return;
        S.on = true; S.calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
        rgListen('addEventListener');
        if (window.ResizeObserver) { S.ro = new ResizeObserver(rgSize); S.ro.observe(S.view); }
        rgOnThemeChange(); rgSize(); rgMenu();
    }
    function rgListen(f) {
        RG_ON.forEach(([on, type, fn, cap]) => (on === 'view' ? rgS.view : on === 'doc' ? document : window)[f](type, fn, cap));
    }
    // mousedown and up, not the pointer's: those tell only the first button down and the last one up.
    const RG_ON = [['view', 'mousedown', rgDown], ['win', 'mouseup', rgUp], ['win', 'resize', rgSize], ['win', 'pointermove', rgMouse], ['win', 'keydown', rgKey, true], ['win', 'keyup', rgKeyUp, true], ['win', 'blur', rgAway], ['doc', 'visibilitychange', rgAway], ['doc', 'pointerlockchange', rgLockChange], ['doc', 'pointerlockerror', rgLockError]];
    // Leaving the panel: a run is dropped, Max and the lock close, the GPU's buffers go back.
    function rgDetach() {
        const S = rgS;
        if (S.max) rgToggleMax();
        if (!S.on) return;
        S.on = S.locked = S.hover = false; cancelAnimationFrame(S.raf); S.raf = 0; clearTimeout(S.relock);
        rgLock(false); rgListen('removeEventListener'); if (S.ro) { S.ro.disconnect(); S.ro = null; }
        sndScene(''); S.state = 'menu'; S.run = null; S.sheet = false; S.gl.width = S.gl.height = 1;
    }
    function rgSize() {
        const S = rgS, W = S.view.clientWidth, H = S.view.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
        if ((!W || !H) && rgLive()) rgPause();    // Game Mode went off under a run
        if (!W || !H || !S.on) return;
        if (W !== S.W || H !== S.H || dpr !== S.dpr || S.cv.width < 2) { Object.assign(S, { W, H, dpr }); S.cv.width = Math.round(W * dpr); S.cv.height = Math.round(H * dpr); }
        rgWake();
    }
    // Graphics, low or high (⚙️ here): as asked for; while nobody has asked, by the chip's name. Low: guns of fewer faces with the same outline, half the texture, edges not smoothed, no mirrors, shafts of light or people's own shadows (G.low; HI in the shaders).
    const rgLow = () => { const S = rgS; if (S.set.gfx) return S.set.gfx === 'low'; if (S.weak === undefined) { const gl = document.createElement('canvas').getContext('webgl2'), q = gl && gl.getExtension('WEBGL_debug_renderer_info'), x = gl && gl.getExtension('WEBGL_lose_context'); S.weak = !gl || RB_OFFICE.test(q ? gl.getParameter(q.UNMASKED_RENDERER_WEBGL) : ''); if (x) x.loseContext(); } return S.weak; };
    // The picture's canvas, and with it everything on the chip: made anew when the graphics change, for a canvas smooths its edges, or does not, for good.
    function rgGpu() {
        const S = rgS, low = rgLow(); if (S.G) { if (S.G.low === low) return; const old = S.gl, x = S.G.gl.getExtension('WEBGL_lose_context'); S.gl = old.cloneNode(false); old.replaceWith(S.gl); if (x) x.loseContext(); }
        S.gl.getContext('webgl2', { alpha: true, antialias: !low, depth: true, stencil: false, failIfMajorPerformanceCaveat: true }); S.G = pglOpen(S.gl, G => { G.low = low; rglInit(G); }); S.mapOf = ''; S.lit = S.steps = 0; S.gl.addEventListener('webglcontextrestored', rgWake);
    }
    // Is everything there that this run will show? It waits for the last of it before it begins, so that nothing is built once it is under way (online it does not wait for you).
    const rgMade = () => { const S = rgS, r = S.run, G = S.G, C = r.C; if (!G || G.bad) return true; if (C.ready && !C.ready(G)) return false; return r.made === G || (!!S.list && !G.todo.length && S.list.every(k => G.mesh[k] || G.arms[k] === 'bad') && rgHeard() && !!(r.made = G)); };
    // The same of what it will sound like, 8 ms of it a call: a blast made only when it is first heard holds the picture up for as long as that takes. True: it is all there, or nobody would hear it.
    function rgHeard() {
        const t = performance.now(), C = rgS.run.C; if (!sndDesk()) return true;
        for (const [n, k] of rgSounds(C)) { if (!SND_MAKE[n]) continue; const h = sndStep(k), a = sndS.kept[n + h] || (sndS.kept[n + h] = []); while (a.length < sndMany(n)) { if (performance.now() - t > 8) return false; a.push(sndBuffer(SND_MAKE[n](h, 1))); } } return true;
    }
    // What the canvas prints with: the theme's face and accent, read when the theme changes.
    function rgOnThemeChange() {
        const S = rgS; if (!S.el) return;
        const w = document.getElementById('total-time-summary'), p = S.max && S.el.parentNode, cyber = !!(w && w.classList.contains('retro-theme'));
        if (p) { p.classList.toggle('retro-theme', cyber); try { (cyber ? [applyCyberTokens, applyCyberShape] : [clearCyberTokens, clearCyberShape]).forEach(f => f(p)); } catch (_) {} }
        S.tok = { font: getComputedStyle(S.el).getPropertyValue('--rg-font').trim() || 'sans-serif', lite: getComputedStyle(S.ui).color, hot: '#FF7D8E', gold: '#FFCE57', good: '#6EF0B4' }; rgWake();
    }

    // ── Max: the panel's own box, as large as the window allows ───────
    function rgToggleMax() {
        const S = rgS; if (!S.el) return;
        S.max = toggleGameMaxModal({ canvasId: 'aim-root', title: 'Shooting Range', panelClass: 'rg-max-panel', onToggle: rgToggleMax,
            build: p => { S.max = true; p.appendChild(S.el); rgOnThemeChange(); }, unbuild: () => { S.max = S.hover = false; S.root.appendChild(S.el); rgOnThemeChange(); } });
        rgSize(); rgUi();
    }

    // ── The run's flow ────────────────────────────────────────────────
    function rgMenu() {
        const S = rgS; rgBests();
        Object.assign(S, { state: 'menu', paused: false, res: null, run: rgFresh(), fly: 0, raise: 0, fx: [], holes: [], pops: [], say: null });
        // The first boards stand up for the picture.
        S.run.w.targets.forEach(t => { if (t.zone < 2 && !t.no) t.up = 1; });
        if (rgCard(S.pick).lobby) ryEnter();
        rgSwitch(); rgLock(false); sndScene(''); rgUi(); rgSyncScoreBtn(); rgWake(); rgAhead(); if (RG_MORE[S.pick]) ivAhead();
    }
    const RG_SOUNDS = [['brass', 1], ['step', 1], ['step', 0.5], ['wall', 1], ['sheet', 1], ['drum', 1], ['pick', 1], ['cloth', 1], ['land', 0.8], ['jump', 1], ['slash', 1], ['swing', 1], ['clink', 1]];
    const rgSounds = C => (C.arms || [C.gun]).map(g => [g, 1]).concat(C.ready ? RG_SPECIAL.concat(C.guns || []).filter(g => g !== 'nade').map(g => [g, 1]).concat(RH_SOUNDS) : [], RG_SOUNDS);
    // What a run will sound like, made while you are in the menu: the room's echo, what goes on in it, then the sounds, each in a moment when the page has nothing else to do.
    function rgAhead() {
        const S = rgS, room = rgRoom(), C = rgCard(S.pick), was = room + S.pick; if (S.ahead === was || typeof navigator !== 'object' || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return; S.ahead = was; sndS.soon = room;
        sndAhead([() => { if (sndS.room !== SND_ROOMS[room]) sndRoom(room); }, () => { const L = sndS.loops; if (userPreferences.gameAmbience !== 'off' && SND_LOOPS[room] && !L[room]) (L[room] = SND_LOOPS[room]()).catch(() => { delete L[room]; }); }].concat(rgSounds(C)));
    }
    function rgSwitch() { const S = rgS, id = rgHallOf(S.pick); if (S.at !== id) { S.at = id; S.lit = 0; } }
    function rgPlay(id) {
        const S = rgS;
        if (!S.G) return;
        if (id) S.pick = id;
        S.set.pick = S.pick; S.brisk = false; rgSave(); const lobby = !!rgCard(S.pick).lobby, run = lobby ? rnRun() : rgFresh(); if (!run) { rgMenu(); return; }
        Object.assign(S, { state: 'run', board: rgBoard(S.pick), paused: false, res: null, sheet: false, run, fly: S.state === 'menu' ? 0 : 1, raise: 0, dash: 0, kick: 0, flash: 0, sway: [0, 0], swing: [0, 0], fx: [], holes: [], pops: [], mark: null, say: null, got: null, fizz: 0, split: null, slide: 0, toss: null, heave: 0, away: null, held: '', tip: 0, rack: 0, cue: null, hang: 0, jolt: 0, hurt: 0, fall: null, fire: false, trig: null, ads: false, keys: {}, taps: {} });
        if (typeof toggleGameLeaderboard === 'function') toggleGameLeaderboard('aim', false);
        rgSize(); rgSwitch(); sndScene(rgRoom()); rgLock(true); rgUi(); rgSyncScoreBtn(); rgWake();
    }
    const rgRoom = () => { const C = rgCard(rgS.pick); return C.place ? RK_PLACES[C.place()].room : C.room || 'range'; };
    function rgPause() { const S = rgS; if (!rgLive()) return; ivShut(false); Object.assign(S, { paused: true, ask: '', keys: {}, taps: {}, fire: false, ads: false, trig: null }); if (!rgOnline()) { const T = S.run.toss; if (T && (T.k === 'pull' || T.k === 'hold')) { if (T.live) T.kept = true; else S.run.toss = null; } sndScene(''); } rgLock(false); rgUi(); rgWake(); }
    function rgResume() { const S = rgS; if (S.state !== 'run' || !S.paused) return; S.paused = false; S.sheet = false; S.ask = ''; if (S.run.mode === 'draw' && S.run.phase === 'run' && S.run.draw !== 'hit') { S.run.round--; rgRound(S.run); } sndScene(rgRoom()); rgLock(true); rgUi(); rgWake(); }
    function rgFinish() {
        // The cloud or another tab may have brought better ones since.
        rgBests();
        const S = rgS, r = S.run, id = S.pick, own = S.board || rgBoard(id), q = rgResult(r), old = S.bests[own] || 0, best = !q.fail && (r.hits > 0 || q.any) && rgBeats(id, q.value, old), B = S.bests, clean = r.mode === 'course' && !q.left && !r.nos;
        if (best) { B[own] = q.value; if (r.mode === 'course') (B.splits = B.splits || {})[id] = r.splits; }
        if (q.medal === 3) B.golds = (B.golds || 0) + 1;
        if (clean && id === 'depot') B.clean = 1; if (r.far) B.far = 1; if (r.gun.sway) r.ads = 0;    // off the scope, or the result stands on what it showed
        const more = r.C.award ? r.C.award(r, B) : null;
        localStorage.setItem('rangeBests', JSON.stringify(B));
        const was = typeof userXP === 'object' && userXP ? userXP.totalXP || 0 : 0;
        if (!q.fail) awardGameXP('aim', Object.assign({ mode: id, name: r.C.name, medal: q.medal, value: q.value, text: rgNum(id, q.value) + ' ' + rgUnit(id), accuracy: q.acc, hits: r.hits, clean, far: !!r.far, isHighScore: best, medals: RG_LIST.map(k => rgMedal(k, B[k])) }, more));
        Object.assign(S, { state: 'done', ended: performance.now(), res: Object.assign(q, { id, old, best, xp: Math.max(0, (typeof userXP === 'object' && userXP ? userXP.totalXP || 0 : 0) - was) }), ads: false, fire: false });
        rgLock(false); if (q.medal) sndPlay('bell', q.medal / 3, '', { at: 420 }); rgUi(); rgSyncScoreBtn();
        setTimeout(() => { if (S.state === 'done') sndScene(''); }, 3500);
    }
    // The header's button and its board: the course picked, your last and your best.
    function rgSyncScoreBtn() {
        const S = rgS, id = S.pick, of = v => (!v ? null : RG_COURSES[id] ? +(v / 1000).toFixed(2) : v);
        if (S.bests && typeof updateGameScoreBtn === 'function') updateGameScoreBtn('aim', S.res && !S.res.fail ? of(S.res.value) : null, of(rgBest(id)), rgPts(id) ? '' : ' ' + rgUnit(id));
    }

    // ── The mouse ─────────────────────────────────────────────────────
    // Raw movement first, as pool does; else the browser's. Chrome refuses a new lock for a second or so after Esc let the last go.
    function rgLock(on) {
        const S = rgS, v = S.view; clearTimeout(S.relock);
        if (!on) { if (document.pointerLockElement === v) document.exitPointerLock(); return; }
        if (document.pointerLockElement === v || !v.requestPointerLock) return;
        const go = raw => { S.raw = raw; S.lockTry = raw; const p = v.requestPointerLock(raw ? { unadjustedMovement: true } : undefined); if (p && p.catch) p.catch(() => { if (raw) try { go(false); } catch (_) {} }); };
        try { go(true); } catch (_) { try { go(false); } catch (_) {} }
    }
    function rgLockChange() {
        const S = rgS, on = document.pointerLockElement === S.view, was = S.locked;
        if (was && !on) S.freed = performance.now();
        S.locked = on; S.lockTry = false; S.last = 0;
        // It may arrive after you paused, or a refused try may say "no lock" before the real one comes.
        // The inventory lets it go itself; that is told a moment later, perhaps when it is shut again.
        const own = !on && S.letGo; if (!on) S.letGo = false; if (on && (!rgLive() || S.bag)) rgLock(false); if (own && !S.bag && rgLive()) rgLock(true); else if (was && !on && rgLive() && !S.bag) rgPause(); else if (S.state === 'run') { rgUi(); rgWake(); }
    }
    function rgLockError() {
        const S = rgS;
        if (S.lockTry || !rgLive()) { S.lockTry = false; return; }
        const wait = 1400 - (performance.now() - (S.freed || 0));
        clearTimeout(S.relock);
        if (wait > 0) S.relock = setTimeout(() => { if (rgLive() && !S.locked) rgLock(true); }, wait); else rgUi();
    }
    function rgMouse(e) {
        const S = rgS;
        if (!S.locked) S.hover = S.view.contains(e.target);    // enter and leave miss a panel shown or moved under a still mouse
        if (!S.locked || !rgLive() || !S.run) return;
        const x = e.movementX || 0, y = e.movementY || 0;
        if (!S.raw && (Math.abs(x) > 500 || Math.abs(y) > 500)) return;    // Chrome's lock spike; raw input has none
        const r = S.run, k = 0.08 * S.set.sens * Math.PI / 180 / rgClose(r);
        r.yaw += x * k; r.pitch = Math.max(-1.3, Math.min(1.3, r.pitch + (S.set.invY ? y : -y) * k)); S.swing[0] += x * k; S.swing[1] += y * k;
    }
    function rgDown(e) {
        const S = rgS;
        if (!rgLive() || S.bag || (e.target.closest && e.target.closest('button'))) return;
        e.preventDefault();
        if (!S.locked) { rgLock(true); return; }
        if (e.button === 2) { S.ads = S.set.hold || S.run.gun.nade || !S.ads; return; }
        if (e.button !== 0) return;
        // Shot at the press, not at the next frame; one a moment early waits for the gun.
        const r = S.run, d = Math.max(0, Math.min(0.05, ((e.timeStamp || performance.now()) - S.last) / 1000)), n = r.shots;
        S.fire = S.taps.fire = true; const till = r.t + 0.15 + (r.load ? r.reload : 0); if (rgOnline()) { S.trig = { till, n }; return; }
        if (r.reload) { if (r.load) S.trig = { till, n }; else sndPlay('dry', 1); return; }
        r.t += d; rgFire(r); r.t -= d; S.trig = r.shots === n && (r.cool > 0 || r.act || !r.ammo) ? { till: r.t + 0.15, n } : null; rgEvents();
    }
    function rgUp(e) { if (e.button === 0) rgS.fire = false; else if (e.button === 2 && rgS.set && (rgS.set.hold || (rgS.run && rgS.run.gun.nade))) rgS.ads = false; }
    function rgAway() { if ((document.hidden || !document.hasFocus()) && rgLive()) rgPause(); }

    // ── The keys ──────────────────────────────────────────────────────
    function rgKey(e) {
        const S = rgS, t = e.target;
        if (!S.on || (t && (/^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && t.type !== 'range') || t.isContentEditable)) || !(S.max || S.hover || S.locked || S.view.contains(t)) || !S.W) return;
        const take = () => { e.preventDefault(); e.stopImmediatePropagation(); }, own = t && t.closest && t.closest('.rg-ico'), enter = !own && (e.code === 'Space' || (e.key === 'Enter' && !(t && t.tagName === 'BUTTON')));
        if (S.sheet) { if (e.key === 'Escape') { take(); rgSheet(false); } return; }
        if (rgLive()) {
            if (e.ctrlKey || e.metaKey || /^F\d+$/.test(e.key) || (e.altKey && e.code === 'Tab')) return;
            take(); if (S.bag && ivKey(e)) return; if (e.key === 'Escape') { rgPause(); return; }
            const k = RG_KEYS[e.code]; if (k === 'look') { if (!e.repeat && !ivOpen()) S.keys.list = true; return; } if (k === 'help' && !e.repeat && !S.bag) ivUse(); if (k) { S.keys[k] = true; if (!e.repeat) S.taps[k] = true; }
            return;
        }
        if (e.repeat && !/^Arrow/.test(e.key)) { if (enter) take(); return; }
        if (S.state === 'menu') {
            if (enter) { take(); if (rgCard(S.pick).lobby) ryGo(); else rgPlay(); }
            else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { take(); const L = rgGroupOf(S.pick)[1]; rgPick(L[(L.indexOf(S.pick) + (e.key === 'ArrowUp' ? L.length - 1 : 1)) % L.length]); }
            else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { take(); const G = rgGroups(); rgGroup((G.findIndex(g => g[0] === rgGroupOf(S.pick)[0]) + (e.key === 'ArrowLeft' ? G.length - 1 : 1)) % G.length); }
        } else if (S.state === 'run' && S.ask) { if (enter) { take(); rgResume(); } else if (e.code === 'KeyY') { take(); rgSure(); } else if (e.key === 'Escape') { take(); rgAsk(''); } }
        else if (S.state === 'run') { if (enter) { take(); rgResume(); } else if (e.code === 'KeyR' && !rgOnline()) { take(); rgAsk('play'); } else if (e.key === 'Escape') { take(); rgAsk('quit'); } }
        else if (enter) { take(); if (performance.now() - S.ended > 600) { if (rgCard(S.pick).lobby) rgMenu(); else rgPlay(); } } else if (e.code === 'KeyN' && !rgCard(S.pick).lobby) { take(); rgNext(); } else if (e.key === 'Escape') { take(); rgMenu(); }
    }
    // Where Tab opens nothing (you are out, or it is a hall) it shows the lists instead, as V does.
    function rgKeyUp(e) { const k = RG_KEYS[e.code]; if (k) rgS.keys[k === 'look' ? 'list' : k] = false; }
    const rgNextId = () => { const L = rgGroupOf(rgS.pick)[1]; return L[(L.indexOf(rgS.pick) + 1) % L.length]; };
    // Another group: the one you had there last, or its first.
    function rgGroup(i) { const S = rgS, g = rgGroups()[i], was = S.picked || (S.picked = {}); was[rgGroupOf(S.pick)[0]] = S.pick; rgPick(g[1].includes(was[g[0]]) ? was[g[0]] : g[1][0]); }
    function rgNext() { rgPlay(rgNextId()); }
    // Out of a run for good; a squad is told.
    function rgQuit() { if (rgOnline()) rnLeave(); rgMenu(); }
    function rgPick(id) { const S = rgS; if (S.pick === id) return; S.pick = id; S.set.pick = id; rgSave(); rgMenu(); }
    // The zombies and the matches are long: to leave one, or to start it over, asks first. what: 'quit', 'play', or '' for back to the pause.
    function rgAsk(what) { const S = rgS; if (what && !RG_MORE[S.pick]) { what === 'quit' ? rgQuit() : rgPlay(); return; } S.ask = what; rgUi(); }
    function rgSure() { const S = rgS, what = S.ask; S.ask = ''; if (what === 'quit') rgQuit(); else if (what && !rgOnline()) rgPlay(); }
    function rgSheet(on) { rgS.sheet = on; rgUi(); }
    function rgClick(e) {
        const b = e.target.closest('[data-act], [data-pick]'), S = rgS;
        if (!b || !S.el.contains(b) || (S.state === 'done' && performance.now() - S.ended < 600)) return;
        if (b.dataset.pick) { if (S.pick === b.dataset.pick && e.detail > 1 && !rgCard(S.pick).lobby) rgPlay(); else rgPick(b.dataset.pick); return; }
        if (b.dataset.act.startsWith('ry:')) { ryAct(b.dataset.act.slice(3)); return; } if (b.dataset.act.startsWith('rq:')) { rqAct(b.dataset.act.slice(3)); return; }
        const [act, arg] = b.dataset.act.split(':');
        ({ play: () => rgPlay(), next: rgNext, resume: rgResume, menu: rgMenu, quit: () => rgAsk('quit'), again: () => rgAsk('play'), sure: rgSure, max: rgToggleMax, set: () => rgSheet(true), shut: () => rgSheet(false),
            group: () => rgGroup(+arg), xh: () => { S.set.xh = arg; rgSave(); rgUi(); }, ink: () => { S.set.ink = arg; rgSave(); rgUi(); }, dot: () => { S.set.dot = arg; rgSave(); rgUi(); }, dotink: () => { S.set.dotInk = arg; rgSave(); rgUi(); }, hold: () => { S.set.hold = arg === '1'; rgSave(); rgUi(); }, spin: () => { S.set.spin = arg === '1'; rgSave(); rgUi(); }, gfx: () => { S.set.gfx = arg; rgSave(); rgGpu(); rgUi(); rgWake(); }, blood: () => { S.set.blood = arg === '1'; rgSave(); rgUi(); }, hip: () => { S.set.hip = arg; rgSave(); rgUi(); }, place: () => { if (S.set.place === arg) return; S.set.place = arg; rgSave(); rgMenu(); } })[act]();
        // By keyboard, the focus stays on what was pressed.
        if (S.sheet && !e.detail) { const f = S.ui.querySelector('[data-act="' + (act === 'set' ? 'shut' : b.dataset.act) + '"]'); if (f) f.focus(); }
    }
    function rgInput(e) {
        const S = rgS, el = e.target, k = el.dataset && el.dataset.set; if (!k) return;
        S.set[k] = el.type === 'checkbox' ? el.checked : +el.value; rgSave();
        const o = S.el.querySelector('[data-out="' + k + '"]'); if (o) o.textContent = rgSetText(k);
        if (k === 'size') rgXhShow(); if (k === 'fov') rgWake();
    }

    // ── What happened, told to the eye and the ear ────────────────────
    // Where a sound comes from: its side, how far, and how long it takes to arrive.
    function rgEar(p) { const r = rgS.run, x = p[0] - r.x, y = p[1] - r.y, d = Math.hypot(x, y); return { pan: 0.8 * (x * Math.cos(r.yaw) - y * Math.sin(r.yaw)) / Math.max(1, d), far: Math.min(1, d / 26), at: d / 0.343 }; }
    const rgPuff = o => { const S = rgS; S.fx.push(Object.assign({ v: [0, 0, 0], s: 0.1, grow: 0, a: 0, n: [0, 0, 0], k: 0, g: 0, t: 0, life: 0.4, turn: Math.random() * 0.99 }, o)); if (S.fx.length > (S.G && S.G.low ? 70 : 220)) S.fx.shift(); };
    // What a big brake does besides the flame: clouds swept out to both sides, one after the bullet, and the dust that jumps off the ground round it. p: its muzzle, d: where that points; sight: the shooter's eye is at the scope, so little hangs before it. An office PC and Performance mode get less of it (some).
    function rgBang(p, d, sight) {
        const S = rgS, l = Math.hypot(d[0], d[1]) || 1, side = [d[1] / l, -d[0] / l, 0], some = S.G && S.G.low ? 0 : S.G && S.G.body && S.G.body.ease ? 1 : 2, n = [2, 3, 4][some], z = Math.max(0, rgStand(S.run.w, p[0], p[1], p[2])), day = S.G && S.G.hall && S.G.hall.day ? 1 : 0.34, ink = [0.66, 0.645, 0.62].map(v => v * day), dirt = [0.56, 0.49, 0.39].map(v => v * day);
        [-1, 1].forEach(s => { for (let i = 0; i < n; i++) rgPuff({ p: rgOff(p, side, s * (0.12 + 0.2 * i), 0.04), v: side.map((v, j) => v * s * (0.7 + 2.4 * i / n) - d[j] * 0.45 + rgRnd(0.2) + (j === 2 ? 0.3 : 0)), s: 0.17 + 0.06 * i, grow: 0.62, c: ink, a: 0.74, life: [0.7, 0.8, 1.1][some] + 0.8 * Math.random() }); });
        for (let i = 0; i < (sight ? 1 : n); i++) rgPuff({ p: rgOff(p, d, 0.3 + 0.4 * i, 0.05), v: d.map((v, j) => v * (1.4 + 1.1 * i) + rgRnd(0.25) + (j === 2 ? 0.25 : 0)), s: 0.14 + 0.07 * i, grow: 0.6, c: ink, a: sight ? 0.22 : 0.5, life: sight ? 0.4 : 0.8 + 0.6 * Math.random() });
        if (p[2] - z < 2.3 && !(S.run.w.wet && S.run.w.at(Math.floor(p[0]), Math.floor(p[1])) === ' ')) for (let i = 0, m = [4, 6, 11][some]; i < m; i++) { const a = 6.2832 * (i + Math.random()) / m, u = [Math.cos(a), Math.sin(a), 0]; rgPuff({ p: [p[0] + u[0] * 0.35, p[1] + u[1] * 0.35, z + 0.08], v: [u[0] * (1.3 + 1.3 * Math.random()), u[1] * (1.3 + 1.3 * Math.random()), 0.3 + 0.5 * Math.random()], s: 0.20, grow: 0.68, c: dirt, a: 0.6, life: [0.7, 0.8, 1.2][some] + 0.7 * Math.random() }); }
    }
    const rgRnd = a => (Math.random() * 2 - 1) * a, rgOff = (p, n, k, j) => p.map((v, i) => v + n[i] * k + rgRnd(j || 0));
    // k: what was hit → its hole [colour, size] (or none), its dust, its chips, its sound.
    const RG_HIT = {
        wood: { hole: [[0.55, 0.42, 0.26], 0.03], dust: [0.5, 0.4, 0.27], chip: [0.68, 0.47, 0.26], snd: 'ply' }, floor: { hole: [[0.3, 0.28, 0.27], 0.034], dust: [0.45, 0.42, 0.4], chip: [0.4, 0.38, 0.36], snd: 'stone' },
        barrel: { spark: true, snd: 'drum' }, target: { chip: [0.72, 0.55, 0.34], snd: 'board' }, roof: { snd: 'stone' }, none: {}
    };
    function rgImpact(e, head) {
        if (e.kind === 'none') return; const S = rgS, h = RG_HIT[e.kind] || RG_HIT.wood, n = e.n, W = S.run.w;
        if (e.kind === 'floor' && W.wet && W.at(Math.floor(e.p[0]), Math.floor(e.p[1])) === ' ') { const p = [e.p[0], e.p[1], -0.4]; sndPlay(SND_MAKE.plop ? 'plop' : 'stone', Math.random(), '', rgEar(p)); for (let i = 0; i < 9; i++) rgPuff({ p, v: [rgRnd(0.7), rgRnd(0.7), 1.6 + 1.9 * Math.random()], s: 0.02 + 0.03 * Math.random(), grow: 0.05, c: [0.42, 0.47, 0.5], a: 0.7, k: 3, g: 9, life: 0.7 }); rgPuff({ p, v: [0, 0, 0.9], s: 0.1, grow: 0.7, c: [0.40, 0.45, 0.48], a: 0.4, life: 0.5 }); return; }
        if (h.snd) sndPlay(h.snd === 'sheet' && W.top(e.p[0] - 0.1 * n[0], e.p[1] - 0.1 * n[1]) > 2.1 ? 'wall' : h.snd, e.kind === 'target' ? (head ? 1 : 0.5) : Math.random(), '', rgEar(e.p));
        if (h.hole) { S.holes.push([...rgOff(e.p, n, S.run.C.proud || 0.012), h.hole[1], ...h.hole[0], 1, ...n, 2 + Math.random() * 0.99]); if (S.holes.length > 110) S.holes.shift(); }
        if (h.dust) rgPuff({ p: rgOff(e.p, n, 0.08), v: n.map(v => v * 0.5), s: 0.09, grow: 0.55, c: h.dust, a: 0.34, life: 0.55 });
        if (h.chip) for (let i = 0; i < 6; i++) rgPuff({ p: rgOff(e.p, n, 0.04), v: n.map((v, j) => v * (0.8 + Math.random()) + rgRnd(1.1) + (j === 2 ? 0.7 : 0)), s: 0.012 + 0.014 * Math.random(), c: h.chip, a: 1, k: 3, g: 8, life: 0.5 });
        if (h.spark) { for (let i = 0; i < 7; i++) rgPuff({ p: rgOff(e.p, n, 0.03), v: n.map(v => v * 2 * Math.random() + rgRnd(2.2)), s: 0.024, c: [1, 0.5, 0.14], g: 7, life: 0.16 + 0.2 * Math.random() }); rgPuff({ p: rgOff(e.p, n, 0.05), s: 0.16, c: [1, 0.7, 0.3], life: 0.07 }); }
    }
    const rgTally = (text, ink) => rgS.pops.push({ text, ink, t: 0 });
    function rgEvents() {
        const S = rgS, r = S.run, line = r.mode === 'line';
        r.ev.splice(0).forEach((e, i, all) => {
            if (r.C.event && r.C.event(e, S)) return;
            if (e.k === 'count') sndPlay('timer', 0.4);
            else if (e.k === 'arm') {
                if (r.gun.nade && !S.set.hold) S.ads = false;
                // Down with the old one first, unless your hands are empty; then up with the new.
                if (SND_KEEP[r.arm]) sndAhead([[r.arm, 1]]); S.draw = r.cool || 0.4; S.away = S.held && S.held !== r.arm && S.raise > 0.3 && !(S.toss && S.toss.k === 'next') ? { arm: S.held, t: 0, ads: S.sight || 0, toss: S.toss } : null; if (!r.gun.nade) S.set.arm = r.arm; rgSave(); S.raise = S.slide = 0; S.toss = null; if (rgLive()) { sndPlay(r.gun.nade ? 'cloth' : 'pick', 1); if (r.gun.nade) sndPlay('grasp', 1, '', { at: 230 }); if (r.gun.nade && !S.set.threw) S.say = { text: 'Hold to aim, let go to throw', sub: 'Right button: a short toss. R: let it cook, R again: pin back in', t: 0, life: 4 }; }
            }
            else if (e.k === 'lever') sndPlay('spoon', 1, '', { pan: 0.1 }); else if (e.k === 'safe') { sndPlay('cloth', 0.6); sndPlay('catch', 0.3, '', { at: 190 }); }
            else if (e.k === 'pin') sndPlay('pin', 1, '', { pan: -0.1 }); else if (e.k === 'toss') { if (!S.set.threw) { S.set.threw = true; rgSave(); } sndPlay(e.live ? 'swing' : 'toss', e.low ? 0.5 : 1, '', { pan: 0.15 }); } else if (e.k === 'clink') sndPlay('clink', Math.min(1, e.v / 9), '', rgEar(e.p));
            else if (e.k === 'inhale') sndPlay('breath', 1); else if (e.k === 'exhale') sndPlay('breath', e.out ? 0.6 : 0.3);
            else if (e.k === 'go') { sndPlay('timer', 1); S.say = { text: r.mode === 'draw' ? 'Wait for the target' : 'Go', t: 0, life: r.mode === 'draw' ? 1.4 : 0.6 }; }
            else if (e.k === 'call') { if (e.z && r.mode === 'course') { const t = Math.round(rgNow(r) * 1000), was = ((S.bests.splits || {})[S.pick] || {})[e.z]; r.splits[e.z] = t; S.split = was ? { d: (t - was) / 1000, t: 0 } : null; } }
            else if (e.k === 'pop') sndPlay('popup', 1, '', rgEar([e.t.x, e.t.y]));
            else if (e.k === 'shot') {
                const f = r.yaw, side = [Math.cos(f), -Math.sin(f), 0], fwd = [Math.sin(f), Math.cos(f), 0], eye = [r.x, r.y, rgEye(r)];
                sndPlay(r.arm, 1, '', { pan: 0.06 * (1 - r.ads) }); if (r.gun.sway) { sndPlay('brass', 0.3, '', { pan: 0.5, at: (r.gun.bolt ? 1050 : 520) + 90 * Math.random() }); } else if (!r.gun.pump && (RG_HIPS.includes(r.arm) || r.ammo % 3 === 0)) sndPlay('brass', r.arm === 'eagle' ? 0.45 : 1, '', { pan: 0.55, at: 360 + 140 * Math.random() });
                S.flash = S.kick = 1; rgPunch(r); if (!r.gun.bolt) S.slide = 1; S.turn = Math.random();
                if (rgHold(r).brake) { const u = Math.cos(r.pitch), d = [fwd[0] * u, fwd[1] * u, Math.sin(r.pitch)]; rgBang(eye.map((v, j) => v + d[j] * 1.1 + side[j] * 0.145 * (1 - r.ads) - (j === 2 ? 0.05 + 0.11 * (1 - r.ads) : 0)), d, r.ads > 0.6); S.jolt = Math.max(S.jolt || 0, 1.5); sndHush(0.2, 0.5); }
                // A rifle's bullet leaves a trail in the lamplight.
                if (r.gun.sway) { const d = e.p.map((v, j) => (v - eye[j]) / e.d); for (let s = 3; s < e.d; s *= 1.28) rgPuff({ p: eye.map((v, j) => v + d[j] * s - (j === 2 ? 0.05 : 0)), v: [rgRnd(0.05), 0, 0.05], s: 0.012 + 0.0012 * s, grow: 0.05 + 0.002 * s, c: [0.55, 0.54, 0.56], a: 0.13, life: 0.75 }); }
                if (!r.gun.sway && !r.gun.pump) rgPuff({ p: eye.map((v, j) => v + fwd[j] * 0.42 + side[j] * 0.13 * (1 - r.ads) + (j === 2 ? -0.07 : 0)), v: side.map((v, j) => v * (1.1 + 0.5 * Math.random()) + rgRnd(0.2) + (j === 2 ? 1.3 : 0)), s: 0.0048, c: [0.95, 0.58, 0.16], a: 1, k: 3, g: 9.8, life: 0.7 });
                rgImpact(e, all.some(q => q.k === 'hit' && q.head));
            }
            else if (e.k === 'pellet') rgImpact(e, false);
            else if (e.k === 'hit') { S.mark = { t: 0, head: e.head }; if (e.pts) rgTally('+' + e.pts + (r.C.arms ? '   ' + Math.round(e.d) + ' m' : ''), e.head ? 'gold' : 'white'); else if (e.head && r.mode === 'course') rgTally('−' + RG_HEAD + ' s', 'gold');
                if (r.mode === 'course' && r.w.targets.every(t => t.no || t.st === 'hit')) { S.say = { text: 'All down', sub: 'On to the finish', t: 0, life: 1.4 }; sndPlay('bell', 1 / 3, '', { at: 160 }); } }
            else if (e.k === 'no') { S.mark = { t: 0, bad: true }; sndPlay('nope', 1); rgTally(line ? '−50' : '+' + RG_NO + ' s', 'hot'); }
            else if (e.k === 'step') { S.foot = -S.foot; sndPlay('step', e.run ? 1 : e.low ? 0.12 : 0.4, '', { pan: 0.14 * S.foot }); }
            else if (e.k === 'loaded') { if (e.pump) S.rack = 1; } else if (e.k === 'dry') sndPlay('dry', 1);
            else if (e.k === 'jump' || e.k === 'roll' || e.k === 'swing' || e.k === 'duck') sndPlay(e.k, 1);
            else if (e.k === 'vault') sndPlay('vault', e.on === 'barrel' ? 1 : 0.5);
            else if (e.k === 'climb') { sndPlay('climb', e.on === 'metal' || e.on === 'barrel' ? 1 : 0.05); if (e.h > 1.2) sndPlay('cloth', 1, '', { at: 380 }); }
            else if (e.k === 'mend') { S.ads = false; sndPlay('mend', 1); } else if (e.k === 'unmend') sndPlay('refuse', 0.6); else if (e.k === 'mended') sndPlay('gear', 0.5);
            else if (e.k === 'land') { S.fall = { v: e.v, t: 0 }; sndPlay('land', e.v / RG_LEAP); }
            else if (e.k === 'blow') {
                // The knife bites: splinters the way it went, sparks off steel, and the cut stays.
                const steel = e.on === 'barrel', side = [Math.cos(r.yaw), -Math.sin(r.yaw), -0.35]; S.jolt = 1; sndPlay('slash', e.on === 'target' ? 1 : steel ? 0 : 0.5); if (steel) sndPlay('drum', 0.5);
                for (let i = 0; i < 12; i++) { const q = i / 11 - 0.5; rgPuff({ p: e.p.map((v, j) => v + side[j] * 0.34 * q + (e.n ? e.n[j] * 0.03 : 0)), v: side.map((v, j) => v * (1 + 2.2 * Math.random()) + rgRnd(0.7) + (j === 2 ? 0.9 : 0)), s: steel ? 0.02 : 0.012 + 0.016 * Math.random(), c: steel ? [1, 0.6, 0.2] : [0.72, 0.55, 0.34], a: steel ? 0 : 1, k: steel ? 0 : 3, g: 8, life: steel ? 0.22 : 0.55 }); }
                if (e.n) { S.holes.push([...rgOff(e.p, e.n, 0.012), 0.17, ...(steel ? [0.6, 0.6, 0.62] : [0.2, 0.13, 0.08]), 0.85, ...e.n, 4.688]); rgPuff({ p: rgOff(e.p, e.n, 0.06), v: e.n.map(v => v * 0.3), s: 0.08, grow: 0.4, c: [0.5, 0.42, 0.32], a: 0.22, life: 0.45 }); }
            }
            else if (e.k === 'tick') sndPlay('timer', 0.3);
            else if (e.k === 'early') { sndPlay('nope', 1); S.say = { text: 'Too early', sub: e.n + ' of ' + RG_FALSE + ' false starts', hot: true, t: 0, life: 1.3 }; }
            else if (e.k === 'drawn') S.say = { text: e.ms + ' ms', sub: 'Draw ' + r.round + ' of ' + r.C.rounds, t: 0, life: 0.9 };
            else if (e.k === 'end') { sndPlay('timer', 1); rgFinish(); }
        });
    }

    // ── What your hands do ────────────────────────────────────────────
    // Where each part of the gun and each arm is just now (S.parts), how the gun is held for it (S.pose), and the sound of each touch as it comes.
    // Rows as rgPath's, or [t] alone: out of sight from then on.
    const rgTrail = (rows, t) => { let i = 0; while (i < rows.length - 1 && t >= rows[i + 1][0]) i++; const a = rows[i], b = rows[i + 1]; return a.length < 2 ? null : !b || b.length < 2 ? a.slice(1) : rgPath([a, b], t); };
    // Sounds at their moments [when, name, how hard, side], as q goes by; id: which going-by this is.
    function rgCues(id, q, list) { const S = rgS, B = S.cue && S.cue.id === id && S.cue.q <= q ? S.cue : (S.cue = { id, q: -1 }); list.forEach(([t, name, k, pan]) => { if (t > B.q && t <= q) sndPlay(name, k, '', { pan: pan || 0 }); }); B.q = q; }
    // Along rows [when, …] as a hand goes through them, without stopping at each. go: it still moves at the last one.
    function rgFlow(rows, t, go) {
        const n = rows.length, rise = (j, k) => (rows[j][k] - rows[j - 1][k]) / Math.max(1e-6, rows[j][0] - rows[j - 1][0]), slope = (j, k) => { if (!j) return 0; const p = rise(j, k); if (j === n - 1) return go ? p : 0; const q = rise(j + 1, k); return p * q <= 0 ? 0 : 2 * p * q / (p + q); }; let i = 1; while (i < n - 1 && t > rows[i][0]) i++;
        const a = rows[i - 1], b = rows[i], h = Math.max(1e-6, b[0] - a[0]), u = Math.max(0, Math.min(1, (t - a[0]) / h)), v = u * u * (3 - 2 * u); return a.slice(1).map((x, j) => x * (1 - v) + b[j + 1] * v + h * u * (1 - u) * ((1 - u) * slope(i - 1, j + 1) - u * slope(i, j + 1)));
    }
    // Both hands and a grenade (RG_NADE), by r.toss. T: how they are now, as it goes on from there whatever comes next: { k, from, now: [right, left], ring, lever }.
    function rgNadeHands(dt, T, keep) {
        const S = rgS, r = S.run, P = S.parts, M = S.G && S.G.mesh.nade, N = RG_NADE, hip = RG_HOLD.nade.hip, q = !keep && r.toss, k = keep ? T.k : q ? q.k : 'rest', t = q ? q.t : 0, near = (v, to, rate) => v.map((x, i) => x + (to[i] - x) * (1 - Math.exp(-rate * dt))), part = i => Array.from(P.subarray(i * 12, i * 12 + 12));
        if (T.k !== k) { T.from = T.now.map(v => v.slice()); T.k = k; if (k === 'next' && !T.lever) T.lever = { m: T.hand, t: 0 }; if (k === 'pull') T.ring = T.lever = null; }
        if (!keep) {
            if (k === 'rest') T.now = T.now.map((v, i) => near(v, N.rest[i], 14)); else if (k === 'hold') T.now = T.now.map((v, i) => near(v, (q.kept ? N.keep : q.low ? N.low : N.hold)[i], i ? 11 : 15));
            else T.now = (k === 'pull' ? N.pull : k === 'safe' ? N.safe : k === 'throw' ? (q.low ? N.under : N.over) : q.low ? N.rise : N.after).map((l, i) => rgFlow([[0, ...T.from[i]], ...l], t, k !== 'next'));
            S.heave = k === 'throw' ? Math.sin(Math.PI * Math.min(1, t / q.T)) * (q.low ? -0.6 : 1) : S.heave * Math.exp(-12 * dt);
        }
        // Running, they are held low and swing from side to side; holding on, they are not quite still.
        const go = r.walked / 0.85 * Math.PI, still = 0.0012 * Math.sin(r.t * 1.8), shake = k === 'hold' ? 0.0007 : 0, held = [0, 1].map(i => { const v = T.now[i]; return [v[0] - hip[0] + shake * Math.sin(r.t * 41 + i) + 0.035 * S.dash * Math.sin(go), v[1] - hip[1] - 0.03 * S.dash, v[2] - hip[2] + still + shake * Math.sin(r.t * 53 + 2 * i) - S.dash * (0.035 + 0.02 * Math.abs(Math.sin(go)))]; });
        [5, 3].forEach((p, i) => rglPose(P, M, p, held[i], T.now[i].slice(3, 6), T.now[i].slice(6, 9))); P.shape = [1, 0].map(i => Math.max(0, Math.min(1, T.now[i][9]))); P.loose = k === 'rest' ? 0 : 1; if (!M) return;
        // What the right hand holds goes with it, until it is thrown.
        T.hand = part(5); const empty = k === 'next'; [2, 1, 6].forEach(p => (empty ? P.fill(0, p * 12, p * 12 + 12) : P.set(T.hand, p * 12)));
        // The ring: half-way through the pull it is on the left forefinger, pin and all; a moment later it falls. The spoon springs off as the grenade leaves the hand, or when it is let go before.
        const fly = (o, i, mid, v, spin, far) => { o.t += dt; if (o.t > far) { P.fill(0, i * 12, i * 12 + 12); return; } const m = o.m, c = rglMul([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]], mid).map((x, j) => x + m[j * 4 + 3]), R = rglAxis(rgOne(spin), Math.hypot(...spin) * o.t), d = rglMul(R, c); P.set(rglJoin([R[0], R[1], R[2], c[0] - d[0] + v[0] * o.t, R[3], R[4], R[5], c[1] - d[1] + v[1] * o.t, R[6], R[7], R[8], c[2] - d[2] + v[2] * o.t - 4.9 * o.t * o.t], m), i * 12); };
        if (k === 'pull' && t >= 0.225 && !T.ring) T.ring = { rel: rglJoin(rglUndo(part(3)), T.hand), t: 0, on: 0 }; if (k === 'rest' || (k === 'safe' && t >= 0.18)) T.ring = null;
        if (T.ring) { const g = T.ring; if (k !== 'pull') g.on += dt; if (g.on < 0.07) { g.m = rglJoin(part(3), g.rel); P.set(g.m, 72); } else fly(g, 6, M.mid[6], [-0.5, 0.05, 0.25], [9, 5, 3], 0.6); }
        const off = !!q && q.cook > 0; if (off && !T.lever) T.lever = { m: T.hand, t: 0 }; if (T.lever && (off || k === 'next')) fly(T.lever, 1, [0.018, -0.031, 0.03], [0.75, 0.35, 1.25], [14, -9, 17], 0.5); else T.lever = null;
    }
    // Pulling yourself up: both hands lie on the edge where it is, however you look; they come from below and let go as you stand.
    function rgLedge() {
        const S = rgS, r = S.run, A = r.act, M = S.G && S.G.mesh.nade, P = S.parts, u = A.t / A.T, on = Math.max(0, Math.min(1, u / 0.12)) * Math.max(0, Math.min(1, (0.86 - u) / 0.14)), hip = RG_HOLD.nade.hip, c = Math.cos(r.pitch), s = Math.sin(r.pitch), eye = rgEye(r), far = Math.max(0.24, Math.hypot(A.to[0] - r.x, A.to[1] - r.y) - 0.06), way = Math.atan2(A.to[0] - A.from[0], A.to[1] - A.from[1]) - r.yaw, cy = Math.cos(way), sy = Math.sin(way);
        const see = ([x, f, z]) => { const X = x * cy + f * sy, F = f * cy - x * sy; return [X, F * c + z * s, z * c - F * s]; };
        P.set(RGL_STILL); [1, 2, 6].forEach(i => P.fill(0, i * 12, i * 12 + 12)); [[5, 1], [3, -1]].forEach(([i, k]) => { const w = see([0.19 * k, far - 0.05, A.z1 - eye + 0.028 - 0.5 * (1 - on)]); rglPose(P, M, i, w.map((v, j) => v - hip[j]), see([-0.10 * k, 0.97, -0.16]), see([0.12 * k, 0.16, 0.98])); }); P.shape = [0.75, 0.75]; P.loose = 1; S.pose = [0, 0, 0, 0, 0, 0];
    }
    function rgHands(dt) {
        const S = rgS; S.ledge = !!S.run.act && S.run.act.k === 'climb' && S.run.act.T > 0.5 && !!(S.G && S.G.mesh.nade); if (S.ledge) { S.parts = S.parts || rglStill(); S.toss = S.away = null; rgLedge(); S.raise = 0; return; }
        const r = S.run, G = r.gun, P = S.parts || (S.parts = rglStill()), M = S.G && S.G.mesh[r.arm], mid = M && M.mid || [], put = (i, v) => rglPart(P, i, v, mid[i]), soft = v => v * v * (3 - 2 * v), ramp = (v, a, b) => soft(Math.max(0, Math.min(1, (v - a) / (b - a)))), none = [0, 0, 0], sum = (...l) => [0, 1, 2].map(i => l.reduce((s, v) => s + v[i], 0)), by = (v, k) => v.map(x => x * k);
        // A hand off the gun goes back along its own forearm, down to the belt, as your eyes see it (gone); away: the same way, for a part that is held as the gun is.
        // Aimed, the gun only rolls a little, about the line of its sights: they stay before your eye.
        const near = r.ads * r.ads * (3 - 2 * r.ads), lay = v => { const p = v.map((x, i) => x * (1 - near * RG_LEVEL[i])), [x, , z] = rgHold(r).aim, s = Math.sin(p[5]) * near, c = (Math.cos(p[5]) - 1) * near; p[0] += x * c - z * s; p[2] += x * s + z * c; return p; };
        const gone = [-0.29, -0.27, -0.17], eyes = v => rglBack(rglTurn(...S.pose.slice(3)), v), pass = (i, j, s, dip) => { rglPass(P, M, i, j, s, dip); put(j, null); };
        P.set(RGL_STILL); P.loose = 0; S.pose = [0, 0, 0, 0, 0, 0]; const L = RG_LOAD[r.arm], empty = r.ammo === 0, on = r.reload > 0, back = rgHold(r).slide[0] * Math.min(1, S.slide * 1.5); if (back && !G.bolt) put(1, [0, -back, 0]);
        P.shape = null; if (S.away) { if (S.away.arm === 'nade' && S.away.toss) rgNadeHands(0, S.away.toss, true); return; }
        if (G.nade) { rgNadeHands(dt, S.toss || (S.toss = { k: 'rest', now: RG_NADE.rest.map(v => v.slice()) })); return; }
        S.heave = 0; S.tip = Math.max(0, Math.min(1, S.tip + (r.load ? dt : -dt) / 0.24)); S.rack = Math.max(0, S.rack - dt / 0.56);
        if (r.act && r.act.k === 'blow' && r.act.t > 0.05 && r.act.t < 0.5) put(3, null);
        if (G.belt) { rgSawHands(dt, S, r, P, put, M); return; }
        if (L && on) {
            const q = 1 - r.reload / G.reload, t = L.t, w = by(L.way, L.far), rack = empty && L.knob, sec = Math.max(0, q - t.out) * G.reload, end = rack ? t.snap + 0.02 : t.tug + 0.03, grip = rack || (empty && !L.knob) ? t.grip : Math.max(t.tug + 0.2, t.grip - 0.12);
            S.pose = lay(rgPath([[0, 0, 0, 0, 0, 0, 0], [t.out - 0.01, ...L.pose], [t.home - 0.02, ...L.pose], [t.home + 0.015, ...L.pose.map((v, i) => v + [0, 0, 0.014, 0.05, 0, 0.03][i])], [t.tug, ...L.pose], ...(rack ? [[t.take, ...L.pose.map((v, i) => v * [0.8, 1, 0.8, 0.5, 1, 0.25][i])], [t.back, ...L.pose.map((v, i) => v * [0.8, 1.6, 0.8, 0.7, 1.4, 0.15][i])], [t.snap + 0.02, ...L.pose.map((v, i) => v * [0.7, 0.4, 0.8, 0.3, 0.9, 0.2][i])]] : [[end + 0.05, ...L.pose.map(v => v * 0.8)]]), [Math.min(1, grip + 0.03), 0, 0, 0, 0, 0, 0]], q));
            // The hand that loads: to the old one, if it takes it; up with the new; to the handle.
            const away = eyes(gone), hand = rgTrail([[0], ...(L.drop ? [] : [[t.out - 0.03, ...none], [t.out + 0.015, ...none], [t.gone - 0.05, ...sum(w, by(away, 0.25))], [t.gone, ...sum(w, away)]]), [t.gone * (L.drop ? 0 : 1)], [t.come, ...sum(w, away)], [t.well, ...w], [t.home, ...none], [t.home + 0.02, ...none], [t.tug, ...by(w, -0.03)], ...(rack ? [[t.tug + 0.02, ...none], [t.take, ...L.knob], [t.back, ...sum(L.knob, [0, -L.pull, 0])], [t.snap, ...sum(L.knob, [-0.02, -L.pull - 0.02, 0])]] : []), [end, ...(rack ? sum(L.knob, [-0.03, -L.pull - 0.03, -0.02]) : none)]], q);
            put(4, hand); put(2, q < t.out ? none : L.drop && q < t.come ? sum(by(L.way, 0.5 * sec), [0.02 * sec, 0, -5 * sec * sec]).concat(1.4 * sec, 0, 0.8 * sec) : q < t.home + 0.02 ? hand : none);
            // It is one hand: off the fore-end to the belt or straight to the old magazine, and at the end back from where it is.
            if (q < t.out - 0.03) { if (L.drop) { const s = ramp(q, t.go, t.go + 0.13); if (s < 1) rglFree(P, 3, S.pose, s, by(gone, 1.35 * s)); else put(3, null); } else { put(4, none); pass(3, 4, ramp(q, t.go, t.out - 0.03), eyes([-0.03, -0.02, -0.03])); } } else if (q >= end) pass(3, 4, 1 - ramp(q, end, grip), eyes([-0.03, -0.02, -0.02])); else put(3, null);
            if (rack) put(6, [0, -L.pull * (q < t.back ? ramp(q, t.take, t.back) : 1 - ramp(q, t.back + 0.01, t.snap)), 0]);
            rgCues('load', q, [[t.go, 'cloth', 0.7, -0.1], [t.out, 'catch', L.low, 0.05], [t.out + 0.01, 'magout', L.low, 0], ...(L.drop ? [[Math.min(0.97, t.out + 0.52 / G.reload), 'magfall', L.low, 0.1]] : []), [t.come, 'cloth', 1, -0.2], [t.well, 'magwell', L.low, 0], [t.home, 'magin', L.low, 0], ...(L.knob ? [[t.tug, 'tug', L.low, 0]] : []), ...(rack ? [[t.take + 0.01, 'rackback', L.low, -0.1], [t.snap - 0.005, 'rackhome', L.low, -0.05]] : empty ? [[t.snap, 'rackhome', L.low, 0]] : []), [grip, 'grasp', 0.6, -0.1]]);
        } else if (G.pump) {
            // Shell by shell, the gun tipped over: a push of the thumb each. Then the pump, if it was empty; and after every shot.
            const o = soft(S.tip), pump = (v, id) => { const z = ramp(v, 0.12, 0.42) * (1 - ramp(v, 0.5, 0.82)); put(6, [0, -0.085 * z, 0]); put(3, [0, -0.085 * z, 0]); put(1, [0, -0.06 * z, 0]); S.pose = S.pose.map((x, i) => x + [0, -0.012, -0.006, 0.05, 0.02, -0.06][i] * z); rgCues(id, v, [[0.16, 'pumpback', 1, 0.05], [0.56, 'pumphome', 1, 0.05]]); if (v > 0.4 && S.hull !== id) { S.hull = id; const f = r.yaw, side = [Math.cos(f), -Math.sin(f), 0], fwd = [Math.sin(f), Math.cos(f), 0]; rgPuff({ p: [r.x, r.y, rgEye(r)].map((x, j) => x + fwd[j] * 0.42 + side[j] * 0.14 * (1 - r.ads) + (j === 2 ? -0.08 : 0)), v: side.map((x, j) => x * (1.2 + 0.4 * Math.random()) + rgRnd(0.15) + (j === 2 ? 1 : 0)), s: 0.011, c: [0.42, 0.06, 0.04], a: 1, k: 3, g: 9.8, life: 0.75 }); sndPlay('hull', 1, '', { pan: 0.5, at: 430 + 90 * Math.random() }); } };
            S.pose = lay([-0.055, -0.03, 0.075, 0.3, 0.16, -0.95].map(v => v * o)); const low = eyes([-0.08, -0.09, -0.08]);
            if (r.load) {
                const l = r.load, t = l.T - r.reload, s = Math.min(G.shell, l.T), k = (t - (l.T - s)) / s, at = rgTrail([[0, ...low], [0.42, 0, -0.004, -0.008], [0.5, 0, 0.004, 0], [0.78, 0, 0.052, 0.012], [1, ...low]], k); put(4, at); if (o < 0.6) pass(3, 4, o / 0.6); else { put(3, null); put(7, k < 0.8 ? at : null); }
                S.pose = S.pose.map((v, i) => v + [0, 0.006, 0.004, -0.03, 0, 0][i] * ramp(k, 0.5, 0.78) * (1 - ramp(k, 0.8, 1))); rgCues('shell' + l.i, t, [...(l.i ? [] : [[0, 'cloth', 0.8, -0.1]]), [l.T - s * 0.8, 'fetch', 0.6, -0.2], [l.T - s * 0.52, 'shellin', 1, 0], [l.T - s * 0.24, 'shellhome', 1, 0]]);
            } else if (o > 0) { put(4, low); pass(3, 4, o); } else if (S.rack > 0) pump((1 - S.rack - 0.3) / 0.7, 'rack'); else if (r.work) pump((1 - r.cool / G.gap - 0.12) / 0.88, 'pump' + r.shots);
        } else if (G.bolt && (on || r.work)) {
            // The right hand leaves the grip for the handle: up, back, home, down; between, a round at a time pressed in with the thumb.
            const q = on ? 1 - r.reload / G.reload : 1 - r.cool / G.gap, [a, b, c, d, e, f, g, h] = on ? [0.02, 0.08, 0.13, 0.2, 0.8, 0.86, 0.9, 0.97] : [0.1, 0.22, 0.31, 0.44, 0.5, 0.62, 0.7, 0.84], up = 0.95 * ramp(q, b, c) * (1 - ramp(q, f, g)), z = RG_HOLD.bolt.slide[0] * ramp(q, c - 0.02, d) * (1 - ramp(q, e, f)), m = mid[6] || none, K = [0.05 - m[0], 0, 0.0125 - m[2]], n = on ? Math.max(1, G.mag - r.ammo) : 0, knob = [K[0] * Math.cos(up) - K[2] * Math.sin(up) - K[0], -z, K[0] * Math.sin(up) + K[2] * Math.cos(up) - K[2]], w = (e - 0.03 - d - 0.03) / (n || 1), i = Math.floor((q - d - 0.03) / w), k = (q - d - 0.03) / w - i;
            put(1, [0, -z, 0]); put(6, [0, -z, 0, 0, 0, up]); let hand = knob;
            if (on && i >= 0 && i < n) { const top = [-0.028, 0.068, 0.075], low = [0.03, -0.05, -0.12], p = rgPath([[0, ...(i ? low : knob)], [0.42, ...top], [0.56, ...top], [0.76, -0.034, 0.068, 0.052], [1, ...(i < n - 1 ? low : [0, -z, 0.04])]], k); hand = p; put(7, k > (i ? 0.02 : 0.3) && k < 0.76 ? sum(p, [0.013, -0.088, -0.035]) : null); }
            else if (on && q > d + 0.03 && q < e) { const s = ramp(q, e - 0.03, e); hand = [0, -z, 0.04 * (1 - s)].map((v, j) => v + knob[j] * s * (j === 1 ? 0 : 1)); }
            const s = ramp(q, a, b) * (1 - ramp(q, g, h)); if (s > 0) { put(4, hand); if (s < 1) pass(5, 4, s, [0.03, 0, 0]); else put(5, null); }
            const T = on ? [-0.03, -0.03, 0.035, 0.05, 0.1, 0.42] : [-0.05, 0, 0.03, 0.04, 0.12, 0.12], v = ramp(q, 0, on ? 0.1 : b) * (1 - ramp(q, g, 1)); S.pose = T.map((x, j) => x * v + (j === 1 ? -0.1 * z : 0));
            rgCues(on ? 'bolts' : 'bolt' + r.shots, q, [...(on ? [[0.01, 'cloth', 0.7, 0.1]] : []), [b + 0.02, 'boltup', 1, 0.1], [d - 0.02, 'boltback', 1, 0.1], ...Array.from({ length: n }, (_, j) => [d + 0.03 + w * (j + 0.6), 'press', 1, 0.1]), [f - 0.01, 'bolthome', 1, 0.1], [g - 0.01, 'boltdown', 1, 0.1], ...(on ? [[h, 'grasp', 0.6, 0.1]] : [])]);
        }
    }

    // ── The loop ──────────────────────────────────────────────────────
    function rgWake() { const S = rgS; if (S.on && !S.raf) S.raf = requestAnimationFrame(rgLoop); }
    // Whatever goes wrong in one frame is told once, and the game goes on with the next.
    function rgLoop(ts) { try { rgFrame(ts); } catch (e) { const S = rgS; if (S.told !== e.message) console.warn('Range:', e); S.told = e.message; if (S.state === 'run') rgWake(); } }
    function rgFrame(ts) {
        const S = rgS; S.raf = 0;
        if (!S.on || !S.run || !S.W) return;
        const gap = S.last ? (ts - S.last) / 1000 : 0, beat = getFrameInterval() / 1000, r = S.run, run = rgLive() && (S.locked || !!S.bag) && rgMade(), dt = Math.min(gap, r.mode === 'draw' && run ? 0.5 : 0.05), k = S.keys, tap = S.taps; S.last = ts;
        const net = rgOnline(); if (run || net) {
            if (tap.reload && r.gun.nade && !r.toss && r.cool > 0) { S.cookAt = r.t + 0.5; tap.reload = false; } if (r.gun.nade && !r.cool && S.cookAt > r.t && S.cookAt - r.t <= 0.5) { S.cookAt = 0; tap.reload = true; }    // R while it still comes up
            const inp = !run ? {} : { f: (k.f ? 1 : 0) - (k.b ? 1 : 0), s: (k.r ? 1 : 0) - (k.l ? 1 : 0), run: !!(k.run || (r.gun.sway && k.jump)), duck: !!k.duck, ads: S.ads, fire: S.fire || !!(r.gun.nade && tap.fire), trig: !!S.trig, reload: !!(tap.reload || (k.reload && !r.gun.nade)), jump: tap.jump && !(r.gun.sway && r.ads > 0.4), roll: tap.roll, melee: tap.melee, nade: tap.nade, help: !!k.help, heal: !!tap.heal && r.hp < r.most, arm: tap.g0 ? 0 : tap.g1 ? 1 : tap.g2 ? 2 : tap.g3 ? 3 : tap.g4 ? 4 : tap.swap ? 'next' : undefined };
            if (S.bag) Object.assign(inp, { ads: false, fire: false, trig: false, melee: false, nade: false, jump: false, roll: false, help: false });
            if (net) rnFrame(Math.min(gap, 0.25), inp); else { rgStep(r, dt, inp); rgRecoil(r, dt); } if (S.run !== r) return;
            S.taps = {}; if (S.trig && (r.shots !== S.trig.n || r.t > S.trig.till)) S.trig = null;
            if (S.drew === 'go') rgShown(r);
            rgEvents(); if (S.bag) ivShow();
        }
        // Quick draw: the gun waits low, unless you hold the sights up.
        const low = r.mode === 'draw' && S.state === 'run' && r.draw !== 'go' && r.draw !== 'hit' && !S.ads ? 0.66 : r.mend && r.mend.t < r.mend.T - 0.3 ? 0 : 1;
        const fade = (v, to, s) => (to > v ? Math.min(to, v + dt / s) : Math.max(to, v - dt / s)), calm = S.calm;
        if (S.state !== 'menu') { S.fly = calm ? 1 : fade(S.fly, 1, 1.5); const down = Math.min(0.13, 0.36 * S.draw); if (S.away && (S.away.t += dt / down) >= 1) S.away = null; if (S.fly > 0.75 && !S.away) S.raise = fade(S.raise, low, S.raise < low && r.mode === 'draw' && r.phase === 'run' ? 0.12 : S.held ? S.draw - down : 0.35); S.held = r.arm; S.sight = r.ads; }
        if (r.gun.sway) { const to = S.set.power[r.arm] || rgHold(r).zoom; S.zooms[r.arm] = S.zooms[r.arm] ? S.zooms[r.arm] + (to - S.zooms[r.arm]) * Math.min(1, dt * 15) : to; if (rgLens(r) === 1 && !S.glass) S.dial = 1.6; S.glass = rgLens(r) === 1; } S.dial = Math.max(0, S.dial - dt);
        S.dash = fade(S.dash, run && r.sprint ? 1 : 0, 0.18); S.kick *= Math.exp(-15 * dt); rgBuck(dt); S.jolt *= Math.exp(-13 * dt);
        // The slide: back with each shot, and it stays back on an empty magazine till the new one is in.
        S.slide = r.gun.bolt ? 0 : r.phase !== 'ready' && r.ammo === 0 && (!r.reload || r.reload > (1 - (RG_LOAD[r.arm] ? RG_LOAD[r.arm].t.snap : 1)) * r.gun.reload) && !r.gun.pump ? 1 : Math.max(0, S.slide - dt / rgHold(r).slide[1]);
        rgHands(dt);
        S.flash = Math.max(0, S.flash - dt / (rgHold(r).burn || 0.05));
        // Off your feet the hands hang back a little; landing, your knees give.
        S.hang += (r.vz / RG_LEAP - S.hang) * Math.min(1, dt * 14); if (S.fall && (S.fall.t += dt) > 0.6) S.fall = null;
        // The hands trail the turn.
        [0, 1].forEach(i => { S.sway[i] += (Math.max(-0.05, Math.min(0.05, S.swing[i])) - S.sway[i]) * Math.min(1, dt * 12); S.swing[i] *= Math.exp(-14 * dt); });
        S.spent = (S.spent || 0) + dt; S.hurt = Math.max(0, S.hurt - dt / 0.7);
        S.fx = S.fx.filter(f => { f.t += dt; f.v[2] -= f.g * dt; f.p = f.p.map((v, i) => v + f.v[i] * dt); return f.t < f.life && f.p[2] > 0; });
        S.pops = S.pops.filter(p => (p.t += dt) < 0.9); if (S.mark && (S.mark.t += dt) > 0.22) S.mark = null; if (S.say && (S.say.t += dt) > S.say.life) S.say = null; if (S.split && (S.split.t += dt) > 1.8) S.split = null;
        // ⚙️ Game FPS: the run goes on every frame, the picture as often as asked, to the nearest frame the screen has.
        // Asked for 60 on a screen of some 100: each of its pictures instead of every second one, while the chip needs less than half the time between two; late ones end that for three seconds.
        const tick = S.tick = gap > 0.004 && gap < 0.03 ? (S.tick || gap) + (gap - (S.tick || gap)) * 0.05 : S.tick || beat, G = S.G; if (beat > 0.02 || tick < 0.0086 || tick > 0.0118 || !G || !G.timer) S.brisk = false; else if (G.n > 30) { if (S.brisk && G.late > 0.2) { S.brisk = false; S.rest = ts + 3000; } else if (!S.brisk && !(S.rest > ts && S.rest < ts + 3001)) S.brisk = G.ms > 0 && G.ms < 450 * tick; } const pace = S.brisk ? tick : beat;
        S.due += gap; if ((run || net) && S.due + Math.min(gap, 0.017) / 2 < pace) { rgWake(); return; }
        const since = S.due; S.due = 0; S.drew = r.draw;
        const ok = rgPaint(since > 1.4 * pace && since < 0.4), lights = ok && S.lit < 1; S.spent = 0;    // spent: s since the last picture
        if (lights) S.lit = calm ? 1 : Math.min(1, S.lit + Math.max(dt, 0.008) / 0.45);
        // The numbers with every second picture, with low graphics every third; but what moves with the gun (the red dot, a scope, the knife's trail) with each.
        S.odd = (S.odd || 0) + 1; if (!run || r.ads > 0.03 || r.act || S.odd % (S.G && S.G.low ? 3 : 2) === 0) rgPrint();
        // Waiting for the last of what is built, it must go on looking whether that is there.
        if (run || net || (rgLive() && (S.fly < 1 || S.locked)) || ok === false || lights || (S.G && !S.G.bad && S.G.todo.length) || S.fx.length || S.state === 'done' && (S.fly < 1 || S.flash > 0)) rgWake(); else S.last = 0;
    }
    // Where you look from: over the course in the menu, down to your eyes as a run starts.
    function rgCam() {
        const S = rgS, r = S.run, w = r.w, H = S.ledge ? RG_HOLD.nade : S.away ? RG_HOLD[S.away.arm] || rgHold(r) : rgHold(r), a = r.ads * r.ads * (3 - 2 * r.ads), step = r.walked / 0.85 * Math.PI, amp = S.calm ? 0 : Math.min(1.3, Math.hypot(r.vx, r.vy) / 3.7) * (1 - 0.8 * a), area = Math.sqrt(S.W * S.H), e = S.fly * S.fly * (3 - 2 * S.fly);
        const eye1 = S.away ? S.away.ads * (1 - S.away.t) : a, mix = (p, q) => p + (q - p) * eye1, bob = Math.abs(Math.sin(step)), A = r.act, u = A ? Math.min(1, A.t / A.T) : 0, arc = k => (A && A.k === k ? Math.sin(Math.PI * u) : 0), hop = arc('vault'), tuck = arc('roll'), tilt = S.calm ? 0 : 1, spun = tuck > 0 && rgSpin(), cut = A && A.k === 'blow' ? rgPath(RG_ASIDE, A.t) : null, [cx, cy, cz, ca, cb, cc, lash, tip] = cut || [0, 0, 0, 0, 0, 0, 0, 0], pull = A && A.k === 'climb' ? tilt * Math.sin(Math.PI * u) * Math.min(1, (A.z1 - A.z) / 1.4) : 0, jolt = tilt * S.jolt, knees = S.fall ? 0.5 * S.fall.v * S.fall.t * Math.exp(-14 * S.fall.t) : 0,
            eye = [r.x, r.y, rgEye(r) - 0.03 * amp * bob - knees], [px, py, pz, pa, pb, pc] = S.pose, look = [r.yaw + r.sway[0] + tilt * lash, r.pitch + r.sway[1] + 0.16 * pull * Math.cos(Math.PI * u) - tilt * (0.1 * hop + (spun ? 0 : 0.6 * tuck * (A && A.ahead < 0 ? -0.4 : 1)) + 0.014 * S.heave) - 0.02 * jolt], low = S.ledge ? 0 : S.away ? S.away.t : 1 - S.raise, [kz, kp, kr, ky] = S.buck, soft = 1 - 0.6 * a, stiff = H.stiff || 1;
        const [sx, sy] = w.start, over = [sx, Math.max(0.4, sy - 1.3), 3.35], turn = 0.55 * Math.atan2(w.W / 2 - sx, w.H / 2 - sy), sway = S.sway.map(v => v * (1 - 0.85 * a));
        const cam = { eye: eye.map((v, i) => over[i] + (v - over[i]) * e), yaw: turn + (look[0] - turn) * e, pitch: -0.23 + (look[1] + 0.23) * e, roll: 0.006 * amp * Math.sin(step) + 0.05 * pull + tilt * (0.1 * hop + (spun ? 0 : tuck * (A && A.side ? -0.38 * A.side : 0.16)) + tip - 0.022 * S.heave + 0.16 * kr) + 0.03 * jolt, focal: 0.6325 * area / Math.tan(S.set.fov * Math.PI / 360) * rgZoom(r, a) * (1 + 0.3 * tilt * kz), dim: S.lit * (S.state === 'done' ? 0.45 : S.paused ? 0.6 : 1), time: r.t };
        // Head over heels the way you go: a full turn, slow to start and to end.
        if (spun) cam.spin = [-A.way[1], A.way[0], 6.2832 * (0.3 * u + 0.7 * u * u * (3 - 2 * u))];
        const o = [mix(H.hip[0], H.aim[0]) - sway[0] * 0.35 + 0.006 * amp * Math.sin(step) + cx + px, mix(H.hip[1], H.aim[1]) - kz * (1 - 0.35 * a) - 0.07 * tuck + cy + py, mix(H.hip[2], H.aim[2]) + sway[1] * 0.3 - 0.006 * amp * bob - 0.3 * low - 0.025 * S.dash - 0.02 * S.hang - 0.3 * knees - 0.1 * hop - 0.15 * tuck + cz + pz];
        const rot = [mix(0.02, 0) + kp * soft - 0.7 * low - 0.16 * stiff * S.dash - 0.05 * S.hang - 0.5 * hop - 0.6 * tuck + ca + pa, mix(-0.03, 0) + ky * soft * 0.6 + sway[0] * 1.1 + 0.55 * stiff * S.dash + 0.4 * stiff * hop + 0.5 * tuck + cb + pb, kr * soft + sway[0] * 1.4 - 0.12 * stiff * S.dash - 0.3 * hop - 0.4 * tuck + cc + pc];
        const lit = Math.min(1, S.G.hall ? 0.75 + 0.35 * Math.min(1, S.G.hall.lamps.reduce((s, l) => s + Math.exp(-((l[0] - r.x) ** 2 + (l[1] - r.y) ** 2) / 9), 0)) : 1);
        // At the eye of a scope there is no gun to see, only what it shows: and only that square is drawn.
        if (rgLens(r) === 1) { const [x, y, R] = rgGlass(r, 1); cam.port = [x - R - 2, y - R - 2, 2 * R + 4]; }
        S.focal = cam.focal; if ((S.raise > 0 || S.away || S.ledge) && rgLens(r) < 0.45) cam.gun = { o, r: rot, up: eye1, focal: 0.632 * area, light: lit * cam.dim, parts: S.parts };
        // The rifle's glass, from when it comes before your eye: what it shows, and where it is on the screen: [x, y, radius].
        S.lens = null; if (cam.gun && H.optic && !S.away && r.ads > 0.5) { const L = H.optic, m = rglTurn(...rot), p = rgAdd(rglMul(m, [0, L.y, L.z]), o), q = 0.632 * area / p[1]; if (p[1] > 0.03) { cam.lens = Object.assign({ focal: cam.focal / rgZoom(r, a) * L.power }, L); S.lens = [S.W / 2 + p[0] * q, S.H / 2 - p[2] * q, L.r * q]; } }
        if (cam.gun && cut && A.t < 0.5) { const q = rgPath(RG_SLASH, A.t); cam.blade = { o: q.slice(0, 3), r: q.slice(3) }; }
        return cam;
    }
    // How much of the bodies: the least with low graphics, all of it with high if you asked for them; else as the pictures come (rblEase).
    function rgThrift(G) { const B = G.body, k = G.low ? 2 : rgS.set.gfx ? 0 : -1; if (B && B.asked !== k) { B.asked = k; B.thrift = G.low ? 1 : 0; B.keep = k < 0 ? undefined : k; if (k < 0) B.ease = B.least; } }
    function rgPaint(late) {
        const S = rgS, r = S.run; if (S.G) rgThrift(S.G);
        if (S.G && S.G.bad) { S.G = null; rgUi(); }
        if (!S.G) return null;
        if (r.C.ready) r.C.ready(S.G);
        rglLoad(S.G, r.w, S.at); if (S.mapOf !== S.at && S.G.at === S.at) { S.mapOf = S.at; S.map = rdMake(r.w); }
        rglArms(S.G, S.list = (rgArms(r) || [r.C.gun]).concat(r.C.guns ? r.C.guns.concat(RL_GOODS, RG_SPECIAL) : [], r.nades ? ['nade'] : [])); if (!S.parts) rgHands(0);
        const cam = rgCam(); if (S.G.body) S.G.body.sharp = cam.lens ? 2.2 : 1; const F = S.gun = cam.gun, H = rgHold(r), boards = S.boards, puffs = S.puffs;
        boards.length = 0; puffs.length = 0;
        r.w.targets.forEach(t => {
            if (!(t.up > 0)) return;
            // It overshoots a little and shivers; knocked, it carries the hole down with it.
            const q = r.t - t.at - 0.14, shake = t.st === 'up' && t.up >= 1 && q < 1 && S.state !== 'menu' ? -0.05 * Math.exp(-7 * q) * Math.sin(30 * q) : 0, m = t.mark && t.mark[0], nx = Math.sin(t.dir), ny = Math.cos(t.dir);
            boards.push([t.x, t.y, t.dir, 1 - (1 - t.up) * (1 - t.up), t.z, rgWho(t), shake, 0, m ? (m[1] - t.y) * nx - (m[0] - t.x) * ny : 0, m ? m[2] - t.z : 0, m ? (t.mark[2] ? 2 : 1) : 0, 0]);
        });
        const bodies = r.C.draw ? r.C.draw(S, cam, puffs) : null;
        // Low graphics: a soft dark spot under each instead of his own shadow.
        if (bodies && S.G.low) (S.G.body.feet || []).forEach(b => { if (b.in && !b.m && !b.part) puffs.push([b.x, b.y, (b.z || 0) + 0.03, 0.62, 0, 0, 0, 0.5, 0, 0, 1, 0]); });
        S.holes.forEach(h => puffs.push(h));
        S.fx.forEach(f => { const q = 1 - f.t / f.life, c = f.a ? f.c : f.c.map(v => v * q); puffs.push([...f.p, f.s + f.grow * f.t, ...c, f.a * q, ...f.n, f.k + f.turn]); }); if (bodies && S.haze) S.haze.forEach(h => puffs.push(h));    // smoke lies over all of it
        if (S.flash > 0 && F) {
            // The flame stands where the muzzle shows, a step out in the hall, and lights it.
            const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), D = 0.95, ty = F.o[1] + H.tip[0], q = F.focal / cam.focal / ty * D, x = F.o[0] * q, z = (F.o[2] + H.tip[1] + F.r[0] * H.tip[0]) * q, f = S.flash, big = H.big;
            const at = [sy * cp * D + cy * x - sy * sp * z, cy * cp * D - sy * x - cy * sp * z, sp * D + cp * z].map((v, i) => cam.eye[i] + v), t = S.turn;
            puffs.push([...at, 0.36 * big, f, 0.42 * f, 0.1 * f, 0, 0, 0, 0, 1 + t * 0.99], [...at, 0.2 * big, f, 0.8 * f, 0.4 * f, 0, 0, 0, 0, 1 + (t * 7) % 0.99], [...at, 0.3 * big, 0.5 * f, 0.2 * f, 0.05 * f, 0, 0, 0, 0, 0]);
            // The brake's own: a jet to each side, swept back a little, and the ball that burns a step before the muzzle.
            if (H.brake) { const c = [cy, -sy, 0], d = [sy * cp, cy * cp, sp], g = Math.sqrt(f), out = 1.5 - 0.5 * f; [-1, 1].forEach(s => [[0.13, 0.13, 1, 0.44, 0.10], [0.25, 0.16, 1, 0.34, 0.06], [0.39, 0.15, 0.85, 0.23, 0.03], [0.52, 0.11, 0.6, 0.13, 0.015]].forEach(([k, w, a, b, e], i) => puffs.push([...at.map((v, j) => v + s * k * out * c[j] - (0.08 + 0.05 * i) * d[j]), w * (1.3 - 0.3 * f), a * g, b * g, e * g, 0, 0, 0, 0, 0]))); puffs.push([...at.map((v, j) => v + (1.1 + 0.8 * (1 - f)) * d[j]), 0.34, 0.9 * f, 0.34 * f, 0.06 * f, 0, 0, 0, 0, 1 + ((t * 5) % 1) * 0.99], [...at.map((v, j) => v + (1.5 + 0.8 * (1 - f)) * d[j]), 0.42, 0.4 * f, 0.13 * f, 0.02 * f, 0, 0, 0, 0, 0]); }
            cam.flash = [...at, (H.brake ? 5 : 3) * f];
            if (f === 1 || (r.gun.sway && f > 0.6)) rgPuff({ p: at, v: [sy * 0.4, cy * 0.4, 0.28], s: 0.09, grow: 0.5, c: [0.42, 0.41, 0.42], a: 0.16, life: 0.6 });
        }
        else if (S.flash > 0) cam.flash = [r.x + 1.4 * Math.sin(r.yaw), r.y + 1.4 * Math.cos(r.yaw), 1.7, (H.brake ? 6 : 4) * S.flash];
        return rglDraw(S.G, { W: S.W, H: S.H, dpr: S.dpr * (S.G.low ? 0.85 : 1), late, spare: S.state !== 'run' ? 5 : rgMade() ? 0 : 24, bodies, makeCanvas: (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }) }, cam, boards, puffs, F && cam.gun ? (S.ledge ? 'nade' : S.away ? S.away.arm : r.arm) : '');
    }

    // ── What the widget may call ──────────────────────────────────────
    // ATCRange.js answers with this; the widget knows nothing else of the game.
    const RG_FACE = {
        start: initRange, stop: rgDetach,
        live: rgLive, theme: () => { if (sndS.scene) sndTune(); rgOnThemeChange(); }, now: () => ({ mode: rgS.pick === 'bots' ? 'teams' : rgBoard(rgS.pick) }),
        score: rgSyncScoreBtn, sound: sndPlay
    };
