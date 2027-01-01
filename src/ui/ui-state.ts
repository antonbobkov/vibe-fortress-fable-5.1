/**
 * The presentation state and its save section.
 *
 * `schemas/system-state.md` § UiState: `{ camX, camY, z, zoom, panel, overlays, logTail }`, and
 * 24 § State: "Camera, z, zoom, overlays, hints shown and the open panel are saved in the `ui`
 * section". The live state adds what is not saved: the look cursor and whether the sidebar is
 * shown (`Tab` "toggles it without changing the panel").
 */

import { freshPersons, readPersons, type PersonsMemory } from './persons';
import { freshQuiet, readQuiet, type QuietMemory } from './quiet-days';
import { freshVoices, readVoices, type VoiceMemory } from './voices';
import type { LogLine, VerminTaken } from './announcements';
import { LOG_SAVED_LINES } from './constants';
import { readDire, type DireMemory } from './dire-need';
import type { DrinkTold, FoodTold } from './drink-low';
import type { FireTold } from './fire-watch';
import type { HintHold, HintQuiet } from './hints';
import type { LooseGoods } from './loose-goods';

export interface UiState {
  camX: number;
  camY: number;
  z: number;
  zoom: number;
  panel: string | null;
  /** `Tab` hides the sidebar without closing the panel. */
  sidebar: boolean;
  overlays: string[];
  /** 24 § Hints: once-only presentation state. */
  hintsShown: string[];
  hintPending: string[];
  /** 24 § Hints, The lesson: the hints held back for it; null when none are. */
  hintHold: HintHold | null;
  /** 24 § Hints, A fight and a death: the hints held back for one; null when none is. */
  hintQuiet: HintQuiet | null;
  hintBareSince: [number, number][];
  hintUnreachableSince: [number, number][];
  /**
   * The tiles walked on the fortress's latest errands to bed and to food or drink, at most
   * `WALK_HINT_ERRANDS` of each, oldest first (`hint_walk_beds`, `hint_walk_food`).
   */
  hintWalks: { beds: number[]; food: number[] };
  /** The first dangerous arrival has been announced (and paused the game, once per fortress). */
  wildlifeAlerted: boolean;
  /** First deepsilver vein discovery unlocks the Deep gauge. */
  deepFound: boolean;
  /** The fortress's first named miasma line has said where rotten food belongs (24 § Announcements). */
  miasmaAdvised: boolean;
  /** The fortress has admitted a patient (17's `PatientAdmitted`): the hospital's standing alert holds from then. */
  patientSeen: boolean;
  /** 21 § Player-facing behavior: the waves so far when the hall's wealth last stood at the mark they set, 0 for never. */
  wealthStood: number;
  /** 18 § Player-facing behavior, The hall lies open: whether the Hearth alert's doors could shut the hall when it was last looked at; null before the first look. */
  hallShut: boolean | null;
  /** The same: the way in told last, null for none; what is built or dug by it has the hall looked at again. */
  hallHole: number | null;
  /** 24 § Announcements and the log: the lines told once in a hall that it has had: `bar`, `forged` (The great moments), `placed` (Placed and waiting), and the event type of each `once` row (`DeepsilverMined`). */
  onceTold: string[];
  /** 24 § Announcements and the log, Loose and costly: the costly things that lie loose, since when, and when that was last told; null for none (saved). */
  looseGoods: LooseGoods | null;
  /** Outdoor water froze or thawed (04's `TileFrozen`, `TileThawed`) since the last spring line, which then says the river runs again (06). */
  waterFroze: boolean;
  /** A farm of the fortress has borne (07's `CropHarvested`): from then the surplus rot note may say to farm less (24 § Announcements). */
  cropHarvested: boolean;
  /** 08 § Vermin: what the hall's animals caught since the season began, for the season's last note. */
  verminTaken: VerminTaken[];
  /** 24 § Announcements and the log, More than one voice: the wordings told, and how the last of a kind went (saved when there are any). */
  voices: VoiceMemory;
  /** What each dwarf has done and been through (24 § Inspection, What the hall tells of him); saved. */
  persons: PersonsMemory;
  /** The small lines of the quiet weeks, and whom they were about (24 § Announcements and the log); saved. */
  quiet: QuietMemory;
  /** 24 § Announcements and the log, Drink runs low: what the drink line told last, or null (saved when told). */
  drinkTold: DrinkTold | null;
  /** 24 § Announcements and the log, Starving: the dry and the hungry spell as last told of; empty before any (saved when there is one). */
  dire: DireMemory;
  /** 24 § Announcements and the log, Food a standing order eats: what its line told last, or null (saved when told). */
  foodTold: FoodTold | null;
  /** 05 § Player-facing behavior: the fires that burn; null before the first is looked at (saved while one burns). */
  fires: FireTold[] | null;
  /** Each breached cavern and its breach tile, `[cavern, tile]`, from `CavernBreached` (the threats panel says where). */
  breaches: [number, number][];
  cursor: { x: number; y: number } | null;
  /**
   * A tile a log line marked (a breach, or a line whose focus the view went to): drawn as the
   * cursor is, on its own level, while the cursor is not shown. Not saved.
   */
  mark: { x: number; y: number; z: number } | null;
}

