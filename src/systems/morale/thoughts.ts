/** `15` § Thoughts, driven by `03-content/personality-and-thoughts.md` / `thoughts.json`. */
import { C } from '@core/components';
import { ATTRIBUTE_BASELINE, TICKS_PER_YEAR } from '@core/constants';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import { liesAsleep } from '@core/movement';
import type { Registry } from '@core/registry';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import { THOUGHT_LEVELS } from '@systems/dwarves/rules/skills';
import type { BuildingsReader } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import { SMOKE_RADIUS } from '@systems/materials/constants';
import { BLAST_NEAR_RADIUS } from '@systems/terrain/constants';
import type { ItemsReader } from '@systems/items';
import type { AnimalsReader } from '@systems/animals';
import { wentAstray } from '@systems/combat/factions';
import { CRICKET_RADIUS } from '@systems/animals/constants';
import { GEESE_WAKE_RADIUS, LARDER_RATS } from './constants';

/** `15` § Thoughts: the metal of `forged_the_star`. */
export const STAR_STEEL = 'star_steel';

export interface ThoughtDef {
  readonly id: string;
  readonly text: string;
  readonly value: number | { readonly formula: string };
  readonly hours: number | null;
  readonly decay: 'linear' | 'halflife' | 'standing';
  readonly cap: number;
  readonly group: string;
  readonly trigger: { readonly event?: string; readonly target?: string; readonly condition?: string };
  readonly announce: boolean;
}

export interface TraitDef {
  readonly id: string;
  readonly base: number;
  readonly scales: readonly { readonly group: string; readonly mult: number }[];
}

/** Content uses a single explicit event on the first row of a family; later rows abbreviate it. */
const ALIAS_EVENT: Readonly<Record<string, EventType>> = {
  ate_in_fine_hall: 'MealEaten', ate_in_grand_hall: 'MealEaten', ate_in_royal_hall: 'MealEaten',
  slept_in_decent_room: 'Slept', slept_in_fine_room: 'Slept', slept_in_grand_room: 'Slept', slept_in_royal_room: 'Slept',
  caught_in_storm: 'DwarfOutdoorsIn', snowed_on: 'DwarfOutdoorsIn', bitter_cold: 'DwarfOutdoorsIn', sweltering: 'DwarfOutdoorsIn',
  argued: 'SulkHappened', wept: 'SulkHappened', hoarded: 'SulkHappened',
  saw_sunlight: 'EntitiesMoved', admired_statue: 'EntitiesMoved', lab_stink: 'EntitiesMoved', finished_big_job: 'JobCompleted',
  // 15 § Likes: a liked masterwork or relic comes into the fortress, made there or first stored (the system's own pass).
  glad_of_relic: 'JobCompleted', glad_of_masterwork: 'MasterworkCreated',
  // 15 § Likes: a liked piece of furniture in the dwarf's own bedroom, or the table it ate at (the system's own pass).
  slept_near_liked: 'Slept', ate_at_liked_table: 'MealEaten',
  // 25 § Enchantments in combat, `user_thought`, and a statue's likeness (the system's own pass).
  saw_likeness: 'EntitiesMoved', dined_like_a_king: 'MealEaten', stared_at: 'EntitiesMoved',
};

export function triggerEvent(def: ThoughtDef): EventType | null {
  if (def.decay === 'standing' || def.id === 'ate_in_bare_hall' || def.id === 'slept_in_bare_room') return null;
  return (def.trigger.event ?? ALIAS_EVENT[def.id] ?? null) as EventType | null;
}

/**
 * `15` § Grief and burial: a value by tier is its row's list ("+1 / +2 / +3 by tomb tier fine, grand,
 * royal"); `step` is the place in it, from 0. The one number of a row that is no list, else 0.
 */
export function tierValue(def: ThoughtDef, step: number): number {
  if (typeof def.value === 'number') return def.value;
  const values = def.value.formula.match(/\+\d+/gu) ?? [];
  return Number(values[Math.max(0, Math.min(values.length - 1, step))] ?? 0);
}

export function baseValue(def: ThoughtDef, event?: GameEvent): number {
  // 25 § Draughts: a calming draught within the week of the last eases by half.
  if (def.id === 'eased' && event?.['again'] === true && typeof def.value === 'number') return Math.trunc(def.value / 2);
  if (typeof def.value === 'number') return def.value;
  // 15 § Grief and burial: a friend's burial by the tomb's tier, no tomb first.
  if (def.id === 'buried_friend') return tierValue(def, typeof event?.['tombTier'] === 'number' ? event['tombTier'] + 1 : 0);
  // T-1422: `healed`'s row, "+5 (+2 per hospital tier above bare)": the base and the step per tier.
  const healed = /^\+(\d+) \(\+(\d+) per hospital tier above bare\)$/u.exec(def.value.formula.trim());
  if (healed !== null) return Number(healed[1]) + Number(healed[2]) * Math.max(0, Number(event?.['hospitalTier'] ?? 0));
  const match = /([+\-−]\d+)/u.exec(def.value.formula);
  return match === null ? 0 : Number(match[1]?.replace('−', '-'));
}

export function personalityBase(registry: Registry, traits: readonly number[]): number {
  const table = registry.table<TraitDef>('personality');
  return traits.reduce((sum, id) => sum + (table.byIndex(id)?.base ?? 0), 0);
}

