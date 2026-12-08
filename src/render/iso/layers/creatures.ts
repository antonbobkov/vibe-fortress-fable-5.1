/**
 * The creatures layer of the graphical map (23 § Graphical mode › Creatures): creatures in the moving pass, by species, facing and animation, with their state rings, up to three side by side.
 *
 * Called by the renderer for every tile the cut shows, in the static pass (the chunk's cached
 * layer) and in the moving pass (every frame). Until this layer is drawn it draws nothing.
 */

import type { LayerContext, LayerPass, LayerTile } from '../renderer';

export function drawCreatures(_ctx: LayerContext, _tile: LayerTile, _pass: LayerPass): void {
  // Nothing yet.
}
