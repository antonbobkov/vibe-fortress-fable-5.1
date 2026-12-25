/**
 * The hall's first metal, and who carved a fine room (24 § Announcements and the log, The great moments;
 * T-1664): the words for the first bar out of the smelter, for the first piece off the anvil, and for the
 * dwarf who did most of a room's carving.
 */

import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { TerrainReader } from '@systems/terrain';
import { listText, materialItemName, withArticle } from './messages';
import type { Strings } from './strings';

interface Env { readonly readers: ReaderSet; readonly registry: Registry; readonly strings: Strings }

export interface FirstMetal { readonly key: string; readonly text: string; readonly itemId: EntityId; readonly workshopId: EntityId }

/** The milestone 24 gives the first metal bar of a hall, by which a hall older than this line is known to have had it. */
const FIRST_BAR_MILESTONE = 'm_metal';

const FORGES: readonly string[] = ['forge', 'magma_forge'];

interface Made { readonly itemId: EntityId; readonly crafterId: EntityId; readonly workshopId: EntityId; readonly recipe: string }

/**
 * The lines due after a batch of events: the first bar, the first forged piece; none in nearly every batch.
 * `told` is `UiState.onceTold`, which each line joins as it is told. A hall saved before the lines were
 * there has its milestone, or a forged piece still in it, and is told nothing late.
 */
export function firstMetal(events: readonly GameEvent[], env: Env, told: string[]): FirstMetal[] {
  if (told.includes('bar') && told.includes('forged')) return [];
  const made = events.filter((e) => e.type === 'ItemCrafted').map((e): Made => {
    const f = e as Readonly<Record<string, unknown>>;
    return { itemId: Number(f['itemId'] ?? 0), crafterId: Number(f['crafterId'] ?? 0), workshopId: Number(f['workshopId'] ?? 0), recipe: String(f['recipeId'] ?? '') };
  });
  if (made.length === 0) return [];
  const { readers, registry } = env;
  const types = registry.table<{ id: string; name: string; plural?: string; category: string }>('items');
  const category = (m: Made): string => types.byIndex(readers.entities.get(m.itemId, C.Item)?.type ?? 0)?.category ?? '';
  const out: FirstMetal[] = [];
  const bars = made.filter((m) => category(m) === 'bar/metal' && !isForged(registry, m.recipe));
  if (bars.length > 0 && !told.includes('bar')) {
    told.push('bar');
    const first = readers.fortress.state.milestones.find((m) => m.id === FIRST_BAR_MILESTONE);
    if (first === undefined || readers.calendar.tick - first.tick < TICKS_PER_DAY) out.push(barLine(env, bars));
  }
  const piece = made.find((m) => isForged(registry, m.recipe));
  if (piece !== undefined && !told.includes('forged')) {
    told.push('forged');
    if (!forgedBefore(env, new Set(made.map((m) => m.itemId)))) {
      const item = readers.entities.get(piece.itemId, C.Item);
      const type = types.byIndex(item?.type ?? 0);
      if (item !== undefined && type !== undefined) {
        const thing = materialItemName(materialOf(registry, item.material), type);
        const key = 'announce.first_forged';
        out.push({ key, itemId: piece.itemId, workshopId: piece.workshopId, text: env.strings.get(key, { dwarf: nameOf(env, piece.crafterId), item: withArticle(env.strings, thing) }) });
      }
    }
  }
  return out;
}

/** "Sigurd draws the first bar from the smelter. It is silver.", or of two metals at once "the first bars …: lead and silver." */
function barLine(env: Env, bars: readonly Made[]): FirstMetal {
  const metals = Array.from(new Set(bars.map((m) => materialOf(env.registry, env.readers.entities.get(m.itemId, C.Item)?.material ?? 0))));
  const first = bars[0] as Made;
  const key = metals.length > 1 ? 'announce.first_bar.many' : 'announce.first_bar';
  return { key, itemId: first.itemId, workshopId: first.workshopId, text: env.strings.get(key, { dwarf: nameOf(env, first.crafterId), metal: listText(env.strings, metals, 'and') }) };
}

function nameOf(env: Env, id: EntityId): string {
  return env.readers.entities.get(id, C.Creature)?.name ?? env.strings.get('announce.first_metal.somebody');
}

function materialOf(registry: Registry, material: number): string {
  return (registry.table<{ id: string; name: string }>('materials').byIndex(material)?.name ?? '').toLowerCase();
}

/** Whether a recipe is worked at a forge. */
function isForged(registry: Registry, recipe: string): boolean {
  return FORGES.includes(registry.table<{ id: string; workshop: string }>('recipes').byId(recipe)?.workshop ?? '');
}

/** Whether a piece of the hall's own forging, but for `now`, is still in it. */
function forgedBefore(env: Env, now: ReadonlySet<EntityId>): boolean {
  const recipes = env.registry.table<{ id: string; workshop: string; outputs: readonly { item: string }[] }>('recipes');
  const forged = new Set<string>();
  for (const id of recipes.ids()) if (isForged(env.registry, id)) for (const o of recipes.byId(id)?.outputs ?? []) forged.add(o.item);
  const types = env.registry.table<{ id: string }>('items');
  const materials = env.registry.table<{ id: string; class?: string }>('materials');
  for (const id of env.readers.entities.with(C.Item)) {
    const item = env.readers.entities.get(id, C.Item);
    if (item === undefined || item.crafterId === 0 || now.has(id)) continue;
    if (forged.has(types.byIndex(item.type)?.id ?? '') && materials.byIndex(item.material)?.class === 'metal') return true;
  }
  return false;
}

/**
 * What a room that has become grand says of its carving: "The carving is Sigurd's.", "Most of the carving is
 * Sigurd's.", or "Sigurd carved the most of it.", by the engraved tiles of its floor and of the walls about it.
 * Null with none, or when the one who carved most is no longer known.
 */
export function carverText(env: Env, zoneId: EntityId): string | null {
  const { readers, strings } = env;
  if (!readers.has('03') || !readers.has('14')) return null;
  const zone = readers.of<BuildingsReader>('14').zone(zoneId);
  if (zone === undefined) return null;
  const { map } = readers;
  const terrain = readers.of<TerrainReader>('03');
  const tiles = new Set<TileIndex>();
  for (const t of zone.tiles) {
    const { x, y, z } = map.unpack(t);
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (map.inBounds(x + dx, y + dy, z)) tiles.add(map.index(x + dx, y + dy, z));
  }
  const by = new Map<EntityId, number>();
  let all = 0;
  for (const t of tiles) {
    const engraving = terrain.engravingAt(t);
    if (engraving === null) continue;
    all += 1;
    by.set(engraving.engraverId, (by.get(engraving.engraverId) ?? 0) + 1);
  }
  const top = Array.from(by).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const name = top === undefined ? undefined : readers.entities.get(top[0], C.Creature)?.name;
  if (top === undefined || name === undefined) return null;
  return strings.get(top[1] === all ? 'announce.room_carved.all' : top[1] * 2 > all ? 'announce.room_carved.most' : 'announce.room_carved.more', { dwarf: name });
}
