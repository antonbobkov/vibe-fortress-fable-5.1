/**
 * T-833, Deep powder P5: the burst rune and blasting oil (`03-terrain-and-mining.md` § Blasting, the
 * burst rune and blasting oil; 20 § Blasting oil; 25 § The burst rune). A rune's line through rock
 * and where it stops; the Deep pressure it adds; a miner sets it, it never misfires and water and
 * fire leave it be; the runeforge's recipe and its spoiling; a cask counts two kegs in a chain and a
 * charge, water does not spoil it, a jolt to its carrier sets it off; the caravan's draw on its own stream.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { contentRegistry } from '@content/loader';
import { C, ItemFlag } from '@core/components';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { RngStream, seedFor } from '@core/rng';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import { BLAST_PACK_TICKS, BURST_RUNE_LENGTH, BURST_RUNE_SET_TICKS, FUSE_TICKS, OIL_KEGS } from '@systems/terrain/constants';
import { TerrainFacts, lineTiles, type BlastSpec, type TerrainSystem } from '@systems/terrain';
import { RUNE_SPOIL_PERMILLE } from '@systems/magic/constants';
import { OIL_CARAVAN_PERMILLE, OIL_FROM_YEAR, OIL_STREAM, OIL_WAGON_LOST_PERMILLE, blastingOilGood, rollBlastingOil } from '@systems/trade';
import type { ThreatsReader } from '@systems/threats/reader';
import type { MoraleReader } from '@systems/morale';
import { itemValue } from '@systems/items/value';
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

function ctxOf(w: TestWorld): TickContext {
  const world = w.game.world;
  return {
    tick: world.calendar.tick, world, registry: world.registry, readers: world.readers, emit: (e: GameEvent) => world.emit(e),
    rng: world.rngFor('03'), jobs: world.services.jobs, spawn: world.services.spawn, terrain: world.services.terrain,
  } as unknown as TickContext;
}

function count(w: TestWorld, type: string): number {
  const t = registry.table('items').index(type);
  let n = 0;
  for (const id of w.game.world.entities.with(C.Item)) {
    const it = w.game.world.entities.get(id, C.Item);
    if (it?.type === t) n += it.count;
  }
  return n;
}

function rune(centre: TileIndex, dir: 'n' | 'e' | 's' | 'w' = 'e'): BlastSpec {
  return { centre, shape: { kind: 'line', dir, length: BURST_RUNE_LENGTH }, strength: 0, cause: 'rune', byId: 0 };
}

describe('T-833 the burst rune\'s line', () => {
  it('clears 1×1×5 into the rock in its direction, a floor on its level and nothing above or beside', () => {
    const w = world('t833-line');
    const face = w.index(48, 48, Z);
    const out = terrainOf(w).core.blast(rune(face, 'e'), ctxOf(w));
    w.step(1);
    expect(out.cleared).toEqual([48, 49, 50, 51, 52].map((x) => w.index(x, 48, Z)));
    for (let x = 46; x <= 54; x += 1) {
      for (const y of [47, 48, 49]) {
        const inLine = y === 48 && x >= 48 && x <= 52;
        expect(w.map.kindAt(w.index(x, y, Z)), `(${x},${y})`).toBe(inLine ? TileKind.Floor : TileKind.Wall);
        expect(w.map.kindAt(w.index(x, y, Z + 1))).toBe(TileKind.Wall);
      }
    }
    expect(w.events('Blasted')[0]).toMatchObject({ cause: 'rune', kegs: 0 });
    // Each way: north runs toward y 0.
    expect(lineTiles(w.map, face, 'n', 3)).toEqual([w.index(48, 48, Z), w.index(48, 47, Z), w.index(48, 46, Z)]);
    expect(lineTiles(w.map, face, 'w', 2)).toEqual([w.index(48, 48, Z), w.index(47, 48, Z)]);
  });

  it('stops before a tile that holds (deepsilver) and one tile into a stopping stone (wardstone)', () => {
    const w = world('t833-stop');
    const face = w.index(40, 40, Z);
    w.carve(w.index(43, 40, Z), TileKind.Wall, materials.index('deepsilver_ore'));
    const out = terrainOf(w).core.blast(rune(face, 'e'), ctxOf(w));
    expect(out.cleared).toEqual([40, 41, 42].map((x) => w.index(x, 40, Z)));
    expect(w.map.kindAt(w.index(43, 40, Z))).toBe(TileKind.Wall);
    expect(w.map.kindAt(w.index(44, 40, Z))).toBe(TileKind.Wall);
    // The stop rule in isolation: a `last` tile is cleared and ends the line.
    const stopAt = w.index(42, 50, Z);
    expect(lineTiles(w.map, w.index(40, 50, Z), 'e', 5, (i) => (i === stopAt ? 'last' : 'go'))).toEqual([40, 41, 42].map((x) => w.index(x, 50, Z)));
  });

  it('wardstone stops a line one tile in: the wall tile is cleared, the vault behind it untouched', () => {
    const w = world('t833-ward');
    const ward = materials.index('wardstone');
    // A wardstone wall one tile thick three tiles into the face, and a chamber behind it.
    w.carve(w.index(43, 40, Z), TileKind.Wall, ward);
    w.carve(w.index(44, 40, Z), TileKind.Floor, materials.index('granite'));
    const out = terrainOf(w).core.blast(rune(w.index(40, 40, Z), 'e'), ctxOf(w));
    w.step(1);
    expect(out.cleared).toEqual([40, 41, 42, 43].map((x) => w.index(x, 40, Z)));
    expect(w.map.kindAt(w.index(43, 40, Z))).toBe(TileKind.Floor);
    expect(w.map.kindAt(w.index(45, 40, Z))).toBe(TileKind.Wall);
    // Only wardstone stops a line.
    const facts = new TerrainFacts(registry);
    for (let m = 1; m <= materials.size; m += 1) expect(facts.stopsLine(m), materials.byIndex(m)?.id).toBe(m === ward);
  });

  it('wounds what stands in its line, knocks down what is near, and adds one deepsilver bar of Deep pressure', () => {
    const w = world('t833-pressure');
    w.digRoom(40, 40, Z, 10, 3);
    for (let x = 39; x <= 50; x += 1) for (let y = 39; y <= 43; y += 1) w.discover(w.index(x, y, Z));
    const inLine = w.spawnCreature('wolf', w.index(44, 41, Z), 'wild');
    const near = w.spawnCreature('wolf', w.index(44, 42, Z), 'wild');
    const threats = w.readers.of<ThreatsReader>('18');
    const before = threats.deepPressure();
    const out = terrainOf(w).core.blast(rune(w.index(42, 41, Z), 'e'), ctxOf(w));
    w.step(2);
    expect(out.wounded).toEqual([inLine]);
    expect(out.knocked).toContain(near);
    const metals = registry.table<{ id: string; runePressure?: number }>('metals');
    const bar = metals.byId('deepsilver')!.runePressure!;
    expect(bar).toBeGreaterThan(0);
    expect(w.events('DeepsilverWorked')).toEqual([expect.objectContaining({ amount: bar, tile: w.index(42, 41, Z) })]);
    expect(threats.deepPressure() - before).toBe(bar);
    // A powder blast adds none.
    const w2 = world('t833-no-pressure');
    terrainOf(w2).core.blast({ centre: w2.index(42, 41, Z), shape: { kind: 'cube' }, strength: 1, cause: 'charge', byId: 0 }, ctxOf(w2));
    w2.step(2);
    expect(w2.events('DeepsilverWorked')).toEqual([]);
  });

  it('kegs in its line join it: the rune becomes a cube of their kegs', () => {
    const w = world('t833-rune-chain');
    w.digRoom(40, 40, Z, 10, 3);
    w.spawnItem('powder_keg', 'blasting_powder', w.index(44, 41, Z));
    const out = terrainOf(w).core.blast(rune(w.index(41, 41, Z), 'e'), ctxOf(w));
    expect(out.chained).toBe(1);
    expect(out.cleared.length).toBe(27);
  });
});

/** A room at Z, a miner in it, and a face east of it. */
function setup(seed: string, item: string, material: string, n = 1): { w: TestWorld; miner: EntityId; face: TileIndex } {
  const w = world(seed);
  w.digRoom(36, 40, Z, 12, 9);
  for (let x = 36; x < 49; x += 1) for (let y = 39; y < 50; y += 1) w.discover(w.index(x, y, Z));
  const miner = w.spawnDwarf({ at: w.index(40, 44, Z), skills: { mining: 0 } });
  w.setLabor(miner, 'mining');
  for (let k = 0; k < n; k += 1) w.spawnItem(item, material, w.index(38, 41 + k, Z));
  return { w, miner, face: w.index(48, 44, Z) };
}

