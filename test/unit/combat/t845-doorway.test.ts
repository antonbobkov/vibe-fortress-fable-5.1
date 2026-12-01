/**
 * T-845: a squad behind a gate meets the breach one at a time (16 § Squads, At a doorway). A soldier
 * on `pursue` does not step onto a doorway (a door's tile, or a broken door's) while a hostile stands
 * beside it on the far side: it waits beside the doorway on its own side and strikes what comes
 * beside it. With no hostile beyond, under a kill order, or after `DOORWAY_WAIT_TICKS` with nothing
 * coming through, it goes.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { DOORWAY_WAIT_TICKS, type CombatReader, type CombatStateV1, type CombatSystem, type SquadWithId } from '@systems/combat';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;
const DOOR = { x: 40, y: 40 };

/**
 * A wall along y 40 from x 30 to 50 with a door (or, with `door` false, a gap) at (40, 40); a soldier
 * of a squad on station at (40, 45), inside.
 */
function gate(seed: string, door = true): { w: TestWorld; soldier: EntityId; squad: SquadWithId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let x = 30; x <= 50; x += 1) {
    if (x === DOOR.x) continue;
    const t = w.index(x, DOOR.y, Z);
    w.carve(t, TileKind.Wall);
    w.setBuildingBlock(t, true);
  }
  if (door) w.build('door', w.index(DOOR.x, DOOR.y, Z), 'granite');
  const at = w.index(40, 45, Z);
  const soldier = w.spawnDwarf({ at, skills: { axe: 10, dodge: 10 } });
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'Guard' });
  const squad = w.readers.of<CombatReader>('16').squads()[0] as SquadWithId;
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members: [soldier] });
  w.game.world.applyCommand({ type: 'SetSquadStation', squadId: squad.id, tile: at });
  w.game.world.applyCommand({ type: 'SetSquadMode', squadId: squad.id, mode: 'active' });
  w.step(2);
  return { w, soldier, squad };
}

const combatOf = (w: TestWorld): CombatSystem => w.game.world.services.combat as unknown as CombatSystem;
const at = (w: TestWorld, id: EntityId): [number, number] => {
  const p = w.game.world.entities.get(id, C.Position)!;
  return [p.x, p.y];
};
/** A raider with no party: it stands where it is put and takes no target of its own. */
const raider = (w: TestWorld, x: number, y: number): EntityId => w.spawnCreature('gloam_warrior', w.index(x, y, Z), 'hostile:gloam');
const onDoorOrBeyond = (w: TestWorld, id: EntityId): boolean => at(w, id)[1] <= DOOR.y;

describe('T-845 a soldier waits beside a doorway with a hostile beyond it', () => {
  it('waits on its own side of the door while a hostile stands beside it on the far side', () => {
    const { w, soldier } = gate('t845-wait');
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    w.step(Math.floor(DOORWAY_WAIT_TICKS * 0.9));
    expect(at(w, soldier), 'it stands beside the door on its own side').toEqual([40, 41]);
    expect(combatOf(w).targetOf(soldier), 'and keeps its target').toBe(foe);
    expect(w.events('AttackResolved').some((e) => e['attackerId'] === soldier), 'it struck nothing').toBe(false);
  });

  it('goes through when no hostile stands beside the door', () => {
    const { w, soldier } = gate('t845-none');
    const foe = raider(w, 40, 35);
    combatOf(w).setTarget(soldier, foe);
    const ticks = w.until((world) => onDoorOrBeyond(world, soldier), 60);
    expect(ticks, 'it steps onto the door without a wait').toBeLessThan(60);
  });

  it('goes on a kill order', () => {
    const { w, soldier, squad } = gate('t845-kill');
    const foe = raider(w, 40, 39);
    w.game.world.applyCommand({ type: 'SquadOrder', squadId: squad.id, order: { kind: 'kill', targetId: foe } });
    const ticks = w.until((world) => onDoorOrBeyond(world, soldier), 60);
    expect(ticks, 'it steps onto the door to reach the target it was ordered to kill').toBeLessThan(60);
  });

  it('goes after DOORWAY_WAIT_TICKS with nothing coming through: no stalemate', () => {
    const { w, soldier } = gate('t845-stalemate');
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    w.until((world) => at(world, soldier)[1] === 41, 60);
    w.step(DOORWAY_WAIT_TICKS - 10);
    expect(onDoorOrBeyond(w, soldier), 'still waiting').toBe(false);
    w.until((world) => onDoorOrBeyond(world, soldier), 60);
    expect(onDoorOrBeyond(w, soldier), 'it went through').toBe(true);
    w.until((world) => world.events('AttackResolved').some((e) => e['attackerId'] === soldier && e['defenderId'] === foe), 200);
    expect(w.events('AttackResolved').some((e) => e['attackerId'] === soldier && e['defenderId'] === foe), 'and fights its target').toBe(true);
  });

  it('strikes what comes through the door beside it', () => {
    const { w, soldier } = gate('t845-strike');
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    w.until((world) => at(world, soldier)[1] === 41, 60);
    w.step(5);
    const through = raider(w, 40, 40);
    w.step(2);
    expect(combatOf(w).targetOf(soldier), 'it takes the raider in the doorway').toBe(through);
    w.until((world) => world.events('AttackResolved').some((e) => e['attackerId'] === soldier && e['defenderId'] === through), 60);
    expect(w.events('AttackResolved').some((e) => e['attackerId'] === soldier && e['defenderId'] === through)).toBe(true);
    expect(at(w, soldier), 'from its own side').toEqual([40, 41]);
  });

  it('a broken door\'s tile stays a doorway', () => {
    const { w, soldier } = gate('t845-breach', false);
    w.game.world.emit({ type: 'DoorBroken', id: 0, tile: w.index(DOOR.x, DOOR.y, Z), material: 'iron', by: 'ram' });
    w.step(1);
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    w.step(Math.floor(DOORWAY_WAIT_TICKS * 0.9));
    expect(at(w, soldier)).toEqual([40, 41]);
  });

  it('an open gap that was never a door is no doorway', () => {
    const { w, soldier } = gate('t845-gap', false);
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    const ticks = w.until((world) => onDoorOrBeyond(world, soldier), 60);
    expect(ticks).toBeLessThan(60);
  });

  it('the wait and the breaches are saved; an older save has none', () => {
    const { w, soldier } = gate('t845-save', false);
    w.game.world.emit({ type: 'DoorBroken', id: 0, tile: w.index(DOOR.x, DOOR.y, Z), material: 'iron', by: 'ram' });
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    w.until((world) => at(world, soldier)[1] === 41, 60);
    w.step(3);
    const saved = combatOf(w).serialize();
    const door: TileIndex = w.index(DOOR.x, DOOR.y, Z);
    expect(saved.breaches).toEqual([door]);
    expect(saved.doorwayWaits?.map(([id, tile]) => [id, tile])).toEqual([[soldier, door]]);
    const older: CombatStateV1 = { ...saved };
    delete older.breaches;
    delete older.doorwayWaits;
    combatOf(w).deserialize(older);
    const again = combatOf(w).serialize();
    expect(again.breaches).toBeUndefined();
    expect(again.doorwayWaits).toBeUndefined();
  });
});
