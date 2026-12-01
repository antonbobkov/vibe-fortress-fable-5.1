/**
 * Golden render `t837-charges` (T-837; 23 § Compositor step 5): a dug room at z 25 of the
 * `flat-test` rock with a charge of two powder kegs packed in its north wall (`δ` in
 * `charcoal_gray` on the wall's black) and a cask of blasting oil packed in its floor (`δ` in
 * `honey_amber` on the floor's background).
 */

import { describe, it, expect } from 'vitest';
import { STATUS_ROWS } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import { LOG_ROWS } from '@render/constants';
import type { TerrainSystem } from '@systems/terrain';
import { TestWorld } from '../../scenarios/test-world';
import { asRows, compose, readGolden, updating, writeGolden } from './render-fixtures';

const NAME = 't837-charges';
const COLS = 12;
const ROWS = 7 + LOG_ROWS + STATUS_ROWS;
const Z = 25;

describe('T-837 golden: t837-charges', () => {
  it('matches test/golden/render/t837-charges.json', () => {
    const w = new TestWorld({ seed: 't837-charges', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    for (let y = 40; y <= 46; y += 1) {
      for (let x = 40; x <= 51; x += 1) {
        const i = w.index(x, y, Z);
        if (x >= 41 && x <= 50 && y >= 42 && y <= 45) w.carve(i, TileKind.Floor);
        w.map.setFlag(i, TileFlag.Discovered, true);
      }
    }
    const core = (w.game.world.scheduler.byId('03') as TerrainSystem).core;
    const powder = w.game.registry.table('materials').index('blasting_powder');
    core.layCharge({ tile: w.index(44, 41, Z), kegs: 2, byId: 0, material: powder, litAt: -1 });
    core.layCharge({ tile: w.index(48, 44, Z), kegs: 4, byId: 0, material: powder, litAt: -1, item: 'blasting_oil', count: 1 });
    const view = { camX: 40, camY: 40, z: Z, sidebarOpen: false, cursor: null };
    const cells = asRows(compose(w.readers, view, COLS, ROWS));
    if (updating(NAME)) {
      writeGolden(NAME, { $note: `npm run golden:update -- render/${NAME}; a keg charge in the north wall at (44,41), an oil charge in the floor at (48,44)`, view: { seed: 't837-charges', camX: 40, camY: 40, z: Z, cols: COLS, rows: ROWS }, cells });
    }
    const golden = readGolden(NAME);
    expect(golden).not.toBeNull();
    expect(cells).toEqual(golden?.cells);
  });
});
