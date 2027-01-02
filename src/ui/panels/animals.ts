/** `ui-screens/panels.md` § Animals; `08` § Player-facing behavior. */
import { C, type Tame } from '@core/components';
import type { Command } from '@core/commands';
import type { EntityId } from '@core/types';
import type { Rect } from '@render/cellbuffer';
import type { KeyPress } from '@platform/input';
import { BREEDING_CAP_MIN, BREEDING_CAP_MAX, BREEDING_CAP_BIG_STEP } from '../constants';
import { cageAnimalKey, SALE_STATES, trainKey, type AnimalsReader } from '@systems/animals';
import type { ItemsReader } from '@systems/items';
import type { TradeReader } from '@systems/trade';
import type { ForagingReader } from '@systems/foraging';
import type { JobsReader } from '@systems/jobs';
import type { Surface } from '../surface';
import { asWritten, button, captionButtons, CursorHold, label, normalizeName, numberField, separator, table, textField, wrapLabel, type ListState, type TextFieldState } from '../widgets';
import { drawOwnerChoice, OwnerChoice } from './animal-owner';
import { buildings, confirmThen, ownKeyRun, type PanelContext } from './context';
import { isDown } from './units';
import { acceleratorLabel } from '../keymap';
import { rejectionText, speciesPlural, wrapText, zoneName, zoneNumber } from '../messages';
import { beastHunt } from '../beast-hunt';
import { fierceLine, huntWord } from '../fierce-game';
import { breedingStoppedText, overGrazed, pastureFeed, pasturesFeed, shutInOf } from '../pasture';
import { hasOwnName } from '../creature-name';
import { bestiaryCount, BestiaryTab } from './bestiary';
import { creatureIcon } from './building';
import { cellIcon, graphics, listIcons, rowMark } from './gfx';
import { creatureShown } from './look';
import { drawPastureChoice, PastureChoice } from './look-pasture';

/**
 * How fed a tame grazer is, from its condition (08: hunger, 0 fed to 100 starving): 3 (fed) to 0
 * (starving); null for an animal that does not graze, whose condition does not change.
 */
export function fedLevel(r: AnimalsReader, id: EntityId, species: number): number | null {
  if (r.def(species)?.diet !== 'grazer') return null;
  const condition = r.condition(id);
  return condition >= 100 ? 0 : condition >= 67 ? 1 : condition >= 34 ? 2 : 3;
}

/**
 * The Wild tab's Doing column (`panels.md` § Animals): "attacking" or "hunting" for a beast after a
 * creature of the fortress, else the animal's state, and "down" for one that is unconscious whatever
 * its state was when it fell, as the Military panel says of a soldier, in the nine cells the column
 * has at the sidebar's width.
 */
function wildDoing(ctx: PanelContext, r: AnimalsReader, id: EntityId): string {
  if (isDown(ctx, id)) return ctx.strings.get('ui.animals.down');
  const hunt = beastHunt(ctx.readers, id);
  return hunt === null ? r.state(id) : ctx.strings.get(`ui.animals.after.${hunt.doing}`);
}

/** How many levels the Fed column's bar shows: 0 starving to 3 fed. */
const FED_LEVELS = 3;

/** The Wild tab's Species column at least, and its Hunt column, in cells. */
const WILD_SPECIES_COLS = 10;
const WILD_HUNT_COLS = 5;
/** The most rows of the line on a species that fights back. */
const FIERCE_ROWS = 7;
/** Its Where ("66 SE ↑4") and Doing ("wander") at least, so that no column moves with every step of an animal: wider for a longer one, Species having the rest. */
const WILD_WHERE_COLS = 9;
const WILD_DOING_COLS = 6;

/** The rows the selected Tame row's words may take under the list. */
const TAME_DETAIL_ROWS = 4;

/** The compass points, clockwise from north, as `ui.compass.<point>` names them. */
const COMPASS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;

/**
 * Where a wild animal is, as its Wild row says it (`panels.md` § Animals): its distance in tiles from
 * the hearth (the wagon with no hearth; '' with neither) and the compass point it lies toward, north
 * up the map, and the levels it lies above or below ("31 SW", "12 N ↓3", "here").
 */
export function wildWhere(ctx: PanelContext, id: EntityId): string {
  const p = ctx.readers.entities.get(id, C.Position);
  const b = buildings(ctx);
  if (p === undefined || b === null) return '';
  const home = b.hearth() !== 0 ? b.hearth() : b.wagon();
  const origin = home === 0 ? undefined : b.get(home)?.origin;
  if (origin === undefined) return '';
  const h = ctx.readers.map.unpack(origin);
  const dx = p.x - h.x;
  const dy = p.y - h.y;
  const n = Math.round(Math.hypot(dx, dy));
  const s = ctx.strings;
  // Eight points of 45°, north at −y: the point whose half-sector holds the bearing.
  const point = COMPASS[(Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) + 8) % 8] as string;
  const where = n === 0 ? s.get('ui.animals.where_here') : s.get('ui.animals.where', { n, dir: s.get(`ui.compass.${point}`) });
  const dz = p.z - h.z;
  return dz === 0 ? where : s.get(dz > 0 ? 'ui.animals.where_up' : 'ui.animals.where_down', { where, dz: Math.abs(dz) });
}

/** The Tame tab's Animal and Pasture columns, in cells: the Fed column starts after them. */
const ANIMAL_COLS = 13;
const PASTURE_COLS = 8;
const FED_COL = ANIMAL_COLS + PASTURE_COLS;

/** The Fed column's bar: one `▓` a level, `░` for the rest; `—` for an animal that does not graze. */
export function fedBar(level: number | null): string {
  return level === null ? '—' : `${'▓'.repeat(level)}${'░'.repeat(FED_LEVELS - level)}`;
}

/**
 * How hurt a tame animal is, as the Animals panel marks it (17's `Body`): 2 while a wound bleeds
 * unbandaged, 1 while it has any other wound, 0 unhurt.
 */
export function hurtLevel(readers: PanelContext['readers'], id: EntityId): 0 | 1 | 2 {
  const wounds = readers.entities.get(id, C.Body)?.parts.flatMap((p) => p.wounds) ?? [];
  if (wounds.some((w) => w.bleed > 0 && !w.bandaged)) return 2;
  return wounds.length > 0 ? 1 : 0;
}

/** Whether a creature carries a name of its own (not its species' name or id). */
function named(name: string, species: { readonly id: string; readonly name: string } | undefined): boolean {
  return name !== '' && name !== species?.name && name !== species?.id;
}

