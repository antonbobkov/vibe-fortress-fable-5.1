/**
 * The blast: `02-systems/03-terrain-and-mining.md` § Blasting. One module for every blast the game
 * has: a fortress charge when its fuse burns down, a charge that misfires while it is packed, and
 * (later) a hostile powder crew's charge, a burst rune's line and the blasting oil whose carrier
 * is jolted. Its rules read one set of constants (`./constants`), so the player learns one thing.
 *
 * A blast is a {@link BlastSpec}: where it is centred, its shape and its strength (kegs). The shape
 * gives the tiles it clears; every tile but deepsilver and the map's bottom level opens, the lowest
 * level of the shape becoming floor. Creatures in it take a heavy blunt wound to every part, and
 * those within `BLAST_KNOCK_RADIUS` of it are knocked down. Items are destroyed, except metal ones,
 * which fall to the floor. The rock is half lost (§ Blasting, the yield). Buildings go too: 14 removes
 * the ones `Blasted` names. Noise: 15's thoughts and 18's cavern creatures read the same event.
 *
 * {@link detonate} is the entry point; 03's terrain API exposes it as `blast(spec, ctx)`.
 */

import { C, ItemFlag } from '@core/components';
import { TileFlag, TileKind, isSolidBottomed, type Map3D } from '@core/map3d';
import type { RngStream } from '@core/rng';
import type { BlastDirection, BlastRequest, TickContext } from '@core/system';
import { BODY_SLOTS, type EntityId, type TileIndex } from '@core/types';
import { isRock, type TerrainCore } from './api';
import {
  BLAST_CAP_HEIGHT,
  BLAST_CAP_KEGS,
  BLAST_CAP_WIDTH,
  BLAST_GEM_SHATTER_PERMILLE,
  BLAST_GREAT_HEIGHT,
  BLAST_GREAT_KEGS,
  BLAST_GREAT_WIDTH,
  BLAST_KNOCK_PERCENT,
  BLAST_KNOCK_RADIUS,
  BLAST_KNOCK_TICKS,
  BLAST_ONE_HEIGHT,
  BLAST_ONE_WIDTH,
  BLAST_SOIL_DROP_PERMILLE,
  BLAST_STONE_DROP_PERMILLE,
  BLAST_WOUND_PERCENT,
  BURST_RUNE_LENGTH,
  MISFIRE_WOUND_PERCENT,
  MISFIRE_EARLIEST_PERMILLE,
  MISFIRE_LATEST_PERMILLE,
  MISFIRE_PERMILLE_SKILLED,
  MISFIRE_PERMILLE_UNSKILLED,
  MISFIRE_SKILL_CAP,
  MISFIRE_SLAB_PERMILLE,
} from './constants';
import { burnableTile, floorUnderConstruction } from './rules/transitions';
import type { ItemsReader } from '@systems/items';

/** The rng stream every blast and misfire roll draws on, so digging draws the same numbers as before. */
export const BLAST_STREAM = '03.blast';

/**
 * The shape of a blast. `cube`: a box sized by the strength (§ Blasting's table). `slab`: a misfire
 * past half packed, 3×3×1 on the keg's level. `face`: a misfire under half packed, the face tile
 * alone, which knocks down what stands within 1 tile of the keg and wounds no one heavily. `line`:
 * a burst rune's, 1×1 and `length` tiles deep from the face, in its direction on its level.
 */
export type BlastShape = BlastRequest['shape'];

/** Who set it off: a packed charge, a charge that misfired, or a hostile's. */
export type BlastCause = BlastRequest['cause'];

/**
 * A blast: its centre (the box's centre column and its lowest level: a charge's face, a misfire's
 * keg), its shape, its strength (kegs; a cask of blasting oil counts two), its cause and the miner or
 * hostile whose charge it was (0 for none).
 */
export type BlastSpec = BlastRequest;

