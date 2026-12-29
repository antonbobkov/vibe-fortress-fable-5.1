/**
 * `02-systems/28-guests.md`: who can come and for what. What the world has that would bring somebody to the
 * door: a piece worth the walk, one of the dead with kin somewhere, a goblin captain with a mother, a hall
 * worth a visit. Nothing here changes the world.
 */
import { seasonOf, yearOf } from '@core/calendar';
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import type { InitContext } from '@core/system';
import type { Civ, EntityId, Tick, TileIndex } from '@core/types';
import type { BuildingsReader, HallDead } from '@systems/buildings/reader';
import type { CombatReader } from '@systems/combat/reader';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { uniqueName, type NamesTable } from '@systems/dwarves/rules/make-dwarf';
import type { ItemsReader } from '@systems/items/reader';
import {
  GUEST_FIRST_DAY, GUEST_LATER_YEAR, GUEST_THANE_SUMMER, GUEST_WEIGHTS, KIN_AFTER_DAYS, KIN_YEARS, MAKER_OFFER_PERCENT, MAKER_PIECE_WORTH, MAKER_SKILL_MAX, MAKER_SKILL_MIN,
  MAKER_THIEF_PERMILLE, MOTHER_AFTER_DAYS, MOTHER_LAST_DAYS, THANE_HALL_TIER, THANE_PARTY, THANE_POPULATION, THANE_PUT_OFF_DAYS, THANE_WARN_DAYS,
} from './constants';

export type GuestKind = keyof typeof GUEST_WEIGHTS;
export type GuestPart = 'ale' | 'meals' | 'seats' | 'hall' | 'beds';
export type GuestGrade = 'great' | 'fair' | 'poor';

/** Who comes and what for; `Guests` adds the rest. */
export interface GuestSelf {
  readonly kind: GuestKind;
  readonly name: string;
  readonly civ: Civ;
  readonly sex: 0 | 1;
  /** A maker's trade, and his level in it. */
  readonly skill?: string;
  readonly level?: number;
  /** The piece the maker came to see, and what it is called. */
  readonly itemId?: EntityId;
  readonly item?: string;
  /** This one came to take it. */
  readonly thief?: true;
  /** The dead they ask for: a dwarf's id, or the corpse of a goblin captain; the name, and what they are to them. */
  readonly dead?: EntityId;
  readonly deadName?: string;
  readonly relation?: string;
  /** The hall a Thane comes from. */
  readonly hall?: string;
}

const SUMMER = 1;
const WINTER = 3;
const MASTERWORK = 5;
/** The trades a maker may have: those of the pieces anyone would walk for. */
const TRADES: readonly string[] = ['weaponsmithing', 'armorsmithing', 'metalcrafting', 'masonry', 'carpentry', 'crafting', 'leatherworking', 'clothesmaking', 'pottery', 'gem_cutting', 'runesmithing', 'mechanics'];
const RELATIONS = [['uncle', 'brother', 'cousin'], ['aunt', 'sister', 'cousin']] as const;
/** Of those who may have kin that ask, the latest are asked for first. */
const KIN_OF_LATE = 5;

/** The bar they pay in. */
export const OFFER_METAL = 'gold';

const items = (ctx: InitContext): ItemsReader => ctx.readers.of<ItemsReader>('13');
const buildings = (ctx: InitContext): BuildingsReader => ctx.readers.of<BuildingsReader>('14');
const dwarves = (ctx: InitContext): DwarvesReader => ctx.readers.of<DwarvesReader>('10');

export function takenNames(ctx: InitContext): Set<string> {
  const d = dwarves(ctx);
  return new Set([...d.list(), ...d.away()].map((id) => ctx.world.entities.get(id, C.Creature)?.name ?? ''));
}

function itemRow(registry: Registry, type: number): { id: string; name: string } | undefined {
  return registry.table<{ id: string; name: string }>('items').byIndex(type);
}

