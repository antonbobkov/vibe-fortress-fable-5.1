# T-827 — Siege breakers P6: pacing, the preview row and the final measure

**Closed:** 2026-12-02, in 44e7389c, 2f28f6d4, 24be0faf.

**Source:** [Siege Breakers design](../../../reports/designs/2026-11-28-siege-breakers.html), signed off by the owner on 2026-11-28 · **Size:** M · **Needs:** T-825 · **Status:** open

## Why

The phases each add their role's rows; this pulls the calendar together and measures the whole (design § 4, § 6).

## What to do

- Check the pacing table against what landed: first years per peril, renown floors, and T-802's step to the next row above renown 60. `serene_vale` never sees breakers.
- The Threats panel's schedule preview row ("Breakers: picklocks from Spring, Y3; sappers from Y5.").
- The three-year script answers every breaker; a final sweep, defence check and instrument; the six-year probe at perils 2 and 4; entries in `docs/fun-features.md`.
- If T-826 has landed, include the powder crew; otherwise leave its rows to T-826.

## How to work it

- The design is [Siege Breakers](../../../reports/designs/2026-11-28-siege-breakers.html), revision 3, signed off by the owner on 2026-11-28: "treat it as guidelines, not a strict spec (change things as it makes sense during implementation)". Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (18 threats, 19 defence, 14 doors, `creatures.md`, `threat-schedules.md`, strings) as usual.
- Keep each role a content row with a first year per peril and a renown floor, so it can be turned off alone (design § 4). Pacing rows for this phase's role go in now; the schedule preview row comes in T-827.
- The three-year script must answer the breaker as a player would (design § 6), or the sweep measures neglect, not the rule.
- Measure as T-819 says: a sweep paired with a base sweep at the same commit (`npm run sweep:compare`), the defence check and the instrument. Breakers add danger by design. A cost of 2 noises or more needs the owner's decision, so report the figures, the largest movers traced, and what the script does against the role.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).

## Decisions made in the work

