# T-1426 — Glyph mode: a key bar tooltip covers the open panel's last row

**Closed:** 2026-12-22, in bfe023100.

**Source:** [UI sweep 2](../../../reports/audits/2026-12-22-ui-sweep-2.md), finding A · **Severity:** minor (hides keys while the pointer rests on the key bar) · **Size:** S · **Needs:** — · **Status:** open

## Why

In glyph mode at 1920 × 1080 (120 × 67 cells), rest the pointer on the key bar's `[≡] more` and open a panel by its key. The tooltip box "[Every panel in a list: a click on a row opens it, as its key does.]" is drawn on the map view's last row, from column 52 to the right edge. That row is also the sidebar's last row, so the box covers it:

- Civilizations: its foot `[d] depot  [t] trade now`, drawn on the frame's bottom edge, is hidden (`out/t-ui-sweep-2-shots/try/halls-civs-tooltip.png`).
- Any panel with words on its last row loses them the same way. On the mature fixture the box sits on Orders' foot under the standing orders (`try/ref-orders-tooltip.png`).

The box stays until the pointer moves. A player who clicks `[≡] more` and then picks a panel by its letter sees the panel with its foot covered.

24 § Input model, Hover: "On the fortress screen the box lies in the map view's rows, so a box for a cell of the log strip, the status row or the key bar stands above them and never covers the date or a key". A box for a cell of an open panel "never [stands] over a control of the panel". The key bar's box breaks the second rule because the sidebar shares the map view's rows. Graphics mode is fine: there the box stands over the map, right-aligned above the key bar, under the panel's foot.

## What to do

- With the sidebar open, a box for a key bar, status row or log strip cell lies in the map view's columns left of the sidebar. It wraps to those columns as a panel cell's box does.
- That matches the rule for a panel cell's box, which already keeps to the map view's columns.
- Spec: add one clause to 24 § Input model, Hover ("…and, with the sidebar open, left of it").

## Spec

- `docs/02-systems/24-ui-and-input.md` § Input model (Hover: the tooltip box).

## Tests

- A UI test in glyph mode at 120 × 67: hover the `[≡] more` cell, open Civilizations, and check that the sidebar's last row still reads `[d] depot  [t] trade now` and that the box's cells all lie left of the sidebar.

## Decision

A tooltip box for a cell outside an open panel (the key bar, the status row, the log strip) that would meet the panel keeps to the columns left of the panel, wrapped to them, and so never covers the panel's foot. Glyph mode shares the map view's last row with the sidebar, so the box from `[≡] more` now stands left of the panel and the panel's last row (`[d] depot`) stays readable. A box that already clears the panel is unchanged. Spec: 24 § Input model (Hover). Test: `test/unit/ui/t1426-keybar-tooltip.test.ts`.