/**
 * `10` § Attributes, Willpower resists grief: a grief thought (group `loss`, negative) is scaled by
 * × (200 + `ATTRIBUTE_BASELINE` − Willpower) / 200, so Willpower 50 keeps it, 100 grieves three
 * quarters as much and 0 a quarter more. Relief of the group (a burial, a memorial) is not scaled.
 */
export function griefFactor(def: ThoughtDef, value: number, willpower: number): number {
  return def.group === 'loss' && value < 0 ? (200 + ATTRIBUTE_BASELINE - willpower) / 200 : 1;
}

export function personalityMultiplier(registry: Registry, traits: readonly number[], def: ThoughtDef, value: number): number {
  const table = registry.table<TraitDef>('personality');
  let factor = 1;
  for (const id of traits) {
    const trait = table.byIndex(id);
    if (trait === undefined) continue;
    for (const scale of trait.scales) {
      if (scale.group === def.id || scale.group === def.group || scale.group === (value < 0 ? 'negatives' : 'positives')) factor *= scale.mult / 1000;
    }
    // `personality-and-thoughts.md` names both pace traits for both need thoughts; the compact
    // content table records the `bored` scale, so share it with `restless` here.
    if (def.id === 'restless' && (trait.id === 'patient' || trait.id === 'restless')) factor *= (trait.scales.find((s) => s.group === 'bored')?.mult ?? 1000) / 1000;
  }
  return factor;
}

/** The building types a dwarf lies on as a pallet (`buildings-and-furniture.md` § Furniture placements). */
const PALLETS: readonly string[] = ['pallet', 'straw_pallet'];

const n = (event: GameEvent, key: string): number => typeof event[key] === 'number' ? event[key] as number : 0;
const s = (event: GameEvent, key: string): string => typeof event[key] === 'string' ? event[key] as string : '';
const lengthOf = (event: GameEvent, key: string): number => (Array.isArray(event[key]) ? (event[key] as readonly unknown[]).length : 0);
const tier = (event: GameEvent): number => n(event, 'roomTier');