/** The trade a piece is of: its recipe's. */
function tradeOf(registry: Registry, type: number): string {
  const id = itemRow(registry, type)?.id;
  const recipes = registry.table<{ id: string; skill: string | null; quality?: boolean; outputs: readonly { readonly item?: string }[] }>('recipes');
  for (const key of recipes.ids()) {
    const row = recipes.byId(key);
    if (row?.quality === true && row.skill !== null && TRADES.includes(row.skill) && row.outputs.some((o) => o.item === id)) return row.skill;
  }
  return 'crafting';
}

/** Whether somebody by the hearth could walk up to where a piece lies or is worn. */
function inReach(ctx: InitContext, itemId: EntityId): boolean {
  const tile = items(ctx).tileOf(itemId);
  const { pathing } = ctx.readers;
  const hearth = tile < 0 ? undefined : buildings(ctx).hearthHallTiles().find((t) => pathing.passable(t, 'walker'));
  if (hearth === undefined) return false;
  const { map } = ctx.world;
  const { x, y, z } = map.unpack(tile);
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      const t = map.inBounds(x + dx, y + dy, z) ? map.index(x + dx, y + dy, z) : -1;
      if (t >= 0 && pathing.passable(t, 'walker') && pathing.reachable(hearth, t, 'walker')) return true;
    }
  }
  return false;
}

/** The finest piece no maker has come for that can be walked up to, and that is no goblin's work: an artifact of the hall's, else a masterwork worth the walk; 0 for none. */
function finestPiece(ctx: InitContext, seen: readonly EntityId[]): EntityId {
  const reader = items(ctx);
  const best = (ids: readonly EntityId[]): EntityId => ids
    .filter((id) => !seen.includes(id) && (ctx.world.services.items?.effect?.(id, 'no_trade') ?? 0) <= 0)
    .map((id) => ({ id, value: reader.value(id) })).sort((a, b) => b.value - a.value || a.id - b.id).find(({ id }) => inReach(ctx, id))?.id ?? 0;
  const art = best(reader.artifactList().filter((r) => r.held === true && r.itemId !== 0).map((r) => r.itemId));
  if (art !== 0) return art;
  const fine: EntityId[] = [];
  for (const id of ctx.world.entities.with(C.Item)) {
    const it = ctx.world.entities.get(id, C.Item);
    if (it?.quality === MASTERWORK && (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) === 0 && reader.value(id) >= MAKER_PIECE_WORTH) fine.push(id);
  }
  return best(fine);
}

/** The name a piece goes by: its own, else its kind's. */
function pieceName(ctx: InitContext, id: EntityId): string {
  const it = ctx.world.entities.get(id, C.Item);
  return it?.name ?? itemRow(ctx.registry, it?.type ?? 0)?.name ?? '';
}

/** What a maker pays for the piece, in bars. */
export function offerFor(ctx: InitContext, itemId: EntityId): number {
  const bar = ctx.registry.table<{ id: string; value: number }>('materials').byId(OFFER_METAL)?.value ?? 1;
  return Math.max(1, Math.ceil(items(ctx).value(itemId) * MAKER_OFFER_PERCENT / 100 / bar));
}

/** Whether a piece lies free, so that a hand could take it up: in nobody's hands, no part of a room, asked for by no job. */
export function liesFree(ctx: InitContext, itemId: EntityId): boolean {
  const it = ctx.world.entities.get(itemId, C.Item);
  return it !== undefined && it.carriedBy === 0 && it.ownerId === 0 && it.reservedBy === 0 && (it.flags & ItemFlag.Installed) === 0;
}

