/**
 * T-824: the sapper arena (18 § Siege breakers). A peril-4 raid's core (a captain, three archers and
 * seven warriors, gear tier 3) and its two sappers come from the north edge of the flat test map
 * (loam to two levels below the surface, granite under it) to a hearth closed in by a 13 by 13 ring
 * with one locked iron gate in the middle of its north side, which nothing else opens.
 *
 * - `soil`: the ring is of loam, a gate cut into soil.
 * - `rockgate`: the ring is of granite, over the loam: a gate in rock, the ground beneath it soil.
 * - `rock`: as `rockgate`, with the ground for ten tiles round turned to granite: gate and halls in rock.
 * - `moat_soil`: no ring; a moat a tile wide where it stood, cut one level into the soil.
 * - `moat_rock`: the moat cut through the soil to the rock.
 * - `soil+squad`, `rockgate+squad`: four Skilled axedwarves in steel posted inside the gate.
 * - `sound`: `rockgate` with nobody inside; a civilian 16 tiles south of the gate and a miner 22,
 *   each in a sealed room in the rock: who hears the tunnel, and how long before it is through.
 *
 * Every variant but `sound` has a civilian at the hearth, six tiles in.
 *
 * A measurement, not a gate: it runs only with `T824_ARENA=1` and writes one JSON row a trial to
 * `T824_OUT` (default `.vite/t824-sapper-arena.jsonl`). `T824_N` trials a variant (default 24,
 * seeds 0 to N-1); `T824_KINDS` the variants (default all of the above).
 *
 *   T824_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t824_sapper_arena.test.ts
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { BREAKER_HOLD_DAYS, LOITER_DAYS_RAID } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../scenarios/test-world';
import { equip, makeSquad, standing } from '../scenarios/wild-squad-arena';

const RUN = process.env['T824_ARENA'] === '1';
const OUT = process.env['T824_OUT'] ?? '.vite/t824-sapper-arena.jsonl';
const N = Number(process.env['T824_N'] ?? 24);
const KINDS = (process.env['T824_KINDS'] ?? 'soil,rockgate,rock,moat_soil,moat_rock,soil+squad,rockgate+squad,sound').split(',');
const Z = FLAT_TEST_SURFACE_Z;
/** The longest a raid stays: its loiter and the most breaker work may add, with a day to spare. */
const STAY = (LOITER_DAYS_RAID + BREAKER_HOLD_DAYS + 1) * TICKS_PER_DAY;

interface Trial {
  kind: string; seed: number; tunnel: number; digStart: number | null; heard: number | null; heardBy: string | null;
  close: number | null; broke: number | null; ahead: number | null; sappers: string[]; raidersDead: number;
  dwarvesDead: number; squadDead: number; outcome: string; ticks: number;
}

function mat(w: TestWorld, id: string): number {
  return w.game.registry.table('materials').index(id);
}

/** A tile set to `kind` of `material` (its own when omitted), the pathing chunk marked dirty. */
function set(w: TestWorld, t: TileIndex, kind: TileKind, material?: string): void {
  w.carve(t, kind, material === undefined ? undefined : mat(w, material));
  w.setBuildingBlock(t, false);
}

/** The ring's tiles, from (18, 24) to (30, 36), but the gate's. */
function ringTiles(w: TestWorld, z: number, gate = true): TileIndex[] {
  const out: TileIndex[] = [];
  for (let x = 18; x <= 30; x++) for (let y = 24; y <= 36; y++) {
    if (x !== 18 && x !== 30 && y !== 24 && y !== 36) continue;
    if (gate && x === 24 && y === 24) continue;
    out.push(w.index(x, y, z));
  }
  return out;
}

