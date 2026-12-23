/**
 * Player preferences and the keybinding editor (T-M7-07, `ui-screens/menus-and-world.md` § Settings).
 *
 * The editor lists every binding under its context's heading, in the order of
 * `ui-keymap-and-screens.md` § Keymap (the fortress screen and its panels, the screens over it, the
 * screens before it). Its own keys are fixed (§ Fixed keys), so it works whatever the bindings are.
 */
import type { KeyPress } from '@platform/input';
import { browserReserved, keyLabel, KEY_CONTEXTS, MODIFIER_KEYS, type Binding, type Keymap, type KeySpec } from '../keymap';
import { actionText, contextTitle } from '../panels/help';
import { clickHit, type CellPointer, type Screen } from '../screen';
import type { UserSettings } from '../settings';
import type { Surface } from '../surface';
import type { Strings } from '../strings';
import { bindingConflict, bindingReset, browserBinding, fixedBinding, invalidBindingModifiers, wrapText } from '../messages';
import { captionButtons, drawnCols, keyCells, label, type ListState } from '../widgets';
import { SETTINGS_COMBAT_LOG_OPTIONS, SETTINGS_DISPLAY_OPTIONS, SETTINGS_GRAPHICS_ZOOM_OPTIONS, SETTINGS_INTRO_OPTIONS, SETTINGS_INTRO_STYLE_OPTIONS, SETTINGS_SNAPSHOT_OPTIONS, SETTINGS_VOLUME_STEP, SETTINGS_WHEEL_UP_OPTIONS, SETTINGS_ZOOM_OPTIONS } from '../constants';

export interface SettingsHost {
  readonly keymap: Keymap;
  readonly strings: Strings;
  settings(): Readonly<UserSettings>;
  /**
   * The zoom the setting asks for (`Auto` resolved), the zoom the window shows, and the window, in
   * CSS pixels, that the asked-for zoom needs (23 § Canvas and cells).
   */
  zoomView?(): { requested: number; shown: number; needs?: { width: number; height: number } };
  change(patch: Partial<UserSettings>): void;
  /** The keymap changed: save it with the preferences. */
  bindingsChanged(): void;
  resetDefaults(): void;
  back(): void;
}

/** The rows, top to bottom; each is named by `ui.settings.row.<row>` (Zoom by `zoom_graphics` in graphics mode). The last two, `graphics_zoom` and `minimap`, show only in graphics mode. */
const SETTING_ROWS = [
  'auto_pause_danger', 'auto_pause_alert', 'hints', 'colorblind', 'zoom',
  'display', 'edge_scrolling', 'autosave', 'snapshots', 'combat_log', 'keybindings',
  'master_volume', 'mute', 'music_volume', 'music', 'sound_volume', 'sounds', 'ambience_volume', 'ambience',
  'intro', 'intro_style', 'reduced_motion',
  'wheel_up', 'graphics_zoom', 'minimap',
] as const;

/** A row of {@link SETTING_ROWS}. */
type SettingRow = typeof SETTING_ROWS[number];

/** The row of {@link SETTING_ROWS} that opens the keybinding editor, and has no value. */
const KEYBINDINGS_ROW = SETTING_ROWS.indexOf('keybindings');

/** The master, music, sound and ambience volumes, 0 to 100. */
const VOLUME_OPTIONS: readonly number[] = Array.from({ length: 100 / SETTINGS_VOLUME_STEP + 1 }, (_, k) => k * SETTINGS_VOLUME_STEP);

/** A setting's value: its first cell and the cells it may take. */
const VALUE_COL = 32;
const VALUE_WIDTH = 18;
/** Graphics mode: the cells a stepper (`[←] word [→]`) takes besides its word's. */
const STEPPER_COLS = 8;

/** The editor's columns: the action from here, the key from {@link KEY_COL}. */
const ACTION_COL = 4;
const KEY_COL = 50;
/** The cells the key column keeps at least: the longest key with a note (`Shift+Tab  fixed`). */
const KEY_COLS = 16;

