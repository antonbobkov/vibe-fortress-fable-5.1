/**
 * T-1423: the rules round 13's and 03's mirrored constants, at literal values: rot's speed by
 * temperature and its stale stage at half the time; miasma on the tile and its 8 neighbours for
 * `MIASMA_DURATION`; a cellar's bounds, taken in; portable wealth without what is installed; a
 * blast's and a misfire's wounds and a knock-down; a blast lighting wood built in its ring; the
 * volcano's pipe and obsidian; the cavern's open share and the Sea of Fire's pillars.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { FLAT_TEST_SPEC } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { FluidType, Map3D, TileFlag, TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { Edge, TileIndex } from '@core/types';
import { judgeCellar, type CellarHost } from '@systems/items/cellar';
import type { ItemsReader } from '@systems/items';
import { MIASMA_DURATION } from '@systems/items/constants';
import type { BlastSpec, TerrainSystem } from '@systems/terrain';
import { CAVERN_LAKE_PERCENT, DEEP_WELL_LAKE_PERCENT, MAGMA_POOL_PERMILLE, MAGMA_POOL_RADIUS_MAX, MAGMA_POOL_RADIUS_MIN } from '@systems/terrain/constants';
import { generateLocalMap } from '@systems/terrain/generate';
import { cavernOpenTarget, lowestFraction } from '@systems/terrain/generate/caverns';
import { PILLAR_PERIOD, PILLAR_THRESHOLD, SEA_RIM } from '@systems/terrain/generate/sea';
import { PIPE_RADIUS_MAX, PIPE_RADIUS_MIN, PIPE_RING } from '@systems/terrain/generate/volcano';
import { TestWorld } from '../scenarios/test-world';

const Z = 25;

function world(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(20, 20, Z, 12, 12);
  return w;
}

describe('T-1423 rot by temperature (13 § Rot)', () => {
  /** Ticks a raw meat (6 days) laid now at `c` °C has before it rots. */
  function toRot(c: number): number | null | undefined {
    const w = world(`t1423-rot-${c}`);
    const tile = w.index(25, 25, Z);
    w.forceTemperature(tile, c);
    const meat = w.spawnItem('raw_meat', 'cow_meat', tile);
    return w.readers.of<ItemsReader>('13').rotOutlook(meat)?.toRot;
  }

  it('twice as fast above 30 °C, half as fast below 5 °C, the bounds themselves at the normal speed', () => {
    const normal = 6 * TICKS_PER_DAY;
    expect(toRot(20)).toBe(normal);
    expect(toRot(30)).toBe(normal);
    expect(toRot(31)).toBe(normal / 2);
    expect(toRot(5)).toBe(normal);
    expect(toRot(4)).toBe(normal * 2);
    expect(toRot(1)).toBe(normal * 2);
  });

  it('stale at half its rot time, rotten at the whole', () => {
    const w = world('t1423-stale');
    const tile = w.index(25, 25, Z);
    w.forceTemperature(tile, 20);
    const meat = w.spawnItem('raw_meat', 'cow_meat', tile);
    const items = w.readers.of<ItemsReader>('13');
    w.step(3 * TICKS_PER_DAY - TICKS_PER_HOUR);
    expect(items.rotStage(meat)).toBe(0);
    w.step(2 * TICKS_PER_HOUR);
    expect(items.rotStage(meat)).toBe(1);
    w.step(3 * TICKS_PER_DAY - 2 * TICKS_PER_HOUR);
    expect(items.rotStage(meat)).toBe(1);
    w.step(2 * TICKS_PER_HOUR);
    expect(items.rotStage(meat)).toBe(2);
  });
});

