/**
 * T-1323 (play-test 23, finding 1): a "keep 20 drink" brew order at the still, the order the Start
 * help led to, brewed the embark's food plants from 90 to 0, and the first word came at 8 food. A
 * `maintain` order that turns food into what is not food now keeps a season's eating from its
 * input (12 § Food kept for eating): seven dwarves keep 49. A hall with fewer drinks than dwarves
 * keeps none (it brews its food), and a `once` order is the player's choice and never held. The
 * picker says the recipe takes food, the order's line says the food is kept, and the alert names a
 * `once` order before it brews.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { ItemsReader } from '@systems/items';
import { FOOD_KEPT, type WorkshopsReader } from '@systems/workshops';
import { FOOD_KEPT_DAYS_PER_UNIT } from '@systems/workshops/constants';
import { DAYS_PER_SEASON } from '@core/constants';
import { AnnouncementLog } from '@ui/announcements';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from '../ui/ui-fixture';

/** Seven dwarves, a still with five empty barrels, `plants` sweetroot and `drink` ale. */
function hall(seed: string, plants: number, drink: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let k = 0; k < 7; k += 1) w.spawnDwarf({ at: w.index(10 + k, 10, Z), skills: { brewing: 6 } });
  const still = w.build('still', w.index(30, 30, Z), 'granite');
  for (let k = 0; k < 5; k += 1) w.spawnItem('barrel', 'oak', w.index(34 + k, 30, Z));
  if (plants > 0) w.spawnItem('plant_food', 'sweetroot', w.index(40, 40, Z), plants);
  if (drink > 0) w.spawnItem('drink', 'ale', w.index(41, 40, Z), drink);
  w.step(1);
  const items = w.readers.of<ItemsReader>('13');
  const reader = w.readers.of<WorkshopsReader>('12');
  const brews = (): number => w.events('ItemCrafted').filter((e) => e['recipeId'] === 'brew').length;
  return { w, still, items, reader, brews };
}

