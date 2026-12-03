import { describe, expect, it } from 'vitest';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

/**
 * T-868: in `three-years-p2-5` (shift 0) four hauls into a bin kept their reservations and their work tile
 * after the bin's tile left its stockpile and the bin was hauled to another one. Each would have walked to
 * where the bin had lain and left its item on the ground there. 13 § Stockpiles: a haul into a container is
 * cancelled with `target_invalid`, claimed or not, as soon as the container no longer lies where the haul would
 * fill it (its work tile, on the haul's stockpile, unreserved); the item finds a slot again, in the same
 * container at its new tile when that is still the best one. 13 judges this on its own tick, every 10 ticks.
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

function cancelled(w: TestWorld, jobId: number | undefined): boolean {
  return w.events('JobCancelled').some((e) => e['jobId'] === jobId && e['reason'] === 'target_invalid');
}

describe('T-868 a haul into a container that moves', () => {
  it('follows the container to its new tile on the same stockpile', () => {
    const { w, binTile, other, bin, bar, system } = setup('t868-same');
    w.step(2);
    const job = haulOf(w, bar);
    expect(job?.data['container']).toBe(bin);
    expect(job?.workTile).toBe(binTile);
    // The bin is moved to the stockpile's other tile.
    w.items.dropAt(bin, other);
    w.step(10);
    expect(cancelled(w, job?.id), 'the haul bound for the old tile is given back').toBe(true);
    const next = haulOf(w, bar);
    expect(next?.data['container'], 'the bar is bound for the same bin').toBe(bin);
    expect(next?.workTile, 'at the tile the bin lies on now').toBe(other);
    expect(system.stockpiles.reservations.get(`c${bin}:${bar}`)).toBe(next?.id);
  });

  it('is given back when the container\'s tile leaves the stockpile', () => {
    const { w, binTile, other, pile, bin, bar, system } = setup('t868-left');
    w.step(2);
    const job = haulOf(w, bar);
    expect(job?.workTile).toBe(binTile);
    expect(w.game.world.applyCommand({ type: 'ResizeZone', zoneId: pile, tiles: [other] }).ok).toBe(true);
    w.step(10);
    expect(cancelled(w, job?.id)).toBe(true);
    const next = haulOf(w, bar);
    expect(next?.workTile, 'no haul walks to the tile the stockpile left').not.toBe(binTile);
    expect(system.stockpiles.reservations.get(`c${bin}:${bar}`), 'no reservation is held against the bin').toBe(undefined);
  });

  it('is given back when the container is carried off or set down on another stockpile', () => {
    const { w, binTile, bin, bar, system } = setup('t868-away');
    const away = w.index(30, 40, Z);
    const far = w.zone('stockpile', [away]);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: far, filter: 'everything' }).ok).toBe(true);
    w.step(2);
    const job = haulOf(w, bar);
    expect(job?.workTile).toBe(binTile);
    // Picked up: nobody can fill it where it lay.
    const carrier = w.spawnDwarf({ at: binTile });
    w.items.attachToCarrier(bin, carrier);
    w.step(10);
    expect(cancelled(w, job?.id)).toBe(true);
    expect(system.stockpiles.reservations.has(`c${bin}:${bar}`)).toBe(false);
    // Set down on the other stockpile: the bar finds a slot again (the nearer stockpile's empty tile, loose).
    w.items.dropAt(bin, away);
    w.step(10);
    const next = haulOf(w, bar);
    expect(next).toBeDefined();
    expect(next?.id).not.toBe(job?.id);
    if (next?.data['container'] === bin) expect(next.workTile).toBe(away);
    else expect(next?.data['container']).toBe(0);
  });

  it('a claimed haul is given back too, and the bar still reaches the bin', () => {
    const { w, binTile, other, bin, bar, system } = setup('t868-claimed');
    w.spawnDwarf({ at: w.index(45, 40, Z) });
    w.until((tw) => {
      const j = haulOf(tw, bar);
      return j !== undefined && j.state !== 'open' && j.state !== 'blocked';
    }, 400);
    const job = haulOf(w, bar);
    expect(job?.state).not.toBe('open');
    expect(job?.workTile).toBe(binTile);
    w.items.dropAt(bin, other);
    w.step(10);
    expect(cancelled(w, job?.id), 'the claimed haul is cancelled').toBe(true);
    const items = w.readers.of<ItemsReader>('13');
    w.until(() => system.core.get(bar)?.containerId === bin, 3000);
    expect(system.core.get(bar)?.containerId, 'the bar ends in the bin at its new tile').toBe(bin);
    expect(items.tileOf(bin)).toBe(other);
    expect(w.events('JobCancelled').filter((e) => e['reason'] === 'target_invalid' && e['target'] === bar).length).toBe(1);
  });

  it('a haul into a container that has not moved is kept', () => {
    const { w, binTile, bin, bar } = setup('t868-kept');
    w.step(2);
    const job = haulOf(w, bar);
    expect(job?.data['container']).toBe(bin);
    w.step(20);
    expect(haulOf(w, bar)?.id).toBe(job?.id);
    expect(haulOf(w, bar)?.workTile).toBe(binTile);
  });
});
