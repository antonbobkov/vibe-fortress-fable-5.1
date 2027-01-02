/**
 * The jobs panel: `ui-screens/panels.md` § Jobs and `11` § Player-facing behavior (open, claimed
 * and blocked jobs with their reasons; labor priorities 1–9). `[p]` steps the selected job's
 * priority (`SetJobPriority`, wrapping 1–9), `[x]` cancels it (`CancelJob`; a build
 * job by its plan, `CancelBuilding`), `[Enter]` centres on its target; `[o] standing orders` belongs
 * to the orders panel (M4/M5) and is dim.
 */

import { C } from '@core/components';
import type { Command } from '@core/commands';
import { DAYS_PER_YEAR, PRIORITY_DEFAULT, PRIORITY_MAX, PRIORITY_MIN, TICKS_PER_DAY } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { DwarvesReader } from '@systems/dwarves';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { otherBedsFor, type OtherBeds } from '../other-beds';
import type { JobsReader } from '@systems/jobs';
import { WANTS_SHOWN } from '../constants';
import type { LogLine } from '../announcements';
import type { Surface } from '../surface';
import { acceleratorLabel } from '../keymap';
import { PanelFilter, drawPanelFilter } from './filter';
import { buildingName, buildingNumber, capitalize, jobBlockText, keepCounts, type JobBlockText, wrapHang, wrapText } from '../messages';
import { jobWait, toolLines } from '../job-wait';
import { toolsOut, type ToolOut } from '../tool-out';
import { byTrouble, jobTrouble, siteOf, type JobPart, type JobTrouble } from '../job-trouble';
import { inspiredJobText } from '../inspiration';
import { roomWaitText } from '../room-wait';
import { captionButtons, clampList, CursorHold, elsewhere, keyCells, label, separator, table, wrapLabel, type ListState } from '../widgets';
import { buildings, ownKeyRun, tileXyz, type PanelContext } from './context';
import { dwarvesOf, isIdle } from './units';
import { listIcons } from './gfx';

type JobLike = ReturnType<JobsReader['list']>[number];

/**
 * A row of the job list: one job, or a batch (`panels.md` § Jobs): two or more jobs of one type and
 * priority, all open or all blocked for the same reason, on bare tiles or on targets of one kind (a
 * building type, an item type), standing as one row in the place of the first of them. The `fold` row
 * holds every job set aside, and stands above their own rows when `Enter` has opened it.
 */
export interface JobRow {
  readonly jobs: readonly JobLike[];
  readonly part: JobPart;
  readonly fold: boolean;
  /** What the cursor follows as the list moves under it: the batch's key, or the job's. */
  readonly key: string;
}

/** The key of the row that folds the jobs set aside. */
const FOLD_KEY = 'fold';

/** A job as the list places it: its part, and its reason's words when it is blocked. */
interface Placed {
  readonly job: JobLike;
  readonly trouble: JobTrouble;
  readonly block: JobBlockText | null;
  /** An open job that has waited a day for a pick or an axe while soldiers hold them all ({@link toolsOut}): that tool. */
  readonly out?: ToolOut['tool'];
}

/** What the panel works out from the board, kept while the world's stamp and the filters hold. */
interface JobsView {
  readonly jobs: readonly JobLike[];
  readonly rows: readonly JobRow[];
  readonly placed: ReadonlyMap<number, Placed>;
  /** What the dwarves are at ({@link dwarvesLine}). */
  readonly doing: string;
  /** Who has the picks or the axes while many jobs wait for them ({@link toolLines}). */
  readonly tools: readonly string[];
  /** The picks or the axes that are all with soldiers while work waits for one ({@link toolsOut}). */
  readonly out: readonly ToolOut[];
}

/**
 * What a job batches by: its type, priority, state, its reason when blocked (the words its row
 * shows) and its target's kind (a bare tile, or the target's name: "bed", "straw", a creature's
 * species: "deer"); null for a job that never batches: claimed (its worker is its fact), or on a
 * creature the list names by its own name (a dwarf a patient's carry is for, a named animal).
 */
function batchKey(ctx: PanelContext, panel: JobsPanel, p: Placed): string | null {
  const j = p.job;
  if (j.state !== 'open' && !(j.state === 'blocked' && j.blockedReason !== null)) return null;
  if (j.target.kind !== 'tile' && ownNamed(ctx, j.target.ref)) return null;
  const reason = j.state === 'blocked' ? `${j.blockedReason ?? ''}:${p.trouble.inTurn ? 'turn' : p.block?.short ?? ''}` : '';
  const target = j.target.kind === 'tile' ? '' : jobText(ctx, panel, j);
  return `${j.type}|${j.priority}|${j.state}|${reason}|${j.target.kind}|${target}`;
}

/** The letters this panel binds that are panels' letters too: a text that means the panel says `[Esc]` first (its `[o]` is Orders itself). */
const OWN_LETTERS = 'ls';

export class JobsPanel {
  readonly list: ListState = { selected: 0, scroll: 0 };

  readonly filter = new PanelFilter();
  /** The cursor is on the "Orders waiting" rows (Tab), not on the job list. */
  focusWaiting = false;
  /** The cursor and window of the "Orders waiting" rows. */
  readonly waitingList: ListState = { selected: 0, scroll: 0 };
  /** That cursor keeps its order while others start or are done. */
  private readonly waitingHold = new CursorHold<string>();
  labor = '';
  state: 'all' | 'open' | 'claimed' | 'blocked' = 'all';
  /** Jobs whose batch `Enter` has opened to its rows. Presentation state, not saved. */
  private readonly opened = new Set<number>();
  /** `Enter` has opened the jobs set aside to their rows. */
  private asideOpen = false;
  /** The row the cursor is on, so it stays on it as the list moves. */
  private anchor: { readonly key: string; readonly job: number; readonly index: number } | null = null;
  /** The list as last worked out, and the stamp and filters it was worked out for ({@link PanelContext.worldStamp}). */
  private memo: { readonly readers: PanelContext['readers']; readonly stamp: string; readonly view: JobsView } | null = null;
  /**
   * The line under the list for a job open more than a day: why nobody has taken it
   * ({@link jobWait}), and for a lever to be pulled under the Hearth alert at once; '' for any other job. Read each frame, so a labor turned on while paused
   * shows at once.
   */
  waitLine(ctx: PanelContext, j: JobLike): string {
    if (j.state !== 'open') return '';
    if (ctx.readers.calendar.tick - j.createdTick <= TICKS_PER_DAY && ctx.readers.of<JobsReader>('11').leverWay(j.id) === null) return '';
    return jobWait(ctx, j)?.text ?? '';
  }