describe('T-1423 miasma (13 § Rot)', () => {
  it('a rotten item fouls its tile and the 8 around it, and the air clears MIASMA_DURATION after it is gone', () => {
    const w = world('t1423-miasma');
    const tile = w.index(25, 25, Z);
    for (let y = 23; y <= 27; y += 1) for (let x = 23; x <= 27; x += 1) w.forceTemperature(w.index(x, y, Z), 20);
    const meat = w.spawnItem('raw_meat', 'cow_meat', tile);
    const items = w.readers.of<ItemsReader>('13');
    w.until(() => items.rotStage(meat) === 2, 7 * TICKS_PER_DAY);
    w.step(2);
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      expect(items.isMiasma(w.index(25 + dx, 25 + dy, Z)), `${dx},${dy}`).toBe(true);
    }
    expect(items.isMiasma(w.index(27, 25, Z))).toBe(false);
    expect(items.isMiasma(w.index(25, 23, Z))).toBe(false);
    // 13 refreshes the miasma on its cadence of 10 ticks: the last refresh was at most 10 before.
    w.items.destroy(meat, 'test');
    w.step(MIASMA_DURATION - 10);
    expect(items.isMiasma(w.index(26, 26, Z))).toBe(true);
    w.step(11);
    expect(items.isMiasma(w.index(26, 26, Z))).toBe(false);
    expect(items.isMiasma(tile)).toBe(false);
  });
});

describe('T-1423 a cellar works from 2 °C to 14 °C, both taken in (13 § Aging in a cellar)', () => {
  it('2 and 14 work; 1.9 is too cold and 14.1 too warm', () => {
    const host = (c: number): CellarHost => ({ dark: () => true, temperature: () => c } as unknown as CellarHost);
    expect(judgeCellar(host(2), [1, 2]).ok).toBe(true);
    expect(judgeCellar(host(14), [1, 2]).ok).toBe(true);
    expect(judgeCellar(host(1.9), [1])).toEqual({ ok: false, reason: 'too_cold', c: 1.9 });
    expect(judgeCellar(host(14.1), [1])).toEqual({ ok: false, reason: 'too_warm', c: 14.1 });
  });
});

describe('T-1423 portable wealth leaves out every installed item (13 § Portable value)', () => {
  it('a gold mug and a raw meat count until installed, as a bed\'s linked item never counts', () => {
    const w = world('t1423-portable');
    const items = w.readers.of<ItemsReader>('13');
    // A cap this small counts every item at its whole value.
    const cap = 1e-9;
    const base = items.portableWealth(cap);
    const mug = w.spawnItem('mug', 'gold', w.index(22, 22, Z));
    const meat = w.spawnItem('raw_meat', 'cow_meat', w.index(23, 22, Z));
    const withBoth = items.portableWealth(cap);
    expect(withBoth.goods - base.goods).toBeCloseTo(items.value(mug), 6);
    expect(withBoth.food - base.food).toBeCloseTo(items.value(meat), 6);
    w.items.install?.(mug);
    w.items.install?.(meat);
    expect(items.portableWealth(cap).goods).toBeCloseTo(base.goods, 6);
    expect(items.portableWealth(cap).food).toBeCloseTo(base.food, 6);
    // Still in the wealth: installed goods are only out of the portable sum.
    const bedItem = w.spawnItem('bed', 'oak', w.index(24, 22, Z));
    const before = items.portableWealth(cap).goods;
    w.discover(w.index(26, 26, Z));
    w.build('bed', w.index(26, 26, Z), 'oak', 0, bedItem);
    expect(items.portableWealth(cap).goods).toBeCloseTo(before - items.value(bedItem), 6);
  });
});

function ctxOf(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    tick: world.calendar.tick, world, registry: world.registry, readers: world.readers, emit: (e: GameEvent) => world.emit(e),
    rng: world.rngFor('03'), jobs: world.services.jobs, spawn: world.services.spawn, terrain: world.services.terrain,
  } as unknown as TickContext;
}

function blast(w: TestWorld, spec: Partial<BlastSpec> & { centre: TileIndex }): void {
  const full: BlastSpec = { shape: { kind: 'cube' }, strength: 1, cause: 'charge', byId: 0, ...spec };
  (w.game.world.scheduler.byId('03') as TerrainSystem).core.blast(full, ctxOf(w));
  w.step(1);
}

