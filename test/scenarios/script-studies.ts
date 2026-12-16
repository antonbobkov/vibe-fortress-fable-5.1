import { reject, type Command, type CommandResult } from '@core/commands';
import { C } from '@core/components';
import type { DwarvesReader } from '@systems/dwarves';
import type { JobsReader } from '@systems/jobs';
import type { StudyRow, WorkshopsReader } from '@systems/workshops';
import type { TestWorld } from './test-world';

/**
 * T-1227: the player of a long script in a fortress that studies (`12` § Studies). The script asks
 * for workshops and recipes as it always has; when the fortress has not worked one out, `command`
 * hands the command here and the player orders its study in its place, as a player who finds a
 * workshop greyed in the Build menu or a recipe locked in a workshop's list would:
 *
 * - a workshop not known: its study (and the study it waits on, `after`) is ordered, and the
 *   placement is refused; the script places it again at its next look, as it does a placement
 *   whose site was taken;
 * - a recipe not known: its study is ordered, the order is refused, and the player gives the same
 *   order again once the study is done (the script would not ask twice), at a built workshop of
 *   its kind if the script has moved the one it named meanwhile, in the place it was asked for:
 *   behind the orders the workshop held then, ahead of those given since.
 *
 * A study is ordered at a built workshop of its kind (its magma variant too), first in that
 * workshop's list, so that its trials run next; with none built, as a global order, which the
 * first such workshop takes. A fortress that knows everything is never touched.
 *
 * T-1229: and the player keeps its studies going (`keepStudies`), as one who looks at the Orders
 * panel would: a global study order, which a workshop reaches only after its own orders, is moved
 * to the head of a built workshop of its kind, and a workshop's study order that the script's own
 * orders have been put ahead of goes back before them; a study whose order went with its workshop
 * (the script moves workshops) while an order waits on it is ordered again; and a study whose labor
 * no adult has (the script keeps its specialists to their labors) has it given to the adult best
 * at its craft.
 */

/** The orders given again when their recipe's study is done, per world. */
const waiting = new WeakMap<TestWorld, Command[]>();

/**
 * T-1229: the orders a waiting order's workshop held when it was asked for, by `orderKey`: given
 * again, it takes its place behind those and ahead of every order given since, as it would have
 * stood had it been taken when asked (the script lists its squad's kit before its iron goods).
 */
const olderThan = new WeakMap<Command, ReadonlySet<string>>();

function orderKey(o: { recipe: number; mode: string; materialFilter?: number | string | null }): string {
  return `${o.recipe}:${o.mode}:${String(o.materialFilter ?? null)}`;
}

/** Gives a waiting order again at `at`, in its place (`olderThan`). */
function giveInPlace(w: TestWorld, apply: (cmd: Command) => CommandResult, cmd: Command, at: number): void {
  const result = apply(at === Number(cmd['workshopId'] ?? 0) ? cmd : { ...cmd, workshopId: at });
  const older = olderThan.get(cmd);
  if (!result.ok || at === 0 || older === undefined) return;
  const orders = w.readers.of<WorkshopsReader>('12').ordersOf(at);
  const last = orders.length - 1;
  let place = 0;
  for (let i = 0; i < last; i += 1) if (older.has(orderKey(orders[i]!))) place = i + 1;
  if (place < last) apply({ type: 'ReorderWorkOrder', workshopId: at, from: last, to: place });
}

/** The refusals `studyInstead` returned: a script that throws on a refused order lets these pass. */
const refusals = new WeakSet<CommandResult>();

/** The command was refused because its study is ordered in its place: the script goes on. */
export function waitsOnStudy(result: CommandResult): boolean {
  return refusals.has(result);
}

/** The script gives an order itself that waits to be given again: it is no longer waiting. */
export function forgetWaiting(w: TestWorld, cmd: Command): void {
  const list = waiting.get(w);
  if (list === undefined || cmd.type !== 'AddWorkOrder') return;
  const key = JSON.stringify(cmd);
  waiting.set(w, list.filter((c) => JSON.stringify(c) !== key));
}

/** Per world: when each study was ordered, done or brought, for the measurements (tick). */
export interface StudyLog {
  readonly ordered: Map<string, number>;
  /** Refused commands by what they asked for (a workshop type or a recipe id). */
  readonly asked: Map<string, number>;
}
const logs = new WeakMap<TestWorld, StudyLog>();

export function studyLog(w: TestWorld): StudyLog {
  let log = logs.get(w);
  if (log === undefined) {
    log = { ordered: new Map(), asked: new Map() };
    logs.set(w, log);
  }
  return log;
}

function studyRows(w: TestWorld): StudyRow[] {
  const table = w.game.registry.table<StudyRow>('studies');
  return table.ids().map((id) => table.byId(id) as StudyRow);
}

