/**
 * 14 § Zones, Another kind of bed (T-1803): beds planned of one kind wait for one to be made while beds of another
 * kind lie in stock. Jobs, the bed's panel and its bedroom say so, and `[w]` there uses those that lie.
 */

import type { Command } from '@core/commands';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { itemPlural, type MessageEnv } from './messages';

export interface OtherBeds {
  readonly from: string;
  readonly to: string;
  /** The planned beds that wait, the one that has waited longest first. */
  readonly waiting: readonly number[];
  /** Since when that one waits. */
  readonly since: number;
  /** How many of the other kind lie in stock and are not spoken for. */
  readonly spare: number;
  /** "13 stone beds lie in stock". */
  readonly text: string;
  /** "use the stone beds instead", without its key. */
  readonly caption: string;
  /** What is said once it is done. */
  readonly done: string;
  readonly command: Command;
}

/** The kinds of bed made as one thing at a workshop; a pallet is laid of what there is. */
export const madeBeds = (b: BuildingsReader): string[] => b.types()
  .filter((row) => row.tags.includes('sleep') && row.inputs.length === 1 && row.inputs[0]?.count === 1).map((row) => row.id);

/** What could be used in stead of the kind `from`; null when none of that kind waits, or nothing else lies in stock. */
export function otherBeds(env: MessageEnv, from: string): OtherBeds | null {
  const { readers, strings } = env;
  if (!readers.has('11') || !readers.has('13') || !readers.has('14')) return null;
  const b = readers.of<BuildingsReader>('14');
  const kinds = madeBeds(b);
  if (!kinds.includes(from)) return null;
  const jobs = readers.of<JobsReader>('11');
  const waits = (type: string) => b.byType(type).flatMap((id) => {
    const job = b.get(id)?.state === 'planned' ? jobs.byKey(`build:${id}`) : undefined;
    return job?.state === 'blocked' && job.blockedReason === 'missing_input' ? [{ id, since: job.createdTick }] : [];
  });
  const waiting = waits(from).sort((x, y) => x.since - y.since || x.id - y.id);
  if (waiting.length === 0) return null;
  const items = readers.of<ItemsReader>('13');
  const lie = kinds.filter((type) => type !== from).map((type) => {
    const input = b.types().find((row) => row.id === type)?.inputs[0];
    // One planned that nobody has fetched the bed for yet will take one of them.
    const spoken = b.byType(type).filter((id) => b.get(id)?.state === 'planned' && jobs.byKey(`build:${id}`)?.workerId === 0).length;
    return { type, n: input === undefined ? 0 : items.countAvailable({ types: b.inputTypes(input.match) }) - spoken };
  }).sort((x, y) => y.n - x.n)[0];
  if (lie === undefined || lie.n <= 0) return null;
  // The rooms not cut yet take what is left over.
  const n = Math.min(lie.n, waiting.length + b.roomPlans().flatMap((plan) => plan.pieces).filter((p) => p.buildingId === undefined && p.buildingType === from).length);
  const name = (env.registry.table<{ id: string; name: string }>('buildings').byId(lie.type)?.name ?? lie.type).toLowerCase();
  return {
    from, to: lie.type, waiting: waiting.map((w) => w.id), since: waiting[0]?.since ?? 0, spare: lie.n,
    text: strings.get(lie.n === 1 ? 'ui.other_beds.lies' : 'ui.other_beds.lie', { n: lie.n, bed: name, beds: itemPlural(name) }),
    caption: strings.get('ui.other_beds.key', { beds: lie.n === 1 ? name : itemPlural(name) }),
    done: strings.get(n === 1 ? 'ui.other_beds.done.one' : 'ui.other_beds.done.many', { n, bed: name, beds: itemPlural(name) }),
    command: { type: 'ChangePlannedBeds', from, to: lie.type, count: lie.n },
  };
}

/** The same of one planned building, by its id. */
export function otherBedsFor(env: MessageEnv, buildingId: number): OtherBeds | null {
  if (!env.readers.has('14')) return null;
  const type = env.readers.of<BuildingsReader>('14').get(buildingId)?.typeId;
  const found = type === undefined ? null : otherBeds(env, type);
  return found?.waiting.includes(buildingId) === true ? found : null;
}

/** The kind whose beds have waited longest while others lie. */
export function longestOtherBeds(env: MessageEnv): OtherBeds | null {
  if (!env.readers.has('14')) return null;
  return madeBeds(env.readers.of<BuildingsReader>('14')).flatMap((type) => otherBeds(env, type) ?? []).sort((a, b) => a.since - b.since)[0] ?? null;
}
