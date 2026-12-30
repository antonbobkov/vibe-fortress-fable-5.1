/**
 * The alert moment of graphics mode (24 § Graphical interface › The alert moment): the red edges of
 * the map view while the hearth alert stands or a raid is on the map, the raiders' name tags over the
 * map, and the banner of a raid's arrival across the map view's top with its party, its count and
 * the three things to do, each a button with its keys.
 *
 * The banner and the tags are cells over the map's hole cells, as the feed's cards are (`feed.ts`),
 * and the red edge a `vignette` mark that the graphical painter washes over the map's picture, all
 * only in graphics mode: in glyph mode nothing is written and no key or click is taken. The raiders'
 * red rings are the creatures layer's (`render/iso/layers/creatures.ts`).
 */

import { C, type Party } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { MapView } from '@render/map-view';
import type { CombatReader } from '@systems/combat';
import type { ItemsReader } from '@systems/items';
import type { ThreatsReader } from '@systems/threats';
import { lineText, type LogLine } from '../announcements';
import { creatureNameOf } from '../creature-name';
import { bannerPartyText, captainArtifacts, partyLeadTile, raidersShown } from '../raid-lines';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { button, drawnCols, label, wrapHang, wrapLabel } from '../widgets';
import { drawCrowds } from './crowd-names';
import { GUI_ALERT_EDGE_CELLS } from './theme';

/**
 * How far over a raider's feet its tag's lower edge stands, in levels of the view's height: a
 * creature's picture is a little over two levels tall (23 › Creatures). Unmeasured.
 */
export const RAIDER_TAG_LIFT_LEVELS = 2.5;

/**
 * How many rows a raider's tag may stand above or below its own row when that row meets a tag
 * already laid out: the tags of a crowd stack into a short column over it. Unmeasured.
 */
export const RAIDER_TAG_STACK_ROWS = 2;

/** The blank cells between two of the banner's buttons. */
const BUTTON_GAP = 2;

/** The rows the banner's party line may take: one, and a second when it does not fit. */
const PARTY_ROWS_MAX = 2;

/** What the banner reads and what its buttons do: the fortress screen's. */
export interface BannerScene {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
  /** The map as the screen sees it: where a tile is drawn, in canvas px. */
  readonly view: MapView;
  /** Canvas px a cell; 0 when unknown, and then no tag is drawn. */
  readonly cellPx: number;
  /** The view's level: the raiders on it are tagged. */
  readonly z: number;
  /** Throwaway (T-1884): the tile under the pointer. */
  readonly hover?: TileIndex | null;
  /** Whether the fortress is paused: the pause button is hot. */
  readonly paused: boolean;
  /** The boxes drawn over the map (the minimap and the level gauge): no tag covers them. */
  readonly avoid?: readonly Rect[];
  /**
   * Where the feed's cards go this frame over the map left under the banner (`NotificationFeed.cardRects`):
   * a tag that would lie under one is moved down below it, toward its raider, or left out. None: no cards.
   */
  cards?(rest: Rect): readonly Rect[];
  /** What `[m]` `[3]` do: the Military panel opens and the alert goes to Hearth. */
  alarm(): void;
  /** The view goes to a tile on its level, marked (a log line's focus). */
  goTo(tile: TileIndex): void;
  /** What the pause key does while the fortress runs: it pauses. */
  pause(): void;
}

/** A button of the banner as drawn last frame, and what a click on it does. */
interface Drawn {
  readonly rect: Rect;
  readonly press: () => void;
}

/** The danger edge: a see-through red over the map's picture, strongest at its edges and gone `GUI_ALERT_EDGE_CELLS` cells in. */
function drawEdges(s: Surface, map: Rect): void {
  s.mark({ kind: 'vignette', rect: map, tone: 'danger', depth: GUI_ALERT_EDGE_CELLS });
}

