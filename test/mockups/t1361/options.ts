/* eslint-disable @typescript-eslint/no-explicit-any -- mock-up code, not for master */
/**
 * T-1361 mock-up options (not for master): what each option does to the local map, as hooks the
 * patched generator calls (`patches.mjs`): `pools` after stage 2 (the columns), `fill` after the
 * water pass, `veg` after stage 9's vegetation (before the conversions, so reeds find the pools).
 */
import { Map3D, FluidType, TileFlag, TileKind } from '@core/map3d';
import { noise2 } from '@core/noise';
import { COL_LAKE, COL_RIVER, stageStream } from '@systems/terrain/generate/common';

export interface LookFlags {
  /** Desert: `bare` (no grass on sand), `tufts` (grass on a sparse share of sand, by patch). */
  readonly desert?: 'bare' | 'sand' | 'tufts';
  /** Wetland: the share of the surface's columns laid as pools (0 = none). */
  readonly pools?: number;
  /** Pool water level (1..7). */
  readonly poolLevel?: number;
  /** Wetland: mud (wet ground) on soil floors within this many tiles of a pool. */
  readonly wetRadius?: number;
  /** Wetland: no grass on the soil floors beside a pool (bare wet earth, mud). */
  readonly bog?: boolean;
}

const N8: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

export function install(flags: LookFlags): void {
  const marsh = new Set<number>();
  (globalThis as any).__t1361 = {
    // The renderer's bare outdoor soil drawn in one tone (no darker tile in four), for 'sand' and 'tufts'.
    smooth: flags.desert === 'sand' || flags.desert === 'tufts',
    pools(g: any): void {
      marsh.clear();
      const share = flags.pools ?? 0;
      if (g.spec.biome !== 'wetland' || share <= 0) return;
      const salt = stageStream(g.s, 'terrain.marsh').nextU32();
      const wet = (c: number): boolean => ((g.colFlags[c] as number) & (COL_RIVER | COL_LAKE)) !== 0;
      const cand: { c: number; score: number }[] = [];
      for (let y = 3; y < g.h - 3; y += 1) {
        for (let x = 3; x < g.w - 3; x += 1) {
          const c = y * g.w + x;
          if (wet(c) || g.rocky[c] === 1) continue;
          const h = g.heights[c] as number;
          // Contained: no side or corner neighbour lower, none wet.
          let ok = true;
          let around = 0;
          for (const [dx, dy] of N8) {
            const n = (y + dy) * g.w + x + dx;
            if ((g.heights[n] as number) < h || wet(n)) { ok = false; break; }
            around += (g.heights[n] as number) - h;
          }
          if (!ok) continue;
          // Hollows first: the patch field, raised where the neighbours stand higher.
          const score = noise2(salt, x, y, [7, 3], [0.7, 0.3]) + around * 25;
          cand.push({ c, score });
        }
      }
      let land = 0;
      for (let c = 0; c < g.w * g.h; c += 1) if (!wet(c)) land += 1;
      cand.sort((a, b) => b.score - a.score || a.c - b.c);
      const take = Math.min(cand.length, Math.round(land * share));
      for (let k = 0; k < take; k += 1) {
        const c = (cand[k] as { c: number }).c;
        const h = g.heights[c] as number;
        g.heights[c] = h - 1;
        g.waterTop[c] = h;
        g.colFlags[c] = (g.colFlags[c] as number) | COL_LAKE;
        marsh.add(c);
      }
    },
    fill(g: any): void {
      const level = flags.poolLevel ?? 3;
      for (const c of marsh) {
        const x = c % g.w;
        const y = Math.floor(c / g.w);
        const i = g.map.index(x, y, g.heights[c]);
        g.map.fluid[i] = Map3D.packFluid(level, FluidType.Water);
      }
    },
    veg(g: any): void {
      const map = g.map;
      const materials = g.registry.table('materials');
      if (g.spec.biome === 'desert' && flags.desert !== undefined) {
        const soil = (m: number): boolean => materials.byIndex(m)?.class === 'soil';
        const salt = stageStream(g.s, 'terrain.tufts').nextU32();
        for (let y = 0; y < g.h; y += 1) {
          for (let x = 0; x < g.w; x += 1) {
            const i = map.index(x, y, g.heights[y * g.w + x]);
            if (map.kindAt(i) !== TileKind.Floor || !soil(map.materialAt(i))) continue;
            // 'sand' and 'tufts': the top floor is sand everywhere (silt only below it).
            if (flags.desert !== 'bare') map.material[i] = materials.index('sand');
            const keep = flags.desert === 'tufts' && noise2(salt, x, y, [9, 3], [0.6, 0.4]) > 690;
            if (!keep) map.flags[i] = (map.flags[i] as number) & ~TileFlag.Grass;
          }
        }
      }
      if (g.spec.biome === 'wetland' && marsh.size > 0) {
        const r = flags.wetRadius ?? 0;
        for (let y = 0; y < g.h; y += 1) {
          for (let x = 0; x < g.w; x += 1) {
            const c = y * g.w + x;
            if (marsh.has(c)) continue;
            let d = 99;
            for (let dy = -r - 1; dy <= r + 1; dy += 1) {
              for (let dx = -r - 1; dx <= r + 1; dx += 1) {
                const nx = x + dx;
                const ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h) continue;
                if (marsh.has(ny * g.w + nx)) d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy)));
              }
            }
            const i = map.index(x, y, g.heights[c]);
            if (map.kindAt(i) !== TileKind.Floor) continue;
            if (d <= r) map.flags[i] = (map.flags[i] as number) | TileFlag.Mud;
            if (flags.bog === true && d <= 1) map.flags[i] = ((map.flags[i] as number) & ~TileFlag.Grass) | TileFlag.Mud;
          }
        }
      }
    },
  };
}
