/**
 * T-NEW defence-shut-out-at-alert probe (SHUT_PROBE=1, not in npm test): one `defence_year` seed at one
 * watch cadence (SHUT_SEED, SHUT_WATCH), run to SHUT_TICKS, tracing from SHUT_FROM every civilian's
 * place, behaviour, job and shelter, and the gate's and the second line's doors.
 * Read-only: it writes no simulation state and draws no random number.
 */

import { describe, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { JobsReader } from '@systems/jobs';
import { playDefenceYear } from '../scenarios/defence_year_fortress';
import { fortressDwarves } from '../scenarios/player-path';

const ON = process.env['SHUT_PROBE'] === '1';
const SEED = process.env['SHUT_SEED'] ?? 'defence-year-6';
const WATCH = Number(process.env['SHUT_WATCH'] ?? 25);
const FROM = Number(process.env['SHUT_FROM'] ?? 140_300);
const TICKS = Number(process.env['SHUT_TICKS'] ?? 141_700);
const EVERY = Number(process.env['SHUT_EVERY'] ?? 50);

describe.skipIf(!ON)('shut-out probe', () => {
  it(`traces ${SEED} at cadence ${WATCH}`, () => {
    const log = (s: string): void => console.log(`[shut] ${s}`);
    let last = -1;
    playDefenceYear({
      seed: SEED,
      watchEvery: WATCH,
      ticks: TICKS,
      observe: (w, state) => {
        w.game.world.onEvents((batch) => {
          if (w.tick < FROM) return;
          const near = Number(process.env['SHUT_NEAR'] ?? -1);
          if (near >= 0 && Math.abs(w.tick - near) <= 3) {
            const b14 = w.readers.of<BuildingsReader>('14');
            for (const id of [state.fortress.gateDoorId, state.fortress.gateDoorId2]) {
              const b = b14.get(id);
              log(`tick ${w.tick} door ${id} ${b?.mode} ${JSON.stringify(b?.settings)} events ${batch.map((e) => e.type).filter((t) => /Alert|Building|Lever|Mechanism/.test(t)).join(',')}`);
            }
          }
          for (const e of batch) {
            if (e.type === 'AlertChanged') log(`tick ${w.tick} alert ${String(e['from'])} -> ${String(e['to'])}`);
            if (e.type === 'BuildingStateChanged') {
              const id = Number(e['id']);
              const f = state.fortress;
              const name = id === f.gateDoorId ? 'gate1' : id === f.gateDoorId2 ? 'gate2' : (f.innerDoorIds ?? []).includes(id) ? 'inner' : id === state.drawbridgeId ? 'bridge' : 'other';
              log(`tick ${w.tick} building ${id} ${name} ${String(e['state'])}`);
            }
            if (e.type === 'FortressShutOut') log(`tick ${w.tick} FortressShutOut ${JSON.stringify(e)}`);
          }
        });
      },
      watch: (w, state) => {
        if (w.tick < FROM || w.tick - last < EVERY) return;
        last = w.tick;
        const ent = w.game.world.entities;
        const jobs = w.readers.of<JobsReader>('11');
        const dw = w.readers.of<DwarvesReader>('10');
        const b14 = w.readers.of<BuildingsReader>('14');
        const def = w.readers.of<{ retreatTile(id: number): number }>('19');
        const f = state.fortress;
        const door = (id: number): string => { const b = id === 0 ? undefined : b14.get(id); return b === undefined ? '-' : `${b.mode ?? '?'}/${b.state}`; };
        const tile = (t: number): string => t < 0 ? String(t) : `${w.map.xOf(t)},${w.map.yOf(t)},${w.map.zOf(t)}`;
        log(`tick ${w.tick} day ${Math.floor(w.tick / TICKS_PER_DAY) + 1} alert ${w.game.world.fortress.alert} gate ${door(f.gateDoorId)} ${door(f.gateDoorId2)} inner ${(f.innerDoorIds ?? []).map(door).join(' ')} bridge ${door(state.drawbridgeId)} letIn ${String(f.lettingIn)} unsheltered ${dw.unsheltered().join(',')}`);
        for (const d of fortressDwarves(w)) {
          const pos = ent.get(d, C.Position);
          if (pos === undefined) continue;
          const t = w.index(pos.x, pos.y, pos.z);
          const brain = ent.get(d, C.Brain);
          const job = jobs.forWorker(d);
          const duty = ent.get(d, C.Soldier)?.onDuty === true;
          log(`  ${d} at ${pos.x},${pos.y},${pos.z}${w.map.hasFlag(t, TileFlag.Outdoor) ? ' out' : ' in'} ${brain?.behavior}/${brain?.activity} tgt ${tile(brain?.targetTile ?? -1)} job ${job === undefined ? '-' : `${jobs.typeOf(job.id)}/p${job.priority}`} duty ${duty} retreat ${duty ? '-' : tile(def.retreatTile(d))}`);
        }
      },
    });
  }, 3_600_000);
});
