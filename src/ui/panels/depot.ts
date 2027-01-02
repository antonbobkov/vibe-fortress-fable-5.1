/** The selected trade depot's stock and actions (T-M7-03). */
import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { TradeReader } from '@systems/trade';
import type { ItemsReader } from '@systems/items';
import { brokerOnWay, buildingName, caravanUnreachable, civName, materialItemName, ownName, qualityWord, tradeAskedLine, tradeBlocked, tradeWait, unreachableFrom, wrapHang } from '../messages';
import { DEPOT_OFFER_DAYS, DEPOT_WARNING_ROWS } from '../constants';
import { dressingsKept, offerSlots, type OfferSlot } from '../depot-offers';
import type { Surface } from '../surface';
import { clampList, CursorHold, cutText, elsewhere, label, type ListState } from '../widgets';
import { drawIcon, itemIcon } from './building';
import { buildings, marks, type PanelContext } from './context';

/** One row of the depot's list: the stacks of one item type, material and quality, counted together, or one item with a name of its own. */
export interface DepotRow {
  readonly ids: readonly EntityId[];
  readonly type: number;
  readonly material: number;
  readonly quality: number;
  readonly count: number;
  readonly value: number;
}

/** The rows the goods at the depot keep over the goods to send. */
const DEPOT_GOODS_ROWS = 6;

export class DepotPanel {
  depotId: EntityId = 0;
  readonly list: ListState = { selected: 0, scroll: 0 };
  /** The cursor stays on its goods as others are brought or taken. */
  private readonly hold = new CursorHold<string>();
  /** The kinds the digits stand for, since the panel was opened. */
  private digits: readonly OfferSlot[] = [];

  /** The panel is opened, or another game is on the screen: the digits are given out afresh. */
  opened(): void {
    this.digits = [];
  }

  /** The goods to send, by their digits ({@link offerSlots}). */
  slots(ctx: PanelContext): readonly OfferSlot[] {
    this.digits = offerSlots(ctx, this.digits);
    return this.digits;
  }

  select(ctx: PanelContext, id: EntityId): void {
    if (buildings(ctx)?.depots().includes(id)) this.depotId = id;
  }

  selectedDepot(ctx: PanelContext): EntityId {
    const depots = buildings(ctx)?.depots() ?? [];
    return depots.includes(this.depotId) ? this.depotId : depots[0] ?? 0;
  }

  items(ctx: PanelContext): EntityId[] {
    if (!ctx.readers.has('20')) return [];
    const id = this.selectedDepot(ctx);
    const trade = ctx.readers.of<TradeReader>('20');
    const items = ctx.readers.of<ItemsReader>('13');
    return trade.depotItems().filter((itemId) => items.get(itemId)?.containerId === id);
  }

  /**
   * The goods at the depot grouped as the trade session's merchant column groups them: one row per
   * item type, material and quality, its count and value summed, in the order the first stack comes;
   * an item with a name of its own is a row of its own.
   */
  rows(ctx: PanelContext): DepotRow[] {
    const items = ctx.readers.of<ItemsReader>('13');
    const trade = ctx.readers.has('20') ? ctx.readers.of<TradeReader>('20') : null;
    const civ = trade?.activeCaravan()?.civ;
    const groups = new Map<string, { ids: EntityId[]; type: number; material: number; quality: number; count: number; value: number }>();
    for (const id of this.items(ctx)) {
      const item = items.get(id);
      if (!item) continue;
      const value = civ !== undefined && trade !== null ? trade.valuation(civ, id) : items.value(id);
      const key = `${item.type}:${item.material}:${item.quality}:${item.name ?? ''}`;
      const group = groups.get(key);
      if (group === undefined) groups.set(key, { ids: [id], type: item.type, material: item.material, quality: item.quality, count: item.count, value });
      else { group.ids.push(id); group.count += item.count; group.value += value; }
    }
    this.hold.follow(this.list, [...groups.keys()]);
    return [...groups.values()];
  }

  move(delta: number, ctx: PanelContext): void {
    this.list.selected = Math.max(0, Math.min(this.rows(ctx).length - 1, this.list.selected + delta));
  }