/** What a blast did, for its tests and arenas. */
export interface BlastOutcome {
  /** Its strength after the chain (kegs), and the kegs that joined it from its tiles. */
  readonly kegs?: number;
  readonly chained?: number;
  /** The tiles it cleared, ascending. */
  readonly cleared: readonly TileIndex[];
  /** Creatures wounded heavily (inside) and knocked down (around it). */
  readonly wounded: readonly EntityId[];
  readonly knocked: readonly EntityId[];
  /** The items it left: type id → count. */
  readonly drops: Readonly<Record<string, number>>;
}

/** The step of a burst rune's line, by its direction: north is toward y 0. */
export const LINE_STEP: Readonly<Record<BlastDirection, readonly [number, number]>> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

/** The directions a burst rune is set in, in the order the tool turns through them. */
export const BLAST_DIRECTIONS: readonly BlastDirection[] = ['n', 'e', 's', 'w'];

/**
 * What a burst rune's line does at a tile it reaches: `go` clears it and runs on; `last` clears it and
 * stops there (wardstone: the line opens a doorway one tile in); `halt` stops before it (a tile that
 * holds: deepsilver, the map's bottom level).
 */
export type LineStop = (i: TileIndex) => 'go' | 'last' | 'halt';

/**
 * § Blasting, the burst rune: the tiles of a line from `centre`, `length` deep in `dir` on its level,
 * in the order it runs, clipped to the map and cut where `stop` says.
 */
export function lineTiles(map: Map3D, centre: TileIndex, dir: BlastDirection, length: number, stop?: LineStop): TileIndex[] {
  const out: TileIndex[] = [];
  const [dx, dy] = LINE_STEP[dir];
  const z = map.zOf(centre);
  for (let k = 0; k < length; k += 1) {
    const x = map.xOf(centre) + dx * k;
    const y = map.yOf(centre) + dy * k;
    if (!map.inBounds(x, y, z)) break;
    const t = map.index(x, y, z);
    const at = stop === undefined ? 'go' : stop(t);
    if (at === 'halt') break;
    out.push(t);
    if (at === 'last') break;
  }
  return out;
}

/** § Blasting, the burst rune: where its line stops in the live map (03's facts). */
export function lineStop(core: TerrainCore): LineStop {
  const map = core.host.map;
  return (i) => holdsBlast(core, i) ? 'halt' : map.kindAt(i) !== TileKind.Open && core.host.facts.stopsLine(map.materialAt(i)) ? 'last' : 'go';
}

/** A box of tiles, inclusive. */
export interface BlastBox {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly z0: number;
  readonly z1: number;
}

/** § Blasting: the cube's width and height for a charge of `kegs` (the cap from `BLAST_CAP_KEGS`). */
export function cubeSize(kegs: number): { readonly width: number; readonly height: number } {
  if (kegs >= BLAST_CAP_KEGS) return { width: BLAST_CAP_WIDTH, height: BLAST_CAP_HEIGHT };
  if (kegs >= BLAST_GREAT_KEGS) return { width: BLAST_GREAT_WIDTH, height: BLAST_GREAT_HEIGHT };
  return { width: BLAST_ONE_WIDTH, height: BLAST_ONE_HEIGHT };
}

/**
 * The box a blast clears, clipped to the map: centred on the centre's column, standing on its level
 * (the lowest level of the box is the centre's), so a charge packed beside a passage leaves a hall
 * level with it. Null for a `face` blast, which clears one tile.
 */
export function blastBox(map: Map3D, spec: BlastSpec, stop?: LineStop): BlastBox | null {
  if (spec.shape.kind === 'face') return null;
  if (spec.shape.kind === 'line') return boxOf(map, lineTiles(map, spec.centre, spec.shape.dir, spec.shape.length, stop), spec.centre);
  const size = spec.shape.kind === 'slab' ? { width: 3, height: 1 } : cubeSize(spec.strength);
  const half = (size.width - 1) >> 1;
  const x = map.xOf(spec.centre);
  const y = map.yOf(spec.centre);
  const z = map.zOf(spec.centre);
  return {
    x0: Math.max(0, x - half),
    x1: Math.min(map.w - 1, x + half),
    y0: Math.max(0, y - half),
    y1: Math.min(map.h - 1, y + half),
    z0: z,
    z1: Math.min(map.d - 1, z + size.height - 1),
  };
}