type LineLinks = Pick<LogLine, 'idea' | 'feast' | 'harvest' | 'raiders' | 'tale' | 'goods'>;

/** What a log line opens (its idea, feast, raiders, tale or stockpiles), and nothing else of it. */
function linksOf(l: LineLinks): LineLinks {
  return {
    ...(typeof l.idea === 'number' ? { idea: l.idea } : {}), ...(l.feast === true ? { feast: true as const } : {}), ...(l.harvest === true ? { harvest: true as const } : {}),
    ...(typeof l.raiders === 'number' ? { raiders: l.raiders } : {}), ...(typeof l.tale === 'number' ? { tale: l.tale } : {}), ...(l.goods === true ? { goods: true as const } : {}),
  };
}

/** The `ui` save section (`save-format.md` § Sections: `ui`, JSON, `UiState`). */
export interface SavedUiState {
  readonly camX: number;
  readonly camY: number;
  readonly z: number;
  readonly zoom: number;
  readonly panel: string | null;
  readonly overlays: readonly string[];
  readonly hintsShown: readonly string[];
  readonly hintPending: readonly string[];
  readonly hintQuiet?: { readonly until: number; readonly waiting: readonly { readonly id: string; readonly text?: string }[] };
  readonly hintHold?: { readonly last: number; readonly waiting: readonly { readonly id: string; readonly text?: string }[] };
  readonly hintBareSince: readonly [number, number][];
  readonly hintUnreachableSince?: readonly [number, number][];
  readonly hintWalks?: { readonly beds?: readonly number[]; readonly food?: readonly number[] };
  readonly wildlifeAlerted?: boolean;
  readonly deepFound?: boolean;
  readonly miasmaAdvised?: boolean;
  readonly patientSeen?: boolean;
  readonly wealthStood?: number;
  readonly hallShut?: boolean;
  readonly hallHole?: number;
  readonly onceTold?: readonly string[];
  readonly looseGoods?: { readonly since: readonly [number, number][]; readonly told?: number };
  readonly waterFroze?: boolean;
  readonly cropHarvested?: boolean;
  readonly verminTaken?: readonly VerminTaken[];
  readonly voices?: { readonly told?: Readonly<Record<string, readonly string[]>>; readonly last?: Readonly<Record<string, string>> };
  readonly persons?: PersonsMemory;
  readonly quiet?: QuietMemory;
  readonly drinkTold?: { readonly level: number; readonly tick: number };
  readonly dire?: DireMemory;
  readonly foodTold?: { readonly food: number; readonly tick: number };
  readonly fires?: readonly FireTold[];
  readonly breaches?: readonly [number, number][];
  readonly logTail: readonly { tick: number; severity: string; text: string; count?: number; focus?: number; category?: string; subject?: number; key?: string; days?: number; last?: number; named?: number[]; idea?: number; feast?: true; harvest?: true; raiders?: number; tale?: number; goods?: true }[];
}

