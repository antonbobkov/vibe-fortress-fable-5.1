/**
 * T-921: the pictures of the isometric mock, each with its camera, its box of tiles and levels,
 * and its title and notes. See docs/mockups/isometric/README.md.
 */

import type { HeadlessGame } from '@app/headless';
import { TileFlag, TileKind } from '@core/map3d';
import { TICKS_PER_DAY } from '@core/constants';
import { Raster } from './raster';
import { type IsoView, renderIso, type Turn } from './render';
import { addWatchtower, fortressScenes, nearestHostile, type SceneInfo } from './scene';
import { framed, text } from './text';
import { has, isoWorldOf, type IsoWorld } from './world-model';
import { TH, ZH } from './iso';

export interface MockPicture {
  readonly name: string;
  readonly raster: Raster;
}

interface Box { x0: number; y0: number; x1: number; y1: number }

/** How far from the gate stair the fortress's dug rooms are looked for (a natural cave beyond is not the fortress). */
const REACH = 18;

/** A tile the dwarves dug and know: a floor or stair below the ground near the gate. */
function dugTile(world: IsoWorld, info: SceneInfo, x: number, y: number, z: number): boolean {
  const k = world.kind(x, y, z);
  if (k !== TileKind.Floor && k !== TileKind.StairsUp && k !== TileKind.StairsDown && k !== TileKind.StairsUpDown && k !== TileKind.Ramp) return false;
  const f = world.flags(x, y, z);
  if (has(f, TileFlag.Outdoor) || !has(f, TileFlag.Discovered) || z >= world.surfaceZ(x, y)) return false;
  return Math.max(Math.abs(x - info.gx), Math.abs(y - info.gy)) <= REACH;
}

/** The box of the fortress's dug levels. */
function dugBox(world: IsoWorld, info: SceneInfo, zs: readonly number[]): Box {
  const b = { x0: world.w, y0: world.h, x1: -1, y1: -1 };
  for (const z of zs) for (let y = 0; y < world.h; y += 1) for (let x = 0; x < world.w; x += 1) {
    if (!dugTile(world, info, x, y, z)) continue;
    b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y);
  }
  if (b.x1 < 0) return { x0: info.gx - 10, y0: info.gy - 10, x1: info.gx + 10, y1: info.gy + 10 };
  return b;
}

function grow(b: Box, n: number, w: number, h: number): Box {
  return { x0: Math.max(0, b.x0 - n), y0: Math.max(0, b.y0 - n), x1: Math.min(w - 1, b.x1 + n), y1: Math.min(h - 1, b.y1 + n) };
}

function union(a: Box, b: Box): Box {
  return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}

/** Trim a picture to what was drawn, with a margin. */
function trim(r: Raster, pad = 12): Raster {
  const b = r.bounds();
  return r.crop(b.x - pad, b.y - pad, b.w + 2 * pad, b.h + 2 * pad);
}

/** The dug levels below the surface that hold rooms, from the hall level down. */
function roomLevels(world: IsoWorld, info: SceneInfo): number[] {
  const out: number[] = [];
  for (let z = info.hallZ; z > info.hallZ - 4; z -= 1) {
    let n = 0;
    for (let y = 0; y < world.h; y += 1) for (let x = 0; x < world.w; x += 1) if (dugTile(world, info, x, y, z)) n += 1;
    if (n >= 8) out.push(z);
  }
  return out;
}

function day(game: HeadlessGame): number {
  return Math.floor(game.world.readers.calendar.tick / TICKS_PER_DAY) + 1;
}

