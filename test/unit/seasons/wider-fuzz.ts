/**
 * A hall that trades, farms, breeds, feasts, appoints and befriends, played by chance through the seasons (the wider hall's review,
 * 2026-12-26). `test/unit/jobs/days-fuzz.ts` is the same for the day's work, `test/unit/sorties/raids-fuzz.ts` for raids.
 *
 * The land, its cold and its traits, the season it begins in and every deed are drawn from the seed. What must hold: nobody of the
 * hall is what he is not (a goblin of the fortress, a child with a title), families and friends name each other and the living, no
 * people's goods are left behind, no beast is owned by nobody, no field stands sown with what cannot grow, no food rots in store
 * unseen, no line is told over and over, and a save is the same game.
 */

import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as Z, type HeadlessGame } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items';
import type { JobBoard, JobsReader } from '@systems/jobs';
import type { MoraleReader } from '@systems/morale';
import type { PlantsReader } from '@systems/plants';
import { spawnHostileMember } from '@systems/threats/parties';
import type { TradeReader } from '@systems/trade/reader';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { checkInvariants, continueInvariantObservations, watchInvariants } from '../../scenarios/invariants';
import { stateDiff } from '../../scenarios/save-shadow';
import { TestWorld } from '../../scenarios/test-world';
import { dice } from '../sorties/raids-fuzz';

export interface WiderRun {
  readonly faults: string[];
  readonly counts: Record<string, number>;
  /** Every kind of event that came to pass, every thought anybody had and every line's first words: what is in none of many halls never happens. */
  readonly events: Record<string, number>;
  readonly thoughts: Record<string, number>;
  readonly lines: Record<string, number>;
  /** What lasted long: to be read, not a fault by itself. */
  readonly waits: Record<string, { days: number; sample: string }>;
  readonly story: string[];
}

export interface WiderOptions {
  readonly seed: number;
  readonly days: number;
  /** Every so many days the save and the game are played on side by side. */
  readonly beside?: number;
  readonly quiet?: boolean;
  /** Told of every event as it comes, for one who looks for a cause. */
  readonly spy?: (event: GameEvent, game: HeadlessGame) => void;
}

/** What the checker says of a hall made by hand, and not of these rules; and one who hides from a wild beast at the door hides for as long as it is there (10 § Behavior selection). */
const NOT_OURS = /^(party\.active-over-10d|caravan\.present-over-20d|wealth\.|stock\.(?!available)|holder\.patient-bed-gone|patient\.zone-missing|dwarf\.flee-1d-no-hostile-on-map|dwarf\.frozen-2d work\/Work of inspiration|item\.reserved-flag-mismatch (egg|honeycomb|rotten))/;

const FARM = Z - 1;
const HALL = Z - 4;
const SHAFT = [48, 44] as const;
const ROOMS: readonly (readonly [number, number, number, number, number])[] = [
  [44, 40, 12, 9, FARM], [57, 41, 8, 8, FARM], [56, 44, 1, 1, FARM],
  [41, 38, 16, 11, HALL], [48, 49, 1, 1, HALL], [36, 50, 25, 12, HALL], [40, 43, 1, 1, HALL], [28, 38, 12, 11, HALL],
  [57, 43, 13, 1, HALL], ...[58, 62, 66].flatMap((x): [number, number, number, number, number][] => [[x, 39, 3, 3, HALL], [x + 1, 42, 1, 1, HALL], [x + 1, 44, 1, 1, HALL], [x, 45, 3, 3, HALL]]),
  [35, 55, 1, 1, HALL], [27, 52, 8, 7, HALL],
];
const BENCHES = ['still', 'kitchen', 'farmers_workshop', 'butcher', 'carpenter', 'mason', 'craftdwarf', 'loom', 'clothier', 'mechanic', 'tannery', 'leatherworks'] as const;
const LANDS = ['temperate_grassland', 'temperate_grassland', 'temperate_forest', 'temperate_hills', 'taiga', 'cold_steppe', 'savanna', 'tundra', 'desert', 'wetland', 'tropical_forest', 'badlands'] as const;
const TRAITS = ['frostmarrow', 'thunderhead', 'twilight_pass', 'beastwood', 'glasslands'] as const;
const STOCK = ['goat', 'sheep', 'cow', 'pig', 'chicken', 'goose', 'dog', 'cat', 'yak', 'camel', 'reindeer', 'musk_ox', 'horse', 'mule'] as const;
const CAUGHT = ['wolf', 'fox', 'brown_bear', 'gloam_warrior', 'hillfolk_bandit', 'badger', 'giant_cave_spider', 'glow_beetle', 'aurochs', 'boar', 'cat'] as const;
const CIVS = ['hillfolk', 'mountainhome', 'wildwood'] as const;
const STORES: readonly (readonly [string, string, number])[] = [
  ['log', 'oak', 12], ['raw_stone', 'granite', 12], ['stone_block', 'granite', 12], ['cloth', 'flax_cloth', 8], ['leather_piece', 'leather', 6], ['barrel', 'oak', 8], ['bucket', 'oak', 2],
  ['plant_food', 'barley', 30], ['plant_food', 'hops', 12], ['honeycomb', 'honey', 6], ['raw_meat', 'goat_meat', 20], ['raw_fish', 'trout_meat', 10], ['milk', 'milk', 6], ['raw_hide', 'leather', 4], ['thread', 'flax_thread', 6], ['potash', 'potash', 8], ['cage', 'oak', 3], ['mechanism', 'granite', 3], ['coffin', 'granite', 2], ['bandage', 'flax_cloth', 6], ['splint', 'oak', 3], ['statue', 'granite', 1], ['bone_pile', 'bone', 6], ['salt', 'salt', 6],
];

const box = (x: number, y: number, w: number, h: number): [number, number][] => Array.from({ length: w * h }, (_, k) => [x + (k % w), y + Math.floor(k / w)]);

