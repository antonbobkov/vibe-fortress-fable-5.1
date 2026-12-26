# Whole halls under the rules of 12-24 and 12-25

Some twenty rules came in on 2026-12-24 and 12-25 (T-1603 to T-1625), each tested by itself or in an arena. This sweep plays whole three-year halls with all of them together, against the same halls without them. **± is one standard error over the pairs.**

## The answer

- **Together the rules do not make a hall better or worse to live in, as far as 445 pairs can tell.** Deaths a hall at perils 2 and 4: 8.6 before, 8.7 after (+0.10 ± 0.38). Dwarves at the end of the third year: 54.5 and 54.7. A change of a tenth in the deaths would have shown at two errors.
- **Halls lost: 12 before, 23 after, of 417. Not resolved.** Nearly all of the difference is in the first sweep (3 and 11 of 208). The 209 pairs played after it, to test it, gave 9 and 12, and two of the 12 starved by a fault of the test's own script. No rule was found to be the cause.
- **No rule needs to be changed or taken back.** Two rules show their mark and it is the one meant: the unconscious no longer walk, and the hall comes to the Night of Names.
- **One old fault found and filed:** a squad on hold sent to kill leaves its post, walks half way and stands there.
- **To watch, not proven:** dwarves killed by raiders at peril 2, 3.2 to 3.7 a hall (+0.53 ± 0.21).

## What is compared

- **Before:** `97df6dc6e`: master at `1b4bd7950`, the last commit before T-1603, with T-1574's branch as it stood before it took T-1603 in, and T-1574's last change to the rats. T-1574's own last code (`f93d51d55`) will not do: it holds T-1603, T-1604 and T-1605 already. The base differs from it by the code of those three alone (checked: the two diffs of `src` are the same).
- **After:** `153a51545` (t-batch-next on the morning of 12-25). Nothing later is in it: not T-1626 (archers in a melee), T-1630 (four strike from one tile) nor T-1660 (a squad on hold goes to the rescue).
- The same seeds and shifts in both, the scripted player, three years, both arms of a pair on one machine. Watches in `test/perf` look on and change nothing: two halls played with and without them ended with equal world hashes.

| Sweep | Runs | Pairs | Squads on |
|---|---|---|---|
| First | 51792968637, 51812062576 | 28 at peril 0, 112 at peril 2, 96 at peril 4 | pursue |
| Second, to test what the first showed | 51832890257 | 56 at peril 2, 48 at peril 4 | hold |
| Third, to test what the two showed | 51849260707 | 112 at peril 2, of which 105 differ | pursue |

The repeats in the third: from shift 700 on some seeds give the same hall at two shifts. Each is counted once. Replays with a trace: 51828243213 (raiders and captains) and 51847161258 (the starved halls). Trials: 51789976312, 51789979956.

Five pairs of the second sweep are left out of the pooled figures below and told of apart: a spider kept the script's alarm up for weeks there, before or after.

## The figures