  /**
   * The live jobs, by priority. Each call copies the whole board (`JobsReader.list()` copies every
   * job with its inputs), so the draw reads {@link view}, which is kept.
   */
  allJobs(ctx: PanelContext): JobLike[] {
    if (!ctx.readers.has('11')) return [];
    return ctx.readers
      .of<JobsReader>('11')
      .list()
      .filter((j) => j.state !== 'done' && j.state !== 'cancelled')
      .sort((a, b) => a.priority - b.priority || a.id - b.id);
  }

  laborOf(ctx: PanelContext, j: JobLike): string {
    const override = j.data['labor'];
    return typeof override === 'string' ? override : ctx.registry.table<{ id: string; labor: string }>('jobTypes').byIndex(j.type)?.labor ?? '';
  }

  /** The jobs the filters let through, by priority; of `all` when the caller has read them. */
  jobs(ctx: PanelContext, all: readonly JobLike[] = this.allJobs(ctx)): JobLike[] {
    const text = this.filter.value.toLowerCase();
    return all.filter(j => (this.labor === '' || this.laborOf(ctx, j) === this.labor)
      && (this.state === 'all' || (this.state === 'claimed' ? !['open', 'blocked'].includes(j.state) : j.state === this.state))
      && (text === '' || jobText(ctx, this, j).toLowerCase().includes(text)
        || (ctx.readers.entities.get(j.workerId, C.Creature)?.name ?? '').toLowerCase().includes(text)));
  }

  /** The waiting orders the Jobs text filter lets through. */
  waitingOf(orders: WaitingOrders | undefined): { readonly index: number; readonly text: string }[] {
    const needle = this.filter.value.toLowerCase();
    const rows = (orders?.list() ?? []).filter((o) => needle === '' || o.text.toLowerCase().includes(needle));
    this.waitingHold.follow(this.waitingList, rows.map((o) => o.key ?? o.text));
    return rows;
  }

  /** `Tab`: the cursor goes to the waiting rows and back; false when there are none. */
  toggleWaiting(orders: WaitingOrders | undefined): boolean {
    const count = this.waitingOf(orders).length;
    if (count === 0) { this.focusWaiting = false; return false; }
    this.focusWaiting = !this.focusWaiting;
    this.waitingList.selected = Math.max(0, Math.min(count - 1, this.waitingList.selected));
    return true;
  }

  /** `↑` `↓` on the waiting rows. */
  moveWaiting(delta: number, orders: WaitingOrders | undefined): void {
    const count = this.waitingOf(orders).length;
    this.waitingList.selected = Math.max(0, Math.min(count - 1, this.waitingList.selected + delta));
  }

  /** `Enter` on a waiting row: Orders opens with that order selected, as the click does. */
  openWaiting(orders: WaitingOrders | undefined): boolean {
    const row = this.waitingOf(orders)[this.waitingList.selected];
    if (row === undefined || orders === undefined) return false;
    orders.open(row.index);
    return true;
  }

  /** The panel closed: it opens again at its top, the jobs set aside folded. */
  closed(): void {
    this.asideOpen = false;
    this.resetSelection();
  }

  resetSelection(): void {
    this.anchor = null;
    this.waitingList.selected = 0;
    this.waitingList.scroll = 0;
    this.list.selected = 0;
    this.list.scroll = 0;
  }

  cycleLabor(ctx: PanelContext): void {
    const present = new Set(this.allJobs(ctx).map(j => this.laborOf(ctx, j)));
    const choices = ['', ...ctx.registry.table('labors').ids().filter(id => present.has(id))];
    this.labor = choices[(choices.indexOf(this.labor) + 1) % choices.length] ?? '';
    this.resetSelection();
  }

  /** `[g]`: the view goes to the nearest of the things that lie where nobody can go, from the hearth hall; false with none. */
  goBeyond(ctx: PanelContext): boolean {
    if (!ctx.readers.has('13')) return false;
    const { map } = ctx.readers;
    const hall = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14').hearthHallTiles()[0] : undefined;
    const items = ctx.readers.of<ItemsReader>('13');
    const id = items.beyondReachNearest(hall ?? map.index(map.w >> 1, map.h >> 1, 0));
    if (id === 0) return false;
    ctx.focusOn(items.tileOf(id));
    return true;
  }

  cycleState(): void {
    const choices = ['all', 'open', 'claimed', 'blocked'] as const;
    this.state = choices[(choices.indexOf(this.state) + 1) % choices.length] ?? 'all';
    this.resetSelection();
  }

  /**
   * The list, in its three parts (`panels.md` § Jobs, *Order*): the stuck jobs, what someone waits for
   * and the newest first; the work, by priority; the jobs set aside, folded into one row. Worked out
   * once for a world's stamp: a frame of a paused game reads nothing again.
   */
  view(ctx: PanelContext): JobsView {
    const world = ctx.worldStamp?.();
    const stamp = world === undefined || world === '' ? null : `${world}|${this.labor}|${this.state}|${String(this.asideOpen)}|${this.opened.size}|${this.filter.value}`;
    let view = this.memo?.view;
    if (view === undefined || stamp === null || this.memo?.readers !== ctx.readers || this.memo.stamp !== stamp) {
      view = this.build(ctx);
      this.memo = stamp === null ? null : { readers: ctx.readers, stamp, view };
    }
    this.follow(view.rows);
    return view;
  }

  private build(ctx: PanelContext): JobsView {
    const all = this.allJobs(ctx);
    const jobs = this.jobs(ctx, all);
    const clock = ctx.noPathClock?.() ?? null;
    const placed = new Map<number, Placed>();
    const out = toolsOut(ctx, all);
    const parts: Record<JobPart, Placed[]> = { stuck: [], work: [], aside: [] };
    for (const job of jobs) {
      const block = job.state === 'blocked' && job.blockedReason !== null ? jobBlockText(ctx, job) : null;
      const tool = out.find((o) => o.jobs.includes(job.id))?.tool;
      const trouble = jobTrouble(ctx, job, clock, block?.coming === true);
      const p: Placed = tool === undefined ? { job, trouble, block } : { job, trouble: { ...trouble, part: 'stuck' }, block, out: tool };
      placed.set(job.id, p);
      parts[p.trouble.part].push(p);
    }
    const order = (a: Placed, b: Placed): number => byTrouble(a, b);
    const rows = [...this.batches(ctx, 'stuck', parts.stuck.sort(order)), ...this.batches(ctx, 'work', parts.work)];
    const aside = parts.aside.sort(order);
    // A text filter looks for a job by its name, so it shows the ones set aside too.
    const fold = aside.length > 0 && this.filter.value === '';
    if (fold) rows.push({ jobs: aside.map((p) => p.job), part: 'aside', fold: true, key: FOLD_KEY });
    if (!fold || this.asideOpen) rows.push(...this.batches(ctx, 'aside', aside));
    return { jobs, rows, placed, doing: dwarvesLine(ctx), tools: toolLines(ctx, all, out.map((o) => o.tool)), out };
  }

