/**
 * T-829, Deep powder P1: the blast core (`03-terrain-and-mining.md` § Blasting). The cube by keg
 * count, standing on the charge's level; the yield; deepsilver and the bottom level holding; the
 * packing job, the fuse zone that empties before the fuse is lit, the blast an hour later; a
 * misfire; constructions left unsupported above a blast; the save.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { contentRegistry, loadContent, rawTables } from '@content/loader';
import { FLAT_TEST_SPEC } from '@app/headless';
import { generateLocalMap } from '@systems/terrain/generate';
import { nearMagma } from '@systems/terrain/generate/minerals';
import { C } from '@core/components';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import {
  BLAST_CAP_KEGS, BLAST_GREAT_PACK_TICKS, BLAST_KNOCK_RADIUS, BLAST_PACK_TICKS, FUSE_TICKS,
  MISFIRE_PERMILLE_SKILLED, MISFIRE_PERMILLE_UNSKILLED,
} from '@systems/terrain/constants';
import {
  blastTiles, cubeSize, fuseZone, misfirePermille, misfireShape, rollMisfire, type BlastSpec, type TerrainSystem,
} from '@systems/terrain';
import { RngStream } from '@core/rng';
import type { MoraleReader } from '@systems/morale';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const materials = registry.table<{ id: string; class: string }>('materials');
const Z = 25;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

function terrainOf(w: TestWorld): TerrainSystem {
  return w.game.world.scheduler.byId('03') as TerrainSystem;
}

/** A tick context for a blast set off between ticks, as a hostile's charge or a test does. */
function ctxOf(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    tick: world.calendar.tick, world, registry: world.registry, readers: world.readers, emit: (e: GameEvent) => world.emit(e),
    rng: world.rngFor('03'), jobs: world.services.jobs, spawn: world.services.spawn, terrain: world.services.terrain,
  } as unknown as TickContext;
}

function blast(w: TestWorld, spec: Partial<BlastSpec> & { centre: TileIndex }): ReturnType<TerrainSystem['core']['blast']> {
  const full: BlastSpec = { shape: { kind: 'cube' }, strength: 1, cause: 'charge', byId: 0, ...spec };
  const out = terrainOf(w).core.blast(full, ctxOf(w));
  w.step(1);
  return out;
}

function count(w: TestWorld, type: string, material?: string): number {
  const t = registry.table('items').index(type);
  let n = 0;
  for (const id of w.game.world.entities.with(C.Item)) {
    const it = w.game.world.entities.get(id, C.Item);
    if (it?.type === t && (material === undefined || it.material === materials.index(material))) n += it.count;
  }
  return n;
}

