/**
 * Where the graphics mode's code waits until it is wanted (`01-architecture/graphical-mode.md`
 * § Loading). Glyph mode imports nothing of the graphical map painter, its views or the sprite art:
 * {@link loadGraphics} imports `graphics-kit.ts` on the first switch to graphics mode, and that
 * module puts its classes here when it is evaluated. A module that imports `graphics-kit.ts`
 * statically (a test, the screenshot tool) has them from the start.
 */

import type { IsoMapPainter } from '@render/iso/painter';
import type { IsoMapView } from '@render/iso/map-view-iso';
import type { drawAhead, SpriteAtlas } from '@render/sprites/atlas';
import type { GraphicalUiPainter } from '@ui/graphical/painter';
import { loadPart } from './parts';

/** The graphics mode's map painter, map view and interface painter. */
export interface GraphicsKit {
  readonly IsoMapPainter: typeof IsoMapPainter;
  readonly IsoMapView: typeof IsoMapView;
  readonly GraphicalUiPainter: typeof GraphicalUiPainter;
  /** The art drawn a frame at a time, before the painter that wants it is made. */
  readonly drawAhead: typeof drawAhead;
  /** The sprite atlas made a step at a time (`SpriteAtlas.steps`). */
  readonly atlasSteps: typeof SpriteAtlas.steps;
}

let kit: GraphicsKit | null = null;

/** The graphics kit, or null until `graphics-kit.ts` has been evaluated. */
export function graphicsKit(): GraphicsKit | null {
  return kit;
}

/** `graphics-kit.ts` hands its classes over when it is evaluated. */
export function installGraphics(next: GraphicsKit): void {
  kit = next;
}

/** Load the graphics kit (and with it every art module) once; resolves with it. */
export async function loadGraphics(): Promise<GraphicsKit> {
  return kit ?? (await loadPart(() => import('./graphics-kit'))).GRAPHICS_KIT;
}
