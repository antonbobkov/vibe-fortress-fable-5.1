/**
 * reports/audits/2027-01-01-faults-in-the-hall.md: rules of the peaceful hall, each tested alone by its own author, where two of
 * them meet. What `Ctrl+Z` takes back (24 § Input model, Taking back), the pieces left to builds that name theirs (14 § Placement
 * 2, Any material), the Thane's wish, and the vials that go to a thing first (12 § Studies).
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import type { GameEvent } from '@core/events';
import { Designation, TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import { precondition, TerrainFacts } from '@systems/terrain';
import type { WorkshopsReader } from '@systems/workshops';
import { AnnouncementLog } from '@ui/announcements';
import { jobBlockText } from '@ui/messages';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

const p = (x: number, y: number) => ({ x, y, z: Z });

/** A paused hall on a stone floor with its screen, where a command is done as it is given. */
function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const { registry } = w.game;
  const facts = new TerrainFacts(registry);
  const sent: Command[] = [];
  const results: boolean[] = [];
  const give = (cmd: Command): boolean => { const ok = w.game.world.applyCommand(cmd).ok; sent.push(cmd); results.push(ok); return ok; };
  const host: FortressHost = {
    readers: w.readers, registry, ui: defaultUiState(Z), submit: give,
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: (i, k) => precondition(w.map, i, k, facts),
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    confirm: (_id, _params, done) => { done(true); },
  };
  const f = new FortressScreen(host, keymap, strings);
  w.game.world.onEvents((batch) => { f.onEvents(batch); });
  const at = (x: number, y: number) => w.index(x, y, Z);
  for (let x = 28; x < 52; x += 1) for (let y = 28; y < 52; y += 1) { w.discover(at(x, y)); w.carve(at(x, y), TileKind.Floor, registry.table('materials').index('granite')); }
  const b = w.readers.of<BuildingsReader>('14');
  const jobs = w.readers.of<JobsReader>('11');
  const wall = (x: number, y: number): void => { w.game.world.services.terrain.setKind(at(x, y), TileKind.Wall, 1); };
  return {
    w, f, sent, results, b, at, wall,
    undo: (): string => { f.key(press('z', { ctrl: true })); return f.statusRow2(); },
    tool: (id: string) => {
      f.openPanel('build');
      f.build.choose('f');
      f.build.list.selected = f.build.rows((f as unknown as { ctx: never }).ctx).findIndex((r) => r.id === id);
    },
    mark: (key: string, a: readonly [number, number], c: readonly [number, number], priority = 5) => { f.openPanel('designate'); f.tool.choose(key); f.tool.priority = priority as never; f.commit(p(...a), p(...c)); },
    zone: (a: readonly [number, number], c: readonly [number, number]) => { f.openPanel('zones'); f.zones.choose('s'); f.commitZone(p(...a), p(...c)); },
    /** A doorway with walls to its north and south. */
    doorway: (x: number, y: number) => { wall(x, y - 1); wall(x, y + 1); return at(x, y); },
    order: (buildingType: string, origin: number, materialChoice: string | number = 0) => { expect(give({ type: 'PlaceBuilding', buildingType, origin, orientation: 0, materialChoice } as never)).toBe(true); },
    state: (origin: number) => b.get(b.at(origin))?.state,
    material: (origin: number) => registry.table<{ id: string }>('materials').byIndex(b.get(b.at(origin))?.material ?? 0)?.id,
    job: (origin: number) => jobs.list().find((j) => j.data['building'] === b.at(origin)),
    why: (origin: number) => { const job = jobs.list().find((j) => j.data['building'] === b.at(origin))!; return (jobBlockText({ readers: w.readers, registry, strings } as never, job) as { short: string } | null)?.short; },
  };
}

