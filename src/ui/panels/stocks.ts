/**
 * The stocks panel: `ui-screens/panels.md` § Stocks and `13` § Player-facing behavior ("Stocks
 * panel (hotkey `s`): the category tree with counts, values and material breakdown; forbid, dump,
 * melt actions apply to the selected category"). `[t]o depot` belongs to trade (M7) and is dim.
 *
 * A node's count and value sum the stocked types whose category lies under it; `f`, `d` and `m`
 * submit `ForbidItem`/`DumpItem`/`MeltItem` by `typeId` for each of them, turning the flag on
 * unless every item there already carries it (D-077).
 */

import { LAMP_MATERIAL } from '@systems/buildings';
import { PanelFilter, drawPanelFilter } from './filter';
import { C, ItemFlag } from '@core/components';
import type { Command } from '@core/commands';
import { TileFlag } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import { CATEGORY_TREE, categoryUnder } from '@systems/items';
import type { Surface } from '../surface';
import { buildTree, captionButtons, CursorHold, drawnCols, label, tree, type TreeNode, type TreeState } from '../widgets';
import { NOT_FOR_DEPOT } from '../depot-offers';
import { graveGoodDialog } from '../barrows';
import { buildings, confirmThen, items, marks, type PanelContext } from './context';
import { buildingName, zoneName } from '../messages';
import { artifactWords, isArtifact } from './look-bearer';
import { nextSowings, seedsHeld } from '../farm-seeds';
import { categoryIcon, itemIcon, type IconCell } from './building';
import { stocksCategory, treeCategory } from '../stock-category';
import { graphics, listIcons } from './gfx';
import { ArtifactTab, drawArtifactTab, drawStocksTabs } from './stocks-artifacts';
import { ageNote, agedMaterial, capitalize, corpseWhose, dishName, enchantedName, listText, materialItemName, remainsWhose, rotText, wrapHang } from '../messages';
import { cageArtifacts, creatureInCage } from '../full-cages';
import { creatureNameOf } from '../creature-name';
import { TICKS_PER_DAY } from '@core/constants';
import type { AnimalsReader } from '@systems/animals';
import { LOOSE_FOOD_NOTE_MIN, ROT_ALERT_DAYS, STOCKS_PLAIN_QUALITY, STOCKS_USE_ROWS, STOCKS_USE_ROWS_MAX } from '../constants';

interface NodeTotals {
  count: number;
  value: number;
}

/** 13 § Rot under a row: whether it holds anything with a rot timer, and the units that rot within `ROT_ALERT_DAYS`. */
interface NodeRot {
  soon: number;
}

/**
 * Why a unit in stock cannot be used now (13's available count leaves it out), in the order the
 * line names them: taken to the trade depot, forbidden, in use (installed furniture, a full cage),
 * owned by a dwarf, in a dwarf's hands, reserved by a job, or not yet recovered (foreign loot).
 */
export const UNUSABLE_REASONS = ['depot', 'forbidden', 'in_use', 'owned', 'carried', 'reserved', 'foreign'] as const;
export type UnusableReason = (typeof UNUSABLE_REASONS)[number];

/** The first reason that keeps an item out of 13's available count, or null for a usable item. */
export function unusableReason(rec: { flags: number; carriedBy: EntityId; occupantId?: EntityId }): UnusableReason | null {
  if ((rec.flags & ItemFlag.AtDepot) !== 0) return 'depot';
  if ((rec.flags & ItemFlag.Forbidden) !== 0) return 'forbidden';
  if ((rec.flags & ItemFlag.Installed) !== 0 || (rec.occupantId ?? 0) !== 0) return 'in_use';
  if ((rec.flags & ItemFlag.Owned) !== 0) return 'owned';
  if (rec.carriedBy !== 0) return 'carried';
  if ((rec.flags & ItemFlag.Reserved) !== 0) return 'reserved';
  if ((rec.flags & ItemFlag.Foreign) !== 0) return 'foreign';
  return null;
}

/** Whether a hostile at large holds it: a raider's own gear, and what it has just taken, are not in stock. A caged one's are. */
function foeHolds(ctx: PanelContext, carrier: EntityId): boolean {
  if (carrier === 0 || !ctx.readers.entities.has(carrier, C.Hostile)) return false;
  return (ctx.readers.entities.get(carrier, C.Creature)?.cagedIn ?? 0) === 0;
}

/** Whether it lies on ground nobody has seen: the arms in an old hall's shut vault are no news to read off a list. */
function unseen(ctx: PanelContext, it: { tileOf(id: EntityId): number }, id: EntityId): boolean {
  const tile = it.tileOf(id);
  return tile >= 0 && (ctx.readers.map.flagsAt(tile) & TileFlag.Discovered) === 0;
}

/** The id prefix of a row of like stacks under a type: `stacks:<type>:<what they share>`. */
const STACKS_ROW = 'stacks:';

/** The category a category's pick for the depot leaves behind unless its row lies under it: rotten food, corpses, skeletons, parts (`panels.md` § Stocks). */
const DEPOT_SKIPS = 'refuse';

/** The items other works are made of and nobody sets up for themselves: an anvil, a mechanism (`panels.md` § Depot). By registry, worked out once. */
const worksParts = new WeakMap<object, ReadonlySet<number>>();

function partsOf(ctx: PanelContext): ReadonlySet<number> {
  const known = worksParts.get(ctx.registry);
  if (known !== undefined) return known;
  const table = ctx.registry.table<{ id: string; category?: string }>('items');
  const rows = ctx.registry.table<{ id: string; category: string; inputs?: readonly { readonly match: string }[] }>('buildings');
  const takes = (id: string, furniture: boolean): boolean => rows.ids().some((building) => {
    const row = rows.byId(building);
    return row !== undefined && (row.category === 'furniture') === furniture && (row.inputs ?? []).some((input) => input.match.split('|').includes(id));
  });
  const parts = new Set(table.ids().filter((id) => categoryUnder(table.byId(id)?.category ?? '', 'furniture') && !takes(id, true) && takes(id, false)).map((id) => table.index(id)));
  worksParts.set(ctx.registry, parts);
  return parts;
}

/** Whether a row is a stack or a row of like stacks, which a filter matches only by its material. */
function isStackRow(id: string): boolean {
  return id.startsWith('item:') || id.startsWith(STACKS_ROW);
}

/** 13 § Artifacts: an order for a row passes over an artifact unless the row is its own. */
function passedOver(rec: { art?: unknown } | undefined, node: string): boolean {
  return rec?.art !== undefined && !node.startsWith('item:');
}

/** 13 § Putting a grave good back: whether an item lies, forbidden, in the open barrow it is from. */
function keptInGrave(ctx: PanelContext, id: EntityId): boolean {
  const rec = items(ctx)?.get(id);
  return rec?.graveOf !== undefined && (rec.flags & ItemFlag.Forbidden) !== 0 && items(ctx)?.inGrave(id) === true;
}

/** The marks that keep a stack on a row apart from unmarked ones (`panels.md` § Stocks). */
const STACK_MARKS = ItemFlag.Forbidden | ItemFlag.Dump | ItemFlag.Melt;

/**
 * What stacks of one type that read alike share: their name as the row writes it (the material,
 * its cellar stage and years, an enchantment), quality where the type has one, rot stage and alert colour, and the forbid,
 * dump and melt marks.
 */
function stackKey(rec: { material: number; quality: number; rotStage: number; flags: number }, label: string, alert: boolean): string {
  return `${rec.material}.${rec.quality}.${rec.rotStage}.${alert ? 1 : 0}.${rec.flags & STACK_MARKS}.${label}`;
}