  /** `[r] remove`: the selected row's stacks, all of them. */
  remove(ctx: PanelContext): void {
    const row = this.rows(ctx)[this.list.selected];
    if (row !== undefined) ctx.submit({ type: 'RemoveFromDepot', depotId: this.selectedDepot(ctx), itemIds: [...row.ids] });
  }

  /** A digit: the goods of its kind go to the depot, or, with none left of it, the status line says so. False with no such row. */
  send(ctx: PanelContext, index: number): boolean {
    const depotId = this.selectedDepot(ctx);
    const slot = depotId === 0 ? undefined : this.slots(ctx)[index];
    if (slot === undefined) return false;
    const { offer } = slot;
    if (offer === null) {
      ctx.notice?.(ctx.strings.get('ui.depot.offer.none', { goods: slot.name }));
      return false;
    }
    ctx.submit({ type: 'MoveToDepot', depotId, itemIds: [...offer.ids] });
    ctx.notice?.(ctx.strings.get('ui.depot.sent', { n: offer.count, goods: offer.name, depot: buildingName(ctx, depotId) }));
    return true;
  }

  /** `[t] Trade`: open the session, or say why it cannot open (§4.2). */
  trade(ctx: PanelContext, paused = false): void {
    const depotId = this.selectedDepot(ctx);
    const active = ctx.readers.has('20') ? ctx.readers.of<TradeReader>('20').activeCaravan() : null;
    // 20 § The session: `[t]` again forgets a trade asked for before the caravan reached the depot.
    if (active?.tradeAsked === true && !ctx.readers.of<TradeReader>('20').sessionOpen()) {
      ctx.submit({ type: 'TradeCancel' });
      ctx.notice?.(ctx.strings.get('ui.trade.wait.forgotten', { civ: civName(active.civ, ctx.strings) }));
      return;
    }
    const why = tradeBlocked(ctx, depotId);
    if (why === null) {
      // Asked while the caravan walks to the depot, or its merchants lie unconscious, the trade is remembered and sent when it arrives, or one wakes.
      ctx.notice?.(active !== null && (active.state !== 'atDepot' || active.merchantsDown === true) ? tradeAskedLine(ctx, active) : brokerOnWay(ctx, depotId, paused));
      ctx.submit({ type: 'TradeOpen', depotId });
    }
    else ctx.notice?.(why);
  }
}

/**
 * The depot's warning, or '': the waiting caravan's line when it cannot reach this depot, else the
 * caravans that could not reach it from their edges (`panels.md` § Depot).
 */
export function depotWarning(ctx: PanelContext, depotId: EntityId): string {
  const waiting = caravanUnreachable(ctx, depotId);
  if (waiting !== null) return waiting;
  const who = unreachableFrom(ctx, buildings(ctx)?.get(depotId)?.footprint ?? []);
  return who === '' ? '' : ctx.strings.get('ui.depot.unreachable', { who });
}

/**
 * Where caravans' ways to the depot break (20 § Movement step 6), as the panel marks them on the map:
 * the waiting caravan's gap while it cannot reach the depot, else the gap of each civilization whose
 * edge reaches none of the depot's tiles (`panels.md` § Depot).
 */
export function depotGaps(ctx: PanelContext, depotId: EntityId): { readonly tile: TileIndex; readonly depotSide: TileIndex }[] {
  const footprint = buildings(ctx)?.get(depotId)?.footprint ?? [];
  if (!ctx.readers.has('20') || footprint.length === 0) return [];
  const trade = ctx.readers.of<TradeReader>('20');
  const active = trade.activeCaravan();
  const civs = active !== null && caravanUnreachable(ctx, depotId) !== null
    ? [active.civ]
    : trade.caravanReach(footprint).filter((r) => !r.reaches).map((r) => r.civ);
  const out: { tile: TileIndex; depotSide: TileIndex }[] = [];
  for (const civ of civs) {
    const gap = trade.caravanGap(civ, footprint);
    if (gap !== null && !out.some((g) => g.tile === gap.tile && g.depotSide === gap.depotSide)) out.push(gap);
  }
  return out;
}

/**
 * The goods to send, over the footer (`panels.md` § Depot): what is on the way, a heading, and a row
 * for each kind with its digit, its count and its worth, dim for one of which nothing is left to send. Returns the rows it took; none without room
 * for the goods at the depot above it.
 */
