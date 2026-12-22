# Review backlog

What the December code review found but did not change: each item is either bigger work or a choice about balance, story or
looks. Ranked by how much a player would notice. The last column is the suggested answer; ids are the reviewers' own.

Items 1 to 13 are done (see the changelog, "Review backlog"); the rest keep their numbers.

## Bigger or rarely noticed

| # | Problem | Suggested fix | Size |
|---|---|---|---|
| 14 | The Reach's ground art is one strip 4,256 to 4,432 pixels wide. Very old phones stop at 4,096 and would show black ground. Not seen on a real device (WO15) | Wrap the strip into rows, only if old phones matter | Medium |
| 15 | The Hollow King still stops the test bots | Judge by hand in a late-game playtest | - |
| 16 | In some worlds every remaining Heart lies in the hardest land | Judge in the same playtest | - |
| 17 | A few source files are very long | Split them only when next working in them | Medium |
