/**
 * The plants' shared pictures by kind (23 § Graphical mode › The sprite atlas, Fallback):
 * `plant-kind:<kind>` for each `kind` of the `plants` table, which a plant row with no art of its
 * own draws as, in greys tinted by its row's colour, before its glyph.
 *
 * Every row has art of its own today (`art/plants.ts`), so these are a new row's picture until its
 * art is drawn. Each is one row's drawing of its kind turned to greys (`greys.ts`), with that
 * drawing's frame, anchor and states, so the plants layer, which always names a state, finds every
 * one: a tree's `spring-a` … `winter-b` and their snowed states, `sapling`, `sapling-snow` and
 * `stump` (oak; a fungus tree the tower shroom's), a crop's `stage0` … `stage3` and `withered`
 * (cabbage; a cave crop dimcap's), a shrub's `fruit`, `bare`, `winter-*` and `snow-*` (nutbush).
 */

import { defineSprite, SPRITES } from '../registry';
import { greyed } from './greys';
// The kinds' drawings are the rows' own: their module registers them on import.
import './plants';

/** The row whose drawing each kind's picture is made from. */
export const PLANT_KIND_BASES: Readonly<Record<string, string>> = Object.freeze({
  cave_crop: 'dimcap',
  crop: 'cabbage',
  fungus_tree: 'tower_shroom',
  shrub: 'nutbush',
  tree: 'oak',
});

/** Every key this module defines. */
export const PLANT_KIND_KEYS: readonly string[] = Object.keys(PLANT_KIND_BASES)
  .sort()
  .map((kind) => {
    const base = PLANT_KIND_BASES[kind] as string;
    const drawn = SPRITES.get(`plant:${base}`);
    if (drawn === undefined) throw new Error(`plants-base: no drawing of ${base} for plant-kind:${kind}`);
    const def = greyed(drawn, `plant-kind:${kind}`);
    defineSprite(def);
    return def.key;
  });