describe('T-829 the blast cube', () => {
  it('one keg clears 3×3×3, two or three 5×5×3, four the 7×7×5 cap, standing on the charge level', () => {
    expect(cubeSize(1)).toEqual({ width: 3, height: 3 });
    expect(cubeSize(2)).toEqual({ width: 5, height: 3 });
    expect(cubeSize(3)).toEqual({ width: 5, height: 3 });
    expect(cubeSize(4)).toEqual({ width: 7, height: 5 });
    expect(cubeSize(10)).toEqual(cubeSize(BLAST_CAP_KEGS));
    for (const [kegs, tiles] of [[1, 27], [2, 75], [4, 245]] as const) {
      const w = world(`t829-cube-${kegs}`);
      const centre = w.index(48, 48, Z);
      const out = blast(w, { centre, strength: kegs });
      expect(out.cleared.length).toBe(tiles);
      const { width, height } = cubeSize(kegs);
      const half = (width - 1) / 2;
      for (let z = Z - 1; z <= Z + height; z += 1) {
        for (let y = 48 - half - 1; y <= 48 + half + 1; y += 1) {
          for (let x = 48 - half - 1; x <= 48 + half + 1; x += 1) {
            const kind = w.map.kindAt(w.index(x, y, z));
            const inside = Math.abs(x - 48) <= half && Math.abs(y - 48) <= half && z >= Z && z < Z + height;
            const expected = !inside ? TileKind.Wall : z === Z ? TileKind.Floor : TileKind.Open;
            expect(kind, `(${x},${y},${z}) of ${kegs} kegs`).toBe(expected);
          }
        }
      }
      // The floor it leaves is of its own rock.
      expect(w.map.materialAt(centre)).toBe(materials.index('granite'));
      expect(w.events('Blasted').length).toBe(1);
    }
  });

  it('deepsilver and the map bottom level hold', () => {
    const w = world('t829-holds');
    const centre = w.index(48, 48, Z);
    const deep = w.index(49, 48, Z + 1);
    w.carve(deep, TileKind.Wall, materials.index('deepsilver_ore'));
    blast(w, { centre });
    expect(w.map.kindAt(deep)).toBe(TileKind.Wall);
    expect(w.map.kindAt(w.index(48, 48, Z + 1))).toBe(TileKind.Open);
    const bottom = w.index(20, 20, 0);
    const before = w.map.kindAt(bottom);
    blast(w, { centre: bottom });
    expect(w.map.kindAt(bottom)).toBe(before);
  });

  it('the yield: half the stone, half the ore rounded down and scattered, half the gems shattered', () => {
    const w = world('t829-yield');
    let stone = 0;
    let ore = 0;
    let oreTiles = 0;
    for (let k = 0; k < 8; k += 1) {
      const x = 12 + k * 9;
      const centre = w.index(x, 20, Z);
      // The middle column is hematite: 3 tiles of ore in the cube.
      for (let z = Z; z < Z + 3; z += 1) w.carve(w.index(x, 20, z), TileKind.Wall, materials.index('hematite'));
      const out = blast(w, { centre });
      oreTiles += 3;
      stone += out.drops['raw_stone'] ?? 0;
      ore += out.drops['ore'] ?? 0;
      // The ore lies on the floor the blast left.
      for (const id of w.game.world.entities.with(C.Item, C.Position)) {
        const p = w.game.world.entities.get(id, C.Position);
        if (p !== undefined && Math.abs(p.x - x) <= 1 && p.y >= 19 && p.y <= 21) expect(p.z).toBe(Z);
      }
    }
    // 3 ore tiles a blast give 1 ore (half, rounded down).
    expect(ore).toBe(8);
    expect(oreTiles).toBe(24);
    // About 150 in 1000 of 192 stone tiles.
    expect(stone).toBeGreaterThan(10);
    expect(stone).toBeLessThan(48);
    expect(count(w, 'raw_stone')).toBe(stone);
  });

  it('creatures inside take heavy wounds, those within the ring are knocked down; items go but metal falls', () => {
    const w = world('t829-wounds');
    w.digRoom(40, 40, Z, 16, 16);
    const centre = w.index(48, 48, Z);
    const inside = w.spawnDwarf({ at: w.index(48, 47, Z) });
    const near = w.spawnDwarf({ at: w.index(48, 48 + 1 + BLAST_KNOCK_RADIUS, Z) });
    const far = w.spawnDwarf({ at: w.index(41, 41, Z) });
    const log = w.spawnItem('log', 'oak', w.index(49, 49, Z));
    const bar = w.spawnItem('bar', 'iron', w.index(47, 47, Z));
    const out = blast(w, { centre });
    expect(out.wounded).toEqual([inside]);
    expect(out.knocked).toEqual([near]);
    expect(w.events('CreatureStunned').some((e) => e['id'] === near)).toBe(true);
    expect(w.events('CreatureStunned').some((e) => e['id'] === far)).toBe(false);
    const hits = w.events('DamageDealt').filter((e) => e['defenderId'] === inside);
    expect(hits.length).toBe(6);
    expect(w.game.world.entities.alive(log)).toBe(false);
    expect(w.game.world.entities.alive(bar)).toBe(true);
  });

  it('a construction left unsupported above a blast collapses', () => {
    const w = world('t829-collapse');
    const centre = w.index(48, 48, Z);
    // A built wall resting on the cube's top and nothing else: rock around it is dug away first.
    const top = w.index(48, 48, Z + 3);
    w.carve(top, TileKind.Open, 0);
    for (const n of w.map.neighbors6(top)) if (n !== w.index(48, 48, Z + 2)) w.carve(n, TileKind.Open, 0);
    const terrain = w.game.world.services.terrain;
    terrain.setKind(top, TileKind.Wall, materials.index('granite'));
    terrain.setFlag(top, TileFlag.Constructed, true);
    w.step(1);
    expect(w.map.kindAt(top)).toBe(TileKind.Wall);
    blast(w, { centre });
    expect(w.map.kindAt(top)).toBe(TileKind.Open);
    expect(w.events('ConstructionCollapsed').length).toBe(1);
  });
});

