/** U-07 M7: keyboard and mouse configure the same stockpile through existing commands. */
import { PRIORITY_MIN, PRIORITY_MAX } from '@core/constants';
import type { EntityId, Quality } from '@core/types';
import type { KeyPress } from '@platform/input';
import type { Rect } from '@render/cellbuffer';
import { CATEGORY_TREE, STOCKPILE_MATERIAL_TAGS, categoryUnder, defaultStockpile, presetFilter } from '@systems/items';
import { STOCKPILE_QUALITY_MIN, STOCKPILE_QUALITY_MAX } from '../constants';
import { acceleratorLabel } from '../keymap';
import { capitalize, materialItemName, ownName, STOCKPILE_PRESET_ORDER, stockpilePreset, stockpilePresetName, wrapText, zoneEditorMessage, zoneName } from '../messages';
import type { Surface } from '../surface';
import { powderPileNearFire } from '../powder-warning';
import { buildTree, button, dropdown, dropdownKey, label, list, nodeState, numberField, openable, stateGlyph, tree, toggleNode, visibleRows, type DropdownState, type ListState, type TreeNode, type TreeState } from '../widgets';
import { categoryIcon, drawIcon, itemIcon } from './building';
import { accel, buildings, items, type PanelContext } from './context';

/** The Preset list's order (13's presets but `hospital`), as the zones panel's `p` cycles it. */
export { STOCKPILE_PRESET_ORDER as PRESET_ORDER };
export const STOCKPILE_FIELDS = ['barrel', 'bag', 'bin', 'priority', 'minQuality', 'maxQuality'] as const;
export type StockpileField = typeof STOCKPILE_FIELDS[number];
type Focus = 'tree' | StockpileField;

/**
 * 24 § Zones (T-1441): a Food stockpile (its filter takes food, and only food and drink, so it may have a barrel a tile by
 * default) with no barrel lying on it, in a fortress with no empty barrel to bring: food on it would lie loose and rot four
 * times faster than in the wagon, which keeps the party's food until a barrel comes (13 § Stockpiles).
 */
export function foodWithoutBarrels(ctx: PanelContext, zoneId: EntityId, categories?: readonly string[]): boolean {
  const r = items(ctx);
  const sp = r?.stockpile(zoneId);
  if (r === null || r === undefined || sp === undefined) return false;
  const cats = categories ?? sp.filter.categories;
  if (!cats.some((c) => categoryUnder(c, 'food')) || !cats.every((c) => categoryUnder(c, 'food') || categoryUnder(c, 'drink'))) return false;
  if (r.countAvailable({ emptyContainer: 'barrel' }) > 0) return false;
  const tiles = buildings(ctx)?.zone(zoneId)?.tiles ?? [];
  return !tiles.some((t) => r.at(t).some((id) => r.containerRecord(id)?.classId === 'barrel'));
}

/** Reading an undelivered zone must neither mutate the world nor pretend it was deleted. */
function stockpileForEditor(ctx: PanelContext, zoneId: EntityId) {
  const r = items(ctx);
  const zone = buildings(ctx)?.zone(zoneId);
  if (r === null || zone === undefined || (zone.type !== 'stockpile' && zone.type !== 'hospital')) return undefined;
  return r.stockpile(zoneId) ?? defaultStockpile(zone.type);
}

export class StockpileEditor {
  readonly tree: TreeState = { selected: 0, scroll: 0, expanded: new Set() };
  readonly preset: DropdownState = { open: false, highlighted: 0 };
  readonly materials: ListState = { selected: 0, scroll: 0 };
  materialsOpen = false;
  linkingFor: EntityId = 0;
  unlinkingFor: EntityId = 0;
  readonly sources: ListState = { selected: 0, scroll: 0 };
  focus: Focus = 'tree';
  private forest: TreeNode[] | null = null;

  categories(): TreeNode[] {
    return this.forest ??= buildTree(CATEGORY_TREE);
  }

  cancel(): boolean {
    if (!this.preset.open && !this.materialsOpen && this.linkingFor === 0 && this.unlinkingFor === 0) return false;
    this.linkingFor = 0; this.unlinkingFor = 0;
    this.preset.open = false;
    this.materialsOpen = false;
    return true;
  }

  reset(): void { this.cancel(); this.focus = 'tree'; }

  /** The Preset list is open: a list whose letters jump, so it takes every letter (24 § Input model). */
  takesLetters(): boolean { return this.preset.open; }

  private fail(ctx: PanelContext, reason: Parameters<typeof zoneEditorMessage>[1]): void {
    ctx.notice?.(zoneEditorMessage(ctx, reason));
  }

