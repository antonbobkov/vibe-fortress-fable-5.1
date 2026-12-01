/**
 * T-826: T-802's six-year probe (the three-year script played on for six years) for the Gloam powder
 * crew, which comes from autumn of Year 3 at peril 4 and Year 5 at peril 2 (Year 4, once renown steps
 * peril 2 to 3): each year's threats, deaths and living, and every powder crew line. T-825's probe,
 * for the `powder` row.
 *
 * A measurement, not a gate: it runs only with `T826_PROBE=1`. `T826_CASES` (`seed:peril:on;…`,
 * default `three-years-p2-3:2:1`) plays several, one after the other; `on` 0 turns the row off (the
 * base at the same commit: its renown floor out of reach). `T826_YEARS` (default 6). `T826_TRACE=1`
 * logs each dwarf's death. It writes `out/t826/<seed>-p<peril>-g<on>.json`.
 *
 *   T826_PROBE=1 T826_CASES="three-years-p4-1:4:1;three-years-p4-1:4:0" npx vitest run -c vitest.perf.config.ts test/perf/t826_six_year_probe.test.ts
 */
import { describe, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import type { SiegeBreakerRow } from '@systems/threats/breakers';
import type { ThreatsReader } from '@systems/threats/reader';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress,
  threeYearsWorld } from '../scenarios/three_years_fortress';

const RUN = process.env['T826_PROBE'] === '1';
const YEARS = Number(process.env['T826_YEARS'] ?? 6);
/** `seed:peril:on` cases, `;`-separated, played one after the other. */
const CASES = (process.env['T826_CASES'] ?? 'three-years-p2-3:2:1')
  .split(';').filter((c) => c !== '').map((c) => {
    const [seed, peril, gnaw] = c.split(':');
    return { seed: seed as string, peril: Number(peril ?? 2), gnaw: gnaw !== '0' };
  });
const OUT = 'out/t826';

interface YearRow {
  year: number; raids: number; sieges: number; siegeSizes: number[]; dwarfDeaths: number; living: number; renownEnd: number;
  renownMax: number; crews: number;
}

let ORIGINAL: number | undefined;

function drive(SEED: string, PERIL: number, GNAW: boolean): void {
  mkdirSync(OUT, { recursive: true });
  const w = threeYearsWorld(SEED, PERIL);
  // The row is the content module's own object, shared by every world of the process: each case
  // sets it from what it was. The base: the row stands, its floor out of reach.
  const row = w.game.registry.derived<readonly SiegeBreakerRow[]>('siegeBreakers').find((r) => r.role === 'powder') as { renown: number } | undefined;
  if (row !== undefined) {
    ORIGINAL ??= row.renown;
    row.renown = GNAW ? ORIGINAL : 1e9;
  }
  const state = setupThreeYearsFortress(w);
  const rows: YearRow[] = [];
  const lines: { day: number; type: string; fields: Record<string, unknown> }[] = [];
  const blank = (): Omit<YearRow, 'year' | 'living' | 'renownEnd'> => ({ raids: 0, sieges: 0, siegeSizes: [], dwarfDeaths: 0, renownMax: 0, crews: 0 });
  let acc = blank();
  const ent = w.game.world.entities;
  const dwarfSpecies = w.game.registry.table('creatures').index('dwarf');
  const watched = new Set(['PowderPacking', 'PowderFuseLit', 'PowderBlown', 'PowderMisfired', 'PowderDrowned', 'TunnelBroke', 'RaidEnded', 'LockPicked', 'DoorBroken', 'WallBroken']);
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
        if ((r['breakers'] as string[]).includes('powder')) acc.crews += 1;
        lines.push({ day, type: e.type, fields: { kind: r['kind'], breakers: r['breakers'] } });
      }
      if (watched.has(e.type)) lines.push({ day, type: e.type, fields: r });
      // `T826_TRACE=1`: each dwarf's death (where, by what, and the squad's answer then).
      if (process.env['T826_TRACE'] === '1' && e.type === 'CreatureDied' && r['faction'] === 'fortress' && r['species'] === dwarfSpecies) {
        const xyz = (t: unknown): string => (typeof t === 'number' && t >= 0 ? `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}` : '?');
        const killer = Number(r['killerId']);
        lines.push({ day, type: 'DwarfDied', fields: { at: xyz(r['tile']), cause: r['cause'], killerRole: ent.get(killer, C.Hostile)?.role ?? null,
          killerSpecies: w.game.registry.table<{ id: string }>('creatures').byIndex(ent.get(killer, C.Creature)?.species ?? -1)?.id ?? null, answered: state.answered } });
      }
      if (e.type === 'Blasted' && r['cause'] === 'hostile') lines.push({ day, type: 'HostileBlast', fields: { tile: r['tile'], kegs: r['kegs'], cleared: Array.isArray(r['tiles']) ? (r['tiles'] as unknown[]).length : 0 } });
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
      console.log(`${SEED} p${PERIL} powder=${GNAW} ${JSON.stringify(rows[rows.length - 1])} (${Math.round((Date.now() - t0) / 1000)} s)`);
      writeFileSync(file, JSON.stringify({ seed: SEED, peril: PERIL, gnaw: GNAW, rows, lines }, null, 1));
    }
  }
}

describe.skipIf(!RUN)('T-826 six-year probe', () => {
  it('plays the three-year script for six years and logs the powder crews', () => {
    for (const c of CASES) drive(c.seed, c.peril, c.gnaw);
  }, 21_000_000);
});
