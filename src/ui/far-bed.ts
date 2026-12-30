/**
 * 17 § Player-facing behavior, a bed too far off: a dwarf of the fortress is wounded, and the way to the nearest
 * hospital bed takes longer, at the pace of whoever carries him, than he has blood for. Said once a season.
 *
 * Presentation only: it reads, and writes nothing but the UI's own `onceTold`.
 */
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { BLOOD_DEATH_PERCENT, HEALTH_TICKS } from '@systems/health/constants';
import { TILES_AN_HOUR } from './job-wait';
import { zoneName } from './messages';
import type { Strings } from './strings';

const TOLD = 'far_bed:';
/** A bed nearer than this is near, however fast a wound bleeds: another hospital would not be much nearer. */
const FAR_BED_STEPS = 40;

const tooFar = (steps: number, ticks: number): boolean => steps >= FAR_BED_STEPS && (steps * TICKS_PER_HOUR) / TILES_AN_HOUR > ticks;

/** How many ticks a creature lives with its wounds as they bleed now; Infinity when none that must be bandaged bleeds. */
export function ticksToBleedOut(readers: ReaderSet, id: EntityId): number {
  const body = readers.entities.get(id, C.Body);
  const open = body?.parts.flatMap((p) => p.wounds.filter((w) => w.bleed > 0 && !w.bandaged)) ?? [];
  if (body === undefined || !open.some((w) => w.severity !== 'light')) return Infinity;
  const left = body.blood - Math.floor((body.maxBlood * BLOOD_DEATH_PERCENT) / 100);
  return Math.max(0, Math.ceil(left / open.reduce((n, w) => n + w.bleed, 0))) * HEALTH_TICKS;
}

/** A place to be brought to: how many steps off, its level and its hospital. */
interface Care { readonly steps: number; readonly z: number; readonly zone: EntityId }

/** The nearest built bed of a hospital, and the nearest hospital that has none, from a tile; null for what is not there, or where no way leads. */
export function nearestCare(readers: ReaderSet, from: TileIndex): { readonly bed: Care | null; readonly bare: Care | null } {
  const best: { bed: Care | null; bare: Care | null } = { bed: null, bare: null };
  if (!readers.has('14') || !readers.has('pathing')) return best;
  const { map, pathing } = readers;
  const buildings = readers.of<BuildingsReader>('14');
  const beds = new Set(buildings.byTag('sleep'));
  for (const zone of buildings.zonesOfType('hospital')) {
    const tiles = buildings.zone(zone)?.tiles ?? [];
    const own = [...new Set(tiles.map((t) => buildings.at(t)))].flatMap((id) => (beds.has(id) && buildings.get(id)?.state === 'built' ? [buildings.get(id)?.origin ?? -1] : []));
    const kind = own.length > 0 ? 'bed' : 'bare';
    for (const to of own.length > 0 ? own : tiles.filter((t) => pathing.labelOf(t, 'walker') !== 0).slice(0, 1)) {
      const steps = pathing.wayLength(from, to, 'walker');
      if (steps >= 0 && steps < (best[kind]?.steps ?? Infinity)) best[kind] = { steps, z: map.unpack(to).z, zone };
    }
  }
  return best;
}

/** What a batch of events tells of it, for the first dwarf in it so far from a bed; null when nobody is, or the season has had its line. */
export function farBedNews(events: readonly GameEvent[], readers: ReaderSet, strings: Strings, told: string[]): { readonly text: string; readonly id: EntityId; readonly tile: TileIndex } | null {
  const hurt = new Set<EntityId>();
  for (const e of events) if (e.type === 'PatientAdmitted' || (e.type === 'WoundInflicted' && e['severity'] !== 'light')) hurt.add(Number(e['id']));
  if (hurt.size === 0) return null;
  const own = `${TOLD}${Math.floor(readers.calendar.tick / (DAYS_PER_SEASON * TICKS_PER_DAY))}`;
  if (told.includes(own)) return null;
  for (const id of [...hurt].sort((a, b) => a - b)) {
    const p = readers.entities.get(id, C.Position);
    if (p === undefined || !readers.entities.has(id, C.Brain) || !readers.entities.has(id, C.Patient)) continue;
    const ticks = ticksToBleedOut(readers, id);
    if (ticks === Infinity) continue;
    const tile = readers.map.index(p.x, p.y, p.z);
    const { bed, bare } = nearestCare(readers, tile);
    const to = bed ?? bare;
    if (to === null || !tooFar(to.steps, ticks)) continue;
    const was = told.findIndex((k) => k.startsWith(TOLD));
    if (was >= 0) told.splice(was, 1);
    told.push(own);
    // A hospital that only wants a bed is sooner mended than another is made.
    const near = bed !== null && bare !== null && !tooFar(bare.steps, ticks) ? bare : null;
    const what = near !== null ? strings.get('announce.far_bed.bare', { zone: zoneName({ readers, strings }, near.zone) }) : strings.get(`announce.far_bed.${p.z < to.z ? 'down' : p.z > to.z ? 'up' : 'level'}`);
    return { id, tile, text: `${strings.get(bed === null ? 'announce.far_bed.no_bed' : 'announce.far_bed', { dwarf: readers.entities.get(id, C.Creature)?.name ?? '', steps: to.steps })} ${what}` };
  }
  return null;
}
