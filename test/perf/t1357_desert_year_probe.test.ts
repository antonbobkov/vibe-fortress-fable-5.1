/**
 * T-1356 to T-1361's probe: play-test 26's desert start (seed `deep-8980-1`, Crackmoor, region 477)
 * played for one year with the default embark and a small scripted player that does what the
 * play-tester did for drink: a still by the wagon with a standing brew order, every wild plant
 * gathered, and a stair from the surface by the wagon down to cavern one's nearest lake, through
 * solid rock. Prints the deaths by cause and the drinks by kind, as JSON lines, for a before and
 * after comparison (run it on the base and on the branch).
 *
 * `gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1357_desert_year_probe.test.ts`
 */
import { it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { contentRegistry } from '@content/loader';
import { TICKS_PER_DAY, WORLD_SIZE_STANDARD } from '@core/constants';
import { FluidType, TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { localMapSpec } from '@systems/embark/spec';
import { generate } from '@systems/worldgen';
import { command } from '../scenarios/script-commands';
import { TestWorld } from '../scenarios/test-world';

const SEED = 'deep-8980-1';
const REGION = 477;
const DAYS = Number(process.env['T1357_DAYS'] ?? 4 * 28);

it('T-1357 desert year probe: deaths and drinks on Crackmoor', () => {
  const registry = contentRegistry();
  const world = generate(SEED, WORLD_SIZE_STANDARD, registry);
  const spec = localMapSpec(world, REGION, registry);
  const w = new TestWorld({ seed: SEED, world: 'local', spec, embark: 'default' });
  const map = w.map;
  const wagon = w.game.arrival?.wagon as { x: number; y: number; z: number };
  const solid = (i: TileIndex): boolean => map.kindAt(i) === TileKind.Wall;

  // A still on a dry floor near the wagon, and a standing brew order.
  let still = 0;
  for (let r = 3; r < 12 && still === 0; r += 1) {
    for (let dy = -r; dy <= r && still === 0; dy += 1) {
      for (let dx = -r; dx <= r && still === 0; dx += 1) {
        const at = w.index(wagon.x + dx, wagon.y + dy, wagon.z);
        if (map.kindAt(at) !== TileKind.Floor) continue;
        try { still = w.build('still', at, 'sand'); } catch { still = 0; }
      }
    }
  }
  w.step(1);
  if (still !== 0) {
    command(w, { type: 'AddWorkOrder', workshopId: still, order: { recipeId: 'brew', mode: 'once', remaining: 200, priority: 5 } });
  }

  // Every surface shrub gathered.
  const shrubs: TileIndex[] = [];
  for (let y = 0; y < map.h; y += 1) {
    for (let x = 0; x < map.w; x += 1) {
      for (let z = map.d - 1; z > 0; z -= 1) {
        const i = map.index(x, y, z);
        const kind = map.kindAt(i);
        if (kind === TileKind.Open) continue;
        if (kind === TileKind.Shrub && (map.flagsAt(i) & TileFlag.Outdoor) !== 0) shrubs.push(i);
        break;
      }
    }
  }
  if (shrubs.length > 0) command(w, { type: 'Designate', kind: 'gather', tiles: shrubs, priority: 4 });

  // The nearest cavern lake below: a stair column solid from the surface down to a level where a
  // side neighbour is a dry cavern floor beside water, so the stair opens into the cavern by the lake.
  let stair: { x: number; y: number; zTop: number; zBottom: number } | null = null;
  let best = Number.POSITIVE_INFINITY;
  const besideWater = (x: number, y: number, z: number): boolean => {
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const n = map.index(x + dx, y + dy, z);
      if (map.fluidTypeAt(n) === FluidType.Water && map.fluidLevelAt(n) > 0) return true;
    }
    return false;
  };
  for (let z = wagon.z - 4; z > 2 && stair === null; z -= 1) {
    for (let y = 3; y < map.h - 3; y += 1) {
      for (let x = 3; x < map.w - 3; x += 1) {
        const top = map.columnSurfaceZ(x, y);
        if (top <= z + 1) continue;
        let ok = true;
        for (let zz = z; zz < top && ok; zz += 1) if (!solid(map.index(x, y, zz))) ok = false;
        if (!ok) continue;
        let opens = false;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const n = map.index(x + dx, y + dy, z);
          if (map.kindAt(n) === TileKind.Floor && map.fluidLevelAt(n) === 0 && besideWater(x + dx, y + dy, z)) opens = true;
        }
        const d = Math.max(Math.abs(x - wagon.x), Math.abs(y - wagon.y));
        if (opens && d < best) { best = d; stair = { x, y, zTop: top, zBottom: z }; }
      }
    }
    if (best < Number.POSITIVE_INFINITY) break;
  }
  if (stair !== null) command(w, { type: 'DesignateStairwell', ...stair, priority: 4 });

  const start = [...(w.game.arrival?.dwarves ?? [])];
  const startSet = new Set(start);
  // Day by day: when each founder died and of what, and the days drink and water were last drunk.
  const died: { day: number; cause: string }[] = [];
  let seenDeaths = 0;
  let alcohol = 0;
  let water = 0;
  let lastAlcoholDay = -1;
  let firstWaterDay = -1;
  let lastWaterDay = -1;
  for (let day = 0; day < DAYS; day += 1) {
    w.step(TICKS_PER_DAY);
    const deathsNow = w.events('CreatureDied');
    for (const e of deathsNow.slice(seenDeaths)) if (startSet.has(Number(e['id']))) died.push({ day: day + 1, cause: String(e['cause'] ?? 'unknown') });
    seenDeaths = deathsNow.length;
    const a = w.events('DrankAlcohol').length;
    if (a > alcohol) lastAlcoholDay = day + 1;
    alcohol = a;
    const wa = w.events('DrankWater').length;
    if (wa > water) { lastWaterDay = day + 1; if (firstWaterDay < 0) firstWaterDay = day + 1; }
    water = wa;
  }

  const deaths: Record<string, number> = {};
  for (const e of w.events('CreatureDied')) {
    if (!startSet.has(Number(e['id']))) continue;
    const cause = String(e['cause'] ?? 'unknown');
    deaths[cause] = (deaths[cause] ?? 0) + 1;
  }
  const count = (type: Parameters<TestWorld['events']>[0]): number => w.events(type).length;
  const result = {
    probe: 't1357_desert_year', seed: SEED, region: REGION, biome: spec.biome, days: DAYS,
    wagon, still: still !== 0, shrubs: shrubs.length, stair,
    died, lastAlcoholDay, firstWaterDay, lastWaterDay,
    dwarves: start.length, alive: start.filter((id) => w.game.world.entities.alive(id)).length, deaths,
    drankWater: count('DrankWater'), drankAlcohol: count('DrankAlcohol'), drankFromPlant: count('DrankFromPlant'),
    brewed: w.events('ItemCrafted').filter((e) => e['recipeId'] === 'brew').length,
    starving: w.events('Starving').filter((e) => e['need'] === 'thirst').length,
  };
  console.log(`T1357PROBE ${JSON.stringify(result)}`);
  mkdirSync('out', { recursive: true });
  writeFileSync('out/t1357-desert-year.json', `${JSON.stringify(result, null, 1)}\n`);
}, 3_600_000);
