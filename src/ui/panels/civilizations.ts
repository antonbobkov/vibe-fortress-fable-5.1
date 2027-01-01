/** Trade relationships and next-caravan requests (T-M7-03, panels.md § Civilizations). */
import { logDate } from './log';
import { TICKS_PER_DAY } from '@core/constants';
import type { Civ } from '@core/types';
import type { KeyPress } from '@platform/input';
import type { Rect } from '@render/cellbuffer';
import { eligibleGoodsEntries, everBrings, neverSold, REQUEST_MAX, requestEstimate, type TradeReader, type TradeRequest } from '@systems/trade';
import type { Registry } from '@core/registry';
import { itemName, reputationFigure, tradeWait, wrapHang } from '../messages';
import { regardNext } from '../regard';
import { CIV_BROUGHT_ROWS, DEPOT_WARNING_ROWS } from '../constants';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { noGrassText } from '../pasture';
import { captionButtons, label, wrapLabel, type CaptionRun } from '../widgets';
import { accel, buildings, ownKeyRun, type PanelContext } from './context';
import { drawPanelFilter, PanelFilter } from './filter';
import { creatureIcon, itemIcon } from './building';
import { cellIcon, graphics, rowMark } from './gfx';

export const TRADE_CIVILIZATIONS: readonly Civ[] = ['mountainhome', 'hillfolk', 'wildwood'];

/** A reputation log row: the change, its reason in words and its date as the log writes it ("+3 trade (Su 1)"). */
export function reputationEntryText(ctx: PanelContext, entry: ReputationRow): string {
  const key = ctx.strings.has(`ui.civ.rep_reason.${entry.reason}`) ? `ui.civ.rep_reason.${entry.reason}` : 'ui.civ.rep_reason.other';
  const date = logDate(ctx.strings, entry.tick, ctx.readers.calendar.tick);
  const reason = (entry.count ?? 1) > 1 ? ctx.strings.get('ui.civ.rep_count', { reason: ctx.strings.get(key), n: entry.count ?? 1 }) : ctx.strings.get(key);
  return `${reputationFigure(entry.delta)} ${reason} (${date})`;
}

/** A reputation log row: one change, or `count` changes of one reason on one day folded into one (`panels.md` § Civilizations). */
export interface ReputationRow { readonly delta: number; readonly reason: string; readonly tick: number; readonly count?: number }

/**
 * The reputation log as the panel lists it, newest first: the changes of one reason on one day fold
 * into one row, at the newest one's place, with their total, their count and the newest one's date
 * ("-20 offered wood ×10 (Au 3)"). The saved history keeps every change.
 */
export function foldReputationLog(entries: readonly { readonly delta: number; readonly reason: string; readonly tick: number }[]): ReputationRow[] {
  const rows: { delta: number; reason: string; tick: number; count: number }[] = [];
  const byDay = new Map<string, { delta: number; reason: string; tick: number; count: number }>();
  for (const entry of [...entries].reverse()) {
    const key = `${entry.reason} ${Math.floor(entry.tick / TICKS_PER_DAY)}`;
    const row = byDay.get(key);
    if (row !== undefined) {
      row.delta += entry.delta;
      row.count += 1;
    } else {
      const fresh = { delta: entry.delta, reason: entry.reason, tick: entry.tick, count: 1 };
      byDay.set(key, fresh);
      rows.push(fresh);
    }
  }
  return rows;
}
/** A civilization's name as the panel writes it ("Mountainhome"). */
function civName(ctx: PanelContext, civ: Civ): string {
  return ctx.strings.get(`ui.civ.name.${civ}`);
}

/**
 * The goods of a civilization's last caravan as the panel names them: each kind once by its name,
 * with its count when it came more than once ("leather ×4, goat, dung ×3"); an id is an item type
 * or, for an animal, a creature.
 */
