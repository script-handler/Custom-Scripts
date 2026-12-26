# Attendance Time Checker Plus (ATC)

A userscript for the Global Portal. On the attendance page it turns your punches into a live day: time left, when you can leave, a punch log and a mood that changes as the shift goes. Around that it adds an office game suite with a shared leaderboard and, with **Plus**, a themed portal with your own attendance data on every page.

Install: see [INSTALLATION.md](INSTALLATION.md). The loader fetches `AttendanceTimeCheckerPlus.js` from this repo on every load, so everyone always runs the latest `main`. The widget then fetches its companion, `ATCShell.js`, which runs on every portal page. The two big games are files of their own, `ATCPool.js` and `ATCRange.js`: they are fetched when you open them, and leave the page again when you switch to another game.

## Your day (everyone)

- **Countdown and "Complete at"**: worked time, time left, overtime, and the shift's end time (later when you take breaks). A gap of 6 hours or more restarts the count.
- **Punch Log**: each session with its check-in, check-out and break. It updates when you punch, with no reload needed.
- **Shift Duration**: Settings › General. **Auto** (the default) uses your office timing from the portal (Plus); without it, Auto is 8h. The fixed lengths (4h–15h) are still there for a short-leave day or overtime.
- **Float window**: an always-on-top timer (Picture-in-Picture) that keeps ticking in another tab.
- **Mood**: faces that change through the shift, then the overtime clown.
- **Desk card**: your own image and rotating quotes.

## With Plus

Plus is a per-browser licence (or a login on the leaderboard). Everything below uses **only your own data**: the same portal requests your own pages make, with no employee id sent, so the portal answers for whoever is logged in. Nothing is sent anywhere else, and ATC never submits anything on your behalf.

