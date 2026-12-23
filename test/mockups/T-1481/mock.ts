/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/**
 * T-1481, mock-up code, NOT FOR MASTER: a save loaded headless, a scene set down on it by direct
 * writes, and pictures of it by the game's own two renderers at the game's own cell size at
 * 1920 x 1080 (16 px cells; zoom 2 on the graphical map), with the looks of `MOCK` laid over.
 */
import { loadGame } from '@app/game-save';
import { cropCells, cropPicture, encodePng, gameGlyphMasks, isoSpriteAtlas, rasterize, rasterPicture, type Picture } from '@app/screenshot';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import { STATUS_ROWS } from '@core/constants';
import { LOG_ROWS } from '@render/constants';
import { Compositor } from '@render/compositor';
import { IsoCamera } from '@render/iso/camera';
import { IsoRenderer } from '@render/iso/renderer';
import { RasterBackend } from '@render/iso/backend-raster';
import { MOCK, type MockLook } from '@render/mock-looks';
import { Palette } from '@render/palette';

export { C, MOCK, TileFlag, TileKind };
export type { MockLook };

export const registry = contentRegistry();
let atlas: ReturnType<typeof isoSpriteAtlas> | null = null;
let masks: ReturnType<typeof gameGlyphMasks> | null = null;

export function start(font: Uint8Array): void {
  masks = gameGlyphMasks(font, registry);
  atlas = isoSpriteAtlas(registry, masks);
}

export function reset(): void {
  MOCK.creatures.clear();
  MOCK.cell = null;
  MOCK.cellLit = null;
  MOCK.tile = null;
  MOCK.tiles.clear();
  MOCK.water.clear();
}

export function gameMasks(): NonNullable<typeof masks> { return masks!; }

export class Stage {
  private constructor(readonly game: any) {}

  static async open(blob: Uint8Array): Promise<Stage> {
    return new Stage((await loadGame(blob, { registry } as never)).game);
  }

  /** Added to every x and y given: a scene moved whole. */
  dx = 0;
  dy = 0;

  get world(): any { return this.game.world; }
  get map(): any { return this.game.map; }
  at(x: number, y: number, z: number): number { return this.map.index(x + this.dx, y + this.dy, z); }
  mat(id: string): number { return registry.table('materials').index(id); }
  species(id: string): number { return registry.table('creatures').index(id); }

  hour(h: number): void {
    const cal = this.world.calendar;
    cal.current = Math.floor(cal.tick / 1200) * 1200 + h * 50;
    this.world.scheduler.byId('06')?.force('clear', cal.current);
    this.world.scheduler.byId('06')?.refresh();
  }

  spawn(id: string, x: number, y: number, z: number, faction: string): number {
    return this.world.services.spawn.creature(this.species(id), this.at(x, y, z), faction);
  }

  move(id: number, x: number, y: number, z: number): void {
    this.game.movement.teleport(id, this.at(x, y, z));
  }

  item(id: string, mat: string, x: number, y: number, z: number, n = 1): number {
    return this.world.services.spawn.item(registry.table('items').index(id), this.mat(mat), this.at(x, y, z), n);
  }

  corpse(species: string, dwarfName: string | null, x: number, y: number, z: number): number {
    const id = this.item('corpse', 'bone', x, y, z);
    this.world.entities.add(id, C.Corpse, { species: this.species(species), diedTick: this.world.calendar.tick, wornItems: [], dwarfName });
    return id;
  }

  /** Everyone and everything that walks out of a box, to the map's far corner's undiscovered dark. */
  clearCreatures(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, keep: readonly number[] = []): void {
    const e = this.world.entities;
    for (const id of e.with(C.Creature, C.Position)) {
      const p0 = e.get(id, C.Position);
      const p = { x: p0.x - this.dx, y: p0.y - this.dy, z: p0.z };
      if (keep.includes(id) || p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1 || p.z < z0 || p.z > z1) continue;
      this.game.movement.teleport(id, this.map.index(95, 95, 3));
    }
  }

  dwarves(): number[] {
    const e = this.world.entities;
    return e.with(C.Creature, C.Position).filter((id: number) => e.get(id, C.Creature).faction === 'fortress' && e.get(id, C.Creature).species === this.species('dwarf'));
  }

  floor(x: number, y: number, z: number, mat: string, flags: { grass?: boolean; snow?: boolean } = {}): void {
    const i = this.at(x, y, z);
    const map = this.map;
    map.setKind(i, TileKind.Floor, this.mat(mat));
    map.setFlag(i, TileFlag.Grass, flags.grass === true);
    map.setFlag(i, TileFlag.Snow, flags.snow === true);
    map.setFlag(i, TileFlag.Discovered, true);
  }

  /** The glyph map of `cols x rows` tiles, its top left tile `(x, y)`, at 16 px a cell; `phase` is the blink's half (0 or 1). */
  glyph(x: number, y: number, z: number, cols: number, rows: number, phase = 0, colorblind = false): Picture {
    const c = new Compositor({ registry, palette: new Palette(registry, { colorblind }) });
    const full = c.compose(this.world.readers, { camX: x + this.dx, camY: y + this.dy, z, sidebarOpen: false, cursor: null, reducedMotion: false, animFrame: phase * 2 } as never, cols, rows + LOG_ROWS + STATUS_ROWS + 1);
    const m = c.layout.map;
    return rasterize(cropCells(full, { ...m, cols: Math.min(cols, m.cols), rows: Math.min(rows, m.rows) }), masks!, 2);
  }

  /** The graphical map round a tile, `w x h` px at `zoom`. */
  iso(x: number, y: number, z: number, w: number, h: number, zoom = 2, opts: { dx?: number; dy?: number; ms?: number; turn?: number } = {}): Picture {
    const renderer = new IsoRenderer({ registry, palette: new Palette(registry), atlas: atlas! });
    const camera = new IsoCamera(this.map);
    camera.resize(w + 400, h + 400);
    camera.zoom = zoom;
    if (opts.turn !== undefined) camera.turnBy(opts.turn as never);
    camera.centreOn(x + this.dx, y + this.dy, z);
    const list = renderer.build({ readers: this.world.readers, view: { reducedMotion: true }, camera, marks: [], animMs: opts.ms ?? 0 } as never);
    return cropPicture(rasterPicture(new RasterBackend(atlas!).draw(list)), 200 + (opts.dx ?? 0), 200 + (opts.dy ?? 0), w, h);
  }

}

export function png(p: Picture, deflate: (d: Uint8Array) => Uint8Array): Uint8Array {
  return encodePng(p, deflate);
}

export const hex = (s: string): number => parseInt(s.replace('#', ''), 16);
