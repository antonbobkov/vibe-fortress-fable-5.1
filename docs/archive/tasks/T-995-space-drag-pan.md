# T-995 — `Space` + left drag pans the map

**Closed:** 2026-12-09, in f490d7c4.

**Source:** [T-936's work file](T-936-iso-in-game.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

24 § Input model (Mouse: "Middle drag (or `Space` + left drag): pan") and 23 § Graphical mode › Keyboard and mouse ("A middle drag or `Space` + left drag pans in both modes") promise a pan for players without a middle button, and Look's follow lists it among the moves that end follow. The fortress screen pans only on a middle drag: a left drag with `Space` held is a selection (glyph mode) or the graphics pan of D-255, and a press of `Space` pauses. Found while T-936 wired the graphics drags.

## What to do

- `platform/input.ts` reports key releases (or the held `Space`), and the fortress screen treats a left press while `Space` is held as a middle press: it pans (cells in glyph mode, `MapView.panPx` in graphics) and does not open, select or apply a tool.
- `Space` pressed and released without a drag still pauses; one held through a drag does not.

## Tests

`test/unit/ui/`: `Space` held and a left drag pans in both modes and pauses nothing; `Space` tapped still pauses.

## Gates

lint, typecheck, docs:check; the unit test; every golden byte-identical. Presentation only, no sweep.

## Done

`platform/input.ts` reports key releases (`onKeyUp`, `KeyPress.releases`), marks a pointer action while `Space` is down (`PointerAction.space`) and releases `Space` when the window loses focus. The fortress treats a left press on the map with `Space` held as a middle press (pans in both modes, opens nothing). Where releases are reported, `Space` pauses on its release unless a left press on the map came while it was held, and its key repeats do nothing; a press with no release (tests, the screenshot driver) pauses at once. Unit `t995-space-drag-pan`.
