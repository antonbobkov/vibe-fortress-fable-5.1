/**
 * T-831, Deep powder P3: wardstone and the sealed vaults (`03-terrain-and-mining.md` § Sealed
 * vaults, design § 5). Generation on its own stream (count by wealth, depth, size, the shell, the
 * clearance) with every other tile of a map unchanged; the deepsilver pick, the only one that cuts
 * wardstone; a vault opened by a pick and by a blast, and what each leaves of the treasure; the
 * carving read by an engraver of skill 3; the renown; the save.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SPEC } from '@app/headless';
import { contentRegistry, loadContent, rawTables } from '@content/loader';
import { C } from '@core/components';
import { CAVERN_2_Z_MAX, CAVERN_2_Z_MIN } from '@core/constants';
import type { GameEvent } from '@core/events';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { generateLocalMap } from '@systems/terrain/generate';
import { VAULT_KINDS, vaultKindOf, type VaultContent } from '@systems/terrain/generate/vaults';
import { DIG_BASE_TICKS, VAULT_CLEARANCE_MIN, VAULT_EDGE_MARGIN, VAULT_SIZE_MAX, VAULT_SIZE_MIN } from '@systems/terrain/constants';
import { vaultState, type BlastSpec, type TerrainSystem } from '@systems/terrain';
import type { JobsReader } from '@systems/jobs';
import type { ThreatsSystem } from '@systems/threats';
import { getWalkableCavernTiles } from '@systems/threats/caverns';
import { jobBlockText } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const registry = contentRegistry();
const materials = registry.table<{ id: string; class: string }>('materials');
const WARD = materials.index('wardstone');
const Z = 25;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

function terrainOf(w: TestWorld): TerrainSystem {
  return w.game.world.scheduler.byId('03') as TerrainSystem;
}

function ctxOf(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    tick: world.calendar.tick, world, registry: world.registry, readers: world.readers, emit: (e: GameEvent) => world.emit(e),
    rng: world.rngFor('03'), jobs: world.services.jobs, spawn: world.services.spawn, terrain: world.services.terrain,
  } as unknown as TickContext;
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

/**
 * A 5 × 5 vault laid by hand into the flat test world, as stage 10a lays one: its shell from
 * (50, 40, Z − 1) to (56, 46, Z + 2), its chamber's floor at Z; a corridor dug west of it at Z,
 * whose last tile (49, 43) stands beside the shell's west face (50, 43, Z).
 */
function vaultWorld(seed: string, contents: readonly VaultContent[] = [], room = true): { w: TestWorld; face: TileIndex } {
  const w = world(seed);
  const [x0, y0, z0, x1, y1, z1] = [50, 40, Z - 1, 56, 46, Z + 2];
  for (let z = z0; z <= z1; z += 1) for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
    const shell = x === x0 || x === x1 || y === y0 || y === y1 || z === z0 || z === z1;
    w.carve(w.index(x, y, z), shell ? TileKind.Wall : z === z0 + 1 ? TileKind.Floor : TileKind.Open, shell || z === z0 + 1 ? WARD : 0);
  }
  terrainOf(w).core.vaults.push(vaultState({ kind: 'treasure', x0, y0, z0, x1, y1, z1, contents }));
  if (room) {
    w.digRoom(40, 43, Z, 10, 1);
    for (let x = 40; x < 50; x += 1) w.discover(w.index(x, 43, Z));
  }
  return { w, face: w.index(50, 43, Z) };
}

/** A miner on the corridor holding a pick of `metal` (none: no pick), with only mining on. */
function miner(w: TestWorld, metal: string | null, at = w.index(44, 43, Z)): EntityId {
  const world = w.game.world;
  const dwarf = w.spawnDwarf({ at, name: 'Urist' });
  for (const name of world.registry.table('labors').ids()) w.setLabor(dwarf, name, name === 'mining');
  w.setSkill(dwarf, 'mining', 0);
  // Fed, watered and rested: a long dig is not cut short by a need.
  for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const) w.setNeed(dwarf, need, 100);
  if (metal !== null) {
    const pick = w.spawnItem('pick', metal, at);
    world.services.items!.attachToCarrier(pick, dwarf);
    world.entities.add(dwarf, C.Worker, { ...world.entities.get(dwarf, C.Worker)!, toolId: pick });
  }
  return dwarf;
}

