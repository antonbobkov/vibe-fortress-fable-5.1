/** Who a raid is for (27 § The grudge book): the dead a place has not answered for, whoever sits in its cage, and who in the hall was close to them. And what goes out of the hall with a miner. */

import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import type { DwarvesReader } from '@systems/dwarves/reader';
import type { ItemsReader } from '@systems/items';
import { placeKind, type LostDwarf, type PlaceView, type SortieOrder, type SortiesReader } from '@systems/sorties';
import { holdsTool } from '../job-wait';
import { deadText } from './grudge-words';
import type { SortieWords } from './words';

const PICK = 'tool/pick';

const openLines = (readers: ReaderSet, place: string): readonly { readonly held: boolean; readonly dead: readonly LostDwarf[] }[] =>
  readers.of<SortiesReader>('27').grudges().filter((l) => l.place === place && l.closed === undefined && l.dead !== undefined).map((l) => ({ held: l.kind === 'kin_held', dead: l.dead ?? [] }));

/** The dead of the open lines against a place. */
export const unavenged = (readers: ReaderSet, place: string): readonly LostDwarf[] => openLines(readers, place).filter((l) => !l.held).flatMap((l) => l.dead);

/** Whether a raid there is for somebody, dead or in the cage: no goods are weighed against that. */
export const forSomebody = (readers: ReaderSet, place: string): boolean => openLines(readers, place).length > 0;

/** "Those who killed Dain Pinehammer and Wilrun Hollowroot sit there."; '' for nobody, or where nobody sits any more. */
export function killersText(ctx: SortieWords, place: PlaceView): string {
  const dead = unavenged(ctx.readers, place.key);
  if (dead.length === 0 || place.empty !== undefined) return '';
  const people = ['camp', 'hold', 'steading'].includes(placeKind(ctx.registry, place.kind).ground);
  return ctx.strings.get(`ui.send_sortie.killers.${people ? 'people' : 'beasts'}`, { names: deadText(ctx.strings, dead) });
}

/** "Dain's friend", "wed to Dain": what one who may go is to those the raid is for; '' for nothing. The one he was wed to before a friend. */
export function closeText(ctx: SortieWords, id: EntityId, place: string): string {
  const all = openLines(ctx.readers, place).flatMap((l) => l.dead).filter((d) => d.id !== id);
  const ties = ctx.readers.entities.get(id, C.Relationships);
  const wed = all.find((d) => ties?.spouse === d.id);
  const one = wed ?? all.find((d) => d.friends.includes(id));
  return one === undefined ? '' : ctx.strings.get(`ui.send_sortie.close.${wed === undefined ? 'friend' : 'wed'}`, { name: one.name.split(' ')[0] ?? one.name });
}

/** That the miner of an order goes off with the last pick anybody at home could dig with; '' for any other. A soldier's is no help: he drills with it. */
export function lastPickText(ctx: SortieWords, miner: EntityId, order: Pick<SortieOrder, 'members' | 'hands'>): string {
  const { readers } = ctx;
  if (!readers.has('13')) return '';
  const items = readers.of<ItemsReader>('13');
  if (!holdsTool(ctx, items, miner, PICK) || items.countAvailable({ category: PICK }) > 0) return '';
  const combat = readers.has('16') ? readers.of<CombatReader>('16') : null;
  const stays = readers.of<DwarvesReader>('10').list().filter((id) => !order.members.includes(id) && !order.hands.includes(id) && combat?.squadOf(id) === undefined);
  return stays.some((id) => holdsTool(ctx, items, id, PICK)) ? '' : ctx.strings.get('ui.send_sortie.last_pick');
}
