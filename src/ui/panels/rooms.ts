/**
 * The bedroom tool of Zones (`panels.md` § Zones, A bedroom in one box): what a box will become, the
 * bed and the door it is to have, the rooms planned and not cut yet, and another room like the last
 * one beside it. The ground is read by {@link siteOf} and the sketch made by `../room-plan`; the
 * fortress screen draws the sketch on the map and gives the order.
 */
import type { Command } from '@core/commands';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import { PRIORITY_DEFAULT, PRIORITY_MAX, PRIORITY_MIN } from '@core/constants';
import type { TileIndex } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { RoomPlanView, ZoneView } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import type { WorkshopsReader } from '@systems/workshops';
import { fortressLabels } from '@systems/threats/reach';
import type { KeyPress } from '@platform/input';
import type { MapReader } from '@core/readers';
import { nextRoom, sketchRoom, type RoomChoice, type RoomPattern, type RoomSide, type RoomSite, type RoomSketch } from '../room-plan';
import { captionButtons, drawnCols, keyCells, label, separator, wrapLabel } from '../widgets';
import type { Surface } from '../surface';
import { acceleratorLabel } from '../keymap';
import { madeBeds } from '../other-beds';
import { accel, buildings, items, whileWorldStands, type PanelContext } from './context';
import { besideDeepWater, besideMagma, type TilePoint } from './designate';
import { cellIcon, rowMark } from './gfx';

/** The zone type the tool makes. */
export const ROOM_ZONE = 'bedroom';
const DOOR = 'door';
const BED = 'bed';
const SIDES: readonly RoomChoice['side'][] = ['near', 's', 'n', 'e', 'w', 'none'];
/** Marks that leave ground to walk on. */
const OPENS: ReadonlySet<Designation> = new Set([Designation.Dig, Designation.StairsUp, Designation.StairsDown, Designation.StairsUpDown, Designation.Ramp]);

/** The beds it offers, in the build list's order of content: every one-tile building tagged `sleep`. */
export function bedTypes(ctx: PanelContext): string[] {
  return (buildings(ctx)?.types() ?? []).filter((row) => row.tags.includes('sleep') && row.footprint.w * row.footprint.h === 1).map((row) => row.id);
}

/** The ground as the player knows it: a tile not seen yet counts as rock. */
export function siteOf(ctx: PanelContext, diggable: (i: TileIndex) => boolean, asked: ReadonlySet<TileIndex> = new Set()): RoomSite {
  const map: MapReader = ctx.readers.map;
  const b = buildings(ctx);
  const labels = whileWorldStands(ctx, 'room-labels', () => fortressLabels(ctx.readers));
  const seen = (i: TileIndex): boolean => (map.flagsAt(i) & TileFlag.Discovered) !== 0;
  const plans = whileWorldStands(ctx, 'room-plan-tiles', () => new Set((b?.roomPlans() ?? []).flatMap((p) => [...p.tiles, ...p.digs, ...p.pieces.map((x) => x.origin)])));
  const roomTypes = new Set(ctx.registry.table<{ id: string; room?: boolean }>('zoneTypes').rows.filter((row) => row.room === true && row.id !== 'hearth_hall' && row.id !== 'dining_hall').map((row) => row.id));
  const inRoom = (i: TileIndex): boolean => {
    const zone = b?.zoneAt(i) ?? 0;
    return zone !== 0 && roomTypes.has(b?.zone(zone)?.type ?? '');
  };
  const marked = (i: TileIndex): boolean => OPENS.has(map.designationAt(i));
  const walkable = (i: TileIndex): boolean => seen(i) && b !== null && b.zoneTileQualifies(ROOM_ZONE, i);
  return {
    map,
    diggable: (i) => !seen(i) || diggable(i),
    open: (i) => marked(i) || walkable(i) || (seen(i) && map.kindAt(i) === TileKind.Open) || plans.has(i) || asked.has(i),
    taken: (i) => plans.has(i) || asked.has(i) || inRoom(i),
    reached: (i) => marked(i) || labels === null || labels.size === 0 || labels.has(ctx.readers.pathing.labelOf(i, 'walker')),
    sky: (i) => seen(i) && (map.flagsAt(i) & TileFlag.Outdoor) !== 0,
    wet: (i) => besideDeepWater(map, i, false) || besideMagma(map, i, 'dig'),
    floor: (i) => walkable(i) && (b?.zoneAt(i) ?? 0) === 0,
    holds: (i) => {
      const building = seen(i) ? b?.at(i) ?? 0 : 0;
      const row = building === 0 ? undefined : b?.types().find((r) => r.id === b?.get(building)?.typeId);
      return building === 0 ? null : row?.tags.includes('sleep') === true ? 'bed' : row?.tags.includes('door') === true ? 'door' : 'other';
    },
  };
}

