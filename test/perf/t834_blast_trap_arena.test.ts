/**
 * T-834: the blast trap arena (19 § Trap kinds, the blast trap; 03 § Blasting). A measurement, not a
 * gate: it runs only with `ARENA=1` (or `T834_ARENA=1`), `T834_N` trials a variant (default 24, seeds
 * `T834_FROM` (0) to N-1), and writes one JSON row a trial to `ARENA_OUT` (default
 * `.vite/t834-blast-trap-arena.jsonl`), and a summary line a variant to the log.
 *
 *   ARENA=1 ARENA_VARIANTS=keg npx vitest run -c vitest.perf.config.ts test/perf/t834_blast_trap_arena.test.ts
 *   gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t834_blast_trap_arena.test.ts -f perf_env="T834_ARENA=1 ARENA_OUT=out/arena.jsonl"
 *
 * The gate variants: a yard closed by a wall on the flat test map (x 38..56, y 40..54), its iron gate
 * locked at (47,40), and a corridor one tile wide running north from the gate to (47,31) between two
 * walls; ten iron bars and six civilians in the yard, and a lever in the yard at (47,46) with a dwarf
 * beside it to pull it. A party of the threats system's own make (a peril-2 region's raid or siege on a
 * fortress of renown 60, 18 § Schedule peril, as T-842's arena: a raid of 20 and a siege of 32 with its
 * ram) comes from the north edge, all at once. Its leader stands at the gate and the rest wait spread
 * over the corridor's tiles within `FOLLOW_RADIUS` of it, (47,35) to (47,39), several to a tile (18 §
 * Party AI, Loiter). The player's hand: the lever is pulled once, when half the party
 * still standing is in the trap's cube, or when the party has loitered a quarter of a day, or when the
 * gate is first struck.
 * - `gate`, `siege`: the locked gate alone, no trap;
 * - `keg`, `siege_keg`: a blast trap with a powder keg in the corridor at (47,35), under the crowd;
 * - `oil`: the same with a cask of blasting oil (5×5×3);
 * - `keg_gate`: a powder keg's trap beside the gate, at (47,39), whose cube takes the gate;
 * - `plate`: the keg trap at (47,35) on a pressure plate at the corridor's mouth (47,31), no lever.
 * A row: the raid's end, raiders killed, those inside the blast and those knocked down, the gate broken
 * or blown, loot carried off, civilians and the lever dwarf dead, and the corridor's walls the blast
 * took. A trial ends a day after the party is gone, or after 6 days. Needs are held at zero.
 *
 * The hazard variants, a trap in a corridor cut in granite below ground (z 25):
 * - `forge2` / `forge3`: a forge built with its nearest tile 2 (3) tiles from the trap: set off or not;
 * - `wet`: water poured on the trap's tile, then its lever pulled: a dud;
 * - `pair`: two traps side by side on one lever: one blast of two kegs.
 */
import { describe, it } from 'vitest';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { LINK_DELAY_TICKS } from '@systems/buildings/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { DefenseReader, DefenseSystem } from '@systems/defense';
import { calculateGearTier } from '@systems/threats/gear';
import { calculatePartyComposition, findEdgeTiles, spawnHostileMember } from '@systems/threats/parties';
import { MORALE_START } from '@systems/threats/constants';
import { TestWorld } from '../scenarios/test-world';

const RUN = process.env['ARENA'] === '1' || process.env['T834_ARENA'] === '1';
const OUT = process.env['ARENA_OUT'] ?? '.vite/t834-blast-trap-arena.jsonl';
const N = Number(process.env['T834_N'] ?? 24);
const FROM = Number(process.env['T834_FROM'] ?? 0);
const ALL = ['gate', 'keg', 'oil', 'keg_gate', 'plate', 'siege', 'siege_keg', 'forge2', 'forge3', 'wet', 'pair'];
const VARIANTS = (process.env['ARENA_VARIANTS'] || process.env['T834_VARIANTS'] || ALL.join(',')).split(',').filter((v) => v !== '');
const TRACE = process.env['T834_TRACE'] === '1';
const Z = FLAT_TEST_SURFACE_Z;
const ZD = 25;
const MAX_TICKS = 6 * TICKS_PER_DAY;

