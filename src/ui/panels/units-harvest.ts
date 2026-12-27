/**
 * 10 § The harvest evening in the Units panel (`ui-screens/panels.md` § Units, The harvest evening): its line over
 * the dwarves while it is offered or called, and the page that counts what has come in and takes the answer.
 */

import type { Rect } from '@render/cellbuffer';
import type { ReaderSet } from '@core/readers';
import type { DwarvesReader, HarvestView } from '@systems/dwarves';
import { cropWord, harvestWantWord } from '../harvest-lines';
import { capitalize, listText } from '../messages';
import type { Surface } from '../surface';
import type { PanelContext } from './context';
import type { IdeaRow } from './units-ideas';
import { drawFeastPage } from './units-midwinter';

type Ctx = Pick<PanelContext, 'readers' | 'registry' | 'strings'>;

/** This year's harvest evening while it may be answered, or null. */
export function harvestOf(readers: ReaderSet): HarvestView | null {
  return readers.has('10') ? readers.of<Partial<DwarvesReader>>('10').harvest?.() ?? null : null;
}

/** Its line in the panel: what is asked, or how it stands. */
export function harvestLine(ctx: Ctx, harvest: HarvestView): string {
  const s = ctx.strings;
  const text = s.get(`ui.units.harvest.${harvest.state}`, { n: harvest.days });
  if (harvest.state === 'declined') return text;
  const wanting = harvest.wants.filter((w) => !w.met).map((w) => s.get(`ui.harvest.short.${w.id}`));
  return `${text} ${wanting.length === 0 ? s.get('ui.harvest.everything') : s.get('ui.harvest.still', { list: listText(s, wanting, 'and') })}`;
}

/** The page's rows in their groups: when it is; what it asks, and what is in; what it takes; what it pays. */
export function harvestRows(ctx: Ctx, harvest: HarvestView): IdeaRow[][] {
  const s = ctx.strings;
  const lacking = harvest.wants.filter((w) => !w.met).length;
  const names = (kinds: readonly string[]): string => listText(s, kinds.map((kind) => cropWord(ctx.registry, kind)), 'and');
  const asks: IdeaRow[] = [{
    text: s.get('ui.harvest.asks'), tone: 'text',
    right: lacking === 0 ? s.get('ui.inspiration.all_here') : s.get('ui.inspiration.missing', { n: lacking }), rightTone: lacking === 0 ? 'good' : 'bad',
  }];
  for (const want of harvest.wants) {
    const text = harvestWantWord(s, want);
    const need = want.kinds ?? want.need;
    const have = Math.min(want.have, need);
    asks.push({ text: s.get(want.met ? 'ui.inspiration.has' : 'ui.inspiration.lacks', { text }), tone: want.met ? 'text' : 'bad', hang: 2, right: s.get('ui.harvest.of', { have, need }), rightTone: want.met ? 'good' : 'bad' });
    if (want.id === 'crops') {
      asks.push({ text: s.get('ui.harvest.basket', { n: want.need }), tone: 'dim', indent: 2 });
      if (harvest.crops.length > 0) {
        const come = harvest.crops.map((c) => s.get('ui.harvest.crop', { kind: cropWord(ctx.registry, c.kind), n: c.have }));
        asks.push({ text: s.get('ui.harvest.come', { list: listText(s, come, 'and') }), tone: 'dim', indent: 2 });
      }
      if (!want.met && harvest.could.length > 0) asks.push({ text: s.get('ui.harvest.could', { list: names(harvest.could) }), tone: 'dim', indent: 2 });
    } else if (!want.met) asks.push({ text: s.get(`ui.harvest.how.${want.id}`), tone: 'dim', indent: 2 });
  }
  asks.push({ text: s.get('ui.harvest.counted'), tone: 'dim' });
  return [
    [
      { text: s.get('ui.harvest.title'), tone: 'key' },
      { text: capitalize(s.get('ui.harvest.when', { n: harvest.days })), tone: 'dim' },
      { text: s.get(`ui.harvest.state.${harvest.state}`), tone: 'text' },
    ],
    asks,
    [
      { text: s.get('ui.harvest.takes', { n: harvest.drinks, logs: harvest.logs }), tone: 'text' },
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
