/**
 * What the party does on the small map (`02-systems/27-sorties.md` § The fight): how it goes in, who hears it, what it
 * takes, when it turns, and who carries whom. The blows, the wounds and the ways are 16's, 17's and 22's; this only posts
 * the squads, as a player's orders do, and sends whoever has an errand of his own.
 */

import { C, ItemFlag, type Hostile } from '@core/components';
import { TileKind } from '@core/map3d';
import { POCKET_H, type LeftWhy, type PocketGood, type PocketInput, type PocketMoment, type PocketTaking, type PocketWork } from '@core/pocket';
import { RngStream, seedFor } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import { butcherParts, butcherYields, type ButcherPart } from '@systems/foraging/butcher';
import type { HealthReader } from '@systems/health/reader';
import type { ItemsReader } from '@systems/items/reader';
import { itemValue, weightUnits } from '@systems/items/value';
import {
  BIND_TICKS, CAGE_TICKS, CARRY_DWARF, DEN_LEASH, GATHER_TICKS, GATHER_TILES, HEAR_TILES, LIFT_TICKS, LISTEN_TICKS, LOUD_FIGHT, LOUD_METAL, LOUD_SOFT,
  PRODUCT_TAKE_TICKS, ROCK_LOOSE_PERCENT, ROCK_TAKE_TICKS, SEARCH_TICKS, STANCH_TICKS, STAND_OVER_TICKS, TAKE_TICKS, TAKE_UNTIL, UPROAR_TILES,
} from '@systems/sorties/fight';
import type { Ground } from '@systems/sorties/ground-cave';
import { VAULT_GUARDIAN_REACH } from '@systems/threats/constants';
import type { HeadlessGame } from './headless';

/** What the party needs of the pocket it runs on. */
export interface PartyHost {
  readonly game: HeadlessGame;
  readonly input: PocketInput;
  readonly ground: Ground;
  /** Everybody who came, and of them those who stay at the camp. */
  readonly people: readonly EntityId[];
  readonly hands: readonly EntityId[];
  readonly animals: readonly EntityId[];
  readonly holders: readonly EntityId[];
  /** The squads they came in. */
  readonly squads: readonly EntityId[];
  /** Who died here, and its corpse. */
  readonly corpses: ReadonlyMap<EntityId, EntityId>;
  readonly ticks: number;
  /** Of the party on the map, those awake. */
  onFeet(): EntityId[];
  /** The holders still up on the ground. */
  standing(): EntityId[];
  leave(id: EntityId): void;
  note(kind: PocketMoment['kind'], more?: Omit<PocketMoment, 'at' | 'kind'>): void;
}

/** `in`: on the way to the holders; `steal`: a sneak at work; `take`: the ground is theirs; `lift`, `home`: turned back; `off`: done, and going. */
export type PartyPhase = 'in' | 'steal' | 'fight' | 'take' | 'lift' | 'home' | 'off';

type ErrandKind = 'bind' | 'fetch' | 'thing' | 'body' | 'good' | 'beast' | 'butcher';
interface Errand { readonly kind: ErrandKind; readonly target: EntityId; readonly ticks: number; readonly since: number; until: number }
interface Lot { readonly good: number; readonly weight: number }

/** An errand nobody could end in this long is given up. */
const ERRAND_TICKS = 700;
/** A caged beast's weight: its cage's. */
const CAGED_WEIGHT = 3;
const BODY_WEIGHT = 10;

export class PartyConduct {
  phase: PartyPhase = 'in';
  /** A holder has known of them: always, in a storm. */
  seen: boolean;
  readonly asleep = new Set<EntityId>();
  /** Who was last carried by whom. */
  readonly carriedBy = new Map<EntityId, EntityId>();
  /** Whose wounds a medic bound. */
  readonly bound = new Set<EntityId>();
  readonly whyLeft = new Map<EntityId, LeftWhy>();
  private readonly rng: RngStream;
  private readonly lairs = new Map<EntityId, TileIndex>();
  /** Beasts that have let the leaving party be. */
  private readonly letGo = new Set<EntityId>();
  /** Who goes his own way, and the squad of one that he is; and the squad he came in. */
  private readonly solo = new Map<EntityId, EntityId>();
  private readonly homeSquad = new Map<EntityId, EntityId>();
  /** What each came with. */
  private readonly kit = new Map<EntityId, ReadonlySet<EntityId>>();
  /** Who is in whose arms now. */
  private readonly inArms = new Map<EntityId, EntityId>();
  private readonly errands = new Map<EntityId, Errand>();
  /** Targets given up, or used. */
  private readonly given = new Set<EntityId>();
  private readonly lots = new Map<EntityId, Lot>();
  private readonly newts = new Map<EntityId, number>();
  private readonly caged = new Map<EntityId, { holder: EntityId; good: number }>();
  /** The place's goods, and after them what the killed beasts gave. */
  private readonly goods: PocketGood[];
  /** What is still in the rock, by good. */
  private readonly inRock = new Map<number, number>();
  private readonly done = new Set<EntityId>();
  private readonly halls: ReadonlySet<EntityId>;
  private leg = 0;
  private legSince = -1;
  /** Nothing has happened since: nobody new at a gathering place, or no foe in reach. */
  private quietSince = 0;
  private phaseSince = 0;
  private mining: { good: number; until: number } | null = null;
  private wokeTold = false;
  private upTold = false;
  private steps: Int32Array | null = null;

  constructor(private readonly host: PartyHost) {
    this.rng = new RngStream(seedFor(host.input.seed, 'party'));
    this.seen = host.input.way !== 'sneak';
    this.halls = new Set(host.input.party.rows.filter((r) => r.kind === 'item').map((r) => r.id));
    for (const id of host.holders) {
      this.lairs.set(id, this.at(id));
      const h = this.hostile(id);
      if (h?.behaviorState !== 'asleep') continue;
      this.asleep.add(id);
      // Nobody strikes at what he is stealing past (16 § Targeting: what is let be).
      if (!this.seen) h.quiet = true;
    }
    for (const id of [...host.people, ...host.animals]) this.kit.set(id, new Set(this.items().carriedItems(id)));
    this.goods = [...(host.input.goods ?? [])];
    this.layGoods();
    host.note('in', { n: host.people.length - host.hands.length });
  }

  // ---------- what lies there ----------

