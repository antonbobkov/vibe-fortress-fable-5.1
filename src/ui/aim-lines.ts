/**
 * 18 § What an old hall is worth, in words: what a goblin raid comes for in place of the hearth, in its warning, on the
 * Threats panel's Coming line and under its Active line, and who can be sent out to the captain who calls a dwarf.
 */

import { C, type Party, type PartyAim } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import { ROAD_DAYS } from '@systems/threats/constants';
import type { ThreatsReader } from '@systems/threats/reader';
import { civWords } from './raid-lines';
import type { Strings } from './strings';

/** What a warning says first of a raid with an aim of its own; '' for one that comes for the hearth. */
export function aimWarned(strings: Strings, registry: Registry, event: Readonly<Record<string, unknown>>): string {
  if (event['aim'] === 'road') return strings.get(event['easy'] === true ? 'announce.aim.road_easy' : 'announce.aim.road', { civ: civWords(registry, String(event['people'])) });
  if (event['aim'] !== 'call') return '';
  return strings.get(event['brother'] === true ? 'announce.aim.brother' : 'announce.aim.kin', { name: String(event['name']), captain: String(event['captain']) });
}

/** The Coming line of such a raid. */
export function aimComing(strings: Strings, registry: Registry, readers: ReaderSet, aim: PartyAim | undefined, coming: string): string {
  if (aim === undefined) return coming;
  return aim.kind === 'road' ? strings.get('ui.threats.coming_road', { coming, civ: civWords(registry, aim.people) }) : `${strings.get('ui.threats.coming_call', { coming, name: aim.name })}${inHand(strings, registry, readers, aim)}`;
}

/** What decides a duel and can still be changed (16 § Squads, *A duel*): that he holds a weapon he is much worse with than with another. */
const MELEE_SKILLS = ['axe', 'dagger', 'hammer', 'mace', 'spear', 'sword'];
const WORSE_BY = 5;
function inHand(strings: Strings, registry: Registry, readers: ReaderSet, aim: Extract<PartyAim, { kind: 'call' }>): string {
  const item = readers.entities.get(readers.entities.get(aim.dwarfId, C.Equipment)?.weapon ?? 0, C.Item);
  const level = readers.entities.get(aim.dwarfId, C.Skills)?.level;
  if (item === undefined || level === undefined) return '';
  const skills = registry.table<{ id: string; name: string }>('skills');
  const held = registry.table<{ id: string; name: string }>('items').byIndex(item.type);
  const skill = registry.table<{ id: string; skill: string }>('weapons').byId(held?.id ?? '')?.skill ?? '';
  const at = (id: string): number => level[skills.index(id)] ?? 0;
  const best = MELEE_SKILLS.reduce((a, b) => (at(b) > at(a) ? b : a));
  if (at(best) < at(skill) + WORSE_BY) return '';
  const word = (id: string): string => (skills.byId(id)?.name ?? id).toLowerCase();
  return ` ${strings.get('ui.threats.call_hand', { first: aim.name.split(' ')[0] ?? aim.name, item: held?.name ?? '', skill: word(skill), n: at(skill), best: word(best), m: at(best) })}`;
}

export interface AimHere {
  readonly text: string;
  /** Where a click goes. */
  readonly tile: TileIndex;
  /** The key's caption, and the order it gives; absent: nothing to press. */
  readonly press?: { readonly caption: string; readonly squadId: EntityId; readonly dwarfId: EntityId; readonly targetId: EntityId };
}

/** The line under the Active line while its aim still matters, and the dwarf who can be sent or called back; null for any other party. */
export function aimHere(strings: Strings, registry: Registry, readers: ReaderSet, party: Party): AimHere | null {
  const { aim } = party;
  if (aim === undefined || party.state === 'retreat') return null;
  const now = readers.calendar.tick;
  if (aim.kind === 'road') {
    const since = party.state === 'loiter' ? party.stateSince : now;
    const days = Math.max(1, Math.ceil((since + ROAD_DAYS * TICKS_PER_DAY - now) / TICKS_PER_DAY));
    return { tile: aim.tile, text: strings.get('ui.threats.road_here', { civ: civWords(registry, aim.people), days }) };
  }
  if (aim.end !== undefined) return null;
  const params = { name: aim.name, first: aim.name.split(' ')[0] ?? aim.name, captain: aim.captain };
  if (aim.until === undefined) return { tile: aim.tile, text: `${strings.get('ui.threats.call_comes', params)}${inHand(strings, registry, readers, aim)}` };
  const text = strings.get(aim.met === true ? 'ui.threats.call_met' : 'ui.threats.call_here', { ...params, hours: Math.max(1, Math.ceil((aim.until - now) / TICKS_PER_HOUR)) }) + (aim.met === true ? '' : inHand(strings, registry, readers, aim));
  const soldier = readers.entities.get(aim.dwarfId, C.Soldier);
  if (soldier === undefined) return { tile: aim.tile, text: `${text} ${strings.get('ui.threats.call_no_squad', params)}` };
  if (aim.met === true) return { tile: aim.tile, text };
  const sent = soldier.duel !== undefined;
  return {
    tile: aim.tile, text,
    press: { caption: strings.get(sent ? 'ui.threats.call_back' : 'ui.threats.call_send', params), squadId: soldier.squadId, dwarfId: aim.dwarfId, targetId: sent ? 0 : party.captainIds?.[0] ?? 0 },
  };
}

/** The order the Threats panel's key gives while a captain waits for a dwarf who can be sent, or called back; null otherwise. */
export function callToAnswer(strings: Strings, registry: Registry, readers: ReaderSet): NonNullable<AimHere['press']> | null {
  const threats = readers.has('18') ? readers.of<ThreatsReader>('18') : null;
  for (const id of threats?.activeParties() ?? []) {
    const p = threats?.party(id);
    const press = p === undefined ? undefined : aimHere(strings, registry, readers, p)?.press;
    if (press !== undefined) return press;
  }
  return null;
}
