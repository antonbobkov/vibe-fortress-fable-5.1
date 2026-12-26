/**
 * T-1449 (save audit 2026-12-22, finding 1): 04 reports the chunks it touched since its last
 * `FluidsChanged` from its next tick. A `TilesChanged` that reaches it after its own tick (a dig
 * finished by a later system) leaves chunks waiting between two ticks, and the set was not saved: a
 * load taken then sent no `FluidsChanged` on its next tick, so 11's `unreachable` and `no_magma`
 * jobs kept a later retry tick. The set is now `FluidsState.touched`.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { FluidsStateV1 } from '@systems/fluids/state';
import { TestWorld } from '../../scenarios/test-world';

const Z = 25;

/** Each of the next `ticks` ticks' events, as `tick: types` lines, and the `FluidsChanged` chunks. */
function eventsOf(game: HeadlessGame, ticks: number): string[] {
  const out: string[] = [];
  let batch: GameEvent[] = [];
  const stop = game.world.onEvents((events) => { batch.push(...events); });
  for (let k = 0; k < ticks; k += 1) {
    game.step(1);
    const fluids = batch.filter((e) => e.type === 'FluidsChanged').map((e) => JSON.stringify(e['chunks']));
    out.push(`${game.tick}: ${batch.map((e) => e.type).sort().join(',')} ${fluids.join(' ')}`);
    batch = [];
  }
  stop();
  return out;
}

/** A miner digging two tiles into rock, stepped until a dug tile's chunk waits for the next tick. */
function pendingChunks(seed: string): { w: TestWorld; pending: number[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  w.digRoom(30, 30, Z, 6, 3);
  for (let x = 28; x < 40; x += 1) for (let y = 28; y < 36; y += 1) w.discover(w.index(x, y, Z));
  const miner = w.spawnDwarf({ at: w.index(31, 31, Z), skills: { mining: 5 } });
  w.setLabor(miner, 'mining');
  const pick = w.spawnItem('pick', 'iron', w.index(31, 31, Z));
  w.game.world.services.items!.attachToCarrier(pick, miner);
  w.game.world.entities.add(miner, C.Worker, { ...w.game.world.entities.get(miner, C.Worker)!, toolId: pick });
  expect(w.game.world.applyCommand({ type: 'Designate', tiles: [w.index(36, 31, Z), w.index(37, 31, Z)], kind: 'dig', priority: 3 }).ok).toBe(true);
  w.step(10);
  w.until(() => w.fluids.sim.pendingTouchedChunks().length > 0, 6000);
  return { w, pending: w.fluids.sim.pendingTouchedChunks() };
}

function fluidsOf(game: HeadlessGame): { serialize(): FluidsStateV1; deserialize(s: FluidsStateV1, ctx: unknown): void } {
  return game.world.scheduler.inOrder().find((s) => s.id === '04') as unknown as { serialize(): FluidsStateV1; deserialize(s: FluidsStateV1, ctx: unknown): void };
}

describe('T-1449 04 chunks waiting for the next FluidsChanged across a load', () => {
  it('a load taken with chunks waiting reports them on its next tick, as the unbroken game does', () => {
    const { w, pending } = pendingChunks('t1449-touched');
    const b = roundTrip(w.game).game;
    const a = eventsOf(w.game, 20);
    const loaded = eventsOf(b, 20);
    // 04 runs every second tick.
    expect(a.slice(0, 2).find((line) => line.includes('FluidsChanged'))).toContain(JSON.stringify(pending));
    expect(loaded).toEqual(a);
    expect(b.hash()).toBe(w.hash());
    expect(fluidsOf(b).serialize().touched).toBeUndefined();
  });

  it('the waiting chunks are saved, ascending; with none waiting, none', () => {
    const { w, pending } = pendingChunks('t1449-saved');
    expect(fluidsOf(w.game).serialize().touched).toEqual(pending);
    expect([...pending].sort((x, y) => x - y)).toEqual(pending);
    w.step(2);
    expect(fluidsOf(w.game).serialize().touched).toBeUndefined();
  });

  it('no chunks waiting, none saved', () => {
    const w = new TestWorld({ seed: 't1449-none', world: 'flat-test', embark: 'none' });
    w.step(50);
    expect(fluidsOf(w.game).serialize().touched).toBeUndefined();
  });

  it('an older save without the field loads with no chunks waiting', () => {
    const { w } = pendingChunks('t1449-old');
    const b = roundTrip(w.game).game;
    const fluids = fluidsOf(b);
    const { touched: _touched, ...older } = fluids.serialize();
    fluids.deserialize(older as FluidsStateV1, null);
    expect(fluids.serialize().touched).toBeUndefined();
    expect(eventsOf(b, 1)[0]).not.toContain('FluidsChanged');
  });
});
