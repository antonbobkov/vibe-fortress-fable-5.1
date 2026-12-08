/**
 * The items layer of the graphical map (23 § Graphical mode › Items): the top item of the tile on its floor, a pile or a small heap behind it, corpses, skeletons and rotten things.
 *
 * Called by the renderer for every tile the cut shows, in the static pass (the chunk's cached
 * layer) and in the moving pass (every frame). Until this layer is drawn it draws nothing.
 */

import type { LayerContext, LayerPass, LayerTile } from '../renderer';

export function drawItems(_ctx: LayerContext, _tile: LayerTile, _pass: LayerPass): void {
  // Nothing yet.
}
