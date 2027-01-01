/**
 * Sending a raid, or scouts, to a far place (`ui-screens/menus-and-world.md` § Sending a raid; 27 § The order): one
 * wide window over the fortress, read from left to right. Who goes; what they do; how it may go, with
 * the trial fights lit as they end, the worst case in a red box, and the last word.
 *
 * What is chosen is a `SortieDraft`, the words are `sorties/send-words.ts`'s, and whether the order
 * stands is 27's own `check`, asked at every draw: the command is never a surprise. Every row that can
 * be changed is a stop: a click does it, and so do the arrows with `Space`, `-` and `+`.
 */

import { C } from '@core/components';
import type { Command } from '@core/commands';
import type { ReaderSet } from '@core/readers';
import type { Reckoner, Reckoning } from '@core/reckoning';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { normalizeKey, type KeyPress } from '@platform/input';
import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import type { ItemsReader } from '@systems/items';
import { CARAVAN_BAN_REP } from '@systems/trade/constants';
import { cagesFor, comesOnARope, SORTIE_LARDER_KEEP_DAYS, SORTIE_MAX_FIRST, type SortieCheck, type SortieChoice, type SortieOrder, type SortiesReader, type StaysWhy, type TurnBack } from '@systems/sorties';
import { markPortrait } from '../graphical/portraits';
import type { KeyContext } from '../keymap';
import { capitalize, listText, reputationFigure, speciesPlural } from '../messages';
import { professionOf } from '../panels/units';
import { gearName, heldWeapon } from '../panels/gear';
import { graphics, rowMark } from '../panels/gfx';
import { placeBare, placeEmpty, placeGoods, placeGoodText, placeHeldBy, placeSprite, placeStanding } from '../place-lines';
import { clickHit, type CellPointer, type CellWheel, type Screen } from '../screen';
import { MARCH_DAYS, MUSTER_DAYS } from '@systems/sorties/constants';
import { HAND_ROLES, SortieDraft, wearsMetal } from '../sorties/draft';
import { answerLines, bestGo, healerGoesText, larderLines, noDresserText, noHealerText, offerNote, offerText, peopleWords, raidsMeanwhile, refusalText, tradeText, truceLine, turnBackAt, worstText } from '../sorties/send-words';
import { drawTrials, trialsRows } from '../sorties/trials-view';
import { thingsText } from '../sorties/grudge-words';
import { closeText, killersText, lastPickText } from '../sorties/owed-words';
import { hallWants, type Want } from '../sorties/wants';
import { sortieDate, sortieTitle } from '../sorties/words';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { button, captionButtons, cutText, drawTooltip, label, layScrolled, scrolledPage, scrollKey, scrolls, scrollView, separator, wrapHang, wrapLabel, type ScrolledPage, type ScrollView } from '../widgets';

export interface SendSortieHost {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
  submit(command: Command): void;
  back(): void;
  /** The order was given: close, and show the fortress. */
  sent(): void;
  /** Ask a second yes through the confirmation dialog. */
  confirm(id: string, params: Readonly<Record<string, string | number>>, answer: (yes: boolean) => void): void;
  /** What the hall's site lacks, for what to take first. */
  siteLacks?(): readonly string[];
  /** The trial fights of an order; absent, the screen says nothing of the odds. */
  readonly reckoner?: Reckoner<SortieOrder>;
}

/** One thing that can be changed: its cells, its column, and what `Space` or a click and `-` `+` do. */
interface Stop {
  readonly id: string;
  readonly column: number;
  readonly rect: Rect;
  act(): void;
  step?(by: number): void;
}

/** The window: cells kept free at the screen's sides in graphics mode, and its rows, more where a column has more to say. */
const SIDE_CELLS = 5;
const WINDOW_ROWS = 47;
/** Its rows for a place that has something to say back (18 § The answer). */
const ANSWER_ROWS = 54;
/** Its rows for scouts, of whom there is less to say. */
const SCOUTS_ROWS = 31;
/** Cells between two columns. */
const GUTTER = 3;
/** The rows of the head over the columns, the window's edge in them. */
const HEAD_ROWS = 6;
/** The rows under the columns: the edge, and one free over it. */
const FOOT_ROWS = 3;
/** Goods listed to choose from. */
const GOODS_SHOWN = 8;
const TURNS: readonly TurnBack[] = ['first', 'third', 'half', 'never'];

export class SendSortieScreen implements Screen {
  readonly id = 'send_sortie' as const;
  readonly draft: SortieDraft;
  private readonly wants: readonly Want[];
  private stops: Stop[] = [];
  private cursor = '';
  private pointer: { col: number; row: number } | null = null;
  private last: Surface | null = null;
  /** At the last drawing trials were still to come. */
  private trying = false;
  /** Where each column is, when even the whole screen is too low for it. */
  private readonly views = [scrollView(), scrollView(), scrollView()] as const;
  private areas: readonly Rect[] = [];
  /** The rows the columns have asked for so far: the window grows as the trials speak, and does not shrink again. */
  private tall = 0;
  /** The cursor was moved: its line is brought into view. */
  private follow = false;
  /** The order for which Enter was pressed though it cannot be sent; '' for none. */
  private refused = '';

  constructor(private readonly host: SendSortieHost, placeKey: string, scouting = false) {
    const reader = this.sorties();
    const place = reader.seenPlace(placeKey);
    if (place === undefined) throw new RangeError(placeKey);
    this.wants = hallWants(host);
    const choice = reader.choices();
    this.draft = new SortieDraft(host, place, choice, this.wants, scouting);
    this.cursor = this.draft.way === 'scout' ? 'scout:0' : `squad:${choice.squads[0]?.id ?? 0}`;
  }

  translatedKeys(): readonly KeyContext[] { return ['send_sortie', 'panel']; }
  captionKeys(): readonly KeyContext[] { return ['send_sortie', 'panel']; }

  private sorties(): SortiesReader {
    return this.host.readers.of<SortiesReader>('27');
  }

