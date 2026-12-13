# T-1163 — Esc from Orders opened by a workshop goes back to the workshop panel

**Closed:** 2026-12-13, in 08f69174.

**Source:** [play-test 8](../../../reports/audits/2026-12-13-playtest-8.md) (Noted, not filed: "Orders after Add order") · **Size:** S · **Needs:** — · **Status:** open

## Why

A player adds an order from a workshop's panel (`[n]`, or a click on a recipe). Add order closes on `Enter`, and the Orders panel shows the workshop's orders. `Esc` from there then closes the panel to the map, so the player has lost the workshop they were working with.

## What to do

- The Orders panel opened from the Workshop panel (an order added, `[o]` its orders, `[f]` material) goes back to the Workshop panel on `Esc` while the workshop stands, keeping the panel's way back to Look. Orders opened in any other way (`o`, the strip, an out-of-stock line) closes to the map as before.
- An Add order that the Workshop panel opened and that closes without an order (`Esc`, `[Esc] back`) goes straight back to the Workshop panel. An Add order opened from the Orders list closes back to the list.
- Record it in `panels.md` § Workshop and § Add order.

## Tests

Unit (fortress screen): after Add order from a workshop, `Esc` shows the Workshop panel again, and `Esc` then closes to the map; Add order from the workshop closed with `Esc` is the Workshop panel; `[o]`, then `[n]` and `Esc` is the Orders list, and `Esc` the workshop; Orders opened another way closes to the map; a workshop removed meanwhile closes to the map.