  presetOptions(ctx: PanelContext): { id: string; label: string }[] {
    return STOCKPILE_PRESET_ORDER.map((id) => ({ id, label: ctx.strings.get(`ui.stockpile.preset.${id}`) }));
  }

  openPreset(ctx: PanelContext, zoneId: EntityId): void {
    const f = stockpileForEditor(ctx, zoneId)?.filter;
    if (f === undefined) { this.fail(ctx, 'unavailable'); return; }
    this.materialsOpen = false;
    this.preset.open = true;
    this.preset.highlighted = Math.max(0, STOCKPILE_PRESET_ORDER.indexOf(stockpilePreset(f) ?? ''));
  }

  choosePreset(ctx: PanelContext, zoneId: EntityId, id: string): void {
    this.preset.open = false;
    ctx.submit({ type: 'SetStockpileFilter', zoneId, filter: id });
    // T-1441: a Food stockpile drawn before there are barrels says what barrels are for (the preset's filter: while
    // time runs the command takes effect next tick).
    if (foodWithoutBarrels(ctx, zoneId, presetFilter(id)?.categories)) ctx.notice?.(ctx.strings.get('ui.stockpile.no_barrels_notice'), true);
  }

  classes(ctx: PanelContext): string[] {
    return [...new Set(ctx.registry.table<{ id: string; class: string }>('materials').rows.slice(1).map((r) => r.class))].sort();
  }

  /** The checklist's rows after Any: the material classes, then the material tags (T-665: flux stone). */
  materialRows(ctx: PanelContext): number {
    return this.classes(ctx).length + STOCKPILE_MATERIAL_TAGS.length;
  }

  toggleMaterial(ctx: PanelContext, zoneId: EntityId, index: number): void {
    const f = stockpileForEditor(ctx, zoneId)?.filter;
    if (f === undefined) { this.fail(ctx, 'unavailable'); return; }
    const classes = this.classes(ctx);
    // 13 § Stockpiles (T-665): a tag row takes its materials whatever the classes allow, and leaves the classes as they are.
    const tag = STOCKPILE_MATERIAL_TAGS[index - 1 - classes.length];
    if (tag !== undefined) {
      const tags = new Set(f.materialTags ?? []);
      if (tags.has(tag)) tags.delete(tag); else tags.add(tag);
      ctx.submit({ type: 'SetStockpileFilter', zoneId, filter: { ...f, materialTags: [...tags].sort() } });
      return;
    }
    let materialClasses: string[] | 'any';
    if (index === 0) materialClasses = f.materialClasses === 'any' ? [] : 'any';
    else {
      const id = classes[index - 1];
      if (id === undefined) { this.fail(ctx, 'unavailable'); return; }
      const set = new Set(f.materialClasses === 'any' ? classes : f.materialClasses);
      if (set.has(id)) set.delete(id); else set.add(id);
      materialClasses = [...set].sort();
    }
    ctx.submit({ type: 'SetStockpileFilter', zoneId, filter: { ...f, materialClasses } });
  }

  adjust(ctx: PanelContext, zoneId: EntityId, field: StockpileField, delta: number): void {
    const sp = stockpileForEditor(ctx, zoneId);
    if (sp === undefined) { this.fail(ctx, 'unavailable'); return; }
    this.focus = field;
    if (field === 'barrel' || field === 'bag' || field === 'bin') {
      const value = sp.containersWanted[field] + delta;
      if (!Number.isSafeInteger(value) || value < 0) { this.fail(ctx, 'bounds'); return; }
      ctx.submit({ type: 'SetStockpileContainers', zoneId, wants: { ...sp.containersWanted, [field]: value } });
    } else if (field === 'priority') {
      const value = sp.priority + delta;
      if (value < PRIORITY_MIN || value > PRIORITY_MAX) { this.fail(ctx, 'bounds'); return; }
      ctx.submit({ type: 'SetStockpilePriority', zoneId, priority: value });
    } else {
      const f = sp.filter;
      const value = f[field] + delta;
      const min = field === 'minQuality' ? value : f.minQuality;
      const max = field === 'maxQuality' ? value : f.maxQuality;
      if (min < STOCKPILE_QUALITY_MIN || max > STOCKPILE_QUALITY_MAX || min > max) { this.fail(ctx, 'quality'); return; }
      ctx.submit({ type: 'SetStockpileFilter', zoneId, filter: { ...f, [field]: value as Quality } });
    }
  }

  /** `[c]`: 13 § Aging in a cellar, the stockpile's cellar setting on or off (`SetStockpileCellar`). */
  toggleCellar(ctx: PanelContext, zoneId: EntityId): void {
    const sp = stockpileForEditor(ctx, zoneId);
    if (sp === undefined || buildings(ctx)?.zone(zoneId)?.type !== 'stockpile') { this.fail(ctx, 'unavailable'); return; }
    ctx.submit({ type: 'SetStockpileCellar', zoneId, on: sp.cellar !== true });
  }