| A hall | Peril 0, 28 pairs | Peril 2, 273 pairs | Peril 4, 139 pairs |
|---|---|---|---|
| Deaths | 0.11 → 0.21, +0.11 ± 0.12 | 4.82 → 5.32, +0.50 ± 0.29 | 15.9 → 15.2, −0.7 ± 1.0 |
| – killed outright | 0 | 1.55 → 1.68, +0.14 ± 0.14 | 7.09 → 7.10, +0.01 ± 0.57 |
| – bled to death | 0.11 → 0.21 | 3.12 → 3.39, +0.26 ± 0.23 | 8.7 → 8.0, −0.7 ± 0.7 |
| – of an infection | 0 | 0.15 → 0.25, +0.10 ± 0.04 | 0.06 → 0.09, +0.03 ± 0.03 |
| Died of a wound nobody had treated | 0.11 → 0.18 | 2.68 → 3.01, +0.33 ± 0.20 | 7.7 → 7.0, −0.7 ± 0.6 |
| Of these, waited over four hours | 0 | 1.36 → 1.63, +0.27 ± 0.15 | 3.6 → 3.4, −0.2 ± 0.4 |
| Killed while tending | 0 | 0.00 → 0.01 | 0.04 → 0.05 |
| Soldiers among the dead | 0.07 → 0.14 | 2.59 → 2.95, +0.36 ± 0.16 | 6.4 → 6.1, −0.3 ± 0.4 |
| – their share | | 54% → 55% | 40% → 40% |
| Killed by raiders | 0 | 3.17 → 3.70, +0.53 ± 0.21 | 14.5 → 13.6, −0.8 ± 1.0 |
| Killed by wild animals | 0 | 1.39 → 1.35 | 1.25 → 1.35 |
| Newcomers dead in two days | 0 | 0.09 → 0.06, −0.03 ± 0.02 | 0.03 → 0.09, +0.06 ± 0.03 |
| Dwarves, end of year 1 | 15.5 → 15.4 | 14.3 → 14.0, −0.2 ± 0.2 | 12.7 → 13.0, +0.3 ± 0.4 |
| – year 2 | 45.0 → 44.9 | 37.2 → 37.1, −0.1 ± 0.7 | 25.1 → 26.4, +1.4 ± 1.4 |
| – year 3 | 72.7 → 72.8 | 60.3 → 59.8, −0.5 ± 1.1 | 43.1 → 44.6, +1.6 ± 2.3 |
| Newcomers in all | 65.8 → 66.0 | 58.1 → 58.1, 0.0 ± 0.9 | 52.0 → 52.8, +0.9 ± 2.0 |
| Waves that waited for a raid | 0 | 0 → 0.31 | 0 → 0.32 |
| Jobs open over ten days | 70 → 69 | 217 → 213, −5 ± 12 | 452 → 428, −24 ± 36 |
| Idle, share of the time | 4.7% → 4.5% | 2.3% → 2.2% | 1.3% → 1.3% |
| Food in stock, mean of the seasons' ends | 1,631 → 1,613 | 1,015 → 1,004, −11 ± 15 | 798 → 785, −13 ± 22 |
| Drink in stock | 594 → 591 | 426 → 430, +3 ± 7 | 307 → 321, +14 ± 12 |
| Orders finished | 96 → 90, −6 ± 6 | 75.6 → 81.3, **+5.7 ± 1.5** | 54.6 → 54.9, +0.3 ± 1.9 |
| Wishes met | 6.6 → 7.2, **+0.6 ± 0.2** | 5.9 → 5.6, −0.3 ± 0.2 | 4.7 → 5.2, +0.5 ± 0.3 |
| Ghosts | 0 | 3.3 → 3.3 | 10.1 → 9.5, −0.6 ± 0.5 |
| Steps taken unconscious | 0 | 6.1 → 0.15, **−5.9 ± 0.5** | 9.7 → 0.3, **−9.4 ± 2.0** |
| Caravans lost | 0 | 0.03 → 0.02 | 0.06 → 0.03, −0.04 ± 0.02 |

**How large a change could have hidden** (two errors): in the deaths 0.6 of 4.8 at peril 2 (12%), 1.9 of 15.9 at peril 4 (12%), and 0.8 of 8.6 (9%) for both together. In dwarves at the end of year 3: 2 at peril 2, 5 at peril 4. In halls lost: 3 in a hundred.

**Newcomers.** Waves do not bunch up or fail. About one hall in three has a wave wait for a raid. The shortest time between two waves was 18 days (19 before), and as many came in all.

**Ghosts.** A ghost that left had stayed 25.7 ± 0.8 days on average before and 20.8 ± 0.7 after. The usual stay is the same (10 and 9 days, the median): it is the long stays that are shorter.

**Food a dwarf** at peril 4 looked down by a tenth in both the first and second sweeps (−5.4 ± 1.9). It is not less food but fewer nearly empty halls, whose stock is large for the few who live. Halls of one size at one season have the same food a dwarf (−0.2 ± 0.6).

**A tick** costs 4% less at peril 0 (76 against 79 ms a dwarf and day, −3.2 ± 0.8). At perils 2 and 4 nothing can be said (+6% ± 8%).

## Halls lost, and three signals that did not come back

