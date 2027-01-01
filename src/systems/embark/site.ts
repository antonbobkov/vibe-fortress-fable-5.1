/**
 * The site summary of the world map: `02-systems/02-embark-and-loadout.md` § Site summary;
 * `04-implementation/ui-screens/menus-and-world.md` § World map.
 *
 * Everything here is read from the region's `LocalMapSpec` and the content tables that 03 local
 * map generation reads, through the generator's own helpers, so the summary says what the local
 * map will have. Counts and ores are estimates: generation rolls them, and the screen says so.
 */

import { DEEPSILVER_Z_MAX, LOCAL_MAP_H, LOCAL_MAP_W, MAGMA_SEA_TOP_Z } from '@core/constants';
import { SEASON_NAMES } from '@core/calendar';
import { FIXED_SCALE, type Fixed } from '@core/fixed';
import type { Registry } from '@core/registry';
import type { Edge } from '@core/types';
import { FROSTMARROW_YAK, FROSTMARROW_YAK_WEIGHT, SERENE_VALE_BANNED } from '@systems/animals/constants';
import { FREEZE_C } from '@systems/fluids/constants';
import { regionFauna } from '@systems/worldgen';
import { baseSurfaceZ, RELIEF_AMPLITUDE } from '@systems/terrain/generate/height';
import { BASEMENT, GLASSLANDS_FIRST_LAYER, specSoilDepth } from '@systems/terrain/generate/layers';
import { expectedOreCount } from '@systems/terrain/generate/minerals';
import { carvesLake, carvesRiver } from '@systems/terrain/generate/rivers';
import { marshBiome } from '@systems/terrain/generate/marsh';
import { seaEdgesOfSpec } from '@systems/terrain/generate/coast';
import { goesForDwarves, type SpeciesRow } from '@systems/animals/facts';
import { habitOf } from '@systems/animals/habits';
import { SEA_BAND, SEA_BEACH } from '@systems/terrain/constants';
import { surfaceTreeDensity } from '@systems/terrain/generate/vegetation';
import { SPRING, SUMMER, WINTER, allowed, seasonBase, surfaceTemp, temperSpread, type Climate } from '@systems/weather/transitions';
import { COLD_INJURY_C, SNOW_OVERRIDE } from '@systems/materials/constants';
import { DAY_CURVE_C } from '@systems/weather/constants';
import { siteSignature, siteSoilMaterials, type SiteSignature } from './signatures';
import type { LocalMapSpec } from './spec';

/** A site has few trees when about fewer than this many stand on it (`hint_dry_land`): a desert has some forty, a tundra eighty, a steppe two hundred. */
const FEW_TREES = 100;

export type TemperatureBand = 'frozen' | 'cold' | 'temperate' | 'warm' | 'hot';

