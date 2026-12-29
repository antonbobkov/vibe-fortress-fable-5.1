/**
 * The world generation screen: `04-implementation/ui-screens/menus-and-world.md` § World
 * generation, `02-systems/01-world-generation.md` § Player-facing behavior ("seed field (text; a
 * random seed by default), size selector, a Generate button, a preview that fills in stage by
 * stage, and Continue") and 24 § Screens outside the fortress.
 *
 * Fields, top to bottom: the seed (focused on entry; typing edits it, `Enter` or `Tab` leaves
 * it), the size (`←`/`→` choose), `[g] Generate`. `[r]` draws a new random seed. After a world
 * exists, `Enter` continues to the map; `Esc` goes back.
 *
 * In graphics mode the preview's cells are holes the screen paints as the world map's pictures
 * (`render/world-map.ts`), each cell the region it samples (24 § Graphical interface › Screens
 * outside the fortress).
 */

import { WORLD_SIZE_LARGE, WORLD_SIZE_SMALL, WORLD_SIZE_STANDARD } from '@core/constants';
import { FRONT_SIDE_COLS, FRONT_WIDE_COLS, FRONT_WIDE_ROWS } from '../constants';
import type { KeyPress } from '@platform/input';
import { GLYPH_MAP_HOLE } from '@render/cellbuffer';
import type { WorldMapCompositor, WorldPictureFrame, WorldPictureTarget } from '@render/world-map';
import type { WorldMap } from '@systems/worldgen';
import type { KeyContext, Keymap } from '../keymap';
import { clickHit, type CellPointer, type Screen } from '../screen';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import type { ScreenPictures } from './world_map';
import { bar, button, drawnCols, editText, label, textField, type TextFieldState } from '../widgets';

export const WORLD_SIZES: readonly { readonly id: 'small' | 'standard' | 'large'; readonly size: number }[] = [
  { id: 'small', size: WORLD_SIZE_SMALL },
  { id: 'standard', size: WORLD_SIZE_STANDARD },
  { id: 'large', size: WORLD_SIZE_LARGE },
];

/** Seed characters kept; longer seeds scroll inside the field. */
export const SEED_MAX_LENGTH = 32;

export interface WorldGenHost {
  randomSeed(): string;
  /** `worldgen.generate(seed, size, onProgress)`; the callback gets each stage as it finishes. */
  generate(seed: string, size: number, onProgress: (stage: string, pct: number) => void): WorldMap;
  back(): void;
  continueTo(world: WorldMap): void;
}

type Field = 'seed' | 'size' | 'generate';
const FIELDS: readonly Field[] = ['seed', 'size', 'generate'];

export interface WorldStats {
  readonly landPct: number;
  readonly mountainPct: number;
  readonly rivers: number;
  readonly volcanoes: number;
}

/** The figures beside the preview. */
export function worldStats(world: WorldMap): WorldStats {
  const n = world.regions.length;
  let land = 0;
  let mountains = 0;
  let volcanoes = 0;
  for (const r of world.regions) {
    if (r.biome !== 'ocean') land += 1;
    if (r.biome === 'mountain' || r.biome === 'alpine') mountains += 1;
    if (r.volcano) volcanoes += 1;
  }
  return {
    landPct: n === 0 ? 0 : Math.round((land * 100) / n),
    mountainPct: n === 0 ? 0 : Math.round((mountains * 100) / n),
    rivers: world.rivers.length,
    volcanoes,
  };
}

export class WorldGenScreen implements Screen, ScreenPictures {
  readonly id = 'world_gen' as const;

  /** Its own keys, except while the seed field takes the keys as typed (§ Fixed keys). */
  translatedKeys(): readonly KeyContext[] { return this.focus === 'seed' ? [] : ['world_gen']; }
  captionKeys(): readonly KeyContext[] { return ['world_gen', 'panel']; }
  readonly seed: TextFieldState;
  sizeIndex = 1;
  focus: Field = 'seed';
  world: WorldMap | null = null;
  stage = '';
  stagePct = 0;
  /** The seed has been typed in since it was drawn: `g` then types, otherwise it generates. */
  seedEdited = false;
  private last: Surface | null = null;
  /** Graphics mode: the preview's regions, as last drawn; null in glyph mode or before a world. */
  private picture: WorldPictureFrame | null = null;

