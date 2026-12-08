# T-992 — The dwarf look colours live beside appearanceOf

**Source:** [T-959's work file](../archive/tasks/T-959-gui-portraits-units.md) · **Size:** S · **Needs:** none · **Status:** open

Presentation only.

## Why

The portraits (`src/ui/graphical/portraits.ts`) need a dwarf's skin, clothes and hair colours, which `dwarfLayers` and `DWARF_SKINS`, `DWARF_CLOTHES`, `DWARF_HAIR` and `dwarfHairColor` define in `src/render/sprites/art/creatures-humanoid.ts`. Importing that art module from the interface makes the app evaluate it at startup in glyph mode too, and the module measures every humanoid frame at import (about 130 ms, T-951), with the quadruped art beside it for the species portraits.

## What to do

- Move the dwarf look colours and `dwarfHairColor` into `src/render/sprites/appearance.ts` (the art module re-exports or imports them), so the portrait's colours need no art module.
- Load the species pictures for portraits from the atlas once one is built in graphics mode, or import the creature art only when graphics mode starts, so glyph mode pays nothing; measure the startup before and after.

## Tests

The T-951 and T-959 tests unchanged; a test that the portrait colours equal `dwarfLayers`' still passes.
