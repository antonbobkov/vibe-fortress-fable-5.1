# T-1186 — A sheltering dwarf huddles facing the fire, not glancing toward the danger

**Source:** [T-1180](../archive/tasks/T-1180-gfx-need-and-leisure-poses.md) (its "What to do" asked for the huddle to glance toward the threat's side; the mock-ups left it out and option B was built without it) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1180 gave a dwarf sheltering at the `hearth` alert (10's `retreat`) the `huddle` pose: crouched, the arms round the knees, facing the hearth's middle when within `ISO_HEARTH_REACH` of it (23 § Graphical mode › Creatures › Need poses). Nine dwarves huddled round the fire now read as afraid, but nothing in the picture says where the danger is. A glance toward it (the head turned, or the second frame's shiver toward the threat's side) would tie the crowd at the hearth to the raid outside.

## What to do

- Find the threat's side in the scene, read-only: the nearest hostile the fortress has seen (18's spotted raiders), or the alert's raid party, on the sheltering dwarf's level or not; a direction only (one of the four facings), worked out once a frame for all the sheltering dwarves, not per dwarf.
- Draw it within the huddle's two frames (no new frames on every dwarf and gear layer): e.g. the second frame's lean toward the threat's side, or the huddle facing the threat when no hearth is near.
- Mock-ups first (the played halls' raid at the hearth, `played-halls` at zoom 3), then the owner or the orchestrator picks.

## Tests

Unit (`test/unit/render/iso/`): a sheltering dwarf with a raider to its east leans or faces east on the frame the spec names; with none seen it does as now. Glyph goldens and world hashes unchanged.
