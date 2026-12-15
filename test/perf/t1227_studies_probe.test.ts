/**
 * T-1227: the three-year fortress with studies (`12` § Studies), measured against itself without.
 *
 * Plays one seed of the three-year script as the twenty-seed sweep plays it, with the study state from
 * its arrival when `DEEPHOLM_STUDIES=1` (`threeYearsStudies`) and knowing everything when `=0`. The
 * script's player orders the study of each workshop and recipe it asks for and has not worked out
 * (`script-studies.ts`). Records the day each workshop type becomes known (brought by a dwarf's craft,
 * or its study done), ordered and first built; each recipe study done; the trials and what they used
 * up; the share of the dwarves' time idle and at work (sampled every 20 ticks, adults of the
 * fortress); and the population and deaths at the end.
 *
 * Run on GitHub: `gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1227_studies_probe.test.ts
 * -f perf_env="DEEPHOLM_STUDIES=1 PROBE_SEED=three-years-p0-3 PROBE_OUT=out/studies.json"`. `PROBE_DAYS` shortens
 * it for a local look. Not part of `npm test`.
 */

import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { DwarvesReader } from '@systems/dwarves';
import type { StudyRow, WorkshopsReader } from '@systems/workshops';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsStudies,
  threeYearsWorld,
} from '../scenarios/three_years_fortress';
import { scriptRecord } from '../scenarios/script-commands';
import { studyLog } from '../scenarios/script-studies';

const SEED = process.env['PROBE_SEED'] ?? 'three-years-p0-3';
const PERIL = Number(process.env['PROBE_PERIL'] ?? (/-p(\d)-/.exec(SEED)?.[1] ?? '0'));
const DAYS = Number(process.env['PROBE_DAYS'] ?? String(3 * DAYS_PER_YEAR));
const OUT = process.env['PROBE_OUT'];

