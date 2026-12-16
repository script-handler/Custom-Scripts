# Design reference

`design/` is a frozen copy of the Design canvas *"Keystorm typing game"*
(<https://claude.ai/artifact/DwJEybSDWMcgiQRrmA9TYX>, version `1797405696-644d`), copied on 2026-12-16 from the
files that were published to it. No file was truncated.

Build against this copy, not the live canvas. The `.dc.html` files render only inside the Design editor; read
them for exact numbers, tokens and layer order.

| file | what it is |
|---|---|
| `canvas.json` | the index: row K (compact panel, Aurora dark), row T (the other themes), row M (Max) |
| `Main.dc.html` | the compact panel, every state through its `screen` prop: `ready`, `typing`, `code`, `blur`, `drill`; holds the theme token map `KS_THEMES` |
| `Ready`, `Code`, `Blur`, `Drill.dc.html` | K1, K3, K4, K6b: `Main` with one `screen` each |
| `Results.dc.html` | K5: score, four stats, WPM-per-second chart with ghost and errors, ghost verdict, XP, Restart and Weak keys |
| `Keys.dc.html` | K6a: the weak-keys sheet (heatmap, weakest three, Drill / Back) |
| `Board.dc.html` | K7: the leaderboard overlay with Easy/Normal/Hard tabs and a Text \| Code toggle |
| `Theme*.dc.html` | T1–T5: K2 and K5 in Aurora light, Cyberpunk, Liquid Glass, Just Business, Material You |
| `Max.dc.html` | M1–M3: the 1280 × 800 Max view (`screen`: `typing`, `code`, `results`); `MaxCode` and `MaxResults` wrap it |

The canvas's numbers are sample data. The real ones come from `typist-core.js`: the score formula, tier
multipliers, the 60 s run and the bests.

**Deliberate departures:**
- **Colours come from the widget.** The build reads the host's `--att-*` tokens, which every display theme
  sets, instead of carrying the canvas's `KS_THEMES` map. Max copies those values onto its frame.
- **Panel size.** The games column is 368 px wide, not 400. The panel fills that width, is 480 px tall, and
  measures how many characters fit on a line.
- **Material You.** The canvas's Material colours were an approximation. The build uses whatever the widget's
  Material theme sets.
- **Board (K7).** It will be the widget's own board overlay, with the 2D | 3D toggle used as Text | Code, as
  AimLab's board does.
