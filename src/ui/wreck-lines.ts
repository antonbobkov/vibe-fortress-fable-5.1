/**
 * 18 § Siege breakers, Wrecking (T-1563): the words for a raid or a siege that finds no way in: why its
 * breakers are of no use here, what it wrecks outside, and what was lost.
 */

import { C, type Party, type UselessBreaker, type WreckState } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { BuildingsReader } from '@systems/buildings';
import { loiterEnds } from '@systems/threats/ai';
import { beastName } from './beast-lines';
import { capitalize, listText, nearestPlace, withArticle } from './messages';
import { faceWords } from './raid-lines';
import type { Strings } from './strings';

interface Said { readonly key: string; readonly text: string }

/** "Their ram cannot come down the stair to the south door (oak)." One sentence a breaker. */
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

/** 18 § Party AI, Freezing: how far round the party a door or a bridge is "the gate". */
const GATE_TILES = 12;

/** Whether a built thing of one of these tags stands within {@link GATE_TILES} of a tile, on its level or one off it. */
function near(readers: ReaderSet, tile: number, tags: readonly string[]): boolean {
  const map = readers.map;
  const at = map.unpack(tile);
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  return tags.some((tag) => buildings?.byTag(tag).some((id) => {
    const door = buildings.get(id);
    const p = door?.state === 'built' ? map.unpack(door.origin) : undefined;
    return p !== undefined && Math.abs(p.z - at.z) <= 1 && Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y)) <= GATE_TILES;
  }) === true);
}

/** "The goblins are freezing in the snow before the gate." */
function freezingText(strings: Strings, readers: ReaderSet, event: Readonly<Record<string, unknown>>): string {
  const gate = near(readers, event['tile'] as number, ['door', 'hatch', 'bridge']);
  const bandits = readers.entities.get(Number(event['partyId']), C.Party)?.purpose === 'bandits';
  return strings.get('announce.party_freezing', {
    who: strings.get(bandits ? 'announce.party_freezing.bandits' : 'announce.party_freezing.goblins'),
    ground: strings.get(event['snow'] === true ? 'announce.party_freezing.snow' : 'announce.party_freezing.cold'),
    where: strings.get(gate ? 'announce.party_freezing.gate' : 'announce.party_freezing.outside'),
  });
}

/** The Threats panel's line under a party that freezes as it waits, once it has been told of. */
export function frostLines(strings: Strings, party: Party): string[] {
  if (party.frost?.now !== true || party.frost.told !== true || party.state !== 'loiter') return [];
  return [strings.get(party.wreck?.shutOut !== undefined && party.wreck.nothing !== true ? 'ui.threats.freezing_wreck' : 'ui.threats.freezing')];
}

/** Whose wait the Threats panel tells the end of (T-1849): not a beast's or the dead's, which have their own. */
const WAITERS: ReadonlySet<Party['purpose']> = new Set(['raid', 'siege', 'bandits', 'ambush']);

/** The Threats panel's line under a party that stands and waits: it goes home by itself, and when at the latest. */
export function waitLines(strings: Strings, party: Party, tick: number): string[] {
  if (party.state !== 'loiter' || party.aim !== undefined || !WAITERS.has(party.purpose)) return [];
  const days = Math.max(1, Math.ceil((loiterEnds(party) - tick) / TICKS_PER_DAY));
  return [strings.get(days === 1 ? 'ui.threats.waits.last' : 'ui.threats.waits', { days })];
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

/** The log's line for `RaidShutOut`, `PartyFreezing`, `OutdoorWrecked` or `YardLost`; null for one with nothing to say. */
export function wreckSaid(strings: Strings, registry: Registry, readers: ReaderSet, event: Readonly<Record<string, unknown>>): Said | null {
  const say = (key: string, params: Record<string, string | number> = {}): Said => ({ key, text: strings.get(key, params) });
  if (event['type'] === 'RaidShutOut') {
    const key = event['nothing'] === true ? 'announce.raid_shut_out_nothing' : 'announce.raid_shut_out';
    const why = uselessLines(strings, registry, readers, (event['why'] as readonly UselessBreaker[] | undefined) ?? []);
    return say(key, { why: why.map((line) => ` ${line}`).join('') });
  }
  // 18 § Wrecking, Said through the door (T-1749).
  if (event['type'] === 'SiegeTalk') {
    const name = readers.entities.get(Number(event['id']), C.Creature)?.name ?? '';
    if (event['how'] === 'hearth' && name === '') return null;
    const from = strings.get(near(readers, event['tile'] as number, ['door', 'hatch']) ? 'announce.siege_talk.through' : 'announce.siege_talk.outside');
    return say(`announce.siege_talk.${String(event['how'])}.${String(event['line'])}`, { name, from, n: Number(event['count']) });
  }
  if (event['type'] === 'PartyFreezing') return { key: 'announce.party_freezing', text: freezingText(strings, readers, event) };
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
