> **Status (2026-12-21): shipped as Keystorm (replaced Flappy). Open: the perf check on a typing run and a manual portal pass.** Earlier status (2026-12-16): Phases 1–2 done, Phase 3 not started.
> - The design is frozen in `typist-dev/ref/design/`.
> - The engine is built in `typist-dev/`: 743 lines (core 203, UI 319, CSS 221).
> - `typist-verify.js` passes 64 checks. `harness-run.js` passes 42 checks in real Chrome.
> - Decisions made during the build:
>   - Colours come from the widget's `--att-*` tokens rather than a separate theme map.
>   - The panel fills the 368 px column at 480 px tall.
>   - Text is measured with `offsetWidth`, so the Max scale does not skew the caret.
>   - Code mode re-measures its smaller font.

# Keystorm: a typing game that replaces Flappy Bird in ATC Plus

## Context

You want a typing-test game: WPM, accuracy and more, with something catchy on top.

**What you decided:**
- It is a new tab in `AttendanceTimeCheckerPlus.js` and **replaces Flappy Bird**.
- **Few modes.** Extra modes take the fun away, and leaderboards for modes nobody plays stay empty.
- **Two ranked modes, Text and Code.** Each has **Easy, Normal and Hard**.
- Classic and Paragraph were redundant, so they become Text's difficulty tiers.
- Every play's score for each mode and tier goes to the **leaderboard gist**.
- The board ranks by a **score built from WPM and accuracy**.
- **Ghost race** is a toggle in both modes.
- **Weak-key drills** start from a button on the results screen. They are practice only and not ranked.
- All text is built in. Web fetching is blocked here.
- The design comes first, as **static screen mockups in the Design artifact type**. That type replaces standalone Claude Design, which closed on 2026-12-14. Make it with `create_from_type`, slug `bcd2878f-a88d-4094-a616-8e39d8a5fd8a`.

**Pipeline**, following AimLab (AIMLAB_PLAN.md, aim-dev/README.md):

1. Design the screens.
2. Freeze the design into `ref/`.
3. Build the game in its own dev folder.
4. Splice it in as a verbatim, sentinel-wrapped block.
5. Verify it headless and in real Chrome.

Working name **Keystorm**. You can rename it before Phase 1.

**The line budget is the main constraint.** The userscript is 29,174 lines against a 30k ceiling ([[atc-plus-line-budget]]):

