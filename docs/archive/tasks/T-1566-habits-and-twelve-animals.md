# T-1566 — Habits, and the first twelve animals

**Closed:** 2026-12-24, in 1ff85442e, 8b73f3d95.

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** L · **Needs:** nothing · **Status:** open

Part of [T-1564](../../work/T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

Wave 1. The habit column, `habits.md` and its content check (§§ 3.3, 4.1); the hooks forage, signal and infest; vermin (§ 4.2); the twelve rows of batch one with their streams, remains and parts (§§ 3.1, 3.2, 3.4, 3.8, 3.9). No system asks what species it is looking at. Old seeds keep their old arrivals, day for day.

## Done when

Each of the twelve does its habit in a test, and the Look panel prints its line.

## Decision

- The table is `creatureHabits` ([habits.md](../../03-content/habits.md)): `habits` is the lingerers'. A hook has its parameters in the row, so the check refuses a habit without its line, a parameter its hook does not read, and a creature whose habit is no row.
- *Old arrivals.* Old species wait only for an old dangerous arrival, new ones for either. One spell for all would have moved old arrivals. Five years of two biomes roll the same old groups on the same days with the new animals and without. In a running world the new ones still touch the old: they take tiles, are hunted, frighten deer. With their lists emptied, the flat world's hash is the old one, bit for bit.
- *Rats* leave no body (no hauling, no miasma), so the cat's gift is a thought and not an item. Food in a farm plot under a roof counts as loose until it is hauled.
- *Stealth* of a wild animal is new: a deer notices the night cat only at 4 tiles. Dwarves see it: hiding from the fortress is 18's, of hostiles.
- *Cinder shell* halves fire on scale armour, the only armour a shell makes; the design's shell shield does not exist in the game.
- *The geese* do not in fact wake anyone: the sleeper has the thought and sleeps on.
- *A herald* speaks once a party, a day before its warning (an ambush: before it comes), and stays at that edge.
- *A nest's* things lie on the tree's tile, forbidden, and are free when it is felled.

## Tests

`test/unit/animals/t1566-habits.test.ts`: each of the twelve once, the old arrivals, the thoughts, the notices, the save.
