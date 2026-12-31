/** NOT FOR MASTER: a script of `speed/` as a case of measure.yml. */
import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
it('runs', () => { expect(spawnSync('bash', [`test/perf/speed/${process.env.SCRIPT ?? 'run.sh'}`], { stdio: 'inherit' }).status).toBe(0); }, 18_000_000);
