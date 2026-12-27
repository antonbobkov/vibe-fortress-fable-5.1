/** Coffin reservations, corpse hauling, named memorials and strangers' remains (14 § Burial; 15 § Grief). */
import { remainsBy } from '@core/remains';
import { C, ItemFlag, type Building, type Item } from '@core/components';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import { UNBURIED_DAYS } from '@systems/morale/constants';
import { TICKS_PER_DAY } from '@core/constants';
import { RAISED } from '@systems/items/bodies';
import type { EntityId, TileIndex } from '@core/types';
import type { Job } from '@systems/jobs';
import type { BuildingStore } from './build';
import type { RoomStore } from './rooms';
import type { ZoneStore } from './zones';
import { NAME_CUT_TICKS } from './constants';

export interface DeadDwarf {
  id: EntityId;
  name: string;
  corpseId: EntityId;
  buried: boolean;
  /** Its body is up and walking (25 § Summons, The risen): no slab names it until it lies still. Absent: it is not. */
  walking?: true;
}

/** A coffin's `holds` setting (14 § Burial, Remains): the stranger in it, its item type's id and its name when it had one. */
export interface StrangerHeld {
  readonly kind: string;
  readonly name?: string;
}

/** A dead dwarf whose body nobody can reach, and the tick from which a slab can name it. */
export interface MemorialSoon {
  readonly id: EntityId;
  readonly name: string;
  readonly from: number;
}

/** What already stands for a dead dwarf's slab: one that bears its name, a name being cut, or a work order for one. */
export type SlabTaken = 'slab' | 'cutting' | 'ordered';

/** A dead dwarf a slab can name (14 § Burial, A name on a slab), and what is already to bear its name, or null. */
export interface MemorialDead {
  readonly id: EntityId;
  readonly name: string;
  readonly taken: SlabTaken | null;
}

/** A name ordered cut into a blank slab: no dwarf can reach for it yet (`waiting`), a job is open, or a dwarf is at it. */
export interface SlabCut {
  readonly dwarfId: EntityId;
  readonly name: string;
  readonly state: RemainsOrder;
}

/** How far an order to bury remains has come: no free coffin for it yet, a coffin found, or a dwarf at the job. */
export type RemainsOrder = 'waiting' | 'ready' | 'begun';

export interface JobsView {
  byKey(key: string): Readonly<Job> | undefined;
  reachedBeside(jobType: string, tiles: readonly TileIndex[]): TileIndex[];
}

const buryKey = (itemId: EntityId): string => `bury:${itemId}`;
export const CUT_KEY = 'cut_name:';
const cutKey = (itemId: EntityId): string => `${CUT_KEY}${itemId}`;
/** A slab lying in stock that a builder can take now has none of these. */
const NOT_FREE = ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Owned | ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Installed;

export class BurialStore {
  readonly dead = new Map<EntityId, DeadDwarf>();
  readonly assignments = new Map<EntityId, EntityId>();
  /** The remains ordered buried (`BuryRemains`), in the order given; an entry leaves when it is buried, withdrawn or gone. */
  readonly remains: EntityId[] = [];
  /** The names ordered cut into blank slabs (`NameSlab`): the slab's item, the dead dwarf; an entry leaves when it is cut, withdrawn or in vain. */
  readonly cuts = new Map<EntityId, EntityId>();
  /** The fortress's slabs, lying or standing (13), ascending. */
  slabs: () => readonly EntityId[] = () => [];
  /** The dead whom a work order for a slab names (12). */
  ordered: () => readonly EntityId[] = () => [];
  /** No living dwarf can walk to the tile (15 § The unburied dead); with no dwarf alive, none is out of reach. */
  outOfReach: (tile: TileIndex) => boolean = () => false;
  /** 11's jobs, null in a world without them. */
  jobs: () => JobsView | null = () => null;

  constructor(private readonly buildings: BuildingStore, private readonly rooms: RoomStore,
    private readonly zones: ZoneStore) {}

