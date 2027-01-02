/**
 * The Units panel's All tab (T-678, `ui-screens/panels.md` § Units): every creature the map draws,
 * dwarves, tame and wild animals, visitors and hostiles, one row each with one fact. A stealthed
 * hostile no dwarf has spotted is not listed, as the map does not draw it ({@link creatureShown});
 * the dead are not creatures any more.
 */

import { glyphOfCreature } from '@core/species-flags';
import { C, ItemFlag, type BreachPlan } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { TileFlag } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { HealthReader } from '@systems/health';
import type { ItemsReader } from '@systems/items';
import type { ThreatsReader } from '@systems/threats';
import { creatureName, hasOwnName } from '../creature-name';
import type { Strings } from '../strings';
import type { PanelContext } from './context';
import { creatureShown } from './look';
import { isDown, unitsActivity } from './units';

/** The kinds of creature, in the All tab's order (the owner's: dwarves, tame, wild, visitors, hostiles), then what sits in our cages, then the rest. */
export const CREATURE_KINDS = ['dwarf', 'tame', 'wild', 'visitor', 'hostile', 'caged', 'other'] as const;
export type CreatureKind = (typeof CREATURE_KINDS)[number];

export interface CreatureRow {
  readonly id: EntityId;
  readonly kind: CreatureKind;
  /** The name the row shows: a creature's own name, its species' for one without ("cow"), or both for a named animal ("dog Bramble"). */
  readonly name: string;
}

interface SpeciesRow {
  readonly id: string;
  readonly name: string;
  readonly glyph?: string;
}

/**
 * What a creature is to the fortress: a dwarf of the fortress, a hostile (a raider, a cavern
 * monster, a turned shade), a visitor (a caravan's merchants, guards and pack animals, `trader:*`),
 * a tame or wild animal, or anything else (a summons).
 */
export function creatureKind(readers: ReaderSet, id: EntityId, dwarves: ReadonlySet<EntityId>): CreatureKind {
  if (dwarves.has(id)) return 'dwarf';
  const e = readers.entities;
  if (e.has(id, C.Hostile)) return 'hostile';
  if ((e.get(id, C.Creature)?.faction ?? '').startsWith('trader:')) return 'visitor';
  if (e.has(id, C.Tame)) return 'tame';
  if (e.has(id, C.Wild)) return 'wild';
  return 'other';
}

function dwarfSet(readers: ReaderSet): Set<EntityId> {
  return new Set(readers.has('10') ? readers.of<{ list(): EntityId[] }>('10').list() : []);
}

/**
 * Every creature the map draws and whoever sits in a cage of the fortress, by kind, then name, then id. One pass over the creatures with a
 * place; the facts are left to the rows drawn.
 */
export function allCreatures(readers: ReaderSet, registry: Registry): CreatureRow[] {
  const dwarves = dwarfSet(readers);
  const species = registry.table<SpeciesRow>('creatures');
  const out: CreatureRow[] = [];
  for (const id of readers.entities.with(C.Creature, C.Position)) {
    if (!creatureShown(readers, id)) continue;
    const kind = creatureKind(readers, id, dwarves);
    const c = readers.entities.get(id, C.Creature);
    const def = species.byIndex(c?.species ?? -1);
    const animal = kind === 'tame' || kind === 'wild';
    const name = !hasOwnName(registry, c) || !animal || def === undefined ? creatureName(registry, c) : `${def.name} ${c?.name ?? ''}`;
    out.push({ id, kind, name });
  }
  for (const { id } of cagedCreatures(readers)) if (!dwarves.has(id)) out.push({ id, kind: 'caged', name: creatureName(registry, readers.entities.get(id, C.Creature)) });
  const order = (k: CreatureKind): number => CREATURE_KINDS.indexOf(k);
  return out.sort((a, b) => order(a.kind) - order(b.kind) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) || a.id - b.id);
}

