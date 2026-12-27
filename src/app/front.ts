/**
 * The front of the game (`01-architecture/architecture-overview.md` § The parts of the page): the main menu, and the
 * intro before it, drawn and answering while the game itself is still being fetched and set up behind them.
 *
 * It draws on a canvas of its own that lies over the game's, with the game's own screens, atlas and painter, so that
 * what is seen does not change when the game takes over (`launch.ts`). What is chosen here is kept and done by the
 * game when it has come; until then a line under the menu says that it is on its way.
 */

import { CanvasSurface, type CanvasFactory, type CanvasLike } from '@platform/canvas';
import type { KeyPress, PointerAction } from '@platform/input';
import type { DeepIntroDef, IntroDef } from '@content/schema';
import type { Registry } from '@core/registry';
import { GlyphAtlas, glyphChars } from '@render/atlas';
import { autoZoom, CellBuffer, computeViewport, fitPx, graphicsAutoZoom } from '@render/cellbuffer';
import { BUNDLED_FONT_FAMILY } from '@render/constants';
import { Palette } from '@render/palette';
import { Renderer } from '@render/renderer';
import { GraphicalUiPainter } from '@ui/graphical/painter';
import { Keymap, type KeymapRow } from '@ui/keymap';
import type { Screen } from '@ui/screen';
import { hallFilm, IntroScreen } from '@ui/screens/intro';
import { deepFilm } from '@ui/screens/intro_deep';
import { MainMenuScreen } from '@ui/screens/main_menu';
import type { UserSettings } from '@ui/settings';
import { StringTable } from '@ui/string-table';
import { FIRST_STRINGS } from '@ui/strings-first';
import { GlyphMap, Surface, themeOf } from '@ui/surface';
import type { UiPointer } from '@ui/ui-marks';
import type { Trouble } from './parts';

export interface FrontOptions {
  readonly canvas: CanvasLike;
  readonly createCanvas: CanvasFactory;
  /** Canvas size in CSS pixels, and device pixels a CSS pixel. */
  readonly width: number;
  readonly height: number;
  readonly devicePixelRatio: number;
  /** `firstContent()`. */
  readonly registry: Registry;
  readonly settings: UserSettings;
  readonly keymapOverrides: readonly unknown[];
  /** The newest save's line, as {@link MainMenuScreen} shows it. */
  readonly newest: { readonly fortress: string; readonly year: number } | null;
  readonly now?: () => number;
  /** The page opens straight into something of the game's: only a word that it is coming, and no menu unless it does not. */
  readonly straight?: boolean;
  /** Load the page again: the way on when the rest cannot come. */
  readonly reload: () => void;
}

/** Keys pressed here that are the game's, kept for it: the last few. */
const KEYS_KEPT = 8;

export class Front {
  readonly keymap: Keymap;
  readonly menu: MainMenuScreen;
  readonly newestLine: string | null;
  /** What was chosen on the menu, for the game to do. */
  chosen: string | null = null;
  /** The game's own keys that were pressed here (the display key, the music key). */
  readonly keys: KeyPress[] = [];
  /** A key or click has come: the browser lets the page make sound from now on. */
  touched = false;
  /** Where the pointer is, for the game to go on from. */
  pointerAt: PointerAction | null = null;
  private readonly surface: CanvasSurface;
  private readonly palette: Palette;
  private readonly strings: StringTable;
  private readonly glyphs: GlyphMap;
  private readonly graphics: boolean;
  private atlas!: GlyphAtlas;
  private renderer!: Renderer;
  private painter: GraphicalUiPainter | null = null;
  private cells!: CellBuffer;
  private cssScale = 1;
  private intro: IntroScreen | null = null;
  private introOver: (() => void)[] = [];
  private pointer: UiPointer | null = null;
  private word: { text: string; bad: boolean } | null = null;
  private stuck = false;
  /** Only loading the page again helps: whatever is chosen points there. */
  private over = false;

  constructor(private readonly options: FrontOptions) {
    const { registry, settings } = options;
    this.palette = new Palette(registry, { colorblind: settings.colorblind });
    this.strings = new StringTable(registry, FIRST_STRINGS);
    this.glyphs = GlyphMap.of(registry);
    this.keymap = Keymap.fromRows(registry.derived<readonly KeymapRow[]>('keymap'));
    this.keymap.loadOverrides(options.keymapOverrides);
    this.graphics = settings.display === 'graphics';
    this.surface = new CanvasSurface(options.canvas, { devicePixelRatio: options.devicePixelRatio });
    const { newest } = options;
    this.newestLine = newest === null ? null : this.strings.get('ui.menu.continue_sub', { fortress: newest.fortress, year: newest.year });
    const choose = (entry: string): void => this.choose(entry);
    this.menu = new MainMenuScreen({
      newestSave: () => this.newestLine,
      newWorld: () => choose('new_world'),
      continueGame: () => choose('continue'),
      available: (entry) => entry !== 'about',
      open: choose,
      notice: () => this.word,
      reloads: () => this.stuck,
    }, this.keymap, this.strings);
    this.resize(options.width, options.height, options.devicePixelRatio);
  }

  /** The intro, if it plays now. */
  playIntro(): void {
    const { registry, settings } = this.options;
    const film = settings.introStyle === 'deep' ? deepFilm(registry.derived<DeepIntroDef>('deepIntro'), this.strings) : hallFilm(registry.derived<IntroDef>('intro'), this.strings);
    this.intro = new IntroScreen({ now: this.options.now ?? (() => Date.now()), done: () => this.endIntro(), still: () => settings.reducedMotion }, film);
  }

  private endIntro(): void {
    this.intro = null;
    for (const heard of this.introOver.splice(0)) heard();
  }

