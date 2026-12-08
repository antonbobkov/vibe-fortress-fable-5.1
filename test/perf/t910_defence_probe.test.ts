/**
 * T-910's probe of the `defence_year` scenario that failed master's gate ("building 0"): plays
 * `playDefenceYear` as the scenario does and logs every build completion's items (moved, shut in,
 * or the build waiting), each day the defence works' ids and states, the archery targets in stock
 * and the barracks, and at the end every building not yet built. GitHub only
 * (`-f suite=perf -f file=test/perf/t910_defence_probe.test.ts -f perf_env="T910_PROBE=1"`).
 */

import { describe, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { BuildingsSystem } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { playDefenceYear } from '../scenarios/defence_year_fortress';

describe('T-910 probe: the defence year\'s works and the builds that wait', () => {
  it.runIf(process.env['T910_PROBE'] === '1')('defence-year', () => {
    let lastDay = 0;
    let wrapped = false;
    const pendingSince = new Map<number, number>();
    playDefenceYear({
      observe: (w) => {
        const ent = w.game.world.entities;
        const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
        const out = (s: string): void => { console.log(`[t910d] t${w.tick} d${day()} ${s}`); };
        const at = (t: number): string => (t >= 0 ? `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}` : '-');
        const items = (): ItemsReader => w.readers.of<ItemsReader>('13');
        const types = w.game.registry.table('items');
        const btypes = w.game.registry.table('buildings');
        if (wrapped) return;
        wrapped = true;
        const recipes = w.game.registry.table('recipes');
        w.game.world.onEvents((events) => {
          for (const e of events) {
            const text = JSON.stringify(e);
            if (/archery|WorkOrder|carpent/.test(text) || ((e.type === 'JobCancelled' || e.type === 'JobBlocked') && /make_/.test(text))) out(`EV ${text.slice(0, 300)}`);
          }
        });
        let lastOrders = '';
        const orders = (): void => {
          for (const id of ent.with(C.Workshop)) {
            const b = ent.get(id, C.Building);
            if (btypes.byIndex(b?.type ?? -1)?.id !== 'carpenter') continue;
            const ws = ent.get(id, C.Workshop)!;
            const text = `carpenter ${id}:${b?.state} orders=[${ws.orders.map((o) => `${recipes.byIndex(o.recipe)?.id}/${o.mode}/${o.remaining ?? ''}/${o.threshold ?? ''}`).join(' ')}]`;
            if (text !== lastOrders) { lastOrders = text; out(`ORDERS ${text}`); }
          }
        };
        w.game.world.onEvents(() => orders());
        const store = (w.game.world.scheduler.byId('14') as BuildingsSystem).buildings as unknown as { complete: (...args: unknown[]) => void };
        const original = store.complete.bind(store);
        store.complete = (...args: unknown[]): void => {
          const id = args[0] as number;
          const b = ent.get(id, C.Building);
          const before: [number, number][] = [];
          for (const t of b?.footprint ?? []) for (const it of items().at(t)) before.push([it, t]);
          original(...args);
          const after = ent.get(id, C.Building);
          const type = btypes.byIndex(b?.type ?? -1)?.id ?? '?';
          if (after?.state !== 'built') { out(`WAIT ${type} ${id} @${at(b?.origin ?? -1)} items=${before.length}`); return; }
          for (const [it, t] of before) {
            const rec = ent.alive(it) ? ent.get(it, C.Item) : undefined;
            if (rec === undefined || (rec.flags & ItemFlag.Installed) !== 0) continue;
            const p = ent.get(it, C.Position);
            const now = p === undefined ? -1 : w.index(p.x, p.y, p.z);
            const name = types.byIndex(rec.type)?.id ?? '?';
            if (now !== t) out(`MOVED ${name}x${rec.count} ${at(t)} -> ${at(now)} by ${type} ${id}`);
            else if (!w.game.world.readers.pathing.passable(t, 'walker')) out(`SHUTIN ${name}x${rec.count} @${at(t)} under ${type} ${id}`);
          }
        };
      },
      watch: (w, state) => {
        const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
        const ent = w.game.world.entities;
        for (const id of ent.with(C.Building)) {
          const b = ent.get(id, C.Building)!;
          if (b.state === 'planned' || b.state === 'constructing') { if (!pendingSince.has(id)) pendingSince.set(id, w.tick); }
          else pendingSince.delete(id);
        }
        if (day === lastDay) return;
        lastDay = day;
        const items = w.readers.of<ItemsReader>('13');
        const st = (id: number): string => (id === 0 ? '0' : `${id}:${ent.get(id, C.Building)?.state ?? 'gone'}`);
        const btypes = w.game.registry.table('buildings');
        const long = [...pendingSince].filter(([, since]) => w.tick - since > 5 * TICKS_PER_DAY)
          .map(([id, since]) => { const b = ent.get(id, C.Building)!; return `${btypes.byIndex(b.type)?.id}@${w.map.xOf(b.origin)},${w.map.yOf(b.origin)},${w.map.zOf(b.origin)}/${b.state}/${Math.floor((w.tick - since) / TICKS_PER_DAY)}d`; });
        console.log(`[t910d] t${w.tick} d${day} DAY target=${st(state.archeryTargetId)} targets=${items.count('archery_target')} barracks=${state.barracksZoneId} range=${state.archeryRangeZoneId} cage=${st(state.cageTrapId)} weapon=${st(state.weaponTrapId)} stone=${st(state.stoneFallTrapId)} bridge=${st(state.drawbridgeId)} lever=${st(state.leverId)} hearthHall=${state.fortress.hearthHallSetup} waitingOver5d=[${long.join(' ')}]`);
      },
    });
  }, 1_800_000);
});
