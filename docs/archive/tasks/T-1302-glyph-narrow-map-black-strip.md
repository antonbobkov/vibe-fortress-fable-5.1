# T-1302 — Glyph mode at 1920 × 1080 leaves the right 384 px black with no panel open

**Closed:** 2026-12-17, in d070499b4.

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

## Mock-ups

[`reports/designs/2026-12-17-look-fixes-4.html`](../../../reports/designs/2026-12-17-look-fixes-4.html) § 1 (code on branch `t-look-4-mockups`, not for master): the default embark's 96-tile map at 1920 × 1080 in glyph mode, surface and five levels down, and Silverstair's 48 × 48 map.

- **A, centre the map:** the void split west and east; moves the narrow-map camera rules and the `fortress_wide` golden, and still leaves two black strips.
- **B, a rule:** a `│` in `panel_border` down the first column past the map; the black beyond still reads as an empty sidebar.
- **C, a hatch:** a dim `░` over every cell past the map; underground the undiscovered rock meets it with no line.
- **D, the rule and the hatch:** both, the rule also along the south edge with a `┘` at the corner.

## Decision

**D.** The cells beyond the map's east and south edges are the world's edge: a `│` (east) and `─` (south) rule in `panel_border`, meeting at `┘`, and a `░` hatch in the new palette colour `world_edge` (#1C2228) past them, on black; north of the map (under the stock bar) stays the black void. The camera's clamp is unchanged, so T-1130, T-1204, T-1209, T-1249, T-1193 and the `fortress_wide` golden are untouched. Spec: 23 § Viewport and camera; `algorithms/compositor.md`; `glyphs-and-colors.md` (`world_edge`).

## Progress

Done on branch `t-look-4`: the decision built, its spec text written, a test that fails without it; screenshots before and after in `out/t-look-4-shots/` (not in git).