/** The box around some tiles (the centre's own when there are none). */
function boxOf(map: Map3D, tiles: readonly TileIndex[], centre: TileIndex): BlastBox {
  const all = tiles.length > 0 ? tiles : [centre];
  const xs = all.map((t) => map.xOf(t));
  const ys = all.map((t) => map.yOf(t));
  const zs = all.map((t) => map.zOf(t));
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), z0: Math.min(...zs), z1: Math.max(...zs) };
}

function boxTiles(map: Map3D, box: BlastBox): TileIndex[] {
  const out: TileIndex[] = [];
  for (let z = box.z0; z <= box.z1; z += 1) {
    for (let y = box.y0; y <= box.y1; y += 1) for (let x = box.x0; x <= box.x1; x += 1) out.push(map.index(x, y, z));
  }
  return out;
}

/** The tiles a blast clears, ascending (a line cut where `stop` says). */
export function blastTiles(map: Map3D, spec: BlastSpec, stop?: LineStop): TileIndex[] {
  if (spec.shape.kind === 'face') return map.validIndex(spec.shape.face) ? [spec.shape.face] : [];
  if (spec.shape.kind === 'line') return lineTiles(map, spec.centre, spec.shape.dir, spec.shape.length, stop).sort((a, b) => a - b);
  const box = blastBox(map, spec);
  return box === null ? [] : boxTiles(map, box);
}

/** The box grown by `ring` tiles every way (the knock-down region, and a charge's fuse zone), clipped. */
export function grownBox(map: Map3D, box: BlastBox, ring: number): BlastBox {
  return {
    x0: Math.max(0, box.x0 - ring),
    x1: Math.min(map.w - 1, box.x1 + ring),
    y0: Math.max(0, box.y0 - ring),
    y1: Math.min(map.h - 1, box.y1 + ring),
    z0: Math.max(0, box.z0 - ring),
    z1: Math.min(map.d - 1, box.z1 + ring),
  };
}

/**
 * § Blasting, the fuse: a charge's closed zone, its cube and a ring of `BLAST_KNOCK_RADIUS` tiles
 * around it every way (what the blast knocks down), ascending.
 */
export function fuseZone(map: Map3D, centre: TileIndex, kegs: number, rune?: BlastDirection): TileIndex[] {
  const shape: BlastShape = rune === undefined ? { kind: 'cube' } : { kind: 'line', dir: rune, length: BURST_RUNE_LENGTH };
  const box = blastBox(map, { centre, shape, strength: kegs, cause: 'charge', byId: 0 });
  return box === null ? [] : boxTiles(map, grownBox(map, box, BLAST_KNOCK_RADIUS));
}

function inBox(map: Map3D, box: BlastBox, i: TileIndex): boolean {
  const x = map.xOf(i);
  const y = map.yOf(i);
  const z = map.zOf(i);
  return x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1 && z >= box.z0 && z <= box.z1;
}

/**
 * § Blasting, the misfire: the chance (per mille) that a charge of `kegs` packed by a miner of this
 * mining skill misfires: 1 in 8 at skill 0, falling evenly to 1 in 40 at `MISFIRE_SKILL_CAP`; a
 * great charge, packed for twice as long, has twice the chance.
 */
export function misfirePermille(skill: number, kegs = 1): number {
  const s = Math.max(0, Math.min(MISFIRE_SKILL_CAP, Math.trunc(skill)));
  const one = MISFIRE_PERMILLE_UNSKILLED - Math.trunc(((MISFIRE_PERMILLE_UNSKILLED - MISFIRE_PERMILLE_SKILLED) * s) / MISFIRE_SKILL_CAP);
  return Math.min(1000, kegs >= BLAST_GREAT_KEGS ? one * 2 : one);
}

/**
 * The one roll of a charge, when its packing starts: 0 when it holds, else the progress (per mille
 * of the packing, `MISFIRE_EARLIEST_PERMILLE`–`MISFIRE_LATEST_PERMILLE`) at which it goes off. A
 * hostile crew's charge rolls with its own chance (`permille`).
 */
