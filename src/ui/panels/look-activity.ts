/**
 * The activity line of a creature's view (`ui-screens/fortress-screen.md` § Inspection panel): for
 * any creature in a cage or unconscious, that ("Caged", "Unconscious on the stairs"), over whatever
 * it was doing; a dwarf's activity as 10 gives it; for any other creature, what its behaviour is: a wild or hostile
 * creature's state ("Grazing", "Asleep", "Hunting"; a raider's work or its party's state, "Picking a
 * lock", "Waiting"), a tame animal's place ("Following Ketil
 * Ironvein", "Keeping to Pasture #1", "Curled up in the pets' heap"). Never empty.
 *
 * {@link creatureActivitySpans} names more, over those words, in Look's own line: a fighter the foe
 * it holds ("Fighting a goblin warrior", "Attacking Hallveig Hollowcrown", "Shooting at Vera Deepmark",
 * "Casting at …"), a dwarf running from a hostile that hostile ("Fleeing from a goblin hexer"), each
 * foe a link to its view; and a dwarf in a sulk the sulk ("Sulking: taking the day off", "Weeping at
 * the hearth"; `render/scene/sulk.ts`).
 */

import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId } from '@core/types';
import { CONDITION_MAX } from '@systems/animals';
import { weaponOf } from '@systems/combat';
import { FIGHTING_ACTIVITY, FLEEING_ACTIVITY, HIDING_ACTIVITY, type DwarvesReader } from '@systems/dwarves';
import type { JobsReader } from '@systems/jobs';
import type { MagicReader } from '@systems/magic';
import { sulkOf } from '@render/scene/sulk';
import { creatureWords } from '../announcements';
import { capitalize, zoneName } from '../messages';
import type { Strings } from '../strings';
import { type Span, stringSpans } from './look-links';
import { activityLabel, isDown } from './units';
import { hostileStateWords, stateWords } from './units-all';
import { guestOf } from './units-guest';
import { travellerOf } from './units-traveller';

interface ActivityContext {
  readonly readers: ReaderSet;
  readonly registry: Registry;
  readonly strings: Strings;
}

/** Whether the creature is walking a path now. */
function walking(readers: ReaderSet, id: EntityId): boolean {
  return (readers.entities.get(id, C.Motion)?.pathId ?? 0) !== 0;
}

/** A creature's behaviour in words, when 10 gives it no activity. */
function behaviour(ctx: ActivityContext, id: EntityId): string {
  const { readers, strings } = ctx;
  const e = readers.entities;
  const wild = e.get(id, C.Wild)?.state;
  // A hostile's words: a breaker's work, else its own state or its party's (`hostileStateWords`).
  const state = wild !== undefined ? stateWords(strings, wild) : e.has(id, C.Hostile) ? hostileStateWords(readers, strings, id) : '';
  if (state !== '') return capitalize(state);
  const tame = e.get(id, C.Tame);
  if (tame !== undefined) {
    if (tame.curled === true) return strings.get('ui.look.creature.curled');
    if (tame.condition >= CONDITION_MAX) return strings.get('ui.look.creature.starving');
    if (tame.slaughter) return strings.get('ui.look.creature.slaughter');
    const followed = tame.assignedTo !== 0 && e.alive(tame.assignedTo) ? e.get(tame.assignedTo, C.Creature)?.name : undefined;
    if (followed !== undefined && followed !== '') return strings.get('ui.look.creature.following', { name: followed });
    const pasture = tame.pastureId !== 0 ? zoneName({ readers, strings }, tame.pastureId) : '';
    if (pasture !== '') return strings.get('ui.look.creature.pasture', { pasture });
  }
  const guest = guestOf(readers);
  if (guest?.ids.includes(id) === true) return strings.get(`ui.look.creature.guest.${guest.phase === 'guest' ? guest.kind : guest.phase}`);
  const traveller = travellerOf(readers);
  if (traveller?.id === id) return strings.get(`ui.look.creature.traveller.${traveller.phase}`);
  return strings.get(walking(readers, id) ? 'ui.look.creature.wandering' : 'ui.look.creature.standing');
}

/** The words after `Activity:` in a creature's view; never empty. */
export function creatureActivity(ctx: ActivityContext, id: EntityId): string {
  const words = activityLabel(ctx, id);
  return words !== '' ? words : behaviour(ctx, id);
}

/** What Look asks of 16: whom a creature holds as its target. */
interface CombatLike {
  targetOf(id: EntityId): EntityId;
  /** The ally for whom a shooter holds its shot now; 0 when none. */
  shotHeldFor(id: EntityId): EntityId;
  /** The same for a hunter and its quarry (09 § Hunting). */
  onHuntLine(hunterId: EntityId, quarryId: EntityId): EntityId;
}

/** A creature the map shows (a stealthed hostile not yet spotted is not), alive and somewhere. */
function seen(readers: ReaderSet, id: EntityId): boolean {
  if (id === 0 || !readers.entities.alive(id) || !readers.entities.has(id, C.Position)) return false;
  const h = readers.entities.get(id, C.Hostile);
  return h === undefined || !h.stealthed || h.spotted;
}