describe('T-1423 a blast\'s wounds (03 § Blasting)', () => {
  /** The blunt wound each part of a dwarf inside the blast takes, by part, with the parts' hit points. */
  function wounds(seed: string, shape: BlastSpec['shape']): { hp: Record<string, number>; hit: Record<string, number> } {
    const w = world(seed);
    const centre = w.index(25, 25, Z);
    const dwarf = w.spawnDwarf({ at: w.index(25, 24, Z) });
    const body = w.game.world.entities.get(dwarf, C.Body)!;
    const slots = ['head', 'torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg'];
    const hp = Object.fromEntries(body.parts.map((p, k) => [slots[k] as string, p.maxHp]));
    blast(w, { centre, shape, cause: shape.kind === 'slab' ? 'misfire' : 'charge' });
    const hit = Object.fromEntries(w.events('DamageDealt').filter((e) => e['defenderId'] === dwarf)
      .map((e) => [e['part'] as string, e['amount'] as number]));
    return { hp, hit };
  }

  it('a charge wounds every part by 70% of its hit points, rounded up: a 60-hp torso by 42', () => {
    const { hp, hit } = wounds('t1423-wound', { kind: 'cube' });
    expect(hp['torso']).toBe(60);
    expect(hit['torso']).toBe(42);
    for (const part of Object.keys(hp)) expect(hit[part], part).toBe(Math.max(1, Math.ceil((hp[part] as number) * 0.7)));
  });

  it('a misfire\'s slab by 35%: the torso by 21', () => {
    const { hp, hit } = wounds('t1423-slab', { kind: 'slab' });
    expect(hit['torso']).toBe(21);
    for (const part of Object.keys(hp)) expect(hit[part], part).toBe(Math.max(1, Math.ceil((hp[part] as number) * 0.35)));
  });

  it('one knocked down takes 15% of one part and stays down 50 ticks', () => {
    const w = world('t1423-knock');
    const centre = w.index(25, 25, Z);
    const near = w.spawnDwarf({ at: w.index(25, 28, Z) });
    const body = w.game.world.entities.get(near, C.Body)!;
    const start = w.tick;
    blast(w, { centre });
    const stunned = w.events('CreatureStunned').find((e) => e['id'] === near);
    expect(stunned?.['until']).toBe(start + 50);
    const hits = w.events('DamageDealt').filter((e) => e['defenderId'] === near);
    expect(hits).toHaveLength(1);
    const slots = ['head', 'torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg'];
    const part = body.parts[slots.indexOf(hits[0]?.['part'] as string)]!;
    expect(hits[0]?.['amount']).toBe(Math.max(1, Math.ceil(part.maxHp * 0.15)));
    if (slots.indexOf(hits[0]?.['part'] as string) === 1) expect(hits[0]?.['amount']).toBe(9);
  });

  it('wood built in the ring of 1 round the cube is lit; wood 2 tiles out is not', () => {
    const w = world('t1423-burn');
    const centre = w.index(25, 25, Z);
    const oak = w.game.registry.table('materials').index('oak');
    const terrain = w.game.world.services.terrain;
    // One keg's cube is 3 wide, x 24..26; its ring of 1 is x 23 and 27.
    const ring = w.index(27, 25, Z);
    const out = w.index(28, 25, Z);
    for (const t of [ring, out]) {
      terrain.setKind(t, TileKind.Wall, oak);
      terrain.setFlag(t, TileFlag.Constructed, true);
    }
    w.step(1);
    blast(w, { centre });
    const lit = w.events('TileIgnited').map((e) => e['tile']);
    expect(lit).toContain(ring);
    expect(lit).not.toContain(out);
  });
});

