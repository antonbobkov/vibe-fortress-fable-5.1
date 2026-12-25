/**
 * T-816: the three-year script answers the Thane's builder's whims as it answers fine meals and
 * something strong (`three_years_making_do.ts`, `answerTheThane`). T-813 found that the builder's
 * rows cost the sweep lives only because its player answered none of them: the fortress was pleased
 * half as often. While a builder's whim stands and is not met, the player gives it one order or one
 * designation, and takes the order back when the whim passes:
 * - a statue in the hall: a statue ordered at the mason's, placed in a corner of the hearth hall once made;
 * - a fine table and chair in the dining hall: a table and a chair ordered at the carpenter's until one
 *   of each is fine or better, then placed in the dining hall; while it waits for its builder, the
 *   poorer tables (or chairs) are set aside (forbidden), so the builder brings the fine one;
 * - an engraved bedroom: the smoothed tiles of the Thane's bedroom designated for engraving;
 * - a grander hall: what the room inspector says raises it: the hall's rough stone smoothed and its
 *   smoothed tiles engraved, and once nothing is left to smooth or engrave, a statue in a free corner;
 * - a smooth hearth hall: the hall's rough stone smoothed;
 * - something superior: no answer; the crafters make what they make.
 * The designations go a step ahead of routine work (`whimWork`), and those already standing are raised
 * to it. A statue or a piece of furniture placed for the Thane stays (it joins the halls' furniture,
 * which is placed again when it is gone), so a later whim of the same row is met as it is drawn.
 * Nothing here sends a command while no builder's whim stands.
 */
import { C } from '@core/components';
import { Designation } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import { command } from './script-commands';
import { BUILD, ROUTINE } from './three_years_economy';
import { designateEngraveTiles, designateSmoothTiles, withBorderWalls, type FortressState } from './three_years_fortress';
import { forbid, freeItems } from './three_years_making_do';
import type { TestWorld } from './test-world';

/** The builder's whims the script answers. */
export const BUILDER_WHIMS: ReadonlySet<string> = new Set(['whim_statue_hall', 'whim_fine_furniture', 'whim_engraved_room', 'whim_hall_tier', 'whim_smooth_hall']);
/** Fine: the quality the fine table and chair ask for. */
export const FINE_QUALITY = 2;
/**
 * The hearth hall's corners, from the fortress centre, where a statue stands out of the way (the hall is
 * cx+8..cx+13, cy+4..cy+8). T-895: its east corners only. Its west corners are where the second line's
 * way round (`innerRingTiles`) comes into the hall, and the stair's foot's walled corner beside each
 * leaves no diagonal past a statue there: on `three-years-p4-2` (shift 0) a statue on one and the
 * cistern's open well column on the other cut the hearth hall off when the line locked, the raid of
 * day 320 left the 21 living there, and the hospital's chest stood out of every dwarf's reach.
 */
export const STATUE_CORNERS: readonly (readonly [number, number])[] = [[13, 4], [13, 8]];
/**
 * Where the Thane's table and chair go in the dining hall, from the fortress centre: the free tiles
 * between the hall's own tables, chairs and candle stand, clear of the corners a lantern takes.
 */
export const FINE_FURNITURE_SPOTS: readonly (readonly [number, number])[] = [[0, 6], [1, 6], [3, 6], [0, 5], [0, 7], [4, 5], [4, 7]];

/** The priority of the whim's designations: a step ahead of routine work (a function: the economy module is read in a cycle). */
function whimWork(): number {
  return ROUTINE - 1;
}

/** A workshop of the script's that is built, or 0. */
function builtShop(w: TestWorld, state: FortressState, key: string): number {
  const id = state.placedIds[key];
  return id !== undefined && w.readers.of<BuildingsReader>('14').get(id)?.state === 'built' ? id : 0;
}

/** Keeps one `once` order of a recipe at a workshop, first in its list, while `want`; takes it back otherwise. */
function onceOrder(w: TestWorld, state: FortressState, shopKey: string, recipeId: string, want: boolean): void {
  const shop = builtShop(w, state, shopKey);
  if (shop === 0) return;
  const recipe = w.game.registry.table('recipes').index(recipeId);
  const orders = w.game.world.entities.get(shop, C.Workshop)?.orders ?? [];
  const at = orders.findIndex((o) => o.mode === 'once' && o.recipe === recipe);
  if (!want) {
    if (at >= 0) command(w, { type: 'RemoveWorkOrder', workshopId: shop, index: at });
    return;
  }
  if (at >= 0 || !command(w, { type: 'AddWorkOrder', workshopId: shop, order: { recipeId, mode: 'once', remaining: 1, priority: ROUTINE } }).ok) return;
  const last = (w.game.world.entities.get(shop, C.Workshop)?.orders.length ?? 1) - 1;
  if (last > 0) command(w, { type: 'ReorderWorkOrder', workshopId: shop, from: last, to: 0 });
}