export function lastBroughtText(registry: Registry, strings: Strings, ids: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  const creatures = registry.hasTable('creatures') ? registry.table<{ id: string; name: string }>('creatures') : null;
  return Array.from(counts, ([id, n]) => {
    const name = registry.table('items').has(id) ? itemName(registry, strings, id) : creatures?.byId(id)?.name ?? id.replace(/_/g, ' ');
    return n > 1 ? `${name} ×${n}` : name;
  }).join(', ');
}

/**
 * A request as the panel names it: the item, then its material or species when it has one
 * ("seed: dimcap", "bar: iron"); an animal by its species ("cow").
 */
export function requestText(registry: Registry, strings: Strings, entry: Pick<TradeRequest, 'itemType' | 'material'>): string {
  const creatures = registry.hasTable('creatures') ? registry.table<{ id: string; name: string }>('creatures') : null;
  const item = registry.table('items').has(entry.itemType) ? itemName(registry, strings, entry.itemType) : creatures?.byId(entry.itemType)?.name ?? entry.itemType.replace(/_/g, ' ');
  if (entry.material === undefined) return item;
  const material = registry.table<{ id: string; name: string }>('materials').byId(entry.material)?.name ?? entry.material.replace(/_/g, ' ');
  // A material that already says the item ("wool cloth", "coal") is the whole name.
  return material === item || material.endsWith(` ${item}`) ? material : `${item}: ${material}`;
}

/**
 * The requests as the panel lists them: two of one item and material are one row, at the higher
 * priority, in the place of the first.
 */
export function mergedRequests(entries: readonly TradeRequest[]): TradeRequest[] {
  const out: TradeRequest[] = [];
  for (const entry of entries) {
    const same = out.findIndex((e) => e.itemType === entry.itemType && e.material === entry.material);
    const prev = out[same];
    if (prev === undefined) out.push({ ...entry });
    else out[same] = { ...prev, priority: Math.max(prev.priority, entry.priority) as 1 | 2 | 3 };
  }
  return out;
}

/**
 * The materials a civilization's list brings an item in, for the requests editor: none named (any),
 * then each material of its entries in their order (20 § Requests); a class pool ("metal" crafts)
 * names no material, and a never-sold material is left out.
 */
export function requestMaterials(registry: Registry, civ: Civ, reputation: number, itemType: string): (string | undefined)[] {
  const materials = registry.table('materials');
  const out: (string | undefined)[] = [undefined];
  for (const entry of eligibleGoodsEntries(registry, civ, reputation)) {
    const keys = Array.isArray(entry.item) ? entry.item : [entry.item];
    if (!keys.includes(itemType)) continue;
    for (const choice of entry.materials) {
      if (materials.has(choice.material) && !out.includes(choice.material) && !neverSold(itemType, choice.material, reputation)) out.push(choice.material);
    }
  }
  return out;
}

/**
 * The goods the requests editor offers, from the registry (the UI never invents an id): the
 * civilization's own goods first, each item or animal of its list once in the list's order, then
 * every other item in registry order (`panels.md` § Civilizations).
 */
export function requestCandidates(registry: Registry, civ: Civ, reputation: number): string[] {
  const items = registry.table('items');
  const creatures = registry.hasTable('creatures') ? registry.table('creatures') : null;
  const own: string[] = [];
  for (const entry of eligibleGoodsEntries(registry, civ, reputation)) {
    for (const id of Array.isArray(entry.item) ? entry.item : [entry.item]) {
      if ((items.has(id) || creatures?.has(id) === true) && !own.includes(id) && !neverSold(id, undefined, reputation)) own.push(id);
    }
  }
  const listed = new Set(own);
  return [...own, ...items.ids().filter((id) => !listed.has(id))];
}

export class CivilizationsPanel {
  selected = 0;
  requestSelected = 0;
  choosingRequest = false;
  candidate = 0;
  /** The material of the candidate in the requests editor: an index into {@link requestMaterials}, 0 for any. */
  candidateMaterial = 0;
  /** The requests editor's `/filter`: only the goods whose name holds its words are offered. */
  readonly filter = new PanelFilter();

