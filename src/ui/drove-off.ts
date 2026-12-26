/**
 * 24 § Announcements and the log, Who drove them off: what the hall says at the end of a raid that one of its own beat:
 * a beast, a trap, or one dwarf alone. Null when it was the work of several, which is "We drove them off."
 */
import { dayIndexOf } from '@core/calendar';
import type { Registry } from '@core/registry';
import { speciesPlural } from './messages';
import type { Strings } from './strings';

export interface DroveWords {
  readonly thought: string;
  /** The one who did it alone and fell; absent: nobody, or a beast. */
  readonly fallen?: string;
}

interface Row { readonly id: string; readonly name: string; readonly plural?: string }

/** `by`: the fields of `RaidEnded` (18). The kinds' wordings go round by the day. */
export function droveWords(strings: Strings, registry: Registry, by: Readonly<Record<string, unknown>>, tick: number): DroveWords | null {
  const what = String(by['byWhat'] ?? '');
  const many = Number(by['byCount'] ?? 1) > 1;
  const fell = by['byFell'] === true;
  const say = (kind: string, params: Readonly<Record<string, string | number>>): string => {
    let n = 1;
    while (strings.has(`announce.drove.${kind}.${n + 1}`)) n += 1;
    return strings.get(`announce.drove.${kind}.${1 + (dayIndexOf(tick) % n)}`, params);
  };
  if (by['by'] === 'dwarf') {
    const name = String(by['byName'] ?? '');
    if (name === '') return null;
    return fell ? { thought: say('dwarf_fell', { n: by['bySex'] === 1 ? 2 : 1 }), fallen: name } : { thought: say('dwarf', { who: name.split(' ')[0] ?? name }) };
  }
  if (by['by'] === 'beast') {
    const row = registry.table<Row>('creatures').byId(what);
    if (many) return { thought: say('beasts', { who: row === undefined ? strings.get('announce.drove.animals') : speciesPlural(row) }) };
    return row === undefined ? null : { thought: say(fell ? 'beast_fell' : 'beast', { who: row.name.toLowerCase() }) };
  }
  if (by['by'] !== 'trap') return null;
  if (what === 'stone_fall_trap') return { thought: say(many ? 'stones' : 'stone', {}) };
  const row = registry.table<Row>('buildings').byId(what);
  return { thought: say('trap', { who: row === undefined ? strings.get('announce.drove.traps') : many ? `${row.name.toLowerCase()}s` : row.name.toLowerCase() }) };
}
