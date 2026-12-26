/**
 * T-1068: the caravan from behind reads as people (23 § Graphical mode › Creatures). An elf's back
 * shows its arms past the cloak, its hair ending at the shoulders with the ears showing and its boots
 * under the hem; a bearer's shows its head above the pack, its arms past it and its boots below it.
 * While the caravan waits at its depot its members face the depot's middle.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { C, type Creature } from '@core/components';
import { START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { SpatialIndex } from '@core/spatial';
import type { EntityId, TileIndex } from '@core/types';
import { World } from '@core/world';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { SpriteOp } from '@render/iso/draw-list';
import { ART_MODULES } from '@render/iso/painter';
import { IsoRenderer } from '@render/iso/renderer';
import { blue, green, Palette, red } from '@render/palette';
import { SpriteAtlas } from '@render/sprites/atlas';
import { OUTLINE_COLOR, type Raster } from '@render/sprites/raster';
import { SPRITES } from '@render/sprites/registry';

void ART_MODULES;

const registry = loadContent();
const palette = new Palette(registry);
const masks = fontGlyphMasks(new Uint8Array(readFileSync('src/assets/unscii-8.ttf')), glyphChars(registry));
const atlas = SpriteAtlas.build(registry, palette, null, { masks, sprites: SPRITES });

/** The back view (facing 3), standing. */
function back(species: string): Raster {
  return atlas.pixels(atlas.frame(atlas.resolve(`creature:${species}`), 'idle', 0, 3));
}

/**
 * The parts of the two pictures by colour, each drawn as its role's colour times a light: the green
 * cloak (bluer) and sleeves (yellower), the elf's pale gold hair, skin, the brown boots and trousers,
 * the bearer's wicker pack and red-brown hair.
 */
type Part = 'cloak' | 'sleeve' | 'skin' | 'gold' | 'legs' | 'pack' | 'hair' | 'cloth' | 'other';

function partOf(px: Raster, x: number, y: number): Part | null {
  const p = px.get(x, y);
  if (p.a < 1 || p.c === OUTLINE_COLOR) return null;
  const r = red(p.c);
  const g = green(p.c);
  const b = blue(p.c);
  if (g > r) return b / g > 0.6 ? 'cloak' : 'sleeve';
  const rg = r / g;
  if (rg > 2.3) return 'cloth';
  if (rg > 1.6) return 'hair';
  if (rg > 1.29) return 'pack';
  if (rg > 1.15) return 'legs';
  if (b / g > 0.78) return 'skin';
  if (b / g > 0.58) return 'gold';
  return 'other';
}

function where(px: Raster, part: Part): [number, number][] {
  const out: [number, number][] = [];
  for (let y = 0; y < px.height; y += 1) for (let x = 0; x < px.width; x += 1) if (partOf(px, x, y) === part) out.push([x, y]);
  return out;
}

const top = (ps: [number, number][]): number => Math.min(...ps.map(([, y]) => y));
const bottom = (ps: [number, number][]): number => Math.max(...ps.map(([, y]) => y));

/** The runs of opaque, non-outline pixels on a row. */
function runs(px: Raster, y: number): number {
  let n = 0;
  let inside = false;
  for (let x = 0; x < px.width; x += 1) {
    const on = partOf(px, x, y) !== null;
    if (on && !inside) n += 1;
    inside = on;
  }
  return n;
}

/** On a row, whether a pixel of `part` lies left of every pixel of `of`, and one right of them. */
function bothSides(px: Raster, y: number, part: Part, of: Part): boolean {
  const xs = (p: Part): number[] => Array.from({ length: px.width }, (_v, x) => x).filter((x) => partOf(px, x, y) === p);
  const mid = xs(of);
  const side = xs(part);
  return mid.length > 0 && side.some((x) => x < Math.min(...mid)) && side.some((x) => x > Math.max(...mid));
}

describe('T-1068 the caravan from behind', () => {
  it("draws an elf's back with the hair ending at the shoulders, the ears past it, the arms past the cloak and the boots under it", () => {
    const px = back('elf');
    const gold = where(px, 'gold');
    const cloak = where(px, 'cloak');
    expect(gold.length).toBeGreaterThan(0);
    expect(cloak.length).toBeGreaterThan(0);
    // The hair stops at the shoulders: at most a row past the cloak's top.
    expect(bottom(gold)).toBeLessThanOrEqual(top(cloak) + 1);
    // The ears: skin on both sides of the hair, on the head's rows.
    const ears = where(px, 'skin').filter(([, y]) => y < top(cloak));
    const hairX = gold.map(([x]) => x);
    expect(ears.some(([x]) => x < Math.min(...hairX))).toBe(true);
    expect(ears.some(([x]) => x > Math.max(...hairX))).toBe(true);
    // The arms hang past the cloak on both sides, at the shoulders and down the back.
    for (const y of [top(cloak) + 1, top(cloak) + 3]) expect(bothSides(px, y, 'sleeve', 'cloak'), `row ${y}`).toBe(true);
    // The legs and boots under the hem, two of them.
    const legs = where(px, 'legs').filter(([, y]) => y > bottom(cloak));
    expect(legs.length).toBeGreaterThanOrEqual(4);
    expect(runs(px, bottom(cloak) + 2)).toBe(2);
  });

  it("draws a bearer's back with the head above the pack, the arms past it and the boots below it", () => {
    const px = back('wildwood_bearer');
    const hair = where(px, 'hair');
    const pack = where(px, 'pack');
    expect(hair.length).toBeGreaterThan(0);
    expect(pack.length).toBeGreaterThan(0);
    // The head above the pack, its ears showing.
    expect(bottom(hair)).toBeLessThan(top(pack));
    const ears = where(px, 'skin').filter(([, y]) => y <= bottom(hair));
    expect(ears.length).toBeGreaterThanOrEqual(2);
    // The arms past the pack on both sides.
    const mid = Math.round((top(pack) + bottom(pack)) / 2);
    expect(bothSides(px, mid, 'sleeve', 'pack')).toBe(true);
    // The legs and boots below the pack, two of them.
    expect(where(px, 'legs').filter(([, y]) => y > bottom(pack)).length).toBeGreaterThanOrEqual(8);
    expect(runs(px, bottom(pack) + 2)).toBe(2);
  });
});

