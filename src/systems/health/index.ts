/**
 * Health & Medicine system: `02-systems/17-health-and-medicine.md`.
 */

import { C } from '@core/components';
import type { CommandType } from '@core/command-types';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import {
  BaseSystem,
  type InitContext,
  type SystemId,
  type TickContext,
} from '@core/system';
import type { BodySlot, EntityId, TileIndex } from '@core/types';
import { BODY_SLOTS } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import {
  DROWN_DAMAGE,
  HEALTH_CADENCE,
  HEALTH_PHASE,
  LIGHTNING_BURN_PERCENT,
  STARVE_PERCENT,
} from './constants';
import { biteNewBearers } from './bites';
import { HealthProducer } from './producer';
import { validHospitalSupplies } from './supplies';
import { type HealthReader, makeHealthReader } from './reader';
import type { ItemsReader } from '@systems/items/reader';
import type { HealthStateV1 } from './state';
import {
  applyDamage,
  handleDailyInfection,
  handleFell,
  handleHourlyTemperature,
  killCreature,
  tickHealth,
} from './tick';
import { bedridden } from './wounds';

export type { HealthReader } from './reader';
export { bodyPartNames, permanentText } from './reader';
export * from './constants';
export * from './wounds';
export * from './state';

/** creatures.md § Damage taken: what of a blow or a burn a species takes by its type, at least one of any that lands. */
function taken(ctx: TickContext, id: EntityId, type: string, amount: number): number {
  const species = ctx.world.entities.get(id, C.Creature)?.species ?? -1;
  const percent = ctx.registry.table<{ id: string; takes?: Readonly<Record<string, number>> }>('creatures').byIndex(species)?.takes?.[type];
  return percent === undefined || amount <= 0 ? amount : Math.max(1, Math.floor((amount * percent) / 100));
}

export class HealthSystem extends BaseSystem<HealthStateV1> {
  override readonly id: SystemId = '17';
  override readonly order: number = 17;
  override readonly cadence: number = HEALTH_CADENCE;
  override readonly phase: number = HEALTH_PHASE;

  override readonly subscribes: readonly EventType[] = [
    'DamageDealt',
    'BurnDamage',
    'MagmaContact',
    'CreatureSubmerged',
    'Fell',
    'LightningStrike',
    'Starvation',
    'HourPassed',
    'DayPassed',
    'CreatureDied',
    'Slept',
    'CreatureStunned',
    'Mended',
    'SummonFaded',
    'SortieRunner',
    'SortieReturned',
    'StrayCameHome',
    'CaptiveReturned',
  ];

  override readonly ownsCommands: readonly CommandType[] = ['SetHospitalSupplies'];

  private rngRef: RngStream | null = null;
  private readerRef: HealthReader | null = null;
  private readonly wounded: Set<EntityId> = new Set();
  private readonly hospitals: EntityId[] = [];
  private readonly pendingTreatments = new Map<EntityId, Set<string>>();
  private readonly lastAttacker: Map<EntityId, EntityId> = new Map();
  private readonly lastDrownTick: Map<EntityId, number> = new Map();
  private readonly floorSleepers: Set<EntityId> = new Set();
  private readonly lastHospitalTier: Map<EntityId, number> = new Map();
  /** `CreatureStunned`: the tick each stun ends (§ Consciousness). */
  private readonly stunnedUntil: Map<EntityId, number> = new Map();
  /** The season (`year × 4 + season`) of the last `Frostbitten` alert, -1 for none (saved). */
  private readonly frostbite = { alertedSeason: -1 };

  get rng(): RngStream {
    if (this.rngRef === null) throw new Error('17 health: used before init');
    return this.rngRef;
  }