const TREASURE: readonly VaultContent[] = [
  { type: 'bar', material: 'deepsilver', count: 5, quality: 0, tile: 0 },
  { type: 'cut_gem', material: 'ruby', count: 1, quality: 2, tile: 0 },
  { type: 'ring', material: 'gold', count: 1, quality: 2, tile: 0 },
];

/** The treasure on chamber tiles: the bar and gem by the west face (51, 43, Z), the ring at the far side (54, 43, Z). */
function treasureAt(w: TestWorld): VaultContent[] {
  const near = w.index(51, 43, Z);
  const far = w.index(54, 43, Z);
  return [{ ...TREASURE[0]!, tile: near }, { ...TREASURE[1]!, tile: near }, { ...TREASURE[2]!, tile: far }];
}

describe('T-831 stage 10a: the sealed vaults', () => {
  const wealths = rawTables()['wealthMultipliers'] as { wealth: number; sealedVaults: number }[];
  it('lays 1 vault at wealth 0–1, 2 at 2–3, 3 at 4, each 5–7 across, 2 high, shelled in wardstone, deep, clear and inside the edges', () => {
    expect(wealths.map((r) => r.sealedVaults)).toEqual([1, 1, 2, 2, 3]);
    for (const [wealth, deepness, seed] of [[0, 0, 'a'], [1, 128, 'b'], [2, 64, 'c'], [3, 200, 'd'], [4, 128, 'e'], [4, 255, 'f']] as const) {
      const spec = { ...FLAT_TEST_SPEC, seed: `t831-gen-${seed}`, wealth, deepness };
      const { map, result } = generateLocalMap(spec, registry);
      const want = wealths.find((r) => r.wealth === wealth)!.sealedVaults;
      expect(result.vaults.length, `wealth ${wealth}`).toBe(want);
      for (const v of result.vaults) {
        const sx = v.x1 - v.x0 - 1;
        const sy = v.y1 - v.y0 - 1;
        expect(sx).toBeGreaterThanOrEqual(VAULT_SIZE_MIN);
        expect(sx).toBeLessThanOrEqual(VAULT_SIZE_MAX);
        expect(sy).toBeGreaterThanOrEqual(VAULT_SIZE_MIN);
        expect(sy).toBeLessThanOrEqual(VAULT_SIZE_MAX);
        expect(v.z1 - v.z0 - 1, 'two levels high').toBe(2);
        expect(v.z1).toBeLessThanOrEqual(CAVERN_2_Z_MAX);
        expect(v.x0).toBeGreaterThanOrEqual(VAULT_EDGE_MARGIN);
        expect(v.y0).toBeGreaterThanOrEqual(VAULT_EDGE_MARGIN);
        expect(v.x1).toBeLessThanOrEqual(map.w - 1 - VAULT_EDGE_MARGIN);
        expect(v.y1).toBeLessThanOrEqual(map.h - 1 - VAULT_EDGE_MARGIN);
        expect(['treasure', 'tomb', 'drowned', 'hollow']).toContain(v.kind);
        for (let z = v.z0 - VAULT_CLEARANCE_MIN; z <= v.z1 + VAULT_CLEARANCE_MIN; z += 1) {
          for (let y = v.y0 - VAULT_CLEARANCE_MIN; y <= v.y1 + VAULT_CLEARANCE_MIN; y += 1) {
            for (let x = v.x0 - VAULT_CLEARANCE_MIN; x <= v.x1 + VAULT_CLEARANCE_MIN; x += 1) {
              const i = map.index(x, y, z);
              const inBox = x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1 && z >= v.z0 && z <= v.z1;
              const shell = inBox && (x === v.x0 || x === v.x1 || y === v.y0 || y === v.y1 || z === v.z0 || z === v.z1);
              if (!inBox) {
                // Natural dry rock all round: no cavern, magma, water or other vault touches it.
                expect(map.kindAt(i), `(${x},${y},${z}) beside the vault`).toBe(TileKind.Wall);
                expect(map.fluidLevelAt(i)).toBe(0);
              } else if (shell) {
                expect(map.kindAt(i)).toBe(TileKind.Wall);
                expect(map.materialAt(i)).toBe(WARD);
              } else {
                expect(map.kindAt(i)).toBe(z === v.z0 + 1 ? TileKind.Floor : TileKind.Open);
              }
              expect(map.hasFlag(i, TileFlag.Discovered)).toBe(false);
            }
          }
        }
        // A treasure vault (and a drowned or Hollow one): deepsilver (bars or items), cut gems and gold
        // goods, on its floor; a king's tomb's are T-832's (test/unit/terrain/t832-vault-kinds.test.ts).
        if (v.kind !== 'tomb') expect(v.contents.some((c) => c.material === 'deepsilver')).toBe(true);
        if (v.kind !== 'tomb') expect(v.contents.some((c) => c.type === 'cut_gem')).toBe(true);
        expect(v.contents.some((c) => c.material === 'gold')).toBe(true);
        for (const c of v.contents) expect(map.kindAt(c.tile)).toBe(TileKind.Floor);
      }
      // No wardstone but the vaults'.
      let ward = 0;
      for (let i = 0; i < map.tileCount; i += 1) if (map.materialAt(i) === WARD) ward += 1;
      const shells = result.vaults.reduce((sum, v) => {
        const all = (v.x1 - v.x0 + 1) * (v.y1 - v.y0 + 1) * (v.z1 - v.z0 + 1);
        const air = (v.x1 - v.x0 - 1) * (v.y1 - v.y0 - 1);
        return sum + all - air;
      }, 0);
      expect(ward).toBe(shells);
    }
  });

  it('lies on its own stream: every tile outside the vaults is the map it was, and the generation records too', () => {
    const plain = loadContent({ overrides: { wealthMultipliers: wealths.map((r) => ({ ...r, sealedVaults: 0 })) } });
    for (const [seed, volcano, traits] of [['t831-same-0', false, []], ['t831-same-1', true, ['volcano']], ['t831-same-2', false, ['wyrm_roost']]] as const) {
      const spec = { ...FLAT_TEST_SPEC, seed, volcano, deepness: 160, wealth: 3, traits: [...traits] };
      const a = generateLocalMap(spec, registry);
      const b = generateLocalMap(spec, plain);
      expect(a.result.vaults.length).toBe(2);
      expect(b.result.vaults.length).toBe(0);
      const inVault = (i: TileIndex): boolean => a.result.vaults.some((v) => {
        const x = a.map.xOf(i); const y = a.map.yOf(i); const z = a.map.zOf(i);
        return x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1 && z >= v.z0 && z <= v.z1;
      });
      let moved = 0;
      for (let i = 0; i < a.map.tileCount; i += 1) {
        if (inVault(i)) continue;
        if (a.map.kindAt(i) !== b.map.kindAt(i) || a.map.materialAt(i) !== b.map.materialAt(i) || a.map.flagsAt(i) !== b.map.flagsAt(i) ||
          a.map.fluid[i] !== b.map.fluid[i]) moved += 1;
      }
      expect(moved, seed).toBe(0);
      expect(a.result.spawns).toEqual(b.result.spawns);
      expect(a.result.veins).toEqual(b.result.veins);
      expect(a.result.roosts).toEqual(b.result.roosts);
      expect(a.result.cavernFloors).toEqual(b.result.cavernFloors);
    }
  });

  it('draws its kind from the design weights: treasure 4, tomb 3, drowned 2, Hollow 1', () => {
    const total = VAULT_KINDS.reduce((s, [, w]) => s + w, 0);
    expect(total).toBe(10);
    expect(Array.from({ length: total }, (_, r) => vaultKindOf(r)).join(' ')).toBe('treasure treasure treasure treasure tomb tomb tomb drowned drowned hollow');
  });
});

