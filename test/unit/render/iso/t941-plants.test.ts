/**
 * T-941: the plants layer of the graphical map (23 § Graphical mode › Plants). The layer is called
 * with a stand-in context whose scene and readers say what stands on the tile, and the sprites it
 * draws are read back by animation; the tree's occlusion is checked through the real renderer.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadContent } from '@content/loader';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { Designation, Map3D, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { ISO_CHOP_RING_COLOR } from '@render/constants';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import { CUT_BLOCK, CUT_SEEN, CUT_UNDISCOVERED } from '@render/iso/cut';
import type { DrawOp } from '@render/iso/draw-list';
import { LayerCache } from '@render/iso/layer-cache';
import { layerEvents } from '@render/iso/layer-events';
import { cropSparkles, drawPlants, STUMP_TICKS, stumpsOf, treeShape } from '@render/iso/layers/plants';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer, type LayerContext, type LayerPass, type LayerTile, type SpriteOptions } from '@render/iso/renderer';
import { Palette } from '@render/palette';
import type { SceneLayers } from '@render/scene/scene';
import type { SceneCrop } from '@render/scene/types';
import { cropAnim, shrubAnim, treeAnim } from '@render/sprites/art/plants';
import { SpriteAtlas } from '@render/sprites/atlas';
import { SurfaceVariety } from '@render/surface';

void ART_MODULES;

/** A tile hash with the plant shade at its plain look (bits 7 and 8 clear), and one of each other shade. */
const PLAIN = 0;
const DARKER = 2 << 7;
const SHAPE_B = 1 << 16;

let registry: Registry;
let palette: Palette;
let atlas: SpriteAtlas;
let surface: SurfaceVariety;

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
  surface = new SurfaceVariety(registry, palette);
});

/** What stands on the stand-in tile. */
interface Stand {
  kind?: TileKind;
  plant?: string | null;
  variant?: number;
  season?: number;
  outdoor?: boolean;
  /** 07's `shrubReady`; undefined: no 07 reader. */
  shrubReady?: boolean;
  crop?: SceneCrop | null;
  animFrame?: number;
  reducedMotion?: boolean;
  steps?: number;
  /** The tile's cut mask (default 1, seen). */
  mask?: number;
  /** Marked to chop; and whether the designations overlay is on (default on). */
  chop?: boolean;
  overlayOff?: boolean;
  viewZ?: number;
}

interface Drawn {
  readonly sprites: { key: string; anim: string | undefined; tint: number | undefined }[];
  readonly ops: { op: DrawOp }[];
}

/** The layer called once on a stand-in tile in `pass`. */
function draw(stand: Stand, pass: LayerPass): Drawn {
  const out: Drawn = { sprites: [], ops: [] };
  const map = {
    kindAt: () => stand.kind ?? TileKind.Floor,
    isOutdoor: () => stand.outdoor ?? true,
    designationAt: () => (stand.chop === true ? Designation.Chop : Designation.None),
  };
  const readers = {
    map,
    calendar: { season: stand.season ?? 1 },
    has: (id: string) => id === '07' && stand.shrubReady !== undefined,
    of: () => ({ shrubReady: () => stand.shrubReady === true }),
  };
  const scene = {
    terrainAt: () => ({ kind: stand.kind ?? TileKind.Floor, material: 1, finish: 'rough', flags: 0, plant: stand.plant ?? null, ramp: null, variant: stand.variant ?? PLAIN }),
    variant: () => stand.variant ?? PLAIN,
    crop: () => stand.crop ?? null,
    animFrame: stand.animFrame ?? 0,
    overlayOn: () => stand.overlayOff !== true,
  };
  const ctx = {
    readers,
    scene,
    atlas,
    palette,
    surface,
    registry,
    viewZ: stand.viewZ ?? 2,
    reducedMotion: stand.reducedMotion ?? false,
    sprite: (_tile: LayerTile, key: string, _x: number, _y: number, o: SpriteOptions = {}) => {
      out.sprites.push({ key, anim: o.anim, tint: o.tint });
    },
    push: (op: DrawOp) => out.ops.push({ op }),
  } as unknown as LayerContext;
  const tile: LayerTile = { x: 3, y: 4, z: 2, u: 3, v: 4, i: 123, mask: stand.mask ?? 1, sx: 100, sy: 80, steps: stand.steps ?? 0 };
  drawPlants(ctx, tile, pass);
  return out;
}

