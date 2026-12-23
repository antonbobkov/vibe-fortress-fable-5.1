/** Coffin reservations, corpse hauling, named memorials and strangers' remains (14 § Burial; 15 § Grief). */
import { C, ItemFlag, type Building } from '@core/components';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import { RAISED } from '@systems/items/bodies';
import type { EntityId, TileIndex } from '@core/types';
import type { Job } from '@systems/jobs';
import type { BuildingStore } from './build';
import type { RoomStore } from './rooms';
import type { ZoneStore } from './zones';

export interface DeadDwarf {
  id: EntityId;
  name: string;
  corpseId: EntityId;
  buried: boolean;
  /** Its body is up and walking (25 § Summons, The risen): no slab names it until it lies still. Absent: it is not. */
  walking?: true;
}

/** 14 § Burial, Remains: an item type whose items are remains, and one whose items are remains once they carry a name. */
const REMAINS_TAG = 'remains';
const NAMED_REMAINS_TAG = 'named_remains';

/** A coffin's `holds` setting (14 § Burial, Remains): the stranger in it, its item type's id and its name when it had one. */
export interface StrangerHeld {
  readonly kind: string;
  readonly name?: string;
}

/** How far an order to bury remains has come: no free coffin for it yet, a coffin found, or a dwarf at the job. */
export type RemainsOrder = 'waiting' | 'ready' | 'begun';

interface JobsView {
  byKey(key: string): Readonly<Job> | undefined;
}

const buryKey = (itemId: EntityId): string => `bury:${itemId}`;

export class BurialStore {
  readonly dead = new Map<EntityId, DeadDwarf>();
  readonly assignments = new Map<EntityId, EntityId>();
  /** The remains ordered buried (`BuryRemains`), in the order given; an entry leaves when it is buried, withdrawn or gone. */
  readonly remains: EntityId[] = [];
  /** 11's jobs, null in a world without them. */
  jobs: () => JobsView | null = () => null;

  constructor(private readonly buildings: BuildingStore, private readonly rooms: RoomStore,
    private readonly zones: ZoneStore) {}

  eligible(id: EntityId): boolean {
    const dead = this.dead.get(id);
    if (dead === undefined || dead.buried || dead.walking === true) return false;
    const item = this.buildings.host.entities.get(dead.corpseId, C.Item);
    return item === undefined || item.rotStage >= 3;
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
    } else if (event.type === 'BuildingCompleted') {
      const id = event['id'] as EntityId;
      const b = this.buildings.get(id);
      if (b === undefined || this.buildings.typeIdOf(id) !== 'memorial_slab') return;
      const named = ctx.world.entities.get(b.itemId, C.Item)?.memorialDwarfId;
      if (named === undefined || !this.eligible(named)) return;
      const dead = this.dead.get(named) as DeadDwarf;
      dead.buried = true;
      const corpse = ctx.world.entities.get(dead.corpseId, C.Corpse);
      if (corpse !== undefined) ctx.world.entities.add(dead.corpseId, C.Corpse, { ...corpse, memorialized: true });
      ctx.emit({ type: 'Buried', dwarfId: named, name: dead.name, coffinId: 0, tombTier: 'none' });
    }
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
    const tags = this.buildings.host.registry.table<{ id: string; tags?: readonly string[] }>('items').byIndex(item.type)?.tags;
    return tags !== undefined && (tags.includes(REMAINS_TAG) || (item.name !== undefined && tags.includes(NAMED_REMAINS_TAG)));
  }

  /** `buildings.remainsOrdered(itemId)`: how far the order to bury it has come, or null with none. */
  remainsOrdered(itemId: EntityId): RemainsOrder | null {
    if (!this.remains.includes(itemId)) return null;
    if (!this.assignments.has(itemId)) return 'waiting';
    return this.begun(itemId) ? 'begun' : 'ready';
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

  /**
   * The coffin that a dwarf's body takes from a stranger's order no dwarf has begun, the latest order first, or 0:
   * a dwarf's burial always comes first.
   */
  private fromStranger(ctx: TickContext): EntityId {
    for (let k = this.remains.length - 1; k >= 0; k -= 1) {
      const itemId = this.remains[k] as EntityId;
      const coffinId = this.assignments.get(itemId);
      if (coffinId === undefined || this.begun(itemId)) continue;
      this.release(itemId, ctx);
      return coffinId;
    }
    return 0;
  }

  /** Each remains ordered buried, in the order given, takes the first free coffin kept for nobody that no dwarf's body needs. */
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
      const coffinId = this.freeCoffins(taken, (owner) => owner === 0)[0];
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
    const taken = new Set(this.assignments.values());
    for (const dead of Array.from(this.dead.values()).sort((a, b) => a.id - b.id)) {
      const corpseId = dead.corpseId;
      if (dead.buried || corpseId === 0 || !entities.alive(corpseId) || this.assignments.has(corpseId)) continue;
      const corpse = entities.get(corpseId, C.Corpse);
      if (corpse === undefined || corpse.memorialized === true) continue;
      const coffins = this.freeCoffins(taken, (owner) => owner === 0 || owner === dead.id).sort((a, b) => {
        const reservedA = this.buildings.get(a)?.ownerId === dead.id ? 0 : 1;
        const reservedB = this.buildings.get(b)?.ownerId === dead.id ? 0 : 1;
        return reservedA - reservedB || a - b;
      });
      const coffinId = coffins[0] ?? this.fromStranger(ctx);
      if (coffinId === 0) continue;
      const coffin = this.buildings.get(coffinId) as Building;
      ctx.jobs.create(buryKey(corpseId), { type: 'bury', target: { kind: 'building', ref: coffinId },
        workTile: 'adjacent', inputs: [{ filter: { itemId: corpseId }, count: 1, wholeItem: true }],
        data: { dwarfId: dead.id, corpseId, coffinId, anchorTile: coffin.origin } });
      this.assignments.set(corpseId, coffinId);
      taken.add(coffinId);
    }
    if (this.remains.length > 0) this.produceRemains(ctx, taken);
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
    dead.buried = true;
    dead.corpseId = 0;
    ctx.world.services.items?.dropAt(corpseId, coffin.origin);
    ctx.world.services.items?.destroy(corpseId, 'buried');
    ctx.emit({ type: 'Buried', dwarfId, name: dead.name, coffinId, tombTier: this.tombTierAt(coffin.origin) });
  }

  serialize(): DeadDwarf[] {
    return Array.from(this.dead.values()).sort((a, b) => a.id - b.id).map((d) => ({ ...d }));
  }

  restore(dead: readonly DeadDwarf[], assignments: readonly [EntityId, EntityId][], remains: readonly EntityId[]): void {
    this.dead.clear();
    for (const d of dead) this.dead.set(d.id, { ...d });
    this.assignments.clear();
    for (const [corpse, coffin] of assignments) this.assignments.set(corpse, coffin);
    this.remains.splice(0, this.remains.length, ...remains);
  }
}