  /** `[t]`: 13 § Stockpiles, whether it takes artifacts: any, only them, none (`SetStockpileArtifacts`). */
  cycleArtifacts(ctx: PanelContext, zoneId: EntityId): void {
    const sp = stockpileForEditor(ctx, zoneId);
    if (sp === undefined || buildings(ctx)?.zone(zoneId)?.type !== 'stockpile') { this.fail(ctx, 'unavailable'); return; }
    ctx.submit({ type: 'SetStockpileArtifacts', zoneId, artifacts: sp.artifacts === undefined ? 'only' : sp.artifacts === 'only' ? 'none' : 'any' });
  }

  toggleCategory(ctx: PanelContext, zoneId: EntityId, id: string): void {
    const f = stockpileForEditor(ctx, zoneId)?.filter;
    if (f === undefined) { this.fail(ctx, 'unavailable'); return; }
    ctx.submit({ type: 'SetStockpileFilter', zoneId, filter: { ...f, categories: toggleNode(this.categories(), f.categories, id) } });
  }

  startLink(ctx: PanelContext, zoneId: EntityId): void {
    if (buildings(ctx)?.zone(zoneId)?.type !== 'stockpile') { this.fail(ctx, 'unavailable'); return; }
    this.cancel(); this.linkingFor = zoneId; ctx.clearNotice?.();
  }
  pickSource(ctx: PanelContext, tile: number): void {
    const destination = this.linkingFor;
    if (destination === 0) return;
    if (buildings(ctx)?.zone(destination)?.type !== 'stockpile') { this.fail(ctx, 'unavailable'); return; }
    const source = buildings(ctx)?.zoneAt(tile) ?? 0;
    if (source === destination || buildings(ctx)?.zone(source)?.type !== 'stockpile') { this.fail(ctx, 'link_source'); return; }
    ctx.submit({ type: 'LinkStockpile', zoneId: destination, sourceZoneId: source, on: true });
    this.linkingFor = 0; ctx.clearNotice?.();
  }
  sourceIds(ctx: PanelContext, zoneId: EntityId): EntityId[] {
    return (stockpileForEditor(ctx, zoneId)?.linkedSources ?? []).filter(id => buildings(ctx)?.zone(id)?.type === 'stockpile');
  }
  startUnlink(ctx: PanelContext, zoneId: EntityId): void {
    if (stockpileForEditor(ctx, zoneId) === undefined) { this.fail(ctx, 'unavailable'); return; }
    if (this.sourceIds(ctx, zoneId).length === 0) { this.fail(ctx, 'no_links'); return; }
    this.cancel(); this.unlinkingFor = zoneId; this.sources.selected = 0; this.sources.scroll = 0; ctx.clearNotice?.();
  }
  selectSource(ctx: PanelContext, index: number): void {
    const ids = this.sourceIds(ctx, this.unlinkingFor);
    this.sources.selected = Math.max(0, Math.min(ids.length - 1, index));
    const id = ids[this.sources.selected];
    const tile = id === undefined ? undefined : buildings(ctx)?.zone(id)?.tiles[0];
    if (tile !== undefined) ctx.focusOn(tile);
  }
  unlinkSelected(ctx: PanelContext): void {
    const zoneId = this.unlinkingFor;
    if (zoneId === 0) return;
    if (stockpileForEditor(ctx, zoneId) === undefined) { this.fail(ctx, 'unavailable'); return; }
    const sourceZoneId = this.sourceIds(ctx, zoneId)[this.sources.selected];
    if (sourceZoneId === undefined) { this.fail(ctx, 'no_links'); return; }
    ctx.submit({ type: 'LinkStockpile', zoneId, sourceZoneId, on: false }); this.unlinkingFor = 0;
  }

