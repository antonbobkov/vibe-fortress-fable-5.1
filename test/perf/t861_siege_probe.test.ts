/**
 * T-861's probe: the three-year script on one sweep seed-shift, and from a day on, every party on
 * the map: its state and clocks, where its members stand relative to the gate, what its breakers do,
 * and the fortress's living. A measurement, not a gate: it runs only with `T861_PROBE=1`
 * (`T861_SEED`, `T861_PERIL`, `T861_SHIFT`, `T861_FROM`, `T861_DAYS`).
 */
import { describe, it } from 'vitest';
import { watchInvariants } from '../scenarios/invariants';
import { PartyWatch } from '../scenarios/party-watch';
import { CrowdWatch } from '../scenarios/crowd-watch';
import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import type { BuildingsReader } from '@systems/buildings';
import { playThreeYears, setupThreeYearsFortress, threeYearsWorld, checkFortressWorkOrders, checkFortressRooms,
  checkFortressCaveFarm, checkFortressDefense } from '../scenarios/three_years_fortress';

const RUN = process.env['T861_PROBE'] === '1';
const SEED = process.env['T861_SEED'] ?? 'three-years-p4-5';
const PERIL = Number(process.env['T861_PERIL'] ?? '4');
const SHIFT = Number(process.env['T861_SHIFT'] ?? '50');
const FROM = Number(process.env['T861_FROM'] ?? '170');
const DAYS = Number(process.env['T861_DAYS'] ?? '195');

describe.runIf(RUN)('T-861 probe', () => {
  it(`t861 ${SEED} shift ${SHIFT}`, () => {
    const w = threeYearsWorld(SEED, PERIL);
    // The sweep's watchers (three_years_seeds.test.ts), so the timeline is the sweep's.
    if (PERIL === 2 || PERIL === 4) watchInvariants(w.game, (f) => { for (const x of f) console.log(`[t861_inv] t${w.tick} ${x.inv} ${x.cls} ${x.samples[0] ?? ""}`); });
    if (SHIFT > 0) w.step(SHIFT);
    const state = setupThreeYearsFortress(w);
    const ent = w.game.world.entities;
    const gx = state.cx + 6, gy = state.cy + 6;
    const rel = (t: number): string => t < 0 ? '-' : `${w.map.xOf(t) - gx},${w.map.yOf(t) - gy},${w.map.zOf(t) - state.z}`;
    const posOf = (id: number): number => { const q = ent.get(id, C.Position); return q ? w.index(q.x, q.y, q.z) : -1; };
    const from = FROM * TICKS_PER_DAY;
    const last = new Map<number, string>();
    let lastFull = -1;
    w.game.world.onEvents((events) => {
      if (w.tick < from) return;
      for (const e of events) {
        if (['RaidArrived', 'RaidEnded', 'DoorBroken', 'WallBroken', 'LockPicked', 'LockPickHeard', 'TunnelBroke', 'AlertRaised', 'AlertLowered', 'ThiefEscaped'].includes(e.type) ||
          (e.type === 'CreatureDied' && e['faction'] === 'fortress')) {
          const { type, ...rest } = e as Record<string, unknown>;
          console.log(`[t861_ev] t${w.tick} ${String(type)} ${JSON.stringify(rest).slice(0, 300)}`);
        }
      }
    });
    const watch = (): void => {
      if (w.tick < from) return;
      const full = w.tick - lastFull >= 300;
      for (const pid of ent.with(C.Party)) {
        const P = ent.get(pid, C.Party)!;
        if (P.purpose === 'caravan') continue;
        const alive = P.members.filter((m) => ent.alive(m));
        const head = `${P.purpose}/${P.state} since t${P.stateSince} goal ${rel(P.goalTile)} gu=${P.goalUnreachable} wu=${P.walkUnreachable} stalled=${P.stalled} fought=${P.foughtSince} blow=${P.blowSince} idle=${P.goalIdleSince} morale=${P.morale} hold=${JSON.stringify(P.loiterHold)} resume=${JSON.stringify(P.loiterResume)}`;
        if (last.get(pid) !== head) {
          console.log(`[t861_state] t${w.tick} p${pid} ${head} alive ${alive.length}/${P.members.length} loot ${P.loot.length} leader ${rel(posOf(P.leaderId))}`);
          last.set(pid, head);
        }
        if (!full) continue;
        const hist = new Map<string, number>();
        const acts = new Map<string, number>();
        for (const m of alive) {
          const k = rel(posOf(m));
          hist.set(k, (hist.get(k) ?? 0) + 1);
          const H = ent.get(m, C.Hostile);
          const br = ent.get(m, C.Brain);
          const a = `${br?.behavior}/${br?.activity}${H?.breakingDoorId ? '/breaking' : ''}${(w.game.world.services.combat?.targetOf(m) ?? 0) !== 0 ? '/target' : ''}`;
          acts.set(a, (acts.get(a) ?? 0) + 1);
        }
        const breach = Object.entries(P.breach ?? {}).map(([r, b]) => `${r}:${b.kind}@${rel(b.tile)} t${b.targetId} w=${b.working} d=${b.done ?? '-'} drop=${b.dropped ?? '-'}`).join(' ');
        console.log(`[t861_party] t${w.tick} p${pid} ${P.purpose}/${P.state} alive ${alive.length} leader ${rel(posOf(P.leaderId))} breakers ${JSON.stringify(P.breakers)} breach ${breach} | at ${[...hist].map(([k, n]) => `${k}x${n}`).join(' ')} | acts ${[...acts].map(([k, n]) => `${k}x${n}`).join(' ')}`);
      }
      if (full) {
        lastFull = w.tick;
        const fort = ent.with(C.Creature).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress');
        const dw = fort.filter((id) => ent.has(id, C.Labors));
        const b = w.readers.of<BuildingsReader>('14');
        const door = (id: number): string => { const v = id !== 0 ? b.get(id) : undefined; return v ? `${v.typeId}:${v.state}@${rel(v.origin)}:${JSON.stringify((v as unknown as Record<string, unknown>)['mode'] ?? '')}` : '-'; };
        console.log(`[t861_fort] t${w.tick} alert ${w.game.world.fortress.alert} dwarves ${dw.length} creatures ${fort.length} dwarvesAt ${dw.map((id) => rel(posOf(id))).join(' ')} others ${fort.filter((id) => !ent.has(id, C.Labors)).map((id) => rel(posOf(id))).join(' ')} gate ${door(state.gateDoorId)} gate2 ${door(state.gateDoorId2)}`);
      }
    };
    new PartyWatch(w);
    const crowd = new CrowdWatch(w);
    const end = DAYS * TICKS_PER_DAY;
    // The sweep's steps: 100 ticks for the 20 days of the bootstrap, then 300 (three_years_seeds.test.ts).
    while (w.tick < end) {
      const boot = 20 * TICKS_PER_DAY;
      playThreeYears(w, state, w.tick < boot ? Math.min(100, boot - w.tick, end - w.tick) : Math.min(300, end - w.tick), w.tick < boot ? undefined : () => { crowd.sample(); watch(); });
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
  });
});
