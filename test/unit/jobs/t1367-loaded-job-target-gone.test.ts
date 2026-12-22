/**
 * T-1367: the played fixture (`test/fixtures/played-fortress.deepholm`, saved before a target's
 * destruction cancelled its jobs) loads with two animal bandagings whose patients are long gone, one of
 * them holding the wagon's linen as its reserved input, so in any scene built on it no cloth was to be
 * had. The board's first tick after a load cancels a job whose entity target is gone, `target_gone`,
 * before it produces or assigns anything (11 § The job record).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame } from '@app/game-save';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { JobsSystem } from '@systems/jobs';

const blob = new Uint8Array(readFileSync(resolve('test/fixtures/played-fortress.deepholm')));

describe('T-1367 a loaded job whose target is gone is cancelled on the first tick', () => {
  it('the played fixture\'s stale bandagings go, target_gone, and the linen they held is free', async () => {
    const { game } = await loadGame(blob, { registry: loadContent() });
    const world = game.world;
    const board = (world.scheduler.byId('11') as JobsSystem).board;
    const targeted = (kind: string) => kind === 'entity' || kind === 'building' || kind === 'zone';
    const stale = () => [...board.jobs.values()].filter((job) => targeted(job.target.kind) && !world.entities.alive(job.target.ref));
    const loaded = stale();
    expect(loaded.map((job) => job.key).sort(), 'the fixture holds them as saved').toEqual(['stop_bleeding:16777287', 'stop_bleeding:16777288']);
    const cloth = loaded.flatMap((job) => job.inputs.flatMap((input) => input.reserved));
    expect(cloth.length).toBeGreaterThan(0);
    for (const id of cloth) expect(world.entities.get(id, C.Item)?.reservedBy).not.toBe(0);

    const events: GameEvent[] = [];
    world.onEvents((batch) => events.push(...batch));
    game.step(1);
    expect(stale(), 'no job is left with a target that is gone').toEqual([]);
    const cancelled = events.filter((e) => e.type === 'JobCancelled' && loaded.some((job) => job.id === e['jobId']));
    expect(cancelled.map((e) => e['reason'])).toEqual(['target_gone', 'target_gone']);
    for (const id of cloth) {
      const item = world.entities.get(id, C.Item);
      if (item !== undefined && item.reservedBy !== 0) {
        expect(loaded.map((job) => job.id), 'taken by a job of this tick, not the stale one').not.toContain(item.reservedBy);
      }
    }
  });
});