  order(): SortieOrder {
    return this.draft.order(this.sorties().choices());
  }

  /** The trials of the order, where there is a fight to try: some fighters who could go to a place the hall knows. */
  private reckoning(order: SortieOrder, check: SortieCheck): Reckoning | null {
    const no = check.refusals.some((r) => r.reason === 'not_found' || r.reason === 'bad_setting' || r.reason === 'not_known' || r.reason === 'too_few');
    const empty = this.sorties().seenPlace(order.place)?.empty !== undefined;
    return order.way === 'scout' || no || empty ? null : this.host.reckoner?.look(order) ?? null;
  }

  // ---------- sending ----------

  /** Send them: nothing while the order would be refused; each second yes it owes is asked first. */
  send(): void {
    const order = this.order();
    const check = this.sorties().check(order);
    // The key is dim: whoever presses it all the same is told so at the foot, in red, until the order is another.
    this.refused = check.refusals.some((r) => r.reason !== 'unconfirmed') ? JSON.stringify(order) : '';
    if (this.refused !== '') return;
    const { strings, readers } = this.host;
    const { confirmed } = this.draft;
    const ask = (ids: readonly string[], key: string, params: Readonly<Record<string, string | number>>): void => {
      this.host.confirm(key, params, (yes) => {
        if (!yes) return;
        confirmed.push(...ids);
        this.send();
      });
    };
    // Whom we rob is asked before how it may go.
    const robs = check.confirmations.find((c) => c.kind === 'robs' && !c.given);
    if (robs?.kind === 'robs') {
      ask([robs.id], robs.standing.after <= CARAVAN_BAN_REP ? 'c_sortie_robs_deep' : 'c_sortie_robs', { people: capitalize(peopleWords(this.host.registry, robs.civ)), now: robs.standing.now === 0 ? '0' : reputationFigure(robs.standing.now), after: reputationFigure(robs.standing.after) });
      return;
    }
    const odds = this.reckoning(order, check);
    // Asked once for this very order: another party has other odds.
    const same = `odds:${JSON.stringify({ ...order, confirmed: [] })}`;
    if (odds !== null && !confirmed.includes(same)) {
      if (odds.askOdds) {
        ask([same], 'c_sortie_odds', { n: odds.lost, of: odds.run });
        return;
      }
      if (odds.hopeless !== undefined) {
        ask([same], 'c_sortie_hopeless', { n: odds.won, of: odds.run, ...odds.hopeless });
        return;
      }
    }
    const borne = check.confirmations.flatMap((c) => (c.kind === 'artifact' && !c.given ? [{ id: c.id, itemId: c.itemId,
      dwarf: readers.entities.get(c.dwarfId, C.Creature)?.name ?? strings.get('announce.unknown_dwarf'),
      artifact: readers.entities.get(c.itemId, C.Item)?.name ?? gearName(readers, this.host.registry, strings, c.itemId) }] : []));
    const [first] = borne;
    if (first !== undefined) {
      const value = Math.round(borne.reduce((sum, b) => sum + readers.of<ItemsReader>('13').value(b.itemId), 0)).toLocaleString('en-US');
      // One question for all of them (T-1861).
      const ids = borne.map((b) => b.id);
      if (borne.length === 1) ask(ids, 'c_sortie_artifact', { dwarf: first.dwarf, artifact: first.artifact, value });
      else ask(ids, 'c_sortie_artifacts', { n: borne.length, value, list: listText(strings, borne.map((b) => strings.get('ui.send_sortie.borne', { artifact: b.artifact, dwarf: b.dwarf })), 'and') });
      return;
    }
    this.host.submit({ type: 'SendSortie', ...order, confirmed: order.confirmed.filter((id) => !id.startsWith('odds:')) });
    this.host.sent();
  }

  // ---------- input ----------

  /** The trials are being fought: drawing sixty times a second takes from them the core they need. */
  calm(): boolean {
    return this.trying;
  }

  key(press: KeyPress): boolean {
    if (press.ctrl || press.alt || press.meta) return false;
    const key = normalizeKey(press.key);
    const stop = this.stops.find((s) => s.id === this.cursor);
    if (key === 'Esc') this.host.back();
    else if (key === 'Enter') this.send();
    else if (key.toLowerCase() === 's') this.toggleScouting();
    else if (key === '↓' || key === '↑') this.walk(key === '↓' ? 1 : -1);
    else if (key === '→' || key === '←') this.cross(key === '→' ? 1 : -1);
    else if (key === 'Tab') this.cross(press.shift ? -1 : 1);
    else if (key === ' ' || key === 'Space') stop?.act();
    else if (key === '+' || key === '=') (stop?.step ?? stop?.act)?.call(stop, 1);
    else if (key === '-') stop?.step?.(-1);
    else return this.views.map((view) => scrollKey(view, press)).includes(true);
    return true;
  }

  private toggleScouting(): void {
    if (this.draft.place.known !== 'rumoured' || this.draft.way !== 'scout') this.draft.toggleScouting();
    this.cursor = '';
    this.tall = 0;
  }

  private walk(by: number): void {
    const now = this.stops.find((s) => s.id === this.cursor);
    const column = this.stops.filter((s) => s.column === (now?.column ?? 0));
    const at = now === undefined ? -1 : column.indexOf(now);
    this.cursor = column[Math.max(0, Math.min(column.length - 1, at + by))]?.id ?? this.cursor;
    this.follow = true;
  }

  /** To the stop of the next column nearest the cursor's row. */
  private cross(by: number): void {
    const now = this.stops.find((s) => s.id === this.cursor);
    const columns = [...new Set(this.stops.map((s) => s.column))].sort((a, b) => a - b);
    const to = columns[(columns.indexOf(now?.column ?? 0) + by + columns.length) % columns.length];
    const row = now?.rect.row ?? 0;
    const near = this.stops.filter((s) => s.column === to).sort((a, b) => Math.abs(a.rect.row - row) - Math.abs(b.rect.row - row))[0];
    if (near !== undefined) this.cursor = near.id;
    this.follow = true;
  }