/** A row of the editor's list: a context heading, or a binding by its index in the keymap. */
type EditorRow = { readonly heading: string } | { readonly index: number };

export class SettingsScreen implements Screen {
  readonly id = 'settings' as const;
  selected = 0;
  keybindings = false;
  /** `selected`: the keymap index of the binding the cursor is on; `scroll`: the first editor row shown. */
  readonly bindingList: ListState = { selected: 0, scroll: 0 };
  /** The first setting row shown when the grid is too short for them all. */
  private rowScroll = 0;
  capturing = false;
  /** The last refusal or reset, shown under the list (a conflict in the bad colour). */
  conflict: string | null = null;
  /** The binding a refused key belongs to, drawn in the bad colour. */
  conflictWith: Binding | null = null;
  /** Whether {@link conflict} is a refusal (the bad colour) and not a done reset. */
  private refused = false;
  private last: Surface | null = null;

  constructor(private readonly host: SettingsHost) {}

  /** A stored value as the row shows it: `ui.settings.value.<value>`, its spaces as `_`. */
  private word(value: string): string {
    return this.host.strings.get(`ui.settings.value.${value.replaceAll(' ', '_')}`);
  }

  /**
   * A row's string name: in graphics mode Zoom sizes the interface's cells and Graphics zoom the
   * map, so it is named Interface size there (24 § Settings).
   */
  private rowName(row: SettingRow): string {
    return row === 'zoom' && this.host.settings().display === 'graphics' ? 'zoom_graphics' : row;
  }

  /** The rows shown: every row, but `Graphics zoom` and `Minimap` only while the display is graphics (they act on nothing else). */
  private rowCount(): number {
    return this.host.settings().display === 'graphics' ? SETTING_ROWS.length : SETTING_ROWS.indexOf('graphics_zoom');
  }

  private value(index: number): string {
    const settings = this.host.settings();
    const onOff = (on: boolean): string => this.word(on ? 'on' : 'off');
    switch (SETTING_ROWS[index] as SettingRow) {
      case 'auto_pause_danger': return onOff(settings.autoPauseDanger);
      case 'auto_pause_alert': return onOff(settings.autoPauseAlert);
      case 'hints': return onOff(settings.hints);
      case 'colorblind': return onOff(settings.colorblind);
      case 'zoom': return settings.zoom === 'auto' ? this.word('auto') : `${settings.zoom}×`;
      case 'display': return this.word(settings.display);
      case 'edge_scrolling': return onOff(settings.edgeScrolling);
      case 'autosave': return onOff(settings.autosave);
      case 'snapshots': return String(settings.snapshotsKept);
      case 'combat_log': return this.word(settings.combatLog);
      case 'master_volume': return `${settings.masterVolume}%`;
      case 'mute': return onOff(settings.mute);
      case 'ambience_volume': return `${settings.ambienceVolume}%`;
      case 'ambience': return onOff(settings.ambience);
      case 'music_volume': return `${settings.musicVolume}%`;
      case 'music': return onOff(settings.music);
      case 'sound_volume': return `${settings.soundVolume}%`;
      case 'sounds': return onOff(settings.sounds);
      case 'intro': return this.word(settings.intro);
      case 'intro_style': return this.word(settings.introStyle);
      case 'reduced_motion': return onOff(settings.reducedMotion);
      case 'wheel_up': return this.word(settings.wheelUp);
      case 'graphics_zoom': return settings.graphicsZoom === 'auto' ? this.word('auto') : `${settings.graphicsZoom}×`;
      case 'minimap': return onOff(settings.minimap);
      case 'keybindings': return '';
    }
  }

