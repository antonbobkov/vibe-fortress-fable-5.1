# Audit: the spec's numbers against the code and the tests, a second pass

**Branch:** t-unmeasured-2 · **Date:** 2026-12-22 · **Commit examined:** master `0857754a4` · **Kind:** audit; no source, test, spec, constant or content value was changed · **Source:** a repeat of [the spec numbers nobody has measured](2026-10-17-unmeasured-spec-numbers.md) (T-333) on today's spec

## The answer

- The spec's tuning tables have grown from **363 rows** on 10-17 to **950** today (700 outside the rendering and interface documents 23 and 24). I compared every one, mechanically, with the evaluated value of the exported constant of the same name in `src/`. **Every value agrees.** Thirteen tables are also held to their constants by a mirror test.
- The disagreements are elsewhere: in the rules' prose, the content tables, and the way the code applies a constant. I read the documents of the systems that changed most since 10-17 (terrain, items, dwarves and mood, threats, buildings and workshops, combat and health) rule by rule against their code and found **18 places where spec and code disagree**, each now a work file, plus **15 sentences of the spec left behind by the code**, gathered in one more.
- The ones a player meets most:
  - **The hostile gear table is misread on export.** "Short sword or mace" becomes two separate 50% rolls, so a quarter of peril-0 and peril-1 warriors come unarmed. Every tier-2 warrior wields a short sword and every tier-3 and tier-4 one an axe. Archers lose their jerkins, and wooden and bone arrows come out of copper and bronze.
  - **A cornered civilian stops fighting below half its blood**, because the animals' flee rule runs for dwarves too.
  - **Promised effects on needs and titles are missing or wrong**: mist and warm springs relieve no joy, only an exceptional meal counts as a "fine meal", and the talk bonuses of the Thane, of an Ecstatic mood and of Charm are absent. Grudges never fade, and a Warden who is also the Thane trains no one faster.
- **Ten tuning constants tune nothing.** Each has the spec's value, so the table check passes, but no code reads it: the game reads another copy, a literal or a content cell, or nothing. And 08's `SPAWN_MIN_DISTANCE` is a literal in the cavern respawn, where it differs: a cavern monster respawns 24 tiles from a dwarf, not 25.
- Untested numbers are many. Five tables (09, 19, 20, 21, 22) and four large ones (15, 16, 17, 18) have no mirror test. In the nine simulation tables without a mirror, 120 constants are named by no test at all. Among them are the trade margin, the immigration wave terms that October measured, and most of 18's raid AI. Formulas such as the attack cooldown, the parry, the quality roll and the room score are pinned only by tests that recompute them or move with the constant. These are filed as seven work files, one per system or group.

## How each number was judged

- **Spec and code disagree**: the spec states a value, a comparison, a range or a rule with a number, and the code does something else. I read each one in the code before filing it, not only in a reader's report. Where a later decision explains the difference (an archived task, a decision in another document), the spec is the side behind, and the item goes to the spec file ([T-NEW spec numbers behind the code](../../docs/archive/tasks/T-1417-spec-numbers-behind-the-code.md)).
- **In the code, no test pins it**: the code agrees, but no test would fail if the value changed. A test that uses the constant's name pins the rule, not the value. A mirror test (`test/unit/system-constants.ts` read by a system's test) pins every row of its table to its constant. A test that recomputes a formula inside itself pins nothing.
- **In the spec, not in the code**: a rule with a number that no code carries out; grep found no reader.
- **Not judged**: layout, rendering and look (23, most of 24); the content data tables row by row, which are exported from the documents and so equal the data by construction (`content:export-check`), except where a rule states how a column is derived (the embark prices, the hostile kits, both checked).
- **Method.** The tuning rows were compared by a script that evaluates every constants module (`esbuild` bundle of `src/systems`, `src/core`, `src/content`), with the rows of 24 compared to their literals by text. The prose of 03, 10–18, the threat schedules and the embark catalog was read by section, in five parallel readings, each against its system's code and tests. Every disagreement below was re-read in the code. The untested lists come from those readings and were spot-checked, not each re-verified.

## Count by system

Rows: the `## Tuning constants` rows. Mirror: a test holds the whole table to its constants. No test names it: rows whose name appears in no file under `test/` (for a mirrored table the value is still pinned). Unused: constants of the row's name that no code in `src/` reads.

