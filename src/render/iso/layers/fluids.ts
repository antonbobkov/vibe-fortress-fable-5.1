/**
 * The fluids layer of the graphical map (23 § Graphical mode › Fluids, fire and weather): water and magma at their level, ice, mist and smoke veils and flames: still ones in the static pass, a flowing surface and fire in the moving pass.
 *
 * Called by the renderer for every tile the cut shows, in the static pass (the chunk's cached
 * layer) and in the moving pass (every frame). Until this layer is drawn it draws nothing.
 */

import type { LayerContext, LayerPass, LayerTile } from '../renderer';

export function drawFluids(_ctx: LayerContext, _tile: LayerTile, _pass: LayerPass): void {
  // Nothing yet.
}