export function defaultUiState(z: number): UiState {
  return { camX: 0, camY: 0, z, zoom: 1, panel: null, sidebar: true, overlays: ['designations', 'zones'],
    hintsShown: [], hintPending: [], hintHold: null, hintQuiet: null, hintBareSince: [], hintUnreachableSince: [], hintWalks: { beds: [], food: [] }, wildlifeAlerted: false, deepFound: false, miasmaAdvised: false, patientSeen: false, wealthStood: 0, hallShut: null, hallHole: null, onceTold: [], looseGoods: null, waterFroze: false, cropHarvested: false, verminTaken: [], voices: freshVoices(), persons: freshPersons(), quiet: freshQuiet(), drinkTold: null, dire: {}, foodTold: null, fires: null, breaches: [], cursor: null, mark: null };
}

/**
 * The fields that are the view, not the fortress: the camera, level, zoom, open panel, sidebar,
 * overlays, cursor and mark. Every other field belongs to one fortress.
 */
const VIEW_FIELDS: ReadonlySet<keyof UiState> = new Set<keyof UiState>(['camX', 'camY', 'z', 'zoom', 'panel', 'sidebar', 'overlays', 'cursor', 'mark']);

/**
 * A new fortress, or a load with no `ui` section, keeps nothing of the fortress before it (24 § State):
 * every field but the view's is set as `defaultUiState` sets it, so a field added later is cleared too.
 */
export function resetFortressState(ui: UiState): void {
  const fresh = defaultUiState(ui.z);
  const target = ui as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(fresh)) {
    if (!VIEW_FIELDS.has(key as keyof UiState)) target[key] = value;
  }
}

function copyFire(f: FireTold): FireTold {
  return { ...f, live: [...f.live], trees: [...f.trees], took: f.took.map(([id, n]): [string, number] => [id, n]), burned: [...f.burned] };
}

