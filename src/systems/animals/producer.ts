/**
 * 08's job producer: `03-content/jobs.md` Â§ Animals (`milk_animal`, `shear_animal`,
 * `collect_egg`) and `08` Â§ Products.
 *
 * A product that is ready makes its job at the farmer's workshop; an egg in a nest box makes a
 * `collect_egg` while the `autoCollectProducts` standing order is on. Leading the animal and
 * delivering products are worked here. This file owns the readiness keys, slaughter path and
 * completion bookkeeping.
 */

import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { JobProducer, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { arrivalTame } from '@systems/embark';
import { callOffUnclaimed, type Job, type JobSink, type JobsReader } from '@systems/jobs';
import type { BuildingsReader } from '@systems/buildings';
import { layInDepot } from '@systems/trade/depot-goods';
import { killCreature } from '@systems/health/tick';
import {
  ANIMAL_WAIT_TICKS,
  COLLECT_HONEY_TICKS,
  KENNEL_WORKSHOP,
  LET_OUT_TICKS,
  TRAIN_TICKS,
  trainingSuccessChance,
} from './constants';

/** `11` § Standing orders: "`autoCollectProducts` (08)". */
export const AUTO_COLLECT = 'autoCollectProducts';

/** The workshop each animal job is worked at (`jobs.md` § Animals, the `workTile` column). */
export const FARMERS_WORKSHOP = 'farmers_workshop';
export const BUTCHER_WORKSHOP = 'butcher';

export function productKey(animalId: EntityId, kind: string): string {
  return `${kind}:${animalId}`;
}

export function slaughterKey(animalId: EntityId): string {
  return `slaughter:${animalId}`;
}

export function eggKey(itemId: EntityId): string {
  return `collect_egg:${itemId}`;
}

/** `08` § Hives: the `collect_honey` job of a hive. */
export function honeyKey(hiveId: EntityId): string {
  return `collect_honey:${hiveId}`;
}

export function trainKey(animalId: EntityId): string {
  return `train_animal:${animalId}`;
}

/** `08` § Cages, *Sold*: the `cage_animal` job of an animal that goes to the depot in a cage. */
export function cageAnimalKey(animalId: EntityId): string {
  return `cage_animal:${animalId}`;
}

/** The jobs whose animal comes to the worker at the workshop, and which complete only with it beside it. */
function leadsAnimal(key: string): boolean {
  return key.startsWith('slaughter:') || key.startsWith('milk:') || key.startsWith('wool:') || key.startsWith('train_animal:') || key.startsWith('cage_animal:');
}

export function tameKey(cageId: EntityId): string {
  return `tame_animal:${cageId}`;
}

/** `08` § Cages: the `let_out_animal` job of a tame animal in a crate or a cage. */
export function letOutKey(animalId: EntityId): string {
  return `let_out:${animalId}`;
}

export interface AnimalsProducerHost {
  /** Ready products, `<kind>:<animalId>` → the animal. */
  readonly ready: Map<string, EntityId>;
  /** Eggs waiting in a nest box. */
  readonly eggs: Map<EntityId, { readonly box: EntityId }>;
  /** Animals marked for slaughter, ascending id. */
  marked(): readonly EntityId[];
  /** The material of an animal's wool (`creatures.md` § Column key, `products`). */
  woolOf(id: EntityId): string;
  readonly pendingTrain: Map<EntityId, 'war' | 'hunting'>;
  readonly pendingTame: Map<EntityId, EntityId>;
  clearPendingTrain(animalId: EntityId): void;
  clearPendingTame(cageId: EntityId): void;
  releaseCagedRecord(cageId: EntityId, creatureId: EntityId): void;
  /** `08` § Training and taming: where the caged creature's cage stands or lies; -1 while nobody may work at it (forbidden, in a hauler's arms); null when the order is void (freed, or a trader's). */
  cageTile(creatureId: EntityId): TileIndex | null;
  /** `08` § Cages: the fortress's tame animals in a cage, ascending, each with the tile its cage is opened at when it is to be let out (-1 while nobody may work at it), or null when it stays in. */
  crated(): readonly { readonly id: EntityId; readonly tile: TileIndex | null }[];
  /** Opens the cage a creature is in: it steps out beside it, and the cage stays. False when it is in none, or no floor is free there. */
  letOut(creatureId: EntityId): boolean;
  buildings(): BuildingsReader | null;
  jobs(): JobsReader | null;
  /** 11's board as a producer writes to it, outside of its own turn (a command). */
  sink(): JobSink | null;
  alive(id: EntityId): boolean;
  /** Built hives, ascending (`08` § Hives). */
  hives(): readonly EntityId[];
  /** The combs lying in a hive, ascending. */
  hiveCombs(hive: EntityId): EntityId[];
  /** The combs of a hive, no longer held by it. */
  takeCombs(hive: EntityId): EntityId[];
  /** The collector's sting roll, on 08's stream. */
  stingCollector(workerId: EntityId, emit: TickContext['emit']): void;
  /** `08` § Products, The camel spits: the worker's spit roll after a milking or shearing, on 08's stream. */
  spit(workerId: EntityId, animalId: EntityId, tick: number, emit: TickContext['emit']): void;
  /** `08` § Bestiary: an animal milked or shorn, or an egg collected: what its species gives is known. */
  gave(id: EntityId, tick: number, emit: TickContext['emit']): void;
  animalNear(id: EntityId, tile: TileIndex): boolean;
  /** `08` § Cages, *Sold*: the animals to be sold, out of a cage; and the depot the merchants are at or come to, null with none. */
  forSale(): EntityId[];
  saleDepot(): { readonly depotId: EntityId; readonly tile: TileIndex } | null;
  /** The item type of a cage. */
  cageType(): number;
  /** Shuts an animal in a cage item. */
  shutIn(ctx: TickContext, id: EntityId, cageId: EntityId): void;
  /** Whether the animal is the fortress's own, on the map and out of a cage. */
  animalOurs(id: EntityId): boolean;
  /** The animal's faction (`fortress`, `trader:<civ>` for a caravan's), '' when it has none. */
  factionOf(id: EntityId): string;
  /** Whether the animal is the fortress's, out of a cage, and can walk to `tile` (22's labels, its movement class). */
  animalCanCome(id: EntityId, tile: TileIndex): boolean;
}

/** The job type a product kind is worked with. */
export const JOB_OF_PRODUCT: Readonly<Record<string, string>> = Object.freeze({
  milk: 'milk_animal',
  wool: 'shear_animal',
});

export class AnimalsProducer implements JobProducer {
  readonly id = 'animals';

  constructor(private readonly host: AnimalsProducerHost) {}

  /** The tiles the built workshops of a type are worked at: the `workTile` cell of each one's footprint, else its origin. */
  private workshopTiles(type: string): TileIndex[] {
    const buildings = this.host.buildings();
    if (buildings === null) return [];
    return buildings.byType(type).flatMap((id) => {
      const b = buildings.get(id);
      return b === undefined || b.state !== 'built' ? [] : [b.footprint[Math.min(b.footprint.length - 1, 4)] ?? b.origin];
    });
  }

  /**
   * `08` § Products: the workshop an animal is led to: the first it can walk to, else the first. Null when its job
   * stands and stays as it is; a job that waits for a workshop that is gone, or for one the animal cannot walk to
   * while it can to another, is called off and made anew.
   */
  private leadTo(sink: JobSink, key: string, animalId: EntityId, tiles: readonly TileIndex[]): TileIndex | null {
    const to = (): TileIndex => (tiles.length < 2 ? undefined : tiles.find((t) => this.host.animalCanCome(animalId, t))) ?? tiles[0] as TileIndex;
    const job = sink.byKey(key);
    if (job === undefined) return to();
    if (job.state !== 'open' && job.state !== 'blocked') return null;
    const at = job.data['anchorTile'] as TileIndex;
    if (tiles.includes(at) && (tiles.length < 2 || job.state === 'open' || this.host.animalCanCome(animalId, at))) return null;
    const tile = to();
    if (tile === at) return null;
    sink.cancel(job.id, 'target_invalid');
    return tile;
  }

  workCentiTicks(jobIn: unknown): number | undefined {
    const job = jobIn as Job;
    if (job.key.startsWith('train_animal:') || job.key.startsWith('tame_animal:')) {
      return TRAIN_TICKS * 100;
    }
    if (job.key.startsWith('collect_honey:')) return COLLECT_HONEY_TICKS * 100;
    if (job.key.startsWith('let_out:')) return LET_OUT_TICKS * 100;
    return undefined;
  }

  produce(_ctx: TickContext, sinkIn: unknown): void {
    const sink = sinkIn as JobSink;
    const buildings = this.host.buildings();
    if (buildings === null) return;
    // T-1433: a workshop's tile is looked up only when there is a job to place at it (14's `byType` reads every building).
    const farms = this.host.ready.size === 0 ? [] : this.workshopTiles(FARMERS_WORKSHOP);
    if (farms.length > 0) {
      for (const key of Array.from(this.host.ready.keys()).sort()) {
        const animalId = this.host.ready.get(key) as EntityId;
        const kind = key.slice(0, key.indexOf(':'));
        const type = JOB_OF_PRODUCT[kind];
        if (type === undefined) continue;
        if (!this.host.alive(animalId)) {
          this.host.ready.delete(key);
          continue;
        }
        // T-1671: the merchants' animals are theirs to milk, and nobody milks one in a crate.
        if (!this.host.animalOurs(animalId)) {
          if (this.host.factionOf(animalId) !== 'fortress') this.host.ready.delete(key);
          if (sink.exists(key)) sink.cancelKey(key, 'target_gone');
          continue;
        }
        const farm = this.leadTo(sink, key, animalId, farms);
        if (farm === null) continue;
        sink.create(key, {
          type,
          target: { kind: 'entity', ref: animalId },
          workTile: farm,
          data: { animal: animalId, product: kind, anchorTile: farm },
        });
      }
    }
    // T-1670: a tame animal in a crate that has somewhere to go is let out where the crate stands or lies.
    for (const { id, tile } of this.host.crated()) {
      const key = letOutKey(id);
      if (tile !== null && sink.byKey(key)?.data['anchorTile'] === tile) continue;
      if (sink.exists(key)) sink.cancelKey(key, 'target_gone');
      if (tile === null || tile < 0) continue;
      sink.create(key, { type: 'let_out_animal', target: { kind: 'entity', ref: id }, workTile: 'adjacent', data: { creature: id, anchorTile: tile } });
    }
    this.produceSales(sink);
    const marked = this.host.marked();
    const butchers = marked.length === 0 ? [] : this.workshopTiles(BUTCHER_WORKSHOP);
    if (butchers.length > 0) for (const animalId of marked) {
      const key = slaughterKey(animalId);
      const butcher = this.leadTo(sink, key, animalId, butchers);
      if (butcher === null) continue;
      sink.create(key, { type: 'slaughter', target: { kind: 'entity', ref: animalId }, workTile: butcher,
        data: { animal: animalId, anchorTile: butcher } });
    }
    const kennels = this.host.pendingTrain.size === 0 && this.host.pendingTame.size === 0 ? [] : this.workshopTiles(KENNEL_WORKSHOP);
    if (kennels.length > 0) {
      for (const [animalId, kind] of Array.from(this.host.pendingTrain.entries()).sort((a, b) => a[0] - b[0])) {
        if (!this.host.alive(animalId)) {
          this.host.clearPendingTrain(animalId);
          continue;
        }
        const key = trainKey(animalId);
        // T-1156: a caravan's animal is not the fortress's to train (sold since the order, or a
        // merchant's caged dog): the order is dropped. A caged one of its own waits for its release.
        if (this.host.factionOf(animalId) !== 'fortress') {
          this.host.clearPendingTrain(animalId);
          if (sink.exists(key)) sink.cancelKey(key, 'target_gone');
          continue;
        }
        if (!this.host.animalOurs(animalId)) continue;
        const kennel = this.leadTo(sink, key, animalId, kennels);
        if (kennel === null) continue;
        sink.create(key, {
          type: 'train_animal',
          target: { kind: 'entity', ref: animalId },
          workTile: kennel,
          data: { animal: animalId, kind, anchorTile: kennel },
        });
      }
      for (const [cageId, creatureId] of Array.from(this.host.pendingTame.entries()).sort((a, b) => a[0] - b[0])) {
        const key = tameKey(cageId);
        const tile = this.host.alive(creatureId) ? this.host.cageTile(creatureId) : null;
        if (tile === null) {
          this.host.clearPendingTame(cageId);
          if (sink.exists(key)) sink.cancelKey(key, 'target_gone');
          continue;
        }
        // T-1538: the trainer works at the cage. One moved since the job was made (or a job of an older
        // save, worked at the kennel) has its job made again where the cage is now.
        if (sink.byKey(key)?.data['anchorTile'] === tile) continue;
        if (sink.exists(key)) sink.cancelKey(key, 'target_gone');
        if (tile < 0) continue;
        sink.create(key, {
          type: 'tame_animal',
          target: { kind: 'entity', ref: cageId },
          workTile: 'adjacent',
          data: { cage: cageId, creature: creatureId, anchorTile: tile },
        });
      }
    }
    // Eggs are hauled out of their nest box while the standing order is on.
    const jobs = this.host.jobs();
    if (jobs === null) return;
    if (!jobs.standingOrder(AUTO_COLLECT)) {
      // What its collector gave back since is called off too.
      this.leaveProducts(sink);
      return;
    }
    for (const itemId of Array.from(this.host.eggs.keys()).sort((a, b) => a - b)) {
      const record = this.host.eggs.get(itemId) as { readonly box: EntityId };
      const box = buildings.get(record.box);
      if (box === undefined || !this.host.alive(itemId)) continue;
      const key = eggKey(itemId);
      if (sink.exists(key)) continue;
      sink.create(key, {
        type: 'collect_egg',
        target: { kind: 'building', ref: record.box },
        workTile: 'adjacent',
        data: { egg: itemId, anchorTile: box.origin },
      });
    }
    // `08` § Hives: a hive holding a comb is emptied by `collect_honey`.
    for (const hive of this.host.hives()) {
      const b = buildings.get(hive);
      if (b === undefined || b.state !== 'built' || this.host.hiveCombs(hive).length === 0) continue;
      const key = honeyKey(hive);
      if (sink.exists(key)) continue;
      sink.create(key, {
        type: 'collect_honey',
        target: { kind: 'building', ref: hive },
        workTile: 'adjacent',
        data: { hive, anchorTile: b.origin },
      });
    }
  }

  /**
   * Complete production at the farmer's workshop, kennel, or move a collected egg out of its nest box.
   */
  onComplete(jobIn: unknown, ctx: TickContext): void {
    const job = jobIn as Job;
    const animal = job.data['animal'];
    const product = job.data['product'];
    if (job.key.startsWith('slaughter:') && typeof animal === 'number') {
      const creature = ctx.world.entities.get(animal, C.Creature);
      const tile = job.data['anchorTile'];
      // 08 § Slaughter: the animal dies by 17's death, with every field a death carries, and makes
      // its own corpse at the workshop, so 13 makes none. An animal already dying this tick dies of that.
      if (creature !== undefined && typeof tile === 'number' && killCreature(ctx, animal, 'slaughter', 0, { noCorpse: true })) {
        const corpse = ctx.spawn.item(ctx.registry.table('items').index('corpse'),
          ctx.registry.table('materials').index(`${ctx.registry.table('creatures').idOf(creature.species)}_meat`), tile, 1);
        const tame = ctx.world.entities.get(animal, C.Tame);
        ctx.world.entities.add(corpse, C.Corpse, { species: creature.species, diedTick: ctx.tick, wornItems: [], dwarfName: null,
          weight: (ctx.registry.table<{ id: string; size: number }>('creatures').byIndex(creature.species)?.size ?? 0),
          juvenile: tame !== undefined && tame.juvenileUntil > ctx.tick });
        ctx.emit({ type: 'CorpseCreated', id: corpse, creatureId: animal, species: creature.species });
        ctx.world.entities.destroy(animal);
      }
      return;
    }
    if (job.key.startsWith('train_animal:') && typeof animal === 'number') {
      const kind = job.data['kind'] as ('war' | 'hunting') | undefined;
      const s = ctx.registry.table('skills').index('animal_training');
      const skill = ctx.world.entities.get(job.workerId, C.Skills)?.level[s] ?? 0;
      const success = ctx.rng.chance(trainingSuccessChance(skill));
      if (success && (kind === 'war' || kind === 'hunting')) {
        const tame = ctx.world.entities.get(animal, C.Tame);
        if (tame !== undefined) {
          ctx.world.entities.add(animal, C.Tame, { ...tame, trained: kind });
        }
        ctx.emit({ type: 'AnimalTrained', id: animal, kind });
        this.host.clearPendingTrain(animal);
      }
      return;
    }
    if (job.key.startsWith('tame_animal:')) {
      const cageId = job.data['cage'] as EntityId;
      const creatureId = job.data['creature'] as EntityId;
      if (typeof cageId !== 'number' || typeof creatureId !== 'number' || !this.host.alive(creatureId)) {
        if (typeof cageId === 'number') this.host.clearPendingTame(cageId);
        return;
      }
      // Moved, freed or sold under the trainer's hands: `produce` makes the job again or drops the order.
      const anchorTile = job.data['anchorTile'];
      if (typeof anchorTile !== 'number' || this.host.cageTile(creatureId) !== anchorTile) return;
      const s = ctx.registry.table('skills').index('animal_training');
      const skill = ctx.world.entities.get(job.workerId, C.Skills)?.level[s] ?? 0;
      const success = ctx.rng.chance(trainingSuccessChance(skill));
      if (success) {
        const creature = ctx.world.entities.get(creatureId, C.Creature);
        if (creature !== undefined) {
          ctx.world.entities.remove(creatureId, C.Wild);
          ctx.world.entities.add(creatureId, C.Tame, arrivalTame('none'));
          ctx.world.entities.add(creatureId, C.Creature, { ...creature, faction: 'fortress', cagedIn: 0 });

          // Clear occupant from cage item or building
          ctx.world.services.items?.setOccupant?.(creature.cagedIn ?? 0, 0);
          for (const bId of ctx.world.entities.with(C.Building)) {
            const b = ctx.world.entities.get(bId, C.Building);
            if (b !== undefined && (bId === cageId || b.itemId === creature.cagedIn || b.settings['occupantId'] === creatureId)) {
              ctx.world.entities.add(bId, C.Building, { ...b, settings: { ...b.settings, occupantId: 0 } });
            }
          }

          // It steps out beside its cage, or, with no floor free there, where its trainer stands.
          const free = ctx.world.map.neighbors(anchorTile).find((n) => ctx.world.map.kindAt(n) === TileKind.Floor && ctx.readers.pathing.passable(n, 'walker'));
          ctx.world.services.movement?.teleport(creatureId, free ?? ctx.world.services.movement.tileOf(job.workerId));

          this.host.releaseCagedRecord(cageId, creatureId);
          this.host.clearPendingTame(cageId);
          ctx.emit({ type: 'AnimalTamed', id: creatureId });
        }
      }
      return;
    }
    if (job.key.startsWith('let_out:')) {
      const creatureId = job.data['creature'];
      // Freed, sold or carried off under the handler's hands: nothing to open.
      if (typeof creatureId === 'number' && this.host.crated().some((c) => c.id === creatureId && c.tile === job.data['anchorTile'])) this.host.letOut(creatureId);
      return;
    }
    if (job.key.startsWith('cage_animal:')) {
      // The cage was brought to the depot, and the animal came along: it goes in, and lies among the goods.
      const cage = job.inputs[0]?.delivered[0] ?? 0;
      const depotId = job.data['depotId'] as EntityId;
      if (typeof animal !== 'number' || !this.host.forSale().includes(animal) || this.host.saleDepot()?.depotId !== depotId || !ctx.world.entities.has(cage, C.Item)) return;
      this.host.shutIn(ctx, animal, cage);
      layInDepot(ctx, cage, depotId);
      return;
    }
    if (typeof animal === 'number' && typeof product === 'string') {
      const tile = job.data['anchorTile'];
      if (typeof tile === 'number' && this.host.animalNear(animal, tile)) {
        const item = product === 'milk' ? 'milk' : product === 'wool' ? 'wool_raw' : '';
        const material = product === 'milk' ? 'milk' : product === 'wool' ? this.host.woolOf(animal) : '';
        if (item !== '' && material !== '') ctx.spawn.item(ctx.registry.table('items').index(item),
          ctx.registry.table('materials').index(material), tile, 1);
        this.host.ready.delete(productKey(animal, product));
        this.host.spit(job.workerId, animal, ctx.tick, (e) => ctx.emit(e));
        this.host.gave(animal, ctx.tick, (e) => ctx.emit(e));
      }
    }
    const hive = job.data['hive'];
    if (job.key.startsWith('collect_honey:') && typeof hive === 'number') {
      // Every comb to the collector's tile, released for hauling, as `collect_egg` does; then the sting.
      const items = ctx.world.services.items;
      const worker = ctx.world.entities.get(job.workerId, C.Position);
      const combs = this.host.takeCombs(hive);
      if (items !== null && worker !== undefined) {
        const tile = ctx.world.map.index(worker.x, worker.y, worker.z);
        for (const comb of combs) {
          items.attachToCarrier(comb, job.workerId);
          items.dropAt(comb, tile);
          items.release(comb);
        }
      } else if (items !== null) for (const comb of combs) items.release(comb);
      this.host.stingCollector(job.workerId, (e) => ctx.emit(e));
      return;
    }
    const egg = job.data['egg'];
    if (typeof egg === 'number') {
      // Hatched, rotted away or burnt under the collector's hands: there is nothing to lift out.
      if (!this.host.alive(egg)) {
        this.host.eggs.delete(egg);
        return;
      }
      this.host.gave(egg, ctx.tick, (e) => ctx.emit(e));
      this.host.eggs.delete(egg);
      const items = ctx.world.services.items;
      const worker = ctx.world.entities.get(job.workerId, C.Position);
      if (items !== null && worker !== undefined) {
        items.attachToCarrier(egg, job.workerId);
        items.dropAt(egg, ctx.world.map.index(worker.x, worker.y, worker.z));
        items.release(egg);
      }
    }
  }

  /** `08` § Cages, *Sold*: while merchants are at a depot, or on their way to it, each animal to be sold is shut in a cage there. */
  private produceSales(sink: JobSink): void {
    const animals = this.host.forSale();
    const jobs = this.host.jobs();
    if (animals.length === 0) return;
    const depot = this.host.saleDepot();
    for (const id of animals) {
      const key = cageAnimalKey(id);
      const job = jobs?.byKey(key);
      if (depot !== null && job?.data['depotId'] === depot.depotId) continue;
      if (sink.exists(key)) sink.cancelKey(key, 'target_gone');
      if (depot === null) continue;
      sink.create(key, { type: 'cage_animal', target: { kind: 'entity', ref: id }, workTile: depot.tile,
        inputs: [{ filter: { type: this.host.cageType(), unoccupied: true }, count: 1 }], data: { animal: id, depotId: depot.depotId, anchorTile: depot.tile } });
    }
  }

  /** The collecting that nobody has taken up is called off: every egg and every comb stays where it lies. */
  private leaveProducts(sink: JobSink): void {
    callOffUnclaimed(sink, Array.from(this.host.eggs.keys()).sort((a, b) => a - b).map(eggKey));
    callOffUnclaimed(sink, this.host.hives().map(honeyKey));
  }

  /** `11` § Standing orders: with the collecting off, the jobs of it go at once. */
  onStandingOrder(name: string, on: boolean): void {
    const sink = this.host.sink();
    if (name === AUTO_COLLECT && !on && sink !== null) this.leaveProducts(sink);
  }

  /** `08` § Training and taming: the player who cancels the job takes the order back; there is no other way to. */
  onJobEvent(event: GameEvent): void {
    if (event.type !== 'JobCancelled' || event['reason'] !== 'player') return;
    if (event['jobType'] === 'train_animal') this.host.clearPendingTrain(event['target'] as EntityId);
    else if (event['jobType'] === 'tame_animal') this.host.clearPendingTame(event['target'] as EntityId);
  }

  /**
   * `08` § Training and taming (T-1156): a job at a workshop whose animal must come to the worker
   * waits `ANIMAL_WAIT_TICKS` for it once the work is done, then is given back, blocked `animal_away`.
   */
  completeWait(jobIn: unknown): { readonly ticks: number; readonly reason: string } | undefined {
    return leadsAnimal((jobIn as Job).key) ? { ticks: ANIMAL_WAIT_TICKS, reason: 'animal_away' } : undefined;
  }

  /** An `animal_away` job opens again once its animal can walk to the workshop. */
  blockHolds(jobIn: unknown): boolean {
    const job = jobIn as Job;
    const animal = job.data['animal'];
    const tile = job.data['anchorTile'];
    return typeof animal !== 'number' || typeof tile !== 'number' || !this.host.animalCanCome(animal, tile);
  }

  canComplete(jobIn: unknown): boolean {
    const job = jobIn as Job;
    if (!leadsAnimal(job.key)) return true;
    const animal = job.data['animal'];
    const tile = job.data['anchorTile'];
    return typeof animal === 'number' && typeof tile === 'number' && this.host.animalNear(animal, tile);
  }
}

