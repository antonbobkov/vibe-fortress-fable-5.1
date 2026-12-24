import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import { contentRegistry } from '@content/loader';
import type { EntityId } from '@core/types';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { CombatReader } from '@systems/combat/reader';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { TestWorld } from '../scenarios/test-world';
import { HALL_Z, LINE_HOSTILE_LEVELS, Z, checkFortressDefense, innerRingTiles, type FortressState } from '../scenarios/three_years_fortress';

/**
 * T-1306: on `three-years-p4-5` at shift 0 (day 237) a sprung ambush's goblin archer came into the gatehouse shaft,
 * where the squad, armed with training swords, could not hurt it. The script keeps its squads at the gatehouse stair
 * while a hostile stands in front of the second line (T-1175), and the alert locked the line: Katla Hearthaxe fought
 * the archer there for five days, her thirst at 100 for twenty hours with the fortress's drink behind the line
 * (`dwarf.frozen-2d`). A dwarf in front of the line at a critical thirst or hunger is now let in, as a player who saw
 * it would, whatever stands in front of the line with it.
 */
const cx = 40;
const cy = 40;
const sx = cx + 6;
const sy = cy + 6;

/** T-518's gatehouse with its second line built, the squad on the gatehouse stair. */
function gatehouse(seed: string): { w: TestWorld; state: FortressState; squadId: number; soldiers: EntityId[] } {
  const w = new TestWorld({ seed, registry: contentRegistry() });
  w.carve(w.index(sx, sy, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(sx, sy, z), TileKind.StairsUpDown);
  w.carve(w.index(sx, sy, HALL_Z), TileKind.StairsUp);
  w.digRoom(sx - 6, sy - 2, HALL_Z, 5, 5);
  w.digRoom(sx + 2, sy - 2, HALL_Z, 6, 5);
  w.digRoom(sx - 1, sy, HALL_Z, 1, 1);
  w.digRoom(sx + 1, sy, HALL_Z, 1, 1);
  w.digRoom(sx, sy - 6, HALL_Z, 1, 6);
  w.digRoom(sx, sy + 1, HALL_Z, 1, 8);
  for (let y = sy - 8; y <= sy + 10; y += 1) for (let x = sx - 8; x <= sx + 9; x += 1) w.discover(w.index(x, y, HALL_Z));
  for (const [x, y] of [[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy], [sx + 1, sy], [sx - 1, sy + 1], [sx + 1, sy + 1]] as const) {
    w.build('wall', w.index(x, y, Z));
  }
  const south = w.build('door', w.index(sx, sy + 1, Z));
  const north = w.build('door', w.index(sx, sy - 1, Z));
  w.build('hearth', w.index(sx + 4, sy, HALL_Z));
  const hall: number[] = [];
  for (let y = sy - 2; y <= sy + 2; y += 1) for (let x = sx + 2; x <= sx + 7; x += 1) hall.push(w.index(x, y, HALL_Z));
  w.zone('hearth_hall', hall);
  w.spawnItem('drink', 'ale', w.index(sx - 4, sy, HALL_Z), 20);
  const soldiers = [0, 1].map(() => w.spawnDwarf({ at: w.index(sx, sy, Z) }));
  // Civilians in the halls, so the alert does not shut everybody out (the script fills its squad from the adults).
  for (let i = 0; i < 4; i += 1) w.spawnDwarf({ at: w.index(sx + 3 + i, sy + 1, HALL_Z) });
  expect(w.game.world.applyCommand({ type: 'CreateSquad', name: 'Gate Guard' }).ok).toBe(true);
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  expect(w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: soldiers }).ok).toBe(true);
  w.step(1);
  const state = {
    cx, cy, z: Z, hallZ: HALL_Z, placedIds: {}, economy: { phases: new Set(['gate walls']), specialists: {} },
    gateDoorId: south, gateDoorPlaced: true, gateDoorId2: north, gateDoorPlaced2: true, gateWallLostTick: 0,
    squadId, answered: '', lastDangerTick: -1, shutOut: false,
  } as unknown as FortressState;
  for (const t of innerRingTiles(w, state)) w.carve(t, TileKind.Floor);
  checkFortressDefense(w, state);
  const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
  for (const id of state.innerDoorIds ?? []) if (id !== 0) system.completeNow(id, 0, 0);
  checkFortressDefense(w, state);
  return { w, state, squadId, soldiers };
}