  private change(index: number, delta = 1): void {
    const current = this.host.settings();
    const cycle = <T>(options: readonly T[], value: T): T => options[(options.indexOf(value) + delta + options.length) % options.length] as T;
    switch (SETTING_ROWS[index] as SettingRow) {
      case 'auto_pause_danger': this.host.change({ autoPauseDanger: !current.autoPauseDanger }); break;
      case 'auto_pause_alert': this.host.change({ autoPauseAlert: !current.autoPauseAlert }); break;
      case 'hints': this.host.change({ hints: !current.hints }); break;
      case 'colorblind': this.host.change({ colorblind: !current.colorblind }); break;
      case 'zoom': this.host.change({ zoom: cycle(SETTINGS_ZOOM_OPTIONS, current.zoom) }); break;
      case 'display': this.host.change({ display: cycle(SETTINGS_DISPLAY_OPTIONS, current.display) }); break;
      case 'edge_scrolling': this.host.change({ edgeScrolling: !current.edgeScrolling }); break;
      case 'autosave': this.host.change({ autosave: !current.autosave }); break;
      case 'snapshots': this.host.change({ snapshotsKept: cycle(SETTINGS_SNAPSHOT_OPTIONS, current.snapshotsKept) }); break;
      case 'combat_log': this.host.change({ combatLog: cycle(SETTINGS_COMBAT_LOG_OPTIONS, current.combatLog) }); break;
      case 'keybindings': this.openKeybindings(); break;
      case 'master_volume': this.host.change({ masterVolume: cycle(VOLUME_OPTIONS, current.masterVolume) }); break;
      case 'mute': this.host.change({ mute: !current.mute }); break;
      case 'ambience_volume': this.host.change({ ambienceVolume: cycle(VOLUME_OPTIONS, current.ambienceVolume) }); break;
      case 'ambience': this.host.change({ ambience: !current.ambience }); break;
      case 'music_volume': this.host.change({ musicVolume: cycle(VOLUME_OPTIONS, current.musicVolume) }); break;
      case 'music': this.host.change({ music: !current.music }); break;
      case 'sound_volume': this.host.change({ soundVolume: cycle(VOLUME_OPTIONS, current.soundVolume) }); break;
      case 'sounds': this.host.change({ sounds: !current.sounds }); break;
      case 'intro': this.host.change({ intro: cycle(SETTINGS_INTRO_OPTIONS, current.intro) }); break;
      case 'intro_style': this.host.change({ introStyle: cycle(SETTINGS_INTRO_STYLE_OPTIONS, current.introStyle) }); break;
      case 'reduced_motion': this.host.change({ reducedMotion: !current.reducedMotion }); break;
      case 'wheel_up': this.host.change({ wheelUp: cycle(SETTINGS_WHEEL_UP_OPTIONS, current.wheelUp) }); break;
      case 'graphics_zoom': this.host.change({ graphicsZoom: cycle(SETTINGS_GRAPHICS_ZOOM_OPTIONS, current.graphicsZoom) }); break;
      case 'minimap': this.host.change({ minimap: !current.minimap }); break;
    }
  }

  private openKeybindings(): void {
    this.keybindings = true;
    this.bindingList.selected = this.order()[0] ?? 0;
    this.bindingList.scroll = 0;
    this.clearMessage();
  }

  private clearMessage(): void {
    this.conflict = null;
    this.conflictWith = null;
    this.refused = false;
  }

  /** Say why a key was refused; `owner` is the binding that has it. */
  private refuse(text: string, owner: Binding | null = null): void {
    this.conflict = text;
    this.conflictWith = owner;
    this.refused = true;
  }

  /** Say what a reset did. */
  private tell(text: string): void {
    this.conflict = text;
    this.conflictWith = null;
    this.refused = false;
  }

  /** The editor's rows: each context's heading, then its bindings in table order. */
  rows(): EditorRow[] {
    const keymap = this.host.keymap;
    const out: EditorRow[] = [];
    for (const context of KEY_CONTEXTS) {
      const indices = keymap.bindings.flatMap((binding, index) => (binding.context === context ? [index] : []));
      if (indices.length === 0) continue;
      out.push({ heading: contextTitle(context, this.host.strings) });
      for (const index of indices) out.push({ index });
    }
    return out;
  }

