# T-NEW — A sapper breaks into the gallery's stair, behind the second line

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