/** threat-schedules.md at renown 60, a peril-2 region (schedule peril 3) in Year 5: a raid of 20, a siege of 32 with the ram (as T-842's arena). */
const THREATS = {
  raid: { kind: 'raid' as const, regionPeril: 2, schedulePeril: 3, year: 5, renown: 60, size: Math.min(20, Math.round(8 + 0.35 * 60)), breakers: [] as string[] },
  siege: { kind: 'siege' as const, regionPeril: 2, schedulePeril: 3, year: 5, renown: 60, size: Math.min(32, Math.round(14 + 0.45 * 60)), breakers: ['ram'] },
};

interface GateVariant { threat: 'raid' | 'siege'; trap?: { x: number; y: number }; load?: 'powder_keg' | 'blasting_oil'; plate?: boolean }
const GATE_VARIANTS: Record<string, GateVariant> = {
  gate: { threat: 'raid' },
  keg: { threat: 'raid', trap: { x: 47, y: 35 }, load: 'powder_keg' },
  oil: { threat: 'raid', trap: { x: 47, y: 35 }, load: 'blasting_oil' },
  keg_gate: { threat: 'raid', trap: { x: 47, y: 39 }, load: 'powder_keg' },
  plate: { threat: 'raid', trap: { x: 47, y: 35 }, load: 'powder_keg', plate: true },
  siege: { threat: 'siege' },
  siege_keg: { threat: 'siege', trap: { x: 47, y: 35 }, load: 'powder_keg' },
};

type Row = Record<string, number | string | boolean>;

const defenseOf = (w: TestWorld): DefenseSystem => w.game.world.scheduler.byId('19') as DefenseSystem;

/** The trap's load, swapped for one item of the type, installed as a build installs it. */
function load(w: TestWorld, trap: EntityId, type: 'powder_keg' | 'blasting_oil'): void {
  const record = defenseOf(w).traps.get(trap);
  if (record === undefined) throw new Error('t834: no trap record');
  for (const id of record.loaded) w.items.destroy(id, 'setup');
  const b = w.game.world.entities.get(trap, C.Building)!;
  const item = w.spawnItem(type, type === 'powder_keg' ? 'blasting_powder' : 'blasting_oil', b.origin);
  w.items.install?.(item);
  record.loaded = [item];
}

function link(w: TestWorld, source: EntityId, target: EntityId): void {
  const ent = w.game.world.entities;
  const s = ent.get(source, C.Building)!;
  ent.add(source, C.Building, { ...s, linkedIds: [...s.linkedIds, target].sort((a, b) => a - b) });
  const t = ent.get(target, C.Building)!;
  ent.add(target, C.Building, { ...t, linkedIds: [...t.linkedIds, source].sort((a, b) => a - b) });
}

function fate(w: TestWorld, id: EntityId): string {
  if (!w.game.world.entities.alive(id)) return 'dead';
  if (w.game.world.entities.get(id, C.Body)?.conscious === false) return 'down';
  return 'up';
}

