// Local probe (not committed): what 11's slow ticks search for.
import { describe, expect, it } from 'vitest';
import { ensureScriptedReference } from './scripted-reference';
import { ItemSearch } from '@systems/items/search';

const TICKS = Number(process.env['PROBE_TICKS'] ?? 950);
describe('probe2', () => {
  it('11 spikes', async () => {
    const now = (): number => performance.now();
    const game = await ensureScriptedReference(now);
    game.step(100);
    const proto = ItemSearch.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
    const fi = proto['findItems'] as (...a: unknown[]) => unknown[];
    let k = 0;
    const log: string[] = [];
    proto['findItems'] = function (this: unknown, ...a: unknown[]): unknown[] {
      const t = now(); const r = fi.apply(this, a); const ms = now() - t;
      if (ms > 1) log.push(`+${100 + k + 1} findItems ${(this as any).host.core.host.facts.row((a[0] as any).type ?? 1)?.id} ${JSON.stringify(a[0])} count ${a[1] === Number.MAX_SAFE_INTEGER ? 'MAX' : a[1]} -> ${r.length} in ${ms.toFixed(1)} ms`);
      return r;
    };
    const sys = game.world.scheduler.inOrder().find((s) => s.id === '11') as unknown as { tick(ctx: unknown): void };
    const t0 = sys.tick.bind(sys);
    sys.tick = (ctx: unknown): void => { const t = now(); t0(ctx); const ms = now() - t; if (ms > 6) log.push(`+${100 + k + 1} 11.tick ${ms.toFixed(1)}`); };
    const board = (game.world.scheduler.inOrder().find((s) => s.id === '11') as unknown as { board: { items: Record<string, unknown> } }).board;
    const wrapUnits = (): void => {
      const items = board.items;
      if ((items as { wrapped?: boolean }).wrapped === true) return;
      const fu = items['findUnits'] as (...a: unknown[]) => unknown[];
      items['findUnits'] = (...a: unknown[]): unknown[] => { const t = now(); const r = fu(...a); const ms = now() - t; if (ms > 1) log.push(`+${100 + k + 1} findUnits ${JSON.stringify(a[0])} n ${a[1]} split ${a[3]} -> ${r.length} in ${ms.toFixed(1)}`); return r; };
      (items as { wrapped?: boolean }).wrapped = true;
    };
    for (k = 0; k < TICKS; k += 1) { wrapUnits(); game.step(1); }
    console.log(log.join('\n'));
    expect(true).toBe(true);
  }, 1_200_000);
});
