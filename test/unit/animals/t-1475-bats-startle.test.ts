/**
 * T-1475 (08 § Fliers): a cave bat is startled only by what could reach it or what it sees: a cave
 * crawler sealed in the rock a level under the roost leaves the sleeping colony be, the same crawler in
 * the open beside the roost flushes it; and a crag eagle that feeds starts its count of dives unfed
 * again.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const Z = FLAT_TEST_SURFACE_Z;
const arena = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

/** A sleeping cave bat hanging under a granite ceiling over (20,20) by day. */
function roost(w: TestWorld): EntityId {
  w.until((t) => t.readers.calendar.isDaylight, 2000);
  const granite = registry.table('materials').index('granite');
  w.carve(w.index(20, 20, Z + 2), TileKind.Wall, granite);
  const hang = w.index(20, 20, Z + 1);
  const bat = w.spawnCreature('cave_bat', hang, 'wild');
  const wild = w.game.world.entities.get(bat, C.Wild)!;
  w.game.world.entities.add(bat, C.Wild, { ...wild, roost: hang, state: 'sleep', stateUntil: w.tick + 5000 });
  return bat;
}

describe('T-1475: what startles a roost bat', () => {
  it('a crawler sealed in the rock a level below does not; the same crawler in the open does', () => {
    const sealed = arena('t1475-sealed');
    const bat = roost(sealed);
    // A one-tile pocket in the rock under the ground, two tiles from the roost's column.
    sealed.carve(sealed.index(21, 22, Z - 1), TileKind.Floor, registry.table('materials').index('granite'));
    sealed.spawnCreature('cave_crawler', sealed.index(21, 22, Z - 1), 'deep');
    sealed.step(300);
    expect(sealed.events('CreatureFled').some((e) => e['id'] === bat)).toBe(false);
    expect(sealed.game.world.entities.get(bat, C.Wild)?.state).toBe('sleep');

    const open = arena('t1475-open');
    const flushed = roost(open);
    open.spawnCreature('cave_crawler', open.index(21, 22, Z), 'deep');
    open.step(300);
    expect(open.events('CreatureFled').some((e) => e['id'] === flushed)).toBe(true);
  });

  it("an eagle's kill starts its count of dives unfed again", () => {
    const w = arena('t1475-eagle-fed');
    w.until((t) => t.readers.calendar.isDaylight, 2000);
    const eagle = w.spawnCreature('crag_eagle', w.index(25, 20, Z + 2), 'wild');
    const wild = w.game.world.entities.get(eagle, C.Wild)!;
    w.game.world.entities.add(eagle, C.Wild, { ...wild, hungry: true, swoops: 5, state: 'idle', stateUntil: 0 });
    const rabbit = w.spawnCreature('rabbit', w.index(22, 20, Z), 'wild');
    w.game.world.emit({ type: 'DamageDealt', defenderId: rabbit, part: 'head', damageType: 'edge', amount: 999, attackerId: eagle, weaponId: 0 });
    w.step(2);
    expect(w.events('CreatureDied').some((e) => e['id'] === rabbit && e['killerId'] === eagle)).toBe(true);
    const fed = w.game.world.entities.get(eagle, C.Wild);
    expect(fed?.hungry).toBe(false);
    expect(fed?.swoops ?? 0).toBe(0);
  });
});
