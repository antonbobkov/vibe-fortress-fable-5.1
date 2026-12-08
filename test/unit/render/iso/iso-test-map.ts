/** A hand-made map for the graphical mode's math tests: every tile discovered and open unless set. */

import { TileFlag, TileKind } from '@core/map3d';
import type { CutMap } from '@render/iso/cut';
import type { IsoCamera } from '@render/iso/camera';
import type { Turn } from '@render/iso/projection';

export class IsoTestMap implements CutMap {
  readonly kinds: Uint8Array;
  readonly flags: Uint16Array;
  readonly fluids: Uint8Array;
  readonly glass = new Set<number>();

  constructor(
    readonly w: number,
    readonly h: number,
    readonly d: number,
  ) {
    this.kinds = new Uint8Array(w * h * d).fill(TileKind.Open);
    this.flags = new Uint16Array(w * h * d).fill(TileFlag.Discovered);
    this.fluids = new Uint8Array(w * h * d);
  }

  index(x: number, y: number, z: number): number {
    return (z * this.h + y) * this.w + x;
  }

  inBounds(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.h && z < this.d;
  }

  kindAt(i: number): TileKind {
    return this.kinds[i] as TileKind;
  }

  flagsAt(i: number): number {
    return this.flags[i] ?? 0;
  }

  fluidAt(i: number): number {
    return this.fluids[i] ?? 0;
  }

  isGlass(i: number): boolean {
    return this.glass.has(i);
  }

  set(x: number, y: number, z: number, kind: TileKind): this {
    this.kinds[this.index(x, y, z)] = kind;
    return this;
  }

  /** Fills a box (inclusive) with one kind. */
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, kind: TileKind): this {
    for (let z = z0; z <= z1; z += 1) for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) this.set(x, y, z, kind);
    return this;
  }

  hide(x: number, y: number, z: number): this {
    const i = this.index(x, y, z);
    this.flags[i] = (this.flags[i] ?? 0) & ~TileFlag.Discovered;
    return this;
  }

  glassFloor(x: number, y: number, z: number): this {
    this.set(x, y, z, TileKind.Floor);
    this.glass.add(this.index(x, y, z));
    return this;
  }

  water(x: number, y: number, z: number, level: number): this {
    this.fluids[this.index(x, y, z)] = level;
    return this;
  }

  /** Solid rock up to `top − 1`, a floor on level `top`, open air above. */
  static ground(w: number, h: number, d: number, top: number): IsoTestMap {
    const m = new IsoTestMap(w, h, d);
    m.fill(0, 0, 0, w - 1, h - 1, top - 1, TileKind.Wall);
    m.fill(0, 0, top, w - 1, h - 1, top, TileKind.Floor);
    return m;
  }
}

export const ALL_TURNS: readonly Turn[] = [0, 1, 2, 3];

/** The screen px of the middle of a tile's top surface: a block's top on plane `z + 1`, a floor's on `z`. */
export function topMiddle(camera: IsoCamera, x: number, y: number, plane: number): { x: number; y: number } {
  return camera.screenOf(x + 0.5, y + 0.5, plane);
}