  wheel(w: CellWheel): void {
    const column = this.areas.findIndex((r) => w.col >= r.col && w.col < r.col + r.cols);
    for (const view of column < 0 ? this.views : [this.views[column] as ScrollView]) if (scrolls(view)) view.scroll = Math.max(0, Math.min(view.lines - view.visible, view.scroll + (w.dy > 0 ? 3 : -3)));
  }

  pointerDown(p: CellPointer): void {
    this.pointer = { col: p.col, row: p.row };
    if (p.button === 2) this.host.back();
    else clickHit(this.last, p);
  }

  pointerMove(p: CellPointer): void {
    this.pointer = { col: p.col, row: p.row };
  }

  // ---------- drawing ----------

  /** A row that can be changed: the cursor's is lit, and a click makes it the cursor's and does it. */
  private stop(s: Surface, stop: Stop): void {
    this.stops.push(stop);
    const on = stop.id === this.cursor;
    if (on && graphics(s)) rowMark(s, stop.rect, true);
    if (on && !graphics(s)) s.put(stop.rect.col, stop.rect.row, s.glyphs.index('▶'), s.theme.key, s.theme.black);
    s.hit(stop.rect, () => {
      this.cursor = stop.id;
      stop.act();
    });
  }

  draw(s: Surface): void {
    this.last = s;
    this.stops = [];
    const { strings } = this.host;
    const t = s.theme;
    const choice = this.sorties().choices();
    const order = this.draft.order(choice);
    const check = this.sorties().check(order);
    const side = graphics(s) ? SIDE_CELLS : 1;
    const scouting = order.way === 'scout';
    const rows = Math.min(s.rows - 2, scouting ? SCOUTS_ROWS : answerLines(this.host, order).length > 0 ? ANSWER_ROWS : WINDOW_ROWS);
    const box = { col: side, row: 0, cols: s.cols - 2 * side, rows };
    const width = Math.floor((box.cols - 4 - 2 * GUTTER) / 3);
    // Each column is drawn whole, with the cell on either side that marks take, and then the window made as high as the longest of them.
    const page = (draw: (on: Surface, area: Rect) => number): ScrolledPage => scrolledPage(s, width + 2, (on) => draw(on, { col: 1, row: 0, cols: width, rows: rows - HEAD_ROWS - FOOT_ROWS }));
    const foot = this.footLines(s, check, order);
    const footRows = foot.reduce((n, line) => n + wrapHang(line.text, width, 0).length, 0) + 3;
    const pages = [
      page((on, area) => (scouting ? this.drawScouts(on, area, choice) : this.drawWho(on, area, choice, check, order))),
      page((on, area) => (scouting ? this.drawLooking(on, area, check) : this.drawWhat(on, area, check, order))),
      page((on, area) => this.drawHow(on, { ...area, rows: s.rows - 2 - HEAD_ROWS - FOOT_ROWS - footRows - 1 }, choice, check, order)),
    ] as const;
    this.tall = Math.max(this.tall, ...pages.map((p, k) => p.lines + (k === 2 ? footRows + 1 : 0)));
    box.rows = Math.min(s.rows - 2, Math.max(rows, this.tall + HEAD_ROWS + FOOT_ROWS));
    box.row = Math.floor((s.rows - box.rows) / 2);
    const title = sortieTitle(this.host, order);
    if (graphics(s)) {
      s.fill(box, t.black);
      s.mark({ kind: 'panel', rect: box, title });
    } else frame(s, box);
    label(s, box.col + 1, box.row, title, { fg: t.key, keys: false });
    this.drawHead(s, box, check, order);
    const top = box.row + HEAD_ROWS;
    const high = box.rows - HEAD_ROWS - FOOT_ROWS;
    this.areas = pages.map((_, k) => ({ col: box.col + 1 + k * (width + GUTTER), row: top + 2, cols: width + 2, rows: k === 2 ? high - footRows - 1 : high }));
    (['who', 'what', 'how'] as const).forEach((id, k) => separator(s, (this.areas[k] as Rect).col + 1, top, width, strings.get(`ui.send_sortie.head.${id}`)));
    if (this.stops.every((stop) => stop.id !== this.cursor)) this.cursor = this.stops[0]?.id ?? '';
    const at = this.stops.find((stop) => stop.id === this.cursor);
    pages.forEach((p, k) => {
      const area = this.areas[k] as Rect;
      const view = this.views[k] as ScrollView;
      if (this.follow && at?.column === k) view.scroll = Math.min(at.rect.row, Math.max(view.scroll, at.rect.row + 1 - area.rows));
      layScrolled(s, area, view, p);
    });
    this.follow = false;
    this.drawFoot(s, { col: (this.areas[2] as Rect).col + 1, row: top + 2 + high - footRows, cols: width, rows: footRows }, foot, check, scouting);
    drawTooltip(s, this.pointer);
  }

  /** The place in three lines: what it is and who is there, what it holds, the days. */
  private drawHead(s: Surface, box: Rect, check: SortieCheck, order: SortieOrder): void {
    const { strings, registry } = this.host;
    const t = s.theme;
    const place = this.sorties().seenPlace(order.place) ?? this.draft.place;
    if (graphics(s)) s.mark({ kind: 'icon', rect: { col: box.col + 2, row: box.row + 2, cols: 3, rows: 3 }, sprite: placeSprite(place) });
    const col = box.col + (graphics(s) ? 6 : 2);
    const width = box.cols - 8;
    const held = placeHeldBy(strings, registry, place);
    const what = capitalize(placeStanding(strings, registry, place));
    const n = label(s, col, box.row + 2, held === '' ? `${what}.` : strings.get('ui.send_sortie.place', { what, who: held }), { width, keys: false });
    label(s, col + n + 1, box.row + 2, placeEmpty(strings, place), { fg: t.value, width: width - n - 1, keys: false });
    const goods = placeGoods(strings, registry, place);
    if (goods === '') label(s, col, box.row + 3, placeBare(strings, place), { fg: t.dim, width, keys: false });
    else label(s, col, box.row + 3, strings.get(place.known === 'scouted' ? 'ui.sorties.holds' : 'ui.sorties.said', { goods }), { fg: t.good, width, keys: false });
    const { out, there, home, total } = check.days;
    const winter = check.refusals.some((refusal) => refusal.reason === 'winter_closed');
    label(s, col, box.row + 4, strings.get(winter ? 'ui.send_sortie.days_winter' : 'ui.send_sortie.days', { out, there, home, total, muster: MUSTER_DAYS + MARCH_DAYS, date: sortieDate(strings, check.due) }), { fg: winter ? t.alert : t.value, width, keys: false });
  }

