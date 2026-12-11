/**
 * T-921: the isometric renderer of the mock. It draws an {@link IsoWorld} inside a box of tiles
 * and levels, from one of four camera turns, back to front:
 *
 * - every drawable gets the key `u + v + z` of the cell it stands in (a tree, which reaches into
 *   the level above, takes its top cell's key and draws before that key's blocks), and within a
 *   cell the floor, the zone's border, items, the building and the creatures draw in that order;
 * - a solid block draws only when one of its three visible faces is open;
 * - a face whose neighbour is solid but outside the box (cut away above `zMax`, or in front of the
 *   box's sides) is drawn as a section: the material, darkened and hatched, so a cut reads as a cut;
 * - levels below `focusZ` are drawn into a fog, one step a level;
 * - levels from `zMax + 1` to `ghostTo` are drawn apart, only what was built or dug there and who
 *   stands there, and laid over the picture faint and outlined (the ghosts of the levels above).
 */

import { isSolidBottomed, TileFlag, TileKind } from '@core/map3d';
import { BASIS, drawBox, type Face, K, lit, project, type Projection, TH, TW, ZH } from './iso';
import { hash01, mix, Raster, type Rgb, shade } from './raster';
import { drawBuildingPart, drawCreature, drawCrop, drawItems, drawSapling, drawShrub, drawTree, scaledSprite } from './sprites';
import { flatCreature, flatCrop, flatSapling, flatShrub, flatTree } from './flat';
import { has, type IsoWorld } from './world-model';

export type Turn = 0 | 1 | 2 | 3;

export interface IsoView {
  /** The box of world tiles drawn, inclusive. */
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly zMin: number;
  /** The top level drawn: everything above is cut away. */
  readonly zMax: number;
  /** Quarter turns of the camera. */
  readonly turn?: Turn;
  /** Levels below this one are drawn into a fog. */
  readonly focusZ?: number;
  /** Levels zMax + 1 … ghostTo are drawn as ghosts. */
  readonly ghostTo?: number;
  /** The level at screen height zero; zMin by default. Exploded views share one. */
  readonly zRef?: number;
  /** The highest level the canvas makes room for; exploded views share one. */
  readonly zHead?: number;
  /** Pixels round the drawing. */
  readonly pad?: number;
  /** Flat shading: one colour a face, no texture; trees and creatures as boxes (the flat styles). */
  readonly flat?: boolean;
  /** Keep each pixel's surface point (`Raster.pos`) for a style's lighting or line work. */
  readonly buffers?: boolean;
  /** Return the ghosts apart (`IsoPicture.ghost`) instead of laying them over the picture. */
  readonly deferGhost?: boolean;
}

export interface IsoPicture {
  readonly raster: Raster;
  readonly proj: Projection;
  /** The screen point of a world point (tile corner at x, y; level z). */
  screenOf(x: number, y: number, z: number): { x: number; y: number };
  /** The world tile of a view cell, and whether a view cell lies in the drawn box. */
  worldOf(u: number, v: number): [number, number];
  viewOf(x: number, y: number): [number, number];
  inBox(u: number, v: number, z: number): boolean;
  /** The ghosts of the levels above, when deferred; and the stair shafts through them. */
  readonly ghost: Raster | null;
  readonly shafts: readonly { a: { x: number; y: number }; b: { x: number; y: number } }[];
}

export interface GhostLook {
  readonly fill: Rgb;
  readonly fillAlpha: number;
  readonly edge: Rgb;
  readonly edgeAlpha: number;
  readonly shaft: Rgb;
}

export const GHOST_LOOK: GhostLook = { fill: 0x9ad0f0, fillAlpha: 0.28, edge: 0xbfe8ff, edgeAlpha: 0.75, shaft: 0xffd070 };

/** Lay ghosts over a picture: a faint fill, a bright outline, and a dashed line up each stair shaft. */
export function composeGhost(out: Raster, ghost: Raster, shafts: IsoPicture['shafts'], look: GhostLook = GHOST_LOOK): void {
  for (let y = 0; y < ghost.height; y += 1) {
    for (let x = 0; x < ghost.width; x += 1) {
      const g = ghost.get(x, y);
      if (g.a === 0) continue;
      const edge = ghost.get(x - 1, y).a === 0 || ghost.get(x + 1, y).a === 0 || ghost.get(x, y - 1).a === 0 || ghost.get(x, y + 1).a === 0;
      if (edge) out.set(x, y, look.edge, look.edgeAlpha);
      else out.set(x, y, mix(g.c, look.fill, 0.45), look.fillAlpha);
    }
  }
  for (const { a, b } of shafts) for (let dx = 0; dx < Math.max(2, K * 2); dx += 1) out.line(a.x + dx, a.y, b.x + dx, b.y, look.shaft, 0.95, 3 * K);
}

