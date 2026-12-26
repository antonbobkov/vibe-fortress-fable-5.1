/**
 * Artifacts: `02-systems/13-items-and-storage.md` § Artifacts. The generator every road makes its
 * artifact through, and what an artifact's traits and quirk come to. The rows are
 * `03-content/artifacts.md`; code reads their effects by kind, never their ids.
 */

import type {
  ArtifactEffect, ArtifactEffectKind, ArtifactHeart, ArtifactRoad, ArtifactSourceDef, ClassArmorRow, ClassItemRow, ClassWeaponRow, ItemClass, ItemQuirkDef,
  ItemTraitDef, KillerKindDef,
} from '@content/artifacts';
import { LESSER, itemClassesOf, takesMaterialClass } from '@content/artifacts';
import type { ArtifactDesign, ArtifactSpec } from '@core/artifacts';
import type { ItemArt } from '@core/components';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { Tick } from '@core/types';
import { ARTIFACT_WAVE_BUILT, ART_NAME_TRIES, ART_TRAITS_MAX, ART_TRIFLE_ODDS, QUIRK_PERMILLE } from './constants';

/** The streams artifacts draw on, one a road, so that nothing else draws other numbers than before. */
export const ARTIFACT_STREAMS = Object.freeze({
  vault: 'terrain.artifacts', trader: '20.artifacts', captain: '18.artifacts', inspired: '10.inspiration', gemLuck: '03.gemluck',
} as const);

/** An effect of an artifact; the killer's carries the test a creature must pass. */
export interface ItemArtEffect extends ArtifactEffect {
  readonly against?: KillerKindDef['test'];
}

/** One trait or quirk as the item view prints it. */
export interface ArtifactPart { readonly name: string; readonly points: number; readonly line: string; readonly price: boolean }

/** What an item's art comes to in words and numbers. */
export interface ArtifactParts {
  readonly traits: readonly ArtifactPart[];
  readonly quirk?: ArtifactPart;
  /** The traits' points: what its worth reads. */
  readonly traitPoints: number;
  /** Trait points and the quirk's (negative) points together. */
  readonly strength: number;
  /** It has a quirk or a trait with a price: no kit look claims it, only the player's word. */
  readonly byOrder: boolean;
}

interface Rows { readonly traits: readonly ItemTraitDef[]; readonly kinds: readonly KillerKindDef[]; readonly quirks: readonly ItemQuirkDef[] }

/** The kinds of spell an artifact's `spell_reach_percent` carries further (25 § Enchantments in combat). */
export const REACHING_SPELLS: ReadonlySet<string> = new Set(['ward', 'mend', 'dread']);

const NO_CLASSES: ReadonlySet<ItemClass> = new Set();
const isKiller = (t: ItemTraitDef): boolean => t.effects.some((e) => e.kind === 'vs_kind_percent');
const shareKind = (a: ItemTraitDef | ItemQuirkDef, b: ItemTraitDef): boolean => a.effects.some((x) => b.effects.some((y) => x.kind === y.kind));
/** Whether a trait may join those an item has: none of its group, no effect kind twice. */
const goesWith = (held: readonly ItemTraitDef[], t: ItemTraitDef): boolean =>
  !held.some((o) => o === t || (t.group !== undefined && o.group === t.group) || shareKind(o, t));
/** Whether the trait may stand beside the quirk: not kept apart by name, and no effect kind of the two alike. */
const besideQuirk = (t: ItemTraitDef, q: ItemQuirkDef | undefined): boolean => q === undefined || (t.apart !== q.id && !shareKind(q, t));
const built = (row: { readonly wave: number }): boolean => row.wave >= 1 && row.wave <= ARTIFACT_WAVE_BUILT;

