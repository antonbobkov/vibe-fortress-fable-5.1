# T-1494 — Unquiet dead E: the bone-caller, its warning, and the four lines of the vision

**Closed:** 2026-12-23, in 38b16024b.

**Source:** [the unquiet dead, detailed](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#part-e) · **Size:** M · **Needs:** T-1493 · **Status:** open

## What to do

- Part E, who comes, the kit, the warning, the panel, the thoughts; the four lines of section 8.

The decisions that bind every part are in [T-1480](../../work/T-1480-the-unquiet-dead.md).

## Spec

The documents the design's section 8 names for this part ([by document](../../../reports/designs/2026-12-23-the-unquiet-dead-detailed.html#edits)). They are edited in place as plain specification.

## Done when

- `bone_who_comes`, `bone_no_draw`.

## Decision

- A bone-caller steps onto the map `ARRIVAL_TICKS` after the party's first, and the others' trickle is reckoned without it: every other member keeps its tick, as well as its tile and gear.
- The warning is two lines: the party's line names it after the breakers ("…, with a picklock and a bone-caller."), and `BonecallerWarned` carries the bodies in the open at that tick. The Threats panel counts them live while it is in view.
- The Coming line keeps its order, so the bone-caller stands before the day: "…, from the north, with a bone-caller, tomorrow."
- Look shows Raise in the ordinary channel line, not in a line of its own; a stranger's body reads "Was a gloam warrior.", a dwarf's "Was Orm Ashbrow, of this hall." (the profession is not kept on the risen).
- `they_raised_my_friend` names the dead twice, so a thought's text now fills every place of its word.
- The ground a bone-caller stands on is the second colour of its `fg` cell, "`bone_white` on `caller_ground`".
- A clip scene, `raising`, sets one down by the wagon for pictures.

## Progress

- Tests: `test/unit/threats/t1494-bonecaller.test.ts`; the scene in `gfx-playtest-3-clip-scenes.test.ts`.
- `ci.yml` run 51418770143 is green on the finished code, for T-1493 too; no golden moved.
- Sweep: skipped (light-testing week).