  /** The rows of one part: each batch one row until `Enter` opens it, in the place of its first job. */
  private batches(ctx: PanelContext, part: JobPart, placed: readonly Placed[]): JobRow[] {
    const rows: { jobs: JobLike[]; key: string }[] = [];
    // A batch's key holds its priority: a later job of one joins it, wherever it stands.
    const batches = new Map<string, JobLike[]>();
    for (const p of placed) {
      // A job of an opened batch is a row of its own, in its own place, while it lasts.
      const key = this.opened.has(p.job.id) ? null : batchKey(ctx, this, p);
      const run = key === null ? undefined : batches.get(key);
      if (run !== undefined) { run.push(p.job); continue; }
      const fresh = [p.job];
      rows.push({ jobs: fresh, key: key === null ? `job:${p.job.id}` : `${part}:${key}` });
      if (key !== null) batches.set(key, fresh);
    }
    return rows.map((r) => ({ ...r, part, fold: false }));
  }

  /** The cursor stays on its row when the rows above it come and go, so `[x]` meets the row that was looked at. */
  private follow(rows: readonly JobRow[]): void {
    const was = this.anchor;
    if (was !== null && was.index === this.list.selected && rows[was.index]?.key !== was.key) {
      const byKey = rows.findIndex((r) => r.key === was.key);
      const at = byKey >= 0 ? byKey : rows.findIndex((r) => !r.fold && r.jobs.some((j) => j.id === was.job));
      if (at >= 0) this.list.selected = at;
    }
    const row = rows[this.list.selected];
    this.anchor = row === undefined ? null : { key: row.key, job: row.fold ? 0 : row.jobs[0]?.id ?? 0, index: this.list.selected };
  }

  rows(ctx: PanelContext): readonly JobRow[] {
    return this.view(ctx).rows;
  }

  selectedRow(ctx: PanelContext): JobRow | undefined {
    return this.rows(ctx)[this.list.selected];
  }

  /** Whether the cursor is on the row that folds the jobs set aside. */
  onFold(ctx: PanelContext): boolean {
    return this.selectedRow(ctx)?.fold === true;
  }

  /** Whether the jobs set aside are listed under their row. */
  get asideListed(): boolean {
    return this.asideOpen;
  }

  /** The selected row's job, or a batch's first; none on the row that folds the jobs set aside. */
  selected(ctx: PanelContext): JobLike | undefined {
    const row = this.selectedRow(ctx);
    return row === undefined || row.fold ? undefined : row.jobs[0];
  }

  /** `Enter` on the row of the jobs set aside lists them under it, or folds them away; false on any other row. */
  toggleAside(ctx: PanelContext): boolean {
    if (this.selectedRow(ctx)?.fold !== true) return false;
    this.asideOpen = !this.asideOpen;
    return true;
  }

  /** `Enter` on a batch opens it to its rows; false on a row of one job. */
  openBatch(ctx: PanelContext): boolean {
    const row = this.selectedRow(ctx);
    if (row === undefined || row.fold || row.jobs.length < 2) return false;
    for (const j of row.jobs) this.opened.add(j.id);
    return true;
  }

  move(delta: number, ctx: PanelContext): void {
    const n = this.rows(ctx).length;
    this.list.selected = Math.max(0, Math.min(Math.max(0, n - 1), this.list.selected + delta));
  }

  /**
   * `[p]` sooner: one step toward 1, the most urgent; `[S-p]` later: one step toward 9. Neither wraps:
   * at the end of the scale nothing is sent (an empty list). For every job of a batch.
   */
  priority(ctx: PanelContext, later = false): Command[] | null {
    const row = this.selectedRow(ctx);
    const j = row?.jobs[0];
    if (row === undefined || row.fold || j === undefined) return null;
    const next = later ? Math.min(PRIORITY_MAX, j.priority + 1) : Math.max(PRIORITY_MIN, j.priority - 1);
    if (next === j.priority) return [];
    return row.jobs.map((job) => ({ type: 'SetJobPriority', jobId: job.id, priority: next }));
  }

  /**
   * `[x]`: cancel the job, or every job of a batch. A batch of hunts of one species also stops the
   * species' hunting, as `[h]` in Animals › Wild does, so the hunts are not made again. A build job's
   * plan is cancelled, as its own panel's `[x]` does: 14 makes the job again while the plan stands (T-1478).
   */
  cancel(ctx: PanelContext): Command[] | null {
    const row = this.selectedRow(ctx);
    // The jobs set aside are of many kinds: `Enter` lists them, and each kind is cancelled on its own.
    if (row === undefined || row.fold) return null;
    const cancels: Command[] = row.jobs.map((job) => plannedBuilding(ctx, job)
      ? { type: 'CancelBuilding', buildingId: job.target.ref }
      : { type: 'CancelJob', jobId: job.id });
    const species = row.jobs.length > 1 ? huntedSpecies(ctx, row) : null;
    return species === null ? cancels : [{ type: 'SetHuntable', species, on: false }, ...cancels];
  }

  /**
   * `[w]`: the build jobs of the row take the cloth kept for wounds, or leave it again (12 § Cloth kept for
   * dressings, Let go); null when the row waits for no kept cloth.
   */
  useKept(ctx: PanelContext): Command[] | null {
    const row = this.selectedRow(ctx);
    if (row === undefined || row.fold || keptKey(row.jobs[0]) === '') return null;
    const on = row.jobs[0]?.data['takesKept'] !== true;
    return row.jobs.map((job) => ({ type: 'UseKeptCloth', buildingId: job.target.ref, on }));
  }

