/** T-1744: a people whose caravan froze in our yard comes in furs from then on, and says so once (20 § Movement step 4, In furs). */
import { expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameSystem, TickContext } from '@core/system';
import type { Civ, EntityId } from '@core/types';
import { CARAVAN_GIVE_UP_DAYS, type TradeSystem } from '@systems/trade';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from '../ui/ui-fixture';

it('the first freezes, the next is in furs and does not', () => {
  const w = new TestWorld({ seed: 't1744', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 31 * TICKS_PER_DAY });
  const e = w.game.world.entities;
  w.build('trade_depot', w.index(45, 8, Z), 'granite');
  w.until(() => w.events('CaravanArrived').length > 0, 20 * TICKS_PER_DAY);
  const trade = w.game.world.scheduler.byId('20') as TradeSystem;
  const members = (): EntityId[] => { const a = trade.serialize().activeCaravan!; return [...a.merchants, ...a.guards, ...a.animals]; };
  const civ = trade.serialize().activeCaravan!.civ;
  expect(w.events('CaravanArrived')[0]).not.toHaveProperty('furs');
  expect(trade.serialize().furs).toBeUndefined();
  for (const id of members()) {
    e.get(id, C.Body)!.parts[1]!.wounds.push({ type: 'frost', severity: 'light', bleed: 0, pain: 20, healRemaining: 1e9, damage: 1, bandaged: false } as never);
    w.game.world.emit({ type: 'CreatureStunned', id, until: w.tick + 30 * TICKS_PER_DAY });
  }
  w.until(() => w.events('CaravanDeparted').length > 0, (CARAVAN_GIVE_UP_DAYS + 1) * TICKS_PER_DAY);
  expect(trade.serialize().furs).toEqual({ [civ]: 'first' });
  expect(roundTrip(w.game).game.hash()).toBe(w.hash());

  const ctx = (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(trade as unknown as GameSystem);
  (trade as unknown as { arrive(ctx: TickContext, civ: Civ): void }).arrive(ctx, civ);
  w.step(1);
  const back = w.events('CaravanArrived').at(-1)!;
  expect(back).toMatchObject({ civ, furs: true });
  const log = new AnnouncementLog(strings, registry);
  log.register(w.game.world.registrations.announcements);
  expect(log.announce(back, w.readers, w.tick)?.line.text).toMatch(/^The .+ are back, in furs this time\.$/);
  expect(trade.serialize().furs).toEqual({ [civ]: 'again' });

  // A night that wounds whoever is in linen.
  const bare = w.spawnDwarf({ at: w.index(3, 3, Z) });
  for (let x = 0; x < w.map.w; x += 1) for (let y = 0; y < w.map.h; y += 1) w.forceTemperature(w.index(x, y, Z), -35);
  const frost = (id: EntityId): boolean => e.get(id, C.Body)?.parts.some((p) => p.wounds.some((x) => x.type === 'frost')) === true;
  w.until(() => frost(bare), 24 * TICKS_PER_HOUR);
  w.step(4 * TICKS_PER_HOUR);
  expect(members().filter(frost)).toEqual([]);
}, 60_000);
