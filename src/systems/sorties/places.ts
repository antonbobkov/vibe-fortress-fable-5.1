/**
 * Where the places are: `02-systems/27-sorties.md` § Places of a region. A place is a function of the
 * world's seed, its region and the content; nothing of it is in the world's record. All the drawn places
 * of a world are found at once, the first time any is asked for, as a name looks at the names about it.
 */

import { hash, hash64 } from '@core/noise';
import type { Registry } from '@core/registry';
import { RngStream } from '@core/rng';
import type { Civ } from '@core/types';
import { travelCosts, type RegionRecord, type WorldMap } from '@systems/worldgen';
import { PLACE_WAVE_BUILT, SORTIE_REACH } from './constants';
import { placeKinds, placeNames, type LiesRow, type PlaceKindRow } from './tables';

/** The kind the guarantee gives a hall that has none in reach. */
export const HOME_CAVE = 'beast_cave';

/** A place as the world has it. */
export interface Place {
  readonly kind: string;
  readonly region: number;
  /** 0 to 999, drawn once: how large the place is among its kind, and which of its ways it has. */
  readonly grain: number;
  readonly name: string;
}

/** A place in reach of a hall. */
export interface PlaceInReach extends Place {
  /** Land travel cost from the hall. */
  readonly travel: number;
}

/** What a place is called in the state and the events: a region has at most one of a kind. */
export const placeKey = (place: Pick<Place, 'kind' | 'region'>): string => `${place.kind}:${place.region}`;

const HOMELESS: ReadonlySet<string> = new Set(['ocean', 'glacier']);

/** Whether any place may lie in a region: land that can be embarked on, and no people's home. */
function bearsPlaces(world: WorldMap, region: RegionRecord): boolean {
  return !HOMELESS.has(region.biome) && !Object.values(world.civHomes).includes(region.id);
}

function liesHere(row: LiesRow, region: RegionRecord): boolean {
  if (row.volcano === true && !region.volcano) return false;
  if (row.river === true && region.river === null) return false;
  if (row.deepness !== undefined && region.deepness < row.deepness) return false;
  if (row.peril !== undefined && region.peril < row.peril) return false;
  if (row.biomes !== undefined && !row.biomes.includes(region.biome)) return false;
  if (row.people !== undefined && row.travel !== undefined) {
    const far = region.civDistance[row.people];
    if (far < row.travel[0] || far > row.travel[1]) return false;
  }
  return true;
}

/** Whether a drawn kind may lie in a region (`places.md` § Where they lie). */
export const kindLies = (kind: PlaceKindRow, region: RegionRecord): boolean => kind.lies.some((row) => liesHere(row, region));

/** The people of a settlement: the nearer of the two, the Hillfolk on a tie. */
export const settledBy = (region: Pick<RegionRecord, 'civDistance'>): Civ => (region.civDistance.wildwood < region.civDistance.hillfolk ? 'wildwood' : 'hillfolk');

/** Of two places nearer than this (the larger of the steps east and south), no two bear one name. */
const NAME_APART = 2 * SORTIE_REACH;

/** The names given so far, with the regions that bear them. */
class Names {
  private readonly given = new Map<string, number[]>();

  constructor(private readonly world: WorldMap, private readonly registry: Registry) {}

  copy(): Names {
    const out = new Names(this.world, this.registry);
    for (const [name, at] of Array.from(this.given)) out.given.set(name, [...at]);
    return out;
  }

  /** The drawn name, or the next one free: the second word goes on first, then the first word. */
  give(kind: string, region: RegionRecord, rng: RngStream): string {
    const table = placeNames(this.registry);
    const people = kind === 'settlement' ? settledBy(region) : undefined;
    const form = table.forms.find((f) => f.kinds.includes(kind) && f.people === people);
    if (form === undefined) throw new Error(`27 sorties: no names for "${kind}"`);
    const firsts = form.first ?? table.first;
    const all = firsts.length * form.second.length;
    const drawn = rng.int(0, firsts.length - 1) * form.second.length + rng.int(0, form.second.length - 1);
    let name = '';
    for (let step = 0; step < all; step += 1) {
      const at = (drawn + step) % all;
      name = form.form
        .replace('{first}', firsts[Math.floor(at / form.second.length)] as string)
        .replace('{second}', form.second[at % form.second.length] as string);
      if (!(this.given.get(name) ?? []).some((other) => this.near(other, region.id))) break;
    }
    const at = this.given.get(name);
    if (at === undefined) this.given.set(name, [region.id]);
    else at.push(region.id);
    return name;
  }

