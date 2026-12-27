/**
 * The tale of a raid (`ui-screens/menus-and-world.md` § A tale; 27 § The tale): the words it was told in, and the
 * fight itself, fought again on its own small map in a brass frame, to be watched as often as one likes. The hall
 * stands still behind it, and nothing that happens here is of the hall.
 *
 * The words are `sorties/tale-words.ts`'s, the rules of the telling (pace, stops, whom the picture is on)
 * `sorties/tale-show.ts`'s; the fight and its map are the app's.
 */

import { C } from '@core/components';
import { SIM_TICKS_PER_SECOND } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import { normalizeKey, type KeyPress } from '@platform/input';
import type { Rect } from '@render/cellbuffer';
import type { MapMark } from '@render/map-marks';
import type { TilePoint } from '@render/map-view';
import { TALES_PINNED_MOST, type FilmedEnd, type SortiesReader, type SortieView, type TaleLine } from '@systems/sorties';
import { lineText } from '../announcements';
import { markPortrait } from '../graphical/portraits';
import type { KeyContext } from '../keymap';
import { creatureNameOf } from '../creature-name';
import { drawCreatureView, drawItemView, drawTileList, itemTitle, LookScroll, tileTitle } from '../panels/look';
import type { LookFoot } from '../panels/look-gone';
import type { LookTarget } from '../panels/look-links';
import { colorOf } from '../panels/log';
import { graphics, rowMark } from '../panels/gfx';
import { placeSprite } from '../place-lines';
import { clickHit, type CellPointer, type CellWheel, type Screen } from '../screen';
import { atCage, endOf, foeOf, fromAbove, middleOf, momentOf, rescueOf, stopsOf, stopTick, toldPace, whereOf, type TalePicture, type TaleShow, type Tone } from '../sorties/tale-show';
import { cageLine, doingText, foesText, lineAt, taleDate, taleHead, tookText, whyNot } from '../sorties/tale-words';
import { placeOf, sortieTitle, toldText, type SortieWords } from '../sorties/words';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { bar, captionButtons, drawTooltip, label, scrolledBody, scrollKey, scrollView, separator, wrapHang, wrapLabel, type CaptionRun } from '../widgets';

/** The panel's width, its frame in it; the rows of the foot. */
const PANEL_COLS = 42;
const FOOT_ROWS = 5;
/** The longest time a frame may stand for: a window that slept does not wake at the fight's end. */
const FRAME_MS_MOST = 100;
/** The most ticks one frame fights. */
const FRAME_TICKS_MOST = 20;
/** How fast the picture goes to where it is wanted: two thirds of the way in so many ms. */
const GLIDE_MS = 450;
/** How long a line of the tale stands under the picture while it is watched, and how long at the least when more is to be told. */
const CAPTION_MS = 5000;
const CAPTION_MS_LEAST = 2400;
/** A line whose moment is so many ticks past is not put under the picture any more: what it says is so no longer. */
const CAPTION_TICKS = 100;
/** `step`: a quarter of a second of the fight. */
const STEP_TICKS = 5;
/** `back` within so many ticks of a stop goes to the stop before it. */
const BACK_GRACE = 25;
/** More of them than this stand a line each, with no portrait. */
const PORTRAITS_MOST = 9;
const PACES = [0.5, 1, 2, 4] as const;
const PACE_WORDS = ['half', '1', '2', '4'] as const;

/** What Look shows here: a creature, a thing or a tile of the small map. */
type Looked = Extract<LookTarget, { kind: 'creature' | 'item' }> | { readonly kind: 'tile'; readonly tile: TileIndex };

export interface TaleHost {
  /** The hall's. */
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
  /** The fight and its map; null when it cannot be watched: it is not kept, or the small map cannot be made of its record any more. */
  readonly show: TaleShow | null;
  readonly picture: TalePicture | null;
  reducedMotion(): boolean;
  /** Keep the tale's fight, or let it go. Absent while nothing can be ordered. */
  keep?(on: boolean): void;
  /** A line of the tale is told: its pen is heard (26 § Interface sounds). */
  wrote?(): void;
  /** The tale of another raid in this one's place. */
  other(sortieId: number): void;
  back(): void;
}