function quality(w: TestWorld, itemId: number): number {
  return itemId === 0 ? 0 : w.game.world.entities.get(itemId, C.Item)?.quality ?? 0;
}

/** Places a piece for the Thane: it joins the halls' furniture, and waits as a piece until it is built. */
function placePiece(w: TestWorld, state: FortressState, type: string, origin: number, forbidden: number[]): boolean {
  if (!command(w, { type: 'PlaceBuilding', buildingType: type, origin, orientation: 0, materialChoice: 0, priority: BUILD }).ok) {
    forbid(w, forbidden, false);
    return false;
  }
  (state.hallFurniture ??= []).push({ type, origin, priority: BUILD });
  (state.economy.thanePieces ??= []).push({ building: w.readers.of<BuildingsReader>('14').at(origin), forbidden });
  return true;
}

/**
 * The pieces placed for the Thane that wait for their builder: once built, gone, or the whim passed,
 * the poorer items set aside for them go back to the stocks.
 */
function tendPieces(w: TestWorld, state: FortressState, whimId: string | null): void {
  const pieces = state.economy.thanePieces;
  if (pieces === undefined || pieces.length === 0) return;
  const buildings = w.readers.of<BuildingsReader>('14');
  const builder = whimId !== null && BUILDER_WHIMS.has(whimId);
  state.economy.thanePieces = pieces.filter((piece) => {
    const b = buildings.get(piece.building);
    if (builder && b !== undefined && b.state !== 'built') return true;
    forbid(w, piece.forbidden, false);
    return false;
  });
}

/** Whether a piece placed for the Thane is still on its way. */
function pieceWaiting(w: TestWorld, state: FortressState, type: string): boolean {
  const buildings = w.readers.of<BuildingsReader>('14');
  return (state.economy.thanePieces ?? []).some((p) => buildings.get(p.building)?.typeId === type);
}

/**
 * A statue in the hearth hall: placed in a free corner once one is in stock, else made at the mason's.
 * Without `another`, none is wanted once a statue stands in a corner. Returns whether one is to be made.
 */
function statueInHall(w: TestWorld, state: FortressState, another: boolean): boolean {
  if (!state.hearthHallSetup || pieceWaiting(w, state, 'statue')) return false;
  const buildings = w.readers.of<BuildingsReader>('14');
  const corners = STATUE_CORNERS.map(([dx, dy]) => w.index(state.cx + dx, state.cy + dy, state.hallZ));
  const standing = corners.map((t) => buildings.get(buildings.at(t))).filter((b) => b?.typeId === 'statue');
  if (standing.some((b) => b?.state !== 'built')) return false;
  if (!another && standing.length > 0) return false;
  const free = corners.find((t) => buildings.at(t) === 0 && buildings.ghost('statue', t, 0).reason === null && !cutsAWay(w, t));
  if (free === undefined) return false;
  if (w.readers.of<ItemsReader>('13').available('statue') === 0) return true;
  placePiece(w, state, 'statue', free, []);
  return false;
}

/**
 * Whether a statue on `tile` would cut a way: the tiles round it a walker may stand on, taken in turn
 * round it (each beside the next), fall into more than one run, so a walk that went through the tile
 * may have no way round it. On `defence-year` the hall's corner (13, 4) was where the corridor to the
 * east bedrooms came in: a statue there (day 125) shut a dwarf asleep in its bed out of the halls, and
 * it died of thirst three weeks later with 333 drinks in stock.
 */
function cutsAWay(w: TestWorld, tile: number): boolean {
  const map = w.map;
  const x = map.xOf(tile), y = map.yOf(tile), z = map.zOf(tile);
  const ring: readonly (readonly [number, number])[] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
  const open = ring.map(([dx, dy]) => map.inBounds(x + dx, y + dy, z) && w.readers.pathing.passable(map.index(x + dx, y + dy, z), 'walker'));
  let runs = 0;
  for (let k = 0; k < open.length; k += 1) if (open[k] && !open[(k + open.length - 1) % open.length]) runs += 1;
  return runs > 1;
}

/**
 * A fine table (or chair) in the dining hall: once one of fine quality or better is free, it is
 * placed on a free spot, with the poorer ones set aside; until then one is made at the carpenter's.
 * None is wanted while one stands in the hall. Returns whether one is to be made.
 */