/** What a site has and lacks. Ids are content ids; the screen names them. */
export interface SiteSummary {
  /** Surface soil: its depth in levels and its materials, most common first; null for none. */
  readonly soil: { readonly depth: number; readonly materials: readonly string[] } | null;
  /** With no soil, what the ground is: the biome's bare `rock`, or `glasslands` `obsidian`. */
  readonly ground: 'soil' | 'rock' | 'obsidian';
  /** Trees on the surface: the expected count and the species, most common first; null for none. */
  readonly trees: { readonly estimate: number; readonly species: readonly string[] } | null;
  /** Wild shrubs: the expected count and the species, most common first; null for none. */
  readonly shrubs: { readonly estimate: number; readonly species: readonly string[] } | null;
  /** Grass on the open soil, for grazing. */
  readonly grass: boolean;
  readonly water: {
    /** The river the local map carves, or null. */
    readonly river: { readonly class: string; readonly inflow: readonly Edge[]; readonly outflow: Edge | null } | null;
    readonly lake: boolean;
    /** A `black_mere` map's second lake (03 stage 2d). */
    readonly mere: boolean;
    /** A wetland's shallow marsh pools (03 stage 2b). */
    readonly marsh: boolean;
    /** The edges the sea lies along (03 stage 2c), in the order north, east, south, west; empty inland. */
    readonly sea: readonly Edge[];
    /** `gemsprings` warm springs (they lie on soil, and never freeze). */
    readonly springs: boolean;
    /** The winter's mean is below the freezing point: the river, lake or sea likely freezes. */
    readonly freezes: boolean;
  };
  /** The geology class and its rock layers, top down. */
  readonly stone: { readonly geology: string; readonly layers: readonly string[] };
  /** Ores of at least one expected vein or cluster in a layer the map reaches, most first. */
  readonly ores: readonly string[];
  /** The wealth gives deepsilver veins by the Sea of Fire. */
  readonly deepsilver: boolean;
  /** About how many levels below the surface deepsilver lies: the base surface less `DEEPSILVER_Z_MAX` (03 stage 7). */
  readonly deepsilverDepth: number;
  readonly climate: {
    readonly band: TemperatureBand;
    readonly meanC: number;
    readonly summerC: number;
    readonly winterC: number;
    /** The mean of a summer's day is over what every crop a dwarf can sow in the open in summer stands (07 § Growth), so none of them grows. */
    readonly summerTooHot: boolean;
    /** `frostmarrow`: spring and autumn take winter's values. */
    readonly longWinter: boolean;
    /**
     * Frostbite: the first season from the arrival's (spring … winter) whose coldest night, a snowy
     * night on snow cover or a cold snap where the site has them, is below 17's `COLD_INJURY_C`
     * (`limitC`), and that night's temperature; `arrival` when it is the arrival's season. Null
     * when no season's is.
     */
    readonly frostbite: { readonly season: number; readonly nightC: number; readonly limitC: number; readonly arrival: boolean } | null;
  };
  /**
   * Surface wildlife, most common first: those told as a danger (08 § Registrations), the aggressive species, then
   * the territorial; the rest, the herds that live here all year among them; and the herds that only pass through,
   * with the seasons they do it in.
   */
  readonly wildlife: { readonly dangerous: readonly string[]; readonly other: readonly string[]; readonly passing: readonly { readonly species: string; readonly seasons: readonly number[] }[] };
  /** The missing essentials, in this order. */
  readonly lacks: readonly ('soil' | 'trees' | 'water')[];
  /** What the site has and lacks (§ What a site has and lacks): the rows after Bats. */
  readonly signature: SiteSignature;
}

interface BiomeRow {
  readonly id: string;
  readonly referenceTempC: number;
  readonly seasonTemp: readonly number[];
  readonly soil: readonly { readonly material: string; readonly weight: number }[];
  readonly treeDensity: Fixed;
  readonly shrubDensity: Fixed;
  readonly surface?: { readonly grassTints: readonly string[] };
}

interface PlantRow {
  readonly id: string;
  readonly kind: string;
  readonly seasons?: readonly number[];
  readonly maxC?: number;
  readonly tags?: readonly string[];
  readonly biomes?: readonly { readonly biome: string; readonly weight: number }[];
  readonly convert?: {
    readonly tiles: readonly { readonly tile: string; readonly permille: number }[];
    readonly any?: boolean;
    readonly biomes?: readonly { readonly biome: string; readonly times?: number; readonly permille?: number }[];
  };
}

interface CreatureRow extends Pick<SpeciesRow, 'temper' | 'diet' | 'movementClass'> {
  readonly id: string;
  readonly factionDefault: string;
  readonly flags?: { readonly fauna?: boolean };
  readonly biomes?: readonly { readonly biome: string; readonly weight: number }[];
  readonly herd?: { readonly biomes: readonly { readonly biome: string; readonly weight: number }[]; readonly season?: readonly number[] };
  readonly cavern?: unknown;
  readonly habit?: string;
}

interface MineralRow {
  readonly id: string;
  /** `ore`, or `bone` for a fossil, which the summary does not list as an ore. */
  readonly class?: string;
  readonly hosts: readonly string[];
  readonly count: number;
  readonly deepsilver?: boolean;
  readonly tags?: readonly string[];
}

interface TemplateRow {
  readonly id: string;
  readonly layers: readonly { readonly material: string; readonly min: number; readonly max: number }[];
}

interface WealthRow {
  readonly wealth: number;
  readonly ore: Fixed;
  readonly deepsilverVeins: number;
}

/**
 * The coldest hour of a season's nights at the site (02 § Site summary, Frostbite): its coldest hour
 * of the day under snow, on a tile with snow cover (05's `SNOW_OVERRIDE`), or under a cold snap where
 * the season and temper allow one and `serene_vale` does not remove it, whichever is colder.
 */
