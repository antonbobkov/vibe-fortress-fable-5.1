# T-1221 — At the wagon the dwarves read as stickers: cut-outs, a count and blue bars

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 6) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

The wagon is the first place a new player looks, and the founders gather on its tile for the first days:

- **By day** the dwarves standing behind it are drawn through it as pale cut-outs with thick white rims, three overlapping, with a `×4` count over the roof (`out/playtest-12-shots/g08-wagon-z4-day1.png`, crop `k-wagon-silhouettes.png`). They read as paper stickers, not people.
- **At night** (T-1200's option D) six sleepers make a `×6` count and two `z`s on the roof; at zoom 4 each `z` is about 7 px and reads as a blue `I` or a bracket, beside the count, which is the biggest mark (`g40-wagon-sleepers-z4.png`, crops `k-wagon-sleepers-z.png`, `k-sleeper-z-6x.png`; earlier nights `k-wagon-night-sleepers.png`).

T-1214 (merging now) moves the founders round the wagon by day and into it at night, which may change the day case. This build was origin/master f19ba76c, without it.

## What to do

Check with T-1214 merged first, then mock-ups of the wagon at zoom 2 and 4, day and night:

- **A.** The sleep `z` drawn larger (a real `z`, two or three stacked, rising) and the crowd count left off a tile of sleepers.
- **B.** A count for sleepers in the `z`'s colour (`z ×6`) as one mark.
- **C.** Keep it.

And for the day: the silhouette of a standing dwarf thinner-rimmed and tinted (state colour, not white).

## Spec

23 § Graphical mode › Creatures (silhouettes, the sleep `z`, crowd counts).

## Tests

Goldens of the wagon scene if a change is picked.
