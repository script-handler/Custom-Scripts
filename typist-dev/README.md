# typist-dev

Keystorm: the typing game that replaces Flappy Bird. It is kept outside `AttendanceTimeCheckerPlus.js` so it
can be read, diffed and tested on its own. The userscript will carry a verbatim copy of `typist-core.js` +
`typist-ui.js` (the *engine* block) and of `typist-theme.css` (the *theme* block). `typist-verify.js` asserts
that both copies are byte-identical.

**Edit the files here, never the copy in the userscript.**

```
node typist-dev/reinsert.js            # splice both blocks into the userscript (needs the sentinels, Phase 3)
node typist-dev/reinsert.js --check    # exit 1 if either copy differs
node typist-dev/typist-verify.js       # typing rules, metrics, tiers, drills, ghost, storage, gist keys, a 60 s bot run
node typist-dev/harness-run.js [dir]   # the panel in headless Chrome on a stand-in widget: every mode, Max, themes, PNGs
```

Use `"C:/Program Files/nodejs/node.exe"`; the default `node` here is v10.

## Files

| file | what it is |
|---|---|
| `typist-core.js` | word lists, quotes and code snippets; the seeded text generator for each mode and tier; the typing model (`ksKey`); metrics and score; the ghost curve; weak-key stats and drills; storage (`keystorm` in localStorage); the gist figures (`ksModeBests`). No DOM |
| `typist-ui.js` | the panel, hidden `<textarea>` input, text window, caret and ghost caret, HUD counters, results, weak-keys sheet, Max |
| `typist-theme.css` | `--ks-*` tokens read from the widget's `--att-*`, then the compact panel, then Max |
| `load.js` | evaluates both modules against stub host helpers and returns the internals |
| `reinsert.js` | the sentinel splice, as in `aim-dev/` |
| `harness-run.js` | real Chrome with CDP key events (trusted, like a keyboard); removes its profile on exit |
| `ref/` | the frozen design canvas; see `ref/README.md` |

## Host hooks (Phase 3)

- **Panel entry:** `GAME_PANELS.typist = { el: 'typist-root', noControls: true, start: initKeystorm, shown: ksSyncScoreBtn }`.
- **Leaving the panel:** `ksDetach()` in the switch-away cleanup.
- **Theme change:** `ksOnThemeChange()` where `applyPreferences` calls `aimOnThemeChange()`.
- **Board tab and toggle:** `ksLbMode()` gives the tier and `ksLbDim()` gives `text` or `code`.
- **Gist:** `collectGameModeBests` merges `ksModeBests()`.
- **XP:** `awardGameXP('typist', { score, wpm, accuracy, tier, mode, isHighScore })` needs a `typist` case.

## Things not to break

- **No text changes while typing.**
  - A keystroke changes the classes of one word's letters, and adds or removes letters only for extras.
  - The caret and ghost caret move by `transform`.
  - Time, WPM, accuracy and the ghost gap are CSS counters on custom properties.
  - On this page a text change costs a full restyle.
- **Caret maths is columns × measured character width.** Width is measured with `offsetWidth`, which ignores the
  Max frame's scale transform, and re-measured on every layout or mode change. Code uses a smaller font than Text.
- **Fair play.**
  - Only trusted keydowns count.
  - Paste, drop and cut are blocked, and inserted text is wiped.
  - IME composition is ignored.
  - A run under 10 keys or over 250 wpm is not saved.
  - Drills never save a best.
- **Gist keys.** They are `typist:<tier>` for Text and `typist:<tier>Code` for Code, and they match the bot's
  `GMB_KEY`. The top possible score (250 wpm, 100%, Hard) is 3,250, under the planned bot cap of 3,500.
- **Esc restarts while the text has focus,** including in Max: it stops the key before the modal's own Escape
  handler. The Exit button leaves Max.