export function coldestNightC(season: number, climate: Climate): number {
  const coldestHour = DAY_CURVE_C.indexOf(Math.min(...DAY_CURVE_C));
  const snow = surfaceTemp(season, coldestHour, 'snow', climate) - SNOW_OVERRIDE * 5;
  const snap = allowed('cold_snap', season, climate) && !climate.traits.includes('serene_vale')
    ? surfaceTemp(season, coldestHour, 'cold_snap', climate) : snow;
  return Math.min(snow, snap);
}

/** 06: the site's climate, the season's base plus the temper spread, as the weather system computes it. */
function siteClimate(spec: LocalMapSpec, biome: BiomeRow): Climate {
  return {
    seasonTemp: biome.seasonTemp,
    referenceTempC: biome.referenceTempC,
    tempC: spec.tempC ?? biome.referenceTempC,
    temper: spec.temper,
    traits: spec.traits,
  };
}

/**
 * 02 § Site summary, Frostbite: the first season, from the spring of the arrival (`START_SEASON`) on,
 * whose coldest night falls below `COLD_INJURY_C`; null when none does.
 */
function frostbiteOf(climate: Climate): SiteSummary['climate']['frostbite'] {
  for (let season = SPRING; season <= WINTER; season += 1) {
    const nightC = coldestNightC(season, climate);
    if (nightC < COLD_INJURY_C) return { season, nightC, limitC: COLD_INJURY_C, arrival: season === SPRING };
  }
  return null;
}

/**
 * The site's frostbite (02 § Site summary) without the rest of its summary: the world map asks it of
 * many regions when it places its cursor (`ui-screens/menus-and-world.md` § World map).
 */
export function siteFrostbite(spec: LocalMapSpec, registry: Registry): SiteSummary['climate']['frostbite'] {
  const biome = registry.table<BiomeRow>('biomes').byId(spec.biome);
  if (biome === undefined) throw new RangeError(`siteFrostbite: unknown biome ${spec.biome}`);
  return frostbiteOf(siteClimate(spec, biome));
}

/** Whether a season's mean is over the most that each crop of the open field sown in that season stands; a crop of ash soil alone (wyrmtongue) is no field's. */
function tooHotForCrops(registry: Registry, season: number, meanC: number): boolean {
  const plants = registry.table<PlantRow>('plants');
  return plants.ids().every((id) => {
    const p = plants.byId(id) as PlantRow;
    return p.kind !== 'crop' || p.seasons?.includes(season) !== true || p.tags?.includes('ash') === true || meanC > (p.maxC ?? Infinity);
  });
}

/** The land's tiles of a site's surface. 03 stage 2c: the sea and its bare shore take a band off each edge they lie along. */
function landTiles(spec: LocalMapSpec): number {
  const coast = seaEdgesOfSpec(spec);
  const across = (a: Edge, b: Edge): number => (coast.includes(a) ? SEA_BAND + SEA_BEACH : 0) + (coast.includes(b) ? SEA_BAND + SEA_BEACH : 0);
  return Math.max(0, LOCAL_MAP_W - across('w', 'e')) * Math.max(0, LOCAL_MAP_H - across('n', 's'));
}

/** Whether few trees grow on a site: none, or about fewer than `FEW_TREES` (the summary's estimate). */
export function siteFewTrees(spec: LocalMapSpec, registry: Registry): boolean {
  const biome = registry.table<BiomeRow>('biomes').byId(spec.biome);
  if (biome === undefined) return false;
  const e = essentialsOf(spec, registry, biome);
  return e.treeSpecies.length === 0 || Math.round((e.treeDensity * landTiles(spec)) / FIXED_SCALE) < FEW_TREES;
}

/** `01` § Biomes, the temperature bands. */
export function temperatureBandOf(tempC: number): TemperatureBand {
  if (tempC < -5) return 'frozen';
  if (tempC < 5) return 'cold';
  if (tempC < 18) return 'temperate';
  if (tempC <= 26) return 'warm';
  return 'hot';
}

/** Ids by weight, heaviest first, ties by id. */
function byWeight(rows: readonly (readonly [string, number])[]): string[] {
  return [...rows].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map((r) => r[0]);
}