  /** `[w]` on a bed that waits while beds of another kind lie in stock: those are used (14 § Zones, Another kind of bed); null for any other row. */
  otherBeds(ctx: PanelContext): OtherBeds | null {
    const row = this.selectedRow(ctx);
    const job = row === undefined || row.fold ? undefined : row.jobs[0];
    return job === undefined || job.target.kind === 'tile' || job.state !== 'blocked' ? null : otherBedsFor(ctx, job.target.ref);
  }

  private otherBedsCaption(ctx: PanelContext): string {
    const beds = this.otherBeds(ctx);
    return beds === null ? '' : `[w] ${beds.caption}`;
  }

  /** The caption of `[w]` for a job: it waits for the kept cloth, or may take it, or for a bed while others lie; '' for any other job. */
  keptLine(ctx: PanelContext, job: JobLike | undefined): string {
    const key = keptKey(job);
    return key !== '' ? ctx.strings.get(key) : job === undefined ? '' : this.otherBedsCaption(ctx);
  }

  /** The tile a job is at: its target tile, or its target entity's tile. */
  tileOf(ctx: PanelContext, j: JobLike): TileIndex | null {
    if (j.target.kind === 'tile') return j.target.ref;
    const anchor = j.data['anchorTile'];
    if (typeof anchor === 'number') return anchor;
    const building = ctx.readers.entities.get(j.target.ref as EntityId, C.Building);
    if (building) return building.origin;
    const p = ctx.readers.entities.get(j.target.ref as EntityId, C.Position);
    return p === undefined ? null : ctx.readers.map.index(p.x, p.y, p.z);
  }
}

/** The strings key of the kept cloth's caption for a job; '' for one that has nothing to do with it. */
function keptKey(job: JobLike | undefined): string {
  if (job === undefined || job.state !== 'blocked') return '';
  return job.data['clothKept'] === true ? 'ui.jobs.kept_off' : job.data['takesKept'] === true ? 'ui.jobs.kept_on' : '';
}

/** Whether a job builds a building still planned or being built. */
function plannedBuilding(ctx: PanelContext, j: JobLike): boolean {
  if (j.target.kind === 'tile' || ctx.readers.of<JobsReader>('11').typeOf(j.id) !== 'build') return false;
  const state = buildings(ctx)?.get(j.target.ref)?.state;
  return state === 'planned' || state === 'constructing';
}

/** The species a row's jobs all hunt, or null when they are not all hunts of one species. */
function huntedSpecies(ctx: PanelContext, row: JobRow): number | null {
  const jobs = ctx.readers.of<JobsReader>('11');
  let species: number | null = null;
  for (const j of row.jobs) {
    if (jobs.typeOf(j.id) !== 'hunt' || j.target.kind === 'tile') return null;
    const s = ctx.readers.entities.get(j.target.ref, C.Creature)?.species;
    if (s === undefined || (species !== null && s !== species)) return null;
    species = s;
  }
  return species;
}

/** A job made by a recipe, named as Orders names the recipe ("Craft bed", "Brew drink"), an inspired work by what it makes ("Making Stormfell"); null for any other job. */
function recipeName(ctx: PanelContext, j: JobLike): string | null {
  const id = j.data['recipe'];
  if (typeof id !== 'string') return inspiredJobText(ctx, j);
  return ctx.registry.table<{ id: string; name: string }>('recipes').byId(id)?.name ?? null;
}

/** A row's job named short: its recipe's name, else its kind ("Haul", "Craft bed"). */
function jobShortName(ctx: PanelContext, j: JobLike): string {
  return recipeName(ctx, j) ?? jobTypeName(ctx, ctx.readers.of<JobsReader>('11').typeOf(j.id) ?? '');
}

function jobText(ctx: PanelContext, panel: JobsPanel, j: JobLike): string {
  const type = ctx.readers.of<JobsReader>('11').typeOf(j.id) ?? '';
  const name = jobTypeName(ctx, type);
  // A recipe's job says what it makes, and at which workshop: "Craft bed at carpenter's workshop".
  const recipe = recipeName(ctx, j);
  if (recipe !== null) {
    const building = j.target.kind === 'tile' ? undefined : ctx.readers.entities.get(j.target.ref, C.Building);
    const workshop = building === undefined ? undefined : ctx.registry.table<{ id: string; name: string }>('buildings').byIndex(building.type)?.name.toLowerCase();
    return workshop === undefined ? recipe : ctx.strings.get('ui.jobs.recipe_at', { recipe, workshop });
  }
  if (j.target.kind !== 'tile') {
    // A trade names its depot by the depot's number, to fit the column: "Trade, depot #1".
    const b = buildings(ctx);
    const depot = type === 'trade' ? b?.get(j.target.ref) : undefined;
    if (depot !== undefined && b !== null) return ctx.strings.get('ui.jobs.trade_at', { n: buildingNumber(b, j.target.ref) });
    const building = ctx.readers.entities.get(j.target.ref, C.Building);
    const item = ctx.readers.entities.get(j.target.ref, C.Item);
    const target = building ? ctx.registry.table<{ id: string; name: string }>('buildings').byIndex(building.type)?.name.toLowerCase()
      : item ? ctx.registry.table<{ id: string; name: string }>('items').byIndex(item.type)?.name.toLowerCase()
        : creatureTargetName(ctx, j.target.ref);
    return target ? `${name} ${target}` : name;
  }
  const tile = panel.tileOf(ctx, j);
  if (tile === null) return name;
  const p = tileXyz(ctx, tile);
  return `${name} (${p.x},${p.y},z${p.z})`;
}

/** A batch's row: the job's name and how many (`Dig ×19`, `Build bed ×9`, `Haul straw ×18`). */
function batchText(ctx: PanelContext, panel: JobsPanel, row: JobRow): string {
  const first = row.jobs[0] as JobLike;
  const type = ctx.readers.of<JobsReader>('11').typeOf(first.id) ?? '';
  const name = first.target.kind === 'tile' ? recipeName(ctx, first) ?? jobTypeName(ctx, type) : jobText(ctx, panel, first);
  return ctx.strings.get('ui.jobs.batch', { name, n: row.jobs.length });
}

/**
 * A batch's cell: whole when it fits, else its kind and count (`Haul ×18`), else the kind cut with
 * `»` before the count: the count is the fact, the name may be cut.
 */
