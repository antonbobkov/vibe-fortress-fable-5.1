/**
 * T-830, Deep powder P2: the hazards and the second uses (`03-terrain-and-mining.md` § Blasting,
 * chains and the hazards; 13 § Items and hazards; 07 § Fertilizer; 17 § Infection; 25 § Setting
 * stones and § Enchantments in combat). Kegs in a blast's cube join it up to the cap, a charge in it
 * too; fire, a fire's building and the heat set powder off; water and rain spoil it; a charge
 * drowns; powder is off in every preset; the stockpile's warning; nitre counts twice; salve; the
 * brimstone rows at the runeforge and the bowyer; the fire arrow's miss.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C, type Crop } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { BLAST_CAP_KEGS, FUSE_TICKS, KEG_WET_POWDER, POWDER_IGNITE_C } from '@systems/terrain/constants';
import { fireTiles, nearFire, type BlastSpec, type TerrainSystem } from '@systems/terrain';
import { STOCKPILE_PRESETS } from '@systems/items';
import { INFECTION_CURE_DAYS, INFECTION_PERMILLE } from '@systems/health/constants';
import { FERTILIZER_YIELD_BONUS } from '@systems/plants/constants';
import { PlantFacts } from '@systems/plants/facts';
import { stageLength } from '@systems/plants/growth';
import { spellOfItem } from '@systems/magic/cast';
import { takesPowder, powderPileNearFire } from '@ui/powder-warning';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const items = registry.table<{ id: string; tags?: readonly string[]; category: string }>('items');
const recipes = registry.table<{ id: string; workshop: string; skill: string; inputs: { match: string; count: number; material?: string | readonly string[] }[] }>('recipes');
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
  const t = items.index(type);
  let n = 0;
  for (const id of w.game.world.entities.with(C.Item)) {
    const it = w.game.world.entities.get(id, C.Item);
    if (it?.type === t) n += it.count;
  }
  return n;
}

/** A room dug and seen, so buildings and zones may be placed in it. */
function room(w: TestWorld, x: number, y: number, width: number, height: number): void {
  w.digRoom(x, y, Z, width, height);
  for (let i = x - 1; i <= x + width; i += 1) for (let j = y - 1; j <= y + height; j += 1) w.discover(w.index(i, j, Z));
}

function keg(w: TestWorld, at: TileIndex): EntityId {
  return w.spawnItem('powder_keg', 'blasting_powder', at);
}

describe('T-830 chains', () => {
  it('kegs lying in a blast join it: one keg and three beside it are the 7×7×5 cap', () => {
    const w = world('t830-chain-3');
    room(w, 40, 40, 12, 12);
    for (const x of [45, 46, 47]) keg(w, w.index(x, 46, Z));
    const spec: BlastSpec = { centre: w.index(46, 46, Z), shape: { kind: 'cube' }, strength: 1, cause: 'fire', byId: 0 };
    const out = terrainOf(w).core.blast(spec, ctxOf(w));
    w.step(1);
    expect(out.chained).toBe(3);
    expect(out.kegs).toBe(BLAST_CAP_KEGS);
    expect(out.cleared.length).toBe(7 * 7 * 5);
    expect(count(w, 'powder_keg')).toBe(0);
    expect(w.events('Blasted')[0]?.['kegs']).toBe(BLAST_CAP_KEGS);
  });

  it('a chain grows: a keg two tiles off joins the 5×5×3 the first joiner made, and ten kegs stop at the cap', () => {
    const w = world('t830-chain-grow');
    room(w, 30, 40, 30, 5);
    // One beside the centre (3×3 reaches it), one 2 off (only the 5×5 reaches it).
    keg(w, w.index(41, 42, Z));
    keg(w, w.index(42, 42, Z));
    const out = terrainOf(w).core.blast({ centre: w.index(40, 42, Z), shape: { kind: 'cube' }, strength: 1, cause: 'fire', byId: 0 }, ctxOf(w));
    expect(out.chained).toBe(2);
    expect(out.kegs).toBe(3);
    const w10 = world('t830-chain-10');
    room(w10, 30, 40, 30, 5);
    // A stockpile of ten, five by two, beside the blast: 2 join the 3×3, 2 more the 5×5, 2 more the cap.
    for (let k = 0; k < 10; k += 1) keg(w10, w10.index(41 + (k >> 1), 42 + (k & 1), Z));
    const out10 = terrainOf(w10).core.blast({ centre: w10.index(40, 42, Z), shape: { kind: 'cube' }, strength: 1, cause: 'fire', byId: 0 }, ctxOf(w10));
    expect(out10.kegs).toBe(BLAST_CAP_KEGS);
    expect(out10.cleared.length).toBe(7 * 7 * 5);
    // The cap's cube reaches x 37..43: the kegs at 41..43 go with it, the four at 44 and 45 lie where they were.
    expect(out10.chained).toBe(6);
    w10.step(1);
    expect(count(w10, 'powder_keg')).toBe(4);
  });

  it('a charge packed in a blast joins it and its zone opens', () => {
    const w = world('t830-chain-charge');
    room(w, 40, 40, 6, 6);
    const face = w.index(46, 42, Z);
    const core = terrainOf(w).core;
    core.layCharge({ tile: face, kegs: 2, byId: 0, material: registry.table('materials').index('blasting_powder'), litAt: -1 });
    expect(core.closedZoneAt(w.index(44, 42, Z))).not.toBe(0);
    const out = core.blast({ centre: w.index(45, 42, Z), shape: { kind: 'cube' }, strength: 1, cause: 'charge', byId: 0 }, ctxOf(w));
    expect(out.chained).toBe(2);
    expect(core.charges).toHaveLength(0);
    expect(core.closedZoneAt(w.index(44, 42, Z))).toBe(0);
  });
});