describe('T-833 setting a burst rune', () => {
  it('a rune needs a direction; a miner sets it in a quarter day, draws no misfire, and its line opens an hour after the fuse', () => {
    const { w, face } = setup('t833-set', 'burst_rune', 'granite');
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, charge: 'rune' }).ok).toBe(false);
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, charge: 'rune', direction: 'up' }).ok).toBe(false);
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, charge: 'rune', direction: 'e' }).ok).toBe(true);
    const core = terrainOf(w).core;
    const started = w.until((v) => v.events('JobStarted').some((e) => e['jobType'] === 'pack_charge'), 2000);
    expect(started).toBeGreaterThan(0);
    w.until((v) => v.events('ChargePacked').length > 0, BURST_RUNE_SET_TICKS * 3);
    expect(core.misfires.size).toBe(0);
    expect(core.charges[0]).toMatchObject({ tile: face, kegs: 0, item: 'burst_rune', count: 1, rune: 'e' });
    expect(count(w, 'burst_rune')).toBe(0);
    // Water beside the face and a fire beside it do nothing to a rune.
    w.setFluid(w.index(47, 44, Z), 7);
    w.game.world.services.terrain.setFlag(w.index(47, 43, Z), TileFlag.Burning, true);
    w.step(3);
    expect(w.events('ChargeDrowned')).toEqual([]);
    expect(w.events('Blasted')).toEqual([]);
    expect(core.charges).toHaveLength(1);
    // Saved and loaded with its direction.
    w.replaceGame(roundTrip(w.game).game);
    expect(terrainOf(w).core.charges[0]?.rune).toBe('e');
  });

  it('a rune\'s line opens a passage 5 deep, and taking up an unlit rune gives it back', () => {
    const { w, face, miner } = setup('t833-line-open', 'burst_rune', 'granite');
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, charge: 'rune', direction: 'e' }).ok).toBe(true);
    w.until((v) => v.events('Blasted').length > 0, BURST_RUNE_SET_TICKS * 3 + 600 + FUSE_TICKS);
    expect(w.events('Blasted')[0]).toMatchObject({ cause: 'rune', tile: face });
    for (let x = 48; x < 48 + BURST_RUNE_LENGTH; x += 1) expect(w.map.kindAt(w.index(x, 44, Z))).toBe(TileKind.Floor);
    expect(w.map.kindAt(w.index(48 + BURST_RUNE_LENGTH, 44, Z))).toBe(TileKind.Wall);
    expect(w.events('DeepsilverWorked').length).toBe(1);
    // The miner who set it is proud of it, as of a charge.
    w.step(20);
    expect(w.readers.of<MoraleReader>('15').thoughts(miner).some((t) => t.id === 'lit_the_fuse')).toBe(true);
    const { w: w2, face: f2 } = setup('t833-undo', 'burst_rune', 'granite');
    expect(w2.game.world.applyCommand({ type: 'Designate', tiles: [f2], kind: 'blast', priority: 3, charge: 'rune', direction: 'e' }).ok).toBe(true);
    w2.until((v) => v.events('ChargePacked').length > 0, BURST_RUNE_SET_TICKS * 3 + 600);
    const core = terrainOf(w2).core;
    if (core.charges[0]!.litAt < 0) {
      expect(w2.game.world.applyCommand({ type: 'UndoDesignation', tiles: [f2] }).ok).toBe(true);
      w2.step(1);
      expect(count(w2, 'burst_rune')).toBe(1);
    }
  });

  it('the runeforge inscribes a stone block with a glowstone, and spoils it half the time under skill 3', () => {
    const recipe = registry.table<{ id: string; workshop: string; skill: string; spoilsUnder?: number; quality: boolean; inputs: { match: string; material?: string }[] }>('recipes').byId('inscribe_burst_rune')!;
    expect(recipe).toMatchObject({ workshop: 'runeforge', skill: 'runesmithing', spoilsUnder: 3, quality: false });
    expect(recipe.inputs.map((i) => [i.match, i.material])).toEqual([['stone_block', undefined], ['rough_gem', 'glowstone']]);
    expect(RUNE_SPOIL_PERMILLE).toBe(500);
    // Only the rune's recipe spoils this way.
    for (const r of registry.table<{ id: string; spoilsUnder?: number }>('recipes').rows) if (r && r.id !== 'inscribe_burst_rune') expect(r.spoilsUnder).toBeUndefined();
  });
});

