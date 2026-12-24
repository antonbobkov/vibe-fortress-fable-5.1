/**
 * Defence year scenario script (T-151, Milestone 8): traps, a gate, a trained squad, a raid repelled.
 *
 * The fortress is the economy fixture of the three-year runs at peril 2, played as those runs play
 * it (its opening, its economy, its airlock gate and its answer to threats: three_years_fortress.ts),
 * with a defence a player adds by command on top of it: a mechanic's workshop, a kill corridor
 * before the gate's north door with a cage, a weapon and a stone-fall trap, a drawbridge at its
 * mouth on a lever in the hearth hall, raised behind a raid that has come into the corridor and
 * lowered when the raid is gone, and the squad trained in a barracks and an archery range, which
 * sallies through the north door on a few other hostiles the corridor has brought to it. No item is
 * spawned and no terrain is edited.
 */

import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import type { Command } from '@core/commands';
import { TileFlag, TileKind } from '@core/map3d';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { CombatReader } from '@systems/combat/reader';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { TestWorld } from './test-world';
import {
  threeYearsWorld,
  setupThreeYearsFortress,
  checkFortressWorkOrders,
  checkFortressRooms,
  checkFortressCaveFarm,
  checkFortressDefense,
  HALL_Z,
  Z,
  type FortressState,
} from './three_years_fortress';
import { dedicate, placeEconomyBuilding, specialistCandidates, SQUAD_SIZE, stepTrading } from './three_years_economy';
import { command } from './script-commands';

/** Two years: the ambushes and thieves of year 1 and the first raid of year 2 (18 § Schedule at peril 2). */
export const DEFENCE_YEAR_TICKS = 2 * 112 * TICKS_PER_DAY;
/** Ticks between two looks at the defence: as the fixture's own watch. */
const WATCH_EVERY = 20;
/** Defence works go ahead of routine work (5) and behind the squad's kit (3). */
const DEFENCE = 4;
/** T-632: a jammed trap's cleaning, a step ahead of the food chain's labors (4 with their step). */
const CLEAN_TRAP = 3;

export interface DefenceYearState {
  readonly fortress: FortressState;
  /** The corridor's walls (west), fortifications (east), and the tile of each trap and the bridge. */
  readonly wallTiles: number[];
  readonly fortTiles: number[];
  readonly trapTiles: { cage: number; weapon: number; stone: number };
  readonly bridgeTile: number;
  readonly corridor: number[];
  wallIds: number[];
  fortIds: number[];
  cageTrapId: number;
  weaponTrapId: number;
  stoneFallTrapId: number;
  drawbridgeId: number;
  leverId: number;
  archeryTargetId: number;
  /** T-547: a room was dug for the range, the halls' level having no open floor for its target. */
  rangeRoomDug?: boolean;
  archeryRangeZoneId: number;
  barracksZoneId: number;
  /** The trees on the works' sites are designated for felling, and the shrub under the bridge for a channel. */
  cleared: boolean;
  linkOrdered: boolean;
  /** The trial pulls after the link: raised, then lowered again. */
  trial: 'none' | 'raising' | 'lowering' | 'done';
  /** The bridge state a pull has been ordered for and not yet reached ('' when none is pending). */
  pulledFor: '' | 'raised' | 'lowered';
  trapModeSet: boolean;
  /** The north door stands open to the squad on hostiles in the corridor (the opening is noted once). */
  sallying?: boolean;
  readonly notes: string[];
}

function note(state: DefenceYearState, w: TestWorld, text: string): void {
  state.notes.push(`day ${Math.floor(w.tick / TICKS_PER_DAY) + 1} (tick ${w.tick}): ${text}`);
}

function place(w: TestWorld, buildingType: string, origin: number, extra: Record<string, unknown> = {}): number {
  const buildings = w.readers.of<BuildingsReader>('14');
  // A tile with a tree to fell first (14 § Placement) waits until the script's own felling clears it.
  const ghost = buildings.ghost(buildingType, origin, 0);
  if (buildings.at(origin) !== 0 || ghost.reason !== null || ghost.fells.length > 0) return 0;
  const r = command(w, { type: 'PlaceBuilding', buildingType, origin, orientation: 0, materialChoice: 0, priority: DEFENCE, ...extra } as Command);
  return r.ok ? (w.game.world.scheduler.byId('14') as BuildingsSystem).lastPlacedBuilding : 0;
}

/** The drawbridge of one by two tiles from `origin` southward, hinged on its outer tile. */
function placeBridge(w: TestWorld, origin: number, orientation: number): number {
  const buildings = w.readers.of<BuildingsReader>('14');
  const ghost = buildings.ghost('drawbridge', origin, orientation, 1, 2);
  if (buildings.at(origin) !== 0 || ghost.reason !== null || ghost.fells.length > 0) return 0;
  const r = command(w, { type: 'PlaceBuilding', buildingType: 'drawbridge', origin, orientation, materialChoice: 0, priority: DEFENCE, width: 1, height: 2 } as Command);
  return r.ok ? (w.game.world.scheduler.byId('14') as BuildingsSystem).lastPlacedBuilding : 0;
}

/**
 * A tile of the hearth hall, nearest the foot of the gate stair, free for a lever: the hall is
 * where the civilians shelter under the alert, and 11 offers a sheltering civilian the pull of a
 * lever inside its shelter only (10 § Behavior selection), so the bridge can be raised in a raid.
 */
function leverSite(w: TestWorld, state: DefenceYearState): number {
  const buildings = w.readers.of<BuildingsReader>('14');
  const { cx, cy } = state.fortress;
  const d = (t: number): number => Math.max(Math.abs(w.map.xOf(t) - cx - 6), Math.abs(w.map.yOf(t) - cy - 6));
  const hall = state.fortress.hearthHallTiles.filter((t) => w.map.kindAt(t) === TileKind.Floor && buildings.at(t) === 0)
    .sort((a, b) => d(a) - d(b) || a - b);
  return hall.find((t) => buildings.ghost('lever', t, 0).reason === null) ?? -1;
}

/**
 * T-547: five by three tiles of natural rock beside one of the sites (a corridor tile), off every
 * zone and building and the planned dining hall, nearest site first; empty when none fits.
 */
