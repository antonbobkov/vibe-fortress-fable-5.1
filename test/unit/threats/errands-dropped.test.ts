/** Errands that one rule begins and another calls off, on and on: a dwarf who stands there and never comes to it. */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { hourOf } from '@core/calendar';
import { C, type Party } from '@core/components';
import { PRIORITY_MAX, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { DefenseReader } from '@systems/defense';
import { FIRE_LINE_REFRESH_TICKS } from '@systems/defense/constants';
import { Activities } from '@systems/dwarves/activities';
import { FLED_AVOID_TICKS, THREAT_RADIUS } from '@systems/dwarves/constants';
import type { ItemsReader } from '@systems/items';
import type { JobBoard } from '@systems/jobs';
import { spawnHostileMember } from '@systems/threats/parties';
import { rect } from '../../scenarios/m1-helpers';
import { TestWorld } from '../../scenarios/test-world';
import { makeSquad } from '../../scenarios/wild-squad-arena';
import { G, hallOverCavern, TOP } from './hall-over-cavern';

describe('a drink in a cavern that is kept out of, for one in shelter', () => {
  /** A dwarf in the hall under the Hearth alarm, whose shelter reaches down a stair to the cavern, ale on the tiles given and a beast at the far end. */
  function sheltered(thirst: number, ...ale: (readonly [number, number, number])[]) {
    const { w, beast } = hallOverCavern();
    // The hearth hall is full, so he shelters outside it, by the stair.
    const others = w.readers.of<BuildingsReader>('14').hearthHallTiles().map((at) => w.spawnDwarf({ at }));
    const id = w.spawnDwarf({ at: w.index(12, 12, TOP) });
    for (const at of ale) w.spawnItem('drink', 'ale', w.index(...at), 5);
    w.step(1);
    const crawler = beast(57, 1, true);
    const at = w.index(57, 12, G);
    const cmd = (c: object): void => { expect(w.game.world.applyCommand(c as never)).toMatchObject({ ok: true }); };
    cmd({ type: 'KeepOutOfCavern', cavern: 1, on: true });
    cmd({ type: 'SetAlert', level: 'hearth' });
    for (const who of [id, ...others]) for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(who, need, 0);
    w.setNeed(id, 'thirst', thirst);
    const begun: TileIndex[] = [];
    const start = vi.spyOn(Activities.prototype, 'start');
    const run = (ticks: number): void => {
      for (let k = 0; k < ticks; k += 1) {
        start.mockClear();
        w.step(1);
        w.movement.teleport(crawler, at);
        start.mock.results.forEach((r, n) => { const [, who, need, b] = start.mock.calls[n]!; if (r.value === true && who === id && need === 'thirst') begun.push(b.targetTile); });
      }
      start.mockRestore();
    };
    const drunk = (): boolean => (w.game.world.entities.get(id, C.Needs)?.thirst ?? 100) < 40;
    return { w, id: id as EntityId, begun, run, drunk };
  }

  it('is left there while the thirst is not critical: he keeps to his shelter and begins nothing', () => {
    const { w, id, begun, run } = sheltered(56, [12, 12, G]);
    run(300);
    expect(begun).toEqual([]);
    expect(w.readers.of<{ activityText(id: EntityId): string }>('10').activityText(id)).toBe('Retreating');
  });

  it('is passed over for one farther off up here', () => {
    const { w, begun, run, drunk } = sheltered(56, [12, 12, G], [30, 12, TOP]);
    run(300);
    expect(new Set(begun)).toEqual(new Set([w.index(30, 12, TOP)]));
    // The word of the alarm has him choose once more.
    expect(begun.length).toBeLessThanOrEqual(2);
    expect(drunk()).toBe(true);
  });

  it('is gone for at a critical thirst only when there is none up here', () => {
    const up = sheltered(86, [12, 12, G], [40, 12, TOP]);
    up.run(300);
    expect(up.begun).toEqual([up.w.index(40, 12, TOP)]);
    expect(up.drunk()).toBe(true);
    const below = sheltered(86, [12, 12, G]);
    below.run(300);
    expect(below.begun).toEqual([below.w.index(12, 12, G)]);
    expect(below.drunk()).toBe(true);
  });
});

const Z = FLAT_TEST_SURFACE_Z;
const yard = (seed: string): TestWorld => new TestWorld({ seed: `errands-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

describe('work that is open and that he is not given', () => {
  it('under the fire of an archer counts for none: he goes for a talk meanwhile, where he stood and waited for it', () => {
    const w = yard('fire');
    const archer = w.spawnCreature('gloam_archer', w.index(30, 40, Z), 'hostile:gloam');
    w.game.world.entities.add(archer, C.Hostile, { partyId: 0, role: 'archer', behaviorState: 'wait', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    const bow = w.spawnItem('bow', 'yew', w.index(30, 40, Z), 1, 1);
    const shots = w.spawnItem('arrow', 'oak', w.index(30, 40, Z), 25, 1);
    for (const it of [bow, shots]) { w.game.world.services.items?.attachToCarrier(it, archer); w.game.world.services.items?.setOwner(it, archer); }
    w.game.world.entities.add(archer, C.Equipment, { weapon: bow, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: shots });
    const lies = w.index(40, 40, Z);
    w.spawnItem('helm', 'iron', lies);
    w.step(FIRE_LINE_REFRESH_TICKS + 1);
    expect(w.readers.of<DefenseReader>('19').underFire(lies)).toBe(true);
    const zoneId = w.zone('stockpile', [w.index(66, 40, Z), w.index(67, 40, Z)]);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId, filter: { categories: ['armor'] } })).toEqual({ ok: true });
    // Two of the yard, a few steps from each other, and a place to meet.
    w.zone('meeting_area', rect(w, 80, 42, Z, 4, 2));
    const [id, friend] = [80, 84].map((x) => w.spawnDwarf({ at: w.index(x, 40, Z) })) as [EntityId, EntityId];
    for (const who of [id, friend]) for (const need of ['hunger', 'thirst', 'rest', 'comfort', 'joy'] as const) w.setNeed(who, need, 0);
    for (const who of [id, friend]) w.setNeed(who, 'social', 70);
    w.step(5);
    const board = w.game.world.services.jobs as JobBoard;
    expect(board.ids.some((j) => board.jobs.get(j)?.state === 'open')).toBe(true);
    expect([board.hasUrgent(id, PRIORITY_MAX), board.hasWork(id)]).toEqual([false, false]);
    w.step(4 * TICKS_PER_HOUR);
    expect(w.game.world.entities.get(id, C.Needs)!.social).toBeLessThan(50);
  });

  it('behind forbidden tiles counts for none', () => {
    const w = yard('pocket');
    const id = w.spawnDwarf({ at: w.index(20, 40, Z) });
    const board = w.game.world.services.jobs as JobBoard;
    const cmd = (c: object): void => { expect(w.game.world.applyCommand(c as never)).toMatchObject({ ok: true }); };
    // A yard of three by three inside a ring that nobody is to enter, and a helm in it for a pile in it.
    const inner = rect(w, 39, 39, Z, 3, 3);
    const ring = rect(w, 38, 38, Z, 5, 5).filter((t) => !inner.includes(t));
    cmd({ type: 'SetTraffic', tiles: ring, mode: 'forbidden' });
    for (const x of [39, 40, 41]) w.spawnItem('helm', 'iron', w.index(x, 39, Z));
    // One within carries them, a helm at a time; the rest is open, and he outside is not to have it.
    const within = w.spawnDwarf({ at: w.index(40, 40, Z) });
    cmd({ type: 'SetStockpileFilter', zoneId: w.zone('stockpile', rect(w, 39, 41, Z, 3, 1)), filter: { categories: ['armor'] } });
    w.step(3);
    const open = (): boolean => board.ids.some((j) => board.jobs.get(j)?.state === 'open');
    expect(open()).toBe(true);
    expect([board.hasUrgent(id, PRIORITY_MAX), board.hasWork(id)]).toEqual([false, false]);
    cmd({ type: 'SetTraffic', tiles: ring, mode: 'normal' });
    w.step(3);
    expect([id, within].map((who) => w.game.world.entities.get(who, C.Worker)!.jobId !== 0)).toEqual([true, true]);
  });
});

describe('one in shelter whom another beats to the work there', () => {
  it('goes back to his shelter, and not out of it to talk', () => {
    const { w } = hallOverCavern();
    const hall = w.readers.of<BuildingsReader>('14').hearthHallTiles().filter((t) => w.readers.pathing.labelOf(t, 'walker') !== 0);
    const men = hall.slice(0, 3).map((at) => w.spawnDwarf({ at }));
    const needs = (): void => { for (const who of men) for (const need of ['hunger', 'thirst', 'rest', 'comfort', 'joy', 'social'] as const) w.setNeed(who, need, need === 'social' ? 75 : 0); };
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' })).toMatchObject({ ok: true });
    needs();
    const doing = (): string[] => men.map((id) => w.game.world.entities.get(id, C.Brain)!.behavior);
    w.step(20);
    expect(doing()).toEqual(['retreat', 'retreat', 'retreat']);
    // One thing to carry from one end of the hall to the other, and three who would.
    w.spawnItem('helm', 'iron', hall[0]!);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: w.zone('stockpile', [hall.at(-1)!]), filter: { categories: ['armor'] } } as never)).toEqual({ ok: true });
    const seen = new Set<string>();
    for (let k = 0; k < 2 * TICKS_PER_HOUR; k += 1) { needs(); w.step(1); for (const b of doing()) seen.add(b); }
    expect([...seen].sort()).toEqual(['retreat', 'work']);
  });
});

describe('what lies behind forbidden tiles', () => {
  /** A dwarf in the open with a yard of three by three near him, inside a ring that nobody is to enter. */
  function shutYard() {
    const w = yard('shut-yard');
    const id = w.spawnDwarf({ at: w.index(34, 40, Z) });
    const inner = rect(w, 39, 39, Z, 3, 3);
    expect(w.game.world.applyCommand({ type: 'SetTraffic', tiles: rect(w, 38, 38, Z, 5, 5).filter((t) => !inner.includes(t)), mode: 'forbidden' } as never)).toMatchObject({ ok: true });
    for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(id, need, 0);
    return { w, id };
  }

  it('is no drink for one outside: he goes to the one farther off', () => {
    const { w, id } = shutYard();
    w.spawnItem('drink', 'ale', w.index(40, 40, Z), 5);
    w.spawnItem('drink', 'ale', w.index(10, 40, Z), 5);
    w.setNeed(id, 'thirst', 70);
    w.step(6 * TICKS_PER_HOUR);
    expect(w.game.world.entities.get(id, C.Needs)!.thirst).toBeLessThan(40);
  });

  it('is no bed for one outside: he takes the one farther off, and with none lies down where he can', () => {
    for (const other of [true, false]) {
      const { w, id } = shutYard();
      w.build('bed', w.index(40, 40, Z), 'oak');
      const far = w.index(20, 40, Z);
      if (other) w.build('bed', far, 'oak');
      w.setNeed(id, 'rest', 85);
      w.step(3 * TICKS_PER_HOUR);
      expect(w.game.world.entities.get(id, C.Needs)!.rest).toBeLessThan(80);
      if (other) expect(w.movement.tileOf(id)).toBe(far);
    }
  });
});

describe('a load let fall in a cavern that is kept out of', () => {
  it('is work that counts for nobody, and says within the hour why nobody comes', () => {
    const { w, beast } = hallOverCavern();
    const id = w.spawnDwarf({ at: w.index(12, 12, TOP) });
    w.step(1);
    beast(57, 1, true);
    const cmd = (c: object): void => { expect(w.game.world.applyCommand(c as never)).toMatchObject({ ok: true }); };
    cmd({ type: 'KeepOutOfCavern', cavern: 1, on: true });
    w.step(1);
    const helm = w.spawnItem('helm', 'iron', w.index(30, 12, TOP));
    cmd({ type: 'SetStockpileFilter', zoneId: w.zone('stockpile', [w.index(14, 12, TOP)]), filter: { categories: ['armor'] } });
    const board = w.game.world.services.jobs as JobBoard;
    const haul = () => board.ids.map((j) => board.jobs.get(j)!).find((j) => j.target.ref === helm);
    w.until(() => w.game.world.entities.get(helm, C.Item)!.carriedBy === id, 200);
    // He is down there with it when he lets it fall.
    w.movement.teleport(id, w.index(12, 12, G));
    board.interrupt(id, true);
    expect(haul()?.state).toBe('open');
    let told = 0;
    for (let k = 0; k < 2 * TICKS_PER_HOUR + 5; k += 1) { w.step(1); if (board.hasWork(id)) told += 1; }
    expect(told).toBe(0);
    expect([haul()?.state, haul()?.blockedReason]).toEqual(['blocked', 'kept_out']);
    cmd({ type: 'KeepOutOfCavern', cavern: 1, on: false });
    w.step(3);
    expect(haul()?.state).not.toBe('blocked');
  });
});

describe('a medic at her drill while the wounded wait and a foe is in the halls', () => {
  it('stays with her squad: she is not sent to and fro between the two, tick by tick', () => {
    const w = new TestWorld({ seed: 'errands-medic', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const Z = FLAT_TEST_SURFACE_Z - 3;
    const ent = w.game.world.entities;
    // The foe is behind a wall of the street, a few steps off: heard and not seen.
    w.digRoom(4, 20, Z, 44, 5);
    w.digRoom(4, 26, Z, 20, 3);
    w.digRoom(23, 25, Z, 1, 1);
    const lair = w.index(12, 27, Z);
    for (let x = 6; x < 48; x += 6) w.zone('meeting_area', [w.index(x, 20, Z)]);
    const [medic, mate, hurt] = [6, 8, 12].map((x) => w.spawnDwarf({ at: w.index(x, 22, Z), skills: { medicine: 20 } })) as [EntityId, EntityId, EntityId];
    for (const id of [medic, mate, hurt]) for (const l of w.game.registry.table<{ id: string }>('labors').ids()) w.setLabor(id, l, l === 'medicine' && id === medic);
    const squadId = makeSquad(w, 'Guard', [medic, mate], false, w.index(6, 22, Z));
    for (const cmd of [{ type: 'SetSquadStation', squadId, tile: null }, { type: 'SetSquadMode', squadId, mode: 'train' }]) expect(w.game.world.applyCommand(cmd as never)).toMatchObject({ ok: true });
    const foe = w.spawnCreature('giant_cave_spider', lair, 'hostile:cavern');
    ent.add(foe, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'loiter', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 } as never);
    const combat = w.readers.of<CombatReader>('16');
    const step = (): void => { w.movement.teleport(foe, lair); w.step(1); };
    for (let k = 0; k < 10; k += 1) step();
    expect(combat.insideCall(medic)).toBe('near');
    w.game.world.emit({ type: 'DamageDealt', defenderId: hurt, attackerId: 0, part: 'left_arm', damageType: 'blunt', amount: 14 });
    for (const id of [medic, mate]) for (const need of ['hunger', 'thirst', 'rest', 'social', 'joy'] as const) w.setNeed(id, need, 0);
    // It is her hour to go to bed.
    w.setNeed(medic, 'rest', 45);
    ent.add(medic, C.Schedule, { ...ent.get(medic, C.Schedule)!, sleepStartHour: hourOf(w.tick) });
    let turns = 0;
    let was = combat.onDuty(medic);
    for (let k = 0; k < TICKS_PER_HOUR / 2; k += 1) {
      step();
      if (combat.onDuty(medic) !== was) { was = !was; turns += 1; }
    }
    expect(ent.has(hurt, C.Patient)).toBe(true);
    expect(turns).toBe(0);
  });
});

describe('the last splint a hospital wants', () => {
  it('lies where it was brought, and is not carried to the next hospital and back', () => {
    const w = new TestWorld({ seed: 'errands-splints', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const Z = FLAT_TEST_SURFACE_Z;
    const items = w.readers.of<ItemsReader>('13');
    w.spawnDwarf({ at: w.index(48, 24, Z) });
    const wards = [w.zone('hospital', rect(w, 50, 20, Z, 4, 2)), w.zone('hospital', rect(w, 60, 20, Z, 4, 2))];
    for (const zoneId of wards) expect(w.game.world.applyCommand({ type: 'SetHospitalSupplies', zoneId, wants: { splints: 1, crutches: 2 } })).toEqual({ ok: true });
    const things = [w.spawnItem('splint', 'oak', w.index(46, 24, Z)), w.spawnItem('crutch', 'oak', w.index(47, 24, Z)), w.spawnItem('crutch', 'oak', w.index(47, 25, Z))];
    let hauls = 0;
    w.game.world.onEvents((events) => { for (const e of events) if (e.type === 'JobCreated' && e['jobType'] === 'haul_to_stockpile') hauls += 1; });
    w.step(3000);
    expect(things.map((t) => items.stockpileAt(items.tileOf(t)) !== 0)).toEqual([true, true, true]);
    expect(hauls).toBe(3);
  });
});

describe('a raider who waits before the hall and sees a thing to take', () => {
  it('goes to it, though the way dips down a step where he sees nothing of it', () => {
    const w = new TestWorld({ seed: 'errands-loot', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const Z = FLAT_TEST_SURFACE_Z;
    const ent = w.game.world.entities;
    // A wall across the land with one way through it: down a ramp, a step along and up again.
    for (let y = 0; y < w.map.h; y += 1) for (const x of [29, 30, 31]) w.carve(w.index(x, y, Z), TileKind.Wall);
    for (const x of [29, 30, 31]) w.carve(w.index(x, 40, Z), TileKind.Open);
    for (const x of [29, 31]) w.carve(w.index(x, 40, Z - 1), TileKind.Ramp);
    w.carve(w.index(30, 40, Z - 1), TileKind.Floor);
    expect(w.reachable(w.index(33, 40, Z), w.index(27, 40, Z))).toBe(true);
    const goalTile = w.index(37, 40, Z);
    const partyId = ent.create('party');
    const party: Party = { civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'loiter', goalTile, goalEntity: 0, arrivedTick: 0, stateSince: 0, loot: [], edge: 'n', size: 2 };
    ent.add(partyId, C.Party, party);
    const [leader, raider] = [goalTile, w.index(33, 40, Z)].map((at) => spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'gloam_warrior', 'warriors', at, 3, false)) as [EntityId, EntityId];
    party.leaderId = leader;
    const goblet = w.spawnItem('axe', 'iron', w.index(27, 40, Z));
    w.step(400);
    expect(ent.get(goblet, C.Item)?.carriedBy).toBe(raider);
  });
});

describe('a soldier called to his squad as he runs from a foe', () => {
  it('turns to it at once, and is not pulled both ways', () => {
    const w = new TestWorld({ seed: 'errands-run', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const Z = FLAT_TEST_SURFACE_Z;
    const ent = w.game.world.entities;
    const id = w.spawnDwarf({ at: w.index(40, 40, Z) });
    const squadId = makeSquad(w, 'Guard', [id], false, w.index(40, 40, Z));
    const mode = (m: string): void => { expect(w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: m } as never)).toMatchObject({ ok: true }); };
    mode('off');
    const foe = w.spawnCreature('gloam_warrior', w.index(44, 40, Z), 'hostile:gloam');
    ent.add(foe, C.Hostile, { partyId: 0, role: 'warriors', behaviorState: 'wait', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 } as never);
    w.until(() => ent.get(id, C.Brain)!.behavior === 'flee', 200);
    mode('active');
    w.step(2);
    expect(ent.get(id, C.Brain)!.behavior).toBe('duty');
  });
});

describe('a foe on the only way (T-1922)', () => {
  /** A street under the ground, a beast that stands in the middle of it, and one dwarf at the west end who has nothing to want. */
  function street(seed: string) {
    const w = yard(seed);
    const S = Z - 3;
    w.digRoom(4, 20, S, 60, 3);
    for (let x = 4; x < 64; x += 1) for (let y = 20; y < 23; y += 1) w.discover(w.index(x, y, S));
    const ent = w.game.world.entities;
    const id = w.spawnDwarf({ at: w.index(8, 21, S) });
    const at = w.index(36, 21, S);
    const foe = w.spawnCreature('giant_cave_spider', at, 'hostile:cavern');
    ent.add(foe, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'loiter', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 } as never);
    const needs = (of: Partial<Record<'hunger' | 'thirst' | 'social' | 'comfort' | 'joy' | 'rest', number>>): void => { for (const n of ['hunger', 'thirst', 'social', 'comfort', 'joy', 'rest'] as const) if (n !== 'rest' || of.rest !== undefined) w.setNeed(id, n, of[n] ?? 0); };
    needs({});
    w.step(1);
    /** The ticks on which he began to run. */
    const flights: number[] = [];
    const run = (ticks: number): void => {
      for (let k = 0; k < ticks; k += 1) {
        const before = ent.get(id, C.Brain)!.behavior;
        needs({});
        w.movement.teleport(foe, at);
        w.step(1);
        if (before !== 'flee' && ent.get(id, C.Brain)!.behavior === 'flee') flights.push(w.tick);
      }
    };
    /** Between one flight and the next he keeps the foe in mind, and sets out for nothing beyond it. */
    const onceEach = (): void => {
      expect(flights.length).toBeGreaterThan(0);
      for (let n = 1; n < flights.length; n += 1) expect(flights[n]! - flights[n - 1]!).toBeGreaterThan(FLED_AVOID_TICKS);
    };
    return { w, S, id, ent, run, needs, flights, onceEach };
  }

  it('turns a tired dwarf back from his bed once, and he lies down on his own side', () => {
    const { w, S, id, ent, run, needs, flights, onceEach } = street('bed');
    w.build('bed', w.index(58, 21, S), 'oak');
    needs({ rest: 65 });
    while (flights.length === 0 && w.tick < 24 * TICKS_PER_HOUR) run(1);
    let slept = 0;
    for (let k = 0; k < FLED_AVOID_TICKS; k += 1) {
      run(1);
      if (ent.get(id, C.Brain)!.activity === 'sleep' && w.map.xOf(w.movement.tileOf(id)) < 36 - THREAT_RADIUS) slept += 1;
    }
    expect(slept).toBeGreaterThan(0);
    run(12 * TICKS_PER_HOUR);
    onceEach();
  });

  it('turns a hauler back once, and he works on his own side', () => {
    const { w, S, run, flights, onceEach } = street('haul');
    for (const x of [54, 56, 58, 60]) w.spawnItem('helm', 'iron', w.index(x, 21, S));
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: w.zone('stockpile', rect(w, 4, 20, S, 2, 3)), filter: { categories: ['armor'] } } as never)).toEqual({ ok: true });
    while (flights.length === 0 && w.tick < 24 * TICKS_PER_HOUR) run(1);
    const near = w.spawnItem('helm', 'iron', w.index(20, 21, S));
    run(FLED_AVOID_TICKS);
    expect(w.map.xOf(w.readers.of<ItemsReader>('13').tileOf(near))).toBeLessThan(6);
    run(12 * TICKS_PER_HOUR);
    onceEach();
  });
});
