# Review backlog

What the December code review found but did not change: each item is either bigger work or a choice about balance, story or
looks. Ranked by how much a player would notice. The last column is the suggested answer; ids are the reviewers' own.

## Worth doing first

| # | Problem | Suggested fix | Size |
|---|---|---|---|
| 1 | **Touch: long lists cannot be scrolled.** The stick is hidden in menus, so pack items past the 6th, shop rows past the 7th, long conversations and QUIT TO TITLE are out of reach on a phone (SC7) | Up and down buttons that show only while a menu is open. Needs a try on a real phone | Medium |
| 2 | **A second tab never saves again**, even after the first is closed. A warning shows, but it stays (SY18) | When the first tab is gone, ask: load the newest save, or let this tab take over | Medium |
| 3 | **Clear the Channel asks for six harpooners; the coast has none to four** (DA25). Dew sprites in the Vale can run short in the same way | Count any pirate, not only harpooners | Small |
| 4 | **SHOCK does nothing to enemies**, though it says they take 25% more damage (EN16) | Make it work, except on bosses. Lightning builds get stronger | One line |
| 5 | **Twelve merchants never get daily stock**: the code asks, but only Hilda and Mirra have a list (DA26) | One shared list for all hub merchants | Small |

## Balance and story choices

| # | Problem | Suggested fix | Size |
|---|---|---|---|
| 6 | "Duellist" elites only ever parry daggers, because other weapons' third blow counts as heavy (EN15) | Let them parry any third blow. Late elites get harder | One line |
| 7 | Dodging or parrying a ground burst stuns the caster, however far away, bosses too (EN18) | No stun from range. Fights get a little harder | Small |
| 8 | "Light" gear says CHEAPER, QUICKER, but each piece gets only half of it, and a bow nothing (SY19) | Change the text per piece; stop bows rolling it | Small |
| 9 | Ragna's bow is "yours, for nothing", then costs 150 gold each time you ask her back (DA28) | Free once you have taken her quest | One line |
| 10 | Ragna's arrows can be picked up, so you never run out (EN17) | Keep it as a perk of bringing her, or turn it off | One line |
| 11 | New Game+ hands over the Court's seal without the trip to the foundry (DA29) | Ask for the page again in each run | Small |
| 12 | Nordic Greatsword, Harbour Crossbow and Hound Whistle exist but cannot be found (DA27) | Sell the crossbow at Cormac's in Saltmarket, put the greatsword in the Old Kingdom, drop the whistle | Small |
| 13 | +11 and +12 gear counts as +10 in Arena Mode, unannounced (SY15) | Keep it, so arena records stay fair, and say so on the setup screen | Small |

## Bigger or rarely noticed

| # | Problem | Suggested fix | Size |
|---|---|---|---|
| 14 | The Reach's ground art is one strip 4,256 to 4,432 pixels wide. Very old phones stop at 4,096 and would show black ground. Not seen on a real device (WO15) | Wrap the strip into rows, only if old phones matter | Medium |
| 15 | The Hollow King still stops the test bots | Judge by hand in a late-game playtest | - |
| 16 | In some worlds every remaining Heart lies in the hardest land | Judge in the same playtest | - |
| 17 | A few source files are very long | Split them only when next working in them | Medium |
