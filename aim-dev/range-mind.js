    // ═══════════════════════════════════════════════════════════════════
    // SHOOTING RANGE — PLAYERS WHO ARE NO PERSONS (what goes on in a bot's head; range-bots.js plays with them, mp-server/'s tests too)
    // ═══════════════════════════════════════════════════════════════════
    // In Team Deathmatch they go there and back by the three ways, wait beside something and watch, shoot at sight with a human's delay and error, reload behind cover, throw a grenade now and then.
    // They see what is on the screen, nothing through a wall, and hear shots, and steps that are near. They pick up what lies on their way and go for a supply box.
    // Nothing here reaches for the game's own names: X brings the rules (rules.js, or a tab's).
    //   const think = rqMind(X, () => ({ p, m }), seed, skill)   p: the player as rgStep has him
    //   const inp = think(dt)                                    turns p.yaw and p.pitch as a mouse would, answers what is pressed
    //   think.hear(seat, k)                                      somebody made a noise: k as in the events (shot, step …)
    //   rqFetch(X, p, m, quiet)                                  what it goes for when its bag runs low: null or { x, y, box, near, id }; quiet: nobody is after it just now
    //   rqLoot, rqHurt, rqBusy, rqBest                           out of a box; time for a healing pack; putting one on; the special gun for that distance
    const rqRnd = s => () => (s = (s * 48271) % 2147483647) / 2147483647;
    const rqFar = (l, p) => Math.hypot(l.x - p.x, l.y - p.y);
    function rqFetch(X, p, m, quiet) {
        if (!p.bag || p.state !== 'up') return null; const need = X.rlNeed(p), room = p.arms.some(a => !X.RG_GUNS[a].nade && (p.bag[a] || 0) < 0.8 * X.RG_GUNS[a].keep), sore = !!p.kits && p.kits.n < 3 && (p.hp < 70 || !p.kits.n); if (!room && !sore) return null; let best = null, cost = 1e9;
        for (const l of m.loot || []) {
            if (l.kind === 'pile') continue;
            const K = X.RL_KINDS[l.kind], d = rqFar(l, p); if (l.done !== undefined || X.rlHad(l, p) || (K.box && X.rlHigh(l) > 4) || (l.kind === 'cache' && m.kind === 'teams') || (l.z || 0) > p.z + 0.6 || !(l.kind === 'med' ? sore : room)) continue;
            // A bag on the way is always taken; further off only when it is quiet or needed; a box in a break, or when little is left.
            if (K.box ? !(m.calm > 0 || need > 0.35 || (quiet && need > 0.1) || m.kind === 'teams') : d > (need > 0.5 || (l.kind === 'med' && p.hp < 50) ? 16 : quiet ? 9 : 3.5)) continue; if (d < cost) { cost = d; best = l; }
        }
        return best && { x: best.x, y: best.y, box: !!X.RL_KINDS[best.kind].box, near: rqFar(best, p) < (X.RL_KINDS[best.kind].box ? 1.35 : 0.5), id: best.id };
    }
    // All it can use out of the box beside it, and a special gun if it has none. ask(op): how it does something with its inventory.
    const rqLoot = (X, p, id, ask) => { ask(['open']); ask(['all']); if (!p.arms.some(a => ['saw', 'bolt', 'lynx'].includes(a))) ask(['take', id, 'gun', 'saw']); ask(['shut']); };
    const rqHurt = (p, quiet) => !!p.kits && p.kits.n > 0 && !p.mend && quiet && p.hp < 55;
    const rqBusy = p => !!p.mend;
    const rqBest = (X, p, d) => p.arms.find(a => (a === 'saw' ? d > 3 : (a === 'bolt' || a === 'lynx') && d > 9) && X.rgRounds(p, a) > 0);

    // off: degrees the aim is out; react: s until he reacts to what he sees; turn: radians a second; heads: how often he goes for the head; hold: how often he waits at a corner, wait: how long at most;
    // cover: how often a hit sends him behind something; chase: how often he goes after one who is out of sight again, else he watches the place; burn: s left of a grenade's fuse when he throws it.
    const RQ_SKILL = { fair: { off: 2.1, react: 0.42, turn: 6, heads: 0.1, hold: 0.85, wait: 6, cover: 0.55, chase: 0.45, burn: 3 }, good: { off: 1.15, react: 0.28, turn: 9, heads: 0.25, hold: 0.7, wait: 4, cover: 0.5, chase: 0.55, burn: 2.6 }, best: { off: 0.6, react: 0.2, turn: 14, heads: 0.5, hold: 0.5, wait: 3, cover: 0.4, chase: 0.7, burn: 2.2 } };
    function rqMind(X, get, seed, skill = 'fair') {
        const K = RQ_SKILL[skill], q = rqRnd(7001 + 97 * seed), B = { t: 0, way: null, to: null, plan: [], foe: null, seen: new Map(), heard: new Map(), steps: new Map(), till: 0, eye: 0, low: false, err: [0, 0], slow: 0, side: 1, turnAt: 0, hide: null, nade: 0, held: false, lane: 0, life: -1, wait: 0, look: 0, stuck: 0 }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
        B.ask = X.rnAsk || (op => { const { p, m } = get(); X.rlDo(m, p, op); });
        const think = dt => {
            const inp = { f: 0, s: 0 }, { p, m } = get(); if (!p || !m) return inp; B.t += dt; const t = B.t, w = m.w;
            if (!B.way) B.way = X.rmWays(w); if (p.state !== 'up' || p.over) { if (p.state === 'dead' && B.life !== 0) { B.life = 0; inp.arm = Math.floor(q() * 3); Object.assign(B, { foe: null, plan: [], hide: null, nade: 0, till: 0 }); B.seen.clear(); } return inp; } if (!B.life) { B.life = 1; B.plan = []; B.lane = Math.floor(q() * 3); } B.hit = p.hp < (B.hp || 0) - 1; B.hp = p.hp;
            const eye = [p.x, p.y, X.rgEye(p)], far = (a, b) => Math.hypot(a - p.x, b - p.y), they = m.players.filter(o => o.side !== p.side && o.state === 'up');
            // Who is in sight: a few looks a second; to the side only up close.
            they.forEach((o, i) => { let s = B.seen.get(o.seat); if (!s) B.seen.set(o.seat, s = { at: -9, since: -1, on: false, next: 0, x: 0, y: 0 }); if (t < s.next) return; s.next = t + 0.09 + 0.03 * q(); const d = far(o.x, o.y), a = Math.abs(wrap(Math.atan2(o.x - p.x, o.y - p.y) - p.yaw)), h = (o.z || 0) + 1.55 - 0.55 * (o.duck || 0), on = (a < 1.15 || d < 2.5 || (B.heard.get(o.seat) || -9) > t - 0.7) && (X.rmClear(w, eye, [o.x, o.y, h]) || X.rmClear(w, eye, [o.x, o.y, h - 0.45])); if (on && !s.on) s.since = t; s.on = on; if (on) Object.assign(s, { at: t, x: o.x, y: o.y }); });
            B.seen.forEach((s, seat) => { if (!they.some(o => o.seat === seat)) B.seen.delete(seat); }); const see = o => B.seen.get(o.seat) || { at: -9, since: -1 };
            const vis = they.filter(o => see(o).on).sort((a, b) => far(a.x, a.y) - far(b.x, b.y)); if (!B.foe || !vis.includes(B.foe) || (vis[0] !== B.foe && far(vis[0].x, vis[0].y) < 0.5 * far(B.foe.x, B.foe.y))) { const was = B.foe; B.foe = vis[0] || null; if (B.foe && B.foe !== was) { B.err = [(q() - 0.5) * 5, (q() - 0.5) * 3]; B.head = q() < K.heads; B.quick = K.react * (0.75 + 0.7 * q()); } }
            const turn = (yaw, pitch, rate) => { const dy = wrap(yaw - p.yaw), dp = pitch - p.pitch, k = 1 - Math.exp(-13 * dt), most = rate * dt; p.yaw += Math.max(-most, Math.min(most, dy * k)); p.pitch = Math.max(-1.3, Math.min(1.3, p.pitch + Math.max(-most, Math.min(most, dp * k)))); return Math.hypot(dy, dp); };
            // On foot to somewhere, by the floor's own way; look: where he looks meanwhile, else ahead.
            const walk = (x, y, run, look) => { if (!B.to || Math.hypot(B.to[0] - x, B.to[1] - y) > 0.7 || t > B.to[2]) { B.to = [x, y, t + 1.5]; B.way.flood(x, y); } const g = B.way.down(p.x, p.y) || [x - p.x, y - p.y], a = Math.atan2(g[0], g[1]); if (!look) turn(a + 0.25 * Math.sin(t * 1.3 + seed), -0.02, 0.8 * K.turn); const r = wrap(a - p.yaw), f = Math.cos(r), s = Math.sin(r); inp.f = f > 0.38 ? 1 : f < -0.38 ? -1 : 0; inp.s = s > 0.38 ? 1 : s < -0.38 ? -1 : 0; inp.run = run && inp.f > 0; B.stuck = Math.hypot(p.vx, p.vy) < 0.8 ? B.stuck + dt : 0; if (B.stuck > 0.2) { inp.jump = true; inp.f = 1; if (B.stuck > 1.2) { B.stuck = 0; B.plan = []; B.to = null; } } };
            const last = [...B.seen.entries()].filter(([, s]) => !s.on && t - s.at < 6).sort((a, b) => b[1].at - a[1].at)[0], sp = p.arms.indexOf(rqBest(X, p, 12)), one = sp >= 0 ? sp : X.rgRounds(p, p.arms[0]) > 0 || !p.arms[1] ? 0 : 1, main = p.arms[one], low = p.gun.nade ? false : p.ammo < 0.34 * p.gun.mag && p.bag[p.arm] > 0, f = B.foe;
            // The grenade: at where he was seen last, when he has gone behind something.
            if (B.nade) { const [x, y, z] = B.nade; if (f && far(f.x, f.y) < 5 || !p.nades.n && !p.toss) { B.nade = 0; if (p.gun.nade && !p.toss) inp.arm = one; } else if (!p.gun.nade) { if (t > B.nadeAt) { inp.nade = true; B.nadeAt = t + 0.6; } if (t > B.nadeTill) B.nade = 0; } else { const d = far(x, y), on = turn(Math.atan2(x - p.x, y - p.y), Math.atan2(z - eye[2], d), K.turn) < 0.12; inp.fire = !(p.toss && p.toss.k === 'hold' && on && p.toss.t > 0.12 && (f || (p.toss.cook > 0 && p.toss.cook <= K.burn))); if (p.toss && p.toss.k === 'hold' && !p.toss.live) inp.reload = true; inp.duck = !f; if (p.toss && p.toss.k === 'next') B.nade = 0; return inp; } }
            else if (p.nades.n && !f && last && t - last[1].at > 0.7 && t - last[1].at < 2.5 && !p.reload && q() < 0.012) { const d = far(last[1].x, last[1].y), u = (last[1].x - p.x) / d, v = (last[1].y - p.y) / d; if (d > 7 && d < 22 && X.rmClear(w, eye, [p.x + 4 * u, p.y + 4 * v, eye[2] + 0.9])) { B.nade = [last[1].x, last[1].y, 0.1]; B.nadeAt = t; B.nadeTill = t + 4; } }
            if (f) {
                const d = far(f.x, f.y), s = see(f), body = X.rvBody(f), part = body.find(b => b[7] === (B.head ? 2 : 1)) || body[0], g = [0, 1, 2].map(i => (part[i] + part[i + 3]) / 2), v = g.map((a, i) => a - eye[i]), l = Math.hypot(...v), ready = t - s.since > B.quick;
                // The aim wanders, less the longer he follows; he has the kick under control.
                const calm = Math.exp(-dt / 0.32); B.err = B.err.map(e => e * calm + (q() - 0.5) * 2 * K.off * Math.sqrt(1 - calm * calm) * 1.7); const lead = 0.5 * K.react * 0.35, e = Math.PI / 180, on = turn(Math.atan2(v[0] + (f.vx || 0) * lead, v[1] + (f.vy || 0) * lead) + B.err[0] * e, Math.asin(Math.max(-1, Math.min(1, v[2] / l))) + 0.7 * B.err[1] * e, ready ? K.turn : 0.5 * K.turn);
                inp.ads = d > 7 && !p.gun.nade && !p.reload; const hurt = p.hp < 45, close = p.arm === 'shotgun', wide = Math.max(0.03, 0.34 / l); if (p.gun.nade) inp.arm = one; else if (ready && on < (p.gun.auto ? 2.2 : 1.4) * wide + 0.02 && !(close && d > 11)) { if (p.gun.auto) inp.fire = true; else if (t > B.wait && !p.cool) { inp.trig = true; B.wait = t + (p.arm === 'pistol' ? 0.13 + 0.09 * q() : 0.05); } } if (!p.ammo && !p.gun.nade && p.arm === main && d < 14 && !p.load) inp.arm = 1;
                if (d < 1.7 && q() < 0.12) inp.melee = true; if (!B.hide && ((hurt && (f.hp === undefined || f.hp > p.hp) && q() < 0.05) || (B.hit && q() < K.cover * (d > 6 ? 1 : 0.35)))) B.hide = cover(p, f);
                if (B.hide) { walk(B.hide[0], B.hide[1], false, true); if (far(...B.hide) < 0.5) B.hide = null; } else { if (t > B.turnAt) { B.side = q() < 0.5 ? -1 : 1; B.turnAt = t + 0.35 + 0.8 * q(); B.duck = d > 6 && q() < 0.18; } inp.s = B.side; inp.f = close ? (d > 4 ? 1 : 0) : d < 4 ? -1 : d > 24 ? 1 : 0; inp.duck = B.duck && !inp.f; if (inp.duck) inp.s = 0; if (d < 9 && q() < 0.002) inp.roll = true; if (d < 12 && q() < 0.003) inp.jump = true; } return inp;
            }
            // Nobody there: the gun first, behind something if somebody may come.
            if (p.gun.nade || p.arm !== main) { if (!p.toss && !p.reload && t > (B.swap || 0)) { inp.arm = one; B.swap = t + 0.7; } } else if (low && !p.reload && (!last || t - last[1].at > 0.6)) inp.reload = true;
            if (B.hide || (p.hp < 50 && last && t - last[1].at < 3) || (p.reload && last && t - last[1].at < 2)) { if (!B.hide && last) B.hide = cover(p, last[1]); if (B.hide) { if (far(...B.hide) > 0.5) { walk(...B.hide, true); return inp; } if (last) turn(Math.atan2(last[1].x - p.x, last[1].y - p.y), 0, K.turn); inp.duck = true; if (p.hp > 75 && !p.reload) B.hide = null; return inp; } }
            if (rqBusy(p)) return inp; if (rqHurt(p, !last || t - last[1].at > 2)) { inp.heal = true; return inp; }
            // What lies near by, or a box: there, and E held.
            const want = !(last && t - last[1].at < 1.5) && !p.toss && rqFetch(X, p, m, true); if (want) { if (!want.near) { walk(want.x, want.y, true); return inp; } if (want.box) { if (B.ask && B.boxed !== want.id) { B.boxed = want.id; rqLoot(X, p, want.id, B.ask); } turn(p.yaw + 0.6 * Math.sin(1.7 * t), 0, 0.4 * K.turn); return inp; } }
            // After him, if he was here a moment ago; else along a lane to the other end, a halt now and then.
            const noise = [...[...B.steps].map(e => [...e, 0.7]), ...[...B.heard].map(e => [...e, 0.35])].filter(([s, at]) => t - at < 3 && they.some(o => o.seat === s)).sort((a, b) => b[1] - a[1])[0]; if (last && t - last[1].at < 4 && B.judged !== last[1].since) { B.judged = last[1].since; if (q() < K.chase && far(last[1].x, last[1].y) < 20) { B.plan = [[last[1].x, last[1].y]]; B.plan.kind = 'hunt'; B.till = 0; } else { const h = 1.5 + 2.5 * q(); B.plan = [[p.x, p.y, h]]; B.plan.kind = 'watch'; B.till = t + h; B.eye = Math.atan2(last[1].x - p.x, last[1].y - p.y); B.low = q() < 0.4; } } else if (noise && !B.plan.kind && t > (B.ear || 0) && (B.ear = t + 5) && q() < noise[2]) { const o = they.find(o => o.seat === noise[0]); B.plan = [[o.x + 3 * (q() - 0.5), o.y + 3 * (q() - 0.5)]]; B.plan.kind = 'noise'; B.till = 0; }
            if (!B.plan.length) B.plan = route(p, m); const [x, y, halt] = B.plan[0]; if (far(x, y) < 1.3) { if (halt && !B.till) { B.till = t + halt; B.eye = lookout(p, w); B.low = q() < 0.3; } if (halt && t < B.till) { turn(B.eye + 0.3 * Math.sin(1.1 * t + seed), 0, 0.5 * K.turn); inp.duck = B.low; return inp; } B.till = 0; const kind = B.plan.kind; B.plan.shift(); B.plan.kind = kind; if (!B.plan.length) B.plan.kind = ''; } else walk(x, y, !p.reload && !B.plan[0][3]); return inp;
        };
        const open = (x, y) => { const W = B.way, i = W.at(x, y); return W.shut[i] === 0; };
        // Somewhere near that he cannot see: the closest of a few tries.
        const cover = (p, o) => { const { m } = get(); let best = null, d0 = 9; for (let i = 0; i < 26; i++) { const a = 6.283 * q(), r = 1 + 6 * q(), x = p.x + r * Math.cos(a), y = p.y + r * Math.sin(a); if (r > d0 || x < 1 || y < 1 || x > m.w.W - 1 || y > m.w.H - 1 || !open(x, y) || X.rmClear(m.w, [o.x, o.y, 1.55], [x, y, 0.9])) continue; best = [x, y]; d0 = r; } return best; };
        // An open place near (x, y); snug: with something to stand beside, if there is.
        const near = (x, y, w, snug) => {
            let best = null, most = -1; for (let i = 0; i < 60 && (!best || (snug && i < 16)); i++) { const a = 6.283 * q(), r = snug && i < 16 ? 3.5 * q() : 0.12 * i, X0 = x + r * Math.cos(a), Y0 = y + r * Math.sin(a); if (!(X0 > 0.6 && Y0 > 0.6 && X0 < w.W - 0.6 && Y0 < w.H - 0.6 && open(X0, Y0))) continue; let n = 0; if (snug) for (let k = 0; k < 8; k++) if (w.top(X0 + 0.8 * Math.cos(k * 0.785), Y0 + 0.8 * Math.sin(k * 0.785)) > 0.8) n++; if (n > most && n < 6) { most = n; best = [X0, Y0]; } }
            return best || [x, y];
        };
        // Where to look from a corner: the way to their end that he can see down farthest.
        const lookout = (p, w) => { const to = p.side === 'red' ? 1.57 : -1.57, e = [p.x, p.y, 1.5]; let best = to, most = 0; for (let i = 0; i < 11; i++) { const a = to + (i / 10 - 0.5) * 2.8; let d = 0; for (const r of [4, 8, 12, 17, 23, 30]) { if (!X.rmClear(w, e, [p.x + r * Math.sin(a), p.y + r * Math.cos(a), 1.5])) break; d = r; } d += q(); if (d > most) { most = d; best = a; } } return best; };
        // There, by his own third and the middle to theirs, now and then into their end; and back again by another way. Part of it on foot.
        const route = (p, m) => {
            const w = m.w, red = p.side === 'red', at = u => (red ? u : 1 - u) * w.W, on = red ? p.x / w.W : 1 - p.x / w.W, y = [0.14, 0.5, 0.86][B.lane = (B.lane + 1 + Math.floor(q() * 2)) % 3] * w.H, out = [], add = (u, k) => out.push([...near(at(u), y + 3 * (q() - 0.5), w, true), q() < K.hold * k ? 1 + K.wait * q() : 0, q() < 0.3]);
            if (on > 0.6) { add(0.5, 1); if (q() < 0.5) add(0.3, 0.6); } else { if (on < 0.2) add(0.3, 0.3); add(0.47, 1); if (q() < 0.65) add(0.7, 1); if (q() < 0.2) { const l = w.starts[red ? 'blue' : 'red'], g = l[Math.floor(q() * l.length)]; out.push([...near(g[0], g[1], w), 0]); } }
            out.kind = ''; return out;
        };
        think.hear = (seat, k) => { const { p, m } = get(), o = m && m.players.find(o => o && o.seat === seat); if (k === 'shot') B.heard.set(seat, B.t); else if (k === 'step' && p && o && Math.hypot(o.x - p.x, o.y - p.y) < 13) B.steps.set(seat, B.t); }; think.state = B; return think;
    }