| Perils 2 and 4 | First sweep, 208 pairs | Second and third, 209 (204 without the five) | All |
|---|---|---|---|
| Halls lost | 3 → 11 | 9 → 12 | 12 → 23 |
| – without the five spider pairs | 3 → 11 | 9 → 10 | 12 → 21, p = 0.15 |
| Halls where a goblin captain killed a dwarf (without the five) | 19 → 43 | 12 → 16 | 31 → 59 |
| Deaths, peril 2 | 4.65 → 5.09 | second 5.41 → 7.04, third 4.69 → 4.66 | 4.82 → 5.32 |

- **Halls lost.** By the line drawn beforehand ("any more than before") this is wrong. By the tests made for it, it is chance: in the new pairs the difference is +0.5 ± 2.0 in a hundred. On pursue alone it is 4 and 14 of 313, on hold 8 and 7 of 99. Halls beaten badly, 12 or more dead within four days, were 9 and 13 of 412. The lost ones are mostly small halls that fell to one raid.
- **Captains.** I looked for a cause in the code and in 26 pairs replayed with every captain's blows written down. They came as often (124 and 126) and died as often; no rule touches them alone. The signal was picked from some sixty figures, and the new pairs do not show it (+0.02 ± 0.03 a hall).
- **Deaths at peril 2.** The second sweep had 1.6 more a hall; the third, played to test it, none (0.0 ± 0.4).

**Raiders at peril 2** stay open. All three sweeps lean the same way (+0.55 ± 0.30, +1.00 ± 0.53, +0.25 ± 0.34). One figure of sixty at two and a half errors is what chance gives. The sweep of T-1678 plays the same halls and can look again.

## Rule by rule

All the rules were on together, so the sweep cannot divide a figure among them. It can say where a rule's own mark is seen, and that nothing went wrong beside it. What a rule does by itself is from its own test. "Not played" means the script never does what the rule is about.

| Rule | By itself | In whole halls | How sure |
|---|---|---|---|
| T-1603, T-1606: a squad out hunting stands by its wounded | dead in 30 hunts 77 → 53; then in 40 hunts 75 → 66 | not played: the script calls the hearth alarm at every danger, which sends squads to their posts | good for wolves on open ground; nothing said of whole halls |
| T-1603: medics and patients keep out of the line of fire | one test | killed while tending 7 → 9 of some 3,550 dead | no harm seen; no gain shown |
| T-1604: who lies unconscious does not leave the map | tests | raids at peril 4 that end as "withdrew" and not "looted": 3 → 17 of some 545 in the first sweep. The senseless raider drops his loot and is left. Raids last 0.14 ± 0.05 days longer. As many come, and as many are driven off | sure of the figure; the cause is read from the code |
| T-1605: the unconscious walk nowhere | tests | 7.1 steps a hall → 0.2 | sure |
| T-1607: fire held for guests | caravan dead in 12 fights 73 → 20 | guests hit by dwarves: 32 times, all in two halls → never. Caravans lost 18 → 10 in 412 halls (−0.02 ± 0.01) | the arena is sure, the halls agree |
| T-1609: newcomers wait for a raid | tests | a wave waits in one hall of three; as many come; none within 18 days of another. Dead in their first two days 0.07 and 0.07 | sure that nothing is lost; no lives shown to be saved |
| T-1610: once orders first | one hall | 5.7 ± 1.5 more orders finished at peril 2, none more at 0 and 4. Food and drink the same | fair |
| T-1611, T-1612: wishes met by what is used | tests | +0.6 ± 0.2 met at peril 0, nothing to see at 2 and 4 | fair at peril 0 |
| T-1614: a quieter season start | tests | not measured | – |
| T-1616, T-1619: a ghost's friends come | tests | long stays shorter, 25.7 → 20.8 days | fair |
| T-1620: the Night of Names | tests | 19% → 28% of the hall there at the reading | sure |
| A squad on hold closes up | dead 4.7 → 0.9 a raid at peril 2, 12.0 → 9.0 at peril 4 | second sweep, peril 4: killed outright 7.7 → 5.3 (−2.4 ± 1.1); deaths −2.7 ± 2.0; peril 2 the same | the arena is sure, the halls agree |
| T-1595, T-1622: dear searches mended | a tick 5% ± 3% cheaper in large halls, 1% in small | a tick 4% ± 1% cheaper at peril 0 | fair |
| T-1608, T-1613, T-1615, T-1617, T-1618, T-1621, T-1625 | tests | not played, or words on a screen | – |

