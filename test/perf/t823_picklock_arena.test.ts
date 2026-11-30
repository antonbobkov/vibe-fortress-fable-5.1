/**
 * T-823: the picklock arena (18 § Siege breakers). A peril-4 raid's core (a captain, three archers
 * and seven warriors, gear tier 3) and its picklock come from the north edge of the flat test map
 * to a hearth closed in by a 13 by 13 ring of rock with one locked gate in the middle of its north
 * side. Nobody defends: the arena measures how long each lock holds and what each counter does.
 *
 * - `oak`, `granite`, `iron`: a gate door of that material.
 * - `hatch`: the hearth one level down, under an oak hatch locked over the only stair.
 * - `airlock`: an oak gate, then a second ring inside with an oak door, both locked.
 * - `cage`: the oak gate with an armed cage trap on the tile outside it.
 * - `dog`: the oak gate with a war dog posted two tiles inside it.
 * - `soldier`: the oak gate with a squad of one dwarf posted on the tile inside it.
 * - `dwarf`: the oak gate with a dwarf at the hearth, six tiles in, in the dark.
 * - `candle`: as `dwarf`, with a lantern beside the gate inside, lighting it.
 *
 * A measurement, not a gate: it runs only with `T823_ARENA=1` and writes one JSON row a trial to
 * `T823_OUT` (default `.vite/t823-picklock-arena.jsonl`). `T823_N` trials a variant (default 24,
 * seeds 0 to N-1); `T823_KINDS` the variants (default all of the above).
 *
 *   T823_ARENA=1 npx vitest run -c vitest.perf.config.ts test/perf/t823_picklock_arena.test.ts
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
import { makeSquad } from '../scenarios/wild-squad-arena';

const RUN = process.env['T823_ARENA'] === '1';
const OUT = process.env['T823_OUT'] ?? '.vite/t823-picklock-arena.jsonl';
const N = Number(process.env['T823_N'] ?? 24);
const KINDS = (process.env['T823_KINDS'] ?? 'oak,granite,iron,hatch,airlock,cage,dog,soldier,dwarf,candle').split(',');
const Z = FLAT_TEST_SURFACE_Z;
/** The longest a raid stays: its loiter and the most breaker work may add, with a day to spare. */
const STAY = (LOITER_DAYS_RAID + BREAKER_HOLD_DAYS + 1) * TICKS_PER_DAY;

interface Trial {
  kind: string; seed: number; picked: number; pickTicks: number | null; atLock: number | null;
  heard: string[]; picklock: string; caged: string[]; outcome: string; ticks: number;
}

/** A ring of rock from (x0, y0) to (x1, y1), with gaps at `gaps`. */
function ringOf(w: TestWorld, x0: number, x1: number, y0: number, y1: number, z: number, gaps: readonly [number, number][]): void {
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      if ((x !== x0 && x !== x1 && y !== y0 && y !== y1) || gaps.some(([gx, gy]) => gx === x && gy === y)) continue;
      const t: TileIndex = w.index(x, y, z);
      w.carve(t, TileKind.Wall);
      w.setBuildingBlock(t, true);
    }
  }
}

function locked(w: TestWorld, type: 'door' | 'hatch', at: TileIndex, material: string): EntityId {
  const id = w.build(type, at, material);
  w.game.world.applyCommand({ type: type === 'door' ? 'SetDoorMode' : 'SetHatchMode', buildingId: id, mode: 'locked' });
  return id;
}

