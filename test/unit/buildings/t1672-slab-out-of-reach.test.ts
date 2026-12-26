/** T-1672, 14 § Burial: a slab bears the name of a dead dwarf whose body nobody can reach; one that can be reached waits for its coffin. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { AnnouncementLog } from '@ui/announcements';
import { slabState } from '@ui/panels/slab';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from '../ui/ui-fixture';

const Z = 32;

/** One dwarf dead behind walls, one dead in the open, one alive, and a blank slab standing. */
function world(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const living = w.spawnDwarf({ at: w.index(30, 30, Z), skills: { engraving: 5 } });
  const die = (x: number, name: string): EntityId => {
    const id = w.spawnDwarf({ at: w.index(x, 20, Z), name });
    w.step(1);
    w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'blunt', amount: w.game.world.entities.get(id, C.Body)!.parts[1]!.maxHp * 2 });
    w.until(() => w.events('CorpseCreated').some((e) => e['creatureId'] === id), 60);
    return id;
  };
  const shut = die(20, 'Gorm Copperfoot');
  for (let y = 19; y <= 21; y += 1) for (let x = 19; x <= 21; x += 1) if (x !== 20 || y !== 20) w.game.world.services.terrain.setKind(w.index(x, y, Z), TileKind.Wall, 1);
  for (let x = 19; x <= 21; x += 1) for (let y = 19; y <= 21; y += 1) w.game.world.services.terrain.setKind(w.index(x, y, Z + 1), TileKind.Floor, 1);
  w.step(2);
  const slab = w.spawnItem('memorial_slab', 'granite', w.index(31, 31, Z));
  return { w, living, shut, slab, die, buildings: w.readers.of<BuildingsReader>('14') };
}

describe('T-1672 a slab for one who cannot be reached', () => {
  it('says from when, takes the name that day, and lays him to rest', () => {
    const { w, shut, slab, buildings } = world('t1672-shut');
    const ctx = { readers: w.readers, registry, strings };
    expect([buildings.memorialEligible(shut), buildings.memorialSoon().map((d) => d.name)]).toEqual([false, ['Gorm Copperfoot']]);
    expect(slabState(ctx, slab, false).text).toMatch(/Gorm Copperfoot lies where no one can reach: a slab may bear the name from Spring \d+\.$/);
    w.step((buildings.memorialSoon()[0]?.from ?? 0) - w.tick);
    expect([buildings.memorialEligible(shut), buildings.memorialSoon()]).toEqual([true, []]);
    // The burial line names the slab, and comes again after a week.
    const log = new AnnouncementLog(strings, registry);
    const told = Array.from({ length: 9 }, (_, d) => log.unburiedAlert(w.readers, w.tick + 1 + d * TICKS_PER_DAY)?.line.text);
    expect(told.flatMap((t, d) => (t === undefined ? [] : [d]))).toEqual([0, 7]);
    expect(told[0]).toContain('Gorm Copperfoot lies where no one can reach (20,20,z32); a memorial slab [b > Furniture] can stand in for a grave.');
    expect(w.game.world.applyCommand({ type: 'NameSlab', itemId: slab, dwarfId: shut }).ok).toBe(true);
    w.until(() => w.events('SlabNamed').length > 0, 4000);
    expect(slabState(ctx, slab, false).text).toBe('Bears the name of Gorm Copperfoot. Place it [b > Furniture] to give rest.');
    w.build('memorial_slab', w.index(33, 33, Z), 'granite', 0, slab);
    w.until(() => w.events('Buried').length > 0, 20);
    expect(w.events('Buried')).toMatchObject([{ dwarfId: shut, coffinId: 0 }]);
  });

  it('holds a body that can be reached to the coffin', () => {
    const { w, slab, die, buildings } = world('t1672-open');
    const open = die(26, 'Ingrid Shaletongue');
    w.step(5 * TICKS_PER_DAY);
    expect(buildings.memorialEligible(open)).toBe(false);
    expect(buildings.memorialSoon()).toEqual([]);
    expect(w.game.world.applyCommand({ type: 'NameSlab', itemId: slab, dwarfId: open }).ok).toBe(false);
  });
});