export class TaleScreen implements Screen {
  readonly id = 'tale' as const;
  /** Times the hall's own speed; `told`: as `toldPace` has it. */
  pace: 'told' | (typeof PACES)[number] = 'told';
  paused = false;
  /** Whom the picture stays on; null: the tale leads. */
  following: EntityId | null = null;
  /** The player has moved the picture himself. */
  free = false;
  target: Looked | null = null;
  log = false;
  private before: Looked[] = [];
  private readonly looks = new LookScroll();
  private readonly side = scrollView();
  private lastMs: number | null = null;
  private owed = 0;
  /** The next frame's picture stands where it is wanted at once: the first, and after a jump. */
  private jump = true;
  /** The fight was gone to a place of, and the line of there is still to be found. */
  private landed = false;
  private line = -1;
  /** How long `line` has been told, in ms of watching. */
  private lineFor = 0;
  private notice = '';
  private last: Surface | null = null;
  private map: Rect = { col: 0, row: 0, cols: 1, rows: 1 };
  private pointer: { col: number; row: number } | null = null;
  private drag: { px: number; py: number; moved: boolean } | null = null;

  constructor(private readonly host: TaleHost, readonly sortieId: number) {}

  translatedKeys(): readonly KeyContext[] { return ['tale', 'look_panel', 'panel', 'map']; }
  captionKeys(): readonly KeyContext[] { return ['tale', 'look_panel', 'panel']; }

  sortie(): SortieView | undefined {
    return this.host.readers.of<SortiesReader>('27').sent().find((s) => s.id === this.sortieId);
  }

  /** The fight, once it is known to be the one the tale is of. */
  private get show(): TaleShow | null {
    return this.host.show?.state === 'ready' ? this.host.show : null;
  }

  private get over(): boolean {
    const { show } = this;
    return show !== null && show.result !== null && show.tick >= endOf(show.result);
  }

  // ---------- time ----------

  /** The time that has passed since the last frame: the fight goes on by it, and the picture after it. */
  advance(nowMs: number): void {
    const ms = this.lastMs === null ? 0 : Math.min(FRAME_MS_MOST, Math.max(0, nowMs - this.lastMs));
    this.lastMs = nowMs;
    const { show } = this;
    if (show !== null && show.result !== null && !this.paused && !this.over) {
      this.owed += (ms / 1000) * SIM_TICKS_PER_SECOND * (this.pace === 'told' ? this.toldPace(show.result, show.tick) : this.pace);
      const ticks = Math.min(FRAME_TICKS_MOST, Math.floor(this.owed));
      this.owed = Math.min(this.owed - ticks, 1);
      show.play(Math.min(ticks, endOf(show.result) - show.tick));
    }
    if (!this.paused) this.lineFor += ms;
    if (show !== null) this.told(show);
    this.landed = false;
    this.lead(ms);
  }

  private get lines(): readonly TaleLine[] {
    return this.sortie()?.tale?.lines ?? [];
  }

  /** The words go with the picture: what happened at once is told one line after the other, and what is long past is passed over. A jump is where it is. */
  private told(show: TaleShow): void {
    const { lines, over } = this;
    const { result } = show;
    // A rescue ends on the cage, whatever else the tale has to tell.
    const cage = over && result !== null && rescueOf(result) !== null ? cageLine(lines) : -1;
    const line = cage >= 0 ? cage : over ? lines.length - 1 : lineAt(lines, show.tick);
    const past = (k: number): boolean => (lines[k]?.at ?? -1) >= 0 && show.tick - (lines[k]?.at ?? 0) > CAPTION_TICKS;
    if (this.landed && show.tick > 0) this.tell(line, !over && past(line));
    else if ((cage >= 0 ? line !== this.line : line > this.line) && !this.paused && (this.line < 0 || this.lineFor >= CAPTION_MS_LEAST)) {
      let next = cage >= 0 ? cage : this.line + 1;
      while (next < line && past(next)) next += 1;
      this.tell(next, !over && past(next));
    }
  }

  private tell(line: number, past: boolean): void {
    if (!past && line !== this.line) this.host.wrote?.();
    this.line = line;
    this.lineFor = past ? CAPTION_MS + 1 : 0;
  }

  /** While the road is still being told nothing hurries: they are not to be in the middle of it before a word was said. */
  private toldPace(result: FilmedEnd, tick: number): number {
    const waiting = this.lines[this.line + 1];
    return waiting !== undefined && waiting.at < 0 ? Math.min(1, toldPace(result, tick)) : toldPace(result, tick);
  }

  /** The picture goes to whom it follows, or where the tale has it. */
  private lead(ms: number): void {
    const { host: { show, picture } } = this;
    if (show === null || picture === null || show.state === 'changed') return;
    const to = this.following !== null ? this.placeOf(show, this.following) : this.free ? null : this.wanted(show);
    if (to === null) return;
    picture.glide(this.following === null ? fromAbove(show, to) : to, this.jump || this.host.reducedMotion() ? 1 : 1 - Math.exp(-ms / GLIDE_MS));
    this.jump = false;
  }