describe('T-830 fire and heat', () => {
  it('a keg beside a fire\'s building goes off at the next items tick; one three tiles off does not', () => {
    const w = world('t830-forge');
    room(w, 30, 30, 20, 10);
    w.buildUnchecked('kitchen', w.index(31, 31, Z), 'granite');
    const near = keg(w, w.index(35, 32, Z)); // two tiles east of the kitchen's east edge (x 33)
    w.step(20);
    expect(w.events('Blasted').some((e) => e['cause'] === 'fire')).toBe(true);
    expect(w.game.world.entities.alive(near)).toBe(false);
    const w2 = world('t830-forge-far');
    room(w2, 30, 30, 20, 10);
    w2.buildUnchecked('kitchen', w2.index(31, 31, Z), 'granite');
    const far = keg(w2, w2.index(36, 32, Z));
    w2.step(20);
    expect(w2.events('Blasted')).toHaveLength(0);
    expect(w2.game.world.entities.alive(far)).toBe(true);
  });

  it('heat at POWDER_IGNITE_C sets it off; a bag of powder blasts as a misfire\'s face', () => {
    const w = world('t830-heat');
    room(w, 30, 30, 10, 10);
    const at = w.index(33, 33, Z);
    w.spawnItem('powder', 'blasting_powder', at, 10);
    w.step(10);
    expect(w.events('Blasted')).toHaveLength(0);
    w.forceTemperature(at, POWDER_IGNITE_C);
    w.step(20);
    const b = w.events('Blasted')[0];
    expect(b?.['cause']).toBe('fire');
    expect(b?.['tiles']).toEqual([at]);
    expect(count(w, 'powder')).toBe(0);
  });

  it('nearFire reads burning tiles and fire buildings, within 2 on the level and the next', () => {
    const w = world('t830-near');
    room(w, 30, 30, 20, 10);
    w.buildUnchecked('forge', w.index(31, 31, Z), 'granite');
    const fires = fireTiles(w.game.world.readers);
    expect(fires.length).toBe(9);
    expect(nearFire(w.map, w.index(35, 31, Z), fires)).toBe(true);
    expect(nearFire(w.map, w.index(36, 31, Z), fires)).toBe(false);
    // T-885: the level above through an opening only; rock over the room shields it.
    expect(nearFire(w.map, w.index(35, 31, Z + 1), fires)).toBe(false);
    w.carve(w.index(35, 31, Z + 1), TileKind.Open, 1);
    expect(nearFire(w.map, w.index(35, 31, Z + 1), fires)).toBe(true);
    expect(nearFire(w.map, w.index(35, 31, Z + 2), fires)).toBe(false);
  });
});