function fineInDiningHall(w: TestWorld, state: FortressState, type: string): boolean {
  if (!state.diningHallSetup || pieceWaiting(w, state, type)) return false;
  const buildings = w.readers.of<BuildingsReader>('14');
  const hall = new Set(state.diningHallTiles);
  const fineBuilt = buildings.byType(type).some((id) => {
    const b = buildings.get(id);
    return b?.state === 'built' && b.footprint.some((t) => hall.has(t)) && quality(w, b.itemId) >= FINE_QUALITY;
  });
  if (fineBuilt) return false;
  const free = freeItems(w, type);
  if (!free.some((it) => quality(w, it.id) >= FINE_QUALITY)) return true;
  const spot = FINE_FURNITURE_SPOTS.map(([dx, dy]) => w.index(state.cx + dx, state.cy + dy, state.hallZ))
    .find((t) => buildings.at(t) === 0 && buildings.ghost(type, t, 0).reason === null);
  if (spot === undefined) return false;
  const poorer = free.filter((it) => quality(w, it.id) < FINE_QUALITY).map((it) => it.id);
  forbid(w, poorer, true);
  placePiece(w, state, type, spot, poorer);
  return false;
}

/** Raises the standing designations of these kinds on these tiles to the whim's priority. */
function raiseDesignations(w: TestWorld, tiles: readonly number[], kinds: readonly Designation[]): void {
  const slow = tiles.filter((t) => kinds.includes(w.map.designationAt(t) as Designation) && w.map.designationPriorityAt(t) > whimWork());
  if (slow.length > 0) command(w, { type: 'SetDesignationPriority', tiles: slow, priority: whimWork() });
}

/** The Thane's bedroom engraved: its smoothed tiles and walls designated for engraving. */
function engraveThaneBedroom(w: TestWorld): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const thane = w.readers.of<DwarvesReader>('10').holder('thane');
  const room = thane === 0 ? 0 : buildings.bedroomOf(thane);
  const tiles = room === 0 ? [] : buildings.zone(room)?.tiles ?? [];
  if (tiles.length === 0) return;
  designateEngraveTiles(w, tiles, whimWork());
  raiseDesignations(w, withBorderWalls(w, tiles), [Designation.Engrave]);
}

/**
 * A grander hearth hall, as the room inspector says to raise it: its rough stone smoothed and its
 * smoothed tiles engraved; once none is left to work, a statue in a free corner. Returns whether a
 * statue is to be made.
 */
function raiseTheHall(w: TestWorld, state: FortressState): boolean {
  if (!state.hearthHallSetup) return false;
  const hearth = w.index(state.cx + 10, state.cy + 6, state.hallZ);
  const tiles = state.hearthHallTiles.filter((t) => t !== hearth);
  designateSmoothTiles(w, tiles, whimWork());
  designateEngraveTiles(w, tiles, whimWork());
  const around = withBorderWalls(w, tiles);
  raiseDesignations(w, around, [Designation.Smooth, Designation.Engrave]);
  if (around.some((t) => w.map.designationAt(t) === Designation.Smooth || w.map.designationAt(t) === Designation.Engrave)) return false;
  return statueInHall(w, state, true);
}

/** A smooth hearth hall: its rough stone, floors and walls, designated for smoothing. */
function smoothTheHall(w: TestWorld, state: FortressState): void {
  if (!state.hearthHallSetup) return;
  designateSmoothTiles(w, state.hearthHallTiles, whimWork());
  raiseDesignations(w, withBorderWalls(w, state.hearthHallTiles), [Designation.Smooth]);
}

/** The Thane's builder's whim of the season, answered at every look of the script (`whimId` is the whim standing, or null). */
export function answerTheBuilder(w: TestWorld, state: FortressState, whimId: string | null): void {
  tendPieces(w, state, whimId);
  let statue = false, table = false, chair = false;
  if (whimId === 'whim_statue_hall') statue = statueInHall(w, state, false);
  else if (whimId === 'whim_hall_tier') statue = raiseTheHall(w, state);
  else if (whimId === 'whim_engraved_room') engraveThaneBedroom(w);
  else if (whimId === 'whim_smooth_hall') smoothTheHall(w, state);
  else if (whimId === 'whim_fine_furniture') {
    table = fineInDiningHall(w, state, 'table');
    chair = fineInDiningHall(w, state, 'chair');
  }
  onceOrder(w, state, 'mason', 'make_statue', statue);
  onceOrder(w, state, 'carpenter', 'make_table_wood', table);
  onceOrder(w, state, 'carpenter', 'make_chair_wood', chair);
}
