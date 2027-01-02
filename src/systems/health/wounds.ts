/**
 * Wound creation and tables: `02-systems/17-health-and-medicine.md` § Wound creation,
 * and `04-implementation/algorithms/combat-and-health.md` § Health tick.
 */

import { C, type Body, type Squad, type Wound } from '@core/components';
import type { ReaderSetLike } from '@core/system';
import type { EntityId, Fixed, Severity, Tick, TileIndex, WoundType } from '@core/types';
import type { EntityStore } from '@core/entities';
import type { BuildingsReader } from '@systems/buildings/reader';
import type { CombatReader } from '@systems/combat/reader';
import { walksTo } from '@systems/combat/threats';
import { THREAT_RADIUS } from '@systems/dwarves/constants';
import type { JobsReader } from '@systems/jobs';
import type { ItemsReader } from '@systems/items/reader';
import { estDistance } from '@systems/jobs/assign';
import { RESERVE_KEEP_TICKS } from '@systems/jobs/constants';
import { FRACTURE_PERCENT } from '@systems/combat/constants';
import { BLOOD_DEATH_PERCENT, HEAL_BASE_TICKS, HEALTH_TICKS, LAY_DOWN_CLEAR_TILES, LIGHT_MAX, MEET_HALFWAY_TILES, MEET_MEDIC_TILES, PAIN_DISCHARGE, SERIOUS_MAX } from './constants';

/**
 * A cut, puncture or serious or grievous burn left uncovered: not cleaned, sutured or bandaged; it can
 * be infected (§ Infection). T-691: a light burn is a scorch, not an open wound: it is never rolled
 * for infection and asks for no cleaning, so a wildfire's mass of them waits on no bucket or brightleaf.
 */
export function exposed(wound: Wound): boolean {
  if (wound.type === 'burn' && wound.severity === 'light') return false;
  return (wound.type === 'cut' || wound.type === 'puncture' || wound.type === 'burn') &&
    !wound.cleaned && !wound.sutured && !wound.bandaged;
}

/**
 * Cleaning is asked for a wound that can still be infected, and for an infection whose cure has not
 * started (a pending cure needs rest, not another cleaning). A covered wound asks for none.
 */
export function needsCleaning(wound: Wound): boolean {
  return wound.infected ? wound.curedAt === undefined : exposed(wound);
}

/**
 * Whether a burn wants dressing (§ Patients and hospitals, `dress_burn`): a serious or grievous burn
 * always; a light burn only while its dwarf's light burns together give `PAIN_DISCHARGE` pain or more
 * (their table pain, a dressed one's halved), so a scorch or two waits for no cloth and heals alone.
 */
export function burnNeedsDressing(wounds: readonly Wound[]): boolean {
  let lightPain = 0;
  let lightUndressed = false;
  for (const w of wounds) {
    if (w.type !== 'burn') continue;
    if (w.severity !== 'light') {
      if (!w.dressed) return true;
      continue;
    }
    lightPain += w.pain;
    if (!w.dressed) lightUndressed = true;
  }
  return lightUndressed && lightPain >= PAIN_DISCHARGE;
}

/** Whether every undressed burn is light: its dressing waits behind the hospitals' cloth (§ Patients and hospitals). */
export function onlyLightBurnsUndressed(wounds: readonly Wound[]): boolean {
  return !wounds.some(w => w.type === 'burn' && w.severity !== 'light' && !w.dressed);
}

/** Wound-driven care is independent of whether a dwarf is still admitted. */
export function woundTreatmentNeeds(wounds: readonly Wound[]): string[] {
  const needs: string[] = [];
  if (wounds.some(w => w.bleed > 0 && !w.bandaged)) needs.push('stop_bleeding');
  if (wounds.some(w => w.type === 'fracture' && !w.splinted)) needs.push('set_bone');
  if (wounds.some(w => (w.type === 'cut' || w.type === 'puncture') &&
      (w.severity === 'serious' || w.severity === 'grievous') && !w.sutured)) needs.push('suture');
  if (wounds.some(needsCleaning)) needs.push('clean_wound');
  if (burnNeedsDressing(wounds)) needs.push('dress_burn');
  return needs;
}

/**
 * A bleeding patient is bandaged where it lies (§ Patients and hospitals): while a wound made less
 * than `RESERVE_KEEP_TICKS` ago bleeds without a bandage, another dwarf has the medicine labor and
 * the patient's `stop_bleeding` job is not blocked (no cloth, no medic who can reach it), a conscious
 * patient does not walk to its bed and an unconscious one is not carried. A patient lying under fire
 * (19's line of fire) is not held for its bandage: it leaves the fire first; nor is one with a party by it
 * (T-1547), whom nobody comes to. A soldier whose squad stands by its wounded goes home to meet the medic (T-1603), and so
 * does anybody whose bandage is far off (T-1815).
 */
