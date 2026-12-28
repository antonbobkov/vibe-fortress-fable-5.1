/**
 * T-1774 (10 § The Thane's whim, A missed wish and The order; 12 § Work orders, For the Thane's wish): a
 * missed wish comes back only when it is nearer, and the best craftsman alone may be set to it until a fine
 * piece is made.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { DwarvesReader } from '@systems/dwarves';
import type { HallMoment } from '@systems/legend';
import { whimFacts, whimNear, whimNearer, whimRows, whimsToDraw } from '@systems/dwarves/whims';
import type { WorkshopsReader } from '@systems/workshops';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { whimOrder } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const Z = FLAT_TEST_SURFACE_Z - 6;
const FINE = 'whim_fine_furniture';

/** Summer of Year 2, a dining hall, a mason's workshop with stone, a Thane, a mason of level 6 and one who is learning. */
function hall(seed: string, startTick = 140 * TICKS_PER_DAY): { w: TestWorld; thane: number; best: number; shop: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
  w.digRoom(10, 10, Z, 14, 8);
  for (let y = 9; y <= 18; y += 1) for (let x = 9; x <= 24; x += 1) w.discover(w.index(x, y, Z));
  const thane = w.spawnDwarf({ at: w.index(12, 16, Z), name: 'Ketil Ironvein' });
  w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' });
  const best = w.spawnDwarf({ at: w.index(13, 16, Z), name: 'Hrolf Runebrook', skills: { masonry: 6 } });
  w.spawnDwarf({ at: w.index(14, 16, Z), skills: { masonry: 2 } });
  const shop = w.build('mason', w.index(18, 12, Z), 'granite');
  w.spawnItem('raw_stone', 'granite', w.index(12, 12, Z), 40);
  w.step(3);
  return { w, thane, best, shop };
}

describe('T-1774 a missed wish', () => {
  it('comes back when the best mason has risen, a piece is had or a caravan sells one, and not before', () => {
    const { w, thane, best } = hall('t1774-near');
    const row = whimRows(w.game.registry).find((r) => r.id === FINE)!;
    const facts = whimFacts(w.readers.of<DwarvesReader>('10'), w.game.world.entities);
    const nearer = (before: number): boolean => whimNearer(w.readers, w.game.registry, row, facts, thane, before, (id) => w.game.world.entities.get(id, C.Item));
    const missed = whimNear(w.readers, w.game.registry, row, facts, thane);
    expect(missed).toBe(6);
    expect(nearer(missed)).toBe(false);
    const draw = (stuck: readonly string[]): string[] => whimsToDraw(w.readers, w.game.registry, facts, thane, { winter: false, first: false }, { id: null, missed: false }, new Set(), new Set(stuck)).map((r) => r.id);
    expect(draw([])).toContain(FINE);
    expect(draw([FINE])).not.toContain(FINE);

    const table = w.spawnItem('table', 'granite', w.index(12, 13, Z), 1, 2);
    expect(nearer(missed)).toBe(true);
    w.game.world.entities.destroy(table);
    const skills = w.game.world.entities.get(best, C.Skills)!;
    const level = skills.level.slice();
    level[w.game.registry.table('skills').index('masonry')] = 7;
    w.game.world.entities.add(best, C.Skills, { ...skills, level });
    expect(nearer(missed)).toBe(true);
  });

  it('the season has none when that is all there is to wish for, and the Thane says so', () => {
    const { w } = hall('t1774-none', (112 + 2 * DAYS_PER_SEASON) * TICKS_PER_DAY - 5);
    // The mason could make a statue too, but that was missed before it.
    (w.dwarves as unknown as { missedWishes: [string, number, number][] }).missedWishes = [['whim_statue_hall', w.tick, 0]];
    w.dwarves.whim = { id: FINE, setTick: w.tick - 20 * TICKS_PER_DAY };
    w.step(10);
    expect(w.dwarves.serialize().missedWishes).toEqual([['whim_statue_hall', expect.any(Number), 0], [FINE, expect.any(Number), 6]]);
    w.newSeason(3);
    w.step(1);
    const none = w.events('WhimNone');
    expect(w.events('WhimSet')).toEqual([]);
    expect(none).toMatchObject([{ whimId: FINE }]);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(lineText(log.announce(none[0]!, w.readers, w.tick)!.line, strings).replace(/\u00a0/g, ' ')).toBe('The Thane has no wish this season: a fine table and chair in the dining hall is no nearer than last time. A better mason, or a caravan with one to sell, would bring it back.');
  });
});

describe('T-1774 the order for it', () => {
  it('goes to the best mason alone, and is done with a fine piece only', () => {
    const { w, best, shop } = hall('t1774-order');
    w.dwarves.whim = { id: FINE, setTick: w.tick };
    const order = whimOrder(w.game.registry, FINE, w.readers)!;
    expect(order).toMatchObject({ dwarfId: best, maker: 'mason', quality: 2, pieces: [{ item: 'table', workshopId: shop }, { item: 'chair', workshopId: shop }] });
    for (const piece of order.pieces) {
      expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: piece.recipeId, mode: 'once', remaining: 1, forWish: { by: best, quality: 2 } } })).toEqual({ ok: true });
    }
    expect(whimOrder(w.game.registry, FINE, w.readers)!.pieces).toEqual([]);
    const orders = (): number => w.readers.of<WorkshopsReader>('12').ordersOf(shop).length;
    for (let k = 0; k < 120 && orders() > 0; k += 1) w.step(200);
    expect(orders()).toBe(0);
    const made = w.events('ItemCrafted');
    expect(made.every((e) => e['crafterId'] === best)).toBe(true);
    // One fine table and one fine chair, and every piece before them was not.
    expect(made.filter((e) => Number(e['quality']) >= 2)).toHaveLength(2);
    expect(Number(made.at(-1)!['quality'])).toBeGreaterThanOrEqual(2);
  });

  it('ends with the season, and with the one it was given to', () => {
    const { w, best, shop } = hall('t1774-ends');
    const give = (): void => { expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: 'make_table_stone', mode: 'once', remaining: 1, forWish: { by: best, quality: 5 } } })).toEqual({ ok: true }); };
    const orders = (): number => w.readers.of<WorkshopsReader>('12').ordersOf(shop).length;
    give();
    w.newSeason(2);
    w.step(1);
    expect(orders()).toBe(0);
    give();
    w.step(1);
    w.game.world.emit({ type: 'CreatureDied', id: best, cause: 'test', killerId: 0 });
    w.step(2);
    expect(orders()).toBe(0);
  });

  it('T-1826: a new Thane does not wish for what one before him got, while there is anything else', () => {
    const { w, thane } = hall('t1826-next-thane');
    const wishes = (moments: readonly HallMoment[]): Set<string> => {
      const legend = w.readers.of<{ moments(): readonly HallMoment[] }>('24');
      legend.moments = () => moments;
      return new Set((w.dwarves as unknown as { gotBefore(ctx: unknown, thane: number): string[] }).gotBefore({ readers: w.readers, world: w.game.world }, thane));
    };
    const name = w.game.world.entities.get(thane, C.Creature)!.name;
    const met = { k: 'whim', t: 10, what: FINE } as const;
    expect(wishes([met, { k: 'thane', t: 20, who: name }])).toEqual(new Set([FINE]));
    // His own, and those of a hall whose Thane was so from the start, are of no account here.
    expect(wishes([{ k: 'thane', t: 5, who: name }, met]).size).toBe(0);
    expect(wishes([met]).size).toBe(0);
  });
});
