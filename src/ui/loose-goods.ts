/**
 * Costly goods that lie about because no stockpile takes them (24 § Announcements and the log, Loose
 * and costly): cut gems by the bench, a dead raider's sword in the yard. Asked once a day; told once a
 * season, when some have lain for `LOOSE_GOODS_DAYS`. Presentation only.
 */

import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { EntityId, Tick } from '@core/types';
import type { ItemsReader } from '@systems/items';
import { capitalize, listText, materialItemName, type MessageEnv } from './messages';
import { LOOSE_GOODS_DAYS, LOOSE_GOODS_KINDS, LOOSE_GOODS_WORTH } from './constants';

/** What the line remembers: since when each such thing lies loose, by id, and when it was last told. */
export interface LooseGoods {
  since: [EntityId, Tick][];
  told?: Tick;
}

interface Row { readonly id: string; readonly name: string; readonly plural?: string; readonly category?: string }

/** The fortress's things of worth that lie on the ground with no stockpile to go to, by id. */
function looseNow(env: MessageEnv): EntityId[] {
  const { readers } = env;
  if (!readers.has('13')) return [];
  const items = readers.of<ItemsReader>('13');
  return readers.entities.with(C.Item, C.Position).filter((id) => {
    const it = readers.entities.get(id, C.Item);
    return it !== undefined && it.containerId === 0 && it.carriedBy === 0 && !readers.entities.has(id, C.Corpse) && items.haulState(id) === 'no_stockpile' && items.value(id) >= LOOSE_GOODS_WORTH;
  });
}

/** The day's look: what is remembered from now on, and the line with the first thing it tells of, or null. */
export function looseGoods(env: MessageEnv, before: LooseGoods | null, tick: Tick): { readonly state: LooseGoods | null; readonly line: { readonly text: string; readonly itemId: EntityId } | null } {
  const lies = looseNow(env);
  const since = new Map(before?.since ?? []);
  const state: LooseGoods = { since: lies.map((id): [EntityId, Tick] => [id, since.get(id) ?? tick]), ...(before?.told === undefined ? {} : { told: before.told }) };
  const long = state.since.filter(([, from]) => tick - from >= LOOSE_GOODS_DAYS * TICKS_PER_DAY).map(([id]) => id);
  if (long.length === 0 || (state.told !== undefined && tick - state.told < DAYS_PER_SEASON * TICKS_PER_DAY)) return { state: lies.length === 0 && state.told === undefined ? null : state, line: null };
  state.told = tick;
  // The kinds that lie there, those of most pieces first.
  const items = env.registry.table<Row>('items');
  const kinds = new Map<number, number>();
  for (const id of long) {
    const it = env.readers.entities.get(id, C.Item);
    if (it !== undefined) kinds.set(it.type, (kinds.get(it.type) ?? 0) + it.count);
  }
  const words = [...kinds].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([type, n]) => `${n} ${materialItemName('', { ...(items.byIndex(type) as Row), name: (items.byIndex(type) as Row).name.toLowerCase() }, n)}`);
  const shown = words.length > LOOSE_GOODS_KINDS ? [...words.slice(0, LOOSE_GOODS_KINDS - 1), env.strings.get('announce.loose_goods.more')] : words;
  const pieces = [...kinds.values()].reduce((sum, n) => sum + n, 0);
  return { state, line: { itemId: long[0] as EntityId, text: env.strings.get(pieces === 1 ? 'announce.loose_goods.one' : 'announce.loose_goods', { things: capitalize(listText(env.strings, shown, 'and')) }) } };
}
