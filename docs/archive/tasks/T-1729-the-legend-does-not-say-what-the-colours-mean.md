# T-1729 — In ASCII the Legend does not say what the colours mean

**Closed:** 2026-12-26.

**Source:** [play-test 50](../../../reports/audits/2026-12-26-playtest-50.md), finding 3 · **Kind:** fault · **Severity:** medium · **Size:** S to M · **Needs:** nothing · **Status:** open

## What was seen

The ASCII map says much by colour, and all of it is good once one knows it. The Legend (`[?]` `[2]`) lists every letter and explains none of the colours:

| On the map | What it means | In the Legend |
|---|---|---|
| a dwarf's face white, yellow, red, blue, green | well, in need, wounded, asleep, soldier | no |
| dark red ground | "In a raider's line of fire" (Look) | no |
| violet or gold `*` in turn with a face | an idea waits, a work is being made | no |
| brown ground | an artifact, or who carries one | no |
| dark red letter on gold | a foe with an artifact | no |
| white letter on red ground | a great beast | no |
| red triangle, two dots | a beast above, a beast in hiding | no |
| a red door | locked | no |
| buildings | drawn in the colour of their stuff | all white |
| the overlays | drawn in their colours | `∙`, all white |

In graphics mode the Legend shows the marks as pictures.

## Cause

`helpGlyphRows` in `src/ui/panels/help.ts` (near line 331): rows come from the tables of terrain, creatures, items and buildings. The marks are made in `src/render/compositor.ts` and have no row. The colours of the buildings' rows are not given.

## What to do

A heading "Colours and marks" at the top of the ASCII Legend with one row for each line above, drawn as the map draws it. The overlay rows in their own colours.

## Done when

Whoever sees a yellow face or a red floor for the first time finds it in the Legend.
