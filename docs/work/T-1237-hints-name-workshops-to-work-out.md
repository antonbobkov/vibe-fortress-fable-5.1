# T-1237 — Hints and recipe lines name workshops the hall has not worked out

**Source:** play-test 13 (`reports/audits/2026-12-15-playtest-13.md`, finding 6) · **Size:** S · **Needs:** — · **Status:** open

## Why

With studies on, a new fortress knows the carpenter's, the mason's, the kitchen and the still. Some older text still sends the player to workshops it does not know:

- On day 2, `hint_containers` said "The carpenter makes barrels; the clothier makes bags." The clothier's shop is not in the Build list. It is a study at the carpenter's, and nothing says so (`reports/audits/2026-12-15-playtest-13/09-clothier-hint.webp`; `src/content/hints.json`). The leatherworks, the other way to make bags, is also a study (at the kitchen).
- The carpenter's recipe card says "Bed (straw) · no fiber or straw or reed: made at a farmer's workshop" (`ui.orders.pick.made_at`). The farmer's workshop was a study at the kitchen. The card does not say that it has to be worked out first, or where.

T-1228 adds new hints for studies. It does not change the old ones that name a workshop.

## What to do

- When a hint or a `made at` line names a workshop the hall does not know, add where it is worked out: "the clothier's shop (worked out at the carpenter's) makes bags", "made at a farmer's workshop, worked out at the kitchen".
- With studies off (old saves), leave the text as it is.
- Check the other hints in `src/content/hints.json` that name a workshop. For example, the hint for a pallet without a workshop names cloth and straw.

## Spec

`docs/03-content/ui-keymap-and-screens.md` (the hints table, `hint_containers`) and 12 § Studies (how an unknown workshop is named).

## Tests

UI tests with studies on:
- `hint_containers` and the bed card's `made at` line name where the workshop is worked out.
- With the workshop known, the plain text is unchanged.
