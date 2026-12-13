# T-1180 — Drinking, warming at the hearth, chatting and sheltering have no pose: a dwarf at its needs stands idle

**Source:** [play-test 10](../../reports/audits/2026-12-13-playtest-10.md) § 2 · **Size:** M · **Needs:** owner's pick of a mock-up (look change) · **Status:** open

## Why

T-1129 and T-1141 gave work its poses (swing, tap, craft, tend) and a dwarf on a chair its sit, with the hand to the mouth when it eats or drinks there. Everything else a dwarf does for itself is drawn as `idle`, the same two-frame stand as a dwarf with nothing to do:

- **Drinking** away from a chair: at a barrel in a stockpile, at the river, at a well. Play-test 9 heard 60 slurps a minute at the reference fortress's hearth at 4×; on the map none of those dwarves moves.
- **Comfort** (10's `comfort` errand) and **social** (chatting): drawn as a dwarf with nothing to do (the day-150 scripted fortress's `comfort` errands, `c06-d150-hearth-frames/000.png`).
- **Sheltering** from a raid (`retreat`): the nine dwarves who fled to the played halls' hearth stand round the fire facing every way, still (`out/t-playtest-10-shots/d09-halls-hearth-frames/040.png`); a huddle or a crouch would say they are afraid.
- **Eating** away from a table, which T-1129 left as idle.

Play-test 9 measured need errands at 44% of a dwarf's day and leisure 16–17% against 27–32% work, so most of the time a player looks at a dwarf it is in a pose that says "doing nothing". With work posed, the needs now stand out as the still part of the picture.

## What to do

Mock-ups first, then the owner picks which poses (each a short loop on the adult dwarf's layers and its gear, like `tend`; Reduced motion holds the first frame):

- **drink:** a mug (or cupped hands at water) raised to the mouth and lowered, facing the drink's tile or the water.
- **warm:** both hands held out toward the fire, facing the hearth's middle, a slow sway.
- **huddle:** sheltering from danger, crouched, glancing toward the threat's side.
- **chat:** facing the nearest dwarf it is chatting with, one hand moving; two chatting dwarves face each other.
- **eat standing:** the sit pose's hand-to-mouth, standing.

Choose by 10's errand (`Brain.behavior` `need` with `activity` thirst, hunger, comfort, social; `retreat`) and the errand's target, read in `render/scene/` as `SceneWork` is. Mind the atlas budget (each animation adds its frames to every adult dwarf layer and gear layer; `performance-budget.md`, measured on GitHub).

## Spec

23 § Graphical mode › Creatures (Work poses, a new Needs poses paragraph); `render/scene/scene.ts` (a `need` pose next to `work` and `seat`).

## Tests

Unit (`test/unit/render/iso/`): a dwarf on a `thirst` errand at its drink's tile, in its drinking step, draws `drink`; one warming at a hearth draws `warm` facing the hearth; one walking to its drink draws `walk`. Graphics goldens with these dwarves re-recorded and named; glyph goldens byte-identical.