describe('T-1227 probe: the three-year fortress with studies', () => {
  it(`${SEED} at peril ${PERIL}, studies ${threeYearsStudies() ? 'on' : 'off'}`, () => {
    const w = threeYearsWorld(SEED, PERIL);
    const registry = w.game.registry;
    const buildings = registry.table<{ id: string }>('buildings');
    const studyTable = registry.table<StudyRow>('studies');
    const rows = studyTable.ids().map((id) => studyTable.byId(id) as StudyRow);
    const lockable = new Set(rows.filter((r) => r.workshop !== undefined).map((r) => r.workshop as string));
    const dwarf = registry.table('creatures').index('dwarf');
    const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;

    const known = new Map<string, { day: number; how: string }>();
    const builtDay = new Map<string, number>();
    const recipeStudies = new Map<string, number>();
    const trials = new Map<string, number>();
    const trialsBy = new Map<number, number>();
    const deaths: { day: number; cause: string }[] = [];
    const arrivals: { day: number; count: number }[] = [];
    w.game.world.onEvents((events) => {
      for (const e of events) {
        if (e.type === 'WorkshopBrought') {
          const type = String(e['workshopType']);
          if (!known.has(type)) known.set(type, { day: day(), how: `brought (${String(e['skill'])})` });
        } else if (e.type === 'StudyCompleted') {
          if (e['opens'] === 'workshop') known.set(String(e['workshopType']), { day: day(), how: 'studied' });
          else recipeStudies.set(String(e['studyId']), day());
        } else if (e.type === 'StudyAdvanced') {
          trials.set(String(e['studyId']), (trials.get(String(e['studyId'])) ?? 0) + 1);
          trialsBy.set(Number(e['dwarfId']), (trialsBy.get(Number(e['dwarfId'])) ?? 0) + 1);
        } else if (e.type === 'BuildingCompleted') {
          const b = w.game.world.entities.get(Number(e['id']), C.Building);
          const type = b === undefined ? undefined : buildings.byIndex(b.type)?.id;
          if (type !== undefined && lockable.has(type) && !builtDay.has(type)) builtDay.set(type, day());
        } else if (e.type === 'CreatureDied') {
          if (e['faction'] === 'fortress' && (e['species'] === dwarf || e['species'] === 'dwarf')) deaths.push({ day: day(), cause: String(e['cause'] ?? '') });
        } else if (e.type === 'ImmigrantsArrived') arrivals.push({ day: day(), count: Number(e['count'] ?? 0) });
      }
    });

    // The share of adult dwarf time idle and at work, by the brain's behaviour, every 20 ticks.
    const share = { idle: 0, work: 0, samples: 0 };
    const byYear: { idle: number; work: number; samples: number }[] = [0, 1, 2].map(() => ({ idle: 0, work: 0, samples: 0 }));
    const sample = (): void => {
      const ent = w.game.world.entities;
      const year = Math.min(2, Math.floor(w.tick / (DAYS_PER_YEAR * TICKS_PER_DAY)));
      for (const id of w.readers.of<DwarvesReader>('10').adults()) {
        const behavior = ent.get(id, C.Brain)?.behavior;
        const y = byYear[year] as { idle: number; work: number; samples: number };
        share.samples += 1; y.samples += 1;
        if (behavior === 'idle') { share.idle += 1; y.idle += 1; }
        if (behavior === 'work') { share.work += 1; y.work += 1; }
      }
    };

    const state = setupThreeYearsFortress(w);
    const end = DAYS * TICKS_PER_DAY;
    const bootstrap = 20 * TICKS_PER_DAY;
    while (w.tick < end) {
      playThreeYears(w, state, Math.min(w.tick < bootstrap ? 100 : 300, end - w.tick), sample);
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }

    const reader = w.readers.of<WorkshopsReader>('12');
    const log = studyLog(w);
    const pct = (n: number, of: number): number => Math.round((1000 * n) / Math.max(1, of)) / 10;
    const workshops = [...lockable].sort().map((type) => {
      const row = rows.find((r) => r.workshop === type) as StudyRow;
      return {
        type, known: reader.knowsWorkshop(type), day: known.get(type)?.day ?? null, how: known.get(type)?.how ?? (reader.studying() ? 'never' : 'known from the start'),
        ordered: log.ordered.has(row.id) ? Math.floor((log.ordered.get(row.id) as number) / TICKS_PER_DAY) + 1 : null,
        trials: trials.get(row.id) ?? 0, built: builtDay.get(type) ?? null, points: reader.study(row.id)?.points ?? 0, size: row.size,
      };
    });
    const studiesSpent: Record<string, number> = {};
    for (const [id, n] of trials) {
      const row = studyTable.byId(id) as StudyRow;
      for (const input of row.trial) studiesSpent[input.match] = (studiesSpent[input.match] ?? 0) + n * input.count;
    }
    const living = w.game.world.entities.with(C.Skills).filter((id) => w.game.world.entities.get(id, C.Creature)?.faction === 'fortress').length;
    const result = {
      seed: SEED, peril: PERIL, studies: reader.studying(), days: DAYS,
      workshops,
      recipeStudies: Object.fromEntries([...recipeStudies].sort((a, b) => a[1] - b[1])),
      recipeStudiesOrdered: [...log.ordered.keys()].filter((id) => studyTable.byId(id)?.workshop === undefined),
      trials: Object.fromEntries(trials), trialDwarves: trialsBy.size, trialsSpent: studiesSpent,
      asked: Object.fromEntries(log.asked), refused: Object.fromEntries(scriptRecord(w).rejected),
      idlePct: pct(share.idle, share.samples), workPct: pct(share.work, share.samples),
      byYear: byYear.map((y) => ({ idlePct: pct(y.idle, y.samples), workPct: pct(y.work, y.samples) })),
      living, deaths: deaths.length, deathCauses: deaths.map((d) => `${d.day}:${d.cause}`), waves: arrivals,
    };
    console.log(`[t1227] ${SEED} studies ${result.studies ? 'on' : 'off'}: living ${living}, deaths ${deaths.length}, idle ${result.idlePct}%, work ${result.workPct}% (by year ${JSON.stringify(result.byYear)})`);
    for (const ws of workshops) console.log(`[t1227]   ${ws.type.padEnd(18)} ${ws.how.padEnd(26)} day ${String(ws.day ?? '-').padStart(4)}  ordered ${String(ws.ordered ?? '-').padStart(4)}  trials ${ws.trials}  built ${ws.built ?? '-'}  points ${ws.points}/${ws.size}`);
    console.log(`[t1227]   recipe studies done ${JSON.stringify(result.recipeStudies)}; ordered ${JSON.stringify(result.recipeStudiesOrdered)}`);
    console.log(`[t1227]   trials spent ${JSON.stringify(studiesSpent)} by ${trialsBy.size} dwarves; asked ${JSON.stringify(result.asked)}`);
    if (OUT !== undefined) {
      mkdirSync(dirname(OUT), { recursive: true });
      writeFileSync(OUT, JSON.stringify(result, null, 1) + '\n');
    }
    expect(living + deaths.length).toBeGreaterThan(0);
  }, 3_600_000);
});