/** A raider that may have a tag: its name, where its feet are (canvas px), its tag's row and the row of its feet, its place in the raiders' order. */
export interface TagWant {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly row: number;
  readonly below: number;
  readonly order: number;
  /** It has an artifact on it, which its name says (13 § Artifacts); absent: no. */
  readonly art?: boolean;
}

/** A tag laid out: the raider it stands over, how many raiders of its kind it names, its words and its cells. */
export interface TagLaid {
  readonly want: TagWant;
  count: number;
  text: string;
  rect: Rect;
}

/**
 * The raiders' name tags of the view's level (24 › The alert moment), laid out so that none meets
 * another. Each raider on the view's level that the view shows wants a tag over it: a danger card of
 * one row, its first cell the hostiles' icon and then its name, centred over its feet and its lower
 * edge {@link RAIDER_TAG_LIFT_LEVELS} levels above them, kept inside `inner`. A tag that would lie
 * over a box drawn over the map (`BannerScene.avoid`: the raider is behind it or just under it) is
 * not drawn. One that would lie under the banner or a feed card (`covers`) is moved down to the row
 * under it, and under the next it then meets, while it stays above its raider's feet; one that
 * cannot is not drawn.
 *
 * The raiders are taken nearest the map's middle first, but one with an artifact before all others. A raider whose tag would meet a tag of its
 * own kind (its name) already laid out, or lie on the row just above or below it across the same
 * columns, is counted on that tag instead (`goblin warrior ×12`), when the tag's longer words still
 * meet no other. Otherwise its tag stands on its own row if that meets no tag; if it does, the
 * raider is counted on a tag of its kind within {@link RAIDER_TAG_STACK_ROWS} rows of it across
 * the same columns, else its tag takes the first row up to that many above it and then below it
 * that meets no tag; with none free it is not drawn (the raider keeps its rings).
 */
