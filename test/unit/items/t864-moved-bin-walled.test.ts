import { describe, expect, it } from 'vitest';
import type { TileIndex } from '@core/types';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

/**
 * T-864: in `three-years-p2-5` (shift 0) a haul into a bin on a stockpile waited 2,200 ticks blocked
 * `unreachable` (T-176 `job.unreachable-anchor-beside`). Its work tile was the tile the bin lay on when the
 * haul chose it; that tile left the stockpile, and a wall was built on it (the wall set the bin down beside
 * it). Nobody could stand on the work tile any more, but the haul was only cancelled for a tile of a
 * stockpile or a dump. 13 § Stockpiles: a haul or dump job whose work tile no dwarf can stand on any more
 * is cancelled with `target_invalid` wherever that tile lies.
 */
const Z = 32;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  const binTile = w.index(40, 40, Z);
  const other = w.index(41, 40, Z);
  const pile = w.zone('stockpile', [binTile, other]);
  expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'everything' }).ok).toBe(true);
  const bin = w.spawnItem('bin', 'oak', binTile);
  const bar = w.spawnItem('bar', 'copper', w.index(50, 40, Z));
  const system = w.game.world.scheduler.byId('13') as unknown as ItemsSystem;
  return { w, binTile, other, pile, bin, bar, system };
}

function haulOf(w: TestWorld, itemId: number) {
  return w.readers.of<JobsReader>('11').byKey(`haul:${itemId}`);
}

describe('T-864 a haul whose work tile is walled off the stockpile', () => {
  it('is cancelled when a wall goes up on the tile the bin lay on, once that tile has left the stockpile', () => {
    const { w, binTile, other, pile, bin, bar, system } = setup('t864-walled');
    w.step(2);
    const job = haulOf(w, bar);
    expect(job?.data['container']).toBe(bin);
    expect(job?.workTile).toBe(binTile);
    // The player takes the bin's tile out of the stockpile and builds a wall there: the wall sets the bin down beside it.
    expect(w.game.world.applyCommand({ type: 'ResizeZone', zoneId: pile, tiles: [other] }).ok).toBe(true);
    w.build('wall', binTile, 'granite');
    expect(w.readers.of<ItemsReader>('13').tileOf(bin)).not.toBe(binTile);
    w.step(2);
    expect(w.events('JobCancelled').some((e) => e['jobId'] === job?.id && e['reason'] === 'target_invalid')).toBe(true);
    expect(system.stockpiles.reservations.has(`c${bin}:${bar}`)).toBe(false);
    w.step(10);
    expect(haulOf(w, bar)?.workTile, 'no haul waits at the wall').not.toBe(binTile);
    expect(w.readers.of<ItemsReader>('13').haulState(bar), 'the bar is back among the items that want a home').not.toBe('none');
  });

  it('a haul set aside to a tile in no zone is cancelled when a wall goes up there', () => {
    const w = new TestWorld({ seed: 't864-aside', world: 'flat-test', embark: 'none' });
    const tile: TileIndex = w.index(40, 40, Z);
    const pile = w.zone('stockpile', [tile]);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'wood' }).ok).toBe(true);
    // A bar on a wood stockpile, and no stockpile for bars: it is set aside to a tile in no zone (T-677).
    const bar = w.spawnItem('bar', 'copper', tile);
    w.step(2);
    const job = haulOf(w, bar);
    expect(job?.data['aside']).toBe(pile);
    const dest = job?.workTile as TileIndex;
    expect(typeof dest).toBe('number');
    w.build('wall', dest, 'granite');
    w.step(2);
    expect(w.events('JobCancelled').some((e) => e['jobId'] === job?.id && e['reason'] === 'target_invalid')).toBe(true);
  });
});
