/**
 * Play-test 61: what the player turns off ends the jobs it made (11 § Standing orders, 09 § Hunting). The hunting of
 * boars was off, and the four hunts it had left open sent a mechanic out to be killed.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { Designation, TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { ForagingSystem } from '@systems/foraging';
import type { Job, JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

const apply = (w: TestWorld, cmd: Record<string, unknown>): void => expect((w.game.world.applyCommand(cmd as unknown as Command) as { ok: boolean }).ok).toBe(true);
const world = (seed: string, startTick = 0): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
const jobs = (w: { readers: TestWorld['readers'] }): JobsReader => w.readers.of<JobsReader>('11');
const keys = (w: TestWorld, prefix: string): string[] => jobs(w).list().map((j) => j.key).filter((k) => k.startsWith(prefix));

/** A hunter with a crossbow in hand, a boar 30 tiles from him, and the boars hunted. */
function hunt(seed: string) {
  const w = world(seed);
  const at = w.index(20, 40, Z);
  const hunter = w.spawnDwarf({ at, skills: { crossbow: 12, hunting: 12 } });
  const bow = w.spawnItem('crossbow', 'iron', at);
  const quiver = w.spawnItem('bolt', 'iron', at, 20);
  w.game.world.entities.add(hunter, C.Equipment, { weapon: bow, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver });
  const boar = w.spawnCreature('boar', w.index(50, 40, Z), 'wild');
  apply(w, { type: 'SetHuntable', species: 'boar', on: true });
  const job = (): Job | undefined => jobs(w).byKey(`hunt:${boar}`);
  const off = (): void => apply(w, { type: 'SetHuntable', species: 'boar', on: false });
  return { w, hunter, boar, job, off, combat: w.game.world.services.combat as NonNullable<TestWorld['game']['world']['services']['combat']> };
}

describe('a species is hunted no more', () => {
  it('an open hunt ends at once, and one under way too: the hunter turns back', () => {
    const h = hunt('off-open');
    h.w.until(() => h.job()?.workerId === h.hunter, 200);
    const idle = h.w.spawnCreature('boar', h.w.index(80, 80, Z), 'wild');
    h.w.until(() => jobs(h.w).byKey(`hunt:${idle}`) !== undefined, 10);
    h.off();
    expect(keys(h.w, 'hunt:')).toEqual([]);
    expect(jobs(h.w).forWorker(h.hunter)).toBeUndefined();
    h.w.step(600);
    expect(keys(h.w, 'hunt:')).toEqual([]);
    expect(h.w.events('HuntKill')).toEqual([]);
  });

  it('a hunter the boar has turned on fights on, until it lets go of him', () => {
    const h = hunt('off-on-him');
    h.w.until(() => h.job()?.workerId === h.hunter, 200);
    h.combat.setTarget(h.boar, h.hunter);
    h.off();
    expect(h.job()?.workerId).toBe(h.hunter);
    h.combat.setTarget(h.boar, 0);
    h.w.step(1);
    expect(h.job()).toBeUndefined();
  });

  it('a hunt cancelled in Jobs stays away for a day, over a save, while the others of its kind are hunted', () => {
    const h = hunt('off-one');
    const other = h.w.spawnCreature('boar', h.w.index(90, 90, Z), 'wild');
    h.w.until(() => h.job() !== undefined && jobs(h.w).byKey(`hunt:${other}`) !== undefined, 10);
    apply(h.w, { type: 'CancelJob', jobId: h.job()?.id });
    h.w.step(100);
    expect(h.job()).toBeUndefined();
    expect(jobs(h.w).byKey(`hunt:${other}`)).toBeDefined();
    const { game } = roundTrip(h.w.game);
    const again = (): boolean => jobs({ readers: game.world.readers }).byKey(`hunt:${h.boar}`) !== undefined;
    game.step(TICKS_PER_DAY - 110);
    expect(again()).toBe(false);
    game.step(20);
    expect(again() || !game.world.entities.alive(h.boar)).toBe(true);
  });

  it('a save made with such a hunt in it is put right as it is played', () => {
    const h = hunt('off-old-save');
    h.w.until(() => h.job() !== undefined, 10);
    (h.w.game.world.scheduler.byId('09') as ForagingSystem).huntable.delete(h.w.game.registry.table('creatures').index('boar'));
    const { game } = roundTrip(h.w.game);
    game.step(1);
    expect(jobs({ readers: game.world.readers }).byKey(`hunt:${h.boar}`)).toBeUndefined();
  });
});