  constructor(
    private readonly host: WorldGenHost,
    private readonly keymap: Keymap,
    private readonly strings: Strings,
    private readonly preview: WorldMapCompositor,
  ) {
    this.seed = { value: host.randomSeed(), focused: true, maxLength: SEED_MAX_LENGTH };
  }

  get size(): number {
    return WORLD_SIZES[this.sizeIndex]?.size ?? WORLD_SIZE_STANDARD;
  }

  setFocus(field: Field): void {
    this.focus = field;
    this.seed.focused = field === 'seed';
  }

  generate(): void {
    const seed = this.seed.value.trim();
    if (seed.length === 0) return;
    this.setFocus('generate');
    this.world = this.host.generate(seed, this.size, (stage, pct) => {
      this.stage = stage;
      this.stagePct = pct;
    });
  }

  draw(surface: Surface): void {
    this.last = surface;
    if (surface.cols >= FRONT_WIDE_COLS && surface.rows >= FRONT_WIDE_ROWS) {
      this.drawWide(surface);
      return;
    }
    const s = this.strings;
    this.drawSetup(surface, 1, 0, surface.cols - 1);
    // The preview box and the stage line.
    const boxCols = Math.max(10, Math.min(42, surface.cols - 38));
    const boxRows = Math.max(5, Math.min(22, surface.rows - 8));
    this.drawPreview(surface, 1, 4, boxCols, boxRows);
    this.drawFigures(surface, boxCols + 5, 5);
    const foot = 4 + boxRows + 2;
    button(surface, 1, foot, 'Enter', s.get('ui.worldgen.continue'), () => this.continue(), { enabled: this.world !== null });
    button(surface, 36, foot, 'Esc', s.get('ui.worldgen.back'), () => this.host.back());
  }

  /**
   * A large screen (at least `FRONT_WIDE_COLS` by `FRONT_WIDE_ROWS` cells): the preview a square as
   * tall as the screen leaves, on the left, and the setup, the stage and figures and the two
   * buttons in a column `FRONT_SIDE_COLS` wide on its right, the two centred together. A preview
   * with room for the chosen size is a whole number of cells a region, the most that fit.
   */
  private drawWide(surface: Surface): void {
    const s = this.strings;
    const fit = Math.max(10, Math.min(surface.rows - 4, surface.cols - FRONT_SIDE_COLS - 6));
    const chosen = WORLD_SIZES[this.sizeIndex]?.size ?? fit;
    const box = fit >= chosen ? chosen * Math.floor(fit / chosen) : fit;
    const width = box + 2 + 4 + FRONT_SIDE_COLS;
    const ox = Math.max(0, Math.floor((surface.cols - width) / 2));
    const oy = Math.max(0, Math.floor((surface.rows - box - 2) / 2));
    const side = ox + box + 6;
    this.drawPreview(surface, ox + 1, oy, box, box);
    this.drawSetup(surface, side, oy + 1, Math.min(surface.cols - 1, side + FRONT_SIDE_COLS));
    this.drawFigures(surface, side, oy + 6);
    button(surface, side, oy + 12, 'Enter', s.get('ui.worldgen.continue'), () => this.continue(), { enabled: this.world !== null });
    button(surface, side, oy + 14, 'Esc', s.get('ui.worldgen.back'), () => this.host.back());
  }

