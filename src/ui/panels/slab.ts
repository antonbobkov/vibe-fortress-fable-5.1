/**
 * A memorial slab's name as the panels show and choose it (14 § Burial, A name on a slab; 24 § Inspection,
 * A slab's name): the dead a slab can name, what a slab's own page says, and `NameSlab` from its page or
 * from the view of one that lies in stock. Presentation only.
 */
import { dayOfSeasonOf, SEASON_NAMES, seasonOf } from '@core/calendar';
import { C } from '@core/components';
import type { Command } from '@core/commands';
import type { EntityId } from '@core/types';
import type { KeyPress } from '@platform/input';
import type { BuildingsReader, MemorialDead } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { JobsReader } from '@systems/jobs';
import { jobWaitText } from '../job-wait';
import { CursorHold } from '../widgets';
import { buildings, type PanelContext } from './context';

/** The item a slab is, and the recipe that makes it. */
export const SLAB_ITEM = 'memorial_slab';
export const SLAB_RECIPE = 'make_memorial_slab';

type SlabContext = Pick<PanelContext, 'readers' | 'registry' | 'strings'>;

/** The dead dwarves who linger (10 § The lingering). */
function lingering(ctx: SlabContext): Set<EntityId> {
  if (!ctx.readers.has('10')) return new Set();
  return new Set(ctx.readers.of<DwarvesReader>('10').lingerers().map((id) => ctx.readers.entities.get(id, C.Lingering)?.dwarfId ?? 0));
}

/** The dead a slab can name and none is to name yet: those who linger first, then in the order they came. */
export function slabChoices(ctx: SlabContext): MemorialDead[] {
  const free = buildings(ctx as PanelContext)?.memorialDead().filter((d) => d.taken === null) ?? [];
  if (free.length < 2) return free;
  const here = lingering(ctx);
  return [...free.filter((d) => here.has(d.id)), ...free.filter((d) => !here.has(d.id))];
}

/** A choice as its row names it: "Gloin Runepick (has not left)". */
export function slabChoiceText(ctx: SlabContext, dead: Pick<MemorialDead, 'id' | 'name'>): string {
  return lingering(ctx).has(dead.id) ? ctx.strings.get('ui.slab.choice_lingers', { name: dead.name }) : dead.name;
}

/** Why a slab has nobody to name: every dead dwarf who could be is to have one already, or there is none. */
function nobodyText(ctx: SlabContext): string {
  const taken = buildings(ctx as PanelContext)?.memorialDead() ?? [];
  const first = taken[0];
  // 14 § Burial: a body out of reach can be named once it has lain long enough.
  const soon = buildings(ctx as PanelContext)?.memorialSoon()[0];
  if (soon !== undefined) {
    const date = ctx.strings.get('ui.log.date', { season: ctx.strings.get(`ui.season.${SEASON_NAMES[seasonOf(soon.from)] ?? 'spring'}`), day: dayOfSeasonOf(soon.from) });
    return ctx.strings.get('ui.slab.soon', { name: soon.name, date });
  }
  return first === undefined ? ctx.strings.get('ui.slab.nobody') : ctx.strings.get('ui.slab.all_taken', { name: first.name });
}

/** Whether the item is a memorial slab. */
export function isSlab(ctx: Pick<PanelContext, 'readers' | 'registry'>, itemId: EntityId): boolean {
  const item = itemId === 0 ? undefined : ctx.readers.entities.get(itemId, C.Item);
  const items = ctx.registry.table<{ id: string }>('items');
  return item !== undefined && items.has(SLAB_ITEM) && item.type === items.index(SLAB_ITEM);
}

/** What a slab can be asked now: its name chosen, an order for one withdrawn, or nothing. */
export type SlabAction = 'name' | 'withdraw' | null;