function trial(kind: string, seed: number): Trial {
  const w = new TestWorld({ world: 'flat-test', seed: `t824-arena-${kind}-${seed}`, embark: 'none', surfaceWildlife: 'none' });
  const entities = w.game.world.entities;
  const base = kind.replace('+squad', '');
  w.build('hearth', w.index(24, 30, Z), 'granite');
  if (base === 'moat_soil' || base === 'moat_rock') {
    for (const t of ringTiles(w, Z, false)) {
      set(w, t, TileKind.Open);
      const below = w.map.below(t);
      if (base === 'moat_soil') set(w, below, TileKind.Floor);
      else {
        set(w, below, TileKind.Open);
        set(w, w.map.below(below), TileKind.Floor, 'granite');
      }
    }
  } else {
    for (const t of ringTiles(w, Z)) set(w, t, TileKind.Wall, base === 'soil' ? 'loam' : 'granite');
    if (base === 'rock') {
      for (let z = Z - 2; z <= Z - 1; z++) for (let y = 10; y <= 46; y++) for (let x = 8; x <= 40; x++) set(w, w.index(x, y, z), w.map.kindAt(w.index(x, y, z)), 'granite');
    }
    const door = w.build('door', w.index(24, 24, Z), 'iron');
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  }
  const dwarves: EntityId[] = [];
  const squad: EntityId[] = [];
  if (base === 'sound') {
    // Two sealed rooms in the rock, south of the gate: a civilian 16 tiles off, a miner 22.
    for (const [y, miner] of [[40, false], [46, true]] as const) {
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) set(w, w.index(24 + dx, y + dy, Z - 3), TileKind.Floor);
      const id = w.spawnDwarf({ at: w.index(24, y, Z - 3) });
      w.setLabor(id, 'mining', miner);
      dwarves.push(id);
    }
  } else {
    dwarves.push(w.spawnDwarf({ at: w.index(24, 31, Z) }));
  }
  if (kind.endsWith('+squad')) {
    const at = w.index(24, 25, Z);
    for (let k = 0; k < 4; k++) squad.push(w.spawnDwarf({ at: w.index(22 + k, 26, Z), skills: { axe: 8, shield: 8, dodge: 8, armor_use: 8 } }));
    makeSquad(w, 'Mouth', squad, false, at);
    w.step(1);
    for (const id of squad) {
      const p = entities.get(id, C.Position)!;
      equip(w, id, w.index(p.x, p.y, p.z), { weapon: ['axe', 'steel'], shield: ['shield', 'steel'], head: ['helm', 'steel'], body: ['mail_shirt', 'steel'], legs: ['greaves', 'steel'] });
    }
  }
  w.step(1);
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 11, morale: 90, breakers: ['sapper'],
  });
  const rng = w.game.world.rngFor('18');
  const roster: [string, string][] = [['gloam_captain', 'captain'], ...Array.from({ length: 3 }, (): [string, string] => ['gloam_archer', 'archers']),
    ...Array.from({ length: 7 }, (): [string, string] => ['gloam_warrior', 'warriors']), ['gloam_sapper', 'sapper'], ['gloam_sapper', 'sapper']];
  const raiders: EntityId[] = [];
  const sappers: EntityId[] = [];
  roster.forEach(([species, role], i) => {
    const id = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, species, role, w.index(8 + i * 2, 0, Z), role === 'captain' ? 4 : 3, role === 'captain');
    raiders.push(id);
    if (role === 'sapper') sappers.push(id);
  });
  const start = w.tick;
  let digStart: number | null = null;
  let broke: number | null = null;
  let heard: number | null = null;
  let close: number | null = null;
  while (w.tick - start < STAY + (broke === null ? 0 : TICKS_PER_DAY)) {
    w.step(10);
    const P = entities.get(partyId, C.Party);
    if (digStart === null && P?.breach?.['sapper']?.working === true) digStart = w.tick - start;
    if (broke === null && w.events('TunnelBroke').length > 0) broke = w.tick - start;
    if (heard === null && w.events('TunnelHeard').length + w.events('TunnelClose').length > 0) heard = w.tick - start;
    if (close === null && w.events('TunnelClose').length > 0) close = w.tick - start;
    if (P === undefined || P.state === 'gone') break;
    // Through and fought out: the trial ends a day after the breakthrough, or when the raid leaves.
    if (broke !== null && w.tick - start - broke > TICKS_PER_DAY && P.state === 'retreat') break;
  }
  const heardEvent = w.events('TunnelHeard')[0] ?? w.events('TunnelClose')[0];
  const P = entities.get(partyId, C.Party);
  const plan = P?.breach?.['sapper'];
  const died = new Set(w.events('CreatureDied').map((e) => Number(e['id'])));
  const fate = (id: EntityId): string => died.has(id) ? 'dead' : !entities.alive(id) ? 'gone' : entities.get(id, C.Position) === undefined ? 'gone'
    : entities.get(id, C.Hostile)?.nerveLost === true ? 'ran' : entities.get(id, C.Body)?.conscious === false ? 'down' : 'standing';
  return {
    kind, seed, tunnel: Math.max(0, (plan?.route?.length ?? 1) - 1), digStart, heard,
    heardBy: heardEvent === undefined ? null : String(heardEvent['by'] ?? '?'), close,
    broke, ahead: broke !== null && heard !== null ? broke - heard : null, sappers: sappers.map(fate),
    raidersDead: raiders.filter((id) => died.has(id)).length, dwarvesDead: dwarves.filter((id) => !standing(w, id)).length,
    squadDead: squad.filter((id) => !standing(w, id)).length, outcome: P?.state ?? 'gone', ticks: w.tick - start,
  };
}

describe.skipIf(!RUN)('T-824 the sapper against soil, rock and moats, and a squad at its mouth', () => {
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