/** A foe by its own name, else its species' with an article ("a goblin warrior"), a link to its view. */
function foeSpan(ctx: ActivityContext, id: EntityId): Span[] {
  const c = ctx.readers.entities.get(id, C.Creature);
  return [{ text: creatureWords(ctx.strings, ctx.registry, c?.name, c?.species), target: { kind: 'creature', id } }];
}

/** Whether two creatures stand on neighbouring tiles of one level. */
function beside(readers: ReaderSet, a: EntityId, b: EntityId): boolean {
  const p = readers.entities.get(a, C.Position);
  const q = readers.entities.get(b, C.Position);
  return p !== undefined && q !== undefined && p.z === q.z && Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= 1;
}

/**
 * How a fighter strikes its foe from where it stands: a launcher's holder not beside it shoots, a
 * channel's holder casts; any other fights (a dwarf) or attacks (any other creature).
 */
function strikeKey(ctx: ActivityContext, id: EntityId, foe: EntityId, dwarf: boolean): string {
  const { readers, registry } = ctx;
  if (!beside(readers, id, foe)) {
    const w = weaponOf(readers.entities as never, registry, id);
    if (w?.weaponDef.launcher !== undefined) return 'ui.look.foe.shoot';
    if (w !== null && readers.has('25') && readers.of<MagicReader>('25').spellOf(w.item) !== undefined) return 'ui.look.foe.cast';
  }
  return dwarf ? 'ui.look.foe.fight' : 'ui.look.foe.attack';
}

/** A fighter's words with the foe it holds (16's target), or null when it holds none the map shows. */
function foeWords(ctx: ActivityContext, id: EntityId): Span[] | null {
  const { readers, strings } = ctx;
  const e = readers.entities;
  const dwarf = e.has(id, C.Brain);
  const raw = dwarf && readers.has('10') ? readers.of<DwarvesReader>('10').activityText(id) : '';
  // A dwarf running or hiding from a hostile: that hostile (10's remembered threat).
  if (raw === FLEEING_ACTIVITY || raw === HIDING_ACTIVITY) {
    const threat = readers.of<DwarvesReader>('10').avoidedThreat(id);
    return seen(readers, threat) ? stringSpans(strings, raw === HIDING_ACTIVITY ? 'ui.look.foe.hide' : 'ui.look.foe.flee', { foe: foeSpan(ctx, threat) }) : null;
  }
  if (!readers.has('16')) return null;
  // A dwarf fights while 10 says so or on duty with a target; any other creature while it does not flee.
  if (dwarf && raw !== FIGHTING_ACTIVITY && e.get(id, C.Soldier)?.onDuty !== true) return null;
  if (!dwarf && e.get(id, C.Hostile)?.behaviorState === 'flee') return null;
  const combat = readers.of<CombatLike>('16');
  const foe = combat.targetOf(id);
  if (!seen(readers, foe)) return null;
  const friend = combat.shotHeldFor(id);
  if (friend !== 0) return stringSpans(strings, 'ui.look.foe.held', { foe: foeSpan(ctx, foe), friend: foeSpan(ctx, friend) });
  return stringSpans(strings, strikeKey(ctx, id, foe, dwarf), { foe: foeSpan(ctx, foe) });
}

/** A hunter who holds its shot at its quarry (09 § Hunting, somebody on the line): at what, and who is in the way; null for any other. */
function huntHeldWords(ctx: ActivityContext, id: EntityId): Span[] | null {
  const { readers, strings } = ctx;
  if (!readers.has('11') || !readers.has('16')) return null;
  const jobs = readers.of<JobsReader>('11');
  const job = jobs.forWorker(id);
  if (job === undefined || job.data['huntStarted'] !== true || jobs.typeOf(job.id) !== 'hunt') return null;
  const quarry = job.target.ref;
  if (job.target.kind !== 'entity' || !seen(readers, quarry)) return null;
  const friend = readers.of<CombatLike>('16').onHuntLine(id, quarry);
  return friend === 0 ? null : stringSpans(strings, 'ui.look.foe.held', { foe: foeSpan(ctx, quarry), friend: foeSpan(ctx, friend) });
}

/**
 * Look's activity line, as spans (24 § Inspection): a creature caged or down as {@link creatureActivity}
 * says; a fighter with its foe, a fleeing dwarf with what it flees, each a link; a dwarf in a sulk the
 * sulk; else {@link creatureActivity}'s words.
 */
export function creatureActivitySpans(ctx: ActivityContext, id: EntityId): Span[] {
  const plain = (): Span[] => [{ text: creatureActivity(ctx, id) }];
  if ((ctx.readers.entities.get(id, C.Creature)?.cagedIn ?? 0) !== 0 || isDown(ctx, id)) return plain();
  const foe = foeWords(ctx, id);
  if (foe !== null) return foe;
  if (ctx.readers.entities.has(id, C.Brain)) {
    const hunt = huntHeldWords(ctx, id);
    if (hunt !== null) return hunt;
    const sulk = sulkOf(ctx.readers, ctx.registry, id);
    if (sulk !== null) return [{ text: ctx.strings.get(`ui.look.sulk.${sulk}`) }];
  }
  return plain();
}
