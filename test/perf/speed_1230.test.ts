/** NOT FOR MASTER: `speed/run.sh` as a case of measure.yml. */
import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
it('runs', () => { expect(spawnSync('bash', ['test/perf/speed/run.sh'], { stdio: 'inherit' }).status).toBe(0); }, 18_000_000);
