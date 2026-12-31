/** NOT FOR MASTER: a script of `dither/` as a case of measure.yml. */
import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
it('runs', () => { expect(spawnSync('bash', [process.env['SCRIPT'] ?? 'test/perf/dither/run.sh'], { stdio: 'inherit' }).status).toBe(0); }, 18_000_000);