  key(ctx: PanelContext, zoneId: EntityId, press: KeyPress): boolean {
    if (press.ctrl || press.alt || press.meta) return false;
    const k = press.key;
    const letter = accel(ctx, press);
    const up = k === '↑' || k === 'ArrowUp';
    const down = k === '↓' || k === 'ArrowDown';
    const left = k === '←' || k === 'ArrowLeft';
    const right = k === '→' || k === 'ArrowRight';
    const space = k === 'Space' || k === ' ';
    if (this.linkingFor !== 0) {
      if (letter === 'x') { this.startUnlink(ctx, zoneId); return true; }
      return false;
    }
    if (this.unlinkingFor !== 0) {
      if (letter === 'i') { this.startLink(ctx, zoneId); return true; }
      if (letter === 'x') { this.startUnlink(ctx, zoneId); return true; }
      if (up || down) { this.selectSource(ctx, this.sources.selected + (up ? -1 : 1)); return true; }
      if (k === 'Enter') { this.unlinkSelected(ctx); return true; }
      return false;
    }
    if (this.preset.open) {
      const options = this.presetOptions(ctx);
      const result = dropdownKey(this.preset, options, { ...press, key: up ? '↑' : down ? '↓' : k });
      if (result !== null) {
        if (result !== 'handled') this.choosePreset(ctx, zoneId, result);
        return true;
      }
      // Every letter jumps while the list is open, with or without `Shift`: the list takes them all (24 § Input model).
      const jump = /^[a-zA-Z]$/.test(k) ? k.toLowerCase() : '';
      if (jump !== '') {
        for (let d = 1; d <= options.length; d += 1) {
          const at = (this.preset.highlighted + d) % options.length;
          if (options[at]?.label.toLowerCase().startsWith(jump)) { this.preset.highlighted = at; break; }
        }
        return true;
      }
      return false;
    }
    if (this.materialsOpen) {
      if (up || down) {
        this.materials.selected = Math.max(0, Math.min(this.materialRows(ctx), this.materials.selected + (up ? -1 : 1)));
        return true;
      }
      if (space || k === 'Enter') { this.toggleMaterial(ctx, zoneId, this.materials.selected); return true; }
      return false;
    }
    if (letter === 'i') { this.startLink(ctx, zoneId); return true; }
    if (letter === 'x') { this.startUnlink(ctx, zoneId); return true; }
    if (letter === 'c') { this.toggleCellar(ctx, zoneId); return true; }
    if (letter === 't') { this.cycleArtifacts(ctx, zoneId); return true; }
    if (letter === 'p') { this.openPreset(ctx, zoneId); return true; }
    if (letter === 'q') { this.focus = 'barrel'; return true; }
    if (letter === 'g') { this.focus = 'tree'; return true; }
    if (letter === 'v') { this.materialsOpen = true; return true; }
    if (k === 'Tab') {
      const fields: readonly Focus[] = ['tree', ...STOCKPILE_FIELDS];
      this.focus = fields[(fields.indexOf(this.focus) + (press.shift ? fields.length - 1 : 1)) % fields.length] as Focus;
      return true;
    }
    if (this.focus !== 'tree') {
      if (up || down) {
        const at = STOCKPILE_FIELDS.indexOf(this.focus);
        this.focus = STOCKPILE_FIELDS[Math.max(0, Math.min(STOCKPILE_FIELDS.length - 1, at + (up ? -1 : 1)))] as StockpileField;
        return true;
      }
      if (left || right || k === '+' || k === '=' || k === '-') {
        this.adjust(ctx, zoneId, this.focus, left || k === '-' ? -1 : 1);
        return true;
      }
      return false;
    }
    const rows = visibleRows(this.categories(), this.tree.expanded);
    if (up || down) {
      this.tree.selected = Math.max(0, Math.min(rows.length - 1, this.tree.selected + (up ? -1 : 1)));
      return true;
    }
    const node = rows[this.tree.selected]?.node;
    if (node === undefined) return false;
    if (left || right) {
      if (right) this.tree.expanded.add(node.id);
      else if (this.tree.expanded.has(node.id)) this.tree.expanded.delete(node.id);
      else {
        const parent = node.id.slice(0, node.id.lastIndexOf('/'));
        const at = rows.findIndex((r) => r.node.id === parent);
        if (at >= 0) this.tree.selected = at;
      }
      return true;
    }
    if (space) { this.toggleCategory(ctx, zoneId, node.id); return true; }
    return false;
  }
}

/** The stockpile inspector's cellar line (24 § Panels): off, working, or why not ("Cellar: too warm (16 °C)"). */
export function cellarText(ctx: PanelContext, sp: { cellar?: true; cellarOk?: true; cellarReason?: 'lit' | 'too_warm' | 'too_cold'; cellarC?: number }): string {
  const strings = ctx.strings;
  if (sp.cellar !== true) return strings.get('ui.stockpile.cellar_off');
  if (sp.cellarOk === true) return strings.get('ui.stockpile.cellar_ok');
  if (sp.cellarReason === 'lit') return strings.get('ui.stockpile.cellar_lit');
  if (sp.cellarReason === 'too_warm') return strings.get('ui.stockpile.cellar_too_warm', { c: sp.cellarC ?? 0 });
  if (sp.cellarReason === 'too_cold') return strings.get('ui.stockpile.cellar_too_cold', { c: sp.cellarC ?? 0 });
  return strings.get('ui.stockpile.cellar_on');
}

