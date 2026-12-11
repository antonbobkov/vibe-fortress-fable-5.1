# T-992 — The dwarf look colours live beside appearanceOf

**Closed:** 2026-12-09, in 6d9472c3.

**Source:** [T-959's work file](T-959-gui-portraits-units.md) · **Size:** S · **Needs:** none · **Status:** open

Presentation only.

## Why

The portraits (`src/ui/graphical/portraits.ts`) need a dwarf's skin, clothes and hair colours, which `dwarfLayers` and `DWARF_SKINS`, `DWARF_CLOTHES`, `DWARF_HAIR` and `dwarfHairColor` define in `src/render/sprites/art/creatures-humanoid.ts`. Importing that art module from the interface makes the app evaluate it at startup in glyph mode too, and the module measures every humanoid frame at import (about 130 ms, T-951), with the quadruped art beside it for the species portraits.

## What to do

- Move the dwarf look colours and `dwarfHairColor` into `src/render/sprites/appearance.ts` (the art module re-exports or imports them), so the portrait's colours need no art module.
- Load the species pictures for portraits from the atlas once one is built in graphics mode, or import the creature art only when graphics mode starts, so glyph mode pays nothing; measure the startup before and after.

## Tests

The T-951 and T-959 tests unchanged; a test that the portrait colours equal `dwarfLayers`' still passes.

## Progress (left open)

The first step is done: `DWARF_SKINS`, `DWARF_CLOTHES`, `DWARF_HAIR`, `DWARF_HAIR_STYLES`, `DWARF_BEARD_STYLES`, `dwarfHairColor` and a `dwarfColors(appearance)` live in `src/render/sprites/appearance.ts`; the humanoid art imports and re-exports them, and `portraits.ts` takes its colours and styles from there (`test/unit/ui/graphical/t992-appearance-colours.test.ts`).

The second step is larger than this file's size. The portraits are not the only importer of the art: `src/app/game.ts` imports `IsoMapPainter` statically, and `src/render/iso/painter.ts` loads every module under `render/sprites/art/` eagerly (`ART_MODULES`, `import.meta.glob(..., { eager: true })`), as do the iso layers that import art helpers (`layers/creatures.ts`, `items.ts`, `effects.ts`, `fluids.ts`, `plants.ts`, `terrain.ts`, `overlays.ts`, `weather.ts`) and `ui/screens/world_map.ts`. So every art module is evaluated at startup in both modes whatever the portraits import, and the portraits still import the creature art for the species pictures. What remains:

- Measure the startup in glyph mode in the release build (to the main menu, and the art modules' share of it).
- Load the graphical map painter, and with it the art, only when graphics mode starts (a dynamic import from `app/game.ts`, the mode switch waiting for it); the glyph path imports no art module and no art helper.
- The species portraits draw from the atlas (`IsoMapPainter.spriteAtlas()`) instead of importing the creature art.
- Measure the startup again in both modes. Size: M.