  /** The bindings in the order the editor lists them. */
  private order(): number[] {
    return this.rows().flatMap((row) => ('index' in row ? [row.index] : []));
  }

  /** Move the cursor `delta` bindings along the list. */
  private move(delta: number): void {
    const order = this.order();
    const at = Math.max(0, order.indexOf(this.bindingList.selected));
    this.bindingList.selected = order[Math.max(0, Math.min(order.length - 1, at + delta))] ?? 0;
  }

  /** Start capturing a key for the binding at `index`; a fixed key says so instead. */
  private startCapture(index: number): void {
    this.bindingList.selected = index;
    const keymap = this.host.keymap;
    const binding = keymap.bindings[index];
    this.clearMessage();
    if (binding === undefined) return;
    if (keymap.fixed(index)) {
      this.capturing = false;
      this.refuse(fixedBinding(this.host.strings, this.keyText(binding.spec)));
      return;
    }
    this.capturing = true;
  }

  private keyText(spec: KeySpec): string {
    return spec.key === 'any-letter' ? this.host.strings.get('ui.settings.editor.any_letter') : this.host.keymap.label(spec);
  }

  private capture(press: KeyPress): void {
    if (MODIFIER_KEYS.has(press.key)) return;
    if (press.alt || press.meta) { this.refuse(invalidBindingModifiers(this.host.strings)); return; }
    const key = press.key === ' ' ? 'Space' : press.key;
    const spec: KeySpec = { key, ctrl: press.ctrl, shift: press.shift };
    if (browserReserved(spec)) { this.refuse(browserBinding(this.host.strings, keyLabel({ ...spec, key: key.length === 1 ? key.toUpperCase() : key }))); return; }
    const conflict = this.host.keymap.rebind(this.bindingList.selected, spec);
    if (conflict) { this.refuse(bindingConflict(this.host.strings, conflict), conflict); return; }
    this.capturing = false;
    this.clearMessage();
    this.host.bindingsChanged();
  }

  /** `Delete` or `Backspace`: the binding under the cursor back to its default. */
  private resetSelected(): void {
    const keymap = this.host.keymap;
    const index = this.bindingList.selected;
    const binding = keymap.bindings[index];
    if (binding === undefined || keymap.fixed(index)) return;
    const conflict = keymap.resetOne(index);
    if (conflict) { this.refuse(bindingConflict(this.host.strings, conflict), conflict); return; }
    this.tell(bindingReset(this.host.strings, binding, this.keyText((keymap.bindings[index] as Binding).spec)));
    this.host.bindingsChanged();
  }

  /** `[d]` in the editor: every binding back to its default. */
  private resetAll(): void {
    this.host.keymap.reset();
    this.tell(this.host.strings.get('ui.settings.bindings_reset'));
    this.host.bindingsChanged();
  }

  key(press: KeyPress): boolean {
    const k = press.key;
    if (k === 'Esc' || k === 'Escape') {
      if (this.capturing) { this.capturing = false; this.clearMessage(); }
      else if (this.keybindings) { this.keybindings = false; this.clearMessage(); }
      else this.host.back();
      return true;
    }
    if (this.capturing) { this.capture(press); return true; }
    if (k === 'ArrowUp' || k === '↑') {
      if (this.keybindings) this.move(-1);
      else this.selected = Math.max(0, this.selected - 1);
      return true;
    }
    if (k === 'ArrowDown' || k === '↓') {
      if (this.keybindings) this.move(1);
      else this.selected = Math.min(this.rowCount() - 1, this.selected + 1);
      return true;
    }
    if (this.keybindings) {
      if (k === 'Enter') { this.startCapture(this.bindingList.selected); return true; }
      if (k === 'PageUp' || k === 'PageDown') { this.move(k === 'PageUp' ? -10 : 10); return true; }
      if (k === 'Delete' || k === 'Backspace') { this.resetSelected(); return true; }
      if (k.toLowerCase() === 'd' && !press.ctrl && !press.alt && !press.meta) { this.resetAll(); return true; }
      return false;
    }
    if (k.toLowerCase() === 'd' && !press.ctrl && !press.alt && !press.meta) { this.host.resetDefaults(); return true; }
    if (k === 'Enter' || k === ' ' || k === 'Space' || k === 'ArrowRight' || k === '→' || k === 'ArrowLeft' || k === '←') {
      this.change(this.selected, k === 'ArrowLeft' || k === '←' ? -1 : 1);
      return true;
    }
    return false;
  }