export function drawStockpileEditor(s: Surface, rect: Rect, editor: StockpileEditor, ctx: PanelContext, zoneId: EntityId, tiles: number): void {
  const sp = stockpileForEditor(ctx, zoneId);
  if (sp === undefined) {
    label(s, rect.col + 1, rect.row, zoneEditorMessage(ctx, 'unavailable'), { width: rect.cols - 2 });
    return;
  }
  const width = rect.cols - 2;
  const col = rect.col + 1;
  const strings = ctx.strings;
  let row = rect.row;
  if (editor.unlinkingFor !== 0) {
    label(s, col, row++, strings.get('ui.stockpile.unlink_title'), { width });
    const ids = editor.sourceIds(ctx, editor.unlinkingFor);
    list(s, { col, row, cols: width, rows: Math.max(1, rect.rows - 3) }, ids.map(id => zoneName(ctx, id)), editor.sources,
      index => editor.selectSource(ctx, index));
    const n = button(s, col, rect.row + rect.rows - 2, 'Enter', strings.get('ui.stockpile.unlink'), () => editor.unlinkSelected(ctx));
    button(s, col + n + 1, rect.row + rect.rows - 2, 'Esc', strings.get('ui.text_input.cancel'), () => { editor.cancel(); });
    return;
  }
  if (editor.materialsOpen) {
    label(s, col, row++, strings.get('ui.stockpile.material_title'), { width });
    const classes = editor.classes(ctx);
    const checked = (id: string): boolean => sp.filter.materialClasses === 'any' || sp.filter.materialClasses.includes(id);
    const on = [sp.filter.materialClasses === 'any', ...classes.map(checked), ...STOCKPILE_MATERIAL_TAGS.map((tag) => sp.filter.materialTags?.includes(tag) === true)];
    const names = [strings.get('ui.build.any'), ...classes.map((id) => strings.get(`ui.stockpile.class.${id}`)), ...STOCKPILE_MATERIAL_TAGS.map((tag) => strings.get(`ui.stockpile.tag.${tag}`))];
    const rows = names.map((name, k) => `[${on[k] === true ? '■' : '□'}] ${name}`);
    const height = Math.max(1, rect.rows - 3);
    list(s, { col, row, cols: width, rows: height }, rows, editor.materials,
      (index) => { editor.materials.selected = index; editor.toggleMaterial(ctx, zoneId, index); });
    // Graphics mode: each row's box is a slide switch (24 § Graphical interface › Marks, Toggle).
    if (s.mode === 'graphics') {
      for (let r = 0; r < height && editor.materials.scroll + r < rows.length; r += 1) {
        s.mark({ kind: 'toggle', rect: { col, row: row + r, cols: 3, rows: 1 }, on: on[editor.materials.scroll + r] === true, look: 'switch' });
      }
    }
    label(s, col, rect.row + rect.rows - 1, strings.get('ui.stockpile.material_help'), { width, fg: s.theme.dim });
    return;
  }
  const value = stockpilePresetName(strings, sp.filter);
  const options = editor.presetOptions(ctx);
  dropdown(s, col, row, width, value, options, editor.preset,
    (id) => editor.choosePreset(ctx, zoneId, id), () => editor.openPreset(ctx, zoneId));
  // Keep the existing compact header; label supplies its truncation tooltip.
  s.fill({ col, row, cols: width, rows: 1 }, s.theme.black);
  label(s, col, row++, `${acceleratorLabel('p', ctx.shiftLetters)} ${strings.get('ui.stockpile.preset', { preset: value })}`, { width });
  // A new stockpile takes nothing until a preset or a category is chosen (13 § Stockpiles): say so.
  if (!editor.preset.open && sp.filter.categories.length === 0) label(s, col, row++, strings.get('ui.stockpile.empty'), { width, fg: s.theme.alert });
  // 03 § Blasting, the hazards: powder here would go off.
  if (!editor.preset.open && powderPileNearFire(ctx.readers, zoneId)) label(s, col, row++, strings.get('ui.stockpile.powder_near_fire'), { width, fg: s.theme.alert });
  // T-1441: a Food stockpile with no barrel to be had.
  if (!editor.preset.open && foodWithoutBarrels(ctx, zoneId)) {
    for (const line of wrapText(strings.get('ui.stockpile.no_barrels'), width, 3)) label(s, col, row++, line, { width, fg: s.theme.alert });
  }
  if (editor.preset.open) {
    label(s, col, rect.row + rect.rows - 1, strings.get('ui.stockpile.preset_help'), { width, fg: s.theme.dim });
    return;
  }
  const controls: readonly [string, string, () => void][] = [
    ['g', 'ui.stockpile.tree_action', () => { editor.focus = 'tree'; }],
    ['q', 'ui.stockpile.settings_action', () => { editor.focus = 'barrel'; }],
    ['v', 'ui.stockpile.material_action', () => { editor.materialsOpen = true; }],
  ];
  let c = col;
  for (const [key, text, action] of controls) {
    const caption = `${acceleratorLabel(key, ctx.shiftLetters)} ${strings.get(text)}`;
    if (c !== col && c + Array.from(caption).length > col + width) { c = col; row += 1; }
    const n = label(s, c, row, caption, { width: col + width - c });
    s.hit({ col: c, row, cols: n, rows: 1 }, action);
    c += n + 1;
  }
  row += 1;
  // T-1830: what the container counts mean (the most it may have, not what it fetches at once).
  const note = sp.containersWanted.barrel + sp.containersWanted.bag + sp.containersWanted.bin > 0 || editor.focus === 'barrel' || editor.focus === 'bag' || editor.focus === 'bin'
    ? wrapText(strings.get('ui.stockpile.containers_note'), width, 3) : [];
  const treeRows = Math.max(1, rect.rows - (row - rect.row) - 14 - note.length);
  const names = (nodes: readonly TreeNode[]): TreeNode[] => nodes.map((n) => ({ ...n, name: capitalize(n.name.replaceAll('_', ' ')), children: names(n.children) }));
  if (s.mode === 'graphics') drawCategoryTiles(s, { col, row, cols: width, rows: treeRows }, editor, ctx, zoneId, names(editor.categories()), sp.filter.categories);
  else tree(s, { col, row, cols: width, rows: treeRows }, names(editor.categories()), editor.tree,
    (n) => nodeState(sp.filter.categories, n.id), {
      toggle: (n) => { editor.focus = 'tree'; editor.toggleCategory(ctx, zoneId, n.id); },
      select: () => { editor.focus = 'tree'; },
    });
  row += treeRows;
  for (const field of STOCKPILE_FIELDS) {
    const value = field === 'barrel' || field === 'bag' || field === 'bin' ? sp.containersWanted[field]
      : field === 'priority' ? sp.priority : sp.filter[field];
    const text = strings.get(`ui.stockpile.field.${field}`);
    label(s, col, row, text, { width: 15 });
    s.hit({ col, row, cols: 15, rows: 1 }, () => { editor.focus = field; });
    numberField(s, col + 15, row, value, (delta) => editor.adjust(ctx, zoneId, field, delta), { width: 3 });
    if (editor.focus === field) s.invert({ col, row, cols: Math.min(width, 15), rows: 1 });
    row += 1;
    if (field === 'bin') for (const line of note) label(s, col, row++, line, { width, fg: s.theme.dim });
  }
  const classes = sp.filter.materialClasses === 'any' ? strings.get('ui.build.any')
    : [...sp.filter.materialClasses.map((id) => strings.get(`ui.stockpile.class.${id}`)), ...(sp.filter.materialTags ?? []).map((tag) => strings.get(`ui.stockpile.tag.${tag}`))].join(', ');
  label(s, col, row++, strings.get('ui.stockpile.materials', { classes, min: sp.filter.minQuality, max: sp.filter.maxQuality }), { width });
  label(s, col, row++, strings.get('ui.stockpile.priority', { n: sp.priority }), { width });
  label(s, col, row++, strings.get('ui.stockpile.links', { names: editor.sourceIds(ctx, zoneId).map(id => zoneName(ctx, id)).join(', ') || strings.get('ui.stockpile.no_links') }), { width });
  const linkWidth = button(s, col, row, acceleratorLabel('i', ctx.shiftLetters).slice(1, -1), strings.get('ui.stockpile.link'), () => editor.startLink(ctx, zoneId));
  button(s, col + linkWidth + 1, row++, acceleratorLabel('x', ctx.shiftLetters).slice(1, -1), strings.get('ui.stockpile.unlink'), () => editor.startUnlink(ctx, zoneId));
  const cellar = `[c] ${cellarText(ctx, sp)}`;
  const cellarWidth = label(s, col, row, cellar, { width });
  s.hit({ col, row: row++, cols: cellarWidth, rows: 1 }, () => editor.toggleCellar(ctx, zoneId));
  const kept = label(s, col, row, `${acceleratorLabel('t', ctx.shiftLetters)} ${strings.get(`ui.stockpile.artifacts.${sp.artifacts ?? 'any'}`)}`, { width });
  s.hit({ col, row: row++, cols: kept, rows: 1 }, () => editor.cycleArtifacts(ctx, zoneId));
  label(s, col, row++, strings.get('ui.stockpile.usage', { used: tiles - (items(ctx)?.freeSlots(zoneId) ?? 0), n: tiles }), { width });
  label(s, col, row, strings.get(editor.focus === 'tree' ? 'ui.stockpile.tree_help' : 'ui.stockpile.number_help'), { width, fg: s.theme.dim });
}

