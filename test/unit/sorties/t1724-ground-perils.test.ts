/** T-1724: what a place has for them that iron does not stop, and what a choice at the send screen does about it (27 § The fight, *What the place has for them*). */
import { describe, expect, it } from 'vitest';
import { Pocket } from '@app/pocket';
import type { PocketInput } from '@core/pocket';
import { writeTale } from '@systems/sorties';
import { Strings } from '@ui/strings';
import { sortieOn, sortieParty, type SortieParty } from '../../scenarios/sortie-caves';
import { sortieOnOld } from '../../scenarios/sortie-old';
import { registry } from '../ui/ui-fixture';

const LONG = 300_000;
const SEEDS = [0, 1, 2, 3, 4, 5, 6, 7];
const seven = (more: Partial<SortieParty> = {}) => sortieParty({ size: 7, skill: 'good', armour: 'iron', ...more });
const cave = (sending: ReturnType<typeof seven>, n: number, way: 'storm' | 'sneak' = 'storm') => sortieOn(sending, { beast: 'cave_crawler', strength: 9 }, n, { way });
const mounds = (sending: ReturnType<typeof seven>, n: number, way: 'storm' | 'sneak' = 'storm') => sortieOnOld(sending, { kind: 'barrow_field', grain: 500 }, n, { way });
const hall = (sending: ReturnType<typeof seven>, n: number) => sortieOnOld(sending, { kind: 'old_hall', grain: 0 }, n);

/** When the place did it first, and how the raid ended. */
function told(input: PocketInput, kind: string, what: string) {
  const result = new Pocket(input).seal();
  return { input, result, at: result.moments.filter((m) => m.kind === kind && (m as { what?: string }).what === what).map((m) => m.at) };
}

describe('T-1724 what a place has for them', () => {
  it('has a cave roof come down on those in metal, less soon with a miner, and never on leather', () => {
    const [iron, miner, leather] = [seven(), seven({ hands: ['miner'] }), seven({ armour: 'leather' })];
    const NEVER = 100_000;
    const of = (sending: typeof iron): number[] => SEEDS.map((n) => told(cave(sending, n), 'at_home', 'roof').at[0] ?? NEVER);
    const [plain, propped] = [of(iron), of(miner)];
    expect(plain.some((at) => at < NEVER)).toBe(true);
    plain.forEach((at, k) => { expect(at).toBeLessThanOrEqual(propped[k]!); });
    expect(propped).not.toEqual(plain);
    expect(of(leather).every((at) => at === NEVER)).toBe(true);
  }, LONG);

  it('has the dead of a mound chill whoever fights them, and nobody who goes by stealth', () => {
    const iron = seven();
    expect(SEEDS.slice(0, 4).map((n) => told(mounds(iron, n), 'at_home', 'barrow_wight').at.length)).toEqual([1, 1, 1, 1]);
    expect(SEEDS.slice(0, 4).flatMap((n) => told(mounds(iron, n, 'sneak'), 'at_home', 'barrow_wight').at)).toEqual([]);
  }, LONG);

  it('has half the traps of an old hall armed, and a miner sees more of them in time', () => {
    const count = (sending: ReturnType<typeof seven>, kind: string) =>
      SEEDS.reduce((sum, n) => sum + new Pocket(hall(sending, n)).seal().moments.filter((m) => m.kind === kind).length, 0);
    expect(count(seven({ hands: ['miner'] }), 'trap')).toBeLessThan(count(seven(), 'trap'));
  }, LONG);

  it('is worked out the same each time, and the tale and the send screen have words for it', () => {
    const iron = seven();
    const strings = new Strings(registry);
    for (const [make, what, line] of [[cave, 'roof', 'peril.roof'], [mounds, 'barrow_wight', 'peril.cold']] as const) {
      const one = SEEDS.map((n) => told(make(iron, n), 'at_home', what)).find((t) => t.at.length > 0)!;
      expect(new Pocket(one.input).seal().digest).toBe(one.result.digest);
      const facts = { nth: 1, seed: 's', place: 'the place', way: 'n', days: 3, went: 7, left: 0, beasts: [], lost: false } as never;
      expect(writeTale(one.input, one.result, facts, registry).map((l) => l.beat)).toContain(`at_home.${what}`);
      expect(strings.get(`ui.send_sortie.${line}`)).not.toContain('send_sortie');
    }
  }, LONG);
});