/** Every authored event row has one predicate. No event row matches just because its type matches. */
export function eventPredicate(def: ThoughtDef, event: GameEvent, registry: Registry): boolean {
  if (triggerEvent(def) !== event.type) return false;
  switch (def.id) {
    case 'ate_easy_meal': return s(event, 'mealType') === 'easy_meal';
    case 'ate_fine_meal': return s(event, 'mealType') === 'fine_meal';
    case 'ate_lavish_meal': return s(event, 'mealType') === 'lavish_meal';
    case 'ate_raw_food': return s(event, 'kind') === 'raw';
    case 'ate_stale_food': return n(event, 'stage') >= 1;
    case 'ate_in_decent_hall': case 'ate_in_fine_hall': case 'ate_in_grand_hall': case 'ate_in_royal_hall': {
      const want = { ate_in_decent_hall: 2, ate_in_fine_hall: 3, ate_in_grand_hall: 4, ate_in_royal_hall: 5 }[def.id];
      return event['atTable'] === true && tier(event) === want;
    }
    case 'drank_ale': case 'drank_fine_drink': {
      const material = registry.table('materials').byIndex(n(event, 'material'))?.id ?? '';
      return def.id === 'drank_fine_drink' ? /wine|^mead$/.test(material) : /ale|beer/.test(material);
    }
    // 10 § Tipsy: spirits sing; a cellar's aged and vintage drinks add their own thought beside the drink's.
    case 'drank_strong_drink': return s(event, 'group') === 'spirits';
    case 'drank_aged_drink': return n(event, 'aged') === 1;
    case 'drank_vintage_drink': return n(event, 'aged') === 2;
    case 'drank_water': return event['outdoors'] !== true;
    case 'drank_from_puddle': return event['outdoors'] === true;
    case 'slept_in_modest_room': case 'slept_in_decent_room': case 'slept_in_fine_room': case 'slept_in_grand_room': case 'slept_in_royal_room': {
      const want = { slept_in_modest_room: 1, slept_in_decent_room: 2, slept_in_fine_room: 3, slept_in_grand_room: 4, slept_in_royal_room: 5 }[def.id];
      return event['ownBed'] === true && tier(event) === want;
    }
    case 'slept_in_shared_bed_room': return event['onFloor'] === false && event['ownBed'] === false;
    case 'slept_on_floor': return event['onFloor'] === true;
    // 10 § Sleeping: a pallet's sleeper, a wooden bed's that is not dressed, and a bed made up with bedding and a
    // pillow (feathers in both: a featherbed).
    case 'slept_on_a_pallet': return event['onFloor'] === false && PALLETS.includes(s(event, 'bedType'));
    case 'slept_in_a_bed': return event['onFloor'] === false && s(event, 'bedType') === 'bed' && s(event, 'bedding') === 'none';
    case 'slept_in_a_soft_bed': return s(event, 'bedding') === 'soft';
    case 'slept_in_a_featherbed': return s(event, 'bedding') === 'feather';
    case 'slept_outdoors': return event['outdoors'] === true;
    case 'well_rested': return n(event, 'restored') > 0;
    case 'talked_with_friend': return event['friends'] === true;
    case 'talked_with_someone': return event['friends'] !== true;
    case 'sat_in_fine_room': return tier(event) >= 3;
    // 10 § Mourning: a hall errand at a wake.
    case 'walked_with_the_fire': return event['embers'] === true;
    case 'kept_the_wake': return s(event, 'wake') !== '';
    case 'new_hearth_hall_tier': return n(event, 'tier') > n(event, 'oldTier') && event['roomType'] === 'hearth_hall';
    case 'made_fine_item': return n(event, 'quality') >= 3;
    // `10` § Skills and experience: levels 5, 10, 15 and 20 (T-1414).
    case 'skill_milestone': return THOUGHT_LEVELS.includes(n(event, 'level'));
    case 'finished_big_job': return n(event, 'batchSize') >= 50 && s(event, 'jobType') === 'dig';
    case 'caught_in_rain': return s(event, 'weather') === 'rain';
    case 'caught_in_storm': return s(event, 'weather') === 'storm';
    case 'snowed_on': return s(event, 'weather') === 'snow';
    case 'bitter_cold': case 'warm_in_qiviut': return s(event, 'weather') === 'cold_snap';
    case 'sweltering': return s(event, 'weather') === 'heatwave';
    case 'child_died': case 'dwarf_died': case 'friend_died':
      return n(event, 'species') === registry.table('creatures').index('dwarf');
    // A summon's death or fading is no death to see (25 § Summons).
    case 'saw_death': return s(event, 'faction') === 'fortress' &&
      registry.table<{ id: string; flags?: { summoned?: boolean } }>('creatures').byIndex(n(event, 'species'))?.flags?.summoned !== true;
    case 'masterwork_lost': return n(event, 'quality') === 5 && n(event, 'crafterId') !== 0;
    case 'was_wounded': return ['serious', 'severe', 'critical'].includes(s(event, 'severity'));
    // 18 § Great beasts: how the visit ended.
    case 'beast_went_away': return ['left', 'sated'].includes(s(event, 'outcome')) && n(event, 'killed') === 0;
    case 'beast_driven_off': return s(event, 'outcome') === 'driven_off';
    case 'beast_slain': return ['slain', 'dawn'].includes(s(event, 'outcome'));
    // 27 § Coming home: a party home whole, one that has what it was sent for, and one that left somebody.
    case 'counted_them_home': return s(event, 'outcome') !== 'looked' && n(event, 'sent') === lengthOf(event, 'home');
    case 'went_for_it': return s(event, 'sought') !== '';
    case 'left_one_there': return lengthOf(event, 'left') > 0;
    // 27 § The settlement: nobody there has a cage.
    case 'robbed_neighbours': case 'robbed_them_well': return s(event, 'kind') === 'settlement';
    case 'friend_in_a_cage': return event['until'] === undefined;
    case 'friend_with_the_neighbours': return event['until'] !== undefined;
    case 'home_from_the_cage': case 'friend_out_of_the_cage': return s(event, 'how') !== 'sent';
    case 'home_from_the_neighbours': case 'friend_sent_home': return s(event, 'how') === 'sent';
    case 'beast_took_mine': return ((event['owners'] as readonly EntityId[] | undefined) ?? []).length > 0;
    // 27 § The grudge book: a line that bandits sold away is no line struck.
    case 'grudge_struck': return s(event, 'how') === 'struck';
    case 'got_mine_back': case 'went_for_my_work': case 'grudge_avenged': return grudgeHearers(def.id, event).length > 0;
    case 'raid_repelled': return ['repelled', 'wiped'].includes(s(event, 'outcome'));
    // 25 § Hexers: only a dwarf raised, and only a dwarf's bones, are a friend's.
    case 'they_raised_my_friend': case 'friend_is_still': return n(event, 'dwarfId') !== 0;
    // 18 § Mist nights: a mere whose dead were all sold or lost has none in better beds.
    case 'the_mere_is_quiet': return n(event, 'buried') > 0;
    case 'memorial_placed': return n(event, 'coffinId') === 0;
    // 25 § Summons, The risen: a dead dwarf of ours put to rest is no enemy struck down.
    case 'killed_hostile': return event['hostile'] === true && !risenDwarf(event, registry);
    case 'put_to_rest': return risenDwarf(event, registry);
    // 03 § Engravings: a carving of itself, of one of the dead, or of what it lived through.
    case 'saw_myself_carved': return event['own'] === true;
    case 'saw_the_dead_carved': return event['own'] !== true && ['death', 'death_by'].includes(s(event, 'scene'));
    // 10 § Needs, joy: a hall with a view over a cavern, and whether the grove is in it.
    case 'ate_over_the_deep': case 'idled_over_the_deep': case 'ate_over_the_grove': case 'idled_over_the_grove':
      return def.id === `${s(event, 'doing')}_over_the_${event['grove'] === true ? 'grove' : 'deep'}`;
    // 10 § Needs, joy: a fall in the hall, by its water and by what the dwarf was doing.
    case 'ate_by_the_sea': case 'sat_by_the_sea': case 'stood_by_the_sea': case 'ate_by_the_river': case 'sat_by_the_river': case 'stood_by_the_river':
    case 'ate_by_dark_water': case 'sat_by_dark_water': case 'stood_by_dark_water':
    case 'stared_by_the_sea': case 'stared_by_the_river': case 'stared_by_dark_water':
      return def.id === `${s(event, 'doing')}_by_${({ sea: 'the_sea', river: 'the_river' } as Record<string, string>)[s(event, 'water')] ?? 'dark_water'}`;
    case 'saw_it_carved': return event['own'] !== true && !['death', 'death_by'].includes(s(event, 'scene'));
    // 16 § Ranged resolution, A missile gone astray: one of ours hit, and one killed.
    case 'shot_one_of_ours': return event['aimedAt'] !== undefined && s(event, 'outcome') === 'hit' && n(event, 'amount') > 0;
    case 'killed_one_of_ours': return s(event, 'mistake') !== '' && n(event, 'victimSpecies') === registry.table('creatures').index('dwarf');
    case 'argued': return s(event, 'kind') === 'argue' && n(event, 'partnerId') !== 0;
    case 'wept': return s(event, 'kind') === 'weep' && n(event, 'targetTile') > 0;
    case 'hoarded': return s(event, 'kind') === 'hoard' && n(event, 'itemId') !== 0;
    case 'attuned': return s(event, 'mishap') === '';
    case 'singed': return s(event, 'kind') === 'singed';
    case 'warded': return true;
    case 'mended_by_rune': return true;
    case 'eased': return event['calm'] === true;
    case 'dosed_again': return event['calm'] === true && event['again'] === true;
    case 'rune_sick': return event['sick'] === true;
    case 'saw_wisp': return true;
    case 'put_to_flight': return true;
    // Making Do: the `starfall` crater (10) and a piece forged of its steel (the item, in `worldPredicate`).
    case 'saw_the_star': return true;
    case 'forged_the_star': return n(event, 'itemId') !== 0;
    // Making Do: the nettle's sting (09), a cactus drunk (10), a meal seasoned with wyrmtongue (12).
    case 'nettles': return s(event, 'source') === 'nettle';
    // 08 § Hives: the collector's sting and a passer-by's.
    case 'stung': return s(event, 'source') === 'bees';
    case 'drank_cactus': return true;
    // 08 § Vermin: the pet's gift; § Habits: the geese at a caravan or at migrants.
    case 'cat_left_a_rat': return typeof event['gift'] === 'number';
    case 'woken_by_geese': return s(event, 'cause') === 'stranger';
    case 'ate_wyrmtongue': return Array.isArray(event['seasoned']) && (event['seasoned'] as unknown[]).includes('wyrmtongue');
    // 12 § Smoke, salt and the smokehouse: a salted meal; a smokehouse's batch done; 05 § Smoke.
    case 'ate_salted_meal': return Array.isArray(event['seasoned']) && (event['seasoned'] as unknown[]).includes('salt');
    case 'smelled_smokehouse': return SMOKEHOUSE_RECIPES.includes(s(event, 'recipeId'));
    case 'smoky_hall': return true;
    // 14 § Candle stands and lanterns: a meal at a table in comfort light.
    case 'ate_by_candlelight': return event['candlelit'] === true;
    // 10 § Feasts and the Thane's whim; 14 § Mugs at the table.
    case 'feasted': return event['feast'] === true;
    case 'drank_from_a_mug': return event['mug'] === true;
    case 'held_a_feast': return s(event, 'recipeId') === FEAST_RECIPE;
    case 'thane_pleased': return event['met'] === true;
    // 10 § The midwinter feast: a great one soon after another is a midwinter kept, no more.
    case 'midwinter_great': return s(event, 'grade') === 'great' && event['again'] !== true;
    case 'midwinter_kept': return s(event, 'grade') === 'fair' || event['again'] === true;
    case 'midwinter_poor': return s(event, 'grade') === 'poor';
    // 10 § The harvest evening.
    case 'harvest_evening': return s(event, 'grade') !== 'bare' && n(event, 'came') > 0;
    case 'named_at_harvest': return n(event, 'best') !== 0;
    // 21 § The traveller snowed in.
    case 'traveller_tale': return s(event, 'pay') === 'tale';
    case 'traveller_same_tale': return s(event, 'flaw') === 'same_tale';
    case 'traveller_died': return event['guest'] === true;
    // 28: what came of a guest.
    case 'guest_at_the_grave': return ['sat', 'stayed'].includes(s(event, 'end'));
    case 'guest_took_the_dead': return ['took', 'without'].includes(s(event, 'end'));
    case 'guest_robbed_us': return s(event, 'end') === 'robbed';
    case 'guest_feast_great': return s(event, 'end') === 'great';
    case 'guest_feast_poor': return s(event, 'end') === 'poor';
    case 'guest_fought': return s(event, 'end') === 'fought';
    case 'goblin_said_thanks': return ['bones', 'earth'].includes(s(event, 'end'));
    case 'thane_grumbled': return event['met'] === false;
    // 10 § Inspiration: an idea nobody answered or the hall never fed, and one refused.
    case 'inspiration_faded': return s(event, 'why') !== 'maker_gone';
    case 'told_no': return s(event, 'answer') === 'no';
    // 03 § Blasting: the miner whose packed charge went off as it should.
    // A charge's or a burst rune's blast (T-833): its miner set it and walked out of the zone.
    case 'lit_the_fuse': return s(event, 'cause') === 'charge' || s(event, 'cause') === 'rune';
    default: return true;
  }
}