/** The animation of the one sprite drawn, whether by the context or as a shaded op. */
function animOf(d: Drawn, key: string, candidates: readonly string[]): string | undefined {
  if (d.sprites.length === 1) return d.sprites[0]?.anim;
  const op = d.ops.find((o) => o.op.kind === 'sprite')?.op;
  if (op?.kind !== 'sprite') return undefined;
  const s = atlas.resolve(key);
  return candidates.find((a) => atlas.frame(s, a, 0, 0).id === op.frame.id);
}

describe('T-941 the plants layer', () => {
  it('draws a tree in the calendar season, in the shape its tile hash picks', () => {
    for (let season = 0; season < 4; season += 1) {
      for (const variant of [PLAIN, SHAPE_B]) {
        const d = draw({ kind: TileKind.Tree, plant: 'oak', season, variant }, 'static');
        expect(d.sprites).toEqual([{ key: 'plant:oak', anim: treeAnim(season, treeShape(variant)), tint: undefined }]);
      }
    }
    expect(treeShape(PLAIN)).toBe(0);
    expect(treeShape(SHAPE_B)).toBe(1);
    expect(treeAnim(3, treeShape(SHAPE_B))).toBe('winter-b');
  });

  it('play-test 8: draws no tree, shrub or crop on an undiscovered tile (a cavern unexplored)', () => {
    const hidden = CUT_SEEN | CUT_BLOCK | CUT_UNDISCOVERED;
    expect(draw({ kind: TileKind.Tree, plant: 'oak', mask: hidden }, 'static').sprites).toEqual([]);
    expect(draw({ kind: TileKind.Shrub, plant: 'oak', mask: hidden }, 'static').sprites).toEqual([]);
    expect(draw({ crop: { species: 'barley', stage: 1, ready: false }, mask: hidden }, 'moving').sprites).toEqual([]);
    // Once discovered, it is drawn.
    expect(draw({ kind: TileKind.Tree, plant: 'oak', mask: CUT_SEEN }, 'static').sprites).toHaveLength(1);
  });

  it('T-1397: rings the foot of a tree on the level in view marked to chop, over its picture, while designations show', () => {
    const tree = { kind: TileKind.Tree, plant: 'oak', variant: DARKER };
    const ring = (s: Stand): number => draw({ ...tree, ...s }, 'static').ops.filter((o) => o.op.kind === 'diamond' && !o.op.fill && o.op.color === ISO_CHOP_RING_COLOR).length;
    expect(ring({ chop: true })).toBe(2);
    expect(draw({ ...tree, chop: true }, 'static').ops[0]?.op.kind).toBe('sprite');
    expect([ring({}), ring({ chop: true, overlayOff: true }), ring({ chop: true, viewZ: 3 })]).toEqual([0, 0, 0]);
  });

  it('changes a tree with the season', () => {
    const anims = [0, 1, 2, 3].map((season) => draw({ kind: TileKind.Tree, plant: 'maple', season }, 'static').sprites[0]?.anim);
    expect(anims).toEqual(['spring-a', 'summer-a', 'autumn-a', 'winter-a']);
  });

  it('draws a sapling as its tree\'s sprig, in every season', () => {
    for (let season = 0; season < 4; season += 1) {
      const d = draw({ kind: TileKind.Sapling, plant: 'pine', season }, 'static');
      expect(d.sprites).toEqual([{ key: 'plant:pine', anim: 'sapling', tint: undefined }]);
    }
  });

  it('draws a shrub with fruit while it is mature and bare while it regrows, and its winter look only outdoors', () => {
    for (let season = 0; season < 4; season += 1) {
      for (const ready of [true, false]) {
        const d = draw({ kind: TileKind.Shrub, plant: 'bramble', season, shrubReady: ready }, 'static');
        expect(d.sprites).toEqual([{ key: 'plant:bramble', anim: shrubAnim(season, ready), tint: undefined }]);
      }
    }
    expect(draw({ kind: TileKind.Shrub, plant: 'bramble', season: 3, shrubReady: true }, 'static').sprites[0]?.anim).toBe('winter-fruit');
    expect(draw({ kind: TileKind.Shrub, plant: 'glowcap_patch', season: 3, shrubReady: false, outdoor: false }, 'static').sprites[0]?.anim).toBe('bare');
    // Without the plants system every shrub shows its fruit.
    expect(draw({ kind: TileKind.Shrub, plant: 'bramble', season: 1 }, 'static').sprites[0]?.anim).toBe('fruit');
  });

  it('draws the darker plant shade as a multiplied picture of the same state, lit by the tile', () => {
    const darker = draw({ kind: TileKind.Tree, plant: 'oak', season: 1, variant: DARKER }, 'static');
    expect(darker.sprites).toEqual([]);
    const op = darker.ops[0];
    expect(op?.op.kind === 'sprite' ? op.op.tint : null).toBe(surface.plantShade(0xffffff, DARKER));
    expect(animOf(darker, 'plant:oak', [treeAnim(1, 0), treeAnim(1, 1)])).toBe('summer-a');
    const night = draw({ kind: TileKind.Shrub, plant: 'nutbush', season: 2, variant: DARKER, steps: 1 }, 'static');
    expect(night.ops[0]?.op.kind === 'sprite' ? night.ops[0].op.tint : null).toBe(palette.dim(surface.plantShade(0xffffff, DARKER), 1));
    expect(animOf(night, 'plant:nutbush', ['fruit', 'bare', 'winter-fruit', 'winter-bare'])).toBe('fruit');
  });

  it('draws nothing for a tile without a plant, and no wild plant in the moving pass', () => {
    expect(draw({ kind: TileKind.Floor }, 'static')).toEqual({ sprites: [], ops: [] });
    expect(draw({ kind: TileKind.Tree, plant: 'oak' }, 'moving')).toEqual({ sprites: [], ops: [] });
  });

  it('draws a crop in a field at each growth stage, in the moving pass only', () => {
    for (let stage = 0; stage < 4; stage += 1) {
      const crop: SceneCrop = { species: 'barley', stage, ready: false };
      expect(draw({ crop }, 'moving').sprites).toEqual([{ key: 'plant:barley', anim: cropAnim(stage), tint: undefined }]);
      expect(draw({ crop }, 'static')).toEqual({ sprites: [], ops: [] });
    }
    expect(draw({ crop: { species: 'dimcap', stage: 2, ready: false } }, 'moving').sprites[0]?.anim).toBe('stage2');
  });

  it('sparkles a ready crop for one phase in four, and never with Reduced motion', () => {
    const crop: SceneCrop = { species: 'turnip', stage: 3, ready: true };
    const glints = (animFrame: number, reducedMotion: boolean): number => draw({ crop, animFrame, reducedMotion }, 'moving').ops.length;
    expect([0, 1, 2, 3, 4, 5].map((f) => glints(f, false))).toEqual([9, 0, 0, 0, 9, 0]);
    expect([0, 1, 2, 3].map((f) => glints(f, true))).toEqual([0, 0, 0, 0]);
    // A crop at its last stage that is not ready yet does not sparkle.
    expect(draw({ crop: { ...crop, ready: false }, animFrame: 0 }, 'moving').ops).toEqual([]);
    const green = palette.color('green');
    expect(draw({ crop, animFrame: 0 }, 'moving').ops.filter((o) => o.op.kind === 'line' && o.op.color === green)).toHaveLength(6);
    expect(cropSparkles(8, false)).toBe(true);
    expect(cropSparkles(0, true)).toBe(false);
  });

  it('redraws every chunk on a new season and a shrub\'s chunk when it is gathered, grazed or regrown', () => {
    const cache = new LayerCache(64, 64);
    const versions = (): number[] => Array.from({ length: cache.rows * cache.cols }, (_v, k) => cache.version(k % cache.cols, Math.floor(k / cache.cols)));
    const tile = 5 * 64 + 5;
    const send = (e: GameEvent): number[] => {
      const before = versions();
      cache.onEvents([e]);
      return versions().map((v, k) => v - (before[k] as number));
    };
    expect(send({ type: 'SeasonChanged', season: 1, year: 1 } as GameEvent).every((d) => d === 1)).toBe(true);
    for (const e of [{ type: 'ShrubRegrown', tile }, { type: 'ShrubGrazed', tile }, { type: 'JobCompleted', jobType: 'gather', target: tile }]) {
      const moved = send(e as unknown as GameEvent);
      expect(moved[0]).toBe(1);
      expect(moved.slice(1).every((d) => d === 0)).toBe(true);
    }
    expect(send({ type: 'JobCompleted', jobType: 'haul', target: tile } as unknown as GameEvent).every((d) => d === 0)).toBe(true);
  });
});

