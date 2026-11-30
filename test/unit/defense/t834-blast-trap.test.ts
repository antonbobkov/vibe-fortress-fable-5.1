/**
 * T-834, Deep powder P6: the blast trap (19 § Trap kinds; 14 § Mechanisms and links; 03 § Blasting).
 * A powder keg or a cask of blasting oil wired through a mechanism to a lever or a plate: any signal
 * from its link sets it off, as 03's one blast, a cube of its kegs on its tile that takes the corridor
 * and the trap with it. Nothing underfoot sets it off. Fire and heat set it off as they do a keg; water
 * on its tile spoils its powder keg (not a cask), and a spoiled trap set off is a dud. Two traps on one
 * lever go off as one chain, and a blast that reaches a trap takes its kegs in.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { LINK_DELAY_TICKS } from '@systems/buildings/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { DefenseReader, DefenseSystem } from '@systems/defense';
import { KEG_WET_POWDER, POWDER_IGNITE_C } from '@systems/terrain/constants';
import { TestWorld } from '../../scenarios/test-world';

const Z = 25;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

const defense = (w: TestWorld): DefenseSystem => w.game.world.scheduler.byId('19') as DefenseSystem;
const reader = (w: TestWorld): DefenseReader => w.readers.of<DefenseReader>('19');

function count(w: TestWorld, type: string): number {
  const t = w.game.registry.table('items').index(type);
  let n = 0;
  for (const id of w.game.world.entities.with(C.Item)) {
    const it = w.game.world.entities.get(id, C.Item);
    if (it?.type === t) n += it.count;
  }
  return n;
}

/** The trap's load, swapped for one item of the type (a real keg or cask), installed as a build installs it. */
function load(w: TestWorld, trap: EntityId, type: 'powder_keg' | 'blasting_oil'): EntityId {
  const record = defense(w).traps.get(trap);
  if (record === undefined) throw new Error('no trap record');
  for (const id of record.loaded) w.items.destroy(id, 'test');
  const b = w.game.world.entities.get(trap, C.Building)!;
  const item = w.spawnItem(type, type === 'powder_keg' ? 'blasting_powder' : 'blasting_oil', b.origin);
  w.items.install?.(item);
  record.loaded = [item];
  return item;
}

/**
 * A corridor 1 wide, x 30..49 on y 44, cut in granite, a lever at its west end with a dwarf beside it,
 * and a blast trap at (40,44) linked to the lever.
 */
function corridor(seed: string, kind: 'powder_keg' | 'blasting_oil' = 'powder_keg'): { w: TestWorld; trap: EntityId; lever: EntityId; tile: TileIndex } {
  const w = world(seed);
  w.digRoom(30, 44, Z, 20, 1);
  for (let x = 29; x <= 50; x += 1) for (let y = 43; y <= 45; y += 1) w.discover(w.index(x, y, Z));
  const tile = w.index(40, 44, Z);
  const trap = w.build('blast_trap', tile, 'granite');
  const lever = w.build('lever', w.index(30, 44, Z), 'granite');
  link(w, lever, trap);
  const puller = w.spawnDwarf({ at: w.index(31, 44, Z) });
  w.setLabor(puller, 'hauling');
  w.step(1);
  load(w, trap, kind);
  return { w, trap, lever, tile };
}

function link(w: TestWorld, lever: EntityId, target: EntityId): void {
  const ent = w.game.world.entities;
  const l = ent.get(lever, C.Building)!;
  ent.add(lever, C.Building, { ...l, linkedIds: [...l.linkedIds, target].sort((a, b) => a - b) });
  const t = ent.get(target, C.Building)!;
  ent.add(target, C.Building, { ...t, linkedIds: [...t.linkedIds, lever].sort((a, b) => a - b) });
}

function pull(w: TestWorld, lever: EntityId): void {
  expect(w.game.world.applyCommand({ type: 'PullLever', leverId: lever })).toEqual({ ok: true });
  w.until((v) => v.events('MechanismTriggered').some((e) => e['sourceId'] === lever), 400);
}

