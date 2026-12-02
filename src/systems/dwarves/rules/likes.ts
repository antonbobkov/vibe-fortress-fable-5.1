/**
 * `15` § Likes: what a dwarf likes, one or two rows of `likes` (`personality-and-thoughts.md`
 * § Likes), drawn when it arrives on a stream of its own (`10.likes`), so no other draw moves.
 */

import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import { LIKES_TWO_PERMILLE } from '../constants';

/** The stream the likes are drawn on (`simulation-core.md` § Random numbers: a named stream). */
export const LIKES_STREAM = '10.likes';

/** A `likes` row: a material or an item type, by its id. */
export interface LikeDef {
  readonly id: string;
  readonly material?: string;
  readonly item?: string;
  readonly freq: number;
}

/**
 * One like, or two with `LIKES_TWO_PERMILLE`, each by its row's `freq` among the rows not yet
 * drawn; as row indices, ascending. No rows (a content set without the table): none.
 */
export function drawLikes(registry: Registry, rng: RngStream): number[] {
  if (!registry.hasTable('likes')) return [];
  const table = registry.table<LikeDef>('likes');
  const rows = table.ids().map((id) => [table.index(id), (table.byId(id) as LikeDef).freq] as const);
  if (rows.length === 0) return [];
  const count = rng.chance(LIKES_TWO_PERMILLE) ? 2 : 1;
  const out: number[] = [];
  for (let k = 0; k < count; k += 1) {
    const left = rows.filter(([index]) => !out.includes(index));
    if (!left.some(([, weight]) => weight > 0)) break;
    out.push(rng.weighted(left));
  }
  return out.sort((a, b) => a - b);
}

/** Whether a dwarf with these likes likes an item of this type and material (row indices). */
export function likesItem(registry: Registry, likes: readonly number[], type: number, material: number): boolean {
  if (likes.length === 0 || !registry.hasTable('likes')) return false;
  const table = registry.table<LikeDef>('likes');
  const typeId = registry.table('items').byIndex(type)?.id;
  const materialId = registry.table('materials').byIndex(material)?.id;
  return likes.some((index) => {
    const row = table.byIndex(index);
    return row !== undefined && ((row.item !== undefined && row.item === typeId) || (row.material !== undefined && row.material === materialId));
  });
}
