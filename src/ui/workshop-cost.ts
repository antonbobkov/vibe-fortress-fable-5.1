/**
 * What a workshop takes to build once it is worked out, and what of it the hall lacks (12 § Studies, T-1662). A forge
 * wants an anvil, an anvil is made only at a forge, and one people alone brings one, once a year: the study says so
 * before its trials are paid for, not after.
 */

import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { Civ } from '@core/types';
import type { BuildingRow, BuildingsReader } from '@systems/buildings';
import { TRADE_CIVS } from '@systems/trade/schedule';
import { everBrings } from '@systems/trade/goods';
import type { TradeReader } from '@systems/trade/reader';
import type { ItemsReader } from '@systems/items';
import type { RecipeRow, StudyRow, WorkshopsReader } from '@systems/workshops';
import { alternativesName, capitalize, inputUnits, listText, matchName, withArticle } from './messages';
import type { Strings } from './strings';

interface CostEnv { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }

/** A thing the hall lacks and cannot make: only `civ` brings it. */
export interface OnlyTraded {
  /** The input's match ("anvil"). */
  readonly match: string;
  readonly civ: Civ;
  /** It is among the requests of that people. */
  readonly asked: boolean;
  /** Their caravan is here with one. */
  readonly here: boolean;
}

function rowOf(env: CostEnv, workshop: string): BuildingRow | undefined {
  return env.registry.table<BuildingRow>('buildings').byId(workshop);
}

/** The inputs of a workshop that are short in stock. */
function shortOf(env: CostEnv, workshop: string): { readonly match: string; readonly count: number }[] {
  return (rowOf(env, workshop)?.inputs ?? []).flatMap((input) => {
    const count = input.count === 'tiles' ? 1 : input.count;
    return inputUnits(env.readers, env.registry, input.match) >= count ? [] : [{ match: input.match, count }];
  });
}

/**
 * The input of a workshop that the hall lacks and could make only at a workshop that itself wants one, none of which
 * stands, when a single people brings it; null for none.
 */
export function onlyTraded(env: CostEnv, workshop: string): OnlyTraded | null {
  const { readers, registry } = env;
  if (!readers.has('14') || !readers.has('20')) return null;
  const buildings = readers.of<BuildingsReader>('14');
  const trade = readers.of<TradeReader>('20');
  const items = registry.table<{ id: string }>('items');
  const recipes = registry.table<RecipeRow>('recipes');
  for (const { match } of shortOf(env, workshop)) {
    const types = new Set(buildings.inputTypes(match).map((type) => items.byIndex(type)?.id));
    const makers = recipes.ids().map((id) => recipes.byId(id)).filter((r) => r?.outputs.some((out) => types.has(out.item)) === true).map((r) => r?.workshop ?? '');
    const circular = makers.length > 0 && makers.every((maker) => rowOf(env, maker)?.inputs.some((input) => input.match === match) === true
      && !buildings.byType(maker).some((id) => buildings.get(id)?.state === 'built'));
    if (!circular) continue;
    const bring = TRADE_CIVS.filter((civ) => Array.from(types).some((type) => type !== undefined && everBrings(registry, civ, trade.reputation(civ), type)));
    const civ = bring[0];
    if (civ === undefined || bring.length > 1) continue;
    const held = readers.has('13') && trade.activeCaravan()?.civ === civ
      && trade.merchantItems().some((id) => types.has(items.byIndex(readers.of<ItemsReader>('13').get(id)?.type ?? -1)?.id));
    return { match, civ, asked: trade.requests(civ).some((r) => types.has(r.itemType)), here: held };
  }
  return null;
}

/** "an anvil", "3 blocks", "2 stones or blocks". */
function piece(env: CostEnv, match: string, count: number): string {
  return count === 1 ? withArticle(env.strings, alternativesName(env.registry, match, 1, env.strings)) : `${count} ${matchName(env.registry, match, count, env.strings)}`;
}

