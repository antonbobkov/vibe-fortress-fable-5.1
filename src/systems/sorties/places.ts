/**
 * Where the places are: `02-systems/27-sorties.md` § Places of a region. A place is a function of the
 * world's seed, its region and the content; nothing of it is in the world's record. All the drawn places
 * of a world are found at once, the first time any is asked for, as a name looks at the names about it.
 */

import { hash, hash64 } from '@core/noise';
import type { Registry } from '@core/registry';
import { RngStream } from '@core/rng';
import type { Civ } from '@core/types';
import { defaultFortressName } from '@systems/embark/party';
import { beastSchedule, beastsOf } from '@systems/threats/beast-schedule';
import { travelCosts, type RegionRecord, type RuinRecord, type WorldMap } from '@systems/worldgen';
import { FIRST_CAVE_GRAINS, FIRST_CAVE_TRAVEL, GIVEN_HOLD_PERIL, GIVEN_TRAVEL, LAIR_TRAVEL_LEAST, PLACE_WAVE_BUILT, SORTIE_REACH } from './constants';
import { placeKind, placeKinds, placeNames, type LiesRow, type PlaceKindRow } from './tables';

/** The kind the guarantee gives a hall that has none in reach. */
export const HOME_CAVE = 'beast_cave';
export const OLD_HALL = 'old_hall';
export const BARROWS = 'barrow_field';
export const LAIR = 'beast_lair';
export const HOLD = 'goblin_hold';
export const SETTLEMENT = 'settlement';
/** Great beasts that lie on a hilltop or in a thicket, not under rock (§ The fight, *The lair*). */
const UNDER_THE_SKY: ReadonlySet<string> = new Set(['hill_giant', 'iron_boar', 'roc', 'old_root']);
export const liesUnderTheSky = (beast = ''): boolean => UNDER_THE_SKY.has(beast);

/** A place as the world has it. */
export interface Place {
  readonly kind: string;
  readonly region: number;
  /** 0 to 999, drawn once: how large the place is among its kind, and which of its ways it has. */
  readonly grain: number;
  readonly name: string;
  /** A lair's great beast: a creature id. */
  readonly beast?: string;
  /** An old hall that was the player's own, of an earlier game in this world: when it ended. */
  readonly ended?: number;
}

