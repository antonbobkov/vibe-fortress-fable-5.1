# T-1131 — Tooltip boxes keep the glyph look in graphics mode

**Closed:** 2026-12-12, in da1128e6.

**Source:** [graphics play-test 6](../../../reports/audits/2026-12-12-graphics-playtest-6.md) § 3 · **Size:** S · **Needs:** — · **Status:** open

## Why

The tooltip box over a cut row (`drawTooltip` in `src/ui/widgets/label.ts`; 24 § Input model) draws in graphics mode the way it draws in glyph mode: the text between a `[` and a `]` on flat panel colour, with only a `cover` mark under it. Everything around it is drawn as panels with frames, rows and icons, so the box looks like a leftover from text mode:

- `[• Greaves · 2 bars]` over the forge's recipe list (`c02-forge-panel.png`).
- `[Every panel in a list…]` across the status row, which overwrites the date with no edge between them: "Day 15 of A[Every…" (`d02-more.png`).

## What to do

- In graphics mode, give the box a `tooltip` mark: a small framed panel with a one-pixel lantern edge and a shadow, the same as the dropdown's list. Drop the brackets.
- Keep glyph mode's `[…]` as it is.
- Keep a box that lies over the status row or the key bar inside the map's rows, above the bars (`maxRows` already limits its height; also limit where it starts).
- Decide in 24 § Graphical interface › Marks (a `tooltip` mark) and § Input model (no brackets in graphics).

## Tests

Unit (graphics): hovering a cut recipe row gives a `tooltip` mark and no `[` or `]` cells in the box; in glyph mode the brackets stay. A hover on the strip's `≡ more` puts the box above the status row.
