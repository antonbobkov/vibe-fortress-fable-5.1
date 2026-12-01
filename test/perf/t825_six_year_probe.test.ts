/**
 * T-825: T-802's six-year probe (the three-year script played on for six years) for the rockgnaw,
 * which comes from Year 4 at peril 4 and Year 6 at peril 2 (or Year 5, once renown steps peril 2 to
 * 3): each year's threats, deaths and living, and every rockgnaw and tunnel line.
 *
 * A measurement, not a gate: it runs only with `T825_PROBE=1`. `T825_SEED` (default
 * `three-years-p2-3`), `T825_PERIL` (default 2), `T825_YEARS` (default 6), `T825_GNAW=0` turns the
 * rockgnaw's row off (the base at the same commit: its renown floor out of reach); `T825_CASES`
 * (`seed:peril:gnaw;…`) plays several, one after the other; `T825_FROM_YEAR` and `T825_FLOOR` set
 * the row's first year (every peril) and floor, and `T825_KINDS` its kinds: a stress of the script's answer. It writes
 * `out/t825/<seed>-p<peril>-g<gnaw>.json`.
 *
 *   T825_PROBE=1 T825_SEED=three-years-p4-1 T825_PERIL=4 npx vitest run -c vitest.perf.config.ts test/perf/t825_six_year_probe.test.ts
 */
import { describe, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import { TileFlag } from '@core/map3d';
import type { SiegeBreakerRow } from '@systems/threats/breakers';
import type { ThreatsReader } from '@systems/threats/reader';
import type { BuildingsReader } from '@systems/buildings/reader';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress,
  threeYearsWorld } from '../scenarios/three_years_fortress';

const RUN = process.env['T825_PROBE'] === '1';
const YEARS = Number(process.env['T825_YEARS'] ?? 6);
/** `seed:peril:gnaw` cases, `;`-separated, played one after the other (default: `T825_SEED`, `T825_PERIL`, `T825_GNAW`). */
const CASES = (process.env['T825_CASES'] ?? `${process.env['T825_SEED'] ?? 'three-years-p2-3'}:${process.env['T825_PERIL'] ?? 2}:${process.env['T825_GNAW'] ?? 1}`)
  .split(';').filter((c) => c !== '').map((c) => {
    const [seed, peril, gnaw] = c.split(':');
    return { seed: seed as string, peril: Number(peril ?? 2), gnaw: gnaw !== '0' };
  });
const OUT = 'out/t825';

interface YearRow {
  year: number; raids: number; sieges: number; siegeSizes: number[]; dwarfDeaths: number; living: number; renownEnd: number;
  renownMax: number; rockgnaws: number;
}

let ORIGINAL: { renown: number; from: ({ year: number; season: number } | null)[]; kinds: string[] } | undefined;

