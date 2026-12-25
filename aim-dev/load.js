// The shooting range's files, in the order the userscript carries them, and a way to run them headless: the pool modules they
// stand on (the seeded random, the camera, the GPU layer, the sounds) and stubs for what the host lends. Hands back the internals.
const fs = require('fs'), path = require('path');
const FILES = ['range-core.js', 'range-world.js', 'range-gl.js', 'range-sound.js', 'range-ui.js', 'range-hud.js',
    'range-climb.js', 'range-body.js', 'range-squad.js', 'range-saw.js', 'range-place.js', 'range-town.js', 'range-isle.js', 'range-yard.js', 'range-match.js', 'range-blast.js', 'range-supply.js', 'range-cargo.js', 'range-map.js', 'range-noise.js', 'range-horde.js', 'range-teams.js', 'range-sides.js', 'range-lobby.js', 'range-net.js'];    // the zombies
const POOL = ['pool-physics.js', 'pool-camera.js', 'pool-render.js', 'pool-gpu.js', 'pool-sound.js'];
const read = (dir, f) => fs.readFileSync(path.join(__dirname, dir, f), 'utf8');
const source = () => FILES.map(f => read('.', f)).join('\n\n');
// Every top-level name, a const line's second and third too.
const names = s => [...new Set([...s.matchAll(/^    (?:async )?(?:function\*? |const )(.*)$/gm)].flatMap(m => [...('const ' + m[1]).matchAll(/(?:const |, )((?:rg|RG_|RGL_|initRange|snd|SND_)\w*)(?= = |\()/g)].map(q => q[1])))].filter(n => new RegExp('^    (?:async )?(?:function\\*? ' + n + '\\(|const (?:.*, )?' + n + ' = )', 'm').test(s));

module.exports = function load(store) {
    const kept = Object.assign({}, store), xp = [];
    const host = {
        localStorage: { getItem: k => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); }, removeItem: k => { delete kept[k]; } },
        lsJSON: (k, d) => { try { return k in kept ? JSON.parse(kept[k]) : d; } catch (_) { return d; } },
        userPreferences: { gameAmbience: 'off' }, userXP: { totalXP: 0 }, sfxCtx: () => null, sfxS: {}, getFrameInterval: () => 16.7,
        awardGameXP: (type, p) => { xp.push([type, p]); host.userXP.totalXP += 10; }, updateGameScoreBtn: (...a) => { host.score = a; }, toggleGameMaxModal: () => false
    };
    const s = POOL.map(f => read('../pool-dev', f)).join('\n\n') + '\n\n' + source();
    return Object.assign(new Function(...Object.keys(host), s + '\nreturn { ' + names(s).join(', ') + ' };')(...Object.values(host)), { host, kept, xp });
};
Object.assign(module.exports, { FILES, POOL, source, names });