  /** The title, the seed and its keys, the sizes and Generate, from (col, row), the keys kept left of `right`. */
  private drawSetup(surface: Surface, col: number, row: number, right: number): void {
    const s = this.strings;
    const t = surface.theme;
    label(surface, col, row, s.get('ui.worldgen.title'), { fg: t.key });
    label(surface, col, row + 1, s.get('ui.worldgen.seed'));
    textField(surface, col + 6, row + 1, 20, this.seed, () => this.setFocus('seed'));
    // A key stands on its button only while it is one: in the seed field a letter is typed.
    button(surface, col + 31, row + 1, this.focus === 'seed' ? '' : 'r', s.get('ui.worldgen.random'), () => this.randomize());
    // The seed's keys beside it; on a grid too narrow for them there, beside Generate (24 § Screens outside the fortress).
    const typed = this.focus === 'seed' && this.seedEdited;
    const seedHint = s.get(typed ? 'ui.worldgen.seed_hint_typed' : 'ui.worldgen.seed_hint');
    const hintBeside = col + 45 + drawnCols(surface, seedHint) <= right;
    if (this.focus === 'seed' && hintBeside) label(surface, col + 45, row + 1, seedHint, { fg: t.dim, width: Math.max(0, right - col - 45) });

    label(surface, col, row + 2, s.get('ui.worldgen.size'));
    let c = col + 6;
    WORLD_SIZES.forEach((opt, index) => {
      const mark = index === this.sizeIndex ? '(•)' : '( )';
      const caption = `${mark} ${s.get(`ui.worldgen.size.${opt.id}`)} ${opt.size}`;
      const n = label(surface, c, row + 2, caption);
      surface.hit({ col: c, row: row + 2, cols: n, rows: 1 }, () => {
        this.chooseSize(index);
        this.setFocus('size');
      });
      c += n + 3;
    });
    if (this.focus === 'size') surface.invert({ col, row: row + 2, cols: 4, rows: 1 });
    const generateCols = button(surface, col, row + 3, typed ? '' : 'g', s.get('ui.worldgen.generate'), () => this.generate(), { focused: this.focus === 'generate' });
    if (this.focus === 'seed' && !hintBeside) label(surface, col + generateCols + 3, row + 3, seedHint, { fg: t.dim, width: Math.max(0, right - col - generateCols - 3) });
  }

  /** The preview's box at (col, row) round `cols` by `rows` cells of regions, each the region it samples. */
  private drawPreview(surface: Surface, col: number, row: number, boxCols: number, boxRows: number): void {
    const t = surface.theme;
    this.box(surface, col, row, boxCols + 2, boxRows + 2);
    const world = this.world;
    const sample = (q: number, r: number): number => {
      if (world === null) return -1;
      const x = Math.floor((q * world.size) / boxCols);
      const y = Math.floor((r * world.size) / boxRows);
      return y * world.size + x;
    };
    const graphics = surface.mode === 'graphics' && world !== null;
    const left = col + 1;
    const top = row + 1;
    if (world !== null) {
      for (let r = 0; r < boxRows; r += 1) {
        for (let q = 0; q < boxCols; q += 1) {
          if (!surface.inside(left + q, top + r)) continue;
          if (graphics) surface.put(left + q, top + r, GLYPH_MAP_HOLE, t.black, t.black);
          else surface.cells.setCell(left + q, top + r, this.preview.regionCell(world, sample(q, r)));
        }
      }
    }
    const shown = { col: left, row: top, cols: Math.max(0, Math.min(boxCols, surface.cols - left)), rows: Math.max(0, Math.min(boxRows, surface.rows - top)) };
    this.picture = graphics && world !== null ? { world, rect: shown, regionAt: sample, cursor: null } : null;
  }

