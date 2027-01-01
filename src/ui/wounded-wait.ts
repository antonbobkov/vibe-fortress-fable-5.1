/**
 * 17 § Player-facing behavior, the wounded who wait (T-1629): once a day, who has waited half a day for a treatment
 * nobody gives, and why, in one line, only where the player can do something about it and has not done it yet.
 *
 * It never says what another alert says: a dressing that is wanting is `NoDressing`'s and the hospital's own line, and a
 * patient for whom `NoMedic` was raised within the day is left to it. A diagnosis heals nothing, so a patient who waits
 * for nothing else raises no alert; one that comes for others names the Chief medic who is on duty.
 *
 * Presentation only: every function reads, none writes.
 */

import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { Designation, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import { othersWell } from './small-lines';
import { DRESSING_TREATMENTS } from '@systems/health/constants';
import type { ItemsReader } from '@systems/items';
import type { Job, JobsReader } from '@systems/jobs';
import type { PlantsReader } from '@systems/plants';
import type { TradeReader } from '@systems/trade';
import type { WorkshopsReader } from '@systems/workshops';
import { jobWait } from './job-wait';
import { capitalize, sourceOf, type MessageEnv } from './messages';
import { TRADE_CIVILIZATIONS } from './panels/civilizations';

/** How long a treatment waits before the alert speaks of it. */
export const WOUNDED_WAIT_TICKS = TICKS_PER_DAY / 2;

/** What a treatment can want, the deadliest first: the item categories that do for it and the item it is named by. */
const SUPPLIES: readonly { readonly id: string; readonly of: readonly string[]; readonly item: string }[] = [
  { id: 'cure', of: ['medical/brightleaf', 'medical/salve'], item: 'brightleaf' },
  { id: 'splint', of: ['medical/splint'], item: 'splint' },
  { id: 'thread', of: ['textile/thread'], item: 'thread' },
  { id: 'bucket', of: ['container/bucket'], item: 'bucket' },
  { id: 'crutch', of: ['tool/crutch'], item: 'crutch' },
];

export interface WoundedWait {
  readonly text: string;
  /** Everyone the line counts, the first who waits longest. */
  readonly ids: readonly EntityId[];
}

/** The supply a blocked treatment waits for that the fortress has none of; null when it has some, or lacks something else. */
function lacking(env: MessageEnv, job: Job): typeof SUPPLIES[number] | null {
  if (!env.readers.has('13')) return null;
  const items = env.readers.of<ItemsReader>('13');
  const none = (s: typeof SUPPLIES[number]): boolean => s.of.every((category) => items.countAvailable({ category }) === 0);
  if (job.blockedReason === 'no_tool') return SUPPLIES.find((s) => s.id === job.tool && none(s)) ?? null;
  if (job.blockedReason !== 'missing_input') return null;
  return SUPPLIES.find((s) => none(s) && job.inputs.some((i) => i.delivered.length + i.reserved.length < i.count && s.of.includes(String((i.filter as { category?: unknown }).category)))) ?? null;
}

/** Whether an order that makes one of these stands at a workshop that works. */
function ordered(env: MessageEnv, of: readonly string[]): boolean {
  if (!env.readers.has('12')) return false;
  const workshops = env.readers.of<WorkshopsReader>('12');
  const items = env.registry.table<{ id: string; category?: string }>('items');
  return workshops.allOrders().some(({ workshopId, order }) => {
    if (order.mode === 'maintain' ? workshops.orderStock(order) >= order.threshold : order.remaining <= 0) return false;
    if (workshopId !== 0 && env.readers.entities.get(workshopId, C.Workshop)?.suspended === true) return false;
    return workshops.recipe(order.recipe)?.outputs.some((o) => of.includes(items.byId(o.item)?.category ?? '')) === true;
  });
}

/** Whether a caravan has been asked to bring the item. */
function requested(readers: ReaderSet, item: string): boolean {
  if (!readers.has('20')) return false;
  const trade = readers.of<TradeReader>('20');
  return TRADE_CIVILIZATIONS.some((civ) => trade.requests(civ).some((r) => r.itemType === item));
}

/** The brightleaf on the map: the ripe shrubs, and whether one of them is marked to be gathered. */
function brightleaf(readers: ReaderSet): { readonly ripe: number; readonly marked: boolean } {
  let ripe = 0;
  let marked = false;
  if (!readers.has('07')) return { ripe, marked };
  const plants = readers.of<PlantsReader>('07');
  const map = readers.map;
  for (let tile = 0, end = map.w * map.h * map.d; tile < end; tile += 1) {
    if (map.kindAt(tile) !== TileKind.Shrub || !plants.shrubReady(tile) || plants.speciesAt(tile) !== 'brightleaf') continue;
    ripe += 1;
    if (map.designationAt(tile) === Designation.Gather) marked = true;
  }
  return { ripe, marked };
}

/** What to do about a supply that is wanting, in words; null once the player has done it. */
function remedy(env: MessageEnv, supply: typeof SUPPLIES[number]): string | null {
  if (ordered(env, supply.of) || requested(env.readers, supply.item)) return null;
  if (supply.id === 'cure') {
    const { ripe, marked } = brightleaf(env.readers);
    return marked ? null : ripe > 0 ? env.strings.get('announce.wounded_wait.gather', { n: ripe }) : env.strings.get('announce.wounded_wait.buy');
  }
  const { where } = sourceOf(env, [supply.item]);
  return where === '' ? env.strings.get('announce.wounded_wait.buy') : env.strings.get('announce.wounded_wait.order', { where });
}

/** What to do for an infection's cure with none in store, as a sentence after the line that says so; '' once the player has done it. */
export function cureTodo(env: MessageEnv): string {
  const supply = SUPPLIES.find((s) => s.id === 'cure');
  const todo = supply === undefined ? null : remedy(env, supply);
  return todo === null ? '' : ` ${capitalize(todo)}.`;
}

/** The line of the wounded who wait for a treatment, or null when none waits for something the player can see to. */
export function woundedWait(env: MessageEnv, tick: number): WoundedWait | null {
  const { readers, strings: s } = env;
  if (!readers.has('10') || !readers.has('11')) return null;
  const jobs = readers.of<JobsReader>('11');
  const combat = readers.has('16') ? readers.of<CombatReader>('16') : null;
  const name = (id: EntityId): string => readers.entities.get(id, C.Creature)?.name ?? '';
  const chief = readers.of<DwarvesReader>('10').holder('chief_medic');
  const medics = jobs.workersWithLabor('medicine').filter((id) => readers.entities.alive(id));
  const down = (id: EntityId): boolean => readers.entities.has(id, C.Patient) || readers.entities.get(id, C.Body)?.conscious === false;
  const onDuty = (id: EntityId): boolean => combat?.onDuty(id) === true;

  const waits = { labor: new Set<EntityId>(), duty: new Set<EntityId>(), diagnosis: new Set<EntityId>(), infected: new Set<EntityId>() };
  let untaken = '';
  const wanting = new Map<string, Set<EntityId>>();
  const soldiers = new Set<EntityId>();
  const since = new Map<EntityId, number>();
  for (const job of jobs.list()) {
    if (job.producer !== 'health' || job.target.kind !== 'entity' || tick - job.createdTick < WOUNDED_WAIT_TICKS) continue;
    const type = jobs.typeOf(job.id) ?? '';
    const patient = job.target.ref;
    if (type === 'bandage_animal' || env.registry.table<{ id: string; labor?: string }>('jobTypes').byIndex(job.type)?.labor !== 'medicine') continue;
    let hers: Set<EntityId> | undefined;
    if (job.state === 'blocked') {
      const supply = DRESSING_TREATMENTS.includes(type) ? null : lacking(env, job);
      if (supply === null) continue;
      hers = wanting.get(supply.id) ?? new Set();
      wanting.set(supply.id, hers);
    } else if (job.state === 'open' && jobs.partyByPatient(patient) === 0) {
      if (type === 'diagnose' && typeof job.data['assignedWorker'] === 'number' && job.data['assignedWorker'] !== 0) {
        const id = job.data['assignedWorker'];
        if (onDuty(id) && !down(id) && readers.entities.has(patient, C.Patient)) waits.diagnosis.add(patient);
        continue;
      }
      const others = medics.filter((id) => id !== patient && !down(id));
      if (others.some((id) => !onDuty(id))) {
        // Somebody well could go, and nobody has: only an infection is worth a line, since it kills while it waits.
        if (type !== 'clean_wound' || readers.entities.get(patient, C.Body)?.parts.some((p) => p.wounds.some((w) => w.infected && w.curedAt === undefined)) !== true) continue;
        const why = jobWait(env, job)?.text ?? '';
        if (why === '') continue;
        if (untaken === '') untaken = why;
        waits.infected.add(patient);
        since.set(patient, Math.min(since.get(patient) ?? tick, job.createdTick));
        continue;
      }
      const told = readers.entities.get(patient, C.Patient)?.noMedicAlerted;
      if (others.length === 0 && told !== undefined && tick - told < TICKS_PER_DAY) continue;
      hers = others.length === 0 ? waits.labor : waits.duty;
      for (const id of others) soldiers.add(id);
    }
    if (hers === undefined) continue;
    hers.add(patient);
    since.set(patient, Math.min(since.get(patient) ?? tick, job.createdTick));
  }

  const parts: string[] = [];
  const counted = new Set<EntityId>();
  /** A sentence about some of them; one that names or counts them itself has a form for one and a form for many. */
  const say = (key: string, ids: ReadonlySet<EntityId>, params: Readonly<Record<string, string | number>> = {}): void => {
    if (ids.size === 0) return;
    const form = s.has(`${key}.one`) ? `${key}.${ids.size === 1 ? 'one' : 'many'}` : key;
    parts.push(s.get(form, { n: ids.size, dwarf: name(Array.from(ids)[0] as EntityId), ...params }));
    for (const id of ids) counted.add(id);
  };
  /** "The Cold Bolts" for one squad, and what frees its medics: no mode does while the alert stands. */
  const duty = (ids: ReadonlySet<EntityId>): { readonly squad: string; readonly free: string } => {
    const names = new Set(Array.from(ids, (id) => combat?.squadOf(id)?.name ?? ''));
    return {
      squad: names.size === 1 ? Array.from(names)[0] as string : s.get('announce.wounded_wait.squads'),
      free: s.get(combat?.alert() === 'calm' ? 'announce.wounded_wait.free_mode' : 'announce.wounded_wait.free_calm'),
    };
  };
  say('announce.wounded_wait.infected', waits.infected, { why: untaken });
  const alone = Array.from(waits.labor).filter((id) => !othersWell(readers, id));
  for (const id of alone) waits.labor.delete(id);
  say('announce.wounded_wait.labor', waits.labor);
  const only = soldiers.size === 1 ? Array.from(soldiers)[0] as EntityId : 0;
  say(only === 0 ? 'announce.wounded_wait.duty' : only === chief ? 'announce.wounded_wait.duty_chief' : 'announce.wounded_wait.duty_one', waits.duty, { medic: name(only), ...duty(soldiers) });
  for (const supply of SUPPLIES) {
    const ids = wanting.get(supply.id);
    const how = ids === undefined ? null : remedy(env, supply);
    if (ids !== undefined && how !== null) say(`announce.wounded_wait.${supply.id}`, ids, { how });
  }
  if (parts.length === 0) return null;
  if (chief !== 0 && !(only === chief && waits.duty.size > 0)) say('announce.wounded_wait.diagnosis', waits.diagnosis, { medic: name(chief), ...duty(new Set([chief])) });

  const ids = Array.from(counted).sort((a, b) => (since.get(a) ?? tick) - (since.get(b) ?? tick) || a - b);
  const first = ids[0] as EntityId;
  // One who only wants for things is named by the sentence itself.
  if (ids.length === 1 && waits.labor.size === 0 && waits.duty.size === 0 && waits.infected.size === 0) return { text: parts.join(' '), ids };
  const who = s.get(ids.length === 1 ? 'announce.wounded_wait.one' : 'announce.wounded_wait.many', { dwarf: name(first), n: ids.length });
  return { text: s.get('announce.wounded_wait', { who, why: parts.join(' ') }), ids };
}

/** What the hall gives up when the Chief medic is one of those who join a squad (17 § Player-facing behavior), or null. */
export function chiefMedicJoins(env: MessageEnv, joining: readonly EntityId[], squad: string): string | null {
  const chief = env.readers.has('10') ? env.readers.of<DwarvesReader>('10').holder('chief_medic') : 0;
  if (chief === 0 || !joining.includes(chief)) return null;
  return env.strings.get('ui.military.chief_medic', { medic: env.readers.entities.get(chief, C.Creature)?.name ?? '', squad });
}
