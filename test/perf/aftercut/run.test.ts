/** NOT FOR MASTER: runs run.sh as a case of measure.yml. */
import { execFileSync } from 'node:child_process';
import { it } from 'vitest';
it('runs', () => { execFileSync('bash', ['test/perf/aftercut/run.sh'], { stdio: 'inherit' }); }, 18_000_000);