function weightIn(rows: readonly { readonly biome: string; readonly weight: number }[] | undefined, biome: string): number {
  return rows?.find((b) => b.biome === biome)?.weight ?? 0;
}

/** The species of a plant kind in a biome, by weight. */
function plantsOf(registry: Registry, kind: string, biome: string): string[] {
  const plants = registry.table<PlantRow>('plants');
  const rows: [string, number][] = [];
  for (const id of plants.ids()) {
    const p = plants.byId(id) as PlantRow;
    const w = p.kind === kind ? weightIn(p.biomes, biome) : 0;
    if (w > 0) rows.push([id, w]);
  }
  return byWeight(rows);
}

/** A conversion row that applies to a site: its plant, kind and per-tile permille there. */
interface Conversion {
  readonly id: string;
  readonly kind: string;
  readonly tiles: readonly { readonly tile: string; readonly permille: number }[];
}

/**
 * The conversions of 03 (end of stage 10) that may place a plant here (`plants.md` § Conversions): a
 * row that names the biome, or an every-region row whose tiles lie by surface water when the site
 * has a river or a lake. A row on `ash_soil` alone never applies: no surface the conversions see is ash (a `starfall` crater comes after them).
 */
function conversionsOf(registry: Registry, biome: string, wet: boolean): Conversion[] {
  const plants = registry.table<PlantRow>('plants');
  const out: Conversion[] = [];
  for (const id of plants.ids()) {
    const p = plants.byId(id) as PlantRow;
    const conv = p.convert;
    if (conv === undefined) continue;
    const entry = conv.biomes?.find((b) => b.biome === biome);
    const byWater = conv.any === true && wet && conv.tiles.some((t) => t.tile === 'near_water' || t.tile === 'shallow');
    if (entry === undefined && !byWater) continue;
    const times = entry?.times ?? 1;
    out.push({ id, kind: p.kind, tiles: conv.tiles.map((t) => ({ tile: t.tile, permille: (entry?.permille ?? t.permille) * times })) });
  }
  return out;
}

/**
 * The shrubs the conversions add on open ground, as an estimate: each row's permille of the soil
 * floors left bare of trees and shrubs (`grass`, `dry_soil`, and `sand` by its share of the soil),
 * and of every surface tile when the ground is bare rock (`rock`). A shrub or tree turned is no new
 * plant, and the tiles by the water are too few to count.
 */
function convertedShrubs(conversions: readonly Conversion[], bareSoil: number, rock: number, sandShare: number): number {
  let n = 0;
  for (const c of conversions) {
    if (c.kind !== 'shrub') continue;
    for (const t of c.tiles) {
      const area = t.tile === 'grass' || t.tile === 'dry_soil' ? bareSoil : t.tile === 'sand' ? (bareSoil * sandShare) / FIXED_SCALE : t.tile === 'rock' ? rock : 0;
      n += (area * t.permille) / FIXED_SCALE;
    }
  }
  return Math.round(n);
}

/**
 * The rock materials the map is sure to reach: the layers of the rolled stack (`glasslands`
 * basalt first, the template, then the basement pairs) whose deepest possible top lies above the
 * lowest rock level under the lowest possible surface.
 */
function reachedLayers(registry: Registry, spec: LocalMapSpec, soil: number): string[] {
  const template = registry.table<TemplateRow>('geologyTemplates').byId(spec.geology);
  const layers: { material: string; max: number }[] = [];
  if (spec.traits.includes('glasslands')) layers.push({ material: GLASSLANDS_FIRST_LAYER.material, max: GLASSLANDS_FIRST_LAYER.max });
  for (const l of template?.layers ?? []) layers.push({ material: l.material, max: l.max });
  const lowestSurface = baseSurfaceZ(spec.elevation) - (RELIEF_AMPLITUDE[spec.relief] ?? 0);
  // Rock runs from below the soil down to MAGMA_SEA_TOP_Z + 2; undulation shifts a layer by 1.
  const reach = lowestSurface - soil - (MAGMA_SEA_TOP_Z + 2) - 1;
  const out: string[] = [];
  let top = 0;
  for (let k = 0; top < reach; k += 1) {
    const layer = k < layers.length ? (layers[k] as { material: string; max: number }) : (BASEMENT[(k - layers.length) % BASEMENT.length] as { material: string; max: number });
    if (!out.includes(layer.material)) out.push(layer.material);
    top += layer.max;
  }
  return out;
}

