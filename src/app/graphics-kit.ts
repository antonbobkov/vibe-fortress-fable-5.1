/**
 * The graphics mode's code, loaded only when graphics mode starts (`graphics-slot.ts`;
 * `01-architecture/graphical-mode.md` § Loading). Importing it evaluates the graphical map painter,
 * which loads every art module under `render/sprites/art/` and so registers every sprite.
 */

import { IsoMapPainter } from '@render/iso/painter';
import { IsoMapView } from '@render/iso/map-view-iso';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { drawAhead, SpriteAtlas } from '@render/sprites/atlas';
import { installGraphics, type GraphicsKit } from './graphics-slot';

export const GRAPHICS_KIT: GraphicsKit = { IsoMapPainter, IsoMapView, GraphicalUiPainter, drawAhead, atlasSteps: SpriteAtlas.steps };
installGraphics(GRAPHICS_KIT);