/** What one kind of furniture still wants: how many wait for it, what is in stock and what is ordered. */
interface PieceStock { readonly have: number; readonly waiting: number; readonly short: number; readonly recipeId: string | null }

export class RoomTool {
  /** The kind of bed chosen with `[b]` or by a room copied; null while it goes by the stock ({@link bed}). */
  picked: string | null = null;
  beds = 1;
  side: RoomChoice['side'] = 'near';
  priority = PRIORITY_DEFAULT;
  /** A box with floor in it is dug, furnished and closed as rock is; off, the zone is laid on its floor alone. */
  whole = false;
  /** The plan the list has chosen (its id), or -1. */
  selected: TileIndex = -1;
  /** The tiles of the rooms ordered on a tick: while time runs their plans stand a tick later. */
  private sent: { tick: number; tiles: Set<TileIndex> } = { tick: -1, tiles: new Set() };
  /** The rooms given with the tool, the last one last: what `[r]` copies and `[x]` takes back. */
  private given: { readonly id: TileIndex; readonly pattern: RoomPattern }[] = [];

  /** Another fortress, or an earlier save of this one: the rooms given in the last are none of its own, and its clock may stand years behind. */
  reset(): void {
    this.sent = { tick: -1, tiles: new Set() };
    this.given = [];
    this.selected = -1;
    this.picked = null;
    this.priority = PRIORITY_DEFAULT;
  }

  /** What was ordered and does not stand yet: no other room is laid over it. */
  asked(ctx: PanelContext): ReadonlySet<TileIndex> {
    return ctx.readers.calendar.tick <= this.sent.tick + 1 ? this.sent.tiles : new Set();
  }

  /**
   * The kind of bed the rooms get: the one chosen, else a bed; but when no bed lies in stock that is not spoken for and
   * another kind made at a workshop does, that kind (T-1827: stone beds lay in stock and the rooms waited for wooden ones).
   */
  bed(ctx: PanelContext): string {
    if (this.picked !== null) return this.picked;
    const spare = (type: string): number => { const s = this.stock(ctx, type); return s.have - s.waiting; };
    const b = buildings(ctx);
    if (b === null || spare(BED) > 0) return BED;
    const other = madeBeds(b).filter((type) => type !== BED).map((type) => ({ type, n: spare(type) })).sort((x, y) => y.n - x.n)[0];
    return other !== undefined && other.n > 0 ? other.type : BED;
  }

  choice(): RoomChoice {
    return { beds: this.beds, side: this.side };
  }

  /** The room copied by `[r]`: the last one given, else the newest bedroom there is. */
  pattern(ctx: PanelContext): RoomPattern | null {
    const last = this.given[this.given.length - 1];
    if (last !== undefined) return last.pattern;
    const b = buildings(ctx);
    const plan = b?.roomPlans().at(-1);
    if (plan !== undefined) return patternOf(ctx, plan.tiles, plan.pieces.find((p) => p.buildingType === DOOR)?.origin);
    let newest: ZoneView | undefined;
    for (const id of b?.zonesOfType(ROOM_ZONE) ?? []) {
      const zone = b?.zone(id);
      if (zone !== undefined && (newest === undefined || zone.number > newest.number)) newest = zone;
    }
    return newest === undefined ? null : patternOf(ctx, newest.tiles);
  }

  /** `[r]` over a bedroom's settings: that room is the one to copy, its beds too. */
  copy(ctx: PanelContext, zone: ZoneView): void {
    const b = buildings(ctx);
    const kinds = new Set(bedTypes(ctx));
    const beds = [...new Set(zone.tiles.map((t) => b?.at(t) ?? 0))].map((id) => b?.get(id)?.typeId ?? '').filter((id) => kinds.has(id));
    if (beds[0] !== undefined) { this.picked = beds[0]; this.beds = Math.min(2, beds.length); }
    this.given.push({ id: -1, pattern: patternOf(ctx, zone.tiles) });
  }

  /** The room a box gives; null when the box is to be a zone on its floor alone, or no tile of it will do. */
  sketch(site: RoomSite, a: TilePoint, b: TilePoint): RoomSketch | null {
    return this.floorOnly(site, a, b) ? null : sketchRoom(site, a, b, this.choice());
  }