function rangeRoom(w: TestWorld, state: DefenceYearState, sites: readonly number[]): number[] {
  const buildings = w.readers.of<BuildingsReader>('14');
  const planned = new Set(state.fortress.diningHallTiles);
  const rock = (t: number): boolean => t >= 0 && w.map.kindAt(t) === TileKind.Wall && !w.map.hasFlag(t, TileFlag.Constructed) &&
    buildings.zoneAt(t) === 0 && buildings.at(t) === 0 && !planned.has(t) &&
    // under a roof: the tile above is solid, so the dug room is indoors.
    w.map.above(t) >= 0 && w.map.kindAt(w.map.above(t)) !== TileKind.Open;
  for (const t of sites) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      // The room's nearest row or column touches the site; its middle is the target's site.
      const centre = w.map.offset(t, dx * 3, dy * 2, 0);
      if (centre < 0) continue;
      const room: number[] = [];
      for (let y = -1; y <= 1; y += 1) for (let x = -2; x <= 2; x += 1) room.push(w.map.offset(centre, x, y, 0));
      // The ring around it is rock or the fortress's own indoor floor, so the room opens on nothing
      // else: no new way in from the surface or a cavern.
      const ring: number[] = [];
      for (let y = -2; y <= 2; y += 1) for (let x = -3; x <= 3; x += 1) if (Math.abs(y) === 2 || Math.abs(x) === 3) ring.push(w.map.offset(centre, x, y, 0));
      const closed = (t: number): boolean => t >= 0 && (w.map.kindAt(t) === TileKind.Wall ||
        (w.map.kindAt(t) === TileKind.Floor && !w.map.hasFlag(t, TileFlag.Outdoor)));
      if (room.every(rock) && ring.every(closed)) return room;
    }
  }
  return [];
}

/** Tiles on the halls' level, not in a zone, that a zone of this type may take, nearest the gate stair first. */
/**
 * T-572: the tiles the fortress script keeps for its own rooms: the dining hall (T-518), every
 * bedroom plan with its door and the dormitories. On `defence-year-5` the range was zoned across a
 * bedroom plan that was dug but not yet set up, and the bedroom was refused its zone (overlap).
 */
function plannedRooms(w: TestWorld, state: DefenceYearState): Set<number> {
  const f = state.fortress;
  return new Set<number>([...f.diningHallTiles, ...f.bedroomPlans.flatMap((bp) => [...bp.tiles, w.index(bp.doorX, bp.doorY, f.hallZ)]),
    ...(f.dormitories ?? []).flatMap((d) => d.tiles), ...(f.burial?.tombs ?? []).flatMap((t) => t.tiles)]);
}

function zoneTiles(w: TestWorld, state: DefenceYearState, type: string, count: number): number[] {
  const buildings = w.readers.of<BuildingsReader>('14');
  const { cx, cy } = state.fortress;
  // T-518: the dining hall the fortress script has planned stays its own: a barracks, a target or a
  // range put there while the hall waits for its kitchen refuses the hall its zone and its chairs later.
  // T-572: so do the planned bedrooms and dormitories.
  const planned = plannedRooms(w, state);
  const found: { t: number; d: number }[] = [];
  for (let y = 1; y < w.map.h - 1; y += 1) {
    for (let x = 1; x < w.map.w - 1; x += 1) {
      const t = w.index(x, y, HALL_Z);
      if (planned.has(t) || w.map.kindAt(t) !== TileKind.Floor || buildings.zoneAt(t) !== 0 || buildings.at(t) !== 0) continue;
      if (!buildings.zoneTileQualifies(type, t)) continue;
      found.push({ t, d: Math.abs(x - cx - 6) + Math.abs(y - cy - 6) });
    }
  }
  return found.sort((a, b) => a.d - b.d || a.t - b.t).slice(0, count).map((f) => f.t);
}

export function createDefenceYear(w: TestWorld, fortress: FortressState): DefenceYearState {
  const { cx, cy } = fortress;
  // T-580: the kill corridor before the north door is watched by its traps; a watchman or a war dog
  // posted at that door would stand on their sites, so only the south door has a watch, a dwarf: the
  // carpenter and the forge work for the corridor's works first, and no kennel is built.
  fortress.northWatch = false;
  // T-603: the defence fortress trains its own squad (checkDefenceSquad), not the three-year script's strong squad.
  fortress.strongSquad = false;
  // T-663: its year is a defence's; the three-year fortress's cistern is not built here.
  fortress.waterInside = false;
  // The kill corridor before the north door (cx + 6, cy + 5): one tile wide on cy + 2 .. cy + 4,
  // walls to the west, fortifications to the east, a trap on each tile, and a drawbridge of two
  // tiles at its mouth (cy, cy + 1) hinged on the outer one. The sites are read from the ground, as
  // a player picks them: a shrub (which no building takes) on the west side is walled round.
  const ys = [cy + 1, cy + 2, cy + 3, cy + 4];
  const wallTiles: number[] = [];
  for (const y of ys) {
    const t = w.index(cx + 5, y, Z);
    if (w.map.kindAt(t) === TileKind.Shrub) for (const dy of [-1, 0, 1]) wallTiles.push(w.index(cx + 4, y + dy, Z));
    else wallTiles.push(t);
  }
  return {
    fortress,
    wallTiles: [...new Set(wallTiles)].filter((t) => w.map.kindAt(t) !== TileKind.Shrub),
    fortTiles: ys.map((y) => w.index(cx + 7, y, Z)),
    trapTiles: { weapon: w.index(cx + 6, cy + 2, Z), cage: w.index(cx + 6, cy + 3, Z), stone: w.index(cx + 6, cy + 4, Z) },
    bridgeTile: w.index(cx + 6, cy, Z),
    corridor: [cy + 2, cy + 3, cy + 4].map((y) => w.index(cx + 6, y, Z)),
    wallIds: [], fortIds: [],
    cageTrapId: 0, weaponTrapId: 0, stoneFallTrapId: 0, drawbridgeId: 0, leverId: 0,
    archeryTargetId: 0, archeryRangeZoneId: 0, barracksZoneId: 0,
    cleared: false, linkOrdered: false, trial: 'none', pulledFor: '', trapModeSet: false,
    notes: [],
  };
}

