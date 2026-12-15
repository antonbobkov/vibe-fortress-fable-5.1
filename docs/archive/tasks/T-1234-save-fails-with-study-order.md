# T-1234 — A save fails while a study order waits in a workshop

**Closed:** 2026-12-15, in 3852997b.

**Source:** play-test 13 (`reports/audits/2026-12-15-playtest-13.md`, finding 1) · **Size:** S · **Needs:** — · **Status:** open

## Why

In a new fortress (studies on), `Shift+S` failed with the alert "The save failed: recipes: unknown index -23" on day 6. The mason's workshop had two study orders queued, Fittings and the craftsdwarf's workshop. On day 13, with every study done, the same save worked. On day 1 of summer the autosave worked. Then one more study was ordered (the mechanic's workshop at the mason's), and the save failed again with "unknown index -6" (`reports/audits/2026-12-15-playtest-13/01-save-failed-study-queued.webp`, `02-save-failed-again.webp`).

A study order holds the study row's number, negated, as its `recipe` (save-format.md § Versions: "a study order's negative `recipe` names a study row by number"; `src/systems/workshops/studies.ts`, `number()` and `ofNumber()`). The save maps `Workshop.orders[].recipe` through the `recipes` table (`src/core/id-fields.ts`, `{ component: 'Workshop', path: 'orders[].recipe', table: 'recipes' }`). `idsToStrings` calls `table.idOf(-23)`, and that throws (`src/core/registry.ts`, `idOf`). Studies are the first thing a new fortress orders, and the tutorial (T-1228) will order one too. So while any study waits, both a save and an autosave fail. The existing round-trip test in `test/unit/workshops/studies.test.ts` saves only after the study is done.

## What to do

- Save a study order's recipe as its study id, with a mark that it is a study (for example `"study:ws_craftdwarf"`, or a separate `study` field on the saved order). Read it back to the negative number on load.
- Make `referencedIds` (the content soft match) check it against the `studies` table, so a save naming a study that has since been removed is refused as other missing ids are.
- Check whether any other negative-number field goes through `idsToStrings`.

## Spec

`docs/04-implementation/save-format.md` § Versions (the sentence about a study order's negative `recipe`): say how the order is written to the save. 12 § Studies if the order's shape changes.

## Tests

- A unit test: a study ordered and queued, and one started and half done. `roundTrip` keeps both orders, their points and their workshop, and the study finishes after the load.
- One test where the load refuses a save whose study id is unknown.
