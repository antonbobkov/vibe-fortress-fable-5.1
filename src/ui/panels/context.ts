/**
 * What the fortress panels of T-M2-09 reach: the readers, the content, the strings, and the
 * command and view actions of the fortress screen (24 § Panels: "panels handle actions and submit
 * commands").
 */

import type { Command } from '@core/commands';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { KeyPress } from '@platform/input';
import { acceleratorOf } from '../keymap';
import type { Strings } from '../strings';

export interface PanelContext {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
  submit(command: Command): void;
  /** Centre the view on a tile and mark it ("Clicking a location reference … centers the map"); `exact`, for a `center` key: in the very middle, near the map's edge too. */
  focusOn(tile: TileIndex, exact?: boolean): void;
  /** Centre the view on a tile and open Look's tile list there (24 § Inspection). */
  look(tile: TileIndex): void;
  /** Open another panel. */
  openPanel(id: string): void;
  /** Build with the piece in stock that the Thane's wish waits for (Units' `[p]`). */
  placeWish?(): void;
  /** Order what the Thane's wish asks for from the best craftsman (Units' `[o]`). */
  orderWish?(): void;
  /** Inspect a creature: centre on it once and open its view in Look (24 § Inspection). Absent outside the fortress screen. */
  inspect?(id: EntityId): void;
  /** Open an item's view in Look, centred on its place. Absent outside the fortress screen. */
  inspectItem?(id: EntityId): void;
  /** Whether the pointer's `Shift` was down for the click being handled. */
  shiftClick(): boolean;
  /** A message on the status row: why an action did nothing (D-U4), or what it did; `alert` draws it in the alert colour. Absent outside the fortress screen. */
  notice?(text: string, alert?: boolean): void;
  /** Whether time stands still (speed 0). Absent outside the fortress screen. */
  paused?(): boolean;
  /**
   * A key that changes whenever the world may have: a tick ran, or a command was applied. A panel
   * keeps what it worked out from the world (an order's status and its counts) while the key holds,
   * so a paused frame counts nothing again (24 § Panels). Absent, nothing is kept.
   */
  worldStamp?(): string;
  /** Since when each job has had no way to it, by job id (24 § Hints, `hint_no_path`); null before the first check. Absent outside the fortress screen. */
  noPathClock?(): ReadonlyMap<number, number> | null;
  /** Which wording of a line was told last, by the line's key (24 § Announcements and the log, More than one voice). Absent outside the fortress screen. */
  lastSaid?(line: string): string | undefined;
  /** An interactive pick prompt replaces an earlier status notice. */
  clearNotice?(): void;
  /** The letters the open panel's accelerators keep on `Shift` (`[S-d]` dump, D-253), by their default keys. None when absent. */
  readonly shiftLetters?: ReadonlySet<string>;
  /**
   * Ask through the confirmation dialog (24 § Confirmations) and run on Yes. Absent on a bare host
   * (a test without dialogs), where {@link confirmThen} runs at once.
   */
  confirm?(id: string, params: Readonly<Record<string, string | number>>, run: () => void): void;
  /** Open the labor manager, with these dwarves marked or the cursor on one (U-06). Absent outside the app. */
  laborManager?(open: { readonly marked?: readonly EntityId[]; readonly focus?: EntityId | undefined }): void;
  /** Open the send screen for a far place, with scouts chosen when `scouts`. Absent while no party can go: outside the app, a final save. */
  sendSortie?(place: string, scouts: boolean): void;
  /** Open Add order on a recipe, for so many batches and of one material (`''`: any). Absent outside the fortress screen. */
  orderMore?(recipeId: string, quantity: number, material: string): void;
  /** The question to a party that waits for somebody (27 § The muster). */
  openMuster?(): void;
  /** Open the tale of a raid that is over (`ui-screens/menus-and-world.md` § A tale). Absent outside the app. */
  openTale?(sortieId: number): void;
  /** What the hall's site lacks (02 § What a site has and lacks): material ids, classes and words. */
  siteLacks?(): readonly string[];
  /** Open the far map on a place (`''`: the nearest). Absent outside the app. */
  farMap?(place: string): void;
  /** Ask for a line of text (the `text_input` dialog): a rename (U-06). Absent outside the app. */
  prompt?(spec: { readonly title: string; readonly value: string; readonly maxLength: number }, answer: (text: string | null) => void): void;
  /** In a playground (24 § Playground): what its build tool offers. Absent in a game. */
  readonly playground?: PlaygroundView;
  /**
   * Press one of the open panel's own keys, written as its default (`Enter`, `x`, `p` with `shift`):
   * what a click on the key's caption does (`panels.md`: every action row is clickable). Absent
   * outside the fortress screen.
   */
  ownKey?(key: string, shift?: boolean): void;
}

/** What {@link whileWorldStands} worked out for a game's readers, while its world's stamp holds. */
const workedOut = new WeakMap<ReaderSet, { readonly stamp: string; readonly found: Map<string, unknown> }>();

/**
 * What `make` finds in the world, worked out once while the world stands ({@link PanelContext.worldStamp})
 * for each `key`: a list draws dozens of rows a frame, and each row would ask the same thing of the whole
 * hall again. `key` names all that the answer depends on beside the world. Without a stamp nothing is kept.
 */
export function whileWorldStands<T>(ctx: Pick<PanelContext, 'readers' | 'worldStamp'>, key: string, make: () => T): T {
  const stamp = ctx.worldStamp?.() ?? '';
  if (stamp === '') return make();
  let kept = workedOut.get(ctx.readers);
  if (kept === undefined || kept.stamp !== stamp) workedOut.set(ctx.readers, kept = { stamp, found: new Map() });
  if (kept.found.has(key)) return kept.found.get(key) as T;
  const value = make();
  kept.found.set(key, value);
  return value;
}

/** A caption piece that presses the open panel's key `key` ({@link PanelContext.ownKey}); `null` where the host has none. */
export function ownKeyRun(ctx: PanelContext, key: string, shift = false): (() => void) | null {
  return ctx.ownKey === undefined ? null : () => ctx.ownKey?.(key, shift);
}

/** What a playground tells the panels: the materials a building may be placed in, by registry index. */
export interface PlaygroundView {
  readonly materials: readonly number[];
}

/** A destructive action: ask first where the host can ask (D-U2), otherwise do it as asked. */
export function confirmThen(ctx: PanelContext, id: string, params: Readonly<Record<string, string | number>>, run: () => void): void {
  if (ctx.confirm === undefined) run();
  else ctx.confirm(id, params, run);
}

/** The accelerator a press means in a panel: see {@link acceleratorOf}. */
export function accel(ctx: PanelContext, press: KeyPress): string {
  return acceleratorOf(press, ctx.shiftLetters);
}

export function items(ctx: PanelContext): ItemsReader | null {
  return ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13') : null;
}

export function buildings(ctx: PanelContext): BuildingsReader | null {
  return ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14') : null;
}

/** "Numbers are shown with units; … marks as `1,250 ☼`." */
export function marks(n: number): string {
  return `${markFigure(n)} ☼`;
}

/** A sum of marks without its sign, for a template that places the sign itself: `4,100`. */
export function markFigure(n: number): string {
  return figure(n);
}

/** A count as the panels write it (24 § Input model): whole, a comma between each three figures (`8,648`). */
export function figure(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function tileXyz(ctx: PanelContext, i: TileIndex): { x: number; y: number; z: number } {
  const map = ctx.readers.map;
  return { x: i % map.w, y: Math.floor(i / map.w) % map.h, z: Math.floor(i / (map.w * map.h)) };
}