/** The living members, on the map, of the raids and sieges that are not gone. */
function raiders(w: TestWorld): number[] {
  const ent = w.game.world.entities;
  const out: number[] = [];
  for (const id of ent.with(C.Party)) {
    const p = ent.get(id, C.Party);
    if (p === undefined || p.state === 'gone' || (p.purpose !== 'raid' && p.purpose !== 'siege')) continue;
    out.push(...p.members.filter((m) => ent.alive(m) && ent.get(m, C.Position) !== undefined));
  }
  return out;
}

/** Whether a creature stands on one of the corridor's tiles. */
function inCorridorTile(w: TestWorld, state: DefenceYearState, id: number): boolean {
  const p = w.game.world.entities.get(id, C.Position);
  return p !== undefined && state.corridor.includes(w.index(p.x, p.y, p.z));
}

/**
 * T-1558: while a gate door waits for a door to be made, the mason's door order leads its list, as a player who
 * reads "missing door" on the gate moves it up. The three-year script does so only once the short way round the
 * second line is dug (`keepInnerLine`), and until then the doors stand behind a block order that is never met. That
 * dig is routine work behind the one miner's crafts and builds: on `defence-year` its last tile was dug on tick
 * 34,612 of one timeline and 69,812 of the next, and the gate then missed the first alert (tick 88,812).
 */
export function raiseGateDoorOrder(w: TestWorld, fortress: FortressState): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  if (![fortress.gateDoorId, fortress.gateDoorId2].some((id) => id !== 0 && buildings.get(id)?.state === 'planned')) return;
  const mason = fortress.placedIds['mason'] ?? 0;
  const doors = w.game.registry.table('recipes').index('make_door_stone');
  const at = (w.game.world.entities.get(mason, C.Workshop)?.orders ?? []).findIndex((o) => o.recipe === doors);
  if (at > 0) command(w, { type: 'ReorderWorkOrder', workshopId: mason, from: at, to: 0 });
}

