/**
 * T-1547: nobody sets out for a patient that `CARE_PARTY_MIN` foes of a party or more stand by (17 § Patients and
 * hospitals, *A party by the patient*). Under a Hearth alert one medic after another walked out of the hall to it.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Motion } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { CARE_PARTY_MIN } from '@systems/health/constants';
import { killCreature } from '@systems/health/tick';
import type { JobsSystem } from '@systems/jobs';
import { careLine } from '@ui/panels/look';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const care = (w: TestWorld, id: EntityId): string => careLine(w.readers, w.game.registry, strings, id)?.text ?? '';
const HELD = (n: number): string => `Care: ${n} foes stand near, and no one goes there until they are gone or killed.`;

/** Wounds a dwarf and lays it out cold. */
function wound(w: TestWorld, id: EntityId): void {
  w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'edge', amount: 18 });
  w.step(1);
  hold(w, id);
  w.game.world.entities.get(id, C.Body)!.conscious = false;
}

/** Keeps it out cold and alive: this is about who comes for it. */
function hold(w: TestWorld, id: EntityId): void {
  const body = w.game.world.entities.get(id, C.Body);
  if (body === undefined) return;
  body.blood = Math.floor(body.maxBlood * 0.3);
  for (const part of body.parts) part.hp = part.maxHp;
}

/**
 * A walled and roofed hall, x 54 to 64, with a hearth, a hospital, cloth and four dwarves in it, its way in at (54, 40)
 * (a wall there when `shut`); a Hearth alert; a dwarf fallen at `fallenAt`, and `foes` creatures that hold their places round `foesAt`.
 */
function siege(seed: string, foes: number, opts: { fallenAt?: [number, number]; foesAt?: [number, number]; shut?: boolean; species?: string; party?: boolean } = {}) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const granite = w.game.registry.table('materials').index('granite');
  for (let x = 54; x <= 64; x += 1) for (let y = 34; y <= 46; y += 1) {
    if ((x === 54 || x === 64 || y === 34 || y === 46) && (opts.shut === true || x !== 54 || y !== 40)) w.carve(w.index(x, y, Z), TileKind.Wall, granite);
    w.map.setFlag(w.index(x, y, Z), TileFlag.Outdoor, false);
  }
  const hall: TileIndex[] = [];
  for (let x = 55; x < 64; x += 1) for (let y = 35; y < 43; y += 1) hall.push(w.index(x, y, Z));
  w.build('hearth', w.index(59, 40, Z), 'granite');
  w.zone('hearth_hall', hall);
  w.build('bed', w.index(62, 44, Z), 'oak');
  w.build('chest', w.index(63, 44, Z), 'oak');
  w.zone('hospital', [w.index(62, 44, Z), w.index(63, 44, Z)]);
  w.spawnItem('cloth', 'flax_cloth', w.index(61, 42, Z), 8);
  // The walls stand before anyone looks about.
  w.step(10);
  const [px, py] = opts.fallenAt ?? [24, 40];
  const patient = w.spawnDwarf({ at: w.index(px, py, Z) });
  const helpers = Array.from({ length: 4 }, (_, k) => w.spawnDwarf({ at: w.index(57, 37 + k, Z) }));
  const party = opts.party === false ? 0 : w.game.world.entities.create('party');
  const [fx, fy] = opts.foesAt ?? [20, 38];
  const raiders = Array.from({ length: foes }, (_, k) => {
    const id = w.spawnCreature(opts.species ?? 'gloam_warrior', w.index(fx + (k % 3), fy + Math.floor(k / 3), Z), 'hostile:gloam');
    w.game.world.entities.add(id, C.Hostile, { partyId: party, role: 'raider', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    w.game.world.entities.add(id, C.Motion, { ...(w.game.world.entities.get(id, C.Motion) as Motion), speed: 0 });
    return id;
  });
  expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' })).toEqual({ ok: true });
  wound(w, patient);
  const out = new Set<EntityId>();
  /** Steps on, and notes every helper seen outside the hall. */
  const watch = (ticks: number, until: () => boolean = () => false): void => {
    for (let t = 0; t < ticks && !until(); t += 1) {
      hold(w, patient);
      w.step(1);
      for (const h of helpers) if (w.map.xOf(w.movement.tileOf(h)) < 54) out.add(h);
    }
  };
  const treated = (): boolean => w.allEvents().some((e) => e.type === 'TreatmentDone' && e['patientId'] === patient);
  const kill = (id: EntityId): void => {
    killCreature((w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17')), id, 'killed', 0);
  };
  return { w, patient, helpers, raiders, out, watch, treated, kill };
}

describe('T-1547 a party by the patient', () => {
  it('nobody sets out while eight raiders stand by it, and its Care line says so; with two left they go', () => {
    const { w, patient, raiders, out, watch, treated, kill } = siege('t1547-eight', 8);
    watch(1200);
    expect(out.size).toBe(0);
    expect(care(w, patient)).toBe(HELD(8));
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
    for (const id of raiders.slice(0, 8 - CARE_PARTY_MIN)) kill(id);
    watch(200);
    expect(out.size).toBe(0);
    expect(care(w, patient)).toBe(HELD(CARE_PARTY_MIN));
    for (const id of raiders.slice(8 - CARE_PARTY_MIN)) kill(id);
    watch(1500, treated);
    expect(treated()).toBe(true);
  });

  it('a carer on the way turns back when the party comes to the patient', () => {
    const { w, raiders, helpers, out, watch } = siege('t1547-turn', 4, { foesAt: [2, 2] });
    watch(400, () => helpers.some((h) => w.map.xOf(w.movement.tileOf(h)) <= 44));
    expect(out.size).toBeGreaterThan(0);
    raiders.forEach((id, k) => w.movement.teleport(id, w.index(20, 38 + k, Z)));
    const nearest = (): number => Math.min(...helpers.map((h) => w.map.xOf(w.movement.tileOf(h))));
    watch(300);
    expect(nearest()).toBeGreaterThanOrEqual(54);
    expect(helpers.every((h) => !w.game.world.entities.has(h, C.Patient))).toBe(true);
  });

  it('a lone beast by it keeps the rule of the first try: somebody goes', () => {
    const { out, watch } = siege('t1547-wolf', 1, { species: 'wolf', party: false });
    watch(900);
    expect(out.size).toBeGreaterThan(0);
  });

  it('a patient inside the shut hall is cared for with the raiders at its wall', () => {
    const { w, patient, watch, treated } = siege('t1547-inside', 6, { fallenAt: [55, 41], foesAt: [51, 40], shut: true });
    expect(care(w, patient)).not.toContain('foes stand near');
    watch(1500, treated);
    expect(treated()).toBe(true);
  });

  it('a soldier on duty is still offered the patient', () => {
    const { w, patient, helpers, watch } = siege('t1547-soldier', 8);
    watch(5);
    const { board } = w.game.world.scheduler.byId('11') as JobsSystem;
    const offered = (id: EntityId): boolean => board.hasUrgent(id, 1);
    expect(board.byKey(`stop_bleeding:${patient}`)?.state).toBe('open');
    expect(helpers.map(offered)).toEqual([false, false, false, false]);
    const soldier = helpers[0] as EntityId;
    w.game.world.entities.add(soldier, C.Soldier, { ...(w.game.world.entities.get(soldier, C.Soldier) ?? { squadId: 0 }), onDuty: true } as never);
    expect(offered(soldier)).toBe(true);
  });
});
