/**
 * The `forage` hook: `02-systems/08-animals-and-domestication.md` § Habits, forage.
 *
 * ```
 * start(id):  awake, unafraid and rested since its last act, at most once in FORAGE_LOOK_TICKS: the
 *             nearest target of the first class of its habit that has one it can reach
 * think(id):  go to it; work there; do the act: eat a unit, strip a body, or take the thing up and
 *             carry it to its nest or off the map, after which it comes back
 * abandon:    anything that takes it out of the state (flight, a fight) drops what it carries where it is
 * ```
 *
 * A look reads the lists 13 and 14 keep (a type's items, the loose items by value, the doors), never the map.
 * An artifact, a merchant's goods, a thing in a container and a thing someone has claimed are not taken.
 */

import { C, ItemFlag, type Wild } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ForagingReader } from '@systems/foraging';
import { FISH_ITEM, FISH_MATERIAL } from '@systems/foraging/constants';
import type { CombatReader } from '@systems/combat';
import type { ItemsReader } from '@systems/items';
import { edgeTile, isDwarf, isEdgeTile, isRestTime, movementClassOf, packOf, tileOf, type BrainHost } from './brain';
import { BEAST_ALERT_TICKS, BEAST_ALERTS_SEASON, BEAST_NEAR_LEVELS, BEAST_NEAR_RADIUS, BEAST_NOTE_DAYS, FORAGE_LOOK_TICKS, FORAGE_MAX_TICKS, FORAGE_TRIES, NEST_RADIUS, SCATTER_TRIES, SMELL_EAT_RADIUS } from './constants';
import type { ForageTarget, Habit } from './habits';

interface ItemRowLike { readonly id: string; readonly category: string; readonly weight: string }

export interface ForageDeps {
  readonly registry: Registry;
  /** The eggs waiting in nest boxes, which are the hen's (§ Products). */
  isEgg(item: EntityId): boolean;
  /** A hoard laid in a tree, for the day it is felled. */
  hoard(tree: TileIndex, item: EntityId): void;
  /** The things that lie in a nest tree now. */
  hoarded(tree: TileIndex): number;
  /** A new nest: one in so many holds a trinket that was never the hall's. */
  newNest(ctx: TickContext, tree: TileIndex, oneIn: number): void;
  /** `HabitActed`'s bookkeeping: whether this is the day's first of the species. */
  firstToday(species: number, tick: number): boolean;
  /** Where a tame one that `brings` takes its catch: a tile of the hall; -1 for none. */
  homeTile(): TileIndex;
}

/** What a forager may set out for: an item, or a building for `metal_door`. */
interface Candidate { readonly id: EntityId; readonly tile: TileIndex }

/** A beast in one of these is let be and at large, so a dwarf near it is in danger: not one that fights, flees or leaves. */
const WATCHED_STATES: readonly Wild['state'][] = ['idle', 'wander', 'sleep', 'forage', 'hunt', 'eat'];

/** The season a tick is in, counted from the first. */
function seasonNumber(tick: number): number {
  return Math.floor(tick / (DAYS_PER_SEASON * TICKS_PER_DAY));
}

export class Foraging {
  private readonly deps: ForageDeps;
  /** The item types of each class, by registry index, worked out once. */
  private readonly types = new Map<ForageTarget, readonly number[]>();
  private looseMemo: { tick: number; items: readonly Candidate[] } = { tick: -1, items: [] };

  constructor(deps: ForageDeps) {
    this.deps = deps;
  }

  private typesOf(target: ForageTarget): readonly number[] {
    const known = this.types.get(target);
    if (known !== undefined) return known;
    const table = this.deps.registry.table<ItemRowLike>('items');
    const wanted = (row: ItemRowLike): boolean => {
      const c = row.category;
      switch (target) {
        case 'food':
        case 'loose_food': return c.startsWith('food/') && c !== 'food/salt' && c !== 'food/wax' && c !== 'food/tallow';
        case 'meat': return c.startsWith('food/meat');
        case 'body': return c === 'refuse/corpse';
        case 'refuse': return c === 'refuse/skeleton' || c === 'refuse/rotten' || c === 'textile/bone' || c === 'textile/skull';
        case 'metal_bar': return c === 'bar/metal';
        case 'shiny': return row.weight === 'light' && (c.startsWith('craft/') || c.startsWith('stone/gem'));
        case 'goods':
        case 'fish':
        case 'smell':
        case 'metal_door': return false;
      }
    };
    const out: number[] = [];
    for (const id of table.ids()) {
      const row = table.byId(id);
      if (row !== undefined && wanted(row)) out.push(table.index(id));
    }
    this.types.set(target, out);
    return out;
  }