  private layGoods(): void {
    const { game, ground } = this.host;
    const creatures = game.registry.table<{ id: string }>('creatures');
    const inRock = this.goods.flatMap((g, k) => (g.what === 'item' && g.on === 'rock' ? [k] : []));
    this.goods.forEach((g, k) => {
      const at = ground.spots[g.on] ?? [ground.goal];
      if (g.what === 'animal' && creatures.has(g.good ?? '')) {
        for (let n = 0; n < g.count; n += 1) {
          const id = game.world.services.spawn.creature(creatures.index(g.good as string), at[(n * 3) % at.length] as TileIndex, 'wild');
          // It sits by its pool, too warm to run.
          game.world.entities.remove(id, C.Wild);
          this.newts.set(id, k);
        }
      } else if (g.what === 'item' && g.on === 'rock') {
        const loose = Math.min(g.count, Math.max(1, Math.floor((g.count * ROCK_LOOSE_PERCENT) / 100)));
        this.inRock.set(k, g.count - loose);
        ground.veins.forEach((wall, v) => { if (inRock[v % inRock.length] === k) game.map.setMaterial(wall, this.material(g)); });
        this.lay(k, loose, at);
      } else if (g.what === 'item') this.lay(k, g.count, at);
    });
  }

  private material(g: PocketGood): number {
    const table = this.host.game.registry.table<{ id: string }>('materials');
    return table.has(g.material ?? '') ? table.index(g.material as string) : 0;
  }

  /** Lay some of a good down about some tiles, in stacks. It is nobody's kit: no squad looks to it for its own. */
  private lay(k: number, count: number, at: readonly TileIndex[]): void {
    const { game } = this.host;
    const g = this.goods[k] as PocketGood;
    const types = game.registry.table<{ id: string; stack: number; weight: string }>('items');
    const row = types.byId(g.good ?? '');
    if (row === undefined) return;
    for (let left = count, n = k; left > 0; n += 1) {
      const some = Math.min(left, row.stack);
      const id = game.world.services.spawn.item(types.index(row.id), this.material(g), at[n % at.length] as TileIndex, some, 1, ItemFlag.Forbidden);
      this.lots.set(id, { good: k, weight: weightUnits(row.weight) });
      left -= some;
    }
  }

  // ---------- one tick ----------

  step(): void {
    this.listen();
    // One that is up already knows of them as soon as it is near.
    if (!this.seen) {
      const by = this.fighters().find((id) => this.beset(id, HEAR_TILES));
      if (by !== undefined) this.foundOut(by);
    }
    this.carryAlong();
    if (this.phase === 'in' || this.phase === 'fight') this.medicAtWork();
    switch (this.phase) {
      case 'in': this.goIn(); break;
      case 'steal': this.steal(); break;
      case 'fight': this.fight(); break;
      case 'take': this.take(); break;
      case 'lift': this.lift(); break;
      case 'home': this.goHome(); break;
      case 'off': this.goOff(); break;
    }
    if (this.phase === 'lift' || this.phase === 'home') this.beastsLetGo();
  }

  /** Whether an order to turn back still means anything. */
  get mayTurn(): boolean {
    return this.phase === 'in' || this.phase === 'steal' || this.phase === 'fight';
  }

  private go(phase: PartyPhase): void {
    this.phase = phase;
    this.phaseSince = this.host.ticks;
    this.quietSince = this.host.ticks;
    this.errands.clear();
    this.done.clear();
  }

  // ---------- who hears whom ----------

  /** 27 § The fight, *Sleepers*: each sleeper listens now and then, to each dwarf near it in id order until one wakes it. */
  private listen(): void {
    const { game, ticks } = this.host;
    const { map } = game;
    const loud = this.seen && (this.phase === 'fight' || this.phase === 'lift' || this.phase === 'home');
    const reach = loud ? UPROAR_TILES : HEAR_TILES;
    for (const id of [...this.asleep]) {
      if (!game.world.entities.alive(id)) {
        this.asleep.delete(id);
        continue;
      }
      if (ticks % LISTEN_TICKS !== id % LISTEN_TICKS) continue;
      const at = this.at(id);
      for (const dwarf of this.host.onFeet()) {
        const far = this.apart(at, this.at(dwarf));
        if (map.zOf(this.at(dwarf)) !== map.zOf(at) || far > reach) continue;
        const loudness = loud ? LOUD_FIGHT : this.wearsMetal(dwarf) ? LOUD_METAL : LOUD_SOFT;
        if (!this.rng.chance(Math.floor((loudness * (reach + 1 - Math.max(1, far))) / reach))) continue;
        this.wake(id, dwarf, loud ? 'noise' : this.wearsMetal(dwarf) ? 'mail' : 'step');
        break;
      }
    }
  }

  private wearsMetal(id: EntityId): boolean {
    const { world, registry } = this.host.game;
    const kit = world.entities.get(id, C.Equipment);
    if (kit === undefined) return false;
    const materials = registry.table<{ id: string; class?: string }>('materials');
    return [kit.shield, ...Object.values(kit.armor)].some((it) => it !== 0 && materials.byIndex(world.entities.get(it, C.Item)?.material ?? 0)?.class === 'metal');
  }

  /** A holder is up, by whom it heard and `how`, or the one nearest to it. In a sneak they are found out by it. */
  wake(id: EntityId, by: EntityId, how?: PocketMoment['how']): void {
    if (!this.asleep.delete(id)) return;
    const h = this.hostile(id);
    if (h !== undefined) {
      h.behaviorState = 'wander';
      delete h.quiet;
    }
    const what = this.speciesOf(id);
    if (!this.wokeTold) this.host.note('woke', { who: id, by, what, ...(how === undefined ? {} : { how }) });
    this.wokeTold = true;
    if (!this.seen) this.foundOut(by);
    if (this.asleep.size === 0 && !this.upTold && this.host.holders.length > 1) {
      this.upTold = true;
      this.host.note('all_up', { n: this.host.standing().length, what });
    }
  }

  private speciesOf(id: EntityId): string {
    return this.host.input.holders[this.host.holders.indexOf(id)]?.species ?? '';
  }

