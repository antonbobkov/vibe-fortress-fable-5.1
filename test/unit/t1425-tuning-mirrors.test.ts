/**
 * T-1425: the tuning tables of 09, 19, 20, 21, 22 and 28 against their constants files, the rows
 * written as words checked by hand, and the trade and immigration numbers a player feels pinned at
 * literal values: the trade margin, a merchant's price, the guards by peril, the pack animals, the
 * wave size, and a butchered animal's yields by size.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as P from '@core/path-constants';
import * as D from '@systems/defense/constants';
import * as F from '@systems/foraging/constants';
import { butcherYields, fieldYields } from '@systems/foraging/butcher';
import * as I from '@systems/immigration/constants';
import { waveSize } from '@systems/immigration/waves';
import * as T from '@systems/trade/constants';
import { caravanGuardCount, giftReputation, marginPercent, merchantPrice, packAnimalsFor, requiredValue, tradeReputation } from '@systems/trade';
import { tuningConstants } from './system-constants';

function spec(doc: string): string {
  return readFileSync(fileURLToPath(new URL(`../../docs/02-systems/${doc}`, import.meta.url)), 'utf8');
}

/** The value cell of a tuning row written as words, e.g. `| \`RAIDING\` | raid, siege, bandits |`. */
function wordRow(doc: string, name: string): string | undefined {
  return new RegExp(`\\| \`${name}\` \\| ([^|]+) \\|`).exec(spec(doc))?.[1]?.trim();
}

describe('T-1425 the tuning tables of 09, 19, 20, 21, 22 and 28 mirror their constants', () => {
  const tables: readonly (readonly [string, Record<string, unknown>, number])[] = [
    ['09-hunting-gathering-fishing.md', F, 21],
    ['19-defense-and-traps.md', D, 10],
    ['20-trade-and-caravans.md', T, 46],
    ['21-immigration.md', I, 22],
    ['28-guests.md', I, 15],
    ['22-pathfinding-and-spatial.md', P, 14],
  ];
  for (const [doc, code, least] of tables) {
    it(`every numeric row of ${doc.slice(0, 2)} § Tuning constants is its constant's value`, () => {
      const rows = tuningConstants(`02-systems/${doc}`);
      expect(rows.length).toBeGreaterThanOrEqual(least);
      for (const row of rows) expect([row.name, code[row.name]]).toEqual([row.name, row.value]);
    });
  }

  it('the rows written as words: BUTCHER_ROT_LIMIT, RAIDING, OIL_STREAM, IMMIGRANT_TOOL_METAL', () => {
    expect(wordRow('09-hunting-gathering-fishing.md', 'BUTCHER_ROT_LIMIT')).toBe(`stage ${F.BUTCHER_ROT_LIMIT}`);
    expect(wordRow('20-trade-and-caravans.md', 'RAIDING')).toBe(T.RAIDING.join(', '));
    expect(wordRow('20-trade-and-caravans.md', 'OIL_STREAM')).toBe(`\`${T.OIL_STREAM}\``);
    expect(wordRow('21-immigration.md', 'IMMIGRANT_TOOL_METAL')).toBe(`\`${I.IMMIGRANT_TOOL_METAL}\``);
  });
});

