/**
 * Play-test 20's interface findings: the fortification's rule taught (T-1295), the raid-gone line
 * with a raid still coming (T-1296), a kill order to an off-duty squad (T-1297), the door modes'
 * help (T-1298), [+] new squad selecting the new squad (T-1299); and the smaller notes: the
 * Designate tool's `-` steps its priority, and the armed line names the class the gear asks for.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TileKind } from '@core/map3d';
import type { Command } from '@core/commands';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import { computeLayout } from '@render/cellbuffer';
import type { CombatReader } from '@systems/combat';
import type { ComingParty, ThreatsReader } from '@systems/threats';
import { SPOT_RADIUS, SPOT_RADIUS_DOG } from '@systems/threats/constants';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import type { PanelContext } from '@ui/panels/context';
import { armedLines, MilitaryPanel } from '@ui/panels/military';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

const COLS = 160;
const ROWS = 60;

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

function ctxOf(w: TestWorld, notices: string[] = []): PanelContext {
  return {
    readers: w.readers, registry: w.game.registry, strings,
    submit: (cmd) => w.submit(cmd), focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
    notice: (text) => { notices.push(text); },
  };
}

function screenOf(w: TestWorld): { screen: FortressScreen; speeds: number[]; sent: Command[]; draw: () => string[] } {
  const layout = computeLayout(COLS, ROWS, true);
  const speeds: number[] = [];
  const sent: Command[] = [];
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z),
    submit: (cmd) => { sent.push(cmd); w.submit(cmd); },
    speed: () => 1, setSpeed: (s) => { speeds.push(s); },
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => layout, precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels,
    announcements: () => w.game.world.registrations.announcements,
    now: () => 0, prompt: () => {}, laborManager: () => {},
  };
  const screen = new FortressScreen(host, keymap, strings);
  const draw = (): string[] => {
    const s = surface(COLS, ROWS);
    screen.draw(s);
    return s.lines();
  };
  return { screen, speeds, sent, draw };
}

/** The world's readers with the threats reader's `coming()` answering `coming`. */
function withComing(readers: ReaderSet, coming: readonly ComingParty[]): ReaderSet {
  return new Proxy(readers, {
    get(target, key) {
      if (key === 'of') return (id: string) => (id === '18' ? { ...target.of<ThreatsReader>('18'), coming: () => coming } : target.of(id));
      const value = Reflect.get(target, key, target) as unknown;
      return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(target) : value;
    },
  });
}

describe('T-1295 a fortification says its rule', () => {
  it('the first fortification placed brings a hint with the cover and the shot back; the build list and Look carry the rule', () => {
    const w = world('t1295-hint');
    const ui = defaultUiState(z);
    const log = new AnnouncementLog(strings, w.game.registry, ui);
    const hints = new HintEngine(w.game.registry, ui, log);
    const hour = (): void => hints.onEvents([{ type: 'HourPassed', hour: 0 } as unknown as GameEvent], w.readers);
    hour();
    expect(ui.hintsShown).not.toContain('hint_fortify');
    w.build('fortification', w.index(20, 20, z));
    w.step(1);
    hour();
    expect(ui.hintsShown).toContain('hint_fortify');
    const line = log.lines.find((l) => l.text.includes('fortification'))?.text ?? '';
    expect(line).toContain('1 time in 4');
    expect(line).toContain('shoots back at open odds');
    // Once only.
    const count = log.lines.length;
    hour();
    expect(log.lines.length).toBe(count);
    expect(strings.get('ui.build.note.fortification')).toContain('1 time in 4');
  });

  it('T-1746: the first warning of a siege says where the squads belong, once, and a raid\'s does not', () => {
    const w = new TestWorld({ seed: 't1746-hint', embark: 'none' });
    const log = new AnnouncementLog(strings, w.game.registry, defaultUiState(0));
    const ui = defaultUiState(0);
    const hints = new HintEngine(w.game.registry, ui, log);
    const warn = (kind: string): void => hints.onEvents([{ type: 'ThreatWarning', kind, civ: 'gloam', sizeBand: 'horde', edge: 'east', breakers: [] } as unknown as GameEvent], w.readers);
    warn('raid');
    expect(ui.hintsShown).not.toContain('hint_siege');
    warn('siege');
    warn('siege');
    expect(log.lines.filter((l) => l.text.includes('more than a squad can meet on open ground'))).toHaveLength(1);
  });

  it('play-test 71: a warning that names sappers says what stops them, a day before the first tunnel', () => {
    const w = new TestWorld({ seed: 'pt71-sapper-hint', embark: 'none' });
    const log = new AnnouncementLog(strings, w.game.registry, defaultUiState(0));
    const ui = defaultUiState(0);
    const hints = new HintEngine(w.game.registry, ui, log);
    const warn = (breakers: string[]): void => hints.onEvents([{ type: 'ThreatWarning', kind: 'raid', civ: 'gloam', sizeBand: 'horde', edge: 'east', breakers } as unknown as GameEvent], w.readers);
    warn(['picklock']);
    expect(ui.hintsShown).not.toContain('hint_sapper');
    warn(['sapper']);
    warn(['sapper']);
    expect(log.lines.filter((l) => l.text.includes('A sapper digs through soil, never rock'))).toHaveLength(1);
  });
});

