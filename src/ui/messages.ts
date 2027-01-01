/**
 * What the player reads when something cannot be done (`docs/archive/ui-fixes/README.md` D-U4,
 * the UI audit § 4): every refusal and every block names the thing and why.
 *
 * - Command rejections: `command-catalog.md` § Rejection reasons gives each reason a
 *   `reject.<reason>` line; where the command tells more (which building, which kind of thing went
 *   missing) a more specific line is chosen: `ui.reject.<reason>.<CommandType>` for a reason whose
 *   cause depends on the command, `ui.reject.not_found.<subject>` for a thing that is gone, and the
 *   building's own placement rule for `bad_placement` ("Door needs walls on two opposite sides: hang it in a passage one tile wide").
 * - Job and workshop blocks: `11` § Player-facing behavior ("the jobs panel names the reason"),
 *   `12` § Operation 3 ("waiting for <input>"): the missing item and count, and the workshop that
 *   makes it when the recipes name one to three.
 * - Building and zone names: content names with the per-type number fixed when the thing was made
 *   ("Carpenter's workshop #1", 14 § Names and numbers), never an entity id.
 *
 * Presentation only: every function reads, none writes.
 */

import { C, ItemFlag, type Item, type StockpileFilter, type WorkOrder } from '@core/components';
import { Designation, FLUID_TYPE_BIT, TileFlag, TileKind } from '@core/map3d';
import { liesAsleep } from '@core/movement';
import type { Command } from '@core/commands';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { pluralName } from '@core/plural';
import type { EntityId, TileIndex } from '@core/types';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, SKILL_MAX_LEVEL, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { BuildGhost, BuildingsReader } from '@systems/buildings';
import type { StudyRow, WorkshopsReader } from '@systems/workshops';
import { MAGMA_POWER_LEVEL } from '@systems/workshops/constants';
import { MINING_STONE_DROP_PERMILLE } from '@systems/terrain/constants';
import { brewByMaterial, cheapestMaterials, CLOTH_KEPT, FOOD_KEPT, KEPT_FOR_IDEA, KEPT_FOR_NAME, leaveNamed, qualityForRoll, recipeInputFilter, TRIAL_PREFIX, type RecipeRow as WorkshopRecipe } from '@systems/workshops';
import type { ItemFilter } from '@systems/items/search';
import { keptDressings } from '@systems/health/supplies';
import { type ItemsReader, leaveByName, leftByName, type RotOutlook, STOCKPILE_PRESETS } from '@systems/items';
import type { TradeReader } from '@systems/trade';
import type { JobsReader } from '@systems/jobs';
import type { DwarvesReader } from '@systems/dwarves';
import type { CombatReader } from '@systems/combat';
import { siteSummary, type LocalMapSpec } from '@systems/embark';
import type { TerrainReader } from '@systems/terrain';
import type { HealthReader } from '@systems/health';
import type { MagicReader } from '@systems/magic';
import { withSuffix } from '@content/generate';
import type { Strings } from './strings';
import type { Binding } from './keymap';
import { figure } from './panels/context';
import { actionText, contextTitle } from './panels/help';
import { foodFor } from './larder-days';
import { deathWaitWords } from './death-places';
import { theBeasts } from './keep-out';
import { fierceBlock } from './fierce-game';
import type { ThreatsReader } from '@systems/threats';
import { oreName, oreToMark, unknownOre } from './known-ore';
import { otherBedsFor } from './other-beds';
import { bridgeBlocking, joinedToHall } from './bridge-landing';
import { type Barrier, barriersTo } from './no-way';
import { BUILD_MAGMA_NAMED } from './constants';
import { canMakeOf } from './order-materials';
import { unheld, wordsOf, wrapHang } from './widgets/label';

/** Parts in a line: "a, b and c" (`ui.list.and`) or "a, b or c" (`ui.list.or`); one part alone, '' for none. */
export function listText(strings: Strings, parts: readonly string[], conjunction: 'and' | 'or'): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return strings.get(`ui.list.${conjunction}`, { rest: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] as string });
}

/** Every part joined by the conjunction alone: "a or b or c" (`ui.list.or` with each part as the last). */
export function chainText(strings: Strings, parts: readonly string[], conjunction: 'and' | 'or'): string {
  return parts.reduce((rest, last, i) => (i === 0 ? last : strings.get(`ui.list.${conjunction}`, { rest, last })), '');
}

/** A lower-case noun with its indefinite article: "an ember newt" (`ui.article.an`, before a vowel), "a boar" (`ui.article.a`); "the Hollow Maw" has its own. */
export function withArticle(strings: Strings, noun: string): string {
  if (/^the /i.test(noun)) return noun;
  return strings.get(/^[aeiou]/i.test(noun) ? 'ui.article.an' : 'ui.article.a', { noun });
}

/**
 * 12 § Studies: the workshop type a workshop type is worked out at, lower case ("mason's workshop"), or
 * '' for one no study opens. A magma variant goes by its base.
 */
export function studyHostName(registry: Registry, workshopType: string): string {
  if (!registry.hasTable('studies')) return '';
  const buildings = registry.table<{ id: string; name: string; magmaVariantOf?: string }>('buildings');
  const base = buildings.byId(workshopType)?.magmaVariantOf ?? workshopType;
  const studies = registry.table<{ id: string; at: string; workshop?: string }>('studies');
  const study = studies.ids().map((id) => studies.byId(id)).find((row) => row?.workshop === base);
  return study === undefined ? '' : (buildings.byId(study.at)?.name ?? study.at.replace(/_/g, ' ')).toLowerCase();
}

/** What the message helpers read. A {@link PanelContext} is one. */
export interface MessageEnv {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
}

interface NamedRow {
  readonly id: string;
  readonly name: string;
  readonly plural?: string;
  readonly tags?: readonly string[];
}

interface RecipeRow {
  readonly id: string;
  readonly workshop: string;
  readonly outputs: readonly { readonly item: string; readonly material: object }[];
}

/** Settings failures use the same action and context wording as Help. */
export function bindingConflict(strings: Strings, binding: Binding): string {
  return strings.get('ui.settings.binding_conflict', { context: contextTitle(binding.context, strings), action: actionText(binding, strings) });
}

export function invalidBindingModifiers(strings: Strings): string {
  return strings.get('ui.settings.binding_modifiers');
}

/** A fixed key (`ui-keymap-and-screens.md` § Fixed keys) refuses a rebinding by name. */
export function fixedBinding(strings: Strings, key: string): string {
  return strings.get('ui.settings.binding_fixed', { key });
}

/** A browser shortcut a page cannot keep (`Ctrl+W`, `Ctrl+Tab`) refuses a rebinding by name. */
export function browserBinding(strings: Strings, key: string): string {
  return strings.get('ui.settings.binding_browser', { key });
}

/** One binding back to its default: the Help wording and the key it has again. */
export function bindingReset(strings: Strings, binding: Binding, key: string): string {
  return strings.get('ui.settings.binding_reset', { action: actionText(binding, strings), key });
}

/** Words into at most `maxLines` lines of `width` cells; the last line keeps what is left. */
export function wrapText(text: string, width: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of wordsOf(text)) {
    if (line !== '' && Array.from(line).length + 1 + Array.from(word).length > width && lines.length < maxLines - 1) {
      lines.push(line);
      line = word;
    } else line = line === '' ? word : `${line} ${word}`;
  }
  if (line !== '') lines.push(line);
  return lines.map(unheld);
}

export { wrapHang };

/** A line as it wraps: a count in brackets stays with the word before it ("plant (0)", "stocked (12)"). */
export function keepCounts(text: string): string {
  return text.replace(/ \((\d)/g, ' ($1');
}

/** "carpenter's workshop" → "Carpenter's workshop". */
/**
 * What frees one of these soldiers for work, as an order in small letters (16 § Squads): every squad is on duty
 * while the alert stands, whatever its mode; at Calm its mode keeps it there, or the kill it was sent on.
 */
export function freesSoldier(env: MessageEnv, ids: readonly EntityId[]): string {
  const combat = env.readers.of<CombatReader>('16');
  const off = ids.some((id) => combat.squadOf(id)?.mode === 'off');
  const how = combat.alert() !== 'calm' ? (off ? 'calm' : 'calm_off') : ids.some((id) => (combat.squadOf(id)?.mode ?? 'off') !== 'off') ? 'off' : 'kill';
  return env.strings.get(`ui.frees_soldier.${how}.${ids.length === 1 ? 'one' : 'many'}`);
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function buildingsOf(readers: ReaderSet): BuildingsReader | null {
  return readers.has('14') ? readers.of<BuildingsReader>('14') : null;
}

/**
 * A building's number among the buildings of its type, fixed when it was placed (14 § Names and
 * numbers); 0 for none. A reader that keeps no number (a test's stand-in) gives its place by id.
 */
export function buildingNumber(b: BuildingsReader, id: EntityId): number {
  const view = b.get(id);
  if (view === undefined) return 0;
  return view.number !== undefined && view.number > 0 ? view.number : b.byType(view.typeId).indexOf(id) + 1;
}

/**
 * A zone's number among the zones of its type, fixed when it was made (14 § Names and numbers); 0
 * for none. A reader that keeps no number (a test's stand-in) gives its place by id.
 */
export function zoneNumber(b: BuildingsReader, id: EntityId): number {
  const zone = b.zone(id);
  if (zone === undefined) return 0;
  return zone.number !== undefined && zone.number > 0 ? zone.number : b.zonesOfType(zone.type).indexOf(id) + 1;
}

/** Zones of one type in their number order, the order the player made them in ("Tomb #1" first). */
export function zonesByNumber(b: BuildingsReader, ids: readonly EntityId[]): EntityId[] {
  return ids.map((id) => [id, zoneNumber(b, id)] as const).sort((x, y) => x[1] - y[1] || x[0] - y[0]).map(([id]) => id);
}

/**
 * A building as the player knows it: its type's content name and its number among the buildings
 * of that type ("Carpenter's workshop #1", "Trade depot #2").
 */
export function buildingName(env: Omit<MessageEnv, 'strings'>, id: EntityId): string {
  const b = buildingsOf(env.readers);
  const view = b?.get(id);
  if (b === null || view === undefined) return '';
  const row = env.registry.table<NamedRow>('buildings').byId(view.typeId);
  // 13 § Artifacts: a piece with a name of its own goes by it: "Stormseat, chair".
  const piece = view.itemId === 0 ? undefined : env.readers.entities.get(view.itemId, C.Item);
  if (piece?.art !== undefined && piece.name !== undefined) return `${piece.name}, ${row?.name ?? view.typeId.replace(/_/g, ' ')}`;
  const name = capitalize(row?.name ?? view.typeId.replace(/_/g, ' '));
  const n = buildingNumber(b, id);
  return n > 0 ? `${name} #${n}` : name;
}

/** A zone as the player knows it: its type and its number among zones of that type ("Stockpile #2"). */
export function zoneName(env: Omit<MessageEnv, 'registry'>, zoneId: EntityId): string {
  const b = buildingsOf(env.readers);
  const zone = b?.zone(zoneId);
  if (b === null || zone === undefined) return '';
  const key = `ui.zone.type.${zone.type}`;
  const name = env.strings.has(key) ? env.strings.get(key) : capitalize(zone.type.replace(/_/g, ' '));
  return `${name} #${zoneNumber(b, zoneId)}`;
}

/**
 * The presets a stockpile's Preset list offers, in its order (`panels.md` § Zones): every preset of
 * 13 but `hospital`, the supplies filter a hospital zone is made with, which the player never picks.
 */
export const STOCKPILE_PRESET_ORDER: readonly string[] = Object.keys(STOCKPILE_PRESETS).filter((id) => id !== 'hospital');

/** The category/rot preset name used by both the editor and stockpile announcements: one of {@link STOCKPILE_PRESET_ORDER}. */
export function stockpilePreset(filter: StockpileFilter): string | null {
  const have = [...filter.categories].sort();
  for (const name of STOCKPILE_PRESET_ORDER) {
    const preset = (STOCKPILE_PRESETS as Readonly<Record<string, { readonly categories: readonly string[]; readonly allowRot: boolean } | undefined>>)[name];
    if (preset === undefined) continue;
    const cats = [...preset.categories].sort();
    if (cats.length === have.length && cats.every((c, k) => have[k] === c) && preset.allowRot === filter.allowRot) return name;
  }
  return null;
}

/**
 * The preset as the editor and the announcements name it: the preset the filter equals, "Nothing"
 * for an empty filter (a new stockpile takes nothing, 13 § Stockpiles), otherwise "Custom".
 */
export function stockpilePresetName(strings: Strings, filter: StockpileFilter): string {
  const preset = stockpilePreset(filter);
  if (preset !== null) return strings.get(`ui.stockpile.preset.${preset}`);
  return strings.get(filter.categories.length === 0 ? 'ui.stockpile.nothing' : 'ui.stockpile.custom');
}

/**
 * U-07 §4.4: identify a full stockpile by ordinal and the player's preset name. A zone that keeps
 * goods but is not a stockpile is named by its zone name alone: a compost heap's fixed filter and a
 * hospital's supplies name no preset the player chose; the name says what it is ("Hospital #1").
 */
export function stockpileName(env: Omit<MessageEnv, 'registry'>, zoneId: EntityId): string {
  const name = zoneName(env, zoneId);
  const f = env.readers.has('13') ? env.readers.of<ItemsReader>('13').stockpile(zoneId)?.filter : undefined;
  if (f === undefined || buildingsOf(env.readers)?.zone(zoneId)?.type !== 'stockpile') return name;
  return env.strings.get('ui.stockpile.name', { name, preset: stockpilePresetName(env.strings, f) });
}

/** The presentation-only reasons a zone editor action can do nothing. */
export function zoneEditorMessage(env: MessageEnv, reason: 'unavailable' | 'bounds' | 'quality' | 'no_bed' | 'pending_room' | 'no_zone' | 'link_source' | 'no_links'): string {
  return env.strings.get(`ui.zone.edit.${reason}`);
}

/** A civilization id as a name (`ui.civ.name.<civ>`: "hillfolk" → "Hillfolk"); an unknown one capitalised. */
export function civName(civ: string, strings: Strings): string {
  return strings.has(`ui.civ.name.${civ}`) ? strings.get(`ui.civ.name.${civ}`) : capitalize(civ);
}

/**
 * Why `[t] trade` cannot open a session (§4.2: "No caravan is at the depot (next: …)"), or null
 * when it can: no depot, a caravan still on its way, or none here and when each one comes.
 */
export function tradeBlocked(env: MessageEnv, depotId: EntityId): string | null {
  const s = env.strings;
  if (!depotId) return s.get('ui.status.no_depot');
  if (!env.readers.has('20')) return s.get('ui.status.no_caravan_soon');
  const trade = env.readers.of<TradeReader>('20');
  const active = trade.activeCaravan();
  if (active?.state === 'atDepot') return null;
  // 20 § The session: a trade may be asked for while the caravan walks to this depot; it is sent when it arrives.
  if (active !== null && (active.state === 'toDepot' || active.state === 'unload') && (active.depotId ?? depotId) === depotId && caravanUnreachable(env, depotId) === null) return null;
  // 20 § Movement: its stay is over and it packs or walks off; it takes no more trade this visit.
  if (active?.state === 'pack' || active?.state === 'leave') return s.get('ui.status.caravan_leaving', { civ: civName(active.civ, s) });
  // 20 § Movement steps 3 and 4: the way to its depot is shut, or the depot is gone, and it has found no other yet.
  if (active?.state === 'stranded') return s.get(buildingsOf(env.readers)?.get(active.depotId ?? 0) === undefined ? 'ui.status.caravan_depotless' : 'ui.status.caravan_shut_out', { civ: civName(active.civ, s) });
  if (active !== null) return caravanUnreachable(env, depotId) ?? s.get('ui.status.caravan_coming', { civ: civName(active.civ, s) });
  // 20 § Reputation effects: a people that stays away is told apart from those that come.
  const peoples = Object.entries(trade.schedule()).map(([civ, season]) => ({ civ: civName(civ, s), season, until: trade.awayUntil(civ as Parameters<TradeReader['awayUntil']>[0]) }));
  const when = peoples.filter((p) => p.until === 0).map(({ civ, season }) => s.get('ui.status.caravan_when', { civ, season }));
  const away = peoples.filter((p) => p.until !== 0).map(({ civ, until }) => ` ${s.get(until === Infinity ? 'ui.status.caravan_away_standing' : 'ui.status.caravan_away', { civ, year: until })}`);
  return `${when.length === 0 ? s.get('ui.status.no_caravan_soon') : s.get('ui.status.no_caravan', { when: when.join(', ') })}${away.join('')}`;
}

/**
 * 20 § Movement step 2: the waiting caravan's line when it cannot reach this depot from its edge
 * ("The Hillfolk caravan cannot reach Trade depot #1 from the west edge: …"), or null.
 */
export function caravanUnreachable(env: MessageEnv, depotId: EntityId): string | null {
  if (!env.readers.has('20')) return null;
  const trade = env.readers.of<TradeReader>('20');
  const active = trade.activeCaravan();
  const footprint = buildingsOf(env.readers)?.get(depotId)?.footprint;
  if (active?.state !== 'waiting' || footprint === undefined) return null;
  const reach = trade.caravanReach(footprint).find((r) => r.civ === active.civ);
  if (reach === undefined || reach.reaches) return null;
  return env.strings.get('announce.caravan_unreachable', {
    civ: civName(active.civ, env.strings), depot: buildingName(env, depotId), edge: env.strings.get(`ui.edge.${reach.edge}`),
  });
}

/**
 * 20 § Movement step 6: whether a fortress dwarf can reach `tiles` (a depot's footprint), on one of
 * them or beside it, by 22's walker labels (no path search). True when there is no dwarf standing
 * anywhere or no pathing to ask.
 */
export function dwarvesReach(env: MessageEnv, tiles: readonly TileIndex[]): boolean {
  const readers = env.readers;
  if (!readers.has('pathing') || !readers.has('10') || tiles.length === 0) return true;
  const map = readers.map;
  const pathing = readers.pathing;
  const labels = new Set<number>();
  for (const id of readers.of<DwarvesReader>('10').list()) {
    const p = readers.entities.get(id, C.Position);
    const label = p === undefined ? 0 : pathing.labelOf(map.index(p.x, p.y, p.z), 'walker');
    if (label !== 0) labels.add(label);
  }
  if (labels.size === 0) return true;
  for (const tile of tiles) {
    const { x: tx, y: ty, z: tz } = map.unpack(tile);
    for (let dz = -1; dz <= 1; dz += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dz !== 0 && (dx !== 0 || dy !== 0)) continue;
          const x = tx + dx; const y = ty + dy; const z = tz + dz;
          if (!map.inBounds(x, y, z)) continue;
          if (labels.has(pathing.labelOf(map.index(x, y, z), 'walker'))) return true;
        }
      }
    }
  }
  return false;
}

/**
 * The caravans that cannot reach `tiles` (a depot's footprint), by edge: "Hillfolk and Wildwood
 * caravans from the west edge", or '' when every caravan can (20 § Movement step 2).
 */
export function unreachableFrom(env: MessageEnv, tiles: readonly TileIndex[]): string {
  if (!env.readers.has('20') || tiles.length === 0) return '';
  const byEdge = new Map<string, string[]>();
  for (const r of env.readers.of<TradeReader>('20').caravanReach(tiles)) {
    if (r.reaches) continue;
    byEdge.set(r.edge, [...(byEdge.get(r.edge) ?? []), civName(r.civ, env.strings)]);
  }
  return Array.from(byEdge, ([edge, civs]) => env.strings.get('ui.depot.unreachable_from', {
    civs: listText(env.strings, civs, 'and'),
    edge: env.strings.get(`ui.edge.${edge}`),
  })).join('; ');
}

/**
 * An item type's name without a material, singular or plural ("door", "doors"; "load of soil" by
 * `items.md` § Names without a material). A match word that names no item type
 * (a recipe's tag match, `fuel`) is the tag's word ({@link tagWord}).
 */
/**
 * `items.md` § Plurals: more than one of an item is its name with an `s`, or `es` after a hissing end
 * (ch, sh, x, z: "hatches", "nest boxes") and `ies` for a `y` after a consonant ("rubies"); a name that already ends in `s` ("boots") is its own.
 */
export function itemPlural(name: string): string {
  if (name.endsWith('s')) return name;
  if (/[^aeiou]y$/.test(name)) return `${name.slice(0, -1)}ies`;
  return /(?:ch|sh|x|z)$/.test(name) ? `${name}es` : `${name}s`;
}