  /** The one that found them wakes the rest. What they hold is set down, those outside come in, and the sneak goes on as a storm does. */
  private foundOut(by: EntityId): void {
    this.seen = true;
    this.host.note('seen', { who: by });
    for (const id of [...this.asleep]) this.wake(id, by);
    this.setDown();
    this.go('fight');
    this.rally(this.host.ground.goal, 'pursue');
  }

  /** Everybody on his feet puts down what he took here. */
  private setDown(): void {
    for (const id of this.host.onFeet()) {
      for (const it of this.held(id)) {
        const caged = this.caged.get(it);
        if (caged === undefined) this.host.game.world.services.items?.dropAt(it, this.at(id));
        else caged.holder = 0;
      }
    }
  }

  // ---------- going in ----------

  /** From one gathering place to the next, together: the last is waited for a while, and nobody goes on past a foe. */
  private goIn(): void {
    const { ground, ticks } = this.host;
    const { map, world } = this.host.game;
    const spot = ground.way[this.leg];
    if (spot === undefined) {
      if (this.seen) {
        this.go('fight');
        this.station(ground.goal);
      } else this.go('steal');
      return;
    }
    if (this.legSince < 0) {
      this.legSince = ticks;
      this.quietSince = ticks;
      this.station(spot);
    }
    const fighters = this.fighters();
    // The fight comes to them, or they see whom they came for.
    if (this.seen && fighters.some((id) => (world.services.combat?.targetOf(id) ?? 0) !== 0)) {
      this.go('fight');
      this.station(ground.goal);
      return;
    }
    const fit = fighters.filter((id) => !this.hurt(id));
    const here = fit.filter((id) => this.apart(this.at(id), spot) <= GATHER_TILES && map.zOf(this.at(id)) === map.zOf(spot));
    if (here.length === 0) this.quietSince = ticks;
    const waited = ticks - this.quietSince >= GATHER_TICKS || ticks - this.legSince >= ERRAND_TICKS;
    if (here.length < fit.length && !waited) return;
    this.leg += 1;
    this.legSince = -1;
  }

  /** Those who came to fight and are on their feet. */
  private fighters(): EntityId[] {
    return this.host.onFeet().filter((id) => !this.host.hands.includes(id));
  }

  // ---------- the fight ----------

  private fight(): void {
    const { ticks } = this.host;
    const up = this.host.standing();
    if (up.length === 0) {
      if (this.host.holders.length > 0) this.host.note('held');
      this.go('take');
      return;
    }
    const { combat } = this.host.game.world.services;
    const fighters = this.fighters();
    if (fighters.some((id) => (combat?.targetOf(id) ?? 0) !== 0)) this.quietSince = ticks;
    const from = fighters[0];
    if (from === undefined || ticks - this.quietSince < SEARCH_TICKS) return;
    // Nobody in reach: they go and look, the nearest first.
    this.quietSince = ticks;
    const next = up.sort((a, b) => this.apart(this.at(a), this.at(from)) - this.apart(this.at(b), this.at(from)) || a - b)[0] as EntityId;
    this.station(this.at(next));
  }

  /** A medic goes in to whoever lies where no holder is by, and binds him there. */
  private medicAtWork(): void {
    const medic = this.worker('medic');
    if (medic === undefined || !this.awake(medic)) return;
    const had = this.errands.get(medic);
    if (had !== undefined && (!this.host.game.world.entities.alive(had.target) || this.beset(had.target, 3))) this.errands.delete(medic);
    if (!this.errands.has(medic)) {
      const who = this.down().find((id) => this.bleeds(id) && !this.beset(id, 5));
      if (who === undefined) return this.send(medic, this.host.ground.camp);
      this.errands.set(medic, this.errand('bind', who, BIND_TICKS));
    }
    this.work(medic);
  }

  // ---------- a sneak at work ----------

  /** Each takes one load and goes out with it; who has nothing to take waits at the door. */
  private steal(): void {
    const { ground } = this.host;
    let busy = 0;
    const idle: EntityId[] = [];
    for (const id of this.fighters()) {
      if (!this.done.has(id)) {
        if (this.work(id)) { busy += 1; continue; }
        const next = this.hurt(id) ? undefined : this.nextGood(id, true);
        if (next !== undefined) {
          this.errands.set(id, next);
          busy += 1;
          continue;
        }
        this.done.add(id);
      }
      idle.push(id);
    }
    let inside = busy;
    for (const id of idle) {
      if (this.atCamp(id)) continue;
      inside += 1;
      if (busy > 0 && this.held(id).length === 0) this.send(id, ground.way[ground.way.length - 1] as TileIndex);
      else this.send(id, ground.camp);
    }
    if (inside === 0) this.off();
  }

  // ---------- when the ground is theirs ----------

  private take(): void {
    const { ground, ticks } = this.host;
    const late = ticks >= TAKE_UNTIL;
    this.mine(late);
    this.tendFirst();
    let busy = this.mining !== null;
    const bearers = new Set(this.inArms.values());
    for (const id of this.host.onFeet()) {
      if (bearers.has(id) || this.work(id)) { busy = true; continue; }
      if (this.mining !== null && id === this.worker('miner')) continue;
      const next = late ? undefined : this.nextErrand(id);
      if (next !== undefined) {
        this.errands.set(id, next);
        busy = true;
      } else if (!this.atCamp(id)) {
        this.send(id, ground.camp);
        busy = true;
      } else if (!late && this.unload(id)) busy = true;
    }
    if (!busy) this.off();
  }

  /** While a comrade bleeds and nobody is on the way to him, the nearest leaves what he is at. */
  private tendFirst(): void {
    const { entities } = this.host.game.world;
    const open = this.host.people.find((p) => entities.has(p, C.Position) && this.bleeds(p) && !this.taken(p));
    if (open === undefined) return;
    const medic = this.worker('medic');
    if (medic !== undefined && this.awake(medic)) {
      if (this.errands.get(medic)?.kind !== 'bind') this.errands.delete(medic);
      return;
    }
    const by = this.host.onFeet().filter((id) => id !== open && !this.carrying(id) && this.errands.get(id)?.kind !== 'bind')
      .sort((a, b) => this.apart(this.at(a), this.at(open)) - this.apart(this.at(b), this.at(open)) || a - b)[0];
    if (by !== undefined) this.errands.set(by, this.errand('bind', open, STANCH_TICKS));
  }