/** A stack's quality as a Stocks row names it (12's tier, as Look words it); '' for the plain tier, which goes unnamed. */
function qualityWord(ctx: PanelContext, quality: number): string {
  return quality === STOCKS_PLAIN_QUALITY ? '' : ctx.strings.get(`ui.item.quality.${quality}`);
}

/** A type's row, whose stack rows are built the first time they are read and kept. */
function lazyNode(id: string, name: string, open: boolean, build: () => TreeNode[]): TreeNode {
  let built: TreeNode[] | null = null;
  return { id, name, openable: open, get children(): TreeNode[] { return (built ??= build()); } };
}

export class StocksPanel {
  readonly tree: TreeState = { selected: 0, scroll: 0, expanded: new Set<string>() };
  /** The cursor stays on its row as stock comes and goes above it. */
  private readonly hold = new CursorHold<string>();
  readonly filter = new PanelFilter();
  /** The Artifacts tab, there once the fortress has had one (13 § Artifacts). */
  readonly artifacts = new ArtifactTab();
  depotSelection = 0;
  readonly depotChosen = new Set<EntityId>();
  /** The rot a pick of a category left behind, for the pick's count ("12 rotten left"). */
  readonly depotLeft = new Set<EntityId>();
  /** The seeds a pick kept back for the farm plots' next sowing ("10 seeds kept for the farms"). */
  readonly depotKept = new Set<EntityId>();
  /** The anvils and mechanisms a pick of a category left behind ("6 parts kept"). */
  readonly depotParts = new Set<EntityId>();
  private forest: TreeNode[] | null = null;
  private cache: { tick: number; totals: Map<string, NodeTotals>; types: Map<string, number[]>; itemIds: Map<number, EntityId[]>; rot: Map<string, NodeRot> } | null = null;
  private forestCache: { totals: object; query: string; forest: TreeNode[] } | null = null;
  /** The stacks of each row of like stacks in the current forest, filled as its types are opened. */
  private readonly stackGroups = new Map<string, EntityId[]>();
  /** Under a filter, the stacks a row kept for its matching rows holds: its count, and what a pick of it takes (T-1318). */
  private readonly filtered = new Map<string, EntityId[]>();
  /** The categories shown as the one type of their own name they hold (`log`, not `log ▾ log`). */
  private readonly folded = new Set<string>();

  categories(): TreeNode[] {
    // The soil row comes right after stone, and the bone row after textile, whose other rows path order keeps together.
    if (this.forest === null) this.forest = buildTree(CATEGORY_TREE.map(stocksCategory));
    return this.forest;
  }

  /** Another game is on the screen: what was counted, and what was picked for a depot, is not its. */
  reset(): void {
    this.cache = null;
    this.forestCache = null;
    this.cancelDepot();
  }

  /** Count and value per node, from the items (cached per tick). */
  totals(ctx: PanelContext): { totals: Map<string, NodeTotals>; types: Map<string, number[]>; itemIds: Map<number, EntityId[]>; rot: Map<string, NodeRot> } {
    const tick = ctx.readers.calendar.tick;
    if (this.cache?.tick === tick) return this.cache;
    const it = items(ctx);
    const totals = new Map<string, NodeTotals>();
    const types = new Map<string, number[]>();
    const itemIds = new Map<number, EntityId[]>();
    const rot = new Map<string, NodeRot>();
    const within = ROT_ALERT_DAYS * TICKS_PER_DAY;
    // Per type, the rows its stacks count toward: its category and every category above it, the
    // path worked out once per type rather than once per stack.
    const pathOf = new Map<number, { nodes: string[]; rotNodes: string[] }>();
    if (it !== null) {
      for (const id of ctx.readers.entities.with(C.Item)) {
        const rec = it.get(id as EntityId);
        if (rec === undefined || (rec.flags & ItemFlag.Merchant) !== 0 || foeHolds(ctx, rec.carriedBy) || unseen(ctx, it, id as EntityId)) continue;
        let ids = itemIds.get(rec.type);
        if (ids === undefined) { ids = []; itemIds.set(rec.type, ids); }
        ids.push(id as EntityId);
        let path = pathOf.get(rec.type);
        if (path === undefined) {
          const parts = stocksCategory(it.categoryOf(rec.type)).split('/');
          const nodes = parts.map((_, k) => parts.slice(0, k + 1).join('/'));
          path = { nodes, rotNodes: [`type:${rec.type}`, ...nodes] };
          pathOf.set(rec.type, path);
          for (const node of nodes) {
            const list = types.get(node);
            if (list === undefined) types.set(node, [rec.type]);
            else list.push(rec.type);
          }
        }
        // A perishable stack not yet rotting counts toward every row above it.
        const outlook = rec.rotStage >= 2 ? null : it.rotOutlook(id as EntityId);
        if (outlook !== null) {
          const soon = outlook.toRot !== null && outlook.toRot <= within ? rec.count : 0;
          for (const node of path.rotNodes) {
            const r = rot.get(node);
            if (r === undefined) rot.set(node, { soon });
            else r.soon += soon;
          }
        }
        const value = it.value(id as EntityId);
        for (const node of path.nodes) {
          const t = totals.get(node);
          if (t === undefined) totals.set(node, { count: rec.count, value });
          else { t.count += rec.count; t.value += value; }
        }
      }
    }
    this.cache = { tick, totals, types, itemIds, rot };
    return this.cache;
  }

  selectedNode(ctx: PanelContext): string | null {
    const rows = this.visible(ctx);
    return rows[this.tree.selected] ?? null;
  }

  /**
   * The rows the tree shows: stocked categories, then types, then individual stacks. Built once a
   * tick and filter, as one frame asks for the tree several times (the selection, the rot and usable
   * lines, the drawing); a type's stacks, with 25,000 items as many rows, are built only when the
   * type is opened or a filter reads them.
   */
  visibleForest(ctx: PanelContext): TreeNode[] {
    const totals = this.totals(ctx);
    const query = this.filter.value.toLowerCase();
    if (this.forestCache !== null && this.forestCache.totals === totals && this.forestCache.query === query) return this.forestCache.forest;
    this.stackGroups.clear();
    this.filtered.clear();
    this.folded.clear();
    const forest = this.buildForest(ctx, totals, query);
    this.forestCache = { totals, query, forest };
    return forest;
  }

