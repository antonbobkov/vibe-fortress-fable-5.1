/** Long work in slices (`01-architecture/architecture-overview.md` § The parts of the page). */

import { expect, it } from 'vitest';
import { contentAhead, contentRegistry, loadContent, resetContentRegistry } from '@content/loader';
import { inSlices } from '@app/slices';

it('rests between slices, and answers what the work returns', async () => {
  let rests = 0;
  const work = function* (): Generator<void, string> { for (let k = 0; k < 5; k += 1) yield; return 'done'; };
  expect(await inSlices(work(), { sliceMs: () => 0, rest: () => { rests += 1; return Promise.resolve(); } })).toBe('done');
  expect(rests).toBe(5);
  await expect(inSlices((function* () { yield; throw new Error('no'); })(), { sliceMs: () => 0, rest: () => Promise.resolve() })).rejects.toThrow('no');
});

it('the content loaded ahead in steps is the content', () => {
  resetContentRegistry();
  let steps = 0;
  for (const _step of contentAhead()) steps += 1;
  expect(steps).toBeGreaterThan(3);
  expect(contentRegistry().contentHash).toBe(loadContent().contentHash);
});
