/**
 * The placeholders of the habits' lines (08 § Habits and § Vermin, `announce.sentry`, `announce.animal_habit`,
 * `announce.herald_gathered`, `announce.vermin_seen`): `{animals}`, the kind as a plural ("gray geese"),
 * `{animals_cap}`, `{verb}` the kind's voice, `{place}`, `{who}` the strangers, `{target}` the dangerous
 * animal, `{thing}` what was eaten or taken, `{name}` a dwarf's, `{edge}`, `{from}` and `{to}` the sides of the map,
 * `{lay}` where a pilfered thing lay ("from Stockpile #2 (Food)", "left outdoors"), `{smell}` what draws a beast, `{about}` a herd's number by the ten, and `{barrels}`.
 */

import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import { numberWord } from './carvings';
import { capitalize, itemPlace, materialItemName, nearestPlace, speciesPlural, withArticle, type MessageEnv } from './messages';
import { sideWords } from './raid-lines';

/** How near a named place is for a sentry's line to name it; beyond, it says the side of the map. */
const SENTRY_PLACE_RADIUS = 6;
/** The units of food a barrel holds (13 § Containers in play). */
const BARREL_UNITS = 20;

interface CreatureName { readonly id: string; readonly name: string; readonly plural?: string }
interface ItemRowLike { readonly id: string; readonly name: string; readonly plural?: string; readonly category?: string }

export function habitParams(env: MessageEnv, e: Readonly<Record<string, unknown>>): Record<string, string | number> {
  const { registry, strings, readers } = env;
  const creatures = registry.table<CreatureName>('creatures');
  const nameOf = (id: unknown): string => creatures.byId(String(id))?.name ?? '';
  const out: Record<string, string | number> = {};
  const animals = speciesPlural(creatures.byId(String(e['species'])));
  out['animals'] = animals;
  out['animals_cap'] = capitalize(animals);
  const verb = `ui.sentry.verb.${String(e['species'])}`;
  out['verb'] = strings.get(strings.has(verb) ? verb : 'ui.sentry.verb.other');
  const edge = `ui.edge.side.${String(e['edge'])}`;
  if (strings.has(edge)) out['edge'] = strings.get(edge);
  for (const side of ['from', 'to']) if (strings.has(`ui.edge.${String(e[side])}`)) out[side] = strings.get(`ui.edge.${String(e[side])}`);
  if (typeof e['smell'] === 'string') out['smell'] = strings.get(`ui.habit.smell.${e['smell']}`);
  // A herd is counted by the ten, as anyone would who saw it go by.
  if (e['when'] === 'begun') out['about'] = strings.get(`ui.habit.about.${Math.min(4, Math.max(1, Math.round((Number(e['count']) || 0) / 10)))}`);
  if (e['act'] === 'near') {
    const squad = readers.entities.get(Number(e['squadId'] ?? 0) as EntityId, C.Squad)?.name ?? '';
    out['help'] = strings.get(`ui.habit.help.${squad === '' ? 'none' : String(e['help'])}`, { squad });
  }
  const tile = Number(e['tile'] ?? -1) as TileIndex;
  if (tile >= 0) {
    out['place'] = itemPlace(env, tile);
    out['near'] = nearestPlace(env, tile, SENTRY_PLACE_RADIUS) ?? strings.get('ui.sentry.side', { side: sideWords(strings, readers, tile) });
  }
  // What monkeys take is gone: one thing at a time, and where it lay.
  if (e['act'] === 'pilfer') {
    const place = out['place'] ?? strings.get('ui.place.halls');
    out['lay'] = place === strings.get('ui.place.open') ? strings.get('ui.habit.pilfer.open') : strings.get('ui.habit.pilfer.from', { place });
  }
  const seen = readers.entities.get(Number(e['targetId'] ?? 0) as EntityId, C.Creature);
  // One killed or gone since it was called at is named by the call.
  if (typeof e['target'] === 'string') out['target'] = withArticle(strings, nameOf(e['target']));
  else if (seen !== undefined) out['target'] = withArticle(strings, creatures.byIndex(seen.species)?.name ?? '');
  if (e['who'] !== undefined) {
    const civ = registry.table<{ id: string; name: string }>('civilizations').byId(String(e['civ'] ?? ''))?.name ?? '';
    out['who'] = strings.get(`ui.sentry.who.${String(e['who'])}`, { civ: capitalize(civ.replace(/^the /, '')) });
  }
  if (typeof e['of'] === 'string') {
    out['thing'] = typeof e['name'] === 'string' ? strings.get('ui.habit.body_of', { name: e['name'] })
      : strings.get(e['act'] === 'strip' ? 'ui.habit.dead' : 'ui.habit.carcass', { species: nameOf(e['of']) });
  } else if (typeof e['itemType'] === 'string') {
    const n = Number(e['count'] ?? 1);
    const row = registry.table<ItemRowLike>('items').byId(e['itemType']) ?? registry.table<ItemRowLike>('buildings').byId(e['itemType']) ?? { id: e['itemType'], name: e['itemType'] };
    const material = registry.table<{ id: string; name: string }>('materials').byId(String(e['material']))?.name ?? '';
    const words = materialItemName(material.toLowerCase(), { ...row, name: row.name.toLowerCase() }, n);
    // "bones", which has no other plural, takes no article.
    const many = row.plural === undefined && row.name.endsWith('s');
    out['thing'] = n === 1 ? (many ? words : withArticle(strings, words)) : `${n} ${words}`;
  }
  if (typeof e['there'] === 'number') out['there'] = numberWord(strings, e['there']);
  if (e['loose'] !== undefined) out['barrels'] = Math.max(1, Math.ceil((Number(e['loose']) || 0) / BARREL_UNITS));
  return out;
}
