/**
 * 10 § Inspiration in words: the thing an idea is, its lines, and the fields its log lines name.
 * The log, the units panel (its section of ideas and an idea's page) and Look all word an idea from here.
 */
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { DwarvesReader, InspirationView } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { RecipeRow } from '@systems/workshops';
import { inputStep } from './input-step';
import { capitalize, inputLackOf, lackHeld, lackText, listText, matchName, materialItemName, withArticle, type MessageEnv } from './messages';
import type { Strings } from './strings';

interface Named { readonly id: string; readonly name: string }
interface NamedItem extends Named { readonly plural?: string; readonly category?: string }
type Env = Pick<MessageEnv, 'registry' | 'strings'>;
export interface NeedLike { readonly match: string; readonly material?: string; readonly count: number }

/** "a bronze great axe", "a pair of steel gauntlets": a design's thing, with its article; with `quality`, "a masterwork bronze helm". */
export function ideaThing(env: Env, itemType: string, material: string, quality?: number): string {
  const item = env.registry.table<NamedItem>('items').byId(itemType) ?? { name: itemType.replace(/_/g, ' ') };
  const plain = materialItemName(materialWord(env, material), item).toLowerCase();
  const noun = quality === undefined ? plain : env.strings.get('ui.inspiration.made_thing', { quality: env.strings.get(`ui.item.quality.${quality}`), noun: plain });
  // Gauntlets, greaves and boots are named in the plural and made by the pair.
  return /[^s]s$/.test(noun) ? env.strings.get('ui.inspiration.pair', { noun }) : withArticle(env.strings, noun);
}

/** A line of the list, without its count: "bronze bars", "spider venom". */
export function needNoun(env: Env, need: NeedLike): string {
  const item = env.registry.table<NamedItem>('items').byId(need.match);
  const words = need.material !== undefined && item !== undefined ? materialItemName(materialWord(env, need.material), item, need.count)
    : [...(need.material === undefined ? [] : [materialWord(env, need.material)]), matchName(env.registry, need.match, need.count, env.strings)].join(' ');
  return words.toLowerCase();
}

/** "6 bronze bars". */
export function needText(env: Env, need: NeedLike): string {
  return `${need.count} ${needNoun(env, need)}`;
}

/** The name of the workshop an idea is made at, lower case: "forge", "carpenter's workshop". */
export function benchName(env: Env, type: string): string {
  return (env.registry.table<Named>('buildings').byId(type)?.name ?? type.replace(/_/g, ' ')).toLowerCase();
}

function materialWord(env: Env, material: string): string {
  return env.registry.table<Named>('materials').byId(material)?.name ?? material.replace(/_/g, ' ');
}

/** The idea of an id while a dwarf still has it. */
export function ideaOf(readers: ReaderSet, id: number): InspirationView | undefined {
  return readers.has('10') ? readers.of<DwarvesReader>('10').inspirations?.().find((i) => i.id === id) : undefined;
}

export function makerName(readers: ReaderSet, strings: Strings, id: EntityId): string {
  return readers.entities.get(id, C.Creature)?.name || strings.get('announce.unknown_dwarf');
}

/** The lines an idea is still short of. */
export function shortOf(idea: InspirationView): InspirationView['needs'] {
  return idea.needs.filter((n) => n.have < n.count);
}

/**
 * How to come by a line an idea is short of, in the words an order has for its own inputs: that what there is lies at
 * the depot or is reserved, else one step back, "Made at a craftsdwarf's workshop (needs skull from butchering a
 * larger animal)", "From killing a giant cave spider"; '' when nothing says. Nothing once the work is on: all is had.
 */
export function needStep(env: MessageEnv, idea: InspirationView, need: NeedLike): string {
  if (idea.state === 'working') return '';
  const { registry, strings } = env;
  const recipe: RecipeRow = { id: '', name: '', workshop: '', skill: '', outputs: [], baseTicks: 0, fuel: false, quality: false, xp: 0, inputs: [need] };
  const lack = inputLackOf(env, recipe, need);
  if (lack !== null && lackHeld(lack)) return capitalize(lackText(strings, lack));
  const items = registry.table<{ readonly id: string; readonly tags?: readonly string[] }>('items');
  const parts = need.match.split('|').flatMap((part) => (items.has(part) ? [part] : items.ids().filter((id) => items.byId(id)?.tags?.includes(part) === true)));
  return capitalize(inputStep(env, { parts, ...(need.material === undefined ? {} : { material: need.material }) })?.text ?? '');
}