function batchCell(ctx: PanelContext, text: string, kind: string, n: number, room: number): string {
  const short = ctx.strings.get('ui.jobs.batch', { name: kind, n });
  const fit = fitCell(text, short, room);
  if (Array.from(fit).length <= room) return fit;
  const count = Array.from(short).length - Array.from(kind).length;
  return ctx.strings.get('ui.jobs.batch', { name: `${Array.from(kind).slice(0, Math.max(0, room - count - 1)).join('')}»`, n });
}

/** A job type's name: its string ("Haul"), else its id in words with a capital ("Plant", "Carry patient"). */
export function jobTypeName(ctx: PanelContext, type: string): string {
  if (ctx.strings.has(`ui.jobs.type.${type}`)) return ctx.strings.get(`ui.jobs.type.${type}`);
  const words = type.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A creature a job targets: a dwarf or a named animal by its name, any other by its species ("Hunt wild horse"). */
export function creatureTargetName(ctx: PanelContext, id: EntityId): string | undefined {
  const creature = ctx.readers.entities.get(id, C.Creature);
  if (creature === undefined) return undefined;
  const species = ctx.registry.table<{ id: string; name: string }>('creatures').byIndex(creature.species);
  return ownNamed(ctx, id) ? creature.name : species?.name ?? creature.name;
}

/** Whether a job's target is a creature with a name of its own (a dwarf, a named animal), not its species'. */
function ownNamed(ctx: PanelContext, id: EntityId): boolean {
  const creature = ctx.readers.entities.get(id, C.Creature);
  if (creature === undefined) return false;
  const species = ctx.registry.table<{ id: string; name: string }>('creatures').byIndex(creature.species);
  return creature.name !== '' && creature.name !== species?.id && creature.name !== species?.name;
}

/**
 * The line under the list for a selected batch: the box its tiles span, and `Enter` to open it
 * (`19 jobs over (59,51)–(63,53), z27. [Enter] list them.`).
 */
export function batchDetail(ctx: PanelContext, panel: JobsPanel, row: JobRow): string {
  const at = row.jobs.flatMap((j) => {
    const tile = panel.tileOf(ctx, j);
    return tile === null ? [] : [tileXyz(ctx, tile)];
  });
  if (at.length === 0) return ctx.strings.get('ui.jobs.batch_count', { n: row.jobs.length });
  const lo = (k: 'x' | 'y' | 'z'): number => at.reduce((least, p) => Math.min(least, p[k]), Infinity);
  const hi = (k: 'x' | 'y' | 'z'): number => at.reduce((most, p) => Math.max(most, p[k]), -Infinity);
  const z = lo('z') === hi('z') ? `z${lo('z')}` : `z${hi('z')}–${lo('z')}`;
  const box = lo('x') === hi('x') && lo('y') === hi('y') ? `(${lo('x')},${lo('y')})` : `(${lo('x')},${lo('y')})–(${hi('x')},${hi('y')})`;
  return ctx.strings.get('ui.jobs.batch_detail', { n: row.jobs.length, box, z });
}

/** Who holds the job, why it is blocked, or how long it has been open when that is more than a day ("open 41 days", "open 2 years"). */
function whoText(ctx: PanelContext, row: JobRow, placed: Placed | undefined): string {
  const j = row.jobs[0] as JobLike;
  if (j.workerId !== 0) return ctx.readers.entities.get(j.workerId, C.Creature)?.name ?? '';
  if (placed?.trouble.inTurn === true) return ctx.strings.get('ui.jobs.reason.in_turn');
  if (placed?.out !== undefined) return ctx.strings.get(`ui.jobs.summary.no_free_${placed.out}`);
  if (placed?.block) return placed.block.short;
  if (j.state === 'open') {
    const since = Math.min(...row.jobs.map((job) => job.createdTick));
    const age = ctx.readers.calendar.tick - since;
    if (age > TICKS_PER_DAY) {
      const days = Math.floor(age / TICKS_PER_DAY);
      // A count of three digits does not fit the column: it is told in years.
      if (days >= 100) {
        const years = Math.round(days / DAYS_PER_YEAR);
        return ctx.strings.get(`ui.jobs.open_years.${years === 1 ? 'one' : 'many'}`, { n: years });
      }
      return ctx.strings.get(`ui.jobs.open_days.${days === 1 ? 'one' : 'many'}`, { n: days });
    }
  }
  return '—';
}

/**
 * `11` § Player-facing behavior: the summary names the stuck jobs by reason and counts those set aside
 * ("Stuck: 4 no path, 2 missing items · 31 set aside"); "Nothing is stuck" when all that is blocked is
 * set aside, and '' with neither. Last, the goods no dwarf can walk to, for which no job is made (13, `beyondReachCount`).
 */
export function stuckSummary(ctx: Pick<PanelContext, 'strings'>, stuck: readonly { readonly blockedReason: string | null }[], aside: number, beyond = 0): string {
  const s = ctx.strings;
  if (stuck.length === 0 && aside === 0) return beyond === 0 ? '' : s.get('ui.jobs.beyond_only', { n: beyond });
  const counts = new Map<string, number>();
  for (const j of stuck) counts.set(j.blockedReason ?? '', (counts.get(j.blockedReason ?? '') ?? 0) + 1);
  const parts = Array.from(counts).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([reason, n]) =>
    `${n} ${s.has(`ui.jobs.summary.${reason}`) ? s.get(`ui.jobs.summary.${reason}`) : s.get('ui.jobs.summary.other')}`);
  const text = parts.length === 0 ? s.get('ui.jobs.nothing_stuck') : s.get('ui.jobs.blocked_by', { parts: parts.join(', ') });
  const line = aside === 0 ? text : s.get('ui.jobs.aside_count', { text, n: aside });
  return beyond === 0 ? line : s.get('ui.jobs.beyond_count', { text: line, n: beyond });
}

/** What the hall's dwarves are doing, in the order the line names them. */
const DWARF_STATES = ['work', 'duty', 'retreat', 'flee', 'idle', 'need', 'patient'] as const;

