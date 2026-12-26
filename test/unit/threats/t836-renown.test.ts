/**
 * T-836: renown from portable wealth, dwarves and trade, smoothed over a season (18 § Renown,
 * 13 § Portable value). A block of stone or a log counts almost nothing and a gold mug in full;
 * food counts at RENOWN_FOOD_PERCENT; trades are talked of for RENOWN_TRADE_DAYS; one day moves the
 * mean by 2 / (RENOWN_SMOOTH_DAYS + 1) of its distance; deeds are added whole.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { TICKS_PER_DAY } from '@core/constants';
import { createEntityStore } from '@core/components';
import type { GameEvent } from '@core/events';
import { RngStream } from '@core/rng';
import type { InitContext, TickContext } from '@core/system';
import type { World } from '@core/world';
import type { LocalMapSpec } from '@systems/embark/spec';
import type { ItemsReader } from '@systems/items/reader';
import { portableValue, weightUnits } from '@systems/items/value';
import { WEIGHT_UNITS_HEAVY, WEIGHT_UNITS_LIGHT, WEIGHT_UNITS_MEDIUM } from '@systems/items/constants';
import { ThreatsSystem } from '@systems/threats';
import {
  RENOWN_GOODS_DIVISOR, RENOWN_PORTABLE_CAP, RENOWN_SMOOTH_DAYS, RENOWN_TRADE_DAYS, RENOWN_TRADE_DIVISOR,
  RENOWN_TREASURE_VAULT,
} from '@systems/threats/constants';
import { smoothRenown } from '@systems/threats/schedule';
import type { ThreatsReader } from '@systems/threats/reader';
import { renownText } from '@ui/panels/threats';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();
const A = 2 / (RENOWN_SMOOTH_DAYS + 1);

describe('T-836 portable value (13 § Portable value)', () => {
  it('weighs an item\'s value by its value per unit of weight, up to the cap', () => {
    expect([weightUnits('light'), weightUnits('medium'), weightUnits('heavy')]).toEqual([WEIGHT_UNITS_LIGHT, WEIGHT_UNITS_MEDIUM, WEIGHT_UNITS_HEAVY]);
    expect(portableValue(120, 1, 20)).toBe(120);
    expect(portableValue(20, 1, 20)).toBe(20);
    expect(portableValue(10, 1, 20)).toBe(5);
    expect(portableValue(3, 3, 20)).toBeCloseTo(0.15, 6);
    expect(portableValue(0, 10, 20)).toBe(0);
  });

  it('a gold mug counts in full, a granite block and a pine log almost nothing; food and drink apart; installed furniture not at all', () => {
    const w = new TestWorld({ seed: 't836-portable', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const items = w.readers.of<ItemsReader>('13');
    const at = (x: number): number => w.index(x, 12, 32);
    const before = items.portableWealth(RENOWN_PORTABLE_CAP);
    const mug = w.spawnItem('mug', 'gold', at(4));
    const mugValue = items.value(mug);
    expect(items.portableWealth(RENOWN_PORTABLE_CAP).goods - before.goods).toBeCloseTo(mugValue, 6);

    const block = w.spawnItem('stone_block', 'granite', at(6));
    const log = w.spawnItem('log', 'pine', at(8));
    const blockValue = items.value(block);
    const logValue = items.value(log);
    const goods = items.portableWealth(RENOWN_PORTABLE_CAP).goods - before.goods - mugValue;
    expect(goods).toBeCloseTo(portableValue(blockValue, WEIGHT_UNITS_MEDIUM, RENOWN_PORTABLE_CAP) + portableValue(logValue, WEIGHT_UNITS_HEAVY, RENOWN_PORTABLE_CAP), 6);
    expect(goods).toBeLessThan((blockValue + logValue) / 10);

    const meal = w.spawnItem('easy_meal', 'meal', at(10), 5);
    const mealValue = items.value(meal);
    const food = items.portableWealth(RENOWN_PORTABLE_CAP).food - before.food;
    expect(food).toBeCloseTo(portableValue(mealValue, 5 * WEIGHT_UNITS_LIGHT, RENOWN_PORTABLE_CAP), 6);
  });
});

describe('T-836 renown is a season\'s mean of goods, trade and people (18 § Renown)', () => {
  const make = (wealth: number): {
    sys: ThreatsSystem; day: (d: number) => void; send: (e: GameEvent, d: number) => void; init: InitContext; fortress: { wealthCached: number };
  } => {
    const sys = new ThreatsSystem({ spec: { peril: 2, traits: [] } as unknown as LocalMapSpec });
    const entities = createEntityStore();
    const fortress = { wealthCached: wealth, name: 'TestFort' };
    const world = {
      entities,
      fortress,
      emit: () => {},
      map: { w: 48, h: 48, columnSurfaceZ: () => 32, index: (x: number, y: number, z: number) => (z * 48 + y) * 48 + x, kindAt: () => 1, fluidLevelAt: () => 0, buildingAtTile: () => 0, hasFlag: () => false },
      services: { spawn: { creature: () => entities.create('creature'), item: () => entities.create('item') } },
    } as unknown as World;
    const init = { rng: new RngStream(836), registry, world, register: { panel: () => {}, announcement: () => {} } } as unknown as InitContext;
    sys.init(init);
    const ctxAt = (d: number): TickContext => ({ tick: d * TICKS_PER_DAY, world, registry, readers: { has: () => false }, emit: () => {} }) as unknown as TickContext;
    const send = (e: GameEvent, d: number): void => sys.handle(e, ctxAt(d));
    const day = (d: number): void => send({ type: 'DayPassed', dayOfSeason: 1, season: 0, year: 1 }, d);
    return { sys, day, send, init, fortress };
  };

  it('the first day starts the mean; a feast-day swing moves it by a season\'s share', () => {
    const { sys, day, fortress } = make(40 * RENOWN_GOODS_DIVISOR);
    expect(sys.reader().renown()).toBe(0);
    day(1);
    expect(sys.reader().renownParts().goods).toBeCloseTo(40, 6);
    fortress.wealthCached = 60 * RENOWN_GOODS_DIVISOR;
    day(2);
    expect(sys.reader().renownParts().goods).toBeCloseTo(40 + 20 * A, 6);
    fortress.wealthCached = 40 * RENOWN_GOODS_DIVISOR;
    day(3);
    expect(sys.reader().renown()).toBeLessThan(42);
    expect(smoothRenown(null, { goods: 1, trade: 2, people: 3 })).toEqual({ goods: 1, trade: 2, people: 3 });
  });

  it('trade is talked of for RENOWN_TRADE_DAYS, both ways; deeds are added whole; a load keeps it all', () => {
    const { sys, day, send, init } = make(0);
    day(1);
    send({ type: 'TradeCompleted', civ: 'hillfolk', givenValue: 600, receivedValue: 400 }, 1);
    day(2);
    expect(sys.reader().renownParts().trade).toBeCloseTo((1000 / RENOWN_TRADE_DIVISOR) * A, 6);
    send({ type: 'VaultOpened', kind: 'treasure' } as unknown as GameEvent, 2);
    expect(sys.reader().renownParts().deeds).toBe(RENOWN_TREASURE_VAULT);
    expect(sys.reader().renown()).toBeCloseTo((1000 / RENOWN_TRADE_DIVISOR) * A + RENOWN_TREASURE_VAULT, 6);

    const saved = sys.serialize();
    expect(saved.trades).toEqual([[1, 1000]]);
    expect(saved.renownParts?.trade).toBeCloseTo((1000 / RENOWN_TRADE_DIVISOR) * A, 6);
    const restored = new ThreatsSystem({ spec: { peril: 2, traits: [] } as unknown as LocalMapSpec });
    restored.init({ ...init, rng: new RngStream(7) });
    restored.deserialize(saved, init);
    expect(restored.serialize()).toEqual(saved);

    // The day the trade is forgotten, the day's trade is nothing.
    day(1 + RENOWN_TRADE_DAYS - 1);
    expect(sys.serialize().trades).toEqual([[1, 1000]]);
    day(1 + RENOWN_TRADE_DAYS);
    expect(sys.serialize().trades).toBeUndefined();
  });

  it('the Threats panel names the parts, and the deeds once there are any', () => {
    const strings = new Strings();
    const reader = (deeds: number): ThreatsReader => ({
      renown: () => 30.4 + 6.2 + 12.1 + deeds, renownParts: () => ({ goods: 30.4, trade: 6.2, people: 12.1, deeds }),
    }) as unknown as ThreatsReader;
    expect(renownText(strings, reader(0))).toBe('Renown 49: goods 30, trade 6, people 12');
    expect(renownText(strings, reader(10))).toBe('Renown 59: goods 30, trade 6, people 12, deeds 10');
  });
});
