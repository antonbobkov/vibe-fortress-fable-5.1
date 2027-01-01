import { expect, it, vi } from 'vitest';
import { watchLeftovers } from '../../leftovers';

const rest = (ms: number): Promise<void> => new Promise((done) => { setTimeout(done, ms); });

it('what a file leaves running ends with it, and the page is as new (docs/process/testing-strategy.md § Shared processes)', async () => {
  const keys = vi.fn();
  const beats = vi.fn();
  const had = [globalThis.setTimeout, globalThis.setInterval, globalThis.requestAnimationFrame, globalThis.addEventListener, document.addEventListener];
  const end = watchLeftovers();
  window.addEventListener('keydown', keys);
  document.addEventListener('keydown', keys, true);
  setInterval(beats, 1);
  setTimeout(beats, 5);
  const frame = (): void => { beats(); requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  document.body.append(document.createElement('canvas'));
  document.body.className = 'graphics';
  document.title = 'Another';
  localStorage.setItem('key', 'value');
  document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
  expect(keys).toHaveBeenCalledTimes(2);

  end();
  keys.mockClear();
  beats.mockClear();
  document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
  await rest(60);
  expect(keys).not.toHaveBeenCalled();
  expect(beats).not.toHaveBeenCalled();
  expect(document.documentElement.outerHTML).toBe('<html><head></head><body></body></html>');
  expect(document.title).toBe('');
  expect(localStorage.length).toBe(0);
  expect([globalThis.setTimeout, globalThis.setInterval, globalThis.requestAnimationFrame, globalThis.addEventListener, document.addEventListener]).toEqual(had);
});