describe('T-834 the blast trap', () => {
  it('a lever links to it, and a creature stepping on it does not set it off', () => {
    const { w, trap, lever, tile } = corridor('t834-link');
    const other = w.build('lever', w.index(32, 44, Z), 'granite');
    expect(w.game.world.applyCommand({ type: 'LinkMechanism', sourceId: other, targetId: trap })).toEqual({ ok: true });
    expect(reader(w).trapAt(tile)).toBe(trap);
    expect(reader(w).trapState(trap)).toBe('armed');
    const foe = w.spawnCreature('trollkin', w.index(41, 44, Z), 'hostile:gloam');
    w.game.world.services.movement?.teleport(foe, tile);
    w.step(5);
    expect(w.events('TrapTriggered')).toHaveLength(0);
    expect(w.events('Blasted')).toHaveLength(0);
    expect(lever).toBeGreaterThan(0);
  });

  it('pulling its lever sets it off after the link delay: a cube of one keg that takes the corridor and the trap', () => {
    const { w, trap, lever, tile } = corridor('t834-pull');
    const inside = w.spawnCreature('trollkin', w.index(41, 44, Z), 'hostile:gloam');
    const ring = w.spawnCreature('trollkin', w.index(43, 44, Z), 'hostile:gloam');
    pull(w, lever);
    const pulledAt = w.tick;
    w.until((v) => v.events('Blasted').length > 0, LINK_DELAY_TICKS + 20);
    expect(w.tick - pulledAt).toBeGreaterThanOrEqual(LINK_DELAY_TICKS - 1);
    const b = w.events('Blasted')[0]!;
    expect(b).toMatchObject({ tile, kegs: 1, cause: 'trap', byId: 0 });
    expect((b['tiles'] as unknown[]).length).toBe(27);
    w.step(2);
    // The corridor is a hall 3 wide there, open two levels up; the trap and its keg are gone.
    for (const y of [43, 44, 45]) expect(w.map.kindAt(w.index(39, y, Z))).toBe(TileKind.Floor);
    expect(w.map.kindAt(w.index(40, 44, Z + 1))).toBe(TileKind.Open);
    expect(w.readers.of<BuildingsReader>('14').get(trap)).toBeUndefined();
    expect(defense(w).traps.has(trap)).toBe(false);
    expect(count(w, 'powder_keg')).toBe(0);
    expect(w.events('DamageDealt').filter((e) => e['defenderId'] === inside).length).toBeGreaterThan(3);
    expect(w.events('CreatureStunned').some((e) => e['id'] === ring)).toBe(true);
    // The pull is told by the blast's own line, not as a trap stepped on.
    expect(w.events('TrapTriggered')).toHaveLength(0);
  });

  it('a cask of blasting oil in it blasts as two kegs, 5×5×3', () => {
    const { w, lever } = corridor('t834-oil', 'blasting_oil');
    pull(w, lever);
    w.until((v) => v.events('Blasted').length > 0, LINK_DELAY_TICKS + 20);
    const b = w.events('Blasted')[0]!;
    expect(b).toMatchObject({ kegs: 2, cause: 'trap' });
    expect((b['tiles'] as unknown[]).length).toBe(75);
  });

  it('two traps on one lever go off as one chain of two kegs, with no dud', () => {
    const { w, trap, lever } = corridor('t834-pair');
    const second = w.build('blast_trap', w.index(41, 44, Z), 'granite');
    link(w, lever, second);
    w.step(1);
    load(w, second, 'powder_keg');
    pull(w, lever);
    w.until((v) => v.events('Blasted').length > 0, LINK_DELAY_TICKS + 20);
    w.step(5);
    const blasts = w.events('Blasted');
    expect(blasts).toHaveLength(1);
    expect(blasts[0]).toMatchObject({ kegs: 2, cause: 'trap' });
    expect((blasts[0]!['tiles'] as unknown[]).length).toBe(75);
    expect(w.events('TrapTriggered')).toHaveLength(0);
    expect(w.readers.of<BuildingsReader>('14').get(trap)).toBeUndefined();
    expect(w.readers.of<BuildingsReader>('14').get(second)).toBeUndefined();
    expect(count(w, 'powder_keg')).toBe(0);
  });

  it('a blast that reaches it takes its keg into the chain', () => {
    const { w, tile } = corridor('t834-chain');
    const keg = w.index(41, 44, Z);
    w.spawnItem('powder_keg', 'blasting_powder', keg);
    w.forceTemperature(keg, POWDER_IGNITE_C + 20);
    w.until((v) => v.events('Blasted').length > 0, 40);
    w.step(5);
    const blasts = w.events('Blasted');
    expect(blasts).toHaveLength(1);
    expect(blasts[0]).toMatchObject({ kegs: 2, cause: 'fire' });
    expect(count(w, 'powder_keg')).toBe(0);
    expect(reader(w).trapAt(tile)).toBe(0);
  });

  it('the heat sets it off on its own, as it would a keg lying there', () => {
    const { w, tile } = corridor('t834-heat');
    w.forceTemperature(tile, POWDER_IGNITE_C + 20);
    w.until((v) => v.events('Blasted').length > 0, 10);
    expect(w.events('Blasted')[0]).toMatchObject({ tile, kegs: 1, cause: 'fire' });
  });

  it('water on its tile spoils its powder keg, and set off then it is a dud', () => {
    const { w, trap, lever, tile } = corridor('t834-wet');
    w.setFluid(tile, 3);
    w.until((v) => v.events('PowderSpoiled').length > 0, 20);
    expect(w.events('PowderSpoiled')[0]).toMatchObject({ tile, itemType: 'powder_keg', count: KEG_WET_POWDER });
    expect(reader(w).trapState(trap)).toBe('spent');
    expect(count(w, 'powder_keg')).toBe(0);
    expect(count(w, 'wet_powder')).toBe(KEG_WET_POWDER);
    expect(w.events('TrapSpent').some((e) => e['trapId'] === trap)).toBe(true);
    pull(w, lever);
    w.step(LINK_DELAY_TICKS + 5);
    expect(w.events('Blasted')).toHaveLength(0);
    expect(w.events('TrapTriggered')).toEqual([expect.objectContaining({ trapId: trap, kind: 'blast', outcome: 'dud' })]);
  });

  it('water does not spoil a cask of blasting oil in it', () => {
    const { w, trap, tile } = corridor('t834-wet-oil', 'blasting_oil');
    w.setFluid(tile, 3);
    w.step(20);
    expect(w.events('PowderSpoiled')).toHaveLength(0);
    expect(reader(w).trapState(trap)).toBe('armed');
    expect(reader(w).trapLoadAt(tile)).toHaveLength(1);
  });

  it('a mechanic builds it from a mechanism and a powder keg, which it holds installed', () => {
    const w = world('t834-build');
    w.digRoom(30, 40, Z, 16, 8);
    for (let x = 29; x <= 46; x += 1) for (let y = 39; y <= 48; y += 1) w.discover(w.index(x, y, Z));
    const mechanic = w.spawnDwarf({ at: w.index(32, 42, Z), skills: { mechanics: 2 } });
    w.setLabor(mechanic, 'mechanics');
    w.spawnItem('mechanism', 'granite', w.index(33, 44, Z));
    const keg = w.spawnItem('powder_keg', 'blasting_powder', w.index(34, 44, Z));
    const tile = w.index(40, 44, Z);
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'blast_trap', origin: tile, orientation: 0, materialChoice: 0 }).ok).toBe(true);
    w.until((v) => v.events('BuildingCompleted').length > 0, 2000);
    const trap = reader(w).trapAt(tile);
    expect(trap).toBeGreaterThan(0);
    expect(reader(w).trapLoadAt(tile)).toEqual([keg]);
    expect(count(w, 'mechanism')).toBe(0);
  });

  it('its kind and load survive a save', () => {
    const { w, trap, lever, tile } = corridor('t834-save');
    w.replaceGame(roundTrip(w.game).game);
    expect(defense(w).traps.get(trap)?.kind).toBe('blast');
    expect(reader(w).trapLoadAt(tile)).toHaveLength(1);
    pull(w, lever);
    w.until((v) => v.events('Blasted').length > 0, LINK_DELAY_TICKS + 20);
    expect(w.events('Blasted')[0]).toMatchObject({ kegs: 1, cause: 'trap' });
  });
});
