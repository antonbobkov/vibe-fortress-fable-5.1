# T-1431 — Small wording fixes from UI sweep 2 (plurals, a category id in a sentence, bare keys)

**Closed:** 2026-12-22, in bfe023100.

**Source:** [UI sweep 2](../../../reports/audits/2026-12-22-ui-sweep-2.md), finding F · **Severity:** minor · **Size:** S · **Needs:** — · **Status:** open

## Why

Each of these is one string or one line, seen at 1920 × 1080 in both modes. They are grouped here because each is a few minutes' work.

1. **Labor manager › templates** (`labor-templates`): "Apply a template to 1 dwarves". `ui.labor_manager.templates_title` has no plural. The strings table has the form for it (`{n|dwarf|dwarves}`).
2. **Stocks › dump confirm** (`stocks-dump`, `c_dump_items`): "Mark plant for dumping? Dwarves will carry every one of them to a dump zone." `{what}` is the selected tree row's id ("plant", "meal", "stone"). It should be the row's count and words: "Mark 119 plants for dumping?". The melt confirm (`c_melt_items`) uses the same `{what}`.
3. **Stocks › pick for the depot** (`depot-move`): the footer reads `[Space] pick  [t] move 0  [Esc]`. The last key has no word. The four `ui.stocks.depot_pick*` strings all end in a bare `[Esc]`; every other footer says `[Esc] back` or `[Esc] cancel`.
4. **Add order and workshop recipes** (`add-order-tab2`, both fixtures): "○ Melt metal item · no metal any", and on the young fixture "· 2 metal any reserved". The recipe's input is "any metal item marked for melting", and the lack line words it as `metal any`. It should read "no metal item marked to melt ([S-m] in Stocks)".
5. **Status hint `hint_study`** (T-1228, 12-15; shown on a fresh fortress after Build › Workshops): "…Under To work out, Enter orders a study's trials once its workshop stands." "To work out" is a heading, but in running text it reads as a verb. Quote it, or reword: "Workshops your hall does not know yet are listed under "To work out" in Build › Workshops: Enter there orders trials at a workshop you have."
6. **Units › idle filter, empty** (`units-idle`): "Units · idle (0)" over a bare `Name  Act.` header and an empty box. Jobs, Log and (since T-1174) Animals each say when their list is empty. Add one dim line: "No idle dwarves." The foot also reads `sleep --h` when no dwarf is selected. With none selected it should say `sleep: pick a dwarf`, or not show.
7. **Embark › Presets** (`embark-presets`): the testing row reads "Testing fortress testing", with the preset's name and then `ui.embark.testing_preset_detail` where the others show a cost. Write "Testing fortress · no budget", or drop the detail.
8. **Designate** (`designate`): the menu says `[q] Cut ice`, and `ui-keymap-and-screens.md` (keymap table, line 158) says `harvest ice`. Pick one. "Cut ice" is the clearer of the two, so change the keymap row.

## What to do

Fix each string as above. Put the words in the spec where it quotes them: `panels.md` § Stocks for 2 and 3, `ui-keymap-and-screens.md` for 8, and `hints.json` for 5.

## Spec

- `docs/04-implementation/ui-screens/panels.md` § Stocks, § Units, § Workshop.
- `docs/03-content/ui-keymap-and-screens.md` (designations table).
- `src/content/hints.json` (`hint_study`), `src/content/confirmations.json` (`c_dump_items`, `c_melt_items`).

## Tests

- Strings tests: the templates title with n = 1 and 2; the dump confirm names a count and plural noun; no `ui.stocks.depot_pick*` string ends in a bare key.
- UI test: Units with the idle filter on and no idle dwarf shows the empty line.

## Decision

- Labor templates: "Apply a template to {n} dwarves" with the plural.
- Stocks' dump and melt confirmations name the units the marks cover and the row: "Mark 119 units of plant for dumping?".
- Stocks' depot pick lines end with `[Esc] back`.
- The ice key reads "cut ice" in the keymap, as the designation is named.
- The study hint says the list ends with the studies, headed To work out.
- The testing preset's detail reads `· no budget`.
- A melt input of any item of a class reads "metal item marked to melt", and with none marked says where to mark it ("no metal item marked to melt ([S-m] in Stocks)").
- Units: with the Idle filter and no idle dwarf the list says "No idle dwarves."; with no dwarf selected the sleep row reads `sleep: pick a dwarf`, with no keys.
- Spec: `ui-keymap-and-screens.md` (confirmations, keymap, hint), `ui-screens/panels.md`, `ui-screens/fortress-screen.md`, `ui-screens/embark.md`. Test: `test/unit/ui/t1431-small-wording.test.ts`.
