/**
 * The Artifacts tab of the Stocks panel (`ui-screens/panels.md` § Stocks; 13 § Artifacts): every
 * artifact the hall holds with its strength, its bearer or its place, under them those that lie on the
 * map and have not been brought in, and then the ones that have left it, with where they went.
 */

import { C, ItemFlag } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { Rgb } from '@render/palette';
import type { Rect } from '@render/cellbuffer';
import { artifactFacts, type ArtifactRecord } from '@systems/items';
import { buildingName, materialItemName, withArticle, zoneName } from '../messages';
import { creatureNameOf } from '../creature-name';
import type { Surface } from '../surface';
import { CursorHold, drawnCols, label, separator, tabs, type ListState } from '../widgets';
import { itemIcon, type IconCell } from './building';
import { buildings, items, type PanelContext } from './context';
import { graphics, rowMark, cellIcon } from './gfx';
import { itemShown, itemTitle } from './look';
import { bearerOf, standsAt, yearOfTick } from './look-artifact';

export interface ArtifactEntry {
  /** The item, 0 for one that is on no map. */
  readonly itemId: EntityId;
  readonly name: string;
  readonly strength: number;
  /** The second line: who bears it, where it lies, or how it left. */
  readonly line: string;
  readonly tone: 'value' | 'text' | 'dim' | 'bad';
  readonly icon: IconCell | null;
}

/** How one left that the goblins or a thief has, and may bring back (18). */
const WITH_THE_GLOAM: ReadonlySet<string> = new Set(['stolen', 'looted', 'carried_off']);

/** The records the tab lists: held now, lying where nobody has fetched it yet, or held once. */
function listed(ctx: PanelContext): { here: ArtifactRecord[]; left: ArtifactRecord[]; away: ArtifactRecord[] } {
  const records = items(ctx)?.artifactList?.() ?? [];
  const here = records.filter((r) => r.held === true && r.itemId !== 0);
  const left = records.filter((r) => r.held !== true && lies(ctx, r.itemId));
  return { here, left, away: records.filter((r) => r.held !== true && r.had === true && !left.includes(r)) };
}

/** On the map in nobody's hands and no merchant's, where the hall has seen it: a fallen captain's piece, from the hour he fell. */
function lies(ctx: PanelContext, id: EntityId): boolean {
  const rec = id === 0 ? undefined : items(ctx)?.get(id);
  return rec !== undefined && rec.carriedBy === 0 && (rec.flags & (ItemFlag.Merchant | ItemFlag.Installed)) === 0 && itemShown(ctx.readers, id);
}

/** How many are in the hall, and whether the tab is there at all: with none here and none away the panel is as it was. */
export function artifactCount(ctx: PanelContext): { here: number; any: boolean } {
  const { here, left, away } = listed(ctx);
  return { here: here.length, any: here.length + left.length + away.length > 0 };
}

/** Where an item lies, in words: a stockpile, a container and the place it stands in, the ground, or another's hands. */
function placeText(ctx: PanelContext, id: EntityId): string {
  const { strings, readers } = ctx;
  const it = items(ctx);
  const rec = it?.get(id);
  if (it === null || rec === undefined) return '';
  if (rec.carriedBy !== 0 && readers.entities.has(rec.carriedBy, C.Creature)) return strings.get('ui.stocks.art.carried', { name: creatureNameOf(readers, ctx.registry, rec.carriedBy) });
  const stands = standsAt(readers, id);
  if (stands.at !== null) return stands.zone === 0 ? strings.get('ui.stocks.art.stands', { at: strings.get('ui.stocks.art.at', stands.at) }) : strings.get('ui.stocks.art.stands_in', { place: zoneName(ctx, stands.zone) });
  const tile = it.tileOf(id);
  if (tile < 0) return '';
  const at = readers.map.unpack(tile);
  const b = buildings(ctx);
  const zoneId = b?.zoneAt(tile) ?? 0;
  if (rec.containerId !== 0) {
    const box = it.get(rec.containerId);
    const container = box === undefined ? buildingName(ctx, rec.containerId) : withArticle(strings, it.def(box.type)?.name ?? '');
    return strings.get('ui.stocks.art.container', { container, place: zoneId === 0 ? strings.get('ui.stocks.art.at', at) : zoneName(ctx, zoneId) });
  }
  return strings.get(b?.zone(zoneId)?.type === 'stockpile' ? 'ui.stocks.art.stockpile' : 'ui.stocks.art.ground', { at: strings.get('ui.stocks.art.at', at) });
}