describe('a switch turned off ends what it left open', () => {
  it('Collect Products: the egg stays in its box', () => {
    const w = world('off-eggs', 3 * TICKS_PER_DAY - 2);
    w.build('nest_box', w.index(12, 12, Z));
    w.spawnTame('chicken', w.index(11, 12, Z), { sex: 0 });
    w.until(() => keys(w, 'collect_egg:').length === 1, 20);
    apply(w, { type: 'SetStandingOrder', name: 'autoCollectProducts', on: false });
    expect(keys(w, 'collect_egg:')).toEqual([]);
    w.step(20);
    expect(keys(w, 'collect_egg:')).toEqual([]);
  });

  it('Rearm Traps: the spent trap is left', () => {
    const w = world('off-traps');
    const tile = w.index(40, 40, Z);
    const trap = w.build('stone_fall_trap', tile, 'granite');
    const goblin = w.spawnCreature('gloam_warrior', w.index(39, 40, Z), 'hostile:gloam');
    w.step(1);
    w.movement.teleport(goblin, tile);
    w.until(() => jobs(w).byKey(`rearm_trap:${trap}`) !== undefined, 5);
    apply(w, { type: 'SetStandingOrder', name: 'autoRearmTraps', on: false });
    expect(jobs(w).byKey(`rearm_trap:${trap}`)).toBeUndefined();
    w.step(20);
    expect(jobs(w).byKey(`rearm_trap:${trap}`)).toBeUndefined();
  });

  it('Melt Marked, and the mark on the axe: it is not melted', () => {
    const w = world('off-melt');
    const smelter = w.build('smelter', w.index(16, 16, Z));
    w.step(1);
    const axe = w.spawnItem('axe', 'iron', w.index(20, 17, Z));
    w.spawnItem('charcoal_bar', 'charcoal', w.index(20, 18, Z));
    const melt = (): Job | undefined => jobs(w).byKey(`craft:auto-melt:${smelter}`);
    apply(w, { type: 'MeltItem', itemId: axe, on: true });
    w.step(1);
    expect(melt()).toBeDefined();
    apply(w, { type: 'SetStandingOrder', name: 'autoMeltMarked', on: false });
    expect(melt()).toBeUndefined();
    apply(w, { type: 'SetStandingOrder', name: 'autoMeltMarked', on: true });
    const smith = w.spawnDwarf({ at: w.index(40, 16, Z), skills: { smelting: 5 } });
    w.until(() => melt()?.workerId === smith, 200);
    apply(w, { type: 'MeltItem', itemId: axe, on: false });
    w.step(1);
    expect(melt()).toBeUndefined();
  });

  it('Dump: a stone that is kept after all is not carried to the dump', () => {
    const w = world('off-dump');
    w.zone('dump', [w.index(60, 10, Z)]);
    const stone = w.spawnItem('raw_stone', 'granite', w.index(11, 10, Z));
    const dwarf = w.spawnDwarf({ at: w.index(12, 10, Z) });
    apply(w, { type: 'DumpItem', itemId: stone, on: true });
    w.until(() => jobs(w).byKey(`dump:${stone}`)?.workerId === dwarf, 200);
    apply(w, { type: 'DumpItem', itemId: stone, on: false });
    expect(jobs(w).byKey(`dump:${stone}`)).toBeUndefined();
    w.step(300);
    expect(w.map.xOf(w.readers.of<{ tileOf(id: EntityId): number }>('13').tileOf(stone))).toBeLessThan(40);
  });

  it('a stockpile that takes no more stone: the stone is not hauled to it', () => {
    const w = world('off-filter');
    const zoneId = w.zone('stockpile', [w.index(20, 10, Z), w.index(21, 10, Z)]);
    apply(w, { type: 'SetStockpileFilter', zoneId, filter: { categories: ['stone'] } });
    const stone = w.spawnItem('raw_stone', 'granite', w.index(11, 10, Z));
    w.until(() => jobs(w).byKey(`haul:${stone}`) !== undefined, 100);
    apply(w, { type: 'SetStockpileFilter', zoneId, filter: { categories: ['wood'] } });
    expect(jobs(w).byKey(`haul:${stone}`)).toBeUndefined();
  });

  it('a gather zone made smaller, and one removed: its marks go with it', () => {
    const w = world('off-gather');
    const tiles = [w.index(10, 10, Z), w.index(12, 10, Z)];
    for (const tile of tiles) w.map.setKind(tile, TileKind.Shrub, w.game.registry.table('materials').index('brightleaf'));
    const zoneId = w.zone('gather', tiles);
    const marked = (): number => tiles.filter((t) => w.map.designationAt(t) === Designation.Gather).length;
    w.until(() => marked() === 2, TICKS_PER_DAY + 20);
    apply(w, { type: 'ResizeZone', zoneId, tiles: tiles.slice(1) });
    w.step(2);
    expect(marked()).toBe(1);
    apply(w, { type: 'RemoveZone', zoneId });
    w.step(2);
    expect(marked()).toBe(0);
    expect(keys(w, 'gather:')).toEqual([]);
  });

  it('a training cancelled in Jobs is not ordered again', () => {
    const w = world('off-training');
    w.build('kennel', w.index(30, 30, Z));
    const dog = w.spawnTame('dog', w.index(20, 20, Z));
    apply(w, { type: 'TrainAnimal', animalId: dog, kind: 'war' });
    w.until(() => jobs(w).byKey(`train_animal:${dog}`) !== undefined, 10);
    apply(w, { type: 'CancelJob', jobId: jobs(w).byKey(`train_animal:${dog}`)?.id });
    w.step(20);
    expect(jobs(w).byKey(`train_animal:${dog}`)).toBeUndefined();
  });
});