export function layTags(inner: Rect, scene: BannerScene, raiders: readonly EntityId[], covers: readonly Rect[]): readonly TagLaid[] {
  const cell = scene.cellPx;
  if (cell <= 0) return [];
  const wants: TagWant[] = [];
  // 13 § Artifacts: a raider with one is named with it, "goblin captain, Mirebrow", and its tag is laid out first.
  const borne = new Map<EntityId, string>();
  for (const { itemId, name } of scene.readers.has('13') ? scene.readers.of<ItemsReader>('13').artifactList?.() ?? [] : []) {
    const by = itemId === 0 ? 0 : scene.readers.entities.get(itemId, C.Item)?.carriedBy ?? 0;
    if (by !== 0) borne.set(by, name);
  }
  raiders.forEach((id, order) => {
    const p = scene.readers.entities.get(id, C.Position);
    if (p === undefined || p.z !== scene.z) return;
    const feet = scene.view.screenOf(p);
    if (feet === null) return;
    const up = scene.view.screenOf({ x: p.x, y: p.y, z: p.z + 1 });
    const level = up === null ? 0 : feet.y - up.y;
    const own = creatureNameOf(scene.readers, scene.registry, id);
    const art = borne.get(id);
    const name = art === undefined ? own : scene.strings.get('ui.item.named', { name: own, item: art });
    const row = Math.floor((feet.y - level * RAIDER_TAG_LIFT_LEVELS) / cell) - 1;
    const below = Math.min(inner.row + inner.rows, Math.floor(feet.y / cell));
    wants.push({ name, x: feet.x, y: feet.y, row, below, order, ...(art === undefined ? {} : { art: true }) });
  });
  // Nearest the map's middle first, ties in the raiders' order.
  const midX = (inner.col + inner.cols / 2) * cell;
  const midY = (inner.row + inner.rows / 2) * cell;
  const away = (w: TagWant): number => (w.x - midX) ** 2 + (w.y - midY) ** 2;
  wants.sort((a, b) => Number(b.art === true) - Number(a.art === true) || away(a) - away(b) || a.order - b.order);

  const laid: TagLaid[] = [];
  const avoid = scene.avoid ?? [];
  const fits = (rect: Rect, self: TagLaid | null): boolean => rect.row >= inner.row && rect.row < inner.row + inner.rows && !avoid.some((box) => overlaps(rect, box)) && !laid.some((t) => t !== self && meets(rect, t.rect));
  // Where a tag of `cols` would stand on row `row` over its raider, kept inside `inner`; null past its edge or its width.
  const place = (w: TagWant, cols: number, row: number): Rect | null => {
    if (cols > inner.cols || row < inner.row || row >= inner.row + inner.rows || row >= w.below) return null;
    const col = Math.max(inner.col, Math.min(inner.col + inner.cols - cols, Math.round(w.x / cell - cols / 2)));
    return clearOf({ col, row, cols, rows: 1 }, covers, w.below);
  };
  for (const w of wants) {
    const home = place(w, tagCols(w.name), w.row);
    // A tag over the minimap or the gauge, or with no row clear of the cards, stays out.
    if (home === null || avoid.some((box) => overlaps(home, box))) continue;
    // Counted on its kind's tag, if the tag's longer words still meet no other.
    const count = (kin: TagLaid): boolean => {
      const text = scene.strings.get('ui.banner.tag_count', { name: w.name, count: kin.count + 1 });
      const rect = { ...kin.rect, ...centred(kin.rect, tagCols(text), inner) };
      if (!fits(rect, kin)) return false;
      kin.count += 1;
      kin.text = text;
      kin.rect = rect;
      return true;
    };
    const kin = laid.find((t) => t.want.name === w.name && (meets(home, t.rect) || stacked(home, t.rect)));
    if (kin !== undefined) {
      count(kin);
      continue;
    }
    if (fits(home, null)) {
      laid.push({ want: w, count: 1, text: w.name, rect: home });
      continue;
    }
    // Its row is taken: counted on a tag of its kind within the rows it could stack to, else stacked.
    const near = laid.find((t) => t.want.name === w.name && Math.abs(t.rect.row - home.row) <= RAIDER_TAG_STACK_ROWS && home.col < t.rect.col + t.rect.cols && t.rect.col < home.col + home.cols);
    if (near !== undefined && count(near)) continue;
    for (const off of stackOffsets()) {
      const rect = place(w, home.cols, home.row + off);
      if (rect !== null && fits(rect, null)) {
        laid.push({ want: w, count: 1, text: w.name, rect });
        break;
      }
    }
  }
  // Drawn in the raiders' order, as they would be with nothing to keep apart.
  return laid.sort((a, b) => a.want.order - b.want.order);
}

/** A tag's cells for its words: the icon's cell, the words, a blank cell after. */
function tagCols(text: string): number {
  return Array.from(text).length + 2;
}

/** The columns of a tag widened (or narrowed) to `cols` about the middle of `rect`, kept inside `inner`. */
function centred(rect: Rect, cols: number, inner: Rect): { col: number; cols: number } {
  const mid = rect.col + rect.cols / 2;
  return { col: Math.max(inner.col, Math.min(inner.col + inner.cols - cols, Math.round(mid - cols / 2))), cols };
}

/** The rows a tag tries when its own is taken: up to `RAIDER_TAG_STACK_ROWS` above, then as many below. */
function stackOffsets(): readonly number[] {
  const out: number[] = [];
  for (let k = 1; k <= RAIDER_TAG_STACK_ROWS; k += 1) out.push(-k);
  for (let k = 1; k <= RAIDER_TAG_STACK_ROWS; k += 1) out.push(k);
  return out;
}

/** Whether two tags meet: they share a cell, or stand on one row with no blank cell between them. */
export function meets(a: Rect, b: Rect): boolean {
  return a.col <= b.col + b.cols && b.col <= a.col + a.cols && a.row < b.row + b.rows && b.row < a.row + a.rows;
}

