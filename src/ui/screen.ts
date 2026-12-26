/**
 * Screens.
 *
 * `02-systems/24-ui-and-input.md` § Concepts: "**Screen**: a full-window mode on a stack:
 * `main_menu`, `world_gen`, `world_map`, `embark`, `fortress`, …". A screen draws itself as text
 * cells into the frame's buffer and turns keys and mouse gestures into actions; everything it
 * cannot do itself (generate a world, build the local map, change screens) it asks of the app
 * through the {@link ScreenHost} it is given, because `ui/` may not import `app/` (tooling.md
 * § ESLint boundaries).
 */

import type { KeyPress, Modifiers } from '@platform/input';
import type { KeyContext } from './keymap';
import type { Surface } from './surface';

export type ScreenId =
  | 'intro'
  | 'main_menu'
  | 'world_gen'
  | 'world_map'
  | 'embark'
  | 'fortress'
  | 'legend'
  | 'game_menu'
  | 'settings'
  | 'load'
  | 'trade_session'
  | 'labor_manager'
  | 'far_map'
  | 'send_sortie'
  | 'tale'
  | 'muster'
  | 'confirm'
  | 'text_input'
  | 'playground';

/** A mouse gesture in cell coordinates (`algorithms/compositor.md` § Mouse mapping). */
export interface CellPointer extends Modifiers {
  readonly col: number;
  readonly row: number;
  /** 0 left, 1 middle, 2 right. */
  readonly button: number;
  /** The press's click count; 2 is the § Mouse table's double-click. 1 when omitted. */
  readonly clicks?: number;
  /** The pointer's pixel, canvas device px, where the app knows it: graphics mode picks by it. */
  readonly px?: number | undefined;
  readonly py?: number | undefined;
  /** `Space` is held (the platform's `PointerAction.space`): a left press is the pan's, as a middle one. */
  readonly space?: boolean;
}

export interface CellWheel extends Modifiers {
  readonly col: number;
  readonly row: number;
  /** Positive: wheel down. */
  readonly dy: number;
  /** The pointer's pixel, canvas device px, where the app knows it: graphics mode zooms at it. */
  readonly px?: number | undefined;
  readonly py?: number | undefined;
}

export interface Screen {
  readonly id: ScreenId;
  /** Draw into the frame's buffer; widgets record their clickable regions on the surface. */
  draw(surface: Surface): void;
  /** Returns whether the key was consumed. */
  key(press: KeyPress): boolean;
  /** A key's release, where the platform reports it (`KeyPress.releases`). */
  keyUp?(press: KeyPress): void;
  /**
   * The key contexts whose keys this screen's code reads as their defaults: the app passes each
   * press through `Keymap.translate` with them before {@link key} (`ui-keymap-and-screens.md` § Keymap).
   */
  translatedKeys?(): readonly KeyContext[];
  /** The contexts in which its captions' `[k]` keys are named as they are bound now; absent: drawn as written. */
  captionKeys?(): readonly KeyContext[];
  pointerDown?(p: CellPointer): void;
  pointerMove?(p: CellPointer): void;
  pointerUp?(p: CellPointer): void;
  wheel?(w: CellWheel): void;
  /**
   * Work is going on behind the screen that wants the processor, and nothing on it moves by itself: it is drawn again
   * `CALM_FRAME_MS` after the last time, and at once when something was pressed or has come in.
   */
  calm?(): boolean;
}

/** Click the widget under a pointer-down, from the regions the last frame recorded. */
export function clickHit(surface: Surface | null, p: CellPointer): boolean {
  if (surface === null || p.button !== 0) return false;
  const hit = surface.hitAt(p.col, p.row);
  if (hit === null) return false;
  hit.action();
  return true;
}