  private buildForest(ctx: PanelContext, { totals, types, itemIds }: ReturnType<StocksPanel['totals']>, query: string): TreeNode[] {
    const it = items(ctx);
    const keep = (nodes: readonly TreeNode[]): TreeNode[] =>
      nodes.filter((n) => (totals.get(n.id)?.count ?? 0) > 0).map((n) => {
        const children = keep(n.children);
        if (it !== null) for (const type of types.get(n.id) ?? []) {
          if (stocksCategory(it.categoryOf(type)) !== n.id) continue;
          const stacks = itemIds.get(type) ?? [];
          children.push(lazyNode(`type:${type}`, it.def(type)?.name ?? String(type), stacks.length > 0, () => this.stackRows(ctx, type, stacks)));
        }
        // A category that holds only the one type of its own name (`nodeWord`: `bog_body`) is that type's row, under the
        // category's id so its opening and its picks carry over: `log`, opening to its stacks.
        const only = children.length === 1 ? children[0] as TreeNode : null;
        if (only !== null && only.id.startsWith('type:') && only.name === n.name) {
          this.folded.add(n.id);
          return { id: n.id, name: only.name, openable: only.openable ?? true, get children(): readonly TreeNode[] { return only.children; } };
        }
        return { ...n, children };
      });
    const forest = keep(this.categories());
    if (query === '') return forest;
    // A row whose own name or path matches keeps everything under it. A category or type that
    // matches, or holds one that does, is listed before one that holds only stacks whose material
    // matches, so `bar` shows the bars before the barley seed.
    const narrow = (nodes: readonly TreeNode[]): Array<{ node: TreeNode; strong: boolean }> => {
      const kept = nodes.flatMap((n) => {
        if (n.name.toLowerCase().includes(query) || (!n.id.includes(':') && n.id.toLowerCase().includes(query))) return [{ node: n, strong: !isStackRow(n.id) }];
        const children = narrow(n.children);
        if (children.length === 0) return [];
        // The row holds only its matching rows' stacks (T-1318): "wood 10" over 10 willow logs, not 61.
        this.filtered.set(n.id, children.flatMap((c) => this.rowItems(ctx, c.node.id)));
        return [{ node: { ...n, children: children.map((c) => c.node) }, strong: children.some((c) => c.strong) }];
      });
      return [...kept.filter((k) => k.strong), ...kept.filter((k) => !k.strong)];
    };
    return narrow(forest).map((k) => k.node);
  }

  /**
   * A type's rows: its stacks, those that read alike (`stackKey`) as one row with their units,
   * which opens to them, and a stack unlike the others as a row of its own; each in the place of
   * its first stack.
   */
  private stackRows(ctx: PanelContext, type: number, stacks: readonly EntityId[]): TreeNode[] {
    const it = items(ctx);
    if (it === null) return [];
    const groups = new Map<string, { name: string; alert: boolean; rows: TreeNode[]; ids: EntityId[] }>();
    const quality = it.def(type)?.quality === true;
    for (const id of stacks) {
      const rec = it.get(id);
      // 13 § Corpses: a corpse's row says whose it is ("goblin warrior ×1"), not its stand-in material.
      const plain = rec === undefined ? '?' : corpseWhose(ctx, id) ?? remainsWhose(ctx, id) ?? (rec.rotStage === 2 ? dishName(ctx.readers, id) : null) ?? ctx.registry.table<{ id: string; name: string }>('materials').byIndex(rec.material)?.name ?? '?';
      // 13 § Aging in a cellar: an aged stack names its stage and its years ("aged bellwine ×20 (aged, 1 year in the cellar)").
      // 14 § Special buildings: a statue of glowstone is a lamp, and is found by that word.
      const lamp = rec !== undefined && ctx.registry.table('items').idOf(rec.type) === 'statue' && ctx.registry.table('materials').idOf(rec.material) === LAMP_MATERIAL;
      const material = lamp ? ctx.strings.get('ui.build.lamp').toLowerCase() : agedMaterial(ctx.strings, plain, rec?.age);
      const note = rec === undefined ? '' : ageNote(ctx.strings, ctx.registry, rec, rec.containerId === 0 ? undefined : it.get(rec.containerId));
      // An enchanted stack carries its suffix (25 § Setting stones): "keen iron ×1"; a stack of a type
      // with quality names its tier first, unless it is the plain one ("fine steel ×1", "steel ×1").
      const enchanted = enchantedName(ctx.readers, id, material);
      const tier = rec === undefined || !quality ? '' : qualityWord(ctx, rec.quality);
      const graded = tier === '' ? enchanted : ctx.strings.get('ui.stocks.quality_name', { quality: tier, name: enchanted });
      // 19 § Caged creatures: a full cage says who sits in it, and with what: it goes to the depot with them (T-1631).
      const caged = rec === undefined ? 0 : creatureInCage(ctx.readers, id);
      const wears = caged === 0 ? [] : cageArtifacts(ctx.strings, ctx.registry, ctx.readers, id);
      const tiered = caged === 0 ? graded : ctx.strings.get(wears.length === 0 ? 'ui.stocks.caged' : 'ui.stocks.caged_with', {
        cage: graded, creature: creatureNameOf(ctx.readers, ctx.registry, caged), artifact: listText(ctx.strings, wears, 'and') });
      // 03 § Sealed vaults: a thing with a name of its own is named first by it ("Grimsong, deepsilver ×1"); remains are by whose they are.
      const name = rec?.name === undefined || remainsWhose(ctx, id) !== null ? tiered : ctx.strings.get('ui.item.named', { name: rec.name, item: tiered });
      // 13 § Rot: a stale stack, or one that rots within `ROT_ALERT_DAYS`, is drawn in the alert colour.
      const outlook = rec === undefined ? null : it.rotOutlook(id);
      const alert = outlook !== null && (outlook.stage >= 1 || (outlook.toRot !== null && outlook.toRot <= ROT_ALERT_DAYS * TICKS_PER_DAY));
      const label = note === '' ? name : `${name} (${note})`;
      // 13 § Artifacts: in gold, and by its own name alone where the whole does not fit.
      const own = ctx.readers.entities.get(id, C.Item)?.art === undefined ? undefined : rec?.name;
      // The units are in the count column too: a row too narrow for them drops them from its name.
      const row = { id: `item:${id}`, name: `${name} ×${rec?.count ?? 1}${note === '' ? '' : ` (${note})`}`, short: own ?? (caged === 0 ? label : creatureNameOf(ctx.readers, ctx.registry, caged)), children: [], ...(alert ? { alert } : {}), ...(own === undefined ? {} : { gold: true }) };
      const key = rec === undefined ? `${id}` : stackKey({ ...rec, quality: quality ? rec.quality : 0 }, label, alert);
      const group = groups.get(key);
      if (group === undefined) groups.set(key, { name: label, alert, rows: [row], ids: [id] });
      else { group.rows.push(row); group.ids.push(id); }
    }
    return Array.from(groups, ([key, group]): TreeNode => {
      if (group.rows.length === 1) return group.rows[0] as TreeNode;
      const id = `${STACKS_ROW}${type}:${key}`;
      this.stackGroups.set(id, group.ids);
      return { id, name: group.name, children: group.rows, ...(group.alert ? { alert: true } : {}) };
    });
  }

  /** Whether a row is open: under a filter every row but a row of like stacks is, unless the player opened it. */
  opens(id: string): boolean {
    return this.tree.expanded.has(id) || (this.filter.value !== '' && !id.startsWith(STACKS_ROW));
  }

  /** The ids of the rows the tree shows, in order. */
  visibleRows(ctx: PanelContext): string[] { return this.visible(ctx); }

  /** Whether a row is listed for its matching rows under the filter, its stacks only theirs. */
  isFiltered(id: string): boolean { return this.filtered.has(id); }

  private visible(ctx: PanelContext): string[] {
    const out: string[] = [];
    const walk = (nodes: readonly TreeNode[]): void => {
      for (const n of nodes) {
        out.push(n.id);
        if (this.opens(n.id)) walk(n.children);
      }
    };
    walk(this.visibleForest(ctx));
    this.hold.follow(this.tree, out);
    return out;
  }

  move(delta: number, ctx: PanelContext): void {
    const n = this.visible(ctx).length;
    this.tree.selected = Math.max(0, Math.min(n - 1, this.tree.selected + delta));
  }

  /** `Enter`: expand or collapse the selected node. */
  expand(ctx: PanelContext): void {
    const node = this.selectedNode(ctx);
    if (node === null) return;
    if (this.tree.expanded.has(node)) this.tree.expanded.delete(node);
    else this.tree.expanded.add(node);
  }