/** A place in reach of a hall. */
export interface PlaceInReach extends Place {
  /** Land travel cost from the hall. */
  readonly travel: number;
  /** § The first cave: the one the hall is told of before any other place. */
  readonly first?: true;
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

/** The last hall of the player's that fell in a region; undefined for none. */
export const ruinOf = (world: Pick<WorldMap, 'ruins'>, region: number): RuinRecord | undefined => (world.ruins ?? []).filter((r) => r.regionId === region).pop();

/** § Places of a region, the fixed ones: what a kind's `trait` puts in a region, whatever is drawn there; the same for every hall. */
const fixedFound = new WeakMap<Registry, WeakMap<readonly RegionRecord[], readonly Place[]>>();

function byTrait(world: WorldMap, registry: Registry): readonly Place[] {
  let byWorld = fixedFound.get(registry);
  if (byWorld === undefined) fixedFound.set(registry, (byWorld = new WeakMap()));
  const known = byWorld.get(world.regions);
  if (known !== undefined) return known;
  const all = drawn(world, registry);
  // The drawn places keep the names they have: these take theirs after them.
  const names = all.names.copy();
  const halls: string[] = [];
  const out: Place[] = [];
  for (const kind of placeKinds(registry)) {
    const { trait } = kind.fixed;
    if (trait === undefined) continue;
    for (const region of world.regions) {
      if (!region.traits.includes(trait) || !bearsPlaces(world, region) || all.places.get(region.id)?.kind === kind.id) continue;
      const rng = new RngStream(hash(hash64(world.seed), 'worldgen.places.fixed', region.id, kind.id));
      const grain = rng.int(0, 999);
      const name = kind.id === OLD_HALL ? defaultFortressName(rng, registry, halls) : names.give(kind.id, region, rng);
      if (kind.id === OLD_HALL) halls.push(name);
      out.push({ kind: kind.id, region: region.id, grain, name });
    }
  }
  byWorld.set(world.regions, out);
  return out;
}

/** The halls the player lost in this world, under their own names, but for one on the hall's own ground. */
const ownHalls = (world: WorldMap): readonly Place[] => [...new Set((world.ruins ?? []).map((r) => r.regionId))].map((region) => {
  const ruin = ruinOf(world, region) as RuinRecord;
  return { kind: OLD_HALL, region, grain: new RngStream(hash(hash64(world.seed), 'worldgen.places.ruin', region, ruin.fortress)).int(0, 999), name: ruin.fortress, ended: ruin.endedTick };
});

interface Near { readonly region: RegionRecord; readonly travel: number }

/**
 * A lair for each great beast that the hall's region can send (18 § Great beasts), in the order of their rows: in the
 * nearest region it is at home in, with nothing else in it if there is such a one. A beast with no home in reach has none.
 */
function lairs(world: WorldMap, hall: number, near: readonly Near[], held: ReadonlySet<number>, registry: Registry): readonly PlaceInReach[] {
  const home = world.regions[hall] as RegionRecord;
  if (beastSchedule(registry, home.peril, home.traits) === null) return [];
  const taken = new Set(held);
  const lying = new Set<number>();
  return beastsOf(registry, home.biome, home.peril).flatMap((row) => {
    const fits = near.filter(({ region, travel }) => travel >= LAIR_TRAVEL_LEAST && row.biomes.includes(region.biome) && bearsPlaces(world, region));
    const spot = fits.find(({ region }) => !taken.has(region.id)) ?? fits.find(({ region }) => !lying.has(region.id));
    if (spot === undefined) return [];
    taken.add(spot.region.id);
    lying.add(spot.region.id);
    const name = `the ${registry.table<{ id: string; name: string }>('creatures').byId(row.species)?.name ?? row.species}'s lair`;
    return [{ kind: LAIR, region: spot.region.id, grain: 0, name, beast: row.species, travel: spot.travel }];
  });
}

/**
 * The places in reach of a hall, the nearest first and then by region id: the world's own (no hold nearer than a journey), the
 * lairs of the beasts it may see at its gate, a hold and a steading or grove where the world has none near enough
 * (`GIVEN_TRAVEL`), and the first cave: the nearest within `FIRST_CAVE_TRAVEL`, or where there is
 * none one more, in the nearest region of that way off that can hold one and holds nothing the hall may find. Where the
 * land has no room for it so near, it is the nearest cave there is. Its own region holds none.
 */
export function placesInReach(world: WorldMap, hall: number, registry: Registry, wave: number = PLACE_WAVE_BUILT): readonly PlaceInReach[] {
  const kinds = builtKinds(registry, wave);
  const all = drawn(world, registry);
  const near = Array.from(travelCosts(world, hall, SORTIE_REACH)).filter(([id]) => id !== hall).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const out: PlaceInReach[] = [];
  const own = ownHalls(world);
  // A hall of the player's own is all that is found in its region, the last that fell there.
  const fell = new Set(kinds.has(OLD_HALL) ? own.map((o) => o.region) : []);
  const fixed = [...byTrait(world, registry).filter((p) => !fell.has(p.region)), ...own].filter((p) => kinds.has(p.kind));
  for (const [id, travel] of near) {
    const place = all.places.get(id);
    if (place !== undefined && kinds.has(place.kind) && !fell.has(id) && !(place.kind === HOLD && travel < GIVEN_TRAVEL[0])) out.push({ ...place, travel });
    for (const p of fixed) if (p.region === id) out.push({ ...p, travel });
  }
  const regions = near.map(([id, travel]): Near => ({ region: world.regions[id] as RegionRecord, travel }));
  if (kinds.has(LAIR)) out.push(...lairs(world, hall, regions, new Set([...all.places.keys(), ...fixed.map((p) => p.region)]), registry));
  const names = all.names.copy();
  const [least, most] = FIRST_CAVE_TRAVEL;
  const caves = out.filter((p) => p.kind === HOME_CAVE);
  if (!caves.some((p) => p.travel <= most)) {
    const cave = placeKinds(registry).find((k) => k.id === HOME_CAVE) as PlaceKindRow;
    const free = regions.filter(({ region }) => bearsPlaces(world, region) && !all.places.has(region.id) && !fell.has(region.id));
    const near = free.filter(({ travel }) => travel >= least && travel <= most);
    const spot = near.find(({ region }) => kindLies(cave, region)) ?? near[0] ?? (caves.length > 0 ? undefined : free.find(({ region }) => kindLies(cave, region)) ?? free[0]);
    if (spot !== undefined) {
      const rng = new RngStream(hash(hash64(world.seed), 'worldgen.places.near', spot.region.id));
      const grain = rng.int(0, 999);
      const name = names.give(HOME_CAVE, spot.region, rng);
      out.push({ kind: HOME_CAVE, region: spot.region.id, grain, name, travel: spot.travel });
    }
  }
  // After all others, so that these two move none of them.
  const [soonest, farthest] = GIVEN_TRAVEL;
  for (const kind of [HOLD, SETTLEMENT]) {
    if (!kinds.has(kind) || (kind === HOLD && (world.regions[hall] as RegionRecord).peril < GIVEN_HOLD_PERIL) || out.some((p) => p.kind === kind && p.travel <= farthest)) continue;
    const held = new Set(out.map((p) => p.region));
    const free = regions.filter(({ region, travel }) => travel >= soonest && travel <= farthest && bearsPlaces(world, region) && !all.places.has(region.id) && !held.has(region.id));
    const fits = free.filter(({ region }) => kindLies(placeKind(registry, kind), region));
    const wild = kind === HOLD ? free.filter(({ region }) => region.peril >= GIVEN_HOLD_PERIL) : [];
    const from = [fits, wild, free].find((some) => some.length > 0) ?? [];
    if (from.length === 0) continue;
    const rng = new RngStream(hash(hash64(world.seed), 'worldgen.places.given', hall, kind));
    const { region, travel } = rng.pick(from);
    const grain = rng.int(0, 999);
    out.push({ kind, region: region.id, grain, name: names.give(kind, region, rng), travel });
  }
  out.sort((a, b) => a.travel - b.travel || a.region - b.region);
  const first = out.findIndex((p) => p.kind === HOME_CAVE);
  if (first >= 0) {
    const cave = out[first] as PlaceInReach;
    out[first] = { ...cave, grain: cave.grain % FIRST_CAVE_GRAINS, first: true };
  }
  return out;
}
