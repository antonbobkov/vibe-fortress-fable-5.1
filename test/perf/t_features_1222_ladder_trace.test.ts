/**
 * The 2026-12-22 features check (trace branch, not for master): how a raider over the wall by a ladder
 * reaches the halls. From `LADDER_FROM` to `LADDER_TO` (days) of `LADDER_RUN` (`seed@shift`), every 10
 * ticks: each hostile on the map within 12 tiles of a raised ladder's landing or below the surface, its
 * tile and role; every door's mode (`mechanismState`) and whether it blocks a hostile walker; and the
 * dwarf deaths. Runs with `LADDER_TRACE=1` and `-t "ladder trace"`. Output: out/ladder-trace.jsonl.
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings/reader';
import { runThreeYearsSeed } from './three_years_seeds.test';

const RUN = /^(.+)@(\d+)$/.exec(process.env['LADDER_RUN'] ?? 'three-years-p4-3@50')!;
const FROM = Number(process.env['LADDER_FROM'] ?? 224);
const TO = Number(process.env['LADDER_TO'] ?? 226);
class Stop extends Error {}

describe('ladder trace', () => {
  it.runIf(process.env['LADDER_TRACE'] === '1')(`${RUN[1]} at shift ${RUN[2]}`, () => {
    const seed = RUN[1]!;
    const peril = Number(/-p(\d)-/.exec(seed)?.[1] ?? '4');
    const lines: string[] = [];
    const out = (o: unknown): void => { lines.push(JSON.stringify(o)); };
    try {
      runThreeYearsSeed(seed, peril, Number(RUN[2]), (w) => {
        const ent = w.game.world.entities;
        const map = w.map;
        const xyz = (t: number): number[] => [map.xOf(t), map.yOf(t), map.zOf(t)];
        const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
        const landings: number[] = [];
        let last = -1;
        let doorsWere = '';
        let surfaceZ = -1;
        w.game.world.onEvents((events) => {
          for (const e of events) {
            if (e.type === 'LadderRaised') { landings.push(Number(e['landing'])); surfaceZ = map.zOf(Number(e['landing'])); }
            if (day() < FROM) continue;
            if (['LadderRaised', 'LadderClimbed', 'LadderPushed', 'DoorBroken', 'LockPicked', 'AlertChanged', 'AlertLocksHeld', 'AlertLocksCleared', 'RaidArrived', 'RaidEnded'].includes(e.type)) out({ tick: w.tick, day: day(), event: e });
            if (e.type === 'CreatureDied' && e['species'] === w.game.registry.table('creatures').index('dwarf')) out({ tick: w.tick, death: e['id'], at: xyz(Number(e['tile'] ?? 0)), killer: e['killerId'] });
          }
          if (day() > TO) throw new Stop('over');
          if (day() < FROM || w.tick - last < 10) return;
          last = w.tick;
          const buildings = w.readers.of<BuildingsReader>('14');
          const hostiles: unknown[] = [];
          for (const id of ent.with(C.Hostile)) {
            const q = ent.get(id, C.Position);
            if (!ent.alive(id) || q === undefined) continue;
            const t = w.index(q.x, q.y, q.z);
            const near = landings.some((l) => Math.abs(map.xOf(l) - q.x) + Math.abs(map.yOf(l) - q.y) <= 12) || (surfaceZ >= 0 && q.z < surfaceZ);
            if (!near) continue;
            hostiles.push([id, ent.get(id, C.Hostile)?.role, q.x, q.y, q.z, ent.get(id, C.Brain)?.activity ?? '', map.hasFlag(t, TileFlag.Outdoor) ? 'out' : 'in']);
          }
          const doors: unknown[] = [];
          for (const id of ent.with(C.Building)) {
            const b = buildings.get(id);
            if (b === undefined || !b.typeId.includes('door')) continue;
            const t = b.footprint[0]!;
            doors.push([id, ...xyz(t), buildings.mechanismState(id), buildings.blocksMovementAt(t, 'walker', 'hostile:gloam'), b.state]);
          }
          const now = JSON.stringify(doors);
          out(now === doorsWere ? { tick: w.tick, hostiles } : { tick: w.tick, hostiles, doors });
          doorsWere = now;
        });
      });
    } catch (e) {
      if (!(e instanceof Stop)) throw e;
    }
    mkdirSync('out', { recursive: true });
    writeFileSync('out/ladder-trace.jsonl', lines.join('\n') + '\n');
    expect(lines.length).toBeGreaterThanOrEqual(0);
  }, 3 * 60 * 60_000);
});
