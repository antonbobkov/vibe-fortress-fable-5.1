/**
 * An artifact's view in Look gives it to a dwarf (16 § Bearing an artifact; 24 § Inspection): the foot's
 * `[b]` row opens a picker in the place of the view's sections, "Nobody" while someone bears it, then the
 * hall's grown dwarves, each with what it would be to them against what they wear now, the chosen one's told
 * whole under the list, those who may not bear it last with the reason. Choosing one sends `SetBearer` and says so on the status row. Presentation state, not saved.
 */

import { C } from '@core/components';
import type { Command } from '@core/commands';
import type { EntityReader, ReaderSet } from '@core/readers';
import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { KeyPress } from '@platform/input';
import type { BearerWorth, CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import { materialItemName, rejectionText } from '../messages';
import type { Surface } from '../surface';
import { button, CursorHold, cutText, label, wrapHang, wrapLabel } from '../widgets';
import { fetchedFor, nobodys } from './look-artifact';
import type { PanelContext } from './context';

/** Whether the item is an artifact the picker can open for. */
export function isArtifact(entities: Pick<EntityReader, 'get'>, id: EntityId): boolean {
  return id !== 0 && entities.get(id, C.Item)?.art !== undefined;
}

/** The artifact's own name ("Stormfell"). */
export function artifactName(readers: ReaderSet, id: EntityId): string {
  return readers.entities.get(id, C.Item)?.name ?? '';
}

/** An artifact in a dialog or a list: "Stormfell, bronze great axe". */
export function artifactWords(ctx: Pick<PanelContext, 'readers' | 'registry' | 'strings'>, id: EntityId): string {
  const item = ctx.readers.entities.get(id, C.Item);
  if (item === undefined) return '';
  const row = ctx.registry.table<{ id: string; name: string; plural?: string; category?: string }>('items').byIndex(item.type);
  const material = ctx.registry.table<{ id: string; name: string }>('materials').byIndex(item.material)?.name ?? '';
  const plain = row === undefined ? '' : materialItemName(material, row).toLowerCase();
  return item.name === undefined ? plain : ctx.strings.get('ui.item.named', { name: item.name, item: plain });
}

/** The cells of a row's right end that no name takes: "cannot hold it", "+58% missiles". */
const BEARER_NOTE_CELLS = 14;

/** One row of the picker: a dwarf, or nobody (`dwarfId` 0). */
export interface BearerOption {
  readonly dwarfId: EntityId;
  readonly name: string;
  /** What the dwarf would put down for it ("iron spear"), that they bear it, or why they may not. */
  readonly note: string;
  /** Whether the note is what they would put down: the row may say what the change is to them instead. */
  readonly open: boolean;
  /** The reason `SetBearer` would give, for a dwarf who may not. */
  readonly refused: string | null;
}

/** The dwarf the artifact is given to now: its bearer, or the one it is to be fetched for; 0 for nobody. */
export function givenTo(readers: ReaderSet, itemId: EntityId): EntityId {
  return (readers.entities.get(itemId, C.Item)?.art?.bearerId ?? 0) || fetchedFor(readers, itemId);
}

/** Nobody, while someone bears it; who may bear it, its bearer first, then soldiers, then by name; who may not, with the reason. */
export function bearerOptions(ctx: PanelContext, itemId: EntityId): BearerOption[] {
  const { readers, strings } = ctx;
  const { entities } = readers;
  const art = entities.get(itemId, C.Item)?.art;
  if (art === undefined || !readers.has('16') || !readers.has('10')) return [];
  const now = givenTo(readers, itemId);
  const rules = readers.of<CombatReader>('16');
  const out: (BearerOption & { readonly rank: number })[] = [];
  for (const dwarfId of readers.of<DwarvesReader>('10').adults()) {
    const refused = dwarfId === now ? null : rules.bearerRefusal(itemId, dwarfId);
    if (refused === 'not_ours' || refused === 'not_artifact' || refused === 'bad_dwarf') continue;
    const down = rules.bearerPutsDown(itemId, dwarfId).map((id) => artifactWords(ctx, id));
    const note = refused !== null ? strings.get(`ui.look.bearer.no.${refused}`) : dwarfId === now ? strings.get(art.bearerId === now ? 'ui.look.bearer.now' : 'ui.look.bearer.fetch_now')
      : down.length === 0 ? strings.get('ui.look.bearer.free') : down.join(', ');
    out.push({ dwarfId, name: entities.get(dwarfId, C.Creature)?.name ?? '', note, open: refused === null && dwarfId !== now, refused,
      rank: refused !== null ? 3 : dwarfId === now ? 0 : entities.has(dwarfId, C.Soldier) ? 1 : 2 });
  }
  out.sort((a, b) => a.rank - b.rank || (a.name < b.name ? -1 : a.name > b.name ? 1 : a.dwarfId - b.dwarfId));
  const nobody: BearerOption = { dwarfId: 0, name: strings.get('ui.look.bearer.nobody'), note: '', open: false, refused: null };
  return now === 0 ? out : [nobody, ...out];
}

/** What bearing it is to this one, for a row that asks it. */
function worthOf(ctx: PanelContext, itemId: EntityId, option: BearerOption): BearerWorth | null {
  return option.open ? ctx.readers.of<CombatReader>('16').bearerWorth(itemId, option.dwarfId) : null;
}

/** The row's right end: the change in the number that matters ("+5 armor", "-12 damage", "the same"), 1 up, -1 down; null for a thing with no number. */
export function bearerChange(ctx: PanelContext, worth: BearerWorth | null): { readonly text: string; readonly sign: number } | null {
  const main = worth?.measures[0];
  if (main === undefined) return null;
  const by = main.then - main.now;
  if (by === 0) return { text: ctx.strings.get('ui.look.bearer.same'), sign: 0 };
  return { text: ctx.strings.get(`ui.look.bearer.change.${main.unit}`, { by: by > 0 ? `+${by}` : String(by) }), sign: Math.sign(by) };
}

/** Under the list, the chosen row's: what is put down; each number with it and now; the skill it is used with; the traits no number tells. */
export function bearerDetail(ctx: PanelContext, itemId: EntityId, option: BearerOption): string[] {
  const worth = worthOf(ctx, itemId, option);
  if (worth === null) return [];
  const { strings, registry } = ctx;
  const say = (key: string, params: Record<string, string | number> = {}): string => strings.get(`ui.look.bearer.${key}`, params);
  const skill = (s: { readonly id: string; readonly level: number }): string =>
    say('skill', { skill: (registry.table<{ id: string; name: string }>('skills').byId(s.id)?.name ?? s.id).toLowerCase(), n: s.level });
  const out = [say('puts_down', { items: option.note })];
  if (worth.measures.length > 0) out.push(worth.measures.map((m) => say(`with.${m.unit}`, { then: m.then, now: m.now })).join(' '));
  if (worth.skill !== undefined) out.push(worth.skillNow === undefined ? say('skilled', { skill: skill(worth.skill) }) : say('skilled_now', { skill: skill(worth.skill), now: skill(worth.skillNow) }));
  if (worth.beside.length > 0) out.push(say('beside', { names: worth.beside.join(', ') }));
  return out;
}

/** The foot's row of an artifact's view: "[b] assign a bearer", "[b] change the bearer". */
export function bearerFootText(ctx: PanelContext, itemId: EntityId): string {
  return ctx.strings.get(givenTo(ctx.readers, itemId) === 0 ? 'ui.look.bearer.assign' : 'ui.look.bearer.change');
}

/** The picker: closed, or open for one artifact with a choice selected. */
export class BearerChoice {
  /** The artifact it is open for; 0 while it is closed. */
  itemId: EntityId = 0;
  selected = 0;
  /** The cursor stays on its dwarf as the list re-sorts: one falls, is sent out or takes up arms. */
  private readonly hold = new CursorHold<EntityId>();

  /** Who may be chosen, the cursor on the one it stood on. */
  options(ctx: PanelContext): BearerOption[] {
    const options = bearerOptions(ctx, this.itemId);
    const at = { selected: this.selected, scroll: 0 };
    this.hold.follow(at, options.map((o) => o.dwarfId));
    this.selected = at.selected;
    return options;
  }

  /** Open on its bearer, or on the first dwarf; with no one to choose the status row says why. */
  open(ctx: PanelContext, itemId: EntityId): void {
    const options = bearerOptions(ctx, itemId);
    if (options.length === 0) {
      ctx.notice?.(rejectionText(ctx, { type: 'SetBearer', itemId, dwarfId: 0 }, 'not_ours'), true);
      return;
    }
    this.itemId = itemId;
    this.hold.release();
    const now = givenTo(ctx.readers, itemId);
    this.selected = Math.max(0, options.findIndex((o) => o.dwarfId === now));
  }

  close(): void {
    this.itemId = 0;
  }

  /** Whether it is open for the item `id`; a picker left open for another is closed. */
  showing(readers: ReaderSet, id: EntityId): boolean {
    if (this.itemId !== 0 && (this.itemId !== id || !isArtifact(readers.entities, id))) this.close();
    return this.itemId !== 0;
  }

  /** The choice made: `SetBearer` with its status line, and the picker closed; one who may not bear it says why, and it stays open. */
  choose(ctx: PanelContext, index?: number): Command[] {
    const options = this.options(ctx);
    const row = index ?? this.selected;
    const option = options[row];
    if (option === undefined) { this.close(); return []; }
    if (option.refused !== null) {
      this.selected = row;
      ctx.notice?.(rejectionText(ctx, { type: 'SetBearer', itemId: this.itemId, dwarfId: option.dwarfId }, option.refused), true);
      return [];
    }
    const itemId = this.itemId;
    const now = givenTo(ctx.readers, itemId);
    this.close();
    if (option.dwarfId === now) return [];
    const artifact = artifactName(ctx.readers, itemId);
    ctx.notice?.(ctx.strings.get(`ui.look.bearer.${nobodys(ctx.readers, itemId) ? (option.dwarfId === 0 ? 'unfetch' : 'fetch') : option.dwarfId === 0 ? 'taken' : 'given'}`, { artifact, dwarf: option.name }));
    return [{ type: 'SetBearer', itemId, dwarfId: option.dwarfId }];
  }

  /** `↑` `↓` move, `Enter` chooses, `Backspace` or `Esc` closes it. Others are left to the screen. */
  key(ctx: PanelContext, press: KeyPress, submit: (cmds: readonly Command[]) => void): boolean {
    const k = press.key;
    if (k === 'ArrowUp' || k === '↑' || k === 'ArrowDown' || k === '↓') {
      const n = Math.max(1, this.options(ctx).length);
      this.selected = (this.selected + (k === 'ArrowUp' || k === '↑' ? -1 : 1) + n) % n;
      return true;
    }
    if (k === 'Enter') { submit(this.choose(ctx)); return true; }
    if (k === 'Backspace' || k === 'Esc' || k === 'Escape') { this.close(); return true; }
    return false;
  }
}

/**
 * The picker in `rect`: "Who shall bear Stormfell?", a line for the notes, the rows, the chosen row's words, then
 * `[Enter] choose  [Esc] cancel`. A click on a row chooses it.
 */
export function drawBearerChoice(s: Surface, rect: Rect, ctx: PanelContext, choice: BearerChoice, submit: (cmds: readonly Command[]) => void): void {
  const t = s.theme;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const bottom = rect.row + rect.rows;
  let row = rect.row;
  if (row >= bottom) return;
  label(s, col, row, ctx.strings.get('ui.look.bearer.prompt', { artifact: artifactName(ctx.readers, choice.itemId) }), { fg: t.key, width });
  row += 1;
  const options = choice.options(ctx);
  const asked = options.find((o) => o.open);
  const numbered = asked !== undefined && (worthOf(ctx, choice.itemId, asked)?.measures.length ?? 0) > 0;
  const heading = ctx.strings.get(numbered ? 'ui.look.bearer.heading_change' : 'ui.look.bearer.heading');
  label(s, col + width - Array.from(heading).length, row, heading, { fg: t.dim, width });
  row += 1;
  choice.selected = Math.max(0, Math.min(choice.selected, options.length - 1));
  // Rows past the space left keep the keys' row and the chosen row's words in view; the selection is always among those shown.
  const chosen = options[choice.selected];
  const detail = chosen === undefined ? [] : bearerDetail(ctx, choice.itemId, chosen);
  // (A blank row stands between the list and them.)
  const detailRows = detail.reduce((n, line) => n + wrapHang(line, width - 2, 2).length, detail.length === 0 ? 0 : 1);
  const room = Math.max(1, bottom - row - 1 - detailRows);
  const first = Math.max(0, Math.min(choice.selected - room + 1, options.length - room));
  for (let k = first; k < options.length && k < first + room && row < bottom - 1; k += 1) {
    const option = options[k] as BearerOption;
    const selected = k === choice.selected;
    const cells = { col, row, cols: width, rows: 1 };
    const change = bearerChange(ctx, worthOf(ctx, choice.itemId, option));
    const said = change?.text ?? option.note;
    // A long name gives way to the note, up to `BEARER_NOTE_CELLS` of it; the note takes what the name leaves.
    const nameCells = Array.from(option.name).length + 2;
    const shown = cutText(said, Math.max(BEARER_NOTE_CELLS, width - nameCells - 1));
    const noteCells = Array.from(shown).length;
    const name = cutText(option.name, width - 2 - (noteCells === 0 ? 0 : noteCells + 1));
    label(s, col, row, `${selected ? '▶ ' : '  '}${name}`, { fg: option.refused !== null ? t.dim : selected ? t.value : t.text, width, keys: false });
    const fg = change === null || change.sign === 0 ? t.dim : change.sign > 0 ? t.good : t.bad;
    if (noteCells > 0) label(s, col + width - noteCells, row, shown, { fg, width: noteCells, keys: false });
    if (shown !== said || name !== option.name) s.tooltip(cells, `${option.name}: ${said}`);
    if (selected) s.invert(cells);
    s.hit(cells, () => submit(choice.choose(ctx, k)));
    row += 1;
  }
  if (detail.length > 0) row += 1;
  for (const line of detail) if (row < bottom - 1) row += wrapLabel(s, col + 2, row, line, { fg: t.text, width: width - 2, indent: 2, maxRows: bottom - 1 - row, keys: false });
  if (row >= bottom) return;
  const n = button(s, col, row, 'Enter', ctx.strings.get('ui.look.pasture.choose'), () => submit(choice.choose(ctx)));
  button(s, col + n + 2, row, 'Esc', ctx.strings.get('ui.text_input.cancel'), () => choice.close());
}

/** The artifacts of the hall among these items and what they hold, a caged creature's too, in order: what a trade or a gift would take with it. */
export function artifactsAmong(readers: ReaderSet, ids: readonly EntityId[]): EntityId[] {
  if (!readers.has('13')) return [];
  const items = readers.of<ItemsReader>('13');
  const out: EntityId[] = [];
  const add = (id: EntityId): void => {
    if (isArtifact(readers.entities, id) && !out.includes(id)) out.push(id);
    for (const inner of items.inContainer(id)) add(inner);
    const caged = readers.entities.get(id, C.Item)?.occupantId ?? 0;
    if (caged !== 0) for (const { itemId } of items.artifactList?.() ?? []) if (itemId !== 0 && items.get(itemId)?.carriedBy === caged) add(itemId);
  };
  for (const id of ids) add(id);
  return out;
}