export function awaitsBandage(readers: ReaderSetLike, id: EntityId, tick: Tick): boolean {
  const wounds = readers.entities.get(id, C.Body)?.parts.flatMap(p => p.wounds.filter(w => w.bleed > 0 && !w.bandaged)) ?? [];
  if (wounds.length === 0 || !readers.has('11') || liesUnderFire(readers, id)) return false;
  const jobs = readers.of<JobsReader>('11');
  // T-1948: a door stands open for him, and his bandage is behind it.
  if (broughtIn(readers, id) !== undefined) return false;
  if (jobs.partyByPatient(id) > 0) return false;
  // T-1603: its medic is almost there. In a carrier's arms it is not laid down for her: the carrier waits (11).
  if (medicNear(readers, id)) return jobs.carrierOf(id) === 0;
  if (!wounds.some(w => tick - w.createdTick < RESERVE_KEEP_TICKS)) return false;
  if (wounds.some(w => w.severity !== 'light') && (broughtHome(readers, id) || meetsHalfway(readers, id))) return false;
  return jobs.byKey(`stop_bleeding:${id}`)?.state !== 'blocked' && jobs.workersWithLabor('medicine').some(w => w !== id);
}

/** 16 § Squads, brought in (T-1948): the record of a patient who is brought in through the alert's locked doors now. */
export function broughtIn({ entities }: ReaderSetLike, id: EntityId): Squad['carryIn'] {
  const c = entities.get(entities.get(id, C.Soldier)?.squadId ?? 0, C.Squad)?.carryIn;
  return c?.memberId === id && c.over !== true ? c : undefined;
}

/**
 * Whether the medic who comes to bandage a patient is within `MEET_MEDIC_TILES` of it, the bandage in her hands, and the
 * place is quiet enough to wait for her (T-1603): as far out of a line of fire as a carrier lays a patient down, and no foe close.
 */
export function medicNear(readers: ReaderSetLike, id: EntityId): boolean {
  if (!readers.has('11')) return false;
  const { entities } = readers;
  const job = readers.of<JobsReader>('11').byKey(`stop_bleeding:${id}`);
  if (job === undefined || job.workerId === 0) return false;
  if (job.state !== 'travelling' && job.state !== 'working' && (entities.get(job.workerId, C.Worker)?.carrying ?? 0) === 0) return false;
  const p = entities.get(id, C.Position);
  const q = entities.get(job.workerId, C.Position);
  return p !== undefined && q !== undefined && Math.abs(p.z - q.z) <= 2 && Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= MEET_MEDIC_TILES &&
    clearOfFire(readers, id) && !foeClose(readers, id);
}

/** Whether a foe that is awake and neither hidden nor caged can walk to a creature from within `THREAT_RADIUS` on its level. */
export function foeClose(readers: ReaderSetLike, id: EntityId): boolean {
  const { entities, map, spatial } = readers;
  const p = entities.get(id, C.Position);
  if (p === undefined || !readers.has('16')) return false;
  const combat = readers.of<CombatReader>('16');
  const at = map.index(p.x, p.y, p.z);
  return spatial.onLevel(at, THREAT_RADIUS, 'creature').some((foe) => {
    const q = entities.get(foe, C.Position);
    return foe !== id && q !== undefined && entities.alive(foe) && combat.isHostile(id, foe) && entities.get(foe, C.Body)?.conscious !== false &&
      entities.get(foe, C.Hostile)?.stealthed !== true && (entities.get(foe, C.Creature)?.cagedIn ?? 0) === 0 &&
      walksTo(readers, entities as unknown as EntityStore, foe, map.index(q.x, q.y, q.z), at);
  });
}

/**
 * Whether a bleeding soldier goes home to meet his medic rather than lie and wait for her (T-1603): his squad is
 * out and stands by its wounded (16 § Squads), so he is not alone on the way.
 */
function broughtHome({ entities }: ReaderSetLike, id: EntityId): boolean {
  const s = entities.get(entities.get(id, C.Soldier)?.squadId ?? 0, C.Squad)?.standBy;
  return s !== undefined && s.over !== true;
}

/**
 * § Patients and hospitals, *Halfway* (T-1815): somebody has set out for his bandage, it is still more than
 * `MEET_HALFWAY_TILES` off (where it lies, or in the medic's hands), and his bed (or roof) is nearer to it than he is.
 */