  /** The box has floor in it and the tool is not set to finish the whole room. */
  floorOnly(site: RoomSite, a: TilePoint, b: TilePoint): boolean {
    if (this.whole) return false;
    for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y += 1) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x += 1) {
      if (site.map.inBounds(x, y, a.z) && site.floor(site.map.index(x, y, a.z))) return true;
    }
    return false;
  }

  /** Where `[r]` puts the next room, or null. */
  next(ctx: PanelContext, site: RoomSite): RoomSketch | null {
    const pattern = this.pattern(ctx);
    if (pattern === null) return null;
    return whileWorldStands(ctx, `next-room:${JSON.stringify([pattern, this.choice(), this.given.length])}`, () => nextRoom(site, pattern, this.choice()));
  }

  /** The order of a sketch: the digging first, so that 03 may refuse it, then the plan. */
  commands(ctx: PanelContext, sketch: RoomSketch): Command[] {
    const bed = this.bed(ctx);
    const pieces = [
      ...sketch.beds.map((origin) => ({ buildingType: bed, origin, orientation: 0 })),
      ...(sketch.door === null || sketch.door.hung ? [] : [{ buildingType: DOOR, origin: sketch.door.tile, orientation: sketch.door.side === 'n' || sketch.door.side === 's' ? 0 : 1 }]),
    ];
    const dig: Command = { type: 'Designate', tiles: sketch.digs, kind: 'dig', priority: this.priority };
    const plan: Command = { type: 'PlanRoom', zoneType: ROOM_ZONE, tiles: sketch.tiles, digs: sketch.digs, pieces, priority: this.priority };
    return sketch.digs.length === 0 ? [plan] : [dig, plan];
  }

  remember(ctx: PanelContext, sketch: RoomSketch): void {
    const { tick } = ctx.readers.calendar;
    if (tick > this.sent.tick + 1) this.sent = { tick, tiles: new Set() };
    this.sent.tick = tick;
    for (const i of [...sketch.tiles, ...sketch.digs]) this.sent.tiles.add(i);
    this.given.push({ id: sketch.tiles[0] as TileIndex, pattern: { rect: sketch.rect, door: sketch.door } });
    this.selected = -1;
  }

  /** The plan chosen in the list, or null. */
  chosen(ctx: PanelContext): RoomPlanView | null {
    return (buildings(ctx)?.roomPlans() ?? []).find((p) => p.id === this.selected) ?? null;
  }

  /** The plan `[x]` takes back: the chosen one, else the last one given that still stands; or the one asked for. */
  takeBack(ctx: PanelContext, id?: TileIndex): RoomPlanView | null {
    const plans = buildings(ctx)?.roomPlans() ?? [];
    if (id !== undefined) return plans.find((p) => p.id === id) ?? null;
    const chosen = this.chosen(ctx);
    if (chosen !== null) return chosen;
    for (let k = this.given.length - 1; k >= 0; k -= 1) {
      const plan = plans.find((p) => p.id === this.given[k]?.id);
      if (plan !== undefined) return plan;
    }
    return null;
  }

  takenBack(id: TileIndex): void {
    this.sent.tiles.clear();
    this.given = this.given.filter((g) => g.id !== id);
    this.selected = -1;
  }

  setPriority(n: number): void {
    this.priority = Math.max(PRIORITY_MIN, Math.min(PRIORITY_MAX, n));
  }

  /** `Tab`: the next planned room of the list. */
  cycle(ctx: PanelContext, step: number): RoomPlanView | null {
    const plans = buildings(ctx)?.roomPlans() ?? [];
    if (plans.length === 0) return null;
    const at = plans.findIndex((p) => p.id === this.selected);
    const plan = plans[at < 0 ? (step > 0 ? 0 : plans.length - 1) : (at + step + plans.length) % plans.length] as RoomPlanView;
    this.selected = plan.id;
    return plan;
  }

  /** The tool's settings keys; the orders (`r`, `x`, `o`) are the screen's. */
  key(ctx: PanelContext, press: KeyPress): boolean {
    if (press.ctrl || press.alt || press.meta) return false;
    switch (accel(ctx, press)) {
      case 'b': this.nextBed(ctx); return true;
      case 'w': this.nextCount(); return true;
      case 'd': this.nextSide(); return true;
      case 'g': this.whole = !this.whole; return true;
      default: return false;
    }
  }

  nextBed(ctx: PanelContext): void {
    const kinds = bedTypes(ctx);
    this.picked = kinds[(kinds.indexOf(this.bed(ctx)) + 1) % Math.max(1, kinds.length)] ?? this.picked;
  }

  nextCount(): void { this.beds = this.beds === 1 ? 2 : this.beds === 2 ? 0 : 1; }

  nextSide(): void { this.side = SIDES[(SIDES.indexOf(this.side) + 1) % SIDES.length] as RoomChoice['side']; }

  /** Beds or doors that the plans and the placed buildings wait for, against the stock and the orders given. */
  stock(ctx: PanelContext, type: string): PieceStock {
    return whileWorldStands(ctx, `room-piece:${type}`, () => pieceStock(ctx, type));
  }

  /** The kinds the tool speaks of: the beds the next room gets, the wooden ones that wait while the stock chooses, and doors. */
  pieces(ctx: PanelContext): string[] {
    return [...new Set([this.bed(ctx), ...(this.picked === null ? [BED] : []), DOOR])];
  }

  /** The beds and the doors that are short and that a built workshop makes: what `[o]` orders, both at once (T-1794). */
  missing(ctx: PanelContext): MissingPiece[] {
    return this.pieces(ctx).flatMap((type) => {
      const s = this.stock(ctx, type);
      return s.short > 0 && s.recipeId !== null ? [{ type, recipeId: s.recipeId, quantity: s.short }] : [];
    });
  }
}

