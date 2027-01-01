/** A long scenario in a file of its own (`OWN_FILE_SCENARIOS` in `perf-tier.ts`), so that it does not hold up the rest of Milestone 7. */

import { describe, it } from 'vitest';
import scenario from './td_schedule.scenario';
import { runScenario } from './runner';

describe('Milestone 7 scenarios', () => {
  it(`${scenario.id} (M${scenario.milestone})`, () => {
    runScenario(scenario);
  }, scenario.timeoutMs);
});
