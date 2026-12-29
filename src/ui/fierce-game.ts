/**
 * Who hunts what fights back (09 § Hunting; `panels.md` § Animals, the Wild tab, and § Jobs): the Hunt column's word, the
 * line under the Wild list for the chosen species, and why a hunt waits. Presentation only.
 */
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { AnimalsReader } from '@systems/animals';
import type { ForagingReader } from '@systems/foraging';
import type { JobsReader } from '@systems/jobs';
import { capitalize, listText, withArticle, type JobBlockText, type MessageEnv } from './messages';
import type { Strings } from './strings';

/** How many of those who go the line names. */
const NAMED = 3;

/** The Hunt column and Look's Hunted row: `no`, `yes`, or for a species that fights back who goes, `skilled` or `anybody`. */
export function huntWord(readers: ReaderSet, strings: Strings, species: number): string {
  const hunts = readers.of<ForagingReader>('09');
  if (!hunts.isHuntable(species)) return strings.get('ui.animals.hunt_off');
  return strings.get(hunts.huntSkill(species) === 0 ? 'ui.animals.hunt_on' : hunts.anybodyHunts(species) ? 'ui.animals.hunt_anybody' : 'ui.animals.hunt_skilled');
}

/** Those with Hunting on, the best shot first. */
function hunters(readers: ReaderSet): { readonly id: EntityId; readonly level: number }[] {
  const hunts = readers.of<ForagingReader>('09');
  if (!readers.has('11')) return [];
  return readers.of<JobsReader>('11').workersWithLabor('hunting').map((id) => ({ id, level: hunts.shooting(id) })).sort((a, b) => b.level - a.level || a.id - b.id);
}

const speciesName = (env: MessageEnv, species: number): string => env.readers.of<AnimalsReader>('08').def(species)?.name ?? '';

/** The line under the Wild list for a species that fights back; null for one that runs, which anybody hunts. */
export function fierceLine(env: MessageEnv, species: number): string | null {
  const { readers, strings: s } = env;
  if (!readers.has('09')) return null;
  const hunts = readers.of<ForagingReader>('09');
  const level = hunts.huntSkill(species);
  if (level === 0) return null;
  const beast = capitalize(withArticle(s, speciesName(env, species)));
  if (!hunts.isHuntable(species)) return s.get('ui.animals.fierce.off', { beast, level });
  if (hunts.anybodyHunts(species)) return s.get('ui.animals.fierce.anybody', { beast });
  const all = hunters(readers);
  const fit = all.filter((h) => h.level >= level);
  const names = fit.slice(0, NAMED).map((h) => readers.entities.get(h.id, C.Creature)?.name ?? '');
  if (fit.length > NAMED) names.push(s.get('ui.animals.fierce.more', { n: fit.length - NAMED }));
  const who = fit.length > 0 ? s.get('ui.animals.fierce.who', { names: listText(s, names, 'and') })
    : all.length > 0 ? s.get('ui.animals.fierce.nobody', { best: all[0]?.level ?? 0 }) : s.get('ui.animals.fierce.no_hunter');
  return `${s.get('ui.animals.fierce.skilled', { beast, level })} ${who}`;
}

/** Why a hunt blocked `no_hunter` waits (11 § Blocking and retry): nobody is up to the beast, or it is not alone. */
export function fierceBlock(env: MessageEnv, quarry: EntityId): JobBlockText {
  const { readers, strings: s } = env;
  const short = s.get('ui.jobs.reason.no_hunter');
  const species = readers.entities.get(quarry, C.Creature)?.species ?? 0;
  const hunts = readers.has('09') && readers.has('08') && species !== 0 ? readers.of<ForagingReader>('09') : null;
  if (hunts === null) return { short, long: s.get('ui.jobs.reason_long.no_hunter_any') };
  const name = speciesName(env, species);
  const level = hunts.huntSkill(species);
  const best = hunters(readers)[0]?.level ?? 0;
  const more = hunts.company(quarry);
  if (best >= level && more > 0) return { short: s.get('ui.jobs.reason.not_alone'), long: s.get('ui.jobs.reason_long.not_alone', { name, n: more }) };
  return { short, long: s.get('ui.jobs.reason_long.no_hunter', { beast: withArticle(s, name), level, best }) };
}
