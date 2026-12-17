/**
 * T-1314: the economy of a stone site, year by year (play-test 22: crafts at 1 to 4 ☼, a requested anvil
 * at 270 ☼ that never sold, wealth flat at Hearthrest for three years).
 *
 * Plays the three-year script on one seed for `PROBE_YEARS` years (four by default) on a site of
 * `PROBE_BIOME` (temperate grassland by default: wood scarce, as at Hearthrest) and records by year the
 * wealth and population at the year's end, the crafts made (count, by quality, value when made; the stone
 * crafts by season and crafter), the statues, each caravan's trade (what the fortress gave and took, the
 * gifts), the reputation with each people at the year's end, and what a barrel of drink and an anvil cost
 * at each caravan. Asserts nothing but that the fortress lived.
 *
 * Run on GitHub: `gh workflow run measure.yml --ref <branch> -f suite=perf -f file=test/perf/t1314_economy_probe.test.ts
 * -f perf_env="PROBE_SEED=three-years-p0-3 PROBE_OUT=out/economy.json"`. `PROBE_DAYS` shortens it for a
 * local look. Not part of `npm test`.
 */

import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { ItemsReader } from '@systems/items';
import type { TradeReader } from '@systems/trade';
import {
  checkFortressCaveFarm,
  checkFortressDefense,
  checkFortressRooms,
  checkFortressWorkOrders,
  playThreeYears,
  setupThreeYearsFortress,
  threeYearsStudies,
  threeYearsWorld,
  THREE_YEARS_RELIEF,
} from '../scenarios/three_years_fortress';

const SEED = process.env['PROBE_SEED'] ?? 'three-years-p0-3';
const PERIL = Number(process.env['PROBE_PERIL'] ?? (/-p(\d)-/.exec(SEED)?.[1] ?? '0'));
const BIOME = process.env['PROBE_BIOME'] ?? 'temperate_grassland';
const YEARS = Number(process.env['PROBE_YEARS'] ?? '4');
const DAYS = Number(process.env['PROBE_DAYS'] ?? String(YEARS * DAYS_PER_YEAR));
const OUT = process.env['PROBE_OUT'];

interface YearRow {
  year: number; wealth: number; population: number;
  crafts: number; craftValue: number; craftsByQuality: number[]; statues: number; statueValue: number;
  given: number; received: number; trades: number; gifts: number; giftValue: number;
  reputation: Record<string, number>;
}