describe('T-833 blasting oil', () => {
  it('a cask counts two kegs in a chain, and water does not spoil it', () => {
    const w = world('t833-oil-chain');
    w.digRoom(40, 40, Z, 12, 5);
    w.spawnItem('blasting_oil', 'blasting_oil', w.index(45, 42, Z));
    const out = terrainOf(w).core.blast({ centre: w.index(44, 42, Z), shape: { kind: 'cube' }, strength: 1, cause: 'charge', byId: 0 }, ctxOf(w));
    expect(out.chained).toBe(OIL_KEGS);
    expect(out.kegs).toBe(1 + OIL_KEGS);
    const w2 = world('t833-oil-wet');
    w2.digRoom(40, 40, Z, 6, 6);
    const cask = w2.spawnItem('blasting_oil', 'blasting_oil', w2.index(42, 42, Z));
    const keg = w2.spawnItem('powder_keg', 'blasting_powder', w2.index(44, 44, Z));
    w2.setFluid(w2.index(42, 42, Z), 5);
    w2.setFluid(w2.index(44, 44, Z), 5);
    w2.step(5);
    expect(w2.game.world.entities.alive(cask)).toBe(true);
    expect(w2.game.world.entities.alive(keg)).toBe(false);
  });

  it('fire sets a cask off as two kegs', () => {
    const w = world('t833-oil-fire');
    w.digRoom(30, 30, Z, 20, 10);
    for (let i = 29; i <= 50; i += 1) for (let j = 29; j <= 40; j += 1) w.discover(w.index(i, j, Z));
    w.buildUnchecked('kitchen', w.index(31, 31, Z), 'granite');
    w.spawnItem('blasting_oil', 'blasting_oil', w.index(35, 32, Z));
    w.step(20);
    expect(w.events('Blasted').find((e) => e['cause'] === 'fire')).toMatchObject({ kegs: OIL_KEGS });
  });

  it('a hit, a fall or a knock-down of its carrier sets it off where the carrier stands; a hit on another does not', () => {
    for (const jolt of ['DamageDealt', 'Fell', 'CreatureStunned'] as const) {
      const w = world(`t833-jolt-${jolt}`);
      w.digRoom(40, 40, Z, 12, 12);
      const at = w.index(46, 46, Z);
      const hauler = w.spawnDwarf({ at });
      const other = w.spawnDwarf({ at: w.index(41, 41, Z) });
      const cask = w.spawnItem('blasting_oil', 'blasting_oil', at);
      w.game.world.services.items!.attachToCarrier(cask, hauler);
      const ctx = ctxOf(w);
      ctx.emit({ type: 'DamageDealt', defenderId: other, part: 'head', damageType: 'blunt', amount: 1, attackerId: 0, weaponId: 0 });
      w.step(2);
      expect(w.events('Blasted')).toEqual([]);
      if (jolt === 'DamageDealt') ctx.emit({ type: 'DamageDealt', defenderId: hauler, part: 'head', damageType: 'blunt', amount: 1, attackerId: 0, weaponId: 0 });
      else if (jolt === 'Fell') ctx.emit({ type: 'Fell', id: hauler, levels: 1, landedOn: at });
      else ctx.emit({ type: 'CreatureStunned', id: hauler, until: w.tick + 10 });
      w.step(2);
      const blasted = w.events('Blasted');
      expect(blasted.length, jolt).toBe(1);
      expect(blasted[0]).toMatchObject({ cause: 'jolt', kegs: OIL_KEGS, tile: at, byId: hauler });
      expect(w.game.world.entities.alive(cask)).toBe(false);
    }
  });

  it("a merchant's cask is sealed until bought: fire and a jolt to its carrier leave it be", () => {
    const w = world('t833-oil-merchant');
    w.digRoom(30, 30, Z, 20, 10);
    for (let i = 29; i <= 50; i += 1) for (let j = 29; j <= 40; j += 1) w.discover(w.index(i, j, Z));
    w.buildUnchecked('kitchen', w.index(31, 31, Z), 'granite');
    const items = w.game.world.services.items!;
    const near = w.spawnItem('blasting_oil', 'blasting_oil', w.index(35, 32, Z));
    items.setFlag(near, ItemFlag.Merchant, true);
    const mule = w.spawnDwarf({ at: w.index(45, 36, Z) });
    const carried = w.spawnItem('blasting_oil', 'blasting_oil', w.index(45, 36, Z));
    items.attachToCarrier(carried, mule);
    items.setFlag(carried, ItemFlag.Merchant, true);
    ctxOf(w).emit({ type: 'DamageDealt', defenderId: mule, part: 'head', damageType: 'blunt', amount: 1, attackerId: 0, weaponId: 0 });
    w.step(20);
    expect(w.events('Blasted')).toEqual([]);
    expect(w.game.world.entities.alive(near)).toBe(true);
    expect(w.game.world.entities.alive(carried)).toBe(true);
    // Bought, it is the fortress's to worry about.
    items.setFlag(near, ItemFlag.Merchant, false);
    w.step(20);
    expect(w.events('Blasted').map((e) => e['cause'])).toEqual(['fire']);
  });

  it('a charge of casks: one cask packs as a great charge (5×5×3); more than two casks are refused', () => {
    const { w, face } = setup('t833-oil-charge', 'blasting_oil', 'blasting_oil');
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, charge: 'oil', kegs: 3 }).ok).toBe(false);
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, charge: 'oil' }).ok).toBe(true);
    expect(w.map.designationAt(face)).toBe(Designation.Blast);
    w.until((v) => v.events('ChargePacked').length > 0, BLAST_PACK_TICKS * 6);
    const core = terrainOf(w).core;
    expect(core.misfires.size).toBe(0);
    expect(core.charges[0]).toMatchObject({ kegs: OIL_KEGS, item: 'blasting_oil', count: 1 });
    // Water at the face does not drown it.
    w.setFluid(w.index(47, 44, Z), 7);
    w.until((v) => v.events('Blasted').length > 0, 600 + FUSE_TICKS);
    expect(w.events('ChargeDrowned')).toEqual([]);
    expect(w.events('Blasted')[0]).toMatchObject({ cause: 'charge', kegs: OIL_KEGS });
  });
});

