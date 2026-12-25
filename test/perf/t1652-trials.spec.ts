/**
 * T-1652: how long the send screen's trials take in Chromium on one, two and three threads and on the game's own, and what
 * the game's frames feel of it. The figures are printed; reports/audits/2026-12-25-raids-estimate.md has them.
 *
 *   gh workflow run measure.yml --ref <branch> -f suite=graphics -f perf_env="GRAPHICS_GREP=T-1652"
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { expect, test } from '@playwright/test';
import { records, subfolder, trials } from '../e2e/trial-fights';

const KINDS = ['cave', 'camp', 'hold'] as const;

test('T-1652 what the trial fights take', async ({ page, browserName }) => {
  test.setTimeout(3_000_000);
  await page.goto('/?start=flat-test');
  await page.waitForFunction(() => window.__deepholm !== undefined);
  const made = await records(page, KINDS);
  const site = await subfolder();
  const rows: Record<string, unknown>[] = [];
  const lines = [`${browserName} on ${cpus().length} × ${cpus()[0]?.model ?? '?'}`];
  try {
    await page.goto(`${site.url}?start=flat-test`);
    const digests: Record<string, string[]> = {};
    for (const kind of KINDS) {
      for (const seats of [1, 2, 3, 4]) {
        const t = await trials(page, made[kind]!, 48, seats);
        expect(t.threaded).toBe(true);
        digests[kind] ??= t.digests;
        expect(t.digests).toEqual(digests[kind]);
        rows.push({ kind, seats, ...t });
        lines.push(`${kind}, ${seats} threads: first ${Math.round(t.at[0] ?? 0)} ms, 12th ${Math.round(t.at[11] ?? 0)}, 48th ${Math.round(t.at[47] ?? 0)}; longest gap between frames ${Math.round(t.gap)} ms, ${t.late} of ${t.frames} frames late`);
      }
    }
    await page.route('**/fight-worker*', (route) => route.abort());
    for (const kind of KINDS) {
      const t = await trials(page, made[kind]!, 12);
      expect(t.threaded).toBe(false);
      expect(t.digests).toEqual(digests[kind]?.slice(0, 12));
      rows.push({ kind, seats: 0, ...t });
      lines.push(`${kind}, the game's own thread: first ${Math.round(t.at[0] ?? 0)} ms, 12th ${Math.round(t.at[11] ?? 0)}; longest gap between frames ${Math.round(t.gap)} ms, ${t.late} of ${t.frames} frames late`);
    }
  } finally {
    site.close();
  }
  console.log(lines.join('\n'));
  mkdirSync('out', { recursive: true });
  writeFileSync('out/t1652-trials.json', JSON.stringify(rows));
});
