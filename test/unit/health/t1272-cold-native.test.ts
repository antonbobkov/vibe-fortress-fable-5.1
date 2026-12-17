/**
 * T-1272 (play-test 18): at Stillfield, a frostmarrow tundra of −38 °C nights, the wild yaks and a snow
 * leopard lay unconscious from frostbite on their own tundra for the rest of the year; Look listed
 * "light frost" a dozen times and more on each foreleg, and the Animals panel's Wild tab said "sleep"
 * where Units said "unconscious". Now an animal of the cold biomes takes frostbite only below its own
 * `coldC` (`creatures.md` § Cold tolerance; 17 § Wound creation), Look gives wounds that read the same
 * as one line with their count, and the Wild tab says "down" for an animal that is unconscious.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import { COLD_INJURY_C } from '@systems/materials/constants';
import { drawAnimalsPanel } from '@ui/panels/animals';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from '../ui/ui-fixture';

/** A flat world whose whole surface is held at `c` °C, so an animal that wanders stays in the cold. */
function frozen(seed: string, c: number): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let y = 0; y < w.map.h; y += 1) for (let x = 0; x < w.map.w; x += 1) w.forceTemperature(w.index(x, y, Z), c);
  return w;
}

const frost = (w: TestWorld, id: EntityId) =>
  w.game.world.entities.get(id, C.Body)!.parts.flatMap((p) => p.wounds).filter((wd) => wd.type === 'frost').length;

const COLS = 100;
const ROWS = 60;
const LAYOUT = computeLayout(COLS, ROWS, true);
const SIDE = LAYOUT.sidebar?.col ?? 0;

function screen(w: TestWorld): FortressScreen {
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { w.game.world.applyCommand(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => LAYOUT, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  return new FortressScreen(host, keymap, strings);
}

describe('T-1272 the animals of the cold biomes do not freeze where they live', () => {
  it('a day at −30 °C frostbites a dwarf and not a wild yak, a snow leopard or a reindeer', () => {
    expect(-30).toBeLessThan(COLD_INJURY_C);
    const cold = frozen('t1272-dwarf', -30);
    const dwarf = cold.spawnDwarf({ at: cold.index(10, 10, Z) });
    cold.step(TICKS_PER_DAY);
    expect(frost(cold, dwarf)).toBeGreaterThan(0);
    // The animals on a map of their own, where no dwarf frightens or draws them.
    const w = frozen('t1272-tundra', -30);
    const natives = ['yak', 'snow_leopard', 'reindeer'].map((s, i) => w.spawnCreature(s, w.index(20 + 4 * i, 20, Z), 'wild'));
    w.step(TICKS_PER_DAY);
    for (const id of natives) {
      expect(w.game.world.entities.alive(id)).toBe(true);
      expect(frost(w, id)).toBe(0);
    }
  });

  it('below its own coldC a yak is frostbitten too, and a cow, which has none, below COLD_INJURY_C', () => {
    const w = frozen('t1272-deep-cold', -70);
    const yak = w.spawnCreature('yak', w.index(10, 10, Z), 'wild');
    const cow = w.spawnTame('cow', w.index(12, 10, Z));
    w.step(TICKS_PER_DAY / 2);
    expect(frost(w, yak)).toBeGreaterThan(0);
    expect(frost(w, cow)).toBeGreaterThan(0);
    expect(w.game.registry.table<{ id: string; coldC?: number }>('creatures').byId('cow')?.coldC).toBeUndefined();
  });
});

describe('T-1272 Look gives repeated wounds one line, and the Wild tab says an animal is down', () => {
  it('a part with several light frost wounds reads "light frost ×n", once', () => {
    const w = frozen('t1272-look', -40);
    const dwarf = w.spawnDwarf({ at: w.index(10, 10, Z) });
    w.step(TICKS_PER_DAY);
    const f = screen(w);
    f.inspectCreature(dwarf);
    const s = surface(COLS, ROWS);
    f.draw(s);
    const rows = s.lines().map((line) => Array.from(line).slice(SIDE + 2).join('').trim());
    const counts = w.game.world.entities.get(dwarf, C.Body)!.parts.map((p) => p.wounds.filter((wd) => wd.type === 'frost' && wd.severity === 'light').length);
    const most = Math.max(...counts);
    expect(most).toBeGreaterThanOrEqual(3);
    // (The test surface draws `×` as the code page's `x`.)
    expect(rows, rows.join('\n')).toContain(`light frost x${most}`);
    // No part lists its frost twice: as many frost lines as parts with frost.
    expect(rows.filter((r) => r.startsWith('light frost')).length).toBe(counts.filter((n) => n > 0).length);
    expect(strings.get('ui.look.wound.count', { wound: 'light frost', n: 3 })).toBe('light frost ×3');
  });

  it('an unconscious wild animal is "down" on the Wild tab, as the Military panel says of a soldier, not "sleep"', () => {
    const w = new TestWorld({ seed: 't1272-down', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnDwarf({ at: w.index(10, 10, Z) });
    const yak = w.spawnCreature('yak', w.index(14, 10, Z), 'wild');
    w.step(2);
    w.game.world.emit({ type: 'CreatureStunned', id: yak, until: w.game.world.calendar.tick + 2000 });
    w.step(3);
    const f = screen(w);
    f.openPanel('animals');
    f.animals.tab = 1;
    const s = surface(36, 30);
    drawAnimalsPanel(s, { col: 0, row: 0, cols: 36, rows: 30 }, f.animals, f.ctx);
    const row = s.lines().map((line) => line.trim()).find((line) => line.startsWith('yak'));
    expect(row).toMatch(/ down$/u);
    expect(row).not.toContain('sleep');
    expect(row).not.toContain('»');
  });
});