describe('T-830 wet powder', () => {
  it('a keg in water spoils to five wet powder; a keg on rain-wet ground does not, a bag does', () => {
    const w = world('t830-wet');
    room(w, 30, 30, 10, 10);
    const wetTile = w.index(33, 33, Z);
    keg(w, wetTile);
    w.setFluid(wetTile, 1);
    const rain = w.index(36, 36, Z);
    const dryKeg = keg(w, rain);
    w.spawnItem('powder', 'blasting_powder', w.index(36, 37, Z), 4);
    w.game.world.map.setFlag(rain, TileFlag.Wet, true);
    w.game.world.map.setFlag(w.index(36, 37, Z), TileFlag.Wet, true);
    w.step(20);
    expect(count(w, 'wet_powder')).toBe(KEG_WET_POWDER + 4);
    expect(w.game.world.entities.alive(dryKeg)).toBe(true);
    expect(count(w, 'powder')).toBe(0);
    expect(w.events('PowderSpoiled')).toHaveLength(2);
  });

  it('a charge drowns when water reaches its face, lit or not: it never blows', () => {
    const w = world('t830-drown');
    room(w, 40, 40, 6, 6);
    const face = w.index(46, 42, Z);
    const core = terrainOf(w).core;
    core.layCharge({ tile: face, kegs: 1, byId: 0, material: registry.table('materials').index('blasting_powder'), litAt: -1 });
    w.step(2);
    expect(w.events('FuseLit')).toHaveLength(1);
    w.setFluid(w.index(45, 42, Z), 2);
    w.step(FUSE_TICKS + 5);
    expect(w.events('ChargeDrowned')).toHaveLength(1);
    expect(w.events('Blasted')).toHaveLength(0);
    expect(core.charges).toHaveLength(0);
  });
});

describe('T-830 stockpiles', () => {
  it('powder is in no preset but its own; the warning reads the stockpile\'s tiles', () => {
    for (const [id, p] of Object.entries(STOCKPILE_PRESETS)) expect(takesPowder(p.categories)).toBe(id === 'powder');
    const w = world('t830-pile');
    room(w, 30, 30, 20, 10);
    w.buildUnchecked('kitchen', w.index(31, 31, Z), 'granite');
    const near = w.zone('stockpile', [w.index(35, 35, Z), w.index(36, 35, Z)]);
    w.step(1);
    const readers = w.game.world.readers;
    expect(powderPileNearFire(readers, near)).toBe(false);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: near, filter: 'powder' }).ok).toBe(true);
    expect(powderPileNearFire(readers, near)).toBe(true);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: near, filter: 'everything' }).ok).toBe(true);
    expect(powderPileNearFire(readers, near)).toBe(false);
  });
});