  /** The food that lies indoors in no container and on no table (13 § Containers in play), with its tiles: once a tick for the tick's own callers; a reader, which gives no tick, keeps nothing. */
  looseFood(host: BrainHost, tick?: number): readonly Candidate[] {
    if (this.looseMemo.tick === tick) return this.looseMemo.items;
    const items = this.items(host);
    const out: Candidate[] = [];
    if (items !== null) {
      const buildings = this.buildings(host);
      const tables = new Set<TileIndex>();
      for (const id of buildings?.byTag('eat_at') ?? []) for (const t of buildings?.get(id)?.footprint ?? []) tables.add(t);
      for (const id of items.ofTypes(this.typesOf('loose_food'))) {
        const tile = this.lies(host, items, id);
        if (tile < 0 || host.map.hasFlag(tile, TileFlag.Outdoor) || tables.has(tile) || this.deps.isEgg(id)) continue;
        out.push({ id, tile });
      }
    }
    if (tick !== undefined) this.looseMemo = { tick, items: out };
    return out;
  }

  /** Units of loose food (§ Vermin, the stock). */
  looseUnits(host: BrainHost, tick?: number): number {
    let n = 0;
    for (const c of this.looseFood(host, tick)) n += host.entities.get(c.id, C.Item)?.count ?? 0;
    return n;
  }

  private items(host: BrainHost): ItemsReader | null {
    return host.readers.has('13') ? host.readers.of<ItemsReader>('13') : null;
  }

  private buildings(host: BrainHost): BuildingsReader | null {
    return host.readers.has('14') ? host.readers.of<BuildingsReader>('14') : null;
  }

  /** The tile an item lies on when a forager may take it; -1 for one that is held, claimed, sold, set or named. */
  private lies(host: BrainHost, items: ItemsReader, id: EntityId): TileIndex {
    const it = host.entities.get(id, C.Item);
    if (it === undefined || it.containerId !== 0 || it.carriedBy !== 0 || it.reservedBy !== 0 || it.art !== undefined) return -1;
    if ((it.flags & (ItemFlag.Merchant | ItemFlag.AtDepot | ItemFlag.Installed)) !== 0) return -1;
    return items.tileOf(id);
  }

  /** Everything of a class a forager might want, in no order. */
  private candidates(host: BrainHost, habit: Habit, target: ForageTarget, tick: number, at: TileIndex): readonly Candidate[] {
    if (target === 'loose_food') return this.looseFood(host, tick);
    if (target === 'fish') return this.banks(host, at, habit.params.reach ?? 0);
    if (target === 'smell') return this.smells(host);
    const items = this.items(host);
    if (items === null) return [];
    const outdoor = (tile: TileIndex): boolean => host.map.hasFlag(tile, TileFlag.Outdoor);
    const materials = this.deps.registry.table<{ id: string }>('materials');
    const metals = new Set((habit.params.metals ?? []).filter((m) => materials.has(m)).map((m) => materials.index(m)));
    const out: Candidate[] = [];
    if (target === 'metal_door') {
      const buildings = this.buildings(host);
      for (const tag of ['door', 'hatch']) for (const id of buildings?.byTag(tag) ?? []) {
        const b = buildings?.get(id);
        if (b?.state === 'built' && metals.has(b.material)) out.push({ id, tile: b.origin });
      }
      return out;
    }
    if (target === 'shiny' || target === 'goods') {
      const worth = habit.params.worth ?? 0;
      const table = this.deps.registry.table<ItemRowLike>('items');
      const bright = target === 'shiny' ? new Set(this.typesOf('shiny')) : null;
      // Dearest first, so the look ends at the first that is worth too little.
      for (const id of items.bestUnattendedItems()) {
        if (items.value(id) < worth) break;
        const it = host.entities.get(id, C.Item);
        if (it === undefined || items.value(id) < worth * it.count || table.byIndex(it.type)?.weight !== 'light' || bright?.has(it.type) === false) continue;
        const tile = this.lies(host, items, id);
        if (tile >= 0 && (target === 'goods' || outdoor(tile))) out.push({ id, tile });
      }
      return out;
    }
    for (const id of items.ofTypes(this.typesOf(target))) {
      const it = host.entities.get(id, C.Item);
      if (it === undefined || (target === 'metal_bar' && !metals.has(it.material))) continue;
      const tile = this.lies(host, items, id);
      if (tile < 0 || (target !== 'metal_bar' && target !== 'food' && !outdoor(tile)) || this.deps.isEgg(id)) continue;
      const corpse = host.entities.get(id, C.Corpse);
      // A dwarf's bones are left for its grave; its fresh body is not.
      if (target === 'body' ? corpse === undefined : corpse !== undefined && corpse.dwarfName !== null) continue;
      out.push({ id, tile });
    }
    return out;
  }

