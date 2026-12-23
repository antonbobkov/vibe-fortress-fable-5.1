/**
 * T-1440: the per-system tick allocations judged on a figure normalised to the runner, not the raw time.
 *
 * The same code's system figures move by 1.4–1.9x with the GitHub runner it lands on (the audit of 2026-12-22: the furniture
 * fixture's average tick took 2.4 to 4.6 ms on close to the same code). A system near its allocation then passed or failed
 * by its runner. So each figure is scaled by the runner probe (`runner-probe.ts`, fixed work timed in the same process):
 * normalised ms = ms × (`SIM_PROBE_REFERENCE_MS` / the run's probe ms), what the system would take on a runner whose probe
 * takes the reference time. The graphical frame budget does the same with its still frame (performance-budget.md
 * § Rendering budget).
 */

/**
 * The runner probe's time on the runner the allocations are held on, ms: the AMD EPYC 9V45 of T-1440's A/B run (GitHub
 * run 51196313269), whose probe took 51–61 ms. The EPYC 7763 that many timing runs land on takes about 120 ms (T-1330),
 * and its ticks about 2.2 times as long (the furniture fixture's average tick 2.0 ms there, 2.4–4.6 ms on 7763s).
 */
export const SIM_PROBE_REFERENCE_MS = 55;

/**
 * How far over its allocation a system on the 80-dwarf furniture fixture may measure, normalised, before the timing suite
 * fails it: the probe itself reads within about a tenth from pass to pass on one runner (51–61 ms, T-1440), and the
 * least of its reads before and after the ticks is taken. The played fortress is held to the allocations themselves.
 */
export const FURNITURE_TOLERANCE = 1.25;

/** A figure as it would be on the reference runner. */
export function normalisedMs(ms: number, probeMs: number): number {
  return (ms * SIM_PROBE_REFERENCE_MS) / probeMs;
}

export interface AllocationRow {
  readonly id: string;
  readonly ms: number;
  readonly normalised: number;
  readonly allocation: number;
  /** The normalised figure's share of the allocation (1 = all of it). */
  readonly share: number;
  readonly within: boolean;
}

/** Each system with an allocation, its figure raw and normalised, and whether it is within `allocation × tolerance`. */
export function allocationRows(figures: Readonly<Record<string, number>>, allocations: Readonly<Record<string, number>>, probeMs: number, tolerance = 1): AllocationRow[] {
  return Object.keys(allocations).sort().filter((id) => figures[id] !== undefined).map((id) => {
    const ms = figures[id] as number;
    const allocation = allocations[id] as number;
    const normalised = normalisedMs(ms, probeMs);
    return { id, ms, normalised, allocation, share: normalised / allocation, within: normalised <= allocation * tolerance };
  });
}

/** The rows as a Markdown table, for a run's step summary. */
export function allocationTable(title: string, probeMs: number, rows: readonly AllocationRow[], tolerance = 1): string {
  const f = (n: number): string => n.toFixed(3);
  return [
    `### ${title}`,
    '',
    `Runner probe ${probeMs.toFixed(1)} ms (reference ${SIM_PROBE_REFERENCE_MS} ms); held to the allocation × ${tolerance}.`,
    '',
    '| System | ms | normalised | allocation | share | |',
    '|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.id} | ${f(r.ms)} | ${f(r.normalised)} | ${f(r.allocation)} | ${Math.round(r.share * 100)} % | ${r.within ? '' : 'over'} |`),
    '',
  ].join('\n');
}