function meetsHalfway(readers: ReaderSetLike, id: EntityId): boolean {
  const { entities, map } = readers;
  const job = readers.of<JobsReader>('11').byKey(`stop_bleeding:${id}`);
  const item = job?.inputs[0]?.reserved[0];
  const p = entities.get(id, C.Position);
  if (job === undefined || job.workerId === 0 || item === undefined || p === undefined || !readers.has('13')) return false;
  const at = (entities.get(job.workerId, C.Worker)?.carrying ?? 0) === item ? undefined : readers.of<ItemsReader>('13').tileOf(item);
  const bandage = at === undefined || at < 0 ? entities.get(job.workerId, C.Position) : map.unpack(at);
  if (bandage === undefined) return false;
  const far = estDistance(p, bandage);
  if (far <= MEET_HALFWAY_TILES) return false;
  const bedId = entities.get(id, C.Patient)?.bedId ?? 0;
  const bed = bedId !== 0 && readers.has('14') ? readers.of<BuildingsReader>('14').get(bedId)?.origin ?? -1 : roofTile(readers, id);
  return bed >= 0 && estDistance(map.unpack(bed), bandage) < far;
}

/** 17 § Permanent injuries: whether a body has lost both legs. It takes no step, and its dwarf is a patient for good. */
export function bedridden(body: Body | undefined): boolean {
  return body !== undefined && body.permanent.includes('lost_left_leg') && body.permanent.includes('lost_right_leg');
}

/** 17 § Permanent injuries: whether a body has lost both arms or both legs: its dwarf does no more jobs. */
export function limbless(body: Body | undefined): boolean {
  return bedridden(body) || (body !== undefined && body.permanent.includes('lost_left_arm') && body.permanent.includes('lost_right_arm'));
}

/** Whether a wound of a body bleeds until it is bandaged: a light one closes by itself. */
export function bleedsOn(body: Body | undefined): boolean {
  return body?.parts.some((p) => p.wounds.some((w) => w.bleed > 0 && !w.bandaged && w.severity !== 'light')) === true;
}

/** How many ticks a creature lives with its wounds as they bleed now; Infinity when none that must be bandaged bleeds. */
export function ticksToBleedOut({ entities }: Pick<ReaderSetLike, 'entities'>, id: EntityId): number {
  const body = entities.get(id, C.Body);
  const open = body?.parts.flatMap((p) => p.wounds.filter((w) => w.bleed > 0 && !w.bandaged)) ?? [];
  if (body === undefined || !open.some((w) => w.severity !== 'light')) return Infinity;
  const left = body.blood - Math.floor((body.maxBlood * BLOOD_DEATH_PERCENT) / 100);
  return Math.max(0, Math.ceil(left / open.reduce((n, w) => n + w.bleed, 0))) * HEALTH_TICKS;
}

/** 18 § Cavern monsters, Keep out, *The wounded* (T-1815): the dwarf beside a wounded one who holds its wound with nothing to bind it with; 0 for none. */
export function heldBy({ entities }: ReaderSetLike, id: EntityId): EntityId {
  const p = entities.get(id, C.Position);
  return p === undefined ? 0 : entities.with(C.Brain).find((w) => {
    const b = entities.get(w, C.Brain);
    const q = entities.get(w, C.Position);
    return b?.holds === id && b.behavior === 'march' && q !== undefined && q.z === p.z && Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) <= 1 && entities.get(w, C.Body)?.conscious !== false;
  }) ?? 0;
}

/** Whether a conscious patient is on its way to its bed, or with none to a roof (T-1606), and not lying still for its bandage. */
export function goesHome(readers: ReaderSetLike, id: EntityId, tick: Tick): boolean {
  return ((readers.entities.get(id, C.Patient)?.bedId ?? 0) !== 0 || roofTile(readers, id) >= 0) && !awaitsBandage(readers, id, tick);
}

/**
 * § Patients and hospitals, *Under a roof* (T-1606): where a soldier who is hurt under the open sky goes, or is carried, when no
 * bed is free: the nearest tile of a hearth hall that has a roof, that he can walk to and where nobody stands; -1 for none.
 */
export function roofTile(readers: ReaderSetLike, id: EntityId): TileIndex {
  const { entities, map, pathing, spatial } = readers;
  const p = entities.get(id, C.Position);
  if (p === undefined || !entities.has(id, C.Soldier) || (entities.get(id, C.Patient)?.bedId ?? 0) !== 0 || !readers.has('14')) return -1;
  const from = map.index(p.x, p.y, p.z);
  let best = -1;
  let bestFar = Infinity;
  for (const tile of readers.of<BuildingsReader>('14').hearthHallTiles()) {
    const q = map.unpack(tile);
    const far = Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) + 6 * Math.abs(q.z - p.z);
    if (far > bestFar || (far === bestFar && tile > best) || map.isOutdoor(tile) || !pathing.passable(tile, 'walker') || !pathing.reachable(from, tile, 'walker')) continue;
    if (spatial.someAt(tile, (other) => other !== id && entities.has(other, C.Creature))) continue;
    best = tile;
    bestFar = far;
  }
  return best;
}