/** The saved form: the state's persistent fields and the last `LOG_SAVED_LINES` log lines. */
export function toSaved(ui: UiState, log: readonly LogLine[]): SavedUiState {
  const tail = log.slice(Math.max(0, log.length - LOG_SAVED_LINES));
  return {
    camX: ui.camX,
    camY: ui.camY,
    z: ui.z,
    zoom: ui.zoom,
    panel: ui.panel,
    overlays: [...ui.overlays],
    hintsShown: [...ui.hintsShown],
    hintPending: [...ui.hintPending],
    ...(ui.hintQuiet === null ? {} : { hintQuiet: { until: ui.hintQuiet.until, waiting: ui.hintQuiet.waiting.map((one) => ({ ...one })) } }),
    ...(ui.hintHold === null ? {} : { hintHold: { last: ui.hintHold.last, waiting: ui.hintHold.waiting.map((one) => ({ ...one })) } }),
    hintBareSince: ui.hintBareSince.map(([id, tick]) => [id, tick]),
    ...(ui.hintUnreachableSince.length === 0 ? {} : { hintUnreachableSince: ui.hintUnreachableSince.map(([id, tick]): [number, number] => [id, tick]) }),
    ...(ui.hintWalks.beds.length === 0 && ui.hintWalks.food.length === 0 ? {} : { hintWalks: { beds: [...ui.hintWalks.beds], food: [...ui.hintWalks.food] } }),
    ...(ui.wildlifeAlerted ? { wildlifeAlerted: true } : {}),
    deepFound: ui.deepFound,
    ...(ui.miasmaAdvised ? { miasmaAdvised: true } : {}),
    ...(ui.patientSeen ? { patientSeen: true } : {}),
    ...(ui.wealthStood === 0 ? {} : { wealthStood: ui.wealthStood }),
    ...(ui.hallShut === null ? {} : { hallShut: ui.hallShut }),
    ...(ui.hallHole === null ? {} : { hallHole: ui.hallHole }),
    ...(ui.onceTold.length === 0 ? {} : { onceTold: [...ui.onceTold] }),
    ...(ui.looseGoods === null ? {} : { looseGoods: { ...ui.looseGoods, since: ui.looseGoods.since.map(([id, tick]): [number, number] => [id, tick]) } }),
    ...(ui.waterFroze ? { waterFroze: true } : {}),
    ...(ui.cropHarvested ? { cropHarvested: true } : {}),
    ...(ui.verminTaken.length === 0 ? {} : { verminTaken: ui.verminTaken.map((t) => ({ ...t, by: [...t.by] })) }),
    ...(Object.keys(ui.voices.told).length + Object.keys(ui.voices.last).length === 0 ? {} : { voices: readVoices(ui.voices) }),
    ...(ui.quiet.last < 0 ? {} : { quiet: readQuiet(ui.quiet) }),
    ...(ui.persons.begun ? { persons: readPersons(ui.persons) } : {}),
    ...(ui.drinkTold === null ? {} : { drinkTold: { level: ui.drinkTold.level, tick: ui.drinkTold.tick } }),
    ...(Object.keys(ui.dire).length === 0 ? {} : { dire: readDire(ui.dire) }),
    ...(ui.foodTold === null ? {} : { foodTold: { food: ui.foodTold.food, tick: ui.foodTold.tick } }),
    ...(ui.fires === null || ui.fires.length === 0 ? {} : { fires: ui.fires.map(copyFire) }),
    ...(ui.breaches.length === 0 ? {} : { breaches: ui.breaches.map(([cavern, tile]): [number, number] => [cavern, tile]) }),
    logTail: tail.map((l) => ({ tick: l.tick, severity: l.severity, text: l.text,
      ...(l.count > 1 ? { count: l.count } : {}),
      ...(l.focus === undefined ? {} : { focus: l.focus }),
      ...(l.category === undefined ? {} : { category: l.category }),
      ...(l.subject === undefined ? {} : { subject: l.subject }),
      ...(l.key === undefined ? {} : { key: l.key }),
      ...(l.days === undefined || l.days <= 1 ? {} : { days: l.days }),
      ...(l.last === undefined ? {} : { last: l.last }),
      ...(l.named === undefined || l.named.length === 0 ? {} : { named: [...l.named] }),
      ...linksOf(l) })),
  };
}

