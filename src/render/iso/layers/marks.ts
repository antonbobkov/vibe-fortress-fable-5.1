/**
 * The marks layer of the graphical map (23 § Graphical mode › Cursor and marks): the map cursor,
 * the hover outline and the marks the interface hands the map (boxes, zone tiles, the room border,
 * the depot's gaps, the fuse zones, the blast preview, a building's ghost), drawn last, over
 * everything, on the view's level.
 *
 * Called once a frame after every level. Until this layer is drawn it draws nothing.
 */

import type { MapMark } from '../../map-marks';
import type { LayerContext } from '../renderer';

export function drawMarks(_ctx: LayerContext, _marks: readonly MapMark[]): void {
  // Nothing yet.
}