const FOG: Rgb = 0x12161e;
/** The cut plane's colour. */
const CUT: Rgb = 0x2a303c;
const FOG_STEP = 0.7;

const ZONE_COLORS: Readonly<Record<string, Rgb>> = {
  stockpile: 0xd8c070, farm_plot: 0x9a7a3a, bedroom: 0xb090e0, dining_hall: 0xf0c050, hearth_hall: 0xff9040,
  hospital: 0xf06060, barracks: 0xa0b0c0, tomb: 0x808080, dump: 0xa09030, meeting_area: 0x60c0a0, archery_range: 0xc0a080,
};

/** Is a tile a solid block for the drawing (it hides what is behind it). */
function solidKind(k: TileKind): boolean {
  return k === TileKind.Wall;
}

export function renderIso(world: IsoWorld, view: IsoView): IsoPicture {
  return new Renderer(world, view).render();
}

class Renderer {
  readonly turn: Turn;
  readonly U: number;
  readonly V: number;
  readonly proj: Projection;
  readonly raster: Raster;
  readonly zTop: number;
  readonly flat: boolean;
  private ghostLayer: Raster | null = null;
  private shafts: { a: { x: number; y: number }; b: { x: number; y: number } }[] = [];

  constructor(readonly world: IsoWorld, readonly view: IsoView) {
    this.flat = view.flat === true;
    this.turn = view.turn ?? 0;
    const wx = view.x1 - view.x0 + 1, wy = view.y1 - view.y0 + 1;
    this.U = this.turn % 2 === 0 ? wx : wy;
    this.V = this.turn % 2 === 0 ? wy : wx;
    const pad = view.pad ?? 24;
    const zRef = view.zRef ?? view.zMin;
    this.zTop = Math.max(view.zMax, view.ghostTo ?? view.zMax, view.zHead ?? view.zMax);
    if (BASIS === null) {
      const ox = pad + this.V * (TW / 2);
      const oy = pad + (this.zTop - zRef + 3) * ZH;
      this.proj = { ox, oy, zRef, k: K };
      const width = (this.U + this.V) * (TW / 2) + 2 * pad;
      const height = oy + (this.U + this.V) * (TH / 2) + (zRef - view.zMin + 2) * ZH + pad;
      this.raster = new Raster(width, height);
    } else {
      // A general projection: the canvas holds the box's corners, three levels of head room and two below.
      const b = BASIS;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const u of [0, this.U]) for (const v of [0, this.V]) for (const z of [view.zMin - 2, this.zTop + 3]) {
        const sx = u * b.ax + v * b.bx + (z - zRef) * b.cx, sy = u * b.ay + v * b.by + (z - zRef) * b.cy;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      this.proj = { ox: pad - x0, oy: pad - y0, zRef, k: K, b };
      this.raster = new Raster(Math.ceil(x1 - x0) + 2 * pad, Math.ceil(y1 - y0) + 2 * pad);
    }
    if (view.buffers === true) this.raster.enablePos();
  }

  /** The world tile of a view cell. */
  worldOf(u: number, v: number): [number, number] {
    const { x0, y0, x1, y1 } = this.view;
    switch (this.turn) {
      case 0: return [x0 + u, y0 + v];
      case 1: return [x0 + v, y1 - u];
      case 2: return [x1 - u, y1 - v];
      case 3: return [x1 - v, y0 + u];
      default: return [x0 + u, y0 + v];
    }
  }

  viewOf(x: number, y: number): [number, number] {
    const { x0, y0, x1, y1 } = this.view;
    switch (this.turn) {
      case 0: return [x - x0, y - y0];
      case 1: return [y1 - y, x - x0];
      case 2: return [x1 - x, y1 - y];
      case 3: return [y - y0, x1 - x];
      default: return [x - x0, y - y0];
    }
  }

  inBox(u: number, v: number, z: number): boolean {
    return u >= 0 && v >= 0 && u < this.U && v < this.V && z >= this.view.zMin && z <= this.view.zMax;
  }

  /** A view cell is solid in the world (whether or not it is drawn). */
  solidAt(u: number, v: number, z: number): boolean {
    const [x, y] = this.worldOf(u, v);
    return this.world.inBounds(x, y, z) && solidKind(this.world.kind(x, y, z));
  }

