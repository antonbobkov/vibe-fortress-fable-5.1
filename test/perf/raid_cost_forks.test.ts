/**
 * PROBE ONLY (t-raid-cost): every raid, siege, bandit visit and ambush of a sweep timeline played again from a
 * save about a day and a half before it, with rules of 2026-12-24 switched off (`raidOff`) and the random streams nudged.
 * RAIDCOST=1 RAIDCOST_RUN=three-years-p4-1@0 RAIDCOST_REPS=8 RAIDCOST_OUT=out/forks RAIDCOST_TO_DAY=336
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { C } from '@core/components';
import { raidOff } from '@core/raid-off';
import { TICKS_PER_DAY } from '@core/constants';
import type { CombatReader } from '@systems/combat/reader';
import { loadGame, saveGame } from '@app/game-save';
import { threeYearsMeasurements } from '../scenarios/three_years_measurements';
import type { TestWorld } from '../scenarios/test-world';
import {
  checkFortressCaveFarm, checkFortressDefense, checkFortressRooms, checkFortressWorkOrders,
  playThreeYears, setupThreeYearsFortress, threeYearsWorld, type FortressState,
} from '../scenarios/three_years_fortress';
import { setReplacer, setReviver } from './t574_save';

const [, SEED, SH] = /^(.+)@(\d+)$/.exec(process.env['RAIDCOST_RUN'] ?? 'three-years-p4-1@0')! as unknown as [string, string, string];
const SHIFT = Number(SH);
const PERIL = Number(/-p(\d)-/.exec(SEED)?.[1] ?? '4');
const REPS = Number(process.env['RAIDCOST_REPS'] ?? 6);
const TO_DAY = Number(process.env['RAIDCOST_TO_DAY'] ?? 336);
const OUT = process.env['RAIDCOST_OUT'] ?? 'out/forks';
const MAX_MS = Number(process.env['RAIDCOST_MINUTES'] ?? 150) * 60_000;
const KINDS = new Set(['raid', 'siege', 'bandits', 'ambush']);
const LEAD = 1800;
const CAP = 8 * TICKS_PER_DAY;
const ONLY = (process.env['RAIDCOST_ARMS'] ?? '').split(',').filter((x) => x !== '');
const ALL: Record<string, string[]> = { on: [], no1555: ['1555'], no1556: ['1556'], no1563: ['1563'], old: ['1555', '1556', '1562', '1563'], no1562: ['1562'] };
const ARMS = Object.fromEntries(Object.entries(ALL).filter(([k]) => ONLY.length === 0 || ONLY.includes(k)));

interface Kept { tick: number; bytes: Uint8Array; state: string }
interface Fork { from: Kept; at: number; kinds: string[]; sizes: number[]; checkAt: number; mainHash?: string; mainDeaths: string[] }

function check(w: TestWorld, state: FortressState): void {
  checkFortressWorkOrders(w, state);
  checkFortressRooms(w, state);
  checkFortressCaveFarm(w, state);
  checkFortressDefense(w, state);
}

describe('t-raid-cost forks', () => {
  it.runIf(process.env['RAIDCOST'] === '1')(`${SEED}@${SHIFT}`, async () => {
    const began = Date.now();
    const log = console.log;
    console.log = () => {};
    const forks: Fork[] = [];
    const rows: unknown[] = [];
    let heard: string[] = [];
    try {
      const w = threeYearsWorld(SEED, PERIL);
      if (SHIFT > 0) w.step(SHIFT);
      const state = setupThreeYearsFortress(w);
      const boot = 20 * TICKS_PER_DAY;
      while (w.tick < boot) { playThreeYears(w, state, Math.min(100, boot - w.tick)); check(w, state); }
      const dwarf = w.game.registry.table('creatures').index('dwarf');
      const ring: Kept[] = [];
      w.game.world.onEvents((events) => {
        for (const e of events) {
          if (e.type === 'CreatureDied' && e['species'] === dwarf && e['faction'] === 'fortress') {
            for (const f of forks) if (w.tick <= f.checkAt) f.mainDeaths.push(`${w.tick}:${String(e['id'])}`);
          }
          if (e.type !== 'RaidArrived' && e.type !== 'AmbushSprung') continue;
          const p = w.game.world.entities.get(Number(e['partyId']), C.Party);
          const kind = e.type === 'AmbushSprung' ? 'ambush' : String(e['kind']);
          if (!KINDS.has(kind)) continue;
          const last = forks[forks.length - 1];
          if (last !== undefined && w.tick - last.at < 2 * TICKS_PER_DAY) { last.kinds.push(kind); last.sizes.push(p?.size ?? 0); continue; }
          const from = [...ring].reverse().find((k) => w.tick - k.tick >= LEAD) ?? ring[0];
          if (from === undefined) continue;
          forks.push({ from, at: w.tick, kinds: [kind], sizes: [p?.size ?? 0], checkAt: Math.ceil((w.tick + TICKS_PER_DAY) / 300) * 300, mainDeaths: [] });
        }
      });
      while (w.tick < TO_DAY * TICKS_PER_DAY) {
        if (w.tick % TICKS_PER_DAY === 0) {
          ring.push({ tick: w.tick, bytes: await saveGame(w.game, { kind: 'manual' }), state: JSON.stringify({ state, arrival: w.game.arrival }, setReplacer) });
          if (ring.length > 4) ring.shift();
        }
        playThreeYears(w, state, 300);
        check(w, state);
        for (const f of forks) if (f.checkAt === w.tick) f.mainHash = String(w.hash());
      }
      heard = [...(w.game.world.scheduler.byId('18') as unknown as { heardOfTraps: Set<string> }).heardOfTraps];
      const mainMs = Date.now() - began;
      log(`[raidcost] ${SEED}@${SHIFT}: main ${mainMs} ms, ${forks.length} forks, saves ${forks.reduce((s, f) => s + f.from.bytes.length, 0)} bytes, heard ${heard.join(',')}`);

      const replay = async (f: Fork, k: number, arm: string, rep: number): Promise<Record<string, unknown>> => {
        const t0 = Date.now();
        raidOff.clear();
        for (const x of ARMS[arm]!) raidOff.add(x);
        const r = threeYearsWorld(SEED, PERIL);
        const loaded = (await loadGame(f.from.bytes, { registry: r.game.registry })).game;
        r.replaceGame(loaded);
        threeYearsMeasurements(r).connect();
        const saved = JSON.parse(f.from.state, setReviver) as { state: FortressState; arrival: unknown };
        (loaded as unknown as { arrival: unknown }).arrival = saved.arrival;
        const st = saved.state;
        st.eventsRead = 0;
        // JSON writes an unset place of a list as null.
        for (const v of Object.values(st)) if (Array.isArray(v)) for (let i = 0; i < v.length; i += 1) if (v[i] === null) delete v[i];
        if (st.burial !== undefined) st.burial.eventsRead = 0;
        for (const s of rep === 0 ? [] : ['08', '10', '11', '16', '18']) for (let i = 0; i < rep; i += 1) r.game.world.rngFor(s).int(0, 1000);
        const ent = r.game.world.entities;
        const soldiers = new Set([...r.readers.of<CombatReader>('16').squads().flatMap((q) => q.members), ...(st.stoodDown ?? [])]);
        const living = (): number => ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress').length;
        const pop0 = living();
        const spec = (id: number): string => r.game.registry.table<{ id: string }>('creatures').byIndex(ent.get(id, C.Creature)?.species ?? -1)?.id ?? 'gone';
        const row = { fork: k, arm, rep, soldiers: soldiers.size, pop0, dead: 0, soldiersDead: 0, foes: 0, byRaid: 0, causes: {} as Record<string, number>, by: {} as Record<string, number>, ends: [] as string[] };
        const deaths: string[] = [];
        r.game.world.onEvents((events) => {
          for (const e of events) {
            if (e.type === 'RaidEnded') row.ends.push(`${ent.get(Number(e['partyId']), C.Party)?.purpose ?? '?'}:${String(e['outcome'])}@${r.tick - f.at}`);
            if (e.type !== 'CreatureDied') continue;
            const id = Number(e['id']);
            if (e['faction'] === 'fortress' && e['species'] === dwarf) {
              row.dead += 1;
              deaths.push(`${r.tick}:${id}`);
              if (soldiers.has(id)) row.soldiersDead += 1;
              const killer = Number(e['killerId'] ?? 0);
              if (killer !== 0 && ent.has(killer, C.Hostile)) row.byRaid += 1;
              const party = killer === 0 ? undefined : ent.get(ent.get(killer, C.Hostile)?.partyId ?? 0, C.Party);
              const b = `${soldiers.has(id) ? 's' : 'c'}:${party?.purpose ?? (killer === 0 ? 'none' : 'other')}`;
              row.by[b] = (row.by[b] ?? 0) + 1;
              const c = `${soldiers.has(id) ? 's' : 'c'}:${String(e['cause'])}:${killer === 0 ? '-' : spec(killer)}`;
              row.causes[c] = (row.causes[c] ?? 0) + 1;
            } else if (e['faction'] === 'hostile') row.foes += 1;
          }
        });
        const active = (): boolean => ent.with(C.Party).some((id) => { const p = ent.get(id, C.Party); return p !== undefined && KINDS.has(p.purpose) && p.state !== 'gone' && !(p.purpose === 'ambush' && p.ambushSprung !== true); });
        let quietSince = r.tick;
        let same: boolean | undefined;
        while (r.tick < f.at + CAP) {
          playThreeYears(r, st, 300);
          check(r, st);
          if (r.tick === f.checkAt && rep === 0 && arm === 'on') {
            same = String(r.hash()) === f.mainHash;
          }
          if (active()) quietSince = r.tick;
          if (r.tick >= f.at + TICKS_PER_DAY && r.tick - quietSince >= TICKS_PER_DAY) break;
        }
        const early = deaths.filter((d) => Number(d.split(':')[0]) <= f.checkAt);
        return { ...row, living: living(), endTick: r.tick - f.at, hash: rep === 0 ? String(r.hash()) : undefined,
          ...(same === undefined ? {} : { same, sameDeaths: JSON.stringify(early) === JSON.stringify(f.mainDeaths) }), ms: Date.now() - t0 };
      };
      const write = (): void => {
        mkdirSync(OUT, { recursive: true });
        writeFileSync(`${OUT}/${SEED}@${SHIFT}.json`, JSON.stringify({ seed: SEED, shift: SHIFT, peril: PERIL, mainMs, heard,
          forks: forks.map(({ from, at, kinds, sizes, mainDeaths }) => ({ from: from.tick, at, day: Math.floor(at / TICKS_PER_DAY) + 1, kinds, sizes, mainDeaths: mainDeaths.length })), rows }, null, 1) + '\n');
      };
      for (let rep = 0; rep < REPS; rep += 1) {
        for (const [k, f] of forks.entries()) {
          for (const arm of Object.keys(ARMS)) {
            if (arm === 'no1562' && rep > 0) continue;
            rows.push(await replay(f, k, arm, rep));
          }
        }
        write();
        if ((Date.now() - began) * (rep + 2) / (rep + 1) > MAX_MS) break;
      }
      write();
    } finally {
      console.log = log;
      raidOff.clear();
    }
    log(`[raidcost] ${SEED}@${SHIFT}: ${rows.length} replays, ${Math.round((Date.now() - began) / 60_000)} minutes`);
    expect(forks.length).toBeGreaterThan(0);
  }, 5 * 60 * 60_000);
});
