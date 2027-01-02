/**
 * T-1948, 16 § Squads, *Brought in* (play-test 76): soldiers lay senseless for hours before a door the alert had locked, a comrade beside
 * them and the medic behind it, and bled to death. The door opens for the two of them while no foe is near, and locks again.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C, type Motion, type Wound } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { ALERT_LOCK_GRACE_TICKS } from '@systems/defense/constants';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { computeLayout } from '@render/cellbuffer';
import { TestWorld } from '../../scenarios/test-world';
import { HALL_Z, Z } from '../../scenarios/three_years_fortress';
import { keymap, strings } from '../ui/ui-fixture';

/**
 * A hall x24..35, y20..26 with its hearth, a hospital and cloth; a corridor west along y23 with a door at x22 that locks on the alert, and with
 * `hatch` one over the stair's head too; the stair goes up to the open at x20. A squad of two is posted outside, and the alert has locked the doors.
 */
function hall(seed: string, how: { hatch?: boolean; inside?: boolean; bleed?: number; y?: number } = {}) {
  const y = how.y ?? 30;
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(24, 20, HALL_Z, 12, 7);
  w.digRoom(20, 23, HALL_Z, 4, 1);
  w.carve(w.index(20, 23, Z), TileKind.StairsDown);
  for (let z = HALL_Z + 1; z < Z; z += 1) w.carve(w.index(20, 23, z), TileKind.StairsUpDown);
  w.carve(w.index(20, 23, HALL_Z), TileKind.StairsUp);
  for (let y = 19; y <= 27; y += 1) for (let x = 19; x <= 36; x += 1) w.discover(w.index(x, y, HALL_Z));
  w.build('hearth', w.index(28, 23, HALL_Z), 'granite');
  const bed = w.index(33, 21, HALL_Z);
  w.build('bed', bed, 'oak');
  w.build('chest', w.index(34, 21, HALL_Z), 'oak');
  w.zone('hospital', [bed, w.index(34, 21, HALL_Z), w.index(33, 22, HALL_Z), w.index(34, 22, HALL_Z)]);
  w.spawnItem('cloth', 'flax_cloth', w.index(32, 22, HALL_Z), 8);
  const door = w.build('door', w.index(22, 23, HALL_Z), 'oak');
  const hatch = how.hatch === true ? w.build('hatch', w.index(20, 23, Z), 'oak') : 0;
  w.step(1);
  const command = (cmd: Record<string, unknown>): void => { expect(w.game.world.applyCommand(cmd as never), JSON.stringify(cmd)).toMatchObject({ ok: true }); };
  command({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' });
  if (hatch !== 0) command({ type: 'SetHatchMode', buildingId: hatch, mode: 'lock_on_alert' });
  const medic = w.spawnDwarf({ at: w.index(30, 24, HALL_Z), skills: { medicine: 8 } });
  w.spawnDwarf({ at: w.index(30, 25, HALL_Z) });
  const soldier = w.spawnDwarf({ at: w.index(22, y, Z) });
  const comrade = w.spawnDwarf({ at: how.inside === true ? w.index(26, 24, HALL_Z) : w.index(23, y, Z) });
  const { entities } = w.game.world;
  const squads = [soldier, comrade].map((id, k) => {
    command({ type: 'CreateSquad', name: `Guard ${k}`, leaderId: id });
    const squadId = entities.with(C.Squad).at(-1) as EntityId;
    command({ type: 'SetSquadMode', squadId, mode: 'active' });
    command({ type: 'SetSquadStation', squadId, tile: id === comrade && how.inside === true ? w.index(26, 24, HALL_Z) : w.index(22 + k, y, Z) });
    return squadId;
  });
  command({ type: 'SetAlert', level: 'hearth' });
  w.step(ALERT_LOCK_GRACE_TICKS + 30);
  const homes = w.readers.of<BuildingsReader>('14');
  const locked = (id: EntityId): boolean => homes.mechanismState(id) === 'locked';
  expect(locked(door)).toBe(true);
  const fell = (awake = false): void => {
    const body = entities.get(soldier, C.Body)!;
    const wound: Wound = {
      type: 'cut', severity: 'serious', bleed: how.bleed ?? 2, pain: 10, healRemaining: 3000, damage: 6, bandaged: false, sutured: false, splinted: false, cleaned: false, dressed: false,
      infected: false, infectedSince: 0, createdTick: w.tick,
    };
    body.parts[0]!.wounds.push(wound);
    body.blood = Math.floor(body.maxBlood * (awake ? 0.6 : 0.39));
    body.conscious = awake;
    w.game.world.emit({ type: 'DamageDealt', defenderId: soldier, attackerId: 0, part: 'torso', damageType: 'edge', amount: 1 });
  };
  const goblin = (x: number, y: number): EntityId => {
    const party = entities.create('party');
    const id = w.spawnCreature('gloam_warrior', w.index(x, y, Z), 'hostile:gloam');
    entities.add(id, C.Hostile, { partyId: party, role: 'raider', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    entities.add(id, C.Motion, { ...(entities.get(id, C.Motion) as Motion), speed: 0 });
    return id;
  };
  const at = (id: EntityId): { x: number; y: number; z: number } => entities.get(id, C.Position)!;
  return { w, door, hatch, bed, medic, soldier, comrade, squads, locked, fell, goblin, at, entities };
}

const abed = (f: ReturnType<typeof hall>): boolean => f.at(f.soldier).x === 33 && f.at(f.soldier).y === 21 && f.at(f.soldier).z === HALL_Z;

describe('T-1948 a soldier who lies outside the locked doors is brought in', () => {
  it('a comrade beside him carries him to the hospital before he bleeds to death, and the door locks behind them', () => {
    const f = hall('t1948-carry');
    f.fell();
    let opened = false;
    let medicOut = false;
    f.w.until(() => {
      opened ||= !f.locked(f.door);
      medicOut ||= f.at(f.medic).x < 23;
      return !f.entities.alive(f.soldier) || abed(f);
    }, 1500);
    expect(f.entities.alive(f.soldier)).toBe(true);
    expect(opened).toBe(true);
    expect(medicOut, 'the medic waits behind the door').toBe(false);
    expect(f.locked(f.door)).toBe(true);
    expect(f.w.events('CarryInBegan')).toHaveLength(1);
    expect(f.entities.get(f.squads[0] as EntityId, C.Squad)?.carryIn).toBeUndefined();
    f.w.step(300);
    expect(f.entities.alive(f.soldier)).toBe(true);
    expect(f.entities.get(f.comrade, C.Soldier)?.onDuty).toBe(true);
  });

  it('through two doors in a row, and the outer one locks as they are past it', () => {
    const f = hall('t1948-two', { hatch: true, bleed: 1 });
    expect(f.locked(f.hatch)).toBe(true);
    f.fell();
    let between = false;
    f.w.until(() => {
      between ||= f.locked(f.hatch) && !f.locked(f.door);
      return !f.entities.alive(f.soldier) || abed(f);
    }, 1500);
    expect(f.entities.alive(f.soldier)).toBe(true);
    expect(between).toBe(true);
    expect([f.locked(f.hatch), f.locked(f.door)]).toEqual([true, true]);
  });

  it('with nobody outside, a comrade on duty inside goes out for him', () => {
    const f = hall('t1948-inside', { inside: true, bleed: 1 });
    f.fell();
    f.w.until(() => !f.entities.alive(f.soldier) || abed(f), 1500);
    expect(f.entities.alive(f.soldier)).toBe(true);
    expect(f.locked(f.door)).toBe(true);
  });

  it('one who bleeds on his feet walks in by himself', () => {
    const f = hall('t1948-walks');
    f.fell(true);
    f.w.until(() => !f.entities.alive(f.soldier) || abed(f), 1500);
    expect(f.entities.alive(f.soldier)).toBe(true);
    expect(f.w.events('CarryInBegan')[0]).toMatchObject({ dwarfId: f.soldier, bearerId: 0, doorId: f.door });
    f.w.step(20);
    expect(f.locked(f.door)).toBe(true);
  });

  it('T-1969: from any distance while no foe is in his sight, and not with one in it', () => {
    const f = hall('t1969-far', { y: 62, bleed: 1 });
    f.fell(true);
    // Inside, he is bandaged where he is met.
    f.w.until(() => f.w.events('CarryInBegan').length > 0 && !f.entities.has(f.soldier, C.Patient), 1500);
    expect(f.entities.alive(f.soldier)).toBe(true);
    expect(f.w.events('CarryInBegan')[0]).toMatchObject({ dwarfId: f.soldier, bearerId: 0, doorId: f.door });
    f.w.step(20);
    expect(f.locked(f.door)).toBe(true);
    const seen = hall('t1969-far-seen', { y: 62 });
    seen.goblin(22, 74);
    seen.fell(true);
    seen.w.step(60);
    expect(seen.w.events('CarryInBegan')).toHaveLength(0);
  });

  it('a tired comrade goes neither to bed nor to other work before he has carried him in, and nobody is told twice', () => {
    // A hall of play-test 74: every twenty ticks a comrade was named, went about something else, and the door never came to open.
    const f = hall('t1948-glance', { bleed: 1 });
    f.entities.get(f.comrade, C.Needs)!.rest = 82;
    f.fell();
    const does = new Set<string>();
    f.w.until(() => {
      const brain = f.entities.get(f.comrade, C.Brain)!;
      if (f.entities.get(f.squads[0] as EntityId, C.Squad)?.carryIn !== undefined) does.add(`${brain.behavior} ${brain.activity}`);
      return !f.entities.alive(f.soldier) || abed(f);
    }, 1500);
    expect([...does].filter((x) => !x.startsWith('duty')).sort()).toEqual(['work Carry patient', 'work On duty']);
    expect(f.entities.alive(f.soldier)).toBe(true);
    expect(f.w.events('CarryInBegan')).toHaveLength(1);
  });

  it('not while a great beast that is let be goes for somebody near him', () => {
    const f = hall('t1948-beast');
    const beast = f.goblin(26, 31);
    const h = f.entities.get(beast, C.Hostile)!;
    h.quiet = true;
    f.fell();
    // In the hall of play-test 67 a rime wyrm fought two dwarves beside him.
    for (let k = 0; k < 60; k += 1) { h.behaviorState = 'attack'; f.w.step(1); }
    expect(f.w.events('CarryInBegan')).toHaveLength(0);
    for (let k = 0; k < 30; k += 1) { h.behaviorState = 'loiter'; f.w.step(1); }
    expect(f.w.events('CarryInBegan')).toHaveLength(1);
  });

  it('not while somebody has his bandage in hand', () => {
    const f = hall('t1948-medic-out');
    expect(f.w.game.movement.teleport(f.medic, f.w.index(28, 30, Z))).toBe(true);
    f.w.spawnItem('cloth', 'flax_cloth', f.w.index(29, 30, Z), 3);
    f.w.step(1);
    f.fell();
    f.w.step(40);
    const body = f.entities.get(f.soldier, C.Body)!;
    f.w.until(() => body.parts[0]!.wounds.every((w) => w.bandaged) || f.w.events('CarryInBegan').length > 0, 300);
    expect(f.w.events('CarryInBegan')).toHaveLength(0);
    expect(f.entities.get(f.soldier, C.Body)!.parts[0]!.wounds.every((w) => w.bandaged)).toBe(true);
  });

  it('not one who would bleed to death on the way', () => {
    const f = hall('t1948-late', { inside: true, bleed: 6 });
    f.fell();
    f.w.step(60);
    expect(f.locked(f.door)).toBe(true);
    expect(f.w.events('CarryInBegan')).toHaveLength(0);
  });

  it('not while a goblin on his feet is near the door', () => {
    const f = hall('t1948-foe');
    f.goblin(14, 23);
    f.fell();
    f.w.step(100);
    expect(f.locked(f.door)).toBe(true);
    expect(f.w.events('CarryInBegan')).toHaveLength(0);
  });

  it('a goblin nearer than the two of them shuts it again', () => {
    const f = hall('t1948-comes');
    f.fell();
    f.w.until(() => !f.locked(f.door), 100);
    f.goblin(18, 23);
    f.w.step(12);
    expect(f.locked(f.door)).toBe(true);
    expect(f.w.events('CarryInStopped')[0]).toMatchObject({ dwarfId: f.soldier, doorId: f.door, foes: 1 });
    expect(f.entities.get(f.squads[0] as EntityId, C.Squad)?.carryIn).toBeUndefined();
  });

  it('the log says who brings him in and which door opens, and when it shuts on them, and its page why it is open', () => {
    const f = hall('t1948-said');
    const host: FortressHost = {
      readers: f.w.readers, registry: f.w.game.registry, ui: defaultUiState(Z), submit: (c) => { f.w.submit(c); },
      speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(120, 60, true), precondition: () => true,
      registeredPanels: () => f.w.game.world.registrations.panels, announcements: () => f.w.game.world.registrations.announcements, now: () => 1000,
    };
    const screen = new FortressScreen(host, keymap, strings);
    f.w.game.world.onEvents((batch) => screen.onEvents(batch));
    const [who, by] = [f.soldier, f.comrade].map((id) => f.entities.get(id, C.Creature)?.name ?? '');
    const said = (re: RegExp): string[] => screen.log.lines.filter((l) => re.test(l.text)).map((l) => l.text);
    f.fell();
    f.w.step(6);
    expect(said(/shut outside/)).toHaveLength(1);
    f.w.until(() => !f.locked(f.door), 100);
    expect(said(/brings/)).toEqual([`${by} brings ${who} in: Door #1 opens for them.`]);
    screen.openBuilding(f.door);
    expect(screen.building.lines(screen.ctx, () => {}).map((l) => l.text)).toContain('Open for a wounded soldier. It locks again once they are in.');
    f.goblin(18, 23);
    f.w.step(15);
    expect(said(/shuts again/)).toEqual([`Foes came too near: Door #1 shuts again, and ${who} is still outside. [m] [1] opens it.`]);
    expect(screen.log.lines.filter((l) => /shut outside/.test(l.text)).reduce((n, l) => n + l.count, 0), 'nobody is told of twice').toBe(1);
  });

  it('the all-clear and a mode set anew leave no door marked', () => {
    const f = hall('t1948-calm');
    f.fell();
    f.w.until(() => !f.locked(f.door), 100);
    const marked = (): unknown => f.w.readers.of<BuildingsReader>('14').get(f.door)?.settings['carryIn'];
    expect(marked()).toBe(true);
    expect(f.w.game.world.applyCommand({ type: 'SetAlert', level: 'calm' }).ok).toBe(true);
    f.w.step(12);
    expect(marked()).toBeUndefined();
    expect(f.locked(f.door)).toBe(false);
  });

  it('a game saved while the door stands open for them plays on the same', async () => {
    const f = hall('t1948-save');
    f.fell();
    f.w.until(() => !f.locked(f.door), 100);
    f.w.step(20);
    const { game } = await roundTrip(f.w.game);
    f.w.step(200);
    game.step(200);
    expect(game.hash()).toBe(f.w.hash());
  });
});