export class AnimalsPanel {
  readonly list: ListState = { selected: 0, scroll: 0 };
  /** The cursor stays on its animals, or its wild species, as others come, go or grow hungry. */
  private readonly hold = new CursorHold<EntityId>();
  private heldTab = 0;
  /** Tame, Wild and the Bestiary. */
  tab: 0 | 1 | 2 = 0;
  readonly bestiary = new BestiaryTab();
  readonly name: TextFieldState = { value: '', focused: false, maxLength: 24 };
  /** The animal the name being typed is for, whatever row the cursor is on by then. */
  private naming: EntityId = 0;
  trainChoice: { animalId: EntityId; selected: 0 | 1 } | null = null;
  /** A number being typed: the breeding cap of a species, or, with `herd`, how many of these animals to slaughter. */
  capEditor: { species: number; value: number; replace: boolean; herd?: readonly EntityId[] } | null = null;
  /** `[p]`'s picker: Off pasture and every pasture, for the selected row's animals (T-1345). */
  readonly pastureChoice = new PastureChoice();
  /** `[a]`'s list: who the selected row's first animal goes with. */
  readonly ownerChoice = new OwnerChoice();
  /** The pasture each animal had when it was marked for slaughter here, which takes it off: it goes back to it when the mark is taken off. */
  private readonly pastureWas = new Map<EntityId, EntityId>();
  /** The animal `[p]` last moved: the highlight stays on its row as the list re-sorts, until the player moves it. */
  follow: EntityId = 0;
  /** The row the highlight was put on for `follow`; another row chosen since ends the following. */
  private followAt = -1;
  reader(ctx: PanelContext): AnimalsReader | null { return ctx.readers.has('08') ? ctx.readers.of<AnimalsReader>('08') : null; }

