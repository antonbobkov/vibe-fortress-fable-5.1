# T-1378 — Marking "seed" for trade sells every turnip seed the farm plot is set to sow, with no word

**Source:** play-test 27 (`reports/audits/2026-12-19-playtest-27.md`, finding 9) · **Severity:** minor (the player chose it, but a year's farm hangs on it) · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (seed `deep-327-1`), the Wildwood caravan, Autumn 12, Year 1. The fortress had nothing made to sell. In Stocks I marked the whole "seed" category for the depot ([t], Space), which is the quick way to raise trade goods. The broker sold all of it for 42 strawberries.

On Spring 1, Year 2: "Farm plot #1 has no turnip seeds." The only farm was set to turnip for spring and summer, and every turnip seed had gone to the Wildwood.

The trade screen already marks what the fortress needs. Linen showed "the hospital wants". Nothing marked seeds that a farm plot is set to sow. Neither Stocks' [t] nor the trade screen warned.

## What to do

- On the trade screen, mark a seed a farm plot is set to sow in a coming season: "a farm sows it" (as "the hospital wants").
- When the offer would leave fewer seeds of a species than its plots' tiles for the next season that sows it, add a line under the offer: "Leaves 0 turnip seeds: Farm plot #1 sows 10 in Spring."
- Maybe: Stocks' [t] on a category skips seeds a plot needs, keeping the plot's tile count, and says so ("kept 10 turnip seeds for Farm plot #1").

## Spec

- `docs/02-systems/20-trade-and-caravans.md` (§ Trade screen, the "wants" marks).
- `docs/04-implementation/ui-screens/panels.md` (§ Stocks [t]; § Trade).

## Tests

- A UI test: with a plot set to turnip, the trade screen marks turnip seeds; an offer of all of them shows the "leaves 0" line.
