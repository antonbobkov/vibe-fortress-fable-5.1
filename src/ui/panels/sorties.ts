/**
 * Our raids: the far places the hall has heard of (`ui-screens/panels.md` § Our raids; 27 § What the hall
 * knows). The nearest first, each with its road, who holds it and what is said to lie there.
 */

import type { Rect } from '@render/cellbuffer';
import type { KeyPress } from '@platform/input';
import type { PlaceView, SortiesReader } from '@systems/sorties';
import { acceleratorOf } from '../keymap';
import { placeGoods, placeHeldBy, placeRoad, placeTitle } from '../place-lines';
import type { Surface } from '../surface';
import { label, scrolledBody, scrollKey, scrollView, separator, wrapLabel, type ScrollView } from '../widgets';
import type { PanelContext } from './context';

export class SortiesPanel {
  /** The panel scrolls as a whole, as Threats does. */
  readonly view: ScrollView = scrollView();

  key(ctx: PanelContext, press: KeyPress): boolean {
    if (acceleratorOf(press) === 'w' && ctx.farMap !== undefined) {
      ctx.farMap('');
      return true;
    }
    return scrollKey(this.view, press);
  }
}

export function drawSortiesPanel(s: Surface, rect: Rect, panel: SortiesPanel, ctx: PanelContext): void {
  scrolledBody(s, rect, panel.view, (on, all) => drawPlaces(on, all, ctx));
}

function drawPlaces(s: Surface, rect: Rect, ctx: PanelContext): number {
  const t = s.theme;
  const { strings, registry } = ctx;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const places = ctx.readers.has('27') ? ctx.readers.of<SortiesReader>('27').seen() : [];
  let row = rect.row;
  const say = (text: string, fg: typeof t.text, at = 0): void => {
    if (text !== '') row += wrapLabel(s, col + at, row, text, { fg, width: width - at, keys: false });
  };
  if (places.length === 0) say(strings.get('ui.sorties.none'), t.dim);
  else {
    separator(s, col, row, width, strings.get('ui.sorties.places', { n: places.length }));
    row += 1;
  }
  for (const place of places) {
    label(s, col, row, place.glyph, { fg: s.palette?.color(place.fg) ?? t.text, width: 1, keys: false });
    say(placeTitle(strings, registry, place), place.known === 'rumoured' ? t.text : t.value, 2);
    say(placeRoad(strings, place), t.dim, 2);
    for (const line of toldLines(ctx, place)) say(line.text, line.dim ? t.dim : t.text, 2);
    row += 1;
  }
  say(strings.get('ui.sorties.not_yet'), t.dim);
  return row;
}

/** What the hall knows of a place beyond its road, a line a fact. */
function toldLines(ctx: PanelContext, place: PlaceView): { text: string; dim: boolean }[] {
  const { strings, registry } = ctx;
  if (place.known === 'rumoured') return [{ text: strings.get('ui.sorties.rumour'), dim: true }];
  const goods = placeGoods(strings, registry, place);
  const lines = [{ text: strings.get('ui.sorties.held', { holders: placeHeldBy(strings, registry, place) }), dim: false }];
  if (goods !== '') lines.push({ text: strings.get(place.known === 'scouted' ? 'ui.sorties.holds' : 'ui.sorties.said', { goods }), dim: false });
  if (place.scoutedDays !== undefined) lines.push({ text: place.scoutedDays === 0 ? strings.get('ui.sorties.scouted_today') : strings.get('ui.sorties.scouted', { days: place.scoutedDays }), dim: true });
  return lines;
}
