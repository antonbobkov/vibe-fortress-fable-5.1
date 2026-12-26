/**
 * T-1742: `14` § The pyre. Foes and beasts are carried to it and stripped, our own never; a match is set to it, and at a
 * dry dusk it lights, warms and lights whoever stands by, burns ten hours and leaves bone ash; what stands too near catches.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { PYRE_BURN_TICKS, PYRE_LIGHT_HOURS, PYRE_WARMTH_C } from '@systems/buildings/constants';
import type { ItemsReader } from '@systems/items';
import type { MaterialsReader } from '@systems/materials';
import { MORALE_START, PYRE_FEAR, PYRE_FEAR_DAYS } from '@systems/threats/constants';
import { sawThePyre } from '@systems/threats/morale';
import type { Party } from '@core/components';
import type { TickContext } from '@core/system';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const items = registry.table('items');
const Z = FLAT_TEST_SURFACE_Z;
const b14 = (w: TestWorld): BuildingsReader => w.readers.of<BuildingsReader>('14');

function yard(seed: string): { w: TestWorld; pyre: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.forceWeather('clear');
  const pyre = w.build('pyre', w.index(30, 30, Z), 'granite');
  return { w, pyre };
}
/** A body on the ground, with what it wears still on it. */
function body(w: TestWorld, at: TileIndex, species: string, name: string | null = null, worn: readonly EntityId[] = []): EntityId {
  const id = w.game.world.services.spawn.item(items.index('corpse'), registry.table('materials').index('skull_bone'), at, 1);
  w.game.world.entities.add(id, C.Corpse, { species: registry.table('creatures').index(species), diedTick: w.tick, wornItems: worn.slice(), dwarfName: name });
  for (const it of worn) w.game.world.services.items!.attachToCarrier(it, id);
  return id;
}
const held = (w: TestWorld, pyre: EntityId, id: EntityId): boolean => b14(w).held(pyre).includes(id);
const count = (w: TestWorld, type: string): number => w.game.world.entities.with(C.Item).reduce((n, id) => {
  const it = w.game.world.entities.get(id, C.Item)!;
  return n + (it.type === items.index(type) ? it.count : 0);
}, 0);

