/**
 * T-1641 (play-test 42): five kinds of small line pushed the great ones off the three on the screen.
 * An idle workshop names the order it has nothing for, once a season; miasma with no source in sight is
 * one line a day; the advice against rot looks at the refuse stockpiles there are; a stockpile is full
 * when things lie on its tiles; and wild animals are told by the first of a kind, then as a herd.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId, TileIndex } from '@core/types';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { pileFull } from '@ui/small-lines';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const SEASON = DAYS_PER_SEASON * TICKS_PER_DAY;

function setup(seed: string, history: ConstructorParameters<typeof AnnouncementLog>[2] = {}) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let y = 9; y <= 32; y += 1) for (let x = 9; x <= 32; x += 1) w.discover(w.index(x, y, Z));
  const log = new AnnouncementLog(strings, w.game.registry, history);
  log.register(w.game.world.registrations.announcements);
  const tell = (event: Record<string, unknown>, tick: number) => log.announce(event as unknown as GameEvent, w.readers, tick);
  const texts = (): string[] => log.lines.map((l) => lineText(l, strings));
  const rot = (tile: TileIndex, material: string, n: number): void => {
    const id = w.spawnItem('raw_meat', material, tile, n);
    w.game.world.entities.add(id, C.Item, { ...w.game.world.entities.get(id, C.Item)!, rotStage: 2 });
  };
  const pile = (tiles: readonly TileIndex[], filter: string): EntityId => {
    const id = w.zone('stockpile', [...tiles]);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: id, filter })).toMatchObject({ ok: true });
    return id;
  };
  return { w, log, tell, texts, rot, pile };
}

describe('T-1641 an idle workshop', () => {
  it('names the order its missing input holds up, once a season for each', () => {
    const { w, tell, texts } = setup('t1641-idle');
    const shop = w.build('carpenter', w.index(20, 20, Z));
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: 'make_door_wood', mode: 'once', count: 5 } })).toMatchObject({ ok: true });
    const idle = { type: 'WorkshopBlocked', workshopId: shop, reason: 'missing_input', input: 'log' };
    expect(tell(idle, 100)?.line.text).toBe("Carpenter's workshop #1 is idle: no log for its door order.");
    expect(tell(idle, 100 + 3 * TICKS_PER_DAY)).toBeNull();
    // Another thing missing is another line; the next season tells each again.
    expect(tell({ ...idle, input: 'nail' }, 100 + 4 * TICKS_PER_DAY)).not.toBeNull();
    expect(tell(idle, 100 + SEASON)).not.toBeNull();
    expect(texts()).toHaveLength(3);
  });
});

describe('T-1641 miasma', () => {
  it('with no source in sight is one line a day that grows with the places it has come to', () => {
    const { w, log, tell, texts, pile } = setup('t1641-places');
    pile([w.index(10, 10, Z)], 'food');
    pile([w.index(30, 10, Z)], 'wood');
    const spread = (x: number, y: number, tick: number) => tell({ type: 'MiasmaSpread', tiles: [w.index(x, y, Z)] }, tick);
    expect(spread(10, 10, 100)?.folded).toBeUndefined();
    // No second flash.
    expect(spread(30, 10, 200)?.folded).toBe(true);
    expect(spread(20, 20, 300)?.folded).toBe(true);
    expect(spread(10, 10, 400)).toBeNull();
    expect(texts()).toEqual(['! Miasma has come to Stockpile #1 (Food), Stockpile #2 (Wood) and the open.']);
    expect(spread(20, 20, 100 + TICKS_PER_DAY)).not.toBeNull();
    expect(texts()).toEqual(['! Miasma has come to the open. (2 days)']);
    expect(log.lines[0]?.severity).toBe('alert');
  });

  it('advises a refuse stockpile only where there is none with room, and a larger one where it is full', () => {
    const { w, tell, texts, rot, pile } = setup('t1641-advice', { miasmaAdvised: false });
    for (let k = 0; k < 40; k += 1) w.spawnDwarf({ at: w.index(40, 40, Z) });
    const spread = (x: number, tick: number) => tell({ type: 'MiasmaSpread', tiles: [w.index(x, 10, Z)] }, tick);
    pile([w.index(10, 10, Z)], 'food');
    const refuse = w.index(30, 30, Z);
    pile([refuse], 'refuse');
    rot(w.index(10, 10, Z), 'boar_meat', 3);
    // Room in the refuse stockpile: nothing to advise.
    spread(10, 100);
    expect(texts()).toEqual(['! Miasma spreads from 3 rotten boar meat in Stockpile #1 (Food).']);
    // It is full.
    rot(refuse, 'deer_meat', 1);
    spread(10, 100 + TICKS_PER_DAY);
    expect(texts()).toEqual(['! Miasma spreads from 3 rotten boar meat in Stockpile #1 (Food). Stockpile #2 (Refuse) is full: make it larger. (2 days)']);
  });
});

describe('T-1641 a stockpile', () => {
  it('is told full when things lie on its tiles, not while a hauler is on his way', () => {
    const { w, tell, texts, pile } = setup('t1641-full');
    const tiles = [w.index(20, 20, Z), w.index(21, 20, Z)];
    const id = pile(tiles, 'stone');
    w.spawnItem('raw_stone', 'granite', tiles[0]!, 1);
    const items = w.readers.of<{ freeSlots(id: EntityId): number }>('13');
    const free = items.freeSlots;
    items.freeSlots = () => 0;
    expect(pileFull(w.readers, id)).toBe('coming');
    expect(tell({ type: 'StockpileFull', id }, 100)).toBeNull();
    tell({ type: 'HourPassed', hour: 1 }, 150);
    expect(texts()).toEqual([]);
    w.spawnItem('raw_stone', 'granite', tiles[1]!, 1);
    items.freeSlots = free;
    expect(pileFull(w.readers, id)).toBe('lies');
    tell({ type: 'HourPassed', hour: 2 }, 200);
    expect(texts()).toEqual(['Stockpile #1 (Stone) is full.']);
  });
});

describe('T-1641 wild animals', () => {
  it('are told by the first of each kind, then only as a herd, once a season', () => {
    const { tell, texts } = setup('t1641-animals');
    const come = (species: string, n: number, tick: number): void => { for (let k = 0; k < n; k += 1) tell({ type: 'AnimalSpawned', id: 0, species }, tick); };
    come('rabbit', 6, 100);
    come('deer', 1, 200);
    come('rabbit', 8, 300);
    come('deer', 3, 400);
    expect(texts()).toEqual(['6 rabbits have arrived.', 'A deer has arrived.']);
    come('deer', 5, 500);
    come('deer', 5, 600);
    expect(texts().slice(2)).toEqual(['5 deer have arrived.']);
    // A danger is an alert each time.
    come('wolf', 1, 700);
    expect(tell({ type: 'AnimalSpawned', id: 0, species: 'wolf' }, 5000)?.severity).toBe('alert');
  });

  it('that got away from a hunter are told once a kind', () => {
    const { w, tell, texts } = setup('t1641-hunt');
    const hunter = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Gorm Golddelve' });
    const species = (id: string): number => w.game.registry.table('creatures').index(id);
    const away = (id: string, tick: number) => tell({ type: 'HuntAbandoned', hunterId: hunter, targetId: 9999, reason: 'escaped', species: species(id) }, tick);
    away('deer', 100);
    away('deer', 5000);
    away('rabbit', 6000);
    expect(texts()).toEqual(['The deer got away from Gorm Golddelve.', 'The rabbit got away from Gorm Golddelve.']);
    expect(away('bear', 7000)).not.toBeNull();
    expect(away('bear', 12000)).not.toBeNull();
  });
});