  /**
   * The list's rows, each the animals it stands for (`panels.md` § Animals). Tame: unnamed animals
   * of one species, pasture, hunger, training, owner, slaughter mark and wounds are one row ("cow ×6"); a
   * named animal is a row of its own; by species, then the groups before the named, then pasture,
   * the best fed first. Wild: one row per species, in the order they were first seen, of the wild
   * animals the map draws (on a discovered tile), as Units › All counts them.
   */
  groups(ctx: PanelContext): EntityId[][] {
    const r = this.reader(ctx);
    if (r === null || this.tab === 2) return [];
    if (this.heldTab !== this.tab) { this.heldTab = this.tab; this.hold.release(); }
    if (this.tab === 1) {
      // A row a species, in the order first seen, for the one of them most to be feared: one attacking the
      // fortress, else one hunting it, else the first.
      const rows = new Map<number, { id: EntityId; fear: number }>();
      for (const id of shownWild(ctx, r)) {
        const species = ctx.readers.entities.get(id, C.Creature)?.species ?? 0;
        const doing = beastHunt(ctx.readers, id)?.doing;
        const fear = doing === 'attacking' ? 2 : doing === 'hunting' ? 1 : 0;
        const row = rows.get(species);
        if (row === undefined || fear > row.fear) rows.set(species, { id, fear });
      }
      this.hold.follow(this.list, [...rows.keys()] as EntityId[]);
      return Array.from(rows.values(), (row) => [row.id]);
    }
    const b = buildings(ctx);
    const byKey = new Map<string, { ids: EntityId[]; sort: readonly (string | number)[] }>();
    for (const id of r.tameList()) {
      const creature = ctx.readers.entities.get(id, C.Creature);
      const tame = ctx.readers.entities.get(id, C.Tame);
      const species = creature?.species ?? 0;
      const def = r.def(species);
      const speciesName = def?.name ?? '?';
      const pasture = b === null || r.pastureOf(id) === 0 ? 0 : zoneNumber(b, r.pastureOf(id));
      const fed = fedLevel(r, id, species) ?? 4;
      const own = named(creature?.name ?? '', def);
      const status = trainStatus(ctx, id, tame?.trained ?? 'none');
      const key = own ? `id:${id}` : [species, pasture, fed, status, tame?.assignedTo ?? 0, tame?.slaughter === true ? 1 : 0, tame?.forSale === true ? 1 : 0, hurtLevel(ctx.readers, id), shutInOf(ctx.readers, id)?.kind ?? ''].join(':');
      const row = byKey.get(key);
      if (row !== undefined) row.ids.push(id);
      else byKey.set(key, { ids: [id], sort: [speciesName, own ? 1 : 0, own ? creature?.name ?? '' : '', pasture === 0 ? Infinity : pasture, -fed, id] });
    }
    const compare = (a: readonly (string | number)[], b: readonly (string | number)[]): number => {
      for (let k = 0; k < a.length; k += 1) {
        const x = a[k] as string | number; const y = b[k] as string | number;
        if (x !== y) return x < y ? -1 : 1;
      }
      return 0;
    };
    const out = Array.from(byKey.values()).sort((a, b) => compare(a.sort, b.sort)).map((row) => row.ids);
    if (this.follow !== 0 && this.list.selected !== this.followAt) this.follow = 0;
    if (this.follow !== 0) {
      const at = out.findIndex((ids) => ids.includes(this.follow));
      if (at >= 0) { this.list.selected = at; this.followAt = at; } else this.follow = 0;
      this.hold.release();
    }
    this.hold.follow(this.list, out.map((ids) => ids[0] as EntityId), (id) => out.findIndex((ids) => ids.includes(id)));
    return out;
  }
  /** Each row's first animal: the one the row's actions name. */
  rows(ctx: PanelContext): EntityId[] { return this.groups(ctx).map((ids) => ids[0] as EntityId); }
  selectedGroup(ctx: PanelContext): EntityId[] { return this.groups(ctx)[this.list.selected] ?? []; }
  selected(ctx: PanelContext): EntityId { return this.rows(ctx)[this.list.selected] ?? 0; }
  move(delta: number, ctx: PanelContext): void { if (this.tab === 2) { this.bestiary.move(ctx, delta); return; } this.follow = 0; this.list.selected = Math.max(0, Math.min(Math.max(0, this.rows(ctx).length - 1), this.list.selected + delta)); }
  /**
   * The Wild tab's go-to: a click on a row or `Enter` chooses the row and centres the view on its
   * animal, on its level (`panels.md` § Animals); false when there is none to go to.
   */
  goTo(ctx: PanelContext, index = this.list.selected): boolean {
    if (this.tab === 2) return this.bestiary.goTo(ctx);
    if (this.tab !== 1) return false;
    const id = this.rows(ctx)[index];
    const p = id === undefined ? undefined : ctx.readers.entities.get(id, C.Position);
    if (p === undefined || !ctx.readers.map.inBounds(p.x, p.y, p.z)) return false;
    this.list.selected = index;
    ctx.focusOn(ctx.readers.map.index(p.x, p.y, p.z), true);
    return true;
  }
  /**
   * `[p]`: a picker of Off pasture and every pasture with what it will feed with the row's animals on
   * it ("Feeds 3 of 5 grazers"), the row's pasture now chosen; `[p]` again closes it. A row that does
   * not graze is refused on the status row as `AssignPasture` refuses it.
   */
  startPasture(ctx: PanelContext): void {
    const ids = this.selectedGroup(ctx); const r = this.reader(ctx);
    const id = ids[0];
    this.ownerChoice.close();
    if (this.pastureChoice.animalId !== 0) { this.pastureChoice.close(); return; }
    if (id === undefined || r === null || !ctx.readers.has('14')) return;
    if (r.def(ctx.readers.entities.get(id, C.Creature)?.species ?? 0)?.diet !== 'grazer') {
      ctx.notice?.(rejectionText(ctx, { type: 'AssignPasture', animalId: id, zoneId: 0 }, 'not_grazer'));
      return;
    }
    this.capEditor = null; this.trainChoice = null; this.name.focused = false;
    this.pastureChoice.openFor(ctx, ids, groupWords(ctx, r, ids));
  }
  /**
   * The picker's choice: the row's animals to the pasture, every animal of the row together. The status
   * row says what it did, in the alert colour when the pasture's grass feeds fewer grazers than it will
   * hold ("2 cows to Pasture #1: it feeds 0 of 6 grazers."), and the highlight follows the animals.
   */
  choosePasture(ctx: PanelContext, index?: number): Command[] {
    this.pastureChoice.options(ctx);
    const id = this.pastureChoice.animalId;
    if (id === 0) return [];
    this.follow = id;
    this.followAt = this.list.selected;
    return this.pastureChoice.choose(ctx, index);
  }
  /** The picker's keys: `↑` `↓` move, `Enter` chooses, `Esc` or `Backspace` closes it. */
  pastureKey(ctx: PanelContext, press: KeyPress, submit: (cmds: readonly Command[]) => void): boolean {
    if (this.pastureChoice.animalId === 0) return false;
    if (press.key === 'Enter') { submit(this.choosePasture(ctx)); return true; }
    return this.pastureChoice.key(ctx, press, submit);
  }
  slaughter(ctx: PanelContext): Command | null {
    const id = this.selected(ctx); if (id === 0) return null;
    return { type: ctx.readers.entities.get(id, C.Tame)?.slaughter ? 'UnmarkSlaughter' : 'MarkSlaughter', animalId: id };
  }
  /** `[S-s]`: mark for slaughter after asking (D-U2); taking the mark off needs no question. */
  slaughterAsk(ctx: PanelContext): void {
    const cmd = this.slaughter(ctx);
    if (cmd === null) return;
    const herd = this.selectedGroup(ctx);
    // Every animal of a marked row gets its mark off; of a row of several the player says how many.
    if (cmd.type !== 'MarkSlaughter') { this.unmark(ctx, herd); return; }
    if (herd.length > 1) {
      this.name.focused = false; this.trainChoice = null;
      this.capEditor = { species: ctx.readers.entities.get(herd[0] ?? 0, C.Creature)?.species ?? 0, value: 1, replace: true, herd };
      return;
    }
    const id = this.selected(ctx);
    const creature = ctx.readers.entities.get(id, C.Creature);
    const species = this.reader(ctx)?.def(creature?.species ?? 0)?.name ?? '';
    const animal = !hasOwnName(ctx.registry, creature) || creature === undefined
      ? ctx.strings.get('ui.animals.the_species', { species })
      : ctx.strings.get('ui.animals.detail.named', { name: creature.name, species });
    confirmThen(ctx, 'c_slaughter_animal', { animal }, () => this.mark(ctx, [id]));
  }
  /** Another game is on the screen: its animals and pastures are others. */
  reset(): void { this.pastureWas.clear(); }
  private mark(ctx: PanelContext, ids: readonly EntityId[]): void {
    for (const animalId of ids) {
      this.pastureWas.set(animalId, ctx.readers.entities.get(animalId, C.Tame)?.pastureId ?? 0);
      ctx.submit({ type: 'MarkSlaughter', animalId });
    }
  }
  private unmark(ctx: PanelContext, ids: readonly EntityId[]): void {
    const at = buildings(ctx);
    for (const animalId of ids) {
      ctx.submit({ type: 'UnmarkSlaughter', animalId });
      const zoneId = this.pastureWas.get(animalId) ?? 0;
      this.pastureWas.delete(animalId);
      if (zoneId !== 0 && at?.zone(zoneId)?.type === 'pasture') ctx.submit({ type: 'AssignPasture', animalId, zoneId });
    }
  }
  /**
   * `[d]`: the row's animals are for sale, or, when all of them are already, not any more (08 § Cages,
   * *Sold*). Those that are somebody's own stay. The status row says what comes of it, and how many cages are missing.
   */
  sell(ctx: PanelContext): void {
    const r = this.reader(ctx);
    const row = this.selectedGroup(ctx);
    const tame = (id: EntityId): Tame | undefined => ctx.readers.entities.get(id, C.Tame);
    if (r === null || row.length === 0) return;
    const on = !row.every((id) => tame(id)?.forSale === true);
    const ids = on ? row.filter((id) => tame(id)?.petOf === 0 && tame(id)?.assignedTo === 0) : row;
    const refused = on && ids.length > 0 && shutInOf(ctx.readers, ids[0] ?? 0) !== null ? 'precondition_failed' : 'assigned';
    if (ids.length === 0 || refused === 'precondition_failed') {
      ctx.notice?.(rejectionText(ctx, { type: 'SellAnimal', animalId: row[0] ?? 0, on }, refused));
      return;
    }
    this.follow = ids[0] ?? 0;
    this.followAt = this.list.selected;
    for (const animalId of ids) ctx.submit({ type: 'SellAnimal', animalId, on });
    const s = ctx.strings;
    const animals = groupWords(ctx, r, ids);
    if (!on) { ctx.notice?.(s.get('ui.animals.sale.off', { animals })); return; }
    const kept = row.length - ids.length;
    const short = Math.max(0, ids.length - freeCages(ctx));
    ctx.notice?.([s.get(merchantsHere(ctx) ? 'ui.animals.sale.go' : 'ui.animals.sale.wait', { animals }),
      ...(kept > 0 ? [s.get('ui.animals.sale.kept', { n: kept })] : []), ...(short > 0 ? [s.get('ui.animals.sale.short', { n: short })] : [])].join(' '), short > 0);
  }
  startCap(ctx: PanelContext): void {
    const r = this.reader(ctx);
    const species = ctx.readers.entities.get(this.selected(ctx), C.Creature)?.species;
    if (r === null || species === undefined) {
      ctx.notice?.(rejectionText(ctx, { type: 'SetBreedingCap', species: 0, cap: 0 }, 'unknown_species'));
      return;
    }
    this.name.focused = false; this.trainChoice = null;
    this.capEditor = { species, value: r.breedingCap(species), replace: true };
  }
  /** The least and the most the number may be. */
  capRange(): { readonly min: number; readonly max: number } {
    const herd = this.capEditor?.herd;
    return herd === undefined ? { min: BREEDING_CAP_MIN, max: BREEDING_CAP_MAX } : { min: 1, max: herd.length };
  }
  adjustCap(delta: number): void {
    if (this.capEditor === null) return;
    const { min, max } = this.capRange();
    this.capEditor.value = Math.max(min, Math.min(max, this.capEditor.value + delta));
    this.capEditor.replace = true;
  }
  /** `Enter`: the cap is set, or so many of the herd are marked for slaughter once the player has said yes. */
  finishCap(ctx: PanelContext): void {
    const editor = this.capEditor; this.capEditor = null;
    if (editor === null) return;
    if (editor.herd === undefined) { ctx.submit({ type: 'SetBreedingCap', species: editor.species, cap: editor.value }); return; }
    const r = this.reader(ctx);
    const ids = editor.herd.filter((id) => ctx.readers.entities.get(id, C.Tame)?.slaughter === false).slice(0, Math.max(1, editor.value));
    if (r === null || ids.length === 0) return;
    confirmThen(ctx, ids.length === 1 ? 'c_slaughter_animal' : 'c_slaughter_herd', { animal: ctx.strings.get('ui.animals.one_of', { species: r.def(editor.species)?.name ?? '' }), animals: groupWords(ctx, r, ids) },
      () => { this.mark(ctx, ids); });
  }
  capKey(ctx: PanelContext, press: KeyPress): boolean {
    const editor = this.capEditor;
    if (editor === null || press.ctrl || press.alt || press.meta) return false;
    if (press.key === 'Esc' || press.key === 'Escape') { this.capEditor = null; return true; }
    if (press.key === 'Enter') { this.finishCap(ctx); return true; }
    if (['+', '=', '-', '_'].includes(press.key)) {
      this.adjustCap((press.key === '-' || press.key === '_' ? -1 : 1) * (press.shift || press.key === '_' ? BREEDING_CAP_BIG_STEP : 1));
      return true;
    }
    if (/^[0-9]$/.test(press.key)) {
      editor.value = Math.min(this.capRange().max, Number(`${editor.replace ? '' : editor.value}${press.key}`));
      editor.replace = false; return true;
    }
    if (press.key === 'Backspace') { editor.value = Math.floor(editor.value / 10); editor.replace = false; return true; }
    return false;
  }
  /** `[a]`: the list of who the row's first animal goes with (`panels.md` § Animals, *Who it goes with*); again closes it. */
  startOwner(ctx: PanelContext): void {
    if (this.ownerChoice.animalId !== 0) { this.ownerChoice.close(); return; }
    const id = this.selected(ctx);
    this.capEditor = null; this.trainChoice = null; this.name.focused = false; this.pastureChoice.close();
    this.ownerChoice.open(ctx, id);
  }
  hunt(ctx: PanelContext): Command | null {
    const id = this.selected(ctx);
    const species = ctx.readers.entities.get(id, C.Creature)?.species;
    if (species === undefined || !ctx.readers.has('09')) return null;
    const r = ctx.readers.of<ForagingReader>('09');
    // What fights back: no, then the fit, then any hunter (09 § Hunting).
    if (r.huntSkill(species) > 0 && r.isHuntable(species) && !r.anybodyHunts(species)) return { type: 'SetHuntable', species, on: true, anybody: true };
    return { type: 'SetHuntable', species, on: !r.isHuntable(species) };
  }
  startName(ctx: PanelContext): void {
    this.capEditor = null;
    this.trainChoice = null;
    // T-1677: one with no name of its own begins empty, not with its species.
    const creature = ctx.readers.entities.get(this.selected(ctx), C.Creature);
    // With no animal in the list no field is drawn, and one nobody sees would take every letter.
    if (creature === undefined) {
      ctx.notice?.(rejectionText(ctx, { type: 'SetBreedingCap', species: 0, cap: 0 }, 'unknown_species'));
      return;
    }
    const def = ctx.readers.of<AnimalsReader>('08').def(creature.species);
    this.naming = this.selected(ctx);
    this.name.value = named(creature.name, def) ? creature.name : '';
    this.name.focused = true;
  }
  finishName(): Command | null {
    this.name.focused = false;
    const id = this.naming;
    const value = normalizeName(this.name.value);
    return id === 0 || value.length === 0 ? null : { type: 'NameAnimal', animalId: id, name: value };
  }
  /** Another row chosen, or none left: a name half typed, a number and a choice of training were for the row before. */
  closeEditors(): void {
    this.name.focused = false;
    this.capEditor = null;
    this.trainChoice = null;
    this.ownerChoice.close();
  }
  startTrain(ctx: PanelContext): void {
    this.capEditor = null;
    const id = this.selected(ctx);
    const refuse = (reason: string): void => ctx.notice?.(rejectionText(ctx, { type: 'TrainAnimal', animalId: id, kind: 'war' }, reason));
    const creature = ctx.readers.entities.get(id, C.Creature);
    if (id === 0 || creature === undefined) { refuse('not_tame'); return; }
    const def = this.reader(ctx)?.def(creature.species);
    const trainable = def?.trainable ?? def?.flags['trainable'];
    if (typeof trainable !== 'string' || trainable === 'none') {
      refuse('not_trainable');
      return;
    }
    this.name.focused = false;
    this.trainChoice = { animalId: id, selected: 0 };
  }
  /** The status row's line for an animal sent to training: its name, or "1 of 12 dogs will be trained for war." */
  private sayTraining(ctx: PanelContext, id: EntityId, kind: 'war' | 'hunting'): void {
    const r = this.reader(ctx);
    const ids = this.selectedGroup(ctx);
    if (r === null || !ids.includes(id)) return;
    const animals = groupWords(ctx, r, ids);
    ctx.notice?.(ctx.strings.get(ids.length === 1 ? `ui.animals.to_training.${kind}` : `ui.animals.to_training.${kind}_of`, { animals }));
  }
  /** `Enter` on the choice: the row's first animal goes to training, and the status row says so, with how many the row holds. */
  finishTrain(ctx: PanelContext): Command | null {
    if (this.trainChoice === null) return null;
    const { animalId, selected } = this.trainChoice;
    this.trainChoice = null;
    const kind: 'war' | 'hunting' = selected === 0 ? 'war' : 'hunting';
    this.sayTraining(ctx, animalId, kind);
    return { type: 'TrainAnimal', animalId, kind };
  }
  /** `Shift+Enter` on the choice: every animal of the row goes to training, a command each, and the status row says how many. */
  finishTrainAll(ctx: PanelContext): Command[] {
    if (this.trainChoice === null) return [];
    const { animalId, selected } = this.trainChoice;
    const row = this.selectedGroup(ctx);
    const r = this.reader(ctx);
    if (r === null || row.length < 2 || !row.includes(animalId)) return [this.finishTrain(ctx)].filter((cmd) => cmd !== null);
    this.trainChoice = null;
    const kind: 'war' | 'hunting' = selected === 0 ? 'war' : 'hunting';
    ctx.notice?.(ctx.strings.get(`ui.animals.to_training.${kind}`, { animals: groupWords(ctx, r, row) }));
    return row.map((id) => ({ type: 'TrainAnimal', animalId: id, kind }));
  }
}