- Removing Flappy frees about 300 lines.
- Target: **≤ 850 lines** in total for Keystorm.
- A **Max view** (1280×800, scaled to fit, like AimLab's) was added on request. It reuses the panel markup with a `data-layout="max"` switch plus about 60 lines of CSS. Packed data lines are cheap, because the budget counts physical lines.

## Game design

### One screen, one menu button (changed 2026-12-18)

- **Compact panel:** one 56 px header row. Before and after a run it holds a chip (`Text · Normal`, with the run length and ghost state) and the Max button. From the first key the same row shows Time / WPM / Accuracy, so the text never moves.
- **The chip opens a menu sheet:** Text | Code, then one row per tier (what it is and how long it lasts), the Ghost switch, Weak keys, and Drill.
- **Max** keeps the full controls row (switch, tier chips, Ghost, best).

**Run length:** a countdown only where the text never ends. A fixed passage ends when you finish it.

| Run | Finish line | Clock |
|---|---|---|
| Text Easy, Normal (word stream) | 60 s | counts down |
| Text Hard | 3 quotes (p, p+11, p+22 mod 28) | counts up |
| Code Easy | 4 one-liners | counts up |
| Code Normal, Hard | 1 whole program | counts up |
| Drill (practice) | 40 words | counts up |

Scores stay `WPM × accuracy² × 10 × tier`, with WPM over the time actually spent, so they still compare within a tier.

| Tier | Text | Code |
|---|---|---|
| Easy | The 200 most common words, all lowercase | Interview one-liners (`reverse`, `isPalindrome`, `unique`) |
| Normal | The ~1k most common words, plus capitals and `.,` | Classic warm-ups, 3–8 lines (FizzBuzz, factorial, anagram, missing number) |
| Hard | Real quotes: full punctuation, numbers, long words | Short interview algorithms (two-sum, binary search, Kadane, balanced parens, merge) |

**Code rules:**
- Press Enter at each line end.
- The next line's leading indent is skipped automatically.
- Monospace face with indent guides.

**Ghost race:**
- Your PB for the current mode and tier is stored as a curve of cumulative correct characters, one point per second (60 ints).
- A faint second caret follows that curve over the current text.
- After the run: "Beat your ghost by +4 wpm" or "Ghost won by 2".

**Drills:**
- The results screen shows a heatmap keyboard of miss rates for each key.
- "Drill these keys" generates practice text weighted toward the weakest keys and bigrams.
- A drill shows a "Practice" badge and saves no records.

### Score and metrics

These are pure functions in core and are unit-tested.

- **Net WPM:** correct characters in completed words, including spaces, ÷ 5 ÷ minutes.
- **Accuracy:** correct keystrokes ÷ all keystrokes. A mistake you later fix still counts as a miss.
- **Score:** `round(netWPM × accuracy² × 10 × tierMult)`, with tierMult 1.0, 1.15 and 1.3 for Easy, Normal and Hard.
  - Example: 92 wpm at 97% on Hard = 1,126 pts.
  - Each tier ranks on its own board.
  - The multiplier only matters for XP and for comparing your own records across tiers.
- **Results screen secondaries:** raw WPM, consistency (100 − CV% of the per-second raw WPM) and per-second WPM samples, drawn as a small chart once at the end.

### Fair play

- Paste and drop are blocked.
- `isTrusted` is required on input events.
- IME composition is ignored.
- A run over 250 WPM, or with fewer than 10 keystrokes, is not saved.

### Records, gist leaderboard and XP

**Storage.** Local bests live in `localStorage.keystorm` = `{ bests: { 'text|easy': {score, wpm, acc}, … }, ghost: { 'text|easy': [..60] }, keys: {…} }`. Add it to `ACCOUNT_KEYS` (line 730).

**Gist keys.** `collectGameModeBests` ([AttendanceTimeCheckerPlus.js:861](AttendanceTimeCheckerPlus.js#L861)) emits six keys: `typist:easy`, `typist:normal`, `typist:hard`, `typist:easyCode`, `typist:normalCode`, `typist:hardCode`.

- This reuses AimLab's suffix pattern (`aim:chaosFps`).
- The bot's `GMB_KEY` regex (`/^[a-z]+:[a-zA-Z]+$/`, sync.yml:192) already accepts these keys.
- The bot merges each key monotonically, so it needs no new sync path.

**Board.** In `LB_BOARDS` (line ~2085):

- Replace the `flappy` row with `typist: { icon: 'g-typist', label: 'Keystorm', unit: 'pts', dims: true, modes: { easy, normal, hard }, notes: {…} }`.
- AimLab's `dims` 2D | 3D toggle becomes a Text | Code toggle. Check how `dims` builds the `Fps` suffix, and generalise it to a per-board suffix such as `dimKey: 'Code'` in a line or two.

**Bot (private repo `github-actions-bot`).** One line: add the six keys to `GMB_CAPS` (sync.yml:208) with cap 3,500. That is 250 wpm × 1.0 × 10 × 1.3, rounded up. The existing rule already stops them rising in a sync with no game played. This follows the pattern used for Snooker's high break and Quick Fire. You push that repo yourself.

**XP.** Add a case using `xpTier` on the score, capped below `AC_MAX_XP_PER_GAME` (300, line 711).

**Achievements.**
- Replace Flappy's slot with two: 60 WPM on Normal and 100 WPM on Hard, both at ≥ 95% accuracy.
- `flapMaster` stays as earned-only. Its check reads stored data.

## Phase 1: design mockups (Design artifact)

1. Call `create_from_type`, slug `bcd2878f-…`, title "Keystorm typing game".
2. Follow the instructions in its result.
3. Draw the screens at AimLab's compact panel width (400, as in `aim-dev/ref/design/AimPanel.dc.html`).
4. Name colors after the widget's tokens (`--att-accent`, `--att-panel`, `--att-inner`, `--att-text`, `--att-ink`; retro uses `--rt-*`).

Keep the design to what is listed here. Unrequested extras have steered designs wrong before ([[liquid-glass-theme]]).

| Row | Screens |
|---|---|
| K1 | Ready: Text \| Code switch, tier chips, Ghost toggle, PB for the selection, "start typing" prompt |
| K2 | Text mid-run: 3-line window; character states for correct, wrong, extra and missed; caret; ghost caret; live HUD with time, WPM and accuracy |
| K3 | Code mid-run (Hard): indent guides, newline glyph |
| K4 | Blur state: "Click to focus" |
| K5 | Results: score and PB delta, WPM, accuracy, raw, consistency, per-second chart, ghost verdict, XP line, buttons for Restart and "Drill these keys" |
| K6 | Heatmap keyboard (panel inside K5 or a sheet) and a drill mid-run with the "Practice" badge |
| K7 | Board: Keystorm tabs Easy/Normal/Hard with the Text \| Code toggle, matching the existing board overlay |
| M1–M3 | Max view, 1280×800: Text mid-run and Code mid-run with large HUD tiles (time bar, WPM, accuracy, ghost ±wpm); Results with the chart and the weak-key heatmap side by side. The compact panel gets a Max button |
| T1–T5 | K2 and K5 in each theme: Aurora dark, Aurora light, Cyberpunk, Retro, Liquid Glass |

Afterwards, review the mockups with you. Then freeze them into `typist-dev/ref/design/` using `list_files`/`read_file`, and write a `ref/README.md` the same way `aim-dev/ref/README.md` is written.

## Phase 2: build in `typist-dev/`

| File | Contents |
|---|---|
| `typist-core.js` | Word lists, quotes, snippets (packed strings), seeded text generator for each mode and tier, metrics and score, ghost curve, weak-key stats and drill generator, storage. No DOM |
| `typist-ui.js` | Panel and its Max layout (open and exit, scale to fit, Esc kept for restart), hidden `<textarea>` input, span rendering, caret and ghost caret, HUD, results, heatmap, XP and board hooks |
| `typist-theme.css` | `--ks-*` tokens for each theme, then the components |
| `load.js`, `reinsert.js` | Copied from `aim-dev/` and adapted: sentinel splice, `--check` |
| `typist-verify.js` | Metrics and score on hand-computed fixtures, generator determinism and tier content, drill weighting, ghost interpolation, storage round-trip, the six gist keys from `collectGameModeBests`, splice byte-identity, static audit of the host wiring |
| `host-run.js` | The real userscript in headless Chrome. Types with CDP `Input.dispatchKeyEvent` through every mode, tier and theme, and saves PNGs |

**Performance rules, from [[atc-text-writes-cost-full-restyle]]:**

- Render each text chunk once as spans.
- A keystroke changes only one span's class.
- The caret and ghost caret move with `transform`.
- Live numbers use CSS counters driven by custom properties, as AimLab's `aimSet` does.
- Never read layout in input handlers. Measure character positions once per line render.
- Gate the build with `aim-dev/perf-check.js`, pointed at the panel.

**Input:**

- Typing goes to the hidden `<textarea>`.
- The global hotkey handler already returns early for `TEXTAREA` ([AttendanceTimeCheckerPlus.js:28949](AttendanceTimeCheckerPlus.js#L28949)), so digits and code symbols never switch games while you type.
- Esc or Tab+Enter restarts the run, handled inside the panel.
- Comments stay terse, with no work logs ([[terse-code-comments-no-work-logs]]).

## Phase 3: remove Flappy and wire Keystorm in

Flappy appears in these places, all in `AttendanceTimeCheckerPlus.js`:

| What | Where |
|---|---|
| Icon | 56 |
| State variables | 189–204, 493–495 |
| High-score store | 621 |
| Core code | 16287–16541 |
| Cleanup case | 19051 |
| `GAME_PANELS` entry | 19093 |
| XP case | 19693 |
| CSS | 26416 |
| About-list entry | 27131 |
| HTML: switch, scoreboard, canvas, controls | 28682, 28697, 28732, 28768 |
| Init | 28943 |
| Hotkeys | 28954, 28966 |

**Plan for each:**

- **Delete** Flappy's code, CSS, HTML, panel entry, board row and cleanup case.
- **Keep the stored data.** Leave `flappyHighScore` in `ACCOUNT_KEYS`, the sync snapshot (847) and `raise()` (1186), so existing synced records still sync ([[atc-sync-security-status]]).
- **Add** for Keystorm:
  - a `typist` entry in `GAME_PANELS` (`noControls`, its own footer)
  - an icon `g-typist`
  - the board row, the six gist keys, the XP case and the achievements
  - hotkey `2` switches to `typist`
- **Splice** with `node typist-dev/reinsert.js`.
- **Record** the decisions in `TYPIST_PLAN.md` at the repo root, following the AIMLAB_PLAN.md pattern.
- **Save memory** after you approve this plan: a feedback memory that you prefer few modes, because clutter kills fun and leaves boards empty. Mirror it to `claude-memory/` ([[memory-backup-in-repo]]).

## Verification

Use `"C:/Program Files/nodejs/node.exe"` (Node 22) for every command. The default `node` here is v10.

1. `typist-verify.js` passes, and `reinsert.js --check` exits 0.
2. `typist-dev/host-run.js` (real Chrome):
   - all six mode and tier combinations complete
   - the ghost caret moves when a PB exists
   - drill text contains the target keys and saves no records
   - digits typed into the game don't switch games
   - paste is blocked
   - the board shows Keystorm with Text | Code tabs
   - the Max view opens, scales, keeps focus while typing, and exits back to the panel
   - PNGs for all 5 themes
3. `aim-dev/perf-check.js` against the panel: a typing run's restyle cost stays near idle.
4. `ludo-dev/verify-all.js` and `pool-dev/sync-verify.js`: no new failures compared with the baseline.
5. A local bot dry-run of `cleanModeBests` and `mergeModeBests` keeps `typist:*` keys, drops values over 3,500, and blocks a rise in a sync with no game played.
6. `wc -l AttendanceTimeCheckerPlus.js` ≤ 29,750.
7. Manual check by you in the portal: play each mode and tier, confirm the scores land on the gist board, check XP, and confirm the Flappy tab is gone.
8. You commit and push both repos yourself ([[atc-three-repo-layout]]).

## Progress (2026-12-16)

**Done, not committed.** The user commits and pushes both repos.

- Flappy is removed from the widget. `flappyHighScore` still syncs, and Sky Captain stays earnable for existing holders.
- Keystorm is spliced in (`reinsert.js --check` is clean): its own tab, hotkey `2`, the board with Easy/Normal/Hard tabs and the Text | Code toggle, six `typist:*` gist keys, XP capped at 150 a run, and the achievements Swift Keys and Storm Fingers. Logout clears its bests, and login restores them from the gist.
- The bot repo's `sync.yml` caps all six `typist:*` keys at 3,500.
- `AttendanceTimeCheckerPlus.js` is 29,646 lines.
- `reinsert.js` now refuses CSS escape sequences that would break the userscript's template literal.
- The results screen keeps focus, so Esc restarts.
- `aim-dev/host-run.js` and `typist-dev/harness-run.js` kill Chrome with `taskkill /T /F` before deleting the profile. Windows keeps the files locked otherwise, and the profiles were filling C:.
- Tests updated for Flappy's removal: `snake-verify.js` (boards, buttons, `ksS`) and `pool-verify.js` (the theme hook allows `ksOnThemeChange`).

**Results:** `typist-verify` 69/69, `sync-verify` 200/200, and the real-widget run passes through Tab, Hotkeys, Scored run, Board and Achievements. `verify-all` has 6 failures, all present before this work, so nothing new.

**Open, small:**

1. ~~Max focus.~~ Fixed: `ksLayout` retries focus every 50 ms (up to 12 times) until the textarea holds it, which covers the host modal's 0.3 s fade. host-run passes 31/31, including Max and Themes.
2. Not yet run: verification step 3 (perf-check on a typing run).
3. Manual portal check (verification step 7).
4. AimLab doesn't clear its bests on logout as Keystorm does. This is a separate follow-up.
5. ~~Caret drift in the compact view.~~ Fixed 2026-12-16: the caret and the ghost now take x from the letter's own `offsetLeft` (falling back to col × width when the letter isn't drawn), and `document.fonts` `loadingdone` triggers a re-measure. Before this, a single measured width drifted over long words on the user's machine; headless didn't reproduce it. A harness check now asserts that the caret sits on the letters (44/44).

## Progress (2026-12-17)

- Code mode now draws short interview problems instead of disconnected lines: 20 Easy one-liners, 14 Normal warm-ups, 14 Hard algorithms (`KS_CODE` in `typist-core.js`). Each run deals them from a shuffled bag, so nothing repeats until the tier's pool is used up.
- Every snippet parses and keeps the 34-column, single-space, 2-space-indent rules; behaviour was spot-checked in node (two-sum, Kadane, merge and others). `typist-verify` 71/71. The userscript is 29,683 lines.
- **Ghosts are per text now.** Each tier has a fixed set of passages: one per Code snippet, one per Hard quote, and 24 each for Text Easy/Normal. A run picks a random passage (never the last one), and its ghost is your best run on that same passage, so a first run on a text has no ghost. The results screen has a **Same text** button to race the ghost you just set; Restart, Esc and Tab+Enter deal a new text. Ghosts stay in this browser (`keystorm.gs`). Loading the update drops the old per-tier `curves` for every user, while bests and the gist are untouched.
- `typist-verify` 76/76, `harness-run` 44/44 (Same text arms the ghost, and Esc gives a new text without one). The userscript is 29,696 lines.

## Progress (2026-12-18): finish-the-passage runs, code notes, one-button menu

Your feedback: 60 s cut Hard programs off around line 4, nothing said what a program does, and the compact panel was mostly controls with blank space under 3 rows of text.

- **Timer rule.** See the run-length table in Game design. `run.end` (word count) marks a passage, `ksDone` ends it on the last correct character or the last separator, and `ksSummary` scores over `run.el`. Ghost records are now `[score, curve, ms]`. The results show the elapsed time, and the ghost verdict is in seconds ("Finished 3.4 s ahead of your ghost").
- **Code notes.** Every `KS_CODE` entry is `[note, src]`, with notes of 32 characters or fewer. The note shows greyed as `// Two sum: indices adding to t` above the code and follows Code Easy's four one-liners. Text modes show `60 s · Space for the next word, not Enter` on that line.
- **Layout.** This departs from the frozen mockups in `ref/design/`.
  - The header is one row, swapping the chip for the HUD while you type.
  - The menu sheet reuses the Weak keys sheet pattern.
  - Rows fill the box: compact text 7 rows at 20 px / 42 px, code 10 rows.
  - Code scrolls only near the bottom, so most programs show whole.
  - The footer legend shows which key moves on.
- **Drills** are always Text (before, a drill started in Code mode used the code font).
- **Migration.** Loading drops v1 ghosts for Code and Text Hard once (behind `v: 2`), because they were recorded by 60 s runs that often stopped mid-passage. Bests and Text Easy/Normal ghosts are kept.
- **Two fixes found by the real-widget run:**
  - The business theme's `!important` sans font (specificity 0,3,1) had been overriding Keystorm's monospace. A 0,4,0 `!important` rule restores it.
  - The retro panel is translucent, so the text showed through sheets. The content under an open sheet is now `visibility: hidden`.
- **Results:** `typist-verify` 94/94, `harness-run` 72/72, `host-run` 41/41 (menu shots and monospace checks in all 5 themes), `reinsert --check` clean. The userscript is 29,776 lines (+80).
