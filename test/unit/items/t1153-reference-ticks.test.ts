/**
 * T-1153: 13 items' hauling reads less in a fortress full of goods without a home, and decides as it did. The tiles
 * out of the way are read once a block in a tick (the hourly sweep of hundreds of goods on a stockpile they do not
 * belong on, with no free tile near), and the stockpiles' scans kept for a pass outlive the pass's own hauls but for the
 * stockpile each haul reserves in.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Designation, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsSystem } from '@systems/items';
import { ASIDE_RADIUS, HAUL_TURN_TICKS } from '@systems/items/constants';
import { Hauling } from '@systems/items/hauling';
import { StockpileStore } from '@systems/items/stockpiles';
import { TestWorld } from '../../scenarios/test-world';
import { rect } from '../../scenarios/m1-helpers';

const Z = 32;

function sys(w: TestWorld): ItemsSystem {
  return w.game.world.scheduler.byId('13') as unknown as ItemsSystem;
}

function apply(w: TestWorld, cmd: Record<string, unknown>): { ok: boolean } {
  return w.game.world.applyCommand(cmd as never) as { ok: boolean };
}

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

/** `asideTile` as it read the map tile by tile, ring by ring (the rule of 13 § Stockpiles, T-677). */
function asideByRings(h: Hauling, map: TestWorld['map'], from: TileIndex): TileIndex {
  const store = h.host.store;
  const x0 = map.xOf(from);
  const y0 = map.yOf(from);
  const z = map.zOf(from);
  for (let r = 1; r <= ASIDE_RADIUS; r += 1) {
    for (let y = y0 - r; y <= y0 + r; y += 1) {
      for (let x = x0 - r; x <= x0 + r; x += 1) {
        if (Math.max(Math.abs(x - x0), Math.abs(y - y0)) !== r || !map.inBounds(x, y, z)) continue;
        const t = map.index(x, y, z);
        if (map.kindAt(t) !== TileKind.Floor || map.designationAt(t) !== Designation.None) continue;
        if (store.stockpileAt(t) !== 0 || h.host.zoneTypeAt(t) !== '' || map.buildingAtTile(t) !== 0) continue;
        if (store.reservations.has(`t${t}`) || store.host.itemsOn(t).length > 0) continue;
        if (!h.host.walkable(t) || !(h.host.sameArea?.(from, t) ?? true)) continue;
        return t;
      }
    }
  }
  return -1;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('T-1153 hauling reads less in a fortress of goods without a home', () => {
  it('the tile out of the way is the one the ring by ring search finds, from every tile around a stockpile', () => {
    const w = world('t1153-aside');
    const map = w.map;
    // A food stockpile with stone on it, a dump beside it, goods lying about, a reserved tile and a wall that splits
    // the ground into two areas reached from different sides.
    const sp = w.zone('stockpile', rect(w, 20, 20, Z, 5, 5));
    apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'food' });
    w.zone('dump', rect(w, 26, 18, Z, 3, 3));
    for (let k = 0; k < 12; k += 1) w.spawnItem('raw_stone', 'granite', w.index(16 + ((k * 7) % 14), 15 + ((k * 5) % 13), Z));
    for (let y = 8; y < 40; y += 1) w.carve(w.index(31, y, Z), TileKind.Wall);
    for (let x = 8; x < 31; x += 1) w.carve(w.index(x, 31, Z), TileKind.Wall);
    w.step(30);
    const h = sys(w).hauling;
    h.host.store.reservations.set(`t${w.index(19, 22, Z)}`, 1);
    let checked = 0;
    for (let y = 12; y < 36; y += 1) {
      for (let x = 12; x < 36; x += 1) {
        const from = w.index(x, y, Z);
        const asked = (h as unknown as { asideTile(t: TileIndex): TileIndex }).asideTile(from);
        expect([x, y, asked]).toEqual([x, y, asideByRings(h, map, from)]);
        checked += 1;
      }
    }
    expect(checked).toBe(24 * 24);
  });

  it('an hourly sweep of goods on a stockpile they do not belong on, with no tile out of the way, reads each tile near once', () => {
    const w = world('t1153-sweep');
    // A food stockpile 41 tiles across with 121 stones in its middle: every tile within ASIDE_RADIUS of a stone is
    // the stockpile's, and no stockpile takes stone.
    const sp = w.zone('stockpile', rect(w, 5, 5, Z, 41, 41));
    apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'food' });
    const stones: EntityId[] = [];
    for (let y = 20; y <= 30; y += 1) for (let x = 20; x <= 30; x += 1) stones.push(w.spawnItem('raw_stone', 'granite', w.index(x, y, Z)));
    w.step(60);
    const h = sys(w).hauling;
    expect(stones.every((id) => h.noHome.includes(id))).toBe(true);
    const reads = vi.spyOn(StockpileStore.prototype, 'stockpileAt');
    // An hour: the sweep returns every stone to the set and the next items tick looks at each again.
    w.step(50);
    expect(stones.every((id) => h.noHome.includes(id))).toBe(true);
    // Ring by ring, each stone read the 624 tiles around it: 75,504 reads, and more for the rest of the hour.
    expect(reads.mock.calls.length).toBeLessThan(20_000);
  });

  it('a pass that makes its hauls scans again only the stockpile each haul reserves in', () => {
    const w = world('t1153-pass');
    // Three stockpiles take stone: the stones go to the nearest, and the pass reads the other two to compare.
    const near = w.zone('stockpile', rect(w, 10, 10, Z, 6, 6));
    const mid = w.zone('stockpile', rect(w, 30, 10, Z, 6, 6));
    const far = w.zone('stockpile', rect(w, 50, 10, Z, 6, 6));
    for (const sp of [near, mid, far]) apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'stone' });
    for (let k = 0; k < 30; k += 1) w.spawnItem('raw_stone', 'granite', w.index(10 + (k % 10), 20 + Math.floor(k / 10), Z));
    const scans = vi.spyOn(StockpileStore.prototype, 'scanTiles');
    const haulsBefore = w.events('JobCreated').length;
    w.step(10);
    const hauls = w.events('JobCreated').length - haulsBefore;
    expect(hauls).toBe(20);
    // Each haul's stockpile is scanned again for the next stone; the other two once each. Rescanning all three after
    // every haul read them about 60 times.
    expect(scans.mock.calls.length).toBeLessThanOrEqual(hauls + 3);
  });

  it('the turns due at one tick read each waiting good once, not once a turn', () => {
    const w = world('t1153-turns');
    // Three one-tile weapons stockpiles, each held by a bolt's haul nobody takes; 500 stones (no stockpile takes
    // stone) and one more bolt wait for a home.
    const piles = [10, 14, 18].map((x) => w.zone('stockpile', [w.index(x, 10, Z)]));
    for (const sp of piles) apply(w, { type: 'SetStockpileFilter', zoneId: sp, filter: 'weapons_and_armor' });
    const bolts = ['oak', 'pine', 'birch'].map((wood, k) => w.spawnItem('bolt', wood, w.index(12 + 4 * k, 14, Z), 5));
    for (let k = 0; k < 500; k += 1) w.spawnItem('raw_stone', 'granite', w.index(30 + (k % 25), 20 + Math.floor(k / 25), Z));
    const last = w.spawnItem('bolt', 'willow', w.index(26, 14, Z), 5);
    w.step(20);
    const h = sys(w).hauling;
    expect(h.noHome).toContain(last);
    expect(h.noHome.length).toBe(501);
    const kinds = vi.spyOn(Hauling.prototype as unknown as { filterKind(...a: unknown[]): number }, 'filterKind');
    const jobs = w.game.world.services.jobs;
    w.step(HAUL_TURN_TICKS);
    // The first turn gave its tile to the last bolt; the other two found no good their stockpile takes.
    expect(jobs.exists(`haul:${last}`)).toBe(true);
    expect(jobs.exists(`haul:${bolts[0] as number}`)).toBe(false);
    expect(jobs.exists(`haul:${bolts[1] as number}`)).toBe(true);
    // A turn at a time, each read the 500 stones: 1,500 reads and more.
    expect(kinds.mock.calls.length).toBeLessThan(1_000);
  });
});