function drawOffers(s: Surface, col: number, width: number, top: number, bottom: number, panel: DepotPanel, ctx: PanelContext, depotId: EntityId): number {
  const trade = ctx.readers.of<TradeReader>('20');
  const hauls = trade.depotHauls(depotId);
  const room = Math.max(0, bottom - top - DEPOT_GOODS_ROWS);
  const slots = panel.slots(ctx);
  // With nothing at all to send the digits say nothing either.
  const offers = (slots.some((slot) => slot.offer !== null) ? slots : []).slice(0, Math.max(0, room - 2 - (hauls > 0 ? 1 : 0)));
  const rows = (hauls > 0 && room > 0 ? 1 : 0) + (offers.length > 0 ? offers.length + 1 : 0);
  if (rows === 0) return 0;
  let row = bottom - rows;
  if (hauls > 0) label(s, col, row++, ctx.strings.get('ui.depot.on_way', { n: hauls }), { fg: s.theme.dim, width });
  if (offers.length === 0) return rows + 1;
  const civ = trade.activeCaravan()?.civ;
  label(s, col, row++, civ === undefined ? ctx.strings.get('ui.depot.offers') : ctx.strings.get('ui.depot.offers.for', { civ: civName(civ, ctx.strings) }), { fg: s.theme.key, width });
  offers.forEach(({ name, offer }, k) => {
    if (offer === null) {
      // The name gives way before the fact.
      const gone = (goods: string): string => ctx.strings.get('ui.depot.offer.gone', { key: k + 1, goods });
      label(s, col, row, gone(cutText(name, width - Array.from(gone('')).length)), { fg: s.theme.dim, width });
      s.tooltip({ col, row, cols: width, rows: 1 }, ctx.strings.get('ui.depot.offer.gone_help', { goods: name }));
      row += 1;
      return;
    }
    const value = marks(offer.value);
    const words = { n: offer.count, goods: offer.name };
    const text = ctx.strings.get('ui.depot.offer', { key: k + 1, ...words });
    label(s, col, row, cutText(text, width - Array.from(value).length - 2), { width });
    label(s, col + width - Array.from(value).length, row, value, { fg: s.theme.value });
    s.tooltip({ col, row, cols: width, rows: 1 }, ctx.strings.get('ui.depot.offer.help', { ...words, depot: buildingName(ctx, depotId), days: DEPOT_OFFER_DAYS, cloth: dressingsKept(ctx) }));
    s.hit({ col, row, cols: width, rows: 1 }, () => void panel.send(ctx, k));
    row += 1;
  });
  return rows + 1;
}

