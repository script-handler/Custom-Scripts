# ATC Plus performance

The page and every game ran at a low frame rate on every theme. The heavier the theme, the worse it got. Pool, Snooker and AimLab lagged most.

## Measuring

`tools/page-perf.js` runs the real userscript on AimLab's stand-in page (`aim-dev/host-run.js` `boot()`) in headless Chrome with GPU rasterisation:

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

## Also fixed

**Co-Workers "+N" backdrop** (`ATCShell.js`):
- EGP nests `#Remaining-Coworker-Modal` inside the card. The glass card is a stacking context, so `<body>`'s backdrop (1050) covered the modal (1055).
- On `show.bs.modal` (native, and jQuery for Bootstrap 3), the modal's stacking-context ancestors get `atc-modal-host`, which neutralises isolation, z-index, transform, filters, `contain` and `will-change`. `hidden.bs.modal` removes it.
- `shell-dev/host-run.js` checks it: 125/125.

## Held (no measured payoff yet)

Plan fixes 1–5 are on hold until the user reports how the portal feels:
1. calm-while-playing
2. transform-based crawl animations
3. once-a-second refresh
4. `:has()` rules
5. adaptive DPR and glow caching

Headless doesn't show GPU compositing cost, so if the heavy themes still feel slow on real hardware, start with 1, which takes the glass and animations off while playing.