/** What an idea still lacks, in words: "2 iron bars, 1 troll hide, a forge"; '' with nothing lacking. */
export function missingText(env: Env, idea: InspirationView): string {
  const lines = shortOf(idea).map((n) => needText(env, { ...n, count: n.count - n.have }));
  if (!idea.benchStands && idea.state !== 'working') lines.push(withArticle(env.strings, benchName(env, idea.bench)));
  return lines.join(', ');
}

/** "Making Stormfell": the words for the job of an inspired work, in place of its kind's name; null for any other job. */
export function inspiredJobText(ctx: { readonly readers: ReaderSet; readonly strings: Strings }, job: { readonly data: Readonly<Record<string, unknown>> } | undefined): string | null {
  const id = job?.data['inspirationId'];
  const idea = typeof id === 'number' ? ideaOf(ctx.readers, id) : undefined;
  return idea === undefined ? null : ctx.strings.get('ui.units.inspired_job', { name: idea.design.name });
}

/** The idea a workshop's bench is given to, while its maker is at work there (12 § Operation). */
export function workedIdea(ctx: { readonly readers: ReaderSet }, workshopId: EntityId): InspirationView | undefined {
  if (!ctx.readers.has('10') || !ctx.readers.has('11')) return undefined;
  const jobId = ctx.readers.of<DwarvesReader>('10').inspiredJob?.(workshopId) ?? 0;
  if (jobId === 0 || ctx.readers.entities.get(workshopId, C.Workshop)?.currentJobId !== jobId) return undefined;
  return ideaOf(ctx.readers, Number(ctx.readers.of<JobsReader>('11').get(jobId)?.data['inspirationId'] ?? 0));
}

/** What the lines of an `Inspiration…` or `ArtifactMade` event name beside its dwarf and its name (10 § Registrations). */
export function inspirationParams(env: Env & { readonly readers: ReaderSet }, event: Readonly<Record<string, unknown>>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  const { strings, readers } = env;
  if (typeof event['itemType'] === 'string') out['thing'] = ideaThing(env, event['itemType'], String(event['material'] ?? ''));
  // A statue in somebody's likeness: "a granite statue of Gorm Copperfoot".
  const likeness = (thing: string, of: string | undefined): string => (of === undefined ? thing : strings.get('ui.inspiration.likeness', { thing, of }));
  if (out['thing'] !== undefined) out['thing'] = likeness(String(out['thing']), ideaOf(readers, Number(event['inspirationId']))?.design.of);
  if (typeof event['daysLeft'] === 'number') {
    out['n'] = event['daysLeft'];
    out['missing'] = listText(strings, ((event['missing'] ?? []) as readonly NeedLike[]).map((need) => needText(env, need)), 'and');
    const idea = ideaOf(readers, Number(event['inspirationId']));
    out['bench'] = idea === undefined ? '' : withArticle(strings, benchName(env, idea.bench));
  }
  if (typeof event['bench'] === 'string') out['bench'] = benchName(env, event['bench']);
  if (event['type'] !== 'ArtifactMade') return out;
  const itemId = Number(event['itemId']);
  const items = readers.of<ItemsReader>('13');
  const item = items.get(itemId);
  const type = item === undefined ? undefined : env.registry.table<NamedItem>('items').byIndex(item.type);
  const material = item === undefined ? undefined : env.registry.table<Named>('materials').byIndex(item.material);
  if (type !== undefined && material !== undefined) {
    const of = readers.entities.get(itemId, C.Item)?.art?.of;
    out['thing'] = likeness(ideaThing(env, type.id, material.id), of);
    out['made'] = likeness(ideaThing(env, type.id, material.id, Number(event['quality'] ?? 1)), of);
  }
  out['dwarf'] = makerName(readers, strings, Number(event['makerId']));
  const parts = items.artifactParts(itemId);
  out['lines'] = parts === null ? '' : [...parts.traits, ...(parts.quirk === undefined ? [] : [parts.quirk])].map((p) => p.line).join(' ');
  return out;
}
