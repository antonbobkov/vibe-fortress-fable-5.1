/**
 * T-939: the buildings layer of the graphical map (23 § Graphical mode › Buildings). A 3 × 3
 * workshop at every orientation and turn draws its nine pieces, one per tile, put back together with
 * no seam and its quarter turns mirrors of each other; a door draws open while the scene says a
 * creature opens it and locked with its bar, between its walls; a planned building is half-opaque in
 * `text_dim`, one under construction the scaffold, a wreck a step darker; a building with no art
 * draws its glyph; the working loop runs while a job does; a cage with a creature is drawn in three
 * passes; the hearth's glow pulses; tall pictures are occluders and flat ones are not.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import { ISO_FRAME_MS } from '@render/constants';
import { glyphChars } from '@render/atlas';
import { fontGlyphMasks } from '@render/font-masks';
import { RasterBackend } from '@render/iso/backend-raster';
import { CUT_SEEN } from '@render/iso/cut';
import { LayerCache } from '@render/iso/layer-cache';
import type { DrawOp, SpriteOp } from '@render/iso/draw-list';
import { drawBuildings, lookOf, OCCLUDER_RISE_PX, pieceOf, PLANNED_ALPHA, quarterTurn } from '@render/iso/layers/buildings';
import { ART_MODULES } from '@render/iso/painter';
import { IsoProjection, TURNS, type Turn } from '@render/iso/projection';
import type { LayerContext, LayerPass, LayerTile, SpriteOptions } from '@render/iso/renderer';
import { Palette, type Rgb } from '@render/palette';
import type { SceneLayers } from '@render/scene/scene';
import type { SceneBuilding } from '@render/scene/types';
import { SpriteAtlas } from '@render/sprites/atlas';
import { SpriteRegistry, SPRITES } from '@render/sprites/registry';
import type { SpriteKey } from '@render/sprites/keys';
import type { Raster } from '@render/sprites/raster';

void ART_MODULES;

const registry: Registry = loadContent();
const palette = new Palette(registry);
const font = new Uint8Array(readFileSync(resolve('src/assets/unscii-8.ttf')));
const defaultAtlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)) });
const atlas = defaultAtlas;

/** The game's sprites without the scaffold's and the wall's pictures: a building with no art, and a site with no scaffold art. */
const bareSprites = new SpriteRegistry();
for (const def of SPRITES.all()) if (def.key !== 'building:scaffold' && def.key !== 'building:wall') bareSprites.define(def);
const bareAtlas = SpriteAtlas.build(registry, palette, null, { masks: fontGlyphMasks(font, glyphChars(registry)), sprites: bareSprites });

const W = 12;
const H = 12;
const Z = 1;

/** A sprite the layer asked for, with the op it made. */
interface Call {
  readonly key: SpriteKey;
  readonly o: SpriteOptions;
  readonly op: SpriteOp;
  readonly occluding: boolean;
}

interface Rig {
  readonly ctx: LayerContext;
  readonly ops: DrawOp[];
  readonly calls: Call[];
  /** The ops pushed while occluding. */
  readonly occluders: DrawOp[];
  readonly proj: IsoProjection;
  readonly map: Map3D;
  tile(x: number, y: number): LayerTile;
}

interface SceneStub {
  readonly buildings: Map<number, SceneBuilding>;
  working?: boolean;
  charges?: Map<number, string>;
  creatureSpecies?: number;
}

