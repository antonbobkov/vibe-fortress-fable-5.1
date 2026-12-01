/**
 * T-835's probe (T-802's six-year probe with a siege trace): the three-year script for six
 * years, the threats met, the deaths and living by year, and while a raid or a siege is on the map a
 * line every 300 ticks: its members alive, where they stand, the gate's and the second line's doors,
 * the alert and the squads.
 */
import { describe, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { TICKS_PER_DAY, DAYS_PER_YEAR } from '@core/constants';
import { C } from '@core/components';
import { TileFlag } from '@core/map3d';
import type { ThreatsReader } from '@systems/threats/reader';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat/reader';
import { playThreeYears, setupThreeYearsFortress, threeYearsWorld, checkFortressWorkOrders, checkFortressRooms,
  checkFortressCaveFarm, checkFortressDefense } from '../scenarios/three_years_fortress';

/**
 * A measurement, not a gate: it runs only with `T835_PROBE=1`, on Actions (measure.yml's perf suite:
 * `-f suite=perf -f file=test/perf/t835_six_year_probe.test.ts -f perf_env="T835_PROBE=1" -f perf_filter=t835a`).
 * `t835a` and `t835c` are `playtest-1126-p2` at perils 2 and 3; `t835g` and `t835h` replay two sweep
 * seed-shifts with the sweep's bootstrap; `t835x` reads `T835_SEED` and `T835_PERIL`.
 */
const RUN = process.env['T835_PROBE'] === '1';
const OUT = 'out/t835';
const YEARS = 6;
const DAYS = Number(process.env['T835_DAYS'] ?? YEARS * DAYS_PER_YEAR);

interface YearRow {
  year: number; raids: number; raidSizes: number[]; sieges: number; siegeSizes: number[]; ambushes: number;
  bandits: number; thieves: number; dwarfDeaths: number; living: number; renownEnd: number; renownMax: number;
  schedulePeril: number | null; loot: number;
}

function drive(seed: string, peril: number, days = DAYS, shift = 0): void {
  mkdirSync(OUT, { recursive: true });
  const w = threeYearsWorld(seed, peril);
  if (shift > 0) w.step(shift);
  const state = setupThreeYearsFortress(w);
  const rows: YearRow[] = [];
  const blank = (): Omit<YearRow, 'year' | 'living' | 'renownEnd' | 'schedulePeril'> => ({
    raids: 0, raidSizes: [], sieges: 0, siegeSizes: [], ambushes: 0, bandits: 0, thieves: 0, dwarfDeaths: 0, renownMax: 0, loot: 0,
  });
  let acc = blank();
  const ent = w.game.world.entities;
  const creatures = w.game.registry.table('creatures');
  const dwarfSpecies = creatures.index('dwarf');
  const buildings = (): BuildingsReader => w.readers.of<BuildingsReader>('14');
  const combat = (): CombatReader => w.readers.of<CombatReader>('16');
  const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
  const at = (t: number): string => (t >= 0 ? `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}` : '-');
  const fielded = (): Set<number> => new Set(combat().squads().flatMap((sq) => sq.members));
  const log = (s: string): void => { console.log(`TRACE ${seed} p${peril} d${day()} t${w.tick} ${s}`); };
  const doorText = (id: number): string => {
    if (id === 0) return '0';
    const b = buildings().get(id);
    if (b === undefined) return `${id}:gone`;
    const mat = w.game.registry.table('materials').byIndex(b.material ?? -1)?.id ?? '?';
    return `${id}:${b.state}/${buildings().mechanismState(id) || '-'}/${mat}`;
  };
  w.game.world.onEvents((events) => {
    for (const e of events) {
      const r = e as unknown as Record<string, unknown>;
      if (e.type === 'CreatureDied' && r['faction'] === 'fortress' && r['species'] === dwarfSpecies) {
        acc.dwarfDeaths += 1;
        const killer = Number(r['killerId'] ?? 0);
        const ks = killer !== 0 ? creatures.byIndex(ent.get(killer, C.Creature)?.species ?? -1)?.id ?? '?' : '-';
        log(`DIED ${r['id']} ${r['cause']} at ${at(Number(r['tile'] ?? -1))} by ${ks} soldier=${fielded().has(Number(r['id']))}`);
      } else if (e.type === 'CreatureDied' && r['faction'] !== 'fortress' && r['faction'] !== 'wild') {
        log(`FELL ${creatures.byIndex(Number(r['species']))?.id ?? '?'} ${r['cause']} at ${at(Number(r['tile'] ?? -1))}`);
      }
      if (e.type === 'RaidArrived') {
        const kind = String(r['kind']);
        const size = Number(r['size']);
        if (kind === 'raid') { acc.raids += 1; acc.raidSizes.push(size); }
        else if (kind === 'siege') { acc.sieges += 1; acc.siegeSizes.push(size); }
        else if (kind === 'bandits') acc.bandits += 1;
        else if (kind === 'thief') acc.thieves += 1;
        const p = ent.get(Number(r['partyId']), C.Party);
        const kinds: Record<string, number> = {};
        for (const m of p?.members ?? []) { const s = creatures.byIndex(ent.get(m, C.Creature)?.species ?? -1)?.id ?? '?'; kinds[s] = (kinds[s] ?? 0) + 1; }
        log(`ARRIVED ${kind} ${size} ${JSON.stringify(kinds)} edge=${r['edge']}`);
      }
      if (e.type === 'AmbushSprung') acc.ambushes += 1;
      if (['PerilRose', 'ThreatWarning', 'DoorBroken', 'LockPicked', 'LockPickHeard', 'RamDropped', 'RaidEnded', 'AlertChanged', 'WallBroken', 'FortressShutOut'].includes(e.type)) {
        const tile = Number(r['tile'] ?? -1);
        log(`${e.type} ${JSON.stringify(r)}${tile >= 0 ? ` @${at(tile)}` : ''}`);
      }
      if (e.type === 'RaidEnded' && r['outcome'] === 'looted') acc.loot += 1;
    }
  });
  const threats = (): ThreatsReader => w.readers.of<ThreatsReader>('18');
  const hostile = new Set(['raid', 'siege', 'bandits']);
  const sample = (): void => {
    const parties = ent.with(C.Party).map((id) => ({ id, p: ent.get(id, C.Party)! })).filter(({ p }) => hostile.has(p.purpose) && p.state !== 'gone');
    if (parties.length === 0) return;
    const gx = state.cx + 6, gy = state.cy + 6;
    for (const { id, p } of parties) {
      const alive = p.members.filter((m) => ent.alive(m));
      const below = alive.filter((m) => (ent.get(m, C.Position)?.z ?? 99) < state.z).length;
      const dist = alive.map((m) => { const q = ent.get(m, C.Position)!; return Math.max(Math.abs(q.x - gx), Math.abs(q.y - gy)); });
      const hall = alive.map((m) => ent.get(m, C.Position)!).filter((q) => q.z <= state.hallZ).map((q) => `${q.x - gx},${q.y - gy}`);
      if (hall.length > 0) log(`HALL ${id} ${hall.join(' ')}`);
      log(`PARTY ${id} ${p.purpose} ${p.state} alive=${alive.length}/${p.size} below=${below} near=${dist.length ? Math.min(...dist) : -1} morale=${(p as unknown as { morale?: number }).morale ?? '-'}`);
    }
    const living = ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress');
    const pos = (id: number): string => { const q = ent.get(id, C.Position); return q ? `${q.x - state.cx - 6},${q.y - state.cy - 6},${q.z - state.z}` : "-"; };
    const squads = combat().squads().map((sq) => `${sq.name}:${sq.members.length}/${sq.mode}${sq.name === "Bolts" ? `[${sq.members.map(pos).join(" ")}]` : ""}`).join(" ");
    // Where the dwarves are: behind the second line, outdoors, or between (the shaft, the vestibule, the cave farm).
    const insideLabel = w.readers.pathing.labelOf(w.index(state.cx + 6, state.cy + 8, state.hallZ), 'walker');
    const where: Record<string, number> = {};
    for (const id of living) {
      const q = ent.get(id, C.Position);
      if (q === undefined) continue;
      const t = w.index(q.x, q.y, q.z);
      const k = w.readers.pathing.labelOf(t, 'walker') === insideLabel ? 'in' : w.map.hasFlag(t, TileFlag.Outdoor) && q.z >= state.z ? 'out' : `z${q.z - state.z}`;
      where[k] = (where[k] ?? 0) + 1;
    }
    log(`WHERE ${JSON.stringify(where)}`);
    log(`FORT living=${living.length} alert=${w.game.world.fortress.alert} gate=${doorText(state.gateDoorId2)},${doorText(state.gateDoorId)} line=${(state.innerDoorIds ?? []).map(doorText).join(',')} squads=${squads}`);
  };
  const t0 = Date.now();
  for (let d = 1; d <= days; d++) {
    const end = d * TICKS_PER_DAY;
    while (w.tick < (d <= 20 ? Math.min(end, 20 * TICKS_PER_DAY) : end) && !(d <= 20 && w.tick >= end)) {
      playThreeYears(w, state, d <= 20 ? Math.min(100, 20 * TICKS_PER_DAY - w.tick) : Math.min(300, end - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
      sample();
    }
    acc.renownMax = Math.max(acc.renownMax, threats().renown());
    if (d % DAYS_PER_YEAR === 0 || d === days) {
      const sp = (threats() as unknown as { schedulePeril?: () => number }).schedulePeril;
      rows.push({
        year: Math.ceil(d / DAYS_PER_YEAR), ...acc,
        living: ent.with(C.Labors).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length,
        renownEnd: +threats().renown().toFixed(1), renownMax: +acc.renownMax.toFixed(1),
        schedulePeril: sp ? sp() : null,
      });
      acc = blank();
      console.log(`${seed} p${peril} ${JSON.stringify(rows[rows.length - 1])} (${Math.round((Date.now() - t0) / 1000)} s)`);
      writeFileSync(`${OUT}/${seed}-p${peril}.json`, JSON.stringify({ seed, peril, rows }, null, 1));
    }
  }
}

describe.skipIf(!RUN)('t835a (M probe)', () => {
  it('six years, playtest-1126-p2 at peril 2', () => drive('playtest-1126-p2', 2), 18_000_000);
});
describe.skipIf(!RUN)('t835b (M probe)', () => {
  it('six years, three-years-p2-3 at peril 2', () => drive('three-years-p2-3', 2), 18_000_000);
});
describe.skipIf(!RUN)('t835c (M probe)', () => {
  it('six years, playtest-1126-p2 at peril 3', () => drive('playtest-1126-p2', 3), 18_000_000);
});
describe.skipIf(!RUN)('t835x (M probe)', () => {
  it('a seed and peril from the environment', () => drive(process.env['T835_SEED'] ?? 'three-years-p4-4', Number(process.env['T835_PERIL'] ?? 4)), 18_000_000);
});
describe.skipIf(!RUN)('t835g (M probe)', () => {
  it('three years, three-years-p4-5 at peril 4, shift 150', () => drive('three-years-p4-5', 4, 3 * DAYS_PER_YEAR, 150), 18_000_000);
});
describe.skipIf(!RUN)('t835h (M probe)', () => {
  it('three years, three-years-p4-4 at peril 4, shift 100', () => drive('three-years-p4-4', 4, 3 * DAYS_PER_YEAR, 100), 18_000_000);
});
describe.skipIf(!RUN)('t835e (M probe)', () => {
  it('three years, three-years-p4-4 at peril 4', () => drive('three-years-p4-4', 4, 3 * DAYS_PER_YEAR), 18_000_000);
});
describe.skipIf(!RUN)('t835f (M probe)', () => {
  it('three years, three-years-p2-1 at peril 2', () => drive('three-years-p2-1', 2, 3 * DAYS_PER_YEAR), 18_000_000);
});
describe.skipIf(!RUN)('t835d (M probe)', () => {
  it('six years, three-years-p2-3 at peril 3', () => drive('three-years-p2-3', 3), 18_000_000);
});