describe('T-833 the caravan\'s cask', () => {
  it('none before Year 3 and no stream asked for; from Year 3 about one caravan in six, a quarter of those a wagon short', () => {
    let asked = 0;
    const rng = new RngStream(833);
    expect(rollBlastingOil(OIL_FROM_YEAR - 1, () => { asked += 1; return rng; })).toBe('none');
    expect(asked).toBe(0);
    const tally = { none: 0, carried: 0, lost: 0 };
    const n = 12000;
    for (let k = 0; k < n; k += 1) tally[rollBlastingOil(OIL_FROM_YEAR, () => rng)] += 1;
    const oil = (tally.carried + tally.lost) / n;
    expect(oil).toBeGreaterThan(OIL_CARAVAN_PERMILLE / 1000 - 0.015);
    expect(oil).toBeLessThan(OIL_CARAVAN_PERMILLE / 1000 + 0.015);
    const lost = tally.lost / (tally.carried + tally.lost);
    expect(lost).toBeGreaterThan(OIL_WAGON_LOST_PERMILLE / 1000 - 0.04);
    expect(lost).toBeLessThan(OIL_WAGON_LOST_PERMILLE / 1000 + 0.04);
  });

  it('the cask is an extra good, at a high price: worth more than ten powder kegs', () => {
    const good = blastingOilGood(registry)!;
    expect(good).toMatchObject({ count: 1, extra: true, type: registry.table('items').index('blasting_oil') });
    const keg = itemValue(registry.table<{ id: string; value: number }>('materials').byId('blasting_powder')!.value,
      registry.table<{ id: string; mult: number }>('items').byId('powder_keg')!.mult, 1, false, 1);
    expect(good.value).toBeGreaterThan(10 * keg);
  });
});

