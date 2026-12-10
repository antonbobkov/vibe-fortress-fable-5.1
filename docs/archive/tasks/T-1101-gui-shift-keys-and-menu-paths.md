# T-1101 — Shift keys read "S-s" and menu paths "[b > Workshops]" where every other key is a cap

**Closed:** 2026-12-10, in 6285e0b1.

**Source:** the second graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest-2.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

Since T-1085 every `[k]` in a hint, a log line, a card or a tooltip is a key cap. Two kinds of key text are left:

- **Menu paths.** A hint that names a building by its place in Build writes `[b > Workshops]` (`hint_still`, `hint_cap`, the starving hint's butcher line: a dozen rows of `hints.json` and `strings.json`, paths into Workshops, Special, Furniture and Constructions). It is too long to be a key (`isKeyText`), so in graphics mode it is the hint's own colour with its raw brackets, beside caps for `[p]` and `[m]` in the same line. "Build a still [b > Workshops]" is among the first hints a new player sees.
- **Shift keys.** The game menu's entries are caps reading `S-s`, `S-l`, `S-o`, `S-x`: the keymap's notation for Shift. Panels explain it ("S- is Shift" under the Zones panel), the game menu does not, and on a cap the dash reads as part of the key. The menu's words also start in two columns: "Resume" two cells left of the rest, after the one-letter `r` cap (the glyph menu has the same step).

- Reproduce: graphics mode, any fortress; `Esc` for the game menu. For the path, load `test/fixtures/reference-fortress.deepholm` (Load › `i`), unpause a moment: the population-cap hint ends "build a runeforge [b > Workshops] for runecraft".

## What to do

- In graphics mode draw a menu path as a cap for its first key and the rest as words: `[b]` cap, then "› Workshops"; glyph mode keeps its text cell for cell.
- In graphics mode a Shift key's cap shows `⇧` and the key (`⇧S`), or the game menu gets the "S- is Shift" note the panels have; line the menu's words up in one column whatever its keys' widths (graphics only if glyph cells must stay).

## Tests

Unit: a hint with `[b > Workshops]` marks a keycap over the `b` alone in graphics mode and none in glyph mode; the game menu's entry words start in one column in graphics mode; glyph cells unchanged.

## Decisions

- **Menu paths.** In graphics mode a label draws `[b > Workshops]` as `[b] > Workshops` (and `[b > Furniture > Statue]` as `[b] > Furniture > Statue`): the key is a cap, the entries words in the line's colour, the same number of cells, so wrapping and layout are untouched. Every label does it (hints on the strip and the feed's cards, the Log panel, a keys label); glyph mode draws the text as written. `>` is kept rather than `›`, which the glyph set lacks.
- **Shift keys.** No `⇧` cap: the glyph set has no such glyph, and adding one is a content change for one menu. The game menu instead says, dim, on the blank row under its last entry, "S- is Shift" (`ui.panel.shift_note`, the panels' note), graphics mode only.
- **One column.** In graphics mode the menu widget pads each key cap to the widest key's cells, so the entries' words start in one column (the game menu's "Resume" in line with "Save"; the main menu, whose keys are one letter, is as before). Glyph mode's menus are unchanged.
- Spec: 24 § Graphical interface (the log strip's caps; the main menu and the game menu), `ui-screens/fortress-screen.md` § Game menu.
