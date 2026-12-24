/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code */
/**
 * T-1518, mock-up code, NOT FOR MASTER: a save loaded into the whole game on a raster canvas at
 * 1920 x 1080, a scene set down on it by direct writes, and the screen as the game draws it in either
 * display mode, with the options of `MOCK` (src/render/mock-looks.ts) switched per picture.
 */
import { readFileSync } from 'node:fs';
import { Game } from '@app/game';
import '@app/graphics-kit';
import { fontMasksByChar, RasterCanvas, rasterCanvasFactory } from '@app/raster-canvas';
import { cropPicture, encodePng, renderSettled, screenshotKey, type Picture } from '@app/screenshot';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import { MOCK, type MockArt } from '@render/mock-looks';

export { C, MOCK, TileFlag, TileKind, cropPicture };
export type { MockArt, Picture };
export const registry = contentRegistry();
const font = new Uint8Array(readFileSync('src/assets/unscii-8.ttf'));
const masks = fontMasksByChar(font, registry);
export type Mode = 'graphics' | 'glyphs';

export function reset(): void {
  MOCK.arts.clear();
  MOCK.inspired.clear();
  MOCK.opt = {};
  MOCK.data = {};
}

export class Stage {
  private constructor(readonly game: any, readonly raster: RasterCanvas, readonly mode: Mode) {}

  static async open(save: string, mode: Mode, zoom = 2): Promise<Stage> {
    const raster = new RasterCanvas(1, 1, masks);
    const game: any = new Game({ canvas: raster, seed: 'screenshot', registry, createCanvas: rasterCanvasFactory(masks), devicePixelRatio: 1, width: 1920, height: 1080, reducedMotion: true } as never);
    game.startDisplay(mode);
    game.changeSettings({ hints: false, graphicsZoom: zoom });
    game.enterLoaded(await game.host.load(new Uint8Array(readFileSync(save))));
    return new Stage(game, raster, mode);
  }

  get world(): any { return this.game.host.world; }
  get map(): any { return this.world.map ?? this.game.host.headless.map; }
  get e(): any { return this.world.entities; }
  get ui(): any { return this.game.fortress; }
  at(x: number, y: number, z: number): number { return this.map.index(x, y, z); }
  mat(id: string): number { return registry.table('materials').index(id); }
  type(id: string): number { return registry.table('items').index(id); }

  hour(h: number): void {
    const cal = this.world.calendar;
    cal.current = Math.floor(cal.tick / 1200) * 1200 + h * 50;
    this.world.scheduler.byId('06')?.force('clear', cal.current);
    this.world.scheduler.byId('06')?.refresh();
  }

  spawn(id: string, x: number, y: number, z: number, faction: string): number {
    return this.world.services.spawn.creature(registry.table('creatures').index(id), this.at(x, y, z), faction);
  }

  move(id: number, x: number, y: number, z: number): void { this.game.host.headless.movement.teleport(id, this.at(x, y, z)); }

  item(id: string, mat: string, x: number, y: number, z: number, n = 1, quality = 0): number {
    const made = this.world.services.spawn.item(this.type(id), this.mat(mat), this.at(x, y, z), n);
    if (quality > 0) this.e.get(made, C.Item).quality = quality;
    return made;
  }

  /** An artifact: the item with its own name, as the relic of a king's tomb has one today, and the mock's art. */
  art(itemId: number, a: MockArt): number {
    this.e.get(itemId, C.Item).name = a.name;
    MOCK.arts.set(itemId, a);
    return itemId;
  }

  dwarves(): number[] {
    const dwarf = registry.table('creatures').index('dwarf');
    return this.e.with(C.Creature, C.Position).filter((id: number) => this.e.get(id, C.Creature).faction === 'fortress' && this.e.get(id, C.Creature).species === dwarf);
  }

  floor(x: number, y: number, z: number, mat: string, grass = false): void {
    const i = this.at(x, y, z);
    this.map.setKind(i, TileKind.Floor, this.mat(mat));
    this.map.setFlag(i, TileFlag.Grass, grass);
    this.map.setFlag(i, TileFlag.Discovered, true);
  }

  clear(x0: number, y0: number, x1: number, y1: number, z: number, creatures = true, items = true): void {
    for (const id of this.e.with(C.Position)) {
      const p = this.e.get(id, C.Position);
      if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1 || p.z !== z) continue;
      if (this.e.has(id, C.Creature)) { if (creatures) this.move(id, 95, 95, 3); } else if (items && this.e.has(id, C.Item) && this.e.get(id, C.Item).carriedBy === 0) this.world.services.items?.destroy?.(id, 'mock');
    }
  }

  centre(x: number, y: number, z: number): void { this.game.centerOn(x, y, z, true); }

  key(...keys: string[]): void {
    for (const k of keys) {
      const p = screenshotKey(k);
      this.game.handleKey({ key: p.key, repeat: false, shift: p.shift, ctrl: p.ctrl, alt: false, meta: false });
      renderSettled(this.game);
    }
  }

  shot(): Picture { this.game.render(); renderSettled(this.game); return this.raster.picture(); }
}

export function png(p: Picture, deflate: (d: Uint8Array) => Uint8Array): Uint8Array { return encodePng(p, deflate); }
