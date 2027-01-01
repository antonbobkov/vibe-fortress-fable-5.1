/** The same picture in every engine: the screens of the game at 1920 x 1080, pixel for pixel against Chromium's. */

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { embarkNow, findEmbarkableRegion, screenOf, textOf } from '../e2e/helpers';
import { call, type Engine, importSave, inAll, NAMES, open, OTHERS, OUT, SAVES, say } from './engines';

/** The canvas's own pixels, as a digest: what the game drew, before the browser lays it on the window. */
const drawn = (page: Page): Promise<string> => page.evaluate(async () => {
  const canvas = document.querySelector('canvas#screen') as HTMLCanvasElement;
  const { data } = (canvas.getContext('2d') as CanvasRenderingContext2D).getImageData(0, 0, canvas.width, canvas.height);
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return `${canvas.width}x${canvas.height} ${Array.from(sum.slice(0, 6), (b) => b.toString(16).padStart(2, '0')).join('')}`;
});

type Shots = Record<string, string>;

async function shoot(page: Page, name: Engine, scene: string, into: Shots): Promise<void> {
  await call(page, 'h.cells();');
  say(page, `${scene}: a frame`);
  await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
  say(page, `${scene}: its pixels`);
  into[scene] = await drawn(page);
  say(page, `${scene}: its picture`);
  mkdirSync(`${OUT}/look/${scene}`, { recursive: true });
  await page.screenshot({ path: `${OUT}/look/${scene}/${name}.png` });
}

/** Take the scenes in every engine and say which differ. */
async function compare(take: (browser: Browser, name: Engine, into: Shots) => Promise<void>): Promise<void> {
  const shots = await inAll(async (browser, name) => {
    const into: Shots = {};
    await take(browser, name, into);
    return into;
  });
  const differ: string[] = [];
  for (const scene of Object.keys(shots.chromium)) {
    const other = OTHERS.filter((name) => shots[name][scene] !== shots.chromium[scene]);
    console.log(`${scene}: ${other.length === 0 ? 'the same pixels' : `OTHER PIXELS in ${other.join(', ')}`} ${NAMES.map((name) => shots[name][scene]).join(' | ')}`);
    if (other.length > 0) differ.push(scene);
  }
  writeFileSync(`${OUT}/look/${Object.keys(shots.chromium)[0]}.json`, JSON.stringify(shots, null, 1));
  expect(differ).toEqual([]);
}

test.describe.configure({ timeout: 600_000 });

for (const display of ['graphics', 'glyphs']) {
  test(`from the menu to a new hall, ${display}`, () => compare(async (browser, name, into) => {
    const { page } = await open(browser, `?display=${display}`);
    await expect.poll(() => screenOf(page)).toBe('main_menu');
    await shoot(page, name, `${display}-menu`, into);
    await page.locator('canvas#screen').click({ position: { x: 4, y: 4 } });
    await page.keyboard.press('n');
    await expect.poll(() => screenOf(page)).toBe('world_gen');
    for (let k = 0; k < 40; k += 1) await page.keyboard.press('Backspace');
    await page.keyboard.type('three engines');
    await page.keyboard.press('Enter');
    await page.keyboard.press('g');
    await expect.poll(() => textOf(page), { timeout: 60_000 }).toContain('Stage: fauna');
    await page.keyboard.press('Enter');
    await expect.poll(() => screenOf(page)).toBe('world_map');
    await findEmbarkableRegion(page);
    await shoot(page, name, `${display}-world`, into);
    await page.keyboard.press('Enter');
    await expect.poll(() => screenOf(page)).toBe('embark');
    await shoot(page, name, `${display}-embark`, into);
    await page.keyboard.press('p');
    await page.keyboard.press('Enter');
    await embarkNow(page);
    await expect.poll(() => screenOf(page), { timeout: 60_000 }).toBe('fortress');
    await shoot(page, name, `${display}-new-hall`, into);
  }));

  for (const [ratio, save] of [[1, '2026-12-27-great-hall-siege'], [1.25, '2026-12-29-siege-year-five'], [2, '2026-12-27-great-hall-siege']] as const) {
    test(`a grown hall, ${display}, ${ratio} px to the px`, () => compare(async (browser, name, into) => {
      const { page } = await open(browser, `?display=${display}`, { deviceScaleFactor: ratio });
      await importSave(page, `${SAVES}${save}.deepholm`);
      await call(page, 'h.setSpeed(0);');
      const scene = (what: string): string => `${display}-${ratio === 1 ? '' : `at${ratio}-`}${what}`;
      await shoot(page, name, scene('hall'), into);
      await page.keyboard.press('Control+ArrowUp');
      await shoot(page, name, scene('hall-near'), into);
      await page.keyboard.press('Control+ArrowDown');
      if (ratio !== 1) return;
      for (const [key, panel] of [['u', 'units'], ['b', 'build'], ['s', 'stocks'], ['o', 'orders'], ['m', 'military'], ['r', 'raids'], ['?', 'help']] as const) {
        await page.keyboard.press(key);
        await shoot(page, name, scene(panel), into);
        await page.keyboard.press('Escape');
        if (await screenOf(page) !== 'fortress') await page.keyboard.press('Escape');
      }
      // To the next midnight, and half a day on.
      await call(page, 'h.step(1200 - h.readers.calendar.tick % 1200);');
      await shoot(page, name, scene('night'), into);
      await call(page, 'h.step(600);');
      await shoot(page, name, scene('noon'), into);
    }));
  }
}
