import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { describe, it, vi } from 'vitest';
import type * as Constants from '@systems/jobs/constants';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { registry } from '../unit/ui/ui-fixture';

vi.mock('@systems/jobs/constants', async (original) => ({ ...(await original<typeof Constants>()), ...(process.env['T1949_N'] === undefined ? {} : { HAUL_WAIT_DAYS: Number(process.env['T1949_N']) }) }));
(globalThis as any).NOCARRY = process.env['T1949_NOCARRY'] === '1';
const SHIFT = Number(process.env['T1949_SHIFT'] ?? '0');
const SAVE = process.env['T1949'] ?? '';
const OUT = process.env['T1949_OUT'] ?? 'out/scratch/t1949.txt';
const DAYS = Number(process.env['T1949_DAYS'] ?? '0');

describe.skipIf(SAVE === '')('T-1949 probe', () => {
  it('lists', async () => {
    writeFileSync(OUT, '');
    const say = (t: string): void => appendFileSync(OUT, `${t}\n`);
    const { game: g } = await loadGame(new Uint8Array(readFileSync(SAVE)), { registry, now: () => 0 });
    const { entities, readers, map } = g.world;
    const jobs = readers.of<any>('11');
    const items = readers.of<any>('13');
    const look = (): void => {
      const by = new Map<string, number>();
      for (const j of jobs.list()) {
        const t = `${jobs.typeOf(j.id)}|p${j.priority}|${j.state}${j.blockedReason === null ? '' : `:${j.blockedReason}`}${j.data.holder === undefined ? '' : '|holder'}`;
        by.set(t, (by.get(t) ?? 0) + 1);
      }
      const doing = new Map<string, number>();
      for (const id of entities.with(C.Worker)) { const b = entities.get(id, C.Brain)?.behavior ?? '-'; doing.set(b, (doing.get(b) ?? 0) + 1); }
      say(`day ${Math.floor(g.tick / TICKS_PER_DAY)} tick ${g.tick}: ${[...by].sort().map(([k, n]) => `${k} x${n}`).join('; ')}`);
      say(`   dwarves ${[...doing].map(([k, n]) => `${k} ${n}`).join(', ')}`);
    };
    const ages = (): void => {
      const n = new Map<string, number>();
      for (const j of jobs.list()) if (jobs.typeOf(j.id) === 'haul_to_stockpile') { const k = `${j.data.holder === undefined ? 'pile' : 'holder'} ${String(Math.floor((g.tick - j.createdTick) / TICKS_PER_DAY)).padStart(3)}d`; n.set(k, (n.get(k) ?? 0) + 1); }
      say(`   ages ${[...n].sort().map(([k, c]) => `${k} x${c}`).join(', ')}; lying about ${items.wantsHaulingCount?.() ?? '?'}`);
    };
    look();
    ages();
    for (const j of jobs.list()) {
      const ty = jobs.typeOf(j.id);
      if (ty !== 'haul_to_depot' && j.data.holder === undefined && ty !== 'bury') continue;
      const ref = j.inputs[0]?.filter.itemId ?? j.target.ref;
      const it = items.get(ref);
      const at = map.unpack(items.tileOf(ref));
      const to = map.unpack(typeof j.workTile === 'number' ? j.workTile : j.data.anchorTile ?? 0);
      say(`  ${ty} ${j.key} ${items.def(it?.type ?? 0)?.id} x${it?.count} w ${items.def(it?.type ?? 0)?.weight} at ${at.x},${at.y},${at.z} in ${it?.containerId} to ${to.x},${to.y},${to.z} made ${j.createdTick} claimed ${j.claimedTick}`);
    }
    const done = { holder: 0, pile: 0, other: 0 };
    const kinds = new Map<number, string>();
    g.step(SHIFT);
    (g.world as any).onEvents((es: readonly any[]) => { for (const e of es) if (e.type === 'JobCompleted') { const k = (kinds.get(e.jobId) ?? 'other') as 'pile'; done[k] += 1; } });
    for (let d = 0; d < DAYS; d += 1) {
      for (let t = 0; t < TICKS_PER_DAY; t += 1) {
        for (const j of jobs.list()) if (j.state !== 'open' && j.state !== 'blocked') kinds.set(j.id, jobs.typeOf(j.id) === 'haul_to_stockpile' ? (j.data.holder === undefined ? 'pile' : 'holder') : 'other');
        g.step(1);
      }
      look(); ages();
    }
    const open = jobs.list().filter((j: any) => jobs.typeOf(j.id) === 'haul_to_stockpile');
    say(`SUM done to buildings ${done.holder} to piles ${done.pile} other ${done.other}; waiting: to buildings ${open.filter((j: any) => j.data.holder !== undefined).length}, over 10 days ${open.filter((j: any) => g.tick - j.createdTick > 10 * TICKS_PER_DAY).length}; lying ${items.wantsHaulingCount?.()}; alive ${entities.with(C.Worker).length}`);
  }, 3_600_000);
});