/** What a slab says of its name, and what can be done about it; `standing`: on its own page, not lying in stock. */
export function slabState(ctx: SlabContext, itemId: EntityId, standing: boolean): { readonly text: string; readonly alert: boolean; readonly action: SlabAction } {
  const s = ctx.strings;
  const reader = ctx.readers.of<BuildingsReader>('14');
  const named = ctx.readers.entities.get(itemId, C.Item)?.memorialDwarfId ?? 0;
  if (named !== 0) {
    const name = reader.deadName(named) || s.get('ui.slab.someone');
    const kind = reader.memorialWanted(named) ? (standing ? 'rests' : 'waits') : reader.walks(named) ? 'walks' : standing ? 'rests' : 'spare';
    return { text: s.get(`ui.slab.named.${kind}`, { name }), alert: false, action: null };
  }
  const cut = reader.slabCut(itemId);
  if (cut !== null) {
    if (cut.state === 'begun') return { text: s.get('ui.slab.cut.begun', { name: cut.name }), alert: false, action: null };
    const job = ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11').byKey(`cut_name:${itemId}`) : undefined;
    const why = cut.state === 'waiting' ? s.get(reader.walks(cut.dwarfId) ? 'ui.slab.cut.walks' : 'ui.slab.cut.waiting') : job === undefined ? null : jobWaitText(ctx, job);
    const text = s.get('ui.slab.cut.ready', { name: cut.name });
    return { text: why === null ? text : `${text} ${why}`, alert: cut.state === 'waiting' || job?.state === 'blocked', action: 'withdraw' };
  }
  const free = slabChoices(ctx).length > 0;
  return { text: `${s.get('ui.slab.blank')} ${free ? s.get('ui.slab.blank_cut') : nobodyText(ctx)}`, alert: free, action: free ? 'name' : null };
}

/** `NameSlab`: a name ordered cut, or (0) the order withdrawn, with its status line. */
export function nameSlab(ctx: PanelContext, itemId: EntityId, dwarfId: EntityId): Command {
  const cmd: Command = { type: 'NameSlab', itemId, dwarfId };
  const name = buildings(ctx)?.deadName(dwarfId === 0 ? buildings(ctx)?.slabCut(itemId)?.dwarfId ?? 0 : dwarfId) ?? '';
  ctx.submit(cmd);
  ctx.notice?.(ctx.strings.get(dwarfId === 0 ? 'ui.slab.withdrawn' : 'ui.slab.ordered', { name }));
  return cmd;
}

/** One row of the choice of a name. */
export interface SlabNameRow { readonly dwarfId: EntityId; readonly text: string }

export function slabNameRows(ctx: SlabContext): SlabNameRow[] {
  return slabChoices(ctx).map((dead) => ({ dwarfId: dead.id, text: slabChoiceText(ctx, dead) }));
}

/** The choice of a name in the view of a slab that lies in stock: closed, or open for one slab. */
export class SlabNameChoice {
  /** The slab (its item) it is open for; 0 while it is closed. */
  itemId: EntityId = 0;
  readonly list = { selected: 0, scroll: 0 };
  /** The cursor stays on its name as others are found, buried or named. */
  private readonly hold = new CursorHold<EntityId>();

  /** The names to choose from, the cursor on the one it stood on. */
  rows(ctx: SlabContext): SlabNameRow[] {
    const rows = slabNameRows(ctx);
    this.hold.follow(this.list, rows.map((row) => row.dwarfId));
    return rows;
  }

  /** The view's `[b]`: one who can be named is named at once, several are asked for, and an order no dwarf has begun is withdrawn. */
  press(ctx: PanelContext, itemId: EntityId): void {
    if (this.itemId === itemId) { this.close(); return; }
    const { action, text } = slabState(ctx, itemId, false);
    const rows = slabNameRows(ctx);
    if (action === 'withdraw') nameSlab(ctx, itemId, 0);
    else if (action === null) ctx.notice?.(text);
    else if (rows.length === 1) nameSlab(ctx, itemId, (rows[0] as SlabNameRow).dwarfId);
    else {
      this.itemId = itemId;
      this.hold.release();
      this.list.selected = 0;
      this.list.scroll = 0;
    }
  }

  close(): void { this.itemId = 0; }

  /** Whether it is open for the item `id`; one left open for another, or for a slab named since, is closed. */
  showing(ctx: PanelContext, id: EntityId): boolean {
    if (this.itemId !== 0 && (this.itemId !== id || slabState(ctx, id, false).action !== 'name')) this.close();
    return this.itemId !== 0;
  }

  choose(ctx: PanelContext, dwarfId: EntityId): void {
    const { itemId } = this;
    this.close();
    if (dwarfId !== 0) nameSlab(ctx, itemId, dwarfId);
  }

  /** `↑` `↓` move, `Enter` chooses, `Backspace` or `Esc` closes it. Others are left to the screen. */
  key(ctx: PanelContext, press: KeyPress): boolean {
    const k = press.key;
    const rows = this.rows(ctx);
    if (k === 'ArrowUp' || k === '↑' || k === 'ArrowDown' || k === '↓') {
      this.list.selected = (this.list.selected + (k === 'ArrowUp' || k === '↑' ? -1 : 1) + rows.length) % Math.max(1, rows.length);
      return true;
    }
    if (k === 'Enter') { this.choose(ctx, rows[this.list.selected]?.dwarfId ?? 0); return true; }
    if (k === 'Backspace' || k === 'Esc' || k === 'Escape') { this.close(); return true; }
    return false;
  }
}