export async function makeMock(log: (s: string) => void): Promise<MockPicture[]> {
  const scenes = await fortressScenes(log);
  const { info } = scenes;
  const tower = addWatchtower(scenes.calm, info);
  addWatchtower(scenes.raid, info);
  log(`tower at ${tower.x0},${tower.y0} levels ${tower.z0}-${tower.zTop}; gate ${info.gx},${info.gy}; halls z ${info.hallZ}`);
  const world = isoWorldOf(scenes.calm);
  const raidWorld = isoWorldOf(scenes.raid);
  const pictures: MockPicture[] = [];
  const add = (name: string, raster: Raster): void => {
    pictures.push({ name, raster });
    log(`drew ${name}`);
  };
  const full: Box = { x0: 0, y0: 0, x1: world.w - 1, y1: world.h - 1 };
  const towerBox: Box = { x0: tower.x0, y0: tower.y0, x1: tower.x0 + tower.size - 1, y1: tower.y0 + tower.size - 1 };
  const levels = roomLevels(world, info);
  const deepest = Math.min(...levels, info.hallZ);
  const dug = grow(dugBox(world, info, levels), 2, world.w, world.h);
  const surfaceTop = tower.zTop + 1;
  const calmDay = day(scenes.calm);

  // 1. The surface, from two camera turns, and a close look at the gate and the tower.
  for (const turn of [0, 2] as const) {
    const view: IsoView = { ...full, zMin: info.z - 5, zMax: surfaceTop, turn };
    const pic = renderIso(world, view);
    const r = trim(pic.raster);
    add(turn === 0 ? '01-surface' : '01b-surface-turned', framed(r, `Surface, day ${calmDay}: the gate, its walls and a five-storey watchtower`, [
      `three-years-p2-3 as the script plays it; camera turned ${turn * 90} degrees. 48 x 48 tiles, levels ${info.z - 5} to ${surfaceTop}.`,
      'The box sides are cut faces (hatched): the soil and stone strata under the ground.',
    ]));
  }
  {
    const near = grow(union(towerBox, { x0: info.gx - 3, y0: info.gy - 3, x1: info.gx + 3, y1: info.gy + 3 }), 4, world.w, world.h);
    const pic = renderIso(world, { ...near, zMin: info.z - 2, zMax: surfaceTop, turn: 0 });
    add('01c-gate-and-tower', framed(trim(pic.raster).scaled(2), 'The gate and the watchtower, close (2x)', [
      'Built walls are courses of cut stone; arrow slits on every storey; a watchman on the battlements.',
      'The gate stair (centre of the walled square) goes down to the halls.',
    ]));
  }

  // 2. The cutaway: everything above the hall level taken off; the levels above as ghosts.
  {
    const box = union(dug, towerBox);
    const pic = renderIso(world, { ...box, zMin: deepest - 1, zMax: info.hallZ, focusZ: info.hallZ, ghostTo: surfaceTop, turn: 0 });
    add('02-cutaway-halls', framed(trim(pic.raster).scaled(2), `Cutaway at level ${info.hallZ}: the halls, with the levels above as ghosts`, [
      `Everything above level ${info.hallZ} is cut away; cut rock is dark and hatched. Levels below fade one step a level.`,
      'Ghosts (pale, outlined): what is built or dug above, up to the surface and the tower; dashed amber: the stairs up.',
    ]));
  }

  // 3. A section through the gate's stair, and an exploded view of the levels.
  {
    const box: Box = { x0: Math.max(0, dug.x0 - 2), y0: Math.max(0, dug.y0 - 6), x1: info.gx, y1: info.gy };
    const zMin = Math.max(0, deepest - 4);
    const pic = renderIso(world, { ...box, zMin, zMax: surfaceTop, turn: 0, pad: 24 });
    const r = trim(pic.raster).scaled(2);
    add('03-section', framed(r, `Section through the gate stair: levels ${zMin} to ${surfaceTop}`, [
      `The box is cut on the gate stair's row (y ${info.gy}) and column (x ${info.gx}): the stair runs from the gate`,
      `down ${info.z - info.hallZ} levels to the halls; the rooms below are cavities in the hatched rock.`,
    ]));
  }
  {
    const box = union(dug, towerBox);
    const slabs = [{ z: info.z, from: info.z - 1, to: surfaceTop, label: `level ${info.z}: the surface` }, ...levels.map((z) => ({ z, from: z, to: z, label: `level ${z}${z === info.hallZ ? ': the halls' : ''}` }))];
    // Each slab sits most of a diamond's height below the one above it, so it is seen whole.
    const span = box.x1 - box.x0 + 1 + (box.y1 - box.y0 + 1);
    const GAP = Math.round((span * TH) / 2 * 0.85) - 2 * ZH;
    const parts = slabs.map((s) => renderIso(world, { ...box, zMin: s.from, zMax: s.to, zRef: deepest - 1, zHead: surfaceTop, turn: 0, focusZ: s.from, pad: 40 }));
    const base = parts[0];
    if (base !== undefined) {
      const extra = GAP * (slabs.length - 1);
      const out = new Raster(base.raster.width + 260, base.raster.height + extra);
      // Lowest slab first, each higher one drawn above it, raised by its gap.
      const offsetOf = (k: number): number => extra - (slabs.length - 1 - k) * GAP;
      for (let k = slabs.length - 1; k >= 0; k -= 1) {
        const part = parts[k];
        if (part === undefined) continue;
        out.draw(part.raster, 0, offsetOf(k));
      }
      // The stairs: dashed lines from each stair on a slab to the same column on the next slab.
      for (let k = 0; k + 1 < slabs.length; k += 1) {
        const upper = slabs[k], lower = slabs[k + 1];
        const pu = parts[k], pl = parts[k + 1];
        if (upper === undefined || lower === undefined || pu === undefined || pl === undefined) continue;
        for (let y = box.y0; y <= box.y1; y += 1) for (let x = box.x0; x <= box.x1; x += 1) {
          const a = world.kind(x, y, lower.z);
          if (a !== TileKind.StairsUp && a !== TileKind.StairsUpDown) continue;
          const top = pu.screenOf(x + 0.5, y + 0.5, upper.z + 0.3);
          const bot = pl.screenOf(x + 0.5, y + 0.5, lower.z + 0.3);
          out.line(top.x, top.y + offsetOf(k), bot.x, bot.y + offsetOf(k + 1), 0xffe080, 0.9, 3);
        }
      }
      for (let k = 0; k < slabs.length; k += 1) {
        const s = slabs[k], part = parts[k];
        if (s === undefined || part === undefined) continue;
        const at = part.screenOf(box.x1 + 1, box.y0, s.from);
        text(out, Math.round(at.x) + 16, Math.round(at.y) + offsetOf(k) - 8, s.label, 0xf0e6c8, 1);
      }
      add('03b-exploded-levels', framed(trim(out), 'Exploded view: the levels pulled apart, stairs as dashed lines', [
        `The surface (with the tower) above the dug levels ${levels.join(', ')}; each slab is one level cut at its top.`,
        'A dashed line joins a stair to the stair it leads to on the next level shown.',
      ]));
    }
  }

  // 4. The raid at the gate: the gate and every raider on the surface near it.
  {
    const raiders: Box = { x0: info.gx - 3, y0: info.gy - 3, x1: info.gx + 3, y1: info.gy + 3 };
    let hostiles = 0, dwarves = 0;
    for (let y = 0; y < raidWorld.h; y += 1) for (let x = 0; x < raidWorld.w; x += 1) {
      for (let z = info.z - 2; z <= info.z + 2; z += 1) {
        for (const c of raidWorld.creatures(x, y, z)) {
          if (c.cls !== 'hostile') continue;
          raiders.x0 = Math.min(raiders.x0, x); raiders.y0 = Math.min(raiders.y0, y);
          raiders.x1 = Math.max(raiders.x1, x); raiders.y1 = Math.max(raiders.y1, y);
        }
      }
    }
    const box = grow(raiders, 3, raidWorld.w, raidWorld.h);
    for (let y = box.y0; y <= box.y1; y += 1) for (let x = box.x0; x <= box.x1; x += 1) {
      for (let z = info.z - 2; z <= surfaceTop; z += 1) {
        for (const c of raidWorld.creatures(x, y, z)) {
          if (c.cls === 'hostile') hostiles += 1;
          else if (c.cls === 'dwarf') dwarves += 1;
        }
      }
    }
    const turn: Turn = 1;
    const pic = renderIso(raidWorld, { ...box, zMin: info.z - 2, zMax: surfaceTop, turn });
    const d = nearestHostile(scenes.raid, info.gx, info.gy, info.z);
    add('04-raid', framed(trim(pic.raster).scaled(2), `Day ${day(scenes.raid)}: a raid of ${info.raidSize} at the gate (camera turned 90 degrees)`, [
      `The raid this seed meets on day ${info.raidDay}, as played: ${hostiles} raiders and ${dwarves} dwarves (two placed in the tower) in view, the nearest raider ${d} tiles`,
      'from the gate stair. The alert is up and the fortress sheltered below; raiders are hooded and dark with red sashes.',
    ]));
  }
  return pictures;
}