  private placeOf(show: TaleShow, id: EntityId): TilePoint | null {
    const p = show.readers.entities.get(id, C.Position);
    return p === undefined ? show.lastSeen(id) : { x: p.x, y: p.y, z: p.z };
  }

  private wanted(show: TaleShow): TilePoint | null {
    const where = show.result === null ? null : whereOf(show.result, show.tick);
    if (where !== null) return show.readers.map.unpack(where);
    if (show.result !== null && show.cage !== null && atCage(show.result, show.tick)) return show.cage;
    const id = show.result === null ? null : momentOf(show.result, show.tick);
    if (id === null) return middleOf(show);
    const p = this.placeOf(show, id);
    // One who fights is seen with what he fights.
    const foe = foeOf(show.readers, id);
    const other = foe === null ? null : this.placeOf(show, foe);
    return p === null || other === null ? p : { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2, z: p.z };
  }

  /** Be at a tick of the fight. */
  seek(tick: number): void {
    if (this.show === null) return;
    this.show.seek(this.show.result === null ? tick : Math.min(tick, endOf(this.show.result)));
    this.owed = 0;
    this.line = -1;
    this.jump = true;
    this.landed = true;
  }

  private stops(): readonly number[] {
    const result = this.show?.result ?? null;
    return result === null ? [] : [...new Set(stopsOf(result).map((m) => stopTick(m, result)))];
  }

  next(): void {
    const tick = this.show?.tick ?? 0;
    this.seek(this.stops().find((t) => t > tick) ?? Infinity);
  }

  back(): void {
    const tick = this.show?.tick ?? 0;
    this.seek(this.stops().filter((t) => t < tick - BACK_GRACE).pop() ?? 0);
  }

  private setPace(pace: 'told' | (typeof PACES)[number]): void {
    this.pace = pace;
    this.paused = false;
  }

  private pause(): void {
    if (this.over) {
      this.seek(0);
      this.paused = false;
    } else this.paused = !this.paused;
  }

  // ---------- whom to look at ----------

  private follow(id: EntityId | null): void {
    this.following = id;
    this.free = false;
  }

  private followKey(): void {
    const { show } = this;
    if (show === null) return;
    if (this.following !== null || this.free) this.follow(null);
    else this.follow((show.result === null ? null : momentOf(show.result, show.tick)) ?? show.people.find((id) => show.readers.entities.has(id, C.Position)) ?? null);
  }

  /** Open a link of Look's; a room or an idea has no view here. */
  private open(to: LookTarget): void {
    if (to.kind === 'creature' || to.kind === 'item') this.look(to);
  }

  private look(target: Looked | null): void {
    if (this.target !== null && target !== null) this.before.push(this.target);
    if (target === null) this.before = [];
    this.target = target;
  }

  private lookKey(): void {
    const { show } = this;
    if (show === null) return;
    if (this.target !== null) this.look(null);
    else {
      // The dead cannot be looked at: one who is there, if anybody is.
      const alive = (who: EntityId | null): who is EntityId => who !== null && show.readers.entities.alive(who);
      const id = [this.following, show.result === null ? null : momentOf(show.result, show.tick), ...show.people].find(alive);
      if (id !== undefined) this.look({ kind: 'creature', id });
    }
  }

  private targetPlace(): TilePoint | null {
    const { show, target } = this;
    if (show === null || target === null) return null;
    if (target.kind === 'creature') return this.placeOf(show, target.id);
    const tile = target.kind === 'item' ? show.readers.of<{ tileOf(id: EntityId): TileIndex }>('13').tileOf(target.id) : null;
    return tile === null || tile < 0 ? null : show.readers.map.unpack(tile);
  }

  private lookBack(): void {
    this.target = this.before.pop() ?? null;
  }

  private foot(): LookFoot {
    const id = this.target?.kind === 'creature' ? this.target.id : null;
    return {
      following: id !== null && this.following === id,
      centre: () => {
        const p = this.targetPlace();
        if (p !== null) this.host.picture?.glide(p, 1);
        this.free = true;
        this.following = null;
      },
      follow: () => { if (id !== null) this.follow(this.following === id ? null : id); },
      here: () => {
        const p = this.targetPlace();
        const { show } = this;
        if (p !== null && show !== null) this.look({ kind: 'tile', tile: show.readers.map.index(p.x, p.y, p.z) });
      },
      back: () => this.lookBack(),
      link: () => { this.looks.cycle(1); },
      noCare: true,
    };
  }

