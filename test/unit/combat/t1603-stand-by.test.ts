/**
 * T-1603 (the replay of play-test 39's wolves): three archers went home and left the fourth bleeding in the snow, and he
 * bled out before a medic had walked the way to him. A squad that is out stands by its wounded (16 § Squads, Standing by
 * the wounded), he goes to meet the medic with it, and one of it carries him when he is out cold (17 § Patients and hospitals).
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { STAND_BY_TILES } from '@systems/combat/constants';
import type { CombatReader, SquadWithId } from '@systems/combat/reader';
import { WATCH_HOURS } from '@systems/dwarves/constants';
import { MEET_MEDIC_TILES } from '@systems/health/constants';
import { killCreature } from '@systems/health/tick';
import type { JobsReader } from '@systems/jobs';
import { squadStatus } from '@ui/panels/military';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;
const SERIOUS_CUT = { part: 'torso', damageType: 'edge', amount: 21 };

/**
 * Four spearmen of a squad that is off, at column 70 and sent there for a boar; the first is wounded and the boar killed.
 * With `bed`, a hospital bed at column 10; with `medic`, a dwarf beside it who has the medicine labor alone, and cloth.
 */
function hunt(seed: string, opts: { bed?: boolean; medic?: boolean; cold?: boolean; members?: number } = {}) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const world = w.game.world;
  const ent = world.entities;
  const at = (id: EntityId): TileIndex => w.movement.tileOf(id);
  const bed = w.index(10, 20, Z);
  if (opts.bed === true) {
    w.build('bed', bed, 'oak');
    w.build('chest', w.index(11, 20, Z), 'oak');
    w.zone('hospital', [bed, w.index(11, 20, Z)]);
  }
  const members = Array.from({ length: opts.members ?? 4 }, (_, k) => w.spawnDwarf({ at: w.index(70 + k, 20, Z) }));
  for (const m of members) {
    const spear = w.spawnItem('spear', 'iron', at(m), 1, 1);
    w.items.attachToCarrier(spear, m);
    w.items.setOwner(spear, m);
    ent.add(m, C.Equipment, { weapon: spear, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
  }
  const home = w.spawnDwarf({ at: w.index(12, 22, Z) });
  for (const l of w.game.registry.table<{ id: string }>('labors').ids()) {
    for (const m of members) w.setLabor(m, l, l === 'hauling');
    w.setLabor(home, l, l === (opts.medic === true ? 'medicine' : 'hauling'));
  }
  if (opts.medic === true) w.spawnItem('cloth', 'flax_cloth', w.index(12, 23, Z), 3);
  world.applyCommand({ type: 'CreateSquad', name: 'The Cold Bolts' });
  const combat = world.readers.of<CombatReader>('16');
  const squad = (): SquadWithId => combat.squads()[0]!;
  const squadId = squad().id;
  world.applyCommand({ type: 'SetSquadMembers', squadId, members });
  const boar = w.spawnCreature('boar', w.index(80, 20, Z), 'wild');
  ent.add(boar, C.Wild, { ...ent.get(boar, C.Wild)!, state: 'sleep', stateUntil: w.tick + 1_000_000, hungry: false });
  const order = (given: unknown): void => { expect(world.applyCommand({ type: 'SquadOrder', squadId, order: given } as never).ok).toBe(true); };
  order({ kind: 'kill', targetId: boar });
  const step = (n = 1): void => {
    for (let k = 0; k < n; k += 1) {
      for (const id of [...members, home]) if (ent.alive(id)) for (const need of NEEDS) w.setNeed(id, need, 0);
      const body = ent.get(members[0]!, C.Body);
      if (opts.cold === true && body !== undefined) body.blood = Math.floor(body.maxBlood * 0.3);
      w.step(1);
    }
  };
  const until = (done: () => boolean, max: number): void => {
    for (let n = 0; n < max && !done(); n += 1) step();
    expect(done()).toBe(true);
  };
  const kill = (id: EntityId): void => { killCreature((world as unknown as { tickContext(s: unknown): TickContext }).tickContext(world.scheduler.byId('17')), id, 'killed', 0); };
  const hurt = (id: EntityId): void => { world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, ...SERIOUS_CUT }); };
  const far = (a: EntityId, b: EntityId): number => Math.max(Math.abs(w.map.xOf(at(a)) - w.map.xOf(at(b))), Math.abs(w.map.yOf(at(a)) - w.map.yOf(at(b))));
  step(2);
  hurt(members[0]!);
  step(3);
  kill(boar);
  const bandaged = (): boolean => w.events('TreatmentDone').some((e) => e['patientId'] === members[0] && e['kind'] === 'stop_bleeding');
  const now = (): string => squadStatus({ strings, readers: world.readers, registry: w.game.registry } as unknown as PanelContext, squad())?.text ?? '';
  const jobs = world.readers.of<JobsReader>('11');
  return { w, ent, combat, members, home, squad, squadId, order, step, until, kill, hurt, far, bandaged, now, jobs, bed, at };
}

