/** A piece of a cavern as worldgen lays one (`03` stage 6): air through its band, its ground one level under it. */
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { CAVERN_BANDS } from '@systems/terrain/api';
import type { TestWorld } from '../../scenarios/test-world';

export function cavernRoom(w: TestWorld, cavern: number, x0: number, x1: number, y0: number, y1: number): TileIndex[] {
  const [low, high] = CAVERN_BANDS[cavern] as readonly [number, number];
  const ground: TileIndex[] = [];
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
    for (let z = low; z <= high; z += 1) w.carve(w.index(x, y, z), TileKind.Open);
    const i = w.index(x, y, low - 1);
    w.carve(i, TileKind.Floor);
    ground.push(i);
  }
  return ground;
}