/** The defence works, placed and ordered as their inputs and sites allow. */
export function checkDefenceWorks(w: TestWorld, state: DefenceYearState): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const items = w.readers.of<ItemsReader>('13');
  const fortress = state.fortress;
  const built = (id: number): boolean => id !== 0 && buildings.get(id)?.state === 'built';

  placeEconomyBuilding(w, fortress, 'mechanic', 4, 12, DEFENCE);
  const mechanic = fortress.placedIds['mechanic'] ?? 0;
  if (built(mechanic) && !fortress.orderedWorkshops.has('mechanic')) {
    fortress.orderedWorkshops.add('mechanic');
    command(w, { type: 'AddWorkOrder', workshopId: mechanic, order: { recipeId: 'make_mechanism', mode: 'maintain', threshold: 4, priority: DEFENCE } });
  }
  const carpenter = fortress.placedIds['carpenter'] ?? 0;
  if (built(carpenter) && !fortress.orderedWorkshops.has('carpenter_defence')) {
    fortress.orderedWorkshops.add('carpenter_defence');
    command(w, { type: 'AddWorkOrder', workshopId: carpenter, order: { recipeId: 'make_cage_wood', mode: 'maintain', threshold: 2, priority: DEFENCE } });
    command(w, { type: 'AddWorkOrder', workshopId: carpenter, order: { recipeId: 'make_archery_target', mode: 'once', remaining: 1, priority: DEFENCE } });
    // T-522: the weapon trap is built from a weapon no soldier holds; a club is the carpenter's.
    command(w, { type: 'AddWorkOrder', workshopId: carpenter, order: { recipeId: 'make_club', mode: 'maintain', threshold: 1, priority: DEFENCE } });
  }
  // T-522: the carpenter takes its orders in list order (12 § Work orders), and from the second season
  // its standing barrel order is never met (its threshold follows the drink), so an order behind it
  // waits for good: cages an ambush carried off from the stockpile were never made again and the cage
  // trap stayed planned. The cage and the club lead the list, as a player moves a defence order up; a
  // maintained order that is met is passed over, so they cost the routine work nothing.
  const carpenterOrders = (): readonly { recipe: number }[] => w.game.world.entities.get(carpenter, C.Workshop)?.orders ?? [];
  const recipes = w.game.registry.table('recipes');
  // T-910: the archery target too, a once order the barrels held back for good when a timeline's
  // carpenter came late to it (`defence_year` ended with no target).
  for (const [want, recipe] of [[0, 'make_cage_wood'], [1, 'make_club'], [2, 'make_archery_target']] as const) {
    const at = carpenterOrders().findIndex((o) => o.recipe === recipes.index(recipe));
    if (at > want) command(w, { type: 'ReorderWorkOrder', workshopId: carpenter, from: at, to: want });
  }
  raiseGateDoorOrder(w, fortress);

  const span = w.map.offset(state.bridgeTile, 0, 1, 0);
  if (!state.cleared) {
    state.cleared = true;
    const trees = [...state.wallTiles, ...state.fortTiles, ...state.corridor, state.bridgeTile, span].filter((t) => w.map.kindAt(t) === TileKind.Tree);
    if (trees.length > 0) command(w, { type: 'Designate', kind: 'chop', priority: DEFENCE, tiles: trees });
    // The bridge spans a channel one tile wide: a shrub there is dug away with it (03 § channel).
    if (w.map.kindAt(span) === TileKind.Shrub || w.map.kindAt(span) === TileKind.Floor) command(w, { type: 'Designate', kind: 'channel', priority: DEFENCE, tiles: [span] });
  }
  const mason = fortress.placedIds['mason'] ?? 0;
  if (built(mason) && !fortress.orderedWorkshops.has('mason_defence')) {
    fortress.orderedWorkshops.add('mason_defence');
    command(w, { type: 'AddWorkOrder', workshopId: mason, order: { recipeId: 'make_stone_block', mode: 'maintain', threshold: 4, priority: DEFENCE } });
  }
  state.wallTiles.forEach((t, k) => { if (!state.wallIds[k]) state.wallIds[k] = place(w, 'wall', t); });
  state.fortTiles.forEach((t, k) => { if (!state.fortIds[k]) state.fortIds[k] = place(w, 'fortification', t); });
  // The traps and the bridge wait for the mechanisms they are built from.
  if (items.count('mechanism') > 0) {
    if (!state.stoneFallTrapId) state.stoneFallTrapId = place(w, 'stone_fall_trap', state.trapTiles.stone);
    if (!state.weaponTrapId) state.weaponTrapId = place(w, 'weapon_trap', state.trapTiles.weapon);
    if (!state.cageTrapId && items.count('cage') > 0) state.cageTrapId = place(w, 'cage_trap', state.trapTiles.cage);
    if (!state.drawbridgeId && w.map.kindAt(span) === TileKind.Open) {
      for (const orientation of [0, 1, 2, 3]) {
        state.drawbridgeId = placeBridge(w, state.bridgeTile, orientation);
        if (state.drawbridgeId) break;
      }
    }
    if (!state.leverId && fortress.hearthHallSetup) {
      const site = leverSite(w, state);
      if (site >= 0) state.leverId = place(w, 'lever', site);
    }
  }
  if (!state.trapModeSet && built(state.stoneFallTrapId)) {
    command(w, { type: 'SetTrapMode', trapId: state.stoneFallTrapId, mode: 'enemies' });
    state.trapModeSet = true;
  }

  // The lever is linked to the bridge, then pulled twice to see the bridge rise and fall.
  if (!state.linkOrdered && built(state.leverId) && built(state.drawbridgeId) && items.count('mechanism') > 0) {
    command(w, { type: 'LinkMechanism', sourceId: state.leverId, targetId: state.drawbridgeId });
    state.linkOrdered = true;
  }
  const linked = built(state.leverId) && (buildings.get(state.leverId)?.linkedIds ?? []).includes(state.drawbridgeId);
  const bridge = state.drawbridgeId ? buildings.mechanismState(state.drawbridgeId) : '';
  if (linked && w.game.world.fortress.alert === 'calm') {
    if (state.trial === 'none') { command(w, { type: 'PullLever', leverId: state.leverId }); state.trial = 'raising'; }
    else if (state.trial === 'raising' && bridge === 'raised') { command(w, { type: 'PullLever', leverId: state.leverId }); state.trial = 'lowering'; }
    else if (state.trial === 'lowering' && bridge === 'lowered') { state.trial = 'done'; note(state, w, 'bridge trial done'); }
  }
  // After the trial the bridge closes the kill corridor: once raiders have come into it (over the
  // traps, to the north door, which the alert locks) it is raised behind them, so that the rest
  // of the raid has no way in and those inside none out; it is lowered when the raid is gone.
  if (linked && state.trial === 'done') {
    const inside = raiders(w);
    const want = inside.length > 0 && (bridge === 'raised' || state.pulledFor === 'raised' || inside.some((id) => inCorridorTile(w, state, id))) ? 'raised' : 'lowered';
    if (bridge === want) state.pulledFor = '';
    else if (state.pulledFor !== want) {
      command(w, { type: 'PullLever', leverId: state.leverId });
      state.pulledFor = want;
      note(state, w, `lever pulled: the bridge to be ${want}`);
    }
  }
  // The link and the pulls go ahead of the mechanic's standing order, as a player raises a job that has waited.
  // T-632: and a jammed trap's cleaning goes a step ahead of the food chain (its labors' step, 4):
  // on `defence-year` the one civilian with cleaning, the founding farmer, planted and harvested
  // nearer jobs of the same effective priority, and a weapon trap that jammed on day 214 stood
  // jammed to the end.
  const jobs = w.readers.of<JobsReader>('11');
  for (const job of jobs.list('open')) {
    const type = jobs.typeOf(job.id) ?? '';
    if (['link_mechanism', 'pull_lever'].includes(type) && job.priority !== 1) command(w, { type: 'SetJobPriority', jobId: job.id, priority: 1 });
    if (type === 'clean_trap' && job.priority > CLEAN_TRAP) command(w, { type: 'SetJobPriority', jobId: job.id, priority: CLEAN_TRAP });
  }

  // The barracks and the archery range below, for the squad.
  if (!state.barracksZoneId && fortress.hearthHallSetup) {
    const tiles = zoneTiles(w, state, 'barracks', 9);
    if (tiles.length >= 6 && command(w, { type: 'CreateZone', zoneType: 'barracks', tiles }).ok) {
      state.barracksZoneId = (w.game.world.scheduler.byId('14') as BuildingsSystem).lastCreatedZone;
    }
  }
  if (!state.archeryTargetId && state.barracksZoneId && items.count('archery_target') > 0) {
    // The target blocks its tile: it stands in the open, with floor all round it, so that it never
    // closes a corridor (a target in the corridor to the bedrooms walled its builder in, who starved).
    const open = (t: number): boolean => [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => {
      const n = w.map.offset(t, dx, dy, 0);
      return n >= 0 && w.map.kindAt(n) === TileKind.Floor && (n === t || buildings.at(n) === 0);
    }));
    const sites = zoneTiles(w, state, 'archery_range', 200);
    for (const t of sites.filter(open)) {
      const id = place(w, 'archery_target', t);
      if (id) { state.archeryTargetId = id; break; }
    }
    // T-547: where the halls' level has no open floor yet (the rooms a fortress digs come with its
    // timeline, and soil loads to haul moved it), the range gets a room of its own: five by three of
    // rock beside a corridor tile, dug once, its middle the target's site.
    if (!state.archeryTargetId && !state.rangeRoomDug && sites.filter(open).length === 0) {
      const room = rangeRoom(w, state, sites);
      if (room.length > 0 && command(w, { type: 'Designate', kind: 'dig', priority: DEFENCE, tiles: room }).ok) {
        state.rangeRoomDug = true;
        note(state, w, 'no open floor for the archery target: a room is dug for the range');
      }
    }
  }
  if (!state.archeryRangeZoneId && built(state.archeryTargetId)) {
    const origin = buildings.get(state.archeryTargetId)!.origin;
    // T-503: a zone the fortress made while the target was being set up may hold its tile, and the
    // range would be refused for the overlap. The target comes down and is set up again on a free site.
    if (buildings.zoneAt(origin) !== 0) {
      command(w, { type: 'DeconstructBuilding', buildingId: state.archeryTargetId });
      note(state, w, `the archery target's tile was zoned meanwhile: the target comes down to be set up elsewhere`);
      state.archeryTargetId = 0;
      return;
    }
    const planned = plannedRooms(w, state);
    const tiles = [origin, ...[-1, 1, -2, 2].map((d) => w.map.offset(origin, d, 0, 0))]
      .filter((t) => t >= 0 && (t === origin || (buildings.zoneAt(t) === 0 && !planned.has(t) && buildings.zoneTileQualifies('archery_range', t))));
    if (command(w, { type: 'CreateZone', zoneType: 'archery_range', tiles }).ok) {
      state.archeryRangeZoneId = (w.game.world.scheduler.byId('14') as BuildingsSystem).lastCreatedZone;
    }
  }
}

