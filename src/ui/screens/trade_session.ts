/** The paused, two-column exchange of ui-screens/trade-session.md (T-M7-03). */
import { C, ItemFlag, type Item } from '@core/components';
import type { Command } from '@core/commands';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { Civ, EntityId } from '@core/types';
import type { KeyPress } from '@platform/input';
import type { ItemsReader } from '@systems/items';
import type { DwarvesReader } from '@systems/dwarves';
import type { ThreatsReader } from '@systems/threats';
import { MEALS_FULL_PRICE, mealsTired, requiredValue, type TradeReader } from '@systems/trade';
import { noGrassText } from '../pasture';
import { regardNext } from '../regard';
import { clickHit, type CellPointer, type Screen } from '../screen';
import { creatureInCage } from '../full-cages';
import { carriedArtifacts, type CarriedArtifact } from '../raid-lines';
import { Strings } from '../strings';
import type { KeyContext } from '../keymap';
import type { Surface } from '../surface';
import { listText, materialItemName, ownName, qualityWord, reputationFigure, speciesPlural, withArticle, zoneName } from '../messages';
import { hospitalWantsItem } from '../hospital';
import { spareAtDepot } from '../depot-offers';
import { nextSowings, seedShortfalls, seedsIn, type SeedShortfall } from '../farm-seeds';
import { button, captionButtons, clampList, drawnCols, keyCells, label, wrapLabel, type ListState } from '../widgets';
import { drawIcon, itemIcon } from '../panels/building';
import { artifactsAmong, artifactWords } from '../panels/look-bearer';
import { cellPortrait, graphics, rowMark } from '../panels/gfx';

/** Graphics mode: the side of a good's picture, in cells, over its row's two lines (24 › Marks, Icon). */
const GOOD_PICTURE = 2;

export interface TradeSessionHost {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  /** The strings table; the defaults when absent. */
  readonly strings?: Strings;
  submit(command: Command): void;
  /** Apply a queued command while the modal keeps the game paused. */
  commandTick(): void;
  back(): void;
  /** Hide the open session until the player asks for it again (`Esc`); the session stays open. */
  hide?(): void;
  /** `[m]`: hide the session and open the list of goods to send to its depot. */
  moveGoods?(): void;
  /** Ask a confirmation of the `confirmations` table; the answer is the player's. Absent, an offer goes unasked. */
  confirm?(id: string, params: Readonly<Record<string, string | number>>, answer: (yes: boolean) => void): void;
}

export interface TradeTotals {
  take: number;
  give: number;
  required: number;
  shortfall: number;
}

/** Values from the merchant reader are for whole stacks; quantities scale them proportionally. */
export function tradeTotals(
  merchant: readonly { id: EntityId; count: number; price: number }[],
  fortress: readonly { id: EntityId; count: number; value: number }[],
  take: ReadonlyMap<EntityId, number>,
  give: ReadonlyMap<EntityId, number>,
  margin: number,
): TradeTotals {
  const takeValue = merchant.reduce((sum, row) => sum + row.price * (take.get(row.id) ?? 0) / row.count, 0);
  const giveValue = fortress.reduce((sum, row) => sum + row.value * (give.get(row.id) ?? 0) / row.count, 0);
  const required = requiredValue(takeValue, margin);
  return { take: takeValue, give: giveValue, required, shortfall: Math.max(0, Math.ceil(required - giveValue)) };
}

interface GoodsMember { id: EntityId; count: number; value: number }
interface GoodsRow extends GoodsMember { name: string; type: number; material: number; quality: number; key: string; members: readonly GoodsMember[] }

/** One column's goods, valued once: each stack in the reader's order, the display rows, and the row each stack is in. */
interface GoodsColumn { readonly stacks: readonly GoodsRow[]; readonly rows: readonly GoodsRow[]; readonly rowOf: ReadonlyMap<EntityId, GoodsRow> }

const forbidden = (rec: Pick<Item, 'flags'> | undefined): boolean => ((rec?.flags ?? 0) & ItemFlag.Forbidden) !== 0;

/**
 * What stacks that make one row share (`trade-session.md`): item type, material, quality and state
 * (rot stage, wear, an enchantment, a cellar's age), as Stocks merges like stacks, and a name of its own.
 */
function goodsKey(rec: Pick<Item, 'type' | 'material' | 'quality' | 'rotStage' | 'wear' | 'enchant' | 'age' | 'name'>, species = -1): string {
  return `${rec.type}:${rec.material}:${rec.quality}:${rec.rotStage}:${rec.wear}:${rec.enchant?.id ?? ''}.${rec.enchant?.tier ?? ''}:${rec.age ?? 0}:${species}:${rec.name ?? ''}`;
}

/** The seasons' string ids, 0 spring … 3 winter (`ui.season.<id>`). */
const SEASON_IDS = ['spring', 'summer', 'autumn', 'winter'] as const;

interface SpareOfOurs { readonly key: string; readonly units: ReadonlyMap<EntityId, number>; readonly kept: readonly string[] }

/** What `[o]` leaves out, in the order its line names them (`ui.trade.kept.<why>`). */
const KEPT = ['artifacts', 'named', 'food', 'cloth', 'seeds', 'asked', 'disliked'] as const;

/** The quality a row names: every tier of a quality-bearing good but the plain one, as Stocks names them. */
const PLAIN_QUALITY = 1;

export class TradeSessionScreen implements Screen {
  readonly id = 'trade_session' as const;

  translatedKeys(): readonly KeyContext[] { return ['trade_session', 'panel']; }
  captionKeys(): readonly KeyContext[] { return ['trade_session', 'panel']; }
  readonly take = new Map<EntityId, number>();
  readonly give = new Map<EntityId, number>();
  readonly left: ListState = { selected: 0, scroll: 0 };
  readonly right: ListState = { selected: 0, scroll: 0 };
  side: 'merchant' | 'fortress' = 'merchant';
  private last: Surface | null = null;
  /**
   * Both columns as the last draw worked them out, which the keys, the pointer and the totals read until
   * the next draw: valuing a caravan's goods is the dear part of a frame, so a frame does it once.
   */
  private columns: { merchant?: GoodsColumn; fortress?: GoodsColumn } = {};
  private spareMemo: SpareOfOurs | null = null;
  /** The marks of ours came from `[o]`, which one click makes: what they give away for nothing is asked for. */
  private byAll = false;
  private scrub: { id: EntityId; side: 'merchant' | 'fortress'; col: number; quantity: number } | null = null;
  /** §4.2: why the last `Enter` or `[g]` sent nothing, shown on the verdict line until the next change. */
  notice: string | null = null;
  private readonly strings: Strings;

