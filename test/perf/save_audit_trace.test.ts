/**
 * Save audit (2026-12-22, reports/audits/2026-12-22-save-load.md): the trace of one divergence the
 * probe found. Plays a three-year seed with the probe's own steps, saves and loads at the given
 * ticks, runs the load beside the unbroken game and prints the first event in which the two differ.
 * With SAVE_AUDIT_TRACE_IDS it also prints where those creatures are moved from (a stack per move).
 *
 *   SAVE_AUDIT_TRACE_SEED=p0-3 SAVE_AUDIT_TRACE_AT=3168,302400 npx vitest run -c vitest.perf.config.ts test/perf/save_audit_trace.test.ts
 */
import { it } from 'vitest';
import type { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { MovementHelper } from '@core/movement';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsWorld,
} from '../scenarios/three_years_fortress';
import { startShadow, type Shadow } from '../scenarios/save-shadow';

const SEED = process.env['SAVE_AUDIT_TRACE_SEED'] ?? 'p0-3';
const AT = (process.env['SAVE_AUDIT_TRACE_AT'] ?? '').split(',').filter((s) => s !== '').map(Number);
const TICKS = Number(process.env['SAVE_AUDIT_TRACE_TICKS'] ?? '20');
const IDS = new Set((process.env['SAVE_AUDIT_TRACE_IDS'] ?? '').split(',').filter((s) => s !== '').map(Number));

function brief(e: GameEvent): string {
  const { type, ...rest } = e as Record<string, unknown>;
  const s = JSON.stringify(rest);
  return `${String(type)}${s.length > 300 ? `${s.slice(0, 300)}…` : s}`;
}

if (IDS.size > 0) {
  const proto = MovementHelper.prototype as unknown as { place: (id: number, from: number, to: number) => void };
  const place = proto.place;
  proto.place = function (this: unknown, id: number, from: number, to: number): void {
    if (IDS.has(id)) {
      const stack = (new Error().stack ?? '').split('\n').slice(2, 7).map((l) => l.trim().replace(/^at /, '').replace(/\(.*\/src\//, '(')).join(' < ');
      console.log(`[save-audit-trace] move ${id} ${from}->${to}: ${stack}`);
    }
    place.call(this, id, from, to);
  };
}

it.skipIf(AT.length === 0)(`three-years-${SEED}: the first event a load does differently`, () => {
  const w = threeYearsWorld(`three-years-${SEED}`, Number(/^p(\d)-/.exec(SEED)?.[1] ?? '0'));
  const state = setupThreeYearsFortress(w);
  const at = [...AT].sort((a, b) => a - b);
  let shadow: Shadow | null = null;
  let ea = new Map<number, string[]>();
  let eb = new Map<number, string[]>();
  const listen = (g: HeadlessGame, into: () => Map<number, string[]>): void => {
    g.world.onEvents((batch) => {
      const m = into();
      const l = m.get(g.tick) ?? [];
      for (const e of batch) l.push(brief(e));
      m.set(g.tick, l);
    });
  };
  listen(w.game, () => ea);
  const report = (): void => {
    const flat = (m: Map<number, string[]>): string[] => [...m.entries()].sort((x, y) => x[0] - y[0]).flatMap(([t, l]) => l.map((e) => `${t} ${e}`));
    const fa = flat(ea);
    const fb = flat(eb);
    for (let k = 0; k < Math.max(fa.length, fb.length); k += 1) {
      if (fa[k] === fb[k]) continue;
      console.log(`[save-audit-trace] first event difference, #${k} of ${fa.length} and ${fb.length}:`);
      for (let j = Math.max(0, k - 2); j < Math.min(k + 4, Math.max(fa.length, fb.length)); j += 1) {
        console.log(`   unbroken ${fa[j] ?? '-'}\n   loaded   ${fb[j] ?? '-'}`);
      }
      return;
    }
    console.log('[save-audit-trace] the same events');
  };
  const watch = (): void => {
    if (shadow !== null && !shadow.done) return;
    if (shadow !== null) { report(); shadow = null; }
    if (at.length === 0 || w.tick < (at[0] as number)) return;
    at.shift();
    ea = new Map();
    eb = new Map();
    for (const id of IDS) {
      const c = w.game.world.entities.get(id, C.Creature);
      console.log(`[save-audit-trace] ${id}: ${c === undefined ? 'none' : `${w.game.registry.table('creatures').idOf(c.species)} ${c.faction}`}`);
    }
    shadow = startShadow(w.game, {
      label: `${SEED}@${w.tick}`, ticks: TICKS, closeTicks: TICKS, objects: false,
      onStart: (b) => listen(b, () => eb),
      onDone: (r) => console.log(`[save-audit-trace] ${r.label}: ${r.divergedAt === null ? 'equal' : `diverged at ${r.divergedAt}: ${r.diff.slice(0, 6).map((d) => `${d.path} ${d.what}`).join(' | ')}`}`),
    });
  };
  // The probe's steps exactly (100 ticks to day 20, then 300), so its script gives the same commands on the same ticks.
  const bootstrap = 20 * 1200;
  const end = (AT.length === 0 ? 0 : Math.max(...AT)) + TICKS + 600;
  while (w.tick < end) {
    playThreeYears(w, state, w.tick < bootstrap ? Math.min(100, bootstrap - w.tick) : 300, watch);
    checkFortressWorkOrders(w, state);
    checkFortressRooms(w, state);
    checkFortressCaveFarm(w, state);
    checkFortressDefense(w, state);
  }
}, 3_600_000);