describe('T-1068 a caravan waiting at its depot', () => {
  const Z = 2;
  const W = 12;
  const materials = registry.table('materials');
  const species = registry.table('creatures');

  /** A hall of floors (x 1…10, y 1…10), a depot's footprint at x 5…7, y 5…7 and elves of the caravan on its four sides. */
  function scene(state: string): { list: SpriteOp[]; elves: Map<EntityId, readonly [number, number]>; renderer: IsoRenderer } {
    const map = new Map3D(W, W, 4);
    const granite = materials.index('granite');
    for (let i = 0; i < map.tileCount; i += 1) {
      map.kind[i] = TileKind.Wall;
      map.material[i] = granite;
      map.flags[i] = TileFlag.Discovered;
    }
    for (let y = 1; y <= 10; y += 1) for (let x = 1; x <= 10; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
    const world = new World({ seed: 't1068', registry, map, startTick: START_HOUR * TICKS_PER_HOUR });
    world.init();
    const spatial = new SpatialIndex(map, world.entities);
    world.readers.setTileEntities((i) => spatial.at(i));
    const elves = new Map<EntityId, readonly [number, number]>();
    for (const at of [[3, 6], [9, 6], [6, 3], [6, 9]] as const) {
      const id = world.entities.create('creature');
      const creature = { species: species.index('elf'), name: 'Ilwen', sex: 0, ageTicks: 0, faction: 'trader:elves', sizeClass: 1, bodyPlan: 0 } as unknown as Creature;
      world.entities.add(id, C.Creature, creature);
      world.entities.add(id, C.Position, { x: at[0], y: at[1], z: Z });
      spatial.insert(id, map.index(at[0], at[1], Z));
      elves.set(id, at);
    }
    const footprint: TileIndex[] = [];
    for (let y = 5; y <= 7; y += 1) for (let x = 5; x <= 7; x += 1) footprint.push(map.index(x, y, Z));
    const readers = world.readers;
    readers.register('20', { activeCaravan: () => ({ civ: 'elves', state }) });
    // No buildings system here: a reader of 14 with the depot alone, no zones and no other building.
    const depot: Record<string, unknown> = { byTag: (tag: string) => (tag === 'depot' ? [99] : []), get: (id: EntityId) => (id === 99 ? { footprint, state: 'built' } : undefined), ids: () => [], zonesOfType: () => [], glowing: () => [] };
    readers.register('14', new Proxy(depot, { get: (t, k: string) => t[k] ?? (k === 'pyresBurning' ? () => [] : () => 0) }));
    const renderer = new IsoRenderer({ registry, palette, atlas });
    const camera = new IsoCamera(readers.map);
    camera.resize(480, 320);
    camera.centreOn(6, 6, Z);
    const list = renderer.build({ readers, view: { reducedMotion: true, animFrame: 0 }, camera, marks: [], animMs: 0 });
    const sprites = list.levels.flatMap((l) => l.moving).filter((op): op is SpriteOp => op.kind === 'sprite');
    return { list: sprites, elves, renderer };
  }

  /** The facings an elf drawn by these ops can have: the elf frames among them. */
  function facingsDrawn(ops: SpriteOp[]): number[] {
    const s = atlas.resolve('creature:elf');
    const out: number[] = [];
    for (const op of ops) {
      for (let facing = 0; facing < 4; facing += 1) {
        const f = atlas.frame(s, 'idle', 0, facing);
        if (op.frame.id === f.id && op.frame.flip === f.flip) out.push(facing);
      }
    }
    return out;
  }

  it('turns every member to face the depot while it waits there, at turn 0', () => {
    for (const state of ['atDepot', 'unload']) {
      const { list } = scene(state);
      // West of it faces +x (0), north of it +y (1), east −x (2), south −y (3): each facing once.
      const drawn = facingsDrawn(list);
      expect(drawn.length, state).toBe(4);
      expect([...new Set(drawn)].sort(), state).toEqual([0, 1, 2, 3]);
    }
  });

  it('leaves them facing their own ways while the caravan comes and goes', () => {
    const { list } = scene('toDepot');
    expect(facingsDrawn(list).length).toBe(4);
    expect(new Set(facingsDrawn(list)).size).toBeLessThan(4);
  });
});