/** The study that opens a workshop type (its magma variant goes by its base), or a recipe. */
function studyOf(w: TestWorld, what: { workshop?: string; recipe?: string }): StudyRow | undefined {
  if (what.workshop !== undefined) {
    const base = w.game.registry.table<{ id: string; magmaVariantOf?: string }>('buildings').byId(what.workshop)?.magmaVariantOf ?? what.workshop;
    return studyRows(w).find((row) => row.workshop === base);
  }
  return studyRows(w).find((row) => row.recipes?.includes(what.recipe as string) === true);
}

/** A built workshop of the study's kind (its magma variant too), the first in entity order, or 0. */
function host(w: TestWorld, at: string): number {
  const entities = w.game.world.entities;
  const buildings = w.game.registry.table<{ id: string; magmaVariantOf?: string }>('buildings');
  for (const id of entities.with(C.Workshop)) {
    const b = entities.get(id, C.Building);
    if (b === undefined || b.state !== 'built') continue;
    const type = buildings.byIndex(b.type)?.id;
    if (type === at || (type !== undefined && buildings.byId(type)?.magmaVariantOf === at)) return id;
  }
  return 0;
}

/** Orders the study (its `after` first), unless it is done or ordered already. */
function orderStudy(w: TestWorld, row: StudyRow, priority: number): void {
  const reader = w.readers.of<WorkshopsReader>('12');
  const view = reader.study(row.id);
  if (view === undefined || view.done || view.orderedAt !== null) return;
  if (row.after !== undefined && reader.study(row.after)?.done !== true) {
    const after = w.game.registry.table<StudyRow>('studies').byId(row.after) as StudyRow;
    orderStudy(w, after, priority);
    return;
  }
  const at = host(w, row.at);
  const result = w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: at, order: { studyId: row.id, priority } });
  if (!result.ok) return;
  studyLog(w).ordered.set(row.id, w.tick);
  if (at === 0) return;
  const last = reader.ordersOf(at).length - 1;
  if (last > 0) w.game.world.applyCommand({ type: 'ReorderWorkOrder', workshopId: at, from: last, to: 0 });
}

function priorityOf(cmd: Command): number {
  const order = cmd['order'] as Record<string, unknown> | undefined;
  const p = order?.['priority'] ?? cmd['priority'];
  return typeof p === 'number' && Number.isInteger(p) ? p : 5;
}

/**
 * Gives again the orders whose study is done. `apply` is `command`'s own application, so the order
 * is counted as the script's.
 */
export function giveWaitingOrders(w: TestWorld, apply: (cmd: Command) => CommandResult): void {
  const list = waiting.get(w);
  if (list === undefined || list.length === 0) return;
  const reader = w.readers.of<WorkshopsReader>('12');
  const still: Command[] = [];
  const now: Command[] = [];
  for (const cmd of list) {
    const recipe = String((cmd['order'] as Record<string, unknown>)['recipeId'] ?? (cmd['order'] as Record<string, unknown>)['recipe']);
    (reader.knowsRecipe(recipe) ? now : still).push(cmd);
  }
  waiting.set(w, still);
  // T-1229: an order for a workshop the script has since moved (taken down, and its new one placed)
  // goes to a built workshop of the recipe's kind, as a player would give it there; none built, it waits.
  const entities = w.game.world.entities;
  for (const cmd of now) {
    const at = Number(cmd['workshopId'] ?? 0);
    if (at === 0 || (entities.alive(at) && entities.get(at, C.Workshop) !== undefined)) {
      giveInPlace(w, apply, cmd, at);
      continue;
    }
    const order = cmd['order'] as Record<string, unknown>;
    const kind = reader.recipe(String(order['recipeId'] ?? order['recipe']))?.workshop;
    const there = kind === undefined ? 0 : host(w, kind);
    if (there === 0) still.push(cmd);
    else giveInPlace(w, apply, cmd, there);
  }
}

/**
 * The player's answer to a command the fortress cannot carry out until it has worked something out:
 * the study is ordered and the command refused (`precondition_failed`, as 12 and 14 refuse it), or
 * null for a command that is not of that kind, which `command` applies as ever.
 */
