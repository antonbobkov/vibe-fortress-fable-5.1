/**
 * What the hall has learned of the beasts of the land (`08` § Bestiary): when each species was first
 * seen, how many the hall has killed, caged and tamed, and whether it knows what one gives. The rows
 * of the panel are the region's own species, the kinds of each breached cavern, and whatever else has
 * been seen.
 */

import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { Map3D } from '@core/map3d';
import { TileFlag } from '@core/map3d';
import type { EntityStore } from '@core/entities';
import type { EntityId } from '@core/types';
import { DAYS_PER_SEASON, SEASONS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { AnimalFacts } from './facts';
import { passers } from './passage';
import { cavernCap, faunaHerds, faunaSurface, faunaWeight, regionSurfaceSpecies, surfaceCap, type SpawnHost } from './spawn';

/** `creatures.md`: the faction of every great beast's row. */
const GREAT_FACTION = 'hostile:beast';

/** What was learned of a species, as `BestiaryEntry` says it. */
export type BestiaryWhat = 'seen' | 'killed' | 'caged' | 'tamed' | 'given';

/** One species' entry: the tick it was first seen (a great beast: first warned of), and how many the hall killed, caged and tamed; `given`: what one gives is known. */
export interface BestiaryKept {
  seen: number;
  killed?: number;
  caged?: number;
  tamed?: number;
  given?: true;
}

/** Where a species of the bestiary lives: on the region's surface, on what the hall leaves about, in a cavern, or nowhere here (a great beast, which visits). */
export type BestiaryPlace = 'surface' | 'vermin' | 'cavern' | 'great';

/** One species of the bestiary (`readers.of('08').bestiary()`); `seen` null: not yet. */
export interface BestiaryRow {
  readonly species: string;
  readonly place: BestiaryPlace;
  readonly seen: number | null;
  readonly killed: number;
  readonly caged: number;
  readonly tamed: number;
  readonly given: boolean;
}

/** `08` § Bestiary: a beast of the land, and no summons', no risen dead and no great beast. */
export function ofTheLand(facts: AnimalFacts, species: number): boolean {
  const row = facts.row(species);
  if (row === undefined) return false;
  return row.herd !== undefined || (row.factionDefault === 'wild' && ((row.biomes ?? []).length > 0 || row.cavern !== undefined || row.roost !== undefined || facts.isVermin(species)));
}

/** A great beast (18), of which only the first warning is written here. */
function isGreat(facts: AnimalFacts, species: number): boolean {
  return facts.row(species)?.factionDefault === GREAT_FACTION;
}

function placeOf(facts: AnimalFacts, species: number): BestiaryPlace {
  if (isGreat(facts, species)) return 'great';
  if (facts.isVermin(species)) return 'vermin';
  const row = facts.row(species);
  return row?.cavern !== undefined || row?.roost !== undefined ? 'cavern' : 'surface';
}

/** The region's surface species, of every season, its herds and those that only pass through, ascending. */
export function surfaceOf(host: SpawnHost): number[] {
  const out = new Set<number>(passers(host));
  for (let season = 0; season < SEASONS_PER_YEAR; season += 1) {
    const older = [...regionSurfaceSpecies(host, season), ...host.facts.herdSpecies(host.biome, season)];
    for (const [s, w] of older) if (surfaceCap(host, s, w) > 0) out.add(s);
    for (const [s, w] of [...faunaSurface(host, season), ...faunaHerds(host, season)]) if (surfaceCap(host, s, faunaWeight(host, s, w)) > 0) out.add(s);
  }
  return Array.from(out).sort((a, b) => a - b);
}

/** The kinds that live in the breached caverns, those that are there from the start among them, ascending. */
function cavernOf(host: SpawnHost): number[] {
  const tiers = host.breachedCaverns();
  const out: number[] = [];
  for (let s = 1; s <= host.facts.size && tiers.length > 0; s += 1) {
    const row = host.facts.row(s);
    const cavern = row?.cavern;
    if (row === undefined || cavern === undefined || row.factionDefault !== 'wild' || row.movementClass === 'aquatic' || cavernCap(host, s) <= 0) continue;
    if (host.facts.isFauna(s) && host.hasFauna?.(s) === false) continue;
    const here = tiers.some((tier) => (cavern.tier === tier && (cavern.weight > 0 || cavern.initial > 0)) || cavern.also?.some((a) => a.tier === tier && a.weight > 0) === true);
    if (here) out.push(s);
  }
  return out;
}

/** What an older save can still tell (`08` § Bestiary). */
export interface BestiaryPast {
  readonly verminNoticed: ReadonlyMap<string, number>;
  readonly actedOnDay: ReadonlyMap<string, number>;
}

export class Bestiary {
  private readonly kept = new Map<number, BestiaryKept>();

  constructor(private readonly facts: AnimalFacts) {}

  /** Write one thing learned. It is a sight of the species too; an event goes out for each. */
  learn(host: SpawnHost, species: number, what: BestiaryWhat, tick: number, emit: (e: GameEvent) => void): void {
    if (!ofTheLand(this.facts, species) && !(what === 'seen' && isGreat(this.facts, species))) return;
    let entry = this.kept.get(species);
    const id = this.facts.idOf(species);
    if (entry === undefined) {
      entry = { seen: tick };
      this.kept.set(species, entry);
      const all = surfaceOf(host);
      // The surface kinds alone make it whole.
      const whole = all.includes(species) && all.every((s) => this.kept.has(s));
      emit({ type: 'BestiaryEntry', species: id, what: 'seen', ...(whole ? { whole } : {}) });
    }
    if (what === 'seen') return;
    if (what === 'given') {
      if (entry.given === true) return;
      entry.given = true;
    } else entry[what] = (entry[what] ?? 0) + 1;
    emit({ type: 'BestiaryEntry', species: id, what });
  }

  /**
   * The hour's look: every wild animal the map shows. While nothing is written, a new fortress or a save
   * from before the bestiary, it is worked out from what the game still holds: the animals here and in
   * cages by the day they came, the corpses, the nests and thefts told of, the vermin noticed.
   */
  look(host: SpawnHost, entities: EntityStore, map: Map3D, tick: number, past: BestiaryPast, emit: (e: GameEvent) => void): void {
    const first = !Array.from(this.kept.keys()).some((s) => ofTheLand(this.facts, s));
    const found = new Map<number, number>();
    const see = (species: number, at: number): void => {
      if (this.kept.has(species) || !ofTheLand(this.facts, species)) return;
      found.set(species, Math.max(0, Math.min(at, found.get(species) ?? at)));
    };
    for (const id of entities.with(C.Wild)) {
      const species = entities.get(id, C.Creature)?.species ?? 0;
      if (this.kept.has(species) || !shown(entities, map, id)) continue;
      see(species, first ? entities.get(id, C.Wild)?.arrivedTick ?? tick : tick);
    }
    if (first) {
      for (const id of entities.with(C.Corpse)) {
        const corpse = entities.get(id, C.Corpse);
        if (corpse !== undefined && corpse.dwarfName === null) see(corpse.species, corpse.diedTick);
      }
      for (const [id, day] of past.actedOnDay) see(this.facts.indexOf(id), day * TICKS_PER_DAY);
      for (const [id, season] of past.verminNoticed) see(this.facts.indexOf(id), (season - SEASONS_PER_YEAR) * DAYS_PER_SEASON * TICKS_PER_DAY);
    }
    for (const species of Array.from(found.keys()).sort((a, b) => a - b)) this.learn(host, species, 'seen', found.get(species) as number, emit);
  }

  /** The rows, by place, then by species. */
  rows(host: SpawnHost): BestiaryRow[] {
    const species = new Set<number>([...surfaceOf(host), ...cavernOf(host), ...this.kept.keys()]);
    return Array.from(species).sort((a, b) => a - b).map((s) => {
      const k = this.kept.get(s);
      return { species: this.facts.idOf(s), place: placeOf(this.facts, s), seen: k?.seen ?? null, killed: k?.killed ?? 0, caged: k?.caged ?? 0, tamed: k?.tamed ?? 0, given: k?.given === true };
    });
  }

  /** `[species id, entry]`, by id; omitted while nothing is written. */
  serialize(): { bestiary?: [string, BestiaryKept][] } {
    if (this.kept.size === 0) return {};
    return { bestiary: Array.from(this.kept, ([s, k]): [string, BestiaryKept] => [this.facts.idOf(s), { ...k }]).sort((a, b) => (a[0] < b[0] ? -1 : 1)) };
  }

  deserialize(state: { bestiary?: [string, BestiaryKept][] }): void {
    this.kept.clear();
    for (const [id, k] of state.bestiary ?? []) {
      const s = this.facts.indexOf(id);
      if (s > 0) this.kept.set(s, { ...k });
    }
  }
}

/** The map draws it: on a discovered tile or in a cage, no summons, and not hiding unspotted. */
function shown(entities: EntityStore, map: Map3D, id: EntityId): boolean {
  if (entities.has(id, C.Summoned)) return false;
  const hostile = entities.get(id, C.Hostile);
  if (hostile?.stealthed === true && hostile.spotted !== true) return false;
  if ((entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0) return true;
  const p = entities.get(id, C.Position);
  return p !== undefined && map.hasFlag(map.index(p.x, p.y, p.z), TileFlag.Discovered);
}
