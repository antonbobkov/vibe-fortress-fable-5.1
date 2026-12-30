/**
 * UI marks: what a widget is, recorded beside the cells it writes.
 *
 * `01-architecture/graphical-mode.md` § `UiMark`; `02-systems/24-ui-and-input.md` § Graphical
 * interface › Marks. A widget writes its cells as it always has and records one mark per thing it
 * draws (a bar, a button, a row) over exactly those cells. The glyph renderer ignores the marks, so
 * the cells and every golden stay what they were; the graphical painter draws each mark's graphic in
 * its rectangle and the cells' text over it.
 */

import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { Rgb } from '@render/palette';
import type { PortraitLook } from './graphical/portraits';

/**
 * The display mode (23 § Graphical mode › The mode). Declared here until the mode setting's
 * `render/map-view.ts` exists; that task points this at its own declaration.
 */
export type DisplayMode = 'glyphs' | 'graphics';

/**
 * A sprite of the atlas (`render/sprites/keys.ts`): `'item:short_sword'`, `'creature:wolf'`.
 * Declared here until the atlas core exists; that task points this at its own declaration.
 */
export type SpriteKey = string;

/** A bar's fill: a plain value, good, bad, a need's colour by its level, a skill's progress. */
export type BarTone = 'value' | 'good' | 'bad' | 'need' | 'skill';

/** A button as drawn: plain, hot (focused, drawn inverted), or disabled (dim, does nothing). */
export type ButtonState = 'normal' | 'hot' | 'disabled';

/** A body part as a body outline tones it: its hit points of its most, or destroyed. */
export interface BodyPartHealth {
  readonly hp: number;
  readonly max: number;
  readonly destroyed: boolean;
}

/** A notification card's tone by the kind of its line. */
export type CardTone = 'note' | 'alert' | 'danger' | 'mood' | 'trade';

/** How a toggle is drawn besides a one-cell box's socket: a slide switch, or a lamp filling its cells. */
export type ToggleLook = 'switch' | 'lamp';

export type UiMark =
  /** A panel box: the sidebar, a modal box; `title` is the title it shows. */
  | { readonly kind: 'panel'; readonly rect: Rect; readonly title?: string }
  /** A rule or a frame line (a separator). */
  | { readonly kind: 'frame'; readonly rect: Rect }
  /**
   * A meter: `value` of `max`; it stands for its `▓░` cells. With `pips` it is a row of that many
   * pips, each `max / pips` of the value: those it holds whole lit, the next lit as far as the
   * value goes into it (a skill's levels, and its progress to the next one).
   */
  | { readonly kind: 'bar'; readonly rect: Rect; readonly value: number; readonly max: number; readonly tone: BarTone; readonly pips?: number }
  /** A button; `key` is its accelerator as written (the key cap is a mark of its own). */
  | { readonly kind: 'button'; readonly rect: Rect; readonly key?: string; readonly state: ButtonState }
  | { readonly kind: 'tab'; readonly rect: Rect; readonly active: boolean; readonly icon?: SpriteKey }
  /** One drawn row of a list, table, tree or menu: the selection, and a multi-selection's mark. */
  | { readonly kind: 'row'; readonly rect: Rect; readonly selected: boolean; readonly marked: boolean }
  /** The cells of one `[k]` key as drawn, brackets included. */
  | { readonly kind: 'keycap'; readonly rect: Rect }
  /**
   * A sprite in its cells; `anim` the animation to show (else its `idle`, or its first). `over`: more
   * sprites laid on its frame, anchor to anchor, each tinted by its own colour, before the whole is
   * fitted to the cells (the Legend's flowers: their specks on the grass tile). `faded`: see-through,
   * the picture of a row that is not chosen (the embark screen's skills and supplies).
   */
  | { readonly kind: 'icon'; readonly rect: Rect; readonly sprite: SpriteKey; readonly anim?: string; readonly over?: readonly IconLayer[]; readonly faded?: boolean }
  /** A creature's portrait (`graphical/portraits.ts`): who it is and what it looks like. */
  | { readonly kind: 'portrait'; readonly rect: Rect; readonly creature: EntityId; readonly name: string; readonly look: PortraitLook }
  /**
   * One row of a creature's body outline: the figure of its body plan (`plan`, a body plan's id)
   * over `of` rows, of which this mark is row `at`, each of the plan's six slots toned by its part's
   * hit points (null for a slot the plan has no part for). A figure is marked row by row, so a
   * scrolled view draws only its rows in view.
   */
  | { readonly kind: 'body'; readonly rect: Rect; readonly plan: string; readonly parts: readonly (BodyPartHealth | null)[]; readonly at: number; readonly of: number }
  /**
   * A check box's `[■]` cells (not its caption). `look`: none for a one-cell box's square socket (a
   * wider box with none is a switch); `switch` a slide switch two cells wide at the rect's left, the
   * rest of its cells blank; `lamp` a lamp filling the rect in its first cell's colour. `part`: a
   * switch for a group some of whose members are on (a stockpile category's `[▪]`), its knob mid-way.
   */
  | { readonly kind: 'toggle'; readonly rect: Rect; readonly on: boolean; readonly look?: ToggleLook; readonly part?: boolean }
  /**
   * A list's scrollbar track: `at` is the first row in view and `of` the rows in all; the window is
   * the track's height, so the thumb stands for rows `at` to `at + rect.rows - 1` of `of`.
   */
  | { readonly kind: 'scrollbar'; readonly rect: Rect; readonly at: number; readonly of: number }
  | { readonly kind: 'card'; readonly rect: Rect; readonly tone: CardTone }
  /**
   * A text field's `[ value___ ]` cells, brackets included: whether it has the focus, and how many
   * `_` cells fill its end after the value (the caret, an inverted cell, stays a cell of its own).
   */
  | { readonly kind: 'field'; readonly rect: Rect; readonly focused: boolean; readonly fill: number }
  /**
   * A see-through wash over the map's pixels in a card's tone, strongest at the rect's edges and gone
   * `depth` cells in (the alert moment's red edge). It is drawn on the map's picture before any cell,
   * so whatever the interface draws over the map covers it.
   */
  | { readonly kind: 'vignette'; readonly rect: Rect; readonly tone: CardTone; readonly depth: number }
  /**
   * A box drawn over what the screen drew before it (a dropdown's open list, a tooltip): the marks
   * recorded before it do not show in its cells, which are drawn from their background up again.
   */
  | { readonly kind: 'cover'; readonly rect: Rect }
  /**
   * A tooltip box (24 § Input model): a `cover` drawn as a small framed panel, its edge lantern and a
   * shadow under its right and bottom sides; graphics mode writes its words with no brackets.
   */
  | { readonly kind: 'tooltip'; readonly rect: Rect }
  /** Throwaway (T-1884). */
  | { readonly kind: 'leader'; readonly rect: Rect; readonly to: { readonly x: number; readonly y: number } }
  | { readonly kind: 'smalltext'; readonly rect: Rect; readonly x: number; readonly y: number; readonly lines: readonly string[]; readonly alpha: number };

/** A sprite laid over an icon's own (`UiMark` icon's `over`), in its own colour. */
export interface IconLayer {
  readonly sprite: SpriteKey;
  readonly anim?: string;
  /** The frame of its animation (a variant), else its first. */
  readonly frame?: number;
  readonly tint: Rgb;
}

/** Where the pointer is over the cells, and whether its primary button is held: what is lit and what is sunk. */
export interface UiPointer {
  readonly col: number;
  readonly row: number;
  readonly down: boolean;
}

export type UiMarkKind = UiMark['kind'];
