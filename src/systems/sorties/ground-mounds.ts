/**
 * The ground of a barrow field: `02-systems/27-sorties.md` § The fight, *The barrow field*.
 *
 * Open grassland with three to six mounds on it, each as 03 § Barrows has them: five tiles square, green, a stone by it, and
 * a chamber three tiles square inside. A mound is dug open from the south. Drawn from the place's seed alone.
 */

import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { POCKET_H, POCKET_LEVELS, POCKET_W, type PocketMarks } from '@core/pocket';
import type { Registry } from '@core/registry';
import { RngStream, seedFor } from '@core/rng';
import type { TileIndex } from '@core/types';
import { DIG_MOUND } from './fight';
import { DARK, OUTSIDE, type Fall, type Ground, type Spot } from './ground-cave';

const LEVEL = 1;
const REACH = 2;
/** Where a mound may stand, near the party's way first. */
const PLOTS: readonly Spot[] = [{ x: 24, y: 24 }, { x: 11, y: 25 }, { x: 37, y: 25 }, { x: 18, y: 11 }, { x: 31, y: 11 }, { x: 7, y: 12 }, { x: 41, y: 12 }];

export function moundsGround(ground: { readonly seed: string; readonly mounds?: number; readonly marks?: PocketMarks }, registry: Registry): Ground {
  const map = new Map3D(POCKET_W, POCKET_H, POCKET_LEVELS);
  const rng = new RngStream(seedFor(ground.seed, 'places.ground'));
  const materials = registry.table<{ id: string }>('materials');
  const [soil, stone] = [materials.index('loam'), materials.index('granite')];
  map.kind.fill(TileKind.Wall);
  map.material.fill(stone);
  const last = POCKET_H - 1;
  const at = (x: number, y: number, z = LEVEL): TileIndex => map.index(x, y, z);
  const set = (x: number, y: number, z: number, kind: TileKind, flags: number, material: number): void => {
    const i = at(x, y, z);
    map.kind[i] = kind;
    map.flags[i] = flags;
    map.material[i] = material;
  };
  for (let y = 0; y <= last; y += 1) {
    for (let x = 0; x < POCKET_W; x += 1) {
      set(x, y, LEVEL, TileKind.Floor, OUTSIDE | TileFlag.Grass, soil);
      set(x, y, LEVEL + 1, TileKind.Open, OUTSIDE, soil);
    }
  }
  const falls: Fall[] = [];
  const chambers: TileIndex[][] = [];
  const plots = PLOTS.slice();
  for (let k = 0; k < (ground.mounds ?? 3) && plots.length > 0; k += 1) {
    const plot = plots.splice(rng.int(0, Math.min(3, plots.length - 1)), 1)[0] as Spot;
    const [x, y] = [plot.x + rng.int(-1, 1), plot.y + rng.int(-1, 1)];
    for (let dy = -REACH; dy <= REACH; dy += 1) {
      for (let dx = -REACH; dx <= REACH; dx += 1) {
        const inside = Math.max(Math.abs(dx), Math.abs(dy)) < REACH;
        set(x + dx, y + dy, LEVEL, inside ? TileKind.Floor : TileKind.Wall, inside ? DARK : TileFlag.Discovered, soil);
        set(x + dx, y + dy, LEVEL + 1, TileKind.Floor, OUTSIDE | TileFlag.Grass, soil);
      }
    }
    const door = at(x, y + REACH);
    if (ground.marks?.dug?.includes(k) === true) { map.kind[door] = TileKind.Floor; map.flags[door] = OUTSIDE; }
    set(x + (rng.int(0, 1) === 0 ? -REACH : REACH), y + REACH + 1, LEVEL, TileKind.Boulder, OUTSIDE, stone);
    falls.push({ tiles: [door], stand: [at(x, y + REACH + 1), at(x - 1, y + REACH + 1), at(x + 1, y + REACH + 1)], work: DIG_MOUND, opens: 'mound' });
    const round: TileIndex[] = [];
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (dx !== 0 || dy !== 0) round.push(at(x + dx, y + dy));
    chambers.push([at(x, y), ...round]);
  }
  return {
    map,
    edge: at(24, last),
    camp: at(24, last - 4),
    way: [at(24, last - 12)],
    goal: at(24, 18),
    posts: chambers.map((c) => c[0] as TileIndex),
    spots: { chamber: chambers.flat() },
    veins: [], falls, chambers,
  };
}
