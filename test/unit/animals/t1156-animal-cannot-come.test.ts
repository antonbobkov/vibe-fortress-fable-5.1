/**
 * T-1156: in `three-years-p4-5` at shift 150 (master `e17ffb14`, traced in measure runs 49075613707 and
 * 49077063886) the scripted player ordered a mountainhome caravan's caged dog trained: `tameList` listed it
 * and `TrainAnimal` took it. The dog had no tile, so the `train_animal` job, its work done, waited at the
 * kennel for it: three trainers in turn stood there until a need turned critical, one for two days with every
 * want past its mark. 08 § Training and taming: only the fortress's own animal, out of a cage, is trained,
 * and a finished job whose animal does not come is given back after `ANIMAL_WAIT_TICKS`, blocked
 * `animal_away` until the animal can walk to the workshop.
 */
import { describe, expect, it } from 'vitest';
import { buildFlatTestMap, FLAT_TEST_SURFACE_Z as Z, HeadlessGame, FLAT_TEST_SPEC, FLAT_TEST_LAYERS } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { ANIMAL_WAIT_TICKS, KENNEL_WORKSHOP, TRAIN_TICKS, trainKey, type AnimalsReader } from '@systems/animals';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();

/** A wall across x = 18 with a door at (18, 10); a kennel and a skilled trainer west of it, a dog east of it. */
function kennel(seed: string) {
  const w = new TestWorld({ seed, registry, map: buildFlatTestMap(registry, 32, 32), embark: 'none', surfaceWildlife: 'none',
    systems: HeadlessGame.standardSystems(FLAT_TEST_SPEC, FLAT_TEST_LAYERS).filter((system) => system.id !== '21') });
  const granite = registry.table('materials').index('granite');
  for (let y = 0; y < w.map.h; y += 1) if (y !== 10) w.game.world.services.terrain.setKind(w.index(18, y, Z), TileKind.Wall, granite);
  const door = w.build('door', w.index(18, 10, Z), 'oak');
  w.build(KENNEL_WORKSHOP, w.index(9, 9, Z), 'oak');
  const trainer = w.spawnDwarf({ at: w.index(10, 13, Z), skills: { animal_training: 20 } });
  for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(trainer, need, 0);
  const dog = w.spawnTame('dog', w.index(24, 10, Z));
  w.step(2);
  return { w, door, trainer, dog };
}

const jobs = (w: TestWorld) => w.readers.of<JobsReader>('11');
const blockedAway = (w: TestWorld, dog: EntityId): boolean =>
  w.events('JobBlocked').some((e) => e['jobType'] !== undefined && e['reason'] === 'animal_away' && e['target'] === dog);

describe('T-1156: a training job whose animal cannot come', () => {
  it('is given back once its work is done and the animal has not come within ANIMAL_WAIT_TICKS', () => {
    const { w, door, trainer, dog } = kennel('t1156-no-pets');
    // The door lets dwarves through and keeps the dog out: the labels join the two sides.
    expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'no_pets' }).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'TrainAnimal', animalId: dog, kind: 'war' }).ok).toBe(true);
    const started = w.until(() => w.events('JobStarted').some((e) => e['workerId'] === trainer && e['target'] === dog), 400);
    expect(started).toBeGreaterThanOrEqual(0);
    // The work, then the wait: the job goes back to the board, and the trainer with it.
    expect(w.until(() => blockedAway(w, dog), TRAIN_TICKS + ANIMAL_WAIT_TICKS + 50)).toBeGreaterThanOrEqual(0);
    const job = jobs(w).byKey(trainKey(dog));
    expect(job?.workerId ?? 0).toBe(0);
    expect(w.game.world.entities.get(trainer, C.Worker)?.jobId ?? 0).toBe(0);
    expect(w.events('AnimalTrained')).toEqual([]);
  });

  it('stays blocked while the animal is shut away, and the animal is trained once it can come', () => {
    const { w, door, dog } = kennel('t1156-locked');
    expect(w.game.world.applyCommand({ type: 'TrainAnimal', animalId: dog, kind: 'war' }).ok).toBe(true);
    w.step(5);
    // Locked once the trainer is on its way: the dog never reaches the kennel.
    expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' }).ok).toBe(true);
    expect(w.until(() => blockedAway(w, dog), TRAIN_TICKS + ANIMAL_WAIT_TICKS + 200)).toBeGreaterThanOrEqual(0);
    const blocks = w.events('JobBlocked').length;
    w.step(600);
    expect(jobs(w).byKey(trainKey(dog))?.state, 'no worker is sent while the dog cannot come').toBe('blocked');
    expect(w.events('JobUnblocked').some((e) => e['target'] === dog)).toBe(false);
    expect(w.events('JobBlocked').length).toBe(blocks);
    expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'open' }).ok).toBe(true);
    expect(w.until(() => w.events('AnimalTrained').some((e) => e['id'] === dog), 1200)).toBeGreaterThanOrEqual(0);
  });

  it("a caravan's caged animal is not the fortress's to list or train, and one sold since its order is dropped", () => {
    const { w, dog } = kennel('t1156-merchant');
    const e = w.game.world.entities;
    const animals = w.readers.of<AnimalsReader>('08');
    expect(w.game.world.applyCommand({ type: 'TrainAnimal', animalId: dog, kind: 'war' }).ok).toBe(true);
    w.step(5);
    expect(jobs(w).byKey(trainKey(dog))).toBeDefined();
    // Sold to a caravan: a merchant's animal now.
    e.add(dog, C.Creature, { ...e.get(dog, C.Creature)!, faction: 'trader:mountainhome' });
    w.step(5);
    expect(jobs(w).byKey(trainKey(dog))).toBeUndefined();
    expect(w.events('JobCancelled').some((ev) => ev['target'] === dog && ev['reason'] === 'target_gone')).toBe(true);
    expect(animals.tameList()).not.toContain(dog);
    expect(w.game.world.applyCommand({ type: 'TrainAnimal', animalId: dog, kind: 'war' })).toEqual({ ok: false, reason: 'not_tame' });
    // Bought back, but still in its cage.
    e.add(dog, C.Creature, { ...e.get(dog, C.Creature)!, faction: 'fortress', cagedIn: 99999 });
    expect(animals.tameList()).toContain(dog);
    expect(w.game.world.applyCommand({ type: 'TrainAnimal', animalId: dog, kind: 'war' })).toEqual({ ok: false, reason: 'not_tame' });
  });
});
