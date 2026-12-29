/**
 * What the hall lacks and a far place may hold (27 § What the hall lacks; `ui-screens/panels.md` §
 * Our raids): what its open ideas are short of (10 § Inspiration), then iron, copper and cloth while it
 * has none, then the rare goods it has none of, then
 * what its site lacks (02 § What a site has and lacks). A place is judged by what the hall has been told of it alone.
 */

import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { DwarvesReader } from '@systems/dwarves';
import { goodCovers } from '@systems/embark/signatures';
import type { ItemsReader } from '@systems/items';
import { goodAnswers, materialAnswers, type PlaceView, type SortiesReader, type SortOfGood } from '@systems/sorties';
import { makerName, needNoun, shortOf } from '../inspiration';
import { rareWord } from '../place-lines';
import type { Strings } from '../strings';

export interface WantsContext {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
  /** The goods the hall's site lacks: material ids, classes and signature words. */
  siteLacks?(): readonly string[];
}

export interface Want {
  /** "brimstone". */
  readonly word: string;
  /** "for Tova's staff"; '' for what the site lacks. */
  readonly why: string;
  covers(good: SortOfGood): boolean;
}

interface MaterialLike { readonly id: string; readonly name: string; readonly class: string; readonly tags?: readonly string[] }
interface ItemLike { readonly id: string; readonly name: string; readonly tags?: readonly string[] }

/** The most a line names of what the hall has none of, besides what its open ideas want. */
const LACKS_NAMED = 5;

export function hallWants(ctx: WantsContext): readonly Want[] {
  const { readers, registry, strings } = ctx;
  const materials = registry.table<MaterialLike>('materials');
  const items = registry.table<ItemLike>('items');
  const out: Want[] = [];
  const ideas = readers.has('10') ? readers.of<DwarvesReader>('10').inspirations?.() ?? [] : [];
  for (const idea of ideas) {
    if (idea.state === 'working') continue;
    const maker = makerName(readers, strings, idea.dwarfId).split(' ')[0] ?? '';
    const thing = (items.byId(idea.design.type)?.name ?? idea.design.type).toLowerCase();
    for (const need of shortOf(idea)) {
      const parts = need.match.split('|');
      out.push({
        word: need.material === undefined ? needNoun(ctx, need) : (materials.byId(need.material)?.name ?? need.material).toLowerCase(),
        why: strings.get('ui.sorties.want_for', { maker, thing }),
        covers: (good) => good.good !== undefined && (need.material === undefined || good.material === need.material)
          && parts.some((part) => part === good.good || items.byId(good.good ?? '')?.tags?.includes(part) === true),
      });
    }
  }
  const stock = readers.has('13') ? readers.of<ItemsReader>('13') : null;
  const had = stock === null ? [] : Array.from(stock.availableByMaterial({}).keys(), (index) => materials.byIndex(index)).filter((m): m is MaterialLike => m !== undefined);
  // What a hall cannot do without comes before what is rare: iron, copper and cloth, while it has none. Metal to work is bars or ore: the picks and bolts of the wagon are made already.
  const kinds = registry.table('items');
  const metal = stock === null ? [] : Array.from(stock.availableByMaterial({ types: ['bar', 'ore'].filter((id) => kinds.byId(id) !== undefined).map((id) => kinds.index(id)) }).keys(), (index) => materials.byIndex(index)?.id ?? '');
  const basics: Want[] = [];
  for (const id of ['iron', 'copper']) {
    if (stock !== null && !metal.some((m) => materialAnswers(id, m, registry))) basics.push({ word: (materials.byId(id)?.name ?? id).toLowerCase(), why: '', covers: (good) => goodAnswers(id, good, registry) });
  }
  if (stock !== null && items.byId('cloth') !== undefined && stock.countAvailable({ types: [registry.table('items').index('cloth')] }) === 0) {
    basics.push({ word: (items.byId('cloth')?.name ?? '').toLowerCase(), why: '', covers: (good) => good.good === 'cloth' });
  }
  out.push(...basics);
  const room = LACKS_NAMED - basics.length;
  // 27 § What the hall lacks: what the traders have ears for too.
  const rare = readers.has('27') ? readers.of<SortiesReader>('27').lacks() : [];
  for (const lack of rare.slice(0, room)) out.push({ word: rareWord(strings, registry, lack), why: '', covers: (good) => goodAnswers(lack, good, registry) });
  let named = Math.min(rare.length, room);
  for (const lack of ctx.siteLacks?.() ?? []) {
    const isIt = (m: MaterialLike | undefined): boolean => m !== undefined && goodCovers(lack, m as never) > 0;
    if (!materials.ids().some((id) => isIt(materials.byId(id))) || had.some(isIt) || rare.includes(lack) || named >= room) continue;
    named += 1;
    out.push({ word: strings.has(`ui.site.good.${lack}`) ? strings.get(`ui.site.good.${lack}`) : (materials.byId(lack)?.name ?? lack.replace(/_/g, ' ')).toLowerCase(), why: '', covers: (good) => isIt(materials.byId(good.material ?? '')) });
  }
  return out.filter((want, k) => out.findIndex((w) => w.word === want.word) === k);
}

/** The first of the wants a place is said to answer. */
export function wantMet(wants: readonly Want[], place: PlaceView): Want | undefined {
  return wants.find((want) => (place.goods ?? []).some((good) => want.covers(good)));
}

/** "We lack: brimstone (for Tova's staff), flux"; '' for nothing. */
export function wantsLine(strings: Strings, wants: readonly Want[]): string {
  if (wants.length === 0) return '';
  return strings.get('ui.sorties.we_lack', { list: wants.map((w) => (w.why === '' ? w.word : strings.get('ui.sorties.want', { want: w.word, why: w.why }))).join(', ') });
}