  /** The miner breaks the rest out of the rock, what the order names first and then what is worth the most. */
  private mine(late: boolean): void {
    const { ground, ticks } = this.host;
    const miner = this.worker('miner');
    const good = [...this.inRock].filter(([, n]) => n > 0).map(([k]) => k).sort((a, b) => this.before(a, b)).find((k) => this.roomForMore(k));
    if (miner === undefined || !this.awake(miner) || this.hurt(miner) || this.errands.has(miner) || good === undefined || late) {
      this.mining = null;
      return;
    }
    const rock = ground.spots['rock'] ?? [ground.goal];
    const spot = rock[good % rock.length] as TileIndex;
    if (!this.beside(miner, spot)) this.send(miner, spot);
    if (!this.beside(miner, spot) || this.mining?.good !== good) this.mining = { good, until: ticks + ROCK_TAKE_TICKS };
    if (ticks < this.mining.until) return;
    this.inRock.set(good, (this.inRock.get(good) as number) - 1);
    this.lay(good, 1, [spot]);
    this.mining = { good, until: ticks + ROCK_TAKE_TICKS };
  }

  /** Whether somebody could still carry off one more of a good than lies there: an animal, or a dwarf, who takes one heavy thing if he has nothing else. */
  private roomForMore(good: number): boolean {
    const { entities } = this.host.game.world;
    const weight = this.unitWeight(good);
    let fits = 0;
    for (const b of this.host.input.party.beasts ?? []) if (entities.alive(b.id)) fits += Math.max(0, Math.floor((b.carries - this.load(b.id)) / weight));
    for (const id of this.host.onFeet()) {
      if (this.hurt(id)) continue;
      const load = this.load(id);
      fits += Math.max(load === 0 ? 1 : 0, Math.floor((CARRY_DWARF - load) / weight));
    }
    for (const [it, lot] of this.lots) if (lot.good === good && this.onGround(it)) fits -= entities.get(it, C.Item)?.count ?? 0;
    return fits > 0;
  }

  /** Comrades first, their bleeding stopped and then out; then the hall's own things, its dead, the goods, and last what the beasts give. */
  private nextErrand(id: EntityId): Errand | undefined {
    const { entities } = this.host.game.world;
    const items = this.items();
    const medic = this.worker('medic');
    const open = this.host.people.find((p) => p !== id && entities.has(p, C.Position) && this.bleeds(p) && !this.taken(p));
    if (open !== undefined && id === medic) return this.errand('bind', open, BIND_TICKS);
    if (this.hurt(id)) return undefined;
    const empty = this.held(id).length === 0;
    if (empty) {
      const comrade = this.down().find((p) => !this.taken(p) && !this.inArms.has(p) && !this.bleeds(p) && !this.atCamp(p));
      if (comrade !== undefined) return this.errand('fetch', comrade, LIFT_TICKS);
    }
    const room = CARRY_DWARF - this.load(id);
    const artifact = (it: EntityId): number => (entities.get(it, C.Item)?.art === undefined ? 1 : 0);
    const lost = [...this.halls].filter((it) => this.onGround(it) && items.tileOf(it) >= 0 && !this.taken(it) && (empty || this.weightOf(it) <= room))
      .sort((a, b) => artifact(a) - artifact(b) || a - b)[0];
    if (lost !== undefined) return this.errand('thing', lost, TAKE_TICKS);
    const lying = (whose: readonly EntityId[]): EntityId | undefined =>
      [...this.host.corpses].find(([who, corpse]) => whose.includes(who) && this.onGround(corpse) && !this.taken(corpse))?.[1];
    const body = empty ? lying(this.host.people) : undefined;
    if (body !== undefined) return this.errand('body', body, TAKE_TICKS);
    const good = this.nextGood(id, false);
    if (good !== undefined || room <= 0 || !this.goods.some((g) => g.what === 'products')) return good;
    const beast = lying(this.host.holders);
    return beast === undefined ? undefined : this.errand('butcher', beast, PRODUCT_TAKE_TICKS);
  }

  /** The place of a good in the order's list; past its end for one it does not name. */
  private rank(k: number): number {
    const first = this.host.input.first ?? [];
    const g = this.goods[k];
    const cls = this.host.game.registry.table<{ id: string; class?: string }>('materials').byId(g?.material ?? '')?.class;
    const at = first.findIndex((f) => f === g?.good || f === g?.material || f === cls);
    return at < 0 ? first.length : at;
  }

  /** Marks for a unit of weight. */
  private worth(k: number): number {
    const g = this.goods[k];
    const { registry } = this.host.game;
    if (g?.what === 'animal') return (registry.table<{ id: string; value: number }>('creatures').byId(g.good ?? '')?.value ?? 0) / CAGED_WEIGHT;
    const row = registry.table<{ id: string; mult: number; weight: string }>('items').byId(g?.good ?? '');
    const value = registry.table<{ id: string; value: number }>('materials').byId(g?.material ?? '')?.value ?? 1;
    return row === undefined ? 0 : itemValue(value, row.mult, 1, false, 1) / weightUnits(row.weight);
  }

  /** Which of two goods is taken first: as the order names them, then by worth for its weight. */
  private before(a: number, b: number): number {
    return this.rank(a) - this.rank(b) || this.worth(b) - this.worth(a) || a - b;
  }

  /** How many could take up one more thing, whatever it weighs. */
  private handsFree(): number {
    return this.host.onFeet().filter((id) => !this.hurt(id) && this.held(id).length === 0 && !this.errands.has(id)).length;
  }

  /** How many hands wait for what the miner has still to break out, of the goods the order names before a rank: else all are full of bones before he has the first of it. */
  private handsKept(rank: number): number {
    const { entities } = this.host.game.world;
    const miner = this.worker('miner');
    if (miner === undefined || !this.awake(miner) || this.hurt(miner) || this.host.ticks >= TAKE_UNTIL) return 0;
    let room = 0;
    for (const b of this.host.input.party.beasts ?? []) if (entities.alive(b.id)) room += Math.max(0, b.carries - this.load(b.id));
    let hands = 0;
    for (const [k, n] of this.inRock) {
      if (n <= 0 || this.rank(k) >= rank) continue;
      const weight = this.unitWeight(k);
      const packed = Math.min(n, Math.floor(room / weight));
      room -= packed * weight;
      hands += Math.ceil((n - packed) / Math.max(1, Math.floor(CARRY_DWARF / weight)));
    }
    return hands;
  }