interface MissingPiece { readonly type: string; readonly recipeId: string; readonly quantity: number }

/** "3 (bed), 2 (door)": the pieces ordered, or to order. */
export const missingText = (ctx: PanelContext, missing: readonly MissingPiece[]): string =>
  missing.map(({ type, quantity }) => ctx.strings.get('ui.room.piece', { n: quantity, item: typeName(ctx, type) })).join(', ');

/** The size and the door of a room that is there: its zone's box, and the door in the wall round it. */
export function patternOf(ctx: PanelContext, tiles: readonly TileIndex[], known?: TileIndex): RoomPattern {
  const map = ctx.readers.map;
  const b = buildings(ctx);
  const at = tiles.map((t) => map.unpack(t));
  const rect = {
    x0: Math.min(...at.map((p) => p.x)), x1: Math.max(...at.map((p) => p.x)),
    y0: Math.min(...at.map((p) => p.y)), y1: Math.max(...at.map((p) => p.y)), z: at[0]?.z ?? 0,
  };
  const doorAt = (x: number, y: number): boolean => {
    if (!map.inBounds(x, y, rect.z)) return false;
    const i = map.index(x, y, rect.z);
    return i === known || (known === undefined && b?.get(b.at(i))?.typeId === DOOR);
  };
  const found = (side: RoomSide, offset: number): RoomPattern => ({ rect, door: { side, offset, passage: [] } });
  for (let x = rect.x0; x <= rect.x1; x += 1) {
    if (doorAt(x, rect.y1 + 1)) return found('s', x - rect.x0);
    if (doorAt(x, rect.y0 - 1)) return found('n', x - rect.x0);
  }
  for (let y = rect.y0; y <= rect.y1; y += 1) {
    if (doorAt(rect.x1 + 1, y)) return found('e', y - rect.y0);
    if (doorAt(rect.x0 - 1, y)) return found('w', y - rect.y0);
  }
  return { rect, door: null };
}