/** Where the stand-in creatures layer puts its marker this build. */
let marker: readonly [number, number] = [0, 0];
const MARK = 0xabcdef;

vi.mock('@render/iso/layers/creatures', () => ({
  // Where the stand-in draws: any tile.
  creatureTiles: () => null,
  drawCreatures(ctx: LayerContext, tile: LayerTile, pass: LayerPass): void {
    // A creature's size: since T-1026 a static picture is drawn again only where it overlaps the moving one.
    if (pass === 'moving' && tile.x === marker[0] && tile.y === marker[1]) ctx.push({ kind: 'diamond', x: tile.sx, y: tile.sy - 8, w: 16, h: 24, color: MARK, alpha: 1, fill: true });
  },
}));

describe('T-941 a tree hides what is behind it', () => {
  it('is drawn again over a creature on the tile behind it, and not over one in front of it', () => {
    const map = new Map3D(10, 10, 3);
    const granite = registry.table('materials').index('granite');
    const oak = registry.table('materials').index('oak');
    for (let i = 0; i < map.tileCount; i += 1) {
      map.kind[i] = TileKind.Wall;
      map.material[i] = granite;
      map.flags[i] = TileFlag.Discovered;
    }
    for (let y = 0; y < 10; y += 1) for (let x = 0; x < 10; x += 1) map.setKind(map.index(x, y, 2), TileKind.Floor, granite);
    map.setKind(map.index(5, 5, 2), TileKind.Tree, oak);
    const world = new World({ seed: 't941-tree', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
    world.init();
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const camera = new IsoCamera(world.readers.map);
    camera.resize(640, 480);
    camera.centreOn(5, 5, 2);
    const anchor = camera.projection.projectView(5.5, 5.5, 2);
    const occluders = (at: readonly [number, number]): string[] => {
      marker = at;
      const level = renderer.build({ readers: world.readers, view: {}, camera, marks: [], animMs: 0 }).levels.find((l) => l.z === 2);
      const moving = level?.moving ?? [];
      expect(moving[0]).toMatchObject({ kind: 'diamond', color: MARK });
      // What is drawn again after the marker, in painter's order.
      return moving.slice(1).map((op) => (op.kind === 'sprite' ? `${op.x},${op.y}` : op.kind));
    };
    // At turn 0 the tree at (5, 5) is in front of (4, 5) and (5, 4), and behind (6, 5) and (5, 6).
    expect(occluders([4, 5])).toEqual([`${anchor.sx},${anchor.sy}`]);
    expect(occluders([5, 4])).toEqual([`${anchor.sx},${anchor.sy}`]);
    expect(occluders([6, 5])).toEqual([]);
    expect(occluders([5, 6])).toEqual([]);
  });
});

/** A stand-in tile the layer is called on again and again with one scene, as one renderer calls it frame after frame. */
class Field {
  kind = TileKind.Floor;
  crop: SceneCrop | null = null;
  tick = 1000;
  building: object | null = null;
  readonly map = { kindAt: () => this.kind, isOutdoor: () => true };
  readonly scene = {
    terrainAt: () => ({ kind: this.kind, material: 1, finish: 'rough', flags: 0, plant: null, ramp: null, variant: PLAIN }),
    variant: () => PLAIN,
    crop: () => this.crop,
    building: () => this.building,
    animFrame: 0,
  };

  draw(): Drawn['sprites'] {
    const out: Drawn['sprites'] = [];
    const readers = { map: this.map, calendar: { season: 1, tick: this.tick }, has: () => false };
    const ctx = {
      readers,
      scene: this.scene,
      atlas,
      palette,
      surface,
      registry,
      reducedMotion: false,
      sprite: (_tile: LayerTile, key: string, _x: number, _y: number, o: SpriteOptions = {}) => out.push({ key, anim: o.anim, tint: o.tint }),
      push: () => undefined,
      flat: () => undefined,
    } as unknown as LayerContext;
    drawPlants(ctx, { x: 3, y: 4, z: 2, u: 3, v: 4, i: 123, mask: 1, sx: 100, sy: 80, steps: 0 }, 'moving');
    return out;
  }
}

describe('T-981 a withered crop and a stump', () => {
  it('draws a crop that lost a stage withered, until it grows one again, with no sparkle', () => {
    const f = new Field();
    f.crop = { species: 'barley', stage: 2, ready: false };
    expect(f.draw()[0]?.anim).toBe('stage2');
    // A heatwave hour: a stage lost.
    f.crop = { species: 'barley', stage: 1, ready: false };
    expect(f.draw()[0]?.anim).toBe('withered');
    expect(f.draw()[0]?.anim).toBe('withered');
    // It grows again: its stage's picture.
    f.crop = { species: 'barley', stage: 2, ready: false };
    expect(f.draw()[0]?.anim).toBe('stage2');
    // Harvested and sown again: a new crop, not withered.
    f.crop = { species: 'barley', stage: 3, ready: true };
    f.draw();
    f.crop = null;
    expect(f.draw()).toEqual([]);
    f.crop = { species: 'barley', stage: 0, ready: false };
    expect(f.draw()[0]?.anim).toBe('stage0');
  });

  it("leaves a felled tree's stump on its floor for a day after its TreeFelled, and not on a tile that changed", () => {
    const f = new Field();
    const scene = f.scene as unknown as SceneLayers;
    expect(f.draw()).toEqual([]);
    layerEvents(scene, [{ type: 'TreeFelled', tile: 123, species: 'oak' } as unknown as GameEvent]);
    expect(f.draw()).toEqual([{ key: 'plant:oak', anim: 'stump', tint: undefined }]);
    expect(stumpsOf(scene).get(123)?.until).toBe(1000 + STUMP_TICKS);
    f.tick = 1000 + STUMP_TICKS - 1;
    expect(f.draw()).toHaveLength(1);
    // Under a building placed on it, not drawn.
    f.building = {};
    expect(f.draw()).toEqual([]);
    f.building = null;
    f.tick = 1000 + STUMP_TICKS;
    expect(f.draw()).toEqual([]);
    expect(stumpsOf(scene).size).toBe(0);
    // A tree felled and the floor dug away at once: no stump.
    layerEvents(scene, [{ type: 'TreeFelled', tile: 123, species: 'oak' } as unknown as GameEvent]);
    f.kind = TileKind.Open;
    expect(f.draw()).toEqual([]);
  });
});