  /** A slab can name this dead dwarf: no whole body is left, or it has lain `UNBURIED_DAYS` and nobody can reach it (T-1672). */
  eligible(id: EntityId): boolean {
    if (!this.memorialWanted(id)) return false;
    const corpseId = (this.dead.get(id) as DeadDwarf).corpseId;
    const item = this.buildings.host.entities.get(corpseId, C.Item);
    if (item === undefined || item.rotStage >= 3) return true;
    const from = this.nameFrom(corpseId);
    return from !== null && this.buildings.host.tick() >= from;
  }

  /** `buildings.memorialWanted(id)`: not at rest yet, and not up and walking: a slab that bears its name already gives it rest, wherever its body lies now. */
  memorialWanted(id: EntityId): boolean {
    const dead = this.dead.get(id);
    return dead !== undefined && !dead.buried && dead.walking !== true;
  }

  /** The tick from which a slab can name a whole body that nobody can reach; null for one that can be reached or is carried. */
  private nameFrom(corpseId: EntityId): number | null {
    const { entities, map } = this.buildings.host;
    const corpse = entities.get(corpseId, C.Corpse);
    const at = entities.get(corpseId, C.Position);
    if (corpse === undefined || at === undefined || (this.item(corpseId)?.carriedBy ?? 0) !== 0 || !this.outOfReach(map.index(at.x, at.y, at.z))) return null;
    return corpse.diedTick + UNBURIED_DAYS * TICKS_PER_DAY;
  }

  /** `buildings.memorialSoon()`: the dead whose whole bodies nobody can reach and whom no slab can name yet, by when it can. */
  memorialSoon(): MemorialSoon[] {
    const out: MemorialSoon[] = [];
    for (const d of Array.from(this.dead.values()).sort((a, b) => a.id - b.id)) {
      if (!this.memorialWanted(d.id) || this.eligible(d.id)) continue;
      const from = this.nameFrom(d.corpseId);
      if (from !== null) out.push({ id: d.id, name: d.name, from });
    }
    return out.sort((a, b) => a.from - b.from || a.id - b.id);
  }

  /** What is already to bear each dead dwarf's name: a slab that has it, a name being cut, a work order. */
  private takenNames(): Map<EntityId, SlabTaken> {
    const out = new Map<EntityId, SlabTaken>();
    for (const id of this.ordered()) out.set(id, 'ordered');
    this.cuts.forEach((id) => out.set(id, 'cutting'));
    for (const slab of this.slabs()) {
      const named = this.item(slab)?.memorialDwarfId ?? 0;
      if (named !== 0) out.set(named, 'slab');
    }
    return out;
  }

  /** `buildings.memorialDead()`: the dead a slab can name, ascending id, each with what is already to bear its name. */
  memorialDead(): MemorialDead[] {
    const dead = Array.from(this.dead.values()).filter((d) => this.eligible(d.id)).sort((a, b) => a.id - b.id);
    if (dead.length === 0) return [];
    const taken = this.takenNames();
    return dead.map((d) => ({ id: d.id, name: d.name, taken: taken.get(d.id) ?? null }));
  }

  /** `buildings.memorialFree(id)`: a slab can name this dead dwarf, and none is to bear its name yet. */
  memorialFree(id: EntityId): boolean {
    return this.eligible(id) && !this.takenNames().has(id);
  }

  /** `buildings.slabCut(itemId)`: the name ordered cut into a blank slab and how far that has come, or null. */
  slabCut(itemId: EntityId): SlabCut | null {
    const dwarfId = this.cuts.get(itemId);
    if (dwarfId === undefined) return null;
    const job = this.jobs()?.byKey(cutKey(itemId));
    const state = job === undefined ? 'waiting' : job.state === 'open' || job.state === 'blocked' ? 'ready' : 'begun';
    return { dwarfId, name: this.dead.get(dwarfId)?.name ?? '', state };
  }

  private item(id: EntityId): Item | undefined {
    return this.buildings.host.entities.get(id, C.Item);
  }