/**
 * `AssignPasture` for `ids`, every animal of a group together, with the status row's line for it: "2
 * cows to Pasture #1.", "2 cows off the pasture.", and in the alert colour when the pasture's grass
 * feeds fewer grazers than it will hold ("2 cows to Pasture #1: it feeds 0 of 6 grazers."). The
 * Animals panel's `[p]` and the pasture picker of a tame grazer's view in Look both say it so.
 */
export function assignPasture(ctx: PanelContext, ids: readonly EntityId[], zoneId: EntityId): Command[] {
  const r = ctx.readers.has('08') ? ctx.readers.of<AnimalsReader>('08') : null;
  if (r === null || ids.length === 0) return [];
  const animals = groupWords(ctx, r, ids);
  const feed = zoneId === 0 ? null : pastureFeed(ctx.readers, zoneId, ids);
  if (zoneId === 0) ctx.notice?.(ctx.strings.get('ui.animals.unpastured', { animals }));
  else if (feed !== null && overGrazed(feed) && ids.some((a) => r.def(ctx.readers.entities.get(a, C.Creature)?.species ?? 0)?.diet === 'grazer')) {
    ctx.notice?.(ctx.strings.get('ui.animals.pastured_over', { animals, pasture: zoneName(ctx, zoneId), fed: feed.supported, n: feed.grazers }), true);
  } else ctx.notice?.(ctx.strings.get('ui.animals.pastured', { animals, pasture: zoneName(ctx, zoneId) }));
  return ids.map((animalId) => ({ type: 'AssignPasture', animalId, zoneId }));
}