describe('Ctrl+Z where something else was done since', () => {
  it('a stockpile made smaller comes back but for the tiles another zone has taken, and the words say how many', () => {
    const h = hall('meet-resize');
    h.zone([30, 30], [33, 33]);
    const first = h.b.zoneAt(h.at(30, 30));
    h.f.zones.selected = first;
    h.f.zones.resizing = true;
    h.f.commitZone(p(30, 30), p(31, 31));
    expect(h.b.zone(first)?.tiles).toHaveLength(4);
    // The second one is made by other hands than the tool's, so the resize is the last thing done with it.
    expect(h.w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'stockpile', tiles: [h.at(33, 32), h.at(33, 33)] } as never).ok).toBe(true);
    expect(h.undo()).toBe('Stockpile #1 is back to 14 tiles. 2 more are no longer free.');
    expect(h.results.at(-1)).toBe(true);
    expect(h.b.zone(first)?.tiles).toHaveLength(14);
  });

  it('a box drawn over another leaves the first as it was: its marks and their priority', () => {
    const h = hall('meet-marks');
    for (let x = 40; x < 45; x += 1) h.wall(x, 40);
    h.mark('d', [40, 40], [44, 40]);
    h.w.step(2);
    h.mark('r', [42, 40], [43, 40]);
    h.mark('d', [44, 40], [44, 40], 1);
    h.w.step(2);
    const marks = (): string => [40, 41, 42, 43, 44].map((x) => `${Designation[h.w.map.designationAt(h.at(x, 40))]}${h.w.map.designationPriorityAt(h.at(x, 40))}`).join(' ');
    expect(marks()).toBe('Dig5 Dig5 Ramp5 Ramp5 Dig1');
    expect(h.undo()).toBe('Taken back: Dig (1 tile).');
    h.w.step(1);
    expect(marks()).toBe('Dig5 Dig5 Ramp5 Ramp5 Dig5');
    expect(h.undo()).toBe('Taken back: Ramp (2 tiles).');
    h.w.step(1);
    expect(marks()).toBe('Dig5 Dig5 Dig5 Dig5 Dig5');
    expect(h.undo()).toBe('Taken back: Dig (5 tiles).');
  });
});

describe('a piece that another build waits for by name', () => {
  it('is not given to a door of any material by the build tool, however fine it is', () => {
    const h = hall('meet-tool');
    const [bedroom, gate] = [h.doorway(37, 36), h.doorway(48, 48)];
    const dwarf = h.w.spawnDwarf({ at: h.at(35, 35) });
    h.order('door', gate, 'iron');
    h.w.step(5);
    h.w.spawnItem('door', 'iron', h.at(35, 36), 1, 3);
    h.tool('door');
    h.f.place(p(37, 36));
    expect(h.sent.at(-1)).not.toHaveProperty('pieceId');
    // The only door there is, is the gate's: one more has to be made, and the tool offers it.
    expect(h.f.statusRow2()).toMatch(/^Door placed · 1 door in stock, 1 ordered by name elsewhere: 1 will wait/);
    h.w.setLabor(dwarf, 'hauling', true);
    h.w.until(() => h.state(gate) === 'built', 5000);
    expect(h.material(gate)).toBe('iron');
    expect(h.state(bedroom)).toBe('planned');
  });

  it('of two fine ones the spare one is given, and two placed while paused are both in stock', () => {
    const h = hall('meet-spare');
    const gate = h.doorway(48, 48);
    h.doorway(37, 36);
    h.doorway(37, 42);
    for (const x of [34, 35, 36]) h.w.spawnItem('door', 'iron', h.at(x, 34), 1, 3);
    h.order('door', gate, 'iron');
    h.tool('door');
    for (const y of [36, 42]) { h.f.place(p(37, y)); expect(h.sent.at(-1)).toHaveProperty('pieceId'); expect(h.f.statusRow2()).toBe('Door placed: iron'); }
  });

  it('is left to one that still waits for a tree to be felled', () => {
    const h = hall('meet-tree');
    h.w.spawnDwarf({ at: h.at(35, 35) });
    const [named, other] = [h.at(48, 48), h.at(38, 38)];
    h.w.spawnItem('table', 'iron', h.at(36, 36));
    h.w.game.world.services.terrain.setKind(named, TileKind.Tree, h.w.game.registry.table('materials').index('oak'));
    h.order('table', named, 'iron');
    h.w.step(3);
    h.order('table', other);
    // Nobody has an axe, so the tree stands.
    h.w.step(1500);
    expect(h.state(other)).toBe('planned');
    expect(h.why(other)).toBe('waiting: 1 table, ordered by name elsewhere');
    h.w.game.world.services.terrain.setKind(named, TileKind.Floor, h.w.game.registry.table('materials').index('granite'));
    h.w.until(() => h.state(named) === 'built', 4000);
    expect(h.material(named)).toBe('iron');
  });

  it('is not the reason given when the one piece there is lies out of reach', () => {
    const h = hall('meet-reason');
    h.w.spawnDwarf({ at: h.at(35, 35) });
    const [bedroom, gate] = [h.doorway(37, 36), h.doorway(48, 48)];
    for (const [x, y] of [[29, 29], [30, 29], [31, 29], [29, 30], [31, 30], [29, 31], [30, 31], [31, 31]] as const) h.wall(x, y);
    h.w.spawnItem('door', 'pine', h.at(30, 30));
    h.order('door', gate, 'iron');
    h.order('door', bedroom);
    h.w.step(400);
    expect(h.why(gate)).toBe('waiting: 1 iron door');
    expect(h.why(bedroom)).toBe('waiting: 1 door, out of reach');
    // And the line of the gate's job sends the player to who works iron, not to the carpenter.
    expect(jobBlockText({ readers: h.w.readers, registry: h.w.game.registry, strings } as never, h.job(gate)!)).toMatchObject({ long: "waiting: 1 iron door — order at a forge" });
  });
});