/** "Dwarves: 19 at work, 9 on duty, 8 idle, 23 resting": what the hall is doing; '' with no dwarf. */
export function dwarvesLine(ctx: PanelContext): string {
  if (!ctx.readers.has('10')) return '';
  const reader = ctx.readers.of<DwarvesReader>('10');
  const counts = new Map<string, number>();
  for (const id of dwarvesOf(ctx)) {
    const behavior = reader.behavior(id);
    const known = (DWARF_STATES as readonly string[]).includes(behavior) && behavior !== 'idle';
    // Idle as the Units panel counts it; a talk, a wake or a feast is rest.
    const state = known ? behavior : isIdle(ctx, id) ? 'idle' : 'need';
    counts.set(state, (counts.get(state) ?? 0) + 1);
  }
  const parts = DWARF_STATES.flatMap((state) => (counts.has(state) ? [ctx.strings.get(`ui.jobs.dwarves.${state}`, { n: counts.get(state) ?? 0 })] : []));
  return parts.length === 0 ? '' : ctx.strings.get('ui.jobs.dwarves', { parts: parts.join(', ') });
}

/** Who or what waits for a stuck job, when its row does not say: a patient by name, the building on a tree's site. */
function waitsForIt(ctx: PanelContext, j: JobLike): string {
  const site = siteOf(ctx, j);
  const b = buildings(ctx);
  const who = j.producer === 'health' && j.target.kind === 'entity' ? creatureTargetName(ctx, j.target.ref) ?? ''
    : site !== 0 && b !== null ? buildingName(ctx, site) : '';
  return who === '' ? '' : ctx.strings.get('ui.jobs.waits_for_it', { who });
}

/** The line under the list for the row of the jobs set aside: how many of each kind, the most first. */
function asideDetail(ctx: PanelContext, row: JobRow): string {
  const reader = ctx.readers.of<JobsReader>('11');
  const kinds = new Map<string, number>();
  for (const j of row.jobs) {
    const name = jobTypeName(ctx, reader.typeOf(j.id) ?? '').toLowerCase();
    kinds.set(name, (kinds.get(name) ?? 0) + 1);
  }
  const parts = Array.from(kinds).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([name, n]) => ctx.strings.get('ui.jobs.batch', { name, n })).join(', ');
  return ctx.strings.get(row.jobs.length === 1 ? 'ui.jobs.aside_detail.one' : 'ui.jobs.aside_detail.many', { n: row.jobs.length, parts });
}

/** How many "Orders waiting" rows show at once. */
const WAITING_ROWS = 3;
/** The Jobs table's priority and job columns, each with its blank; the reason column takes the rest. */
const PRI_COLS = 4;
const JOB_COLS = 16;

/** A cell's text: whole when it fits `room`, else its shorter form when that fits, else the text (cut by the table as a name). */
function fitCell(text: string, shorter: string, room: number): string {
  if (Array.from(text).length <= room) return text;
  return Array.from(shorter).length <= room ? shorter : text;
}

/** Orders with no job and why, with a way to open Orders on one (the "Orders waiting" section). */
export interface WaitingOrders {
  /** What waits for the player (24 § Announcements and the log): the standing alerts of now, and the way to one's place. */
  readonly wants?: { readonly list: readonly LogLine[]; readonly go: (line: LogLine) => void };
  list(): readonly { readonly index: number; readonly text: string; readonly key?: string }[];
  open(index: number): void;
}

