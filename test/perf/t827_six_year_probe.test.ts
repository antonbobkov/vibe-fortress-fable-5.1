/**
 * T-827: T-802's six-year probe (the three-year script played on for six years) for the siege
 * breakers as a whole: every `siegeBreakers` row on, against every row off at the same commit (each
 * floor out of reach), so the probe measures the whole feature over Years 1 to 6, past the three
 * years the sweep plays. T-826's probe, for every row. Each year's threats, deaths and living, the
 * breakers its warnings named, every breaker line, and the Threats panel's Breakers row at each
 * year's end.
 *
 * A measurement, not a gate: it runs only with `T827_PROBE=1`. `T827_CASES` (`seed:peril:on;…`,
 * default `three-years-p2-3:2:1`) plays several, one after the other; `on` 0 turns every row off.
 * `T827_YEARS` (default 6). `T827_TRACE=1` logs each dwarf's death. It writes
 * `out/t827/<seed>-p<peril>-b<on>.json`.
 *
 *   T827_PROBE=1 T827_CASES="three-years-p4-1:4:1;three-years-p4-1:4:0" npx vitest run -c vitest.perf.config.ts test/perf/t827_six_year_probe.test.ts
 */
import { describe, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import type { SiegeBreakerRow } from '@systems/threats/breakers';
import type { ThreatsReader } from '@systems/threats/reader';
import { breakersPreviewText } from '@ui/panels/threats';
import { Strings } from '@ui/strings';
import { checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress,
  threeYearsWorld } from '../scenarios/three_years_fortress';

const RUN = process.env['T827_PROBE'] === '1';
const YEARS = Number(process.env['T827_YEARS'] ?? 6);
/** `seed:peril:on` cases, `;`-separated, played one after the other. */
const CASES = (process.env['T827_CASES'] ?? 'three-years-p2-3:2:1')
  .split(';').filter((c) => c !== '').map((c) => {
    const [seed, peril, on] = c.split(':');
    return { seed: seed as string, peril: Number(peril ?? 2), on: on !== '0' };
  });
const OUT = 'out/t827';

interface YearRow {
  year: number; raids: number; sieges: number; siegeSizes: number[]; dwarfDeaths: number; living: number; renownEnd: number;
  renownMax: number; breakers: Record<string, number>; preview: string | null;
}

/** Each row's own floor, kept from the first case: the rows are the content module's objects, shared by every world of the process. */
const ORIGINAL = new Map<string, number>();
/** The cases whose script failed, reported after every case has played. */
const FAILED: string[] = [];

function drive(SEED: string, PERIL: number, ON: boolean): void {
  mkdirSync(OUT, { recursive: true });
  const w = threeYearsWorld(SEED, PERIL);
  // The base: every row stands, its floor out of reach.
  for (const row of w.game.registry.derived<readonly SiegeBreakerRow[]>('siegeBreakers') as unknown as { role: string; renown: number }[]) {
    if (!ORIGINAL.has(row.role)) ORIGINAL.set(row.role, row.renown);
    row.renown = ON ? (ORIGINAL.get(row.role) as number) : 1e9;
  }
  const strings = new Strings(w.game.registry);
  const state = setupThreeYearsFortress(w);
  const rows: YearRow[] = [];
  const lines: { day: number; type: string; fields: Record<string, unknown> }[] = [];
  const blank = (): Omit<YearRow, 'year' | 'living' | 'renownEnd' | 'preview'> => ({ raids: 0, sieges: 0, siegeSizes: [], dwarfDeaths: 0, renownMax: 0, breakers: {} });
  let acc = blank();
  const ent = w.game.world.entities;
  const dwarfSpecies = w.game.registry.table('creatures').index('dwarf');
  const watched = new Set(['PowderFuseLit', 'PowderBlown', 'PowderMisfired', 'PowderDrowned', 'TunnelHeard', 'TunnelBroke', 'RaidEnded', 'LockPickHeard',
    'LockPicked', 'DoorBroken', 'WallBroken', 'RamDropped', 'RockgnawLoose', 'EngravingDefaced', 'PerilRose']);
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
        for (const b of r['breakers'] as string[]) acc.breakers[b] = (acc.breakers[b] ?? 0) + 1;
        lines.push({ day, type: e.type, fields: { kind: r['kind'], breakers: r['breakers'] } });
      }
      if (watched.has(e.type)) lines.push({ day, type: e.type, fields: r });
      // `T827_TRACE=1`: each dwarf's death (where, by what, and the squad's answer then).
      if (process.env['T827_TRACE'] === '1' && e.type === 'CreatureDied' && r['faction'] === 'fortress' && r['species'] === dwarfSpecies) {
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
  const file = `${OUT}/${SEED}-p${PERIL}-b${ON ? 1 : 0}.json`;
  for (let day = 1; day <= days; day++) {
    const end = day * TICKS_PER_DAY;
    try {
      while (w.tick < end) {
        playThreeYears(w, state, Math.min(day <= 20 ? 100 : 300, end - w.tick));
        checkFortressWorkOrders(w, state);
        checkFortressRooms(w, state);
        checkFortressCaveFarm(w, state);
        checkFortressDefense(w, state);
      }
    } catch (err) {
      // A script fault ends the case with what it saw so far, and the next case still plays.
      lines.push({ day, type: 'ScriptFailed', fields: { message: String(err) } });
      writeFileSync(file, JSON.stringify({ seed: SEED, peril: PERIL, on: ON, rows, partial: acc, lines }, null, 1));
      console.log(`${SEED} p${PERIL} breakers=${ON} failed on day ${day}: ${String(err)}`);
      FAILED.push(`${SEED}:${PERIL}:${ON ? 1 : 0}`);
      return;
    }
    acc.renownMax = Math.max(acc.renownMax, threats().renown());
    if (day % DAYS_PER_YEAR === 0 || day === days) {
      rows.push({
        year: Math.ceil(day / DAYS_PER_YEAR), ...acc,
        living: ent.with(C.Labors).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length,
        renownEnd: +threats().renown().toFixed(1),
        preview: breakersPreviewText(strings, threats()),
      });
      acc = blank();
      console.log(`${SEED} p${PERIL} breakers=${ON} ${JSON.stringify(rows[rows.length - 1])} (${Math.round((Date.now() - t0) / 1000)} s)`);
      writeFileSync(file, JSON.stringify({ seed: SEED, peril: PERIL, on: ON, rows, lines }, null, 1));
    }
  }
}

describe.skipIf(!RUN)('T-827 six-year probe', () => {
  it('plays the three-year script for six years with the siege breakers and without them', () => {
    for (const c of CASES) drive(c.seed, c.peril, c.on);
    if (FAILED.length > 0) throw new Error(`script failed: ${FAILED.join(', ')}`);
  }, 21_000_000);
});