- **The pacing rows stand as the phases left them.** Checked against the design's § 4: the first seasons by peril are the design's for every role at perils 1 to 4. The renown floors are the phases' measured ones, not the design's: picklock and ram 10 (design 20 and 30), sapper 20 (40), powder crew 25 (50), rockgnaw 30 (60), each set because the sweep's fortresses stand at renown 2 to 48 at the end of Year 3 and the design's floors would bring almost nothing in three years (T-822 to T-826). The design's "above renown 60 reads the row of the peril above" is T-802's schedule peril, which every row reads (T-822). `serene_vale` sees none (`breakersFor`, tested since T-822).
- **The peril-0 column is empty.** A schedule peril of 0 brings no raid and no siege, so the column (picklocks from Y5 and so on) was never read: a plain peril-0 fortress meets breakers only after renown steps it to peril 1, and then on peril 1's calendar (picklocks from Y4). The design's "peril 0 from Y5 once renown brings raids" cannot happen under T-802's step, so the column reads `—` and `threat-schedules.md` says why, with the calendar per schedule peril. No behaviour changes (the sweep's 28 peril-0 timelines did not move).
- **The preview row.** `threats.breakerPreview()` gives each role that can come at the schedule peril with the later of its row's first season and the first day a party it comes with is possible (the schedule's `earliestTick`, which already moves to the step's day), and its floor; soonest first. A `late_raid` role (ram, rockgnaw) counts raids only while sieges never come, as `breakersFor` does, so after a step that brings sieges the ram's date is the sieges' date. The panel draws it under the Sieges row: "Breakers: picklocks from Spring, Y3; rams from Spring, Y4; sappers and powder crews from Spring, Y5; rockgnaws from Spring, Y6." Roles of one date are grouped, as the design's "sappers and powder from Y5". The design's row has no renown; a role whose floor the fortress has not reached is marked "(renown 20)" beside its name, because a player reading "sappers from Spring, Y3" at renown 12 would otherwise expect sappers that will not come. The row is left out where no breaker can come.
- **The script reads the row.** The three-year script's sapper date (T-835's soil lining) came from the content row; it now comes from `breakerPreview`, as a player reads the panel. Within three years the date is the same at every peril the sweep plays (0 of 80 timelines moved).
- **The script answers every breaker already.** Ram: iron gate doors forged a season before sieges, and the second line at the stair's foot (T-822). Picklock: the squad at the gatehouse stair or behind the line, the watch's war dogs, the door upkeep that locks a picked door again (T-823, T-835's line dog). Sapper: the soil at the gate's foot lined a season ahead, a heard mouth behind the line met by the squad, one in front waited for behind the line, a broken tunnel walled up (T-824, T-835). Rockgnaw: the gallery's marksdwarves shoot its driver first; the second line holds a tunnel's mouth (T-825). Powder crew: the gallery's marksdwarves shoot the crew, leave the gallery while a fuse that reaches them is lit, and the gate upkeep puts back what a blast took (T-826). Nothing new was needed for this phase.
- **A squad post that cannot be stood on is noted, not fatal.** The first six-year probe of `playtest-1126-p2` (run 46979927491) stopped in Year 6 when the script ordered a squad to the gatehouse stair and the order was refused (`bad_placement`). The script now notes the post (`three_years_post_unstandable`, with the tile's kind) and leaves the squad where it stands. Where the order is accepted nothing changes. The probe records a script fault and plays its next case.

## Measurements

- **Sweep, paired.** The change is `44e7389c` (run 46979933415). The base is the shared sweep at the start commit `12b9085b` (run 46960452111, branch `t869-base`), used instead of a second sweep at the same commit because runners were short. Judged with `npm run sweep:compare`: **pass, 0 of 80 timelines moved**, deaths 205.5 → 205.5, living 1009.75 → 1009.75 (0 noises). The pooled verdict passes too, with no bound exceeded. In both runs the seed job `p4-2` shift 100 fails T-176's invariants with the same finding, `dwarf.frozen-2d (idle/Fighting)` from tick 357600, so it comes from master's code, not this change. The follow-up commit `2f28f6d4` changes the script only where a squad order would have been refused, and no three-year timeline was refused.
- **Defence** (`suite=scenario -f scenario=defence_year`, run 46979943915): pass. **Instrument** (run 46979938345): pass, pooled median 13, worst 9.75, sum of the living 154.88, no need deaths; unchanged. **CI** (run 46979948806 at `44e7389c`): pass.
- **Six-year probe of the whole feature** (`test/perf/t827_six_year_probe.test.ts`: the three-year script played for six years, every breaker row on, against every row's floor out of reach at the same commit).

  | Seed (peril) | Run | Dead, on / off | Living at the end, on / off | Breakers met (parties) |
  |---|---|---|---|---|
  | `three-years-p2-3` (2) | 46979922499 | 22 / 20 | 77 / 79 | from Y3; ram, sappers and powder from Y4 (renown step day 431) |
  | `playtest-1126-p2` (2) | 46997277269 | 35 / 18 (Years 1 to 5) | 75 / 79 (end of Year 5) | from Y3; Year 6 cut short on day 642 by a script fault, below |
  | `three-years-p4-1` (4) | 46979912746 | 124 / 69 | 15 / 64 | from Y2 |
  | `three-years-p4-4` (4) | 46979918416 | 50 / 33 | 21 / 67 | from Y2 |

  - `three-years-p2-3`: the breakers cost 2 deaths in six years. The sappers dug in three times (days 449, 561 and 621), and a ram was dropped on day 449.
  - `playtest-1126-p2`: Year 5 is the sapper's. On day 449, the first day of the siege of 32, its sapper broke into the stair shaft under the gatehouse; 15 died on days 449 and 450, most of them outdoors. A raid's tunnel on day 507 killed 7 more. The script had lined the soil on days 420 and 421, a season ahead, but the shaft under the gatehouse stair was not part of the lining. In Year 6 a powder crew's misfire at the gate (day 640, a slab, 2 Gloam caught) came before the script found the gatehouse stair tile open and could not place the south gate door again (day 642). That is the follow-up [T-872](../../work/T-872-gatehouse-lost-to-breakers.md).
  - `three-years-p4-1`: Years 1 to 5 went better with the breakers: 41 dead against 67, and 75 living against 48 at the end of Year 5. Year 6 is the gap: 83 dead against 2. A raid with sappers killed 13 on days 563 and 564, most of them outdoors. On day 603 the Year-6 siege of 40 (with a ram, a picklock, a rockgnaw and a powder crew) killed 42: 24 on the surface and 18 inside. It came in with no breaker line: no door broken or picked, no tunnel and no blast between its warning (day 602) and its end. An ambush the day before had put the alert up with dwarves outside, and the script let them in. So the massacre is the alert and the open gate, met on a timeline the breakers changed, not a breach. Rockgnaw, driver, picklocks and trollkin killed 14 of the 42.
  - `three-years-p4-4`: no single massacre (at most 13 dead in a year). Each raid with breakers ended `looted`: from Year 3 on, sappers dug in on days 266, 330 and 387, and a powder crew blew the iron gate on day 331. The fortress stalls: renown 40 to 63 and 21 to 29 living, against 45 to 124 and 26 to 67 without the breakers. The gap is the goods carried off and the dead.
  - Over the four timelines: 231 dead against 140, and 188 living at the end against 289 (`playtest-1126-p2` counted to Year 5). The peril-2 timelines stay close (+19 deaths, 17 of them `playtest-1126-p2`'s, mostly its Year-5 sapper). Peril 4 carries the cost: `p4-4`'s stalled fortress, and `p4-1`'s Year 6, which no breaker line explains.
- **The Breakers row in play.** The probe logs the row at each year's end. `playtest-1126-p2` at renown 8, end of Year 1: "Breakers: picklocks (renown 10) from Spring, Y3; rams (renown 10) from Spring, Y4; sappers (renown 20) and powder crews (renown 25) from Spring, Y5; rockgnaws (renown 30) from Spring, Y6." The same fortress after its step to peril 3 on day 432: "Breakers: picklocks from Autumn, Y2; sappers and powder crews from Spring, Y4; rams from Winter, Y4; rockgnaws from Spring, Y5." At peril 3 the ram comes with sieges, which became possible on the day of the step. The row writes a date in a season whose passes are closed (winter at a region peril of 2), as the Sieges row does.
- **Earlier phases, for the record.** Each phase's paired sweep: T-822 (ram) +10.75 deaths, −11.25 living; T-823 (picklock) +10.5, −42.75; T-824 (sapper) +22.25, −28; T-825 (rockgnaw) 0, 0; T-826 (powder crew) +3, −4.25. T-835's script answer was measured between them. Every one of those costs is at peril 4.
- **Read.** The pacing holds as built, and the three-year sweep does not move. In the long game the feature is close to free at peril 2 where the script's answers hold (`three-years-p2-3`). It is costly when a sapper finds soil the lining missed (`playtest-1126-p2`'s stair shaft). At peril 4 it is expensive: a fortress looted by every raid stalls (`p4-4`), and `p4-1` is wiped in Year 6 by a siege that broke nothing. No figure here is a gated measure (the sweep is the gate, and it passed). The six-year cost at peril 4 is for the owner to weigh. The dials are the renown floors and the peril-4 columns; each row can be turned off alone.
- **Decision at the merge (orchestrator).** The breakers stay on as built: the three-year gate passed, and peril 4 is meant to be hard. The six-year peril-4 cost is filed as [T-873](../../work/T-873-breakers-p4-six-year-cost.md): trace `p4-4`'s stall and `p4-1`'s day 603 first, then turn a dial if the rules, not the script, are at fault.

## Done

- [x] Pacing checked against the design and the phases; the peril-0 column emptied, the calendar per schedule peril in `threat-schedules.md`.
- [x] The Threats panel's Breakers row (`threats.breakerPreview()`), its strings and spec (18, panels.md).
- [x] The script reads its sapper date from the row; it answers every breaker (above); a post it cannot stand on is noted.
- [x] Paired sweep, defence, instrument, CI; the six-year probe at perils 2 and 4; `docs/fun-features.md` ("Poor and left alone").

New rows: T-872, T-873.