/** Who sits in the fortress's cages (19 § Cage traps, 08 § Cages), with the tile of the cage; not what a caravan brings, nor one on ground nobody has seen. */
export function cagedCreatures(readers: ReaderSet): { readonly id: EntityId; readonly tile: TileIndex }[] {
  if (!readers.has('13')) return [];
  const items = readers.of<ItemsReader>('13');
  const out: { id: EntityId; tile: TileIndex }[] = [];
  for (const id of readers.entities.with(C.Creature)) {
    const cage = readers.entities.get(id, C.Creature)?.cagedIn ?? 0;
    const item = cage === 0 ? undefined : items.get(cage);
    if (item === undefined || (item.flags & ItemFlag.Merchant) !== 0) continue;
    const tile = items.tileOf(cage);
    if (tile >= 0 && (readers.map.flagsAt(tile) & TileFlag.Discovered) !== 0) out.push({ id, tile });
  }
  return out;
}

/** Where a creature is: its tile, or its cage's; -1 for neither. */
export function placeOf(readers: ReaderSet, id: EntityId): TileIndex {
  const p = readers.entities.get(id, C.Position);
  if (p !== undefined) return readers.map.index(p.x, p.y, p.z);
  const cage = readers.entities.get(id, C.Creature)?.cagedIn ?? 0;
  return cage === 0 || !readers.has('13') ? -1 : readers.of<ItemsReader>('13').tileOf(cage);
}

/** How many creatures of each kind a list holds. */
export function kindCounts(rows: readonly CreatureRow[]): Map<CreatureKind, number> {
  const out = new Map<CreatureKind, number>();
  for (const r of rows) out.set(r.kind, (out.get(r.kind) ?? 0) + 1);
  return out;
}

/** The species glyph the map draws for a creature. */
export function creatureGlyph(readers: ReaderSet, registry: Registry, id: EntityId): string {
  return glyphOfCreature(registry, readers.entities.get(id, C.Creature));
}

/** A creature's state in words: "grazing", "attacking"; the raw state, spaced, when it has no words. */
export function stateWords(strings: Strings, state: string): string {
  const key = `ui.units.state.${state}`;
  return strings.has(key) ? strings.get(key) : state.replace(/_/g, ' ');
}

/** The party states a raider's own `behaviorState` only echoes: set at its arrival and after a fight, not as its party moves on. */
const PARTY_STATES: readonly string[] = ['approach', 'engage', 'loiter', 'retreat'];

/**
 * A hostile's state in words (18 § Siege breakers, § Party AI): a breaker at its work says the work
 * ("picking a lock", "ramming a door", "digging a tunnel"; `ui.units.work.<role>`), and any other
 * hostile at a door it breaks "breaking a door"; one fleeing says so; one with no state of its own
 * (neither attacking nor fleeing) says its party's, as the Threats panel has it ("waiting" while the
 * party loiters); a restless dead with no quarry waits; any other its own. '' when it has none.
 */
export function hostileStateWords(readers: ReaderSet, strings: Strings, id: EntityId): string {
  const h = readers.entities.get(id, C.Hostile);
  if (h === undefined) return '';
  const party = h.partyId !== 0 && readers.has('18') ? readers.of<ThreatsReader>('18').party(h.partyId) : undefined;
  if (h.behaviorState !== 'flee') {
    const plan = party?.breach?.[h.role];
    const key = `ui.units.work.${h.role}`;
    if (plan !== undefined && atWork(readers, id, plan) && strings.has(key)) return strings.get(key);
    // T-825: a driver while its rockgnaw gnaws.
    if (h.role === 'driver' && party?.breach?.['rockgnaw']?.working === true) return strings.get('ui.units.work.driver');
    // T-826: the powder crew's packer at its charge.
    const powder = party?.breach?.['powder'];
    if (powder?.working === true && powder.packerId === id) return strings.get('ui.units.work.powder');
    if (h.breakingDoorId !== 0) return strings.get('ui.units.work.door');
  }
  // 18 § What a grave wants back: while nobody strikes it, it is after its own and nobody.
  if (h.quiet === true && h.behaviorState === 'attack') return stateWords(strings, 'seek_own');
  // 18 § Party composition: a restless dead with no quarry goes nowhere; it stands and waits.
  if (h.rose !== undefined && h.behaviorState === 'approach') return stateWords(strings, 'loiter');
  const state = party !== undefined && PARTY_STATES.includes(h.behaviorState) ? party.state : h.behaviorState;
  return state === '' ? '' : stateWords(strings, state);
}

