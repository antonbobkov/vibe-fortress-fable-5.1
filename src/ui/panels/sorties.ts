/**
 * Our raids (`ui-screens/panels.md` § Our raids; 27): one page. The party that is away, then the far
 * places the hall has heard of with the chosen one opened, then the grudge book's newest lines, then how the
 * last raids went; `[g]` turns to the whole book. The nearest
 * place comes first; one that is said to hold what the hall lacks says so in its line.
 */

import type { Rect } from '@render/cellbuffer';
import { normalizeKey, type KeyPress } from '@platform/input';
import { TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import { lostAt, RANSOM_PLACES, RUNNER_MIN_ROAD, type CallIn, type HeldDwarf, type PlaceView, type SortiesReader, type SortieView } from '@systems/sorties';
import { acceleratorOf } from '../keymap';
import { placeBare, placeEmpty, placeGoods, placeHeldBy, placeRoadShort, placeSprite, placeStanding, placeTooFar, takingsText, takingsWorth } from '../place-lines';
import { priceOf, type Price } from '../sorties/price';
import { drawGrudges, grudgeRows } from '../sorties/grudge-rows';
import { thingsText } from '../sorties/grudge-words';
import { placeMark, placeRow } from '../sorties/place-rows';
import { calledName, dwarvesOf, goneAgain, missingWhy, musterPlace } from '../sorties/muster-words';
import { hallWants, wantMet, wantsLine } from '../sorties/wants';
import { daysTo, nameOf, namesOf, orderText, partyText, placeOf, placeWords, sortieDate, sortieTitle, stillWith, toldText } from '../sorties/words';
import type { Surface } from '../surface';
import { bar, captionButtons, label, scrolledBody, scrollKey, scrollView, separator, wrapLabel, type CaptionRun, type ScrollView } from '../widgets';
import { markPortrait } from '../graphical/portraits';
import { confirmThen, type PanelContext } from './context';
import { graphics } from './gfx';
import { hostilesText } from './threats';

/** The last raids told of at the panel's foot. */
const TALES_SHOWN = 3;
/** A portrait's side in cells, and the cells from one to the next. */
const PORTRAIT_CELLS = 2;
const PORTRAIT_STEP = 3;

const reader = (ctx: Pick<PanelContext, 'readers'>): SortiesReader | null => (ctx.readers.has('27') ? ctx.readers.of<SortiesReader>('27') : null);

export class SortiesPanel {
  /** The panel scrolls as a whole, as Threats does. */
  readonly view: ScrollView = scrollView();
  /** The key of the chosen place; the nearest while it names none. */
  chosen = '';
  /** The number of the chosen line of the grudge book, whose place is then the one meant; 0: none. */
  grudge = 0;
  /** The chosen one of the held, whose place is then the one meant; 0: none. */
  captive: EntityId = 0;
  /** The grudge book is open at its own page. */
  book = false;
  /** Bring the chosen place or line into view at the next draw. */
  follow = false;

  /** The chosen one while he is held still; 0 once he is home or lost. */
  cage(ctx: Pick<PanelContext, 'readers'>): EntityId {
    return reader(ctx)?.held().some((h) => h.id === this.captive) === true ? this.captive : 0;
  }

  /** The place that is meant: that of the chosen one of the held or the chosen line, else the chosen one. */
  place(ctx: Pick<PanelContext, 'readers'>): PlaceView | undefined {
    const places = reader(ctx)?.seen() ?? [];
    const line = this.grudge === 0 ? undefined : reader(ctx)?.grudges().find((l) => l.id === this.grudge);
    const cage = this.captive === 0 ? undefined : reader(ctx)?.held().find((h) => h.id === this.captive)?.place;
    return places.find((p) => p.key === (cage ?? line?.place ?? this.chosen)) ?? places[0];
  }

  choose(to: { readonly place?: string; readonly grudge?: number; readonly captive?: EntityId }): void {
    this.chosen = to.place ?? this.chosen;
    this.grudge = to.grudge ?? 0;
    this.captive = to.captive ?? 0;
  }

  /** Whose price `[p]` pays: the chosen one of the held; with none chosen the first asked for that the hall can pay, else the first asked for. */
  meant(ctx: PanelContext): Price | undefined {
    const prices = (reader(ctx)?.held() ?? []).flatMap((h) => priceOf(ctx, h) ?? []);
    const cage = this.cage(ctx);
    return cage !== 0 ? prices.find((p) => p.id === cage) : prices.find((p) => p.short === 0) ?? prices[0];
  }

  /** Through the held, the places, then the open lines of the grudge book under them; on the book's page through its lines. */
  private move(ctx: PanelContext, by: number): boolean {
    const places = this.book ? [] : (reader(ctx)?.seen() ?? []).map((p) => ({ place: p.key, grudge: 0, captive: 0 }));
    const held = this.book ? [] : (reader(ctx)?.held() ?? []).map((h) => ({ place: this.chosen, grudge: 0, captive: h.id }));
    const cage = this.book ? 0 : this.cage(ctx);
    const lines = grudgeRows(reader(ctx)?.grudges() ?? [], this.book).lines.filter((l) => l.closed === undefined);
    const stops = [...held, ...places, ...lines.map((l) => ({ place: this.chosen, grudge: l.id, captive: 0 }))];
    const now = this.place(ctx)?.key;
    const at = stops.findIndex((stop) => stop.captive === cage && stop.grudge === this.grudge && (stop.captive !== 0 || stop.grudge !== 0 || stop.place === now));
    const next = stops[Math.max(0, Math.min(stops.length - 1, at + by))];
    if (next === undefined) return false;
    this.choose(next);
    this.follow = true;
    return true;
  }

  /** `[g]`: the book's page, and back; false while nothing is written. */
  private turn(ctx: PanelContext): boolean {
    if ((reader(ctx)?.grudges() ?? []).length === 0) return false;
    this.book = !this.book;
    this.choose({});
    this.view.scroll = 0;
    return true;
  }

  /** Call off the party that has not left the map; false when there is none. */
  callOff(ctx: PanelContext): boolean {
    const away = reader(ctx)?.current();
    if (away === undefined || !canCallOff(away)) return false;
    ctx.submit({ type: 'CancelSortie', sortieId: away.id });
    return true;
  }

  /** Call in the party that waits in the hills, once the player has been told what he does; false when none waits. */
  callIn(ctx: PanelContext): boolean {
    if (reader(ctx)?.current()?.state !== 'waiting') return false;
    const now = reader(ctx)?.callIn();
    if (now === undefined) ctx.notice?.(ctx.strings.get('ui.sorties.call_in.nowhere'), true);
    else {
      confirmThen(ctx, 'c_call_in', callInWords(ctx, now), () => {
        ctx.submit({ type: 'CallInSortie', sortieId: now.sortieId });
        ctx.focusOn(now.tile);
      });
    }
    return true;
  }

  /** Pay for the one who is meant, or say what is short; false when no price is asked for him. */
  payFor(ctx: PanelContext): boolean {
    const price = this.meant(ctx);
    if (price === undefined) return false;
    if (price.short === 0) ctx.submit({ type: 'PayRansom', dwarfId: price.id });
    else ctx.notice?.(ctx.strings.get('ui.sorties.held_short_for', { goods: price.missing, name: nameOf(ctx, price.id) }), true);
    return true;
  }

  /** Add order, for what the price of the one who is meant is short of. */
  private orderRest(ctx: PanelContext): boolean {
    const price = this.meant(ctx);
    if (price?.order === undefined || ctx.orderMore === undefined) return false;
    ctx.orderMore(price.order.recipeId, price.order.quantity, price.order.material);
    return true;
  }

  key(ctx: PanelContext, press: KeyPress): boolean {
    const key = normalizeKey(press.key);
    if (!press.shift && !press.ctrl && (key === '↓' || key === '↑') && this.move(ctx, key === '↓' ? 1 : -1)) return true;
    const letter = acceleratorOf(press);
    const place = this.place(ctx);
    if ((key === 'Enter' || letter === 's') && place !== undefined && ctx.sendSortie !== undefined) {
      ctx.sendSortie(place.key, letter === 's');
      return true;
    }
    if (letter === 'w' && ctx.farMap !== undefined) {
      ctx.farMap(place?.key ?? '');
      return true;
    }
    if (letter === 'g' && this.turn(ctx)) return true;
    if (letter === 'c' && (this.callOff(ctx) || this.callIn(ctx))) return true;
    if (letter === 'p' && this.payFor(ctx)) return true;
    if (letter === 'o' && this.orderRest(ctx)) return true;
    if (letter === 'a' && reader(ctx)?.current()?.muster?.asks !== undefined && ctx.openMuster !== undefined) {
      ctx.openMuster();
      return true;
    }
    const tale = tales(ctx)[0];
    if (letter === 't' && tale !== undefined && ctx.openTale !== undefined) {
      ctx.openTale(tale.id);
      return true;
    }
    return scrollKey(this.view, press);
  }
}

const canCallOff = (sortie: SortieView): boolean => sortie.state === 'mustering' || sortie.state === 'leaving';

export function drawSortiesPanel(s: Surface, rect: Rect, panel: SortiesPanel, ctx: PanelContext): void {
  scrolledBody(s, rect, panel.view, (on, all) => {
    const col = all.col + 1;
    const cols = all.cols - 2;
    const away = reader(ctx)?.current();
    let row = all.row;
    if (panel.book) return drawBook(on, col, row, cols, panel, ctx, rect.rows);
    if (away !== undefined) row = drawAway(on, col, row + 1, cols, away, ctx) + 1;
    const held = reader(ctx)?.held() ?? [];
    if (held.length > 0) row = drawHeld(on, col, away === undefined ? row + 1 : row, cols, held, panel, ctx, rect.rows) + 1;
    // The panel's own title heads the places while nobody is out.
    if (away !== undefined || held.length > 0) {
      separator(on, col, row, cols, ctx.strings.get('ui.sorties.places'));
    }
    row = drawPlaces(on, col, row + 1, cols, panel, ctx, rect.rows);
    row = drawBook(on, col, row, cols, panel, ctx, rect.rows);
    return drawTales(on, col, row, cols, ctx);
  });
}

/** Those whom a people holds: where, since when, and what can be done about it. */
function drawHeld(s: Surface, col: number, row: number, cols: number, held: readonly HeldDwarf[], panel: SortiesPanel, ctx: PanelContext, rows: number): number {
  const t = s.theme;
  const { strings, readers } = ctx;
  const now = readers.calendar.tick;
  separator(s, col, row, cols, strings.get('ui.sorties.held'));
  row += 1;
  const meant = panel.meant(ctx)?.id;
  for (const h of held) {
    const at = graphics(s) ? PORTRAIT_STEP : 0;
    const top = row;
    if (at > 0) markPortrait(s, ctx, { col, row, cols: PORTRAIT_CELLS, rows: PORTRAIT_CELLS }, h.id);
    const say = (text: string, fg: number): void => { row += wrapLabel(s, col + at, row, text, { fg, width: cols - at, keys: false }); };
    const on = h.id === panel.captive;
    say(strings.get('ui.sorties.held_row', { name: nameOf(ctx, h.id), place: placeWords(ctx, h.place), date: sortieDate(strings, h.since) }), on ? t.key : t.text);
    s.hit({ col: col - 1, row: top, cols: cols + 1, rows: row - top }, () => { panel.choose({ captive: h.id }); });
    // The key stands with the one it acts for; every other line of its own is a click.
    const act = (key: string, letter: string, params: Readonly<Record<string, string | number>>): void => {
      const text = strings.get(h.id === meant ? `ui.sorties.key.${key}` : `ui.sorties.click.${key}`, params);
      const width = label(s, col + at, row, text, { width: cols - at, keys: h.id === meant, ...(h.id === meant ? {} : { fg: t.key }) });
      s.hit({ col: col + at, row, cols: width, rows: 1 }, () => { panel.choose({ captive: h.id }); ctx.ownKey?.(letter); });
      row += 1;
    };
    if (h.due !== undefined) say(strings.get(h.how === 'bought' ? 'ui.sorties.held_paid' : 'ui.sorties.held_coming', { date: sortieDate(strings, Math.max(now, h.due)) }), t.good);
    else {
      const price = priceOf(ctx, h);
      if (price !== undefined) {
        say(strings.get('ui.sorties.held_price', { goods: price.goods, has: price.has }), price.short === 0 ? t.value : t.alert);
        if (price.short === 0) act('pay', 'p', { name: nameOf(ctx, h.id) });
        else {
          say(strings.get('ui.sorties.held_short', { goods: price.missing }), t.alert);
          if (price.order !== undefined && ctx.orderMore !== undefined) act('order', 'o', { goods: price.missing });
        }
      } else {
        const sells = RANSOM_PLACES.includes(placeOf(ctx, h.place)?.kind ?? '');
        const guest = placeOf(ctx, h.place)?.people !== undefined;
        say(strings.get(sells ? 'ui.sorties.held_no_word' : guest ? 'ui.sorties.held_guest' : 'ui.sorties.held_never', { name: nameOf(ctx, h.id), days: daysTo(now, lostAt(h)) }), t.dim);
        if (guest) continue;
      }
      say(strings.get('ui.sorties.held_until', { days: daysTo(now, lostAt(h)) }), t.dim);
    }
    if (at > 0) row = Math.max(row, top + PORTRAIT_CELLS);
    if (on) bringIn(panel, top, row, rows);
  }
  return row;
}

/** The grudge book: its newest lines, or its page. */
function drawBook(s: Surface, col: number, row: number, cols: number, panel: SortiesPanel, ctx: PanelContext, rows: number): number {
  return drawGrudges(s, col, row, cols, ctx, reader(ctx)?.grudges() ?? [], reader(ctx)?.smallLosses() ?? 0, {
    page: panel.book,
    chosen: panel.grudge,
    choose: (id) => { panel.choose({ grudge: id }); },
    at: (first, after) => { bringIn(panel, first, after, rows); },
  });
}

/** What the question says: who would step on, where, how they are, and how far the enemy is from there. */
function callInWords(ctx: PanelContext, now: CallIn): Readonly<Record<string, string | number>> {
  const { strings } = ctx;
  const hurt = now.hurt === 0 ? '' : now.senseless === 0 ? strings.get('ui.sorties.call_in.hurt', { n: now.hurt }) : strings.get('ui.sorties.call_in.senseless', { n: now.hurt, senseless: now.senseless });
  const foe = now.foes !== undefined ? strings.get('ui.sorties.call_in.foes', { foes: hostilesText(ctx, now.foes.seen), n: now.foes.tiles })
    : now.coming !== undefined ? strings.get('ui.sorties.call_in.coming', { n: Math.max(1, Math.round((now.coming.tick - ctx.readers.calendar.tick) / TICKS_PER_HOUR)), edge: strings.get(`ui.edge.${now.coming.edge}`) })
    : strings.get('ui.sorties.call_in.unseen');
  return { who: strings.get('ui.sorties.call_in.who', { n: now.dwarves.length }), edge: strings.get(`ui.edge.${now.edge}`), hurt, foe };
}

/** Scrolls the panel so that what a key has chosen stands in it. */
function bringIn(panel: SortiesPanel, first: number, after: number, rows: number): void {
  if (!panel.follow) return;
  panel.follow = false;
  const { view } = panel;
  view.scroll = Math.min(first, Math.max(view.scroll, after - rows));
}

/** The party that is out: who, how far along it is and when it is due. */
function drawAway(s: Surface, col: number, row: number, cols: number, sortie: SortieView, ctx: PanelContext): number {
  const t = s.theme;
  const { strings } = ctx;
  const now = ctx.readers.calendar.tick;
  const place = placeOf(ctx, sortie.order.place);
  const big = graphics(s);
  const at = big ? 4 : 2;
  if (place !== undefined) {
    if (big) s.mark({ kind: 'icon', rect: { col, row, cols: 3, rows: 3 }, sprite: placeSprite(place) });
    else placeMark(s, col, row, place);
  }
  const top = row;
  const say = (text: string, fg: number, indent = 0): void => {
    if (text !== '') row += wrapLabel(s, col + indent, row, text, { fg, width: cols - indent, keys: false });
  };
  say(sortieTitle(ctx, sortie.order), t.key, at);
  const party = stillWith(sortie);
  say(partyText(ctx, { ...sortie, ...party }), t.text, at);
  say(orderText(strings, sortie.order), t.dim, at);
  if (big) {
    row = Math.max(row, top + PORTRAIT_CELLS + 1);
    const people = [...party.members, ...party.hands];
    const across = Math.max(1, Math.floor((cols + 1) / PORTRAIT_STEP));
    people.forEach((id, k) => markPortrait(s, ctx, { col: col + (k % across) * PORTRAIT_STEP, row: row + Math.floor(k / across) * PORTRAIT_CELLS, cols: PORTRAIT_CELLS, rows: PORTRAIT_CELLS }, id));
    row += Math.ceil(people.length / across) * PORTRAIT_CELLS;
  }
  if (canCallOff(sortie)) {
    say(strings.get(`ui.sorties.state.${sortie.state}`, { where: musterPlace(ctx) }), t.value);
    const { muster } = sortie;
    if (muster !== undefined && muster.missing.length > 0) {
      const asks = muster.asks !== undefined;
      const gone = goneAgain(sortie);
      say(strings.get('ui.sorties.gathered', { n: dwarvesOf(sortie, muster.here).length + gone, again: gone === 0 ? '' : strings.get('ui.sorties.gone_again', { n: gone }), of: sortie.members.length + sortie.hands.length }), t.text);
      for (const m of muster.missing) say(strings.get('ui.sorties.not_there', { name: calledName(ctx, m.id), why: missingWhy(ctx, m) }), asks ? t.alert : t.dim, 2);
      if (muster.asks !== undefined) {
        say(strings.get('ui.muster.no_word', { date: sortieDate(strings, muster.asks) }), t.alert);
        if (ctx.openMuster !== undefined) {
          captionButtons(s, col, row, strings.get('ui.sorties.key.answer'), [() => ctx.ownKey?.('a')], { width: cols });
          row += 1;
        }
      }
    }
    captionButtons(s, col, row, strings.get('ui.sorties.key.call_off'), [() => ctx.ownKey?.('c')], { width: cols });
    return row + 1;
  }
  const { left, due } = sortie;
  if (left !== undefined && due !== undefined) {
    bar(s, col, row, Math.min(now, due) - left, due - left, cols, sortie.overdue === true ? t.bad : t.good);
    row += 1;
    label(s, col, row, sortieDate(strings, left), { fg: t.dim, keys: false });
    const there = strings.get('ui.sorties.at_it');
    label(s, col + Math.floor((cols - there.length) / 2), row, there, { fg: t.dim, keys: false });
    const home = sortieDate(strings, due);
    label(s, col + cols - home.length, row, home, { fg: t.value, keys: false });
    row += 1;
  }
  if (sortie.state === 'waiting' || sortie.state === 'returning') say(strings.get(`ui.sorties.state.${sortie.state}`), t.value);
  else if (sortie.overdue === true) say(strings.get('ui.sorties.overdue'), t.alert);
  else if (due !== undefined && now > due) say(strings.get('ui.sorties.late', { date: sortieDate(strings, due), days: daysTo(due, now) }), t.alert);
  else if (due !== undefined) say(strings.get('ui.sorties.home_by', { date: sortieDate(strings, due), days: daysTo(now, due) }), t.value);
  if (sortie.state === 'waiting') {
    captionButtons(s, col, row, strings.get('ui.sorties.key.call_in'), [() => ctx.ownKey?.('c')], { width: cols });
    row += 1;
  }
  if (sortie.runner !== undefined) {
    const { hurt, dead, taken } = sortie.runner;
    const said = sortie.runner.outcome ?? (sortie.order.way === 'sneak' ? 'slipped_out' : 'won');
    const count = [[hurt, 'hurt'], [dead, 'dead']] as const;
    const lost = count.filter(([ids]) => ids.length > 0).map(([ids, what]) => strings.get(`ui.sorties.runner_${what}`, { n: ids.length }));
    say([strings.get(`ui.sorties.runner.${said}`), ...(lost.length > 0 ? lost : said === 'empty' ? [] : [strings.get('ui.sorties.runner_unhurt')])].join(' '), dead.length > 0 ? t.alert : t.good);
    if (taken !== undefined) say(strings.get('ui.sorties.runner_taken', { names: namesOf(ctx, taken) }), t.bad);
  } else if (sortie.state === 'away' && sortie.overdue !== true && (due === undefined || now <= due)) say(strings.get(`ui.sorties.no_calling${sortie.order.way === 'scout' ? '_scouts' : (placeOf(ctx, sortie.order.place)?.days ?? 0) < RUNNER_MIN_ROAD ? '' : '_runner'}`), t.dim);
  return row;
}

function drawPlaces(s: Surface, col: number, row: number, cols: number, panel: SortiesPanel, ctx: PanelContext, rows: number): number {
  const t = s.theme;
  const { strings, registry } = ctx;
  const places = reader(ctx)?.seen() ?? [];
  // A chosen line of the grudge book, or one of the held, opens there, not here.
  const chosen = panel.grudge === 0 && panel.cage(ctx) === 0 ? panel.place(ctx) : undefined;
  const say = (text: string, fg: number, at = 0): void => {
    if (text !== '') row += wrapLabel(s, col + at, row, text, { fg, width: cols - at, keys: false });
  };
  const wants = hallWants(ctx);
  say(wantsLine(strings, wants), t.value);
  if (wants.length > 0) row += 1;
  if (places.length === 0) say(strings.get('ui.sorties.none'), t.dim);
  for (const place of places) {
    const on = place.key === chosen?.key;
    const want = wantMet(wants, place);
    const first = row;
    const note = place.owes === true ? { text: strings.get('ui.sorties.owes'), fg: t.alert } : want === undefined ? undefined : { text: want.word, fg: t.good };
    placeRow(s, col, row, cols, place, ctx, on, note);
    row += 1;
    if (on) {
      const held = placeHeldBy(strings, registry, place);
      const what = placeStanding(strings, registry, place);
      say(held === '' ? what : strings.get('ui.sorties.what_and_who', { what, who: held }), t.dim, 2);
      say(placeEmpty(strings, place), t.value, 2);
      if (place.known === 'rumoured') say(strings.get('ui.sorties.scouts_would_tell'), t.dim, 2);
      const goods = placeGoods(strings, registry, place);
      if (goods !== '') say(strings.get(place.known === 'scouted' ? 'ui.sorties.holds' : 'ui.sorties.said', { goods }), want === undefined ? t.text : t.good, 2);
      if (goods === '' && place.known === 'scouted') say(placeBare(strings, place), t.dim, 2);
      if (place.ours !== undefined) say(strings.get('ui.sorties.ours_there', { goods: thingsText(strings, registry, place.ours).text }), t.alert, 2);
      if (place.carries !== undefined) say(strings.get('ui.sorties.captain_has_ours', { name: place.carries }), t.alert, 2);
      if (placeTooFar(place)) say(strings.get('ui.sorties.round_trip_far', { road: placeRoadShort(strings, place) }), t.alert, 2);
      else if (ctx.sendSortie !== undefined) {
        captionButtons(s, col + 2, row, strings.get(place.known === 'rumoured' ? 'ui.sorties.key.rumour' : 'ui.sorties.key.place'), [() => ctx.ownKey?.('Enter'), () => ctx.ownKey?.('s')], { width: cols - 2 });
        row += 1;
      }
    }
    s.hit({ col: col - 1, row: first, cols: cols + 1, rows: 1 }, () => { panel.choose({ place: place.key }); });
    if (on) bringIn(panel, first, row, rows);
  }
  row += 1;
  const keys: [string, CaptionRun][] = [
    ...(places.length > 1 ? [['ui.sorties.key.choose', null] as [string, CaptionRun]] : []),
    ...(ctx.farMap === undefined ? [] : [['ui.sorties.key.far_map', () => ctx.ownKey?.('w')] as [string, CaptionRun]]),
  ];
  if (keys.length > 0) {
    captionButtons(s, col, row, keys.map(([key]) => strings.get(key)).join('  '), keys.map(([, run]) => run), { width: cols });
    row += 2;
  }
  return row;
}

/** The raids there is a tale of, the newest first; what scouts saw is told by the place. */
const tales = (ctx: Pick<PanelContext, 'readers'>): readonly SortieView[] => (reader(ctx)?.sent() ?? []).filter((sortie) => sortie.tale !== undefined).reverse();

/** How the last raids went, the newest first; nothing before the first. A click on one opens its tale. */
function drawTales(s: Surface, col: number, row: number, cols: number, ctx: PanelContext): number {
  const t = s.theme;
  const { strings } = ctx;
  const over = (reader(ctx)?.sent() ?? []).filter((sortie) => sortie.told !== undefined).slice(-TALES_SHOWN).reverse();
  if (over.length === 0) return row;
  separator(s, col, row, cols, strings.get('ui.sorties.tales'));
  row += 1;
  for (const sortie of over) {
    const told = toldText(strings, sortie);
    const place = placeOf(ctx, sortie.order.place);
    if (told === null || sortie.told === undefined) continue;
    if (place !== undefined) placeMark(s, col, row, place);
    const date = sortieDate(strings, sortie.told.tick);
    const first = row;
    row += wrapLabel(s, col + 2, row, sortieTitle(ctx, sortie.order), { width: cols - 2, keys: false });
    label(s, col + cols - date.length, row, date, { fg: t.dim, keys: false });
    row += wrapLabel(s, col + 2, row, told.text, { fg: told.tone === 'bad' ? t.bad : told.tone === 'alert' ? t.alert : t.good, width: cols - date.length - 3, keys: false });
    const { takings, freed } = sortie.told;
    if (freed !== undefined) row += wrapLabel(s, col + 2, row, strings.get('ui.sorties.told_freed', { names: namesOf(ctx, freed) }), { fg: t.good, width: cols - 2, keys: false });
    if (takings !== undefined) row += wrapLabel(s, col + 2, row, strings.get('ui.sorties.brought', { goods: takingsText(strings, ctx.registry, takings), worth: takingsWorth(ctx.registry, takings).toLocaleString('en-US') }), { fg: t.dim, width: cols - 2, keys: false });
    if (sortie.tale !== undefined && ctx.openTale !== undefined) s.hit({ col: col - 1, row: first, cols: cols + 1, rows: row - first }, () => ctx.openTale?.(sortie.id));
  }
  if (tales(ctx).length > 0 && ctx.openTale !== undefined) {
    captionButtons(s, col, row, strings.get('ui.sorties.key.tale'), [() => ctx.ownKey?.('t')], { width: cols });
    row += 1;
  }
  return row;
}
