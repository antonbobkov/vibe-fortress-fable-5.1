# T-891 — A sapper breaks into the gallery's stair, behind the second line

**Closed:** 2026-12-04, in 44d62882.

**Source:** the peril-4 death trace of master `2292de52` (branch `t-p4-death-trace`, the six-year probe with `T890_ECHO`; runs 47409989258 and 47415323327) · **Size:** M · **Needs:** — · **Status:** open

## Why

`three-years-p4-2` at peril 4, breakers on, lost its whole fortress in Year 4: 43 living at the end of Year 3, 0 at the end of Year 4, 49 of the year's 55 dwarf deaths on days 370 to 373. A three-year-script gap, not a rule.

- Day 369 the siege's warning named ram, picklock, sapper and powder. Day 370 its sapper dug from the open ground at (−6, 3) relative to the gate's stair, a stair down into the soil one level below, two tiles east through the soil, and broke into (−4, 3, −1): a tile of the gallery's stairwell (T-835, `three_years_army.ts`), the column at `gx−4, gy+3` that runs from the gallery's room down to a hall behind the second line. The dump at the break shows the column `X` from level −1 to its foot `<` on the hall level, in the halls' walker region and not the gate's.
- The second line was locked outright at the break (T-884's rule for a heard tunnel), so the squad and the halls were behind it; but the tunnel came out behind it. The siege's captain killed his first dwarf at (−4, 2, −6) within the hour, and 48 more died in the halls over the next three days (32 killed, 17 bled out; warriors, archers, the captain and the hexer).
- `stairFits` asks that the column pass "natural rock only": a natural `Wall` with walls on all eight sides. Soil is a natural wall too, so the column was taken through the soil level under the gallery, which T-884's lining never looks at (it lines the dug tiles *in front of* the line, and this column is behind it).

On the same seed the gallery's room cost marksdwarves too: three bled out from archers' arrows at (−4, 1, 0) and (−4, 2, 0) on days 329 and 330, and one at (−4, −1, 0) on day 370.

## What to do

- Have the gallery's stair column refuse soil: `stairFits` takes a level only when its tile and its eight neighbours are natural stone (material class not soil), or the script lines the soil beside the column (dig and wall it, as `keepSoilLined` does for the tiles in front of the line) before the stair is dug, and keeps it lined.
- For galleries already standing on soil, a player would close the stair's foot: a door at the column's foot on the hall level that locks with the second line, so a breach into the column stays in front of it. Pick one answer and say why in the work.
- Check the marksdwarves' cover: why archers hit them in the room on days 329, 330 and 370 (the room is outdoor; whether they were shot through a slit from a tile the candle stands should keep clear, or from above or the side).
- Re-run the six-year probe `three-years-p4-2:4:1` and a paired sweep.

## What the trace found

- **The column was dug through soil, and nothing lined it.** On `three-years-p4-2` the gallery stands west of the gate (day 311; its room at x −4 from the gate's stair, rows −2 to 3, its stair at the south end, (−4, 3)), on open ground with no rock (`rock: 0`). Its column passes the soil level one below the surface, where every tile round it is natural soil (the dump of day 329). `stairFits` asks for a natural `Wall` with walls on all eight sides, and soil is one. T-884's lining starts from the gate's shaft and takes only what is dug off it in front of the second line, so the column, behind the line, was never looked at.
- **The tunnel took the cheapest way in.** A digger's route ends on any passable tile of the fortress's side (18 § Siege breakers, diggers), and the column is one: a stair down from the open ground at (−6, 3) behind the gallery's back wall, then (−5, 3, −1) and the column at (−4, 3, −1), three tiles of soil. The next cheapest, once the column is lined, is the room itself: the room is the fortress's side of the hatch (the search passes every door and hatch), and its floor is natural ground over soil, so a stair cut up from under it (four tiles) comes out among the marksdwarves.
- **No rule did other than it says.** The sapper dug soil only and cut its stair from a natural floor, as 18 says. The gap is the script's.

## Decisions made in the work

- **Line the column, not keep it out of soil.** `stairFits` keeps taking any natural wall. Refusing soil was the other answer: on most maps the level under the gate's ground is soil (the cave farm is sited in it), so a stone-only column would leave many gates without a gallery and their marksdwarves below, losing the sieges T-842 found the gallery breaks; it would also move every gallery's site and so every timeline with a gallery. A door at the column's foot was the third: the foot opens straight onto the hearth or dining hall, so the door would stand in a hall, and the tunnel would still break into the column between the gallery and that door, among the marksdwarves going down. Lining keeps the site, costs a few blocks, and is what T-884 does for the shaft.
- **The lining takes the column once the gallery is closed** (`galleryColumn`, phase `done`), in `keepSoilLined`, under its own gating (from 28 days before sappers can come, or once a tunnel has been dug; once a day while Calm): every natural soil wall orthogonally beside the column, on every level from the one under the room to its foot, is dug from the column and walled. A tunnel goes by the four sides and by stairs, so with those four walls built it cannot reach the column on that level, and a construction it never digs. Every level, not only the two under the surface: the lining's two levels follow a tunnel that starts on the gate's ground, and the column's lower levels are nearly always rock, where nothing is dug.
- **The room's floor over soil is paved** (`galleryFloor`: the room's tiles but the stair's, which holds the hatch), since the room is the fortress's side of the hatch and a stair is cut up only into a natural floor. The pave skips the gallery's reserve for these tiles only.
- **No change for galleries already standing on soil.** The script plans every game from the start, so there is none; the lining takes a closed gallery's column whenever it was dug.
- **A gallery dug into a hillside of soil** (its walls the hill's own soil) would be a way into the room on its own level that the lining does not close. No trace has shown one, so it is noted here and not filed; a trace that finds one files it.

## The marksdwarves' cover

Traced on the base's timeline with the probe's new `T891_SHOTS` (run 47429230580, `d9b487d3`, which plays as master `4be6f6c4`; days 1 to 372): every missile a hostile fired at a dwarf in the gallery's room, and every wound it dealt there.

- **Every shot came in through a slit, with cover.** 94 shots on days 329 and 330 and 32 on day 370, all from the open ground outside the gate's doors: (0, −4) and (3, −7) north of it, (−1, −4), (0, 3) and (0, 4) on day 370. None from beside a slit (the candle stands hold that ground), none from above (no ground over the room's level within range on this map), none from the side (the room's ends and back are walls). `behindFortification` was true for all of them, so each hit at 25% of its chance (16 § Ranged resolution, Cover).
- **The marksdwarves fell to the volume of fire, not a hole in the cover.** On day 329 a peril-4 raid of 19 stood its archers and hexer on one tile north of the gate and put 56 shots into the marksdwarf at (−4, 1) in about 360 ticks (seven hours); 8 hit (torso, arms, legs, head, 15 each), and he bled out about three hours after the first. On day 330 the same at (−4, 2): 30 shots, 6 hits, two dead there in turn (the second took the first's place). On day 370 the siege's archers hit the one at (−4, −1) six times in 21 shots. Two marksdwarves under cover against a raid's whole archery is the trade T-842's arena measured (four to one in their favour); at peril 4 the archers are many.
- **No change here.** The cover works as designed; the answer to the volume is more marksdwarves (T-835 grows them with the fortress, two at 43 living) or none at the slits against a big raid, which is a choice for the script's army, not the gallery's walls.
- **The gallery had no hatch.** From the gallery's closing (day 323) to the end of the trace (day 372) the hatch over its stair was never built (`hatch: none` on every line). Without it the gallery's built wall is a ram's face once a siege has broken the gate (T-835's hatch). Not this task's; filed ([T-898-gallery-open-to-siege](../../work/T-898-gallery-open-to-siege.md)).

## Measurements

At `44d62882` against its base `t891-base` (master `4be6f6c4`).

- **Six-year probe, `three-years-p4-2` at peril 4, breakers on** (deaths / living at each year's end):

  | Run | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 |
  |---|---|---|---|---|---|---|
  | The death trace, master `2292de52` (47409989258) | 1 / 18 | 4 / 23 | 6 / 43 | 55 / 0 | 0 / 0 | 0 / 0 |
  | Change `44d62882` (47430358285) | 1 / 18 | 4 / 23 | 5 / 44 | 56 / 0 | 0 / 0 | 0 / 0 |

  The column held: the siege's sapper of day 370 dug no way to it and came in at the cave farm in front of the locked line instead (from (−1, −4) down two levels and up into (1, −4, −1)); two marksdwarves bled out in the room from archers' arrows through the slits and two died in front of the line. But the fortress still fell, by the same stair from above: on day 371 the siege's powder blew the gate's north door, by day 372 two of the gallery room's walls stood open, and the siege walked into the room and down the stair, which had no hatch, into the halls behind the locked line (52 dead on days 373 to 375; the change's trace, run 47478583724). A follow-up: [T-898-gallery-open-to-siege](../../work/T-898-gallery-open-to-siege.md).
- **Paired sweep**: change 47430354453 against base 47428855155: **pass**. Deaths 170.25 → 153, **−17.25** (± 13.92, −1.24 noises); living 1063.75 → 1095.25, **+31.5** (± 15.99, +1.97 noises); deaths rose in 2 seed-shifts and fell in 5 (−1.13 noises); 9 of 80 timelines moved (7 of 24 at peril 4, 2 at peril 2 with no death moved, none at peril 0). Largest movers: `p4-2` shift 0 (−45 deaths, +45 living), `p4-5` shift 100 (−21) and shift 0 (−16), `p4-2` shift 50 (+18). The change's own verdict: pass, 20 alive, 7 grown, 0 with need deaths, 1095.25 living, 153 deaths. One seed job fails in both sweeps, `sweep (p4-4, 50)` on T-156's witness "seven bedrooms" (T-890); the base's `sweep (p4-2, 0)` also failed T-176's `container.no-work-tile` (a chest cut off on day 325), which the change's timeline does not meet.
- **Defence**, 8 seeds (run 47430362551, its `defence-verdict` job): pass, 6.88 of 8 raids turned back and 6.75 of 8 with a soldier who killed (mean over the cadences).
- **Instrument** (run 47430367448): pass, pooled median 13, worst 8.5, second-worst 9.63, sum of the living 151.25, wildlife-free 9.13; no bound exceeded.
- **CI** (run 47430372235 at `44d62882`): pass, e2e 47 passed.
- **Local**: typecheck, lint, strings:check, content:check, interface:check, docs:check; vitest `t891-gallery-stair-in-soil`, `t835-gate-gallery`, `t855-gallery-way-in`, `t884-sapper-gate-foot`, `t835-sweep-reference`, `docs-links-check`, `world-hash-script`, `t176-seed-hashes`: pass. The new test fails without the change (the loam beside the stairwell is not designated).