describe('T-831 wardstone', () => {
  it('a dig is refused to an iron pick: the job waits for a deepsilver pick, and says so', () => {
    const { w, face } = vaultWorld('t831-iron');
    const dwarf = miner(w, 'iron');
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [face], priority: 5 })).toEqual({ ok: true });
    w.step(1500);
    expect(w.map.kindAt(face)).toBe(TileKind.Wall);
    expect(w.events('JobStarted').length).toBe(0);
    const jobs = w.readers.of<JobsReader>('11');
    const job = jobs.list().find((j) => j.target.ref === face)!;
    expect(job.state).toBe('blocked');
    expect(job.blockedReason).toBe('no_tool');
    const text = jobBlockText({ strings, readers: w.readers, registry: w.game.registry } as never, job as never);
    expect(text.long).toBe('The pick rings off the wardstone. Only a deepsilver pick cuts it, and none is free.');
    // A deepsilver pick laid in the corridor: the miner puts the iron one down, takes it and digs.
    w.spawnItem('pick', 'deepsilver', w.index(46, 43, Z));
    w.until((v) => v.events('JobCompleted').length > 0, 4000);
    expect(w.map.kindAt(face)).toBe(TileKind.Floor);
    expect(w.map.materialAt(face)).toBe(WARD);
    const held = w.game.world.entities.get(dwarf, C.Worker)!.toolId;
    expect(w.game.world.entities.get(held, C.Item)!.material).toBe(materials.index('deepsilver'));
    // Wardstone drops nothing.
    expect(count(w, 'raw_stone')).toBe(0);
  });

  it('a deepsilver pick cuts it in about ten times granite\'s time, and the vault opens: found, opened, its treasure laid, renown +10', () => {
    const { w, face } = vaultWorld('t831-pick');
    terrainOf(w).core.vaults[0]!.contents.push(...treasureAt(w));
    miner(w, 'deepsilver', w.index(49, 43, Z));
    w.step(2);
    // Standing beside the shell, the miner has seen it.
    expect(w.events('VaultFound').length).toBe(1);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [face], priority: 5 })).toEqual({ ok: true });
    const jobs = w.readers.of<JobsReader>('11');
    w.step(2);
    const job = jobs.list().find((j) => j.target.ref === face)!;
    expect(job.data['toolMaterial']).toBe(materials.index('deepsilver'));
    expect(terrainOf(w).producer!.workCentiTicks(job)).toBe(DIG_BASE_TICKS * 1500);
    // The ticks the dig is worked (a dwarf who stops to sleep is not working it).
    let ticks = 0;
    w.until((v) => {
      if (jobs.list().find((j) => j.target.ref === face)?.state === 'working') ticks += 1;
      return v.events('JobCompleted').length > 0;
    }, 4000);
    // Granite (150) is 90 ticks of work, 69 with a deepsilver pick; wardstone (1500) ten times that, at
    // least 692 ticks worked (more as the dwarf tires over a long dig).
    expect(ticks).toBeGreaterThanOrEqual(Math.floor((DIG_BASE_TICKS * 15) / 1.3) - 1);
    expect(ticks).toBeLessThan((DIG_BASE_TICKS * 15 * 1.4) / 1.3);
    w.step(2);
    expect(w.events('VaultOpened').length).toBe(1);
    expect(w.events('VaultOpened')[0]!['kind']).toBe('treasure');
    expect(count(w, 'bar', 'deepsilver')).toBe(5);
    expect(count(w, 'cut_gem', 'ruby')).toBe(1);
    expect(count(w, 'ring', 'gold')).toBe(1);
    const threats = w.game.world.scheduler.byId('18') as ThreatsSystem;
    expect(threats.serialize().renownEarned).toBe(10);
    // Opened once: a second dig into the shell lays nothing more.
    expect(terrainOf(w).core.vaults[0]!.contents).toEqual([]);
    expect(terrainOf(w).reader().vaultsFound()).toEqual([{ index: 0, tile: w.events('VaultFound')[0]!['tile'], kind: 'treasure', opened: true, waits: expect.any(Array) }]);
  });

  it('any blast clears it and drops nothing of it; what the cube reached inside is lost, but metal', () => {
    const { w, face } = vaultWorld('t831-keg');
    terrainOf(w).core.vaults[0]!.contents.push(...treasureAt(w));
    const spec: BlastSpec = { centre: face, shape: { kind: 'cube' }, strength: 1, cause: 'charge', byId: 0 };
    const out = terrainOf(w).core.blast(spec, ctxOf(w));
    w.step(2);
    expect(out.cleared.length).toBe(27);
    expect(w.map.kindAt(face)).toBe(TileKind.Floor);
    // The shell's tiles in the cube are gone and dropped nothing (granite beside it may drop a stone).
    expect(Object.keys(out.drops).filter((k) => k !== 'raw_stone')).toEqual([]);
    expect(w.events('VaultFound').length).toBe(1);
    expect(w.events('VaultOpened').length).toBe(1);
    // The bar by the face is metal and falls to the floor; the gem beside it went with the blast; the ring at the far side is there.
    expect(count(w, 'bar', 'deepsilver')).toBe(5);
    expect(count(w, 'cut_gem')).toBe(0);
    expect(count(w, 'ring', 'gold')).toBe(1);
    expect((w.game.world.scheduler.byId('18') as ThreatsSystem).serialize().renownEarned).toBe(10);
  });

  it('a keg packed against the shell by a miner opens the vault too', () => {
    const { w, face } = vaultWorld('t831-charge');
    terrainOf(w).core.vaults[0]!.contents.push(...treasureAt(w));
    w.digRoom(40, 40, Z, 9, 7);
    for (let x = 40; x < 49; x += 1) for (let y = 40; y < 47; y += 1) w.discover(w.index(x, y, Z));
    const dwarf = miner(w, null, w.index(42, 43, Z));
    w.setSkill(dwarf, 'mining', 10);
    w.spawnItem('powder_keg', 'blasting_powder', w.index(41, 41, Z));
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, kegs: 1 }).ok).toBe(true);
    w.until((v) => v.events('VaultOpened').length > 0, 4000);
    expect(w.events('Blasted').length).toBe(1);
    expect(w.events('VaultOpened').length).toBe(1);
    expect(count(w, 'bar', 'deepsilver')).toBe(5);
  });

  it('can be smoothed and engraved; a channel over it or a stair into it needs a deepsilver pick', () => {
    const { w, face } = vaultWorld('t831-smooth');
    for (const kind of ['smooth', 'dig', 'stairs_updown', 'ramp']) {
      expect(w.game.world.applyCommand({ type: 'Designate', kind, tiles: [face], priority: 5 }).ok, kind).toBe(true);
      expect(w.game.world.applyCommand({ type: 'UndoDesignation', tiles: [face] }).ok).toBe(true);
    }
    const map = w.map;
    const facts = terrainOf(w).core.host.facts;
    expect(facts.isWardstone(WARD)).toBe(true);
    expect(facts.classOf(WARD)).toBe('other');
    // The floor above the vault's roof: a channel there would carve the roof into a ramp.
    const above = w.index(53, 43, Z + 3);
    w.carve(above, TileKind.Floor);
    w.discover(above);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'channel', tiles: [above], priority: 5 }).ok).toBe(true);
    w.step(2);
    const job = w.readers.of<JobsReader>('11').list().find((j) => j.target.ref === above);
    expect(job?.data['toolMaterial']).toBe(materials.index('deepsilver'));
    expect(map.designationAt(above)).toBe(Designation.Channel);
  });
});