/** The artifact tables of one registry, resolved once ({@link artifactFacts}). */
export class ArtifactFacts {
  private readonly rows: Rows;
  /** The built rows, in row order: what the generator draws from. */
  private readonly drawn: Rows;
  /** The built rows by road and type, whatever they cost; filled as they are asked for. */
  private readonly fit = new Map<string, ItemTraitDef[]>();
  private readonly classes = new Map<string, ReadonlySet<ItemClass>>();
  private readonly rooms = new Map<string, number>();
  private readonly registry: Registry;

  constructor(registry: Registry) {
    this.registry = registry;
    const all = <T extends { id: string }>(name: string): T[] => {
      if (!registry.hasTable(name)) return [];
      const table = registry.table<T>(name);
      return Array.from({ length: table.size }, (_, i) => table.byIndex(i + 1) as T);
    };
    this.rows = { traits: all('itemTraits'), kinds: all('killerKinds'), quirks: all('itemQuirks') };
    this.drawn = { traits: this.rows.traits.filter(built), kinds: this.rows.kinds.filter(built), quirks: this.rows.quirks.filter(built) };
    const weapons = new Map(all<ClassWeaponRow>('weapons').map((r) => [r.id, r]));
    const armor = new Map(all<ClassArmorRow>('armor').map((r) => [r.id, r]));
    for (const item of all<ClassItemRow>('items')) {
      const on = itemClassesOf(item, weapons.get(item.id), armor.get(item.id));
      if (on.size > 0) this.classes.set(item.id, on);
    }
  }

  /** The item classes of a type; empty for one that cannot be an artifact. */
  classesOf(type: string): ReadonlySet<ItemClass> {
    return this.classes.get(type) ?? NO_CLASSES;
  }

  /** A row of `03-content/artifacts.md` § Sources: spread it into a spec, with the budget its rule gives. */
  source(id: string): ArtifactSourceDef {
    const row = this.registry.derived<readonly ArtifactSourceDef[]>('artifactSources').find((s) => s.id === id);
    if (row === undefined) throw new RangeError(`artifacts: no source "${id}"`);
    return row;
  }

  /**
   * The gems a channel of the type may hold, in spell order: each stone that is a gem of a spell a dwarf
   * may cast, and of these only the ones on whose spell every trait of the channel does something (a
   * Frugal one holds no spell of one rune). Empty for a type that is no channel.
   */
  channelGems(type: string, traits: readonly string[] = []): string[] {
    const on = this.classesOf(type);
    if (!on.has('wand') && !on.has('staff')) return [];
    const materials = this.registry.table<{ id: string; class: string }>('materials');
    const kinds = new Set(this.rows.traits.filter((t) => traits.includes(t.id)).flatMap((t) => t.effects.map((e) => e.kind)));
    const idle = (spell: { cost: number; kind: string }): boolean =>
      (kinds.has('spell_cost') && spell.cost <= 1) || (kinds.has('spell_reach_percent') && !REACHING_SPELLS.has(spell.kind));
    return this.registry.table<{ id: string; stone: string; wielder?: string; cost: number; kind: string }>('spells').rows
      .flatMap((row) => (row === undefined || row.wielder === 'hostile' || materials.byId(row.stone)?.class !== 'gem' || idle(row) ? [] : [row.stone]));
  }

  /** Whether an artifact of the type may be made of the material. */
  takesMaterial(type: string, material: string): boolean {
    const items = this.registry.table<ClassItemRow & { id: string }>('items');
    const materials = this.registry.table<{ id: string; class: string }>('materials');
    const item = items.has(type) ? items.byId(type) : undefined;
    const row = materials.has(material) ? materials.byId(material) : undefined;
    return item !== undefined && row !== undefined && takesMaterialClass(item, row.class);
  }

  private kindsOf(road: ArtifactRoad, from: number, to: number): KillerKindDef[] {
    return this.drawn.kinds.filter((k) => k.roads.includes(road) && k.points >= from && k.points <= to);
  }