/** "Only the Mountainhome brings one, in spring: [c] asks for it.", or that it is asked for, or here now. */
export function tradedText(env: CostEnv, only: OnlyTraded): string {
  const key = only.here ? 'ui.study.only_here' : only.asked ? 'ui.study.only_asked' : 'ui.study.only';
  return env.strings.get(key, { civ: env.strings.get(`ui.civ.name.${only.civ}`), season: env.readers.of<TradeReader>('20').schedule()[only.civ] ?? '' });
}

/**
 * Of the inputs the hall is short of, those it can make nowhere before a study is done, with the study: "A chest needs
 * research first: Fittings at the carpenter's workshop."; '' for none. Of several studies it names one whose workshop
 * stands, else one whose workshop is known, else the first.
 */
function researchFirst(env: CostEnv, workshop: string): string {
  const { readers, registry, strings } = env;
  if (!readers.has('12') || !readers.has('14') || !registry.hasTable('studies') || !readers.of<WorkshopsReader>('12').studying()) return '';
  const workshops = readers.of<WorkshopsReader>('12');
  const buildings = readers.of<BuildingsReader>('14');
  const items = registry.table<{ id: string }>('items');
  const recipes = registry.table<RecipeRow>('recipes');
  const studies = registry.table<StudyRow>('studies');
  const stands = (type: string): boolean => buildings.byType(type).some((id) => buildings.get(id)?.state === 'built');
  return shortOf(env, workshop).map(({ match }) => {
    const types = buildings.inputTypes(match).flatMap((type) => items.byIndex(type)?.id ?? []);
    const makers = recipes.ids().map((id) => recipes.byId(id)).filter((r): r is RecipeRow => r?.outputs.some((out) => types.includes(out.item)) === true);
    if (makers.some((r) => workshops.knowsWorkshop(r.workshop) && workshops.knowsRecipe(r.id))) return '';
    const first = studies.ids().map((id) => studies.byId(id)).filter((study): study is StudyRow => study !== undefined
      && makers.some((r) => (workshops.knowsWorkshop(r.workshop) ? study.recipes?.includes(r.id) === true : study.workshop === r.workshop)));
    const study = first.find((row) => stands(row.at)) ?? first.find((row) => workshops.knowsWorkshop(row.at)) ?? first[0];
    if (study === undefined) return '';
    return ` ${strings.get('ui.study.input_first', { item: capitalize(piece(env, match, 1)), study: study.name, workshop: (rowOf(env, study.at)?.name ?? study.at).toLowerCase() })}`;
  }).join('');
}

/** What a workshop is built of, and what of that the hall lacks: "A forge is built of an anvil and 3 blocks. The hall has no anvil. Only the Mountainhome …" */
export function buildCostText(env: CostEnv, workshop: string): string {
  const { strings } = env;
  const row = rowOf(env, workshop);
  if (row === undefined || row.inputs.length === 0) return '';
  const parts = row.inputs.map((input) => piece(env, input.match, input.count === 'tiles' ? 1 : input.count));
  const cost = capitalize(strings.get('ui.study.built_of', { workshop: withArticle(strings, row.name.toLowerCase()), inputs: listText(strings, parts, 'and') }));
  const only = onlyTraded(env, workshop);
  if (only !== null) return `${cost} ${strings.get('ui.study.lacks', { item: alternativesName(env.registry, only.match, 1, strings) })} ${tradedText(env, only)}`;
  const none = shortOf(env, workshop).filter(({ match }) => inputUnits(env.readers, env.registry, match) === 0).map(({ match, count }) => matchName(env.registry, match, count, strings));
  return none.length === 0 ? cost : `${cost} ${strings.get('ui.study.lacks', { item: listText(strings, none, 'or') })}${researchFirst(env, workshop)}`;
}

/** The end of a finished study's line: "The hall can now build one.", or what it wants first, and what that wants researched. */
export function canBuildText(env: CostEnv, workshop: string): string {
  const missing = shortOf(env, workshop);
  if (missing.length === 0) return env.strings.get('ui.study.can_build');
  const only = onlyTraded(env, workshop);
  const text = env.strings.get('ui.study.can_build_with', { items: listText(env.strings, missing.map(({ match, count }) => piece(env, match, count)), 'and') });
  return only === null ? `${text}${researchFirst(env, workshop)}` : `${text} ${tradedText(env, only)}`;
}
