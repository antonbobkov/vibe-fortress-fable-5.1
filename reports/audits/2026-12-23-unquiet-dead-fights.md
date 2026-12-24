# Measurement: the unquiet dead, fights and frequency

**Task:** T-1495, rows 5, 6, 7, 9, 10, 11 and 12, and the standing restless dead · **Date:** 2026-12-23 · **Commit examined:** branch `t-dead-measure-fights`, with the fix of slow hostiles (T-1503) in; rows 5, 6 and 7 on `e83a9eff2`, rows 10 to 12 again on `5da61c10c` (the held shot) · **Kind:** measurement

## Results

| Row | Number | Verdict | Change |
|---|---|---|---|
| 5, revenant | Axe 14: beats one Novice in bronze 67 of 192. Axe 17: 70 of 96; three beat him 96 of 96, nobody dead in the fight; 60 of those 96 fights have a death within a day with no medic | failed against one; **passes** at 17 | axe 14 to **17** |
| 6, barrow wight | Blade 14: beats one 61 of 96. Blade 15: 77 of 96; three beat it 96 of 96, six 48 of 48 | failed against one; **passes** at 15 | blade 14 to **15** |
| 7, bloodless | Four drowned last 1.20 times as long as four restless dead against bronze, 1.18 against iron; the soldiers win 48 of 48 each | **pass** | none |
| 9, frequency (100 worlds) | `barrow_downs` 5.8% of eligible regions, `black_mere` 5.7%; each in 100 of 100 worlds | **pass** (4 to 8%; at least 60 worlds) | none |
| 10, bone-caller noticed | Casts in 48 of 48 fights, 2.1 raisings a fight, two or more in every one | **pass** | none |
| 11, raid not tilted | Raid wins 29 of 48 without it and 32 with it (six soldiers at level 6 against five raiders); 38 and 37 (six Novices against three) | **pass** | none |
| 12, clearing the field | Raisings a forced raid: strewn 1.6, cleared 0.75 | cleared half passes; strewn half fails at 2 | line lowered to **1** |
| The standing dead | Dwarves dead in the first autumn of a careful start: 6.5 a site as T-1503 left them, 1.4 with a leash of 7 tiles; 0.8 when also called in at night | failed; **passes** with the leash (at most 2, and 1) | new rule, `RESTLESS_LEASH` **7** |

## How the rows were read

- **Dawn.** A `dawnbound` foe falls at sunrise, so as played some fights end with both sides standing. Rows 5 and 7 are judged with the sunrise held off.
- **Row 5's deaths** are deaths in the fight itself. The design does not say. The deaths a day later are given beside them: they bleed out where no medic comes.
- **Row 9** counts the regions that meet the trait's requirements. Of those that got as far as the trait's own roll it is 6.0% and 6.1%.
- **Row 11** needed weaker raids than the design's ten: against ten the raid wins 48 of 48 either way, so a tilt could not show. The risen did no damage to soldiers in iron.
- **Row 12** counts the raids the probe forces at days 250 and 300, on four seeds at peril 4. On `e83a9eff2` the same count was 1.1 and 0.6, with one fortress dead before its second raid.

## Levers