  constructor(private readonly host: TradeSessionHost) {
    this.strings = host.strings ?? new Strings(host.registry);
  }

  private trade(): TradeReader { return this.host.readers.of<TradeReader>('20'); }

  /**
   * The caravan's stay at the depot, as the title says it: "Leaving in 3 days", "Leaving tomorrow"
   * (urgent: the day `CaravanLeaving` warns of), "Leaving today"; "Stays until the danger is over"
   * while raiders or a great beast hold the stay's clock. Null while it is not at the depot.
   */
  private leaving(): { text: string; urgent: boolean } | null {
    const caravan = this.trade().activeCaravan();
    if (caravan === null || caravan.state !== 'atDepot') return null;
    if (caravan.held === true) return { text: this.strings.get('ui.trade.leaving_held'), urgent: false };
    const days = caravan.daysRemaining;
    if (days <= 0) return { text: this.strings.get('ui.trade.leaving_today'), urgent: true };
    if (days === 1) return { text: this.strings.get('ui.trade.leaving_tomorrow'), urgent: true };
    return { text: this.strings.get('ui.trade.leaving_in', { days }), urgent: false };
  }
  private items(): ItemsReader { return this.host.readers.of<ItemsReader>('13'); }
  private civ(): Civ { return this.trade().activeCaravan()?.civ ?? 'hillfolk'; }

  /** A side's goods as the last draw worked them out, or worked out now. */
  private column(side: 'merchant' | 'fortress'): GoodsColumn {
    return this.columns[side] ??= this.workOut(side);
  }

  /** Each stack of a side with its price or valuation, in the reader's order. */
  private rawGoods(side: 'merchant' | 'fortress'): GoodsRow[] {
    const trade = this.trade();
    const items = this.items();
    const civ = this.civ();
    const ids = side === 'merchant' ? trade.merchantItems() : trade.depotItems();
    return ids.flatMap((id) => {
      const rec = items.get(id);
      if (!rec || rec.count <= 0) return [];
      const value = side === 'merchant' ? trade.price(civ, id) : trade.valuation(civ, id);
      // 20 § Party: a packed good is one row with what it holds, grouped only with containers holding the same.
      const inner = items.inContainer(id).flatMap((i) => items.get(i) ?? []);
      // A cage is one row per animal kind it holds (T-1315): "2 pine cages of sheep".
      // One whose creature still has an artifact is a row of its own (T-1631).
      const key = [goodsKey(rec, this.occupantSpecies(id)), ...(side === 'fortress' && forbidden(rec) ? ['forbidden'] : []), ...(this.cagedArtifacts(id).length > 0 ? [`cage:${id}`] : []), ...inner.map((r) => `${goodsKey(r)}x${r.count}`)].join('/');
      return [{ id, count: rec.count, value, name: '', type: rec.type, material: rec.material, quality: rec.quality, key, members: [{ id, count: rec.count, value }] }];
    });
  }

  /** The artifacts that the creature in a cage still has on it. */
  private cagedArtifacts(id: EntityId): CarriedArtifact[] {
    const occupant = creatureInCage(this.host.readers, id);
    return occupant === 0 ? [] : carriedArtifacts(this.strings, this.host.registry, this.host.readers, occupant);
  }

  /** The species index of the animal a cage holds, or -1. */
  private occupantSpecies(id: EntityId): number {
    const occupant = this.items().get(id)?.occupantId ?? 0;
    return occupant === 0 ? -1 : this.host.readers.entities.get(occupant, C.Creature)?.species ?? -1;
  }

  /**
   * A good as its row names it, with its count: with its quality past the plain tier, "6 andesite amulets (fine)"
   * (T-1312); a packed good by its container and what it holds, "pine barrel of 20 ale" (20 § Party);
   * a cage by the animal in it, "1 pine cage of a sheep", "2 pine cages of sheep" (T-1315); a good
   * with a name of its own by it and with no count, "the skull of Hrolf Notchbrow" (T-1501).
   */
  private rowName(id: EntityId, count: number): string {
    const items = this.items();
    const name = (type: number, material: number, n: number, quality: number): string => {
      const plain = materialItemName(
        this.host.registry.table<{ id: string; name: string }>('materials').byIndex(material)?.name ?? '',
        this.host.registry.table<{ id: string; name: string; plural?: string }>('items').byIndex(type) ?? { name: items.def(type)?.name ?? this.strings.get('ui.item.goods') }, n);
      const word = items.def(type)?.quality === true && quality !== PLAIN_QUALITY ? qualityWord(this.strings, quality) : '';
      return word === '' ? plain : this.strings.get('ui.trade.with_quality', { name: plain, quality: word });
    };
    const rec = items.get(id);
    if (rec === undefined) return '';
    const species = this.occupantSpecies(id);
    if (species >= 0) {
      const kind = this.host.registry.table<{ id: string; name: string; plural?: string }>('creatures').byIndex(species);
      const animal = count === 1 ? withArticle(this.strings, (kind?.name ?? '').toLowerCase()) : speciesPlural(kind);
      const kept = this.cagedArtifacts(id).map((a) => a.artifact);
      return `${count} ${this.strings.get(kept.length === 0 ? 'ui.trade.caged' : 'ui.trade.caged_with', { cage: name(rec.type, rec.material, count, PLAIN_QUALITY), animal, artifact: listText(this.strings, kept, 'and') })}`;
    }
    const env = { readers: this.host.readers, registry: this.host.registry, strings: this.strings };
    const counted = (i: EntityId, r: Item, n: number): string => {
      const plain = name(r.type, r.material, n, r.quality);
      return ownName(env, i, plain) ?? `${n} ${plain}`;
    };
    const container = counted(id, rec, count);
    const inner = items.inContainer(id).flatMap((i) => { const r = items.get(i); return r === undefined ? [] : [counted(i, r, r.count)]; });
    return inner.length === 0 ? container : this.strings.get('ui.trade.packed', { container, contents: inner.join(', ') });
  }