export function rollMisfire(rng: RngStream, permille: number): number {
  if (!rng.chance(permille)) return 0;
  return rng.int(MISFIRE_EARLIEST_PERMILLE, MISFIRE_LATEST_PERMILLE);
}

/** The shape of a misfire at this progress (per mille): the face tile below half, a 3×3×1 slab past it. */
export function misfireShape(progress: number, face: TileIndex): BlastShape {
  return progress >= MISFIRE_SLAB_PERMILLE ? { kind: 'slab' } : { kind: 'face', face };
}

/** Whether a blast leaves the tile standing: the map's bottom level and deepsilver ("the pale metal holds"). */
export function holdsBlast(core: TerrainCore, i: TileIndex): boolean {
  const map = core.host.map;
  return map.zOf(i) === 0 || core.host.facts.holdsBlast(map.materialAt(i));
}

/** The creatures standing on the tiles, ascending and once each. */
function creaturesOn(core: TerrainCore, tiles: Iterable<TileIndex>): EntityId[] {
  const out = new Set<EntityId>();
  for (const t of tiles) for (const id of core.host.entitiesAt(t)) if (core.host.entities.kind(id) === 'creature') out.add(id);
  return [...out].sort((a, b) => a - b);
}

/**
 * A heavy blunt wound to every part: `percent` of the part's hit points (`BLAST_WOUND_PERCENT`; a
 * misfire's slab, `MISFIRE_WOUND_PERCENT`).
 */
export function woundHeavily(ctx: Pick<TickContext, 'emit'> & { readonly world: Pick<TickContext['world'], 'entities'> }, id: EntityId, percent: number): void {
  const body = ctx.world.entities.get(id, C.Body);
  if (body === undefined) return;
  body.parts.forEach((part, k) => {
    const slot = BODY_SLOTS[k];
    if (slot === undefined || part.destroyed) return;
    const amount = Math.max(1, Math.ceil((part.maxHp * percent) / 100));
    ctx.emit({ type: 'DamageDealt', defenderId: id, part: slot, damageType: 'blunt', amount, attackerId: 0, weaponId: 0 });
  });
}

/** Tell of a blast that is not `applyBlast`'s: the keg at a hold's gate (27 § The fight, The hold), which opens the gate and nothing else. */
export function tellBlast(ctx: Pick<TickContext, 'emit'>, tile: TileIndex, tiles: readonly TileIndex[], cause: 'charge' | 'rune', byId: EntityId): void {
  ctx.emit({ type: 'Blasted', tile, tiles: tiles.slice(), kegs: 1, cause, byId });
}

/** Knocked down: a light blunt wound to one part and `BLAST_KNOCK_TICKS` on the ground. */
export function knockDown(ctx: Pick<TickContext, 'emit' | 'tick'> & { readonly world: Pick<TickContext['world'], 'entities'> }, rng: RngStream, id: EntityId): void {
  const body = ctx.world.entities.get(id, C.Body);
  if (body !== undefined && body.parts.length > 0) {
    const k = rng.int(0, Math.min(body.parts.length, BODY_SLOTS.length) - 1);
    const part = body.parts[k];
    const slot = BODY_SLOTS[k];
    if (part !== undefined && slot !== undefined && !part.destroyed) {
      const amount = Math.max(1, Math.ceil((part.maxHp * BLAST_KNOCK_PERCENT) / 100));
      ctx.emit({ type: 'DamageDealt', defenderId: id, part: slot, damageType: 'blunt', amount, attackerId: 0, weaponId: 0 });
    }
  }
  ctx.emit({ type: 'CreatureStunned', id, until: ctx.tick + BLAST_KNOCK_TICKS });
}

/**
 * The items lying on the cleared tiles: what is not metal is destroyed (a container's contents
 * first, each by the same rule), and the metal ones are returned to fall once the tiles are open.
 */
