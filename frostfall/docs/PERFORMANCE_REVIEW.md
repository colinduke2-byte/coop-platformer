# Frostfall: performance review (2026-12-22)

The question: how much better can the game run, without ever looking worse?

**Short answer.** The game was already fast. The slowest scene needs about 4 ms of processor time per picture, and a
120 Hz screen allows 8.3 ms. So there is no higher frame rate to win on a PC or a MacBook. What you could *feel* was
something else: **the picture trembled while you ran, and every key press was shown one picture late.** Both are fixed.
On top of that the Reach now needs about a third less work, which means less heat and battery.

Nothing was removed or simplified: same resolution, same effects, same art, same frame rate.

## Before and after

### What you can see and feel

Measured by stepping the real game picture by picture, running across an open field. "Pixels" are game pixels, 5 to 9
screen pixels on a normal monitor.

| While running | Screen | Before | After |
|---|---|---|---|
| The hero trembles by a pixel on the screen, running right or down | 60 Hz | 32 times a second | **0** |
| | 120 Hz | 34 | **0** |
| | 144 Hz | 42 | **0** |
| The shadow slips from under the hero (held blade, shield and enemies' shadows lagged the same way) | 60 Hz | 32 times a second | **0** |
| | 120 Hz | 87 | **0** |
| | 144 Hz | 134 | **0** |
| Night: light pools not on their lamps, running left or right | 60 Hz | 60 of 60 pictures | **0** |
| | 120 Hz | 76 of 120 | **0** |
| Key or stick to the first movement on screen | any | the 2nd picture | **the 1st** |
| ... which saves | 60 / 120 / 144 Hz | | **16.7 / 8.3 / 6.9 ms** |
| Where the hero stands at rest | any | up to 7 px off centre, depending on the way you came | **dead centre** |
| FRAME RATE set to 60, on a 60 Hz screen | 60 Hz | 42 uneven pictures a second | **60 even ones** |
| FRAME RATE set to 30 | 60 Hz | 22 | **30** |

(The FRAME RATE rows are from the real, unstepped game loop in Chromium, twice each. The default setting, SCREEN, was not affected.)

### Processor time per picture

Production build, WebGL, 5 runs of each version taken in turn (3 for the last three rows), median of the runs. Another
job was running on the same machine, so read differences under about 15% as noise. The counts are exact.

| Scene | Typical ms | Slowest 5% ms | Drawing corners sent to the GPU | Garbage per picture |
|---|---|---|---|---|
| Running in the Reach | 2.3 -> **1.6** | 4.1 -> **3.2** | 10,094 -> **3,272** | 559 -> **246 KB** |
| 25-enemy fight in the Reach | 3.6 -> 3.3 | 6.2 -> 5.7 | 10,868 -> **4,294** | 702 -> **398 KB** |
| The same fight at night | 4.2 -> 3.7 | 6.7 -> 5.8 | 11,293 -> **4,056** | 715 -> **399 KB** |
| Blizzard in the Reach | 2.3 -> **1.4** | 4.1 -> **2.8** | 10,698 -> **3,876** | 574 -> **256 KB** |
| Storm in the Stormcrown | 1.5 -> **1.2** | 2.8 -> 2.3 | 5,845 -> **4,026** | 273 -> **183 KB** |
| Village at night | 0.9 -> 0.9 | 1.8 -> 1.7 | same | same |
| The throne boss with 17 foes | 1.0 -> 1.0 | 2.3 -> 2.1 | same | same |
| A barrow with 15 foes | 1.2 -> 1.0 | 2.3 -> 2.0 | 4,624 -> **2,993** | 167 -> 151 KB |
| Pack open over the Reach | 1.2 -> **0.8** | 2.3 -> 1.6 | 11,736 -> **4,896** | 462 -> **150 KB** |
| Map open over the Reach | 2.1 -> **1.4** | 3.4 -> 3.0 | 11,148 -> **4,308** | 655 -> **350 KB** |

The slowest 1% did not change reliably (4 to 9 ms in all these scenes, both versions).

Crossing the whole Reach at speed (3,600 pictures, one run each): the typical picture went from 2.1 to 1.3 ms, and those
over 8.3 ms from 5 to 3. The single worst was 22 ms in both versions. Hitching was already solved.

## What was kept (branch `perf-review`, one commit each)

1. **A key press moves the hero one picture sooner** (`src/systems/perf.js`). The engine moved everybody first and read
   your keys second, so a press waited for the next picture. Now it is keys first, then movement. Both still take strict
   turns, so speeds, distances, timings and hit rules are untouched. This applies to keys, pad and touch.
2. **A steady camera, and things that stay with their owners** (`src/features/steady_view.js`, new). The engine's camera
   rounded its position every picture and carried on from the rounded number. That made the tremble and the off-centre
   resting spot. The new follow uses the same softness (`TUNE.steadyView.follow`, 0.14) but keeps the fractions, and
   eases by time, so 60, 120 and 144 Hz feel the same. Shadows, held weapons, health bars, lock-on brackets, light pools and
   the HUD's quest markers are now placed for the picture they are shown in. *To undo it: delete the file and put back
   the two lines marked in `src/scenes/gameTickers.js`.*
3. **Off-screen drawings are skipped, and only what moved is re-sorted** (`src/systems/perf.js`). Little world
   drawings (cairns, cracks, charts) all over the Reach were rebuilt line by line every picture. This gives the savings in the
   table above.
4. **FRAME RATE 60 and 30 do what they say** (`src/systems/perf.js`). The engine's limiter threw away leftover time.
5. **PIXEL SCALE: INTEGER counts real screen pixels** (`src/main.js`). See the table under proposal 1. With Windows
   display scaling at 150%, "integer" gave 4.5 screen pixels per game pixel, which is exactly the unevenness it is meant to remove. On a
   MacBook the picture can now also be the next size up.

New checks: `test/stage142_steady.mjs`, `test/unit/perf_engine.mjs`, `test/unit/frame_cap.mjs`. The measuring tool is
`test/perf_review.mjs` (`cost`, `motion` and `pixels`), which compares any two builds.

## Does anything look worse?

- **Changes 3 and 4:** no pixel changed. In 11 scenes (Reach, fights, night, blizzard, storm, village, boss, barrow, pack, map,
  title), 50 pictures each, **550 of 550 were identical** with the same random seed. The same tool does report a difference
  when the camera moves by a pixel, so it is not blind.
- **Changes 1 and 2** move things on purpose, by a pixel or a few, so the pictures cannot be identical. The table
  above is the evidence: every measure of trembling went to zero. While you run, the hero now sits 8 pixels behind the
  centre whichever way you go; before it was between 6 and 13, depending on direction.
- **Change 5** only acts when PIXEL SCALE is set to INTEGER.

## Proposals, best first

| # | What | Gain | Effort | Risk | Does it change the look? |
|---|---|---|---|---|---|
| 1 | **Even pixels at any window size.** Draw the finished picture at a whole-number size, then fit it smoothly to the window. | You would see it: see below | M (a day) | Medium: touches how the final picture reaches the screen; costs phones a little | Yes, better: every game pixel looks the same size. Edges get a very slight softness |
| 2 | **Build the Reach during the new-game intro.** CONTINUE already builds its region on the title screen, NEW GAME does not. | The first walk out of the village: about 0.7 s of black becomes about 0.1 s | S (an hour or two) | Low, but the intro would stand still for half a second at its start | No |
| 3 | **Worldgen in a background worker**, for every region | The first entry to any region with no wait (now 0.05 to 0.7 s of black) | L | Medium: the single-file build needs an inline worker | No |
| 4 | **Low-latency canvas** (the browser's `desynchronized` hint) | Perhaps one more picture of lag less on Windows and Chromebooks. Can't be measured here | S to try | Medium: can tear | Possibly tearing, so it needs your eyes. A setting, off by default |
| 5 | Smoother scrolling: the world moves in screen pixels, not game pixels | The last bit of stepping at slow speeds would go | L | High | **Art style**: sprites would sit between the pixel grid. Your call; I would not |
| 6 | Smaller custom Phaser build (P26) | About 100 KB less to download, and slightly faster start on phones | L | Medium | No |

**On proposal 1.** The picture is 320 x 180. Unless the window is an exact multiple, some game pixels come out wider than others:

| Window | Screen pixels per game pixel now |
|---|---|
| 1920 x 1080 fullscreen | 6 everywhere: perfect |
| 1920 x 945 browser window | a mix of 5 and 6 (20% apart) |
| MacBook 14" fullscreen | a mix of 9 and 10 (11%) |
| About 1100 x 700 frame on a MacBook, as in an artifact | a mix of 6 and 7 (17%) |
| The same frame on a normal monitor | a mix of 3 and 4 (33%) |

You can judge today whether it matters to you: **Pause > System > PIXEL SCALE: INTEGER** gives even pixels
now, with a dark border. If you like how that looks but not the border, proposal 1 is for you.

### Never done from the last review: do they still matter?

- **P13, baking shadows into props:** no. Off-screen ones cost nothing now, and a screenful is a handful.
- **P22, splitting the Reach's tile map:** no. It is memory only (the whole game uses about 79 MB) and steady.
- **P26, custom Phaser build:** barely (proposal 6).
- **P27, loading parts later:** no. The game has to stay one file for the artifact.
- **T8, splitting big source files:** no effect on speed.
- **T9, a check on real hardware: yes.** It is the one thing worth doing. See below.

## Already as good as it gets

- **Frame rate:** the game draws as fast as the screen, with time to spare at 144 Hz (6.9 ms) in everything but the odd
  picture of a very large fight.
- **GPU:** 5 to 10 draw calls per picture on a 320 x 180 canvas. That is almost nothing for any GPU made in the last 15 years.
- **Input reading:** the pad is read right before each picture and keys are caught as they arrive. Nothing is left to shave
  inside the game except proposal 4.
- **Memory:** flat. After 4 rounds of 6 map changes and 6 menus: 78 -> 79 MB, with the number of textures, objects and
  listeners unchanged.
- **Saving:** 0.3 ms typical, 2.3 ms at worst, 4.4 KB. You cannot notice an autosave.
- **Start:** 0.8 s to the title (2.6 s on a processor slowed 4 times, as a stand-in for a slow phone).
- **Doors:** 6 to 40 ms for a place you have been to, hidden by the fade.
- **Menus:** the first opening of the pack or the map takes one picture of about 20 to 30 ms, later ones 4 to 8 ms.
- **Sound:** about 90 small audio nodes a second in a 25-enemy fight with music. That is negligible, and it stops in a hidden tab.
- **Hidden tab:** the game saves, pauses, stops drawing and suspends sound.

## What could not be measured here

- **Real graphics cards and real screens.** This machine draws in software, so there is no GPU time in this report, only
  counts of what the GPU is asked to do. 120 and 144 Hz were simulated by stepping the game, not seen on a monitor.
- **Total lag from button to eye.** The game's own share fell by one picture. The controller's radio, the browser and the monitor
  add their own, and this machine has none of them.
- **The claude.ai frame, Safari, iPhone, battery and heat.** Less work per picture should help all of them, but no figure here proves it.
- **Whether it feels better.** All of this is arithmetic. Your hands are the judge.

**How to try it (5 minutes):** run in circles around the village and across the Reach, and watch the hero and his shadow. Do it
again after 20:30 next to a campfire. Then tap a direction and roll. On the MacBook, make sure the display is set to
ProMotion (120 Hz). If you want the camera tighter, raise `TUNE.steadyView.follow` (0.14 now; try 0.2); lower is lazier.