  /** Every raid there is a tale of, the oldest first. */
  private tales(): readonly SortieView[] {
    return this.host.readers.of<SortiesReader>('27').sent().filter((s) => s.tale !== undefined);
  }

  /** The tale of the raid before (-1) or after this one. */
  private neighbour(by: 1 | -1): SortieView | undefined {
    const tales = this.tales();
    return tales[tales.findIndex((s) => s.id === this.sortieId) + by];
  }

  private turnTo(by: 1 | -1): void {
    const to = this.neighbour(by);
    if (to !== undefined) this.host.other(to.id);
  }

  private keep(): void {
    const tale = this.sortie()?.tale;
    if (tale === undefined || (!tale.watch && !tale.pinned)) return;
    const kept = this.tales().filter((s) => s.tale?.pinned === true).length;
    if (!tale.pinned && kept >= TALES_PINNED_MOST) this.notice = this.host.strings.get('reject.tale_limit');
    else {
      this.notice = '';
      this.host.keep?.(!tale.pinned);
    }
  }

  // ---------- input ----------

  key(press: KeyPress): boolean {
    if (press.alt || press.meta) return false;
    const key = normalizeKey(press.key);
    const view = this.host.picture?.view;
    if (press.ctrl) {
      if (this.show === null || view === undefined) return false;
      if (key === '↑' || key === '↓') view.zoom(key === '↑' ? 1 : -1);
      else if (key === '←' || key === '→') view.turn(key === '←' ? -1 : 1);
      else return false;
      return true;
    }
    if (key === 'Esc') {
      this.host.back();
      return true;
    }
    if (key === 'p') {
      this.keep();
      return true;
    }
    if (key === '[' || key === ']') {
      this.turnTo(key === '[' ? -1 : 1);
      return true;
    }
    if (this.target !== null && this.lookPanelKey(key, press.shift)) return true;
    if (this.show !== null && this.watchKey(key, press.shift)) return true;
    return scrollKey(this.side, press);
  }

  private lookPanelKey(key: string, shift: boolean): boolean {
    const foot = this.foot();
    if (key === 'Backspace') foot.back();
    else if (key === 'PageDown' || key === 'PageUp') this.looks.page(key === 'PageDown' ? 1 : -1);
    else if (key === 'Tab') this.looks.cycle(shift ? -1 : 1);
    else if (key === 'Enter') {
      const to = this.looks.focused() ?? (this.isTile() ? this.looks.numbered[0] : undefined);
      if (to !== undefined) this.open(to);
    } else if (key === 'c' && !this.isTile()) foot.centre();
    else if (key === 'h' && !this.isTile()) foot.here();
    else return false;
    return true;
  }

  private isTile(): boolean {
    return this.target?.kind === 'tile';
  }

  private watchKey(key: string, shift: boolean): boolean {
    const digit = PACES[Number(key) - 1];
    if (key === ' ' || key === 'Space') this.pause();
    else if (digit !== undefined) this.setPace(digit);
    else if (key === 't') this.setPace('told');
    else if (key === ',') this.back();
    else if (key === '.') {
      this.paused = true;
      this.show?.play(STEP_TICKS);
    } else if (key === 'm') this.next();
    else if (key === 'f') this.followKey();
    else if (key === 'k') this.lookKey();
    else if (key === 'Tab') this.log = !this.log;
    else if (key === '←' || key === '→' || key === '↑' || key === '↓') this.pan(key === '←' ? -1 : key === '→' ? 1 : 0, key === '↑' ? -1 : key === '↓' ? 1 : 0, shift ? 5 : 1);
    else return false;
    return true;
  }

  private pan(dx: number, dy: number, times: number): void {
    this.freed();
    this.host.picture?.view.pan(dx * times, dy * times);
  }

  private freed(): void {
    this.free = true;
    this.following = null;
  }

  private onMap(p: { readonly col: number; readonly row: number }): boolean {
    const r = this.map;
    return this.show !== null && p.col >= r.col && p.col < r.col + r.cols && p.row >= r.row && p.row < r.row + r.rows;
  }

  pointerDown(p: CellPointer): void {
    this.pointer = { col: p.col, row: p.row };
    if (this.onMap(p)) {
      if (p.button === 2) this.look(null);
      else this.drag = { px: p.px ?? p.col, py: p.py ?? p.row, moved: false };
      return;
    }
    if (p.button === 2) this.host.back();
    else clickHit(this.last, p);
  }

