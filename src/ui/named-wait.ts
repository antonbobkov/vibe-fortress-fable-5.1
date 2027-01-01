/**
 * 13 § Artifacts, A named piece first: an artifact of ours or a fallen foe's that waits for room in a stockpile is told of
 * once, a day after it began to wait. One that no stockpile takes at all is among the loose goods (`loose-goods.ts`).
 * Presentation only.
 */

import { ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { MessageEnv } from './messages';
import { itemShown } from './panels/look';

const WAITS = 'named_waits:';
const TOLD = 'named_told:';

/** The day's look: the first piece not yet told of that waited yesterday too; `told` keeps since when each waits, and which were told (`onceTold`). */
export function namedWaitNews(env: MessageEnv, told: string[]): { readonly text: string; readonly itemId: EntityId; readonly tile: TileIndex } | null {
  const { readers, strings } = env;
  if (!readers.has('13')) return null;
  const items = readers.of<ItemsReader>('13');
  const day = Math.floor(readers.calendar.tick / TICKS_PER_DAY);
  const waiting = items.artifactItems().filter((id) => ((items.get(id)?.flags ?? ItemFlag.Merchant) & ItemFlag.Merchant) === 0 &&
    items.haulState(id) === 'full' && itemShown(readers, id) && !told.includes(`${TOLD}${id}`));
  const since = new Map(told.filter((k) => k.startsWith(WAITS)).map((k): [number, number] => {
    const [id, from] = k.slice(WAITS.length).split(':').map(Number);
    return [id ?? 0, from ?? day];
  }));
  for (let k = told.length - 1; k >= 0; k -= 1) if (told[k]?.startsWith(WAITS) === true) told.splice(k, 1);
  const due = waiting.find((id) => (since.get(id) ?? day) < day);
  for (const id of waiting) if (id !== due) told.push(`${WAITS}${id}:${since.get(id) ?? day}`);
  if (due === undefined) return null;
  told.push(`${TOLD}${due}`);
  const tile = items.tileOf(due);
  return { itemId: due, tile, text: strings.get('announce.named_waits', { name: items.get(due)?.name ?? '', ...readers.map.unpack(tile) }) };
}
