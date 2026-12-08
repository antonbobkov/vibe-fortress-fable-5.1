# T-1017 — Graphics: a click on a creature's picture picks nothing

**Source:** [T-962's work file](../archive/tasks/T-962-gui-alert-moment.md) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

`01-architecture/graphical-mode.md` § Map layers: the iso `MapView`'s `creatureAt` answers from the creatures' pictures of the last frame (`creatureAtWorld`, after its camera turns a screen px into world px). In the code, `IsoMapView.creatureAt` picks from the host's `creatureBoxes()`, which `app/game.ts` takes from `IsoMapPainter.creatureBoxes()`, and that array is never filled: nothing in the painter or the renderer copies the creatures layer's boxes (`layers/creatures.ts`'s `creatureBoxes(scene)`, world px) into it in canvas px. So in graphics mode the click ladder's "creature before the tile" can never find a creature: a click on a creature's picture is taken as a click on the tile under the pointer, which for the part of a picture that stands over the tile behind it is the wrong tile. Found while T-962 placed the raiders' tags.

## What to do

After each frame, fill the painter's boxes from the creatures layer's boxes of the renderer's scene, mapped to canvas px through the frame's camera (origin and zoom), or make `creatureAt` turn the px into world px and call `creatureAtWorld` as the architecture says. Keep picking by the opaque pixels.

## Tests

A unit test: in graphics mode, a click on a dwarf's picture (on a pixel of its head, above its tile) opens its view.