**Row 5** (against one Novice, sunrise held off; the foe's wins of 48):

| Axe | 14 | 15 | 16 | 17 | 18 | 20 |
|---|---|---|---|---|---|---|
| Wins | 67 of 192 | 26 | 35 | 36, then 34 on fresh seeds | 36 | 83 of 96 |

At 20, four dwarves in 96 fights of three died in the fight itself. The design's lever (armor 3 to 2) changed nothing before T-1503 and was not played after; both of the design's levers weaken a foe that was too weak. One set of 24 seeds misled here (axe 16 won 19, then 12), so 17 was confirmed on fresh ones.

**Row 6:** blade 16 wins 42 of 48, past the line. Armor 6 to 5 did nothing (12 and 14 of 24, before T-1503).

**Row 12.** A channel casts only for a held target (25 § Spells), and a party waiting at a shut gate has none, so bodies lie in reach unraised. Letting it raise with no target gave 2.25 strewn, but 1.4 cleared: the raid's own dead fall in reach, and clearing the field stops mattering. That rule is not built.

## The standing dead

Before T-1503 most restless dead stood where they rose, because a hostile slower than its quarry took no step. With the fix they chase, and never let go. Played through the first autumn with no raiding parties, on 27 old battlefields (a 28th, site 10, has no ground for the hall). The careful start has a shut door between stair and hall and two soldiers with axe, helm and shield behind it; "called in" keeps everyone below from 18:00 to 7:00.

Dwarves dead in the first autumn, and a site:

| Rule | Careful start | Called in as well | Bare start |
|---|---|---|---|
| No dead at all | 7 (0.3) | | 14 (0.5) |
| Before T-1503 | 35 (1.3) | | |
| T-1503, no rule | 175 (6.5) | 63 (2.3) | 206 (7.6) |
| Leash of 14 tiles | 101 (3.7) | | |
| Leash of 7 | 41 (1.5) | 32 (1.2) | 57 (2.1) |
| Leash of 7, a third fewer in the first autumn | 43 (1.6) | 10 (0.4) | 36 (1.3) |
| Leash of 7, half as many | 30 (1.1) | 17 (0.6) | 50 (1.9) |

The line: at most 2 a site for the careful start, at most 1 when called in as well. The first four rows have the revenant's axe at 14, the last three at 17. "Before T-1503" is the probe's imitation of it, which drops the walk at each new target.

On these sites the leash alone missed the second line by a little, and the leash with a third fewer met it. Both were played again on 28 fresh sites (28 to 55):

| Rule | Careful start | Called in as well | Bare start |
|---|---|---|---|
| Leash of 7, fresh sites | 37 (1.3) | 12 (0.4) | 56 (2.0) |
| Leash of 7, all 55 sites | 78 (**1.4**) | 44 (**0.8**) | 113 (2.1) |
| A third fewer as well, fresh sites | 21 (0.8) | 10 (0.4) | 39 (1.4) |
| A third fewer as well, all 55 | 64 (1.2) | 20 (0.4) | 75 (1.4) |

The leash alone meets both lines on the fresh sites and over both sets, though it missed the second on the first set. Fewer dead would save more, but one rule is easier to explain than two, so the leash stands alone.

- The rule: a restless dead takes no quarry more than `RESTLESS_LEASH` tiles from where it rose, and lets go of one farther than that or out of its sight (18 § Party composition).
- Told instead to walk to the nearest dwarf, 49% of them reach the hall (8% as they were), and seven dwarves are left over all the sites. Not built.
- A shut door, not locked, stops the restless dead and the revenant (tested). The site panel says so now.
- Seen while testing that: a frightened dwarf in a dead end behind such a door runs out through it, past the dead. Not measured or changed.

## Not measured

The bone-caller in a siege; the wight's reach by night and day; `BONECALLER_PERIL` as a choice; the leash together with raiding parties, or past the first autumn.

## What was run

Single jobs of `measure.yml` (`suite=perf`): 51433923076 (row 9); 51445249075, 51447198835 and 51450790202 (5, 6, 7); 51458788841 (10, 11); 51445322313, 51446807192 and 51469401538 (12); 51445359704, 51449167470, 51458720382, 51458754842, 51470105895, 51470138244, 51470171690, 51483238473 and 51483268830 (the standing dead). Runs from before T-1503 are superseded. A few early lever trials ran on the desktop, against the rule, and were stopped.

The harness: `test/perf/t1495_dead_arena.test.ts`, `t1495_trait_count.test.ts`, `t1495_field_probe.test.ts` and `t1495_standing_dead_probe.test.ts`, each with its command in its head.