/** A gate trial: the yard, the corridor, the raid, and the player's one pull. */
function gateTrial(variant: string, seed: number): Row {
  const w = new TestWorld({ world: 'flat-test', seed: `t834-${variant}-${seed}`, embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const granite = w.game.registry.table('materials').index('granite');
  const wall = (x: number, y: number): void => {
    const t: TileIndex = w.index(x, y, Z);
    w.carve(t, TileKind.Wall, granite);
  };
  for (let x = 38; x <= 56; x++) for (let y = 40; y <= 54; y++) {
    if ((x === 38 || x === 56 || y === 40 || y === 54) && !(x === 47 && y === 40)) wall(x, y);
  }
  for (let y = 31; y <= 39; y++) { wall(46, y); wall(48, y); }
  w.build('hearth', w.index(47, 50, Z), 'granite');
  const door = w.build('door', w.index(47, 40, Z), 'iron');
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' });
  for (let k = 0; k < 10; k++) w.spawnItem('bar', 'iron', w.index(42 + k, 52, Z), 1, 1);
  const civilians: EntityId[] = [];
  for (let k = 0; k < 6; k++) civilians.push(w.spawnDwarf({ at: w.index(42 + k, 50, Z) }));
  const puller = w.spawnDwarf({ at: w.index(48, 46, Z) });
  w.setLabor(puller, 'hauling');

  // The trap, its link, and the cube the player watches.
  let trap = 0;
  let source = 0;
  const spec = GATE_VARIANTS[variant] as GateVariant;
  const threat = THREATS[spec.threat];
  const trapAt = spec.trap ?? { x: 47, y: 35 };
  const half = spec.load === 'blasting_oil' ? 2 : 1;
  if (spec.trap !== undefined) {
    trap = w.build('blast_trap', w.index(trapAt.x, trapAt.y, Z), 'granite');
    source = spec.plate === true ? w.build('pressure_plate', w.index(47, 31, Z), 'granite') : w.build('lever', w.index(47, 46, Z), 'granite');
    link(w, source, trap);
  }
  w.step(1);
  if (trap !== 0) load(w, trap, spec.load ?? 'powder_keg');
  const inCube = (id: EntityId): boolean => {
    const p = ent.get(id, C.Position);
    return p !== undefined && p.z === Z && Math.abs(p.x - trapAt.x) <= half && Math.abs(p.y - trapAt.y) <= half;
  };
  w.step(100);

  // The raid, by the threats system's own composition and gear.
  const partyId = ent.create('party');
  ent.add(partyId, C.Party, {
    civ: 'gloam', purpose: threat.kind, members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: threat.size, morale: MORALE_START[threat.kind] ?? 100,
    ...(threat.breakers.length > 0 ? { breakers: threat.breakers.slice() } : {}),
  });
  const planned = calculatePartyComposition(threat.kind, threat.size, threat.renown, threat.schedulePeril, false, threat.year, threat.breakers);
  const tiles = findEdgeTiles(w.map, 'n', planned.length);
  const rng = w.game.world.rngFor('18');
  const raiders: EntityId[] = [];
  planned.forEach((p, i) => {
    raiders.push(spawnHostileMember(w.game.world, w.game.registry, rng, partyId, p.species, p.role, tiles[i]!, calculateGearTier(threat.regionPeril, threat.kind, p.isCaptain), p.isCaptain));
  });
  const raiderSet = new Set(raiders);
  const fortress = new Set([...civilians, puller]);

  let outcome = 'timeout';
  let gateBroken = false;
  let gateBlown = false;
  let doorAttempt = false;
  let blastTick: number | null = null;
  let blastTiles = 0;
  let blastKegs = 0;
  let loot = 0;
  let pulledAt: number | null = null;
  let killedByBlast = 0;
  const hitsByBlast = new Map<EntityId, number>();
  const knocked = new Set<EntityId>();
  const fortressHurtByBlast = new Set<EntityId>();
  const start = w.tick;
  const died = new Set<EntityId>();
  const unsub = w.game.world.onEvents((events: readonly GameEvent[]) => {
    // A blast's wounds and knock-downs come before its own event, in the same batch.
    const blastHere = blastTick === null && events.some((e) => e.type === 'Blasted');
    for (const e of events) {
      if (blastHere && Number(e['attackerId'] ?? -1) === 0 && e.type === 'DamageDealt') {
        const d = Number(e['defenderId']);
        if (raiderSet.has(d)) hitsByBlast.set(d, (hitsByBlast.get(d) ?? 0) + 1);
        if (fortress.has(d)) fortressHurtByBlast.add(d);
      } else if (blastHere && e.type === 'CreatureStunned') {
        const id = Number(e['id']);
        if (raiderSet.has(id)) knocked.add(id);
        if (fortress.has(id)) fortressHurtByBlast.add(id);
      }
    }
    for (const e of events) {
      if (e.type === 'Blasted' && blastTick === null) {
        blastTick = w.tick;
        blastTiles = (e['tiles'] as unknown[]).length;
        blastKegs = Number(e['kegs'] ?? 0);
        if (TRACE) console.log(`t834 ${w.tick - start} blast kegs ${blastKegs} cause ${String(e['cause'])}`);
      } else if (e.type === 'CreatureDied') {
        const id = Number(e['id']);
        died.add(id);
        if (raiderSet.has(id) && blastTick !== null && w.tick - blastTick <= TICKS_PER_DAY / 4 && (hitsByBlast.get(id) ?? 0) > 1) killedByBlast += 1;
      } else if (e.type === 'RaidEnded' && Number(e['partyId']) === partyId) outcome = String(e['outcome']);
      else if (e.type === 'DoorBroken' && Number(e['id']) === door) gateBroken = true;
      else if (e.type === 'DoorBreakAttempt' && Number(e['doorId']) === door) doorAttempt = true;
      else if (e.type === 'BuildingRemoved' && Number(e['id']) === door && blastTick !== null) gateBlown = true;
      else if (e.type === 'ThiefEscaped' && raiderSet.has(Number(e['id']))) loot += Number(e['count'] ?? 1);
    }
  });

  let goneAt: number | null = null;
  let loiterFrom: number | null = null;
  while (w.tick - start < MAX_TICKS) {
    w.step(5);
    if ((w.tick - start) % 200 === 0) {
      for (const id of [...civilians, puller]) {
        if (!ent.alive(id)) continue;
        w.setNeed(id, 'hunger', 0); w.setNeed(id, 'thirst', 0); w.setNeed(id, 'rest', 0);
      }
    }
    // The player's hand: one pull, when half the party still standing is in the cube, when it has
    // loitered a quarter of a day, or when the gate is struck.
    const P0 = ent.get(partyId, C.Party);
    if (P0?.state === 'loiter' && loiterFrom === null) loiterFrom = w.tick;
    if (trap !== 0 && spec.plate !== true && pulledAt === null) {
      const standing = raiders.filter((id) => ent.alive(id) && ent.get(id, C.Position) !== undefined);
      const inside = standing.filter((id) => inCube(id)).length;
      const waited = loiterFrom !== null && w.tick - loiterFrom >= TICKS_PER_DAY / 4;
      if ((inside > 0 && inside * 2 >= standing.length) || waited || doorAttempt) {
        pulledAt = w.tick - start;
        w.game.world.applyCommand({ type: 'PullLever', leverId: source });
        if (TRACE) console.log(`t834 ${pulledAt} pull with ${inside} in the cube${doorAttempt ? ' (gate attacked)' : ''}`);
      }
    }
    const P = ent.get(partyId, C.Party);
    if (TRACE && (w.tick - start) % 200 === 0) {
      const ys = raiders.filter((id) => ent.alive(id)).map((id) => ent.get(id, C.Position)).filter((p) => p !== undefined).map((p) => `${p.x},${p.y}`);
      const hist: Record<string, number> = {};
      for (const k of ys) hist[k] = (hist[k] ?? 0) + 1;
      console.log(`t834 ${w.tick - start} state ${P?.state} morale ${P?.morale} goal ${w.map.xOf(P?.goalTile ?? 0)},${w.map.yOf(P?.goalTile ?? 0)} alive ${ys.length} at ${Object.entries(hist).map(([k, n]) => `${k}x${n}`).join(' ')}`);
    }
    if (goneAt === null && (P === undefined || P.state === 'gone')) goneAt = w.tick;
    if (goneAt !== null && w.tick - goneAt >= TICKS_PER_DAY) break;
  }
  unsub();
  const wallsGone = [31, 32, 33, 34, 35, 36, 37, 38, 39].flatMap((y) => [46, 48].map((x) => w.map.kindAt(w.index(x, y, Z)) !== TileKind.Wall ? 1 : 0)).reduce((a: number, b: number) => a + b, 0);
  const inside = [...hitsByBlast.values()].filter((n) => n > 1).length;
  return {
    variant, seed, outcome, raiders: raiders.length,
    killed: raiders.filter((id) => died.has(id)).length,
    fled: raiders.filter((id) => !died.has(id) && (!ent.alive(id) || ent.get(id, C.Position) === undefined)).length,
    blasted: blastTick !== null, blastAt: blastTick === null ? -1 : blastTick - start, pulledAt: pulledAt ?? -1, blastTiles, blastKegs,
    inside, knocked: knocked.size, killedByBlast,
    downAfterBlast: blastTick === null ? 0 : raiders.filter((id) => (hitsByBlast.get(id) ?? 0) > 1 && fate(w, id) !== 'up').length,
    gateBroken, gateBlown, loot, wallsGone,
    civiliansDead: civilians.filter((id) => died.has(id)).length, pullerDead: died.has(puller),
    fortressHurtByBlast: fortressHurtByBlast.size,
  };
}

/** A corridor cut in granite at z 25, x 30..49 on y 44, a trap at (40,44) and a lever at its west end with a dwarf beside it. */
function hazardWorld(variant: string, seed: number): { w: TestWorld; trap: EntityId; lever: EntityId; tile: TileIndex } {
  const w = new TestWorld({ world: 'flat-test', seed: `t834-${variant}-${seed}`, embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(30, 44, ZD, 20, 1);
  for (let x = 29; x <= 50; x++) for (let y = 43; y <= 45; y++) w.discover(w.index(x, y, ZD));
  const tile = w.index(40, 44, ZD);
  const trap = w.build('blast_trap', tile, 'granite');
  const lever = w.build('lever', w.index(30, 44, ZD), 'granite');
  link(w, lever, trap);
  const puller = w.spawnDwarf({ at: w.index(31, 44, ZD) });
  w.setLabor(puller, 'hauling');
  w.step(1);
  load(w, trap, 'powder_keg');
  return { w, trap, lever, tile };
}

function hazardTrial(variant: string, seed: number): Row {
  const { w, trap, lever, tile } = hazardWorld(variant, seed);
  const defense = w.readers.of<DefenseReader>('19');
  if (variant === 'forge2' || variant === 'forge3') {
    // A forge's 3×3 footprint, its nearest tile 2 (3) tiles north of the trap.
    const gap = variant === 'forge2' ? 2 : 3;
    w.digRoom(38, 44 - gap - 3, ZD, 5, 4);
    for (let x = 37; x <= 43; x++) for (let y = 44 - gap - 4; y <= 44; y++) w.discover(w.index(x, y, ZD));
    w.build('forge', w.index(39, 44 - gap - 2, ZD), 'granite');
    // The forge's room is cut off from the corridor by rock.
    w.step(TICKS_PER_DAY / 4);
    const b = w.events('Blasted')[0];
    return { variant, seed, blasted: b !== undefined, cause: String(b?.['cause'] ?? 'none'), kegs: Number(b?.['kegs'] ?? 0), armed: defense.trapState(trap) === 'armed' };
  }
  if (variant === 'wet') {
    w.setFluid(tile, 3);
    w.step(20);
    w.game.world.applyCommand({ type: 'PullLever', leverId: lever });
    w.step(400 + LINK_DELAY_TICKS);
    const dud = w.events('TrapTriggered').some((e) => e['outcome'] === 'dud');
    return { variant, seed, spoiled: w.events('PowderSpoiled').length > 0, blasted: w.events('Blasted').length > 0, dud, state: String(defense.trapState(trap)) };
  }
  // pair
  const second = w.build('blast_trap', w.index(41, 44, ZD), 'granite');
  link(w, lever, second);
  w.step(1);
  load(w, second, 'powder_keg');
  w.game.world.applyCommand({ type: 'PullLever', leverId: lever });
  w.step(400 + LINK_DELAY_TICKS);
  const blasts = w.events('Blasted');
  const b14 = w.readers.of<BuildingsReader>('14');
  return {
    variant, seed, blasts: blasts.length, kegs: Number(blasts[0]?.['kegs'] ?? 0), tiles: Array.isArray(blasts[0]?.['tiles']) ? (blasts[0]['tiles'] as unknown[]).length : 0,
    duds: w.events('TrapTriggered').length, bothGone: b14.get(trap) === undefined && b14.get(second) === undefined,
  };
}

function trial(variant: string, seed: number): Row {
  return GATE_VARIANTS[variant] !== undefined ? gateTrial(variant, seed) : hazardTrial(variant, seed);
}

/** A variant's rows: booleans as counts, numbers as means, strings as tallies. */
function summary(v: string, rows: readonly Row[]): string {
  const keys = Object.keys(rows[0] ?? {}).filter((k) => k !== 'variant' && k !== 'seed');
  const parts = keys.map((k) => {
    const vals = rows.map((r) => r[k]);
    if (typeof vals[0] === 'boolean') return `${k} ${vals.filter((x) => x === true).length}/${rows.length}`;
    if (typeof vals[0] === 'number') return `${k} ${(vals.reduce((a: number, x) => a + Number(x), 0) / rows.length).toFixed(2)}`;
    const tally: Record<string, number> = {};
    for (const x of vals) tally[String(x)] = (tally[String(x)] ?? 0) + 1;
    return `${k} ${Object.entries(tally).map(([a, b]) => `${a}:${b}`).join(' ')}`;
  });
  return `${v} (${rows.length}): ${parts.join(' | ')}`;
}

describe.skipIf(!RUN)('T-834 the blast trap arena', () => {
  it('runs the arena', () => {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, '');
    const lines: string[] = [];
    for (const v of VARIANTS) {
      const rows: Row[] = [];
      for (let i = FROM; i < FROM + N; i += 1) {
        const t0 = Date.now();
        const row = trial(v, i);
        rows.push(row);
        appendFileSync(OUT, JSON.stringify({ ...row, ms: Date.now() - t0 }) + '\n');
        if (TRACE) console.log(JSON.stringify(row));
      }
      const line = summary(v, rows);
      lines.push(line);
      console.log(line);
    }
    console.log(lines.join('\n'));
  }, 86_400_000);
});