/** 27 § The grudge book: whom a line struck touches more than the rest. */
function grudgeHearers(thought: string, event: GameEvent): readonly EntityId[] {
  const field = { got_mine_back: 'owners', went_for_my_work: 'makers', grudge_avenged: 'friends' }[thought];
  return field === undefined ? [] : (event[field] as readonly EntityId[] | undefined) ?? [];
}

/** Whether a `KillRecorded` is of a raised dwarf, who bears the dead one's name (25 § Summons, The risen). */
function risenDwarf(event: GameEvent, registry: Registry): boolean {
  const row = registry.table<{ id: string; name: string }>('creatures').byIndex(n(event, 'victimSpecies'));
  const name = s(event, 'victimName');
  return row?.id === 'risen' && name !== '' && name !== row.id && name !== row.name;
}

/** 12 § Feasts: the kitchen's feast, whose `ItemCrafted` gives everyone `held_a_feast`. */
export const FEAST_RECIPE = 'cook_feast';

/** 12 § Smoke, salt and the smokehouse: the recipes whose batch a dwarf nearby smells. */
export const SMOKEHOUSE_RECIPES: readonly string[] = ['smoke_meat', 'smoke_fish'];

/** Whether a dwarf stands within `radius` (Chebyshev, any level) of the tile. */
function withinOf(ctx: TickContext, id: EntityId, tile: number, radius: number): boolean {
  const map = ctx.world.map;
  const p = ctx.world.entities.get(id, C.Position);
  if (p === undefined || !map.validIndex(tile)) return false;
  return Math.max(Math.abs(p.x - map.xOf(tile)), Math.abs(p.y - map.yOf(tile)), Math.abs(p.z - map.zOf(tile))) <= radius;
}