  draw(surface: Surface): void {
    this.last = surface;
    const t = surface.theme;
    const strings = this.host.strings;
    const title = strings.get(this.keybindings ? 'ui.settings.title_keybindings' : 'ui.settings.title');
    if (!this.keybindings) {
      const count = this.rowCount();
      this.selected = Math.min(this.selected, count - 1);
      // 24 § Settings: in graphics mode, where two rows have an Auto, the hint names its row: Graphics
      // zoom's while that row is selected, Interface size's otherwise; each says what its row's value does.
      const settings = this.host.settings();
      const sizeHint = (row: 'zoom' | 'graphics_zoom', auto: boolean): string => (auto
        ? strings.get(`ui.settings.${row === 'zoom' ? 'interface_size' : row}_hint`)
        : strings.get(`ui.settings.${row === 'zoom' ? 'interface_size' : row}_hint_fixed`, { zoom: this.value(SETTING_ROWS.indexOf(row)) }));
      const hints = settings.display === 'graphics'
        ? [sizeHint('zoom', settings.zoom === 'auto'), sizeHint('graphics_zoom', settings.graphicsZoom === 'auto')]
        : [strings.get('ui.settings.zoom_hint')];
      const hint = (SETTING_ROWS[this.selected] === 'graphics_zoom' ? hints[1] : undefined) ?? (hints[0] as string);
      const view = this.host.zoomView?.();
      const zoomRow = strings.get(`ui.settings.row.${this.rowName('zoom')}`);
      // The note words both zooms as the row does (`2×`, `Auto`).
      const shown = view !== undefined && view.shown < view.requested
        ? strings.get(view.needs === undefined ? 'ui.settings.zoom_shown' : 'ui.settings.zoom_needs', { row: zoomRow, zoom: this.value(SETTING_ROWS.indexOf('zoom')), shown: `${view.shown}×`, ...view.needs })
        : null;
      const footer = strings.get('ui.settings.footer');
      // 24 § Graphical interface: the screen is a panel, its title on the top edge and its right edge
      // a blank cell past the widest line; a row per setting, the selected one brass.
      // Graphics mode: a value of many steps is a stepper (`[←] 50% [→]`), its word's plate as wide as
      // the widest value shown so the arrows stand in columns; it may run past the glyph value's cells.
      const graphics = surface.mode === 'graphics';
      let words = 0;
      if (graphics) for (let index = 0; index < count; index += 1) if (index !== KEYBINDINGS_ROW && this.onOff(index) === null) words = Math.max(words, Array.from(this.value(index)).length);
      const valueEnd = Math.max(VALUE_COL + VALUE_WIDTH, VALUE_COL + STEPPER_COLS + words);
      // The panel is as wide and as tall for either hint, so it holds still as the cursor moves.
      const right = Math.min(surface.cols - 1, 1 + Math.max(valueEnd, ...[...hints, shown ?? '', footer].map((text) => 2 + drawnCols(surface, text))));
      // A line wider than the panel leaves (a narrow grid, 24 § Settings) wraps under itself, and the
      // footer and the panel's bottom edge move down by the rows it takes.
      const wrap = (text: string): string[] => (3 + drawnCols(surface, text) > right ? wrapText(text, Math.max(1, right - 3), 3) : [text]);
      const hintLines = wrap(hint);
      const hintRows = Math.max(...hints.map((text) => wrap(text).length));
      const shownLines = shown === null ? [] : wrap(shown);
      const extra = hintRows - 1 + Math.max(0, shownLines.length - 1);
      // 24 § Settings: on a grid too short for every row (the large-text grid), the rows scroll under
      // the title, the selected one kept in view, so the hint and the footer stay on the screen.
      const shownRows = Math.max(1, Math.min(count, surface.rows - 6 - extra));
      if (this.selected < this.rowScroll) this.rowScroll = this.selected;
      if (this.selected >= this.rowScroll + shownRows) this.rowScroll = this.selected - shownRows + 1;
      this.rowScroll = Math.max(0, Math.min(count - shownRows, this.rowScroll));
      const below = 3 + shownRows;
      surface.mark({ kind: 'panel', rect: { col: 1, row: 1, cols: right, rows: shownRows + 6 + extra }, title });
      label(surface, 2, 1, title, { fg: t.key });
      for (let index = this.rowScroll; index < this.rowScroll + shownRows; index += 1) {
        const row = 3 + index - this.rowScroll;
        const prefix = index === this.selected ? '▶' : ' ';
        surface.mark({ kind: 'row', rect: { col: 2, row, cols: valueEnd - 2, rows: 1 }, selected: index === this.selected, marked: false });
        label(surface, 2, row, `${prefix} ${strings.get(`ui.settings.row.${this.rowName(SETTING_ROWS[index] as SettingRow)}`)}`, { fg: index === this.selected ? t.key : t.text, width: 29 });
        surface.hit({ col: 2, row, cols: valueEnd - 2, rows: 1 }, () => { this.selected = index; this.change(index); });
        if (index !== KEYBINDINGS_ROW) {
          if (graphics) this.drawValue(surface, index, row, words);
          else label(surface, VALUE_COL, row, `[${this.value(index)}]`, { fg: t.value, width: VALUE_WIDTH });
        }
      }
      hintLines.forEach((line, k) => label(surface, 2, below + k, line, { fg: t.dim }));
      const shownRow = below + hintRows;
      shownLines.forEach((line, k) => label(surface, 2, shownRow + k, line, { fg: t.alert }));
      const footerRow = shownRow + Math.max(1, shownLines.length);
      if (surface.mode === 'graphics') markCaptionButtons(surface, 2, footerRow, footer);
      captionButtons(surface, 2, footerRow, footer, [() => this.host.resetDefaults(), () => this.host.back()], { fg: t.dim });
      return;
    }
    // The editor's panel ends over its footer and its message, which stand under it; a footer wider
    // than the grid wraps, and the panel ends a row higher for each row it takes.
    const footerRows = this.editorFooter(surface).length - 1;
    surface.mark({ kind: 'panel', rect: { col: 1, row: 1, cols: Math.max(1, surface.cols - 2), rows: Math.max(1, surface.rows - 3 - footerRows) }, title });
    label(surface, 2, 1, title, { fg: t.key });
    this.drawKeybindings(surface);
  }

