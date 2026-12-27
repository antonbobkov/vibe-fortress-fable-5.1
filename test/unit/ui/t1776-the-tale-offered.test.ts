/** T-1776, 27 § The tale: the line of a party's return opens its tale. T-1780, 24 § Announcements and the log, Loose and costly. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { computeLayout } from '@render/cellbuffer';
import { looseGoods, type LooseGoods } from '@ui/loose-goods';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { TURNED, WON, taleHall } from '../sorties/tale-hall';
import { keymap, press, strings } from './ui-fixture';

function stage(w: TestWorld) {
  const ui = defaultUiState(Z);
  const layout = computeLayout(80, 42, true);
  const speeds: number[] = [];
  const opened: number[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui, submit: (c) => w.submit(c), speed: () => 4, setSpeed: (s) => { speeds.push(s); },
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    openTale: (id) => { opened.push(id); },
  };
  return { ui, screen: new FortressScreen(host, keymap, strings), speeds, opened };
}

describe('T-1776 the way to the tale', () => {
  it('the line of the return offers the tale by a key; a death stops the game, and a raid without one does not', () => {
    const { h, fights } = taleHall([TURNED, WON]);
    const { screen, speeds, opened } = stage(h.w);
    const home = (n: number, dead: readonly number[]): GameEvent => ({
      type: 'SortieReturned', sortieId: n, place: h.order({ turnBack: 'never' }).place, outcome: 'won', home: fights[n - 1]!.result.home, dead, taken: [], beasts: [], sent: 5, takings: [], sought: null, left: 0, ours: 0,
    } as unknown as GameEvent);
    const v = (): boolean => screen.key(press('v'));
    v();
    expect(opened).toEqual([]);
    screen.onEvents([home(1, [])]);
    expect(screen.log.lines.at(-1)?.text).toContain('[v] The tale.');
    expect(screen.log.lines.at(-1)?.text).not.toContain('[Space]');
    expect(speeds).toEqual([]);
    screen.onEvents([home(2, fights[1]!.result.dead.map((d) => d.id))]);
    expect(screen.log.lines.at(-1)?.text).toContain('[v] The tale. [Space] goes on.');
    expect(speeds).toEqual([0]);
    v();
    expect(opened).toEqual([2]);
    // The save keeps what the line opens.
    const kept = fromSaved(defaultUiState(Z), toSaved(defaultUiState(Z), screen.log.lines));
    expect(kept.at(-1)?.tale).toBe(2);
  });
});

describe('T-1780 loose and costly', () => {
  it('goods that no stockpile takes are told after a week, and again only in the next season', () => {
    const w = new TestWorld({ seed: 't1780-loose', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnItem('ring', 'gold', w.index(20, 20, Z), 1);
    w.spawnItem('ring', 'gold', w.index(21, 20, Z), 1);
    w.spawnItem('raw_stone', 'granite', w.index(22, 20, Z), 1);
    w.step(2);
    const env = { readers: w.readers, registry: w.game.registry, strings };
    let state: LooseGoods | null = null;
    const look = (day: number): string => {
      const seen = looseGoods(env, state, day * TICKS_PER_DAY);
      state = seen.state;
      return seen.line?.text ?? '';
    };
    expect([look(0), look(6)]).toEqual(['', '']);
    expect(look(7)).toBe('2 rings lie loose: no stockpile takes them. Zones [z] sets what each takes.');
    expect([look(8), look(34)]).toEqual(['', '']);
    expect(look(35)).toContain('2 rings');
  });
});