  /** The panel opens: the cursor and the scroll on the first row, the food; the rows opened before stay open. */
  openAtTop(): void {
    this.artifacts.setTab(0);
    this.hold.release();
    this.tree.selected = 0;
    this.tree.scroll = 0;
  }

  startDepot(depotId: EntityId): void {
    this.depotSelection = depotId;
    this.depotChosen.clear();
    this.depotLeft.clear();
    this.depotKept.clear();
    this.depotParts.clear();
  }

  cancelDepot(): void {
    this.depotSelection = 0;
    this.depotChosen.clear();
    this.depotLeft.clear();
    this.depotKept.clear();
    this.depotParts.clear();
  }

  /** The stacks under the current tree row that may go to the depot, including a single expanded item row. */
  private depotEligible(ctx: PanelContext): EntityId[] {
    const node = this.selectedNode(ctx);
    const reader = items(ctx);
    if (!node || !reader) return [];
    return this.rowItems(ctx, node).filter((id) => {
      const item = reader.get(id);
      return item !== undefined && item.carriedBy === 0 && (item.flags & NOT_FOR_DEPOT) === 0 && !passedOver(item, node);
    });
  }

  /** The units under the current tree row that would go to the depot but for the hands and backs they are on. */
  private depotCarried(ctx: PanelContext): number {
    const node = this.selectedNode(ctx);
    const reader = items(ctx);
    if (!node || !reader) return 0;
    return this.rowItems(ctx, node).reduce((n, id) => {
      const item = reader.get(id);
      return item !== undefined && item.carriedBy !== 0 && (item.flags & NOT_FOR_DEPOT) === 0 && !passedOver(item, node) ? n + item.count : n;
    }, 0);
  }

  /**
   * Whether a stack is rot a pick of the current row leaves behind: under a category row that does
   * not lie under refuse itself, refuse (rotten food, a corpse) and a stack that has begun to rot
   * (stale: it would rot at the depot). A type's row, a stack's and a row of like stacks name their
   * goods, and take them.
   */
  private depotSkips(ctx: PanelContext, id: EntityId): boolean {
    const node = this.selectedNode(ctx);
    if (node === null || !this.isCategory(node)) return false;
    if (categoryUnder(node, DEPOT_SKIPS)) return false;
    const reader = items(ctx);
    const rec = reader?.get(id);
    if (rec === undefined) return false;
    const category = reader?.def(rec.type)?.category;
    return rec.rotStage >= 1 || (category !== undefined && categoryUnder(stocksCategory(category), DEPOT_SKIPS));
  }

  /** Whether a row is a category's, and not one of its goods, nor of a category that is but one type. */
  private isCategory(node: string): boolean {
    return !(node.startsWith('item:') || node.startsWith(STACKS_ROW) || node.startsWith('type:') || this.folded.has(node));
  }

  /** The anvils, mechanisms and the like a pick of the current row leaves behind: under a category's row alone; their own row takes them. */
  private partsLeft(ctx: PanelContext): EntityId[] {
    const node = this.selectedNode(ctx);
    if (node === null || !this.isCategory(node)) return [];
    const parts = partsOf(ctx);
    return this.depotEligible(ctx).filter((id) => parts.has(items(ctx)?.get(id)?.type ?? 0));
  }

  /** Eligible stacks under the current tree row, less the refuse and the parts of works a category's pick leaves behind. */
  depotChoices(ctx: PanelContext): EntityId[] {
    const parts = new Set(this.partsLeft(ctx));
    return this.depotEligible(ctx).filter((id) => !this.depotSkips(ctx, id) && !parts.has(id));
  }

  /** Whether a row's goods are picked for the depot: all that may go, some, or none (T-1318). */
  depotMark(ctx: PanelContext, node: string): 'all' | 'partial' | 'none' {
    if (this.depotChosen.size === 0) return 'none';
    const reader = items(ctx);
    let chosen = 0;
    let open = 0;
    for (const id of this.rowItems(ctx, node)) {
      if (this.depotChosen.has(id)) chosen += 1;
      else if (passedOver(reader?.get(id), node)) continue;
      else if (((reader?.get(id)?.flags ?? ItemFlag.Merchant) & NOT_FOR_DEPOT) === 0 && reader?.get(id)?.carriedBy === 0) open += 1;
    }
    return chosen === 0 ? 'none' : open === 0 ? 'all' : 'partial';
  }

  toggleDepot(ctx: PanelContext): void {
    const choices = this.depotChoices(ctx);
    const left = this.depotEligible(ctx).filter((id) => this.depotSkips(ctx, id));
    const parts = this.partsLeft(ctx);
    const add = choices.some((id) => !this.depotChosen.has(id) && !this.depotKept.has(id)) || (choices.length === 0 && (left.some((id) => !this.depotLeft.has(id)) || parts.some((id) => !this.depotParts.has(id))));
    const kept = add ? this.seedsKept(ctx, choices) : new Set<EntityId>();
    for (const id of choices) {
      if (add && !kept.has(id)) this.depotChosen.add(id);
      else this.depotChosen.delete(id);
      if (add && kept.has(id)) this.depotKept.add(id);
      else this.depotKept.delete(id);
    }
    for (const id of left) {
      if (add) this.depotLeft.add(id);
      else this.depotLeft.delete(id);
    }
    for (const id of parts) {
      if (add) this.depotParts.add(id);
      else {
        this.depotParts.delete(id);
        // Picked by their own row before, they go back with the rest of the category.
        this.depotChosen.delete(id);
      }
    }
    const carried = add || choices.length + left.length === 0 ? this.depotCarried(ctx) : 0;
    const said = carried > 0 ? [ctx.strings.get(choices.length + left.length === 0 ? 'ui.stocks.depot_carried_all' : 'ui.stocks.depot_carried', { n: carried })] : [];
    if (add) said.push(...this.partNotes(ctx));
    if (said.length > 0) ctx.notice?.(said.join(' '));
  }

  /**
   * `panels.md` § Depot: the seed stacks a pick of a row over the rows of like stacks (a category, or a
   * type's row such as `seed`) keeps back for the farm plots, so the fortress keeps a seed for each tile
   * of a species' next sowing (07 § Farm plots): whole stacks, ascending, until what stays reaches it.
   * A row of like stacks or a stack's row names its seeds and takes them.
   */
  private seedsKept(ctx: PanelContext, choices: readonly EntityId[]): Set<EntityId> {
    const kept = new Set<EntityId>();
    const node = this.selectedNode(ctx);
    const reader = items(ctx);
    const table = ctx.registry.table<{ id: string }>('items');
    if (node === null || reader === null || node.startsWith('item:') || node.startsWith(STACKS_ROW) || !table.has('seed')) return kept;
    const seed = table.index('seed');
    const sowings = nextSowings(ctx);
    if (sowings.size === 0) return kept;
    const units = (id: EntityId): number => reader.get(id)?.count ?? 0;
    for (const [material, sowing] of sowings) {
      const stacks = choices.filter((id) => { const rec = reader.get(id); return rec?.type === seed && rec.material === material; }).sort((a, b) => a - b);
      if (stacks.length === 0) continue;
      // What goes besides this pick: the seeds at the depot already and those picked before.
      let going = reader.countMatching({ type: seed, materialId: material, requiredFlags: ItemFlag.AtDepot });
      for (const id of this.depotChosen) if (!stacks.includes(id) && reader.get(id)?.type === seed && reader.get(id)?.material === material) going += units(id);
      let stays = seedsHeld(ctx, material) - going - stacks.reduce((sum, id) => sum + units(id), 0);
      for (const id of stacks) {
        if (stays >= sowing.need) break;
        kept.add(id);
        stays += units(id);
      }
    }
    return kept;
  }

