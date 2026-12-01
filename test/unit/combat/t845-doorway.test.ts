/**
 * T-845: a squad behind a gate meets the breach (16 § Squads, At a doorway). A soldier on `pursue`
 * whose walk is about to pass a doorway (a door's tile, or a broken door's) with a hostile on it or
 * beside it on the far side does not go through. It waits on its own side at a place beside the
 * doorway, `CROWD_FREE` to a tile, nearest the doorway first; strikes what comes beside it; fights what
 * comes through. With no hostile there, under a kill order, or after `DOORWAY_WAIT_TICKS` with nothing
 * on the doorway or beside it, it goes.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { SQUAD_MAX_SIZE } from '@core/constants';
import { TileKind } from '@core/map3d';
import { CROWD_FREE } from '@core/path-constants';
import type { EntityId, TileIndex } from '@core/types';
import { DOORWAY_WAIT_TICKS, type CombatReader, type CombatStateV1, type CombatSystem, type SquadWithId } from '@systems/combat';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;
const DOOR = { x: 40, y: 40 };

/**
 * A wall along y 40 from x 30 to 50 with a door (or, with `door` false, a gap) at (40, 40), and `n`
 * soldiers of one squad on station at (40, 45), inside.
 */
function gate(seed: string, door = true, n = 1): { w: TestWorld; soldiers: EntityId[]; soldier: EntityId; squad: SquadWithId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let x = 30; x <= 50; x += 1) {
    if (x === DOOR.x) continue;
    const t = w.index(x, DOOR.y, Z);
    w.carve(t, TileKind.Wall);
    w.setBuildingBlock(t, true);
  }
  if (door) w.build('door', w.index(DOOR.x, DOOR.y, Z), 'granite');
  const station = w.index(40, 45, Z);
  const soldiers: EntityId[] = [];
  for (let k = 0; k < n; k += 1) soldiers.push(w.spawnDwarf({ at: w.index(37 + k, 46, Z), skills: { axe: 10, dodge: 10 } }));
  // Squads of at most SQUAD_MAX_SIZE, all on the one station.
  for (let s = 0; s * SQUAD_MAX_SIZE < n; s += 1) {
    w.game.world.applyCommand({ type: 'CreateSquad', name: `Guard ${s + 1}` });
    const squad = w.readers.of<CombatReader>('16').squads()[s] as SquadWithId;
    expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad.id, members: soldiers.slice(s * SQUAD_MAX_SIZE, (s + 1) * SQUAD_MAX_SIZE) }).ok).toBe(true);
    w.game.world.applyCommand({ type: 'SetSquadStation', squadId: squad.id, tile: station });
    w.game.world.applyCommand({ type: 'SetSquadMode', squadId: squad.id, mode: 'active' });
  }
  w.step(2);
  return { w, soldiers, soldier: soldiers[0] as EntityId, squad: w.readers.of<CombatReader>('16').squads()[0] as SquadWithId };
}

const combatOf = (w: TestWorld): CombatSystem => w.game.world.services.combat as unknown as CombatSystem;
const at = (w: TestWorld, id: EntityId): [number, number] => {
  const p = w.game.world.entities.get(id, C.Position)!;
  return [p.x, p.y];
};
/** A raider with no party: it stands where it is put and takes no target of its own. */
const raider = (w: TestWorld, x: number, y: number): EntityId => w.spawnCreature('gloam_warrior', w.index(x, y, Z), 'hostile:gloam');
const onDoorOrBeyond = (w: TestWorld, id: EntityId): boolean => at(w, id)[1] <= DOOR.y;
/** On its own side, on a tile that touches the doorway. */
const besideDoor = (w: TestWorld, id: EntityId): boolean => {
  const [x, y] = at(w, id);
  return y === DOOR.y + 1 && Math.abs(x - DOOR.x) <= 1;
};
const struck = (w: TestWorld, a: EntityId, d: EntityId): boolean =>
  w.events('AttackResolved').some((e) => e['attackerId'] === a && e['defenderId'] === d);