/** The rows of the tab: those here, borne ones first and then the strongest; those not recovered, the strongest first; those away, the goblins' first and then the latest gone. */
export function artifactEntries(ctx: PanelContext): { here: ArtifactEntry[]; left: ArtifactEntry[]; away: ArtifactEntry[] } {
  const { strings, readers, registry } = ctx;
  const it = items(ctx);
  const records = listed(ctx);
  const types = registry.table<{ id: string; name: string }>('items');
  const present = (r: ArtifactRecord): ArtifactEntry => {
    const rec = it?.get(r.itemId);
    const bearer = bearerOf(readers, r.itemId);
    const borne = bearer !== 0 && rec?.carriedBy === bearer;
    const type = rec === undefined ? undefined : types.byIndex(rec.type)?.id;
    return {
      itemId: r.itemId, name: itemTitle(readers, registry, strings, r.itemId), strength: it?.artifactParts(r.itemId)?.strength ?? 0,
      line: borne ? strings.get('ui.stocks.art.borne', { name: creatureNameOf(readers, registry, bearer) }) : placeText(ctx, r.itemId), tone: borne ? 'value' : 'text',
      icon: type === undefined ? null : itemIcon(registry, type, rec?.material),
    };
  };
  const here = records.here.map(present).sort((a, b) => Number(b.tone === 'value') - Number(a.tone === 'value') || b.strength - a.strength || a.itemId - b.itemId);
  // Where it lies, and why no stockpile has it yet.
  const left = records.left.map(present).map((entry): ArtifactEntry => {
    const wait = it?.haulState(entry.itemId);
    if (wait !== 'full' && wait !== 'no_stockpile') return entry;
    return { ...entry, line: strings.get(`ui.stocks.art.left.${wait}`, { at: strings.get('ui.stocks.art.at', readers.map.unpack(it?.tileOf(entry.itemId) ?? 0)) }) };
  }).sort((a, b) => b.strength - a.strength || a.itemId - b.itemId);
  // One that left and is on the map again, in no hands of ours: a captain brought it.
  const back = records.away.filter((r) => r.away === undefined && r.itemId !== 0).map((r): ArtifactEntry => ({
    ...present(r), tone: 'bad', line: itemShown(readers, r.itemId) ? placeText(ctx, r.itemId) : strings.get('ui.stocks.art.unseen'),
  }));
  const gone = records.away.flatMap((r) => (r.away === undefined ? [] : [{ r, away: r.away, gloam: WITH_THE_GLOAM.has(r.away.how) }]))
    .sort((a, b) => Number(b.gloam) - Number(a.gloam) || b.away.tick - a.away.tick)
    .map(({ r, away, gloam }): ArtifactEntry => {
      const { design, road, fromTick } = away.item;
      const facts = artifactFacts(registry);
      const material = registry.table<{ id: string; name: string }>('materials').byId(design.material)?.name ?? '';
      const type = types.byId(design.type);
      return {
        itemId: 0, name: strings.get('ui.item.named', { name: r.name, item: materialItemName(material, type ?? { name: design.type }) }),
        strength: facts.parts(facts.artOf(design, road, fromTick)).strength,
        line: strings.get(`ui.stocks.art.away.${gloam ? 'gloam' : away.how}${!gloam && away.how !== 'destroyed' && away.civ === undefined ? '_someone' : ''}`,
          { year: yearOfTick(away.tick), civ: away.civ === undefined ? '' : strings.get(`ui.civ.name.${away.civ}`) }),
        tone: gloam ? 'bad' : 'dim', icon: type === undefined ? null : itemIcon(registry, type.id, registry.table('materials').index(design.material)),
      };
    });
  return { here, left, away: [...back, ...gone] };
}

