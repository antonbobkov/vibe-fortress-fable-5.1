/**
 * 18 § Cavern monsters, Keep out (T-1810), as the player reads it: who is about in a cavern, who of ours is down there, and
 * whether all there is to eat or drink lies there too. Read-only.
 */
import { C, ItemFlag } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { ThreatsReader } from '@systems/threats';
import { speciesPlural } from './messages';
import type { Strings } from './strings';

/** How a cavern stands to the word that nobody goes there. */
export interface KeepOut {
  readonly cavern: number;
  /** Those of its monsters who are about: awake, with a walk to the halls. */
  readonly beasts: readonly EntityId[];
  /** Our dwarves in it, or beyond it, but for soldiers on duty. */
  readonly below: readonly EntityId[];
  readonly kept: boolean;
}

const tileOf = (readers: ReaderSet, id: EntityId): TileIndex => {
  const p = readers.entities.get(id, C.Position);
  return p === undefined ? -1 : readers.map.index(p.x, p.y, p.z);
};

/** How cavern `cavern` stands now. */
export function keepOutView(readers: ReaderSet, cavern: number): KeepOut {
  const threats = readers.of<ThreatsReader>('18');
  const beasts = threats.aboutInCavern?.(cavern) ?? [];
  const shut = threats.shutOff?.(cavern) ?? new Set<TileIndex>();
  const combat = readers.has('16') ? readers.of<CombatReader>('16') : null;
  const below = shut.size === 0 || !readers.has('10') ? [] : readers.of<DwarvesReader>('10').list().filter((id) => shut.has(tileOf(readers, id)) && combat?.onDuty?.(id) !== true);
  return { cavern, beasts, below, kept: threats.keptOutOf?.().includes(cavern) ?? false };
}

/** The beasts about in the caverns kept out of that shut a dwarf off, or, when it stands in none, that its errand leads to; in all of them when neither says which. */
function keptBeasts(readers: ReaderSet, dwarfId: EntityId): readonly EntityId[] {
  if (!readers.has('18')) return [];
  const threats = readers.of<ThreatsReader>('18');
  const kept = threats.keptOutOf?.() ?? [];
  const over = (tile: TileIndex): readonly number[] => kept.filter((n) => threats.shutOff(n).has(tile));
  const here = over(tileOf(readers, dwarfId));
  const there = here.length > 0 ? here : over(readers.entities.get(dwarfId, C.Brain)?.targetTile ?? -1);
  return [...new Set((there.length > 0 ? there : kept).flatMap((n) => threats.aboutInCavern(n)))].sort((a, b) => a - b);
}

/** The beasts that keep a dwarf below, or stand on its way there, by name; "the beast" when the last of them is gone as the line is written. */
export function theKeptBeasts(readers: ReaderSet, registry: Registry, strings: Strings, dwarfId: EntityId): string {
  return theBeasts(readers, registry, strings, keptBeasts(readers, dwarfId)) || strings.get('announce.keep_out.beast');
}

/** Those of our dwarves below, by their ids, whom the beasts leave no way up now. */
export function cutOffBelow(readers: ReaderSet, below: readonly EntityId[]): readonly EntityId[] {
  const cut = new Set(readers.of<ThreatsReader>('18').cutOff?.(below.map((id) => tileOf(readers, id))) ?? []);
  return below.filter((id) => cut.has(tileOf(readers, id)));
}

/** The cavern kept out of that all of `cavern`, itself free, lies behind; 0 with none. */
export function shutBehind(readers: ReaderSet, cavern: number): number {
  if (!readers.has('18')) return 0;
  const threats = readers.of<ThreatsReader>('18');
  const kept = threats.keptOutOf?.() ?? [];
  if (kept.length === 0 || kept.includes(cavern)) return 0;
  const tiles = [...threats.shutOff(cavern)];
  return tiles.length === 0 ? 0 : kept.find((n) => { const shut = threats.shutOff(n); return tiles.every((t) => shut.has(t)); }) ?? 0;
}

/** The caverns with a beast about, or that nobody goes to now, each as it stands; those with no tile to keep out of left out. */
export function keepOuts(readers: ReaderSet): readonly KeepOut[] {
  if (!readers.has('18')) return [];
  const threats = readers.of<ThreatsReader>('18');
  return [1, 2, 3].filter((n) => (threats.aboutInCavern?.(n) ?? []).length > 0 && threats.shutOff(n).size > 0 || threats.keptOutOf?.().includes(n) === true).map((n) => keepOutView(readers, n));
}

/** Whether anything is about in cavern `cavern`. */
export const beastsAbout = (readers: ReaderSet, cavern: number): boolean => readers.has('18') && (readers.of<ThreatsReader>('18').aboutInCavern?.(cavern) ?? []).length > 0;

/** Whoever of ours is down there with a beast about and no order against it, the nearest to a beast; 0 for nobody (T-1838). */
export function inDangerBelow(readers: ReaderSet, cavern: number): EntityId {
  if (!readers.has('18')) return 0;
  const { beasts, below, kept } = keepOutView(readers, cavern);
  if (kept || beasts.length === 0) return 0;
  const at = (id: EntityId): { x: number; y: number; z: number } | undefined => readers.entities.get(id, C.Position);
  const far = (id: EntityId): number => Math.min(...beasts.map((beast) => {
    const [a, b] = [at(id), at(beast)];
    return a === undefined || b === undefined ? Infinity : Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.z - b.z));
  }));
  return [...below].sort((a, b) => far(a) - far(b) || a - b)[0] ?? 0;
}

