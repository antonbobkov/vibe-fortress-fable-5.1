/**
 * The embark screen: `04-implementation/ui-screens/embark.md`, `02-systems/02-embark-and-loadout.md`
 * § Presets, § Player-facing behavior, `03-content/embark-catalog.md`, and the `embark` keys of
 * `ui-keymap-and-screens.md` (`1` `2` `3` tabs, `+` `-` adjust, `0` clear, `r` reroll, `n` rename,
 * `p` presets, `l` loadouts, `Enter` Embark; `/` finds, § Finding things of the wireframe).
 *
 * Every list keeps one fixed order whatever is chosen (§ Choosing of the wireframe): what is not
 * chosen is grey, a press on a row adds one, a right press takes one away.
 *
 * The screen edits an {@link EmbarkSession} only through the session's commands (`SetSkill`,
 * `RerollDwarf`, `RenameDwarf`, `SetSupply`, `ApplyPreset`, `SetFortressName`, `ConfirmEmbark`),
 * so the budget and skill rules are the session's. "Embark is disabled while over budget and shows
 * why." Purchases are listed and priced here; they materialize in the wagon with M2 (T-M2-08).
 */

import { ATTRIBUTE_MAX, EMBARK_SKILL_MAX_PER_SKILL, EMBARK_SKILL_POINTS_PER_DWARF, MIN_VIEW_COLS, SKILL_MAX_LEVEL } from '@core/constants';
import type { Attributes } from '@core/components';
import type { Registry } from '@core/registry';
import type { KeyPress } from '@platform/input';
import type { Rgb } from '@render/palette';
import {
  EMBARK_REROLL_COST,
  EMBARK_TESTING_MAX_COUNT,
  EmbarkSession,
  TESTING_PRESET,
  TESTING_PRESET_ID,
  skillPoints,
  suppliesTotal,
  type EmbarkCommand,
  type EmbarkHistory,
  type EmbarkPresetRow,
} from '@systems/embark';
import { DRAFT_ROWS, TestingDraft, testingStep } from './embark-testing';
import { applyLoadout, lacksMaterial, loadoutOf, loadoutTotal, type LoadoutResult, type SavedLoadout, type SiteSignature } from '@systems/embark';
import { bringsOf, startingWorkshops } from '@systems/workshops';
import { CRAFT_KNOWN_LEVEL } from '@systems/workshops/constants';
import { EMBARK_DEFAULT_PRESET, EMBARK_HINT_SECONDS, EMBARK_PRESET_SPACING, EMBARK_PRESETS_WIDTH, EMBARK_REPEAT_FIRST_MS, EMBARK_REPEAT_MS, EMBARK_WHEEL_ROWS, UI_NORMAL_SPACING, UI_COMPACT_SPACING } from '../constants';
import type { KeyContext, Keymap } from '../keymap';
import { clickHit, type CellPointer, type CellWheel, type Screen } from '../screen';
import { scarceText } from '../site-words';
import type { Strings } from '../strings';
import type { Rect } from '@render/cellbuffer';
import type { Surface } from '../surface';
import {
  bar,
  button,
  captionButtons,
  clampList,
  dropdown,
  dropdownKey,
  drawnCols,
  editText,
  normalizeName,
  label,
  numberField,
  scrollTrack,
  separator,
  tabs,
  TAB_ICON_COLS,
  type TabSpec,
  textField,
  type DropdownOption,
  type DropdownState,
  type ListState,
  type NumberOptions,
  type TextFieldState,
} from '../widgets';
import { LoadoutsPanel, type LoadoutLibrary } from './embark_loadouts';
import { findMatches, levelBoxes, linePicture, markDwarfPortrait, markLinePicture, markRow, offColour, presetSummary, skillSummary } from './embark_lists';
import type { TextInputSpec } from './text_input';
import { capitalize, wrapText } from '../messages';
import { buildingIcon, drawIcon } from '../panels/building';

/** One row of `embarkCatalog` as the screen reads it (`category` and `note`: docs/03-content/embark-catalog.md). */
export interface CatalogRow {
  readonly id: string;
  readonly entry: string;
  readonly price: number;
  readonly max: number;
  readonly species?: string;
  readonly sex?: number;
  readonly condition?: string;
  readonly note?: string;
  readonly category?: string;
  /** The item and its material (a supply line), for its picture in graphics mode. */
  readonly item?: string;
  readonly material?: string;
}

interface SkillRow {
  readonly id: string;
  readonly name: string;
  readonly embark?: boolean;
}

interface TraitRow {
  readonly id: string;
  readonly name: string;
}

/** The supply groups of `embark-catalog.md`, in the document's order; animals have their own tab. */
export const SUPPLY_CATEGORIES = ['tools', 'food', 'drink', 'seeds', 'materials', 'furniture'] as const;

/** The Supplies tab's views in the bar's order: the whole catalog, each group, and every chosen line; the first and the last hold animals too. */
export const SUPPLY_VIEWS = ['all', ...SUPPLY_CATEGORIES, 'chosen'] as const;
export const ALL_VIEW = 0;
export const CHOSEN_VIEW = SUPPLY_VIEWS.length - 1;

/** The attributes in the wireframe's order. */
const ATTRIBUTES: readonly (keyof Attributes)[] = ['str', 'agi', 'tou', 'end', 'wil', 'wit', 'cha'];
/** Graphics mode: the Dwarves, Supplies and Animals tabs' icons; the testing Items tab has none. */
const EMBARK_TAB_ICONS: readonly string[] = ['icon:panel/units', 'icon:panel/stocks', 'icon:panel/animals'];
/** The side of a supply or animal line's picture in graphics mode, in cells: the line is as many rows tall (24 › Marks, Icon). */
const SUPPLY_PICTURE = 2;

/** A supply or animal line's name's columns on 80 columns. */
const SUPPLY_NAME_COLS = 26;
/** The cells a line keeps after its name: its price, its count's field and its cost. */
const SUPPLY_TAIL_COLS = 29;
/** A supply or animal line's columns whole, its group's name included: what a press adds to, and its highlight in graphics mode. */
const SUPPLY_LINE_COLS = 75;
/** Where a line's "4 at most" stands past its number, when its group's name comes before it. */
const SUPPLY_FULL_MIXED = 21;
/** A skill's name's columns: the mark, the icon's blank and the name. */
const SKILL_NAME_COLS = 18;

/** The Dwarves tab's party list's columns; on the large-text grid it narrows to leave the detail {@link NARROW_DETAIL_COLS}. */
const DWARF_LIST_COLS = 30;
/** The detail's least columns on the large-text grid: a skill's name (18) and its points' field. */
const NARROW_DETAIL_COLS = 29;
/** The supplies tab's hint lines, in the order they turn over (`ui-screens/embark.md`). */
const EMBARK_HINTS: readonly string[] = ['ui.embark.hint', 'ui.embark.hint_beasts', 'ui.embark.hint_linen'];

/** Fortress names are 1–32 characters (`command-catalog.md` `RenameFortress`). */
export const FORTRESS_NAME_MAX = 32;

/** The temperature bands of `01` § Biomes, for a catalog `condition` ("only when the region is frozen or cold"). */
export function temperatureBand(tempC: number): 'frozen' | 'cold' | 'temperate' | 'warm' | 'hot' {
  if (tempC < -5) return 'frozen';
  if (tempC < 5) return 'cold';
  if (tempC < 18) return 'temperate';
  if (tempC <= 26) return 'warm';
  return 'hot';
}

/** Whether a catalog entry's `condition` holds for a region; an entry without one always does. */
export function conditionHolds(condition: string | undefined, tempC: number): boolean {
  if (condition === undefined) return true;
  const m = /only when the region is ([a-z]+(?: or [a-z]+)*)/.exec(condition);
  if (m === null) return true;
  const bands = (m[1] as string).split(' or ');
  return bands.includes(temperatureBand(tempC));
}