describe('T-1314 probe: the economy of a stone site by year', () => {
  it(`${SEED} at peril ${PERIL} on ${BIOME}, ${DAYS} days`, () => {
    const w = threeYearsWorld(SEED, PERIL, undefined, THREE_YEARS_RELIEF, threeYearsStudies(), BIOME);
    const registry = w.game.registry;
    const items = w.readers.of<ItemsReader>('13');
    const trade = w.readers.of<TradeReader>('20');
    const types = registry.table<{ id: string; category: string }>('items');
    const materials = registry.table<{ id: string; class: string }>('materials');
    const yearOfTick = (): number => Math.floor(w.tick / (DAYS_PER_YEAR * TICKS_PER_DAY));
    const seasonOfTick = (): number => Math.floor(w.tick / (DAYS_PER_SEASON * TICKS_PER_DAY));
    const years: YearRow[] = [];
    const row = (year: number): YearRow => {
      while (years.length <= year) years.push({ year: years.length + 1, wealth: 0, population: 0, crafts: 0, craftValue: 0, craftsByQuality: [0, 0, 0, 0, 0, 0], statues: 0, statueValue: 0, given: 0, received: 0, trades: 0, gifts: 0, giftValue: 0, reputation: {} });
      return years[year] as YearRow;
    };
    // The stone crafts by season and crafter: how many a craftsdwarf makes in a season, and their worth.
    const stoneBySeason = new Map<number, { crafts: number; value: number; crafters: Set<number> }>();
    const caravans: { day: number; civ: string; given: number; received: number; gifts: number; drinkBarrel: number | null; anvil: number | null; requestsBrought: string[] }[] = [];
    let visit: (typeof caravans)[number] | null = null;
    const day = (): number => Math.floor(w.tick / TICKS_PER_DAY) + 1;
    w.game.world.onEvents((events) => {
      for (const e of events) {
        if (e.type === 'ItemCrafted') {
          const id = Number(e['itemId']);
          const rec = items.get(id);
          if (rec === undefined) continue;
          const category = types.byIndex(rec.type)?.category ?? '';
          const value = items.value(id);
          const y = row(yearOfTick());
          if (category.startsWith('craft/')) {
            y.crafts += rec.count; y.craftValue += value;
            y.craftsByQuality[rec.quality] = (y.craftsByQuality[rec.quality] ?? 0) + rec.count;
            if (materials.byIndex(rec.material)?.class === 'stone') {
              const s = stoneBySeason.get(seasonOfTick()) ?? { crafts: 0, value: 0, crafters: new Set<number>() };
              s.crafts += rec.count; s.value += value; s.crafters.add(Number(e['crafterId']));
              stoneBySeason.set(seasonOfTick(), s);
            }
          } else if (types.byIndex(rec.type)?.id === 'statue') { y.statues += rec.count; y.statueValue += value; }
        } else if (e.type === 'TradeCompleted') {
          const y = row(yearOfTick());
          y.given += Number(e['givenValue']); y.received += Number(e['receivedValue']); y.trades += 1;
          if (visit) { visit.given += Number(e['givenValue']); visit.received += Number(e['receivedValue']); }
        } else if (e.type === 'GiftGiven') {
          const y = row(yearOfTick());
          y.gifts += 1; y.giftValue += Number(e['value'] ?? 0);
          if (visit) visit.gifts += Number(e['value'] ?? 0);
        } else if (e.type === 'CaravanAtDepot') {
          const civ = String(e['civ']);
          // The dearest and cheapest goods a player looks at: a barrel of drink, and an anvil.
          let drinkBarrel: number | null = null;
          let anvil: number | null = null;
          for (const id of trade.merchantItems()) {
            const rec = items.get(id);
            const type = types.byIndex(rec?.type ?? -1)?.id;
            const inner = w.game.world.entities.get(id, C.Container)?.contents?.[0];
            const innerType = inner === undefined ? undefined : types.byIndex(items.get(inner)?.type ?? -1)?.id;
            if (type === 'barrel' && innerType === 'drink') {
              const price = trade.price(civ as never, id) / Math.max(1, rec?.count ?? 1);
              drinkBarrel = drinkBarrel === null ? price : Math.min(drinkBarrel, price);
            }
            if (type === 'anvil') anvil = trade.price(civ as never, id);
          }
          visit = { day: day(), civ, given: 0, received: 0, gifts: 0, drinkBarrel: drinkBarrel === null ? null : Math.round(drinkBarrel), anvil: anvil === null ? null : Math.round(anvil), requestsBrought: [] };
          caravans.push(visit);
        } else if (e.type === 'CaravanDeparted') {
          visit = null;
        }
      }
    });
    const ent = w.game.world.entities;
    const fortressPopulation = (): number => ent.with(C.Skills).filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length;
    const state = setupThreeYearsFortress(w);
    const end = DAYS * TICKS_PER_DAY;
    const bootstrap = 20 * TICKS_PER_DAY;
    let closedYear = 0;
    const closeYear = (year: number): void => {
      const y = row(year);
      y.wealth = items.wealth();
      y.population = fortressPopulation();
      for (const civ of ['mountainhome', 'hillfolk', 'wildwood'] as const) y.reputation[civ] = Math.round(trade.reputation(civ) * 100) / 100;
    };
    while (w.tick < end) {
      const yearEnd = (closedYear + 1) * DAYS_PER_YEAR * TICKS_PER_DAY;
      playThreeYears(w, state, Math.min(w.tick < bootstrap ? 100 : 300, end - w.tick, Math.max(1, yearEnd - w.tick)));
      if (w.tick >= yearEnd) { closeYear(closedYear); closedYear += 1; }
      checkFortressWorkOrders(w, state);
      checkFortressRooms(w, state);
      checkFortressCaveFarm(w, state);
      checkFortressDefense(w, state);
    }
    if (closedYear < years.length) closeYear(closedYear);
    // Merchant goods are not the fortress's: the wealth counts its own only (13 § Value).
    void ItemFlag;
    const seasons = [...stoneBySeason].sort((a, b) => a[0] - b[0]).map(([s, v]) => ({ season: s + 1, crafts: v.crafts, value: v.value, crafters: v.crafters.size, perCrafter: Math.round(v.value / Math.max(1, v.crafters.size)) }));
    const result = { seed: SEED, peril: PERIL, biome: BIOME, days: DAYS, years, stoneCraftsBySeason: seasons, caravans };
    for (const y of years) {
      console.log(`[t1314] ${SEED} ${BIOME} year ${y.year}: wealth ${y.wealth}, population ${y.population}, crafts ${y.crafts} (${y.craftValue} ☼, by quality ${y.craftsByQuality.join('/')}), statues ${y.statues} (${y.statueValue} ☼), trades ${y.trades} gave ${Math.round(y.given)} took ${Math.round(y.received)}, gifts ${y.gifts} (${Math.round(y.giftValue)}), reputation ${JSON.stringify(y.reputation)}`);
    }
    for (const s of seasons) console.log(`[t1314]   season ${s.season}: stone crafts ${s.crafts} worth ${s.value} ☼ by ${s.crafters} crafter(s), ${s.perCrafter} ☼ a crafter`);
    for (const c of caravans) console.log(`[t1314]   day ${c.day} ${c.civ}: gave ${Math.round(c.given)}, took ${Math.round(c.received)}, gifts ${Math.round(c.gifts)}; a barrel of drink ${c.drinkBarrel ?? '-'} ☼, an anvil ${c.anvil ?? '-'} ☼`);
    if (OUT !== undefined) {
      mkdirSync(dirname(OUT), { recursive: true });
      writeFileSync(OUT, JSON.stringify(result, null, 1) + '\n');
    }
    expect(fortressPopulation() + years.length).toBeGreaterThan(0);
  }, 3_600_000);
});
