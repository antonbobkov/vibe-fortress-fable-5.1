/** The three engines side by side (`docs/process/testing-strategy.md` § Other browsers): one page of the built game in each. */

import { readFileSync } from 'node:fs';
import { type Browser, type BrowserContextOptions, chromium, expect, firefox, type Page, webkit } from '@playwright/test';

export const SITE = 'http://127.0.0.1:5175/';
/** Where pictures, saves and figures go, for the run's artifact. */
export const OUT = 'out/browsers';
export const SAVES = 'test/fixtures/old-saves/';

export const ENGINES = { chromium, firefox, webkit } as const;
export type Engine = keyof typeof ENGINES;
export const NAMES = Object.keys(ENGINES) as Engine[];
/** The engines Chromium is held against. */
export const OTHERS = NAMES.filter((name) => name !== 'chromium');

const began = Date.now();
/** A line in the log with the engine and the second, to see where one hangs. */
export const say = (page: Page, what: string): void => console.log(`[${((Date.now() - began) / 1000).toFixed(1)} s ${page.context().browser()?.browserType().name() ?? ''}] ${what}`);

/** So long a page has to answer, ms. */
const ANSWER_MS = 240_000;
/** Run `body` against `window.__deepholm` (bound as `h`) in the page. */
export async function call<T>(page: Page, body: string): Promise<T> {
  let late: ReturnType<typeof setTimeout> | undefined;
  const given = page.evaluate(`(async () => { const h = window.__deepholm; ${body} })()`) as Promise<T>;
  const gone = new Promise<never>((_, fail) => { late = setTimeout(() => { fail(new Error(`${page.context().browser()?.browserType().name()} does not answer: ${body.slice(0, 200)}`)); }, ANSWER_MS); });
  try {
    return await Promise.race([given, gone]);
  } finally {
    clearTimeout(late);
  }
}

/** Run `body` in every engine at once, each in a browser of its own, closed after. */
export async function inAll<T>(body: (browser: Browser, name: Engine) => Promise<T>): Promise<Record<Engine, T>> {
  const done = await Promise.all(NAMES.map(async (name) => {
    const browser = await ENGINES[name].launch();
    try {
      return [name, await body(browser, name)] as const;
    } finally {
      await browser.close();
    }
  }));
  return Object.fromEntries(done) as Record<Engine, T>;
}

/** A page with a store of its own, its errors gathered. */
export async function open(browser: Browser, path: string, options: BrowserContextOptions = {}): Promise<{ page: Page; errors: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true, ...options });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`${SITE}${path}`);
  await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined, undefined, { timeout: 60_000 });
  return { page, errors };
}

const screen = (page: Page): Promise<string> => call(page, 'return h.screen();');

/** From the main menu, as a player does it: the Load screen, a file chosen, and its hall opened. */
export async function importSave(page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }): Promise<void> {
  // Listened for ahead: where Playwright has to begin at the moment it waits for one, Chromium now and then
  // takes the game's asking for a file as called off.
  page.on('filechooser', () => {});
  await expect.poll(() => screen(page), { timeout: 30_000 }).toBe('main_menu');
  await page.locator('canvas#screen').click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('l');
  await expect.poll(() => screen(page)).toBe('load');
  say(page, 'the Load screen');
  const came = page.waitForEvent('filechooser', { timeout: 30_000 });
  await page.keyboard.press('i');
  await (await came).setFiles(file);
  await expect.poll(() => call<string>(page, 'return h.text().join("\\n");'), { timeout: 30_000 }).toMatch(/Year \d+/);
  await page.waitForTimeout(300);
  say(page, 'the save is listed');
  await page.keyboard.press('Enter');
  await expect.poll(() => screen(page), { timeout: 60_000 }).toBe('fortress');
  say(page, 'the fortress screen');
  await call(page, 'await h.settled();');
  say(page, 'the hall is loaded');
}

/** The open hall saved with F5 and exported from the Load screen: the file's bytes. The page is at the Load screen after. */
export async function exportSave(page: Page, path: string): Promise<Buffer> {
  say(page, 'played; to be saved');
  // The season's own save, made while it was played, is not to be written after this one.
  await call(page, 'await h.settled();');
  await page.keyboard.press('F5');
  await expect.poll(() => call<string | null>(page, 'await h.settled(); return h.lastSaveId();'), { timeout: 30_000 }).toMatch(/^manual-\d+$/);
  say(page, 'saved');
  await page.goto(`${SITE}${path}`);
  await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
  await expect.poll(() => screen(page), { timeout: 30_000 }).toBe('main_menu');
  await page.locator('canvas#screen').click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('l');
  await expect.poll(() => screen(page)).toBe('load');
  const coming = page.waitForEvent('download');
  await page.keyboard.press('e');
  return readFileSync(await (await coming).path());
}

/** Play `ticks`, and the world's hash before and after every `every` of them. */
export const hashes = (page: Page, ticks: number, every: number): Promise<string[]> =>
  call(page, `h.setSpeed(0); const out = [h.hash()]; for (let t = 0; t < ${ticks}; t += ${every}) { h.step(${every}); out.push(h.hash()); } return out;`);

/** Ticks of a day, and how often the engines' hashes are held against each other. */
export const DAY = 1200;
export const EVERY = 50;

/** The ticks at which each of the others has another hash than Chromium; null: never. */
export const parted = (runs: Record<Engine, string[]>): Partial<Record<Engine, number[] | null>> =>
  Object.fromEntries(OTHERS.map((name) => {
    const at = runs[name].flatMap((hash, k) => (hash === runs.chromium[k] ? [] : [k * EVERY]));
    return [name, at.length === 0 ? null : at];
  }));

export const NEVER = Object.fromEntries(OTHERS.map((name) => [name, null]));