/** What the key does now: keeps out of every cavern a beast is about in, or, where that is so already, lets the hall go back to all of them. */
export function keepOutKey(readers: ReaderSet): readonly { readonly cavern: number; readonly on: boolean }[] {
  const all = keepOuts(readers);
  const open = all.filter((k) => !k.kept);
  return open.length > 0 ? open.map((k) => ({ cavern: k.cavern, on: true })) : all.map((k) => ({ cavern: k.cavern, on: false }));
}

/** What the key has done, at once: "Nobody goes into cavern 1 until the cave crawler is gone.", or that whoever works there goes back. */
export function keepOutAnswer(readers: ReaderSet, registry: Registry, strings: Strings, order: { readonly cavern: number; readonly on: boolean }): string {
  const { cavern, on } = order;
  if (!on) return strings.get('announce.cavern_freed.lifted', { cavern });
  const { beasts } = keepOutView(readers, cavern);
  return strings.get(beasts.length === 1 ? 'announce.cavern_kept_out' : 'announce.cavern_kept_out_many', { cavern, beasts: theBeasts(readers, registry, strings, beasts) });
}

/** What would be out of reach with the cavern: `drink` or `food` when every unit of it the hall has lies there, `water` when it has no drink at all and the water nearest the hearth is there. */
export function onlyBelow(readers: ReaderSet, cavern: number): readonly ('drink' | 'water' | 'food')[] {
  if (!readers.has('13') || !readers.has('10')) return [];
  const shut = readers.of<ThreatsReader>('18').shutOff(cavern);
  const items = readers.of<ItemsReader>('13');
  const out: ('drink' | 'water' | 'food')[] = [];
  const where = (what: 'drinkable' | 'edible'): 'none' | 'below' | 'above' => {
    let found: 'none' | 'below' = 'none';
    for (const id of items.ofTypes(items.stockedTypes().filter((type) => items.def(type)?.[what] === true))) {
      const it = items.get(id);
      if (it === undefined || (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Forbidden | ItemFlag.AtDepot)) !== 0) continue;
      if (!shut.has(items.tileOf(id))) return 'above';
      found = 'below';
    }
    return found;
  };
  const drink = where('drinkable');
  if (drink === 'below') out.push('drink');
  else if (drink === 'none' && readers.has('14')) {
    const buildings = readers.of<BuildingsReader>('14');
    const hearth = buildings.get(buildings.hearth())?.footprint[0];
    const water = hearth === undefined ? -1 : readers.of<DwarvesReader>('10').drinkingWater(hearth);
    if (water >= 0 && (shut.has(water) || readers.map.neighbors(water).some((t: TileIndex) => shut.has(t)))) out.push('water');
  }
  if (where('edible') === 'below') out.push('food');
  return out;
}

/** "the blind stalker", "the 2 cave crawlers", "the blind stalker and the 2 cave crawlers". */
export function theBeasts(readers: ReaderSet, registry: Registry, strings: Strings, ids: readonly EntityId[]): string {
  const counts = new Map<number, number>();
  for (const id of ids) {
    const species = readers.entities.get(id, C.Creature)?.species;
    if (species !== undefined) counts.set(species, (counts.get(species) ?? 0) + 1);
  }
  const table = registry.table<{ id: string; name: string; plural?: string }>('creatures');
  const parts = Array.from(counts, ([species, n]) => strings.get('ui.creature.the_species', { species: n === 1 ? table.byIndex(species)?.name ?? '' : `${n} ${speciesPlural(table.byIndex(species))}` }));
  return parts.length < 2 ? parts[0] ?? '' : strings.get('announce.list_and', { list: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] as string });
}

/** The end of the line that says a beast is about: how many are below, what lies only there, and the key. Empty when there is nothing to keep out of. */
export function keepOutOffer(readers: ReaderSet, strings: Strings, cavern: number): string {
  if (!readers.has('18') || (readers.of<ThreatsReader>('18').shutOff?.(cavern)?.size ?? 0) === 0) return '';
  const view = keepOutView(readers, cavern);
  if (view.beasts.length === 0) return '';
  const said: string[] = [];
  const [first] = view.below;
  const name = view.below.length === 1 && first !== undefined ? readers.entities.get(first, C.Creature)?.name ?? '' : '';
  if (view.below.length > 0) said.push(name === '' ? strings.get('announce.keep_out.below', { n: view.below.length }) : strings.get('announce.keep_out.below_one', { dwarf: name }));
  if (view.kept) said.push(strings.get('announce.keep_out.already'));
  else {
    for (const what of onlyBelow(readers, cavern)) said.push(strings.get(`announce.keep_out.no_${what}`));
    said.push(strings.get(view.beasts.length === 1 ? 'announce.keep_out.offer' : 'announce.keep_out.offer_many'));
  }
  return said.join(' ');
}