function blastItems(core: TerrainCore, ctx: TickContext, tiles: readonly TileIndex[]): EntityId[] {
  const entities = ctx.world.entities;
  const items = ctx.world.services.items;
  const facts = core.host.facts;
  const metal: EntityId[] = [];
  const handle = (id: EntityId): void => {
    const item = entities.get(id, C.Item);
    if (item === undefined) return;
    const container = entities.get(id, C.Container);
    if (container !== undefined) {
      for (const inner of container.contents.slice()) {
        const it = entities.get(inner, C.Item);
        if (it === undefined) continue;
        if (facts.isMetal(it.material)) {
          items?.takeOut(inner);
          metal.push(inner);
        } else handle(inner);
      }
    }
    if (facts.isMetal(item.material)) metal.push(id);
    else if (items !== null) items.destroy(id, 'blasted');
    else entities.destroy(id);
  };
  // A corpse destroyed drops what it carried that is not clothing: the tiles are looked at again.
  for (let pass = 0; pass < 3; pass += 1) {
    let any = false;
    for (const t of tiles) {
      for (const id of core.host.entitiesAt(t).slice()) {
        if (core.host.entities.kind(id) !== 'item' || metal.includes(id)) continue;
        any = true;
        handle(id);
      }
    }
    if (!any) break;
  }
  return metal;
}

/**
 * § Blasting, chains: the powder kegs a blast's tiles hold join it. Kegs lying on its tiles, kegs
 * carried by a creature standing on them and charges packed in them add their kegs to its strength,
 * and the blast becomes a cube of that strength centred where it was (a misfire's slab and a bag's
 * face with them, from no kegs of their own); the grown cube is looked at again, until it holds no
 * more or it reaches `BLAST_CAP_KEGS`. A charge that joins is taken up (its zone opens); the kegs
 * that join stay where they are and go with the blast's items. The kegs of a blast trap on its tiles
 * (19's `trapLoadAt`) join too, and are spent. Returns the blast as it goes off.
 */
export function joinChain(core: TerrainCore, spec: BlastSpec, ctx: TickContext): { spec: BlastSpec; chained: number } {
  const map = core.host.map;
  const facts = core.host.facts;
  const entities = ctx.world.entities;
  const carried = ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13') : null;
  // 19 § Trap kinds, the blast trap: the kegs a blast trap on a tile holds (installed, so on no tile).
  const traps = ctx.readers.has('19') ? ctx.readers.of<{ trapLoadAt?(tile: TileIndex): EntityId[] }>('19') : null;
  const seen = new Set<EntityId>();
  const base = spec.shape.kind === 'cube' ? spec.strength : 0;
  let chained = 0;
  let current = spec;
  const stop = lineStop(core);
  const kegsOf = (id: EntityId): number => {
    const item = entities.get(id, C.Item);
    return item === undefined ? 0 : facts.kegsOf(item.type) * Math.max(1, item.count);
  };
  for (;;) {
    let joined = 0;
    const tiles = blastTiles(map, current, stop);
    for (const t of tiles) {
      for (const id of core.host.entitiesAt(t)) {
        const kind = core.host.entities.kind(id);
        if (kind === 'item' && !seen.has(id)) {
          const n = kegsOf(id);
          if (n > 0) { seen.add(id); joined += n; }
        } else if (kind === 'creature' && carried !== null) {
          for (const c of carried.carriedItems(id)) {
            if (seen.has(c)) continue;
            const n = kegsOf(c);
            if (n > 0) { seen.add(c); joined += n; }
          }
        }
      }
      for (const id of traps?.trapLoadAt?.(t) ?? []) {
        if (seen.has(id)) continue;
        const n = kegsOf(id);
        if (n > 0) { seen.add(id); joined += n; }
      }
      const charge = core.chargeAt(t);
      if (charge !== undefined) {
        core.removeCharge(t);
        joined += charge.kegs;
      }
    }
    if (joined === 0) break;
    chained += joined;
    const strength = Math.min(BLAST_CAP_KEGS, base + chained);
    const grown: BlastSpec = { ...spec, shape: { kind: 'cube' }, strength };
    const before = current.shape.kind === 'cube' ? current.strength : -1;
    current = grown;
    // At the cap the cube grows no more; one last look takes up the charges it holds.
    if (before >= BLAST_CAP_KEGS) break;
  }
  // Carried kegs that joined go with the blast: they are taken from their carriers' hands; so do a
  // blast trap's, which lie on no tile for the blast's items to take.
  const items = ctx.world.services.items;
  for (const id of seen) {
    const item = entities.get(id, C.Item);
    if (item !== undefined && (item.carriedBy !== 0 || (item.flags & ItemFlag.Installed) !== 0)) {
      if (items !== null) items.destroy(id, 'blasted');
      else entities.destroy(id);
    }
  }
  return { spec: current, chained };
}

