/**
 * T-944: designations, zones and every overlay on the graphical map (23 § Graphical mode ›
 * Overlays, § Animation, § Performance). A flat test world with a hall dug a level under the
 * surface, drawn by the real renderer: each overlay of the overlay menu draws on its tiles only
 * when it is switched on, on the topmost drawn surface of the column (a wall's top a level up, a
 * floor, a liquid, the floor seen below an open tile); a designation under a dwarf is drawn under
 * the dwarf; a still frame (`animFrame` 0) shows every designation steady, the odd phase blinks a
 * queued one to its outline alone (T-1232) and an assigned one brighter, and Reduced motion never
 * blinks; the cached layers are kept while nothing changes, a blink alternates between two kept
 * layers, and a selected zone changes the keys of its own chunks only. The overlays the hall
 * cannot show (squad stations, light, jobs, paths, a heard tunnel, an undiscovered designation)
 * are drawn from a scene that names them.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { CHUNK_SIZE, START_HOUR, TICKS_PER_HOUR } from '@core/constants';
import { Designation, Map3D, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import { glyphChars } from '@render/atlas';
import { DESIGNATION_PULSE_FACTOR, ISO_BELOW_LEVEL_STEPS, ISO_TILE_H, ISO_TILE_W, ISO_ZONE_BORDER_PX, ISO_ZONE_BORDER_SELECTED_PX, ISO_ZONE_COLORS, ISO_ZONE_RULE_ALPHA, ZONE_SELECTED_ALPHA_FACTOR, ZONE_TINT_ALPHA } from '@render/constants';
import { DESIGNATION_TINTS } from '@render/compositor';
import { fontGlyphMasks } from '@render/font-masks';
import { IsoCamera } from '@render/iso/camera';
import type { DiamondOp, DrawLayer, DrawList, DrawOp, LineOp, SpriteOp } from '@render/iso/draw-list';
import { DESIGNATION_ALPHA, DESIGNATION_EDGE_ALPHA, drawOverlays, EDGE_DASH_PX, lifted, TINT_LIFT, TUNNEL_TO_DIG_ALPHA } from '@render/iso/layers/overlays';
import { ART_MODULES } from '@render/iso/painter';
import { IsoProjection } from '@render/iso/projection';
import { IsoRenderer, type LayerContext, type LayerTile } from '@render/iso/renderer';
import { brighten, Palette, type Rgb } from '@render/palette';
import type { SceneOverlay, SceneView } from '@render/scene/types';
import { SpriteAtlas } from '@render/sprites/atlas';
import { digitKey } from '@render/sprites/art/marks';
import { ZONE_TINTS } from '@render/things';
import { TestWorld } from '../../../scenarios/test-world';

void ART_MODULES;

/** The hall's level, a level under the surface: the view's level. */
const Z = FLAT_TEST_SURFACE_Z - 1;
/** The hall: floors from (20, 20) to (27, 27). */
const HALL = { x: 20, y: 20, w: 8, h: 8 };
/** A wall on the hall's west side, designated dig. */
const WALL = { x: 19, y: 23 };
/** A floor of the hall with a stockpile; another the dwarf stands on (a channel designated). */
const PILE = [{ x: 22, y: 22 }, { x: 23, y: 22 }];
const UNDER = { x: 25, y: 25 };
/** A pit in the hall: open on the view's level, a floor a level down. */
const PIT = { x: 21, y: 26 };
/** A pool: water on a floor of the hall. */
const POOL = { x: 26, y: 21 };

let registry: Registry;
let palette: Palette;
let atlas: SpriteAtlas;

beforeAll(() => {
  registry = loadContent();
  palette = new Palette(registry);
  const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
  atlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
});