  /** The built rows that fit the type on the road at a cost from `from` to `to`, in row order; the killer when a kind of its road does. */
  private fitting(type: string, road: ArtifactRoad, from: number, to: number): ItemTraitDef[] {
    const key = `${road} ${type}`;
    let fit = this.fit.get(key);
    if (fit === undefined) {
      const on = this.classesOf(type);
      this.fit.set(key, fit = this.drawn.traits.filter((t) => t.roads.includes(road) && t.on.some((c) => on.has(c))));
    }
    return fit.filter((t) => (isKiller(t) ? this.kindsOf(road, from, to).length > 0 : t.points >= from && t.points <= to));
  }

  /** Whether some built trait of the road fits the type within the budget: what makes it a type the road can draw. */
  fits(type: string, road: ArtifactRoad, budget: number): boolean {
    return this.fitting(type, road, 1, budget).length > 0;
  }

  /** The most of a budget that the built traits of the road can take on one item of the type. */
  private room(type: string, road: ArtifactRoad, budget: number): number {
    const key = `${road} ${type} ${budget}`;
    const known = this.rooms.get(key);
    if (known !== undefined) return known;
    const rows = this.fitting(type, road, 1, budget);
    const most = (held: readonly ItemTraitDef[], left: number): number => {
      if (held.length === ART_TRAITS_MAX || left === 0) return 0;
      return Math.max(0, ...rows.filter((t) => goesWith(held, t)).flatMap((t) => (isKiller(t) ? this.kindsOf(road, 1, left).map((k) => k.points) : [t.points])
        .filter((points) => points <= left).map((points) => points + most([...held, t], left - points))));
    };
    const room = most([], budget);
    this.rooms.set(key, room);
    return room;
  }

  /** Those of the types that can take all of the budget but one point, or all of them when there is none: a great budget is not spent on a crutch. */
  roomy(types: readonly string[], road: ArtifactRoad, budget: number): readonly string[] {
    const roomy = types.filter((t) => this.room(t, road, budget) >= budget - 1);
    return roomy.length > 0 ? roomy : types;
  }

  /** Whether the design may be made of another material: a quirk of metal things keeps it to metal. */
  mayBeOf(design: ArtifactDesign, material: string): boolean {
    return this.rows.quirks.find((q) => q.id === design.quirk)?.metal !== true || this.registry.table<{ id: string; class: string }>('materials').byId(material)?.class === 'metal';
  }

  /**
   * `items.designArtifact(spec, rng)` (§ Artifacts, The draws): the type, the material, the quirk, the
   * traits dearest first, the name, each one draw over its candidates in their order, on the stream
   * handed in. `taken` says a name is in use. Null when nothing fits.
   */
  design(spec: ArtifactSpec, rng: RngStream, taken: (name: string) => boolean = () => false): ArtifactDesign | null {
    const { road, budget } = spec;
    const types = this.roomy((spec.type !== undefined ? [spec.type] : spec.types ?? []).filter((t) => this.fits(t, road, budget)), road, budget);
    if (types.length === 0) return null;
    const type = rng.pick(types);
    const material = this.drawMaterial(spec, type, rng);
    if (material === null) return null;
    const quirk = this.drawQuirk(spec, type, material, rng);
    let left = budget - (quirk?.points ?? 0);

    const traits: ItemTraitDef[] = [];
    let kind: KillerKindDef | undefined;
    const free = (t: ItemTraitDef): boolean => besideQuirk(t, quirk) && goesWith(traits, t);
    while (traits.length < ART_TRAITS_MAX && left > 0) {
      let floor = Math.min(3, Math.ceil(left / 2));
      let candidates = this.fitting(type, road, floor, left).filter(free);
      if (candidates.length === 0 && floor > 1) {
        floor = 1;
        candidates = this.fitting(type, road, floor, left).filter(free);
      }
      if (candidates.length === 0) break;
      // A killer that may be a trifling one stands once on the list, every other trait `ART_TRIFLE_ODDS` times.
      const trait = rng.pick(floor > 1 ? candidates : candidates.flatMap((t) => Array.from({ length: isKiller(t) ? 1 : ART_TRIFLE_ODDS }, () => t)));
      traits.push(trait);
      if (isKiller(trait)) kind = rng.pick(this.kindsOf(road, floor, left));
      left -= isKiller(trait) ? (kind as KillerKindDef).points : trait.points;
    }
    if (traits.length === 0) return null;
    const name = spec.name ?? this.drawName(spec.firstNames, rng, taken);
    return { type, material, traits: traits.map((t) => t.id), ...(kind === undefined ? {} : { kind: kind.id }), ...(quirk === undefined ? {} : { quirk: quirk.id }), name };
  }