/** The tab's cursor over its artifacts: those here, those not recovered, then those away. */
export class ArtifactTab {
  /** 0: Goods; 1: Artifacts. */
  tab: 0 | 1 = 0;
  readonly list: ListState = { selected: 0, scroll: 0 };
  /** The cursor keeps its artifact while others are taken up, laid down, made or lost. */
  private readonly hold = new CursorHold<string>();

  /** The tab's rows, the cursor brought back to its artifact's. */
  entries(ctx: PanelContext): { here: ArtifactEntry[]; left: ArtifactEntry[]; away: ArtifactEntry[] } {
    const rows = artifactEntries(ctx);
    // The window goes by lines, not by rows: only the cursor is held.
    const at = { selected: this.list.selected, scroll: 0 };
    this.hold.follow(at, [...rows.here, ...rows.left, ...rows.away].map((e) => (e.itemId === 0 ? e.name : String(e.itemId))));
    this.list.selected = at.selected;
    return rows;
  }

  /** Whether the Artifacts tab is what the panel shows. */
  shown(ctx: PanelContext): boolean {
    return this.tab === 1 && artifactCount(ctx).any;
  }

  setTab(tab: 0 | 1): void {
    if (this.tab !== tab) { this.list.selected = 0; this.list.scroll = 0; }
    this.tab = tab;
  }

  move(delta: number, ctx: PanelContext): void {
    const { here, left, away } = this.entries(ctx);
    this.list.selected = Math.max(0, Math.min(here.length + left.length + away.length - 1, this.list.selected + delta));
  }

  /** The selected artifact on the map; undefined for one away, which is neither looked at nor centred on. */
  private selected(ctx: PanelContext): EntityId | undefined {
    const { here, left } = this.entries(ctx);
    return [...here, ...left][this.list.selected]?.itemId;
  }

  /** `Enter`: the artifact's own view. */
  look(ctx: PanelContext): void {
    const id = this.selected(ctx);
    if (id !== undefined) ctx.inspectItem?.(id);
  }

  /** `[c]`: the map's middle to where it is. */
  center(ctx: PanelContext): void {
    const id = this.selected(ctx);
    const stood = id === undefined ? -1 : standsAt(ctx.readers, id).tile;
    const tile: TileIndex = id === undefined || stood >= 0 ? stood : items(ctx)?.tileOf(id) ?? -1;
    if (tile >= 0) ctx.focusOn(tile, true);
  }
}

/** `[1] Goods  [2] Artifacts (5)`, drawn only when the fortress has or has had an artifact; returns the rows it takes. */
export function drawStocksTabs(s: Surface, rect: Rect, panel: ArtifactTab, ctx: PanelContext): number {
  const { here, any } = artifactCount(ctx);
  if (!any) return 0;
  const { strings } = ctx;
  tabs(s, rect.col + 1, rect.row, [
    { key: '1', label: strings.get('ui.stocks.art.tab_goods') },
    { key: '2', label: strings.get('ui.stocks.art.tab', { n: here }) },
  ], panel.tab, (index) => panel.setTab(index === 0 ? 0 : 1), 2);
  return 1;
}

