/**
 * The units panel: `ui-screens/fortress-screen.md` § Sidebar open (units panel) and `10`
 * § Player-facing behavior ("a table of every dwarf with name, profession, activity, mood tier
 * glyph"). Rows: `▶` marks the cursor and `•` a marked row; the mood tier glyph follows the name;
 * the activity is `dwarves.activityText`. The profession is the `profession` of the dwarf's
 * highest skill (`skills-and-professions.md`, ties by the skill table's order; "Peasant" with no
 * skill, D-077).
 *
 * U-06 (UI audit M10, § 3 "Multi-select units"): `Space` marks rows, `Shift`-click a range, `*`
 * all; an action then applies to every marked dwarf when the cursor's row is marked, else to the
 * cursor's dwarf. `[S-t] title` opens a list of the four titles (`AssignTitle`; one holder each,
 * so it acts on the cursor's dwarf), `[S-n] rename` the `text_input` dialog (`RenameDwarf`),
 * `[S-m]` adds the selection to a squad (`SetSquadMembers`), `[S-l]` with marks opens the labor
 * manager on them, and `[` `]` move the sleep hour (`SetSchedule`). The new keys avoid the panel
 * hotkeys (D-U2).
 *
 * T-678: a tab row, `[1] Dwarves` (all of the above) and `[2] All`, every creature the map draws
 * (`units-all.ts`); `[g]` shows one kind or all, `[w]` puts the wounded first, `Enter`, a double
 * click or a click on the cursor's row inspects, `[c]` centres. The dwarf actions stay on the
 * Dwarves tab.
 *
 * 10 § Inspiration: a section under the dwarves lists the ideas of the inspired (`units-ideas.ts`);
 * `[v]` puts the cursor in it, and `Enter` or a click opens one's page, to read it whole and answer it.
 */

import { C } from '@core/components';
import type { Command } from '@core/commands';
import { SQUAD_MAX_SIZE } from '@core/constants';
import { Designation, TileKind } from '@core/map3d';
import { liesAsleep } from '@core/movement';
import type { EntityId, MoodTier, TileIndex } from '@core/types';
import type { KeyPress } from '@platform/input';
import type { Rect } from '@render/cellbuffer';
import type { CombatReader, SquadWithId } from '@systems/combat';
import { CARRIED_ACTIVITY, COMING_UP_ACTIVITY, WAITING_BELOW_ACTIVITY, HOLDING_WOUND_ACTIVITY, DWARF_NAME_MAX, INSPIRED_JOB, NO_JOB, RETREAT_ACTIVITY, UNCONSCIOUS_ACTIVITY, type InspirationView } from '@systems/dwarves';
import type { HealthReader } from '@systems/health';
import type { JobsReader } from '@systems/jobs';
import type { MoraleReader } from '@systems/morale';
import { TITLE_IDS, UI_COMPACT_SPACING, UNITS_ACTIVITY_MIN_COLS, UNITS_ACTIVITY_WHOLE_COLS } from '../constants';
import type { Surface } from '../surface';
import { awayRoll } from '../sorties/words';
import { captionButtons, clampList, CursorHold, label, Marks, separator, table, tabs, tabsWidth, type ListState } from '../widgets';
import { jobBlockText, whimBeddingText, whimElsewhere, whimHalfText, whimKind, whimMaker, whimNearestText, whimOrder, whimProgressText, whimSkillText, whimToMake, whimToPlace, whimWhereMade, wrapText, zoneName } from '../messages';
import { chiefMedicJoins } from '../wounded-wait';
import { roomRaiseLines } from './zones';
import type { BuildingsReader } from '@systems/buildings';
import { markPortrait } from '../graphical/portraits';
import { isCutOff, shutInNeed } from '../shut-in';
import { INSPIRE_FROM_YEAR, INSPIRE_MIN_LEVEL, LINGERERS_MAX } from '@systems/dwarves/constants';
import { ideaOf, inspiredJobText } from '../inspiration';
import { drawIdeaPage, ideasInOrder, layoutSection } from './units-ideas';
import { drawHarvestPage, harvestLine, harvestOf } from './units-harvest';
import { drawMidwinterPage, midwinterLine, midwinterOf } from './units-midwinter';
import { drawTravellerPage, travellerAsked, travellerLine } from './units-traveller';
import { accel, confirmThen, type PanelContext } from './context';
import { nightsOf, type HarvestView, type MidwinterView } from '@systems/dwarves';
import type { GuestView, TravellerView } from '@systems/immigration';
import { drawGuestPage, guestAsked, guestBuys, guestLine, type GuestAnswer } from './units-guest';
import { isWeaponSkill, TRIAL_PREFIX } from '@systems/workshops';
import { allCreatures, creatureFact, creatureGlyph, isWounded, kindCounts, CREATURE_KINDS, type CreatureKind, type CreatureRow } from './units-all';

type TitleId = (typeof TITLE_IDS)[number];

/** The skill a title's work is done with (10 § Titles); the Thane's and the Warden's use none. */
const TITLE_SKILLS: Readonly<Partial<Record<TitleId, string>>> = { broker: 'trading', chief_medic: 'medicine' };

interface DwarvesReaderLike {
  list(): EntityId[];
  activityText(id: EntityId): string;
  isTipsy?(id: EntityId): boolean;
  whim?(): { readonly id: string; readonly text: string; readonly met: boolean; readonly have: number; readonly count?: number; readonly done?: true } | null;
  skill(id: EntityId, skill: string): number;
  isChild?(id: EntityId): boolean;
  holder?(title: TitleId): EntityId;
  unsheltered?(): EntityId[];
  lingerers?(): EntityId[];
  inspirations?(): InspirationView[];
  restingMakers?(): { readonly dwarfId: EntityId; readonly days: number }[];
}

interface SkillRow {
  readonly id: string;
  readonly profession?: string | null;
  readonly military?: string | null;
  readonly labor?: string | null;
}

/**
 * The fewest cells of the name column (the cursor mark, the name and a blank) and the cells of the
 * mood glyph after it; the name column widens to the longest name shown while the activity keeps
 * `UNITS_ACTIVITY_MIN_COLS`.
 */
const NAME_COLS = 14;
const MOOD_COLS = 2;

/** The cells the All tab's fact keeps when it narrows the names: "Hostile, attacking" (T-678). */
const ALL_FACT_COLS = 18;

/**
 * Graphics mode (24 § Graphical interface › Graphical layouts): the cells a row's portrait takes
 * before the name (the portrait and a blank), and the cells the activity's icon takes before the
 * activity (the icon and a blank).
 */
export const UNITS_PORTRAIT_COLS = 2;
export const UNITS_ICON_COLS = 2;

/** The glyph under an activity icon: what shows until the icon has a picture. */
export const ACTIVITY_ICON_GLYPH = '∙';

/** Rows under the table: the six action rows. */
const ACTION_ROWS = 6;

/** Rows the Thane line may wrap to. */
const WHIM_ROWS = 10;

/**
 * T-1794: which smoothed tiles of the Thane's bedroom are still to be marked, by the wall they lie in, and how many
 * marked ones wait and for what: " Not marked: 5 in the east wall, 2 in the south wall. 3 wait: no path."
 */
function engraveLeft(ctx: PanelContext): string {
  if (!ctx.readers.has('11') || !ctx.readers.has('14') || !ctx.readers.has('10')) return '';
  const { readers: { map }, strings } = ctx;
  const b = ctx.readers.of<BuildingsReader>('14');
  const dwarves = ctx.readers.of<{ list(): EntityId[]; titles(id: EntityId): readonly string[] }>('10');
  const thane = dwarves.list().find((id) => dwarves.titles(id).includes('thane'));
  const zoneId = thane === undefined ? 0 : b.bedroomOf(thane);
  const room = zoneId === 0 ? undefined : b.zone(zoneId);
  const plain = room === undefined ? [] : b.roomDiagnostics(zoneId)?.plainTiles ?? [];
  if (room === undefined || plain.length === 0) return '';
  const own = new Set(room.tiles);
  const at = room.tiles.map((t) => map.unpack(t));
  const [west, east] = [Math.min(...at.map((p) => p.x)), Math.max(...at.map((p) => p.x))];
  const north = Math.min(...at.map((p) => p.y));
  const sideOf = (t: TileIndex): string => {
    const p = map.unpack(t);
    return own.has(t) ? 'floor' : p.x < west ? 'west' : p.x > east ? 'east' : p.y < north ? 'north' : 'south';
  };
  const unmarked = plain.filter((t) => map.designationAt(t) !== Designation.Engrave);
  // Nothing engraved and nothing marked yet: the wish's own words say what to do.
  const begun = unmarked.length < plain.length || (b.roomDiagnostics(zoneId)?.engraved ?? 0) > 0;
  const parts = !begun ? [] : ['floor', 'north', 'east', 'south', 'west'].flatMap((side) => {
    const n = unmarked.filter((t) => sideOf(t) === side).length;
    return n === 0 ? [] : [strings.get(`ui.units.whim_engrave.${side}`, { n })];
  });
  const marked = new Set(plain);
  const jobs = ctx.readers.of<JobsReader>('11');
  const stuck = jobs.list('blocked').filter((job) => job.target.kind === 'tile' && marked.has(job.target.ref) && jobs.typeOf(job.id) === 'engrave');
  const first = stuck[0];
  return (parts.length === 0 ? '' : ` ${strings.get('ui.units.whim_engrave_unmarked', { list: parts.join(', ') })}`)
    + (first === undefined ? '' : ` ${strings.get('ui.units.whim_engrave_stuck', { n: stuck.length, why: jobBlockText(ctx, first).short })}`);
}

/**
 * 24 § Panels, the units panel's Thane line (10 § The Thane's whim): what the Thane wishes for, by
 * the end of which season, how far the fortress is with it and whether it is met now, then, while it
 * is not, where its item is made.
 */