/**
 * The squad: a leader, the barracks and the range, and training while nothing threatens. Under an
 * alert it is active and the fixture's answer stations it at the gate (three_years_fortress.ts).
 */
export function checkDefenceSquad(w: TestWorld, state: DefenceYearState): void {
  const fortress = state.fortress;
  if (fortress.squadId === 0) return;
  const combat = w.readers.of<CombatReader>('16');
  const buildings = w.readers.of<BuildingsReader>('14');
  const squad = combat.squads().find((s) => s.id === fortress.squadId);
  if (!squad || squad.members.length === 0) {
    keepTheSquadOffTheBenches(w, state, []);
    return;
  }
  // T-522: a soldier who has just died is still on the roll until 16 drops it; the leader is a living one.
  const living = squad.members.find((id) => w.game.world.entities.alive(id));
  if (!squad.members.includes(squad.leaderId) && living !== undefined) command(w, { type: 'SetSquadLeader', squadId: squad.id, leaderId: living });
  for (const zoneId of [state.barracksZoneId, state.archeryRangeZoneId]) {
    if (zoneId && buildings.zone(zoneId)?.settings['squad'] !== squad.id) command(w, { type: 'SetZoneSetting', zoneId, key: 'squad', value: squad.id });
  }
  const want = w.game.world.fortress.alert !== 'calm' ? 'active' : state.barracksZoneId ? 'train' : 'off';
  if (want === 'train') keepACarpenter(w, state, squad.members);
  const members = want === 'active' ? squad.members : refillTheSquad(w, state, keepNamedWorkersAtTheirShops(w, state, squad.members));
  if (squad.mode !== want) command(w, { type: 'SetSquadMode', squadId: squad.id, mode: want });
  if (want !== 'off') keepToolLaborsOffTheSquad(w, state, members);
  keepTheSquadOffTheBenches(w, state, members);
}

/**
 * T-733: a soldier at drill is nobody's specialist. The economy's choices of a specialist (the
 * builder, the furnaces' workers, the bench specialists, the woodcutter) pass over the founders, the
 * roles already held, the watch and the strong squad's `trained`, but not this squad, which trains
 * full time and does no civilian work (16). On `defence-year` at cadence 20 the founding woodcutter
 * died on day 153, and to the end the economy's woodcutter was an immigrant at drill: dedicated to
 * felling, his woodcutting taken off him again (`keepToolLaborsOffTheSquad`), and nobody kept on the
 * chops; a bench specialist chosen so is named to its workshop and taken out of the squad
 * (`keepNamedWorkersAtTheirShops`), which keeps the squad short. As a player does not make a full-time
 * soldier the woodcutter, the script keeps the squad's living members and those stood down, but the
 * founders, as the strong squad's `trained` (the defence fortress has no strong squad,
 * `strongSquad = false`, so nothing else reads it here). So the carpenter is never a member
 * (`keepACarpenter`), a specialist the refill takes in (`refillTheSquad`) is not named back to a
 * bench, and a member leaving the squad for its workshop is a candidate again. The founders' trades
 * are the fixture's: the founding woodcutter at drill stays the fortress's feller (`keepWoodcutter`
 * counts a founder in `trained` gone, and would name a dedicated feller from nine adults), and a
 * founder named to a bench leaves the squad for it (`keepNamedWorkersAtTheirShops`).
 */
function keepTheSquadOffTheBenches(w: TestWorld, state: DefenceYearState, members: readonly number[]): void {
  const fortress = state.fortress;
  const ent = w.game.world.entities;
  const founders = w.game.arrival?.dwarves ?? [];
  const trained = [...new Set([...members, ...(fortress.stoodDown ?? [])])].filter((id) => ent.alive(id) && !founders.includes(id));
  (fortress.strong ??= { marksSquadId: 0, trained: [], day: -1 }).trained = trained;
}

/**
 * T-578: a workshop's named worker does not drill. The fortress script stands the seventh founder,
 * its smith, and the founding mason in its squad from day 1, which in the three-year runs is off
 * duty but under an alert; here the squad trains full time from the first barracks, and a soldier
 * at drill does no civilian work (16) while a workshop with a named worker offers its job to nobody
 * else (12). So the forge's job for the squad's kit stood open from about day 27 to the end of the
 * run and the economy never left its arming phase; with the smith freed the kit was forged, and the
 * mason, then named to the craftdwarf's workshop for the stone crafts, left its jobs open for weeks
 * at a time in turn. As a player does, the script takes every workshop's named worker out of the
 * squad while the alert is down (never in a fight), and, if that leaves the squad under SQUAD_SIZE,
 * fills it as `refillTheSquad` does, never with one it has just taken out, so that the fixture's own
 * refill never puts one back. Returns the squad's members after it.
 */
export function keepNamedWorkersAtTheirShops(w: TestWorld, state: DefenceYearState, members: readonly number[]): readonly number[] {
  const ent = w.game.world.entities;
  const named = new Set(ent.with(C.Workshop).map((id) => ent.get(id, C.Workshop)?.assignedWorker ?? 0).filter((id) => id !== 0));
  const out = members.filter((id) => named.has(id));
  if (out.length === 0) return members;
  const kept = members.filter((id) => !named.has(id));
  command(w, { type: 'SetSquadMembers', squadId: state.fortress.squadId, members: kept });
  note(state, w, `${out.join(', ')} leave the squad for their workshops`);
  return refillTheSquad(w, state, kept, out);
}