/** A floor of granite on level `Z` of a small map, walls where asked, and a layer context drawing into lists. */
function rig(stub: SceneStub, turn: Turn = 0, animMs = 0, walls: readonly (readonly [number, number])[] = [], atlas: SpriteAtlas = defaultAtlas): Rig {
  const map = new Map3D(W, H, 3);
  const granite = registry.table('materials').index('granite');
  for (let i = 0; i < map.tileCount; i += 1) {
    map.kind[i] = TileKind.Wall;
    map.material[i] = granite;
    map.flags[i] = TileFlag.Discovered;
  }
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) map.setKind(map.index(x, y, Z), TileKind.Floor, granite);
  for (const [x, y] of walls) map.setKind(map.index(x, y, Z), TileKind.Wall, granite);
  const proj = new IsoProjection(W, H, turn);
  const ops: DrawOp[] = [];
  const calls: Call[] = [];
  const occluders: DrawOp[] = [];
  let occluding = false;
  const scene = {
    building: (i: number) => stub.buildings.get(i) ?? null,
    working: () => stub.working === true,
    discovered: () => true,
    items: (i: number) => {
      const c = stub.charges?.get(i);
      return c === undefined ? null : { charge: c };
    },
  } as unknown as SceneLayers;
  const readers = {
    map,
    entities: { get: () => (stub.creatureSpecies === undefined ? undefined : { species: stub.creatureSpecies }) },
  } as unknown as ReaderSet;
  const white: Rgb = 0xffffff;
  const push = (op: DrawOp): void => {
    ops.push(op);
    if (occluding) occluders.push(op);
  };
  const ctx: LayerContext = {
    scene,
    readers,
    registry,
    palette,
    atlas,
    surface: null as unknown as LayerContext['surface'],
    projection: proj,
    turn,
    viewZ: Z,
    fromZ: Z,
    animMs,
    reducedMotion: animMs === 0,
    materialColor: () => white,
    hasArt: (key) => atlas.resolve(key).def !== null,
    sprite(tile, key, x, y, o = {}) {
      const s = atlas.resolve(key);
      const frame = atlas.frame(s, o.anim ?? 'idle', o.tMs ?? 0, o.facing ?? 0);
      const steps = o.steps ?? tile.steps;
      let tint: Rgb | null = s.tint === 'none' ? null : (s.fg ?? o.tint ?? white);
      if (steps > 0) tint = palette.dim(tint ?? white, steps);
      const op: SpriteOp = { kind: 'sprite', frame, x, y, tint: tint === white ? null : tint, alpha: o.alpha ?? 1 };
      calls.push({ key, o, op, occluding });
      push(op);
    },
    push,
    occluding(on) {
      occluding = on;
    },
  };
  const tile = (x: number, y: number): LayerTile => {
    const { u, v } = proj.viewOf(x, y);
    const p = proj.projectView(u + 0.5, v + 0.5, Z);
    return { x, y, z: Z, u, v, i: map.index(x, y, Z), mask: CUT_SEEN, sx: p.sx, sy: p.sy, steps: 0 };
  };
  return { ctx, ops, calls, occluders, proj, map, tile };
}

function building(typeId: string, over: Partial<SceneBuilding> = {}): SceneBuilding {
  return { entity: 7, typeId, dx: 0, dy: 0, orientation: 0, stage: 'built', role: 'plain', state: null, locked: false, danger: false, material: 1, magma: false, occupant: null, ...over };
}

/** A 3 × 3 building with its origin at (4, 4), on the stub's tiles. */
function workshop(stub: SceneStub, r: Rig, typeId: string, over: Partial<SceneBuilding> = {}): void {
  for (let dy = 0; dy < 3; dy += 1) for (let dx = 0; dx < 3; dx += 1) stub.buildings.set(r.map.index(4 + dx, 4 + dy, Z), building(typeId, { dx, dy, role: 'pattern', ...over }));
}

/** Every building tile through one pass, in painter's order. */
function drawAll(r: Rig, stub: SceneStub, pass: LayerPass): void {
  const tiles = Array.from(stub.buildings.keys()).map((i) => r.tile(i % W, Math.floor(i / W) % H));
  tiles.sort((a, b) => a.u + a.v - (b.u + b.v) || a.u - b.u);
  for (const t of tiles) drawBuildings(r.ctx, t, pass);
}

const MAGENTA: Rgb = 0xff00ff;
const SIDE = 160;

/** The ops in a raster `SIDE` px square with world px (0, 0) at its centre column's left edge and the footprint's middle. */
function picture(r: Rig, ops: readonly DrawOp[]): Raster {
  const mid = r.proj.projectView(r.proj.viewOf(5, 5).u + 0.5, r.proj.viewOf(5, 5).v + 0.5, Z);
  const shifted = ops.map((op) => (op.kind === 'sprite' ? { ...op, x: op.x - mid.sx, y: op.y - mid.sy } : op));
  return new RasterBackend(atlas).draw({
    viewW: SIDE,
    viewH: SIDE,
    originX: SIDE / 2,
    originY: SIDE / 2 + 20,
    zoom: 1,
    background: MAGENTA,
    levels: [{ z: Z, layers: [{ key: 'k', version: 0, ops: shifted, bounds: { x0: 0, y0: 0, x1: 0, y1: 0 } }], moving: [], occluders: [] }],
    top: [],
  });
}

