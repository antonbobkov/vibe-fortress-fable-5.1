# T-1093 — The legend's kills of note keep only the doer's name

**Closed:** 2026-12-10, in 11507ba1.

**Source:** the graphics legend's dressing (T-1078) · **Size:** S · **Needs:** — · **Status:** open

## Why

A legend record stores each kill of note as finished text (`src/app/legend.ts`: `ui.legend.kill` with the doer's name), so the graphics legend has to read the doer back from the words to draw its portrait (`deedDoer`, `doerLook` in `src/ui/screens/legend.ts`). An animal with no name of its own is named by its species and gets its species' portrait; a dwarf gets the looks its name hashes to, which are its real looks, but bare-headed and grown. A named animal (a war dog given a name) would get a dwarf's face, and a child's kill a grown dwarf's.

## What to do

- Store each kill of note with its doer's species id (and child flag) beside the text in `LegendRecord`, optional so old records still load; draw the portrait from it when present, from the name when not.
- Keep the text and the glyph page as they are.

## Tests

Unit: a record whose named war dog slew a goblin draws the dog's species portrait; an old record without the field draws as now.

## Decisions

- The journal (system 24) keeps each name's kill entry as `{ name, count, species?, child? }`: the doer as of its latest kill. Kills still count by name, as before. `child` is kept only for a doer with a personality (a dwarf), from the dwarves' reader, so an animal's youth never marks it. Both fields are optional; `stateVersion` stays 1 (save-format.md § Migration: an absent field means the legend knows the doer by name).
- The record keeps `killDoers` beside `killsOfNote`, by index, a null where the journal did not say; it is written only when some kill of note has a species, so a record from an older journal is as before.
- With a doer kept: `dwarf` is the dwarf bust of the name's looks, bare-headed, a child's bust for a child; any other species its own portrait (not hostile). Without (older records, or a species the content no longer has): the name rule as before.
- World hashes include system 24's state, so a world in which a fortress creature has killed hashes differently; one with no fortress kill is unchanged.
