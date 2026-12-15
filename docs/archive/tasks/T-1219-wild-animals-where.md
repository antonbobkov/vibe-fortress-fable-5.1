# T-1219 — The beast hint says the Wild tab shows where it is; it does not

**Closed:** 2026-12-15, in ce2b1ea8.

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 4) · **Size:** S · **Needs:** — · **Status:** done (branch t-pt12-ui)

## Why

When a bear came (day 18), the hint said "A beast that hunts dwarves is near. [m] then [3] raises the Hearth alert … [n] then [2] shows where it is." `n` then `2` opens the Animals panel's Wild tab: `bear x1 · Hunt no · Doing sleep`. It does not say where, and neither a click on the row nor `Enter` moves the view (`out/playtest-12-shots/g49-wild-tab.png`, `g50-bear-click.png`, `g50b-bear-enter.png`). The bear was at 30,95 on the surface, out of view; the player cannot find it.

`src/ui/panels/animals.ts` has no centre or Look action for a wild row.

## What to do

Give a wild row a way to the animal, as other lists have (24 § Centre and follow): `Enter` or a click opens its Look (or centres the view on it and goes to its level), and the row says where (`near the brook`, or its distance and direction from the hearth). Or reword the hint to what the panel does.

## Spec

24 § Animals panel (Wild tab) and `hint_predator` / `hint_predator_open` in `src/content/hints.json`.

## Tests

A UI test: a wild animal out of view; `n`, `2`, `Enter` puts it in view (or opens its Look).

## Decision (orchestrator, 2026-12-14)

each row of the Wild tab names where the animal is (direction and distance from the hearth or wagon) and clicking it moves the view to it (and selects it, as clicking a dwarf in a list does); the beast hint's text matches.

## Progress (2026-12-14, branch t-pt12-ui)

Done.

- The Wild tab has a `Where` column (`src/ui/panels/animals.ts`, `wildWhere`): the first animal's distance in tiles from the hearth (the wagon with no hearth) and its compass point, north up the map, then the levels above (`↑`) or below (`↓`): `29 SW ↑3`, `here`.
- A click on a Wild row, or `Enter`, chooses the row and centres the view on the animal, on its level (`goTo`); the key line reads `[h] hunt toggle  [Enter] go to it`.
- `hint_predator` and `hint_predator_open` end "[n] then [2] says where it is; a click on its row shows it."
- Specs: `panels.md` § Animals, 08 § Player-facing behavior, the hints in `ui-keymap-and-screens.md`.
- Test `test/unit/ui/t1219-wild-animals-where.test.ts` (the row's words, the compass, `n` `2` `Enter` and a click put an out-of-view bear in view, the hints' words). `t332-panels-orders-animals.test.ts` expects the new header.
- Shots: `out/t-pt12-ui-shots/before-4a-wild-tab.png`, `before-4b-wild-enter.png`, `after-4a-wild-tab.png`, `after-4b-wild-enter.png`.