  civ(): Civ { return TRADE_CIVILIZATIONS[this.selected] as Civ; }

  /** As the panel opens: on the civilization whose caravan is here, else where it was left. */
  open(ctx: PanelContext): void {
    if (!ctx.readers.has('20')) return;
    const here = TRADE_CIVILIZATIONS.indexOf(this.trade(ctx).activeCaravan()?.civ as Civ);
    if (here < 0 || here === this.selected) return;
    this.selected = here;
    this.requestSelected = 0;
  }

  private trade(ctx: PanelContext): TradeReader { return ctx.readers.of<TradeReader>('20'); }

  /** Every good the editor offers the selected civilization, its own first ({@link requestCandidates}). */
  allCandidates(ctx: PanelContext): readonly string[] {
    return requestCandidates(ctx.registry, this.civ(), this.trade(ctx).reputation(this.civ()));
  }

  /**
   * The goods the editor lists: those whose name, as a request names it, holds every word of the filter's text, ignoring case; after them
   * those the civilization brings in a material whose name does ("yew": logs, bows), offered in such a material alone.
   */
  candidates(ctx: PanelContext): readonly string[] {
    const all = this.allCandidates(ctx);
    if (this.filter.value.trim() === '') return all;
    const named = all.filter((id) => this.named(ctx, id));
    return [...named, ...all.filter((id) => !named.includes(id) && this.filteredMaterials(ctx, id).length > 0)];
  }

  /**
   * Whether the name a request gives the good or its plural holds every word of the filter's text, in any order, or the word
   * is its category in Stocks and no item's name: "oak log" finds "log: oak", "bolts" the bolt and "food" all that is under `food`.
   */
  private matches(ctx: PanelContext, entry: Pick<TradeRequest, 'itemType' | 'material'>): boolean {
    const items = ctx.registry.table<{ id: string; category?: string }>('items');
    const row = items.byId(entry.itemType);
    const names = [requestText(ctx.registry, ctx.strings, entry), row === undefined ? '' : itemName(ctx.registry, ctx.strings, entry.itemType, 2)].join(' ').toLowerCase();
    const category = row?.category?.split('/') ?? [];
    return this.filter.value.toLowerCase().trim().split(/\s+/).every((word) => names.includes(word) || (!items.has(word) && category.includes(word)));
  }

  /** Whether the good's own name, with no material, holds the filter's text. */
  private named(ctx: PanelContext, id: string): boolean {
    return this.matches(ctx, { itemType: id });
  }

  /** The materials the civilization brings the good in that the filter's text names. */
  private filteredMaterials(ctx: PanelContext, id: string): string[] {
    return requestMaterials(ctx.registry, this.civ(), this.trade(ctx).reputation(this.civ()), id)
      .filter((material): material is string => material !== undefined && this.matches(ctx, { itemType: id, material }));
  }

  /** Opens the requests editor on the first good, with an empty filter. */
  openEditor(): void {
    this.choosingRequest = true;
    this.candidate = 0;
    this.candidateMaterial = 0;
    this.filter.value = '';
    this.filter.focused = false;
  }

  /** Closes the requests editor and ends its filter: `Esc` in it, and the panel's closing (`panels.md` § Civilizations). */
  closeEditor(): void {
    this.choosingRequest = false;
    this.filter.value = '';
    this.filter.focused = false;
  }

  /** The editor's filter field takes the keys while it has focus; each change to its text chooses the first match. */
  filterKey(press: KeyPress): boolean {
    if (!this.choosingRequest) return false;
    const before = this.filter.value;
    if (!this.filter.key(press)) return false;
    if (this.filter.value !== before) { this.candidate = 0; this.candidateMaterial = 0; }
    return true;
  }

  /** The materials the selected civilization brings the candidate in, `undefined` (any) first; for a good found by its material, those the filter names. */
  candidateMaterials(ctx: PanelContext): (string | undefined)[] {
    const id = this.candidates(ctx)[this.candidate];
    if (id !== undefined && !this.named(ctx, id)) return this.filteredMaterials(ctx, id);
    return id === undefined ? [undefined] : requestMaterials(ctx.registry, this.civ(), this.trade(ctx).reputation(this.civ()), id);
  }

