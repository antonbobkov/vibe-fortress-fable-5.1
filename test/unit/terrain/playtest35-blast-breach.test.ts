/**
 * `03-terrain-and-mining.md` § Blasting, Discovery: the rock a blast itself cleared is no cavern's.
 * A charge in a cavern's band that meets no cavern breaches none (a vault blown open read "Cavern 2
 * is open"); one that opens onto the cavern still does.
 */
import { describe, expect, it } from 'vitest';
import { CAVERN_2_Z_MIN } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { BlastSpec, TerrainSystem } from '@systems/terrain';
import { TestWorld } from '../../scenarios/test-world';
import { cavernRoom } from './cavern-room';

/** The level of the second cavern's ground. */
const Z = CAVERN_2_Z_MIN - 1;

function blastAt(seed: string, cavernAt: number | null): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  // A dug room west of the face at (50, 43); the cavern, when there is one, east of the cube.
  w.digRoom(45, 43, Z, 5, 1);
  for (let x = 45; x < 50; x += 1) w.discover(w.index(x, 43, Z));
  if (cavernAt !== null) cavernRoom(w, 2, cavernAt, cavernAt + 4, 41, 45);
  w.step(1);
  const ctx = {
    tick: world.calendar.tick, world, registry: world.registry, readers: world.readers, emit: (e: GameEvent) => world.emit(e),
    rng: world.rngFor('03'), jobs: world.services.jobs, spawn: world.services.spawn, terrain: world.services.terrain,
  } as unknown as TickContext;
  const spec: BlastSpec = { centre: w.index(50, 43, Z), shape: { kind: 'cube' }, strength: 1, cause: 'charge', byId: 0 };
  (world.scheduler.byId('03') as TerrainSystem).core.blast(spec, ctx);
  w.step(2);
  return w;
}

describe('a blast in a cavern band', () => {
  it('breaches no cavern when it opens only rock', () => {
    expect(blastAt('pt35-rock', null).events('CavernBreached')).toEqual([]);
  });

  it('breaches the cavern it opens onto', () => {
    // The cube spans x 49 to 51: the cavern's west side at 52 lies against it.
    const w = blastAt('pt35-cavern', 52);
    expect(w.events('CavernBreached')).toMatchObject([{ cavern: 2, open: true }]);
  });
});
