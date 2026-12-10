/**
 * The world map's sprite keys (24 § Graphical interface › Screens › The world map; the pictures are
 * drawn in `art/world.ts`). The keys live apart from the art so that the world map screen and its
 * legend can name the pictures without loading the art in glyph mode.
 */

/** A biome's key: `world:<biome>`. */
export function worldBiomeKey(biome: string): string {
  return `world:${biome}`;
}

/** Half a river's key: `world:river/<class>/<edge>`. */
export function worldRiverKey(riverClass: string, edge: string): string {
  return `world:river/${riverClass}/${edge}`;
}

/** A civilization's home's key: `world:home/<civ>`. */
export function worldHomeKey(civ: string): string {
  return `world:home/${civ}`;
}

export const WORLD_LAKE_KEY = 'world:lake';
export const WORLD_RUIN_KEY = 'world:ruin';
/** The legend's river: a whole river across the tile. */
export const WORLD_RIVER_KEY = 'world:river';
