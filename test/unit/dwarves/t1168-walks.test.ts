/**
 * T-1168: a want-level hunger or thirst takes its food, drink and seat the fewest legal steps from where
 * the dwarf stands; a critical one the nearest in a straight line. The meal, drink and sleep events carry
 * the tiles walked to them, and the walk hints show when the fortress's latest walks run long.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { CRITICAL } from '@systems/dwarves/needs';
import { AnnouncementLog } from '@ui/announcements';
import { WALK_HINT_ERRANDS, WALK_HINT_TILES } from '@ui/constants';
import { HintEngine } from '@ui/hints';
import { Strings } from '@ui/strings';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import type { ReaderSet } from '@core/readers';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

/**
 * A wall along y = 22 from x = 4 to x = 36: the dwarf at (20, 20) reaches (20, 24), four tiles away in a
 * straight line, only round the wall's end, some 36 steps; (27, 20), seven tiles away, in seven.
 */
function walled(seed: string): { w: TestWorld; id: EntityId; behind: number; open: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 4; x <= 36; x += 1) w.carve(w.index(x, 22, Z), TileKind.Wall, granite);
  const id = w.spawnDwarf({ at: w.index(20, 20, Z) });
  for (const name of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const) w.setNeed(id, name, 0);
  return { w, id, behind: w.index(20, 24, Z), open: w.index(27, 20, Z) };
}

describe('T-1168 a want-level need takes the source the fewest steps away', () => {
  it('a hungry dwarf takes the meal it walks to soonest; a starving one the nearest in a straight line', () => {
    for (const level of [55, CRITICAL.hunger as number]) {
      const { w, id, behind, open } = walled(`t1168-meal-${level}`);
      const far = w.spawnItem('easy_meal', 'dimcap', behind);
      const near = w.spawnItem('easy_meal', 'dimcap', open);
      w.setNeed(id, 'hunger', level);
      w.step(1);
      expect(w.dwarves.activities.plans.get(id)?.itemId, `hunger ${level}`).toBe(level < (CRITICAL.hunger as number) ? near : far);
    }
  });

  it('a thirsty dwarf takes the barrel it walks to soonest', () => {
    const { w, id, behind, open } = walled('t1168-drink');
    for (const at of [behind, open]) {
      const pile = w.zone('stockpile', [at]);
      w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'drink' });
      const barrel = w.spawnItem('barrel', 'oak', at);
      w.spawnItem('drink', 'ale', { containerId: barrel }, 10);
    }
    w.setNeed(id, 'thirst', 55);
    w.step(1);
    expect(w.dwarves.activities.plans.get(id)?.target).toBe(open);
  });

  it('a meal is carried to the chair the fewest steps away', () => {
    const { w, id } = walled('t1168-seat');
    // A table and chair behind the wall, four tiles from the meal, and another in the open, eight tiles from it.
    w.build('table', w.index(21, 24, Z), 'oak');
    w.build('chair', w.index(20, 24, Z), 'oak');
    w.build('table', w.index(29, 20, Z), 'oak');
    w.build('chair', w.index(28, 20, Z), 'oak');
    w.spawnItem('easy_meal', 'dimcap', w.index(20, 20, Z));
    w.setNeed(id, 'hunger', 55);
    w.step(400);
    expect(w.events('MealEaten')[0]).toMatchObject({ id, atTable: true });
    expect(w.game.world.services.movement?.tileOf(id)).toBe(w.index(28, 20, Z));
  });

  it('the meal event carries the tiles walked to it', () => {
    const w = new TestWorld({ seed: 't1168-walked', world: 'flat-test', embark: 'none' });
    const id = w.spawnDwarf({ at: w.index(10, 10, Z) });
    for (const name of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const) w.setNeed(id, name, 0);
    w.spawnItem('easy_meal', 'dimcap', w.index(16, 10, Z));
    w.setNeed(id, 'hunger', 55);
    w.step(300);
    expect(w.events('MealEaten')).toMatchObject([{ id, walked: 6 }]);
  });
});

describe('T-1168 the walk hints', () => {
  const registry = contentRegistry();
  const readers = { calendar: { tick: 100, hour: 5 }, has: () => false } as unknown as ReaderSet;
  const engine = (): { ui: ReturnType<typeof defaultUiState>; log: AnnouncementLog; hints: HintEngine } => {
    const ui = defaultUiState(0);
    const log = new AnnouncementLog(new Strings(registry), registry);
    return { ui, log, hints: new HintEngine(registry, ui, log) };
  };
  const walks = (type: string, tiles: number, n: number): { type: string; id: number; walked: number }[] =>
    Array.from({ length: n }, () => ({ type, id: 1, walked: tiles }));

  it('shows once the latest sleeps were walked to over WALK_HINT_TILES on average, naming the average', () => {
    const { ui, log, hints } = engine();
    hints.onEvents(walks('Slept', WALK_HINT_TILES - 1, WALK_HINT_ERRANDS) as never, readers);
    expect(ui.hintsShown).not.toContain('hint_walk_beds');
    // The oldest short walks fall out as long ones come in: one walk 11 over brings the mean to 24.55.
    hints.onEvents(walks('Slept', WALK_HINT_TILES + 10, 1) as never, readers);
    expect(ui.hintsShown).not.toContain('hint_walk_beds');
    hints.onEvents(walks('Slept', WALK_HINT_TILES + 10, 1) as never, readers);
    expect(ui.hintsShown).toContain('hint_walk_beds');
    // T-1852: one tip for long walks; the other counts as said.
    expect(ui.hintsShown).toContain('hint_walk_food');
    hints.onEvents(walks('MealEaten', 90, WALK_HINT_ERRANDS) as never, readers);
    expect(log.lines).toHaveLength(1);
    expect(log.lines.at(-1)?.text).toBe(`☼ Dwarves walk ${WALK_HINT_TILES} tiles to bed on average. Beds, food and drink near the workshops save long walks.`);
    hints.onEvents(walks('Slept', 90, WALK_HINT_ERRANDS) as never, readers);
    expect(log.lines.filter((l) => l.text.includes('to bed'))).toHaveLength(1);
  });

  it('counts meals and every kind of drink together, and keeps its walks in the save', () => {
    const { ui, hints } = engine();
    hints.onEvents([...walks('MealEaten', 40, 5), ...walks('DrankAlcohol', 40, 5), ...walks('DrankWater', 40, 5), ...walks('DrankFromPlant', 40, 4)] as never, readers);
    expect(ui.hintsShown).not.toContain('hint_walk_food');
    const restored = defaultUiState(0);
    fromSaved(restored, toSaved(ui, []));
    expect(restored.hintWalks.food).toHaveLength(WALK_HINT_ERRANDS - 1);
    const log = new AnnouncementLog(new Strings(registry), registry);
    new HintEngine(registry, restored, log).onEvents(walks('MealEaten', 40, 1) as never, readers);
    expect(restored.hintsShown).toContain('hint_walk_food');
    expect(log.lines.at(-1)?.text).toBe('☼ Dwarves walk 40 tiles to their food and drink on average. Food, drink and beds near the workshops save long walks.');
  });
});