  /** The request the editor would add: the candidate item in the chosen material. */
  candidateRequest(ctx: PanelContext): { itemType: string; material?: string } | null {
    const id = this.candidates(ctx)[this.candidate];
    if (id === undefined) return null;
    const material = this.candidateMaterials(ctx)[this.candidateMaterial];
    return material === undefined ? { itemType: id } : { itemType: id, material };
  }

  private update(ctx: PanelContext, entries: readonly TradeRequest[]): void {
    ctx.submit({ type: 'SetRequests', civ: this.civ(), entries: mergedRequests(entries).map((entry) => ({ ...entry })) });
  }

  key(ctx: PanelContext, press: KeyPress, openTrade: () => void): boolean {
    const k = press.key;
    // `d`, `t`, `a` and `p` are this panel's before they are panel letters (D-253).
    const letter = accel(ctx, press);
    if (this.choosingRequest) {
      if (this.filterKey(press)) return true;
      if (k === '/') { this.filter.focused = true; return true; }
      const candidates = this.candidates(ctx);
      if (k === 'ArrowUp' || k === '↑') { this.candidate = Math.max(0, this.candidate - 1); this.candidateMaterial = 0; return true; }
      if (k === 'ArrowDown' || k === '↓') { this.candidate = Math.max(0, Math.min(candidates.length - 1, this.candidate + 1)); this.candidateMaterial = 0; return true; }
      if (k === 'ArrowLeft' || k === '←' || k === 'ArrowRight' || k === '→') {
        const n = this.candidateMaterials(ctx).length;
        this.candidateMaterial = (this.candidateMaterial + (k === 'ArrowLeft' || k === '←' ? n - 1 : 1)) % n;
        return true;
      }
      if (k === 'Esc' || k === 'Escape') { this.choosingRequest = false; return true; }
      // `d` and `t` keep the panel's meaning in the editor: it closes, and the depot or the trade opens.
      if (letter === 'd' || letter === 't') {
        this.closeEditor();
        if (letter === 'd') ctx.openPanel('depot');
        else openTrade();
        return true;
      }
      if (k === 'Enter') {
        const request = this.candidateRequest(ctx);
        const entries = mergedRequests(this.trade(ctx).requests(this.civ()));
        // 20 § Never sold: refused here, with the reason.
        if (request !== null && neverSold(request.itemType, request.material, this.trade(ctx).reputation(this.civ()))) {
          ctx.notice?.(ctx.strings.get('ui.trade.not_traded', { civ: civName(ctx, this.civ()) }));
          this.choosingRequest = false;
          return true;
        }
        // A second request of one item and material would be the same row: it is not added.
        if (request !== null && entries.length < REQUEST_MAX && !entries.some((entry) => entry.itemType === request.itemType && entry.material === request.material)) {
          this.update(ctx, [...entries, { ...request, priority: 1 }]);
        }
        this.choosingRequest = false;
        return true;
      }
      return false;
    }
    if (k === 'ArrowUp' || k === '↑') { this.selected = Math.max(0, this.selected - 1); this.requestSelected = 0; return true; }
    if (k === 'ArrowDown' || k === '↓') { this.selected = Math.min(TRADE_CIVILIZATIONS.length - 1, this.selected + 1); this.requestSelected = 0; return true; }
    if (letter === 'd') { ctx.openPanel('depot'); return true; }
    if (letter === 't') { openTrade(); return true; }
    const entries = mergedRequests(this.trade(ctx).requests(this.civ()));
    if (k === '+' || letter === 'a') { this.openEditor(); return true; }
    if (k === 'ArrowLeft' || k === '←') { this.requestSelected = Math.max(0, this.requestSelected - 1); return true; }
    if (k === 'ArrowRight' || k === '→') { this.requestSelected = Math.min(entries.length - 1, this.requestSelected + 1); return true; }
    const entry = entries[this.requestSelected];
    if (entry === undefined) return false;
    if (letter === 'x') { this.update(ctx, entries.filter((_, index) => index !== this.requestSelected)); return true; }
    if (letter === 'p') {
      this.update(ctx, entries.map((item, index) => index === this.requestSelected ? { ...item, priority: (item.priority % 3 + 1) as 1 | 2 | 3 } : item));
      return true;
    }
    return false;
  }
}

