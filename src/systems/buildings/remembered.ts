/**
 * 14 § Burial, The remembered: the hall's dead whose coffin or slab stands, with the facts their
 * epitaphs are written from (24 § Inspection), and the ancestors a tomb holds (15 § Grief and burial).
 */
import { C } from '@core/components';
import { TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, Tick } from '@core/types';
import type { BuildingStore } from './build';
import type { BurialStore } from './burial';
import { ANCESTORS_MIN_DEAD, ANCESTORS_MIN_TIER } from './constants';
import type { RoomStore } from './rooms';
import type { ZoneStore } from './zones';

/** What is kept of a dwarf from its death; a fact that is not known is left out. */
export interface DeathFacts {
  /** The tick it died. */
  tick: Tick;
  cause?: string;
  /** The killer's name, or a trap's building's; with `killerSpecies`, a species' content id, for a creature. */
  killerName?: string;
  killerSpecies?: string;
  /** Its profession's name, as the Units list had it ("Mason"). */
  profession?: string;
  /** Its first personality trait's content id. */
  trait?: string;
  /** Whole years of age. */
  age?: number;
  /** Creatures slain, in 24's journal at the burial. */
  kills?: number;
}

export interface Remembered {
  dwarfId: EntityId;
  name: string;
  /** The coffin, or 0 for a slab. */
  coffinId: EntityId;
  /** The coffin's or the slab's building. */
  buildingId: EntityId;
  /** The tick of the burial. */
  tick: Tick;
  facts?: DeathFacts;
}

const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

export class RememberedStore {
  /** In the order they were buried. */
  readonly entries: Remembered[] = [];
  /** The facts of the dead not remembered: no coffin and no slab, or none any more. */
  readonly deaths = new Map<EntityId, DeathFacts>();

  constructor(private readonly buildings: BuildingStore, private readonly rooms: RoomStore, private readonly zones: ZoneStore,
    private readonly burial: BurialStore) {}

  handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'CreatureDied') this.died(event, ctx);
    else if (event.type === 'Buried') this.buried(event, ctx);
    else if (event.type === 'BuildingRemoved') this.removed(event['id'] as EntityId);
  }

  private died(event: GameEvent, ctx: TickContext): void {
    const profession = text(event['profession']);
    const trait = text(event['trait']);
    // Only a fortress dwarf's death carries them (17 § Death and corpses).
    if (profession === undefined && trait === undefined) return;
    const cause = text(event['cause']);
    const killerName = text(event['killerName']);
    const species = event['killerSpecies'];
    const killerSpecies = typeof species === 'number' ? ctx.registry.table<{ id: string }>('creatures').byIndex(species)?.id : undefined;
    const age = event['ageTicks'];
    this.deaths.set(event['id'] as EntityId, {
      tick: ctx.tick,
      ...(cause === undefined ? {} : { cause }),
      ...(killerName === undefined ? {} : { killerName }),
      ...(killerSpecies === undefined ? {} : { killerSpecies }),
      ...(profession === undefined ? {} : { profession }),
      ...(trait === undefined ? {} : { trait }),
      ...(typeof age === 'number' ? { age: Math.floor(age / TICKS_PER_YEAR) } : {}),
    });
  }

  private buried(event: GameEvent, ctx: TickContext): void {
    const dwarfId = event['dwarfId'] as EntityId;
    // A stranger's remains are laid to rest, and not remembered.
    if (!this.burial.dead.has(dwarfId)) return;
    const name = text(event['name']) ?? '';
    // Nor is one of a caravan's people, who never had a name here and bears its kind's.
    if (name === ctx.registry.table<{ id: string; name: string }>('creatures').byId('dwarf')?.name) return;
    const coffinId = event['coffinId'] as EntityId;
    const buildingId = coffinId !== 0 ? coffinId : this.slabOf(dwarfId, ctx);
    if (this.buildings.get(buildingId)?.state !== 'built') return;
    const old = this.entries.findIndex((entry) => entry.dwarfId === dwarfId);
    const before = old < 0 ? undefined : this.entries.splice(old, 1)[0];
    const kept = this.deaths.get(dwarfId) ?? before?.facts;
    this.deaths.delete(dwarfId);
    const kills = ctx.readers.has('24')
      ? ctx.readers.of<{ kills(): readonly { name: string; count: number }[] }>('24').kills().find((kill) => kill.name === name)?.count ?? 0 : 0;
    this.entries.push({ dwarfId, name, coffinId, buildingId, tick: ctx.tick,
      ...(kept === undefined ? {} : { facts: { ...kept, ...(kills > 0 ? { kills } : {}) } }) });
  }

  /** The built slab that names the dwarf: the newest one, or 0. */
  private slabOf(dwarfId: EntityId, ctx: TickContext): EntityId {
    return this.buildings.byType('memorial_slab').filter((id) => {
      const b = this.buildings.get(id);
      return b?.state === 'built' && ctx.world.entities.get(b.itemId, C.Item)?.memorialDwarfId === dwarfId;
    }).sort((a, b) => b - a)[0] ?? 0;
  }

  /** The coffin or slab is gone: the dead is remembered no more, and a slab can name it again. */
  private removed(buildingId: EntityId): void {
    const at = this.entries.findIndex((entry) => entry.buildingId === buildingId);
    if (at < 0) return;
    const [entry] = this.entries.splice(at, 1);
    if (entry === undefined) return;
    if (entry.facts !== undefined) this.deaths.set(entry.dwarfId, entry.facts);
    const dead = this.burial.dead.get(entry.dwarfId);
    if (dead !== undefined) dead.buried = false;
  }

  /** The entries whose coffin or slab stands on a tile of the zone, in the order they were buried. */
  restingIn(zoneId: EntityId): Remembered[] {
    return this.entries.filter((entry) => {
      const origin = this.buildings.get(entry.buildingId)?.origin;
      return origin !== undefined && this.zones.zonesAt(origin).includes(zoneId);
    });
  }

  /** The built coffins with a body on a tomb's tiles, a stranger's too. */
  deadIn(zoneId: EntityId): number {
    return this.buildings.coffins.filter((id) => {
      const b = this.buildings.get(id);
      return b?.state === 'built' && ((b.settings['occupantId'] as number | undefined) ?? 0) !== 0 && this.zones.zonesAt(b.origin).includes(zoneId);
    }).length;
  }

  /** The best tier of a tomb with ancestors in it, or null for none. */
  ancestorTier(): number | null {
    // Most fortresses have too few dead for any tomb: no tomb is counted then.
    if (this.buildings.coffins.length < ANCESTORS_MIN_DEAD) return null;
    let best: number | null = null;
    for (const zoneId of this.zones.all()) {
      if (this.zones.typeIdOf(zoneId) !== 'tomb') continue;
      const tier = this.rooms.room(zoneId)?.tier ?? 0;
      if (tier < ANCESTORS_MIN_TIER || (best !== null && tier <= best)) continue;
      if (this.deadIn(zoneId) >= ANCESTORS_MIN_DEAD) best = tier;
    }
    return best;
  }

  serialize(): { remembered?: Remembered[]; deathFacts?: [EntityId, DeathFacts][] } {
    return {
      ...(this.entries.length > 0 ? { remembered: this.entries.map(copyOf) } : {}),
      ...(this.deaths.size > 0 ? { deathFacts: Array.from(this.deaths).sort((a, b) => a[0] - b[0]).map(([id, facts]) => [id, { ...facts }]) } : {}),
    };
  }

  restore(entries: readonly Remembered[], deaths: readonly [EntityId, DeathFacts][]): void {
    this.entries.splice(0, this.entries.length, ...entries.map(copyOf));
    this.deaths.clear();
    for (const [id, facts] of deaths) this.deaths.set(id, { ...facts });
  }
}

function copyOf(entry: Remembered): Remembered {
  return { ...entry, ...(entry.facts === undefined ? {} : { facts: { ...entry.facts } }) };
}