  render(): IsoPicture {
    const items: { key: number; sub: number; seq: number; draw: () => void }[] = [];
    let seq = 0;
    const push = (key: number, sub: number, draw: () => void): void => {
      items.push({ key, sub, seq, draw });
      seq += 1;
    };
    const { zMin, zMax } = this.view;
    for (let z = zMin; z <= zMax; z += 1) {
      for (let v = 0; v < this.V; v += 1) {
        for (let u = 0; u < this.U; u += 1) this.cell(u, v, z, push, this.raster, 1);
      }
    }
    items.sort((a, b) => a.key - b.key || a.sub - b.sub || a.seq - b.seq);
    for (const it of items) it.draw();
    if (this.view.ghostTo !== undefined && this.view.ghostTo > zMax) {
      this.ghosts();
      if (this.view.deferGhost !== true && this.ghostLayer !== null) composeGhost(this.raster, this.ghostLayer, this.shafts);
    }
    return {
      raster: this.raster,
      proj: this.proj,
      ghost: this.view.deferGhost === true ? this.ghostLayer : null,
      shafts: this.shafts,
      worldOf: (u: number, v: number) => this.worldOf(u, v),
      viewOf: (x: number, y: number) => this.viewOf(x, y),
      inBox: (u: number, v: number, z: number) => this.inBox(u, v, z),
      screenOf: (x: number, y: number, z: number) => {
        const [u, v] = this.viewOf(x, y);
        return project(this.proj, u, v, z);
      },
    };
  }

  /** The ghosts of the levels above the cut: built things, dug things and creatures, faint and outlined. */
  private ghosts(): void {
    const ghost = new Raster(this.raster.width, this.raster.height);
    const items: { key: number; sub: number; seq: number; draw: () => void }[] = [];
    let seq = 0;
    const push = (key: number, sub: number, draw: () => void): void => {
      items.push({ key, sub, seq, draw });
      seq += 1;
    };
    const top = this.view.ghostTo ?? this.view.zMax;
    for (let z = this.view.zMax + 1; z <= top; z += 1) {
      for (let v = 0; v < this.V; v += 1) {
        for (let u = 0; u < this.U; u += 1) {
          const [x, y] = this.worldOf(u, v);
          if (!this.world.inBounds(x, y, z) || !this.ghostable(x, y, z)) continue;
          this.cell(u, v, z, push, ghost, 1, true);
        }
      }
    }
    items.sort((a, b) => a.key - b.key || a.sub - b.sub || a.seq - b.seq);
    for (const it of items) it.draw();
    this.ghostLayer = ghost;
    // The stairs above the cut: a line up each shaft, so the way up reads at a glance.
    for (let z = this.view.zMax; z < top; z += 1) {
      for (let v = 0; v < this.V; v += 1) {
        for (let u = 0; u < this.U; u += 1) {
          const [x, y] = this.worldOf(u, v);
          if (!this.world.inBounds(x, y, z + 1)) continue;
          const lower = this.world.kind(x, y, z), upper = this.world.kind(x, y, z + 1);
          const goesUp = lower === TileKind.StairsUp || lower === TileKind.StairsUpDown;
          const comesDown = upper === TileKind.StairsDown || upper === TileKind.StairsUpDown;
          if (!goesUp || !comesDown) continue;
          this.shafts.push({ a: project(this.proj, u + 0.5, v + 0.5, z + 0.2), b: project(this.proj, u + 0.5, v + 0.5, z + 1.2) });
        }
      }
    }
  }

  /** What of a level above the cut is drawn as a ghost: not the plain rock and soil. */
  private ghostable(x: number, y: number, z: number): boolean {
    const w = this.world;
    const k = w.kind(x, y, z);
    const f = w.flags(x, y, z);
    if (has(f, TileFlag.Constructed)) return true;
    if (w.building(x, y, z) !== null) return true;
    if (w.creatures(x, y, z).length > 0) return true;
    if (k === TileKind.StairsUp || k === TileKind.StairsDown || k === TileKind.StairsUpDown) return true;
    // A dug floor below the ground (not the open surface).
    if (k === TileKind.Floor && !has(f, TileFlag.Outdoor) && z < w.surfaceZ(x, y)) return true;
    return false;
  }

  /** Fog for a level below the focus. */
  private fogged(c: Rgb, z: number): Rgb {
    const f = this.view.focusZ;
    if (f === undefined || z >= f) return c;
    const t = Math.pow(FOG_STEP, f - z);
    return mix(FOG, c, t);
  }

