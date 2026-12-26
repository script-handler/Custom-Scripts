# Attendance Time Checker Plus (ATC)

A userscript for the Global Portal. On the attendance page it turns your punches into a live day: time left, when you can leave, a punch log and a mood that changes as the shift goes. Around that it adds an office game suite with a shared leaderboard and, with **Plus**, a themed portal with your own attendance data on every page.

Install: see [INSTALLATION.md](INSTALLATION.md). The loader fetches `AttendanceTimeCheckerPlus.js` from this repo on every load, so everyone always runs the latest `main`. The widget then fetches its companion, `ATCShell.js`, which runs on every portal page. The four premium games are files of their own: each is fetched when you open it, once your account has it.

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

Snake, Breakout, Tetris and the Tasbih come with Plus. Games with a crown are **premium**: open one, press **Request access**, and the admin gives you a 6-digit code to type in there. A game belongs to your account, so set a password first; it then plays wherever you are logged in. You can be logged in on three computers at a time: logging in on a fourth logs the oldest one out.

| Game | Modes |
|---|---|
| Snake | Endless, Walled, Levels; skins |
| 👑 8-Ball, 9-Ball, Snooker, Quick Fire | vs CPU (adaptive), hot-seat, online over the office LAN, tournaments; 10 cues |
| 👑 Shooting Range | three timed courses, a firing line, a long range with two sniper rifles and a quick draw, in first-person 3D |
| 👑 Keystorm (typing) | Text and Code × Easy, Normal, Hard; ghosts, weak-key drills |
| 👑 Ludo | vs CPU (adaptive), 2–4 player hot-seat |
| Breakout | eight walls that come round again harder; ten power-ups; mouse, touch or keys |
| Tetris | a glass case in real perspective; hold, three to come, ghost, a moment to slide a piece that has landed |
| Tasbih | a strand of 33 beads that keeps the count; no score |

- **XP and levels**: XP for each hour worked and for play. Levels carry an office title: Intern, Associate, Specialist, Senior, Lead, Principal, Director, VP, Partner.
- **Achievements**: 44 to earn.
- **Streak**: worked weekdays in a row. Weekends, approved leave and holidays don't break it. Every 5 days in a row banks a **streak freeze** (up to 2) that covers a missed day.
- **Today's tasks**: an easy, a medium and a hard task each day, the same for everyone: +200, +300 and +500 XP, with progress bars in a pop-up.
- **Leaderboard**: total XP plus a board per game and tier, synced through a GitHub gist by a bot. Passwords never leave the browser (only a salted hash is sent).
- **Player cards and chat**: a row opens a card with that player's cover image (your own from a file or an image link), rank and rarest medals. **Message**, or the chat button on the board, opens a chat with anybody on it. A message takes about 30 seconds, is stored encrypted, and is deleted after 7 days; the admin can read it.

## Themes

Glassmorphic Aurora, Liquid Glass, Cyberpunk HUD, Just Business and Material You, each with its own settings in Settings › Theme.

## For developers

`main` holds what every browser loads and nothing else. The premium games are there as locked files (`ATC*.atc`). Their sources, the tests, tools and plans, and the LAN game server are in a **private** repo, on its development branch.

| File | What |
|---|---|
| `AttendanceTimeCheckerPlus.js` | The widget (one IIFE), with the small games in it |
| `ATCShell.js` | The portal-wide companion: chip, Web Theme, portal data |
| `ATCPool.atc`, `ATCRange.atc`, `ATCLudo.atc`, `ATCKeystorm.atc` | The premium games, encrypted. Generated by `tools/games.js` in the private repo |

- **Fetched when opened**, and only with a key. The widget knows each file's version (`GAME_FILES`), asks for exactly that one, opens it with this browser's key and runs it inside its own scope. It takes what else it needs from beside itself: a widget loaded from a branch takes the branch's files.
- **The key** comes from the sync bot, for one browser at a time, wrapped with that browser's own secret. A changed copy of the widget has nothing to open the files with.
- **Resting when another game takes the panel.** A game stops drawing, listening and sounding, and stays in memory (2 to 4 MB each): you come back to the very moment you left, at once and without a connection.
- **Pushed together.** The widget and all four files belong in one commit. A page that was open during a release runs a new file only if it still fits; if what the two share has changed, the panel says "ATC has been updated" and offers a reload.

`docs/archive/` holds older guides kept for history.