/**
 * Whether a breaker works its role's plan now: the plan worked on its last think, and the breaker
 * stands at the work: a digger on the tile it digs from, any other beside its face (a hatch's
 * picklock under it too). A ram's partner or a second sapper waiting its turn is not at work.
 */
function atWork(readers: ReaderSet, id: EntityId, plan: BreachPlan): boolean {
  if (!plan.working || plan.dropped === true) return false;
  const p = readers.entities.get(id, C.Position);
  if (p === undefined) return false;
  if (plan.route !== undefined) return plan.route[(plan.step ?? 1) - 1] === readers.map.index(p.x, p.y, p.z);
  if (plan.tile < 0) return false;
  const f = readers.map.unpack(plan.tile);
  const near = Math.max(Math.abs(p.x - f.x), Math.abs(p.y - f.y));
  return (p.z === f.z && near <= 1) || (plan.kind === 'hatch' && near === 0 && Math.abs(p.z - f.z) === 1);
}

export function isWounded(readers: ReaderSet, id: EntityId): boolean {
  return readers.has('17') && readers.of<HealthReader>('17').isWounded(id);
}

/**
 * The one fact of a row (`panels.md` § Units): a dwarf's activity as the Dwarves tab gives it;
 * "Tame" or "Pet"; "Wild, grazing"; "Merchant" or "Caravan"; "Hostile, attacking"; "Summoned";
 * ", unconscious" in place of the state, or after the fact, for a creature that is down ("Wild,
 * unconscious", "Pet, unconscious"); then "· hurt" for a wounded creature.
 */
export function creatureFact(ctx: PanelContext, row: CreatureRow): string {
  const { readers, strings } = ctx;
  const e = readers.entities;
  const id = row.id;
  let fact = '';
  if (row.kind === 'dwarf') fact = unitsActivity(ctx, id);
  else if (row.kind === 'tame') fact = strings.get((e.get(id, C.Tame)?.petOf ?? 0) !== 0 ? 'ui.units.fact.pet' : 'ui.units.fact.tame');
  else if (row.kind === 'visitor') fact = strings.get(e.has(id, C.Merchant) ? 'ui.units.fact.merchant' : 'ui.units.fact.caravan');
  else if (row.kind === 'wild' || row.kind === 'hostile') {
    const state = row.kind === 'wild' ? stateWords(strings, e.get(id, C.Wild)?.state ?? '') : hostileStateWords(readers, strings, id);
    fact = state === ''
      ? strings.get(`ui.units.fact.${row.kind}`)
      : strings.get(`ui.units.fact.${row.kind}_state`, { state });
  } else if (row.kind === 'caged') fact = strings.get('ui.units.fact.caged');
  else if (e.has(id, C.Summoned)) fact = strings.get('ui.units.fact.summoned');
  else if (e.has(id, C.Lingering)) fact = strings.get('ui.units.fact.lingering');
  // A creature that is down says so, over the state it was in when it fell ("Wild, unconscious").
  if (row.kind !== 'dwarf' && isDown(ctx, id)) {
    const kind = row.kind === 'wild' || row.kind === 'hostile' ? strings.get(`ui.units.fact.${row.kind}`) : fact;
    fact = kind === '' ? strings.get('ui.units.down') : strings.get('ui.units.fact.down', { fact: kind });
  }
  if (!isWounded(readers, id)) return fact;
  return fact === '' ? strings.get('ui.units.fact.hurt_only') : strings.get('ui.units.fact.hurt', { fact });
}
