/** T-1966, T-1964: Help's Mouse rows are true, each done here with the mouse; the lines that tell what to do name the click. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { BuildingsSystem } from '@systems/buildings';
import { helpMouseRows } from '@ui/panels/help';
import { Mouse } from './mouse-fixture';
import { press, strings } from './ui-fixture';

describe('T-1966 the Mouse page of Help', () => {
  let m: Mouse;
  /** The screen cell of a tile of the level shown, put in the middle of the map. */
  const cellOf = (x: number, y: number): { col: number; row: number } => {
    const { fortress } = m.g;
    m.g.centerOn(x, y, m.g.ui.z);
    m.g.render();
    const size = m.g.atlas.cellPx;
    for (let row = 4; row < 60; row += 1) for (let col = 2; col < 90; col += 1) {
      const at = (fortress as unknown as { mapPointOf(q: unknown): { x: number; y: number } | null }).mapPointOf({ col, row, px: (col + 0.5) * size, py: (row + 0.5) * size });
      if (at?.x === x && at.y === y) return { col, row };
    }
    throw new Error('tile not on screen');
  };
  const camera = (): string => JSON.stringify([m.g.ui.camX, m.g.ui.camY]);
  const drag = (button: 0 | 1, shift = false): void => {
    m.move(40, 20, { button, shift });
    m.down();
    m.move(44, 22, { button, shift });
    m.move(50, 26, { button, shift });
    m.up();
  };
  const workshop = (x: number, y: number): EntityId => {
    const { world, readers } = m.g.host;
    const placed = world.applyCommand({ type: 'PlaceBuilding', buildingType: 'carpenter', origin: readers.map.index(x, y, m.g.ui.z), orientation: 0, materialChoice: 'granite' });
    if (!placed.ok) throw new Error(placed.reason);
    const buildings = world.scheduler.byId('14') as BuildingsSystem;
    const id = buildings.lastPlacedBuilding;
    buildings.completeNow(id, m.g.registry.table('materials').index('granite'), 0);
    return id;
  };
  beforeAll(async () => { m = await Mouse.start('t1966'); }, 60_000);
  beforeEach(() => { m.g.fortress.openPanel(null); m.g.fortress.clearNotice(); m.g.render(); });
  afterEach(() => { vi.useRealTimers(); });

  it('stands first in Keys, a row for each thing the mouse does', () => {
    m.click('[?] help', 5);
    m.click('[1] Keys', 5, 'Help');
    expect(m.text).toContain('Mouse');
    for (const graphics of [true, false]) {
      const rows = helpMouseRows(strings, graphics);
      expect(rows[0]).toMatchObject({ text: 'Mouse', heading: true });
      expect(rows).toHaveLength(12);
    }
  });

  it('the arrows beside the page number turn the page', () => {
    m.click('[?] help', 5);
    m.click('[1] Keys', 5, 'Help');
    expect(m.text).toMatch(/◄ page 1\/\d+ ►/);
    m.click('►', 0, 'Mouse');
    expect(m.text).toMatch(/◄ page 2\/\d+ ►/);
    m.click('◄', 0);
    expect(m.text).toMatch(/◄ page 1\/\d+ ►/);
  });

  it('click opens what it points at, right click lists the tile or puts the tool away', () => {
    const { fortress } = m.g;
    workshop(24, 30);
    const at = cellOf(25, 31);
    m.clickAt(at.col, at.row);
    expect(m.g.ui.panel).toBe('building');
    fortress.openPanel(null);
    const again = cellOf(25, 31);
    m.clickAt(again.col, again.row, { button: 2 });
    expect(m.g.ui.panel).toBe('look');
    expect(m.text).toContain('Here');
    fortress.openPanel(null);
    m.click('[d] designate');
    m.click('Dig', 1, 'Designate');
    expect(fortress.tool.active).toBe(true);
    m.clickAt(40, 20, { button: 2 });
    expect(fortress.tool.active).toBe(false);
  });

  it('a drag moves the map, Shift + drag marks a box; the middle button moves it with a tool too', () => {
    const { fortress } = m.g;
    cellOf(40, 40);
    let was = camera();
    drag(0);
    expect(camera()).not.toBe(was);
    expect(fortress.selection).toBeNull();
    was = camera();
    drag(0, true);
    expect(camera()).toBe(was);
    expect(fortress.selection).not.toBeNull();
    expect(fortress.statusRow2()).toMatch(/forbid.*dump.*depot/);
    fortress.key(press('Esc'));
    m.click('[d] designate');
    m.click('Dig', 1, 'Designate');
    was = camera();
    drag(1);
    expect(camera()).not.toBe(was);
    expect(fortress.tool.active).toBe(true);
    fortress.key(press('Esc'));
  });

  it('the wheel changes the level, turns a list over a panel, and zooms with Ctrl', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    m.move(40, 20);
    const z = m.g.ui.z;
    m.wheel(1);
    expect(m.g.ui.z).toBe(z + 1);
    m.wheel(-1);
    expect(m.g.ui.z).toBe(z);
    m.click('[?] help', 5);
    m.click('[1] Keys', 5, 'Help');
    const title = m.find('Mouse');
    m.move(title.col, title.row + 2);
    m.wheel(1);
    expect(m.g.fortress.help.scroll).toBeGreaterThan(0);
    expect(m.g.ui.z).toBe(z);
    m.g.fortress.help.scroll = 0;
    const scale = (): unknown => (m.g as unknown as { isoView: { camera(): { scale?: number; zoom?: number } } }).isoView.camera();
    const was = JSON.stringify(scale());
    vi.advanceTimersByTime(1000);
    const px = m.g.atlas.cellPx;
    m.g.wheel({ x: 40 * px, y: 20 * px, dx: 0, dy: -1, shift: false, ctrl: true, alt: false, meta: false });
    m.g.render();
    expect(m.g.ui.z).toBe(z);
    expect(JSON.stringify(scale())).not.toBe(was);
  });

  it('with a tool: two clicks make a box, two on one tile make one', () => {
    const { fortress } = m.g;
    m.click('[d] designate');
    m.click('Dig', 1, 'Designate');
    m.clickAt(40, 20);
    expect(fortress.tool.anchor).not.toBeNull();
    m.clickAt(40, 20);
    expect(fortress.tool.anchor).toBeNull();
    expect(fortress.tool.active).toBe(true);
    fortress.key(press('Esc'));
  });

  it('the fields of the bottom rows are buttons, and a right click on the speed changes it', () => {
    const { fortress } = m.g;
    const open = (text: string, panel: string): void => {
      fortress.openPanel(null);
      // Off the field before, whose tip stands in the keys' row.
      m.move(40, 20);
      m.click(text, 0);
      expect(m.g.ui.panel, text).toBe(panel);
    };
    open('Spring', 'calendar');
    open('☺', 'units');
    open('♥', 'mood');
    open('[≡] more', 'panels');
    for (const name of ['Animals', 'Threats', 'Civilizations', 'Log', 'Designate']) expect(m.text).toContain(name);
    fortress.openPanel(null);
    m.g.render();
    const speed = m.find('paused');
    m.clickAt(speed.col, speed.row);
    expect(m.g.host.speed()).toBe(1);
    const run = (fortress as unknown as { speedRegion: { col: number; row: number } }).speedRegion;
    m.clickAt(run.col, run.row, { button: 2 });
    expect(m.g.host.speed()).toBe(2);
    m.clickAt(run.col, run.row);
    expect(m.g.host.speed()).toBe(0);
  });

  it('a click on a message goes to its place, and on a name in the Log opens the dwarf', () => {
    const { fortress, host } = m.g;
    const id = host.readers.of<{ list(): readonly EntityId[] }>('10').list()[0] as EntityId;
    const name = host.readers.entities.get(id, C.Creature)?.name as string;
    fortress.log.lines.push({ tick: host.readers.calendar.tick, severity: 'note', text: `${name} waves from the hill.`, count: 1, focus: host.readers.map.index(20, 60, m.g.ui.z) });
    m.g.centerOn(60, 10, m.g.ui.z);
    m.g.render();
    const was = camera();
    m.click('waves from the hill', 2);
    expect(camera()).not.toBe(was);
    fortress.openPanel('log');
    m.g.render();
    const line = m.find(name.split(' ')[0] as string, 'Log', 100);
    m.clickAt(line.col + 1, line.row);
    expect(m.g.ui.panel).toBe('look');
    expect(m.text).toContain('[c] center');
  });
});

describe('T-1964 the lines that say what to do name the click', () => {
  it('each of them', () => {
    for (const id of ['ui.status.build_choose', 'ui.status.build_study', 'ui.build.help_list1', 'ui.build.help2', 'ui.build.help2_drag', 'ui.zone.list_keys', 'ui.zone.farm_keys1', 'ui.trade.keys_wide', 'ui.building.link_help', 'ui.military.no_weapon_stock', 'ui.military.no_ammo_stock']) {
      expect(strings.get(id), id).toMatch(/[Cc]lick/);
    }
  });
});