/** The tab under the tabs: its parts under their heads, the keys at the foot. */
export function drawArtifactTab(s: Surface, rect: Rect, panel: ArtifactTab, ctx: PanelContext): void {
  const t = s.theme;
  const { strings } = ctx;
  const { here, left, away } = panel.entries(ctx);
  const onMap = here.length + left.length;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const gold = s.color('artifact_gold');
  const count = onMap + away.length;
  panel.list.selected = Math.max(0, Math.min(count - 1, panel.list.selected));
  type Line = { head: string; right?: string } | { entry: ArtifactEntry; k: number; second: boolean } | null;
  const lines: Line[] = [{ head: strings.get('ui.stocks.art.here', { n: here.length }), right: strings.get('ui.stocks.art.strength') }];
  const add = (entries: readonly ArtifactEntry[], from: number): void => entries.forEach((entry, i) => {
    lines.push({ entry, k: from + i, second: false }, { entry, k: from + i, second: true });
  });
  add(here, 0);
  if (left.length > 0) {
    lines.push(null, { head: strings.get('ui.stocks.art.left', { n: left.length }) });
    add(left, here.length);
  }
  if (away.length > 0) {
    lines.push(null, { head: strings.get('ui.stocks.art.away', { n: away.length }) });
    add(away, onMap);
  }
  const height = Math.max(1, rect.rows - 2);
  // The cursor's two lines stay in view, and the first of a part shows the part's head.
  const at = lines.findIndex((l) => l !== null && 'entry' in l && l.k === panel.list.selected);
  const top = lines[at - 1] !== null && 'head' in (lines[at - 1] ?? {}) ? at - 1 : at;
  if (top < panel.list.scroll) panel.list.scroll = top;
  if (at + 1 >= panel.list.scroll + height) panel.list.scroll = at + 2 - height;
  panel.list.scroll = Math.max(0, Math.min(Math.max(0, lines.length - height), panel.list.scroll));
  const tones: Readonly<Record<ArtifactEntry['tone'], Rgb>> = { value: t.value, text: t.text, dim: t.dim, bad: t.bad };
  for (let r = 0; r < height; r += 1) {
    const line = lines[panel.list.scroll + r];
    const row = rect.row + r;
    if (line === undefined || line === null) continue;
    if ('head' in line) {
      label(s, col, row, line.head, { fg: t.key, width, keys: false });
      if (line.right !== undefined) label(s, col + width - Array.from(line.right).length, row, line.right, { fg: t.dim, keys: false });
      continue;
    }
    const { entry, k, second } = line;
    const isHere = k < onMap;
    const selected = k === panel.list.selected;
    if (second) label(s, col + 2, row, entry.line, { fg: tones[entry.tone], width: width - 2, keys: false });
    else {
      const right = String(entry.strength);
      const fg = isHere ? gold : t.dim;
      label(s, col, row, entry.name, { fg, width: width - Array.from(right).length - 1, keys: false });
      label(s, col + width - Array.from(right).length, row, right, { fg, keys: false });
      // Graphics mode: the artifact's picture in the blank cell before its name, as a stack's row has its own.
      if (graphics(s)) {
        rowMark(s, { col, row, cols: width, rows: Math.min(2, height - r) }, selected);
        cellIcon(s, rect.col, row, entry.icon);
      } else if (selected) s.invert({ col, row, cols: Math.min(Array.from(entry.name).length, width - 2), rows: 1 });
    }
    s.hit({ col, row, cols: width, rows: 1 }, () => {
      const again = panel.list.selected === k;
      panel.list.selected = k;
      if (again) panel.look(ctx);
    });
  }
  const foot = rect.row + rect.rows - 2;
  separator(s, col, foot, width);
  const can = panel.list.selected < onMap;
  let c = col;
  for (const [key, run] of [['ui.stocks.art.look', () => panel.look(ctx)], ['ui.stocks.art.center', () => panel.center(ctx)]] as const) {
    const text = strings.get(key);
    label(s, c, foot + 1, text, { width: col + width - c, ...(can ? {} : { fg: t.dim, keys: false }) });
    if (can) s.hit({ col: c, row: foot + 1, cols: drawnCols(s, text), rows: 1 }, run);
    c += drawnCols(s, text) + 2;
  }
}
