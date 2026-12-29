/**
 * Play-test 61: the hall's last ten linen cloth lay at the depot for sale, and that evening the Thane bled to death, "there was
 * no bandage or cloth". A wound takes a cloth off the trade (17 § Patients and hospitals, *Cloth at the depot*).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { TradeReader } from '@systems/trade';
import { AnnouncementLog } from '@ui/announcements';
import { careLine } from '@ui/panels/look';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

/** A medic, two dwarves to be cut and a depot at (30, 10); `cloth` cloth in one stack lies in it. */
function hall(seed: string, cloth: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const depot = w.build('trade_depot', w.index(30, 10, Z), 'granite');
  const labors = w.game.registry.table<{ id: string }>('labors').ids();
  const medic = w.spawnDwarf({ at: w.index(14, 10, Z), skills: { medicine: 20 } });
  const hurt = w.spawnDwarf({ at: w.index(12, 10, Z) });
  const other = w.spawnDwarf({ at: w.index(12, 14, Z) });
  for (const id of [medic, hurt, other]) {
    for (const l of labors) w.setLabor(id, l, id === medic && l === 'medicine');
    for (const need of NEEDS) w.setNeed(id, need, 0);
  }
  const lay = (n: number): EntityId => {
    const id = w.spawnItem('cloth', 'flax_cloth', w.index(20, 20, Z), n);
    world.services.items!.putIn(id, depot);
    world.services.items!.setFlag(id, ItemFlag.AtDepot, true);
    return id;
  };
  if (!world.entities.has(depot, C.Container)) world.entities.add(depot, C.Container, { contents: [], capacity: Number.MAX_SAFE_INTEGER, classId: 'wagon' });
  const stack = lay(cloth);
  const cut = (id: EntityId, amount = 12): void => { world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'edge', amount }); };
  const items = w.readers.of<ItemsReader>('13');
  const forSale = (): number => w.readers.of<TradeReader>('20').depotItems().reduce((n, id) => n + (items.get(id)?.count ?? 0), 0);
  const bandaged = (id: EntityId): boolean => world.entities.get(id, C.Body)!.parts.flatMap((p) => p.wounds).filter((x) => x.severity !== 'light').every((x) => x.bandaged);
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(world.registrations.announcements);
  const line = (type: 'NoDressing' | 'CreatureDied'): string | undefined => {
    const event = w.events(type).find((e) => e['id'] === hurt);
    return event === undefined ? undefined : log.announce(event, w.readers, w.tick)?.line.text;
  };
  return { w, world, depot, medic, hurt, other, stack, cut, items, forSale, bandaged, line, name: world.entities.get(hurt, C.Creature)!.name };
}