// ---------- graphics mode (24 § Graphical interface › Graphical layouts) ----------

/** Category tiles a line of the graphics layout holds. */
const TILES_PER_LINE = 2;
/** The rows a line of tiles takes: its picture is two cells square (24 › Marks, Icon). */
const TILE_ROWS = 2;
/** Rows the graphics layout keeps at least for what the stockpile holds (its heading and a line of stacks two rows tall), when the tiles keep six. */
const HOLDS_ROWS = 4;
const HOLDS_MIN_TILE_ROWS = 6;
/** Cells one held stack takes: its picture, its count, a gap. */
const HOLD_COLS = 7;
/** The rows a held stack takes: its picture is two cells square, its count beside its top (24 › Marks, Icon). */
const HOLD_ROWS = 2;

/**
 * The category tree as toggle tiles, two a line in the tree's order, each two rows tall: each tile its
 * category's picture two cells square, its name and its check box as a slide switch (a partial `[▪]`
 * one with its knob mid-way) on the first row a blank cell apart, the tree's arrow on the second row
 * under the name's last cell. The tree's cursor, keys and clicks are the tiles': a click on the name selects and opens,
 * a click on the box toggles, as the tree's row does. Under the tiles, what the stockpile holds now.
 */
function drawCategoryTiles(s: Surface, rect: Rect, editor: StockpileEditor, ctx: PanelContext, zoneId: EntityId, forest: readonly TreeNode[], selected: readonly string[]): void {
  const state = editor.tree;
  const rows = visibleRows(forest, state.expanded);
  state.selected = Math.max(0, Math.min(rows.length - 1, state.selected));
  const lines = Math.ceil(rows.length / TILES_PER_LINE);
  // The tiles take the lines they need, keeping `HOLDS_ROWS` for the holds grid when there is room; the grid takes the rest.
  const room = rect.rows - HOLDS_ROWS >= HOLDS_MIN_TILE_ROWS ? rect.rows - HOLDS_ROWS : rect.rows;
  const height = Math.max(1, Math.min(lines, Math.floor(room / TILE_ROWS)));
  const used = Math.min(rect.rows, height * TILE_ROWS);
  const holds = room < rect.rows ? rect.rows - used : 0;
  const at = Math.floor(state.selected / TILES_PER_LINE);
  let first = Math.floor(state.scroll / TILES_PER_LINE);
  if (at < first) first = at;
  if (at >= first + height) first = at - height + 1;
  first = Math.max(0, Math.min(Math.max(0, lines - height), first));
  state.scroll = first * TILES_PER_LINE;
  const tileCols = Math.floor((rect.cols - (TILES_PER_LINE - 1)) / TILES_PER_LINE);
  for (let r = 0; r < height; r += 1) {
    const row = rect.row + r * TILE_ROWS;
    const tall = Math.min(TILE_ROWS, rect.row + used - row);
    s.fill({ col: rect.col, row, cols: rect.cols, rows: tall }, s.theme.black);
    for (let k = 0; k < TILES_PER_LINE; k += 1) {
      const index = (first + r) * TILES_PER_LINE + k;
      const item = rows[index];
      if (item === undefined) continue;
      const n = item.node;
      const col = rect.col + k * (tileCols + 1);
      const tri = nodeState(selected, n.id);
      const arrow = !openable(n) ? ' ' : state.expanded.has(n.id) ? '▾' : '▸';
      const box = col + tileCols - 3;
      const nameCols = Math.max(1, tileCols - 3 - 4);
      s.mark({ kind: 'row', rect: { col, row, cols: tileCols, rows: tall }, selected: index === state.selected, marked: false });
      drawIcon(s, col, row, categoryIcon(ctx.registry, n.id), TILE_ROWS, tall);
      label(s, col + TILE_ROWS + 1, row, n.name, { width: nameCols, keys: false, ...(index === state.selected ? { fg: s.theme.value } : {}) });
      // The arrow under the name's last cell, on the tile's second row: a blank cell keeps the name and the arrow off the switch.
      // A tile the panel's foot cuts to one row keeps it in the blank cell.
      if (tall > 1) label(s, col + TILE_ROWS + nameCols, row + 1, arrow, { keys: false });
      else label(s, col + TILE_ROWS + 1 + nameCols, row, arrow, { keys: false });
      label(s, box, row, `[${stateGlyph(tri)}]`, { fg: s.theme.value, keys: false });
      s.mark({ kind: 'toggle', rect: { col: box, row, cols: 3, rows: 1 }, on: tri === 'all', look: 'switch', ...(tri === 'partial' ? { part: true } : {}) });
      // The tile's words as the tree's row says them, for the picture and the toggle.
      s.tooltip({ col, row, cols: tileCols, rows: tall }, `${arrow} ${n.name} [${stateGlyph(tri)}]`);
      s.hit({ col, row, cols: box - col, rows: tall }, () => {
        state.selected = index;
        if (openable(n)) {
          if (state.expanded.has(n.id)) state.expanded.delete(n.id);
          else state.expanded.add(n.id);
        }
        editor.focus = 'tree';
      });
      s.hit({ col: box, row, cols: 3, rows: tall }, () => { editor.focus = 'tree'; editor.toggleCategory(ctx, zoneId, n.id); });
    }
  }
  if (holds > 0) drawHolds(s, { col: rect.col, row: rect.row + used, cols: rect.cols, rows: holds }, ctx, zoneId);
}