  private unitWeight(k: number): number {
    return weightUnits(this.host.game.registry.table<{ id: string; weight: string }>('items').byId(this.goods[k]?.good ?? '')?.weight ?? 'light');
  }

  /** The next good for one with room, and of one good the nearest. A sneak takes what it was sent for, and only if none of that lies loose the dearest. */
  private nextGood(id: EntityId, sneaking: boolean): Errand | undefined {
    const room = CARRY_DWARF - this.load(id);
    if (room <= 0) return undefined;
    const empty = this.held(id).length === 0;
    const from = this.at(id);
    const lies: { readonly kind: 'good' | 'beast'; readonly target: EntityId; readonly good: number; readonly far: number }[] = [];
    for (const [item, lot] of this.lots) {
      if (!this.onGround(item) || this.taken(item) || (lot.weight > room && !empty)) continue;
      lies.push({ kind: 'good', target: item, good: lot.good, far: this.apart(from, this.items().tileOf(item)) });
    }
    const cages = (this.host.input.cages ?? 0) - this.caged.size - [...this.errands.values()].filter((e) => e.kind === 'beast').length;
    if (cages > 0 && room >= CAGED_WEIGHT) {
      for (const [newt, good] of this.newts) if (!this.caged.has(newt) && !this.taken(newt)) lies.push({ kind: 'beast', target: newt, good, far: this.apart(from, this.at(newt)) });
    }
    const named = sneaking ? lies.filter((l) => this.rank(l.good) < (this.host.input.first ?? []).length) : [];
    // One load each: having what it was sent for, a sneak does not fill its hands with what it was not.
    if (sneaking && named.length === 0 && !empty) return undefined;
    const best = (named.length > 0 ? named : lies).sort((a, b) => this.before(a.good, b.good) || a.far - b.far || a.target - b.target)[0];
    if (best === undefined || (!sneaking && empty && this.handsFree() <= this.handsKept(this.rank(best.good)))) return undefined;
    return this.errand(best.kind, best.target, best.kind === 'good' ? TAKE_TICKS : this.worker('handler') === undefined ? CAGE_TICKS : CAGE_TICKS / 2);
  }

  // ---------- errands ----------

  private errand(kind: ErrandKind, target: EntityId, ticks: number): Errand {
    return { kind, target, ticks, since: this.host.ticks, until: -1 };
  }

  private taken(target: EntityId): boolean {
    if (this.given.has(target)) return true;
    for (const e of this.errands.values()) if (e.target === target) return true;
    return false;
  }

  /** One tick of an errand: false when there is none, or it is done or given up. */
  private work(id: EntityId): boolean {
    const e = this.errands.get(id);
    if (e === undefined) return false;
    const { ticks } = this.host;
    const goal = this.host.game.world.entities.has(e.target, C.Position) ? this.at(e.target) : this.items().tileOf(e.target);
    if (!this.host.game.world.entities.alive(e.target) || goal < 0 || ticks - e.since > ERRAND_TICKS) {
      this.errands.delete(id);
      this.given.add(e.target);
      return false;
    }
    if (!this.beside(id, goal)) {
      this.send(id, goal);
      e.until = -1;
      return true;
    }
    if (e.until < 0) {
      e.until = ticks + e.ticks;
      this.send(id, this.at(id));
      this.host.game.movement.stopWalking(id);
    }
    if (ticks < e.until) return true;
    this.errands.delete(id);
    this.finish(id, e);
    return false;
  }

  private finish(id: EntityId, e: Errand): void {
    const { game } = this.host;
    const { entities, services } = game.world;
    const items = services.items;
    if (items === null) return;
    if (e.kind === 'bind') this.bind(e.target, id === this.worker('medic') ? id : 0);
    else if (e.kind === 'fetch') this.takeUp(id, e.target);
    else if (e.kind === 'butcher') this.butcher(e.target);
    else if (e.kind === 'beast') {
      this.caged.set(e.target, { holder: id, good: this.newts.get(e.target) as number });
      const tile = this.at(e.target);
      game.movement.stopWalking(e.target);
      game.spatial.remove(e.target, tile);
      entities.remove(e.target, C.Position);
    } else if (e.kind === 'good') {
      const lot = this.lots.get(e.target) as Lot;
      const fits = Math.max(1, Math.floor((CARRY_DWARF - this.load(id)) / lot.weight));
      const item = fits < (entities.get(e.target, C.Item)?.count ?? 1) ? items.split(e.target, fits) : e.target;
      this.lots.set(item, lot);
      items.attachToCarrier(item, id);
    } else items.attachToCarrier(e.target, id);
  }

  /** What the beast gives at home (09 § Butchery), less the meat and the fat, on the ground where it lies. */
  private butcher(corpse: EntityId): void {
    const { world, registry } = this.host.game;
    const row = registry.table<{ id: string; size: number; shell?: boolean; hideValue?: number; butcherParts?: readonly ButcherPart[] }>('creatures')
      .byIndex(world.entities.get(corpse, C.Corpse)?.species ?? 0);
    const tile = this.items().tileOf(corpse);
    this.given.add(corpse);
    if (row === undefined || tile < 0) return;
    const y = butcherYields(row.size, row.shell === true, false, false, false, (row.hideValue ?? 0) > 0);
    const parts: readonly ButcherPart[] = [
      { item: 'raw_hide', material: `${row.id}_hide`, count: y.hide }, { item: 'bone_pile', material: 'bone', count: y.bone },
      { item: 'skull', material: 'skull_bone', count: y.skull }, { item: 'shell_piece', material: `${row.id}_shell`, count: y.shell }, ...butcherParts(row.butcherParts ?? undefined),
    ];
    for (const p of parts) {
      if (p.count <= 0 || !registry.table<{ id: string }>('materials').has(p.material)) continue;
      let k = this.goods.findIndex((g) => g.on === 'beast' && g.good === p.item && g.material === p.material);
      if (k < 0) k = this.goods.push({ what: 'item', good: p.item, material: p.material, count: 0, on: 'beast' }) - 1;
      this.lay(k, p.count, [tile]);
    }
  }