export function itemName(registry: Registry, strings: Strings, id: string, n = 1): string {
  const row = registry.table<NamedRow & { bare?: string; barePlural?: string }>('items').byId(id);
  if (row === undefined) return tagWord(strings, id);
  // items.md § Names without a material: "load of soil", where "load" alone says nothing.
  if (row.bare !== undefined) return n === 1 ? row.bare : row.barePlural ?? itemPlural(row.bare);
  return n === 1 ? row.name : row.plural ?? itemPlural(row.name);
}

/** Items whose material says nothing of what they are, by category: a bog body is no "bone bog body" (`items.md` § Refuse). */
const NAMED_BY_TYPE: readonly string[] = ['refuse/bog_body'];

/** The first words of an item type in a cured or salted form (`items.md` § Food). */
const CURED_WORDS: readonly string[] = ['cured', 'salted'];

/**
 * Whether an item type is named by its material alone (`items.md` § Food): raw food (category
 * `food/<kind>/raw`: raw meat, raw fish, plants) and drink, whose type names only say what the
 * material already does ("boar meat", "turnip", "ale").
 */
function namedByMaterial(category: string | undefined): boolean {
  if (category === undefined) return false;
  if (category === 'drink') return true;
  const parts = category.split('/');
  return parts.length === 3 && parts[0] === 'food' && parts[2] === 'raw';
}

/**
 * An item as the lists name it: the material, then the item type's name ("oak log", "3 iron bars"). A word is
 * never said twice: a material that ends with the type's name ("wool cloth" for cloth) is the whole name; a type
 * whose name starts or ends with the material's ("easy meal" of meal, "leather boots" of leather) is named by the
 * type alone; one whose last word is the material's too takes its first word before it ("raw wolverine hide"). Raw food and drink are named by the material alone, with no plural ("10 boar meat", "20 turnip",
 * "20 ale"), as the stocks panel names their stacks.
 */
export function materialItemName(material: string, type: { readonly name: string; readonly plural?: string | undefined; readonly category?: string | undefined }, n = 1): string {
  // A name that already ends in s ("boots") is its own plural when the table gives none.
  const typeName = n === 1 ? type.name : type.plural ?? itemPlural(type.name);
  if (type.category === 'refuse/rotten' && material !== '') return `${type.name.split(' ')[0]} ${material}`;
  if (material === '' || (type.category !== undefined && NAMED_BY_TYPE.includes(type.category))) return typeName;
  if (namedByMaterial(type.category)) return material;
  // "troll's heartstone" of troll heartstone.
  if (type.name.replace("'s ", ' ') === material) return typeName;
  const m = material.split(' ');
  const t = type.name.split(' ');
  // items.md § Food: an item of a cured or salted form names itself so: "cured boar meat", "cured trout", "salted boar hide".
  if (t.length > 1 && CURED_WORDS.includes(t[0] as string)) return `${t[0]} ${material}`;
  // A type of two words whose last is the material's too: "raw wolverine hide".
  if (m.length > 1 && t.length > 1 && m[m.length - 1] === t[t.length - 1] && t.slice(0, -1).every((word) => !m.includes(word))) return [...t.slice(0, -1), ...m.slice(0, -1), typeName.split(' ').pop()].join(' ');
  const ends = (long: readonly string[], short: readonly string[]): boolean => long.length >= short.length && long.slice(long.length - short.length).join(' ') === short.join(' ');
  if (m.length > t.length && ends(m, t)) return material;
  if (ends(t, m)) return typeName;
  // A type named by the material's plural is the material ("bones" of bone).
  if (t.length === 1 && t[0] === `${m[m.length - 1]}s`) return [...m.slice(0, -1), typeName].join(' ');
  for (let k = Math.min(m.length, t.length); k >= 1; k -= 1) {
    if (m.slice(m.length - k).join(' ') === t.slice(0, k).join(' ')) return [...m.slice(0, m.length - k), typeName].join(' ');
  }
  return `${material} ${typeName}`;
}

/** 13 § Artifacts: an artifact by its name and what it is: "Mirebrow, an iron mace". A pair has no article: "steel gauntlets". */
export function artifactWords(strings: Strings, name: string, type: { readonly name: string; readonly plural?: string | undefined; readonly category?: string | undefined } | undefined, material: string): string {
  const noun = type === undefined ? '' : materialItemName(material, type).toLowerCase();
  if (noun === '') return name;
  const plain = type?.plural === undefined && noun.endsWith('s') ? noun : withArticle(strings, noun);
  return strings.get('ui.item.named', { name, item: plain });
}

/** 13 § Aging in a cellar: the stage word an aged item puts before its material ("aged bellwine"), or ''. */
export function ageWord(strings: Strings, age: number | undefined): string {
  if (age === 2) return strings.get('ui.item.vintage');
  return age === 1 ? strings.get('ui.item.aged') : '';
}

/**
 * A reputation, or a change to it, as a player reads it: a whole number with its sign ("+2", "-20",
 * "+0"); the standing keeps its fraction inside (20 § Reputation effects).
 */
export function reputationFigure(rep: number): string {
  const n = Math.round(rep) || 0;
  return `${n >= 0 ? '+' : ''}${n}`;
}

/** An item's quality word, `ui.item.quality.<n>` ("fine"); '' for a quality with no row. */
export function qualityWord(strings: Strings, quality: number): string {
  const key = `ui.item.quality.${quality}`;
  return strings.has(key) ? strings.get(key) : '';
}

/** "fine table": a thing by its quality and name. One whose name says the quality already keeps its name: "fine meal". */
export function qualityNamed(strings: Strings, quality: number, name: string): string {
  const word = strings.get(`ui.item.quality.${quality}`);
  return name.toLowerCase().startsWith(`${word.toLowerCase()} `) ? name : strings.get('ui.item.quality_named', { quality: word, name });
}

/** A material name with the item's stage before it: "aged bellwine", "vintage cheese"; a young item's is unchanged. */
export function agedMaterial(strings: Strings, material: string, age: number | undefined): string {
  const word = ageWord(strings, age);
  return word === '' ? material : `${word} ${material}`;
}

/**
 * The stocks panel's note on an aged stack (24 § Panels): its stage and its years in the cellar,
 * "vintage, 2 years in the cellar". A stage is a year in an oak barrel or for a cheese, two in other wood.
 */
export function ageNote(strings: Strings, registry: Registry, item: { readonly type: number; readonly age?: number; readonly cellarDays?: number },
  container: { readonly material: number } | undefined): string {
  const age = item.age ?? 0;
  if (age === 0) return '';
  const cheese = registry.table<{ id: string }>('items').byIndex(item.type)?.id === 'cheese';
  const fine = container !== undefined && registry.table<{ id: string; tags?: readonly string[] }>('materials').byIndex(container.material)?.tags?.includes('fine_cask') === true;
  const span = cheese || fine ? DAYS_PER_YEAR : 2 * DAYS_PER_YEAR;
  const years = Math.floor((age * span + (item.cellarDays ?? 0)) / DAYS_PER_YEAR);
  return strings.get(years === 1 ? 'ui.item.age_note_one' : 'ui.item.age_note', { stage: ageWord(strings, age), n: years });
}

/**
 * 13 § Corpses: whose a corpse is, in words: the dwarf's name for a dwarf's, else its species' name
 * ("goblin warrior", "the Hollow Maw"); null for an item that is no corpse. A corpse is made in a
 * stand-in material (`skull_bone`), so neither this nor {@link corpseName} reads its material.
 */
export function corpseWhose(env: MessageEnv, id: EntityId): string | null {
  const corpse = env.readers.entities.get(id, C.Corpse);
  if (corpse === undefined) return null;
  if (corpse.dwarfName !== null && corpse.dwarfName !== '') return corpse.dwarfName;
  return env.registry.table<NamedRow>('creatures').byIndex(corpse.species)?.name ?? env.strings.get('ui.creature.unknown');
}

/**
 * 14 § Burial: the dead as the lines name them. One of a caravan's people never had a name in the hall
 * and bears its kind's ("dwarf"): it is called after where it came from.
 */
export function deadName(env: Pick<MessageEnv, 'registry' | 'strings'>, name: string): string {
  return name === env.registry.table<NamedRow>('creatures').byId('dwarf')?.name ? env.strings.get('ui.dead.of_caravan') : name;
}

/**
 * Whether the words for a creature are a proper name, which has a capital in it and takes no article: a
 * dwarf's, or a species' own ("the Hollow Maw"). A kind named after its people ("Hillfolk bandit") is a kind.
 */
export function isProperName(registry: Registry, words: string): boolean {
  if (words === words.toLowerCase()) return false;
  const creatures = registry.table<NamedRow>('creatures');
  return /^the /.test(words) || !creatures.ids().some((id) => creatures.byId(id)?.name === words);
}

/**
 * 13 § Corpses: a corpse's name, after whose it is: "goblin warrior corpse", "wolf corpse"; "corpse
 * of Ketil Ironvein" for a dwarf's, and so for a creature whose species' name is a proper name
 * ("corpse of the Hollow Maw"). Null for an item that is no corpse.
 */
export function corpseName(env: MessageEnv, id: EntityId): string | null {
  const whose = corpseWhose(env, id);
  if (whose === null) return null;
  const proper = isProperName(env.registry, whose);
  return env.strings.get(proper ? 'ui.item.corpse_of' : 'ui.item.corpse', { whose });
}

/** 14 § Burial, Remains: whose a named stranger's remains are; null for any other item. */
export function remainsWhose(env: MessageEnv, id: EntityId): string | null {
  const name = env.readers.has('13') ? env.readers.of<ItemsReader>('13').get(id)?.name : undefined;
  return name !== undefined && buildingsOf(env.readers)?.isRemains?.(id) === true ? name : null;
}

/**
 * An item with a name of its own as the lists write it, one of a kind and so without a count: remains
 * after whose they are ("the skull of Hrolf Notchbrow"), any other by its name first ("Grimsong,
 * deepsilver warhammer", `plain` being what it is called without one). Null for an item with no name.
 */
export function ownName(env: MessageEnv, id: EntityId, plain: string): string | null {
  if (!env.readers.has('13')) return null;
  const items = env.readers.of<ItemsReader>('13');
  const rec = items.get(id);
  if (rec?.name === undefined) return null;
  if (remainsWhose(env, id) !== null) return env.strings.get('ui.item.remains_of', { item: items.def(rec.type)?.name ?? '', name: rec.name });
  return env.strings.get('ui.item.named', { name: rec.name, item: plain });
}

/**
 * An item's name with its enchantment's suffix (`25` § Setting stones): a suffix that begins with
 * "of" follows the name ("iron axe of embers"), any other goes before it ("keen iron axe").
 */
export function enchantedName(readers: ReaderSet, itemId: EntityId, name: string): string {
  if (!readers.has('25')) return name;
  const enchant = readers.of<MagicReader>('25').enchantOf(itemId);
  return enchant === undefined ? name : withSuffix(name, enchant.suffix);
}

/** A building input or recipe match ("block|log") as words: "block or log". */
export function matchName(registry: Registry, match: string, n: number, strings: Strings): string {
  return chainText(strings, match.split('|').map((part) => itemName(registry, strings, part, n)), 'or');
}

/**
 * A building input with its alternatives as the build tool names it (`fortress-screen.md` § Build
 * tool): one item in the plural of `n` ("2 logs" names "logs"), several in the singular, every one
 * of them: "fiber, straw or reed".
 */
export function alternativesName(registry: Registry, match: string, n: number, strings: Strings): string {
  const parts = match.split('|');
  if (parts.length === 1) return itemName(registry, strings, parts[0] as string, n);
  return listText(strings, parts.map((part) => itemName(registry, strings, part, 1)), 'or');
}

/** A row of the `whims` table as the UI names it (`personality-and-thoughts.md` § Whims). */
interface WhimRowLike {
  readonly id: string;
  readonly kind: 'stock' | 'room' | 'tier' | 'engraved' | 'smoothed';
  readonly item?: string;
  readonly also?: string;
  readonly material?: string;
  readonly quality?: number;
  readonly zone?: string;
  readonly bedding?: string;
  readonly count: number;
  readonly text: string;
}

function whimRow(registry: Registry, whimId: string): WhimRowLike | undefined {
  return registry.hasTable('whims') ? registry.table<WhimRowLike>('whims').byId(whimId) : undefined;
}

/** `10` § The Thane's whim, A missed wish: what would bring back one of a quality: a better maker, or a caravan that sells one. '' for any other. */
export function whimBackText(registry: Registry, whimId: string, strings: Strings, readers: ReaderSet): string {
  if (whimRow(registry, whimId)?.quality === undefined) return '';
  const skill = whimSkill(registry, whimId, readers);
  return skill === null ? strings.get('announce.thane_whim_back.any') : strings.get('announce.thane_whim_back.maker', { maker: makerWord(registry, skill.maker) });
}

/** One who works a skill, by its profession: "mason". */
function makerWord(registry: Registry, skillId: string): string {
  const row = registry.table<{ id: string; name: string; profession?: string }>('skills').byId(skillId);
  return (row?.profession ?? row?.name ?? skillId).toLowerCase();
}

/** What Units' `[o]` would order for the Thane's wish, or has ordered. */
export interface WhimOrder {
  readonly dwarfId: EntityId;
  readonly dwarf: string;
  /** The maker's word: "mason". */
  readonly maker: string;
  readonly quality: number;
  readonly labor: string;
  readonly laborOn: boolean;
  /** The pieces still to order; empty when all are. */
  readonly pieces: readonly { readonly item: string; readonly recipeId: string; readonly workshopId: EntityId }[];
}

/**
 * `10` § The Thane's whim, The order: for a wish of a quality and of a thing by name, not met, the
 * best craftsman of the fortress in the skill the wish's line names, and each piece that is neither in
 * place nor in stock with the recipe and the built workshop that make it. Null when there is nothing
 * to order: no such wish, no such dwarf, no workshop of the kind.
 */
export function whimOrder(registry: Registry, whimId: string, readers: ReaderSet): WhimOrder | null {
  const row = whimRow(registry, whimId);
  const skill = whimSkill(registry, whimId, readers);
  if (row?.quality === undefined || skill === null || !readers.has('10') || !readers.has('12') || !readers.has('14')) return null;
  const quality = row.quality;
  const dwarves = readers.of<Pick<DwarvesReader, 'list' | 'skill'>>('10');
  const dwarfId = dwarves.list().reduce((best, id) => (best === 0 || dwarves.skill(id, skill.maker) > dwarves.skill(best, skill.maker) ? id : best), 0 as EntityId);
  const dwarf = readers.entities.get(dwarfId, C.Creature)?.name;
  if (dwarfId === 0 || dwarf === undefined) return null;
  const orders = readers.of<WorkshopsReader>('12');
  const b14 = readers.of<BuildingsReader>('14');
  const items = registry.table('items');
  const pieces: WhimOrder['pieces'][number][] = [];
  let ordered = 0;
  for (const item of [row.item, row.also]) {
    if (item === undefined || !items.has(item) || (row.kind === 'room' && (whimInPlace(whimId, item, readers) || whimPlanned(registry, whimId, item, readers)))) continue;
    if (readers.has('13') && readers.of<ItemsReader>('13').countAvailable({ type: items.index(item), minQuality: quality }) > 0) continue;
    const makes = (recipe: WorkshopRecipe | undefined): boolean => recipe?.outputs.some((o) => o.item === item) === true;
    if (orders.allOrders().some(({ order }) => order.forWish !== undefined && makes(orders.recipe(order.recipe)))) { ordered += 1; continue; }
    const places = registry.table<{ id: string }>('recipes').ids().map((id) => orders.recipe(id))
      .filter((r): r is WorkshopRecipe => r !== undefined && r.quality && r.skill === skill.maker && makes(r) && orders.knowsRecipe(r.id))
      .flatMap((r) => b14.types().filter((t) => t.id === r.workshop || (t as { magmaVariantOf?: string }).magmaVariantOf === r.workshop).flatMap((t) => b14.byType(t.id))
        .filter((id) => b14.get(id)?.state === 'built' && readers.entities.get(id, C.Workshop)?.suspended === false).map((id) => ({ item, recipeId: r.id, workshopId: id })));
    const place = places.find((p) => orders.isRunnable(p.recipeId, p.workshopId).runnable) ?? places[0];
    if (place !== undefined) pieces.push(place);
  }
  if (pieces.length === 0 && ordered === 0) return null;
  const labor = registry.table<{ id: string; labor: string | null }>('skills').byId(skill.maker)?.labor ?? 'crafts';
  return { dwarfId, dwarf, maker: makerWord(registry, skill.maker), quality, labor, laborOn: readers.has('11') && readers.of<JobsReader>('11').laborEnabled(dwarfId, labor), pieces };
}

/** A whim row's kind (`stock`, `room`, `tier`, `engraved`, `smoothed`), or undefined for a row gone from the content. */
export function whimKind(registry: Registry, whimId: string): WhimRowLike['kind'] | undefined {
  return whimRow(registry, whimId)?.kind;
}

/**
 * How far the fortress is with a whim (`10` § The Thane's whim): a `stock` whim by the units in stock
 * and its count of its item ("3 of 20 fine meals in stock", "0 of 20 mead in stock"; "0 of 1 in stock"
 * for any item), a `room` whim by the buildings in place ("0 of 1 in place"), a `tier` whim by the
 * hall's tier against the tier wished for ("Fine now, Grand wished for"), an `engraved` whim by the
 * Thane's bedroom's tiles ("4 of 12 tiles engraved"), a `smoothed` one by the hearth hall's. `count` is what the whim asks for now (a
 * `tier` whim's tier, an `engraved` whim's tiles), the row's count by default. With `made`, `have` is
 * what was made this season, more than is in stock ("20 of 20 fine meals made this season").
 */
export function whimProgressText(strings: Strings, registry: Registry, whimId: string, have: number, count?: number, made = false): string {
  const row = whimRow(registry, whimId);
  if (row === undefined) return strings.get('ui.whim.in_stock', { n: have, goal: '?' });
  if (row.kind === 'room') return strings.get('ui.whim.in_place', { n: have, count: row.count });
  if (row.kind === 'tier') {
    const tiers = registry.table<{ id: string; tier: number }>('roomTiers');
    const name = (tier: number): string => strings.get(`ui.room_tier.${tiers.ids().find((id) => tiers.byId(id)?.tier === tier) ?? 'bare'}`);
    return strings.get('ui.whim.tier', { now: name(have), goal: name(count ?? have + 1) });
  }
  if (row.kind === 'engraved' || row.kind === 'smoothed') return strings.get(`ui.whim.${row.kind}`, { n: have, count: count ?? 0 });
  const type = registry.table<NamedRow & { category?: string }>('items').byId(row.item ?? '');
  const material = row.material === undefined ? '' : registry.table<NamedRow>('materials').byId(row.material)?.name ?? row.material;
  const goal = type === undefined ? `${row.count}` : `${row.count} ${materialItemName(material, type, row.count)}`;
  return strings.get(made ? 'ui.whim.made' : 'ui.whim.in_stock', { n: have, goal });
}

/**
 * Where a whim's item is made (`10` § The Thane's whim): the workshops of the recipes that make its
 * item type, of its material when it names one; '' for any item, or none or more than three. With
 * `maker`, the skill the line names ({@link whimMaker}), only the workshops of its quality recipes,
 * when it has any: the skill sentence and the workshop named are one answer. With `readers`, a `stock`
 * whim one recipe makes says what that takes and how much of it lies in stock ({@link whimTakes}).
 */
export function whimWhereMade(registry: Registry, whimId: string, strings: Strings, readers?: ReaderSet, maker?: string): string {
  const row = whimRow(registry, whimId);
  if (row === undefined || row.item === undefined || row.item === 'any') return '';
  const recipes = registry.table<{ id: string; workshop: string; skill?: string; quality?: boolean; outputs: readonly { item: string; material?: { fixed?: string } }[] }>('recipes');
  const workshops = new Set<string>();
  const byMaker = new Set<string>();
  for (const id of recipes.ids()) {
    const recipe = recipes.byId(id);
    if (recipe?.outputs.some((o) => o.item === row.item && (row.material === undefined || o.material?.fixed === row.material)) !== true) continue;
    workshops.add(recipe.workshop);
    if (recipe.quality === true && recipe.skill === maker) byMaker.add(recipe.workshop);
  }
  const buildings = registry.table<NamedRow>('buildings');
  const chosen = byMaker.size > 0 ? byMaker : workshops;
  const where = workshopList(registry, buildings.ids().filter((id) => chosen.has(id)), strings, readers);
  const takes = where === '' || readers === undefined ? '' : whimTakes(registry, row, strings, readers);
  return takes === '' ? where : strings.get('ui.whim.where_from', { where, takes });
}