/** Dwarves on duty and dogs within `tiles` of a tile, on its level, who are awake to see it. */
export function watchedAt(ctx: InitContext, tile: TileIndex, tiles: number): EntityId {
  const { entities, map } = ctx.world;
  const near = (id: EntityId): boolean => {
    const p = entities.get(id, C.Position);
    return p !== undefined && p.z === map.zOf(tile) && Math.max(Math.abs(p.x - map.xOf(tile)), Math.abs(p.y - map.yOf(tile))) <= tiles && entities.get(id, C.Body)?.conscious !== false;
  };
  const combat = ctx.readers.has('16') ? ctx.readers.of<CombatReader>('16') : null;
  const soldier = combat === null ? undefined : dwarves(ctx).adults().find((id) => combat.onDuty(id) && entities.get(id, C.Brain)?.activity !== 'sleep' && near(id));
  if (soldier !== undefined) return soldier;
  const dog = ctx.registry.table('creatures').index('dog');
  return entities.with(C.Tame).find((id) => entities.get(id, C.Creature)?.species === dog && near(id)) ?? 0;
}

/** The surname a dwarf shares with their kin; '' for one who has none. */
function surname(name: string): string {
  return name.replace(/ the \w+$| \d+$/, '').split(' ').slice(1).join(' ');
}

/** When one of the hall's dead died, as far as anybody knows. */
function diedAt(ctx: InitContext, dead: HallDead): Tick | undefined {
  return dead.died ?? ctx.world.entities.get(dead.corpseId, C.Corpse)?.diedTick;
}

/** The dead whose kin may come now, the latest first. */
function askedFor(ctx: InitContext, tick: Tick, asked: readonly EntityId[]): HallDead[] {
  if (!ctx.readers.has('14')) return [];
  return buildings(ctx).hallDead().flatMap((dead) => {
    const died = diedAt(ctx, dead);
    const days = died === undefined ? -1 : (tick - died) / TICKS_PER_DAY;
    // One burnt on a pyre, or carried home, has no grave and lacks none.
    if (dead.buried && dead.graveId === 0) return [];
    return days >= KIN_AFTER_DAYS && days <= KIN_YEARS * DAYS_PER_YEAR && !asked.includes(dead.id) && surname(dead.name) !== '' ? [{ dead, died: died ?? 0 }] : [];
  }).sort((a, b) => b.died - a.died || a.dead.id - b.dead.id).slice(0, KIN_OF_LATE).map(({ dead }) => dead);
}

/** The body of a goblin captain whose mother has not come: the latest, 0 for none. */
function captainLying(ctx: InitContext, tick: Tick, asked: readonly EntityId[]): EntityId {
  const table = ctx.registry.table('creatures');
  if (!table.has('gloam_captain')) return 0;
  const captain = table.index('gloam_captain');
  let [best, when] = [0, -1];
  for (const id of ctx.world.entities.with(C.Corpse)) {
    const corpse = ctx.world.entities.get(id, C.Corpse);
    if (corpse?.species !== captain || asked.includes(id)) continue;
    const days = (tick - corpse.diedTick) / TICKS_PER_DAY;
    if (days >= MOTHER_AFTER_DAYS && days <= MOTHER_LAST_DAYS && corpse.diedTick > when) [best, when] = [id, corpse.diedTick];
  }
  return best;
}

/** Where the hall eats: a hearth hall with tables will do as well as a dining hall. */
const diningHalls = (ctx: InitContext): readonly EntityId[] => [...buildings(ctx).zonesOfType('dining_hall'), ...buildings(ctx).zonesOfType('hearth_hall')];

function thaneMayCome(ctx: InitContext, tick: Tick): boolean {
  const due = tick + THANE_WARN_DAYS * TICKS_PER_DAY;
  return dwarves(ctx).population() >= THANE_POPULATION && ctx.readers.has('14') && diningHalls(ctx).length > 0 &&
    seasonOf(due) !== WINTER && seasonOf(due + (THANE_PUT_OFF_DAYS + 3) * TICKS_PER_DAY) !== WINTER;
}

/** What the hall will have on the evening for a Thane and those with them, and what they would think well of. */
export function thaneParts(ctx: InitContext, evening: Tick): { part: GuestPart; have: number; need: number; spoils?: number }[] {
  const b = buildings(ctx);
  const free = b.byType('bed').filter((id) => { const bed = b.get(id); return bed?.state === 'built' && bed.ownerId === 0 && b.bedHolder(id) === 0; }).length;
  return [
    ...dwarves(ctx).guestTable(THANE_PARTY, evening),
    { part: 'hall', have: Math.max(0, ...diningHalls(ctx).map((id) => b.room(id)?.tier ?? 0)), need: THANE_HALL_TIER },
    { part: 'beds', have: free, need: THANE_PARTY },
  ];
}