export function whimLine(ctx: PanelContext, whim: { readonly id: string; readonly text: string; readonly met: boolean; readonly have: number; readonly count?: number; readonly made?: true; readonly done?: true }): string {
  const s = ctx.strings;
  if (whim.done === true) return s.get('ui.units.whim_done', { whim: whim.text });
  const progress = whimProgressText(s, ctx.registry, whim.id, whim.have, whim.count, whim.made === true);
  const text = s.get(whim.met ? 'ui.units.whim_met' : 'ui.units.whim_unmet', { whim: whim.text, season: ctx.readers.calendar.seasonName, progress });
  if (!whim.met && whimKind(ctx.registry, whim.id) === 'tier') return whimHallText(ctx, text);
  if (!whim.met && whimKind(ctx.registry, whim.id) === 'smoothed') return s.get('ui.units.whim_smooth', { text });
  if (!whim.met && whimKind(ctx.registry, whim.id) === 'engraved') return `${s.get('ui.units.whim_engrave', { text })}${engraveLeft(ctx)}`;
  // A bed made up and a masterwork of any craft name no workshop of their item: how each comes about is its own sentence.
  const how = whim.met ? '' : whimBeddingText(ctx.registry, whim.id, s, ctx.readers) || whimNearestText(ctx.registry, whim.id, s, ctx.readers);
  if (how !== '') return `${text} ${how}`;
  // What only waits to be placed says so in place of where it is made.
  const half = whim.met ? '' : whimHalfText(ctx.registry, whim.id, s, ctx.readers);
  const elsewhere = whim.met ? null : whimElsewhere(ctx.registry, whim.id, s, ctx.readers);
  const place = whim.met ? '' : whimToPlace(ctx.registry, whim.id, s, ctx.readers);
  // A whim of a quality names, of the workshops that make its item, only those of the maker the skill sentence names.
  const toMake = !whim.met && whimToMake(ctx.registry, whim.id, ctx.readers);
  const maker = !toMake ? null : whimMaker(ctx.registry, whim.id, ctx.readers);
  const where = !toMake ? '' : whimWhereMade(ctx.registry, whim.id, ctx.strings, ctx.readers, maker ?? undefined);
  const halved = half === '' ? text : `${text} ${half}`;
  const standing = elsewhere === null ? halved : s.get('ui.units.whim_elsewhere', { text: halved, ...elsewhere });
  const making = where === '' ? standing : s.get('ui.units.whim_where', { text: standing, where });
  const made = place === '' ? making : s.get('ui.units.whim_place', { text: making, items: place });
  // A whim of a quality names the skill that makes it and the fortress's best (10 § The Thane's whim).
  const skill = !toMake ? '' : whimSkillText(ctx.registry, whim.id, ctx.strings, ctx.readers);
  const told = skill === '' ? made : s.get('ui.units.whim_with_skill', { text: made, skill });
  // The order for it: given to the best of them alone, or already given.
  const order = !toMake || ctx.orderWish === undefined ? null : whimOrder(ctx.registry, whim.id, ctx.readers);
  if (order === null) return told;
  const quality = s.get(`ui.item.quality.${order.quality}`);
  return order.pieces.length > 0 ? s.get('ui.units.whim_order', { text: told, dwarf: order.dwarf, maker: order.maker }) : s.get('ui.units.whim_ordered', { text: told, dwarf: order.dwarf, quality });
}

/**
 * A `tier` whim not yet met names what raises the hearth hall, as the hall's own settings do (panels.md § Zones):
 * "… not yet. Hearth hall #1: Grand at 400: 228 to go · enclose it for ×1.5; Raises it: smooth 1 tile (+2). [z]".
 */
function whimHallText(ctx: PanelContext, text: string): string {
  if (!ctx.readers.has('14')) return text;
  const b = ctx.readers.of<BuildingsReader>('14');
  const tile = b.hearthHallTiles()[0];
  const hall = tile === undefined ? 0 : b.zoneAt(tile);
  // With no hearth hall zoned the hall is the hearth's square: zoning it is the way up.
  if (hall === 0 || b.zone(hall)?.type !== 'hearth_hall') return ctx.strings.get('ui.units.whim_hall_none', { text });
  const score = b.roomScore(hall);
  const diagnostics = b.roomDiagnostics(hall);
  const growth = b.roomGrowth(hall);
  if (score === undefined || diagnostics === undefined || growth === undefined) return text;
  const lines = diagnostics.missing.length === 0
    ? roomRaiseLines(ctx, score, diagnostics, growth, true).map((line) => line.text)
    : diagnostics.missing.map((missing) => ctx.strings.get(`ui.zone.needs.${missing}`));
  if (lines.length === 0) return text;
  return ctx.strings.get('ui.units.whim_hall', { text, hall: zoneName({ readers: ctx.readers, strings: ctx.strings }, hall), raise: lines.join('; ') });
}

export function dwarvesOf(ctx: PanelContext): EntityId[] {
  return ctx.readers.has('10') ? ctx.readers.of<DwarvesReaderLike>('10').list() : [];
}

export function nameOf(ctx: PanelContext, id: EntityId): string {
  return ctx.readers.entities.get(id, C.Creature)?.name ?? '';
}

/** The keys of the table, which wait while the cursor is in the ideas or an idea's page is open. */
const TABLE_KEYS: readonly string[] = ['w', 'g', 'i', 't', 'n', 'm', 'l', 'v', '*', '[', ']', '/'];
const LIST_KEYS: readonly string[] = ['↑', '↓', 'ArrowUp', 'ArrowDown', 'Enter'];
/** The mark after the name of a dwarf who holds a title, in the Units list (`fortress-screen.md` § Sidebar open). */
export const TITLE_MARK = '♦';
/** The mark after the name (and after a title's) of a dwarf with an idea (10 § Inspiration), in `inspired_violet`. */
export const INSPIRED_MARK = '*';

/** "R. Brightvein": the given name's initial and the rest of the name; null for a name of one word. */
function initialForm(name: string): string | null {
  const at = name.indexOf(' ');
  return at <= 0 ? null : `${Array.from(name)[0] ?? ''}. ${name.slice(at + 1)}`;
}

/** For a list of names, whose each shortened form is: the one name that shortens so, or null when two do. */
const formOwners = new WeakMap<readonly string[], ReadonlyMap<string, string | null>>();

/** {@link formOwners} of a list, worked out at its first name: each row of a list asks about the whole list. */
function ownersOf(names: readonly string[]): ReadonlyMap<string, string | null> {
  const known = formOwners.get(names);
  if (known !== undefined) return known;
  const owners = new Map<string, string | null>();
  for (const name of names) {
    const short = initialForm(name);
    if (short === null) continue;
    const owner = owners.get(short);
    if (owner === undefined) owners.set(short, name);
    else if (owner !== name) owners.set(short, null);
  }
  formOwners.set(names, owners);
  return owners;
}

/** `text` in `room` cells, its last cell `»` when it is cut. */
function cut(text: string, room: number): string {
  const chars = Array.from(text);
  if (chars.length <= room) return text;
  return room <= 0 ? '' : `${chars.slice(0, room - 1).join('')}»`;
}

/**
 * A dwarf's name in `room` cells, told apart from the other names of the list (`names`)
 * (`fortress-screen.md` § Sidebar open): the whole name when it fits; else, when no other name of
 * the list shortens the same way, the given name's initial and the rest ("R. Brightvein"), cut
 * with `»` if even that does not fit; else the whole name cut with `»`. `names` is not changed after
 * its first use here.
 */
export function fitName(name: string, room: number, names: readonly string[]): string {
  if (Array.from(name).length <= room) return name;
  const short = initialForm(name);
  const owner = short === null ? null : ownersOf(names).get(short);
  if (short !== null && (owner === undefined || owner === name)) return cut(short, room);
  return cut(name, room);
}

/** A dwarf with no activity text: the units list calls it idle. */
export function isIdle(ctx: PanelContext, id: EntityId): boolean {
  if (!ctx.readers.has('10')) return false;
  const text = ctx.readers.of<DwarvesReaderLike>('10').activityText(id);
  return text === '' || text === NO_JOB;
}

/** The need errands whose activity is the need's own name, read as verbs (10 § Player-facing behavior). */
const NEED_ACTIVITIES = new Set(['hunger', 'thirst', 'sleep', 'social', 'comfort', 'joy', 'wake', 'grave', 'pyre', 'feast', 'harvest', 'names', 'embers', 'embers_walk']);
/** The picture of a mourner's errand (10 § Mourning): company's at a wake and at a feast, rest's by a grave. */
const MOURNING_ICON: Readonly<Record<string, string>> = { wake: 'social', grave: 'comfort', pyre: 'joy', feast: 'social', harvest: 'social', names: 'social', embers: 'joy', embers_walk: 'joy' };
/** Rest's errand, by the activity 10 gives it. */
const SLEEP_ACTIVITY = 'sleep';

/**
 * Whether a creature is down (17 § Bleeding, pain, consciousness): a dwarf whose activity 10 gives
 * as unconscious or carried, any other creature 17 holds unconscious.
 */
export function isDown(ctx: Pick<PanelContext, 'readers'>, id: EntityId): boolean {
  const raw = ctx.readers.has('10') ? ctx.readers.of<DwarvesReaderLike>('10').activityText(id) : '';
  if (raw === UNCONSCIOUS_ACTIVITY || raw === CARRIED_ACTIVITY) return true;
  return ctx.readers.has('17') && !ctx.readers.of<HealthReader>('17').isConscious(id);
}

/**
 * The words of a creature that is down, over whatever it was doing when it fell: "Carried to the
 * hospital" while a carrier has a dwarf in its arms (17's `carry_patient`), or "Carried to the hearth hall" with no
 * bed to go to (17 § Patients and hospitals, *Under a roof*); "Unconscious in bed" on its patient's
 * bed, "Unconscious on the stairs" on a stair, "Unconscious on a ramp" on a ramp, else "Unconscious".
 */
function downLabel(ctx: Pick<PanelContext, 'readers' | 'strings'>, id: EntityId, raw: string): string {
  const { readers, strings } = ctx;
  if (raw === CARRIED_ACTIVITY) return strings.get((readers.entities.get(id, C.Patient)?.bedId ?? 0) === 0 ? 'ui.units.down_carried_roof' : 'ui.units.down_carried');
  const pos = readers.entities.get(id, C.Position);
  if (pos === undefined) return strings.get('ui.units.down');
  const tile = readers.map.index(pos.x, pos.y, pos.z);
  const bed = readers.entities.get(id, C.Patient)?.bedId ?? 0;
  if (bed !== 0 && readers.map.buildingAt(tile) === bed) return strings.get('ui.units.down_bed');
  const kind = readers.map.kindAt(tile);
  if (kind === TileKind.Ramp) return strings.get('ui.units.down_ramp');
  if (kind === TileKind.StairsUp || kind === TileKind.StairsDown || kind === TileKind.StairsUpDown) return strings.get('ui.units.down_stairs');
  return strings.get('ui.units.down');
}

/**
 * The words for an activity wherever a panel shows one (10 § Player-facing behavior): a creature in
 * a cage reads "Caged"; one that is down reads as {@link downLabel} says ("Unconscious on the
 * stairs"), over whatever it was doing; an idle dwarf
 * reads "Idle", or "Idle (no shelter)" while the hearth alert finds it no shelter; a need
 * errand reads as a verb ("Eating"); a job named for its recipe ("Craft (recipe)") names the recipe
 * ("Craft: wooden bolts"). Any other activity reads as 10 gives it; '' for a creature without one.
 */
