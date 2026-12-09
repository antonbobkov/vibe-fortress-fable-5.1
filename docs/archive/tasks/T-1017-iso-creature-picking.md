# T-1017 — Graphics: a click on a creature's picture picks nothing

**Closed:** 2026-12-08, in c11fa300.

**Source:** [T-962's work file](T-962-gui-alert-moment.md) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

`01-architecture/graphical-mode.md` § Map layers: the iso `MapView`'s `creatureAt` answers from the creatures' pictures of the last frame (`creatureAtWorld`, after its camera turns a screen px into world px). In the code, `IsoMapView.creatureAt` picks from the host's `creatureBoxes()`, which `app/game.ts` takes from `IsoMapPainter.creatureBoxes()`, and that array is never filled: nothing in the painter or the renderer copies the creatures layer's boxes (`layers/creatures.ts`'s `creatureBoxes(scene)`, world px) into it in canvas px. So in graphics mode the click ladder's "creature before the tile" can never find a creature: a click on a creature's picture is taken as a click on the tile under the pointer, which for the part of a picture that stands over the tile behind it is the wrong tile. Found while T-962 placed the raiders' tags.

## What to do

After each frame, fill the painter's boxes from the creatures layer's boxes of the renderer's scene, mapped to canvas px through the frame's camera (origin and zoom), or make `creatureAt` turn the px into world px and call `creatureAtWorld` as the architecture says. Keep picking by the opaque pixels.

## Tests

A unit test: in graphics mode, a click on a dwarf's picture (on a pixel of its head, above its tile) opens its view.

## Decisions (as done)

- **The painter places the boxes.** `IsoMapPainter.creatureBoxes()` maps the creatures layer's boxes of the last frame (`creatureBoxes(scene)`, world px) to canvas px as the backend drew them: the map rect's corner plus the list's origin plus world px × zoom, a box `zoom` times as large, its opaque test asked at `floor(d / zoom)`. Made once a frame, when first asked. `IsoMapView` and `app/game.ts` are untouched (the `IsoViewSource.creatureBoxes()` seam already asked the painter). `01-architecture/graphical-mode.md` says so.
- **Tests.** `test/unit/ui/t1017-iso-creature-pick.test.ts`: in a graphics game, a pixel of a dwarf's head that the tile picking answers with another tile picks the dwarf, and a click there opens it (`lookAt`, the creature on its tile). It fails without the fix.
- **Gates.** The gates of the closing commit (lint, typecheck, content:check, strings:check, interface:check, docs:check; `test/unit/render`, `test/unit/ui/graphical`, T-936, T-1017; `test/golden/render` byte-identical, `test/golden/iso` with only `iso/effects-volley` moved; CI run 48206827622 green, e2e: 51 passed).
