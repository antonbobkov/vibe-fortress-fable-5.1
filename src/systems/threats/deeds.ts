/**
 * 18 § Party AI, Who drove them off: who of the hall has hurt a party, so that its end can say whose work it was
 * when it was the work of one: a dwarf alone, a beast with no dwarf beside it, or a trap with nobody at all.
 */
import { C, type HallDeed, type Party } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { shakeByFoeBehindTraps } from './morale';

/** Whether it is the first of this one. */
function note(P: Party, deed: HallDeed): boolean {
  if (P.deeds?.some((d) => d.id === deed.id) === true) return false;
  (P.deeds ??= []).push(deed);
  return true;
}

/** A blow of one of the hall that hurt a member of the party, once each; behind the hall's traps it shakes a large party (18 § Morale). */
export function noteBlow(P: Party, by: EntityId, ctx: TickContext): void {
  const creature = ctx.world.entities.get(by, C.Creature);
  if (creature?.faction !== 'fortress') return;
  const species = ctx.registry.table<{ id: string }>('creatures').byIndex(creature.species)?.id ?? '';
  if (note(P, { id: by, kind: species === 'dwarf' ? 'dwarf' : 'beast', what: species, name: creature.name, ...(species === 'dwarf' ? { sex: creature.sex } : {}) })) shakeByFoeBehindTraps(P);
}

/** One of the hall's traps that hurt or caught a member of the party, once each. */
export function noteTrap(P: Party, trapId: EntityId, ctx: TickContext): void {
  const type = ctx.world.entities.get(trapId, C.Building)?.type ?? -1;
  note(P, { id: trapId, kind: 'trap', what: ctx.registry.table<{ id: string }>('buildings').byIndex(type)?.id ?? '', name: '' });
}

/** What `RaidEnded` says of who did it: nothing when more than one dwarf had a hand in it, or nobody. */
export interface DroveOff {
  readonly by?: 'dwarf' | 'beast' | 'trap';
  /** The beast's species or the trap's building; absent when several unlike ones did it. */
  readonly byWhat?: string;
  readonly byId?: EntityId;
  readonly byName?: string;
  /** The dwarf's sex, for one the event outlives. */
  readonly bySex?: 0 | 1;
  /** How many beasts or traps. */
  readonly byCount?: number;
  /** The dwarf or the only beast has died. */
  readonly byFell?: true;
}

export function droveOff(P: Party, entities: Pick<EntityStore, 'alive'>): DroveOff {
  const of = (kind: HallDeed['kind']): readonly HallDeed[] => (P.deeds ?? []).filter((d) => d.kind === kind);
  const [dwarves, beasts, traps] = [of('dwarf'), of('beast'), of('trap')];
  if (dwarves.length > 1) return {};
  const did = dwarves.length === 1 ? dwarves : beasts.length > 0 ? beasts : traps;
  const first = did[0];
  if (first === undefined) return {};
  const alike = did.every((d) => d.what === first.what);
  return { by: first.kind, byCount: did.length, ...(alike ? { byWhat: first.what } : {}), ...(did.length > 1 ? {} : { byId: first.id, byName: first.name }),
    ...(first.sex === undefined ? {} : { bySex: first.sex }),
    ...(did.length === 1 && first.kind !== 'trap' && !entities.alive(first.id) ? { byFell: true } : {}) };
}
