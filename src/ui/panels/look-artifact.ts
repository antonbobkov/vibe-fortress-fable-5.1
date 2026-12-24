/**
 * An artifact in the item view, in plain words (13 § Artifacts; 24 § Inspection): where it came from,
 * its strength, every trait and its quirk with their points and sentences, who bears it and what it
 * has done. Nothing an artifact does is anywhere but in its rows' sentences.
 */

import { OLDER_THAN_THE_HALL } from '@core/artifacts';
import { TICKS_PER_YEAR } from '@core/constants';
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { Strings } from '../strings';

export interface ArtifactLine { readonly text: string; readonly tone: 'text' | 'dim' }

/** The lines, each fact dim or not; empty for an item that is no artifact. */
export function artifactLines(readers: ReaderSet, strings: Strings, itemId: EntityId): ArtifactLine[] {
  const art = readers.entities.get(itemId, C.Item)?.art;
  const parts = art === undefined || !readers.has('13') ? null : readers.of<ItemsReader>('13').artifactParts(itemId);
  if (art === undefined || parts === null) return [];
  const say = (key: string, params: Record<string, string | number> = {}): string => strings.get(`ui.look.artifact.${key}`, params);
  const out: ArtifactLine[] = [];
  const year = Math.floor(art.fromTick / TICKS_PER_YEAR) + 1;
  if (art.fromTick === OLDER_THAN_THE_HALL) out.push({ text: say('from.ruin', { from: art.from ?? '' }), tone: 'dim' });
  else out.push({ text: say(`from.${art.road}`, { year, from: art.from ?? say(`by.${art.road}`) }), tone: 'dim' });
  out.push({
    text: parts.quirk === undefined ? say('strength', { n: parts.strength, traits: parts.traitPoints })
      : say('strength_quirk', { n: parts.strength, traits: parts.traitPoints, quirk: parts.quirk.name, points: parts.quirk.points }),
    tone: 'text',
  });
  for (const part of [...parts.traits, ...(parts.quirk === undefined ? [] : [parts.quirk])]) out.push({ text: say('part', { name: part.name, points: part.points, line: part.line }), tone: 'text' });
  const bearer = (art.bearerId ?? 0) === 0 ? undefined : readers.entities.get(art.bearerId as EntityId, C.Creature)?.name;
  out.push({ text: bearer === undefined ? say('borne_by_none') : say('borne_by', { name: bearer }), tone: 'text' });
  if (parts.byOrder) out.push({ text: say(parts.quirk === undefined ? 'by_order_price' : 'by_order_quirk'), tone: 'dim' });
  const kills = art.kills ?? 0;
  const bearers = art.bearers ?? [];
  if (kills > 0) out.push({ text: say('kills', { n: kills }), tone: 'dim' });
  if (bearers.length > 0) out.push({ text: say('bearers', { names: bearers.join(', ') }), tone: 'dim' });
  return out;
}
