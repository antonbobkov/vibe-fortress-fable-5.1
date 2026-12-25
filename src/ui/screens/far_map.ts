/**
 * The far map: the land about the hall with every far place it has heard of, over the fortress
 * (`ui-screens/menus-and-world.md` § Far places; 27 § Player-facing behavior). The map is on the left; the
 * panel on the right tells of the chosen place and lists them all. A click on a mark or its name
 * chooses, a double click sends; the simulation keeps its speed under it.
 *
 * In graphics mode the map's cells are holes the screen paints (`ScreenPictures`); both modes draw
 * from one plan (`render/far-map.ts`).
 */

import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { normalizeKey, type KeyPress } from '@platform/input';
import { GLYPH_MAP_HOLE } from '@render/cellbuffer';
import { composeFarMap, farCells, FarMapPicture, farMapPlan, farPixels, farPlaceAt, type FarMapFrame, type FarPlan } from '@render/far-map';
import type { Palette } from '@render/palette';
import type { WorldMapCompositor, WorldPictureTarget } from '@render/world-map';
import { SORTIE_DAYS_PER_COST, SORTIE_REACH, type PlaceView, type SortiesReader } from '@systems/sorties';
import type { WorldMap } from '@systems/worldgen';
import type { KeyContext } from '../keymap';
import { clickHit, type CellPointer, type CellWheel, type Screen } from '../screen';
import { FarLand, farMapFrame } from '../sorties/far-map-view';
import { placeFacts, placeHead, placeRow } from '../sorties/place-rows';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { captionButtons, drawTooltip, label, separator, wrapLabel } from '../widgets';

/** The panel's width, its frame in it. */
const PANEL_COLS = 41;

export interface FarMapHost {
  readonly world: WorldMap;
  /** The hall's region. */
  readonly hall: number;
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
  readonly palette: Palette;
  readonly compositor: WorldMapCompositor;
  /** Open the send screen for a place, with scouts chosen when `scouts`; absent while no party can go (a final save open for viewing). */
  send?(place: string, scouts: boolean): void;
  back(): void;
}

export class FarMapScreen implements Screen {
  readonly id = 'far_map' as const;
  private readonly land: FarLand;
  private readonly picture: FarMapPicture;
  private frame: FarMapFrame | null = null;
  private plan: FarPlan | null = null;
  private mapCols = 0;
  private mapRows = 0;
  private cellPx = 0;
  private last: Surface | null = null;
  private pointer: { col: number; row: number } | null = null;

  constructor(private readonly host: FarMapHost, private chosen = '') {
    this.land = new FarLand(host.world, host.hall);
    this.picture = new FarMapPicture(host.registry, host.palette);
  }

  translatedKeys(): readonly KeyContext[] { return ['far_map', 'panel']; }
  captionKeys(): readonly KeyContext[] { return ['far_map', 'panel']; }

  places(): readonly PlaceView[] {
    return this.host.readers.has('27') ? this.host.readers.of<SortiesReader>('27').seen() : [];
  }

  /** The chosen place: the one named, or the nearest. */
  place(): PlaceView | undefined {
    const places = this.places();
    return places.find((p) => p.key === this.chosen) ?? places[0];
  }

  private move(by: number): void {
    const places = this.places();
    const at = places.findIndex((p) => p.key === this.place()?.key);
    this.chosen = places[Math.max(0, Math.min(places.length - 1, at + by))]?.key ?? '';
  }

  private send(scouts: boolean): void {
    const place = this.place();
    if (place !== undefined) this.host.send?.(place.key, scouts);
  }

  key(press: KeyPress): boolean {
    if (press.ctrl || press.alt || press.meta) return false;
    const key = normalizeKey(press.key);
    if (key === 'Esc') this.host.back();
    else if (key === '↓') this.move(1);
    else if (key === '↑') this.move(-1);
    else if (key === 'PageDown' || key === 'End') this.move(this.places().length);
    else if (key === 'PageUp' || key === 'Home') this.move(-this.places().length);
    else if (key === 'Enter') this.send(false);
    else if (key.toLowerCase() === 's') this.send(true);
    else return false;
    return true;
  }