/**
 * T-724: the specialists' roles a refill of the squad may take, the least needed first: the gems and
 * the stone crafts are goods for the caravans, a woodcutter's felling is the founder's too
 * (`keepWoodcutter`), and the builder's and the carpenter's work goes on more slowly in other hands.
 * Never the metal chain (forge, smelter, fuel, charcoal), which arms the squad.
 */
const DRAFTED_ROLES: readonly string[] = ['jeweler', 'craftdwarf', 'woodcutter', 'builder', 'carpenter'];

/**
 * T-724: the fallen are replaced from the specialists when nobody else is free. The fortress
 * script's refill (`three_years_fortress.ts`, T-387) takes no specialist, brewer, farmer or cook, and
 * the defence script filled the squad only when it took a named worker out, so on
 * `defence-year` at cadence 20 a Gloam ambush on day 153 killed two of the three soldiers and four
 * civilians, and the squad trained with one from day 158 to the end: of the nine adults left, six
 * held a role or a workshop, one the still and one the watch. As a player does, while the alert is
 * down and the squad (with those stood down) is under SQUAD_SIZE, the script fills it: first from the
 * adults outside it whom no role holds and no workshop names, the newest first; then from the
 * specialists of DRAFTED_ROLES, in its order (the newest first within a role). The brewer, the
 * broker, the founding farmer and cook and the watchman are kept, as the fortress script keeps
 * them, and so are those in `leaving`, whom `keepNamedWorkersAtTheirShops` has just taken out for
 * their workshops. A specialist taken in leaves its role and its workshop, and as a soldier is one
 * the economy's choices of a specialist pass over (`keepTheSquadOffTheBenches`, T-733), so that the
 * economy, choosing again, does not name it back to a bench and so out of the squad. T-733: the
 * named workers' replacements are found by these rules too, so no soldier comes into the squad
 * holding a role. Returns the squad's members after it.
 */
export function refillTheSquad(w: TestWorld, state: DefenceYearState, members: readonly number[], leaving: readonly number[] = []): readonly number[] {
  if (w.game.world.fortress.alert !== 'calm') return members;
  const fortress = state.fortress;
  const ent = w.game.world.entities;
  const living = members.filter((id) => ent.alive(id));
  const down = (fortress.stoodDown ?? []).filter((id) => ent.alive(id) && !living.includes(id));
  const short = SQUAD_SIZE - living.length - down.length;
  if (short <= 0) return members;
  const { economy } = fortress;
  const roleOf = new Map(Object.entries(economy.specialists).map(([role, id]) => [id, role] as const));
  const founders = w.game.arrival?.dwarves ?? [];
  const kept = new Set([founders[FOUNDING_FARMER], founders[FOUNDING_COOK], economy.brewer, economy.broker?.id]);
  const named = new Map<number, number[]>();
  for (const shop of ent.with(C.Workshop)) {
    const worker = ent.get(shop, C.Workshop)?.assignedWorker ?? 0;
    if (worker !== 0) named.set(worker, [...(named.get(worker) ?? []), shop]);
  }
  const onWatch = new Set((fortress.watch ?? []).map((post) => post.dwarfId));
  // 0: no role and no workshop; 1 + its place in DRAFTED_ROLES: a specialist the refill may take; -1: none.
  const rank = (id: number): number => {
    const role = roleOf.get(id);
    if (role === undefined) return named.has(id) ? -1 : 0;
    const at = DRAFTED_ROLES.indexOf(role);
    return at < 0 ? -1 : 1 + at;
  };
  const recruits = w.readers.of<DwarvesReader>('10').adults()
    .filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress' && !members.includes(id) && !leaving.includes(id) && !down.includes(id) &&
      !onWatch.has(id) && !kept.has(id) && rank(id) >= 0)
    .sort((a, b) => rank(a) - rank(b) || b - a).slice(0, short);
  if (recruits.length === 0) return members;
  const released: string[] = [];
  for (const id of recruits) {
    const role = roleOf.get(id);
    if (role === undefined) continue;
    released.push(`${id} (${role})`);
    delete economy.specialists[role];
    for (const shop of named.get(id) ?? []) command(w, { type: 'SetWorkshopWorker', workshopId: shop, dwarfId: 0 });
  }
  const next = [...living, ...recruits];
  command(w, { type: 'SetSquadMembers', squadId: fortress.squadId, members: next });
  note(state, w, `${recruits.join(', ')} join a squad of ${living.length + down.length}${released.length ? `, leaving their roles: ${released.join(', ')}` : ''}`);
  return next;
}

/** T-660: the founder the fortress script makes its farmer (`three_years_fortress.ts`, the professions). */
const FOUNDING_FARMER = 4;
/** T-724: and its cook, whom its squad's refill keeps a civilian with the farmer. */
const FOUNDING_COOK = 5;

/** The labors whose tool a worker keeps while the labor is on (11 § Assignment). */
const TOOL_LABORS = ['mining', 'woodcutting'] as const;
/**
 * Labors a dwarf outside a squad on duty must hold: T-578's mechanics, for the traps' rearming,
 * T-581's carpentry, for the carpenter's workshop (its beds, barrels and bins), and T-632's
 * cleaning, for a jammed trap's cleaning (19).
 */
const CIVILIAN_LABORS = ['mechanics', 'carpentry', 'cleaning'] as const;