/** The fortress dwarves standing within `radius` (Chebyshev) of the tile on its level, ascending. */
export function dwarvesNear(ctx: TickContext, tile: number, radius: number): EntityId[] {
  const map = ctx.world.map;
  if (!map.validIndex(tile)) return [];
  const x = map.xOf(tile);
  const y = map.yOf(tile);
  const z = map.zOf(tile);
  return ctx.readers.of<DwarvesReader>('10').list().filter((id) => {
    const p = ctx.world.entities.get(id, C.Position);
    return p !== undefined && p.z === z && Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= radius;
  });
}

/** A smokehouse's centre tile, from 14 (05 § Smoke measures from it). */
function workshopCentre(ctx: TickContext, workshopId: number): number {
  const footprint = ctx.readers.of<BuildingsReader>('14').get(workshopId)?.footprint ?? [];
  return footprint[4] ?? footprint[0] ?? -1;
}

/** 10 § The lingering: the thoughts whose `{name}` is the dead dwarf's. */
const NAMES_THE_DEAD: readonly string[] = ['saw_a_lingerer', 'saw_my_friend_again', 'friend_at_rest', 'talked_at_the_dead', 'slept_by_the_dead'];

/**
 * A thought's detail, the word its text names: `smelled_smokehouse`'s `{meat}`, the species of the
 * smoked meat ("boar"), or the material's name when it is no species' meat; the dead's name of a wake
 * and a visit (10 § Mourning); `the_captain_rests`'s `{name}`, the revenant's; undefined for any other.
 */
export function thoughtDetail(def: ThoughtDef, event: GameEvent, ctx: TickContext): string | undefined {
  if (def.id === 'left_one_there') return (event['left'] as readonly string[]).join(', ').replace(/, ([^,]*)$/u, ' and $1');
  if (def.id === 'went_for_it') {
    const named = (table: string): string | undefined => ctx.registry.table<{ id: string; name: string }>(table).byId(s(event, 'sought'))?.name;
    return named('materials') ?? named('creatures') ?? named('items') ?? s(event, 'sought');
  }
  if (event.type === 'CaptiveHeld' || (event.type === 'CaptiveReturned' && !HIS_OWN.includes(def.id))) return ctx.world.entities.get(n(event, 'dwarfId'), C.Creature)?.name ?? '';
  if (def.id === 'kept_the_wake') return s(event, 'wake');
  if (def.id === 'grudge_avenged') return ((event['dead'] as readonly string[] | undefined) ?? []).join(', ').replace(/, ([^,]*)$/u, ' and $1');
  if (def.id === 'made_artifact') return s(event, 'name');
  if (def.id === 'killed_one_of_ours' || def.id === 'put_to_rest') return s(event, 'victimName');
  if (def.id === 'sat_with_the_dead' || def.id === 'the_captain_rests' || def.id === 'they_raised_my_friend' || def.id === 'friend_is_still') return s(event, 'name');
  if (def.id === 'saw_the_dead_carved') return s(event, 'who');
  if (NAMES_THE_DEAD.includes(def.id) || def.id === 'artifact_lost') return s(event, 'name');
  // 18 § Great beasts: every thought of one names it.
  if (event.type === 'BeastSeen' || event.type === 'BeastLeft') return ctx.registry.table<{ id: string; name: string }>('creatures').byId(s(event, 'species'))?.name ?? '';
  if (def.id !== 'smelled_smokehouse') return undefined;
  const material = ctx.world.entities.get(n(event, 'itemId'), C.Item)?.material;
  const row = material === undefined ? undefined : ctx.registry.table<{ id: string; name: string }>('materials').byIndex(material);
  if (row === undefined) return undefined;
  const species = row.id.endsWith('_meat') ? ctx.registry.table<{ id: string; name: string }>('creatures').byId(row.id.slice(0, -'_meat'.length)) : undefined;
  return species?.name ?? row.name;
}

