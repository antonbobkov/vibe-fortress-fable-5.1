import { graphicsKit } from '@app/graphics-slot';
import { contentRegistry } from '@content/loader';
import { World } from '@core/world';
import { SPRITES } from '@render/sprites/registry';
import { Surface } from '@ui/surface';

/** What the files of one process have in common and none may leave otherwise than it was. */
export function sharedState(): Map<string, unknown> {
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

/** What a file has left otherwise than it found it. */
export function leftChanged(before: ReadonlyMap<string, unknown>, after: ReadonlyMap<string, unknown>): string[] {
  return [...new Set([...before.keys(), ...after.keys()])].filter((key) => !ADDED_ONCE.test(key) && !Object.is(before.get(key), after.get(key)));
}