function drive(SEED: string, PERIL: number, GNAW: boolean): void {
  mkdirSync(OUT, { recursive: true });
  const w = threeYearsWorld(SEED, PERIL);
  // The row is the content module's own object, shared by every world of the process: each case
  // sets it from what it was. The base: the row stands, its floor out of reach. `T825_FROM_YEAR`
  // and `T825_FLOOR` (a stress, not the shipped pacing): every peril's first year, and the floor.
  const row = w.game.registry.derived<readonly SiegeBreakerRow[]>('siegeBreakers').find((r) => r.role === 'rockgnaw') as
    { renown: number; from: ({ year: number; season: number } | null)[]; kinds: string[] } | undefined;
  if (row !== undefined) {
    ORIGINAL ??= { renown: row.renown, from: row.from.slice(), kinds: row.kinds.slice() };
    // `T825_KINDS` (comma-separated): the kinds of party it comes with, a stress too.
    row.kinds = process.env['T825_KINDS'] !== undefined ? process.env['T825_KINDS'].split(',') : ORIGINAL.kinds.slice();
    row.renown = !GNAW ? 1e9 : process.env['T825_FLOOR'] !== undefined ? Number(process.env['T825_FLOOR']) : ORIGINAL.renown;
    const year = process.env['T825_FROM_YEAR'];
    row.from = year === undefined ? ORIGINAL.from.slice() : ORIGINAL.from.map((f) => (f === null ? null : { year: Number(year), season: 0 }));
  }
  const state = setupThreeYearsFortress(w);
  const rows: YearRow[] = [];
  const lines: { day: number; type: string; fields: Record<string, unknown> }[] = [];
  const blank = (): Omit<YearRow, 'year' | 'living' | 'renownEnd'> => ({ raids: 0, sieges: 0, siegeSizes: [], dwarfDeaths: 0, renownMax: 0, rockgnaws: 0 });
  let acc = blank();
  const ent = w.game.world.entities;
  const dwarfSpecies = w.game.registry.table('creatures').index('dwarf');
  const watched = new Set(['TunnelHeard', 'TunnelClose', 'TunnelBroke', 'RockgnawLoose', 'RockgnawGone', 'EngravingDefaced', 'RaidEnded', 'LockPicked', 'DoorBroken']);
  w.game.world.onEvents((events) => {
    for (const e of events) {
      const r = e as unknown as Record<string, unknown>;
      const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
      if (e.type === 'CreatureDied' && r['faction'] === 'fortress' && r['species'] === dwarfSpecies) acc.dwarfDeaths += 1;
      if (e.type === 'RaidArrived') {
        if (r['kind'] === 'raid') acc.raids += 1;
        if (r['kind'] === 'siege') { acc.sieges += 1; acc.siegeSizes.push(Number(r['size'])); }
      }
      if (e.type === 'ThreatWarning' && Array.isArray(r['breakers']) && (r['breakers'] as string[]).length > 0) {
        if ((r['breakers'] as string[]).includes('rockgnaw')) acc.rockgnaws += 1;
        lines.push({ day, type: e.type, fields: { kind: r['kind'], breakers: r['breakers'] } });
      }
      if (watched.has(e.type)) lines.push({ day, type: e.type, fields: r });
      // `T825_TRACE=1`: each dwarf's death (where, by what, and the squad's answer then), and where a
      // tunnel broke in (beside the hearth's region, or before the second line).
      if (process.env['T825_TRACE'] === '1') {
        const xyz = (t: unknown): string => (typeof t === 'number' && t >= 0 ? `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}` : '?');
        if (e.type === 'CreatureDied' && r['faction'] === 'fortress' && r['species'] === dwarfSpecies) {
          const killer = Number(r['killerId']);
          lines.push({ day, type: 'DwarfDied', fields: { at: xyz(r['tile']), cause: r['cause'], killerRole: ent.get(killer, C.Hostile)?.role ?? null,
            killerSpecies: w.game.registry.table<{ id: string }>('creatures').byIndex(ent.get(killer, C.Creature)?.species ?? -1)?.id ?? null, answered: state.answered } });
        }
        if (e.type === 'TunnelBroke') {
          const hearth = w.readers.of<BuildingsReader>('14').hearth();
          const ht = hearth === 0 ? -1 : (w.readers.of<BuildingsReader>('14').get(hearth)?.footprint[0] ?? -1);
          const into = Number(r['into']);
          lines.push({ day, type: 'TunnelInto', fields: { into: xyz(into), hearth: xyz(ht), withHearth: ht >= 0 && w.readers.pathing.labelOf(into, 'walker') === w.readers.pathing.labelOf(ht, 'walker'),
            zone: w.readers.of<BuildingsReader>('14').zoneAt(into), answered: state.answered } });
        }
        // Where the rockgnaw's party stood when its tunnel was first heard: its leader, the
        // tunnel's start, each with its Outdoor flag and its column's surface.
        if ((e.type === 'TunnelHeard' || e.type === 'TunnelClose') && r['digger'] === 'rockgnaw') {
          const P = ent.get(Number(r['partyId']), C.Party);
          const lp = P === undefined ? undefined : ent.get(P.leaderId, C.Position);
          const leader = lp === undefined ? -1 : w.map.index(lp.x, lp.y, lp.z);
          const start = P?.breach?.['rockgnaw']?.route?.[0] ?? -1;
          const where = (t: number): Record<string, unknown> => (t < 0 ? {} : { at: xyz(t), outdoor: w.map.hasFlag(t, TileFlag.Outdoor),
            surface: w.map.columnSurfaceZ(w.map.xOf(t), w.map.yOf(t)), kind: w.map.kindAt(t) });
          lines.push({ day, type: 'GnawStart', fields: { state: P?.state, goal: xyz(P?.goalTile ?? -1), leader: where(leader), start: where(start) } });
        }
      }
      if (e.type === 'CreatureDied' && (r['faction'] === 'hostile:feral' || ent.get(Number(r['killerId']), C.Hostile)?.role === 'rockgnaw')) {
        lines.push({ day, type: 'GnawDeath', fields: { id: r['id'], killerId: r['killerId'], faction: r['faction'], species: r['species'] } });
      }
    }
  });
  const threats = (): ThreatsReader => w.readers.of<ThreatsReader>('18');
  const t0 = Date.now();
  const days = YEARS * DAYS_PER_YEAR;
  const file = `${OUT}/${SEED}-p${PERIL}-g${GNAW ? 1 : 0}.json`;
  for (let day = 1; day <= days; day++) {
    const end = day * TICKS_PER_DAY;
    while (w.tick < end) {
      playThreeYears(w, state, Math.min(day <= 20 ? 100 : 300, end - w.tick));
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
    acc.renownMax = Math.max(acc.renownMax, threats().renown());
    if (day % DAYS_PER_YEAR === 0 || day === days) {
      rows.push({
        year: Math.ceil(day / DAYS_PER_YEAR), ...acc,
        living: ent.with(C.Labors).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length,
        renownEnd: +threats().renown().toFixed(1),
      });
      acc = blank();
      console.log(`${SEED} p${PERIL} gnaw=${GNAW} ${JSON.stringify(rows[rows.length - 1])} (${Math.round((Date.now() - t0) / 1000)} s)`);
      writeFileSync(file, JSON.stringify({ seed: SEED, peril: PERIL, gnaw: GNAW, rows, lines }, null, 1));
    }
  }
}

describe.skipIf(!RUN)('T-825 six-year probe', () => {
  it('plays the three-year script for six years and logs the rockgnaw', () => {
    for (const c of CASES) drive(c.seed, c.peril, c.gnaw);
  }, 21_000_000);
});
