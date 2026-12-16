# T-1237 — Hints and recipe lines name workshops the hall has not worked out

**Closed:** 2026-12-15, in 3754296a.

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

## Decision

- A hint adds a sentence after its text for each workshop it names that the hall has not worked out: "The hall works out the clothier's shop at the carpenter's workshop before it can build one." The hints table keeps one text, and a fortress without studies reads it unchanged. The hints that name a workshop are listed in `HINT_WORKSHOPS` (`src/ui/hints.ts`): containers (clothier), fuel (wood furnace), cage (kennel), magma (forge), glowcap (jeweler), cap (runeforge). Others name no workshop, or only the four a new hall knows.
- A note's workshop gets "(worked out at the kitchen)": `whereMade` and its list (Add order and the Workshop panel's recipe notes, a blocked workshop's fuel and input lines, a candle stand, a lever's mechanism, a whim, a squad's weapons) and the one-maker note ("weave cloth at a loom (worked out at the carpenter's workshop)").

## Progress

- Done with T-1228 on its branch: `src/ui/messages.ts` (`studyHostOf`, `workshopList`), `src/ui/hints.ts`, `src/ui/panels/orders.ts`; 12 § Player-facing, 24 § Hints, `ui-keymap-and-screens.md` § Hints, `panels.md` § Add order. Test: `test/unit/ui/t1235-study-playtest.test.ts`. Shots: `out/t-benches-hints-shots/{before,after}-*-15-bed-made-at.png`, `after-*-17-hint-containers.png`.