  /** Resolves when no intro plays: the game is set up after it, since that would hold its pictures up. */
  quiet(): Promise<void> {
    return this.intro === null ? Promise.resolve() : new Promise((done) => { this.introOver.push(done); });
  }

  /** Whether it moves by itself, and so must be drawn each frame. */
  get moving(): boolean {
    return this.intro !== null;
  }

  private choose(entry: string): void {
    if (entry === 'reload') { this.options.reload(); return; }
    if (entry === 'intro') { this.playIntro(); return; }
    this.chosen = entry;
    if (this.over) this.menu.selected = 'reload';
    if (!this.stuck) this.word = { text: this.strings.get('ui.part.coming', { entry: this.strings.get(`ui.menu.${entry}`) }), bad: false };
  }

  /** The rest of the game has not come: say why under the menu, with a way on. Null: it is tried again. */
  trouble(why: Trouble | 'slow' | null): void {
    this.stuck = why !== null;
    this.over = why === 'newer';
    if (this.over) this.menu.selected = 'reload';
    this.word = why === null ? null : { text: this.strings.get(`ui.part.game.${why}`), bad: why !== 'slow' };
    if (why === null && this.menu.selected === 'reload') this.menu.selected = this.chosen ?? 'new_world';
    if (why === null && this.chosen !== null) this.choose(this.chosen);
  }

  resize(cssWidth: number, cssHeight: number, dpr: number): void {
    const { zoom: asked } = this.options.settings;
    const [w, h] = [fitPx(cssWidth, dpr), fitPx(cssHeight, dpr)];
    const zoom = asked !== 'auto' ? asked : this.graphics ? graphicsAutoZoom(w, h) : autoZoom(w, h);
    const fit = computeViewport(w, h, zoom, this.graphics);
    this.surface.resize(cssWidth, cssHeight, dpr, fit.cssScale < 1 ? { widthPx: fit.cols * fit.cellPx, heightPx: fit.rows * fit.cellPx, cssScale: fit.cssScale } : undefined);
    this.cssScale = fit.cssScale;
    this.cells = new CellBuffer(fit.cols, fit.rows);
    const { createCanvas, registry } = this.options;
    this.atlas = new GlyphAtlas({ cellPx: fit.cellPx, chars: glyphChars(registry), createCanvas, fontFamily: BUNDLED_FONT_FAMILY });
    this.renderer = new Renderer({ surface: this.surface, atlas: this.atlas, palette: this.palette });
    // The menu and the intro have no icons: the art is not needed to draw them.
    this.painter = this.graphics ? new GraphicalUiPainter(this.surface.ctx, this.palette, this.glyphs, createCanvas) : null;
  }

  private screen(): Screen {
    return this.intro ?? this.menu;
  }

  render(): void {
    const theme = themeOf(this.palette);
    const { cells } = this;
    cells.fill(0, theme.black, theme.black);
    const surface = new Surface(cells, this.glyphs, theme, this.palette);
    surface.mode = this.graphics ? 'graphics' : 'glyphs';
    const top = this.screen();
    const captions = top.captionKeys?.();
    if (captions !== undefined) surface.keyNames = (text, only) => this.keymap.relabel(text, only ?? captions);
    if (this.options.straight === true && !this.stuck) {
      const text = this.strings.get('ui.part.starting');
      surface.text(Math.max(0, Math.floor((cells.cols - text.length) / 2)), Math.floor(cells.rows / 2), text, theme.text);
    } else top.draw(surface);
    // The intro ran out as it was drawn: the menu, at once.
    if (top !== this.screen()) { this.render(); return; }
    if (this.painter === null) this.renderer.draw(cells);
    else {
      this.painter.draw(cells, surface.marks, this.atlas, this.pointer);
      this.painter.margins(this.surface.widthPx, this.surface.heightPx, cells.cols, cells.rows, this.atlas.cellPx);
    }
  }

  /** The cells of the last frame, a row of text each. */
  text(): string[] {
    const { cols, rows, glyph } = this.cells;
    return Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_unused, x) => this.glyphs.chars[glyph[y * cols + x] as number] ?? ' ').join(''));
  }

  key(press: KeyPress): void {
    this.touched = true;
    const top = this.screen();
    const contexts = top.translatedKeys?.() ?? [];
    const own = contexts.length === 0 ? press : this.keymap.translate(contexts, press);
    if (own !== null && top.key(own)) return;
    // Keys pressed after a choice were meant for the screen it opens, and that is not up.
    if (this.chosen === null) this.keys.splice(0, Math.max(0, this.keys.length - KEYS_KEPT + 1));
    if (this.chosen === null) this.keys.push(press);
  }

  private point(p: PointerAction, down: boolean): { col: number; row: number } {
    this.pointerAt = p;
    const scale = this.surface.pixelRatio / this.cssScale;
    const at = { col: Math.floor((p.x * scale) / this.atlas.cellPx), row: Math.floor((p.y * scale) / this.atlas.cellPx) };
    this.pointer = { ...at, down };
    return at;
  }

  pointerDown(p: PointerAction): void {
    this.touched = true;
    const at = this.point(p, p.button === 0 || (this.pointer?.down ?? false));
    this.screen().pointerDown?.({ ...at, px: 0, py: 0, button: p.button, clicks: p.clicks ?? 1, shift: p.shift, ctrl: p.ctrl, alt: p.alt, meta: p.meta });
  }

  pointerMove(p: PointerAction): void {
    this.point(p, this.pointer?.down ?? false);
  }

  pointerUp(p: PointerAction): void {
    this.point(p, p.button === 0 ? false : this.pointer?.down ?? false);
  }

  pointerLeave(): void {
    this.pointer = null;
    this.pointerAt = null;
  }
}