  /** The seeds the pick keeps back, by species, for the status line after `[t]`: "Kept 10 turnip seeds for Farm plot #1." */
  private keptNotes(ctx: PanelContext): string[] {
    const reader = items(ctx);
    if (reader === null || this.depotKept.size === 0) return [];
    const sowings = nextSowings(ctx);
    const byMaterial = new Map<number, number>();
    for (const id of this.depotKept) {
      const rec = reader.get(id);
      if (rec !== undefined && !this.depotChosen.has(id)) byMaterial.set(rec.material, (byMaterial.get(rec.material) ?? 0) + rec.count);
    }
    return [...byMaterial.keys()].sort((a, b) => a - b).flatMap((material) => {
      const sowing = sowings.get(material);
      if (sowing === undefined) return [];
      const params = { n: byMaterial.get(material) ?? 0, species: sowing.plant.name, plot: zoneName(ctx, sowing.plots[0] ?? 0), plots: sowing.plots.length };
      return [ctx.strings.get(sowing.plots.length === 1 ? 'ui.stocks.depot_seeds_kept' : 'ui.stocks.depot_seeds_kept_plots', params)];
    });
  }

  /** The parts of works the pick keeps back, for the status line: "Kept 1 anvil and 5 mechanisms, which workshops and traps are made of. …"; none when their own row was picked. */
  private partNotes(ctx: PanelContext): string[] {
    const reader = items(ctx);
    const table = ctx.registry.table<{ id: string; name: string; plural?: string }>('items');
    const byType = new Map<number, number>();
    for (const id of this.depotParts) {
      const rec = reader?.get(id);
      if (rec !== undefined && !this.depotChosen.has(id)) byType.set(rec.type, (byType.get(rec.type) ?? 0) + rec.count);
    }
    if (byType.size === 0) return [];
    const list = [...byType].sort(([a], [b]) => a - b).map(([type, n]) => `${n} ${materialItemName('', table.byIndex(type) ?? { name: '' }, n)}`);
    return [ctx.strings.get('ui.stocks.depot_parts_kept', { list: listText(ctx.strings, list, 'and') })];
  }

  /** The pick's count: the units chosen, and the units of rot its categories left behind and nothing chose. */
  depotUnits(ctx: PanelContext): { n: number; left: number; kept: number; parts: number } {
    const reader = items(ctx);
    const units = (ids: Iterable<EntityId>): number => {
      let n = 0;
      for (const id of ids) n += reader?.get(id)?.count ?? 0;
      return n;
    };
    return { n: units(this.depotPicked(ctx)), left: units(Array.from(this.depotLeft).filter((id) => !this.depotChosen.has(id))),
      kept: units(Array.from(this.depotKept).filter((id) => !this.depotChosen.has(id))),
      parts: units(Array.from(this.depotParts).filter((id) => !this.depotChosen.has(id))) };
  }

  /** The stacks picked that may still go: time runs on while the player picks, and one may be used up, worn or at the depot by now. */
  private depotPicked(ctx: PanelContext): EntityId[] {
    const reader = items(ctx);
    return [...this.depotChosen].filter((id) => ((reader?.get(id)?.flags ?? ItemFlag.Merchant) & NOT_FOR_DEPOT) === 0);
  }

  confirmDepot(ctx: PanelContext): void {
    if (this.depotSelection && this.depotChosen.size > 0) {
      const n = this.depotUnits(ctx).n;
      const itemIds = this.depotPicked(ctx);
      const stands = buildings(ctx)?.depots().includes(this.depotSelection) === true;
      if (!stands || itemIds.length === 0) {
        ctx.notice?.(ctx.strings.get(stands ? 'ui.stocks.depot_all_gone' : 'ui.stocks.depot_down'), true);
        this.cancelDepot();
        ctx.openPanel('depot');
        return;
      }
      ctx.submit({ type: 'MoveToDepot', depotId: this.depotSelection, itemIds });
      // What went, by the depot's name (T-1318): "33 goods marked for Trade depot #1."
      // And the seeds it kept for the farm plots: "Kept 10 turnip seeds for Farm plot #1."
      ctx.notice?.([ctx.strings.get('ui.stocks.depot_sent', { n, depot: buildingName(ctx, this.depotSelection) }), ...this.keptNotes(ctx), ...this.partNotes(ctx)].join(' '));
    }
    this.cancelDepot();
    ctx.openPanel('depot');
  }

  /**
   * 13 § Rot, the line under the tree for the selected row: a stack's name, stage and days left
   * ("turnip ×20 · stale, rots in 4 days"); a type or category that holds perishable stacks counts
   * the units that rot within `ROT_ALERT_DAYS` ("52 rot within 3 days"); '' for anything else.
   */
  rotLine(ctx: PanelContext): { text: string; alert: boolean } {
    const node = this.selectedNode(ctx);
    const it = items(ctx);
    if (node === null || it === null) return { text: '', alert: false };
    if (node.startsWith('item:')) {
      const id = Number(node.slice(5));
      const rec = it.get(id);
      if (rec === undefined) return { text: '', alert: false };
      const outlook = it.rotOutlook(id);
      const text = rotText(ctx.strings, outlook, it.def(rec.type)?.edible === true);
      const alert = outlook !== null && (outlook.stage >= 1 || (outlook.toRot !== null && outlook.toRot <= ROT_ALERT_DAYS * TICKS_PER_DAY));
      // A stack is named whole, with its quality and units, which its row may have had to leave out or cut.
      return text === '' ? { text: this.selectedName(ctx), alert: false } : { text: `${this.selectedName(ctx)} · ${text}`, alert };
    }
    if (node.startsWith(STACKS_ROW)) {
      // A row of like stacks says how many stacks it holds, and, of perishable ones, the units that rot soon.
      const ids = this.stackGroups.get(node) ?? [];
      let perishable = false;
      let soon = 0;
      for (const id of ids) {
        const rec = it.get(id);
        const outlook = rec === undefined || rec.rotStage >= 2 ? null : it.rotOutlook(id);
        if (rec === undefined || outlook === null) continue;
        perishable = true;
        if (outlook.toRot !== null && outlook.toRot <= ROT_ALERT_DAYS * TICKS_PER_DAY) soon += rec.count;
      }
      // Of a type with quality, the stacks' tier, which a deep row's name may not hold: "fine · 2 stacks".
      const first = it.get(ids[0] ?? 0);
      const tier = first !== undefined && it.def(first.type)?.quality === true ? qualityWord(ctx, first.quality) : '';
      const count = ctx.strings.get('ui.stocks.stacks', { n: ids.length });
      const stacks = tier === '' ? count : ctx.strings.get('ui.stocks.stacks_quality', { stacks: count, quality: tier });
      if (!perishable) return { text: stacks, alert: false };
      return { text: ctx.strings.get('ui.stocks.stacks_rot', { stacks, rot: ctx.strings.get('ui.stocks.rot_soon', { n: soon, days: ROT_ALERT_DAYS }) }), alert: soon > 0 };
    }
    const r = this.totals(ctx).rot.get(node);
    // 08 § Vermin: the whole food's row counts what lies loose too, once it is enough to feed a rat.
    const loose = node === 'food' && ctx.readers.has('08') ? ctx.readers.of<Partial<AnimalsReader>>('08').looseFood?.() ?? 0 : 0;
    const lies = loose < LOOSE_FOOD_NOTE_MIN ? '' : ctx.strings.get('ui.stocks.loose', { n: loose });
    if (r === undefined) return { text: lies, alert: false };
    const rot = ctx.strings.get('ui.stocks.rot_soon', { n: r.soon, days: ROT_ALERT_DAYS });
    return { text: lies === '' ? rot : `${rot} · ${lies}`, alert: r.soon > 0 };
  }