  private drawMaterial(spec: ArtifactSpec, type: string, rng: RngStream): string | null {
    if (spec.material !== undefined) return spec.material;
    const lesser = (spec.lesser ?? []).filter((m) => this.takesMaterial(type, m));
    const list = (spec.materials ?? []).filter((m) => (m === LESSER ? lesser.length > 0 : this.takesMaterial(type, m)));
    if (list.length === 0) return null;
    const material = rng.pick(list);
    return material === LESSER ? rng.pick(lesser) : material;
  }

  private drawQuirk(spec: ArtifactSpec, type: string, material: string, rng: RngStream): ItemQuirkDef | undefined {
    const on = this.classesOf(type);
    const metal = this.registry.table<{ id: string; class: string }>('materials').byId(material)?.class === 'metal';
    const fit = this.drawn.quirks.filter((q) => q.roads.includes(spec.road) && q.on.some((c) => on.has(c)) && (q.metal !== true || metal) &&
      this.fitting(type, spec.road, 1, spec.budget - q.points).some((t) => besideQuirk(t, q)));
    if (fit.length === 0 || !rng.chance(spec.quirkPermille ?? QUIRK_PERMILLE)) return undefined;
    return rng.pick(fit);
  }

  private drawName(firstNames: readonly string[] | undefined, rng: RngStream, taken: (name: string) => boolean): string {
    const names = this.registry.derived<{ hallFirst: readonly string[]; hallSecond: readonly string[] }>('names');
    let name = '';
    for (let tries = 0; tries < ART_NAME_TRIES; tries += 1) {
      name = `${rng.pick(firstNames ?? names.hallFirst)}${rng.pick(names.hallSecond)}`;
      if (!taken(name)) break;
    }
    return name;
  }

  // ---------- an artifact's rows ----------

  /** The `Item.art` of a design. */
  artOf(design: ArtifactDesign, road: ArtifactRoad, fromTick: Tick): ItemArt {
    return {
      traits: design.traits.map((id) => this.registry.table('itemTraits').index(id)),
      ...(design.kind === undefined ? {} : { kind: this.registry.table('killerKinds').index(design.kind) }),
      ...(design.quirk === undefined ? {} : { quirk: this.registry.table('itemQuirks').index(design.quirk) }),
      ...(design.of === undefined ? {} : { of: design.of }),
      road,
      fromTick,
    } as ItemArt;
  }

  /** The ids of an item's art, as a design holds them. */
  idsOf(art: ItemArt): Pick<ArtifactDesign, 'traits' | 'kind' | 'quirk' | 'of'> {
    const { traits, kind, quirk } = this.rowsOf(art);
    return { traits: traits.map((t) => t.id), ...(kind === undefined ? {} : { kind: kind.id }), ...(quirk === undefined ? {} : { quirk: quirk.id }), ...(art.of === undefined ? {} : { of: art.of }) };
  }

  private rowsOf(art: ItemArt): { traits: ItemTraitDef[]; kind?: KillerKindDef; quirk?: ItemQuirkDef } {
    const traits = art.traits.map((i) => this.rows.traits[i - 1]).filter((t) => t !== undefined);
    const kind = this.rows.kinds[(art.kind ?? 0) - 1];
    const quirk = this.rows.quirks[(art.quirk ?? 0) - 1];
    return { traits, ...(kind === undefined ? {} : { kind }), ...(quirk === undefined ? {} : { quirk }) };
  }