  /**
   * Display rows: like stacks merged into one row in the place of its first stack, on both sides; each
   * retains the actual ids and per-item prices used by an offer.
   */
  private workOut(side: 'merchant' | 'fortress'): GoodsColumn {
    const stacks = this.rawGoods(side);
    // A stack that has grown less while the screen was hidden, a cloth of it taken for a wound, is offered as it is now; one that is gone, not at all.
    const chosen = side === 'merchant' ? this.take : this.give;
    for (const { id, count } of stacks) if ((chosen.get(id) ?? 0) > count) chosen.set(id, count);
    const here = new Set(stacks.map((stack) => stack.id));
    for (const id of [...chosen.keys()]) if (!here.has(id) || (side === 'fortress' && forbidden(this.items().get(id)))) chosen.delete(id);
    const groups = new Map<string, GoodsRow & { members: GoodsMember[] }>();
    for (const row of stacks) {
      const group = groups.get(row.key);
      if (group === undefined) groups.set(row.key, { ...row, members: [...row.members] });
      else { group.count += row.count; group.value += row.value; group.members.push(...row.members); }
    }
    // 13 § Artifacts: first in either column.
    const rows = [...groups.values()].map(row => ({ ...row, name: this.rowName(row.id, row.count) }));
    const isArt = (row: GoodsRow): boolean => this.artifactLines(row.id) !== null;
    const rowOf = new Map<EntityId, GoodsRow>();
    for (const row of rows) for (const member of row.members) rowOf.set(member.id, row);
    return { stacks, rows: rows.some(isArt) ? [...rows.filter(isArt), ...rows.filter((row) => !isArt(row))] : rows, rowOf };
  }

  private goods(side: 'merchant' | 'fortress'): readonly GoodsRow[] { return this.column(side).rows; }

  totals(): TradeTotals {
    const merchant = this.column('merchant').stacks;
    const fortress = this.column('fortress').stacks;
    const trade = this.trade();
    // 20 § Meals: each at its full valuation, and then off it what they do not pay for the meals past the first.
    const plain = tradeTotals(merchant.map((r) => ({ ...r, price: r.value })), fortress, this.take, this.give, trade.marginPercent(this.civ()));
    const off = this.mealsOff();
    return off === 0 ? plain : { ...plain, give: plain.give - off, shortfall: Math.max(0, Math.ceil(plain.required - plain.give + off)) };
  }

  /** 20 § Meals: a cooked meal. */
  private isMeal(id: EntityId): boolean {
    return (this.trade() as Partial<TradeReader>).isMeal?.(id) === true;
  }

  /** 20 § Meals: what they take off the marked meals past the first `MEALS_FULL_PRICE` of the visit. */
  private mealsOff(): number {
    const trade = this.trade();
    const meals = [...this.give].flatMap(([id, count]) => {
      const have = count > 0 && this.isMeal(id) ? this.items().get(id)?.count ?? 0 : 0;
      return have > 0 ? [{ unit: trade.valuation(this.civ(), id) / have, count }] : [];
    });
    return meals.length === 0 ? 0 : mealsTired(meals, trade.mealsTaken());
  }

  private selected(): GoodsRow | undefined {
    const side = this.side;
    const state = side === 'merchant' ? this.left : this.right;
    return this.goods(side)[state.selected];
  }

  quantity(side: 'merchant' | 'fortress', id: EntityId): number {
    const row = this.column(side).rowOf.get(id);
    const chosen = side === 'merchant' ? this.take : this.give;
    return row?.members.reduce((sum, member) => sum + (chosen.get(member.id) ?? 0), 0) ?? 0;
  }

  setQuantity(side: 'merchant' | 'fortress', id: EntityId, value: number): void {
    const row = this.column(side).rowOf.get(id);
    if (!row) return;
    this.notice = null;
    // 20 § Old work: an ill-omened artifact is never part of an offer, nor is a good the player has forbidden (§ The session).
    const why = side === 'fortress' ? this.notForSale(row) : null;
    if (value > 0 && why !== null) { this.notice = why; return; }
    const quantity = Math.max(0, Math.min(row.count, Math.round(value)));
    // 08 § Pastures and feeding: a grazer that no pasture of ours feeds starves, said when it is taken.
    if (quantity > 0 && side === 'merchant') this.notice = noGrassText(this.host.readers, this.strings, this.occupantSpecies(id));
    const chosen = side === 'merchant' ? this.take : this.give;
    let remaining = quantity;
    for (const member of row.members) {
      const count = Math.min(remaining, member.count);
      if (count === 0) chosen.delete(member.id);
      else chosen.set(member.id, count);
      remaining -= count;
    }
  }

  /** Why a good of ours is no part of an offer: no merchant takes it (20 § Old work), or it is forbidden; null for one that can be. */
  private notForSale(row: GoodsRow): string | null {
    if (row.members.some((member) => this.trade().refuses(member.id))) return this.strings.get('ui.trade.ill_omened');
    return forbidden(this.items().get(row.id)) ? this.strings.get('ui.trade.forbidden') : null;
  }

  /** Every sentence of an artifact, its quirk's last; null for any other good. */
  private artifactLines(id: EntityId): string | null {
    // 19 § Caged creatures: sold with the creature that has it.
    const caged = this.cagedArtifacts(id);
    if (caged.length > 0) return caged.map((a) => `${a.artifact}. ${a.lines.join(' ')}`).join(' ');
    const parts = this.host.readers.entities.get(id, C.Item)?.art === undefined ? null : this.items().artifactParts(id);
    return parts === null ? null : [...parts.traits, ...(parts.quirk === undefined ? [] : [parts.quirk])].map((part) => part.line).join(' ');
  }

  private change(delta: number): void {
    this.notice = null;
    const row = this.selected();
    if (row) this.setQuantity(this.side, row.id, this.quantity(this.side, row.id) + delta);
  }

