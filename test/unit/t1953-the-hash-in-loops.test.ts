/** T-1953: `StateHasher` takes strings and the map's kinds of array in loops of their own; each mixes what `number` mixes, one by one. */
import { expect, it } from 'vitest';
import { StateHasher } from '@core/serialize';

const words = Array.from({ length: 700 }, (_, i) => Math.imul(i + 1, 0x9e3779b1));

it.each([
  ['bytes', Uint8Array.from(words)],
  ['16-bit words', Uint16Array.from(words)],
  ['signed bytes', Int8Array.from(words)],
  ['32-bit words, which have no loop of their own', Int32Array.from(words)],
])('%s', (_, values) => {
  const one = new StateHasher().number(-7).number(values.length);
  for (const v of values) one.number(v);
  expect(new StateHasher().number(-7).array(values).number(5).digest()).toBe(one.number(5).digest());
});

it('a string', () => {
  const text = String.fromCharCode(...Uint16Array.from(words));
  const one = new StateHasher().number(text.length);
  for (let i = 0; i < text.length; i += 1) one.number(text.charCodeAt(i));
  expect(new StateHasher().string(text).number(5).digest()).toBe(one.number(5).digest());
});
