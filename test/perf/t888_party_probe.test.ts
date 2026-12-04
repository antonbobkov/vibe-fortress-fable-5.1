/**
 * T-888's probe: the three-year script on one sweep seed-shift, and from a day on, how each party
 * ends and what its members are doing then; every hostile whose party is gone or missing. A
 * measurement, not a gate: it runs only with `T888_PROBE=1` (`T888_SEED`, `T888_PERIL`,
 * `T888_SHIFT`, `T888_FROM`, `T888_DAYS`).
 */
import { describe, it } from 'vitest';
import { watchInvariants } from '../scenarios/invariants';
import { PartyWatch } from '../scenarios/party-watch';
import { CrowdWatch } from '../scenarios/crowd-watch';
import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import { playThreeYears, setupThreeYearsFortress, threeYearsWorld, checkFortressWorkOrders, checkFortressRooms,
  checkFortressCaveFarm, checkFortressDefense } from '../scenarios/three_years_fortress';

const RUN = process.env['T888_PROBE'] === '1';
const SEED = process.env['T888_SEED'] ?? 'three-years-p4-5';
const PERIL = Number(process.env['T888_PERIL'] ?? '4');
const SHIFT = Number(process.env['T888_SHIFT'] ?? '150');
const FROM = Number(process.env['T888_FROM'] ?? '118');
const DAYS = Number(process.env['T888_DAYS'] ?? '126');

describe.runIf(RUN)('T-888 probe', () => {
  it(`t888 ${SEED} shift ${SHIFT}`, () => {
    const w = threeYearsWorld(SEED, PERIL);
    if (PERIL === 2 || PERIL === 4) watchInvariants(w.game, (f) => { for (const x of f) console.log(`[t888_inv] t${w.tick} ${x.inv} ${x.cls} ${x.samples[0] ?? ''}`); });
    if (SHIFT > 0) w.step(SHIFT);
    const state = setupThreeYearsFortress(w);
    const ent = w.game.world.entities;
    const gx = state.cx + 6, gy = state.cy + 6;
    const rel = (t: number): string => t < 0 ? '-' : `${w.map.xOf(t) - gx},${w.map.yOf(t) - gy},${w.map.zOf(t) - state.z}`;
    const posOf = (id: number): number => { const q = ent.get(id, C.Position); return q ? w.index(q.x, q.y, q.z) : -1; };
    const from = FROM * TICKS_PER_DAY;
    const member = (m: number): string => {
      if (!ent.alive(m)) return `${m}:dead`;
      const H = ent.get(m, C.Hostile);
      const cr = ent.get(m, C.Creature);
      const body = ent.get(m, C.Body);
      return `${m}:${H?.role}/${H?.behaviorState} party=${H?.partyId} caged=${cr?.cagedIn ?? 0} conscious=${body?.conscious} fac=${cr?.faction} at ${rel(posOf(m))} stealth=${H?.stealthed} nerve=${H?.nerveLost}`;
    };
    const party = (pid: number): string => {
      const P = ent.get(pid, C.Party);
      if (P === undefined) return `p${pid} missing`;
      return `p${pid} ${P.purpose}/${P.state} since t${P.stateSince} arrived t${P.arrivedTick} size ${P.size} sprung=${P.ambushSprung} outcome=${P.outcome} despawned=${P.despawnedCount} | ${P.members.map(member).join(' ; ')}`;
    };
    const lastState = new Map<number, string>();
    const reported = new Set<number>();
    w.game.world.onEvents((events) => {
      if (w.tick < from) return;
      for (const e of events) {
        const { type, ...rest } = e as Record<string, unknown>;
        if (['RaidArrived', 'RaidEnded', 'AmbushSprung', 'HostileFled', 'ThiefEscaped', 'TrapTriggered', 'RockgnawLoose'].includes(type as string) ||
          (e.type === 'CreatureDied' || e.type === 'CreatureUnconscious')) {
          console.log(`[t888_ev] t${w.tick} ${String(type)} ${JSON.stringify(rest).slice(0, 240)}`);
        }
        if (type === 'RaidEnded' || type === 'AmbushSprung') console.log(`[t888_end] t${w.tick} ${party(Number(e['partyId']))}`);
        if (type === 'HostileSpawned') {
          const pid = Number(e['partyId']);
          const P = ent.get(pid, C.Party);
          if (P === undefined || P.state === 'gone') console.log(`[t888_late] t${w.tick} spawned ${member(Number(e['id']))} into ${party(pid)}`);
        }
      }
      for (const pid of ent.with(C.Party)) {
        const P = ent.get(pid, C.Party)!;
        if (P.purpose === 'caravan') continue;
        const head = `${P.purpose}/${P.state}`;
        if (lastState.get(pid) !== head) {
          console.log(`[t888_state] t${w.tick} ${party(pid)}`);
          lastState.set(pid, head);
        }
      }
      for (const m of ent.with(C.Hostile)) {
        const H = ent.get(m, C.Hostile)!;
        if (H.partyId === 0 || reported.has(m)) continue;
        const P = ent.get(H.partyId, C.Party);
        if (P !== undefined && P.state !== 'gone' && P.members.includes(m)) continue;
        reported.add(m);
        console.log(`[t888_orphan] t${w.tick} ${member(m)} inMembers=${P?.members.includes(m)} party ${P === undefined ? 'missing' : party(H.partyId)}`);
      }
    });
    new PartyWatch(w);
    const crowd = new CrowdWatch(w);
    const end = DAYS * TICKS_PER_DAY;
    // The sweep's steps: 100 ticks for the 20 days of the bootstrap, then 300 (three_years_seeds.test.ts).
    while (w.tick < end) {
      const boot = 20 * TICKS_PER_DAY;
      playThreeYears(w, state, w.tick < boot ? Math.min(100, boot - w.tick, end - w.tick) : Math.min(300, end - w.tick), w.tick < boot ? undefined : () => { crowd.sample(); });
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
  });
});