export function playSeasons(options: WiderOptions): WiderRun {
  const { seed, days } = options;
  const beside = options.beside ?? 9;
  const roll = dice(`wider/${seed}`);
  const pick = <T>(from: readonly T[]): T | undefined => (from.length === 0 ? undefined : from[roll(from.length)]);
  const some = <T>(from: readonly T[]): T => from[roll(from.length)] as T;
  const biome = some(LANDS);
  const traits = roll(3) === 0 ? [some(TRAITS)] : [];
  const temper = roll(5);
  const startTick = (roll(3)) * TICKS_PER_YEAR + roll(112) * TICKS_PER_DAY;
  const w = new TestWorld({ seed: `wider-${seed}`, world: 'flat-test', embark: 'none', startTick, spec: { ...FLAT_TEST_SPEC, biome, traits, temper, peril: roll(3) } });
  const faults: string[] = [];
  const counts: Record<string, number> = {};
  const events: Record<string, number> = {};
  const thoughts: Record<string, number> = {};
  const told: Record<string, number> = {};
  const waits: Record<string, { days: number; sample: string }> = {};
  const story: string[] = [`${biome} ${traits.join()} temper ${temper} from day ${startTick / TICKS_PER_DAY}`];
  const count = (what: string, n = 1): void => { counts[what] = (counts[what] ?? 0) + n; };
  const now = (): string => (w.tick / TICKS_PER_DAY).toFixed(1);
  const tell = (what: string): void => { story.push(`${now()} ${what}`); const words = what.split(' '); count(words[0]!); const why = words[words.length - 1]!; if (/^[a-z]+_[a-z_]+$/.test(why)) count(`refused.${words[0]}.${why}`); };
  const seenFaults = new Set<string>();
  const fault = (text: string): void => {
    const plain = text.replace(/\d+/g, 'N').replace(/ \[.*$/, '');
    if (faults.length >= 40 || seenFaults.has(plain)) return;
    seenFaults.add(plain);
    faults.push(`day ${now()}: ${text} || ${story.slice(-5).join(' | ')}`);
  };
  const wait = (kind: string, ticks: number, sample: string): void => { const d = Math.round(ticks / TICKS_PER_DAY * 10) / 10; if ((waits[kind]?.days ?? 0) < d) waits[kind] = { days: d, sample }; };
  const world = (): HeadlessGame['world'] => w.game.world;
  const ents = (): HeadlessGame['world']['entities'] => world().entities;
  const registry = w.game.registry;
  const itemsTable = registry.table<{ id: string }>('items');
  const materials = registry.table<{ id: string }>('materials');
  const creatures = registry.table<{ id: string; diet?: string }>('creatures');
  const plantsTable = registry.table<{ id: string; kind: string; seasons?: number[] }>('plants');
  const thoughtTable = registry.table<{ id: string }>('thoughts');
  const items = (): ItemsReader => world().readers.of<ItemsReader>('13');
  const homes = (): BuildingsReader => world().readers.of<BuildingsReader>('14');
  const market = (): TradeReader => world().readers.of<TradeReader>('20');
  const fields = (): PlantsReader => world().readers.of<PlantsReader>('07');
  const folk = (): DwarvesReader => world().readers.of<DwarvesReader>('10');
  const board = (): JobBoard => world().services.jobs as unknown as JobBoard;
  const ctx = (id = '18'): TickContext => (world() as unknown as { tickContext(s: unknown): TickContext }).tickContext(world().scheduler.byId(id));
  const command = (cmd: Record<string, unknown>): string => { const r = world().applyCommand(cmd as never); return r.ok ? 'ok' : r.reason; };
  const people = (): EntityId[] => folk().list().slice().sort((a, b) => a - b);
  const animals = (): EntityId[] => ents().with(C.Tame).filter((id) => ents().alive(id) && ents().get(id, C.Creature)?.faction === 'fortress').sort((a, b) => a - b);
  const species = (id: EntityId): string => creatures.byIndex(ents().get(id, C.Creature)?.species ?? 0)?.id ?? '';
  const typeOf = (id: EntityId): string => homes().get(id)?.typeId ?? '';
  const nameOf = (id: EntityId): string => { const i = ents().get(id, C.Item); return i === undefined ? String(id) : `${materials.byIndex(i.material)?.id} ${itemsTable.byIndex(i.type)?.id}`; };
  const zones = (type?: string): EntityId[] => (type === undefined ? ents().with(C.Zone).slice().sort((a, b) => a - b) : homes().zonesOfType(type));
  const built = (): EntityId[] => ents().with(C.Building).filter((id) => ents().get(id, C.Building)!.state === 'built').sort((a, b) => a - b);
  const loose = (): EntityId[] => ents().with(C.Item).filter((id) => { const i = ents().get(id, C.Item)!; return i.carriedBy === 0 && (i.flags & (ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Owned | ItemFlag.Installed)) === 0; }).sort((a, b) => a - b);
  const walks = (t: TileIndex): boolean => w.pathing.graph.passable(t, 'walker');
  const dug = (z = HALL): TileIndex => { for (let k = 0; k < 400; k += 1) { const t = w.index(26 + roll(46), 34 + roll(32), z); if (walks(t) && w.map.kindAt(t) === TileKind.Floor) return t; } return w.index(SHAFT[0] + 2, SHAFT[1], z); };
  const yard = (): TileIndex => { for (let k = 0; k < 400; k += 1) { const t = w.index(20 + roll(56), 20 + roll(56), Z); if (walks(t) && w.map.kindAt(t) === TileKind.Floor) return t; } return w.index(50, 50, Z); };
  const boxAt = (t: TileIndex, most: number, least = 1): TileIndex[] => { const [x, y, z] = [w.map.xOf(t), w.map.yOf(t), w.map.zOf(t)]; return box(x, y, least + roll(most), least + roll(most)).filter(([a, b]) => a > 1 && b > 1 && a < w.map.w - 2 && b < w.map.h - 2).map(([a, b]) => w.index(a, b, z)); };
  const strings = new Strings(registry);
  const log = new AnnouncementLog(strings, registry);
  log.register(world().registrations.announcements);

  // ---------- the hall ----------
  for (const [x, y, rw, rh, z] of ROOMS) w.digRoom(x, y, z, rw, rh);
  w.carve(w.index(SHAFT[0], SHAFT[1], Z), TileKind.StairsDown);
  for (let z = Z - 1; z > HALL; z -= 1) w.carve(w.index(SHAFT[0], SHAFT[1], z), TileKind.StairsUpDown);
  w.carve(w.index(SHAFT[0], SHAFT[1], HALL), TileKind.StairsUp);
  for (const [x, y, rw, rh, z] of ROOMS) for (const [a, b] of box(x - 1, y - 1, rw + 2, rh + 2)) w.discover(w.index(a, b, z));
  w.step(1);
  const put = (type: string, x: number, y: number, z = HALL, material: string | number = 'granite'): EntityId => { try { return w.build(type, w.index(x, y, z), material); } catch { count(`unbuilt.${type}`); return 0; } };
  put('hearth', 48, 40);
  for (let k = 0; k < 4; k += 1) { put('table', 43 + 3 * k, 46, HALL, 'oak'); put('chair', 44 + 3 * k, 46, HALL, 'oak'); put('chair', 42 + 3 * k, 46, HALL, 'oak'); }
  for (const [k, type] of BENCHES.entries()) put(type, 37 + 5 * (k % 5), 51 + 4 * Math.floor(k / 5));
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
  put('trade_depot', 56, 56, Z); put('kennel', 40, 60, Z); put('well', 66, 52, Z);
  put('nest_box', 34, 48); put('nest_box', 35, 48); put('beehive', 36, 36, Z, 'oak');
  const crops = plantsTable.ids().filter((p) => plantsTable.byId(p)!.kind === 'crop');
  const cave = plantsTable.ids().filter((p) => plantsTable.byId(p)!.kind === 'cave_crop');
  const sow = (plot: EntityId, from: readonly string[]): void => { for (let s = 0; s < 4; s += 1) for (let k = 0; k < 4; k += 1) if (command({ type: 'SetPlotCrop', zoneId: plot, season: s, speciesId: some(from) }) === 'ok') break; };
  const plotAt = (x: number, y: number, pw: number, ph: number, z: number, from: readonly string[]): void => { const tiles = box(x, y, pw, ph).map(([a, b]) => w.index(a, b, z)).filter((t) => homes().zoneAt(t) === 0 && homes().zoneTileQualifies('farm_plot', t)); if (tiles.length > 0) sow(w.zone('farm_plot', tiles), from); };
  plotAt(50, 41, 5, 7, FARM, cave); plotAt(58, 42, 6, 6, FARM, cave); plotAt(30, 26, 6, 5, Z, crops); plotAt(38, 26, 5, 5, Z, crops);
  for (const [x, y] of [[62, 24], [24, 60]] as const) { const tiles = box(x, y, 12, 12).map(([a, b]) => w.index(a, b, Z)).filter((t) => homes().zoneAt(t) === 0 && homes().zoneTileQualifies('pasture', t)); if (tiles.length > 0) w.zone('pasture', tiles); }
  // A wood, its bushes and a pond.
  const plantIds = (kind: string): string[] => plantsTable.ids().filter((id) => plantsTable.byId(id)!.kind === kind && materials.has(id));
  const grow = (kind: TileKind, id: string, t: TileIndex): void => { if (homes().zoneAt(t) === 0 && w.map.kindAt(t) === TileKind.Floor && homes().at(t) === 0) world().services.terrain.setKind(t, kind, materials.index(id)); };
  for (let k = 0; k < 40; k += 1) grow(TileKind.Tree, some(plantIds('tree')), w.index(66 + roll(12), 38 + roll(30), Z));
  for (let k = 0; k < 60; k += 1) grow(TileKind.Shrub, some(plantIds('shrub')), w.index(20 + roll(56), 34 + roll(40), Z));
  for (const [x, y] of box(44, 72, 7, 3)) { const t = w.index(x, y, Z); const under = w.index(x, y, Z - 1); w.carve(t, TileKind.Open); w.carve(under, TileKind.Floor); w.setFluid(under, 7, 'water', true); w.discover(under); }
  w.zone('fishing', box(44, 71, 7, 1).map(([a, b]) => w.index(a, b, Z)).filter((t) => homes().zoneAt(t) === 0 && homes().zoneTileQualifies('fishing', t)));
  w.zone('meeting_area', box(47, 41, 3, 2).map(([a, b]) => w.index(a, b, HALL)));
  const skills = ['brewing', 'cooking', 'farming', 'farming', 'butchery', 'animal_care', 'animal_training', 'carpentry', 'masonry', 'crafting', 'medicine', 'hunting', 'trading', 'mining', 'fishing', 'herbalism', 'engraving', 'woodcutting'];
  /** Newcomers do not appear inside what has been built there since. */
  const free = (t: TileIndex): TileIndex => (walks(t) ? t : dug());
  const settle = (n: number): void => { for (let k = 0; k < n; k += 1) w.spawnDwarf({ at: roll(2) === 0 ? free(w.index(42 + roll(6), 43, HALL)) : yard(), ageYears: roll(6) === 0 ? 4 + roll(15) : 20 + roll(80), skills: { [skills[k % skills.length]!]: 2 + roll(6), [some(skills)]: 1 + roll(4) } }); };
  settle(16);
  // Two masters, whose best work is looked at.
  for (const skill of ['engraving', 'crafting']) w.spawnDwarf({ at: yard(), ageYears: 90, skills: { [skill]: 18 } });
  const herd = (kind: string, sex: 0 | 1): EntityId => { const id = w.spawnTame(kind, yard(), { sex }); if (creatures.byId(kind)?.diet === 'grazer') { const field = pick(zones('pasture')); if (field !== undefined) command({ type: 'AssignPasture', animalId: id, zoneId: field }); } return id; };
  for (const kind of [some(STOCK), some(STOCK), 'chicken', some(['dog', 'cat'])]) { herd(kind, 0); herd(kind, 0); herd(kind, 1); }
  w.step(1);
  for (const [type, recipeId, threshold] of [['still', 'brew', 40], ['still', 'brew_mead', 20], ['kitchen', 'cook_easy_meal', 40], ['kitchen', 'cook_fine_meal', 10], ['carpenter', 'make_barrel', 4], ['tannery', 'tan_hide', 5], ['farmers_workshop', 'press_honeycomb', 3], ['loom', 'weave_cloth', 6], ['clothier', 'make_bandages', 4], ['craftdwarf', 'make_mug_stone', 6]] as const) { const id = homes().byType(type)[0]; if (id !== undefined) count(`standing.${command({ type: 'AddWorkOrder', workshopId: id, order: { recipeId, mode: 'maintain', threshold, priority: 5 } })}`); }

  const lay = (type: string, material: string, n: number, at: TileIndex): EntityId => { if (!itemsTable.has(type) || !materials.has(material)) { count(`nosuch.${type}.${material}`); return 0; } return w.spawnItem(type, material, at, n, type === 'easy_meal' || type === 'drink' ? 1 : undefined); };
  const keep = (): void => {
    const at = (): TileIndex => { const x = 41 + roll(8); for (const y of [44, 43, 42, 41]) if (walks(w.index(x, y, HALL))) return w.index(x, y, HALL); return dug(); };
    for (const [good, material] of [['easy_meal', 'dimcap'], ['drink', 'ale']] as const) if (items().countAvailable({ type: itemsTable.index(good) }) < 50) lay(good, material, 50, at());
    for (const [type, material, n] of STORES) if (itemsTable.has(type) && items().countAvailable({ type: itemsTable.index(type) }) < 2 && roll(2) === 0) lay(type, material, n, at());
    const seedType = itemsTable.has('seed') ? 'seed' : 'seeds';
    for (const p of [...crops, ...cave]) if (roll(12) === 0 && materials.has(p) && items().countAvailable({ type: itemsTable.index(seedType), materialId: materials.index(p) }) < 4) lay(seedType, p, 12, at());
    if (people().length < 12) settle(4);
    if (animals().length < 5) { const kind = some(STOCK); herd(kind, 0); herd(kind, 1); }
  };

  // ---------- what the player may do ----------
  /** A cage with a creature in it, as a cage trap leaves one. */
  const caught = (): void => {
    const kind = some(CAUGHT.filter((k) => creatures.has(k)));
    const at = roll(2) === 0 ? dug() : yard();
    // Not on a trap of the hall's, which would catch it as well.
    if (homes().at(at) !== undefined) return;
    const cage = lay('cage', 'oak', 1, at);
    if (cage === 0) return;
    const faction = kind === 'gloam_warrior' ? 'hostile:gloam' : kind === 'hillfolk_bandit' ? 'hostile:bandits' : 'wild';
    const id = kind === 'gloam_warrior' ? spawnHostileMember(world(), registry, world().rngFor('18'), 0, 'gloam_warrior', 'warrior', at, 1, true) : w.spawnCreature(kind, at, faction);
    const creature = ents().get(id, C.Creature)!;
    (world().services.spatial as unknown as { remove(id: EntityId, at: TileIndex): void }).remove(id, at);
    ents().remove(id, C.Position);
    ents().add(id, C.Creature, { ...creature, cagedIn: cage });
    world().services.items?.setOccupant?.(cage, id);
    world().emit({ type: 'CreatureCaged', creatureId: id, cageItemId: cage, trapId: 0 } as never);
    tell(`caught ${kind} ${faction}`);
  };
  const caged = (): EntityId[] => ents().with(C.Item).filter((id) => (ents().get(id, C.Item)!.occupantId ?? 0) !== 0);
  const recipes = registry.table<{ id: string; workshop: string }>('recipes');
  const wanted = ['log', 'bar', 'plant_food', 'cage', 'barrel', 'seed', 'cloth', 'goat', 'dog', 'cat', 'drink', 'chicken'].filter((t) => itemsTable.has(t) || creatures.has(t));
  const deeds: readonly (readonly [number, () => void])[] = [
    // Trade and the world.
    [2, () => { const t = world().scheduler.byId('20') as unknown as { active: unknown; arrive(c: TickContext, civ: string): void }; if (t.active !== null) return; const civ = some(CIVS); t.arrive(ctx('20'), civ); tell(`caravan ${civ}`); }],
    [6, () => { const depot = homes().depots()[0]; const ids = Array.from({ length: 1 + roll(5) }, () => pick(roll(4) === 0 ? caged() : loose())).filter((id): id is EntityId => id !== undefined); if (depot !== undefined && ids.length > 0) tell(`todepot ${ids.map(nameOf).join('+')} ${command({ type: roll(6) === 0 ? 'RemoveFromDepot' : 'MoveToDepot', depotId: depot, itemIds: ids })}`); }],
    [10, () => {
      const van = market().activeCaravan(); if (van?.depotId === undefined) return;
      if (!market().sessionOpen()) { tell(`trade ${command({ type: 'TradeOpen', depotId: van.depotId })}`); return; }
      if (roll(12) === 0) { tell(`tradecancel ${command({ type: 'TradeCancel' })}`); return; }
      const mine = market().depotItems(); const theirs = market().merchantItems();
      const give = mine.filter(() => roll(2) === 0); const cages = theirs.filter((id) => (ents().get(id, C.Item)?.occupantId ?? 0) !== 0);
      const take = roll(4) === 0 ? [] : [...new Set([pick(theirs), pick(cages)].filter((id): id is EntityId => id !== undefined))];
      const [done, gifts] = [events['TradeCompleted'] ?? 0, events['GiftGiven'] ?? 0];
      const said = command({ type: 'TradeOffer', give, take });
      tell(`offer ${give.map(nameOf).join('+')} for ${take.map((id) => `${nameOf(id)}${(ents().get(id, C.Item)?.occupantId ?? 0) === 0 ? '' : ` of ${species(ents().get(id, C.Item)!.occupantId!)}`}`).join('+')} ${said}`);
      // An offer worth too little is heard and refused: `ok`, and nothing changes hands.
      if (said === 'ok') { w.step(1); if ((events['TradeCompleted'] ?? 0) === done && (events['GiftGiven'] ?? 0) === gifts) { count('refused.offer.value'); return; } for (const id of give) if (ents().alive(id) && ents().get(id, C.Item)?.type !== undefined && (ents().get(id, C.Item)!.flags & ItemFlag.Merchant) === 0) fault(`${nameOf(id)} was given and is not theirs`); for (const id of take) if ((ents().get(id, C.Item)!.flags & ItemFlag.Merchant) !== 0) fault(`${nameOf(id)} was taken and is still theirs`); }
    }],
    [2, () => tell(`requests ${command({ type: 'SetRequests', civ: some(CIVS), entries: Array.from({ length: roll(4) }, () => ({ itemType: some(wanted), priority: 1 + roll(3) })) })}`)],
    // Farms.
    [5, () => { const id = pick(zones('farm_plot')); if (id !== undefined) { const outside = fields().plotKind(id) === 'surface'; const s = roll(4); const kind = some([0, ...(roll(6) === 0 ? [...crops, ...cave] : outside ? crops : cave)]); tell(`crop ${kind} ${s} ${command({ type: 'SetPlotCrop', zoneId: id, season: s, speciesId: kind })}`); } }],
    [2, () => { const id = pick(zones('farm_plot')); if (id !== undefined) tell(`fertilize ${command({ type: 'SetZoneSetting', zoneId: id, key: 'fertilize', value: roll(3) > 0 })}`); }],
    [2, () => { const under = roll(2) === 0; const tiles = boxAt(under ? dug(FARM) : yard(), 6, 2).filter((t) => homes().zoneAt(t) === 0 && homes().zoneTileQualifies('farm_plot', t)); if (tiles.length === 0 || zones('farm_plot').length > 6) return; const said = command({ type: 'CreateZone', zoneType: 'farm_plot', tiles }); tell(`plot ${said}`); const id = homes().zoneAt(tiles[0]!); if (said === 'ok' && id !== 0) sow(id, under ? cave : crops); }],
    [2, () => { const id = pick(zones(some(['farm_plot', 'pasture', 'stockpile']))); if (id === undefined) return; const tiles = ents().get(id, C.Zone)!.tiles as TileIndex[]; tell(`resize ${homes().zone(id)?.type} ${command({ type: 'ResizeZone', zoneId: id, tiles: tiles.slice(0, 1 + roll(tiles.length)) })}`); }],
    [1, () => { const id = pick(zones(some(['farm_plot', 'pasture', 'meeting_area', 'bedroom', 'tomb', 'hospital']))); if (id !== undefined) tell(`unzone ${homes().zone(id)?.type} ${command({ type: 'RemoveZone', zoneId: id })}`); }],
    [2, () => { const [kind, on] = some([['chop', TileKind.Tree], ['gather', TileKind.Shrub]] as const); const tiles = boxAt(w.index(20 + roll(50), 30 + roll(40), Z), 16, 8).filter((t) => w.map.kindAt(t) === on); if (tiles.length > 0) tell(`${kind} ${command({ type: 'Designate', kind, priority: 5, tiles })}`); }],
    [2, () => { const t = pick(ents().with(C.Crop).map((id) => ents().get(id, C.Crop)!.tile)); if (t !== undefined) tell(`harvest ${command({ type: roll(4) === 0 ? 'UndoDesignation' : 'DesignateHarvest', tiles: [t] })}`); }],
    [1, () => { const type = some(['gather', 'fishing', 'compost', 'pasture', 'pasture', 'bedroom', 'tomb', 'dining_hall', 'meeting_area']); const out = ['gather', 'pasture', 'fishing'].includes(type); const tiles = boxAt(out ? yard() : dug(), 8, 2).filter((t) => homes().zoneAt(t) === 0 && homes().zoneTileQualifies(type, t)); if (tiles.length > 0) tell(`zone ${type} ${command({ type: 'CreateZone', zoneType: type, tiles })}`); }],
    [5, () => { const id = pick(ents().with(C.Workshop).filter((b) => ents().get(b, C.Building)?.state === 'built')); if (id === undefined) return; const recipe = pick(recipes.ids().map((r) => recipes.byId(r)!).filter((r) => r.workshop === typeOf(id))); if (recipe !== undefined) tell(`order ${recipe.id} ${command({ type: 'AddWorkOrder', workshopId: id, order: { recipeId: recipe.id, mode: 'once', remaining: 1 + roll(3), threshold: 0, priority: 1 + roll(9) } })}`); }],
    [2, () => tell(`feast ${command({ type: 'AddWorkOrder', workshopId: homes().byType('kitchen')[0] ?? 0, order: { recipeId: 'cook_feast', mode: 'once', remaining: 1, threshold: 0, priority: 9 } })}`)],
    [1, () => { world().emit({ type: 'TileIgnited', tile: roll(3) === 0 ? dug() : yard(), dwarfId: 0, set: true } as never); tell('fire'); }],
    [1, () => { const state = some(['clear', 'rain', 'storm', 'fog', 'snow', 'cold_snap', 'heatwave']); try { w.forceWeather(state as never); tell(`weather ${state}`); } catch { count('noweather'); } }],
    [1, () => { try { w.forceWeather(null); tell('weather own'); } catch { count('noweather'); } }],
    // Animals.
    [12, () => { const id = pick(animals()); if (id === undefined) return; const cmd = some([
      { type: 'AssignPasture', animalId: id, zoneId: pick([0, ...zones('pasture')]) ?? 0 }, { type: 'AssignPasture', animalId: id, zoneId: pick(zones('pasture')) ?? 0 }, { type: 'MarkSlaughter', animalId: id }, { type: 'UnmarkSlaughter', animalId: id }, { type: 'SellAnimal', animalId: id, on: true }, { type: 'SellAnimal', animalId: id, on: true }, { type: 'SellAnimal', animalId: id, on: false },
      { type: 'TrainAnimal', animalId: id, kind: some(['war', 'hunting']) }, { type: 'AssignAnimal', animalId: id, dwarfId: pick([0, ...people()]) ?? 0 }, { type: 'NameAnimal', animalId: id, name: some(['Moss', 'Bramble', 'Old Tom']) }]); tell(`animal ${cmd.type} ${species(id)} ${command(cmd)}`); }],
    [1, () => tell(`cap ${command({ type: 'SetBreedingCap', species: some(STOCK), cap: roll(20) })}`)],
    [1, () => tell(`hunt ${command({ type: 'SetHuntable', species: some(['deer', 'boar', 'hare', 'wolf', 'fox'].filter((s) => creatures.has(s))), on: roll(4) > 0 })}`)],
    [2, () => { const kind = some(STOCK); herd(kind, 0); if (roll(2) === 0) herd(kind, 1); tell(`newanimal ${kind}`); }],
    [2, caught],
    [3, () => { const cage = pick(caged()); if (cage !== undefined) tell(`cage ${species(ents().get(cage, C.Item)!.occupantId!)} ${command({ type: some(['TameCaged', 'TameCaged', 'ReleaseCaged']), cageId: cage })}`); }],
    [2, () => { const cage = pick(caged()); if (cage !== undefined) tell(`showcage ${command({ type: 'PlaceBuilding', buildingType: 'cage_building', origin: dug(), orientation: 0, materialChoice: 0, cageId: cage })}`); }],
    [2, () => { const type = some(['nest_box', 'beehive', 'cage_trap', 'chain_post', 'bed', 'chair', 'table', 'cabinet', 'statue', 'coffin', 'memorial_slab', 'pyre', 'candle_stand', 'drying_rack']); tell(`place ${type} ${command({ type: 'PlaceBuilding', buildingType: type, origin: ['beehive', 'cage_trap', 'pyre'].includes(type) ? yard() : dug(), orientation: 0, materialChoice: 0 })}`); }],
    [1, () => { const id = pick(built().filter((b) => typeOf(b) !== 'hearth')); if (id !== undefined) tell(`takeapart ${typeOf(id)} ${command({ type: 'DeconstructBuilding', buildingId: id })}`); }],
    // The hall's people.
    [3, () => { const id = roll(6) === 0 ? 0 : pick(people()) ?? 0; const title = some(['thane', 'thane', 'warden', 'broker', 'chief_medic']); const child = id !== 0 && folk().isChild(id); const said = command({ type: 'AssignTitle', dwarfId: id, title }); tell(`title ${title} ${said}`); if (child && said === 'ok') fault(`a child was made ${title}`); }],
    [3, () => { const id = pick(zones('bedroom')); if (id !== undefined) tell(`room ${command({ type: 'AssignRoom', zoneId: id, dwarfId: roll(5) === 0 ? 0 : pick(people()) ?? 0 })}`); }],
    [2, () => tell(`carve ${command({ type: 'Designate', kind: some(['smooth', 'engrave', 'engrave']), priority: 7, tiles: boxAt(dug(), 4, 2) })}`)],
    [2, () => { const id = pick(people()); if (id !== undefined) tell(`labor ${command({ type: 'SetLabor', dwarfId: id, labor: some(['farming', 'brewing', 'cooking', 'animal_care', 'animal_training', 'butchery', 'trading', 'hauling', 'hunting', 'herbalism']), on: roll(4) > 0 })}`); }],
    [1, () => { const id = pick(people()); if (id !== undefined) tell(`rename ${command({ type: 'RenameDwarf', dwarfId: id, name: some(['Olga', 'Sten the Long']) })}`); }],
    [1, () => { const id = pick(people()); if (id !== undefined) tell(`schedule ${command({ type: 'SetSchedule', dwarfId: id, sleepStartHour: roll(24) })}`); }],
    [1, () => { const names = Object.keys(board().standingOrders ?? {}); const name = pick(names); if (name !== undefined) tell(`standing ${name} ${command({ type: 'SetStandingOrder', name, on: roll(4) > 0 })}`); }],
    [2, () => { const id = pick(people()); if (id !== undefined && people().length > 12) { killCreature(ctx('17'), id, some(['killed', 'bled', 'fall']), 0); tell(`kill ${folk().title(id)}`); } }],
    [2, () => { const id = pick(animals()); if (id !== undefined && animals().length > 5) { killCreature(ctx('17'), id, 'killed', 0); tell(`killanimal ${species(id)}`); } }],
    [2, () => { const [a, b] = [pick(people()), pick(people())]; if (a === undefined || b === undefined || a === b || folk().isChild(a) || folk().isChild(b)) return; const [x, y] = [ents().get(a, C.Relationships)!, ents().get(b, C.Relationships)!]; if (x.spouse !== 0 || y.spouse !== 0) return; for (const [me, my, other] of [[a, x, b], [b, y, a]] as const) ents().add(me, C.Relationships, { ...my, spouse: other, friends: my.friends.includes(other) ? my.friends : [...my.friends, other] }); tell('wed'); }],
    [2, () => { const id = pick(people()); if (id === undefined) return; const need = some(['joy', 'social', 'purpose', 'comfort'] as const); w.setNeed(id, need, 95); tell(`need ${need}`); }],
    [2, () => { const id = pick(homes().byType('coffin')); if (id !== undefined) tell(`coffin ${command({ type: 'AssignCoffin', coffinId: id, dwarfId: roll(4) === 0 ? 0 : pick(people()) ?? 0 })}`); }],
    [2, () => { const dead = pick(homes().memorialDead().map((d) => d.id)); if (dead !== undefined) tell(`slab ${command({ type: 'AddWorkOrder', workshopId: homes().byType('mason')[0] ?? 0, order: { recipeId: 'make_memorial_slab', mode: 'once', remaining: 1, memorialDwarfId: dead } })}`); }],
    [1, () => { tell(`alert ${command({ type: 'SetAlert', level: some(['calm', 'watchful', 'hearth']) })}`); }],
    [2, () => { const id = pick(loose()); if (id !== undefined) { const type = some(['ForbidItem', 'ClaimItem', 'DumpItem']); tell(`${type} ${nameOf(id)} ${command({ type, itemIds: [id], itemId: id, on: roll(4) > 0 })}`); } }],
    [1, () => tell(`population ${command({ type: 'SetPopulationCap', n: 20 + roll(20) })}`)],
  ];
  const total = deeds.reduce((n, [weight]) => n + weight, 0);
  const deed = (): void => { let k = roll(total); for (const [weight, act] of deeds) { if (k < weight) { act(); return; } k -= weight; } };
  const answer = (): void => {
    for (const i of (world().scheduler.byId('10') as DwarvesSystem).inspirations.all) if (i.state === 'offered' && roll(2) === 0) tell(`answeridea ${command({ type: 'AnswerInspiration', inspirationId: i.id, answer: some(['yes', 'yes', 'no', 'later']) })}`);
    if (roll(3) === 0) command({ type: 'AnswerMidwinter', answer: some(['yes', 'yes', 'no']) });
    if (roll(3) === 0) command({ type: 'AnswerHarvest', answer: some(['yes', 'yes', 'no']) });
    if (roll(3) === 0) some(['yes', 'yes', 'no']); // the rolls of an answer nobody asks for any more, so the days after are as they were
    if (roll(3) === 0) command({ type: 'SetAlert', level: 'calm' });
  };

  // ---------- what must hold ----------
  const today = new Map<string, number>();
  const hear = (game: HeadlessGame): void => void game.world.onEvents((batch: readonly GameEvent[]) => {
    for (const e of batch) {
      options.spy?.(e, game);
      events[e.type] = (events[e.type] ?? 0) + 1;
      const line = log.announce(e, game.world.readers, game.tick);
      if (line === null) continue;
      const text = line.line.text;
      if (/[{}]|undefined|\bNaN\b|\bnull\b|  |\b[Gg]loam\b/.test(text)) fault(`line "${text}"`);
      const plain = text.replace(/\d[\d,.]*/g, 'N');
      today.set(plain, (today.get(plain) ?? 0) + 1);
      told[e.type] = (told[e.type] ?? 0) + 1;
    }
  });
  const since = new Map<string, number>();
  const stood = new Map<EntityId, string>();
  const lasting = (key: string, holds: boolean): number => { if (!holds) { since.delete(key); return 0; } const from = since.get(key) ?? w.tick; since.set(key, from); return w.tick - from; };
  /** Now and then in a day: who is what he cannot be. */
  const glance = (): void => {
    for (const id of ents().with(C.Creature)) {
      const c = ents().get(id, C.Creature)!;
      if (!ents().alive(id)) continue;
      if (c.faction === 'fortress' && species(id) !== 'lingerer' && !ents().has(id, C.Tame) && !ents().has(id, C.Attributes) && !ents().has(id, C.Summoned)) fault(`${species(id)} ${id} is one of the hall's and is neither a dwarf nor tame`);
      if (c.faction === 'fortress' && ents().has(id, C.Wild)) fault(`${species(id)} ${id} is one of the hall's and wild`);
      if (c.faction.startsWith('trader:') && market().activeCaravan() === null && !ents().has(id, C.Attributes) && ents().get(id, C.Creature)!.name === undefined && lasting(`left ${id}`, true) > 3 * TICKS_PER_DAY) fault(`${species(id)} ${id} of ${c.faction} is here and no caravan is`);
      if ((c.cagedIn ?? 0) !== 0) { const cage = ents().get(c.cagedIn!, C.Item); if (cage === undefined) fault(`${species(id)} ${id} is in a cage that is gone`); else if ((cage.occupantId ?? 0) !== id) fault(`${species(id)} ${id} is in a cage that holds ${cage.occupantId}`); }
      const mood = ents().get(id, C.Mood);
      for (const t of mood?.thoughts ?? []) { const name = thoughtTable.byIndex(t.thought)?.id ?? '?'; thoughts[name] = (thoughts[name] ?? 0) + 1; }
      if (mood !== undefined && (!(mood.value >= 0) || mood.value > 100)) fault(`${id} has a mood of ${mood.value}`);
    }
    for (const id of people()) { const b = ents().get(id, C.Brain)!; const at = ents().get(id, C.Position); const key = `${b.behavior} ${b.activity} ${at?.x},${at?.y},${at?.z}`; if (stood.get(id) !== key) { stood.set(id, key); since.delete(`same ${id}`); } const d = lasting(`same ${id}`, true); if (d > TICKS_PER_DAY) wait(`stands ${b.behavior}/${b.activity.replace(/[A-Z][a-z]+ [A-Z][a-z]+/g, 'X')}`, d, `${id} at ${at?.x},${at?.y},${at?.z} till day ${(w.tick / TICKS_PER_DAY).toFixed(1)} to ${b.targetTile} ${JSON.stringify(ents().get(id, C.Needs))} threat ${JSON.stringify((folk() as unknown as { threatened?: Map<EntityId, unknown> }).threatened?.get(id) ?? null)} conscious ${ents().get(id, C.Body)?.conscious} cage ${ents().get(id, C.Creature)?.cagedIn ?? 0}`); }
  };
  /** Once a day. */
  const look = (): void => {
    const dwarves = people();
    const live = new Set(dwarves);
    for (const f of checkInvariants(w.game)) if (!NOT_OURS.test(`${f.inv} ${f.cls}`)) fault(`${f.inv} ${f.cls}: ${f.samples[0] ?? ''}`);
    for (const id of dwarves) {
      const r = ents().get(id, C.Relationships);
      if (r === undefined) { fault(`dwarf ${id} knows nobody`); continue; }
      if (r.spouse !== 0 && live.has(r.spouse) && ents().get(r.spouse, C.Relationships)?.spouse !== id) fault(`${id} is married to ${r.spouse}, who is not to him`);
      if (r.spouse !== 0 && !ents().alive(r.spouse)) { const d = lasting(`widow ${id} ${r.spouse}`, true); if (d > 2 * TICKS_PER_DAY) wait('spouse dead', d, `${id}`); }
      for (const f of r.friends) { if (f === id) fault(`${id} is his own friend`); if (live.has(f) && ents().get(f, C.Relationships)?.friends.includes(id) !== true) fault(`${id} is a friend of ${f}, who is not his`); if (!ents().alive(f)) wait('friend dead', lasting(`dead friend ${id} ${f}`, true), `${id}`); }
      for (const p of r.pets) { const t = ents().get(p, C.Tame); if (t !== undefined && ents().alive(p) && t.petOf !== id) fault(`${id} has a pet ${p} that is ${t.petOf}'s`); }
      for (const title of folk().titles(id)) if (folk().isChild(id)) fault(`a child is ${title}`);
    }
    for (const title of ['thane', 'warden', 'broker', 'chief_medic'] as const) { const holder = folk().holder(title); if (holder !== 0 && !live.has(holder) && lasting(`holder ${title} ${holder}`, true) > TICKS_PER_DAY) fault(`${title} is ${holder}, who is not here`); }
    for (const id of ents().with(C.Tame)) {
      const [t, c] = [ents().get(id, C.Tame)!, ents().get(id, C.Creature)!];
      if (t.petOf !== 0 && (!live.has(t.petOf) || c.faction !== 'fortress')) fault(`${species(id)} ${id} of ${c.faction} is the pet of ${t.petOf}, who is ${live.has(t.petOf) ? 'here' : 'gone'}`);
      if (t.petOf !== 0 && ents().get(t.petOf, C.Relationships)?.pets.includes(id) !== true) fault(`${species(id)} ${id} is the pet of ${t.petOf}, who does not know it`);
      if (t.assignedTo !== 0 && !ents().alive(t.assignedTo) && lasting(`assigned ${id} ${t.assignedTo}`, true) > TICKS_PER_DAY) fault(`${species(id)} ${id} goes with ${t.assignedTo}, who is gone`);
      if (t.pastureId !== 0 && homes().zone(t.pastureId)?.type !== 'pasture') fault(`${species(id)} ${id} belongs to a pasture ${t.pastureId} that is none`);
      if (t.pregnantUntil !== 0 && c.sex !== 0) fault(`${species(id)} ${id} is a male with young`);
      if (lasting(`due ${id}`, t.pregnantUntil !== 0 && w.tick > t.pregnantUntil && (c.cagedIn ?? 0) === 0) > 2 * TICKS_PER_DAY) fault(`${species(id)} ${id} should have had its young long ago`);
      if (t.pregnantUntil !== 0 && c.faction !== 'fortress') count('theirs.pregnant');
      if (t.slaughter && c.faction !== 'fortress') fault(`${species(id)} ${id} of ${c.faction} is to be slaughtered`);
      if (t.slaughter) wait('slaughter', lasting(`slaughter ${id}`, true), `${species(id)} ${id} caged ${c.cagedIn ?? 0}`); else since.delete(`slaughter ${id}`);
      if (c.faction === 'fortress' && (c.cagedIn ?? 0) !== 0) wait(`tame in a cage${t.forSale === true ? ' for sale' : ''}`, lasting(`shut ${id}`, true), `${species(id)} ${id} pasture ${t.pastureId}`); else since.delete(`shut ${id}`);
    }
    // What the hall no longer wants done is on nobody's list.
    for (const job of world().readers.of<JobsReader>('11').list()) {
      const beast = job.data['animal'];
      if (job.key.startsWith('slaughter:') && typeof beast === 'number' && ents().get(beast, C.Tame)?.slaughter !== true) fault(`a slaughter of ${beast}, who is not marked`);
      const refuse = job.key.startsWith('haul:') && typeof job.data['stockpile'] === 'number' && /^refuse/.test(items().itemCategory(job.target.ref));
      const off = (job.key.startsWith('butcher:') && !board().standingOrders['autoButcher']) || (refuse && !board().standingOrders['autoHaulRefuse']);
      if (lasting(`off ${job.key}`, off && job.workerId === 0) >= TICKS_PER_DAY) fault(`job ${job.key} with its standing order off`);
    }
    // The fields.
    const season = world().readers.calendar.season;
    for (const id of fields().crops()) {
      const info = fields().cropInfo(id)!;
      const [ripe, plot] = [fields().cropReady(info.tile), homes().zone(info.plotZoneId)];
      if (plot === undefined) wait('crop with no plot', lasting(`orphan ${id}`, true), `${info.species} ${id} stage ${info.stage}`);
      if (ripe) wait('ripe crop', lasting(`ripe ${id}`, true), `${info.species} at ${info.tile} job ${board().byKey(`harvest:${info.tile}`)?.state ?? 'none'}`);
      const d = lasting(`crop ${id} ${info.stage} ${info.percent}`, !ripe);
      if (d > 5 * TICKS_PER_DAY) wait(`crop stands still ${fields().plotKind(info.plotZoneId)} season ${season}`, d, `${info.species} stage ${info.stage} ${info.percent}%`);
    }
    for (const id of zones('farm_plot')) for (const t of ents().get(id, C.Zone)!.tiles) if (fields().cropAt(t) !== 0 && fields().cropInfo(fields().cropAt(t))?.tile !== t) fault(`the crop at ${t} is elsewhere`);
    // The stores.
    const van = market().activeCaravan();
    for (const id of ents().with(C.Item)) {
      const i = ents().get(id, C.Item)!;
      if (van === null && (i.flags & ItemFlag.Merchant) !== 0 && lasting(`merchant ${id}`, true) > TICKS_PER_DAY) fault(`${nameOf(id)} ${id} is the merchants', who are gone`);
      if (van === null && (i.flags & ItemFlag.AtDepot) !== 0 && homes().depots().length === 0 && lasting(`depotless ${id}`, true) > TICKS_PER_DAY) fault(`${nameOf(id)} ${id} lies at a depot that is gone`);
      if (i.rotStage >= 2 && itemsTable.byIndex(i.type)?.id !== 'skeleton' && items().stockpileAt(items().tileOf(id)) !== 0) wait('rotten in store', lasting(`rotten ${id}`, true), `${nameOf(id)} stage ${i.rotStage} in ${i.containerId}`); else since.delete(`rotten ${id}`);
      if ((i.occupantId ?? 0) !== 0 && ents().get(i.occupantId!, C.Creature)?.cagedIn !== id) fault(`${nameOf(id)} ${id} holds ${i.occupantId}, who is not in it`);
    }
    for (const [line, n] of today) if (n > 6) wait('line over and over', n * TICKS_PER_DAY, `${n} times: ${line}`);
    today.clear();
    for (const job of board().jobs.values()) if (job.workerId === 0) { const d = lasting(`job ${job.id}`, true); if (d > 6 * TICKS_PER_DAY) wait(`${board().typeId(job)} ${job.state} ${job.blockedReason ?? ''}`, d, `${job.key} ${JSON.stringify(job.data).slice(0, 100)}`); }
    if (van !== null) { const d = lasting(`van ${van.civ}`, true); wait(`caravan ${van.state}`, d, van.civ); } else for (const civ of CIVS) since.delete(`van ${civ}`);
    count('mood', Math.round(world().readers.of<MoraleReader>('15').hallSpirit()));
  };
  const watch = (): (() => void) => watchInvariants(w.game, (found) => { for (const f of found) if (!NOT_OURS.test(`${f.inv} ${f.cls}`)) fault(`${f.inv} ${f.cls}: ${f.samples[0] ?? ''}`); });

  hear(w.game);
  let release = watch();
  for (let day = 0; day < days && faults.length < 40; day += 1) {
    keep();
    // A captive let out goes on alone in a hall with no soldiers: two days of him are enough.
    for (const id of ents().with(C.Creature).slice()) { const c = ents().get(id, C.Creature)!; if (c.faction.startsWith('hostile:') && ['gloam_warrior', 'hillfolk_bandit'].includes(species(id)) && (ents().get(id, C.Hostile)?.partyId ?? 0) === 0 && (c.cagedIn ?? 0) === 0 && lasting(`loose ${id}`, true) >= 2 * TICKS_PER_DAY) killCreature(ctx('17'), id, 'killed', 0); }
    if (options.quiet !== true) for (let k = 3 + roll(6); k > 0; k -= 1) deed();
    answer();
    w.step(1);
    const save = roundTrip(w.game).game;
    if (save.hash() !== w.game.hash()) fault(`the save is not the game: ${stateDiff(w.game, save, 3).map((d) => JSON.stringify(d)).join().slice(0, 400)}`);
    if (day % beside === 0) {
      for (let left = TICKS_PER_DAY + 7; left > 0 && save.hash() === w.game.hash(); left -= 50) { w.step(Math.min(50, left)); save.step(Math.min(50, left)); }
      count('beside');
      if (save.hash() !== w.game.hash()) fault(`the save plays on another way by ${w.tick}: ${stateDiff(w.game, save, 4).map((d) => JSON.stringify(d)).join().slice(0, 500)}`);
      if (roll(2) === 0) { release(); continueInvariantObservations(w.game, save); w.replaceGame(save); hear(save); release = watch(); }
    } else for (let left = TICKS_PER_DAY; left > 0; left -= 100) { w.step(100); glance(); if (options.quiet !== true && roll(6) === 0) { deed(); w.step(1); } }
    look();
    (w as unknown as { seen: unknown[] }).seen.length = 0;
  }
  release();
  count('days', days);
  count('people', people().length);
  count('animals', animals().length);
  count('seasons', Math.floor(days / DAYS_PER_SEASON));
  return { faults, counts, events, thoughts, lines: told, waits, story };
}