  private cell(
    u: number, v: number, z: number,
    push: (key: number, sub: number, draw: () => void) => void,
    r: Raster, alpha: number, ghost = false,
  ): void {
    const w = this.world;
    const [x, y] = this.worldOf(u, v);
    if (!w.inBounds(x, y, z)) return;
    const k = w.kind(x, y, z);
    const p = this.proj;
    const key = u + v + z;
    const flags = w.flags(x, y, z);
    const fog = (c: Rgb): Rgb => this.fogged(c, z);
    const seed = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);

    if (solidKind(k)) {
      const inside = (du: number, dv: number, dz: number): boolean => ghost
        ? this.ghostSolid(u + du, v + dv, z + dz)
        : this.inBox(u + du, v + dv, z + dz) && this.solidAt(u + du, v + dv, z + dz);
      const openTop = !inside(0, 0, 1), openU = !inside(1, 0, 0), openV = !inside(0, 1, 0);
      if (!openTop && !openU && !openV) return;
      // A face is a section when the world goes on, solid, beyond the box.
      const cut = (du: number, dv: number, dz: number): boolean => !ghost && this.solidAt(u + du, v + dv, z + dz) && !this.inBox(u + du, v + dv, z + dz);
      // A top under a floor cut away above is a cut too: that floor is not this level's.
      const floorCut = (): boolean => {
        if (ghost || this.inBox(u, v, z + 1) || !w.inBounds(x, y, z + 1)) return false;
        return isSolidBottomed(w.kind(x, y, z + 1));
      };
      const sec: Record<Face, boolean> = { top: cut(0, 0, 1) || floorCut(), u: cut(1, 0, 0), v: cut(0, 1, 0) };
      const shader = this.blockShader(x, y, z, u, v, sec, fog);
      push(key, 1, () => drawBox(r, p, { u, v, z, du: 1, dv: 1, dz: 1 }, shader, alpha, { top: openTop, u: openU, v: openV }));
      return;
    }