  /**
   * Graphics mode: a setting's value as a control (24 § Graphical interface › Menus and dialogs). An
   * on-or-off setting is a switch over its `[on]` or `[off]` cells, which stay in the cells (the
   * screen's text) but are not drawn, its word in its tooltip; any other value is a stepper: `[←]`,
   * its word on a plate, `[→]`, the arrows buttons that step it back and on. The row is still the
   * click that steps it on, and the keys are unchanged.
   */
  private drawValue(surface: Surface, index: number, row: number, words: number): void {
    const t = surface.theme;
    const word = this.value(index);
    const on = this.onOff(index);
    if (on !== null) {
      const n = label(surface, VALUE_COL, row, `[${word}]`, { fg: t.value, width: VALUE_WIDTH, keys: false });
      const cells = { col: VALUE_COL, row, cols: n, rows: 1 };
      surface.mark({ kind: 'toggle', rect: cells, on, look: 'switch' });
      surface.tooltip(cells, word);
      return;
    }
    const arrow = (col: number, key: string, delta: number): void => {
      const cells = { col, row, cols: 3, rows: 1 };
      surface.mark({ kind: 'button', rect: cells, key, state: 'normal' });
      label(surface, col, row, `[${key}]`, { relabel: false });
      surface.hit(cells, () => { this.selected = index; this.change(index, delta); });
    };
    arrow(VALUE_COL, '←', -1);
    surface.mark({ kind: 'button', rect: { col: VALUE_COL + 4, row, cols: words, rows: 1 }, state: 'normal' });
    label(surface, VALUE_COL + 4, row, word, { fg: t.value, width: words, keys: false });
    arrow(VALUE_COL + 5 + words, '→', 1);
  }