/**
 * What a `stock` whim's one recipe takes, and how much of it lies in stock: "4 honey (121 in stock)", "20 ale or wine of
 * one kind (383 in stock)". '' for a whim of another kind, more than one recipe or input, or an input that is no one item.
 */
function whimTakes(registry: Registry, row: WhimRowLike, strings: Strings, readers: ReaderSet): string {
  if (row.kind !== 'stock' || !readers.has('13')) return '';
  const recipes = registry.table<WorkshopRecipe>('recipes');
  const makers = recipes.ids().map((id) => recipes.byId(id) as WorkshopRecipe).filter((r) => r.outputs.some((o) => o.item === row.item &&
    (row.material === undefined || (o.material as { fixed?: string }).fixed === row.material)));
  const input = makers.length === 1 && makers[0]?.inputs.length === 1 ? makers[0].inputs[0] : undefined;
  if (input === undefined || !registry.table('items').has(input.match)) return '';
  const filter = recipeInputFilter(registry, input, { recipe: 0 as WorkOrder['recipe'], remaining: 1, mode: 'once', threshold: 0, priority: 5, materialFilter: null });
  const item = input.materialProperty === undefined ? matchName(registry, input.match, input.count, strings) : propertyWord(strings, input.materialProperty);
  const have = readers.of<ItemsReader>('13').countAvailable(filter);
  return strings.get(have === 0 ? 'ui.whim.takes_none' : input.sameMaterial === true ? 'ui.whim.takes_same' : 'ui.whim.takes', { count: input.count, item, n: have });
}

/** Who comes nearest to a whim of a quality in any item: the dwarf of the highest skill at a built workshop's quality recipe, "Nearest to it: Dain Pinehammer, armorsmith, skill 14."; '' for another whim, or nobody. */
export function whimNearestText(registry: Registry, whimId: string, strings: Strings, readers: ReaderSet): string {
  const row = whimRow(registry, whimId);
  if (row?.item !== 'any' || row.quality === undefined || !readers.has('10') || !readers.has('14')) return '';
  const recipes = registry.table<{ id: string; workshop: string; skill: string; quality: boolean }>('recipes');
  const b14 = readers.of<BuildingsReader>('14');
  const built = (type: string): boolean => b14.byType(type).some((id) => b14.get(id)?.state === 'built');
  const benches = new Map<string, boolean>();
  const skills = new Set<string>();
  for (const id of recipes.ids()) {
    const recipe = recipes.byId(id);
    if (recipe?.quality !== true || skills.has(recipe.skill)) continue;
    if (!benches.has(recipe.workshop)) benches.set(recipe.workshop, built(recipe.workshop));
    if (benches.get(recipe.workshop) === true) skills.add(recipe.skill);
  }
  const dwarves = readers.of<Pick<DwarvesReader, 'list' | 'skill'>>('10');
  let best = { id: 0 as EntityId, skill: '', level: 0 };
  for (const id of dwarves.list()) for (const skill of skills) {
    const level = dwarves.skill(id, skill);
    if (level > best.level) best = { id, skill, level };
  }
  const name = best.id === 0 ? undefined : readers.entities.get(best.id, C.Creature)?.name;
  if (name === undefined) return '';
  const skillRow = registry.table<{ id: string; name: string; profession?: string }>('skills').byId(best.skill);
  return strings.get('ui.whim.nearest', { dwarf: name, maker: (skillRow?.profession ?? skillRow?.name ?? best.skill).toLowerCase(), level: best.level });
}

/** How a bed made up with a stuffing comes about: what the Thane's own bed wants and where that is made; '' for any other whim. */
export function whimBeddingText(registry: Registry, whimId: string, strings: Strings, readers: ReaderSet): string {
  if (whimRow(registry, whimId)?.bedding === undefined) return '';
  const recipes = registry.table<{ id: string; workshop: string; outputs: readonly { item: string }[] }>('recipes');
  const shops = new Set(recipes.ids().filter((id) => recipes.byId(id)?.outputs.some((o) => o.item === 'bedding') === true).map((id) => recipes.byId(id)?.workshop ?? ''));
  const where = workshopList(registry, registry.table<NamedRow>('buildings').ids().filter((id) => shops.has(id)), strings, readers);
  return strings.get('ui.whim.featherbed', { where });
}

/** How to meet a wish, in few words after its line in the log: " Made at a mason's workshop."; '' when nothing says. */
export function whimHowText(registry: Registry, whimId: string, strings: Strings, readers: ReaderSet): string {
  const kind = whimKind(registry, whimId);
  if (kind === 'tier' || kind === 'engraved' || kind === 'smoothed') return strings.get(`announce.thane_whim_how.${kind}`);
  const words = whimBeddingText(registry, whimId, strings, readers) || whimNearestText(registry, whimId, strings, readers);
  if (words !== '') return ` ${words}`;
  const elsewhere = whimElsewhere(registry, whimId, strings, readers);
  if (elsewhere !== null) return strings.get('announce.thane_whim_how.elsewhere', elsewhere);
  const items = whimToPlace(registry, whimId, strings, readers, true);
  if (items !== '') return strings.get('announce.thane_whim_how.place', { items });
  const where = whimWhereMade(registry, whimId, strings, readers, whimMaker(registry, whimId, readers) ?? undefined);
  return where === '' ? '' : strings.get('announce.thane_whim_how.made', { where });
}

/** What a `room` wish asks for that lies in stock and only needs placing: "1 statue"; '' for none, for a bed made up, and with `all` while a piece of it is still to be made. */
export function whimToPlace(registry: Registry, whimId: string, strings: Strings, readers: ReaderSet, all = false): string {
  const row = whimRow(registry, whimId);
  if (row === undefined || row.kind !== 'room' || row.bedding !== undefined || !readers.has('13')) return '';
  const items = registry.table('items');
  const parts: string[] = [];
  for (const id of [row.item, row.also]) {
    if (id === undefined || !items.has(id) || whimPlanned(registry, whimId, id, readers)) continue;
    const n = readers.of<ItemsReader>('13').countAvailable({ type: items.index(id), ...(row.quality === undefined ? {} : { minQuality: row.quality }),
      ...(row.material === undefined ? {} : { materialId: registry.table('materials').index(row.material) }) });
    // Of a quality, the pieces themselves: "a fine yew table", so the player knows which of the tables it is.
    if (n > 0) parts.push(row.quality === undefined ? `${n} ${matchName(registry, id, n, strings)}` : finestInStock(registry, items.index(id), row.quality, strings, readers) || `${n} ${matchName(registry, id, n, strings)}`);
    else if (all && !whimInPlace(whimId, id, readers)) return '';
  }
  return listText(strings, parts, 'and');
}

/** What a `room` wish still waits for, each as the stock counts it: the pieces neither in place nor set down already; none for another wish, or a bed made up. */
export function whimWaitsFor(registry: Registry, whimId: string, readers: ReaderSet): { readonly item: string; readonly type: number; readonly minQuality?: number; readonly materialId?: number }[] {
  const row = whimRow(registry, whimId);
  if (row === undefined || row.kind !== 'room' || row.bedding !== undefined) return [];
  const items = registry.table('items');
  return [row.item, row.also].flatMap((item) => (item === undefined || !items.has(item) || whimInPlace(whimId, item, readers) || whimPlanned(registry, whimId, item, readers) ? [] : [{
    item, type: items.index(item), ...(row.quality === undefined ? {} : { minQuality: row.quality }),
    ...(row.material === undefined ? {} : { materialId: registry.table('materials').index(row.material) }),
  }]));
}

/** The first item {@link whimToPlace} names, with the material the wish asks for (0: any), for the Units list's `[p]`; null for none. */
export function whimPlaceItem(registry: Registry, whimId: string, readers: ReaderSet): { readonly item: string; readonly material: number } | null {
  if (!readers.has('13')) return null;
  const next = whimWaitsFor(registry, whimId, readers).find(({ item: _item, ...filter }) => readers.of<ItemsReader>('13').countAvailable(filter) > 0);
  return next === undefined ? null : { item: next.item, material: next.materialId ?? 0 };
}

/** Where a `room` wish wants its piece: a free tile of that room, the nearest to its middle; -1 for no such room. */
export function whimPlaceTile(registry: Registry, whimId: string, readers: ReaderSet): TileIndex {
  const zone = whimRow(registry, whimId)?.zone;
  if (zone === undefined || !readers.has('10') || !readers.has('14')) return -1;
  const b = readers.of<BuildingsReader>('14');
  const dwarves = readers.of<DwarvesReader>('10');
  const thane = dwarves.list().find((id) => dwarves.titles(id).includes('thane'));
  const ids = zone === 'bedroom' ? [thane === undefined ? 0 : b.bedroomOf(thane)] : b.zonesOfType(zone);
  const own = ids.flatMap((id) => (id === 0 ? [] : b.zone(id)?.tiles ?? []));
  // A hall with no dining hall eats, and one with none zoned sits, in the hearth's room.
  const tiles = own.length > 0 || zone === 'bedroom' ? own : b.hearthHallTiles();
  if (tiles.length === 0) return -1;
  const at = tiles.map((t) => readers.map.unpack(t));
  const mean = (k: 'x' | 'y'): number => at.reduce((n, p) => n + p[k], 0) / at.length;
  const [mx, my] = [mean('x'), mean('y')];
  const far = (t: TileIndex): number => { const p = readers.map.unpack(t); return Math.hypot(p.x - mx, p.y - my) + (b.at(t) === 0 ? 0 : readers.map.w); };
  return tiles.reduce((best, t) => (far(t) < far(best) ? t : best));
}

/** Not in stock (available), as the judgement counts it. */
const WHIM_HELD = ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Owned | ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Installed;

/** The piece of a type in stock that a wish of a quality can use, by its quality and material: "a fine yew table"; '' for none. */
function finestInStock(registry: Registry, type: number, quality: number, strings: Strings, readers: ReaderSet): string {
  const it = readers.of<ItemsReader>('13');
  let best: Item | undefined;
  for (const id of it.ofTypes([type])) {
    const rec = it.get(id);
    if (rec === undefined || (rec.flags & WHIM_HELD) !== 0 || rec.carriedBy !== 0 || rec.quality < quality || rec.quality <= (best?.quality ?? -1)) continue;
    best = rec;
  }
  return best === undefined ? '' : finePiece(registry, best, strings);
}

/** "a fine yew table". */
export function finePiece(registry: Registry, item: Pick<Item, 'type' | 'material' | 'quality'>, strings: Strings): string {
  const type = registry.table<NamedRow & { category?: string }>('items').byIndex(item.type);
  if (type === undefined) return '';
  const name = materialItemName(registry.table<NamedRow>('materials').byIndex(item.material)?.name ?? '', type).toLowerCase();
  return withArticle(strings, qualityNamed(strings, item.quality, name));
}

/** A building type of the season's `room` wish has all the wish asks for in place. */
function whimInPlace(whimId: string, item: string, readers: ReaderSet): boolean {
  const view = readers.has('10') ? readers.of<DwarvesReader>('10').whim() : null;
  return view?.id === whimId && view.pieces?.some((piece) => piece.item === item && piece.inPlace >= view.count) === true;
}

/** What the season's `room` wish asks of a building type is set down already, planned or being built: a piece of the quality and the material asked for. */
function whimPlanned(registry: Registry, whimId: string, item: string, readers: ReaderSet): boolean {
  const row = whimRow(registry, whimId);
  if (row === undefined || !readers.has('13') || !readers.has('14')) return false;
  const buildings = readers.of<BuildingsReader>('14');
  const material = row.material === undefined ? 0 : registry.table('materials').index(row.material);
  const planned = buildings.byType(item).filter((id) => {
    const view = buildings.get(id);
    if (view === undefined || (view.state !== 'planned' && view.state !== 'constructing')) return false;
    const piece = readers.of<ItemsReader>('13').get(Number(view.settings['pieceId'] ?? 0) as EntityId);
    return (row.quality === undefined || (piece?.quality ?? 0) >= row.quality) && (material === 0 || (piece?.material ?? view.settings['materialChoice']) === material);
  });
  return planned.length >= row.count;
}

/**
 * What is in the way of a `room` wish though it stands: a piece that would answer it outside the zone it counts in,
 * as the line says it: `thing` "a fine yew table", where it stands, `place` "the dining hall and the hearth's room". Null for none.
 */
export function whimElsewhere(registry: Registry, whimId: string, strings: Strings, readers: ReaderSet): { thing: string; place: string; x: number; y: number; z: number } | null {
  const row = whimRow(registry, whimId);
  const view = readers.has('10') ? readers.of<DwarvesReader>('10').whim() : null;
  if (row?.zone === undefined || row.bedding !== undefined || view === null || view.id !== whimId || view.met || !readers.has('13') || !readers.has('14')) return null;
  const piece = view.pieces?.find((p) => p.inPlace < view.count && p.elsewhere.length > 0);
  const building = piece === undefined ? undefined : readers.of<BuildingsReader>('14').get(piece.elsewhere[0] as EntityId);
  if (piece === undefined || building === undefined) return null;
  const item = building.itemId === 0 ? undefined : readers.of<ItemsReader>('13').get(building.itemId);
  const type = registry.table<NamedRow & { category?: string }>('items').byId(piece.item);
  const material = registry.table<NamedRow>('materials').byIndex(building.material)?.name;
  const plain = withArticle(strings, type === undefined || material === undefined ? itemName(registry, strings, piece.item, 1) : materialItemName(material, type).toLowerCase());
  return { thing: row.quality === undefined || item === undefined ? plain : finePiece(registry, item, strings), place: strings.get(`ui.whim.place.${row.zone}`), ...readers.map.unpack(building.origin) };
}

/** Of a wish for two things, the one in place and the one that is not: "The fine chair is in place, the fine table is not."; '' while neither is, or both. */
export function whimHalfText(registry: Registry, whimId: string, strings: Strings, readers: ReaderSet): string {
  const view = readers.has('10') ? readers.of<DwarvesReader>('10').whim() : null;
  if (view === null || view.id !== whimId || view.met || view.pieces?.length !== 2) return '';
  const done = view.pieces.find((p) => p.inPlace >= view.count), missing = view.pieces.find((p) => p.inPlace < view.count);
  if (done === undefined || missing === undefined) return '';
  const quality = whimRow(registry, whimId)?.quality;
  const named = (item: string): string => {
    const name = itemName(registry, strings, item, 1);
    return quality === undefined ? name : qualityNamed(strings, quality, name);
  };
  return strings.get('ui.units.whim_half', { done: named(done.item), missing: named(missing.item) });
}

/** Whether a piece of a `room` wish is still to be made: it is neither in place, nor elsewhere, nor in stock. */
export function whimToMake(registry: Registry, whimId: string, readers: ReaderSet): boolean {
  const row = whimRow(registry, whimId);
  const view = readers.has('10') ? readers.of<DwarvesReader>('10').whim() : null;
  if (row?.kind !== 'room' || row.bedding !== undefined || view === null || view.id !== whimId || view.pieces === undefined || !readers.has('13')) return true;
  const items = registry.table('items');
  return view.pieces.some((p) => p.inPlace < view.count && p.elsewhere.length === 0 && items.has(p.item) && !whimPlanned(registry, whimId, p.item, readers) && readers.of<ItemsReader>('13').countAvailable({ type: items.index(p.item),
    ...(row.quality === undefined ? {} : { minQuality: row.quality }), ...(row.material === undefined ? {} : { materialId: registry.table('materials').index(row.material) }) }) === 0);
}

/**
 * The skill a whim of a quality takes (`10` § The Thane's whim, the line): "Fine work comes half the
 * time at skill 7; your best carpenter has 5." The level is the lowest whose roll (12 § Quality)
 * reaches the quality on at least half its draws; the maker is the profession, among those of the
 * quality recipes that make its item (and its second item) of its material when it names one, whose
 * skill the fortress's best dwarf has highest (ties: the first by its workshop's place in the
 * buildings table), with that level. '' for a row of no quality, of any item, or of no maker.
 */
export function whimSkillText(registry: Registry, whimId: string, strings: Strings, readers: ReaderSet): string {
  const skill = whimSkill(registry, whimId, readers);
  if (skill === null) return '';
  return strings.get('ui.units.whim_skill', { quality: capitalize(strings.get(`ui.item.quality.${skill.quality}`)), level: skill.level,
    maker: makerWord(registry, skill.maker), best: skill.best });
}

/** The skill a whim of a quality names ({@link whimSkillText}), its id; null for a row of no quality, of any item, or of no maker. */
export function whimMaker(registry: Registry, whimId: string, readers: ReaderSet): string | null {
  return whimSkill(registry, whimId, readers)?.maker ?? null;
}

/** {@link whimSkillText}'s figures: the quality, the level that reaches it half the time, the maker skill and its best level. */
function whimSkill(registry: Registry, whimId: string, readers: ReaderSet): { quality: number; level: number; maker: string; best: number } | null {
  const row = whimRow(registry, whimId);
  if (row === undefined || row.quality === undefined || row.item === undefined || row.item === 'any') return null;
  const quality = row.quality;
  const wanted = [row.item, ...(row.also === undefined ? [] : [row.also])];
  const recipes = registry.table<{ id: string; workshop: string; skill: string; quality: boolean; outputs: readonly { item: string; material?: { fixed?: string } }[] }>('recipes');
  const byWorkshop = new Map<string, string[]>();
  for (const id of recipes.ids()) {
    const recipe = recipes.byId(id);
    if (recipe === undefined || !recipe.quality) continue;
    if (!recipe.outputs.some((o) => wanted.includes(o.item) && (row.material === undefined || o.material?.fixed === row.material))) continue;
    const skills = byWorkshop.get(recipe.workshop) ?? [];
    if (!skills.includes(recipe.skill)) skills.push(recipe.skill);
    byWorkshop.set(recipe.workshop, skills);
  }
  const skills: string[] = [];
  for (const type of registry.table<NamedRow>('buildings').ids()) for (const skill of byWorkshop.get(type) ?? []) if (!skills.includes(skill)) skills.push(skill);
  if (skills.length === 0) return null;
  const reaches = (at: number): number => {
    let n = 0;
    for (let d = 0; d < QUALITY_DRAWS; d += 1) if (qualityForRoll(at, d) >= quality) n += 1;
    return n;
  };
  let level = 0;
  while (level < SKILL_MAX_LEVEL && reaches(level) * 2 < QUALITY_DRAWS) level += 1;
  const dwarves = readers.has('10') ? readers.of<Pick<DwarvesReader, 'list' | 'skill'>>('10') : null;
  let maker = skills[0] as string;
  let best = -1;
  for (const skill of skills) {
    const top = (dwarves?.list() ?? []).reduce((m, id) => Math.max(m, dwarves?.skill(id, skill) ?? 0), 0);
    if (top > best) { best = top; maker = skill; }
  }
  return { quality, level, maker, best };
}

/**
 * "a carpenter's workshop", "a carpenter's workshop or a forge"; empty for none or more than three.
 * With `readers`, a workshop the fortress has not worked out says where it is worked out (12 § Studies):
 * "a farmer's workshop (researched at the kitchen)".
 */
function workshopList(registry: Registry, types: readonly string[], strings: Strings, readers?: ReaderSet, itemIds: readonly string[] = []): string {
  if (types.length === 0 || types.length > 3) return '';
  const buildings = registry.table<NamedRow>('buildings');
  return listText(strings, types.map((type) => {
    const name = withArticle(strings, buildings.byId(type)?.name ?? type);
    if (readers === undefined) return name;
    const host = studyHostOf(registry, readers, type, strings);
    if (host !== null) return strings.get('ui.study.worked_out_at', { workshop: name, host });
    const study = recipeStudyFirst(registry, readers, type, itemIds);
    return study === null ? name : strings.get('ui.study.recipe_first', { workshop: name, study });
  }), 'or');
}

/**
 * 12 § Studies: the recipe study to work out before a workshop type can make any of the items ("Fittings"
 * for a chest at the carpenter's); null when the fortress knows a recipe for one there, or does not study.
 */
