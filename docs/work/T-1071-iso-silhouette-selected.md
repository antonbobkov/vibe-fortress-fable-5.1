# T-1071 — Silhouette the followed and the selected creature

**Source:** T-1065 (the graphics play-test of 2026-12-10, [report](../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1065 draws a silhouette over the things in front of a hidden dwarf or hostile. Its work file also asked for the creature the camera follows (`--follow`, Look's follow) and the selected creature, whatever its class: a followed tame yak behind the wagon still vanishes. The renderer does not know which creature is followed or selected; the view hands it no such id.

## What to do

- Hand the iso renderer the followed and the selected creature (the view state that Look and the inspector already keep) and let the creatures layer name it to `ctx.silhouette` in `text`, whatever its class.
- Draw its silhouette whatever share of it is hidden (no `ISO_SILHOUETTE_MIN_HIDDEN`).

## Tests

Unit: a followed tame animal behind a grove draws a silhouette; the same animal not followed draws none.