  /** The stacks under the selected row. */
  private selectedItems(ctx: PanelContext): EntityId[] {
    const node = this.selectedNode(ctx);
    return node === null ? [] : this.rowItems(ctx, node);
  }

  /** The stacks under a row: the stack itself, a row of like stacks, a type's stacks, or every stack of a category's types. */
  rowItems(ctx: PanelContext, node: string): EntityId[] {
    const kept = this.filter.value === '' ? undefined : this.filtered.get(node);
    if (kept !== undefined) return kept;
    const { types, itemIds } = this.totals(ctx);
    if (node.startsWith('item:')) return [Number(node.slice(5))];
    if (node.startsWith(STACKS_ROW)) return this.stackGroups.get(node) ?? [];
    if (node.startsWith('type:')) return itemIds.get(Number(node.slice(5))) ?? [];
    return (types.get(node) ?? []).flatMap((type) => itemIds.get(type) ?? []);
  }

  /**
   * The line under the rot line, for the selected row: how many of its units can be used now and
   * why the rest cannot, each reason with its units ("Usable 0 of 14: 11 at the depot, 3
   * forbidden"); `alert` when none can. '' when every unit can. Read from the items as they are
   * now, so a forbid made while paused shows at once.
   */
  useLine(ctx: PanelContext): { text: string; alert: boolean } {
    const it = items(ctx);
    if (it === null) return { text: '', alert: false };
    const by: Partial<Record<UnusableReason, number>> = {};
    let n = 0;
    let unusable = 0;
    const owners = new Set<EntityId>();
    const homeless = { full: 0, no_stockpile: 0 };
    for (const id of this.selectedItems(ctx)) {
      const rec = it.get(id);
      if (rec === undefined || (rec.flags & ItemFlag.Merchant) !== 0) continue;
      n += rec.count;
      const reason = unusableReason(rec);
      if (reason === null) continue;
      by[reason] = (by[reason] ?? 0) + rec.count;
      unusable += rec.count;
      // What raiders and the fallen left stays where it lies while no stockpile has room for it.
      const wait = reason === 'foreign' ? it.haulState(id) : 'none';
      if (wait === 'full' || wait === 'no_stockpile') homeless[wait] += rec.count;
      if (reason === 'owned') owners.add(rec.ownerId);
    }
    if (unusable === 0) return { text: '', alert: false };
    // T-1794: by whom, where it is one dwarf's.
    const name = owners.size === 1 ? ctx.readers.entities.get([...owners][0] as EntityId, C.Creature)?.name ?? '' : '';
    const key = (reason: UnusableReason): string => (reason === 'owned' && name !== '' ? 'ui.stocks.why.owned_by' : `ui.stocks.why.${reason}`);
    const reasons = UNUSABLE_REASONS.filter((reason) => (by[reason] ?? 0) > 0).map((reason) => ctx.strings.get(key(reason), { n: by[reason] ?? 0, name }));
    if (homeless.full > 0) reasons.push(ctx.strings.get('ui.stocks.why.foreign_full', { n: homeless.full }));
    if (homeless.no_stockpile > 0) reasons.push(ctx.strings.get('ui.stocks.why.foreign_no_stockpile', { n: homeless.no_stockpile }));
    return { text: ctx.strings.get('ui.stocks.usable', { usable: n - unusable, n, reasons: reasons.join(', ') }), alert: unusable === n };
  }

  /** The selected row's name as the tree shows it ("Weapons", "sword", "iron ×3"). */
  selectedName(ctx: PanelContext): string {
    const id = this.selectedNode(ctx);
    // The selected row is a visible one: look under open rows only, as the stacks of a closed type are not built.
    const find = (nodes: readonly TreeNode[]): string | null => {
      for (const n of nodes) {
        if (n.id === id) return n.name;
        if (!this.opens(n.id)) continue;
        const below = find(n.children);
        if (below !== null) return below;
      }
      return null;
    };
    return id === null ? '' : find(this.visibleForest(ctx)) ?? '';
  }

  /**
   * `[S-f]` / `[S-d]` / `[S-m]`, by key or click: submit the flag for the selected row. Marking for
   * the dump or the smelter asks first (D-U2); clearing a mark and forbidding do not.
   */
  flag(ctx: PanelContext, kind: 'ForbidItem' | 'DumpItem' | 'MeltItem'): void {
    const commands = this.flagCommands(ctx, kind);
    const node = this.selectedNode(ctx) ?? '';
    const lone = node.startsWith('item:') ? Number(node.slice(5)) : 0;
    // 13 § Forbid, dump, melt, claim (T-1618): what lies in a barrow is not allowed with its type.
    const graves = kind === 'ForbidItem' && lone === 0 ? this.selectedItems(ctx).filter((id) => keptInGrave(ctx, id)) : [];
    if (commands.length === 0 && graves.length > 0) {
      ctx.notice?.(ctx.strings.get('ui.barrow.left', { n: graves.length }));
      return;
    }
    if (commands.length === 0) {
      const art = this.selectedItems(ctx).some((id) => passedOver(items(ctx)?.get(id), node));
      ctx.notice?.(ctx.strings.get(art ? 'ui.stocks.artifact_alone' : kind === 'MeltItem' ? 'ui.stocks.no_metal' : 'ui.stocks.nothing_selected'));
      return;
    }
    // 16 § Bearing an artifact: what a dwarf bears is taken back before it is given up.
    if (lone !== 0 && commands[0]?.['on'] === true && (items(ctx)?.get(lone)?.art?.bearerId ?? 0) !== 0) {
      ctx.notice?.(ctx.strings.get('ui.stocks.borne', { artifact: artifactWords(ctx, lone) }), true);
      return;
    }
    const send = (): void => { for (const c of commands) ctx.submit(c); };
    if (kind === 'ForbidItem') {
      // A forbid says what it did, so `f` on a whole category is never silent (`panels.md` § Stocks).
      // A type's order goes to all of it, whatever a filter hides of its row.
      const units = this.covered(ctx, commands).filter((id) => lone !== 0 || !keptInGrave(ctx, id)).reduce((n, id) => n + (items(ctx)?.get(id)?.count ?? 0), 0);
      const on = commands.some((c) => c['on'] === true);
      if (lone !== 0 && keptInGrave(ctx, lone)) {
        confirmThen(ctx, 'c_grave_good', graveGoodDialog(ctx.readers, ctx.strings, ctx.registry, lone), send);
        return;
      }
      const what = capitalize(this.selectedName(ctx));
      send();
      const said = ctx.strings.get(on ? 'ui.stocks.forbidden_note' : 'ui.stocks.allowed_note', { what, n: units });
      ctx.notice?.(on || graves.length === 0 ? said : `${said} ${ctx.strings.get('ui.barrow.left', { n: graves.length })}`);
    } else if (!commands.some((c) => c['on'] === true)) send();
    else if (isArtifact(ctx.readers.entities, lone)) {
      // 13 § Artifacts: an artifact is asked for by its name and its worth.
      confirmThen(ctx, kind === 'MeltItem' ? 'c_melt_artifact' : 'c_dump_artifact', { artifact: artifactWords(ctx, lone), value: marks(items(ctx)?.value(lone) ?? 0) }, send);
    } else {
      // The confirmation names the units the marks cover and the row's words: "Mark 119 units of plant for dumping?".
      const covered = this.covered(ctx, commands);
      const units = (ids: readonly EntityId[]): number => ids.reduce((sum, id) => sum + (items(ctx)?.get(id)?.count ?? 0), 0);
      if (kind === 'DumpItem') { confirmThen(ctx, 'c_dump_items', { what: this.selectedName(ctx), n: units(covered) }, send); return; }
      // To melt, only what is free: a smelter takes nothing that is owned, carried or built in, so none of it is marked or counted.
      const by = { owned: [] as EntityId[], carried: [] as EntityId[], placed: [] as EntityId[] };
      const free: EntityId[] = [];
      for (const id of covered) {
        const rec = items(ctx)?.get(id);
        if (rec === undefined) continue;
        (rec.carriedBy !== 0 ? by.carried : (rec.flags & ItemFlag.Owned) !== 0 ? by.owned : (rec.flags & ItemFlag.Installed) !== 0 ? by.placed : free).push(id);
      }
      if (free.length === 0) {
        const list = (['owned', 'carried', 'placed'] as const).filter((why) => by[why].length > 0).map((why) => ctx.strings.get(`ui.stocks.no_melt.${why}`, { n: units(by[why]) }));
        ctx.notice?.(ctx.strings.get('ui.stocks.no_melt', { list: list.join(', ') }));
        return;
      }
      const orders = free.length === covered.length ? commands : free.map((itemId) => ({ type: kind, itemId, on: true }));
      confirmThen(ctx, 'c_melt_items', { what: this.selectedName(ctx), n: units(free) }, () => { for (const c of orders) ctx.submit(c); });
    }
  }

