# T-1731 — The tutorial says "in the black" where ASCII is brown, and the map filter has no colours

**Closed:** 2026-12-26.

**Source:** [play-test 50](../../../reports/audits/2026-12-26-playtest-50.md), finding 5 · **Kind:** faults; 3 is an idea · **Severity:** medium, since it meets every new player in ASCII · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

1. **Step 4 of the tutorial** says to draw a box "in the black, right beside open ground". On the ASCII map the rock beside open ground is brown hatching. What is black is the inside of the hill, which nobody can reach. I did as told and read "25 designated · no dwarf can reach it yet: open a side or a stair above." In graphics mode the word is "grey", and that is right.
2. **The filter of the world map** lists the lands by their signs, all in white. Three are `♣`, two `▲`, three `"`. The map and the legend have the colours.
3. *(Idea)* **Finding what matches.** The filter dims the rest. In my world 15 of 1,444 regions were left at peril 3, fifteen small signs on a dark map. A key that goes to the next one would do.

## Cause

1. `src/ui/strings.ts`, `ui.tutorial.undug.glyphs: 'black'`.
2. `filterRows` in `src/ui/screens/world_map.ts` gives text only. `drawLegend` below it uses `compositor.biomeCell`.

## What to do

1. "in the brown hatching", or the colour that the map in view has beside open ground.
2. The sign of each land through `biomeCell`, as in the legend.
3. `[n]` for the next match, with "3 of 15".

## Done when

A player who does what step 4 says has dwarves digging, in both modes.
