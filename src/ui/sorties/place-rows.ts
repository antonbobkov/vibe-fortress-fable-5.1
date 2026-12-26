/**
 * A far place drawn: a line of a list, and all the hall knows of it (`ui-screens/panels.md` § Our
 * raids, `ui-screens/menus-and-world.md` § Far places). The panel, the far map and the send screen share them; the
 * words are `place-lines.ts`'s.
 */

import type { Registry } from '@core/registry';
import type { PlaceView } from '@systems/sorties';
import { capitalize } from '../messages';
import { cellIcon, graphics, rowMark } from '../panels/gfx';
import { daysOut, placeCalled, placeEmpty, placeGlyph, placeGoods, placeHeldBy, placeRoadShort, placeSprite, placeStanding, placeTooFar } from '../place-lines';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { label, wrapLabel } from '../widgets';
import { thingsText } from './grudge-words';

/** What the rows need of a panel or a screen. */
export interface PlaceWords {
  readonly strings: Strings;
  readonly registry: Registry;
}

/** A place's mark in one cell: its picture, or its letter. */
export function placeMark(s: Surface, col: number, row: number, place: PlaceView): void {
  const { glyph, fg } = placeGlyph(place);
  if (graphics(s)) cellIcon(s, col, row, placeSprite(place));
  else s.put(col, row, s.glyphs.index(glyph), s.color(fg), s.theme.black);
}

/** One line: its mark, its name and its road at the line's end; `chosen` lights the row. `note` stands after the name where it fits. */
export function placeRow(s: Surface, col: number, row: number, cols: number, place: PlaceView, words: PlaceWords, chosen: boolean, note?: { readonly text: string; readonly fg: number }): void {
  const t = s.theme;
  const { strings, registry } = words;
  const far = placeTooFar(place);
  const rect = { col: col - 1, row, cols: cols + 1, rows: 1 };
  // Glyph mode's selection is the row inverted: one plain bar, whatever its words' colours.
  const bar = chosen && !graphics(s);
  if (bar) s.fill(rect, t.black);
  rowMark(s, rect, chosen);
  if (bar) s.put(col, row, s.glyphs.index(placeGlyph(place).glyph), t.text, t.black);
  else placeMark(s, col, row, place);
  const road = far ? strings.get('ui.sorties.too_far') : placeRoadShort(strings, place);
  // The way takes two cells, so that the days stand under each other.
  const roadCol = col + cols - Math.max(road.length, far ? 0 : strings.get('ui.sorties.road_short', { days: place.days, way: '  ' }).length);
  const name = capitalize(placeCalled(strings, registry, place));
  const n = label(s, col + 2, row, name, { fg: bar ? t.text : chosen ? t.key : far || place.known === 'rumoured' ? t.dim : t.text, width: roadCol - col - 3, keys: false });
  if (note !== undefined && col + 3 + n + note.text.length < roadCol) label(s, col + 3 + n, row, note.text, { fg: bar ? t.text : note.fg, keys: false });
  label(s, roadCol, row, road, { fg: bar ? t.text : far ? t.alert : t.value, keys: false });
  if (bar) s.invert(rect);
}

/** The head of a chosen place: its mark three cells wide, its name, what it is and its road. Returns the row after. */
export function placeHead(s: Surface, col: number, row: number, cols: number, place: PlaceView, words: PlaceWords): number {
  const t = s.theme;
  const { strings, registry } = words;
  const big = graphics(s);
  if (big) s.mark({ kind: 'icon', rect: { col, row, cols: 3, rows: 3 }, sprite: placeSprite(place) });
  else placeMark(s, col, row, place);
  const at = big ? 4 : 2;
  const width = cols - at;
  const say = (text: string, fg: number): void => {
    row += wrapLabel(s, col + at, row, text, { fg, width, keys: false });
  };
  say(capitalize(placeCalled(strings, registry, place)), t.key);
  say(placeStanding(strings, registry, place), t.dim);
  const road = placeRoadShort(strings, place);
  if (placeTooFar(place)) say(strings.get('ui.sorties.round_trip_far', { road }), t.alert);
  else say(strings.get('ui.sorties.round_trip', { road, days: daysOut(place.days) }), t.value);
  return row;
}

/** "There 5 cave crawlers", "Holds brimstone and horns", or what scouts would tell of a rumour. Returns the row after. */
export function placeFacts(s: Surface, col: number, row: number, cols: number, place: PlaceView, words: PlaceWords): number {
  const t = s.theme;
  const { strings, registry } = words;
  const holders = placeHeldBy(strings, registry, place) || placeEmpty(strings, place);
  const goods = placeGoods(strings, registry, place);
  const facts = [
    { name: strings.get('ui.sorties.there'), text: holders, fg: t.text },
    { name: strings.get('ui.sorties.holds_label'), text: goods, fg: t.good },
    // 27 § The grudge book: what lies there that is the hall's own.
    ...(place.ours === undefined ? [] : [{ name: strings.get('ui.sorties.ours_label'), text: thingsText(strings, registry, place.ours).text, fg: t.alert }]),
  ];
  const at = Math.max(...facts.map((f) => f.name.length)) + 2;
  for (const f of facts) {
    label(s, col, row, f.name, { fg: t.dim, keys: false });
    const known = f.text !== '';
    row += wrapLabel(s, col + at, row, known ? f.text : strings.get('ui.sorties.not_known'), { fg: known ? f.fg : t.dim, width: cols - at, keys: false });
  }
  // 27 § The old hall: who lived there.
  if (place.story !== undefined) row += wrapLabel(s, col, row, place.story.join(' '), { fg: t.text, width: cols, keys: false });
  if (place.known === 'rumoured') row += wrapLabel(s, col, row, strings.get('ui.sorties.scouts_would_tell'), { fg: t.dim, width: cols, keys: false });
  return row;
}