export function drawDepotPanel(s: Surface, rect: Rect, panel: DepotPanel, ctx: PanelContext, moveGoods: () => void, paused = false): void {
  const depotId = panel.selectedDepot(ctx);
  const col = rect.col + 1;
  const width = rect.cols - 2;
  if (!depotId) { label(s, col, rect.row, ctx.strings.get('ui.depot.none'), { fg: s.theme.dim, width }); return; }
  label(s, col, rect.row, ctx.strings.get('ui.depot.title', { depot: buildingName(ctx, depotId) }), { fg: s.theme.key, width });
  const warning = depotWarning(ctx, depotId);
  let top = rect.row + 1;
  if (warning !== '') {
    // Wrapped under the title, at most `DEPOT_WARNING_ROWS` rows; a longer one ends clipped, with its whole text as a tooltip.
    const lines = wrapHang(elsewhere(warning, 'mr'), width, 0);
    const shown = lines.slice(0, DEPOT_WARNING_ROWS);
    shown.forEach((line, k) => label(s, col, top + k, k === shown.length - 1 && lines.length > shown.length ? `${line}…` : line, { fg: s.theme.alert, width }));
    if (lines.length > shown.length) s.tooltip({ col, row: top, cols: width, rows: shown.length }, warning);
    // A click on the warning centres the map where the way breaks, on the caravan's side.
    const gap = depotGaps(ctx, depotId)[0];
    if (gap !== undefined) s.hit({ col, row: top, cols: width, rows: shown.length }, () => ctx.focusOn(gap.tile));
    top += shown.length;
  }
  // A waiting trade request says who it waits for and why, wrapped as the warning is.
  const wait = tradeWait(ctx, depotId);
  if (wait !== null) {
    const lines = wrapHang(elsewhere(wait, 'mr'), width, 0);
    const shown = lines.slice(0, DEPOT_WARNING_ROWS);
    shown.forEach((line, k) => label(s, col, top + k, k === shown.length - 1 && lines.length > shown.length ? `${line}…` : line, { fg: s.theme.key, width }));
    if (lines.length > shown.length) s.tooltip({ col, row: top, cols: width, rows: shown.length }, wait);
    top += shown.length;
  }
  const rows = panel.rows(ctx);
  const active = ctx.readers.of<TradeReader>('20').activeCaravan();
  const bottom = rect.row + rect.rows - 3;
  const height = Math.max(1, bottom - top - drawOffers(s, col, width, top, bottom, panel, ctx, depotId));
  const graphics = s.mode === 'graphics';
  clampList(panel.list, rows.length, height);
  for (let index = panel.list.scroll; index < Math.min(rows.length, panel.list.scroll + height); index += 1) {
    const group = rows[index] as DepotRow;
    // The name the trade session gives the same stacks: the material and the type, in the plural above one.
    const type = ctx.registry.table<{ id: string; name: string; plural?: string; category?: string }>('items').byIndex(group.type);
    const material = ctx.registry.table<{ id: string; name: string }>('materials').byIndex(group.material)?.name ?? '';
    const plain = materialItemName(material, type ?? { name: ctx.readers.of<ItemsReader>('13').def(group.type)?.name ?? ctx.strings.get('ui.item.goods') }, group.count);
    // Its quality past the plain tier, as the trade session names it: "6 andesite amulets (fine)" (T-1312).
    const tier = ctx.readers.of<ItemsReader>('13').def(group.type)?.quality === true && group.quality !== 1 ? qualityWord(ctx.strings, group.quality) : '';
    const name = tier === '' ? plain : ctx.strings.get('ui.trade.with_quality', { name: plain, quality: tier });
    const row = top + index - panel.list.scroll;
    const mark = index === panel.list.selected ? '▶' : ' ';
    const icon = graphics && type !== undefined ? itemIcon(ctx.registry, type.id, group.material) : null;
    // The value is a fact and stays whole; a name too long for what is left is cut, the whole in its tooltip.
    const value = marks(group.value);
    const goods = ownName(ctx, group.ids[0] ?? 0, name) ?? `${group.count} ${name}`;
    const room = width - (icon === null ? 2 : 4);
    const fits = Array.from(goods).length + 2 + Array.from(value).length <= room;
    const words = `${fits ? goods : cutText(goods, room - 2 - Array.from(value).length)}  ${value}`;
    if (!fits) s.tooltip({ col, row, cols: width, rows: 1 }, `${goods}  ${value}`);
    if (graphics) s.mark({ kind: 'row', rect: { col, row, cols: width, rows: 1 }, selected: index === panel.list.selected, marked: false });
    // Graphics mode (24 § Graphical interface › Graphical layouts): the goods' picture after the cursor's mark.
    // 13 § Artifacts: an artifact's row is in gold.
    const fg = ctx.readers.entities.get(group.ids[0] ?? 0, C.Item)?.art === undefined ? s.theme.text : s.color('artifact_gold');
    if (icon === null) label(s, col, row, `${mark} ${words}`, { fg, width });
    else {
      label(s, col, row, mark, { width: 1 });
      drawIcon(s, col + 2, row, icon);
      label(s, col + 4, row, words, { fg, width: width - 4 });
    }
    s.hit({ col, row, cols: width, rows: 1 }, () => { panel.list.selected = index; });
  }
  const footer = rect.row + rect.rows - 2;
  // `m` and `t` are this panel's before they are panel letters (D-253).
  let at = col;
  const action = (text: string, fg: typeof s.theme.key, run: () => void): void => {
    const n = label(s, at, footer, text, { fg, width: Math.max(0, col + width - at) });
    s.hit({ col: at, row: footer, cols: n, rows: 1 }, run);
    at += n + 1;
  };
  action(ctx.strings.get('ui.depot.move'), s.theme.key, moveGoods);
  action(ctx.strings.get('ui.depot.remove'), s.theme.key, () => panel.remove(ctx));
  action(ctx.strings.get('ui.depot.trade'), tradeBlocked(ctx, depotId) === null || active?.tradeAsked === true ? s.theme.key : s.theme.dim, () => panel.trade(ctx, paused));
}