export function drawJobsPanel(s: Surface, rect: Rect, panel: JobsPanel, ctx: PanelContext, orders?: WaitingOrders): void {
  const t = s.theme;
  const strings = ctx.strings;
  if (!ctx.readers.has('11')) return;
  const reader = ctx.readers.of<JobsReader>('11');
  const c = reader.counts();
  const width = rect.cols - 2;
  // The counts and the blocked summary wrap: a large fortress's do not fit one row.
  const counts = wrapText(strings.get('ui.jobs.counts', { open: c.open, claimed: c.claimed, blocked: c.blocked }), width, 2);
  counts.forEach((line, k) => label(s, rect.col + 1, rect.row + k, line, { fg: t.value, width }));
  // The job list is read once for a world's stamp: every read copies the whole board.
  const { jobs, rows, placed, doing, tools, out } = panel.view(ctx);
  // What the hall is doing: its dwarves by what they are at.
  const doingLines = doing === '' ? [] : wrapText(doing, width, 3);
  doingLines.forEach((line, k) => label(s, rect.col + 1, rect.row + counts.length + k, line, { width }));
  const room = roomWaitText(ctx.readers, strings, 'ui.jobs.room_wait', 'ui.jobs.room_wait_bins');
  const roomLines = room === '' ? [] : wrapText(room, width, 5);
  roomLines.forEach((line, k) => label(s, rect.col + 1, rect.row + counts.length + doingLines.length + k, line, { fg: t.alert, width }));
  const filterRow = rect.row + counts.length + doingLines.length + roomLines.length;
  drawPanelFilter(s, rect.col + 1, filterRow, width, panel.filter, ctx);
  const labors = ctx.registry.table<{ id: string; name: string }>('labors');
  const labor = panel.labor === '' ? strings.get('ui.jobs.filter.all') : labors.byId(panel.labor)?.name ?? panel.labor;
  const cycle = (row: number, text: string, run: () => void): void => {
    label(s, rect.col + 1, row, text, { width });
    s.hit({ col: rect.col + 1, row, cols: width, rows: 1 }, run);
  };
  cycle(filterRow + 1, strings.get('ui.jobs.filter.labor', { key: acceleratorLabel('l', ctx.shiftLetters), labor }), () => panel.cycleLabor(ctx));
  cycle(filterRow + 2, strings.get('ui.jobs.filter.state', { key: acceleratorLabel('s', ctx.shiftLetters), state: strings.get(`ui.jobs.filter.${panel.state}`) }), () => panel.cycleState());
  const troubles = Array.from(placed.values());
  const stuck = troubles.filter((p) => p.trouble.part === 'stuck').map((p) => (p.out === undefined ? p.job : { blockedReason: `no_free_${p.out}` }));
  const summary = stuckSummary(ctx, stuck, troubles.filter((p) => p.trouble.part === 'aside').length,
    ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').beyondReachCount() : 0);
  const summaryLines = summary === '' ? [] : wrapText(summary, width, 3);
  const lost = ctx.readers.has('13') && ctx.readers.of<ItemsReader>('13').beyondReachCount() > 0;
  if (lost) s.hit({ col: rect.col + 1, row: filterRow + 3, cols: width, rows: summaryLines.length }, () => panel.goBeyond(ctx));
  summaryLines.forEach((line, k) => label(s, rect.col + 1, filterRow + 3 + k, line, { fg: stuck.length > 0 ? t.alert : t.dim, width }));
  let wantRow = filterRow + 3 + summaryLines.length;
  // The picks are all with soldiers: nobody digs until the player does something.
  for (const o of out) {
    const lines = wrapText(`${o.text} ${elsewhere(strings.get(`ui.jobs.tool_out.todo.${o.tool}`), OWN_LETTERS)}`, width, 5);
    lines.forEach((line, k) => label(s, rect.col + 1, wantRow + k, line, { fg: t.alert, width }));
    wantRow += lines.length;
  }
  // Who has the picks while the digs wait: a click opens the labor manager, where mining is put first.
  for (const text of tools) {
    const lines = wrapText(text, width, 7);
    lines.forEach((line, k) => label(s, rect.col + 1, wantRow + k, line, { fg: t.alert, width }));
    const manager = ctx.laborManager;
    if (manager !== undefined) s.hit({ col: rect.col + 1, row: wantRow, cols: width, rows: lines.length }, () => manager({}));
    wantRow += lines.length;
  }
  // What waits for the player: the alerts that stay true, in the one place that does not scroll away.
  const wants = orders?.wants?.list ?? [];
  if (wants.length > 0) {
    separator(s, rect.col + 1, wantRow, width, strings.get('ui.jobs.wants', { n: wants.length }));
    wantRow += 1;
    for (const want of wants.slice(0, wants.length > WANTS_SHOWN ? WANTS_SHOWN - 1 : WANTS_SHOWN)) {
      const lines = wrapHang(elsewhere(want.text, OWN_LETTERS), width, 2);
      lines.forEach((line, k) => label(s, rect.col + 1, wantRow + k, line, { fg: t.alert, width }));
      if (want.focus !== undefined) s.hit({ col: rect.col + 1, row: wantRow, cols: width, rows: lines.length }, () => orders?.wants?.go(want));
      wantRow += lines.length;
    }
    if (wants.length > WANTS_SHOWN) label(s, rect.col + 1, wantRow++, strings.get('ui.jobs.wants_more', { n: wants.length - WANTS_SHOWN + 1 }), { fg: t.dim, width });
    separator(s, rect.col + 1, wantRow, width, strings.get('ui.jobs.list'));
    wantRow += 1;
  }
  const top = wantRow - rect.row;
  const changed = labors.ids().filter(id => reader.laborPriority(id) !== PRIORITY_DEFAULT)
    .map(id => `${labors.byId(id)?.name ?? id} ${reader.laborPriority(id)}`);
  const priorities = wrapText(changed.length ? changed.join(' \u00b7 ') : elsewhere(strings.get('ui.jobs.priorities_default', { priority: PRIORITY_DEFAULT }), OWN_LETTERS), width, rect.rows);
  const chosenRow = rows[panel.list.selected];
  const chosen = chosenRow?.fold === true ? undefined : chosenRow?.jobs[0];
  const how = chosen === undefined ? undefined : placed.get(chosen.id);
  const waits = how?.trouble.part === 'stuck' ? waitsForIt(ctx, how.job) : '';
  const blockText = how?.trouble.inTurn === true ? strings.get('ui.jobs.reason_long.in_turn') : waits === '' ? how?.block?.long ?? '' : `${waits} ${capitalize(how?.block?.long ?? '')}`;
  // A job open more than a day: why nobody has taken it.
  const waitText = chosen === undefined ? '' : panel.waitLine(ctx, chosen);
  const reason = blockText !== '' ? blockText : waitText;
  const batch = chosenRow !== undefined && chosenRow.jobs.length > 1;
  const detailText = chosenRow?.fold === true ? panel.asideListed ? strings.get('ui.jobs.aside_open') : asideDetail(ctx, chosenRow) : batch ? `${batchDetail(ctx, panel, chosenRow)} ${reason}`.trim() : reason;
  const waiting = panel.waitingOf(orders);
  // Three orders show at a time, each wrapped under itself ("×1 Brew drink · waiting for" / "plant (0)").
  const list = panel.waitingList;
  if (waiting.length === 0) panel.focusWaiting = false;
  clampList(list, waiting.length, WAITING_ROWS);
  const waitingShown = waiting.slice(list.scroll, list.scroll + WAITING_ROWS).map((o) => ({ ...o, lines: wrapHang(keepCounts(elsewhere(o.text, OWN_LETTERS)), width, 2) }));
  const waitingRows = waiting.length === 0 ? 0 : waitingShown.reduce((n, o) => n + o.lines.length, 0) + 1;
  // The reason wraps over as many rows as it needs, the list giving them up down to its header and one row.
  const kept = panel.keptLine(ctx, chosen);
  const detail = detailText === '' && kept === '' ? [] : wrapText(elsewhere(detailText, OWN_LETTERS), width, Math.max(2, rect.rows - top - 5 - priorities.length - waitingRows - 2));
  if (kept !== '') detail.push(kept);
  const detailColor = waitText !== '' || (chosenRow !== undefined && chosenRow.part !== 'stuck') ? t.value : t.alert;
  const height = Math.max(2, rect.rows - top - 5 - priorities.length - detail.length - waitingRows);
  // The columns keep their widths and cut names only: a job too long for its column is named by its
  // kind ("Haul to depot"), a reason too long by its first word ("waiting"), the whole in the cell's
  // tooltip and, for the selected job, on the line under the list.
  const scrolls = rows.length > height - 1;
  const jobRoom = JOB_COLS - 1;
  const whoRoom = width - PRI_COLS - JOB_COLS - (scrolls ? 1 : 0);
  const cells = rows.map((r) => {
    if (r.fold) {
      const job = strings.get('ui.jobs.aside', { n: r.jobs.length });
      const who = strings.get('ui.jobs.reason.unreachable');
      return { job, who, shownJob: job, shownWho: who };
    }
    const j = r.jobs[0] as JobLike;
    const job = r.jobs.length > 1 ? batchText(ctx, panel, r) : jobText(ctx, panel, j);
    const how = placed.get(j.id);
    const who = whoText(ctx, r, how);
    const needs = how?.block?.needs;
    const kind = jobShortName(ctx, j);
    const shownJob = r.jobs.length > 1 ? batchCell(ctx, job, kind, r.jobs.length, jobRoom) : fitCell(job, kind, jobRoom);
    return { job, who, shownJob, shownWho: needs !== undefined && Array.from(who).length > whoRoom && Array.from(needs).length <= whoRoom ? needs : fitCell(who, who.split(/[:,]/)[0] ?? who, whoRoom) };
  });
  table(
    s,
    { col: rect.col + 1, row: rect.row + top, cols: width, rows: height },
    [
      { title: strings.get('ui.jobs.pri'), width: PRI_COLS },
      { title: strings.get('ui.jobs.job'), width: JOB_COLS },
      { title: strings.get('ui.jobs.who'), width: width - PRI_COLS - JOB_COLS },
    ],
    rows.map((r, k) => [r.fold ? ` ${panel.asideListed ? '▾' : '▸'}` : ` ${(r.jobs[0] as JobLike).priority}`, cells[k]?.shownJob ?? '', cells[k]?.shownWho ?? '']),
    panel.list,
    (index) => {
      panel.list.selected = index;
    },
    undefined,
    // What is stuck stands out, as the orders waiting do; what is set aside stands back.
    (index) => (rows[index]?.part === 'stuck' ? t.alert : rows[index]?.part === 'aside' ? t.dim : undefined),
  );
  if (jobs.length === 0) wrapLabel(s, rect.col + 1, rect.row + top + 1, panel.allJobs(ctx).length > 0 ? strings.get('ui.jobs.no_match') : elsewhere(strings.get('ui.jobs.empty'), OWN_LETTERS), { fg: t.dim, width: rect.cols - 2, maxRows: Math.max(1, height - 1) });
  // Graphics mode: each job's labor (or its kind) as a picture in the blank cell before its priority.
  listIcons(s, rect.col + 1, rect.row + top + 1, height - 1, panel.list.scroll, rows.length, (index) => {
    const job = rows[index]?.fold === true ? undefined : rows[index]?.jobs[0];
    return job === undefined ? null : jobIcon(ctx, reader.typeOf(job.id));
  });
  for (let r = 0; r < height - 1; r += 1) {
    const index = panel.list.scroll + r;
    const job = rows[index]?.jobs[0];
    const cell = cells[index];
    if (!job || cell === undefined) break;
    const at = rect.row + top + 1 + r;
    if (cell.shownJob !== cell.job) s.tooltip({ col: rect.col + 1 + PRI_COLS, row: at, cols: JOB_COLS, rows: 1 }, cell.job);
    if (cell.shownWho !== cell.who) s.tooltip({ col: rect.col + 1 + PRI_COLS + JOB_COLS, row: at, cols: whoRoom, rows: 1 }, cell.who);
    s.hit({ col: rect.col + 1 + PRI_COLS, row: at, cols: JOB_COLS, rows: 1 }, () => {
      panel.list.selected = index;
      if (panel.toggleAside(ctx)) return;
      const tile = panel.tileOf(ctx, job);
      if (tile !== null) ctx.focusOn(tile);
    });
  }
  let row = rect.row + top + height;
  for (const line of detail) {
    if (kept !== '' && line === detail[detail.length - 1]) captionButtons(s, rect.col + 1, row, line, [ownKeyRun(ctx, 'w')], { width: rect.cols - 2 });
    else label(s, rect.col + 1, row, line, { fg: detailColor, width: rect.cols - 2, keys: false, caps: true });
    row += 1;
  }
  if (waiting.length > 0 && orders !== undefined) {
    separator(s, rect.col + 1, row, rect.cols - 2, strings.get('ui.jobs.orders_waiting', { n: waiting.length }));
    row += 1;
    // Three orders show at a time; the cursor (Tab, then up and down) scrolls the rest into view.
    waitingShown.forEach((o, k) => {
      const cells = { col: rect.col + 1, row, cols: rect.cols - 2, rows: o.lines.length };
      o.lines.forEach((line, n) => label(s, cells.col, row + n, line, { fg: t.alert, width: cells.cols, keys: false }));
      if (panel.focusWaiting && list.scroll + k === list.selected) {
        s.invert(cells);
        s.text(rect.col, row, '►', t.value);
      }
      s.hit(cells, () => { list.selected = list.scroll + k; orders.open(o.index); });
      row += o.lines.length;
    });
  }
  separator(s, rect.col + 1, row, rect.cols - 2);
  // Every action row is clickable (`panels.md`): each piece does what its key does, or nothing with no job selected.
  const picked = panel.selected(ctx) !== undefined;
  if (chosenRow?.fold === true) captionButtons(s, rect.col + 1, row + 1, strings.get('ui.jobs.actions_aside'), [ownKeyRun(ctx, 'Enter')], { width: rect.cols - 2 });
  else captionButtons(s, rect.col + 1, row + 1, strings.get('ui.jobs.actions1'), [picked ? ownKeyRun(ctx, 'Enter') : null, picked ? ownKeyRun(ctx, 'x') : null], { width: rect.cols - 2 });
  captionButtons(s, rect.col + 1, row + 2, strings.get('ui.jobs.actions_priority'), [picked ? ownKeyRun(ctx, 'p') : null, picked ? ownKeyRun(ctx, 'p', true) : null], { width: rect.cols - 2 });
  captionButtons(s, rect.col + 1, row + 3, strings.get('ui.jobs.actions2'), [() => ctx.openPanel('orders')], { width: rect.cols - 2 });
  row += 4;
  separator(s, rect.col + 1, row, rect.cols - 2, strings.get('ui.jobs.labor_priorities'));
  row += 1;
  // The line's `[l]` names the way to the labor manager: a click opens it.
  const manager = ctx.laborManager === undefined ? null : () => ctx.laborManager?.({});
  for (const line of priorities) {
    if (row >= rect.row + rect.rows) break;
    captionButtons(s, rect.col + 1, row, line, keyCells(s, line, { width: rect.cols - 2 }).map(() => manager), { width: rect.cols - 2 });
    row += 1;
  }
}

/** The jobs whose kind has a picture of its own when no one labor does them (`icon:job/<type>`). */
const JOB_ICONS: ReadonlySet<string> = new Set(['build', 'craft', 'deconstruct', 'inspired_work']);

/**
 * A job's picture in graphics mode (24 § Graphical interface › Graphical layouts): its labor's
 * `icon:labor/<labor>`, else its kind's `icon:job/<type>` where one is drawn, else none.
 */
export function jobIcon(ctx: Pick<PanelContext, 'registry'>, typeId: string | null): string | null {
  if (typeId === null) return null;
  const type = ctx.registry.table<{ id: string; labor?: string }>('jobTypes').byId(typeId);
  if (type?.labor !== undefined && ctx.registry.table('labors').has(type.labor)) return `icon:labor/${type.labor}`;
  return JOB_ICONS.has(typeId) ? `icon:job/${typeId}` : null;
}
