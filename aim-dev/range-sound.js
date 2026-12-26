    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — THE SOUND (on pool-sound.js)
    // ═══════════════════════════════════════════════════════════════════
    // A shot is a blast, its thump, the slide going back and home, then the hall. What it hits answers in its own voice.
    // The muzzle's wave: a jump, then a fall through zero (Friedlander's curve). ms: how long till zero.
    function sndBlast(o, ms, a, t) { const r = sndS.ac.sampleRate / 1000, i0 = Math.round((t || 0) * r), n = ms * r; for (let i = 0; i < n * 7 && i0 + i < o.length; i++) o[i0 + i] += a * Math.min(1, i / 2) * (1 - i / n) * Math.exp(-1.1 * i / n); }
    // A thump that falls in pitch, from f to g.
    function sndThump(o, f, g, ms, a, t) { const r = sndS.ac.sampleRate, n = ms / 1000 * r, i0 = Math.round((t || 0) / 1000 * r); for (let i = 0, p = 0; i < n && i0 + i < o.length; i++) { p += 6.2832 * (g + (f - g) * Math.exp(-6 * i / n)) / r; o[i0 + i] += a * Math.sin(p) * Math.min(1, i / 40) * Math.exp(-4.5 * i / n); } }
    // Metal parts meeting: a tap and a handful of rings.
    function sndClank(o, a, t, p, ms) { sndPush(o, 0.22, 0.6 * a, t); sndRings(o, [[1720, 1, 0.3], [2660, 0.8, 0.34], [4180, 0.6, 0.26], [6350, 0.4, 0.16]].map(([f, m, v]) => [f, m * (ms || 26), v]), a, t, p); sndHiss(o, 2500, 9000, 6, 0.25 * a, t); }
    // A damped knock, as of plastic and oiled steel held in a hand: a few low tones that die at once, a short tick of the touch (hard 0–1), no ring to speak of.
    function sndTock(o, t, a, f, ms, hard) { f *= sndVary(0.05); a *= sndVary(0.08); sndPush(o, 0.9 - 0.5 * hard, 0.34 * a * hard, t); [[1, 1, 0.55], [1.58, 0.8, 0.42], [2.37, 0.55, 0.3], [3.9, 0.36, 0.17 * hard], [6.3, 0.22, 0.08 * hard]].forEach(([k, m, v]) => sndRing(o, f * k * sndVary(0.03), ms * m * 1.9, v * a, t)); sndHiss(o, 350, 2600 + 1800 * hard, 9 + ms * 0.4, 0.75 * a, t); }
    // Something slid along something else: not one hiss but many small catches, on a hollow body of pitch f; coil: how much spring there is in it.
    function sndRub(o, t, ms, a, f, gap, coil) { sndHiss(o, 300, 2300, ms, 0.5 * a, t, true); for (let d = 0; d < ms; d += gap * 0.25 * (0.5 + Math.random())) { const q = a * Math.sin(Math.PI * Math.min(1, (d + 2) / ms)) * (0.3 + 0.7 * Math.random()); sndRing(o, f * sndVary(0.12), 9, 0.1 * q, t + d); sndRing(o, f * 2.6 * sndVary(0.12), 5, 0.07 * q, t + d); if (coil) sndRing(o, f * 4.1 * sndVary(0.05), 14, 0.3 * coil * q, t + d); } }
    // A panel round where it is struck: n places from f to g Hz, uneven, too many for a note. Each dies in 2.2 / (loss x Hz) s: bare steel that hangs free loses 0.001 and rings like a bell, a car's damped panel 0.1 to 0.2.
    const sndPanel = (f, g, n, loss, lean) => Array.from({ length: n }, (_, i) => { const hz = f * Math.pow(g / f, (i + Math.random()) / n); return [hz, Math.min(95, Math.max(5, 2200 / (loss * hz))), (Math.random() < 0.5 ? -1 : 1) * (0.45 + 0.55 * Math.random()) * Math.pow(f / hz, lean)]; });
    // A bullet through metal: the crack of the hole, the hollow behind it (low), its skin (high), then what is loose in there.
    function sndHole(ms, low, high, crack, loose) {
        const o = sndNew(ms); sndPush(o, 0.16, 0.9 * crack, 0); sndHiss(o, 1900, 12000, 5, 2.2 * crack, 0); sndHiss(o, 600, 5200, 17, 1.7 * crack, 0.3); sndRings(o, low[0], low[1], 0.4); sndRings(o, high[0], high[1], 0.2);
        for (let t = 13 + 9 * Math.random(), a = loose; t < ms - 40 && a > 0.03; t += 7 + 30 * Math.random(), a *= 0.55 + 0.25 * Math.random()) { sndHiss(o, 1500, 8000, 6 + 7 * Math.random(), 1.5 * a, t); sndRings(o, sndPanel(1500, 6500, 8, 0.03, 0.1), 0.16 * a, t); } return o;
    }
    // After a big bang the room is gone for a moment: down to k of itself, back after s.
    const sndHush = (k, s) => { const L = sndS.loop, ac = sndS.ac; if (!L || !ac) return; const t = ac.currentTime; L.g.gain.cancelScheduledValues(t); L.g.gain.setTargetAtTime(k, t, 0.01); L.g.gain.setTargetAtTime(1, t + s, 0.6); };
    const RG_WOOD = [[196, 62, 0.3], [334, 46, 0.34], [618, 30, 0.28], [1130, 16, 0.16], [2050, 8, 0.08]];
    Object.assign(SND_MAKE, {
        pistol() {
            const o = sndNew(420);
            sndBlast(o, 0.62 * sndVary(0.06), 1.5, 0); sndBlast(o, 1.7, 0.6, 0.35); sndThump(o, 230, 62, 150, 1, 0.2); sndHiss(o, 220, 2600, 64, 1.7, 0.1); sndHiss(o, 2500, 9000, 7, 0.7, 0); sndHiss(o, 90, 700, 190, 0.9, 1);
            sndBlast(o, 0.9, -0.34, 8.6 * sndVary(0.1)); sndBlast(o, 1.1, 0.24, 15.5 * sndVary(0.1));    // off the booth's sides
            sndClank(o, 0.1, 22, 0.8, 18); sndClank(o, 0.14, 58 * sndVary(0.05), 1, 26);
            return o;
        },
        // The Desert Eagle: the pistol's crack with a chest behind it, and a heavy slide that runs back and slams home.
        eagle() {
            const o = sndNew(680);
            sndBlast(o, 0.82 * sndVary(0.06), 1.75, 0); sndBlast(o, 2.5, 0.95, 0.4); sndThump(o, 180, 44, 240, 1.4, 0.25); sndHiss(o, 190, 2500, 100, 2.1, 0.1); sndHiss(o, 2400, 9500, 9, 1, 0); sndHiss(o, 70, 580, 300, 1.15, 1.5);
            sndBlast(o, 1.1, -0.42, 9 * sndVary(0.1)); sndBlast(o, 1.4, 0.3, 17 * sndVary(0.1)); sndClank(o, 0.17, 30, 0.6, 26); sndPush(o, 1.6, 0.3, 30); sndClank(o, 0.22, 96 * sndVary(0.05), 0.72, 34); sndPush(o, 1.4, 0.34, 96);
            return o;
        },
        smg() {
            const o = sndNew(300);
            sndBlast(o, 0.5 * sndVary(0.08), 1.35, 0); sndBlast(o, 1.3, 0.4, 0.3); sndThump(o, 260 * sndVary(0.05), 84, 85, 0.9, 0.2); sndHiss(o, 320, 3200, 40, 1.4, 0.1); sndHiss(o, 2500, 9000, 5, 0.6, 0); sndHiss(o, 110, 800, 90, 0.7, 1);
            sndClank(o, 0.16, 12, 0.72, 16); sndClank(o, 0.18, 40, 0.86, 18);
            return o;
        },
        // The shotgun: broad and low, a shove of air, no crack. The carbine: sharper than the SMG, with a body under it.
        shotgun() {
            const o = sndNew(760);
            sndBlast(o, 1.1 * sndVary(0.06), 1.7, 0); sndBlast(o, 3.4, 1.2, 0.5); sndThump(o, 170, 40, 300, 1.6, 0.3); sndHiss(o, 160, 1900, 120, 2.4, 0.1); sndHiss(o, 1800, 7000, 9, 0.8, 0); sndHiss(o, 60, 520, 360, 1.3, 2);
            sndBlast(o, 1.4, -0.4, 10 * sndVary(0.1)); sndBlast(o, 1.7, 0.28, 19 * sndVary(0.1));
            return o;
        },
        rifle() {
            const o = sndNew(420);
            sndBlast(o, 0.46 * sndVary(0.08), 1.55, 0); sndBlast(o, 1.9, 0.6, 0.35); sndThump(o, 220 * sndVary(0.05), 64, 130, 1.1, 0.2); sndHiss(o, 280, 3400, 52, 1.7, 0.1); sndHiss(o, 2600, 10000, 7, 0.9, 0); sndHiss(o, 90, 720, 170, 0.9, 1);
            sndBlast(o, 0.2, -0.4, 4.2); sndHiss(o, 3000, 11000, 9, 0.3, 4.2); sndTock(o, 34, 0.35, 420, 14, 0.7);
            return o;
        },
        // The machine gun: the carbine's round out of a heavier gun, its bolt running home and the belt pulled on with every shot.
        saw() {
            const o = sndNew(400);
            sndBlast(o, 0.52 * sndVary(0.08), 1.6, 0); sndBlast(o, 2.2, 0.75, 0.35); sndThump(o, 190 * sndVary(0.05), 54, 130, 1.35, 0.2); sndHiss(o, 240, 3000, 56, 1.8, 0.1); sndHiss(o, 2600, 10000, 6, 0.8, 0); sndHiss(o, 80, 620, 170, 1, 1);
            sndTock(o, 26, 0.45, 310, 16, 0.8); for (let i = 0; i < 3; i++) sndHiss(o, 2400, 8000, 5, 0.32, 34 + 9 * i + 5 * Math.random());
            return o;
        },
        // The rifles. The long one cracks: the muzzle, the bullet's own wave after it, then the whole tunnel. The .50 is a door slammed on
        // your chest: two blows, the air sucked back, a rumble that rolls away and comes back off the walls, its barrel running home in it.
        bolt() {
            const o = sndNew(900);
            sndBlast(o, 0.5, 1.7, 0); sndBlast(o, 2.6, 0.9, 0.4); sndThump(o, 190, 48, 260, 1.25, 0.3); sndHiss(o, 260, 3400, 90, 2, 0.1); sndHiss(o, 2600, 10000, 10, 1.2, 0); sndHiss(o, 80, 640, 420, 1, 2);
            sndBlast(o, 0.22, -0.7, 5.5); sndHiss(o, 3000, 11000, 16, 0.55, 5.5); sndBlast(o, 1.2, -0.4, 13 * sndVary(0.1)); sndBlast(o, 1.5, 0.28, 24 * sndVary(0.1));
            return o;
        },
        lynx() {
            const o = sndNew(2300);
            sndBlast(o, 0.6, 2.4, 0); sndBlast(o, 3.4, 2.4, 0.4); sndBlast(o, 9.5, 1.5, 1.4); sndThump(o, 128, 27, 560, 2.7, 0.4); sndThump(o, 60, 23, 950, 1.7, 7); sndHiss(o, 130, 2600, 230, 3.2, 0.1); sndHiss(o, 2200, 11000, 20, 1.7, 0); sndHiss(o, 38, 360, 1300, 2.6, 3);
            sndBlast(o, 1.8, -0.9, 9.5 * sndVary(0.1)); sndBlast(o, 2.4, 0.7, 18 * sndVary(0.1)); sndBlast(o, 3.2, -0.45, 33 * sndVary(0.1));
            [[142, 0.62], [318, 0.34], [560, 0.18]].forEach(([t, a]) => { t *= sndVary(0.08); sndHiss(o, 60, 900 - t, 460, 1.9 * a, t, true); sndThump(o, 78, 30, 380, 0.9 * a, t + 20); });
            sndClank(o, 0.26, 88, 0.4, 46); sndPush(o, 3, 0.45, 88); sndClank(o, 0.4, 246 * sndVary(0.04), 0.46, 54); sndPush(o, 2.4, 0.55, 246);
            const top = o.reduce((m, v) => Math.max(m, Math.abs(v)), 0); if (top > 5.5) for (let i = 0; i < o.length; i++) o[i] *= 5.5 / top;    // chance makes one in twelve louder than all else allows
            return o;
        },
        // A gun lifted off the bench, or brought up from its sling. A breath: 1 in, less let go, between them let go because you had to.
        pick() { const o = sndNew(420); sndTock(o, 0, 0.8, 260, 22, 0.4); sndThump(o, 170, 90, 60, 0.4, 0); sndHiss(o, 300, 2000, 200, 0.6, 50, true); sndTock(o, 250 * sndVary(0.1), 0.6, 380, 14, 0.5); return o; },
        breath(k) { const o = sndNew(k > 0.9 ? 520 : 760), n = k > 0.9 ? 460 : k > 0.5 ? 720 : 520; sndHiss(o, k > 0.9 ? 900 : 500, k > 0.9 ? 3600 : 2300, n, k > 0.5 ? 0.9 : 0.55, 0, true); return o; },
        // The case on the concrete, off to the right, a few bounces. A rifle's is bigger and lower.
        brass(k) { const o = sndNew(k > 0.5 ? 520 : 900), p = sndVary(0.08) * (k > 0.5 ? 1 : 0.56), z = k > 0.5 ? 1 : 1.5; [0, 118, 201, 256, 292].map(t => t * z).forEach((t, i) => { const a = Math.pow(0.62, i) * sndVary(0.25); sndRings(o, [[4820, 74, 0.4], [7350, 48, 0.3], [9900, 30, 0.2], [2900, 26, 0.1]], a, t * sndVary(0.05), p); sndPush(o, 0.12, 0.3 * a, t); }); return o; },
        // What a bullet meets: a painted board (and the head's steel plate), plywood, metal, concrete.
        board(k) { const o = sndNew(k > 0.9 ? 700 : 300); sndPush(o, 0.5, 0.8, 0); sndRings(o, RG_WOOD, 1.1, 0, 1.25); sndHiss(o, 900, 6000, 14, 0.7, 0); if (k > 0.9) sndRings(o, [[1244, 520, 0.2], [2489, 360, 0.24], [3380, 260, 0.13], [5230, 150, 0.08]], 1, 0.6); return o; },
        ply() { const o = sndNew(280); sndPush(o, 1, 0.75, 0); sndRings(o, RG_WOOD, 1.2, 0); sndHiss(o, 400, 2800, 26, 0.8, 0); sndHiss(o, 1200, 5000, 90, 0.12, 18); return o; },
        // Metal: a car's thin side, a container's wall, a barrel with fuel in it.
        sheet: () => sndHole(260, [sndPanel(210, 800, 9, 0.10, 0.1), 0.10], [sndPanel(900, 7600, 54, 0.013, 0.05), 0.085], 0.62, 0.42),
        wall: () => sndHole(380, [sndPanel(150, 640, 12, 0.060, 0.1), 0.105], [sndPanel(700, 6000, 56, 0.011, 0.12), 0.085], 0.52, 0.30),
        drum: () => sndHole(260, [sndPanel(170, 620, 11, 0.080, 0.1), 0.13], [sndPanel(760, 6000, 44, 0.022, 0.15), 0.085], 0.56, 0.18),
        stone(k) {
            const o = sndNew(460); sndPush(o, 0.25, 0.9, 0); sndHiss(o, 1200, 9000, 16, 1.3, 0); sndHiss(o, 700, 4000, 120, 0.2, 10);
            // One in a few sings off across the hall.
            if (k > 0.7) { const r = sndS.ac.sampleRate, n = 0.36 * r; for (let i = 0, p = 0; i < n; i++) { const t = i / n; p += 6.2832 * (3300 - 1900 * t + 60 * Math.sin(80 * t)) / r; o[i + 300] += 0.16 * Math.sin(p) * Math.pow(1 - t, 2) * Math.min(1, t * 20); } }
            return o;
        },
        // A board swinging up on its spring, or knocked flat.
        popup() { const o = sndNew(300); sndHiss(o, 500, 3600, 90, 0.4, 0, true); sndRings(o, RG_WOOD, 0.8, 92, 0.9); sndClank(o, 0.22, 92, 0.6, 30); return o; },
        // Boots on concrete, walking to running.
        step(k) { const o = sndNew(150); sndThump(o, 120, 58, 60, 0.9, 0); sndHiss(o, 200, 1500, 44, 0.6 + 0.5 * k, 1); sndHiss(o, 700, 3200, 46, 0.2 * k, 26); return o; },
        // Off your feet: the push off, boots coming down, a hand on the wall and over it (k: 1 a drum), a roll right over. The knife: out
        // and across, then what it meets (1 a board, 0 steel, between them a wall).
        jump() { const o = sndNew(240); sndHiss(o, 260, 1700, 60, 0.7, 0); sndThump(o, 110, 62, 50, 0.6, 0); sndHiss(o, 900, 4200, 150, 0.3, 40, true); return o; },
        land(k) { const o = sndNew(300); [0, 24 * sndVary(0.3)].forEach((t, i) => { sndThump(o, 134, 46, 90 + 40 * k, (0.7 + 0.6 * k) * (i ? 0.7 : 1), t); sndHiss(o, 200, 1900, 60, 0.3 + 0.7 * k, t + 1); }); sndHiss(o, 700, 3400, 100, 0.24, 40, true); return o; },
        vault(k) { const o = sndNew(k > 0.9 ? 700 : 420); sndPush(o, 0.9, 0.8, 0); sndHiss(o, 600, 4000, 16, 0.8, 0); if (k > 0.9) { sndRings(o, sndPanel(140, 600, 12, 0.07, 0.2), 0.15, 0); sndRings(o, sndPanel(700, 4200, 24, 0.03, 0.4), 0.05, 0); } else sndRings(o, RG_WOOD, 0.8, 0, 1.1); sndHiss(o, 700, 3800, 260, 0.4, 50, true); return o; },
        duck() { const o = sndNew(220); sndHiss(o, 450, 3000, 190, 0.8, 0, true); sndHiss(o, 160, 900, 90, 0.4, 70, true); return o; },
        roll() { const o = sndNew(780); sndHiss(o, 420, 3000, 600, 0.55, 0, true); [[90, 0.7], [270, 1], [430, 0.8], [600, 0.7]].forEach(([t, a]) => { sndThump(o, 112, 48, 95, a, t * sndVary(0.08)); sndHiss(o, 160, 1300, 70, 0.6 * a, t); }); return o; },
        swing() { const o = sndNew(420); sndRings(o, [[5150, 130, 0.09], [7720, 90, 0.07], [10300, 50, 0.04]], 1, 26); sndHiss(o, 2600, 9000, 60, 0.35, 10, true); sndHiss(o, 420, 2300, 150, 1.5, 84, true); sndHiss(o, 1900, 8000, 104, 0.9, 112, true); return o; },
        slash(k) { const o = sndNew(420), wood = k > 0.1; sndPush(o, 0.7, 1, 0); sndHiss(o, 1500, 9000, 34, 1.7, 0); sndHiss(o, 700, 5200, 120, 0.7, 6, true); if (wood) { sndThump(o, 210, 82, 70, 0.8, 0); sndRings(o, RG_WOOD, 0.5 + 0.5 * k, 0, 1.12); } else { sndRings(o, sndPanel(1500, 9000, 40, 0.008, 0.1), 0.09, 0); sndHiss(o, 2600, 9000, 90, 0.5, 4, true); } return o; },
        // Hands on a gun: every touch its own sound, played as the hand gets there (rgHands). k: how big and heavy the gun is, 0.1 a pistol, 1 the .50.
        cloth(k) { const o = sndNew(340), n = 200 + 90 * Math.random(); k = 0.3 + 0.7 * k; sndHiss(o, 260, 1500, n, 0.8 * k, 0, true); sndHiss(o, 700, 2600, n * 0.6, 0.35 * k, n * 0.35, true); return o; },
        grasp() { const o = sndNew(160); sndTock(o, 0, 0.55, 190, 22, 0.15); sndHiss(o, 240, 1500, 60, 0.6, 2); sndHiss(o, 600, 2200, 70, 0.25, 40, true); return o; },
        catch(k) { const o = sndNew(130), f = 760 - 330 * k; sndTock(o, 0, 0.5, f, 7, 0.7); sndTock(o, 26 * sndVary(0.2), 0.8, f * 0.72, 10, 0.5); return o; },
        // Out of the well: plastic along steel, hollow; the last lip lets go.
        magout(k) { const o = sndNew(330), n = (110 + 90 * k) * sndVary(0.1); sndRub(o, 0, n, 0.7, 520 - 200 * k, 26); sndTock(o, n * 0.92, 0.8, 330 - 150 * k, 26 + 16 * k, 0.25); sndHiss(o, 300, 1700, 70, 0.3, n, true); return o; },
        magfall(k) { const o = sndNew(620), f = 300 - 90 * k; [[0, 1], [92, 0.5], [148, 0.32], [183, 0.18]].forEach(([t, a]) => { t *= sndVary(0.1); sndTock(o, t, a, f * sndVary(0.12), 24, 0.45); sndHiss(o, 250, 1500, 26, 0.4 * a, t); }); return o; },
        // Into the well: found, slid up, then home against the catch with the palm behind it.
        magwell(k) { const o = sndNew(260); sndTock(o, 0, 0.7, 420 - 160 * k, 14, 0.5); sndTock(o, 34 * sndVary(0.3), 0.35, 520 - 200 * k, 9, 0.4); sndRub(o, 20, 120 + 60 * k, 0.55, 440 - 170 * k, 28); return o; },
        magin(k) { const o = sndNew(300 + 120 * k), f = 270 - 130 * k; sndTock(o, 0, 0.6, f * 1.9, 9, 0.7); sndTock(o, 7 + 5 * k, 1.25, f, 34 + 26 * k, 0.4); sndThump(o, 170 - 60 * k, 78 - 30 * k, 60 + 50 * k, 0.75, 5); sndHiss(o, 260, 1900, 46, 0.7, 6); sndHiss(o, 500, 2000, 90, 0.2, 60, true); return o; },
        tug(k) { const o = sndNew(180); sndTock(o, 0, 0.6, 350 - 140 * k, 16, 0.35); sndHiss(o, 260, 1400, 90, 0.4, 0, true); return o; },
        // The handle: a spring drawn, a stop; let go, the bolt runs home into its seat.
        rackback(k) { const o = sndNew(360 + 160 * k), n = 95 + 110 * k; sndTock(o, 0, 0.4, 620 - 280 * k, 9, 0.6); sndRub(o, 6, n, 0.75, 700 - 330 * k, 17, 0.12); sndTock(o, n, 1.05, 360 - 180 * k, 20 + 16 * k, 0.7); sndThump(o, 150 - 50 * k, 70, 44 + 40 * k, 0.45, n); return o; },
        rackhome(k) { const o = sndNew(330 + 200 * k), n = 26 + 34 * k; sndRub(o, 0, n, 0.7, 640 - 260 * k, 12, 0.1); sndTock(o, n, 1.4, 330 - 170 * k, 24 + 24 * k, 0.85); sndTock(o, n + 11 + 8 * k, 0.55, 470 - 220 * k, 13, 0.6); sndThump(o, 190 - 80 * k, 74 - 30 * k, 60 + 60 * k, 0.8, n); return o; },
        // A grenade: the pin drawn (a click, the ring's own small tink), the arm coming over with the spoon springing off, and what is left bouncing on stone.
        pin() { const o = sndNew(420); sndTock(o, 0, 0.7, 610, 9, 0.7); sndRub(o, 6, 46, 0.5, 700, 12, 0.1); sndTock(o, 58 * sndVary(0.1), 0.8, 480, 10, 0.8); [74, 131, 205].forEach((t, i) => sndRings(o, [[3150, 46, 0.12], [4870, 34, 0.09], [7100, 20, 0.05]], [1, 0.45, 0.2][i], t * sndVary(0.06))); sndHiss(o, 300, 1700, 90, 0.35, 60, true); return o; },
        spoon() { const o = sndNew(420); sndTock(o, 0, 0.9, 560, 9, 0.65); sndHiss(o, 500, 2600, 40, 0.5, 4, true); [14, 96, 170].forEach((t, i) => sndRings(o, [[2680, 90, 0.14], [4310, 62, 0.1], [6650, 34, 0.05]], [0.9, 0.4, 0.18][i], t * sndVary(0.08), 1.04)); return o; },
        toss(k) { const o = sndNew(560); sndHiss(o, 260, 1700, 170, 1 * k, 0, true); sndHiss(o, 500, 2600, 130, 0.9 * k, 60, true); sndHiss(o, 700, 2100, 190, 0.3 * k, 90, true); sndTock(o, 62, 0.5, 560, 9, 0.6); [92, 168].forEach((t, i) => sndRings(o, [[2680, 90, 0.14], [4310, 62, 0.1], [6650, 34, 0.05]], [0.8, 0.34][i], t * sndVary(0.08), 1.04)); return o; },
        clink(k) { const o = sndNew(260), a = 0.35 + 0.65 * k; [[0, 1], [46 * sndVary(0.25), 0.5], [82 * sndVary(0.2), 0.24]].forEach(([t, v]) => { v *= a; sndTock(o, t, 1.35 * v, 340 * sndVary(0.1), 13, 0.55); sndPush(o, 0.4, 0.5 * v, t); sndHiss(o, 500, 3200, 9, 0.9 * v, t); sndHiss(o, 240, 1500, 34, 0.4 * v, t + 1); }); return o; },
        // The shotgun: a shell off the carrier, laid in the port, thumbed past the catch against the tube's spring; the pump, back and home.
        fetch() { const o = sndNew(150); sndTock(o, 0, 0.5, 520, 12, 0.3); sndHiss(o, 400, 2200, 80, 0.5, 6, true); return o; },
        shellin() { const o = sndNew(230), n = 120 * sndVary(0.12); sndTock(o, 0, 0.75, 430, 13, 0.4); sndRub(o, 14, n, 0.55, 380, 20, 0.16); return o; },
        shellhome() { const o = sndNew(200); sndTock(o, 0, 1, 300, 17, 0.75); sndTock(o, 13 * sndVary(0.3), 0.6, 520, 9, 0.6); sndThump(o, 150, 80, 38, 0.4, 0); sndHiss(o, 300, 1600, 60, 0.28, 16, true); return o; },
        pumpback() { const o = sndNew(330), n = 92 * sndVary(0.08); sndTock(o, 0, 0.6, 400, 12, 0.7); sndRub(o, 4, n, 1, 460, 16, 0.08); sndTock(o, n, 1.5, 225, 28, 0.8); sndThump(o, 170, 74, 62, 0.8, n); return o; },
        pumphome() { const o = sndNew(360), n = 84 * sndVary(0.08); sndRub(o, 0, n, 0.95, 500, 15, 0.08); sndTock(o, n, 1.7, 255, 28, 0.9); sndTock(o, n + 12, 0.7, 410, 14, 0.7); sndThump(o, 200, 80, 66, 0.9, n); return o; },
        hull() { const o = sndNew(420); [[0, 1], [104, 0.5], [171, 0.28], [214, 0.15]].forEach(([t, a]) => { t *= sndVary(0.1); sndTock(o, t, a, 640 * sndVary(0.1), 17, 0.35); sndRing(o, 2300 * sndVary(0.05), 22, 0.1 * a, t); }); return o; },
        // The bolt by hand: up, back, a round pressed in, home, down.
        boltup() { const o = sndNew(170); sndTock(o, 0, 0.7, 430, 12, 0.7); sndTock(o, 42 * sndVary(0.15), 0.9, 330, 16, 0.6); return o; },
        boltback() { const o = sndNew(290), n = 100 * sndVary(0.1); sndRub(o, 0, n, 0.8, 560, 14, 0.06); sndTock(o, n, 1.25, 250, 24, 0.75); sndThump(o, 150, 76, 46, 0.5, n); return o; },
        press() { const o = sndNew(210); sndTock(o, 0, 0.55, 560, 9, 0.6); sndRub(o, 6, 62, 0.35, 420, 18, 0.18); sndTock(o, 74 * sndVary(0.15), 1, 340, 15, 0.7); sndHiss(o, 300, 1500, 60, 0.25, 80, true); return o; },
        bolthome() { const o = sndNew(300), n = 104 * sndVary(0.1); sndRub(o, 0, n, 0.75, 600, 14, 0.06); sndTock(o, n, 1.3, 270, 24, 0.8); sndThump(o, 170, 80, 50, 0.55, n); return o; },
        boltdown() { const o = sndNew(170); sndTock(o, 0, 0.5, 520, 10, 0.6); sndTock(o, 36 * sndVary(0.15), 1.1, 290, 20, 0.75); return o; },
        dry() { const o = sndNew(90); sndTock(o, 0, 1, 620, 9, 0.9); return o; },
        // The shot timer: a piezo's beep, long for the start and the end.
        timer(k) { const ms = k > 0.9 ? 420 : 110, o = sndNew(ms + 20), r = sndS.ac.sampleRate, n = ms / 1000 * r; for (let i = 0; i < n; i++) { const a = Math.min(1, i / 90, (n - i) / 200), p = 6.2832 * 2080 * i / r; o[i] = a * (0.5 * Math.sin(p) + 0.2 * Math.sin(3 * p) + 0.09 * Math.sin(5 * p)); } return o; },
        nope() { const o = sndNew(420), r = sndS.ac.sampleRate, n = 0.36 * r; for (let i = 0; i < n; i++) { const p = 6.2832 * 138 * i / r; o[i] = Math.min(1, i / 200, (n - i) / 600) * (0.4 * Math.sin(p) + 0.26 * Math.sin(2.02 * p) + 0.22 * Math.sin(3 * p) + 0.13 * Math.sin(5.03 * p)); } return o; },
        // The bell on the wall: struck once for each medal's step.
        bell(k) { const o = sndNew(2600), n = Math.max(1, Math.round(k * 3)); for (let i = 0; i < n; i++) { sndPush(o, 0.5, 0.4, i * 260); sndRings(o, [[587, 2200, 0.3], [1180, 1500, 0.26], [1764, 1000, 0.18], [2950, 600, 0.12], [4400, 260, 0.08]], 0.9, i * 260, 1 + i * 0.122); } return o; }
    });
    Object.assign(SND_LEVEL, { pistol: [1.05, 0.8], eagle: [1.18, 0.9], smg: [0.8, 0.55], shotgun: [1.15, 0.9], rifle: [0.92, 0.7], saw: [0.95, 0.7], bolt: [1.1, 0.95], lynx: [1.45, 1], pick: [0.24, 0.4], breath: [0.07, 0.1], brass: [0.05, 0.5], board: [0.5, 0.6], ply: [0.4, 0.6], drum: [0.46, 0.35], sheet: [0.48, 0.35], wall: [0.5, 0.45], stone: [0.34, 0.7], popup: [0.3, 0.6], step: [0.16, 0.45], jump: [0.17, 0.4], land: [0.13, 0.5], vault: [0.26, 0.5], duck: [0.1, 0.3], roll: [0.19, 0.45], swing: [0.2, 0.3], slash: [0.34, 0.6], cloth: [0.10, 0.25], grasp: [0.13, 0.25], catch: [0.16, 0.25], magout: [0.19, 0.25], magfall: [0.16, 0.5], magwell: [0.19, 0.25], magin: [0.22, 0.3], tug: [0.14, 0.2], rackback: [0.20, 0.3], rackhome: [0.20, 0.35], pin: [0.24, 0.3], spoon: [0.27, 0.35], toss: [0.26, 0.3], clink: [0.36, 0.55], fetch: [0.14, 0.2], shellin: [0.18, 0.25], shellhome: [0.19, 0.3], pumpback: [0.24, 0.4], pumphome: [0.24, 0.45], hull: [0.12, 0.5], boltup: [0.19, 0.3], boltback: [0.22, 0.35], press: [0.19, 0.25], bolthome: [0.22, 0.35], boltdown: [0.20, 0.3], dry: [0.2, 0.3], timer: [0.13, 0.8], nope: [0.26, 0.6], bell: [0.26, 0.9] });
    Object.assign(SND_KEEP, { clink: 4, smg: 6, rifle: 6, saw: 6, lynx: 3, brass: 5, step: 5, sheet: 6, wall: 5, drum: 5 });
    SND_LOOPS.range = rgHall; SND_LOOPS.tunnel = () => rgHall(true);
    SND_ROOMS.tunnel = { size: [15, 118, 6], low: 2.9, high: 1.1, wet: 0.85 };
    // The hall, 24 s: air in the ducts, a lamp's hum, other lanes a wall away, and somebody's radio on a shelf: a slow synth
    // bass, a drum machine, three chords. The tunnel (bare) has only the air, stronger, and water dripping somewhere down it.
    async function rgHall(bare) {
        const { ac, secs, rnd, node, note, out } = sndStage(24, 77, 0.5), beat = 0.5;
        const air = ac.createBuffer(1, 5 * ac.sampleRate, ac.sampleRate), d = air.getChannelData(0), n = d.length, e = 8000; for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1; for (let i = 0; i < e; i++) d[i] = d[i] * i / e + d[n - e + i] * (1 - i / e);
        const blow = (type, f, q, a) => { const s = ac.createBufferSource(); s.buffer = air; s.loop = true; s.loopEnd = (n - e) / ac.sampleRate; s.connect(node('createBiquadFilter', { type, frequency: f, Q: q }, node('createGain', { gain: a }, out))); s.start(); };
        blow('lowpass', bare ? 130 : 170, 0.5, bare ? 0.34 : 0.2); blow('bandpass', bare ? 300 : 420, 0.6, bare ? 0.06 : 0.035); [100, 200, 300].forEach((f, i) => { const o = node('createOscillator', { frequency: f }, node('createGain', { gain: [0.012, 0.008, 0.004][i] }, out)); o.start(); });
        await new Promise(r => setTimeout(r, 15));
        if (bare) { [1.3, 4.9, 5.35, 9.8, 13.1, 16.4, 16.9, 21.2].forEach((t, i) => { const p = node('createStereoPanner', { pan: i % 2 ? 0.5 : -0.4 }, out); [0, 0.21, 0.43].forEach((d, j) => note('sine', 1500 + 240 * (i % 3), t + d, 0.11, 0.05 / (1 + 2 * j), p, 2300 + 200 * (i % 3))); }); return ac.startRendering(); }
        // Next door: a string of shots, all low end and echo.
        const wall = node('createBiquadFilter', { type: 'lowpass', frequency: 330 }, node('createStereoPanner', { pan: 0.55 }, out));
        [2.1, 2.5, 2.95, 9.4, 9.75, 10.2, 10.5, 17.3, 18.1, 18.4].forEach(t => { note('sine', 120, t, 0.28, 0.32, wall, 46); note('triangle', 82, t + 0.05, 0.5, 0.1, wall, 40); });
        // The radio: a small speaker, so no lows and no highs.
        const tin = node('createBiquadFilter', { type: 'highpass', frequency: 260 }, node('createBiquadFilter', { type: 'lowpass', frequency: 2600 }, node('createStereoPanner', { pan: -0.6 }, node('createGain', { gain: 0.46 }, out))));
        const bars = [[0, [0, 3, 7]], [0, [0, 3, 7]], [-4, [0, 4, 7]], [-2, [0, 4, 7]]], hz = s => 110 * Math.pow(2, s / 12);
        for (let b = 0; b < secs / (4 * beat); b++) {
            const [root, chord] = bars[b % 4], t0 = b * 4 * beat;
            for (let i = 0; i < 8; i++) note('sawtooth', hz(root + (i % 4 === 3 ? 12 : 0)), t0 + i * beat / 2, 0.2, 0.2, tin);
            chord.forEach(c => note('sawtooth', hz(root + c + 24), t0, 4 * beat, 0.03, tin)); if (b % 2) [12, 10, 7].forEach((c, i) => note('square', hz(root + c + 24), t0 + (2 + i * 0.75) * beat, 0.4, 0.045, tin));
            for (let q = 0; q < 4; q++) { note('sine', 150, t0 + q * beat, 0.14, q % 2 ? 0 : 0.5, tin, 55); const s = ac.createBufferSource(), g = node('createGain', { gain: 0 }, tin), at = t0 + q * beat, len = q % 2 ? 0.16 : 0.04; s.buffer = air; s.connect(g); g.gain.setValueAtTime(q % 2 ? 0.34 : 0.1, at); g.gain.exponentialRampToValueAtTime(0.001, at + len); s.start(at, rnd() * 3, len + 0.02); }
            await new Promise(r => setTimeout(r, 5));
        }
        return ac.startRendering();
    }
