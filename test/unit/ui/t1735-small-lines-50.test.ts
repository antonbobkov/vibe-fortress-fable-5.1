/** T-1735: the small lines of play-test 50, each said as it is. */

import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { TileIndex } from '@core/types';
import type { TerrainSystem } from '@systems/terrain';
import type { WorkshopsReader } from '@systems/workshops';
import { computeLayout } from '@render/cellbuffer';
import type { PanelContext } from '@ui/panels/context';
import { hostileFields } from '@ui/panels/look-hostile';
import { StocksPanel } from '@ui/panels/stocks';
import { activityLabel } from '@ui/panels/units';
import { stolenGoodsText, stolenOf } from '@ui/raid-lines';
import { EmbarkScreen } from '@ui/screens/embark';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, registry, strings, surface } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;
const LAYOUT = computeLayout(80, 42, true);

function screenOf(w: TestWorld): FortressScreen {
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z),
    submit: (cmd: Command) => { w.submit(cmd); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => LAYOUT, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  return new FortressScreen(host, keymap, strings);
}

describe('T-1735 small lines of play-test 50', () => {
  const w = new TestWorld({ seed: 't1735', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ctx: PanelContext = {
    readers: w.readers, registry: w.game.registry, strings,
    submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
  };
  const world = w.game.world;

  it('an order says what one takes, and says its new count when it changes', () => {
    const shop = w.build('carpenter', w.index(20, 20, Z));
    w.spawnItem('log', 'oak', w.index(24, 24, Z));
    w.spawnItem('bar', 'iron', w.index(25, 24, Z));
    w.step(1);
    const screen = screenOf(w);
    screen.orders.workshopId = shop;
    screen.openPanel('orders');
    screen.orders.openPicker(screen.ctx, { workshopId: shop, recipeId: 'make_shield_wood' });
    screen.key(press('Enter'));
    expect(screen.currentNotice).toMatch(/^Ordered: ×1 .*[Ss]hield.* · 1 log and 1 .*bar each$/);
    w.step(1);
    expect(w.readers.of<WorkshopsReader>('12').ordersOf(shop)).toHaveLength(1);
    screen.draw(surface(80, 42));
    screen.key(press('+'));
    expect(screen.currentNotice).toMatch(/^Ordered: ×2 .* each$/);
  });

  it('stocks leave out what a hostile at large carries, and count a caged one\'s', () => {
    const raider = w.spawnCreature('gloam_warrior', w.index(50, 50, Z), 'hostile:gloam');
    world.entities.add(raider, C.Hostile, { partyId: 0, role: 'warriors', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 });
    const sword = w.spawnItem('short_sword', 'iron', w.index(50, 50, Z));
    const type = w.game.registry.table('items').index('short_sword');
    const counted = (): number => new StocksPanel().totals(ctx).itemIds.get(type)?.length ?? 0;
    expect(counted()).toBe(1);
    world.entities.get(sword, C.Item)!.carriedBy = raider;
    expect(counted()).toBe(0);
    world.entities.get(raider, C.Creature)!.cagedIn = sword;
    expect(counted()).toBe(1);
  });

  it('raiders escape with bones, not with a bones', () => {
    const took = (itemType: string, material: string): string => stolenGoodsText(strings, [stolenOf(strings, registry, { itemType, material, count: 1 })!]);
    expect(took('bone_pile', 'bone')).toMatch(/^[a-z ]*bones$/);
    expect(took('bone_pile', 'bone')).not.toMatch(/^an? /);
    expect(took('short_sword', 'iron')).toBe('an iron short sword');
  });

  it('a civilian under the hearth alert goes to shelter, then is in it', () => {
    const dwarf = w.spawnDwarf({ at: w.index(30, 40, Z) });
    Object.assign(world.entities.get(dwarf, C.Brain)!, { behavior: 'retreat', activity: 'Retreating', targetTile: w.index(34, 40, Z) });
    expect(activityLabel(ctx, dwarf)).toBe('Going to shelter');
    world.entities.get(dwarf, C.Brain)!.targetTile = w.index(30, 40, Z);
    expect(activityLabel(ctx, dwarf)).toBe('In shelter');
  });

  it('a wight that walked in is no restless dead', () => {
    const wight = w.spawnCreature('barrow_wight', w.index(60, 50, Z), 'hostile:undead');
    world.entities.add(wight, C.Hostile, { partyId: 0, role: 'restless', behaviorState: 'attack', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0, quiet: true });
    const role = hostileFields({ readers: w.readers, registry: w.game.registry, strings, shown: () => true }, wight).find((f) => f.name === 'role');
    expect(role?.value[0]?.text).toBe('wight, come for what was taken from its grave');
  });

  it('a supply line at its limit says so beside it', () => {
    const s = new EmbarkScreen(registry, 't1735', { name: 'Greenhollow', peril: 0, tempC: 12 }, { embark: () => {}, back: () => {} }, keymap, strings);
    s.session.apply({ type: 'SetSupply', entry: 'e_mechanism', count: 3 });
    s.key(press('2'));
    s.key(press('/'));
    for (const ch of 'mechanism') s.key(press(ch));
    s.key(press('Enter'));
    const row = (): string => { const out = surface(120, 45); s.draw(out); return out.lines().find((l) => l.includes('Mechanism')) ?? ''; };
    expect(row()).not.toContain('at most');
    s.key(press('+'));
    expect(row()).toContain('4 at most');
  });

  it('a click on a carved tile of a hall opens the hall with the carving over its settings', () => {
    const tiles = [w.index(12, 10, Z), w.index(13, 10, Z)];
    w.zone('dining_hall', tiles);
    const engraverId = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Runa Ashmark' });
    (world.scheduler.byId('03') as TerrainSystem).core.engravings.set(tiles[0] as TileIndex, { quality: 3, engraverId, motif: 1 });
    const screen = screenOf(w);
    const sidebar = (x: number): string => {
      const at = { col: LAYOUT.map.col + x - screen.ui.camX, row: LAYOUT.map.row + 10 - screen.ui.camY, button: 0, shift: false, ctrl: false, alt: false, meta: false };
      screen.pointerDown(at);
      screen.pointerUp(at);
      const s = surface(80, 42);
      screen.draw(s);
      return s.lines().map((l) => l.slice((LAYOUT.sidebar?.col ?? 0) + 1).trim()).join(' ');
    };
    const carved = sidebar(12);
    expect(screen.ui.panel).toBe('zones');
    expect(carved).toContain('Runa Ashmark');
    expect(sidebar(13)).not.toContain('Runa Ashmark');
  });
});