/**
 * T-567: a squad that trains or stands to arms does no civilian work, and a soldier keeps the pick or
 * axe of a tool labor it holds (11 § Assignment). The fortress script stands the founding miners and
 * the woodcutter in its squad, which in the three-year runs is off duty but under an alert; here it
 * trains from the first barracks, so from about day 28 the fortress's two picks and its axe were held
 * by soldiers at drill, and no room was dug until about day 120. As a player does, the script takes
 * mining and woodcutting from the soldiers whenever the squad is on duty (T-547 did it for the
 * archery range's room alone), so they leave their picks and axe on the next stockpile they pass
 * (11), and gives each labor to a dwarf outside the squad when none there has it: an immigrant no
 * specialist role, brewer or broker holds if there is one, the most skilled first, then the lowest id.
 *
 * T-578: the same for mechanics, the labor of the traps' rearming (19), which needs no
 * tool, so the soldiers keep it. Once the squad's kit was forged the economy dedicated the founding
 * mason, the fortress's mechanic, to the stone crafts, and the only dwarves left with mechanics were
 * immigrants at drill: the cage trap that caught a raider on day 116 stood spent, its rearm job
 * open with an empty cage in stock, to the end of the run.
 *
 * T-581: and for carpentry. The founders' labors follow their professions and the economy keeps its
 * specialists, brewer and builder on their own crafts, so once the armed squad stood at five the
 * founding woodcutter and the two immigrants with carpentry were all at drill: on `defence-year` at
 * cadence 20 a carpenter's job stood open from day 82 for 87 days, nobody outside the squad able to
 * take it.
 *
 * T-632: and for cleaning, the labor of a jammed trap's `clean_trap` (19), which the economy's
 * specialists do not keep: on `defence-year` a weapon trap jammed on day 214 and its clean job
 * stood open to the end, the only dwarves with cleaning at drill or on watch.
 *
 * T-660: the founding farmer is the last choice for a labor. Given the pick when no immigrant was
 * free, he dug the deep shaft's priority-4 drifts, as urgent to him as his own planting (farming's
 * labor priority raises the plots' 5 to 4) and nearer, from day 106 to 155 of a timeline (48 digs a
 * week, no planting); 84 plant and 30 harvest jobs stood open, the plants and meals ran out on day
 * 134, and three dwarves starved. A player keeps the farmer on the farm.
 */
export function keepToolLaborsOffTheSquad(w: TestWorld, state: DefenceYearState, members: readonly number[]): void {
  const ent = w.game.world.entities;
  const jobs = w.readers.of<JobsReader>('11');
  const dwarves = w.readers.of<DwarvesReader>('10');
  // T-580: a watchman at the gate is on duty, as a soldier is, and does no civilian work either.
  const onWatch = new Set((state.fortress.watch ?? []).map((post) => post.dwarfId));
  const civilians = dwarves.adults().filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress' && !members.includes(id) && !onWatch.has(id));
  const free = new Set(specialistCandidates(w, state.fortress));
  const { economy } = state.fortress;
  const dedicated = new Set([...Object.values(economy.specialists), economy.brewer ?? 0]);
  const farmer = w.game.arrival?.dwarves[FOUNDING_FARMER] ?? 0;
  for (const labor of [...TOOL_LABORS, ...CIVILIAN_LABORS]) {
    if (!civilians.some((id) => jobs.laborEnabled(id, labor))) {
      // A dwarf the economy dedicates would have the labor taken back at its next look.
      const pool = (TOOL_LABORS as readonly string[]).includes(labor) ? civilians : civilians.filter((id) => !dedicated.has(id));
      const pick = pool.slice().sort((a, b) => Number(free.has(b)) - Number(free.has(a)) || Number(a === farmer) - Number(b === farmer) ||
        dwarves.skill(b, labor) - dwarves.skill(a, labor) || a - b)[0];
      if (pick !== undefined) command(w, { type: 'SetLabor', dwarfId: pick, labor, on: true });
    }
    if (!(TOOL_LABORS as readonly string[]).includes(labor)) continue;
    for (const id of members) {
      if (ent.alive(id) && jobs.laborEnabled(id, labor)) command(w, { type: 'SetLabor', dwarfId: id, labor, on: false });
    }
  }
}

/** T-582: the fewest adults with which the defence fortress keeps a dwarf at the carpenter's workshop. */
const CARPENTER_POPULATION = 9;

/**
 * T-582: a dwarf kept at the carpenter's workshop, its named worker, with carpentry (and hauling) its
 * only labors. T-581's civilian with carpentry was, on `defence-year` at cadence 20, the founding
 * farmer, whose planting and brewing are a step ahead of a workshop's job (11 § Assignment): with
 * the squad at drill and the woodcutter in it, the carpenter's chair job stood open from day 35 to
 * day 91 with beds ordered behind it, and the fortress slept 10 to 12 dwarves on its first three
 * beds to day 98, with straw in stock. As a player does once the squad trains, the script names a
 * carpenter: an immigrant no role holds, outside the squad if one is, the most skilled first, then
 * the lowest id; the economy counts it among its specialists, so no other role takes it, and a
 * named worker leaves the squad (`keepNamedWorkersAtTheirShops`). Below CARPENTER_POPULATION
 * adults, or once it dies, none is kept, and the economy gives a released specialist its labors back.
 */
export function keepACarpenter(w: TestWorld, state: DefenceYearState, members: readonly number[]): void {
  const fortress = state.fortress;
  const ent = w.game.world.entities;
  const shop = fortress.placedIds['carpenter'] ?? 0;
  const { specialists } = fortress.economy;
  if (w.readers.of<BuildingsReader>('14').get(shop)?.state !== 'built') return;
  let carpenter = specialists['carpenter'];
  if (carpenter !== undefined && !ent.alive(carpenter)) { delete specialists['carpenter']; carpenter = undefined; }
  const adults = w.readers.of<DwarvesReader>('10').adults().filter((id) => ent.get(id, C.Creature)?.faction === 'fortress');
  if (carpenter === undefined) {
    if (adults.length < CARPENTER_POPULATION) return;
    const dwarves = w.readers.of<DwarvesReader>('10');
    carpenter = specialistCandidates(w, fortress).sort((a, b) => Number(members.includes(a)) - Number(members.includes(b)) ||
      dwarves.skill(b, 'carpentry') - dwarves.skill(a, 'carpentry') || a - b)[0];
    if (carpenter === undefined) return;
    specialists['carpenter'] = carpenter;
  }
  dedicate(w, fortress, carpenter, ['carpentry']);
  if (ent.get(shop, C.Workshop)?.assignedWorker !== carpenter) command(w, { type: 'SetWorkshopWorker', workshopId: shop, dwarfId: carpenter });
}

/** Living hostiles of the parties that are on the map. */
function hostiles(w: TestWorld): number[] {
  const ent = w.game.world.entities;
  const out: number[] = [];
  for (const pId of ent.with(C.Party)) {
    const p = ent.get(pId, C.Party);
    if (!p || p.state === 'gone') continue;
    out.push(...p.members.filter((m) => ent.alive(m) && ent.get(m, C.Position) !== undefined));
  }
  return out;
}

