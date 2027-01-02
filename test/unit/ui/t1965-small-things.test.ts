/** T-1965: small things from two years with the mouse alone (play-test 77). */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { BuildingsSystem } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import { drawDepotPanel } from '@ui/panels/depot';
import { WHEEL_LIST_MS } from '@ui/constants';
import { shownCursor } from '@ui/ui-state';
import { Mouse } from './mouse-fixture';
import { strings, surface } from './ui-fixture';

describe('T-1965 with the mouse', () => {
  let m: Mouse;
  const build = (type: string, x: number, y: number, z = m.g.ui.z): EntityId => {
    const { world, readers } = m.g.host;
    const placed = world.applyCommand({ type: 'PlaceBuilding', buildingType: type, origin: readers.map.index(x, y, z), orientation: 0, materialChoice: 'granite' });
    if (!placed.ok) throw new Error(`${type} ${placed.reason}`);
    const buildings = world.scheduler.byId('14') as BuildingsSystem;
    const id = buildings.lastPlacedBuilding;
    buildings.completeNow(id, m.g.registry.table('materials').index('granite'), 0);
    return id;
  };
  beforeAll(async () => { m = await Mouse.start('t1965'); }, 60_000);
  beforeEach(() => { m.g.fortress.openPanel(null); });
  afterEach(() => { vi.useRealTimers(); });

  it('1: with nobody marked Add is dim, and a click on it makes nobody a soldier', () => {
    const combat = m.g.host.readers.of<CombatReader>('16');
    const { military } = m.g.fortress;
    const dwarves = m.g.host.readers.of<{ list(): readonly EntityId[] }>('10').list();
    m.g.host.submit({ type: 'CreateSquad', name: 'The Oaks', leaderId: dwarves[0] as EntityId, members: [dwarves[0] as EntityId] });
    m.g.fortress.openPanel('military');
    m.g.render();
    const squad = combat.squads()[0]!;

    m.click('[a] add', 5, 'The Oaks');
    expect(military.memberChoice?.kind).toBe('add');
    m.click('[Enter] add', 10, 'Add: 0 marked');
    expect(military.memberChoice?.kind).toBe('add');
    expect(combat.squad(squad.id)?.members).toHaveLength(1);
    const first = m.find('Add: 0 marked');
    m.clickAt(first.col + 4, first.row + 2);
    expect(m.text).toContain('Add: 1 marked');
    m.click('[Enter] add', 10, 'Add: 1 marked');
    expect(combat.squad(squad.id)?.members).toHaveLength(2);
  });

  it('2: for half a second after the wheel turned a list it does nothing to the map', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    m.g.fortress.openPanel('jobs');
    m.g.render();
    const title = m.find('Jobs', '', 90);
    const z = m.g.ui.z;
    m.move(title.col + 4, title.row + 3);
    m.wheel(1);
    m.move(30, 30);
    m.wheel(1);
    expect(m.g.ui.z).toBe(z);
    vi.advanceTimersByTime(WHEEL_LIST_MS + 1);
    m.wheel(1);
    expect(m.g.ui.z).not.toBe(z);
    m.wheel(-1);
    expect(m.g.ui.z).toBe(z);
  });

  it('4: a lever names the level of each door, and the door under the pointer is marked on the map', () => {
    const lever = build('lever', 40, 8);
    const door = build('floodgate_building', 46, 8);
    m.g.fortress.openBuilding(lever);
    m.g.render();
    m.click('[i] link', 5, 'Lever');
    const at = m.find(`· z${m.g.ui.z}`, 'Link');
    expect(m.g.fortress.pointedPlace()).toBeNull();
    m.move(at.col, at.row);
    const p = m.g.host.readers.map.unpack(m.g.host.readers.entities.get(door, C.Building)!.origin);
    expect(m.g.fortress.pointedPlace()).toEqual({ x: p.x, y: p.y });
    // On another level nothing is marked in its place.
    m.g.fortress.ui.z -= 1;
    expect(m.g.fortress.pointedPlace()).toBeNull();
    m.g.fortress.ui.z += 1;
    m.move(30, 30);
    expect(m.g.fortress.pointedPlace()).toBeNull();
  });

  it('5: center on a dwarf puts him in the middle and marks his tile', () => {
    m.g.fortress.openPanel('units');
    m.g.centerOn(5, 5, m.g.ui.z);
    m.g.render();
    m.click('[c] center');
    const p = m.g.host.readers.entities.get(m.g.fortress.units.selectedId(m.g.fortress.ctx), C.Position)!;
    expect(shownCursor(m.g.ui)).toEqual({ x: p.x, y: p.y });
    expect((m.g as unknown as { isoView: { centre(): { x: number; y: number } } }).isoView.centre()).toMatchObject({ x: p.x, y: p.y });
  });

  it('7: a new farm plot without a crop says so in the line that says it was made', () => {
    const { fortress } = m.g;
    const { map } = m.g.host.readers;
    fortress.openPanel('zones');
    fortress.zones.choose('f');
    let at: { x: number; y: number } | null = null;
    for (let y = 4; y < 90 && at === null; y += 1) for (let x = 4; x < 90 && at === null; x += 1) if (fortress.zones.tileOk(fortress.ctx, 'farm_plot', map.index(x, y, fortress.ui.z))) at = { x, y };
    const z = fortress.ui.z;
    fortress.commitZone({ ...at!, z }, { ...at!, z });
    expect(fortress.statusRow2()).toBe('Farm plot #1 made: 1 tile. No crop is chosen yet: pick one for each season.');
  });
});

