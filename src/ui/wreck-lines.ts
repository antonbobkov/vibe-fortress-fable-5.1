/**
 * 18 § Siege breakers, Wrecking (T-1563): the words for a raid or a siege that finds no way in: why its
 * breakers are of no use here, what it wrecks outside, and what was lost.
 */

import { C, type Party, type UselessBreaker, type WreckState } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { beastName } from './beast-lines';
import { capitalize, listText, nearestPlace, withArticle } from './messages';
import { faceWords } from './raid-lines';
import type { Strings } from './strings';

interface Said { readonly key: string; readonly text: string }

/** "Their ram cannot come at the south door (oak): it stands down a stair." One sentence a breaker. */
export function uselessLines(strings: Strings, registry: Registry, readers: ReaderSet, why: readonly UselessBreaker[]): string[] {
  return why.map((w) => {
    const face = w.tile === undefined ? '' : faceWords(strings, registry, readers, w.tile, 'door', w.material ?? '');
    const key = `ui.threats.useless.${w.role}.${w.reason}`;
    return strings.get(strings.has(key) ? key : `ui.threats.useless.${w.role}.none`, { face });
  });
}

/** What was lost outside, listed: "a carpenter's workshop, 2 beds, 14 crops and 23 goods"; '' for nothing. */
export function lostText(strings: Strings, registry: Registry, lost: WreckState['lost']): string {
  const rows = registry.table<{ id: string; name: string }>('buildings');
  const parts = lost.buildings.map(([type, n]) => {
    const name = (rows.byId(type)?.name ?? type.replace(/_/g, ' ')).toLowerCase();
    return n === 1 ? withArticle(strings, name) : `${n} ${name.endsWith('s') ? name : `${name}s`}`;
  });
  for (const kind of ['crops', 'goods', 'animals', 'fences'] as const) {
    if (lost[kind] > 0) parts.push(strings.get(`ui.threats.lost.${kind}`, { n: lost[kind] }));
  }
  return listText(strings, parts, 'and');
}

/** The Threats panel's lines under a party that has found no way in; none while it has one in the making, or a member in the hall. */
export function wreckLines(strings: Strings, registry: Registry, readers: ReaderSet, party: Party): string[] {
  const W = party.wreck;
  if (W?.shutOut === undefined || W.idleSince === undefined || party.state === 'retreat' || party.goalUnreachable !== true) return [];
  const lost = lostText(strings, registry, W.lost);
  return [
    strings.get(W.nothing === true ? 'ui.threats.shut_out_nothing' : 'ui.threats.shut_out'),
    ...uselessLines(strings, registry, readers, W.why),
    ...(lost === '' ? [] : [strings.get('ui.threats.lost_outside', { list: lost })]),
  ];
}

/** The log's line for `RaidShutOut`, `OutdoorWrecked` or `YardLost`; null for one with nothing to say. */
export function wreckSaid(strings: Strings, registry: Registry, readers: ReaderSet, event: Readonly<Record<string, unknown>>): Said | null {
  const say = (key: string, params: Record<string, string | number> = {}): Said => ({ key, text: strings.get(key, params) });
  if (event['type'] === 'RaidShutOut') {
    const key = event['nothing'] === true ? 'announce.raid_shut_out_nothing' : 'announce.raid_shut_out';
    const why = uselessLines(strings, registry, readers, (event['why'] as readonly UselessBreaker[] | undefined) ?? []);
    return say(key, { why: why.map((line) => `${line} `).join('') });
  }
  if (event['type'] === 'YardLost') {
    const list = lostText(strings, registry, event as unknown as WreckState['lost']);
    return list === '' ? null : say('announce.yard_lost', { list });
  }
  const how = String(event['how']);
  // 18 § Great beasts: a beast's fire and what it breaks are not the goblins'.
  const beast = readers.entities.get(Number(event['partyId']), C.Party)?.beast?.species;
  const line = beast !== undefined && (how === 'alight' || how === 'broken') ? `announce.wrecked.beast_${how}` : `announce.wrecked.${how}`;
  const who = beast === undefined ? {} : { species: beastName(registry, beast) };
  if (how === 'torn_down') return say('announce.wrecked.torn_down');
  if (event['what'] !== 'building') return say(line, { ...who, place: nearestPlace({ readers, registry, strings }, event['tile'] as number, 0) ?? strings.get('ui.threats.lost.field') });
  // The building may be gone when the line is made: the event says what it was.
  const type = String(event['buildingType']);
  const name = capitalize(registry.table<{ id: string; name: string }>('buildings').byId(type)?.name ?? type.replace(/_/g, ' '));
  const n = Number(event['number'] ?? 0);
  return say(line, { ...who, place: n > 0 ? `${name} #${n}` : name });
}
