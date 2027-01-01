/**
 * T-1944: two tabs of one browser with the same hall, one of them left open from before an update (`01-architecture/persistence.md`
 * § A page left open over a release). Both are the built page; the later one's files are the same with a later number.
 */

import { expect, test, type Page } from '@playwright/test';

test.use({ baseURL: 'http://127.0.0.1:5175' });

/** The number of the built page (`playwright.config.ts`), and of the release after it. */
const OLD = '1700000001';
const NEW = '1700000002';
/** A little over a season: it turns on the way. */
const SEASON_TICKS = 28 * 1200 + 10;

const call = async <T>(page: Page, body: string): Promise<T> => page.evaluate(`(async () => { const h = window.__deepholm; ${body} })()`) as Promise<T>;
const saves = (page: Page): Promise<Record<string, { release: number; blob: string }>> => page.evaluate(() => new Promise((done, failed) => {
  const open = indexedDB.open('deepholm', 1);
  open.onerror = () => failed(open.error);
  open.onsuccess = () => {
    const store = open.result.transaction('saves').objectStore('saves');
    const [keys, rows] = [store.getAllKeys(), store.getAll()];
    rows.onsuccess = () => {
      open.result.close();
      done(Object.fromEntries(keys.result.map((key, k) => [String(key), { release: rows.result[k].header.release, blob: rows.result[k].blob }])));
    };
  };
}));
const open = async (page: Page): Promise<void> => {
  await page.goto('/?start=flat-test');
  await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
};

test('T-1944 a tab from before an update opens nothing of the later release and writes over nothing of it', async ({ page: old, context }) => {
  const errors: string[] = [];
  const later = await context.newPage();
  for (const page of [old, later]) page.on('pageerror', (error) => errors.push(error.message));
  await later.route('**/*', async (route) => {
    const answer = await route.fetch();
    if (!/html|javascript/.test(answer.headers()['content-type'] ?? '')) return route.fulfill({ response: answer });
    return route.fulfill({ response: answer, body: (await answer.text()).replaceAll(OLD, NEW) });
  });
  await open(old);
  await open(later);

  // The season turns in both, in the later one first: the same hall, the same season.
  for (const page of [later, old]) await call(page, `h.step(${SEASON_TICKS}); await h.settled();`);
  await call(later, "h.key('F5'); await h.settled();");
  const before = await saves(later);
  expect(Object.entries(before).map(([id, { release }]) => `${id.replace(/\d{6,}/, 'N')} ${release}`).sort()).toEqual([
    `auto-1-1 ${NEW}`, `auto-1-1-2 ${OLD}`, `manual-N ${NEW}`, `snapshot-0 ${NEW}`, `snapshot-1 ${OLD}`,
  ]);

  // The quick save the old tab is asked to load is the later one's.
  const hash = await call<string>(old, 'return h.hash();');
  await call(old, "h.key('F9'); await h.settled(); h.key('y'); await h.settled();");
  const log = (): Promise<string[]> => call(old, 'return h.text();');
  await expect.poll(async () => (await log()).join('\n')).toContain('the save is from a newer version of the game.');
  expect(await call<string>(old, 'return h.hash();')).toBe(hash);
  expect(await saves(old)).toEqual(before);
  await old.screenshot({ path: 'reports/screenshots/later-release-refused.png' });

  // Loaded again, the page is the later one, and opens it.
  await old.close();
  await call(later, "h.key('F9'); await h.settled(); h.key('y'); await h.settled();");
  expect(await call<string>(later, 'return h.screen();')).toBe('fortress');
  expect(errors).toEqual([]);
});
