/**
 * 18 § Party AI, Shut in (T-1751): the words for raiders shut in on their way home: what they do about it, what they
 * offer, and what comes of the hall's answer.
 */

import { C, type Party } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { pickTicksOf } from '@systems/buildings/breaking';
import { SHUT_IN_TRUCE_TICKS, SHUT_IN_WEAK_DAYS } from '@systems/threats/constants';
import { capitalize, listText, withArticle } from './messages';
import { faceWords, goodsWords } from './raid-lines';
import type { Strings } from './strings';

interface Said { readonly key: string; readonly text: string }

const ONE: ReadonlySet<string> = new Set(['bandits', 'thief']);

/** "5 raiders", "one bandit", "the thief". */
function whoWords(strings: Strings, purpose: string, n: number): string {
  const kind = ONE.has(purpose) ? purpose : 'raiders';
  return strings.get(`ui.shut_in.who.${kind}${n === 1 ? '.one' : ''}`, { n });
}

/** The log's line for `RaidersShutIn` or `RaidersOffer`. */
export function baySaid(strings: Strings, registry: Registry, readers: ReaderSet, event: Readonly<Record<string, unknown>>): Said {
  const n = Number(event['count'] ?? 0);
  const purpose = String(event['purpose']);
  const loot = Number(event['loot'] ?? 0);
  const arms = Number(event['arms'] ?? 0);
  const who = whoWords(strings, purpose, n);
  const kind = String(event['kind'] ?? '');
  const face = kind === '' ? strings.get('ui.breaker.face_door_unplaced') : faceWords(strings, registry, readers, Number(event['tile']), kind, String(event['material'] ?? ''));
  const say = (key: string, params: Record<string, string | number> = {}): Said => ({ key, text: capitalize(strings.get(key, { who, are: strings.get(n === 1 ? 'ui.shut_in.is' : 'ui.shut_in.are'), face, n, ...params })) });
  if (event['type'] === 'RaidersOffer') {
    const species = registry.table<{ id: string; name: string }>('creatures').byIndex(readers.entities.get(Number(event['id']) as EntityId, C.Creature)?.species ?? -1)?.name.toLowerCase() ?? '';
    return say(loot > 0 ? 'announce.raiders_offer' : 'announce.raiders_offer.bare', { a_species: withArticle(strings, species) });
  }
  const what = String(event['what']);
  if (what === 'work') return say(`announce.shut_in.work.${String(event['by'])}`);
  if (what === 'cornered') return say(loot > 0 ? 'announce.shut_in.cornered_loot' : 'announce.shut_in.cornered', { loot: goodsWords(strings, loot) });
  if (what === 'paid') {
    const down = [...(loot > 0 ? [strings.get('ui.shut_in.ours', { loot: goodsWords(strings, loot) })] : []), ...(arms > 0 ? [strings.get('ui.shut_in.arms', { n: arms })] : [])];
    return down.length === 0 ? say('announce.shut_in.paid_nothing') : say('announce.shut_in.paid', { list: listText(strings, down, 'and') });
  }
  if (what === 'fed') return say('announce.shut_in.fed', { n: loot });
  return say(`announce.shut_in.${what}`);
}

export interface BayView {
  readonly lines: readonly string[];
  /** What they stand at. */
  readonly tile: TileIndex;
  /** The offer stands: what the hall can say to it now. */
  readonly answers: readonly ('yes' | 'no')[];
}

/** The Threats panel's lines under a party that is shut in; null for any other. */
export function bayView(strings: Strings, registry: Registry, readers: ReaderSet, party: Party): BayView | null {
  const S = party.shutIn;
  if (S?.face === undefined || S.who.length === 0) return null;
  const tick = readers.calendar.tick;
  const material = registry.table<{ id: string }>('materials').byIndex(readers.entities.get(S.face.id, C.Building)?.material ?? -1)?.id ?? '';
  const face = faceWords(strings, registry, readers, S.face.tile, S.face.kind, material);
  const days = Math.floor((tick - S.since) / TICKS_PER_DAY);
  const lines: string[] = [];
  const word = S.truce;
  if (S.work !== undefined) {
    const b = readers.entities.get(S.face.id, C.Building);
    const done = S.work.role === 'picklock' ? { done: S.work.done, need: b === undefined ? 1 : Math.max(1, pickTicksOf(b, registry)) }
      : readers.has('14') ? readers.of<BuildingsReader>('14').breakProgress(S.face.id) : null;
    lines.push(strings.get(`ui.shut_in.work.${S.work.role}`, { face, percent: done === null ? 0 : Math.min(99, Math.floor((done.done * 100) / done.need)) }));
  } else if (S.rush !== undefined) lines.push(strings.get('ui.shut_in.rush', { face }));
  else lines.push(strings.get(days > 0 ? 'ui.shut_in.days' : 'ui.shut_in.now', { face, n: days, who: capitalize(whoWords(strings, party.purpose, S.who.length)) }));
  if (days >= SHUT_IN_WEAK_DAYS) lines.push(strings.get('ui.shut_in.weak'));
  if (word !== undefined) {
    lines.push(strings.get('ui.shut_in.said_yes', { face, n: Math.max(1, Math.ceil((word + SHUT_IN_TRUCE_TICKS - tick) / TICKS_PER_HOUR)) }));
    return { lines, tile: S.face.tile, answers: ['no'] };
  }
  const stands = S.offer !== undefined && S.rush === undefined && (S.word === undefined || tick - S.word < SHUT_IN_TRUCE_TICKS);
  if (stands) lines.push(strings.get(party.loot.length > 0 ? 'ui.shut_in.offer' : 'ui.shut_in.offer_bare'), strings.get(S.offer === 'no' ? 'ui.shut_in.said_no' : 'ui.shut_in.no_answer'));
  return { lines, tile: S.face.tile, answers: !stands ? [] : S.offer === 'no' ? ['yes'] : ['yes', 'no'] };
}

/** What a party shut in, or let go, is about; null for any other. */
export function bayDoing(strings: Strings, party: Party): string | null {
  const S = party.shutIn;
  if (S === undefined) return null;
  if (S.who.length === 0) return S.paid === true && S.truce !== undefined ? strings.get('ui.shut_in.doing.let_go') : null;
  return strings.get(S.truce !== undefined ? 'ui.shut_in.doing.truce' : S.work !== undefined || S.rush !== undefined ? 'ui.shut_in.doing.breakout' : 'ui.shut_in.doing.cornered');
}
