/**
 * A dug hall at its daily work, played by chance and looked at every day (review of daily life, 2026-12-26).
 *
 * An imagined player digs, builds, zones, orders, forbids, trades, sounds the alert, musters squads, sends raids, floods, burns and
 * takes apart, all drawn from the seed; `test/unit/threats/things-fuzz.ts` is the same for artifacts and monsters. What must hold:
 * every claim has a living holder with a live job, nobody stands idle beside work of his, nobody goes hungry, thirsty or without a
 * bed beside what he lacks, no work is taken up and dropped for ever, nothing names what is gone, and a save is the same game.
 */

import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z, type HeadlessGame } from '@app/headless';
import { C, ItemFlag, type Zone } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { DwarvesSystem } from '@systems/dwarves';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items';
import type { Job, JobBoard } from '@systems/jobs';
import type { MoraleReader } from '@systems/morale';
import type { SortiesReader, SortiesSystem } from '@systems/sorties';
import { PLACE_WAVE_BUILT } from '@systems/sorties/constants';
import type { TradeReader } from '@systems/trade/reader';
import type { WorkshopsReader } from '@systems/workshops/reader';
import { checkInvariants, continueInvariantObservations, watchInvariants } from '../../scenarios/invariants';
import { stateDiff } from '../../scenarios/save-shadow';
import { dice, faultsOf } from '../sorties/raids-fuzz';
import { goblinsAt, raidHall } from '../sorties/raid-hall';
import type { TestWorld } from '../../scenarios/test-world';

export interface DaysRun {
  readonly faults: string[];
  readonly counts: Record<string, number>;
  /** What names somebody or something that is gone, by where it is written, and how often it was seen. */
  readonly stale: Record<string, number>;
  /** Work that has waited long, by its kind and what it waits for: to be read, not a fault by itself. */
  readonly waits: Record<string, { seen: number; days: number; sample: string }>;
  readonly story: string[];
}

export interface DaysOptions {
  readonly seed: number;
  readonly days: number;
  /** Every so many days the save and the game are played on side by side. */
  readonly beside?: number;
  /** No deed at all: a hall left to itself. */
  readonly quiet?: boolean;
  /** Called at the start of each day, for a look at the hall. */
  readonly each?: (w: TestWorld, day: number) => void;
}

/** What the bug hunt's checker says of a hall made by hand, and not of these rules; a patient's bed taken apart is looked for anew on the next tick (17), and is seen between. */
const NOT_OURS = /^(party\.active-over-10d|caravan\.present-over-20d|wealth\.|stock\.(?!available)|holder\.patient-bed-gone|patient\.zone-missing|tame\.assignee-dead)/;

/** Where the saved state keeps a name of the past on purpose. */
const HISTORY = /(^23\.|^24\.|kill|bearers?$|lastBearer|crafterId|makerId|\.dead\b|told|tale|chronicle|memor|grief|visits|thoughts|relations|parents|mother|father|child|spouse|friend|grudge|history|log\b|digest|struck|story|sent\.)/i;

/** The levels of the dug hall: the farm under the grass in loam, the hall itself in granite. */
const FARM = Z - 1;
const HALL = Z - 4;
const SHAFT = [48, 44] as const;
/** Rooms cut out of the rock: x, y, w, h, level. */
const ROOMS: readonly (readonly [number, number, number, number, number])[] = [
  [44, 40, 12, 9, FARM],
  [41, 38, 16, 11, HALL], [48, 49, 1, 1, HALL], [36, 50, 25, 12, HALL], [40, 43, 1, 1, HALL], [28, 38, 12, 11, HALL],
  [57, 43, 13, 1, HALL], ...[58, 62, 66].flatMap((x): [number, number, number, number, number][] => [[x, 39, 3, 3, HALL], [x + 1, 42, 1, 1, HALL], [x + 1, 44, 1, 1, HALL], [x, 45, 3, 3, HALL]]),
  [35, 55, 1, 1, HALL], [27, 52, 8, 7, HALL],
];
const BENCHES = ['still', 'kitchen', 'carpenter', 'mason', 'craftdwarf', 'forge', 'butcher', 'tannery', 'leatherworks', 'loom', 'clothier', 'mechanic', 'smelter', 'wood_furnace', 'farmers_workshop', 'kiln', 'bowyer', 'jeweler'] as const;
const FURNITURE = ['bed', 'chair', 'table', 'chest', 'cabinet', 'coffin', 'door', 'statue', 'armor_stand', 'weapon_rack', 'nest_box', 'beehive', 'memorial_slab', 'lever', 'cage_building', 'pallet', 'straw_pallet', 'stone_bed', 'archery_target', 'hatch', 'chain_post', 'candle_stand', 'drying_rack', 'nitre_bed', 'lantern'] as const;
const ABOVE = ['pyre', 'well', 'drying_rack', 'kennel', 'butcher', 'smokehouse', 'wall', 'trade_depot', 'stone_fall_trap', 'cage_trap', 'beehive', 'fortification', 'statue'] as const;
const LABORS = ['alchemy', 'animal_care', 'animal_training', 'brewing', 'butchery', 'carpentry', 'cleaning', 'construction', 'cooking', 'crafts', 'farming', 'gem_cutting', 'hauling', 'herbalism', 'hunting', 'leather', 'masonry', 'mechanics', 'medicine', 'mining', 'smelting', 'smithing', 'textiles', 'trading', 'woodcutting'] as const;
const PRESETS = ['food', 'drink', 'seeds', 'stone', 'ore_and_bars', 'wood', 'furniture', 'weapons_and_armor', 'cloth_and_leather', 'crafts_and_gems', 'farm', 'refuse', 'corpses', 'everything'] as const;
const STORES: readonly (readonly [string, string, number])[] = [
  ['log', 'oak', 15], ['raw_stone', 'granite', 25], ['bar', 'iron', 8], ['charcoal_bar', 'charcoal', 10], ['stone_block', 'granite', 15],
  ['cloth', 'flax_cloth', 8], ['leather_piece', 'leather', 6], ['barrel', 'oak', 6], ['bucket', 'oak', 2], ['bin', 'oak', 3], ['mechanism', 'granite', 3], ['rope', 'flax_cloth', 2], ['bed', 'oak', 2], ['coffin', 'granite', 2], ['candle', 'tallow', 6],
  ['plant_food', 'barley', 40], ['plant_food', 'flax', 10], ['raw_meat', 'goat_meat', 10], ['raw_hide', 'leather', 4], ['thread', 'flax_thread', 8], ['ore', 'limonite', 8], ['bone_pile', 'bone', 6], ['bandage', 'flax_cloth', 6], ['splint', 'oak', 2], ['tallow', 'tallow', 4], ['potash', 'potash', 3], ['pick', 'iron', 1], ['axe', 'iron', 1],
];

const box = (x: number, y: number, w: number, h: number): [number, number][] => Array.from({ length: w * h }, (_, k) => [x + (k % w), y + Math.floor(k / w)]);