  private offer(gift: boolean): void {
    this.notice = null;
    if (gift && this.take.size > 0) { this.notice = this.strings.get('ui.trade.gift_takes_nothing'); return; }
    const give = this.column('fortress').stacks.flatMap((row) => {
      const count = this.give.get(row.id) ?? 0;
      return count > 0 ? [{ itemId: row.id, count }] : [];
    });
    if (give.length === 0) { this.notice = this.strings.get('ui.trade.choose_goods'); return; }
    const take = gift ? [] : this.column('merchant').stacks.flatMap((row) => {
      const count = this.take.get(row.id) ?? 0;
      return count > 0 ? [{ itemId: row.id, count }] : [];
    });
    // 13 § Artifacts: one that would go, sold or given, is asked for by its name first; a "no" changes nothing.
    const words = { readers: this.host.readers, registry: this.host.registry, strings: this.strings };
    const artifacts = artifactsAmong(this.host.readers, give.map((g) => g.itemId)).map((id) => artifactWords(words, id));
    const ask = artifacts.length > 0 ? { id: 'c_trade_artifact', params: { artifact: artifacts.length === 1 ? artifacts[0] as string : listText(this.strings, artifacts, 'and') } } : this.lossAsked();
    if (ask === null || this.host.confirm === undefined) { this.send(give, take); return; }
    this.host.confirm(ask.id, ask.params, (yes) => { if (yes) this.send(give, take); });
  }

  /** 20 § The session, All of ours: the question before goods that `[o]` marked go for nothing, or for much less than they are worth. */
  private lossAsked(): { readonly id: string; readonly params: Readonly<Record<string, string | number>> } | null {
    if (!this.byAll) return null;
    const totals = this.totals();
    if (![...this.take.values()].some((n) => n > 0)) return { id: 'c_gift_all', params: { value: Math.round(totals.give) } };
    const over = this.overpaid(totals);
    return over === 0 ? null : { id: 'c_trade_overpaid', params: { n: over } };
  }

  private send(give: { itemId: EntityId; count: number }[], take: { itemId: EntityId; count: number }[]): void {
    const asked = this.trade().session()?.starSteelAsked === true;
    this.host.submit({ type: 'TradeOffer', give, take });
    this.host.commandTick();
    this.columns = {};
    const session = this.trade().session();
    // 20 § Trading: the merchant's line, once a session, at the first offer that holds star steel.
    if (!asked && session?.starSteelAsked === true) this.notice = this.strings.get('ui.trade.star_steel');
    if (session !== null && session.give.length === 0 && session.take.length === 0) {
      this.take.clear();
      this.give.clear();
      this.byAll = false;
    }
  }

  /** `Esc`: the screen hides and the game runs on; the trader waits at the depot, and `[t]` shows the screen again (20 § The session). */
  private hide(): void {
    this.host.hide?.();
    this.host.back();
  }

  /** `[m]`: the goods to send to the depot; the session waits hidden. */
  private moveGoods(): void { this.host.moveGoods?.(); }

  /** `[x]` done trading: the session ends for this visit and the trader goes back to work. */
  private done(): void {
    this.host.submit({ type: 'TradeCancel' });
    this.host.commandTick();
    this.host.back();
  }

  private switchSide(): void {
    this.side = this.side === 'merchant' ? 'fortress' : 'merchant';
  }

  /** `[a]`: all of the row, or none when all of it is chosen already. */
  private allOrNone(): void {
    const row = this.selected();
    if (row) this.setQuantity(this.side, row.id, this.quantity(this.side, row.id) >= row.count ? 0 : row.count);
  }

  /**
   * What `[o]` marks (20 § The session, All of ours): every good of ours here that may go without a second thought, and why
   * the rest stays out (`ui.trade.kept.<why>`). Kept while the goods are the same: the game stands still behind the screen.
   */
  private spare(): SpareOfOurs {
    const rows = this.goods('fortress');
    const key = `${this.host.readers.calendar.tick}|${rows.flatMap((row) => row.members.map((m) => `${m.id}x${m.count}`)).join(' ')}`;
    if (this.spareMemo?.key === key) return this.spareMemo;
    const trade = this.trade();
    const sowings = nextSowings(this.host);
    const revenant = this.host.readers.has('18') ? this.host.readers.of<ThreatsReader>('18').revenant?.() ?? null : null;
    const kept = new Set<string>();
    const worth = new Map<EntityId, number>();
    for (const row of rows) {
      const inside = row.members.flatMap((m) => this.items().inContainer(m.id));
      // What is forbidden is no part of an offer, and its row says so.
      if (this.notForSale(row) !== null && this.artifactLines(row.id) === null) continue;
      const why = this.artifactLines(row.id) !== null || [row.id, ...inside].some((id) => this.items().get(id)?.art !== undefined) ? 'artifacts'
        : [row.id, ...inside].some((id) => this.items().get(id)?.name !== undefined || id === revenant?.skullId) ? 'named'
        : row.members.some((m) => trade.dislikes(this.civ(), m.id)) ? 'disliked'
        : row.members.some((m) => [...seedsIn(this.host, m.id).keys()].some((material) => sowings.has(material))) ? 'seeds' : null;
      if (why !== null) kept.add(why);
      else for (const m of row.members) worth.set(m.id, m.value);
    }
    const spare = spareAtDepot({ readers: this.host.readers, registry: this.host.registry, strings: this.strings }, [...worth.keys()], (id) => worth.get(id) ?? 0);
    for (const why of spare.kept) kept.add(why);
    return this.spareMemo = { key, units: spare.units, kept: KEPT.filter((why) => kept.has(why)) };
  }

  /** Whether `[o]` would take the marks off again: all it marks is marked. */
  private allOursMarked(): boolean {
    const { units } = this.spare();
    return units.size > 0 && [...units].every(([id, n]) => (this.give.get(id) ?? 0) >= n);
  }

