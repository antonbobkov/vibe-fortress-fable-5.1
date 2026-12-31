/**
 * What the Hollow Maw or the magma wyrm costs a played hall once it breaks a door (18 § The Deep, Behind a shut door). Observation only; not part of
 * `npm test`. No played save has one at a door, so the probe makes the place: a passage in the rock beside the hall, on the hearth's own level, some
 * twelve steps from the hearth, behind a locked granite door that is its only way.
 *
 *   gh workflow run measure.yml --ref <branch with the saves> -f suite=cases -f file=test/perf/deep_break_in_probe.test.ts -f max_parallel=8 \
 *     -f cases='["BREAK_IN=<save>:<monster>:<answer>:<plays>[,…]"]'
 *
 * `save` is a file of `BREAK_IN_DIR` (`test/perf/deep-saves`), without its ending. `monster`: `none`, `hollow_maw` or `magma_wyrm`. `answer`: `none`,
 * nobody at the screen; `stand`, at `HollowAtDoor` the Hearth alert and every squad active and posted behind that door, until the monster is dead.
 * Each play begins 37 ticks later than the one before. One JSON row a play in `out/break-in.jsonl`.
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsSystem } from '@systems/buildings';
import type { BuildingsReader } from '@systems/buildings/reader';

const CASES = (process.env['BREAK_IN'] ?? '').split(',').filter((c) => c !== '');
const DIR = process.env['BREAK_IN_DIR'] ?? 'test/perf/deep-saves';
const DAYS = Number(process.env['BREAK_IN_DAYS'] ?? 8);
const FROM_HEARTH = 12;

async function play(one: string, k: number): Promise<Record<string, unknown>> {
  const [save, monster, answer] = one.split(':') as [string, string, string];
  const { game } = await loadGame(new Uint8Array(readFileSync(`${DIR}/${save}.deepholm`)), { now: () => 0 });
  const { world } = game;
  const { map } = world;
  const ent = world.entities;
  const kinds = game.registry.table<{ id: string }>('creatures');
  const buildings = world.readers.of<BuildingsReader>('14');
  const { pathing } = world.readers;
  const folk = (): EntityId[] => ent.with(C.Brain, C.Position).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress');
  const squads = [...ent.with(C.Squad)];
  const soldiers = new Set<EntityId>(squads.flatMap((s) => [...ent.get(s, C.Squad)!.members]));
  for (let i = 0; i < 37 * k; i += 1) game.step();

  // The hearth's own level, through its doors and by no stair, and the steps to each tile.
  const hearth = buildings.get(buildings.hearth())?.footprint[0] ?? -1;
  const steps = pathing.searchEdges('walker');
  const far = new Map<TileIndex, number>([[hearth, 0]]);
  const queue = [hearth];
  for (let i = 0; i < queue.length; i += 1) steps(queue[i]!, (t) => { if (!far.has(t) && map.zOf(t) === map.zOf(hearth)) { far.set(t, far.get(queue[i]!)! + 1); queue.push(t); } });
  const wall = (x: number, y: number, z: number): boolean => map.inBounds(x, y, z) && map.kindAt(map.index(x, y, z)) === TileKind.Wall && !buildings.at(map.index(x, y, z));
  let place: { door: TileIndex; dx: number; dy: number; steps: number } | null = null;
  for (const [t, n] of far) {
    if (map.kindAt(t) !== TileKind.Floor || buildings.at(t) || (place !== null && Math.abs(n - FROM_HEARTH) >= Math.abs(place.steps - FROM_HEARTH))) continue;
    const { x, y, z } = map.unpack(t);
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) {
      let clear = true;
      for (let along = 1; along <= 6 && clear; along += 1) for (let side = -1; side <= 1 && clear; side += 1) clear = wall(x + dx * along + dy * side, y + dy * along + dx * side, z);
      if (clear) place = { door: map.index(x + dx, y + dy, z), dx, dy, steps: n };
    }
  }
  if (place === null) return { save, monster, answer, k, place: 'none' };
  const d = map.unpack(place.door);
  const at = (along: number, side: number): TileIndex => map.index(d.x + place!.dx * along + place!.dy * side, d.y + place!.dy * along + place!.dx * side, d.z);
  const dug = [0, 1, 2, 3, 4].map((along) => at(along, 0));
  for (const t of dug) { map.setKind(t, TileKind.Floor, map.materialAt(t)); map.setFlag(t, TileFlag.Discovered, true); }
  const system = world.scheduler.byId('14') as BuildingsSystem;
  const put = world.applyCommand({ type: 'PlaceBuilding', buildingType: 'door', origin: place.door, orientation: 0, materialChoice: 'granite' } as never);
  if (!put.ok) return { save, monster, answer, k, place: put.reason };
  const door = system.lastPlacedBuilding;
  system.completeNow(door, game.registry.table('materials').index('granite'), 0);
  world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'locked' } as never);
  game.step();
  let foe = 0;
  if (monster !== 'none') {
    foe = world.services.spawn.creature(kinds.index(monster), at(4, 0), 'deep');
    world.emit({ type: 'SummonTurned', id: foe } as unknown as GameEvent);
  }

  const from = world.calendar.tick;
  const hour = (): number => Math.round((world.calendar.tick - from) / 50);
  const row = { save, monster, answer, k, steps: place.steps, before: folk().length, soldiers: soldiers.size, told: [] as unknown[], broken: [] as unknown[], dead: 0, deadSoldiers: 0, byFoe: 0, foeDead: -1, alive: 0, hurt: 0, end: '' };
  const hitBy = new Map<number, number>();
  let order: TileIndex | null = null;
  let sent = false;
  world.onEvents((events: readonly GameEvent[]) => {
    for (const e of events) {
      if (e.type === 'DoorBroken') row.broken.push([hour(), e['material']]);
      else if (e.type === 'AttackResolved' && e['outcome'] === 'hit') hitBy.set(Number(e['defenderId']), Number(e['attackerId']));
      else if (e.type === 'HollowAtDoor') {
        row.told.push([hour(), e['how'], e['material'], Math.round(Number(e['ticks']) / 50)]);
        if (answer === 'stand' && !sent) { sent = true; order = Number(e['tile']); }
      } else if (e.type === 'CreatureDied') {
        const id = Number(e['id']);
        if (id === foe) row.foeDead = hour();
        else if (e['faction'] === 'fortress' && kinds.byIndex(Number(e['species']))?.id === 'dwarf') {
          row.dead += 1;
          if (soldiers.has(id)) row.deadSoldiers += 1;
          if (foe !== 0 && hitBy.get(id) === foe) row.byFoe += 1;
        }
      }
    }
  });
  const until = from + DAYS * TICKS_PER_DAY;
  let calm = false;
  while (world.calendar.tick < until) {
    game.step();
    if (order !== null) {
      order = null;
      // Three steps in front of the door, on the hall's side.
      let post = at(-1, 0);
      for (let n = 2; n <= 3; n += 1) if (far.has(at(-n, 0)) && pathing.passable(at(-n, 0), 'walker')) post = at(-n, 0); else break;
      world.applyCommand({ type: 'SetAlert', level: 'hearth' });
      for (const squadId of squads) {
        world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' } as never);
        world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'station', tile: post } } as never);
      }
    }
    if (sent && !calm && !ent.alive(foe)) { calm = true; world.applyCommand({ type: 'SetAlert', level: 'calm' }); }
  }
  row.alive = folk().length;
  row.hurt = folk().filter((id) => { const b = ent.get(id, C.Body); return b !== undefined && b.blood < b.maxBlood * 0.9; }).length;
  const h = foe !== 0 && ent.alive(foe) ? ent.get(foe, C.Hostile) : undefined;
  row.end = h === undefined ? '' : h.way === undefined ? h.behaviorState : h.way.door === 0 ? 'no way' : h.breakingDoorId !== 0 ? 'breaking' : 'at door';
  return row;
}

describe.skipIf(CASES.length === 0)('a break-in of the Deep', () => {
  for (const one of CASES) {
    it(one, async () => {
      mkdirSync('out', { recursive: true });
      for (let k = 0; k < Number(one.split(':')[3] ?? 1); k += 1) {
        const row = await play(one, k);
        appendFileSync('out/break-in.jsonl', `${JSON.stringify(row)}\n`);
        console.log(JSON.stringify(row));
      }
    }, 100_000_000);
  }
});