  private near(a: number, b: number): boolean {
    const { size } = this.world;
    return Math.max(Math.abs((a % size) - (b % size)), Math.abs(Math.floor(a / size) - Math.floor(b / size))) <= NAME_APART;
  }
}

interface Drawn {
  /** By region id, ascending; every wave's kinds. */
  readonly places: ReadonlyMap<number, Place>;
  readonly names: Names;
}

/** A world is immutable but for its ruins, and the draw reads none, so what is found stays true. */
const found = new WeakMap<Registry, WeakMap<readonly RegionRecord[], Drawn>>();

function drawn(world: WorldMap, registry: Registry): Drawn {
  let byWorld = found.get(registry);
  if (byWorld === undefined) found.set(registry, (byWorld = new WeakMap()));
  const known = byWorld.get(world.regions);
  if (known !== undefined) return known;
  const seed = hash64(world.seed);
  const kinds = placeKinds(registry).filter((k) => k.permille > 0);
  const names = new Names(world, registry);
  const places = new Map<number, Place>();
  for (const region of world.regions) {
    if (!bearsPlaces(world, region)) continue;
    const rng = new RngStream(hash(seed, 'worldgen.places', region.id));
    // One roll for whether and which: each kind that may lie here has its own stretch of the thousand.
    let roll = rng.int(1, 1000);
    const kind = kinds.filter((k) => kindLies(k, region)).find((k) => (roll -= k.permille) <= 0);
    if (kind === undefined) continue;
    const grain = rng.int(0, 999);
    places.set(region.id, { kind: kind.id, region: region.id, grain, name: names.give(kind.id, region, rng) });
  }
  const out = { places, names };
  byWorld.set(world.regions, out);
  return out;
}

/** Every drawn place of a world in region order, those of the waves to come too. */
export const drawnPlaces = (world: WorldMap, registry: Registry): readonly Place[] => Array.from(drawn(world, registry).places.values());

/** Which kinds a hall may find: those whose wave is built. */
export const builtKinds = (registry: Registry, wave: number = PLACE_WAVE_BUILT): ReadonlySet<string> =>
  new Set(placeKinds(registry).filter((k) => k.wave <= wave).map((k) => k.id));

/**
 * The places in reach of a hall, the nearest first and then by region id: the world's own, and where
 * none of them is a beast cave, one more, in the nearest region that can hold one and holds nothing the
 * hall may find. Its own region holds none.
 */
export function placesInReach(world: WorldMap, hall: number, registry: Registry, wave: number = PLACE_WAVE_BUILT): readonly PlaceInReach[] {
  const kinds = builtKinds(registry, wave);
  const all = drawn(world, registry);
  const near = Array.from(travelCosts(world, hall, SORTIE_REACH)).filter(([id]) => id !== hall).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const out: PlaceInReach[] = [];
  for (const [id, travel] of near) {
    const place = all.places.get(id);
    if (place !== undefined && kinds.has(place.kind)) out.push({ ...place, travel });
  }
  if (!out.some((p) => p.kind === HOME_CAVE)) {
    const cave = placeKinds(registry).find((k) => k.id === HOME_CAVE) as PlaceKindRow;
    const free = near.map(([id, travel]) => ({ region: world.regions[id] as RegionRecord, travel })).filter(({ region }) => bearsPlaces(world, region) && !all.places.has(region.id));
    const spot = free.find(({ region }) => kindLies(cave, region)) ?? free[0];
    if (spot !== undefined) {
      const rng = new RngStream(hash(hash64(world.seed), 'worldgen.places.near', spot.region.id));
      const grain = rng.int(0, 999);
      const name = all.names.copy().give(HOME_CAVE, spot.region, rng);
      out.push({ kind: HOME_CAVE, region: spot.region.id, grain, name, travel: spot.travel });
      out.sort((a, b) => a.travel - b.travel || a.region - b.region);
    }
  }
  return out;
}