describe('T-1423 the volcano (03 § Local map generation, stage 8)', () => {
  const registry = contentRegistry();
  it('on 20 seeds: a pipe of radius 1 or 2, the ring of obsidian round it, obsidian ground to radius 6', () => {
    const edges: Edge[] = ['n', 'e', 's', 'w'];
    const radii = new Set<number>();
    const magma = (map: Map3D, i: TileIndex): boolean => map.fluidLevelAt(i) > 0 && map.fluidTypeAt(i) === FluidType.Magma;
    for (let k = 0; k < 20; k += 1) {
      const spec = { ...FLAT_TEST_SPEC, seed: `t1423-volcano-${k}`, traits: [], volcano: true, arrivalEdge: edges[k % 4] as Edge };
      const { map, result } = generateLocalMap(spec, registry, { until: 'volcano' });
      expect(result.volcano).toBeGreaterThanOrEqual(0);
      const cx = result.volcano % map.w;
      const cy = Math.floor(result.volcano / map.w);
      const obsidian = registry.table('materials').index('obsidian');
      // Under the lowest surface of the window, above the Sea of Fire's roof.
      let low = Infinity;
      for (let dy = -8; dy <= 8; dy += 1) for (let dx = -8; dx <= 8; dx += 1) if (dx * dx + dy * dy > 4) low = Math.min(low, map.columnSurfaceZ(cx + dx, cy + dy));
      const z = low - 1;
      let pipe = 0;
      let reach = 0;
      for (let dy = -8; dy <= 8; dy += 1) for (let dx = -8; dx <= 8; dx += 1) {
        const i = map.index(cx + dx, cy + dy, z);
        if (map.kindAt(i) === TileKind.Open && magma(map, i)) { pipe += 1; reach = Math.max(reach, dx * dx + dy * dy); }
      }
      const r = reach <= 1 ? 1 : 2;
      expect(pipe, `seed ${k}`).toBe(r === 1 ? 5 : 13);
      radii.add(r);
      // The ring: obsidian walls out to r + PIPE_RING.
      expect(map.materialAt(map.index(cx + r + 1, cy, z))).toBe(obsidian);
      expect(map.materialAt(map.index(cx + r + PIPE_RING, cy, z))).toBe(obsidian);
      // Obsidian ground out to radius 6, and not at 7.
      const top = (x: number, y: number): number => map.materialAt(map.index(x, y, map.columnSurfaceZ(x, y)));
      for (const [dx, dy] of [[6, 0], [0, -6], [-6, 0], [0, 6], [4, 4]] as const) expect(top(cx + dx, cy + dy), `${k}: ${dx},${dy}`).toBe(obsidian);
      for (const [dx, dy] of [[7, 0], [0, -7], [-7, 0], [0, 7], [5, 5]] as const) expect(top(cx + dx, cy + dy), `${k}: ${dx},${dy}`).not.toBe(obsidian);
    }
    expect([...radii].sort()).toEqual([PIPE_RADIUS_MIN, PIPE_RADIUS_MAX]);
    expect([PIPE_RADIUS_MIN, PIPE_RADIUS_MAX, PIPE_RING]).toEqual([1, 2, 2]);
  });
});

describe('T-1423 caverns and the Sea of Fire (03 § Local map generation, stages 5 and 6)', () => {
  it('a cavern is open 0.25 at deepness 0 to 0.55 at 255, fungal depths +0.15, a deep well\'s cavern one 0.70', () => {
    expect(cavernOpenTarget(0, 2, [])).toBe(250);
    expect(cavernOpenTarget(128, 2, [])).toBe(400);
    expect(cavernOpenTarget(255, 2, [])).toBe(550);
    expect(cavernOpenTarget(255, 3, ['fungal_depths'])).toBe(700);
    expect(cavernOpenTarget(0, 1, ['deep_well'])).toBe(700);
    expect(cavernOpenTarget(0, 2, ['deep_well'])).toBe(250);
    // The open share is the lowest-noise fraction of the band, rounded down.
    expect(lowestFraction([9, 1, 8, 2, 7, 3, 6, 4, 5, 0], 250)).toEqual([9, 1]);
    expect(lowestFraction([9, 1, 8, 2, 7, 3, 6, 4, 5, 0], 550)).toEqual([9, 1, 3, 5, 7]);
  });

  it('the Sea of Fire\'s pillars: noise of period 6 above 92; a rim of 2', () => {
    expect([PILLAR_PERIOD, PILLAR_THRESHOLD, SEA_RIM]).toEqual([6, 92, 2]);
  });

  it('lakes take 18% of a cavern\'s floors, 60% in a deep well\'s cavern one; magma pools 2‰ of radius 2 to 4', () => {
    expect([CAVERN_LAKE_PERCENT, DEEP_WELL_LAKE_PERCENT]).toEqual([18, 60]);
    expect([MAGMA_POOL_PERMILLE, MAGMA_POOL_RADIUS_MIN, MAGMA_POOL_RADIUS_MAX]).toEqual([2, 2, 4]);
  });
});
