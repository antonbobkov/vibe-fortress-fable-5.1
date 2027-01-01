/**
 * Powers of two that come out the same to the last bit in every browser (`01-architecture/architecture-overview.md`
 * § Determinism rules).
 *
 * The language leaves the last digits of `**` and of the functions of `Math` (`hypot`, `exp`, `sin`) to the browser, and
 * they differ from one to the next. Sums, products and divisions are the same everywhere, and this is made of them alone.
 *
 * It is the power of Sun's fdlibm (`e_pow.c`) for the base 2, as Node 22 has it: with its second bracket in the
 * line of `r`, which is not Sun's. So the world hashes that the tests keep stay as they were.
 *
 * fdlibm: Copyright (C) 2004 by Sun Microsystems, Inc. All rights reserved. Permission to use, copy, modify, and
 * distribute this software is freely granted, provided that this notice is preserved.
 */

const LN2 = 6.93147180559945286227e-1;
const LN2_HIGH = 6.93147182464599609375e-1;
const LN2_LOW = -1.90465429995776804525e-9;
const P1 = 1.66666666666666019037e-1;
const P2 = -2.77777777770155933842e-3;
const P3 = 6.61375632143793436117e-5;
const P4 = -1.65339022054652515390e-6;
const P5 = 4.13813679705723846039e-8;

const bits = new DataView(new ArrayBuffer(8));
/** `x` without the lower half of its 64 bits, so that its product with another such is exact. */
function upper(x: number): number {
  bits.setFloat64(0, x);
  bits.setUint32(4, 0);
  return bits.getFloat64(0);
}

/** 2 to the power of `y`, for `y` up to 1000; below -1000 it is 0. */
export function pow2(y: number): number {
  if (y < -1000) return 0;
  if (!(y <= 1000)) throw new RangeError(`pow2: ${y}`);
  const high = upper(y);
  const low = y - high;
  const whole = Math.abs(high) > 0.5 ? Math.trunc(high + Math.sign(high) * 0.5) : 0;
  const part = high - whole;
  const t = upper(low + part);
  const u = t * LN2_HIGH;
  const v = (low - (t - part)) * LN2 + t * LN2_LOW;
  const z = u + v;
  const w = v - (z - u);
  const s = z * z;
  const c = z - s * (P1 + s * (P2 + s * (P3 + s * (P4 + s * P5))));
  const r = (z * c) / (c - 2 - (w + z * w));
  let out = 1 - (r - z);
  for (let k = whole; k > 0; k -= 1) out *= 2;
  for (let k = whole; k < 0; k += 1) out /= 2;
  return out;
}