/** `1,600`: marks are shown with a thousands separator (24 § Panels: "`1,250 ☼`"). */
export function marks(n: number): string {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export interface EmbarkHost {
  embark(session: EmbarkSession): void;
  back(): void;
  /** 24 § Confirmations: the modal dialog; without it the screen embarks as asked. */
  confirm?(id: string, params: Readonly<Record<string, string | number>>, answer: (yes: boolean) => void): void;
  /** Real time in milliseconds, for the hint line that alternates every few seconds. */
  now?(): number;
  /** The saved loadouts (`02` § Loadouts); without them the screen offers none. */
  loadouts?: LoadoutLibrary;
  /** The `text_input` dialog, for a loadout's name. */
  prompt?(spec: TextInputSpec, answer: (text: string | null) => void): void;
  /**
   * The preset of the last embark (`embark.md` § Presets menu): the screen opens with it applied
   * when it is a known preset, and with the default otherwise.
   */
  preset?: string;
  /** On Embark, the preset to remember for the next embark: the testing preset in testing mode. */
  rememberPreset?(id: string): void;
  /** The fortresses that have ended on the world (`02` § Party generation); without it, none. */
  history?: EmbarkHistory;
  /**
   * The new game studies (12 § Studies, `STUDIES_AT_EMBARK`): the screen says what a skill at
   * `CRAFT_KNOWN_LEVEL` brings and what the party and each preset bring (`02` § Player-facing
   * behavior). Without it, and in testing mode, it says nothing of studies.
   */
  studies?: boolean;
}

/** A workshop type the party brings, and the dwarves who bring it, in the party's order. */
export interface PartyBrings {
  readonly workshop: string;
  readonly dwarves: readonly string[];
}

/** The presets menu's last option, which opens the saved loadouts panel. */
export const LOADOUTS_OPTION = '@loadouts';
/** The presets menu's option that empties the party's skills and the wagon. */
export const START_OVER_OPTION = '@startover';

/** What the party's supply list lacks for a working start (D-U3). */
export interface MissingSupplies {
  readonly pick: boolean;
  readonly axe: boolean;
  readonly food: boolean;
  readonly drink: boolean;
}

export interface EmbarkRegion {
  readonly name: string;
  readonly peril: number;
  readonly tempC: number;
  /** What the site has and lacks: the supplies page says what is scarce there. */
  readonly signature?: SiteSignature;
}

type Focus = 'party' | 'skills' | 'items' | 'name' | 'rename' | 'filter';

const inside = (r: Rect, p: { readonly col: number; readonly row: number }): boolean => p.col >= r.col && p.col < r.col + r.cols && p.row >= r.row && p.row < r.row + r.rows;

export class EmbarkScreen implements Screen {
  readonly id = 'embark' as const;

  /** The confirmation's keys while "Replace your changes" asks, the list keys while the presets dropdown is open. */
  translatedKeys(): readonly KeyContext[] { return this.pendingPreset !== null ? ['confirm'] : this.presets.open || this.loadouts?.open === true ? ['panel'] : []; }
  captionKeys(): readonly KeyContext[] { return ['embark', 'panel', 'confirm']; }
  readonly session: EmbarkSession;
  tab = 0;
  /** How many times the tab changed: each change turns the alternating hint line. */
  private tabChanges = 0;
  focus: Focus = 'party';
  category = 0;
  readonly party: ListState = { selected: 0, scroll: 0 };
  readonly skills: ListState = { selected: 0, scroll: 0 };
  readonly items: ListState = { selected: 0, scroll: 0 };
  readonly fortressName: TextFieldState;
  readonly rename: TextFieldState = { value: '', focused: false, maxLength: 32 };
  readonly filter: TextFieldState = { value: '', focused: false, maxLength: 20 };
  /** The Dwarves tab's find field, over the skill list (`/` on that tab). */
  readonly skillFind: TextFieldState = { value: '', focused: false, maxLength: 20 };
  /** Why the last key did nothing ("No skill points left …"), shown on the keys line until the next key. */
  flash: string | null = null;
  /** The rows each list showed when last drawn, for the wheel and `PageUp` `PageDown`. */
  private readonly shown = { party: 1, skills: 1, items: 1 };
  readonly presets: DropdownState = { open: false, highlighted: 0 };
  /** A preset waiting for the "replace your changes" confirmation. */
  pendingPreset: string | null = null;
  /** Anything edited since the last preset (or since the screen opened). */
  edited = false;
  private last: Surface | null = null;
  /** Where a right press takes one away, as last drawn: each row's cells and what it lowers. */
  private lowering: { readonly rect: Rect; readonly run: () => void }[] = [];
  /** A press held on a row: what it repeats, the cells it must stay over, and when it acts next. */
  private held: { readonly rect: Rect; readonly run: () => boolean; at: number } | null = null;
  /** Lines taken to 0 in the Chosen view, which stay in it until the hand leaves the list (§ Choosing). */
  private readonly keptChosen = new Set<string>();
  /** The cells of the supply or animal list as last drawn. */
  private itemArea: Rect | null = null;
  private readonly catalog: CatalogRow[];
  /** The skills offered in normal play (`embark` not `no`). */
  private readonly embarkSkillRows: SkillRow[];
  /** Every skill, for testing mode. */
  private readonly allSkillRows: SkillRow[];
  /** Testing mode's Items tab: the item being made and the free lines (`02` § Testing mode). */
  readonly draft: TestingDraft;
  private readonly traitNames: Map<string, string>;
  private readonly presetRows: EmbarkPresetRow[];
  /** The saved loadouts panel, when the host keeps loadouts. */
  readonly loadouts: LoadoutsPanel | null;

  constructor(
    private readonly registry: Registry,
    worldSeed: string,
    readonly region: EmbarkRegion,
    private readonly host: EmbarkHost,
    private readonly keymap: Keymap,
    private readonly strings: Strings,
  ) {
    this.session = new EmbarkSession(registry, worldSeed, region.peril, host.history);
    this.fortressName = { value: this.session.fortressName, focused: false, maxLength: FORTRESS_NAME_MAX };
    const catalog = registry.table<CatalogRow>('embarkCatalog');
    this.catalog = catalog.ids().map((id) => catalog.byId(id) as CatalogRow);
    const skills = registry.table<SkillRow>('skills');
    this.allSkillRows = skills
      .ids()
      .map((id) => skills.byId(id) as SkillRow)
      .sort((a, b) => a.name.localeCompare(b.name));
    this.embarkSkillRows = this.allSkillRows.filter((row) => row.embark !== false);
    this.draft = new TestingDraft(registry);
    const traits = registry.table<TraitRow>('personality');
    this.traitNames = new Map(traits.ids().map((id) => [id, (traits.byId(id) as TraitRow).name]));
    const presets = registry.table<EmbarkPresetRow>('embarkPresets');
    this.presetRows = presets.ids().map((id) => presets.byId(id) as EmbarkPresetRow);
    // `02` § Presets: "The screen opens with `balanced` applied" (D-U3, audit Q1), or with the
    // last embark's preset (T-672).
    const last = host.preset;
    if (last !== undefined && (last === TESTING_PRESET_ID || presets.has(last))) this.applyPreset(last);
    else if (presets.has(EMBARK_DEFAULT_PRESET)) this.applyPreset(EMBARK_DEFAULT_PRESET);
    const library = host.loadouts;
    this.loadouts = library === undefined ? null : new LoadoutsPanel({
      library,
      current: () => loadoutOf(this.session),
      load: (loadout) => this.chooseLoadout(loadout),
      total: (loadout) => loadoutTotal(registry, loadout),
      budget: () => this.session.budget(),
      ...(host.prompt === undefined ? {} : { prompt: (spec, answer) => host.prompt?.(spec, answer) }),
      ...(host.confirm === undefined ? {} : { confirm: (id, params, answer) => host.confirm?.(id, params, answer) }),
    }, keymap, strings);
  }

  // ---------- state ----------

  apply(cmd: EmbarkCommand): boolean {
    const r = this.session.apply(cmd);
    if (r.ok && cmd.type !== 'ApplyPreset' && cmd.type !== 'ConfirmEmbark' && cmd.type !== 'SetEmbarkMode') this.edited = true;
    return r.ok;
  }

  /** Testing mode (`02` § Testing mode): no budget, any dwarves, skills and items. */
  get testing(): boolean {
    return this.session.testing;
  }

  /** The screen says what skills bring (12 § Studies, Brought): a new game that studies, outside testing mode. */
  get showsBrings(): boolean {
    return this.host.studies === true && !this.testing;
  }

  /** A workshop type's name ("mechanic's workshop"). */
  private workshopName(id: string): string {
    return this.registry.table<{ id: string; name: string }>('buildings').byId(id)?.name ?? id;
  }

  /** Workshop types as a list: "the smelter and the wood furnace", or without `the` "carpenter's workshop, kitchen and still". */
  workshopList(ids: readonly string[], the = true): string {
    const s = this.strings;
    const names = ids.map((id) => (the ? s.get('ui.embark.the', { name: this.workshopName(id) }) : this.workshopName(id)));
    if (names.length <= 1) return names[0] ?? '';
    return `${names.slice(0, -1).join(s.get('ui.embark.list_comma'))}${s.get('ui.embark.list_and')}${names[names.length - 1] as string}`;
  }

  /**
   * What a skill at a level says beside its bar while the screen {@link showsBrings}: "brings the
   * mechanic's workshop" at `CRAFT_KNOWN_LEVEL` or more, "at 5: the kennel" below it, the workshops
   * in the buildings table's order; null for a skill that brings nothing.
   */
  skillBrings(skill: string, level: number): { text: string; brings: boolean; workshops: readonly string[] } | null {
    if (!this.showsBrings) return null;
    const buildings = this.registry.table('buildings');
    const workshops = bringsOf(this.registry, skill, Math.max(level, CRAFT_KNOWN_LEVEL)).sort((x, y) => buildings.index(x) - buildings.index(y));
    if (workshops.length === 0) return null;
    const list = this.workshopList(workshops);
    return level >= CRAFT_KNOWN_LEVEL
      ? { text: this.strings.get('ui.embark.brings', { workshops: list }), brings: true, workshops }
      : { text: this.strings.get('ui.embark.would_bring', { level: CRAFT_KNOWN_LEVEL, workshops: list }), brings: false, workshops };
  }

  /** The workshop types the skills bring, in the buildings table's order (`dwarf` groups a preset's skills). */
  private brought(skills: readonly { readonly dwarf: string; readonly skill: string; readonly level: number }[]): PartyBrings[] {
    const by = new Map<string, string[]>();
    for (const { dwarf, skill, level } of skills) {
      for (const workshop of bringsOf(this.registry, skill, level)) {
        const dwarves = by.get(workshop) ?? [];
        if (!dwarves.includes(dwarf)) dwarves.push(dwarf);
        by.set(workshop, dwarves);
      }
    }
    const buildings = this.registry.table('buildings');
    return [...by].sort((a, b) => buildings.index(a[0]) - buildings.index(b[0])).map(([workshop, dwarves]) => ({ workshop, dwarves }));
  }

  /** What the party brings as it stands (12 § Studies, Brought): each workshop type and its dwarves. */
  partyBrings(): PartyBrings[] {
    return this.brought(this.session.party.flatMap((d) => Object.entries(d.skills).map(([skill, level]) => ({ dwarf: d.name, skill, level }))));
  }

  /** What a preset's party brings: the workshop types, in the buildings table's order. */
  presetBrings(preset: EmbarkPresetRow): string[] {
    return this.brought(preset.skills.map((k) => ({ dwarf: String(k.dwarf), skill: k.skill, level: k.level }))).map((b) => b.workshop);
  }

  /** The skills the Dwarves tab lists: every skill in testing mode, the embark skills otherwise. */
  get skillRows(): readonly SkillRow[] {
    return this.testing ? this.allSkillRows : this.embarkSkillRows;
  }

  /** The tab count: the Items tab exists only in testing mode. */
  tabCount(): number {
    return this.testing ? 4 : 3;
  }

  /**
   * `t`: testing mode on keeps the loadout and lifts the limits; off goes back to the default
   * preset, asking first when anything was edited.
   */
  toggleTesting(): void {
    if (!this.testing) {
      this.setMode('testing');
      return;
    }
    this.choosePreset(EMBARK_DEFAULT_PRESET);
  }

  /** The mode's skill list is longer or shorter: the cursor keeps its skill. */
  private setMode(mode: 'normal' | 'testing'): void {
    const change = (): void => void this.session.apply({ type: 'SetEmbarkMode', mode });
    if (this.tab === 0) this.keepCursor(change);
    else change();
  }

  /** `a` on the Dwarves tab: a new dwarf with no skills, selected. */
  addDwarf(): void {
    if (this.apply({ type: 'AddDwarf' })) this.party.selected = this.session.party.length - 1;
  }

  /** `x` on the Dwarves tab: the selected dwarf leaves the party. */
  removeDwarf(): void {
    this.apply({ type: 'RemoveDwarf', dwarf: this.party.selected });
  }

  /** `*`: every dwarf takes the selected dwarf's level in the selected skill. */
  skillAll(): void {
    const skill = this.visibleSkills()[this.skills.selected];
    const d = this.session.party[this.party.selected];
    if (skill === undefined || d === undefined) return;
    this.apply({ type: 'SetSkillAll', skill: skill.id, level: d.skills[skill.id] ?? 0 });
  }

  /** `a` on the Items tab: the item being made joins the free lines. */
  addItem(): void {
    this.apply({ type: 'AddItem', line: this.draft.line() });
  }

  count(entry: string): number {
    return this.session.supplies.find((l) => l.entry === entry)?.count ?? 0;
  }

  /**
   * The catalog rows of the current tab, in the catalog's order whatever is chosen. On the Supplies
   * tab: the find field's matches over every entry, animals too, by name or group; else the whole
   * catalog (the first view), the chosen lines (the last view) or one group.
   */
  rows(): CatalogRow[] {
    const needle = this.filter.value.trim();
    const rows = this.catalog.filter((row) => {
      if (this.tab === 2) return row.category === 'animals';
      if (needle.length > 0) return findMatches(needle, row.entry, this.categoryName(row.category));
      if (this.category === ALL_VIEW) return true;
      if (this.category === CHOSEN_VIEW) return this.count(row.id) > 0 || this.keptChosen.has(row.id);
      return row.category === SUPPLY_VIEWS[this.category];
    });
    if (!this.mixed()) return rows;
    // Lines of several groups come group by group, in the bar's order, the animals last.
    const group = (row: CatalogRow): number => {
      const k = (SUPPLY_CATEGORIES as readonly string[]).indexOf(row.category ?? '');
      return k < 0 ? SUPPLY_CATEGORIES.length : k;
    };
    return rows.map((row, k) => ({ row, k })).sort((a, b) => group(a.row) - group(b.row) || a.k - b.k).map((e) => e.row);
  }

  /** "Tools", "Animals": a catalog group's name. */
  categoryName(category: string | undefined): string {
    return category === undefined ? '' : this.strings.get(`ui.embark.category.${category}`);
  }

  /** Whether the Supplies list shows lines of several groups (a find, the whole catalog, or the chosen lines), so each names its group. */
  private mixed(): boolean {
    return this.tab === 1 && (this.filter.value.trim().length > 0 || this.category === ALL_VIEW || this.category === CHOSEN_VIEW);
  }

  /** The skills the Dwarves tab lists, always A to Z: all that can be chosen at embark, or the find field's matches. */
  visibleSkills(): readonly SkillRow[] {
    const needle = this.skillFind.value.trim();
    return needle.length === 0 ? this.skillRows : this.skillRows.filter((row) => findMatches(needle, row.name));
  }

  /** The id of the row the cursor is on in the skill list or the catalog list, or null. */
  private cursorId(): string | null {
    return (this.tab === 0 ? this.visibleSkills()[this.skills.selected] : this.rows()[this.items.selected])?.id ?? null;
  }

  /** Run a change of what a list shows (a find ends, a zeroed line leaves Chosen) with the cursor kept on its row, or on the list's first when the row is gone. */
  private keepCursor(change: () => void, gone: 'first' | 'here' = 'first'): void {
    const id = this.cursorId();
    change();
    const rows = this.tab === 0 ? this.visibleSkills() : this.rows();
    const list = this.tab === 0 ? this.skills : this.items;
    const at = id === null ? -1 : rows.findIndex((row) => row.id === id);
    if (at >= 0) list.selected = at;
    else if (gone === 'first') list.selected = 0;
  }

  /** The hand has left the Chosen view's list: the lines taken to 0 leave it now. */
  private settleChosen(): void {
    if (this.keptChosen.size > 0) this.keepCursor(() => this.keptChosen.clear(), 'here');
  }

  available(row: CatalogRow): boolean {
    return conditionHolds(row.condition, this.region.tempC);
  }

  /** Set a line's count; one taken to 0 in the Chosen view keeps its row there for now. */
  private putSupply(entry: string, count: number): boolean {
    if (count === 0 && this.tab === 1 && this.category === CHOSEN_VIEW) this.keptChosen.add(entry);
    return this.apply({ type: 'SetSupply', entry, count });
  }

  setSupply(row: CatalogRow, delta: number): boolean {
    if (this.testing) {
      const count = this.count(row.id);
      const next = testingStep(count, delta);
      return next !== count && this.putSupply(row.id, next);
    }
    if (!this.available(row)) {
      this.flash = this.strings.get('ui.embark.unavailable', { condition: row.condition ?? '' });
      return false;
    }
    const count = this.count(row.id);
    if (delta > 0 && count >= row.max) {
      this.flash = this.strings.get('ui.embark.supply_max', { max: row.max, entry: row.entry });
      return false;
    }
    const next = Math.max(0, Math.min(row.max, count + delta));
    if (next === count) return false;
    return this.putSupply(row.id, next);
  }

  /**
   * A skill change, refused when the dwarf's points would pass `EMBARK_SKILL_POINTS_PER_DWARF`;
   * in testing mode any level to `SKILL_MAX_LEVEL`. A refused rise says why.
   */
  setSkill(dwarf: number, skill: string, delta: number): boolean {
    const d = this.session.party[dwarf];
    if (d === undefined) return false;
    const level = d.skills[skill] ?? 0;
    const next = level + delta;
    if (next < 0) return false;
    const max = this.testing ? SKILL_MAX_LEVEL : EMBARK_SKILL_MAX_PER_SKILL;
    if (next > max) {
      const name = this.skillRows.find((r) => r.id === skill)?.name ?? skill;
      this.flash = this.strings.get('ui.embark.skill_max', { skill: name, max });
      return false;
    }
    if (!this.testing && delta > 0 && skillPoints(d) + delta > EMBARK_SKILL_POINTS_PER_DWARF) {
      this.flash = this.strings.get('ui.embark.no_points', { name: d.name });
      return false;
    }
    return this.apply({ type: 'SetSkill', dwarf, skill, level: next });
  }

  /** `0`: the selected skill to nothing (Dwarves), none of the selected line (Supplies, Animals), or the selected free line gone (Items). */
  clear(): void {
    if (this.tab === 0) {
      const skill = this.visibleSkills()[this.skills.selected];
      const level = skill === undefined ? 0 : this.session.party[this.party.selected]?.skills[skill.id] ?? 0;
      if (skill !== undefined && level > 0) this.apply({ type: 'SetSkill', dwarf: this.party.selected, skill: skill.id, level: 0 });
      return;
    }
    if (this.tab === 3) {
      this.draft.removeSelected(this.items.selected, (cmd) => this.apply(cmd));
      return;
    }
    const row = this.rows()[this.items.selected];
    if (row !== undefined && this.count(row.id) > 0) this.putSupply(row.id, 0);
  }

  /**
   * A press on box `box` (from 1) of a skill: the skill at that level, or one lower when it is there
   * already. With too few points left it goes as far as they reach, and says so.
   */
  setSkillLevel(dwarf: number, skill: string, box: number): boolean {
    const d = this.session.party[dwarf];
    if (d === undefined) return false;
    const now = d.skills[skill] ?? 0;
    const want = now === box ? box - 1 : box;
    const left = this.testing ? Infinity : EMBARK_SKILL_POINTS_PER_DWARF - skillPoints(d);
    if (want > now && left <= 0) return this.setSkill(dwarf, skill, 1);
    const next = Math.min(want, now + left);
    if (next < want) this.flash = this.strings.get('ui.embark.few_points', { name: d.name, n: next - now });
    return this.apply({ type: 'SetSkill', dwarf, skill, level: next });
  }

  /** The presets menu's "Start over": no skills, an empty wagon (and no free lines), in the mode the screen is in. */
  startOver(): void {
    this.pendingPreset = null;
    this.session.party.forEach((d, dwarf) => {
      for (const skill of Object.keys(d.skills)) this.session.apply({ type: 'SetSkill', dwarf, skill, level: 0 });
    });
    for (const line of this.session.supplies.slice()) this.session.apply({ type: 'SetSupply', entry: line.entry, count: 0 });
    while (this.session.items.length > 0 && this.session.apply({ type: 'SetItemCount', index: this.session.items.length - 1, count: 0 }).ok);
    this.edited = false;
  }

  /** The presets, each with its total and its dwarves' main skills, then the testing preset, Start over and the saved loadouts. */
  presetOptions(): DropdownOption[] {
    const library = this.host.loadouts;
    const loadoutsLabel = this.strings.get('ui.embark.loadouts.option');
    // The normal presets' totals and descriptions line up; the testing preset and the loadouts option are short.
    const width = Math.max(...this.presetRows.map((p) => Array.from(p.name).length));
    // While the new game studies, a preset whose party brings workshops names them on a second row.
    const options: DropdownOption[] = this.presetRows.map((p) => {
      const brings = this.showsBrings ? this.presetBrings(p) : [];
      return {
        id: p.id,
        label: p.name.padEnd(width),
        detail: `${marks(suppliesTotal(this.registry, p.supplies)).padStart(5)} ☼ ${presetSummary(p.skills, this.embarkSkillRows)}`,
        ...(brings.length === 0 ? {} : {
          note: this.strings.get('ui.embark.brings', { workshops: this.workshopList(brings) }),
          noteIcons: brings.map((w) => buildingIcon(this.registry, w).sprite),
        }),
      };
    });
    options.push({ id: TESTING_PRESET_ID, label: TESTING_PRESET.name, detail: this.strings.get('ui.embark.testing_preset_detail') });
    options.push({ id: START_OVER_OPTION, label: this.strings.get('ui.embark.start_over'), detail: this.strings.get('ui.embark.start_over_detail') });
    if (library !== undefined) {
      options.push({ id: LOADOUTS_OPTION, label: loadoutsLabel, detail: this.strings.get('ui.embark.loadouts.count', { n: library.list().length }) });
    }
    return options;
  }

  choosePreset(id: string): void {
    if (id === LOADOUTS_OPTION) {
      this.presets.open = false;
      this.openLoadouts();
      return;
    }
    if (this.edited) {
      this.pendingPreset = id;
      return;
    }
    this.applyChoice(id);
  }

  /** A choice of the presets menu, asked about already where it had to be. */
  private applyChoice(id: string): void {
    if (id === START_OVER_OPTION) this.startOver();
    else this.applyPreset(id);
  }

  /** A normal preset plays normally (leaving testing mode); the testing preset plays in testing mode. */
  applyPreset(id: string): void {
    this.pendingPreset = null;
    if (id !== TESTING_PRESET_ID && this.testing) this.setMode('normal');
    if (this.session.apply({ type: 'ApplyPreset', preset: id }).ok) this.edited = false;
    if (this.tab >= this.tabCount()) this.setTab(0);
  }

  /** The name of a preset, the testing preset's included. */
  presetName(id: string): string {
    return id === TESTING_PRESET_ID ? TESTING_PRESET.name : this.presetRows.find((p) => p.id === id)?.name ?? '';
  }

  /** `l`, or the presets menu's last option: the saved loadouts panel. */
  openLoadouts(): void {
    if (this.loadouts === null) return;
    this.presets.open = false;
    this.loadouts.toggle();
  }

  /** Load a saved loadout; edits are replaced only after the `c_load_loadout` confirmation. */
  chooseLoadout(loadout: SavedLoadout): void {
    if (!this.edited || this.host.confirm === undefined) {
      this.loadLoadout(loadout);
      return;
    }
    this.host.confirm('c_load_loadout', { loadout: loadout.name }, (yes) => {
      if (yes) this.loadLoadout(loadout);
    });
  }

  /**
   * Replace the skills and supplies with a saved loadout's (`02` § Loadouts). The budget stays the
   * site's: a loadout over it loads whole, and the panel says by how much so the player can trim it.
   */
  loadLoadout(loadout: SavedLoadout): LoadoutResult {
    const result = applyLoadout(this.session, this.registry, loadout, (entry) => {
      const row = this.catalog.find((r) => r.id === entry);
      return this.testing || row === undefined || this.available(row);
    });
    this.edited = false;
    if (this.tab >= this.tabCount()) this.setTab(0);
    if (this.loadouts !== null) this.loadouts.note = this.loadoutNote(loadout.name, result);
    return result;
  }

  /** "Loaded Deep start." and what the load left out or lowered, and the overspend. */
  loadoutNote(name: string, result: LoadoutResult): string {
    const s = this.strings;
    const entryName = (id: string): string => this.catalog.find((r) => r.id === id)?.entry ?? this.skillRows.find((r) => r.id === id)?.name ?? id;
    const parts = [s.get('ui.embark.loadouts.loaded', { loadout: name })];
    if (result.missing.length > 0) parts.push(s.get('ui.embark.loadouts.missing', { list: result.missing.join(', ') }));
    if (result.unavailable.length > 0) parts.push(s.get('ui.embark.loadouts.unavailable', { list: result.unavailable.map(entryName).join(', ') }));
    if (result.lowered.length > 0) parts.push(s.get('ui.embark.loadouts.lowered', { list: result.lowered.map(entryName).join(', ') }));
    if (result.extraDwarves > 0) parts.push(s.get('ui.embark.loadouts.extra_dwarves', { n: result.extraDwarves }));
    const over = this.session.total() - this.session.budget();
    if (over > 0) parts.push(s.get('ui.embark.loadouts.over', { total: marks(this.session.total()), n: marks(over) }));
    return parts.join(' ');
  }

  /** Why Embark is disabled, or `null` when it is enabled. */
  reason(): string | null {
    const s = this.strings;
    if (this.fortressName.value.trim().length === 0) return s.get('ui.embark.no_name');
    if (this.testing) return null;
    const check = this.session.canEmbark();
    if (check.ok) return null;
    const why = check.reason ?? '';
    if (why === 'over_budget') return s.get('ui.embark.over_budget', { n: marks(this.session.total() - this.session.budget()) });
    const [kind, index] = why.split(':');
    const name = this.session.party[Number(index)]?.name ?? '';
    if (kind === 'too_many_points') return s.get('ui.embark.too_many_points', { name, max: EMBARK_SKILL_POINTS_PER_DWARF });
    return s.get('ui.embark.skill_over_max', { name, max: EMBARK_SKILL_MAX_PER_SKILL });
  }

  /** "122 ☼ left to spend: lost at embark.": what the wagon leaves over, while the cheapest thing sold could still be had for it. */
  leftOver(): string | null {
    if (this.testing) return null;
    const n = this.session.budget() - this.session.total();
    const cheapest = this.registry.table<{ id: string; price: number }>('embarkCatalog').rows.reduce((least, row) => Math.min(least, row?.price ?? least), Infinity);
    return n >= cheapest ? this.strings.get('ui.embark.left_over', { n: marks(n) }) : null;
  }

  /** "Unspent skill points: Frida Boarcloak 3": the dwarves with points left, which are lost at embark (`02` § Party generation). */
  unspent(): string | null {
    // Testing mode has no point limit, so nothing is left unspent.
    if (this.testing) return null;
    const left = this.session.party
      .filter((d) => skillPoints(d) < EMBARK_SKILL_POINTS_PER_DWARF)
      .map((d) => `${d.name} ${EMBARK_SKILL_POINTS_PER_DWARF - skillPoints(d)}`);
    return left.length === 0 ? null : this.strings.get('ui.embark.unspent', { list: left.join(', ') });
  }

  /**
   * The supply lines by the item each brings: a pick is an item of the `tool/pick` category, an
   * axe an item of `tool/axe`, food any `food/…` item, drink the `drink` item (`items.json`
   * categories).
   */
  missing(): MissingSupplies {
    const catalog = this.registry.table<CatalogRow & { item?: string }>('embarkCatalog');
    const items = this.registry.table<{ id: string; category?: string }>('items');
    const categories = this.session.supplies
      .filter((line) => line.count > 0)
      .map((line) => items.byId(catalog.byId(line.entry)?.item ?? '')?.category ?? '')
      .concat(this.session.items.map((line) => items.byId(line.item)?.category ?? ''));
    const has = (prefix: string): boolean => categories.some((c) => c === prefix || c.startsWith(`${prefix}/`));
    return { pick: !has('tool/pick'), axe: !has('tool/axe'), food: !has('food'), drink: !has('drink') };
  }

  /**
   * `Enter` Embark. A party with no pick, no axe, no food item or no drink item is asked first, one
   * question for each ("Embark without a pick?", "Embark without an axe?", "Embark with no food?",
   * "Embark with no drink?"), the safe answer being No; then every embark asks "Embark now?" with
   * the party, the spent and the budget (`c_embark`, default Yes), so a stray `Enter` starts nothing.
   */
  confirm(): void {
    if (this.reason() !== null) return;
    const missing = this.missing();
    const asks: [string, Readonly<Record<string, string | number>>][] = [];
    if (missing.pick) asks.push(['c_embark_no_pick', {}]);
    if (missing.axe) asks.push(['c_embark_no_axe', {}]);
    if (missing.food) asks.push(['c_embark_no_food', {}]);
    if (missing.drink) asks.push(['c_embark_no_drink', {}]);
    asks.push(['c_embark', { summary: this.embarkSummary() }]);
    const ask = (k: number): void => {
      const next = asks[k];
      if (next === undefined || this.host.confirm === undefined) {
        this.embarkNow();
        return;
      }
      this.host.confirm(next[0], next[1], (yes) => {
        if (yes) ask(k + 1);
      });
    };
    ask(0);
  }

  /** "7 dwarves, spent 1,478 of 1,500 ☼": the party and its cost, for "Embark now?". */
  embarkSummary(): string {
    const n = this.session.party.length;
    const spent = marks(this.session.total());
    if (this.testing) return this.strings.get('ui.embark.confirm_summary_testing', { n, spent });
    return this.strings.get('ui.embark.confirm_summary', { n, spent, budget: marks(this.session.budget()) });
  }

  private embarkNow(): void {
    this.apply({ type: 'SetFortressName', name: normalizeName(this.fortressName.value) });
    if (!this.session.apply({ type: 'ConfirmEmbark' }).ok) return;
    const preset = this.testing ? TESTING_PRESET_ID : this.session.preset;
    if (preset !== null) this.host.rememberPreset?.(preset);
    this.host.embark(this.session);
  }

  // ---------- drawing ----------

  draw(surface: Surface): void {
    this.repeatHeld();
    this.last = surface;
    this.lowering = [];
    const s = this.strings;
    const t = surface.theme;
    const cols = surface.cols;
    const plainTabs = [
      { key: '1', label: s.get('ui.embark.tab.dwarves') },
      { key: '2', label: s.get('ui.embark.tab.supplies') },
      { key: '3', label: s.get('ui.embark.tab.animals') },
      ...(this.testing ? [{ key: '4', label: s.get('ui.embark.tab.items') }] : []),
    ];
    const presetWidth = Array.from(`[p] ${s.get('ui.embark.presets')}`).length;
    // The Items tab of testing mode moves the tabs left, over the title, rather than off the edge.
    // A grid too narrow for the tabs beside the title (the large-text grid, 24 § Graphical interface ›
    // Graphical layouts) puts them on the row under it, from its first cell, in place of the rule.
    let below = false;
    const layout = (items: readonly TabSpec[]): { tabCol: number; compact: boolean; fits: boolean } => {
      const tabWidth = items.reduce((sum, item) => sum + Array.from(`[${item.key}] ${item.label}`).length + (item.icon === undefined ? 0 : TAB_ICON_COLS), 0);
      const compactWidth = tabWidth + (items.length - 1) * UI_COMPACT_SPACING + UI_COMPACT_SPACING + presetWidth;
      const tabCol = below ? 1 : this.testing ? Math.max(Math.min(32, cols - compactWidth), cols - 60) : Math.max(32, cols - 60);
      const compact = tabCol + tabWidth + (items.length - 1) * UI_NORMAL_SPACING + EMBARK_PRESET_SPACING + presetWidth > cols;
      return { tabCol, compact, fits: tabCol + compactWidth <= cols };
    };
    // Graphics mode: the tabs' icons, where the row fits with them where it starts without them
    // (24 § Graphical interface › Marks), so the title keeps its cells.
    const beside = layout(plainTabs);
    below = !beside.fits || (cols < MIN_VIEW_COLS && beside.tabCol < 32);
    const pictured = plainTabs.map((item, k) => ({ ...item, ...(EMBARK_TAB_ICONS[k] === undefined ? {} : { icon: EMBARK_TAB_ICONS[k] }) }));
    const withIcons = layout(pictured);
    const tabItems = surface.mode === 'graphics' && withIcons.fits && withIcons.tabCol === layout(plainTabs).tabCol ? pictured : plainTabs;
    const { tabCol, compact } = layout(tabItems);
    const title = s.get(this.testing ? 'ui.embark.title_testing' : 'ui.embark.title', { region: this.region.name });
    const tabRow = below ? 1 : 0;
    label(surface, 1, 0, title, { fg: this.testing ? t.bad : t.key, width: below ? cols - 2 : this.testing ? tabCol - 2 : 30 });
    const n = tabs(
      surface,
      tabCol,
      tabRow,
      tabItems,
      this.tab,
      (index) => this.setTab(index),
      compact ? UI_COMPACT_SPACING : UI_NORMAL_SPACING,
    );
    const presetsCol = tabCol + n + (compact ? UI_COMPACT_SPACING : EMBARK_PRESET_SPACING);
    button(surface, presetsCol, tabRow, 'p', s.get('ui.embark.presets'), () => this.togglePresets());
    if (!below) separator(surface, 0, 1, cols);
    const bodyRows = surface.rows - 6;
    if (this.tab === 0) this.drawDwarves(surface, 2, bodyRows);
    else if (this.tab === 3) this.draft.draw(surface, 2, bodyRows, this.drawContext());
    else this.drawCatalog(surface, 2, bodyRows);
    this.drawFooter(surface, surface.rows - 4);
    this.drawTestingLine(surface, surface.rows - 1);
    if (this.presets.open) {
      // Wide enough for each preset's description: its total and its dwarves' main skills.
      const listWidth = Math.min(cols - 2, EMBARK_PRESETS_WIDTH);
      dropdown(surface, Math.max(0, Math.min(presetsCol, cols - listWidth - 1)), tabRow + 1, 31, s.get('ui.embark.presets'), this.presetOptions(), this.presets, (id) => {
        this.presets.open = false;
        this.choosePreset(id);
      }, () => this.togglePresets(), listWidth, true);
    }
    if (this.pendingPreset !== null) {
      const text = this.pendingPreset === START_OVER_OPTION ? s.get('ui.embark.start_over_ask') : s.get('ui.embark.replace', { preset: this.presetName(this.pendingPreset) });
      surface.fill({ col: 0, row: surface.rows - 5, cols, rows: 1 }, t.panelBg);
      // Modal, as its keys are: a click anywhere but on [y] is a No.
      const answer = (yes: boolean): void => {
        if (yes && this.pendingPreset !== null) this.applyChoice(this.pendingPreset);
        else this.pendingPreset = null;
      };
      surface.hit({ col: 0, row: 0, cols, rows: surface.rows }, () => answer(false));
      captionButtons(surface, 1, surface.rows - 5, text, [() => answer(true), () => answer(false)], { bg: t.panelBg, width: cols - 2 });
    }
    if (this.loadouts?.open === true) {
      // Modal: a click outside the panel closes it.
      const panel = this.loadouts;
      surface.hit({ col: 0, row: 0, cols, rows: surface.rows }, () => panel.close());
      panel.draw(surface, surface.rows - 4);
    }
  }

  private drawDwarves(surface: Surface, top: number, height: number): void {
    const s = this.strings;
    const t = surface.theme;
    const party = this.session.party;
    // On the large-text grid the list narrows so a skill's row (its name, its points' field) fits
    // beside it, and the dwarf's buttons, attributes and find stand on rows of their own.
    const narrow = surface.cols < MIN_VIEW_COLS;
    const listCols = narrow ? Math.max(16, Math.min(DWARF_LIST_COLS, surface.cols - NARROW_DETAIL_COLS - 2)) : DWARF_LIST_COLS;
    // The long line names `PageUp` `PageDown` too, where it fits.
    const wide = 'ui.embark.keys.dwarves_wide';
    const keys = this.keysLines(surface, this.testing ? 'ui.embark.keys.dwarves_testing' : drawnCols(surface, s.get(wide)) <= surface.cols - 2 ? wide : 'ui.embark.keys.dwarves');
    // The body's last rows are the keys line; testing mode keeps the list's last row for `[a] add  [x] remove`.
    // Testing mode's `[a] add dwarf  [x] remove`, on two rows when the narrowed list is too narrow for one.
    const addCaption = `[a] ${s.get('ui.embark.add_dwarf')}`;
    const removeCaption = `[x] ${s.get('ui.embark.remove')}`;
    const actionRows = !this.testing ? 0 : 1 + drawnCols(surface, addCaption) + 2 + drawnCols(surface, removeCaption) <= listCols ? 1 : 2;
    const listHeight = Math.max(1, height - keys.length - actionRows);
    // Each dwarf's skills on a second line, so the party's trades read at a glance; one line each when the party is too long for two.
    const perDwarf = party.length * 2 <= listHeight ? 2 : 1;
    const shown = Math.max(1, Math.floor(listHeight / perDwarf));
    this.shown.party = shown;
    clampList(this.party, party.length, shown);
    for (let k = 0; k < shown; k += 1) {
      const i = this.party.scroll + k;
      const d = party[i];
      if (d === undefined) break;
      const row = top + k * perDwarf;
      const mark = i === this.party.selected ? '▶ ' : '  ';
      const pts = this.testing ? String(skillPoints(d)) : `${skillPoints(d)}/${EMBARK_SKILL_POINTS_PER_DWARF}`;
      const text = `${mark}${d.name}`.slice(0, listCols - pts.length - 2).padEnd(listCols - pts.length - 1) + pts;
      const inverted = i === this.party.selected && this.focus === 'party';
      markRow(surface, { col: 0, row, cols: listCols, rows: 1 }, inverted);
      label(surface, 0, row, text, { width: listCols });
      if (inverted) surface.invert({ col: 0, row, cols: listCols, rows: 1 });
      // Graphics mode: the dwarf's portrait in the blank after the mark.
      markDwarfPortrait(surface, 1, row, d.name);
      if (perDwarf === 2) {
        const summary = skillSummary(d.skills, this.skillRows, listCols - 4);
        label(surface, 3, row + 1, summary.length > 0 ? summary : s.get('ui.embark.no_skills'), { fg: t.dim, width: listCols - 4, keys: false });
      }
      surface.hit({ col: 0, row, cols: listCols, rows: perDwarf }, () => {
        this.party.selected = i;
        this.setFocus('party');
      });
    }
    if (this.testing) {
      const row = top + height - keys.length - actionRows;
      const n = button(surface, 1, row, 'a', s.get('ui.embark.add_dwarf'), () => this.addDwarf());
      button(surface, actionRows === 1 ? 1 + n + 2 : 1, row + actionRows - 1, 'x', s.get('ui.embark.remove'), () => this.removeDwarf(), { enabled: party.length > 1 });
    }
    // While the new game studies, "The party brings" stands under the party.
    if (this.showsBrings) {
      const from = top + Math.min(shown, party.length) * perDwarf + 1;
      this.drawPartyBrings(surface, from, listCols, top + listHeight);
    }
    const rule = surface.glyphs.index('│');
    for (let r = 0; r < height - keys.length; r += 1) surface.put(listCols, top + r, rule, t.border, t.black);
    this.drawKeys(surface, top + height - keys.length, keys);

    const d = party[this.party.selected];
    if (d === undefined) return;
    const c = listCols + 2;
    let row = top;
    if (this.focus === 'rename') textField(surface, c, row, Math.min(24, surface.cols - c - 1), this.rename);
    else label(surface, c, row, d.name, { fg: t.key, width: surface.cols - c - 1 });
    const reroll = s.get('ui.embark.reroll', { cost: EMBARK_REROLL_COST });
    if (!narrow) button(surface, c + 32, row, 'n', s.get('ui.embark.rename'), () => this.startRename());
    row += 1;
    label(surface, c, row, s.get('ui.embark.age', { sex: s.get(`ui.embark.sex.${d.sex}`), age: d.ageYears }), { width: surface.cols - c - 1 });
    if (narrow) {
      row += 1;
      const n = button(surface, c, row, 'n', s.get('ui.embark.rename'), () => this.startRename());
      button(surface, c + n + 2, row, 'r', reroll, () => this.reroll());
    } else {
      const rerollCol = Math.min(c + 32, surface.cols - Array.from(`[r] ${reroll}`).length - 1);
      button(surface, rerollCol, row, 'r', reroll, () => this.reroll());
    }
    row += 1;
    // Four attributes a row, or two on the large-text grid, so each keeps its bar and its number.
    const perRow = narrow ? 2 : 4;
    const attributeCols = Math.min(13, Math.floor((surface.cols - c) / perRow));
    const numberCols = Math.max(...ATTRIBUTES.map(attr => String(d.attributes[attr]).length));
    const barCols = Math.max(1, Math.min(5, attributeCols - 4 - 2 - numberCols));
    ATTRIBUTES.forEach((attr, k) => {
      const col = c + (k % perRow) * attributeCols;
      if (k > 0 && k % perRow === 0) row += 1;
      label(surface, col, row, s.get(`ui.embark.attr.${attr}`));
      bar(surface, col + 4, row, d.attributes[attr], ATTRIBUTE_MAX, barCols);
      label(surface, col + 4 + barCols + 1, row, String(d.attributes[attr]), { fg: t.value });
    });
    row += 1;
    label(surface, c, row, d.personality.map((p) => this.traitNames.get(p) ?? p).join(' · '), { width: surface.cols - c - 1 });
    row += 1;
    const left = EMBARK_SKILL_POINTS_PER_DWARF - skillPoints(d);
    const maxLevel = this.testing ? SKILL_MAX_LEVEL : EMBARK_SKILL_MAX_PER_SKILL;
    const heading = this.testing ? s.get('ui.embark.skills_testing', { max: SKILL_MAX_LEVEL }) : s.get('ui.embark.skills', { n: left });
    separator(surface, c, row, surface.cols - c - 1, heading);
    // The skill list's find field sits at the rule's right end: a caption until it is in use.
    // On the large-text grid it stands on the row under the rule, from the detail's first cell.
    const findWidth = 10;
    if (narrow) row += 1;
    const findCol = narrow ? c : surface.cols - findWidth - 6;
    if (this.focus === 'filter' || this.skillFind.value.length > 0) textField(surface, findCol, row, findWidth, this.skillFind, () => this.setFocus('filter'));
    else {
      const caption = s.get('ui.embark.find_skill');
      button(surface, narrow ? c : surface.cols - Array.from(`[/] ${caption}`).length - 3, row, '/', caption, () => this.setFocus('filter'));
    }
    row += 1;
    // The skills A to Z, the same order for every dwarf and whatever is chosen.
    const skills = this.visibleSkills();
    const skillHeight = Math.max(1, top + height - keys.length - row);
    this.shown.skills = skillHeight;
    clampList(this.skills, skills.length, skillHeight);
    if (skills.length === 0) label(surface, c, row, s.get('ui.embark.no_match', { text: this.skillFind.value.trim() }), { fg: t.dim, width: surface.cols - c - 1 });
    const dwarf = this.party.selected;
    for (let r = 0; r < skillHeight; r += 1) {
      const index = this.skills.scroll + r;
      const skill = skills[index];
      if (skill === undefined) break;
      const level = d.skills[skill.id] ?? 0;
      const selected = index === this.skills.selected;
      const focused = selected && this.focus === 'skills';
      const y = row + r;
      // What the dwarf has not is grey: its name, its number and its picture.
      const off = level > 0 ? null : offColour(surface, focused);
      const box = { col: c, row: y, cols: surface.cols - c - 1, rows: 1 };
      markRow(surface, surface.mode === 'graphics' ? box : { ...box, cols: SKILL_NAME_COLS }, focused);
      label(surface, c, y, `${selected ? '▶ ' : '  '}${skill.name}`, { width: SKILL_NAME_COLS, fg: off ?? t.text });
      if (focused) surface.invert({ col: c, row: y, cols: SKILL_NAME_COLS, rows: 1 });
      // Graphics mode: the skill's icon in the blank after the mark.
      if (surface.mode === 'graphics') surface.mark({ kind: 'icon', rect: { col: c + 1, row: y, cols: 1, rows: 1 }, sprite: `icon:skill/${skill.id}`, ...(off === null ? {} : { faded: true }) });
      const field = c + SKILL_NAME_COLS + 1;
      const change = (delta: number): boolean => {
        this.skills.selected = index;
        this.setFocus('skills');
        return this.setSkill(dwarf, skill.id, delta);
      };
      const w = this.chooser(surface, box, field, level, change, { min: 0, max: this.testing ? maxLevel : Math.min(maxLevel, level + left), ...(off === null ? {} : { fg: off }) });
      const barCol = field + w + 2;
      const boxes = Math.max(0, Math.min(maxLevel, surface.cols - barCol - 1));
      levelBoxes(surface, barCol, y, level, boxes, (at) => {
        this.skills.selected = index;
        this.setFocus('skills');
        this.setSkillLevel(dwarf, skill.id, at);
      });
      // What the skill brings, past the boxes: in graphics mode each workshop's picture before "brings".
      const note = this.skillBrings(skill.id, level);
      if (note !== null) {
        let col = barCol + EMBARK_SKILL_MAX_PER_SKILL + 2;
        if (note.brings && surface.mode === 'graphics') {
          note.workshops.forEach((workshop, k) => drawIcon(surface, col + k, y, buildingIcon(this.registry, workshop)));
          col += note.workshops.length + 1;
        }
        label(surface, col, y, note.text, { fg: note.brings ? t.good : off ?? t.dim, width: Math.max(1, surface.cols - col - 1), keys: false });
      }
    }
  }

  /**
   * A row that chooses (a skill, a supply, an animal): its `[-] n [+]` at `field`, a press anywhere on
   * `box` adding one, a right press taking one away, and either repeating while it is held. The whole
   * height of the `[-]` lowers, dim or not, so a press meant to lower never adds. Returns the field's cells.
   */
  private chooser(surface: Surface, box: Rect, field: number, value: number, change: (delta: number) => boolean, options: NumberOptions): number {
    const lower = (): void => this.press(box, () => change(-1));
    surface.hit(box, () => this.press(box, () => change(1)));
    const w = numberField(surface, field, box.row, value, (delta) => this.press(box, () => change(delta)), options);
    surface.hit({ col: field, row: box.row, cols: 3, rows: box.rows }, lower);
    this.lowering.push({ rect: box, run: lower });
    return w;
  }

  /**
   * "The party brings" (`ui-screens/embark.md`), under the party from row `top` to before row `end`: a
   * rule, each workshop type the party brings (in graphics mode its picture before it) with the
   * dwarves who bring it under it, or "nothing more", then the workshops the hall starts with. What
   * does not fit is left off.
   */
  private drawPartyBrings(surface: Surface, top: number, cols: number, end: number): void {
    const s = this.strings;
    const t = surface.theme;
    const brought = this.partyBrings();
    let row = top;
    const line = (text: string, col: number, fg: Rgb): void => {
      if (row < end) label(surface, col, row, text, { fg, width: cols - col, keys: false });
      row += 1;
    };
    if (row >= end) return;
    separator(surface, 0, row, cols, s.get('ui.embark.party_brings'));
    row += 1;
    if (brought.length === 0) line(s.get('ui.embark.party_brings_none'), 2, t.dim);
    for (const { workshop, dwarves } of brought) {
      if (surface.mode === 'graphics' && row < end) drawIcon(surface, 1, row, buildingIcon(this.registry, workshop));
      line(capitalize(this.workshopName(workshop)), 2, t.good);
      for (const names of wrapText(dwarves.join(s.get('ui.embark.list_comma')), cols - 3, 3)) line(names, 3, t.dim);
    }
    const starts = s.get('ui.embark.hall_starts', { workshops: this.workshopList(startingWorkshops(this.registry), false) });
    for (const text of wrapText(starts, cols - 2, 5)) line(text, 2, t.dim);
  }

  /** 02 § What a site has and lacks: whether the site lacks what a supply line is made of. */
  private scarce(entry: CatalogRow): boolean {
    const { signature } = this.region;
    return signature !== undefined && entry.material !== undefined && lacksMaterial(signature, this.registry, this.registry.table('materials').index(entry.material));
  }

  /** The site's "Scarce here" line, where the wagon can bring something that is on it; else ''. */
  private scarceLine(): string {
    const { signature } = this.region;
    return signature !== undefined && this.catalog.some((entry) => this.scarce(entry)) ? scarceText(this.strings, this.registry, signature) : '';
  }

  private drawCatalog(surface: Surface, top: number, height: number): void {
    const s = this.strings;
    const t = surface.theme;
    const finding = this.filter.value.trim().length > 0;
    let row = top;
    if (this.tab === 1) {
      label(surface, 1, row, s.get('ui.embark.filter'));
      textField(surface, 10, row, 10, this.filter, () => this.setFocus('filter'));
      // The whole catalog, the groups, then the chosen lines; the separators close up when the bar would not fit.
      const views = SUPPLY_VIEWS.map((view) => s.get(`ui.embark.category.${view}`));
      const width = views.reduce((sum, v) => sum + Array.from(v).length, 0);
      // A grid too narrow for them beside the filter (the large-text grid) puts them on the row under it.
      const under = 26 + width + (views.length - 1) > surface.cols - 1;
      if (under) row += 1;
      const start = under ? 1 : 26;
      const gap = start + width + 3 * (views.length - 1) <= surface.cols - 1 ? ' │ ' : '│';
      let c = start;
      views.forEach((view, k) => {
        // Still too narrow for all of them (the large-text grid): the rest go on to another row.
        if (k > 0 && c + gap.length + Array.from(view).length > surface.cols - 1) {
          row += 1;
          c = start;
        } else if (k > 0) c += label(surface, c, row, gap, { fg: t.border });
        const n = label(surface, c, row, view);
        const rect = { col: c, row, cols: n, rows: 1 };
        // Graphics mode: each group is a tab.
        if (surface.mode === 'graphics') surface.mark({ kind: 'tab', rect, active: k === this.category && !finding });
        // A find lists every group, so no group is marked while it is in use.
        if (k === this.category && !finding) surface.invert(rect);
        surface.hit(rect, () => this.setCategory(k));
        c += n;
      });
      row += 1;
      // 02 § What a site has and lacks: what the land will not give, over the goods to bring.
      const scarce = this.scarceLine();
      if (scarce !== '') for (const text of wrapText(scarce, surface.cols - 2, 2)) { label(surface, 1, row, text, { keys: false }); row += 1; }
    }
    const rows = this.rows();
    const mixed = this.mixed();
    // A line's name, then its price, its count's field and its cost; the name gives way on the large-text grid.
    const nameCols = Math.min(SUPPLY_NAME_COLS, surface.cols - SUPPLY_TAIL_COLS);
    // Below the list: two lines for the selected line's note or the hint, then the keys line (two on a narrow grid).
    const keys = this.keysLines(surface, this.tab === 1 ? 'ui.embark.keys.supplies' : 'ui.embark.keys.animals');
    // The note takes a third row on the large-text grid, where the hints are longer than two.
    const noteRows = surface.cols < MIN_VIEW_COLS ? 3 : 2;
    const listHeight = Math.max(1, height - (row - top) - noteRows - keys.length);
    // Graphics mode: each line two rows tall, its picture two cells square (24 › Marks, Icon).
    const perLine = surface.mode === 'graphics' && listHeight >= SUPPLY_PICTURE ? SUPPLY_PICTURE : 1;
    const shown = Math.max(1, Math.floor(listHeight / perLine));
    this.shown.items = shown;
    this.itemArea = { col: 0, row, cols: surface.cols, rows: listHeight };
    clampList(this.items, rows.length, shown);
    if (rows.length === 0) {
      const empty = finding ? s.get('ui.embark.no_match', { text: this.filter.value.trim() }) : s.get('ui.embark.none_chosen');
      label(surface, 3, row, empty, { fg: t.dim, width: surface.cols - 4 });
    }
    for (let r = 0; r < shown; r += 1) {
      const index = this.items.scroll + r;
      const entry = rows[index];
      if (entry === undefined) break;
      const y = row + r * perLine;
      const selected = index === this.items.selected;
      const ok = this.testing || this.available(entry);
      const name = entry.entry.charAt(0).toUpperCase() + entry.entry.slice(1);
      const count = this.count(entry.id);
      const focused = selected && this.focus === 'items';
      // What is not in the wagon is grey: its name, its price, its number and its picture.
      const off = count > 0 ? null : offColour(surface, focused);
      const box = { col: 1, row: y, cols: Math.min(SUPPLY_LINE_COLS, surface.cols - 2), rows: perLine };
      const named = { ...box, cols: nameCols };
      markRow(surface, surface.mode === 'graphics' ? box : named, focused);
      // Graphics mode: the name starts past the two-cell picture and a blank.
      const gap = perLine > 1 ? ' '.repeat(SUPPLY_PICTURE + 1) : ' ';
      label(surface, 1, y, `${selected ? '▶' : ' '}${gap}${name}`, { width: nameCols, fg: off ?? t.text });
      if (focused) surface.invert(named);
      // Graphics mode: the line's item or animal after the mark, over its two rows.
      markLinePicture(surface, 2, y, linePicture(this.registry, entry), perLine, off !== null);
      const price = `${String(entry.price).padStart(4)} ☼`;
      label(surface, nameCols + 2, y, price, { fg: off ?? t.value });
      const field = nameCols + 10;
      const change = (delta: number): boolean => {
        this.items.selected = index;
        this.setFocus('items');
        return this.setSupply(entry, delta);
      };
      const w = this.chooser(surface, box, field, count, change, {
        min: 0,
        max: this.testing ? EMBARK_TESTING_MAX_COUNT : ok ? entry.max : count,
        width: this.testing ? 3 : 2,
        ...(off === null ? {} : { fg: off }),
      });
      if (count > 0) label(surface, field + w + 2, y, `= ${String(entry.price * count).padStart(this.testing ? 5 : 4)}`, { fg: t.value });
      // Lines of several groups name theirs.
      if (mixed) label(surface, field + w + 10, y, this.categoryName(entry.category), { fg: off ?? t.dim, width: Math.max(1, surface.cols - (field + w + 11)) });
      // A line at its most says so beside it (T-1735).
      const at = field + w + (mixed ? SUPPLY_FULL_MIXED : 10);
      const notes = [this.scarce(entry) ? s.get('ui.embark.supply_scarce') : '', !this.testing && count > 0 && count >= entry.max ? s.get('ui.embark.supply_full', { max: entry.max }) : ''].filter((note) => note !== '');
      if (notes.length > 0) label(surface, at, y, notes.join(' · '), { fg: t.dim, width: Math.max(1, surface.cols - at - 1) });
    }
    // More lines than the window holds: the bar at the edge says so (T-1583).
    if (rows.length > shown) scrollTrack(surface, { col: surface.cols - 1, row, cols: 1, rows: shown * perLine }, rows.length, shown, this.items);
    const current = rows[this.items.selected];
    const noteRow = row + listHeight;
    let note: string | null = null;
    if (current !== undefined && !this.testing && !this.available(current)) note = s.get('ui.embark.unavailable', { condition: current.condition ?? '' });
    else if (current?.note !== undefined) note = current.note;
    else if (this.tab === 1) {
      // The hint turns over its lines every EMBARK_HINT_SECONDS of real time and on each tab change.
      const hints = this.hints();
      const turn = Math.floor((this.host.now?.() ?? 0) / (EMBARK_HINT_SECONDS * 1000)) + this.tabChanges;
      note = s.get(hints[turn % hints.length] ?? 'ui.embark.hint');
    }
    if (note !== null) wrapText(note, surface.cols - 2, noteRows).forEach((line, k) => label(surface, 1, noteRow + k, line, { fg: t.dim, keys: false }));
    this.drawKeys(surface, top + height - keys.length, keys);
  }

  /** The hint's lines: "bring linen" only while the wagon holds neither cloth nor bandages (T-1827). */
  private hints(): readonly string[] {
    const catalog = this.registry.table<CatalogRow & { item?: string }>('embarkCatalog');
    const dressing = (item: string | undefined): boolean => item === 'cloth' || item === 'bandage';
    const brought = this.session.supplies.some((l) => l.count > 0 && dressing(catalog.byId(l.entry)?.item)) || this.session.items.some((l) => dressing(l.item));
    return brought ? EMBARK_HINTS.filter((key) => key !== 'ui.embark.hint_linen') : EMBARK_HINTS;
  }

  /** The keys line of string `key` as drawn: one row, with what a click does where it has room, or two on a grid too narrow for it. */
  private keysLines(surface: Surface, key: string): string[] {
    const text = this.strings.get(key);
    const clicked = `${text}  ${this.strings.get(this.tab === 0 ? 'ui.embark.keys.click_skill' : 'ui.embark.keys.click_row')}`;
    if (drawnCols(surface, clicked) <= surface.cols - 2) return [clicked];
    if (drawnCols(surface, text) <= surface.cols - 2) return [text];
    // Whole entries (two spaces apart) to a row, so a key stays with its words.
    const lines = [''];
    for (const entry of text.split('  ')) {
      const last = lines[lines.length - 1] as string;
      if (last !== '' && lines.length < 2 && drawnCols(surface, `${last}  ${entry}`) > surface.cols - 2) lines.push(entry);
      else lines[lines.length - 1] = last === '' ? entry : `${last}  ${entry}`;
    }
    return lines;
  }

  /** The keys lines at the foot of the body from `row`, or why the last key did nothing. */
  private drawKeys(surface: Surface, row: number, lines: readonly string[]): void {
    const t = surface.theme;
    if (this.flash !== null) label(surface, 1, row, this.flash, { fg: t.note, width: surface.cols - 2, keys: false });
    else lines.forEach((line, k) => label(surface, 1, row + k, line, { fg: t.dim, width: surface.cols - 2 }));
  }

  private drawFooter(surface: Surface, row: number): void {
    const s = this.strings;
    const t = surface.theme;
    separator(surface, 0, row, surface.cols);
    label(surface, 1, row + 1, s.get('ui.embark.fortress_name'));
    const field = textField(surface, 15, row + 1, 20, this.fortressName, () => this.setFocus('name'));
    const budget = this.session.budget();
    const spent = this.session.total();
    const full = this.testing
      ? s.get('ui.embark.budget_testing', { spent: marks(spent) })
      : spent > budget
        ? s.get('ui.embark.budget_over', { budget: marks(budget), spent: marks(spent), over: marks(spent - budget) })
        : s.get('ui.embark.budget', { budget: marks(budget), spent: marks(spent), left: marks(budget - spent) });
    // The figures close up rather than run into the name field or past the edge.
    const room = surface.cols - (15 + field + 1) - 1;
    const text = Array.from(full).length > room ? full.replace(/ {3}/g, ' ') : full;
    // Still too long beside the name (the large-text grid), the figures stand on the footer's rule.
    const onRule = Array.from(text).length > room;
    const budgetCol = onRule ? Math.max(1, surface.cols - Array.from(text).length - 1) : Math.max(15 + field + 1, surface.cols - Array.from(text).length - 1);
    label(surface, budgetCol, onRule ? row : row + 1, text, { fg: spent > budget ? t.bad : t.text });
    const reason = this.reason();
    button(surface, 1, row + 2, 'Enter', s.get('ui.embark.embark'), () => this.confirm(), { enabled: reason === null });
    // A reason Embark is off, else what would be lost: the dwarves' points and the money left over.
    const unspent = reason === null ? [this.unspent(), this.leftOver()].filter((line) => line !== null).join('  ') : '';
    if (reason !== null) label(surface, 18, row + 2, reason, { fg: t.bad, width: surface.cols - 34 });
    else if (unspent !== '') label(surface, 18, row + 2, unspent, { fg: t.note, width: surface.cols - 34, keys: false });
    button(surface, surface.cols - 12, row + 2, 'Esc', s.get('ui.embark.back'), () => this.leave());
  }

  /** The bottom line: the testing mode switch and what the mode is (`02` § Testing mode: "not the default; say so"). */
  private drawTestingLine(surface: Surface, row: number): void {
    const s = this.strings;
    const n = button(surface, 1, row, 't', s.get(this.testing ? 'ui.embark.testing_on' : 'ui.embark.testing_off'), () => this.toggleTesting());
    const note = s.get(this.testing ? 'ui.embark.testing_note_on' : 'ui.embark.testing_note_off');
    label(surface, 1 + n + 2, row, note, { fg: this.testing ? surface.theme.bad : surface.theme.dim, width: Math.max(0, surface.cols - n - 4) });
  }

  /** What the Items tab draws with (`embark-testing.ts`). */
  private drawContext(): Parameters<TestingDraft['draw']>[3] {
    return {
      session: this.session,
      strings: this.strings,
      list: this.items,
      focused: this.focus === 'items',
      filter: this.filter,
      apply: (cmd) => this.apply(cmd),
      add: () => this.addItem(),
      select: (index) => {
        // A find is for one field: moving to another drops it, by a click as by a key.
        if (index !== this.items.selected) this.filter.value = '';
        this.items.selected = index;
        this.setFocus('items');
      },
      focusFilter: () => this.setFocus('filter'),
    };
  }

  // ---------- input ----------

  setTab(index: number): void {
    this.keptChosen.clear();
    const last = this.tabCount() - 1;
    const next = Math.max(0, Math.min(last, index));
    if (next !== this.tab) this.tabChanges += 1;
    // The Items tab's filter names an item or a material, not a catalog entry: it starts empty there.
    if ((next === 3) !== (this.tab === 3)) this.filter.value = '';
    this.tab = next;
    this.items.selected = 0;
    this.items.scroll = 0;
    this.setFocus(this.tab === 0 ? 'party' : 'items');
  }

  /** A Supplies view ({@link SUPPLY_VIEWS}); choosing one ends a find. */
  setCategory(index: number): void {
    this.keptChosen.clear();
    this.category = index;
    this.filter.value = '';
    this.items.selected = 0;
    this.items.scroll = 0;
    if (this.focus === 'filter') this.setFocus('items');
  }

  setFocus(focus: Focus): void {
    this.focus = focus;
    this.fortressName.focused = focus === 'name';
    this.rename.focused = focus === 'rename';
    this.filter.focused = focus === 'filter' && this.tab !== 0;
    this.skillFind.focused = focus === 'filter' && this.tab === 0;
  }

  /** The list a find field hands the keys back to. */
  private listFocus(): Focus {
    return this.tab === 0 ? (this.focus === 'filter' ? 'skills' : 'party') : 'items';
  }

  togglePresets(): void {
    this.presets.open = !this.presets.open;
    // The menu opens on the preset the loadout started from.
    this.presets.highlighted = Math.max(0, this.presetOptions().findIndex((p) => p.id === this.session.preset));
  }

  startRename(): void {
    const d = this.session.party[this.party.selected];
    if (d === undefined) return;
    this.rename.value = d.name;
    this.setFocus('rename');
  }

  /** A dwarf's name being typed is his: `Enter` keeps it, and so does whatever takes the hand elsewhere; `Esc` alone drops it. */
  private keepRename(): void {
    if (this.focus === 'rename') this.apply({ type: 'RenameDwarf', dwarf: this.party.selected, name: normalizeName(this.rename.value) });
  }

  reroll(): void {
    this.apply({ type: 'RerollDwarf', dwarf: this.party.selected });
  }

  /** `Esc` Back: the skills and supplies set here are lost, so after edits it asks first (`c_leave_embark`, default No). */
  leave(): void {
    if (!this.edited || this.host.confirm === undefined) {
      this.host.back();
      return;
    }
    this.host.confirm('c_leave_embark', {}, (yes) => {
      if (yes) this.host.back();
    });
  }

  /** The fields `Tab` cycles through on each tab. */
  private fields(): Focus[] {
    return this.tab === 0 ? ['party', 'skills', 'filter', 'name'] : this.tab === 2 ? ['items', 'name'] : ['items', 'filter', 'name'];
  }

  /** The list the selection keys, the wheel and `PageUp` `PageDown` move: its state, length and visible rows. */
  private focusedList(): { list: ListState; size: number; page: number } {
    if (this.tab === 0 && this.focus === 'party') return { list: this.party, size: this.session.party.length, page: this.shown.party };
    if (this.tab === 0) return { list: this.skills, size: this.visibleSkills().length, page: this.shown.skills };
    // The Items tab's form and lines do not scroll as one list: a page is the form's rows.
    if (this.tab === 3) return { list: this.items, size: this.draft.rowCount(this.session), page: DRAFT_ROWS };
    return { list: this.items, size: this.rows().length, page: this.shown.items };
  }

  key(press: KeyPress): boolean {
    this.held = null;
    // Any key but those that change a count lets the lines taken to 0 leave the Chosen view.
    const does = this.keymap.resolve('embark', press)?.id;
    if (does !== 'adjust' && does !== 'clear') this.settleChosen();
    this.flash = null;
    if (this.pendingPreset !== null) {
      if (press.key === 'y') this.applyChoice(this.pendingPreset);
      else this.pendingPreset = null;
      return true;
    }
    if (this.loadouts?.open === true) return this.loadouts.key(press);
    if (this.presets.open) {
      const r = dropdownKey(this.presets, this.presetOptions(), press);
      if (r !== null && r !== 'handled') this.choosePreset(r);
      if (r !== null) return true;
      const action = this.keymap.resolve('embark', press)?.id;
      if (action === 'presets') {
        this.presets.open = false;
        return true;
      }
      // `l` works with the menu open too: the menu's last option is the same panel.
      if (action === 'loadouts' && this.loadouts !== null) {
        this.openLoadouts();
        return true;
      }
      return false;
    }
    if (this.focus === 'filter') {
      // A find field: `Esc` empties it; `Enter`, `Tab` and the arrows hand the keys back to its list.
      // On the Dwarves tab `Tab` goes on round to the dwarves, and `Shift`+`Tab` back to the skills.
      const find = this.tab === 0 ? this.skillFind : this.filter;
      const list = this.tab === 0 ? this.skills : this.items;
      if (press.key === 'Esc') this.keepCursor(() => { find.value = ''; });
      if (press.key === 'Enter' || press.key === 'Tab' || press.key === 'Esc' || press.key === '↓' || press.key === '↑') {
        this.setFocus(this.tab === 0 && press.key === 'Tab' && !press.shift ? 'party' : this.listFocus());
        return true;
      }
      if (this.tab === 3) {
        // The Items tab's find narrows the selected field's choices (item, material, stone).
        const handled = editText(find, press);
        this.draft.refilter(this.items.selected, find.value);
        return handled;
      }
      list.selected = 0;
      list.scroll = 0;
      return editText(find, press);
    }
    if (this.focus === 'name' || this.focus === 'rename') {
      if (press.key === 'Enter' || press.key === 'Tab' || press.key === 'Esc') {
        if (press.key !== 'Esc') this.keepRename();
        if (this.focus === 'name' && this.fortressName.value.trim().length > 0) {
          this.apply({ type: 'SetFortressName', name: normalizeName(this.fortressName.value) });
        }
        this.setFocus(this.listFocus());
        return true;
      }
      return editText(this.focus === 'name' ? this.fortressName : this.rename, press);
    }
    if (press.key === 'Esc') {
      // A find in use is the first thing `Esc` takes back; then the screen, after asking when there are edits to lose.
      const find = this.tab === 0 ? this.skillFind : this.tab === 2 ? null : this.filter;
      if (find !== null && find.value.length > 0) {
        if (this.tab === 3) find.value = '';
        else this.keepCursor(() => { find.value = ''; });
      } else this.leave();
      return true;
    }
    const action = this.keymap.resolve('embark', press);
    if (action !== null) {
      switch (action.id) {
        case 'tab':
          // `4` (Items) exists only in testing mode.
          if (Number(action.arg) < this.tabCount()) this.setTab(Number(action.arg));
          return true;
        case 'adjust':
          this.adjust(Number(action.arg));
          return true;
        case 'clear':
          this.clear();
          return true;
        case 'reroll':
          this.reroll();
          return true;
        case 'rename':
          this.startRename();
          return true;
        case 'presets':
          this.togglePresets();
          return true;
        case 'loadouts':
          this.openLoadouts();
          return this.loadouts !== null;
        case 'embark':
          this.confirm();
          return true;
        case 'testing':
          this.toggleTesting();
          return true;
        case 'add':
          if (this.testing && this.tab === 0) this.addDwarf();
          else if (this.testing && this.tab === 3) this.addItem();
          return true;
        case 'remove':
          if (this.testing && this.tab === 0) this.removeDwarf();
          else if (this.testing && this.tab === 3) this.draft.removeSelected(this.items.selected, (cmd) => this.apply(cmd));
          return true;
        case 'skill_all':
          if (this.testing && this.tab === 0) this.skillAll();
          return true;
        default:
          break;
      }
    }
    const panel = this.keymap.resolve('panel', press);
    if (panel === null) return false;
    switch (panel.id) {
      case 'across': {
        if (this.tab === 3) {
          this.draft.adjust(this.items.selected, panel.arg === '←' ? -1 : 1, this.filter.value, this.session, (cmd) => this.apply(cmd));
          return true;
        }
        if (this.tab === 0) {
          // The party is on the left, the skills on the right.
          this.setFocus(panel.arg === '←' ? 'party' : 'skills');
          return true;
        }
        if (this.tab !== 1) return false;
        const d = panel.arg === '←' ? -1 : 1;
        this.setCategory((this.category + d + CHOSEN_VIEW + 1) % (CHOSEN_VIEW + 1));
        return true;
      }
      case 'select': {
        const { list, size } = this.focusedList();
        list.selected = Math.max(0, Math.min(size - 1, list.selected + (panel.arg === '↑' ? -1 : 1)));
        // On the Items tab a find is for one field: moving to another drops it.
        if (this.tab === 3) this.filter.value = '';
        return true;
      }
      case 'scroll': {
        if (this.tab === 0) {
          // The next or the last dwarf, from either list; the cursor keeps its skill.
          const n = this.session.party.length;
          this.party.selected = (this.party.selected + Number(panel.arg) + n) % n;
          return true;
        }
        const { list, size, page } = this.focusedList();
        list.selected = Math.max(0, Math.min(size - 1, list.selected + Number(panel.arg) * Math.max(1, page - 1)));
        if (this.tab === 3) this.filter.value = '';
        return true;
      }
      case 'field': {
        const fields = this.fields();
        const at = Math.max(0, fields.indexOf(this.focus));
        this.setFocus(fields[(at + Number(panel.arg) + fields.length) % fields.length] as Focus);
        return true;
      }
      case 'filter_focus':
        // `/` starts a new find on every tab: skills on Dwarves, every supply and animal on Supplies,
        // the selected field's choices on Items. The Animals tab has no find field of its own: the
        // Supplies find reaches the animals too.
        if (this.tab === 2) this.setTab(1);
        (this.tab === 0 ? this.skillFind : this.filter).value = '';
        this.setFocus('filter');
        return true;
      default:
        return false;
    }
  }

  /** `+`/`-` on the selected skill (Dwarves), quantity (Supplies, Animals) or Items row. */
  adjust(delta: number): void {
    if (this.tab === 0) {
      const skill = this.visibleSkills()[this.skills.selected];
      if (skill !== undefined) this.setSkill(this.party.selected, skill.id, delta);
      return;
    }
    if (this.tab === 3) {
      this.draft.adjust(this.items.selected, delta, this.filter.value, this.session, (cmd) => this.apply(cmd));
      return;
    }
    const row = this.rows()[this.items.selected];
    if (row !== undefined) this.setSupply(row, delta);
  }

  /**
   * A press on a row or a control of it, at once and again while it is held: the first time after
   * `EMBARK_REPEAT_FIRST_MS`, then every `EMBARK_REPEAT_MS`, until `run` changes nothing, the button is
   * let go, or the pointer leaves `rect`.
   */
  private press(rect: Rect, run: () => boolean): void {
    const now = this.host.now;
    this.held = run() && now !== undefined ? { rect, run, at: now() + EMBARK_REPEAT_FIRST_MS } : null;
  }

  /** A held press acts again when its time has come; the screen is drawn every frame. */
  private repeatHeld(): void {
    const held = this.held;
    const now = this.host.now?.();
    if (held === null || now === undefined || now < held.at) return;
    if (held.run()) held.at = now + EMBARK_REPEAT_MS;
    else this.held = null;
  }

  pointerDown(p: CellPointer): void {
    this.flash = null;
    this.held = null;
    if (p.button !== 2) {
      if (this.focus === 'rename' && p.button === 0 && (this.last?.hitAt(p.col, p.row) ?? null) !== null) {
        this.keepRename();
        this.setFocus('party');
      }
      clickHit(this.last, p);
      return;
    }
    // A right press takes one away, but not through an open menu, panel or question.
    if (this.presets.open || this.pendingPreset !== null || this.loadouts?.open === true) return;
    this.lowering.find((l) => inside(l.rect, p))?.run();
  }

  pointerUp(): void {
    this.held = null;
  }

  pointerMove(p: CellPointer): void {
    if (this.held !== null && !inside(this.held.rect, p)) this.held = null;
    if (this.itemArea === null || !inside(this.itemArea, p)) this.settleChosen();
  }

  /** The wheel scrolls the list under the pointer, three rows a notch; the selection stays in view. */
  wheel(w: CellWheel): void {
    this.held = null;
    if (this.focus === 'rename') {
      this.keepRename();
      this.setFocus('party');
    }
    const step = Math.sign(w.dy) * EMBARK_WHEEL_ROWS;
    const scroll = (list: ListState, size: number, page: number): void => {
      list.scroll = Math.max(0, Math.min(Math.max(0, size - page), list.scroll + step));
      list.selected = Math.max(list.scroll, Math.min(list.scroll + page - 1, list.selected));
    };
    if (this.tab === 0 && w.col < 30) scroll(this.party, this.session.party.length, this.shown.party);
    else if (this.tab === 0) scroll(this.skills, this.visibleSkills().length, this.shown.skills);
    // The Items tab draws its form and lines whole: the wheel moves the selection.
    else if (this.tab === 3) {
      this.items.selected = Math.max(0, Math.min(this.draft.rowCount(this.session) - 1, this.items.selected + step));
      this.filter.value = '';
    }
    else scroll(this.items, this.rows().length, this.shown.items);
  }
}
