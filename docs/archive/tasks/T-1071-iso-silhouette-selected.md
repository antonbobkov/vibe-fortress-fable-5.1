# T-1071 — Silhouette the followed and the selected creature

**Closed:** 2026-12-10, in a958b355.

**Source:** T-1065 (the graphics play-test of 2026-12-10, [report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1065 draws a silhouette over the things in front of a hidden dwarf or hostile. Its work file also asked for the creature the camera follows (`--follow`, Look's follow) and the selected creature, whatever its class: a followed tame yak behind the wagon still vanishes. The renderer does not know which creature is followed or selected; the view hands it no such id.

## What to do

- Hand the iso renderer the followed and the selected creature (the view state that Look and the inspector already keep) and let the creatures layer name it to `ctx.silhouette` in `text`, whatever its class.
- Draw its silhouette whatever share of it is hidden (no `ISO_SILHOUETTE_MIN_HIDDEN`).

## Tests

Unit: a followed tame animal behind a grove draws a silhouette; the same animal not followed draws none.

## Decisions (made in the work)

- The selected creature is the one Look shows (the Look panel open on a creature); Look's follow follows that same creature, so there is one: the fortress screen answers it (`focusCreature()`), and the app hands it to the graphical painter as a `focus` map mark beside `cursor` and `hover` (graphics only; the glyph mark painter and the iso mark painter draw nothing for it). The renderer reads it into `LayerContext.focus`. The clip recorder hands the creature `--follow` names as the same mark, so a followed clip silhouettes its subject. The Units list's highlighted row is not a selection on the map.
- Its silhouette is drawn over every picture that hides any of it (no `ISO_SILHOUETTE_MIN_HIDDEN`), over the same pictures as a dwarf's (things of its level, and the standing pictures of the levels above, T-1072), in its ring's colour (a dwarf's state colour, `hostile`, a trader's civilisation), else `world_cursor`, the cursor's colour.
- The test uses a tame yak behind the T-1065 grove; and a dwarf behind one oak, hidden too little for its own silhouette, draws one only as the focus.