function trial(kind: string, seed: number): Trial {
  const w = new TestWorld({ world: 'flat-test', seed: `t823-arena-${kind}-${seed}`, embark: 'none', surfaceWildlife: 'none' });
  const entities = w.game.world.entities;
  if (kind === 'hatch') {
    // A hall one level down, its only way a stair under (24, 24).
    const below = Z - 1;
    w.digRoom(19, 25, below, 11, 11);
    for (let x = 18; x <= 30; x++) for (let y = 23; y <= 36; y++) w.discover(w.index(x, y, below));
    w.carve(w.index(24, 24, below), TileKind.StairsUp);
    w.carve(w.index(24, 24, Z), TileKind.StairsDown);
    w.build('hearth', w.index(24, 30, below), 'granite');
    locked(w, 'hatch', w.index(24, 24, Z), 'oak');
  } else {
    // As the ram arena: a 13 by 13 ring, its gate the middle of its north side.
    w.build('hearth', w.index(24, 30, Z), 'granite');
    ringOf(w, 18, 30, 24, 36, Z, [[24, 24]]);
    locked(w, 'door', w.index(24, 24, Z), kind === 'granite' ? 'granite' : kind === 'iron' ? 'iron' : 'oak');
    if (kind === 'airlock') {
      ringOf(w, 21, 27, 27, 33, Z, [[24, 27]]);
      locked(w, 'door', w.index(24, 27, Z), 'oak');
    }
    if (kind === 'cage') w.build('cage_trap', w.index(24, 23, Z), 'iron');
    if (kind === 'dog') {
      const dog = w.spawnTame('dog', w.index(24, 26, Z), { trained: 'war' });
      const squad = makeSquad(w, 'Kennel', [], false, w.index(24, 26, Z));
      w.game.world.applyCommand({ type: 'AssignAnimal', animalId: dog, squadId: squad });
    }
    if (kind === 'soldier') {
      const at = w.index(24, 25, Z);
      makeSquad(w, 'Gate', [w.spawnDwarf({ at })], false, at);
    }
    if (kind === 'dwarf' || kind === 'candle') w.spawnDwarf({ at: w.index(24, 30, Z) });
    if (kind === 'candle') w.build('lantern', w.index(23, 25, Z), 'iron');
  }
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 10, morale: 90, breakers: ['picklock'],
  });
  const rng = w.game.world.rngFor('18');
  const roster: [string, string][] = [['gloam_captain', 'captain'], ...Array.from({ length: 3 }, (): [string, string] => ['gloam_archer', 'archers']),
    ...Array.from({ length: 7 }, (): [string, string] => ['gloam_warrior', 'warriors']), ['gloam_picklock', 'picklock']];
  let picklock = 0;
  roster.forEach(([species, role], i) => {
    const id = spawnHostileMember(w.game.world, w.game.registry, rng, partyId, species, role, w.index(10 + i * 2, 0, Z), role === 'captain' ? 4 : 3, role === 'captain');
    if (role === 'picklock') picklock = id;
  });
  const start = w.tick;
  const wantPicks = kind === 'airlock' ? 2 : 1;
  let atLock: number | null = null;
  let pickTicks: number | null = null;
  while (w.tick - start < STAY) {
    w.step(10);
    const P = entities.get(partyId, C.Party);
    if (atLock === null && P?.breach?.['picklock']?.working === true) atLock = w.tick - start;
    if (pickTicks === null && w.events('LockPicked').length >= wantPicks) pickTicks = w.tick - start;
    if (pickTicks !== null || P === undefined || P.state === 'retreat' || P.state === 'gone') break;
  }
  const H = entities.get(picklock, C.Hostile);
  const fate = !entities.alive(picklock) ? (H === undefined ? 'gone' : 'dead')
    : (entities.get(picklock, C.Creature)?.cagedIn ?? 0) !== 0 ? 'caged' : H?.nerveLost === true ? 'ran' : 'working';
  const species = w.game.registry.table<{ id: string }>('creatures');
  const P = entities.get(partyId, C.Party);
  return {
    kind, seed, picked: w.events('LockPicked').length, pickTicks, atLock,
    heard: w.events('LockPickHeard').map((e) => String(e['by'])),
    picklock: fate,
    caged: w.events('CreatureCaged').map((e) => species.byIndex(entities.get(Number(e['creatureId']), C.Creature)?.species ?? -1)?.id ?? '?'),
    outcome: P?.state ?? 'gone', ticks: w.tick - start,
  };
}

describe.skipIf(!RUN)('T-823 the picklock against locks and its counters', () => {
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