  pointerMove(p: CellPointer): void {
    this.pointer = { col: p.col, row: p.row };
    const { drag } = this;
    if (drag === null || p.px === undefined || p.py === undefined) return;
    const [dx, dy] = [p.px - drag.px, p.py - drag.py];
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
    this.freed();
    this.host.picture?.view.panPx(dx, dy);
    this.drag = { px: p.px, py: p.py, moved: true };
  }

  pointerUp(p: CellPointer): void {
    const { drag, show } = this;
    this.drag = null;
    if (drag === null || drag.moved || show === null) return;
    const view = this.host.picture?.view;
    if (view === undefined) return;
    const under = p.px === undefined || p.py === undefined ? null : view.creatureAt(p.px, p.py);
    const at = p.px === undefined || p.py === undefined ? view.tileAtCell(p.col, p.row) : view.tileAt(p.px, p.py);
    const id = under ?? (at === null ? undefined : show.readers.entities.with(C.Creature).find((c) => {
      const q = show.readers.entities.get(c, C.Position);
      return q !== undefined && q.x === at.x && q.y === at.y && q.z === at.z;
    }));
    if (id !== undefined) this.look({ kind: 'creature', id });
    else if (at !== null) this.look({ kind: 'tile', tile: show.readers.map.index(at.x, at.y, at.z) });
  }

  wheel(w: CellWheel): void {
    if (this.onMap(w)) this.host.picture?.view.zoom(w.dy < 0 ? 1 : -1, w.px === undefined || w.py === undefined ? undefined : { x: w.px, y: w.py });
    else if (this.target !== null) this.looks.move(Math.sign(w.dy) * 3);
    else for (let k = 0; k < 3; k += 1) scrollKey(this.side, { key: w.dy > 0 ? 'ArrowDown' : 'ArrowUp', repeat: false, shift: false, ctrl: false, alt: false, meta: false });
  }

  // ---------- drawing ----------

  private get words(): SortieWords {
    return this.host;
  }

  /** Whom the picture is lit on: the one looked at or followed, or the moment's own. */
  focus(): EntityId | null {
    const { show } = this;
    if (this.target?.kind === 'creature') return this.target.id;
    return this.following ?? (show === null || show.result === null ? null : momentOf(show.result, show.tick));
  }

  draw(s: Surface): void {
    this.last = s;
    const sortie = this.sortie();
    if (sortie === undefined) return;
    const cols = s.cols - PANEL_COLS;
    const rows = s.rows - FOOT_ROWS;
    const { show, picture } = this.host;
    const seen = show !== null && picture !== null && show.state !== 'changed';
    this.map = { col: 1, row: 1, cols: cols - 2, rows: rows - 2 };
    if (seen) {
      picture.lay(s, this.map, this.focus());
      this.drawCaption(s, sortie);
    } else this.drawRead(s, sortie);
    this.drawFrame(s, { col: 0, row: 0, cols, rows }, taleHead(this.words, sortie));
    this.drawPanel(s, { col: cols, row: 0, cols: PANEL_COLS, rows }, sortie, seen);
    this.drawFoot(s, rows, sortie);
    drawTooltip(s, this.pointer);
  }

  /** The brass frame, and in it what says that this has happened. */
  private drawFrame(s: Surface, r: Rect, head: string): void {
    const fg = s.color('artifact_gold');
    const put = (col: number, row: number, ch: string): void => s.put(col, row, s.glyphs.index(ch), fg, s.theme.black);
    const [x1, y1] = [r.col + r.cols - 1, r.row + r.rows - 1];
    for (let col = r.col + 1; col < x1; col += 1) { put(col, r.row, '═'); put(col, y1, '═'); }
    for (let row = r.row + 1; row < y1; row += 1) { put(r.col, row, '║'); put(x1, row, '║'); }
    put(r.col, r.row, '╔');
    put(x1, r.row, '╗');
    put(r.col, y1, '╚');
    put(x1, y1, '╝');
    const text = ` ${head} `;
    label(s, r.col + Math.max(1, Math.floor((r.cols - text.length) / 2)), r.row, text, { fg, keys: false });
  }