describe('T-1965 lines that were cut', () => {
  it('3: a kind with nothing left to send says so whole at the sidebar\'s width, and a long name gives way', async () => {
    const m = await Mouse.start('t1965-depot');
    const { world, readers } = m.g.host;
    expect(world.applyCommand({ type: 'PlaceBuilding', buildingType: 'trade_depot', origin: readers.map.index(45, 8, 32), orientation: 0, materialChoice: 'granite' }).ok).toBe(true);
    const buildings = world.scheduler.byId('14') as BuildingsSystem;
    const depot = buildings.lastPlacedBuilding;
    buildings.completeNow(depot, m.g.registry.table('materials').index('granite'), 0);
    const panel = m.g.fortress.depot;
    panel.select(m.g.fortress.ctx, depot);
    const offer = { name: 'figurines', count: 1, value: 10 };
    vi.spyOn(panel, 'slots').mockReturnValue(['turnip easy meals', 'rhyolite rings', 'a very long name of a kind of goods'].map((name) => ({ name, offer: null })).concat([{ name: 'figurines', offer }] as never) as never);
    const s = surface(35, 40);
    drawDepotPanel(s, { col: 0, row: 0, cols: 35, rows: 40 }, panel, m.g.fortress.ctx, () => {});
    const text = s.lines().join('\n');
    expect(text).toContain('[1] turnip easy meals: none left');
    expect(text).toContain('[2] rhyolite rings: none left');
    expect(text).toMatch(/\[3\] a very long .*»: none left/);
    expect(strings.get('ui.depot.offer.gone', { key: 1, goods: 'x' })).not.toContain('»');
  }, 60_000);

  it('3: what a tomb says of its coffins is whole', () => {
    return Mouse.start('t1965-tomb').then((m) => {
      const { fortress } = m.g;
      const { map } = m.g.host.readers;
      fortress.openPanel('zones');
      m.g.render();
      fortress.zones.choose('t');
      const z = fortress.ui.z;
      for (let y = 10; y < 60 && fortress.zones.selected === 0; y += 1) {
        if (fortress.zones.tileOk(fortress.ctx, 'tomb', map.index(30, y, z))) fortress.commitZone({ x: 30, y, z }, { x: 32, y, z });
      }
      m.g.host.submit({ type: 'SetZoneSetting', zoneId: fortress.zones.selected, key: 'coffins_ready', value: 1 });
      m.g.render();
      const said = m.surface.lines().map((l) => l.slice(l.lastIndexOf('│') > 90 ? l.indexOf('│', 90) + 1 : 100).replace(/│\s*$/, '').trim()).join(' ');
      expect(said).toContain('far end first');
      expect(said).toContain('change it.');
    });
  }, 60_000);
});
