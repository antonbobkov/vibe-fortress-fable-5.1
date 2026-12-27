import type { RngStream } from '@core/rng';
import type { Quality } from '@core/types';

/** `12` § Quality: what a level adds to the roll, up to `QUALITY_STEEP_LEVEL` and above it. */
const QUALITY_PER_LEVEL = 5;
const QUALITY_PER_LEVEL_ABOVE = 2;
const QUALITY_STEEP_LEVEL = 10;

/** `12` § Quality; `economy.md` § Workshop operation. */
export function qualityForRoll(level: number, draw: number): Quality {
  const steep = Math.min(level, QUALITY_STEEP_LEVEL);
  const roll = steep * QUALITY_PER_LEVEL + (level - steep) * QUALITY_PER_LEVEL_ABOVE + draw;
  return (roll < 30 ? 0 : roll < 55 ? 1 : roll < 75 ? 2 : roll < 90 ? 3 : roll < 105 ? 4 : 5) as Quality;
}

/** The roll's draw is `rng.int(0, 40)`: 40 is its highest. */
const DRAW_MAX = 40;

export function rollQuality(level: number, rng: Pick<RngStream, 'int'>): Quality {
  return qualityForRoll(level, rng.int(0, DRAW_MAX));
}

/** The best quality a crafter of this level can roll: its highest draw (`10` § The Thane's whim). */
export function bestQuality(level: number): Quality {
  return qualityForRoll(level, DRAW_MAX);
}

/** The mean quality a crafter of this level rolls: 0.27 for one who never did it, 4.4 for a legend. */
export function meanQuality(level: number): number {
  let sum = 0;
  for (let draw = 0; draw <= DRAW_MAX; draw += 1) sum += qualityForRoll(level, draw);
  return sum / (DRAW_MAX + 1);
}
