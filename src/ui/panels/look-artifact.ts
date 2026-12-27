/**
 * An artifact in the item view (13 § Artifacts; 24 § Inspection): the rows pinned on top in place of
 * an item's own, from its quality to its place. What it does stands only in the sentences of its
 * rows. The drawing is `look.ts`'s; the rows are made here, so their order and words are tested
 * without a screen.
 */

import { inVault } from '@systems/combat/equipment';
import { OLDER_THAN_THE_HALL } from '@core/artifacts';
import { TICKS_PER_YEAR } from '@core/constants';
import { C, ItemFlag } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { inUseBy } from '@systems/items/item-effects';
import { zoneName } from '../messages';
import type { Strings } from '../strings';
import { markFigure } from './context';
import { stringSpans, type Span } from './look-links';

/** The colour of a row's words: `sum` is `artifact_gold`, the rest the theme's. */
export type ArtifactTone = 'text' | 'dim' | 'value' | 'bad' | 'sum';

export interface ArtifactRow {
  readonly spans: readonly Span[];
  readonly tone: ArtifactTone;
  /** What stands at the row's right end, in its tone (a number of points). */
  readonly right?: string;
  /** Cells the row's words start in from the left, on every line of it. */
  readonly indent: number;
  /** Cells its second and later lines start in. */
  readonly hang: number;
}

/** The names and links the rows need from the view. */
export interface ArtifactWords {
  /** The row's words for its quality ("fine"). */
  readonly quality: string;
  /** The stone set in it, as any item's enchantment is said; null without one. */
  readonly enchant: string | null;
  /** A creature by name, a link when it is in sight. */
  creature(id: EntityId): readonly Span[];
}

/** The year a tick lies in, as the game counts it (from 1). */
export function yearOfTick(tick: number): number {
  return Math.floor(tick / TICKS_PER_YEAR) + 1;
}

/** Who bears an artifact now, 0 for nobody. */
export function bearerOf(readers: ReaderSet, itemId: EntityId): EntityId {
  const id = readers.entities.get(itemId, C.Item)?.art?.bearerId ?? 0;
  return id !== 0 && readers.entities.has(id, C.Creature) ? id : 0;
}

/** The dwarf an artifact that is nobody's yet is to be fetched for, 0 for none (16 § Bearing an artifact, Fetched first). */
export function fetchedFor(readers: ReaderSet, itemId: EntityId): EntityId {
  return readers.has('16') ? readers.of<CombatReader>('16').fetchedFor(itemId) : 0;
}

/** Whether it is nobody's yet: a ruin's or a lost caravan's that no dwarf has taken up, no trader's and no foe's. */
export function nobodys(readers: ReaderSet, itemId: EntityId): boolean {
  const it = readers.entities.get(itemId, C.Item);
  if (it === undefined || it.carriedBy !== 0 || (it.flags & (ItemFlag.Merchant | ItemFlag.AtDepot | (inVault(it) ? 0 : ItemFlag.Foreign))) !== 0) return false;
  const record = readers.of<ItemsReader>('13').artifactList?.().find((r) => r.itemId === itemId);
  return record !== undefined && record.held !== true;
}

/** The kind of furniture an artifact is ("chair"), which stands in a room and is borne by nobody; null for any other artifact. */
export function standsInRooms(readers: ReaderSet, itemId: EntityId): string | null {
  const it = readers.entities.get(itemId, C.Item);
  const def = it === undefined || !readers.has('13') ? undefined : readers.of<ItemsReader>('13').def(it.type);
  return def?.category.startsWith('furniture/') === true ? def.name : null;
}

/** Where a piece of furniture is set up: its tile, and the room it is in (0: none); `at` null while it lies about. */
export function standsAt(readers: ReaderSet, itemId: EntityId): { readonly zone: EntityId; readonly tile: number; readonly at: { x: number; y: number; z: number } | null } {
  const b = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  const tile = b?.holderTile(itemId) ?? -1;
  return tile < 0 || b === null ? { zone: 0, tile, at: null } : { zone: b.zoneAt(tile), tile, at: readers.map.unpack(tile) };
}

/** Who uses it with no order, 0 for nobody: a plain one is kit like any other to a squad (16 § Bearing an artifact, Unasked). */
export function userOf(readers: ReaderSet, itemId: EntityId): EntityId {
  const id = readers.entities.get(itemId, C.Item)?.carriedBy ?? 0;
  return id !== 0 && readers.entities.get(id, C.Creature)?.faction === 'fortress' && inUseBy(readers.entities, id, itemId) ? id : 0;
}