  /** The bleeding stopped; by a medic the wounds are bandaged and clean as well (17's own marks). */
  private bind(id: EntityId, medic: EntityId): void {
    const body = this.host.game.world.entities.get(id, C.Body);
    for (const part of body?.parts ?? []) {
      for (const w of part.wounds) {
        w.bleed = 0;
        if (medic === 0) continue;
        w.bandaged = true;
        w.cleaned = true;
      }
    }
    if (medic === 0) return;
    this.bound.add(id);
    this.host.note('bound', { who: id, by: medic });
  }

  // ---------- loads ----------

  /** What one has goes onto the animals, as far as they have room. */
  private unload(id: EntityId): boolean {
    let any = false;
    for (const it of this.held(id)) {
      const beast = (this.host.input.party.beasts ?? []).find((b) => this.host.game.world.entities.alive(b.id) && b.carries - this.load(b.id) >= this.weightOf(it));
      if (beast === undefined) continue;
      const caged = this.caged.get(it);
      if (caged !== undefined) caged.holder = beast.id;
      else this.host.game.world.services.items?.attachToCarrier(it, beast.id);
      any = true;
    }
    return any;
  }

  /** What one has taken here: goods, the hall's things picked up again, bodies, caged beasts. What he came with is no load. */
  private held(id: EntityId): EntityId[] {
    const own = this.kit.get(id);
    const bodies = new Set(this.host.corpses.values());
    return [
      ...this.items().carriedItems(id).filter((it) => own?.has(it) !== true && (this.lots.has(it) || this.halls.has(it) || bodies.has(it))),
      ...[...this.caged].filter(([, c]) => c.holder === id).map(([newt]) => newt),
    ];
  }

  private weightOf(it: EntityId): number {
    const { world, registry } = this.host.game;
    if (this.caged.has(it)) return CAGED_WEIGHT;
    if (world.entities.has(it, C.Corpse)) return BODY_WEIGHT;
    const item = world.entities.get(it, C.Item);
    return item === undefined ? 0 : weightUnits(registry.table<{ id: string; weight: string }>('items').byIndex(item.type)?.weight ?? 'light') * item.count;
  }

  private load(id: EntityId): number {
    return this.held(id).reduce((sum, it) => sum + this.weightOf(it), 0);
  }

  // ---------- turning back ----------

  /** The turn-back order. Where no holder stands there is nothing to turn from: they go home with what they have. */
  turn(): void {
    if (this.host.standing().length === 0) return this.off();
    this.host.note('turned');
    this.setDown();
    this.go('lift');
    this.rally(this.host.ground.goal, 'hold');
  }

  /** Who can stops the bleeding of one who cannot walk and takes him up; the rest stand over the fallen, until it is done or cannot be. */
  private lift(): void {
    const { ticks } = this.host;
    const lying = this.lying();
    const free = this.fighters().filter((id) => !this.carrying(id));
    if (lying.length === 0 || free.length === 0 || ticks - this.phaseSince >= STAND_OVER_TICKS) {
      for (const id of lying) this.whyLeft.set(id, this.beset(id, 1) ? 'beset' : 'no_arms');
      this.go('home');
      return;
    }
    const sent = new Set<EntityId>();
    for (const who of lying) {
      const by = free.filter((id) => !sent.has(id)).sort((a, b) => this.apart(this.at(a), this.at(who)) - this.apart(this.at(b), this.at(who)) || a - b)[0];
      if (by === undefined) break;
      sent.add(by);
      const e = this.errands.get(by);
      const had = e?.target === who ? e : this.errand('fetch', who, LIFT_TICKS);
      this.errands.set(by, had);
      if (!this.beside(by, this.at(who))) {
        had.until = -1;
        this.send(by, this.at(who));
      } else if (had.until < 0) {
        had.until = ticks + LIFT_TICKS;
        this.send(by, this.at(by));
      } else if (ticks >= had.until) {
        this.errands.delete(by);
        this.bind(who, 0);
        this.takeUp(by, who);
      }
    }
    for (const id of this.host.onFeet()) {
      if (sent.has(id)) continue;
      if (this.carrying(id) || this.host.hands.includes(id)) this.send(id, this.host.ground.camp);
      else this.send(id, this.at(lying[0] as EntityId));
    }
  }

  /** The fallen who are in nobody's arms and not given up. */
  private lying(): EntityId[] {
    return this.down().filter((id) => !this.inArms.has(id) && !this.whyLeft.has(id));
  }

  private carrying(id: EntityId): boolean {
    for (const by of this.inArms.values()) if (by === id) return true;
    return false;
  }

  /** Everybody goes, striking what comes beside him, and nobody stays to fight. Those with a comrade in their arms are not left behind. */
  private goHome(): void {
    const { edge } = this.host.ground;
    // One who falls on the way is gone back for.
    if (this.lying().length > 0 && this.fighters().some((id) => !this.carrying(id))) {
      this.go('lift');
      return;
    }
    const last = Math.max(-1, ...[...this.inArms.values()].map((id) => this.toEdge(this.at(id))));
    for (const id of this.host.onFeet()) {
      const waits = !this.carrying(id) && !this.host.hands.includes(id) && this.toEdge(this.at(id)) < last - 2;
      this.send(id, waits ? this.at(id) : edge);
    }
    this.lead(edge);
    this.offTheMap();
  }

  /** 27 § The fight, *Turning back*: a beast goes no farther than its den after those who are leaving, and then goes back to its lair. */
  private beastsLetGo(): void {
    const awake = this.host.onFeet().map((id) => this.at(id));
    for (const id of this.host.standing()) {
      const h = this.hostile(id);
      const lair = this.lairs.get(id) as TileIndex;
      // A people under a captain has its own mind (18 § Party AI).
      if (h === undefined || h.role !== 'cavern_monster' || this.asleep.has(id)) continue;
      if (!this.letGo.has(id)) {
        if (this.apart(this.at(id), lair) <= DEN_LEASH && awake.some((t) => this.apart(t, lair) <= DEN_LEASH)) continue;
        this.letGo.add(id);
        h.behaviorState = 'asleep';
        h.quiet = true;
        this.host.game.world.services.combat?.clearTarget(id);
      }
      if (this.at(id) !== lair) this.walk(id, lair);
      else if (h.behaviorState === 'asleep' && !awake.some((t) => this.apart(t, lair) <= VAULT_GUARDIAN_REACH + 1)) {
        h.behaviorState = 'wander';
        delete h.quiet;
      }
    }
  }