  /** `[o]`: marks all of ours that the hall can spare, and again takes every mark of ours off. */
  private allOurs(): void {
    const clear = this.allOursMarked();
    const { units, kept } = this.spare();
    this.side = 'fortress';
    this.notice = null;
    this.byAll = !clear;
    if (clear) { this.give.clear(); return; }
    for (const [id, n] of units) this.give.set(id, Math.max(n, this.give.get(id) ?? 0));
    const list = kept.map((why) => this.strings.get(`ui.trade.kept.${why}`)).join(', ');
    if (kept.length > 0) this.notice = this.strings.get('ui.trade.kept', { list });
    else if (units.size === 0) this.notice = this.strings.get('ui.trade.choose_goods');
  }

  key(press: KeyPress): boolean {
    const k = press.key;
    if (k === 'Esc' || k === 'Escape') { this.hide(); return true; }
    if (k.toLowerCase() === 'x') { this.done(); return true; }
    if (k === 'Tab') { this.switchSide(); return true; }
    const state = this.side === 'merchant' ? this.left : this.right;
    const rows = this.goods(this.side);
    if (k === 'ArrowUp' || k === '↑') { state.selected = Math.max(0, state.selected - 1); return true; }
    if (k === 'ArrowDown' || k === '↓') { state.selected = Math.min(rows.length - 1, state.selected + 1); return true; }
    if (k === '+' || k === '=') { this.change(press.shift ? 10 : 1); return true; }
    if (k === '-') { this.change(press.shift ? -10 : -1); return true; }
    if (k === 'Home') { const row = this.selected(); if (row) this.setQuantity(this.side, row.id, 0); return true; }
    if (k === 'End') { const row = this.selected(); if (row) this.setQuantity(this.side, row.id, row.count); return true; }
    if (k.toLowerCase() === 'a') { this.allOrNone(); return true; }
    if (k.toLowerCase() === 'o') { this.allOurs(); return true; }
    if (k === 'Enter') { this.offer(false); return true; }
    if (k.toLowerCase() === 'g') { this.offer(true); return true; }
    if (k.toLowerCase() === 'm') { this.moveGoods(); return true; }
    return false;
  }

