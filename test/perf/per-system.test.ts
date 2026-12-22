/**
 * T-M8-01: every allocation on the full, saved 80-dwarf reference (the furniture fixture the budgets were measured on).
 * T-1440: held to the allocation × `FURNITURE_TOLERANCE` on the figure normalised to the runner (`system-budget.ts`), not
 * to twice the raw time, and each system's share of its allocation printed (and written to the run's step summary).
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { measureReference } from './measure-reference';
import { allocationRows, allocationTable, FURNITURE_TOLERANCE, type AllocationRow } from './system-budget';

const budgetDoc = readFileSync(new URL('../../docs/01-architecture/performance-budget.md', import.meta.url), 'utf8');
const budgets = [...budgetDoc.matchAll(/^\| (\d{2}|core)(?: [^|]*)? \| ([\d.]+) \|/gm)]
  .map((row) => ({ id: row[1] as string, budget: Number(row[2]) }));

describe('T-M8-01 profiling pass and per-system budgets', () => {
  let rows: AllocationRow[] = [];
  // The budgets were measured on the first 80-dwarf fixture, which exercises no workshop, farm, squad, depot or gate;
  // `reference_fortress_figures.test.ts` reports the same systems on the reference fortress.
  beforeAll(async () => {
    const measured = await measureReference('furniture');
    const figures: Record<string, number> = { ...measured.systems, '22': measured.pathing, core: measured.core };
    rows = allocationRows(figures, Object.fromEntries(budgets.map(({ id, budget }) => [id, budget])), measured.runnerProbeMs, FURNITURE_TOLERANCE);
    const table = allocationTable('Furniture fixture: each system against its allocation', measured.runnerProbeMs, rows, FURNITURE_TOLERANCE);
    console.log(table);
    const summary = process.env['GITHUB_STEP_SUMMARY'];
    if (summary !== undefined && summary !== '') appendFileSync(summary, `${table}\n`);
  }, 600_000);

  it('reads all 20 systems and core from the unchanged allocation table', () => {
    expect(budgets).toHaveLength(21);
    expect(rows.map((r) => r.id).sort()).toEqual(budgets.map((b) => b.id).sort());
    for (const row of rows) {
      expect(Number.isFinite(row.ms)).toBe(true);
      expect(row.ms).toBeGreaterThanOrEqual(0);
    }
  });

  for (const { id, budget } of budgets) {
    it(`${id === '21' ? 'C-009: ' : ''}system ${id} averages at most ${budget} ms × ${FURNITURE_TOLERANCE}, normalised to the runner`, () => {
      const row = rows.find((r) => r.id === id);
      expect(row, `missing measurement for ${id}`).toBeDefined();
      expect(row?.within, `system ${id}: ${row?.ms.toFixed(3)} ms, ${row?.normalised.toFixed(3)} ms normalised; allocation ${budget} ms × ${FURNITURE_TOLERANCE}`).toBe(true);
    });
  }
});