/**
 * Set off a blast (§ Blasting). Every tile of the shape opens and its lowest level becomes floor,
 * except deepsilver and the map's bottom level; fluids stay and flow (04 reads `TilesChanged`).
 * Creatures inside take heavy wounds, those within `BLAST_KNOCK_RADIUS` are knocked down; items
 * are destroyed but metal, which falls; the rock is half lost; burnable ground left catches fire;
 * a breach opens a cavern; unsupported constructions collapse. Emits `Blasted`.
 */
export function detonate(core: TerrainCore, request: BlastSpec, ctx: TickContext, rng: RngStream): BlastOutcome {
  const map = core.host.map;
  const facts = core.host.facts;
  if (!map.validIndex(request.centre)) return { cleared: [], wounded: [], knocked: [], drops: {} };
  const { spec, chained } = joinChain(core, request, ctx);
  const stop = lineStop(core);
  const tiles = blastTiles(map, spec, stop).filter((t) => !holdsBlast(core, t));
  const box = blastBox(map, spec, stop);
  const bottom = box === null ? map.zOf(spec.centre) : box.z0;

  // Creatures: heavy wounds inside, knocked down around. A face misfire wounds no one heavily: it
  // knocks down what stands within 1 tile of the keg.
  const inside = spec.shape.kind === 'face' ? [] : creaturesOn(core, tiles);
  const around: TileIndex[] = [];
  if (box === null) {
    const keg = { x0: map.xOf(spec.centre), x1: map.xOf(spec.centre), y0: map.yOf(spec.centre), y1: map.yOf(spec.centre), z0: map.zOf(spec.centre), z1: map.zOf(spec.centre) };
    around.push(...boxTiles(map, grownBox(map, keg, 1)));
  } else {
    const ring = grownBox(map, box, BLAST_KNOCK_RADIUS);
    for (const t of boxTiles(map, ring)) if (!inBox(map, box, t)) around.push(t);
  }
  const knocked = creaturesOn(core, around).filter((id) => !inside.includes(id));
  const percent = spec.shape.kind === 'slab' ? MISFIRE_WOUND_PERCENT : BLAST_WOUND_PERCENT;
  for (const id of inside) woundHeavily(ctx, id, percent);
  for (const id of knocked) knockDown(ctx, rng, id);

  // Items: destroyed, but metal, which falls once the tiles are open.
  const metal = blastItems(core, ctx, tiles);

  // The tiles, and the yield (§ Blasting, the yield: the cost of speed).
  const changes: { tile: TileIndex; kind: TileKind; material: number; clear: number }[] = [];
  const oreTiles = new Map<number, number>();
  const pending: { type: string; material: number }[] = [];
  let stone = false;
  const clear = TileFlag.Constructed | TileFlag.Smoothed | TileFlag.Engraved | TileFlag.Grass | TileFlag.Snow | TileFlag.Web | TileFlag.Mud;
  for (const t of tiles) {
    const kind = map.kindAt(t);
    if (kind === TileKind.Open) continue;
    const material = map.materialAt(t);
    const built = map.hasFlag(t, TileFlag.Constructed);
    const plant = kind === TileKind.Tree || kind === TileKind.Sapling || kind === TileKind.Shrub;
    if (!built && !plant) {
      const cls = facts.classOf(material);
      if (cls === 'stone') {
        stone = true;
        if (rng.chance(BLAST_STONE_DROP_PERMILLE)) pending.push({ type: 'raw_stone', material });
      } else if (cls === 'ore' || cls === 'bone') {
        oreTiles.set(material, (oreTiles.get(material) ?? 0) + 1);
      } else if (cls === 'gem') {
        if (!rng.chance(BLAST_GEM_SHATTER_PERMILLE)) pending.push({ type: 'rough_gem', material });
      } else if (cls === 'soil' && facts.dropsSoil(material)) {
        if (rng.chance(BLAST_SOIL_DROP_PERMILLE)) pending.push({ type: 'soil_load', material });
      }
    }
    // The lowest level becomes floor: of the tile's own rock, or of the ground under what stood on
    // it (a plant, a construction). A built floor over open air goes with the blast.
    let floorMaterial = material;
    if (plant || built) floorMaterial = floorUnderConstruction(map, t);
    // A stair down on the lowest level keeps its way down: a blast opens what is above the stairwell
    // and fills nothing in (a gatehouse's stair to the halls survives a charge at its door).
    if (map.zOf(t) === bottom && (kind === TileKind.StairsDown || kind === TileKind.StairsUpDown)) changes.push({ tile: t, kind: TileKind.StairsDown, material, clear });
    else if (map.zOf(t) === bottom && floorMaterial >= 0) changes.push({ tile: t, kind: TileKind.Floor, material: floorMaterial, clear });
    else changes.push({ tile: t, kind: TileKind.Open, material: 0, clear });
  }
  for (const [material, n] of [...oreTiles].sort((a, b) => a[0] - b[0])) {
    const count = Math.floor(n / 2);
    const type = facts.classOf(material) === 'bone' ? facts.boneItem(material) : 'ore';
    for (let k = 0; k < count; k += 1) pending.push({ type, material });
  }
  // § Discovery: the rock this blast opens is no cavern's, whatever band it lies in.
  const cleared = new Set<TileIndex>(changes.filter((c) => isRock(map.kindAt(c.tile))).map((c) => c.tile));
  for (const c of changes) {
    core.engravings.delete(c.tile);
    core.clearDesignation(c.tile);
  }
  const stairs = brokenStairs(map, changes, box);
  // `03` § Sealed vaults: what lay in a shut chamber's cleared tiles is lost when it opens (but metal).
  core.noteBlast(tiles);
  core.writeMany(changes);
  if (stone) core.rockDug = true;

  // Creatures on tiles now open fall (22 movement helper).
  const movement = ctx.world.services.movement;
  if (movement !== null) {
    for (const id of creaturesOn(core, tiles)) {
      const at = movement.tileOf(id);
      if (at >= 0 && map.kindAt(at) === TileKind.Open) movement.fall(id, ctx);
    }
  }

  // The yield, scattered over the floor the blast left.
  const floors = tiles.filter((t) => map.zOf(t) === bottom && isSolidBottomed(map.kindAt(t)));
  const drops: Record<string, number> = {};
  for (const d of pending) {
    const at = floors.length > 0 ? floors[rng.int(0, floors.length - 1)] as TileIndex : core.landingTile(spec.centre);
    core.drop(d.type, d.material, 1, at, 'blast');
    drops[d.type] = (drops[d.type] ?? 0) + 1;
  }
  // Metal items fall to the floor below where they lay.
  const items = ctx.world.services.items;
  for (const id of metal) {
    const at = movement?.tileOf(id) ?? -1;
    const from = at >= 0 ? at : spec.centre;
    if (!isSolidBottomed(map.kindAt(from))) items?.dropAt(id, core.landingTile(from));
    else if (at < 0) items?.dropAt(id, from);
  }

  // Discovery: a breach first (it needs the undiscovered neighbours), then the changed tiles.
  const from = core.cavernWatch.length > 0 && spec.byId !== 0 ? movement?.tileOf(spec.byId) ?? -1 : -1;
  for (const c of changes) core.checkOpened(c.tile, from, cleared);
  for (const c of changes) core.checkBreach(c.tile, cleared);
  for (const c of changes) core.discoverAround(c.tile, spec.byId);

  // Burnable ground the blast left, and beside it, catches fire (05 queues the ignition); a face
  // blast's shape is its one tile, so its ring is the 3×3×3 around it.
  const burnRing = boxTiles(map, grownBox(map, box ?? boxOf(map, tiles, spec.centre), 1));
  for (const t of burnRing) {
    if (map.hasFlag(t, TileFlag.Burning) || map.hasFlag(t, TileFlag.Wet)) continue;
    if (burnableTile(map, t, facts)) ctx.emit({ type: 'TileIgnited', tile: t, dwarfId: 0 });
  }

  // Its carrier by the name taken now: the blast is likely to have killed it.
  const carrier = spec.carried === undefined ? undefined : ctx.world.entities.get(spec.carried.id, C.Creature);
  ctx.emit({ type: 'Blasted', tile: spec.centre, tiles: tiles.slice(), kegs: spec.strength, cause: spec.cause, byId: spec.byId,
    ...(carrier === undefined || spec.carried === undefined ? {} : { carrierId: spec.carried.id, carrierName: carrier.name, carrierSpecies: carrier.species, powder: spec.carried.type }) });
  if (stairs !== null) ctx.emit({ type: 'StairsBlown', tile: stairs.tile, foot: core.landingTile(stairs.lowest), heads: stairs.heads });
  // § Blasting, the burst rune: each rune spent wakes the Hollow as one worked deepsilver bar does
  // (25 § Deepsilver: one unit of deepsilver's `runePressure`), with the rune's face as its tile.
  if (spec.cause === 'rune') {
    const amount = runePressureOfOneBar(ctx);
    if (amount > 0) ctx.emit({ type: 'DeepsilverWorked', amount, tile: spec.centre });
  }
  return { cleared: tiles, wounded: inside, knocked, drops, kegs: spec.strength, chained };
}

