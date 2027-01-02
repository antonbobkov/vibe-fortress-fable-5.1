/**
 * Combat system reader interface and implementation.
 * `02-systems/16-combat.md` § Reader.
 */

import { C, type Squad } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { Alert, BodySlot, DamageType, EntityId, TileIndex } from '@core/types';
import { isCreatureHostile } from './factions';
import { armorReduction } from './melee';
import type { TargetManager } from './targets';
import { drillsOnly } from './ward-call';
import type { Aid } from './to-comrade';
import type { BeastHelp } from './beast-aid';
import type { InsideCall } from './foe-inside';
import type { RaidCall } from './raid-watch';
import type { BearerRefusal } from './bearer';
import type { BearerWorth } from './bearer-worth';
import { armorSpeedModifier } from './equipment';

export type SquadWithId = Squad & { id: EntityId };

/** § Bearing an artifact, as its order's rules answer it before the order is given. */
export interface BearerRules {
  /** Why `SetBearer` would refuse the dwarf, or null. */
  bearerRefusal(itemId: EntityId, dwarfId: EntityId): BearerRefusal | null;
  /** What the dwarf would put down to take it up. */
  bearerPutsDown(itemId: EntityId, dwarfId: EntityId): EntityId[];
  /** What the change is to the dwarf in the numbers the rules reckon with; null for an item that is no artifact. */
  bearerWorth(itemId: EntityId, dwarfId: EntityId): BearerWorth | null;
  /** The artifacts the dwarf bears by order. */
  borneBy(dwarfId: EntityId): EntityId[];
  /** The dwarf an artifact that is nobody's yet is to be fetched for, 0 for none. */
  fetchedFor(itemId: EntityId): EntityId;
}

const NO_BEARERS: BearerRules = { bearerRefusal: () => 'not_artifact', bearerPutsDown: () => [], bearerWorth: () => null, borneBy: () => [], fetchedFor: () => 0 };

export interface CombatReader extends BearerRules {
  isHostile(a: EntityId, b: EntityId): boolean;
  factionOf(id: EntityId): string;
  targetOf(id: EntityId): EntityId;
  /** § Squads, to a comrade: whom a squad member goes to, or would if they were not too few; null for nobody. */
  aidOf(id: EntityId): Aid | null;
  /** § Squads, up for a raid: what a raid in view asks of an active squad now. */
  raidCall(): RaidCall;
  /** § Squads, a foe inside the doors, and one of theirs is fought: what they ask of a soldier on duty now; `none` for anybody else. */
  insideCall(id: EntityId): InsideCall;
  /** The same, asked of a member whether he is on duty now or not: what they would ask of him were he. */
  foeWants(id: EntityId): InsideCall;
  /** § Squads, one of theirs is fought: for whom of its squad a soldier is called, and the foe; `who` 0 for a foe near its station; null for nobody, and when a foe is inside the doors. */
  calledFor(id: EntityId): { readonly who: EntityId; readonly foe: EntityId } | null;
  /** § Squads, a beast at one of ours: the squad that is on the way to the beast, or near by and would go by itself if it attacked the dwarf, or is on hold; null for none. */
  beastHelp(beast: EntityId, dwarf: EntityId): BeastHelp | null;
  /** § Squads, gathering first: whether he is one of a party that has gathered and has not come to its creature yet. */
  onTheHunt(id: EntityId): boolean;
  /** Whether he is named to carry a wounded soldier in through the alert's doors (16 § Squads, Brought in). */
  bringsIn(id: EntityId): boolean;
  /** Last melee/ranged attack opportunity, from the saved engagement map. */
  lastEngagementTick(id: EntityId): number | undefined;
  squads(): readonly SquadWithId[];
  squad(id: EntityId): SquadWithId | undefined;
  squadOf(dwarfId: EntityId): SquadWithId | undefined;
  onDuty(dwarfId: EntityId): boolean;
  /**
   * Whether a soldier is on duty for its training alone (10 § The lingering): its squad is set to `train` under a
   * `calm` alert, with no order and no patrol, and the soldier stands no station shift now and carries nobody home.
   */
  onlyTrains(dwarfId: EntityId): boolean;
  /**
   * A squad member's fixed post now, as the squad's positioning gives it (16 § Squads): its tile at
   * a `station` order's point or at the squad's station, its station shift's or barracks tile while
   * the squad trains, or its barracks tile; null under a patrol, a follow or kill order, with nowhere
   * to stand, and for a creature in no squad.
   */
  postOf(dwarfId: EntityId): TileIndex | null;
  /** § Squads, a breach: whether a door was broken in on the tile and none has been hung there since. */
  brokenDoorAt(tile: TileIndex): boolean;
  alert(): Alert;
  weaponOf(id: EntityId): EntityId;
  armorOf(id: EntityId): Record<'head' | 'body' | 'arms' | 'legs' | 'feet', EntityId>;
  armorValue(id: EntityId, part: BodySlot, damageType: DamageType): number;
  armorSpeedModifier(id: EntityId): number;
  lineOfSight(from: TileIndex, to: TileIndex): boolean;
  /** § Ranged resolution, Held shot: the ally in whose way a shooter's missile would come, for which it waits now; 0 when none. */
  shotHeldFor(id: EntityId): EntityId;
  /** The same for a hunter and its quarry, which 16 holds as nobody's target (09 § Hunting); 0 when nobody is in the way. */
  onHuntLine(hunterId: EntityId, quarryId: EntityId): EntityId;
}

