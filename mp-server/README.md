# mp-server: LAN server for online Pool, Snooker, Ludo and the Shooting Range's squads and teams

Two coworkers on different office PCs can play 8-Ball or Snooker against each other from the attendance widget. One PC runs this small server. Everyone else connects to it from **Game mode › Online** in the pool panel.

The physics is deterministic, so the server never simulates anything. It only relays moves between the two tabs: each move is the exact strike, a foul choice or a timeout, a few hundred bytes. Both tabs play every move through the same rules. After each shot the shooter also sends its settled table, so a tab that drifted is corrected (in testing it never had to be).

## Running the server (one PC)
Run these in Git Bash, from the repo folder:

```
bash mp-server/make-cert.sh                                  # once: a certificate for this PC's IP
"/c/Program Files/nodejs/node.exe" mp-server/server.js       # or double-click mp-server/start.cmd
```

- **Use this exact Node.** It must be `C:\Program Files\nodejs\node.exe`: the domain firewall's inbound allow rule names that program. The bare `node` on PATH is v10 and isn't covered.
- **Port:** 7777 (wss://). The server prints its address on start.
- **Starting automatically:** add `start.cmd` to Task Scheduler with the trigger "At log on".
- **State is in memory.** Restarting the server ends any match in progress.
- **Pages allowed to connect:** `https://globalportal.mtbc.com`, and localhost or `file://` pages for development.

## The server list (optional)
A server can list itself, so players don't need its address. Without a host key it stays unlisted and everything else works as before.

1. Make a long random key. Add it to the bot repo as the secret `SERVER_HOST_KEY`.
2. Put the same key in `mp-server/certs/host-key.txt` (git-ignored) on the host PC, or in the `ATC_HOST_KEY` environment variable.
3. Restart the server. It says "Server list: sent to the bot", and shows on the Online screens about 30 seconds later.

- **What is published:** the PC's name, its LAN address and port, and the time, as `server-<addr>.json` in the leaderboard gist. Anyone who has the gist's id can read it. `ATC_HOST_NAME` sets another name, `ATC_HOST_ADDR` another address.
- **Coming off the list:** Ctrl+C or closing the window removes the entry. After a crash it stays, shown as not answering, for up to 2 days; a running server announces itself again every day.
- **Who can be listed:** only holders of the key. A tab sends its Plus secret to the server it joins, so give the key only to people you trust to host.
- **In the widget:** the list is read when the Online screen opens, every minute while it stays open, and on **Refresh**. Nothing is joined without a click.

## Joining (each player, once)
1. Open `https://<server-ip>:7777` in Chrome and click **Advanced → Proceed**. The page says "✓ Certificate accepted". The certificate is self-signed, so Chrome has to be told to trust it once.
2. In the pool panel, open **Game mode › Online**. Press **Join** beside a listed server, or type its address (e.g. `172.16.3.132`) and press **Connect**. It reconnects by itself next time. A listed server that shows **Open** hasn't had its certificate accepted in this browser yet (step 1), or is off.
3. Pick **Best of** (1, 3 or 5). The game is whichever one the header switch shows: 8-Ball or Snooker, with ⚙️'s reds.
4. Press **Challenge** beside a colleague. They get an invite over their table with **Accept** and **Decline**.

## In a match
- **Turns:** each tab plays only its own turns. The other player's cue moves live on your table, and the hint says "Ali is aiming" or "Ali has ball in hand".
- **Shot clock:** it runs only on the tab whose turn it is, using that player's ⚙️ setting.
- **Next frame:** either player can press **NEXT FRAME** (or **REMATCH** once the best-of is decided).
- **Reload:** the tab rejoins the room and replays its moves to the same table. A frame is never paid twice.
- **Dropped connection:** the other player's card reads "Reconnecting 2:41". After 3 minutes the room closes and the player still there wins the live frame by forfeit.
- **Leaving:** **Leave match** (in the Online tab or the frame-over dialog) concedes the live frame.
- **Records and XP:** each tab files its own result, `poolNetRecord` / `snookerNetRecord`, plus an `online` count in `poolWinsByMode` / `snookerWinsByMode`. That count syncs as `pool:online` / `snooker:online`. XP is per frame, as in 2 Players. No per-pot XP is paid online.

## Ludo tables
Ludo uses the same server, address and connection. In the Ludo panel, open the menu (the button that shows the mode) and pick **Online**.

- **Tables:** open one for 2, 3 or 4 seats, or join one from the list. It starts when it is full, or the host starts early and CPUs take the empty seats. Colours are drawn at random.
- **Dice:** the server rolls them, so no tab can choose its own.
- **Rules:** the host's ⚙️ rules apply to everyone.
- **Clock:** 20 seconds a turn; after that the move is made for you.
- **Dropped connection:** the seat is held for 3 minutes and played meanwhile, then the CPU takes it over.
- **Leaving:** loses the game, unless your pieces are all home. The last player left at the table wins.
- **Rematch:** the host taps the board once the game is over.
- **Records:** `ludoNetRecord`; wins sync as `ludo:online`.
- **Updating:** the server must be restarted once with this version. An older one ignores Ludo, and the menu says so.

## Squads (Shooting Range, Last Shift)
The same server, address and connection. In the Shooting Range's menu pick **Zombies**, then **Squad**.

- **Squads:** open one for 2, 3 or 4, on the street or on the island, or join one from the list, which says where it is. The host starts. A free seat can also be taken while they play: you watch until the wave is over.
- **The server plays the match.** Unlike Pool it does not only relay: it runs the range's own rules (`aim-dev/rules.js`) 30 times a second and decides hits, health, waves and points. A tab sends only what its player does.
- **Ammunition** is limited and shared out by the server: a bag on the ground is his who walks over it first, in a box there is a share for each of you, in one from a plane a special gun too. Boxes stay until everybody has had his share, in Team Deathmatch to the end; only what the dead leave goes, within a minute.
- **Healing:** **H** puts on a pack. By itself health comes back late and slowly.
- **Going down:** without health you lie there for 30 seconds. A mate beside you holds **E** for three seconds and you are up again with 50. Otherwise you are out until the wave is over. Everybody down ends the shift.
- **No pause:** Esc opens the menu over the game. After 5 seconds without a sign of you your player stands still and cannot be hurt; the seat is held for 3 minutes.
- **Same version:** server and tabs must have the same rules, or joining says so. After an update of the widget restart the server from the same version of this repo.
- **On the PC that runs it:** the whole repo, not only this folder: the server reads the rules from `aim-dev/` and two files of `pool-dev/`. The Node above (22 here; older than 18 will not do), nothing to install. When it starts it says `Squads (Shooting Range): ready`.
- **Load:** a squad of four with 33 of them about costs some 4% of one core on the development PC (not measured on an office one), and 25 to 40 KB a second to each player, more with more players.
- **Records:** your best points as `aim:hordeSquad`; XP by the wave, 8 more for each mate picked up (40 at most).
- **Try it alone:** `node aim-dev/squad-local.js 2` starts a server for this PC only, two bots as mates, and the game.
- **Checks:** `node mp-server/test-range.js` (whole tabs without a screen, Node 22, about a minute).

## Teams (Shooting Range, Team Deathmatch)
Red against blue, at tables on the same server. In the Shooting Range's menu pick the tab **Teams**.

- **Sides:** 1 to 4 on each, any split; the smaller side gets no help. Take a seat on either side; the host starts once each side has somebody. A free seat can also be taken while they play: you come in after one return, 4 seconds.
- **Winning:** first to 20, 30, 35 or 40 kills, by the size of the bigger side. After 8 minutes the side that leads; at a tie the next kill. When a side is empty the other has won if at least 2 minutes were played; before that it does not count.
- **Ammunition:** you come back with part of a full bag. The fallen leave a pack, and from the 40th second on a box comes down by parachute between the sides, the next one 75 seconds after the last is gone. Whoever opens it (hold **E**) gets a special gun and fills his bag; his side gets a little.
- **Hits:** the server decides them, with everybody put back to where the shooter saw him, by up to 0.45 seconds: what you hit on your screen counts.
- **The map:** `aim-dev/range-yard.js`. Without it the server plays squads only, and says so when it starts.
- **Load:** less than a squad: 4 against 4 costs 2 to 3% of one core on the development PC and 16 KB a second to each player.
- **Try it alone:** `node aim-dev/teams-local.js 2v2` starts a server for this PC only and the game, with bots on both sides; `1v3 good` for another split and better ones.
- **Checks:** `node mp-server/test-teams.js`. For its numbers: `node mp-server/tune-teams.js 2 3 8` (eight games on the rules alone) or `guns`.

## Files

| File | What it is |
|---|---|
| `server.js` | Lobby, challenges, rooms with an ordered move log, reconnect hold, origin check, rate limit. The protocol is in its header. |
| `ludo.js` | Ludo tables: seats, dice, the move log, absent seats. The protocol is in its header. |
| `range.js` | Squads and teams: tables, the match and its loop, what every tab is told, looking back for shots. The protocol is in its header; what both sides do alike is the first part of `aim-dev/range-net.js`. |
| `announce.js` | Puts the server on the widget's server list, through the sync bot. |
| `ws.js` | A minimal RFC 6455 WebSocket with no npm dependencies; npm is unreliable behind the office's TLS proxy. |
| `make-cert.sh` | The self-signed certificate, written to `certs/` (git-ignored, since the key is private). |
| `start.cmd` | Starts the server with the right Node. |
| `test.js` | Server tests: two fake clients through lobby, challenge, moves, reconnect, expiry, origin, Ludo tables, flood. |
| `test-range.js` | Squads: whole tabs played by bots, with delays, cut lines, rubbish. `squad 3 50` plays one whole shift. |
| `bots-fetch.js` | The bots' heads out of the game (`aim-dev/range-mind.js`), as a module; what one goes for when its ammunition runs low is for both kinds of bots. |
| `test-teams.js`, `bots-teams.js`, `tune-teams.js` | Teams: the rules alone, tables, cut lines, whole games of bots (`game 2 3 50`), and whether a hit on the screen counts (`hits 150`); the bots' heads; lengths, returns and guns for tuning. |
| `probe.js`, `probe-client.js`, `bridge.html` | The Phase 0 connectivity probe (see below). |

The client side is `pool-dev/pool-net.js`, with the engine's online mode in `pool-dev/pool-game.js`. Its tests:
- `pool-dev/net-verify.js`: two whole engines through this server, headless.
- `pool-dev/net-browser.js`: two real Chromes clicking through the UI.
- `ludo-dev/net-verify.js`: whole Ludo engines (`ludo-dev/ludo-net.js`) through this server, headless.

## Phase 0: does another PC get through?
Checked on 2026-10-08. A coworker's PC (172.16.3.23) reached FCU-R8-09 (172.16.3.132) over every route, and the direct `wss://` route is the one used. To test a new host PC:

```
bash mp-server/make-cert.sh
"/c/Program Files/nodejs/node.exe" mp-server/probe.js
```

On a second PC:
1. Open `https://<host-ip>:7777` and click **Advanced → Proceed**.
2. On the portal page, press F12 and paste `probe-client.js` into the console. Set `HOST` first.
3. If A1 and A2 pass, that PC can play. If nothing passes, and the probe's console shows no line from the second PC's IP, the host's firewall is blocking inbound connections.

**Why it works here:** the portal resolves to 172.16.1.142, an internal address. So a portal-to-LAN connection is private-to-private, and Chrome shows no local-network prompt. The domain-profile firewall blocks inbound by default, but the local allow rule for `C:\Program Files\nodejs\node.exe` is honoured.
