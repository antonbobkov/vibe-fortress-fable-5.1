# T-1164 — Settings: the Interface size hint names its value, and the shown-at note uses the row's words

**Closed:** 2026-12-13, in 08f69174.

**Source:** [play-test 8](../../../reports/audits/2026-12-13-playtest-8.md) (Noted, not filed: "Settings") · **Size:** S · **Needs:** — · **Status:** open

## Why

In graphics mode the hint under the Settings list reads "Interface size Auto: larger text on a large window." whatever Interface size is set to (1×, 1.5×, 2×), and Graphics zoom's hint names Auto whatever it is set to. The note for a size the window cannot show reads "Interface size 2 (shown at 1.5: …)", while the row reads "2×".

## What to do

- At `Auto` each hint stays as it is. Set to a fixed value, the row's hint names the value as the row shows it and says what Auto would do: "Interface size 1.5×: the same on any window. Auto: larger text on a large one.", "Graphics zoom 2×: the same on any window. Auto: a closer map on a large one."
- The shown-at note words both zooms as the row does, in both display modes: "Interface size 2× (shown at 1.5×: needs 1664 × 832 px)", "Zoom Auto (shown at 0.75×: …)".
- Record it in `menus-and-world.md` § Settings.

## Tests

Unit (graphics, Settings at 1280 × 800): the hint at Auto, 1× and 1.5×; at 2× the note reads "Interface size 2× (shown at 1.5×: …)"; Graphics zoom at 2× on its row names 2×.