/**
 * Whom an artifact is from. A captain's is worded here and not read from the item: saves from before
 * the goblins had their name (T-1565) hold the old one.
 */
export function artifactFrom(strings: Strings, art: { readonly road: string; readonly from?: string }): string {
  const by = strings.get(`ui.look.artifact.by.${art.road}`);
  return art.road === 'captain' ? by : art.from ?? by;
}

/**
 * The rows in groups, a line drawn between two: what it is and does; who bears it; where it is from
 * and what it has done. Null for an item that is no artifact.
 */
export function artifactRows(readers: ReaderSet, strings: Strings, itemId: EntityId, words: ArtifactWords): ArtifactRow[][] | null {
  const art = readers.entities.get(itemId, C.Item)?.art;
  const items = art === undefined || !readers.has('13') ? null : readers.of<ItemsReader>('13');
  const parts = items?.artifactParts(itemId) ?? null;
  if (art === undefined || items === null || parts === null) return null;
  const say = (key: string, params: Record<string, string | number> = {}): string => strings.get(`ui.look.artifact.${key}`, params);
  const row = (text: string, tone: ArtifactTone = 'text', more: Partial<ArtifactRow> = {}): ArtifactRow => ({ spans: [{ text }], tone, indent: 0, hang: 2, ...more });
  const under = { indent: 2, hang: 2 };

  const does: ArtifactRow[] = [
    row(say('worth', { quality: words.quality, value: markFigure(items.value(itemId)) })),
    row(say('strength'), 'sum', { right: String(parts.strength) }),
  ];
  for (const part of parts.traits) does.push(row(part.name, 'value', { right: String(part.points) }), row(part.line, 'text', under));
  if (parts.quirk !== undefined) does.push(row(parts.quirk.name, 'bad', { right: String(parts.quirk.points) }), row(parts.quirk.line, 'text', under));
  if (words.enchant !== null) does.push(row(words.enchant));
  if (art.of !== undefined) does.push(row(say('likeness', { of: art.of })));

  const bearer = bearerOf(readers, itemId);
  const user = bearer === 0 ? userOf(readers, itemId) : 0;
  const borne: ArtifactRow[] = [bearer + user === 0 ? row(say('borne_by_none')) : { ...row(''), spans: stringSpans(strings, `ui.look.artifact.${user === 0 ? 'borne_by' : 'in_use_by'}`, { name: words.creature(bearer || user) }) }];
  if (bearer + user === 0 && nobodys(readers, itemId)) {
    const forId = fetchedFor(readers, itemId);
    if (forId !== 0) borne.push({ ...row('', 'text', under), spans: stringSpans(strings, 'ui.look.artifact.fetch_for', { name: words.creature(forId) }) });
    borne.push(row(say('nobodys'), 'dim', under));
  }
  if (user !== 0) borne.push(row(say('in_use_why'), 'dim', under));
  // Furniture is borne by nobody: where it stands, or how it is set up.
  const type = standsInRooms(readers, itemId);
  if (type !== null) {
    const { zone, at } = standsAt(readers, itemId);
    borne.length = 0;
    if (at === null) borne.push(row(say('not_set_up')), row(say('set_up_how', { type }), 'dim', under));
    else borne.push(row(zone === 0 ? say('stands', { at: strings.get('ui.stocks.art.at', at) }) : say('stands_in', { place: zoneName({ readers, strings }, zone) })));
  }
  if (parts.byOrder && type === null) borne.push(row(say(parts.quirk === undefined ? 'by_order_price' : 'by_order_quirk'), 'dim', under));

  // The one who bears it now is the last of the names it keeps: named above, not among those before.
  const names = (art.bearers ?? []).slice();
  const now = bearer === 0 ? undefined : readers.entities.get(bearer, C.Creature)?.name;
  const count = names.length;
  if (now !== undefined && names[count - 1] === now) names.pop();
  const from = artifactFrom(strings, art);
  const past: ArtifactRow[] = [row(art.fromTick === OLDER_THAN_THE_HALL ? say('from.ruin', { from }) : say(`from.${art.road}`, { year: yearOfTick(art.fromTick), from }))];
  const deeds = [...((art.kills ?? 0) > 0 ? [say('kills', { n: art.kills ?? 0 })] : []), ...(count > 0 ? [say('bearers', { n: count })] : [])];
  if (deeds.length > 0) past.push(row(deeds.join(' · ')));
  if (names.length > 0) past.push(row(say('before', { names: names.reverse().join(', ') }), 'dim'));
  return [does, borne, past];
}
