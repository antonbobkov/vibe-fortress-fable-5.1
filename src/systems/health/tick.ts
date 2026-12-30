/**
 * Health tick and event handling:
 * `02-systems/17-health-and-medicine.md` and `04-implementation/algorithms/combat-and-health.md`.
 */

import { isBloodless, isBodiless, speciesHas } from '@core/species-flags';
import { C, type Wound } from '@core/components';
import { effectValue } from '@core/effects';
import {
  BADLY_HEALED_TORSO_BLOOD_PERCENT,
  BLOOD_DEATH_PERCENT,
  BLOOD_REGEN_PER_TICK,
  BLOOD_UNCONSCIOUS_PERCENT,
  CLOT_TICKS,
  COLD_GRACE_HOURS,
  DROWN_DAMAGE,
  FALL_DAMAGE_PER_LEVEL_SQ,
  INFECTION_BEATEN_DAYS,
  INFECTION_DEATH_PERMILLE,
  INFECTION_PERMILLE,
  PAIN_DISCHARGE,
  PAIN_UNCONSCIOUS,
  SUTURED_HEAL_PERCENT,
  TEMPERATURE_INJURY_DAMAGE,
  UNTREATED_FRACTURE_PERCENT,
  DRESSING_TREATMENTS,
} from './constants';
import { COLD_INJURY_C, HEAT_INJURY_C } from '@systems/materials/constants';
import { FLUID_DEEP_LEVEL, FLUID_MAX_LEVEL, SEASONS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { WADE_LARGE_SIZE } from '@core/path-constants';
import { FluidType, TileFlag, TileKind } from '@core/map3d';
import { landingTile, liesAsleep } from '@core/movement';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import type { BodySlot, EntityId, TileIndex } from '@core/types';
import { BODY_SLOTS } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { CombatReader } from '@systems/combat';
import { armorCovering } from '@systems/combat/melee';
import { killedByMistake } from '@systems/combat/mishap';
import { NO_JOB } from '@systems/dwarves/brain';
import { itemEffect } from '@systems/items/item-effects';
import type { ItemsReader } from '@systems/items/reader';
import type { JobsReader } from '@systems/jobs';
import { greatSpecies } from '@systems/threats/hidden-eyes';
import { bedridden, createWound, exposed, heldBy, severityFor, woundTreatmentNeeds, woundTypeFor } from './wounds';
import { depotDressings, dressingReached, dressingsDepot } from './depot-dressings';
import { standsOn } from './last-stand';
import { hasCrutchItem } from './reader';

const LIMB_SLOTS: readonly BodySlot[] = ['left_arm', 'right_arm', 'left_leg', 'right_leg'];

// Death is delivered at the end of the tick. Until then the entity remains alive and another
// lethal event can reach this function. Entity stores differ after save/load, so this guard cannot
// carry a pending death into a restored world.
const emittedDeaths = new WeakMap<object, Set<EntityId>>();

/**
 * 17 § Death and corpses: the one death every creature dies, `CreatureDied` with every field of the
 * event catalog's row. `options.noCorpse` marks a death whose emitter leaves its own remains (08's
 * slaughter makes its corpse, 18's restless dead collapse to bones), for which 13 makes no corpse.
 * False when the creature is gone or its death is already on its way this tick.
 */
export function killCreature(
  ctx: TickContext,
  id: EntityId,
  cause: string,
  killerId: EntityId = 0,
  options: { readonly noCorpse?: boolean; readonly untreated?: Untreated; /** Where it lies, for one that stands on no tile (in a cage). */ readonly at?: TileIndex } = {},
): boolean {
  const entities = ctx.world.entities;
  if (!entities.alive(id)) return false;
  // What has no body dies of nothing that kills one: a freeze, a bridge, a hunger. It fades, or its dawn comes.
  if (isBodiless(entities, id) && cause !== 'faded' && cause !== 'dawn') return false;
  let emitted = emittedDeaths.get(entities);
  if (emitted?.has(id)) return false;
  if (emitted === undefined) {
    emitted = new Set<EntityId>();
    emittedDeaths.set(entities, emitted);
  }
  emitted.add(id);
  const pos = entities.get(id, C.Position);
  const at = pos ? ctx.world.map.index(pos.x, pos.y, pos.z) : options.at ?? -1;
  // 22 § Flight: a flier that dies in the air falls; its corpse lies where it lands.
  const tile = at >= 0 && ctx.world.map.kindAt(at) === TileKind.Open ? landingTile(ctx.world.map, at) : at;
  const creature = entities.get(id, C.Creature);
  const equip = entities.get(id, C.Equipment);
  const wornItems = equip
    ? [
        equip.weapon,
        equip.shield,
        ...Object.values(equip.armor),
        ...Object.values(equip.clothing),
        equip.quiver,
      ].filter((w) => w !== 0)
    : [];
  // The killer's name and species go with the event, for a line drawn after the killer is gone too;
  // a killer that is not a creature, a trap, is named by its building.
  const killer = killerId === 0 ? undefined : entities.get(killerId, C.Creature);
  const trap = killerId === 0 || killer !== undefined ? undefined : entities.get(killerId, C.Building);
  const killerName = killer?.name ?? (trap === undefined ? '' : ctx.registry.table<{ id: string; name: string }>('buildings').byIndex(trap.type)?.name ?? '');

  const mistake = killedByMistake(entities, ctx.registry, killerId, id);

  ctx.emit({
    type: 'CreatureDied',
    id,
    cause,
    killerId,
    ...(killerId === 0 ? {} : { killerName, ...(killer === undefined ? {} : { killerSpecies: killer.species }) }),
    ...(mistake === undefined ? {} : { mistake }),
    tile,
    species: creature?.species,
    name: creature?.name,
    faction: creature?.faction,
    // A wild animal is the killer's enemy while it attacks; combat reads this once the victim is gone.
    wildState: entities.get(id, C.Wild)?.state,
    // A pet's owner (0 for none): the log draws a pet's death as an alert once the pet is gone.
    petOf: entities.get(id, C.Tame)?.petOf ?? 0,
    ageTicks: creature?.ageTicks,
    wornItems,
    ...epitaphFacts(ctx, id, creature?.faction),
    // 18 § Siege breakers, the catapult: a machine (`construct`) leaves its wreck, which 18 drops, and no corpse.
    // A species of the word `noCorpse` leaves none by any death; 13 lays down its bones and what it bore.
    ...(options.noCorpse === true || isConstruct(ctx, creature?.species) || speciesHas(ctx.registry, creature?.species, 'noCorpse') ? { noCorpse: true } : {}),
    ...(options.untreated !== undefined ? { untreated: options.untreated } : {}),
  });
  return true;
}

/**
 * The creature was killed, and its `CreatureDied` is out or waits for this tick's dispatch. For who finds it gone: a
 * beast struck dead on its last step off the map is taken away before the event is read, and did not get away (T-1793).
 */
export function wasKilled(entities: object, id: EntityId): boolean {
  return emittedDeaths.get(entities)?.has(id) === true;
}

/**
 * A fortress dwarf's profession and first trait, which 14 keeps for its epitaph (14 § Burial, The
 * remembered): the dwarf is gone when 14 hears of its death.
 */
function epitaphFacts(ctx: TickContext, id: EntityId, faction: string | undefined): { profession?: string; trait?: string } {
  const traits = ctx.world.entities.get(id, C.Personality)?.traits;
  if (faction !== 'fortress' || traits === undefined) return {};
  const profession = ctx.readers.has('12') ? ctx.readers.of<{ professionOf(id: EntityId): string }>('12').professionOf(id) : '';
  const trait = ctx.registry.table<{ id: string }>('personality').byIndex(traits[0] ?? 0)?.id;
  return { ...(profession === '' ? {} : { profession }), ...(trait === undefined ? {} : { trait }) };
}

/** A machine, not a body (`creatures.md` § Column key, `construct`: the Gloam catapult). */
export function isConstruct(ctx: Pick<TickContext, 'registry'>, species: number | undefined): boolean {
  if (species === undefined) return false;
  return ctx.registry.table<{ id: string; flags?: { construct?: boolean } }>('creatures').byIndex(species)?.flags?.construct === true;
}

function findHospitalOrFreeBed(ctx: TickContext, patientId: EntityId): { hospitalZoneId: EntityId; bedId: EntityId; hospitalTier: number } {
  if (!ctx.readers.has('14')) return { hospitalZoneId: 0, bedId: 0, hospitalTier: 0 };
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const beds = new Set(buildings.byTag('sleep'));
  for (const hz of buildings.zonesOfType('hospital')) {
    for (const tile of buildings.zone(hz)?.tiles ?? []) {
      const bedId = buildings.at(tile);
      if (!beds.has(bedId) || buildings.get(bedId)?.state !== 'built') continue;
      const holder = buildings.bedHolder(bedId);
      if (holder === 0 || holder === patientId) {
        return { hospitalZoneId: hz, bedId, hospitalTier: buildings.room(hz)?.tier ?? 0 };
      }
    }
  }
  return { hospitalZoneId: 0, bedId: buildings.freeBeds(patientId)[0] ?? 0, hospitalTier: 0 };
}

/**
 * 17 § Player-facing behavior: a dwarf bleeding from a wound that bleeds until it is bandaged (not a
 * light one, which clots), while no bandage or cloth is to be had and no medic is bringing one, raises
 * `NoDressing` once; a later such wound raises it again. While no other dwarf has the medicine labor,
 * the same wound raises `NoMedic` once (T-1364), kept in `noMedicAlerted` by the same rule.
 */
function warnNoDressing(ctx: TickContext, id: EntityId, wounds: readonly Wound[]): void {
  const entities = ctx.world.entities;
  const patient = entities.get(id, C.Patient);
  if (patient === undefined) return;
  if (noDressingFor(ctx, id, wounds, patient.noDressingAlerted, 'stop_bleeding')) {
    entities.add(id, C.Patient, { ...patient, noDressingAlerted: ctx.tick });
    // The fortress has dressings, but other wounded's dressing jobs hold every one: the line says so, not "buy them".
    const held = heldDressings(ctx, id);
    if (held === null) ctx.emit({ type: 'NoDressing', id });
    else ctx.emit({ type: 'NoDressing', id, reason: held.untended ? 'dressing_held' : 'dressing_promised', n: held.units, others: held.others, bandages: held.bandages });
  } else {
    const away = dressingAwayFor(ctx, id, wounds, patient.noDressingAlerted);
    if (away !== null) {
      entities.add(id, C.Patient, { ...patient, noDressingAlerted: ctx.tick });
      // The line names the depot when that is where all of it lies.
      const depotId = dressingsDepot(ctx.readers, ctx.registry);
      ctx.emit({ type: 'NoDressing', id, reason: away, ...(depotId === 0 ? {} : { depotId }) });
    }
  }
  const newest = newestUnclotted(wounds);
  if (newest < 0 || (patient.noMedicAlerted !== undefined && newest <= patient.noMedicAlerted) || !ctx.readers.has('11')) return;
  if (ctx.readers.of<JobsReader>('11').workersWithLabor('medicine').some((m) => m !== id)) return;
  entities.add(id, C.Patient, { ...(entities.get(id, C.Patient) ?? patient), noMedicAlerted: ctx.tick });
  ctx.emit({ type: 'NoMedic', id });
}

/** The tick of the newest wound that bleeds until it is bandaged (not a light one, which clots) and bleeds unbandaged; -1 for none. */
function newestUnclotted(wounds: readonly Wound[]): number {
  let newest = -1;
  for (const w of wounds) {
    if (w.bleed > 0 && !w.bandaged && w.severity !== 'light' && w.createdTick > newest) newest = w.createdTick;
  }
  return newest;
}

/** Why a dwarf that bled to death was not bandaged (17 § Death and corpses, T-1364). */
export type Untreated = 'no_dressing' | 'dressing_held' | DressingAway | `${DressingAway}.depot` | 'no_medic' | 'no_way';

/**
 * 17 § Player-facing behavior (T-1442): the bandages and cloth the dressing jobs of other creatures than `id` hold (reserved
 * or brought, not yet put on), in units, for how many of them, whether bandages are among them, and whether some of those
 * jobs have no worker; null when they hold none. Read only when none is to be had, on the alert's and the death's path.
 */
export function heldDressings(ctx: TickContext, id: EntityId): { units: number; others: number; bandages: boolean; untended: boolean } | null {
  if (!ctx.readers.has('11') || !ctx.readers.has('13')) return null;
  const jobs = ctx.readers.of<JobsReader>('11');
  const items = ctx.readers.of<ItemsReader>('13');
  let units = 0;
  let others = 0;
  let bandages = false;
  let untended = false;
  for (const job of jobs.list()) {
    if (job.state === 'done' || job.state === 'cancelled' || job.data['patient'] === id) continue;
    if (!DRESSING_TREATMENTS.includes(jobs.typeOf(job.id) ?? '')) continue;
    let held = 0;
    for (const input of job.inputs) {
      for (const it of input.reserved) {
        const cat = items.itemCategory(it);
        if (!cat.startsWith(DRESSING_CLOTH.category) && !cat.startsWith(DRESSING_BANDAGE.category)) continue;
        if (cat.startsWith(DRESSING_BANDAGE.category)) bandages = true;
        held += items.get(it)?.count ?? 0;
      }
    }
    if (held === 0) continue;
    units += held;
    others += 1;
    if (job.workerId === 0) untended = true;
  }
  return others === 0 ? null : { units, others, bandages, untended };
}

/** Why a dressing the fortress has did not reach a bleeding dwarf: the locked doors, or no way at all. */
export type DressingAway = 'dressing_shut_out' | 'dressing_out_of_reach';

/**
 * 17 § Player-facing behavior: the locks hold the fortress in now (19 § Hearth alert retreat): a
 * `hearth` alert with some door locked, or a `watchful` one with a Lock on alert door still locked
 * from the Hearth alert before it. Never under `calm`.
 */
function locksHold(ctx: TickContext): boolean {
  if (!ctx.readers.has('14') || !ctx.readers.has('16')) return false;
  const alert = ctx.readers.of<CombatReader>('16').alert();
  if (alert === 'calm') return false;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  return buildings.byTag('door').some((door) => buildings.mechanismState(door) === 'locked' &&
    (alert === 'hearth' || buildings.get(door)?.mode === 'lock_on_alert')) || buildings.alertHatches().some((hatch) => buildings.lockedHatchAt(hatch));
}

/**
 * Why a bleeding dwarf's `stop_bleeding` waits for a dressing (blocked for a missing input): the
 * fortress has none to be had (`no_dressing`), or has some but none its carer can reach, behind the
 * locks (`dressing_shut_out`) or with no way to it at all (`dressing_out_of_reach`).
 */
export function dressingLack(ctx: TickContext): 'no_dressing' | DressingAway {
  if (noneToBeHad(ctx)) return 'no_dressing';
  return locksHold(ctx) ? 'dressing_shut_out' : 'dressing_out_of_reach';
}

/**
 * 17 § Death and corpses: why a dwarf bleeding to death from a wound that bleeds until it is bandaged
 * was not bandaged: its `stop_bleeding` waited for a dressing ({@link dressingLack}: none to be had, or
 * none its carer could reach), or none is to be had and no medic carries one, no other dwarf has the medicine labor, or no medic could reach it. Undefined when none
 * of these holds (a medic on the way, a bleeding a medic was too slow for) and for a creature that is
 * no dwarf.
 */
export function untreatedReason(ctx: TickContext, id: EntityId, wounds: readonly Wound[]): Untreated | undefined {
  if (!ctx.world.entities.has(id, C.Attributes) || newestUnclotted(wounds) < 0 || !ctx.readers.has('11')) return undefined;
  const jobs = ctx.readers.of<JobsReader>('11');
  const job = jobs.byKey(`stop_bleeding:${id}`);
  const live = job !== undefined && job.state !== 'done' && job.state !== 'cancelled';
  if (live && job.state === 'blocked' && job.blockedReason === 'missing_input') {
    const lack = dressingLack(ctx);
    if (lack === 'no_dressing') return heldDressings(ctx, id) !== null ? 'dressing_held' : lack;
    return dressingsDepot(ctx.readers, ctx.registry) === 0 ? lack : `${lack}.depot`;
  }
  // A job holding its dressing (reserved or brought) has one, whoever is to put it on.
  const holds = live && job.inputs.some((i) => i.reserved.length > 0 || i.delivered.length > 0);
  if ((!live || (job.workerId === 0 && !holds)) && ctx.readers.has('13')) {
    if (noneToBeHad(ctx)) return heldDressings(ctx, id) === null ? 'no_dressing' : 'dressing_held';
  }
  if (!jobs.workersWithLabor('medicine').some((m) => m !== id)) return 'no_medic';
  if (live && job.state === 'blocked' && job.blockedReason === 'unreachable') return 'no_way';
  return undefined;
}

/**
 * 17 § Player-facing behavior (T-723): the same alert for a fortress animal that `bandage_animal`
 * would treat (§ Animals; not a summon, not caged, not a merchant's), once a wound, kept on its `Tame`.
 */
function warnAnimalNoDressing(ctx: TickContext, id: EntityId, wounds: readonly Wound[]): void {
  const entities = ctx.world.entities;
  const tame = entities.get(id, C.Tame);
  if (tame === undefined || entities.has(id, C.Summoned)) return;
  const creature = entities.get(id, C.Creature);
  if (creature === undefined || creature.faction !== 'fortress' || (creature.cagedIn ?? 0) !== 0) return;
  if (!noDressingFor(ctx, id, wounds, tame.noDressingAlerted, 'bandage_animal')) return;
  entities.add(id, C.Tame, { ...tame, noDressingAlerted: ctx.tick });
  ctx.emit({ type: 'NoDressing', id });
}

/**
 * True when a wound that bleeds until bandaged (not a light one, which clots) was made after the
 * last alert, no one has the creature's bandaging job (`kind`) under way, and no bandage or cloth is
 * to be had in the fortress.
 */
function noDressingFor(ctx: TickContext, id: EntityId, wounds: readonly Wound[], alerted: number | undefined, kind: string): boolean {
  if (!ctx.readers.has('13')) return false;
  const newest = newestUnclotted(wounds);
  if (newest < 0 || (alerted !== undefined && newest <= alerted)) return false;
  if (ctx.readers.has('11') && (ctx.readers.of<JobsReader>('11').byKey(`${kind}:${id}`)?.workerId ?? 0) !== 0) return false;
  return noneToBeHad(ctx);
}

/**
 * T-1373: the fortress has a dressing but the dwarf's `stop_bleeding` waits for one (blocked for a
 * missing input: none its carer can reach), for a wound made after the last alert. Which it is, or null.
 */
function dressingAwayFor(ctx: TickContext, id: EntityId, wounds: readonly Wound[], alerted: number | undefined): DressingAway | null {
  if (!ctx.readers.has('11') || !ctx.readers.has('13')) return null;
  const newest = newestUnclotted(wounds);
  if (newest < 0 || (alerted !== undefined && newest <= alerted)) return null;
  const job = ctx.readers.of<JobsReader>('11').byKey(`stop_bleeding:${id}`);
  if (job === undefined || job.state !== 'blocked' || job.blockedReason !== 'missing_input') return null;
  const lack = dressingLack(ctx);
  if (lack === 'no_dressing') return null;
  // Cloth for sale that a way leads to is taken off the trade for it as its job is made (*Cloth at the depot*).
  const items = ctx.readers.of<ItemsReader>('13');
  const pos = ctx.world.entities.get(id, C.Position);
  const from = pos === undefined ? -1 : ctx.world.map.index(pos.x, pos.y, pos.z);
  if (items.countAvailable(DRESSING_BANDAGE) + items.countAvailable(DRESSING_CLOTH) === 0 &&
    depotDressings(ctx.readers, ctx.registry).some((d) => dressingReached(ctx.readers, d, from))) return null;
  return lack;
}

/** No bandage and no cloth is to be had in the fortress, nor any of its own at a depot or on its way there, which a wound may take (*Cloth at the depot*). */
function noneToBeHad(ctx: TickContext): boolean {
  if (!ctx.readers.has('13')) return true;
  const items = ctx.readers.of<ItemsReader>('13');
  return items.countAvailable(DRESSING_BANDAGE) + items.countAvailable(DRESSING_CLOTH) === 0 && depotDressings(ctx.readers, ctx.registry).length === 0;
}

/** The dressings `stop_bleeding` takes (17 § Patients and hospitals, Bandages first). */
const DRESSING_BANDAGE = { category: 'medical/bandage' } as const;
const DRESSING_CLOTH = { category: 'textile/cloth' } as const;

export function updatePatient(
  ctx: TickContext,
  id: EntityId,
  lastHospitalTier?: Map<EntityId, number>,
): void {
  const entities = ctx.world.entities;
  if (!entities.alive(id)) return;
  // Patient flow is for dwarves (entities with Attributes); a fortress animal is only warned for (T-723).
  if (!entities.has(id, C.Attributes)) {
    const body = entities.get(id, C.Body);
    if (body !== undefined && entities.has(id, C.Tame)) warnAnimalNoDressing(ctx, id, body.parts.flatMap((p) => p.wounds));
    return;
  }
  const b = entities.get(id, C.Body);
  if (b === undefined) return;

  const allWounds = b.parts.flatMap((p) => p.wounds);
  const anyBleeds = allWounds.some((w) => w.bleed > 0 && !w.bandaged);
  const anyUnsplintedFracture = allWounds.some((w) => w.type === 'fracture' && !w.splinted);
  // A light burn admits no one: its dwarf keeps working, and the producer still dresses it.
  const anyUndressedBurn = allWounds.some((w) => w.type === 'burn' && w.severity !== 'light' && !w.dressed);
  const anyInfected = allWounds.some((w) => w.infected);
  // A stun (25's `CreatureStunned`) leaves the body unconscious with wounds that allow consciousness:
  // it admits no one.
  const unconscious = !b.conscious && !(b.pain < PAIN_UNCONSCIOUS && b.blood >= bloodCutoff(b.maxBlood, BLOOD_UNCONSCIOUS_PERCENT));

  const shouldBePatient =
    anyBleeds || anyUnsplintedFracture || anyUndressedBurn || anyInfected || unconscious || bedridden(b);

  const existingPatient = entities.get(id, C.Patient);

  if (shouldBePatient || existingPatient !== undefined) {
    const needs = woundTreatmentNeeds(allWounds);
    if (!b.diagnosed) needs.push('diagnose');
    // A crutch helps one who has a leg left.
    const lostLeg = b.permanent.includes('lost_left_leg') !== b.permanent.includes('lost_right_leg');
    if (lostLeg && !hasCrutchItem(entities, ctx.registry, id, (it) => (ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').carriedItems(it) : []))) needs.push('give_crutch');

    if (!shouldBePatient && existingPatient !== undefined) {
      // A treated patient can remain admitted for pain, but needs no repeated treatment.
      entities.add(id, C.Patient, { ...existingPatient, needs });
    } else if (existingPatient === undefined) {
      const bedInfo = findHospitalOrFreeBed(ctx, id);
      entities.add(id, C.Patient, {
        hospitalZoneId: bedInfo.hospitalZoneId,
        bedId: bedInfo.bedId,
        needs,
        admittedTick: ctx.tick,
      });
      if (lastHospitalTier) lastHospitalTier.set(id, bedInfo.hospitalTier);
      ctx.emit({ type: 'PatientAdmitted', id, hospitalTier: bedInfo.hospitalTier });
    } else {
      if (existingPatient.bedId === 0 || (ctx.readers.has('14') &&
          ctx.readers.of<BuildingsReader>('14').bedHolder(existingPatient.bedId) !== id)) {
        const bedInfo = findHospitalOrFreeBed(ctx, id);
        existingPatient.bedId = bedInfo.bedId;
        if (bedInfo.bedId !== 0) existingPatient.hospitalZoneId = bedInfo.hospitalZoneId;
      }
      entities.add(id, C.Patient, {
        ...existingPatient,
        needs,
      });
    }
    warnNoDressing(ctx, id, allWounds);
  }
  if (!shouldBePatient && existingPatient !== undefined) {
    // Discharge: no bleeding, no unsplinted fractures, no undressed burns, no infection, conscious, pain < PAIN_DISCHARGE
    if (
      !anyBleeds &&
      !anyUnsplintedFracture &&
      !anyUndressedBurn &&
      !anyInfected &&
      !unconscious &&
      b.pain < PAIN_DISCHARGE
    ) {
      let hospitalTier = 0;
      if (existingPatient.hospitalZoneId !== 0 && ctx.readers.has('14')) {
        const room = ctx.readers.of<BuildingsReader>('14').room(existingPatient.hospitalZoneId);
        hospitalTier = room?.tier ?? 0;
      }
      entities.remove(id, C.Patient);
      ctx.emit({ type: 'PatientDischarged', id, hospitalTier });
      const allLightOrGone = allWounds.every((w) => w.severity === 'light');
      if (allLightOrGone) {
        ctx.emit({ type: 'PatientHealed', id, hospitalTier });
      }
    }
  }
}

/**
 * § Wound creation: a new wound's bleeding after what made it (`bleed_dealt_percent`) and what covers the
 * part (`bleed_taken_percent`, the strongest of several pieces), rounded down.
 */
function bleedOf(ctx: TickContext, id: EntityId, part: BodySlot, bleed: number, weaponId: EntityId): number {
  if (bleed <= 0) return bleed;
  const entities = ctx.world.entities;
  const dealt = itemEffect(entities, ctx.registry, weaponId, 'bleed_dealt_percent');
  const worn = Object.values(entities.get(id, C.Equipment)?.armor ?? {}).filter((piece) => itemEffect(entities, ctx.registry, piece, 'bleed_taken_percent') !== 0);
  if (dealt === 0 && worn.length === 0) return bleed;
  const covering = worn.length === 0 ? [] : armorCovering(entities, ctx.registry, id, part).filter((p) => worn.includes(p.id));
  const taken = Math.min(0, ...covering.map((p) => itemEffect(entities, ctx.registry, p.id, 'bleed_taken_percent')));
  return Math.floor((bleed * (100 + dealt) * (100 + taken)) / 10_000);
}

export function applyDamage(
  ctx: TickContext,
  id: EntityId,
  partSlot: BodySlot | number,
  damageType: string,
  amount: number,
  attackerId: EntityId,
  woundedSet: Set<EntityId>,
  lastAttacker: Map<EntityId, EntityId>,
  lethalCause = 'killed',
  lastHospitalTier?: Map<EntityId, number>,
  /** The wound is made `cleaned`, so it cannot take infection (25's mishap burns). */
  clean = false,
  /** The wound is `light` whatever its share of the part (heat stroke and frostbite, § Wound creation). */
  light = false,
  /** What struck, for what an artifact does to its wounds; 0 for none. */
  weaponId: EntityId = 0,
): void {
  if (amount <= 0) return;
  const entities = ctx.world.entities;
  if (!entities.alive(id)) return;
  const b = entities.get(id, C.Body);
  if (b === undefined) return;

  const partIndex = typeof partSlot === 'number' ? partSlot : BODY_SLOTS.indexOf(partSlot);
  if (partIndex < 0 || partIndex >= b.parts.length) return;
  const part = b.parts[partIndex];
  if (!part || part.destroyed) return;

  const maxHp = part.maxHp;
  const sev = light ? 'light' : severityFor(amount, maxHp);

  part.hp -= amount;

  if (attackerId !== 0) {
    lastAttacker.set(id, attackerId);
  }

  // Part destroyed?
  if (part.hp <= 0) {
    part.hp = 0;
    const slotName = BODY_SLOTS[partIndex];
    if (slotName === 'head' || slotName === 'torso') {
      killCreature(ctx, id, lethalCause, attackerId);
      return;
    }
    // Limb destroyed -> lost limb
    part.destroyed = true;
    part.wounds = [];
    const permName = `lost_${slotName}`;
    if (!b.permanent.includes(permName)) {
      b.permanent.push(permName);
    }
    // Add grievous cut at stump
    const stumpWound = createWound('cut', 'grievous', maxHp, ctx.tick);
    stumpWound.bleed = bleedOf(ctx, id, slotName as BodySlot, stumpWound.bleed, weaponId);
    part.wounds.push(stumpWound);
    woundedSet.add(id);
    // The name and species are taken now: a blow in the same tick may kill the creature before the log names it.
    const lostBy = entities.get(id, C.Creature);
    ctx.emit({ type: 'LimbLost', id, part: slotName, name: lostBy?.name, species: lostBy?.species });
    ctx.emit({ type: 'WoundInflicted', id, part: slotName, woundType: 'cut', severity: 'grievous' });
    updatePatient(ctx, id, lastHospitalTier);
    return;
  }

  // Non-destroyed part: create wound
  const wType = woundTypeFor(damageType, amount, maxHp);
  const wound = createWound(wType, sev, amount, ctx.tick);
  wound.bleed = bleedOf(ctx, id, BODY_SLOTS[partIndex] as BodySlot, wound.bleed, weaponId);
  if (clean) wound.cleaned = true;
  part.wounds.push(wound);
  woundedSet.add(id);

  const slotName = BODY_SLOTS[partIndex];
  ctx.emit({ type: 'WoundInflicted', id, part: slotName, woundType: wType, severity: sev });

  updatePatient(ctx, id, lastHospitalTier);
}

/**
 * Check creatures for drowning: each health tick while submerged.
 */
function checkSubmersion(
  ctx: TickContext,
  woundedSet: Set<EntityId>,
  lastAttacker: Map<EntityId, EntityId>,
): void {
  const map = ctx.world.map;
  const entities = ctx.world.entities;
  const speciesTable = ctx.registry.table<{ id: string; movementClass: string; size: number }>('creatures');

  for (const id of entities.with(C.Creature, C.Position)) {
    if (!entities.alive(id)) continue;
    const pos = entities.get(id, C.Position);
    if (!pos) continue;
    const tile = map.index(pos.x, pos.y, pos.z);
    if (!map.validIndex(tile)) continue;

    if (map.fluidFrozenAt(tile)) continue;
    if (map.fluidTypeAt(tile) !== FluidType.Water) continue;
    const level = map.fluidLevelAt(tile);
    if (level < FLUID_DEEP_LEVEL) continue;

    const creature = entities.get(id, C.Creature);
    if (!creature || creature.bodiless === true) continue;
    const speciesRow = speciesTable.byIndex(creature.species);
    if (!speciesRow) continue;

    if (speciesRow.movementClass === 'aquatic' || speciesRow.movementClass === 'amphibious') continue;
    if (speciesRow.size >= WADE_LARGE_SIZE && level < FLUID_MAX_LEVEL) continue;

    ctx.emit({ type: 'CreatureSubmerged', id, tile });
    applyDamage(ctx, id, 'torso', 'bruise', DROWN_DAMAGE, 0, woundedSet, lastAttacker, 'drowned');
  }
}

/** 17 § Bleeding (T-1815): whether a carer is at work on this creature's bandage now, beside it, the dressing in hand, or a friend below holds its wound. */
function handOnWound(ctx: TickContext, id: EntityId): boolean {
  if (!ctx.readers.has('11')) return false;
  const jobs = ctx.readers.of<JobsReader>('11');
  return heldBy(ctx.readers, id) !== 0 || ['stop_bleeding', 'bandage_animal'].some((kind) => {
    if (jobs.stateByKey(`${kind}:${id}`) !== 'working') return false;
    return ctx.world.entities.get(jobs.byKey(`${kind}:${id}`)?.workerId ?? 0, C.Brain)?.behavior === 'work';
  });
}

/**
 * Run health simulation for one health tick (every 5 ticks).
 */
export function tickHealth(
  ctx: TickContext,
  woundedSet: Set<EntityId>,
  lastAttacker: Map<EntityId, EntityId>,
  lastHospitalTier?: Map<EntityId, number>,
  stunnedUntil?: Map<EntityId, number>,
): void {
  // 1. Submersion environmental check
  checkSubmersion(ctx, woundedSet, lastAttacker);

  // 2. Process wounds and every admitted patient, even after its last wound healed.
  const entities = ctx.world.entities;
  const sortedWounded = Array.from(new Set([...woundedSet, ...entities.with(C.Patient)])).sort((a, b) => a - b);

  for (const id of sortedWounded) {
    if (!entities.alive(id)) {
      woundedSet.delete(id);
      lastAttacker.delete(id);
      continue;
    }
    if (entities.get(id, C.Creature)?.cagedIn) continue;
    const b = entities.get(id, C.Body);
    if (b === undefined) {
      woundedSet.delete(id);
      continue;
    }

    const allWounds = b.parts.flatMap((p) => p.wounds);
    // The `bloodless` (a machine is one) neither bleed, nor hurt, nor faint of wounds: only a destroyed head or torso ends them.
    const bloodless = isBloodless(ctx.registry, entities.get(id, C.Creature)?.species);
    if (bloodless) {
      for (const w of allWounds) {
        w.bleed = 0;
        w.pain = 0;
        w.infected = false;
      }
    }

    // Sum unbandaged bleeding; a light wound stops bleeding by itself after CLOT_TICKS.
    let bleed = 0;
    for (const w of allWounds) {
      if (w.bleed > 0 && w.severity === 'light' && ctx.tick - w.createdTick >= CLOT_TICKS) w.bleed = 0;
      if (w.bleed > 0 && !w.bandaged) {
        bleed += w.bleed;
      }
    }

    const anyInfected = allWounds.some((w) => w.infected);

    // Apply blood change. § Bleeding, a hand on the wound (T-1815): no blood is lost while somebody binds it, and none comes back yet.
    if (bleed > 0) {
      if (!handOnWound(ctx, id)) b.blood -= bleed;
    } else if (!anyInfected) {
      b.blood = Math.min(b.maxBlood, b.blood + BLOOD_REGEN_PER_TICK);
    }

    // Pain calculation
    let rawPain = 0;
    for (const w of allWounds) {
      rawPain += w.pain;
    }
    if (anyInfected) rawPain += 10;
    // 25 § Effects: a venomed blow's timed pain joins the sum; a draught of stoutness halves it all.
    const venom = effectValue(entities, id, 'pain', ctx.tick);
    rawPain += venom;
    if (effectValue(entities, id, 'pain_half', ctx.tick) > 0) rawPain = Math.floor(rawPain / 2);

    const attrs = entities.get(id, C.Attributes);
    if (bloodless) {
      b.pain = 0;
    } else if (attrs !== undefined) {
      b.pain = Math.floor((rawPain * (100 - attrs.wil / 2)) / 100);
    } else {
      b.pain = rawPain;
    }

    // Consciousness
    const wasConscious = b.conscious;
    const unconsciousBloodThreshold = bloodCutoff(b.maxBlood, BLOOD_UNCONSCIOUS_PERCENT);
    // 17 § Consciousness: a stun holds it down until its tick (25's daze and blackout).
    const stunEnd = stunnedUntil?.get(id) ?? 0;
    const stunned = ctx.tick < stunEnd;
    if (stunEnd !== 0 && !stunned) stunnedUntil?.delete(id);
    // § Great beasts bear any pain: one falls only of its blood, or a stun.
    const bearsPain = greatSpecies(ctx.registry).has(entities.get(id, C.Creature)?.species ?? -1);
    b.conscious = (bearsPain || b.pain < PAIN_UNCONSCIOUS) && b.blood >= unconsciousBloodThreshold && !stunned;
    if (!b.conscious && !stunned && (effectValue(entities, id, 'stand', ctx.tick) > 0 || (wasConscious && standsOn(ctx, id)))) b.conscious = true;

    if (wasConscious && !b.conscious) {
      ctx.emit({ type: 'CreatureUnconscious', id });
    } else if (!wasConscious && b.conscious) {
      ctx.emit({ type: 'CreatureConscious', id });
    }

    // Death from blood loss
    const deathBloodThreshold = bloodCutoff(b.maxBlood, BLOOD_DEATH_PERCENT);
    if (b.blood < deathBloodThreshold) {
      const untreated = untreatedReason(ctx, id, allWounds);
      killCreature(ctx, id, 'bled_out', lastAttacker.get(id) ?? 0, untreated === undefined ? {} : { untreated });
      woundedSet.delete(id);
      lastAttacker.delete(id);
      continue;
    }

    // Healing; 25 § Effects: `heal_rate` (a draught of mending) scales it, in percent.
    const healRate = effectValue(entities, id, 'heal_rate', ctx.tick);
    for (let partIdx = 0; partIdx < b.parts.length; partIdx += 1) {
      const part = b.parts[partIdx];
      if (!part) continue;

      const remainingWounds: Wound[] = [];
      for (const w of part.wounds) {
        if (w.infected && w.curedAt !== undefined && ctx.tick >= w.curedAt) {
          w.infected = false;
          w.cleaned = true;
          delete w.curedAt;
          ctx.emit({ type: 'InfectionCured', id });
        }
        // Healing rate
        let rate = 100;
        if (w.infected) {
          rate = 0;
        } else if (w.type === 'wasting') {
          // Wasting does not heal while starving
          const needs = entities.get(id, C.Needs);
          if (needs !== undefined && (needs.hunger >= 100 || needs.thirst >= 100)) {
            rate = 0;
          }
        } else if (w.type === 'fracture' && !w.splinted) {
          rate = UNTREATED_FRACTURE_PERCENT;
        }

        if (rate > 0) {
          const sutureMult = w.sutured ? SUTURED_HEAL_PERCENT / 100 : 1;
          w.healRemaining -= healRate > 0 ? 5 * (rate / 100) * sutureMult * (healRate / 100) : 5 * (rate / 100) * sutureMult;
        }

        if (w.healRemaining <= 0) {
          // Wound healed!
          // A stump closes; the limb does not come back.
          if (!part.destroyed) part.hp = Math.min(part.maxHp, part.hp + w.damage);
          if (w.type === 'fracture' && !w.splinted) {
            const slotName = BODY_SLOTS[partIdx];
            const permName = `badly_healed_${slotName}`;
            if (!b.permanent.includes(permName)) {
              b.permanent.push(permName);
              // § Permanent injuries: a badly healed torso holds less blood.
              if (slotName === 'torso') {
                b.maxBlood -= Math.floor((b.maxBlood * BADLY_HEALED_TORSO_BLOOD_PERCENT) / 100);
                b.blood = Math.min(b.blood, b.maxBlood);
              }
            }
          }
          // § Permanent injuries: a serious or grievous head wound leaves a scar, flavour only.
          if (BODY_SLOTS[partIdx] === 'head' && w.severity !== 'light' && !b.permanent.includes('scarred_head')) {
            b.permanent.push('scarred_head');
          }
        } else {
          remainingWounds.push(w);
        }
      }
      part.wounds = remainingWounds;
    }

    // Check if fully healed and blood restored
    const remainingWoundCount = b.parts.reduce((acc, p) => acc + p.wounds.length, 0);
    // A timed pain keeps the creature here until it ends, so its pain is summed again without it.
    const well = remainingWoundCount === 0 && b.blood >= b.maxBlood && !stunned && venom === 0;
    if (well) {
      woundedSet.delete(id);
      lastAttacker.delete(id);
    }

    const allWoundsNow = b.parts.flatMap((p) => p.wounds);
    const allLightOrGoneNow = allWoundsNow.every((w) => w.severity === 'light');
    if (allLightOrGoneNow && lastHospitalTier && lastHospitalTier.has(id)) {
      const tier = lastHospitalTier.get(id) ?? 0;
      lastHospitalTier.delete(id);
      ctx.emit({ type: 'PatientHealed', id, hospitalTier: tier });
    }

    updatePatient(ctx, id, lastHospitalTier);
    // Summed above with the wound that has just closed, and not summed again.
    if (well) b.pain = 0;
  }
}

/**
 * 17 § Bleeding, pain, consciousness (T-1421): the blood under which a creature faints
 * (`BLOOD_UNCONSCIOUS_PERCENT`) or dies (`BLOOD_DEATH_PERCENT`): that percent of its most, rounded down.
 */
export function bloodCutoff(maxBlood: number, percent: number): number {
  return Math.floor((maxBlood * percent) / 100);
}

/** 17 § Wound creation, Falls (T-1421): a fall of `levels` does `levels² × FALL_DAMAGE_PER_LEVEL_SQ`. */
export function fallDamage(levels: number): number {
  return levels * levels * FALL_DAMAGE_PER_LEVEL_SQ;
}

/**
 * Handle falling damage: `Fell { id, levels, landedOn }`
 */
export function handleFell(
  event: Record<string, unknown>,
  ctx: TickContext,
  rng: RngStream,
  woundedSet: Set<EntityId>,
  lastAttacker: Map<EntityId, EntityId>,
): void {
  const id = event['id'] as EntityId;
  const levels = (event['levels'] as number) ?? 0;
  if (levels <= 0) return;
  const entities = ctx.world.entities;
  if (!entities.alive(id)) return;
  const b = entities.get(id, C.Body);
  if (b === undefined) return;

  const rawAmount = fallDamage(levels);
  const roll = rng.int(0, 99);

  // 60% leg, 40% torso
  if (roll < 60) {
    const legSlot = roll < 30 ? 'left_leg' : 'right_leg';
    const partIdx = BODY_SLOTS.indexOf(legSlot);
    const leg = b.parts[partIdx];
    if (leg && !leg.destroyed) {
      // Limb damage capped at leg.hp - 1
      const cappedAmount = Math.max(0, Math.min(rawAmount, leg.hp - 1));
      applyDamage(ctx, id, legSlot, 'blunt', cappedAmount, 0, woundedSet, lastAttacker, 'fell');
    }
  } else {
    applyDamage(ctx, id, 'torso', 'blunt', rawAmount, 0, woundedSet, lastAttacker, 'fell');
  }
}

/**
 * § Wound creation, Heat and cold: a dwarf that is up and busy keeps the cold off for `COLD_GRACE_HOURS`
 * in a row out in it (10's `Brain.coldHours`). One that sleeps, stands idle, lies unconscious or stands
 * on duty does not, nor does any creature without a dwarf's brain.
 */
function keepsWarm(ctx: TickContext, id: EntityId): boolean {
  const entities = ctx.world.entities;
  const brain = entities.get(id, C.Brain);
  if (brain?.coldHours === undefined || brain.coldHours > COLD_GRACE_HOURS) return false;
  if (brain.behavior === 'duty' || brain.behavior === 'patient' || (brain.behavior === 'idle' && brain.activity === NO_JOB)) return false;
  return entities.get(id, C.Body)?.conscious !== false && !liesAsleep(entities, ctx.world.map, id);
}

/**
 * Handle hourly temperature check for outdoors creatures.
 */
export function handleHourlyTemperature(
  ctx: TickContext,
  rng: RngStream,
  woundedSet: Set<EntityId>,
  lastAttacker: Map<EntityId, EntityId>,
  /** The season (`year × 4 + season`) of the last `Frostbitten` alert, -1 for none; updated here. */
  frostbite: { alertedSeason: number } = { alertedSeason: -1 },
): void {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  if (!ctx.readers.has('05')) return;
  const materialsReader = ctx.readers.of<{ temperatureAt(tile: TileIndex): number }>('05');
  const species = ctx.registry.table<{ id: string; coldC?: number }>('creatures');

  for (const id of entities.with(C.Creature, C.Position)) {
    if (!entities.alive(id) || isBodiless(entities, id)) continue;
    const pos = entities.get(id, C.Position);
    if (!pos) continue;
    const tile = map.index(pos.x, pos.y, pos.z);
    if (!map.validIndex(tile)) continue;
    if ((map.flagsAt(tile) & TileFlag.Outdoor) === 0) continue;

    const temp = materialsReader.temperatureAt(tile);
    const isHot = temp > HEAT_INJURY_C;
    // `creatures.md` § Cold tolerance: an animal of the cold biomes freezes only below its own `coldC`.
    // 20 § Movement step 4: a trader in furs does not freeze at all.
    const isCold = entities.get(id, C.Creature)?.furs !== true && temp < (species.byIndex(entities.get(id, C.Creature)?.species ?? 0)?.coldC ?? COLD_INJURY_C);
    if (!isHot && !isCold) continue;
    if (isCold && keepsWarm(ctx, id)) continue;

    // Clothing halves chance
    const equip = entities.get(id, C.Equipment);
    const hasClothing = equip && Object.values(equip.clothing).some((c) => c !== 0);
    const chance = hasClothing ? 50 : 100;
    if (rng.int(0, 99) >= chance) continue;

    // Random limb
    const limb = LIMB_SLOTS[rng.int(0, LIMB_SLOTS.length - 1)] as BodySlot;
    const damageType = isHot ? 'burn' : 'frost';
    // 17 § Wound creation, Heat and cold: a light wound on any creature, and like a fall it never severs
    // a limb: the damage stops at the limb's last hit point, and a limb at 1 hp takes no more.
    const part = entities.get(id, C.Body)?.parts[BODY_SLOTS.indexOf(limb)];
    if (part === undefined || part.destroyed) continue;
    const amount = Math.min(TEMPERATURE_INJURY_DAMAGE, part.hp - 1);
    applyDamage(ctx, id, limb, damageType, amount, 0, woundedSet, lastAttacker, 'killed', undefined, false, true);
    // § Player-facing behavior: a season's first frostbitten dwarf is an alert that names the shelter.
    const season = ctx.readers.calendar.year * SEASONS_PER_YEAR + ctx.readers.calendar.season;
    if (isCold && amount > 0 && entities.has(id, C.Brain) && frostbite.alertedSeason !== season) {
      frostbite.alertedSeason = season;
      ctx.emit({ type: 'Frostbitten', id });
    }
  }
}

/**
 * Handle daily infection check.
 */
export function handleDailyInfection(
  ctx: TickContext,
  rng: RngStream,
  woundedSet: Set<EntityId>,
  lastAttacker: Map<EntityId, EntityId>,
  floorSleepers?: ReadonlySet<EntityId>,
): void {
  const entities = ctx.world.entities;
  const map = ctx.world.map;
  const itemsReader = ctx.readers.has('13')
    ? ctx.readers.of<{ isMiasma(t: TileIndex): boolean }>('13')
    : null;

  // In ascending id order, as the save holds the set, so a loaded game draws its rolls in the same order.
  for (const id of Array.from(woundedSet).sort((a, b) => a - b)) {
    if (!entities.alive(id)) continue;
    if (entities.get(id, C.Creature)?.cagedIn) continue;
    if (speciesHas(ctx.registry, entities.get(id, C.Creature)?.species, 'bloodless')) continue;
    const b = entities.get(id, C.Body);
    if (b === undefined) continue;

    const pos = entities.get(id, C.Position);
    const tile = pos ? map.index(pos.x, pos.y, pos.z) : -1;
    const inMiasma = tile >= 0 && itemsReader?.isMiasma(tile) === true;
    const sleptOnFloor = floorSleepers?.has(id) === true;
    // 17 § Infection: no wound of a patient washed with soap is rolled while it stays admitted.
    const washed = entities.get(id, C.Patient)?.washed === true;

    for (const part of b.parts) {
      for (const w of part.wounds) {
        if (!washed && exposed(w) && !w.infected && ctx.tick - w.createdTick >= TICKS_PER_DAY) {
          const base = (inMiasma || sleptOnFloor) ? INFECTION_PERMILLE * 2 : INFECTION_PERMILLE;
          // 17 § Infection: a wound dressed with brimstone salve, half the chance.
          const permille = w.salved === true ? Math.floor(base / 2) : base;
          if (rng.int(0, 999) < permille) {
            w.infected = true;
            w.infectedSince = ctx.tick;
            ctx.emit({ type: 'InfectionStarted', id });
          }
        }
      }
    }

    // 17 § Infection: each midnight's roll. That of the midnight it began is drawn and spares it: nobody dies of an infection nobody could have treated.
    const infected = b.parts.flatMap((p) => p.wounds).filter((w) => w.infected);
    if (infected.length > 0 && rng.int(0, 999) < INFECTION_DEATH_PERMILLE && infected.some((w) => w.infectedSince < ctx.tick)) {
      killCreature(ctx, id, 'infection', lastAttacker.get(id) ?? 0);
      continue;
    }
    // The body wins in the end where no medic came: the wound counts as clean, and is not rolled again.
    for (const w of infected) if (w.curedAt === undefined && ctx.tick - w.infectedSince >= INFECTION_BEATEN_DAYS * TICKS_PER_DAY) w.curedAt = ctx.tick;
  }
}
