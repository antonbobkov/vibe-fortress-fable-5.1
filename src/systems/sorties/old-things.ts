/**
 * What the dead left: the worn arms of an old hall and what it had with a name, what of a hall of the player's own is
 * still there, and what lies in the mounds of a barrow field (`02-systems/27-sorties.md` § What a place holds).
 */

import { hash, hash64 } from '@core/noise';
import type { KeptArtifact } from '@core/artifacts';
import { OLDER_THAN_THE_HALL } from '@core/artifacts';
import type { Registry } from '@core/registry';
import { RngStream } from '@core/rng';
import { artifactFacts } from '@systems/items/artifacts';
import { artifactValue, isCraftCategory, itemValue, weightUnits } from '@systems/items/value';
import { BARROW_ARMOR, BARROW_ARMS_METAL, barrowWeapons } from '@systems/terrain/generate/barrows';
import { CAPTAIN_FROM, captainDesign } from '@systems/threats/captain-art';
import { CAPTAIN_QUALITY } from '@systems/threats/gear';
import type { RuinRecord, WorldMap } from '@systems/worldgen';
import { GRAVE_QUALITY, GRAVE_RINGS, OLD_ART_BUDGET, OWN_ART_MOST, OWN_THINGS_KINDS, OWN_THINGS_LEAST, OWN_THINGS_WORTH, WORN_ARMS, WORN_METALS, WORN_QUALITY } from './constants';
import type { HeldGood } from './holds';
import type { Place } from './places';

const VAULT = 'vault';

interface ItemRow { readonly id: string; readonly mult: number; readonly weight: string; readonly category: string; readonly quality?: boolean }

/** What one of a thing is worth, by its quality too. */
export function thingWorth(registry: Registry, good: string, material: string | undefined, quality = 1): number {
  const row = registry.table<ItemRow>('items').byId(good);
  const value = registry.table<{ id: string; value: number }>('materials').byId(material ?? '')?.value ?? 1;
  return row === undefined ? 0 : itemValue(value, row.mult, quality, row.quality === true, 1, 0, isCraftCategory(row.category));
}

/** What an artifact is worth: 13 § Value. */
export function artWorth(registry: Registry, { design, quality }: Pick<KeptArtifact, 'design' | 'quality'>): number {
  const row = registry.table<ItemRow>('items').byId(design.type);
  const value = registry.table<{ id: string; value: number }>('materials').byId(design.material)?.value ?? 1;
  const facts = artifactFacts(registry);
  return row === undefined ? 0 : artifactValue(value, row.mult, quality, row.quality === true, facts.traitPoints(facts.artOf(design, 'vault', 0)));
}

const stream = (world: Pick<WorldMap, 'seed'>, place: Pick<Place, 'kind' | 'region'>, what: string): RngStream =>
  new RngStream(hash(hash64(world.seed), `places.holds.${what}`, place.region, place.kind));

/** `n` arms from the bones of an old hall, rusted through its years, each lot by what it is. */
export function wornArms(world: WorldMap, place: Pick<Place, 'kind' | 'region'>, n: number, on: string): HeldGood[] {
  const rng = stream(world, place, 'arms');
  const out: { what: 'item'; good: string; material: string; count: number; on: string; quality: number }[] = [];
  for (let k = 0; k < n; k += 1) {
    const [good, material] = [rng.pick(WORN_ARMS), rng.pick(WORN_METALS)];
    const same = out.find((g) => g.good === good && g.material === material);
    if (same === undefined) out.push({ what: 'item', good, material, count: 1, on, quality: WORN_QUALITY });
    else same.count += 1;
  }
  return out;
}

const artGood = (art: KeptArtifact, on: string): HeldGood => ({ what: 'artifact', good: art.design.type, material: art.design.material, count: 1, on, quality: art.quality, art });

/** The one thing with a name that an old hall may have in its vault: as a sealed vault's (13 § Artifacts). */
export function oldArtifact(world: WorldMap, place: Pick<Place, 'kind' | 'region'> & { readonly name?: string }, on: string, registry: Registry): HeldGood[] {
  const rng = stream(world, place, 'artifact');
  const facts = artifactFacts(registry);
  const source = facts.source(VAULT);
  const quality = rng.pick(source.quality);
  const design = facts.design({ ...source, budget: rng.int(1, OLD_ART_BUDGET) }, rng);
  if (design === null) return [];
  const gems = facts.channelGems(design.type, design.traits);
  return [artGood({ design, quality, road: 'vault', fromTick: OLDER_THAN_THE_HALL, ...(place.name === undefined ? {} : { from: place.name }), ...(gems.length === 0 ? {} : { stone: rng.pick(gems) }) }, on)];
}

