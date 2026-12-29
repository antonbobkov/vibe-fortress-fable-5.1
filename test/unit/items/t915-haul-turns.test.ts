/**
 * T-915: an open haul that nobody takes does not hold its stockpile slot for good (13 § Stockpiles, a waiting haul's
 * turn). After `HAUL_TURN_TICKS` untaken it gives its slot to the next good waiting for room there, in item id order
 * after its own good and round again, and its own good waits for its next turn; a haul the player raised keeps its
 * slot, and with no good waiting the haul keeps it too.
 */

import { describe, expect, it } from 'vitest';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { HAUL_TURN_TICKS } from '@systems/items/constants';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

function sys(w: TestWorld): ItemsSystem {
  return w.game.world.scheduler.byId('13') as unknown as ItemsSystem;
}

/** A one-tile weapons stockpile and bolts of different woods (no stack joins another) far from it; no dwarf takes a haul. */
function setup(seed: string, bolts: number): { w: TestWorld; ids: number[]; tile: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const tile = w.index(10, 10, Z);
  const sp = w.zone('stockpile', [tile]);
  expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: sp, filter: 'weapons_and_armor' } as never).ok).toBe(true);
  const woods = ['oak', 'pine', 'birch', 'willow'];
  const ids = Array.from({ length: bolts }, (_, i) => w.spawnItem('bolt', woods[i] as string, w.index(20 + 2 * i, 14, Z), 5));
  w.step(20);
  return { w, ids, tile };
}

function haul(w: TestWorld, id: number): { id: number; priority: number; workTile: unknown } | undefined {
  return w.readers.of<JobsReader>('11').byKey(`haul:${id}`);
}

describe('T-915 a haul nobody takes gives its slot to the next good waiting for room', () => {
  it('the goods waiting for the one tile take turns at it, a turn each', () => {
    const { w, ids, tile } = setup('t915-turns', 3);
    const items = w.readers.of<ItemsReader>('13');
    const [a, b, c] = ids as [number, number, number];
    // The first bolt holds the one tile; the others have no home.
    expect(haul(w, a)?.workTile).toBe(tile);
    expect(items.haulState(b)).toBe('full');
    expect(items.haulState(c)).toBe('full');
    // A turn later the tile has gone to the next bolt in id order, and the first waits.
    w.step(HAUL_TURN_TICKS);
    expect(haul(w, a)).toBeUndefined();
    expect(items.haulState(a)).toBe('full');
    expect(haul(w, b)?.workTile).toBe(tile);
    expect(items.haulState(c)).toBe('full');
    // Then to the one after it, and round again to the first.
    w.step(HAUL_TURN_TICKS);
    expect(haul(w, c)?.workTile).toBe(tile);
    expect(items.haulState(b)).toBe('full');
    w.step(HAUL_TURN_TICKS);
    expect(haul(w, a)?.workTile).toBe(tile);
    expect(items.haulState(c)).toBe('full');
    expect(sys(w).hauling.noHome).toEqual([b, c].sort((x, y) => x - y));
  });

  it('a haul whose turn is up keeps its slot while no other good waits for room there', () => {
    const { w, ids, tile } = setup('t915-alone', 1);
    const job = haul(w, ids[0] as number);
    expect(job?.workTile).toBe(tile);
    w.step(2 * HAUL_TURN_TICKS);
    expect(haul(w, ids[0] as number)?.id).toBe(job?.id);
  });

  it('a haul the player raised above its stockpile priority keeps its slot', () => {
    const { w, ids, tile } = setup('t915-raised', 2);
    const items = w.readers.of<ItemsReader>('13');
    const job = haul(w, ids[0] as number);
    expect(job?.workTile).toBe(tile);
    // Raised as the player's SetJobPriority raises it (the haul is blocked here, with no dwarf to take it).
    w.game.world.services.jobs.setPriority?.(job?.id as number, 4);
    expect(haul(w, ids[0] as number)?.priority).toBe(4);
    w.step(2 * HAUL_TURN_TICKS);
    expect(haul(w, ids[0] as number)?.id).toBe(job?.id);
    expect(items.haulState(ids[1] as number)).toBe('full');
  });

  it('a turn reads a full stockpile once, however many goods wait (a large new stockpile in an old hall: 0.4 s a tick)', () => {
    const w = new TestWorld({ seed: 't915-reads', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const tiles = Array.from({ length: 30 }, (_, i) => w.index(10 + (i % 10), 10 + Math.floor(i / 10), Z));
    const sp = w.zone('stockpile', tiles);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: sp, filter: 'weapons_and_armor' } as never).ok).toBe(true);
    // Full, with one stack that the bolts far off may join: their haul holds no tile that a helm could lie on.
    w.spawnItem('bolt', 'oak', tiles[0] as number, 5);
    for (const t of tiles.slice(1)) w.spawnItem('shield', 'oak', t);
    const bolts = w.spawnItem('bolt', 'oak', w.index(30, 14, Z), 5);
    for (let k = 0; k < 40; k += 1) w.spawnItem('helm', 'iron', w.index(30 + (k % 10), 20 + Math.floor(k / 10), Z));
    w.step(20);
    const job = haul(w, bolts);
    expect(job?.workTile).toBe(tiles[0]);
    const host = sys(w).stockpiles.host as { itemsOn(t: number): readonly number[] };
    const inner = host.itemsOn.bind(host);
    let reads = 0;
    let most = 0;
    host.itemsOn = (t) => { reads += 1; return inner(t); };
    for (let k = 0; k < HAUL_TURN_TICKS + 20; k += 1) { reads = 0; w.step(1); most = Math.max(most, reads); }
    // Its turn came: no helm could take the slot, and it is asked for again.
    expect(w.events('JobCancelled').some((e) => e['jobId'] === job?.id && e['reason'] === 'waited')).toBe(true);
    expect(most).toBeLessThan(10 * tiles.length);
  });
});