- **Web Theme**: Timeline, Attendance, Leave Record and every other page follow your Display Theme (Settings › Theme › Web Theme turns it off).
- **Navbar chip**: your countdown on every page; its popover holds the rest.
- **Auto shift**: your office start to end, minus today's approved short leave. Achievements and XP milestones use it too.
- **Missing punches**: a count on the chip and a notice on Attendance, before they become absents.
- **My requests**: leave, late sitting, early coming, vehicle pass and resignation statuses from the last 30 days in one list, waiting ones first, with a toast when one changes. A vehicle pass drops off once it is issued. "Notify me" adds desktop notifications.
- **Late-sitting nudge**: 15 minutes past your shift with no request today, a button opens the portal's own Late Sitting form.
- **My month**: a calendar of the month, attendance % (present ÷ (present + absent), as the Ops Dashboard counts it; holidays don't count), late days, average hours and times, extra hours approved or not, copy and CSV.
- **Leave**: your balances, and a planner that shows what a range costs, weekend days under the sandwich rule included.
- **End of shift**: a toast (and a desktop notification, if allowed) at 0:00 and at +10 minutes; the countdown also sits in the tab title.
- **Today**: your next meeting, and renewals the portal flags (CNIC, vehicle pass).
- **Ctrl+K**: jump to any portal page by name.

## Games and progression (Plus)

| Game | Modes |
|---|---|
| Snake | Endless, Walled, Levels; skins |
| 8-Ball, 9-Ball, Snooker, Quick Fire | vs CPU (adaptive), hot-seat, online over the office LAN, tournaments; 10 cues |
| Shooting Range | three timed courses, a firing line, a long range with two sniper rifles and a quick draw, in first-person 3D |
| Keystorm (typing) | Text and Code × Easy, Normal, Hard; ghosts, weak-key drills |
| Ludo | vs CPU (adaptive), 2–4 player hot-seat |
| Breakout | eight walls that come round again harder; ten power-ups; mouse, touch or keys |
| Tetris | a glass case in real perspective; hold, three to come, ghost, a moment to slide a piece that has landed |
| Tasbih | a strand of 33 beads that keeps the count; no score |

- **XP and levels**: XP for each hour worked and for play. Levels carry an office title: Intern, Associate, Specialist, Senior, Lead, Principal, Director, VP, Partner.
- **Achievements**: 44 to earn.
- **Streak**: worked weekdays in a row. Weekends, approved leave and holidays don't break it. Every 5 days in a row banks a **streak freeze** (up to 2) that covers a missed day.
- **Today's tasks**: an easy, a medium and a hard task each day, the same for everyone: +200, +300 and +500 XP, with progress bars in a pop-up.
- **Leaderboard**: total XP plus a board per game and tier, synced through a GitHub gist by a bot. Passwords never leave the browser (only a salted hash is sent).

## Themes

Glassmorphic Aurora, Liquid Glass, Cyberpunk HUD, Just Business and Material You, each with its own settings in Settings › Theme.

## For developers

`main` holds only what runs: what every browser loads, and the game server with the rules it reads. Sources, tests, tools and plans are on the development branch (`feat/zombies-phase-0`), which stays.

**Releasing:** commit on the development branch, then `node tools/release.js` shows what `main` would get, and `node tools/release.js --commit "message"` makes that one commit on your local `main`. Pushing `main` is the release. Never merge the branch into `main`: that brings all of it along.

| Folder | What |
|---|---|
| `AttendanceTimeCheckerPlus.js` | The widget (one IIFE), with the small games in it |
| `ATCShell.js` | The portal-wide companion: chip, Web Theme, portal data |
| `ATCPool.js`, `ATCRange.js` | Pool (with Snooker, 9-Ball, Quick Fire) and the Shooting Range. **Generated, never edited by hand** |
| `pool-dev/`, `aim-dev/` | Their sources. `node tools/games.js` makes both files, and the little of them that stays in the widget |
| `snake-dev/`, `typist-dev/`, `ludo-dev/`, `cyber-dev/` | Game and theme sources, spliced into the widget by each folder's `reinsert.js` |
| `shell-dev/` | ATCShell's tools: `host-run.js` (a stand-in portal with the real scripts), `compare.js`, the gap ledger |
| `mp-server/` | The LAN server for online cue games |
| `tools/` | `games.js` (above), `release.js` (what goes to `main`), `games-run.js` (loading, leaving and coming back to them in a real browser), `attendance-verify.js` (the attendance day, XP, streaks), `page-perf.js`, `games-key.js` |

### The games in files of their own

- **Fetched when opened.** The widget knows each file's version (`GAME_FILES`), asks for exactly that one, and runs it inside its own scope. It takes what else it needs from beside itself: a widget loaded from a branch takes the branch's files, one from `shell-dev/serve.js` that server's.
- **Resting when another game takes the panel.** It stops drawing, listening and sounding, and stays in memory (2 to 4 MB each): you come back to the very moment you left, at once and without a connection. Unloading it was tried and measured: it saved little, and made coming back take up to a second on a slow PC.
- **Pushed together.** The widget and both files belong in one commit. A page that was open during a release runs the new file only if it still fits; if what the two share has changed, the panel says "ATC has been updated" and offers a reload.
- **After any change** in `pool-dev/` or `aim-dev/`: `node tools/games.js`. It also checks that every name either side uses is there; `--check` only looks.

### Kept elsewhere

Test pictures, temp data, saved portal pages, design references, the plans and Claude's notes are not in this repo, because it is public. They are in the private `atc-admin` repo, on its branch `dev-dump`, folder `dev-dump/`: its README says where each part goes back, and `restore.sh` puts it there. The folders this repo ignores (`.gitignore`) come from there. The LAN server's certificate is in no repo; `mp-server/make-cert.sh` makes one for each PC.

Run the verify scripts with a modern Node (`"C:/Program Files/nodejs/node.exe"` here; the `node` on PATH is v10). Each folder's README lists its checks. `docs/archive/` holds older guides kept for history.
