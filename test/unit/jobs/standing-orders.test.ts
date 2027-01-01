/**
 * 11 § Standing orders: the switches of the Orders panel do what they say. "Butcher" and "Haul Refuse" were read by
 * nobody: off or on, the butcher cut up every body and the haulers carried every bone.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items';
import { HAUL_TURN_TICKS } from '@systems/items/constants';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';
import { expectSameWorld } from '../../same-world';

const apply = (w: TestWorld, cmd: Record<string, unknown>): { ok: boolean } => w.game.world.applyCommand(cmd as unknown as Command) as { ok: boolean };
const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

const kill = (w: TestWorld, id: EntityId): boolean => killCreature((w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17')), id, 'killed', 0);

describe('the standing orders', () => {
  it('Butcher: off, a body is left; on again, it is cut up', () => {
    const w = world('standing-butcher');
    const jobs = w.readers.of<JobsReader>('11');
    w.build('butcher', w.index(12, 12, Z), 'oak');
    const goat = w.spawnTame('goat', w.index(20, 12, Z));
    kill(w, goat);
    w.until(() => jobs.list().some((j) => j.key.startsWith('butcher:')), 200);
    expect(apply(w, { type: 'SetStandingOrder', name: 'autoButcher', on: false }).ok).toBe(true);
    expect(jobs.list().filter((j) => j.key.startsWith('butcher:'))).toEqual([]);
    w.spawnDwarf({ at: w.index(14, 14, Z), skills: { butchery: 10 } });
    w.step(1000);
    expect(w.events('ButcheryDone')).toEqual([]);
    apply(w, { type: 'SetStandingOrder', name: 'autoButcher', on: true });
    w.until(() => w.events('ButcheryDone').length > 0, 3000);
  });

  it('Haul Refuse: off, a skull stays where it lies and a stone goes; on again, the skull goes too', () => {
    const w = world('standing-refuse');
    const items = w.readers.of<ItemsReader>('13');
    const jobs = w.readers.of<JobsReader>('11');
    const pile = w.zone('stockpile', [w.index(20, 10, Z), w.index(21, 10, Z), w.index(20, 11, Z), w.index(21, 11, Z)]);
    apply(w, { type: 'SetStockpileFilter', zoneId: pile, filter: { categories: ['refuse', 'stone'], allowRot: true } });
    const bones = w.spawnItem('skeleton', 'bone', w.index(10, 10, Z));
    const stone = w.spawnItem('raw_stone', 'granite', w.index(11, 10, Z));
    w.until(() => jobs.byKey(`haul:${bones}`) !== undefined, 100);
    expect(apply(w, { type: 'SetStandingOrder', name: 'autoHaulRefuse', on: false }).ok).toBe(true);
    expect(jobs.byKey(`haul:${bones}`)).toBeUndefined();
    w.spawnDwarf({ at: w.index(12, 12, Z) });
    w.step(1500);
    expect(items.stockpileAt(items.tileOf(stone))).toBe(pile);
    expect(items.tileOf(bones)).toBe(w.index(10, 10, Z));
    expect(items.haulState(bones)).toBe('none');
    apply(w, { type: 'SetStandingOrder', name: 'autoHaulRefuse', on: true });
    w.until(() => items.stockpileAt(items.tileOf(bones)) === pile, 1500);
  });

  it('Haul Refuse, off: a turn at a full stockpile does not go to refuse', () => {
    const w = world('standing-turns');
    const jobs = w.readers.of<JobsReader>('11');
    apply(w, { type: 'SetStandingOrder', name: 'autoHaulRefuse', on: false });
    const pile = w.zone('stockpile', [w.index(20, 10, Z)]);
    apply(w, { type: 'SetStockpileFilter', zoneId: pile, filter: { categories: ['refuse', 'stone'], allowRot: true } });
    const stone = w.spawnItem('raw_stone', 'granite', w.index(11, 10, Z));
    const bones = w.spawnItem('skeleton', 'bone', w.index(10, 10, Z));
    // Nobody hauls: the stone's haul waits past its turn.
    for (let left = 3 * HAUL_TURN_TICKS; left > 0; left -= 13) {
      w.step(13);
      expect(jobs.byKey(`haul:${bones}`)).toBeUndefined();
    }
    expect(jobs.byKey(`haul:${stone}`)).toBeDefined();
  });

  it('off, a job its dwarf gives back is not kept for another', () => {
    const w = world('standing-given-back');
    const jobs = w.readers.of<JobsReader>('11');
    w.build('butcher', w.index(12, 12, Z), 'oak');
    const pile = w.zone('stockpile', [w.index(50, 10, Z)]);
    apply(w, { type: 'SetStockpileFilter', zoneId: pile, filter: { categories: ['refuse'], allowRot: true } });
    const goat = w.spawnTame('goat', w.index(40, 12, Z));
    kill(w, goat);
    const butcher = w.spawnDwarf({ at: w.index(12, 20, Z), skills: { butchery: 10 } });
    w.until(() => jobs.list().some((j) => j.key.startsWith('butcher:') && j.workerId === butcher), 1000);
    apply(w, { type: 'SetStandingOrder', name: 'autoButcher', on: false });
    apply(w, { type: 'SetStandingOrder', name: 'autoHaulRefuse', on: false });
    expect(jobs.list().some((j) => j.key.startsWith('butcher:'))).toBe(true);
    kill(w, butcher);
    w.step(110);
    expect(jobs.list().filter((j) => j.key.startsWith('butcher:'))).toEqual([]);
  });

  it('off, refuse on a stockpile that does not take it is the same after a load', () => {
    const w = world('standing-load');
    const pile = w.zone('stockpile', [w.index(20, 10, Z), w.index(21, 10, Z)]);
    apply(w, { type: 'SetStockpileFilter', zoneId: pile, filter: 'food' });
    apply(w, { type: 'SetStandingOrder', name: 'autoHaulRefuse', on: false });
    // With a good that has no home, the hourly look at the stockpiles begins to keep its notes.
    w.spawnItem('raw_stone', 'granite', w.index(30, 10, Z));
    w.step(210);
    const bones = w.spawnItem('skeleton', 'bone', w.index(20, 10, Z));
    w.step(60);
    const loaded = roundTrip(w.game).game;
    for (let k = 0; k < 220; k += 1) {
      w.step(1);
      loaded.step(1);
      expectSameWorld(loaded, w.game, `tick ${k}`);
    }
    expect(w.readers.of<ItemsReader>('13').tileOf(bones)).toBe(w.index(20, 10, Z));
  });
});