function raid(w: TestWorld, arrived: number): void {
  const ent = w.game.world.entities;
  const raider = w.spawnCreature('gloam_warrior', w.index(5, 5, Z), 'hostile:gloam');
  const party = ent.create('party');
  ent.add(party, C.Party, { civ: 'gloam', purpose: 'raid', members: [raider], leaderId: raider, state: 'loiter', goalTile: -1, goalEntity: 0, arrivedTick: arrived, stateSince: arrived, loot: [], edge: 'n' } as never);
}

const lineModes = (w: TestWorld, state: FortressState): (string | undefined)[] =>
  (state.innerDoorIds ?? []).map((id) => w.readers.of<BuildingsReader>('14').get(id)?.mode);

describe('T-1306: a dwarf shut in front of the second line at a critical thirst is let in', () => {
  it('opens the line for a thirsting soldier with a hostile in the shaft, and locks it once the thirst is served', () => {
    const { w, state, soldiers } = gatehouse('t1306-let-in');
    raid(w, w.tick);
    checkFortressDefense(w, state);
    expect(w.game.world.fortress.alert).toBe('hearth');
    w.step(ALERT_LOCK_GRACE_TICKS + 30);
    checkFortressDefense(w, state);
    expect(lineModes(w, state), 'the line locks on the alert').toEqual(['lock_on_alert', 'lock_on_alert', 'lock_on_alert', 'lock_on_alert']);
    // A hostile in the shaft, in front of the line, and a soldier there with it at a critical thirst.
    w.spawnCreature('gloam_archer', w.index(sx, sy, Z - 2), 'hostile:gloam');
    const katla = soldiers[0] as EntityId;
    const ent = w.game.world.entities;
    const at = ent.get(katla, C.Position)!;
    expect(at.z > HALL_Z, 'she stands in front of the line').toBe(true);
    checkFortressDefense(w, state);
    expect(lineModes(w, state), 'not thirsty yet: the line stays locked').toEqual(['lock_on_alert', 'lock_on_alert', 'lock_on_alert', 'lock_on_alert']);
    ent.add(katla, C.Needs, { ...ent.get(katla, C.Needs)!, thirst: 95 });
    checkFortressDefense(w, state);
    expect(lineModes(w, state), 'the line opens for her').toEqual(['open', 'open', 'open', 'open']);
    ent.add(katla, C.Needs, { ...ent.get(katla, C.Needs)!, thirst: 10 });
    checkFortressDefense(w, state);
    expect(lineModes(w, state), 'and locks once she has drunk').toEqual(['lock_on_alert', 'lock_on_alert', 'lock_on_alert', 'lock_on_alert']);
  });

  // T-1471: on `three-years-p4-3` at shift 150 (day 290) a raid's captain stood at the stair's foot, the raid on the
  // stair behind it; the line, opened for the thirsty in the shaft a dozen times, let it into the halls each time.
  it('keeps the line locked for her while a hostile stands at the stair\'s foot or on the stair just over it', () => {
    const { w, state, soldiers } = gatehouse('t1471-captain');
    raid(w, w.tick);
    checkFortressDefense(w, state);
    w.step(ALERT_LOCK_GRACE_TICKS + 30);
    checkFortressDefense(w, state);
    const ent = w.game.world.entities;
    const katla = soldiers[0] as EntityId;
    ent.add(katla, C.Needs, { ...ent.get(katla, C.Needs)!, thirst: 95 });
    const captain = w.spawnCreature('gloam_captain', w.index(sx, sy, HALL_Z), 'hostile:gloam');
    checkFortressDefense(w, state);
    expect(lineModes(w, state), 'a captain at the foot: locked').toEqual(['lock_on_alert', 'lock_on_alert', 'lock_on_alert', 'lock_on_alert']);
    w.movement.teleport(captain, w.index(sx, sy, HALL_Z + LINE_HOSTILE_LEVELS));
    checkFortressDefense(w, state);
    expect(lineModes(w, state), `on the stair ${LINE_HOSTILE_LEVELS} levels over it: locked`).toEqual(['lock_on_alert', 'lock_on_alert', 'lock_on_alert', 'lock_on_alert']);
    expect(Z - 2, 'T-1306\'s archer stood higher').toBeGreaterThan(HALL_Z + LINE_HOSTILE_LEVELS);
    w.movement.teleport(captain, w.index(sx, sy, Z - 2));
    checkFortressDefense(w, state);
    expect(lineModes(w, state), 'up the shaft (T-1306\'s case): she is let in').toEqual(['open', 'open', 'open', 'open']);
  });
});