export function playDays(options: DaysOptions): DaysRun {
  const { seed, days } = options;
  const beside = options.beside ?? 7;
  const roll = dice(`days/${seed}`);
  const pick = <T>(from: readonly T[]): T | undefined => (from.length === 0 ? undefined : from[roll(from.length)]);
  const some = <T>(from: readonly T[]): T => from[roll(from.length)] as T;
  const h = raidHall({ squad: (['iron5-skilled', 'copper', 'iron5'] as const)[roll(3)]!, home: 18, larder: 160, near: ['beast_lair', 'goblin_camp'], peril: 1 + roll(2), startTick: (1 + roll(3)) * TICKS_PER_YEAR + roll(100) * TICKS_PER_DAY });
  const { w } = h;
  const faults: string[] = [];
  const counts: Record<string, number> = {};
  const stale: Record<string, number> = {};
  const waits: Record<string, { seen: number; days: number; sample: string }> = {};
  const story: string[] = [];
  const count = (what: string, n = 1): void => { counts[what] = (counts[what] ?? 0) + n; };
  const now = (): string => (w.tick / TICKS_PER_DAY).toFixed(1);
  const tell = (what: string): void => { story.push(`${now()} ${what}`); const words = what.split(' '); count(words[0]!); const why = words[words.length - 1]!; if (/^[a-z]+_[a-z_]+$/.test(why)) count(`refused.${why}`); };
  const seenFaults = new Set<string>();
  const fault = (text: string): void => {
    const plain = text.replace(/\d+/g, 'N').replace(/ \[.*$/, '');
    if (faults.length >= 40 || seenFaults.has(plain)) return;
    seenFaults.add(plain);
    faults.push(`day ${now()}: ${text} || ${story.slice(-6).join(' | ')}`);
  };
  const world = (): HeadlessGame['world'] => w.game.world;
  const ents = (): HeadlessGame['world']['entities'] => world().entities;
  const registry = w.game.registry;
  const itemsTable = registry.table<{ id: string }>('items');
  const materials = registry.table<{ id: string }>('materials');
  const items = (): ItemsReader => world().readers.of<ItemsReader>('13');
  const homes = (): BuildingsReader => world().readers.of<BuildingsReader>('14');
  const shops = (): WorkshopsReader => world().readers.of<WorkshopsReader>('12');
  const market = (): TradeReader => world().readers.of<TradeReader>('20');
  const raids = (): SortiesReader => (world().scheduler.byId('27') as SortiesSystem).reader();
  const board = (): JobBoard => world().services.jobs as unknown as JobBoard;
  const ctx = (id = '18'): TickContext => (world() as unknown as { tickContext(s: unknown): TickContext }).tickContext(world().scheduler.byId(id));
  const command = (cmd: Record<string, unknown>): string => { const r = world().applyCommand(cmd as never); return r.ok ? 'ok' : r.reason; };
  const people = (): EntityId[] => ents().with(C.Attributes).filter((id) => ents().alive(id) && ents().get(id, C.Creature)?.faction === 'fortress' && ents().has(id, C.Position)).sort((a, b) => a - b);
  const livestock = (): EntityId[] => ents().with(C.Tame).filter((id) => ents().alive(id) && ents().has(id, C.Position)).sort((a, b) => a - b);
  const buildings = (state?: string): EntityId[] => ents().with(C.Building).filter((id) => state === undefined || ents().get(id, C.Building)!.state === state).sort((a, b) => a - b);
  const tileOf = (id: EntityId): TileIndex => { const p = ents().get(id, C.Position); return p === undefined ? -1 : w.index(p.x, p.y, p.z); };
  const typeOf = (id: EntityId): string => homes().get(id)?.typeId ?? '';
  const zones = (type?: string): EntityId[] => (type === undefined ? ents().with(C.Zone).slice().sort((a, b) => a - b) : homes().zonesOfType(type));
  const loose = (): EntityId[] => ents().with(C.Item).filter((id) => { const i = ents().get(id, C.Item)!; return i.carriedBy === 0 && (i.flags & (ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Owned | ItemFlag.Installed)) === 0; }).sort((a, b) => a - b);
  const benches = (): EntityId[] => ents().with(C.Workshop).filter((id) => ents().get(id, C.Building)?.state === 'built').sort((a, b) => a - b);
  const walks = (t: TileIndex): boolean => w.pathing.graph.passable(t, 'walker');
  const dug = (z = HALL): TileIndex => { for (let k = 0; k < 400; k += 1) { const t = w.index(26 + roll(46), 34 + roll(32), z); if (walks(t) && w.map.kindAt(t) === TileKind.Floor) return t; } return w.index(SHAFT[0] + 2, SHAFT[1], z); };
  const yard = (): TileIndex => { for (let k = 0; k < 400; k += 1) { const t = w.index(20 + roll(56), 20 + roll(56), Z); if (walks(t) && w.map.kindAt(t) === TileKind.Floor) return t; } return w.index(50, 50, Z); };
  const boxAt = (t: TileIndex, most: number): TileIndex[] => { const [x, y, z] = [w.map.xOf(t), w.map.yOf(t), w.map.zOf(t)]; return box(x, y, 1 + roll(most), 1 + roll(most)).filter(([a, b]) => a > 1 && b > 1 && a < w.map.w - 2 && b < w.map.h - 2).map(([a, b]) => w.index(a, b, z)); };
  const nameOf = (id: EntityId): string => { const i = ents().get(id, C.Item); return i === undefined ? String(id) : `${materials.byIndex(i.material)?.id} ${itemsTable.byIndex(i.type)?.id}`; };
  (world().scheduler.byId('27') as SortiesSystem).wave = PLACE_WAVE_BUILT;

  // ---------- the hall ----------
  for (const [x, y, rw, rh, z] of ROOMS) w.digRoom(x, y, z, rw, rh);
  w.carve(w.index(SHAFT[0], SHAFT[1], Z), TileKind.StairsDown);
  for (let z = Z - 1; z > HALL; z -= 1) w.carve(w.index(SHAFT[0], SHAFT[1], z), TileKind.StairsUpDown);
  w.carve(w.index(SHAFT[0], SHAFT[1], HALL), TileKind.StairsUp);
  for (const [x, y, rw, rh, z] of ROOMS) for (const [a, b] of box(x - 1, y - 1, rw + 2, rh + 2)) w.discover(w.index(a, b, z));
  w.step(1);
  const put = (type: string, x: number, y: number, z = HALL, material: string | number = 'granite'): EntityId => { try { return w.build(type, w.index(x, y, z), material); } catch (error) { count(`unbuilt.${type}`); if (days < 0) throw error; return 0; } };
  put('hearth', 48, 40);
  for (let k = 0; k < 4; k += 1) { put('table', 43 + 3 * k, 46, HALL, 'oak'); put('chair', 44 + 3 * k, 46, HALL, 'oak'); put('chair', 42 + 3 * k, 46, HALL, 'oak'); }
  for (const [k, type] of BENCHES.slice(0, 15).entries()) put(type, 37 + 5 * (k % 5), 51 + 4 * Math.floor(k / 5));
  for (const [k, [x, y]] of ([[58, 39], [62, 39], [66, 39], [58, 45], [62, 45], [66, 45]] as const).entries()) { put('bed', x + 1, y + 1, HALL, 'oak'); put('door', x + 1, k < 3 ? 42 : 44, HALL, 'oak'); w.zone('bedroom', box(x, k < 3 ? 39 : 45, 3, 3).map(([a, b]) => w.index(a, b, HALL))); }
  for (let k = 0; k < 8; k += 1) put('bed', 41 + k, 38, HALL, 'oak');
  put('chest', 56, 38, HALL, 'oak'); put('bed', 55, 38, HALL, 'oak'); put('bed', 54, 38, HALL, 'oak');
  w.zone('hospital', box(53, 38, 4, 3).map(([a, b]) => w.index(a, b, HALL)));
  w.zone('hearth_hall', box(46, 39, 6, 4).map(([a, b]) => w.index(a, b, HALL)).filter((t) => homes().zoneAt(t) === 0));
  w.zone('dining_hall', box(41, 45, 15, 3).map(([a, b]) => w.index(a, b, HALL)));
  for (let k = 0; k < 3; k += 1) put('coffin', 28 + 2 * k, 53);
  w.zone('tomb', box(27, 52, 8, 4).map(([a, b]) => w.index(a, b, HALL)));
  const stock = (x: number, y: number, sw: number, sh: number, filter: string, z = HALL): void => { const id = w.zone('stockpile', box(x, y, sw, sh).map(([a, b]) => w.index(a, b, z))); command({ type: 'SetStockpileFilter', zoneId: id, filter }); };
  stock(28, 38, 6, 5, 'food'); stock(34, 38, 5, 5, 'drink'); stock(28, 43, 4, 5, 'seeds'); stock(32, 43, 8, 5, 'everything');
  stock(60, 60, 4, 3, 'refuse', Z);
  w.zone('dump', [w.index(66, 60, Z)]);
  const plot = w.zone('farm_plot', box(50, 41, 5, 7).map(([a, b]) => w.index(a, b, FARM)));
  const farmed = ['dimcap', 'flax', 'cave_wheat', 'plump_helmet', 'sweet_root', 'hop'];
  for (let s = 0; s < 4; s += 1) for (const speciesId of farmed) if (command({ type: 'SetPlotCrop', zoneId: plot, season: s, speciesId }) === 'ok') break;
  w.zone('pasture', box(58, 50, 8, 6).map(([a, b]) => w.index(a, b, Z)).filter((t) => homes().zoneAt(t) === 0));
  w.zone('meeting_area', box(47, 41, 3, 2).map(([a, b]) => w.index(a, b, HALL)));
  for (const [k, skill] of ['brewing', 'cooking', 'carpentry', 'masonry', 'mining', 'mining', 'farming', 'farming', 'weaponsmithing', 'crafting', 'butchery', 'animal_care'].entries()) if (h.home[k] !== undefined && registry.table('skills').has(skill)) w.setSkill(h.home[k]!, skill, 5);
  // The standing orders of any hall.
  w.step(1);
  for (const [type, recipeId, threshold] of [['still', 'brew', 60], ['kitchen', 'cook_easy_meal', 60], ['carpenter', 'make_barrel', 3], ['carpenter', 'make_bed', 1], ['mason', 'make_stone_block', 10], ['wood_furnace', 'make_charcoal', 6], ['tannery', 'tan_hide', 5], ['loom', 'weave_cloth', 6], ['clothier', 'make_bandages', 4], ['mechanic', 'make_mechanism', 2], ['craftdwarf', 'make_mug_stone', 6], ['kitchen', 'make_soap', 2]] as const) { const id = homes().byType(type)[0]; if (id !== undefined) count(`standing.${command({ type: 'AddWorkOrder', workshopId: id, order: { recipeId, mode: 'maintain', threshold, priority: 5 } })}`); }

  /** What a hall needs to go on at all: the script tests its work, not its economy. */
  const keep = (): void => {
    // Not under a rack or a coffin that stands there by now: nothing the game does lays goods where nobody can stand.
    const at = (): TileIndex => { const x = 41 + roll(8); for (const y of [44, 43, 42, 41]) if (walks(w.index(x, y, HALL))) return w.index(x, y, HALL); return dug(); };
    for (const [good, material] of [['easy_meal', 'dimcap'], ['drink', 'ale']] as const) {
      if (items().countAvailable({ type: itemsTable.index(good) }) < 60) { w.spawnItem(good, material, at(), 60, 1); count(`topped.${good}`); }
    }
    for (const [type, material, n] of STORES) if (items().countAvailable({ type: itemsTable.index(type) }) < 2 && roll(2) === 0) w.spawnItem(type, material, roll(4) === 0 ? yard() : at(), n);
    if (people().length < 14) for (let k = 0; k < 4; k += 1) w.spawnDwarf({ at: yard(), ageYears: 25 + roll(60), skills: { [some(['brewing', 'medicine', 'mining', 'farming', 'masonry'])]: 3 } });
    if (livestock().length < 3) w.spawnTame(some(['goat', 'dog', 'sheep', 'mule', 'chicken', 'cow', 'pig'].filter((s) => registry.table('creatures').has(s))), yard());
  };

  // ---------- what the player may do ----------
  const hurt = (id: EntityId, part: string, amount: number): void => { world().emit({ type: 'DamageDealt', defenderId: id, part, damageType: 'edge', amount, attackerId: 0, weaponId: 0 } as never); };
  const recipes = registry.table<{ id: string; workshop: string }>('recipes');
  const deeds: readonly (readonly [number, () => void])[] = [
    [8, () => { const t = dug(roll(4) === 0 ? FARM : HALL); const [dx, dy] = some([[1, 0], [-4, 0], [0, 1], [0, -4]] as const); const from = w.map.offset(t, dx * (1 + roll(6)), dy * (1 + roll(6)), 0); if (from >= 0) tell(`dig ${command({ type: 'Designate', kind: 'dig', priority: 1 + roll(9), tiles: boxAt(from, 5) })}`); }],
    [2, () => tell(`stairwell ${command({ type: 'DesignateStairwell', x: 28 + roll(40), y: 38 + roll(20), zTop: HALL + roll(5), zBottom: HALL - 1 - roll(3) })}`)],
    [2, () => tell(`channel ${command({ type: 'Designate', kind: some(['channel', 'ramp']), priority: 5, tiles: boxAt(roll(2) === 0 ? yard() : dug(), 3) })}`)],
    [4, () => tell(`smooth ${command({ type: 'Designate', kind: some(['smooth', 'smooth', 'engrave']), priority: 5, tiles: boxAt(dug(), 4) })}`)],
    [3, () => tell(`chop ${command({ type: 'Designate', kind: some(['chop', 'gather', 'harvest_ice']), priority: 5, tiles: boxAt(yard(), 12) })}`)],
    [2, () => tell(`remove ${command({ type: 'Designate', kind: 'remove', priority: 5, tiles: boxAt(roll(2) === 0 ? yard() : dug(), 6) })}`)],
    [2, () => tell(`undo ${command({ type: 'UndoDesignation', tiles: boxAt(dug(), 12) })}`)],
    [9, () => { const type = some(FURNITURE); tell(`place ${type} ${command({ type: 'PlaceBuilding', buildingType: type, origin: dug(), orientation: 0, materialChoice: 0 })}`); }],
    [4, () => { const type = some(BENCHES); tell(`place ${type} ${command({ type: 'PlaceBuilding', buildingType: type, origin: dug(), orientation: 0, materialChoice: 0 })}`); }],
    [5, () => { const type = some(ABOVE); tell(`above ${type} ${command({ type: 'PlaceBuilding', buildingType: type, origin: yard(), orientation: 0, materialChoice: 0 })}`); }],
    [3, () => { const type = some(['wall', 'floor', 'door', 'paved_floor', 'stairs_up', 'ramp', 'stairs_down']); tell(`construct ${type} ${command({ type: 'PlaceBuilding', buildingType: type, origin: roll(3) === 0 ? yard() : dug(), orientation: 0, materialChoice: 0, ...(type === 'wall' || type === 'floor' ? { width: 1 + roll(4), height: 1 } : {}) })}`); }],
    [6, () => { const id = pick(buildings('built').filter((b) => typeOf(b) !== 'hearth')); if (id !== undefined) tell(`takeapart ${typeOf(id)} ${command({ type: 'DeconstructBuilding', buildingId: id })}`); }],
    [2, () => { const id = pick(buildings().filter((b) => ents().get(b, C.Building)!.state !== 'built')); if (id !== undefined) tell(`cancelbuild ${typeOf(id)} ${command({ type: 'CancelBuilding', buildingId: id })}`); }],
    [4, () => { const type = some(['stockpile', 'stockpile', 'bedroom', 'dining_hall', 'tomb', 'barracks', 'meeting_area', 'dump', 'gather', 'pasture', 'farm_plot', 'compost', 'fishing', 'hospital', 'archery_range']); const out = ['gather', 'pasture', 'fishing'].includes(type) || roll(5) === 0; const tiles = boxAt(out ? yard() : dug(type === 'farm_plot' ? FARM : HALL), 6).filter((t) => homes().zoneAt(t) === 0 && homes().zoneTileQualifies(type, t)); if (tiles.length > 0) tell(`zone ${type} ${command({ type: 'CreateZone', zoneType: type, tiles })}`); }],
    [2, () => { const id = pick(zones()); if (id !== undefined) tell(`unzone ${homes().zone(id)?.type} ${command({ type: 'RemoveZone', zoneId: id })}`); }],
    [2, () => { const id = pick(zones()); if (id === undefined) return; const tiles = ents().get(id, C.Zone)!.tiles as Zone['tiles']; tell(`resize ${homes().zone(id)?.type} ${command({ type: 'ResizeZone', zoneId: id, tiles: tiles.slice(0, 1 + roll(tiles.length)) })}`); }],
    [4, () => { const id = pick(zones('stockpile')); if (id !== undefined) tell(`stock ${command(some([{ type: 'SetStockpileFilter', zoneId: id, filter: some(PRESETS) }, { type: 'SetStockpileContainers', zoneId: id, wants: { [some(['barrel', 'bin', 'bag'])]: roll(4) } }, { type: 'SetStockpilePriority', zoneId: id, priority: 1 + roll(9) }, { type: 'LinkStockpile', zoneId: id, sourceZoneId: pick(zones('stockpile')) ?? 0, on: roll(3) > 0 }, { type: 'SetStockpileCellar', zoneId: id, on: roll(2) === 0 }]))}`); }],
    [14, () => { const id = pick(benches()); if (id === undefined) return; const recipe = pick(recipes.ids().map((r) => recipes.byId(r)!).filter((r) => r.workshop === typeOf(id))); if (recipe === undefined) return; const maintain = roll(4) === 0; const said = command({ type: 'AddWorkOrder', workshopId: roll(6) === 0 ? 0 : id, order: { recipeId: recipe.id, mode: maintain ? 'maintain' : 'once', remaining: 1 + roll(4), threshold: maintain ? 1 + roll(6) : 0, priority: 1 + roll(9) } }); tell(`order ${recipe.id} ${said}`); }],
    [4, () => { const id = pick([0, ...benches()]); if (id === undefined) return; tell(`editorder ${command(some([{ type: 'RemoveWorkOrder', workshopId: id, index: 0 }, { type: 'RemoveWorkOrder', workshopId: id, index: 0 }, { type: 'EditWorkOrder', workshopId: id, index: 0, patch: { priority: 1 + roll(9) } }, { type: 'ReorderWorkOrder', workshopId: id, from: 0, to: 1 }]))}`); }],
    [3, () => { const id = pick(benches()); if (id !== undefined) tell(`bench ${command(roll(2) === 0 ? { type: 'SuspendWorkshop', workshopId: id, on: roll(3) === 0 } : { type: 'SetWorkshopWorker', workshopId: id, dwarfId: roll(2) === 0 ? 0 : pick(people()) ?? 0 })}`); }],
    [4, () => { const id = pick(people()); if (id !== undefined) tell(`labor ${command({ type: 'SetLabor', dwarfId: id, labor: some(LABORS), on: roll(3) > 0 })}`); }],
    [1, () => tell(`laborpriority ${command({ type: 'SetLaborPriority', labor: some(LABORS), priority: 1 + roll(9) })}`)],
    [2, () => { const names = Object.keys(board().standingOrders ?? {}); const name = pick(names); if (name !== undefined) tell(`standing ${name} ${command({ type: 'SetStandingOrder', name, on: roll(4) > 0 })}`); }],
    [2, () => { const job = pick(Array.from(board().jobs.keys())); if (job !== undefined) tell(`canceljob ${command(roll(2) === 0 ? { type: 'CancelJob', jobId: job } : { type: 'SetJobPriority', jobId: job, priority: 1 + roll(9) })}`); }],
    [2, () => tell(`title ${command({ type: 'AssignTitle', dwarfId: pick(people()) ?? 0, title: some(['thane', 'warden', 'broker', 'chief_medic']) })}`)],
    [6, () => { const id = pick(loose()); if (id === undefined) return; const type = some(['ForbidItem', 'ForbidItem', 'ClaimItem', 'DumpItem', 'MeltItem']); tell(`${type} ${nameOf(id)} ${command({ type, itemIds: [id], itemId: id, on: roll(4) > 0 })}`); }],
    [2, () => { const type = some(['log', 'raw_stone', 'barrel', 'drink', 'bar', 'coffin', 'bed']); const on = roll(3) === 0; tell(`forbidall ${type} ${String(on)} ${command({ type: 'ForbidItem', typeId: itemsTable.index(type), on })}`); }],
    [4, () => { const id = pick(zones('bedroom')); if (id !== undefined) tell(`room ${command({ type: 'AssignRoom', zoneId: id, dwarfId: roll(5) === 0 ? 0 : pick([...people(), ...raids().held().map((r) => r.id)]) ?? 0 })}`); }],
    [2, () => { const id = pick(homes().byType('coffin')); if (id !== undefined) tell(`coffin ${command({ type: 'AssignCoffin', coffinId: id, dwarfId: roll(4) === 0 ? 0 : pick(people()) ?? 0 })}`); }],
    [2, () => { const dead = pick(homes().memorialDead().map((d) => d.id)); const slab = pick(ents().with(C.Item).filter((id) => itemsTable.byIndex(ents().get(id, C.Item)!.type)?.id === 'memorial_slab_item' || itemsTable.byIndex(ents().get(id, C.Item)!.type)?.id === 'memorial_slab')); if (dead !== undefined) tell(`slab ${slab === undefined ? command({ type: 'AddWorkOrder', workshopId: 0, order: { recipeId: 'make_memorial_slab', mode: 'once', remaining: 1, memorialDwarfId: dead } }) : command({ type: 'NameSlab', itemId: slab, dwarfId: dead })}`); }],
    [2, () => { const id = pick(loose().filter((i) => homes().isRemains(i))); if (id !== undefined) tell(`remains ${command({ type: 'BuryRemains', itemId: id })}`); }],
    [2, () => { const id = pick(buildings('built').filter((b) => ['pyre', 'drying_rack', 'candle_stand', 'bed', 'nitre_bed'].includes(typeOf(b)))); if (id !== undefined) tell(`release ${command({ type: 'ReleaseHeld', buildingId: id })}`); }],
    [4, () => { const id = pick(livestock()); if (id === undefined) return; tell(`animal ${command(some([{ type: 'AssignPasture', animalId: id, zoneId: pick([0, ...zones('pasture')]) ?? 0 }, { type: 'MarkSlaughter', animalId: id }, { type: 'UnmarkSlaughter', animalId: id }, { type: 'TrainAnimal', animalId: id, kind: some(['war', 'hunting']) }, { type: 'AssignAnimal', animalId: id, dwarfId: pick(people()) ?? 0 }, { type: 'AssignAnimal', animalId: id, squadId: pick(ents().with(C.Squad)) ?? 0 }]))}`); }],
    [2, () => { w.spawnTame(some(['goat', 'dog', 'sheep', 'mule', 'cow', 'pig'].filter((s) => registry.table('creatures').has(s))), yard()); tell('newanimal'); }],
    [2, () => { const id = pick(livestock()); if (id !== undefined) { killCreature(ctx('17'), id, 'killed', 0); tell('killanimal'); } }],
    [3, () => { const id = pick(people()); if (id !== undefined && people().length > 12) { const job = board().jobs.get(ents().get(id, C.Worker)?.jobId ?? 0); killCreature(ctx('17'), id, some(['killed', 'bled']), 0); tell(`kill at ${job === undefined ? 'leisure' : board().typeId(job)}`); } }],
    [5, () => { const id = pick(people()); if (id !== undefined) { const part = some(['head', 'torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg']); hurt(id, part, 10 + roll(50)); tell(`hurt ${part}`); } }],
    [3, () => tell(`alert ${command({ type: 'SetAlert', level: some(['calm', 'calm', 'calm', 'watchful', 'hearth']) })}`)],
    [3, () => { const squads = ents().with(C.Squad); const what = roll(4); if (what === 0 && squads.length < 3) { tell(`newsquad ${command({ type: 'CreateSquad', name: 'Spades' })}`); return; } const squad = pick(squads); if (squad === undefined) return; if (what === 1 && squads.length > 1) tell(`disband ${command({ type: 'DisbandSquad', squadId: squad })}`); else { const members = ents().get(squad, C.Squad)!.members; const id = pick(people()) ?? 0; tell(`members ${command({ type: 'SetSquadMembers', squadId: squad, members: members.includes(id) ? members.filter((m) => m !== id) : [...members.slice(0, 7), id] })}`); } }],
    [2, () => { const squad = pick(ents().with(C.Squad)); if (squad !== undefined) tell(`squadorder ${command({ type: 'SquadOrder', squadId: squad, order: some([{ kind: 'cancel' }, { kind: 'station', tile: roll(2) === 0 ? yard() : dug() }]) })}`); }],
    [2, () => { const squad = pick(ents().with(C.Squad)); if (squad !== undefined) tell(`squadmode ${command({ type: 'SetSquadMode', squadId: squad, mode: some(['active', 'training', 'reserve', 'off']) })}`); }],
    [4, () => { const place = pick(raids().seen().filter((p) => p.known !== 'rumoured')); const can = raids().choices(); const squad = [...can.squads].sort((a, b) => b.goes.length - a.goes.length)[0]; if (place === undefined || squad === undefined || raids().current() !== undefined) return;
      const order = { place: place.key, way: some(['storm', 'scout']), turnBack: some(['never', 'hurt', 'half']), first: [], squads: [squad.id], members: [], hands: roll(2) === 0 ? people().filter((id) => !squad.goes.includes(id as never)).slice(0, roll(3)) : [], beasts: roll(2) === 0 ? livestock().slice(0, 1) : [], confirmed: [] as string[] }; order.confirmed = raids().check(order as never).confirmations.map((c) => c.id); tell(`send ${command({ type: 'SendSortie', ...order })}`); }],
    [2, () => { const live = raids().current(); if (live !== undefined) tell(`callin ${command({ type: some(['CallInSortie', 'CancelSortie']), sortieId: live.id })}`); }],
    [3, () => { const held = pick(raids().held()); if (held !== undefined) tell(`ransom ${command({ type: 'PayRansom', dwarfId: held.id })}`); }],
    [2, () => { const t = world().scheduler.byId('20') as unknown as { active: unknown; arrive(c: TickContext, civ: string): void }; if (t.active !== null) return; t.arrive(ctx('20'), some(['hillfolk', 'mountainhome', 'wildwood'])); tell('caravan'); }],
    [4, () => { const depot = homes().depots()[0]; const ids = [pick(loose()), pick(loose()), pick(loose())].filter((id) => id !== undefined); if (depot !== undefined && ids.length > 0) tell(`todepot ${command({ type: roll(5) === 0 ? 'RemoveFromDepot' : 'MoveToDepot', depotId: depot, itemIds: ids })}`); }],
    [6, () => { const van = market().activeCaravan(); if (van?.depotId === undefined) return; if (!market().sessionOpen()) { tell(`trade ${command({ type: 'TradeOpen', depotId: van.depotId })}`); return; } const give = market().depotItems().slice(0, 1 + roll(4)); const take = [pick(market().merchantItems())].filter((id) => id !== undefined); tell(`offer ${command(roll(4) === 0 ? { type: 'TradeCancel' } : { type: 'TradeOffer', give, take: roll(3) === 0 ? [] : take })}`); }],
    [1, () => { const t = dug(); for (let k = 0; k < 4; k += 1) w.setFluid(w.map.offset(t, k % 2, k >> 1, 0) as TileIndex, 5); tell('flood'); }],
    [1, () => { const id = pick(loose()); const t = id === undefined ? -1 : items().tileOf(id); if (t >= 0) { world().emit({ type: 'TileIgnited', tile: t, dwarfId: 0, set: true } as never); tell(`burn ${nameOf(id!)}`); } }],
    [1, () => { if (ents().with(C.Hostile).filter((id) => ents().alive(id)).length > 6) return; const [x, y] = [[24, 48], [72, 48], [48, 24], [48, 72]][roll(4)]!; goblinsAt(w, x!, y!, 1 + roll(2)); tell('goblins'); }],
    [2, () => { const door = pick([...homes().byType('door')]); if (door !== undefined) tell(`door ${command({ type: 'SetDoorMode', buildingId: door, mode: some(['open', 'open', 'locked', 'lock_on_alert']) })}`); }],
    [1, () => { const a = pick(homes().byType('lever')); const b = pick(homes().byType('door')); if (a !== undefined && b !== undefined) tell(`link ${command(roll(3) === 0 ? { type: 'PullLever', leverId: a } : { type: 'LinkMechanism', sourceId: a, targetId: b })}`); }],
    [2, () => { const id = pick(zones('hospital')); if (id !== undefined) tell(`supplies ${command({ type: 'SetHospitalSupplies', zoneId: id, wants: {} })}`); }],
    [2, () => { const id = pick(zones('farm_plot')); if (id !== undefined) tell(`crop ${command({ type: 'SetPlotCrop', zoneId: id, season: roll(4), speciesId: some([0, ...farmed]) })}`); }],
    [2, () => { const cage = pick(ents().with(C.Item).filter((id) => ents().with(C.Creature).some((c) => ents().get(c, C.Creature)!.cagedIn === id))); if (cage !== undefined) tell(`cage ${command({ type: some(['TameCaged', 'ReleaseCaged']), cageId: cage })}`); }],
  ];
  const total = deeds.reduce((n, [weight]) => n + weight, 0);
  const deed = (): void => { let k = roll(total); for (const [weight, act] of deeds) { if (k < weight) { act(); return; } k -= weight; } };
  /** What the game asks, the player answers within a day or two. */
  const answer = (): void => {
    const ideas = (world().scheduler.byId('10') as DwarvesSystem).inspirations.all;
    for (const i of ideas) if (i.state === 'offered' && roll(2) === 0) tell(`answeridea ${command({ type: 'AnswerInspiration', inspirationId: i.id, answer: some(['yes', 'yes', 'no', 'later']) })}`);
    if (roll(3) === 0) command({ type: 'AnswerMidwinter', answer: some(['yes', 'no']) });
    if (roll(3) === 0) command({ type: 'AnswerHarvest', answer: some(['yes', 'no']) });
    if (roll(3) === 0) some(['yes', 'no']); // the rolls of an answer nobody asks for any more, so the days after are as they were
    const live = raids().current();
    if (live?.muster?.asks !== undefined) tell(`muster ${command({ type: 'AnswerMuster', sortieId: live.id, answer: some(['go', 'wait']), without: live.muster.asks })}`);
    if (world().scheduler.byId('16') !== undefined && roll(4) === 0) command({ type: 'SetAlert', level: 'calm' });
  };

  // ---------- what must hold ----------
  const died = new Set<EntityId>();
  const met = new Set<EntityId>();
  const dropped = new Map<string, number>();
  const shutIn = new Set<EntityId>();
  /** How each job was last laid down. */
  const laidDown = new Map<number, string[]>();
  /** Of each dwarf asleep on the floor in a calm hall with a bed free: what he had to choose from. */
  const floors = new Map<EntityId, string>();
  /** How the last haul of each thing was called off. */
  /** What a job laid down for want of something wanted. */
  const wanting = new Map<string, string>();
  const called = new Map<EntityId, string>();
  /** How often each job has been taken up: many times over days, and still not done, is work that never gets done. */
  const taken = new Map<number, number>();
  const hear = (game: HeadlessGame): void => {
    const b = game.world.services.jobs as unknown as JobBoard;
    const unclaim = b.unclaim.bind(b);
    const claim = b.claim.bind(b);
    b.claim = (who: EntityId, job: Job) => { const got = claim(who, job); if (got) taken.set(job.id, (taken.get(job.id) ?? 0) + 1); return got; };
    const cancel = b.cancel.bind(b);
    b.cancel = (id: number, reason: string, ...rest: never[]) => {
      const job = b.jobs.get(id);
      if (job !== undefined && b.typeId(job) === 'haul_to_stockpile') {
        const to = Number(job.data['container'] ?? 0);
        const [it, box] = [ents().get(job.target.ref, C.Item), ents().get(to, C.Item)];
        called.set(job.target.ref, `${w.tick} ${nameOf(job.target.ref)} at ${items().tileOf(job.target.ref)} flags ${it?.flags} by ${it?.reservedBy} was ${job.state} ${JSON.stringify(job.data)}${box === undefined ? '' : ` box ${nameOf(to)} at ${items().tileOf(to)} flags ${box.flags} by ${box.reservedBy} in ${box.carriedBy}`} ${new Error().stack?.split('\n').slice(2, 5).map((l) => l.trim().split(' ')[1]).join(' < ')}`);
      }
      return (cancel as (...a: unknown[]) => boolean)(id, reason, ...rest);
    };
    // Where a sleeper lies down is chosen as he goes: the beds free then, and what kept him from them.
    const acts = (game.world.scheduler.byId('10') as unknown as { activities: { plans: Map<EntityId, { need: string; itemId: number }>; start(...a: unknown[]): boolean } }).activities;
    const start = acts.start.bind(acts);
    acts.start = (...a: unknown[]): boolean => {
      const went = start(...a);
      const id = a[1] as EntityId;
      if (!went || a[2] !== 'rest') return went;
      floors.delete(id);
      if (acts.plans.get(id)?.itemId !== 0) return went;
      const [allowed, t, alert] = [a[6] as ((tile: number) => boolean) | undefined, tileOf(id), game.world.fortress.alert];
      const free = homes().freeBeds(id).map((b2) => homes().get(b2)!.origin).filter((o) => w.pathing.connectivity.reachable(t, o, 'walker'));
      const may = free.filter((o) => allowed === undefined || allowed(o)).length;
      count(`floor.${alert}.${free.length === 0 ? 'no free bed' : may === 0 ? 'beds not allowed' : 'beds allowed'}`);
      if (alert === 'calm' && free.length > 0) floors.set(id, `${free.length} beds free, ${may} allowed, rest ${Math.round(ents().get(id, C.Needs)!.rest)} at ${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}`);
      return went;
    };
    const interrupt = b.interrupt.bind(b);
    b.interrupt = (who: EntityId, keep: boolean) => {
      const id = ents().get(who, C.Worker)?.jobId ?? 0;
      if (id !== 0) laidDown.set(id, [...(laidDown.get(id) ?? []).slice(-7), `${w.tick % 1_000_000} ${ents().get(who, C.Brain)?.activity} ${new Error().stack?.split('\n').slice(2, 4).map((l) => /at (?:\w+\.)?(\w+)/.exec(l)?.[1] ?? '').join('<')}`]);
      interrupt(who, keep);
    };
    b.unclaim = (job: Job, reason: string, ...rest: never[]) => { laidDown.set(job.id, [...(laidDown.get(job.id) ?? []).slice(-7), `${w.tick % 1_000_000} ${reason}`]); const key = `${b.typeId(job)} ${job.key} (${reason})`; dropped.set(key, (dropped.get(key) ?? 0) + 1); if (reason === 'missing_input' && b.typeId(job) !== 'haul_to_stockpile') wanting.set(key, `${JSON.stringify(job.data)} ${JSON.stringify(job.inputs)}`); (unclaim as (...a: unknown[]) => void)(job, reason, ...rest); };
    game.world.onEvents((events: readonly GameEvent[]) => {
      for (const e of events) {
        if (e.type === 'CreatureDied') {
          died.add(Number(e['id']));
          if (met.has(Number(e['id']))) { count(`died.${String(e['cause'])}`); if ((e['cause'] === 'starvation' || e['cause'] === 'thirst') && !shutIn.has(Number(e['id']))) { const [meals, drinks] = ['easy_meal', 'drink'].map((t) => items().countAvailable({ type: itemsTable.index(t) })); fault(`dwarf ${Number(e['id'])} died of ${String(e['cause'])} with ${meals} meals and ${drinks} drinks about [${where(Number(e['id']))}] ${trail(Number(e['id']))}`); } }
        }
        if (e.type === 'Slept') {
          count(e['onFloor'] === true ? 'slept.floor' : 'slept.bed');
          const id = Number(e['id']);
          const why = floors.get(id);
          if (e['onFloor'] === true && why !== undefined && Number(e['restored']) > 30) {
            const key = `floor ${id}`; const n = (nights.get(key) ?? 0) + 1; nights.set(key, n);
            if (n >= 3) fault(`dwarf ${id} slept on the floor ${n} times: ${why} [${trail(id)}]`);
          } else nights.delete(`floor ${id}`);
        }
        if (e.type === 'JobCancelled') { const key = `${String(e['jobType'])} ${String(e['target'])} (cancelled ${String(e['reason'])})`; dropped.set(key, (dropped.get(key) ?? 0) + 1); count(`gone.${String(e['jobType'])}.${String(e['reason'])}`); }
        if (/^(Sortie|Captive|Ransom|Caravan|Trade|Pyre|Buried|Wedding|Born|Migrants|Mood|Roof|CaveIn|Work|Fire|Item(Rotted|Broke)|Room|Building|Crop|Tile(Dug|Collapsed))/.test(e.type)) count(e.type);
      }
    });
  };
  const nights = new Map<string, number>();
  const known = new Set<EntityId>();
  const walk = (value: unknown, path: string, depth: number): void => {
    if (typeof value === 'number') { if (value > 1000 && known.has(value) && !ents().alive(value) && !HISTORY.test(path)) stale[path] = (stale[path] ?? 0) + 1; return; }
    if (value === null || typeof value !== 'object' || depth > 7 || ArrayBuffer.isView(value)) return;
    if (Array.isArray(value)) { for (const v of value) walk(v, `${path}[]`, depth + 1); return; }
    for (const [key, v] of Object.entries(value)) walk(v, `${path}.${/^\d+$/.test(key) ? '#' : key}`, depth + 1);
  };
  const where = (id: EntityId): string => { const t = tileOf(id); if (t < 0) return 'nowhere'; const b = ents().get(id, C.Brain); const n = ents().get(id, C.Needs); return `at ${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)} ${b?.behavior}/${b?.activity} job ${ents().get(id, C.Worker)?.jobId ?? '-'}${n === undefined ? '' : ` hunger ${Math.round(n.hunger)} thirst ${Math.round(n.thirst)} rest ${Math.round(n.rest)}`}`; };
  const jobText = (job: Job): string => `${board().typeId(job)} ${job.key} p${job.priority} ${job.state}${job.blockedReason === null ? '' : ` (${job.blockedReason})`} ${((w.tick - job.createdTick) / TICKS_PER_DAY).toFixed(1)}d old`;
  /** What each dwarf was at, a line for each change: the last of them go with a fault that names him. */
  const trails = new Map<EntityId, string[]>();
  const trail = (id: EntityId): string => (trails.get(id) ?? []).slice(-28).join('; ');
  const note = (id: EntityId): void => {
    const [b, n, t] = [ents().get(id, C.Brain), ents().get(id, C.Needs), tileOf(id)];
    if (b === undefined || n === undefined || t < 0) return;
    const job = board().jobs.get(ents().get(id, C.Worker)?.jobId ?? 0);
    const text = `${b.behavior}/${b.activity}${job === undefined ? '' : ` ${board().typeId(job)} ${job.state}`}`;
    const kept = trails.get(id) ?? [];
    if (kept.at(-1)?.split(' @')[0] !== text) trails.set(id, [...kept.slice(-60), `${text} @${w.tick % 1_000_000} ${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)} h${Math.round(n.hunger)} t${Math.round(n.thirst)} r${Math.round(n.rest)}`]);
  };
  /** Since when each has been so without a break. */
  const since = new Map<string, number>();
  const lasting = (key: string, holds: boolean): number => { if (!holds) { since.delete(key); return 0; } const from = since.get(key) ?? w.tick; since.set(key, from); return w.tick - from; };
  const wait = (kind: string, ticks: number, sample: string): void => { const old = waits[kind]; const d = Math.round(ticks / TICKS_PER_DAY * 10) / 10; waits[kind] = old === undefined ? { seen: 1, days: d, sample } : { seen: old.seen + 1, days: Math.max(old.days, d), sample: d > old.days ? sample : old.sample }; };
  type Eligible = { eligible(job: Job, id: EntityId): boolean };
  /** Why nobody takes up an open job: that some may, or the rule that keeps most of those with the labor from it. */
  const nobody = (job: Job): string => {
    const b = board() as unknown as Record<string, (...a: unknown[]) => unknown>;
    const why = new Map<string, number>();
    for (const id of people()) {
      if (b['eligible']!(job, id) === true) return 'some may';
      const labor = b['jobLabor']!(job) as number;
      const assigned = Number(job.data['assignedWorker'] ?? 0);
      const threat = b['avoidedThreatTile']!(id) as number;
      const rule = labor !== 0 && b['laborEnabled']!(id, labor) !== true ? '' : assigned !== 0 && assigned !== id ? 'kept for another' : b['isDown']!(id) === true ? 'down' : b['shelteredFrom']!(job, id) === true ? 'shelter'
        : threat >= 0 && b['avoidsThreat']!(job, threat, b['avoidedThreat']!(id)) === true ? 'threat' : b['beginsByFoe']!(job, id) === true ? 'begins by a foe' : b['heldByParty']!(job, id) === true ? 'party' : b['nearFire']!(job, id) === true || b['underFire']!(job, id) === true ? 'fire'
          : b['toolHeldElsewhere']!(job, id, labor) === true ? 'tool held elsewhere' : b['hasReachableStand']!(job, id) !== true ? 'no stand reached' : 'other';
      if (rule !== '') why.set(rule, (why.get(rule) ?? 0) + 1);
    }
    return `nobody may: ${[...why].sort((a, c) => c[1] - a[1])[0]?.[0] ?? 'no labor'}`;
  };
  /** An egg in its nest box is kept from the haulers by nobody's name, until it is collected or hatches. */
  const ours = (text: string): boolean => !NOT_OURS.test(text) && (!text.startsWith('item.reserved-flag-mismatch egg') || loose().some((id) => { const i = ents().get(id, C.Item)!; return i.type === itemsTable.index('egg') && (i.flags & ItemFlag.Reserved) !== 0 && i.reservedBy === 0 && typeOf(w.map.buildingAtTile(items().tileOf(id))) !== 'nest_box'; }));
  /** Several times a day: who stands about, and who lacks what is there. */
  const glance = (): void => {
    const alarm = world().readers.of<{ alert(): string }>('16').alert?.() ?? 'calm';
    // One who sulks may take a day off, and refuses jobs until it is over (15 § Sulks).
    const spirits = world().readers.of<MoraleReader>('15');
    const b = board();
    const open = Array.from(b.jobs.values()).filter((job) => job.state === 'open');
    const meals = items().countAvailable({ type: itemsTable.index('easy_meal') });
    const drinks = items().countAvailable({ type: itemsTable.index('drink') });
    for (const id of people()) {
      note(id);
      const brain = ents().get(id, C.Brain);
      const needs = ents().get(id, C.Needs);
      if (brain === undefined || needs === undefined) continue;
      const free = !b.isDown(id) && world().readers.of<{ canWork(id: EntityId): boolean }>('17').canWork(id) && (ents().get(id, C.Worker)?.jobId ?? 0) === 0 && (brain.behavior === 'idle' || brain.behavior === 'social') && brain.activity !== 'Fighting' && alarm === 'calm' && !spirits.dayOff(id);
      const work = free ? open.find((job) => (b as unknown as Eligible).eligible(job, id)) : undefined;
      const idle = lasting(`idle ${id}`, work !== undefined);
      if (idle > TICKS_PER_DAY / 2) fault(`dwarf ${id} has stood idle ${(idle / TICKS_PER_DAY).toFixed(1)} days beside ${jobText(work!)} [${where(id)} || ${trail(id)}]`);
      const wayTo = (x: number, y: number): boolean => w.pathing.connectivity.reachable(tileOf(id), w.index(x, y, HALL), 'walker');
      // One shut away from the stores (a coffin or a rack set in the passage): the game says so itself.
      const reaches = wayTo(SHAFT[0], SHAFT[1]) && box(39, 38, 1, 11).some(([x, y]) => wayTo(x, y));
      if (reaches) shutIn.delete(id); else shutIn.add(id);
      const well = !ents().has(id, C.Patient) && !b.isDown(id) && reaches && alarm === 'calm';
      if (lasting(`hungry ${id}`, needs.hunger >= 95 && meals > 10 && well) > TICKS_PER_DAY / 3) fault(`dwarf ${id} has gone hungry a third of a day with ${meals} meals about [${where(id)} || ${trail(id)}]`);
      if (lasting(`thirsty ${id}`, needs.thirst >= 95 && drinks > 10 && well) > TICKS_PER_DAY / 3) fault(`dwarf ${id} has gone thirsty a third of a day with ${drinks} drinks about [${where(id)} || ${trail(id)}]`);
    }
  };
  /** Once a day. */
  const look = (): void => {
    const b = board();
    for (const f of faultsOf(w.game, died, met)) if (ours(f)) fault(f);
    for (const [key, n] of dropped) { if (n > 24) fault(`work dropped ${n} times in a day: ${key} [${called.get(Number(key.split(' ')[1])) ?? wanting.get(key) ?? ''}]`); else if (n > 8) wait(`dropped ${key.replace(/ .*\(/, ' (')}`, n * TICKS_PER_DAY, key); }
    dropped.clear();
    for (const job of b.jobs.values()) {
      const age = lasting(`job ${job.id} ${job.state} ${job.blockedReason}`, true);
      const tries = taken.get(job.id) ?? 0;
      const old = w.tick - job.createdTick;
      if (tries > 12 && old > 3 * TICKS_PER_DAY) wait(`taken up again and again: ${b.typeId(job)}`, tries * TICKS_PER_DAY, `${tries} times, ${jobText(job)} [${(laidDown.get(job.id) ?? []).join('; ')}] ${JSON.stringify(job.data).slice(0, 160)}`);
      if (job.workerId === 0 && age > 4 * TICKS_PER_DAY) {
        const it = ents().get(job.target.ref, C.Item);
        const about = b.typeId(job) === 'give_crutch' || job.target.kind !== 'entity' || it === undefined ? '' : ` of ${nameOf(job.target.ref)} at ${items().tileOf(job.target.ref)} flags ${it.flags} by ${it.reservedBy} in ${it.carriedBy}/${it.containerId} rot ${it.rotStage} ${JSON.stringify(job.data)} ${JSON.stringify(job.inputs)}`;
        wait(`${b.typeId(job)} ${job.state} ${job.blockedReason ?? nobody(job)}${job.failedWalk === true ? ' (walked)' : ''}`, age, jobText(job) + about);
      }
    }
    for (const id of ents().with(C.Item)) {
      const item = ents().get(id, C.Item)!;
      // Loose on a tile that a building shuts: nobody can ever stand there to fetch it.
      const on = item.containerId === 0 && item.carriedBy === 0 && (item.flags & ItemFlag.Installed) === 0 ? ents().get(w.map.buildingAtTile(items().tileOf(id)), C.Building) : undefined;
      const shut = on?.state === 'built' && registry.table<{ id: string; passable?: boolean }>('buildings').byIndex(on.type)?.passable === false;
      if (lasting(`shut ${id}`, shut) > 2 * TICKS_PER_DAY) fault(`${nameOf(id)} lies for days under a ${typeOf(w.map.buildingAtTile(items().tileOf(id)))}, where nobody can stand`);
      const job = b.jobs.get(item.reservedBy);
      const held = lasting(`held ${id} ${item.reservedBy}`, job !== undefined && job.workerId === 0 && world().readers.of<{ alert(): string }>('16').alert?.() !== 'hearth');
      if (held > 1.5 * TICKS_PER_DAY) { wait(`held item for ${b.typeId(job!)} ${job!.state} ${job!.blockedReason ?? ''}`, held, `${nameOf(id)} for ${jobText(job!)}`); if (held > 5 * TICKS_PER_DAY && job!.data['threatSince'] === undefined && !nobody(job!).includes('shelter') && w.tick - job!.claimedTick > 3 * TICKS_PER_DAY) fault(`${nameOf(id)} ${id} kept ${(held / TICKS_PER_DAY).toFixed(1)} days for ${jobText(job!)}, which nobody has taken up (${nobody(job!)}) [${JSON.stringify(job!.data)} ${JSON.stringify(job!.inputs)} at ${items().tileOf(id)}, now ${w.tick}]`); }
    }
    for (const id of benches()) for (const [k, order] of ents().get(id, C.Workshop)!.orders.entries()) {
      const recipe = shops().recipe?.(order.recipe) as { id: string } | undefined;
      if (recipe === undefined) continue;
      const run = shops().isRunnable(recipe.id, id, order);
      if (run.runnable && order.mode === 'maintain') continue;
      const idle = lasting(`order ${id} ${k} ${recipe.id} ${run.reason}`, true);
      const bench = ents().get(id, C.Workshop)!;
      if (idle > 5 * TICKS_PER_DAY) wait(`order ${run.runnable ? `runnable${bench.suspended ? ' suspended' : ''}${bench.assignedWorker === 0 ? '' : ' assigned'}` : String(run.reason).replace(/\d+/g, 'N')}`, idle, `${recipe.id} at ${typeOf(id)} ${id}, ${bench.lastBlockedReason ?? ''} ${bench.outOfReach === undefined ? '' : `out of reach ${JSON.stringify(bench.outOfReach)}`} ${ents().get(id, C.Building)!.state} bench job ${bench.currentJobId === 0 ? 'none' : b.jobs.has(bench.currentJobId) ? jobText(b.jobs.get(bench.currentJobId)!) : 'gone'}`);
    }
    for (const id of benches()) { const bench = ents().get(id, C.Workshop)!; if (bench.currentJobId !== 0 && !b.jobs.has(bench.currentJobId)) fault(`${typeOf(id)} ${id} waits for a job that is gone`); if (bench.assignedWorker !== 0 && !ents().alive(bench.assignedWorker)) fault(`${typeOf(id)} ${id} is kept for the dead`); if (bench.assignedWorker !== 0 && ents().has(bench.assignedWorker, C.Away) && lasting(`awaybench ${id}`, true) > 10 * TICKS_PER_DAY) wait('bench kept for one who is away', lasting(`awaybench ${id}`, true), typeOf(id)); }
    for (const id of buildings()) { const bld = ents().get(id, C.Building)!; if (bld.state === 'built') continue; const age = lasting(`building ${id}`, true); if (age > 6 * TICKS_PER_DAY) { const job = b.byKey(`build:${id}`) ?? b.byKey(`deconstruct:${id}`); if (job === undefined && bld.state !== 'ruined') fault(`${typeOf(id)} ${id} is ${bld.state} and no work stands for it`); } }
    // What lies about with a place for it: hauling has forgotten it.
    for (const id of ents().allIds()) known.add(id);
    for (const type of ents().componentTypes()) if (!/^(Item|Creature|Skills|Attributes|Position|Motion|Mood|Family|Relations|Personality)$/.test(type.name)) for (const id of ents().with(type as never)) if (ents().alive(id)) walk(ents().get(id, type as never), type.name, 0);
    for (const s of world().scheduler.inOrder()) walk(s.serialize(), s.id, 0);
  };
  const watch = (): (() => void) => watchInvariants(w.game, (found) => { for (const f of found) if (ours(`${f.inv} ${f.cls}`)) fault(`${f.inv} ${f.cls}: ${f.samples[0] ?? ''}`); });

  hear(w.game);
  let release = watch();
  let seen = 0;
  for (let day = 0; day < days && faults.length < 40; day += 1) {
    keep();
    options.each?.(w, day);
    if (options.quiet !== true) for (let k = 4 + roll(7); k > 0; k -= 1) deed();
    answer();
    w.step(1);
    const save = roundTrip(w.game, { worldMap: h.world }).game;
    if (save.hash() !== w.game.hash()) fault(`the save is not the game: ${stateDiff(w.game, save, 3).map((d) => JSON.stringify(d)).join().slice(0, 400)}`);
    if (day % beside === 0) {
      const n = TICKS_PER_DAY + 7;
      // Side by side by the hour, so that the first difference is seen where it begins.
      for (let left = n; left > 0 && save.hash() === w.game.hash(); left -= 50) {
        w.step(Math.min(50, left));
        save.step(Math.min(50, left));
      }
      count('beside');
      if (save.hash() !== w.game.hash()) fault(`the save plays on another way by ${w.tick}: ${stateDiff(w.game, save, 4).map((d) => JSON.stringify(d)).join().slice(0, 500)}`);
      if (roll(2) === 0) { release(); continueInvariantObservations(w.game, save); w.replaceGame(save); hear(save); release = watch(); }
    } else for (let left = TICKS_PER_DAY; left > 0; left -= 100) { w.step(100); glance(); if (options.quiet !== true && roll(6) === 0) { deed(); w.step(1); } }
    look();
    for (const line of h.lines.slice(seen)) if (/[{}]|undefined|NaN|\bnull\b|  /.test(line)) fault(`line "${line}"`);
    seen = h.lines.length;
  }
  release();
  for (const f of checkInvariants(w.game)) if (ours(`${f.inv} ${f.cls}`)) fault(`${f.inv} ${f.cls}: ${f.samples[0] ?? ''}`);
  count('days', days);
  count('people', people().length);
  return { faults, counts, stale, waits, story };
}