/** 27 § The taken: what he himself thinks of being home; the others are his friends'. */
const HIS_OWN: readonly string[] = ['home_from_the_cage', 'home_from_the_neighbours'];

const isGreedy = (ctx: TickContext, id: EntityId): boolean =>
  (ctx.world.entities.get(id, C.Personality)?.traits ?? []).some((t) => ctx.registry.table<TraitDef>('personality').byIndex(t)?.id === 'greedy');

/** Resolve the event's subject to living dwarf ids; 10's relationship reader supplies friend and pet links. */
export function eventTargets(def: ThoughtDef, event: GameEvent, ctx: TickContext): EntityId[] {
  const dwarves = ctx.readers.of<DwarvesReader>('10');
  // 05 § Smoke: everyone within `SMOKE_RADIUS` of the smoky workshop; 12: of a smokehouse's batch, but its worker.
  // 14 § Candle stands and lanterns: tallow smoke names the one dwarf standing in it.
  if (def.id === 'smoky_hall' && n(event, 'dwarfId') !== 0) return dwarves.list().includes(n(event, 'dwarfId')) ? [n(event, 'dwarfId')] : [];
  if (def.id === 'smoky_hall') return dwarvesNear(ctx, n(event, 'tile'), SMOKE_RADIUS);
  if (def.id === 'smelled_smokehouse') return dwarvesNear(ctx, workshopCentre(ctx, n(event, 'workshopId')), SMOKE_RADIUS).filter((id) => id !== n(event, 'crafterId'));
  const all = dwarves.list();
  // 03 § Blasting: a blast is heard by everyone; within `BLAST_NEAR_RADIUS` it is right beside them.
  if (def.id === 'heard_a_blast' || def.id === 'blast_beside_me') {
    const near = def.id === 'blast_beside_me';
    return all.filter((id) => withinOf(ctx, id, n(event, 'tile'), BLAST_NEAR_RADIUS) === near);
  }
  // 08 § Habits and § Vermin.
  if (def.id === 'cat_left_a_rat') return all.includes(n(event, 'gift')) ? [n(event, 'gift')] : [];
  if (def.id === 'woken_by_geese') return dwarvesNear(ctx, n(event, 'tile'), GEESE_WAKE_RADIUS).filter((id) => liesAsleep(ctx.world.entities, ctx.world.map, id));
  if (def.id === 'named_at_harvest') return all.filter((id) => id === n(event, 'best'));
  if (def.id === 'buried_a_stranger') return all.includes(n(event, 'byId')) ? [n(event, 'byId')] : [];
  if (def.id === 'lit_the_fuse' || def.id === 'opened_a_grave') return all.includes(n(event, 'byId')) ? [n(event, 'byId')] : [];
  // 18 § Party composition: a thief comes alone and unseen, and no line of the log tells of it.
  if (def.id === 'raid_arrived' && event['kind'] === 'thief') return [];
  const dead = n(event, 'id') || n(event, 'dwarfId');
  if (def.id === 'dwarf_died' || def.id === 'child_died') return all.filter((id) => id !== dead);
  if (['hearth_lit', 'the_fire_came_too', 'new_hearth_hall_tier', 'raid_arrived', 'raid_repelled', 'caravan_arrived',
    'immigrants_arrived', 'deep_stirred_dread', 'first_runecaster', 'summon_turned', 'the_captain_rests', 'saw_wisp', 'held_a_feast', 'thane_pleased', 'midwinter_great', 'midwinter_kept', 'midwinter_poor', 'harvest_evening', 'traveller_tale', 'traveller_same_tale', 'traveller_died', 'guest_at_the_grave', 'guest_took_the_dead', 'guest_robbed_us', 'guest_feast_great', 'guest_feast_poor', 'guest_fought', 'guest_died', 'goblin_said_thanks', 'night_of_names', 'the_mere_is_quiet', 'laid_to_rest',
    'beast_went_away', 'beast_driven_off', 'beast_slain'].includes(def.id)) return all;
  if (def.id === 'grudge_struck') return all;
  // 27 § The settlement: whoever likes owning fine things has less to say against it.
  if (def.id === 'robbed_neighbours' || def.id === 'robbed_them_well') return all.filter((id) => isGreedy(ctx, id) === (def.id === 'robbed_them_well'));
  if (grudgeHearers(def.id, event).length > 0) return grudgeHearers(def.id, event).filter((id) => all.includes(id));
  // 27 § The taken: he himself, or those who sat with an empty chair.
  if (HIS_OWN.includes(def.id)) return all.filter((id) => id === n(event, 'dwarfId'));
  if (event.type === 'CaptiveHeld' || event.type === 'CaptiveReturned') return tiedTo([n(event, 'dwarfId')], 'both', ctx, all);
  if (event.type === 'SortieReturned' || event.type === 'SortieLeft' || event.type === 'SortieOverdue') return partyHearers(def, event, ctx, all);
  // 03 § The lanternwood grove: those who have stood by it.
  if (def.id === 'grove_went_dark' || def.id === 'grove_was_lost') {
    // Felled, or lost to a blast.
    if ((event['how'] === 'felled') !== (def.id === 'grove_went_dark')) return [];
    return ((event['seen'] as readonly EntityId[] | undefined) ?? []).filter((id) => all.includes(id));
  }
  if (def.id === 'hart_is_dead') return ((event['seen'] as readonly EntityId[] | undefined) ?? []).filter((id) => all.includes(id));
  if (def.id === 'beast_took_mine') return ((event['owners'] as readonly EntityId[] | undefined) ?? []).filter((id) => all.includes(id));
  // 10 § The Thane's whim: a whim missed grumbles the Thane alone.
  if (def.id === 'thane_grumbled') return all.includes(n(event, 'thaneId')) ? [n(event, 'thaneId')] : [];
  if (def.id === 'saw_death') return all.filter((id) => id !== dead);
  if (['friend_died', 'buried_friend', 'memorial_placed'].includes(def.id)) return all.filter((id) => dwarves.isFriend(id, dead));
  if (def.id === 'they_raised_my_friend' || def.id === 'friend_is_still') return all.filter((id) => dwarves.isFriend(id, n(event, 'dwarfId')));
  if (def.id === 'pet_died') return all.filter((id) => ctx.world.entities.get(id, C.Relationships)?.pets.includes(dead) === true);
  // `Relationships` has friends and spouse, not parent/child links. A friend is not family.
  if (def.id === 'came_of_age') return [];
  if (def.id === 'finished_big_job') return ctx.readers.of<JobsReader>('11').workersWithLabor('mining');
  if (def.id === 'talked_with_friend' || def.id === 'talked_with_someone') return [n(event, 'a'), n(event, 'b')].filter((id) => all.includes(id));
  // 13 § Artifacts: an artifact's maker and its last bearer.
  if (def.id === 'artifact_lost') return Array.from(new Set([n(event, 'makerId'), n(event, 'bearerId')])).filter((id) => all.includes(id));
  if (def.id === 'argued') return [n(event, 'id'), n(event, 'partnerId')].filter((id) => all.includes(id));
  const target = def.id === 'made_masterwork' || def.id === 'made_fine_item' || def.id === 'masterwork_lost' || def.id === 'forged_the_star' ? n(event, 'crafterId')
    : def.id === 'first_vein' ? n(event, 'finderId')
      // 12 § Studies: the dwarf whose trial finished the study.
      : def.id === 'worked_out_craft' ? n(event, 'dwarfId')
      // 10 § Inspiration: the inspired dwarf.
      : def.id === 'made_artifact' ? n(event, 'makerId')
      : def.id === 'inspiration_faded' || def.id === 'told_no' ? n(event, 'dwarfId')
      : def.id === 'first_fossil' || def.id === 'bitten_by_blade' ? n(event, 'dwarfId')
      : def.id === 'set_a_fire' ? n(event, 'dwarfId')
      : def.id === 'harvest_in' ? n(event, 'farmerId')
        : def.id === 'killed_hostile' || def.id === 'killed_one_of_ours' || def.id === 'put_to_rest' ? n(event, 'killerId')
        : def.id === 'shot_one_of_ours' ? n(event, 'attackerId')
          : def.id === 'thief_escaped_with_my_things' ? (ctx.world.entities.get(n(event, 'itemId'), C.Item)?.ownerId ?? n(event, 'ownerId')) : n(event, 'id');
  return all.includes(target) ? [target] : [];
}

