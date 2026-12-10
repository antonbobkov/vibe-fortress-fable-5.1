# T-1093 — The legend's kills of note keep only the doer's name

**Source:** the graphics legend's dressing (T-1078) · **Size:** S · **Needs:** — · **Status:** open

## Why

A legend record stores each kill of note as finished text (`src/app/legend.ts`: `ui.legend.kill` with the doer's name), so the graphics legend has to read the doer back from the words to draw its portrait (`deedDoer`, `doerLook` in `src/ui/screens/legend.ts`). An animal with no name of its own is named by its species and gets its species' portrait; a dwarf gets the looks its name hashes to, which are its real looks, but bare-headed and grown. A named animal (a war dog given a name) would get a dwarf's face, and a child's kill a grown dwarf's.

## What to do

- Store each kill of note with its doer's species id (and child flag) beside the text in `LegendRecord`, optional so old records still load; draw the portrait from it when present, from the name when not.
- Keep the text and the glyph page as they are.

## Tests

Unit: a record whose named war dog slew a goblin draws the dog's species portrait; an old record without the field draws as now.
