# T-1328 — The world setup and world map leave most of a 1920 × 1080 screen empty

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
