/**
 * T-1753: what lies in water too deep to stop in, or is to be done there, called dwarf after dwarf in, and each
 * turned round again, for weeks (11 § Blocking and retry, § Job steps, *Turned back*; 13 § Searching).
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { JobsSystem } from '@systems/jobs';
import type { Job } from '@systems/jobs/state';
import { jobBlockText } from '@ui/messages';
import { strings } from '../ui/ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

const TOP = 28;
const LOW = 27;

/** A dry room at z28 with a stair in its corner down to a cistern at z27, 4 × 3, under water of `level`. */
function cistern(seed: string, level = 3) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(20, 20, TOP, 6, 3);
  w.digRoom(20, 20, LOW, 4, 3);
  w.carve(w.index(20, 20, TOP), TileKind.StairsDown);
  w.carve(w.index(20, 20, LOW), TileKind.StairsUp);
  const water: number[] = [];
  for (let x = 20; x < 24; x += 1) for (let y = 20; y < 23; y += 1) water.push(w.index(x, y, LOW));
  const fill = (n: number): void => { for (const t of water) w.setFluid(t, n); };
  fill(level);
  for (let x = 19; x < 27; x += 1) for (let y = 19; y < 24; y += 1) for (const z of [LOW, TOP]) w.discover(w.index(x, y, z));
  w.step(1);
  const board = (w.game.world.scheduler.byId('11') as JobsSystem).board;
  const env = { readers: w.game.world.readers, registry: w.game.registry, strings };
  /** Whether anybody has been seen in the cistern, stepping `n` ticks. */
  const wades = (n: number): boolean => {
    let seen = false;
    for (let t = 0; t < n; t += 1) {
      w.step(1);
      for (const id of w.game.world.entities.with(C.Brain)) if (w.game.world.entities.get(id, C.Position)?.z === LOW) seen = true;
    }
    return seen;
  };
  return { w, fill, board, env, wades };
}

const jobOf = (board: JobsSystem['board'], type: string): Job => [...board.jobs.values()].find((j) => board.typeId(j) === type) as Job;

describe('T-1753 nobody is sent into water too deep to stop in', () => {
  it('a tool there is no free tool: the dig says so, and is done when the place is drained', () => {
    const { w, fill, board, env, wades } = cistern('t1753-tool');
    w.spawnItem('pick', 'iron', w.index(23, 22, LOW));
    w.spawnDwarf({ at: w.index(24, 21, TOP) });
    const rock = w.index(26, 21, TOP);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [rock], priority: 5 }).ok).toBe(true);
    expect(wades(1200)).toBe(false);
    const text = jobBlockText(env, jobOf(board, 'dig'));
    expect(text.short).toBe('under water (3/7) at (23,22,z27)');
    expect(text.long).toContain('a free one lies under water (3/7) at (23,22,z27)');
    fill(0);
    w.until(() => w.map.kindAt(rock) === TileKind.Floor, 2400);
  });

  it('an input there is not found; another in the dry is taken', () => {
    const { w, board, env, wades } = cistern('t1753-input');
    w.spawnItem('bed', 'oak', w.index(23, 22, LOW));
    w.spawnDwarf({ at: w.index(24, 21, TOP), skills: { carpentry: 5 } });
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'bed', origin: w.index(24, 21, TOP), orientation: 0, materialChoice: 0 }).ok).toBe(true);
    expect(wades(600)).toBe(false);
    expect(jobBlockText(env, jobOf(board, 'build')).short).toBe('under water (3/7) at (23,22,z27)');
    w.spawnItem('bed', 'oak', w.index(22, 21, TOP));
    w.until(() => jobOf(board, 'build') === undefined, 2400);
    expect(w.events('BuildingCompleted')).toHaveLength(1);
  });

  it('work with every stand under water waits, with the place; in water of 2 it is done', () => {
    const { w, fill, board, env, wades } = cistern('t1753-stand');
    const miner = w.spawnDwarf({ at: w.index(24, 21, TOP) });
    w.game.world.services.items?.attachToCarrier(w.spawnItem('pick', 'iron', w.index(24, 21, TOP)), miner);
    board.setWorker(miner, { toolId: w.game.world.entities.with(C.Item)[0] as number });
    const rock = w.index(24, 22, LOW);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [rock], priority: 5 }).ok).toBe(true);
    expect(wades(600)).toBe(false);
    expect(jobBlockText(env, jobOf(board, 'dig')).long).toMatch(/^Every place to stand for it is under water \(3\/7\)/);
    fill(2);
    w.until(() => w.map.kindAt(rock) === TileKind.Floor, 2400);
  });
});

describe('T-1753 a job that turns everybody back is left alone, longer each time', () => {
  it('after the third flight it waits and the player is told once; the wait doubles; both are saved', () => {
    const { w, board, env } = cistern('t1753-turned', 0);
    const miner = w.spawnDwarf({ at: w.index(24, 21, TOP) });
    const rock = w.index(26, 21, TOP);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [rock], priority: 5 }).ok).toBe(true);
    w.step(1);
    const job = jobOf(board, 'dig');
    const flee = (): void => {
      board.setWorker(miner, { jobId: job.id });
      job.state = 'working';
      job.workerId = miner;
      job.blockedReason = null;
      board.turnBack(miner, 'water');
    };
    const waits: number[] = [];
    const told = board.now;
    for (let k = 0; k < 6; k += 1) {
      flee();
      waits.push(job.state === 'blocked' ? job.retryTick - board.now : 0);
    }
    expect(waits).toEqual([0, 0, 300, 600, 1200, 1200]);
    const text = jobBlockText(env, job);
    expect(text.short).toBe('left alone for now');
    expect(text.long).toBe('Left alone for now: 6 went, and the water at (24,21,z28) turned them back. Somebody tries again in 24 hours.');
    w.step(1);
    expect(w.events('JobTurnedBack')).toMatchObject([{ jobId: job.id, danger: 'water', times: 3 }]);
    const saved = board.serialize();
    expect(saved.turnsTold).toEqual([['water', told]]);
    board.deserialize(structuredClone(saved));
    expect(board.serialize()).toEqual(saved);
  });
});