  override init(ctx: InitContext): void {
    this.rngRef = ctx.rng;
    this.readerRef = makeHealthReader(ctx.world.entities, ctx.registry, this.wounded,
      (id) => (ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').carriedItems(id) : []));

    // Registrations
    ctx.register.inspector('creature', { id: 'health', order: 12 });
    ctx.register.announcement('PatientAdmitted', {
      severity: 'note',
      stringKey: 'announce.patient_admitted',
    });
    ctx.register.announcement('CreatureUnconscious', {
      severity: 'alert',
      stringKey: 'announce.dwarf_unconscious',
    });
    ctx.register.announcement('CreatureDied', {
      severity: 'danger',
      stringKey: 'announce.dwarf_died',
    });
    ctx.register.announcement('InfectionStarted', {
      severity: 'alert',
      stringKey: 'announce.infection',
    });
    ctx.register.announcement('NoDressing', {
      severity: 'alert',
      stringKey: 'announce.no_dressing',
    });
    ctx.register.announcement('NoMedic', {
      severity: 'alert',
      stringKey: 'announce.no_medic',
    });
    ctx.register.announcement('Frostbitten', {
      severity: 'alert',
      stringKey: 'announce.frostbitten',
    });
    ctx.register.announcement('ArtifactBit', { severity: 'note', stringKey: 'announce.artifact.bit' });
    ctx.register.announcement('ArtifactStood', { severity: 'note', stringKey: 'announce.artifact.stood' });
    ctx.register.announcement('LimbLost', {
      severity: 'alert',
      stringKey: 'announce.limb_lost',
    });

    ctx.register.jobProducer(
      new HealthProducer({
        rng: ctx.rng,
        entities: ctx.world.entities,
        map: ctx.world.map,
        registry: ctx.registry,
        pendingTreatments: this.pendingTreatments,
        reach: (tile) => ctx.readers.pathing.passable(tile, 'walker', { faction: 'fortress' }),
      }),
    );
  }

  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    if (cmd.type === 'SetHospitalSupplies') {
      const zoneId = cmd['zoneId'] as EntityId;
      const wants = cmd['wants'];
      if (!ctx.readers.has('14')) return reject('precondition_failed');
      const buildings = ctx.readers.of<BuildingsReader>('14');
      const z = buildings.zone(zoneId);
      if (!z || z.type !== 'hospital') return reject('precondition_failed');
      if (!validHospitalSupplies(wants)) return reject('bad_setting');
      const zoneComp = ctx.world.entities.get(zoneId, C.Zone);
      if (zoneComp) {
        ctx.world.entities.add(zoneId, C.Zone, {
          ...zoneComp,
          settings: { ...zoneComp.settings, 'desired supplies': { ...wants } },
        });
        // As 14's `SetZoneSetting` does: 13 looks again at the goods with no home, which a raised supply may now take.
        ctx.emit({ type: 'ZoneChanged', zoneId, zoneType: z.type, change: 'settings', tiles: z.tiles.slice() });
      }
      return OK;
    }
    return reject('precondition_failed');
  }

  override reader(): HealthReader {
    if (this.readerRef === null) throw new Error('17 health: reader before init');
    return this.readerRef;
  }

  override tick(ctx: TickContext): void {
    tickHealth(ctx, this.wounded, this.lastAttacker, this.lastHospitalTier, this.stunnedUntil);
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'CreatureDied') {
      const id = event['id'] as EntityId;
      this.wounded.delete(id);
      this.lastAttacker.delete(id);
      this.lastDrownTick.delete(id);
      this.lastHospitalTier.delete(id);
      this.pendingTreatments.delete(id);
      this.stunnedUntil.delete(id);
      return;
    }

    // 27 § Being away: who comes home hurt is among the wounded again.
    if (event.type === 'SortieRunner' || event.type === 'SortieReturned' || event.type === 'StrayCameHome' || event.type === 'CaptiveReturned') {
      const back = [event['dwarfId'], event['animalId'], ...(event['home'] as EntityId[] ?? []), ...(event['beasts'] as EntityId[] ?? [])] as (EntityId | undefined)[];
      for (const id of back) {
        if (id === undefined) continue;
        // Who dies of what he brought home did not die of whoever last struck him here.
        this.lastAttacker.delete(id);
        if (ctx.world.entities.get(id, C.Body)?.parts.some((p) => p.wounds.length > 0) === true) this.wounded.add(id);
      }
      return;
    }

    if (event.type === 'SummonFaded') {
      // 25 § Summons: a summon's day is over. It dies here, so every system's cleanup runs.
      killCreature(ctx, event['id'] as EntityId, 'faded');
      return;
    }

    if (event.type === 'CreatureStunned') {
      // The creature lies unconscious until `until`, kept in `wounded` so the health tick wakes it.
      const id = event['id'] as EntityId;
      const until = event['until'] as number;
      const b = ctx.world.entities.get(id, C.Body);
      if (!ctx.world.entities.alive(id) || b === undefined || typeof until !== 'number' || until <= ctx.tick) return;
      this.stunnedUntil.set(id, Math.max(until, this.stunnedUntil.get(id) ?? 0));
      this.wounded.add(id);
      if (b.conscious) {
        b.conscious = false;
        ctx.emit({ type: 'CreatureUnconscious', id });
      }
      return;
    }

    if (event.type === 'Mended') {
      // 25's Mend: every bleeding wound bandaged, light wounds closed with their hp back, the rest cleaned.
      const id = event['id'] as EntityId;
      const b = ctx.world.entities.get(id, C.Body);
      if (!ctx.world.entities.alive(id) || b === undefined) return;
      for (const part of b.parts) {
        const kept = [];
        for (const w of part.wounds) {
          if (w.severity === 'light') {
            part.hp = Math.min(part.maxHp, part.hp + w.damage);
            continue;
          }
          if (w.bleed > 0 && !w.bandaged) {
            w.bandaged = true;
            w.bleed = 0;
          }
          w.cleaned = true;
          kept.push(w);
        }
        part.wounds = kept;
      }
      return;
    }

    if (event.type === 'DamageDealt') {
      const defender = (event['defenderId'] ?? event['defender']) as EntityId;
      const attacker = (event['attackerId'] ?? event['attacker'] ?? 0) as EntityId;
      const part = event['part'] as BodySlot;
      const damageType = (event['damageType'] ?? 'blunt') as string;
      const amount = taken(ctx, defender, damageType, (event['amount'] as number) ?? 0);
      // A `clean` hit (25's mishap burn) makes a wound that cannot take infection.
      applyDamage(ctx, defender, part, damageType, amount, attacker, this.wounded, this.lastAttacker, 'killed', this.lastHospitalTier, event['clean'] === true, false,
        Number(event['weaponId'] ?? 0));
      return;
    }

    if (event.type === 'Fell') {
      handleFell(event as Record<string, unknown>, ctx, this.rng, this.wounded, this.lastAttacker);
      return;
    }

    if (event.type === 'BurnDamage') {
      const id = event['id'] as EntityId;
      const amount = taken(ctx, id, 'burn', (event['amount'] as number) ?? 5);
      const b = ctx.world.entities.get(id, C.Body);
      // What lives in magma does not mind a fire.
      const kind = ctx.registry.table<{ id: string; flags?: { magmaSafe?: boolean } }>('creatures').byIndex(ctx.world.entities.get(id, C.Creature)?.species ?? -1);
      if (b !== undefined && kind?.flags?.magmaSafe !== true) {
        const nonDestroyedParts: BodySlot[] = [];
        for (let i = 0; i < b.parts.length; i += 1) {
          if (!b.parts[i]?.destroyed) nonDestroyedParts.push(BODY_SLOTS[i] as BodySlot);
        }
        if (nonDestroyedParts.length > 0) {
          const part = nonDestroyedParts[this.rng.int(0, nonDestroyedParts.length - 1)] as BodySlot;
          applyDamage(ctx, id, part, 'burn', amount, 0, this.wounded, this.lastAttacker, 'burnt');
        }
      }
      return;
    }

    if (event.type === 'MagmaContact') {
      const entities = (event['entities'] as readonly EntityId[]) ?? [];
      const speciesTable = ctx.registry.table<{ id: string; flags?: { magmaSafe?: boolean } }>('creatures');
      for (const id of entities) {
        if (!ctx.world.entities.alive(id)) continue;
        const creature = ctx.world.entities.get(id, C.Creature);
        if (creature) {
          const sp = speciesTable.byIndex(creature.species);
          if (sp?.flags?.magmaSafe === true) continue;
        }
        const b = ctx.world.entities.get(id, C.Body);
        const torsoHp = b?.parts[1]?.maxHp ?? 60;
        applyDamage(ctx, id, 'torso', 'burn', torsoHp * 2, 0, this.wounded, this.lastAttacker, 'magma');
      }
      return;
    }

    if (event.type === 'CreatureSubmerged') {
      const id = event['id'] as EntityId;
      if (!ctx.world.entities.alive(id)) return;
      const lastTick = this.lastDrownTick.get(id);
      if (lastTick === ctx.tick) return; // already damaged this tick
      this.lastDrownTick.set(id, ctx.tick);

      const creature = ctx.world.entities.get(id, C.Creature);
      if (creature) {
        const speciesTable = ctx.registry.table<{ id: string; movementClass: string }>('creatures');
        const sp = speciesTable.byIndex(creature.species);
        if (sp?.movementClass === 'aquatic' || sp?.movementClass === 'amphibious') return;
      }
      applyDamage(ctx, id, 'torso', 'bruise', DROWN_DAMAGE, 0, this.wounded, this.lastAttacker, 'drowned');
      return;
    }

    if (event.type === 'LightningStrike') {
      const tile = event['tile'] as TileIndex;
      if (typeof tile !== 'number') return;
      const here = ctx.readers.spatial.at(tile);
      for (const id of here) {
        if (!ctx.world.entities.alive(id)) continue;
        const b = ctx.world.entities.get(id, C.Body);
        if (b !== undefined) {
          const headHp = b.parts[0]?.maxHp ?? 30;
          const torsoHp = b.parts[1]?.maxHp ?? 60;
          applyDamage(ctx, id, 'head', 'burn', Math.floor((headHp * LIGHTNING_BURN_PERCENT) / 100), 0, this.wounded, this.lastAttacker, 'lightning');
          applyDamage(ctx, id, 'torso', 'burn', Math.floor((torsoHp * LIGHTNING_BURN_PERCENT) / 100), 0, this.wounded, this.lastAttacker, 'lightning');
        }
      }
      return;
    }

    if (event.type === 'Starvation') {
      const id = event['id'] as EntityId;
      if (!ctx.world.entities.alive(id)) return;
      if (!ctx.world.entities.has(id, C.Needs)) {
        // Animal starvation -> death
        killCreature(ctx, id, 'starvation', 0, typeof event['at'] === 'number' ? { at: event['at'] } : {});
        return;
      }
      // Dwarf starvation: 8% of torso hp daily as wasting
      const b = ctx.world.entities.get(id, C.Body);
      if (b !== undefined && b.parts[1]) {
        const torsoMaxHp = b.parts[1].maxHp;
        const amount = (torsoMaxHp * STARVE_PERCENT) / 100;
        // 17 § Death: a dwarf who wasted for want of drink dies of thirst, not of starvation.
        applyDamage(ctx, id, 'torso', 'wasting', amount, 0, this.wounded, this.lastAttacker, event['need'] === 'thirst' ? 'thirst' : 'starvation');
      }
      return;
    }

    if (event.type === 'Slept') {
      if (event['onFloor'] === true) {
        this.floorSleepers.add(event['id'] as EntityId);
      }
      return;
    }

    if (event.type === 'HourPassed') {
      biteNewBearers(ctx, this.wounded, this.lastAttacker);
      // § Permanent injuries: one without legs who is no patient (discharged in an older save, come home from a raid) is admitted on the next health tick.
      for (const id of ctx.world.entities.with(C.Attributes, C.Body)) {
        if (!ctx.world.entities.has(id, C.Patient) && bedridden(ctx.world.entities.get(id, C.Body))) this.wounded.add(id);
      }
      handleHourlyTemperature(ctx, this.rng, this.wounded, this.lastAttacker, this.frostbite);
      return;
    }

    if (event.type === 'DayPassed') {
      handleDailyInfection(ctx, this.rng, this.wounded, this.lastAttacker, this.floorSleepers);
      this.floorSleepers.clear();
      return;
    }
  }

