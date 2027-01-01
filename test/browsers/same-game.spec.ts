/**
 * The same game in every engine: the saves of earlier versions, a new world and the hall founded in it are played in
 * Chromium, Firefox and WebKit to the same world hash, and a hall saved in one is opened in the others and played on.
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { embarkNow, findEmbarkableRegion, screenOf, textOf } from '../e2e/helpers';
import { call, type Engine, exportSave, hashes, importSave, inAll, NAMES, open, OTHERS, OUT, SAVES } from './engines';

const DAY = 1200;
/** These are played on for so many days; the others for one. */
const LONG: Readonly<Record<string, number>> = { '2026-12-27-great-hall-siege': 5, '2026-12-30-deep-and-artifacts': 5, '2027-01-01-raid': 5 };
const EVERY = 50;

mkdirSync(`${OUT}/saves`, { recursive: true });
const files = readdirSync(SAVES).filter((name) => name.endsWith('.deepholm')).sort();

/** The ticks at which each of the others has another hash than Chromium; null: never. */
const parted = (runs: Record<Engine, string[]>): Partial<Record<Engine, number[] | null>> =>
  Object.fromEntries(OTHERS.map((name) => {
    const at = runs[name].flatMap((hash, k) => (hash === runs.chromium[k] ? [] : [k * EVERY]));
    return [name, at.length === 0 ? null : at];
  }));

const NEVER = Object.fromEntries(OTHERS.map((name) => [name, null]));

for (const file of files) {
  const save = file.replace('.deepholm', '');
  test(`${save} plays alike`, async () => {
    test.setTimeout(900_000);
    const runs = await inAll(async (browser, name) => {
      const { page, errors } = await open(browser, '?display=glyphs');
      await importSave(page, `${SAVES}${file}`);
      const out = await hashes(page, (LONG[save] ?? 1) * DAY, EVERY);
      writeFileSync(`${OUT}/saves/${save}.${name}.deepholm`, await exportSave(page, '?display=glyphs'));
      expect(errors).toEqual([]);
      return out;
    });
    const at = parted(runs);
    console.log(`${save}: ${JSON.stringify(at)} ${runs.chromium[0]} -> ${runs.chromium.at(-1)}`);
    expect(at).toEqual(NEVER);
  });
}

test('the engines\' own last digits', async () => {
  // Not the game's: it says why `core/power.ts` is there, and whether it still has to be.
  const sums = await inAll(async (browser) => {
    const page = await browser.newPage();
    return page.evaluate(() => {
      const digits = (of: (x: number) => number): string => {
        const bits = new DataView(new ArrayBuffer(8));
        let sum = 0x811c9dc5;
        for (let k = 1; k <= 5000; k += 1) {
          bits.setFloat64(0, of(k));
          for (let b = 0; b < 8; b += 1) sum = Math.imul(sum ^ bits.getUint8(b), 0x01000193) >>> 0;
        }
        return sum.toString(16);
      };
      const two = Number('2');
      return { power: digits((k) => two ** (-k / 700)), hypot: digits((k) => Math.hypot(k % 71, Math.floor(k / 71))), exp: digits((k) => Math.exp(-k / 700)), sin: digits((k) => Math.sin(k / 9)) };
    });
  });
  for (const name of NAMES) console.log(`${name}: ${JSON.stringify(sums[name])}`);
});

test('a new world and a hall founded in it are alike', async () => {
  test.setTimeout(900_000);
  const runs = await inAll(async (browser) => {
    const { page } = await open(browser, '?display=glyphs');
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
    const world = await call<string>(page, 'return JSON.stringify(h.readers.world.regions());');
    await findEmbarkableRegion(page);
    await page.keyboard.press('Enter');
    await expect.poll(() => screenOf(page)).toBe('embark');
    await page.keyboard.press('p');
    await page.keyboard.press('Enter');
    await embarkNow(page);
    await expect.poll(() => screenOf(page), { timeout: 60_000 }).toBe('fortress');
    return { world: createHash('sha256').update(world).digest('hex'), played: await hashes(page, 5 * DAY, EVERY) };
  });
  const at = parted(Object.fromEntries(NAMES.map((name) => [name, runs[name].played])) as Record<Engine, string[]>);
  console.log(`new hall: ${JSON.stringify(at)}; worlds ${JSON.stringify(NAMES.map((name) => runs[name].world.slice(0, 12)))}`);
  for (const name of OTHERS) expect(runs[name].world, name).toBe(runs.chromium.world);
  expect(at).toEqual(NEVER);
});

test('a hall saved in one engine plays on in the others', async () => {
  test.setTimeout(900_000);
  const SAVE = `${SAVES}2026-12-29-siege-and-caravan.deepholm`;
  // A day, a save, and a day more: the end of each is written down.
  const made = await inAll(async (browser) => {
    const { page } = await open(browser, '?display=glyphs');
    await importSave(page, SAVE);
    const [, saved] = await hashes(page, DAY, DAY);
    const bytes = await exportSave(page, '?display=glyphs');
    await page.keyboard.press('Enter');
    await expect.poll(() => screenOf(page), { timeout: 60_000 }).toBe('fortress');
    const [back, end] = await hashes(page, DAY, DAY);
    return { bytes, saved, back, end };
  });
  for (const name of NAMES) expect(made[name].back, `${name} loads its own save`).toBe(made[name].saved);
  const ends = await inAll(async (browser) => {
    const out: Partial<Record<Engine, string[]>> = {};
    for (const from of NAMES) {
      const { page } = await open(browser, '?display=glyphs');
      await importSave(page, { name: `${from}.deepholm`, mimeType: 'application/octet-stream', buffer: made[from].bytes });
      out[from] = await hashes(page, DAY, DAY);
      await page.context().close();
    }
    return out;
  });
  const rows = NAMES.flatMap((into) => NAMES.map((from) => ({ from, into, loads: ends[into][from]?.[0] === made[from].saved, plays: ends[into][from]?.[1] === made[from].end })));
  for (const row of rows) console.log(`saved in ${row.from}, opened in ${row.into}: ${row.loads ? 'the same hall' : 'ANOTHER hall'}, a day on ${row.plays ? 'the same' : 'ANOTHER'}`);
  expect(rows.filter((row) => !row.loads || !row.plays)).toEqual([]);
});