  /** Every effect of an artifact, its quirk's last. */
  effectsOf(art: ItemArt): readonly ItemArtEffect[] {
    const { traits, kind, quirk } = this.rowsOf(art);
    const out: ItemArtEffect[] = [];
    for (const e of traits.flatMap((t) => t.effects)) out.push(e.kind === 'vs_kind_percent' && kind !== undefined ? { ...e, against: kind.test } : e);
    if (quirk !== undefined) out.push(...quirk.effects);
    return out;
  }

  /** The traits' points: a killer costs what its kind does. */
  traitPoints(art: ItemArt): number {
    return this.parts(art).traitPoints;
  }

  /** The names, costs and sentences of an artifact's rows, and its strength. */
  parts(art: ItemArt): ArtifactParts {
    const { traits, kind, quirk } = this.rowsOf(art);
    const parts = traits.map((t): ArtifactPart => (isKiller(t) && kind !== undefined
      ? { name: `${kind.stem}-killer`, points: kind.points, line: t.line.replace('{kind}', kind.phrase), price: false }
      : { name: t.name, points: t.points, line: t.line, price: t.price === true }));
    const traitPoints = parts.reduce((sum, p) => sum + p.points, 0);
    return {
      traits: parts,
      ...(quirk === undefined ? {} : { quirk: { name: quirk.name, points: quirk.points, line: quirk.line, price: false } }),
      traitPoints,
      strength: traitPoints + (quirk?.points ?? 0),
      byOrder: quirk !== undefined || parts.some((p) => p.price),
    };
  }

  /** The names of the traits, and the quirk's last, that do anything but the effect kinds given. */
  namesBeside(art: ItemArt, kinds: ReadonlySet<string>): string[] {
    const { traits, quirk } = this.rowsOf(art);
    const parts = this.parts(art);
    const beside = (row: { readonly effects: readonly ArtifactEffect[] } | undefined): boolean => row?.effects.some((e) => !kinds.has(e.kind)) === true;
    return [...parts.traits.filter((_, k) => beside(traits[k])), ...(parts.quirk !== undefined && beside(quirk) ? [parts.quirk] : [])].map((p) => p.name);
  }

  /** The heart of a design's dearest trait, the first drawn on a tie; a killer's is its kind's. */
  heartOf(design: ArtifactDesign): ArtifactHeart | undefined {
    let best: { points: number; heart?: ArtifactHeart } | undefined;
    for (const id of design.traits) {
      const trait = this.rows.traits.find((t) => t.id === id);
      const row = trait !== undefined && isKiller(trait) ? this.rows.kinds.find((k) => k.id === design.kind) : trait;
      if (row !== undefined && (best === undefined || row.points > best.points)) best = row;
    }
    return best?.heart;
  }
}

const kept = new WeakMap<Registry, ArtifactFacts>();

/** The registry's artifact tables, resolved at the first call: for the generator before a world stands, and for a seam that holds only a registry. */
export function artifactFacts(registry: Registry): ArtifactFacts {
  let facts = kept.get(registry);
  if (facts === undefined) kept.set(registry, facts = new ArtifactFacts(registry));
  return facts;
}

/** Whether a creature is of a killer kind: it passes every test the kind names. */
export function ofKind(test: KillerKindDef['test'], creature: { readonly species: string; readonly faction: string; readonly size: number }): boolean {
  return (test.species === undefined || test.species.includes(creature.species)) &&
    (test.faction === undefined || test.faction === creature.faction) && (test.minSize === undefined || creature.size >= test.minSize);
}

export type { ArtifactEffect, ArtifactEffectKind, ArtifactRoad };