function recipeStudyFirst(registry: Registry, readers: ReaderSet, type: string, itemIds: readonly string[]): string | null {
  if (itemIds.length === 0 || !readers.has('12') || !registry.hasTable('studies')) return null;
  const workshops = readers.of<WorkshopsReader>('12');
  if (!workshops.studying()) return null;
  const recipes = registry.table<RecipeRow>('recipes');
  const makes = recipes.ids().filter((id) => {
    const recipe = recipes.byId(id);
    return recipe?.workshop === type && recipe.outputs.some((o) => itemIds.includes(o.item));
  });
  if (makes.length === 0 || makes.some((id) => workshops.knowsRecipe(id))) return null;
  const studies = registry.table<StudyRow>('studies');
  return studies.ids().map((id) => studies.byId(id)).find((study) => study?.recipes?.some((id) => makes.includes(id)) === true)?.name ?? null;
}

/**
 * 12 § Studies: where a fortress that studies works out a workshop type it does not know yet, "the
 * carpenter's workshop"; null when it knows it, has no study for it, or does not study.
 */
export function studyHostOf(registry: Registry, readers: ReaderSet, type: string, strings: Strings): string | null {
  if (!readers.has('12') || !registry.hasTable('studies')) return null;
  const workshops = readers.of<WorkshopsReader>('12');
  if (!workshops.studying() || workshops.knowsWorkshop(type)) return null;
  const studies = registry.table<StudyRow>('studies');
  const row = studies.ids().map((id) => studies.byId(id)).find((study) => study?.workshop === type);
  if (row === undefined) return null;
  const host = registry.table<NamedRow>('buildings').byId(row.at)?.name ?? row.at.replace(/_/g, ' ');
  return strings.get('ui.study.the', { name: host.toLowerCase() });
}

/** The building types whose recipes make an item type, in the buildings table's order: their ids. */
function producerTypesOf(registry: Registry, itemId: string): string[] {
  const recipes = registry.table<RecipeRow>('recipes');
  const workshops = new Set<string>();
  for (const id of recipes.ids()) {
    const recipe = recipes.byId(id);
    if (recipe !== undefined && recipe.outputs.some((o) => o.item === itemId)) workshops.add(recipe.workshop);
  }
  return registry.table<NamedRow>('buildings').ids().filter((id) => workshops.has(id));
}

/** The building types whose recipes make an item type, in the buildings table's order: their names. */
export function producersOf(registry: Registry, itemId: string): string[] {
  const buildings = registry.table<NamedRow>('buildings');
  return producerTypesOf(registry, itemId).map((id) => buildings.byId(id)?.name ?? id);
}

/**
 * "a carpenter's workshop", "a carpenter's workshop or a forge"; empty for none or more than three.
 * With `readers`, one the fortress has not worked out says where it is worked out ({@link studyHostOf});
 * with `only`, no workshop but these is named.
 */
export function whereMade(registry: Registry, itemIds: readonly string[], strings: Strings, readers?: ReaderSet, only?: readonly string[]): string {
  const types = Array.from(new Set(itemIds.flatMap((id) => producerTypesOf(registry, id))));
  return workshopList(registry, only === undefined ? types : types.filter((type) => only.includes(type)), strings, readers, itemIds);
}

/** A building row's inputs as the buildings table gives them. */
interface BuildingInputsRow {
  readonly id: string;
  readonly name: string;
  readonly inputs?: readonly { readonly match: string; readonly count: number | 'tiles' }[];
}

/**
 * The cages with a creature in them that a build may take (14 § Special buildings: a built cage is placed with its
 * creature), of one material or of any (0). They are no available stock (13 § Stock counts), so no count has them.
 */
export function cagedInStock(readers: ReaderSet, material = 0): number {
  if (!readers.has('13')) return 0;
  const it = readers.of<ItemsReader>('13');
  const held = ItemFlag.Forbidden | ItemFlag.Reserved | ItemFlag.Owned | ItemFlag.AtDepot | ItemFlag.Merchant | ItemFlag.Installed | ItemFlag.Foreign;
  return it.occupiedCages().filter((id) => {
    const rec = it.get(id);
    return rec !== undefined && (rec.flags & held) === 0 && rec.carriedBy === 0 && (material === 0 || rec.material === material);
  }).length;
}

/** Units of a building input in stock, every alternative counted (13 `countAvailable`). */
export function inputUnits(readers: ReaderSet, registry: Registry, match: string): number {
  const b = buildingsOf(readers);
  const it = readers.has('13') ? readers.of<ItemsReader>('13') : null;
  if (b === null || it === null) return 0;
  const types = b.inputTypes(match);
  return types.length === 0 ? 0 : it.countAvailable(leaveByName(registry, it, { types }));
}

/** The soil depth of each site spec, from the site summary the world map shows (03 stage 3). */
const SOIL_DEPTHS = new WeakMap<LocalMapSpec, number>();

/**
 * Where stone comes from on this site (`fortress-screen.md` § Build tool): dig down through the
 * soil, as deep as the site panel says it is; dig into the rock where there is no soil; trade for
 * it on a map with no site. A fortress that has dug rock (`terrain.rockDug()`) is told to dig more,
 * with how often a tile gives a stone, and which standing orders take it ({@link stoneOrders}).
 */
export function stoneAdvice(env: MessageEnv): string {
  const s = env.strings;
  const terrain = env.readers.has('03') ? env.readers.of<TerrainReader>('03') : null;
  const spec = terrain === null ? null : terrain.spec();
  if (terrain !== null && terrain.rockDug()) {
    const tenths = Math.round(MINING_STONE_DROP_PERMILLE / 100);
    const more = tenths >= 10 ? s.get('ui.advice.stone_more_every') : s.get('ui.advice.stone_more', { n: tenths });
    const orders = stoneOrders(env);
    return orders === '' ? more : s.get('ui.advice.stone_more_orders', { text: more, orders });
  }
  if (spec === null) return s.get('ui.advice.stone_trade');
  let depth = SOIL_DEPTHS.get(spec);
  if (depth === undefined) {
    depth = siteSummary(spec, env.registry).soil?.depth ?? 0;
    SOIL_DEPTHS.set(spec, depth);
  }
  return depth > 0 ? s.get('ui.advice.stone_dig', { n: depth }) : s.get('ui.advice.stone_rock');
}

/** The quality roll's draws, `rng.int(0, 40)`: 41 equally likely (12 § Quality). */
const QUALITY_DRAWS = 41;

/**
 * What a skill level makes (`panels.md` § Look, a dwarf's skills): the best quality tier its roll can
 * reach and how often it does ("fine 2 in 5" at 6, "masterwork 1 in 41" at 13). A chance under one in
 * three reads "1 in N"; higher, in tenths, the fraction reduced ("2 in 5", "1 in 2"); every roll, "always".
 */
export function skillMakesText(strings: Strings, level: number): string {
  let best = 0;
  for (let d = 0; d < QUALITY_DRAWS; d += 1) best = Math.max(best, qualityForRoll(level, d));
  let count = 0;
  for (let d = 0; d < QUALITY_DRAWS; d += 1) if (qualityForRoll(level, d) === best) count += 1;
  const tier = strings.get(`ui.item.quality.${best}`);
  if (count >= QUALITY_DRAWS) return strings.get('ui.look.skill.makes_always', { tier });
  if (count * 3 < QUALITY_DRAWS) return strings.get('ui.look.skill.makes', { tier, k: 1, n: Math.round(QUALITY_DRAWS / count) });
  const tenths = Math.min(9, Math.round((count * 10) / QUALITY_DRAWS));
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const g = gcd(tenths, 10);
  return strings.get('ui.look.skill.makes', { tier, k: tenths / g, n: 10 / g });
}

/** The skills whose recipes roll quality (12 § Quality): their skill line says what they make. */
const QUALITY_SKILLS = new WeakMap<Registry, ReadonlySet<string>>();

export function qualitySkills(registry: Registry): ReadonlySet<string> {
  let known = QUALITY_SKILLS.get(registry);
  if (known === undefined) {
    const recipes = registry.table<WorkshopRecipe & { quality?: boolean }>('recipes');
    known = new Set(recipes.ids().map((id) => recipes.byId(id)).filter((r) => r?.quality === true).map((r) => r?.skill ?? ''));
    QUALITY_SKILLS.set(registry, known);
  }
  return known;
}

/** How many standing orders the stone advice names. */
const STONE_ORDERS_SHOWN = 2;

/**
 * The standing orders that take raw stone, as the stone advice names them (at most
 * `STONE_ORDERS_SHOWN`, the fortress's in workshop order, then the global ones): "Mason's workshop
 * #1 (≥30 Blocks)", "Craftsdwarf's workshop #1 (×951 Stone crafts)"; empty when none stands.
 */
export function stoneOrders(env: MessageEnv): string {
  const s = env.strings;
  if (!env.readers.has('12')) return '';
  const workshops = env.readers.of<{ allOrders(): readonly { workshopId: EntityId; order: WorkOrder }[]; recipe(id: string | number): WorkshopRecipe | undefined }>('12');
  const items = env.registry.table<{ id: string; category?: string }>('items');
  const takesStone = (recipe: WorkshopRecipe): boolean => recipe.inputs.some((input) =>
    input.match.split('|').some((part) => items.byId(part)?.category === 'stone/raw'));
  const lines: string[] = [];
  for (const { workshopId, order } of workshops.allOrders()) {
    if (lines.length >= STONE_ORDERS_SHOWN) break;
    const recipe = workshops.recipe(order.recipe);
    if (recipe === undefined || !takesStone(recipe)) continue;
    if (order.mode === 'once' && order.remaining <= 0) continue;
    const n = order.mode === 'maintain' ? order.threshold : order.remaining;
    const where = workshopId === 0 ? s.get('ui.advice.stone_order_global') : buildingName(env, workshopId);
    // As the order's row reads it in the workshop's list ("≥30 Blocks", "×951 Stone crafts").
    const qty = s.get(order.mode === 'maintain' ? 'ui.orders.qty.keep' : 'ui.orders.qty.once', { n });
    lines.push(s.get('ui.advice.stone_order', { where, qty, recipe: recipe.name }));
  }
  return lines.join('; ');
}

/**
 * Where a short item can come from (`fortress-screen.md` § Build tool, `panels.md` § Jobs): the
 * workshops whose recipes make it, leaving out one whose own building takes it unless it is built
 * or the stock can build it (a mason's workshop, a kiln and a forge for blocks, on a site with no
 * stone); `where` names them as {@link whereMade} does, `count` says how many there are. For stone
 * or blocks, when none of them is built and the stock cannot build one, `advice` says where the
 * rock is ({@link stoneAdvice}) and `where` is empty. Asked for in one `material` that a recipe gives
 * of its own (glass: the kiln), only the workshops of such recipes are named; of what is to be `made` of one, only those that
 * work it (an iron door: the forge).
 */
export function sourceOf(env: MessageEnv, itemIds: readonly string[], material?: string, made?: string): { where: string; count: number; advice: string } {
  const b = buildingsOf(env.readers);
  const items = env.registry.table<{ id: string; category?: string }>('items');
  const buildingRows = env.registry.table<BuildingInputsRow>('buildings');
  const recipes = env.registry.table<WorkshopRecipe>('recipes');
  const wanted = new Set(itemIds);
  const makers = new Set<string>();
  const own = new Set<string>();
  for (const id of recipes.ids()) {
    const recipe = recipes.byId(id);
    if (recipe === undefined) continue;
    if (recipe.outputs.some((o) => wanted.has(o.item) && (made === undefined || canMakeOf(env.registry, recipe, o.item, made)))) makers.add(recipe.workshop);
    if (material !== undefined && recipe.outputs.some((o) => wanted.has(o.item) && 'fixed' in o.material && o.material.fixed === material)) own.add(recipe.workshop);
  }
  if (made !== undefined && makers.size === 0) return sourceOf(env, itemIds, material);
  if (own.size > 0) return { where: workshopList(env.registry, Array.from(own), env.strings, env.readers, itemIds), count: own.size, advice: '' };
  const wantedTypes = new Set(itemIds.filter((id) => items.has(id)).map((id) => items.index(id)));
  const takes = (row: BuildingInputsRow): boolean =>
    b !== null && (row.inputs ?? []).some((input) => b.inputTypes(input.match).some((t) => wantedTypes.has(t)));
  const built = (row: BuildingInputsRow): boolean => b !== null && b.byType(row.id).some((id) => b.get(id)?.state === 'built');
  const buildable = (row: BuildingInputsRow): boolean =>
    (row.inputs ?? []).every((input) => inputUnits(env.readers, env.registry, input.match) >= (input.count === 'tiles' ? 1 : input.count));
  const listed = buildingRows.ids().filter((id) => makers.has(id)).map((id) => buildingRows.byId(id))
    .filter((row): row is BuildingInputsRow => row !== undefined && (!takes(row) || built(row) || buildable(row)));
  const stone = itemIds.some((id) => /^stone\/(raw|block)$/.test(items.byId(id)?.category ?? ''));
  if (stone && !listed.some((row) => built(row) || buildable(row))) return { where: '', count: 0, advice: stoneAdvice(env) };
  if (itemIds.includes('straw')) return { where: '', count: 0, advice: strawAdvice(env, itemIds) };
  return { where: workshopList(env.registry, listed.map((row) => row.id), env.strings, env.readers, itemIds), count: listed.length, advice: '' };
}

/** No workshop makes straw: it comes with the harvest of a grain. Where flax fiber and reeds serve too, that is said. */
function strawAdvice(env: MessageEnv, itemIds: readonly string[]): string {
  const plants = env.registry.table<{ id: string; name: string; straw?: number }>('plants');
  const grains = plants.ids().map((id) => plants.byId(id)).filter((p) => (p?.straw ?? 0) > 0).map((p) => p?.name ?? '');
  return env.strings.get(itemIds.includes('fiber') ? 'ui.advice.straw_or_fiber' : 'ui.advice.straw', { grains: listText(env.strings, grains, 'or') });
}

/** The tile a command is about, for the log line's focus (24 § Announcements: "jumps to the focus"). */
export function commandFocus(readers: ReaderSet, command: Command | undefined): TileIndex | undefined {
  if (command === undefined) return undefined;
  const map = readers.map;
  const valid = (t: number): boolean => Number.isInteger(t) && t >= 0 && t < map.w * map.h * map.d;
  const tiles = command['tiles'];
  if (Array.isArray(tiles) && typeof tiles[0] === 'number' && valid(tiles[0])) return tiles[0];
  for (const key of ['tile', 'origin'] as const) {
    const t = command[key];
    if (typeof t === 'number' && valid(t)) return t;
  }
  const { x, y } = command as { x?: unknown; y?: unknown };
  const z = command['zTop'];
  if (typeof x === 'number' && typeof y === 'number' && typeof z === 'number' && map.inBounds(x, y, z)) return map.index(x, y, z);
  const b = buildingsOf(readers);
  const zone = command['zoneId'];
  if (b !== null && typeof zone === 'number') {
    const first = b.zone(zone)?.tiles[0];
    if (first !== undefined) return first;
  }
  for (const key of ['buildingId', 'workshopId', 'cageBuildingId', 'leverId', 'depotId'] as const) {
    const id = command[key];
    const origin = typeof id === 'number' && b !== null ? b.get(id)?.origin : undefined;
    if (origin !== undefined) return origin;
  }
  for (const key of ['dwarfId', 'animalId'] as const) {
    const id = command[key];
    const p = typeof id === 'number' ? readers.entities.get(id, C.Position) : undefined;
    if (p !== undefined) return map.index(p.x, p.y, p.z);
  }
  return undefined;
}

/** What a `not_found` rejection lost, by the command's subject (`ui.reject.not_found.<subject>`). */
const NOT_FOUND_SUBJECT: Readonly<Record<string, string>> = Object.freeze({
  SetPlotCrop: 'zone', AssignPasture: 'animal', MarkSlaughter: 'animal', UnmarkSlaughter: 'animal', SellAnimal: 'animal',
  TrainAnimal: 'animal', TameCaged: 'cage', AssignAnimal: 'animal', SetBreedingCap: 'species', ReleaseCaged: 'cage',
  SetHuntable: 'species', SetLabor: 'dwarf', SetLaborPriority: 'labor', CancelJob: 'job', SetJobPriority: 'job',
  AssignTitle: 'dwarf', RenameDwarf: 'dwarf', SetSchedule: 'squad', AddWorkOrder: 'workshop',
  EditWorkOrder: 'workshop', RemoveWorkOrder: 'workshop', ReorderWorkOrder: 'workshop', SetWorkshopWorker: 'workshop',
  SuspendWorkshop: 'workshop', ForbidItem: 'items', ClaimItem: 'items', DumpItem: 'items', MeltItem: 'items', ReturnGraveGood: 'items',
  SetStockpileFilter: 'zone', SetStockpileContainers: 'zone', SetStockpilePriority: 'zone', LinkStockpile: 'zone', SetStockpileCellar: 'zone', SetStockpileArtifacts: 'zone',
  PlaceBuilding: 'building_type', CancelBuilding: 'building', DeconstructBuilding: 'building',
  SetBuildingPriority: 'building', UseKeptCloth: 'building', ChangePlannedBeds: 'building_type', ResizeZone: 'zone', RemoveZone: 'zone', SetZoneSetting: 'zone', AssignRoom: 'zone',
  LinkMechanism: 'building', UnlinkMechanism: 'building', SetDoorMode: 'building', SetHatchMode: 'building',
  SetPlateTrigger: 'building', ReleaseCage: 'building', AssignCoffin: 'building', BuryRemains: 'items', NameSlab: 'items', ReleaseHeld: 'building', DisbandSquad: 'squad',
  SetSquadMembers: 'squad', SetSquadLeader: 'squad', SetSquadMode: 'squad', SetSquadEquipment: 'squad',
  SetSquadStation: 'squad', SetSquadPatrol: 'squad', SquadOrder: 'squad', SetHospitalSupplies: 'zone',
  SetTrapMode: 'building', PullLever: 'building', MoveToDepot: 'items', RemoveFromDepot: 'items',
  NameAnimal: 'animal', RenameSquad: 'squad', SetSquadStance: 'squad', SetRequests: 'items',
});

/**
 * The reason a refused command gives (`ui.status.rejected`'s `{reason}`): the most specific line the
 * strings table has for this command, then the reason's own `reject.<reason>`.
 */
export function rejectionText(env: MessageEnv, command: Command | undefined, reason: string): string {
  const s = env.strings;
  const type = command?.type ?? '';
  if (reason === 'has_progress' && type === 'UndoDesignation') {
    const raw = command?.['tiles'];
    const tiles = new Set(Array.isArray(raw) ? raw.filter((i): i is number => typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < env.readers.map.w * env.readers.map.h * env.readers.map.d) : []);
    const kept = [...tiles].filter(i => env.readers.map.designationAt(i) !== Designation.None);
    const [first] = kept;
    return first === undefined ? s.get('reject.has_progress') : s.get(`ui.reject.has_progress.UndoDesignation${kept.length === 1 ? '' : '.many'}`, { n: kept.length, ...env.readers.map.unpack(first) });
  }
  if (reason === 'fixed_footprint' && type === 'PlaceBuilding' && command !== undefined) {
    const table = env.registry.table<NamedRow>('buildings');
    const buildingType = command['buildingType'];
    const row = typeof buildingType === 'string' ? table.byId(buildingType) : typeof buildingType === 'number' ? table.byIndex(buildingType) : undefined;
    if (row !== undefined) return s.get('ui.reject.fixed_footprint.building', { name: capitalize(row.name) });
  }
  if (reason === 'bad_placement' && type === 'PlaceBuilding' && command !== undefined) {
    const rule = placementRule(env, command);
    if (rule !== null) return rule;
  }
  // 12 § Studies: a workshop not worked out names where it is.
  if (reason === 'not_known' && type === 'PlaceBuilding' && typeof command?.['buildingType'] === 'string') {
    const typeId = command['buildingType'];
    const host = studyHostName(env.registry, typeId);
    const name = capitalize(env.registry.table<NamedRow>('buildings').byId(typeId)?.name ?? typeId.replace(/_/g, ' '));
    if (host !== '') return s.get('ui.reject.not_known.building', { name, host });
  }
  // T-1768: what in stock would do, as a magma workshop's own note names it (14 § Player-facing behavior).
  if (reason === 'not_magma_safe' && env.readers.has('13')) {
    const items = env.readers.of<ItemsReader>('13');
    const table = env.registry.table<NamedRow & { magmaSafe?: boolean }>('materials');
    const kinds = ['raw_stone', 'stone_block'].map((id) => env.registry.table<NamedRow>('items').index(id));
    const safe: { name: string; n: number }[] = [];
    for (let m = 1; m < table.size; m += 1) {
      const row = table.byIndex(m);
      const n = row?.magmaSafe === true ? kinds.reduce((sum, itemType) => sum + items.countAvailable({ type: itemType, materialId: m }), 0) : 0;
      if (n > 0) safe.push({ name: row?.name ?? '', n });
    }
    if (safe.length === 0) return s.get('ui.reject.not_magma_safe.none');
    return s.get('ui.reject.not_magma_safe.pick', { materials: listText(s, safe.sort((a, b) => b.n - a.n).slice(0, BUILD_MAGMA_NAMED).map((c) => c.name), 'or') });
  }
  if (reason === 'not_found') {
    const subject = NOT_FOUND_SUBJECT[type];
    if (subject !== undefined && s.has(`ui.reject.not_found.${subject}`)) return s.get(`ui.reject.not_found.${subject}`);
  }
  if (s.has(`ui.reject.${reason}.${type}`)) return s.get(`ui.reject.${reason}.${type}`);
  if (s.has(`reject.${reason}`)) return s.get(`reject.${reason}`);
  return s.get('ui.reject.unknown');
}