  /** The stage line at (col, row) and, under it a row apart, the world's figures. */
  private drawFigures(surface: Surface, col: number, row: number): void {
    const s = this.strings;
    if (this.stage.length > 0) {
      const caption = s.get('ui.worldgen.stage', { stage: this.stage });
      const n = label(surface, col, row, caption);
      bar(surface, col + n + 1, row, this.stagePct, 100, 10);
      label(surface, col + n + 12, row, `${this.stagePct}%`);
    }
    const world = this.world;
    if (world !== null) {
      const st = worldStats(world);
      label(surface, col, row + 2, `${s.get('ui.worldgen.land', { pct: st.landPct })}   ${s.get('ui.worldgen.mountains', { pct: st.mountainPct })}`);
      label(surface, col, row + 3, `${s.get('ui.worldgen.rivers', { n: st.rivers })}    ${s.get('ui.worldgen.volcanoes', { n: st.volcanoes })}`);
    }
  }

  /** Graphics mode: the preview's regions, as pictures, in its holes. */
  paintPictures(target: WorldPictureTarget): void {
    if (this.picture !== null) this.preview.paintPicture(target, this.picture);
  }

  private box(surface: Surface, col: number, row: number, cols: number, rows: number): void {
    const t = surface.theme;
    // 24 § Graphical interface › Marks: the preview's box is a panel, its frame on the box's lines.
    surface.mark({ kind: 'panel', rect: { col, row, cols, rows } });
    const g = (ch: string): number => surface.glyphs.index(ch);
    for (let c = 0; c < cols; c += 1) {
      surface.put(col + c, row, g(c === 0 ? '┌' : c === cols - 1 ? '┐' : '─'), t.border, t.black);
      surface.put(col + c, row + rows - 1, g(c === 0 ? '└' : c === cols - 1 ? '┘' : '─'), t.border, t.black);
    }
    for (let r = 1; r < rows - 1; r += 1) {
      surface.put(col, row + r, g('│'), t.border, t.black);
      surface.put(col + cols - 1, row + r, g('│'), t.border, t.black);
    }
  }

  randomize(): void {
    this.seed.value = this.host.randomSeed();
    this.seedEdited = false;
    this.forget();
  }

  /** Another size, like another seed, is another world: the one shown goes, so Continue never opens a world of the size before. */
  private chooseSize(index: number): void {
    if (index === this.sizeIndex) return;
    this.sizeIndex = index;
    this.forget();
  }

  /** The world shown is not the one asked for any more. */
  private forget(): void {
    this.world = null;
    this.stage = '';
  }

  continue(): void {
    if (this.world !== null) this.host.continueTo(this.world);
  }

  key(press: KeyPress): boolean {
    if (this.focus === 'seed') {
      if (press.key === 'Enter' || press.key === 'Tab' || press.key === 'Esc') {
        this.setFocus('size');
        return true;
      }
      // Q11: `[g] Generate`, as advertised, while the drawn seed is untouched.
      if (!this.seedEdited && !press.alt && !press.meta && this.keymap.resolve('world_gen', press)?.id === 'generate') {
        this.generate();
        return true;
      }
      if (editText(this.seed, press)) {
        this.seedEdited = true;
        this.forget();
        return true;
      }
    }
    if (press.key === 'Esc') {
      this.host.back();
      return true;
    }
    const action = this.keymap.resolve('panel', press);
    if (action === null) return false;
    switch (action.id) {
      case 'across': {
        if (this.focus !== 'size') return false;
        const d = action.arg === '←' ? -1 : 1;
        this.chooseSize(Math.max(0, Math.min(WORLD_SIZES.length - 1, this.sizeIndex + d)));
        return true;
      }
      case 'select':
      case 'field': {
        const d = action.id === 'field' ? Number(action.arg) : action.arg === '↑' ? -1 : 1;
        const at = FIELDS.indexOf(this.focus);
        this.setFocus(FIELDS[(at + d + FIELDS.length) % FIELDS.length] as Field);
        return true;
      }
      case 'activate':
        if (this.world !== null) this.continue();
        else this.generate();
        return true;
      case 'accelerator':
        if (action.arg === 'g') this.generate();
        else if (action.arg === 'r') this.randomize();
        else return false;
        return true;
      default:
        return false;
    }
  }

  pointerDown(p: CellPointer): void {
    clickHit(this.last, p);
  }
}
