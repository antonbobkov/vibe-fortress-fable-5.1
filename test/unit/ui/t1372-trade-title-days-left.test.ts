/**
 * T-1372 (play-test 27): the trade screen showed the caravan's goods and prices but not how long it
 * would stay, so a player who opened it to see what they had could not tell the clock was running.
 * The title row now ends with the days left (`trade-session.md`, 20 § Caravan stay).
 */
import { describe, expect, it } from 'vitest';
import type { ReaderSet } from '@core/readers';
import type { TradeReader } from '@systems/trade';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { TestWorld } from '../../scenarios/test-world';
import { fgOfText, hexOf, surface, theme } from './ui-fixture';

function screenWith(caravan: ReturnType<TradeReader['activeCaravan']>) {
  const w = new TestWorld({ seed: 't1372-title', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.step(1);
  const trade = w.readers.of<TradeReader>('20');
  const mocked: TradeReader = {
    ...trade,
    activeCaravan: () => caravan,
    merchantItems: () => [],
    depotItems: () => [],
    reputation: () => 4,
    marginPercent: () => 10,
    depotHauls: () => 0,
  };
  const readers = new Proxy(w.readers, {
    get(target, key) {
      if (key === 'of') return (id: string) => (id === '20' ? mocked : target.of(id));
      return Reflect.get(target, key);
    },
  }) as ReaderSet;
  const screen = new TradeSessionScreen({ readers, registry: w.game.registry, submit: () => {}, commandTick: () => {}, back: () => {} });
  const draw = (cols = 120) => { const s = surface(cols, 28); screen.draw(s); return s; };
  return { draw };
}

describe('T-1372 the trade screen title says how long the caravan stays', () => {
  it('ends with the days left in the title colour while two or more remain', () => {
    const s = screenWith({ civ: 'wildwood', state: 'atDepot', daysRemaining: 3 }).draw();
    const title = s.lines()[1]!.trimEnd();
    expect(title).toMatch(/^ {2}Trading with the Wildwood · Broker: .* · Reputation \+4 · Leaving in 3 days$/);
    expect(fgOfText(s, 1, 'Leaving in 3 days')).toBe(hexOf(theme.key));
  });

  it('says "Leaving tomorrow" on the last day, in the alert colour', () => {
    const s = screenWith({ civ: 'wildwood', state: 'atDepot', daysRemaining: 1 }).draw();
    expect(s.lines()[1]!.trimEnd()).toMatch(/· Reputation \+4 · Leaving tomorrow$/);
    expect(fgOfText(s, 1, 'Leaving tomorrow')).toBe(hexOf(theme.alert));
  });

  it('counts no days while a raid holds the stay', () => {
    const s = screenWith({ civ: 'wildwood', state: 'atDepot', daysRemaining: 1, held: true }).draw();
    expect(s.lines()[1]!.trimEnd()).toMatch(/· Reputation \+4 · Stays until the danger is over$/);
    // Nor does the line over the empty right column, which would say that they leave soon.
    const text = s.lines().map((line) => line.slice(60).trim()).join(' ');
    expect(text).toContain('they stay until the danger is over.');
    expect(text).not.toContain('leave soon');
    expect(fgOfText(s, 1, 'Stays until')).toBe(hexOf(theme.key));
  });

  it('keeps the days left at the right of a compact title', () => {
    const s = screenWith({ civ: 'wildwood', state: 'atDepot', daysRemaining: 2 }).draw(64);
    expect(s.lines()[1]!.trimEnd()).toMatch(/Trading 0 · Rep \+4 · Leaving in 2 days$/);
  });

  it('says nothing of a stay while the caravan is not at the depot', () => {
    const s = screenWith({ civ: 'wildwood', state: 'leave', daysRemaining: 0 }).draw();
    expect(s.lines()[1]).not.toContain('Leaving');
  });
});
