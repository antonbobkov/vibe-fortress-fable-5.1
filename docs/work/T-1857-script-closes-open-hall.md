# T-1857 — The test script closes what the alert says lies open

**Source:** [raids and sieges](../../reports/audits/2026-12-28-raids-and-sieges.md), T-1854 · **Kind:** test tool · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

The script began a cistern in hall p1-2 and never finished it. Its floodgate stood "constructing" for years, and the stair dug for it led from the open air into the halls. A siege walked down it and killed 33 (day 979 on 2ee1f345c). The game's alert named the stair ("The hall still lies open", (25, 44, 32)); the script does not read it.

- Finish the cistern, or wall up its stair when the floodgate does not get built.
- When the alert names a way in, close it as a player would.
- Check: `test/perf/t1854_way_in.test.ts` on branch `t-siege-cause` finds such a way in a save.

## What was changed

- The stair of a cistern is dug only once the floodgate stands, where its foot would come beside the floodgate's tile (`cistern-well.ts`). In p1-2 it did: the tunnel there is three tiles long.
- A floodgate whose building has nothing left to be built of is ordered again; one that is broken or taken away before the brook comes in is placed again.
- The way in that the Hearth alert names is closed once the alert is Calm and nobody hostile is on the map (`three_years_open_way.ts`): the wall or door under way there first, a door set to lock on alert, else a wall on the first floor inside, or a door where a wall would cut off part of the hall. It looks again once a day until the hall is shut. A way named only while the second line's doors stand open for the hall's own is remembered: in p3-1 a cave farm open to the hillside led to the stair's foot, and three raids looted the hall by it.
- The gate's doors are ordered once, before every other order at the mason's (`orderDoors`). In p4-1 two studies, a slab and three coffins went before the standing door order; the gate stood without doors to day 62, and the raid of that day killed all eleven.

The last two were found by reading the first base sweep (run 52556264898), where the mend of the way in had not once been used.

Tests: `test/unit/t1857-script-closes-open-hall.test.ts`, five, each failing without its mend.

## The base sweep: the plan

Written before any of its results were read.

**Halls.** The twelve of the [week's sweep](../../reports/audits/2026-12-28-week-sweep.md), nine years each (p0-1, p0-2, p1-1, p1-2, p2-1, p2-2, p2-3, p3-1, p3-2, p4-1, p4-2, p4-3), with `test/perf/long_halls.test.ts`, which is the week's tool with more counted. The report's "now" (f09211090) is played again beside it in the same jobs, with its own script, so that tick times come from the same machines and the new counts exist for both. A save is loaded and played beside the game every 41 days in both.

**Arms on today's code**, the same halls and years, each a commit with one thing off:
- `pain`: the mend of pain (8385ddb2c, 86f20d1f6);
- `curve`: a level above 10 adds 5 to the quality roll again, not 2 (T-1818);
- `meals`: a caravan pays every meal in full again, not half after the thirtieth (T-1668). Added after the saves there are had been read, before any run: the old halls' greater wealth is mostly steel, wine and barrels bought from caravans, and the script pays with crafts and meals.

**What is compared, and what counts as a finding.** The mean over the pairs, with the middle 95 of 100 of 10,000 draws of whole halls.

| Question | Compared | A finding if |
|---|---|---|
| Broken | today and f09211090 | any crash, broken rule or parting of a loaded game; a hall that ends below seven dwarves; a tick in Years 5 to 9, or a save, more than a tenth up with its interval above zero |
| Pain | today and `pain` | the shares of dwarves in pain and in pain without a wound, at work, and the mood change with the interval clear of zero. Too easy: the mood is up by 5 or more, or deaths are halved with the interval below zero |
| The stair rule | today and f09211090, deaths within four days of an ambush, a raid or a siege, soldiers and others apart | the interval is clear of zero. The clean test of the rule is T-1836's own (193 ambushes, 282 raids), so this can only contradict it, not prove it |
| Wealth | what it is made of on 12-21 and now, from saves there are; then today against `curve` and `meals` | either change is a cause if its arm sells and owns more with the interval above zero; if it only sells more, it is a likely cause and no more |

Whole halls part company at the first changed roll, so a difference between two sweeps is mostly chance: what the interval holds to be zero is reported as not shown, not as no change.

### Added after the first run was read

Run 52556264898 is read as planned against f09211090, and the arms (run 52582674272) against it: the three share one script. It is no base for later sweeps, for the script has changed since. So the twelve halls are played once more on the mended script with the batch of 12-29 merged in (T-NEW faults in fights, in work, in drawing; play-test 63), and that run is the base. Nothing is concluded from the difference between the two but whether anything is broken.

## Progress

- 2026-12-29: the script's mend, its tests, the long halls and the plan are committed. The base sweep is run 52556264898 of Measure (six jobs: today and f09211090, two halls a job). The arms are the branches `t-new-base-arm-pain`, `-curve` and `-meals` (nine jobs, four halls a job), started when the base has two jobs or fewer to go. The arms are run 52582674272. The lasting base is started when a slot is free, and named here. Left: read all three with `scripts/halls-compare.mjs`, the report, `docs/balance-status.md`, CI.
