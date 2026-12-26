/**
 * The main menu: `04-implementation/ui-screens/menus-and-world.md` § Main menu and
 * `02-systems/24-ui-and-input.md` § Screens outside the fortress ("`New world`, `Tutorial`,
 * `Continue` (loads the newest save), `Load`, `Legends`, `Settings`, `About`, `Intro`. Arrow keys
 * and mouse").
 *
 * "`Continue` loads the newest save of any kind; hidden when none exists." The screens behind
 * `Load`, `Legends`, `Settings` and `About` belong to later milestones (save/load T-M2-11, the rest
 * M7); until the host offers them their entries are drawn dim and cannot be chosen, and `About`,
 * which has no screen yet, is hidden
 * (docs/archive/decisions-archive.md D-061).
 */

import type { KeyPress } from '@platform/input';
import type { KeyContext, Keymap } from '../keymap';
import { clickHit, type CellPointer, type Screen } from '../screen';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import type { Rect } from '@render/cellbuffer';
import { drawnCols, label, menu, moveSelection, visibleItems, wrapHang, type MenuItem } from '../widgets';

export interface MainMenuHost {
  /** The newest save's summary (`Emberhall · Year 2`), or `null` when there is no save. */
  newestSave(): string | null;
  newWorld(): void;
  continueGame(): void;
  /** Which of `load`, `legends`, `settings`, `about`, `intro` the app can open yet. */
  available(entry: string): boolean;
  /** Open an entry: one of those, or `tutorial` or `playground`, which are always offered. */
  open(entry: string): void;
  /** A line under the menu: the rest of the game is on its way, or a part of it did not come. */
  notice?(): { readonly text: string; readonly bad: boolean } | null;
  /** Whether to offer to load the page again (`open('reload')`). */
  reloads?(): boolean;
}

/** The widest a line under the menu runs, in cells. */
const NOTICE_COLS = 64;

export class MainMenuScreen implements Screen {
  readonly id = 'main_menu' as const;

  translatedKeys(): readonly KeyContext[] { return ['main_menu']; }
  captionKeys(): readonly KeyContext[] { return ['main_menu', 'panel']; }
  selected = 'new_world';
  private last: Surface | null = null;

  constructor(
    private readonly host: MainMenuHost,
    private readonly keymap: Keymap,
    private readonly strings: Strings,
  ) {}

  items(): MenuItem[] {
    const s = this.strings;
    const save = this.host.newestSave();
    const entry = (id: string, key: string): MenuItem => ({
      id,
      key,
      label: s.get(`ui.menu.${id}`),
      enabled: this.host.available(id),
    });
    // `About` is hidden until the app has its screen; the others are drawn dim until then.
    const about = entry('about', 'a');
    const cont: MenuItem =
      save === null
        ? { id: 'continue', key: 'c', label: s.get('ui.menu.continue'), hidden: true }
        : { id: 'continue', key: 'c', label: s.get('ui.menu.continue'), detail: `(${save})` };
    return [
      ...(this.host.reloads?.() === true ? [{ id: 'reload', key: 'r', label: s.get('ui.menu.reload') }] : []),
      { id: 'new_world', key: 'n', label: s.get('ui.menu.new_world') },
      // `ui-screens/menus-and-world.md` § Tutorial: the host starts it through `open('tutorial')`.
      { id: 'tutorial', key: 't', label: s.get('ui.menu.tutorial') },
      cont,
      entry('load', 'l'),
      entry('legends', 'g'),
      entry('settings', 'o'),
      about.enabled === true ? about : { ...about, hidden: true },
      entry('intro', 'i'),
      // 24 § Playground: a site to try buildings and digging on, at once and for free.
      { id: 'playground', key: 'p', label: s.get('ui.menu.playground') },
    ];
  }

  draw(surface: Surface): void {
    this.last = surface;
    const cols = surface.cols;
    const title = this.strings.get('ui.menu.title');
    const subtitle = this.strings.get('ui.menu.subtitle');
    const top = Math.max(1, Math.floor(surface.rows / 2) - 8);
    const items = this.items();
    const at = Math.floor(cols / 2) - 10;
    // 24 § Graphical interface › Screens outside the fortress: the menu is a panel, its title on the
    // top edge and its entries rows inside; the cells are the glyph layout's (the edge cells are blank).
    surface.mark({ kind: 'panel', rect: menuPanel(surface, top, at, items, subtitle), title });
    label(surface, Math.floor((cols - Array.from(title).length) / 2), top, title, { fg: surface.theme.key });
    label(surface, Math.floor((cols - Array.from(subtitle).length) / 2), top + 1, subtitle, { fg: surface.theme.dim });
    menu(surface, at, top + 3, items, this.selected, (id) => this.choose(id));
    const notice = this.host.notice?.() ?? null;
    if (notice === null) return;
    const width = Math.min(NOTICE_COLS, cols - 4);
    let row = top + 3 + visibleItems(items).length + 3;
    for (const line of wrapHang(notice.text, width, 0)) {
      label(surface, Math.floor((cols - drawnCols(surface, line)) / 2), row, line, { fg: notice.bad ? surface.theme.alert : surface.theme.text });
      row += 1;
    }
  }

  choose(id: string): void {
    const item = this.items().find((i) => i.id === id);
    if (item === undefined || item.hidden === true || item.enabled === false) return;
    this.selected = id;
    if (id === 'new_world') this.host.newWorld();
    else if (id === 'continue') this.host.continueGame();
    else this.host.open(id);
  }

  key(press: KeyPress): boolean {
    const action = this.keymap.resolve('panel', press);
    if (action?.id === 'select') {
      this.selected = moveSelection(this.items(), this.selected, action.arg === '↑' ? -1 : 1);
      return true;
    }
    if (action?.id === 'activate') {
      this.choose(this.selected);
      return true;
    }
    if (action?.id === 'accelerator') {
      const item = this.items().find((i) => i.key === action.arg && i.hidden !== true);
      if (item === undefined) return false;
      this.choose(item.id);
      return true;
    }
    return false;
  }

  pointerDown(p: CellPointer): void {
    clickHit(this.last, p);
  }
}

/**
 * The main menu's panel: from its title's row to a row under its last entry, centred on the screen
 * and as wide as the subtitle or the widest entry (its `▶`, caption and detail) leaves a blank cell
 * inside its frame.
 */
function menuPanel(s: Surface, top: number, at: number, items: readonly MenuItem[], subtitle: string): Rect {
  const mid = Math.floor(s.cols / 2);
  const shown = visibleItems(items);
  const widest = Math.max(0, ...shown.map((item) => at + 2 + drawnCols(s, `[${item.key}] ${item.label}`) + (item.detail === undefined ? 0 : 3 + Array.from(item.detail).length)));
  const half = Math.max(Math.ceil(Array.from(subtitle).length / 2) + 2, mid - at + 3, widest - mid + 2);
  const col = Math.max(0, mid - half);
  return { col, row: top, cols: Math.min(s.cols - col, 2 * half), rows: shown.length + 5 };
}