/**
 * A tame row's animals counted, as the line under the list and `[p]`'s notice say them: "2 sheep",
 * "8 cows", "1 cow" (the species' plural from `creatures.md` § Plurals), or an animal's own name.
 */
export function groupWords(ctx: PanelContext, r: AnimalsReader, ids: readonly EntityId[]): string {
  const creature = ctx.readers.entities.get(ids[0] ?? 0, C.Creature);
  const def = r.def(creature?.species ?? 0);
  if (creature !== undefined && named(creature.name, def)) return creature.name;
  const row = ctx.registry.table<{ id: string; name: string; plural?: string }>('creatures').byIndex(creature?.species ?? 0);
  return ids.length === 1 ? `1 ${def?.name ?? '?'}` : `${ids.length} ${speciesPlural(row)}`;
}

/** "the dog", or an animal by its own name. */
function theAnimal(ctx: PanelContext, r: AnimalsReader, id: EntityId): string {
  const creature = ctx.readers.entities.get(id, C.Creature);
  const def = r.def(creature?.species ?? 0);
  return creature !== undefined && named(creature.name, def) ? creature.name : ctx.strings.get('ui.creature.the_species', { species: def?.name ?? '?' });
}

/** Cages with nothing in them, to be had now. */
function freeCages(ctx: PanelContext): number {
  return ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').countAvailable({ type: ctx.registry.table('items').index('cage'), unoccupied: true }) : 0;
}

/** Whether merchants are at a depot, or on their way to one, so that what is for sale is led there (08 § Cages, *Sold*). */
function merchantsHere(ctx: PanelContext): boolean {
  const caravan = ctx.readers.has('20') ? ctx.readers.of<TradeReader>('20').activeCaravan() : null;
  return caravan !== null && SALE_STATES.includes(caravan.state);
}

/** What an animal for sale waits for: "for sale: goes when merchants come", or a cage. */
function saleWords(ctx: PanelContext, id: EntityId): string {
  if (shutInOf(ctx.readers, id) !== null) return ctx.strings.get('ui.animals.detail.sale.there');
  const job = ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11').byKey(cageAnimalKey(id)) : undefined;
  if ((job?.inputs[0]?.reserved.length ?? 0) === 0 && freeCages(ctx) === 0) return ctx.strings.get('ui.animals.detail.sale.cage');
  return ctx.strings.get(merchantsHere(ctx) ? 'ui.animals.detail.sale.go' : 'ui.animals.detail.sale.wait');
}

/** The Trained column's words: "training" while a training job exists (also for retraining), else war, hunting or ''. */
export function trainStatus(ctx: Pick<PanelContext, 'readers' | 'strings'>, id: EntityId, trained: string): string {
  if (ctx.readers.has('11')) {
    const job = ctx.readers.of<JobsReader>('11').byKey(trainKey(id));
    if (job !== undefined && job.state !== 'done' && job.state !== 'cancelled') return ctx.strings.get('ui.animals.training');
  }
  if (trained === 'war') return ctx.strings.get('ui.animals.trained_war');
  if (trained === 'hunting') return ctx.strings.get('ui.animals.trained_hunting');
  return '';
}