**The raid rules of early 12-24** (T-1555, T-1556, T-1562, T-1563) are in both arms here. They were switched off one at a time in [their own report](2026-12-24-raid-cost.md): none was shown to cost soldiers in whole halls. T-1562, a raid that has heard of the gateway's traps, did cost halls that live by traps, and was softened then.

## What to change, and what to leave

- **Change nothing of T-1603 to T-1625.** Nothing here speaks against any of them.
- **Mend:** [a squad on hold walks half way to a kill](../../docs/archive/tasks/T-1679-hold-walks-half-way-to-a-kill.md). It is older than these rules.
- **Leave alone:** the 14 days a wave may wait (no wave came near a second one); the senseless raider left behind with his loot dropped; fire held for guests; a ghost's stay.
- **Look again** at the dead by raiders at peril 2 when the next sweep is read.

## The halls that starved

In the second sweep 87 dwarves starved and 18 died of thirst after, in three halls, and one before. The script calls the hearth alarm while a cave spider can walk to a dwarf, and sends the squad to kill it. With my "hold" the squad stands in sight of it and does not strike. The alarm stayed up to 47 days on end, nobody went to the fields, and two halls died out. The base does the same at `p4-2`, shift 75. So this is the script's and my order's doing, not a rule's. A player reads that the squad is on hold and can let it go. What is the game's part is filed (above).

## Faults and failed checks

Invariants were checked in all 445 pairs. No error was thrown.

| | Hall | What |
|---|---|---|
| Before | p2-7@50, p4-4@50 (hold) | a dwarf on duty unmoved for two days |
| | p4-5@75 (hold) | a mug in two places |
| | p2-2@650 | a caravan at the depot over 20 days |
| After | p2-3@650 | a siege on the map 11 days, already on its way home; gone the next day |
| | p4-4@375 | the script's own check "gate doors built": 12 dwarves left after a raid had not hung the door again in 19 days |

Four before and one after, too few to say more. None was traced.

## Files of `test/perf` worth keeping

- **Keep:** `newest_rules_halls.test.ts` (plays both arms of a pair on one machine; any two branches), `rules_watch.ts` (waves, waits for a medic, ghosts, raiders, seasons, and the trace), and the few lines that hook it into `three_years_seeds.test.ts`, with `THREE_YEARS_STANCE=hold`.
- **To know when using them:** do not go past shift 675, where halls repeat. With squads on hold, count halls with a long spider alarm apart.

## What was not checked

- Squads that stand by their wounded, levers, graves, the panels and the trade screen: the script uses none of them.
- Whether medics are quicker. The time a patient waits is told only for those who died.
- The few steps still taken by the unconscious (one or two in each of 57 halls): probably a fall or a push, not traced.
- Which rule gives the longer raids, beyond reading the code.
- Anything merged after 153a51545.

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

The first sweep left two things over the lines: halls lost (3 before, 11 after, of 208 at perils 2 and 4; this line first said 10, a slip in counting) and halls in which a goblin captain killed a dwarf (19 before, 43 after). The scripted player also leaves every squad on "pursue", so no squad ever closed up. The second sweep plays 104 pairs at perils 2 and 4 (shifts 0 to 175) with every squad kept on "hold", in both arms. It is asked three things:

- **Halls lost:** if the first finding is true, about 1.5 before and 5 after; if it was chance, alike. Both sweeps are then counted together.
- **Captains:** if true, about 10 halls before and 21 after; if chance, alike.
- **A squad on hold closes up:** squads give ground (none did before), soldiers' deaths the same or fewer. Wrong if deaths are up by more than two errors.

### The third sweep, written after the second and before its own first figure

The second sweep did not repeat either finding (halls lost 8 and 9 of 104, captains 12 and 12). But the two together leave the deaths at peril 2 over the line: 4.9 before, 5.7 after, up by 0.83 ± 0.38, more than half of it soldiers (0.46 ± 0.21). It was picked out of some sixty figures, so it is asked again on fresh ground: 112 new pairs at peril 2 (shifts 400 to 775), squads on "pursue". If it is true, deaths are up by about 0.8 and soldiers by about 0.5, with an error near 0.37 and 0.23; if it was chance, near 0. Halls lost at peril 2 (3 before, 8 after, of 168) are counted again too.