/** How the evening goes with what there is: all of it, or enough to eat and drink, or not. */
export function thaneGrade(parts: ReturnType<typeof thaneParts>): GuestGrade {
  if (parts.every((p) => p.have >= p.need)) return 'great';
  return parts.some((p) => (p.part === 'ale' || p.part === 'meals') && p.have * 2 < p.need) ? 'poor' : 'fair';
}

/** Which of the kinds that can come does: none twice running while another could, and a Thane's rider sooner in summer. */
export function drawKind(rng: RngStream, can: readonly GuestKind[], last: GuestKind | undefined, tick: Tick): GuestKind | null {
  const other = can.filter((kind) => kind !== last);
  const from = other.length > 0 ? other : can;
  const weight = (kind: GuestKind): number => (kind === 'thane' && seasonOf(tick) === SUMMER ? GUEST_THANE_SUMMER : GUEST_WEIGHTS[kind]);
  return from.length === 0 ? null : rng.weighted(from.map((k) => [k, weight(k)] as const));
}

/** Who comes today: a kind of those that can, and somebody of it; null when nobody has a reason to. */
export function drawGuest(ctx: InitContext, tick: Tick, rng: RngStream, asked: readonly EntityId[], seen: readonly EntityId[], last: GuestKind | undefined): GuestSelf | null {
  const later = yearOf(tick) >= GUEST_LATER_YEAR && seasonOf(tick) !== WINTER;
  const kin = tick >= (GUEST_FIRST_DAY - 1) * TICKS_PER_DAY ? askedFor(ctx, tick, asked) : [];
  const captain = later ? captainLying(ctx, tick, asked) : 0;
  const piece = later ? finestPiece(ctx, seen) : 0;
  const can: GuestKind[] = [...(kin.length > 0 ? ['kin' as const] : []), ...(captain !== 0 ? ['mother' as const] : []), ...(piece !== 0 ? ['maker' as const] : []), ...(later && thaneMayCome(ctx, tick) ? ['thane' as const] : [])];
  const kind = drawKind(rng, can, last, tick);
  if (kind === null) return null;
  const names = ctx.registry.derived<NamesTable & { fortressPrefix: readonly string[]; fortressSuffix: readonly string[]; gloamPrefix: readonly string[] }>('names');
  const sex = rng.int(0, 1) as 0 | 1;
  const name = uniqueName(rng, names, sex, takenNames(ctx));
  switch (kind) {
    case 'maker': return {
      kind, name, civ: 'mountainhome', sex, skill: tradeOf(ctx.registry, ctx.world.entities.get(piece, C.Item)?.type ?? 0), level: rng.int(MAKER_SKILL_MIN, MAKER_SKILL_MAX),
      itemId: piece, item: pieceName(ctx, piece), ...(rng.int(0, 999) < MAKER_THIEF_PERMILLE ? { thief: true as const } : {}),
    };
    case 'kin': {
      const dead = rng.pick(kin);
      return { kind, name: `${name.split(' ')[0] ?? name} ${surname(dead.name)}`, civ: 'mountainhome', sex, dead: dead.id, deadName: dead.name, relation: rng.pick(RELATIONS[sex]) };
    }
    case 'mother': {
      const son = rng.pick(names.gloamPrefix);
      return { kind, name: `${son}'s mother`, civ: 'gloam', sex: 1, dead: captain, deadName: son, relation: 'mother' };
    }
    case 'thane': {
      const own = ctx.world.fortress.name;
      const halls = names.fortressPrefix.flatMap((a) => names.fortressSuffix.map((b) => `${a}${b}`)).filter((h) => h !== own);
      return { kind, name, civ: 'mountainhome', sex, hall: rng.pick(halls) };
    }
  }
}