/** One held stack of the holds grid: an item type of one material, its units summed, or the one item (`named`) with a name of its own. */
interface Held { readonly type: number; readonly material: number; count: number; readonly named?: EntityId }

/** What lies on a stockpile's tiles now, in its containers too: by type and material, the most first. */
export function stockpileHolds(ctx: PanelContext, zoneId: EntityId): Held[] {
  const it = items(ctx);
  const tiles = buildings(ctx)?.zone(zoneId)?.tiles ?? [];
  if (it === null) return [];
  const groups = new Map<string, Held>();
  const seen = new Set<EntityId>();
  const add = (id: EntityId): void => {
    if (seen.has(id)) return;
    seen.add(id);
    const rec = it.get(id);
    if (rec !== undefined) {
      const key = `${rec.type}:${rec.material}:${rec.name ?? ''}`;
      const group = groups.get(key);
      if (group === undefined) groups.set(key, { type: rec.type, material: rec.material, count: rec.count, ...(rec.name === undefined ? {} : { named: id }) });
      else group.count += rec.count;
    }
    for (const inner of it.inContainer(id)) add(inner);
  };
  for (const tile of tiles) for (const id of it.at(tile)) add(id);
  return [...groups.values()].sort((a, b) => b.count - a.count || a.type - b.type || a.material - b.material);
}

