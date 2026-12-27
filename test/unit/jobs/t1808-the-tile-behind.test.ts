/**
 * T-1808: whoever digs a tile is asked first for the tile behind it, and far from the hall he digs on before he goes
 * home for a chair (`11` § Assignment, *The tile behind*); and the game says how far a tile is (`panels.md` § Jobs, *Far to dig*).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { Command } from '@core/commands';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { designationWait } from '@ui/job-wait';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

/** Three miners at the hall, and rock with its face at `x`, where a tunnel of `n` tiles is to go. */
function hall(seed: string, x: number, n: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const zone: TileIndex[] = [];
  for (let i = 0; i < 25; i += 1) zone.push(w.index(8 + (i % 5), 38 + Math.floor(i / 5), Z));
  w.build('hearth', w.index(10, 38, Z), 'granite');
  w.zone('hearth_hall', zone);
  for (let k = 0; k <= n; k += 1) for (let y = 37; y <= 43; y += 1) w.carve(w.index(x + k, y, Z), TileKind.Wall);
  const miners = [0, 1, 2].map((k) => {
    const id = w.spawnDwarf({ at: w.index(9 + k, 40, Z), skills: { mining: 5 } });
    w.setLabor(id, 'mining');
    w.spawnItem('pick', 'iron', w.index(9 + k, 41, Z));
    return id;
  });
  const tiles = Array.from({ length: n }, (_, k) => w.index(x + k, 40, Z));
  expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles, priority: 5 })).toEqual({ ok: true });
  return { w, miners, tiles };
}

/** Who dug each tile, in turn, until all are dug. */
function diggers(w: TestWorld, tiles: readonly TileIndex[], each: () => void = () => undefined): EntityId[] {
  const jobs = w.readers.of<JobsReader>('11');
  const out: EntityId[] = [];
  let at: EntityId = 0;
  w.until(() => {
    const tile = tiles[out.length] as TileIndex;
    if (w.readers.map.kindAt(tile) !== TileKind.Wall) out.push(at);
    at = jobs.byKey(`dig:${tiles[out.length] ?? -1}`)?.workerId ?? 0;
    each();
    return out.length === tiles.length;
  }, 4 * TICKS_PER_DAY);
  return out;
}

describe('T-1808 the tile behind', () => {
  it('goes to him who dug the one before it, though others stand idle', () => {
    const { w, tiles } = hall('t1808-near', 20, 5);
    const who = diggers(w, tiles);
    expect(who).toHaveLength(5);
    expect(new Set(who).size).toBe(1);
  });

  it('far from the hall he digs on before he goes home for a chair, and near it he goes', () => {
    /** How many of the five tiles are dug when he who dug the first sets out for the hall. */
    const dugBefore = (x: number): number => {
      const { w, tiles } = hall(`t1808-far-${x}`, x, 5);
      let digger: EntityId = 0;
      let dug = -1;
      const done = diggers(w, tiles, () => {
        const n = tiles.filter((t) => w.readers.map.kindAt(t) !== TileKind.Wall).length;
        if (n === 0) digger = w.readers.of<JobsReader>('11').byKey(`dig:${tiles[0]}`)?.workerId ?? digger;
        else w.setNeed(digger, 'comfort', 80);
        if (dug < 0 && w.readers.entities.get(digger, C.Brain)?.activity === 'comfort') dug = n;
      });
      return dug < 0 ? done.length : dug;
    };
    expect(dugBefore(80)).toBe(5);
    expect(dugBefore(30)).toBe(1);
  });

  it('under the Hearth alert the tile says that its diggers are in shelter, one who sleeps there too, and not how far it is', () => {
    const { w, miners, tiles } = hall('t1808-alert', 80, 2);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' } as unknown as Command).ok).toBe(true);
    w.setNeed(miners[0] as EntityId, 'rest', 90);
    w.step(TICKS_PER_DAY + 10);
    const said = designationWait({ readers: w.readers, registry: w.game.registry, strings }, tiles[0] as TileIndex);
    expect(said).toBe('Nobody takes it: all 3 dwarves with the mining labor are in shelter under the Hearth alert. It waits until the alert is lowered [m].');
  });

  it('T-1806: a soldier on the way to a far post does not turn back on it for a talk or a seat', () => {
    const turns = (x: number): boolean => {
      const { w, miners } = hall(`t1806-post-${x}`, 88, 1);
      const id = miners[0] as EntityId;
      expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Watch', leaderId: id, memberIds: [id] } as unknown as Command).ok).toBe(true);
      const squadId = w.game.world.entities.with(C.Squad).at(-1) as EntityId;
      expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' } as unknown as Command).ok).toBe(true);
      expect(w.game.world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'station', tile: w.index(86, 45, Z) } } as unknown as Command).ok).toBe(true);
      const walked = w.until(() => (w.readers.entities.get(id, C.Position)?.x ?? 0) >= x, TICKS_PER_DAY);
      expect(walked).toBeLessThan(TICKS_PER_DAY);
      w.setNeed(id, 'comfort', 60);
      w.step(60);
      return w.readers.entities.get(id, C.Brain)?.activity === 'comfort';
    };
    expect(turns(75)).toBe(false);
    expect(turns(30)).toBe(true);
  });

  it('Look says how far a tile is that has waited a day, and what would keep its diggers there', () => {
    const { w, tiles, miners } = hall('t1808-look', 80, 2);
    const ctx = { readers: w.readers, registry: w.game.registry, strings };
    expect(designationWait(ctx, tiles[0] as TileIndex)).toBe('');
    for (const id of miners) w.setLabor(id, 'mining', false);
    w.step(TICKS_PER_DAY + 1);
    w.setLabor(miners[0] as EntityId, 'mining');
    w.until(() => w.readers.of<JobsReader>('11').byKey(`dig:${tiles[0]}`)?.state !== 'blocked', TICKS_PER_DAY);
    expect(designationWait(ctx, tiles[0] as TileIndex)).toMatch(/^It is some \d+ hours' walk from the hall\. A barrel of drink, beds and a table with chairs near it would keep the diggers below\.$/);
  });
});