/** Whether a tag lies on the row just above or below another, across some of the same columns. */
function stacked(a: Rect, b: Rect): boolean {
  return (a.row === b.row + b.rows || b.row === a.row + a.rows) && a.col < b.col + b.cols && b.col < a.col + a.cols;
}

/** Draw the tags {@link layTags} lays out. */
function drawTags(s: Surface, inner: Rect, scene: BannerScene, raiders: readonly EntityId[], covers: readonly Rect[]): void {
  const alone = drawCrowds(s, inner, scene, raiders, covers);
  for (const { text, rect } of layTags(inner, scene, alone, covers)) {
    s.fill(rect, s.theme.black);
    s.mark({ kind: 'card', rect, tone: 'danger' });
    s.put(rect.col, rect.row, s.glyphs.index('!'), s.theme.danger, s.theme.black);
    s.mark({ kind: 'icon', rect: { col: rect.col, row: rect.row, cols: 1, rows: 1 }, sprite: 'icon:status/hostiles' });
    label(s, rect.col + 1, rect.row, text, { fg: s.theme.text, width: rect.cols - 1, keys: false });
  }
}

/**
 * A tag's place clear of the boxes that cover the map's top (the banner, the feed's cards): itself
 * when it meets none, else moved down to the row under the box it meets, again until it meets none;
 * null when that row is not above `below` (its raider's feet).
 */
export function clearOf(rect: Rect, covers: readonly Rect[], below: number): Rect | null {
  let at = rect;
  for (;;) {
    const hit = covers.find((box) => overlaps(at, box));
    if (hit === undefined) return at;
    at = { ...at, row: hit.row + hit.rows };
    if (at.row >= below) return null;
  }
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.col < b.col + b.cols && b.col < a.col + a.cols && a.row < b.row + b.rows && b.row < a.row + a.rows;
}

/**
 * The banner of the raid that arrived last, opened by its danger line (`RaidArrived` of a raid, a
 * siege or bandits, or `AmbushSprung`) and shown until `Esc` or a click on it closes it, or its party
 * is gone; a new raid's line replaces it. It is a card across the map view's top, inside its edge:
 * the arrival's words, then the party, its count on the map, what it is doing, what it is made of and
 * its morale, then the artifact its captain carries, then its buttons: `[m] [3] Sound the alarm` (dim while the alert is Hearth), `Go
 * there` (the party where it is now, else the line's focus), `[Space] Pause` (`[Space] Go on`, hot, while paused) and
 * `[Esc] close`, on as many rows as they take.
 */
export class RaidBanner {
  private raid: { readonly partyId: EntityId; readonly line: LogLine } | null = null;
  /** The arrival lines of the banners opened: the banner is their news, so the feed never shows them as cards. */
  private told = new WeakSet<LogLine>();
  /** Whether the banner was drawn in the last frame: only then does `Esc` close it. */
  private drawn = false;
  private rect: Rect | null = null;
  private buttons: Drawn[] = [];

  /** A raid's danger line came: its banner opens, in place of any other. */
  open(partyId: EntityId, line: LogLine): void {
    this.raid = { partyId, line };
    this.told.add(line);
  }

  /**
   * The log less the lines a banner told (the lines the feed watches): a card would say what the banner says, and that of
   * an earlier raid would come as news when the next raid's banner opens.
   */
  feedLines(lines: readonly LogLine[]): readonly LogLine[] {
    return lines.some((l) => this.told.has(l)) ? lines.filter((l) => !this.told.has(l)) : lines;
  }

  /** The party of the raid whose banner waits to be shown or is showing, or null. */
  get partyId(): EntityId | null {
    return this.raid?.partyId ?? null;
  }

  /** Where `Go there` goes: the party's leader, else its first member the map shows, else the arrival line's focus. */
  private goal(readers: ReaderSet, party: Party): TileIndex | null {
    return partyLeadTile(readers, party) ?? this.raid?.line.focus ?? null;
  }

