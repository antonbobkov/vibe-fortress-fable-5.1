/**
 * The body outline of a creature's view in graphics mode (24 § Graphical interface › Graphical
 * layouts): a small figure of the creature's body plan, each of its parts toned by its hit points.
 *
 * Each body plan (`creatures.md` § Body plans) is a figure on a grid of design units: for each of the
 * six slots (`BODY_SLOTS`: head, torso, left arm, right arm, left leg, right leg) the rectangles its
 * part covers. The figure is drawn at the largest whole number of pixels a unit that fits its box,
 * centred across it and set at its top; each part is outlined dark and filled in its tone, with a lit
 * top edge. A plan with no figure of its own is drawn as the humanoid.
 *
 * Presentation only: drawn with whole-pixel rectangles from the mark, nothing kept.
 */

import { blend, type Rgb } from '@render/palette';
import type { BodyPartHealth } from '../ui-marks';
import type { GuiTheme } from './theme';
import type { Pen } from './widgets';

/** A rectangle in design units: x, y, width, height. */
type Box = readonly [number, number, number, number];

/** A body plan's figure: its size in design units, and each slot's rectangles in `BODY_SLOTS` order. */
interface Figure {
  readonly w: number;
  readonly h: number;
  /** head, torso, left arm, right arm, left leg, right leg; seen from the front, a left part is on the viewer's right. */
  readonly slots: readonly (readonly Box[])[];
}

/** The figures by body plan id. */
const FIGURES: Readonly<Record<string, Figure>> = {
  humanoid: {
    w: 13,
    h: 24,
    slots: [
      [[4, 0, 5, 5]],
      [[3, 6, 7, 8]],
      [[11, 6, 2, 8]],
      [[0, 6, 2, 8]],
      [[7, 15, 3, 9]],
      [[3, 15, 3, 9]],
    ],
  },
  // Side on, facing right: the far legs a step behind the near ones.
  quadruped: {
    w: 22,
    h: 13,
    slots: [
      [[17, 0, 5, 5]],
      [[3, 3, 14, 6]],
      [[15, 10, 2, 3]],
      [[12, 10, 2, 3]],
      [[6, 10, 2, 3]],
      [[3, 10, 2, 3]],
    ],
  },
  bird: {
    w: 15,
    h: 16,
    slots: [
      [[5, 0, 5, 4]],
      [[4, 5, 7, 7]],
      [[12, 5, 3, 6]],
      [[0, 5, 3, 6]],
      [[8, 13, 2, 3]],
      [[5, 13, 2, 3]],
    ],
  },
  // From above: the front legs and the back legs a pair of bent legs each side.
  crawler: {
    w: 17,
    h: 14,
    slots: [
      [[6, 0, 5, 3]],
      [[5, 4, 7, 10]],
      [[13, 4, 4, 1], [16, 5, 1, 3]],
      [[0, 4, 4, 1], [0, 5, 1, 3]],
      [[13, 9, 4, 1], [16, 10, 1, 3]],
      [[0, 9, 4, 1], [0, 10, 1, 3]],
    ],
  },
  // Side on, facing right; its two tail slots are the tail's two fins.
  fish: {
    w: 20,
    h: 9,
    slots: [
      [[14, 1, 6, 7]],
      [[4, 1, 9, 7]],
      [],
      [],
      [[0, 0, 3, 4]],
      [[0, 5, 3, 4]],
    ],
  },
  // A coiled body, the head up at the right, a claw under each coil, the tail's two slots its end.
  serpent: {
    w: 20,
    h: 15,
    slots: [
      [[15, 0, 5, 4]],
      [[7, 3, 8, 3], [3, 7, 12, 3]],
      [[13, 11, 2, 3]],
      [[9, 11, 2, 3]],
      [[0, 4, 3, 2], [0, 6, 2, 3]],
      [[4, 3, 2, 3]],
    ],
  },
  // A mass with a maw: only the head and the torso are parts.
  amorphous: {
    w: 14,
    h: 14,
    slots: [
      [[4, 0, 6, 4]],
      [[1, 5, 12, 8], [3, 4, 8, 1], [3, 13, 8, 1]],
      [],
      [],
      [],
      [],
    ],
  },
};

/** A part's tone: green while whole, turning amber down to half its hit points, red below; a destroyed part is not filled. */
export function bodyPartTone(theme: GuiTheme, part: BodyPartHealth): Rgb {
  const share = part.max > 0 ? Math.max(0, Math.min(1, part.hp / part.max)) : 0;
  if (share < 0.5) return theme.bad;
  return blend(theme.alert, theme.good, (share - 0.5) * 2);
}

/** The size in design units of a plan's figure (the humanoid's for a plan with none). */
export function figureSize(plan: string): { readonly w: number; readonly h: number } {
  const f = FIGURES[plan] ?? (FIGURES['humanoid'] as Figure);
  return { w: f.w, h: f.h };
}

/**
 * Draw a plan's figure in the px box (`x`, `y`, `w`, `h`), only the pixel rows from `clipTop` to
 * `clipBottom` (a mark draws its own row of the figure).
 */
export function drawBodyOutline(pen: Pen, theme: GuiTheme, box: { x: number; y: number; w: number; h: number }, clipTop: number, clipBottom: number, plan: string, parts: readonly (BodyPartHealth | null)[]): void {
  const f = FIGURES[plan] ?? (FIGURES['humanoid'] as Figure);
  // The outline takes a pixel each side, so the scale leaves room for it.
  const scale = Math.max(1, Math.floor(Math.min((box.w - 2) / f.w, (box.h - 2) / f.h)));
  const ox = box.x + Math.floor((box.w - f.w * scale) / 2);
  const oy = box.y + 1;
  const fill = (x: number, y: number, w: number, h: number, c: Rgb): void => {
    const top = Math.max(y, clipTop);
    const bottom = Math.min(y + h, clipBottom);
    if (bottom > top) pen.fill(x, top, w, bottom - top, c);
  };
  const px = (b: Box): [number, number, number, number] => [ox + b[0] * scale, oy + b[1] * scale, b[2] * scale, b[3] * scale];
  const shown = f.slots.map((boxes, k) => ({ boxes, part: parts[k] ?? null })).filter((s) => s.part !== null && s.boxes.length > 0);
  // Every part's outline first, so neighbouring parts keep a dark seam between them.
  for (const { boxes } of shown) {
    for (const b of boxes) {
      const [x, y, w, h] = px(b);
      fill(x - 1, y - 1, w + 2, h + 2, theme.outline);
    }
  }
  for (const { boxes, part } of shown) {
    const p = part as BodyPartHealth;
    for (const b of boxes) {
      const [x, y, w, h] = px(b);
      if (p.destroyed) {
        // A destroyed part: an empty socket, its edge dim.
        fill(x, y, w, h, theme.dim);
        fill(x + 1, y + 1, w - 2, h - 2, theme.trough);
        continue;
      }
      const tone = bodyPartTone(theme, p);
      fill(x, y, w, h, tone);
      fill(x, y, w, Math.max(1, Math.floor(scale / 2)), blend(tone, 0xffffff, 0.35));
      fill(x, y + h - 1, w, 1, blend(tone, theme.outline, 0.4));
    }
  }
}
