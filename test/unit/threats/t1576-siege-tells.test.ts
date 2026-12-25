/**
 * Play-test 37: a hall under attack is told what it needs to know. T-1576: the Hearth alert says where the hall still
 * lies open. T-1578: a siege that stands in the hall is not shut out. T-1579: what stops a ram is said with the
 * warning, and one line says which door or wall it is at.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Party } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { ThreatsReader } from '@systems/threats';
import { ENGAGE_IDLE_TICKS, WRECK_LOOK_TICKS } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { Keymap, type KeymapRow } from '@ui/keymap';
import { blockedText } from '@ui/messages';
import { drawThreatsPanel, ThreatsPanel } from '@ui/panels/threats';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { Strings } from '@ui/strings';
import { defaultUiState } from '@ui/ui-state';
import { wreckLines } from '@ui/wreck-lines';
import { TestWorld } from '../../scenarios/test-world';
import { surface } from '../ui/ui-fixture';

const quiet = (seed: string): TestWorld => {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none', surfaceWildlife: 'none' });
  w.forceWeather('clear');
  return w;
};

/** The fortress screen over a world: what its log says, and where its lines go. */
function screenOf(w: TestWorld): FortressScreen {
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { w.submit(cmd); },
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(120, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  const screen = new FortressScreen(host, Keymap.fromRows(w.game.registry.derived<readonly KeymapRow[]>('keymap')), new Strings(w.game.registry));
  w.game.world.onEvents((batch) => screen.onEvents(batch));
  return screen;
}

/** The Threats panel's text, and the places its lines go to when clicked. */
function panelOf(w: TestWorld, screen: FortressScreen): { text: string; goes: TileIndex[] } {
  const s = surface(160, 40);
  const goes: TileIndex[] = [];
  drawThreatsPanel(s, { col: 0, row: 0, cols: 160, rows: 40 }, new ThreatsPanel(), { ...screen.ctx, readers: w.readers, focusOn: (t) => { goes.push(t as TileIndex); } });
  s.lines().forEach((line, row) => { if (line.includes('still lies open')) s.hitAt(line.indexOf('The hall'), row)?.action(); });
  return { text: s.lines().join('\n'), goes };
}

const said = (screen: FortressScreen, key: string): string[] => screen.log.lines.filter((l) => l.key?.startsWith(key) === true).map((l) => l.text);

/** A hall dug under the grass, its hearth at (28, 26): a door set to Lock on alert at the foot of a stair, and with `ramp` a way up at (34, 24). `deep`: the levels under the grass. */
function dugHall(seed: string, ramp: boolean, deep = 1): { w: TestWorld; door: EntityId; ramp: TileIndex } {
  const w = quiet(seed);
  const under = (x: number, y: number): TileIndex => w.index(x, y, Z - deep);
  w.digRoom(25, 21, Z - deep, 8, 8);
  w.carve(w.index(25, 18, Z), TileKind.StairsDown);
  for (let z = Z - 1; z > Z - deep; z -= 1) w.carve(w.index(25, 18, z), TileKind.StairsUpDown);
  w.carve(under(25, 18), TileKind.StairsUp);
  w.carve(under(25, 19), TileKind.Floor);
  w.carve(under(25, 20), TileKind.Floor);
  if (ramp) {
    w.carve(under(33, 24), TileKind.Floor);
    w.carve(under(34, 24), TileKind.Ramp);
    const { terrain } = w.game.world.services;
    terrain.setKind(w.index(34, 24, Z), TileKind.Open, 0);
  }
  for (let x = 24; x <= 35; x += 1) for (let y = 17; y <= 30; y += 1) w.discover(under(x, y));
  w.build('hearth', under(28, 26), 'granite');
  const door = w.build('door', under(25, 20), 'granite');
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' });
  w.step(2);
  return { w, door, ramp: under(34, 24) };
}

const openHall = (w: TestWorld): ReturnType<ThreatsReader['openHall']> => w.readers.of<ThreatsReader>('18').openHall(true);
const alert = (w: TestWorld, level: 'calm' | 'hearth'): void => { expect(w.game.world.applyCommand({ type: 'SetAlert', level }).ok).toBe(true); };

function raiders(w: TestWorld, purpose: 'raid' | 'siege', at: readonly TileIndex[], ram = false): Party {
  const { entities } = w.game.world;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose, members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: at.length, ...(ram ? { breakers: ['ram'] } : {}),
  });
  at.forEach((t, k) => {
    const crew = ram && k > 0 && k < 3;
    spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, crew ? 'trollkin' : 'gloam_warrior', crew ? 'ram' : 'warriors', t, 1, false);
  });
  const P = entities.get(partyId, C.Party) as Party;
  P.leaderId = P.members[0] as EntityId;
  return P;
}

