# T-1145 — Playground in graphics mode: nothing says Shift+drag selects, and Look's panel covers the drag

**Closed:** 2026-12-12, in 2ed8631e.

**Source:** [play-test 7](../../../reports/audits/2026-12-12-playtest-7.md) § 3 · **Size:** S · **Needs:** — · **Status:** open

## Why

The Playground's status row offers "[Delete] erases". Delete acts on the selected box. In graphics mode (the default), though, a left drag with no tool pans the view, and only `Shift`+drag selects (`pointerDown` in `src/ui/screens/fortress.ts`). A player who tries to drag a box over a workshop to erase it moves the map instead, and nothing says what to do.

When they find `Shift`+drag, the press is also a click, so Look opens its tile panel at the press. The panel covers the right part of the map, and a drag to the right ends under it (`pg-rock-09-select.png`, `pg-rock-09b-dragging.png`, `pg-rock-12-dragging.png` in `out/t-playtest-7-shots/`). Dragging to the left works: `Delete` then erased a workshop and the rock it stood in (`pg-rock-13-after-delete.png`).

## What to do

- **Say it.** In a playground in graphics mode, the status row's erase entry says how to select: "[Shift+drag] select · [Delete] erases", fitted as the strip is (see the T-NEW on the status row's fit).
- **Don't open Look on a Shift press.** A `Shift` press that becomes a drag should not open Look: open it on the release when the pointer has not moved past the drag threshold, as a plain click does. Alternatively, close Look when the drag starts.
- **Optional:** in a playground, offer an erase tool (`x` or a strip entry) whose plain drag selects and erases on release. This gives mouse-only play a way in without a modifier.
- Record the choice in 24 § Playground and § Input model.

## Tests

- Unit (graphics, playground): `Shift`+press and drag over a built workshop opens no panel. After release, the selection covers the box and `Delete` removes the building.
- The status row names the Shift+drag in graphics mode, not in glyph mode.
