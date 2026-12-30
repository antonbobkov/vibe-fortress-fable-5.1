/**
 * Play-test 65, finding 4: "furniture" sent to the depot leaves the hall's anvil and mechanisms behind and says so;
 * `Del` removes any zone; `PageDown` moves in the Build list; and marks made between Calm and the next tick are not
 * told of as out of reach.
 */
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { ItemCore } from '@systems/items';
import { computeLayout } from '@render/cellbuffer';
import type { PanelContext } from '@ui/panels/context';
import { doorsAboutToOpen } from '@ui/panels/designate';
import { drawStocksPanel } from '@ui/panels/stocks';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { TestWorld } from '../../scenarios/test-world';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { keymap, press, strings, surface } from './ui-fixture';

async function game(seed: string): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed, registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
  await g.start({ embark: 'default' });
  return g;
}

describe('furniture for the depot', () => {
  async function picker(seed: string) {
    const g = await game(seed);
    const world = g.host.world;
    const core = world.services.items as ItemCore;
    const type = (id: string): number => g.registry.table('items').index(id);
    // Only the furniture this test makes: the embark's anvil goes.
    for (const id of world.entities.with(C.Item)) if (['anvil', 'mechanism', 'chair', 'table'].some((t) => type(t) === world.entities.get(id, C.Item)?.type)) core.destroy(id, 'consumed');
    const at = g.host.readers.map.index(40, 30, g.ui.z);
    const make = (id: string, material: string, n: number): EntityId[] => Array.from({ length: n }, () => core.create(type(id), g.registry.table('materials').index(material), at, 1));
    const made = { chairs: make('chair', 'granite', 3), anvil: make('anvil', 'iron', 1), mechanisms: make('mechanism', 'granite', 2) };
    expect(world.applyCommand({ type: 'PlaceBuilding', buildingType: 'trade_depot', origin: g.host.readers.map.index(45, 8, g.ui.z), orientation: 0, materialChoice: 'granite' }).ok).toBe(true);
    const buildings = world.scheduler.byId('14') as BuildingsSystem;
    const depot = buildings.lastPlacedBuilding;
    buildings.completeNow(depot, g.registry.table('materials').index('granite'), 0);
    g.host.step(1);
    const panel = g.fortress.stocks;
    panel.startDepot(depot);
    g.fortress.openPanel('stocks');
    const notices: string[] = [];
    const ctx: PanelContext = { ...g.fortress.ctx, submit: () => {}, openPanel: () => {}, notice: (text: string) => { notices.push(text); } };
    const text = (): string => { const s = surface(60, 40); drawStocksPanel(s, { col: 0, row: 0, cols: 60, rows: 40 }, panel, ctx); return s.lines().join('\n'); };
    while (panel.selectedNode(ctx) !== 'furniture') panel.move(1, ctx);
    return { panel, ctx, notices, text, made };
  }

  it('the category leaves the anvil and the mechanisms, and says so at the pick and when it is sent', async () => {
    const f = await picker('young-hall-furniture');
    f.panel.toggleDepot(f.ctx);
    const chosen = [...f.panel.depotChosen];
    expect(chosen).toEqual(expect.arrayContaining(f.made.chairs));
    for (const id of [...f.made.anvil, ...f.made.mechanisms]) expect(chosen).not.toContain(id);
    const said = 'Kept 1 anvil and 2 mechanisms, which workshops and traps are made of. Their own row sends them.';
    expect(f.notices.at(-1)).toContain(said);
    expect(f.text()).toContain('3 parts kept');
    f.panel.confirmDepot(f.ctx);
    expect(f.notices.at(-1)).toMatch(/goods marked for/);
    expect(f.notices.at(-1)).toContain(said);
  });

  it('the anvil goes from its own row', async () => {
    const f = await picker('young-hall-anvil');
    f.panel.tree.expanded.add('furniture');
    while (f.panel.selectedNode(f.ctx) !== 'furniture/anvil') f.panel.move(1, f.ctx);
    f.panel.toggleDepot(f.ctx);
    expect([...f.panel.depotChosen]).toEqual(f.made.anvil);
    expect(f.panel.depotUnits(f.ctx).parts).toBe(0);
  });
});

function screenOn(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const layout = computeLayout(80, 42, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => { w.game.world.applyCommand(c); },
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => layout, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  return { w, screen: new FortressScreen(host, keymap, strings) };
}

describe('keys that were on one screen and not on another', () => {
  it.each(['stockpile', 'pasture'])('Delete removes a %s', (zoneType) => {
    const { w, screen } = screenOn(`young-hall-del-${zoneType}`);
    const tiles = [0, 1, 2, 3].map((n) => w.index(20 + n, 20, Z));
    expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType, tiles }).ok).toBe(true);
    const zones = w.readers.of<BuildingsReader>('14');
    const id = zones.zonesOfType(zoneType)[0]!;
    screen.openPanel('zones');
    screen.zones.selected = id;
    expect(screen.key(press('Delete'))).toBe(true);
    expect(zones.zonesOfType(zoneType)).toEqual([]);
  });

  it('PageDown and PageUp move by a page in the Build list', () => {
    const { w, screen } = screenOn('young-hall-page');
    w.step(1);
    screen.openPanel('build');
    screen.key(press('w'));
    screen.draw(surface(80, 42));
    expect(screen.build.listing).toBe(true);
    const page = screen.build.page;
    expect(page).toBeGreaterThan(1);
    screen.key(press('PageDown'));
    expect(screen.build.list.selected).toBe(page);
    screen.key(press('ArrowDown'));
    screen.key(press('PageUp'));
    expect(screen.build.list.selected).toBe(1);
    screen.key(press('PageUp'));
    expect(screen.build.list.selected).toBe(0);
  });
});

it('marks beyond a Lock on alert door are out of reach under Hearth, and no word of it between Calm and the next tick', () => {
  const { w, screen } = screenOn('young-hall-calm');
  const granite = w.game.registry.table('materials').index('granite');
  for (let y = 0; y < w.map.h; y += 1) if (y !== 20) w.game.world.services.terrain.setKind(w.index(20, y, Z), TileKind.Wall, granite);
  for (const y of [16, 18]) for (const x of [30, 31]) { w.carve(w.index(x, y, Z), TileKind.Wall, granite); w.discover(w.index(x, y, Z)); }
  w.spawnDwarf({ at: w.index(10, 20, Z) });
  const door = w.build('door', w.index(20, 20, Z), 'granite');
  expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' }).ok).toBe(true);
  w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' });
  w.step(200);
  expect(w.game.world.entities.get(door, C.Building)!.settings['alertLocked']).toBe(true);
  const dig = (y: number): string => { screen.clearNotice(); screen.tool.choose('d'); screen.commit({ x: 30, y, z: Z }, { x: 31, y, z: Z }); return screen.statusRow2(); };
  expect(dig(16)).toContain('no dwarf can reach it yet');
  w.game.world.applyCommand({ type: 'SetAlert', level: 'calm' });
  expect(doorsAboutToOpen(w.readers)).toBe(true);
  expect(dig(18)).not.toContain('reach');
  expect(w.map.designationAt(w.index(30, 18, Z))).not.toBe(0);
  w.step(1);
  expect(doorsAboutToOpen(w.readers)).toBe(false);
});
