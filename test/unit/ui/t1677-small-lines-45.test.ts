/** T-1677: the small lines of play-test 45. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { AnimalsReader } from '@systems/animals';
import type { ForagingReader } from '@systems/foraging';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { AnnouncementLog, foodLasts } from '@ui/announcements';
import { inputStep } from '@ui/input-step';
import { stackName } from '@ui/messages';
import { AnimalsPanel } from '@ui/panels/animals';
import { stolenOf } from '@ui/raid-lines';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from './ui-fixture';

const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
const env = (w: TestWorld) => ({ readers: w.readers, registry: w.game.registry, strings });

describe('T-1677 the small lines', () => {
  it('counts the days the food feeds the hall before it rots', () => {
    const w = world('t1677-surplus');
    w.spawnDwarf({ at: w.index(20, 20, Z) });
    w.spawnItem('raw_meat', 'boar_meat', w.index(10, 10, Z), 10);
    w.step(1);
    // Ten meat are 40 days' eating for one dwarf, and rot long before.
    const rots = (w.readers.of<ItemsReader>('13').rotOutlook(w.readers.of<ItemsReader>('13').at(w.index(10, 10, Z))[0] as EntityId)?.toRot ?? 0) / TICKS_PER_DAY;
    expect(rots).toBeLessThan(40);
    expect(foodLasts(w.readers)).toBeCloseTo(rots, 3);
  });

  it('keeps a rotten dish\'s name, in the hall and in a thief\'s bag', () => {
    const w = world('t1677-dish');
    const id = w.spawnItem('lavish_meal', 'honey', w.index(10, 10, Z), 4);
    const fresh = stackName(env(w), id);
    expect(fresh).toMatch(/^4 honey /);
    (w.items as unknown as { setRot(id: EntityId, stage: number, type: number): void }).setRot(id, 2, registry.table('items').index('rotten'));
    expect(stackName(env(w), id)).toBe(fresh.replace('4 ', '4 rotten '));
    const raw = w.spawnItem('rotten', 'salt', w.index(12, 10, Z), 5);
    expect(stackName(env(w), raw)).toBe('5 rotten salt');
    expect(stolenOf(strings, registry, { itemType: 'rotten', material: 'honey', count: 4, dish: 'rotten honey feast' })).toMatchObject({ plural: 'rotten honey feast', n: 4 });
  });

  it('says once why a hive stands empty, ten days on', () => {
    const w = world('t1677-hive');
    const hive = w.build('beehive', w.index(20, 20, Z), 'oak', 0, w.spawnItem('beehive', 'oak', w.index(20, 20, Z)));
    w.step(2);
    expect(w.readers.of<AnimalsReader>('08').hives()).toEqual([hive]);
    const log = new AnnouncementLog(strings, registry);
    const told: string[] = [];
    const said = Array.from({ length: 14 }, (_, d) => log.hiveAlerts(w.readers, told, d * TICKS_PER_DAY).map((a) => a.line.text)).flat();
    expect(said).toHaveLength(1);
    expect(said[0]).toMatch(/^Beehive #1 has stood 10 days without a comb: 0 flowers within 6 tiles, and bees need 3\. Move it to a meadow\.$/);
  });

  it('sends for a glass block to the kiln alone', () => {
    const w = world('t1677-glass');
    expect(inputStep(env(w), { parts: ['stone_block'], material: 'glass' })?.text).toMatch(/^made at a kiln/);
  });

  it('leaves the candle a lantern waits for out of the stands', () => {
    const w = world('t1677-candles');
    w.spawnDwarf({ at: w.index(20, 20, Z) });
    const kiln = w.build('kiln', w.index(30, 20, Z), 'granite');
    w.build('candle_stand', w.index(24, 20, Z), 'granite');
    w.step(2);
    const lantern = (remaining: number) => w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: kiln, order: { recipeId: 'make_lantern', mode: 'once', count: remaining } });
    expect(lantern(1)).toEqual({ ok: true });
    const only = w.spawnItem('candle', 'tallow', w.index(22, 22, Z), 1);
    w.step(600);
    expect(w.game.world.entities.get(only, C.Item)?.flags).toBe(0);
    const more = w.spawnItem('candle', 'tallow', w.index(22, 24, Z), 1);
    w.step(600);
    const held = (id: EntityId): boolean => (w.game.world.entities.get(id, C.Item)?.flags ?? 0) !== 0;
    expect([only, more].filter(held)).toHaveLength(1);
  });

  it('makes no hunt while the hall has nothing to shoot with, and takes back those that waited', () => {
    const w = world('t1677-hunt');
    w.spawnDwarf({ at: w.index(20, 20, Z) });
    const deer = w.spawnCreature('deer', w.index(40, 40, Z), 'wild');
    const hunt = () => w.readers.of<JobsReader>('11').byKey(`hunt:${deer}`);
    w.step(20);
    expect([w.readers.of<ForagingReader>('09').armed(), hunt()]).toEqual([false, undefined]);
    const bow = w.spawnItem('crossbow', 'oak', w.index(22, 22, Z));
    w.setLabor(w.game.world.entities.with(C.Labors)[0] as EntityId, 'hunting', false);
    w.step(20);
    expect(hunt()).toBeDefined();
    w.items.destroy(bow, 'burned');
    w.step(20);
    expect(hunt()).toBeUndefined();
  });

  it('begins the name of an animal with none empty', () => {
    const w = world('t1677-name');
    const cat = w.spawnTame('cat', w.index(20, 20, Z));
    w.step(1);
    const panel = new AnimalsPanel();
    const ctx = { ...env(w), registry } as never;
    panel.startName(ctx);
    expect(panel.selected(ctx)).toBe(cat);
    expect(panel.name.value).toBe('');
    w.game.world.applyCommand({ type: 'NameAnimal', animalId: cat, name: 'Soot' });
    panel.startName(ctx);
    expect(panel.name.value).toBe('Soot');
  });
});
