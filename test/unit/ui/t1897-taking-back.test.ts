/**
 * T-1897, 24 § Input model, Taking back: `Ctrl+Z` takes back the last thing done with a map tool, whichever tool it was,
 * names it, and leaves what work has begun on.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import { buildKey } from '@systems/buildings';
import { JobsSystem } from '@systems/jobs';
import { jobKey, precondition, TerrainFacts } from '@systems/terrain';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

const p = (x: number, y: number) => ({ x, y, z: Z });

function hall(seed: string, running = false) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
  const facts = new TerrainFacts(w.game.registry);
  const sent: Command[] = [];
  const asked: string[] = [];
  let answer: ((yes: boolean) => void) | null = null;
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z),
    // Paused, a command is done as it is given; running, at the next tick.
    submit: (cmd) => { sent.push(cmd); if (running) w.submit(cmd); else w.game.world.applyCommand(cmd); },
    speed: () => (running ? 1 : 0), setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: (i, k) => precondition(w.map, i, k, facts),
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    confirm: (id, _params, done) => { asked.push(id); answer = done; },
  };
  const f = new FortressScreen(host, keymap, strings);
  w.game.world.onEvents((batch) => { f.onEvents(batch); });
  for (let x = 28; x < 52; x += 1) for (let y = 28; y < 52; y += 1) { w.discover(w.index(x, y, Z)); w.carve(w.index(x, y, Z), TileKind.Floor, w.game.registry.table('materials').index('granite')); }
  const b = w.readers.of<BuildingsReader>('14');
  return {
    w, f, sent, b, asked,
    yes: () => { answer?.(true); answer = null; },
    undo: (): string => { f.key(press('z', { ctrl: true })); return f.statusRow2(); },
    build: (category: string, id: string) => {
      f.openPanel('build');
      f.build.choose(category);
      const at = f.build.rows((f as unknown as { ctx: never }).ctx).findIndex((r) => r.id === id);
      expect(at, id).toBeGreaterThanOrEqual(0);
      f.build.list.selected = at;
    },
    mark: (key: string, a: readonly [number, number], c: readonly [number, number]) => {
      f.openPanel('designate');
      f.tool.choose(key);
      f.commit(p(...a), p(...c));
    },
    zone: (key: string, a: readonly [number, number], c: readonly [number, number]) => {
      f.openPanel('zones');
      f.zones.choose(key);
      f.commitZone(p(...a), p(...c));
    },
    planned: () => b.byType('door').concat(b.byType('table')).filter((id) => b.get(id)?.state === 'planned').length,
  };
}
describe('T-1897 Ctrl+Z takes back the last thing done', () => {
  it('a building placed after a box goes first, and the box stays marked until the next press', () => {
    const h = hall('t1897-order');
    h.mark('c', [30, 30], [32, 31]);
    const tile = h.w.index(30, 30, Z);
    expect(h.w.map.designationAt(tile)).toBe(Designation.Channel);
    h.build('f', 'table');
    h.f.place(p(40, 40));
    expect(h.planned()).toBe(1);
    expect(h.undo()).toBe('Taken back: Table.');
    expect(h.planned()).toBe(0);
    expect(h.w.map.designationAt(tile)).toBe(Designation.Channel);
    expect(h.undo()).toBe('Taken back: Channel (6 tiles).');
    expect(h.w.map.designationAt(tile)).toBe(Designation.None);
    expect(h.undo()).toBe('Nothing to undo.');
  });

  it('a box of buildings is one press; the one being built stays, and the line says so', () => {
    const h = hall('t1897-begun');
    h.build('f', 'table');
    h.f.placeMany(p(40, 40), p(42, 40));
    expect(h.planned()).toBe(3);
    h.w.step(1);
    const begun = h.b.at(h.w.index(41, 40, Z));
    begin(h.w, buildKey(begun));
    expect(h.undo()).toBe('Taken back: Table ×2. 1 more stays: work has begun.');
    expect(h.b.byType('table')).toEqual([begun]);
  });

  it('one whose work has begun is left alone, and one already cancelled is passed over', () => {
    const h = hall('t1897-alone');
    h.build('f', 'table');
    h.f.place(p(40, 40));
    h.f.place(p(44, 44));
    h.w.step(1);
    begin(h.w, buildKey(h.b.at(h.w.index(40, 40, Z))));
    h.w.game.world.applyCommand({ type: 'CancelBuilding', buildingId: h.b.at(h.w.index(44, 44, Z)) });
    expect(h.undo()).toBe('Table: work has begun. Click it to cancel it.');
    expect(h.b.at(h.w.index(40, 40, Z))).not.toBe(0);
  });

  it('a zone just drawn goes, and one drawn anew gets its old tiles back', () => {
    const h = hall('t1897-zone');
    h.zone('s', [30, 40], [32, 42]);
    const id = h.b.zonesOfType('stockpile')[0]!;
    h.f.zones.selected = id;
    h.f.zones.resizing = true;
    h.f.commitZone(p(30, 40), p(33, 43));
    expect(h.b.zone(id)?.tiles).toHaveLength(16);
    expect(h.undo()).toBe('Stockpile #1 is back to 9 tiles.');
    expect(h.b.zone(id)?.tiles).toHaveLength(9);
    expect(h.undo()).toBe('Taken back: Stockpile #1 (9 tiles).');
    expect(h.b.zone(id)).toBeUndefined();
    expect(h.asked).toEqual([]);
  });

  it('a stockpile asks only when goods came to it since it was drawn', () => {
    const h = hall('t1897-goods');
    h.w.spawnItem('log', 'oak', h.w.index(30, 40, Z));
    h.zone('s', [30, 40], [32, 42]);
    h.undo();
    expect(h.b.zonesOfType('stockpile')).toEqual([]);
    h.zone('s', [30, 40], [32, 42]);
    h.w.spawnItem('log', 'oak', h.w.index(31, 41, Z));
    h.undo();
    expect(h.asked).toEqual(['c_remove_stockpile_items']);
    expect(h.b.zonesOfType('stockpile')).toHaveLength(1);
    h.yes();
    expect(h.b.zonesOfType('stockpile')).toEqual([]);
    expect(h.f.statusRow2()).toBe('Taken back: Stockpile #1 (9 tiles).');
  });

  it('traffic goes back to what it was, and marks that were cleared come back with their priority', () => {
    const h = hall('t1897-traffic');
    const tile = h.w.index(30, 30, Z);
    const terrain = h.w.game.world.services.terrain;
    terrain.setFlag(h.w.index(31, 30, Z), TileFlag.Restricted, true);
    h.f.tool.priority = 2;
    h.mark('c', [30, 30], [31, 30]);
    h.f.tool.clearing = true;
    h.f.commit(p(30, 30), p(31, 30));
    expect(h.w.map.designationAt(tile)).toBe(Designation.None);
    expect(h.undo()).toBe('Marked again: 2 tiles.');
    expect(h.w.map.designationAt(tile)).toBe(Designation.Channel);
    expect(h.w.map.designationPriorityAt(tile)).toBe(2);
    h.f.clearHistory();
    h.f.tool.clearing = false;
    h.f.tool.choose('f');
    h.f.commit(p(30, 30), p(31, 30));
    expect(h.w.map.flagsAt(tile) & TileFlag.Restricted).not.toBe(0);
    expect(h.undo()).toMatch(/^Taken back: Traffic.* \(2 tiles\)\.$/);
    expect(h.w.map.flagsAt(tile) & TileFlag.Restricted).toBe(0);
    expect(h.w.map.flagsAt(h.w.index(31, 30, Z)) & TileFlag.Restricted).not.toBe(0);
  });

  it('while the game runs, a press in the same tick waits for the building to be there', () => {
    const h = hall('t1897-running', true);
    h.build('f', 'table');
    h.f.place(p(40, 40));
    h.undo();
    expect(h.sent.map((c) => c.type)).toEqual(['PlaceBuilding']);
    h.w.step(1);
    expect(h.sent.map((c) => c.type)).toEqual(['PlaceBuilding', 'CancelBuilding']);
    expect(h.f.statusRow2()).toBe('Taken back: Table.');
    h.w.step(1);
    expect(h.b.byType('table')).toEqual([]);
  });

  it('a mark on which work has begun stays, and is counted', () => {
    const h = hall('t1897-marks');
    h.mark('c', [30, 30], [32, 30]);
    h.w.step(1);
    const tile: TileIndex = h.w.index(31, 30, Z);
    begin(h.w, jobKey(Designation.Channel, tile));
    expect(h.undo()).toBe('Taken back: Channel (2 tiles). 1 more stays: work has begun.');
    expect(h.w.map.designationAt(tile)).toBe(Designation.Channel);
  });
});

/** Somebody has worked on it. */
function begin(w: TestWorld, key: string): void {
  const job = (w.game.world.scheduler.byId('11') as JobsSystem).board.byKey(key);
  expect(job, key).toBeDefined();
  (job as { progress: number }).progress = 10;
}
