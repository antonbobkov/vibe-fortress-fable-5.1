/**
 * T-921 interactive demo: the showcase, a representative set of the new art placed where the demo
 * shows it, by direct setup on the loaded game (none of it is the game's own play):
 *
 * - beside the tower, the new buildings (archery target, beehive, rune circle, drying rack, cage,
 *   lever, spike traps, nest box), a row of items drawn by their rows, and two crops, pumpkin and
 *   barley, at each of their four stages;
 * - a bear, a boar and a wolf roaming the woods, and a giant cave spider in the mine below.
 *
 * The buildings, items and crops go on the copy of the game the scene is exported from; the
 * creatures are added to the recording, as the battle's are.
 */

import type { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { BuildingsSystem } from '@systems/buildings';
import { OWN_BUILDINGS_NEW, OWN_ITEMS } from '../assets';
import { project } from '../iso';
import type { SceneInfo, Tower } from '../scene';
import { drawCreature } from '../sprites';
import type { CreatureInfo } from '../world-model';
import { TestWorld } from '../../../scenarios/test-world';
import type { SpriteBank } from './atlas';
import type { DemoRecording, DemoScene } from './export';

/** Free level ground near (cx, cy): a grass or bare floor at the surface with nothing on it. */
function freeTiles(game: HeadlessGame, cx: number, cy: number, z: number, n: number, taken: Set<number>): number[] {
  const map = game.map;
  const zones = game.world.readers.of<{ zoneAt(i: number): number }>('14');
  const out: number[] = [];
  for (let r = 0; r < 14 && out.length < n; r += 1) {
    for (let y = cy - r; y <= cy + r && out.length < n; y += 1) for (let x = cx - r; x <= cx + r && out.length < n; x += 1) {
      if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r || x < 1 || y < 1 || x >= map.w - 1 || y >= map.h - 1) continue;
      const i = map.index(x, y, z);
      if (taken.has(i) || map.kindAt(i) !== TileKind.Floor || map.columnSurfaceZ(x, y) !== z) continue;
      if (map.kindAt(map.index(x, y, z - 1)) !== TileKind.Wall || map.buildingAtTile(i) !== 0 || map.hasFlag(i, TileFlag.Constructed) || zones.zoneAt(i) !== 0) continue;
      if (game.world.readers.entities.at(i).length > 0) continue;
      taken.add(i);
      out.push(i);
    }
  }
  return out;
}

/** Place the new buildings, items and crops; returns how many of each went down. */
export function addShowcase(game: HeadlessGame, info: SceneInfo, tower: Tower): { buildings: number; items: number; crops: number } {
  const map = game.map;
  const z = info.z;
  const taken = new Set<number>();
  const tw = new TestWorld({ seed: 't921-showcase' });
  tw.replaceGame(game);
  const materials = game.registry.table<{ id: string }>('materials');
  const mat = (...ids: string[]): string => ids.find((id) => materials.has(id)) ?? (materials.rows[1] as { id: string }).id;
  const system = game.world.scheduler.byId('14') as BuildingsSystem;
  let buildings = 0, items = 0, crops = 0;
  // The buildings in a loose row east of the tower.
  const spots = freeTiles(game, tower.x0 + tower.size + 3, tower.y0 + 2, z, OWN_BUILDINGS_NEW.length * 3, taken);
  let k = 0;
  for (const type of OWN_BUILDINGS_NEW) {
    while (k < spots.length) {
      const at = spots[k] as number;
      k += 2;
      let id = 0;
      const r = system.buildings.place({ type: 'PlaceBuilding', buildingType: type, origin: at, orientation: 0, materialChoice: mat('oak', 'pine', 'granite') }, (placed) => { id = placed; });
      if (!r.ok) continue;
      system.completeNow(id, materials.index(mat('oak', 'pine', 'granite')), 0);
      buildings += 1;
      break;
    }
  }
  // The items, one to a tile, south of the tower.
  const metal = mat('iron', 'copper'), gold = mat('gold', 'silver', 'iron'), wood = mat('oak', 'pine'), gem = mat('amethyst', 'emerald');
  const itemTiles = freeTiles(game, tower.x0 + 2, tower.y0 + tower.size + 3, z, OWN_ITEMS.length, taken);
  OWN_ITEMS.forEach((type, n) => {
    const at = itemTiles[n];
    if (at === undefined) return;
    const m = ['crown', 'ring'].includes(type) ? gold : ['rough_gem', 'cut_gem'].includes(type) ? gem
      : ['bow', 'bag', 'bucket', 'quiver', 'totem', 'rope', 'powder_keg', 'mug'].includes(type) ? wood : metal;
    try {
      tw.spawnItem(type, m, at);
      items += 1;
    } catch {
      // An item the spawn API refuses is left out.
    }
  });
  // Two crops at each stage, south-east of the tower.
  const cropTiles = freeTiles(game, tower.x0 + tower.size + 4, tower.y0 + tower.size + 3, z, 8, taken);
  ['pumpkin', 'barley'].forEach((sp, row) => {
    for (let stage = 0; stage < 4; stage += 1) {
      const at = cropTiles[row * 4 + stage];
      if (at === undefined) continue;
      try {
        tw.plantCrop(at, sp, stage);
        crops += 1;
      } catch {
        // A species the plants table lacks is left out.
      }
    }
  });
  void map;
  return { buildings, items, crops };
}

