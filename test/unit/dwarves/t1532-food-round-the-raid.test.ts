/**
 * T-1532: while a party is on the map a hungry dwarf eats and drinks indoors first, at every alert, and takes
 * nothing it could only have by walking through the foe (10 § Eating and drinking, While a party is on the map).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { DwarvesSystem } from '@systems/dwarves';
import { TestWorld } from '../../scenarios/test-world';

/** A dwarf at (40,40) by a hall whose tiles from x 50 on are roofed; `foes` raiders of a party stand on the tiles given. */
function setup(seed: string, foes: readonly [number, number][], hunger = 60) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let x = 50; x < 56; x++) for (let y = 38; y < 43; y++) w.map.setFlag(w.index(x, y, Z), TileFlag.Outdoor, false);
  const dwarf = w.spawnDwarf({ at: w.index(40, 40, Z) });
  w.setNeed(dwarf, 'hunger', hunger);
  if (foes.length > 0) {
    const party = w.game.world.entities.create('party');
    for (const [x, y] of foes) {
      const id = w.spawnCreature('gloam_warrior', w.index(x, y, Z), 'hostile:gloam');
      w.game.world.entities.add(id, C.Hostile, { partyId: party, role: 'raider', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    }
  }
  w.step(1);
  const meal = (x: number, y: number): EntityId => w.spawnItem('easy_meal', 'dimcap', w.index(x, y, Z), 5);
  /** Where a new errand for the hunger would lead, or -1. */
  const goes = (): TileIndex => {
    const { activities } = w.game.world.scheduler.byId('10') as DwarvesSystem;
    const ctx = (w.game.world as unknown as { tickContext(s: unknown): never }).tickContext(w.game.world.scheduler.byId('10'));
    activities.cancel(ctx, dwarf);
    activities.retryUntil.clear();
    const brain = { ...w.game.world.entities.get(dwarf, C.Brain)! };
    return activities.start(ctx, dwarf, 'hunger', brain, -1, [dwarf]) ? brain.targetTile : -1;
  };
  return { w, meal, goes, at: (x: number, y: number) => w.index(x, y, Z) };
}

describe('T-1532 food while a party is on the map', () => {
  it('the nearer meal in the open in peace, the one under the roof with raiders about, at the wagon with no other', () => {
    const peace = setup('t1532-peace', []);
    peace.meal(43, 40);
    peace.meal(52, 40);
    expect(peace.goes()).toBe(peace.at(43, 40));
    const raid = setup('t1532-raid', [[90, 90]]);
    raid.meal(43, 40);
    expect(raid.goes(), 'the only food is outdoors').toBe(raid.at(43, 40));
    raid.meal(52, 40);
    expect(raid.goes()).toBe(raid.at(52, 40));
    const raider = raid.w.game.world.entities.with(C.Hostile)[0] as EntityId;
    raid.w.game.world.entities.add(raider, C.Creature, { ...raid.w.game.world.entities.get(raider, C.Creature)!, cagedIn: 1 });
    raid.w.step(1);
    expect(raid.goes(), 'the last raider caged').toBe(raid.at(43, 40));
  });

  it('a meal on the foe\'s ground, or beyond it, waits until the hunger is critical', () => {
    const ground = setup('t1532-ground', [[60, 40]]);
    ground.meal(54, 40);
    expect(ground.goes()).toBe(-1);
    // A wall across the map with one gap, and the raider in the gap: nothing lies near it, and everything behind it.
    const gap = setup('t1532-gap', [[60, 60]]);
    const granite = gap.w.game.registry.table('materials').index('granite');
    for (let y = 0; y < gap.w.map.h; y++) if (y !== 60) gap.w.carve(gap.at(60, y), TileKind.Wall, granite);
    gap.w.step(1);
    gap.meal(80, 40);
    expect(gap.goes()).toBe(-1);
    gap.meal(42, 70);
    expect(gap.goes(), 'on this side, farther off').toBe(gap.at(42, 70));
    const dire = setup('t1532-dire', [[60, 40]], 95);
    dire.meal(54, 40);
    expect(dire.goes()).toBe(dire.at(54, 40));
  });
});