  /** Whether an on-or-off setting is on; null for a setting of other values. */
  private onOff(index: number): boolean | null {
    const settings = this.host.settings();
    switch (SETTING_ROWS[index] as SettingRow) {
      case 'auto_pause_danger': return settings.autoPauseDanger;
      case 'auto_pause_alert': return settings.autoPauseAlert;
      case 'hints': return settings.hints;
      case 'colorblind': return settings.colorblind;
      case 'edge_scrolling': return settings.edgeScrolling;
      case 'autosave': return settings.autosave;
      case 'mute': return settings.mute;
      case 'music': return settings.music;
      case 'sounds': return settings.sounds;
      case 'ambience': return settings.ambience;
      case 'reduced_motion': return settings.reducedMotion;
      case 'minimap': return settings.minimap;
      case 'zoom': case 'display': case 'snapshots': case 'combat_log': case 'keybindings': case 'master_volume': case 'music_volume': case 'sound_volume': case 'ambience_volume':
      case 'intro': case 'intro_style': case 'wheel_up': case 'graphics_zoom': return null;
    }
  }

  /** The editor's footer as drawn: one line, or two on a grid too narrow for it. */
  private editorFooter(surface: Surface): string[] {
    const text = this.host.strings.get(this.capturing ? 'ui.settings.editor.capture' : 'ui.settings.editor.footer');
    return 4 + drawnCols(surface, text) > surface.cols ? wrapText(text, Math.max(1, surface.cols - 4), 2) : [text];
  }