describe('play-test 71 the first theft', () => {
  it('says where a thief looks first and what sees it, with the radii the rule has (T-1915); raiders\' loot says nothing of it', () => {
    const hinted = (purpose: string): string[] => {
      const w = new TestWorld({ seed: 'pt71-thief-hint', embark: 'none' });
      const log = new AnnouncementLog(strings, w.game.registry, defaultUiState(0));
      const hints = new HintEngine(w.game.registry, defaultUiState(0), log);
      const partyId = w.game.world.entities.create('party');
      w.game.world.entities.add(partyId, C.Party, {
        civ: 'gloam', purpose, members: [], leaderId: 0, state: 'gone', goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: 0, loot: [], edge: 'n', size: 1,
      } as unknown as Party);
      hints.onEvents([{ type: 'ThiefEscaped', id: 0, partyId, itemId: 0, itemType: 'ring', material: 'gold', count: 1 }, { type: 'HourPassed', hour: 0 }] as unknown as GameEvent[], w.readers);
      return log.lines.map((l) => l.text).filter((text) => text.includes('sees a thief'));
    };
    expect(hinted('thief')).toHaveLength(1);
    expect(hinted('thief')[0]).toContain('Thieves take what lies outside first');
    expect(hinted('thief')[0]).toContain(`${SPOT_RADIUS} tiles off, a war dog ${SPOT_RADIUS_DOG}.`);
    expect(hinted('raid')).toEqual([]);
  });
});

describe('T-1296 the raid-gone line while a known raid is due', () => {
  const party = (w: TestWorld, members: number[]): number => {
    const id = w.game.world.entities.create('party');
    w.game.world.entities.add(id, C.Party, {
      civ: 'gloam', purpose: 'raid', members, leaderId: members[0] ?? 0,
      state: 'gone', goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: 0, loot: [], edge: 'n', size: members.length, despawnedCount: members.length,
    } as Party);
    return id;
  };
  const gone = (w: TestWorld): number => {
    const id = w.spawnCreature('gloam_warrior', w.index(5, 5, z), 'hostile:gloam');
    w.game.world.entities.destroy(id);
    return id;
  };

  it('says what is coming and to keep the alert, not that the alert can come down', () => {
    const w = world('t1296-coming');
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    w.submit({ type: 'SetAlert', level: 'hearth' });
    w.step(1);
    const first = party(w, [gone(w)]);
    const coming: ComingParty[] = [{ kind: 'raid', civ: 'gloam', sizeBand: 'band', edge: 's', arrivalTick: w.readers.calendar.tick + 2400 }];
    const done = log.announce({ type: 'RaidEnded', partyId: first, outcome: 'withdrew' } as unknown as GameEvent, withComing(w.readers, coming), 2);
    expect(done?.line.text).toMatch(/^The goblin raid is gone, but .*goblins comes from the south.*: keep the alert\.$/);
    expect(done?.line.text).not.toContain('lowers the alert');
    // With nothing coming, the old line.
    const second = party(w, [gone(w)]);
    const after = log.announce({ type: 'RaidEnded', partyId: second, outcome: 'repelled' } as unknown as GameEvent, withComing(w.readers, []), 3);
    expect(after?.line.text).toBe('The goblin raid is gone: [m] [1] lowers the alert.');
  });
});

describe('T-1297 a kill order to an off-duty squad', () => {
  it('puts the squad on duty for the kill and says so; it is off duty again once the target is dead', () => {
    const w = world('t1297-kill-off');
    const a = w.spawnDwarf({ at: w.index(20, 20, z) });
    const boar = w.spawnCreature('boar', w.index(40, 20, z), 'wild');
    // A kill order is for the armed (16 § Squads): the soldier holds a spear.
    const spear = w.spawnItem('spear', 'iron', w.index(20, 20, z), 1, 1);
    w.items.attachToCarrier(spear, a);
    w.game.world.entities.add(a, C.Equipment, { weapon: spear, shield: 0, armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 }, quiver: 0 });
    const notices: string[] = [];
    const ctx = ctxOf(w, notices);
    const panel = new MilitaryPanel();
    w.submit(panel.newSquad(ctx)!);
    w.step(1);
    const squad = panel.selectedSquad(ctx)!;
    w.submit({ type: 'SetSquadMembers', squadId: squad.id, members: [a] });
    w.step(1);
    expect(panel.selectedSquad(ctx)!.mode).toBe('off');
    const combat = (): CombatReader => w.readers.of<CombatReader>('16');
    expect(combat().onDuty(a)).toBe(false);
    panel.arm(ctx, 'kill');
    expect(panel.setOrderTarget(ctx, w.index(40, 20, z))).toBe(true);
    expect(notices.at(-1)).toBe(`${squad.name} goes on duty for the kill, and back to work once it is done.`);
    w.step(2);
    expect(combat().onDuty(a)).toBe(true);
    w.game.world.entities.destroy(boar);
    w.step(5);
    expect(panel.selectedSquad(ctx)!.orders.some((o) => o.kind === 'kill')).toBe(false);
    expect(combat().onDuty(a)).toBe(false);
  });
});

