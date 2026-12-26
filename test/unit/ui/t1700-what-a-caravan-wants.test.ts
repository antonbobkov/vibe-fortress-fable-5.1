/**
 * T-1700: what a newcomer is told of a caravan: the calendar lists what is to come (`panels.md`
 * § Calendar), an empty right side of the trade says what to do (`trade-session.md`), each title says
 * what it does (`fortress-screen.md` § Sidebar open), and each people what it pays well for.
 */
import { describe, expect, it } from 'vitest';
import type { ReaderSet } from '@core/readers';
import type { TradeReader } from '@systems/trade';
import { comingRows, drawCalendarPanel } from '@ui/panels/calendar';
import type { PanelContext } from '@ui/panels/context';
import { TradeSessionScreen } from '@ui/screens/trade_session';
import { UnitsPanel } from '@ui/panels/units';
import { TestWorld } from '../../scenarios/test-world';
import { press, registry, strings, surface } from './ui-fixture';

function world(): TestWorld {
  return new TestWorld({ seed: 't1700', world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
}

/** The world's readers with some of the trade reader's answers replaced. */
function withTrade(w: TestWorld, over: Partial<TradeReader>): ReaderSet {
  const mocked = { ...w.readers.of<TradeReader>('20'), ...over };
  return new Proxy(w.readers, {
    get(target, key) {
      if (key === 'of') return (id: string) => (id === '20' ? mocked : target.of(id));
      return Reflect.get(target, key);
    },
  }) as ReaderSet;
}

const ctxOf = (readers: ReaderSet): PanelContext => ({ readers, registry, strings } as unknown as PanelContext);

describe('T-1700 the calendar', () => {
  it('lists the seasons, the caravans as spans, and the feast, the soonest first', () => {
    const rows = comingRows(ctxOf(world().readers));
    expect(rows.map((r) => `${r.text}: ${r.when}`)).toEqual([
      'Summer begins: 28 days',
      'Hillfolk caravan: 32-45 days',
      'Wildwood caravan: 60-73 days',
      'Winter: crops freeze: 84 days',
      'The midwinter feast: 97 days',
      'Mountainhome caravan: 116-129 days',
    ]);
  });

  it('says a caravan is here, is due any day, or comes in a later year, and leaves out one that never comes', () => {
    const w = world();
    const year = w.readers.calendar.year;
    const said = (over: Partial<TradeReader>): string => comingRows(ctxOf(withTrade(w, over))).map((r) => `${r.text}: ${r.when}`).join('\n');
    expect(said({ activeCaravan: () => ({ civ: 'hillfolk', state: 'atDepot', daysRemaining: 3 }) })).toContain('Hillfolk caravan: is here');
    expect(said({ schedule: () => ({ hillfolk: 'spring' }), dueYear: () => year })).toContain('Hillfolk caravan: 4-17 days');
    expect(said({ awayUntil: (civ) => (civ === 'hillfolk' ? year + 2 : civ === 'wildwood' ? Infinity : 0) })).toMatch(/Hillfolk caravan: 256-269 days$/);
    expect(said({ awayUntil: (civ) => (civ === 'wildwood' ? Infinity : 0) })).not.toContain('Wildwood');
  });

  it('fits the narrowest sidebar: no row is cut', () => {
    const s = surface(35, 24);
    drawCalendarPanel(s, { col: 0, row: 0, cols: 35, rows: 24 }, ctxOf(world().readers));
    expect(s.lines().join('\n')).toContain('── To come ──');
    expect(s.lines().join('\n')).not.toContain('»');
  });
});

describe('T-1700 the trade with nothing of ours at the depot', () => {
  it('says what to do and how long they stay, and [m] opens the goods to send', () => {
    const w = world();
    let days = 2;
    let moved = 0;
    const readers = withTrade(w, { activeCaravan: () => ({ civ: 'hillfolk', state: 'atDepot', daysRemaining: days }), merchantItems: () => [], depotItems: () => [], depotHauls: () => 0 });
    const screen = new TradeSessionScreen({ readers, registry, submit: () => {}, commandTick: () => {}, back: () => {}, moveGoods: () => { moved += 1; } });
    const text = (): string => { const s = surface(140, 40); screen.draw(s); return s.lines().map((l) => l.slice(70).trim()).join(' ').replace(/ +/g, ' '); };
    expect(text()).toContain('Nothing of ours is at the depot. [m] sends goods there; they stay 2 days more.');
    days = 1;
    expect(text()).toContain('they leave soon');
    expect(screen.key(press('m'))).toBe(true);
    expect(moved).toBe(1);
  });
});

describe('T-1700 the titles and the peoples', () => {
  it('a title names its best dwarf only when one has the skill', () => {
    const w = world();
    const panel = new UnitsPanel();
    const dwarves = w.readers.of<{ list(): number[]; skill(id: number, s: string): number }>('10');
    const best = Math.max(...dwarves.list().map((id) => dwarves.skill(id, 'trading')));
    expect(panel.titleLine(ctxOf(w.readers), 'broker')).toMatch(best > 0 ? new RegExp(`Best at Trading: .+ \\(${best}\\)\\.$`) : /Nobody knows Trading yet\.$/);
    expect(panel.titleLine(ctxOf(w.readers), 'thane')).toBe('Wants a fine bedroom, and has a wish each season.');
  });

  it('what a people is said to pay well for, it does', () => {
    const rows = registry.derived<readonly { civ: string; key: string; percent: number }[]>('preferences');
    const pays = (civ: string, part: string): number => rows.find((r) => r.civ === civ && r.key.includes(part))?.percent ?? 100;
    const named: Readonly<Record<string, readonly string[]>> = {
      mountainhome: ['stone/gem_cut', 'craft/*', 'drink/*'], hillfolk: ['bar/*', 'weapon/*', 'salt', 'glass', 'food/meat/cured'],
      wildwood: ['stone/gem_cut', 'textile/cloth', 'clothing/*', 'creatures'],
    };
    for (const [civ, parts] of Object.entries(named)) for (const part of parts) expect(pays(civ, part), `${civ} ${part}`).toBeGreaterThanOrEqual(120);
    expect(pays('wildwood', 'wood')).toBeLessThan(100);
  });
});