describe('T-1425 the trade numbers at their values (20 § Valuation, § Caravans)', () => {
  it('the margin: 15% less half a point per trading level and a point per 20 reputation, at least 3%', () => {
    expect(marginPercent(0, 0)).toBe(15);
    expect(marginPercent(10, 0)).toBe(10);
    expect(marginPercent(0, -20)).toBe(16);
    expect(marginPercent(0, 60)).toBe(12);
    expect(marginPercent(10, -20)).toBe(11);
    expect(marginPercent(10, 60)).toBe(7);
    expect(marginPercent(20, 200)).toBe(3);
  });

  it('a merchant asks 120% of its valuation; a trade needs the price and the margin, rounded up', () => {
    expect(merchantPrice(100)).toBe(120);
    expect(merchantPrice(250)).toBe(300);
    expect(requiredValue(120, 15)).toBe(138);
    expect(requiredValue(100, 7)).toBe(107);
  });

  it('guards: 2 and one more a peril, and one for the twilight pass; a pack animal per 800 marks', () => {
    expect([0, 1, 2, 3, 4].map((peril) => caravanGuardCount(peril, false))).toEqual([2, 3, 4, 5, 6]);
    expect(caravanGuardCount(4, true)).toBe(7);
    const good = (value: number, extra = false): { value: number; extra: boolean } => ({ value, extra });
    expect(packAnimalsFor([good(800)] as never)).toBe(1);
    expect(packAnimalsFor([good(801)] as never)).toBe(2);
    expect(packAnimalsFor([good(1000), good(1400), good(5000, true)] as never)).toBe(3);
    expect(packAnimalsFor([] as never)).toBe(1);
  });

  it('a visit\'s trades: 15 at a quarter of what the caravan brought, by its share, at least 2 past 100 marks; gifts a point per 100, at most 10', () => {
    expect(tradeReputation(100, 20_000)).toBe(1);
    expect(tradeReputation(101, 20_000)).toBe(2);
    expect(tradeReputation(1000, 20_000)).toBe(3);
    expect(tradeReputation(2000, 20_000)).toBe(6);
    expect(tradeReputation(5000, 20_000)).toBe(15);
    expect(tradeReputation(20_000, 20_000)).toBe(15);
    expect(giftReputation(101, 0)).toBe(2);
    expect(giftReputation(5000, 0)).toBe(10);
    expect(giftReputation(500, 8)).toBe(2);
  });
});

describe('T-1425 the wave size at its values (21 § Wave size)', () => {
  it('2 + a dwarf per 3,000 marks + 2 a spirit tier from Fine + one per 25 reputation, clamped to 2..12, a winter wave halved', () => {
    // wealth, hall spirit tier, reputation, cap room, winter
    expect(waveSize(0, 2, 0, 50, false)).toBe(2);
    expect(waveSize(9000, 2, 0, 50, false)).toBe(5);
    expect(waveSize(8999, 2, 0, 50, false)).toBe(4);
    expect(waveSize(9000, 4, 0, 50, false)).toBe(9);
    expect(waveSize(9000, 1, 0, 50, false)).toBe(3);
    expect(waveSize(9000, 2, 50, 50, false)).toBe(7);
    expect(waveSize(9000, 2, 49, 50, false)).toBe(6);
    expect(waveSize(0, 0, 0, 50, false)).toBe(2);
    expect(waveSize(60000, 4, 100, 50, false)).toBe(12);
    expect(waveSize(9000, 2, 0, 3, false)).toBe(3);
    expect(waveSize(9000, 2, 0, 50, true)).toBe(3);
  });
});

describe('T-1425 a butchered animal\'s yields by size (09 § Butchery)', () => {
  it('meat a 12th of size (at least 1), hide from 15 (two from 120), bone a 25th, fat a 30th, a skull from 30', () => {
    const at = (size: number): number[] => { const y = butcherYields(size); return [y.meat, y.hide, y.bone, y.fat, y.skull]; };
    expect(at(8)).toEqual([1, 0, 0, 0, 0]);
    expect(at(14)).toEqual([1, 0, 0, 0, 0]);
    expect(at(15)).toEqual([1, 1, 0, 0, 0]);
    expect(at(29)).toEqual([2, 1, 1, 0, 0]);
    expect(at(30)).toEqual([2, 1, 1, 1, 1]);
    expect(at(60)).toEqual([5, 1, 2, 2, 1]);
    expect(at(120)).toEqual([10, 2, 4, 4, 1]);
    expect(at(150)).toEqual([12, 2, 6, 5, 1]);
  });

  it('a juvenile gives half the meat; a rotten corpse bones only; the field gives 60%, a half up', () => {
    expect(butcherYields(60, false, true).meat).toBe(2);
    const rotten = butcherYields(60, false, false, true);
    expect([rotten.meat, rotten.hide, rotten.bone, rotten.fat, rotten.skull]).toEqual([0, 0, 2, 0, 0]);
    const field = fieldYields(butcherYields(150), F.FIELD_BUTCHER_PERCENT);
    expect([field.meat, field.hide, field.bone, field.fat, field.skull]).toEqual([7, 1, 4, 3, 1]);
  });
});