describe('a wound takes cloth off the trade', () => {
  it('one cloth of the stack at the depot dresses it, the rest stays for sale, and no alert is raised', () => {
    const f = hall('last-cloth-one', 10);
    f.w.step(2);
    f.cut(f.hurt);
    f.w.until(() => f.w.events('TreatmentDone').some((e) => e['patientId'] === f.hurt && e['kind'] === 'stop_bleeding'), TICKS_PER_DAY / 2);
    expect(f.bandaged(f.hurt)).toBe(true);
    expect(f.forSale()).toBe(9);
    expect(f.items.get(f.stack)).toMatchObject({ count: 9, containerId: f.depot });
    expect(f.w.events('NoDressing')).toHaveLength(0);
  });

  it('two wounded take two, and a light cut takes none', () => {
    const f = hall('last-cloth-two', 10);
    f.w.step(2);
    f.cut(f.hurt);
    f.cut(f.other);
    f.w.step(2);
    expect(f.forSale()).toBe(8);
    const light = hall('last-cloth-light', 10);
    light.w.step(2);
    light.cut(light.hurt, 3);
    light.w.step(20);
    expect(light.forSale()).toBe(10);
  });

  it('cloth of the hall that lies nearer is taken first', () => {
    const f = hall('last-cloth-near', 10);
    f.w.spawnItem('cloth', 'flax_cloth', f.w.index(16, 12, Z), 1);
    f.w.step(2);
    f.cut(f.hurt);
    f.w.until(() => f.bandaged(f.hurt) && f.w.events('TreatmentDone').length > 0, TICKS_PER_DAY / 2);
    expect(f.forSale()).toBe(10);
  });

  it('so is one at the depot, when the hall\'s other cloth lies far beyond it', () => {
    const f = hall('last-cloth-far', 10);
    const far = f.w.spawnItem('cloth', 'flax_cloth', f.w.index(90, 90, Z), 3);
    f.w.step(2);
    f.cut(f.hurt);
    f.w.until(() => f.w.events('TreatmentDone').some((e) => e['patientId'] === f.hurt && e['kind'] === 'stop_bleeding'), TICKS_PER_DAY / 2);
    expect(f.forSale()).toBe(9);
    expect(f.items.get(far)?.count).toBe(3);
  });

  it('a tame animal is bandaged with it too', () => {
    const f = hall('last-cloth-dog', 4);
    f.w.setLabor(f.medic, 'animal_care');
    const dog = f.w.spawnTame('dog', f.w.index(16, 10, Z));
    f.w.step(2);
    f.cut(dog, 9);
    f.w.until(() => f.w.events('TreatmentDone').some((e) => e['patientId'] === dog), TICKS_PER_DAY / 2);
    expect(f.forSale()).toBe(3);
  });

  it('cloth on its way to the depot is taken from the hauler\'s load, or with its haul when it is the last', () => {
    for (const n of [5, 1]) {
      const f = hall(`last-cloth-way-${n}`, 1);
      f.world.services.items!.destroy(f.stack, 'test');
      const load = f.w.spawnItem('cloth', 'flax_cloth', f.w.index(50, 10, Z), n);
      const hauler = f.w.spawnDwarf({ at: f.w.index(48, 10, Z) });
      f.w.setLabor(hauler, 'medicine', false);
      expect(f.world.applyCommand({ type: 'MoveToDepot', depotId: f.depot, itemIds: [load] }).ok).toBe(true);
      f.w.until(() => (f.items.get(load)?.carriedBy ?? 0) !== 0, 500);
      f.cut(f.hurt);
      f.w.until(() => f.w.events('TreatmentDone').some((e) => e['patientId'] === f.hurt && e['kind'] === 'stop_bleeding'), TICKS_PER_DAY / 2);
      expect(f.bandaged(f.hurt)).toBe(true);
      expect(f.forSale()).toBe(n - 1);
      expect(f.w.readers.of<JobsReader>('11').byKey(`depot:${load}`)).toBeUndefined();
    }
  });

  it('where nobody can reach the depot, the alert, the card and the death say that the cloth lies there', () => {
    const f = hall('last-cloth-walled', 10);
    for (let x = 27; x <= 36; x += 1) for (let y = 7; y <= 16; y += 1) if (x === 27 || x === 36 || y === 7 || y === 16) f.w.carve(f.w.index(x, y, Z), TileKind.Wall, 1);
    f.w.step(2);
    f.cut(f.hurt);
    f.cut(f.hurt, 10);
    f.w.until(() => f.w.events('NoDressing').length > 0, TICKS_PER_DAY / 4);
    expect(f.w.events('NoDressing')).toEqual([{ type: 'NoDressing', id: f.hurt, reason: 'dressing_out_of_reach', depotId: f.depot }]);
    expect(f.line('NoDressing')).toBe(`${f.name} is bleeding and the cloth is at Trade depot #1, where no medic can reach it: keep cloth in the hospital.`);
    expect(careLine(f.w.readers, f.w.game.registry, strings, f.hurt)?.text).toBe('Care: bleeding, and the cloth is at Trade depot #1, where no medic can reach it.');
    f.w.until(() => f.w.events('CreatureDied').length > 0, TICKS_PER_DAY);
    expect(f.line('CreatureDied')).toBe(`${f.name} has bled to death: the cloth was at the depot, where no medic could reach it. Keep cloth in the hospital.`);
    expect(f.forSale()).toBe(10);
  });
});