function pieceStock(ctx: PanelContext, type: string): PieceStock {
  const b = buildings(ctx);
  const row = b?.types().find((r) => r.id === type);
  const input = row?.inputs.find((i) => i.count !== 'tiles');
  const stock = items(ctx);
  if (b === null || row === undefined || input === undefined || stock === null || ctx.playground !== undefined) return { have: 0, waiting: 0, short: 0, recipeId: null };
  const types = b.inputTypes(input.match);
  const per = Math.max(1, input.count as number);
  const have = Math.floor(stock.countAvailable({ types }) / per);
  const jobs = ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11') : null;
  // A placed one whose job has its piece (or is on its way to it) wants nothing more.
  const placed = b.byType(type).filter((id) => {
    if (b.get(id)?.state !== 'planned') return false;
    const job = jobs?.byKey(`build:${id}`);
    return job === undefined || job.state === 'blocked' || job.state === 'open';
  }).length;
  const waiting = placed + b.roomPlans().reduce((n, plan) => n + plan.pieces.filter((p) => p.buildingType === type && p.buildingId === undefined).length, 0);
  const recipes = ctx.registry.table<{ id: string; workshop: string; inputs: readonly { match?: string; count?: number }[]; outputs: readonly { item: string; count?: number }[] }>('recipes');
  const names = new Set(types.map((t) => ctx.registry.table<{ id: string }>('items').byIndex(t)?.id ?? ''));
  const makers = recipes.rows.filter((r) => r.outputs.some((o) => names.has(o.item)));
  // Of what the built workshops make, or with none built those being built, the one there is most stuff for: a stone door before the last iron.
  const stuff = (r: (typeof makers)[number]): number => Math.min(...r.inputs.map((i) => (i.match === undefined ? 0 : stock.countAvailable({ types: b.inputTypes(i.match) }) / Math.max(1, i.count ?? 1))));
  const makerIn = (states: readonly string[]) => makers.filter((r) => b.byType(r.workshop).some((id) => states.includes(b.get(id)?.state ?? ''))).sort((x, y) => stuff(y) - stuff(x))[0];
  const maker = makerIn(['built']) ?? makerIn(['planned', 'constructing']);
  const ordered = !ctx.readers.has('12') ? 0 : ctx.readers.of<WorkshopsReader>('12').allOrders().reduce((n, { order }) =>
    n + (order.mode === 'once' && makers.some((r) => recipes.index(r.id) === order.recipe) ? order.remaining : 0), 0);
  // A piece of cloth or straw is no order of its own: only a bed or a door made one at a time is ordered here.
  return { have, waiting, short: Math.max(0, waiting - have - ordered), recipeId: per === 1 ? maker?.id ?? null : null };
}

const typeName = (ctx: PanelContext, type: string): string => ctx.registry.table<{ id: string; name: string }>('buildings').byId(type)?.name ?? type;

/** "Bedroom 3×2: 9 to dig, a door on the south side, a bed", and what is wrong with it. */
export function sketchText(ctx: PanelContext, tool: RoomTool, sketch: RoomSketch, site: RoomSite): string {
  const s = ctx.strings;
  const { rect, door } = sketch;
  const parts = [
    s.get('ui.room.size', { w: rect.x1 - rect.x0 + 1, h: rect.y1 - rect.y0 + 1 }),
    sketch.digs.length === 0 ? '' : s.get('ui.room.digs', { n: sketch.digs.length }),
    door === null ? '' : s.get(door.hung ? 'ui.room.door_there' : 'ui.room.door', { side: s.get(`ui.room.side.${door.side}`) }),
    sketch.beds.length === 0 ? '' : s.get(sketch.beds.length === 1 ? 'ui.room.bed_one' : 'ui.room.bed_two', { bed: typeName(ctx, tool.bed(ctx)) }),
  ].filter((part) => part !== '').join(', ');
  const wet = sketch.digs.filter((i) => site.wet(i)).length;
  const ice = sketch.digs.filter((i) => !site.wet(i) && besideDeepWater(ctx.readers.map, i, false, false, true)).length;
  const wrong = [
    door === null && tool.side !== 'none' ? s.get('ui.room.no_wall') : '',
    door !== null && !door.way && !door.hung ? s.get('ui.room.no_way') : '',
    sketch.gaps.length === 0 ? '' : s.get('ui.room.gaps', { n: sketch.gaps.length }),
    sketch.left.length === 0 ? '' : s.get('ui.room.left', { n: sketch.left.length }),
    wet === 0 ? '' : s.get('ui.room.wet', { n: wet }),
    ice === 0 ? '' : s.get('ui.room.ice', { n: ice }),
  ].filter((part) => part !== '');
  return [parts, ...wrong].join(' · ');
}

/** What the screen does for the tool: give the next room, take one back, order what is short, show a plan. */
export interface RoomActions {
  readonly site: RoomSite;
  repeat(): void;
  takeBack(): void;
  order(): void;
  show(plan: RoomPlanView): void;
  back(): void;
}