    // Everything else stands on the cell's floor.
    const below = this.world.inBounds(x, y, z - 1) && solidKind(this.world.kind(x, y, z - 1));
    const ground = (top: Rgb | null, thick: number): void => {
      if (top === null) return;
      push(key, 2, () => this.floorSlab(r, u, v, z, x, y, top, thick, alpha, fog, flags));
    };
    const surfaceColor = (): Rgb => this.groundColor(x, y, z, flags);
    const center = project(p, u + 0.5, v + 0.5, z);
    switch (k) {
      case TileKind.Open:
        break;
      case TileKind.Floor:
        ground(surfaceColor(), below ? 0 : 0.2);
        break;
      case TileKind.Ramp:
        push(key, 2, () => this.ramp(r, u, v, z, x, y, surfaceColor(), alpha, fog, flags));
        break;
      case TileKind.StairsUp:
      case TileKind.StairsDown:
      case TileKind.StairsUpDown:
        push(key, 2, () => this.stairs(r, u, v, z, x, y, k, alpha, fog, below));
        // A ghost stair is a shaft through its level, so a stair through solid rock reads as a column.
        if (ghost) push(key, 3, () => drawBox(r, p, { u: u + 0.25, v: v + 0.25, z, du: 0.5, dv: 0.5, dz: 1 }, (face) => lit(face, 0xc8a050), alpha));
        break;
      case TileKind.Fortification: {
        const c = w.color(x, y, z);
        push(key, 1, () => drawBox(r, p, { u, v, z, du: 1, dv: 1, dz: 1 }, (face, a, b) => {
          const slit = face !== 'top' && Math.abs(a - 0.5) < 0.09 && b > 0.2 && b < 0.75;
          const merlon = face === 'top' && (Math.abs(a - 0.5) < 0.15 || Math.abs(b - 0.5) < 0.15);
          let col = this.flat ? lit(face, c) : this.brick(face, a, b, c, x, y, z);
          if (slit) col = 0x101010;
          if (merlon) col = shade(col, 0.6);
          return fog(col);
        }, alpha));
        break;
      }
      case TileKind.Tree: {
        ground(surfaceColor(), below ? 0 : 0.2);
        const pl = w.plant(x, y, z);
        const trunk = w.color(x, y, z);
        const leaf = fog(pl.color), bark = fog(mix(trunk, 0x5a3a20, 0.3));
        push(key + 1, 0, () => this.flat
          ? flatTree(r, p, u, v, z, leaf, bark, pl.conifer, seed, alpha)
          : scaledSprite(r, center.x, center.y, (t, ax, ay) => drawTree(t, ax, ay, leaf, bark, pl.conifer, seed, alpha)));
        break;
      }
      case TileKind.Shrub:
        ground(surfaceColor(), below ? 0 : 0.2);
        push(key, 5, () => this.flat
          ? flatShrub(r, p, u, v, z, fog(w.plant(x, y, z).color), alpha)
          : scaledSprite(r, center.x, center.y, (t, ax, ay) => drawShrub(t, ax, ay, fog(w.plant(x, y, z).color), seed, alpha)));
        break;
      case TileKind.Sapling:
        ground(surfaceColor(), below ? 0 : 0.2);
        push(key, 5, () => this.flat
          ? flatSapling(r, p, u, v, z, fog(w.plant(x, y, z).color), alpha)
          : scaledSprite(r, center.x, center.y, (t, ax, ay) => drawSapling(t, ax, ay, fog(w.plant(x, y, z).color), alpha)));
        break;
      case TileKind.Boulder: {
        ground(surfaceColor(), below ? 0 : 0.2);
        const c = w.color(x, y, z);
        push(key, 5, () => drawBox(r, p, { u: u + 0.2, v: v + 0.2, z, du: 0.6, dv: 0.6, dz: 0.45 }, (face, a, b) => {
          if (this.flat) return fog(lit(face, c));
          const n = hash01(seed, Math.floor(a * 6), Math.floor(b * 6));
          const round = face === 'top' ? 1 - Math.hypot(a - 0.4, b - 0.4) * 0.5 : 1 - b * 0.3;
          return fog(lit(face, shade(c, round * (n < 0.2 ? 1.2 : 1))));
        }, alpha));
        break;
      }
      case TileKind.Wall:
        break;
      default:
        break;
    }
    // Water or magma standing in the cell, over its floor.
    const fl = w.fluid(x, y, z);
    if (fl.level > 0) {
      const water = fl.magma ? 0xe05010 : fl.frozen ? 0xc8e0f0 : 0x2a6ab0;
      const h = Math.max(0.08, fl.level / 7);
      push(key, 3, () => drawBox(r, p, { u, v, z, du: 1, dv: 1, dz: h }, (face, a, b, px, py) => {
        let c = lit(face, water);
        if (this.flat) return fog(c);
        if (face === 'top' && !fl.magma && hash01(px >> 1, py, 5) < 0.05) c = 0xd8f0ff;
        if (face === 'top' && hash01(seed, Math.floor(a * 8), Math.floor(b * 8)) < 0.12) c = shade(c, 1.15);
        return fog(c);
      }, alpha * (fl.magma || fl.frozen ? 1 : 0.82), { top: true, u: !this.fluidAt(u + 1, v, z), v: !this.fluidAt(u, v + 1, z) }));
    }
    // The zone's border, the crop, the items, the building, the creatures.
    if (k !== TileKind.Open || w.creatures(x, y, z).length > 0) {
      const zone = w.zone(x, y, z);
      if (zone !== null && ZONE_COLORS[zone] !== undefined) push(key, 3, () => this.zoneBorder(r, u, v, z, zone, alpha));
      const crop = w.crop(x, y, z);
      if (crop !== null) {
        push(key, 4, () => this.flat
          ? flatCrop(r, p, u, v, z, crop, alpha)
          : scaledSprite(r, center.x, center.y, (t, ax, ay) => drawCrop(t, ax, ay, crop, seed, alpha)));
      }
      const its = w.items(x, y, z);
      if (its.length > 0) push(key, 4, () => drawItems(r, p, u, v, z, its, seed, alpha));
      const b = w.building(x, y, z);
      if (b !== null && !(b.category === 'construction' && b.state === 'built')) {
        const alongU = this.wallAlongU(u, v, z);
        push(key, 5, () => drawBuildingPart(r, p, u, v, z, b, alongU, alpha));
      }
      const cs = w.creatures(x, y, z);
      if (cs.length > 0) {
        push(key, 6, () => {
          for (let n = 0; n < Math.min(cs.length, 2); n += 1) {
            const c = cs[n];
            if (c === undefined) continue;
            if (this.flat) flatCreature(r, p, u + (n === 0 ? 0 : 0.2), v - (n === 0 ? 0 : 0.2), z, c, alpha);
            else scaledSprite(r, center.x + (n === 0 ? 0 : 6 * K), center.y + (n === 0 ? 0 : 2 * K), (t, ax, ay) => drawCreature(t, c, ax, ay, alpha));
          }
        });
      }
    }
  }

  private ghostSolid(u: number, v: number, z: number): boolean {
    const [x, y] = this.worldOf(u, v);
    if (u < 0 || v < 0 || u >= this.U || v >= this.V) return false;
    if (!this.world.inBounds(x, y, z) || z <= this.view.zMax || z > (this.view.ghostTo ?? this.view.zMax)) return false;
    return solidKind(this.world.kind(x, y, z)) && this.ghostable(x, y, z);
  }

  private fluidAt(u: number, v: number, z: number): boolean {
    if (!this.inBox(u, v, z)) return false;
    const [x, y] = this.worldOf(u, v);
    return this.world.inBounds(x, y, z) && this.world.fluid(x, y, z).level > 0;
  }

  /** A door's wall runs along view u when the cells at -u and +u are walls. */
  private wallAlongU(u: number, v: number, z: number): boolean {
    return this.solidAt(u - 1, v, z) || this.solidAt(u + 1, v, z);
  }

  /** The colour of a floor's surface: grass, snow, mud, or the material. */
  private groundColor(x: number, y: number, z: number, flags: number): Rgb {
    const w = this.world;
    if (has(flags, TileFlag.Snow)) return 0xe8eef4;
    if (has(flags, TileFlag.Grass)) return has(flags, TileFlag.Outdoor) ? 0x5f9a3a : 0x3a8a7a;
    const below = w.inBounds(x, y, z - 1) ? w.color(x, y, z - 1) : w.color(x, y, z);
    const c = w.kind(x, y, z) === TileKind.Floor && has(flags, TileFlag.Constructed) ? w.color(x, y, z) : below;
    if (has(flags, TileFlag.Mud)) return mix(c, 0x5a4020, 0.5);
    if (has(flags, TileFlag.Ash)) return 0x4a4a4a;
    return c;
  }

  private floorSlab(r: Raster, u: number, v: number, z: number, x: number, y: number, c: Rgb, thick: number, alpha: number, fog: (c: Rgb) => Rgb, flags: number): void {
    const w = this.world;
    const grass = has(flags, TileFlag.Grass);
    const built = has(flags, TileFlag.Constructed);
    const smooth = has(flags, TileFlag.Smoothed) || has(flags, TileFlag.Engraved);
    const dug = !has(flags, TileFlag.Outdoor) && !built && !grass;
    // Shadow at the foot of the walls behind (-u, -v).
    const wallBack = { u: this.solidAt(u - 1, v, z), v: this.solidAt(u, v - 1, z) };
    const below = w.inBounds(x, y, z - 1) ? w.matClass(x, y, z - 1) : 'stone';
    const soil = below === 'soil';
    drawBox(r, this.proj, { u, v, z: z - thick, du: 1, dv: 1, dz: thick }, (face, a, b, px, py) => {
      if (face !== 'top') return fog(lit(face, shade(c, 0.85)));
      if (this.flat) return fog(built && (a * 2 % 1 < 0.05 || b * 2 % 1 < 0.05) ? shade(c, 0.85) : c);
      const tu = Math.floor(a * 16), tv = Math.floor(b * 16);
      const n = hash01(x, y, z, tu, tv);
      let col = c;
      if (grass) {
        col = shade(c, 0.9 + n * 0.22);
        if (hash01(px, py, 3) < 0.07) col = shade(c, 1.35);
        if (hash01(px, py, 4) < 0.012) col = [0xf0e060, 0xe07090, 0xf0f0f0][Math.floor(hash01(px, py) * 3)] as Rgb;
      } else if (built) {
        const tile = a * 2 % 1 < 0.07 || b * 2 % 1 < 0.07;
        col = tile ? shade(c, 0.7) : shade(c, 0.98 + n * 0.08);
      } else if (smooth) {
        col = (a * 3 % 1 < 0.04 || b * 3 % 1 < 0.04) ? shade(c, 0.88) : shade(c, 1.02 + n * 0.04);
      } else if (soil) {
        col = shade(c, 0.82 + n * 0.28);
        if (n > 0.93) col = shade(c, 1.35);
      } else {
        col = shade(c, dug ? 0.78 + n * 0.22 : 0.85 + n * 0.25);
        if (n < 0.06) col = shade(c, 0.6);
      }
      if ((wallBack.u && a < 0.12) || (wallBack.v && b < 0.12)) col = shade(col, 0.72);
      return fog(col);
    }, alpha);
  }

  private ramp(r: Raster, u: number, v: number, z: number, x: number, y: number, c: Rgb, alpha: number, fog: (c: Rgb) => Rgb, flags: number): void {
    // Rise toward the first wall beside it whose top is open.
    const dirs: readonly (readonly [number, number])[] = [[-1, 0], [0, -1], [1, 0], [0, 1]];
    let dir: readonly [number, number] = [-1, 0];
    for (const d of dirs) {
      if (this.solidAt(u + d[0], v + d[1], z) && !this.solidAt(u + d[0], v + d[1], z + 1)) {
        dir = d;
        break;
      }
    }
    const steps = 8;
    const grass = has(flags, TileFlag.Grass);
    for (let s = 0; s < steps; s += 1) {
      // Strip s, from the low side (s = 0) to the high side.
      const t0 = s / steps, t1 = (s + 1) / steps;
      const h = (s + 1) / steps;
      let bu = u, bv = v, du = 1, dv = 1;
      if (dir[0] === -1) { bu = u + 1 - t1; du = t1 - t0; }
      else if (dir[0] === 1) { bu = u + t0; du = t1 - t0; }
      else if (dir[1] === -1) { bv = v + 1 - t1; dv = t1 - t0; }
      else { bv = v + t0; dv = t1 - t0; }
      drawBox(r, this.proj, { u: bu, v: bv, z, du, dv, dz: h }, (face, a, b, px, py) => {
        const n = this.flat ? 0.5 : hash01(x, y, s, Math.floor(a * 8), Math.floor(b * 8));
        let col = face === 'top' ? shade(c, 0.92 + n * 0.18) : lit(face, shade(mix(c, 0x6a5038, grass ? 0.6 : 0.2), 0.9 + n * 0.1));
        if (!this.flat && face === 'top' && grass && hash01(px, py, 3) < 0.07) col = shade(c, 1.3);
        return fog(col);
      }, alpha);
    }
  }

  private stairs(r: Raster, u: number, v: number, z: number, x: number, y: number, k: TileKind, alpha: number, fog: (c: Rgb) => Rgb, below: boolean): void {
    const w = this.world;
    const c = w.color(x, y, z);
    const p = this.proj;
    const down = k === TileKind.StairsDown || k === TileKind.StairsUpDown;
    const up = k === TileKind.StairsUp || k === TileKind.StairsUpDown;
    if (below || !down) this.floorSlab(r, u, v, z, x, y, c, below ? 0 : 0.2, alpha, fog, w.flags(x, y, z));
    if (down) {
      // The well of the stair: a dark opening with steps going down into it.
      drawBox(r, p, { u: u + 0.12, v: v + 0.12, z, du: 0.76, dv: 0.76, dz: 0 }, (_f, a, b) => {
        const depth = Math.min(1, (a + b) / 1.6);
        let col = shade(c, 0.7 - depth * 0.5);
        if (((a + b) * 3) % 1 < 0.14) col = shade(c, 0.85 - depth * 0.4);
        return fog(col);
      }, alpha);
    }
    if (up) {
      // A flight rising toward -u, -v (the back), so it is seen.
      const n = 4;
      for (let s = 0; s < n; s += 1) {
        const d = (n - s) / n;
        drawBox(r, p, { u: u + 0.15, v: v + 0.15 + (down ? 0.35 : 0), z, du: 0.7 * d, dv: down ? 0.35 : 0.7 * d, dz: (s + 1) * 0.22 }, (face, a, b) => {
          let col = lit(face, shade(c, 1.05));
          if (face === 'top' && (a > 0.85 || b > 0.85)) col = shade(col, 1.15);
          return fog(col);
        }, alpha);
      }
    }
  }

  private zoneBorder(r: Raster, u: number, v: number, z: number, zone: string, alpha: number): void {
    const w = this.world;
    const c = ZONE_COLORS[zone] ?? 0xffffff;
    const same = (du: number, dv: number): boolean => {
      const [nx, ny] = this.worldOf(u + du, v + dv);
      return w.inBounds(nx, ny, z) && w.zone(nx, ny, z) === zone;
    };
    const edges = { mu: !same(-1, 0), pu: !same(1, 0), mv: !same(0, -1), pv: !same(0, 1) };
    drawBox(r, this.proj, { u, v, z, du: 1, dv: 1, dz: 0 }, (_f, a, b, px) => {
      const e = (edges.mu && a < 0.07) || (edges.pu && a > 0.93) || (edges.mv && b < 0.07) || (edges.pv && b > 0.93);
      if (!e) return -1;
      return Math.floor(px / (2 * K)) % 2 === 0 ? c : -1;
    }, alpha * 0.9);
  }

  /** The faces of a block: natural stone or soil, smoothed, built; a cut face is hatched. */
  private blockShader(x: number, y: number, z: number, u: number, v: number, sec: Record<Face, boolean>, fog: (c: Rgb) => Rgb) {
    const w = this.world;
    const c = w.color(x, y, z);
    const f = w.flags(x, y, z);
    const cls = w.matClass(x, y, z);
    const built = has(f, TileFlag.Constructed);
    const smooth = has(f, TileFlag.Smoothed) || has(f, TileFlag.Engraved);
    const engraved = has(f, TileFlag.Engraved);
    // Rims: an edge of the top whose neighbour is not a block catches the light.
    const open = { mu: !this.solidAt(u - 1, v, z), mv: !this.solidAt(u, v - 1, z), pu: !this.solidAt(u + 1, v, z), pv: !this.solidAt(u, v + 1, z) };
    const grassTop = !this.solidAt(u, v, z + 1) && w.inBounds(x, y, z + 1) && has(w.flags(x, y, z + 1), TileFlag.Grass) && w.kind(x, y, z + 1) !== TileKind.Open;
    return (face: Face, a: number, b: number, px: number, py: number): Rgb => {
      if (this.flat) {
        if (sec[face]) return fog(face === 'top' ? mix(CUT, c, 0.18) : shade(c, face === 'u' ? 0.42 : 0.48));
        return fog(lit(face, c));
      }
      if (sec[face]) {
        // A section: hatched. A cut top is one dark plane faintly tinted by its rock, so the cut reads
        // as a single level; a cut side keeps the rock's colour, so the strata show.
        const base = face === 'top' ? mix(CUT, c, 0.18) : shade(c, 0.5);
        let col = (px + py) % 4 === 0 ? shade(base, 0.72) : base;
        if (face !== 'top' && cls === 'soil' && hash01(x, y, z, px, py) < 0.08) col = shade(c, 0.7);
        return fog(face === 'top' ? col : shade(col, face === 'u' ? 0.85 : 0.95));
      }
      let col: Rgb;
      if (built) col = this.brick(face, a, b, c, x, y, z);
      else if (smooth) {
        col = lit(face, shade(c, 1.02 + hash01(x, y, z, Math.floor(a * 4)) * 0.04));
        if (engraved && face !== 'top' && hash01(x, y, z, Math.floor(a * 12), Math.floor(b * 10)) < 0.25) col = shade(col, 0.82);
        if (face !== 'top' && (a * 2) % 1 < 0.05) col = shade(col, 0.92);
      } else {
        const tu = Math.floor(a * 16), tb = Math.floor(b * (face === 'top' ? 16 : ZH));
        const n = hash01(x, y, z, tu, tb, face === 'top' ? 1 : face === 'u' ? 2 : 3);
        if (cls === 'soil') {
          col = lit(face, shade(c, 0.85 + n * 0.25));
          if (n > 0.95) col = lit(face, shade(c, 1.4));
          // A grass lip on a soil bank's top edge.
          if (grassTop && face !== 'top' && b < 0.12) col = lit(face, 0x5f9a3a);
        } else {
          col = lit(face, shade(c, 0.86 + n * 0.22));
          if (n < 0.05) col = lit(face, shade(c, 0.55));
          if (cls === 'ore' && n > 0.9) col = lit(face, shade(c, 1.5));
          if (cls === 'gem' && n > 0.94) col = 0xf0f8ff;
        }
      }
      if (face === 'top') {
        const rim = (open.mu && a < 0.07) || (open.mv && b < 0.07);
        const front = (open.pu && a > 0.94) || (open.pv && b > 0.94);
        if (rim) col = shade(col, 1.22);
        else if (front) col = shade(col, 1.1);
      } else {
        if (a > 0.95) col = shade(col, 1.12);
        if (b > 0.94) col = shade(col, 0.78);
        if (b < 0.05) col = shade(col, 1.12);
      }
      return fog(col);
    };
  }

  /** Built blocks: courses of cut stone with mortar. */
  private brick(face: Face, a: number, b: number, c: Rgb, x: number, y: number, z: number): Rgb {
    if (face === 'top') {
      const joint = (a * 2) % 1 < 0.06 || (b * 2) % 1 < 0.06;
      return joint ? shade(c, 0.7) : shade(c, 1.02 + hash01(x, y, z, Math.floor(a * 2), Math.floor(b * 2)) * 0.06);
    }
    const course = Math.floor(b * 4);
    const off = course % 2 === 0 ? 0 : 0.25;
    const mortar = (b * 4) % 1 < 0.14 || ((a + off) * 2) % 1 < 0.05;
    const n = hash01(x, y, z, course, Math.floor((a + off) * 2), face === 'u' ? 1 : 2);
    return lit(face, mortar ? shade(c, 0.62) : shade(c, 0.94 + n * 0.14));
  }
}