describe('T-1603 a squad stands by its wounded', () => {
  it('its kill done, it stays by him until the medic has bandaged him, and is free then', () => {
    const s = hunt('t1603-medic', { medic: true });
    const [hurt, ...fit] = s.members as [EntityId, ...EntityId[]];
    s.until(() => fit.every((m) => s.far(m, hurt) <= STAND_BY_TILES), 60);
    expect(s.squad().orders).toHaveLength(0);
    expect(s.now()).toMatch(/^Now: 3 standing by \S+.* · 1 wounded, outdoors$/);
    expect(roundTrip(s.w.game).game.hash()).toBe(s.w.game.hash());
    s.until(() => {
      if (s.bandaged()) return true;
      expect(fit.every((m) => s.combat.onDuty(m) && s.far(m, hurt) <= STAND_BY_TILES)).toBe(true);
      return false;
    }, 900);
    s.until(() => s.squad().standBy === undefined, 5);
    s.step(2);
    expect(fit.some((m) => s.combat.onDuty(m))).toBe(false);
    expect(s.now()).toBe('Off duty: at work.');
  });

  it('with a bed to go to he walks to meet the medic, his squad with him, and lies still once she is near', () => {
    const s = hunt('t1603-meet', { medic: true, bed: true });
    const [hurt, ...fit] = s.members as [EntityId, ...EntityId[]];
    const start = s.w.map.xOf(s.at(hurt));
    s.until(() => s.far(hurt, s.home) <= MEET_MEDIC_TILES, 600);
    s.step(2);
    const met = s.at(hurt);
    expect(s.w.map.xOf(met)).toBeLessThan(start - 15);
    expect(fit.every((m) => s.far(m, hurt) <= MEET_MEDIC_TILES)).toBe(true);
    s.until(() => s.bandaged(), 200);
    expect(s.at(hurt)).toBe(met);
  });

  it('out cold, he is carried to his bed by the comrade beside him, and the others are free', () => {
    const s = hunt('t1603-carry', { bed: true, cold: true });
    const [hurt, ...fit] = s.members as [EntityId, ...EntityId[]];
    s.until(() => s.jobs.carrierOf(hurt) !== 0, 100);
    const bearer = s.jobs.carrierOf(hurt);
    expect(fit).toContain(bearer);
    s.step(2);
    expect(s.now()).toMatch(/1 carrying \S+.* home/);
    expect(s.squad().standBy).toBeUndefined();
    expect(fit.some((m) => s.combat.onDuty(m))).toBe(false);
    // The hauler at home never sets out: one carrier for one wounded.
    s.until(() => {
      expect(s.ent.get(s.home, C.Worker)?.jobId ?? 0).toBe(0);
      return s.at(hurt) === s.bed;
    }, 900);
    expect(s.at(bearer)).toBe(s.bed);
  });

  it('nobody comes: it stands by for one watch, and goes', () => {
    const s = hunt('t1603-watch', { cold: true });
    const [hurt, ...fit] = s.members as [EntityId, ...EntityId[]];
    const since = s.squad().standBy!.since;
    s.until(() => s.w.tick >= since + WATCH_HOURS * TICKS_PER_HOUR - 2, 1300);
    expect(fit.every((m) => s.combat.onDuty(m) && s.far(m, hurt) <= STAND_BY_TILES)).toBe(true);
    s.step(5);
    expect(s.squad().standBy?.over).toBe(true);
    expect(fit.some((m) => s.combat.onDuty(m))).toBe(false);
    s.step(50);
    expect(s.squad().standBy?.over).toBe(true);
  });

  it('a raid calls it to its post, and an order of the player where he says', () => {
    const s = hunt('t1603-raid', { cold: true });
    const world = s.w.game.world;
    const fit = s.members.slice(1);
    const post = s.w.index(30, 40, Z);
    expect(world.applyCommand({ type: 'SetSquadStation', squadId: s.squadId, tile: post }).ok).toBe(true);
    expect(world.applyCommand({ type: 'SetSquadMode', squadId: s.squadId, mode: 'active' }).ok).toBe(true);
    s.step(5);
    expect(s.squad().standBy).toBeDefined();
    const raider = s.w.spawnCreature('gloam_warrior', s.w.index(2, 90, Z), 'gloam');
    s.ent.add(raider, C.Hostile, { partyId: 999, role: 'raider', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    const before = fit.map((m) => s.w.map.xOf(s.at(m)));
    s.step(60);
    expect(s.squad().standBy).toBeUndefined();
    fit.forEach((m, k) => expect(s.w.map.xOf(s.at(m))).toBeLessThan(before[k]! - 3));

    const t = hunt('t1603-order', { cold: true });
    t.step(5);
    expect(t.squad().standBy?.over).toBeUndefined();
    const deer = t.w.spawnCreature('boar', t.w.index(70, 60, Z), 'wild');
    t.ent.add(deer, C.Wild, { ...t.ent.get(deer, C.Wild)!, state: 'sleep', stateUntil: t.w.tick + 1_000_000, hungry: false });
    t.order({ kind: 'kill', targetId: deer });
    t.step(60);
    expect(t.squad().standBy?.over).toBe(true);
    for (const m of t.members.slice(1)) expect(t.far(m, t.members[0]!)).toBeGreaterThan(STAND_BY_TILES);
  });

  it('a kill order for a creature out of his sight waits; a squad with nobody fit does not stand by; one the cold has bitten goes home', () => {
    const s = hunt('t1603-waits', { cold: true });
    const [hurt, second, third] = s.members as [EntityId, EntityId, EntityId];
    const squad = s.ent.get(s.squadId, C.Squad)!;
    const far = s.w.spawnCreature('boar', s.w.index(30, 20, Z), 'wild');
    s.ent.add(far, C.Wild, { ...s.ent.get(far, C.Wild)!, state: 'sleep', stateUntil: s.w.tick + 1_000_000, hungry: false });
    squad.orders = [{ kind: 'kill', targetId: far }];
    s.step(60);
    expect(s.far(second, hurt)).toBeLessThanOrEqual(STAND_BY_TILES);
    expect(s.combat.targetOf(second)).toBe(0);
    squad.orders = [];
    s.ent.get(second, C.Body)!.parts[1]!.wounds.push({ ...s.ent.get(hurt, C.Body)!.parts.flatMap((p) => p.wounds)[0]!, type: 'frost', severity: 'light', bleed: 0, pain: 0, createdTick: s.w.tick });
    s.step(3);
    expect(s.combat.onDuty(second)).toBe(false);
    expect(s.combat.onDuty(third)).toBe(true);

    const alone = hunt('t1603-alone', { cold: true, members: 1 });
    alone.step(20);
    expect(alone.squad().standBy).toBeUndefined();
  });
});
