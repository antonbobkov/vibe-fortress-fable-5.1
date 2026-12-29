/** `08-animals-and-domestication.md` § Pets: a cat that is to be slaughtered is not given to a dwarf first, who would grieve for it. */
import { expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TestWorld } from '../../scenarios/test-world';

it('a cat marked for slaughter adopts nobody, and one that is let off does', () => {
  const w = new TestWorld({ seed: 'marked-cat', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  w.spawnDwarf({ at: w.index(10, 10, Z) });
  const cats = Array.from({ length: 12 }, (_, k) => w.spawnTame('cat', w.index(20 + k, 20, Z)));
  const system = w.game.world.scheduler.byId('08') as unknown as { seasonDue: boolean };
  const seasons = (): void => { for (let k = 0; k < 8; k += 1) { system.seasonDue = true; w.step(2); } };
  for (const animalId of cats) expect(w.game.world.applyCommand({ type: 'MarkSlaughter', animalId } as never).ok).toBe(true);
  seasons();
  expect(w.events('PetAdopted')).toEqual([]);
  expect(cats.filter((id) => ent.get(id, C.Tame)?.petOf !== 0)).toEqual([]);
  for (const animalId of cats) w.game.world.applyCommand({ type: 'UnmarkSlaughter', animalId } as never);
  seasons();
  expect(w.events('PetAdopted').length).toBeGreaterThan(0);
});