| System | Rows | Agree with code | Mirror test | No test names it | Unused in `src/` |
|---|---:|---:|---|---:|---:|
| 01 world generation | 18 | 18 | yes | 7 | 0 |
| 02 embark | 19 | 19 | yes | 6 | 1 (`EMBARK_MARKUP_PERCENT`) |
| 03 terrain and mining | 109 | 109 | yes | 62 | 1 (`CAVERN_OPEN_FRACTION`, a range kept as two constants) |
| 04 fluids | 13 | 13 | yes | 3 | 0 |
| 05 materials | 23 | 23 | yes | 5 | 0 |
| 06 weather | 10 | 10 | yes | 2 | 0 |
| 07 plants | 12 | 12 | yes | 4 | 0 |
| 08 animals | 60 | 60 | yes | 14 | 0 |
| 09 hunting, fishing | 22 | 22 | **no** | 16 | 1 (`HUNT_GIVE_UP_TICKS`) |
| 10 dwarves | 49 | 49 | yes | 12 | 2 (`GRUDGE_DAYS`, `THANE_SOCIAL_BONUS`) |
| 11 jobs | 16 | 16 | yes | 5 | 0 |
| 12 workshops | 14 | 14 | 6 rows | 3 | 0 |
| 13 items | 27 | 27 | yes | 11 | 0 |
| 14 buildings | 29 | 29 | yes | 11 | 1 (`BUILD_BASE_TICKS`) |
| 15 mood | 11 | 10 | **no** | 2 | 1 (`NEED_WEIGHT`, no constant) |
| 16 combat | 29 | 29 | **no** | 9 | 2 dead copies |
| 17 health | 28 | 28 | **no** | 14 | 1 dead copy |
| 18 threats | 86 | 86 | **no** | 34 | 1 (`WARNING_DAYS` read but without effect) |
| 19 defence | 10 | 10 | **no** | 4 | 0 |
| 20 trade | 48 | 48 | **no** | 24 | 0 |
| 21 immigration | 22 | 22 | **no** | 14 | 0 |
| 22 pathfinding | 11 | 11 | **no** | 3 | 0 |
| 24 interface | 118 | 118 | **no** | 62 | 0 |
| 25 runecraft | 33 | 33 | yes | 12 | 0 |
| **All but 23** | **818** | **817** | | | |

`RESTLESS_PER_NIGHT` (2–8) is a range kept as `_MIN` and `_MAX` and agrees. `DRINK_TICKS` is two constants: 10's drink errand (40) and 25's vial (30), each matching its own document. The systems changed most since 10-17, by files touched in 809 commits: terrain 215, items 201, dwarves 164, threats 161, buildings 125, jobs 120, combat 96, animals 88, workshops 76, trade 76.

## Spec and code disagree

Ranked by how much play they touch. Each has a work file.