  serialize(): HealthStateV1 {
    const stuns = Array.from(this.stunnedUntil).sort(([a], [b]) => a - b);
    const pending = Array.from(this.pendingTreatments).sort(([a], [b]) => a - b)
      .map(([id, kinds]): [EntityId, string[]] => [id, Array.from(kinds).sort()]);
    return {
      stateVersion: 1,
      wounded: Array.from(this.wounded).sort((a, b) => a - b),
      hospitals: this.hospitals.slice(),
      patientJobs: [],
      ...(pending.length === 0 ? {} : { pendingTreatments: pending }),
      ...(stuns.length === 0 ? {} : { stunnedUntil: stuns }),
      ...(this.frostbite.alertedSeason < 0 ? {} : { frostbiteAlerted: this.frostbite.alertedSeason }),
      ...(this.floorSleepers.size === 0 ? {} : { floorSleepers: Array.from(this.floorSleepers).sort((a, b) => a - b) }),
      ...(this.lastAttacker.size === 0 ? {} : { lastAttacker: Array.from(this.lastAttacker).sort(([a], [b]) => a - b) }),
      ...(this.lastHospitalTier.size === 0 ? {} : { lastHospitalTier: Array.from(this.lastHospitalTier).sort(([a], [b]) => a - b) }),
      rng: this.rng.state(),
    };
  }

  deserialize(state: HealthStateV1, ctx: InitContext): void {
    if (this.rngRef === null) this.init(ctx);
    this.wounded.clear();
    for (const id of state.wounded) this.wounded.add(id);
    this.hospitals.length = 0;
    this.hospitals.push(...state.hospitals);
    this.pendingTreatments.clear();
    for (const [id, kinds] of state.pendingTreatments ?? []) this.pendingTreatments.set(id, new Set(kinds));
    this.stunnedUntil.clear();
    for (const [id, until] of state.stunnedUntil ?? []) this.stunnedUntil.set(id, until);
    this.frostbite.alertedSeason = state.frostbiteAlerted ?? -1;
    this.floorSleepers.clear();
    for (const id of state.floorSleepers ?? []) this.floorSleepers.add(id);
    this.lastAttacker.clear();
    for (const [id, attacker] of state.lastAttacker ?? []) this.lastAttacker.set(id, attacker);
    this.lastHospitalTier.clear();
    for (const [id, tier] of state.lastHospitalTier ?? []) this.lastHospitalTier.set(id, tier);
    this.rng.setState(state.rng);
  }
}
