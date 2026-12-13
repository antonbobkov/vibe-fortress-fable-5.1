# T-1144 — A dropdown's open list has no frame in graphics mode

**Closed:** 2026-12-12, in 2ed8631e.

**Source:** [T-1131](T-1131-gui-tooltip-box-text-look.md) (graphics play-test 6 § 3) · **Size:** XS · **Needs:** — · **Status:** open

## Why

T-1131 gave the tooltip box a `tooltip` mark: a small framed panel, a unit of outline with a unit of lantern inside it and a shadow along its right and bottom sides (24 § Graphical interface › Marks, Tooltip). Its work file asked for the box to look "the same as the dropdown's list", but the dropdown's open list (`dropdown` in `src/ui/widgets/dropdown.ts`) is only a `cover` mark: its rows stand on the stone with no edge, so over a panel of the same stone the list's end is hard to see (the embark screen's presets, Settings' choices).

## What to do

- In graphics mode, draw the open list with the tooltip's frame and shadow round its rows (a `tooltip`-like mark over the list's rectangle, or the `cover` drawn framed when a widget asks for it). Glyph mode stays as it is.
- Decide in 24 § Graphical interface › Marks.

## Tests

Unit (graphics): an open dropdown records the framed mark over its list; the picture goldens that show an open list (if any) move only there.
