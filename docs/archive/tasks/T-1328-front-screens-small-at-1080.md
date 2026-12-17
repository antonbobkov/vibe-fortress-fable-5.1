# T-1328 — The world setup and world map leave most of a 1920 × 1080 screen empty

**Closed:** 2026-12-17, in b2fe1f044.

**Source:** play-test 23 (`reports/audits/2026-12-17-playtest-23.md`, finding 6) · **Size:** M · **Needs:** — · **Status:** open

## Why

In graphics mode at 1920 × 1080, the first screens after the menu look unfinished:

- **New world** (`reports/audits/2026-12-17-playtest-23/front-world-setup.webp`) is packed into the top-left 740 × 460 px. The other 80 % of the screen is empty. The seed field's hint and the button below both say "g Generate", so it shows twice. The stage and land figures from the spec's sketch (`menus-and-world.md` § World generation: "Stage: names … 100%", "Land 41% Mountains 6%") are not shown.
- **World map** (`front-world-map.webp`) draws a 1024 px map, then a ~300 px black gap, then the site panel. The gap reads as a missing panel.
- **Main menu and the tutorial offer** are small boxes centred in an empty screen. That is fine on its own, but it goes with the two above.

These are the first things a new player sees. Per the owner's rule, assume a large screen, so use it.

## What to do

Mock-ups first (`reports/designs/`), then build the pick:

- New world: centre the setup, or scale the preview to fill the screen's left two-thirds, with the stage and land figures on the right as sketched. Drop the second "g Generate".
- World map: let the map fill the width up to the panel (scale the region pictures), or centre map and panel together with no gap.

## Spec

- `docs/04-implementation/ui-screens/menus-and-world.md` § World generation, § World map (the layout at large screens).
- `docs/02-systems/24-ui-and-input.md` § Graphical interface, if the scaling rule lives there.

## Tests

- Screen goldens at 1920 × 1080 for the two screens.

## Mock-ups

Rendered from the real game at 1920 × 1080 (seed `deep-9646-1`, standard 64), mock code on branch `t-ui-1217-mockups`. Page: `reports/designs/2026-12-17-ui-1217.html`.

- **New world A, centred** (`generated-A`): the setup over the preview, the two centred. Pro: small change. Con: the preview is still two-thirds of the height; the figures float to its right.
- **New world B, preview left, setup right** (`generated-B`): the preview a square as tall as the screen, the setup, figures and buttons in a column on its right. Pro: uses the screen; the same shape as the world map after it. Con: the right column is mostly empty below the buttons.
- **World map A, map and panel centred** (`map-A`): no gap, black margins both sides. Con: the panel stays narrow, its text wraps as before.
- **World map B, the panel takes the rest** (`map-B`): the map as wide as the world, the panel every column right of it. Pro: no gap, less wrapping. Con: a wide panel on very wide screens.

## Decision

B for both: the world on the left, the words on the right, on both screens. The large layout applies from `FRONT_WIDE_COLS` × `FRONT_WIDE_ROWS` (100 × 40) cells; below that both screens keep their 80-column layout (the glyph goldens stay byte-identical). The seed hint is `[Enter] done` alone; Generate's button keeps `[g]`.

## Progress

- Built: `world_gen.ts` split into setup, preview and figures drawn at either layout (`drawWide` on a large screen); `world_map.ts` widens the panel on a large screen; `ui.worldgen.seed_hint` drops `[g] Generate`.
- Spec: `menus-and-world.md` § World generation, § World map; 24 § Screens outside the fortress (seed keys), constants table (`FRONT_WIDE_COLS`, `FRONT_WIDE_ROWS`, `FRONT_SIDE_COLS`).
- Tests: `test/unit/ui/t1328-front-wide.test.ts`; picture goldens `iso/gui-front-wide-gen`, `iso/gui-front-wide-map` (1920 × 1080, new; looked at). `u01-keys` expects the shorter hint.
- Shots: `out/t-ui-1217-shots/after/front-*` (graphics, then `front-glyphs*`).
- Gates: lint, typecheck, docs, strings, interface checks; local render, ui and golden suites (3231 passed); CI run 50070559503 green (unit 7365 passed, e2e 64 passed).
