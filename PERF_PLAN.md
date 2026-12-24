# ATC Plus performance

The page and every game ran at a low frame rate on every theme. The heavier the theme, the worse it got. Pool, Snooker and AimLab lagged most.

## Measuring

`tools/page-perf.js` runs the real userscript on the shooting range's stand-in page (`aim-dev/host-run.js` `boot()`) in headless Chrome with GPU rasterisation:

- **Grid:** 5 themes × idle, Pool 3D, Snooker 3D, AimLab Chaos 3D and Breakout.
- **Input:** a 1000 Hz pointer over each game.
- **Probes (`--probes`):** `noAnim`, `noGlass`, `noTick`, `noGlow`, `dpr2`, `noPointer` and `noHas`, on Cyberpunk and on Business.

## Cause and fix (2026-12-17)

**Cause:** style recalculation took 800–890 ms of every second, in every theme and scene. Only `noPointer` removed it.

The probes that changed nothing:
- animations, glass, canvas glows
- pixel density
- the once-a-second refresh
- the 44 `:has()` rules

`addParallaxEffect` was the culprit. On every mouse move over the widget it read `getBoundingClientRect()`, which forced a recalc, then wrote `--mouse-x`/`--mouse-y` on `#total-time-summary`. Custom properties inherit, so each move restyled every element in the widget, every game's DOM included. The only consumer was a hover tilt on the shift `.progress-bar`.

**Fix:** removed the tilt completely, at the user's request: the handler, the call, the hover rule, the root defaults and the bar's `preserve-3d`/transition.

| | Before | After |
|---|---|---|
| Style recalc | 800–890 ms/s | 9–58 ms/s (Business ~3) |
| Frame p95 | up to 33 ms | 16.8 ms in every row |

Script time rose to ~290 ms/s. That's the synthetic 2,000 events a second now being dispatched in full, not the widget: `noPointer` gives 3–18 ms. A real mouse delivers about one move per frame.

`verify-all` shows no new failures. The 6 failures that predate this work remain, plus Snooker's "time-sliced" CPU timing check, which has failed in earlier runs too and depends on machine load.

## Cyberpunk Night City (2026-12-23)

`page-perf.js` loads the widget without `ATCShell.js`, so `tools/cyber-perf.js` measures Cyberpunk with both, idle, at 4x CPU throttle, against another checkout (`--base=`). Main-thread busy ms per second, two rounds averaged:

| | Before | Performance | Calm (default) | Full |
|---|---|---|---|---|
| Timeline | 156 | 61 | 78 | 175 |
| Attendance, Game Mode off | 334 | 160 | 157 | 307 |
| Attendance, Game Mode on | 396 | 167 | 181 | 384 |

Performance and Calm run no endless animations. Performance also drops glow and the drawn background, which cost the GPU rather than the main thread and are not in these numbers.

## Also fixed

**Co-Workers "+N" backdrop** (`ATCShell.js`):
- EGP nests `#Remaining-Coworker-Modal` inside the card. The glass card is a stacking context, so `<body>`'s backdrop (1050) covered the modal (1055).
- On `show.bs.modal` (native, and jQuery for Bootstrap 3), the modal's stacking-context ancestors get `atc-modal-host`, which neutralises isolation, z-index, transform, filters, `contain` and `will-change`. `hidden.bs.modal` removes it.
- `shell-dev/host-run.js` checks it: 125/125.

## Calm while playing (2026-12-17)

The user found Cyberpunk still laggy and asked for the effects to pause while any game is in play, on every theme.

**When it applies:** `atcGamePlaying()` decides, checked on the once-a-second tick:

| Game | In play while |
|---|---|
| Snake | running and not paused |
| Tetris, Breakout | running and not over |
| Pool / Snooker | past PLAY and not over |
| AimLab | countdown or run |
| Keystorm | typing and not paused |
| Ludo | started and not over |

Game Mode also has to be on.

**What it does:**
- Sets `html.atc-playing`.
- `atcCalm` pauses every running infinite animation, through the Web Animations API, outside `#pool-root`, `#aim-root`, `#typist-root` and `.pool-modal-overlay`. One-shot animations such as toasts keep running.
- One CSS rule drops `backdrop-filter` while `atc-playing` is set.
- Resuming plays only what is still `paused`. A theme switch or re-render cancels an animation, and `play()` would bring a cancelled one back under the new theme. That bug was found and fixed here.

**Measured** (`page-perf.js` now prints `calm N`, the theme's endless animations still running):
- Every in-play row is `calm 0`.
- Cyberpunk Pool and Snooker went from 60 to ~20 recalcs/s. What remains is the games' own HUD, at about 1 ms each.

**Desk picture box:** while playing, its image, which may be a large GIF animating under the quote, is frozen on its current frame. The frame is drawn once to a `canvas.desk-img.desk-still` with the same `object-fit`, placed under the scrim, and the `<img>` is hidden, which Chrome does not animate. The quotes stop rotating (`deskNextQuote` returns while `atc-playing` is set). Resuming removes the canvas and shows the `<img>` again. Checked in Chrome: pixels, fit, order under the scrim, no duplicate on a re-sweep, and a clean restore.

**Test fix:** `page-perf.js` now starts Pool with its PLAY button (`[data-ph=startgo]`) and Breakout with `startBreakoutGameBtn()`.

## Held (no measured payoff yet)

Plan fixes 2–5 are on hold until the user reports how the portal feels:
2. transform-based crawl animations
3. once-a-second refresh
4. `:has()` rules
5. adaptive DPR and glow caching

Headless doesn't show GPU compositing cost, so if the heavy themes still feel slow on real hardware, check GPU cost in Chrome's Performance panel on the real machine.

## Liquid Glass, Clear Crystal (2026-12-23)

Main-thread busy ms/s at 4x CPU throttle, Violet, against the version before (`tools/cyber-perf.js --theme=liquid --base=<checkout>`, 2 rounds). *Moving* = pointer moving and the page scrolling, which wake the glass engine. Graphics-card time isn't in these numbers; the frame rate was the same in every row.

| Page | Before, idle | Now, idle | Before, moving | Now, moving |
|---|---|---|---|---|
| Timeline | 108 | 104 | 220 | 201 |
| Attendance, Game Mode off | 254 | 136 | 299 | 255 |
| Attendance, Game Mode on | 241 | 140 | 395 | 284 |

Endless animations on Attendance went from 2 to 0 (the moving timeline stripes among them); Timeline keeps 1.
