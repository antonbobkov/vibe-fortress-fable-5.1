/** The longest scenario of `npm test`, in a file of its own (`OWN_FILE_SCENARIOS` in `perf-tier.ts`), so that it does not hold up the rest of Milestone 8. */

import { describe, it } from 'vitest';
import scenario from './defence_year.scenario';
import { runScenario } from './runner';

describe('Milestone 8 scenarios', () => {
  it(`${scenario.id} (M${scenario.milestone})`, () => {
    runScenario(scenario);
  }, scenario.timeoutMs);
});
