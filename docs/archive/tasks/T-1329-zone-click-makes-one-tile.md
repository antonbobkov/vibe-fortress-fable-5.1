# T-1329 — A click with a zone tool makes a one-tile zone, while dig takes two clicks

**Closed:** 2026-12-17, in 69a4a9408.

**Source:** play-test 23 (`reports/audits/2026-12-17-playtest-23.md`, finding 7) · **Size:** S · **Needs:** — · **Status:** open

## Why

Designate works by two clicks (corner, corner) or a drag. I had just dug that way, so I drew my first stockpile with two clicks too. The zone tool takes a drag only. Each click made a zone of the one tile clicked: Stockpile #1 (1 tile), Stockpile #2 (1 tile), Stockpile #3 (2 tiles). They stayed in the zone list all game, holding nothing (`reports/audits/2026-12-17-playtest-23/stockpile-open-space.webp` shows the tool; the panel says "Drag a rectangle"). Nobody makes a one-tile stockpile on purpose with their first click.

## What to do

Either:

- Zone tools take two clicks as well as a drag, the same as designate. The first click marks a corner, and the status says "click the other corner, or drag".
- Or a click without a drag makes no zone, and the status says "Drag a rectangle (dig takes two clicks; zones take a drag)".

The first is more consistent. Check it against the bedroom-over-one-bed habit (a one-tile Bedroom by click), which the second keeps.

## Spec

- `docs/02-systems/24-ui-and-input.md` § the designation and zone tools (mouse).
- `docs/04-implementation/ui-screens/panels.md` § Zones ("Choose a kind, then drag.").

## Tests

- A UI test: zone tool, click at A, then click at B. This makes one zone over A–B (first option), or no zone and the hint (second option).

## Decision

Zones take two clicks as dig does, and a drag still works (24 § Input model): a click sets the first corner, the rectangle follows the cursor with the status row "Stockpile 3×2 (6 tiles, 6 qualify) · click the other corner, or drag · [Esc] lets go", and a second click makes the zone. One tile is two clicks on it. The Zones help line reads "─ Drag a rectangle, or click two corners."

## Progress

Done on branch t-newplayer-fixes: src/ui/screens/fortress.ts, strings, spec 24, panels.md, test/unit/ui/t1329-zone-two-clicks.test.ts.
