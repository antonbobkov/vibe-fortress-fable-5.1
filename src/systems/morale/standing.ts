/** `15` § Standing thoughts; condition values come from the authored thought table. */
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { ANCESTORS_MIN_TIER } from '@systems/buildings/constants';
import type { CombatReader } from '@systems/combat';
import type { DwarvesReader } from '@systems/dwarves';
import { CRITICAL, type NeedName } from '@systems/dwarves/needs';
import type { ItemsReader } from '@systems/items';
import { borneArtEffects } from '@systems/items/item-effects';
import { baseValue, tierValue, type ThoughtDef } from './thoughts';

/**
 * `15` § Mood: the survival needs, whose standing thoughts count twice. T-766: `lonely` counts once,
 * as a thought: company is the dwarves' own errand, so a busy fortress with nowhere to talk is
 * gloomier, not miserable.
 */
export const NEED_PRESSURE_THOUGHTS: ReadonlySet<string> = new Set(['hungry', 'thirsty', 'tired']);

/**
 * T-767: how far past its want threshold a survival need must be before its pressure lowers the
 * needs-met floor (15 § Mood): halfway to its critical threshold (10 § Needs). Below that it is the
 * ordinary daily cycle (an evening's tiredness, thirst on the way to a drink) and the floor holds
 * at 20.
 */
export const FLOOR_MARGIN_SHARE = 0.5;

/** The standing need thoughts, in the order they are listed. */
const NEED_THOUGHTS = ['hungry', 'thirsty', 'tired', 'lonely', 'uncomfortable', 'restless', 'bored'] as const;

/** A standing need thought's terms: −(need − threshold) / divisor, at most `limit`. */
export interface NeedTerm { readonly need: NeedName; readonly threshold: number; readonly divisor: number; readonly limit: number }

const NEED_FORMULA = /^[−-]\((\w+) [−-] (\d+)\) \/ (\d+), min [−-](\d+)$/;
const NEED_NAMES: readonly string[] = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'];
const needTerms = new WeakMap<ThoughtDef, NeedTerm | null>();

/**
 * T-1416: a standing need thought's terms, read from its row's value in the thought table
 * (`personality-and-thoughts.md` § Standing needs: "−(hunger − 50) / 5, min −10"), so the content
 * row is the one number a tuner changes. Null for a row that is not of that shape.
 */
export function needTermOf(def: ThoughtDef): NeedTerm | null {
  const known = needTerms.get(def);
  if (known !== undefined) return known;
  const formula = typeof def.value === 'number' ? '' : def.value.formula;
  const m = NEED_FORMULA.exec(formula.trim());
  const term = m === null || !NEED_NAMES.includes(m[1] as string) ? null
    : { need: m[1] as NeedName, threshold: Number(m[2]), divisor: Number(m[3]), limit: Number(m[4]) };
  needTerms.set(def, term);
  return term;
}

/** `in_pain`'s terms: from `pain ≥ threshold`, −pain / divisor, at most `limit`. */
export interface PainTerm { readonly threshold: number; readonly divisor: number; readonly limit: number }

const PAIN_FORMULA = /^[−-]\(pain \/ (\d+)\), min [−-](\d+)$/;
const PAIN_TRIGGER = /^pain ≥ (\d+)$/;
const painTerms = new WeakMap<ThoughtDef, PainTerm | null>();

/**
 * T-1422: `in_pain`'s terms, read from its row (`personality-and-thoughts.md` § Standing conditions:
 * "−(pain / 10), min −8", trigger "pain ≥ 20"). Null for a row not of that shape.
 */
export function painTermOf(def: ThoughtDef): PainTerm | null {
  const known = painTerms.get(def);
  if (known !== undefined) return known;
  const v = typeof def.value === 'number' ? null : PAIN_FORMULA.exec(def.value.formula.trim());
  const t = PAIN_TRIGGER.exec((def.trigger.condition ?? '').trim());
  const term = v === null || t === null ? null : { threshold: Number(t[1]), divisor: Number(v[1]), limit: Number(v[2]) };
  painTerms.set(def, term);
  return term;
}