describe('the piece the Thane wished for', () => {
  it('is told once, also when a second is made while somebody carries the first', () => {
    const h = hall('meet-wish');
    const thane = h.w.spawnDwarf({ at: h.at(30, 30), name: 'Ketil Ironvein' });
    h.w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' } as never);
    h.w.step(1);
    h.w.dwarves.whim = { id: 'whim_fine_furniture', setTick: 0 };
    const log = new AnnouncementLog(strings, h.w.game.registry);
    const made = (x: number): { id: EntityId; told: number } => {
      const id = h.w.spawnItem('table', 'yew', h.at(x, 40), 1, 2);
      return { id, told: log.wishMadeAlerts([{ type: 'ItemCrafted', itemId: id, quality: 2, crafterId: thane, workshopId: 0, recipeId: 'make_table_wood' } as unknown as GameEvent], h.w.readers, h.w.tick).length };
    };
    const first = made(32);
    expect(first.told).toBe(1);
    h.w.game.world.services.items!.reserve(first.id, 999);
    expect(made(33).told).toBe(0);
  });
});

describe('a thing first, and the thing cannot be made', () => {
  const forge = (seed: string, walled: boolean) => {
    const h = hall(seed);
    h.w.studies();
    h.w.setLabor(h.w.spawnDwarf({ at: h.at(44, 44) }), 'runesmithing', true);
    for (const study of ['ws_runeforge', 'rune_weapon']) h.w.completeStudy(study);
    const id = h.w.build('runeforge', h.at(40, 40));
    h.w.spawnItem('rune_vial', 'rune', h.at(46, 42), 2);
    h.w.spawnItem('axe', 'iron', h.at(46, 43));
    h.w.spawnItem('cut_gem', 'quartz', h.at(30, 30));
    if (walled) for (const [x, y] of [[29, 29], [30, 29], [31, 29], [29, 30], [31, 30], [29, 31], [30, 31], [31, 31]] as const) h.wall(x, y);
    h.w.step(1);
    for (const body of [{ recipeId: 'set_weapon_keen', mode: 'once', remaining: 1 }, { studyId: 'rune_armor' }]) expect(h.w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: id, order: body } as never).ok).toBe(true);
    h.w.step(1200);
    return { points: h.w.studyPoints('rune_armor'), reason: h.w.readers.of<WorkshopsReader>('12').isRunnable('study:rune_armor', id).reason };
  };

  it('a study does not wait with its vials for a setting whose gem lies behind a wall', () => {
    expect(forge('meet-thing-walled', true).points).toBeGreaterThan(0);
  });

  it('it does while the gem is to be had', () => {
    expect(forge('meet-thing-open', false)).toEqual({ points: 0, reason: 'thing_first set_weapon_keen' });
  });
});