| # | What | Spec | Code | Work file |
|---:|---|---|---|---|
| 1 | Hostile kits | "A or B" weapons; archer's jerkin; wooden and bone arrows; tier 3 "mail 50% else jerkin" | each weapon rolled separately (25% unarmed at tiers 0–1; tiers 2–4 always the first weapon); no archer jerkin; arrows of the tier metal; no fallback | [hostile-gear-kit-export](../../docs/archive/tasks/T-1399-hostile-gear-kit-export.md) |
| 2 | A civilian at low blood | fights until a critical need or the timeout; the blood rule is for animals and hostiles | below 50% blood it drops its target every tick (`combat/index.ts`) | [civilians-drop-fight-at-half-blood](../../docs/archive/tasks/T-1400-civilians-drop-fight-at-half-blood.md) |
| 3 | Restless dead | `clamp(2, 8, 2 + renown / 12)`, in the battlefield band | `2 + renown × 6 / 100` (3 at renown 30, not 4); anywhere outdoors | [restless-dead-count-and-place](../../docs/archive/tasks/T-1401-restless-dead-count-and-place.md) |
| 4 | Talk relief | +`THANE_SOCIAL_BONUS` (20) with the Thane in the hall; more when Ecstatic; scaled by Charm; Unhappy idle at the hearth | flat 40 / 60, ×2 tipsy; none of the four | [talk-relief-modifiers](../../docs/archive/tasks/T-1402-talk-relief-modifiers.md) |
| 5 | Mist and warm springs | relieve joy (mist −30) | no handler; a test pins the joy a mist step leaves | [mist-relieves-no-joy](../../docs/archive/tasks/T-1403-mist-relieves-no-joy.md) |
| 6 | Fine meal | relieves joy −20 | only a meal of quality ≥ 4 (exceptional) | [fine-meal-joy-quality](../../docs/archive/tasks/T-1404-fine-meal-joy-quality.md) |
| 7 | Warden's bonus | +25% training; default squad leader | lost when the Warden is also the Thane (the title cache holds the first) | [warden-held-with-thane](../../docs/archive/tasks/T-1405-warden-held-with-thane.md) |
| 8 | Hunt give-up | after `HUNT_GIVE_UP_TICKS` out of perception | only while the quarry has no position, a literal 300; a far deer is chased across the map | [hunt-give-up-out-of-sight](../../docs/archive/tasks/T-1406-hunt-give-up-out-of-sight.md) |
| 9 | Sleepers in a fight | head weight doubled for the unconscious; no block for those who cannot act | melee doubles the head for sleepers too; a sleeper blocks arrows | [sleeper-head-hits-and-blocks](../../docs/archive/tasks/T-1407-sleeper-head-hits-and-blocks.md) |
| 10 | Archery practice | ammunition drops and is hauled back | 20% of practice bolts destroyed | [archery-practice-breaks-ammo](../../docs/archive/tasks/T-1408-archery-practice-breaks-ammo.md) |
| 11 | Rot in bags | 0 for raw plants and seeds | 0 for all `food/plant/*`: flour never rots | [flour-in-bags-never-rots](../../docs/archive/tasks/T-1409-flour-in-bags-never-rots.md) |
| 12 | Peril-4 thieves | 1–2 | always 1 (a pair only under `twilight_pass`) | [peril4-thief-pairs](../../docs/archive/tasks/T-1410-peril4-thief-pairs.md) |
| 13 | Grudges | fade after `GRUDGE_DAYS` (28) | written for 2 days, never pruned | [grudges-never-fade](../../docs/archive/tasks/T-1411-grudges-never-fade.md) |
| 14 | Embark prices | value × 1.2, rounded up | seeds below the rule (15 for 32, cheaper than their bag alone), splints half (10 for 20), four container rows rounded down | [embark-prices-off-markup-rule](../../docs/archive/tasks/T-1412-embark-prices-off-markup-rule.md) |
| 15 | Paved floor | no room value | scored by its material, over any smoothing or engraving | [paved-floor-room-value](../../docs/archive/tasks/T-1413-paved-floor-room-value.md) |
| 16 | Skill milestone | levels 5, 10, 15 and 20 (10, 15) | 5, 10, 15 (the thought table and `thoughts.ts`) | [skill-milestone-level-20](../../docs/archive/tasks/T-1414-skill-milestone-level-20.md) |
| 17 | The wagon's take-down | default build time `BUILD_BASE_TICKS`, deconstruct half | build time 0: gone at once; the default is never read | [wagon-takedown-instant](../../docs/archive/tasks/T-1415-wagon-takedown-instant.md) |
| 18 | Constants that tune nothing | the row's constant | a dead copy, a literal or a content cell; a cavern respawn at 24, not 25 | [tuning-constants-that-tune-nothing](../../docs/archive/tasks/T-1416-tuning-constants-that-tune-nothing.md) |
| 19 | Spec text behind the code | 15 sentences in 03, 10, 14, 15, 17, 18 and the threat schedules | a misfire wounds at 35%, a raised bridge over a shaft drops, siege warriors are 70%, and others | [spec-numbers-behind-the-code](../../docs/archive/tasks/T-1417-spec-numbers-behind-the-code.md) |

## In the code, no test pins it

One work file per system or group; each lists its numbers.

