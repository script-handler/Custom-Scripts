# ATC Shell vs Screens v2: gap ledger

One row per design element. Status values:
- **todo**: not started
- **css**: styled
- **injected**: built by the shell
- **verified-live**: confirmed on the real portal from screenshots
- **won't-do** (with the reason)

Fixture caveat: a re-parsed capture moves invalid nesting (e.g. the profile's <p> inside <tr>), so such rows can differ from live.

A row reaches `verified-live` only after `compare.js` (design | ours on the real-DOM fixtures) and a live screenshot agree. Design references are in `compare-out/design-*.png`.

## Shell-wide
| Element | Design | Status |
|---|---|---|
| Theme tokens (colour, shape, type, springs) | `x-tokens.css` | verified-live |
| Navbar time chip + popover | XChip | verified-live |
| Nav: brand badge shape, tonal icon tiles, Assign Practice pill, shaped avatar | Timeline v2 nav | css (compare ✓): badge, Assign Practice tile-3 pill |
| Sub-header: glass toolbar pill with icons, "active on eGP" chip | Timeline v2 | css (compare ✓): menu button + links as one pill, users chip |
| Sidebar rail: tonal, selected pill | XRail | css |
| EGP icons → Material Symbols: navbar (by title), users chip, Assign Practice, rail (by title), menu toggle, comment / like images | M3 icons | css (compare ✓): REPAINT masks a symbol onto the host svg/img, which keeps its box and events; unlisted titles keep EGP's drawing |
| USA map + zone clocks | Timeline v2 | css + injected (stand-in ✓): the raster takes the primary's hue (--x-map); EGP's clocks are timeanddate.com iframes (out of CSS reach), hidden for themed Intl clocks of the same zones; they wrap, never clip |
| Attendance Date From / To (input-group fields) | XField | css (compare ✓, injected markup): filled field, label clear of the value, placeholder only on focus, calendar add-on as an icon button |
| Navbar chip: Float | XChip | injected (stand-in ✓; its label was blanked by paint()'s data-k, now data-act): opens the widget's float off Attendance with the shell's time and colours (ATC.float / ATC.worked / ATC.vars) |
| Float window: narrower, face closes it | widget | done (stand-in window ✓): 240 × 80; label hides under 230px, rail under 170px; the face is a close button; no inner ring |
| Company awards laid out as Promotion (tabs, add, More, pager, person tiles) | Timeline v2 | rendered (compare ✓, stand-in ✓); Idea Nomination keeps the host card (its popovers live there); the add-award modal stays reachable (display:contents) |
| Carousel arrows left in restyled cards | Timeline v2 | css (stand-in ✓): the views' 28px pager button with a chevron |
| Laptop layout (1600 / 1440 down) | — | css (compare --width=1366/1536 ✓): time card values drop under the countdown (container query), leads, tabs, spotlight peeks, USA zoom, health, Assign Practice icon-only, Attendance header and legend wrap; widget workspace two columns at 1380 down |
| Web Theme toggle (Plus): Settings › Theme, page skin on or off | widget setting | done (stand-in ✓): `webTheme` pref, row shown to Plus only; off removes every page mark live (`unskin`) |
| Loader: EGP's blockUI `images/loading.gif` (and the request widgets' inline copies) → M3 loading indicator, every route | `xLoader` in `x-tokens.css`; m3 loading indicator | css (compare `--loader` ✓, stand-in ✓): contained 72px over a surface veil, uncontained 38px inline; Material/Aurora morph the M3 seven, Cyberpunk its angular set, Business without overshoot |
| Portal-wide skin: every route, keyed on elements (cards/BS3 boxes, nav-tabs, tables, status cells, select2, autocomplete list, date field add-on + eonasdan popup, Highcharts series/axes/tooltip); paint only | x-tokens roles | css (compare lr ✓ my-dark, aurora-light, cyber: 0 light leftovers); Chart.js canvases won't-do (pixels out of CSS reach, no global) |

## Timeline
| Element | Design | Status |
|---|---|---|
| Profile: hero background, 76px avatar with gradient ring, 24px display name | XProfile | css (compare ✓ my-light, aurora-dark, cyber) |
| Profile: status chips (Good Performer, Since, JD) | XProfile | injected (status chip); host Joining/JD restyled as chips |
| Profile: Missing I/O on a badge shape | XProfile | css (compare ✓) |
| Profile footer: Bonus with visibility + info icons, Vault and More info text buttons | XProfile | css (compare ✓ my-light, aurora-dark, cyber, biz): EGP's svgs keep the events and paint Material icons by mask; the bonus popover hangs under the row (EGP pinned it at top:288px over the icon, so hover flashed), takes no pointer, and hides while ngx parks it at -10000px |
| Profile: 4-column details grid | XProfile | rendered (compare ✓), masked values only |
| Time card | XTime | verified-live |
| Co-workers: 52px shaped tonal avatars, one shape each | Timeline v2 | css (compare ✓): photos stay (host hover popovers), online dot outside the shape |
| Team members: empty state with icon tile | Timeline v2 | injected (compare ✓); the design's "ask your lead" hint left out: EGP has no such data |
| Leadership rows in tiles; supervisor in a tile-2 panel | Timeline v2 | rendered (compare ✓); online dot from the host's `.fig-pod.active`, as on co-workers |
| Awards: tiles with star badge | Timeline v2 | css (compare ✓), host carousel kept |
| Connected tab groups (filled selection) | Timeline v2 | css |
| Stock: 44px price, delta chip, 52w chip | Timeline v2 | rendered (compare ✓); no delta chip: EGP has no change data |
| HR & Compliance: icon tiles | Timeline v2 | verified-live; the list fills the card (EGP caps it at 80px) |
| Approval: icon tile + "All caught up" | Timeline v2 | rendered when empty (compare ✓) |
| Performance rings + connected toggles | Timeline v2 | verified-live (rings) |
| Spotlight tiles, Birthday icon tile | Timeline v2 | rendered (compare ✓): spotlight pick; peeks are the next two days' photos; ‹ newer · › older pager, › dropped on the last day (EGP throws there), birthday when empty |
| Happening: rows in tiles with icon tiles | Timeline v2 | css (compare ✓) |
| Health: icon tiles, values in the number font | Timeline v2 | css + injected icon tiles (compare ✓) |
| Careers: hero card, 64px number | Timeline v2 | rendered (compare ✓) |
| eGP Knowledge: icon tile | Timeline v2 | rendered (compare ✓); "1 of 20" is the item, not a chapter |
| Promotion: people in tiles | Timeline v2 | rendered (compare ✓): tabs, pager, wishes button |
| USA: zone chips, map in primary-container | Timeline v2 | todo |
| Documents: count in an ok-container shape | Timeline v2 | rendered (compare ✓) |
| Recognition: big numbers | Timeline v2 | css (compare ✓) |
| Special offers: colour tiles with blobs | Timeline v2 | rendered (compare ✓): all offers as tiles (the design's third is a blank peek; ours keeps its text), two-line labels, history button |
| Market place: icon tiles with counts | Timeline v2 | rendered (compare ✓) on Market place; Ride share keeps the host card |
| Events: colour tiles | Timeline v2 | rendered (compare ✓): views · rating, pager tiles |
| Weather: connected city buttons, hourly | Timeline v2 | css (footer cards, city pills, no table rule under the hours) |
| Food menu: day chip | Timeline v2 | todo |
| Prayer: next prayer chip | Timeline v2 | css |

## Attendance
| Element | Design | Status |
|---|---|---|
| Side drawer with an active pill | XRail drawer | css + icons (compare ✓) |
| "Attendance" in 30px display type | Attendance v2 | css (compare ✓) |
| Filled M3 fields with indicator line | Attendance v2 | css (compare ✓); host labels kept ("Select Member") |
| Submit: 48px with icon; Open in Excel split button | Attendance v2 | css (compare ✓): Excel moves to the top right as a tonal button; no split chevron, EGP has no export menu |
| Bento: 4 titled group cards (first is hero) | XBento | injected (compare ✓); tiles size to content, so Aurora's wider digits never overflow (the design does) |
| Bento tiles: 36px icon shape, 34px number + unit, label | XBento | injected (compare ✓); deltas against the shift: total hours, MTD avg, absents ✓ |
| Bento: Hours % wave bar | XBento | injected (compare ✓) |
| Search: 48px filled pill | Attendance v2 | css (compare ✓), design placeholder (the host search matches every field) |
| Legend as filter chips with counts | Attendance v2 | injected (compare ✓): chips filter the rows; "N records · date range" |
| Two-column layout (panel 560px left, table right) | Attendance v2 | css (compare ✓) while game mode is off and the viewport ≥ 1560px; game mode keeps its full-width workspace until P3 |
| Table: card container, tile-2 header in display type | XTable | css (compare ✓) |
| Table: shape marker column | XTable | css + row tags (compare ✓, stand-in ✓) |
| Table: In/Out icons, WFH / short / extra chips | XTable | css + row tags (compare ✓ extra; WFH/short on the stand-in: the fixture month has none) |
| Table: leave and absent as merged chips | XTable | injected chip + host note (compare ✓, stand-in ✓) |
| Pager: connected group, current page filled | Attendance v2 | css (compare ✓) |

## Leave Record
| Element | Design | Status |
|---|---|---|
| Generic skin (tiles, rings, fields, table, pager) | — | css (compare lr ✓) |
| Header + actions, Balance rings (used ÷ total, days left), 8 month counts | Leave Record v2 (Design canvas; `ref/design-v2/Leave Record v2.dc.html`) | injected (compare lr ✓ my-light/dark, aurora-dark, cyber, biz; 0 light leftovers): read from the host tiles; buttons, Absents › View and Off days › Dates click the host's; Off days hints in the theme tooltip |
| Filter row as a toolbar card; search + Excel in the list header; host pager | Leave Record v2 | css: the host's own fields (ngModel) stay in place, filled fields shared with Attendance (ATL) |
| Leave list: dates, type icon, duration, reason, status chip, HR remarks, modified, edit/delete; status chips (All / Approved / Pending / Rejected); empty states | Leave Record v2 | injected (eval ✓ 12/12): cells found by header text; date link, edit, delete forwarded, disabled mirrored; redraws on host change; Web Theme off restores EGP |
| US / Sri Lanka offices' legacy block | — | won't-do: generic skin only (no capture) |

## Later phase
| Element | Design | Status |
|---|---|---|
| Widget panel per theme | XPanel | todo (P3) |
| Settings side sheet | XSettings | todo (P3) |
