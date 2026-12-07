/**
 * T-921: the pictures of the isometric mock, each with its camera, its box of tiles and levels,
 * and its title and notes, drawn in every look (art style) of styles.ts with the same camera,
 * framing and captions. See docs/mockups/isometric/README.md.
 */

import type { HeadlessGame } from '@app/headless';
import { TileFlag, TileKind } from '@core/map3d';
import { TICKS_PER_DAY } from '@core/constants';
import { mix, Raster, type Rgb } from './raster';
import { composeGhost, type IsoPicture, type IsoView, renderIso, type Turn } from './render';
import { addWatchtower, fortressScenes, nearestHostile, type SceneInfo } from './scene';
import { CLASSIC, type Look, LOOKS } from './styles';
import { framed, text } from './text';
import { has, isoWorldOf, type IsoWorld } from './world-model';
import { setGeometry, TH, ZH } from './iso';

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
function trim(r: Raster, pad: number): Raster {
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

export interface MockPicture {
  readonly name: string;
  /** The look it is drawn in. */
  readonly look: Look;
  /** The picture alone, at its shown size, and framed with its title and notes. */
  readonly bare: Raster;
  readonly raster: Raster;
}

/** One view of the mock: its name, caption and how a look draws it (at its shown size, unframed). */
interface Shot {
  readonly name: string;
  readonly title: string;
  readonly notes: readonly string[];
  /** Drawn in the classic look only. */
  readonly classicOnly?: boolean;
  draw(look: Look): Raster;
}

/**
 * Draw a view in a look: at the look's geometry, with its post-process (lighting, paint, line work)
 * and its ghosts, then trimmed. `out` is the scale the classic picture is shown at.
 */
function drawn(world: IsoWorld, view: IsoView, look: Look, g: number, labelZ: number): IsoPicture {
  setGeometry(g);
  const pic = renderIso(world, { ...view, flat: look.flat, buffers: look.post !== undefined, deferGhost: true, pad: (view.pad ?? 24) * g });
  look.post?.({ world, view, pic, labelZ });
  if (pic.ghost !== null) composeGhost(pic.raster, pic.ghost, pic.shafts, look.ghost);
  setGeometry(1);
  return pic;
}

function shoot(world: IsoWorld, view: IsoView, look: Look, out: number, labelZ: number): Raster {
  const g = look.geom(out);
  const pic = drawn(world, view, look, g, labelZ);
  return look.finish(trim(pic.raster, 12 * g), g, out);
}

export async function makeMock(log: (s: string) => void, looks: readonly Look[] = LOOKS): Promise<MockPicture[]> {
  const scenes = await fortressScenes(log);
  const { info } = scenes;
  const tower = addWatchtower(scenes.calm, info);
  addWatchtower(scenes.raid, info);
  log(`tower at ${tower.x0},${tower.y0} levels ${tower.z0}-${tower.zTop}; gate ${info.gx},${info.gy}; halls z ${info.hallZ}`);
  const world = isoWorldOf(scenes.calm);
  const raidWorld = isoWorldOf(scenes.raid);
  const full: Box = { x0: 0, y0: 0, x1: world.w - 1, y1: world.h - 1 };
  const towerBox: Box = { x0: tower.x0, y0: tower.y0, x1: tower.x0 + tower.size - 1, y1: tower.y0 + tower.size - 1 };
  const levels = roomLevels(world, info);
  const deepest = Math.min(...levels, info.hallZ);
  const dug = grow(dugBox(world, info, levels), 2, world.w, world.h);
  const surfaceTop = tower.zTop + 1;
  const calmDay = day(scenes.calm);
  const shots: Shot[] = [];

  // 1. The surface, from two camera turns, and a close look at the gate and the tower.
  for (const turn of [0, 2] as const) {
    shots.push({
      name: turn === 0 ? '01-surface' : '01b-surface-turned',
      title: `Surface, day ${calmDay}: the gate, its walls and a five-storey watchtower`,
      notes: [
        `three-years-p2-3 as the script plays it; camera turned ${turn * 90} degrees. 48 x 48 tiles, levels ${info.z - 5} to ${surfaceTop}.`,
        'The box sides are cut faces (hatched): the soil and stone strata under the ground.',
      ],
      classicOnly: turn !== 0,
      draw: (look) => shoot(world, { ...full, zMin: info.z - 5, zMax: surfaceTop, turn }, look, 1, info.z),
    });
  }
  const near = grow(union(towerBox, { x0: info.gx - 3, y0: info.gy - 3, x1: info.gx + 3, y1: info.gy + 3 }), 4, world.w, world.h);
  shots.push({
    name: '01c-gate-and-tower',
    title: 'The gate and the watchtower, close (2x)',
    notes: [
      'Built walls are courses of cut stone; arrow slits on every storey; a watchman on the battlements.',
      'The gate stair (centre of the walled square) goes down to the halls.',
    ],
    draw: (look) => shoot(world, { ...near, zMin: info.z - 2, zMax: surfaceTop, turn: 0 }, look, 2, info.z),
  });

  // 2. The cutaway: everything above the hall level taken off; the levels above as ghosts.
  shots.push({
    name: '02-cutaway-halls',
    title: `Cutaway at level ${info.hallZ}: the halls, with the levels above as ghosts`,
    notes: [
      `Everything above level ${info.hallZ} is cut away; cut rock is dark and hatched. Levels below fade one step a level.`,
      'Ghosts (pale, outlined): what is built or dug above, up to the surface and the tower; dashed amber: the stairs up.',
    ],
    draw: (look) => shoot(world, { ...union(dug, towerBox), zMin: deepest - 1, zMax: info.hallZ, focusZ: info.hallZ, ghostTo: surfaceTop, turn: 0 }, look, 2, info.hallZ),
  });

  // 3. A section through the gate's stair, and an exploded view of the levels.
  const sectionBox: Box = { x0: Math.max(0, dug.x0 - 2), y0: Math.max(0, dug.y0 - 6), x1: info.gx, y1: info.gy };
  const sectionMin = Math.max(0, deepest - 4);
  shots.push({
    name: '03-section',
    title: `Section through the gate stair: levels ${sectionMin} to ${surfaceTop}`,
    notes: [
      `The box is cut on the gate stair's row (y ${info.gy}) and column (x ${info.gx}): the stair runs from the gate`,
      `down ${info.z - info.hallZ} levels to the halls; the rooms below are cavities in the hatched rock.`,
    ],
    draw: (look) => shoot(world, { ...sectionBox, zMin: sectionMin, zMax: surfaceTop, turn: 0, pad: 24 }, look, 2, info.z),
  });
  const exBox = union(dug, towerBox);
  const slabs = [{ z: info.z, from: info.z - 1, to: surfaceTop, label: `level ${info.z}: the surface` }, ...levels.map((z) => ({ z, from: z, to: z, label: `level ${z}${z === info.hallZ ? ': the halls' : ''}` }))];
  shots.push({
    name: '03b-exploded-levels',
    title: 'Exploded view: the levels pulled apart, stairs as dashed lines',
    notes: [
      `The surface (with the tower) above the dug levels ${levels.join(', ')}; each slab is one level cut at its top.`,
      'A dashed line joins a stair to the stair it leads to on the next level shown.',
    ],
    draw: (look) => exploded(world, exBox, slabs, deepest, surfaceTop, look),
  });

  // 4. The raid at the gate: the gate and every raider on the surface near it.
  const raiders: Box = { x0: info.gx - 3, y0: info.gy - 3, x1: info.gx + 3, y1: info.gy + 3 };
  for (let y = 0; y < raidWorld.h; y += 1) for (let x = 0; x < raidWorld.w; x += 1) {
    for (let z = info.z - 2; z <= info.z + 2; z += 1) {
      for (const c of raidWorld.creatures(x, y, z)) {
        if (c.cls !== 'hostile') continue;
        raiders.x0 = Math.min(raiders.x0, x); raiders.y0 = Math.min(raiders.y0, y);
        raiders.x1 = Math.max(raiders.x1, x); raiders.y1 = Math.max(raiders.y1, y);
      }
    }
  }
  const raidBox = grow(raiders, 3, raidWorld.w, raidWorld.h);
  let hostiles = 0, dwarves = 0;
  for (let y = raidBox.y0; y <= raidBox.y1; y += 1) for (let x = raidBox.x0; x <= raidBox.x1; x += 1) {
    for (let z = info.z - 2; z <= surfaceTop; z += 1) {
      for (const c of raidWorld.creatures(x, y, z)) {
        if (c.cls === 'hostile') hostiles += 1;
        else if (c.cls === 'dwarf') dwarves += 1;
      }
    }
  }
  const nearest = nearestHostile(scenes.raid, info.gx, info.gy, info.z);
  const raidTurn: Turn = 1;
  shots.push({
    name: '04-raid',
    title: `Day ${day(scenes.raid)}: a raid of ${info.raidSize} at the gate (camera turned 90 degrees)`,
    notes: [
      `The raid this seed meets on day ${info.raidDay}, as played: ${hostiles} raiders and ${dwarves} dwarves (two placed in the tower) in view, the nearest raider ${nearest} tiles`,
      'from the gate stair. The alert is up and the fortress sheltered below; raiders are hooded and dark with red sashes.',
    ],
    draw: (look) => shoot(raidWorld, { ...raidBox, zMin: info.z - 2, zMax: surfaceTop, turn: raidTurn }, look, 2, info.z),
  });

  const pictures: MockPicture[] = [];
  for (const look of looks) {
    for (const shot of shots) {
      if (shot.classicOnly === true && look !== CLASSIC) continue;
      const t0 = Date.now();
      const bare = shot.draw(look);
      const raster = framed(bare, shot.title, shot.notes, 2, look === CLASSIC ? '' : `style: ${look.label}`);
      pictures.push({ name: shot.name, look, bare, raster });
      log(`drew ${look.id} ${shot.name} in ${Date.now() - t0} ms`);
    }
  }
  return pictures;
}

/** The exploded view: each level drawn as a slab, the slabs pulled apart, the stairs joined by dashed lines. */
function exploded(world: IsoWorld, box: Box, slabs: readonly { z: number; from: number; to: number; label: string }[], deepest: number, surfaceTop: number, look: Look): Raster {
  const g = look.geom(1);
  const parts = slabs.map((s) => drawn(world, { ...box, zMin: s.from, zMax: s.to, zRef: deepest - 1, zHead: surfaceTop, turn: 0, focusZ: s.from, pad: 40 }, look, g, s.z));
  setGeometry(g);
  // Each slab sits most of a diamond's height below the one above it, so it is seen whole.
  const span = box.x1 - box.x0 + 1 + (box.y1 - box.y0 + 1);
  const GAP = Math.round((span * TH) / 2 * 0.85) - 2 * ZH;
  setGeometry(1);
  const base = parts[0];
  if (base === undefined) return new Raster(1, 1);
  const extra = GAP * (slabs.length - 1);
  const out = new Raster(base.raster.width + 260 * g, base.raster.height + extra);
  const offsetOf = (k: number): number => k * GAP;
  for (let k = slabs.length - 1; k >= 0; k -= 1) {
    const part = parts[k];
    if (part !== undefined) out.draw(part.raster, 0, offsetOf(k));
  }
  const ink: Rgb = look.ink;
  for (let k = 0; k + 1 < slabs.length; k += 1) {
    const upper = slabs[k], lower = slabs[k + 1];
    const pu = parts[k], pl = parts[k + 1];
    if (upper === undefined || lower === undefined || pu === undefined || pl === undefined) continue;
    for (let y = box.y0; y <= box.y1; y += 1) for (let x = box.x0; x <= box.x1; x += 1) {
      const a = world.kind(x, y, lower.z);
      if (a !== TileKind.StairsUp && a !== TileKind.StairsUpDown) continue;
      const top = pu.screenOf(x + 0.5, y + 0.5, upper.z + 0.3);
      const bot = pl.screenOf(x + 0.5, y + 0.5, lower.z + 0.3);
      for (let dx = 0; dx < g; dx += 1) out.line(top.x + dx, top.y + offsetOf(k), bot.x + dx, bot.y + offsetOf(k + 1), ink, 0.9, 3 * g);
    }
  }
  // Trim, finish, then name the levels on the finished picture, so the names stay crisp in every look.
  // Their room is kept by a mark at each name's far corner, too faint to show.
  for (let k = 0; k < slabs.length; k += 1) {
    const s = slabs[k], part = parts[k];
    if (s === undefined || part === undefined) continue;
    const at = part.screenOf(box.x1 + 1, box.y0, s.from);
    out.set(Math.round(at.x) + 16 * g + s.label.length * 8 * g, Math.round(at.y) + offsetOf(k), 0x000000, 0.01);
  }
  const pad = 12 * g;
  const b = out.bounds();
  const done = look.finish(out.crop(b.x - pad, b.y - pad, b.w + 2 * pad, b.h + 2 * pad), g, 1);
  const f = done.width / (b.w + 2 * pad);
  for (let k = 0; k < slabs.length; k += 1) {
    const s = slabs[k], part = parts[k];
    if (s === undefined || part === undefined) continue;
    const at = part.screenOf(box.x1 + 1, box.y0, s.from);
    const x = (Math.round(at.x) + 16 * g - (b.x - pad)) * f;
    const y = (Math.round(at.y) + offsetOf(k) - 8 * g - (b.y - pad)) * f;
    text(done, Math.round(x), Math.round(y), s.label, look === CLASSIC ? 0xf0e6c8 : ink, 1);
  }
  return done;
}

/**
 * One view in every look, side by side: each picture shrunk to the same width over its own
 * background, named, in a grid of three columns.
 */
export function comparisonSheet(pictures: readonly MockPicture[], name: string, title: string, cellW = 720): Raster {
  const picks = LOOKS.map((look) => pictures.find((p) => p.look === look && p.name === name)).filter((p): p is MockPicture => p !== undefined);
  const cols = 3;
  const cells = picks.map((p) => {
    const h = Math.round((p.bare.height * cellW) / p.bare.width);
    const small = p.bare.resized(cellW, h);
    const cell = new Raster(cellW, h + 20);
    cell.rect(0, 0, cellW, cell.height, mix(p.look.bg[0], p.look.bg[1], 0.5));
    cell.rect(0, 0, cellW, 18, 0x1c2230);
    text(cell, 6, 5, p.look.label, 0xf0e6c8, 1);
    cell.draw(small, 0, 20);
    return cell;
  });
  const rows = Math.ceil(cells.length / cols);
  const rowH = Array.from({ length: rows }, (_, r) => Math.max(...cells.slice(r * cols, r * cols + cols).map((c) => c.height)));
  const gap = 8;
  const sheet = new Raster(cols * cellW + (cols + 1) * gap, rowH.reduce((a, b) => a + b, 0) + (rows + 1) * gap);
  let y = gap;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const cell = cells[r * cols + c];
      if (cell !== undefined) sheet.draw(cell, gap + c * (cellW + gap), y);
    }
    y += (rowH[r] ?? 0) + gap;
  }
  return framed(sheet, title, ['The same view, camera, framing and scene in every style; each drawn by code from the saved game.'], 2);
}
