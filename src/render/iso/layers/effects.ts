/**
 * The effects layer of the graphical map (23 § Graphical mode › Projectiles and effects): projectiles along their flight and spells' casts, flights and impacts, in the moving pass.
 *
 * Called by the renderer for every tile the cut shows, in the static pass (the chunk's cached
 * layer) and in the moving pass (every frame). Until this layer is drawn it draws nothing.
 */

import type { LayerContext, LayerPass, LayerTile } from '../renderer';

export function drawEffects(_ctx: LayerContext, _tile: LayerTile, _pass: LayerPass): void {
  // Nothing yet.
}