/** Add the roaming beasts and the cave spider to the recording (positions every frame). */
export function stageWildlife(scene: DemoScene, rec: DemoRecording, bank: SpriteBank): void {
  const N = rec.frames;
  const base = rec.creatures.length;
  const ground = (x: number, y: number): number => scene.ground[y * scene.w + x] ?? scene.surfaceZ;
  const [tx0, ty0] = scene.tower;
  // Find a dug floor in the mine level for the spider: the first floor two levels under the halls.
  let spider: [number, number, number] = [scene.gate[0], scene.gate[1], scene.hallZ - 2];
  const z2 = scene.hallZ - 2;
  outer: for (let y = 0; y < scene.h; y += 1) for (let x = 0; x < scene.w; x += 1) {
    const i = (z2 - scene.zLo) * scene.w * scene.h + y * scene.w + x;
    if (scene.kinds[i] === TileKind.Floor.toString(36) && Math.abs(x - scene.gate[0]) + Math.abs(y - scene.gate[1]) > 6) { spider = [x, y, z2]; break outer; }
  }
  const beasts: { species: string; name: string; what: string; cls: 'wild' | 'hostile'; at: (f: number) => [number, number, number] }[] = [
    { species: 'bear', name: 'a bear', what: 'bear, wild (added by the mock)', cls: 'wild', at: (f) => roam(Math.max(3, tx0 - 4), Math.min(scene.h - 4, ty0 + 12), 3, f, 0.013) },
    { species: 'boar', name: 'a boar', what: 'boar, wild (added by the mock)', cls: 'wild', at: (f) => roam(Math.max(3, tx0 + 2), Math.min(scene.h - 4, ty0 + 18), 3, f, 0.021) },
    { species: 'wolf', name: 'a wolf', what: 'wolf, wild (added by the mock)', cls: 'wild', at: (f) => roam(Math.min(scene.w - 4, tx0 + 10), Math.min(scene.h - 4, ty0 + 20), 4, f, 0.03) },
    { species: 'giant_cave_spider', name: 'a giant cave spider', what: 'giant cave spider, a cave monster (added by the mock)', cls: 'wild', at: (f) => [spider[0] + Math.round(Math.sin(f * 0.05)), spider[1], spider[2]] },
  ];
  function roam(cx: number, cy: number, rad: number, f: number, speed: number): [number, number, number] {
    const x = Math.max(1, Math.min(scene.w - 2, Math.round(cx + Math.cos(f * speed * 6) * rad)));
    const y = Math.max(1, Math.min(scene.h - 2, Math.round(cy + Math.sin(f * speed * 4.3) * rad * 0.7)));
    return [x, y, ground(x, y)];
  }
  beasts.forEach((b, k) => {
    const info: CreatureInfo = { id: 920000 + k, cls: b.cls, species: b.species, size: 100, color: 0x7a6a5a, soldier: false, asleep: false, down: false, child: false };
    rec.creatures.push({ name: b.name, what: b.what, cls: b.cls, sprite: bank.draw(`beast|${b.species}`, (r, p) => { const m = project(p, 0.5, 0.5, 0); drawCreature(r, info, m.x, m.y); }) });
  });
  const pos: number[] = [];
  for (let f = 0; f < N; f += 1) {
    for (let c = 0; c < base; c += 1) pos.push(rec.pos[(f * base + c) * 3] as number, rec.pos[(f * base + c) * 3 + 1] as number, rec.pos[(f * base + c) * 3 + 2] as number);
    for (const b of beasts) pos.push(...b.at(f));
  }
  rec.pos.length = 0;
  for (const v of pos) rec.pos.push(v);
}

/** Creatures in the scene that wear or hold gear (for the coverage line). */
export function geared(game: HeadlessGame): number {
  let n = 0;
  for (const id of game.world.entities.with(C.Equipment)) {
    const e = game.world.entities.get(id, C.Equipment);
    if (e !== undefined && (e.weapon !== 0 || e.armor.head !== 0 || e.armor.body !== 0 || e.shield !== 0)) n += 1;
  }
  return n;
}