const tint = (id: string): Rgb => lifted(palette.color(id));
const designationTint = (d: Designation): Rgb => tint(DESIGNATION_TINTS[d] as string);
const diamonds = (ops: readonly DrawOp[]): DiamondOp[] => ops.filter((o): o is DiamondOp => o.kind === 'diamond');
const lines = (ops: readonly DrawOp[]): LineOp[] => ops.filter((o): o is LineOp => o.kind === 'line');
const sprites = (ops: readonly DrawOp[]): SpriteOp[] => ops.filter((o): o is SpriteOp => o.kind === 'sprite');

class Hall {
  readonly w = new TestWorld({ seed: 't944-overlays', world: 'flat-test', embark: 'none', startTick: START_HOUR * TICKS_PER_HOUR });
  readonly renderer = new IsoRenderer({ registry, palette, atlas });

  constructor() {
    const map = this.w.map;
    this.w.digRoom(HALL.x, HALL.y, Z, HALL.w, HALL.h);
    for (let y = HALL.y - 2; y < HALL.y + HALL.h + 2; y += 1) {
      for (let x = HALL.x - 2; x < HALL.x + HALL.w + 2; x += 1) {
        for (let z = Z - 1; z <= Z; z += 1) this.w.discover(map.index(x, y, z));
      }
    }
    this.w.carve(this.at(PIT), TileKind.Open, 0);
    this.w.carve(map.index(PIT.x, PIT.y, Z - 1), TileKind.Floor);
  }

  at(p: { x: number; y: number }, z = Z): TileIndex {
    return this.w.index(p.x, p.y, z);
  }

  build(view: SceneView = { reducedMotion: true }): DrawList {
    const camera = new IsoCamera(this.w.readers.map);
    camera.resize(1280, 720);
    camera.centreOn(HALL.x + 4, HALL.y + 4, Z);
    return this.renderer.build({ readers: this.w.readers, view, camera, marks: [], animMs: 0 });
  }

  /** World px of a tile's middle on a plane. */
  middle(p: { x: number; y: number }, plane = Z): { sx: number; sy: number } {
    const proj = new IsoCamera(this.w.readers.map).projection;
    const { u, v } = proj.viewOf(p.x, p.y);
    return proj.projectView(u + 0.5, v + 0.5, plane);
  }
}

function levelOf(list: DrawList, z = Z): { layers: readonly DrawLayer[]; moving: readonly DrawOp[] } {
  const l = list.levels.find((x) => x.z === z);
  if (l === undefined) throw new Error(`no level ${z}`);
  return l;
}

/** Every op of the list: the static layers and the moving ops of each level, in the order drawn. */
function allOps(list: DrawList): DrawOp[] {
  return list.levels.flatMap((l) => [...l.layers.flatMap((x) => x.ops), ...l.moving]);
}

/** The full-tile diamonds filled at a tile's middle, optionally of one colour. */
function fillsAt(ops: readonly DrawOp[], m: { sx: number; sy: number }, color?: Rgb): DiamondOp[] {
  return diamonds(ops).filter((d) => d.fill && d.w === ISO_TILE_W && d.h === ISO_TILE_H && d.x === m.sx && d.y === m.sy && (color === undefined || d.color === color));
}

/** A chunk's cached standing layer, or (`flat`) its flat one, where the overlays on the ground lie (T-1026). */
function layerOf(list: DrawList, p: { x: number; y: number }, z = Z, flat = false): DrawLayer {
  const prefix = `${flat ? 'flat:' : ''}${Math.floor(p.x / CHUNK_SIZE)},${Math.floor(p.y / CHUNK_SIZE)},${z},`;
  const layer = levelOf(list, z).layers.find((l) => l.key.startsWith(prefix));
  if (layer === undefined) throw new Error(`no layer for ${p.x},${p.y}`);
  return layer;
}

function digitAt(ops: readonly DrawOp[], m: { sx: number; sy: number }, n: number): number {
  const id = atlas.frame(atlas.resolve(digitKey(n)), 'idle', 0, 0).id;
  return sprites(ops).filter((s) => s.frame.id === id && s.x === m.sx && s.y === m.sy).length;
}