type Tie = 'friends' | 'spouse' | 'both';

/** Those with a friend or a spouse among `to`. */
function tiedTo(to: readonly EntityId[], how: Tie, ctx: TickContext, all: readonly EntityId[]): EntityId[] {
  return all.filter((id) => {
    const ties = ctx.world.entities.get(id, C.Relationships);
    return (how !== 'spouse' && ties?.friends.some((f) => to.includes(f)) === true) || (how !== 'friends' && (ties?.spouse ?? 0) !== 0 && to.includes(ties?.spouse ?? 0));
  });
}

/** 27: whom a raid of the hall's own touches, of those who are at home now. */
function partyHearers(def: ThoughtDef, event: GameEvent, ctx: TickContext, all: readonly EntityId[]): EntityId[] {
  const ids = (key: string): readonly EntityId[] => (event[key] as readonly EntityId[] | undefined) ?? [];
  const home = ids('home');
  const tied = (to: readonly EntityId[], how: Tie): EntityId[] => tiedTo(to, how, ctx, all);
  switch (def.id) {
    case 'counted_them_home': return all.filter((id) => !home.includes(id));
    case 'one_short_at_the_gate': return tied(ids('dead'), 'friends').filter((id) => !home.includes(id));
    case 'one_short_on_the_road': return tied(ids('dead'), 'friends').filter((id) => home.includes(id));
    // No outing for those who carried one of their own home, or left one there.
    case 'saw_another_valley': return ids('dead').length > 0 ? [] : all.filter((id) => home.includes(id));
    case 'cold_side_of_the_bed': return tied(ids('dwarves'), 'spouse');
    case 'empty_chair': return tied(ids('dwarves'), 'friends');
    case 'they_are_late': return tied(ids('dwarves'), 'both');
    default: return all.filter((id) => home.includes(id));
  }
}

