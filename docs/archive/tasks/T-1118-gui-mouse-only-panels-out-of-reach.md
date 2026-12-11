# T-1118 — Mouse only: half the panels, and the camera's turn, are out of reach

**Closed:** 2026-12-10, in eae1c3f6.

**Source:** the fifth graphics play-test of 2026-12-10, access and controls ([report](../../../reports/audits/2026-12-10-graphics-playtest-5.md)) · **Size:** M · **Needs:** — · **Status:** open

## Why

A player who uses the mouse alone (a one-handed player, a trackpad on a sofa) played the first hour at 1280 × 800 in graphics mode. What a click reaches:

- Status row 2's hotkey strip at 80 columns ends after `[u] units`: `[j] jobs`, `[s] stocks` and `[k] look` are dropped, as `fortress-screen.md` § Status row 2 says (omit a trailing entry that does not fit). Status row 1's fields open Mood, Threats, Units and the calendar.
- Never in the strip and not on row 1: Animals (`a`), Civilizations (`c`), Population (`p`), the log (`L`), Stocks and Jobs at 80 columns, Look (a click on a tile opens Look, so that one is fine), the overlays (`F2`–`F5`), and Help's Keys list, whose rows look like keys and are not buttons.
- The camera turns with `Ctrl+←` and `Ctrl+→` only (24 § Keyboard parity). No click turns it, so a mouse player never sees behind a wall in graphics mode. The map's zoom needs `Ctrl+wheel` or `Ctrl+↑/↓`; the plain wheel moves levels (Settings › Graphics zoom does it from a menu, which is out of the way).

Graphics mode is about to be the default; it is the mode a mouse player will pick.

## What to do

- In graphics mode, give the map a small bar of buttons in a corner (turn left, turn right, zoom in, zoom out), or put the turn and zoom on the level gauge or the minimap's frame; write it in 24 § Graphical mode and 23 § Graphical mode.
- Make the panels the strip drops reachable: a `[≡] more` entry at the strip's end that opens a list of every fortress panel, or let the strip wrap the remaining entries onto the hover line while nothing is hovered. Decide in `fortress-screen.md` § Status row 2.
- Make Help's Keys rows buttons that do what the key does where the key opens a panel (as the strip's entries do).

## Tests

Unit: at 80 columns, a click on the strip's last entry reaches each of the panels the strip dropped. Unit (graphics): a click on the turn buttons turns the camera as `Ctrl+→` does. An e2e at 1280 × 800 opens Stocks and turns the camera with the mouse alone.

## Decisions (made in the work)

- **`[≡] more` at the strip's end, always shown**, rather than wrapping entries onto the hover line (a mouse player's pointer is always over a tile, so a wrap that shows only while nothing is hovered would hide itself). It is a button with no key: a click opens a new sidebar panel, **All panels** (`panels`, `ui-screens/panels.md` § All panels), one row per fortress panel with the key it has now and, in graphics mode, its icon; a click on a row presses that key. Reserving its ten cells costs `[u] units` at exactly 80 columns (the row is now `[d] … [l] labors  [≡] more`); Units stays one click away on status row 1's `☺` and in the list. A tutorial step that lights a panel the strip leaves out lights `[≡] more`.
- **Help › Keys:** the Fortress panels rows are buttons that press their key (row marks in graphics mode). Other headings' rows stay text: their keys act in a panel or on the map, not from Help.
- **Camera bar** (graphics mode): a third iron-framed box over the gauge and the minimap, as wide as both, a row of map between; turn left / turn right at its left, zoom out / zoom in at its right, three cells each, with new code-drawn glyph-style icons `icon:camera/<turn_left|turn_right|zoom_out|zoom_in>` (a ↶/↷ arrow, a lens with − or +). Clicks do what `Ctrl+←/→/↓/↑` do; the zoom keeps the view's centre. A map view without the rows above the boxes has no bar (the minimap's own fit is unchanged). The keyboard cursor, Look's follow and the raid banner's tags keep clear of it as of the boxes.
- Spec: `fortress-screen.md` § Status row 2, `panels.md` § All panels and § Help, 24 § The minimap and the level gauge and § Keyboard parity, 23 § Keyboard and mouse, `ui-keymap-and-screens.md` § Mouse.
