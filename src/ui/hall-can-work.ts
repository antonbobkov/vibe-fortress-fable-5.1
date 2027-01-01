/**
 * 18 § Player-facing behavior, The hall can work (T-1917): a raid or a siege has found no way in for some hours, and the
 * Hearth alert still holds everybody in the shelter. Watch keeps every door it has locked shut (14 § Doors and hatches),
 * and the civilians work behind them. Read-only.
 */

import { C, type Party } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { ReaderSet } from '@core/readers';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { ThreatsReader } from '@systems/threats';
import { wayInMaking } from '@systems/threats/wreck';
import { HALL_SHUT_TICKS } from './constants';
import { homeOf, homeTiles } from './seal-check';

/** What the search for a way in last said, while no way of the map changes; within the hour, for a door that is yet to lock. */
const shutMemo = new WeakMap<ReaderSet, { readonly key: string; readonly shut: boolean }>();

function hallIsShut(readers: ReaderSet): boolean {
  const key = `${Math.floor(readers.calendar.tick / HALL_SHUT_TICKS)}|${readers.pathing.connectivityRevision()}`;
  const kept = shutMemo.get(readers);
  if (kept?.key === key) return kept.shut;
  const shut = readers.of<ThreatsReader>('18').hallWay() === 'shut';
  shutMemo.set(readers, { key, shut });
  return shut;
}

/** Whether every built door and hatch set to Lock on alert is locked now, and there is one. */
function locksHold(buildings: BuildingsReader): boolean {
  const ids = [...new Set([...buildings.byTag('door'), ...buildings.byTag('hatch')])].filter((id) => {
    const b = buildings.get(id);
    return b?.state === 'built' && b.mode === 'lock_on_alert';
  });
  return ids.length > 0 && ids.every((id) => buildings.mechanismState(id) === 'locked');
}

/**
 * The party that waits outside a hall that is shut, while the Hearth alert keeps everybody from work for nothing; else null.
 * Every raid and siege on the map has waited `HALL_SHUT_TICKS` with no way in and none in the making, or is on its way home;
 * none of them stands in the hall; and every door that locks with the alert is locked.
 */
export function hallCanWork(readers: ReaderSet): Party | null {
  if (!readers.has('14') || !readers.has('16') || !readers.has('18') || !readers.has('pathing')) return null;
  if (readers.of<CombatReader>('16').alert() !== 'hearth') return null;
  const threats = readers.of<ThreatsReader>('18');
  const entities = readers.entities as unknown as EntityStore;
  let waits: Party | null = null;
  const all: number[] = [];
  for (const id of threats.activeParties()) {
    const party = threats.party(id);
    if (party === undefined || party.state === 'gone' || party.purpose === 'caravan') continue;
    const alive = party.members.filter((m) => entities.alive(m));
    all.push(...alive);
    if (party.state === 'retreat') continue;
    if (party.purpose !== 'raid' && party.purpose !== 'siege') return null;
    if (party.state !== 'loiter' || party.goalUnreachable !== true || readers.calendar.tick - party.stateSince < HALL_SHUT_TICKS || wayInMaking(party, alive, entities)) return null;
    waits ??= party;
  }
  if (waits === null || !locksHold(readers.of<BuildingsReader>('14')) || !hallIsShut(readers)) return null;
  const home = homeOf(readers);
  if (home === null) return null;
  const { map, pathing } = readers;
  const ours = new Set([...homeTiles(readers, home.footprint)].map((t) => pathing.labelOf(t, 'walker')));
  const inside = all.some((m) => {
    const p = entities.get(m, C.Position);
    return p !== undefined && ours.has(pathing.labelOf(map.index(p.x, p.y, p.z), 'walker'));
  });
  return inside ? null : waits;
}
