# T-1698 — The title that the tutorial points at is black on black

**Closed:** 2026-12-25.

**Source:** [play-test 48](../../../reports/audits/2026-12-25-playtest-48.md), finding 4 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

In graphics mode the tutorial lights up the panel that a step is about. The panel's name is then black on a near-black plate: "Designate", "Zones", "Tile (48, 43, z29)". All panels do it, for as long as the step lasts, in a new player's first ten minutes. A scrap of yellow shows at the icon and at the right edge.

![The Designate panel with its title black on black](../../../reports/audits/2026-12-25-playtest-48/2-the-title-the-tutorial-points-at.webp)

## Cause

`Tutorial.draw` recolours the title row: black letters on the key colour. `drawPanel` (`src/ui/graphical/widgets.ts`) then fills the title's plate in dark stone over that colour, and keeps the letters.

## What to do

The plate takes the lit colour when its cells have it (bright brass, the letters black), as the `z 29` field on the status row does and looks right. ASCII mode is right as it is.

It is a change of looks, so it was not made in the play-test.

## Done when

A picture of steps 4, 6 and 10 shows the names, on a lit plate.