describe('T-1323 a brew order keeps a season of food for eating', () => {
  it('seven dwarves keep 49 food: a keep-200 brew order stops there and says why', () => {
    const h = hall('t1323-keep', 60, 100);
    expect(Math.ceil((7 * DAYS_PER_SEASON) / FOOD_KEPT_DAYS_PER_UNIT)).toBe(49);
    expect(h.reader.keptFood()).toBe(49);
    expect(h.w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: h.still, order: { recipeId: 'brew', mode: 'maintain', threshold: 200 } })).toMatchObject({ ok: true });
    h.w.step(3000);
    // 60 plants allow two brews of four (60 → 56 → 52) and no third (52 − 4 < 49).
    expect(h.brews()).toBeGreaterThanOrEqual(1);
    expect(h.brews()).toBeLessThanOrEqual(2);
    expect(h.items.countAvailable({ edible: true })).toBeGreaterThanOrEqual(49 - 7);
    const order = h.reader.ordersOf(h.still)[0];
    expect(h.reader.isRunnable('brew', h.still, order).reason).toBe(FOOD_KEPT);
    expect(h.w.events('WorkshopBlocked').some((e) => e['workshopId'] === h.still && e['reason'] === FOOD_KEPT)).toBe(true);
  });

  it('a once order is the player\'s choice: it brews the plants the keep order would keep', () => {
    const h = hall('t1323-once', 60, 10);
    expect(h.w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: h.still, order: { recipeId: 'brew', mode: 'once', count: 4 } })).toMatchObject({ ok: true });
    expect(h.reader.isRunnable('brew', h.still).reason).toBeNull();
    h.w.until(() => h.brews() >= 4, 6000);
    expect(h.brews()).toBe(4);
  });

  it('a hall whose drink would run out before its food keeps none: 60 food last 240 dwarf-days, 10 drinks 30', () => {
    const h = hall('t1323-short-drink', 60, 10);
    expect(h.reader.keptFood()).toBe(0);
    // With 80 drinks (240 dwarf-days) the drink lasts as long as the food: the floor holds.
    h.w.spawnItem('drink', 'ale', h.w.index(42, 40, Z), 70);
    h.w.step(1);
    expect(h.reader.keptFood()).toBe(49);
  });

  it('a dry hall (fewer drinks than dwarves) keeps no food: thirst kills sooner', () => {
    const h = hall('t1323-dry', 60, 0);
    expect(h.reader.keptFood()).toBe(0);
    expect(h.w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: h.still, order: { recipeId: 'brew', mode: 'maintain', threshold: 200 } })).toMatchObject({ ok: true });
    expect(h.reader.isRunnable('brew', h.still, h.reader.ordersOf(h.still)[0]).reason).toBeNull();
  });

  it('the picker says the brew takes food, and the order line says the food is kept', () => {
    const h = hall('t1323-panel', 52, 100);
    expect(h.w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: h.still, order: { recipeId: 'brew', mode: 'maintain', threshold: 200 } })).toMatchObject({ ok: true });
    h.w.step(5);
    const host: FortressHost = {
      readers: h.w.readers, registry: h.w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { h.w.submit(cmd); }, speed: () => 1,
      setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(80, 42, true), precondition: () => true,
      registeredPanels: () => h.w.game.world.registrations.panels, announcements: () => h.w.game.world.registrations.announcements,
      now: () => 1000, confirm: (_id, _params, reply) => reply(true),
    };
    const screen = new FortressScreen(host, keymap, strings);
    screen.openPanel('orders');
    const row = screen.orders.rows(screen.ctx)[0];
    expect(row).toBeDefined();
    expect(screen.orders.status(screen.ctx, row!).short).toBe('food kept for eating (52)');
    const recipe = h.reader.recipe('brew')!;
    expect(screen.orders.pickerNote(screen.ctx, recipe)).toBe('· takes plants you could eat (52 food, the hall eats 49 a season)');
    expect(screen.orders.foodShort(screen.ctx)).toBe(false);
    // A meal eats food to make food: no note.
    expect(screen.orders.foodNote(screen.ctx, h.reader.recipe('cook_easy_meal') ?? h.reader.recipesFor('kitchen')[0]!)).toBe('');
  });

  it('the alert names a once order that would take the food below a season, before it brews', () => {
    const h = hall('t1323-alert', 69, 10);
    const log = new AnnouncementLog(strings, h.w.game.registry);
    log.register(h.w.game.world.registrations.announcements);
    expect(log.foodOrderAlert(h.w.readers, h.w.tick)).toBeNull();
    expect(h.w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: h.still, order: { recipeId: 'brew', mode: 'once', count: 10 } })).toMatchObject({ ok: true });
    expect(log.foodOrderAlert(h.w.readers, h.w.tick)?.line.text).toBe(
      'The brew drink order at Still #1 will take 40 brewable plants of the 69 food, and the hall eats 49 a season: [o] lower or remove it.');
    // A keep order is held at the season's food: it is not named.
    const k = hall('t1323-alert-keep', 52, 100);
    const keepLog = new AnnouncementLog(strings, k.w.game.registry);
    keepLog.register(k.w.game.world.registrations.announcements);
    expect(k.w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: k.still, order: { recipeId: 'brew', mode: 'maintain', threshold: 200 } })).toMatchObject({ ok: true });
    expect(keepLog.foodOrderAlert(k.w.readers, k.w.tick)).toBeNull();
  });
  it('the recipes that take food: a brew and soap\'s tallow do; a meal, flour of grain no one eats raw, flax and sporecloth do not', () => {
    const h = hall('t1323-inputs', 1, 0);
    expect(h.reader.foodInputs('brew')).toEqual([0]);
    expect(h.reader.foodInputs('make_soap')).toEqual([0]);
    expect(h.reader.foodInputs('mill_flour')).toEqual([]);
    expect(h.reader.foodInputs('cook_easy_meal')).toEqual([]);
    expect(h.reader.foodInputs('process_flax')).toEqual([]);
    expect(h.reader.foodInputs('process_sporecloth')).toEqual([]);
  });
});
