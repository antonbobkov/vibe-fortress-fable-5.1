/**
 * T-1542, 13 § Stockpiles, The strongroom: a stockpile that takes only artifacts draws them to it while it has
 * room and can be reached, from the ground, from other stockpiles and out of their bins, and never to and fro.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';

const DAY = 1_200;

function hall(seed: string, strongTiles = 3) {
  const w = new TestWorld({ seed: `t1542-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.spawnDwarf({ at: w.index(20, 20, Z) });
  const row = (x: number, y: number, n: number) => Array.from({ length: n }, (_, d) => w.index(x + d, y, Z));
  const apply = (cmd: Record<string, unknown>) => expect(w.game.world.applyCommand(cmd as never), String(cmd['type'])).toEqual({ ok: true });
  const pile = (tiles: number[], artifacts: 'any' | 'only' | 'none' = 'any'): EntityId => {
    const zoneId = w.zone('stockpile', tiles);
    apply({ type: 'SetStockpileFilter', zoneId, filter: 'everything' });
    apply({ type: 'SetStockpileArtifacts', zoneId, artifacts });
    return zoneId;
  };
  const near = pile(row(22, 20, 4));
  const strong = pile(row(40, 20, strongTiles), 'only');
  const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
  let n = 0;
  const relic = (x: number, y = 20): EntityId => core.layArtifact({ type: 'axe', material: 'iron', traits: ['old_edge'], name: `Relic ${++n}` }, 2, w.index(x, y, Z), { road: 'vault', how: 'vault' });
  const reader = w.readers.of<ItemsReader>('13');
  const store = (w.game.world.scheduler.byId('13') as ItemsSystem).stockpiles;
  const at = (id: EntityId): EntityId => store.stockpileAt(reader.tileOf(id));
  /** Hauls started on the item while `ticks` pass. */
  const pickups = (id: EntityId, ticks: number): number => {
    let count = 0;
    let held = false;
    for (let t = 0; t < ticks; t += 1) {
      w.step(1);
      const now = (w.game.world.entities.get(id, C.Item)?.carriedBy ?? 0) !== 0;
      if (now && !held) count += 1;
      held = now;
    }
    return count;
  };
  return { w, row, apply, pile, near, strong, core, relic, at, pickups };
}

describe('T-1542 the strongroom', () => {
  it('draws one from the ground past a nearer stockpile, and one that lies in it when it is made, out of a bin too', () => {
    const f = hall('draws');
    const loose = f.relic(21);
    f.w.until(() => f.at(loose) === f.strong, 3_000);
    expect(f.at(loose)).toBe(f.strong);
    f.apply({ type: 'SetStockpileArtifacts', zoneId: f.strong, artifacts: 'none' });
    f.w.until(() => f.at(loose) === f.near, 3_000);
    expect(f.at(loose)).toBe(f.near);
    const bin = f.w.spawnItem('bin', 'oak', f.w.index(23, 20, Z));
    const axe = f.w.spawnItem('axe', 'iron', f.w.index(24, 20, Z));
    const binned = f.relic(24);
    expect(f.core.putIn(axe, bin) && f.core.putIn(binned, bin)).toBe(true);
    f.w.step(20);
    f.apply({ type: 'SetStockpileArtifacts', zoneId: f.strong, artifacts: 'only' });
    f.w.until(() => f.at(loose) === f.strong && f.at(binned) === f.strong, 4_000);
    expect([f.at(loose), f.at(binned), f.at(axe)]).toEqual([f.strong, f.strong, f.near]);
    expect(f.w.game.world.entities.get(axe, C.Item)?.containerId, 'the plain axe keeps its bin').toBe(bin);
  });

  it('full: the next goes to the nearer stockpile and stays, until the strongroom has room', () => {
    const f = hall('full', 1);
    const first = f.relic(39);
    f.w.until(() => f.at(first) === f.strong, 3_000);
    const second = f.relic(21);
    f.w.until(() => f.at(second) === f.near, 3_000);
    expect([f.at(first), f.at(second)]).toEqual([f.strong, f.near]);
    expect([f.pickups(first, DAY), f.pickups(second, 1)], 'neither is carried about').toEqual([0, 0]);
    f.core.destroy(first, 'melted');
    f.w.until(() => f.at(second) === f.strong, 3_000);
    expect(f.at(second)).toBe(f.strong);
  });

  it('out of reach: the nearer stockpile keeps it, until there is a way', () => {
    const f = hall('shut');
    const ring: number[] = [];
    for (let y = 18; y <= 22; y += 1) for (let x = 38; x <= 44; x += 1) if (y === 18 || y === 22 || x === 38 || x === 44) ring.push(f.w.index(x, y, Z));
    for (const t of ring) f.w.carve(t, TileKind.Wall);
    const relic = f.relic(21);
    f.w.until(() => f.at(relic) === f.near, 3_000);
    expect(f.at(relic)).toBe(f.near);
    expect(f.pickups(relic, 300)).toBe(0);
    f.w.carve(f.w.index(38, 20, Z), TileKind.Floor);
    f.w.until(() => f.at(relic) === f.strong, 3_000);
    expect(f.at(relic)).toBe(f.strong);
  });

  it('out of reach, with nowhere else to go: its haul waits, and is not called off and made again each hour', () => {
    const f = hall('shut-alone');
    f.apply({ type: 'SetStockpileArtifacts', zoneId: f.near, artifacts: 'none' });
    for (let y = 18; y <= 22; y += 1) for (let x = 38; x <= 44; x += 1) if (y === 18 || y === 22 || x === 38 || x === 44) f.w.carve(f.w.index(x, y, Z), TileKind.Wall);
    const relic = f.relic(21);
    f.w.step(DAY);
    const mine = (type: string): number => f.w.events(type as never).filter((e) => (e as unknown as { target?: number }).target === relic).length;
    expect([mine('JobCreated'), mine('JobCancelled')]).toEqual([1, 0]);
    f.w.carve(f.w.index(38, 20, Z), TileKind.Floor);
    f.w.until(() => f.at(relic) === f.strong, 3_000);
    expect(f.at(relic)).toBe(f.strong);
  });

  it('between two strongrooms, or in one that takes only from a linked stockpile, it stays where it is', () => {
    const f = hall('two');
    const relic = f.relic(39);
    f.w.until(() => f.at(relic) === f.strong, 3_000);
    const other = f.pile(f.row(36, 24, 3), 'only');
    f.apply({ type: 'LinkStockpile', zoneId: f.strong, sourceZoneId: f.near, on: true });
    expect(f.pickups(relic, DAY)).toBe(0);
    expect([f.at(relic), f.at(relic) === other]).toEqual([f.strong, false]);
  });
});