  /** The line of the tale that is happening, under the picture for a while. */
  private drawCaption(s: Surface, sortie: SortieView): void {
    const asking = this.host.show?.state === 'asking';
    const line = sortie.tale?.lines[this.line];
    if (!asking && (line === undefined || (!this.over && this.lineFor > CAPTION_MS))) return;
    const r = this.map;
    const text = asking ? this.host.strings.get('ui.tale.asking') : line?.text ?? '';
    const rows = wrapHang(text, Math.min(76, r.cols - 8), 0);
    const width = Math.max(...rows.map((row) => row.length)) + 4;
    const col = r.col + Math.floor((r.cols - width) / 2);
    const top = r.row + r.rows - rows.length - 3;
    s.fill({ col, row: top, cols: width, rows: rows.length + 2 }, s.theme.black);
    rows.forEach((row, k) => label(s, col + Math.floor((width - row.length) / 2), top + 1 + k, row, { fg: asking ? s.theme.dim : s.theme.key, keys: false }));
  }

  /** A tale whose fight cannot be shown: it stands in the frame, to be read. */
  private drawRead(s: Surface, sortie: SortieView): void {
    const t = s.theme;
    const cols = Math.min(70, this.map.cols - 8);
    const col = this.map.col + Math.floor((this.map.cols - cols) / 2);
    const lines = sortie.tale?.lines ?? [];
    const heights = lines.map((line) => wrapHang(line.text, cols, 0).length + 1);
    let row = this.map.row + Math.max(2, Math.floor((this.map.rows - heights.reduce((a, b) => a + b, 0) - 3) / 2));
    for (const line of lines) row += wrapLabel(s, col, row, line.text, { fg: t.text, width: cols, keys: false }) + 1;
    wrapLabel(s, col, row + 1, whyNot(this.words, sortie, this.host.show !== null || sortie.tale?.watch === true), { fg: t.dim, width: cols, keys: false });
  }

  private tone(s: Surface, tone: Tone): number {
    const t = s.theme;
    return tone === 'bad' ? t.bad : tone === 'alert' ? t.alert : tone === 'dim' ? t.dim : t.text;
  }

  private drawPanel(s: Surface, r: Rect, sortie: SortieView, seen: boolean): void {
    const t = s.theme;
    const { target, show } = this;
    const title = (target === null || show === null ? '' : this.lookTitle(show, target)) || sortieTitle(this.words, sortie.order);
    if (graphics(s)) s.mark({ kind: 'panel', rect: r, title });
    label(s, r.col + 1, r.row, title, { fg: t.key, keys: false, width: r.cols - 2 });
    if (target !== null && show !== null) {
      this.drawLook(s, { col: r.col + 1, row: r.row + 2, cols: r.cols - 2, rows: r.rows - 3 }, show, target);
      return;
    }
    const body = { col: r.col + 1, row: r.row + 1, cols: r.cols - 2, rows: r.rows - 1 };
    scrolledBody(s, body, this.side, (on, all) => {
      const [col, cols] = [all.col + 1, all.cols - 2];
      let row = this.drawHead(on, col, all.row + 1, cols, sortie) + 1;
      if (!seen) return row;
      row = this.drawLines(on, col, row, cols, sortie) + 1;
      if (show === null) return row;
      return this.log ? this.drawLog(on, col, row, cols, all.row + body.rows, show) : this.drawWho(on, col, row, cols, show);
    });
  }

  private drawHead(s: Surface, col: number, row: number, cols: number, sortie: SortieView): number {
    const place = placeOf(this.words, sortie.order.place);
    const big = graphics(s) && place !== undefined;
    if (big) s.mark({ kind: 'icon', rect: { col, row, cols: 3, rows: 3 }, sprite: placeSprite(place) });
    const at = big ? 4 : 0;
    const told = toldText(this.host.strings, sortie);
    let to = row;
    to += wrapLabel(s, col + at, to, taleDate(this.words, sortie), { fg: s.theme.dim, width: cols - at, keys: false });
    if (told !== null) to += wrapLabel(s, col + at, to, told.text, { fg: told.tone === 'good' ? s.theme.good : this.tone(s, told.tone), width: cols - at, keys: false });
    return Math.max(to, big ? row + 3 : to);
  }

  private drawLines(s: Surface, col: number, row: number, cols: number, sortie: SortieView): number {
    const t = s.theme;
    separator(s, col, row, cols, this.host.strings.get('ui.tale.the_tale'));
    let to = row + 1;
    (sortie.tale?.lines ?? []).forEach((line, k) => {
      const now = k === this.line;
      const n = wrapHang(line.text, cols - 2, 0).length;
      const rect = { col: col - 1, row: to, cols: cols + 2, rows: n };
      if (now) rowMark(s, rect, true);
      s.put(col, to, s.glyphs.index(now ? '►' : '·'), now ? t.key : t.dim, t.black);
      wrapLabel(s, col + 2, to, line.text, { fg: now ? t.key : k > this.line && !this.over ? t.dim : t.text, width: cols - 2, keys: false });
      if (this.show !== null) s.hit(rect, () => this.seek(Math.max(0, line.at - 30)));
      to += n;
    });
    return to;
  }