describe('T-845 a soldier waits beside a doorway with a hostile beyond it', () => {
  it('waits beside the door on its own side, at the first place, while a hostile stands beside it on the far side', () => {
    const { w, soldier } = gate('t845-wait');
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    w.step(Math.floor(DOORWAY_WAIT_TICKS * 0.9));
    expect(at(w, soldier), 'the place nearest the doorway, then by tile index').toEqual([39, 41]);
    expect(combatOf(w).targetOf(soldier), 'and keeps its target').toBe(foe);
    expect(w.events('AttackResolved').some((e) => e['attackerId'] === soldier), 'it struck nothing').toBe(false);
  });

  it('waiting soldiers spread over the tiles beside the doorway, CROWD_FREE to a tile, the rest behind', () => {
    const n = 3 * CROWD_FREE + 1;
    const { w, soldiers } = gate('t845-spread', true, n);
    const foe = raider(w, 40, 39);
    for (const s of soldiers) combatOf(w).setTarget(s, foe);
    w.step(Math.floor(DOORWAY_WAIT_TICKS * 0.9));
    const tiles = soldiers.map((s) => at(w, s).join(','));
    const count = new Map<string, number>();
    for (const t of tiles) count.set(t, (count.get(t) ?? 0) + 1);
    expect(Math.max(...count.values()), 'no more than CROWD_FREE to a tile').toBeLessThanOrEqual(CROWD_FREE);
    expect(soldiers.filter((s) => besideDoor(w, s)).length, `the three tiles touching the doorway are full: ${tiles.join(' ')}`).toBe(3 * CROWD_FREE);
    expect(soldiers.some((s) => onDoorOrBeyond(w, s)), 'none went through').toBe(false);
  });

  it('goes through when no hostile stands on or beside the door', () => {
    const { w, soldier } = gate('t845-none');
    const foe = raider(w, 40, 35);
    combatOf(w).setTarget(soldier, foe);
    const ticks = w.until((world) => onDoorOrBeyond(world, soldier), 80);
    expect(ticks, 'it steps onto the door without a wait').toBeLessThan(80);
  });

  it('goes on a kill order', () => {
    const { w, soldier, squad } = gate('t845-kill');
    const foe = raider(w, 40, 39);
    w.game.world.applyCommand({ type: 'SquadOrder', squadId: squad.id, order: { kind: 'kill', targetId: foe } });
    const ticks = w.until((world) => onDoorOrBeyond(world, soldier), 80);
    expect(ticks, 'it steps onto the door to reach the target it was ordered to kill').toBeLessThan(80);
  });

  it('goes after DOORWAY_WAIT_TICKS with nothing coming: no stalemate', () => {
    const { w, soldier } = gate('t845-stalemate');
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    w.until((world) => besideDoor(world, soldier), 80);
    w.step(DOORWAY_WAIT_TICKS - 10);
    expect(onDoorOrBeyond(w, soldier), 'still waiting').toBe(false);
    w.until((world) => onDoorOrBeyond(world, soldier), 80);
    expect(onDoorOrBeyond(w, soldier), 'it went through').toBe(true);
    w.until((world) => struck(world, soldier, foe), 200);
    expect(struck(w, soldier, foe), 'and fights its target').toBe(true);
  });

  it('strikes what comes onto the doorway beside it', () => {
    const { w, soldier } = gate('t845-strike');
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    w.until((world) => besideDoor(world, soldier), 80);
    w.step(5);
    const through = raider(w, 40, 40);
    w.step(2);
    expect(combatOf(w).targetOf(soldier), 'it takes the raider in the doorway').toBe(through);
    w.until((world) => struck(world, soldier, through), 60);
    expect(struck(w, soldier, through)).toBe(true);
    expect(besideDoor(w, soldier), 'from its own side').toBe(true);
  });

  it('fights what came through to its side', () => {
    const { w, soldier } = gate('t845-through');
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    w.until((world) => besideDoor(world, soldier), 80);
    w.step(5);
    const inside = raider(w, 42, 42);
    w.step(3);
    expect(combatOf(w).targetOf(soldier), 'it takes the raider on its side').toBe(inside);
    w.until((world) => struck(world, soldier, inside), 80);
    expect(struck(w, soldier, inside)).toBe(true);
  });

  it('a broken door\'s tile stays a doorway', () => {
    const { w, soldier } = gate('t845-breach', false);
    w.game.world.emit({ type: 'DoorBroken', id: 0, tile: w.index(DOOR.x, DOOR.y, Z), material: 'iron', by: 'ram' });
    w.step(1);
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    w.step(Math.floor(DOORWAY_WAIT_TICKS * 0.9));
    expect(besideDoor(w, soldier)).toBe(true);
  });

  it('an open gap that was never a door is no doorway', () => {
    const { w, soldier } = gate('t845-gap', false);
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    const ticks = w.until((world) => onDoorOrBeyond(world, soldier), 80);
    expect(ticks).toBeLessThan(80);
  });

  it('the wait and the breaches are saved; an older save has none', () => {
    const { w, soldier } = gate('t845-save', false);
    w.game.world.emit({ type: 'DoorBroken', id: 0, tile: w.index(DOOR.x, DOOR.y, Z), material: 'iron', by: 'ram' });
    const foe = raider(w, 40, 39);
    combatOf(w).setTarget(soldier, foe);
    w.until((world) => besideDoor(world, soldier), 80);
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
