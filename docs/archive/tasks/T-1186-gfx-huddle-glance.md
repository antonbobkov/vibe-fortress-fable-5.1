# T-1186 — A sheltering dwarf huddles facing the fire, not glancing toward the danger

**Closed:** 2026-12-13, in b59e9f01.

**Source:** [T-1180](T-1180-gfx-need-and-leisure-poses.md) (its "What to do" asked for the huddle to glance toward the threat's side; the mock-ups left it out and option B was built without it) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1180 gave a dwarf sheltering at the `hearth` alert (10's `retreat`) the `huddle` pose: crouched, the arms round the knees, facing the hearth's middle when within `ISO_HEARTH_REACH` of it (23 § Graphical mode › Creatures › Need poses). Nine dwarves huddled round the fire now read as afraid, but nothing in the picture says where the danger is. A glance toward it (the head turned, or the second frame's shiver toward the threat's side) would tie the crowd at the hearth to the raid outside.

## What to do

- Find the threat's side in the scene, read-only: the nearest hostile the fortress has seen (18's spotted raiders), or the alert's raid party, on the sheltering dwarf's level or not; a direction only (one of the four facings), worked out once a frame for all the sheltering dwarves, not per dwarf.
- Draw it within the huddle's two frames (no new frames on every dwarf and gear layer): e.g. the second frame's lean toward the threat's side, or the huddle facing the threat when no hearth is near.
- Mock-ups first (the played halls' raid at the hearth, `played-halls` at zoom 3), then the owner or the orchestrator picks.

## Tests

Unit (`test/unit/render/iso/`): a sheltering dwarf with a raider to its east leans or faces east on the frame the spec names; with none seen it does as now. Glyph goldens and world hashes unchanged.

## Decision

Picked without mock-ups (on the orchestrator's word): the shiver turns. A huddler by the fire faces the hearth's middle on the huddle's first frame and the danger's side on its second, the shiver (two steps in ten), so the crowd at the fire looks over its shoulders at the raid now and then; one with no hearth near faces the danger's side on both frames. No new frames: the body and every gear layer are drawn at the other facing. The side is the scene's (`SceneLayers.need`'s `glance`), worked out once a frame from the hearth's middle toward the nearest hostile the map shows (a stealthed one only once spotted, an unconscious one not), on any level, along the axis it lies farther along; with no hearth built, from the dwarf's own tile. Read-only: the world hash is unchanged by drawing. With Reduced motion the huddle holds its first frame, facing the fire.

Pictures: `played-halls` with the raid by the wagon and the `hearth` alert, played 800 ticks (the halls' hearth at 27,14,26; the nearest raider west of it), zoom 3: `out/t-gfx-small-shots/t1186-shelter-z3-before.png`, `-after.png`, and `t1186-shelter-z3-sheet.png` (crops at 2×, before on the left, after on the right, at three moments where a huddler shivers: it turns its back to the camera, toward the raid, instead of facing the fire).