/** "Door needs walls on two opposite sides: hang it in a passage one tile wide": the building's rule where a placement failed. */
function placementRule(env: MessageEnv, command: Command): string | null {
  const b = buildingsOf(env.readers);
  const type = command['buildingType'];
  const origin = command['origin'];
  if (b === null || typeof type !== 'string' || typeof origin !== 'number') return null;
  const orientation = typeof command['orientation'] === 'number' ? command['orientation'] : 0;
  const width = typeof command['width'] === 'number' ? command['width'] : undefined;
  const height = typeof command['height'] === 'number' ? command['height'] : undefined;
  const ghost = b.ghost(type, origin, orientation, width, height);
  const rule = blockedText(env, type, ghost);
  if (rule === null) return null;
  const name = capitalize(env.registry.table<NamedRow>('buildings').byId(type)?.name ?? type.replace(/_/g, ' '));
  // T-1791: a refusal has room for the way out of it (a door: "hang it in a passage one tile wide").
  const way = `ui.build.rule_way.${ghost.rule}`;
  const said = ghost.bad.length > 0 && env.strings.has(way) && rule === env.strings.get(`ui.build.rule.${ghost.rule}`) ? env.strings.get(way, { rule }) : rule;
  return env.strings.get('ui.reject.bad_placement.building', { name, rule: said });
}

/**
 * Why a footprint is blocked, as the build tool's status line and a refused `PlaceBuilding` say it:
 * the failing tile rule ("needs a floor"), or, when every tile passes, the building's own condition
 * (magma below a magma workshop, a floor at a bridge's hinge).
 */
export function blockedText(env: MessageEnv, typeId: string, ghost: { reason: string | null; rule: string; bad: readonly TileIndex[]; tiles?: readonly TileIndex[]; hinge?: BuildGhost['hinge'] }): string | null {
  const s = env.strings;
  const reason = ghost.reason;
  if (reason === null) return null;
  if (reason === 'bad_placement') {
    if (ghost.bad.length === 0) {
      const tags = env.registry.table<NamedRow>('buildings').byId(typeId)?.tags ?? [];
      if (tags.includes('magma')) return s.get('ui.build.rule.magma', { level: MAGMA_POWER_LEVEL });
      if (tags.includes('bridge')) {
        // A bridge one tile long is all hinge: no turn puts it on floor, a second tile does.
        const all = ghost.hinge !== undefined && ghost.tiles !== undefined && ghost.hinge.tiles.length === ghost.tiles.length;
        return s.get(all ? 'ui.build.rule.hinge_short' : 'ui.build.rule.hinge', { side: s.get(`ui.edge.${ghost.hinge?.side ?? 'w'}`) });
      }
    }
    // 03 § Tile transitions: what needs a floor stands on no ramp; a dig levels a natural one.
    const ramps = ghost.rule.startsWith('floor') ? ghost.bad.filter((t) => env.readers.map.kindAt(t) === TileKind.Ramp) : [];
    if (ramps.some((t) => (env.readers.map.flagsAt(t) & TileFlag.Constructed) !== 0)) return s.get('ui.build.rule.on_built_ramp');
    if (ramps.length > 0) return s.get(ghost.rule === 'floor_or_open_supported' ? 'ui.build.rule.on_ramp' : 'ui.build.rule.on_ramp_floor');
    // A stair is not hung from the one above it: it is built on the stair below.
    if (ghost.rule === 'floor_over_open' && ghost.bad.some((t) => env.readers.map.kindAt(t) === TileKind.Open)) return s.get('ui.build.rule.stair_in_air');
    if (ghost.rule === 'floor_or_open_supported') {
      const kinds = ghost.bad.map((t) => env.readers.map.kindAt(t));
      if (kinds.some((k) => k === TileKind.StairsDown || k === TileKind.StairsUpDown)) return s.get('ui.build.rule.on_stair');
      if (kinds.includes(TileKind.StairsUp)) return s.get('ui.build.rule.on_stair_foot');
    }
    if (s.has(`ui.build.rule.${ghost.rule}`)) return s.get(`ui.build.rule.${ghost.rule}`);
  }
  if (reason === 'not_known') {
    const host = studyHostName(env.registry, typeId);
    if (host !== '') return s.get('ui.build.reason.not_known_at', { host });
  }
  if (s.has(`ui.build.reason.${reason}`)) return s.get(`ui.build.reason.${reason}`);
  return s.has(`reject.${reason}`) ? s.get(`reject.${reason}`) : s.get('ui.reject.unknown');
}

/** The item filter of a job input as words, with its count: "1 door", "2 blocks or logs". */
/**
 * A category filter's word, `ui.item.category.<category>` with each `/` a `.` (`food/meal` →
 * `ui.item.category.food.meal`, "meal"); a category with no row reads as its last part, `_` as spaces.
 */
export function categoryWord(strings: Strings, category: string): string {
  const key = `ui.item.category.${category.replace(/\//g, '.')}`;
  return strings.has(key) ? strings.get(key) : (category.split('/').pop() ?? '').replace(/_/g, ' ');
}

/** A tag filter's word, `ui.item.tag.<tag>` ("fuel"); a tag with no row reads as its id, `_` as spaces. */
export function tagWord(strings: Strings, tag: string): string {
  const key = `ui.item.tag.${tag}`;
  return strings.has(key) ? strings.get(key) : tag.replace(/_/g, ' ');
}

/** A material class filter's word, `ui.item.material_class.<class>` ("metal"); a class with no row reads as its id, `_` as spaces. */
export function materialClassWord(strings: Strings, materialClass: string): string {
  const key = `ui.item.material_class.${materialClass}`;
  return strings.has(key) ? strings.get(key) : materialClass.replace(/_/g, ' ');
}

/** A job's part names its materials up to this many: a list a recipe writes out, not one a property picks (what brews). */
const MATERIALS_NAMED = 5;

export function filterText(registry: Registry, filter: Readonly<Record<string, unknown>>, n: number, strings: Strings): string {
  // A built cage's part is a cage with its creature, never an empty one.
  if (filter['occupied'] === true) return strings.get('ui.item.caged_creature', { n });
  const items = registry.table<NamedRow>('items');
  const nameOf = (index: number): string => {
    const row = items.byIndex(index);
    return row === undefined ? '' : n === 1 ? row.name : row.plural ?? itemPlural(row.name);
  };
  let name = '';
  if (typeof filter['type'] === 'number') name = nameOf(filter['type']);
  else if (Array.isArray(filter['types'])) {
    // Several alternatives are each named, in the singular, as the build tool names them: "3 fiber, straw or reed".
    const types = filter['types'] as number[];
    const names = types.map((t) => (types.length === 1 ? nameOf(t) : items.byIndex(t)?.name ?? '')).filter((x) => x !== '');
    name = listText(strings, names, 'or');
  }
  else if (typeof filter['emptyContainer'] === 'string') name = strings.get('ui.item.empty_container', { item: itemName(registry, strings, filter['emptyContainer'], n) });
  else if (typeof filter['category'] === 'string') name = categoryWord(strings, filter['category']);
  else if (filter['edible'] === true) name = strings.get('ui.item.food');
  else if (filter['drinkable'] === true) name = strings.get('ui.item.drink');
  else if (typeof filter['tag'] === 'string') name = tagWord(strings, filter['tag']);
  if (name === '') name = strings.get(n === 1 ? 'ui.item.unnamed' : 'ui.item.unnamed_plural');
  const material = filter['materialId'];
  if (typeof material === 'number') {
    const m = registry.table<NamedRow>('materials').byIndex(material)?.name;
    const type = typeof filter['type'] === 'number' ? items.byIndex(filter['type']) : undefined;
    if (m !== undefined) name = type === undefined ? `${m} ${name}` : materialItemName(m, type, n);
  } else if (Array.isArray(filter['materialIds']) && filter['materialIds'].length > 0 && filter['materialIds'].length <= MATERIALS_NAMED && typeof filter['type'] === 'number') {
    name = `${listText(strings, (filter['materialIds'] as number[]).map((id) => registry.table<NamedRow>('materials').byIndex(id)?.name ?? ''), 'or')} ${name}`;
  } else if (typeof filter['materialClass'] === 'string') name = `${materialClassWord(strings, filter['materialClass'])} ${name}`;
  return `${n} ${name}`;
}

/** The item ids a filter names, for {@link whereMade}. */
function filterItemIds(registry: Registry, filter: Readonly<Record<string, unknown>>): string[] {
  const items = registry.table<NamedRow>('items');
  const ids: number[] = typeof filter['type'] === 'number' ? [filter['type']] : Array.isArray(filter['types']) ? (filter['types'] as number[]) : [];
  // An input named by a category alone (17's thread for a suture) is any item of it.
  const category = filter['category'];
  if (ids.length === 0 && typeof category === 'string') return registry.table<{ id: string; category?: string }>('items').ids().filter((id) => registry.table<{ id: string; category?: string }>('items').byId(id)?.category === category);
  return ids.map((i) => items.byIndex(i)?.id ?? '').filter((id) => id !== '');
}

/** 12 § Scarce materials, Only by name: the materials in stock that a filter would take, and leaves because it does not name them. */
function byNameInStock(registry: Registry, items: ItemsReader, filter: ItemFilterLike): string[] {
  const left = filter.excludeMaterialIds;
  if (left === undefined) return [];
  const all: ItemFilterLike = { ...filter };
  delete all.excludeMaterialIds;
  const materials = registry.table<NamedRow>('materials');
  return leftByName(registry, items, all).filter((m) => left.includes(m)).map((m) => materials.byIndex(m)?.name ?? '');
}

/** An item filter as 13's `countAvailable` takes it. */
type ItemFilterLike = Parameters<ItemsReader['countAvailable']>[0];

/** A job as the blocked-reason column reads it. */
export interface BlockedJob {
  /** The job's id, for 11's `unfoundInput` (a job without one is never read as out of reach). */
  readonly id?: number;
  readonly type: number;
  readonly blockedReason: string | null;
  readonly tool: string | null;
  /** The tick a job left alone is tried again (11 `retryTick`). */
  readonly retryTick?: number;
  readonly inputs: readonly { readonly filter: object; readonly count: number; readonly reserved?: readonly number[]; readonly delivered: readonly number[] }[];
  /** The job's data: a `threatened` job's hostile and its tile (`threatHostile`, `threatTile`). */
  readonly data?: Readonly<Record<string, unknown>>;
  /** What the job works on (11's `target`): where it lies, for the no-path help's bridge. */
  readonly target?: { readonly kind: string; readonly ref: number };
}

/** Where a job lies: its tile, its building's origin or its creature's or item's place; -1 when not known. */
function jobPlace(env: MessageEnv, job: BlockedJob): TileIndex {
  const target = job.target;
  if (target === undefined) return -1;
  if (target.kind === 'tile') return target.ref;
  if (target.kind === 'building') return buildingsOf(env.readers)?.get(target.ref)?.origin ?? -1;
  if (target.kind === 'entity') {
    const p = env.readers.entities.get(target.ref, C.Position);
    return p === undefined ? -1 : env.readers.map.index(p.x, p.y, p.z);
  }
  return -1;
}

/**
 * T-1477: a job with no stand tile (11 `jobs.standTiles`) whose place and its eight neighbours on its
 * level hold nothing a walker could stand on, forbidden traffic aside: a wall planned over the drop
 * of a slope, open air all round it. Its no-path help names that, not water, a door or rock.
 */
export function nothingToStandOn(env: MessageEnv, job: BlockedJob): boolean {
  if (job.id === undefined || !env.readers.has('11') || env.readers.of<JobsReader>('11').standTiles(job.id).length > 0) return false;
  const place = jobPlace(env, job);
  if (place < 0) return false;
  const map = env.readers.map;
  const { x, y, z } = map.unpack(place);
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (map.inBounds(x + dx, y + dy, z) && env.readers.pathing.passable(map.index(x + dx, y + dy, z), 'walker')) return false;
    }
  }
  return true;
}

/**
 * The building that keeps a wall from its engraver or smoother: every floor of its level beside it
 * that a dwarf might stand on is under a building nobody walks through (a chest, a cabinet). The one
 * straight before it, or else at a corner; null when there is none, or a floor is free.
 */
function standsBefore(env: MessageEnv, job: BlockedJob): { name: string; tile: TileIndex } | null {
  const map = env.readers.map;
  const place = job.target?.kind === 'tile' ? job.target.ref : -1;
  const buildings = buildingsOf(env.readers);
  if (place < 0 || buildings === null || !env.readers.has('pathing') || map.kindAt(place) !== TileKind.Wall) return null;
  const work = map.designationAt(place);
  if (work !== Designation.Smooth && work !== Designation.Engrave) return null;
  const { x, y, z } = map.unpack(place);
  let found: { name: string; tile: TileIndex } | null = null;
  for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    if (!map.inBounds(x + dx, y + dy, z)) continue;
    const tile = map.index(x + dx, y + dy, z);
    if (env.readers.pathing.passable(tile, 'walker')) return null;
    if (found !== null) continue;
    const view: ReturnType<BuildingsReader['get']> = buildings.get(buildings.at(tile));
    if (view !== undefined) found = { name: (env.registry.table<NamedRow>('buildings').byIndex(view.type)?.name ?? '').toLowerCase(), tile };
  }
  return found;
}

/** Of a job with {@link nothingToStandOn}: its place and all its neighbours on its level are undug (a dig planned inside the hill), so a floor is no help. */
function rockAllRound(env: MessageEnv, job: BlockedJob): boolean {
  const map = env.readers.map;
  const { x, y, z } = map.unpack(jobPlace(env, job));
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (map.inBounds(x + dx, y + dy, z) && map.kindAt(map.index(x + dx, y + dy, z)) !== TileKind.Wall) return false;
    }
  }
  return true;
}

/** Of a dig under a stair that lies under deep water or magma: the line that says so; null for any other job. */
function drownedStair(env: MessageEnv, job: BlockedJob): string | null {
  const { map } = env.readers;
  const place = jobPlace(env, job);
  if (place < 0 || map.designationAt(place) === Designation.None) return null;
  const { x, y, z } = map.unpack(place);
  if (!map.inBounds(x, y, z + 1)) return null;
  const over = map.index(x, y, z + 1);
  const kind = map.kindAt(over);
  if ((kind !== TileKind.StairsDown && kind !== TileKind.StairsUpDown) || map.fluidLevelAt(over) === 0 || env.readers.pathing.passable(over, 'walker')) return null;
  return env.strings.get((map.fluidAt(over) & FLUID_TYPE_BIT) !== 0 ? 'ui.jobs.reason_long.unreachable_flooded_magma' : 'ui.jobs.reason_long.unreachable_flooded', { x, y, z: z + 1 });
}

/** The designations that open a tile of rock to a walker. */
const DIG_MARKS: ReadonlySet<Designation> = new Set([Designation.Dig, Designation.StairsUp, Designation.StairsDown, Designation.StairsUpDown, Designation.Ramp]);

/**
 * `panels.md` § Jobs, *No path*: what stands between the job and those with its labor, or every dwarf
 * for a job that asks for none, with what opens the way when it is one thing ("No path: the door at
 * (12,8,z31) is locked. Unlock it to open the way."), both when it is two; null when the map cannot
 * tell, or more stands between. `from` names the dwarves who are to reach it, when not all of them are.
 */
export function noWayText(env: MessageEnv, job: BlockedJob, from?: readonly EntityId[]): string | null {
  const { readers, strings: s } = env;
  if (job.id === undefined || !readers.has('11') || !readers.has('10')) return null;
  const jobs = readers.of<JobsReader>('11');
  const map = readers.map;
  const labor = typeof job.data?.['labor'] === 'string' ? job.data['labor'] : env.registry.table<{ id: string; labor?: string }>('jobTypes').byIndex(job.type)?.labor ?? '';
  const workers = from ?? (labor === '' || labor === 'none' ? readers.of<DwarvesReader>('10').list() : jobs.workersWithLabor(labor));
  let starts = jobs.standTiles(job.id);
  if (starts.length === 0) {
    // Every place to stand is forbidden traffic, which its own barrier names.
    const place = jobPlace(env, job);
    if (place < 0) return null;
    const { x, y, z } = map.unpack(place);
    starts = SURROUND.flatMap(([dx, dy]) => (map.inBounds(x + dx, y + dy, z) && readers.pathing.passable(map.index(x + dx, y + dy, z), 'walker') ? [map.index(x + dx, y + dy, z)] : []));
  }
  // Done from its own tile (a floor smoothed, a stair cut down): a locked door on that very tile holds it.
  const own = jobs.standTiles(job.id).length === 0 && jobs.peek(job.id)?.workTile === 'at' ? barriersTo(readers, `at:${job.id}`, [jobPlace(env, job)], workers) : null;
  const found = own?.some((b) => (b.kind === 'door' || b.kind === 'alert') && b.tile === jobPlace(env, job)) === true ? own : barriersTo(readers, `${job.id}`, starts, workers);
  if (found === null || found.length > 2) return null;
  const parts = found.map((b) => barrierText(env, b));
  const [first, second] = parts as [string, string | undefined];
  if (second !== undefined) return s.get('ui.no_way.two', { first, second });
  const only = found[0] as Barrier;
  // Rock that is marked already wants no second mark: the dig has only to come to it.
  if (only.kind === 'rock' && DIG_MARKS.has(map.designationAt(only.tile))) return s.get('ui.no_way.one', { first, fix: s.get('ui.no_way.fix.rock_marked') });
  return s.get('ui.no_way.one', { first, fix: s.get(`ui.no_way.fix.${only.kind === 'level' && airBetween(readers, only) ? (only.to as TileIndex) < only.tile ? 'level_drop' : 'level_air' : only.kind}`) });
}

/**
 * 24 § Announcements and the log, No way home: the one thing between dwarves and home, and what opens it, when it is
 * no matter of rock and levels ("There is no floor at (12,8,z31). A Floor there is a bridge: [b] Constructions."); null else.
 */
export function betweenText(env: MessageEnv, from: TileIndex, home: readonly EntityId[]): string | null {
  const found = barriersTo(env.readers, `home:${from}`, [from], home);
  const only = found?.length === 1 ? found[0] as Barrier : undefined;
  if (only === undefined || only.kind === 'level' || only.kind === 'rock') return null;
  return `${capitalize(barrierText(env, only))}. ${env.strings.get(`ui.no_way.fix.${only.kind}`)}`;
}

/** The one locked door between dwarves and a place, and what opens it, or null when something else is between them as well, or instead. */
export function lockedBetween(env: MessageEnv, tile: TileIndex, from: readonly EntityId[]): string | null {
  const found = barriersTo(env.readers, `home:${tile}`, [tile], from);
  const only = found?.length === 1 ? found[0] as Barrier : undefined;
  return only?.kind === 'door' || only?.kind === 'alert' ? `${capitalize(barrierText(env, only))}. ${env.strings.get(`ui.no_way.fix.${only.kind}`)}` : null;
}

/** Whether the two levels of a `level` barrier have open air between them, where no stair can be cut (T-1768): one is built. */
function airBetween(readers: ReaderSet, b: Barrier): boolean {
  if (b.to === undefined) return false;
  const [low, high] = b.to < b.tile ? [b.to, b.tile] : [b.tile, b.to];
  const { x, y, z } = readers.map.unpack(low);
  return readers.map.unpack(high).z > z && readers.map.kindAt(readers.map.index(x, y, z + 1)) === TileKind.Open;
}

