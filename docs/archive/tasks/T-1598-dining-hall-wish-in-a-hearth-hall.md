# T-1598 — "A fine table and chair in the dining hall" cannot be met where the hall dines

**Closed:** 2026-12-24.

**Source:** [play-test 39](../../../reports/audits/2026-12-24-playtest-39.md), finding 3 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The Thane wished for it four times in the eight wishes of two halls. In the first hall I had a fine table and a fine chair standing in the hearth hall in Autumn, where all the hall eats. The line in Units said "0 of 1 in place, not yet" to the end, and the wish was missed. In spring it came again. I moved the same table and a chair one level down, into 15 bare tiles that I zoned as a Dining hall. "The Thane's wish was met." within hours.

Nothing on the screen says that the zone is what counts. The line names the workshop, the skill and what lies in stock to be placed.

In the second hall it was the wish of the first winter, in a hall with ten logs and no axe left.

## Why

- `whim_fine_furniture` and `whim_lantern` name the zone type `dining_hall`, and `whims.ts` compares the zone's type. Most young halls have one hall, the hearth hall, with their tables in it, and two zones cannot share a tile. So the hall must build a second dining room that it has no use for.
- `whimPossible` does not ask whether there is a dining hall.
- The first winter's four rows were chosen so that none hangs on luck. When none of them is possible (the hall is smooth, no statue is known, the next tier is too far), `whimsToDraw` falls back on all rows, this one included.

## How to reproduce

`A10-feast-offer` in `out/t-playtest-39-saves/` has the fine table in the hearth hall at (40,39,z24). `A15-spring2` has the wish, at "0 of 1". `B04-offer` is the cold hall's first winter.

## What to do

- Count a table, a chair and a lantern in the hearth hall as in the dining hall. My pick: it is what the words mean.
- Say what is in the way when a fine piece stands somewhere that does not count, and which of the pieces in stock is the fine one. The build list shows materials and no quality; I found the fine table by knowing it was yew.
- When no winter row is possible in the first winter, draw none, or one that is met by work and not by luck.

## Done when

A fine table and chair by the hearth meet the wish, and a test holds it.

## What was done

- A table, a chair and a lantern in the hearth hall, zoned or only the hearth's square, count as in the dining hall.
- The line says which of the pair is in place, names a piece that stands where it does not count, and names the fine piece in stock ("a fine yew table"). The workshop and the skill are named only while a piece is still to be made. The build list names the best piece of the material chosen.
- In the first winter, with none of its rows possible, the Thane wishes for a smooth bedroom (`whim_smooth_room`, `winter` `last`): it takes no goods and no luck. With no such bedroom there is no wish.
- `A10-feast-offer` and `A15-spring2` meet the wish with the table where it stands; `B04-offer` draws the smooth bedroom, 15 rough tiles.
