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
import { seasonOf, yearOf } from '@core/calendar';
import { normalizeKey, type KeyPress } from '@platform/input';
import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import type { ItemsReader } from '@systems/items';
import { CARAVAN_BAN_REP } from '@systems/trade/constants';
import { cagesFor, SORTIE_MAX_FIRST, type SortieCheck, type SortieChoice, type SortieOrder, type SortiesReader, type StaysWhy, type TurnBack } from '@systems/sorties';
import { markPortrait } from '../graphical/portraits';
import type { KeyContext } from '../keymap';
import { capitalize, listText, reputationFigure, speciesPlural } from '../messages';
import { professionOf } from '../panels/units';
import { gearName, heldWeapon } from '../panels/gear';
import { graphics, rowMark } from '../panels/gfx';
import { placeGoods, placeGoodText, placeHeldBy, placeSprite, placeStanding } from '../place-lines';
import { clickHit, type CellPointer, type Screen } from '../screen';
import { goodId, HAND_ROLES, SortieDraft, wearsMetal } from '../sorties/draft';
import { answerLines, bestGo, peopleWords, raidsMeanwhile, refusalText, unseenText, spreadText, takingsText, tradeText, trialsText, turnBackAt, turnsEarly, worstText } from '../sorties/send-words';
import { hallWants, type Want } from '../sorties/wants';
import { sortieDate, sortieTitle } from '../sorties/words';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { button, captionButtons, cutText, drawTooltip, label, separator, wrapHang, wrapLabel } from '../widgets';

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