describe('T-829 the misfire', () => {
  it('1 in 8 at mining skill 0, falling evenly to 1 in 40 at 10 and above', () => {
    expect(misfirePermille(0)).toBe(MISFIRE_PERMILLE_UNSKILLED);
    expect(misfirePermille(5)).toBe(75);
    expect(misfirePermille(10)).toBe(MISFIRE_PERMILLE_SKILLED);
    expect(misfirePermille(15)).toBe(MISFIRE_PERMILLE_SKILLED);
    // A great charge, packed for a day, misfires twice as often.
    expect(misfirePermille(0, 2)).toBe(2 * MISFIRE_PERMILLE_UNSKILLED);
    expect(misfirePermille(10, 4)).toBe(2 * MISFIRE_PERMILLE_SKILLED);
    const rng = new RngStream(829);
    for (let k = 0; k < 200; k += 1) {
      const at = rollMisfire(rng, 1000);
      expect(at).toBeGreaterThanOrEqual(200);
      expect(at).toBeLessThanOrEqual(800);
    }
    expect(rollMisfire(rng, 0)).toBe(0);
    expect(misfireShape(499, 7)).toEqual({ kind: 'face', face: 7 });
    expect(misfireShape(500, 7)).toEqual({ kind: 'slab' });
  });
});

/** A room at Z, a miner in it with its kegs, and a blast designated on the wall east of it. */
function chargeSetup(seed: string, kegs = 1, skill = 0): { w: TestWorld; miner: EntityId; face: TileIndex; idle: EntityId } {
  const w = world(seed);
  w.digRoom(36, 40, Z, 12, 9);
  for (let x = 36; x < 48; x += 1) for (let y = 40; y < 49; y += 1) w.discover(w.index(x, y, Z));
  const miner = w.spawnDwarf({ at: w.index(40, 44, Z), skills: { mining: skill } });
  w.setLabor(miner, 'mining');
  const idle = w.spawnDwarf({ at: w.index(46, 47, Z) });
  w.setLabor(idle, 'mining', false);
  for (let k = 0; k < kegs; k += 1) w.spawnItem('powder_keg', 'blasting_powder', w.index(38, 41 + k, Z));
  const face = w.index(48, 44, Z);
  return { w, miner, face, idle };
}