describe('T-1576 the Hearth alert says where the hall still lies open', () => {
  it('a shut door and an open ramp: one line, at the ramp, and a raid finds its way there', () => {
    const f = dugHall('t1576-ramp', true);
    const screen = screenOf(f.w);
    f.w.step(1);
    expect(openHall(f.w)).toBeNull();
    alert(f.w, 'hearth');
    f.w.step(700);
    expect(f.w.readers.of<BuildingsReader>('14').mechanismState(f.door)).toBe('locked');
    expect(openHall(f.w)).toEqual({ tile: f.ramp, doorId: 0, held: false });
    expect(said(screen, 'announce.hall_open')).toEqual([`The hall still lies open at (34,24,z${Z - 1}), on a ramp: a wall or a door on the tile inside it would shut it.`]);
    const line = screen.log.lines.find((l) => l.key === 'announce.hall_open.ramp');
    expect(line).toMatchObject({ severity: 'alert', focus: f.ramp, count: 1 });
    const panel = panelOf(f.w, screen);
    expect(panel.text).toContain(`The hall still lies open at (34,24,z${Z - 1}), on a ramp`);
    expect(panel.goes).toEqual([f.ramp]);
    const P = raiders(f.w, 'raid', [f.w.index(20, 2, Z)]);
    f.w.step(60);
    expect(P.goalUnreachable).toBe(false);
    // A raid announced under the alert is told of the way in too; a caravan's or a beast's warning is not.
    f.w.game.world.emit({ type: 'ThreatWarning', kind: 'raid', civ: 'gloam', sizeBand: 'band', edge: 'n', breakers: [] });
    f.w.step(1);
    expect(screen.log.lines.filter((l) => l.key === 'announce.hall_open.ramp').reduce((n, l) => n + l.count, 0)).toBe(2);
  });

  it('a hall whose one door the alert shuts has no line, from the first tick on, and the raid finds none', () => {
    const f = dugHall('t1576-shut', false);
    const screen = screenOf(f.w);
    alert(f.w, 'hearth');
    f.w.step(1);
    expect(f.w.readers.of<BuildingsReader>('14').mechanismState(f.door)).not.toBe('locked');
    expect(openHall(f.w)).toBeNull();
    f.w.step(700);
    expect(openHall(f.w)).toBeNull();
    expect(said(screen, 'announce.hall_open')).toEqual([]);
    expect(panelOf(f.w, screen).text).not.toContain('still lies open');
    const P = raiders(f.w, 'raid', [f.w.index(20, 2, Z)]);
    f.w.step(60);
    expect(P.goalUnreachable).toBe(true);
    // The same door left to itself is the way in, and the line names it.
    f.w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: f.door, mode: 'open' });
    f.w.step(2);
    alert(f.w, 'calm');
    f.w.step(1);
    alert(f.w, 'hearth');
    f.w.step(1);
    expect(openHall(f.w)).toMatchObject({ doorId: f.door, held: false });
    expect(said(screen, 'announce.hall_open')).toEqual([`The hall still lies open at (25,20,z${Z - 1}), by the north door (granite): lock it, or set it to Lock on alert.`]);
  });

  it('a wall refused on a ramp says what to do instead', () => {
    const f = dugHall('t1576-refused', true);
    const ghost = f.w.readers.of<BuildingsReader>('14').ghost('wall', f.ramp, 0);
    const env = { readers: f.w.readers, registry: f.w.game.registry, strings: new Strings(f.w.game.registry) } as never;
    expect(blockedText(env, 'wall', ghost)).toBe('cannot stand on a ramp: channel the ramp away first, or build on the tile inside it');
  });
});

