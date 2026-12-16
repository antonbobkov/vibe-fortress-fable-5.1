/**
 * T-1259's probe: do cavern monsters wander on a fresh game? Play-test 17 saw all 19 of a three-year
 * save's cavern monsters stand on one tile for 20+ days, `wander` with no path.
 *
 * For each seed: the three-year fortress's world, freshly generated with the real embark, every cavern
 * monster woken as its cavern's breach wakes it (`wakeCavernMonsters`), then `PROBE_DAYS` days played
 * with no command. Each monster's tile is sampled every 60 ticks. One line per monster: its species and
 * cavern, the size of its walkable pocket (tiles of its walker label on its level), the tiles it stood
 * on and how far it went; and per seed, how many monsters in a pocket of more than one tile never moved.
 * Writes `out/t1259/<seed>.jsonl`.
 *
 * Run on GitHub: `gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1259_cavern_wander_probe.test.ts`.
 * Not part of `npm test`.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { wakeCavernMonsters, type CavernMonsterInfo } from '@systems/threats/caverns';
import { threeYearsWorld } from '../scenarios/three_years_fortress';

const SEEDS = (process.env['PROBE_SEEDS'] ?? 'three-years-p0-1,three-years-p2-3,three-years-p4-1').split(',');
const DAYS = Number(process.env['PROBE_DAYS'] ?? '10');
const SAMPLE = 60;

interface Track { species: string; tier: number; start: number; tiles: Set<number>; far: number; pocket: number }

function probe(seed: string): void {
  const peril = Number(/-p(\d)-/.exec(seed)?.[1] ?? '0');
  const w = threeYearsWorld(seed, peril);
  w.step(1);
  const info = (w.game.world.scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, CavernMonsterInfo> }).monsterInfo;
  for (const tier of [1, 2, 3]) wakeCavernMonsters(w.game.world, tier, info);
  const map = w.map;
  const pathing = w.readers.pathing;
  const tracks = new Map<EntityId, Track>();
  const tileOf = (id: EntityId): number => {
    const p = w.game.world.entities.get(id, C.Position);
    return p === undefined ? -1 : map.index(p.x, p.y, p.z);
  };
  for (const [id, m] of info) {
    const at = tileOf(id);
    if (at < 0 || m.tier <= 0) continue;
    const label = pathing.labelOf(at, 'walker');
    let pocket = 0;
    const z = map.zOf(at);
    if (label !== 0) for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1) if (pathing.labelOf(map.index(x, y, z), 'walker') === label) pocket += 1;
    tracks.set(id, { species: m.species, tier: m.tier, start: at, tiles: new Set([at]), far: 0, pocket });
  }
  for (let t = 0; t < DAYS * TICKS_PER_DAY; t += SAMPLE) {
    w.step(SAMPLE);
    for (const [id, tr] of tracks) {
      if (!w.game.world.entities.alive(id)) continue;
      const at = tileOf(id);
      if (at < 0) continue;
      tr.tiles.add(at);
      const d = Math.max(Math.abs(map.xOf(at) - map.xOf(tr.start)), Math.abs(map.yOf(at) - map.yOf(tr.start)), Math.abs(map.zOf(at) - map.zOf(tr.start)));
      if (d > tr.far) tr.far = d;
    }
  }
  const lines: string[] = [];
  let roomy = 0;
  let still = 0;
  for (const [id, tr] of tracks) {
    const H = w.game.world.entities.get(id, C.Hostile);
    const row = { seed, id, species: tr.species, cavern: tr.tier, pocket: tr.pocket, tilesVisited: tr.tiles.size, farthest: tr.far,
      state: H?.behaviorState ?? 'dead', walkTarget: w.game.world.services.movement?.walkTarget(id) ?? -1 };
    lines.push(JSON.stringify(row));
    console.log(`[t1259_probe] ${JSON.stringify(row)}`);
    if (tr.pocket > 1) {
      roomy += 1;
      if (tr.tiles.size === 1) still += 1;
    }
  }
  console.log(`[t1259_summary] ${JSON.stringify({ seed, days: DAYS, monsters: tracks.size, inPocketOver1: roomy, neverMoved: still })}`);
  mkdirSync('out/t1259', { recursive: true });
  writeFileSync(`out/t1259/${seed}.jsonl`, `${lines.join('\n')}\n`);
}

describe('T-1259 probe: cavern monsters wander on a fresh game', () => {
  for (const seed of SEEDS) {
    it(`probe ${seed}`, () => probe(seed), 3_600_000);
  }
});