export const SURROUND = [[0, 0], [0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

/** One thing in the way, in words: "the door at (12,8,z31) is locked". */
function barrierText(env: MessageEnv, b: Barrier): string {
  const { x, y, z } = env.readers.map.unpack(b.tile);
  const type = b.building === 0 ? undefined : buildingsOf(env.readers)?.get(b.building)?.type;
  const what = type === undefined ? '' : (env.registry.table<NamedRow>('buildings').byIndex(type)?.name ?? '').toLowerCase();
  return env.strings.get(`ui.no_way.${b.kind}`, { x, y, z, what, to: b.to === undefined ? z : env.readers.map.unpack(b.to).z });
}

/**
 * The hostile a job remembers and where it stood, in words: "a cave crawler at (18,29,z21)"; '' when
 * the job remembers none (11 § Job steps: a threat's interruption).
 */
export function jobThreatText(env: MessageEnv, data: Readonly<Record<string, unknown>> | undefined): string {
  const hostile = data?.['threatHostile'];
  const tile = data?.['threatTile'];
  if (typeof hostile !== 'number' || typeof tile !== 'number' || tile < 0) return '';
  return threatAtText(env, hostile, tile);
}

/** A hostile and a tile in words: "a cave crawler at (18,29,z21)". */
export function threatAtText(env: MessageEnv, hostile: EntityId, tile: TileIndex): string {
  const c = env.readers.entities.get(hostile, C.Creature);
  const species = c === undefined ? undefined : env.registry.table<NamedRow>('creatures').byIndex(c.species);
  const name = species?.name ?? env.strings.get('ui.creature.unknown');
  const at = env.readers.map.unpack(tile);
  return env.strings.get('ui.jobs.threat_at', { creature: withArticle(env.strings, name), x: at.x, y: at.y, z: at.z });
}

/** 11 § Blocking and retry: the water that keeps everybody from a job, with its depth and place; null when no water does. */
export function underWaterText(env: MessageEnv, job: BlockedJob): JobBlockText | null {
  if (job.id === undefined || !env.readers.has('11')) return null;
  const { strings: s, readers } = env;
  const wet = readers.of<JobsReader>('11').underWater(job.id);
  if (wet === null) return null;
  const at = { ...readers.map.unpack(wet.tile), level: readers.map.fluidLevelAt(wet.tile) };
  const tool = s.has(`ui.jobs.tool.${job.tool ?? ''}`) ? s.get(`ui.jobs.tool.${job.tool ?? ''}`) : s.get('ui.jobs.tool.any');
  const input = wet.what === 'input' ? job.inputs[readers.of<JobsReader>('11').unfoundInput(job.id)] : undefined;
  const what = input === undefined ? '' : capitalize(filterText(env.registry, input.filter as Readonly<Record<string, unknown>>, Math.max(1, input.count - input.delivered.length - (input.reserved?.length ?? 0)), s));
  return { short: s.get('ui.jobs.reason.under_water', at), needs: s.get('ui.jobs.reason.under_water_cell'), long: s.get(`ui.jobs.reason_long.under_water.${wet.what}`, { ...at, tool, what }) };
}

/** 11 § Job steps, *Turned back*: what drove everybody off a job, and when somebody goes again. */
function turnedBackText(env: MessageEnv, job: BlockedJob): JobBlockText {
  const { strings: s, readers } = env;
  const danger = String(job.data?.['turnFrom'] ?? 'water');
  const foe = danger === 'foe' && readers.entities.alive(Number(job.data?.['threatHostile'] ?? 0)) ? jobThreatText(env, job.data) : '';
  const hours = Math.floor(Math.max(0, (job.retryTick ?? 0) - readers.calendar.tick) / TICKS_PER_HOUR);
  const params = { ...readers.map.unpack(Math.max(0, Number(job.data?.['turnTile'] ?? 0))), n: Number(job.data?.['turns'] ?? 0), what: foe,
    when: hours < 2 ? s.get('ui.jobs.turned_back.soon') : s.get('ui.jobs.turned_back.hours', { h: hours }) };
  return { short: s.get('ui.jobs.reason.turned_back'), long: s.get(`ui.jobs.reason_long.turned_back.${danger === 'foe' && foe === '' ? 'foe_gone' : danger}`, params) };
}

/** A blocked job's reason in words ({@link jobBlockText}). */
export interface JobBlockText {
  readonly short: string;
  readonly long: string;
  /** The missing input in a cell too narrow for `short`: "needs thread", "needs 3 logs". */
  readonly needs?: string;
  /** Nothing is short: the input waits to be brought, and the job opens by itself. */
  readonly coming?: true;
}

/**
 * A blocked job's reason: `short` for the jobs table's cell ("waiting: 1 stone"), `long` for the
 * selected job's line, which also says where to get the missing item ("— order at a carpenter's
 * workshop", "— dig down to rock: …") or what to do. The input named is the first that is short:
 * fewer units available (13 `countAvailable`) than it still needs beyond what is reserved and
 * delivered; when none is, the first that the job's retry does not find within reach (11
 * `unfoundInput`: "waiting: 1 barrel, out of reach"), else the first not yet delivered, which waits
 * to be brought.
 */
export function jobBlockText(env: MessageEnv, job: BlockedJob): JobBlockText {
  const s = env.strings;
  const reason = job.blockedReason ?? '';
  if (reason === 'turned_back') return turnedBackText(env, job);
  // 11 § Blocking and retry: what it waits for lies under water, or every place to stand for it does.
  const wet = reason === 'missing_input' || reason === 'no_tool' || reason === 'unreachable' ? underWaterText(env, job) : null;
  if (wet !== null) return wet;
  if (reason === 'missing_input') {
    const it = env.readers.has('13') ? env.readers.of<ItemsReader>('13') : null;
    const owed = (i: BlockedJob['inputs'][number]): number => i.count - i.delivered.length - (i.reserved?.length ?? 0);
    const had = (filter: ItemFilterLike): number => (filter as { occupied?: boolean }).occupied === true ? cagedInStock(env.readers, (filter as { materialId?: number }).materialId ?? 0) : it?.countAvailable(filter) ?? 0;
    const short = it === null ? undefined : job.inputs.find((i) => owed(i) > 0 && had(i.filter as ItemFilterLike) < owed(i));
    // 12 § Cloth kept for dressings: a build that keeps off the cloth (a pallet) and lacks its other choice says so.
    if (short !== undefined && job.data?.['clothKept'] === true) {
      const kept = keptDressings(env.readers.has('14') ? env.readers.of<BuildingsReader>('14') : null);
      return { short: s.get('ui.orders.status.cloth_kept', { n: clothInStock(env) }), long: s.get('ui.block.cloth_kept', { n: clothInStock(env), kept }) };
    }
    const input = short ?? job.inputs.find((i) => i.count - i.delivered.length > 0) ?? job.inputs[0];
    if (input !== undefined) {
      const filter = input.filter as Readonly<Record<string, unknown>>;
      if (short === undefined && it !== null) {
        // Every input is counted available: one the job's own retry cannot find lies out of reach.
        const far = job.id !== undefined && env.readers.has('11') ? job.inputs[env.readers.of<JobsReader>('11').unfoundInput(job.id)] : undefined;
        // 14 § Placement 2, Any material: what there is is left to a build that asks for it by name.
        if (far !== undefined && job.id !== undefined && env.readers.of<JobsReader>('11').leftToNamed(job.id)) {
          const text = s.get('ui.jobs.reason.left_to_named', { what: filterText(env.registry, far.filter as Readonly<Record<string, unknown>>, Math.max(1, owed(far)), s) });
          return { short: text, long: s.get('ui.jobs.reason_long.left_to_named', { text }) };
        }
        if (far !== undefined) {
          const text = s.get('ui.jobs.reason.input_out_of_reach', { what: filterText(env.registry, far.filter as Readonly<Record<string, unknown>>, Math.max(1, owed(far)), s) });
          return { short: text, long: s.get('ui.jobs.reason_long.input_out_of_reach', { text }) };
        }
        const text = s.get('ui.jobs.reason.to_be_brought', { what: filterText(env.registry, filter, Math.max(1, input.count - input.delivered.length), s) });
        return { short: text, long: text, coming: true };
      }
      const what = filterText(env.registry, filter, Math.max(1, owed(input)), s);
      const text = s.get('ui.jobs.reason.missing_input', { what });
      // Where it comes from is read only for the long line: the jobs table asks for the short one on every row.
      return {
        short: text,
        needs: s.get('ui.jobs.reason.needs', { what: what.replace(/^1 /, '') }),
        get long(): string {
          if (filter['occupied'] === true) return s.get('ui.block.advice', { text, advice: s.get('ui.advice.caged_creature') });
          // Of a material asked for by name, only who works it: a forge makes the iron door.
          const asked = typeof filter['materialId'] === 'number' ? env.registry.table<{ id: string }>('materials').byIndex(filter['materialId'])?.id : undefined;
          const source = sourceOf(env, filterItemIds(env.registry, filter), undefined, asked);
          const made = source.advice !== '' ? s.get('ui.block.advice', { text, advice: source.advice })
            : source.where === '' ? text : s.get('ui.block.order_at', { text, where: source.where });
          // 14 § Zones, Another kind of bed: one is to be made, and others lie in stock.
          const beds = job.target?.kind === 'building' ? otherBedsFor(env, job.target.ref) : null;
          const said = beds === null ? made : `${made.replace(/\.$/, '')}. ${beds.text}`;
          const named = it === null ? [] : byNameInStock(env.registry, it, filter as ItemFilterLike);
          return named.length === 0 ? said : s.get('ui.jobs.reason.by_name', { text: said.replace(/\.$/, ''), material: listText(s, named, 'and') });
        },
      };
    }
  }
  if (reason === 'no_tool') {
    // 03 § Sealed vaults: a pick job on wardstone waits for a deepsilver pick.
    const ward = typeof job.data?.['toolMaterial'] === 'number';
    if (ward) {
      const tool = s.get('ui.jobs.tool.ward_pick');
      return { short: s.get('ui.jobs.reason.no_tool', { tool }), long: s.get('ui.jobs.reason_long.ward_pick') };
    }
    const tool = s.has(`ui.jobs.tool.${job.tool ?? ''}`) ? s.get(`ui.jobs.tool.${job.tool ?? ''}`) : s.get('ui.jobs.tool.any');
    const short = s.get('ui.jobs.reason.no_tool', { tool });
    return { short, long: s.get('ui.jobs.reason_long.no_tool', { tool }) };
  }
  if (reason === 'threatened') {
    const what = jobThreatText(env, job.data);
    const short = s.get('ui.jobs.reason.threatened');
    if (what === '') return { short, long: s.get('ui.jobs.reason_long.threatened_any') };
    // A haul or a burial is held for the item it is to fetch, not for where it ends (11 § Blocked jobs).
    // So is the carry of a fallen dwarf, for where it lies (17 § Patients and hospitals).
    const fetches = typeof job.data?.['bedTile'] === 'number' || job.inputs.some((i) => {
      const id = (i.filter as { itemId?: number }).itemId;
      return id !== undefined && !i.delivered.includes(id);
    });
    return { short, long: s.get(fetches ? 'ui.jobs.reason_long.threatened_fetch' : 'ui.jobs.reason_long.threatened', { what }) };
  }
  if (reason === 'death_place') {
    // 11 § Blocking and retry, *Where one of us fell*.
    const place = job.id === undefined || !env.readers.has('11') ? null : env.readers.of<JobsReader>('11').deathPlaceOf(job.id);
    const short = s.get('ui.jobs.reason.death_place');
    if (place === null) return { short, long: s.get('ui.jobs.reason_long.death_place_any') };
    const left = place.how === 'leave' && place.until <= env.readers.calendar.tick;
    return { short, long: s.get(left ? 'ui.jobs.reason_long.death_place_left' : 'ui.jobs.reason_long.death_place', deathWaitWords(env, place)) };
  }
  if (reason === 'kept_out') {
    const threats = env.readers.has('18') ? env.readers.of<ThreatsReader>('18') : null;
    const kept = threats?.keptOutOf() ?? [];
    // With two caverns kept out of, the beasts of the one it lies in alone.
    const at = job.target?.kind === 'tile' ? job.target.ref : -1;
    const there = at < 0 ? [] : kept.filter((n) => [at, ...env.readers.map.neighbors(at)].some((t) => threats?.shutOff(n).has(t) === true));
    const beasts = [...new Set((there.length > 0 ? there : kept).flatMap((n) => threats?.aboutInCavern(n) ?? []))];
    const what = theBeasts(env.readers, env.registry, s, beasts);
    const many = beasts.length > 1 ? '_many' : '';
    return { short: s.get('ui.jobs.reason.kept_out'), long: s.get(job.data?.['keptInput'] === true ? `ui.jobs.reason_long.kept_out_input${many}` : `ui.jobs.reason_long.kept_out${many}`, { what }) };
  }
  if (reason === 'no_hunter') return fierceBlock(env, Number(job.data?.['animal'] ?? job.target?.ref ?? 0));
  if (reason === 'no_worker') {
    const laborId = env.registry.table<{ id: string; labor?: string }>('jobTypes').byIndex(job.type)?.labor ?? '';
    const labor = env.registry.table<NamedRow>('labors').byId(laborId)?.name;
    const short = s.get('ui.jobs.reason.no_worker');
    return { short, long: labor === undefined ? s.get('ui.jobs.reason_long.no_worker_any') : s.get('ui.jobs.reason_long.no_worker', { labor }) };
  }
  const short = s.has(`ui.jobs.reason.${reason}`) ? s.get(`ui.jobs.reason.${reason}`) : s.get('ui.jobs.reason.other');
  if (reason === 'unreachable') {
    const before = standsBefore(env, job);
    if (before !== null) {
      const building = withArticle(s, before.name);
      const { x, y } = env.readers.map.unpack(before.tile);
      return { short: s.get('ui.jobs.reason.behind', { building }), long: s.get('ui.jobs.reason_long.behind', { building: capitalize(building), x, y }) };
    }
    // 14 § Constructions, A span of floor: a job past a bridge that lands on a tree names the bridge.
    return {
      short,
      get long(): string {
        // 03 § Ice harvesting: ice far from the bank has no place above or beside it to be cut from.
        if (nothingToStandOn(env, job) && env.readers.map.designationAt(jobPlace(env, job)) === Designation.HarvestIce) return s.get('ui.jobs.reason_long.unreachable_ice');
        // T-1768: the stair it would be dug from is there, under water or magma.
        const drowned = drownedStair(env, job);
        if (drowned !== null) return drowned;
        if (nothingToStandOn(env, job)) return s.get(rockAllRound(env, job) ? 'ui.jobs.reason_long.unreachable_rock' : 'ui.jobs.reason_long.unreachable_footing');
        const landing = bridgeBlocking(env.registry, env.readers, jobPlace(env, job));
        if (landing === null) return noWayText(env, job) ?? s.get(joinedToHall(env.readers, jobPlace(env, job)) ? 'ui.jobs.reason_long.unreachable_walk' : 'ui.jobs.reason_long.unreachable');
        const { x, y, z } = env.readers.map.unpack(landing.floor);
        return s.get('ui.jobs.reason_long.unreachable_tree', { x, y, z, tree: landing.name === '' ? s.get('ui.kind.8') : landing.name });
      },
    };
  }
  const long = s.has(`ui.jobs.reason_long.${reason}`) ? s.get(`ui.jobs.reason_long.${reason}`) : short;
  return { short, long };
}

/**
 * The input a `waiting for <match>` reason names and how many of it can be used now, or null for
 * any other reason (the order list's "waiting for stone (0)", D-U5). With the recipe, a wait for the
 * container its output goes into (12 § Operation 3) is for an empty one, and `inUse` counts the rest.
 */
export function waitingFor(env: MessageEnv, reason: string | null, recipe?: WorkshopRecipe): { match: string; item: string; n: number; inUse?: number } | null {
  const waiting = reason === null ? null : /^waiting for (.+)$/.exec(reason);
  if (waiting === null) return null;
  const match = waiting[1] as string;
  const items = env.readers.has('13') ? env.readers.of<ItemsReader>('13') : null;
  const table = env.registry.table<NamedRow>('items');
  // An input with alternatives ("fiber|straw|reed") is named "fiber or straw or reed", and counts them all.
  let n = 0;
  for (const part of match.split('|')) if (items !== null && table.has(part)) n += items.countAvailable({ type: table.index(part) });
  const item = inputNamed(env, match, [recipe]);
  if (recipe?.container === undefined || recipe.container !== match) return { match, item, n };
  const empty = items?.countAvailable({ emptyContainer: match }) ?? 0;
  return { match, item: env.strings.get('ui.item.empty_container', { item }), n: empty, inUse: Math.max(0, n - empty) };
}

/**
 * 12 § Cloth kept for dressings: the first recipe of the same workshop that makes the same thing and
 * takes no cloth ("Bed (straw)" of "Bed"), or null.
 */
function clothlessTwin(env: MessageEnv, recipe: WorkshopRecipe): string | null {
  const cloth = (r: WorkshopRecipe): boolean => r.inputs.some((i) => i.match.split('|').includes('cloth'));
  const table = env.registry.table<WorkshopRecipe>('recipes');
  const twin = table.ids().map((id) => table.byId(id)).find((r) => r !== undefined && r.workshop === recipe.workshop && r.outputs[0]?.item === recipe.outputs[0]?.item && !cloth(r));
  return twin?.name ?? null;
}

/**
 * What an order lacks of one input, as the recipe takes it (`panels.md` § Add order): the input
 * named with the materials it takes ("iron or steel bar"), the units one craft needs, the units in
 * stock (available), and the units that exist but cannot be used: the fortress's own at the trade
 * depot, and those reserved, with the building the first one is reserved for.
 */
export interface InputLack {
  /** The input in the singular: "iron or steel bar". */
  readonly item: string;
  readonly need: number;
  readonly have: number;
  readonly depot: number;
  readonly reserved: number;
  /** The building whose job holds the first reserved unit ("Jeweler's workshop #1"), or ''. */
  readonly reservedAt: string;
  /** The input named for `n` units: "5 iron or steel bars". */
  readonly units: (n: number) => string;
  /**
   * A same-material input with enough units in stock but too few of any one material: each material
   * in stock with its units, most first ("1 nettle", "1 wool"); absent for any other lack.
   */
  readonly mixed?: readonly string[];
  /** An input of items marked to melt: with none, the lack names where they are marked. */
  readonly melt?: boolean;
  /**
   * T-1443: the material property the input asks for (`brewable`), and the units of the item in
   * stock whatever their material (98 plants, of which none brew); absent for an input with none.
   */
  readonly property?: string;
  readonly plain?: number;
  /** The input takes flux stone alone (steel's): limestone, dolomite, marble or chalk, no other stone. */
  readonly flux?: true;
}

/** T-1443: a lack's input as the line names it, its material property first: "brewable plant". */
export function lackItemName(env: MessageEnv, lack: Pick<InputLack, 'item' | 'property'>): string {
  if (lack.property === undefined) return lack.item;
  return env.strings.get('ui.block.property_item', { property: propertyWord(env.strings, lack.property), item: lack.item });
}

/** The plants in stock that do not brew, the most first, two at most, and some that do: "Turnip and cabbage do not brew; barley, dimcap and berries do." */
function brewsText(env: MessageEnv): string {
  const brews = brewByMaterial(env.registry);
  const materials = env.registry.table<NamedRow>('materials');
  const stock = [...env.readers.of<ItemsReader>('13').availableByMaterial({ types: [env.registry.table('items').index('plant_food')] })]
    .map(([index, n]) => ({ row: materials.byIndex(index), n })).filter((m) => m.row !== undefined && !brews.has(m.row.id))
    .sort((a, b) => b.n - a.n || (a.row?.id ?? '').localeCompare(b.row?.id ?? '')).slice(0, 2);
  return env.strings.get('ui.block.brews', { plants: capitalize(listText(env.strings, stock.map((m) => (m.row?.name ?? '').toLowerCase()), 'and')), n: stock.length });
}

/** A recipe input's material property as a word: "brewable", "magma-safe". */
export function propertyWord(s: Strings, property: string): string {
  const key = `ui.material_property.${property}`;
  return s.has(key) ? s.get(key) : property.replace(/_/g, ' ');
}

/** A recipe input's name with the materials its filter takes: "iron or steel bar", "glowstone rough gem", "metal bars". */
function inputName(env: MessageEnv, match: string, filter: ItemFilter, n: number, flagged?: string, listed = false): string {
  const s = env.strings;
  // Any item of a class, as the melt recipe takes it: "metal item marked to melt", never "metal any".
  if (match === 'any') {
    const any = s.get(n === 1 ? 'ui.orders.input.any_item' : 'ui.orders.input.any_items');
    const named = filter.materialClass === undefined ? any : `${materialClassWord(s, filter.materialClass)} ${any}`;
    return flagged === 'melt' ? s.get('ui.orders.input.to_melt', { what: named }) : named;
  }
  const materials = env.registry.table<NamedRow>('materials');
  const items = env.registry.table<NamedRow & { readonly category?: string }>('items');
  const ids = filter.materialIds ?? (filter.materialId === undefined ? undefined : [filter.materialId]);
  const plain = matchName(env.registry, match, n, s);
  // Several alternatives ("salt|honey|plant") keep their own names, or go by the materials alone the recipe lists ("nitre or brimstone"):
  // a material list before them would read as one of them.
  if (match.includes('|')) return listed && ids !== undefined && ids.length > 0 ? listText(s, ids.map((id) => materials.byIndex(id)?.name ?? ''), 'or') : plain;
  if (ids !== undefined && ids.length > 0) {
    const names = ids.map((id) => materials.byIndex(id)?.name ?? '').filter((name) => name !== '');
    const row = items.has(match) ? items.byId(match) : undefined;
    if (names.length === 1 && row !== undefined) return materialItemName(names[0] as string, row, n);
    return names.length === 0 ? plain : `${listText(s, names, 'or')} ${plain}`;
  }
  if (filter.materialClass !== undefined) return `${materialClassWord(s, filter.materialClass)} ${plain}`;
  return plain;
}

/** What names a recipe's input: a row of `inputs`, or of a study's `trial`. */
export type NamedInput = WorkshopRecipe['inputs'][number];

/**
 * A recipe's or a study's input for `n` units, with the materials it names (`panels.md` § Add order):
 * "sand load", "iron or steel bars", "nitre or brimstone" for alternatives that each stand for a
 * material; `plain` where the recipe takes any material ("load of soil").
 */
export function inputWords(env: MessageEnv | { readonly registry: Registry; readonly strings: Strings }, input: NamedInput, n: number, plain = matchName(env.registry, input.match, n, env.strings)): string {
  if (input.material === 'flux') return env.strings.get(n === 1 ? 'ui.orders.input.flux' : 'ui.orders.input.flux_many');
  const table = env.registry.table<NamedRow>('materials');
  const materials = input.materials ?? (input.material === undefined ? [] : [input.material]);
  if (materials.length === 0 || !materials.every((id) => table.has(id)) || input.match === 'any') return plain;
  if (input.match.includes('|')) return listText(env.strings, materials.map((id) => table.byId(id)?.name ?? id), 'or');
  const row = env.registry.table<NamedRow & { readonly category?: string }>('items').byId(input.match);
  if (row === undefined) return plain;
  if (materials.length === 1) return materialItemName(table.byId(materials[0] as string)?.name ?? '', row, n);
  return `${listText(env.strings, materials.map((id) => table.byId(id)?.name ?? id), 'or')} ${plain}`;
}

/** The input a reason or an event names by its match, in the words of the recipes that take it; the plain name when they differ, or none does. */
export function inputNamed(env: MessageEnv, match: string, recipes: readonly (WorkshopRecipe | undefined)[]): string {
  const plain = matchName(env.registry, match, 1, env.strings);
  const names = new Set(recipes.flatMap((recipe) => {
    const inputs = (recipe?.inputs ?? []).filter((input) => input.match === match);
    // Of two inputs of one item (bronze's copper bar and tin bar) the short one is meant.
    const short = inputs.length > 1 ? inputs.filter((input) => unitsFor(env.readers, env.registry, input) < input.count) : [];
    return (short.length > 0 ? short : inputs).map((input) => inputWords(env, input, 1, plain));
  }));
  return names.size === 1 ? [...names][0] as string : plain;
}

/**
 * 12 § Studies, Trials: a trial's input as it would be taken now, the cheapest material in stock named ("1 lead bar");
 * the input as it is when it names its material or takes several kinds of item, or none is in stock.
 */
export function trialInput(readers: ReaderSet, registry: Registry, input: WorkshopRecipe['inputs'][number]): WorkshopRecipe['inputs'][number] {
  if (!readers.has('13') || input.material !== undefined || input.materials !== undefined || input.match.includes('|') || !registry.table('items').has(input.match)) return input;
  const items = readers.of<ItemsReader>('13');
  const filter = leaveByName(registry, items, recipeInputFilter(registry, input, { recipe: 0 as WorkOrder['recipe'], remaining: 1, mode: 'once', threshold: 0, priority: 5, materialFilter: null }));
  if (items.availableByMaterial(filter).size < 2) return input;
  const [first] = cheapestMaterials(registry, items, filter, input.count);
  return first === undefined ? input : { ...input, material: registry.table<NamedRow>('materials').byIndex(first)?.id ?? '' };
}

/** The units in stock an input takes, of the materials it names. */
export function unitsFor(readers: ReaderSet, registry: Registry, input: NamedInput): number {
  if (!readers.has('13')) return 0;
  const items = readers.of<ItemsReader>('13');
  return items.countAvailable(leaveByName(registry, items, recipeInputFilter(registry, input, { recipe: 0 as WorkOrder['recipe'], remaining: 1, mode: 'once', threshold: 0, priority: 5, materialFilter: null })));
}

/**
 * 12 § Work orders: the ore an order waits for when there is none of it on the map, dug or in the rock, that the hall
 * knows of ("limonite"); null for any other wait.
 */
export function oreToFind(env: MessageEnv, reason: string | null, recipe: WorkshopRecipe | undefined): string | null {
  const material = oreWaitedFor(env, reason, recipe);
  return material === null ? null : unknownOre(env, { match: 'ore', material });
}

/** The same wait, for an ore that the hall has seen in the rock and nobody has marked to be dug: its name and the nearest tile of it; null for any other. */
export function oreUnmarked(env: MessageEnv, reason: string | null, recipe: WorkshopRecipe | undefined): { readonly ore: string; readonly tile: TileIndex; readonly x: number; readonly y: number; readonly z: number } | null {
  const material = oreWaitedFor(env, reason, recipe);
  const tile = material === null ? -1 : oreToMark(env.readers, env.registry, material);
  return material === null || tile < 0 ? null : { ore: oreName(env.registry, material), tile, ...env.readers.map.unpack(tile) };
}

/** The ore an order waits for with none of it on the map, dug, by its material; null for any other wait. */
function oreWaitedFor(env: MessageEnv, reason: string | null, recipe: WorkshopRecipe | undefined): string | null {
  const input = /^waiting for ore$/.test(reason ?? '') ? recipe?.inputs.find((i) => i.match === 'ore') : undefined;
  if (input?.material === undefined || !env.readers.has('13')) return null;
  const items = env.readers.of<ItemsReader>('13');
  const lying: ItemFilter = { type: env.registry.table('items').index('ore'), materialId: env.registry.table('materials').has(input.material) ? env.registry.table('materials').index(input.material) : -1 };
  // A caravan's ore is not the hall's.
  return items.countMatching(lying) > items.countMatching({ ...lying, requiredFlags: ItemFlag.Merchant }) ? null : input.material;
}

export function inputLack(env: MessageEnv, recipe: WorkshopRecipe, reason: string | null, order?: WorkOrder): InputLack | null {
  const waiting = reason === null ? null : /^waiting for (.+)$/.exec(reason);
  if (waiting === null) return null;
  // Two inputs of one item (bronze's copper bar and tin bar): the one that is short, not the first.
  for (const input of recipe.inputs) {
    const lack = input.match === waiting[1] ? inputLackOf(env, recipe, input, order) : null;
    if (lack !== null) return lack;
  }
  return null;
}

/** {@link inputLack} of one input of the recipe (T-1443: the idle note's, by the input it names). */
export function inputLackOf(env: MessageEnv, recipe: WorkshopRecipe, input: WorkshopRecipe['inputs'][number], order?: WorkOrder): InputLack | null {
  if (!env.readers.has('13')) return null;
  const items = env.readers.of<ItemsReader>('13');
  // 12's input filter: the order's material filter binds only the input the first output takes its material from.
  const of: WorkOrder = order ?? { recipe: 0 as WorkOrder['recipe'], remaining: 1, mode: 'once', threshold: 0, priority: 5, materialFilter: null };
  const first = recipe.outputs[0];
  const target = first !== undefined && 'from' in first.material ? first.material.index : 0;
  const bound = recipe.inputs.indexOf(input) === target ? of : { ...of, materialFilter: null };
  const filter = leaveByName(env.registry, items, leaveNamed(items, recipe, input, recipeInputFilter(env.registry, input, bound)));
  // The name gives the materials the recipe or the order names, not those a property picks (brewable, flux).
  const { materialProperty: _property, ...plainInput } = input;
  const named = recipeInputFilter(env.registry, input.material === 'flux' ? { ...plainInput, material: 'any' } : plainInput, bound);
  const have = items.countAvailable(filter);
  // Steel's stone is flux stone: any other in stock is no help, so the lack does not call it "stone".
  const flux = input.material === 'flux';
  const word = (n: number): string => flux ? env.strings.get(n === 1 ? 'ui.orders.input.flux' : 'ui.orders.input.flux_many') : inputName(env, input.match, named, n, input.flagged, input.materials !== undefined);
  const units = (n: number): string => `${n} ${word(n)}`;
  // Enough in stock of a same-material input but too few of each material: the materials there are.
  if (have >= input.count && input.sameMaterial === true) {
    const mixed = materialsInStock(env, items, filter, input.match);
    if (mixed.length === 0 || (mixed[0] as { n: number }).n >= input.count) return null;
    return { item: word(1), need: input.count, have, depot: 0, reserved: 0, reservedAt: '', units,
      mixed: mixed.map((m) => `${m.n} ${m.name}`) };
  }
  // Enough in stock: the wait is another (distinct items), told as before.
  if (have >= input.count) return null;
  const depot = items.countMatching({ ...filter, requiredFlags: ItemFlag.AtDepot }) - items.countMatching({ ...filter, requiredFlags: ItemFlag.AtDepot | ItemFlag.Merchant });
  const reserved = items.countMatching({ ...filter, requiredFlags: ItemFlag.Reserved });
  let reservedAt = '';
  if (reserved > 0 && env.readers.has('11')) {
    const jobs = env.readers.of<JobsReader>('11');
    for (const id of env.readers.entities.with(C.Item)) {
      const it = items.get(id);
      if (it === undefined || (it.flags & ItemFlag.Reserved) === 0 || it.reservedBy === 0) continue;
      if (items.countMatching({ ...filter, itemId: id }) === 0) continue;
      const job = jobs.get(it.reservedBy);
      if (job?.target.kind === 'building') reservedAt = buildingName(env, job.target.ref);
      break;
    }
  }
  const property = input.materialProperty;
  return { item: word(1), need: input.count, have, depot, reserved, reservedAt, units, ...(flux ? { flux: true as const } : {}), ...(input.flagged === 'melt' ? { melt: true } : {}),
    ...(property === undefined ? {} : { property, plain: items.countAvailable(named) }) };
}

/**
 * The materials of the units in stock that a filter takes, each with its units, most first (table
 * order between equals); a material's name drops the item's own name it ends in ("nettle thread"
 * of thread is "nettle").
 */
function materialsInStock(env: MessageEnv, items: ItemsReader, filter: ItemFilter, match: string): { name: string; n: number }[] {
  const materials = env.registry.table<NamedRow>('materials');
  const itemNames = match.split('|').map((id) => env.registry.table<NamedRow>('items').byId(id)?.name ?? '').filter((name) => name !== '');
  const out: { name: string; n: number }[] = [];
  for (const id of materials.ids()) {
    const materialId = materials.index(id);
    if (filter.materialId !== undefined && filter.materialId !== materialId) continue;
    if (filter.materialIds !== undefined && !filter.materialIds.includes(materialId)) continue;
    const choice: ItemFilter = { ...filter, materialId };
    delete choice.materialIds;
    const n = items.countAvailable(choice);
    if (n === 0) continue;
    const full = materials.byIndex(materialId)?.name ?? id;
    const own = itemNames.find((name) => full.endsWith(` ${name}`));
    out.push({ name: own === undefined ? full : full.slice(0, full.length - own.length - 1), n });
  }
  return out.sort((a, b) => b.n - a.n);
}

/**
 * An input's lack in words: "4 glowstone rough gems at the depot", "1 glowstone rough gem reserved
 * (Jeweler's workshop #1)", "needs 5 iron or steel bars, 3 in stock", "no iron or steel bar". The
 * units that cannot be used come first, since they are what the player can act on.
 */
export function lackText(strings: Strings, lack: InputLack): string {
  if (lack.mixed !== undefined) return strings.get('ui.orders.lack.one_material', { what: lack.units(lack.need), list: lack.mixed.join(', ') });
  if (lack.depot > 0) return strings.get('ui.orders.lack.depot', { what: lack.units(lack.depot) });
  if (lack.reserved > 0) {
    return lack.reservedAt === '' ? strings.get('ui.orders.lack.reserved', { what: lack.units(lack.reserved) })
      : strings.get('ui.orders.lack.reserved_at', { what: lack.units(lack.reserved), where: lack.reservedAt });
  }
  if (lack.have > 0) return strings.get('ui.orders.lack.short', { what: lack.units(lack.need), n: figure(lack.have) });
  return strings.get(lack.melt === true ? 'ui.orders.lack.none_melt' : 'ui.orders.lack.none', { item: lack.item });
}

/** Whether a lack's units exist but cannot be used (at the depot, reserved): then no step back is named. */
export function lackHeld(lack: InputLack): boolean {
  return lack.depot > 0 || lack.reserved > 0;
}

/**
 * The inputs an `out of reach <ids>` reason names (`12` § Operation 2: an order whose inputs exist
 * but none within reach of the workshop's worker is skipped for a while): "charcoal", "charcoal or
 * coal", with the material the recipe names, "sand load"; null for any other reason.
 */
export function outOfReach(env: MessageEnv, reason: string | null, recipe?: WorkshopRecipe): { match: string; item: string } | null {
  const far = reason === null ? null : /^out of reach (.+)$/.exec(reason);
  if (far === null) return null;
  const match = far[1] as string;
  return { match, item: inputNamed(env, match, [recipe]) };
}

/**
 * What a `material_kept <match> <material> <recipe>` reason names (`12` § Materials kept for orders:
 * an order whose input's units are all kept for another order): "rough gem", "glowstone", "Glowstone
 * lamp", or an idea of 10 § Inspiration by its name; null for any other reason.
 */
export function materialKept(env: MessageEnv, reason: string | null): { item: string; material: string; recipe: string; idea?: true; study?: true; byName?: true } | null {
  const kept = reason === null ? null : /^material_kept (\S+) (\S+) (\S*)$/.exec(reason);
  if (kept === null) return null;
  const material = env.registry.table<NamedRow>('materials').byId(kept[2] as string)?.name ?? (kept[2] as string);
  const item = matchName(env.registry, kept[1] as string, 1, env.strings);
  // 10 § Inspiration: kept for an idea, which goes by its name.
  const keeper = kept[3] as string;
  if (keeper === KEPT_FOR_NAME) return { item, material, recipe: '', byName: true };
  if (keeper.startsWith(KEPT_FOR_IDEA)) {
    const id = Number(keeper.slice(KEPT_FOR_IDEA.length));
    const idea = env.readers.has('10') ? env.readers.of<DwarvesReader>('10').inspirations().find((i) => i.id === id) : undefined;
    return { item, material, recipe: idea?.design.name ?? '', idea: true };
  }
  // 12 § Studies: kept for what a study under way will open, which goes by the study's name.
  if (keeper.startsWith(TRIAL_PREFIX)) {
    const name = env.registry.table<NamedRow>('studies').byId(keeper.slice(TRIAL_PREFIX.length))?.name;
    return { item, material, recipe: name ?? keeper, study: true };
  }
  return { item, material, recipe: env.registry.table<NamedRow>('recipes').byId(keeper)?.name ?? keeper };
}

/** The order that takes the rune vials a study waits for (`12` § Studies, A thing first), by its recipe's name; null for any other reason. */
export function thingFirst(env: MessageEnv, reason: string | null): string | null {
  const first = reason === null ? null : /^thing_first (\S+)$/.exec(reason);
  return first === null ? null : env.registry.table<NamedRow>('recipes').byId(first[1] as string)?.name ?? (first[1] as string);
}

/** The stones steel's flux may be, as a line names them: "chalk, dolomite, limestone or marble". */
function fluxNames(env: MessageEnv): string {
  const materials = env.registry.table<NamedRow & { readonly tags?: readonly string[] }>('materials');
  return listText(env.strings, materials.ids().map((id) => materials.byId(id)).filter((m) => m?.tags?.includes('flux') === true).map((m) => m?.name ?? '').sort(), 'or');
}

/** The cloth to be had (12 § Cloth kept for dressings: an order waiting on the kept cloth names it). */
export function clothInStock(env: MessageEnv): number {
  return env.readers.has('13') ? env.readers.of<ItemsReader>('13').countAvailable({ category: 'textile/cloth' }) : 0;
}

/** The edible units to be had (12 § Food kept for eating; 24 § Alerts' food lines count them so). */
export function foodInStock(env: MessageEnv): number {
  return env.readers.has('13') ? env.readers.of<ItemsReader>('13').countAvailable({ edible: true }) : 0;
}

/**
 * A season's eating for the fortress, as 24 § Alerts' food lines count it: `DAYS_PER_SEASON` days, a
 * unit for each `HINT_FOOD_DAYS_PER_ITEM` dwarves a day (`larder-days.ts`).
 */
export function foodNeed(env: MessageEnv): number {
  const population = env.readers.has('10') ? env.readers.of<{ population(): number }>('10').population() : 0;
  return foodFor(population, DAYS_PER_SEASON);
}

/**
 * A workshop order's waiting reason as words (`12` § Operation 3: "waiting for <input>"): the
 * reader's `isRunnable` reason, which names the input (`waiting for raw_stone`), or the fuel
 * shortage it reports as `missing_input`. With the order's recipe (and the order), a same-material
 * input with enough units but too few of one material says so: "Waiting for 2 threads of one
 * material (1 nettle, 1 wool, 1 flax)".
 */
export function workshopBlockText(env: MessageEnv, reason: string | null, recipe?: WorkshopRecipe, order?: WorkOrder): string {
  const s = env.strings;
  if (reason === null) return '';
  const far = outOfReach(env, reason, recipe);
  if (far !== null) return s.get('ui.block.out_of_reach', { item: far.item });
  const first = thingFirst(env, reason);
  if (first !== null) return s.get('ui.block.thing_first', { recipe: first });
  const kept = materialKept(env, reason);
  // A trial names no material and has no filter to set.
  const trial = recipe?.id.startsWith(TRIAL_PREFIX) === true;
  if (kept !== null) return s.get(kept.byName === true ? trial ? 'ui.block.material_by_name_trial' : 'ui.block.material_by_name' : kept.idea === true ? 'ui.block.material_kept_idea' : kept.study === true ? 'ui.block.material_kept_study' : 'ui.block.material_kept', { item: kept.item, material: kept.material, recipe: kept.recipe });
  // 12 § Cloth kept for dressings: the cloth there is, and how many dressings the fortress keeps.
  if (reason === CLOTH_KEPT) {
    const kept = keptDressings(env.readers.has('14') ? env.readers.of<BuildingsReader>('14') : null);
    const twin = recipe === undefined ? null : clothlessTwin(env, recipe);
    return twin === null ? s.get('ui.block.cloth_kept', { n: clothInStock(env), kept }) : s.get('ui.block.cloth_kept_twin', { n: clothInStock(env), kept, recipe: twin });
  }
  // 12 § Food kept for eating: the food there is, and the season's eating the fortress keeps.
  if (reason === FOOD_KEPT) {
    const kept = env.readers.has('12') ? env.readers.of<WorkshopsReader>('12').keptFood() : 0;
    return s.get('ui.block.food_kept', { n: foodInStock(env), kept });
  }
  const waiting = waitingFor(env, reason, recipe);
  if (waiting !== null) {
    const lack = recipe === undefined ? null : inputLack(env, recipe, reason, order);
    // T-1443: the units the recipe can take (material property and order filter included), and the
    // units of the item it cannot take for want of the property ("98 plants are not brewable").
    const other = lack?.property === undefined ? 0 : (lack.plain ?? 0) - lack.have;
    const ore = oreToFind(env, reason, recipe);
    if (ore !== null) return s.get('ui.block.ore_unknown', { item: waiting.item, n: lack?.have ?? waiting.n, ore });
    const seen = oreUnmarked(env, reason, recipe);
    if (seen !== null) return s.get('ui.block.ore_seen', { item: waiting.item, n: lack?.have ?? waiting.n, ore: seen.ore, x: seen.x, y: seen.y, z: seen.z });
    const text = (waiting.inUse ?? 0) > 0 ? s.get('ui.block.waiting_for_container', { item: waiting.item, n: waiting.inUse ?? 0 }) : lack?.mixed !== undefined ? s.get('ui.block.one_material', { what: lack.units(lack.need), list: lack.mixed.join(', ') })
      : lack?.property !== undefined && other > 0
        ? s.get('ui.block.waiting_for_property', { item: lackItemName(env, lack), n: lack.have, other, others: matchName(env.registry, waiting.match, other, s), property: propertyWord(s, lack.property) })
        : s.get('ui.block.waiting_for', { item: lack === null || (lack.property === undefined && lack.flux !== true) ? waiting.item : lackItemName(env, lack), n: lack?.have ?? waiting.n });
    if (lack?.flux === true) return s.get('ui.block.advice', { text, advice: s.get('ui.advice.flux', { stones: fluxNames(env) }) });
    // Where it comes from, as a blocked job's line says it (jobBlockText): stone says where the rock is.
    const source = sourceOf(env, waiting.match.split('|'), recipe?.inputs.find((input) => input.match === waiting.match)?.material);
    // A still among plants that do not brew says which do.
    if (lack?.property === 'brewable' && other > 0) return s.get('ui.block.advice', { text, advice: brewsText(env) });
    if (source.advice !== '') return s.get('ui.block.advice', { text, advice: source.advice });
    return source.where === '' ? text : s.get('ui.block.order_at', { text, where: source.where });
  }
  if (reason === 'missing_input') {
    const items = env.registry.table<NamedRow>('items');
    const fuels = items.ids().filter((id) => items.byId(id)?.tags?.includes('fuel') === true);
    const where = whereMade(env.registry, fuels, s, env.readers);
    return where === '' ? s.get('ui.block.fuel') : s.get('ui.block.order_at', { text: s.get('ui.block.fuel'), where });
  }
  return s.has(`ui.block.${reason}`) ? s.get(`ui.block.${reason}`) : s.get('ui.jobs.reason.other');
}

/** Why a gear or member chooser cannot open. */
export function militaryNoSquad(env: MessageEnv): string {
  return env.strings.get('ui.military.no_squad');
}

/**
 * An accepted trade request as the status line says it: who the trade waits for and why
 * ({@link tradeWait}, before the job exists: the dwarf it will be for), and, while paused,
 * "· [Space] resumes".
 */
export function brokerOnWay(env: MessageEnv, depotId: EntityId, paused: boolean): string {
  const text = tradeWait(env, depotId, true) ?? env.strings.get('ui.trade.wait.on_way', { who: env.strings.get('ui.trade.wait.the_broker') });
  return paused ? `${text} · ${env.strings.get('ui.depot.resume')}` : text;
}

/**
 * Who a waiting trade request waits for and why (`panels.md` § Depot, 20 § The session): the
 * depot's `trade` job's worker on the way, else the Broker it is for and what keeps them (asleep,
 * eating, at another job, a patient, sheltering, out of reach), else why no Broker holds it (on duty
 * with a squad, the trading labor off, none appointed) and whether any other dwarf can trade; with
 * no dwarf on the way and nothing else to say, that no one has taken the trade yet, and how many
 * goods are still being carried to the depot. `null` when no request waits at the depot (no job,
 * or the session is open). With `prospective`, a request about to be sent is read as its job will
 * be: for the Broker unless the Broker is on duty or has the labor off, who is then on the way.
 */
export function tradeWait(env: MessageEnv, depotId: EntityId, prospective = false): string | null {
  if (!env.readers.has('11') || !env.readers.has('20') || !env.readers.has('10')) return null;
  const session = env.readers.of<TradeReader>('20').session();
  // An open session whose screen is hidden: `[t]` shows it again.
  if (session !== null) return env.strings.get('ui.trade.wait.open', { who: traderName(env, session.traderId) });
  // A trade asked for before the caravan reached the depot (20 § The session).
  const active = env.readers.of<TradeReader>('20').activeCaravan();
  if (active?.tradeAsked === true && (active.depotId ?? depotId) === depotId) return tradeAskedLine(env, active);
  const job = env.readers.of<JobsReader>('11').byKey(`trade:${depotId}`);
  if (job === undefined && !prospective) return null;
  const assigned = job === undefined ? brokerFor(env) : typeof job.data['assignedWorker'] === 'number' ? job.data['assignedWorker'] : 0;
  return tradeWaitFor(env, job?.workerId ?? 0, assigned, typeof job?.workTile === 'number' ? job.workTile : -1, false, depotId, job === undefined,
    { brokerAway: job?.data['brokerAway'] === true });
}

/**
 * A trade asked for while the caravan walks to the depot (20 § The session): "Trade asked for: Thurid
 * Ironhand, the Broker, goes when the Wildwood reach the depot. [t] again forgets it." At the depot, with
 * every merchant unconscious, it says that, and that the trader goes when one wakes.
 */
export function tradeAskedLine(env: MessageEnv, caravan: { readonly civ: string; readonly merchantsDown?: true }): string {
  const broker = brokerFor(env);
  const who = broker === 0 ? env.strings.get('ui.trade.wait.a_trader') : traderName(env, broker);
  return env.strings.get(caravan.merchantsDown === true ? 'ui.trade.wait.merchants_down' : 'ui.trade.wait.asked', { who, civ: civName(caravan.civ, env.strings) });
}

/** A trader by name, the Broker as "{name}, the Broker,". */
function traderName(env: MessageEnv, id: EntityId): string {
  const name = env.readers.entities.get(id, C.Creature)?.name ?? '';
  return id === env.readers.of<DwarvesReader>('10').holder('broker') ? env.strings.get('ui.trade.wait.named_broker', { name }) : name;
}

/**
 * What the trade job says of itself (20 § The session): `brokerAway`, it was issued to any trading
 * dwarf because the Broker was asleep or far off at a need.
 */
export interface TradeJobFacts { readonly brokerAway: boolean }

/**
 * The words of {@link tradeWait} for a worker on the way (`workerId`), else the dwarf the job is
 * for (`assigned`, 0 for any trading dwarf). `late` reads them as the caravan leaves (20,
 * `TradeMissed`): a dwarf that was coming "did not reach the depot in time". `depotId` counts the
 * goods still being carried there; `prospective` reads a request not yet sent ({@link tradeWait}).
 */
export function tradeWaitFor(env: MessageEnv, workerId: EntityId, assigned: EntityId, workTile: TileIndex, late: boolean, depotId = 0, prospective = false,
  facts: TradeJobFacts = { brokerAway: false }): string {
  const s = env.strings;
  const hauls = depotId !== 0 && env.readers.has('20') ? env.readers.of<TradeReader>('20').depotHauls(depotId) : 0;
  // No dwarf has taken the trade: said so, with the goods still on their way to the depot.
  const notTaken = (): string => late
    ? s.get(hauls === 0 ? 'ui.trade.wait.late_any' : 'ui.trade.wait.late_hauls', { n: hauls })
    : s.get(hauls === 0 ? 'ui.trade.wait.not_taken' : 'ui.trade.wait.not_taken_hauls', { n: hauls });
  const dwarves = env.readers.of<DwarvesReader>('10');
  const broker = dwarves.holder('broker');
  const who = (id: EntityId): string => traderName(env, id);
  if (workerId !== 0) {
    if (late) return s.get('ui.trade.wait.late', { who: who(workerId) });
    return s.get(broker !== 0 && broker !== workerId ? 'ui.trade.wait.stand_in_on_way' : 'ui.trade.wait.on_way', { who: who(workerId) });
  }
  if (assigned !== 0 && env.readers.entities.alive(assigned)) return dwarfWait(env, assigned, who(assigned), workTile, late, prospective ? null : notTaken);
  // No Broker holds the job: why not, and whether another dwarf can trade.
  const combat = env.readers.has('16') ? env.readers.of<CombatReader>('16') : null;
  const free = (id: EntityId): boolean => id !== broker && combat?.onDuty(id) !== true && !dwarves.isChild(id);
  const others = env.readers.of<JobsReader>('11').workersWithLabor('trading').some(free);
  if (late && others) return notTaken();
  if (broker !== 0 && env.readers.entities.alive(broker)) {
    // The Broker is asleep or far off at a need: another trading dwarf takes the trade.
    if (facts.brokerAway && others) {
      const sleep = dwarves.activityText(broker) === 'sleep';
      const key = !sleep ? 'away_stand_in' : liesAsleep(env.readers.entities, env.readers.map, broker) ? 'asleep_stand_in' : 'to_bed_stand_in';
      return s.get(`ui.trade.wait.${key}`, { who: who(broker) });
    }
    const squad = combat?.onDuty(broker) === true ? combat.squadOf(broker) : undefined;
    if (squad !== undefined) return s.get(others ? 'ui.trade.wait.on_duty_stand_in' : 'ui.trade.wait.on_duty_nobody', { who: who(broker), squad: squad.name, free: others ? capitalize(freesSoldier(env, [broker])) : freesSoldier(env, [broker]) });
    if (!env.readers.of<JobsReader>('11').laborEnabled(broker, 'trading')) return s.get(others ? 'ui.trade.wait.labor_off_stand_in' : 'ui.trade.wait.labor_off_nobody', { who: who(broker) });
  }
  if (!others) return s.get('ui.trade.wait.nobody');
  return broker !== 0 ? notTaken() : `${notTaken()} ${s.get('ui.trade.wait.no_broker')}`;
}

/**
 * What keeps the dwarf a trade job is for from the depot, from its brain and health; with nothing
 * keeping them, `notTaken` (they have not taken it yet), or, for a request not yet sent, on the way.
 */
function dwarfWait(env: MessageEnv, id: EntityId, who: string, workTile: TileIndex, late: boolean, notTaken: (() => string) | null): string {
  const s = env.strings;
  const dwarves = env.readers.of<DwarvesReader>('10');
  const health = env.readers.has('17') ? env.readers.of<HealthReader>('17') : null;
  if (health !== null && !health.isConscious(id)) return s.get('ui.trade.wait.down', { who });
  const behavior = dwarves.behavior(id);
  if (behavior === 'patient' || health?.isPatient(id) === true) return s.get('ui.trade.wait.patient', { who });
  const pos = env.readers.entities.get(id, C.Position);
  if (workTile >= 0 && pos !== undefined && env.readers.has('pathing') &&
      !env.readers.pathing.reachable(env.readers.map.index(pos.x, pos.y, pos.z), workTile, 'walker')) return s.get('ui.trade.wait.unreachable', { who });
  if (behavior === 'retreat') return s.get('ui.trade.wait.sheltering', { who });
  if (behavior === 'flee') return s.get('ui.trade.wait.fleeing', { who });
  if (behavior === 'need' || behavior === 'social') {
    const activity = dwarves.activityText(id);
    // 10 § Sleeping: asleep lying where it sleeps; on the sleep errand before that, going to bed.
    const sleep = activity === 'sleep' ? (liesAsleep(env.readers.entities, env.readers.map, id) ? 'asleep' : 'to_bed') : null;
    const key = sleep ?? (activity === 'hunger' ? 'eating' : activity === 'thirst' ? 'drinking' : 'break');
    return s.get(late ? 'ui.trade.wait.late' : `ui.trade.wait.${key}`, { who });
  }
  if (late) return s.get('ui.trade.wait.late', { who });
  if (behavior === 'work' && env.readers.has('11') && env.readers.of<JobsReader>('11').forWorker(id) !== undefined) return s.get('ui.trade.wait.job', { who });
  return notTaken === null ? s.get('ui.trade.wait.on_way', { who }) : notTaken();
}

/** The Broker a trade job would be for now (20 § The session): alive, trading on, not on duty; else 0. */
function brokerFor(env: MessageEnv): EntityId {
  const broker = env.readers.of<DwarvesReader>('10').holder('broker');
  if (broker === 0 || !env.readers.entities.alive(broker) || !env.readers.of<JobsReader>('11').laborEnabled(broker, 'trading')) return 0;
  return env.readers.has('16') && env.readers.of<CombatReader>('16').onDuty(broker) ? 0 : broker;
}

export { pluralName };

/** A species' plural: its creature row's own (`creatures.md` § Plurals: "sheep", "deer"), else {@link pluralName} of its name. */
export function speciesPlural(row: { readonly name: string; readonly plural?: string } | undefined): string {
  return row?.plural ?? pluralName(row?.name ?? 'creature');
}

/** 21 § Arrival, Hunters on the way: what newcomers wait for: "10 wolves", "a bear". */
export function huntersText(strings: Strings, registry: Registry, species: number | string, n: number): string {
  const table = registry.table<{ id: string; name: string; plural?: string }>('creatures');
  const row = typeof species === 'string' ? table.byId(species) : table.byIndex(species);
  return n === 1 ? withArticle(strings, (row?.name ?? 'creature').toLowerCase()) : `${n} ${speciesPlural(row).toLowerCase()}`;
}

/**
 * 13 § Rot as the stocks panel and Look say it: the stage and the days left at the speed the item
 * rots now ("stale, rots in 4 days", "rotten, gone in 2 days", "fresh, not rotting here" when it
 * lies frozen, on a rack or dry in a bag); "keeps, never rots" for food with no rot timer (cured
 * meat, honey, aged cheese); '' for anything else with no rot timer.
 */
export function rotText(strings: Strings, outlook: RotOutlook | null, edible: boolean): string {
  if (outlook === null) return edible ? strings.get('ui.rot.keeps') : '';
  const stage = strings.get(outlook.stage >= 2 ? 'ui.rot.rotten' : outlook.stage === 1 ? 'ui.rot.stale' : 'ui.rot.fresh');
  const left = outlook.stage >= 2 ? outlook.toGone : outlook.toRot;
  if (left === null) return strings.get('ui.rot.not_now', { stage });
  const n = Math.max(1, Math.ceil(left / TICKS_PER_DAY));
  return strings.get(outlook.stage >= 2 ? 'ui.rot.gone_in' : 'ui.rot.rots_in', { stage, n });
}

/** An item's rot as {@link rotText} says it, read from 13. */
export function itemRotText(env: Omit<MessageEnv, 'registry'>, id: EntityId): string {
  if (!env.readers.has('13')) return '';
  const items = env.readers.of<ItemsReader>('13');
  const it = items.get(id);
  if (it === undefined) return '';
  return rotText(env.strings, items.rotOutlook(id), items.def(it.type)?.edible === true);
}

/** A dish as the hall names it (12 § Smoke, salt and the smokehouse): "honey feast", "rotten honey feast"; null for what is no dish. */
export function dishName(readers: ReaderSet, id: EntityId): string | null {
  return readers.has('12') ? readers.of<WorkshopsReader>('12').mealName(id) : null;
}

/** A stack as the log names it: its count and its name ("20 turnip", "10 turnip stew", "3 oak logs"). */
export function stackName(env: MessageEnv, id: EntityId): string {
  if (!env.readers.has('13')) return '';
  const items = env.readers.of<ItemsReader>('13');
  const it = items.get(id);
  if (it === undefined) return '';
  const meal = dishName(env.readers, id);
  const material = env.registry.table<NamedRow>('materials').byIndex(it.material)?.name ?? '';
  return `${it.count} ${corpseName(env, id) ?? meal ?? materialItemName(material, items.def(it.type) ?? { name: '' }, it.count)}`;
}

/**
 * 13 § Rot, miasma: the largest group of rotting units lying loose on the tiles, by place and by
 * material (or corpse species), with its first tile: what the miasma line and Mood's `Helps:` line
 * name ("4 rotten sweetroot" in "Farm plot #12"); null when none lies there.
 */
export function miasmaSource(env: MessageEnv, tiles: readonly TileIndex[]): { what: string; place: string; tile: TileIndex; food: boolean; item: EntityId } | null {
  if (!env.readers.has('13')) return null;
  const { readers, registry, strings } = env;
  const items = readers.of<ItemsReader>('13');
  const groups = new Map<string, { place: string; tile: TileIndex; n: number; material: string; species: string | null; item: EntityId }>();
  const seen = new Set<number>();
  for (const tile of tiles) {
    for (const id of items.at(tile)) {
      if (seen.has(id)) continue;
      seen.add(id);
      const it = items.get(id);
      if (it === undefined || it.rotStage !== 2 || it.containerId !== 0) continue;
      const corpse = readers.entities.get(id, C.Corpse);
      const species = corpse === undefined ? null : registry.table<NamedRow>('creatures').byIndex(corpse.species)?.name ?? '';
      const material = dishName(readers, id)?.replace(/^rotten /, '') ?? registry.table<NamedRow>('materials').byIndex(it.material)?.name ?? '';
      const place = itemPlace(env, tile);
      const key = `${place}|${species === null ? `m:${material}` : `c:${species}`}`;
      const g = groups.get(key) ?? { place, tile, n: 0, material, species, item: id };
      g.n += it.count;
      groups.set(key, g);
    }
  }
  let best: { place: string; tile: TileIndex; n: number; material: string; species: string | null; item: EntityId } | null = null;
  for (const g of groups.values()) if (best === null || g.n > best.n) best = g;
  if (best === null) return null;
  const what = best.species === null
    ? strings.get('announce.miasma_rotten', { n: best.n, material: best.material })
    : strings.get(best.n === 1 ? 'announce.miasma_corpse' : 'announce.miasma_corpses', { n: best.n, species: best.species });
  return { what, place: best.place, tile: best.tile, food: best.species === null, item: best.item };
}

/**
 * Where an item lies, as a log line names it after "in": its stockpile ("Stockpile #2 (Food)"),
 * another zone ("Dining hall #1"), the building on the tile ("Wagon #1"), else "the open" outdoors
 * and "the halls" indoors.
 */
export function itemPlace(env: MessageEnv, tile: TileIndex): string {
  const map = env.readers.map;
  if (tile < 0 || tile >= map.w * map.h * map.d) return env.strings.get('ui.place.halls');
  const b = buildingsOf(env.readers);
  if (b !== null) {
    const zone = b.zoneAt(tile);
    if (zone !== 0) {
      const type = b.zone(zone)?.type;
      return type === 'stockpile' ? stockpileName(env, zone) : zoneName(env, zone);
    }
    const building = b.at(tile);
    if (building !== 0) return buildingName(env, building);
  }
  return env.strings.get(map.isOutdoor(tile) ? 'ui.place.open' : 'ui.place.halls');
}

/**
 * The zone or building nearest a tile, as a line names it after "near" (05 § Fire, the lightning
 * note): its stockpile by name ("Stockpile #2 (Food)"), another zone ("Pasture #1") or a building
 * ("Wagon #1"), searched in squares of growing size around the tile out to `radius` tiles, each
 * square on the tile's level, then the level above, then the level below. Null when none is so near.
 */
export function nearestPlace(env: MessageEnv, tile: TileIndex, radius: number): string | null {
  const b = buildingsOf(env.readers);
  const map = env.readers.map;
  if (b === null || tile < 0 || tile >= map.w * map.h * map.d) return null;
  const { x, y, z } = map.unpack(tile);
  const named = (i: TileIndex): string | null => {
    const zone = b.zoneAt(i);
    if (zone !== 0) return b.zone(zone)?.type === 'stockpile' ? stockpileName(env, zone) : zoneName(env, zone);
    const building = b.at(i);
    return building === 0 ? null : buildingName(env, building) || null;
  };
  for (let r = 0; r <= radius; r += 1) {
    for (const dz of [0, 1, -1]) {
      for (let dy = -r; dy <= r; dy += 1) {
        // The square's edge: a whole row at its top and bottom, its two ends between.
        for (let dx = -r; dx <= r; dx += Math.abs(dy) === r || r === 0 ? 1 : 2 * r) {
          if (!map.inBounds(x + dx, y + dy, z + dz)) continue;
          const name = named(map.index(x + dx, y + dy, z + dz));
          if (name !== null) return name;
        }
      }
    }
  }
  return null;
}