export function activityLabel(ctx: Pick<PanelContext, 'readers' | 'registry' | 'strings'>, id: EntityId): string {
  if ((ctx.readers.entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0) return ctx.strings.get('ui.look.creature.caged');
  const raw = ctx.readers.has('10') ? ctx.readers.of<DwarvesReaderLike>('10').activityText(id) : '';
  if (isDown(ctx, id)) return downLabel(ctx, id, raw);
  if (!ctx.readers.has('10')) return '';
  if (raw === NO_JOB) return idleLabel(ctx, id);
  // 10 § Player-facing behavior: the sleep errand reads "Going to bed" until the dwarf lies asleep.
  if (raw === SLEEP_ACTIVITY && !liesAsleep(ctx.readers.entities, ctx.readers.map, id)) return ctx.strings.get('ui.units.need.to_bed');
  // 10 § Player-facing behavior: a civilian under the hearth alert, on its way to its shelter and in it.
  if (raw === RETREAT_ACTIVITY) {
    const at = ctx.readers.entities.get(id, C.Position);
    const there = at !== undefined && ctx.readers.entities.get(id, C.Brain)?.targetTile === ctx.readers.map.index(at.x, at.y, at.z);
    return ctx.strings.get(there ? 'ui.units.shelter.in' : 'ui.units.shelter.going');
  }
  if (raw === COMING_UP_ACTIVITY) return ctx.strings.get('ui.units.keep_out.coming_up');
  if (raw === WAITING_BELOW_ACTIVITY) return ctx.strings.get('ui.units.keep_out.waiting');
  if (raw === HOLDING_WOUND_ACTIVITY) return ctx.strings.get('ui.units.keep_out.holding', { dwarf: ctx.readers.entities.get(ctx.readers.entities.get(id, C.Brain)?.holds ?? 0, C.Creature)?.name ?? '' });
  if (NEED_ACTIVITIES.has(raw)) return ctx.strings.get(`ui.units.need.${raw}`);
  // 10 § Inspiration: the work goes by what it makes, "Making Stormfell".
  const type = ctx.registry.table<{ id: string; name: string }>('jobTypes').byId(INSPIRED_JOB)?.name;
  if (raw === type && ctx.readers.has('11')) return inspiredJobText(ctx, ctx.readers.of<JobsReader>('11').forWorker(id)) ?? raw;
  const RECIPE = ' (recipe)';
  if (raw.endsWith(RECIPE) && ctx.readers.has('11')) {
    const recipe = ctx.readers.of<JobsReader>('11').forWorker(id)?.data['recipe'];
    // 12 § Studies: a trial goes by the study it works out, which is no recipe of the table.
    if (typeof recipe === 'string' && recipe.startsWith(TRIAL_PREFIX) && ctx.registry.hasTable('studies')) {
      const study = ctx.registry.table<{ id: string; name: string }>('studies').byId(recipe.slice(TRIAL_PREFIX.length))?.name;
      if (study !== undefined) return ctx.strings.get('ui.units.study_job', { study: `${study.charAt(0).toLowerCase()}${study.slice(1)}` });
    }
    const name = typeof recipe === 'string' ? ctx.registry.table<{ id: string; name: string }>('recipes').byId(recipe)?.name : undefined;
    if (name !== undefined && name !== '') {
      return ctx.strings.get('ui.units.recipe_job', { job: raw.slice(0, -RECIPE.length), recipe: `${name.charAt(0).toLowerCase()}${name.slice(1)}` });
    }
  }
  return raw;
}

/** An idle dwarf's activity: "Idle", or "Idle (no shelter)" while the hearth alert has no shelter for it (it works as under a watchful alert). */
export function idleLabel(ctx: Pick<PanelContext, 'readers' | 'strings'>, id: EntityId): string {
  const unsheltered = ctx.readers.has('10') ? ctx.readers.of<DwarvesReaderLike>('10').unsheltered?.() ?? [] : [];
  return ctx.strings.get(unsheltered.includes(id) ? 'ui.units.idle_no_shelter' : 'ui.units.idle');
}

/** A dwarf shut away from the food or drink it needs now (`shutInNeed`), or cut off from the stores by what an alert named (`isCutOff`), and not down: the Units list has it first. */
export function isShutIn(ctx: Pick<PanelContext, 'readers'>, id: EntityId): boolean {
  return !isDown(ctx, id) && (isCutOff(ctx.readers, id) || shutInNeed(ctx.readers, id) !== null);
}

/** What the list says of a dwarf that {@link isShutIn}: "Shut in" once it hungers or thirsts for want of a way, "Cut off" before. */
function shutLabel(ctx: Pick<PanelContext, 'readers' | 'strings'>, id: EntityId): string {
  return ctx.strings.get(shutInNeed(ctx.readers, id) === null ? 'ui.units.cut_off' : 'ui.units.shut_in');
}

/** A dwarf's activity as the Units list gives it, on both tabs: "Shut in" or "Cut off" over anything else, "Idle", or {@link activityLabel}. */
export function unitsActivity(ctx: Pick<PanelContext, 'readers' | 'registry' | 'strings'>, id: EntityId): string {
  if (isShutIn(ctx, id)) return shutLabel(ctx, id);
  return isIdle(ctx as PanelContext, id) ? idleLabel(ctx, id) : activityLabel(ctx, id);
}

/**
 * The icon of what a dwarf is doing, before its activity in graphics mode (24 § Graphical
 * interface › Graphical layouts): `icon:activity/<caged|down|shut_in|idle|duty|other>`, a need
 * errand's `icon:need/<need>`, a job's labor `icon:labor/<labor>` (or `icon:job/<job type>` for a
 * job of no one labor).
 */
export function activityIcon(ctx: Pick<PanelContext, 'readers' | 'registry'>, id: EntityId): string {
  const { readers, registry } = ctx;
  if ((readers.entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0) return 'icon:activity/caged';
  if (isDown(ctx, id)) return 'icon:activity/down';
  if (isShutIn(ctx, id)) return 'icon:activity/shut_in';
  if (!readers.has('10')) return 'icon:activity/other';
  const raw = readers.of<DwarvesReaderLike>('10').activityText(id);
  if (raw === '' || raw === NO_JOB) return 'icon:activity/idle';
  if (NEED_ACTIVITIES.has(raw)) return `icon:need/${MOURNING_ICON[raw] ?? raw}`;
  const job = readers.has('11') ? readers.of<JobsReader>('11').forWorker(id) : undefined;
  const type = job === undefined ? undefined : registry.table<{ id: string; labor?: string }>('jobTypes').byIndex(job.type);
  if (type !== undefined) return type.labor !== undefined && registry.table<{ id: string }>('labors').byId(type.labor) !== undefined ? `icon:labor/${type.labor}` : `icon:job/${type.id}`;
  return readers.entities.get(id, C.Soldier)?.onDuty === true ? 'icon:activity/duty' : 'icon:activity/other';
}

/** How many dwarves are idle, for the panel title. */
export function idleCount(ctx: PanelContext): number {
  return dwarvesOf(ctx).filter((id) => isIdle(ctx, id)).length;
}

/**
 * The profession of the highest skill (the units panel and the creature inspector's identity line);
 * outside a squad a weapon skill's only for a dwarf with no civilian one (`skills-and-professions.md`).
 */
export function professionOf(ctx: Pick<PanelContext, 'readers' | 'registry' | 'strings'>, id: EntityId): string {
  if (!ctx.readers.has('10')) return '';
  const dwarves = ctx.readers.of<DwarvesReaderLike>('10');
  const skills = ctx.registry.table<SkillRow>('skills');
  const inSquad = ctx.readers.entities.has(id, C.Soldier);
  let best: SkillRow | null = null;
  let level = 0;
  let civilian = false;
  for (const sid of skills.ids()) {
    const row = skills.byId(sid);
    if (typeof row?.profession !== 'string') continue;
    const l = dwarves.skill(id, sid);
    const counts = inSquad || !isWeaponSkill(row);
    if (l > 0 && (counts === civilian ? l > level : counts)) {
      level = l;
      best = row;
      civilian = counts;
    }
  }
  return best?.profession ?? ctx.strings.get('ui.units.peasant');
}

/**
 * The mood tier glyph of `fortress-screen.md` § Sidebar open: `☺` white from Fine up, `☻` yellow
 * Unhappy, `‼` red Miserable (the glyph differs with the colour, D-U10).
 */
export function moodGlyph(tier: MoodTier): { glyph: string; color: 'text' | 'alert' | 'danger' } {
  if (tier === 0) return { glyph: '‼', color: 'danger' };
  if (tier === 1) return { glyph: '☻', color: 'alert' };
  return { glyph: '☺', color: 'text' };
}

export class UnitsPanel {
  readonly list: ListState = { selected: 0, scroll: 0 };
  /** The cursor stays on its dwarf or creature as others come, die, fall idle or are shut in. */
  private readonly hold = new CursorHold<EntityId>();
  filter = '';
  /** `/` focuses the filter; letters then type into it until `Enter` or `Esc`. */
  editing = false;
  /** The marked dwarves (U-06). */
  readonly marks = new Marks();
  /** `i`: only the dwarves with no activity. Kept while the fortress is open, not saved. */
  idleOnly = false;
  /** `Shift+W`: wounded dwarves first. Kept while the fortress is open, not saved. */
  woundedFirst = false;
  /** The open chooser: the titles, or the squads to add the selection to. */
  choice: { kind: 'title' | 'squad'; selected: number } | null = null;
  /** `[v]`: the cursor is in the section of ideas, on this one (10 § Inspiration). */
  ideas: { selected: number } | null = null;
  /** The idea whose page stands in the panel's place, by its number. */
  idea: number | null = null;
  /** A page stands in the panel's place: the midwinter feast's (10), the traveller's (21 § The traveller snowed in), or a guest's (28). */
  page: 'feast' | 'harvest' | 'traveller' | 'guest' | null = null;
  /** T-678: `[1]` the dwarves, `[2]` every creature the map draws. Kept while the fortress is open, not saved. */
  tab: 0 | 1 = 0;
  /** `[g]` on the All tab: the one kind shown, or null for all. */
  kind: CreatureKind | null = null;

  /** The All tab's rows: every creature the map draws, of the kind shown, matching the filter (unless `filtered` is false), the wounded first under `[w]`. */
  creatureRows(ctx: PanelContext, filtered = true): CreatureRow[] {
    const f = filtered ? this.filter.toLowerCase() : '';
    const shown = allCreatures(ctx.readers, ctx.registry).filter((r) => (this.kind === null || r.kind === this.kind) && (f === '' || r.name.toLowerCase().includes(f)));
    const hurt = this.woundedFirst ? shown.filter((r) => isWounded(ctx.readers, r.id)) : [];
    const rows = hurt.length === 0 ? shown : [...hurt, ...shown.filter((r) => !isWounded(ctx.readers, r.id))];
    if (filtered && this.tab === 1) this.hold.follow(this.list, rows.map((r) => r.id));
    return rows;
  }

  /** `1` `2`: the Dwarves or the All tab, the cursor on its first row. */
  setTab(tab: 0 | 1): void {
    if (this.tab === tab) return;
    this.tab = tab;
    this.hold.release();
    this.list.selected = 0;
    this.list.scroll = 0;
  }

  /** `[g]`: the next kind there is on the map, then all again. */
  cycleKind(ctx: PanelContext): void {
    const counts = kindCounts(allCreatures(ctx.readers, ctx.registry));
    const present = CREATURE_KINDS.filter((k) => (counts.get(k) ?? 0) > 0);
    const at = this.kind === null ? -1 : present.indexOf(this.kind);
    this.kind = present[at + 1] ?? null;
    this.hold.release();
    this.list.selected = 0;
    this.list.scroll = 0;
  }

  /** A click on a kind in the All tab's summary: show only it, or all again when it is shown. */
  chooseKind(kind: CreatureKind): void {
    this.kind = this.kind === kind ? null : kind;
    this.hold.release();
    this.list.selected = 0;
    this.list.scroll = 0;
  }

  rows(ctx: PanelContext): EntityId[] {
    if (this.tab === 1) return this.creatureRows(ctx).map((r) => r.id);
    const rows = this.dwarfRows(ctx);
    this.hold.follow(this.list, rows);
    return rows;
  }

  private dwarfRows(ctx: PanelContext): EntityId[] {
    const f = this.filter.toLowerCase();
    const all = dwarvesOf(ctx).filter((id) => (f === '' || nameOf(ctx, id).toLowerCase().includes(f)) && (!this.idleOnly || isIdle(ctx, id)));
    // A dwarf shut in comes first, in list order, whatever the order below.
    const shut = all.filter((id) => isShutIn(ctx, id));
    const shown = shut.length === 0 ? all : [...shut, ...all.filter((id) => !shut.includes(id))];
    if (!this.woundedFirst || !ctx.readers.has('17')) return shown;
    const health = ctx.readers.of<HealthReader>('17');
    const rest = shown.slice(shut.length);
    return [...shut, ...rest.filter((id) => health.isWounded(id)), ...rest.filter((id) => !health.isWounded(id))];
  }

  selectedId(ctx: PanelContext): EntityId {
    return this.rows(ctx)[this.list.selected] ?? 0;
  }

  move(delta: number, ctx: PanelContext): void {
    const n = this.rows(ctx).length;
    this.list.selected = Math.max(0, Math.min(Math.max(0, n - 1), this.list.selected + delta));
  }

  /** What an action applies to: the marked dwarves when the cursor's row is marked, else the cursor's dwarf. */
  targets(ctx: PanelContext): EntityId[] {
    if (this.tab === 1) return [];
    const id = this.selectedId(ctx);
    return this.marks.targets(dwarvesOf(ctx), id === 0 ? undefined : id);
  }

  /** `Space`: mark the cursor's row. */
  toggleMark(ctx: PanelContext): void {
    if (this.tab === 1) {
      ctx.notice?.(ctx.strings.get('ui.units.dwarves_only'));
      return;
    }
    const id = this.selectedId(ctx);
    if (id === 0) ctx.notice?.(ctx.strings.get('ui.units.no_dwarf'));
    else this.marks.toggle(id);
  }

  /** A click on a row: select it; with `Shift`, mark the range from the last marked row. */
  clickRow(ctx: PanelContext, index: number): void {
    if (this.tab === 1) {
      // The All tab has no marks: a click on the cursor's row inspects it, as `Enter` does.
      const again = index === this.list.selected;
      this.list.selected = index;
      const id = this.rows(ctx)[index];
      if (again && id !== undefined) ctx.inspect?.(id);
      return;
    }
    this.list.selected = index;
    const rows = this.rows(ctx);
    const id = rows[index];
    if (id !== undefined && ctx.shiftClick()) this.marks.range(rows, id);
  }

  private isChild(ctx: PanelContext, id: EntityId): boolean {
    return ctx.readers.has('10') && ctx.readers.of<DwarvesReaderLike>('10').isChild?.(id) === true;
  }

  /** `Shift+W`: the wounded dwarves first, or the list order again. */
  toggleWounded(): void {
    this.woundedFirst = !this.woundedFirst;
    this.hold.release();
    this.list.selected = 0;
    this.list.scroll = 0;
  }

  // ---------- titles ----------

  /** Each title and its holder (0 when vacant). */
  titleRows(ctx: PanelContext): { id: TitleId; holder: EntityId }[] {
    const dwarves = ctx.readers.has('10') ? ctx.readers.of<DwarvesReaderLike>('10') : null;
    return TITLE_IDS.map((id) => ({ id, holder: dwarves?.holder?.(id) ?? 0 }));
  }

  /**
   * What a title does and, for one that uses a skill, the grown dwarf best at it: "Trades at the
   * depot. Best at Trading: Magnar (3)." Of equals the first in the list's order.
   */
  titleLine(ctx: PanelContext, title: TitleId): string {
    const does = ctx.strings.get(`ui.title.does.${title}`);
    const skill = TITLE_SKILLS[title];
    if (skill === undefined || !ctx.readers.has('10')) return does;
    const dwarves = ctx.readers.of<DwarvesReaderLike>('10');
    let best = 0;
    for (const id of dwarves.list()) if (!this.isChild(ctx, id) && dwarves.skill(id, skill) > (best === 0 ? 0 : dwarves.skill(best, skill))) best = id;
    const name = ctx.registry.table<{ id: string; name: string }>('skills').byId(skill)?.name ?? skill;
    return `${does} ${best === 0 ? ctx.strings.get('ui.title.best_none', { skill: name }) : ctx.strings.get('ui.title.best', { skill: name, dwarf: nameOf(ctx, best), n: dwarves.skill(best, skill) })}`;
  }

  /** `Enter` in the title list: give the title to the cursor's dwarf, or take it away when they hold it. */
  assignTitle(ctx: PanelContext, index: number): Command | null {
    const dwarf = this.selectedId(ctx);
    const row = this.titleRows(ctx)[index];
    this.choice = null;
    if (dwarf === 0 || row === undefined) return null;
    const title = ctx.strings.get(`ui.title.${row.id}`);
    if (row.holder === dwarf) {
      ctx.notice?.(ctx.strings.get('ui.units.title_vacated', { dwarf: nameOf(ctx, dwarf), title }));
      return { type: 'AssignTitle', dwarfId: 0, title: row.id };
    }
    if (this.isChild(ctx, dwarf)) {
      ctx.notice?.(ctx.strings.get('ui.units.title_child', { dwarf: nameOf(ctx, dwarf) }));
      return null;
    }
    return { type: 'AssignTitle', dwarfId: dwarf, title: row.id };
  }

  // ---------- rename ----------

  /** `[S-n]`: the `text_input` dialog, then `RenameDwarf`. */
  rename(ctx: PanelContext): void {
    const dwarf = this.tab === 1 ? 0 : this.selectedId(ctx);
    if (this.tab === 1) {
      ctx.notice?.(ctx.strings.get('ui.units.dwarves_only'));
      return;
    }
    if (dwarf === 0) {
      ctx.notice?.(ctx.strings.get('ui.units.no_dwarf'));
      return;
    }
    const name = nameOf(ctx, dwarf);
    ctx.prompt?.({ title: ctx.strings.get('ui.units.rename_title', { dwarf: name }), value: name, maxLength: DWARF_NAME_MAX }, (text) => {
      if (text !== null && text !== name) ctx.submit({ type: 'RenameDwarf', dwarfId: dwarf, name: text });
    });
  }

  // ---------- squads ----------

  squads(ctx: PanelContext): readonly SquadWithId[] {
    return ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16').squads() : [];
  }

  /**
   * `Enter` in the squad list: add the selection to the squad in one `SetSquadMembers`. Children,
   * dwarves already in a squad and those the squad has no room for are left out, and the status
   * row says how many.
   */
  addToSquad(ctx: PanelContext, index: number): Command | null {
    const squad = this.squads(ctx)[index];
    const targets = this.targets(ctx);
    this.choice = null;
    if (squad === undefined) return null;
    const taken = new Set(this.squads(ctx).flatMap((sq) => sq.members));
    const eligible = targets.filter((id) => !taken.has(id) && !this.isChild(ctx, id));
    const add = eligible.slice(0, Math.max(0, SQUAD_MAX_SIZE - squad.members.length));
    const skipped = targets.length - add.length;
    if (add.length === 0) {
      ctx.notice?.(ctx.strings.get('ui.units.squad_nobody', { squad: squad.name }));
      return null;
    }
    const added = ctx.strings.get(skipped > 0 ? 'ui.units.squad_added_skipped' : 'ui.units.squad_added', { n: add.length, squad: squad.name, skipped });
    const cost = chiefMedicJoins(ctx, add, squad.name);
    ctx.notice?.(cost === null ? added : `${added} ${cost}`);
    this.marks.clear();
    return { type: 'SetSquadMembers', squadId: squad.id, members: [...squad.members, ...add] };
  }

  // ---------- sleep hour ----------

  sleepHour(ctx: PanelContext, id: EntityId): number | null {
    return ctx.readers.entities.get(id, C.Schedule)?.sleepStartHour ?? null;
  }

  /** `[` and `]`: the selection sleeps an hour earlier or later (`SetSchedule`; the hours wrap at midnight). */
  shiftSleep(ctx: PanelContext, delta: number): Command[] {
    const out: Command[] = [];
    if (this.tab === 1) {
      ctx.notice?.(ctx.strings.get('ui.units.dwarves_only'));
      return out;
    }
    for (const id of this.targets(ctx)) {
      const hour = this.sleepHour(ctx, id);
      if (hour !== null) out.push({ type: 'SetSchedule', dwarfId: id, sleepStartHour: (hour + delta + 24) % 24 });
    }
    if (out.length === 0) ctx.notice?.(ctx.strings.get('ui.units.no_dwarf'));
    return out;
  }

  // ---------- keys ----------

  openTitles(ctx: PanelContext): void {
    if (this.tab === 1) ctx.notice?.(ctx.strings.get('ui.units.dwarves_only'));
    else if (this.selectedId(ctx) === 0) ctx.notice?.(ctx.strings.get('ui.units.no_dwarf'));
    else this.choice = { kind: 'title', selected: 0 };
  }

  openSquads(ctx: PanelContext): void {
    if (this.tab === 1) ctx.notice?.(ctx.strings.get('ui.units.dwarves_only'));
    else if (this.targets(ctx).length === 0) ctx.notice?.(ctx.strings.get('ui.units.no_dwarf'));
    else if (this.squads(ctx).length === 0) ctx.notice?.(ctx.strings.get('ui.units.no_squads'));
    else this.choice = { kind: 'squad', selected: 0 };
  }

  /** `Enter` or a click in the open chooser. */
  choose(ctx: PanelContext, index: number): void {
    const command = this.choice?.kind === 'title' ? this.assignTitle(ctx, index) : this.addToSquad(ctx, index);
    if (command !== null) ctx.submit(command);
  }

  // ---------- inspirations ----------

  /** The ideas of the inspired, as the section lists them. */
  ideaRows(ctx: PanelContext): readonly InspirationView[] {
    return ideasInOrder(ctx.readers.has('10') ? ctx.readers.of<DwarvesReaderLike>('10').inspirations?.() ?? [] : []);
  }

  /** `[v]`, or a click on the section's head: the cursor goes to the ideas and back; with none the status row says who may have one. */
  goToIdeas(ctx: PanelContext): void {
    if (this.ideas !== null) { this.ideas = null; return; }
    if (this.ideaRows(ctx).length === 0) { ctx.notice?.(ctx.strings.get('ui.units.ideas_none', { level: INSPIRE_MIN_LEVEL, year: INSPIRE_FROM_YEAR })); return; }
    this.setTab(0);
    this.ideas = { selected: 0 };
  }

  /** `Enter` or a click in the section, a log line, a link in Look: the idea's page, in the panel's place. */
  openIdea(id: number): void {
    this.choice = null;
    this.editing = false;
    this.setTab(0);
    this.idea = id;
  }

  /** The idea whose page is open, while its dwarf still has it. */
  openedIdea(ctx: Pick<PanelContext, 'readers'>): InspirationView | undefined {
    return this.idea === null ? undefined : ideaOf(ctx.readers, this.idea);
  }

  /** `[f]`, a click on its line, or its log line: the midwinter feast's page, while it may be answered. */
  openFeast(): void {
    this.openPage('feast');
  }

  /** `[f]` while it is offered, a click on its line, or its log line: the harvest evening's page. */
  openHarvest(): void {
    this.openPage('harvest');
  }

  /** The harvest evening whose page is open. */
  openedHarvest(ctx: Pick<PanelContext, 'readers'>): HarvestView | null {
    return this.page === 'harvest' ? harvestOf(ctx.readers) : null;
  }

  /** The answer to it. A yes stays on the page, which goes on counting. */
  answerHarvest(ctx: PanelContext, answer: 'yes' | 'no'): void {
    ctx.submit({ type: 'AnswerHarvest', answer });
    ctx.notice?.(ctx.strings.get(`ui.harvest.said.${answer}`));
    if (answer === 'no') this.page = null;
  }

  /** `[h]`, a click on their line, or the log line of the knock: the traveller's page. */
  openTraveller(): void {
    this.openPage('traveller');
  }

  /** `[h]` with no traveller, a click on their line, or the log line of their coming: the guest's page (28). */
  openGuest(): void {
    this.openPage('guest');
  }

  /** The guest whose page is open: at the door, in the hall or to come. */
  openedGuest(ctx: Pick<PanelContext, 'readers'>): GuestView | null {
    return this.page === 'guest' ? guestAsked(ctx.readers) : null;
  }

  /** Let in, turned away or sent on, or sold what they came for. A yes stays on the page. */
  answerGuest(ctx: PanelContext, answer: GuestAnswer, who: GuestView): void {
    ctx.submit({ type: 'AnswerGuest', answer });
    ctx.notice?.(ctx.strings.get(`ui.guest.said.${answer}`, { name: who.name }));
    if (answer !== 'yes') this.page = null;
  }

  private openPage(page: 'feast' | 'harvest' | 'traveller' | 'guest'): void {
    this.openIdea(0);
    this.idea = null;
    this.page = page;
  }

  /** The traveller whose page is open: at the door, or a guest. */
  openedTraveller(ctx: Pick<PanelContext, 'readers'>): TravellerView | null {
    return this.page === 'traveller' ? travellerAsked(ctx.readers) : null;
  }

  /** Let in, or turned away or sent on. A yes stays on the page. */
  answerTraveller(ctx: PanelContext, answer: 'yes' | 'no', who: TravellerView): void {
    ctx.submit({ type: 'AnswerTraveller', answer });
    ctx.notice?.(ctx.strings.get(`ui.traveller.said.${answer}`, { name: who.name }));
    if (answer === 'no') this.page = null;
  }

  /** The feast whose page is open. */
  openedFeast(ctx: Pick<PanelContext, 'readers'>): MidwinterView | null {
    return this.page === 'feast' ? midwinterOf(ctx.readers) : null;
  }

  /** The answer to the feast. A yes stays on the page, which goes on counting. */
  answerFeast(ctx: PanelContext, answer: 'yes' | 'no'): void {
    ctx.submit({ type: 'AnswerMidwinter', answer });
    ctx.notice?.(ctx.strings.get(`ui.midwinter.said.${answer}`));
    if (answer === 'no') this.page = null;
  }

  /** `Esc` or `Backspace`: from the page to the list, from the section to the dwarves; false with neither. */
  leaveIdeas(): boolean {
    if (this.page !== null) { this.page = null; return true; }
    if (this.idea === null && this.ideas === null) return false;
    if (this.idea !== null) this.idea = null;
    else this.ideas = null;
    return true;
  }

  /** The panel closes or opens anew: it shows the dwarves. */
  resetIdeas(): void {
    this.page = null;
    this.idea = null;
    this.ideas = null;
  }

  /** `[c]`: the view goes to the idea's dwarf. */
  private centreOn(ctx: PanelContext, dwarfId: EntityId): void {
    const p = ctx.readers.entities.get(dwarfId, C.Position);
    if (p !== undefined) ctx.focusOn(ctx.readers.map.index(p.x, p.y, p.z));
  }

  /** The answer to the open page's idea. A yes stays on the page, which counts the days it is held; the others go back to the list. */
  answer(ctx: PanelContext, answer: 'yes' | 'later' | 'no'): void {
    const idea = this.openedIdea(ctx);
    if (idea === undefined || (answer !== 'no' && idea.state !== 'offered')) return;
    if (answer === 'later' && idea.deferred) { ctx.notice?.(ctx.strings.get('reject.already_deferred')); return; }
    const names = { dwarf: nameOf(ctx, idea.dwarfId), name: idea.design.name };
    const say = (): void => {
      ctx.submit({ type: 'AnswerInspiration', inspirationId: idea.id, answer });
      ctx.notice?.(ctx.strings.get(`ui.inspiration.said.${answer}`, names));
      if (answer !== 'yes') this.idea = null;
    };
    // The idea does not come back: a no asks first.
    if (answer === 'no') confirmThen(ctx, 'c_inspiration_no', names, say);
    else say();
  }

  /** The keys of an open page: the answers and the way back. A letter it does not bind keeps its panel; the table's other keys wait. */
  private pageKey(ctx: PanelContext, k: string, letter: string): boolean {
    if (letter === 'y') this.answer(ctx, 'yes');
    else if (letter === 'n') this.answer(ctx, 'later');
    else if (letter === 'x') this.answer(ctx, 'no');
    else if (k === 'Backspace') this.leaveIdeas();
    else if (letter === 'c') this.centreOn(ctx, this.openedIdea(ctx)?.dwarfId ?? 0);
    else if (k === '1' || k === '2') { this.resetIdeas(); this.setTab(k === '1' ? 0 : 1); }
    else return TABLE_KEYS.includes(letter === '' ? k : letter) || LIST_KEYS.includes(k);
    return true;
  }

  /**
   * The keys U-06 adds; the rest of the panel's keys stay with the fortress screen. `Space` reaches
   * here through the screen's mark key, before it would pause.
   */
  key(ctx: PanelContext, press: KeyPress): boolean {
    if (press.ctrl || press.alt || press.meta) return false;
    const k = press.key;
    const letter = k.length === 1 ? k.toLowerCase() : '';
    if (this.choice !== null) {
      const count = this.choice.kind === 'title' ? TITLE_IDS.length : this.squads(ctx).length;
      const up = k === '↑' || k === 'ArrowUp';
      const down = k === '↓' || k === 'ArrowDown';
      if (up || down) this.choice.selected = Math.max(0, Math.min(count - 1, this.choice.selected + (up ? -1 : 1)));
      else if (k === 'Enter') this.choose(ctx, this.choice.selected);
      else if (k === 'Backspace') this.choice = null;
      // The chooser is modal within the panel: the list keys under it wait.
      return true;
    }
    const harvest = this.openedHarvest(ctx);
    const feast = harvest ?? this.openedFeast(ctx);
    if (feast !== null) {
      const answer = (say: 'yes' | 'no'): void => { if (harvest === null) this.answerFeast(ctx, say); else this.answerHarvest(ctx, say); };
      if (letter === 'y') { if (feast.state !== 'called') answer('yes'); }
      else if (letter === 'x') { if (feast.state !== 'declined') answer('no'); }
      else if (k === 'Backspace' || letter === 'f') this.page = null;
      else if (k === '1' || k === '2') { this.resetIdeas(); this.setTab(k === '1' ? 0 : 1); }
      else return TABLE_KEYS.includes(letter === '' ? k : letter) || LIST_KEYS.includes(k);
      return true;
    }
    const traveller = this.openedTraveller(ctx);
    if (traveller !== null) {
      if (letter === 'y') { if (traveller.phase === 'door') this.answerTraveller(ctx, 'yes', traveller); }
      else if (letter === 'x') this.answerTraveller(ctx, 'no', traveller);
      else if (letter === 'h' && guestAsked(ctx.readers) !== null) this.openGuest();
      else if (k === 'Backspace' || letter === 'h') this.page = null;
      else if (k === '1' || k === '2') { this.resetIdeas(); this.setTab(k === '1' ? 0 : 1); }
      else return TABLE_KEYS.includes(letter === '' ? k : letter) || LIST_KEYS.includes(k);
      return true;
    }
    const guest = this.openedGuest(ctx);
    if (guest !== null) {
      if (letter === 'y') { if (guest.phase === 'door' || guest.phase === 'word') this.answerGuest(ctx, 'yes', guest); }
      else if (letter === 's') { if (guestBuys(guest)) this.answerGuest(ctx, 'sell', guest); }
      else if (letter === 'x') this.answerGuest(ctx, 'no', guest);
      else if (k === 'Backspace' || letter === 'h') this.page = null;
      else if (k === '1' || k === '2') { this.resetIdeas(); this.setTab(k === '1' ? 0 : 1); }
      else return TABLE_KEYS.includes(letter === '' ? k : letter) || LIST_KEYS.includes(k);
      return true;
    }
    if (this.openedIdea(ctx) !== undefined) return this.pageKey(ctx, k, letter);
    if (letter === 'h' && travellerAsked(ctx.readers) !== null) {
      this.openTraveller();
      return true;
    }
    if (letter === 'h' && guestAsked(ctx.readers) !== null) {
      this.openGuest();
      return true;
    }
    if (letter === 'f' && harvestOf(ctx.readers) !== null) {
      this.openHarvest();
      return true;
    }
    if (letter === 'f' && midwinterOf(ctx.readers) !== null) {
      this.openFeast();
      return true;
    }
    if (letter === 'v') {
      this.goToIdeas(ctx);
      return true;
    }
    if (this.ideas !== null) {
      const up = k === '↑' || k === 'ArrowUp';
      const down = k === '↓' || k === 'ArrowDown';
      const rows = this.ideaRows(ctx);
      const idea = rows[this.ideas.selected];
      if (up || down) this.ideas.selected = Math.max(0, Math.min(rows.length - 1, this.ideas.selected + (up ? -1 : 1)));
      else if (k === 'Enter' && idea !== undefined) this.openIdea(idea.id);
      else if (k === 'Backspace') this.ideas = null;
      else if (k === '1' || k === '2') { this.ideas = null; this.setTab(k === '1' ? 0 : 1); }
      else if (letter === 'c' && idea !== undefined) this.centreOn(ctx, idea.dwarfId);
      // The cursor is out of the table: the table's own keys wait, a panel's letter opens its panel.
      else return TABLE_KEYS.includes(letter === '' ? k : letter);
      return true;
    }
    if (k === '1' || k === '2') {
      this.setTab(k === '1' ? 0 : 1);
      return true;
    }
    if (letter === 'w') {
      this.toggleWounded();
      return true;
    }
    if (this.tab === 1) {
      if (letter === 'g') {
        this.cycleKind(ctx);
        return true;
      }
      // The dwarf actions are the Dwarves tab's: the status row says so, and no other panel opens.
      if (k === '*' || k === '[' || k === ']' || ['i', 't', 'n', 'm', 'l'].includes(letter)) {
        ctx.notice?.(ctx.strings.get('ui.units.dwarves_only'));
        return true;
      }
      return false;
    }
    if (k === ' ' || k === 'Space') {
      this.toggleMark(ctx);
      return true;
    }
    if (k === '*') {
      this.marks.all(this.rows(ctx));
      return true;
    }
    if (accel(ctx, press) === 'i') {
      this.idleOnly = !this.idleOnly;
      this.hold.release();
      this.list.selected = 0;
      this.list.scroll = 0;
      return true;
    }
    if (letter === 't') {
      this.openTitles(ctx);
      return true;
    }
    if (letter === 'n') {
      this.rename(ctx);
      return true;
    }
    if (letter === 'm') {
      this.openSquads(ctx);
      return true;
    }
    if (k === '[' || k === ']') {
      for (const c of this.shiftSleep(ctx, k === '[' ? -1 : 1)) ctx.submit(c);
      return true;
    }
    // `[l]`: the labor manager on the marked dwarves, or on the cursor's dwarf (D-253).
    if (letter === 'l' && ctx.laborManager !== undefined) {
      const focus = this.selectedId(ctx) || undefined;
      ctx.laborManager({ marked: this.marks.size > 0 ? this.marks.list(dwarvesOf(ctx)) : focus === undefined ? [] : [focus], focus });
      return true;
    }
    return false;
  }
}

/** One row of `[key] text` actions, each clickable; a `null` action is only text. */
function actionRow(s: Surface, col: number, row: number, width: number, parts: readonly (readonly [string, (() => void) | null])[]): void {
  let at = col;
  for (const [text, action] of parts) {
    const room = width - (at - col);
    if (room <= 0) break;
    const n = label(s, at, row, text, { width: room });
    if (action !== null) s.hit({ col: at, row, cols: n, rows: 1 }, action);
    at += n + 2;
  }
}

/** The title or squad chooser, in place of the table. */
function drawChoice(s: Surface, rect: Rect, panel: UnitsPanel, ctx: PanelContext): void {
  const choice = panel.choice;
  if (choice === null) return;
  const strings = ctx.strings;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const title = choice.kind === 'title'
    ? strings.get('ui.units.choose_title', { dwarf: nameOf(ctx, panel.selectedId(ctx)) })
    : strings.get('ui.units.choose_squad', { n: panel.targets(ctx).length });
  label(s, col, rect.row, title, { fg: s.theme.key, width, keys: false });
  const lines = choice.kind === 'title'
    ? panel.titleRows(ctx).map((r) => `${strings.get(`ui.title.${r.id}`).padEnd(12)} ${r.holder === 0 ? strings.get('ui.units.vacant') : nameOf(ctx, r.holder)}`)
    : panel.squads(ctx).map((sq) => `${sq.name.padEnd(20)} ${sq.members.length}/${SQUAD_MAX_SIZE}`);
  // Under each title, dim, what it does and who is best at it, on the rows its words need.
  const under = choice.kind === 'title' ? panel.titleRows(ctx).map((r) => wrapText(panel.titleLine(ctx, r.id), Math.max(1, width - 2), 3)) : [];
  if (lines.length + under.reduce((sum, u) => sum + u.length, 0) <= rect.rows - 3) {
    let row = rect.row + 1;
    lines.forEach((text, index) => {
      const said = under[index] ?? [];
      const cells = { col, row, cols: width, rows: 1 };
      label(s, col, row, text, { width, keys: false });
      if (index === choice.selected) s.invert(cells);
      said.forEach((part, k) => label(s, col + 2, row + 1 + k, part, { fg: s.theme.dim, width: width - 2, keys: false }));
      s.hit({ ...cells, rows: 1 + said.length }, () => panel.choose(ctx, index));
      row += 1 + said.length;
    });
  } else drawChoiceRows(s, rect, panel, ctx, lines);
  actionRow(s, col, rect.row + rect.rows - 1, width, [
    [strings.get(choice.kind === 'title' ? 'ui.units.choice_title_keys' : 'ui.units.choice_squad_keys'), () => panel.choose(ctx, choice.selected)],
    [strings.get('ui.units.choice_back'), () => { panel.choice = null; }],
  ]);
}

/** The chooser's rows alone, scrolled: more of them than the panel has room for. */
function drawChoiceRows(s: Surface, rect: Rect, panel: UnitsPanel, ctx: PanelContext, lines: readonly string[]): void {
  const choice = panel.choice;
  if (choice === null) return;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  const height = Math.max(1, rect.rows - 3);
  const state = { selected: choice.selected, scroll: 0 };
  clampList(state, lines.length, height);
  choice.selected = state.selected;
  for (let r = 0; r < height && state.scroll + r < lines.length; r += 1) {
    const index = state.scroll + r;
    const cells = { col, row: rect.row + 1 + r, cols: width, rows: 1 };
    label(s, col, cells.row, lines[index] as string, { width, keys: false });
    if (index === choice.selected) s.invert(cells);
    s.hit(cells, () => panel.choose(ctx, index));
  }
}

/**
 * The All tab (T-678): the filter, a line of the kinds on the map with their counts (a click shows
 * one kind), the creatures with their glyph and one fact, and its keys. The facts are worked out
 * for the rows drawn only.
 */
function drawAllTab(s: Surface, rect: Rect, panel: UnitsPanel, ctx: PanelContext): void {
  const t = s.theme;
  const strings = ctx.strings;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  label(s, col, rect.row, strings.get('ui.units.filter', { filter: panel.filter + (panel.editing ? '_' : '') }), { fg: panel.editing ? t.value : t.text, width });
  // The kinds on the map, with their counts, over at most two rows; the kind shown is inverted.
  const counts = kindCounts(allCreatures(ctx.readers, ctx.registry));
  let at = col;
  let line = 0;
  for (const kind of CREATURE_KINDS) {
    const n = counts.get(kind) ?? 0;
    if (n === 0) continue;
    const text = strings.get(`ui.units.count.${kind}`, { n });
    const cells = Array.from(text).length;
    if (at > col && at + cells > col + width) {
      if (line === 1) break;
      line += 1;
      at = col;
    }
    if (at > col) label(s, at - 2, rect.row + 1 + line, '·', { fg: t.dim, width: 1, keys: false });
    const where = { col: at, row: rect.row + 1 + line, cols: Math.min(cells, width), rows: 1 };
    label(s, at, where.row, text, { fg: kind === 'hostile' ? t.danger : t.text, width: where.cols, keys: false });
    if (panel.kind === kind) s.invert(where);
    s.hit(where, () => panel.chooseKind(kind));
    at += cells + 3;
  }
  const top = 2 + line;
  const rows = panel.creatureRows(ctx);
  const height = Math.max(2, rect.rows - top - 3);
  const area = { col, row: rect.row + top, cols: width, rows: height };
  clampList(panel.list, rows.length, height - 1);
  const listCols = width - (rows.length > height - 1 ? 1 : 0);
  // `▶`, the glyph and a blank before the name; the name column as wide as the longest name shown,
  // as far as the fact keeps `ALL_FACT_COLS`.
  const names = rows.map((r) => r.name);
  const longest = names.reduce((most, name) => Math.max(most, Array.from(name).length), 0);
  const nameCols = Math.max(NAME_COLS, Math.min(longest + 4, listCols - ALL_FACT_COLS));
  const first = panel.list.scroll;
  const last = first + height - 1;
  const facts = new Map<number, string>();
  for (let k = first; k < last && k < rows.length; k += 1) facts.set(k, creatureFact(ctx, rows[k] as CreatureRow));
  table(
    s,
    area,
    [
      { title: strings.get('ui.units.name'), width: nameCols },
      { title: strings.get('ui.units.fact'), width: UNITS_ACTIVITY_MIN_COLS, mark: true },
    ],
    rows.map((r, k) => {
      if (k < first || k >= last) return ['', ''];
      return [`${k === panel.list.selected ? '▶' : ' '}${creatureGlyph(ctx.readers, ctx.registry, r.id)} ${fitName(r.name, nameCols - 4, names)}`, facts.get(k) ?? ''];
    }),
    panel.list,
    (index) => panel.clickRow(ctx, index),
  );
  // A hostile's fact in the danger colour, a visitor's in the value colour, an idle dwarf's dim, a
  // dwarf's that is down in the alert colour
  // (the cursor's row stays inverted); the name's tooltip is the whole name.
  for (let k = first; k < last && k < rows.length; k += 1) {
    const r = rows[k] as CreatureRow;
    const row = area.row + 1 + (k - first);
    s.tooltip({ col, row, cols: nameCols - 1, rows: 1 }, r.name, { box: false });
    // Graphics mode: the creature's portrait stands on its glyph's cell.
    markPortrait(s, ctx, { col: col + 1, row, cols: 1, rows: 1 }, r.id);
    if (k === panel.list.selected) continue;
    const fg = r.kind === 'hostile' ? t.danger : r.kind === 'visitor' ? t.value : r.kind === 'dwarf' && (isDown(ctx, r.id) || isShutIn(ctx, r.id)) ? t.alert : r.kind === 'dwarf' && isIdle(ctx, r.id) ? t.dim : null;
    if (fg !== null) label(s, col + nameCols, row, facts.get(k) ?? '', { fg, width: listCols - nameCols, keys: false });
  }
  const foot = rect.row + top + height;
  separator(s, col, foot, width);
  const selected = panel.selectedId(ctx);
  actionRow(s, col, foot + 1, width, [
    [strings.get('ui.units.inspect'), () => ctx.inspect?.(selected)],
    [strings.get('ui.units.center'), () => {
      const p = selected === 0 ? undefined : ctx.readers.entities.get(selected, C.Position);
      if (p !== undefined) ctx.focusOn(ctx.readers.map.index(p.x, p.y, p.z));
    }],
  ]);
  actionRow(s, col, foot + 2, width, [
    [strings.get('ui.units.kind', { kind: strings.get(`ui.units.kinds.${panel.kind ?? 'all'}`) }), () => panel.cycleKind(ctx)],
    [strings.get(panel.woundedFirst ? 'ui.units.hurt_on' : 'ui.units.hurt'), () => panel.toggleWounded()],
  ]);
}

/** 10 § The lingering: "The lingering (2 of 4)" and a row for each: its name and how many nights it has been here; a click opens its view. */
function drawLingering(s: Surface, rect: Rect, ids: readonly EntityId[], ctx: PanelContext): void {
  if (ids.length === 0) return;
  const t = s.theme;
  const gfx = s.mode === 'graphics';
  label(s, rect.col, rect.row, ctx.strings.get('ui.units.lingering', { n: ids.length, max: LINGERERS_MAX }), { fg: t.key, width: rect.cols, keys: false });
  ids.forEach((id, k) => {
    const row = rect.row + 1 + k;
    if (k + 1 >= rect.rows) return;
    const l = ctx.readers.entities.get(id, C.Lingering);
    const nights = l === undefined ? '' : ctx.strings.get('ui.units.lingering_nights', { n: nightsOf(l, ctx.readers.calendar.tick) });
    label(s, rect.col + 1, row, creatureGlyph(ctx.readers, ctx.registry, id), { fg: s.color('lingerer_pale'), width: 1, keys: false });
    if (gfx) markPortrait(s, ctx, { col: rect.col + 1, row, cols: 1, rows: 1 }, id);
    label(s, rect.col + 3, row, nameOf(ctx, id), { width: Math.max(1, rect.cols - 4 - nights.length), keys: false });
    label(s, rect.col + rect.cols - nights.length, row, nights, { fg: t.dim, width: nights.length, keys: false });
    s.hit({ col: rect.col, row, cols: rect.cols, rows: 1 }, () => ctx.inspect?.(id));
  });
}

/** 27: those of the hall who are not at home, under its roll: our raid in one row, and each of the held with where. */
function drawAwayRoll(s: Surface, rect: Rect, roll: ReturnType<typeof awayRoll>, ctx: PanelContext): void {
  if (roll.n === 0) return;
  const t = s.theme;
  label(s, rect.col, rect.row, ctx.strings.get('ui.units.away', { n: roll.n }), { fg: t.key, width: rect.cols, keys: false });
  roll.rows.forEach(({ id, who, where, held }, k) => {
    const row = rect.row + 1 + k;
    label(s, rect.col + 1, row, creatureGlyph(ctx.readers, ctx.registry, id), { width: 1, keys: false });
    if (s.mode === 'graphics') markPortrait(s, ctx, { col: rect.col + 1, row, cols: 1, rows: 1 }, id);
    label(s, rect.col + 3, row, who, { width: Math.max(1, rect.cols - 4 - where.length), keys: false });
    label(s, rect.col + rect.cols - where.length, row, where, { fg: held ? t.alert : t.dim, width: where.length, keys: false });
  });
}

export function drawUnitsPanel(s: Surface, whole: Rect, panel: UnitsPanel, ctx: PanelContext): void {
  const t = s.theme;
  const strings = ctx.strings;
  panel.marks.prune(dwarvesOf(ctx));
  if (panel.choice !== null) {
    drawChoice(s, whole, panel, ctx);
    return;
  }
  // 10 § Inspiration: one idea whole, while its dwarf has it.
  const opened = panel.openedIdea(ctx);
  if (opened !== undefined) {
    drawIdeaPage(s, whole, ctx, opened, {
      yes: () => panel.answer(ctx, 'yes'), later: () => panel.answer(ctx, 'later'), no: () => panel.answer(ctx, 'no'), back: () => { panel.leaveIdeas(); }, maker: () => ctx.inspect?.(opened.dwarfId),
    });
    return;
  }
  panel.idea = null;
  // 10 § The harvest evening: its page, while it may be answered.
  const harvestPage = panel.openedHarvest(ctx);
  if (harvestPage !== null) {
    drawHarvestPage(s, whole, ctx, harvestPage, { yes: () => panel.answerHarvest(ctx, 'yes'), no: () => panel.answerHarvest(ctx, 'no'), back: () => { panel.leaveIdeas(); } });
    return;
  }
  // 10 § The midwinter feast: its page, while it may be answered.
  const feastPage = panel.openedFeast(ctx);
  if (feastPage !== null) {
    drawMidwinterPage(s, whole, ctx, feastPage, { yes: () => panel.answerFeast(ctx, 'yes'), no: () => panel.answerFeast(ctx, 'no'), back: () => { panel.leaveIdeas(); } });
    return;
  }
  // 21 § The traveller snowed in: their page, while they are at the door or by the hearth.
  const caller = panel.openedTraveller(ctx);
  if (caller !== null) {
    drawTravellerPage(s, whole, ctx, caller, { yes: () => panel.answerTraveller(ctx, 'yes', caller), no: () => panel.answerTraveller(ctx, 'no', caller), back: () => { panel.leaveIdeas(); } });
    return;
  }
  // 28: a guest's page, the same way.
  const guestPage = panel.openedGuest(ctx);
  if (guestPage !== null) {
    drawGuestPage(s, whole, ctx, guestPage, { answer: (answer) => panel.answerGuest(ctx, answer, guestPage), back: () => { panel.leaveIdeas(); } });
    return;
  }
  panel.page = null;
  // T-678: `[1] Dwarves (80)  [2] All (134)`, each a button. Graphics mode: each tab its icon, a
  // cell apart, as long as the row fits the panel to its edge; otherwise as glyph mode draws them.
  const items = [
    { key: '1', label: strings.get('ui.units.tab_dwarves', { n: dwarvesOf(ctx).length }), icon: 'icon:panel/units' },
    { key: '2', label: strings.get('ui.units.tab_all', { n: allCreatures(ctx.readers, ctx.registry).length }), icon: 'icon:tab/creatures' },
  ];
  const icons = s.mode === 'graphics' && tabsWidth(s, items, UI_COMPACT_SPACING) <= whole.cols - 1;
  tabs(s, whole.col + 1, whole.row, icons ? items : items.map(({ key, label: caption }) => ({ key, label: caption })), panel.tab, (index) => panel.setTab(index === 0 ? 0 : 1),
    icons ? UI_COMPACT_SPACING : 2);
  const rect = { col: whole.col, row: whole.row + 1, cols: whole.cols, rows: whole.rows - 1 };
  if (panel.tab === 1) {
    drawAllTab(s, rect, panel, ctx);
    return;
  }
  label(s, rect.col + 1, rect.row, strings.get('ui.units.filter', { filter: panel.filter + (panel.editing ? '_' : '') }), { fg: panel.editing ? t.value : t.text, width: rect.cols - 2 });
  const rows = panel.rows(ctx);
  const dwarves = ctx.readers.has('10') ? ctx.readers.of<DwarvesReaderLike>('10') : null;
  const morale = ctx.readers.has('15') ? ctx.readers.of<MoraleReader>('15') : null;
  // 10 § The Thane's whim: the Thane's line, under the filter, while the season has a whim.
  const whim = dwarves?.whim?.() ?? null;
  const whimRows = whim === null ? [] : wrapText(whimLine(ctx, whim), rect.cols - 2, WHIM_ROWS);
  // 10 § The midwinter feast: its line under the Thane's, a click opens its page.
  const harvest = harvestOf(ctx.readers);
  const feast = harvest ?? midwinterOf(ctx.readers);
  const feastRows = feast === null ? [] : wrapText(harvest !== null ? harvestLine(ctx, harvest) : midwinterLine(ctx, feast as MidwinterView), rect.cols - 2, WHIM_ROWS);
  // 21 § The traveller snowed in: the same for them.
  const traveller = travellerAsked(ctx.readers);
  const travellerRows = traveller === null ? [] : wrapText(travellerLine(ctx, traveller), rect.cols - 2, WHIM_ROWS);
  // 28: and for a guest.
  const guest = guestAsked(ctx.readers);
  const guestRows = guest === null ? [] : wrapText(guestLine(ctx, guest), rect.cols - 2, WHIM_ROWS);
  const top = whimRows.length + feastRows.length + travellerRows.length + guestRows.length;
  // 10 § Inspiration: the ideas of the inspired, under the dwarves; nothing without one.
  const ideas = panel.ideaRows(ctx);
  if (ideas.length === 0) panel.ideas = null;
  else if (panel.ideas !== null) panel.ideas.selected = Math.min(ideas.length - 1, panel.ideas.selected);
  const inspired = new Set(ideas.map((idea) => idea.dwarfId));
  const section = layoutSection(ctx, { ideas, cursor: panel.ideas?.selected ?? null, go: () => {
    const at = panel.ideas === null ? undefined : ideas[panel.ideas.selected];
    if (at === undefined) panel.goToIdeas(ctx);
    else panel.openIdea(at.id);
  }, open: (id) => panel.openIdea(id) }, rect.cols - 2, rect.rows);
  whimRows.forEach((text, k) => {
    label(s, rect.col + 1, rect.row + 1 + k, text, { fg: whim?.met === true ? t.value : t.dim, width: rect.cols - 2, keys: text.includes('[p]') || text.includes('[o]'), caps: true });
    // A click on "[p] places it." does what the key does.
    if (text.includes('[p]')) s.hit({ col: rect.col + 1, row: rect.row + 1 + k, cols: rect.cols - 2, rows: 1 }, () => ctx.placeWish?.());
    if (text.includes('[o]')) s.hit({ col: rect.col + 1, row: rect.row + 1 + k, cols: rect.cols - 2, rows: 1 }, () => ctx.orderWish?.());
  });
  feastRows.forEach((text, k) => {
    const row = rect.row + 1 + whimRows.length + k;
    label(s, rect.col + 1, row, text, { fg: feast?.state === 'offered' ? t.value : t.dim, width: rect.cols - 2 });
    s.hit({ col: rect.col + 1, row, cols: rect.cols - 2, rows: 1 }, () => { if (harvest !== null) panel.openHarvest(); else panel.openFeast(); });
  });
  travellerRows.forEach((text, k) => {
    const row = rect.row + 1 + whimRows.length + feastRows.length + k;
    label(s, rect.col + 1, row, text, { fg: traveller?.phase === 'door' ? t.value : t.dim, width: rect.cols - 2 });
    s.hit({ col: rect.col + 1, row, cols: rect.cols - 2, rows: 1 }, () => panel.openTraveller());
  });
  guestRows.forEach((text, k) => {
    const row = rect.row + 1 + whimRows.length + feastRows.length + travellerRows.length + k;
    label(s, rect.col + 1, row, text, { fg: guest?.phase === 'door' || guest?.phase === 'word' ? t.value : t.dim, width: rect.cols - 2 });
    s.hit({ col: rect.col + 1, row, cols: rect.cols - 2, rows: 1 }, () => panel.openGuest());
  });
  // 10 § The lingering: the dead who have not left, under the dwarves; no row is taken while none has.
  const lingerers = dwarves?.lingerers?.() ?? [];
  const lingering = lingerers.length === 0 ? 0 : lingerers.length + 2;
  // 27: and those who are not at home.
  const roll = awayRoll(ctx);
  const abroad = roll.n === 0 ? 0 : roll.rows.length + 2;
  const under = abroad + lingering + section.rows;
  const height = Math.max(2, rect.rows - 2 - ACTION_ROWS - top - under);
  const area = { col: rect.col + 1, row: rect.row + 1 + top, cols: rect.cols - 2, rows: height };
  // The name column widens to the longest name shown (with its title mark), as far as the activity
  // keeps `UNITS_ACTIVITY_MIN_COLS` (one more while a dwarf lies Unconscious); a name that still does not fit is shortened, told apart from the others.
  // In graphics mode a portrait comes before the name and an icon before the activity, each with a blank.
  const gfx = s.mode === 'graphics';
  const lead = gfx ? UNITS_PORTRAIT_COLS : 0;
  const iconLead = gfx ? UNITS_ICON_COLS : 0;
  const listCols = area.cols - (rows.length > height - 1 ? 1 : 0);
  const holders = new Map<EntityId, TitleId[]>();
  for (const { id: title, holder } of panel.titleRows(ctx)) if (holder !== 0) holders.set(holder, [...(holders.get(holder) ?? []), title]);
  const names = rows.map((id) => nameOf(ctx, id));
  const markCols = (id: EntityId): number => (holders.has(id) ? 2 : 0) + (inspired.has(id) ? 2 : 0);
  const longest = rows.reduce((most, id, k) => Math.max(most, Array.from(names[k] as string).length + markCols(id)), 0);
  // The activity is a fact: it keeps `UNITS_ACTIVITY_MIN_COLS` after its icon, and the names give up the icon's cells.
  const activities = rows.map((id) => {
    // 10 § Tipsy: "Tipsy" beside the activity.
    const activity = unitsActivity(ctx, id);
    return dwarves?.isTipsy?.(id) === true ? strings.get('ui.units.tipsy', { activity }) : activity;
  });
  const wholeCols = Math.max(UNITS_ACTIVITY_MIN_COLS, Math.min(UNITS_ACTIVITY_WHOLE_COLS, activities.reduce((most, text) => Math.max(most, Array.from(text).length), 0)));
  const nameCols = Math.max(NAME_COLS + lead, Math.min(longest + 2 + lead, listCols - MOOD_COLS - wholeCols - iconLead));
  // "Unconscious on the stairs": where it lies is left to its view when the row has no room for it, never the word cut.
  const activityCols = listCols - nameCols - MOOD_COLS - iconLead;
  const down = strings.get('ui.units.down');
  const fits = (text: string): string => (Array.from(text).length > activityCols && text.startsWith(down) ? down : text);
  table(
    s,
    area,
    [
      { title: strings.get('ui.units.name'), width: nameCols },
      { title: '', width: MOOD_COLS },
      { title: strings.get('ui.units.activity'), width: wholeCols, mark: true },
    ],
    rows.map((id, k) => {
      const name = fitName(names[k] as string, nameCols - 2 - lead - markCols(id), names);
      const portrait = gfx ? `${creatureGlyph(ctx.readers, ctx.registry, id)} ` : '';
      const icon = gfx ? `${ACTIVITY_ICON_GLYPH} ` : '';
      return [`${panel.marks.has(id) ? '•' : k === panel.list.selected ? '▶' : ' '}${portrait}${name}${holders.has(id) ? ` ${TITLE_MARK}` : ''}${inspired.has(id) ? ` ${INSPIRED_MARK}` : ''}`, '', `${icon}${fits(activities[k] as string)}`];
    }),
    panel.list,
    (index) => panel.clickRow(ctx, index),
    (index) => panel.marks.has(rows[index] as EntityId),
  );
  const below = area.row + Math.min(height, rows.length + 1);
  drawAwayRoll(s, { col: area.col, row: below + 1, cols: area.cols, rows: abroad - 1 }, roll, ctx);
  drawLingering(s, { col: area.col, row: below + abroad + 1, cols: area.cols, rows: lingering - 1 }, lingerers, ctx);
  section.draw(s, { col: area.col, row: below + abroad + lingering, cols: area.cols, rows: section.rows });
  // An empty idle list says so, under the header, as Jobs and the Log do.
  if (rows.length === 0 && panel.idleOnly) label(s, area.col, area.row + 1, strings.get('ui.units.no_idle'), { fg: t.dim, width: area.cols, keys: false });
  // The mood tier glyph after the name, in its tier's colour (inverted with the cursor's row).
  if (morale !== null) {
    for (let r = 0; r < height - 1 && panel.list.scroll + r < rows.length; r += 1) {
      const index = panel.list.scroll + r;
      const tier = morale.tier(rows[index] as EntityId);
      const mood = moodGlyph(tier);
      // Graphics mode colours every tier: Fine and above in the good colour.
      const fg = mood.color === 'danger' ? t.danger : mood.color === 'alert' ? t.alert : gfx ? t.good : t.text;
      const here = index === panel.list.selected;
      const cell = { col: area.col + nameCols, row: area.row + 1 + r, cols: 1, rows: 1 };
      s.put(cell.col, cell.row, s.glyphs.index(mood.glyph), here ? t.black : fg, here ? fg : t.black);
      // On the status row only: a box would cover the activity of the row above.
      s.tooltip(cell, strings.get(`ui.units.mood.${tier}`), { box: false });
    }
  }
  // An idle dwarf's activity is dim, a dwarf's that is down in the alert colour, and a row's tooltip carries what the list no longer shows:
  // the whole name, the profession and the titles.
  const iconCol = area.col + nameCols + MOOD_COLS;
  const activityCol = iconCol + iconLead;
  for (let r = 0; r < height - 1 && panel.list.scroll + r < rows.length; r += 1) {
    const index = panel.list.scroll + r;
    const id = rows[index] as EntityId;
    const cells = { col: area.col, row: area.row + 1 + r, cols: nameCols - 1, rows: 1 };
    if (gfx) {
      markPortrait(s, ctx, { col: area.col + 1, row: cells.row, cols: 1, rows: 1 }, id);
      s.mark({ kind: 'icon', rect: { col: iconCol, row: cells.row, cols: 1, rows: 1 }, sprite: activityIcon(ctx, id) });
    }
    const titles = holders.get(id) ?? [];
    const tip = { name: names[index] as string, profession: professionOf(ctx, id), titles: titles.map((title) => strings.get(`ui.title.${title}`)).join(', ') };
    const words = strings.get(titles.length > 0 ? 'ui.units.row_tip_titled' : 'ui.units.row_tip', tip);
    s.tooltip(cells, inspired.has(id) ? strings.get('ui.units.row_tip_inspired', { row: words }) : words, { box: false });
    // The mark of an idea in its own colour (inverted with the cursor's row).
    if (inspired.has(id) && index !== panel.list.selected) {
      const shownCols = Array.from(fitName(names[index] as string, nameCols - 2 - lead - markCols(id), names)).length;
      label(s, area.col + 1 + lead + shownCols + (holders.has(id) ? 2 : 0) + 1, cells.row, INSPIRED_MARK, { fg: s.color('inspired_violet'), width: 1, keys: false });
    }
    const shutIn = isShutIn(ctx, id);
    if (shutIn && index !== panel.list.selected) label(s, activityCol, cells.row, shutLabel(ctx, id), { fg: t.alert, width: activityCols, keys: false });
    if (!shutIn && isIdle(ctx, id) && index !== panel.list.selected) label(s, activityCol, cells.row, idleLabel(ctx, id), { fg: t.dim, width: activityCols, keys: false });
    if (isDown(ctx, id) && index !== panel.list.selected) {
      const words = activityLabel(ctx, id);
      const shown = dwarves?.isTipsy?.(id) === true ? strings.get('ui.units.tipsy', { activity: words }) : words;
      label(s, activityCol, cells.row, fits(shown), { fg: t.alert, width: activityCols, keys: false });
    }
  }
  const row = rect.row + 1 + top + height + under;
  const col = rect.col + 1;
  const width = rect.cols - 2;
  separator(s, col, row, width);
  // Every action row is clickable (`panels.md`): each piece does what its key does.
  const cursor = panel.selectedId(ctx);
  captionButtons(s, col, row + 1, strings.get('ui.units.actions1'), [
    cursor === 0 ? null : () => ctx.inspect?.(cursor),
    ctx.laborManager === undefined ? null : () => panel.key(ctx, { key: 'l', repeat: false, shift: false, ctrl: false, alt: false, meta: false }),
  ], { width });
  captionButtons(s, col, row + 2, strings.get('ui.units.actions2'), [
    cursor === 0 ? null : () => {
      const p = ctx.readers.entities.get(cursor, C.Position);
      if (p !== undefined) ctx.focusOn(ctx.readers.map.index(p.x, p.y, p.z));
    },
    () => panel.key(ctx, { key: 'i', repeat: false, shift: false, ctrl: false, alt: false, meta: false }),
  ], { width });
  actionRow(s, col, row + 3, width, [
    [strings.get('ui.units.mark'), () => panel.toggleMark(ctx)],
    [strings.get('ui.units.mark_all'), () => panel.marks.all(rows)],
    [strings.get('ui.units.marked', { n: panel.marks.size }), null],
  ]);
  actionRow(s, col, row + 4, width, [
    [strings.get('ui.units.title'), () => panel.openTitles(ctx)],
    [strings.get('ui.units.rename'), () => panel.rename(ctx)],
  ]);
  const selected = panel.selectedId(ctx);
  const hour = selected === 0 ? null : panel.sleepHour(ctx, selected);
  // `■` after `[S-w] hurt` while the wounded come first.
  actionRow(s, col, row + 5, width, [
    [strings.get('ui.units.to_squad'), () => panel.openSquads(ctx)],
    [strings.get(panel.woundedFirst ? 'ui.units.hurt_on' : 'ui.units.hurt'), () => panel.toggleWounded()],
  ]);
  // With no dwarf selected the row asks for one: the hour and its keys have nothing to act on.
  actionRow(s, col, row + 6, width, hour === null ? [[strings.get('ui.units.sleep_none'), null]] : [
    [strings.get('ui.units.sleep', { hour: String(hour).padStart(2, '0') }), null],
    [strings.get('ui.units.sleep_earlier'), () => { for (const c of panel.shiftSleep(ctx, -1)) ctx.submit(c); }],
    [strings.get('ui.units.sleep_later'), () => { for (const c of panel.shiftSleep(ctx, 1)) ctx.submit(c); }],
  ]);
}
