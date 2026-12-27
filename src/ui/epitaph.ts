/**
 * 24 § Inspection, Epitaphs: a remembered dwarf's one line, written from the facts 14 keeps of it
 * (14 § Burial, The remembered): "Orm Ashbrow. Mason. Aged 84. Slew 2 enemies. Killed by a wolf,
 * Year 3. Told the one about the cat." A fact that is not kept is left out.
 */
import { yearOf } from '@core/calendar';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import type { BuildingsReader, DeathFacts, Remembered } from '@systems/buildings';
import { killerWords } from './announcements';
import { deadWords, lastSentences } from './persons';
import type { Strings } from './strings';

/** How it died: by its cause's words, "Killed by a wolf" with a killer to name, and "Died" for a cause with none. */
function deathWords(strings: Strings, registry: Registry, facts: DeathFacts): string {
  const cause = facts.cause ?? '';
  if (cause === 'killed') {
    const creatures = registry.table('creatures');
    const species = facts.killerSpecies !== undefined && creatures.has(facts.killerSpecies) ? creatures.index(facts.killerSpecies) : undefined;
    const killer = killerWords(strings, registry, facts.killerName, species);
    // 16 § Kills and loot: a dwarf kills a dwarf of the hall by mistake alone.
    return killer === '' ? strings.get('ui.epitaph.died.wounds') : strings.get(facts.killerSpecies === 'dwarf' ? 'ui.epitaph.died.mistake' : 'ui.epitaph.died.killed', { killer });
  }
  const key = `ui.epitaph.died.${cause}`;
  return strings.has(key) ? strings.get(key) : strings.get('ui.epitaph.died.other');
}

const ownTail = (strings: Strings, entry: Remembered): string => { const key = `ui.epitaph.tail.${entry.facts?.trait ?? ''}`; return strings.has(key) ? strings.get(key) : ''; };

/** `last`: its last sentence, of `lastSentences` ('' for none); absent, the first for its trait. */
export function epitaph(strings: Strings, registry: Registry, entry: Remembered, readers?: ReaderSet, last = ownTail(strings, entry)): string {
  const facts = entry.facts;
  const out = [strings.get('ui.epitaph.name', { name: entry.name })];
  // A dwarf that died before its facts were kept: only when it was laid to rest.
  if (facts === undefined) return [...out, strings.get('ui.epitaph.rest', { year: yearOf(entry.tick) }), ...(last === '' ? [] : [last])].join(' ');
  // What it was in life: its best craft, and Thane; not what a squad calls it.
  const { craft, thane } = deadWords({ readers, registry }, entry.dwarfId, facts.profession);
  if (craft !== '' || thane) out.push(strings.get(craft === '' ? 'ui.epitaph.thane' : thane ? 'ui.epitaph.profession_thane' : 'ui.epitaph.profession', { profession: craft }));
  if (facts.age !== undefined && facts.age > 0) out.push(strings.get('ui.epitaph.age', { n: facts.age }));
  if (facts.kills !== undefined && facts.kills > 0) out.push(strings.get('ui.epitaph.kills', { n: facts.kills }));
  out.push(strings.get('ui.epitaph.death', { death: deathWords(strings, registry, facts), year: yearOf(facts.tick) }));
  if (last !== '') out.push(last);
  return out.join(' ');
}

/** The epitaph of the dwarf a coffin or a slab is for, or '' for one that remembers nobody. */
export function epitaphAt(readers: ReaderSet, registry: Registry, strings: Strings, buildingId: EntityId): string {
  if (!readers.has('14')) return '';
  const all = readers.of<BuildingsReader>('14').remembered();
  const entry = all.find((e) => e.buildingId === buildingId);
  return entry === undefined ? '' : epitaph(strings, registry, entry, readers, lastSentences({ readers, registry, strings }, all).get(entry.dwarfId) ?? '');
}
