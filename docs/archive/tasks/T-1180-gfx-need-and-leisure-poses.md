# T-1180 — Drinking, warming at the hearth, chatting and sheltering have no pose: a dwarf at its needs stands idle

**Closed:** 2026-12-13, in ff18e835.

**Source:** [play-test 10](../../../reports/audits/2026-12-13-playtest-10.md) § 2 · **Size:** M · **Needs:** nothing; option picked · **Status:** open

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

## Mock-ups

Drawn by the game itself: `node test/mockups/t1180/run.mjs` on branch `t1180-mockups` (mock-up code, not for master). Each option is a Vite transform of `creatures-humanoid.ts` (the five poses, 2 frames each), `creatures.ts` (which pose, which way it faces) and, for B, `gear-layers.ts` (the props); the game code is unchanged. The pictures are in `out/t-gfx-poses-shots/t1180/` (not committed): `sheet.png` shows Now, A and B side by side in four rows, each a still of a clip (`<option>-<row>.png` are the APNG clips), then each pose's frames at zoom 4, front and back (`strips-*.png`).

- **Rows.** The played halls' hearth during the raid, nine dwarves sheltering, as played (zoom 3, `*-shelter.png`); the same hall with those dwarves given an evening's errands (staged, so every pose shows at once: two chat, one drinks, one eats, three warm their hands) at zooms 3, 2 and 4 (`*-evening*.png`); the three-year script's day-150 hearth with its comfort and social errands, as played, at zooms 2 and 3 (`*-d150*.png`, the save from T-1112's measure run).
- **The poses.** `drink` (held out at the belly, then tipped up at the side of the face, the head back), `eat` (a bite held out, then up at the mouth, a bob as it chews), `warm` (both arms out to the fire at the chest; a slow sway), `huddle` (crouched on its heels, arms round the knees, head down; a one-pixel shiver), `chat` (the hand up and open at head height, then out at the chest; leaning in). Facing: `warm` and `huddle` face the hearth's middle when within three tiles of it; `chat` faces the nearest dwarf within two tiles, one also chatting first; a dwarf seated on the hearth's chairs with no table turns to the fire. Chosen from 10's errand: `need` thirst or hunger at its errand's tile; comfort within three tiles of the hearth; social; `retreat` standing still. Beats on each dwarf's own clock, as work's are.
- **Now.** Every one of these stands idle, facing the way it came.
- **A, poses.** *Pros:* no new art beyond the rig; the crouch of a sheltering crowd and the arms held out to the fire read at zooms 2–4. *Cons:* the rig is 7 px wide and the beard layer is drawn over the clothes, so a hand at the chest or the mouth is hidden: drinking and eating read only as a lean and a bob, and chat's raised hand is one pixel beside the head.
- **B, poses with props (recommended).** A, plus a mug in the hand when drinking (froth on top while it is held low), a bite of bread when eating, and a small pale speech puff (three dots) over a talker on its gesture beat. *Pros:* drinking, eating and talking read at zoom 3 and from a glance; the mug and bread are two `tool:` layers like the hammer and the rod (drawn only in their pose). *Cons:* two more tool sprites and the puff on top of A's atlas cost; the puff is one more mark over the heads (the sleeper's `z` and the sulk cloud are the others), and at zoom 2 it is a white fleck.

**Recommendation: B.** Most of a dwarf's need time is drink and food; without the prop those poses are invisible behind the beard. If the puff is too busy, keep B's props and drop the puff.

Found while mocking up:

- **The beard hides the hands.** Any hand held over the chest is under the beard layer. This includes T-1129's `sit` meal, whose hand to the mouth does not show on a bearded dwarf. B's mug and bread are drawn over the beard, as the work tools are.
- **Day 150's comfort errands at the hearth sit** on the hearth's chairs (T-1129's `sit`), so they are already posed; what they lack is facing the fire, which A and B add.
- **Not mocked up:** the huddle's glance toward the threat (it needs the threat's side in the scene); eating at a barrel away from a table is staged, not seen as played.
- **Cost:** five animations × 2 frames × 2 facings on every adult dwarf layer and every gear layer (`DWARF_FRAMES`), plus B's two tool layers; to be measured on GitHub as `performance-budget.md` asks.

## Progress

- 2026-12-13: mock-ups made (`t1180-mockups`, sheet in `out/t-gfx-poses-shots/t1180/sheet.png`); branch `t-gfx-poses` CI run 49136602467 green. Waiting for the owner's pick. Next: implement the picked set in `creatures-humanoid.ts` (poses), `scene.ts` (a `need` query next to `work` and `seat`), `creatures.ts` (choice and facing), `gear-layers.ts` (props, if B); the tests above.

- 2026-12-13 (t-gfx-poses-impl): option B built in game code: `SceneLayers.need()` (scene.ts) and `SceneSeat.drink`/`fire`, the five poses in `creatures-humanoid.ts`, the mug and bread `tool:` layers (drink/eat and the seat's meal) in `gear-layers.ts`, `fx:talk` (`art/talk.ts`), the creatures layer's choice, facing, props and puff; constants `ISO_HEARTH_REACH`, `ISO_TALK_REACH`; spec 23 › Need poses; tests `t1180-need-poses.test.ts`, golden `iso/creatures-needs`; the zoom-1 paired trial `need poses (a) or none (b)` in `test/perf/graphics-frame-page.ts`. Goldens re-recorded: `iso/creatures-needs` (new), `iso/creatures-work` (the seated eater's bread), `iso-halls` (the raid's sheltering dwarves huddle facing the hearth), `iso-raid`, `iso-surface`, `iso/marks-tools` (one embark dwarf eating by the wagon, bread in hand). Two art fixes the new frames needed: a talker keeps its shield on its arm (not slung; slung, the arm hid it), and leg armour keeps one row on a crouch's short shins.
- Measured (`measure.yml -f suite=graphics`, branch and master side by side): branch 49146611083 and 49147735546, master 49146613631 and 49147743852. Atlas 8,915 → 10,072 frames, 4 → 5 pages, 16 → 20 MB of pages; release cold 1,446/1,407/1,359 ms against master's 1,436/1,440/1,316 on runners alike (Node cold 2.17 s and 2.19 s on both: slow runners fail the Node bound on master too). Zoom-1 paired trial `need poses (a) or none (b)`, b less a frame by frame: reference fortress −0.49 and +0.15 ms, played fortress +0.07 and −0.02 ms (noise about ±0.25 ms); few dwarves stood at a need pose in those frames (0 of 80, 1 of 20 in the last). The standard zoom-1 case's 916 pixels off by 1 in run 49146611083 is T-1160's: master's 49147743852 found the same 916, the branch's 49147735546 found 0.

## Decision

2026-12-13, by the orchestrator (a play-test finding, not owner-raised): **option B**: the five 2-frame poses (drink, eat, warm, huddle, chat) with dwarves facing the hearth or their partner, plus the props (a mug, a bite of bread, a small speech puff). Measure the frame cost on GitHub; the zoom-1 budget is T-1115's.
