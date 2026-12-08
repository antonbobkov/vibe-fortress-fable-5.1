/**
 * The overlays layer of the graphical map (23 § Graphical mode › Overlays): the overlays of the scene on the topmost drawn surface of the column: designations, zones and the other tints, numerals and bands.
 *
 * Called by the renderer for every tile the cut shows, in the static pass (the chunk's cached
 * layer) and in the moving pass (every frame). Until this layer is drawn it draws nothing.
 */

import type { LayerContext, LayerPass, LayerTile } from '../renderer';

export function drawOverlays(_ctx: LayerContext, _tile: LayerTile, _pass: LayerPass): void {
  // Nothing yet.
}