  private drawWho(s: Surface, col: number, row: number, cols: number, show: TaleShow): number {
    const t = s.theme;
    const { strings, registry } = this.host;
    const big = graphics(s) && show.people.length <= PORTRAITS_MOST;
    separator(s, col, row, cols, strings.get('ui.tale.who'));
    let to = row + 1;
    for (const id of show.people) {
      const name = show.nameOf(id);
      const { text, tone } = doingText(this.words, show, id);
      const at = big ? 3 : 0;
      let extra = 0;
      const rect = { col: col - 1, row: to, cols: cols + 2, rows: big ? 2 : 1 };
      const on = this.following === id;
      if (on) rowMark(s, rect, true);
      if (big) markPortrait(s, { readers: show.readers, registry }, { col, row: to, cols: 2, rows: 2 }, id);
      const fg = tone === 'bad' && text === strings.get('ui.tale.doing.dead') ? t.dim : on ? t.key : t.text;
      if (big) {
        label(s, col + at, to, name, { fg, width: cols - at, keys: false });
        label(s, col + at, to + 1, text, { fg: this.tone(s, tone), width: cols - at, keys: false });
      } else {
        const first = name.split(' ')[0] ?? name;
        label(s, col, to, first, { fg, keys: false });
        extra = wrapLabel(s, col + 11, to, text, { fg: this.tone(s, tone), width: cols - 11, indent: 2, keys: false }) - 1;
      }
      s.hit(rect, () => this.follow(on ? null : id));
      to += big ? 2 : 1 + extra;
    }
    const foes = foesText(this.words, show);
    if (foes.length > 0) {
      separator(s, col, to + 1, cols, strings.get('ui.tale.beasts'));
      to += 2;
      for (const line of foes) to += wrapLabel(s, col, to, line, { fg: t.text, width: cols, keys: false });
    }
    separator(s, col, to + 1, cols, strings.get('ui.tale.took'));
    to += 2;
    for (const line of tookText(this.words, show)) to += wrapLabel(s, col, to, line, { fg: t.text, width: cols, keys: false });
    return to;
  }

  /** The fight's own log, the newest line last, as many as there is room for. */
  private drawLog(s: Surface, col: number, row: number, cols: number, bottom: number, show: TaleShow): number {
    separator(s, col, row, cols, this.host.strings.get('ui.tale.the_log'));
    const rows: { readonly text: string; readonly fg: number }[] = [];
    for (let k = show.log.length - 1; k >= 0 && rows.length < Math.max(12, bottom - row - 2); k -= 1) {
      const line = show.log[k];
      if (line === undefined) break;
      rows.unshift(...wrapHang(lineText(line, this.host.strings), cols, 2).map((text) => ({ text, fg: colorOf(s.theme, line.severity) })));
    }
    const shown = rows.slice(-Math.max(12, bottom - row - 2));
    shown.forEach(({ text, fg }, k) => label(s, col, row + 1 + k, text, { fg, keys: false }));
    return row + 1 + shown.length;
  }

  private lookTitle(show: TaleShow, target: Looked): string {
    const { registry, strings } = this.host;
    if (target.kind === 'tile') return tileTitle(show.readers, strings, target.tile);
    if (target.kind === 'item') return itemTitle(show.readers, registry, strings, target.id);
    return show.readers.entities.has(target.id, C.Creature) ? creatureNameOf(show.readers, registry, target.id) : show.nameOf(target.id);
  }

  private drawLook(s: Surface, r: Rect, show: TaleShow, target: Looked): void {
    const { registry, strings } = this.host;
    const open = (to: LookTarget): void => this.open(to);
    const z = this.host.picture?.view.centre().z ?? 0;
    const last = target.kind === 'creature' ? show.lastSeen(target.id) : null;
    if (target.kind === 'creature' && !show.readers.entities.has(target.id, C.Creature)) {
      const { text, tone } = doingText(this.words, show, target.id);
      label(s, r.col + 1, r.row, text, { fg: this.tone(s, tone), keys: false });
    } else if (target.kind === 'creature') drawCreatureView(s, r, show.readers, registry, strings, target.id, z, this.looks, last === null ? null : show.readers.map.index(last.x, last.y, last.z), open, this.foot());
    else if (target.kind === 'item') drawItemView(s, r, show.readers, registry, strings, target.id, z, this.looks, null, open, this.foot());
    else drawTileList(s, r, show.readers, registry, strings, target.tile, this.looks, (to) => to.kind === 'creature' || to.kind === 'item', open);
  }

