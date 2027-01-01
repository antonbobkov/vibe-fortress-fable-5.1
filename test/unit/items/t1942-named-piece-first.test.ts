/**
 * T-1942, 13 § Artifacts, A named piece first: an artifact that waits for a home takes the first place that takes it,
 * before every older good; and one that waits for room a day is told of once.
 */
import { describe, expect, it } from 'vitest';
import type { ArtifactDesign } from '@core/artifacts';
import { TICKS_PER_DAY } from '@core/constants';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import { HAUL_TURN_TICKS } from '@systems/items/constants';
import type { JobsReader } from '@systems/jobs';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const Z = 32;
const GRUBDELVE: ArtifactDesign = { type: 'short_sword', material: 'steel', traits: ['killer'], name: 'Grubdelve' };

/** Forty pieces of leather lie about, then a named sword; no stockpile yet, and no dwarf. */
function field(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const items = w.readers.of<ItemsReader>('13');
  const core = (w.game.world.scheduler.byId('13') as ItemsSystem).core;
  const leather = Array.from({ length: 40 }, (_, i) => w.spawnItem('breastplate', 'leather', w.index(20 + (i % 10), 14 + Math.floor(i / 10), Z)));
  const named = core.layArtifact(GRUBDELVE, 3, w.index(40, 14, Z), { road: 'captain', from: 'a goblin captain', how: 'taken' });
  const stockpile = (tiles: number[]): void => {
    const id = w.zone('stockpile', tiles);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: id, filter: 'weapons_and_armor' } as never).ok).toBe(true);
  };
  return { w, items, leather, named, stockpile, haul: (id: number) => w.readers.of<JobsReader>('11').byKey(`haul:${id}`) };
}

describe('T-1942 a named piece first', () => {
  it('among forty pieces of leather that wait, it gets the first stockpile with room', () => {
    const f = field('t1942-first');
    f.w.step(20);
    expect(f.items.haulState(f.named)).toBe('no_stockpile');
    const tile = f.w.index(10, 10, Z);
    f.stockpile([tile]);
    f.w.step(20);
    expect(f.haul(f.named)?.workTile).toBe(tile);
    expect(f.leather.filter((id) => f.haul(id) !== undefined)).toEqual([]);
  });

  it('a place that frees in a full stockpile goes to it at the next turn', () => {
    const f = field('t1942-turn');
    const core = (f.w.game.world.scheduler.byId('13') as ItemsSystem).core;
    const tile = f.w.index(10, 10, Z);
    f.stockpile([tile]);
    f.w.step(20);
    // It holds the one place; another named piece comes, and waits, before the forty.
    const second = core.layArtifact({ ...GRUBDELVE, name: 'Mirebrow' }, 3, f.w.index(41, 14, Z), { road: 'captain', from: 'a goblin captain', how: 'taken' });
    f.w.step(20);
    expect(f.items.haulState(second)).toBe('full');
    f.w.step(HAUL_TURN_TICKS);
    expect(f.haul(second)?.workTile).toBe(tile);
  });

  it('once it has a place it keeps it, however long no worker comes', () => {
    const f = field('t1942-keeps');
    const tile = f.w.index(10, 10, Z);
    f.stockpile([tile]);
    f.w.step(20);
    const haul = f.haul(f.named)?.id;
    expect(haul).toBeDefined();
    for (let day = 0; day < 3; day += 1) {
      f.w.step(HAUL_TURN_TICKS);
      expect(f.haul(f.named)?.id).toBe(haul);
    }
  });

  it('one that waits for room is told of a day later, once; one with a home never is', () => {
    const f = field('t1942-line');
    const core = (f.w.game.world.scheduler.byId('13') as ItemsSystem).core;
    const log = new AnnouncementLog(strings, f.w.game.registry);
    const told: string[] = [];
    const day = (): string | undefined => log.namedWaitNote(f.w.readers, told, f.w.readers.calendar.tick)?.line.text;
    // A piece of leather holds the one place, so the named piece waits.
    const tile = f.w.index(10, 10, Z);
    core.dropAt(f.leather[0] as number, tile);
    f.stockpile([tile]);
    f.w.step(20);
    expect(f.items.haulState(f.named)).toBe('full');
    expect(day(), 'the first day it waits').toBeUndefined();
    f.w.step(TICKS_PER_DAY);
    expect(day()).toBe('Grubdelve lies at (40,14,z32): no stockpile has room for it. Lay out another [z].');
    f.w.step(TICKS_PER_DAY);
    expect(day(), 'once').toBeUndefined();
    expect(told).toEqual([`named_told:${f.named}`]);
    // Another that has a home: nothing.
    f.stockpile([f.w.index(12, 10, Z)]);
    f.w.step(20);
    expect(f.items.haulState(f.named)).toBe('job');
    expect(day()).toBeUndefined();
  });
});
