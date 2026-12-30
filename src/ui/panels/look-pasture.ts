/**
 * A tame grazer's view in Look offers its pasture (08 § Player-facing behavior: "clicking an animal and
 * choosing "Pasture""; 24 § Inspection): the foot's `[p] pasture` row names the pasture it is on, and
 * `[p]` or that row opens a picker of every pasture with what its grass will feed once the animal is
 * on it ("Feeds 0 of 6 grazers", in the alert colour when it is too small) and "Off pasture". Choosing
 * one sends `AssignPasture` and says on the status row what it did. The Animals panel's `[p]` opens the
 * same picker for a row's animals, every animal of the row together (T-1345). Presentation state, not saved.
 */

import { C } from '@core/components';
import type { Command } from '@core/commands';
import type { ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { KeyPress } from '@platform/input';
import type { AnimalsReader } from '@systems/animals';
import type { BuildingsReader } from '@systems/buildings';
import { hasOwnName } from '../creature-name';
import { zoneName, zonesByNumber } from '../messages';
import type { PastureFeed } from '../pasture';
import { feedsText, overGrazed, pastureFeed } from '../pasture';
import type { Surface } from '../surface';
import { button, CursorHold, label, type ListState } from '../widgets';
import { assignPasture, groupWords } from './animals';
import { confirmThen, type PanelContext } from './context';

/** Whether a creature is a tame grazer of the fortress, the one kind `AssignPasture` takes (08 § Pastures and feeding). */
export function pastureGrazer(readers: ReaderSet, id: EntityId): boolean {
  if (id === 0 || !readers.has('08') || !readers.entities.alive(id)) return false;
  const animals = readers.of<AnimalsReader>('08');
  if (!readers.entities.has(id, C.Tame) || !animals.tameList().includes(id)) return false;
  return animals.def(readers.entities.get(id, C.Creature)?.species ?? 0)?.diet === 'grazer';
}

/** One choice of the picker: a pasture with its verdict, or off pasture (`zoneId` 0, no verdict). */
export interface PastureOption {
  readonly zoneId: EntityId;
  readonly name: string;
  readonly verdict: string;
  /** The pasture would hold more grazers than its grass feeds. */
  readonly over: boolean;
}

/** "Off pasture", then every pasture by its number with what it feeds with `ids` on it. */
export function pastureOptions(ctx: PanelContext, ids: readonly EntityId[]): PastureOption[] {
  const out: PastureOption[] = [{ zoneId: 0, name: ctx.strings.get('ui.look.pasture.off'), verdict: '', over: false }];
  if (!ctx.readers.has('14')) return out;
  const b = ctx.readers.of<BuildingsReader>('14');
  for (const zoneId of zonesByNumber(b, b.zonesOfType('pasture'))) {
    const feed = pastureFeed(ctx.readers, zoneId, ids);
    if (feed === null) continue;
    out.push({ zoneId, name: zoneName(ctx, zoneId), verdict: feedsText(ctx.strings, feed), over: overGrazed(feed) });
  }
  return out;
}

/** The foot's row of a tame grazer's view: "[p] pasture: Pasture #1", "[p] pasture: none". */
export function pastureFootText(ctx: PanelContext, id: EntityId): string {
  const zoneId = ctx.readers.of<AnimalsReader>('08').pastureOf(id);
  return ctx.strings.get('ui.look.pasture.keys', { pasture: zoneId === 0 ? ctx.strings.get('ui.look.pasture.none') : zoneName(ctx, zoneId) });
}

/**
 * The pasture picker: closed, or open for a tame grazer's view (one animal) or an Animals panel row (its
 * animals) with a choice selected.
 */
export class PastureChoice {
  /** The animals it is open for; none while it is closed. */
  ids: readonly EntityId[] = [];
  /** How the prompt names them ("2 cows"); '' names the one animal as its view does ("the cow"). */
  words = '';
  /** The choice the cursor is on: it stays on its pasture while others are made or taken away. */
  private readonly list: ListState = { selected: 0, scroll: 0 };
  private readonly hold = new CursorHold<EntityId>();

  get selected(): number { return this.list.selected; }

  /** The (first) animal it is open for; 0 while it is closed. */
  get animalId(): EntityId { return this.ids[0] ?? 0; }

  /** Open for `id` with its pasture now selected. */
  open(ctx: PanelContext, id: EntityId): void {
    this.openFor(ctx, [id]);
  }

  /** Open for the animals `ids`, named `words` in the prompt, with the first one's pasture selected. */
  openFor(ctx: PanelContext, ids: readonly EntityId[], words = ''): void {
    this.ids = [...ids];
    this.words = words;
    const now = ctx.readers.of<AnimalsReader>('08').pastureOf(this.animalId);
    this.hold.release();
    this.list.selected = Math.max(0, pastureOptions(ctx, this.ids).findIndex((o) => o.zoneId === now));
    this.options(ctx);
  }

  /**
   * The choices as they are now, for the animals that can still take one: time runs on while the picker is open, so one that
   * has died, was sold or went wild is left out, and with none left the picker closes.
   */
  options(ctx: PanelContext): PastureOption[] {
    const ids = this.ids.filter((id) => pastureGrazer(ctx.readers, id));
    if (ids.length === 0) { this.close(); return []; }
    if (ids.length !== this.ids.length) {
      this.ids = ids;
      if (this.words !== '') this.words = groupWords(ctx, ctx.readers.of<AnimalsReader>('08'), ids);
    }
    const options = pastureOptions(ctx, ids);
    this.hold.follow(this.list, options.map((o) => o.zoneId));
    this.list.selected = Math.min(this.list.selected, options.length - 1);
    return options;
  }

  close(): void {
    this.ids = [];
    this.words = '';
  }

  /** Whether it is open for the creature `id`, still a tame grazer; a picker left open for another is closed. */
  showing(readers: ReaderSet, id: EntityId): boolean {
    if (this.animalId === 0) return false;
    if (this.animalId !== id || !pastureGrazer(readers, id)) this.close();
    return this.animalId !== 0;
  }

  /** The choice made: `AssignPasture`, with its status line, and the picker closed. */
  choose(ctx: PanelContext, index?: number): Command[] {
    const options = this.options(ctx);
    const option = options[index ?? this.selected];
    const ids = this.ids;
    this.close();
    return option === undefined ? [] : assignPasture(ctx, ids, option.zoneId);
  }

  /**
   * The picker's keys, as the Animals panel's training choice takes them: `↑` `↓` move, `Enter`
   * chooses, `Backspace` or `Esc` closes it. Others are left to the screen.
   */
  key(ctx: PanelContext, press: KeyPress, submit: (cmds: readonly Command[]) => void): boolean {
    const k = press.key;
    const n = this.options(ctx).length;
    if (n === 0) return false;
    if (k === 'ArrowUp' || k === '↑' || k === 'ArrowDown' || k === '↓') {
      const step = k === 'ArrowUp' || k === '↑' ? -1 : 1;
      this.list.selected = (this.selected + step + n) % n;
      return true;
    }
    if (k === 'Enter') { submit(this.choose(ctx)); return true; }
    if (k === 'Backspace' || k === 'Esc' || k === 'Escape') { this.close(); return true; }
    return false;
  }
}

/**
 * The picker in `rect`, in place of the view's sections: "Pasture for the cow:", "Off pasture", each
 * pasture with its verdict at the right (in the alert colour when it is too small, dim otherwise),
 * then `[Enter] choose  [Esc] cancel`. A click on a row chooses it, through `choose` (by default the picker's own).
 */
export function drawPastureChoice(s: Surface, rect: Rect, ctx: PanelContext, choice: PastureChoice, submit: (cmds: readonly Command[]) => void,
  choose: (index: number) => Command[] = (index) => choice.choose(ctx, index)): void {
  const t = s.theme;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const bottom = rect.row + rect.rows;
  let row = rect.row;
  const options = choice.options(ctx);
  if (row >= bottom || options.length === 0) return;
  const id = choice.animalId;
  const creature = ctx.readers.entities.get(id, C.Creature);
  const species = ctx.readers.of<AnimalsReader>('08').def(creature?.species ?? 0)?.name ?? '';
  const animal = choice.words !== '' ? choice.words
    : !hasOwnName(ctx.registry, creature) || creature === undefined ? ctx.strings.get('ui.look.pasture.the_species', { species }) : creature.name;
  label(s, col, row, ctx.strings.get('ui.look.pasture.prompt', { animal }), { fg: t.key, width });
  row += 1;
  // Rows past the space left keep the keys' row in view; the selection is always among those shown.
  const room = Math.max(1, bottom - row - 1);
  const first = Math.max(0, Math.min(choice.selected - room + 1, options.length - room));
  for (let k = first; k < options.length && row < bottom - 1; k += 1) {
    const option = options[k] as PastureOption;
    const selected = k === choice.selected;
    const cells = { col, row, cols: width, rows: 1 };
    const verdict = Array.from(option.verdict).length;
    const nameWidth = verdict === 0 ? width : Math.max(4, width - verdict - 1);
    label(s, col, row, `${selected ? '▶ ' : '  '}${option.name}`, { fg: selected ? t.value : t.text, width: nameWidth, keys: false });
    if (verdict > 0) label(s, col + width - verdict, row, option.verdict, { fg: option.over ? t.alert : t.dim, width: verdict, keys: false });
    if (selected) s.invert(cells);
    s.hit(cells, () => submit(choose(k)));
    row += 1;
  }
  if (row >= bottom) return;
  const n = button(s, col, row, 'Enter', ctx.strings.get('ui.look.pasture.choose'), () => submit(choose(choice.selected)));
  button(s, col + n + 2, row, 'Esc', ctx.strings.get('ui.text_input.cancel'), () => choice.close());
}

/** Every tame grazer of the fortress that is not on pasture `zoneId`: what `[m]` on the pasture moves (T-1345). */
export function grazersElsewhere(ctx: PanelContext, zoneId: EntityId): EntityId[] {
  if (!ctx.readers.has('08')) return [];
  const animals = ctx.readers.of<AnimalsReader>('08');
  return animals.tameList().filter((id) => animals.pastureOf(id) !== zoneId && pastureGrazer(ctx.readers, id));
}

/** What pasture `zoneId` feeds with every tame grazer on it, as `[m]` would leave it; null with none to move. */
export function moveAllFeed(ctx: PanelContext, zoneId: EntityId): PastureFeed | null {
  const ids = grazersElsewhere(ctx, zoneId);
  return ids.length === 0 ? null : pastureFeed(ctx.readers, zoneId, ids);
}

/**
 * `[m]` on a pasture's settings: every tame grazer of the fortress to it, after asking when its grass
 * would feed fewer than it holds (`c_move_all_grazers`). The status row says what it did: "9 grazers to
 * Pasture #2.", in the alert colour "9 grazers to Pasture #2: it feeds 4 of 9 grazers.".
 */
export function moveAllGrazers(ctx: PanelContext, zoneId: EntityId): void {
  const ids = grazersElsewhere(ctx, zoneId);
  const feed = ids.length === 0 ? null : pastureFeed(ctx.readers, zoneId, ids);
  const pasture = zoneName(ctx, zoneId);
  if (feed === null) { ctx.notice?.(ctx.strings.get('ui.zone.pasture.all_here', { pasture })); return; }
  const over = overGrazed(feed);
  const run = (): void => {
    ctx.notice?.(over ? ctx.strings.get('ui.zone.pasture.moved_all_over', { n: ids.length, pasture, fed: feed.supported, all: feed.grazers })
      : ctx.strings.get('ui.zone.pasture.moved_all', { n: ids.length, pasture }), over);
    for (const animalId of ids) ctx.submit({ type: 'AssignPasture', animalId, zoneId });
  };
  if (over) confirmThen(ctx, 'c_move_all_grazers', { n: feed.grazers, pasture, fed: feed.supported }, run);
  else run();
}
