# `shell-dev/`: ATCShell.js, the portal-wide companion

`ATCShell.js` (repo root) is fetched and run by `AttendanceTimeCheckerPlus.js` (`loadShell()`) on every portal route. The widget's side is the bridge in `bridge.js` (exact find/replace steps, bound into the widget on 2026-10-30); the dev tools apply it in memory if the widget is ever unbound again. It follows the **ATC Shell v2** design (M3 Expressive) and does four things:

- adds a navbar time chip (a split button) whose popover is a mini widget: countdown, wavy shift progress, streak, level and XP
- replaces the Timeline profile card's Actual/Active row with a time card: a ring, the countdown and four values
- themes every portal page from the widget's own **Display Theme**: generic, element-keyed rules (GEN_CSS: cards and BS3 boxes, tabs, tables, select2, the date picker, Highcharts; paint only, never layout) on every route, with Timeline, Attendance and Leave Record (`mountLeave`, design `Leave Record v2`, PK offices' block) getting their own designed layers on top. This is **Plus**, and its Settings › Theme › **Web Theme** toggle (pref `webTheme`, shown to Plus only) turns it off; off, or without Plus, `unskin()` takes every page mark back off and only the widget is themed (the chip and time card stay). The loader belongs to it too:

  | Display Theme | M3 family | Light/dark |
  |---|---|---|
  | Glassmorphic | Aurora: neutral frosted panes with one still curtain of light behind them (`auSky`, the default background), aurora-glass.png or its own image; colours from Settings › Palette (`auPalette`: Glacier default, Sage, Clay, Graphite, Tide, or Classic, the original violet scheme), which also recolours the widget panel | follows the browser |
  | Material You | Material You (M3 Expressive, as Pixel's 2026 *Wallpaper & style*): `m3Scheme`, a port of material-color-utilities' ColorSpec2025, from Settings › Colour (`myColor`: 7 swatches, a hue slider (`custom`, `mySeed`), or up to 4 seeds from the Desk Card image, cached in `atcMySeedImg`), Intensity (`myStyle`: Neutral, Soft (default), Bright, Bold = the spec's Neutral, Tonal Spot, Vibrant, Expressive) and Contrast (`myContrast`; Standard follows the OS setting). Type: Google Sans Flex | Mode (`myMode`): System, Light or Dark |
  | Cyberpunk | Cyberpunk (`cyber()`), from the widget's 8 cyber colours with one meaning each: Border frames, Highlight what is active or measured, Accent the countdown (`--x-cd`), Panel the light on the drawn page background, Text all type; danger is a solid red plate. Default palette Night City. Panel Shape is `corner-shape` (`--x-cs`), so borders and glow follow the cut; browsers without it get the old clip. Settings › Effects (`cyFx`, `data-cy-fx`): Performance (no endless motion, glow or drawn background), Calm (default: one short glitch on load, hover and shift end), Full (hazard crawl, scan sweep, title bursts, grid drift, scanlines). Full moves even when the OS asks for reduced motion; Calm obeys it. The widget's cards are `CYW_CSS`, the Settings window `CYS_CSS`. Portal Background (`cyBg`: the drawn grid, or an image under scanlines, file in IndexedDB `cyber`), apart from the widget's own background | always dark |
  | Just Business | Business: a ruled timesheet; white sheets, hairlines instead of tiles, one blue (`BIZ`, `BIZ_C`, `BIZ_ST` over the generated scheme) | always light, no motion |
  | Liquid Glass | Clear Crystal (`lg`, `liquid()`): see-through slabs, never frosted (no `backdrop-filter` on any card; Aurora is the frosted theme). Palettes `lgPalette` (Violet default, Arctic = `ocean`, Graphite, Teal, Green, Dusk, Custom). Every card is one slab with type and hairlines on it, main buttons are white, corners are `corner-shape:squircle` (`SQ()`); what opens over text is solid dark glass (`--x-pop`) | always dark glass |

  Liquid Glass over an image (its palette's, a URL, or a picked file kept in IndexedDB `liquid`) runs `lgEngine`, a WebGL pass that bends the image at every slab's edge, splits it into colour there, and caps its brightness behind type (`LG_CAP`; Settings › Shade only darkens further). `--lg` on an element names its kind (`card`, `bar`, `control`, `bead`, `none`); new surfaces also go in `LG_SEL`. Without WebGL, on the mesh, or when a host blocks CORS, the slabs are a clear dark CSS fill. `PERF=1 host-run.js` prints the main-thread cost of Aurora vs Liquid (CSS, no hover, engine) at 4× CPU throttle.

  Aurora and Business share one quiet layer, `UN_CSS` (classes `atc-aurora`, `atc-biz`): one frame per block, sections on hairlines, sentence case, single-colour icons, solid pop-ups (`--x-pop`). `calmSt()` holds their type to 4.5:1 on the toughest surface. No colour gradients, coloured glows, tracked capitals or endless motion in their chrome; host-run.js checks for them.

- provides the Material You theme for the widget panel
- reads the user's own portal data (**Plus** only; `egp()`): the office start→end from `Home/getLastCheckins`, less today's approved short leave from `timeandabsence/searchLeaveRecord`, becomes `ATC.target()`, which the widget's Shift Duration **Auto** (the default) and its achievements/milestones use, with 8h when unknown. Missing punches from `Home/getMissingCheckinout` (today's open session left out) show as a count on the chip, a list in its popover, and a notice above the widget's Punch Log on Attendance. Only own-data endpoints that the portal ties to the login; cached per login in localStorage (`atcEgp:*`, shared by tabs, fetched only while visible); a `"Login Failed."` 200 counts as signed out. host-run.js mocks all three ("Portal data" section)

It has no settings of its own. It reads `attendancePrefs` and Plus (`ATC.plus`, the widget's `gamesOpen`) through the bridge and `userXP` from localStorage. host-run.js and compare.js store a Plus grant before each load (the gist is out of their reach, so it stands). A fresh browser off Attendance pulls the account's prefs from the gist (`prefsFromGist`).

```
"C:/Program Files/nodejs/node.exe" shell-dev/bridge.js              # anchors still match the widget?
"C:/Program Files/nodejs/node.exe" shell-dev/gen-tokens.js          # rebuild ATCShell.js's <gen:tokens> block from ref/design-v2
"C:/Program Files/nodejs/node.exe" shell-dev/host-run.js [outDir]   # stand-in portal, ~74 checks + PNGs
"C:/Program Files/nodejs/node.exe" shell-dev/host-parts.js           # the same checks in parallel browsers (~2 min instead of ~6)
"C:/Program Files/nodejs/node.exe" shell-dev/stand-in.js            # the same stand-in over HTTP (:8741) for the Playwright MCP; the page.route snippet is in its header
"C:/Program Files/nodejs/node.exe" shell-dev/liquid-contrast.js      # every Liquid Glass text colour on the brightest glass possible, at 4.5:1
"C:/Program Files/nodejs/node.exe" shell-dev/quiet-contrast.js       # every Aurora (six palettes, light and dark, over the sky) and Business text pairing, at 4.5:1
"C:/Program Files/nodejs/node.exe" shell-dev/cyber-contrast.js       # every Cyberpunk text pairing, 9 palettes x 3 Effects levels, at 4.5:1
"C:/Program Files/nodejs/node.exe" shell-dev/compare.js [outDir] [--only=tl|att|lr] [--themes=my-light,...]   # design | ours report
    # --slugs=1   print each Timeline card's atc-c-<slug> and box (first theme)
    # --eval=f.js print the result of evaluating f.js on our side (first theme), for DOM questions
    # --width=N   render both sides N px wide (laptops: 1366, 1440, 1536)
    # --loader=1  inject a blockUI page block + an inline loader gif, crop loader-<theme>-<ms>.png frames with motion on
    # --popovers=1 hover every EGP tooltip trigger (ngx-popover) with the real mouse, theme on then off: renders, covered,
    #             hidden, or shown by the theme's own tooltip; ✗ marks one lost to the theme (popovers-<screen>-<theme>.json)
```

## Matching the design
- **`compare.js`** renders two sides at 1920 for each theme, then writes `compare-out/compare.html`:
  - **Design side:** Screens v2's own files from `ref/design-v2`, with the Claude Design runtime and React vendored in `vendor/`. Google Fonts load live.
  - **Our side:** the real EGP page captured in `ref/egp/`, with the bridged widget and the local `ATCShell.js`.
- **`capture-egp.js`** makes those captures. Paste it into DevTools on Timeline and on Attendance, then move the two downloads into `ref/egp/`. They hold personal data and are gitignored. Capture with `atcDev` off.
- **`GAPS.md`** is the ledger, with one row per design element. A row is `verified-live` only when compare.js and a live screenshot agree.

`ref/design-v2/` is the design export from Claude Design. Only the v2 files are kept: `x-tokens.css`, `x-schemes.js`, the `X*` components and `Timeline v2`. `gen-tokens.js` takes from it the colour schemes and the 21 shapes the themes use, resampled to 60 points (the export's set is ~40 KB). Cyberpunk is built at runtime from the user's palette (`cyber()` in the shell), not from the export.

`host-run.js` serves a stand-in portal styled by the real EGP stylesheets (bootstrap 5.0.2, `style.css`,
`EnhancedStyle.css`) read from the Global Portal repo; set `EGP_WEB` to its `Content` folder if it moves. It
intercepts the time API (`/api/Home/getDashboardPerformanceRecord`) and the shell's GitHub URL. It blocks Google
Fonts, so its PNGs show fallback type, not Roboto Flex, Sora or Chakra Petch. Set `DBG` to a JS expression to print it
after the first Timeline load and stop.

## Testing on the live portal before a push

`serve.js` serves your local files on `http://localhost:8737`. It sends the widget **with the bridge applied in memory** (the file on disk is untouched). The widget takes its other files from beside itself, so `ATCShell.js`, `ATCPool.js` and `ATCRange.js` come from here too. All are read fresh on each request, so a reload picks up edits (in `pool-dev/` or `aim-dev/` after `node tools/games.js`).

1. Start it: `"C:/Program Files/nodejs/node.exe" shell-dev/serve.js`
2. In the User JavaScript and CSS entry for `https://globalportal.mtbc.com/*`, replace the loader once with this one. It behaves exactly like the published loader unless `atcDev` is set:
   ```javascript
   (async () => {
     const gh = "https://raw.githubusercontent.com/script-handler/Custom-Scripts/refs/heads/main/AttendanceTimeCheckerPlus.js";
     let code = null;
     if (localStorage.getItem('atcDev')) try {   // local copies from shell-dev/serve.js
       const r = await fetch('http://localhost:8737/AttendanceTimeCheckerPlus.js?v=' + Date.now());
       if (r.ok) code = await r.text(); else console.warn('ATC dev server:', r.status, await r.text());
     } catch (e) { console.warn('ATC dev server is down; using GitHub', e); }
     if (!code) code = await (await fetch(gh + '?v=' + Date.now())).text();
     eval(code);
   })();
   ```
3. On the portal, in DevTools: `localStorage.setItem('atcDev', '1')`, then reload. If Chrome asks to let the site reach devices on your local network, allow it.
4. To go back to the published version: `localStorage.removeItem('atcDev')` and reload.

The local copy runs against your real account: XP, the gist sync and the leaderboard behave as they would after a push.

What to check:
- open Attendance by clicking through the portal (not a reload): both punch-log sessions show, not only "Day total"
- go to Timeline and back: the same panel returns with its game state, and the sessions are still there
- a full reload on Attendance still works, and Submit with another Date Criteria still updates the panel
- the chip and popover on Timeline and on another route, and the Timeline time card
- each Display Theme (Glassmorphic, Material You, Business, Cyberpunk with a couple of palettes) in light and dark OS mode
- the real cards, sidebar, side-nav, Select Member / Date Criteria fields and the table: the harness only has a simplified copy

To try just a different shell build, set `localStorage.atcShellUrl` to its URL.