  /** The items the commands of {@link flagCommands} mark: the one each names, or all of its type but the artifacts. */
  private covered(ctx: PanelContext, commands: readonly Command[]): EntityId[] {
    return commands.flatMap((c) => typeof c['itemId'] === 'number' ? [c['itemId'] as EntityId]
      : (this.totals(ctx).itemIds.get(Number(c['typeId'])) ?? []).filter((id) => items(ctx)?.get(id)?.art === undefined));
  }

  /** `f` / `d` / `m` on the selected node. */
  flagCommands(ctx: PanelContext, kind: 'ForbidItem' | 'DumpItem' | 'MeltItem'): Command[] {
    const node = this.selectedNode(ctx);
    const it = items(ctx);
    if (node === null || it === null) return [];
    const flag = kind === 'ForbidItem' ? ItemFlag.Forbidden : kind === 'DumpItem' ? ItemFlag.Dump : ItemFlag.Melt;
    if (node.startsWith('item:')) {
      const itemId = Number(node.slice(5));
      const rec = it.get(itemId);
      if (rec === undefined || (kind === 'MeltItem' && !this.isMetal(ctx, rec.material))) return [];
      return [{ type: kind, itemId, on: (rec.flags & flag) === 0 }];
    }
    if (node.startsWith(STACKS_ROW)) {
      // A row of like stacks acts on each of its stacks, turning the mark on unless all carry it.
      const chosen = (this.stackGroups.get(node) ?? []).filter((id) => {
        const rec = it.get(id);
        return rec !== undefined && (kind !== 'MeltItem' || this.isMetal(ctx, rec.material)) && (kind !== 'ForbidItem' || !keptInGrave(ctx, id));
      });
      const on = chosen.some((id) => ((it.get(id)?.flags ?? 0) & flag) === 0);
      return chosen.map((itemId) => ({ type: kind, itemId, on }));
    }
    if (node.startsWith('type:')) {
      const type = Number(node.slice(5));
      return this.typeCommands(ctx, kind, type, flag);
    }
    const types = this.totals(ctx).types.get(node) ?? [];
    const commands = types.filter((type) => categoryUnder(stocksCategory(it.categoryOf(type)), node)).flatMap((type) => this.typeCommands(ctx, kind, type, flag));
    // One key does one thing to a whole category: marked while any of it lacks the mark, else cleared.
    const lacking = commands.some((c) => c['on'] === true);
    return lacking ? commands.map((c) => ({ ...c, on: true })) : commands;
  }

  private isMetal(ctx: PanelContext, material: number): boolean {
    const row = ctx.registry.table<{ id: string; class: string; tags?: readonly string[] }>('materials').byIndex(material);
    return row?.class === 'metal' && row.tags?.includes('fuel') !== true;
  }

  private typeCommands(ctx: PanelContext, kind: 'ForbidItem' | 'DumpItem' | 'MeltItem', type: number, flag: ItemFlag): Command[] {
    const it = items(ctx);
    if (it === null) return [];
    const all = this.totals(ctx).itemIds.get(type) ?? [];
    const ids = all.filter((id) => it.get(id)?.art === undefined);
    // T-1618: a good in its grave does not count for a type's allowance, and 13 leaves it out of the order.
    const chosen = kind === 'MeltItem' ? ids.filter((id) => this.isMetal(ctx, it.get(id)?.material ?? -1))
      : kind === 'ForbidItem' ? ids.filter((id) => !keptInGrave(ctx, id)) : ids;
    if (chosen.length === 0) return [];
    const on = chosen.some((id) => ((it.get(id)?.flags ?? 0) & flag) === 0);
    if (chosen.length === ids.length || kind === 'ForbidItem') return [{ type: kind, typeId: type, on }];
    return chosen.map((itemId) => ({ type: kind, itemId, on }));
  }
}

/**
 * The wealth line, `Wealth 18,450 ☼   (buildings 3,200 ☼)`; when it is wider than the panel, the
 * buildings' part goes to a second row, indented two cells.
 */
export function wealthLines(ctx: PanelContext, width: number): string[] {
  const b = buildings(ctx);
  let built = 0;
  if (b !== null) for (const id of ctx.readers.entities.with(C.Building)) built += b.value(id as EntityId);
  const wealth = ctx.strings.get('ui.stocks.wealth', { wealth: marks(items(ctx)?.wealth() ?? 0) });
  const parts = ctx.strings.get('ui.stocks.wealth_buildings', { buildings: marks(built) });
  const one = `${wealth}   ${parts}`;
  return Array.from(one).length <= width ? [one] : [wealth, `  ${parts}`];
}

