/**
 * The map painter of graphics mode (`01-architecture/graphical-mode.md` § Module map, § The
 * seams; 23 § Graphical mode).
 *
 * Each frame it takes the camera of the graphics `MapView` (`map-view-iso.ts`), or with none a
 * camera on the glyph camera's centre and level at the `Auto` zoom of the map rect, builds the
 * frame's draw list with the {@link IsoRenderer} and draws it into the map rect with the
 * {@link CanvasBackend}. The sprite atlas is built on the first frame, from
 * every art module under `render/sprites/art/` (each registers its sprites when it is imported, so
 * an art batch adds its file and nothing else). Presentation only: it reads the readers and
 * writes nothing.
 */

import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { CanvasFactory, Ctx2D } from '@platform/canvas';
import type { GlyphMask } from '../atlas';
import { FLUID_ANIM_MS } from '../constants';
import type { MapFrame, MapPainter } from '../map-view';
import type { Palette } from '../palette';
import { SpriteAtlas } from '../sprites/atlas';
import { CanvasBackend, type IsoCtx } from './backend-canvas';
import { autoZoom, IsoCamera } from './camera';
import type { SpriteBox } from './picking';
import { IsoRenderer } from './renderer';

/** Every art module, loaded for the sprites it registers. */
export const ART_MODULES: Readonly<Record<string, unknown>> = import.meta.glob('../sprites/art/*.ts', { eager: true });

export interface IsoMapPainterOptions {
  readonly ctx: Ctx2D;
  readonly palette: Palette;
  readonly registry: Registry;
  /** The glyph set's design masks, for the glyph fallback (the glyph atlas's `glyphMasks()`). */
  readonly masks: () => readonly GlyphMask[];
  readonly createCanvas: CanvasFactory;
  /** The glyph grid's cell, device px: the map rect in cells is the glyph view the camera centres on. */
  readonly cellPx: () => number;
  /** The graphics `MapView`'s camera, placed for the frame (`IsoMapView.camera()`); absent, the painter follows the glyph camera. */
  readonly camera?: () => IsoCamera | null;
}

export class IsoMapPainter implements MapPainter {
  readonly mode = 'graphics' as const;
  private atlas: SpriteAtlas | null = null;
  private renderer: IsoRenderer | null = null;
  private backend: CanvasBackend | null = null;
  private camera: IsoCamera | null = null;
  private readers: ReaderSet | null = null;
  /** The creatures' pictures of the last frame, canvas device px: what `creatureAt` picks from (the creatures layer reports them). */
  private readonly boxes: SpriteBox<EntityId>[] = [];

  constructor(private readonly options: IsoMapPainterOptions) {}

  paint(frame: MapFrame): void {
    const { readers, view, rect } = frame;
    const o = this.options;
    const atlas = this.spriteAtlas();
    this.renderer ??= new IsoRenderer({ registry: o.registry, palette: o.palette, atlas });
    this.backend ??= new CanvasBackend(atlas, o.createCanvas, o.palette);
    if (this.readers !== readers || this.camera === null) {
      this.readers = readers;
      this.camera = new IsoCamera(readers.map);
      this.renderer.reset();
    }
    let camera = o.camera?.() ?? null;
    if (camera === null) {
      // With no view the picture follows the glyph camera: its centre and its level.
      camera = this.camera;
      camera.resize(rect.w, rect.h);
      camera.zoom = autoZoom(rect.w);
      const cell = Math.max(1, o.cellPx());
      camera.z = view.z;
      camera.fromGlyph(view.camX, view.camY, Math.floor(rect.w / cell), Math.floor(rect.h / cell));
    }
    const list = this.renderer.build({ readers, view, camera, marks: frame.marks, animMs: frame.animMs });
    this.backend.draw(o.ctx as IsoCtx, list, rect.x, rect.y);
  }

  /** The sprite atlas, built on first use: the map's, and the graphical interface's icons (24 § Graphical interface › Marks). */
  spriteAtlas(): SpriteAtlas {
    const o = this.options;
    this.atlas ??= SpriteAtlas.build(o.registry, o.palette, o.createCanvas, { masks: o.masks() });
    return this.atlas;
  }

  /** The creatures' pictures of the last frame (none until the creatures layer reports them). */
  creatureBoxes(): readonly SpriteBox<EntityId>[] {
    return this.boxes;
  }

  onEvents(events: readonly GameEvent[]): void {
    this.renderer?.onEvents(events, Math.floor(Date.now() / FLUID_ANIM_MS));
  }
}
