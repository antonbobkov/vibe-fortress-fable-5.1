/** `pow2` of `core/power.ts`: the same bits in every browser, and those of Node 22's own `2 ** y`, so that no hash the tests keep moves. */

import { describe, expect, it } from 'vitest';
import { pow2 } from '@core/power';

describe('pow2', () => {
  it('has these digits, whatever the engine', () => {
    // The second, the fourth and the fifth are one off the nearest number there is, as Node 22 has them.
    expect([-2.205, -4.515, -5.565, -0.756, -0.5, 0.3].map(pow2)).toEqual([
      0.21688467178801699, 0.043737058299849876, 0.02112360676606446, 0.5921358059268162, 0.7071067811865475, 1.2311444133449163,
    ]);
    // A sum over the bits of every hour a thought of up to a week may have.
    const bits = new DataView(new ArrayBuffer(8));
    let sum = 0x811c9dc5;
    for (const hours of [6, 8, 12, 18, 24, 48, 72, 96, 120, 168]) {
      for (let tick = 0; tick <= hours * 50; tick += 1) {
        bits.setFloat64(0, pow2(-(tick / 50) / (hours / 3)));
        for (let k = 0; k < 8; k += 1) sum = Math.imul(sum ^ bits.getUint8(k), 0x01000193) >>> 0;
      }
    }
    expect(sum).toBe(2440849170);
  });

  it('is exact where the answer is, and right to fifteen digits elsewhere', () => {
    for (let k = -40; k <= 40; k += 1) expect(pow2(k)).toBe(k < 0 ? 1 / Number(1n << BigInt(-k)) : Number(1n << BigInt(k)));
    for (let y = -30; y < 30; y += 0.0137) expect(Math.abs(pow2(y) ** 2 / pow2(2 * y) - 1)).toBeLessThan(2e-15);
  });

  it('is 0 for an age past all counting, and refuses what it cannot do', () => {
    expect(pow2(-1e6)).toBe(0);
    expect(() => pow2(Number.NaN)).toThrow(RangeError);
    expect(() => pow2(1001)).toThrow(RangeError);
  });
});
