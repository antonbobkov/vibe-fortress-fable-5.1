/**
 * T-1533: a dwarf who left its squad hands the kit in under an alert too, once it stands behind the locks; a
 * patient in its bed hands in what it holds at once and keeps its armor (16 § Equipment, the kit handed in).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { TestWorld } from '../../scenarios/test-world';

/** A roofed room, x 30 to 34 on y 30, with a door at 29; a soldier with a sword and a helm in it, another dwarf beside it. */
function ward(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 29; x <= 35; x++) for (let y = 29; y <= 31; y++) for (const z of [Z, Z + 1]) {
    if (z === Z && y === 30 && x <= 34) w.map.setFlag(w.index(x, y, z), TileFlag.Outdoor, false);
    else w.game.world.services.terrain.setKind(w.index(x, y, z), TileKind.Wall, granite);
  }
  const door = w.build('door', w.index(29, 30, Z), 'granite');
  const old = w.spawnDwarf({ at: w.index(31, 30, Z) });
  const fresh = w.spawnDwarf({ at: w.index(33, 30, Z) });
  const sword = w.spawnItem('short_sword', 'iron', w.index(31, 30, Z));
  const apply = (cmd: Record<string, unknown>) => expect(w.game.world.applyCommand(cmd as never).ok, String(cmd['type'])).toBe(true);
  for (const id of [old, fresh]) for (const labor of ['mining', 'woodcutting', 'hauling']) apply({ type: 'SetLabor', dwarfId: id, labor, on: false });
  apply({ type: 'CreateSquad', name: 'Guard' });
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  const helm = w.spawnItem('helm', 'iron', w.index(31, 30, Z));
  const members = (ids: EntityId[]): void => apply({ type: 'SetSquadMembers', squadId, members: ids });
  members([old]);
  const kit = (id: EntityId) => { const e = w.game.world.entities.get(id, C.Equipment)!; return [e.weapon, e.armor.head]; };
  expect(kit(old)).toEqual([sword, helm]);
  return { w, door, old, fresh, sword, helm, apply, members, kit };
}

describe('T-1533 the kit handed in through a siege', () => {
  it('behind an unlocked door it stays; the hour after the door is locked the next soldier has it', () => {
    const f = ward('t1533-locks');
    f.apply({ type: 'SetAlert', level: 'watchful' });
    f.members([f.fresh]);
    f.w.step(TICKS_PER_HOUR + 1);
    expect(f.kit(f.old)).toEqual([f.sword, f.helm]);
    f.w.movement.teleport(f.old, f.w.index(31, 30, Z));
    f.w.movement.teleport(f.fresh, f.w.index(33, 30, Z));
    f.apply({ type: 'SetDoorMode', buildingId: f.door, mode: 'locked' });
    f.w.step(TICKS_PER_HOUR + 1);
    expect(f.kit(f.old)).toEqual([0, 0]);
    expect(f.kit(f.fresh)).toEqual([f.sword, f.helm]);
  });

  it('a patient in its bed gives the sword up at once and keeps its helm', () => {
    const f = ward('t1533-bed');
    f.apply({ type: 'SetAlert', level: 'watchful' });
    const bed = f.w.build('bed', f.w.index(32, 30, Z), 'granite');
    f.w.movement.teleport(f.old, f.w.index(32, 30, Z));
    f.w.game.world.entities.add(f.old, C.Patient, { hospitalZoneId: 0, bedId: bed, needs: [], admittedTick: f.w.tick });
    f.members([f.fresh]);
    expect(f.kit(f.old)).toEqual([0, f.helm]);
    expect(f.kit(f.fresh)[0]).toBe(f.sword);
  });
});