  private who(id: EntityId): string {
    return this.host.readers.entities.get(id, C.Creature)?.name || this.host.strings.get('announce.unknown_dwarf');
  }

  /** What one fights with and wears, as much of it as `room` cells hold after `before`: "iron sword, bronze mail shirt". */
  private kit(id: EntityId, room: number, before = ''): string {
    const { readers, registry, strings } = this.host;
    const weapon = heldWeapon(readers, registry, id);
    const body = readers.entities.get(id, C.Equipment)?.armor.body ?? 0;
    const items = registry.table<{ id: string; name: string }>('items');
    const plain = (item: EntityId): string => gearName(readers, registry, strings, item).replace(/ \([^()]*\)$/, '');
    // "bronze plate" for a bronze breastplate, and one with a name of its own by that name.
    const short = (item: EntityId): string => {
      const it = readers.entities.get(item, C.Item);
      const row = items.byIndex(it?.type ?? 0);
      if (it?.name !== undefined && it.name !== '') return it.name;
      return row !== undefined && strings.has(`ui.send_sortie.short.${row.id}`) ? plain(item).replace(row.name, strings.get(`ui.send_sortie.short.${row.id}`)) : plain(item);
    };
    const hand = weapon === 0 ? strings.get('ui.military.unarmed_word') : plain(weapon);
    const worn = body === 0 ? strings.get('ui.send_sortie.no_armour') : plain(body);
    const words = [[hand, worn], [weapon === 0 ? hand : short(weapon), body === 0 ? worn : short(body)], [weapon === 0 ? hand : short(weapon)]].map((parts) => before + parts.join(', '));
    return words.find((w) => w.length <= room) ?? words[words.length - 1] as string;
  }

  // Column 1: who goes.

  private drawWho(s: Surface, area: Rect, choice: SortieChoice, check: SortieCheck, order: SortieOrder): number {
    const { strings, readers, registry } = this.host;
    const { draft } = this;
    const t = s.theme;
    const { col, cols } = area;
    const big = graphics(s);
    let row = area.row;
    if (choice.squads.length === 0) row += wrapLabel(s, col, row, strings.get('ui.send_sortie.no_squads'), { fg: t.alert, width: cols });
    const kinds = draft.beastKinds(choice);
    // The rows the rest of the column takes, so that two whole squads still fit: three rows a member, else two, else one.
    const chosen = choice.squads.filter((q) => draft.squads.includes(q.id));
    const members = chosen.reduce((n, q) => n + q.goes.length, 0);
    const rest = choice.squads.length + chosen.reduce((n, q) => n + q.stays.length, 0) + HAND_ROLES.length + Math.max(1, kinds.length) + 5;
    const each = [big ? 3 : 2, 2, 1].find((n) => rest + members * n <= area.rows) ?? 1;
    for (const squad of choice.squads) {
      const on = draft.squads.includes(squad.id);
      this.stop(s, { id: `squad:${squad.id}`, column: 0, rect: { col: col - 1, row, cols: cols + 1, rows: 1 }, act: () => draft.toggleSquad(squad.id) });
      tick(s, col, row, on);
      const fit = strings.get('ui.send_sortie.fit', { n: squad.goes.length, of: squad.goes.length + squad.stays.length });
      label(s, col + 4, row, squad.name, { fg: on ? t.key : t.text, width: cols - fit.length - 5, keys: false });
      label(s, col + cols - fit.length, row, fit, { fg: squad.stays.length > 0 ? t.alert : t.dim, keys: false });
      row += 1;
      if (!on) continue;
      for (const id of squad.goes) {
        // Only a sneak cares.
        const loud = order.way === 'sneak' && wearsMetal(readers, registry, id) ? strings.get('ui.send_sortie.loud') : '';
        const at = big ? col + 4 + (each > 1 ? 3 : 2) : col + 4;
        if (big) markPortrait(s, this.host, { col: col + 4, row, cols: Math.min(2, each), rows: Math.min(2, each) }, id);
        // Who was close to those it is for, where the names leave room for it.
        const close = closeText(this.host, id, draft.place.key);
        const marks = [{ text: close, fg: t.good }, { text: loud, fg: t.alert }].filter((m) => m.text !== '');
        const wide = (some: readonly { readonly text: string }[]): number => some.reduce((n, m) => n + m.text.length + 1, 0);
        const shown = col + cols - at - wide(marks) >= this.who(id).length ? marks : marks.filter((m) => m.text === loud);
        const room = col + cols - at - wide(shown);
        if (each === 1) label(s, at, row, this.kit(id, room, `${this.who(id)}, `), { width: room, keys: false });
        else {
          label(s, at, row, this.who(id), { width: room, keys: false });
          label(s, at, row + 1, this.kit(id, col + cols - at), { fg: t.dim, width: col + cols - at, keys: false });
        }
        let x = at + room;
        for (const m of shown) x += 1 + label(s, x + 1, row, m.text, { fg: m.fg, keys: false });
        row += each;
      }
      for (const { id, why } of squad.stays) {
        label(s, col + 4, row, this.staysText(id, why), { fg: t.alert, width: cols - 4, keys: false });
        row += 1;
      }
    }
    row += 1;
    separator(s, col, row, cols, strings.get('ui.send_sortie.with_them'));
    row += 1;
    for (const role of HAND_ROLES) {
      const id = draft.hands[role];
      const free = draft.handsFor(choice, role).length > 0;
      const none = strings.get(free ? 'ui.send_sortie.nobody' : 'ui.send_sortie.nobody_can');
      // With two chosen the third's keys would do nothing: the row says so instead.
      const full = id === null && !draft.handRoom();
      const hint = strings.get(full ? 'ui.send_sortie.hands_full' : `ui.send_sortie.hand_hint.${role}`);
      this.stepper(s, { id: `hand:${role}`, column: 0, col, row, cols }, strings.get(`ui.send_sortie.hand.${role}`), id === null ? none : this.who(id), id === null ? hint : '', free && !full ? (by) => draft.stepHand(choice, role, by) : null, id ?? 0);
      row += 1;
      if (id === null) continue;
      // Under the name, which has the row to itself.
      const pick = role === 'miner' ? lastPickText(this.host, id, order) : '';
      for (const [text, fg] of [[closeText(this.host, id, draft.place.key), t.good], [pick, t.alert]] as const) if (text !== '') row += wrapLabel(s, col + 9, row, text, { fg, width: cols - 9, keys: false });
    }
    if (kinds.length === 0) {
      label(s, col, row, strings.get('ui.send_sortie.no_beasts'), { fg: t.dim, width: cols, keys: false });
      row += 1;
    }
    for (const kind of kinds) {
      const beast = registry.table<{ id: string; name: string; plural?: string }>('creatures').byId(kind.species);
      const n = draft.beasts.get(kind.species) ?? 0;
      // With the most chosen the [+] would do nothing: the row says so, and one with none chosen has no keys.
      const full = n < kind.ids.length && !draft.beastRoom();
      this.stepper(s, { id: `beast:${kind.species}`, column: 0, col, row, cols }, capitalize(speciesPlural(beast)), strings.get('ui.send_sortie.of', { n, of: kind.ids.length }),
        full ? strings.get('ui.send_sortie.beasts_full') : strings.get('ui.send_sortie.carries', { n: kind.carries }), full && n === 0 ? null : (by) => draft.stepBeast(choice, kind.species, by), 0);
      row += 1;
    }
    return row + 1 + wrapLabel(s, col, row + 1, strings.get('ui.send_sortie.go_and_stay', { n: check.goes.length + order.hands.length, home: check.home }), { fg: t.value, width: cols, keys: false });
  }

