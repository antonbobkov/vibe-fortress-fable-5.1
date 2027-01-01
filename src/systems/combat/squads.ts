/**
 * Squads and orders: `02-systems/16-combat.md` § Squads, § Alerts.
 */

import { C, type Squad, type SquadOrder } from '@core/components';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { SQUAD_MAX_COUNT, SQUAD_MAX_SIZE, TICKS_PER_YEAR } from '@core/constants';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { GameEvent } from '@core/events';
import { isSolidBottomed, type Map3D } from '@core/map3d';
import { atArmsLength } from '@core/pathfinding';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { Alert, EntityId, TileIndex } from '@core/types';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import type { PathingReader } from '@core/readers';
import { PERCEPTION_RADIUS, STAND_BY_TILES } from './constants';
import { breachAt } from './breach';
import { stepCloseUp, strikesFromHere, strikeWhoIsBeside } from './close-up';
import { shotAtSquads, stepCover, type Posted } from './cover';
import { foeAtEnd, foesOnStairs, pastEnd, spreadsOut, stepStairEnd, type Climber } from './stair-end';
import { isCreatureHostile, isGuest } from './factions';
import { attackersOfTheHall, stepRescue } from './rescue';
import { stepGather, stepWalkIn } from './gather';
import { gathersFirst, gathersFor, nearPrey, stepMuster } from './muster';
import { leavesBeast } from './keep-post';
import { bringKillForward } from './kill-queue';
import { goesToComrades, stepToComrades, type ToComrade } from './to-comrade';
import { goesToFinish, stepFinish } from './finish';
import { carriesHome, standsBy, stepStandBy } from './stand-by';
import { drillsOnly, medicsCalled, medicsFromPost } from './ward-call';
import { liesUnderFire } from '@systems/health/wounds';
import { hasShotToHand, soldierReaches } from './threats';
import { weaponOf } from './melee';
import type { TargetManager } from './targets';
import type { SquadCalls } from './squad-call';
import { soldierTrigger } from '@systems/magic/draughts';
import { getBarracksForSquad, isOnStationShift } from './training';

/** What a post is worked out from: the map, the readers and the tick (a tick's context, or the reader's view of the world). */
type PostContext = Pick<TickContext, 'world' | 'readers' | 'tick'>;

/**
 * Whether the squad controls a member now: not while its brain serves a need (travel to a bed and
 * sleep included), flees, retreats, is a patient (16 § Squads) or marches with a raid (27 § The muster).
 */
function followsSquad(entities: EntityStore, id: EntityId): boolean {
  const behavior = entities.get(id, C.Brain)?.behavior;
  return behavior !== 'need' && behavior !== 'flee' && behavior !== 'retreat' && behavior !== 'patient' && behavior !== 'march';
}