describe('T-1742 the pyre', () => {
  it('takes foes and beasts, never one of ours; what they wear stays; it burns from dusk, is warm, and leaves ash', () => {
    const { w, pyre } = yard('t1742-pyre');
    const hauler = w.spawnDwarf({ at: w.index(28, 28, Z) });
    const helm = w.spawnItem('helm', 'iron', w.index(20, 20, Z));
    const goblin = body(w, w.index(24, 30, Z), 'gloam_warrior', null, [helm]);
    const wolf = body(w, w.index(24, 32, Z), 'wolf');
    const ours = body(w, w.index(25, 34, Z), 'dwarf', 'Orm Ashbrow');
    const trader = body(w, w.index(25, 36, Z), 'human');
    for (let n = 0; n < 3; n += 1) w.spawnItem('log', 'oak', w.index(35, 28 + n, Z));
    expect(w.readers.of<ItemsReader>('13').bodiesInTheOpen()).toBeGreaterThan(0);
    w.until((v) => { v.setNeed(hauler, 'rest', 0); return held(v, pyre, goblin) && held(v, pyre, wolf) && b14(v).pyre(pyre)!.fuel >= 2; }, TICKS_PER_DAY);
    expect(b14(w).pyre(pyre)).toMatchObject({ look: 'laid', bodies: 2, fuelNeeded: 2 });
    // The helm is off the body, and still in the world.
    expect(w.game.world.entities.get(goblin, C.Corpse)!.wornItems).toEqual([]);
    expect(w.game.world.entities.get(helm, C.Item)!.carriedBy).not.toBe(goblin);
    // What lies on it can be raised by nobody.
    expect(w.readers.of<ItemsReader>('13').raisableAt(goblin)).toBe(-1);

    w.until((v) => { v.setNeed(hauler, 'rest', 0); return v.events('PyreLit').length > 0; }, 2 * TICKS_PER_DAY);
    expect(w.events('PyreLit')[0]).toMatchObject({ id: pyre, bodies: 2, foes: 1, great: false });
    expect(w.readers.calendar.hour).toBeGreaterThanOrEqual(17);
    expect([goblin, wolf].some((id) => w.game.world.entities.has(id, C.Item))).toBe(false);
    expect([ours, trader, helm].every((id) => w.game.world.entities.has(id, C.Item))).toBe(true);
    expect(b14(w).pyre(pyre)!.look).toBe('burning');
    expect(w.readers.of<MaterialsReader>('05').isBurning(w.index(29, 29, Z))).toBe(false);
    const by = w.index(28, 30, Z);
    expect(b14(w).warmthAt(by)).toBe(PYRE_WARMTH_C);
    expect(b14(w).comfortLightAt(by)).toBe(true);
    expect(b14(w).warmthAt(w.index(50, 50, Z))).toBe(0);
    // Nothing is carried to it while it burns.
    expect(b14(w).holderWants(pyre)).toEqual([]);

    w.until((v) => v.events('PyreWatched').length > 0, PYRE_BURN_TICKS);
    w.until((v) => v.events('PyreBurnt').length > 0, PYRE_BURN_TICKS + 20);
    expect(b14(w).pyre(pyre)).toMatchObject({ look: 'burnt', bodies: 2 });
    expect(count(w, 'bone_ash')).toBe(1);
    expect(b14(w).warmthAt(by)).toBe(0);
    expect(w.events('PyreWatched')[0]).toMatchObject({ id: hauler, buildingId: pyre });
  });

  it('is finished over what lies on its middle tile, which is laid beside it', () => {
    const w = new TestWorld({ seed: 't1742-litter', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnDwarf({ at: w.index(28, 28, Z) });
    w.spawnItem('raw_stone', 'granite', w.index(27, 28, Z), 4);
    const helm = w.spawnItem('helm', 'iron', w.index(31, 31, Z));
    w.submit({ type: 'PlaceBuilding', buildingType: 'pyre', origin: w.index(30, 30, Z), materialChoice: 0 });
    w.until((v) => b14(v).byType('pyre').some((id) => b14(v).get(id)!.state === 'built'), 2000);
    const at = w.readers.of<ItemsReader>('13').tileOf(helm);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(b14(w).get(b14(w).byType('pyre')[0]!)!.footprint).not.toContain(at);
  });

  it('a match is set by day and it lights itself at the next dry dusk; a tree beside it catches', () => {
    const { w, pyre } = yard('t1742-rain');
    const hauler = w.spawnDwarf({ at: w.index(28, 28, Z) });
    body(w, w.index(27, 30, Z), 'gloam_warrior');
    for (let n = 0; n < 2; n += 1) w.spawnItem('log', 'oak', w.index(35, 28 + n, Z));
    expect(b14(w).pyre(pyre)!.catches).toBe(false);
    const tree = w.index(33, 31, Z);
    w.carve(tree, TileKind.Tree, registry.table('materials').index('oak'));
    w.game.world.map.setFlag(tree, TileFlag.Outdoor, true);
    expect(b14(w).pyre(pyre)!.catches).toBe(true);
    const dusk = Math.floor(w.readers.of<{ daylightHours(): readonly [number, number] }>('06').daylightHours()[1]);
    const on = (until: () => boolean): number => w.until((v) => { v.setNeed(hauler, 'rest', 0); return until(); }, 2 * TICKS_PER_DAY);
    on(() => b14(w).pyre(pyre)!.match);
    expect(w.readers.calendar.hour).toBeLessThan(dusk);
    // It rains the whole evening: the match waits, and needs nobody the next day.
    w.forceWeather('rain');
    on(() => w.readers.calendar.hour === dusk + PYRE_LIGHT_HOURS);
    expect(w.events('PyreLit')).toHaveLength(0);
    w.forceWeather('clear');
    w.movement.teleport(hauler, w.index(90, 90, Z));
    on(() => w.events('PyreLit').length > 0);
    expect(w.readers.calendar.hour).toBe(dusk);
    expect(w.events('PyreLit')[0]).toMatchObject({ byId: hauler });
    expect(b14(w).pyre(pyre)!.match).toBe(false);
    w.step(TICKS_PER_HOUR);
    expect(w.events('TileIgnited').map((e) => e['tile'])).toEqual([tree]);
  });

  it('a great one takes heart from the goblins of the next fortnight, and from nobody else', () => {
    const told: string[] = [];
    const after = (days: number, purpose: string, civ: string): number | undefined => {
      const party = { civ, purpose } as Party;
      const ctx = { tick: days * TICKS_PER_DAY, emit: (e: { type: string }) => told.push(e.type), readers: { has: () => true, of: () => ({ lastGreatPyre: () => 0 }) } };
      sawThePyre(1, party, ctx as unknown as TickContext);
      return party.morale;
    };
    expect(after(PYRE_FEAR_DAYS, 'siege', 'gloam')).toBe(MORALE_START.siege! - PYRE_FEAR);
    expect(after(PYRE_FEAR_DAYS + 1, 'siege', 'gloam')).toBeUndefined();
    expect(after(1, 'bandits', 'hillfolk')).toBeUndefined();
    expect(told).toEqual(['PyreFeared']);
    // An ambush has seen it too, and nobody is told.
    expect(after(1, 'ambush', 'gloam')).toBe(MORALE_START.ambush! - PYRE_FEAR);
    expect(told).toEqual(['PyreFeared']);
  });
});