export function drawRoomPanel(s: Surface, rect: Rect, tool: RoomTool, ctx: PanelContext, act: RoomActions): void {
  const t = s.theme;
  const { strings } = ctx;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const bottom = rect.row + rect.rows;
  let row = rect.row;
  const key = (letter: string): string => acceleratorLabel(letter, ctx.shiftLetters);
  const line = (text: string, run: () => void, icon = ''): void => {
    if (row >= bottom) return;
    label(s, col, row, text, { width });
    if (icon !== '') cellIcon(s, rect.col, row, icon);
    s.hit({ col, row, cols: width, rows: 1 }, run);
    row += 1;
  };
  line(`${key('y')} ${strings.get('ui.zone.types_action')}`, act.back);
  row += wrapLabel(s, col, row, strings.get(tool.whole ? 'ui.room.help_whole' : 'ui.room.help'), { width, fg: t.dim, maxRows: Math.max(1, bottom - row) });
  const kind = tool.bed(ctx);
  const bed = tool.stock(ctx, kind);
  line(`${key('b')} ${strings.get('ui.room.row.bed', { bed: typeName(ctx, kind), n: bed.have })}`, () => tool.nextBed(ctx));
  line(`${key('w')} ${strings.get(`ui.room.row.beds.${tool.beds}`)}`, () => tool.nextCount());
  line(`${key('d')} ${strings.get('ui.room.row.door', { side: strings.get(`ui.room.row.door.${tool.side}`) })}`, () => tool.nextSide());
  line(`${key('g')} ${strings.get(tool.whole ? 'ui.room.row.whole' : 'ui.room.row.floor')}`, () => { tool.whole = !tool.whole; });
  if (row < bottom) {
    const text = strings.get('ui.tool.designate.priority', { n: tool.priority });
    label(s, col, row, text, { width });
    cellIcon(s, rect.col, row, 'icon:overlay/priority_digits');
    for (const cell of keyCells(s, text)) {
      if (cell.key === '-') s.hit({ col: col + cell.from, row, cols: cell.cols, rows: 1 }, () => tool.setPriority(tool.priority - 1));
      if (cell.key === '+') s.hit({ col: col + cell.from, row, cols: cell.cols, rows: 1 }, () => tool.setPriority(tool.priority + 1));
    }
    row += 1;
  }
  // Another room like the last: where it would stand is on the map before the key is pressed.
  const pattern = tool.pattern(ctx);
  if (pattern !== null && row < bottom) {
    const next = tool.next(ctx, act.site);
    if (next === null) row += wrapLabel(s, col, row, strings.get('ui.room.next_none'), { width, fg: t.dim, maxRows: 3 });
    else line(`${key('r')} ${strings.get('ui.room.next', { w: next.rect.x1 - next.rect.x0 + 1, h: next.rect.y1 - next.rect.y0 + 1 })}`, act.repeat);
  }
  for (const type of tool.pieces(ctx)) {
    const stock = tool.stock(ctx, type);
    if (stock.waiting === 0 || stock.short === 0 || row >= bottom) continue;
    row += wrapLabel(s, col, row, strings.get('ui.room.short', { item: typeName(ctx, type), have: stock.have, n: stock.waiting }), { width, fg: t.alert, maxRows: 2 });
  }
  const missing = tool.missing(ctx);
  if (missing.length > 0) line(`${key('o')} ${strings.get('ui.room.order', { list: missingText(ctx, missing) })}`, act.order);
  const plans = buildings(ctx)?.roomPlans() ?? [];
  if (plans.length === 0 || row >= bottom) return;
  separator(s, col, row, width, strings.get('ui.room.list', { n: plans.length }));
  row += 1;
  const rows = Math.max(1, bottom - row - 1);
  const at = Math.max(0, plans.findIndex((p) => p.id === tool.selected));
  const first = Math.max(0, Math.min(at - rows + 1, plans.length - rows));
  for (const plan of plans.slice(first, first + rows)) {
    const box = patternOf(ctx, plan.tiles).rect;
    const left = strings.get('ui.room.list_left', { n: plan.waiting, all: plan.digs.length });
    const cols = drawnCols(s, left);
    label(s, col, row, strings.get('ui.room.list_size', { w: box.x1 - box.x0 + 1, h: box.y1 - box.y0 + 1 }), { width: Math.max(1, width - cols - 1) });
    label(s, col + width - cols, row, left, { fg: t.dim, width: cols });
    if (plan.id === tool.selected) s.invert({ col, row, cols: width, rows: 1 });
    rowMark(s, { col, row, cols: width, rows: 1 }, plan.id === tool.selected);
    cellIcon(s, rect.col, row, `icon:zone/${ROOM_ZONE}`);
    s.hit({ col, row, cols: width, rows: 1 }, () => act.show(plan));
    row += 1;
  }
  if (row < bottom) captionButtons(s, col, row, strings.get('ui.room.take_back'), [act.takeBack], { width });
}
