/**
 * T-1445 (play-test 29): before any harvest, with no farm at all, the miasma note of a fortress with a
 * food surplus said "The hall grows more than it eats". The food was the party's provisions and the
 * gatherers' berries. As T-1389 did for the rot note, until a farm has borne (`UiState.cropHarvested`)
 * the miasma note gives the cure alone; from the first harvest it says why as before.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState, type UiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

/** Two dwarves, 5 raw meat left to rot indoors on a stockpile, and a season's cured meat: a surplus whose rot spreads miasma. */
function setup(seed: string): { w: TestWorld; f: FortressScreen; ui: UiState } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 10 * TICKS_PER_DAY });
  const ui = defaultUiState(Z);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui, submit: (cmd) => { w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const f = new FortressScreen(host, keymap, strings);
  for (let k = 0; k < 2; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z) });
  const tile = w.index(12, 12, Z);
  w.map.setFlag(tile, TileFlag.Outdoor, false);
  w.forceTemperature(tile, 20);
  w.zone('stockpile', [tile]);
  w.submit({ type: 'ForbidItem', itemId: w.spawnItem('raw_meat', 'boar_meat', tile, 5), on: true });
  w.submit({ type: 'ForbidItem', itemId: w.spawnItem('cured_meat', 'boar_meat', w.index(14, 12, Z), 40), on: true });
  w.game.world.onEvents((batch) => f.onEvents(batch));
  return { w, f, ui };
}

const miasmaNotes = (f: FortressScreen): string[] => f.log.lines.filter((l) => l.key === 'announce.miasma_surplus').map((l) => l.text);

describe('T-1445 before the first harvest the miasma note does not say the hall grows more than it eats', () => {
  it('no farm has borne: the note names the rot and the cure only', () => {
    const { w, f, ui } = setup('t1445-unfarmed');
    w.step(7 * TICKS_PER_DAY + TICKS_PER_HOUR);
    expect(ui.cropHarvested).toBe(false);
    const notes = miasmaNotes(f);
    expect(notes.length).toBeGreaterThan(0);
    for (const text of notes) {
      expect(text).not.toContain('grows more than it eats');
      expect(text).toMatch(/^Rotten food spreads miasma: 5 rotten boar meat in Stockpile #1( \([A-Za-z]+\))?\. A refuse stockpile outdoors, or a dump, takes rotten food away\.$/);
    }
  });

  it('after a harvest, while something grows, the note says the hall grows more than it eats', () => {
    const { w, f, ui } = setup('t1445-farmed');
    w.plantCrop(w.index(30, 30, Z), 'turnip');
    w.game.world.emit({ type: 'CropHarvested', tile: w.index(5, 5, Z), species: 'turnip', count: 1, farmerId: 0 });
    w.step(7 * TICKS_PER_DAY + TICKS_PER_HOUR);
    expect(ui.cropHarvested).toBe(true);
    const notes = miasmaNotes(f);
    expect(notes.length).toBeGreaterThan(0);
    for (const text of notes) expect(text).toContain('The hall grows more than it eats. A');
  });
});
