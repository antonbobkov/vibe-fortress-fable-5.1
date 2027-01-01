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
        const [from, to] = [kept.at(rand(2) === 0 ? 28 : 27, 10), kept.at(1 + rand(58), 1 + rand(28))];
        for (const h of cores) h.core.pathfinder.requestPath(k, from, to, 'walker', 'combat', {}, BEAST);
      }
      if (rand(20) === 0) for (const h of cores) { h.gate.open = !h.gate.open; h.map.markChunkDirty(h.door, true, true); }
      const budget = [24000, 1500, 784, 300][rand(4)] as number;
      // A game just loaded has no ground kept.
      plain.map.wayWrites += 1;
      expect(kept.core.pathfinder.tick(budget)).toBe(plain.core.pathfinder.tick(budget));
      for (const h of cores) h.core.onTickEnd();
      expect(kept.core.pathfinder.saveState()).toEqual(plain.core.pathfinder.saveState());
    }
  });
});