/**
 * A tame row in words (`panels.md` § Animals): how many and of what, bleeding or wounded, the
 * pasture, how fed, how many are pregnant, the training, the dwarf they are with and the slaughter
 * mark ("6 cows · pasture #1 · fed · 2 pregnant", "Bramble the dog · bleeding · no pasture").
 */
export function tameDetail(ctx: PanelContext, r: AnimalsReader, ids: readonly EntityId[]): string {
  const s = ctx.strings;
  const id = ids[0];
  if (id === undefined) return '';
  const creature = ctx.readers.entities.get(id, C.Creature);
  const tame = ctx.readers.entities.get(id, C.Tame);
  if (creature === undefined || tame === undefined) return '';
  const def = r.def(creature.species);
  const species = def?.name ?? '?';
  const parts: string[] = [];
  parts.push(named(creature.name, def) ? s.get('ui.animals.detail.named', { name: creature.name, species }) : groupWords(ctx, r, ids));
  // Its wounds next, where the two rows never cut them (17's `Body`).
  const hurt = hurtLevel(ctx.readers, id);
  if (hurt > 0) parts.push(s.get(hurt === 2 ? 'ui.animals.detail.bleeding' : 'ui.animals.detail.wounded'));
  const shut = shutInOf(ctx.readers, id);
  if (shut !== null) parts.push(s.get(`ui.animals.detail.${shut.kind}`));
  const pasture = r.pastureOf(id);
  parts.push(pasture === 0 ? s.get('ui.animals.detail.no_pasture')
    : s.get('ui.animals.detail.pasture', { n: zoneNumberOf(ctx, pasture) }));
  const fed = fedLevel(r, id, creature.species);
  if (fed !== null) parts.push(s.get(`ui.animals.fed.${fed}`));
  const now = ctx.readers.calendar.tick;
  const pregnant = ids.filter((a) => (ctx.readers.entities.get(a, C.Tame)?.pregnantUntil ?? 0) > now).length;
  if (pregnant > 0) parts.push(ids.length === 1 ? s.get('ui.animals.detail.pregnant') : s.get('ui.animals.detail.pregnant_n', { n: pregnant }));
  const status = trainStatus(ctx, id, tame.trained);
  if (status !== '') parts.push(s.get(status === s.get('ui.animals.training') ? 'ui.animals.detail.training' : tame.trained === 'war' ? 'ui.animals.detail.trained_war' : 'ui.animals.detail.trained_hunting'));
  if (tame.assignedTo !== 0) parts.push(s.get('ui.animals.detail.with', { name: ctx.readers.entities.get(tame.assignedTo, C.Creature)?.name ?? '' }));
  if (tame.slaughter) parts.push(s.get('ui.animals.detail.slaughter'));
  if (tame.forSale === true) parts.push(saleWords(ctx, id));
  return parts.join(' · ');
}

/** A pasture's number among the pastures (14 § Names and numbers); 0 with no buildings reader. */
function zoneNumberOf(ctx: PanelContext, id: EntityId): number {
  const b = buildings(ctx);
  return b === null ? 0 : zoneNumber(b, id);
}

/** The wild animals the map draws: one on a tile not yet discovered is neither listed nor counted (Units › All's rule). */
function shownWild(ctx: PanelContext, r: AnimalsReader): EntityId[] {
  return r.wildList().filter((id) => creatureShown(ctx.readers, id));
}

/** The rows of the tabs, the same on every tab. */
const TAB_ROWS = 2;
/** The rows the list of animals keeps over the one of who gets it. */
const OWNER_LIST_ROWS = 14;
/** Where the Bestiary's count stands beside its tab, in cells. */
const KNOWN_COL = 14;

/** `[1] Tame (7)  [2] Wild (9)`, and under them `[3] Bestiary` with how many kinds are known, dim; the open tab's name in the value colour. */
function drawTabs(s: Surface, col: number, row: number, width: number, panel: AnimalsPanel, ctx: PanelContext, r: AnimalsReader): void {
  const names = [
    ctx.strings.get('ui.animals.tab_tame', { tame: r.tameList().length }),
    ctx.strings.get('ui.animals.tab_wild', { wild: shownWild(ctx, r).length }),
    ctx.strings.get('ui.bestiary.tab'),
  ];
  let at = col;
  names.forEach((name, k) => {
    const y = k === 2 ? row + 1 : row;
    if (k === 2) at = col;
    at += captionButtons(s, at, y, name, [ownKeyRun(ctx, String(k + 1))], { fg: panel.tab === k ? s.theme.value : s.theme.key, width: col + width - at }) + 2;
  });
  const { known, total } = bestiaryCount(ctx);
  label(s, Math.max(at - 1, col + KNOWN_COL), row + 1, ctx.strings.get('ui.bestiary.known', { known, total }), { fg: s.theme.dim, keys: false });
}

