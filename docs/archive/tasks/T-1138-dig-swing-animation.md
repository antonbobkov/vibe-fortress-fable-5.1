# T-1138 — A miner swings its pick at the face it digs, a woodcutter its axe at the tree

**Closed:** 2026-12-12, in bc42cabc.

**Source:** the owner's play-test of the live game in graphics mode, 2026-12-12 ("Add digging/pick animation") · **Size:** M · **Needs:** — · **Status:** open

## Why

A dwarf digging, channelling or felling a tree stands idle at its work in graphics mode: the humanoid rig has idle, walk, attack, hurt, lying and asleep, and nothing for work. A miner's pick is not drawn at all unless it is the dwarf's weapon (11's held tool is not equipment), so a miner at a face looks like a dwarf staring at a wall.

## What to do

- A `work` animation for the adult dwarf's layers and every gear layer: a two-handed swing, wound up, struck, eased back, posed in code like the other frames, facing the tile it works at every turn of the camera.
- Play it for a dwarf working (11's `working`) a job whose tool is a pick or an axe; chips and dust in the struck material's colour from the step the stroke lands on.
- Draw the held tool in the weapon hand.
- Reduced motion: the first frame held, nothing flies.

## Decisions

- **Which jobs.** Every job whose `tool` is a pick or an axe (`jobs.md`): dig, channel, carve stairs and ramps, remove a construction, cut ice, chop. Smoothing, engraving, building and workshop work have no tool swing yet (a follow-up).
- **The swing.** `work` 3 frames on adult dwarves and their gear only (`DWARF_FRAMES`; a child does no work, other humanoids have no jobs): hands overhead with the tool's head behind (−150°), struck in front with the knees bent (15°, about level, so the face drawn in front of the worker does not hide the blow; from behind −15°, up into the picture at the face beyond), eased back (−5°; from behind −35°). Facing the camera the chips start 3 px back and up from the tool's head for the same reason. Even so, facing the camera the face struck (drawn in front of the worker) hides most of the chips; from behind they fly in full view. The beat holds the wind-up two frame steps, the strike two, the ease one (625 ms a stroke), each worker on its own beat by its id. Animation priority: lying, asleep, hurt, attack, the slide of a step, work, the walk cycle, idle.
- **Shield and cloak at work.** Both hands are on the haft, so a shield is slung on the back at the off shoulder (its face over the back from behind, its edge past the shoulder from the front) and a cloak's flare is drawn close; the gear test wants every layer seen in every frame, and a shield on the off arm is wholly behind the body in the strike seen from behind.
- **Facing.** The world direction to the worked tile, kept after the work; a tile under it (a channel, stairs dug down) keeps the facing it had.
- **Chips.** `fx:chips`, 3 frames, one drawn facing (mirrored to the left), tinted by the material of the worked tile (`materialAt`): a dust puff and seven chips, each a lit pixel over a dark one so they read on the face they came from. Drawn at the tool's head on the strike frame (`workBite`), from the strike step on.
- **The hand.** The tool swung at work; else the weapon; else a pick or axe the dwarf holds (`Worker.toolId` carried by it). So a miner walks with its pick and a soldier keeps its sword in hand unless it is swinging a pick.

## Tests

`test/unit/render/iso/t-new-work-swing.test.ts`: the frames; the scene's `work`; at every turn the body plays `work` 0, 1 and 2, faces the face, holds the pick, and the chips (granite's colour) fly only past the wind-up; Reduced motion holds frame 0 with no chips; a miner with no job holds its pick, one with no tool nothing. The art tests' frame counts grow by the work frames.
