/** T-1652: what `raid-trials.spec.ts` and the browser half of the measure share: records, and trials run in a page. */

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import type { Page } from '@playwright/test';
import type { FightRunner } from '../../src/app/fight-runner';
import type { PocketInput } from '../../src/core/pocket';
import type { PocketFight } from '../scenarios/pocket-fights';

export interface TrialTimes {
  /** From the asking to each trial's end, ms, in the order they ended. */
  readonly at: number[];
  readonly digests: string[];
  readonly threaded: boolean;
  /** The longest the page went without a frame meanwhile, ms, and the frames over 34 ms. */
  readonly gap: number;
  readonly late: number;
  readonly frames: number;
}

type Hook = { fights(seats?: number): FightRunner };

/** Records made in a page of the dev server, which serves the test fixtures as modules. */
export async function records(page: Page, fights: readonly PocketFight[]): Promise<Record<string, PocketInput>> {
  return page.evaluate(async (kinds) => {
    const path = '/test/scenarios/pocket-fights.ts';
    const m = (await import(/* @vite-ignore */ path)) as typeof import('../scenarios/pocket-fights');
    return Object.fromEntries(kinds.map((kind) => [kind, m.inputFor(m.hallWith(m.FIGHTS[kind].squads), kind, 0)]));
  }, fights);
}

/** Run `n` trials of a record on fresh threads and time them. */
export async function trials(page: Page, input: PocketInput, n: number, seats?: number): Promise<TrialTimes> {
  await page.waitForFunction(() => (window as unknown as { __deepholm?: unknown }).__deepholm !== undefined);
  return page.evaluate(async ({ input: record, n: count, seats: most }) => {
    const runner = (window as unknown as { __deepholm: Hook }).__deepholm.fights(most ?? undefined);
    let last = performance.now();
    let gap = 0;
    let late = 0;
    let frames = 0;
    let watching = true;
    const frame = (): void => {
      const now = performance.now();
      gap = Math.max(gap, now - last);
      if (now - last > 34) late += 1;
      frames += 1;
      last = now;
      if (watching) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    const start = performance.now();
    const at: number[] = [];
    const results = await Promise.all(Array.from({ length: count }, (_, k) => {
      const { result } = runner.ask(record, { seed: `t1652|sortie.trial|${k + 1}` });
      return result.then((r) => { at.push(performance.now() - start); return r.digest; });
    }));
    watching = false;
    const { threaded } = runner;
    runner.close();
    return { at, digests: results, threaded, gap, late, frames };
  }, { input, n, seats: seats ?? null });
}

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ttf': 'font/ttf' };

/** The release build served as GitHub Pages serves it: from a subfolder, with no header but the type. */
export async function subfolder(dist = 'dist', folder = '/some-game/'): Promise<{ url: string; close(): void }> {
  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url ?? '/', 'http://x');
    const file = join(dist, normalize(pathname.slice(folder.length) || 'index.html'));
    if (!pathname.startsWith(folder) || file.startsWith('..') || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(response);
  });
  await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done); });
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}${folder}`, close: () => { server.closeAllConnections(); server.close(); } };
}