export function drawAnimalsPanel(s: Surface, rect: Rect, panel: AnimalsPanel, ctx: PanelContext): void {
  const r = panel.reader(ctx); if (r === null) return;
  const col = rect.col + 1; const width = rect.cols - 2;
  drawTabs(s, col, rect.row, width, panel, ctx, r);
  if (panel.tab === 2) {
    panel.bestiary.draw(s, { ...rect, row: rect.row + TAB_ROWS, rows: rect.rows - TAB_ROWS }, ctx);
    return;
  }
  const groups = panel.groups(ctx);
  const str = ctx.strings;
  // One still in its crate stands in no pasture, whatever it was given: the line under the list says which.
  const pastureText = (id: EntityId): string => {
    const shut = shutInOf(ctx.readers, id);
    return shut !== null ? str.get(`ui.animals.${shut.kind}`) : r.pastureOf(id) === 0 ? '—' : `#${zoneNumberOf(ctx, r.pastureOf(id))}`;
  };
  // The selected tame row in words, under the list: what the columns say, and what they do not.
  const chosen = panel.tab === 0 ? groups[Math.min(panel.list.selected, groups.length - 1)] : undefined;
  // The picker is for the selected row's animals: another row chosen closes it.
  const pastures = panel.pastureChoice.animalId === 0 ? [] : panel.pastureChoice.options(ctx);
  if (panel.pastureChoice.animalId !== 0 && !(chosen ?? []).includes(panel.pastureChoice.animalId)) panel.pastureChoice.close();
  const unarmed = panel.tab === 1 && groups.length > 0 && ctx.readers.has('09') && !ctx.readers.of<ForagingReader>('09').armed();
  const wildSpecies = panel.tab === 1 ? ctx.readers.entities.get(panel.selected(ctx), C.Creature)?.species : undefined;
  const fierce = wildSpecies === undefined ? null : fierceLine(ctx, wildSpecies);
  const detail = unarmed ? wrapText(str.get('ui.animals.hunt_why'), width, 2) : fierce !== null ? wrapText(fierce, width, FIERCE_ROWS) : chosen === undefined ? [] : wrapText(tameDetail(ctx, r, chosen), width, TAME_DETAIL_ROWS);
  // A bleeding row's words are drawn in the alert colour.
  const detailFg = chosen !== undefined && hurtLevel(ctx.readers, chosen[0] ?? 0) === 2 ? s.theme.alert : s.theme.dim;
  // `[p]`'s picker takes the actions' place, with a row for each choice, its prompt and its keys.
  const giving = panel.tab === 0 && groups.length > 0 && (chosen ?? []).includes(panel.ownerChoice.animalId) ? panel.ownerChoice.options(ctx).length : 0;
  if (giving === 0) panel.ownerChoice.close();
  const picking = panel.tab === 0 && panel.pastureChoice.animalId !== 0 && groups.length > 0;
  const below = giving > 0 ? Math.max(8, Math.min(giving + 3, rect.rows - OWNER_LIST_ROWS)) : picking ? Math.max(8, pastures.length + 4) : panel.tab === 0 ? 8 : 7;
  const height = Math.max(2, rect.rows - below - detail.length - (TAB_ROWS - 1));
  const top = rect.row + TAB_ROWS;
  const cells = groups.map((ids) => {
    const id = ids[0] as EntityId;
    const creature = ctx.readers.entities.get(id, C.Creature);
    const tame = ctx.readers.entities.get(id, C.Tame);
    const def = r.def(creature?.species ?? 0);
    const species = def?.name ?? '?';
    if (tame === undefined) {
      const count = r.bySpecies(creature?.species ?? 0, true).filter((other) => creatureShown(ctx.readers, other)).length;
      const hunt = ctx.readers.has('09') && ctx.readers.of<ForagingReader>('09').isHuntable(creature?.species ?? 0);
      return [`${species} ×${count}`, !hunt ? str.get('ui.animals.hunt_off') : ctx.readers.of<ForagingReader>('09').armed() ? huntWord(ctx.readers, str, creature?.species ?? 0) : str.get('ui.animals.hunt_unarmed'), wildWhere(ctx, id), wildDoing(ctx, r, id)];
    }
    // A wounded row starts with the status bar's wounded mark, where no cut reaches it.
    const mark = hurtLevel(ctx.readers, id) > 0 ? str.get('ui.animals.hurt_mark') : '';
    const animal = mark + (named(creature?.name ?? '', def) ? `${species} ${creature?.name ?? ''}` : ids.length > 1 ? `${species} ×${ids.length}` : species);
    return [animal, pastureText(id), fedBar(fedLevel(r, id, creature?.species ?? 0)), trainStatus(ctx, id, tame.trained)];
  });
  const longest = (k: number): number => Math.max(0, ...cells.map((row) => Array.from(row[k] ?? '').length));
  const doingCols = Math.max(WILD_DOING_COLS, longest(3));
  const whereCols = Math.max(WILD_WHERE_COLS, longest(2) + 1);
  const speciesCols = Math.max(WILD_SPECIES_COLS, width - WILD_HUNT_COLS - whereCols - doingCols - (groups.length > height - 1 ? 1 : 0));
  table(s, { col, row: top, cols: width, rows: height },
    panel.tab === 0
      ? [{ title: str.get('ui.animals.col.animal'), width: ANIMAL_COLS, mark: true, keepLast: true }, { title: str.get('ui.animals.col.pasture'), width: PASTURE_COLS }, { title: str.get('ui.animals.col.fed'), width: FED_LEVELS + 1 }, { title: str.get('ui.animals.col.trained'), width: 9 }]
      : [{ title: str.get('ui.animals.col.species'), width: speciesCols, mark: true, keepLast: true }, { title: str.get('ui.animals.col.hunt'), width: WILD_HUNT_COLS },
        { title: str.get('ui.animals.col.where'), width: whereCols }, { title: str.get('ui.animals.col.state'), width: doingCols }],
    cells, panel.list, (i) => {
      // A Wild row goes to its animal, as a click on a dwarf's row in a list chooses it.
      if (i !== panel.list.selected) panel.closeEditors();
      panel.follow = 0;
      panel.list.selected = i;
      if (panel.tab === 1) panel.goTo(ctx, i);
    });
  // Graphics mode: each row's species as a picture in the blank cell before it.
  listIcons(s, rect.col, top + 1, height - 1, panel.list.scroll, groups.length,
    (index) => creatureIcon(ctx.registry, ctx.readers.entities.get(groups[index]?.[0] ?? 0, C.Creature)?.species ?? -1));
  // Graphics mode: each fed meter is a bar over its `▓░` cells, as a creature's needs are.
  if (panel.tab === 0 && graphics(s)) {
    for (let k = 0; k < height - 1 && panel.list.scroll + k < groups.length; k += 1) {
      const id = groups[panel.list.scroll + k]?.[0] ?? 0;
      const level = fedLevel(r, id, ctx.readers.entities.get(id, C.Creature)?.species ?? 0);
      if (level !== null) s.mark({ kind: 'bar', rect: { col: col + FED_COL, row: top + 1 + k, cols: FED_LEVELS, rows: 1 }, value: level, max: FED_LEVELS, tone: 'need' });
    }
  }
  // An empty tab says so under its header, and its actions, with no row to act on, are dim words.
  if (groups.length === 0) wrapLabel(s, col, top + 1, str.get(panel.tab === 0 ? 'ui.animals.empty_tame' : 'ui.animals.empty_wild'), { fg: s.theme.dim, width, maxRows: height - 1, keys: false });
  let row = top + height;
  for (const line of detail) { label(s, col, row, line, { fg: detailFg, width, keys: false }); row += 1; }
  separator(s, col, row, width); row += 1;
  if (groups.length === 0) {
    panel.closeEditors();
    const idle = (text: string): void => { label(s, col, row, text, { fg: s.theme.dim, width, keys: false, relabel: true }); row += 1; };
    if (panel.tab === 0) {
      idle(str.get('ui.animals.actions1'));
      idle(str.get('ui.animals.actions2'));
      idle(`${acceleratorLabel('t', ctx.shiftLetters)} ${str.get('ui.animals.train')}  ${acceleratorLabel('d', ctx.shiftLetters)} ${str.get('ui.animals.sell')}`);
    } else idle(str.get('ui.animals.hunt_keys'));
    return;
  }
  if (panel.tab === 0) {
    if (giving > 0) {
      drawOwnerChoice(s, { col: rect.col, row, cols: rect.cols, rows: rect.row + rect.rows - row }, ctx, panel.ownerChoice, theAnimal(ctx, r, panel.ownerChoice.animalId),
        (cmd) => { if (cmd !== null) ctx.submit(cmd); });
    } else if (picking) {
      // A click on a row chooses as `Enter` does: the highlight follows the animals.
      drawPastureChoice(s, { col: rect.col, row, cols: rect.cols, rows: rect.row + rect.rows - row }, ctx, panel.pastureChoice,
        (cmds) => { for (const cmd of cmds) ctx.submit(cmd); }, (index) => panel.choosePasture(ctx, index));
    } else if (panel.capEditor !== null) {
      const editor = panel.capEditor;
      // The cap is a number field: its keys, and so its captions, are not rebound.
      asWritten(s, () => {
        label(s, col, row, editor.herd === undefined ? ctx.strings.get('ui.animals.cap') : ctx.strings.get('ui.animals.slaughter_how_many', { animals: groupWords(ctx, r, editor.herd) }), { width }); row += 1;
        numberField(s, col, row, editor.value, delta => panel.adjustCap(delta), { ...panel.capRange(), width: 3 }); row += 1;
        const n = button(s, col, row, 'Enter', ctx.strings.get(editor.herd === undefined ? 'ui.animals.cap_set' : 'ui.animals.slaughter'), () => panel.finishCap(ctx));
        button(s, col + n + 1, row, 'Esc', ctx.strings.get('ui.text_input.cancel'), () => { panel.capEditor = null; }); row += 1;
        label(s, col, row, ctx.strings.get('ui.animals.cap_keys'), { width });
      });
    } else if (panel.trainChoice !== null) {
      label(s, col, row, ctx.strings.get('ui.animals.train_prompt'), { fg: s.theme.key, width }); row += 1;
      const labels = [ctx.strings.get('ui.animals.war'), ctx.strings.get('ui.animals.hunting')] as const;
      for (let i = 0; i < labels.length; i += 1) {
        const selected = panel.trainChoice.selected === i;
        const cells = { col, row, cols: width, rows: 1 };
        label(s, col, row, `${selected ? '▶ ' : '  '}${labels[i]}`, { fg: selected ? s.theme.value : s.theme.text, width });
        if (selected) s.invert(cells);
        // Graphics mode: the training on brass when chosen, its picture (war, hunting) in the blank before it.
        rowMark(s, cells, selected);
        cellIcon(s, col - 1, row, i === 0 ? 'icon:status/hostiles' : 'icon:labor/hunting');
        const idx = i as 0 | 1;
        s.hit(cells, () => {
          if (panel.trainChoice !== null) panel.trainChoice.selected = idx;
          const cmd = panel.finishTrain(ctx);
          if (cmd) ctx.submit(cmd);
        });
        row += 1;
      }
      const n = button(s, col, row, 'Enter', ctx.strings.get('ui.animals.train'), () => { const cmd = panel.finishTrain(ctx); if (cmd) ctx.submit(cmd); });
      button(s, col + n + 1, row, 'Esc', ctx.strings.get('ui.text_input.cancel'), () => { panel.trainChoice = null; }); row += 1;
      const many = panel.selectedGroup(ctx).length;
      if (many > 1) captionButtons(s, col, row, ctx.strings.get('ui.animals.train_all', { n: many }), [() => { for (const cmd of panel.finishTrainAll(ctx)) ctx.submit(cmd); }], { width });
    } else {
      // The panel's letters come before the panel letters; slaughter stays on `Shift` (D-253).
      // Every action row is clickable (`panels.md`): each piece does what its key does, or nothing with no animal selected.
      const one = panel.selected(ctx) !== 0;
      captionButtons(s, col, row, ctx.strings.get('ui.animals.actions1'), [one ? ownKeyRun(ctx, 'p') : null, one ? ownKeyRun(ctx, 's', true) : null], { width }); row += 1;
      captionButtons(s, col, row, ctx.strings.get('ui.animals.actions2'), [() => panel.startCap(ctx), one ? ownKeyRun(ctx, 'a') : null, one ? ownKeyRun(ctx, 'n') : null], { width }); row += 1;
      const trained = button(s, col, row, acceleratorLabel('t', ctx.shiftLetters).slice(1, -1), ctx.strings.get('ui.animals.train'), () => panel.startTrain(ctx));
      button(s, col + trained + 2, row, acceleratorLabel('d', ctx.shiftLetters).slice(1, -1), ctx.strings.get('ui.animals.sell'), () => panel.sell(ctx)); row += 1;
      const species = ctx.readers.entities.get(panel.selected(ctx), C.Creature)?.species;
      if (species !== undefined) {
        const text = panel.name.focused ? ctx.strings.get('ui.animals.name_prompt') : ctx.strings.get('ui.animals.cap_line', { n: r.breedingCap(species) });
        label(s, col, row, text, { width });
        // 08 § Breeding: with the grazers and their unborn young as many as every pasture feeds, none
        // is conceived; the line under the cap says so in the alert colour, and why.
        const stopped = r.def(species)?.diet === 'grazer' && !panel.name.focused ? breedingStoppedText(ctx.strings, pasturesFeed(ctx.readers)) : null;
        const room = Math.min(2, rect.row + rect.rows - 1 - row);
        if (stopped !== null && room > 0) {
          for (const line of wrapText(stopped, width, room)) {
            row += 1;
            label(s, col, row, line, { width, fg: s.theme.alert });
          }
        }
      }
      if (panel.name.focused) textField(s, col + 6, row, Math.max(1, width - 10), panel.name);
    }
  } else {
    captionButtons(s, col, row, ctx.strings.get('ui.animals.wild_keys'), [panel.selected(ctx) !== 0 ? ownKeyRun(ctx, 'h') : null, () => { panel.goTo(ctx); }], { width });
  }
}
