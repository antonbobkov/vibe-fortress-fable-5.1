/**
 * Play-test 76: the depot picker cut "fine steel" to "fine st»" and "leather" to "le»" with four blank cells
 * beside it: the count was set in six cells and the value in eight, however short. The columns take what the
 * widest row needs and the names have the rest.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import { drawStocksPanel } from '@ui/panels/stocks';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

describe('play-test 76: names in the stocks list', () => {
  it('a stack six rows deep has its quality and its material whole', () => {
    const w = new TestWorld({ seed: 'p76-stocks', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    for (let k = 0; k < 3; k += 1) w.spawnItem('helm', 'steel', w.index(30 + k, 30, Z), 1, 2);
    w.spawnItem('helm', 'iron', w.index(30, 31, Z), 1);
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => w.submit(cmd),
      speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(80, 42, true), precondition: () => true,
      registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
      now: () => 1000, confirm: (_id, _params, reply) => reply(true),
    };
    const f = new FortressScreen(host, keymap, strings);
    f.stocks.filter.value = 'helm';
    f.stocks.depotSelection = 1;
    const s = surface(36, 30);
    drawStocksPanel(s, { col: 0, row: 0, cols: 36, rows: 30 }, f.stocks, f.ctx);
    const text = s.lines().join('\n');
    expect(text).toMatch(/fine steel +\[.\]/);
    expect(text).not.toContain('»');
  });
});
