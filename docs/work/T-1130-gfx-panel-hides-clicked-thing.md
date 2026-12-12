# T-1130 — Clicking the map's right side opens a panel over what was clicked

**Source:** [graphics play-test 6](../../reports/audits/2026-12-12-graphics-playtest-6.md) § 2 · **Size:** S · **Needs:** — · **Status:** open

## Why

A panel opens on the right, 36 columns wide, and the map view keeps its top-left corner. At 1280 × 800 that is the right 45% of the map. A click there on a workshop, a dwarf or a tile opens its panel right over it:

- The forge clicked at (752, 354) disappears under its own workshop panel (`c01-forge-click.png`, `c02-forge-panel.png`).
- The tile clicked at (900, 250) is under the Look panel that describes it (`k01-click-right-covered.png`).

The player loses the thing they are reading about. The selection box and the hover square are hidden too. The picture of a workshop's work and its orders are no longer side by side. Glyph mode does this as well, but there one cell is small; in graphics mode a building is a picture the player recognises.

## What to do

- When a click (or `Enter` at the cursor) opens Look, a building's panel or a unit's panel, and the clicked tile would be covered by the panel or within two tiles of its edge, pan the view so that tile is in the middle of the strip of map left uncovered. Pan once, at the open: don't follow while the panel stays open.
- Opening a panel from a key or a hotkey button doesn't pan, since nothing was clicked.
- Do the same in both display modes; in glyph mode it costs only the same pan.
- Decide in 24 § Panels (the open) and 23 § Camera (the pan, which keeps the level and the turn).

## Tests

Unit (graphics, 1280 × 800): a click on a workshop at x 900 opens its panel and the workshop's `screenOf` is left of the panel's first column. A click at x 200 does not move the centre.