  private staysText(id: EntityId, why: StaysWhy): string {
    return this.host.strings.get('ui.send_sortie.stays', { dwarf: this.who(id), why: this.host.strings.get(`ui.send_sortie.stays.${why}`) });
  }

  /** "Medic  [-] Mette Boarspark [+]  binds wounds": a value stepped by `-` and `+`. */
  private stepper(s: Surface, at: { id: string; column: number; col: number; row: number; cols: number }, name: string, value: string, hint: string, step: ((by: number) => void) | null, portrait: EntityId): void {
    const t = s.theme;
    const { col, row, cols } = at;
    const valueCol = col + 9;
    if (step !== null) this.stop(s, { id: at.id, column: at.column, rect: { col: col - 1, row, cols: cols + 1, rows: 1 }, act: () => step(1), step });
    label(s, col, row, name, { width: 8, keys: false });
    let x = valueCol;
    const press = (by: number) => (): void => {
      this.cursor = at.id;
      step?.(by);
    };
    if (step !== null) x += captionButtons(s, x, row, this.host.strings.get('ui.send_sortie.key.less'), [press(-1)], { width: 3 }) + 1;
    if (portrait !== 0 && graphics(s)) {
      markPortrait(s, this.host, { col: x, row, cols: 1, rows: 1 }, portrait);
      x += 2;
    }
    const room = col + cols - x - (step === null ? 0 : 4);
    x += label(s, x, row, value, { fg: step === null ? t.dim : t.value, width: room, keys: false }) + 1;
    if (step !== null) x += captionButtons(s, x, row, this.host.strings.get('ui.send_sortie.key.more'), [press(1)], { width: 3 });
    if (hint !== '' && x + hint.length <= col + cols) label(s, col + cols - hint.length, row, hint, { fg: t.dim, keys: false });
  }

  /** The one or two who scout. */
  private drawScouts(s: Surface, area: Rect, choice: SortieChoice): number {
    const { strings, readers, registry } = this.host;
    const { draft } = this;
    const t = s.theme;
    const { col, cols } = area;
    let { row } = area;
    row += wrapLabel(s, col, row, strings.get('ui.send_sortie.scouts_who'), { fg: t.dim, width: cols, keys: false }) + 1;
    const free = draft.scoutsFrom(choice).length > 0;
    draft.scouts.forEach((id, k) => {
      this.stepper(s, { id: `scout:${k}`, column: 0, col, row, cols }, strings.get(`ui.send_sortie.scout.${k}`), id === null ? strings.get(free ? 'ui.send_sortie.nobody' : 'ui.send_sortie.nobody_can') : this.who(id), '', free ? (by) => draft.stepScout(choice, k, by) : null, 0);
      row += 1;
      if (id === null) return;
      if (graphics(s)) markPortrait(s, this.host, { col: col + 10, row, cols: 2, rows: 2 }, id);
      const at = col + (graphics(s) ? 13 : 9);
      label(s, at, row, strings.get('ui.send_sortie.profession', { profession: this.profession(id) }), { fg: t.dim, width: col + cols - at, keys: false });
      if (wearsMetal(readers, registry, id)) row += Math.max(0, wrapLabel(s, at, row + 1, strings.get('ui.send_sortie.scout_in_metal'), { fg: t.alert, width: col + cols - at, keys: false }) - 1);
      row += 3;
    });
    const n = this.order().members.length;
    return row + 1 + wrapLabel(s, col, row + 1, strings.get('ui.send_sortie.go_and_stay', { n, home: choice.adults - n }), { fg: t.value, width: cols, keys: false });
  }