/**
 * The three essentials of a site (02 § What a site has and lacks): its surface soil (03 stage 3),
 * its trees (stage 9: only on soil) and its surface water (stage 2's river and lake, stage 2b's marsh,
 * stage 2c's sea, stage 2d's black mere, stage 10's `gemsprings` springs, which lie on soil).
 */
interface Essentials {
  readonly materials: string[];
  readonly river: boolean;
  readonly lake: boolean;
  readonly mere: boolean;
  readonly marsh: boolean;
  readonly sea: readonly Edge[];
  readonly springs: boolean;
  readonly treeDensity: Fixed;
  /** The tree species, the biome's by weight and then the riverbank's by a river; empty with no trees. */
  readonly treeSpecies: string[];
}

function essentialsOf(spec: LocalMapSpec, registry: Registry, biome: BiomeRow): Essentials {
  const materials = siteSoilMaterials(spec, registry);
  const hasSoil = materials.length > 0;
  const river = carvesRiver(spec);
  const treeDensity = surfaceTreeDensity(spec.traits, biome);
  const treeSpecies = hasSoil && treeDensity > 0 ? plantsOf(registry, 'tree', spec.biome) : [];
  if (hasSoil && treeDensity > 0 && river) for (const id of plantsOf(registry, 'tree', 'riverbank')) if (!treeSpecies.includes(id)) treeSpecies.push(id);
  return { materials, river, lake: carvesLake(spec), mere: spec.traits.includes('black_mere'), marsh: marshBiome(spec.biome), sea: seaEdgesOfSpec(spec), springs: hasSoil && spec.traits.includes('gemsprings'), treeDensity, treeSpecies };
}

/** The woods a site's trees are felled into: those of its surface, and those of its caverns. */
export interface SiteWoods { readonly surface: ReadonlySet<string>; readonly caverns: ReadonlySet<string> }

const woodsKept = new WeakMap<LocalMapSpec, SiteWoods>();

/**
 * The woods whose trees may stand on a site, from its spec alone (no tile is read, so it tells nothing
 * unseen): the biome's and the riverbank's trees, the trees a conversion makes of them (`ironwood`), and
 * the caverns' fungus trees. A tree of any other wood never stands or grows there.
 */
export function siteWoods(spec: LocalMapSpec, registry: Registry): SiteWoods {
  const known = woodsKept.get(spec);
  if (known !== undefined) return known;
  const plants = registry.table<PlantRow & { readonly yieldMaterial?: string }>('plants');
  const biome = registry.table<BiomeRow>('biomes').byId(spec.biome);
  const e = biome === undefined ? undefined : essentialsOf(spec, registry, biome);
  const standing = e?.treeSpecies ?? [];
  const turned = e === undefined || standing.length === 0 ? []
    : conversionsOf(registry, spec.biome, e.river || e.lake).filter((c) => c.kind === 'tree' && c.tiles.some((t) => t.tile === 'tree' && t.permille > 0)).map((c) => c.id);
  const wood = (id: string): string => plants.byId(id)?.yieldMaterial ?? id;
  const woods: SiteWoods = {
    surface: new Set([...standing, ...turned].map(wood)),
    caverns: new Set(plants.ids().filter((id) => plants.byId(id)?.kind === 'fungus_tree').map(wood)),
  };
  woodsKept.set(spec, woods);
  return woods;
}

/** The missing essentials of a site, in the summary's order. */
function lacksOf(e: Essentials, spec: LocalMapSpec): SiteSummary['lacks'] {
  const lacks: ('soil' | 'trees' | 'water')[] = [];
  if (e.materials.length === 0) lacks.push('soil');
  if (e.treeSpecies.length === 0) lacks.push('trees');
  if (!(e.river && spec.river !== null) && !e.lake && !e.mere && !e.marsh && e.sea.length === 0 && !e.springs) lacks.push('water');
  return lacks;
}

/**
 * The site's missing essentials (02 § What a site has and lacks) without the rest of its summary: the
 * world map asks it of many regions when it places its cursor (`ui-screens/menus-and-world.md` § World map).
 */