describe('T-833 stepped: the runeforge spoils, the caravan arrives a wagon short or with its cask', () => {
  it('a runesmith of skill 0 spoils some of six burst runes and makes the rest (RecipeSpoiled)', () => {
    const w = world('t833-spoil-stepped');
    w.digRoom(10, 10, Z, 12, 12);
    for (let x = 9; x <= 22; x += 1) for (let y = 9; y <= 22; y += 1) w.discover(w.index(x, y, Z));
    const ws = w.build('runeforge', w.index(12, 12, Z), 'granite');
    const smith = w.spawnDwarf({ at: w.index(16, 16, Z), skills: { runesmithing: 0 } });
    w.setLabor(smith, 'smithing');
    w.spawnItem('stone_block', 'granite', w.index(17, 15, Z), 6);
    w.spawnItem('rough_gem', 'glowstone', w.index(17, 16, Z), 6);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: ws, order: { recipeId: 'inscribe_burst_rune', mode: 'once', remaining: 6, priority: 5 } }).ok).toBe(true);
    w.until((v) => v.events('ItemCrafted').length + v.events('RecipeSpoiled').length >= 6, 20000);
    const spoiled = w.events('RecipeSpoiled');
    expect(spoiled.length).toBeGreaterThan(0);
    expect(spoiled[0]).toMatchObject({ workshopId: ws, dwarfId: smith, recipeId: 'inscribe_burst_rune' });
    expect(count(w, 'burst_rune')).toBe(6 - spoiled.length);
  });

  /** A world whose `20.oil` stream's first roll from Year 3 is `want`, a caravan due, and the calendar at Year 3. */
  function caravanWorld(want: 'carried' | 'lost'): TestWorld {
    let seed = '';
    for (let k = 0; seed === '' && k < 200; k += 1) {
      const rng = new RngStream(seedFor(`t833-caravan-${k}`, OIL_STREAM));
      if (rollBlastingOil(OIL_FROM_YEAR, () => rng) === want) seed = `t833-caravan-${k}`;
    }
    const w = world(seed);
    const at = (OIL_FROM_YEAR - 1) * DAYS_PER_YEAR * TICKS_PER_DAY + 40 * TICKS_PER_DAY;
    w.game.world.calendar.setTick(at);
    const schedule = (w.game.world.scheduler.byId('20') as unknown as { scheduleState: Record<string, { nextArrivalTick: number }> }).scheduleState;
    for (const civ of Object.keys(schedule)) schedule[civ]!.nextArrivalTick = civ === 'hillfolk' ? at + 2 : at + 100 * TICKS_PER_DAY;
    return w;
  }

  it('from Year 3 a caravan brings a cask, sealed (Merchant), or arrives a wagon short with CaravanOilLost', () => {
    const lost = caravanWorld('lost');
    lost.until((v) => v.events('CaravanArrived').length > 0, 2 * TICKS_PER_DAY);
    expect(lost.events('CaravanOilLost')).toEqual([expect.objectContaining({ civ: 'hillfolk' })]);
    expect(count(lost, 'blasting_oil')).toBe(0);
    const carried = caravanWorld('carried');
    carried.until((v) => v.events('CaravanArrived').length > 0, 2 * TICKS_PER_DAY);
    expect(carried.events('CaravanOilLost')).toEqual([]);
    const oil = registry.table('items').index('blasting_oil');
    const casks = carried.game.world.entities.with(C.Item).filter((id) => carried.game.world.entities.get(id, C.Item)?.type === oil);
    expect(casks.length).toBe(1);
    expect((carried.game.world.entities.get(casks[0]!, C.Item)!.flags & ItemFlag.Merchant) !== 0).toBe(true);
  });
});

