/**
 * 24 § Input model, The way down: what lies under the cursor while the Stairs tool is held, level by
 * level down to the first floor, as far as the hall has seen it. It reads one column of the map, and
 * of a tile nobody has seen it says only that.
 */

import { FLUID_TYPE_BIT, TileFlag, TileKind } from '@core/map3d';
import type { MapReader } from '@core/readers';
import type { Registry } from '@core/registry';
import { cavernOver } from '@systems/terrain/api';
import type { Strings } from './strings';

/** What a tile of the column is: a `ui.column.*` word; `end` is ground to stand on, where the column stops. */
interface ColumnTile {
  readonly word: string;
  readonly end: boolean;
}

function columnTile(map: MapReader, registry: Registry, i: number, over: number): ColumnTile {
  if ((map.flagsAt(i) & TileFlag.Discovered) === 0) return { word: 'unseen', end: false };
  const kind = map.kindAt(i);
  const fluid = map.fluidLevelAt(i) === 0 ? '' : (map.fluidAt(i) & FLUID_TYPE_BIT) !== 0 ? 'magma' : 'water';
  if (kind === TileKind.Open) return { word: fluid === '' ? 'air' : fluid, end: false };
  if (kind === TileKind.Wall) {
    if ((map.flagsAt(i) & TileFlag.Constructed) !== 0) return { word: 'wall', end: false };
    return { word: registry.table<{ id: string; class?: string }>('materials').byIndex(map.materialAt(i))?.class === 'soil' ? 'soil' : 'rock', end: false };
  }
  if (fluid !== '') return { word: `floor_${fluid}`, end: true };
  if (kind === TileKind.StairsUp || kind === TileKind.StairsDown || kind === TileKind.StairsUpDown) return { word: 'stairs', end: true };
  if (kind === TileKind.Ramp) return { word: 'ramp', end: true };
  if (kind === TileKind.Tree) return { word: 'tree', end: true };
  if (kind === TileKind.Boulder) return { word: 'boulder', end: true };
  if (kind === TileKind.Fortification) return { word: 'fortification', end: true };
  // A cave's floor has the cave's air over it; a room dug as deep has rock.
  const aired = (map.flagsAt(over) & TileFlag.Discovered) !== 0 && map.kindAt(over) === TileKind.Open;
  return { word: aired && cavernOver(map, i) !== 0 ? 'cave_floor' : 'floor', end: true };
}

/** "Below: rock to z19, open air z18, cave floor z17.", or "Below: not seen yet."; '' at the bottom of the map. */
export function stairColumn(map: MapReader, registry: Registry, strings: Strings, x: number, y: number, z: number): string {
  const runs: { word: string; top: number; bottom: number }[] = [];
  for (let k = z - 1; k >= 0; k -= 1) {
    const last = runs[runs.length - 1];
    const tile = columnTile(map, registry, map.index(x, y, k), map.index(x, y, k + 1));
    if (last?.word === tile.word) last.bottom = k;
    else runs.push({ word: tile.word, top: k, bottom: k });
    if (tile.end) break;
  }
  if (runs.length === 0) return '';
  const parts = runs.map((run, n) => {
    const what = strings.get(`ui.column.${run.word}`);
    // Nothing is seen from here down: no level is named, for none is known.
    if (run.word === 'unseen' && n === runs.length - 1) return what;
    if (run.top === run.bottom) return strings.get('ui.column.one', { what, z: run.top });
    return n === 0 ? strings.get('ui.column.to', { what, z: run.bottom }) : strings.get('ui.column.from_to', { what, top: run.top, z: run.bottom });
  });
  return strings.get('ui.column.below', { list: parts.join(', ') });
}
