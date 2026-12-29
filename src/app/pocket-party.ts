/**
 * What the party does on the small map (`02-systems/27-sorties.md` § The fight): how it goes in, who hears it, what it
 * takes, when it turns, and who carries whom. The blows, the wounds and the ways are 16's, 17's and 22's; this only posts
 * the squads, as a player's orders do, and sends whoever has an errand of his own.
 */

import { C, ItemFlag, type Hostile, type Item } from '@core/components';
import { TileKind } from '@core/map3d';
import { POCKET_H, type LeftWhy, type PocketCaptive, type PocketGood, type PocketHolder, type PocketInput, type PocketMarks, type PocketMoment, type PocketOurs, type PocketTaking, type PocketWork } from '@core/pocket';
import { RngStream, seedFor } from '@core/rng';
import type { EntityId, TileIndex } from '@core/types';
import { butcherParts, butcherYields, type ButcherPart } from '@systems/foraging/butcher';
import type { HealthReader } from '@systems/health/reader';
import type { ItemsReader } from '@systems/items/reader';
import { itemValue, weightUnits } from '@systems/items/value';
import { stolenGoods } from '@systems/sorties/camp';
import {
  BIND_TICKS, CAGE_TICKS, CARRY_DWARF, DEN_LEASH, FREE_TICKS, GATHER_TICKS, GATHER_TILES, HEAR_TILES, LAIR_EARS, LEAD_TICKS, LIFT_TICKS, LISTEN_TICKS, LOUD_FIGHT, LOUD_METAL,
  LOUD_SOFT, HOLD_TAKE_UNTIL, MOUND_FIT_PERCENT, MOUND_UNTIL, PRODUCT_TAKE_TICKS, ROCK_LOOSE_PERCENT, ROCK_TAKE_TICKS, SEARCH_TICKS, STANCH_TICKS, STAND_OVER_TICKS, STRIP_TICKS, TAKE_TICKS, TAKE_UNTIL, UPROAR_TILES,
} from '@systems/sorties/fight';
import type { Ground } from '@systems/sorties/ground-cave';
import { artWorth } from '@systems/sorties/old-things';
import { VAULT_GUARDIAN_REACH } from '@systems/threats/constants';
import type { HeadlessGame } from './headless';
import { BeastsAtHome } from './pocket-beasts';
import { GarrisonConduct } from './pocket-garrison';
import { HoldConduct } from './pocket-hold';
import { OldGround } from './pocket-old';

/** What the party needs of the pocket it runs on. */
export interface PartyHost {
  readonly game: HeadlessGame;
  readonly input: PocketInput;
  readonly ground: Ground;
  /** Everybody who came, and of them those who stay at the camp. */
  readonly people: readonly EntityId[];
  readonly hands: readonly EntityId[];
  readonly animals: readonly EntityId[];
  /** Who is or was up there, or asleep: whoever rises later comes to the end of it. */
  readonly holders: readonly EntityId[];
  holderOf(id: EntityId): PocketHolder | undefined;
  /** The squads they came in. */
  readonly squads: readonly EntityId[];
  /** Who died here, and its corpse. */
  readonly corpses: ReadonlyMap<EntityId, EntityId>;
  readonly ticks: number;
  /** The people who hold the place have broken (18 § Morale). */
  readonly broke: boolean;
  /** Of the party on the map, those awake. */
  onFeet(): EntityId[];
  /** The holders still up on the ground. */
  standing(): EntityId[];
  /** A mound is open, and whoever lies in it is there. */
  opened(grave: number): void;
  leave(id: EntityId): void;
  /** Off the ground, and not home. */
  takeOff(id: EntityId): void;
  note(kind: PocketMoment['kind'], more?: Omit<PocketMoment, 'at' | 'kind'>): void;
}

/** `in`: on the way to the holders; `steal`: a sneak at work; `take`: the ground is theirs; `lift`, `home`: turned back; `off`: done, and going. */
export type PartyPhase = 'in' | 'steal' | 'fight' | 'take' | 'lift' | 'home' | 'off';

type ErrandKind = 'bind' | 'fetch' | 'free' | 'thing' | 'body' | 'good' | 'beast' | 'butcher' | 'strip' | 'lead' | 'dig';
/** The `target` of a `dig` is no entity: the way that is shut, by its place in the ground's list, as `-(k + 1)`. */
interface Errand { readonly kind: ErrandKind; readonly target: EntityId; readonly ticks: number; readonly since: number; until: number }
interface Lot { readonly good: number; readonly weight: number }
/** A good of the place, or one that came of another: the arms of the fallen, the stolen goods of row `from`, each worth `each`; or the hall's own, row `ours` of the record's. */
interface Good extends PocketGood { readonly stone?: string; readonly from?: number; readonly each?: number; readonly ours?: number }

/** An errand nobody could end in this long is given up. */
const ERRAND_TICKS = 700;
/** So long one stays at a fall of stone. */
const DIG_GIVEN_UP = 1200;
/** A caged beast's weight: its cage's. */
const CAGED_WEIGHT = 3;
const BODY_WEIGHT = 10;
/** The stone of a wand counts for this many times its value, when goods are chosen from. */
const WAND_STONE_WORTH = 10;