/** How far a dwarf sees a death or a wisp, in tiles on its level, with line of sight. */
export const SIGHT_TILES = 8;

/** The dwarf stands within `tiles` of `to` on its level, with line of sight. */
export function sees(ctx: TickContext, dwarf: EntityId, to: number, tiles: number): boolean {
  const witness = ctx.world.entities.get(dwarf, C.Position);
  const map = ctx.world.map;
  const from = witness === undefined ? -1 : map.index(witness.x, witness.y, witness.z);
  return from >= 0 && to >= 0 && map.zOf(from) === map.zOf(to)
    && Math.max(Math.abs(map.xOf(from) - map.xOf(to)), Math.abs(map.yOf(from) - map.yOf(to))) <= tiles
    && ctx.readers.pathing.lineOfSight(from, to);
}

/** A row's fixed condition has an existing event but may need world facts not present in the event. */
export function worldPredicate(def: ThoughtDef, event: GameEvent, ctx: TickContext, dwarf: EntityId): boolean {
  if (def.id === 'harvest_in') return true;
  if (def.id === 'shot_one_of_ours') return wentAstray(ctx.world.entities, event) && ctx.world.entities.has(n(event, 'defenderId'), C.Brain);
  // 03-content/materials.md § Cloth and fiber: who wears qiviut has the one thought in place of the other.
  if (def.id === 'bitter_cold' || def.id === 'warm_in_qiviut') return wearsQiviut(ctx, dwarf) === (def.id === 'warm_in_qiviut');
  if (def.id === 'kept_awake_by_crickets') return singingCageNear(ctx, dwarf);
  if (def.id === 'rats_in_the_larder') return ctx.readers.has('08') && (ctx.readers.of<Partial<AnimalsReader>>('08').verminCount?.() ?? 0) >= LARDER_RATS;
  // `15` § Thoughts: a piece forged of star steel, not the bars smelted from the meteorite.
  if (def.id === 'forged_the_star') {
    if (!ctx.readers.has('13')) return false;
    const item = ctx.readers.of<ItemsReader>('13').get(n(event, 'itemId'));
    if (item === undefined) return false;
    return ctx.registry.table('materials').byIndex(item.material)?.id === STAR_STEEL
      && ctx.registry.table('items').byIndex(item.type)?.id !== 'bar';
  }
  if (def.id === 'saw_death' || def.id === 'saw_wisp') {
    const subject = ctx.world.entities.get(n(event, 'id'), C.Position);
    const to = n(event, 'tile') || (subject === undefined ? -1 : ctx.world.map.index(subject.x, subject.y, subject.z));
    return sees(ctx, dwarf, to, SIGHT_TILES);
  }
  if (def.id === 'new_hearth_hall_tier') {
    const buildings = ctx.readers.of<BuildingsReader>('14');
    return buildings.zone(n(event, 'zoneId'))?.type === 'hearth_hall' || buildings.hearthHallZone() === n(event, 'zoneId');
  }
  if (def.id === 'thane_hall_grand' || def.id === 'thane_hall_bare') return false;
  if (def.id === 'child_died') {
    const creature = ctx.world.entities.get(n(event, 'id'), C.Creature);
    return event['child'] === true || (typeof event['ageTicks'] === 'number' && event['ageTicks'] < ADULT_AGE_YEARS * TICKS_PER_YEAR) ||
      (creature !== undefined && creature.ageTicks < ADULT_AGE_YEARS * TICKS_PER_YEAR);
  }
  return true;
}

/** The warmest cloth (`15` § Thoughts, `warm_in_qiviut`). */
const QIVIUT_CLOTH = 'qiviut_cloth';

function wearsQiviut(ctx: TickContext, dwarf: EntityId): boolean {
  const worn = ctx.world.entities.get(dwarf, C.Equipment)?.clothing;
  const materials = ctx.registry.table('materials');
  return worn !== undefined && [worn.over, worn.body, worn.legs, worn.feet].some((id) => {
    const item = id === 0 ? undefined : ctx.world.entities.get(id, C.Item);
    return item !== undefined && materials.byIndex(item.material)?.id === QIVIUT_CLOTH;
  });
}

/** `15` § Thoughts: a built cage within `CRICKET_RADIUS` of the sleeper, on its level, whose creature sings in one (08 § Habits, `tells caged`). */
function singingCageNear(ctx: TickContext, dwarf: EntityId): boolean {
  if (!ctx.readers.has('08') || !ctx.readers.has('14')) return false;
  const animals = ctx.readers.of<Partial<AnimalsReader>>('08');
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const map = ctx.world.map;
  const at = ctx.world.entities.get(dwarf, C.Position);
  return at !== undefined && buildings.byTag('cage').some((id) => {
    const cage = buildings.get(id);
    const singer = ctx.world.entities.get(Number(cage?.settings['occupantId'] ?? 0) as EntityId, C.Creature);
    if (cage?.state !== 'built' || singer === undefined || animals.habit?.(singer.species)?.params.tells?.includes('caged') !== true) return false;
    return map.zOf(cage.origin) === at.z && Math.max(Math.abs(map.xOf(cage.origin) - at.x), Math.abs(map.yOf(cage.origin) - at.y)) <= CRICKET_RADIUS;
  });
}
