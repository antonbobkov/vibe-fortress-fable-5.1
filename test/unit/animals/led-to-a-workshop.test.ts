/**
 * 08 § Products: the workshop an animal is led to for milking, shearing, slaughter and training. The job was made for
 * the first workshop of its type and kept its place for good: with that one walled off, or taken down and built
 * elsewhere, the animal was never milked, killed or trained again, though a good workshop stood.
 */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

const at = (w: TestWorld, x: number, y: number): number => w.index(x, y, 32);

const CASES = [
  { type: 'farmers_workshop', species: 'cow', key: 'milk' },
  { type: 'butcher', species: 'cow', key: 'slaughter' },
  { type: 'kennel', species: 'dog', key: 'train_animal' },
] as const;

function hall(type: string, species: string): { w: TestWorld; shop: EntityId; animal: EntityId } {
  const w = new TestWorld({ seed: 'led-to', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 4 * TICKS_PER_DAY - 2 });
  const shop = w.build(type, at(w, 15, 15));
  const animal = w.spawnTame(species, at(w, 30, 30), { sex: 0 });
  if (type === 'butcher') expect(w.game.world.applyCommand({ type: 'MarkSlaughter', animalId: animal }).ok).toBe(true);
  if (type === 'kennel') expect(w.game.world.applyCommand({ type: 'TrainAnimal', animalId: animal, kind: 'war' }).ok).toBe(true);
  return { w, shop, animal };
}

/** The work is over: the product taken, the animal killed or trained. */
const served = (w: TestWorld, type: string, animal: EntityId): boolean =>
  type === 'farmers_workshop' ? w.animals.ready.size === 0 : type === 'butcher' ? !w.game.world.entities.alive(animal) : w.events('AnimalTrained').length > 0;

describe('the workshop an animal is led to', () => {
  for (const { type, species, key } of CASES) {
    it(`${type}: one it cannot walk to is passed over for one it can`, () => {
      const { w, animal } = hall(type, species);
      for (let x = 12; x <= 18; x += 1) for (const y of [12, 18]) w.carve(at(w, x, y), TileKind.Wall);
      for (let y = 12; y <= 18; y += 1) for (const x of [12, 18]) w.carve(at(w, x, y), TileKind.Wall);
      w.build(type, at(w, 40, 40));
      w.step(4);
      expect(w.readers.of<JobsReader>('11').byKey(`${key}:${animal}`)?.data['anchorTile']).toBe(at(w, 41, 41));
    });

    it(`${type}: its job follows a workshop that is built elsewhere`, () => {
      const { w, shop, animal } = hall(type, species);
      w.step(4);
      const jobs = (): JobsReader => w.readers.of<JobsReader>('11');
      expect(jobs().byKey(`${key}:${animal}`)?.data['anchorTile']).toBe(at(w, 16, 16));
      (w.game.world.scheduler.byId('14') as unknown as { buildings: { remove(id: EntityId): void } }).buildings.remove(shop);
      for (let x = 13; x <= 17; x += 1) for (let y = 13; y <= 17; y += 1) w.carve(at(w, x, y), TileKind.Wall);
      w.build(type, at(w, 40, 40));
      w.spawnDwarf({ at: at(w, 38, 38) });
      w.step(4);
      expect(jobs().byKey(`${key}:${animal}`)?.data['anchorTile']).toBe(at(w, 41, 41));
      w.until(() => served(w, type, animal), 12 * TICKS_PER_DAY);
    });
  }

  it('one workshop alone: the job is made once and kept', () => {
    const { w, animal } = hall('butcher', 'cow');
    w.step(4);
    const id = w.readers.of<JobsReader>('11').byKey(`slaughter:${animal}`)!.id;
    for (let x = 12; x <= 18; x += 1) for (const y of [12, 18]) w.carve(at(w, x, y), TileKind.Wall);
    for (let y = 12; y <= 18; y += 1) for (const x of [12, 18]) w.carve(at(w, x, y), TileKind.Wall);
    w.step(200);
    expect(w.readers.of<JobsReader>('11').byKey(`slaughter:${animal}`)!.id).toBe(id);
  });
});
