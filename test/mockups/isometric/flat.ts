/**
 * T-921 styles: the things of the flat-shaded styles (low-poly, blueprint), built of plain boxes so
 * they scale with the geometry and take one colour a face: trees as a trunk and stacked crowns,
 * creatures as a body and a head, shrubs, saplings and crops as small blocks.
 */

import { type Projection, solidBox } from './iso';
import { hash01, mix, type Raster, type Rgb, shade } from './raster';
import type { CreatureInfo } from './world-model';

export function flatTree(r: Raster, p: Projection, u: number, v: number, z: number, leaf: Rgb, trunk: Rgb, conifer: boolean, seed: number, alpha = 1): void {
  solidBox(r, p, { u: u + 0.44, v: v + 0.44, z, du: 0.12, dv: 0.12, dz: conifer ? 0.35 : 0.6 }, trunk, alpha);
  if (conifer) {
    const tiers: readonly (readonly [number, number, number])[] = [[0.78, 0.35, 0.45], [0.56, 0.75, 0.4], [0.34, 1.1, 0.4], [0.14, 1.45, 0.3]];
    for (const [w, h, dz] of tiers) solidBox(r, p, { u: u + 0.5 - w / 2, v: v + 0.5 - w / 2, z: z + h, du: w, dv: w, dz }, leaf, alpha);
    return;
  }
  const big = 0.62 + hash01(seed) * 0.16;
  solidBox(r, p, { u: u + 0.5 - big / 2, v: v + 0.5 - big / 2, z: z + 0.6, du: big, dv: big, dz: 0.55 }, leaf, alpha);
  solidBox(r, p, { u: u + 0.32, v: v + 0.3, z: z + 1.15, du: 0.38, dv: 0.38, dz: 0.3 }, shade(leaf, 1.1), alpha);
}

export function flatShrub(r: Raster, p: Projection, u: number, v: number, z: number, leaf: Rgb, alpha = 1): void {
  solidBox(r, p, { u: u + 0.28, v: v + 0.28, z, du: 0.44, dv: 0.44, dz: 0.3 }, leaf, alpha);
}

export function flatSapling(r: Raster, p: Projection, u: number, v: number, z: number, leaf: Rgb, alpha = 1): void {
  solidBox(r, p, { u: u + 0.45, v: v + 0.45, z, du: 0.1, dv: 0.1, dz: 0.25 }, 0x6a5030, alpha);
  solidBox(r, p, { u: u + 0.38, v: v + 0.38, z: z + 0.25, du: 0.24, dv: 0.24, dz: 0.16 }, leaf, alpha);
}

export function flatCrop(r: Raster, p: Projection, u: number, v: number, z: number, stage: number, alpha = 1): void {
  const h = 0.06 + stage * 0.06;
  for (const a of [0.2, 0.5, 0.8]) solidBox(r, p, { u: u + a - 0.06, v: v + 0.2, z, du: 0.12, dv: 0.6, dz: h }, stage >= 3 ? 0xd8c050 : 0x6aa050, alpha);
}

const TUNICS: readonly Rgb[] = [0x6a7a4a, 0x8a5a3a, 0x5a6a8a, 0x7a5a7a, 0x9a8a6a];
const HATS: readonly Rgb[] = [0xa04a3a, 0x3a6a9a, 0x4a8a4a, 0x9a7a3a];

/** A creature as two or three boxes standing in cell (u, v, z). */
export function flatCreature(r: Raster, p: Projection, u: number, v: number, z: number, c: CreatureInfo, alpha = 1): void {
  const pick = <T>(list: readonly T[], salt: number): T => list[Math.floor(hash01(c.id, salt) * list.length)] as T;
  if (c.cls === 'dwarf') {
    const body = c.soldier ? 0x8a929a : pick(TUNICS, 3);
    solidBox(r, p, { u: u + 0.36, v: v + 0.36, z, du: 0.28, dv: 0.28, dz: 0.34 }, body, alpha);
    solidBox(r, p, { u: u + 0.38, v: v + 0.38, z: z + 0.34, du: 0.24, dv: 0.24, dz: 0.18 }, 0xe0a878, alpha);
    solidBox(r, p, { u: u + 0.36, v: v + 0.36, z: z + 0.52, du: 0.28, dv: 0.28, dz: 0.08 }, c.soldier ? 0xc0c8d0 : pick(HATS, 1), alpha);
    solidBox(r, p, { u: u + 0.6, v: v + 0.4, z: z + 0.22, du: 0.05, dv: 0.2, dz: 0.14 }, 0x8a5a2a, alpha);
    return;
  }
  if (c.cls === 'hostile' && c.size < 100) {
    solidBox(r, p, { u: u + 0.34, v: v + 0.34, z, du: 0.32, dv: 0.32, dz: 0.5 }, mix(c.color, 0x3a2a4a, 0.5), alpha);
    solidBox(r, p, { u: u + 0.34, v: v + 0.34, z: z + 0.26, du: 0.32, dv: 0.32, dz: 0.06 }, 0x9a2a2a, alpha);
    solidBox(r, p, { u: u + 0.37, v: v + 0.37, z: z + 0.5, du: 0.26, dv: 0.26, dz: 0.2 }, 0x2a2232, alpha);
    return;
  }
  const big = Math.min(0.8, 0.3 + c.size / 300);
  const col = c.cls === 'hostile' ? mix(c.color, 0x3a2a4a, 0.4) : c.color;
  solidBox(r, p, { u: u + 0.5 - big / 2, v: v + 0.5 - big / 4, z: z + big * 0.25, du: big, dv: big / 2, dz: big * 0.4 }, col, alpha);
  solidBox(r, p, { u: u + 0.5 + big / 2 - 0.05, v: v + 0.5 - big / 6, z: z + big * 0.5, du: big / 3, dv: big / 3, dz: big / 3 }, shade(col, 1.1), alpha);
  for (const lu of [0.5 - big / 2 + 0.03, 0.5 + big / 2 - 0.1]) solidBox(r, p, { u: u + lu, v: v + 0.5, z, du: 0.07, dv: 0.07, dz: big * 0.25 }, shade(col, 0.7), alpha);
}
