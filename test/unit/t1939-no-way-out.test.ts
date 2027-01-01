/**
 * T-1939: a beast in the hall before a door that it cannot open asked for a way every other tick, and each search went over
 * all its ground (22 § A*, *No way out*). The ground is kept until something changes where anybody may go; the answer, its
 * tick and the nodes it is charged are those of the search.
 */
import { describe, expect, it, vi } from 'vitest';
import { TileKind } from '@core/map3d';
import { PathingCore, type MoverOptions } from '@core/pathfinding';
import type { MovementClass, TileIndex } from '@core/types';
import { fillRect, put, solidMap } from './path-fixtures';

const BEAST: MoverOptions = { faction: 'hostile:cave', size: 60 };

/** Two halls with a door between them, shut to beasts. */
function halls() {
  const map = solidMap(60, 32, 1);
  fillRect(map, 1, 1, 28, 28, 0, TileKind.Floor);
  fillRect(map, 30, 1, 58, 28, 0, TileKind.Floor);
  const door = put(map, 29, 10, 0, TileKind.Floor);
  const gate = { open: false };
  const core = new PathingCore(map, { blocksMovementAt: (i, _cls: MovementClass, faction) => i === door && faction !== undefined && faction !== 'fortress' && !gate.open }, { cache: true });
  const looked = vi.spyOn(core.graph, 'forEachEdgeMemo');
  const ask = (from: TileIndex, to: TileIndex, mover = BEAST) => {
    looked.mockClear();
    const id = core.pathfinder.requestPath(1, from, to, 'walker', 'combat', {}, mover);
    const nodes = core.pathfinder.tick();
    return { result: core.pathfinder.pathResult(id), nodes, looked: looked.mock.calls.length };
  };
  return { map, core, door, gate, ask, at: (x: number, y: number) => map.index(x, y, 0) };
}

describe('T-1939: a beast at a shut door', () => {
  it('looks its ground over once while the door stays shut, and again once it opens', () => {
    const { map, core, door, gate, ask, at } = halls();
    const first = ask(at(28, 10), at(30, 10));
    expect(first).toMatchObject({ result: { state: 'failed', reason: 'unreachable' }, looked: 28 * 28 });
    // The dwarf behind the door walks about.
    for (const to of [at(30, 10), at(31, 12), at(40, 3)]) expect(ask(at(28, 10), to)).toEqual({ ...first, looked: 0 });
    // So is every other tile of its side.
    expect(ask(at(5, 20), at(31, 12))).toEqual({ ...first, looked: 0 });
    // A place on its own side, and somebody the door lets through, are searched for as ever.
    expect(ask(at(28, 10), at(3, 3)).result.state).toBe('ready');
    expect(ask(at(28, 10), at(30, 10), { faction: 'fortress' }).result.state).toBe('ready');
    gate.open = true;
    map.markChunkDirty(door, true, true);
    core.onTickEnd();
    expect(ask(at(28, 10), at(30, 10)).result.state).toBe('ready');
  });

  it('answers in the tick, and with the nodes, of a search each time, however few a tick may have', () => {
    let seed = 11;
    const rand = (n: number): number => { seed = Number((BigInt(seed) * 48271n) % 2147483647n); return seed % n; };
    const [kept, plain] = [halls(), halls()];
    for (let tick = 0; tick < 400; tick += 1) {
      const cores = [kept, plain];
      const asks = rand(4);
      for (let k = 0; k < asks; k += 1) {
        const [from, to] = [kept.at(rand(2) === 0 ? 28 : 1 + rand(28), 10), kept.at(1 + rand(58), 1 + rand(28))];
        for (const h of cores) h.core.pathfinder.requestPath(k, from, to, 'walker', 'combat', {}, BEAST);
      }
      if (rand(20) === 0) for (const h of cores) { h.gate.open = !h.gate.open; h.map.markChunkDirty(h.door, true, true); }
      const budget = [24000, 1500, 784, 300][rand(4)] as number;
      // A game just loaded has no ground kept.
      plain.map.chunkWays.fill(plain.map.wayWrites += 1);
      expect(kept.core.pathfinder.tick(budget)).toBe(plain.core.pathfinder.tick(budget));
      for (const h of cores) h.core.onTickEnd();
      expect(kept.core.pathfinder.saveState()).toEqual(plain.core.pathfinder.saveState());
    }
  });

  it('looks over the same ground from each of its tiles, on random ground of halls, ramps, stairs and doors', () => {
    let seed = 5;
    const rand = (n: number): number => { seed = Number((BigInt(seed) * 48271n) % 2147483647n); return seed % n; };
    let steps = 0;
    for (let round = 0; round < 40; round += 1) {
      const map = solidMap(32, 32, 4);
      for (let z = 0; z < 4; z += 1) {
        for (let k = 0; k < 9; k += 1) { const [x, y] = [rand(26), rand(26)]; fillRect(map, x, y, x + rand(6), y + rand(6), z, rand(4) === 0 ? TileKind.Open : TileKind.Floor); }
        for (let k = 0; k < 30; k += 1) map.setKind(map.index(rand(32), rand(32), z), [TileKind.Ramp, TileKind.StairsUpDown, TileKind.StairsUp, TileKind.StairsDown, TileKind.Boulder][rand(5)] as TileKind, 1);
      }
      for (let k = 0; k < 60; k += 1) { const t = rand(map.tileCount - 1024); if (map.kindAt(t) === TileKind.Ramp) map.setKind(t + 1024, TileKind.Open, 0); }
      const [doors, hatches] = [new Set<TileIndex>(), new Set<TileIndex>()];
      for (let k = 0; k < 80; k += 1) { doors.add(rand(map.tileCount)); hatches.add(rand(map.tileCount)); }
      const { graph } = new PathingCore(map, { blocksMovementAt: (i, _cls, faction) => faction !== undefined && doors.has(i), lockedHatchAt: (i) => hatches.has(i) });
      for (const cls of ['walker', 'large', 'small'] as const) for (let t = 0; t < map.tileCount; t += 1) {
        if (!graph.passable(t, cls, BEAST)) continue;
        graph.forEachEdge(t, cls, (to) => { steps += 1; if (!graph.hasEdge(to, t, cls, BEAST)) throw new Error(`${cls}: ${t} to ${to} leads one way`); }, BEAST);
      }
    }
    expect(steps).toBeGreaterThan(100_000);
  });
});