/** The window: cells kept free at the screen's sides in graphics mode, and its most rows. */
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
/** Lamps in a row: 48 are three rows of 16. */
const LAMPS_ACROSS = 16;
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
    return order.way === 'scout' || no ? null : this.host.reckoner?.look(order) ?? null;
  }

  // ---------- sending ----------

  /** Send them: nothing while the order would be refused; each second yes it owes is asked first. */
  send(): void {
    const order = this.order();
    const check = this.sorties().check(order);
    if (check.refusals.some((r) => r.reason !== 'unconfirmed')) return;
    const { strings, readers } = this.host;
    const { confirmed } = this.draft;
    const owed = check.confirmations.find((c) => !c.given);
    const ask = (id: string, key: string, params: Readonly<Record<string, string | number>>): void => {
      this.host.confirm(key, params, (yes) => {
        if (!yes) return;
        confirmed.push(id);
        this.send();
      });
    };
    // Whom we rob is asked before how it may go.
    const robs = check.confirmations.find((c) => c.kind === 'robs' && !c.given);
    if (robs?.kind === 'robs') {
      ask(robs.id, robs.standing.after <= CARAVAN_BAN_REP ? 'c_sortie_robs_deep' : 'c_sortie_robs', { people: capitalize(peopleWords(this.host.registry, robs.civ)), now: robs.standing.now === 0 ? '0' : reputationFigure(robs.standing.now), after: reputationFigure(robs.standing.after) });
      return;
    }
    const odds = this.reckoning(order, check);
    // Asked once for this very order: another party has other odds.
    const same = `odds:${JSON.stringify({ ...order, confirmed: [] })}`;
    if (odds !== null && odds.askOdds && !confirmed.includes(same)) {
      ask(same, 'c_sortie_odds', { n: odds.lost, of: odds.run });
      return;
    }
    if (owed?.kind === 'artifact') {
      const item = readers.entities.get(owed.itemId, C.Item);
      const dwarf = readers.entities.get(owed.dwarfId, C.Creature)?.name ?? strings.get('announce.unknown_dwarf');
      ask(owed.id, 'c_sortie_artifact', { dwarf, artifact: item?.name ?? gearName(readers, this.host.registry, strings, owed.itemId), value: Math.round(readers.of<ItemsReader>('13').value(owed.itemId)).toLocaleString('en-US') });
      return;
    }
    this.host.submit({ type: 'SendSortie', ...order, confirmed: order.confirmed.filter((id) => !id.startsWith('odds:')) });
    this.host.sent();
  }

  // ---------- input ----------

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
    else return false;
    return true;
  }

  private toggleScouting(): void {
    if (this.draft.place.known !== 'rumoured' || this.draft.way !== 'scout') this.draft.toggleScouting();
    this.cursor = '';
  }

  private walk(by: number): void {
    const now = this.stops.find((s) => s.id === this.cursor);
    const column = this.stops.filter((s) => s.column === (now?.column ?? 0));
    const at = now === undefined ? -1 : column.indexOf(now);
    this.cursor = column[Math.max(0, Math.min(column.length - 1, at + by))]?.id ?? this.cursor;
  }

  /** To the stop of the next column nearest the cursor's row. */
  private cross(by: number): void {
    const now = this.stops.find((s) => s.id === this.cursor);
    const columns = [...new Set(this.stops.map((s) => s.column))].sort((a, b) => a - b);
    const to = columns[(columns.indexOf(now?.column ?? 0) + by + columns.length) % columns.length];
    const row = now?.rect.row ?? 0;
    const near = this.stops.filter((s) => s.column === to).sort((a, b) => Math.abs(a.rect.row - row) - Math.abs(b.rect.row - row))[0];
    if (near !== undefined) this.cursor = near.id;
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
    const box = { col: side, row: 0, cols: s.cols - 2 * side, rows: Math.min(s.rows - 2, order.way === 'scout' ? SCOUTS_ROWS : answerLines(this.host, order.place).length > 0 ? ANSWER_ROWS : WINDOW_ROWS) };
    box.row = Math.floor((s.rows - box.rows) / 2);
    const title = sortieTitle(this.host, order);
    if (graphics(s)) {
      s.fill(box, t.black);
      s.mark({ kind: 'panel', rect: box, title });
    } else frame(s, box);
    label(s, box.col + 1, box.row, title, { fg: t.key, keys: false });
    this.drawHead(s, box, check, order);
    const width = Math.floor((box.cols - 4 - 2 * GUTTER) / 3);
    const top = box.row + HEAD_ROWS;
    const area = (k: number): Rect => ({ col: box.col + 2 + k * (width + GUTTER), row: top + 2, cols: width, rows: box.rows - HEAD_ROWS - 3 });
    const scouting = order.way === 'scout';
    (['who', 'what', 'how'] as const).forEach((id, k) => separator(s, area(k).col, top, width, strings.get(`ui.send_sortie.head.${id}`)));
    if (scouting) this.drawScouts(s, area(0), choice);
    else this.drawWho(s, area(0), choice, check, order);
    if (scouting) this.drawLooking(s, area(1), check);
    else this.drawWhat(s, area(1), check, order);
    this.drawHow(s, area(2), choice, check, order);
    if (this.stops.every((stop) => stop.id !== this.cursor)) this.cursor = this.stops[0]?.id ?? '';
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
    label(s, col, box.row + 2, held === '' ? `${what}.` : strings.get('ui.send_sortie.place', { what, who: held }), { width, keys: false });
    const goods = placeGoods(strings, registry, place);
    if (goods === '') label(s, col, box.row + 3, strings.get(place.known === 'scouted' ? 'ui.sorties.nothing_left' : 'ui.sorties.scouts_would_tell'), { fg: t.dim, width, keys: false });
    else label(s, col, box.row + 3, strings.get(place.known === 'scouted' ? 'ui.sorties.holds' : 'ui.sorties.said', { goods }), { fg: t.good, width, keys: false });
    const { out, there, home, total } = check.days;
    label(s, col, box.row + 4, strings.get('ui.send_sortie.days', { out, there, home, total, date: sortieDate(strings, check.due) }), { fg: t.value, width, keys: false });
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

  private drawWho(s: Surface, area: Rect, choice: SortieChoice, check: SortieCheck, order: SortieOrder): void {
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
        const room = col + cols - at - (loud === '' ? 0 : loud.length + 1);
        if (each === 1) label(s, at, row, this.kit(id, room, `${this.who(id)}, `), { width: room, keys: false });
        else {
          label(s, at, row, this.who(id), { width: room, keys: false });
          label(s, at, row + 1, this.kit(id, col + cols - at), { fg: t.dim, width: col + cols - at, keys: false });
        }
        if (loud !== '') label(s, col + cols - loud.length, row, loud, { fg: t.alert, keys: false });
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
      const hint = strings.get(`ui.send_sortie.hand_hint.${role}`);
      this.stepper(s, { id: `hand:${role}`, column: 0, col, row, cols }, strings.get(`ui.send_sortie.hand.${role}`), id === null ? none : this.who(id), id === null ? hint : '', free ? (by) => draft.stepHand(choice, role, by) : null, id ?? 0);
      row += 1;
    }
    if (kinds.length === 0) {
      label(s, col, row, strings.get('ui.send_sortie.no_beasts'), { fg: t.dim, width: cols, keys: false });
      row += 1;
    }
    for (const kind of kinds) {
      const beast = registry.table<{ id: string; name: string; plural?: string }>('creatures').byId(kind.species);
      this.stepper(s, { id: `beast:${kind.species}`, column: 0, col, row, cols }, capitalize(speciesPlural(beast)), strings.get('ui.send_sortie.of', { n: draft.beasts.get(kind.species) ?? 0, of: kind.ids.length }),
        strings.get('ui.send_sortie.carries', { n: kind.carries }), (by) => draft.stepBeast(choice, kind.species, by), 0);
      row += 1;
    }
    wrapLabel(s, col, row + 1, strings.get('ui.send_sortie.go_and_stay', { n: check.goes.length + order.hands.length, home: check.home }), { fg: t.value, width: cols, keys: false });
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
  private drawScouts(s: Surface, area: Rect, choice: SortieChoice): void {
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
    wrapLabel(s, col, row + 1, strings.get('ui.send_sortie.go_and_stay', { n, home: choice.adults - n }), { fg: t.value, width: cols, keys: false });
  }

  private profession(id: EntityId): string {
    return professionOf(this.host, id).toLowerCase();
  }

  // Column 2: what they do.

  private drawWhat(s: Surface, area: Rect, check: SortieCheck, order: SortieOrder): void {
    const { strings, registry } = this.host;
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
      label(s, col, row, on ? '•' : '∙', { fg: on ? t.key : t.dim, keys: false });
      label(s, col + 2, row, strings.get(`ui.send_sortie.way.${way}`), { fg: on ? t.key : t.text, keys: false });
      row += 1;
      row += wrapLabel(s, col + 2, row, strings.get(way === 'storm' && draft.place.people !== undefined ? 'ui.send_sortie.way_text.storm_people' : `ui.send_sortie.way_text.${way}`), { fg: t.dim, width: cols - 2, keys: false });
    }
    row += 1;
    const goods = (draft.place.goods ?? []).flatMap((good) => {
      const id = goodId(registry, good);
      return id === null ? [] : [{ id, good }];
    }).filter((g, k, all) => all.findIndex((o) => o.id === g.id) === k).slice(0, GOODS_SHOWN);
    heading('ui.send_sortie.take_first');
    if (goods.length === 0) row += wrapLabel(s, col + 2, row, strings.get('ui.send_sortie.take_nothing_known'), { fg: t.dim, width: cols - 2, keys: false });
    for (const { id, good } of goods) {
      const at = draft.first.indexOf(id);
      const full = at < 0 && draft.first.length === SORTIE_MAX_FIRST;
      this.stop(s, { id: `first:${id}`, column: 1, rect: { col: col - 1, row, cols: cols + 1, rows: 1 }, act: () => draft.toggleFirst(id) });
      label(s, col, row, at < 0 ? '∙' : `${at + 1}`, { fg: at < 0 ? t.dim : t.key, keys: false });
      const want = this.wants.find((w) => w.covers(good));
      const why = want === undefined ? '' : want.why === '' ? strings.get('ui.send_sortie.we_lack_it') : want.why;
      label(s, col + 2, row, placeGoodText(strings, registry, good, draft.place.known === 'scouted'), { fg: at >= 0 ? t.key : full ? t.dim : t.text, width: cols - why.length - 3, keys: false });
      label(s, col + cols - why.length, row, why, { fg: t.good, keys: false });
      row += 1;
    }
    if (goods.length > 0) row += wrapLabel(s, col + 2, row, strings.get('ui.send_sortie.then_the_rest'), { fg: t.dim, width: cols - 2, keys: false });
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
    wrapLabel(s, col, row + 1, strings.get('ui.send_sortie.no_calling_back'), { fg: t.dim, width: cols, keys: false });
  }

  /** Food and drink for the road, each with what the hall can spare. */
  private drawSupplies(s: Surface, col: number, row: number, cols: number, check: SortieCheck): number {
    const { strings } = this.host;
    const t = s.theme;
    label(s, col, row, strings.get('ui.send_sortie.carry'), { fg: t.value, width: cols, keys: false });
    row += 1;
    for (const what of ['meals', 'drinks'] as const) {
      const { needs, spare } = check.supplies[what];
      label(s, col + 2, row, strings.get(`ui.send_sortie.${what}`), { keys: false });
      const text = strings.get('ui.send_sortie.needs_spare', { n: needs, spare });
      label(s, col + cols - text.length, row, text, { fg: needs > spare ? t.alert : t.good, keys: false });
      row += 1;
    }
    const { registry, readers } = this.host;
    const live = this.draft.way === 'scout' ? [] : (this.draft.place.goods ?? []).filter((g) => g.what === 'animal');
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
  private drawLooking(s: Surface, area: Rect, check: SortieCheck): void {
    const { strings } = this.host;
    const t = s.theme;
    const { col, cols } = area;
    let { row } = area;
    for (const key of ['looks', 'tells'] as const) row += wrapLabel(s, col, row, strings.get(`ui.send_sortie.scouts_${key}`), { width: cols, keys: false }) + 1;
    row = this.drawSupplies(s, col, row, cols, check);
    wrapLabel(s, col, row + 1, strings.get('ui.send_sortie.no_calling_back_scouts'), { fg: t.dim, width: cols, keys: false });
  }

  // Column 3: how it may go.

  private drawHow(s: Surface, area: Rect, choice: SortieChoice, check: SortieCheck, order: SortieOrder): void {
    const { strings, readers, registry } = this.host;
    const t = s.theme;
    const { col, cols } = area;
    let { row } = area;
    const scouting = order.way === 'scout';
    const say = (text: string, fg: Rgb): void => {
      if (text !== '') row += wrapLabel(s, col, row, text, { fg, width: cols, keys: false });
    };
    const r = this.reckoning(order, check);
    if (r !== null) row = this.drawTrials(s, { col, row, cols }, r, check, order) + 1;
    else if (scouting) {
      say(strings.get('ui.send_sortie.scouts_safe'), t.good);
      row += 1;
    } else {
      say(strings.get('ui.send_sortie.no_trials'), t.dim);
      row += 1;
    }
    if (r?.about === true) say(strings.get('ui.send_sortie.about'), t.alert);
    const loud = order.way === 'sneak' ? check.goes.filter((id) => wearsMetal(readers, registry, id)).length : 0;
    if (loud > 0) say(strings.get('ui.send_sortie.loud_line', { n: loud }), t.alert);
    const { due } = check;
    if (!scouting) for (const line of answerLines(this.host, order.place)) say(line, t.alert);
    say(raidsMeanwhile(this.host, { year: yearOf(due), season: seasonOf(due) }), t.alert);
    if (!scouting) {
      const guards = choice.squads.reduce((n, q) => (order.squads.includes(q.id) ? n : n + q.goes.length), 0);
      say(guards === 0 ? strings.get('ui.send_sortie.no_guards') : strings.get('ui.send_sortie.guards_left', { n: guards }), guards === 0 ? t.bad : guards < check.goes.length ? t.alert : t.text);
      if (guards > 0 && bestGo(this.host, choice, check.goes)) say(strings.get('ui.send_sortie.best_go'), t.bad);
    }
    row += 1;
    if (!scouting && check.goes.length > 0) row = this.drawWorst(s, col, row, cols, order, check);
    // The last word at the column's foot, where the eye ends: why not, or when they are home.
    const refusals = check.refusals.filter((refusal) => refusal.reason !== 'unconfirmed');
    const lines = refusals.length > 0
      ? refusals.slice(0, 2).map((refusal) => ({ text: refusalText(this.host, order, refusal), fg: t.alert }))
      : [{ text: strings.get('ui.send_sortie.home_by', { date: sortieDate(strings, due) }), fg: t.value }];
    const tall = lines.reduce((n, line) => n + wrapHang(line.text, cols, 0).length, 0);
    row = Math.max(row + 1, area.row + area.rows - tall - 3);
    for (const line of lines) say(line.text, line.fg);
    const send = strings.get(scouting ? 'ui.send_sortie.key.send_scouts' : 'ui.send_sortie.key.send');
    const n = button(s, col, row, 'Enter', send, () => this.send(), { enabled: refusals.length === 0 });
    button(s, col + n + 2, row, 'Esc', strings.get('ui.send_sortie.key.back'), () => this.host.back());
    row += 1;
    const other = this.draft.place.known === 'rumoured' && scouting ? '' : strings.get(scouting ? 'ui.send_sortie.key.raid' : 'ui.send_sortie.key.scouts');
    if (other !== '') captionButtons(s, col, row, other, [() => this.toggleScouting()], { width: cols });
    label(s, col, row + 1, strings.get('ui.send_sortie.key.move'), { fg: t.dim, width: cols });
  }

  /**
   * The trial fights: a lamp for each, those that were won first, then those that turned back, then
   * those that were lost, so that the odds are read at a glance; the ones still to come are dark.
   */
  private drawTrials(s: Surface, top: { col: number; row: number; cols: number }, r: Reckoning, check: SortieCheck, order: SortieOrder): number {
    const { col, cols } = top;
    let { row } = top;
    const { strings } = this.host;
    const t = s.theme;
    row += wrapLabel(s, col, row, trialsText(strings, r), { fg: t.value, width: cols, keys: false });
    const wide = Math.max(1, Math.floor(cols / LAMPS_ACROSS));
    r.ends.forEach((_, k) => {
      const fg = k < r.won ? t.good : k < r.won + r.turnedBack ? t.alert : k < r.run ? t.bad : t.dim;
      const at = { col: col + (k % LAMPS_ACROSS) * wide, row: row + Math.floor(k / LAMPS_ACROSS), cols: wide, rows: 1 };
      const lit = k < r.run;
      for (let c = 0; c < wide; c += 1) s.put(at.col + c, at.row, s.glyphs.index(c === wide - 1 && wide > 1 && !graphics(s) ? ' ' : lit ? (graphics(s) ? '█' : '■') : '░'), fg, t.black);
      if (graphics(s)) s.mark({ kind: 'toggle', rect: at, on: lit, look: 'lamp' });
    });
    row += Math.ceil(r.ends.length / LAMPS_ACROSS);
    let x = col;
    for (const [key, n, fg] of [['won', r.won, t.good], ['turned_back', r.turnedBack, t.alert], ['lost', r.lost, t.bad]] as const) x += label(s, x, row, strings.get(`ui.send_sortie.count.${key}`, { n }), { fg: r.run === 0 ? t.dim : fg, width: col + cols - x, keys: false }) + 3;
    row += 2;
    const fact = (key: string, text: string, fg: Rgb): void => {
      if (text === '') return;
      const name = strings.get(key);
      label(s, col, row, name, { fg: t.dim, keys: false });
      row += wrapLabel(s, col + 14, row, text, { fg, width: cols - 14, keys: false });
    };
    if (r.down !== undefined) fact('ui.send_sortie.struck_down', spreadText(strings, r.down), t.text);
    if (r.gone !== undefined) fact('ui.send_sortie.not_home', spreadText(strings, r.gone), r.gone.usual > 0 ? t.bad : r.gone.most > 0 ? t.alert : t.good);
    if (r.taken !== undefined) fact('ui.send_sortie.taken', spreadText(strings, r.taken), r.taken.usual > 0 ? t.bad : t.alert);
    if (r.run > 0) fact('ui.send_sortie.likely_home', takingsText(this.host, r) || strings.get('ui.send_sortie.nothing'), r.takings.length > 0 ? t.good : t.dim);
    if (turnsEarly(r)) row += wrapLabel(s, col, row, strings.get('ui.send_sortie.turns_early', { n: r.turnedBack, of: r.run }), { fg: t.alert, width: cols, keys: false });
    const trade = tradeText(this.host, r, check, order, this.wants);
    if (trade.text !== '') row += wrapLabel(s, col, row, trade.text, { fg: trade.poor ? t.alert : t.good, width: cols, keys: false });
    const unseen = unseenText(strings, r);
    if (unseen !== '') row += wrapLabel(s, col, row, unseen, { fg: t.alert, width: cols, keys: false });
    return row;
  }

  /** The red box: what is gone if nobody comes home. */
  private drawWorst(s: Surface, col: number, row: number, cols: number, order: SortieOrder, check: SortieCheck): number {
    const { strings } = this.host;
    const t = s.theme;
    const pad = graphics(s) ? 1 : 2;
    const lines = wrapHang(worstText(this.host, order, check), cols - 2 * pad, 0);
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
