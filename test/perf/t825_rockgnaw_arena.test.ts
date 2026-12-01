/**
 * T-825: the rockgnaw arena (18 § Siege breakers). A peril-4 siege's core (a captain, three archers
 * and seven warriors, gear tier 3) with a rockgnaw and its driver comes from the north edge of the
 * flat test map to a hearth closed in by a 13 by 13 ring of granite with one locked iron gate in the
 * middle of its north side, over granite: gate and halls in rock, which no sapper digs (T-824's
 * `rock`). A civilian stands at the hearth, six tiles in, and hears the rock ring.
 *
 * - `heard`: nobody else inside.
 * - `heard+squad`: four Skilled axedwarves in steel inside the gate, sent to the tunnel's mouth (its
 *   last tile, as the map's dotted line shows it) once it is heard, as the three-year script does.
 * - `heard+squad+marks`: and two Skilled marksdwarves with crossbows and iron bolts posted with them,
 *   who shoot a rockgnaw's driver first (16 § Targeting).
 * - `driver_shot`: as `heard`, and the driver is struck dead the moment the tunnel is first heard
 *   (an archer's bolt, scripted: the arena's measure of what a dead driver does).
 *
 * The rockgnaw's daily slip is by its id and the day, so each trial first makes `seed` empty
 * entities: the beast's id differs between trials and so does its luck.
 *
 * A measurement, not a gate: it runs only with `T825_ARENA=1` and writes one JSON row a trial to
 * `T825_OUT` (default `.vite/t825-rockgnaw-arena.jsonl`). `T825_N` trials a variant (default 24,
 * seeds 0 to N-1); `T825_KINDS` the variants (default all of the above).
 *
 *   T825_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t825_rockgnaw_arena.test.ts
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { BREAKER_HOLD_DAYS, LOITER_DAYS_SIEGE } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../scenarios/test-world';
import { equip, makeSquad, standing } from '../scenarios/wild-squad-arena';

const RUN = process.env['T825_ARENA'] === '1';
const OUT = process.env['T825_OUT'] ?? '.vite/t825-rockgnaw-arena.jsonl';
const N = Number(process.env['T825_N'] ?? 24);
const KINDS = (process.env['T825_KINDS'] ?? 'heard,heard+squad,heard+squad+marks,driver_shot').split(',');
const Z = FLAT_TEST_SURFACE_Z;
/** The longest a siege stays: its loiter and the most breaker work may add, with a day to spare. */
const STAY = (LOITER_DAYS_SIEGE + BREAKER_HOLD_DAYS + 1) * TICKS_PER_DAY;

interface Trial {
  kind: string; seed: number; tunnel: number; digStart: number | null; heard: number | null; broke: number | null;
  loose: number | null; looseCause: string | null; gone: number | null; gnaw: string; driver: string;
  gloamKilledByGnaw: number; raidersDead: number; dwarvesDead: number; squadDead: number; marksDead: number;
  civilianDead: boolean; outcome: string; ticks: number;
}

function mat(w: TestWorld, id: string): number {
  return w.game.registry.table('materials').index(id);
}

function set(w: TestWorld, t: TileIndex, kind: TileKind, material?: string): void {
  w.carve(t, kind, material === undefined ? undefined : mat(w, material));
  w.setBuildingBlock(t, false);
}