describe('T-1298 the door modes say who passes', () => {
  it('an open door names the raiders who open doors; a hatch says everyone passes', () => {
    const w = world('t1298-door-help');
    const granite = w.game.registry.table('materials').index('granite');
    const terrain = w.game.world.services.terrain;
    terrain.setKind(w.index(19, 20, z), TileKind.Wall, granite);
    terrain.setKind(w.index(21, 20, z), TileKind.Wall, granite);
    const door = w.build('door', w.index(20, 20, z), 'oak');
    const top = w.index(30, 30, z);
    terrain.setKind(top, TileKind.StairsDown, granite);
    terrain.setKind(w.index(30, 30, z - 1), TileKind.StairsUp, granite);
    const hatch = w.build('hatch', top, 'oak');
    w.step(1);
    const f = screenOf(w);
    f.screen.openBuilding(door);
    const doorText = f.draw().join('\n');
    expect(doorText).toContain('goblins');
    expect(doorText).not.toContain('Enemies must break it down');
    f.screen.openBuilding(hatch);
    const hatchText = f.draw().join('\n');
    expect(hatchText).toContain('Anyone passes up and down');
  });
});

describe('T-1299 [+] new squad selects the new squad', () => {
  it('the next [a] adds to the new squad, not the old one', () => {
    const w = world('t1299-new-squad');
    w.spawnDwarf({ at: w.index(20, 20, z) });
    const ctx = ctxOf(w);
    const panel = new MilitaryPanel();
    w.submit(panel.newSquad(ctx)!);
    w.step(1);
    const first = panel.selectedSquad(ctx)!;
    w.submit(panel.newSquad(ctx)!);
    w.step(1);
    const second = panel.selectedSquad(ctx)!;
    expect(second.id).not.toBe(first.id);
    const add = panel.addMember(ctx) as Command & { squadId: number };
    expect(add.squadId).toBe(second.id);
  });
});

describe('T-NEW designate minus steps priority (play-test 20)', () => {
  it('with the Designate tool open, - and + step its priority and leave the game speed alone', () => {
    const w = world('tnew-designate-minus');
    const f = screenOf(w);
    expect(f.screen.key(press('d'))).toBe(true);
    const lines = f.draw().join('\n');
    expect(lines).toContain('Priority [-] 5 [+]');
    expect(f.screen.key(press('-'))).toBe(true);
    expect(f.draw().join('\n')).toContain('Priority [-] 4 [+]');
    expect(f.screen.key(press('+'))).toBe(true);
    expect(f.screen.key(press('+'))).toBe(true);
    expect(f.draw().join('\n')).toContain('Priority [-] 6 [+]');
    expect(f.speeds).toEqual([]);
  });
});

describe('T-NEW armed line names the gear class (play-test 20)', () => {
  it('a member holding a weapon of another class reads as not the class its gear asks for', () => {
    const w = world('tnew-armed-class');
    const a = w.spawnDwarf({ at: w.index(20, 20, z) });
    const ctx = ctxOf(w);
    const panel = new MilitaryPanel();
    w.submit(panel.newSquad(ctx)!);
    w.step(1);
    const squad = panel.selectedSquad(ctx)!;
    w.submit({ type: 'SetSquadMembers', squadId: squad.id, members: [a] });
    w.submit({ type: 'SetSquadEquipment', squadId: squad.id, equipment: { ...squad.equipment, weaponClass: 'axe' } });
    w.step(1);
    const spear = w.spawnItem('spear', 'iron', w.index(20, 20, z));
    const eq = w.game.world.entities.get(a, C.Equipment);
    if (eq !== undefined) eq.weapon = spear;
    else w.game.world.entities.add(a, C.Equipment, { weapon: spear, shield: 0, armor: [] } as never);
    const line = armedLines(ctx, panel.selectedSquad(ctx)!)?.text ?? '';
    expect(line).toContain('not the axe its gear asks for');
    expect(line).not.toContain('no axe');
  });
});
