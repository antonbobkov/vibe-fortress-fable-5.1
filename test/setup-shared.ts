import '@app/headless';
import '@app/graphics-kit';
import { afterAll, beforeAll } from 'vitest';
import { watchLeftovers } from './leftovers';
import { leftChanged, sharedState } from './shared-state';

// Runs before each test file that shares its process (docs/process/testing-strategy.md § Shared processes). A file that
// leaves something changed fails itself, whichever file comes after it: what runs in one process, and in what order, is
// another every time. Vitest puts back spies and mocks after each file by itself.
//
// The game and its graphics are loaded first, in the game's own order: some modules import one another in a circle, and
// read a constant of the other while they load, so a process whose first file began at one of them would hold another
// game than the player's. It also leaves no file to lean on what another happened to load.

// Before the file itself is read: what it starts as it loads is its own too.
const endLeftovers = watchLeftovers();
let before: Map<string, unknown>;
beforeAll(() => {
  before = sharedState();
});
afterAll(() => {
  const left = leftChanged(before, sharedState());
  endLeftovers();
  if (left.length > 0) {
    throw new Error(`this file leaves changed what other files in its process use: ${left.join(', ')}. Put it back in an afterEach, or name the file in ALONE of test/projects.ts.`);
  }
});
