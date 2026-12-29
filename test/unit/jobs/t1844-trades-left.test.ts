/**
 * T-1844 (play-test 61): each newcomer to a hall of forty had every labor on, so a peasant cooked the fine meals, and the
 * player set fifteen columns again after each wave. 21 § Arrival, *Their work*; 11 § Labors, *Trades left to better hands*.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { loadGame, saveGame } from '@app/game-save';
import { killCreature } from '@systems/health/tick';
import { TRADES_FROM_ADULTS } from '@systems/immigration/constants';
import type { JobsReader } from '@systems/jobs';
import { levelAtLabor } from '@systems/jobs/trades';
import { stepOff } from '@systems/sorties/away';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

/** A hall of so many grown dwarves, a cook and a miner among them, on the eve of its first wave. */
function wave(seed: string, size: number) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', startTick: 28 * TICKS_PER_DAY - 2 });
  const cook = w.spawnDwarf({ skills: { cooking: 8 }, name: 'Dis Copperpot' });
  const miner = w.spawnDwarf({ skills: { mining: 5 } });
  const novice = w.spawnDwarf({ skills: { brewing: 3 } });
  while (w.game.world.entities.with(C.Labors).length < size) w.spawnDwarf();
  const table = (id: EntityId): number[] => [...w.game.world.entities.get(id, C.Labors)!.enabled];
  const before = table(novice);
  w.until((world) => world.events('ImmigrantsArrived').length > 0, 400);
  const jobs = w.readers.of<JobsReader>('11');
  const dwarves = w.readers.of<{ isChild(id: EntityId): boolean }>('10');
  const event = w.events('ImmigrantsArrived')[0]!;
  const come = (event['ids'] as EntityId[]).filter((id) => !dwarves.isChild(id));
  const on = (id: EntityId, labor: string): boolean => jobs.laborEnabled(id, labor);
  const plain = come.filter((id) => levelAtLabor(w.game.world.entities, w.game.registry, id, 'cooking') === 0);
  expect(plain.length).toBeGreaterThan(0);
  const said = (e: typeof event): string => {
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    log.announce(e, w.readers, w.tick);
    return log.lines.map((l) => l.text).join('\n');
  };
  return { w, cook, miner, novice, before, table, come, plain, on, event, said };
}

describe('T-1844: the trades of a newcomer', () => {
  it('a newcomer to a grown hall has the plain work and its own trades, and leaves the cooking to the cook', () => {
    const h = wave('t1844-grown', TRADES_FROM_ADULTS);
    for (const id of h.come) {
      for (const labor of ['hauling', 'cleaning', 'construction', 'farming']) expect(h.on(id, labor), labor).toBe(true);
      expect(h.on(id, 'brewing'), 'nobody here is better than a Novice at it').toBe(true);
      for (const labor of ['cooking', 'mining']) {
        expect(h.on(id, labor), labor).toBe(levelAtLabor(h.w.game.world.entities, h.w.game.registry, id, labor) > 0);
      }
    }
    expect(h.table(h.novice), 'who was here keeps his table').toEqual(h.before);
    expect(h.said(h.event)).toMatch(/\nThe newcomers? do(es)? the plain work and the trades they know, and leaves? the rest to our better hands \(\[l\]\)\.$/u);
  });

  it('a small hall is as it was: every hand does everything', () => {
    const h = wave('t1844-small', 7);
    for (const id of h.come) for (const labor of ['cooking', 'mining', 'woodcutting']) expect(h.on(id, labor)).toBe(true);
    expect(h.said(h.event)).not.toContain('plain work');
  });

  it('when the last good cook dies the others take cooking up, after a load too, but not who was told by hand not to cook', async () => {
    const h = wave('t1844-dead-cook', TRADES_FROM_ADULTS);
    const told = h.plain[0]!;
    h.w.setLabor(told, 'cooking', false);
    const others = h.plain.slice(1);
    const { game } = await loadGame(await saveGame(h.w.game, { kind: 'manual' }), {});
    h.w.replaceGame(game);
    const world = h.w.game.world;
    const jobs = h.w.readers.of<JobsReader>('11');
    for (const id of h.plain) expect(jobs.laborEnabled(id, 'cooking')).toBe(false);
    killCreature((world as unknown as { tickContext(s: unknown): TickContext }).tickContext(world.scheduler.byId('17')), h.cook, 'fall');
    h.w.step(3);
    expect(jobs.laborEnabled(told, 'cooking'), 'the player said no').toBe(false);
    for (const id of others) expect(jobs.laborEnabled(id, 'cooking')).toBe(true);
    for (const id of others) expect(jobs.laborEnabled(id, 'mining'), 'the miner lives').toBe(false);
    const taken = h.w.events('TradesTakenUp');
    expect(taken.length).toBe(others.length === 0 ? 0 : 1);
    if (taken[0] !== undefined) expect(h.said(taken[0])).toMatch(/^Dis Copperpot was our last good hand at cooking\. \d+ dwar(f|ves) who had left it to better hands takes? it up\.$/u);
  });

  it('the last good cook who dies abroad is as dead as one at home, and one who is only away is not', () => {
    const h = wave('t1844-dead-cook', TRADES_FROM_ADULTS);
    const world = h.w.game.world;
    const ctx = (world as unknown as { tickContext(s: unknown): TickContext }).tickContext(world.scheduler.byId('17'));
    const second = h.w.spawnDwarf({ skills: { cooking: 6 } });
    stepOff(ctx, h.cook, 1);
    killCreature(ctx, second, 'fall');
    h.w.step(3);
    for (const id of h.plain) expect(h.on(id, 'cooking'), 'the better cook comes home again').toBe(false);
    expect(h.w.events('TradesTakenUp')).toEqual([]);
    killCreature(ctx, h.cook, 'abroad', 0, { noCorpse: true, at: h.w.index(1, 1, 0) });
    h.w.step(3);
    for (const id of h.plain) expect(h.on(id, 'cooking')).toBe(true);
    expect(h.said(h.w.events('TradesTakenUp')[0]!)).toMatch(/^Dis Copperpot was our last good hand at cooking\./u);
  });
});