/** The holds grid: `Holds:`, then each stack's picture two cells square and its count, its name and count in its tooltip. */
function drawHolds(s: Surface, rect: Rect, ctx: PanelContext, zoneId: EntityId): void {
  const strings = ctx.strings;
  const held = stockpileHolds(ctx, zoneId);
  for (let r = 0; r < rect.rows; r += 1) s.fill({ col: rect.col, row: rect.row + r, cols: rect.cols, rows: 1 }, s.theme.black);
  label(s, rect.col, rect.row, strings.get(held.length === 0 ? 'ui.building.contents_none' : 'ui.building.contents'), { fg: held.length === 0 ? s.theme.dim : s.theme.key, width: rect.cols });
  const across = Math.max(1, Math.floor((rect.cols + 1) / HOLD_COLS));
  const room = across * Math.floor((rect.rows - 1) / HOLD_ROWS);
  const types = ctx.registry.table<{ id: string; name: string; plural?: string; category?: string }>('items');
  const materials = ctx.registry.table<{ id: string; name: string }>('materials');
  const nameOf = (h: Held): string => {
    const type = types.byIndex(h.type);
    if (type === undefined) return '';
    const plain = materialItemName(materials.byIndex(h.material)?.name ?? '', type, h.count);
    return h.named === undefined ? plain : ownName(ctx, h.named, plain) ?? plain;
  };
  held.slice(0, room).forEach((h, k) => {
    const col = rect.col + (k % across) * HOLD_COLS;
    const row = rect.row + 1 + Math.floor(k / across) * HOLD_ROWS;
    // The last place says how many more stacks there are when they do not all fit.
    if (k === room - 1 && held.length > room) {
      const rest = held.slice(k);
      label(s, col, row, `+${rest.length}`, { fg: s.theme.dim, keys: false });
      s.tooltip({ col, row, cols: HOLD_COLS - 1, rows: HOLD_ROWS }, rest.map((x) => strings.get('ui.building.contents_type', { name: nameOf(x), n: x.count })).join(', '));
      return;
    }
    const type = types.byIndex(h.type);
    const icon = type === undefined ? null : itemIcon(ctx.registry, type.id, h.material);
    if (icon !== null) drawIcon(s, col, row, icon, HOLD_ROWS);
    label(s, col + HOLD_ROWS, row, String(h.count), { fg: s.theme.value, width: HOLD_COLS - HOLD_ROWS - 1, keys: false });
    s.tooltip({ col, row, cols: HOLD_COLS - 1, rows: HOLD_ROWS }, strings.get('ui.building.contents_type', { name: nameOf(h), n: h.count }));
  });
}