export class PartyConduct {
  phase: PartyPhase = 'in';
  /** It is on its way home by the order to turn back. */
  turnedBack = false;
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
  private readonly goods: Good[];
  /** What is still in the rock, by good. */
  private readonly inRock = new Map<number, number>();
  /** Beasts in the pen, by good; and by whom each is led. */
  private readonly herd = new Map<EntityId, number>();
  private readonly led = new Map<EntityId, EntityId>();
  /** Who sits in the cage, and who of them has been let out. */
  private readonly captives = new Map<EntityId, PocketCaptive>();
  private readonly loose = new Set<EntityId>();
  private readonly garrison: GarrisonConduct;
  private readonly old: OldGround;
  private readonly beasts: BeastsAtHome;
  /** At a hold: its wall, and the ways through it. */
  private readonly hold: HoldConduct | null = null;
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
    for (const id of host.holders) this.meet(id);
    this.old = new OldGround(host, this.rng);
    this.beasts = new BeastsAtHome(host);
    this.old.setTraps();
    this.garrison = new GarrisonConduct(host, this.rng, this.asleep, {
      metal: (id) => this.wearsMetal(id),
      alarm: (id, by) => { if (!this.seen) this.foundOut(by, id); else this.rouse(id, by); },
      lying: () => this.down().filter((id) => !this.inArms.has(id)),
      seize: (id, by) => { this.seize(id, by); },
      wake: (id, by) => { this.wake(id, by); },
      overlooks: (from, to) => this.hold?.reaches(from, to) === true,
    });
    if (host.ground.hold !== undefined) {
      this.hold = new HoldConduct(host, host.ground.hold, this.rng, {
        garrison: this.garrison, fighters: () => this.fighters(), hurt: (id) => this.hurt(id), miner: () => this.worker('miner'),
        send: (id, tile) => { this.send(id, tile); }, spotted: (by, dwarf) => { this.rouse(by, dwarf); }, opened: () => { this.wayOpen(); },
      });
    }
    for (const id of [...host.people, ...host.animals]) this.kit.set(id, new Set(this.items().carriedItems(id)));
    this.goods = [...(host.input.goods ?? [])];
    this.layGoods();
    this.layOurs();
    const cage = host.ground.spots['cage'] ?? [host.ground.goal];
    for (const captive of host.input.captives ?? []) this.captives.set(this.standing(captive.species, cage[0] as TileIndex), captive);
    host.note('in', { n: host.people.length - host.hands.length });
  }

  private meet(id: EntityId): void {
    this.lairs.set(id, this.at(id));
    const h = this.hostile(id);
    if (h?.behaviorState !== 'asleep') return;
    this.asleep.add(id);
    // Nobody strikes at what he is stealing past (16 § Targeting: what is let be).
    if (!this.seen) h.quiet = true;
  }

  /** The dead have risen, or lie in the mound that was just opened. To those who came to fight it is a fight. */
  met(ids: readonly EntityId[]): void {
    for (const id of ids) this.meet(id);
    if (ids.every((id) => this.asleep.has(id))) return;
    this.host.note('rose', { who: ids[0] as EntityId, n: ids.length, what: this.speciesOf(ids[0] as EntityId) });
    if (this.phase !== 'in' && this.phase !== 'take') return;
    // What came out of the last mound is no load to fight with; what came out of a vault is.
    if (this.host.input.ground.kind !== 'mounds') this.setDown();
    this.go('fight');
    this.rally(this.at(ids[0] as EntityId), 'pursue');
  }

  /** A trap has gone off under somebody. */
  sprung(trap: EntityId, who: EntityId): void {
    const what = this.old.trapOf(trap);
    if (what === undefined) return;
    this.old.sprung(trap);
    if (this.host.people.includes(who)) this.host.note('trap', { who, what });
  }

  /** What an earlier raid left of the ground, and this one: `quiet`, the mounds whose dead it slew. */
  marks(quiet: readonly number[]): PocketMarks | undefined {
    return this.old.marks(quiet);
  }

  // ---------- what lies there ----------

  private layGoods(): void {
    const { game, ground } = this.host;
    const creatures = game.registry.table<{ id: string }>('creatures');
    const inRock = this.goods.flatMap((g, k) => (g.what === 'item' && g.on === 'rock' ? [k] : []));
    this.goods.slice().forEach((g, k) => {
      const at = (g.grave === undefined ? undefined : ground.chambers?.[g.grave]) ?? ground.spots[g.on] ?? [ground.goal];
      if (g.what === 'animal' && creatures.has(g.good ?? '')) {
        for (let n = 0; n < g.count; n += 1) (g.on === 'pen' || g.on === 'pens' ? this.herd : this.newts).set(this.standing(g.good as string, at[(n * 3) % at.length] as TileIndex), k);
      } else if (g.what === 'stolen') {
        for (const ware of stolenGoods(g.count, `${this.host.input.ground.seed}|${k}`, game.registry)) {
          this.lay(this.goods.push({ what: 'item', good: ware.good, material: ware.material, count: 0, on: g.on, from: k, each: ware.each }) - 1, ware.count, at);
        }
      } else if (g.what === 'item' && g.on === 'rock') {
        const loose = Math.min(g.count, Math.max(1, Math.floor((g.count * ROCK_LOOSE_PERCENT) / 100)));
        this.inRock.set(k, g.count - loose);
        ground.veins.forEach((wall, v) => { if (inRock[v % inRock.length] === k) game.map.setMaterial(wall, this.material(g)); });
        this.lay(k, loose, at);
      } else if (g.what === 'item' || g.what === 'grave' || (g.what === 'artifact' && g.on !== 'captain')) this.lay(k, g.count, at);
    });
  }

  /** What was the hall's lies with what the holders have, and an animal of ours stands by theirs. */
  private layOurs(): void {
    const { ground, input } = this.host;
    const hoard = ground.spots['hoard'] ?? ground.spots['heap'] ?? [ground.goal];
    (input.ours ?? []).forEach(({ key: _key, what, name: _name, ...ours }, n) => {
      const on = what === 'animal' ? 'pen' : 'hoard';
      const k = this.goods.push({ ...ours, what: what === 'animal' ? 'animal' : 'item', on, ours: n }) - 1;
      if (what === 'animal') this.herd.set(this.standing(ours.good, (ground.spots['pen'] ?? hoard)[0] as TileIndex), k);
      else this.lay(k, ours.count, hoard, what === 'body' ? BODY_WEIGHT : undefined);
    });
  }

  /** A creature that stays where it is and is nobody's foe: a newt too warm to run, a beast in its pen, a captive. */
  private standing(species: string, tile: TileIndex): EntityId {
    const { registry, world } = this.host.game;
    const id = world.services.spawn.creature(registry.table<{ id: string }>('creatures').index(species), tile, 'wild');
    world.entities.remove(id, C.Wild);
    return id;
  }

  private material(g: PocketGood): number {
    const table = this.host.game.registry.table<{ id: string }>('materials');
    return table.has(g.material ?? '') ? table.index(g.material as string) : 0;
  }

  /** Lay some of a good down about some tiles, in piles that one can carry, so that several can take of it at once. It is nobody's kit: no squad looks to it for its own. */
  private lay(k: number, count: number, at: readonly TileIndex[], weight?: number): void {
    const { game } = this.host;
    const g = this.goods[k] as Good;
    const types = game.registry.table<{ id: string; stack: number; weight: string }>('items');
    const row = types.byId(g.good ?? '');
    if (row === undefined) return;
    const each = weight ?? weightUnits(row.weight);
    const pile = Math.max(1, Math.min(row.stack, Math.floor(CARRY_DWARF / each)));
    for (let left = count, n = k; left > 0; n += 1) {
      const some = Math.min(left, pile);
      const id = game.world.services.spawn.item(types.index(row.id), this.material(g), at[n % at.length] as TileIndex, some, (g.quality ?? 1) as Item['quality'], ItemFlag.Forbidden);
      this.lots.set(id, { good: k, weight: each });
      left -= some;
    }
  }

  // ---------- one tick ----------

  step(): void {
    if (this.turnedBack && this.host.broke && this.fighters().length > 0) this.back();
    this.listen();
    this.garrison.step(this.seen);
    this.hold?.step(this.phase === 'fight');
    this.beasts.step();
    if (this.phase === 'fight') this.beasts.roof((id) => this.wearsMetal(id));
    // One that is up already knows of them as soon as it is near.
    if (!this.seen) {
      const by = this.fighters().find((id) => this.beset(id, HEAR_TILES));
      if (by !== undefined) this.foundOut(by);
    }
    const trap = this.old.look(!this.seen);
    if (trap !== undefined) {
      if (!trap.known) this.host.note('trap_seen', { who: trap.by, what: trap.type });
      this.lay(this.goods.push({ what: 'item', good: 'mechanism', material: 'granite', count: 0, on: 'room' }) - 1, 1, [trap.tile]);
    }
    this.carryAlong();
    this.followAlong();
    // A blow struck as he was bound may still tell on a prisoner; they see to that too.
    for (const id of this.seized.keys()) if (this.bleeds(id)) this.bind(id, 0);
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
        const holder = this.host.holderOf(id);
        const great = holder?.kind === 'beast' && holder.great === true;
        // Gold clinks: whoever carries of the heap is as loud as one in mail.
        const clinks = this.wearsMetal(dwarf) || (great && this.load(dwarf) > 0);
        const loudness = loud ? LOUD_FIGHT : (great ? LAIR_EARS : 1) * (clinks ? LOUD_METAL : LOUD_SOFT);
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
      h.behaviorState = h.post === undefined ? 'wander' : 'garrison';
      delete h.quiet;
    }
    const what = this.speciesOf(id);
    if (!this.wokeTold && !this.garrison.alarmed) this.host.note('woke', { who: id, by, what, ...(how === undefined ? {} : { how }) });
    this.wokeTold = true;
    if (!this.seen) this.foundOut(by, id);
    if (this.asleep.size === 0 && !this.upTold && this.host.holders.length > 1) {
      this.upTold = true;
      this.host.note('all_up', { n: this.host.standing().length, what });
    }
  }

  private speciesOf(id: EntityId): string {
    return this.host.holderOf(id)?.species ?? '';
  }

  /** The one that found them wakes the rest. What they hold is set down, those outside come in, and the sneak goes on as a storm does. */
  private foundOut(by: EntityId, first: EntityId = 0): void {
    this.seen = true;
    this.host.note('seen', { who: by });
    this.rouse(first, by);
    // Who came to steal from the dead, or from what no party of thieves can fight, runs with what he has in his hands.
    const { kind } = this.host.input.ground;
    if (kind === 'mounds' || kind === 'lair') {
      this.turnedBack = true;
      this.host.note('ran');
      this.go('home');
      this.rally(this.host.ground.camp, 'hold');
      return;
    }
    this.setDown();
    this.go('fight');
    this.rally(this.host.ground.goal, 'pursue');
  }

  /** Beasts are up at once; people have to find their boots. */
  private rouse(first: EntityId, by: EntityId): void {
    this.garrison.toArms(first, by);
    for (const id of [...this.asleep]) if (this.hostile(id)?.post === undefined) this.wake(id, by);
  }

  /** A blow that wakes a sleeper of a people; a beast's waking is 18's. */
  struck(id: EntityId, by: EntityId): void {
    this.garrison.struck(id);
    if (this.asleep.has(id) && this.hostile(id)?.post !== undefined) this.wake(id, by);
  }

  /** Everybody on his feet puts down what he took here. */
  private setDown(): void {
    for (const id of this.host.onFeet()) {
      for (const it of this.held(id)) {
        if (this.caged.has(it)) this.uncage(it, this.at(id));
        else this.host.game.world.services.items?.dropAt(it, this.at(id));
      }
    }
  }

  /** A cage set down lies there with its beast in it, to be taken up again like any other of the place's. */
  private uncage(beast: EntityId, tile: TileIndex): void {
    this.caged.delete(beast);
    this.host.game.movement.teleport(beast, tile);
  }

  // ---------- going in ----------

  /** The gathering places on the way in: a sneak comes by the narrow gap, where there is one. */
  private wayIn(): readonly TileIndex[] {
    const { ground, input } = this.host;
    return input.way === 'sneak' ? ground.byNight ?? ground.way : ground.way;
  }

  /** From one gathering place to the next, together: the last is waited for a while, and nobody goes on past a foe. */
  private goIn(): void {
    const { ground, ticks } = this.host;
    const { map, world } = this.host.game;
    const spot = this.wayIn()[this.leg];
    if (spot === undefined) {
      if (this.hold?.shut === true) return this.hold.work();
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
    if (this.seen && this.hold?.shut !== true && fighters.some((id) => (world.services.combat?.targetOf(id) ?? 0) !== 0)) {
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

  /** The gate of a hold is down, or a rope hangs from its wall. */
  private wayOpen(): void {
    this.steps = null;
    if (!this.seen) return;
    this.go('fight');
    this.rally(this.host.ground.goal, 'pursue');
  }

  /** Those who came to fight and are on their feet. */
  private fighters(): EntityId[] {
    return this.host.onFeet().filter((id) => !this.host.hands.includes(id));
  }

  // ---------- the fight ----------

  private fight(): void {
    if (this.hold?.shut === true) return this.hold.work();
    const { ticks } = this.host;
    const up = this.host.standing();
    if (up.length === 0) {
      if (this.host.holders.length > 0) this.host.note('held');
      this.release();
      this.trophies();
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
        const next = this.nextGood(id, true) ?? this.nextFall(id);
        if (next !== undefined) {
          this.errands.set(id, next);
          busy += 1;
          continue;
        }
        // Whoever has nothing yet waits while others dig.
        if (this.held(id).length > 0 || this.crews().size === 0) this.done.add(id);
      }
      idle.push(id);
    }
    let inside = busy;
    for (const id of idle) {
      if (this.atCamp(id)) continue;
      inside += 1;
      if (busy > 0 && this.held(id).length === 0) this.send(id, this.wayIn().at(-1) as TileIndex);
      else this.send(id, ground.camp);
    }
    if (inside === 0) this.off();
  }

  // ---------- what is shut ----------

  /** How many are at each way that is shut. */
  private crews(): Map<number, number> {
    const out = new Map<number, number>();
    for (const [id, e] of this.errands) if (e.kind === 'dig' && this.awake(id)) out.set(-e.target - 1, (out.get(-e.target - 1) ?? 0) + 1);
    return out;
  }

  /**
   * The way that one with his hands free helps to dig open. An old hall's are dug side by side. The mounds are opened one
   * after another, and by day no other is while too many are hurt, or while anything lies by an open one still.
   */
  private nextFall(id: EntityId): Errand | undefined {
    const shut = this.old.shut();
    if (shut.length === 0 || this.hurt(id) || this.carrying(id) || this.load(id) >= this.arms(id)) return undefined;
    const crews = this.crews();
    let at = shut;
    if (this.host.input.ground.kind === 'mounds') {
      const begun = [...crews.keys()][0];
      const fighters = this.host.people.filter((p) => !this.host.hands.includes(p));
      if (begun === undefined && this.seen && this.host.ticks > MOUND_UNTIL) return undefined;
      if (begun === undefined && fighters.filter((p) => this.awake(p) && !this.hurt(p)).length * 100 < fighters.length * MOUND_FIT_PERCENT) return undefined;
      at = [begun ?? shut[0] as number];
    }
    // The miner, who is worth four of them, has his place at the first.
    const miner = this.worker('miner');
    const waited = miner !== undefined && miner !== id && this.awake(miner) && !this.hurt(miner) && this.errands.get(miner)?.kind !== 'dig';
    const k = this.old.next(crews, at, waited ? 1 : 0);
    return k === undefined ? undefined : this.errand('dig', -(k + 1), 0);
  }

  /** One tick at a fall: each has a place of his own to stand. */
  private dig(id: EntityId, e: Errand): boolean {
    const k = -e.target - 1;
    const fall = this.old.fall(k);
    if (fall === undefined || this.old.isDug(k) || this.host.ticks - e.since > DIG_GIVEN_UP) {
      this.errands.delete(id);
      return false;
    }
    const crew = [...this.errands].filter(([who, x]) => x.kind === 'dig' && x.target === e.target && this.awake(who)).map(([who]) => who).sort((a, b) => a - b);
    const stand = fall.stand[crew.indexOf(id) % fall.stand.length] as TileIndex;
    if (this.at(id) !== stand && !fall.tiles.some((t) => this.beside(id, t))) {
      this.send(id, stand);
      return true;
    }
    if (!this.old.dig(k, id === this.worker('miner'), !this.seen)) return true;
    this.steps = null;
    for (const who of crew) this.errands.delete(who);
    this.host.note('dug', { who: id, what: fall.opens, n: crew.length });
    if (fall.opens === 'mound') this.host.opened(k);
    return true;
  }

  /** What a great beast was worth the killing for: it lies where the beast fell. */
  private trophies(): void {
    if (!this.goods.some((g) => g.what === 'trophy')) return;
    const { registry, world } = this.host.game;
    const items = world.services.items;
    const [types, materials] = [registry.table<{ id: string; weight: string }>('items'), registry.table<{ id: string }>('materials')];
    for (const it of [...world.entities.with(C.Item)]) {
      const item = world.entities.get(it, C.Item);
      if (item === undefined || this.halls.has(it) || this.lots.has(it) || world.entities.has(it, C.Corpse) || (item.carriedBy !== 0 && !world.entities.has(item.carriedBy, C.Corpse))) continue;
      const row = types.byIndex(item.type);
      if (row === undefined || !(this.host.holders.some((h) => this.remainsOf(h).includes(row.id)))) continue;
      const tile = this.items().tileOf(it);
      const material = materials.byIndex(item.material)?.id ?? '';
      let k = this.goods.findIndex((g) => g.on === 'beast' && g.good === row.id && g.material === material);
      if (k < 0) k = this.goods.push({ what: 'item', good: row.id, material, count: 0, on: 'beast' }) - 1;
      if (item.carriedBy !== 0) items?.dropAt(it, tile);
      items?.setFlag(it, ItemFlag.Forbidden, true);
      this.lots.set(it, { good: k, weight: weightUnits(row.weight) });
    }
  }

  private remainsOf(holder: EntityId): readonly string[] {
    return (this.host.game.registry.table<{ id: string; remains?: readonly { item: string }[] }>('creatures').byId(this.speciesOf(holder))?.remains ?? []).map((r) => r.item);
  }

  // ---------- when the ground is theirs ----------

  private get takeUntil(): number {
    return this.hold === null ? TAKE_UNTIL : HOLD_TAKE_UNTIL;
  }

  private take(): void {
    const { ground, ticks } = this.host;
    this.mine(ticks >= this.takeUntil);
    // What one who has fallen was at is anybody's again.
    for (const id of [...this.errands.keys()]) if (!this.awake(id)) this.errands.delete(id);
    for (const [beast, leader] of [...this.led]) if (!this.awake(leader)) this.led.delete(beast);
    this.tendFirst();
    let busy = this.mining !== null;
    const bearers = new Set(this.inArms.values());
    // The sound choose first: they can carry the whole of it.
    const up = this.host.onFeet();
    for (const id of [...up.filter((p) => !this.hurt(p)), ...up.filter((p) => this.hurt(p))]) {
      if (bearers.has(id)) { busy = true; continue; }
      // Whoever is about to be bound stands still for it, unless he is on his way to bind another.
      if (this.errands.get(id)?.kind !== 'bind' && [...this.errands.values()].some((e) => e.kind === 'bind' && e.target === id)) {
        this.send(id, this.at(id));
        busy = true;
        continue;
      }
      if (this.work(id)) { busy = true; continue; }
      if (this.mining !== null && id === this.worker('miner')) continue;
      const next = this.nextErrand(id);
      if (next !== undefined) {
        this.errands.set(id, next);
        busy = true;
      } else if (!this.atCamp(id)) {
        this.send(id, ground.camp);
        busy = true;
      } else if (this.unload(id)) busy = true;
    }
    if (!busy) this.off();
  }

  /** Who bleeds and has nobody on the way to him: one who lies there before one on his feet. */
  private bleeding(but: EntityId = 0): EntityId | undefined {
    const open = this.host.people.filter((p) => p !== but && this.host.game.world.entities.has(p, C.Position) && this.bleeds(p) && !this.taken(p));
    return open.find((p) => !this.awake(p)) ?? open[0];
  }

  /** While a comrade bleeds and nobody is on the way to him, the nearest leaves what he is at. */
  private tendFirst(): void {
    const open = this.bleeding();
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

  // ---------- the taken, and the captives ----------

  /** Those a people have bound and dragged off. */
  readonly seized = new Map<EntityId, EntityId>();

  private seize(id: EntityId, by: EntityId): void {
    const { entities } = this.host.game.world;
    if (!this.homeSquad.has(id)) this.homeSquad.set(id, entities.get(id, C.Soldier)?.squadId ?? 0);
    this.solo.delete(id);
    this.errands.delete(id);
    this.bind(id, 0);
    this.seized.set(id, by);
    this.host.note('taken', { who: id, by });
    this.host.takeOff(id);
  }

  /** The ground is theirs: whom the holders had bound is let out, and lies or stands by the cage. */
  private release(): void {
    const { movement, world } = this.host.game;
    const cage = this.host.ground.spots['cage']?.[0] ?? this.host.ground.goal;
    for (const id of [...this.seized.keys()].sort((a, b) => a - b)) {
      this.seized.delete(id);
      if (!world.entities.alive(id)) continue;
      movement.teleport(id, cage);
      const squadId = this.homeSquad.get(id) as EntityId;
      const squad = world.entities.get(squadId, C.Squad);
      if (squad !== undefined) squad.members = [...squad.members, id].sort((a, b) => a - b);
      world.entities.add(id, C.Soldier, { squadId, onDuty: true, stance: 'pursue', targetId: 0, cooldownUntil: 0, lastShiftTick: this.host.game.tick });
      this.host.note('freed', { who: id });
    }
  }

  /** The captives of the place that go home with the party. */
  freed(): PocketCaptive[] {
    return [...this.captives].filter(([id]) => this.loose.has(id) && this.host.game.world.entities.alive(id)).map(([, captive]) => captive);
  }

  private inCage(id: EntityId): boolean {
    return this.captives.has(id) && !this.loose.has(id) && !this.taken(id);
  }

  private freeing(): Errand | undefined {
    const captive = [...this.captives.keys()].find((id) => this.inCage(id));
    return captive === undefined ? undefined : this.errand('free', captive, FREE_TICKS);
  }

  /** Captives let out and beasts on a halter go to the camp, and off by the edge when the party does. */
  private followAlong(): void {
    const { ground } = this.host;
    const to = this.phase === 'home' || this.phase === 'off' ? ground.edge : ground.camp;
    for (const id of [...this.loose, ...this.led.keys()]) if (this.awake(id) && this.apart(this.at(id), to) > 1) this.walk(id, to);
  }

  /** Whether somebody could still carry off one more of a good than lies there: an animal, or a dwarf, who takes one heavy thing if he has nothing else. */
  private roomForMore(good: number): boolean {
    const { entities } = this.host.game.world;
    const weight = this.unitWeight(good);
    let fits = 0;
    for (const b of this.host.input.party.beasts ?? []) if (entities.alive(b.id)) fits += Math.max(0, Math.floor((b.carries - this.load(b.id)) / weight));
    for (const id of this.host.onFeet()) {
      const load = this.load(id);
      fits += Math.max(load === 0 && !this.hurt(id) ? 1 : 0, Math.floor((this.arms(id) - load) / weight));
    }
    for (const [it, lot] of this.lots) if (lot.good === good && this.onGround(it)) fits -= entities.get(it, C.Item)?.count ?? 0;
    return fits > 0;
  }

  /** Comrades first, their bleeding stopped and then out; then our dead, the hall's own things, the goods, and last what the beasts give. */
  private nextErrand(id: EntityId): Errand | undefined {
    const { entities } = this.host.game.world;
    const items = this.items();
    const medic = this.worker('medic');
    const open = this.bleeding(id);
    if (open !== undefined && id === medic) return this.errand('bind', open, BIND_TICKS);
    const empty = this.held(id).length === 0;
    if (empty) {
      const comrade = this.down().find((p) => !this.taken(p) && !this.inArms.has(p) && !this.bleeds(p) && !this.atCamp(p));
      if (comrade !== undefined) return this.errand('fetch', comrade, LIFT_TICKS);
    }
    const captive = this.freeing();
    if (captive !== undefined) return captive;
    const lying = (whose: readonly EntityId[]): EntityId | undefined =>
      [...this.host.corpses].find(([who, corpse]) => whose.includes(who) && this.onGround(corpse) && !this.taken(corpse))?.[1];
    const body = empty ? lying(this.host.people) : undefined;
    if (body !== undefined) return this.errand('body', body, TAKE_TICKS);
    const older = empty ? [...this.lots].find(([it, lot]) => this.oursOf(lot.good)?.what === 'body' && this.onGround(it) && !this.taken(it) && this.open(it))?.[0] : undefined;
    if (older !== undefined) return this.errand('good', older, TAKE_TICKS);
    const beast = this.halter(id);
    if (beast !== undefined) return beast;
    const fall = this.host.ticks >= TAKE_UNTIL ? undefined : this.nextFall(id);
    if (fall !== undefined && (this.host.input.ground.kind !== 'mounds' || this.nextGood(id, false) === undefined)) return fall;
    const room = this.arms(id) - this.load(id);
    const artifact = (it: EntityId): number => (entities.get(it, C.Item)?.art === undefined ? 1 : 0);
    const lost = [...this.halls].filter((it) => this.onGround(it) && items.tileOf(it) >= 0 && !this.taken(it) && ((empty && !this.hurt(id)) || this.weightOf(it) <= room))
      .sort((a, b) => artifact(a) - artifact(b) || a - b)[0];
    if (lost !== undefined) return this.errand('thing', lost, TAKE_TICKS);
    // What the fallen wore is laid out first, to be chosen from with the rest.
    const fallen = this.goods.some((g) => g.what === 'arms') ? lying(this.host.holders) : undefined;
    if (fallen !== undefined) return this.errand('strip', fallen, STRIP_TICKS);
    const good = this.nextGood(id, false);
    if (good !== undefined || room <= 0 || !this.goods.some((g) => g.what === 'products')) return good;
    const dead = lying(this.host.holders);
    return dead === undefined ? undefined : this.errand('butcher', dead, PRODUCT_TAKE_TICKS);
  }

  /** A beast to lead away: any, for a handler; one of the hall's own goes with whoever takes its rope. */
  private halter(id: EntityId, any = id === this.worker('handler')): Errand | undefined {
    const beast = [...this.herd].find(([b, k]) => !this.led.has(b) && !this.taken(b) && (any || this.goods[k]?.ours !== undefined))?.[0];
    return beast === undefined ? undefined : this.errand('lead', beast, LEAD_TICKS);
  }

  /** What of the hall's a good is, if it was ours. */
  private oursOf(k: number): PocketOurs | undefined {
    return this.host.input.ours?.[this.goods[k]?.ours ?? -1];
  }

  /** The place of a good in the order's list; past its end for one it does not name, before all for the hall's own. */
  private rank(k: number): number {
    const first = this.host.input.first ?? [];
    const g = this.goods[k];
    if (g?.ours !== undefined) return -1;
    const cls = this.host.game.registry.table<{ id: string; class?: string }>('materials').byId(g?.material ?? '')?.class;
    // A sort of good by its name: the wares that stolen goods are, and what the fallen had on them.
    const sort = g?.from === undefined ? g?.what : this.goods[g.from]?.what;
    const at = first.findIndex((f) => f === g?.good || f === g?.material || f === cls || f === sort || (f === 'arms' && g?.on === 'holder' && g.stone === undefined));
    return at < 0 ? first.length : at;
  }

  /** Marks for a unit of weight. Of the hall's own the bodies and the artifacts come first. */
  private worth(k: number): number {
    const g = this.goods[k];
    const ours = this.oursOf(k)?.what;
    if (ours === 'body' || ours === 'artifact') return Infinity;
    const { registry } = this.host.game;
    if (g?.what === 'animal') return (registry.table<{ id: string; value: number }>('creatures').byId(g.good ?? '')?.value ?? 0) / CAGED_WEIGHT;
    const row = registry.table<{ id: string; mult: number; weight: string; quality?: boolean }>('items').byId(g?.good ?? '');
    if (g?.art !== undefined) return artWorth(registry, g.art) / weightUnits(row?.weight ?? 'light');
    const materials = registry.table<{ id: string; value: number }>('materials');
    const value = materials.byId(g?.material ?? '')?.value ?? 1;
    // A wand is worth its stone, cut and set.
    const stone = g?.stone === undefined ? 0 : (materials.byId(g.stone)?.value ?? 0) * WAND_STONE_WORTH;
    return row === undefined ? 0 : (itemValue(value, row.mult, g?.quality ?? 1, row.quality === true, 1) + stone) / weightUnits(row.weight);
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
    if (miner === undefined || !this.awake(miner) || this.hurt(miner) || this.host.ticks >= this.takeUntil) return 0;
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
    const room = this.arms(id) - this.load(id);
    if (room <= 0) return undefined;
    // One of them lets the captive out, if they were sent for him.
    if (sneaking && (this.host.input.first ?? []).includes('captive')) {
      const captive = this.freeing();
      if (captive !== undefined) return captive;
    }
    const beast = sneaking ? this.halter(id, false) : undefined;
    if (beast !== undefined) return beast;
    const empty = this.held(id).length === 0;
    const from = this.at(id);
    const lies: { readonly kind: 'good' | 'beast'; readonly target: EntityId; readonly good: number; readonly far: number }[] = [];
    for (const [item, lot] of this.lots) {
      if (!this.onGround(item) || this.taken(item) || !this.open(item) || (lot.weight > room && (!empty || this.hurt(id)))) continue;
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
    if (best === undefined) return undefined;
    // The hurt, who take light things only, are none of the hands kept free.
    const kept = sneaking || !empty || this.hurt(id) ? 0 : this.handsKept(this.rank(best.good));
    if (kept > 0 && this.handsFree() <= kept) return undefined;
    return this.errand(best.kind, best.target, best.kind === 'good' ? TAKE_TICKS : this.worker('handler') === undefined ? CAGE_TICKS : CAGE_TICKS / 2);
  }

  /** Whether one can walk to a thing: on a ground with nothing shut, always. */
  private open(item: EntityId): boolean {
    return (this.host.ground.falls === undefined && this.hold === null) || this.toEdge(this.items().tileOf(item)) >= 0;
  }

  // ---------- errands ----------

  private errand(kind: ErrandKind, target: EntityId, ticks: number): Errand {
    return { kind, target, ticks, since: this.host.ticks, until: -1 };
  }

  private taken(target: EntityId): boolean {
    if (this.given.has(target)) return true;
    // What one was at who has fallen since is anybody's.
    for (const [id, e] of this.errands) if (e.target === target && this.awake(id)) return true;
    return false;
  }

  /** One tick of an errand: false when there is none, or it is done or given up. */
  private work(id: EntityId): boolean {
    const e = this.errands.get(id);
    if (e === undefined) return false;
    if (e.kind === 'dig') return this.dig(id, e);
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
    else if (e.kind === 'strip') this.strip(e.target);
    else if (e.kind === 'lead') this.led.set(e.target, id);
    else if (e.kind === 'free') {
      this.loose.add(e.target);
      const { species, who } = this.captives.get(e.target) as PocketCaptive;
      this.host.note('freed', { ...(who === undefined ? {} : { who }), by: id, what: species });
    }
    else if (e.kind === 'beast') {
      this.caged.set(e.target, { holder: id, good: this.newts.get(e.target) as number });
      const tile = this.at(e.target);
      game.movement.stopWalking(e.target);
      game.spatial.remove(e.target, tile);
      entities.remove(e.target, C.Position);
    } else if (e.kind === 'good') {
      const lot = this.lots.get(e.target) as Lot;
      const fits = Math.max(1, Math.floor((this.arms(id) - this.load(id)) / lot.weight));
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

  /**
   * The arms of a fallen foe, laid beside him, each a good by what it is and how well it is made. A captain's weapon
   * is worth the having, and a wand. The rest is hacked and bent, and goes to the furnace: each weapon of the fallen as a
   * bar of its metal, and each piece of a captain's armour.
   */
  private strip(corpse: EntityId): void {
    const { world, registry } = this.host.game;
    const items = world.services.items;
    const tile = this.items().tileOf(corpse);
    this.given.add(corpse);
    if (items === null || tile < 0) return;
    const [types, materials] = [registry.table<{ id: string; weight: string; category: string }>('items'), registry.table<{ id: string; class?: string }>('materials')];
    const captain = registry.table<{ id: string }>('creatures').byIndex(world.entities.get(corpse, C.Corpse)?.species ?? -1)?.id === 'gloam_captain';
    for (const it of this.items().carriedItems(corpse)) {
      const item = world.entities.get(it, C.Item);
      const category = types.byIndex(item?.type ?? -1)?.category ?? '';
      const named = item?.art === undefined || this.halls.has(it) ? -1 : this.goods.findIndex((g) => g.what === 'artifact' && g.on === 'captain');
      if (named >= 0) {
        items.dropAt(it, tile);
        items.setFlag(it, ItemFlag.Forbidden, true);
        this.lots.set(it, { good: named, weight: this.unitWeight(named) });
        continue;
      }
      if (item?.stone === undefined && !(captain && category.startsWith('weapon/'))) {
        if (item !== undefined && !this.halls.has(it) && category.startsWith(captain ? 'armor/' : 'weapon/')) this.scrap(item, tile);
        continue;
      }
      const row = item === undefined ? undefined : types.byIndex(item.type);
      if (item === undefined || row === undefined || this.halls.has(it)) continue;
      const material = materials.byIndex(item.material)?.id ?? '';
      const stone = item.stone === undefined ? undefined : materials.byIndex(item.stone)?.id;
      let k = this.goods.findIndex((g) => g.on === 'holder' && g.good === row.id && g.material === material && g.quality === item.quality && g.stone === stone);
      if (k < 0) k = this.goods.push({ what: 'item', good: row.id, material, count: 0, on: 'holder', quality: item.quality, ...(stone === undefined ? {} : { stone }) }) - 1;
      items.dropAt(it, tile);
      items.setFlag(it, ItemFlag.Forbidden, true);
      this.lots.set(it, { good: k, weight: weightUnits(row.weight) });
    }
  }

  /** What is fit for the furnace only, as a bar of its metal; what is of wood or leather is left. */
  private scrap(thing: Item, tile: TileIndex): void {
    const material = this.host.game.registry.table<{ id: string; class?: string }>('materials').byIndex(thing.material);
    if (material?.class !== 'metal') return;
    let k = this.goods.findIndex((g) => g.on === 'holder' && g.good === 'bar' && g.material === material.id);
    if (k < 0) k = this.goods.push({ what: 'item', good: 'bar', material: material.id, count: 0, on: 'holder' }) - 1;
    this.lay(k, 1, [tile]);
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

  /** What one has taken here: goods, the hall's things picked up again, bodies, caged beasts. What he came with is no load, nor what he has put on or taken in hand since (16 § Equipment: a squad shares out the kit of its dead). */
  private held(id: EntityId): EntityId[] {
    const own = this.kit.get(id);
    const kit = this.host.game.world.entities.get(id, C.Equipment);
    const worn = kit === undefined ? [] : [kit.weapon, kit.shield, kit.quiver, ...Object.values(kit.armor), ...Object.values(kit.clothing)];
    const bodies = new Set(this.host.corpses.values());
    return [
      ...this.items().carriedItems(id).filter((it) => own?.has(it) !== true && !worn.includes(it) && (this.lots.has(it) || this.halls.has(it) || bodies.has(it))),
      ...[...this.caged].filter(([, c]) => c.holder === id).map(([newt]) => newt),
    ];
  }

  /** What one is seen to carry, for the picture: a body before all, then the heaviest; 0: nothing. */
  laden(id: EntityId): EntityId {
    const { entities } = this.host.game.world;
    const rank = (it: EntityId): number => (entities.has(it, C.Corpse) ? BODY_WEIGHT * 100 : this.weightOf(it));
    return this.held(id).sort((a, b) => rank(b) - rank(a) || a - b)[0] ?? 0;
  }

  private weightOf(it: EntityId): number {
    const { world, registry } = this.host.game;
    if (this.caged.has(it)) return CAGED_WEIGHT;
    if (world.entities.has(it, C.Corpse)) return BODY_WEIGHT;
    const item = world.entities.get(it, C.Item);
    return item === undefined ? 0 : (this.lots.get(it)?.weight ?? weightUnits(registry.table<{ id: string; weight: string }>('items').byIndex(item.type)?.weight ?? 'light')) * item.count;
  }

  /** What one can carry: half as much when he is hurt. */
  private arms(id: EntityId): number {
    return this.hurt(id) ? CARRY_DWARF >> 1 : CARRY_DWARF;
  }

  private load(id: EntityId): number {
    return this.held(id).reduce((sum, it) => sum + this.weightOf(it), 0);
  }

  // ---------- turning back ----------

  /** The turn-back order. Where no holder stands there is nothing to turn from: they go home with what they have. */
  turn(): void {
    if (this.host.standing().length === 0) return this.off();
    this.turnedBack = true;
    this.host.note('turned');
    this.setDown();
    this.go('lift');
    this.rally(this.host.ground.goal, 'hold');
  }

  /** The people broke while the party was leaving: whoever is still on the ground turns round and takes it. */
  private back(): void {
    this.turnedBack = false;
    this.go('fight');
    this.rally(this.host.ground.goal, 'pursue');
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
        // A great beast does not let a thief go till he is over the edge of its land.
        if (h.cornered === true) continue;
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
    for (const [k, n] of this.counts()) {
      const ours = this.goods[k]?.ours;
      if (ours !== undefined) this.host.note('took', { ours, n });
    }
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
    return this.host.standing().some((h) => !this.asleep.has(h) && !this.garrison.unaware.has(h) && this.apart(this.at(h), this.at(id)) <= tiles);
  }

  /** Hurt enough to be a patient at home (17): such a one carries half as much. */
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
      const { what, good = '', material, quality = 1, stone, art, grave, ours } = this.goods[k] as Good;
      if (ours !== undefined) continue;
      const at = out.findIndex((t) => t.what === what && t.good === good && t.material === material && (t.quality ?? 1) === quality && t.stone === stone && t.art === art && t.grave === grave);
      // The bones of the heap and of the beasts are one good.
      if (at >= 0) out[at] = { ...(out[at] as PocketTaking), count: (out[at] as PocketTaking).count + count };
      else out.push({ what, good, ...(material === undefined ? {} : { material }), count, ...(quality === 1 ? {} : { quality }), ...(stone === undefined ? {} : { stone }), ...(art === undefined ? {} : { art }), ...(grave === undefined ? {} : { grave }) });
    }
    return out;
  }

  /** What of the hall's own is with `who`, by its key. */
  ours(who: readonly EntityId[]): { readonly key: string; readonly count: number }[] {
    return this.counts(who).flatMap(([k, count]) => {
      const row = this.oursOf(k);
      return row === undefined ? [] : [{ key: row.key, count }];
    });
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
    for (const [beast, leader] of this.led) {
      const good = this.herd.get(beast) as number;
      if (who.includes(leader)) by.set(good, (by.get(good) ?? 0) + 1);
    }
    return [...by].sort((a, b) => this.before(a[0], b[0]));
  }

  /** The place's goods less what went with `who`. */
  remains(who: readonly EntityId[]): PocketGood[] {
    const gone = new Map(this.counts(who));
    // Of stolen goods, the marks they are worth.
    this.goods.forEach((g, k) => { if (g.from !== undefined && gone.has(k)) gone.set(g.from, (gone.get(g.from) ?? 0) + (gone.get(k) as number) * (g.each ?? 0)); });
    const strangers = this.freed().filter((c) => c.who === undefined).length;
    return (this.host.input.goods ?? []).map((g, k) => ({ ...g, count: Math.max(0, g.count - (g.what === 'captive' ? strangers : gone.get(k) ?? 0)) }));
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
      if (squad !== undefined && this.hold?.busy(id) !== true) squad.station = tile;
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

  /** Steps from a tile to the edge the party came by, worked out once, and again when a way is dug open. */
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
