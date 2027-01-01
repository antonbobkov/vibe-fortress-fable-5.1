/**
 * Forbidden tiles that cut large ground in two (`11` § The job record, `22` § Connectivity labels, *Parts*). In the long
 * hall `three-years-p1-2` the tile before the gate had to be floored anew and the only other way in was forbidden. The
 * builder took a stone from outside, could not walk to it, gave the floor up and took the next: for 27 days, with 250 jobs waiting.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { Connectivity } from '@core/connectivity';
import { TileKind } from '@core/map3d';
import { TileGraph } from '@core/pathfinding';
import { regionParts } from '@core/region-parts';
import type { TileIndex } from '@core/types';
import type { JobBoard } from '@systems/jobs';
import { BLOCKED_RETRY_TICKS, STAND_POCKET_TILES } from '@systems/jobs/constants';
import { TestWorld } from '../../scenarios/test-world';
import { fillRect, solidMap } from '../path-fixtures';

const Z = 32;

/** A wall across the map whose one gap is forbidden, both sides far larger than a pocket; a dwarf south of it, drinks north of it. */
function cutWorld(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 0; x < w.map.w; x += 1) if (x !== 40) w.game.world.services.terrain.setKind(w.index(x, 20, Z), TileKind.Wall, granite);
  const gap = w.index(40, 20, Z);
  expect(w.map.w * 19).toBeGreaterThan(STAND_POCKET_TILES);
  expect(w.game.world.applyCommand({ type: 'SetTraffic', tiles: [gap], mode: 'forbidden' }).ok).toBe(true);
  const worker = w.spawnDwarf({ at: w.index(40, 24, Z) });
  const patient = w.spawnDwarf({ at: w.index(46, 28, Z) });
  const beyond = [38, 40, 42].map((x) => w.spawnItem('drink', 'ale', w.index(x, 17, Z)));
  w.step(1);
  const board = w.game.world.services.jobs as JobBoard;
  const id = board.create('cut:water', { type: 'water_patient', target: { kind: 'entity', ref: patient }, workTile: 'adjacent',
    inputs: [{ filter: { category: 'drink' }, count: 1 }], data: { patient } });
  return { w, board, id, gap, worker, beyond };
}

describe('Work out of reach after a raid: ground that forbidden tiles cut in two', () => {
  it('takes the input on the worker\'s side, though one across lies nearer', () => {
    const { w, board, id, worker, beyond } = cutWorld('cut-near');
    const near = w.spawnItem('drink', 'ale', w.index(40, 40, Z));
    expect(w.reachable(w.game.movement.tileOf(worker), w.index(40, 17, Z))).toBe(true);
    expect(board.claim(worker, board.jobs.get(id)!)).toBe(true);
    expect(board.jobs.get(id)!.inputs[0]!.reserved).toEqual([near]);
    w.until((v) => v.events('JobCompleted').some((e) => e['jobId'] === id), 900);
    for (const item of beyond) expect(w.game.world.entities.alive(item)).toBe(true);
  });

  it('claims nothing whose inputs all lie across, says what is missing, and does it once the gap is let', () => {
    const { w, board, id, gap } = cutWorld('cut-beyond');
    w.step(6 * BLOCKED_RETRY_TICKS);
    const waits = board.jobs.get(id)!;
    expect(waits.blockedReason).toBe('missing_input');
    expect(w.events('JobBlocked').filter((e) => e['jobId'] === id && e['reason'] === 'unreachable')).toEqual([]);
    const loaded = roundTrip(w.game).game;
    loaded.step(50);
    w.step(50);
    expect(loaded.hash()).toBe(w.game.hash());
    expect(w.game.world.applyCommand({ type: 'SetTraffic', tiles: [gap], mode: 'normal' }).ok).toBe(true);
    w.until((v) => v.events('JobCompleted').some((e) => e['jobId'] === id), 3 * BLOCKED_RETRY_TICKS + 900);
  });

  it.each([75, 97])('a dwarf at thirst %i drinks on its own side, though a barrel across lies nearer', (thirst) => {
    const { w, worker, beyond } = cutWorld('cut-thirst');
    w.spawnItem('drink', 'ale', w.index(40, 40, Z));
    w.setNeed(worker, 'thirst', thirst);
    w.until((v) => v.events('DrankAlcohol').length > 0, 900);
    for (const item of beyond) expect(w.game.world.entities.alive(item)).toBe(true);
  });

  it('tells the parts as a walk over every tile does, on random ground', () => {
    let seed = 7;
    const rand = (n: number): number => { seed = (Math.imul(seed, 48271) >>> 0) % 2147483647; return seed % n; };
    let cut = 0;
    for (let round = 0; round < 60; round += 1) {
      const map = solidMap(48, 48, 3);
      for (let z = 0; z < 3; z += 1) {
        for (let k = 0; k < 9; k += 1) { const x = rand(40); const y = rand(40); fillRect(map, x, y, x + rand(8), y + rand(8), z, TileKind.Floor); }
        for (let k = 0; k < 6; k += 1) { const y = rand(48); fillRect(map, 0, y, 47, y, z, TileKind.Floor); const x = rand(48); fillRect(map, x, 0, x, 47, z, TileKind.Floor); }
      }
      for (let k = 0; k < 4; k += 1) { const [x, y] = [rand(48), rand(48)]; for (let z = 0; z < 3; z += 1) map.setKind(map.index(x, y, z), TileKind.StairsUpDown, 1); }
      const closed = new Set<TileIndex>();
      for (let k = 0; k < 40; k += 1) { const t = rand(map.tileCount); if (map.kindAt(t) !== TileKind.Wall) closed.add(t); }
      const graph = new TileGraph(map, { forbidden: (i) => closed.has(i) });
      const labels = new Connectivity(map, graph);
      labels.rebuildAll();
      const mover = { faction: 'fortress' };
      const part = regionParts(map, labels, 'walker', [...closed], { passable: (i) => graph.passable(i, 'walker', mover), eachStep: (i, fn) => { graph.forEachEdge(i, 'walker', fn, mover); } });
      // The walk: every tile with the lowest tile of its own ground.
      const ground = new Map<TileIndex, TileIndex>();
      for (let t = 0; t < map.tileCount; t += 1) {
        if (ground.has(t) || !graph.passable(t, 'walker', mover)) continue;
        const seen = new Set([t]);
        for (const at of seen) graph.forEachEdge(at, 'walker', (to) => { seen.add(to); }, mover);
        for (const at of seen) ground.set(at, t);
      }
      const byPart = new Map<string, TileIndex>();
      const byGround = new Map<TileIndex, string>();
      for (const [t, g] of ground) {
        const key = `${labels.label(t, 'walker')}/${part === null ? 0 : part(t)}`;
        expect(byPart.get(key) ?? g).toBe(g);
        expect(byGround.get(g) ?? key).toBe(key);
        byPart.set(key, g);
        byGround.set(g, key);
      }
      if (part !== null) cut += 1;
    }
    expect(cut).toBeGreaterThan(20);
    expect(cut).toBeLessThan(60);
  });
});
