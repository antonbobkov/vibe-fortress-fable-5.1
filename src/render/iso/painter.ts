/**
 * The map painter of graphics mode (`01-architecture/graphical-mode.md` § Module map, § The
 * seams; 23 § Graphical mode).
 *
 * Each frame it takes the camera of the graphics `MapView` (`map-view-iso.ts`), or with none a
 * camera on the glyph camera's centre and level at the `Auto` zoom of the map rect, builds the
 * frame's draw list with the {@link IsoRenderer} and draws it into the map rect with the
 * {@link CanvasBackend}. The sprite atlas draws from
 * every art module under `render/sprites/art/` (each registers its sprites when it is imported, so
 * an art batch adds its file and nothing else). Presentation only: it reads the readers and
 * writes nothing.
 */

import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { CanvasFactory, Ctx2D } from '@platform/canvas';
import type { GlyphMask } from '../atlas';
import { FLUID_ANIM_MS } from '../constants';
import type { MapFrame, MapPainter } from '../map-view';
import type { Palette } from '../palette';
import { type ArtSheet, SpriteAtlas } from '../sprites/atlas';
import { CanvasBackend, type IsoCtx } from './backend-canvas';
import { autoZoom, IsoCamera } from './camera';
import { creatureBoxes } from './layers/creatures';
import type { SpriteBox } from './picking';
import { IsoRenderer } from './renderer';

/** Every art module, loaded for the sprites it registers. */
export const ART_MODULES: Readonly<Record<string, unknown>> = import.meta.glob('../sprites/art/*.ts', { eager: true });

/** The presentation's clock, ms: what a held view's frame weighs its work by (`IsoRenderer`'s and the canvas backend's `clock`). */
export const presentationClock = (): number => performance.now();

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
  /** Another painter's sprite atlas, to draw from; absent, this one makes its own. */
  readonly atlas?: () => SpriteAtlas;
  /** The sheet its own atlas draws the art on, with what it has already; a new one when absent. */
  readonly art?: ArtSheet;
}

export class IsoMapPainter implements MapPainter {
  readonly mode = 'graphics' as const;
  private atlas: SpriteAtlas | null = null;
  private renderer: IsoRenderer | null = null;
  private backend: CanvasBackend | null = null;
  private camera: IsoCamera | null = null;
  private readers: ReaderSet | null = null;
  /** Where the last frame's world px landed on the canvas: its origin, device px, and its zoom. */
  private placed: { readonly x: number; readonly y: number; readonly zoom: number } | null = null;
  /** The creatures' pictures of the last frame in canvas device px, made when first asked. */
  private boxes: readonly SpriteBox<EntityId>[] | null = null;

  constructor(private readonly options: IsoMapPainterOptions) {}

  paint(frame: MapFrame): void {
    const { readers, view, rect } = frame;
    const o = this.options;
    const atlas = this.spriteAtlas();
    this.renderer ??= new IsoRenderer({ registry: o.registry, palette: o.palette, atlas, paced: true, ahead: true, clock: presentationClock });
    this.backend ??= new CanvasBackend(atlas, o.createCanvas, o.palette, { clock: presentationClock });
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
    const list = this.renderer.build({ readers, view, camera, marks: frame.marks, animMs: frame.animMs, behind: this.backend.behind });
    this.backend.draw(o.ctx as IsoCtx, list, rect.x, rect.y);
    this.placed = { x: rect.x + list.originX, y: rect.y + list.originY, zoom: list.zoom };
    this.boxes = null;
  }

  /**
   * Whether the last frame drew the camera's view whole: no view held while a turn's or a level's
   * layers are built, every layer at its version and drawn into the backend's keeping. True before
   * the first frame. A tool that draws one picture renders until it is (`screenOfSave`).
   */
  settled(): boolean {
    return this.renderer === null || (this.renderer.settled && this.backend?.behind !== true);
  }

  /** The level of the view the last frame drew (the camera's unless its view is held while its layers are built); null before one. */
  drawnZ(): number | null {
    return this.renderer?.drawnView?.z ?? null;
  }

  /** The sprite atlas, made on first use: the map's, and the graphical interface's icons (24 § Graphical interface › Marks). */
  spriteAtlas(): SpriteAtlas {
    const o = this.options;
    this.atlas ??= o.atlas?.() ?? SpriteAtlas.build(o.registry, o.palette, o.createCanvas, { masks: o.masks(), ...(o.art === undefined ? {} : { art: o.art }) });
    return this.atlas;
  }

  /**
   * The creatures' pictures of the last frame, canvas device px: the creatures layer's boxes (world
   * px) placed as the backend drew them, each pixel of a box `zoom` device px square, picked by the
   * opaque pixels of its frames. None before the first frame.
   */
  creatureBoxes(): readonly SpriteBox<EntityId>[] {
    if (this.boxes !== null) return this.boxes;
    const at = this.placed;
    if (at === null || this.renderer === null) return [];
    const z = at.zoom;
    this.boxes = creatureBoxes(this.renderer.scene).map((b) => {
      const pick = b.opaqueAt;
      return {
        x: at.x + b.x * z,
        y: at.y + b.y * z,
        w: b.w * z,
        h: b.h * z,
        key: b.key,
        target: b.target,
        ...(pick === undefined ? {} : { opaqueAt: (dx: number, dy: number) => pick(Math.floor(dx / z), Math.floor(dy / z)) }),
      };
    });
    return this.boxes;
  }

  onEvents(events: readonly GameEvent[]): void {
    this.renderer?.onEvents(events, Math.floor(Date.now() / FLUID_ANIM_MS));
  }

  markPaused(tiles: readonly TileIndex[], pending: readonly GameEvent[]): void {
    this.renderer?.markPaused(tiles, pending);
  }
}
