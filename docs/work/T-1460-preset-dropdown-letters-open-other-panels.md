# T-1460 — In a stockpile's Preset list, `d`, `s` and `f` open Designate, Stocks and Overlays, though the list says "letters jump"

**Source:** play-test 30 (`reports/audits/2026-12-22-playtest-30.md`, finding 7) · **Severity:** minor (a key that does not do what its help line says; the player is thrown out of the zone they were setting) · **Size:** S · **Status:** open

## Why

Stonetor (`deep-102-1` (24,31)), Spring 15, Year 1, glyph mode. Zones › a new stockpile › `[p] Preset`. The open list ends in the help line "↑↓ select  letters jump  Esc back" (`ui.stockpile.preset_help`; 24's zones help says "accelerator letters jump").

What each first letter did, from a fresh list each time:

| Key | Wanted | Got |
|---|---|---|
| `e` | Everything | ► Everything (right) |
| `r` | Refuse | ► Refuse (right) |
| `w` | Wood | ► Wood (right) |
| `o` | Ore and bars | ► Ore and bars (right) |
| `d` | Drink | the Designate panel opens; the zone panel is gone |
| `s` | Seeds / Stone | the Stocks panel opens |
| `f` | Food / Furniture / Farm goods | the Overlays panel opens |

Drink is the second preset of the list and one of the two every fort needs. After `f`, an `Enter` meant for the list lands in the Overlays panel and toggles its highlighted row (it turned my designations overlay off).

The cause: `StockpileEditor.key` handles letters while the dropdown is open, but D-253's routing (`Keymap.claims`) gives a panel only the letters bound in its own key context. The dropdown's jump letters are not keymap rows, so a letter that is also a global panel key goes to that panel first.

## What to do

- While a dropdown (or any list with type-to-jump) is open in a panel, let the panel claim every letter. A `KeyContext` for "dropdown open" (or a flag the screen checks before the panel keys) would do it. Esc still closes the list first.
- Check `c` (Cloth and leather, Crafts and gems, Corpses), which is a global panel key too, and the other dropdowns that say letters jump (the crop picker, the order's material list, the labor manager's lists).

## Spec

- `docs/02-systems/24-ui-and-input.md` (§ Keys in panels: D-253's order, and an open dropdown's letters).
- `docs/04-implementation/ui-screens/panels.md` (§ Zones: the Preset dropdown).

## Tests

- A UI test: with a stockpile's Preset list open, `d` highlights Drink and the zones panel stays open; `s` highlights Seeds, then Stone.