  pointerDown(p: CellPointer): void {
    this.pointer = { col: p.col, row: p.row };
    if (p.button === 2) {
      this.host.back();
      return;
    }
    if (p.button !== 0) return;
    if (clickHit(this.last, p)) return;
    const { plan } = this;
    if (plan === null || p.col >= this.mapCols) return;
    const pixels = this.last?.mode === 'graphics';
    const at = pixels ? { x: p.px ?? (p.col + 0.5) * this.cellPx, y: p.py ?? (p.row + 0.5) * this.cellPx } : { x: p.col, y: p.row };
    const place = farPlaceAt(plan, Math.floor(at.x), Math.floor(at.y));
    if (place === null) return;
    this.chosen = place.key;
    if ((p.clicks ?? 1) >= 2) this.send(false);
  }

  pointerMove(p: CellPointer): void {
    this.pointer = { col: p.col, row: p.row };
  }

  wheel(w: CellWheel): void {
    this.move(Math.sign(w.dy));
  }

  draw(s: Surface): void {
    this.last = s;
    const { strings, registry } = this.host;
    const t = s.theme;
    const place = this.place();
    this.chosen = place?.key ?? '';
    this.mapCols = Math.max(0, s.cols - PANEL_COLS);
    this.mapRows = s.rows;
    this.frame = farMapFrame(this.land, strings, registry, this.places(), place);
    const graphics = s.mode === 'graphics';
    if (graphics) {
      for (let row = 0; row < this.mapRows; row += 1) for (let col = 0; col < this.mapCols; col += 1) s.put(col, row, GLYPH_MAP_HOLE, t.black, t.black);
      this.plan = null;
    } else {
      this.plan = farMapPlan(this.frame, farCells(this.mapCols, this.mapRows));
      composeFarMap(s.cells, this.frame, this.plan, this.host.compositor, this.host.palette, (ch) => s.glyphs.index(ch));
      const rule = s.glyphs.index('│');
      for (let row = 0; row < s.rows; row += 1) s.put(this.mapCols, row, rule, t.border, t.black);
    }
    this.drawPanel(s, place);
    drawTooltip(s, this.pointer);
  }

  private drawPanel(s: Surface, place: PlaceView | undefined): void {
    const { strings, registry } = this.host;
    const t = s.theme;
    const words = { strings, registry };
    const title = strings.get('ui.far_map.title');
    if (s.mode === 'graphics') s.mark({ kind: 'panel', rect: { col: this.mapCols, row: 0, cols: PANEL_COLS, rows: s.rows + 1 }, title });
    label(s, this.mapCols + 1, 0, title, { fg: t.key, keys: false });
    const col = this.mapCols + 2;
    const cols = PANEL_COLS - 4;
    let row = 2;
    if (place === undefined) row += wrapLabel(s, col, row, strings.get('ui.sorties.none'), { fg: t.dim, width: cols, keys: false });
    else {
      row = placeHead(s, col, row, cols, place, words) + 1;
      row = placeFacts(s, col, row, cols, place, words) + 1;
      separator(s, col, row, cols, strings.get('ui.far_map.heard'));
      row += 1;
      for (const p of this.places()) {
        placeRow(s, col, row, cols, p, words, p.key === place.key);
        s.hit({ col: col - 1, row, cols: cols + 1, rows: 1 }, () => { this.chosen = p.key; });
        row += 1;
      }
    }
    row += 1;
    separator(s, col, row, cols);
    wrapLabel(s, col, row + 1, strings.get('ui.far_map.reach', { days: SORTIE_REACH * SORTIE_DAYS_PER_COST }), { fg: t.dim, width: cols, keys: false });
    const keys: readonly (readonly [string, () => void])[] = [
      ...(place === undefined || this.host.send === undefined ? [] : [...(place.known === 'rumoured' ? [] : [['ui.far_map.key.send', () => this.send(false)] as const]), ['ui.far_map.key.scouts', () => this.send(true)]] as const),
      ...(place === undefined ? [] : [['ui.far_map.key.next', () => this.move(1)]] as const),
      ['ui.far_map.key.back', () => this.host.back()],
    ];
    keys.forEach(([key, run], k) => captionButtons(s, col, s.rows - 1 - keys.length + k, strings.get(key), [run]));
  }

  /** Graphics mode: the map, in the holes of its cells. */
  paintPictures(target: WorldPictureTarget): void {
    if (this.frame === null) return;
    this.cellPx = target.cellPx;
    this.plan = farMapPlan(this.frame, farPixels(this.mapCols, this.mapRows, target.cellPx));
    this.picture.paint(target, this.frame, this.plan);
  }
}
