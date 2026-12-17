# T-1302 — Glyph mode at 1920 × 1080 leaves the right 384 px black with no panel open

**Source:** play-test 20 (`reports/audits/2026-12-16-playtest-20.md`, noted; `aftermath-glyph.webp`) · **Size:** S · **Needs:** mock-ups · **Status:** open

## Why it happens

Not a fault of the layout: every local map is `LOCAL_MAP_W` = 96 tiles wide, and at 1920 × 1080 the glyph map view with the sidebar shut is 120 cells. The camera is clamped so the view never shows outside the map (23 § Viewport and camera), which for a map narrower than the view keeps it against the view's west edge; the 24 columns east of it (384 px) are the void beyond the world, drawn black. The same strip shows on any window wider than 96 cells.

## What to do

A look change: show mock-ups first. Options seen so far:

- **Centre the map.** A map narrower than the view stands in its middle (`camX` negative, the void split west and east). Tried on the T-1294..T-1299 branch and taken back: it moves the camera rules other tasks fixed on narrow maps (T-1130's "as near the middle as the map's edge lets it", T-1204, T-1209's north row, T-1249's look-down pick, T-1193's stock bar hover) and the `fortress_wide` layout golden, so each needs its own look.
- **Mark the world's edge.** Keep the camera; draw the cells beyond the map as a dim edge (a border column in `ui_border`, a faint hatch) so the strip reads as the end of the world, not a gap.
- **Use the strip.** Open the units list or the log there when the map does not fill the view.

## Spec

- `docs/02-systems/23-rendering.md` § Viewport and camera.