/** Apply a saved section to the live state; returns the log lines it carried. */
export function fromSaved(ui: UiState, saved: SavedUiState): LogLine[] {
  ui.camX = saved.camX;
  ui.camY = saved.camY;
  ui.z = saved.z;
  ui.zoom = saved.zoom;
  ui.panel = saved.panel;
  ui.sidebar = true;
  ui.overlays = [...saved.overlays];
  ui.hintsShown = [...(saved.hintsShown ?? [])];
  ui.hintPending = [...(saved.hintPending ?? [])];
  const hold = saved.hintHold;
  ui.hintHold = hold !== undefined && Number.isInteger(hold.last) && Array.isArray(hold.waiting) ? { last: hold.last, waiting: hold.waiting.map((one) => ({ ...one })) } : null;
  const quiet = saved.hintQuiet;
  ui.hintQuiet = quiet !== undefined && Number.isInteger(quiet.until) && Array.isArray(quiet.waiting) ? { until: quiet.until, waiting: quiet.waiting.map((one) => ({ ...one })) } : null;
  ui.hintBareSince = (saved.hintBareSince ?? []).map(([id, tick]) => [id, tick]);
  ui.hintUnreachableSince = (saved.hintUnreachableSince ?? []).map(([id, tick]) => [id, tick]);
  const walks = (list: readonly number[] | undefined): number[] => Array.isArray(list) ? list.filter((n) => typeof n === 'number' && Number.isFinite(n)) : [];
  ui.hintWalks = { beds: walks(saved.hintWalks?.beds), food: walks(saved.hintWalks?.food) };
  ui.wildlifeAlerted = saved.wildlifeAlerted === true;
  ui.deepFound = saved.deepFound ?? false;
  ui.miasmaAdvised = saved.miasmaAdvised === true;
  ui.patientSeen = saved.patientSeen === true;
  ui.wealthStood = Number.isInteger(saved.wealthStood) ? saved.wealthStood as number : 0;
  ui.hallShut = typeof saved.hallShut === 'boolean' ? saved.hallShut : null;
  ui.hallHole = Number.isInteger(saved.hallHole) ? saved.hallHole as number : null;
  ui.onceTold = Array.isArray(saved.onceTold) ? saved.onceTold.filter((id) => typeof id === 'string') : [];
  const loose = saved.looseGoods;
  ui.looseGoods = loose !== undefined && Array.isArray(loose.since) ? { since: loose.since.map(([id, tick]) => [id, tick]), ...(Number.isInteger(loose.told) ? { told: loose.told as number } : {}) } : null;
  ui.waterFroze = saved.waterFroze === true;
  ui.cropHarvested = saved.cropHarvested === true;
  ui.verminTaken = (saved.verminTaken ?? []).map((t) => ({ species: t.species, by: [...t.by], n: t.n }));
  ui.voices = readVoices(saved.voices);
  ui.persons = readPersons(saved.persons);
  ui.quiet = readQuiet(saved.quiet);
  const told = saved.drinkTold;
  ui.drinkTold = told !== undefined && (told.level === 0 || told.level === 1 || told.level === 2) && Number.isInteger(told.tick) ? { level: told.level, tick: told.tick } : null;
  ui.dire = readDire(saved.dire);
  const food = saved.foodTold;
  ui.foodTold = food !== undefined && Number.isInteger(food.food) && Number.isInteger(food.tick) ? { food: food.food, tick: food.tick } : null;
  ui.fires = Array.isArray(saved.fires) ? saved.fires.map(copyFire) : null;
  ui.breaches = (saved.breaches ?? []).map(([cavern, tile]) => [cavern, tile]);
  ui.cursor = null;
  ui.mark = null;
  return saved.logTail.map((l) => ({
    tick: l.tick,
    severity: l.severity === 'danger' || l.severity === 'alert' ? l.severity : 'note',
    text: l.text,
    count: typeof l.count === 'number' && Number.isInteger(l.count) && l.count > 1 ? l.count : 1,
    ...(l.focus === undefined ? {} : { focus: l.focus }),
    ...(l.category === undefined ? {} : { category: l.category }),
    ...(typeof l.subject === 'number' ? { subject: l.subject } : {}),
    // T-725: an older save's lines have no key; the legend reads theirs back from the text.
    ...(typeof l.key === 'string' && l.key !== '' ? { key: l.key } : {}),
    // T-741: a standing alert's days in a row; an older save's lines have none (one day).
    ...(typeof l.days === 'number' && Number.isInteger(l.days) && l.days > 1 ? { days: l.days } : {}),
    ...(typeof l.last === 'number' ? { last: l.last } : {}),
    // The creatures a line names (the immigrants'); an older save's lines have none.
    ...(Array.isArray(l.named) && l.named.length > 0 ? { named: l.named.filter((id): id is number => typeof id === 'number') } : {}),
    // What a line opens; an older save's lines open their places.
    ...linksOf(l),
  }));
}

/** The map's cursor cell as drawn: the cursor, else a log line's mark when the view is on its level (24 § Announcements and the log). */
export function shownCursor(ui: Readonly<UiState>): { x: number; y: number } | null {
  if (ui.cursor !== null) return ui.cursor;
  return ui.mark !== null && ui.mark.z === ui.z ? { x: ui.mark.x, y: ui.mark.y } : null;
}
