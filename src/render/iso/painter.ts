/**
 * The map painter of graphics mode (`01-architecture/graphical-mode.md` § Module map, § The
 * seams; 23 § Graphical mode).
 *
 * Each frame it places an {@link IsoCamera} on the glyph camera's centre and level, at the `Auto`
 * zoom of the map rect, builds the frame's draw list with the {@link IsoRenderer} and draws it into
 * the map rect with the {@link CanvasBackend}. The sprite atlas is built on the first frame, from
 * every art module under `render/sprites/art/` (each registers its sprites when it is imported, so
 * an art batch adds its file and nothing else). Presentation only: it reads the readers and
 * writes nothing.
 */

import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { CanvasFactory, Ctx2D } from '@platform/canvas';
import type { GlyphMask } from '../atlas';
import { FLUID_ANIM_MS } from '../constants';
import type { MapFrame, MapPainter } from '../map-view';
import type { Palette } from '../palette';
import { SpriteAtlas } from '../sprites/atlas';
import { CanvasBackend, type IsoCtx } from './backend-canvas';
import { autoZoom, IsoCamera } from './camera';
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
}

export class IsoMapPainter implements MapPainter {
  readonly mode = 'graphics' as const;
  private atlas: SpriteAtlas | null = null;
  private renderer: IsoRenderer | null = null;
  private backend: CanvasBackend | null = null;
  private camera: IsoCamera | null = null;
  private readers: ReaderSet | null = null;

  constructor(private readonly options: IsoMapPainterOptions) {}

  paint(frame: MapFrame): void {
    const { readers, view, rect } = frame;
    const o = this.options;
    if (this.atlas === null) this.atlas = SpriteAtlas.build(o.registry, o.palette, o.createCanvas, { masks: o.masks() });
    this.renderer ??= new IsoRenderer({ registry: o.registry, palette: o.palette, atlas: this.atlas });
    this.backend ??= new CanvasBackend(this.atlas, o.createCanvas, o.palette);
    if (this.readers !== readers || this.camera === null) {
      this.readers = readers;
      this.camera = new IsoCamera(readers.map);
      this.renderer.reset();
    }
    const camera = this.camera;
    camera.resize(rect.w, rect.h);
    camera.zoom = autoZoom(rect.w);
    // With no camera controls yet the view follows the glyph camera: its centre and its level.
    const cell = Math.max(1, o.cellPx());
    camera.z = view.z;
    camera.fromGlyph(view.camX, view.camY, Math.floor(rect.w / cell), Math.floor(rect.h / cell));
    const list = this.renderer.build({ readers, view, camera, marks: frame.marks, animMs: frame.animMs });
    this.backend.draw(o.ctx as IsoCtx, list, rect.x, rect.y);
  }

  onEvents(events: readonly GameEvent[]): void {
    this.renderer?.onEvents(events, Math.floor(Date.now() / FLUID_ANIM_MS));
  }
}