const isStair = (kind: TileKind): boolean => kind === TileKind.StairsUp || kind === TileKind.StairsDown || kind === TileKind.StairsUpDown;

/**
 * § Blasting, a stair broken: the first stairwell the changes break, before they are written. `tile` is its
 * highest stair lost and `lowest` its lowest; `heads` is where its upper end came out: the stair above, or,
 * when it led no higher, the tiles round the blast on its level. Null when no stair is lost.
 */
function brokenStairs(map: Map3D, changes: readonly { tile: TileIndex; kind: TileKind }[], box: BlastBox | null): { tile: TileIndex; lowest: TileIndex; heads: TileIndex[] } | null {
  const lost = changes.filter((c) => isStair(map.kindAt(c.tile)) && c.kind !== map.kindAt(c.tile)).map((c) => c.tile);
  const lowest = lost[0];
  if (lowest === undefined) return null;
  // Ascending tile index: the first is on the lowest level, and the levels of its column follow it.
  const tile = lost.filter((t) => map.xOf(t) === map.xOf(lowest) && map.yOf(t) === map.yOf(lowest)).pop() as TileIndex;
  if (map.kindAt(tile) !== TileKind.StairsDown) {
    const above = map.above(tile);
    return above >= 0 && isStair(map.kindAt(above)) ? { tile, lowest, heads: [above] } : null;
  }
  const z = map.zOf(tile);
  const round = box ?? boxOf(map, [tile], tile);
  const heads = boxTiles(map, grownBox(map, { ...round, z0: z, z1: z }, 1)).filter((t) => map.zOf(t) === z && (!inBox(map, round, t)));
  return { tile, lowest, heads };
}

/** 25 § Deepsilver: what one worked deepsilver bar raises the Deep's pressure by (the metal's `runePressure`). */
export function runePressureOfOneBar(ctx: TickContext): number {
  const metals = ctx.registry.hasTable('metals') ? ctx.registry.table<{ id: string; runePressure?: number }>('metals') : null;
  return metals?.byId('deepsilver')?.runePressure ?? 0;
}