  // ---------- going home ----------

  private off(): void {
    for (const t of this.takings().slice(0, 3)) this.host.note('took', { what: t.good, ...(t.material === undefined ? {} : { material: t.material }), n: t.count });
    this.go('off');
  }

  /** Together, and nobody is left on ground that is theirs: who cannot walk goes on somebody's back or over a mule's. */
  private goOff(): void {
    const { edge } = this.host.ground;
    const awake = this.host.onFeet();
    for (const who of this.down()) {
      const by = awake.find((id) => !this.carrying(id)) ?? awake[0];
      if (by !== undefined && !this.inArms.has(who)) this.takeUp(by, who, false);
    }
    const last = Math.max(-1, ...awake.map((id) => this.toEdge(this.at(id))));
    for (const id of awake) this.send(id, this.toEdge(this.at(id)) >= last - 12 ? edge : this.at(id));
    this.lead(edge);
    this.offTheMap();
  }

  private offTheMap(): void {
    const { map, world } = this.host.game;
    const atEdge = (id: EntityId): boolean => map.yOf(this.at(id)) >= POCKET_H - 2 && map.zOf(this.at(id)) === map.zOf(this.host.ground.edge);
    // A mule is led off with the first of them, not left standing there.
    if (this.host.people.some((id) => world.entities.alive(id) && !world.entities.has(id, C.Position))) {
      for (const id of this.host.animals) if (world.entities.alive(id) && world.entities.has(id, C.Position) && atEdge(id)) this.host.leave(id);
    }
    for (const id of this.host.onFeet()) {
      if (!atEdge(id)) continue;
      for (const [who, by] of [...this.inArms]) {
        if (by !== id) continue;
        this.inArms.delete(who);
        this.host.leave(who);
      }
      this.host.leave(id);
    }
  }

  private lead(tile: TileIndex): void {
    for (const id of this.host.animals) if (this.host.game.world.entities.has(id, C.Position)) this.walk(id, tile);
  }

  // ---------- comrades ----------

  private takeUp(by: EntityId, who: EntityId, told = true): void {
    if (this.inArms.has(who) || this.host.game.world.entities.get(who, C.Body)?.conscious !== false) return;
    this.inArms.set(who, by);
    this.carriedBy.set(who, by);
    if (told) this.host.note('lifted', { who, by });
  }

  /** One in somebody's arms is where that one is. It ends when either falls or the carried one wakes, and when the ground is theirs, at the camp. */
  private carryAlong(): void {
    const { movement, world } = this.host.game;
    const { combat } = world.services;
    for (const [who, by] of [...this.inArms]) {
      if (!world.entities.alive(who) || !this.awake(by) || this.awake(who)) {
        this.inArms.delete(who);
        this.carriedBy.delete(who);
        continue;
      }
      if (this.at(who) !== this.at(by)) movement.teleport(who, this.at(by));
      // What went for the one who is carried goes for the one who carries him.
      for (const h of this.host.holders) if ((combat?.targetOf(h) ?? 0) === who) combat?.setTarget(h, by);
      if (this.phase !== 'take') continue;
      if (this.atCamp(by)) this.inArms.delete(who);
      else this.send(by, this.host.ground.camp);
    }
  }

  /** Those of the party who lie on the ground alive. */
  private down(): EntityId[] {
    const { entities } = this.host.game.world;
    return this.host.people.filter((id) => entities.alive(id) && entities.has(id, C.Position) && entities.get(id, C.Body)?.conscious === false);
  }

  private bleeds(id: EntityId): boolean {
    return this.host.game.world.entities.get(id, C.Body)?.parts.some((p) => p.wounds.some((w) => w.bleed > 0 && !w.bandaged)) === true;
  }

  /** Whether a holder is up within some tiles of one. */
  private beset(id: EntityId, tiles: number): boolean {
    return this.host.standing().some((h) => !this.asleep.has(h) && this.apart(this.at(h), this.at(id)) <= tiles);
  }

  /** Hurt enough to be a patient at home (17): such a one carries nothing. */
  private hurt(id: EntityId): boolean {
    return this.host.game.world.readers.of<HealthReader>('17').isPatient(id);
  }

  // ---------- the end ----------

  /** Nobody bleeds to death on the road: what a comrade can stop is stopped, and a medic who came away binds the rest. */
  bindForTheRoad(home: readonly EntityId[]): void {
    const { entities } = this.host.game.world;
    const medic = this.worker('medic');
    const has = medic !== undefined && home.includes(medic) && entities.get(medic, C.Body)?.conscious !== false;
    for (const id of home) {
      for (const part of entities.get(id, C.Body)?.parts ?? []) {
        for (const w of part.wounds) {
          w.bleed = 0;
          if (!has || w.bandaged) continue;
          w.bandaged = true;
          w.cleaned = true;
          this.bound.add(id);
        }
      }
    }
  }

  /** What has been taken and is with `who` (anybody of the party, if not said), what was to be taken first first. */
  takings(who?: readonly EntityId[]): PocketTaking[] {
    const out: PocketTaking[] = [];
    for (const [k, count] of this.counts(who)) {
      const { what, good = '', material } = this.goods[k] as PocketGood;
      const at = out.findIndex((t) => t.what === what && t.good === good && t.material === material);
      // The bones of the heap and of the beasts are one good.
      if (at >= 0) out[at] = { ...(out[at] as PocketTaking), count: (out[at] as PocketTaking).count + count };
      else out.push({ what, good, ...(material === undefined ? {} : { material }), count });
    }
    return out;
  }

  /** Whether a thing is one of the place's goods, or of the beasts'. */
  isGood(id: EntityId): boolean {
    return this.lots.has(id);
  }

  private counts(who: readonly EntityId[] = [...this.host.people, ...this.host.animals]): [number, number][] {
    const by = new Map<number, number>();
    for (const [item, lot] of this.lots) {
      const it = this.host.game.world.entities.get(item, C.Item);
      if (it !== undefined && it.carriedBy !== 0 && who.includes(it.carriedBy)) by.set(lot.good, (by.get(lot.good) ?? 0) + it.count);
    }
    for (const c of this.caged.values()) if (who.includes(c.holder)) by.set(c.good, (by.get(c.good) ?? 0) + 1);
    return [...by].sort((a, b) => this.before(a[0], b[0]));
  }

