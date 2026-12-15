# T-1219 — The beast hint says the Wild tab shows where it is; it does not

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 4) · **Size:** S · **Needs:** — · **Status:** open

## Why

When a bear came (day 18), the hint said "A beast that hunts dwarves is near. [m] then [3] raises the Hearth alert … [n] then [2] shows where it is." `n` then `2` opens the Animals panel's Wild tab: `bear x1 · Hunt no · Doing sleep`. It does not say where, and neither a click on the row nor `Enter` moves the view (`out/playtest-12-shots/g49-wild-tab.png`, `g50-bear-click.png`, `g50b-bear-enter.png`). The bear was at 30,95 on the surface, out of view; the player cannot find it.

`src/ui/panels/animals.ts` has no centre or Look action for a wild row.

## What to do

Give a wild row a way to the animal, as other lists have (24 § Centre and follow): `Enter` or a click opens its Look (or centres the view on it and goes to its level), and the row says where (`near the brook`, or its distance and direction from the hearth). Or reword the hint to what the panel does.

## Spec

24 § Animals panel (Wild tab) and `hint_predator` / `hint_predator_open` in `src/content/hints.json`.

## Tests

A UI test: a wild animal out of view; `n`, `2`, `Enter` puts it in view (or opens its Look).