describe('T-831 a vault is no cavern', () => {
  it('its chamber in a cavern band is in no cavern scan, and opening it breaches no cavern', () => {
    const spec = { ...FLAT_TEST_SPEC, seed: 't831-band', wealth: 4, deepness: 128 };
    const { map, result } = generateLocalMap(spec, registry);
    map.vaultMaterials = new Uint8Array(materials.size + 1);
    map.vaultMaterials[WARD] = 1;
    const chamber = new Set<number>();
    for (const v of result.vaults) for (let z = v.z0 + 1; z < v.z1; z += 1) for (let y = v.y0 + 1; y < v.y1; y += 1) for (let x = v.x0 + 1; x < v.x1; x += 1) chamber.add(map.index(x, y, z));
    expect([...chamber].some((t) => map.zOf(t) >= CAVERN_2_Z_MIN)).toBe(true);
    for (const tier of [2, 3]) expect(getWalkableCavernTiles(map, undefined, tier).filter((t) => chamber.has(t))).toEqual([]);
    // A vault laid by hand in cavern two's band; its west face dug: no CavernBreached.
    const w = world('t831-no-breach');
    const [x0, y0, z0, x1, y1, z1] = [50, 40, CAVERN_2_Z_MIN, 56, 46, CAVERN_2_Z_MIN + 3];
    for (let z = z0; z <= z1; z += 1) for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
      const shell = x === x0 || x === x1 || y === y0 || y === y1 || z === z0 || z === z1;
      w.carve(w.index(x, y, z), shell ? TileKind.Wall : z === z0 + 1 ? TileKind.Floor : TileKind.Open, shell || z === z0 + 1 ? WARD : 0);
    }
    const core = terrainOf(w).core;
    core.vaults.push(vaultState({ kind: 'treasure', x0, y0, z0, x1, y1, z1, contents: [] }));
    const face = w.index(50, 43, z0 + 1);
    w.carve(face, TileKind.Floor);
    expect(core.checkBreach(face)).toBe(0);
    core.discoverAround(face);
    w.step(3);
    expect(w.events('CavernBreached')).toEqual([]);
    expect(w.events('VaultOpened').length).toBe(1);
  });
});