  private drawFoot(s: Surface, top: number, sortie: SortieView): void {
    const t = s.theme;
    const { strings } = this.host;
    if (graphics(s)) s.fill({ col: 0, row: top, cols: s.cols, rows: FOOT_ROWS }, t.panelBg);
    const say = (key: string): string => strings.get(`ui.tale.${key}`);
    const { show } = this;
    const pinned = sortie.tale?.pinned === true;
    const keep: [string, CaptionRun][] = this.host.keep === undefined || ((sortie.tale?.watch !== true || this.host.show?.state === 'changed') && !pinned) ? [] : [[say(pinned ? 'key.kept' : 'key.keep'), () => this.keep()]];
    const close: [string, CaptionRun] = [say('key.close'), () => this.host.back()];
    const others: (readonly [string, CaptionRun])[] = ([[-1, 'key.older'], [1, 'key.newer']] as const).flatMap(([by, key]) => (this.neighbour(by) === undefined ? [] : [[say(key), () => this.turnTo(by)] as const]));
    const rows: (readonly [string, CaptionRun])[][] = [[], [...keep, ...others, close]];
    if (show !== null && show.result !== null) {
      const total = Math.max(1, endOf(show.result));
      const cols = s.cols - 34;
      const stops = this.stops();
      const col = (tick: number): number => 2 + Math.round((Math.min(tick, total) / total) * (cols - 1));
      for (const at of stops) s.put(col(at), top, s.glyphs.index('│'), t.dim, graphics(s) ? t.panelBg : t.black);
      s.put(col(show.tick), top, s.glyphs.index('▼'), t.key, graphics(s) ? t.panelBg : t.black);
      bar(s, 2, top + 1, show.tick, total, cols, s.color('artifact_gold'));
      for (let k = 0; k < cols; k += 1) s.hit({ col: 2 + k, row: top, cols: 1, rows: 2 }, () => this.seek(Math.round((k / (cols - 1)) * total)));
      const moment = stops.filter((at) => at <= show.tick).length;
      label(s, cols + 4, top, strings.get('ui.tale.moment', { n: moment, of: stops.length }), { fg: t.value, keys: false });
      const pace = this.over ? 'over' : this.paused ? 'paused' : `pace.${this.pace === 'told' ? 'told' : PACE_WORDS[PACES.indexOf(this.pace)] ?? '1'}`;
      label(s, cols + 4, top + 1, say(pace), { fg: this.paused || this.over ? t.alert : t.dim, keys: false });
      rows[0] = [
        [say(this.over ? 'key.again' : this.paused ? 'key.go' : 'key.pause'), () => this.pause()],
        [say('key.back'), () => this.back()],
        [say('key.next'), () => this.next()],
        [say('key.step'), () => { this.watchKey('.', false); }],
        [say('key.speed'), null],
        [say('key.told'), () => this.setPace('told')],
      ];
      rows[1] = [
        [say(this.following !== null ? 'key.follow_on' : this.free ? 'key.lead' : 'key.follow'), () => this.followKey()],
        [say(this.target === null ? 'key.look' : 'key.look_off'), () => this.lookKey()],
        ...(this.target === null ? [[say(this.log ? 'key.log_off' : 'key.log'), () => { this.log = !this.log; }] as const] : []),
        ...keep,
        ...others,
        close,
      ];
    }
    rows.forEach((keys, k) => {
      let at = 2;
      for (const [text, run] of keys) at += captionButtons(s, at, top + 3 + k, text, [run], { width: s.cols - at - 1 }) + 3;
      if (k === 1 && this.notice !== '') label(s, at, top + 3 + k, this.notice, { fg: t.alert, keys: false });
    });
  }

  /** Whether the last frame's map was drawn whole. */
  settled(): boolean {
    return this.host.picture?.settled() ?? true;
  }

  /** Graphics mode: the map's pixels, in the hole its cells left. */
  paintPictures(): void {
    const { show, picture } = this.host;
    if (show === null || picture === null || show.state === 'changed') return;
    const focus = this.focus();
    const marks: MapMark[] = focus === null || !show.readers.entities.has(focus, C.Position) ? [] : [{ kind: 'focus', id: focus }];
    picture.paint(marks);
  }
}