const AFTER_DAYS = /after the first (\d+) days/;

/** T-1422: the days from the start before `no_bedroom` is felt, read from its trigger ("after the first 14 days"); 0 for none. */
export function graceDaysOf(def: ThoughtDef): number {
  const m = AFTER_DAYS.exec(def.trigger.condition ?? '');
  return m === null ? 0 : Number(m[1]);
}

/** A Thane's hall thought's rule: the Thane's bedroom tier at least, or at most, `tier`. */
export interface TierRule { readonly atLeast: boolean; readonly tier: number }

const TIER_TRIGGER = /^bedroom tier ([≥≤]) (\w+)$/;

/**
 * T-1422: `thane_hall_grand`'s and `thane_hall_bare`'s rule, read from the row's trigger ("bedroom
 * tier ≥ grand", "≤ modest") with the tier's index from the room tiers' ids. Null for no such row.
 */
export function tierRuleOf(def: ThoughtDef, tierIds: readonly string[]): TierRule | null {
  const m = TIER_TRIGGER.exec((def.trigger.target ?? def.trigger.condition ?? '').trim());
  const tier = m === null ? -1 : tierIds.indexOf(m[2] as string);
  return m === null || tier < 0 ? null : { atLeast: m[1] === '≥', tier };
}

/** A standing thought; `withinMargin` marks need pressure that leaves the needs-met floor at 20 (T-767). */
export interface StandingThought { readonly id: string; readonly value: number; readonly withinMargin?: true; /** What fills the text's word (`bears_artifact`'s artifact). */ readonly detail?: string }

const tierIdsOf = new WeakMap<object, readonly string[]>();

/** The room tiers' ids by tier index (`roomTiers`: bare 0 … royal 5). */
function roomTierIds(ctx: TickContext): readonly string[] {
  const table = ctx.registry.table<{ id: string; tier: number }>('roomTiers');
  const known = tierIdsOf.get(table);
  if (known !== undefined) return known;
  const ids: string[] = [];
  for (const id of table.ids()) { const row = table.byId(id); if (row !== undefined) ids[row.tier] = row.id; }
  tierIdsOf.set(table, ids);
  return ids;
}

