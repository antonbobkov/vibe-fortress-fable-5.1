/**
 * T-921 interactive demo: the scene the browser viewer draws, exported from a loaded game.
 *
 * - The tiles of every level from below the deepest dug level to the tower's battlements, each as
 *   sprite ids into the atlas: a block (with its eight cut-face variants and a low-wall variant), a
 *   floor, a ramp (four view directions), and the things on it (stairs, water, crops, items, the
 *   building's part, plants). The browser decides which faces are cut from the view.
 * - What each tile holds, in words, for the hover line.
 * - The creatures' positions, recorded by stepping the game on from the scene (`record`), for a
 *   looped playback.
 *
 * The drawing is the classic mock's own: the renderer and the sprite functions.
 */

import type { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import { drawBox, lit, type Projection, project } from '../iso';
import { hash01, mix, type Rgb, shade } from '../raster';
import type { SceneInfo, Tower } from '../scene';
import { drawBrazier, drawBuildingPart, drawCreature, drawCrop, drawItems, drawRug, drawSapling, drawShrub, drawTree, drawTuft } from '../sprites';
import { has, type CreatureInfo, type IsoWorld, isoWorldOf } from '../world-model';
import { type SynthCell, SpriteBank } from './atlas';

const CUT: Rgb = 0x2a303c;
/** The middle of a tile's floor, where a thing stands, in a sprite's scratch projection. */
const mid = (p: Projection): { x: number; y: number } => project(p, 0.5, 0.5, 0);
/** Rooms a brazier may stand in (a mock decoration, by hash, beside a wall). */
const LIT_ROOMS = new Set(['dining_hall', 'hearth_hall', 'meeting_area', 'barracks', 'hospital']);
const RUGS: readonly Rgb[] = [0x8a2a2a, 0x2a4a8a, 0x3a6a3a, 0x7a3a7a];
/** The world directions a ramp may rise toward, in the order the viewer indexes them. */
const DIRS: readonly (readonly [number, number])[] = [[-1, 0], [0, -1], [1, 0], [0, 1]];
const KIND_NAMES: Readonly<Record<number, string>> = {
  [TileKind.Open]: 'open air', [TileKind.Wall]: 'wall', [TileKind.Floor]: 'floor', [TileKind.Ramp]: 'ramp',
  [TileKind.StairsUp]: 'up stair', [TileKind.StairsDown]: 'down stair', [TileKind.StairsUpDown]: 'up/down stair',
  [TileKind.Fortification]: 'fortification', [TileKind.Tree]: 'tree', [TileKind.Sapling]: 'sapling', [TileKind.Shrub]: 'shrub', [TileKind.Boulder]: 'boulder',
};

export interface DemoLevel { readonly z: number; readonly name: string }

export interface DemoScene {
  readonly w: number;
  readonly h: number;
  readonly zLo: number;
  readonly zHi: number;
  readonly surfaceZ: number;
  readonly hallZ: number;
  readonly gate: readonly [number, number];
  readonly tower: readonly [number, number, number, number];
  /** The fortress's tiles, [x0, y0, x1, y1]: the dug rooms near the gate and the tower. The exploded view draws only these. */
  readonly box: readonly [number, number, number, number];
  readonly levels: readonly DemoLevel[];
  /** Exploded slabs, bottom to top: [from, to, name]. */
  readonly slabs: readonly (readonly [number, number, string])[];
  readonly cube: number[];
  readonly cubeSprites: number[][];
  readonly lowCube: number[];
  readonly floor: number[];
  readonly ramp: number[];
  readonly rampDir: number[];
  readonly rampSprites: number[][];
  /** Per tile: its things, each a sprite id, or [sprite along x, sprite along y, wall axis 0 x / 1 y] for a door. */
  readonly deco: Record<number, (number | number[])[]>;
  /** '1' where the tile is drawn as a ghost above a cut (built, dug, a stair, a building). */
  readonly ghost: string;
  /** Braziers (a mock decoration) whose flames the viewer flickers: [x, y, z]. */
  readonly lights: [number, number, number][];
  /** Each column's ground level, for the bird's shadow. */
  readonly ground: number[];
  /** Each tile's kind, one base-36 digit (the map's TileKind). */
  readonly kinds: string;
  readonly strings: string[];
  readonly tile: number[];
  readonly what: Record<number, number>;
}

class Strings {
  readonly list: string[] = [];
  private readonly ids = new Map<string, number>();
  id(s: string): number {
    const known = this.ids.get(s);
    if (known !== undefined) return known;
    this.list.push(s);
    this.ids.set(s, this.list.length - 1);
    return this.list.length - 1;
  }
}

function solid(w: IsoWorld, x: number, y: number, z: number): boolean {
  return w.inBounds(x, y, z) && w.kind(x, y, z) === TileKind.Wall;
}

/** The scene and its sprites. `rooms` are the dug levels with rooms (as the mock's exploded view takes them). */
export function exportScene(game: HeadlessGame, info: SceneInfo, tower: Tower, rooms: readonly number[], bank: SpriteBank): DemoScene {
  const world = isoWorldOf(game);
  const pal = (id: string): Rgb => world.palette(id);
  const reg = game.registry;
  const matName = (x: number, y: number, z: number): string => {
    const m = game.map.materialAt(game.map.index(x, y, z));
    return (reg.table<{ id: string; name: string }>('materials').rows[m]?.name ?? 'stone');
  };
  const bName = (id: string): string => (reg.table<{ id: string; name: string }>('buildings').byId(id) as { name?: string } | undefined)?.name ?? id.replace(/_/g, ' ');
  const iName = (id: string): string => (reg.table<{ id: string; name: string }>('items').byId(id) as { name?: string } | undefined)?.name ?? id.replace(/_/g, ' ');
  const zLo = Math.min(...rooms, info.hallZ) - 1;
  const zHi = tower.zTop;
  const W = world.w, H = world.h, L = zHi - zLo + 1;
  const n = W * H * L;
  const idx = (x: number, y: number, z: number): number => (z - zLo) * W * H + y * W + x;
  const cube = new Array<number>(n).fill(-1), floor = new Array<number>(n).fill(-1), ramp = new Array<number>(n).fill(-1), rampDir = new Array<number>(n).fill(0);
  const tile = new Array<number>(n).fill(0);
  const deco: Record<number, (number | number[])[]> = {};
  const what: Record<number, number> = {};
  const ghost: string[] = new Array<string>(n).fill('0');
  const kinds: string[] = new Array<string>(n).fill('0');
  const lights: [number, number, number][] = [];
  const strings = new Strings();
  strings.id('');
  const cubeKeys = new Map<string, number>();
  const cubeSprites: number[][] = [];
  const lowCube: number[] = [];
  const rampKeys = new Map<string, number>();
  const rampSprites: number[][] = [];

  const cubeGroup = (x: number, y: number, z: number): number => {
    const c = world.color(x, y, z), cls = world.matClass(x, y, z), f = world.flags(x, y, z) & (TileFlag.Constructed | TileFlag.Smoothed | TileFlag.Engraved);
    const key = `${c}|${cls}|${f}`;
    const known = cubeKeys.get(key);
    if (known !== undefined) return known;
    const g = cubeSprites.length;
    cubeKeys.set(key, g);
    const sprites: number[] = [];
    for (let bits = 0; bits < 8; bits += 1) {
      const cells = new Map<string, SynthCell>([['1,1,1', { kind: TileKind.Wall, flags: f, color: c, cls }]]);
      if ((bits & 1) !== 0) cells.set('1,1,2', { kind: TileKind.Wall, color: c, cls });
      if ((bits & 2) !== 0) cells.set('2,1,1', { kind: TileKind.Wall, color: c, cls });
      if ((bits & 4) !== 0) cells.set('1,2,1', { kind: TileKind.Wall, color: c, cls });
      sprites.push(bank.tile(`cube|${key}|${bits}`, cells, pal));
    }
    cubeSprites.push(sprites);
    // Low walls: a third of a block, cut on top.
    lowCube.push(bank.draw(`low|${key}`, (r, p) => drawBox(r, p, { u: 0, v: 0, z: 0, du: 1, dv: 1, dz: 0.34 }, (face, _a, _b, px, py) => {
      if (face === 'top') {
        const base = mix(CUT, c, 0.3);
        return (px + py) % 4 === 0 ? shade(base, 0.75) : base;
      }
      return lit(face, c);
    }), true));
    return g;
  };

  /** A floor-like tile's sprite: drawn by the renderer from the tile's own kind, flags and colours, in three textures. */
  const groundSprite = (x: number, y: number, z: number, kind: TileKind): number => {
    const f = world.flags(x, y, z) & (TileFlag.Grass | TileFlag.Outdoor | TileFlag.Constructed | TileFlag.Smoothed | TileFlag.Engraved | TileFlag.Snow | TileFlag.Mud | TileFlag.Ash);
    const c = world.color(x, y, z);
    const below = solid(world, x, y, z - 1);
    const bc = world.inBounds(x, y, z - 1) ? world.color(x, y, z - 1) : c;
    const bcls = world.inBounds(x, y, z - 1) ? world.matClass(x, y, z - 1) : 'stone';
    const variant = Math.floor(hash01(x, y, z) * 3);
    const key = `ground|${kind}|${f}|${c}|${bc}|${bcls}|${below}|${variant}`;
    const vx = 1 + variant * 4;
    const cells = new Map<string, SynthCell>([[`${vx},1,1`, { kind, flags: f, color: c, cls: world.matClass(x, y, z) }]]);
    if (below) cells.set(`${vx},1,0`, { kind: TileKind.Wall, color: bc, cls: bcls });
    return bank.tile(key, cells, pal, vx);
  };

  for (let z = zLo; z <= zHi; z += 1) {
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const i = idx(x, y, z);
        const k = world.kind(x, y, z);
        kinds[i] = k.toString(36);
        const f = world.flags(x, y, z);
        const things: (number | number[])[] = [];
        let words = KIND_NAMES[k] ?? 'tile';
        if (k === TileKind.Wall) {
          cube[i] = cubeGroup(x, y, z);
          const how = has(f, TileFlag.Constructed) ? 'built' : has(f, TileFlag.Smoothed) ? 'smoothed' : 'rough';
          words = `${how} ${matName(x, y, z)} wall`;
        } else if (k === TileKind.Floor) {
          floor[i] = groundSprite(x, y, z, TileKind.Floor);
          // Mock decorations, by hash: tufts and flowers in the grass, pebbles on bare ground, mushrooms in the dark.
          const n = hash01(x, y, z, 77);
          const decor = has(f, TileFlag.Grass) && has(f, TileFlag.Outdoor) ? (n < 0.16 ? 'tuft' : n < 0.24 ? 'flowers' : null)
            : has(f, TileFlag.Outdoor) ? (n < 0.12 ? 'pebbles' : null)
            : !has(f, TileFlag.Constructed) && !has(f, TileFlag.Smoothed) && n < 0.05 ? 'mushrooms' : null;
          if (decor !== null && world.building(x, y, z) === null && world.items(x, y, z).length === 0) {
            const v = Math.floor(hash01(x, y, z, 78) * 3);
            things.push(bank.draw(`decor|${decor}|${v}`, (r, p) => drawTuft(r, mid(p).x, mid(p).y, decor, v * 31 + 7)));
          }
          words = has(f, TileFlag.Grass) ? 'grass' : `${has(f, TileFlag.Constructed) ? 'built ' : ''}${matName(x, y, z)} floor`;
        } else if (k === TileKind.Ramp) {
          const c = world.color(x, y, z), fl = f & (TileFlag.Grass | TileFlag.Outdoor);
          const bc = world.inBounds(x, y, z - 1) ? world.color(x, y, z - 1) : c;
          const key = `${c}|${fl}|${bc}`;
          let g = rampKeys.get(key);
          if (g === undefined) {
            g = rampSprites.length;
            rampKeys.set(key, g);
            rampSprites.push(DIRS.map(([dx, dy], d) => bank.tile(`ramp|${key}|${d}`, new Map<string, SynthCell>([
              ['1,1,1', { kind: TileKind.Ramp, flags: fl, color: c }],
              ['1,1,0', { kind: TileKind.Wall, color: bc }],
              [`${1 + dx},${1 + dy},1`, { kind: TileKind.Wall, color: bc }],
            ]), pal)));
          }
          ramp[i] = g;
          rampDir[i] = Math.max(0, DIRS.findIndex(([dx, dy]) => solid(world, x + dx, y + dy, z) && !solid(world, x + dx, y + dy, z + 1)));
          words = `${has(f, TileFlag.Grass) ? 'grassy ' : ''}ramp`;
        } else if (k === TileKind.StairsUp || k === TileKind.StairsDown || k === TileKind.StairsUpDown || k === TileKind.Fortification) {
          const cells = new Map<string, SynthCell>([['1,1,1', { kind: k, flags: f & (TileFlag.Constructed | TileFlag.Smoothed), color: world.color(x, y, z) }]]);
          if (solid(world, x, y, z - 1)) cells.set('1,1,0', { kind: TileKind.Wall, color: world.color(x, y, z - 1) });
          things.push(bank.tile(`k|${k}|${world.color(x, y, z)}|${f & (TileFlag.Constructed | TileFlag.Smoothed)}|${solid(world, x, y, z - 1)}`, cells, pal));
          words = `${matName(x, y, z)} ${words}`;
        } else if (k === TileKind.Tree || k === TileKind.Shrub || k === TileKind.Sapling || k === TileKind.Boulder) {
          floor[i] = groundSprite(x, y, z, TileKind.Floor);
          const pl = world.plant(x, y, z);
          const seed = Math.floor(hash01(x, y, z, 1) * 6);
          const plantName = matName(x, y, z);
          if (k === TileKind.Tree) {
            const trunk = mix(world.color(x, y, z), 0x5a3a20, 0.3);
            things.push(bank.draw(`tree|${pl.id}|${pl.color}|${trunk}|${pl.conifer}|${seed}`, (r, p) => drawTree(r, mid(p).x, mid(p).y, pl.color, trunk, pl.conifer, seed, 1, pl.id)));
            words = `${plantName} tree`;
          } else if (k === TileKind.Shrub) {
            things.push(bank.draw(`shrub|${pl.color}|${seed}`, (r, p) => drawShrub(r, mid(p).x, mid(p).y, pl.color, seed)));
            words = `${plantName} shrub`;
          } else if (k === TileKind.Sapling) {
            things.push(bank.draw(`sapling|${pl.color}`, (r, p) => drawSapling(r, mid(p).x, mid(p).y, pl.color)));
            words = `${plantName} sapling`;
          } else {
            const c = world.color(x, y, z);
            things.push(bank.draw(`boulder|${c}`, (r, p) => drawBox(r, p, { u: 0.2, v: 0.2, z: 0, du: 0.6, dv: 0.6, dz: 0.45 }, (face, a, b) => {
              const round = face === 'top' ? 1 - Math.hypot(a - 0.4, b - 0.4) * 0.5 : 1 - b * 0.3;
              return lit(face, shade(c, round));
            })));
            words = `${matName(x, y, z)} boulder`;
          }
        }
        const fl = world.fluid(x, y, z);
        if (fl.level > 0) {
          things.push(bank.tile(`fluid|${fl.level}|${fl.magma}|${fl.frozen}`, new Map<string, SynthCell>([['1,1,1', { kind: TileKind.Open, fluid: fl }]]), pal));
          words = `${fl.magma ? 'magma' : fl.frozen ? 'ice' : 'water'} ${fl.level}/7 over ${words}`;
        }
        const crop = world.crop(x, y, z);
        if (crop !== null) {
          const seed = Math.floor(hash01(x, y) * 2);
          const sp = world.cropSpecies(x, y, z) ?? '';
          things.push(bank.draw(`crop|${sp}|${crop}|${seed}`, (r, p) => drawCrop(r, mid(p).x, mid(p).y, crop, seed, 1, sp)));
        }
        const its = world.items(x, y, z);
        const parts: string[] = [];
        if (its.length > 0) {
          const key = its.slice(0, 3).map((it) => `${it.category}:${it.color}`).join(',');
          const seed = Math.floor(hash01(x, y, z) * 1000);
          things.push(bank.draw(`items|${key}`, (r, p) => drawItems(r, p, 0, 0, 0, its, seed)));
          const counted = new Map<string, number>();
          for (const it of its) counted.set(iName(it.typeId), (counted.get(iName(it.typeId)) ?? 0) + it.count);
          parts.push([...counted.entries()].map(([nm, c]) => (c > 1 ? `${c} x ${nm}` : nm)).join(', '));
        }
        const b = world.building(x, y, z);
        const zoneHere = world.zone(x, y, z);
        if (b !== null && (b.typeId === 'bed' || b.typeId === 'stone_bed') && zoneHere === 'bedroom') {
          const c = RUGS[Math.floor(hash01(x, y) * RUGS.length)] as Rgb;
          things.push(bank.draw(`rug|${c}`, (r, p) => drawRug(r, p, 0, 0, 0, c)));
        }
        if (b === null && k === TileKind.Floor && zoneHere !== null && LIT_ROOMS.has(zoneHere) && its.length === 0 && hash01(x, y, z, 91) < 0.3
          && DIRS.some(([dx, dy]) => solid(world, x + dx, y + dy, z))) {
          things.push(bank.draw('brazier', (r, p) => drawBrazier(r, p, 0, 0, 0)));
          lights.push([x, y, z]);
        }
        if (b !== null && !(b.category === 'construction' && b.state === 'built')) {
          const along = solid(world, x - 1, y, z) || solid(world, x + 1, y, z) ? 0 : 1;
          // A door, a hatch, a floodgate fills its wall's gap: drawn with the terrain's basis, to match the wall.
          const inWall = b.typeId === 'door' || b.typeId === 'hatch' || b.typeId === 'floodgate_building';
          const a = bank.draw(`b|${b.id}|${b.dx}|${b.dy}|1`, (r, p) => drawBuildingPart(r, p, 0, 0, 0, b, true), inWall);
          const c = bank.draw(`b|${b.id}|${b.dx}|${b.dy}|0`, (r, p) => drawBuildingPart(r, p, 0, 0, 0, b, false), inWall);
          things.push(a === c ? a : [a, c, along]);
          parts.unshift(`${b.state === 'built' ? '' : `${b.state} `}${bName(b.typeId)}`);
        }
        const zone = world.zone(x, y, z);
        if (zone !== null) parts.push(`in a ${zone.replace(/_/g, ' ')}`);
        if (things.length > 0) deco[i] = things;
        if (parts.length > 0) what[i] = strings.id(parts.join('; '));
        if (k !== TileKind.Open || fl.level > 0) tile[i] = strings.id(words);
        // As the renderer's ghosts: what was built or dug, stairs and buildings.
        const dug = k === TileKind.Floor && !has(f, TileFlag.Outdoor) && z < world.surfaceZ(x, y);
        if (has(f, TileFlag.Constructed) || b !== null || k === TileKind.StairsUp || k === TileKind.StairsDown || k === TileKind.StairsUpDown || dug) ghost[i] = '1';
      }
    }
  }
  const levels: DemoLevel[] = [];
  for (let z = zLo; z <= zHi; z += 1) {
    const name = z === info.z ? 'surface, the gate' : z === info.hallZ ? 'the halls' : z === tower.zTop ? 'battlements' : z > info.z ? `tower storey ${z - info.z}`
      : z > info.hallZ ? 'the gate stair' : rooms.includes(z) ? (z === info.hallZ - 1 ? 'workshops' : 'mines') : 'rock';
    levels.push({ z, name });
  }
  // The fortress's box: every dug tile of the room levels near the gate, the tower, two tiles round.
  let bx0 = tower.x0, by0 = tower.y0, bx1 = tower.x0 + tower.size - 1, by1 = tower.y0 + tower.size - 1;
  for (const z of rooms) for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const k = world.kind(x, y, z);
    if (k === TileKind.Wall || k === TileKind.Open || Math.max(Math.abs(x - info.gx), Math.abs(y - info.gy)) > 18) continue;
    if (has(world.flags(x, y, z), TileFlag.Outdoor) || z >= world.surfaceZ(x, y)) continue;
    bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y);
  }
  // And the ground before the gate, where the battle is.
  bx0 = Math.min(bx0, info.gx - 12); by0 = Math.min(by0, info.gy - 12); bx1 = Math.max(bx1, info.gx + 6); by1 = Math.max(by1, info.gy + 4);
  const box: [number, number, number, number] = [Math.max(0, bx0 - 2), Math.max(0, by0 - 2), Math.min(W - 1, bx1 + 2), Math.min(H - 1, by1 + 2)];
  const slabs: [number, number, string][] = [];
  for (const z of [...rooms].sort((a, b) => a - b)) slabs.push([z, z, levels.find((l) => l.z === z)?.name ?? '']);
  slabs.push([info.z - 1, info.z + 1, 'surface']);
  for (let z = info.z + 2; z <= zHi; z += 1) slabs.push([z, z, levels.find((l) => l.z === z)?.name ?? '']);
  return {
    w: W, h: H, zLo, zHi, surfaceZ: info.z, hallZ: info.hallZ, gate: [info.gx, info.gy], tower: [tower.x0, tower.y0, tower.z0, tower.zTop], box,
    levels, slabs, cube, cubeSprites, lowCube, floor, ramp, rampDir, rampSprites, deco, ghost: ghost.join(''), lights, ground: Array.from({ length: W * H }, (_v, k) => world.surfaceZ(k % W, Math.floor(k / W))), kinds: kinds.join(''), strings: strings.list, tile, what,
  };
}