export function studyInstead(w: TestWorld, cmd: Command): CommandResult | null {
  // A stub world (a unit test's fake TestWorld) has no scheduler: it knows everything.
  const scheduler = w.game?.world?.scheduler as { byId?: (id: string) => unknown } | undefined;
  if (scheduler?.byId?.('12') === undefined) return null;
  const reader = w.readers.of<WorkshopsReader>('12');
  if (!reader.studying()) return null;
  let row: StudyRow | undefined;
  let asked = '';
  if (cmd.type === 'PlaceBuilding') {
    const type = String(cmd['buildingType']);
    if (reader.knowsWorkshop(type)) return null;
    row = studyOf(w, { workshop: type });
    asked = type;
  } else if (cmd.type === 'AddWorkOrder') {
    const order = cmd['order'] as Record<string, unknown> | undefined;
    const ref = order?.['recipeId'] ?? order?.['recipe'];
    if (order === undefined || order['studyId'] !== undefined || ref === undefined) return null;
    const recipe = reader.recipe(ref as string | number);
    if (recipe === undefined || reader.knowsRecipe(recipe.id)) return null;
    row = studyOf(w, { recipe: recipe.id });
    asked = recipe.id;
    const list = waiting.get(w) ?? [];
    if (!list.some((c) => JSON.stringify(c) === JSON.stringify(cmd))) {
      list.push(cmd);
      const at = Number(cmd['workshopId'] ?? 0);
      if (at !== 0) olderThan.set(cmd, new Set(reader.ordersOf(at).map(orderKey)));
    }
    waiting.set(w, list);
  } else return null;
  if (row === undefined) return null;
  const log = studyLog(w);
  log.asked.set(asked, (log.asked.get(asked) ?? 0) + 1);
  orderStudy(w, row, priorityOf(cmd));
  const refused = reject('precondition_failed');
  refusals.add(refused);
  return refused;
}

/** The tick of each world's last `keepStudies` look. */
const keptAt = new WeakMap<TestWorld, number>();
/** `keepStudies` looks at most once in this many ticks. */
const KEEP_STUDIES_TICKS = 100;

/**
 * T-1229: the player keeps its ordered studies going (see the file's comment). `apply` is
 * `command`'s own application, so the commands are counted as the script's.
 */
export function keepStudies(w: TestWorld, apply: (cmd: Command) => CommandResult): void {
  const scheduler = w.game?.world?.scheduler as { byId?: (id: string) => unknown } | undefined;
  if (scheduler?.byId?.('12') === undefined) return;
  const reader = w.readers.of<WorkshopsReader>('12');
  if (!reader.studying()) return;
  const last = keptAt.get(w);
  if (last !== undefined && w.tick - last < KEEP_STUDIES_TICKS) return;
  keptAt.set(w, w.tick);
  const registry = w.game.registry;
  const table = registry.table<StudyRow>('studies');
  const skills = registry.table<{ id: string; labor: string }>('skills');
  const entities = w.game.world.entities;
  const jobs = w.readers.of<JobsReader>('11');
  const adults = w.readers.of<DwarvesReader>('10').adults().filter((id) => entities.get(id, C.Creature)?.faction === 'fortress').sort((a, b) => a - b);
  // A study an order waits on, whose order went with its workshop: ordered again.
  for (const cmd of waiting.get(w) ?? []) {
    const order = cmd['order'] as Record<string, unknown>;
    const recipe = reader.recipe(String(order['recipeId'] ?? order['recipe']));
    const row = recipe === undefined ? undefined : studyOf(w, { recipe: recipe.id });
    if (row !== undefined) orderStudy(w, row, priorityOf(cmd));
  }
  for (const row of studyRows(w)) {
    const view = reader.study(row.id);
    if (view === undefined || view.done || view.orderedAt === null) continue;
    // A global order: to the head of a built workshop of its kind.
    const at = view.orderedAt === 0 ? host(w, row.at) : 0;
    if (at !== 0) {
      const globals = reader.globalOrders();
      const index = globals.findIndex((o) => o.recipe === -table.index(row.id));
      const priority = globals[index]?.priority ?? 5;
      if (index >= 0 && apply({ type: 'RemoveWorkOrder', workshopId: 0, index }).ok &&
        apply({ type: 'AddWorkOrder', workshopId: at, order: { studyId: row.id, priority } }).ok) {
        const lastIndex = reader.ordersOf(at).length - 1;
        if (lastIndex > 0) apply({ type: 'ReorderWorkOrder', workshopId: at, from: lastIndex, to: 0 });
      }
    } else if (view.orderedAt !== 0) {
      // A workshop's study order with an order of the script's ahead of it: back before those.
      const orders = reader.ordersOf(view.orderedAt);
      const index = orders.findIndex((o) => o.recipe === -table.index(row.id));
      const first = orders.findIndex((o) => o.recipe >= 0);
      if (first >= 0 && index > first) apply({ type: 'ReorderWorkOrder', workshopId: view.orderedAt, from: index, to: first });
    }
    // Its labor, to the adult best at its craft when no adult has it.
    const labor = skills.byId(row.skill[0] as string)?.labor;
    if (labor === undefined || adults.length === 0 || adults.some((id) => jobs.laborEnabled(id, labor))) continue;
    const level = (id: number): number => Math.max(...row.skill.map((k) => entities.get(id, C.Skills)?.level[skills.index(k)] ?? 0));
    const best = adults.reduce((a, b) => (level(b) > level(a) ? b : a));
    apply({ type: 'SetLabor', dwarfId: best, labor, on: true });
  }
}
