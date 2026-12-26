# aim-dev: the Shooting Range

A first-person shooting range in the widget, after GTA VI's. It replaced AimLab (2026-12-24), which had replaced Chaos Aim
Trainer and RefleX. The panel's key in the host is still `aim`, so old settings and shortcuts keep working.

- **Three courses** against the clock: The Alley (short), The Loop (medium), The Depot (long, SMG). Walk, shoot every gunman,
  reach the finish. A head is −0.5 s, one left standing +3 s, the man in the blue suit with his hands up +5 s. The dummies are life-size cut-outs after the
  light-gun arcades. None comes up nearer than 7 m.
  On foot: `WASD`, `Shift` runs, `Space` jumps, or vaults a low wall, a barrel or a crate ahead of you (out of doors: climbs), `C` held crouches
  (eyes just below a low wall's top, half as fast, 30% less scatter), `G` rolls the way you move, the view
  turning right over with you (⚙️ has a gentle one), `F` slashes with a knife at what is within reach (no ammunition, not counted as a
  shot; about one a second, because the gun has to be gripped again). You cannot shoot while vaulting, rolling or slashing.
- **Firing Line**: 60 seconds for points. Heads count double, far ones pay more, a streak multiplies up to ×3, a blue one takes 50.
- **Long Range**: 75 seconds for points in a 119 m tunnel, boards 30 to 110 m out. Two rifles lie on the bench (`1`, `2` or the wheel):
  a bolt-action after the AWM (8×, steady, worked by hand after each shot with the eye off the scope) and an anti-materiel .50 after the GM6 Lynx
  (6×, fast, kicks hard, wanders more). Right button for the scope, `Space` or `Shift` holds your breath for four seconds.
  At a sniper rifle's scope the wheel zooms, 4× to 8×, each rifle as you left it; else it changes guns.
- **Quick Draw**: five draws, timed from the frame that shows the board. Three false starts end it.
- **Last Shift**: zombies in waves, on the street at night or on the island at dusk (the choice is under the event). A card after each wave, a brute every
  fifth, a way out from the tenth. **Squad**: the same online for 2 to 4; the host chooses the place.
- **Team Deathmatch**: red against blue online, 1 to 4 a side, in a freight yard in the late sun. **Against Bots**: the same without a server, 0 to 3 bots with you and 0 to 4 against you, fair, good or best; nobody against you is the yard to walk about in with every gun. Practice: no board, no medal, no XP.
- **Ammunition is limited** in those three (the halls keep their endless supply). A bag holds at most 150 rounds for the pistol, 400 SMG, 350 rifle,
  70 Desert Eagle, 100 shotgun, 500 M249, 50 for either sniper rifle, and 8 grenades; you begin with part of it. There is little of it: a bag now and then (a riot officer every third time, the brute
  always, the others hardly ever; walk over it), a box at a red flare after each wave, an air drop in every third wave or when somebody has nearly nothing left. Every bag and box has some for each gun you carry.
  The less you have, the more is in it. A flare calls the zombies: they wait round it and turn on you together. In Team Deathmatch the fallen leave a pack, and a box comes down between the sides:
  whoever looks in first gets his share, his side a little.
- **`E`**: takes what lies before you without opening anything, and says first what: a box is opened and its supplies taken, then its gun; if you have no room, it names the gun of yours that would stay there. Beside a mate who is down: hold it to pick him up.
- **The inventory**: `Tab` (or `I`) opens it anywhere and lets the mouse go; you can walk, not shoot, and nothing waits. What lies near you, your bag, your guns: drag things, or click them (with Shift half); `Space` or `E` takes the supplies, `Tab` or `Esc` shuts it. `V` shows the score, or your guns and cards; so does `Tab` while you are out.
  Three long guns with the zombies, two in teams, one sidearm. What you put down lies there for everybody, 90 s. The upgrades after a wave are picked in it too.
- **Up close**: in teams one blast of the shotgun is enough to some 7 m from the hip and 8 m with its sights, two to 10 m; from 12 m on it is little use.
- **Reloading with the sights up**: hold right click; the shotgun keeps them up while it is pumped, too, and a click between two shells fires. Not the scoped rifles and the M249.
- **Grenades**: `Q` takes one, hold the mouse to aim and let go to throw. `R` lets it cook: the lever goes, a bar shows what is left of the 6 s, a click throws it, the ring shows where it would go off. `R` again puts the pin back. Too long, and it goes off in your hand; shot with it cooking, you drop it.
- **Graphics** (the sliders at the top): Low or High; until you choose, the chip's name decides. Low is for a slow PC: guns of a third of the faces with the same outline, half the texture, no reflections, light rays or smoothed edges, a spot for a shadow. High has everything on. Neither builds anything once a run is under way: it waits for the last gun first.
- **Bests**: the street and the island each have their own, alone and as a squad, on the boards too. Those from before they did are the street's.
- **Sidearm**: the pistol (its model: a 1911, .45: two to the head, three in the body) or the Desert Eagle (7 rounds of .50, one to the head, two in the body), your choice before you begin; in teams also on `4` whenever you choose your gun.
- **Recoil**: a burst climbs and wanders as its gun does (`lean`), pull down to hold it; when you let go the aim comes back, but for what you have held down yourself.
- **Nothing you could still take vanishes**, but what the dead leave: that lies there for a minute (`RL_DEAD`). In Team Deathmatch two air drops come (`RV_AIR`), one on each side of the warehouse, and stay to the end.
- **A special gun** is in every air drop, two or three to choose from, one in Team Deathmatch: the M249 (belt of 100), the bolt-action, the .50. Empty, you keep it.
- **The rifle** is modelled after the SCAR-L with a 4× ACOG. The SMG after the UMP45 with an open red dot (`rgReflex`; `RG_REFLEX`: its window, which also bounds the dot), the M249 with the same.
- **The .50 needs one hit**, on anybody and anywhere, helmet and vest or not; only a brute takes one to the head or two or three. Its brake blows flame, smoke and dust to both sides (`rgBang`), so everybody sees where it was fired.
- **Healing**: `H` puts on a healing pack (2.6 s, slowly on foot, shooting breaks it off): 65 of 100. You carry up to three, begin with one, and find more in boxes and on the ground. By itself health
  comes back late and slowly.
- **Climbing**: out of doors `Space` before something takes you up onto it, as high as your hands reach (2.8 m): cars, crates, sandbags, containers, roofs, from one to the next. A low wall, a barrier, a fence or a barrel you vault if you walk on, and get up on if you stand before it. From
  higher than about 3.5 m a fall hurts. The dead climb any wall after you.
- **The map**, bottom left over your health, wherever you walk about, the courses too. It turns with you: zombies, mates, bags, boxes, the way out; enemies only for a moment after they fire.

The game is a file of its own, `ATCRange.js`, made from this folder and pool's graphics and sound. The widget fetches it when the panel first opens; while
another game has the panel it rests (the root README says how). **Edit the files here, never `ATCRange.js`.**

```
node aim-dev/reinsert.js            # make ATCRange.js, and what the widget keeps of the range (the same as node tools/games.js)
node aim-dev/reinsert.js --check    # exit 1 if either is not what is written here, or a name is missing on either side
node aim-dev/range-verify.js        # courses, rules, bots, sounds, its file and the host's wiring; no browser
node tools/games-run.js             # opening it, leaving it, coming back, and what it costs while it rests, in a real browser
node aim-dev/flicker.js             # surfaces in one plane that somebody could see flicker, on every map (15 s)
node aim-dev/host-run.js [dir]      # the REAL userscript in hidden Chrome, played by mouse and keys, with PNGs
node aim-dev/flow-run.js [part…]   # real mouse and key flows with an emulated mouse lock; parts: lock hands panel course moves rifles
node aim-dev/perf-check.js          # speed on this PC's GPU, docked and Max, 1× and 2×; a gate (exits 1)
node aim-dev/range-bot.js [alley …] # times of three bots on every mode: look here after changing a course
start aim-dev/range.html            # the whole game without the portal (?max=1 &pick=loop &theme=cyber &w=316)
start aim-dev/zombies.html          # the zombies to play: waves in the street, cards, the brute, the way out (?place=isle the island, ?office=1 as an office PC, ?officer=1 his first wave, 6 if not said; F2 the speed; the squad: ?name=Ali&server=ws://127.0.0.1:7777)
node aim-dev/squad-local.js 2       # the squad alone: opens the game, two bots join the squad you open
start aim-dev/teams.html            # the same at Teams, Against Bots: Team Deathmatch alone, no server
node aim-dev/teams-local.js 2v2     # the same over a real server on this PC: opens the game, bots fill the table you open (1v3 good: other sides, better bots)
start aim-dev/body-look.html        # the zombies' look test: one to turn round, or 24 in the street or The Depot, with its speed (options: top of the file; ?office=1: as an office PC shows it)
start aim-dev/range-look.html       # one still from any spot (?hall=depot&x=22&y=14&yaw=-15&fx=1; hall=long)
start pool-dev/sound-board.html     # every sound, to hear
```

Use `"C:/Program Files/nodejs/node.exe"`; the default `node` here is v10. The browser tools need Node 22.

## Files

`ATCRange.js` is pool's `pool-kit.js`, `pool-gpu.js` (WebGL2) and `pool-sound.js` (`load.js` `POOL`), then these in the order of `load.js` `FILES`. What it asks
of the widget it calls by its plain name (settings, XP, Max, the online connection); what the widget may call is `RG_FACE` in `range-ui.js`.

| file | what it is |
|---|---|
| `range-stay.js` | the one part that is **in the widget**, always: the events with a board, their medals, which of two results is better |
| `range-core.js` | the rules: guns, the courses as text maps, targets and zones, walking and walls, jump, vault, roll and melee, shots and scatter, scopes and breath, the events, results and medals. No DOM, no drawing |
| `range-climb.js` | up and down out of doors: what there is to stand on (`w.solids`, `w.decks`), climbing onto it, falling, and the dead who come up any wall (`rmField`: the way to you over two floors) |
| `range-world.js` | a map as things to draw: walls, barrels, crates, lamps, one light map; the painted surfaces, boards and signs; the gun and hands |
| `range-gl.js` | the picture: bakes the hall's light once (lamps with soft shadows, neon, dark corners), then draws it with the targets, holes, smoke, muzzle flame and the gun |
| `range-sound.js` | the sounds, added to `pool-sound.js`: shots, what a bullet meets, steps, reload, the shot timer, the bell, and the hall's loop |
| `range-ui.js` | the panel, the loop, mouse and keys, camera and gun movement, effects, storage, Max. What the host calls |
| `range-hud.js` | the print: the run's numbers and crosshair on a canvas, the menus, pause, results and settings as elements |
| `range-theme.css` | the theme, a style sheet that comes and goes with the game. White print on the picture in every scheme; a theme gives only accent, face and corners |
| `range-place.js` | what every place out of doors is built with: `rkKit` (pieces), `rkProps` (barrels, cars, tyres), its programs, `rkDone`; and daylight: `day` in `rkDone` gives a sun with crisp shadows on everything, people too |
| `range-town.js` | the zombies' first arena: a ruined block at night, its shops, cars, baked light, fires and sky. It hooks into `range-gl.js` (`w.build` and what that answers). `rtTop`: how high things really are |
| `range-isle.js` | the zombies' second arena: a small harbour island at dusk, its lighthouse, the ferry out |
| `range-yard.js` | the yard of Team Deathmatch: the same turned half round, so neither end is better; red starts in the west |
| `range-match.js` | the zombies' rules for one to four players, 30 steps a second, nothing drawn: who is there, where a shot hits, heads by hits, bites, climbing, blood thirst, the brute, cards (`RM_CARDS`), the lift, waves, the way to you, going down and being picked up |
| `range-blast.js` | what blows up: grenades in hand and in the air, red barrels, cars that burn like a fuse, what an explosion does and how it looks |
| `range-supply.js` | ammunition: what a bag holds and what lies about (`RL_KINDS`: how much, how long), who leaves some, the box after a wave, air drops, and the flare that calls the dead; then how it sounds and reads. The rules part ends at "To the eye" |
| `range-cargo.js` | how those things look: bag, healing pack, box and lid, parachute, flare, red smoke |
| `range-saw.js` | the M249 in your hands, and how a soldier holds it and the two sniper rifles |
| `range-map.js` | the map in the corner: a place from above, drawn once from what stands in it, and the marks on it |
| `range-bag.js` | the inventory's screen: `ivHTML` draws it, `ivDown` drags and clicks, `ivPic` makes the guns' pictures from their own models. Its rules are in `range-supply.js` (`rlDo`: everything a player can do with it; `rlNear`: what he can reach); online the server runs them, a tab only asks (`rnAsk`) |
| `range-horde.js` | how that looks and reads: the events `RG_MORE.horde` (alone) and `RG_MORE.squad` (online), the print, V |
| `range-noise.js` | how it sounds: the street, the zombies, blasts. No held tones in the street: they were heard as machine beeps |
| `range-teams.js` | Team Deathmatch's rules: who comes back where, what a hit does, the score; nothing drawn above "To the eye" |
| `range-sides.js` | how that looks and reads: the print, the result, the lobby's two columns |
| `range-lobby.js` | the squad's part of the menu: servers, squads, who sits where. The connection is Pool's (`pool-net.js`) |
| `range-net.js` | the squad online, over Pool's connection: tables, your own steps at once and set right by the server, everybody else a tenth of a second ago. Its first part is what server and tab do alike |
| `range-mind.js` | what goes on in a bot's head: where it goes, what it sees and hears, how well it shoots. `mp-server/`'s tests play with the same |
| `range-bots.js` | Against Bots: the event `RG_MORE.bots`, its choices in the menu, its match. No server: everybody moves in this tab, by the rules of `range-teams.js` |
| `range-squad.js` | a teammate: his body, kit and mask, his poses, his gun, his name over him |
| `rules.js` | gives Node the rules out of these files, without the drawing: `mp-server/range.js` plays a squad's match with them |
| `teams-local.js` | the same for Team Deathmatch |
| `squad-local.js` | try the squad alone: a server for this PC only, bots as mates, and the game |
| `range-body.js` | the zombies' bodies: sculpted from lumps, meshed in three sizes and a coarse one for shadows, painted once by the GPU in five outfits, posed, lit. The riot officer's gear is meshes of its own, his helmet the first part of them, so that it can come off. |
| `load.js`, `range-bot.js`, `range-verify.js`, `host-run.js`, `perf-check.js`, `reinsert.js` | the tools above. Keystorm's run and `tools/page-perf.js` borrow `boot` from `host-run.js` |
| `ref/` | AimLab's frozen design canvas; nothing here uses it |

## Things not to break

- **Board keys.** Times are filed under `reflex:rangeAlleyWide` and so on (letters only: `sync.yml`'s rule; `…Alley` were the small courses' until 2026-12-26, `rgMine` drops their bests), because `sync.yml` keeps the lower of two under `reflex:`
  and the higher under anything else. The points of the line and the long range are `aim:rangeLine` and `aim:rangeLong` (`rgPts`).
- **Storage.** `rangeBests` is the account's (cleared at logout, restored from the cloud); `rangeSettings` is this browser's.
  Sensitivity, inversion and crosshair colour are taken from the old `aimLab` store once; that store is never written or deleted.
- **AimLab's scores** stay in the cloud record (the bot never drops a key of `gameModeBests`; the client sends the rest back up as it came) and its six badges stay with who earned them, marked retired.
- **No text changes in the page during a run.** One costs a full restyle here (the host has 43 `:has()` rules): the canvas prints them.
- **Nothing is drawn behind a still menu**, and leaving the panel stops the loop, the sound and the mouse lock.
- **Nobody leaves the course.** `rgSlide` moves in steps shorter than your body is wide and never squeezes you through a gap; `rgOver`
  vaults only what is low, to a clear spot, with nothing tall between; `rgFloor` lets a stage's line reach the walls, so it cannot
  be passed along them. `range-verify.js` plays nonsense on every course to hold that.
- **The tunnel's light map is nearly full** (924 of 1,024 rows): every wall or crate added there costs some. Its lamps are the map's `l`.
- **A gun's moving part** is marked in its mesh by the length of the normals (see `rgGunMesh`). The bolt gun has a second mesh,
  `boltw`, with the hand on the bolt.
- **The roll's full turn is a setting** (`rangeSettings.spin`), and only an unset one follows `prefers-reduced-motion`: Remote Desktop reports
  that too, and the turn would be missing there for no reason anyone could see.
- **The knife is its own mesh**, from the elbow on, drawn after a one-handed gun (`pistol1`, `smg1`). `RG_SLASH` and `RG_ASIDE` are its
  timetable; both end with the gun back in two hands when the rules allow a shot again (`RG_BLOW`).
- **Hold breath shows Space, not Shift**: five Shifts in a row wake Windows' Sticky Keys in the middle of a run.
- **Space is also "Again"**: the result ignores it for 0.6 s, or a jump over the line would skip it.
- **A course is a text map**; `range-verify.js` walks it, checks that each call's targets are in sight and none nearer than `RG_ROOM`, and plays it with three bots. After changing one: `range-bot.js alley` for its medal marks.
- **A dummy is his pose** (`RG_POSE`): the cut-out is painted on the same round lengths the shot is tested against. Another look: `RG_DUMMY`, `RG_CLOTHES`. He is seen from the front: `u` runs to the right as you see him.
- **A long shader can take the driver minutes** the first time (one big painter in `range-body.js`: 115 s; four small ones: 1.2 s). One copy of
  anything heavy, inside loops whose length it cannot foresee.
- **What paints on the GPU waits for the programs** (`f.paint` on a step of `G.todo`). Before they are linked their textures are not hooked up,
  and on a first visit parts of the zombies came out with the wrong paint.
- **A body is limited by its triangles, not its pixels.** `RB_TALL` says how tall it must stand for each mesh; keep a triangle at several pixels.
- **One name, one thing, in every file.** The game is one scope: a second `function` of the same name silently replaces the first. A helper called `rgSheet` like the
  settings' own broke the whole range there, while the pages that load fewer files looked fine. Check with the real page (`range.html`), not only the still ones.
- **A depth picture (`sampler2DShadow`) can only be asked in a fragment shader.** In a vertex shader Direct3D has no such instruction: it links, and at the first draw the whole
  context is lost, after which Chrome refuses WebGL to the page.
- **`gl.getExtension` waits for everything under way.** Ask at the start (`rglInit`); in the middle of loading it once took 0.8 s.
- **An Intel chip may leave out a block of 8 by 4 pixels** where the depth drawn first and the surface over it are rounded differently. By day the first pass has a little tolerance (`rglDraw`).
- **Another place** is a card in `RK_PLACES` (`range-place.js`), and for the zombies a name in `RH_PLACES`. Its rules part ends at the heading "What stands there": the server reads that far.
- **A roof you can stand on is a deck** (`w.decks`: middle, turn, half sizes, height, slope); what is under it stays free. Anything you can climb onto must lead somewhere you can leave again: `test-range.js body`.
- **Metal that is hit does not ring.** `sndHole` in `range-sound.js`: a crack, many short modes at once, loose rattle. A few clear notes with a long tail were heard as a drum: a damped car panel loses 0.1 to 0.2 of its
  energy, only bare steel that hangs free (0.001) rings.
- **Ammunition runs through both sides' steps.** `p.bag` is part of what a tab and the server compare (`rnMe`); who picks something up is the server's to say, and reaches the tab as a correction. `RL_KINDS` and `gets`/`keep` in `RG_GUNS` set how scarce it is: play shifts with bots before changing them.
- **A new place needs `w.caches` and `w.drops`**: free ground you can reach, 2.4 m from any gate, for a drop with open sky over it.
- **Two surfaces in one plane flicker.** `rkSettle` (`range-place.js`) moves what `rkKit` made apart by millimetres; what is made without it (round things, cut-outs, a map's own ground) has to be laid 2 mm apart by hand, a picture on a wall on free wall. After any change to a map: `flicker.js`. Never less than 2 mm between large sheets seen from afar: 50 m off the depth is no finer than 3.
- **Nothing is made at the moment it is first needed.** A sound is worked out once and then taken in turn (`SND_KEEP`, `sndAhead`: in the menu, in idle moments; `RH_SOUNDS`, `RG_SOUNDS` say which). What Chrome builds for a new way of drawing (up to a quarter of a second) is asked for in the menu: `rgWarm`, for the numbers' canvas. On the page itself no blur may fade (`--att-fades` in the widget): each size on the way is one more to build. A new way of drawing on that canvas belongs in `rgWarm`.
- **A canvas font is dear:** to set one makes the browser settle the page's styles first. `face` sets it only when it changes, in half pixels; `wide` remembers what it measured.
- **Performance mode** (`S.set.fast`, `rgThrift`): the least of the bodies and shadows, three quarters of the sharpness, no light shafts, less smoke, the numbers with every third picture. Without it too, a body far off or out of sight is posed every second to fourth picture (`rbLazy`) and moved along in between.
- **The rifle's scope is a second picture** (`cam.lens`, `RG_ACOG`): the place once more, 4×, only inside the glass; the housing's square is left out of the first one, and only bodies one can see through it are drawn again (`B.inner`). A new pass over the place belongs into `scene` in `rglDraw`.
- **Your watch is seen with every gun**, held and aimed, but for the M249 and the sniper rifles (the user's rule; `range-verify.js` holds it): `watch`, `far` and `from` in `RG_GRASP`.
- **The look is GTA VI's**: slim bars, plain white print, a thing shows only while it matters.
- **Recoil belongs to the player's tab** (`rgRecoil`): it turns his view, and where he looks is all a server is told. The gun's own jump is another spring (`RG_BUCK`, `rgBuck`). `kick` in `RG_GUNS` is how hard, and what the cards' bars show.
- **A new gun** needs: `RG_GUNS`, `RV_GUNS` (teams), its model in `rgGunBody`, `RG_GRASP` (with `+`), `RG_HOLD`, `RG_LOAD`, `RG_BUCK`, `RS_GUN` and `RS_ARMS`, a sound with its `SND_LEVEL`, `IV_ROUND` and `IV_INK`; a sidearm also `RG_HIPS`. Shapes that change along their way (a round slide, a wooden cheek) are `C.loft`; what moves with the slide is in part 1; its sights stand at the height of `RG_HOLD.aim`.
- **Over Remote Desktop every page runs at 32 pictures a second.** Judge the speed by the chip's time (F2 in `zombies.html`), not by the pictures.
- **Another event** is a card in `RG_MORE` (`range-core.js` says what it may bring), its medal marks in `RG_PAR` (`range-stay.js`); the range itself then needs no change.
- **Whatever hooks into the page must let go of it.** `rgDetach` takes every listener, sound and picture buffer back: the range rests while another game has the panel, and one left behind goes on working there. `tools/games-run.js` finds it.
- **Office PCs come first.** `B.ease` is how much detail the bodies get: 0 all, 1 an office PC's, 2 the least. A chip named in `RB_OFFICE` starts at 1 and with
  half-size sheets; late frames lower it a step at a time, before `pglPace` touches the sharpness. Measure a change at 1, and against the hall alone.
- **The halls must not change** when the town needs something of `range-gl.js` or `range-world.js`: compare `range-look.html` before and after, pixel by pixel.
- **What is thinner than a mesh's cell disappears**, unless its net is laid round fattened lumps (`fat` in `rbNet`): the tie, the fingers.
- **`G` is shared** with `pool-gpu.js`. A field of the same name there and here breaks one of them silently (`G.at` did).
