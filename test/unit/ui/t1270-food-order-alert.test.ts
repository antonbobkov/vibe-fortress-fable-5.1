/**
 * T-1270: a "keep ≥ 220" brew order took a frozen hall's food from 103 to 7, and the only warning
 * was the generic "Food is running low" (play-test 18, finding 4). The still still brews (a
 * trade-off the player makes), but a daily standing alert now names the order that eats the food
 * and focuses its workshop (24 § Announcements and the log).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

function setup(seed: string, food: number): { w: TestWorld; log: AnnouncementLog; still: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let k = 0; k < 7; k += 1) w.spawnDwarf({ at: w.index(10 + k, 10, Z) });
  const still = w.build('still', w.index(30, 30, Z), 'granite');
  if (food > 0) w.spawnItem('plant_food', 'sweetroot', w.index(40, 40, Z), food);
  w.step(1);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return { w, log, still };
}

describe('T-1270 the alert names the order that eats the food', () => {
  it('a keep-in-stock brew order with food under a season: the alert names it and its still', () => {
    const { w, log, still } = setup('t1270-brew', 20);
    // No order: nothing to name, though food is short.
    expect(log.foodOrderAlert(w.readers, w.tick)).toBeNull();
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: still, order: { recipeId: 'brew', mode: 'maintain', threshold: 220 } })).toMatchObject({ ok: true });
    const done = log.foodOrderAlert(w.readers, w.tick);
    // 7 dwarves eat ceil(7 × 28 / 4) = 49 units a season.
    expect(done?.line.text).toBe('Food is running low: 20 left, and the hall eats 49 a season. Drink is short too, so the brew drink order at Still #1 goes on taking food: farm, gather or buy more.');
    expect(done?.severity).toBe('alert');
    expect(done?.focus).toBe(w.index(30, 30, Z));
    // A second food-eating order changes nothing in a hall with no drink: the brew is still the one named.
    w.spawnItem('honey', 'honey', w.index(41, 40, Z), 4);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: still, order: { recipeId: 'brew_mead', mode: 'once', count: 2 } })).toMatchObject({ ok: true });
    expect(log.foodOrderAlert(w.readers, w.tick + 1300)?.line.text).toBe(
      'Food is running low: 24 left, and the hall eats 49 a season. Drink is short too, so the brew drink order at Still #1 goes on taking food: farm, gather or buy more.');
  });

  it('no alert with a season of food, or with the still suspended', () => {
    const plenty = setup('t1270-plenty', 60);
    plenty.w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: plenty.still, order: { recipeId: 'brew', mode: 'maintain', threshold: 220 } });
    expect(plenty.log.foodOrderAlert(plenty.w.readers, plenty.w.tick)).toBeNull();
    const short = setup('t1270-suspended', 20);
    short.w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: short.still, order: { recipeId: 'brew', mode: 'maintain', threshold: 220 } });
    expect(short.w.game.world.applyCommand({ type: 'SuspendWorkshop', workshopId: short.still, on: true })).toMatchObject({ ok: true });
    expect(short.log.foodOrderAlert(short.w.readers, short.w.tick)).toBeNull();
  });

  it('under the Hearth alert two weeks\' food or less is told of, whatever the orders ask', () => {
    const { w, log } = setup('t1270-hearth', 24);
    const ui = { foodTold: null };
    const hearth = (level: string): void => { expect(w.game.world.applyCommand({ type: 'SetAlert', level } as never)).toMatchObject({ ok: true }); };
    hearth('hearth');
    // 7 dwarves eat ceil(7 × 14 / 4) = 25 units in two weeks.
    expect(log.foodOrderAlert(w.readers, w.tick, ui)?.line.text).toBe(
      'Food is running low: 24 left, and the hall eats 49 a season. Under the Hearth alert nobody works: [m] [1] lowers it.');
    expect(log.foodOrderAlert(w.readers, w.tick + 1200, ui), 'told once').toBeNull();
    hearth('calm');
    expect(log.foodOrderAlert(w.readers, w.tick, { foodTold: null })).toBeNull();
    const more = setup('t1270-hearth-more', 25);
    expect(more.w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never)).toMatchObject({ ok: true });
    expect(more.log.foodOrderAlert(more.w.readers, more.w.tick)).toBeNull();
  });
});
