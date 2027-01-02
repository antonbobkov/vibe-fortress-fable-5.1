/** What a tick and a frame cost in each engine, the same halls one after the other on the same machine. */

import { mkdirSync, writeFileSync } from 'node:fs';
import { type Page, test } from '@playwright/test';
import { call, type Engine, ENGINES, importSave, NAMES, OUT, SAVES, SITE } from './engines';

interface Figures { [what: string]: number }

/** Counts what each frame's work takes on the page's thread, and the time from frame to frame. */
function watchFrames(): void {
  const w = window as unknown as { frames: [number, number][] };
  w.frames = [];
  const ask = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (draw) => ask((now) => {
    const from = performance.now();
    draw(now);
    w.frames.push([from, performance.now() - from]);
  });
}

const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
const late = (list: number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length * 0.95)] ?? 0;

async function frames(page: Page, drive: string): Promise<Figures> {
  const list = await call<[number, number][]>(page, `
    h.cells(); await new Promise((r) => setTimeout(r, 500)); window.frames.length = 0; ${drive}; return window.frames.slice();`);
  const gaps = list.slice(1).map(([at], k) => at - (list[k] as [number, number])[0]);
  const work = list.map(([, ms]) => ms);
  return { frames: list.length, work: mean(work), work95: late(work), gap: mean(gaps), gap95: late(gaps) };
}

/** The camera to and fro, a step a frame, so that every frame draws the map anew. */
const PAN = `for (let k = 0; k < 160; k += 1) { h.key(k % 40 < 20 ? '→' : '←'); await new Promise((r) => requestAnimationFrame(r)); }`;
/** At 4x; an alarm stops the clock, so it is started again and again. */
const PLAY = `const t0 = h.readers.calendar.tick; for (let k = 0; k < 40; k += 1) { h.setSpeed(4); await new Promise((r) => setTimeout(r, 200)); } h.setSpeed(0); window.played = h.readers.calendar.tick - t0;`;

test('ticks and frames', async () => {
  test.setTimeout(3_000_000);
  const rows: ({ save: string; engine: Engine; round: number } & Figures)[] = [];
  for (const save of ['2026-12-27-great-hall-siege', '2026-12-29-siege-year-five']) {
    for (let round = 0; round < 3; round += 1) {
      for (const engine of NAMES) {
        const browser = await ENGINES[engine].launch();
        const row: Figures = {};
        // The first page of a browser just started waits for the browser too: WebKit on a Mac is then up to a second and a
        // half at its first drawing (T-1957). It is a figure of its own, and the starts below are of a browser that runs.
        const first = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
        const opened = Date.now();
        await first.goto(`${SITE}?display=graphics`);
        await first.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
        row['first page'] = Date.now() - opened;
        await first.close();
        for (const display of ['graphics', 'glyphs']) {
          const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
          await context.addInitScript(watchFrames);
          const hall = await context.newPage();
          const from = Date.now();
          await hall.goto(`${SITE}?display=${display}`);
          await hall.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
          row[`${display} start`] = Date.now() - from;
          await importSave(hall, `${SAVES}${save}.deepholm`);
          await call(hall, 'h.setSpeed(0);');
          // Warm first: what is asked is the running game, not the first look.
          await call(hall, PAN);
          for (const [what, ms] of Object.entries(await frames(hall, PAN))) row[`${display} pan ${what}`] = ms;
          for (const [what, ms] of Object.entries(await frames(hall, PLAY))) row[`${display} play ${what}`] = ms;
          row[`${display} play ticks`] = await call(hall, 'return window.played;');
          if (display === 'glyphs') {
            await call(hall, 'h.step(200);');
            row['tick'] = await call(hall, 'const t = performance.now(); h.step(1000); return (performance.now() - t) / 1000;');
            row['hash'] = await call(hall, 'const t = performance.now(); for (let k = 0; k < 5; k += 1) h.hash(); return (performance.now() - t) / 5;');
          }
          await context.close();
        }
        await browser.close();
        rows.push({ save, engine, round, ...row } as (typeof rows)[number]);
        console.log(`${save} ${round} ${engine}: ${Object.entries(row).map(([what, ms]) => `${what} ${ms.toFixed(2)}`).join(', ')}`);
      }
    }
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/pace.json`, JSON.stringify(rows, null, 1));
});
