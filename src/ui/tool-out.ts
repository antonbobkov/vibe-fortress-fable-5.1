/**
 * All the picks, or all the axes, are with soldiers while work waits for one: the head of Jobs says so (`panels.md` § Jobs,
 * *Who has the tools*), and after some days the log does (24 § Announcements and the log, No pick is free).
 *
 * Presentation only: it reads, and writes nothing but the UI's own `onceTold`.
 */
import { dayIndexOf } from '@core/calendar';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { Job, JobsReader } from '@systems/jobs';
import { TOOL_OUT_DAYS } from './constants';
import { holdersOf, TOOL_CATEGORY, WORK_TOOLS } from './job-wait';
import type { MessageEnv } from './messages';

/** A tool nobody at work has a free one of, because soldiers hold it ({@link toolsOut}). */
export interface ToolOut {
  readonly tool: 'pick' | 'axe';
  /** "No pick is free. 2 are with soldiers." */
  readonly text: string;
  /** The jobs that have waited for it a day or more, oldest first. */
  readonly jobs: readonly EntityId[];
}

/** Whether a dwarf serves in a squad that the player set to train or stand on duty: an alert, which calls every squad out for a while, changes nothing (16's `toolNeed`). */
function serves(env: MessageEnv, id: EntityId): boolean {
  const squad = env.readers.entities.get(env.readers.entities.get(id, C.Soldier)?.squadId ?? 0, C.Squad);
  return squad !== undefined && (squad.modeBefore ?? squad.mode) !== 'off';
}

/**
 * The picks or the axes when work has waited a day for one, none lies free, and every one the hall has is with a soldier,
 * or out on a raid beside one: nobody can dig, or fell, until the player does something (`panels.md` § Jobs, *Who has the tools*).
 */
export function toolsOut(env: MessageEnv, all: readonly Pick<Job, 'id' | 'state' | 'blockedReason' | 'tool' | 'createdTick'>[]): ToolOut[] {
  if (!env.readers.has('13')) return [];
  const items = env.readers.of<ItemsReader>('13');
  const s = env.strings;
  const now = env.readers.calendar.tick;
  return WORK_TOOLS.flatMap(([tool]) => {
    const waiting = all.filter((j) => j.tool === tool && (j.state === 'open' || (j.state === 'blocked' && j.blockedReason === 'no_tool')) && now - j.createdTick >= TICKS_PER_DAY);
    if (waiting.length === 0) return [];
    const category = TOOL_CATEGORY[tool] as string;
    if (items.countAvailable({ category }) > 0) return [];
    const holders = holdersOf(env, category);
    const away = holders.filter((id) => env.readers.entities.has(id, C.Away)).length;
    const soldiers = holders.filter((id) => !env.readers.entities.has(id, C.Away) && serves(env, id)).length;
    if (soldiers === 0 || soldiers + away < holders.length) return [];
    const text = [
      s.get('ui.jobs.tool_out', { tool: s.get(`ui.job_wait.tool.${tool}.one`) }),
      s.get('ui.jobs.tool_out.soldiers', { n: soldiers }),
      ...(away === 0 ? [] : [s.get('ui.jobs.tool_out.raid', { n: away })]),
    ].join(' ');
    return [{ tool, text, jobs: waiting.sort((a, b) => a.createdTick - b.createdTick || a.id - b.id).map((j) => j.id) }];
  });
}

/**
 * The day's look: the line once soldiers have held a tool so for `TOOL_OUT_DAYS` days, once a season for each tool, and the
 * tile of the job that has waited longest. `told` (`onceTold`) keeps the day it began and the season it was told in.
 */
export function toolOutNews(env: MessageEnv, told: string[], tick: number): { readonly key: string; readonly text: string; readonly tile: TileIndex | undefined } | null {
  const jobs = env.readers.has('11') ? env.readers.of<JobsReader>('11') : null;
  const now = jobs === null ? [] : toolsOut(env, jobs.list());
  const day = dayIndexOf(tick);
  let news: ReturnType<typeof toolOutNews> = null;
  for (const [tool] of WORK_TOOLS) {
    const since = `out:${tool}:`;
    const season = `out_told:${tool}:${Math.floor(day / DAYS_PER_SEASON)}`;
    const out = now.find((o) => o.tool === tool);
    const began = told.find((key) => key.startsWith(since));
    if (out === undefined || began === undefined) {
      told.splice(0, told.length, ...told.filter((key) => !key.startsWith(since)), ...(out === undefined ? [] : [`${since}${day}`]));
      continue;
    }
    if (news !== null || day - Number(began.slice(since.length)) < TOOL_OUT_DAYS || told.includes(season)) continue;
    told.splice(0, told.length, ...told.filter((key) => !key.startsWith(`out_told:${tool}:`)), season);
    const key = `announce.tool_out.${tool}`;
    const at = jobs?.get(out.jobs[0] as EntityId)?.target;
    news = { key, text: env.strings.get(key, { why: out.text, todo: env.strings.get(`ui.jobs.tool_out.todo.${tool}`) }), tile: at?.kind === 'tile' ? at.ref : undefined };
  }
  return news;
}