/** The one thing with a name that the captain of a hold may have in his hands or on: as a captain's who comes to the hall (18 § Artifacts in captains' hands). */
export function captainThing(world: WorldMap, place: Pick<Place, 'kind' | 'region'>, on: string, registry: Registry, tier: number, again: number): HeldGood[] {
  const design = captainDesign(registry, tier, tier, stream(world, place, again === 0 ? 'artifact' : `artifact.${again}`));
  return design === null ? [] : [artGood({ design, quality: CAPTAIN_QUALITY, road: 'captain', fromTick: OLDER_THAN_THE_HALL, from: CAPTAIN_FROM }, on)];
}

/** What is in each of `n` mounds: a weapon or a piece of armour of bronze, and a ring. */
export function graveGoods(world: WorldMap, place: Pick<Place, 'kind' | 'region'>, n: number, on: string, registry: Registry): HeldGood[] {
  const rng = stream(world, place, 'grave');
  const arms = [...barrowWeapons(registry), ...BARROW_ARMOR];
  return Array.from({ length: n }, (_, grave): HeldGood[] => [
    { what: 'grave', good: rng.pick(arms), material: BARROW_ARMS_METAL, count: 1, on, quality: GRAVE_QUALITY, grave },
    { what: 'grave', good: 'ring', material: rng.pick(GRAVE_RINGS), count: 1, on, quality: GRAVE_QUALITY, grave },
  ]).flat();
}

/**
 * What lay in a hall of the player's own when it fell, as much as is worth a walk: its things with a name, and of the rest the
 * dearest for their weight, a few of a kind. None is of deepsilver or of what only the deep has: the rows say how much of those there is.
 */
export function ownThings(ruin: RuinRecord, on: string, registry: Registry): HeldGood[] {
  const items = registry.table<ItemRow>('items');
  const materials = registry.table<{ id: string; class?: string }>('materials');
  const art = ruin.items.flatMap((i) => (i.art === undefined || !items.has(i.type) || !materials.has(i.material) ? [] : [{ design: i.art.design, quality: i.quality, road: i.art.road, fromTick: OLDER_THAN_THE_HALL, from: ruin.fortress }]))
    .sort((a, b) => artWorth(registry, b) - artWorth(registry, a) || (a.design.name < b.design.name ? -1 : 1)).slice(0, OWN_ART_MOST);
  const lots: { good: string; material: string; quality: number; count: number; worth: number }[] = [];
  for (const i of ruin.items) {
    const row = items.byId(i.type);
    if (i.art !== undefined || row === undefined || !materials.has(i.material) || row.weight === 'heavy' || !KEPT.some((c) => row.category.startsWith(c)) || RARE.has(i.material)) continue;
    const same = lots.find((l) => l.good === i.type && l.material === i.material && l.quality === i.quality);
    if (same === undefined) lots.push({ good: i.type, material: i.material, quality: i.quality, count: i.count, worth: thingWorth(registry, i.type, i.material, i.quality) });
    else same.count += i.count;
  }
  const by = (l: (typeof lots)[number]): number => l.worth / weightUnits(items.byId(l.good)?.weight ?? 'light');
  let left = OWN_THINGS_WORTH;
  const things: HeldGood[] = [];
  for (const l of lots.sort((a, b) => by(b) - by(a) || (a.good < b.good ? -1 : 1))) {
    if (things.length >= OWN_THINGS_KINDS || l.worth < OWN_THINGS_LEAST) break;
    const count = Math.min(l.count, Math.floor(left / l.worth));
    if (count <= 0) continue;
    left -= count * l.worth;
    things.push({ what: 'item', good: l.good, material: l.material, count, on, ...(l.quality === 1 ? {} : { quality: l.quality }) });
  }
  return [...art.map((a) => artGood(a, on)), ...things];
}

/** What lasts under a hill: arms, crafts, gems and metal. */
const KEPT: readonly string[] = ['weapon/', 'armor/', 'craft/', 'stone/gem_cut', 'bar/metal', 'tool/'];
const RARE: ReadonlySet<string> = new Set(['deepsilver', 'star_steel', 'hollow_ichor']);
