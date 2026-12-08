/**
 * The map painter of graphics mode (`01-architecture/graphical-mode.md` § Module map).
 *
 * A placeholder until the iso terrain renderer lands: it fills the map rect with `abyss` and draws
 * nothing else, so the display switch can be seen and tested.
 */

import type { GameEvent } from '@core/events';
import type { Ctx2D } from '@platform/canvas';
import type { MapFrame, MapPainter } from '../map-view';
import type { Palette } from '../palette';

export class IsoMapPainter implements MapPainter {
  readonly mode = 'graphics' as const;

  constructor(private readonly ctx: Ctx2D, private readonly palette: Palette) {}

  paint(frame: MapFrame): void {
    const { x, y, w, h } = frame.rect;
    this.ctx.fillStyle = this.palette.hex(this.palette.color('abyss'));
    this.ctx.fillRect(x, y, w, h);
  }

  onEvents(_events: readonly GameEvent[]): void {
    // Nothing is cached yet, so nothing goes stale.
  }
}