export function standingThoughts(id: EntityId, ctx: TickContext, floorSleepers: ReadonlySet<EntityId>, defs: ReadonlyMap<string, ThoughtDef>): StandingThought[] {
  const entities = ctx.world.entities;
  const dwarves = ctx.readers.of<DwarvesReader>('10');
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const items = ctx.readers.of<ItemsReader>('13');
  const result: StandingThought[] = [];
  const add = (name: string, value: number, withinMargin = false): void => { if (defs.has(name) && value !== 0) result.push(withinMargin ? { id: name, value, withinMargin } : { id: name, value }); };
  const needs = entities.get(id, C.Needs);
  // A soldier on duty (a squad in training or active, or any squad under an alert) has something to do: no `restless`.
  const onDuty = ctx.readers.has('16') && ctx.readers.of<CombatReader>('16').onDuty(id);
  if (needs !== undefined) for (const name of NEED_THOUGHTS) {
    if (name === 'restless' && onDuty) continue;
    const def = defs.get(name);
    const term = def === undefined ? null : needTermOf(def);
    if (term === null) continue;
    const { need, threshold, divisor, limit } = term;
    if (needs[need] < threshold) continue;
    const critical = CRITICAL[need];
    add(name, -Math.min(limit, (needs[need] - threshold) / divisor), critical !== undefined && needs[need] < threshold + (critical - threshold) * FLOOR_MARGIN_SHARE);
  }
  // T-1422: each condition's value and bounds are its row's (personality-and-thoughts.md § Standing conditions).
  const noBedroom = defs.get('no_bedroom');
  if (noBedroom !== undefined && ctx.tick >= graceDaysOf(noBedroom) * TICKS_PER_DAY && buildings.bedroomOf(id) === 0) add('no_bedroom', baseValue(noBedroom));
  const unclothed = defs.get('unclothed');
  if (unclothed !== undefined && dwarves.isUnclothed(id)) add('unclothed', baseValue(unclothed));
  // T-572: the row is 0 (no thought): the floor's thought is `slept_on_floor`, as a pallet's and a bed's are.
  if (floorSleepers.has(id)) { const def = defs.get('slept_on_floor_last_night'); if (def !== undefined) add('slept_on_floor_last_night', baseValue(def)); }
  const body = entities.get(id, C.Body);
  const painDef = defs.get('in_pain');
  const pain = painDef === undefined ? null : painTermOf(painDef);
  if (body !== undefined && pain !== null && body.pain >= pain.threshold) add('in_pain', -Math.min(pain.limit, body.pain / pain.divisor));
  const bedridden = defs.get('bedridden');
  // T-1827: said in the bed, not by one who still lies in the reeds where it fell.
  const bedId = bedridden === undefined ? 0 : (entities.get(id, C.Patient)?.bedId ?? 0);
  if (bedridden !== undefined && bedId !== 0 && buildings.get(bedId)?.footprint.includes(ctx.world.services.movement?.tileOf(id) ?? -1) === true) add('bedridden', baseValue(bedridden));
  const thane = dwarves.holder('thane');
  if (thane !== 0) {
    const bedroom = buildings.bedroomOf(thane);
    const tier = bedroom === 0 ? 0 : (buildings.room(bedroom)?.tier ?? 0);
    const tierIds = roomTierIds(ctx);
    for (const name of ['thane_hall_grand', 'thane_hall_bare'] as const) {
      const def = defs.get(name);
      const rule = def === undefined ? null : tierRuleOf(def, tierIds);
      if (def !== undefined && rule !== null && (rule.atLeast ? tier >= rule.tier : tier <= rule.tier)) add(name, baseValue(def));
    }
  }
  // 15 § Grief and burial, Ancestors: the row's values from the lowest tier whose tomb has them.
  const ancestors = defs.get('ancestors_near');
  const near = ancestors === undefined ? null : buildings.ancestorTier?.() ?? null;
  if (ancestors !== undefined && near !== null) add('ancestors_near', tierValue(ancestors, near - ANCESTORS_MIN_TIER));
  // 16 § Bearing an artifact: the first it bears that it does not mind to (a `bearer_thought` is that one's own).
  const bears = defs.get('bears_artifact');
  if (bears !== undefined && ctx.readers.has('16')) {
    const glad = ctx.readers.of<CombatReader>('16').borneBy(id).find((item) => !items.artifactEffects(item).some((e) => e.kind === 'bearer_thought'));
    if (glad !== undefined) result.push({ id: 'bears_artifact', value: baseValue(bears), detail: entities.get(glad, C.Item)?.name ?? '' });
  }
  // 10 § The lingering: a point for each of the dead who has not left, down to the row's floor.
  const lingering = dwarves.lingerers().length;
  const linger = lingering === 0 ? undefined : defs.get('the_dead_linger');
  if (linger !== undefined) {
    const each = baseValue(linger);
    const floor = typeof linger.value === 'number' ? each : Number(/min −(\d+)/u.exec(linger.value.formula)?.[1] ?? Infinity);
    add('the_dead_linger', Math.max(-floor, each * lingering));
  }
  if (items.unburiedDead(ctx.tick)) add('unburied_dead', baseValue(defs.get('unburied_dead') as ThoughtDef));
  const position = entities.get(id, C.Position);
  if (position !== undefined && items.isMiasma(ctx.world.map.index(position.x, position.y, position.z))) add('in_miasma', baseValue(defs.get('in_miasma') as ThoughtDef));
  // 25 § Enchantments in combat, `bearer_thought`: an artifact its bearer does not like to carry; two weigh as one.
  const borne = new Set<string>();
  for (const e of borneArtEffects(entities, ctx.registry, id)) if (e.kind === 'bearer_thought') for (const t of e.thoughts ?? []) borne.add(t);
  for (const name of borne) { const def = defs.get(name); if (def !== undefined) add(name, baseValue(def)); }
  return result;
}
