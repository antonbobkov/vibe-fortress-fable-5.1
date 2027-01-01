import { afterAll, beforeAll } from 'vitest';
import { graphicsKit } from '@app/graphics-slot';
import { contentRegistry } from '@content/loader';
import { World } from '@core/world';
import { SPRITES } from '@render/sprites/registry';
import { Surface } from '@ui/surface';

// Runs before each test file that shares its process (docs/process/testing-strategy.md § Shared processes). A file that
// leaves something changed fails itself, whichever file comes after it: what runs in one process, and in what order, is
// another every time. Vitest puts back spies and mocks after each file by itself.

/** What the files of one process have in common and none may leave otherwise than it was. */
function shared(): Map<string, unknown> {
  const now = new Map<string, unknown>([
    ['the content registry', contentRegistry()],
    ['the graphics kit', graphicsKit()],
    ['the number of sprites', SPRITES.size],
    ['the working folder', process.cwd()],
  ]);
  for (const key of Object.getOwnPropertyNames(globalThis)) now.set(`globalThis.${key}`, Object.getOwnPropertyDescriptor(globalThis, key)?.value);
  for (const key of Object.keys(process.env)) now.set(`process.env.${key}`, process.env[key]);
  for (const [name, proto] of [['World', World.prototype], ['Surface', Surface.prototype], ['Math', Math], ['Date', Date], ['performance', performance]] as const) {
    for (const key of Object.getOwnPropertyNames(proto)) now.set(`${name}.${key}`, Object.getOwnPropertyDescriptor(proto, key)?.value);
  }
  return now;
}

/** Names a library adds for itself the first time it is used. */
const ADDED_ONCE = /^globalThis\.(?:__vitest|__VITEST|fetch$|__coverage)/;

let before: Map<string, unknown>;
beforeAll(() => {
  before = shared();
});
afterAll(() => {
  const after = shared();
  const left = [...new Set([...before.keys(), ...after.keys()])].filter((key) => !ADDED_ONCE.test(key) && !Object.is(before.get(key), after.get(key)));
  if (left.length > 0) {
    throw new Error(`this file leaves changed what other files in its process use: ${left.join(', ')}. Put it back in an afterEach, or name the file in ALONE of test/projects.ts.`);
  }
});
