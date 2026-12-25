# Whole halls under the rules of 12-24 and 12-25

Some twenty rules came in on 2026-12-24 and 12-25 (T-1603 to T-1625), each tested by itself or in an arena. This sweep plays whole three-year halls with all of them together, against the same halls without them.

## What is compared

- **Before:** `97df6dc6e` (branch `t-newest-sweep-base`): master at `1b4bd7950`, the last commit before T-1603, with T-1574's branch as it stood before it took T-1603 in, and T-1574's last change to the rats. T-1574's own last code (`f93d51d55`) will not do: it holds T-1603, T-1604 and T-1605 already. The base differs from it by the code of those three alone (checked: the two diffs of `src` are the same).
- **After:** `153a51545` (origin/t-batch-next).
- The same seeds and shifts in both, the scripted player, three years. Two new files in `test/perf` watch the halls and change nothing in them.
- An older run of T-1574 on `f93d51d55` (51764753288, 20 halls at shift 0) lies between the two and helps to tell which rule did what.

## What is expected, written before the first figure

A difference is the mean over pairs (seed and shift); its error is one standard error over the pairs. Some thirty figures at three perils are looked at, so two or so will pass two errors by chance alone. **Off** means past three errors, or past two and wrong by the lines below; from two to three errors with nothing wrong is said and left.

From T-1574's 80 halls the deaths a hall vary by 4.1 at peril 2 (mean 4) and 4.4 at peril 4 (mean 12.5). With 16 shifts a seed (112 pairs at peril 2, 96 at peril 4) the error is 0.55 and 0.64: a tenth of the deaths at peril 4 is two errors, at peril 2 it stays unresolved.

| Figure | Expected | Wrong if |
|---|---|---|
| Halls lost | none in either | any more than before |
| Deaths, peril 0 | about 0 | more than 0.3 a hall |
| Deaths, perils 2 and 4 | the same or a little lower (the wounded stood by, two down, newcomers kept from raids); fire held for guests and a squad on hold closing up could cost some | up by more than two errors |
| Dead of blood loss with no treatment | fewer | more |
| Killed while tending the wounded | fewer (T-1603) | more |
| Soldiers' share of the dead | up a little: they stand by the wounded, and newcomers are spared | up by more than a tenth of all the dead with the sum not down |
| Dwarves at the end of each year | the same within two errors | fewer by more than two errors at any year |
| Newcomers | as many in the end, fewer of them dead in their first two days; waves in a raid come up to 14 days late and can come close to the next | fewer in all by more than two errors; two waves within two days; a wave lost |
| Jobs standing over ten days | the same or fewer | up by a fifth |
| Idle time | the same; the Night of Names and ghosts' friends take hours a year | up by more than two points of a hundred |
| Food and drink at the seasons' ends | the same (once orders go first, but not under seven days of either) | down by a tenth at any peril, or more halls under seven days |
| Ghosts | as many for each of the dead; shorter stays (friends come) | longer stays, or a ghost that is never let go where it was before |
| Shots | fewer into friends and guests | caravans lost or hit more often |
| Steps of the unconscious | many before, none after | any after |
| Invariants, errors thrown, stuck jobs | none | any that the base has not |

### The second sweep, written after the first and before its own first figure

The first sweep left two things over the lines: halls lost (3 before, 11 after, of 208 at perils 2 and 4) and halls in which a goblin captain killed a dwarf (19 before, 43 after). The scripted player also leaves every squad on "pursue", so no squad ever closed up. The second sweep plays 104 pairs at perils 2 and 4 (shifts 0 to 175) with every squad kept on "hold", in both arms. It is asked three things:

- **Halls lost:** if the first finding is true, about 1.5 before and 5 after; if it was chance, alike. Both sweeps are then counted together.
- **Captains:** if true, about 10 halls before and 21 after; if chance, alike.
- **A squad on hold closes up:** squads give ground (none did before), soldiers' deaths the same or fewer. Wrong if deaths are up by more than two errors.

### The third sweep, written after the second and before its own first figure

The second sweep did not repeat either finding (halls lost 8 and 9 of 104, captains 12 and 12). But the two together leave the deaths at peril 2 over the line: 4.9 before, 5.7 after, up by 0.83 ± 0.38, more than half of it soldiers (0.46 ± 0.21). It was picked out of some sixty figures, so it is asked again on fresh ground: 112 new pairs at peril 2 (shifts 400 to 775), squads on "pursue". If it is true, deaths are up by about 0.8 and soldiers by about 0.5, with an error near 0.37 and 0.23; if it was chance, near 0. Halls lost at peril 2 (3 before, 8 after, of 168) are counted again too.
