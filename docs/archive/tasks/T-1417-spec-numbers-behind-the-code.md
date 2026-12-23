# T-1417 — Spec numbers behind the code: fifteen sentences that say what the game no longer does

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** spec, minor · **Size:** S (B and C need a decision) · **Status:** open

## Why

The audit found these places where the code does something deliberate, or at least settled, and the spec text says otherwise. Most are spec edits; group B asks which side is right before editing either.

## A. Spec edits only (the code is right)

| # | Where | The spec says | The code does (and why) |
|---|---|---|---|
| 1 | 03 § Blasting | a misfire's 3×3×1 slab has "a blast's wounds inside" (70%) | `MISFIRE_WOUND_PERCENT` 35 (`terrain/blast.ts`), decided in T-829 ("a downed miner is a medical case, not always a death"); 03 has neither the rule nor a tuning row |
| 2 | 03 § Digging as a job | "remove construction" follows `baseTicks × hardness / …` | `DIG_BASE_TICKS / 2`, no hardness, as `jobs.md` says |
| 3 | 14 § Mechanisms and links (`drawbridge`) | creatures on a raising bridge take the crush damage and move to an adjacent tile, or die | over a shaft of 3+ levels they take the crush damage and fall (19's pit; `df_pattern_pit`); with no tile beside an open tile they fall, not die |
| 4 | 17 § Patients and hospitals | job time `TREAT_TICKS` (`stop_bleeding`'s `BANDAGE_TICKS`) | `set_bone` ×1.5 (300), `diagnose` ÷2 (100), as `jobs.md` says |
| 5 | 17 § Wound creation (Starvation row) | an animal's `Starvation` wounds the torso by `STARVE_PERCENT` | a tame animal's starvation kills it outright, as 08 says ("starved to the point of death") |
| 6 | 17 § Wound creation (Lightning row) | a grievous burn to head and torso | `floor(hp × 0.6)` to each, a literal; a cat's head (3 hp) takes 1, a serious burn |
| 7 | 18 § Schedule (summary table) | peril-4 raids "from year 1 summer" | year 1 autumn, as `threat-schedules.md` and the content test (day 56) say |
| 8 | 18 § Schedule | `twilight_pass` "halves every interval" | Gloam intervals only (bandits are not Gloam), as `threat-schedules.md` says |
| 9 | 18 § Party composition | `gloam_warrior` in "leather and copper or iron"; trollkin "no armor" | tier 4 is steel; siege trollkin take the warrior kit (T-839); only the ram crew is unarmoured |
| 10 | 15 § Sulks (weep) | a weeping dwarf "goes to the hearth hall" | it stays idle there a full day (`behaviorUntil: tick + TICKS_PER_DAY`) |
| 11 | 10 § Skills and experience | "1,900 + 11,400 = about 13,000" | 2,000 + 11,400 = 13,400; `cumulativeXp` is right |

## B. Decide, then edit the losing side

| # | Where | Spec | Code |
|---|---|---|---|
| 12 | 03 § Local map generation, stage 8 | the volcano "at least 20 tiles from the arrival edge" | Chebyshev ≥ 20 from the edge's **midpoint** (`generate/volcano.ts`, as `algorithms/local-map-generation.md` says): near a corner a volcano can sit a few tiles from the arrival edge |
| 13 | `threat-schedules.md` § Party composition | siege warriors 60%, archers 30% | archers `round(0.3 × size)`, warriors the rest (70%); trollkin come on top; `schedule.test.ts` pins 14 warriors of 20 |
| 14 | `threat-schedules.md` § Cavern monsters, 08's cap rule | `fungal_depths` caps "× 1.5"; 08 says every cap multiplier rounds up | `floor(cap × 1.5)`: the spider cap is 4, not 5 |
| 15 | 18 § Party AI and § Stealth | members follow the leader within `FOLLOW_RADIUS` (4); spotting has no level limit; a monster seeks within `CAVE_SEEK_RADIUS` of a cavern tile | door-breakers follow within 1 (`ai.ts`); a spotter more than one level apart is ignored; `CAVE_SEEK_RADIUS` is used as a z-distance only (`caverns.ts`) |

## C. Settle with the owner if unsure

The party's size word ("a few" below 6 members) is worked out from `size`, without the captain, hexers and breakers who come on top: a peril-1 raid of 5 and its captain (6 members) is announced as "a few".

## What to do

Edit the spec text for A. For B, pick (suggest: 12 the edge itself, a code change; 13 the code's 70%, a spec edit; 14 round up as 08 says, a code change; 15 the spec's radii, code changes, or write the 1-tile follow and the one-level spotting into 18 if they were meant). For C, count members.

## Spec

- `docs/02-systems/03-terrain-and-mining.md`, `10-dwarves.md`, `14-buildings-and-rooms.md`, `15-happiness-and-morale.md`, `17-health-and-medicine.md`, `18-threats-monsters-and-raids.md`; `docs/03-content/threat-schedules.md`.

## Tests

For the code changes of B: the volcano's distance to every arrival-edge tile on 20 seeds; the `fungal_depths` spider cap 5; a follower's distance to its leader on the approach.

## Decision

- **A (1–11): spec edits**, each sentence brought to the code: 03 the misfire's slab wound (`MISFIRE_WOUND_PERCENT` 35, now with its tuning row) and remove construction's `DIG_BASE_TICKS / 2` with no hardness; 14 the raised bridge (fall over a shaft of 3+, else moved, else fall on an open tile, else die); 17 `set_bone` ×1.5 and `diagnose` ÷2, an animal's starvation kills it, lightning `floor(maxHp × LIGHTNING_BURN_PERCENT / 100)` to head and torso (the literal 0.6 became the constant, the same numbers for every integer hp); 18 peril-4 raids from year 1 autumn, `twilight_pass` halves Gloam intervals only, the warrior's kit by tier and the trollkin's (ram crew unarmoured); 15 the weep holds its dwarf idle at the hearth up to a day, until a job or a need takes it (a job does break it: the code's `hasWork` reselects); 10 the ladder is 2,000 + 11,400 = 13,400.
- **12, code**: the volcano stands at least `VOLCANO_EDGE_DISTANCE` from every tile of the arrival edge (its axis distance), not from the edge's midpoint (`generate/volcano.ts`; algorithm file too). World hashes of volcano maps move.
- **13, spec**: siege warriors 70% (the code, `schedule.test.ts`'s 14 of 20).
- **14, code**: the `fungal_depths` cap rounds up as 08 says (`cavernCap`: 3 becomes 5).
- **15, spec**: all three were meant: a door-breaker follows within 1 (it must stand at the door its leader stopped at, F-13); spotting is on the level or one either side; `CAVE_SEEK_RADIUS` is levels from the cavern's band, at any distance across the map. Written into 18.
- **C, code**: the warning's band counts every member (captains, trollkin, hexers, breakers), computed at the warning by the party's composition and kept on the pending arrival (`members`, absent in older saves: `size`), so the Threats panel's Coming line says the same.