  /**
   * Where the danger key goes while the banner shows (drawn last frame): where `Go there` goes, the
   * raid's party where it is now. Null with no banner showing, or nowhere to go.
   */
  target(readers: ReaderSet): TileIndex | null {
    if (!this.drawn) return null;
    const party = this.party(readers);
    return party === null ? null : this.goal(readers, party);
  }

  /** The party the banner is about, or null (and the banner closes) once it is gone. */
  private party(readers: ReaderSet): Party | null {
    const raid = this.raid;
    if (raid === null || !readers.has('18')) return null;
    const threats = readers.of<ThreatsReader>('18');
    const party = threats.party(raid.partyId);
    if (party === undefined || party.state === 'gone' || !threats.activeParties().includes(raid.partyId)) {
      this.raid = null;
      return null;
    }
    return party;
  }

  /**
   * Draw the alert moment over `map` in graphics mode: the edges, the tags and the banner. Returns
   * the map rect left under the banner (all of `map` with none), where the feed's cards go. `edges`
   * is the rect the red edges wash (the whole map view under the stock bar, when a panel laid over
   * the map leaves the banner and its tags `map`, the part left of it); `map` by default.
   */
  draw(s: Surface, map: Rect, scene: BannerScene, edges: Rect = map): Rect {
    this.drawn = false;
    this.rect = null;
    this.buttons = [];
    if (s.mode !== 'graphics' || map.cols < 8 || map.rows < 6) return map;
    const readers = scene.readers;
    const hearth = readers.has('16') && readers.of<CombatReader>('16').alert() === 'hearth';
    const raiders = raidersShown(readers);
    if (hearth || raiders.length > 0) drawEdges(s, edges);
    const inner = { col: map.col + 1, row: map.row + 1, cols: map.cols - 2, rows: map.rows - 2 };
    const card = this.drawCard(s, inner, scene, hearth);
    // The tags last, kept off the banner and the feed's cards that the fortress draws after it.
    const rest = card === null ? map : { col: map.col, row: card.row + card.rows, cols: map.cols, rows: map.row + map.rows - card.row - card.rows };
    drawTags(s, inner, scene, raiders, [...(card === null ? [] : [card]), ...(scene.cards?.(rest) ?? [])]);
    return rest;
  }

