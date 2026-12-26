/**
 * What a raid of the hall's brings home: `02-systems/27-sorties.md` § Coming home, the takings. The fight hands over
 * words and counts (`PocketTaking`); here they become things of the hall, laid down at the depot for the haulers.
 */

import { C, type Item } from '@core/components';
import { entityIndex } from '@core/entities';
import type { CrossingRow, PocketTaking } from '@core/pocket';
import type { Registry } from '@core/registry';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { arrivalTame } from '@systems/embark';
import type { ItemFilter } from '@systems/items/search';
import type { ItemsReader } from '@systems/items/reader';
import { weightUnits } from '@systems/items/value';
import { revived } from './away';
import type { LostThing } from './grudge-things';
import type { HeldGood } from './holds';

const EMPTY_CAGE = (registry: Registry): ItemFilter => ({ type: registry.table('items').index('cage'), unoccupied: true });

/** One of a people's own beasts, which comes on a rope and is the hall's; any other is wild and needs a cage. */
export const comesOnARope = (registry: Registry, species = ''): boolean => registry.table<{ id: string; factionDefault?: string }>('creatures').byId(species)?.factionDefault === 'fortress';

/** The wild animals among some goods, and how many empty cages of the hall's stock would go along for them, one each. */
export function cagesFor(readers: ReaderSetLike, registry: Registry, goods: readonly HeldGood[] = []): { readonly alive: number; readonly cages: number } {
  const alive = goods.reduce((sum, g) => (g.what === 'animal' && !comesOnARope(registry, g.good) ? sum + g.count : sum), 0);
  return { alive, cages: alive === 0 ? 0 : Math.min(alive, readers.of<ItemsReader>('13').countAvailable(EMPTY_CAGE(registry))) };
}

/** Empty cages in the hall's stock, nearest to `from`: at most `n`. */
export function emptyCages(ctx: TickContext, n: number, from: TileIndex): readonly EntityId[] {
  if (n <= 0) return [];
  return ctx.readers.of<ItemsReader>('13').findItems(EMPTY_CAGE(ctx.registry), n, from).slice(0, n);
}

/** Lay the goods down on `at`, the live ones each in one of `cages`, each thing told to `laidAs`. What there was a cage and a use for, as it is laid down. */
export function layTakings(ctx: TickContext, takings: readonly PocketTaking[], cages: readonly EntityId[], at: TileIndex, laidAs?: (taking: PocketTaking, id: EntityId) => void): PocketTaking[] {
  const items = ctx.registry.table<{ id: string; stack?: number }>('items');
  const free = [...cages];
  const laid: PocketTaking[] = [];
  for (const taking of takings) {
    let count = 0;
    if (taking.what === 'animal' && comesOnARope(ctx.registry, taking.good)) {
      for (; count < taking.count; count += 1) ctx.world.entities.add(ctx.spawn.creature(ctx.registry.table('creatures').index(taking.good), at, 'fortress'), C.Tame, arrivalTame('none'));
    } else if (taking.what === 'animal') {
      // One whose cage was lost on the way is let go.
      while (count < taking.count && free.length > 0) {
        cage(ctx, taking.good, free.shift() as EntityId, at);
        count += 1;
      }
    } else if (taking.art !== undefined) {
      // A thing with a name is itself, wherever it lay.
      const { design, quality, road, from, fromTick, stone } = taking.art;
      if ((ctx.world.services.items?.layArtifact?.(design, quality as Item['quality'], at, { road, fromTick, how: 'found', ...(from === undefined ? {} : { from }), ...(stone === undefined ? {} : { stone }) }) ?? 0) !== 0) count = 1;
    } else {
      const type = items.index(taking.good);
      const material = taking.material === undefined ? 0 : ctx.registry.table('materials').index(taking.material);
      const stack = Math.max(1, items.byIndex(type)?.stack ?? 1);
      for (; count < taking.count; count += Math.min(stack, taking.count - count)) {
        const id = ctx.spawn.item(type, material, at, Math.min(stack, taking.count - count), (taking.quality ?? 1) as Item['quality']);
        laidAs?.(taking, id);
        // A wand comes with its stone in it.
        const item = ctx.world.entities.get(id, C.Item);
        if (taking.stone !== undefined && item !== undefined) ctx.world.entities.add(id, C.Item, { ...item, stone: ctx.registry.table('materials').index(taking.stone) as NonNullable<Item['stone']> });
      }
    }
    if (count > 0) laid.push({ ...taking, count });
  }
  return laid;
}

function cage(ctx: TickContext, species: string, cageId: EntityId, at: TileIndex): void {
  const { entities, services } = ctx.world;
  const id = ctx.spawn.creature(ctx.registry.table('creatures').index(species), at, 'wild');
  const creature = entities.get(id, C.Creature);
  if (creature !== undefined) entities.add(id, C.Creature, { ...creature, cagedIn: cageId });
  services.spatial?.remove(id, services.movement?.tileOf(id) ?? at);
  entities.remove(id, C.Position);
  services.items?.setOccupant?.(cageId, id);
}

/** The things that a fight made out of the hall's own (half a sheaf of bolts, gathered up), which no list of goods names. */
export function layNew(ctx: TickContext, rows: readonly CrossingRow[], firstSlot: number, at: TileIndex): void {
  for (const row of rows) {
    const saved = row.components[C.Item.name];
    if (row.kind !== 'item' || saved === undefined || entityIndex(row.id) < firstSlot) continue;
    const now = revived<Item>(C.Item.name, saved, ctx.registry);
    const id = ctx.spawn.item(now.type, now.material, at, now.count, now.quality);
    // Its maker and its wear come with it. Whoever had it there, it is nobody's here.
    if (id !== 0) ctx.world.services.items?.cameBack?.(id, now);
  }
}

/** A dwarf's body, and a beast in its cage, on somebody's back: as the fight counts them (`app/pocket-party.ts`). */
const BODY_LOAD = 10;
const CAGE_LOAD = 3;

const weightOf = (registry: Registry, type: string): number => weightUnits(registry.table<{ id: string; weight: string }>('items').byId(type)?.weight ?? 'light');

/** What the goods they brought weigh. */
export const takingsWeight = (registry: Registry, takings: readonly PocketTaking[]): number =>
  takings.reduce((sum, t) => sum + (t.what === 'animal' ? CAGE_LOAD : weightOf(registry, t.good)) * t.count, 0);

/**
 * The keys of the hall's own things that a party which only stole out of a place brings, with `room` to spare: its dead
 * and its artifacts first, then the dearest. One thing always: who saw it lie there did not leave it. An animal walks.
 */
export function oursToTake(registry: Registry, lost: readonly { readonly key: string; readonly thing: LostThing }[], room: number): string[] {
  const first = (t: LostThing): number => (t.kind === 'body' || t.kind === 'artifact' ? 1 : 0);
  let left = room;
  const keys: string[] = [];
  for (const { key, thing } of [...lost].sort((a, b) => first(b.thing) - first(a.thing) || b.thing.worth - a.thing.worth)) {
    const weight = thing.kind === 'animal' ? 0 : thing.kind === 'body' ? BODY_LOAD : weightOf(registry, thing.type) * thing.count;
    if (weight > left && keys.length > 0) continue;
    left -= weight;
    keys.push(key);
  }
  return keys;
}