  /** The place's goods less what went with `who`. */
  remains(who: readonly EntityId[]): PocketGood[] {
    const gone = new Map(this.counts(who));
    return (this.host.input.goods ?? []).map((g, k) => ({ ...g, count: g.count - (gone.get(k) ?? 0) }));
  }

  /** The party's dead whose bodies went with `who`. */
  bodies(who: readonly EntityId[]): EntityId[] {
    return this.host.people.filter((id) => who.includes(this.host.game.world.entities.get(this.host.corpses.get(id) ?? 0, C.Item)?.carriedBy ?? 0));
  }

  // ---------- posting and walking ----------

  private hostile(id: EntityId): Hostile | undefined {
    return this.host.game.world.entities.get(id, C.Hostile);
  }

  private items(): ItemsReader {
    return this.host.game.world.readers.of<ItemsReader>('13');
  }

  private onGround(id: EntityId): boolean {
    const it = this.host.game.world.entities.get(id, C.Item);
    return it !== undefined && it.carriedBy === 0 && it.containerId === 0;
  }

  private at(id: EntityId): TileIndex {
    return this.host.game.movement.tileOf(id);
  }

  /** Tiles from one to another, levels apart. */
  private apart(a: TileIndex, b: TileIndex): number {
    const { map } = this.host.game;
    return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)));
  }

  private beside(id: EntityId, tile: TileIndex): boolean {
    const { map } = this.host.game;
    return map.zOf(this.at(id)) === map.zOf(tile) && this.apart(this.at(id), tile) <= 1;
  }

  private atCamp(id: EntityId): boolean {
    const { map } = this.host.game;
    const { camp } = this.host.ground;
    return map.zOf(this.at(id)) === map.zOf(camp) && this.apart(this.at(id), camp) <= GATHER_TILES;
  }

  private awake(id: EntityId): boolean {
    const { entities } = this.host.game.world;
    return entities.alive(id) && entities.has(id, C.Position) && entities.get(id, C.Body)?.conscious !== false;
  }

  private worker(work: PocketWork): EntityId | undefined {
    return (this.host.input.party.works ?? []).find((w) => w.work === work)?.id;
  }

  private walk(id: EntityId, tile: TileIndex): void {
    const { game } = this.host;
    game.movement.walkTo(id, tile, 'combat', { tick: game.tick, emit: (e) => { game.world.emit(e); } });
  }

  /** The post of everybody who goes with his squad; the hands keep theirs. */
  private station(tile: TileIndex): void {
    for (const id of this.host.squads) {
      const squad = this.host.game.world.entities.get(id, C.Squad);
      if (squad !== undefined) squad.station = tile;
    }
  }

  /** Back into the squads they came in, and post them. */
  private rally(tile: TileIndex, stance: 'hold' | 'pursue'): void {
    const { entities, services } = this.host.game.world;
    for (const [id, own] of [...this.solo]) {
      if (this.host.hands.includes(id)) continue;
      this.solo.delete(id);
      if (entities.alive(own)) entities.destroy(own);
      const home = this.homeSquad.get(id) as EntityId;
      const squad = entities.get(home, C.Squad);
      const soldier = entities.get(id, C.Soldier);
      if (squad === undefined || soldier === undefined) continue;
      squad.members = [...squad.members, id].sort((a, b) => a - b);
      entities.add(id, C.Soldier, { ...soldier, squadId: home });
    }
    this.station(tile);
    for (const id of this.host.squads) {
      const squad = entities.get(id, C.Squad);
      if (squad !== undefined) squad.stance = stance;
    }
    for (const id of this.fighters()) {
      const soldier = entities.get(id, C.Soldier);
      if (soldier !== undefined) entities.add(id, C.Soldier, { ...soldier, stance });
      services.combat?.clearTarget(id);
      this.host.game.movement.stopWalking(id);
    }
  }

  /** One goes his own way, on hold: he strikes what is beside him and goes for nobody. */
  private send(id: EntityId, tile: TileIndex): void {
    const { entities } = this.host.game.world;
    let own = this.solo.get(id);
    if (own === undefined) {
      const soldier = entities.get(id, C.Soldier);
      if (soldier === undefined) return;
      const squad = entities.get(soldier.squadId, C.Squad);
      if (squad !== undefined) squad.members = squad.members.filter((m) => m !== id);
      this.homeSquad.set(id, soldier.squadId);
      own = entities.create('squad');
      entities.add(own, C.Squad, {
        name: '', leaderId: id, members: [id], mode: 'active', station: tile, patrol: null, equipment: { weaponClass: 'any', armor: 'any', ranged: false },
        orders: [], barracksZoneId: 0, stance: 'hold',
      });
      entities.add(id, C.Soldier, { ...soldier, squadId: own, stance: 'hold' });
      this.solo.set(id, own);
    }
    const squad = entities.get(own, C.Squad);
    if (squad !== undefined) squad.station = tile;
    if (this.at(id) !== tile) this.walk(id, tile);
  }

  /** Steps from a tile to the edge the party came by, worked out once: the ground does not change. */
  private toEdge(tile: TileIndex): number {
    this.steps ??= this.stepsFrom(this.host.ground.edge);
    return this.steps[tile] ?? -1;
  }

  private stepsFrom(start: TileIndex): Int32Array {
    const { map, pathing } = this.host.game;
    const steps = new Int32Array(map.kind.length).fill(-1);
    steps[start] = 0;
    let ring = [start];
    for (let far = 1; ring.length > 0; far += 1) {
      const next: TileIndex[] = [];
      for (const t of ring) {
        const about = map.neighbors8(t);
        // Up from a ramp to the level above, and down from its lip.
        if (map.kind[t] === TileKind.Ramp && map.zOf(t) + 1 < map.d) about.push(...map.neighbors8(map.above(t)));
        for (const n of map.neighbors8(t)) if (n >= 0 && map.kind[n] === TileKind.Open && map.zOf(n) > 0 && map.kind[map.below(n)] === TileKind.Ramp) about.push(map.below(n));
        for (const n of about) {
          if (n < 0 || steps[n] !== -1 || !pathing.graph.passable(n, 'walker')) continue;
          steps[n] = far;
          next.push(n);
        }
      }
      ring = next;
    }
    return steps;
  }
}
