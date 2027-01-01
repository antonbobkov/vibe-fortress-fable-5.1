/**
 * The Animals panel's `[a]` (`ui-screens/panels.md` § Animals, *Who it goes with*): a list of the hall's dwarves to
 * give an animal to, "Nobody" first, then for a war dog the soldiers, and who has an animal already at the right.
 */

import { C } from '@core/components';
import type { Command } from '@core/commands';
import type { EntityId } from '@core/types';
import type { KeyPress } from '@platform/input';
import type { Rect } from '@render/cellbuffer';
import type { AnimalsReader } from '@systems/animals';
import type { CombatReader } from '@systems/combat';
import type { Surface } from '../surface';
import { button, CursorHold, label, type ListState } from '../widgets';
import type { PanelContext } from './context';
import { dwarvesOf, nameOf } from './units';

interface OwnerOption {
  /** 0: nobody. */
  readonly dwarfId: EntityId;
  readonly name: string;
  /** "soldier", and the animals the dwarf has: "soldier · dog". */
  readonly note: string;
}

/** Who an animal can be given to, in the list's order. */
export function ownerOptions(ctx: PanelContext, animalId: EntityId): OwnerOption[] {
  const combat = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16') : null;
  const animals = ctx.readers.of<AnimalsReader>('08');
  const has = new Map<EntityId, string[]>();
  for (const id of animals.tameList()) {
    const owner = ctx.readers.entities.get(id, C.Tame)?.assignedTo ?? 0;
    if (owner === 0 || id === animalId) continue;
    has.set(owner, [...(has.get(owner) ?? []), animals.def(ctx.readers.entities.get(id, C.Creature)?.species ?? 0)?.name ?? '']);
  }
  const fights = (id: EntityId): boolean => combat?.squadOf(id) !== undefined;
  const option = (dwarfId: EntityId): OwnerOption => ({
    dwarfId, name: nameOf(ctx, dwarfId),
    note: [...(fights(dwarfId) ? [ctx.strings.get('ui.animals.owner.soldier')] : []), ...(has.get(dwarfId) ?? [])].join(' · '),
  });
  const dwarves = dwarvesOf(ctx);
  // A war dog is for a soldier: those of the squads come before every farmer and child of the hall.
  const war = ctx.readers.entities.get(animalId, C.Tame)?.trained === 'war';
  const order = war ? [...dwarves.filter(fights), ...dwarves.filter((id) => !fights(id))] : dwarves;
  return [{ dwarfId: 0, name: ctx.strings.get('ui.animals.owner.nobody'), note: '' }, ...order.map(option)];
}

/** The list: closed, or open for one animal with a dwarf chosen. */
export class OwnerChoice {
  animalId: EntityId = 0;
  private readonly list: ListState = { selected: 0, scroll: 0 };
  /** The cursor stays on its dwarf while others come or die. */
  private readonly hold = new CursorHold<EntityId>();

  get selected(): number { return this.list.selected; }

  /** Open for an animal, on the dwarf that has it. */
  open(ctx: PanelContext, animalId: EntityId): void {
    const tame = ctx.readers.entities.get(animalId, C.Tame);
    if (tame === undefined) return;
    this.animalId = animalId;
    this.hold.release();
    this.list.selected = Math.max(0, ownerOptions(ctx, animalId).findIndex((o) => o.dwarfId === tame.assignedTo));
    this.options(ctx);
  }

  close(): void { this.animalId = 0; }

  /** The choices as they are now; the list closes when the animal is gone. */
  options(ctx: PanelContext): OwnerOption[] {
    if (this.animalId !== 0 && ctx.readers.entities.get(this.animalId, C.Tame) === undefined) this.close();
    if (this.animalId === 0) return [];
    const options = ownerOptions(ctx, this.animalId);
    this.hold.follow(this.list, options.map((o) => o.dwarfId));
    this.list.selected = Math.min(this.list.selected, options.length - 1);
    return options;
  }

  /** The choice made: `AssignAnimal`, and the list closed. */
  choose(ctx: PanelContext, index = this.selected): Command | null {
    const option = this.options(ctx)[index];
    const { animalId } = this;
    this.close();
    return option === undefined ? null : { type: 'AssignAnimal', animalId, dwarfId: option.dwarfId };
  }

  /** `↑` `↓` move, `PageUp` `PageDown` by ten, `Enter` chooses, `Backspace` or `Esc` closes; others are left to the screen. */
  key(ctx: PanelContext, press: KeyPress, submit: (cmd: Command | null) => void): boolean {
    const n = this.options(ctx).length;
    if (n === 0) return false;
    const k = press.key;
    if (k === 'ArrowUp' || k === '↑' || k === 'ArrowDown' || k === '↓') {
      this.list.selected = (this.selected + (k === 'ArrowUp' || k === '↑' ? -1 : 1) + n) % n;
      return true;
    }
    if (k === 'PageUp' || k === 'PageDown') { this.list.selected = Math.max(0, Math.min(n - 1, this.selected + (k === 'PageUp' ? -10 : 10))); return true; }
    if (k === 'Enter') { submit(this.choose(ctx)); return true; }
    if (k === 'Backspace' || k === 'Esc' || k === 'Escape') { this.close(); return true; }
    return false;
  }
}

/** The list in `rect`, in place of the panel's actions: its prompt, the dwarves, `[Enter] choose  [Esc] cancel`. */
export function drawOwnerChoice(s: Surface, rect: Rect, ctx: PanelContext, choice: OwnerChoice, animal: string, submit: (cmd: Command | null) => void): void {
  const t = s.theme;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const options = choice.options(ctx);
  if (options.length === 0 || rect.rows < 3) return;
  label(s, col, rect.row, ctx.strings.get('ui.animals.owner.prompt', { animal }), { fg: t.key, width, keys: false });
  const room = rect.rows - 2;
  const first = Math.max(0, Math.min(choice.selected - Math.floor(room / 2), options.length - room));
  options.slice(first, first + room).forEach((option, k) => {
    const index = first + k;
    const selected = index === choice.selected;
    const cells = { col, row: rect.row + 1 + k, cols: width, rows: 1 };
    const note = Array.from(option.note).length;
    label(s, col, cells.row, `${selected ? '▶ ' : '  '}${option.name}`, { fg: selected ? t.value : t.text, width: note === 0 ? width : Math.max(8, width - note - 1), keys: false });
    if (note > 0) label(s, col + width - note, cells.row, option.note, { fg: t.dim, width: note, keys: false });
    if (selected) s.invert(cells);
    s.hit(cells, () => submit(choice.choose(ctx, index)));
  });
  const keys = rect.row + 1 + Math.min(room, options.length);
  const n = button(s, col, keys, 'Enter', ctx.strings.get('ui.look.pasture.choose'), () => submit(choice.choose(ctx)));
  button(s, col + n + 2, keys, 'Esc', ctx.strings.get('ui.text_input.cancel'), () => choice.close());
}
