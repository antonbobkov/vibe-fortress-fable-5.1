/**
 * T-1389 (play-test 28): in a fortress whose farms have never borne, the surplus is the party's
 * provisions, and the rot note does not tell the player to farm less; from the first harvest it does.
 * The first-week hint says how long food keeps and that the wagon and a Food stockpile's barrels keep it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState, fromSaved, toSaved, type UiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

/** Two dwarves, raw meat that rots within 3 days and a season's cured meat: a surplus that rots. */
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
  const keep = (id: EntityId): EntityId => { w.submit({ type: 'ForbidItem', itemId: id, on: true }); return id; };
  const warm = (x: number): TileIndex => { const t = w.index(x, 10, Z); w.forceTemperature(t, 20); return t; };
  keep(w.spawnItem('raw_meat', 'boar_meat', warm(10), 4));
  keep(w.spawnItem('cured_meat', 'boar_meat', warm(11), 30));
  w.step(4 * TICKS_PER_DAY - TICKS_PER_HOUR);
  w.game.world.onEvents((batch) => f.onEvents(batch));
  return { w, f, ui };
}

function surplusNote(f: FortressScreen): string | undefined {
  return f.log.lines.find((l) => l.key === 'announce.rot_surplus')?.text;
}

describe('T-1389 before the first harvest the surplus note does not say "farm less"', () => {
  it('no farm has borne: the note says to cook it or keep it in barrels, not to farm less', () => {
    const { w, f, ui } = setup('t1389-unfarmed');
    w.step(2 * TICKS_PER_HOUR);
    expect(ui.cropHarvested).toBe(false);
    const text = surplusNote(f);
    expect(text).toMatch(/^4 food will rot within 3 days\. The stores hold \d+ food, \d+ days' eating: cook it, or keep it in barrels on a Food stockpile\.$/);
    expect(text).not.toContain('farm less');
  });

  it('after a harvest, while something grows, the same surplus says to farm less, and the harvest is remembered across a save', () => {
    const { w, f, ui } = setup('t1389-farmed');
    w.plantCrop(w.index(30, 30, Z), 'turnip');
    w.game.world.emit({ type: 'CropHarvested', tile: w.index(5, 5, Z), species: 'turnip', count: 1, farmerId: 0 });
    w.step(2 * TICKS_PER_HOUR);
    expect(ui.cropHarvested).toBe(true);
    expect(surplusNote(f)).toMatch(/: farm less, or cook it and keep it in barrels\.$/);
    const loaded = defaultUiState(Z);
    fromSaved(loaded, toSaved(ui, []));
    expect(loaded.cropHarvested).toBe(true);
    f.resetHints();
    expect(ui.cropHarvested).toBe(false);
  });

  it('the first-week rot hint says how long food keeps, and that the wagon and a Food stockpile\'s barrels keep it', () => {
    const text = strings.get('hint.hint_rot');
    expect(text).toContain('two or three weeks');
    expect(text).toContain('In the wagon, or in a barrel on a Food stockpile [z], food keeps four times as long');
  });
});