/** How many of the squad hold a weapon. */
function armedCount(w: TestWorld, squadId: number): number {
  const combat = w.readers.of<CombatReader>('16');
  return (combat.squads().find((q) => q.id === squadId)?.members ?? []).filter((id) => combat.weaponOf(id) !== 0).length;
}

/** At least three of the squad hold a weapon. */
function squadArmed(w: TestWorld, squadId: number): boolean {
  const combat = w.readers.of<CombatReader>('16');
  const members = combat.squads().find((q) => q.id === squadId)?.members ?? [];
  return members.filter((id) => combat.weaponOf(id) !== 0).length >= 3;
}

/**
 * Under the alert: hostiles of an ambush, a band or a thief that have come up the corridor stand at
 * the locked north door, over the traps. While they are fewer than the squad's armed members the
 * north door is opened to the squad, which waits behind it on the gate stair and is ordered to kill
 * each of them; the door goes back to locking on the alert once the corridor is clear. A raid is
 * never sallied on: the bridge closes the corridor behind it (checkDefenceWorks).
 *
 * T-506 measured why (reports/audits/2026-11-10-t506-defence-year-sally.md). Behind the second line
 * (T-518) an open north door no longer lets a raid into the halls, but a sally has nothing to win: a
 * raid that the cage robs of its captain falls to 48 and breaks the moment it is out of a fight, and
 * a squad that meets it there keeps it fighting (18 § Morale), so it takes heart and loots; a steady
 * raid whose captain no trap took kills the soldiers who meet it in the corridor and loots all the
 * same; and a broken raid is off the map before the squad reaches it.
 *
 * T-732: outside a sally the north door is the fortress script's: it locks on the alert, and opens
 * while the watch looks at the gate before an alert comes down (`lookBeforeAllClear`). This script
 * locked it again whenever it saw it open with no sally on, so at each look of a run the two
 * opened and locked it in turn (90 times in one `defence_year` run), and each lock set anew let it
 * stand unlocked until the civilians were in again (19 § The airlock). It now locks the door only
 * when its own sally ends, and not while a look holds it open, which `endLook` locks once done.
 */
export function checkDefenceRaid(w: TestWorld, state: DefenceYearState): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const ent = w.game.world.entities;
  const inCorridor = hostiles(w).filter((id) => {
    const p = ent.get(id, C.Position);
    return p !== undefined && ent.get(id, C.Hostile)?.stealthed !== true && state.corridor.includes(w.index(p.x, p.y, p.z));
  });
  const door = state.fortress.gateDoorId2;
  const squadId = state.fortress.squadId;
  if (door === 0 || buildings.get(door)?.state !== 'built') return;
  const raid = new Set(raiders(w));
  if (w.game.world.fortress.alert === 'hearth' && inCorridor.length > 0 && !inCorridor.some((id) => raid.has(id)) &&
      squadId !== 0 && squadArmed(w, squadId) && inCorridor.length < armedCount(w, squadId)) {
    // The fortress script sets the gate's doors back to lock on the alert at each look
    // (checkFortressDefense): the door is opened again, and the opening noted once.
    if (buildings.get(door)?.mode !== 'open') command(w, { type: 'SetDoorMode', buildingId: door, mode: 'open' });
    if (state.sallying !== true) note(state, w, `north door opened to the squad on ${inCorridor.length} in the corridor`);
    state.sallying = true;
    const orders = w.readers.of<CombatReader>('16').squads().find((q) => q.id === squadId)?.orders ?? [];
    for (const targetId of inCorridor) {
      if (!orders.some((o) => o.kind === 'kill' && o.targetId === targetId)) command(w, { type: 'SquadOrder', squadId, order: { kind: 'kill', targetId } });
    }
  } else if (state.sallying === true) {
    state.sallying = false;
    if (state.fortress.looking === undefined && buildings.get(door)?.mode !== 'lock_on_alert') {
      command(w, { type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' });
      note(state, w, 'north door locks on the alert again');
    }
  }
}

export interface DefenceYearOptions {
  readonly ticks?: number;
  /** The world seed; the scenario's own is `defence-year`. */
  readonly seed?: string;
  /** Ticks between two looks at the defence (WATCH_EVERY); another value moves only the job timeline. */
  readonly watchEvery?: number;
  /** Called once, before the first tick, to attach observers. */
  readonly observe?: (w: TestWorld, state: DefenceYearState) => void;
  /** Looked at every 100 ticks; true ends the run early. */
  readonly until?: (w: TestWorld, state: DefenceYearState) => boolean;
  /** Looked at every WATCH_EVERY ticks. */
  readonly watch?: (w: TestWorld, state: DefenceYearState) => void;
}

export function playDefenceYear(options: DefenceYearOptions = {}): { w: TestWorld; state: DefenceYearState } {
  const { ticks = DEFENCE_YEAR_TICKS, seed = 'defence-year', watchEvery = WATCH_EVERY, observe, until, watch } = options;
  // The defences are tested against the parties that 18 sends. Natural surface arrivals are left
  // out, as in `hospital_run`: which dwarf a boar kills is not what the assertions are about.
  // T-451: level ground; its corridor and walls are laid out by hand at fixed tiles.
  const w = threeYearsWorld(seed, 2, 'none', 0);
  const fortress = setupThreeYearsFortress(w);
  const state = createDefenceYear(w, fortress);
  observe?.(w, state);
  checkDefenceWorks(w, state);
  let lastManaged = -Infinity;
  while (w.tick < ticks) {
    stepTrading(w, fortress, Math.min(watchEvery, ticks - w.tick));
    checkFortressDefense(w, fortress);
    checkDefenceSquad(w, state);
    checkDefenceRaid(w, state);
    watch?.(w, state);
    if (w.tick - lastManaged >= 100) {
      lastManaged = w.tick;
      checkFortressWorkOrders(w, fortress);
      checkFortressRooms(w, fortress);
      checkFortressCaveFarm(w, fortress);
      checkDefenceWorks(w, state);
      if (until?.(w, state) === true) break;
    }
  }
  return { w, state };
}