/** Whether a creature lies in a hostile shooter's line of fire (19's `underFire`). */
export function liesUnderFire(readers: ReaderSetLike, id: EntityId): boolean {
  if (!readers.has('19')) return false;
  const pos = readers.entities.get(id, C.Position);
  if (pos === undefined || !readers.map.inBounds(pos.x, pos.y, pos.z)) return false;
  return readers.of<{ underFire?(tile: TileIndex): boolean }>('19').underFire?.(readers.map.index(pos.x, pos.y, pos.z)) === true;
}

/** Whether no tile within `LAY_DOWN_CLEAR_TILES` of a creature is in a hostile shooter's line of fire: a carrier may lay it down for its bandage. */
export function clearOfFire(readers: ReaderSetLike, id: EntityId): boolean {
  const pos = readers.entities.get(id, C.Position);
  if (!readers.has('19') || pos === undefined) return true;
  return !(readers.of<{ fireLine?(): readonly TileIndex[] }>('19').fireLine?.() ?? []).some((t) => {
    const { x, y, z } = readers.map.unpack(t);
    return z === pos.z && Math.max(Math.abs(x - pos.x), Math.abs(y - pos.y)) <= LAY_DOWN_CLEAR_TILES;
  });
}

export const BLEED_TABLE: Readonly<Record<WoundType, Readonly<Record<Severity, Fixed>>>> = {
  cut: { light: 1, serious: 3, grievous: 6 },
  puncture: { light: 2, serious: 4, grievous: 8 },
  bruise: { light: 0, serious: 0, grievous: 0 },
  fracture: { light: 0, serious: 1, grievous: 2 },
  burn: { light: 0, serious: 1, grievous: 3 },
  frost: { light: 0, serious: 0, grievous: 1 },
  wasting: { light: 0, serious: 0, grievous: 0 },
};

export const PAIN_TABLE: Readonly<Record<WoundType, Readonly<Record<Severity, number>>>> = {
  cut: { light: 5, serious: 15, grievous: 30 },
  puncture: { light: 4, serious: 12, grievous: 25 },
  bruise: { light: 4, serious: 10, grievous: 20 },
  fracture: { light: 15, serious: 30, grievous: 45 },
  burn: { light: 8, serious: 20, grievous: 40 },
  frost: { light: 5, serious: 12, grievous: 25 },
  wasting: { light: 5, serious: 10, grievous: 15 },
};

export const SEVERITY_MULTIPLIER: Readonly<Record<Severity, number>> = {
  light: 1,
  serious: 3,
  grievous: 6,
};

/**
 * Determine wound severity from damage amount and maximum hp of the part.
 * `ratio = amount / maxHp`. `light` if `< LIGHT_MAX` (0.2), `serious` if `< SERIOUS_MAX` (0.5), else `grievous`.
 */
export function severityFor(amount: number, maxHp: number): Severity {
  if (maxHp <= 0) return 'grievous';
  const ratio = amount / maxHp;
  if (ratio < LIGHT_MAX) return 'light';
  if (ratio < SERIOUS_MAX) return 'serious';
  return 'grievous';
}

/**
 * Map damage type string to a WoundType.
 * edge -> cut, pierce -> puncture, blunt -> (amount >= maxHp * 30% ? fracture : bruise).
 * If already a recognized WoundType, return it.
 */
export function woundTypeFor(damageType: string, amount: number, maxHp: number): WoundType {
  if (damageType === 'edge') return 'cut';
  if (damageType === 'pierce') return 'puncture';
  // `ember` is rune fire: its wound is a burn (25 § Damage types).
  if (damageType === 'ember') return 'burn';
  if (damageType === 'blunt') {
    return amount >= (maxHp * FRACTURE_PERCENT) / 100 ? 'fracture' : 'bruise';
  }
  if (
    damageType === 'cut' ||
    damageType === 'puncture' ||
    damageType === 'bruise' ||
    damageType === 'fracture' ||
    damageType === 'burn' ||
    damageType === 'frost' ||
    damageType === 'wasting'
  ) {
    return damageType;
  }
  return 'bruise';
}

/**
 * Construct a new Wound object.
 */
export function createWound(
  type: WoundType,
  severity: Severity,
  damage: number,
  createdTick: Tick,
): Wound {
  return {
    type,
    severity,
    bleed: BLEED_TABLE[type][severity],
    pain: PAIN_TABLE[type][severity],
    healRemaining: HEAL_BASE_TICKS * SEVERITY_MULTIPLIER[severity],
    damage,
    bandaged: false,
    sutured: false,
    splinted: false,
    cleaned: false,
    dressed: false,
    infected: false,
    infectedSince: 0,
    createdTick,
  };
}
