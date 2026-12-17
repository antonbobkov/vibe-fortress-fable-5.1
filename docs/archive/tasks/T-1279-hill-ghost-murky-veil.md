# T-1279 — Higher ground lies over the surface as a murky dark veil

**Closed:** 2026-12-16, in 51b053f4a.

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 1) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

T-1194 (option B) and T-1220 (option C) ghost a hill's top over the cut where the view's level runs under it, at `ISO_HILL_GHOST_ALPHA` (0.45) for the ground and `ISO_HILL_GHOST_PLANT_ALPHA` (0.3) for its trees (`src/render/constants.ts`). On Silverstair's surface (z32, Year 4) the land rises a level to the east and south-east, and the ghost covers a third to a half of the screen at zoom 1 and 2:

- At 0.45 over the near-black cut, the grass becomes a dark olive sheet, and its trees are faint grey smudges. It reads as a shadow, fog or a dirty pane of glass over the map, not as higher ground (`reports/audits/2026-12-16-playtest-21/hill-ghost-veil.webp`, the right half; `hill-ghost-z1.webp`, the lower right).
- Its edge against the lit meadow is a saw-tooth of dark-green tile steps, the darkest and most regular shape on the surface.
- It is there on every surface screen: day, night, storm and every turn of the view. It is the first thing the eye lands on after the wagon, and it makes the fortress look half-drawn.

The ghost does its job (the player does not mistake the hill's trees for trees of the view's level), but it is drawn darker than anything else on the surface.

## What to do

Mock-ups of the same views (Silverstair's z32 at zoom 1 and 2, day and night, one turn), then a pick:

- **A.** Draw the higher ground lighter: the ghost at about 0.75, a step darker than the lit meadow, so it reads as the same grass in shade.
- **B.** A, plus a light rim along the ghost's edge (the hill's lip), so the step reads as a rise and not as a stain; trees at about 0.5.
- **C.** Keep it.

Whatever is picked, the ghost must still never read as ground the dwarves can walk on at the view's level.

## Spec

23 § Isometric view › The hill's top over the cut (`ISO_HILL_GHOST_ALPHA`, `ISO_HILL_GHOST_PLANT_ALPHA`, any rim).

## Tests

Goldens of a hill over the cut, if a change is picked.

## Owner's call

2026-12-16: the owner asked for the hill ghost to go: "it should just show the inside like before". This settles it with no ghost, which none of the options above offered. The work goes with the owner's hill-ghost task on branch t-owner-1216, which closes this file.

## Decision

Settled by the owner's "show the inside like before" (2026-12-16): the ghost is removed and a hill over the view shows its inside, as the cut shows all rock (T-NEW owner-hill-ghost-off, `docs/work/T-1290-owner-hill-ghost-off.md`). No mock-ups needed.
