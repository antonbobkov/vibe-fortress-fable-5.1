/**
 * T-1887: saved halls with the Deep awake, played on with and without 18 § The Deep, Behind a shut door. Observation only; not part of `npm test`.
 *
 *   gh workflow run measure.yml --ref <branch with the saves> -f suite=cases -f file=test/perf/t1887_deep_doors_probe.test.ts -f max_parallel=8 \
 *     -f cases='["T1887=<save>:<stage>:<rule>:<answer>:<plays>[,…]"]'
 *
 * `save` is a file of `T1887_DIR` (`test/perf/deep-saves`), without its ending. `stage`: `as` as it stands, or a level 1 to 4 whose emergence is
 * brought on by one more tile of deepsilver at the hall's own base. `rule`: `on`, `off` (no look for a shut door). `answer`: `none`, nobody at the
 * screen; `stand`, at `HollowAtDoor` the Hearth alert, and every squad active and sent to the tiles behind that door. Each play brings the
 * emergence (or, with `as`, the rule) 37 ticks later than the one before. One JSON row a play in `out/deep-doors.jsonl`.
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { describe, it, vi } from 'vitest';
import { loadGame } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';

const rule = vi.hoisted(() => ({ on: true }));
vi.mock('@systems/threats/hollow-doors', async (original) => {
  const real = await original<typeof import('@systems/threats/hollow-doors')>();
  const lookForWay: typeof real.lookForWay = (...args) => (rule.on ? real.lookForWay(...args) : null);
  return { ...real, lookForWay };
});

const CASES = (process.env['T1887'] ?? '').split(',').filter((c) => c !== '');
const DIR = process.env['T1887_DIR'] ?? 'test/perf/deep-saves';
const DAYS = Number(process.env['T1887_DAYS'] ?? 8);
const PRESSURE = [0, 50, 150, 300, 500];

async function play(one: string, k: number): Promise<Record<string, unknown>> {
  const [save, stage, on, answer] = one.split(':') as [string, string, string, string];
  rule.on = on !== 'off';
  (globalThis as unknown as { T1887: unknown }).T1887 = { every: on === 'slow' ? 2 : 1, maw: on === 'maw', ...(on === 'few' ? { few: new Set<EntityId>() } : {}) };
  const { game } = await loadGame(new Uint8Array(readFileSync(`${DIR}/${save}.deepholm`)), { now: () => 0 });
  const { world } = game;
  const ent = world.entities;
  const { map } = world;
  const kinds = game.registry.table<{ id: string }>('creatures');
  const species = (id: number): string => kinds.byIndex(ent.get(id, C.Creature)?.species ?? -1)?.id ?? '';
  const folk = (): EntityId[] => ent.with(C.Brain, C.Position).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress');
  const squads = [...ent.with(C.Squad)];
  const soldiers = new Set<EntityId>(squads.flatMap((s) => [...ent.get(s, C.Squad)!.members]));
  const threats = world.scheduler.byId('18') as unknown as { deepsilverTiles: number[]; deepState: { pressure: number; level: number }; hollowBorn: Set<EntityId> };
  const buildings = world.readers.of<BuildingsReader>('14');
  /** A hall that never touched the pale metal: the lowest tile it can walk to, the farthest from its hearth, doors passed through. */
  const lowest = (): TileIndex => {
    const hearth = buildings.get(buildings.hearth())?.footprint[0] ?? -1;
    const steps = world.readers.pathing.searchEdges('walker');
    const seen = new Set<TileIndex>([hearth]);
    const queue = [hearth];
    let best = hearth;
    for (let i = 0; i < queue.length; i += 1) {
      const at = queue[i]!;
      const { x, y, z } = map.unpack(at);
      if (z <= map.zOf(best) && world.readers.pathing.passable(at, 'walker') && !buildings.at(at)) best = at;
      const push = (t: TileIndex): void => { if (!seen.has(t)) { seen.add(t); queue.push(t); } };
      steps(at, push);
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) {
        if (!map.inBounds(x + dx, y + dy, z)) continue;
        const t = map.index(x + dx, y + dy, z);
        if (buildings.doorAt(t) || (buildings.doorAt(at) && world.readers.pathing.passable(t, 'walker'))) push(t);
      }
    }
    return best;
  };
  for (let i = 0; i < 37 * k; i += 1) game.step();
  const from = world.calendar.tick;
  let at = '';
  if (stage !== 'as') {
    const level = Number(stage);
    const base = threats.deepsilverTiles.at(-1) ?? lowest();
    for (const id of [...threats.hollowBorn]) ent.destroy(id);
    at = `${map.unpack(base).x},${map.unpack(base).y},${map.unpack(base).z} joined ${world.readers.pathing.reachable(base, buildings.get(buildings.hearth())?.footprint[0] ?? 0, 'large') ? 'without a door' : 'not in the open'}`;
    threats.deepState.level = level - 1;
    threats.deepState.pressure = PRESSURE[level]! - 10;
    world.emit({ type: 'DeepsilverMined', tile: base } as unknown as GameEvent);
  }
  const row = {
    save, stage, rule: on, answer, k, before: folk().length, soldiers: soldiers.size, hollow: 0, dead: 0, deadSoldiers: 0, byHollow: 0, deadBefore: 0, animals: 0, foesDead: 0, hollowDead: 0,
    at, alive: 0, hurt: 0, told: [] as unknown[], broken: [] as unknown[], deaths: [] as unknown[], struck: 0, end: '', hollowLeft: 0,
  };
  const hitBy = new Map<number, string>();
  const born = new Set<number>(threats.hollowBorn);
  const hour = (): number => Math.round((world.calendar.tick - from) / 50);
  let sent = false;
  world.onEvents((events: readonly GameEvent[]) => {
    for (const e of events) {
      if (e.type === 'MonsterEmerged' && Array.isArray(e['ids'])) for (const id of e['ids'] as number[]) born.add(id);
      else if (e.type === 'DoorBreakAttempt') { if (born.has(Number(e['id']))) row.struck += 1; }
      else if (e.type === 'DoorBroken') row.broken.push([hour(), e['material'], map.unpack(Number(e['tile'])), e['by']]);
      else if (e.type === 'AttackResolved' && e['outcome'] === 'hit') hitBy.set(Number(e['defenderId']), born.has(Number(e['attackerId'])) ? 'hollow' : species(Number(e['attackerId'])));
      else if (e.type === 'HollowAtDoor') {
        row.told.push([hour(), e['how'], e['material'], map.unpack(Number(e['tile'])), Math.round(Number(e['ticks']) / 50)]);
        if (answer !== 'stand' || sent || e['how'] !== 'breaks') continue;
        sent = true;
        orders = { door: Number(e['tile']) };
      } else if (e.type === 'CreatureDied') {
        const id = Number(e['id']);
        const by = hitBy.get(id) ?? '';
        if (born.has(id)) row.hollowDead += 1;
        else if (e['faction'] === 'fortress') {
          if (kinds.byIndex(Number(e['species']))?.id !== 'dwarf') { row.animals += 1; continue; }
          row.dead += 1;
          if (soldiers.has(id)) row.deadSoldiers += 1;
          if (by === 'hollow') row.byHollow += 1;
          if (row.broken.length === 0) row.deadBefore += 1;
          row.deaths.push([hour(), String(e['cause']), by, soldiers.has(id)]);
        } else row.foesDead += 1;
      }
    }
  });
  let orders: { door: TileIndex } | null = null;
  const until = from + DAYS * TICKS_PER_DAY;
  while (world.calendar.tick < until) {
    game.step();
    if (orders === null) continue;
    const { door } = orders as { door: TileIndex };
    orders = null;
    // Behind the door: the side the Hollow-born do not stand on, three steps in.
    const d = map.unpack(door);
    const foe = [...threats.hollowBorn].map((id) => ent.get(id, C.Hostile)?.way?.stand ?? -1).find((t) => t >= 0) ?? door;
    const f = map.unpack(foe);
    let post = door;
    for (let n = 1; n <= 3; n += 1) {
      const x = d.x + (d.x - f.x) * n, y = d.y + (d.y - f.y) * n;
      if (!map.inBounds(x, y, d.z)) break;
      const t = map.index(x, y, d.z);
      if (!world.readers.pathing.passable(t, 'walker') || buildings.doorAt(t)) break;
      post = t;
    }
    world.applyCommand({ type: 'SetAlert', level: 'hearth' });
    for (const squadId of squads) {
      world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' } as never);
      const r = world.applyCommand({ type: 'SquadOrder', squadId, order: { kind: 'station', tile: post } } as never);
      row.told.push(['sent', squadId, r.ok ? 'ok' : r.reason, map.unpack(post)]);
    }
  }
  row.alive = folk().length;
  row.hurt = folk().filter((id) => { const b = ent.get(id, C.Body); return b !== undefined && b.blood < b.maxBlood * 0.9; }).length;
  row.hollow = born.size;
  const left = [...threats.hollowBorn].filter((id) => ent.alive(id));
  row.hollowLeft = left.length;
  row.end = left.map((id) => { const h = ent.get(id, C.Hostile)!; return `${species(id)}:${h.way === undefined ? h.behaviorState : h.way.door === 0 ? 'no way' : h.breakingDoorId !== 0 ? 'breaking' : 'at door'}`; }).join(' ');
  return row;
}

describe.skipIf(CASES.length === 0)('the Deep behind a shut door', () => {
  for (const one of CASES) {
    it(one, async () => {
      mkdirSync('out', { recursive: true });
      const n = Number(one.split(':')[4] ?? 1);
      for (let k = 0; k < n; k += 1) {
        const row = await play(one, k);
        appendFileSync('out/deep-doors.jsonl', `${JSON.stringify(row)}\n`);
        console.log(JSON.stringify(row));
      }
    }, 100_000_000);
  }
});