  private drawKeybindings(surface: Surface): void {
    const t = surface.theme;
    const strings = this.host.strings;
    const keymap = this.host.keymap;
    const rows = this.rows();
    const footer = this.editorFooter(surface);
    const height = Math.max(1, surface.rows - 6 - (footer.length - 1));
    // The key column keeps at least `KEY_COLS` cells: a narrow grid moves it left, the actions cut sooner.
    const keyCol = Math.max(ACTION_COL + 8, Math.min(KEY_COL, surface.cols - 2 - KEY_COLS));
    // Keep the cursor's row in view, with its context's heading when it fits.
    const at = Math.max(0, rows.findIndex((row) => 'index' in row && row.index === this.bindingList.selected));
    const maxScroll = Math.max(0, rows.length - height);
    if (at - 1 < this.bindingList.scroll) this.bindingList.scroll = Math.max(0, at - 1);
    if (at >= this.bindingList.scroll + height) this.bindingList.scroll = at - height + 1;
    this.bindingList.scroll = Math.max(0, Math.min(maxScroll, this.bindingList.scroll));
    const keyWidth = Math.max(4, surface.cols - keyCol - 2);
    label(surface, 2, 2, `${strings.get('ui.settings.editor.action').padEnd(keyCol - ACTION_COL)}${strings.get('ui.settings.editor.key')}`, { fg: t.key, keys: false });
    const clashing = new Set<Binding>(KEY_CONTEXTS.flatMap((context) => keymap.conflicts(context)));
    for (let k = this.bindingList.scroll; k < Math.min(rows.length, this.bindingList.scroll + height); k += 1) {
      const entry = rows[k] as EditorRow;
      const row = 3 + k - this.bindingList.scroll;
      if ('heading' in entry) {
        label(surface, 2, row, entry.heading, { fg: t.key, width: surface.cols - 4, keys: false });
        continue;
      }
      const index = entry.index;
      const binding = keymap.bindings[index] as Binding;
      const selected = this.bindingList.selected === index;
      const bad = binding === this.conflictWith || clashing.has(binding);
      const fixed = keymap.fixed(index);
      const fg = bad ? t.bad : selected ? t.key : fixed ? t.dim : t.text;
      surface.mark({ kind: 'row', rect: { col: 2, row, cols: surface.cols - 4, rows: 1 }, selected, marked: false });
      label(surface, 2, row, selected ? '▶' : ' ', { fg, keys: false });
      label(surface, ACTION_COL, row, actionText(binding, strings), { fg, width: keyCol - ACTION_COL - 1, keys: false });
      // The key as it is now; a changed one says what it was, a fixed one says so.
      const was = keymap.defaultOf(index);
      const note = fixed ? `  ${strings.get('ui.settings.editor.fixed')}` : keymap.rebound(index) && was !== undefined ? `  ${strings.get('ui.settings.editor.default', { key: this.keyText(was.spec) })}` : '';
      label(surface, keyCol, row, `${this.keyText(binding.spec)}${note}`, { fg: bad ? t.bad : keymap.rebound(index) ? t.value : fg, width: keyWidth, keys: false });
      surface.hit({ col: 2, row, cols: surface.cols - 4, rows: 1 }, () => this.startCapture(index));
    }
    // The footer's pieces are buttons that do what their keys do, as the settings list's footer's are
    // (24 § Keyboard parity); in graphics mode its keys are key caps. Glyph mode draws it as before.
    const runs: (() => void)[] = this.capturing
      ? [() => { this.capturing = false; this.clearMessage(); }]
      : [() => this.startCapture(this.bindingList.selected), () => this.resetSelected(), () => this.resetAll(), () => { this.keybindings = false; this.clearMessage(); }];
    let piece = 0;
    footer.forEach((line, k) => {
      const row = surface.rows - 1 - footer.length + k;
      const pieces = keyCells(surface, line).length;
      if (surface.mode === 'graphics') markCaptionButtons(surface, 2, row, line);
      captionButtons(surface, 2, row, line, runs.slice(piece, piece + pieces), { fg: t.dim, keys: false, caps: true });
      piece += pieces;
    });
    if (this.conflict) label(surface, 2, surface.rows - 1, this.conflict, { fg: this.refused ? t.bad : t.value, width: surface.cols - 4, keys: false });
  }

  pointerDown(p: CellPointer): void { clickHit(this.last, p); }
}

/**
 * Graphics mode: a `button` mark over each `[k] words` piece of a caption that `captionButtons` draws
 * at (`col`, `row`), over the cells its click takes (from its `[` to the last cell before the blanks
 * that precede the next piece, as drawn). Recorded before the caption, so each button precedes its key cap.
 */
function markCaptionButtons(s: Surface, col: number, row: number, text: string): void {
  const drawn = Array.from(s.keyNames === null ? text : s.keyNames(text));
  const cells = keyCells(s, text);
  cells.forEach((cell, i) => {
    let end = Math.min(drawn.length, cells[i + 1]?.from ?? drawn.length);
    while (end > cell.from + 1 && /\s/.test(drawn[end - 1] as string)) end -= 1;
    if (end > cell.from) s.mark({ kind: 'button', rect: { col: col + cell.from, row, cols: end - cell.from, rows: 1 }, key: cell.key, state: 'normal' });
  });
}