describe('T-1578 a siege inside is not shut out', () => {
  it('a cellar under the hearth does not hide it: the party in the hall has come to its goal', () => {
    const f = dugHall('t1578-cellar', true);
    // A second room right under the first, a stair between them.
    f.w.digRoom(25, 21, Z - 2, 8, 8);
    f.w.carve(f.w.index(31, 27, Z - 1), TileKind.StairsDown);
    f.w.carve(f.w.index(31, 27, Z - 2), TileKind.StairsUp);
    f.w.step(1);
    const P = raiders(f.w, 'siege', [f.w.index(26, 23, Z - 1), f.w.index(27, 23, Z - 1)]);
    f.w.step(60);
    expect(P.goalUnreachable).toBe(false);
    expect(f.w.map.zOf(P.goalTile)).toBe(Z - 1);
    f.w.step(WRECK_LOOK_TICKS + 400);
    expect(f.w.events('RaidShutOut')).toEqual([]);
  });

  it('a member in the hall keeps its party from giving up, before a last door that holds', () => {
    const f = dugHall('t1578-inner', false, 2);
    // The hearth's own chamber: rock round it, and a locked door.
    for (let x = 26; x <= 30; x += 1) for (let y = 24; y <= 28; y += 1) if ((x === 26 || x === 30 || y === 24 || y === 28) && !(x === 28 && y === 24)) f.w.carve(f.w.index(x, y, Z - 2), TileKind.Wall);
    const inner = f.w.build('door', f.w.index(28, 24, Z - 2), 'granite');
    f.w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: inner, mode: 'locked' });
    f.w.step(2);
    const P = raiders(f.w, 'siege', [f.w.index(27, 22, Z - 2), f.w.index(29, 22, Z - 2)]);
    P.breached = true;
    f.w.step(WRECK_LOOK_TICKS + 600);
    expect(P.state).toBe('loiter');
    expect(P.goalUnreachable).toBe(true);
    expect(f.w.events('RaidShutOut')).toEqual([]);
    expect(wreckLines(new Strings(f.w.game.registry), f.w.game.registry, f.w.readers, P)).toEqual([]);
  });

  it('a party asks for the way again when a line gives in a fight, and when the fight is over', () => {
    const f = dugHall('t1578-again', true);
    const P = raiders(f.w, 'siege', [f.w.index(20, 2, Z)]);
    f.w.step(1);
    const fight = (): void => { Object.assign(P, { state: 'engage', stateSince: f.w.tick, goalUnreachable: true, walkUnreachable: true }); };
    fight();
    f.w.game.world.emit({ type: 'WallBroken', id: 0, tile: 0, material: 'granite' });
    f.w.step(1);
    expect(P.walkUnreachable).toBe(false);
    fight();
    f.w.until(() => P.state === 'approach', ENGAGE_IDLE_TICKS + 100);
    expect(P.walkUnreachable).toBe(false);
    expect(P.goalUnreachable).toBe(false);
  });
});

describe('T-1579 the ram is told in time', () => {
  const warned = (kind: string, breakers: string[]): GameEvent => ({ type: 'ThreatWarning', kind, civ: 'gloam', sizeBand: 'band', edge: 'n', breakers });

  it('the hint comes with the first warning that names a ram or trollkin, not with a broken door', () => {
    const w = quiet('t1579-hint');
    const screen = screenOf(w);
    const hints = (): number => screen.log.lines.filter((l) => l.text.startsWith('☼ Trollkin break doors')).length;
    const tell = (event: GameEvent): void => { w.game.world.emit(event); w.step(1); };
    tell(warned('raid', ['picklock']));
    tell({ type: 'DoorBroken', id: 0, tile: 0, material: 'oak', by: 'breaker' });
    w.step(400);
    expect(hints()).toBe(0);
    tell(warned('siege', []));
    expect(hints()).toBe(1);
    tell(warned('raid', ['ram']));
    expect(hints()).toBe(1);
  });

  it('one line says which wall the ram is at, and one more the wall it turns to next', () => {
    const w = quiet('t1579-ram');
    w.build('hearth', w.index(24, 24, Z), 'granite');
    // Two rings of built wall, no door: behind the first the ram turns to the second.
    for (const r of [4, 7]) {
      for (let x = 24 - r; x <= 24 + r; x += 1) for (let y = 24 - r; y <= 24 + r; y += 1) if (Math.max(Math.abs(x - 24), Math.abs(y - 24)) === r) w.build('wall', w.index(x, y, Z), 'granite');
    }
    const screen = screenOf(w);
    w.step(1);
    raiders(w, 'siege', [w.index(24, 6, Z), w.index(22, 7, Z), w.index(26, 7, Z)], true);
    w.until(() => w.events('RamAtFace').length > 0, 1200);
    w.step(300);
    expect(w.events('RamAtFace')).toHaveLength(1);
    const first = w.events('RamAtFace')[0] as { tile?: TileIndex };
    expect(said(screen, 'announce.ram_at')).toEqual(['The ram is at the north wall (granite).']);
    expect(screen.log.lines.find((l) => l.key === 'announce.ram_at')).toMatchObject({ severity: 'alert', focus: first.tile });
    w.until(() => w.events('RamAtFace').length > 1, 6000);
    w.step(100);
    expect(w.events('RamAtFace')).toHaveLength(2);
    expect(w.events('RamAtFace')[1]?.['tile']).not.toBe(first.tile);
  });
});