  draw(surface: Surface): void {
    this.last = surface;
    this.columns = {};
    const t = surface.theme;
    const trade = this.trade();
    const civ = this.civ();
    const width = Math.max(16, Math.floor((surface.cols - 5) / 2));
    const right = width + 4;
    const footer = Math.max(5, surface.rows - 6);
    const visible = Math.max(1, Math.floor((footer - 4) / 2));
    const traderId = trade.session()?.traderId ?? 0;
    const trader = traderId ? this.host.readers.entities.get(traderId, C.Creature)?.name ?? this.strings.get('ui.trade.a_trader') : this.strings.get('ui.trade.a_trader');
    const dwarves = this.host.readers.has('10') ? this.host.readers.of<DwarvesReader>('10') : null;
    const skill = traderId && dwarves !== null ? dwarves.skill(traderId, 'trading') : 0;
    // The Broker is the dwarf who holds the title; one who trades without it is named apart.
    const holder = typeof dwarves?.holder === 'function' ? dwarves.holder('broker') : 0;
    const standIn = traderId !== 0 && holder !== traderId;
    const broker = !standIn ? trader
      : holder !== 0 ? this.host.readers.entities.get(holder, C.Creature)?.name ?? this.strings.get('ui.trade.no_broker') : this.strings.get('ui.trade.no_broker');
    const reputation = reputationFigure(trade.reputation(civ));
    const params = { civ: this.strings.get(`ui.civ.name.${civ}`), broker, trader, skill, reputation };
    // 20 § Caravan stay: the days the caravan stays at the depot close the title (and the compact stats),
    // in the alert colour on its last day.
    const leaving = this.leaving();
    const withLeaving = (text: string): string => leaving === null ? text : this.strings.get('ui.trade.title_leaving', { text, leaving: leaving.text });
    const title = withLeaving(this.strings.get(standIn ? 'ui.trade.title_stand_in' : 'ui.trade.title', params));
    const available = surface.cols - 4;
    let end: number;
    if (Array.from(title).length <= available) {
      label(surface, 2, 1, title, { fg: t.key, width: available });
      end = 2 + Array.from(title).length;
    } else {
      const stats = withLeaving(this.strings.get('ui.trade.title_stats', params));
      const statsCol = surface.cols - 2 - Array.from(stats).length;
      label(surface, 2, 1, this.strings.get(standIn ? 'ui.trade.title_left_stand_in' : 'ui.trade.title_left', params), { fg: t.key, width: statsCol - 3 });
      label(surface, statsCol, 1, stats, { fg: t.key });
      surface.tooltip({ col: 2, row: 1, cols: available, rows: 1 }, title);
      end = statsCol + Array.from(stats).length;
    }
    if (leaving !== null && leaving.urgent) label(surface, end - Array.from(leaving.text).length, 1, leaving.text, { fg: t.alert });
    const heading = (col: number, titleKey: string, valueKey: string, shortKey?: string): void => {
      const name = this.strings.get(titleKey), fullValue = this.strings.get(valueKey);
      const short = shortKey !== undefined && Array.from(name).length + 1 + Array.from(fullValue).length > width;
      const value = short ? this.strings.get(shortKey as string) : fullValue;
      const valueCol = col + width - Array.from(value).length;
      label(surface, col, 3, name, { fg: t.key, width: valueCol - col - 1 });
      label(surface, valueCol, 3, value, { fg: t.key });
      if (short || Array.from(name).length > valueCol - col - 1) {
        surface.tooltip({ col, row: 3, cols: width, rows: 1 }, `${name} ${fullValue}`);
      }
    };
    heading(2, 'ui.trade.heading.merchant', 'ui.trade.heading.price');
    heading(right, 'ui.trade.heading.fortress', 'ui.trade.heading.value', 'ui.trade.heading.value_short');
    // 20 § The session, All of ours: beside our column's name, where it fits.
    if (this.goods('fortress').length > 0) {
      const at = right + Array.from(this.strings.get('ui.trade.heading.fortress')).length + 3;
      const text = this.strings.get(this.allOursMarked() ? 'ui.trade.none_of_ours' : 'ui.trade.all_ours');
      const end = right + width - Array.from(this.strings.get('ui.trade.heading.value')).length;
      if (at + drawnCols(surface, `[o] ${text}`) < end) button(surface, at, 3, 'o', text, () => this.allOurs());
    }
    // Graphics mode: over each column, on the blank row under the title, the faces of who trades there:
    // the caravan's merchants over theirs (the one at the depot first), the fortress's trader over ours.
    if (graphics(surface)) this.drawFaces(surface, right, width, traderId);
    // Goods still being carried to the depot: a line under our column, which keeps a row for it.
    const hauls = trade.depotHauls(trade.session()?.depotId ?? 0);
    const sowings = nextSowings(this.host);
    const requests = trade.requests(civ);
    const revenant = this.host.readers.has('18') ? this.host.readers.of<ThreatsReader>('18').revenant?.() ?? null : null;
    const revenantSkull = revenant?.state === 'unburied' ? revenant.skullId : 0;
    const sides = ['merchant', 'fortress'] as const;
    for (const side of sides) {
      const rows = this.goods(side);
      const state = side === 'merchant' ? this.left : this.right;
      const col = side === 'merchant' ? 2 : right;
      const shown = side === 'fortress' && hauls > 0 ? Math.max(1, Math.floor((footer - 5) / 2)) : visible;
      clampList(state, rows.length, shown);
      if (side === 'fortress' && hauls > 0) {
        const below = 4 + Math.min(shown, rows.length - state.scroll) * 2;
        label(surface, col, below, this.strings.get('ui.trade.more_on_way', { n: hauls }), { fg: t.dim, width });
      } else if (side === 'fortress' && rows.length === 0) {
        // 20 § The session: nothing of ours is there; what to do, and how long there is for it.
        const caravan = trade.activeCaravan();
        const days = caravan?.daysRemaining ?? 0;
        const taken = wrapLabel(surface, col, 4, this.strings.get(caravan?.held === true ? 'ui.trade.nothing_here_held' : days > 1 ? 'ui.trade.nothing_here' : 'ui.trade.nothing_here_last', { days }), { fg: t.dim, width, relabel: ['trade_session', 'panel'] });
        surface.hit({ col, row: 4, cols: width, rows: taken }, () => this.moveGoods());
      }
      for (let i = state.scroll; i < Math.min(rows.length, state.scroll + shown); i += 1) {
        const row = rows[i] as GoodsRow;
        const y = 4 + (i - state.scroll) * 2;
        const selected = state.selected === i && this.side === side;
        // Graphics mode: the good's words start past its two-cell picture, on both lines.
        const words = graphics(surface) ? 1 + GOOD_PICTURE : 2;
        // 13 § Artifacts: its name in gold, chosen or not; dim when no merchant takes it.
        const art = this.artifactLines(row.id);
        const why = side === 'fortress' ? this.notForSale(row) : null;
        const refused = why !== null;
        // 20 § Meals: what the whole row would bring, the meals past the first of them halved.
        const worth = side === 'fortress' && this.isMeal(row.id) ? row.value - mealsTired([{ unit: row.value / row.count, count: row.count }], trade.mealsTaken()) : row.value;
        const nameFg = refused ? t.dim : art !== null ? surface.color('artifact_gold') : selected ? t.key : t.text;
        label(surface, col, y, `${selected ? '▶' : ' '}${' '.repeat(words - 1)}${row.name}`, { fg: nameFg, width: width - 10 });
        // Graphics mode: a good is a row over its two lines, on brass when chosen, ticked while part of
        // the offer; its item's picture two cells square after the mark (24 › Marks, Icon).
        if (graphics(surface)) {
          rowMark(surface, { col, row: y, cols: width, rows: 2 }, selected, this.quantity(side, row.id) > 0);
          const icon = itemIcon(this.host.registry, this.host.registry.table('items').idOf(row.type), row.material);
          if (icon !== null) drawIcon(surface, col + 1, y, icon, GOOD_PICTURE);
        }
        label(surface, col + width - 9, y, (refused ? '-' : String(Math.round(worth))).padStart(9), { fg: refused ? t.dim : t.value, width: 9, keys: false });
        surface.hit({ col, row: y, cols: width, rows: 1 }, () => { this.side = side; state.selected = i; });
        if (why !== null) {
          label(surface, col + words, y + 1, why, { fg: t.bad, width: width - words, keys: false });
          surface.tooltip({ col: col + words, row: y + 1, cols: width - words, rows: 1 }, art === null ? why : `${why} ${art}`);
          surface.hit({ col, row: y + 1, cols: width, rows: 1 }, () => { this.side = side; state.selected = i; });
          continue;
        }
        const q = this.quantity(side, row.id);
        // The buttons are measured on the caption as drawn: a rebound `-` or `+` has another name.
        const caption = `[-] ${q} [+]`;
        const captionOptions = { fg: t.text, width: width - words };
        const drawn = label(surface, col + words, y + 1, caption, captionOptions);
        // 20 § The scarcity price: a merchant good the site lacks says so beside its quantity.
        const scarce = side === 'merchant' && row.members.some((member) => this.trade().isScarce(member.id));
        // 17 § Player-facing behavior: cloth or bandages while the hospitals hold fewer dressings than they want.
        // The mark goes by the item type, so one stack answers for the row.
        const wanted = side === 'merchant' && hospitalWantsItem(this.host, row.id);
        // 03 § Blasting, blasting oil: the merchants say what a cask does, ahead of any other mark.
        const oil = side === 'merchant' && this.host.registry.table<{ id: string; tags?: readonly string[] }>('items').byIndex(row.type)?.tags?.includes('oil') === true;
        // 20 § The session: a good of ours they take offence at (wood to the Wildwood) says so before it is marked (T-1311).
        const disliked = side === 'fortress' && row.members.some((member) => trade.dislikes(civ, member.id));
        // 20 § The session: seeds of ours that a farm plot is set to sow.
        const sown = side === 'fortress' && !disliked && row.members.some((member) => [...seedsIn(this.host, member.id).keys()].some((m) => sowings.has(m)));
        // 18 § The revenant: selling his skull ends his risings, a choice the player is told of before it is marked.
        const ends = side === 'fortress' && revenantSkull !== 0 && row.members.some((member) => member.id === revenantSkull || this.items().inContainer(member.id).includes(revenantSkull));
        // 20 § Meals: how many of them they pay in full, before any is marked.
        const fed = side === 'fortress' && this.isMeal(row.id) ? Math.max(0, MEALS_FULL_PRICE - trade.mealsTaken()) : null;
        // 20 § The session: a good of theirs that we asked their people for (T-1665).
        // An animal is asked for by its species, and comes in a cage.
        const species = side === 'merchant' ? this.occupantSpecies(row.id) : -1;
        const beast = species < 0 ? undefined : this.host.registry.table('creatures').idOf(species);
        const asked = side === 'merchant' && requests.some((r) => (beast !== undefined && r.itemType === beast) || r.itemType === this.host.registry.table('items').idOf(row.type) &&
          (r.material === undefined || r.material === this.host.registry.table('materials').idOf(row.material)));
        const mark = ends ? 'ui.trade.ends_risings' : oil ? 'ui.trade.blasting_oil' : asked ? (row.count === 1 ? 'ui.trade.asked.one' : 'ui.trade.asked.many') : disliked ? 'ui.trade.dislikes_wood' : fed !== null ? (fed > 0 ? 'ui.trade.meals_full' : 'ui.trade.meals_half') : sown ? 'ui.trade.farm_sows' : scarce && wanted ? 'ui.trade.scarce_hospital' : wanted ? 'ui.trade.hospital_wants' : scarce ? 'ui.trade.scarce' : null;
        const scarceCol = col + words + drawn + 2;
        // 13 § Artifacts: what it does stands where a good's note would, but for a warning of ours.
        if (art !== null && !ends && !disliked) {
          const room = col + width - scarceCol;
          const line = side === 'merchant' ? this.strings.get('ui.trade.old_work', { lines: art }) : art;
          label(surface, scarceCol, y + 1, line, { fg: surface.color('artifact_gold'), width: room, keys: false });
          surface.tooltip({ col: scarceCol, row: y + 1, cols: room, rows: 1 }, scarce ? `${line} (${this.strings.get('ui.trade.scarce')})` : line);
        } else if (mark !== null && scarceCol < col + width - 1) {
          label(surface, scarceCol, y + 1, this.strings.get(mark, { n: fed ?? 0 }), { fg: t.alert, width: col + width - 1 - scarceCol });
          if (oil || ends || fed !== null) surface.tooltip({ col: scarceCol, row: y + 1, cols: col + width - 1 - scarceCol, rows: 1 }, this.strings.get(mark, { n: fed ?? 0 }));
        }
        // Its row is the chosen one from then on, for the keys and for a click on `[a] all`.
        const focus = (): void => { this.side = side; state.selected = i; };
        const cells = keyCells(surface, caption, captionOptions);
        const minus = cells.find((c) => c.key === '-');
        const plus = cells.find((c) => c.key === '+');
        if (minus !== undefined) surface.step({ col: col + words + minus.from, row: y + 1, cols: minus.cols, rows: 1 }, `${side}:${row.id}:down`, () => { focus(); this.setQuantity(side, row.id, q - 1); });
        if (plus !== undefined) surface.step({ col: col + words + plus.from, row: y + 1, cols: plus.cols, rows: 1 }, `${side}:${row.id}:up`, () => { focus(); this.setQuantity(side, row.id, q + 1); });
        if (minus !== undefined) {
          const digits = col + words + minus.from + minus.cols + 1;
          surface.hit({ col: digits, row: y + 1, cols: Math.max(1, String(q).length), rows: 1 }, () => {
            this.side = side; state.selected = i; this.scrub = { id: row.id, side, col: digits, quantity: q };
          });
        }
      }
    }
    const totals = this.totals();
    const totalsParams = { take: Math.round(totals.take), give: Math.round(totals.give), margin: Math.round(trade.marginPercent(civ)), required: totals.required };
    const fullTotals = this.strings.get('ui.trade.totals', totalsParams);
    const totalsText = Array.from(fullTotals).length <= available ? fullTotals : this.strings.get('ui.trade.totals_short', totalsParams);
    label(surface, 2, footer, totalsText, { fg: t.value, width: available });
    if (totalsText !== fullTotals) surface.tooltip({ col: 2, row: footer, cols: available, rows: 1 }, fullTotals);
    if (this.notice !== null) surface.text(2, footer + 1, this.notice, t.alert);
    else {
      const verdict = this.verdict(totals);
      // 20 § The session: a wooden good marked for the Wildwood is disliked before the offer is made (T-1311).
      const wooden = [...this.give].some(([id, count]) => count > 0 && trade.dislikes(civ, id));
      const text = wooden ? `${this.strings.get('ui.trade.verdict.wooden')} ${verdict.text}` : verdict.text;
      // 20 § Meals: they say so as soon as more are marked than they pay in full.
      const said = this.mealsOff() > 0 ? `${this.strings.get('ui.trade.verdict.meals')} ${text}` : text;
      surface.text(2, footer + 1, said, wooden || verdict.tone === 'bad' ? t.bad : verdict.tone === 'dim' ? t.dim : t.good);
    }
    // 20 § Reputation effects: what the offer adds to their regard, what raises it and what the next band opens (T-1549).
    const regard = this.regardLine(totals);
    label(surface, 2, footer + 2, regard, { fg: t.dim, width: available, keys: false });
    if (Array.from(regard).length > available) surface.tooltip({ col: 2, row: footer + 2, cols: available, rows: 1 }, regard);
    // 20 § The session: under that, the seeds it would leave short of a farm plot's next sowing; the keys go a row down.
    const seeds = this.seedLine();
    if (seeds !== null) {
      const fits = drawnCols(surface, seeds) <= available;
      label(surface, 2, footer + 3, seeds, { fg: t.alert, width: available });
      if (!fits) surface.tooltip({ col: 2, row: footer + 3, cols: available, rows: 1 }, seeds);
    }
    const keysRow = footer + (seeds === null ? 3 : 4);
    // The keys line: a click on a key or its word does what the key does; in graphics mode each key is a cap (glyph mode keeps its dim line).
    const wide = this.strings.get('ui.trade.keys_wide');
    const keysText = drawnCols(surface, wide) <= surface.cols - 3 ? wide : this.strings.get('ui.trade.keys');
    const keysOptions = { fg: t.dim, keys: graphics(surface), relabel: ['trade_session', 'panel'] as KeyContext[] };
    const byKey: Readonly<Record<string, () => void>> = {
      Tab: () => this.switchSide(),
      '+': () => this.change(1),
      '-': () => this.change(-1),
      a: () => this.allOrNone(),
      Enter: () => this.offer(false),
      g: () => this.offer(true),
      x: () => this.done(),
      Esc: () => this.hide(),
    };
    // On a grid too narrow for it (the large-text grid) the line wraps onto the row under it, whole keys to a row.
    const lines = [keysText];
    if (drawnCols(surface, keysText) > surface.cols - 3) {
      lines.length = 0;
      for (const entry of keysText.split(/ (?=\[[^\]]+\] )/)) {
        const last = lines[lines.length - 1];
        if (last !== undefined && (lines.length > 1 || drawnCols(surface, `${last} ${entry}`) <= surface.cols - 3)) lines[lines.length - 1] = `${last} ${entry}`;
        else lines.push(entry);
      }
    }
    lines.forEach((line, k) => captionButtons(surface, 2, keysRow + k, line, keyCells(surface, line, keysOptions).map((c) => byKey[c.key] ?? null), keysOptions));
  }

  /**
   * The line on their regard: what the marked offer adds to it ("This trade: +9."), what
   * raises it and what the next band opens (20 § Reputation effects).
   */
  regardLine(totals: TradeTotals = this.totals()): string {
    const trade = this.trade();
    const taking = [...this.take.values()].some((n) => n > 0);
    const giving = [...this.give.values()].some((n) => n > 0);
    const kind = taking ? 'trade' : 'gift';
    const gain = taking ? trade.tradeRegard(totals.take) : trade.giftRegard(totals.give);
    const adds = !taking && !giving ? '' : gain > 0 ? this.strings.get(`ui.trade.regard.${kind}`, { n: gain }) : this.strings.get(`ui.trade.regard.${kind}_none`);
    return [adds, regardNext(this.strings, this.civ(), trade.reputation(this.civ()))].filter((text) => text !== '').join(' ');
  }

  /** The seeds the marked offer would leave short of their next sowing (20 § The session). */
  seedShortfalls(): SeedShortfall[] {
    return seedShortfalls(this.host, this.give, this.take);
  }

  /**
   * The line under the offer while it would leave a species' seeds short of a farm plot's next sowing:
   * "Leaves 0 turnip seeds: Farm plot #1 sows 10 in Spring." Null when it leaves enough.
   */
  seedLine(): string | null {
    const short = this.seedShortfalls();
    if (short.length === 0) return null;
    return short.map(({ sowing, left }) => {
      const params = {
        left, species: sowing.plant.name, need: sowing.need, n: sowing.plots.length,
        plot: zoneName({ readers: this.host.readers, strings: this.strings }, sowing.plots[0] ?? 0),
        season: this.strings.get(`ui.season.${SEASON_IDS[sowing.season] ?? 'spring'}`),
      };
      return this.strings.get(sowing.plots.length === 1 ? 'ui.trade.seeds_short' : 'ui.trade.seeds_short_plots', params);
    }).join('  ');
  }

  /**
   * The merchant's line for the marked goods (T-1316): nothing marked asks for goods; our side alone is
   * a gift; short says how much to add; enough says fair, or by how much it overpays when a marked
   * good of ours could be left out and the offer would still be enough.
   */
  verdict(totals: TradeTotals = this.totals()): { text: string; tone: 'good' | 'bad' | 'dim' } {
    const taking = [...this.take.values()].some((n) => n > 0);
    const giving = [...this.give.values()].some((n) => n > 0);
    if (!taking && !giving) return { text: this.strings.get('ui.trade.verdict.empty'), tone: 'dim' };
    if (!taking) return { text: this.strings.get('ui.trade.verdict.gift', { n: Math.round(totals.give) }), tone: 'good' };
    if (totals.shortfall > 0) return { text: this.strings.get('ui.trade.verdict.short', { n: totals.shortfall }), tone: 'bad' };
    const over = this.overpaid(totals);
    if (over > 0) return { text: this.strings.get('ui.trade.verdict.overpaid', { n: over }), tone: 'good' };
    return { text: this.strings.get('ui.trade.verdict.fair'), tone: 'good' };
  }

  /** How much more than they ask an offer that is enough gives, while some of our goods could stay; else 0. */
  private overpaid(totals: TradeTotals): number {
    const over = totals.give - totals.required;
    if (totals.shortfall > 0 || over < 1) return 0;
    const cheapest = Math.min(...this.goods('fortress').filter((row) => this.quantity('fortress', row.id) > 0).map((row) => row.value / row.count));
    return cheapest <= over ? Math.floor(over) : 0;
  }

  /**
   * The traders' portraits on the row over the columns (graphics mode): the caravan's merchants over
   * the merchant's column, the session's merchant first, a blank between, as many as the column holds;
   * the fortress's trader over ours. Each one's name is its tooltip.
   */
  private drawFaces(surface: Surface, right: number, width: number, traderId: EntityId): void {
    const entities = this.host.readers.entities;
    const merchantId = this.trade().session()?.merchantId ?? 0;
    const merchants = entities.with(C.Merchant, C.Creature).slice().sort((a, b) => (a === merchantId ? -1 : b === merchantId ? 1 : a - b));
    const ctx = { readers: this.host.readers, registry: this.host.registry };
    merchants.slice(0, Math.max(0, Math.floor((width + 1) / 2))).forEach((id, k) => {
      cellPortrait(surface, ctx, 2 + 2 * k, 2, id, entities.get(id, C.Creature)?.name ?? '');
    });
    if (traderId !== 0) cellPortrait(surface, ctx, right, 2, traderId, entities.get(traderId, C.Creature)?.name ?? '');
  }

  pointerDown(p: CellPointer): void { clickHit(this.last, p); }
  pointerMove(p: CellPointer): void {
    const scrub = this.scrub;
    if (scrub) this.setQuantity(scrub.side, scrub.id, scrub.quantity + p.col - scrub.col);
  }
  pointerUp(): void { this.scrub = null; }
}
