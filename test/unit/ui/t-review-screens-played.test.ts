/**
 * The screens under keys and clicks by chance, a little of it on every commit (`screens-fuzz.ts` says what must hold; at length:
 * `test/perf/t_review_screens_probe.test.ts`).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { playScreens } from './screens-fuzz';
import { registry } from './ui-fixture';

describe('the screens by chance', () => {
  it.each(['glyphs', 'graphics'] as const)('a hall in %s: nothing throws, nothing breaks a rule of the screens, and looking changes nothing', async (display) => {
    const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-halls.deepholm')));
    const run = await playScreens({ seed: `unit/${display}`, registry, steps: 220, display, blob });
    expect(run.faults).toEqual([]);
    expect(run.counts['compared']).toBeGreaterThan(0);
  }, 90_000);
});
