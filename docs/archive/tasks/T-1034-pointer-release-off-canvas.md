# T-1034 — A press released off the canvas ends its drag

**Closed:** 2026-12-08, in fb489cea.

**Source:** [T-1018's work file](T-1018-minimap-drag.md) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

`platform/input.ts` listens for `mouseup` on the canvas alone. A press that starts on the canvas and is released outside it (the window's edge, another window) sends no release: the graphics map's left-drag pan (`pressPan`), the middle-drag pan, a scrollbar drag, the minimap's drag (T-1018) and the sunk look of a pressed button (T-983) all stay on until the pointer comes back and the next press or release. T-983 clears the lit and sunk look when the pointer leaves the canvas (`mouseleave`), but the screens' drags have no such hook.

## What to do

- Listen for `mouseup` on the window as well (the key target already is the window), so a release anywhere ends the press: the screens get their `pointerUp` with the last pointer position, and the app's held button is released.
- 24 § Input model (Mouse): one sentence, a drag ends where the button is released, on the canvas or off it.

## Tests

Unit (`platform.test.ts`): a `mouseup` on the window after a `mousedown` on the canvas reaches `onPointerUp`; in a graphics game, a minimap drag released off the canvas ends (a later move does not centre the view).

## Done

`InputSource` hears `mouseup` on the key target too, forwarding a release that ends a press on the canvas at the last canvas position, once. Gates: lint, typecheck, docs:check, strings:check, interface:check; `test/unit/ui`, `test/unit/render`, `test/golden` (only `iso/gui-units` and `iso/gui-units-portraits` moved; `test/golden/render` byte-identical); CI run 48234303088 green, e2e: 55 passed.
