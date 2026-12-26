/**
 * What becomes of those a people keeps: `02-systems/27-sorties.md` § The taken. A dwarf in a camp's cage keeps his
 * entity and his `Away`, so his bed, his friends and his place in the count wait for him. He is bought back, freed by a
 * second raid, walks in one day, or is lost after a year.
 */

import { dayOfSeasonOf } from '@core/calendar';
import { C, type Body } from '@core/components';
import { SQUAD_MAX_SIZE, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { CrossingRow, PocketCaptive, PocketInput } from '@core/pocket';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { TickContext } from '@core/system';
import { BODY_SLOTS, type Civ, type EntityId, type Tick, type TileIndex } from '@core/types';
import type { World } from '@core/world';
import { equipStartingClothes } from '@systems/dwarves/clothing';
import { ADULT_AGE_YEARS } from '@systems/dwarves/constants';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { dwarfComponents } from '@systems/dwarves/rules/components';
import { LIKES_STREAM } from '@systems/dwarves/rules/likes';
import { makeDwarf } from '@systems/dwarves/rules/make-dwarf';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items/reader';
import { itemValue } from '@systems/items/value';
import { keepAs, stepOn } from './away';
import {
  CAPTIVE_DAYS, CAPTIVE_LEARNS, CAPTIVE_MENDS_DAYS, CAPTIVE_NEEDS, CAPTIVE_RANSOM_LEVEL, CAPTIVE_RANSOM_MAX, CAPTIVE_RANSOM_MIN, CAPTIVE_WALKS_AFTER, CAPTIVE_WALKS_PERMILLE, GUEST_NEEDS, RANSOM_ASK_DAYS, RANSOM_GOODS, RANSOM_PLACES, SETTLEMENT_HOLD_DAYS, SORTIE_DAYS_PER_COST, STRANGER_STAYS_PERMILLE,
} from './constants';
import type { GrudgeBook } from './grudge';
import type { HeldGood } from './holds';
import { foesAtTheEdge } from './rules';
import type { HeardPlace, HeldDwarf, Sortie } from './state';
import { SETTLEMENT } from './steading';

/** What the held ask of the system that owns them. */
export interface CaptivityHost {
  place(key: string): HeardPlace;
  /** Each of the held has his line in it. */
  readonly book: GrudgeBook;
  readonly rng: RngStream;
  /** A raid of ours that is not home yet went to where he is held then: what becomes of him is known when it is. */
  sought(id: EntityId): boolean;
  /** Where one from that place comes onto the map. */
  gateFrom(place: string, gate: TileIndex | undefined, ctx: TickContext): TileIndex;
  /** So many units of a good leave the stock, those nearest to a tile first. */
  spend(good: string, material: string, count: number, from: TileIndex, ctx: TickContext): void;
}

const bestLevel = (ctx: TickContext, id: EntityId): number => Math.max(0, ...(ctx.world.entities.get(id, C.Skills)?.level ?? []));

const worthOf = (registry: Registry, good: string, material: string): number =>
  itemValue(registry.table<{ id: string; value: number }>('materials').byId(material)?.value ?? 1, registry.table<{ id: string; mult: number }>('items').byId(good)?.mult ?? 0, 1, false, 1);

const stockOf = (ctx: TickContext, good: string, material: string): number =>
  ctx.readers.of<ItemsReader>('13').countAvailable({ type: ctx.registry.table('items').index(good), materialId: ctx.registry.table('materials').index(material) });

/** The wounds of a body that has had its time to heal are closed, and what stays of them stays (17 § Permanent injuries); before that they are bound. */
function mended(body: Body, days: number): Body {
  if (days < CAPTIVE_MENDS_DAYS) {
    return { ...body, conscious: true, parts: body.parts.map((p) => ({ ...p, wounds: p.wounds.map((w) => ({ ...w, bleed: 0, bandaged: true, cleaned: true })) })) };
  }
  const scarred = body.parts.some((p, k) => BODY_SLOTS[k] === 'head' && p.wounds.some((w) => w.severity !== 'light'));
  return {
    ...body, blood: body.maxBlood, pain: 0, conscious: true, diagnosed: false,
    parts: body.parts.map((p) => ({ ...p, hp: p.destroyed ? 0 : p.maxHp, wounds: [] })),
    permanent: scarred && !body.permanent.includes('scarred_head') ? [...body.permanent, 'scarred_head'] : body.permanent,
  };
}

/** What one of a party had in his hand when it went: the type of the item. */
function armOf(went: PocketInput | undefined, id: EntityId): string | undefined {
  const row = (of: EntityId): CrossingRow | undefined => went?.party.rows.find((r) => r.id === of);
  const held = (row(id)?.components['Equipment'] as { readonly weapon?: EntityId } | undefined)?.weapon ?? 0;
  return held === 0 ? undefined : (row(held)?.components['Item'] as { readonly type?: string } | undefined)?.type;
}

export class Captivity {
  /** Ascending by when they were taken. */
  private held: HeldDwarf[] = [];

  constructor(private readonly host: CaptivityHost) {}

  list(): readonly HeldDwarf[] { return this.held; }

  at(id: EntityId): HeldDwarf | undefined { return this.held.find((h) => h.id === id); }

  load(held: readonly HeldDwarf[]): void { this.held = held.map((h) => ({ ...h })); }

  /** The hall has been told that a people kept them: each as the fight left him, and out of his squad until he is home. */
  take(s: Sortie, taken: readonly { readonly id: EntityId; readonly row: CrossingRow }[], went: PocketInput | undefined, ctx: TickContext): void {
    const { entities } = ctx.world;
    const kept = taken.filter(({ id }) => entities.alive(id) && entities.has(id, C.Away));
    for (const { id, row } of kept) {
      keepAs(ctx, id, row);
      const squad = entities.with(C.Squad).find((q) => entities.get(q, C.Squad)?.members.includes(id));
      const members = squad === undefined ? undefined : entities.get(squad, C.Squad);
      if (squad !== undefined && members !== undefined) entities.add(squad, C.Squad, { ...members, members: members.members.filter((m) => m !== id) });
      const { kind } = this.host.place(s.order.place);
      const arm = armOf(went, id);
      this.held.push({
        id, place: s.order.place, sortieId: s.id, since: ctx.tick, ...(squad === undefined ? {} : { squad }), ...(s.gate === undefined ? {} : { gate: s.gate }), ...(arm === undefined ? {} : { arm }),
      });
      ctx.emit({
        type: 'CaptiveHeld', dwarfId: id, place: s.order.place, ransom: RANSOM_PLACES.includes(kind), ...(kind === SETTLEMENT ? { until: ctx.tick + SETTLEMENT_HOLD_DAYS * TICKS_PER_DAY } : {}),
      });
    }
    this.host.book.heldThere(s.order.place, kept.map(({ id }) => id), ctx);
  }

  /** Once a day. */
  day(ctx: TickContext): void {
    for (const h of [...this.held]) {
      if (this.host.sought(h.id)) continue;
      const days = Math.floor((ctx.tick - h.since) / TICKS_PER_DAY);
      if (h.due !== undefined) {
        if (ctx.tick >= h.due && foesAtTheEdge(ctx.readers, ctx.tick) === undefined) this.home(h.id, h.how ?? 'walked', ctx);
      } else if (this.host.place(h.place).kind === SETTLEMENT) {
        // § The settlement: nobody there wants him, and he eats.
        if (days < SETTLEMENT_HOLD_DAYS) continue;
        h.due = ctx.tick;
        h.how = 'sent';
        if (foesAtTheEdge(ctx.readers, ctx.tick) === undefined) this.home(h.id, 'sent', ctx);
      } else if (days >= CAPTIVE_DAYS) this.lose(h, ctx);
      else if (days >= CAPTIVE_WALKS_AFTER && dayOfSeasonOf(ctx.tick) === 1 && this.host.rng.chance(CAPTIVE_WALKS_PERMILLE)) {
        h.due = ctx.tick;
        h.how = 'walked';
        if (foesAtTheEdge(ctx.readers, ctx.tick) === undefined) this.home(h.id, 'walked', ctx);
      } else if (h.ransom === undefined && days >= RANSOM_ASK_DAYS && RANSOM_PLACES.includes(this.host.place(h.place).kind)) this.ask(h, ctx);
    }
  }

  /** § The taken, *Bought back*: a price in one good, and one that the hall can pay, if it can pay any. What is asked for another of the held is as good as gone. */
  private ask(h: HeldDwarf, ctx: TickContext): void {
    const marks = Math.min(CAPTIVE_RANSOM_MAX, CAPTIVE_RANSOM_MIN + CAPTIVE_RANSOM_LEVEL * bestLevel(ctx, h.id));
    const offers = RANSOM_GOODS.map(([good, material]) => {
      const count = Math.ceil(marks / worthOf(ctx.registry, good, material) / 5) * 5;
      const spoken = this.held.reduce((n, o) => (o !== h && o.due === undefined && o.ransom?.good === good && o.ransom.material === material ? n + o.ransom.count : n), 0);
      return { good, material, count, share: Math.max(0, stockOf(ctx, good, material) - spoken) / count };
    });
    const can = offers.filter((o) => o.share >= 1);
    const { good, material, count } = can.length > 0 ? can[this.host.rng.int(0, can.length - 1)] as (typeof can)[number] : offers.reduce((a, b) => (b.share > a.share ? b : a));
    h.ransom = { good, material, count, asked: ctx.tick };
    ctx.emit({ type: 'RansomAsked', dwarfId: h.id, place: h.place, good, material, count });
  }

  /** `PayRansom`: null when it is done, else why it is not. */
  pay(id: EntityId, ctx: TickContext): 'not_found' | 'precondition_failed' | null {
    const h = this.at(id);
    if (h?.ransom === undefined || h.due !== undefined) return 'not_found';
    const { good, material, count } = h.ransom;
    if (stockOf(ctx, good, material) < count) return 'precondition_failed';
    const place = this.host.place(h.place);
    this.host.spend(good, material, count, h.gate ?? -1, ctx);
    // What was paid lies in their hoard, for the next who come there.
    const goods = place.goods.find((g) => g.what === 'item' && g.good === good && g.material === material && g.on === 'hoard');
    place.goods = goods === undefined ? [...place.goods, { what: 'item', good, material, count, on: 'hoard' } satisfies HeldGood]
      : place.goods.map((g) => (g === goods ? { ...g, count: g.count + count } : g));
    h.due = ctx.tick + (2 * place.travel * SORTIE_DAYS_PER_COST) * TICKS_PER_DAY;
    h.how = 'bought';
    ctx.emit({ type: 'RansomPaid', dwarfId: id, place: h.place, good, material, count, dueTick: h.due });
    return null;
  }

  /** Nobody holds the place any more: whoever is still in its cage walks home. */
  opened(place: string, ctx: TickContext): void {
    for (const h of this.held) if (h.place === place && h.due === undefined) {
      h.due = ctx.tick + Math.ceil(this.host.place(place).travel * SORTIE_DAYS_PER_COST) * TICKS_PER_DAY;
      h.how = 'walked';
    }
  }

  /** Those of the hall whom a raid let out come in with it, by its own gate. */
  freed(who: readonly PocketCaptive[], gate: TileIndex, ctx: TickContext): EntityId[] {
    const home = who.flatMap((c) => (c.who === undefined || this.at(c.who) === undefined ? [] : [c.who]));
    for (const id of home) this.home(id, 'freed', ctx, gate);
    return home;
  }

  /** § The taken, *Home*: through the gate in the clothes he had, thin, healed, and knowing the place from the inside. */
  private home(id: EntityId, how: NonNullable<HeldDwarf['how']>, ctx: TickContext, gate?: TileIndex): void {
    const h = this.at(id);
    this.held = this.held.filter((x) => x.id !== id);
    const { entities } = ctx.world;
    const days = Math.floor((ctx.tick - (h?.since ?? ctx.tick)) / TICKS_PER_DAY);
    if (h === undefined || !entities.alive(id)) return;
    const squad = h.squad === undefined ? undefined : entities.get(h.squad, C.Squad);
    if (h.squad !== undefined && squad !== undefined && squad.members.length < SQUAD_MAX_SIZE) entities.add(h.squad, C.Squad, { ...squad, members: [...squad.members, id].sort((a, b) => a - b) });
    stepOn(ctx, id, gate ?? this.host.gateFrom(h.place, h.gate, ctx));
    const body = entities.get(id, C.Body);
    if (body !== undefined) entities.add(id, C.Body, mended(body, days));
    const needs = entities.get(id, C.Needs);
    const place = this.host.place(h.place);
    if (needs !== undefined) entities.add(id, C.Needs, { ...needs, ...(place.kind === SETTLEMENT ? GUEST_NEEDS : CAPTIVE_NEEDS) });
    const learned = this.learn(id, CAPTIVE_LEARNS[place.kind], ctx);
    // He has counted them from the cage every day.
    place.known = 'scouted';
    place.scouted = ctx.tick;
    ctx.emit({ type: 'CaptiveReturned', dwarfId: id, place: h.place, how, days, ...(learned === undefined ? {} : { skill: learned }), ...(how === 'sent' && h.arm !== undefined ? { kept: h.arm } : {}) });
    this.host.book.heldHome(id, ctx);
  }

  /** What they made him do there he does a level better. */
  private learn(id: EntityId, skill: string | undefined, ctx: TickContext): string | undefined {
    const skills = ctx.world.entities.get(id, C.Skills);
    if (skill === undefined || skills === undefined) return undefined;
    const at = ctx.registry.table('skills').index(skill);
    const level = Uint8Array.from(skills.level);
    if ((level[at] ?? 0) >= 10) return undefined;
    level[at] = (level[at] ?? 0) + 1;
    ctx.world.entities.add(id, C.Skills, { ...skills, level });
    return skill;
  }

  private lose(h: HeldDwarf, ctx: TickContext): void {
    this.held = this.held.filter((x) => x !== h);
    ctx.emit({ type: 'CaptiveLost', dwarfId: h.id, place: h.place });
    for (const thing of ctx.readers.of<ItemsReader>('13').carriedItems(h.id)) ctx.world.services.items?.destroy(thing, 'left_abroad');
    killCreature(ctx, h.id, 'held_abroad', 0, { noCorpse: true, at: this.host.gateFrom(h.place, h.gate, ctx) });
    this.host.book.heldLost(h.id, ctx);
  }

  // ---------- strangers ----------

  /** § The freed: a man of the Hillfolk goes home and tells of it; a dwarf may ask to stay. */
  strangers(place: string, who: readonly PocketCaptive[], gate: TileIndex, ctx: TickContext): void {
    for (const { species, who: ours } of who) {
      if (ours !== undefined) continue;
      const civ: Civ = species === 'dwarf' ? 'mountainhome' : 'hillfolk';
      const dwarves = ctx.readers.of<DwarvesReader>('10');
      const stays = species === 'dwarf' && this.host.rng.chance(STRANGER_STAYS_PERMILLE) && dwarves.population() < ctx.world.fortress.populationCap;
      ctx.emit({ type: 'StrangerFreed', place, civ, how: stays ? 'stays' : 'goes', ...(stays ? { dwarfId: this.newcomer(this.host.place(place).kind, gate, ctx) } : {}) });
    }
  }

  private newcomer(kind: string, gate: TileIndex, ctx: TickContext): EntityId {
    const { registry, world } = ctx;
    const { rng } = this.host;
    const everybody = [...ctx.readers.of<DwarvesReader>('10').list(), ...ctx.readers.of<DwarvesReader>('10').away()];
    const learned = CAPTIVE_LEARNS[kind];
    const record = makeDwarf(rng, registry, {
      taken: new Set(everybody.map((id) => world.entities.get(id, C.Creature)?.name ?? '')),
      skills: { trading: rng.int(2, 5), ...(learned === undefined ? {} : { [learned]: rng.int(3, 6) }) },
    });
    const id = ctx.spawn.creature(registry.table('creatures').index('dwarf'), gate, 'fortress', {
      name: record.name, sex: record.sex, ageTicks: Math.max(ADULT_AGE_YEARS, record.ageYears) * TICKS_PER_YEAR, child: false,
      dwarf: dwarfComponents(record, registry, world.rngFor('10'), 'none', world.rngFor(LIKES_STREAM)),
    });
    equipStartingClothes(world as World, id, gate);
    return id;
  }
}

/** When one held there now is given up, or sent home. */
export const lostAt = (h: HeldDwarf): Tick => h.since + (h.place.startsWith(`${SETTLEMENT}:`) ? SETTLEMENT_HOLD_DAYS : CAPTIVE_DAYS) * TICKS_PER_DAY;
