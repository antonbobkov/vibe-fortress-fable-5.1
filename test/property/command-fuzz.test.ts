import { describe, it } from 'vitest';
import { sweepCommands } from './command-fuzz-sweep';

describe('T-176 command fuzz, part 1 of 3', () => {
  it('sweeps every field and 40 random trials per command, then saves accepted states', () => {
    sweepCommands(0);
  }, 600_000);
});
