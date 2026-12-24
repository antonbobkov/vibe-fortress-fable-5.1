/**
 * T-1515: a dwarf who left its squad kept the squad's weapon for good, and no command took it back. On
 * `three-years-p4-2` at shift 50 six soldiers fought one warrior with wooden swords for five days while the
 * militia they had replaced carried three short swords and two spears. 16 § Equipment now: a dwarf who
 * leaves a squad hands the kit in, at once or, in danger, at the first hour out of it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { C, ItemFlag } from '@core/components';
import type { EntityId } from '@core/types';
import type { CombatReader, CombatSystem } from '@systems/combat';
import type { CombatStateV1 } from '@systems/combat/state';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

/** Two dwarves and a squad of the first, who holds `weapon`. */
function squadOfOne(seed: string, weaponId = 'short_sword') {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const apply = (cmd: Record<string, unknown>) => expect(w.game.world.applyCommand(cmd as never).ok, String(cmd['type'])).toBe(true);
  const old = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Liv Hammerfall' });
  const fresh = w.spawnDwarf({ at: w.index(40, 40, Z), name: 'Hrolf Stonehand' });
  for (const id of [old, fresh]) for (const labor of ['mining', 'woodcutting', 'hauling', 'hunting']) apply({ type: 'SetLabor', dwarfId: id, labor, on: false });
  const weapon = w.spawnItem(weaponId, 'iron', w.index(31, 30, Z));
  apply({ type: 'CreateSquad', name: 'Guard' });
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  const members = (ids: EntityId[]) => apply({ type: 'SetSquadMembers', squadId, members: ids });
  const held = (id: EntityId): EntityId => w.game.world.entities.get(id, C.Equipment)?.weapon ?? 0;
  const item = (id: EntityId) => w.game.world.entities.get(id, C.Item)!;
  const dawn = (): void => { w.step(TICKS_PER_DAY - (w.tick % TICKS_PER_DAY) + 2); };
  return { w, apply, old, fresh, weapon, squadId, members, held, item, dawn };
}

describe('T-1515: a dwarf who leaves its squad hands the kit in', () => {
  it('a soldier who replaces another takes its sword', () => {
    const f = squadOfOne('t1515-replace');
    f.members([f.old]);
    expect(f.held(f.old)).toBe(f.weapon);
    f.members([f.fresh]);
    expect(f.held(f.old), 'the one who left holds nothing').toBe(0);
    expect(f.held(f.fresh), 'the one who joined holds the sword').toBe(f.weapon);
  });

  it('a disbanded squad\'s weapon, shield, armor and ammunition lie where the dwarf stands, free; its clothes stay on', () => {
    const f = squadOfOne('t1515-disband', 'crossbow');
    const extra = [f.w.spawnItem('helm', 'iron', f.w.index(32, 30, Z)), f.w.spawnItem('bolt', 'iron', f.w.index(33, 30, Z), 20)];
    const shirt = f.w.spawnItem('tunic', 'wool', f.w.index(34, 30, Z));
    const equip = f.w.game.world.entities.get(f.old, C.Equipment)!;
    f.w.game.world.services.items!.attachToCarrier(shirt, f.old);
    f.w.game.world.services.items!.setOwner(shirt, f.old);
    f.w.game.world.entities.add(f.old, C.Equipment, { ...equip, clothing: { ...equip.clothing, body: shirt } });
    f.apply({ type: 'SetSquadEquipment', squadId: f.squadId, equipment: { ranged: true, weaponClass: 'any' } });
    f.members([f.old]);
    for (const id of [f.weapon, ...extra]) expect(f.item(id).carriedBy, `${id} claimed`).toBe(f.old);
    f.apply({ type: 'DisbandSquad', squadId: f.squadId });
    const at = f.w.game.world.entities.get(f.old, C.Position);
    for (const id of [f.weapon, ...extra]) {
      expect(f.item(id).carriedBy).toBe(0);
      expect(f.item(id).ownerId).toBe(0);
      expect(f.item(id).flags & ItemFlag.Owned).toBe(0);
      expect(f.w.game.world.entities.get(id, C.Position)).toMatchObject({ x: at!.x, y: at!.y, z: at!.z });
    }
    expect(f.item(shirt).carriedBy, 'clothes are not kit').toBe(f.old);
  });

  it('keeps the axe it cuts wood with, and hands it in when it cuts none', () => {
    const cutter = squadOfOne('t1515-axe', 'axe');
    cutter.members([cutter.old]);
    cutter.apply({ type: 'SetLabor', dwarfId: cutter.old, labor: 'woodcutting', on: true });
    expect(cutter.held(cutter.old)).toBe(cutter.weapon);
    cutter.members([]);
    expect(cutter.held(cutter.old), 'a woodcutter').toBe(cutter.weapon);
    const none = squadOfOne('t1515-axe-none', 'axe');
    none.members([none.old]);
    expect(none.held(none.old)).toBe(none.weapon);
    none.members([]);
    expect(none.held(none.old), 'no woodcutter').toBe(0);
  });

  it('under the alert and in the open keeps its kit, through a save, until the first calm hour', () => {
    const f = squadOfOne('t1515-alert');
    f.members([f.old]);
    f.apply({ type: 'SetAlert', level: 'hearth' });
    f.members([]);
    expect(f.held(f.old)).toBe(f.weapon);
    f.dawn();
    expect(f.held(f.old), 'a dawn under the alert').toBe(f.weapon);
    const combat = f.w.game.world.services.combat as unknown as CombatSystem;
    const saved = JSON.parse(JSON.stringify(combat.serialize())) as CombatStateV1;
    expect(saved.kitOwed).toEqual([f.old]);
    combat.deserialize(saved);
    f.apply({ type: 'SetAlert', level: 'calm' });
    f.w.step(1);
    expect(f.held(f.old), 'calm, and the hour not yet over').toBe(f.weapon);
    f.w.step(TICKS_PER_HOUR);
    expect(f.held(f.old)).toBe(0);
    expect(f.item(f.weapon).ownerId).toBe(0);
    expect(combat.serialize().kitOwed, 'nothing owed').toBeUndefined();
  });

  it('put back in the squad before the hour is over it keeps its kit', () => {
    const f = squadOfOne('t1515-back');
    f.members([f.old]);
    f.apply({ type: 'SetAlert', level: 'hearth' });
    f.members([]);
    f.apply({ type: 'SetAlert', level: 'calm' });
    f.members([f.old]);
    f.dawn();
    expect(f.held(f.old)).toBe(f.weapon);
    expect((f.w.game.world.services.combat as unknown as CombatSystem).serialize().kitOwed).toBeUndefined();
  });

  it('a mark set on the sword in its hand counts once it is put down', () => {
    const f = squadOfOne('t1515-mark');
    f.members([f.old]);
    f.apply({ type: 'ForbidItem', itemId: f.weapon, on: true });
    f.w.step(10);
    expect(f.held(f.old), 'the mark takes nothing from a soldier').toBe(f.weapon);
    f.members([f.fresh]);
    expect(f.held(f.old)).toBe(0);
    expect(f.held(f.fresh), 'a forbidden sword is not issued').toBe(0);
  });
});