function rgbAt(r: Raster, x: number, y: number): number {
  const p = (y * r.width + x) * 4;
  return ((r.data[p] as number) << 16) | ((r.data[p + 1] as number) << 8) | (r.data[p + 2] as number);
}

describe('T-939 the buildings layer', () => {
  it('pieceOf: a 3 × 3 footprint at every orientation and turn shows each of its nine pieces once', () => {
    for (const turn of TURNS) {
      for (let o = 0; o < 4; o += 1) {
        const seen = new Set<string>();
        const facings = new Set<number>();
        for (let dy = 0; dy < 3; dy += 1) {
          for (let dx = 0; dx < 3; dx += 1) {
            const p = pieceOf(dx, dy, 3, 3, o, turn);
            seen.add(p.anim);
            facings.add(p.facing);
          }
        }
        expect(seen.size).toBe(9);
        expect(facings.size).toBe(1);
      }
    }
    // The unturned camera and orientation show the footprint as drawn: offset (dx, dy) at piece (dx, dy).
    expect(pieceOf(2, 0, 3, 3, 0, 0)).toEqual({ anim: '2,0', facing: 0 });
    // A half turn of the camera shows the far side, drawn facing 3, named by the view offset.
    expect(pieceOf(2, 0, 3, 3, 0, 2)).toEqual({ anim: '0,2', facing: 3 });
    // A quarter turn (either way) is a mirror, which shows at view (u, v) the drawn piece (v, u).
    for (const turn of [1, 3] as const) {
      const p = pieceOf(0, 0, 3, 3, 0, turn);
      expect([1, 2]).toContain(p.facing);
    }
    // The orientation turns the drawing as the camera does: orientation 1 unturned is drawn as orientation 0 a quarter turned.
    for (let o = 0; o < 4; o += 1) for (const turn of TURNS) expect(pieceOf(0, 0, 3, 3, o, turn).facing).toBe(pieceOf(0, 0, 3, 3, 0, ((o + turn) % 4) as Turn).facing);
  });

  it('quarterTurn: a front toward +x faces +u unturned, and the camera turns it', () => {
    expect(TURNS.map((t) => quarterTurn(0, t))).toEqual([0, 1, 2, 3]);
    expect([0, 1, 2, 3].map((o) => quarterTurn(o, 0))).toEqual([0, 1, 2, 3]);
  });

  it('a 3 × 3 workshop at every turn puts its nine pieces back together with no seam, its quarter turns mirrors', () => {
    const pictures = new Map<number, Raster>();
    for (const turn of TURNS) {
      const stub: SceneStub = { buildings: new Map() };
      const r = rig(stub, turn);
      workshop(stub, r, 'trade_depot');
      drawAll(r, stub, 'static');
      expect(r.calls.length).toBe(9);
      expect(new Set(r.calls.map((c) => c.o.anim)).size).toBe(9);
      const facing = r.calls[0]?.o.facing as number;
      const raster = picture(r, r.ops);
      // The floor runs on across every cut: each pixel inside the footprint's diamond (a pixel in from its edge) is drawn.
      const mid = { x: SIDE / 2, y: SIDE / 2 + 20 };
      for (let y = -34; y <= 34; y += 1) {
        for (let x = -46; x <= 46; x += 1) {
          if (Math.abs(x) / 48 + Math.abs(y) / 36 > 0.92) continue;
          expect(rgbAt(raster, mid.x + x, mid.y + y), `turn ${turn} px (${x}, ${y})`).not.toBe(MAGENTA);
        }
      }
      pictures.set(facing, raster);
    }
    expect(Array.from(pictures.keys()).sort()).toEqual([0, 1, 2, 3]);
    // A mirrored facing is its drawn facing flipped left to right, whole in shape; its side faces
    // are lit again, so the light stays on the screen's left and some pixels differ in shade.
    for (const [mirror, drawn] of [[1, 0], [2, 3]] as const) {
      const a = pictures.get(mirror) as Raster;
      const b = pictures.get(drawn) as Raster;
      let shape = 0;
      let same = 0;
      for (let y = 0; y < SIDE; y += 1) {
        for (let x = 0; x < SIDE; x += 1) {
          if ((rgbAt(a, x, y) === MAGENTA) === (rgbAt(b, SIDE - 1 - x, y) === MAGENTA)) shape += 1;
          if (rgbAt(a, x, y) === rgbAt(b, SIDE - 1 - x, y)) same += 1;
        }
      }
      expect(shape).toBe(SIDE * SIDE);
      expect(same).toBeLessThan(SIDE * SIDE);
    }
  });

  it('a workshop with a working loop is drawn every frame, looping while a job runs and still otherwise', () => {
    const stub: SceneStub = { buildings: new Map() };
    const r = rig(stub, 0, 0);
    workshop(stub, r, 'forge');
    drawAll(r, stub, 'static');
    expect(r.calls).toEqual([]);
    drawAll(r, stub, 'moving');
    expect(r.calls.length).toBe(9);
    expect(r.calls.some((c) => (c.o.anim ?? '').endsWith('/work'))).toBe(false);

    stub.working = true;
    const frames = new Set<number>();
    let loops = 0;
    for (let n = 0; n < 3; n += 1) {
      const w = rig(stub, 0, n * ISO_FRAME_MS);
      drawAll(w, stub, 'moving');
      const work = w.calls.filter((c) => (c.o.anim ?? '').endsWith('/work'));
      loops = work.length;
      for (const c of work) frames.add(c.op.frame.id);
    }
    expect(loops).toBeGreaterThan(0);
    expect(loops).toBeLessThan(9);
    expect(frames.size).toBe(loops * 3);
  });

  it('a workshop with no working loop stays in the static pass', () => {
    const stub: SceneStub = { buildings: new Map(), working: true };
    const r = rig(stub);
    workshop(stub, r, 'trade_depot');
    drawAll(r, stub, 'moving');
    expect(r.calls).toEqual([]);
    drawAll(r, stub, 'static');
    expect(r.calls.length).toBe(9);
  });

  it('a door draws open while the scene opens it (a creature in it), locked with its bar, across its walls, every frame', () => {
    const at = (x: number, y: number): number => x + y * W + Z * W * H;
    for (const [state, locked, anim] of [['open', false, 'open'], ['closed', false, 'idle'], ['closed', true, 'locked']] as const) {
      const stub: SceneStub = { buildings: new Map([[at(5, 5), building('door', { role: 'door', state, locked })]]) };
      const r = rig(stub, 0, 0, [[5, 4], [5, 6]]);
      drawAll(r, stub, 'static');
      expect(r.calls).toEqual([]);
      drawAll(r, stub, 'moving');
      expect(r.calls.length).toBe(1);
      const c = r.calls[0] as Call;
      expect(c.op.frame).toEqual(atlas.frame(atlas.resolve('building:door'), anim, 0, c.o.facing ?? 0));
    }
    // Walls north and south are ±v unturned: the door stands along v (facing 0); turned a quarter, along u (facing 1).
    const facingOf = (turn: Turn, walls: readonly (readonly [number, number])[]): number => {
      const stub: SceneStub = { buildings: new Map([[at(5, 5), building('door', { role: 'door', state: 'closed' })]]) };
      const r = rig(stub, turn, 0, walls);
      drawAll(r, stub, 'moving');
      return r.calls[0]?.o.facing as number;
    };
    expect(facingOf(0, [[5, 4], [5, 6]])).toBe(0);
    expect(facingOf(0, [[4, 5], [6, 5]])).toBe(1);
    expect(facingOf(1, [[5, 4], [5, 6]])).toBe(1);
  });

  it('a planned building is half-opaque in text_dim, one under construction the scaffold, a wreck a step darker', () => {
    const at = 5 + 5 * W + Z * W * H;
    const planned: SceneStub = { buildings: new Map([[at, building('table', { stage: 'planned' })]]) };
    let r = rig(planned);
    drawAll(r, planned, 'static');
    expect(r.ops.length).toBe(1);
    const op = r.ops[0] as SpriteOp;
    expect(op.alpha).toBe(PLANNED_ALPHA);
    expect(op.tint).toBe(palette.color('text_dim'));
    expect(r.occluders).toEqual([]);

    const constructing: SceneStub = { buildings: new Map([[at, building('table', { stage: 'constructing' })]]) };
    r = rig(constructing);
    drawAll(r, constructing, 'static');
    expect(r.calls.map((c) => c.key)).toEqual(['building:scaffold']);
    expect(r.calls[0]?.o.tint).toBe(palette.color('brown'));
    // Where no art draws the scaffold, its poles and rails are lines.
    r = rig(constructing, 0, 0, [], bareAtlas);
    drawAll(r, constructing, 'static');
    expect(r.ops.length).toBeGreaterThan(4);
    expect(r.ops.every((o) => o.kind === 'line')).toBe(true);

    const wreck: SceneStub = { buildings: new Map([[at, building('table', { stage: 'wreck' })]]) };
    r = rig(wreck);
    drawAll(r, wreck, 'static');
    expect(r.calls[0]?.o.steps).toBe(1);
    expect((r.ops[0] as SpriteOp).tint).toBe(palette.dim(0xffffff, 1));
  });

  it('a building with no art draws its glyph fallback', () => {
    expect(bareAtlas.resolve('building:wall').def).toBeNull();
    const at = 5 + 5 * W + Z * W * H;
    const stub: SceneStub = { buildings: new Map([[at, building('wall', { stage: 'planned' })]]) };
    const r = rig(stub, 0, 0, [], bareAtlas);
    drawAll(r, stub, 'static');
    expect((r.ops[0] as SpriteOp).frame).toEqual(bareAtlas.frame(bareAtlas.resolve('building:wall'), 'idle', 0, 0));
  });

  it('states are animations: a lever on, a trap sprung, a raised bridge; a ruin\'s armed trap ringed in red', () => {
    const at = 5 + 5 * W + Z * W * H;
    for (const [type, role, state] of [['lever', 'lever', 'on'], ['spike_trap', 'trap', 'sprung'], ['drawbridge', 'bridge', 'raised']] as const) {
      const stub: SceneStub = { buildings: new Map([[at, building(type, { role, state })]]) };
      const r = rig(stub);
      drawAll(r, stub, 'static');
      expect(r.calls[0]?.o.anim).toBe(state);
      expect((r.ops[0] as SpriteOp).frame).toEqual(atlas.frame(atlas.resolve(`building:${type}`), state, 0, r.calls[0]?.o.facing ?? 0));
      expect((r.ops[0] as SpriteOp).frame).not.toEqual(atlas.frame(atlas.resolve(`building:${type}`), 'idle', 0, r.calls[0]?.o.facing ?? 0));
    }
    const stub: SceneStub = { buildings: new Map([[at, building('spike_trap', { role: 'trap', state: 'armed', danger: true })]]) };
    const r = rig(stub);
    drawAll(r, stub, 'static');
    expect(r.ops.at(-1)).toMatchObject({ kind: 'diamond', fill: false, color: palette.color('red') });
  });

  it('a cage holding a creature is drawn in three passes: its back, the creature, its front', () => {
    const at = 5 + 5 * W + Z * W * H;
    const wolf = registry.table('creatures').index('wolf');
    const stub: SceneStub = { buildings: new Map([[at, building('cage_building', { role: 'cage', occupant: 99 })]]), creatureSpecies: wolf };
    const r = rig(stub);
    drawAll(r, stub, 'static');
    expect(r.calls).toEqual([]);
    drawAll(r, stub, 'moving');
    expect(r.calls.map((c) => `${c.key}:${c.o.anim ?? ''}`)).toEqual(['building:cage_building:back', 'creature:wolf:idle', 'building:cage_building:front']);
    stub.buildings.set(at, building('cage_building', { role: 'cage' }));
    const empty = rig(stub);
    drawAll(empty, stub, 'moving');
    expect(empty.calls.map((c) => c.o.anim)).toEqual(['idle']);
  });

  it('the hearth glows under itself, the glow pulsing on the 1000 ms clock', () => {
    const at = 5 + 5 * W + Z * W * H;
    const stub: SceneStub = { buildings: new Map([[at, building('hearth', { role: 'hearth' })]]) };
    const alphas = [0, 1000].map((ms) => {
      const r = rig(stub, 0, ms);
      drawAll(r, stub, 'moving');
      expect(r.ops[0]).toMatchObject({ kind: 'diamond', fill: true, color: palette.color('hearth_orange') });
      expect(r.ops[1]?.kind).toBe('sprite');
      return (r.ops[0] as DrawOp & { alpha: number }).alpha;
    });
    expect(alphas[0]).not.toBe(alphas[1]);
  });

  it('a static picture that rises above its tile is an occluder; a flat one is not', () => {
    const at = 5 + 5 * W + Z * W * H;
    const tall: SceneStub = { buildings: new Map([[at, building('statue')]]) };
    let r = rig(tall);
    drawAll(r, tall, 'static');
    expect(r.occluders).toEqual(r.ops);
    const flat: SceneStub = { buildings: new Map([[at, building('pressure_plate', { role: 'plate' })]]) };
    r = rig(flat);
    drawAll(r, flat, 'static');
    expect(r.ops.length).toBe(1);
    expect(r.occluders).toEqual([]);
    expect(OCCLUDER_RISE_PX).toBeGreaterThan(0);
  });

  it('a charge packed on a wall face is drawn as what was packed on the floor before it', () => {
    const r0 = rig({ buildings: new Map() }, 0, 0, [[4, 5]]);
    const face = r0.map.index(4, 5, Z);
    const stub: SceneStub = { buildings: new Map(), charges: new Map([[face, 'powder_keg']]) };
    const r = rig(stub, 0, 0, [[4, 5]]);
    // (5, 5) has the face at −u (west, unturned); (4, 6) has it at −v (north).
    drawBuildings(r.ctx, r.tile(5, 5), 'static');
    drawBuildings(r.ctx, r.tile(4, 6), 'static');
    drawBuildings(r.ctx, r.tile(6, 5), 'static');
    expect(r.calls.map((c) => c.key)).toEqual(['item:powder_keg', 'item:powder_keg']);
    expect(r.calls[0]?.op.x).toBeLessThan(r.tile(5, 5).sx);
    expect(r.calls[1]?.op.x).toBeGreaterThan(r.tile(4, 6).sx);
  });

  it('lookOf: a flickering light is drawn every frame, a plain table once with its chunk', () => {
    const r = rig({ buildings: new Map() });
    expect(lookOf(r.ctx, r.tile(5, 5), building('candle_stand')).moving).toBe(true);
    expect(lookOf(r.ctx, r.tile(5, 5), building('table')).moving).toBe(false);
    expect(lookOf(r.ctx, r.tile(5, 5), building('candle_stand', { stage: 'wreck' })).moving).toBe(false);
  });
  it('the state changes with events of their own mark the chunk round the building, or the face', () => {
    const at = { x: 40, y: 40 };
    const readers = { has: () => false, entities: { alive: () => true, get: () => at } } as unknown as ReaderSet;
    const events: readonly GameEvent[] = [
      { type: 'MechanismToggled', id: 3, newState: 'on' },
      { type: 'TrapSpent', trapId: 3 },
      { type: 'TrapRearmed', trapId: 3 },
      { type: 'JobClaimed', jobType: 'build', target: 3 },
    ] as unknown as GameEvent[];
    for (const e of events) {
      const cache = new LayerCache(96, 96);
      const before = cache.version(2, 2);
      cache.onEvents([e]);
      cache.resolve(readers);
      expect(cache.version(2, 2), e.type).toBe(before + 1);
      expect(cache.version(0, 0), e.type).toBe(0);
    }
    const cache = new LayerCache(96, 96);
    cache.onEvents([{ type: 'JobClaimed', jobType: 'haul', target: 3 } as unknown as GameEvent]);
    cache.resolve(readers);
    expect(cache.version(2, 2)).toBe(0);
    cache.onEvents([{ type: 'ChargePacked', tile: 40 + 40 * 96, dwarfId: 1, kegs: 1 } as unknown as GameEvent]);
    expect(cache.version(2, 2)).toBe(1);
  });
});

describe('T-1003 a charge taken up redraws its face', () => {
  it('a charge laid then taken up, with no event, bumps its chunk on the next frame', () => {
    const face = 40 + 40 * 96;
    let charges: { tile: number; item: string }[] = [];
    const terrain = { charges: () => charges };
    const readers = { has: (id: string) => id === '03', of: () => terrain, entities: { alive: () => true, get: () => undefined } } as unknown as ReaderSet;
    const cache = new LayerCache(96, 96);
    cache.resolve(readers);
    expect(cache.version(2, 2)).toBe(0);
    charges = [{ tile: face, item: 'powder_keg' }];
    cache.resolve(readers);
    expect(cache.version(2, 2)).toBe(1);
    // Nothing changed: nothing marked.
    cache.resolve(readers);
    expect(cache.version(2, 2)).toBe(1);
    // Taken up (`UndoDesignation` before the fuse is lit): no event, and the face is redrawn.
    charges = [];
    cache.resolve(readers);
    expect(cache.version(2, 2)).toBe(2);
    expect(cache.version(0, 0)).toBe(0);
  });
});
