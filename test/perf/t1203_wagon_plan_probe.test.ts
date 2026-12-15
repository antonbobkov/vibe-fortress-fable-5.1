/**
 * T-1203's probe: where the three-year script lays its fortress out round the wagon on the sweep's
 * twenty seeds and defence_seeds' eight: the wagon, the gate stair the plan picked, the gate the
 * plan picked from the old edge site (before T-1203), the bedroom plans that fit, and the haul from
 * the wagon to the surface stockpile; a map of the surface after the opening is written to
 * `out/t1203/<seed>.txt`. On GitHub: `measure.yml -f suite=perf -f file=test/perf/t1203_wagon_plan_probe.test.ts`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { edgeSite } from '@systems/embark/edge-site';
import type { TerrainReader } from '@systems/terrain/reader';
import { setupThreeYearsFortress, threeYearsWorld } from '../scenarios/three_years_fortress';
import type { TestWorld } from '../scenarios/test-world';
import { DEFENCE_YEAR_SEEDS } from './defence_year_seeds';

/** The gate the plan chose before T-1203: the window x 28..35, y 8..13, nearest the old edge site + 6. */
function oldGate(w: TestWorld): { x: number; y: number } | null {
  const site = edgeSite(w.map, w.readers.of<TerrainReader>('03').spec()?.arrivalEdge ?? 'n', false);
  if (site === null) return null;
  const z = site.z;
  let best: { x: number; y: number; d: number } | null = null;
  for (let y = 8; y <= 13; y += 1) for (let x = 28; x <= 35; x += 1) {
    let usable = true;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const kind = w.map.kindAt(w.index(x + dx, y + dy, z));
      if (kind !== TileKind.Floor && kind !== TileKind.Tree) usable = false;
    }
    for (const dy of [-2, 2]) {
      const kind = w.map.kindAt(w.index(x, y + dy, z));
      if (kind !== TileKind.Floor && kind !== TileKind.Tree) usable = false;
    }
    const d = Math.abs(x - site.x - 6) + Math.abs(y - site.y - 6);
    if (usable && (best === null || d < best.d || (d === best.d && (y < best.y || (y === best.y && x < best.x))))) best = { x, y, d };
  }
  return best;
}

const ZONE_MARK: Record<string, string> = { stockpile: 's', farm_plot: 'f', pasture: 'p', meeting_area: 'm', gather: 'g' };

function probe(seed: string, peril: number, relief: 0 | 1): void {
  const w = relief === 0 ? threeYearsWorld(seed, peril, 'none', 0) : threeYearsWorld(seed, peril);
  const wagon = w.game.arrival!.wagon;
  const before = oldGate(w);
  const oldZ = edgeSite(w.map, 'n', false)?.z ?? -1;
  let oldPile = 0;
  if (before !== null) for (let y = before.y - 2; y <= before.y + 3; y += 1) for (let x = before.x - 11; x <= before.x - 4; x += 1) {
    if (x >= 1 && x < w.map.w - 1 && w.readers.of<BuildingsReader>('14').zoneTileQualifies('stockpile', w.index(x, y, oldZ))) oldPile += 1;
  }
  const state = setupThreeYearsFortress(w);
  const gate = { x: state.cx + 6, y: state.cy + 6 };
  const buildings = w.readers.of<BuildingsReader>('14');
  const pile = buildings.zone(state.surfaceStockpileId);
  const haul = pile === undefined ? -1 : Math.min(...pile.tiles.map((t) => Math.max(Math.abs(w.map.xOf(t) - wagon.x), Math.abs(w.map.yOf(t) - wagon.y)) - 1));
  const rooms = state.bedroomPlans.length;
  const levels: Record<number, number> = {};
  for (let y = 0; y < w.map.h; y += 1) for (let x = 0; x < w.map.w; x += 1) { const top = w.map.columnSurfaceZ(x, y); levels[top] = (levels[top] ?? 0) + 1; }
  console.log(`[t1203_plan] ${JSON.stringify({ seed, wagon: [wagon.x, wagon.y, wagon.z], gate: [gate.x, gate.y, state.z], oldGate: before === null ? null : [before.x, before.y], rooms, haul, pileTiles: pile?.tiles.length ?? 0, oldPile, oldZ, levels })}`);
  const lines: string[] = [`${seed}: wagon W (${wagon.x},${wagon.y},${wagon.z}), gate G (${gate.x},${gate.y}), old gate o ${before === null ? '-' : `(${before.x},${before.y})`}, rooms ${rooms}, haul ${haul}`];
  const wagonId = buildings.wagon();
  for (let y = 0; y < w.map.h; y += 1) {
    let line = '';
    for (let x = 0; x < w.map.w; x += 1) {
      const top = w.map.columnSurfaceZ(x, y);
      const t = w.index(x, y, state.z);
      let c = top === state.z ? '.' : top > state.z ? String(Math.min(9, top - state.z)) : '-';
      if (w.map.fluidLevelAt(w.index(x, y, top)) > 0) c = '~';
      else if (w.map.kindAt(t) === TileKind.Tree) c = 'T';
      const zone = buildings.zone(buildings.zoneAt(t));
      if (zone !== undefined) c = ZONE_MARK[zone.type] ?? 'z';
      const b = buildings.at(t);
      if (b !== 0) c = b === wagonId ? 'W' : 'B';
      if (before !== null && x === before.x && y === before.y) c = 'o';
      if (x === gate.x && y === gate.y) c = 'G';
      line += c;
    }
    lines.push(line);
  }
  mkdirSync('out/t1203', { recursive: true });
  writeFileSync(`out/t1203/${seed}.txt`, `${lines.join('\n')}\n`);
}

/** The sweep's twenty seeds (`three_years_seeds.test.ts`, not imported: that would play them). */
const SWEEP_SEEDS = [0, 2, 4].flatMap((peril) => Array.from({ length: peril === 4 ? 6 : 7 }, (_, i) => ({ seed: `three-years-p${peril}-${i + 1}`, peril })));

describe('T-1203 probe: the plan round the wagon', () => {
  it.each(SWEEP_SEEDS)('$seed', ({ seed, peril }) => probe(seed, peril, 1));
  it.each(DEFENCE_YEAR_SEEDS.map((seed) => ({ seed })))('$seed', ({ seed }) => probe(seed, 2, 0));
});