export function drawStocksPanel(s: Surface, whole: Rect, panel: StocksPanel, ctx: PanelContext): void {
  // The pick for the depot is of goods alone: it has no tabs.
  const top = panel.depotSelection === 0 ? drawStocksTabs(s, whole, panel.artifacts, ctx) : 0;
  const rect = top === 0 ? whole : { ...whole, row: whole.row + top, rows: whole.rows - top };
  if (top > 0 && panel.artifacts.shown(ctx)) {
    drawArtifactTab(s, rect, panel.artifacts, ctx);
    return;
  }
  const t = s.theme;
  const strings = ctx.strings;
  const { totals } = panel.totals(ctx);
  drawPanelFilter(s, rect.col + 1, rect.row, rect.cols - 2, panel.filter, ctx);
  // Under the tree: the line about the selected row (wrapped, the tree giving up its rows), the usable
  // line (two rows), the wealth (wrapped) and two rows of actions.
  const wealth = wealthLines(ctx, rect.cols - 2);
  const rot = panel.rotLine(ctx);
  const rotRows = rot.text === '' ? [''] : wrapHang(rot.text, rect.cols - 2, 2);
  // 13's available count, beside the stock: what of the row a build or an order can have now, and why not the rest.
  const use = panel.useLine(ctx);
  const useRows = use.text === '' ? [] : wrapHang(use.text, rect.cols - 2, 2);
  const useHigh = Math.max(STOCKS_USE_ROWS, Math.min(useRows.length, STOCKS_USE_ROWS_MAX));
  const height = Math.max(1, rect.rows - 3 - rotRows.length - wealth.length - useHigh);
  const state = panel.filter.value === '' ? panel.tree : { ...panel.tree, expanded: new Set<string>() };
  if (panel.filter.value !== '') {
    // A filter opens the rows down to the rows of like stacks; one of those opens when the player opens it.
    const expand = (nodes: readonly TreeNode[]): void => {
      for (const n of nodes) {
        if (n.children.length === 0 || !panel.opens(n.id)) continue;
        state.expanded.add(n.id);
        expand(n.children);
      }
    };
    expand(panel.visibleForest(ctx));
  }
  // The move-to-depot picker: each row's pick as a box, ■ all, ▪ some, □ none; a click on the box picks it (T-1318).
  const picking = panel.depotSelection !== 0;
  const shown = tree(
    s,
    { col: rect.col + 1, row: rect.row + 1, cols: rect.cols - 2, rows: height },
    panel.visibleForest(ctx),
    state,
    picking ? (node) => panel.depotMark(ctx, node.id) : null,
    {
      // A click puts the cursor on the row and leaves the filter field, so `Space` picks that row (T-1318).
      select: (index) => { panel.tree.selected = index; panel.filter.focused = false; },
      ...(picking ? { toggle: (node: TreeNode) => {
        panel.tree.selected = Math.max(0, panel.visibleRows(ctx).indexOf(node.id));
        panel.filter.focused = false;
        panel.toggleDepot(ctx);
      }, markChecked: true } : {}),
    },
    (n) => {
      const it = items(ctx);
      const v = isStackRow(n.id) || n.id.startsWith('type:') || (panel.filter.value !== '' && panel.isFiltered(n.id))
        ? panel.rowItems(ctx, n.id).reduce((sum, id) => ({ count: sum.count + (it?.get(id)?.count ?? 0), value: sum.value + (it?.value(id) ?? 0) }), { count: 0, value: 0 })
        : totals.get(n.id) ?? { count: 0, value: 0 };
      return [v.count.toLocaleString('en-US'), marks(v.value)];
    },
  );
  panel.tree.selected = state.selected;
  panel.tree.scroll = state.scroll;
  // Graphics mode: each row's picture (its category's, its type's, its stack's) in the blank cell before it.
  if (graphics(s)) listIcons(s, rect.col, rect.row + 1, height, state.scroll, shown.length, (index) => stockIcon(ctx, shown[index]?.node.id ?? ''));
  let row = rect.row + 1 + height;
  for (const line of rotRows) {
    label(s, rect.col + 1, row, line, { fg: rot.alert ? t.alert : t.dim, width: rect.cols - 2 });
    row += 1;
  }
  for (let k = 0; k < useHigh; k += 1) {
    const last = k === useHigh - 1;
    const text = last ? useRows.slice(k).map((part, n) => (n === 0 ? part : part.trim())).join(' ') : useRows[k] ?? '';
    // A longer line ends its last row with `»`, the rest of it in the tooltip.
    label(s, rect.col + 1, row, text, { fg: use.alert ? t.alert : t.dim, width: rect.cols - 2, keys: false });
    row += 1;
  }
  for (const line of wealth) {
    label(s, rect.col + 1, row, line, { fg: t.value, width: rect.cols - 2 });
    row += 1;
  }
  if (panel.depotSelection) {
    const pick = panel.depotUnits(ctx);
    const stays = (['left', 'kept', 'parts'] as const).filter((what) => pick[what] > 0).map((what) => strings.get(`ui.stocks.depot_pick.${what}`, { n: pick[what] }));
    const pickText = stays.length === 0 ? strings.get('ui.stocks.depot_pick', { n: pick.n }) : strings.get('ui.stocks.depot_pick_less', { n: pick.n, list: stays.join(', ') });
    // `Space` marks what the cursor stands on, `Esc` goes back; the goods go to the depot by `t` alone.
    captionButtons(s, rect.col + 1, row, strings.get('ui.stocks.depot_pick_keys'), [() => panel.toggleDepot(ctx), () => { panel.cancelDepot(); ctx.openPanel('depot'); }], { fg: t.key, width: rect.cols - 2 });
    row += 1;
    label(s, rect.col + 1, row, pickText, { fg: t.key, width: rect.cols - 2 });
    // A line cut by the panel's width (`… (12 see»`) is whole in its tooltip.
    if (drawnCols(s, pickText) > rect.cols - 2) s.tooltip({ col: rect.col + 1, row, cols: rect.cols - 2, rows: 1 }, pickText);
    s.hit({ col: rect.col + 1, row, cols: rect.cols - 2, rows: 1 }, () => panel.confirmDepot(ctx));
    return;
  }
  // Forbid and to depot are bare letters, dump and melt stay on `Shift` (D-253); each is clickable.
  let col = rect.col + 1;
  const action = (key: string, kind: 'ForbidItem' | 'DumpItem' | 'MeltItem'): void => {
    const n = label(s, col, row, strings.get(key), { width: rect.col + rect.cols - 1 - col });
    s.hit({ col, row, cols: n, rows: 1 }, () => panel.flag(ctx, kind));
    col += n + 2;
  };
  action('ui.stocks.forbid', 'ForbidItem');
  action('ui.stocks.dump', 'DumpItem');
  row += 1;
  if (row >= rect.row + rect.rows) return;
  col = rect.col + 1;
  action('ui.stocks.melt', 'MeltItem');
  const n = label(s, col, row, strings.get('ui.stocks.to_depot'), { fg: buildings(ctx)?.depots().length ? t.text : t.dim, width: rect.col + rect.cols - 1 - col });
  s.hit({ col, row, cols: n, rows: 1 }, () => {
    const depotId = buildings(ctx)?.depots()[0] ?? 0;
    if (depotId) panel.startDepot(depotId);
    else ctx.notice?.(strings.get('ui.status.no_depot'));
  });
}

/**
 * A Stocks row's picture in graphics mode: a category's (`item-cat:<path>`, a lifted row's 13 path),
 * a type's or a row of like stacks' item, a stack's item in its material's colour.
 */
export function stockIcon(ctx: PanelContext, id: string): IconCell | null {
  const types = ctx.registry.table<{ id: string }>('items');
  if (id.startsWith('item:')) {
    const rec = items(ctx)?.get(Number(id.slice(5)));
    const type = rec === undefined ? undefined : types.byIndex(rec.type)?.id;
    return type === undefined ? null : itemIcon(ctx.registry, type, rec?.material);
  }
  if (id.startsWith('type:') || id.startsWith(STACKS_ROW)) {
    const index = Number((id.startsWith('type:') ? id.slice(5) : id.slice(STACKS_ROW.length)).split(':')[0]);
    const type = types.byIndex(index)?.id;
    return type === undefined ? null : itemIcon(ctx.registry, type);
  }
  if (id === '') return null;
  return categoryIcon(ctx.registry, treeCategory(id));
}
