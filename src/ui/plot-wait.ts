/**
 * An empty farm plot whose seeds nobody sows (07 § Player-facing behavior, T-1790): its `plant` jobs have waited
 * `PLOT_WAIT_DAYS` days, and why, as the Jobs panel says it. The plot's panel says so while it lasts, and the log once a
 * season for each plot. A plot with a crop on it, or with a farmer on his way to it, is no such plot. Presentation only.
 */

import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { Job, JobsReader } from '@systems/jobs';
import type { PlantsReader } from '@systems/plants';
import { PLOT_WAIT_DAYS } from './constants';
import { jobWaitText } from './job-wait';
import { capitalize, zoneName, type MessageEnv } from './messages';

export interface PlotWait { readonly zoneId: EntityId; readonly n: number; readonly days: number; readonly why: string; readonly tile: TileIndex }

/** The empty plots that wait to be sown, ascending id; one plot alone when `zoneId` names it. */
export function plotWaits(env: MessageEnv, zoneId?: EntityId): PlotWait[] {
  const { readers } = env;
  if (!readers.has('07') || !readers.has('11') || !readers.has('14')) return [];
  const plants = readers.of<PlantsReader>('07');
  const byPlot = new Map<EntityId, Job[]>();
  for (const job of readers.of<JobsReader>('11').list()) {
    const zone = job.data['zone'];
    if (job.producer !== 'plants' || !job.key.startsWith('plant:') || typeof zone !== 'number' || (zoneId !== undefined && zone !== zoneId)) continue;
    byPlot.set(zone, [...(byPlot.get(zone) ?? []), job]);
  }
  const now = readers.calendar.tick;
  const out: PlotWait[] = [];
  for (const [zone, jobs] of [...byPlot].sort((a, b) => a[0] - b[0])) {
    const since = Math.min(...jobs.map((j) => j.createdTick));
    if (now - since < PLOT_WAIT_DAYS * TICKS_PER_DAY || jobs.some((j) => j.workerId !== 0)) continue;
    if ((readers.of<BuildingsReader>('14').zone(zone)?.tiles ?? []).some((t) => plants.cropAt(t) !== 0)) continue;
    // What most of them wait for is what the first blocked one says: they are one kind of job at one place.
    const first = jobs.find((j) => j.state === 'blocked') ?? jobs[0] as Job;
    const why = capitalize(jobWaitText(env, first) ?? '').replace(/\.$/, '');
    if (why !== '') out.push({ zoneId: zone, n: jobs.length, days: Math.floor((now - since) / TICKS_PER_DAY), why, tile: first.target.ref });
  }
  return out;
}

/** The day's look: the first plot not yet told of this season, with its line; `told` keeps which were (`onceTold`). */
export function plotWaitNews(env: MessageEnv, told: string[]): { readonly text: string; readonly tile: TileIndex } | null {
  const season = Math.floor(env.readers.calendar.tick / (DAYS_PER_SEASON * TICKS_PER_DAY));
  for (const wait of plotWaits(env)) {
    const own = `plot_wait:${wait.zoneId}:`;
    if (told.includes(`${own}${season}`)) continue;
    const was = told.findIndex((k) => k.startsWith(own));
    if (was >= 0) told.splice(was, 1);
    told.push(`${own}${season}`);
    return { tile: wait.tile, text: env.strings.get('announce.plot_waits', { plot: zoneName(env, wait.zoneId), days: wait.days, why: wait.why }) };
  }
  return null;
}
