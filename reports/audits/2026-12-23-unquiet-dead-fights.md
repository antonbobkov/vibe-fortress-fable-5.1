# Measurement: the unquiet dead, fights and frequency

**Task:** T-1495, rows 5, 6, 7, 9, 10, 11 and 12 · **Date:** 2026-12-23 · **Commit examined:** branch `t-dead-measure-fights` on `cd617cf7f` · **Kind:** measurement, unfinished: only row 9 is final

## Where it stands

Row 9 passes. Every other row here is **provisional**: a hostile slower than its quarry does not take a step while the quarry walks (T-1503), and all of them have a chase in them. They are to be measured again once that is fixed. No constant is changed.

| Row | Number | Verdict | Change |
|---|---|---|---|
| 9, frequency (100 worlds) | `barrow_downs` 5.8% of eligible regions, `black_mere` 5.7%; each offered in 100 of 100 worlds | **pass** (4 to 8%; at least 60 worlds) | none |
| 5, revenant | Beats one Novice in bronze 15 of 48 (no dawn); three beat him 48 of 48, nobody dead at the end of the fight, 13 of 48 fights with a death a day later with no medic | provisional: fails against one | none |
| 6, barrow wight | Beats one 28 of 48; three and six beat it 48 of 48 | provisional: fails against one | none |
| 7, bloodless | Four drowned last 1.20 times as long as four restless dead in bronze, 1.11 in iron; soldiers win 24 of 24 each (no dawn) | provisional: pass | none |
| 10, bone-caller noticed | Casts in 24 of 24 fights, 2.6 raisings a fight | provisional: pass | none |
| 11, raid not tilted | Raid wins 24 of 24 with it and without | provisional: pass, but the raid always wins, so a tilt its way could not show | none |
| 12, clearing the field | Raisings a forced raid: strewn 1.0 (2, 0, 2, 0, 0, 0, 2, 2); cleared 0.6 (0, 0, 3, 0, 0, 0, 2, 0) | provisional: fails the first half (at least 2) | none |

## How the rows were read

- **Dawn.** A `dawnbound` foe falls at sunrise, so as played some fights end with both sides standing (13 of 48 of the revenant's against one). Rows 5 and 7 are judged with the sunrise held off; the arena plays both.
- **Row 5's deaths.** The design does not say when they are counted. None die in the fight; the 13 bleed out in a day with no medic.
- **Row 9** counts the regions that meet the trait's requirements. Of those that got as far as the trait's own roll it is 6.0% and 6.1%.
- **Row 11** was also played against stronger squads. Most of those fights ran to the 4,800-tick cap. Twelve soldiers at level 6: the raid downed them in 8 of 24 without the bone-caller and 2 with it. In the other three set-ups its wins moved by 0 or 1.

## Levers tried, all provisional

| Row | Lever | Against one dwarf, foe wins of 24 on seeds 0 to 23 / 100 to 123 |
|---|---|---|
| 5 | as it is | 8 / 7 |
| 5 | armor 3 to 2 (the design's) | 8 / 7 |
| 5 | damage 14 to 15; to 16 | 15 / 8; 19 / 12 |
| 6 | as it is | 13 / 15 |
| 6 | armor 6 to 5 (the design's) | 12 / 14 |
| 6 | damage 14 to 15; to 16 | 20 / 21; 23 / 23 |

- Both of the design's levers make the foe weaker, and both rows fail because it is too weak against one.
- One set of 24 seeds is not enough for row 5: damage 16 passes on the first and fails on the second.
- Row 12's bodies lay in reach for hundreds of ticks and were not raised, because a channel casts only for a held target (25 § Spells) and a party waiting at a shut gate has none. The probe can play both the design's lever (walk to a body) and that one (`T1495_LEVER`).

## The standing dead

Not answered. The first run let ambushes come, which killed every open hall whether or not the dead rose, so its deaths say nothing. The probe now plays without parties. That first run does show the fault, over four sites: of 93 dead 19 ever moved three tiles and 4 reached the hall; told to walk to the nearest dwarf, 35 of 111 reached it; with the step's progress kept as well, 72 of 99.

## What was run

Single jobs of `measure.yml` (`suite=perf`): 51433923076 (row 9), 51436582185 and 51436609499 (5), 51436596044 and 51436623974 (6), 51433913663 (7), 51433918180 and 51439232493 (10, 11), 51434756541, 51434761266, 51434765908 and 51434770814 (12), 51434779410 (the standing dead; failed at its fifth site, which had no ground for the hall). The first trials of the levers were run on the desktop and played again on GitHub; the numbers here are GitHub's.

The harness: `test/perf/t1495_dead_arena.test.ts`, `t1495_trait_count.test.ts`, `t1495_field_probe.test.ts` and `t1495_standing_dead_probe.test.ts`, each with its command in its head.