export function makeCombatReader(
  entities: EntityStore,
  registry: Registry,
  targets: TargetManager,
  getAlert: () => Alert,
  losFn?: (from: TileIndex, to: TileIndex) => boolean,
  getTick: () => number = () => 0,
  postOf: (dwarfId: EntityId) => TileIndex | null = () => null,
  bearer: BearerRules = NO_BEARERS,
  shotHeldFor: (id: EntityId) => EntityId = () => 0,
  onHuntLine: (hunterId: EntityId, quarryId: EntityId) => EntityId = () => 0,
  brokenDoorAt: (tile: TileIndex) => boolean = () => false,
  aidOf: (id: EntityId) => Aid | null = () => null,
  raidCall: () => RaidCall = () => 'none',
  insideCall: (id: EntityId) => InsideCall = () => 'none',
  calledFor: CombatReader['calledFor'] = () => null,
  beastHelp: CombatReader['beastHelp'] = () => null,
  onTheHunt: CombatReader['onTheHunt'] = () => false,
  bringsIn: CombatReader['bringsIn'] = () => false,
): CombatReader {
  return {
    ...bearer,
    aidOf,
    raidCall,
    insideCall: (id: EntityId): InsideCall => (entities.get(id, C.Soldier)?.onDuty === true ? insideCall(id) : 'none'),
    foeWants: insideCall,
    calledFor,
    beastHelp,
    onTheHunt,
    bringsIn,
    isHostile: (a: EntityId, b: EntityId): boolean => {
      return isCreatureHostile(entities, a, b, (id) => targets.targetOf(id));
    },

    factionOf: (id: EntityId): string => {
      return entities.get(id, C.Creature)?.faction ?? '';
    },

    targetOf: (id: EntityId): EntityId => {
      return targets.targetOf(id);
    },

    lastEngagementTick: (id: EntityId): number | undefined => targets.engagements.get(id),

    squads: (): readonly SquadWithId[] => {
      const result: SquadWithId[] = [];
      for (const squadId of entities.with(C.Squad)) {
        const sq = entities.get(squadId, C.Squad);
        if (sq !== undefined) {
          result.push({ ...sq, id: squadId });
        }
      }
      return result;
    },

    squad: (id: EntityId): SquadWithId | undefined => {
      const sq = entities.get(id, C.Squad);
      if (sq === undefined) return undefined;
      return { ...sq, id };
    },

    squadOf: (dwarfId: EntityId): SquadWithId | undefined => {
      const soldier = entities.get(dwarfId, C.Soldier);
      if (soldier === undefined || soldier.squadId === 0) return undefined;
      const sq = entities.get(soldier.squadId, C.Squad);
      if (sq === undefined) return undefined;
      return { ...sq, id: soldier.squadId };
    },

    onDuty: (dwarfId: EntityId): boolean => {
      const soldier = entities.get(dwarfId, C.Soldier);
      return soldier?.onDuty ?? false;
    },

    onlyTrains: (dwarfId: EntityId): boolean => {
      const soldier = entities.get(dwarfId, C.Soldier);
      const squad = soldier?.onDuty !== true ? undefined : entities.get(soldier.squadId, C.Squad);
      return squad !== undefined && drillsOnly(squad, dwarfId, getAlert(), getTick());
    },

    postOf,
    brokenDoorAt,
    shotHeldFor,
    onHuntLine,

    alert: (): Alert => {
      return getAlert();
    },

    weaponOf: (id: EntityId): EntityId => {
      const equip = entities.get(id, C.Equipment);
      if (equip && equip.weapon !== 0) return equip.weapon;
      const worker = entities.get(id, C.Worker);
      if (worker && worker.toolId !== 0) return worker.toolId;
      return 0;
    },

    armorOf: (id: EntityId): Record<'head' | 'body' | 'arms' | 'legs' | 'feet', EntityId> => {
      const equip = entities.get(id, C.Equipment);
      if (equip !== undefined) {
        return { ...equip.armor };
      }
      return { head: 0, body: 0, arms: 0, legs: 0, feet: 0 };
    },

    armorValue: (id: EntityId, part: BodySlot, damageType: DamageType): number =>
      armorReduction(entities, registry, id, part, damageType, getTick()),

    armorSpeedModifier: (id: EntityId): number => {
      return armorSpeedModifier(entities, registry, id);
    },

    lineOfSight: (from: TileIndex, to: TileIndex): boolean => {
      if (losFn) return losFn(from, to);
      return false;
    },
  };
}