describe('T-830 second uses', () => {
  it('nitre is a fertilizer that counts twice', () => {
    expect(items.byId('nitre')?.tags).toEqual(['fertilizer', 'strong_fertilizer']);
    const facts = new PlantFacts(registry);
    const counts: number[] = [];
    for (const mode of ['none', 'once', 'twice'] as const) {
      const w = world('t830-nitre');
      const tile = w.index(40, 40, FLAT_TEST_SURFACE_Z);
      w.zone('farm_plot', [tile]);
      const id = w.plantCrop(tile, 'barley', 3);
      const crop = w.game.world.entities.get(id, C.Crop) as Crop;
      const plant = facts.row(facts.indexOf('barley'));
      w.game.world.entities.add(id, C.Crop, {
        ...crop, growth: stageLength(plant!),
        ...(mode !== 'none' ? { fertilized: true as const } : {}), ...(mode === 'twice' ? { fertilizedTwice: true as const } : {}),
      });
      expect(w.game.world.applyCommand({ type: 'DesignateHarvest', tiles: [tile] }).ok).toBe(true);
      const farmer = w.spawnDwarf({ at: w.index(40, 42, FLAT_TEST_SURFACE_Z), skills: { farming: 2 } });
      w.setLabor(farmer, 'farming');
      w.until(() => w.events('CropHarvested').length > 0, 2000);
      counts.push(w.events('CropHarvested')[0]?.['count'] as number);
    }
    expect(counts[1]).toBe((counts[0] as number) + FERTILIZER_YIELD_BONUS);
    expect(counts[2]).toBe((counts[0] as number) + 2 * FERTILIZER_YIELD_BONUS);
  });

  it('the kitchen cures meat and fish with nitre, and the laboratory grinds salve', () => {
    expect(recipes.byId('cure_meat_nitre')?.inputs.map((i) => i.match)).toEqual(['raw_meat', 'nitre']);
    expect(recipes.byId('cure_fish_nitre')?.workshop).toBe('kitchen');
    expect(recipes.byId('make_salve')?.inputs.map((i) => [i.match, i.count])).toEqual([['ore', 1], ['tallow', 1]]);
    expect(recipes.byId('make_salve')?.workshop).toBe('alchemist');
  });

  it('a salved burn is rolled at half the chance, and salve cures an infection in half the time', () => {
    expect(Math.floor(INFECTION_PERMILLE / 2)).toBe(50);
    const w = world('t830-salve');
    const at = w.index(10, 10, FLAT_TEST_SURFACE_Z);
    w.build('bed', at, 'oak');
    const patient = w.spawnDwarf({ at });
    w.setLabor(patient, 'medicine', false);
    w.spawnDwarf({ at: w.index(11, 10, FLAT_TEST_SURFACE_Z), skills: { medicine: 20 } });
    w.spawnItem('easy_meal', 'dimcap', w.index(12, 10, FLAT_TEST_SURFACE_Z), 10);
    w.spawnItem('drink', 'ale', w.index(12, 11, FLAT_TEST_SURFACE_Z), 10);
    w.game.world.emit({ type: 'DamageDealt', defenderId: patient, attackerId: 0, part: 'torso', damageType: 'edge', amount: 15 });
    w.step(1);
    const cut = w.game.world.entities.get(patient, C.Body)!.parts.flatMap((p) => p.wounds)[0]!;
    Object.assign(cut, { bandaged: true, bleed: 0, sutured: true, cleaned: true, infected: true, infectedSince: w.tick });
    w.game.world.entities.get(patient, C.Body)!.diagnosed = true;
    const supplies = w.index(11, 11, FLAT_TEST_SURFACE_Z);
    w.spawnItem('bucket', 'oak', supplies);
    w.spawnItem('brightleaf', 'brightleaf', supplies, 5);
    w.spawnItem('salve', 'brimstone', supplies, 2);
    const done = () => w.events('TreatmentDone').filter((e) => e['patientId'] === patient && e['kind'] === 'clean_wound');
    w.until(() => done().length === 1, 800);
    expect(cut.curedAt).toBe(w.tick - 1 + Math.floor((INFECTION_CURE_DAYS * TICKS_PER_DAY) / 2));
    expect(count(w, 'salve')).toBe(1);
    expect(count(w, 'brightleaf')).toBe(5);
  });

  it('brimstone is a fire stone at two thirds of garnet: Emberbolt, the ember settings and the bowyer\'s fire arrows', () => {
    const wand = recipes.byId('make_wand_brimstone');
    expect(wand?.inputs[1]).toEqual(expect.objectContaining({ match: 'ore', count: 1 }));
    expect(recipes.byId('make_staff_brimstone')?.workshop).toBe('runeforge');
    for (const id of ['set_weapon_ember_brimstone', 'set_armor_emberward_brimstone', 'set_ammo_ember_ammo_brimstone']) {
      expect(recipes.byId(id)?.inputs[1]).toEqual(expect.objectContaining({ match: 'ore', count: 1 }));
    }
    const fire = recipes.byId('set_ammo_fire_tipped');
    expect(fire?.workshop).toBe('bowyer');
    expect(fire?.skill).toBe('carpentry');
    expect(fire?.inputs).toHaveLength(2);
    const spells = registry.table<{ id: string; stone: string; base?: number }>('spells');
    expect(spells.byId('emberbolt_brimstone')?.base).toBe(Math.round((spells.byId('emberbolt')?.base ?? 0) * 2 / 3));
    const w = world('t830-wand');
    const materials = registry.table('materials');
    const staff = w.spawnItem('staff', 'iron', w.index(10, 10, FLAT_TEST_SURFACE_Z));
    const it = w.game.world.entities.get(staff, C.Item)!;
    w.game.world.entities.add(staff, C.Item, { ...it, stone: materials.index('brimstone') });
    const brim = spellOfItem(w.game.world.entities, registry, staff);
    w.game.world.entities.add(staff, C.Item, { ...it, stone: materials.index('garnet') });
    const garnet = spellOfItem(w.game.world.entities, registry, staff);
    expect(brim?.spell.id).toBe('emberbolt_brimstone');
    expect(brim?.damage).toBeLessThan(garnet?.damage ?? 0);
    expect((brim?.damage ?? 0) / (garnet?.damage ?? 1)).toBeCloseTo(2 / 3, 1);
  });
});
