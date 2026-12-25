# T-1676 — No artifact can come from a mason or an engraver

**Source:** [play-test 45](../../reports/audits/2026-12-25-playtest-45.md), finding 7 · **Severity:** to decide · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The hall made no artifact in two years, and hardly could have. All that it did was cut stone: statues, tables, slabs, hundreds of carved tiles. Its best hand was a mason of skill 8. The Thane asked twice for "something superior, of anyone's make".

## Why

An idea comes to the highest of the *making* skills from level 12 on (`MAKING_SKILLS`, `INSPIRE_MIN_LEVEL` in `src/systems/dwarves/`): weapons, armour, wood, leather, clothes, crafts and runes. Masonry and engraving are not among them, and a hall that lives by them never gets a second kind of master.

## What to do

- **A.** (my pick) Masonry counts too: a statue, a table, a chair or a well-curb with a name. A named statue of somebody whom the hall remembers is the finest thing a builder could be given.
- **B.** Engraving as well: one wall that is talked about. It has no item to carry, so it needs more thought (T-1669 gives the walls their scenes first).
- **C.** Leave it: artifacts are for the workshops.

## Done when

The owner has chosen; for A, a mason of level 12 can be inspired and what is made can stand in a room and be stolen like the rest.

## Decision

2026-12-25, orchestrator: A. Engraving waits for T-1669.