export function drawCivilizationsPanel(s: Surface, rect: Rect, panel: CivilizationsPanel, ctx: PanelContext, openTrade: () => void): void {
  if (!ctx.readers.has('20')) return;
  const trade = ctx.readers.of<TradeReader>('20');
  const width = rect.cols - 2;
  const col = rect.col + 1;
  let row = rect.row;
  const active = trade.activeCaravan();
  for (const [index, civ] of TRADE_CIVILIZATIONS.entries()) {
    const rep = trade.reputation(civ);
    const here = active?.civ === civ ? ctx.strings.get('ui.civ.here') : '';
    const banned = trade.isBanned(civ) ? ctx.strings.get('ui.civ.banned') : '';
    const line = ctx.strings.get('ui.civ.row', { name: civName(ctx, civ), rep: reputationFigure(rep), when: here === '' ? trade.schedule()[civ] ?? '' : '' }).trimEnd();
    label(s, col, row, `${index === panel.selected ? '▶' : ' '} ${line}${here}${banned}`, { fg: index === panel.selected ? s.theme.key : s.theme.text, width });
    // Graphics mode: the civilization's people as a picture in the blank after the mark, the chosen row on brass.
    if (graphics(s)) {
      rowMark(s, { col, row, cols: width, rows: 1 }, index === panel.selected);
      const species = ctx.registry.table<{ id: string; merchantSpecies?: string; species?: string }>('civilizations').byId(civ);
      const creature = ctx.registry.table('creatures').index(species?.merchantSpecies ?? species?.species ?? '');
      cellIcon(s, col + 1, row, creature < 0 ? null : creatureIcon(ctx.registry, creature));
    }
    s.hit({ col, row, cols: width, rows: 1 }, () => { panel.selected = index; panel.requestSelected = 0; });
    row += 1;
  }
  row += 1;
  const civ = panel.civ();
  label(s, col, row++, `── ${civName(ctx, civ)} ──`, { fg: s.theme.key, width });
  // The caravan here: a waiting trade request says who it waits for and why, wrapped as the depot's warning.
  // 20 § Movement step 2: a caravan waiting at its edge for a depot says where, and when it gives up.
  const edgeWait = active?.civ === civ && active.state === 'waiting' && active.edge !== undefined
    ? ctx.strings.get('ui.civ.waiting', { edge: ctx.strings.get(`ui.edge.${active.edge}`), days: Math.max(1, active.daysRemaining) }) : null;
  // Steps 3 and 4: one shut out of its depot, or whose depot is gone, waits where it stands.
  const depotless = active?.civ === civ && active.state === 'stranded' ? ctx.strings.get(buildings(ctx)?.get(active.depotId ?? 0) === undefined ? 'ui.civ.depotless' : 'ui.civ.shut_out', { days: Math.max(1, active.daysRemaining) }) : null;
  const wait = edgeWait ?? depotless ?? (active?.civ === civ ? civilizationsTradeWait(ctx) : null);
  if (wait !== null) {
    const lines = wrapHang(wait, width, 0);
    const shown = lines.slice(0, DEPOT_WARNING_ROWS);
    shown.forEach((line, k) => label(s, col, row + k, k === shown.length - 1 && lines.length > shown.length ? `${line}…` : line, { fg: s.theme.key, width }));
    if (lines.length > shown.length) s.tooltip({ col, row, cols: width, rows: shown.length }, wait);
    row += shown.length;
  }
  // 20 § Reputation effects: what raises their regard and what the next band opens (T-1549).
  row += wrapLabel(s, col, row, regardNext(ctx.strings, civ, trade.reputation(civ)), { fg: s.theme.dim, width, indent: 2, maxRows: 4 });
  // What they pay more for than others do (`caravan-goods.md` § Preferences), and what they will not have.
  row += wrapLabel(s, col, row, ctx.strings.get(`ui.civ.pays.${civ}`), { fg: s.theme.dim, width, indent: 2, maxRows: 3 });
  // The goods are facts: they wrap under the line, two cells in (24 § Input model).
  row += wrapLabel(s, col, row, ctx.strings.get('ui.civ.last_brought', { goods: lastBroughtText(ctx.registry, ctx.strings, trade.lastBrought(civ)) || ctx.strings.get('ui.civ.nothing') }), { width, indent: 2, maxRows: CIV_BROUGHT_ROWS });
  const requestsWidth = label(s, col, row++, ctx.strings.get('ui.civ.requests'), { fg: s.theme.key, width });
  s.hit({ col, row: row - 1, cols: requestsWidth, rows: 1 }, () => panel.openEditor());
  // One row per item and material, its priority as a word at the right ("seed: dimcap      high").
  const entries = mergedRequests(trade.requests(civ));
  for (const [index, entry] of entries.entries()) {
    if (row >= rect.row + rect.rows - 5) break;
    const priority = ctx.strings.get(`ui.civ.priority.${entry.priority}`);
    const name = `${index === panel.requestSelected ? '▶' : ' '} ${requestText(ctx.registry, ctx.strings, entry)}`;
    const room = Math.max(1, width - priority.length - 1);
    const shown = Array.from(name).length > room ? `${Array.from(name).slice(0, room - 1).join('')}»` : name.padEnd(room);
    label(s, col, row, `${shown} ${priority}`, { width, keys: false });
    // Graphics mode: the item asked for as a picture in the blank after the mark.
    if (graphics(s)) {
      rowMark(s, { col, row, cols: width, rows: 1 }, index === panel.requestSelected);
      const material = entry.material === undefined ? undefined : ctx.registry.table('materials').index(entry.material);
      cellIcon(s, col + 1, row, itemIcon(ctx.registry, entry.itemType, material !== undefined && material >= 0 ? material : undefined));
    }
    if (Array.from(name).length > room) s.tooltip({ col, row, cols: width, rows: 1 }, name.replace(/^[▶\s]+/, ''));
    s.hit({ col, row, cols: width, rows: 1 }, () => { panel.requestSelected = index; });
    row += 1;
  }
  // 20 § Requests: under the rows, roughly what the chosen request costs, and whether it is more than the
  // fortress traded in the last year, when one lot comes (T-1314): "anvil: about 270 ☼. More than our 255 ☼ of trade this year: one lot comes."
  const chosen = entries[panel.requestSelected];
  if (!panel.choosingRequest && chosen !== undefined && row < rect.row + rect.rows - 7) {
    const cost = requestEstimate(ctx.registry, civ, trade.reputation(civ), chosen);
    if (cost !== null) {
      const params = { item: requestText(ctx.registry, ctx.strings, chosen), price: cost.price.toLocaleString('en-US'), count: cost.count, afford: Math.round(trade.affordable()).toLocaleString('en-US') };
      const text = ctx.strings.get(cost.count > 1 ? 'ui.civ.request_cost_lot' : 'ui.civ.request_cost', params)
        + (cost.price > trade.affordable() ? ` ${ctx.strings.get('ui.civ.request_dear', params)}` : '');
      const lines = wrapHang(text, width, 2).slice(0, 3);
      for (const line of lines) label(s, col, row++, line, { fg: s.theme.dim, width });
    }
  }
  // One that no caravan of theirs ever has on its list costs nothing and never comes: said of the chosen row and of the editor's good.
  const asked = panel.choosingRequest ? panel.candidateRequest(ctx) : chosen ?? null;
  const never = asked === null || everBrings(ctx.registry, civ, trade.reputation(civ), asked.itemType) ? []
    : wrapHang(ctx.strings.get('ui.civ.request_never', { item: requestText(ctx.registry, ctx.strings, asked), civ: civName(ctx, civ) }), width, 2).slice(0, 3);
  // 08 § Pastures and feeding: a grazer that no pasture of ours feeds would starve.
  const hungry = asked === null || never.length > 0 || !(ctx.registry.hasTable('creatures') && ctx.registry.table('creatures').has(asked.itemType)) ? null : noGrassText(ctx.readers, ctx.strings, asked.itemType);
  if (hungry !== null) never.push(...wrapHang(hungry, width, 2).slice(0, 3));
  const sayNever = (): void => { for (const line of never) if (row < rect.row + rect.rows - 4) label(s, col, row++, line, { fg: s.theme.bad, width }); };
  if (!panel.choosingRequest) sayNever();
  if (panel.choosingRequest && row < rect.row + rect.rows - 5) {
    const request = panel.candidateRequest(ctx);
    const any = request !== null && request.material === undefined && panel.candidateMaterials(ctx).length > 1;
    const what = request === null ? ctx.strings.get('ui.civ.request_none') : any ? ctx.strings.get('ui.civ.request_any', { item: requestText(ctx.registry, ctx.strings, request) }) : requestText(ctx.registry, ctx.strings, request);
    label(s, col, row++, ctx.strings.get('ui.civ.request_add', { what }), { fg: s.theme.key, width });
    sayNever();
    drawPanelFilter(s, col, row++, width, panel.filter, ctx);
    // Every action row is clickable (`panels.md`): each piece does what its key does; a two-arrow key's halves step either way.
    captionButtons(s, col, row++, ctx.strings.get('ui.civ.request_keys1'), [pair(ctx, '↑', '↓'), pair(ctx, '←', '→')], { fg: s.theme.dim, width });
    captionButtons(s, col, row++, ctx.strings.get('ui.civ.request_keys2'), [ownKeyRun(ctx, 'Enter'), ownKeyRun(ctx, 'Esc')], { fg: s.theme.dim, width });
  }
  const some = entries.length > 0;
  // The rows' own keys rest while a good is being chosen, whose arrows they are then.
  if (!panel.choosingRequest && row < rect.row + rect.rows - 4) captionButtons(s, col, row++, ctx.strings.get('ui.civ.request_keys'), [some ? pair(ctx, '←', '→') : null, some ? ownKeyRun(ctx, 'p') : null, some ? ownKeyRun(ctx, 'x') : null], { fg: s.theme.dim, width });
  if (row < rect.row + rect.rows - 3) label(s, col, row++, ctx.strings.get('ui.civ.reputation_log'), { fg: s.theme.key, width });
  // Newest first, one reason's changes on one day folded, as many as fit above the footer, each reason in words ("−50 caravan member killed (Au 3)").
  for (const entry of foldReputationLog(trade.reputationLog(civ))) {
    if (row >= rect.row + rect.rows - 2) break;
    label(s, col, row++, reputationEntryText(ctx, entry), { width });
  }
  const footer = rect.row + rect.rows - 1;
  captionButtons(s, col, footer, ctx.strings.get('ui.civ.footer'), [() => ctx.openPanel('depot'), openTrade], { fg: s.theme.key, width });
}

/** A two-key caption piece (`[←→]`): its left half presses the first key, the rest the second. */
function pair(ctx: PanelContext, first: string, second: string): CaptionRun {
  const a = ownKeyRun(ctx, first);
  const b = ownKeyRun(ctx, second);
  return a === null || b === null ? null : [a, b];
}

/** The first depot's waiting trade request in words (`panels.md` § Civilizations), or null. */
export function civilizationsTradeWait(ctx: PanelContext): string | null {
  for (const depotId of buildings(ctx)?.depots() ?? []) {
    const wait = tradeWait(ctx, depotId);
    if (wait !== null) return wait;
  }
  return null;
}