describe('T-831 the carving', () => {
  it('an engraver of skill 3 beside the found vault reads its kind; one of skill 2 does not', () => {
    for (const [level, reads] of [[2, false], [3, true]] as const) {
      const { w } = vaultWorld(`t831-read-${level}`, [], false);
      // A pocket beside the west face, the engraver in it.
      const pocket = w.index(49, 43, Z);
      w.carve(pocket, TileKind.Floor);
      const dwarf = w.spawnDwarf({ at: pocket, skills: { engraving: level } });
      w.step(120);
      expect(w.events('VaultFound').length).toBe(1);
      const read = w.events('VaultCarvingRead');
      expect(read.length, `skill ${level}`).toBe(reads ? 1 : 0);
      if (reads) {
        expect(read[0]!['dwarfId']).toBe(dwarf);
        expect(read[0]!['kind']).toBe('treasure');
        expect(terrainOf(w).reader().vaultsFound()[0]!.kind).toBe('treasure');
      } else {
        expect(terrainOf(w).reader().vaultsFound()[0]!.kind).toBeNull();
      }
    }
  });

  it('smoothing and engraving the wall opens nothing: the engraver reads it as the work is done, and the chamber stays unseen', () => {
    const { w, face } = vaultWorld('t831-smoothed');
    w.spawnDwarf({ at: w.index(41, 43, Z), skills: { engraving: 5 } });
    const work = (kind: string, flag: TileFlag): void => {
      expect(w.game.world.applyCommand({ type: 'Designate', kind, tiles: [face], priority: 1 }).ok).toBe(true);
      w.until(() => w.map.hasFlag(face, flag), 4000);
      expect(w.map.hasFlag(face, flag), kind).toBe(true);
    };
    work('smooth', TileFlag.Smoothed);
    w.step(2);
    expect(w.events('VaultCarvingRead')).toHaveLength(1);
    work('engrave', TileFlag.Engraved);
    w.step(100);
    expect(w.map.hasFlag(w.index(51, 43, Z), TileFlag.Discovered)).toBe(false);
    expect(w.events('VaultOpened')).toEqual([]);
    expect(w.events('VaultCarvingRead')).toHaveLength(1);
  });

  it('a vault found and read is saved and loaded with its treasure still shut in it', () => {
    const { w } = vaultWorld('t831-save', [], false);
    terrainOf(w).core.vaults[0]!.contents.push(...treasureAt(w));
    const pocket = w.index(49, 43, Z);
    w.carve(pocket, TileKind.Floor);
    w.spawnDwarf({ at: pocket, skills: { engraving: 5 } });
    w.step(120);
    w.replaceGame(roundTrip(w.game).game);
    const v = terrainOf(w).core.vaults[0]!;
    expect(v.read).toBe(true);
    expect(v.seenAt).toBeGreaterThanOrEqual(0);
    expect(v.opened).toBe(false);
    expect(v.contents.length).toBe(3);
  });
});
