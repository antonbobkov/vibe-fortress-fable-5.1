/**
 * 10 § The harvest evening in the Units panel (`ui-screens/panels.md` § Units, The harvest evening): its line over
 * the dwarves while it is offered or called, and the page that counts what has come in and takes the answer.
 */

import type { Rect } from '@render/cellbuffer';
import { dayOfSeasonOf, seasonOf, SEASON_NAMES } from '@core/calendar';
import type { ReaderSet } from '@core/readers';
import type { DwarvesReader, HarvestView } from '@systems/dwarves';
import { HARVEST_LAST_DAY } from '@systems/dwarves/constants';
import type { ItemsReader } from '@systems/items';
import { harvestPlace, harvestShort, harvestWantWord } from '../harvest-lines';
import { cropsForOther } from '../order-materials';
import { capitalize, listText } from '../messages';
import type { Surface } from '../surface';
import type { PanelContext } from './context';
import type { IdeaRow } from './units-ideas';
import { calmRow, drawFeastPage } from './units-midwinter';

type Ctx = Pick<PanelContext, 'readers' | 'registry' | 'strings'>;

/** This year's harvest evening while it may be answered, or null. */
export function harvestOf(readers: ReaderSet): HarvestView | null {
  return readers.has('10') ? readers.of<Partial<DwarvesReader>>('10').harvest?.() ?? null : null;
}

/** Its line in the panel: what is asked, or how it stands. */
export function harvestLine(ctx: Ctx, harvest: HarvestView): string {
  const s = ctx.strings;
  const text = s.get(`ui.units.harvest.${harvest.state === 'called' && harvest.days === 0 ? 'called_today' : harvest.state}`, { n: harvest.days });
  if (harvest.state === 'declined') return text;
  const wanting = harvest.wants.filter((w) => !w.met).map((w) => (w.kind === undefined ? w.id : `${w.id}:${w.kind}`));
  return `${text} ${wanting.length === 0 ? s.get('ui.harvest.everything') : s.get('ui.harvest.still', { list: harvestShort(ctx.registry, s, wanting) })}`;
}

/** The last day to sow a crop of the fields for it, or that it is past, and what stands there. */
function sowWords({ readers, strings: s }: Ctx, lacks: number, { by, stands }: { readonly by: number; readonly stands: number }): string {
  if (stands >= lacks) return s.get('ui.harvest.how.enough');
  if (by < 0) return s.get(stands > 0 ? 'ui.harvest.how.late_some' : 'ui.harvest.how.late', { n: stands });
  if (by <= readers.calendar.tick) return s.get('ui.harvest.how.sow_today');
  const date = s.get('ui.harvest.date', { n: dayOfSeasonOf(by), season: s.get(`ui.season.${SEASON_NAMES[seasonOf(by)] ?? 'spring'}`) });
  return s.get(stands > 0 ? 'ui.harvest.how.sow_rest' : 'ui.harvest.how.sow', { n: stands, date });
}

/** The crops that make a drink the cellar had not: those in the store, else those there is seed for. */
function brewWords(ctx: Ctx, cellar: readonly string[]): string {
  const store = cropsForOther(ctx, cellar, 'plant_food');
  const crops = store.length > 0 ? store : cropsForOther(ctx, cellar, 'seed');
  return ctx.strings.get(`ui.harvest.how.brew_${store.length > 0 ? 'store' : crops.length > 0 ? 'seed' : 'none'}`, { crops: listText(ctx.strings, crops, store.length > 0 ? 'and' : 'or') });
}

/** The page's rows in their groups: when it is; what it asks, and what is in; what it takes; what it pays. */
export function harvestRows(ctx: Ctx, harvest: HarvestView): IdeaRow[][] {
  const s = ctx.strings;
  const lacking = harvest.wants.filter((w) => !w.met).length;
  const asks: IdeaRow[] = [{
    text: s.get('ui.harvest.asks'), tone: 'text',
    right: lacking === 0 ? s.get('ui.inspiration.all_here') : s.get('ui.inspiration.missing', { n: lacking }), rightTone: lacking === 0 ? 'good' : 'bad',
  }, { text: s.get('ui.harvest.counted'), tone: 'dim' }];
  for (const want of harvest.wants) {
    const text = harvestWantWord(ctx.registry, s, want);
    const have = Math.min(want.have, want.need);
    asks.push({ text: s.get(want.met ? 'ui.inspiration.has' : 'ui.inspiration.lacks', { text }), tone: want.met ? 'text' : 'bad', hang: 2, right: s.get('ui.harvest.of', { have, need: want.need }), rightTone: want.met ? 'good' : 'bad' });
    if (want.met) continue;
    if (want.sow !== undefined) { asks.push({ text: sowWords(ctx, want.need - have, want.sow), tone: want.sow.by < 0 && want.sow.stands < want.need - have ? 'bad' : 'dim', indent: 2 }); continue; }
    const drinks = listText(s, harvest.cellar.map((kind) => (ctx.registry.table<{ id: string; name: string }>('materials').byId(kind)?.name ?? kind).toLowerCase()), 'and');
    asks.push({ text: s.get(want.id === 'crop' && want.wild === true ? 'ui.harvest.how.wild' : want.id === 'brew' && drinks === '' ? 'ui.harvest.how.brew_any' : `ui.harvest.how.${want.id}`, { drinks }), tone: 'dim', indent: 2 });
    if (want.id === 'brew') asks.push({ text: brewWords(ctx, harvest.cellar), tone: 'dim', indent: 2 });
  }
  return [
    [
      { text: s.get('ui.harvest.title'), tone: 'key' },
      { text: capitalize(s.get(harvest.days === 0 ? 'ui.harvest.tonight' : 'ui.harvest.when', { n: harvest.days })), tone: 'dim' },
      ...calmRow(ctx, harvest.state === 'called', harvest.days, { season: 'autumn', day: HARVEST_LAST_DAY }),
      ...(harvest.place === undefined ? [] : [{ text: harvestPlace(ctx, harvest.place.indoors, harvest.place.tile, harvest.place.blocker), tone: harvest.place.indoors === '' ? 'dim' as const : 'bad' as const }]),
      { text: s.get(`ui.harvest.state.${harvest.state}`, { kinds: harvestShort(ctx.registry, s, harvest.wants.filter((w) => w.id === 'crop').slice(0, 1).map((w) => `crop:${w.kind ?? ''}`)) || s.get('ui.harvest.stores') }), tone: 'text' },
    ],
    asks,
    [
      { text: s.get('ui.harvest.takes', { n: harvest.drinks, m: ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').count('drink') : 0, logs: harvest.logs }), tone: 'text' },
      { text: s.get('ui.harvest.winter'), tone: 'dim' },
    ],
    [
      { text: s.get(harvest.full ? 'ui.harvest.stands.full' : 'ui.harvest.stands.some'), tone: harvest.full ? 'good' : 'value' },
      { text: s.get('ui.harvest.pays'), tone: 'text' },
      { text: s.get('ui.harvest.no_harm'), tone: 'dim' },
    ],
  ];
}

/** The page in the panel's place, its answers under it as buttons. */
export function drawHarvestPage(s: Surface, whole: Rect, ctx: Ctx, harvest: HarvestView, keys: { yes(): void; no(): void; back(): void }): void {
  drawFeastPage(s, whole, ctx, harvest.state, harvestRows(ctx, harvest), keys);
}
