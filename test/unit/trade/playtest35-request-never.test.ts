/**
 * `panels.md` § Civilizations: a request for a good that is on no list of a people's says that no caravan of
 * theirs brings it. Three requests for powder kegs stood for two years with nothing to say they were in vain.
 */
import { describe, expect, it } from 'vitest';
import { computeLayout } from '@render/cellbuffer';
import { everBrings } from '@systems/trade';
import { drawCivilizationsPanel } from '@ui/panels/civilizations';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { contentRegistry } from '../../../src/content/loader';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings, surface } from '../ui/ui-fixture';

describe('a request for what a people never brings', () => {
  it('knows the lists, and says of a good that hangs on the site that it may come', () => {
    const registry = contentRegistry();
    for (const civ of ['mountainhome', 'hillfolk', 'wildwood'] as const) expect(everBrings(registry, civ, 0, 'powder_keg')).toBe(false);
    expect(everBrings(registry, 'mountainhome', 0, 'anvil')).toBe(true);
    expect(everBrings(registry, 'hillfolk', 0, 'honey')).toBe(true);
    expect(everBrings(registry, 'hillfolk', 0, 'camel')).toBe(true);
    expect(everBrings(registry, 'wildwood', 0, 'blasting_oil')).toBe(true);
  });

  it('the panel says it under the request and in the editor', () => {
    const w = new TestWorld({ seed: 'pt35-request', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(32), submit: (cmd) => w.submit(cmd),
      speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(80, 42, true), precondition: () => true,
      registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    };
    const f = new FortressScreen(host, keymap, strings);
    const panel = (): string => {
      const s = surface(36, 40);
      drawCivilizationsPanel(s, { col: 0, row: 0, cols: 36, rows: 40 }, f.civilizations, f.ctx, () => {});
      return s.lines().map((line) => line.trim()).join(' ').replace(/ +/g, ' ');
    };
    const civ = f.civilizations.civ();
    w.submit({ type: 'SetRequests', civ, entries: [{ itemType: 'powder_keg', priority: 1 }] });
    w.step(1);
    expect(panel()).toMatch(/powder keg: no \w+ caravan brings it\./);
    f.civilizations.openEditor();
    expect(panel()).not.toMatch(/caravan brings it/);
    f.civilizations.filter.value = 'powder keg';
    expect(panel()).toMatch(/Add: powder keg powder keg: no \w+ caravan brings it\./);
  });
});