export function siteLacks(spec: LocalMapSpec, registry: Registry): SiteSummary['lacks'] {
  const biome = registry.table<BiomeRow>('biomes').byId(spec.biome);
  if (biome === undefined) throw new RangeError(`siteLacks: unknown biome ${spec.biome}`);
  return lacksOf(essentialsOf(spec, registry, biome), spec);
}

/** The summary of one region's site, from its local map spec. */
export function siteSummary(spec: LocalMapSpec, registry: Registry): SiteSummary {
  const biome = registry.table<BiomeRow>('biomes').byId(spec.biome);
  if (biome === undefined) throw new RangeError(`siteSummary: unknown biome ${spec.biome}`);
  const tiles = landTiles(spec);
  const glass = spec.traits.includes('glasslands');
  const serene = spec.traits.includes('serene_vale');
  const essentials = essentialsOf(spec, registry, biome);

  // 03 stage 3: soil depth by biome (+2 serene_vale, loam only); glasslands lays obsidian instead.
  const depth = specSoilDepth(spec);
  const materials = essentials.materials;
  const hasSoil = materials.length > 0;
  const soil = hasSoil ? { depth, materials } : null;

  // 03 stage 9: trees and shrubs only on soil; grass on the soil that is left.
  const river = essentials.river;
  const treeDensity = essentials.treeDensity;
  const treeSpecies = essentials.treeSpecies;
  const trees = treeSpecies.length > 0
    ? { estimate: Math.round((treeDensity * tiles) / FIXED_SCALE), species: treeSpecies }
    : null;
  const shrubSpecies = hasSoil && biome.shrubDensity > 0 ? plantsOf(registry, 'shrub', spec.biome) : [];
  // 03 stage 10 conversions: the converted plants are listed after their kind's own species, and
  // the shrubs they add on open ground counted in.
  const conversions = conversionsOf(registry, spec.biome, river || essentials.lake || essentials.mere || essentials.marsh || essentials.sea.length > 0);
  for (const c of conversions) if (c.kind === 'tree' && trees !== null && !treeSpecies.includes(c.id)) treeSpecies.push(c.id);
  const baseShrubs = shrubSpecies.length > 0 ? Math.round(((FIXED_SCALE - treeDensity) * biome.shrubDensity * tiles) / (FIXED_SCALE * FIXED_SCALE)) : 0;
  const bareSoil = hasSoil ? ((FIXED_SCALE - treeDensity) * (FIXED_SCALE - biome.shrubDensity) * tiles) / (FIXED_SCALE * FIXED_SCALE) : 0;
  const soilWeight = biome.soil.reduce((sum, s) => sum + s.weight, 0);
  const sandShare = serene || soilWeight <= 0 ? 0 : Math.round(((biome.soil.find((s) => s.material === 'sand')?.weight ?? 0) * FIXED_SCALE) / soilWeight);
  const added = convertedShrubs(conversions, bareSoil, hasSoil ? 0 : tiles, sandShare);
  for (const c of conversions) {
    if (c.kind !== 'shrub' || shrubSpecies.includes(c.id)) continue;
    // A shrub conversion appears where its tiles exist: existing shrubs, or the open ground it counted.
    if (baseShrubs > 0 || convertedShrubs([c], bareSoil, hasSoil ? 0 : tiles, sandShare) > 0 || c.tiles.some((t) => t.tile === 'near_water' || t.tile === 'shallow')) shrubSpecies.push(c.id);
  }
  const shrubs = shrubSpecies.length > 0 && baseShrubs + added > 0 ? { estimate: baseShrubs + added, species: shrubSpecies } : null;

  const climate = siteClimate(spec, biome);
  const winterC = seasonBase(WINTER, climate) + temperSpread(WINTER, climate);
  const summerC = seasonBase(SUMMER, climate) + temperSpread(SUMMER, climate);
  const frostbite = frostbiteOf(climate);

  // 03 stage 2 (rivers, lakes) and stage 10 (gemsprings' springs, on dry surface soil).
  const water = {
    river: river && spec.river !== null ? { class: spec.river.class, inflow: spec.river.inflowEdges, outflow: spec.river.outflowEdge } : null,
    lake: essentials.lake,
    mere: essentials.mere,
    marsh: essentials.marsh,
    sea: essentials.sea,
    springs: essentials.springs,
    freezes: winterC < FREEZE_C,
  };

  // 03 stages 4 and 7: the layer template and the ores hosted in the layers the map reaches.
  const template = registry.table<TemplateRow>('geologyTemplates').byId(spec.geology);
  const stack = [...(glass ? [GLASSLANDS_FIRST_LAYER.material] : []), ...(template?.layers ?? []).map((l) => l.material)];
  const layers = stack.filter((m, k) => stack.indexOf(m) === k);
  const reached = reachedLayers(registry, spec, hasSoil ? depth : 0);
  const mult = registry.derived<readonly WealthRow[]>('wealthMultipliers').find((w) => w.wealth === spec.wealth);
  const minerals = registry.table<MineralRow>('minerals');
  const ores: [string, number][] = [];
  for (const id of minerals.ids()) {
    const m = minerals.byId(id) as MineralRow;
    if (m.deepsilver === true || mult === undefined || (m.class !== undefined && m.class !== 'ore')) continue;
    const expected = expectedOreCount(m, mult.ore, spec.traits);
    if (expected >= FIXED_SCALE && m.hosts.some((h) => reached.includes(h))) ores.push([id, expected]);
  }

  // 08: the biome's surface species, without serene_vale's banned ones; of the later ones, those the region has (01 § The signature set).
  const later = spec.fauna ?? regionFauna(spec.seed, { ...spec, id: spec.regionId }, registry).species;
  const creatures = registry.table<CreatureRow>('creatures');
  const aggressive: [string, number][] = [];
  const territorial: [string, number][] = [];
  const other: [string, number][] = [];
  const passing: { species: string; seasons: readonly number[] }[] = [];
  for (const id of creatures.ids()) {
    const c = creatures.byId(id) as CreatureRow;
    const w = c.factionDefault === 'wild' ? weightIn(c.biomes, spec.biome) : 0;
    const herd = weightIn(c.herd?.biomes, spec.biome);
    // A later species the region has though its biome lacks it, a trait brings (`regionTraits`, `comes`).
    const brought = c.flags?.fauna === true && c.cavern === undefined && w + herd <= 0 && later.includes(id);
    if ((w + herd <= 0 && !brought) || (serene && SERENE_VALE_BANNED.includes(id)) || (c.flags?.fauna === true && !later.includes(id))) continue;
    const habit = habitOf(registry, c);
    const seasons = habit?.hooks.includes('passage') === true ? (habit.params.seasons ?? []).map((word) => SEASON_NAMES.indexOf(word)) : c.herd?.season;
    if (seasons !== undefined && seasons.length < SEASON_NAMES.length) passing.push({ species: id, seasons });
    // 08 § Registrations: only what is told as a danger on the map is listed as one (the badger is not).
    else (!goesForDwarves(c) ? other : c.temper === 'aggressive' ? aggressive : territorial).push([id, w + herd]);
  }
  // `frostmarrow` brings wild yaks (08 § Wild spawning, T-445).
  if (spec.traits.includes('frostmarrow') && creatures.byId(FROSTMARROW_YAK) !== undefined && !other.some(([id]) => id === FROSTMARROW_YAK)) other.push([FROSTMARROW_YAK, FROSTMARROW_YAK_WEIGHT]);

  const lacks = lacksOf(essentials, spec);

  return {
    soil,
    ground: hasSoil ? 'soil' : glass ? 'obsidian' : 'rock',
    trees,
    shrubs,
    // 03 stage 9: a biome with no grass tints (the desert) lays none.
    grass: hasSoil && (biome.surface?.grassTints.length ?? 0) > 0,
    water,
    stone: { geology: spec.geology, layers },
    ores: byWeight(ores),
    deepsilver: (mult?.deepsilverVeins ?? 0) > 0,
    deepsilverDepth: baseSurfaceZ(spec.elevation) - DEEPSILVER_Z_MAX,
    climate: {
      band: temperatureBandOf(climate.tempC),
      meanC: climate.tempC,
      summerC,
      winterC,
      summerTooHot: tooHotForCrops(registry, SUMMER, summerC),
      longWinter: spec.traits.includes('frostmarrow'),
      frostbite,
    },
    wildlife: { dangerous: [...byWeight(aggressive), ...byWeight(territorial)], other: byWeight(other), passing },
    lacks,
    signature: siteSignature(spec, registry),
  };
}
