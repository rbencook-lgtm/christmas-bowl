# Christmas Bowl: Tournament App Spec (v1)

**Goal:** Run a casual pickleball tournament from one MacBook: enter names, get a fair random schedule, record scores and crown 1st, 2nd and 3rd.

**Where it runs:** On one shared device at the courts: a MacBook in Chrome, or an iPhone or iPad from the Home Screen. No accounts or logins, and no internet needed after the first load. Each device keeps its own tournament; devices don't sync. Anyone can walk up and enter a score. Progress saves automatically on that device and survives closing or refreshing the browser.

## 1. Setup
- Add, edit and remove player names. Duplicate names are blocked.
- Every setting below can be changed. These are only the starting values:

| Setting | Default |
|---|---|
| Doubles or singles | Doubles |
| Courts | 2 |
| Games per player | 4 |
| Minutes per game, including changeover | 15 |
| Body-bag gifts, Christmas theme only (section 5) | On |
| Theme | Christmas |

- **Minutes per game is only used to estimate how long the tournament will take.** It is not a timer and never affects play. Use it to pick settings that fit the time you have.
- A live estimate shows total games, rounds, playing time and finish time if started now.
- If games don't divide evenly, the app says so, suggests numbers that do and lets you continue anyway.

## 2. Schedule
Partners are random and change every game. When rules conflict, this is the priority:
1. Everyone plays the same number of games.
2. No repeat partners.
3. Nobody sits out twice in a row.
4. Waiting players can start early when a court opens.
5. Opponents vary.

- **Uneven numbers:** a few players get one extra game. It is their last scheduled game, it is labeled, and it doesn't count toward their own standings. It counts normally for the others.
- **When a court opens,** the app highlights the next game whose players are all free.
- If a rule can't be met (for example, too many players for the courts), the app says so before the start.

## 3. Game day
- The main screen shows games on court now, who is up next, who is sitting out and time remaining.
- Enter both scores and the app picks the winner. Ties are not accepted. Unusual scores get a warning but are allowed.
- Finished scores can be corrected.

## 4. Standings
Players are ranked individually, in strict order. Each step is used only if players are still tied after the one before:
1. **Games won.** Always decides first.
2. **Total individual points** across all counted games, wins and losses.
3. **Point differential** (individual points minus points allowed).

- Anyone still level is shown as tied, to be settled off the app.
- The final screen shows a 1-2-3 podium with a plain reason for each place, plus the full table.
- Results can be copied as text for the group chat.

## 5. Body-bag gifts
This rule exists only in the Christmas theme. Other themes hide it and ignore any recorded hits.

Hitting an opponent with the ball costs the hitter a point, given as a "gift" to the player they hit.
- Record who hit whom during the game or when entering the score. Each hit moves one point.
- Only **individual** points move. The game score and the winner never change.
- Example: a game ends 11-5 and a winner hit one of the losers. The hitter gets 10 individual points, their partner 11, the player hit 6, and that player's partner 5.
- It can be turned on or off. Turning it off mid-tournament ignores recorded hits, and turning it back on restores them.

## 6. Late arrivals and early departures
- Finished and in-progress games never change. Only upcoming games are remixed.
- Several late arrivals can be added at once, separated by commas, so games are redrawn only once.
- **Late arrivals** get a share of games based on how much of the tournament is left. They are ranked by the same rules as everyone else.
- **People who leave** keep their results and stay in the standings, but get no more games. If they are mid-game, that game must be scored or canceled first.

## 7. "Are you sure?" dialogs
Each explains what will change and offers **Go back** or **Proceed**. They cover:
- Changing a finished score
- Canceling a game in progress
- Adding or removing a player mid-tournament
- Reshuffling upcoming games, or changing courts or games per player mid-tournament
- Turning body-bag gifts on or off mid-tournament, including by switching theme
- Ending the tournament early
- Resetting: **keep the players** or **erase everything**

## 8. Themes
Themes change the colors, artwork, round names and wording. The only rule tied to a theme is body-bag gifts, which is Christmas only. They can be switched at any time. v1 has **Christmas**, **New Year's** and **Neutral**. New Year's is a New Year's Day "fresh start" theme: sunrise, optimism and new opportunities. No theme refers to alcohol.

## Later
- Turkey Bowl theme
- Fixed partners for the whole tournament, with team standings
- Live scores on everyone's phone

## Done when
- Simulated tournaments of 4 to 24 players finish with the right number of games and correct standings.
- The 12-player, 2-court, 4-game case has no repeat partners and nobody sitting twice in a row.
- Adding, removing, correcting and resetting all work in a full practice run in the browser.
