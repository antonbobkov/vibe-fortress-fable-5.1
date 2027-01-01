/**
 * Health system job producer: `02-systems/17-health-and-medicine.md` Â§ Registrations,
 * `03-content/jobs.md` Â§ Health, and `04-implementation/algorithms/combat-and-health.md`.
 */

import { C, type Body, type Wound } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityStore } from '@core/entities';
import type { Map3D } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { JobProducer, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { ItemsReader } from '@systems/items/reader';
import { water } from '@systems/dwarves/activities';
import { supplyPlaces, type SupplyPlace } from '@systems/dwarves/foe-ground';
import { grantXp } from '@systems/dwarves/skills';
import type { Job, JobsReader, JobSink } from '@systems/jobs';
import { estDistance } from '@systems/jobs/assign';
import {
  DIAGNOSE_XP,
  DRESSING_FARTHER_TILES,
  HEALTH_CADENCE,
  INFECTION_CURE_DAYS,
  TREAT_FAIL_PERMILLE,
  TREAT_TICKS,
  BANDAGE_TICKS,
  PAIN_UNCONSCIOUS,
  DRESSING_TREATMENTS,
} from './constants';
import { depotDressings, dressingReached, takeOffTrade, type DepotDressing } from './depot-dressings';
import { hospitalDressings } from './supplies';
import { updatePatient } from './tick';
import { awaitsBandage, bedridden, broughtIn, clearOfFire, needsCleaning, roofTile, onlyLightBurnsUndressed, woundTreatmentNeeds } from './wounds';

/** The cloth `stop_bleeding`, `dress_burn` and `bandage_animal` take when no bandage is to be had. */
/**
 * 17 § Patients and hospitals (T-1421): the ticks of a treatment's work, before skill: a bandage
 * `BANDAGE_TICKS`, a suture, cleaning, dressing or wash `TREAT_TICKS`, setting a bone half as long
 * again and a diagnosis half as long, rounded down.
 */
export function treatmentTicks(kind: string): number | undefined {
  switch (kind) {
    case 'stop_bleeding': return BANDAGE_TICKS;
    case 'suture':
    case 'clean_wound':
    case 'dress_burn':
    case 'wash_patient': return TREAT_TICKS;
    case 'set_bone': return Math.floor(TREAT_TICKS * 1.5);
    case 'diagnose': return Math.floor(TREAT_TICKS / 2);
    default: return undefined;
  }
}

/** 17 § Patients and hospitals (T-1421): the chance in 1000 that a treatment fails, `TREAT_FAIL_PERMILLE − skill × 10`, at least 0. */
export function treatFailPermille(skill: number): number {
  return Math.max(0, TREAT_FAIL_PERMILLE - skill * 10);
}

/** 17 § Patients and hospitals (T-1421): a patient's hunger or thirst from which it is fed or given water in bed. */
export const PATIENT_NEED_LEVEL = 60;

const CLOTH_FILTER = { category: 'textile/cloth' } as const;
/** 17 § Patients and hospitals: the bandage those treatments take first, one a treatment as one cloth. */
const BANDAGE_FILTER = { category: 'medical/bandage' } as const;

/** 17 § Patients and hospitals: the honey a medic takes in place of a bucket or a dressing, when they are not to be had. */
const HONEY_FILTER = { category: 'food/honey' } as const;
/** The supplies a treatment takes before honey: `clean_wound`'s bucket of water, `dress_burn`'s bandage or cloth. */
const REGULAR_SUPPLY: Readonly<Record<string, readonly { readonly category: string }[]>> = Object.freeze({
  clean_wound: [{ category: 'container/bucket' }],
  dress_burn: [BANDAGE_FILTER, CLOTH_FILTER],
});

/**
 * 17 § Patients and hospitals: `feed_patient` brings a meal, or any food a dwarf on its feet would
 * eat (10 § Eating and drinking) when no meal is to be had.
 */
const MEAL_FILTER = { category: 'food/meal', edible: true } as const;
const FOOD_FILTER = { edible: true } as const;

/**
 * 17 § Patients and hospitals: `water_patient` brings a drink, or, when no drink is to be had, water
 * in a bucket filled at a working well or at drinkable water a dwarf could drink from (T-666).
 */
const DRINK_FILTER = { category: 'drink' } as const;
const BUCKET_FILTER = { category: 'container/bucket' } as const;

/** 17 § Patients and hospitals: the soap `wash_patient` takes. */
const SOAP_FILTER = { category: 'medical/soap' } as const;
/** 17 § Infection: the brimstone salve a medic cleans an infection with, before brightleaf, and dresses a burn with. */
const SALVE_FILTER = { category: 'medical/salve' } as const;
/** The infection cure's input: a salve or a brightleaf. */
const CURE_CATEGORIES: readonly string[] = ['medical/brightleaf', 'medical/salve'];

/** 17 § Patients and hospitals: an open wound can wait its turn; an infected one may kill at any midnight, and one that has waited a day goes before all but a bleeding one. */
function cleaningPriority(body: Body, tick: number): 1 | 2 | 3 {
  const since = body.parts.flatMap((p) => p.wounds.filter((w) => w.infected && needsCleaning(w)).map((w) => w.infectedSince));
  return since.length === 0 ? 3 : tick - Math.min(...since) >= TICKS_PER_DAY ? 1 : 2;
}

/** A wound that bleeds until it is bandaged: not a light one, which clots. */
const bleedsOn = (b: Body): boolean => b.parts.some((part) => part.wounds.some((w) => w.bleed > 0 && !w.bandaged && w.severity !== 'light'));

/** The treatments a wound asks for (`woundTreatmentNeeds`). */
const WOUND_TREATMENTS = ['stop_bleeding', 'set_bone', 'suture', 'clean_wound', 'dress_burn'];

export interface HealthProducerHost {
  readonly rng: RngStream;
  readonly entities: EntityStore;
  readonly map: Map3D;
  readonly registry: Registry;
  readonly pendingTreatments: Map<EntityId, Set<string>>;
  /** Whether a dwarf can stand on a tile. */
  reach?(tile: TileIndex): boolean;
}

export class HealthProducer implements JobProducer {
  readonly id = 'health';

  constructor(private readonly host: HealthProducerHost) {}

  private typeIdOf(job: Job): string {
    return this.host.registry.table<{ id: string }>('jobTypes').idOf(job.type) ?? '';
  }

  /** An infection acquired after planning must bring brightleaf before work completes. */
  canComplete(jobIn: unknown): boolean {
    const job = jobIn as Job;
    if (this.typeIdOf(job) !== 'clean_wound') return true;
    const body = this.host.entities.get(job.target.ref, C.Body);
    const infected = body?.parts.some(part => part.wounds.some(wound => wound.infected && needsCleaning(wound))) ?? false;
    return !infected || job.inputs.some(input => CURE_CATEGORIES.includes(String(input.filter.category)) && input.count >= 1);
  }

  workCentiTicks(jobIn: unknown): number | undefined {
    const job = jobIn as Job;
    const typeStr = this.typeIdOf(job);
    switch (typeStr) {
      case 'bandage_animal': {
        const ticks = this.host.registry.table<{ id: string; baseTicks: number | string }>('jobTypes').byIndex(job.type)?.baseTicks;
        return typeof ticks === 'number' ? ticks * 100 : undefined;
      }
      case 'stop_bleeding':
      case 'suture':
      case 'clean_wound':
      case 'dress_burn':
      case 'wash_patient':
      case 'set_bone':
      case 'diagnose':
        return (treatmentTicks(typeStr) ?? 0) * 100;
      case 'give_crutch':
      case 'water_patient':
        return 30 * 100;
      case 'feed_patient':
        return 40 * 100;
      case 'carry_patient':
        return 10 * 100;
      default:
        return undefined;
    }
  }

  extraStandTiles(jobIn: unknown): readonly TileIndex[] {
    const job = jobIn as Job;
    if (job.target.kind === 'entity') {
      const pos = this.host.entities.get(job.target.ref, C.Position);
      if (pos) {
        const at = this.host.map.index(pos.x, pos.y, pos.z);
        // A fallen dwarf nobody can stand over (in deep water, on a forbidden tile) is taken up from beside it.
        if (this.typeIdOf(job) === 'carry_patient' && this.host.reach?.(at) === false) return this.host.map.neighbors8(at).filter((t) => t >= 0);
        return [at];
      }
    }
    return [];
  }

  produce(ctx: TickContext, sinkIn: unknown): void {
    const sink = sinkIn as JobSink;
    const entities = ctx.world.entities;

    // Chief Medic resolution
    const chiefMedicId = this.chiefMedic(ctx);

    // A failed treatment remains a request even if its target has been discharged. A dwarf that is not
    // admitted, with an undressed light burn or a wound that asks for cleaning (light cuts that clotted
    // and discharged it, T-820), has the treatments its wounds need made for it where it is.
    const outpatients = new Set(ctx.tick % HEALTH_CADENCE !== 0 ? [] : entities.with(C.Attributes, C.Body).filter(id => {
      if (entities.has(id, C.Patient) || !entities.alive(id)) return false;
      const needs = woundTreatmentNeeds(entities.get(id, C.Body)?.parts.flatMap(p => p.wounds) ?? []);
      return needs.includes('dress_burn') || needs.includes('clean_wound');
    }));
    const targets = new Set([...entities.with(C.Patient), ...this.host.pendingTreatments.keys(), ...outpatients]);
    // 17 § Patients and hospitals: honey stands in for the bucket and the cloth only when they are not to be had.
    const items = ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13') : null;
    let honeyLeft = items === null || !ctx.registry.table('items').has('honey') ? 0 : items.countAvailable(HONEY_FILTER);
    const regularOut = new Map<string, boolean>();
    // 17 § Patients and hospitals: a patient is washed once an admission while a soap is to be had, one soap a job.
    let soapLeft: number | null = null;
    const soapToHave = (): number => {
      soapLeft ??= items === null || !ctx.registry.table('items').has('soap') ? 0 : items.countAvailable(SOAP_FILTER);
      return soapLeft;
    };
    // 17 § Infection: brimstone salve, while one is to be had, one a job: it cures an infection in place of
    // brightleaf, and dresses a serious burn with the dressing.
    let salveLeft: number | null = null;
    const salveToHave = (): number => {
      salveLeft ??= items === null ? 0 : items.countAvailable(SALVE_FILTER);
      return salveLeft;
    };
    // T-664: a patient is fed raw food when no meal is to be had; the meals are counted once a pass.
    let mealsOut: boolean | undefined;
    const noMeal = (): boolean => {
      mealsOut ??= items !== null && items.countAvailable(MEAL_FILTER) === 0 && items.countAvailable(FOOD_FILTER) > 0;
      return mealsOut;
    };
    // T-666: a patient is brought water in a bucket when no drink is to be had, a bucket is, and
    // there is water to fill it: a working well, or drinkable water within reach of the patient.
    let drinkOut: boolean | undefined;
    let wellOn: boolean | undefined;
    const byBucket = (patientId: EntityId): boolean => {
      drinkOut ??= items !== null && items.countAvailable(DRINK_FILTER) === 0 && items.countAvailable(BUCKET_FILTER) > 0;
      if (!drinkOut) return false;
      if (wellOn === undefined) {
        const br = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
        wellOn = br !== null && br.wells().some((id) => br.wellWorking(id));
      }
      if (wellOn) return true;
      const pos = entities.get(patientId, C.Position);
      return pos !== undefined && water(ctx, ctx.world.map.index(pos.x, pos.y, pos.z), () => true) >= 0;
    };
    const byHoney = (need: string): boolean => {
      const regular = REGULAR_SUPPLY[need];
      if (honeyLeft <= 0 || regular === undefined || items === null) return false;
      let out = regularOut.get(need);
      if (out === undefined) {
        out = regular.every((filter) => items.countAvailable(filter) === 0);
        regularOut.set(need, out);
      }
      return out;
    };
    // 17 § Patients and hospitals: a dressing is a bandage while one is to be had, else a cloth. The
    // bandages are counted once a pass, and each dressing made takes one from the count.
    let bandagesHad: number | undefined;
    let bandagesLeft: number | undefined;
    let clothHad: number | undefined;
    const bandagesToHave = (): number => {
      bandagesHad ??= items === null || !ctx.registry.table('items').has('bandage') ? 0 : items.countAvailable(BANDAGE_FILTER);
      return bandagesHad;
    };
    const bandageCount = (): number => {
      bandagesLeft ??= bandagesToHave();
      return bandagesLeft;
    };
    const clothCount = (): number => {
      clothHad ??= items === null ? 0 : items.countAvailable(CLOTH_FILTER);
      return clothHad;
    };
    // 17 § Patients and hospitals: a dressing within reach of the one it is for, by the walker labels
    // (the bandages on a stockpile behind a locked gate are not, the cloth in the hospital's chest is).
    const tileOf = (id: EntityId): TileIndex => {
      const q = entities.get(id, C.Position);
      return q === undefined ? -1 : ctx.world.map.index(q.x, q.y, q.z);
    };
    const inReach = (bandage: boolean, at: TileIndex): boolean =>
      items !== null && at >= 0 && items.findItems(bandage ? BANDAGE_FILTER : CLOTH_FILTER, 1, at, 'walker').length > 0;
    // T-1556 (*Supplies in a raid*): the place it lies in, 0 the best, and how far from the one it is for; null out of reach.
    const placesFor = new Map<EntityId, ReturnType<typeof supplyPlaces>>();
    const placesOf = (forId: EntityId): ReturnType<typeof supplyPlaces> => {
      let places = placesFor.get(forId);
      if (places === undefined) placesFor.set(forId, places = supplyPlaces(ctx, forId, tileOf(forId)));
      return places;
    };
    // One search, nearest first, one of a tile (a place takes tiles).
    const tilesOf = (bandage: boolean, at: TileIndex, most: number): TileIndex[] => items === null || at < 0 ? [] :
      items.findItems(bandage ? BANDAGE_FILTER : CLOTH_FILTER, most, at, 'walker', { reservable: true, onePerTile: true }).map((id) => items.tileOf(id));
    const lies = (bandage: boolean, forId: EntityId): { place: number; far: number } | null => {
      const at = tileOf(forId);
      if (items === null || at < 0) return null;
      const map = ctx.world.map;
      const places = placesOf(forId) ?? [];
      // The first in the best place that has any (T-1595).
      const tiles = tilesOf(bandage, at, places.length === 0 ? 1 : Number.POSITIVE_INFINITY);
      for (let k = 0; k <= places.length; k += 1) {
        const allowed = places[k];
        const found = allowed === undefined ? tiles[0] : tiles.find((t) => allowed(t));
        if (found !== undefined) return { place: k, far: estDistance(map.unpack(at), map.unpack(found)) };
      }
      return null;
    };
    // The place alone, one past the last for none at all: asked of each waiting dressing each tick of a raid, while the way
    // to the nearest of them round the foe is far shorter than to each in turn (the slow ticks of 2026-12-27).
    const placeOf = (bandage: boolean, forId: EntityId, places: readonly SupplyPlace[]): number => {
      const tiles = tilesOf(bandage, tileOf(forId), Number.POSITIVE_INFINITY);
      if (tiles.length === 0) return places.length + 1;
      const k = places.findIndex((place) => place.any(tiles));
      return k < 0 ? places.length : k;
    };
    // A bandage while one is to be had, unless a cloth lies in a better place, or, for a wound that bleeds until it is
    // bandaged (`nearest`), much nearer: a cloth at ten tiles is on before the bandage at fifty is fetched.
    const takeBandage = (forId: EntityId, nearest = false): boolean => {
      if (bandageCount() <= 0) return false;
      if (clothCount() > 0) {
        const cloth = lies(false, forId);
        const bandage = cloth === null ? null : lies(true, forId);
        if (cloth !== null && (bandage === null || cloth.place < bandage.place || (nearest && cloth.place === bandage.place && cloth.far + DRESSING_FARTHER_TILES < bandage.far))) return false;
      }
      bandagesLeft = bandageCount() - 1;
      return true;
    };
    // A dressing still waiting for a worker whose bandage (or cloth) is gone while a cloth (or bandage) is to
    // be had; or blocked for its bandage (or cloth) out of reach while the other is within reach.
    const otherDressing = (job: Job): boolean => {
      const bandage = job.data['bandage'] === true;
      if (bandage ? bandagesToHave() === 0 && clothCount() > 0 : clothCount() === 0 && bandageCount() > 0) return true;
      // T-1556: with a raid on, one waiting for a dressing in a worse place than the other's takes the other.
      const places = placesOf(job.target.ref);
      if (places !== null && (bandage ? clothCount() : bandageCount()) > 0) {
        const own = placeOf(bandage, job.target.ref, places);
        if (own > 0 && placeOf(!bandage, job.target.ref, places) < own) return true;
      }
      if (job.state !== 'blocked' || job.blockedReason !== 'missing_input' || (bandage ? clothCount() : bandageCount()) <= 0) return false;
      const at = tileOf(job.target.ref);
      return !inReach(bandage, at) && inReach(!bandage, at);
    };
    // 17 § Patients and hospitals, *Cloth at the depot*: a wound that will not clot, and a burn that is not light, takes a
    // dressing off the trade: a dwarf's bleeding when none that nobody waits for lies `nearer`, the others when none is to be
    // had at all. One a wound; `waiting` counts those of the pass.
    let forSale: readonly DepotDressing[] | undefined;
    let waiting = 0;
    const takesFromDepot = (forId: EntityId, labor: string, nearer: boolean): boolean => {
      const at = tileOf(forId);
      if (items === null || at < 0) return false;
      waiting += 1;
      forSale ??= depotDressings(ctx.readers, ctx.registry);
      if (forSale.length === 0 || !ctx.readers.of<JobsReader>('11').workersWithLabor(labor).some((w) => w !== forId)) return false;
      const map = ctx.world.map;
      const places = placesOf(forId) ?? [];
      const lying = (tile: TileIndex): { place: number; far: number } => {
        const k = places.findIndex((place) => place(tile));
        return { place: k < 0 ? places.length : k, far: estDistance(map.unpack(at), map.unpack(tile)) };
      };
      const [best] = forSale.filter((d) => dressingReached(ctx.readers, d, at)).map((d) => ({ d, ...lying(d.tile) })).sort((a, b) => a.place - b.place || a.far - b.far || a.d.id - b.d.id);
      if (best === undefined) return false;
      let free = 0;
      for (const filter of [BANDAGE_FILTER, CLOTH_FILTER]) {
        for (const id of items.findItems(filter, places.length === 0 ? waiting : Number.MAX_SAFE_INTEGER, at, 'walker')) {
          const lies = nearer ? lying(items.tileOf(id)) : null;
          if (lies === null || lies.place < best.place || (lies.place === best.place && lies.far <= best.far + DRESSING_FARTHER_TILES)) free += items.get(id)?.count ?? 0;
        }
      }
      if (free >= waiting) return false;
      takeOffTrade(ctx, best.d);
      forSale = undefined;
      if (items.itemCategory(best.d.id).startsWith(BANDAGE_FILTER.category)) {
        if (bandagesHad !== undefined) bandagesHad += 1;
        if (bandagesLeft !== undefined) bandagesLeft += 1;
      } else if (clothHad !== undefined) clothHad += 1;
      return true;
    };
    /** The same for one whose job still waits for its dressing: it is made again, with what was taken. */
    const waitsForDressing = (job: Job | undefined): boolean => job === undefined || (job.workerId === 0 && job.inputs[0]?.reserved.length === 0 && job.inputs[0].delivered.length === 0);
    const dressingFilter = (bandage: boolean): Record<string, unknown> => ({ ...(bandage ? BANDAGE_FILTER : CLOTH_FILTER) });
    // 17 § Patients and hospitals: a light burn's dressing takes only dressings (bandages and cloth)
    // beyond what the hospitals keep. Counted once a pass; each light dressing waiting for one takes one.
    let clothSpare: number | undefined;
    const spareCloth = (): number => {
      clothSpare ??= items === null ? 0 : bandagesToHave() + clothCount() -
        hospitalDressings(ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null);
      return clothSpare;
    };
    for (const patientId of Array.from(targets).sort((a, b) => a - b)) {
      if (!entities.alive(patientId)) {
        this.host.pendingTreatments.delete(patientId);
        continue;
      }
      const b = entities.get(patientId, C.Body);
      if (!b) { this.host.pendingTreatments.delete(patientId); continue; }
      const patient = entities.get(patientId, C.Patient);
      const previousRetries = Array.from(this.host.pendingTreatments.get(patientId) ?? []).sort();
      const retries = this.refreshRetries(patientId);
      const woundNeeds = outpatients.has(patientId) ? woundTreatmentNeeds(b.parts.flatMap(part => part.wounds)) : [];
      const treatmentNeeds = Array.from(new Set([...(patient?.needs ?? []), ...retries, ...woundNeeds]));

      if (patient !== undefined) {
        let bedTile = -1;
        if (patient.bedId !== 0 && ctx.readers.has('14')) {
          const bView = ctx.readers.of<BuildingsReader>('14').get(patient.bedId);
          if (bView) bedTile = bView.origin;
        }

        // A patient who is unconscious, or has no legs: carry to bed if not at bed, once it is bandaged where it lies
        const down = !b.conscious || bedridden(b);
        const pos = entities.get(patientId, C.Position);
        const currentTile = pos ? ctx.world.map.index(pos.x, pos.y, pos.z) : -1;
        const carryKey = `carry_patient:${patientId}`;
        // T-1606: a fallen soldier with no bed is carried under the hall's roof; the tile stands while he is carried there.
        if (patient.bedId === 0 && currentTile >= 0 && down) {
          const roofed = sink.byKey(carryKey)?.data['bedTile'];
          if (typeof roofed === 'number' && sink.byKey(carryKey)?.data['lifted'] === true) bedTile = roofed;
          else if (ctx.readers.map.isOutdoor(currentTile)) bedTile = roofTile(ctx.readers, patientId);
        }
        // A carry of an older save, worked at the bed, is made again.
        if (typeof sink.byKey(carryKey)?.workTile === 'number') sink.cancelKey(carryKey, 'remade');
        const carry = sink.byKey(carryKey);
        // In its carrier's arms at the bed, it is being laid down.
        const held = carry !== undefined && carry.workerId !== 0 && carry.data['lifted'] === true;
        // 16 § Squads, standing by the wounded: a comrade beside it carries it, and nobody else sets out.
        const standBy = entities.get(entities.get(patientId, C.Soldier)?.squadId ?? 0, C.Squad)?.standBy;
        const through = broughtIn(ctx.readers, patientId);
        const comrade = through !== undefined ? through.bearerId ?? 0 : standBy?.memberId === patientId ? standBy.bearerId ?? 0 : 0;
        if (carry !== undefined && !held && carry.workerId !== 0 && comrade !== 0 && carry.workerId !== comrade) sink.cancelKey(carryKey, 'comrade_carries');
        // The doors stand open for the two of them: a carry that found no way is made again.
        else if (carry !== undefined && through !== undefined && comrade !== 0 && carry.state === 'blocked' && carry.blockedReason === 'unreachable' && ctx.readers.of<BuildingsReader>('14').lockedWay(currentTile).length === 0) sink.cancelKey(carryKey, 'remade');
        else if (carry !== undefined && !held && comrade !== 0) carry.data['assignedWorker'] = comrade;
        else if (carry !== undefined && !held) delete carry.data['assignedWorker'];
        if (down && bedTile >= 0 && (currentTile !== bedTile || held)) {
          // The bed it was going to is gone or given up: the carry goes on to its new one.
          if (carry !== undefined) carry.data['bedTile'] = bedTile;
          if (awaitsBandage(ctx.readers, patientId, ctx.tick)) {
            // Well out of the fire it was carried from, or cut open again: laid down for its bandage, and then carried on.
            if (carry !== undefined && currentTile !== bedTile && clearOfFire(ctx.readers, patientId)) sink.cancelKey(carryKey, 'bandage_first');
          } else if (carry === undefined) {
            sink.create(carryKey, {
              type: 'carry_patient',
              target: { kind: 'entity', ref: patientId },
              workTile: 'at',
              priority: 1,
              data: { patient: patientId, bedTile, excludeWorker: patientId, ...(comrade === 0 ? {} : { assignedWorker: comrade }) },
            });
          }
        } else if (carry !== undefined) {
          sink.cancelKey(carryKey, 'already_in_bed');
        }

        // Food and water for bedridden / patient
        const needs = entities.get(patientId, C.Needs);
        const feedKey = `feed_patient:${patientId}`;
        const waterKey = `water_patient:${patientId}`;
        if (needs) {
          if (needs.hunger >= PATIENT_NEED_LEVEL) {
            // T-664: a job waiting for a meal while none is to be had and other food is gives way
            // to one that takes that food; it is made again on the next pass.
            const fed = sink.byKey(feedKey);
            if (fed !== undefined && fed.state === 'blocked' && fed.blockedReason === 'missing_input' && fed.data['raw'] !== true && noMeal()) {
              sink.cancelKey(feedKey, 'no_meal');
            }
            if (!sink.exists(feedKey)) {
              const raw = noMeal();
              sink.create(feedKey, {
                type: 'feed_patient',
                target: { kind: 'entity', ref: patientId },
                workTile: 'adjacent',
                priority: 2,
                inputs: [{ filter: { ...(raw ? FOOD_FILTER : MEAL_FILTER) }, count: 1 }],
                data: { patient: patientId, excludeWorker: patientId, ...(raw ? { raw: true } : {}) },
              });
            }
          } else if (sink.exists(feedKey)) {
            sink.cancelKey(feedKey, 'not_hungry');
          }

          if (needs.thirst >= PATIENT_NEED_LEVEL) {
            // T-666: a job waiting for a drink while none is to be had gives way to one that brings
            // water in a bucket, when there are a bucket and water; it is made again on the next pass.
            const watered = sink.byKey(waterKey);
            if (watered !== undefined && watered.state === 'blocked' && watered.blockedReason === 'missing_input' && watered.data['bucket'] !== true &&
              ctx.tick % HEALTH_CADENCE === 0 && byBucket(patientId)) {
              sink.cancelKey(waterKey, 'no_drink');
            }
            if (!sink.exists(waterKey)) {
              const bucket = byBucket(patientId);
              sink.create(waterKey, {
                type: 'water_patient',
                target: { kind: 'entity', ref: patientId },
                workTile: 'adjacent',
                priority: 2,
                inputs: bucket ? [] : [{ filter: { ...DRINK_FILTER }, count: 1 }],
                ...(bucket ? { tool: 'bucket' as const } : {}),
                data: { patient: patientId, excludeWorker: patientId, ...(bucket ? { bucket: true } : {}) },
              });
            }
          } else if (sink.exists(waterKey)) {
            sink.cancelKey(waterKey, 'not_thirsty');
          }
        }

        const washKey = `wash_patient:${patientId}`;
        if (patient.washed !== true && !sink.exists(washKey) && soapToHave() > 0) {
          soapLeft = soapToHave() - 1;
          sink.create(washKey, {
            type: 'wash_patient',
            target: { kind: 'entity', ref: patientId },
            workTile: 'adjacent',
            priority: 3,
            inputs: [{ filter: { ...SOAP_FILTER }, count: 1 }],
            data: { patient: patientId, inputUnits: true, excludeWorker: patientId },
          });
        }

      }

      // A light burn's dressing (every undressed burn light, the dwarf not knocked out) is made at low
      // priority and only from spare cloth; a serious burn's, or a knocked-out dwarf's, as before.
      const lightDressing = onlyLightBurnsUndressed(b.parts.flatMap(part => part.wounds)) && b.pain < PAIN_UNCONSCIOUS;

      // Needs list
      for (const need of treatmentNeeds) {
        const key = `${need}:${patientId}`;
        const existing = sink.byKey(key);
        // The Chief Medic it was kept for has died, gone raiding or fallen ill, or there is one now.
        if (existing && need === 'diagnose' && existing.workerId === 0 && Number(existing.data['assignedWorker'] ?? 0) !== chiefMedicId) {
          if (chiefMedicId === 0) delete existing.data['assignedWorker'];
          else existing.data['assignedWorker'] = chiefMedicId;
        }
        if (existing && need === 'clean_wound' && !this.canComplete(existing)) {
          sink.cancelKey(key, 'infection_requires_brightleaf');
        } else if (existing && need === 'clean_wound' && existing.workerId === 0 && existing.priority === 2 && cleaningPriority(b, ctx.tick) === 1) {
          sink.setPriority(existing.id, 1);
        } else if (existing && need === 'dress_burn' && existing.workerId === 0 && (existing.data['light'] === true) !== lightDressing) {
          // A serious burn, or a knocked-out dwarf, is no longer a light dressing's to wait; or the reverse.
          sink.cancelKey(key, 'need_changed');
        } else if (existing && existing.workerId === 0 && existing.data['honey'] !== true && byHoney(need)) {
          // A waiting treatment with no bucket or cloth to be had takes honey instead.
          sink.cancelKey(key, 'honey_in_place');
        } else if (existing && existing.workerId === 0 && DRESSING_TREATMENTS.includes(need) && existing.data['honey'] !== true &&
          otherDressing(existing)) {
          // A waiting dressing whose bandage or cloth is gone while the other is to be had takes the other.
          sink.cancelKey(key, 'dressing_in_place');
        } else if (existing && need === 'dress_burn' && existing.workerId === 0 && lightDressing && existing.data['honey'] !== true) {
          // A light dressing still waiting for its cloth gives way once the cloth left is the hospitals' to keep.
          clothSpare = spareCloth() - 1;
          if (clothSpare < 0) sink.cancelKey(key, 'cloth_kept');
        }
        // One that waits for its dressing, or is to be made, takes one off the trade when none lies nearer; its job is made with it.
        const waits = sink.byKey(key);
        // Once a job by nearness: another only while none is to be had at all.
        let offTrade = waits?.data['offTrade'] === true;
        if ((need === 'stop_bleeding' ? bleedsOn(b) : need === 'dress_burn' && !lightDressing && !byHoney(need)) && waits?.data['honey'] !== true &&
          waitsForDressing(waits) && takesFromDepot(patientId, 'medicine', need === 'stop_bleeding' && !offTrade)) {
          offTrade = true;
          if (waits !== undefined) sink.cancelKey(key, 'dressing_in_place');
        }
        if (sink.exists(key)) continue;

        switch (need) {
          case 'stop_bleeding': {
            const bandage = takeBandage(patientId, bleedsOn(b));
            sink.create(key, {
              type: 'stop_bleeding',
              target: { kind: 'entity', ref: patientId },
              workTile: 'adjacent',
              priority: 1,
              inputs: [{ filter: dressingFilter(bandage), count: 1 }],
              data: { patient: patientId, inputUnits: true, excludeWorker: patientId, releaseOnInterrupt: true, ...(bandage ? { bandage: true } : {}), ...(offTrade ? { offTrade: true } : {}) },
            });
            break;
          }
          case 'set_bone':
            sink.create(key, {
              type: 'set_bone',
              target: { kind: 'entity', ref: patientId },
              workTile: 'adjacent',
              priority: 2,
              inputs: [
                {
                  filter: {
                    category: 'medical/splint',
                  },
                  count: 1,
                },
              ],
              data: { patient: patientId, inputUnits: true, excludeWorker: patientId },
            });
            break;
          case 'suture':
            sink.create(key, {
              type: 'suture',
              target: { kind: 'entity', ref: patientId },
              workTile: 'adjacent',
              priority: 3,
              inputs: [
                {
                  filter: {
                    category: 'textile/thread',
                  },
                  count: 1,
                },
              ],
              data: { patient: patientId, inputUnits: true, excludeWorker: patientId },
            });
            break;
          case 'clean_wound': {
            const anyInfected = b.parts.some((p) => p.wounds.some((w) => w.infected && needsCleaning(w)));
            // A salve cures it in half the time, and is taken before brightleaf while one is to be had.
            const salve = anyInfected && salveToHave() > 0;
            if (salve) salveLeft = salveToHave() - 1;
            const inputs: { filter: Record<string, unknown>; count: number }[] = anyInfected
              ? [
                  {
                    filter: salve ? { ...SALVE_FILTER } : {
                      category: 'medical/brightleaf',
                    },
                    count: 1,
                  },
                ]
              : [];
            // A fortress with no bucket cleans its wounds with honey: no tool, a honey as an input.
            const honey = byHoney(need);
            if (honey) {
              inputs.push({ filter: { ...HONEY_FILTER }, count: 1 });
              honeyLeft -= 1;
            }
            sink.create(key, {
              type: 'clean_wound',
              target: { kind: 'entity', ref: patientId },
              workTile: 'adjacent',
              priority: cleaningPriority(b, ctx.tick),
              inputs,
              ...(honey ? { tool: null } : {}),
              data: { patient: patientId, inputUnits: true, excludeWorker: patientId, ...(honey ? { honey: true } : {}), ...(salve ? { salve: true } : {}) },
            });
            break;
          }
          case 'dress_burn': {
            // A bandage first, then cloth; honey when neither is to be had, and a honeyed burn is cleaned as
            // well. A light dressing takes no dressing the hospitals keep: honey then, or it waits for a later pass.
            let honey = byHoney(need);
            if (lightDressing && !honey) {
              if (spareCloth() >= 1) clothSpare = spareCloth() - 1;
              else if (honeyLeft > 0) honey = true;
              else break;
            }
            if (honey) honeyLeft -= 1;
            const bandage = !honey && takeBandage(patientId);
            // 17 § Infection: a serious burn dressed while a salve is to be had takes one with its dressing,
            // and is rolled for infection at half the chance. A honeyed burn is cleaned; a light one never rolled.
            const salve = !honey && !lightDressing && salveToHave() > 0;
            if (salve) salveLeft = salveToHave() - 1;
            sink.create(key, {
              type: 'dress_burn',
              target: { kind: 'entity', ref: patientId },
              workTile: 'adjacent',
              priority: lightDressing ? 4 : 3,
              inputs: [{ filter: honey ? { ...HONEY_FILTER } : dressingFilter(bandage), count: 1 }, ...(salve ? [{ filter: { ...SALVE_FILTER }, count: 1 }] : [])],
              data: {
                patient: patientId, inputUnits: true, excludeWorker: patientId, releaseOnInterrupt: true,
                ...(honey ? { honey: true } : {}), ...(bandage ? { bandage: true } : {}), ...(lightDressing ? { light: true } : {}),
                ...(salve ? { salve: true } : {}),
              },
            });
            break;
          }
          case 'diagnose': {
            const data: Record<string, unknown> = { patient: patientId, excludeWorker: patientId };
            if (chiefMedicId !== 0) {
              data['assignedWorker'] = chiefMedicId;
            }
            sink.create(key, {
              type: 'diagnose',
              target: { kind: 'entity', ref: patientId },
              workTile: 'adjacent',
              priority: 4,
              data,
            });
            break;
          }
          case 'give_crutch':
            sink.create(key, {
              type: 'give_crutch',
              target: { kind: 'entity', ref: patientId },
              workTile: 'adjacent',
              priority: 5,
              inputs: [
                {
                  filter: {
                    category: 'tool/crutch',
                  },
                  count: 1,
                },
              ],
              data: { patient: patientId },
            });
            break;
        }
      }

      // Clean up jobs whose need is no longer present
      const allTreatmentTypes = [
        'stop_bleeding',
        'set_bone',
        'suture',
        'clean_wound',
        'dress_burn',
        'diagnose',
        'give_crutch',
      ];
      // Outside admission, manage only failed requests; other existing care is untouched.
      for (const t of patient === undefined ? previousRetries : allTreatmentTypes) {
        if (!treatmentNeeds.includes(t)) {
          const key = `${t}:${patientId}`;
          if (sink.exists(key)) sink.cancelKey(key, 'need_cleared');
        }
      }
    }

    // Outside admission a treatment job made earlier ends once no wound needs it, even under way, and
    // `diagnose` once no wound remains. A failed request stays a need while its wound needs it
    // (above); `give_crutch` outlives discharge. Every dwarf is looked at, the healed too.
    if (ctx.tick % HEALTH_CADENCE === 0) {
      for (const id of entities.with(C.Attributes, C.Body).sort((a, b) => a - b)) {
        if (entities.has(id, C.Patient) || !entities.alive(id)) continue;
        // A wash belongs to its admission: discharged, the dwarf is washed no more.
        if (sink.exists(`wash_patient:${id}`)) sink.cancelKey(`wash_patient:${id}`, 'need_cleared');
        // One that woke and was discharged at once is carried no farther.
        if (sink.exists(`carry_patient:${id}`)) sink.cancelKey(`carry_patient:${id}`, 'need_cleared');
        const keys = [...WOUND_TREATMENTS, 'diagnose'].filter(kind => sink.exists(`${kind}:${id}`));
        if (keys.length === 0) continue;
        const wounds = entities.get(id, C.Body)?.parts.flatMap(part => part.wounds) ?? [];
        const needs = woundTreatmentNeeds(wounds);
        for (const kind of keys) {
          const done = kind === 'diagnose' ? wounds.length === 0 || entities.get(id, C.Body)?.diagnosed === true : !needs.includes(kind);
          if (done) sink.cancelKey(`${kind}:${id}`, 'need_cleared');
        }
      }
    }

    // Tame animals: bandaging only.
    for (const animalId of entities.with(C.Tame, C.Body)) {
      // A summon is no animal to tend (25 § Summons).
      if (!entities.alive(animalId) || entities.has(animalId, C.Summoned)) continue;
      const ab = entities.get(animalId, C.Body);
      if (!ab) continue;
      const isBleeding = ab.parts.some((p) => p.wounds.some((w) => w.bleed > 0 && !w.bandaged));
      const key = `bandage_animal:${animalId}`;
      if (isBleeding) {
        const existing = sink.byKey(key);
        if (existing !== undefined && existing.workerId === 0 && otherDressing(existing)) sink.cancelKey(key, 'dressing_in_place');
        const waits = sink.byKey(key);
        if (bleedsOn(ab) && waitsForDressing(waits) && takesFromDepot(animalId, 'animal_care', false) && waits !== undefined) sink.cancelKey(key, 'dressing_in_place');
        if (!sink.exists(key)) {
          const bandage = takeBandage(animalId);
          sink.create(key, {
            type: 'bandage_animal',
            target: { kind: 'entity', ref: animalId },
            workTile: 'adjacent',
            priority: 1,
            inputs: [{ filter: dressingFilter(bandage), count: 1 }],
            data: { labor: 'animal_care', patient: animalId, inputUnits: true, releaseOnInterrupt: true, ...(bandage ? { bandage: true } : {}) },
          });
        }
      } else if (sink.exists(key)) {
        sink.cancelKey(key, 'healed');
      }
    }
  }

  onComplete(jobIn: unknown, ctx: TickContext): void {
    const job = jobIn as Job;
    const patientId = job.data['patient'] as EntityId;
    if (typeof patientId !== 'number' || !ctx.world.entities.alive(patientId)) {
      this.consumeDelivered(job, ctx);
      return;
    }

    const typeStr = this.typeIdOf(job);
    // A bandage on a dwarf does not fail (§ Patients and hospitals); the other treatments can.
    const canFail = [
      'bandage_animal',
      'set_bone',
      'suture',
      'clean_wound',
      'dress_burn',
    ].includes(typeStr);

    if (canFail) {
      const skills = ctx.world.entities.get(job.workerId, C.Skills);
      const skillDef = ctx.registry.table<{ id: string }>('skills');
      const isAnimalCare = job.data['labor'] === 'animal_care';
      const skillId = isAnimalCare ? 'animal_care' : 'medicine';
      const skillIdx = skillDef.index(skillId);
      const skillLevel = skills && skillIdx > 0 ? skills.level[skillIdx] ?? 0 : 0;
      const failPermille = treatFailPermille(skillLevel);
      const roll = this.host.rng.int(0, 999);
      if (roll < failPermille) {
        // Failed: consume inputs without effect
        this.consumeDelivered(job, ctx);
        const body = this.host.entities.get(patientId, C.Body);
        if (this.host.entities.has(patientId, C.Attributes) && body !== undefined &&
            woundTreatmentNeeds(body.parts.flatMap(part => part.wounds)).includes(typeStr)) {
          let pending = this.host.pendingTreatments.get(patientId);
          if (pending === undefined) {
            pending = new Set(); this.host.pendingTreatments.set(patientId, pending);
          }
          pending.add(typeStr);
        }
        updatePatient(ctx, patientId);
        return;
      }
    }

    // Success: apply treatment effects
    switch (typeStr) {
      case 'carry_patient':
        // The patient came with its carrier (11), who has laid it down here.
        break;
      case 'feed_patient': {
        this.consumeDelivered(job, ctx);
        const needs = ctx.world.entities.get(patientId, C.Needs);
        if (needs) {
          needs.hunger = 0;
        }
        break;
      }
      case 'water_patient': {
        this.consumeDelivered(job, ctx);
        const needs = ctx.world.entities.get(patientId, C.Needs);
        if (needs) {
          needs.thirst = 0;
        }
        break;
      }
      case 'bandage_animal': {
        this.consumeDelivered(job, ctx);
        const body = ctx.world.entities.get(patientId, C.Body);
        if (body !== undefined) for (const part of body.parts) for (const wound of part.wounds) {
          if (wound.bleed > 0 && !wound.bandaged) {
            wound.bandaged = true;
            wound.bleed = 0;
          }
        }
        ctx.emit({ type: 'TreatmentDone', patientId, medicId: job.workerId, kind: 'bandage_animal' });
        break;
      }
      case 'stop_bleeding': {
        // 17 § Patients: 1 bandage or cloth → every bleeding wound `bandaged`; bandaging sets bleed 0.
        this.consumeDelivered(job, ctx);
        const b = ctx.world.entities.get(patientId, C.Body);
        if (b) for (const p of b.parts) for (const w of p.wounds) {
          if (w.bleed > 0 && !w.bandaged) {
            w.bandaged = true;
            w.bleed = 0;
          }
        }
        ctx.emit({ type: 'TreatmentDone', patientId, medicId: job.workerId, kind: 'stop_bleeding' });
        break;
      }
      case 'set_bone': {
        this.consumeDelivered(job, ctx);
        const b = ctx.world.entities.get(patientId, C.Body);
        if (b) {
          for (const p of b.parts) {
            const w = p.wounds.find((wnd) => wnd.type === 'fracture' && !wnd.splinted);
            if (w) {
              w.splinted = true;
              break;
            }
          }
        }
        ctx.emit({ type: 'TreatmentDone', patientId, medicId: job.workerId, kind: 'set_bone' });
        break;
      }
      case 'suture': {
        this.consumeDelivered(job, ctx);
        const b = ctx.world.entities.get(patientId, C.Body);
        if (b) {
          for (const p of b.parts) {
            const w = p.wounds.find(
              (wnd) =>
                (wnd.type === 'cut' || wnd.type === 'puncture') &&
                (wnd.severity === 'serious' || wnd.severity === 'grievous') &&
                !wnd.sutured,
            );
            if (w) {
              w.sutured = true;
              break;
            }
          }
        }
        ctx.emit({ type: 'TreatmentDone', patientId, medicId: job.workerId, kind: 'suture' });
        break;
      }
      case 'clean_wound': {
        this.consumeDelivered(job, ctx);
        const b = ctx.world.entities.get(patientId, C.Body);
        if (b) {
          let targetWound: Wound | undefined;
          for (const p of b.parts) {
            targetWound = p.wounds.find((wnd) => wnd.infected && needsCleaning(wnd));
            if (targetWound) break;
          }
          if (!targetWound) {
            for (const p of b.parts) {
              targetWound = p.wounds.find(needsCleaning);
              if (targetWound) break;
            }
          }
          if (targetWound) {
            targetWound.cleaned = true;
            if (targetWound.infected) {
              // 17 § Infection: a salve cures it in half the time.
              const days = INFECTION_CURE_DAYS * TICKS_PER_DAY;
              targetWound.curedAt = ctx.tick + (job.data['salve'] === true ? Math.floor(days / 2) : days);
            }
          }
        }
        ctx.emit({ type: 'TreatmentDone', patientId, medicId: job.workerId, kind: 'clean_wound' });
        break;
      }
      case 'dress_burn': {
        this.consumeDelivered(job, ctx);
        const b = ctx.world.entities.get(patientId, C.Body);
        if (b) {
          // A serious or grievous burn is dressed before a light one.
          const burns = b.parts.flatMap((p) => p.wounds).filter((wnd) => wnd.type === 'burn' && !wnd.dressed);
          const w = burns.find((wnd) => wnd.severity !== 'light') ?? burns[0];
          if (w) {
            w.dressed = true;
            w.pain = Math.floor(w.pain / 2);
            // 17 § Patients and hospitals: a burn dressed with honey is cleaned too, never rolled for infection.
            if (job.data['honey'] === true) w.cleaned = true;
            // 17 § Infection: a burn dressed with salve takes infection at half the chance.
            if (job.data['salve'] === true) w.salved = true;
          }
        }
        ctx.emit({ type: 'TreatmentDone', patientId, medicId: job.workerId, kind: 'dress_burn' });
        break;
      }
      case 'diagnose': {
        const b = ctx.world.entities.get(patientId, C.Body);
        if (b) {
          b.diagnosed = true;
        }
        ctx.emit({ type: 'TreatmentDone', patientId, medicId: job.workerId, kind: 'diagnose' });
        break;
      }
      case 'wash_patient': {
        // 17 § Patients and hospitals: a washed patient has no wound rolled for infection this admission.
        this.consumeDelivered(job, ctx);
        const admitted = ctx.world.entities.get(patientId, C.Patient);
        if (admitted !== undefined) ctx.world.entities.add(patientId, C.Patient, { ...admitted, washed: true });
        ctx.emit({ type: 'TreatmentDone', patientId, medicId: job.workerId, kind: 'wash_patient' });
        break;
      }
      case 'give_crutch': {
        const crutchId = job.inputs[0]?.delivered[0] ?? 0;
        if (crutchId !== 0) {
          const items = ctx.world.services.items;
          if (items) {
            items.attachToCarrier(crutchId, patientId);
            items.setOwner(crutchId, patientId);
          }
          const worker = ctx.world.entities.get(patientId, C.Worker);
          if (worker) {
            // Who holds a pick or a crossbow keeps it: the crutch goes in the other hand.
            if (worker.toolId === 0) worker.toolId = crutchId;
          } else {
            const equip = ctx.world.entities.get(patientId, C.Equipment);
            if (equip) equip.weapon = crutchId;
          }
        }
        ctx.emit({ type: 'TreatmentDone', patientId, medicId: job.workerId, kind: 'give_crutch' });
        break;
      }
    }

    if (WOUND_TREATMENTS.includes(typeStr)) this.diagnoseByTreatment(ctx, patientId, job.workerId);
    updatePatient(ctx, patientId);
    this.refreshRetries(patientId);
  }

  /** The Chief Medic who can diagnose now: at home, no patient himself and with the medicine labor on; else 0, and any medic does it. */
  private chiefMedic(ctx: TickContext): EntityId {
    const { entities } = ctx.world;
    const jobs = ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11') : null;
    return entities.with(C.Title).find((id) => entities.get(id, C.Title)?.title === 'chief_medic' && entities.alive(id) && !entities.has(id, C.Away) &&
      !entities.has(id, C.Patient) && jobs?.laborEnabled(id, 'medicine') !== false) ?? 0;
  }

  /**
   * The medic who diagnoses (the Chief Medic, or any medic when there is none) diagnoses an
   * undiagnosed dwarf while treating it: the treatment does what `diagnose` does.
   */
  private diagnoseByTreatment(ctx: TickContext, patientId: EntityId, medicId: EntityId): void {
    const entities = ctx.world.entities;
    const body = entities.get(patientId, C.Body);
    if (body === undefined || body.diagnosed || !entities.has(patientId, C.Attributes)) return;
    const chief = this.chiefMedic(ctx);
    if (chief !== 0 && chief !== medicId) return;
    body.diagnosed = true;
    grantXp(entities, ctx.registry, medicId, 'medicine', DIAGNOSE_XP, (e) => ctx.emit(e));
    ctx.emit({ type: 'TreatmentDone', patientId, medicId, kind: 'diagnose' });
  }

  private refreshRetries(patientId: EntityId): string[] {
    const pending = this.host.pendingTreatments.get(patientId);
    if (pending === undefined) return [];
    const body = this.host.entities.get(patientId, C.Body);
    const needs = body === undefined || !this.host.entities.alive(patientId)
      ? [] : woundTreatmentNeeds(body.parts.flatMap(part => part.wounds));
    for (const kind of pending) if (!needs.includes(kind)) pending.delete(kind);
    if (pending.size === 0) this.host.pendingTreatments.delete(patientId);
    return needs.filter(kind => pending.has(kind));
  }

  private consumeDelivered(job: Job, ctx: TickContext): void {
    const items = ctx.world.services.items;
    for (const inp of job.inputs) {
      for (const it of inp.delivered) {
        if (items) {
          items.consume(it, 1);
        } else {
          ctx.world.entities.destroy(it);
        }
      }
    }
  }
}