describe('T-829 the charge', () => {
  it('a miner packs the kegs, the zone empties, the fuse burns an hour, and the cube opens', () => {
    const { w, miner, face, idle } = chargeSetup('t829-charge', 1, 10);
    // Mining skill 10 misfires 1 in 40; this seed's roll holds.
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, kegs: 1 }).ok).toBe(true);
    expect(w.map.designationAt(face)).toBe(Designation.Blast);
    w.until((v) => v.events('ChargePacked').length > 0, BLAST_PACK_TICKS * 3);
    const packed = w.events('ChargePacked')[0]!;
    expect(packed['dwarfId']).toBe(miner);
    expect(count(w, 'powder_keg')).toBe(0);
    const zone = new Set(fuseZone(w.map, face, 1));
    const core = terrainOf(w).core;
    expect(core.closedZoneAt(face)).toBe(face + 1);
    // The fuse waits until no dwarf stands in the zone; the miner and the idle dwarf walk out.
    w.until((v) => v.events('FuseLit').length > 0, 600);
    const litAt = w.tick;
    for (const id of [miner, idle]) {
      const at = w.movement.tileOf(id);
      expect(zone.has(at), 'out of the zone when the fuse is lit').toBe(false);
    }
    // Nobody walks back in while the fuse burns.
    w.until((v) => v.events('Blasted').length > 0, FUSE_TICKS * 2);
    expect(w.tick - litAt).toBeGreaterThanOrEqual(FUSE_TICKS);
    expect(w.events('DamageDealt').filter((e) => e['defenderId'] === miner || e['defenderId'] === idle)).toEqual([]);
    expect(w.map.kindAt(face)).toBe(TileKind.Floor);
    expect(w.map.kindAt(w.index(48, 44, Z + 1))).toBe(TileKind.Open);
    expect(core.closedZoneAt(face)).toBe(0);
    expect(core.charges).toEqual([]);
    // The miner who lit it is proud; everyone heard it.
    w.step(20);
    const morale = w.readers.of<MoraleReader>('15');
    expect(morale.thoughts(miner).some((t) => t.id === 'lit_the_fuse')).toBe(true);
    expect(morale.thoughts(idle).some((t) => t.id === 'blast_beside_me')).toBe(true);
  });

  it('a great charge takes a day to pack', () => {
    const { w, face } = chargeSetup('t829-great', 2, 10);
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, kegs: 2 }).ok).toBe(true);
    w.until((v) => v.events('ChargePacked').length > 0, BLAST_GREAT_PACK_TICKS * 3);
    expect(w.events('JobStarted').length).toBeGreaterThan(0);
    w.until((v) => v.events('Blasted').length > 0, 1200);
    expect(blastTiles(w.map, { centre: face, shape: { kind: 'cube' }, strength: 2, cause: 'charge', byId: 0 }).length).toBe(75);
    expect(w.events('Blasted')[0]!['kegs']).toBe(2);
  });

  it('kegs out of range are refused, a charge is saved and loaded with its zone, and taking it up gives the kegs back', () => {
    const { w, face } = chargeSetup('t829-save', 1, 10);
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, kegs: 0 }).ok).toBe(false);
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, kegs: BLAST_CAP_KEGS + 1 }).ok).toBe(false);
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3 }).ok).toBe(true);
    w.until((v) => v.events('ChargePacked').length > 0, BLAST_PACK_TICKS * 3);
    w.replaceGame(roundTrip(w.game).game);
    const core = terrainOf(w).core;
    expect(core.charges.map((c) => c.tile)).toEqual([face]);
    expect(core.closedZoneAt(face)).toBe(face + 1);
    if (core.charges[0]!.litAt < 0) {
      expect(w.game.world.applyCommand({ type: 'UndoDesignation', tiles: [face] }).ok).toBe(true);
      expect(core.charges).toEqual([]);
      expect(core.closedZoneAt(face)).toBe(0);
      w.step(1);
      expect(count(w, 'powder_keg')).toBe(1);
    }
  });
});

describe('T-829 brimstone (stage 8b)', () => {
  const minerals = rawTables()['minerals'] as { id: string; count: number }[];
  const plain = loadContent({ overrides: { minerals: minerals.map((m) => (m.id === 'brimstone' ? { ...m, count: 0 } : m)) } });
  it('lies in rock beside magma, on its own stream: every other tile is the map it was', () => {
    const brim = materials.index('brimstone');
    let placed = 0;
    for (const [seed, volcano] of [['t829-brim-0', false], ['t829-brim-1', true], ['t829-brim-2', false]] as const) {
      const spec = { ...FLAT_TEST_SPEC, seed, volcano, deepness: 128, traits: volcano ? ['volcano'] : [] };
      const withIt = generateLocalMap(spec, registry).map;
      const without = generateLocalMap(spec, plain).map;
      const near = nearMagma(without, 3, without.d - 4);
      let moved = 0;
      let astray = 0;
      for (let i = 0; i < withIt.tileCount; i += 1) {
        if (withIt.kindAt(i) !== without.kindAt(i)) moved += 1;
        if (withIt.materialAt(i) === brim) {
          placed += 1;
          const cls = materials.byIndex(without.materialAt(i))?.['class'];
          if (near[i] !== 1 || (cls !== 'stone' && cls !== 'obsidian')) astray += 1;
        } else if (withIt.materialAt(i) !== without.materialAt(i)) moved += 1;
      }
      expect(moved, seed).toBe(0);
      expect(astray, seed).toBe(0);
    }
    expect(placed).toBeGreaterThan(0);
  });
});