- **Threats (18, threat schedules)**: no mirror; most schedule rows, the cavern monster caps and respawns, four morale starts and five morale terms, every renown term but one, and the party AI's timers and radii. The cavern monsters' initial counts are literals; the content's `initial` column is exported and never read. [pin-threat-numbers](../../docs/archive/tasks/T-1419-pin-threat-numbers.md)
- **Combat (16)**: no mirror; the attack cooldown (its test recomputes it), the parry, the hit modifiers, training and equipment terms, the ammunition material literals. [pin-combat-numbers](../../docs/archive/tasks/T-1420-pin-combat-numbers.md)
- **Health (17)**: no mirror; unconsciousness by pain, blood regeneration, the healing rates, infection death, treatment failure and times, the environment's damage, the hospital thresholds. [pin-health-numbers](../../docs/archive/tasks/T-1421-pin-health-numbers.md)
- **Mood and needs (10, 15)**: no mirror for 15; the tier bounds 40/65/85 and their productivity, every need relief, and the standing thoughts, which are literals in `morale/standing.ts`, not read from the thought rows. [pin-mood-and-needs-numbers](../../docs/archive/tasks/T-1422-pin-mood-and-needs-numbers.md)
- **Items and terrain (13, 03)**: the rot speed factors, miasma's reach, the cellar bounds, blast and misfire wounds, generation's shares and radii (world hashes only). [pin-items-and-terrain-numbers](../../docs/archive/tasks/T-1423-pin-items-and-terrain-numbers.md)
- **Rooms and workshops (14, 12)**: the quality roll (two copies, one test that recomputes it), room tiers 150/400/1,000, the room score terms, deconstruction time, most of 12's table. [pin-rooms-and-workshop-numbers](../../docs/archive/tasks/T-1424-pin-rooms-and-workshop-numbers.md)
- **Hunting, defence, trade, immigration and paths (09, 19, 20, 21, 22)**: no mirror, and 61 of their 113 constants named by no test, the trade margin and the wave terms among them. [mirror-tests-for-the-other-tables](../../docs/archive/tasks/T-1425-mirror-tests-for-the-other-tables.md)

## In the spec, not in the code

Besides the missing effects of the disagreements above (mist joy, the Thane, Ecstatic and Charm talk terms, grudge fading, the hunt give-up, the default build time):

| Where | The rule | Work file |
|---|---|---|
| 10 § Movement | a heavy carried item halves speed (only corpses are weighed) | [spec-rules-with-no-code](../../docs/archive/tasks/T-1418-spec-rules-with-no-code.md) |
| 10 § Attributes | Strength scales carry speed, Willpower resists grief | [talk-relief-modifiers](../../docs/archive/tasks/T-1402-talk-relief-modifiers.md) |
| 10 § Children and aging | `came_of_age` for the family (+3) | [spec-rules-with-no-code](../../docs/archive/tasks/T-1418-spec-rules-with-no-code.md) |
| 17 § Permanent injuries | `badly_healed_torso` −10% max blood; `scarred_head` | as above |
| 13 § Tuning constants | `CORPSE_ROT_DAYS` per species | as above |
| 13 § Events consumed | rot speed resampled on `TemperatureTick` | as above |
| 03 § Blasting | a face misfire lights its ring | as above |
| 09 § Hunting | `HUNT_GIVE_UP_TICKS` out of perception | [hunt-give-up-out-of-sight](../../docs/archive/tasks/T-1406-hunt-give-up-out-of-sight.md) |

## Checked and agreeing

Read against the code and found equal (a sample of the larger rules): the rot stages at 50/100/150% and their comparisons; item value's single truncation and the worked examples of 13; the wealth step; the powder rules (wet, carried, the keg's five); the misfire formula and blast shapes; mining yields; the work-time formula, tool pace and chop; the vault and carving reach; the room formula's structure and the tier table; the stone workshops' blocks; drying, nitre, candles, tallow smoke and mugs; door and wall breaking; the hearth's 5×5 and +2 °C; magma safety; the melt formula; food kept and cloth kept; study points; the mishap chance; the half fuels; every recipe count quoted in 12; the ranged hit formula; block and buckler; blunt through; the wound thresholds; the bleed and pain tables; the wound severity multipliers; the lost-leg speeds; the Deep's thresholds, pressure and emergence; the hexer schedule; the sapper and powder timings that 18's tests pin; immigration and embark tables (mirror or export).

## Limits

- 09, 19, 20, 21 and 22 were compared table to constant only; their prose was not read rule by rule. Of the deeply read documents, 08 (animals) and 25 (runecraft) were not: both have mirror tests, and their prose waits for a third pass.
- 23 (rendering) and the layout rows of 24 were left out as not felt in play.
- "Pinned" was judged by reading the tests, not by mutating values and running them; a test that pins a value indirectly (through a golden or a world hash) was not counted, since it says something changed, not what.
- The spec side of each disagreement is taken as written. Where a work file says "decide", the code may be what the owner wants and the spec the side to change.
