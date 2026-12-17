/**
 * T-1268: a channel dug on the ramp an earlier channel left, over open cavern air, dropped its digger
 * five levels into a lake (play-test 18, finding 2). The step-off looked only at the worker's own
 * level, where the ramp's neighbours were all rock, and never tried the ramp's way up. Now the
 * worker may step to the tiles a ramp leads up to (03 § Digging as a job, Channeling), and a channel
 * whose worker has nowhere at all to step off, over a deep drop, does not open: its job is given
 * back, blocked `no_footing`.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';
import { onlyMiner } from '../../scenarios/m1-helpers';

const X = 44;
const Y = 14;

/**
 * A ramp C at (X, Y, Z − 1) at the bottom of a one-tile pit dug in the surface: the tile over it
 * open, its eight neighbours on its level rock, and under it open air four levels down to a floor.
 * Its way up is onto the surface floors over its four side walls.
 */
function pit(seed: string): { w: TestWorld; miner: EntityId; c: number; ups: number[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
  const miner = onlyMiner(w);
  const c = w.index(X, Y, Z - 1);
  for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) w.carve(w.index(X + dx, Y + dy, Z - 1), TileKind.Wall);
  w.carve(c, TileKind.Ramp);
  w.carve(w.index(X, Y, Z), TileKind.Open);
  for (let z = Z - 2; z >= Z - 5; z -= 1) w.carve(w.index(X, Y, z), TileKind.Open);
  w.carve(w.index(X, Y, Z - 6), TileKind.Floor);
  const ups = [w.index(X, Y - 1, Z), w.index(X - 1, Y, Z), w.index(X + 1, Y, Z), w.index(X, Y + 1, Z)];
  return { w, miner, c, ups };
}

const designate = (w: TestWorld, c: number): void => {
  expect(w.game.world.applyCommand({ type: 'Designate', tiles: [c], kind: 'channel', priority: 5 }).ok).toBe(true);
};

describe('T-1268 a channel dug on a ramp steps its digger up the ramp', () => {
  it('the worker on a ramp in a pit, over open air, steps up onto the floor above before it opens; no fall', () => {
    const { w, miner, c, ups } = pit('t1268-ramp');
    const level = w.map.neighbors8(c).filter((n) => w.readers.pathing.passable(n, 'walker', { faction: 'fortress' }));
    expect(level, 'nothing to step to on the ramp\'s own level').toEqual([]);
    designate(w, c);
    w.until((world) => world.map.kindAt(c) === TileKind.Open, 5_000);
    expect(w.map.kindAt(c)).toBe(TileKind.Open);
    expect(w.events('Fell').filter((e) => e['id'] === miner), 'the digger did not fall').toEqual([]);
    const at = w.movement.tileOf(miner);
    expect(w.map.zOf(at), 'the digger stands on the level above').toBe(Z);
    expect(ups, 'on a floor the ramp led up to').toContain(at);
  });

  it('with nowhere to step off over a deep drop, the floor does not open: the job is blocked no_footing', () => {
    const { w, miner, c, ups } = pit('t1268-no-footing');
    designate(w, c);
    const jobs = w.readers.of<JobsReader>('11');
    w.until((tw) => tw.movement.tileOf(miner) === c && (jobs.byKey(`channel:${c}`)?.progress ?? 0) > 0, 5_000);
    expect(w.movement.tileOf(miner)).toBe(c);
    // The ramp's ways up are walled while the digger works: nothing is left to step off to.
    for (const u of ups) w.carve(u, TileKind.Wall);
    w.until(() => jobs.byKey(`channel:${c}`)?.state === 'blocked', 5_000);
    const job = jobs.byKey(`channel:${c}`);
    expect(job?.state).toBe('blocked');
    expect(job?.blockedReason).toBe('no_footing');
    expect(w.map.kindAt(c), 'the ramp is still there').toBe(TileKind.Ramp);
    expect(w.movement.tileOf(miner), 'the digger has not fallen').toBe(c);
    expect(w.events('Fell').filter((e) => e['id'] === miner)).toEqual([]);
    // A way up opened again: the job opens and the channel is dug, the digger stepping up.
    w.carve(ups[2] as number, TileKind.Floor);
    w.until((world) => world.map.kindAt(c) === TileKind.Open, 8_000);
    expect(w.map.kindAt(c)).toBe(TileKind.Open);
    expect(w.movement.tileOf(miner)).toBe(ups[2]);
    expect(w.events('Fell').filter((e) => e['id'] === miner)).toEqual([]);
  });
});
