/**
 * T-1229: why a study of the three-year fortress waits (`12` § Studies). Plays one seed as the sweep
 * plays it (the shift, the bootstrap's 100-tick looks, then 300) and, once a day, prints each study
 * that is ordered and not done: its points, where it is ordered (0: a global order), the dwarves with
 * its labor, the stock of its trial's inputs, and each host's orders ahead of it and its job.
 *
 * Run on GitHub: `gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1229_study_trace.test.ts
 * -f perf_env="PROBE_SEED=three-years-p4-6 PROBE_SHIFT=150 PROBE_DAYS=120"`. Not part of `npm test`.
 */
import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { studyLog } from '../scenarios/script-studies';
import { recipeInputFilter, type RecipeRow, type StudyRow, type WorkshopsReader } from '@systems/workshops';
import {
  checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders, playThreeYears, setupThreeYearsFortress, threeYearsWorld,
} from '../scenarios/three_years_fortress';

const SEED = process.env['PROBE_SEED'] ?? 'three-years-p4-6';
const PERIL = Number(process.env['PROBE_PERIL'] ?? (/-p(\d)-/.exec(SEED)?.[1] ?? '0'));
const SHIFT = Number(process.env['PROBE_SHIFT'] ?? '0');
const DAYS = Number(process.env['PROBE_DAYS'] ?? '120');
/** PROBE_SQUAD=1: every ten days, the forge's orders, the bars, the armed dwarves and the script's asks. */
const SQUAD = process.env['PROBE_SQUAD'] === '1';

describe('T-1229 trace: the studies that wait', () => {
  it(`${SEED} shift ${SHIFT}, ${DAYS} days`, () => {
    const w = threeYearsWorld(SEED, PERIL);
    const registry = w.game.registry;
    const table = registry.table<StudyRow>('studies');
    const rows = table.ids().map((id) => table.byId(id) as StudyRow);
    const skills = registry.table<{ id: string; labor: string }>('skills');
    const buildings = registry.table<{ id: string; magmaVariantOf?: string }>('buildings');
    const reader = w.readers.of<WorkshopsReader>('12');
    const jobs = w.readers.of<JobsReader>('11');
    const items = w.readers.of<ItemsReader>('13');
    const entities = w.game.world.entities;
    const label = (recipe: number): string => recipe < 0 ? `study:${table.idOf(-recipe)}` : (reader.recipe(recipe)?.id ?? String(recipe));
    if (SHIFT > 0) w.step(SHIFT);
    const state = setupThreeYearsFortress(w);
    let lastDay = 0;
    const look = (): void => {
      const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
      if (day === lastDay) return;
      lastDay = day;
      // PROBE_PROGRESS=<file>: each day's wall-clock time, for a run that slows down.
      const progress = process.env['PROBE_PROGRESS'];
      if (progress !== undefined) appendFileSync(progress, `${day} ${Date.now()}\n`);
      if (SQUAD && (day % 10 === 0 || (progress !== undefined && day >= 110))) {
        const forge = state.placedIds['forge'] ?? 0;
        const fstate = forge === 0 ? 'none' : entities.get(forge, C.Building)?.state ?? 'gone';
        const orders = forge === 0 ? '' : reader.ordersOf(forge).map((o) => `${label(o.recipe)}x${o.remaining}${o.mode === 'maintain' ? 'm' : ''}`).join(' ');
        const bar = registry.table('items').index('bar');
        const mats = registry.table<{ id: string }>('materials');
        const bars = ['iron', 'steel', 'copper', 'bronze'].map((m) => `${m}:${items.countAvailable({ type: bar, materialId: mats.index(m) } as never)}`).join(',');
        const armed = entities.with(C.Equipment).filter((id) => entities.get(id, C.Creature)?.faction === 'fortress' && (entities.get(id, C.Equipment)?.weapon ?? 0) !== 0).length;
        const strong = state.strong === undefined ? 'no strong' : `strong owed ${String((state.strong as { steelOwed?: boolean }).steelOwed)} paused ${(state.strong as { pausedOrders?: unknown[] }).pausedOrders?.length ?? 0}`;
        const asks = [...studyLog(w).asked].filter(([k]) => k.startsWith('forge') || k === 'alloy_steel').map(([k, n]) => `${k}:${n}`).join(',');
        const line = `[t1229sq] d${day} forge ${forge} ${fstate} [${orders}] bars ${bars} armed ${armed} squad ${state.squadId} ${strong} asks ${asks}`;
        console.log(line);
        if (progress !== undefined) appendFileSync(progress, `${line}\n`);
      }
      const adults = w.readers.of<DwarvesReader>('10').adults().filter((id) => entities.get(id, C.Creature)?.faction === 'fortress');
      for (const row of rows) {
        const view = reader.study(row.id);
        if (view === undefined || view.done || view.orderedAt === null) continue;
        const labor = skills.byId(row.skill[0] as string)?.labor ?? '?';
        const hands = adults.filter((id) => jobs.laborEnabled(id, labor)).length;
        const stock = row.trial.map((input) => `${input.match}:${items.countAvailable(recipeInputFilter(registry, input as RecipeRow['inputs'][number], { recipe: 0, remaining: 1, mode: 'once', threshold: 0, priority: 5 } as never))}`).join(',');
        const hosts = entities.with(C.Workshop).filter((id) => {
          const b = entities.get(id, C.Building);
          const type = b === undefined ? undefined : buildings.byIndex(b.type)?.id;
          return b?.state === 'built' && (type === row.at || (type !== undefined && buildings.byId(type)?.magmaVariantOf === row.at));
        });
        const hostText = hosts.map((id) => {
          const orders = reader.ordersOf(id).map((o) => `${label(o.recipe)}x${o.remaining}`).slice(0, 5).join(' ');
          const ws = entities.get(id, C.Workshop) as { currentJobId?: number; assignedWorker?: number } | undefined;
          return `#${id}[job ${ws?.currentJobId ?? 0} worker ${ws?.assignedWorker ?? 0}: ${orders}]`;
        }).join(' ');
        console.log(`[t1229] d${day} ${row.id} ${view.points}/${view.size} at ${view.orderedAt} ${labor} hands ${hands}/${adults.length} stock ${stock} hosts ${hostText}`);
      }
    };
    const end = DAYS * TICKS_PER_DAY;
    while (w.tick < end) {
      const started = Date.now();
      playThreeYears(w, state, Math.min(w.tick < 20 * TICKS_PER_DAY ? 100 : 300, end - w.tick));
      const progress = process.env['PROBE_PROGRESS'];
      if (progress !== undefined && Date.now() - started > 3000) appendFileSync(progress, `slow chunk to tick ${w.tick}: ${Date.now() - started} ms\n`);
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
      look();
    }
    expect(w.tick).toBeGreaterThan(0);
  }, 3_600_000);
});