export interface DemoCreature {
  readonly name: string;
  readonly what: string;
  readonly cls: string;
  readonly sprite: number;
}

export interface DemoRecording {
  readonly startTick: number;
  readonly day: number;
  readonly ticksPerFrame: number;
  readonly frames: number;
  readonly creatures: DemoCreature[];
  /** Per frame, per creature: x, y, z (-1 where it is not on the map). */
  readonly pos: number[];
}

/**
 * Step the game on, recording every creature's tile every `every` ticks: the playback the viewer
 * loops. Creatures seen for the first time get a sprite drawn from their state at that moment.
 */
export function record(game: HeadlessGame, bank: SpriteBank, frames: number, every: number): DemoRecording {
  const startTick = game.world.readers.calendar.tick;
  const ids: number[] = [];
  const index = new Map<number, number>();
  const creatures: DemoCreature[] = [];
  const reg = game.registry;
  const species = reg.table<{ id: string; name: string }>('creatures');
  const snaps: Map<number, [number, number, number]>[] = [];
  for (let f = 0; f < frames; f += 1) {
    if (f > 0) game.step(every);
    const world = isoWorldOf(game);
    const snap = new Map<number, [number, number, number]>();
    for (const id of game.world.entities.with(C.Creature, C.Position)) {
      const c = game.world.entities.get(id, C.Creature);
      const p = game.world.entities.get(id, C.Position);
      if (c === undefined || p === undefined || c.cagedIn !== undefined) continue;
      snap.set(id, [p.x, p.y, p.z]);
      if (index.has(id)) continue;
      const infoHere = world.creatures(p.x, p.y, p.z).find((ci: CreatureInfo) => ci.id === id);
      if (infoHere === undefined) continue;
      index.set(id, ids.length);
      ids.push(id);
      const sp = species.rows[c.species];
      const kind = infoHere.cls === 'dwarf' ? (infoHere.soldier ? 'dwarf, on duty' : 'dwarf') : `${sp?.name ?? 'creature'}${infoHere.cls === 'hostile' ? ', hostile' : infoHere.cls === 'wild' ? ', wild' : ''}`;
      creatures.push({
        name: c.name !== '' ? c.name : (sp?.name ?? 'creature'),
        what: kind,
        cls: infoHere.cls,
        sprite: bank.draw(`creature|${id}`, (r, pr) => drawCreature(r, infoHere, mid(pr).x, mid(pr).y)),
      });
    }
    snaps.push(snap);
  }
  const pos: number[] = [];
  for (const snap of snaps) {
    for (const id of ids) {
      const at = snap.get(id);
      if (at === undefined) pos.push(-1, -1, -1);
      else pos.push(at[0], at[1], at[2]);
    }
  }
  return { startTick, day: Math.floor(startTick / TICKS_PER_DAY) + 1, ticksPerFrame: every, frames, creatures, pos };
}