const caged = (entities: EntityStore, id: EntityId): boolean => (entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0;

/** § Squads, a duel: whether a raid's captain stands before the gate and has called this dwarf out (18 § What an old hall is worth). */
function called(entities: EntityStore, id: EntityId, captain: EntityId): boolean {
  const party = entities.get(entities.get(captain, C.Hostile)?.partyId ?? 0, C.Party);
  return entities.alive(captain) && party?.captainIds?.[0] === captain && party.aim?.kind === 'call' && party.aim.end === undefined && party.aim.dwarfId === id;
}

/** The same: it is over, or called off: he is his squad's again. */
function endDuel(entities: EntityStore, id: EntityId, squad: Squad): void {
  const soldier = entities.get(id, C.Soldier);
  if (soldier?.duel === undefined) return;
  const { duel: _duel, ...rest } = soldier;
  entities.add(id, C.Soldier, { ...rest, stance: squad.stance ?? 'pursue', targetId: 0 });
}

/** § Squads, Standing down: whether a squad is still on duty after the alert, for a foe who is about. */
export function keptOnDuty(squad: Pick<Squad, 'modeBefore'>, alert: Alert): boolean {
  return alert === 'calm' && squad.modeBefore !== undefined;
}

/** § Training: whether a squad drills now: `train` at a calm alert, with no foe about for whom it is still on duty. */
export function trains(squad: Pick<Squad, 'mode' | 'modeBefore'>, alert: Alert): boolean {
  return squad.mode === 'train' && alert === 'calm' && !keptOnDuty(squad, alert);
}

/**
 * Whether a squad's members are on duty (16 § Squads): in `train` or `active` mode, under a `watchful`
 * or `hearth` alert, or while a kill order stands in its queue (an `off` squad goes out for the kill
 * and back to work once its kills are done; on `hold` it goes for none, and stays at work).
 */
export function isSquadEffectiveActive(squad: Squad, alert: Alert): boolean {
  if (alert === 'watchful' || alert === 'hearth' || keptOnDuty(squad, alert)) return true;
  return squad.mode === 'active' || squad.mode === 'train' || (squad.stance !== 'hold' && squad.orders.some((order) => order.kind === 'kill'));
}

/** The order a squad carries out: the first; on `hold` the first that is no kill, which sends nobody from his post (16 § Squads, T-1679). */
export function orderNow(squad: Pick<Squad, 'orders' | 'stance'>): SquadOrder | undefined {
  return squad.stance === 'hold' ? standingOrder(squad) : squad.orders[0];
}

/** The order a squad carries out when it goes for no kill. */
export function standingOrder(squad: Pick<Squad, 'orders'>): SquadOrder | undefined {
  return squad.orders.find((order) => order.kind !== 'kill');
}

/**
 * 16 § Squads, kill orders: whether a member goes out for a kill order: one that holds a weapon (a
 * weapon in hand or a tool that is one, 16 § Melee resolution's), and for a launcher something to shoot
 * (T-1597). An unarmed member stays back. One already `out` that shoots its last arrow stays with its squad.
 */
export function goesToKill(entities: EntityStore, registry: Registry, id: EntityId, readers: ReaderSetLike | undefined, out = false): boolean {
  return weaponOf(entities, registry, id) !== null && (out || readers === undefined || hasShotToHand(readers, entities, registry, id));
}

/** § Squads, a beast at one of ours: whether a member goes for one beast, or for a pack, unasked: as for a kill order, and with metal on the body, and for a pack on head and legs too. */
export function goesForBeast(entities: EntityStore, registry: Registry, id: EntityId, readers: ReaderSetLike | undefined, pack: boolean, out = false): boolean {
  const armor = entities.get(id, C.Equipment)?.armor;
  const metal = (slot: 'head' | 'body' | 'legs'): boolean => {
    const item = entities.get(armor?.[slot] ?? 0, C.Item);
    return item !== undefined && registry.table<{ id: string; class: string }>('materials').byIndex(item.material)?.class === 'metal';
  };
  return metal('body') && (!pack || (metal('head') && metal('legs'))) && goesToKill(entities, registry, id, readers, out);
}

/** The same: whether a member keeps the post while the rest of his squad is out for a beast by itself, for want of a weapon or of armor: for a pack he lacks it until the last of them is done with. */
export function keepsPost(entities: EntityStore, registry: Registry, readers: ReaderSetLike | undefined, squad: Pick<Squad, 'orders' | 'stance' | 'beastAid'>, id: EntityId): boolean {
  const order = orderNow(squad);
  return order?.kind === 'kill' && order.unasked === true &&
    !goesForBeast(entities, registry, id, readers, squad.beastAid?.pack === true || squad.orders.filter((o) => o.kind === 'kill' && o.unasked === true).length > 1, true);
}

/**
 * Whether a member is on duty (16 § Squads): as its squad ({@link isSquadEffectiveActive}), save that
 * an `off` squad on duty for its kill orders alone leaves its unarmed members at work. Without the
 * registry the squad's duty is the member's.
 */
function memberOnDuty(entities: EntityStore, registry: Registry | undefined, squad: Squad, alert: Alert, id: EntityId, readers: ReaderSetLike | undefined, out: boolean): boolean {
  if (!isSquadEffectiveActive(squad, alert)) return false;
  if (registry === undefined || alert !== 'calm' || keptOnDuty(squad, alert) || squad.mode === 'active' || squad.mode === 'train') return true;
  return goesToKill(entities, registry, id, readers, out);
}

/**
 * `memberOnDuty`, and § Squads, standing by the wounded: whoever is out and stands by stays on duty, though the
 * squad's kills are done, and the one who carries the wounded home is off it, whatever the alert; and a medic is off a drill for a patient.
 */
export function updateSquadDuty(entities: EntityStore, alert: Alert, registry?: Registry, readers?: ReaderSetLike): void {
  const squadIds = entities.with(C.Squad);
  const called = readers === undefined ? undefined : medicsCalled(readers, squadIds.flatMap((id) => entities.get(id, C.Squad) ?? []), alert);
  const posted = readers === undefined || entities.with(C.Patient).length === 0 ? undefined : medicsFromPost(readers, squadIds.flatMap((squadId) => {
    const squad = entities.get(squadId, C.Squad);
    return squad === undefined ? [] : squad.members.filter((m) => entities.get(m, C.Soldier) !== undefined && memberOnDuty(entities, registry, squad, alert, m, readers, false));
  }));
  for (const squadId of squadIds) {
    const squad = entities.get(squadId, C.Squad);
    if (squad === undefined) continue;
    const hurt = readers !== undefined && squad.members.some((m) => entities.has(m, C.Patient));
    for (const memberId of squad.members) {
      const soldier = entities.get(memberId, C.Soldier);
      if (soldier !== undefined) {
        const stays = soldier.duel !== undefined ? true : (hurt && carriesHome(readers, squad, memberId)) || called?.has(memberId) === true || posted?.has(memberId) === true ? false
          : soldier.onDuty && squad.standBy !== undefined && (readers === undefined || standsBy(readers, squad, memberId)) ? true : null;
        const onDuty = stays ?? memberOnDuty(entities, registry, squad, alert, memberId, readers, soldier.onDuty);
        if (soldier.onDuty !== onDuty) {
          entities.add(memberId, C.Soldier, { ...soldier, onDuty });
        }
      }
    }
  }
}

export function createSquad(entities: EntityStore, cmd: Command, alert: Alert, tick: number, warden: EntityId = 0): CommandResult {
  const name = cmd['name'];
  if (typeof name !== 'string' || name.trim().length === 0 || name.length > 32) {
    return reject('bad_name');
  }

  const existingSquads = Array.from(entities.with(C.Squad));
  if (existingSquads.length >= SQUAD_MAX_COUNT) {
    return reject('squad_limit');
  }

  let leaderId = typeof cmd['leaderId'] === 'number' ? cmd['leaderId'] : 0;
  if (leaderId === 0 && existingSquads.length === 0) {
    // Default leader of the first squad is the Warden (if any), from 10's holder record (T-1405).
    leaderId = warden;
  } else if (leaderId !== 0) {
    if (!entities.alive(leaderId)) return reject('not_found');
    const creature = entities.get(leaderId, C.Creature);
    if (!creature || creature.ageTicks < ADULT_AGE_YEARS * TICKS_PER_YEAR) {
      return reject('not_adult');
    }
  }

  if (leaderId !== 0 && existingSquads.some((id) => entities.get(id, C.Squad)?.members.includes(leaderId))) return reject('already_in_squad');

  const squadId = entities.create('squad');
  const squad: Squad = {
    name: name.trim(),
    leaderId,
    members: leaderId === 0 ? [] : [leaderId],
    mode: 'off',
    station: null,
    patrol: null,
    equipment: { weaponClass: 'any', armor: 'any', ranged: false },
    orders: [],
    barracksZoneId: 0,
  };
  entities.add(squadId, C.Squad, squad);
  if (leaderId !== 0) {
    entities.add(leaderId, C.Soldier, { squadId, onDuty: isSquadEffectiveActive(squad, alert), stance: 'pursue', targetId: 0, cooldownUntil: 0, lastShiftTick: tick });
  }
  return OK;
}

export function disbandSquad(entities: EntityStore, cmd: Command): CommandResult {
  const squadId = cmd['squadId'] as EntityId;
  const squad = entities.get(squadId, C.Squad);
  if (squad === undefined) return reject('not_found');

  for (const memberId of squad.members) {
    if (entities.has(memberId, C.Soldier)) {
      entities.remove(memberId, C.Soldier);
    }
  }
  entities.destroy(squadId);
  return OK;
}

export function setSquadMembers(
  entities: EntityStore,
  cmd: Command,
  alert: Alert,
  tick: number,
): CommandResult {
  const squadId = cmd['squadId'] as EntityId;
  const squad = entities.get(squadId, C.Squad);
  if (squad === undefined) return reject('not_found');

  const rawMembers = cmd['members'];
  if (!Array.isArray(rawMembers)) return reject('bad_setting');
  if (rawMembers.length > SQUAD_MAX_SIZE) return reject('member_limit');

  const members: EntityId[] = [];
  for (const m of rawMembers) {
    if (typeof m !== 'number') return reject('bad_setting');
    if (!entities.alive(m)) return reject('not_found');
    const creature = entities.get(m, C.Creature);
    if (!creature || creature.ageTicks < ADULT_AGE_YEARS * TICKS_PER_YEAR) {
      return reject('not_adult');
    }

    for (const otherSquadId of entities.with(C.Squad)) {
      if (otherSquadId !== squadId) {
        const other = entities.get(otherSquadId, C.Squad);
        if (other?.members.includes(m)) return reject('already_in_squad');
      }
    }
    members.push(m);
  }

  const effectiveActive = isSquadEffectiveActive(squad, alert);

  // Remove Soldier component from dropped members
  for (const oldId of squad.members) {
    if (!members.includes(oldId)) {
      if (entities.has(oldId, C.Soldier)) {
        entities.remove(oldId, C.Soldier);
      }
    }
  }

  // Add or update Soldier component for new members
  for (const newId of members) {
    const existing = entities.get(newId, C.Soldier);
    if (existing === undefined) {
      // A member that joins takes the squad's stance (16 § Squads).
      entities.add(newId, C.Soldier, {
        squadId,
        onDuty: effectiveActive,
        stance: squad.stance ?? 'pursue',
        targetId: 0,
        cooldownUntil: 0,
        lastShiftTick: tick,
      });
    } else {
      entities.add(newId, C.Soldier, {
        ...existing,
        squadId,
        onDuty: effectiveActive,
      });
    }
  }

  squad.members = members;
  return OK;
}

export function setSquadLeader(entities: EntityStore, cmd: Command): CommandResult {
  const squadId = cmd['squadId'] as EntityId;
  const squad = entities.get(squadId, C.Squad);
  if (squad === undefined) return reject('not_found');

  const leaderId = cmd['leaderId'] as EntityId;
  if (typeof leaderId !== 'number') return reject('bad_setting');
  if (leaderId !== 0) {
    if (!entities.alive(leaderId) || !squad.members.includes(leaderId)) return reject('not_found');
    const creature = entities.get(leaderId, C.Creature);
    if (!creature || creature.ageTicks < ADULT_AGE_YEARS * TICKS_PER_YEAR) {
      return reject('not_adult');
    }
  }
  squad.leaderId = leaderId;
  return OK;
}

/**
 * § Squads, Standing down: a squad's mode is kept while the alert is up, and one made `active` in it goes back to that mode
 * when the alert is calm again. With a foe still about (`busy`) it stays on duty until nobody is ({@link standDownLate}). Any
 * other mode the player gave it meanwhile stays. The squads that went back, and those that stay on duty for now.
 */
export function standDown(entities: EntityStore, from: Alert, to: Alert, busy: (squad: Squad) => boolean = () => false): { back: EntityId[]; stay: EntityId[] } {
  const back: EntityId[] = [];
  const stay: EntityId[] = [];
  if ((from === 'calm') === (to === 'calm')) return { back, stay };
  for (const id of [...entities.with(C.Squad)]) {
    const squad = entities.get(id, C.Squad);
    if (squad === undefined) continue;
    if (to !== 'calm') squad.modeBefore ??= squad.mode;
    else if (squad.modeBefore !== undefined && squad.modeBefore !== 'active' && squad.members.length > 0 && busy(squad)) stay.push(id);
    else if (goBack(squad)) back.push(id);
  }
  return { back, stay };
}

/** The squad is what it was before the alert; whether that changed its mode. */
function goBack(squad: Squad): boolean {
  const back = squad.modeBefore !== undefined && squad.mode === 'active' && squad.modeBefore !== 'active';
  if (back) squad.mode = squad.modeBefore as Squad['mode'];
  delete squad.modeBefore;
  return back;
}

/** § Squads, Standing down: under a calm alert, the squads that stayed on duty for a foe who is gone now, and go back. */
export function standDownLate(entities: EntityStore, busy: (squad: Squad) => boolean): EntityId[] {
  return entities.with(C.Squad).filter((id) => {
    const squad = entities.get(id, C.Squad);
    if (squad?.modeBefore === undefined || busy(squad)) return false;
    goBack(squad);
    return squad.members.length > 0;
  });
}

export function setSquadMode(entities: EntityStore, cmd: Command, alert: Alert): CommandResult {
  const squadId = cmd['squadId'] as EntityId;
  const squad = entities.get(squadId, C.Squad);
  if (squad === undefined) return reject('not_found');

  const mode = cmd['mode'];
  if (mode !== 'off' && mode !== 'train' && mode !== 'active') {
    return reject('bad_setting');
  }
  squad.mode = mode;
  // Under a calm alert the player's word is the last one: there is nothing to go back to.
  if (alert === 'calm') delete squad.modeBefore;
  if (mode !== 'train') delete squad.idleSince;
  updateSquadDuty(entities, alert);
  return OK;
}

export function setSquadEquipment(entities: EntityStore, cmd: Command, registry: Registry): CommandResult {
  const squadId = cmd['squadId'] as EntityId;
  const squad = entities.get(squadId, C.Squad);
  if (squad === undefined) return reject('not_found');

  const rawEquipment = cmd['equipment'];
  if (typeof rawEquipment !== 'object' || rawEquipment === null || Array.isArray(rawEquipment)) return reject('bad_setting');
  const equipment = rawEquipment as Record<string, unknown>;
  const weaponClass = equipment['weaponClass'];
  // A channel's class is no preference: a runecaster takes a channel whatever the squad prefers (25 § Channels).
  if (weaponClass !== undefined && weaponClass !== 'any' && !registry.table<{ id: string; weaponClass: string; launcher?: { ammo?: string } }>('weapons').rows
    .some((row) => row.weaponClass === weaponClass && !(row.launcher !== undefined && row.launcher.ammo === undefined))) return reject('bad_setting');
  const armor = equipment['armor'];
  if (armor !== undefined && armor !== 'metal' && armor !== 'leather' && armor !== 'any') return reject('bad_setting');
  if (equipment['ranged'] !== undefined && typeof equipment['ranged'] !== 'boolean') return reject('bad_setting');
  if (equipment['oneKind'] !== undefined && typeof equipment['oneKind'] !== 'boolean') return reject('bad_setting');
  // 25 § Draughts: an ordered list of draught item ids, each one a soldier drinks, none twice.
  const draughts = equipment['draughts'];
  if (draughts !== undefined) {
    if (!Array.isArray(draughts) || new Set(draughts).size !== draughts.length) return reject('bad_setting');
    const rows = registry.table<{ id: string; trigger: string }>('draughts');
    if (draughts.some((d) => typeof d !== 'string' || !rows.has(d) || !soldierTrigger(rows.byId(d)?.trigger))) return reject('bad_setting');
  }
  const { draughts: listed, oneKind: _kind, ...rest } = rawEquipment as Partial<Squad['equipment']>;
  const { draughts: _old, oneKind: hadKind, ...kept } = squad.equipment;
  const next = listed ?? squad.equipment.draughts;
  squad.equipment = {
    ...kept,
    ...rest,
    // An empty list is no list, so a squad that never had one saves as before.
    ...(next !== undefined && next.length > 0 ? { draughts: next.slice() } : {}),
    ...((equipment['oneKind'] ?? hadKind) === true ? { oneKind: true as const } : {}),
  };
  return OK;
}

export function setSquadStation(
  map: Map3D,
  pathing: PathingReader,
  entities: EntityStore,
  cmd: Command,
): CommandResult {
  const squadId = cmd['squadId'] as EntityId;
  const squad = entities.get(squadId, C.Squad);
  if (squad === undefined) return reject('not_found');

  const tile = cmd['tile'] as TileIndex | null;
  if (tile !== null) {
    if (!map.validIndex(tile)) return reject('out_of_bounds');
    if (!pathing.passable(tile, 'walker')) return reject('bad_placement');
  }
  squad.station = tile;
  return OK;
}

export function setSquadPatrol(
  map: Map3D,
  pathing: PathingReader,
  entities: EntityStore,
  cmd: Command,
): CommandResult {
  const squadId = cmd['squadId'] as EntityId;
  const squad = entities.get(squadId, C.Squad);
  if (squad === undefined) return reject('not_found');

  const tiles = cmd['tiles'];
  if (!Array.isArray(tiles)) return reject('bad_setting');
  for (const t of tiles) {
    if (!map.validIndex(t)) return reject('out_of_bounds');
    if (!pathing.passable(t, 'walker')) return reject('bad_placement');
  }
  squad.patrol = tiles.length > 0 ? tiles.slice() : null;
  return OK;
}

export function squadOrder(
  map: Map3D,
  pathing: PathingReader,
  entities: EntityStore,
  targets: TargetManager,
  cmd: Command,
  emit: (event: GameEvent) => void,
  registry: Registry,
  readers: ReaderSetLike,
): CommandResult {
  const squadId = cmd['squadId'] as EntityId;
  const squad = entities.get(squadId, C.Squad);
  if (squad === undefined) return reject('not_found');

  const order = cmd['order'] as SquadOrder | { kind: 'cancel' } | { kind: 'duel'; dwarfId: EntityId; targetId: EntityId };
  if (typeof order !== 'object' || order === null) return reject('bad_setting');

  if (order.kind === 'cancel') {
    squad.orders = [];
    // What the squad had done of it, gathered or waited, goes with it: an order given next, before the game runs on, is a new hunt.
    delete squad.gather;
    delete squad.muster;
    for (const m of squad.members) endDuel(entities, m, squad);
    emit({ type: 'SquadOrderIssued', squadId, order });
    return OK;
  }
  if (order.kind === 'duel') {
    const soldier = entities.get(order.dwarfId, C.Soldier);
    if (order.targetId === 0) { endDuel(entities, order.dwarfId, squad); return OK; }
    if (soldier === undefined || !squad.members.includes(order.dwarfId) || !called(entities, order.dwarfId, order.targetId)) return reject('not_found');
    entities.add(order.dwarfId, C.Soldier, { ...soldier, duel: order.targetId, onDuty: true, stance: 'pursue', targetId: 0 });
    emit({ type: 'SquadOrderIssued', squadId, order });
    return OK;
  }
  if (order.kind === 'kill') {
    if (!entities.alive(order.targetId)) return reject('not_found');
    // § Squads, a beast at one of ours: the player's word comes before what the squad does by itself.
    squad.orders = squad.orders.filter((queued) => queued.kind !== 'kill' || queued.unasked !== true);
    const standing = squad.orders.findIndex((queued) => queued.kind !== 'kill');
    squad.orders.splice(standing < 0 ? squad.orders.length : standing, 0, order);
    // A kill order puts an `off` squad on duty (§ Squads): its armed members take the target now; the
    // unarmed stay at work. A squad already on duty takes it whole.
    if (squad.stance !== 'hold') for (const m of squad.members) {
      const soldier = entities.get(m, C.Soldier);
      if (soldier !== undefined && !soldier.onDuty && goesToKill(entities, registry, m, readers)) entities.add(m, C.Soldier, { ...soldier, onDuty: true });
    }
    bringKillForward(readers, entities, registry, squad);
    const first = squad.orders[0];
    const sent = first?.kind !== 'kill' || squad.stance === 'hold' ? [] : squad.members.filter((m) => entities.get(m, C.Soldier)?.onDuty === true && followsSquad(entities, m));
    if (first?.kind === 'kill' && sent.length > 0) {
      // § Squads, going together: with some there and some not, nobody goes in yet; the squad's next step says who waits.
      const near = sent.filter((m) => nearPrey(entities, m, first.targetId)).length;
      const waits = near > 0 && near < sent.length && gathersFor(entities, first.targetId) &&
        !(squad.muster?.targetId === first.targetId && squad.muster.closed === true);
      // § Squads, gathering first: before a monster of the caverns the squad's next step says where they meet, or that they go at once.
      const gathers = squad.gather?.closed !== true && gathersFirst(entities, first.targetId);
      for (const m of sent) targets.setTarget(m, waits || gathers ? 0 : first.targetId);
    }
    emit({ type: 'SquadOrderIssued', squadId, order });
    return OK;
  }
  if (order.kind === 'station') {
    if (!map.validIndex(order.tile)) return reject('out_of_bounds');
    if (!pathing.passable(order.tile, 'walker')) return reject('bad_placement');
    squad.orders = squad.orders.filter((queued) => queued.kind === 'kill');
    squad.orders.push(order);
    emit({ type: 'SquadOrderIssued', squadId, order });
    return OK;
  }
  if (order.kind === 'patrol') {
    if (!Array.isArray(order.tiles) || order.tiles.length === 0) return reject('bad_setting');
    for (const t of order.tiles) {
      if (!map.validIndex(t)) return reject('out_of_bounds');
      if (!pathing.passable(t, 'walker')) return reject('bad_placement');
    }
    squad.orders = squad.orders.filter((queued) => queued.kind === 'kill');
    squad.orders.push(order);
    emit({ type: 'SquadOrderIssued', squadId, order });
    return OK;
  }
  if (order.kind === 'follow') {
    if (!entities.alive(order.dwarfId)) return reject('not_found');
    squad.orders = squad.orders.filter((queued) => queued.kind === 'kill');
    squad.orders.push(order);
    emit({ type: 'SquadOrderIssued', squadId, order });
    return OK;
  }
  return reject('bad_setting');
}

/** `SetSquadStance`: the squad's stance, written to every member's `Soldier.stance` (16 § Squads). */
export function setSquadStance(entities: EntityStore, cmd: Command): CommandResult {
  const squadId = cmd['squadId'] as EntityId;
  const squad = entities.get(squadId, C.Squad);
  if (squad === undefined) return reject('not_found');

  const stance = cmd['stance'];
  if (stance !== 'hold' && stance !== 'pursue') return reject('bad_setting');
  // `pursue` is the default and is not stored, so a squad never set to hold saves as before.
  if (stance === 'hold') squad.stance = 'hold';
  else delete squad.stance;
  for (const memberId of squad.members) {
    const soldier = entities.get(memberId, C.Soldier);
    if (soldier !== undefined && soldier.stance !== stance) entities.add(memberId, C.Soldier, { ...soldier, stance });
  }
  return OK;
}

export function renameSquad(entities: EntityStore, cmd: Command): CommandResult {
  const squadId = cmd['squadId'] as EntityId;
  const squad = entities.get(squadId, C.Squad);
  if (squad === undefined) return reject('not_found');

  const name = cmd['name'];
  if (typeof name !== 'string' || name.trim().length === 0 || name.length > 32) {
    return reject('bad_name');
  }
  squad.name = name.trim();
  return OK;
}

/**
 * 16 § Squads: the posts around a station: the point, then outward on its level through tiles a walker can
 * stand on, nearest first and ties by index, without passing through a door, nor, for a squad on
 * `hold`, through a door that was broken in. As many as `count`, if there are.
 */
function stationPosts(ctx: PostContext, point: TileIndex, count: number, holds: boolean): TileIndex[] {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  const doorAt = (t: TileIndex): boolean => ctx.readers.has('14') && ctx.readers.of<{ doorAt(i: TileIndex): boolean }>('14').doorAt(t);
  const posts = [point];
  const seen = new Set<TileIndex>(posts);
  let ring = posts;
  while (posts.length < count && ring.length > 0) {
    const next: TileIndex[] = [];
    for (const t of ring) {
      for (const n of map.neighbors8(t)) {
        if (seen.has(n)) continue;
        seen.add(n);
        if (isSolidBottomed(map.kindAt(n)) && pathing.passable(n, 'walker', { faction: 'fortress' }) && !doorAt(n) && !(holds && breachAt(ctx, n))) next.push(n);
      }
    }
    next.sort((a, b) => a - b);
    posts.push(...next);
    ring = next;
  }
  return posts.slice(0, count);
}

/**
 * 16 § Squads: the posts of a squad at its barracks: the zone's tiles a walker can stand on, in the zone's
 * order, so no member is posted to a tile an archery target or other blocking building fills.
 */
function barracksPosts(ctx: PostContext, tiles: readonly TileIndex[]): TileIndex[] {
  const map = ctx.world.map;
  const pathing = ctx.readers.pathing;
  const doorAt = (t: TileIndex): boolean => ctx.readers.has('14') && ctx.readers.of<{ doorAt(i: TileIndex): boolean }>('14').doorAt(t);
  return tiles.filter((t) => isSolidBottomed(map.kindAt(t)) && pathing.passable(t, 'walker', { faction: 'fortress' }) && !doorAt(t));
}

function advancePatrol(
  entityId: EntityId,
  tiles: readonly TileIndex[],
  currentTile: TileIndex,
  patrolIndices: Map<EntityId, number>,
): TileIndex {
  if (tiles.length === 0) return currentTile;
  let idx = patrolIndices.get(entityId) ?? 0;
  if (idx >= tiles.length) idx = 0;
  if (currentTile === tiles[idx]) {
    idx = (idx + 1) % tiles.length;
    patrolIndices.set(entityId, idx);
  }
  return tiles[idx] ?? currentTile;
}

/**
 * A creature that is about to be destroyed leaves every squad's order queue: a target's death completes its
 * kill order and an escort's death ends its follow order, wherever the order stands in the queue.
 */
export function dropOrdersOf(entities: EntityStore, id: EntityId): void {
  for (const squadId of entities.with(C.Squad)) {
    const squad = entities.get(squadId, C.Squad);
    if (squad === undefined || squad.orders.length === 0) continue;
    const kept = squad.orders.filter((o) => !((o.kind === 'kill' && o.targetId === id) || (o.kind === 'follow' && o.dwarfId === id)));
    if (kept.length !== squad.orders.length) squad.orders = kept;
  }
}

/**
 * A member's fixed post when the squad stands rather than moves (§ Squads): its tile at a `station`
 * order's point, its station shift's or its barracks tile while the squad trains, its tile at the
 * squad's station, or its barracks tile. Null under a patrol or follow order, on a patrol route, and
 * with nowhere to stand.
 */
function fixedPost(
  ctx: PostContext,
  squadId: EntityId,
  squad: Squad,
  m: EntityId,
  tileM: TileIndex,
  alert: Alert,
  currentOrder: SquadOrder | undefined,
): TileIndex | null {
  const memberIndex = Math.max(0, squad.members.slice().sort((a, b) => a - b).indexOf(m));
  const postOf = (point: TileIndex): TileIndex => {
    const posts = stationPosts(ctx, point, squad.members.length, squad.stance === 'hold');
    return posts[memberIndex % posts.length] as TileIndex;
  };
  if (currentOrder) {
    return currentOrder.kind === 'station' ? postOf(currentOrder.tile) : null;
  }
  if (trains(squad, alert)) {
    const barracks = getBarracksForSquad(ctx, squadId, squad.barracksZoneId);
    const onStation = squad.station !== null && isOnStationShift(squad, m, ctx.tick);
    if (onStation && squad.station !== null) return postOf(squad.station);
    if (barracks && barracks.tiles.length > 0) {
      if (barracks.tiles.includes(tileM)) return tileM;
      const posts = barracksPosts(ctx, barracks.tiles);
      return posts.length > 0 ? posts[memberIndex % posts.length] as TileIndex : null;
    }
    return null;
  }
  if (squad.station !== null) return postOf(squad.station);
  if (squad.patrol !== null && squad.patrol.length > 0) return null;
  if (ctx.readers.has('14')) {
    const barracks = getBarracksForSquad(ctx, squadId, squad.barracksZoneId);
    if (barracks && barracks.tiles.length > 0) {
      const posts = barracksPosts(ctx, barracks.tiles);
      return posts.length > 0 ? posts[memberIndex % posts.length] as TileIndex : null;
    }
  }
  return null;
}

/**
 * A member's fixed post now, as positioning gives it (`combat.postOf`, 16 § Squads): null for a
 * creature in no squad, and as {@link fixedPost} says; `standing`: the one he has when no kill takes him off, as one who {@link keepsPost} has it. A read: nothing moves, nothing is stored.
 */
export function memberPost(ctx: PostContext & { readonly registry?: Registry }, alert: Alert, m: EntityId, standing = false): TileIndex | null {
  const entities = ctx.world.entities;
  const squadId = entities.get(m, C.Soldier)?.squadId ?? 0;
  const squad = squadId === 0 ? undefined : entities.get(squadId, C.Squad);
  const pos = entities.get(m, C.Position);
  if (squad === undefined || pos === undefined || !squad.members.includes(m)) return null;
  return fixedPost(ctx, squadId, squad, m, ctx.world.map.index(pos.x, pos.y, pos.z), alert,
    standing || (ctx.registry !== undefined && keepsPost(entities, ctx.registry, ctx.readers, squad, m)) ? standingOrder(squad) : orderNow(squad));
}

export function stepSquads(
  ctx: TickContext,
  alert: Alert,
  targets: TargetManager,
  losFn: (from: TileIndex, to: TileIndex) => boolean,
  patrolIndices: Map<EntityId, number>,
  holdPosts: Map<EntityId, TileIndex> = new Map(),
  breakerInShot: (m: EntityId, tile: TileIndex) => EntityId = () => 0,
  toComrades = true,
  calls: SquadCalls = new Map(),
  quiet = false,
): ToComrade {
  const entities = ctx.world.entities;
  const map = ctx.world.map;

  for (const squadId of entities.with(C.Squad)) {
    const squad = entities.get(squadId, C.Squad);
    if (squad !== undefined) stepStandBy(ctx, squad, alert, targets);
  }
  updateSquadDuty(entities, alert, ctx.registry, ctx.readers);
  holdPosts.clear();
  const shotAt = shotAtSquads(ctx, targets);
  const attackers = attackersOfTheHall(ctx, targets);
  // § Squads, to a comrade: who of the squads without a foe in sight goes to one of the hall who is fought.
  const drilling = new Set<EntityId>();
  // § Squads, one of theirs is fought: a squad goes to its own however far, and the shift at the barracks goes too.
  const own = (m: EntityId, victim: EntityId): boolean => calls.get(entities.get(m, C.Soldier)?.squadId ?? 0)?.who.includes(victim) === true;
  const comrades = stepToComrades(ctx, !toComrades ? [] : entities.with(C.Squad).flatMap((squadId) => {
    const squad = entities.get(squadId, C.Squad);
    if (squad === undefined || !goesToComrades(squad, alert)) return [];
    const drills = trains(squad, alert);
    if (drills) for (const m of squad.members) if (drillsOnly(squad, m, alert, ctx.tick)) drilling.add(m);
    return squad.members.filter((m) => (!drills || drilling.has(m) || (calls.get(squadId)?.who.length ?? 0) > 0) && entities.alive(m) && entities.has(m, C.Position) && entities.get(m, C.Soldier)?.onDuty === true && followsSquad(entities, m) &&
      entities.get(m, C.Body)?.conscious !== false && targets.targetOf(m) === 0 && goesToKill(entities, ctx.registry, m, ctx.readers));
  }), targets, drilling, own, alert === 'hearth');

  // § Squads, one that lies senseless: who goes and ends it.
  const finishers = !toComrades || !quiet ? new Map<EntityId, TileIndex>() : stepFinish(ctx, () => entities.with(C.Squad).flatMap((squadId) => {
    const squad = entities.get(squadId, C.Squad);
    if (squad === undefined || !goesToFinish(squad, alert) || (squad.standBy !== undefined && squad.standBy.over !== true)) return [];
    return squad.members.filter((m) => !comrades.tiles.has(m) && entities.alive(m) && entities.has(m, C.Position) && entities.get(m, C.Soldier)?.onDuty === true && entities.get(m, C.Soldier)?.duel === undefined &&
      followsSquad(entities, m) && entities.get(m, C.Body)?.conscious !== false && !entities.has(m, C.Patient) && targets.targetOf(m) === 0 && goesToKill(entities, ctx.registry, m, ctx.readers));
  }), targets);

  /** Whether a squad's kill order waits while its creature is out of sight of the comrade it stands by. */
  const killWaitsFor = (squad: Squad, prey: EntityId): boolean => {
    const hurt = squad.standBy === undefined || squad.standBy.over === true ? 0 : squad.standBy.memberId;
    return hurt !== 0 && !nearPrey(entities, hurt, prey);
  };
  // § Squads, gathering first: where those sent to a monster of the caverns meet before they set out.
  const sentToKill = entities.with(C.Squad).flatMap((squadId) => {
    const squad = entities.get(squadId, C.Squad);
    const order = squad === undefined ? undefined : orderNow(squad);
    if (squad?.gather !== undefined && order?.kind !== 'kill') delete squad.gather;
    return squad === undefined || order?.kind !== 'kill' || !entities.alive(order.targetId) || caged(entities, order.targetId) || killWaitsFor(squad, order.targetId) ? [] : [{ squadId, squad, prey: order.targetId }];
  });
  const gathering = stepGather(ctx, sentToKill, targets, (point, count) => stationPosts(ctx, point, count, false));
  const ahead = stepWalkIn(ctx, sentToKill, targets);

  // § Squads, the end of a stair: a rule of the hall, as going to a comrade is.
  const onStairs = toComrades ? foesOnStairs(ctx) : [];

  for (const squadId of entities.with(C.Squad)) {
    const squad = entities.get(squadId, C.Squad);
    if (squad === undefined) continue;

    // Prune dead members
    squad.members = squad.members.filter((m) => entities.alive(m));
    if (squad.leaderId !== 0 && !entities.alive(squad.leaderId)) {
      squad.leaderId = 0;
    }

    // Prune completed orders: a creature in a cage is taken, wherever its order stands in the queue.
    if (squad.orders.some((o) => o.kind === 'kill' && caged(entities, o.targetId))) squad.orders = squad.orders.filter((o) => o.kind !== 'kill' || !caged(entities, o.targetId));
    while (squad.orders.length > 0) {
      const first = squad.orders[0];
      if (first !== undefined) {
        if (first.kind === 'kill') {
          if (!entities.alive(first.targetId)) {
            squad.orders.shift();
            continue;
          }
        } else if (first.kind === 'follow') {
          if (!entities.alive(first.dwarfId)) {
            squad.orders.shift();
            continue;
          }
        }
      }
      break;
    }
    bringKillForward(ctx.readers, entities, ctx.registry, squad);

    const currentOrder = orderNow(squad);

    // § Squads, going together: who is within sight of a kill order's creature and holds back for the others.
    // § Squads, standing by the wounded: a kill order waits while its creature is out of his sight.
    const wounded = squad.standBy === undefined || squad.standBy.over === true ? 0 : squad.standBy.memberId;
    const killWaits = currentOrder?.kind === 'kill' && killWaitsFor(squad, currentOrder.targetId);
    const gathers = currentOrder?.kind === 'kill' && squad.gather?.targetId === currentOrder.targetId && squad.gather.closed !== true;
    const waiting = currentOrder?.kind === 'kill' && !killWaits && !gathers ? stepMuster(ctx, squad, currentOrder.targetId, targets, (m) => !keepsPost(entities, ctx.registry, ctx.readers, squad, m)) : null;
    if (currentOrder?.kind !== 'kill' && squad.muster !== undefined) delete squad.muster;

    // § Squads, giving ground: where a squad on hold stands while a foe it cannot answer shoots at it.
    let cover: ReadonlyMap<EntityId, TileIndex> | null = null;
    // § Squads, closing up: the tile beside a foe at one of its posts that a member steps up to.
    let closeUp: ReadonlyMap<EntityId, TileIndex> | null = null;
    const holds = squad.stance === 'hold';
    if (squad.cover !== undefined || shotAt.has(squadId) || (holds && (attackers.length > 0 || squad.members.some((m) => targets.targetOf(m) !== 0)))) {
      const posted: Posted[] = [];
      for (const m of holds ? squad.members : []) {
        const pos = entities.get(m, C.Position);
        if (pos === undefined || entities.get(m, C.Soldier)?.onDuty !== true || entities.get(m, C.Body)?.conscious === false) continue;
        const post = fixedPost(ctx, squadId, squad, m, map.index(pos.x, pos.y, pos.z), alert, currentOrder);
        if (post !== null) posted.push({ id: m, post, up: followsSquad(entities, m) });
      }
      cover = stepCover(ctx, squadId, squad, posted, shotAt.get(squadId) ?? [], targets);
      if (cover === null) closeUp = stepCloseUp(ctx, posted, targets);
      // § Squads, to the rescue: with nobody at its posts, the way to a foe who attacks one of the hall.
      if (closeUp?.size === 0) closeUp = stepRescue(ctx, posted, attackers, targets);
    }

    // § Squads, the end of a stair: where those on their way over one that foes come by stand to meet them.
    let stairs: ReadonlyMap<EntityId, TileIndex> | null = null;
    if (squad.stairEnd !== undefined || (onStairs.length > 0 && !holds)) {
      const climbers: Climber[] = [];
      for (const m of holds || onStairs.length === 0 ? [] : squad.members) {
        const pos = entities.get(m, C.Position);
        const soldier = entities.get(m, C.Soldier);
        if (pos === undefined || soldier?.onDuty !== true || soldier.duel !== undefined || entities.get(m, C.Body)?.conscious === false || !followsSquad(entities, m)) continue;
        if (wounded !== 0 && standsBy(ctx.readers, squad, m)) continue;
        const tile = map.index(pos.x, pos.y, pos.z);
        const meets = gathers ? gathering.get(m) : undefined;
        const goesFor = targets.targetOf(m) !== 0 ? targets.targetOf(m) : meets !== undefined ? 0 : currentOrder?.kind === 'kill' ? currentOrder.targetId : currentOrder?.kind === 'follow' ? currentOrder.dwarfId : 0;
        const to = comrades.tiles.get(m) ?? meets ?? (goesFor !== 0 ? undefined : fixedPost(ctx, squadId, squad, m, tile, alert, currentOrder));
        const toward = goesFor !== 0 ? entities.get(goesFor, C.Position)?.z : to === undefined || to === null ? undefined : map.zOf(to);
        if (toward !== undefined && toward !== pos.z) climbers.push({ id: m, tile, toward });
        else if (targets.targetOf(m) !== 0) {
          const past = pastEnd(ctx, targets.targetOf(m), onStairs);
          if (past !== null) climbers.push({ id: m, tile, toward: past });
        }
      }
      stairs = stepStairEnd(ctx, squadId, squad, climbers, onStairs, targets);
    }

    for (const m of squad.members) {
      const soldier = entities.get(m, C.Soldier);
      // § Squads, a duel: one that is over is over for him in his bed too.
      if (soldier?.duel !== undefined && !called(entities, m, soldier.duel)) { endDuel(entities, m, squad); continue; }
      if (!soldier || !soldier.onDuty) continue;

      const posM = entities.get(m, C.Position);
      if (!posM) continue;
      const tileM = map.index(posM.x, posM.y, posM.z);

      // A soldier serving a need, fleeing, retreating or in hospital is not the squad's to move
      // or to give a target, a kill target included; the squad resumes control on its return to duty.
      if (!followsSquad(entities, m)) continue;

      // § Squads, a duel: he goes to the one who called him, and to nobody else.
      if (soldier.duel !== undefined) {
        const posD = entities.get(soldier.duel, C.Position);
        if (posD === undefined) endDuel(entities, m, squad);
        else if (nearPrey(entities, m, soldier.duel)) {
          if (targets.targetOf(m) !== soldier.duel) targets.setTarget(m, soldier.duel);
        } else ctx.world.services.movement?.walkTo(m, map.index(posD.x, posD.y, posD.z), 'combat', ctx);
        continue;
      }

      // § Squads, the end of a stair: he stands there and strikes who comes off it, and goes for nobody farther on.
      const end = stairs?.get(m);
      if (end !== undefined) {
        const foe = end !== tileM && spreadsOut(ctx, squad, tileM, onStairs) ? 0 : foeAtEnd(ctx, m, tileM, end, targets, losFn);
        if (targets.targetOf(m) !== foe) targets.setTarget(m, foe);
        if (foe === 0 && end !== tileM) ctx.world.services.movement?.walkTo(m, end, 'combat', ctx);
        else if (foe === 0) ctx.world.services.movement?.stopWalking(m);
        continue;
      }

      const stands = wounded !== 0 && standsBy(ctx.readers, squad, m);
      // § Squads, a beast at one of ours: of a squad that goes by itself, whoever is not armed and armored for it keeps the post.
      const keeps = (id: EntityId): boolean => keepsPost(entities, ctx.registry, ctx.readers, squad, id);
      const keeper = keeps(m);
      const order = keeper ? standingOrder(squad) : currentOrder;
      const leaves = (foe: EntityId): boolean => keeper && leavesBeast(ctx, squad, m, tileM, foe, targets, keeps);
      if (leaves(targets.targetOf(m))) { targets.clearTarget(m); ctx.world.services.movement?.stopWalking(m); }

      // § Targeting, a breaker at work (T-839): with no kill order, a soldier whose launcher reaches
      // a hostile breaking a door or wall shoots it first, leaving a held target that is not one
      // and not at arm's length.
      if (order?.kind !== 'kill') {
        const held = targets.targetOf(m);
        const heldPos = held === 0 ? undefined : entities.get(held, C.Position);
        const atArm = heldPos !== undefined && atArmsLength(map, ctx.readers.pathing, tileM, map.index(heldPos.x, heldPos.y, heldPos.z));
        if ((held === 0 || (entities.get(held, C.Hostile)?.breakingDoorId ?? 0) === 0) && !atArm) {
          const breaker = breakerInShot(m, tileM);
          if (breaker !== 0) targets.setTarget(m, breaker);
        }
      }

      // If already has an active target, keep engaging. A `hold` soldier notes its
      // post: 16's attack step walks it back there while it cannot strike the target (§ Squads, T-502).
      // One that stands by the wounded lets go a foe that is out of his sight and goes for nobody.
      if (stands && targets.targetOf(m) !== 0 && !nearPrey(entities, wounded, targets.targetOf(m)) &&
        entities.get(targets.targetOf(targets.targetOf(m)), C.Creature)?.faction !== 'fortress') targets.clearTarget(m);
      // § Squads, a caravan's people: nobody goes on at one the squad was not sent to kill, unless that one goes for the squad.
      const held = targets.targetOf(m);
      if (held !== 0 && isGuest(entities, held) && !squad.orders.some((o) => o.kind === 'kill' && o.targetId === held) &&
        !squad.members.includes(targets.targetOf(held))) targets.clearTarget(m);
      // § Squads, closing up: on `hold` a foe out of reach is let go for one at arm's length.
      if (soldier.stance === 'hold' && targets.targetOf(m) !== 0) strikeWhoIsBeside(ctx, m, tileM, targets);
      const activeTarget = targets.targetOf(m);
      if (activeTarget !== 0) {
        if (!stands && soldier.stance === 'hold') {
          const post = cover?.get(m) ?? closeUp?.get(m) ?? fixedPost(ctx, squadId, squad, m, tileM, alert, order);
          if (post !== null) holdPosts.set(m, post);
        }
        continue;
      }

      // § Squads: on `hold` a kill order's creature is struck from where he stands, and nobody goes to it.
      const inReach = soldier.stance !== 'hold' ? undefined : squad.orders.find((o) => o.kind === 'kill' && strikesFromHere(ctx, m, tileM, o.targetId));
      if (inReach?.kind === 'kill') {
        targets.setTarget(m, inReach.targetId);
        continue;
      }

      // Kill order takes precedence. A target out of perception is walked toward, since the
      // targeting of 16 drops a target beyond perception (§ Squads).
      if (order && order.kind === 'kill' && !(stands && killWaits) && entities.alive(order.targetId)) {
        const meets = gathers ? gathering.get(m) : undefined;
        if (meets !== undefined) {
          if (meets === tileM) ctx.world.services.movement?.stopWalking(m);
          else ctx.world.services.movement?.walkTo(m, meets, 'combat', ctx);
          continue;
        }
        if (waiting?.has(m) === true) {
          ctx.world.services.movement?.stopWalking(m);
          continue;
        }
        // § Squads, gathering first: he stands until the last of them is nearer, and keeps the way he has found.
        if (ahead.has(m)) continue;
        const posT = entities.get(order.targetId, C.Position);
        if (posT !== undefined && (Math.abs(posM.z - posT.z) > 2 ||
            Math.max(Math.abs(posM.x - posT.x), Math.abs(posM.y - posT.y)) > PERCEPTION_RADIUS)) {
          ctx.world.services.movement?.walkTo(m, map.index(posT.x, posT.y, posT.z), 'combat', ctx);
          continue;
        }
        targets.setTarget(m, order.targetId);
        continue;
      }

      // Perception scan: the nearest hostile within PERCEPTION_RADIUS and sight that the soldier can come
      // at (§ Squads): walk to, or strike from where it stands. One it cannot come at (archers across a
      // trench) is passed over, so positioning takes the soldier to its post (T-NEW soldier takes
      // unreachable target).
      let closestHostile = 0;
      let closestDist = Infinity;

      // Two levels up and down at most (below): those levels alone are read (T-1436).
      const nearby = ctx.readers.spatial.onLevel(tileM, PERCEPTION_RADIUS, 'creature', 2).filter((otherId) => {
        if (otherId === m || !entities.alive(otherId) || leaves(otherId)) return false;
        const c = entities.get(otherId, C.Creature);
        if (!c) return false;
        const h = entities.get(otherId, C.Hostile);
        if (h?.stealthed) return false;
        return isCreatureHostile(entities, m, otherId, (e) => targets.targetOf(e));
      });

      for (const otherId of nearby) {
        const posO = entities.get(otherId, C.Position);
        if (!posO) continue;
        const dz = Math.abs(posM.z - posO.z);
        if (dz > 2) continue;
        const dx = Math.abs(posM.x - posO.x);
        const dy = Math.abs(posM.y - posO.y);
        const dist = Math.max(dx, dy);
        if (dist > PERCEPTION_RADIUS) continue;
        const tileO = map.index(posO.x, posO.y, posO.z);
        if (dist >= closestDist || !losFn(tileM, tileO)) continue;
        if (soldierReaches(ctx.readers, entities, ctx.registry, m, tileM, tileO)) {
          closestDist = dist;
          closestHostile = otherId;
        }
      }

      if (closestHostile !== 0) {
        targets.setTarget(m, closestHostile);
        continue;
      }

      // No hostile in perception that it can come at: execute squad positioning
      const by = stands ? entities.get(wounded, C.Position) : undefined;
      if (by !== undefined) {
        if (by.z !== posM.z || Math.max(Math.abs(by.x - posM.x), Math.abs(by.y - posM.y)) > STAND_BY_TILES || liesUnderFire(ctx.readers, m)) {
          ctx.world.services.movement?.walkTo(m, map.index(by.x, by.y, by.z), 'combat', ctx);
        } else ctx.world.services.movement?.stopWalking(m);
        continue;
      }

      let destTile: TileIndex | null = null;
      const comrade = comrades.tiles.get(m) ?? finishers.get(m);
      if (comrade !== undefined) {
        destTile = comrade;
        if (comrade === tileM) ctx.world.services.movement?.stopWalking(m);
      } else if (order?.kind === 'patrol') {
        destTile = advancePatrol(m, order.tiles, tileM, patrolIndices);
      } else if (order?.kind === 'follow') {
        const followPos = entities.get(order.dwarfId, C.Position);
        if (followPos) {
          destTile = map.index(followPos.x, followPos.y, followPos.z);
        }
      } else if (order === undefined && !trains(squad, alert) && squad.station === null &&
          squad.patrol !== null && squad.patrol.length > 0) {
        destTile = advancePatrol(m, squad.patrol, tileM, patrolIndices);
      } else {
        destTile = cover?.get(m) ?? fixedPost(ctx, squadId, squad, m, tileM, alert, order);
      }

      if (destTile !== null && destTile !== tileM) {
        ctx.world.services.movement?.walkTo(m, destTile, 'combat', ctx);
      } else if (destTile === null && soldier.stance === 'hold' && squad.orders[0]?.kind === 'kill') {
        // Put on hold on the way to a kill, with no post to go back to: he stays where he is.
        ctx.world.services.movement?.stopWalking(m);
      }
    }
  }
  return comrades;
}