function trial(kind: string, seed: number): Trial {
  const w = new TestWorld({ world: 'flat-test', seed: `t825-arena-${kind}-${seed}`, embark: 'none', surfaceWildlife: 'none' });
  const entities = w.game.world.entities;
  for (let k = 0; k < seed; k++) entities.create('party');
  w.build('hearth', w.index(24, 30, Z), 'granite');
  for (let x = 18; x <= 30; x++) for (let y = 24; y <= 36; y++) {
    if ((x !== 18 && x !== 30 && y !== 24 && y !== 36) || (x === 24 && y === 24)) continue;
    set(w, w.index(x, y, Z), TileKind.Wall, 'granite');
  }
  for (let z = Z - 2; z <= Z - 1; z++) for (let y = 10; y <= 46; y++) for (let x = 8; x <= 40; x++) set(w, w.index(x, y, z), w.map.kindAt(w.index(x, y, z)), 'granite');
  const door = w.build('door', w.index(24, 24, Z), 'iron');
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  const civilian = w.spawnDwarf({ at: w.index(24, 31, Z) });
  const squad: EntityId[] = [];
  const marks: EntityId[] = [];
  let squadId = 0;
  let marksId = 0;
  if (kind.includes('+squad')) {
    for (let k = 0; k < 4; k++) squad.push(w.spawnDwarf({ at: w.index(22 + k, 26, Z), skills: { axe: 8, shield: 8, dodge: 8, armor_use: 8 } }));
    squadId = makeSquad(w, 'Mouth', squad, false, w.index(24, 26, Z));
  }
  if (kind.includes('+marks')) {
    for (const x of [23, 25]) marks.push(w.spawnDwarf({ at: w.index(x, 27, Z), skills: { crossbow: 8, dodge: 8, armor_use: 8 } }));
    marksId = makeSquad(w, 'Bolts', marks, true, w.index(24, 27, Z));
  }
  w.step(1);
  for (const id of squad) {
    const p = entities.get(id, C.Position)!;
    equip(w, id, w.index(p.x, p.y, p.z), { weapon: ['axe', 'steel'], shield: ['shield', 'steel'], head: ['helm', 'steel'], body: ['mail_shirt', 'steel'], legs: ['greaves', 'steel'] });
  }
  for (const id of marks) {
    const p = entities.get(id, C.Position)!;
    const tile = w.index(p.x, p.y, p.z);
    equip(w, id, tile, { weapon: ['crossbow', 'oak'], head: ['helm', 'iron'], body: ['mail_shirt', 'iron'] });
    const quiver = w.spawnItem('bolt', 'iron', tile, 40, 1);
    w.items.attachToCarrier(quiver, id);
    w.items.setOwner(quiver, id);
    entities.add(id, C.Equipment, { ...entities.get(id, C.Equipment)!, quiver });
  }
  w.step(1);
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'siege', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 11, morale: 100, breakers: ['rockgnaw'],
  });
  const rng = w.game.world.rngFor('18');
  const roster: [string, string][] = [['gloam_captain', 'captain'], ...Array.from({ length: 3 }, (): [string, string] => ['gloam_archer', 'archers']),
    ...Array.from({ length: 7 }, (): [string, string] => ['gloam_warrior', 'warriors']), ['gloam_driver', 'driver'], ['rockgnaw', 'rockgnaw']];
  const raiders: EntityId[] = [];
  let driver = 0;
  let gnaw = 0;
  roster.forEach(([species, role], i) => {
    const id = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, species, role, w.index(8 + i * 2, 0, Z), role === 'captain' ? 4 : 3, role === 'captain');
    if (role === 'driver') driver = id;
    else if (role === 'rockgnaw') gnaw = id;
    else raiders.push(id);
  });
  const start = w.tick;
  let digStart: number | null = null;
  let broke: number | null = null;
  let heard: number | null = null;
  let loose: number | null = null;
  let gone: number | null = null;
  let sent = false;
  while (w.tick - start < STAY + (broke === null ? 0 : TICKS_PER_DAY)) {
    w.step(10);
    const P = entities.get(partyId, C.Party);
    const plan = P?.breach?.['rockgnaw'];
    if (digStart === null && plan?.working === true) digStart = w.tick - start;
    if (broke === null && w.events('TunnelBroke').length > 0) broke = w.tick - start;
    if (loose === null && w.events('RockgnawLoose').length > 0) loose = w.tick - start;
    if (gone === null && w.events('RockgnawGone').length > 0) gone = w.tick - start;
    if (heard === null && w.events('TunnelHeard').length + w.events('TunnelClose').length > 0) {
      heard = w.tick - start;
      if (kind === 'driver_shot' && entities.alive(driver)) entities.destroy(driver);
    }
    // Once heard, the squad (and the marksdwarves) go to the mouth.
    if (!sent && heard !== null && plan?.route !== undefined && plan.route.length > 1) {
      sent = true;
      const mouth = plan.route[plan.route.length - 1] as TileIndex;
      for (const id of [squadId, marksId]) if (id !== 0) w.game.world.applyCommand({ type: 'SquadOrder', squadId: id, order: { kind: 'station', tile: mouth } });
    }
    if (P === undefined || P.state === 'gone') break;
    if (broke !== null && w.tick - start - broke > TICKS_PER_DAY && P.state === 'retreat') break;
  }
  const P = entities.get(partyId, C.Party);
  const plan = P?.breach?.['rockgnaw'];
  const deaths = w.events('CreatureDied');
  const died = new Set(deaths.map((e) => Number(e['id'])));
  const fate = (id: EntityId): string => died.has(id) ? 'dead' : !entities.alive(id) ? 'gone' : entities.get(id, C.Position) === undefined ? 'gone'
    : entities.get(id, C.Hostile)?.nerveLost === true ? 'ran' : entities.get(id, C.Body)?.conscious === false ? 'down' : 'standing';
  const gloamKilledByGnaw = deaths.filter((e) => Number(e['killerId']) === gnaw && String(e['faction']).startsWith('hostile')).length;
  const looseEvent = w.events('RockgnawLoose')[0];
  return {
    kind, seed, tunnel: Math.max(0, (plan?.route?.length ?? 1) - 1), digStart, heard, broke, loose,
    looseCause: looseEvent === undefined ? null : String(looseEvent['cause']), gone,
    gnaw: fate(gnaw), driver: kind === 'driver_shot' && heard !== null ? 'shot' : fate(driver), gloamKilledByGnaw,
    raidersDead: raiders.filter((id) => died.has(id)).length,
    dwarvesDead: [civilian, ...squad, ...marks].filter((id) => !standing(w, id)).length,
    squadDead: squad.filter((id) => !standing(w, id)).length, marksDead: marks.filter((id) => !standing(w, id)).length,
    civilianDead: !standing(w, civilian), outcome: P?.state ?? 'gone', ticks: w.tick - start,
  };
}

describe.skipIf(!RUN)('T-825 the rockgnaw against a heard tunnel, with and without a squad, and with its driver shot', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    for (const kind of KINDS) {
      for (let i = 0; i < N; i += 1) {
        const t0 = Date.now();
        appendFileSync(OUT, JSON.stringify({ ...trial(kind, i), ms: Date.now() - t0 }) + '\n');
      }
    }
  }, 14_400_000);
});
