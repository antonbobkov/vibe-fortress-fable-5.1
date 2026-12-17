# T-1299 — [+] new squad leaves the old squad selected, so [a] adds to the wrong one

**Closed:** 2026-12-16, in 740230814.

**Source:** play-test 20 (`reports/audits/2026-12-16-playtest-20.md`, finding 6) · **Size:** S · **Needs:** — · **Status:** open

## Why

In the Military panel, with The Hearthguard selected, I pressed [+] to make a second squad for my crossbowman. The new squad, The Cold Bolts, appeared in the list, but the Hearthguard stayed selected. My next [a] opened "Add: 0 marked, 4 free" for the **Hearthguard** (`reports/audits/2026-12-16-playtest-20/new-squad-selection.webp`). A player who goes on with [a], Space and Enter puts the marksdwarf in the melee squad.

`panels.md` § Military and `docs/03-content/ui-keymap-and-screens.md` do not say which squad is selected after [+].

## What to do

- [+] selects the new squad, so that the section below the list ("─── The Cold Bolts ───") and the next [a], [w] and [s] are for it.
- Write that into the spec.

## Spec

- `docs/04-implementation/ui-screens/panels.md` § Military: "[+] makes a squad and selects it."

## Tests

- A UI unit test: with squad 1 selected, [+] then [a] opens the add list for squad 2.