  private waters(host: BrainHost): ForagingReader | null {
    return host.readers.has('09') ? host.readers.of<ForagingReader>('09') : null;
  }

  /** The banks within reach of water with a fish left in it (09 § Fishing), one of each body: the nearest. */
  private banks(host: BrainHost, at: TileIndex, reach: number): readonly Candidate[] {
    const waters = this.waters(host);
    const { map } = host;
    if (waters === null) return [];
    const cls = 'amphibious';
    for (let r = 0; r <= reach; r += 1) {
      const ring: Candidate[] = [];
      for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += Math.abs(dy) === r || r === 0 ? 1 : 2 * r) {
        const x = map.xOf(at) + dx;
        const y = map.yOf(at) + dy;
        if (x < 0 || y < 0 || x >= map.w || y >= map.h) continue;
        const z = map.columnSurfaceZ(x, y);
        const tile = z < 0 ? -1 : map.index(x, y, z);
        if (tile < 0 || map.fluidLevelAt(tile) > 0 || !waters.canFishAt(tile) || this.fishAt(waters, tile) < 1) continue;
        if (tile === at || host.readers.pathing.reachable(at, tile, cls)) ring.push({ id: 0, tile });
      }
      if (ring.length > 0) return ring;
    }
    return [];
  }

  /** The fish left in the water a bank tile fishes. */
  private fishAt(waters: ForagingReader, bank: TileIndex): number {
    // The bodies are counted at the first question of the day; `bankBody` alone never counts them.
    waters.waterBodyAt(bank);
    return waters.bankBody(bank)?.fishPool ?? 0;
  }

  /** The strongest smell there is: every smokehouse, else every butcher's shop with a body in it, else everything dead or rotten that lies about. */
  private smells(host: BrainHost): readonly Candidate[] {
    const buildings = this.buildings(host);
    const items = this.items(host);
    if (buildings === null || items === null) return [];
    const built = (type: string): Candidate[] => buildings.byType(type).filter((id) => buildings.get(id)?.state === 'built').map((id) => ({ id, tile: buildings.get(id)?.origin ?? -1 }));
    const smoke = built('smokehouse');
    if (smoke.length > 0) return smoke;
    const lie = [...this.typesOf('body'), ...this.typesOf('refuse')].flatMap((t) => items.ofTypes([t])).map((id) => ({ id, tile: this.lies(host, items, id) }))
      .filter((c) => c.tile >= 0 && this.reeks(host, c.id));
    const bodies = new Set(lie.map((c) => c.tile));
    const shops = built('butcher').filter((s) => (buildings.get(s.id)?.footprint ?? []).some((t) => bodies.has(t)));
    return shops.length > 0 ? shops : lie;
  }

  /** A body, or what has gone bad: bones have no smell. */
  private reeks(host: BrainHost, id: EntityId): boolean {
    const it = host.entities.get(id, C.Item);
    const category = it === undefined ? undefined : this.deps.registry.table<ItemRowLike>('items').byIndex(it.type)?.category;
    return category === 'refuse/corpse' || category === 'refuse/rotten';
  }

  /** The nearest target of the first class that has one it can reach. */
  private find(host: BrainHost, habit: Habit, id: EntityId, at: TileIndex, tick: number): { kind: ForageTarget; id: EntityId; tile: TileIndex } | null {
    const map = host.map;
    const cls = movementClassOf(host, id);
    const near = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - map.xOf(at)), Math.abs(map.yOf(t) - map.yOf(at))) + Math.abs(map.zOf(t) - map.zOf(at));
    const claimed = new Set<EntityId>();
    for (const other of host.entities.with(C.Wild)) {
      const f = other === id ? undefined : host.entities.get(other, C.Wild)?.forage;
      // Two rats may eat from one heap; a body or a door is one animal's.
      if (f !== undefined && !['loose_food', 'food', 'fish', 'smell'].includes(f.target)) claimed.add(f.id);
    }
    for (const kind of habit.params.target ?? []) {
      const reach = habit.params.reach ?? Number.MAX_SAFE_INTEGER;
      const list = this.candidates(host, habit, kind, tick, at).filter((c) => !claimed.has(c.id)).map((c) => ({ ...c, d: near(c.tile) })).filter((c) => c.d <= reach);
      list.sort((a, b) => a.d - b.d || a.id - b.id);
      for (const c of list.slice(0, FORAGE_TRIES)) {
        const stand = kind === 'metal_door' || (kind === 'smell' && !host.readers.pathing.passable(c.tile, cls)) ? this.beside(host, at, c.tile, cls) : c.tile;
        if (stand >= 0 && (stand === at || host.readers.pathing.reachable(at, stand, cls))) return { kind, id: c.id, tile: stand };
      }
    }
    return null;
  }

  /** The nearest tile beside `tile` the animal can come to; -1 for none. */
  private beside(host: BrainHost, at: TileIndex, tile: TileIndex, cls: ReturnType<typeof movementClassOf>): TileIndex {
    let best = -1;
    let bestD = Number.MAX_SAFE_INTEGER;
    for (const t of host.map.neighbors8(tile)) {
      if (!host.readers.pathing.passable(t, cls) || (t !== at && !host.readers.pathing.reachable(at, t, cls))) continue;
      const d = Math.max(Math.abs(host.map.xOf(t) - host.map.xOf(at)), Math.abs(host.map.yOf(t) - host.map.yOf(at)));
      if (d < bestD) { best = t; bestD = d; }
    }
    return best;
  }

  /** Called of an animal at rest from fear and fights: true when it has set out for something. */
  start(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): boolean {
    const species = host.entities.get(id, C.Creature)?.species ?? 0;
    const habit = host.facts.habitOf(species);
    if (habit === undefined || !habit.hooks.includes('forage') || ctx.tick < (w.forageAt ?? 0)) return false;
    if (isRestTime(host, species) && !host.facts.isVermin(species)) return false;
    const at = tileOf(host, id);
    if (at < 0) return false;
    w.forageAt = ctx.tick + FORAGE_LOOK_TICKS;
    // Its nest is full: it is content until the tree is felled or the things are gone.
    const { fill } = habit.params;
    if (fill !== undefined && w.nest !== undefined && host.map.kindAt(w.nest) === TileKind.Tree && this.deps.hoarded(w.nest) >= fill) return false;
    const found = this.find(host, habit, id, at, ctx.tick);
    if (found === null) return false;
    w.state = 'forage';
    w.stateUntil = ctx.tick + FORAGE_MAX_TICKS;
    w.forage = { target: found.kind, id: found.id, to: found.tile };
    if (found.kind === 'smell') this.tellSmell(host, ctx, id, w, habit, species, found.id, found.tile);
    host.movement?.stopWalking(id);
    this.walk(host, ctx, id, found.tile);
    return true;
  }

  /** What it smells, told as it sets out: the player has the walk to put it away. An alert the first time, for each beast; then a note now and again. */
  private tellSmell(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild, habit: Habit, species: number, source: EntityId, tile: TileIndex): void {
    const corpse = host.entities.get(source, C.Corpse);
    const smell = this.buildings(host)?.get(source) !== undefined ? this.buildings(host)?.byType('smokehouse').includes(source) === true ? 'smokehouse' : 'butcher' : corpse === undefined ? 'refuse' : 'body';
    const first = w.warned === undefined;
    const told = first ? 'smell' : this.noteDue(w, ctx.tick) ? 'smell_again' : 'none';
    if (told !== 'none') this.spoken(host, id, w, ctx.tick, first);
    ctx.emit({ type: 'HabitActed', id, species: host.facts.idOf(species), habit: habit.id, act: 'smell', count: 1, tile, smell, told });
  }

  /** § What is said of a beast: whether a note of it is due, once it has had its alert. */
  private noteDue(w: Wild, tick: number): boolean {
    return w.warned === undefined || tick >= w.warned.at + BEAST_NOTE_DAYS * TICKS_PER_DAY;
  }

  /** The alerts it has had this season; the line of its coming is one. */
  private alertsOf(w: Wild, tick: number): number {
    const season = seasonNumber(tick);
    return w.warned?.season === season ? w.warned.alerts : seasonNumber(w.arrivedTick) === season ? 1 : 0;
  }

  /** The log has spoken of the beast, and so of the whole pack it came with. */
  private spoken(host: BrainHost, id: EntityId, w: Wild, tick: number, alert: boolean, danger = w.warned?.danger, stops = w.warned?.stops): void {
    w.warned = { at: tick, season: seasonNumber(tick), alerts: this.alertsOf(w, tick) + (alert ? 1 : 0), ...(danger === undefined ? {} : { danger }), ...(stops === undefined ? {} : { stops }) };
    for (const mate of packOf(host, id)) {
      const other = host.entities.get(mate, C.Wild);
      if (other !== undefined) host.entities.add(mate, C.Wild, { ...other, warned: { ...w.warned } });
    }
  }

  /**
   * § Habits, A dwarf in danger: a dwarf outdoors, and not a soldier on duty, who is within `BEAST_NEAR_RADIUS` of
   * a beast that hunts dwarves, and where it can come at him, is named in an alert. The beast need not see him, nor
   * be awake: it hunts from the tick it does, and is on him in a second. At most one in `BEAST_ALERT_TICKS` and
   * `BEAST_ALERTS_SEASON` a season. With no squad near that would go by itself the line stops the clock, once for a beast and its
   * pack, and once more after it has drawn blood and after each dwarf it kills, for a boar too: that one waits for no throttle. Nor does the first, when the last
   * line stopped nothing, for a squad that would go or an alert that was up, and now nobody would go.
   */
  watch(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): void {
    if (!WATCHED_STATES.includes(w.state) || w.nerveLost !== undefined) return;
    const species = host.entities.get(id, C.Creature)?.species ?? 0;
    const again = w.blood !== undefined && w.warned?.stops !== 2 && host.facts.alarms(species);
    const due = host.facts.huntsDwarves(species) && (w.warned?.danger === undefined || ctx.tick >= w.warned.danger + BEAST_ALERT_TICKS) && this.alertsOf(w, ctx.tick) < BEAST_ALERTS_SEASON;
    const relied = host.facts.huntsDwarves(species) && w.warned?.danger !== undefined && w.warned.stops === undefined;
    if (!due && !again && !relied) return;
    const at = tileOf(host, id);
    if (at < 0) return;
    const soldiers = host.readers.has('16') ? host.readers.of<CombatReader>('16') : null;
    const cls = movementClassOf(host, id);
    const far = (t: TileIndex): number => Math.max(Math.abs(host.map.xOf(t) - host.map.xOf(at)), Math.abs(host.map.yOf(t) - host.map.yOf(at)));
    let near: EntityId = 0;
    let best = Number.MAX_SAFE_INTEGER;
    for (const other of host.readers.spatial.onLevel(at, BEAST_NEAR_RADIUS, 'creature', BEAST_NEAR_LEVELS)) {
      if (!isDwarf(host, other) || soldiers?.onDuty(other) === true) continue;
      const to = tileOf(host, other);
      if (to < 0 || !host.map.hasFlag(to, TileFlag.Outdoor) || far(to) >= best || !host.readers.pathing.reachable(at, to, cls)) continue;
      near = other;
      best = far(to);
    }
    if (near === 0) return;
    const help = soldiers?.beastHelp(id, near) ?? null;
    // Under an alert, and with a raid in view, the player is at it already.
    const stop = (again || w.warned?.stops === undefined) && help?.how !== 'goes' && help?.how !== 'sent' && soldiers?.alert() !== 'hearth' && soldiers?.alert() !== 'watchful' && (soldiers?.raidCall() ?? 'none') === 'none';
    if (!due && !stop) return;
    this.spoken(host, id, w, ctx.tick, true, ctx.tick, stop ? (again ? 2 : 1) : undefined);
    ctx.emit({ type: 'HabitActed', id, species: host.facts.idOf(species), habit: host.facts.habitOf(species)?.id ?? 'hunt', act: 'near', count: best, tile: at, dwarfId: near,
      told: stop ? 'danger_stop' : 'danger', ...(help === null ? {} : { squadId: help.squadId, help: help.how }) });
  }

  private walk(host: BrainHost, ctx: TickContext, id: EntityId, to: TileIndex): 'pending' | 'moving' | 'arrived' | 'unreachable' {
    if (host.movement === null || to < 0) return 'unreachable';
    return tileOf(host, id) === to ? 'arrived' : host.movement.walkTo(id, to, 'wander', ctx);
  }

  /** One think in the state `forage`; false when the errand is over (done, or given up), for the caller to go idle. */
  think(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): boolean {
    const errand = w.forage;
    const habit = host.facts.habitOf(host.entities.get(id, C.Creature)?.species ?? 0);
    if (errand === undefined || habit === undefined) return false;
    const carrying = errand.carrying === true;
    if (ctx.tick >= w.stateUntil && errand.doneAt === undefined) return this.giveUp(ctx, host, id, w);
    if (!this.stillThere(host, id, errand, carrying)) return this.giveUp(ctx, host, id, w);
    const outcome = this.walk(host, ctx, id, errand.to);
    if (outcome === 'unreachable') return this.giveUp(ctx, host, id, w);
    if (outcome !== 'arrived' && !(carrying && habit.params.act === 'carry_off' && isEdgeTile(host.map, tileOf(host, id)))) return true;
    if (carrying) {
      this.deliver(ctx, habit, w, errand);
      return false;
    }
    const work = habit.params.work ?? 0;
    if (work > 0) {
      if (errand.doneAt === undefined) {
        host.movement?.stopWalking(id);
        w.forage = { ...errand, doneAt: ctx.tick + work };
        return true;
      }
      if (ctx.tick < errand.doneAt) return true;
    }
    return this.act(host, ctx, id, w, habit, errand);
  }

  private stillThere(host: BrainHost, id: EntityId, errand: NonNullable<Wild['forage']>, carrying: boolean): boolean {
    if (errand.target === 'metal_door') return this.buildings(host)?.get(errand.id)?.state === 'built';
    const waters = this.waters(host);
    if (errand.target === 'fish' && !carrying) return waters !== null && waters.canFishAt(errand.to) && this.fishAt(waters, errand.to) >= 1;
    if (errand.target === 'smell') return this.buildings(host)?.get(errand.id)?.state === 'built' || host.entities.has(errand.id, C.Item);
    const it = host.entities.get(errand.id, C.Item);
    if (it === undefined) return false;
    if (carrying) return it.carriedBy === id;
    const items = this.items(host);
    return items !== null && this.lies(host, items, errand.id) === errand.to;
  }

  private act(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild, habit: Habit, errand: NonNullable<Wild['forage']>): boolean {
    const api = ctx.world.services.items;
    const species = host.entities.get(id, C.Creature)?.species ?? 0;
    const at = tileOf(host, id);
    const done = (): false => {
      delete w.forage;
      w.forageAt = ctx.tick + (habit.params.rest ?? 0);
      return false;
    };
    const item = host.entities.get(errand.id, C.Item);
    const corpse = host.entities.get(errand.id, C.Corpse);
    const said = {
      id, species: host.facts.idOf(species), habit: habit.id, act: habit.params.act ?? 'eat', count: 1, tile: at,
      ...(item === undefined ? {} : { itemType: this.deps.registry.table('items').idOf(item.type), material: this.deps.registry.table('materials').idOf(item.material) }),
      ...(corpse === undefined ? {} : { of: host.facts.idOf(corpse.species), ...(corpse.dwarfName === null ? {} : { name: corpse.dwarfName }) }),
    } as const;
    const tell = (extra: Record<string, unknown> = {}, own?: string): void => {
      // One note a day a species, and none of vermin, whose line is the larder's; a dwarf's body taken is always an alert.
      const alert = said.act === 'carry_off' && 'name' in said;
      const told = alert ? 'alert' : !host.facts.isVermin(species) && this.deps.firstToday(species, ctx.tick) || (said.act === 'strip' && 'name' in said) ? said.act : 'none';
      // The last thing its nest takes is told in any case.
      ctx.emit({ type: 'HabitActed', ...said, ...extra, told: own ?? told });
    };
    if (errand.target === 'metal_door') {
      const b = this.buildings(host)?.get(errand.id);
      if (b === undefined) return done();
      tell({ itemType: this.buildings(host)?.byTag('hatch').includes(errand.id) === true ? 'hatch' : 'door', material: this.deps.registry.table('materials').idOf(b.material) });
      ctx.emit({ type: 'DoorBreakAttempt', id, doorId: errand.id, eaten: true });
      return done();
    }
    if (errand.target === 'fish') {
      const body = this.waters(host)?.bankBody(at);
      const material = body === undefined ? undefined : FISH_MATERIAL[body.kind];
      if (body === undefined || material === undefined) return done();
      const home = habit.params.brings === true && host.entities.has(id, C.Tame) ? this.deps.homeTile() : -1;
      // 09 takes the fish from its water's pool on this event.
      ctx.emit({ type: 'HabitActed', ...said, act: 'fish', itemType: FISH_ITEM, material, bodyId: body.id, told: 'none' });
      if (home < 0 || api === null) return done();
      const { items: types, materials } = { items: this.deps.registry.table('items'), materials: this.deps.registry.table('materials') };
      const fish = ctx.spawn.item(types.index(FISH_ITEM), materials.index(material), at, 1, 1);
      if (fish === 0) return done();
      api.attachToCarrier(fish, id);
      w.forage = { target: 'fish', id: fish, to: home, carrying: true };
      w.stateUntil = ctx.tick + FORAGE_MAX_TICKS;
      this.walk(host, ctx, id, home);
      return true;
    }
    if (errand.target === 'smell') {
      // It eats what it finds where the smell is: the nearest food or body within three tiles.
      const items = this.items(host);
      const food = items === null || api === null ? [] : items.ofTypes([...this.typesOf('food'), ...this.typesOf('body')]).filter((i) => {
        const t = this.lies(host, items, i);
        return t >= 0 && !this.deps.isEgg(i) && host.map.zOf(t) === host.map.zOf(at) && Math.max(Math.abs(host.map.xOf(t) - host.map.xOf(at)), Math.abs(host.map.yOf(t) - host.map.yOf(at))) <= SMELL_EAT_RADIUS &&
          host.readers.pathing.lineOfSight(at, t);
      });
      const meal = food[0];
      const what = meal === undefined ? undefined : host.entities.get(meal, C.Item);
      if (meal === undefined || what === undefined) return done();
      const dead = host.entities.get(meal, C.Corpse);
      const ours = dead !== undefined && dead.dwarfName !== null;
      const note = ours || this.noteDue(w, ctx.tick);
      if (note) this.spoken(host, id, w, ctx.tick, false);
      ctx.emit({ type: 'HabitActed', ...said, itemType: this.deps.registry.table('items').idOf(what.type), material: this.deps.registry.table('materials').idOf(what.material),
        ...(dead === undefined ? {} : { of: host.facts.idOf(dead.species), ...(dead.dwarfName === null ? {} : { name: dead.dwarfName }) }), told: ours ? 'eaten' : note ? 'eat' : 'none' });
      api?.consume(meal, 1);
      w.hungry = false;
      return done();
    }
    if (api === null || item === undefined) return done();
    switch (habit.params.act) {
      case 'strip':
        tell();
        if (api.stripBody?.(errand.id) === 'gone') {
          ctx.spawn.item(this.deps.registry.table('items').index('bone_pile'), this.deps.registry.table('materials').index('bone'), at, 1);
        }
        return done();
      case 'nest':
      case 'carry_off': {
        const nest = habit.params.act === 'nest' ? this.nestOf(host, ctx, id, w, habit) : -1;
        const cls = movementClassOf(host, id);
        const to = habit.params.act === 'nest' ? (nest < 0 ? -1 : this.beside(host, at, nest, cls)) : edgeTile(host, id);
        if (to < 0) return done();
        const unit = habit.params.act === 'nest' && item.count > 1 ? api.split(errand.id, 1) : errand.id;
        api.attachToCarrier(unit, id);
        const there = nest < 0 ? 0 : this.deps.hoarded(nest) + 1;
        if (habit.params.act === 'nest') tell({ count: 1, nest: w.nest, there }, habit.params.fill !== undefined && there >= habit.params.fill ? 'nest_full' : undefined);
        else tell({ count: item.count });
        w.forage = { target: errand.target, id: unit, to, carrying: true };
        w.stateUntil = ctx.tick + FORAGE_MAX_TICKS;
        this.walk(host, ctx, id, to);
        return true;
      }
      case 'pilfer': {
        tell();
        if (errand.target === 'food') {
          api.consume(errand.id, 1);
          return done();
        }
        const to = this.scatter(host, id, at, habit.params.scatters ?? 0);
        if (to < 0) return done();
        const unit = item.count > 1 ? api.split(errand.id, 1) : errand.id;
        api.attachToCarrier(unit, id);
        w.forage = { target: errand.target, id: unit, to, carrying: true };
        w.stateUntil = ctx.tick + FORAGE_MAX_TICKS;
        this.walk(host, ctx, id, to);
        return true;
      }
      case 'eat':
      case undefined:
      default: {
        // `keeps`: of so many eaten one stays whole in its belly, and lies with its body when it dies.
        const eaten = (w.eaten ?? 0) + 1;
        const keeps = habit.params.keeps ?? 0;
        tell();
        if (keeps > 0) w.eaten = eaten;
        if (keeps > 0 && eaten % keeps === 0) api.attachToCarrier(item.count > 1 ? api.split(errand.id, 1) : errand.id, id);
        else api.consume(errand.id, 1);
        return done();
      }
    }
  }

  /** An outdoor tile within `far` of where the thing lay, for it to be dropped on; -1 for none found. */
  private scatter(host: BrainHost, id: EntityId, at: TileIndex, far: number): TileIndex {
    const { map } = host;
    const cls = movementClassOf(host, id);
    for (let tries = 0; tries < SCATTER_TRIES; tries += 1) {
      const x = map.xOf(at) + host.rng.int(-far, far);
      const y = map.yOf(at) + host.rng.int(-far, far);
      const z = x < 0 || y < 0 || x >= map.w || y >= map.h ? -1 : map.columnSurfaceZ(x, y);
      if (z < 0) continue;
      const t = map.index(x, y, z);
      if (map.hasFlag(t, TileFlag.Outdoor) && map.fluidLevelAt(t) === 0 && host.readers.pathing.passable(t, cls) && host.readers.pathing.reachable(at, t, cls)) return t;
    }
    return -1;
  }

  /** The end of a carry: the thing is in the nest, dropped where it was bound for, or off the map. */
  private deliver(ctx: TickContext, habit: Habit, w: Wild, errand: NonNullable<Wild['forage']>): void {
    const api = ctx.world.services.items;
    if (habit.params.act === 'nest' && w.nest !== undefined) {
      api?.dropAt(errand.id, w.nest);
      // Out of the haulers' reach until the tree is felled.
      api?.setFlag(errand.id, ItemFlag.Forbidden, true);
      this.deps.hoard(w.nest, errand.id);
    } else if (habit.params.act === 'carry_off') api?.destroy(errand.id, 'left_map');
    else api?.dropAt(errand.id, errand.to);
    delete w.forage;
    w.forageAt = ctx.tick + (habit.params.rest ?? 0);
  }

  /** Its nest: a tree near its home, picked at its first theft, and again when the tree is gone. */
  private nestOf(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild, habit: Habit): TileIndex {
    const map = host.map;
    if (w.nest !== undefined && map.kindAt(w.nest) === TileKind.Tree) return w.nest;
    delete w.nest;
    const at = tileOf(host, id);
    const cls = movementClassOf(host, id);
    const trees: TileIndex[] = [];
    for (let y = Math.max(0, map.yOf(at) - NEST_RADIUS); y <= Math.min(map.h - 1, map.yOf(at) + NEST_RADIUS); y += 1) {
      for (let x = Math.max(0, map.xOf(at) - NEST_RADIUS); x <= Math.min(map.w - 1, map.xOf(at) + NEST_RADIUS); x += 1) {
        const z = map.columnSurfaceZ(x, y);
        if (z < 0) continue;
        const tile = map.index(x, y, z);
        if (map.kindAt(tile) === TileKind.Tree) trees.push(tile);
      }
    }
    for (let tries = 0; tries < 8 && trees.length > 0; tries += 1) {
      const k = host.rng.int(0, trees.length - 1);
      const tree = trees[k] as TileIndex;
      if (this.beside(host, at, tree, cls) >= 0) {
        w.nest = tree;
        this.deps.newNest(ctx, tree, habit.params.trinket ?? 0);
        return tree;
      }
      trees.splice(k, 1);
    }
    return -1;
  }

  /** The errand is off: what it carries falls where it is (`at`: its cage's tile, for one just caught). */
  giveUp(ctx: TickContext, host: BrainHost, id: EntityId, w: Wild, at = tileOf(host, id)): false {
    const errand = w.forage;
    delete w.forage;
    w.forageAt = ctx.tick + FORAGE_LOOK_TICKS;
    if (errand?.carrying === true && host.entities.get(errand.id, C.Item)?.carriedBy === id) {
      if (at >= 0) ctx.world.services.items?.dropAt(errand.id, at);
    }
    return false;
  }
}