describe('T-944 the overlays layer of the graphical map', () => {
  it('each overlay of the overlay menu draws on its tiles only when it is switched on', () => {
    const h = new Hall();
    const world = h.w.game.world;
    expect(world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [h.at(WALL)], priority: 6 }).ok).toBe(true);
    h.w.zone('stockpile', PILE.map((p) => h.at(p)));
    h.w.forceTemperature(h.at(UNDER), 40);
    // A tick: the walkers' connectivity labels are built at its end. The pool is filled after it, so it does not spread.
    h.w.step(1);
    h.w.setFluid(h.at(POOL), 3);
    const wallTop = h.middle(WALL, Z + 1);
    const pile = h.middle(PILE[0] as { x: number; y: number });
    const under = h.middle(UNDER);
    const cases: readonly (readonly [string, (ops: readonly DrawOp[]) => number])[] = [
      ['designations', (ops) => fillsAt(ops, wallTop, designationTint(Designation.Dig)).length],
      ['zones', (ops) => fillsAt(ops, pile, ISO_ZONE_COLORS['stockpile'] as Rgb).length],
      ['stockpile_usage', (ops) => fillsAt(ops, pile, tint('green')).length],
      ['temperature', (ops) => fillsAt(ops, under, tint('red')).length],
      ['connectivity', (ops) => diamonds(ops).filter((d) => d.x === under.sx && d.y === under.sy && d.fill).length],
      ['chunks', (ops) => fillsAt(ops, h.middle({ x: 16, y: 20 }, Z + 1), tint('panel_border')).length + fillsAt(ops, h.middle({ x: 32, y: 21 }, Z + 1), tint('panel_border')).length],
    ];
    for (const [id, count] of cases) {
      expect(count(allOps(h.build({ reducedMotion: true, overlays: [] }))), `${id} off`).toBe(0);
      expect(count(allOps(h.build({ reducedMotion: true, overlays: [id] }))), `${id} on`).toBeGreaterThan(0);
    }
    // The priority digit and the fluid level: numerals on the diamond, each with its toggle.
    const pool = h.middle(POOL, Z);
    expect(digitAt(allOps(h.build({ reducedMotion: true, overlays: ['designations'] })), wallTop, 6)).toBe(0);
    expect(digitAt(allOps(h.build({ reducedMotion: true, overlays: ['designations', 'priority_digits'] })), wallTop, 6)).toBe(1);
    const levels = h.build({ reducedMotion: true, overlays: ['fluid_levels'] });
    const digitId = atlas.frame(atlas.resolve(digitKey(3)), 'idle', 0, 0).id;
    // The level's numeral lies on the water's surface, in the moving pictures (drawn over the moving water).
    expect(sprites(levelOf(levels).moving).filter((s) => s.frame.id === digitId && s.x === pool.sx && s.y < pool.sy).length).toBe(1);
    expect(sprites(allOps(h.build({ reducedMotion: true, overlays: [] }))).filter((s) => s.frame.id === digitId).length).toBe(0);
  });

  it('a designation is drawn on its column\'s surface: a wall\'s top a level up, the floor seen below an open tile', () => {
    const h = new Hall();
    const world = h.w.game.world;
    expect(world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [h.at(WALL)] }).ok).toBe(true);
    // An open tile's designation: the floor a level down shows it (a channel there would be dug below).
    h.w.map.setDesignation(h.at(PIT), Designation.Remove, 4);
    const list = h.build();
    const dig = designationTint(Designation.Dig);
    expect(fillsAt(layerOf(list, WALL).ops, h.middle(WALL, Z + 1), dig)).toHaveLength(1);
    expect(fillsAt(allOps(list), h.middle(WALL, Z), dig)).toHaveLength(0);
    // A level below is darkened by its depth (23 § The cut), its overlays with it.
    const remove = palette.dim(designationTint(Designation.Remove), ISO_BELOW_LEVEL_STEPS);
    expect(fillsAt(layerOf(list, PIT, Z - 1, true).ops, h.middle(PIT, Z - 1), remove)).toHaveLength(1);
    expect(fillsAt(allOps(list), h.middle(PIT, Z), designationTint(Designation.Remove))).toHaveLength(0);
    // Its fill, then its outline in the tint, inside the diamond.
    const d = fillsAt(allOps(list), h.middle(WALL, Z + 1), dig)[0] as DiamondOp;
    expect(d.alpha).toBe(DESIGNATION_ALPHA);
    expect(lines(layerOf(list, WALL).ops).filter((l) => l.color === dig && l.dash === 0)).toHaveLength(4);
  });

  it('a designation under a dwarf is drawn under the dwarf', () => {
    const h = new Hall();
    h.w.map.setDesignation(h.at(UNDER), Designation.Channel, 4);
    h.w.spawnDwarf({ at: h.at(UNDER) });
    h.w.setFluid(h.at(POOL), 3);
    h.w.map.setDesignation(h.at(POOL), Designation.Channel, 4);
    h.w.spawnCreature('cat', h.at(POOL), 'wild');
    const list = h.build();
    const level = levelOf(list);
    const channel = designationTint(Designation.Channel);
    // The dry floor's: in the cached layer, drawn before every moving picture of the level.
    expect(fillsAt(layerOf(list, UNDER, Z, true).ops, h.middle(UNDER), channel)).toHaveLength(1);
    expect(fillsAt(level.moving, h.middle(UNDER), channel)).toHaveLength(0);
    const m = h.middle(UNDER);
    expect(sprites(level.moving).some((s) => s.x === m.sx && s.y === m.sy)).toBe(true);
    // The pool's: with the moving pictures, after the water's and before the creature on it.
    const p = h.middle(POOL);
    const at = level.moving.findIndex((o) => o.kind === 'diamond' && o.color === channel && o.x === p.sx && o.y < p.sy);
    expect(at).toBeGreaterThanOrEqual(0);
    const creature = level.moving.findIndex((o, n) => n > at && o.kind === 'sprite' && o.x === p.sx && o.y === p.sy);
    expect(creature).toBeGreaterThan(at);
  });

  it('a still frame shows every designation steady; the odd phase blinks a queued one to its outline (T-1232); Reduced motion never blinks', () => {
    const h = new Hall();
    expect(h.w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [h.at(WALL)] }).ok).toBe(true);
    const top = h.middle(WALL, Z + 1);
    const dig = designationTint(Designation.Dig);
    expect(fillsAt(allOps(h.build({ animFrame: 0 })), top, dig)).toHaveLength(1);
    expect(fillsAt(allOps(h.build({ animFrame: 1 })), top)).toHaveLength(0);
    // T-1232: in that phase its outline stays, so a still frame (a box made while paused) shows it.
    expect(lines(allOps(h.build({ animFrame: 1 }))).filter((l) => l.color === dig && Math.abs(l.y0 - top.sy) <= ISO_TILE_H / 2)).toHaveLength(4);
    expect(fillsAt(allOps(h.build({ animFrame: 2 })), top, dig)).toHaveLength(1);
    expect(fillsAt(allOps(h.build({ animFrame: 1, reducedMotion: true })), top, dig)).toHaveLength(1);
  });

  it('the cached layers: kept while nothing changes; a blink alternates two kept layers; a selected zone keys its own chunks', () => {
    const h = new Hall();
    expect(h.w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [h.at(WALL)] }).ok).toBe(true);
    const zone = h.w.zone('stockpile', PILE.map((p) => h.at(p)));
    h.build({ animFrame: 0 });
    const a = layerOf(h.build({ animFrame: 0 }), WALL);
    const b = layerOf(h.build({ animFrame: 1 }), WALL);
    expect(b).not.toBe(a);
    expect(layerOf(h.build({ animFrame: 2 }), WALL)).toBe(a);
    expect(layerOf(h.build({ animFrame: 3 }), WALL)).toBe(b);
    // A chunk with nothing blinking keeps one layer.
    const far = { x: 40, y: 22 };
    expect(layerOf(h.build({ animFrame: 1 }), far)).toBe(layerOf(h.build({ animFrame: 0 }), far));
    // Selecting the stockpile draws its tiles at twice the tint, with a deeper border, in its chunk only.
    const pile = h.middle(PILE[0] as { x: number; y: number });
    const stock = ISO_ZONE_COLORS['stockpile'] as Rgb;
    const plain = h.build({ reducedMotion: true });
    const before = layerOf(plain, PILE[0] as { x: number; y: number }, Z, true);
    const farBefore = layerOf(plain, far);
    expect(fillsAt(before.ops, pile, stock)[0]?.alpha).toBe(ZONE_TINT_ALPHA);
    const sides = 2 * (PILE.length + 1);
    expect(lines(before.ops).filter((l) => l.color === stock && l.dash === 0)).toHaveLength(sides * ISO_ZONE_BORDER_PX);
    const chosen = h.build({ reducedMotion: true, selectedZone: zone });
    const after = layerOf(chosen, PILE[0] as { x: number; y: number }, Z, true);
    expect(after).not.toBe(before);
    expect(fillsAt(after.ops, pile, stock)[0]?.alpha).toBe(ZONE_TINT_ALPHA * ZONE_SELECTED_ALPHA_FACTOR);
    expect(lines(after.ops).filter((l) => l.color === stock && l.dash === 0)).toHaveLength(sides * ISO_ZONE_BORDER_SELECTED_PX);
    // T-1397: one dark rule inside each side's band, nearer the tile's middle than the band.
    const rules = lines(before.ops).filter((l) => l.color === 0x000000 && l.alpha === ISO_ZONE_RULE_ALPHA);
    expect(rules).toHaveLength(sides);
    expect(layerOf(chosen, far)).toBe(farBefore);
  });
});

