# T-1081 — Settings shows each switch twice: the words "[on]" and a toggle lamp

**Closed:** 2026-12-10, in 66a8e70e.

**Source:** the graphics interface play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-interface-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

In graphics mode each on/off setting has a toggle lamp and, beside it, the glyph mode's "[on]" / "[off]" words in brackets; value settings show their value in plain brackets ("[ 100% ]") with no field or button look. The screen says everything twice and nothing in the graphical style, and the bracketed values look like keys that cannot be pressed.

- Screenshot: `out/golden/iso/gui-settings.png`, `out/gui/shots/1280x800/ph-menu-09-settings.png` (local, not committed; made again by the steps below).
- Reproduce: Run `npm run dev` and open the game with `?display=graphics` at a 1280 × 800 window, main menu `[o]` Settings (or `Esc` in a fortress, `[S-o]`).

## What to do

- In graphics mode let the toggle mark stand for the "[on]" / "[off]" cells (hide them under it, its state in its tooltip) and draw a value setting's brackets as a button or a stepper (`[<] 100% [>]`) with its arrows as key caps.
- Keep every value readable as words for the screen reader text and the glyph mode.

## Tests

Unit: in graphics mode no settings row shows both a toggle mark and the words "[on]"/"[off]"; a value row's arrows are clickable. `iso/gui-settings` re-recorded and named.

## Decisions

- An on-or-off setting is a toggle mark with a new `switch` look over its `[on]` / `[off]` cells: the words stay in the cells (the screen's text) but are hidden under the switch, drawn two cells wide at the mark's left (green, knob right, when on); its tooltip is the word. The old lever three cells to the right is gone.
- Any other value is a stepper: a `[←]` button, the word on a plate as wide as the widest value shown, a `[→]` button, so the arrows stand in two columns. A click on an arrow chooses the row and steps the setting back or on, as `←` / `→`; the row's own click still steps it on. The rows, the brass and the panel widen to the stepper when it runs past glyph mode's 18 value cells (`down a level`).
- Spec: `ui-screens/menus-and-world.md` § Settings, 24 › Menus and dialogs and › Marks (Toggle), `graphical-mode.md` § `UiMark`.
