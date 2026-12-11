/**
 * The playground's menu (`02-systems/24-ui-and-input.md` § Playground): the main menu's
 * `Playground` opens it, and it asks which site to start from. Drawn as the main menu is, a panel
 * of entries; arrow keys, the entries' letters, `Enter` and the mouse; `Esc` and `Back` return.
 */

import type { KeyPress } from '@platform/input';
import type { KeyContext, Keymap } from '../keymap';
import { clickHit, type CellPointer, type Screen } from '../screen';
import type { Strings } from '../strings';
import type { Surface } from '../surface';
import { label, menu, moveSelection, type MenuItem } from '../widgets';

export interface PlaygroundMenuHost {
  /** The sites a playground may start from, by id (`meadow`, `forest`, `rock`). */
  readonly terrains: readonly string[];
  start(terrain: string): void;
  back(): void;
}

export class PlaygroundMenuScreen implements Screen {
  readonly id = 'playground' as const;
  selected: string;
  private last: Surface | null = null;

  translatedKeys(): readonly KeyContext[] { return ['panel']; }
  captionKeys(): readonly KeyContext[] { return ['panel']; }

  constructor(
    private readonly host: PlaygroundMenuHost,
    private readonly keymap: Keymap,
    private readonly strings: Strings,
  ) {
    this.selected = host.terrains[0] ?? 'back';
  }

  items(): MenuItem[] {
    const s = this.strings;
    return [
      ...this.host.terrains.map((id): MenuItem => ({ id, key: id.charAt(0), label: s.get(`ui.playground.terrain.${id}`) })),
      { id: 'back', key: 'b', label: s.get('ui.playground.back') },
    ];
  }

  draw(surface: Surface): void {
    this.last = surface;
    const cols = surface.cols;
    const title = this.strings.get('ui.playground.title');
    const subtitle = this.strings.get('ui.playground.subtitle');
    const items = this.items();
    const top = Math.max(1, Math.floor(surface.rows / 2) - 6);
    const width = Math.min(cols, Math.max(Array.from(subtitle).length + 4, 30));
    const col = Math.max(0, Math.floor((cols - width) / 2));
    // As the main menu: a panel whose top edge is the title's row, round the subtitle and the entries.
    surface.mark({ kind: 'panel', rect: { col, row: top, cols: width, rows: items.length + 5 }, title });
    label(surface, Math.floor((cols - Array.from(title).length) / 2), top, title, { fg: surface.theme.key });
    label(surface, Math.floor((cols - Array.from(subtitle).length) / 2), top + 1, subtitle, { fg: surface.theme.dim });
    menu(surface, col + 3, top + 3, items, this.selected, (id) => this.choose(id));
  }

  choose(id: string): void {
    this.selected = id;
    if (id === 'back') this.host.back();
    else if (this.host.terrains.includes(id)) this.host.start(id);
  }

  key(press: KeyPress): boolean {
    if (press.key === 'Esc') {
      this.host.back();
      return true;
    }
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
      const item = this.items().find((i) => i.key === action.arg);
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