// ---------- from a scene that names the overlays ----------

/** A level of rock under a floor: the view's level 2, a wall at (2, 2), an undiscovered tile at (4, 4). */
function rig(overlays: Map<TileIndex, readonly SceneOverlay[]>, opts: { animFrame?: number; reducedMotion?: boolean; on?: readonly string[] } = {}) {
  const map = new Map3D(8, 8, 4);
  const granite = registry.table('materials').index('granite');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) map.setKind(map.index(x, y, 2), TileKind.Floor, granite);
  map.setKind(map.index(2, 2, 2), TileKind.Wall, granite);
  map.setKind(map.index(4, 4, 2), TileKind.Wall, granite);
  map.setFlag(map.index(4, 4, 2), TileFlag.Discovered, false);
  const proj = new IsoProjection(8, 8, 0);
  const ops: DrawOp[] = [];
  const on = opts.on ?? [];
  const ctx = {
    scene: {
      overlays: (i: TileIndex) => overlays.get(i) ?? [],
      overlayOn: (id: string) => on.includes(id),
      animFrame: opts.animFrame ?? 0,
      reducedMotion: opts.reducedMotion ?? true,
    },
    readers: { map: Object.assign(map, { isGlass: () => false, fluidAt: () => 0 }), has: () => false } as unknown as ReaderSet,
    registry,
    palette,
    atlas,
    projection: proj,
    turn: 0,
    viewZ: 2,
    fromZ: 0,
    animMs: 0,
    reducedMotion: opts.reducedMotion ?? true,
    sprite: (_t: LayerTile, key: string, x: number, y: number) => ops.push({ kind: 'sprite', frame: atlas.frame(atlas.resolve(key), 'idle', 0, 0), x, y, tint: null, alpha: 1 }),
    push: (op: DrawOp) => ops.push(op),
    flat: () => undefined,
  } as unknown as LayerContext;
  const tileAt = (x: number, y: number): LayerTile => {
    const { u, v } = proj.viewOf(x, y);
    const p = proj.projectView(u + 0.5, v + 0.5, 2);
    return { x, y, z: 2, u, v, i: map.index(x, y, 2), mask: 1, sx: p.sx, sy: p.sy, steps: 0 };
  };
  return {
    map,
    draw(x: number, y: number, pass: 'static' | 'moving'): DrawOp[] {
      ops.length = 0;
      drawOverlays(ctx, tileAt(x, y), pass);
      return ops.slice();
    },
    middle(x: number, y: number, plane = 2) {
      const { u, v } = proj.viewOf(x, y);
      return proj.projectView(u + 0.5, v + 0.5, plane);
    },
  };
}

