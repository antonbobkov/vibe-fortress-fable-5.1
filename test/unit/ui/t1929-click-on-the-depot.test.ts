/** T-1929: a click on the trade depot opens the depot, whoever stands on it and whatever lies there. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import type { TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import type { TradeReader } from '@systems/trade';
import { clickRung, creaturesAt, tileListRows } from '@ui/panels/look';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import type { CellPointer } from '@ui/screen';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, registry, strings } from './ui-fixture';

const LAYOUT = computeLayout(80, 42, true);

function screenOf(w: TestWorld): FortressScreen {
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => w.submit(cmd),
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => LAYOUT, precondition: () => false, registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  return new FortressScreen(host, keymap, strings);
}

function click(screen: FortressScreen, w: TestWorld, tile: TileIndex, button = 0): void {
  const { x, y } = w.game.world.map.unpack(tile);
  const at: CellPointer = { col: LAYOUT.map.col + x - screen.ui.camX, row: LAYOUT.map.row + y - screen.ui.camY, button, shift: false, ctrl: false, alt: false, meta: false };
  screen.pointerDown(at);
  screen.pointerUp(at);
}

describe('T-1929 a click on the depot', () => {
  it('opens the depot over a caravan\'s goods, a merchant and a log, and takes [m]; a right click lists the tile', () => {
    const w = new TestWorld({ seed: 't1929', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 31 * TICKS_PER_DAY });
    const depot = w.build('trade_depot', w.index(20, 20, Z), 'granite');
    const tiles = w.readers.of<BuildingsReader>('14').get(depot)?.footprint ?? [];
    w.until(() => w.readers.of<TradeReader>('20').activeCaravan()?.state === 'atDepot', 20 * TICKS_PER_DAY);
    const items = w.readers.of<ItemsReader>('13');
    const goods = tiles.find((t) => items.inContainer(depot).some((id) => items.tileOf(id) === t));
    const merchant = tiles.find((t) => creaturesAt(w.readers, t).length === 1);
    const bare = tiles.find((t) => t !== goods && creaturesAt(w.readers, t).length === 0);
    expect([goods, merchant, bare]).not.toContain(undefined);
    w.spawnItem('log', 'oak', bare as TileIndex);
    w.spawnItem('log', 'oak', goods as TileIndex);
    const screen = screenOf(w);
    // Twice over: the second click on an open depot keeps it open too.
    for (const tile of [goods, goods, merchant, bare, bare] as TileIndex[]) {
      click(screen, w, tile);
      expect(screen.ui.panel).toBe('depot');
      expect(screen.depot.selectedDepot(screen.ctx)).toBe(depot);
    }
    for (const tile of [goods, merchant, bare] as TileIndex[]) {
      click(screen, w, tile);
      expect(screen.key(press('m'))).toBe(true);
      expect(screen.ui.panel).toBe('stocks');
      screen.openPanel('log');
    }
    click(screen, w, goods as TileIndex, 2);
    expect(screen.ui.panel).toBe('look');
    expect(screen.lookAt.kind).toBe('tile');
    // The depot's own row stands first in the list, over the goods.
    expect(tileListRows(w.readers, registry, strings, goods as TileIndex).filter((r) => r.target?.kind !== 'creature')[0]?.target).toEqual({ kind: 'building', id: depot });
  });

  it('a trap and a floodgate come before what lies on them, as a door does; a bed does not', () => {
    const w = new TestWorld({ seed: 't1929-trap', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    let x = 10;
    for (const [type, before] of [['stone_fall_trap', true], ['cage_trap', true], ['floodgate_building', true], ['bed', false]] as const) {
      const at = w.index((x += 3), 10, Z);
      const id = w.build(type, at);
      const log = w.spawnItem('log', 'oak', at);
      expect(clickRung(w.readers, at), type).toEqual(before ? { kind: 'building', id } : { kind: 'item', id: log });
    }
  });
});
