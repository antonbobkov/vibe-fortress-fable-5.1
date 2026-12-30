/**
 * T-1869: a great digging (03 § Digging as a job): the tiles of one order to dig, 50 or more, are
 * remembered together, and once none of them is left to dig and 50 were dug, everyone with the
 * mining labor thinks "We finished a great digging." (15).
 */

import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { MoraleReader } from '@systems/morale';
import type { TerrainStateV1 } from '@systems/terrain/state';
import { dwarves, rect } from '../../scenarios/m1-helpers';
import { describeShadow, runBeside } from '../../scenarios/save-shadow';
import { TestWorld } from '../../scenarios/test-world';

const Z = 29;
const LIMIT = 9_000;

/** A cellar in the rock with three good miners, picks in hand, the rest of the party with the labor off; the rock east of it is to be dug. */
function hall(): { w: TestWorld; miners: EntityId[]; others: EntityId[] } {
  const w = new TestWorld({ seed: 't1869', world: 'flat-test', embark: 'default' });
  w.digRoom(30, 30, Z, 4, 5);
  const others = dwarves(w).slice();
  for (const id of others) w.setLabor(id, 'mining', false);
  const miners = [0, 1, 2].map((k) => {
    const at = w.index(32, 30 + k * 2, Z);
    const id = w.spawnDwarf({ at, skills: { mining: 20 }, name: `Digger ${k + 1}` });
    w.setLabor(id, 'mining');
    const pick = w.spawnItem('pick', 'iron', at);
    w.game.world.services.items!.attachToCarrier(pick, id);
    w.game.world.entities.add(id, C.Worker, { ...w.game.world.entities.get(id, C.Worker)!, toolId: pick });
    return id;
  });
  return { w, miners, others };
}

const order = (w: TestWorld, tiles: readonly TileIndex[], priority = 5): void => {
  expect(w.game.world.applyCommand({ type: 'Designate', tiles: [...tiles], kind: 'dig', priority })).toEqual({ ok: true });
};
const undo = (w: TestWorld, tiles: readonly TileIndex[]): void => {
  expect(w.game.world.applyCommand({ type: 'UndoDesignation', tiles: [...tiles] })).toEqual({ ok: true });
};
const dug = (w: TestWorld, tiles: readonly TileIndex[]): boolean => tiles.every((t) => w.map.kindAt(t) === TileKind.Floor);
const digOut = (w: TestWorld, tiles: readonly TileIndex[]): void => {
  w.until((v) => dug(v, tiles), LIMIT);
  expect(dug(w, tiles)).toBe(true);
  w.step(3);
};
const proud = (w: TestWorld, ids: readonly EntityId[]): number =>
  ids.filter((id) => w.readers.of<MoraleReader>('15').thoughts(id).some((t) => t.id === 'finished_big_job')).length;
const saved = (w: TestWorld): TerrainStateV1['greatDigs'] => (w.game.world.scheduler.byId('03') as unknown as { serialize(): TerrainStateV1 }).serialize().greatDigs;

/** Save here, and play both on. */
function playsOn(w: TestWorld, label: string, ticks: number): void {
  const r = runBeside(w.game, () => w.step(1), { label, ticks });
  expect(r.loadHashDiffers, describeShadow(r)).toBe(false);
  expect(r.divergedAt, describeShadow(r)).toBeNull();
}

describe('T-1869 a great digging', () => {
  it('fifty tiles of one order dug: those with the mining labor are proud of it, nobody else, and once', () => {
    const { w, miners, others } = hall();
    const room = rect(w, 34, 30, Z, 10, 5);
    order(w, room);
    expect(saved(w)).toEqual([[0, room.slice().sort((a, b) => a - b)]]);
    w.until(() => w.map.kindAt(room[20] as TileIndex) === TileKind.Floor, LIMIT);
    expect(proud(w, miners)).toBe(0);
    digOut(w, room);
    expect(w.events('GreatDiggingDone').map((e) => e['dug'])).toEqual([50]);
    expect(proud(w, miners)).toBe(3);
    expect(proud(w, others)).toBe(0);
    expect(saved(w)).toBeUndefined();
  });

  it('forty-nine tiles make none, and leave nothing in the save; two orders are not one', () => {
    const { w, miners } = hall();
    const room = rect(w, 34, 30, Z, 10, 5);
    order(w, room.slice(0, 25));
    order(w, room.slice(25, 49));
    order(w, room.slice(0, 49), 6);
    expect(saved(w)).toBeUndefined();
    digOut(w, room.slice(0, 49));
    expect(w.events('GreatDiggingDone')).toEqual([]);
    expect(proud(w, miners)).toBe(0);
  });

  it('cancelled tiles are let go: fifty dug of fifty-five are a great digging, when the last is let go too', () => {
    const { w, miners } = hall();
    const near = rect(w, 34, 30, Z, 10, 5);
    // Out in the rock, where nobody comes to them.
    const far = rect(w, 60, 30, Z, 5, 1);
    order(w, [...near, ...far]);
    undo(w, far.slice(0, 2));
    // Marked again: they stay with their digging.
    order(w, far.slice(2), 1);
    expect(saved(w)?.map(([n, left]) => [n, left.length])).toEqual([[0, 53]]);
    digOut(w, near);
    expect(proud(w, miners)).toBe(0);
    undo(w, far.slice(2));
    w.step(3);
    expect(w.events('GreatDiggingDone').map((e) => e['dug'])).toEqual([50]);
    expect(proud(w, miners)).toBe(3);
  });

  it('a digging that can no longer come to fifty dug tiles is forgotten: cancelled, marked for a ramp, or blown open', () => {
    const { w } = hall();
    const room = rect(w, 34, 30, Z, 10, 5);
    order(w, room);
    undo(w, room.slice(0, 1));
    expect(saved(w)).toBeUndefined();
    order(w, room);
    expect(saved(w)).toHaveLength(1);
    expect(w.game.world.applyCommand({ type: 'Designate', tiles: [room[7] as TileIndex], kind: 'ramp' })).toEqual({ ok: true });
    expect(saved(w)).toBeUndefined();
    undo(w, room);
    order(w, room);
    expect(saved(w)).toHaveLength(1);
    w.game.world.services.terrain.setKind(room[3] as TileIndex, TileKind.Floor, w.map.materialAt(room[3] as TileIndex));
    expect(saved(w)).toBeUndefined();
    w.step(3);
    expect(w.events('GreatDiggingDone')).toEqual([]);
  });

  it('a hall saved in the middle of one, and one saved the moment it is done, plays on as the unbroken one', () => {
    const { w, miners } = hall();
    const room = rect(w, 34, 30, Z, 10, 5);
    order(w, room);
    w.until((v) => room.filter((t) => v.map.kindAt(t) === TileKind.Floor).length >= 20, LIMIT);
    expect(saved(w)?.[0]?.[0]).toBe(20);
    playsOn(w, 'half dug', 60);
    // The last tile dug, and 03's next tick, which tells of it, not come yet.
    w.until(() => saved(w)?.[0]?.[1].length === 0, LIMIT);
    expect(saved(w)).toEqual([[50, []]]);
    playsOn(w, 'just done', 20);
    expect(proud(w, miners)).toBe(3);
  });
});