  private profession(id: EntityId): string {
    return professionOf(this.host, id).toLowerCase();
  }

  // Column 2: what they do.

  private drawWhat(s: Surface, area: Rect, check: SortieCheck, order: SortieOrder): number {
    const { strings } = this.host;
    const { draft } = this;
    const t = s.theme;
    const { col, cols } = area;
    let { row } = area;
    const heading = (key: string): void => {
      label(s, col, row, strings.get(key), { fg: t.value, width: cols, keys: false });
      row += 1;
    };
    heading('ui.send_sortie.go_in');
    for (const way of ['sneak', 'storm'] as const) {
      this.stop(s, { id: `way:${way}`, column: 1, rect: { col: col - 1, row, cols: cols + 1, rows: 1 }, act: () => draft.goIn(way) });
      const on = order.way === way;
      // The chosen one is lit as the trials are.
      const lamp = { col, row, cols: 2, rows: 1 };
      for (let c = 0; c < lamp.cols; c += 1) s.put(col + c, row, s.glyphs.index(on ? (graphics(s) ? '█' : '■') : c === 0 ? '∙' : ' '), on ? t.good : t.dim, t.black);
      if (graphics(s)) s.mark({ kind: 'toggle', rect: lamp, on, look: 'lamp' });
      label(s, col + 3, row, strings.get(`ui.send_sortie.way.${way}`), { fg: on ? t.key : t.dim, keys: false });
      row += 1;
      row += wrapLabel(s, col + 3, row, strings.get(way === 'storm' && draft.place.people !== undefined ? 'ui.send_sortie.way_text.storm_people' : `ui.send_sortie.way_text.${way}`), { fg: on ? t.text : t.dim, width: cols - 3, keys: false });
    }
    row += 1;
    const offers = draft.offers().slice(0, GOODS_SHOWN);
    heading('ui.send_sortie.take_first');
    const { ours } = draft.place;
    const killers = killersText(this.host, draft.place);
    if (killers !== '') row += wrapLabel(s, col + 2, row, killers, { fg: t.alert, width: cols - 2, keys: false });
    if (ours !== undefined) row += wrapLabel(s, col + 2, row, strings.get('ui.send_sortie.ours_before_all', { things: thingsText(strings, this.host.registry, ours, 0, true).text }), { fg: t.good, width: cols - 2, keys: false });
    for (const offer of offers) {
      const { id, good } = offer;
      const at = draft.first.indexOf(id);
      const full = at < 0 && draft.first.length === SORTIE_MAX_FIRST;
      this.stop(s, { id: `first:${id}`, column: 1, rect: { col: col - 1, row, cols: cols + 1, rows: 1 }, act: () => draft.toggleFirst(id) });
      label(s, col, row, at < 0 ? '∙' : `${at + 1}`, { fg: at < 0 ? t.dim : t.key, keys: false });
      const want = good === undefined ? undefined : this.wants.find((w) => w.covers(good));
      const why = want === undefined ? '' : want.why === '' ? strings.get('ui.send_sortie.we_lack_it') : want.why;
      label(s, col + 2, row, offerText(this.host, offer, draft.place.known === 'scouted', this.draft.place), { fg: at >= 0 ? t.key : full ? t.dim : t.text, width: cols - why.length - 3, keys: false });
      label(s, col + cols - why.length, row, why, { fg: t.good, keys: false });
      row += 1;
    }
    const note = offerNote(this.host, draft.place, order.way, offers.length);
    if (note !== '') row += wrapLabel(s, col + 2, row, note, { fg: t.dim, width: cols - 2, keys: false });
    if (offers.length > 0) row += wrapLabel(s, col + 2, row, strings.get('ui.send_sortie.then_the_rest'), { fg: t.dim, width: cols - 2, keys: false });
    row += 1;
    heading('ui.send_sortie.turn_back');
    const party = check.goes.length + order.hands.length;
    for (const turn of TURNS) {
      const on = draft.turnBack === turn;
      this.stop(s, { id: `turn:${turn}`, column: 1, rect: { col: col - 1, row, cols: cols + 1, rows: 1 }, act: () => { draft.turnBack = turn; } });
      label(s, col, row, on ? '•' : '∙', { fg: on ? t.key : t.dim, keys: false });
      label(s, col + 2, row, strings.get(`ui.send_sortie.turn.${turn}`), { fg: on ? t.key : t.text, keys: false });
      const at = turnBackAt(turn, party);
      const n = at === null || party === 0 ? '' : strings.get('ui.send_sortie.of', { n: at, of: party });
      label(s, col + cols - n.length, row, n, { fg: t.dim, keys: false });
      row += 1;
    }
    row = this.drawSupplies(s, col, row + 1, cols, check);
    const at = strings.get('ui.send_sortie.room');
    label(s, col + 2, row, at, { keys: false });
    const room = `${check.room}`;
    label(s, col + cols - room.length, row, room, { fg: t.value, keys: false });
    row += 1;
    row += wrapLabel(s, col + 2, row, strings.get('ui.send_sortie.room_means', { middling: Math.floor(check.room / 3), heavy: Math.floor(check.room / 10) }), { fg: t.dim, width: cols - 2, keys: false });
    // What the rock holds is the rare part of a cave: say that it takes a miner, in the alert colour where the order asks for it.
    const { hands } = this.draft;
    const inRock = hands.miner === null || order.way === 'sneak' ? (this.draft.place.goods ?? []).filter((g) => g.on === 'rock') : [];
    if (inRock.length > 0) {
      const wanted = inRock.some((g) => order.first.some((id) => id === g.material || id === g.good));
      const goods = listText(strings, inRock.map((g) => placeGoodText(strings, this.host.registry, g, this.draft.place.known === 'scouted')), 'and');
      row += wrapLabel(s, col + 2, row, strings.get(order.way === 'sneak' ? 'ui.send_sortie.no_digging' : 'ui.send_sortie.no_miner', { goods }), { fg: wanted ? t.alert : t.dim, width: cols - 2, keys: false });
    }
    return row + 1 + wrapLabel(s, col, row + 1, strings.get('ui.send_sortie.no_calling_back'), { fg: t.dim, width: cols, keys: false });
  }

