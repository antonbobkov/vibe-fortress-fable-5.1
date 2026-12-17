# T-1321 — On the world map filter, clicking [-] on a range row raises the value

**Closed:** 2026-12-17, in b2fe1f044.

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 12) · **Size:** S · **Needs:** — · **Status:** open

## Why

Choosing the embark, I clicked the [-] of "Peril [-] 3 [+]" in the world map's filter panel to allow only safer sites. The value went up. In `ui/screens/world_map.ts` a range row's click handler is `toggle: () => adjust(1)` for the whole row; there is no hit area for [-] or [+]. The keyboard's adjust keys work. Also: "1 sites match".

## What to do

- Hit areas for [-] and [+] on range rows (−1 and +1); a click elsewhere on the row selects it.
- "1 site matches".

## Spec

- `docs/04-implementation/ui-screens/menus-and-world.md` (world map filter).

## Tests

- A UI unit test: a click on the [-] cell of a range row lowers it by one.

## Progress

- Built: a range row's `[-]` and `[+]` are their own click targets (a click on the row elsewhere selects it and does nothing else); "1 site matches".
- Spec: `menus-and-world.md` § World map, filter panel. Test: `test/unit/ui/t1321-world-filter-range.test.ts` (fails without the change).
- Gates: lint, typecheck, docs, strings, interface checks; local render, ui and golden suites (3231 passed); CI run 50070559503 green (unit 7365 passed, e2e 64 passed).
