import { describe, expect, it } from 'vitest';
import { TileFlag, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { TerrainSystem } from '@systems/terrain';
import { TestWorld } from '../../scenarios/test-world';

function ctxOf(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    tick: world.calendar.tick, world, registry: world.registry, readers: world.readers, emit: (e: GameEvent) => world.emit(e),
    rng: world.rngFor('03'), jobs: world.services.jobs, spawn: world.services.spawn, terrain: world.services.terrain,
  } as unknown as TickContext;
}

describe('T-1418 a face blast lights the ring of 1 around its tile', () => {
  it('a face misfire on the surface lights the grass beside it, and not the grass two tiles off', () => {
    const w = new TestWorld({ seed: 't1418-face-fire', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const map = w.map;
    const z = map.columnSurfaceZ(40, 40);
    const face = w.index(40, 40, z);
    const beside = w.index(41, 40, z);
    const far = w.index(42, 40, z);
    for (const t of [beside, far]) {
      expect(map.kindAt(t)).toBe(TileKind.Floor);
      map.setFlag(t, TileFlag.Grass, true);
      map.setFlag(t, TileFlag.Outdoor, true);
      map.setFlag(t, TileFlag.Wet, false);
    }
    const terrain = w.game.world.scheduler.byId('03') as TerrainSystem;
    terrain.core.blast({ centre: face, shape: { kind: 'face', face }, strength: 0, cause: 'misfire', byId: 0 }, ctxOf(w));
    w.step(1);
    const lit = w.events('TileIgnited').map((e) => e['tile']);
    expect(lit).toContain(beside);
    expect(lit).not.toContain(far);
  });
});