  /** Food and drink for the road, each with what the hall has. */
  private drawSupplies(s: Surface, col: number, row: number, cols: number, check: SortieCheck): number {
    const { strings } = this.host;
    const t = s.theme;
    label(s, col, row, strings.get('ui.send_sortie.carry'), { fg: t.value, width: cols, keys: false });
    row += 1;
    for (const what of ['meals', 'drinks'] as const) {
      const { needs, has, left } = check.supplies[what];
      label(s, col + 2, row, strings.get(`ui.send_sortie.${what}`), { keys: false });
      const text = strings.get('ui.send_sortie.of', { n: needs, of: has });
      label(s, col + cols - text.length, row, text, { fg: needs > has || left < SORTIE_LARDER_KEEP_DAYS ? t.alert : t.good, keys: false });
      row += 1;
    }
    if (check.means !== undefined) row += wrapLabel(s, col + 2, row, strings.get(`ui.send_sortie.means.${check.means}`), { fg: check.means === 'axes' ? t.alert : t.good, width: cols - 2, keys: false });
    const { registry, readers } = this.host;
    // Cattle come on a rope.
    const live = this.draft.way === 'scout' ? [] : (this.draft.place.goods ?? []).filter((g) => g.what === 'animal' && !comesOnARope(registry, g.good));
    if (live.length > 0) {
      const { cages } = cagesFor(readers, registry, live);
      const beasts = listText(strings, live.map((g) => placeGoodText(strings, registry, g, this.draft.place.known === 'scouted')), 'and');
      label(s, col + 2, row, strings.get('ui.send_sortie.cages'), { keys: false });
      const text = strings.get(cages === 0 ? 'ui.send_sortie.no_cages' : 'ui.send_sortie.cages_for', { n: cages, beasts });
      row += wrapLabel(s, col + 15, row, text, { fg: cages === 0 ? t.alert : t.good, width: cols - 15, keys: false });
    }
    return row;
  }

  /** Scouts: what they do and what they bring back. */
  private drawLooking(s: Surface, area: Rect, check: SortieCheck): number {
    const { strings } = this.host;
    const t = s.theme;
    const { col, cols } = area;
    let { row } = area;
    for (const key of ['looks', 'tells'] as const) row += wrapLabel(s, col, row, strings.get(`ui.send_sortie.scouts_${key}`), { width: cols, keys: false }) + 1;
    row = this.drawSupplies(s, col, row, cols, check);
    return row + 1 + wrapLabel(s, col, row + 1, strings.get('ui.send_sortie.no_calling_back_scouts'), { fg: t.dim, width: cols, keys: false });
  }

  // Column 3: how it may go.

  private drawHow(s: Surface, area: Rect, choice: SortieChoice, check: SortieCheck, order: SortieOrder): number {
    const { strings, readers, registry } = this.host;
    const t = s.theme;
    const { col, cols } = area;
    let { row } = area;
    const scouting = order.way === 'scout';
    const say = (text: string, fg: Rgb): void => {
      if (text !== '') row += wrapLabel(s, col, row, text, { fg, width: cols, keys: false });
    };
    // What a camp of the goblins' is best for stands first.
    const truce = scouting ? null : truceLine(this.host, order.place, check.due);
    if (truce !== null) { say(truce.text, truce.bought ? t.good : t.dim); row += 1; }
    const r = this.reckoning(order, check);
    this.trying = r !== null && r.run < r.of;
    // What stands under the trials is gathered first: they keep their rows from the first, as many as a whole screen has for them.
    const under: { text: string; fg: Rgb }[] = [];
    const add = (text: string, fg: Rgb): void => { if (text !== '') under.push({ text, fg }); };
    if (r?.about === true) add(strings.get('ui.send_sortie.about'), t.alert);
    const loud = order.way === 'sneak' ? check.goes.filter((id) => wearsMetal(readers, registry, id)).length : 0;
    if (loud > 0) add(strings.get('ui.send_sortie.loud_line', { n: loud }), t.alert);
    const { due } = check;
    if (!scouting) for (const line of answerLines(this.host, order)) add(line, t.alert);
    add(raidsMeanwhile(this.host, due), t.alert);
    if (check.goes.length > 0) add(noDresserText(this.host, order, this.sorties().seenPlace(order.place)), t.alert);
    const going = [...check.goes, ...order.members, ...order.hands];
    add(noHealerText(this.host, going), t.bad);
    add(healerGoesText(this.host, going), t.alert);
    if (!scouting) {
      const guards = choice.squads.reduce((n, q) => (order.squads.includes(q.id) ? n : n + q.goes.length), 0);
      add(guards === 0 ? strings.get('ui.send_sortie.no_guards') : strings.get('ui.send_sortie.guards_left', { n: guards }), guards === 0 ? t.bad : guards < check.goes.length ? t.alert : t.text);
      if (guards > 0 && bestGo(this.host, choice, check.goes)) add(strings.get('ui.send_sortie.best_go'), t.bad);
    }
    const tallOf = (said: readonly { text: string }[]): number => said.reduce((n, line) => n + wrapHang(line.text, cols, 0).length, 0);
    const risks = !scouting && check.goes.length > 0 && this.sorties().seenPlace(order.place)?.empty === undefined;
    if (r !== null) {
      const free = area.row + area.rows - (risks ? this.worstRows(s, cols, order, check) : 0) - tallOf(under) - 2;
      row = Math.max(Math.min(row + trialsRows(r), free), drawTrials(s, { col, row, cols }, r, this.host, order, tradeText(this.host, r, check, order, this.wants))) + 1;
    } else if (scouting) {
      say(strings.get('ui.send_sortie.scouts_safe'), t.good);
      row += 1;
    } else {
      const place = this.sorties().seenPlace(order.place);
      if (place?.empty === undefined || check.goes.length === 0) say(strings.get('ui.send_sortie.no_trials'), t.dim);
      else if (place.ours === undefined && (place.goods ?? []).length === 0) say(strings.get('ui.send_sortie.nobody_for_nothing'), t.alert);
      else say(strings.get('ui.send_sortie.nobody_to_fight'), t.good);
      row += 1;
    }
    for (const line of under) say(line.text, line.fg);
    row += 1;
    if (risks) row = this.drawWorst(s, col, row, cols, order, check);
    return row;
  }

