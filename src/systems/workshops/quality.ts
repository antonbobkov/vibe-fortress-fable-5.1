import type { RngStream } from '@core/rng';
import type { Quality } from '@core/types';
import { QUALITY_PER_LEVEL, QUALITY_PER_LEVEL_ABOVE, QUALITY_STEEP_LEVEL } from './constants';

/** `12` § Quality; `economy.md` § Workshop operation. */
export function qualityForRoll(level: number, draw: number): Quality {
  const steep = Math.min(level, QUALITY_STEEP_LEVEL);
  return tierOf(steep * QUALITY_PER_LEVEL + (level - steep) * QUALITY_PER_LEVEL_ABOVE + draw);
}

/** An idea's quality: every level of its maker counts whole (`10` § Inspiration). */
export function qualityForIdea(level: number, draw: number): Quality {
  return tierOf(level * QUALITY_PER_LEVEL + draw);
}

function tierOf(roll: number): Quality {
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

/** The mean quality a crafter of this level rolls: 0.27 for one who never did it, 3.5 for a legend. */
export function meanQuality(level: number): number {
  let sum = 0;
  for (let draw = 0; draw <= DRAW_MAX; draw += 1) sum += qualityForRoll(level, draw);
  return sum / (DRAW_MAX + 1);
}
