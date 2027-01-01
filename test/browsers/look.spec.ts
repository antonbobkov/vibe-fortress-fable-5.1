/** The same picture in every engine: the screens of the game at 1920 x 1080, held against Chromium's pixel by pixel. */

import { mkdirSync } from 'node:fs';
import { type Browser, expect, type Page, test } from '@playwright/test';
import { embarkNow, findEmbarkableRegion, screenOf, textOf } from '../e2e/helpers';
import { call, type Engine, ENGINES, importSave, inAll, open, OTHERS, OUT, SAVES, say, SITE } from './engines';

/** The canvas's own pixels: what the game drew, before the browser lays it on the window. */
const drawn = (page: Page): Promise<string> => page.evaluate(() => (document.querySelector('canvas#screen') as HTMLCanvasElement).toDataURL());

/** A shade is blended to the nearest of 256 by each engine's own rounding; this much apart, of 255, no eye tells. */
const SHADE = 16;

type Shots = Record<string, string>;

async function shoot(page: Page, name: Engine, scene: string, into: Shots): Promise<void> {
  await call(page, 'h.cells();');
  await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
  into[scene] = await drawn(page);
  say(page, scene);
  mkdirSync(`${OUT}/look/${scene}`, { recursive: true });
  await page.screenshot({ path: `${OUT}/look/${scene}/${name}.png` });
}

/** How many pixels of two pictures differ, and by how much at most; null: they are not of one size. */
const apart = (page: Page, one: string, other: string): Promise<{ count: number; most: number } | null> => page.evaluate(async (urls) => {
  const [a, b] = await Promise.all(urls.map(async (url) => {
    const image = await createImageBitmap(await (await fetch(url)).blob());
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d') as OffscreenCanvasRenderingContext2D;
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, image.width, image.height);
  })) as [ImageData, ImageData];
  if (a.width !== b.width || a.height !== b.height) return null;
  let [count, most] = [0, 0];
  for (let k = 0; k < a.data.length; k += 4) {
    const by = Math.max(...[0, 1, 2].map((c) => Math.abs((a.data[k + c] as number) - (b.data[k + c] as number))));
    if (by > 0) count += 1;
    most = Math.max(most, by);
  }
  return { count, most };
}, [one, other]);

/** Take the scenes in every engine and say which differ: glyphs by no pixel, graphics by no more than a shade. */
async function compare(shade: number, take: (browser: Browser, name: Engine, into: Shots) => Promise<void>): Promise<void> {
  const shots = await inAll(async (browser, name) => {
    const into: Shots = {};
    await take(browser, name, into);
    return into;
  });
  const browser = await ENGINES.chromium.launch();
  const page = await browser.newPage();
  await page.goto(SITE);
  const differ: string[] = [];
  for (const [scene, own] of Object.entries(shots.chromium)) {
    for (const name of OTHERS) {
      const by = await apart(page, own, shots[name][scene] as string);
      console.log(`${scene}, ${name}: ${by === null ? 'ANOTHER SIZE' : by.count === 0 ? 'the same pixels' : `${by.count} pixels differ, by ${by.most} of 255 at most`}`);
      if (by === null || by.most > shade) differ.push(`${scene}, ${name}`);
    }
  }
  await browser.close();
  expect(differ).toEqual([]);
}

test.describe.configure({ timeout: 600_000 });

for (const display of ['graphics', 'glyphs']) {
  test(`from the menu to a new hall, ${display}`, () => compare(display === 'graphics' ? SHADE : 0, async (browser, name, into) => {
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
    test(`a grown hall, ${display}, ${ratio} px to the px`, () => compare(display === 'graphics' ? SHADE : 0, async (browser, name, into) => {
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
      // To the next midnight, and half a day on. A new warning's card leaves by the player's clock, not the hall's
      // (GUI_FEED_SECONDS, 8): a picture is taken when all have left.
      const cardsGone = (): Promise<void> => page.waitForTimeout(9000);
      await call(page, 'h.step(1200 - h.readers.calendar.tick % 1200);');
      await cardsGone();
      await shoot(page, name, scene('night'), into);
      await call(page, 'h.step(600);');
      await cardsGone();
      await shoot(page, name, scene('noon'), into);
    }));
  }
}