  /** The last word at the column's foot, where the eye ends: why not, or how little is left to eat here and when they are home. */
  private footLines(s: Surface, check: SortieCheck, order: SortieOrder): readonly { readonly text: string; readonly fg: Rgb }[] {
    const { strings } = this.host;
    const refusals = this.refusals(check);
    return refusals.length > 0
      ? refusals.slice(0, 2).map((refusal, k) => {
        const why = refusalText(this.host, order, refusal);
        const pressed = this.refused === JSON.stringify(order);
        return { text: pressed && k === 0 ? strings.get('ui.send_sortie.cannot', { why }) : why, fg: pressed ? s.theme.bad : s.theme.alert };
      })
      : [...larderLines(strings, check).map((text) => ({ text, fg: s.theme.alert })), { text: strings.get('ui.send_sortie.home_by', { date: sortieDate(strings, check.due) }), fg: s.theme.value }];
  }

  private refusals(check: SortieCheck): SortieCheck['refusals'] {
    return check.refusals.filter((refusal) => refusal.reason !== 'unconfirmed');
  }

  /** The last word and the keys, which stay in view whatever the column over them has to say. */
  private drawFoot(s: Surface, { col, row: top, cols }: Rect, lines: ReturnType<SendSortieScreen['footLines']>, check: SortieCheck, scouting: boolean): void {
    const { strings } = this.host;
    let row = top;
    for (const line of lines) row += wrapLabel(s, col, row, line.text, { fg: line.fg, width: cols, keys: false });
    const send = strings.get(scouting ? 'ui.send_sortie.key.send_scouts' : 'ui.send_sortie.key.send');
    const refusals = this.refusals(check);
    // T-1794: in winter no choice makes it possible, and the button's place says so.
    const winter = refusals.some((refusal) => refusal.reason === 'winter_closed');
    const n = winter ? label(s, col, row, strings.get('ui.send_sortie.wait_for_spring'), { fg: s.theme.alert, width: cols, keys: false })
      : button(s, col, row, 'Enter', send, () => this.send(), { enabled: refusals.length === 0 });
    button(s, col + n + 2, row, 'Esc', strings.get('ui.send_sortie.key.back'), () => this.host.back());
    row += 1;
    const other = this.draft.place.known === 'rumoured' && scouting ? '' : strings.get(scouting ? 'ui.send_sortie.key.raid' : 'ui.send_sortie.key.scouts');
    if (other !== '') captionButtons(s, col, row, other, [() => this.toggleScouting()], { width: cols });
    label(s, col, row + 1, strings.get('ui.send_sortie.key.move'), { fg: s.theme.dim, width: cols });
  }

  private worstLines(s: Surface, cols: number, order: SortieOrder, check: SortieCheck): readonly string[] {
    return wrapHang(worstText(this.host, order, check), cols - (graphics(s) ? 2 : 4), 0);
  }

  private worstRows(s: Surface, cols: number, order: SortieOrder, check: SortieCheck): number {
    return this.worstLines(s, cols, order, check).length + 3;
  }

  /** The red box: what is gone if nobody comes home. */
  private drawWorst(s: Surface, col: number, row: number, cols: number, order: SortieOrder, check: SortieCheck): number {
    const { strings } = this.host;
    const t = s.theme;
    const pad = graphics(s) ? 1 : 2;
    const lines = this.worstLines(s, cols, order, check);
    const box = { col: col - 1, row, cols: cols + 2, rows: lines.length + 3 };
    if (graphics(s)) s.mark({ kind: 'card', rect: box, tone: 'danger' });
    else frame(s, { col, row, cols, rows: lines.length + 3 }, t.bad);
    label(s, col + pad, row + 1, cutText(strings.get('ui.send_sortie.if_none'), cols - 2 * pad), { fg: t.bad, keys: false });
    lines.forEach((line, k) => label(s, col + pad, row + 2 + k, line, { keys: false }));
    return row + box.rows;
  }
}

/** A check box: a switch in graphics mode, `[x]` in glyph mode. */
function tick(s: Surface, col: number, row: number, on: boolean): void {
  label(s, col, row, on ? '[■]' : '[ ]', { fg: on ? s.theme.key : s.theme.dim, keys: false });
  s.mark({ kind: 'toggle', rect: { col, row, cols: 3, rows: 1 }, on, look: 'switch' });
}

/** A box of lines (glyph mode). */
function frame(s: Surface, r: Rect, fg: Rgb = s.theme.border): void {
  const put = (col: number, row: number, ch: string): void => s.put(col, row, s.glyphs.index(ch), fg, s.theme.black);
  const right = r.col + r.cols - 1;
  const foot = r.row + r.rows - 1;
  for (let col = r.col + 1; col < right; col += 1) [r.row, foot].forEach((row) => put(col, row, '─'));
  for (let row = r.row + 1; row < foot; row += 1) [r.col, right].forEach((col) => put(col, row, '│'));
  put(r.col, r.row, '┌');
  put(right, r.row, '┐');
  put(r.col, foot, '└');
  put(right, foot, '┘');
}
