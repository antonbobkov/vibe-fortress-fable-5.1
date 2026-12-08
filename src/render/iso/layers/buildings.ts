/**
 * The buildings layer of the graphical map (23 § Graphical mode › Buildings): each building's piece on its tile by its footprint offset, orientation, stage and state; a building that hides what is behind it is drawn as an occluder.
 *
 * Called by the renderer for every tile the cut shows, in the static pass (the chunk's cached
 * layer) and in the moving pass (every frame). Until this layer is drawn it draws nothing.
 */

import type { LayerContext, LayerPass, LayerTile } from '../renderer';

export function drawBuildings(_ctx: LayerContext, _tile: LayerTile, _pass: LayerPass): void {
  // Nothing yet.
}