describe('T-1397 the graphics zone colours', () => {
  it('every zone kind has one of its own, no two alike, and bright enough to read on lit grass', () => {
    const all = Object.keys(ZONE_TINTS).map((type) => ISO_ZONE_COLORS[type]);
    expect(all).not.toContain(undefined);
    expect(new Set(all).size).toBe(all.length);
    // The dark kinds' brightest channel is at least 150: the palette's rows stop at 0x3f.
    for (const c of all as Rgb[]) expect(Math.max((c >> 16) & 0xff, (c >> 8) & 0xff, c & 0xff)).toBeGreaterThanOrEqual(150);
  });
});

describe('T-944 the overlays a scene names', () => {
  it('squad stations, patrols, light and the job targets tint the cached layer; the routes are drawn every frame', () => {
    const ov = new Map<TileIndex, readonly SceneOverlay[]>();
    const r0 = rig(ov);
    const at = (x: number, y: number): TileIndex => r0.map.index(x, y, 2);
    ov.set(at(1, 1), [{ kind: 'squad', role: 'station' }]);
    ov.set(at(1, 3), [{ kind: 'squad', role: 'patrol' }]);
    ov.set(at(3, 1), [{ kind: 'light' }]);
    ov.set(at(5, 1), [{ kind: 'job', role: 'target' }]);
    ov.set(at(5, 3), [{ kind: 'job', role: 'path' }, { kind: 'path' }]);
    const r = rig(ov, { on: ['jobs', 'paths'] });
    const one = (x: number, y: number, pass: 'static' | 'moving'): DiamondOp[] => diamonds(r.draw(x, y, pass));
    expect(one(1, 1, 'static').map((d) => d.color)).toEqual([tint('zone_barracks')]);
    expect(one(1, 3, 'static').map((d) => d.color)).toEqual([tint('zone_range')]);
    expect(one(3, 1, 'static').map((d) => d.color)).toEqual([tint('glow_halo')]);
    expect(one(5, 1, 'static').map((d) => d.color)).toEqual([tint('alert')]);
    for (const d of [...one(1, 1, 'static'), ...one(5, 1, 'static')]) expect(d.alpha).toBe(ZONE_TINT_ALPHA);
    // A route: nothing cached, both tints every frame.
    expect(one(5, 3, 'static')).toHaveLength(0);
    expect(one(5, 3, 'moving').map((d) => d.color)).toEqual([tint('text_value'), tint('text_value')]);
    expect(one(1, 1, 'moving')).toHaveLength(0);
  });

  it('a heard tunnel is a dotted line of hostile dots, half strength still to dig; an undiscovered designation a steady dashed outline', () => {
    const ov = new Map<TileIndex, readonly SceneOverlay[]>();
    const r0 = rig(ov);
    const at = (x: number, y: number): TileIndex => r0.map.index(x, y, 2);
    ov.set(at(6, 5), [{ kind: 'tunnel', dug: true }]);
    ov.set(at(6, 6), [{ kind: 'tunnel', dug: false }]);
    ov.set(at(4, 4), [{ kind: 'designation', designation: Designation.Dig, work: 'queued', priority: 4 }]);
    for (const animFrame of [0, 1]) {
      const r = rig(ov, { animFrame, reducedMotion: false, on: ['priority_digits'] });
      const dots = [...diamonds(r.draw(6, 5, 'static')), ...diamonds(r.draw(6, 6, 'static'))];
      expect(dots.map((d) => [d.color, d.alpha, d.w < ISO_TILE_W])).toEqual([[palette.color('hostile'), 1, true], [palette.color('hostile'), TUNNEL_TO_DIG_ALPHA, true]]);
      const outline = r.draw(4, 4, 'static');
      expect(diamonds(outline)).toHaveLength(0);
      expect(sprites(outline)).toHaveLength(0);
      expect(lines(outline).map((l) => [l.color, l.dash])).toEqual(Array(4).fill([designationTint(Designation.Dig), EDGE_DASH_PX]));
      // On the block's top, a level up.
      const top = r.middle(4, 4, 3);
      for (const l of lines(outline)) expect(Math.abs(l.y0 - top.sy)).toBeLessThanOrEqual(ISO_TILE_H / 2);
    }
  });

  it('an assigned designation blinks brighter, a blocked one is steady, a queued one shows its outline alone (T-1232)', () => {
    const ov = new Map<TileIndex, readonly SceneOverlay[]>();
    const r0 = rig(ov);
    const at = (x: number, y: number): TileIndex => r0.map.index(x, y, 2);
    ov.set(at(1, 1), [{ kind: 'designation', designation: Designation.Smooth, work: 'queued', priority: 4 }]);
    ov.set(at(3, 1), [{ kind: 'designation', designation: Designation.Smooth, work: 'assigned', priority: 4 }]);
    ov.set(at(5, 1), [{ kind: 'designation', designation: Designation.Smooth, work: 'blocked', priority: 4 }]);
    const smooth = designationTint(Designation.Smooth);
    const fills = (animFrame: number, reducedMotion: boolean, x: number): Rgb[] => {
      const r = rig(ov, { animFrame, reducedMotion });
      return diamonds(r.draw(x, 1, 'static')).map((d) => d.color);
    };
    for (const x of [1, 3, 5]) expect(fills(0, false, x)).toEqual([smooth]);
    expect(fills(1, false, 1)).toEqual([]);
    // T-1232: the queued one's hidden phase keeps its outline in its tint, so a still frame shows it.
    const edges = (animFrame: number, x: number): [Rgb, number, number][] =>
      lines(rig(ov, { animFrame, reducedMotion: false }).draw(x, 1, 'static')).map((l) => [l.color, l.alpha, l.dash]);
    expect(edges(1, 1)).toEqual(Array(4).fill([smooth, DESIGNATION_EDGE_ALPHA, 0]));
    expect(edges(0, 1)).toEqual(edges(1, 1));
    expect(fills(1, false, 3)).toEqual([brighten(smooth, DESIGNATION_PULSE_FACTOR)]);
    expect(fills(1, false, 5)).toEqual([smooth]);
    for (const x of [1, 3, 5]) expect(fills(1, true, x)).toEqual([smooth]);
  });

  it('a tint is its palette colour lifted to a brightest channel of TINT_LIFT, its hue kept', () => {
    const f = TINT_LIFT / 0x3f;
    expect(lifted(0x23303f)).toBe((Math.round(0x23 * f) << 16) | (Math.round(0x30 * f) << 8) | TINT_LIFT);
    const c = lifted(0x1e3a8a);
    expect(c & 0xff).toBe(TINT_LIFT);
    expect(lifted(0xff8000)).toBe(0xff8000);
    expect(lifted(0)).toBe((TINT_LIFT << 16) | (TINT_LIFT << 8) | TINT_LIFT);
  });
});