  /**
   * 14 § Burial, A name on a slab: while a slab that names a dwarf not yet at rest lies free in stock, a builder
   * leaves the others (blank, or of a dwarf already at rest) where they are; [] when there is no such slab.
   */
  slabsToLeave(material: number): EntityId[] {
    const slabs = this.slabs();
    const good = (id: EntityId): boolean => {
      const it = this.item(id);
      return it !== undefined && (it.flags & NOT_FREE) === 0 && it.carriedBy === 0 && (material === 0 || it.material === material) &&
        it.memorialDwarfId !== undefined && this.memorialWanted(it.memorialDwarfId);
    };
    if (!slabs.some(good)) return [];
    return slabs.filter((id) => !good(id) && ((this.item(id)?.flags ?? 0) & ItemFlag.Installed) === 0);
  }

  /** `buildings.deadOf(itemId)`: the dead dwarf whose body an item is, or 0. */
  deadOf(itemId: EntityId): EntityId {
    if (itemId === 0) return 0;
    return Array.from(this.dead.values()).filter((dead) => dead.corpseId === itemId).sort((a, b) => a.id - b.id)[0]?.id ?? 0;
  }

  handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'CorpseCreated') {
      const id = event['creatureId'] as EntityId;
      const corpseId = event['id'] as EntityId;
      const corpse = ctx.world.entities.get(corpseId, C.Corpse);
      if (corpse?.dwarfName !== null && corpse?.dwarfName !== undefined) {
        this.dead.set(id, { id, name: corpse.dwarfName, corpseId, buried: false });
      }
    } else if (event.type === 'CreatureDied') {
      // One of the hall's who leaves no body: he fell on a raid and was left there, or died in a cage far away.
      if (event['noCorpse'] === true && event['faction'] === 'fortress' && event['species'] === ctx.registry.table('creatures').index('dwarf')) this.withoutBody(event['id'] as EntityId, String(event['name'] ?? ''));
    } else if (event.type === 'ItemDestroyed') {
      const itemId = event['id'] as EntityId;
      for (const dead of Array.from(this.dead.values()).sort((a, b) => a.id - b.id)) {
        if (dead.corpseId !== itemId) continue;
        dead.corpseId = 0;
        // A body a bone-caller raised is not lost: it walks, and its bones come back (13 § Corpses).
        if (event['reason'] === RAISED) dead.walking = true;
      }
      // Raised, risen, burnt or eaten on its way to a coffin: no body, no burial job.
      if (this.assignments.has(itemId)) this.release(itemId, ctx);
      this.dropOrder(itemId);
    } else if (event.type === 'ItemCrafted') {
      // A slab made to order bears its name already (12): the log says so as for one cut into a blank slab (T-1617).
      const itemId = event['itemId'] as EntityId;
      const dead = this.dead.get(this.item(itemId)?.memorialDwarfId ?? 0);
      if (dead !== undefined && !dead.buried) ctx.emit({ type: 'SlabNamed', itemId, dwarfId: dead.id, name: dead.name, where: 'stock', byId: event['crafterId'] });
    } else if (event.type === 'GuestGone' && event['end'] === 'took') {
      this.wentHome(Number(event['dead'] ?? 0), ctx);
    } else if (event.type === 'BuildingCompleted') {
      const id = event['id'] as EntityId;
      if (this.buildings.typeIdOf(id) === 'memorial_slab') this.layToRest(id, ctx);
    }
  }

  /** § Burial, *Fallen far away*: known to the hall's dead with no body here. One known already stays as he is. */
  withoutBody(id: EntityId, name: string): void {
    if (!this.dead.has(id)) this.dead.set(id, { id, name, corpseId: 0, buried: false });
  }

  /** 28 § Kin: a dead dwarf whose kin carried the body home is at rest there, with no coffin and no slab here. */
  private wentHome(dwarfId: EntityId, ctx: TickContext): void {
    const dead = this.dead.get(dwarfId);
    if (dead === undefined || dead.buried) return;
    dead.buried = true;
    dead.corpseId = 0;
    this.keepNoLonger(dwarfId);
    ctx.emit({ type: 'Buried', dwarfId, name: dead.name, coffinId: 0, tombTier: 'none', home: true });
  }

  /** A standing slab lays the dwarf it names to rest, once: nothing for a blank one, or while the dwarf cannot be named. */
  private layToRest(slabId: EntityId, ctx: TickContext): void {
    const b = this.buildings.get(slabId);
    const named = b?.state === 'built' ? this.item(b.itemId)?.memorialDwarfId : undefined;
    if (named === undefined || !this.memorialWanted(named)) return;
    const dead = this.dead.get(named) as DeadDwarf;
    dead.buried = true;
    // The coffin that waited for a body nobody could bring is free again.
    if (this.assignments.has(dead.corpseId)) this.release(dead.corpseId, ctx);
    const corpse = ctx.world.entities.get(dead.corpseId, C.Corpse);
    if (corpse !== undefined) ctx.world.entities.add(dead.corpseId, C.Corpse, { ...corpse, memorialized: true });
    this.keepNoLonger(named);
    ctx.emit({ type: 'Buried', dwarfId: named, name: dead.name, coffinId: 0, tombTier: 'none' });
  }

  /** `NameSlab { itemId, dwarfId | 0 }`: order a dead dwarf's name cut into a blank slab, or (0) withdraw an order no dwarf has begun. */
  nameSlab(cmd: Command, ctx: TickContext): CommandResult {
    const { itemId, dwarfId } = cmd;
    const item = typeof itemId === 'number' ? this.item(itemId) : undefined;
    if (typeof itemId !== 'number' || item === undefined || !this.slabs().includes(itemId) || (item.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) return reject('not_found');
    if (typeof dwarfId !== 'number' || (dwarfId !== 0 && !this.dead.has(dwarfId))) return reject('not_found');
    const now = this.slabCut(itemId);
    if (now === null && dwarfId === 0) return reject('precondition_failed');
    if (now?.dwarfId === dwarfId) return OK;
    if (now?.state === 'begun') return reject('has_progress');
    if (dwarfId !== 0 && (item.memorialDwarfId !== undefined || !this.memorialFree(dwarfId))) return reject('precondition_failed');
    if (now !== null) this.dropCut(itemId, ctx);
    if (dwarfId !== 0) {
      this.cuts.set(itemId, dwarfId);
      this.produceCuts(ctx);
    }
    return OK;
  }

  /** One laid to rest needs no other coffin: one still kept for him is anyone's again. */
  private keepNoLonger(dwarfId: EntityId): void {
    for (const id of this.buildings.coffins) if (this.buildings.get(id)?.ownerId === dwarfId && ((this.buildings.get(id)?.settings['occupantId'] as number | undefined) ?? 0) === 0) this.buildings.write(id, { ownerId: 0 });
  }

  private dropCut(itemId: EntityId, ctx: TickContext): void {
    const job = this.jobs()?.byKey(cutKey(itemId));
    if (job !== undefined) ctx.jobs.cancel(job.id, 'target_invalid');
    this.cuts.delete(itemId);
  }

  /** Where a slab can be worked at: its building's tile, or the tile it lies on; -1 while it is carried, held back or not in reach of a chisel. */
  private slabTile(itemId: EntityId, item: Item): TileIndex {
    if ((item.flags & ItemFlag.Installed) !== 0) {
      const b = this.buildings.byType('memorial_slab').map((id) => this.buildings.get(id)).find((row) => row?.itemId === itemId);
      return b?.state === 'built' && b.settings['deconstruct'] !== true ? b.origin : -1;
    }
    if (item.carriedBy !== 0 || item.containerId !== 0 || (item.flags & ItemFlag.Forbidden) !== 0) return -1;
    const at = this.buildings.host.entities.get(itemId, C.Position);
    return at === undefined ? -1 : this.buildings.host.map.index(at.x, at.y, at.z);
  }

  /**
   * One `cut_name` job for each name ordered, where the slab stands or lies: made again where it was moved to, held
   * while the slab cannot be worked at or the dwarf is up and walking, and gone with the slab or once the dwarf is at rest.
   */
  private produceCuts(ctx: TickContext): void {
    for (const [itemId, dwarfId] of Array.from(this.cuts).sort((a, b) => a[0] - b[0])) {
      const item = this.item(itemId);
      const dead = this.dead.get(dwarfId);
      if (item === undefined || item.memorialDwarfId !== undefined || (item.flags & ItemFlag.Merchant) !== 0 || dead === undefined || dead.buried) {
        this.dropCut(itemId, ctx);
        continue;
      }
      const tile = this.memorialWanted(dwarfId) ? this.slabTile(itemId, item) : -1;
      const job = this.jobs()?.byKey(cutKey(itemId));
      if (job !== undefined) {
        if (tile >= 0 && job.data['anchorTile'] === tile) continue;
        ctx.jobs.cancel(job.id, 'target_invalid');
      }
      if (tile < 0) continue;
      ctx.jobs.create(cutKey(itemId), { type: 'cut_name', target: { kind: 'entity', ref: itemId }, workTile: 'adjacent',
        data: { dwarfId, anchorTile: tile, buildTicks: NAME_CUT_TICKS } });
    }
  }

  /** The name is cut: the slab bears it, and one that stands lays the dwarf to rest. */
  private completeCut(job: Job, ctx: TickContext): void {
    const itemId = job.target.ref as EntityId;
    const dwarfId = this.cuts.get(itemId);
    this.cuts.delete(itemId);
    const item = this.item(itemId);
    const dead = dwarfId === undefined ? undefined : this.dead.get(dwarfId);
    if (item === undefined || dead === undefined || dead.buried || item.memorialDwarfId !== undefined) return;
    ctx.world.entities.add(itemId, C.Item, { ...item, memorialDwarfId: dead.id });
    const standing = (item.flags & ItemFlag.Installed) !== 0;
    ctx.emit({ type: 'SlabNamed', itemId, dwarfId: dead.id, name: dead.name, where: standing ? 'standing' : 'stock', byId: job.workerId });
    this.restNamed(ctx);
  }

  /** Every standing slab whose dwarf can be named now and is not at rest: a name just cut, a raised dwarf whose bones lie again, a coffin taken apart. */
  private restNamed(ctx: TickContext): void {
    for (const id of this.buildings.byType('memorial_slab')) this.layToRest(id, ctx);
  }

  assign(cmd: Command, ctx: TickContext): CommandResult {
    const coffinId = cmd['coffinId'];
    const dwarfId = cmd['dwarfId'];
    const coffin = typeof coffinId === 'number' ? this.buildings.get(coffinId) : undefined;
    if (coffin === undefined || this.buildings.typeIdOf(coffinId as EntityId) !== 'coffin') return reject('not_found');
    if (coffin.state !== 'built' || (coffin.settings['occupantId'] as number | undefined ?? 0) !== 0) return reject('precondition_failed');
    if (typeof dwarfId !== 'number' || (dwarfId !== 0 &&
      (!ctx.world.entities.alive(dwarfId) || !ctx.world.entities.has(dwarfId, C.Attributes)))) return reject('not_found');
    ctx.world.entities.add(coffinId as EntityId, C.Building, { ...coffin, ownerId: dwarfId });
    return OK;
  }

  /** `buildings.isRemains(itemId)`: an item a dwarf can be ordered to bury, by its type's tag (and its name). */
  isRemains(itemId: EntityId): boolean {
    const item = this.buildings.host.entities.get(itemId, C.Item);
    if (item === undefined) return false;
    return remainsBy(this.buildings.host.registry.table<{ id: string; tags?: readonly string[] }>('items').byIndex(item.type)?.tags, item);
  }

  /** `buildings.remainsOrdered(itemId)`: how far the order to bury it has come, or null with none. */
  remainsOrdered(itemId: EntityId): RemainsOrder | null {
    if (!this.remains.includes(itemId)) return null;
    if (!this.assignments.has(itemId)) return 'waiting';
    return this.begun(itemId) ? 'begun' : 'ready';
  }

  /** `buildings.bodyBurial(corpseId)`: how far the burial of a dwarf's body has come; `no_way`: no dwarf can walk to it. */
  bodyBurial(corpseId: EntityId): RemainsOrder | 'no_way' {
    if (this.assignments.has(corpseId)) return this.begun(corpseId) ? 'begun' : 'ready';
    const { entities, map } = this.buildings.host;
    const at = entities.get(corpseId, C.Position);
    return at !== undefined && this.outOfReach(map.index(at.x, at.y, at.z)) ? 'no_way' : 'waiting';
  }

  /** A dwarf has taken the bury job: it is no longer waiting for one, nor blocked. */
  private begun(itemId: EntityId): boolean {
    const state = this.jobs()?.byKey(buryKey(itemId))?.state;
    return state !== undefined && state !== 'open' && state !== 'blocked';
  }

  private dropOrder(itemId: EntityId): void {
    const at = this.remains.indexOf(itemId);
    if (at >= 0) this.remains.splice(at, 1);
  }

  /** `BuryRemains { itemId, cancel? }`: order a stranger's remains buried, or withdraw an order no dwarf has begun. */
  order(cmd: Command, ctx: TickContext): CommandResult {
    const itemId = cmd['itemId'];
    const item = typeof itemId === 'number' ? ctx.world.entities.get(itemId, C.Item) : undefined;
    if (typeof itemId !== 'number' || item === undefined) return reject('not_found');
    if (cmd['cancel'] === true) {
      if (!this.remains.includes(itemId)) return reject('precondition_failed');
      if (this.begun(itemId)) return reject('has_progress');
      this.dropOrder(itemId);
      this.release(itemId, ctx);
      return OK;
    }
    if (!this.isRemains(itemId)) return reject('precondition_failed');
    if ((item.flags & ItemFlag.Merchant) !== 0) return reject('not_found');
    if (!this.remains.includes(itemId)) this.remains.push(itemId);
    // The coffin is found with the order, not a tick later: the player reads the answer while the game is paused.
    this.produce(ctx);
    return OK;
  }

  /** The bury job of remains goes, and its coffin is free again. */
  private release(itemId: EntityId, ctx: TickContext): void {
    const job = this.jobs()?.byKey(buryKey(itemId));
    if (job !== undefined) ctx.jobs.cancel(job.id, 'target_invalid');
    this.assignments.delete(itemId);
  }

  /** The built coffins with no body that `takes` accepts and no burial has taken, ascending. */
  private freeCoffins(taken: ReadonlySet<EntityId>, takes: (owner: EntityId) => boolean): EntityId[] {
    return this.buildings.coffins.filter((id) => {
      const b = this.buildings.get(id);
      return b?.state === 'built' && (b.settings['occupantId'] as number | undefined ?? 0) === 0 && takes(b.ownerId) && !taken.has(id);
    });
  }

  /** Those of the coffins that a dwarf who buries can come to stand beside, in their order; every one in a world without jobs. */
  private reached(coffins: readonly EntityId[]): EntityId[] {
    const jobs = this.jobs();
    if (jobs === null || coffins.length === 0) return coffins.slice();
    const at = (id: EntityId): TileIndex => (this.buildings.get(id) as Building).origin;
    const tiles = new Set(jobs.reachedBeside('bury', coffins.map(at)));
    return coffins.filter((id) => tiles.has(at(id)));
  }

  /** The free coffins a dwarf's body may take, one kept for it first, then ascending. */
  private coffinsFor(dwarfId: EntityId, taken: ReadonlySet<EntityId>): EntityId[] {
    const kept = (id: EntityId): number => (this.buildings.get(id)?.ownerId === dwarfId ? 0 : 1);
    return this.freeCoffins(taken, (owner) => owner === 0 || owner === dwarfId).sort((a, b) => kept(a) - kept(b) || a - b);
  }

  /** The coffins found for strangers' orders no dwarf has begun, the latest order first: a dwarf's burial always comes first. */
  private strangersCoffins(): EntityId[] {
    return this.remains.slice().reverse().filter((id) => this.assignments.has(id) && !this.begun(id)).map((id) => this.assignments.get(id) as EntityId);
  }

  /** The stranger's order that holds the coffin, if one does, lets it go. */
  private takeFromStranger(coffinId: EntityId, ctx: TickContext): void {
    const itemId = this.remains.find((id) => this.assignments.get(id) === coffinId);
    if (itemId !== undefined) this.release(itemId, ctx);
  }

  /**
   * § Burial: a burial that no dwarf has begun, blocked because nobody can come to its coffin, lets the coffin go
   * when another it may take can be reached; the search after this finds it that one.
   */
  private letGoOutOfReach(ctx: TickContext): void {
    const stuck = Array.from(this.assignments).filter(([itemId]) => {
      const job = this.jobs()?.byKey(buryKey(itemId));
      return job?.state === 'blocked' && job.blockedReason === 'unreachable';
    });
    for (const [itemId, coffinId] of stuck.sort((a, b) => a[0] - b[0])) {
      const taken = new Set(this.assignments.values());
      const stranger = this.remains.includes(itemId);
      const others = stranger ? this.freeCoffins(taken, (owner) => owner === 0)
        : [...this.coffinsFor(this.deadOf(itemId), taken), ...this.strangersCoffins()];
      if (others.length > 0 && this.reached([coffinId]).length === 0 && this.reached(others).length > 0) this.release(itemId, ctx);
    }
  }

  /** Each remains ordered buried, in the order given, takes the first free coffin kept for nobody that no dwarf's body needs, one within reach first. */
  private produceRemains(ctx: TickContext, taken: Set<EntityId>): void {
    for (const itemId of this.remains.slice()) {
      const item = ctx.world.entities.get(itemId, C.Item);
      // Sold: it goes with the caravan, and the order with it.
      if (item === undefined || (item.flags & ItemFlag.Merchant) !== 0) {
        this.release(itemId, ctx);
        this.dropOrder(itemId);
        continue;
      }
      if (this.assignments.has(itemId)) continue;
      const free = this.freeCoffins(taken, (owner) => owner === 0);
      const coffinId = this.reached(free)[0] ?? free[0];
      if (coffinId === undefined) return;
      const coffin = this.buildings.get(coffinId) as Building;
      ctx.jobs.create(buryKey(itemId), { type: 'bury', target: { kind: 'building', ref: coffinId },
        workTile: 'adjacent', inputs: [{ filter: { itemId }, count: 1, wholeItem: true }],
        data: { remainsId: itemId, coffinId, anchorTile: coffin.origin } });
      this.assignments.set(itemId, coffinId);
      taken.add(coffinId);
    }
  }

  produce(ctx: TickContext): void {
    const entities = ctx.world.entities;
    for (const [corpseId, coffinId] of this.assignments) {
      if (!entities.alive(corpseId)) this.release(corpseId, ctx);
      else if (!ctx.jobs.exists(buryKey(corpseId)) || this.buildings.get(coffinId)?.state !== 'built') this.assignments.delete(corpseId);
    }
    // A coffin the player has kept for a dwarf since is no stranger's, unless a dwarf already carries him to it.
    for (const itemId of this.remains) {
      const coffinId = this.assignments.get(itemId);
      if (coffinId !== undefined && (this.buildings.get(coffinId)?.ownerId ?? 0) !== 0 && !this.begun(itemId)) this.release(itemId, ctx);
    }
    if (this.assignments.size > 0) this.letGoOutOfReach(ctx);
    const taken = new Set(this.assignments.values());
    for (const dead of Array.from(this.dead.values()).sort((a, b) => a.id - b.id)) {
      const corpseId = dead.corpseId;
      if (dead.buried || corpseId === 0 || !entities.alive(corpseId) || this.assignments.has(corpseId)) continue;
      const corpse = entities.get(corpseId, C.Corpse);
      if (corpse === undefined || corpse.memorialized === true) continue;
      const coffins = [...this.coffinsFor(dead.id, taken), ...this.strangersCoffins()];
      const coffinId = this.reached(coffins)[0] ?? coffins[0];
      if (coffinId === undefined) continue;
      this.takeFromStranger(coffinId, ctx);
      const coffin = this.buildings.get(coffinId) as Building;
      ctx.jobs.create(buryKey(corpseId), { type: 'bury', target: { kind: 'building', ref: coffinId },
        workTile: 'adjacent', inputs: [{ filter: { itemId: corpseId }, count: 1, wholeItem: true }],
        data: { dwarfId: dead.id, corpseId, coffinId, anchorTile: coffin.origin } });
      this.assignments.set(corpseId, coffinId);
      taken.add(coffinId);
    }
    if (this.remains.length > 0) this.produceRemains(ctx, taken);
    if (this.dead.size > 0) this.restNamed(ctx);
    if (this.cuts.size > 0) this.produceCuts(ctx);
  }

  /** The tier of the tomb a tile lies in, or `none`. */
  private tombTierAt(tile: TileIndex): number | 'none' {
    for (const zoneId of this.zones.zonesAt(tile)) {
      if (this.zones.typeIdOf(zoneId) === 'tomb') return this.rooms.room(zoneId)?.tier ?? 0;
    }
    return 'none';
  }

  /** A stranger's remains laid in their coffin: the item is gone, the coffin occupied, and `RemainsBuried` says so. */
  private completeRemains(job: Job, itemId: EntityId, ctx: TickContext): void {
    const coffinId = job.data['coffinId'] as EntityId;
    this.assignments.delete(itemId);
    const coffin = this.buildings.get(coffinId);
    const item = ctx.world.entities.get(itemId, C.Item);
    if (coffin?.state !== 'built' || item === undefined) return;
    const kind = this.buildings.host.registry.table<{ id: string }>('items').byIndex(item.type)?.id ?? '';
    const held: StrangerHeld = { kind, ...(item.name === undefined ? {} : { name: item.name }) };
    ctx.world.entities.add(coffinId, C.Building, { ...coffin, settings: { ...coffin.settings, occupantId: itemId, holds: held } });
    this.dropOrder(itemId);
    ctx.world.services.items?.destroy(itemId, 'buried');
    ctx.emit({ type: 'RemainsBuried', itemId, ...held, coffinId, tombTier: this.tombTierAt(coffin.origin), byId: job.workerId });
  }

  complete(job: Job, ctx: TickContext): void {
    if (job.key.startsWith(CUT_KEY)) { this.completeCut(job, ctx); return; }
    const remainsId = job.data['remainsId'];
    if (typeof remainsId === 'number') { this.completeRemains(job, remainsId, ctx); return; }
    const corpseId = job.data['corpseId'] as EntityId;
    const coffinId = job.data['coffinId'] as EntityId;
    const dwarfId = job.data['dwarfId'] as EntityId;
    this.assignments.delete(corpseId);
    const coffin = this.buildings.get(coffinId);
    const dead = this.dead.get(dwarfId);
    if (coffin?.state !== 'built' || dead === undefined || dead.buried || !ctx.world.entities.alive(corpseId)) return;
    ctx.world.entities.add(coffinId, C.Building, { ...coffin, settings: { ...coffin.settings, occupantId: dwarfId } });
    this.keepNoLonger(dwarfId);
    dead.buried = true;
    dead.corpseId = 0;
    ctx.world.services.items?.dropAt(corpseId, coffin.origin);
    ctx.world.services.items?.destroy(corpseId, 'buried');
    ctx.emit({ type: 'Buried', dwarfId, name: dead.name, coffinId, tombTier: this.tombTierAt(coffin.origin) });
  }

  serialize(): DeadDwarf[] {
    return Array.from(this.dead.values()).sort((a, b) => a.id - b.id).map((d) => ({ ...d }));
  }

  restore(dead: readonly DeadDwarf[], assignments: readonly [EntityId, EntityId][], remains: readonly EntityId[],
    cuts: readonly [EntityId, EntityId][]): void {
    this.dead.clear();
    for (const d of dead) this.dead.set(d.id, { ...d });
    this.assignments.clear();
    for (const [corpse, coffin] of assignments) this.assignments.set(corpse, coffin);
    this.remains.splice(0, this.remains.length, ...remains);
    this.cuts.clear();
    for (const [slab, dwarf] of cuts) this.cuts.set(slab, dwarf);
  }
}