  /** The banner's card across the map's top, and its buttons; its rect, or null with no raid to tell. */
  private drawCard(s: Surface, inner: Rect, scene: BannerScene, hearth: boolean): Rect | null {
    const readers = scene.readers;
    const party = this.party(readers);
    const raid = this.raid;
    if (party === null || raid === null) return null;

    const strings = scene.strings;
    const textCols = inner.cols - 3;
    // The buttons, laid out left to right from the text's column, wrapping onto another row.
    const morale = readers.of<ThreatsReader>('18').moraleWord(raid.partyId);
    const tile = this.goal(readers, party);
    const specs: { caption: string; press: () => void; enabled: boolean; hot: boolean; tip: string | null }[] = [
      { caption: strings.get('ui.banner.alarm'), press: () => scene.alarm(), enabled: !hearth, hot: false, tip: hearth ? strings.get('ui.banner.alarm_sounded') : null },
      { caption: strings.get('ui.banner.go_there'), press: () => { if (tile !== null) scene.goTo(tile); }, enabled: tile !== null, hot: false, tip: strings.get('ui.banner.go_there_tip') },
      { caption: strings.get(scene.paused ? 'ui.banner.go_on' : 'ui.banner.pause'), press: () => scene.pause(), enabled: true, hot: scene.paused, tip: null },
      { caption: strings.get('ui.banner.close'), press: () => undefined, enabled: true, hot: false, tip: null },
    ];
    const placed: { col: number; line: number; spec: (typeof specs)[number] }[] = [];
    let col = 0;
    let line = 0;
    for (const spec of specs) {
      const cols = drawnCols(s, spec.caption);
      if (col > 0 && col + cols > textCols) {
        line += 1;
        col = 0;
      }
      placed.push({ col, line, spec });
      col += cols + BUTTON_GAP;
    }
    // The party line wraps onto a second row when it does not fit (the banner grows by it).
    const partyText = bannerPartyText(strings, scene.registry, readers, party, morale);
    const partyRows = Math.min(PARTY_ROWS_MAX, wrapHang(partyText, textCols, 0).length);
    // 18 § Artifacts in captains' hands: the name alone, on a row under the party.
    const named = captainArtifacts(strings, scene.registry, readers, party).map((a) => strings.get('ui.threats.captain_artifact', { artifact: a.artifact }));
    const under = 1 + partyRows + named.length;
    const rows = under + 1 + line;
    if (rows > inner.rows) return null;
    const rect = { col: inner.col, row: inner.row, cols: inner.cols, rows };
    s.fill(rect, s.theme.black);
    s.mark({ kind: 'card', rect, tone: 'danger' });
    s.put(rect.col, rect.row, s.glyphs.index('!'), s.theme.danger, s.theme.black);
    s.mark({ kind: 'icon', rect: { col: rect.col, row: rect.row, cols: 1, rows: 1 }, sprite: 'icon:log/danger' });
    const text = rect.col + 2;
    label(s, text, rect.row, lineText(raid.line, strings), { fg: s.theme.danger, width: textCols });
    wrapLabel(s, text, rect.row + 1, partyText, { fg: s.theme.text, width: textCols, keys: false, maxRows: PARTY_ROWS_MAX });
    named.forEach((words, k) => label(s, text, rect.row + 1 + partyRows + k, words, { fg: s.color('artifact_gold'), width: textCols, keys: false }));
    for (const { col: at, line: k, spec } of placed) {
      const row = rect.row + under + k;
      const n = button(s, text + at, row, '', spec.caption, spec.press, { enabled: spec.enabled, focused: spec.hot });
      const cells = { col: text + at, row, cols: n, rows: 1 };
      if (spec.tip !== null) s.tooltip(cells, spec.tip);
      if (spec.enabled) this.buttons.push({ rect: cells, press: spec.press });
    }
    this.rect = rect;
    this.drawn = true;
    return rect;
  }

  /**
   * A press on the banner drawn last frame: a button does what its keys do, and any press on the
   * banner closes it. False off the banner, and in glyph mode.
   */
  click(col: number, row: number): boolean {
    const r = this.rect;
    if (!this.drawn || r === null || col < r.col || row < r.row || col >= r.col + r.cols || row >= r.row + r.rows) return false;
    const hit = this.buttons.find((b) => col >= b.rect.col && col < b.rect.col + b.rect.cols && row === b.rect.row);
    this.close();
    hit?.press();
    return true;
  }

  /** Whether a cell lies on the banner drawn last frame. */
  covers(col: number, row: number): boolean {
    const r = this.rect;
    return this.drawn && r !== null && col >= r.col && row >= r.row && col < r.col + r.cols && row < r.row + r.rows;
  }

  /**
   * The banner drawn last frame laid over another map rect (a panel opened or closed since): across
   * the top of its inner rect as {@link draw} puts it, its rows as drawn. Null when none showed.
   */
  rectOver(map: Rect): Rect | null {
    const r = this.rect;
    if (!this.drawn || r === null || map.cols < 8 || map.rows < 6) return null;
    return { col: map.col + 1, row: map.row + 1, cols: map.cols - 2, rows: Math.min(r.rows, map.rows - 2) };
  }

  /** `Esc`: the banner shown last frame closes. False when none showed (glyph mode, or no raid). */
  close(): boolean {
    const shown = this.drawn && this.raid !== null;
    this.raid = null;
    this.drawn = false;
    this.rect = null;
    this.buttons = [];
    return shown;
  }

  /** A new or loaded fortress: no banner of the one before. */
  reset(): void {
    this.close();
    this.told = new WeakSet();
  }
}
