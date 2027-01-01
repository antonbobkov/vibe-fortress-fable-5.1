/**
 * 18 § Player-facing behavior, The hall can work (T-1917): a siege that has found no way in for some hours, every door locked
 * with the alert: the player is told that Watch keeps them locked and lets everybody work. It is true: the doors stay locked
 * under Watch and a digger goes to his rock.
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ThreatsReader } from '@systems/threats';
import { computeLayout } from '@render/cellbuffer';
import { AnnouncementLog } from '@ui/announcements';
import { hallCanWork } from '@ui/hall-can-work';
import { lowerAlertQuestion } from '@ui/panels/military';
import { hallHelpsText } from '@ui/panels/mood';
import type { PanelContext } from '@ui/panels/context';
import { drawThreatsPanel, ThreatsPanel } from '@ui/panels/threats';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { keymap, strings, surface } from './ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

/** A hall under the grass with its hearth, and the one stair into it behind a door that locks on alert; five goblins of a siege on the grass. */
function siege(seed: string) {
  const w = new TestWorld({ world: 'flat-test', seed, embark: 'none', surfaceWildlife: 'none' });
  w.forceWeather('clear');
  const ent = w.game.world.entities;
  const under = (x: number, y: number): TileIndex => w.index(x, y, Z - 1);
  w.digRoom(25, 21, Z - 1, 8, 8);
  w.carve(w.index(25, 18, Z), TileKind.StairsDown);
  w.carve(under(25, 18), TileKind.StairsUp);
  for (const y of [19, 20]) w.carve(under(25, y), TileKind.Floor);
  for (let x = 20; x <= 36; x += 1) for (let y = 17; y <= 32; y += 1) w.discover(under(x, y));
  w.build('hearth', under(28, 26), 'granite');
  const door = w.build('door', under(25, 20), 'granite');
  w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' });
  const digger = w.spawnDwarf({ at: under(30, 24) });
  w.spawnItem('pick', 'iron', under(30, 25));
  const alert = (level: string): void => { expect(w.game.world.applyCommand({ type: 'SetAlert', level } as never).ok).toBe(true); };
  alert('hearth');
  w.step(400);
  const members = [0, 1, 2, 3, 4].map((k) => w.spawnCreature('gloam_warrior', w.index(25 + k, 15, Z), 'hostile:gloam'));
  const partyId = ent.create('party');
  const party = { civ: 'gloam', purpose: 'siege', members, leaderId: members[0], state: 'loiter', goalTile: w.index(25, 17, Z), goalEntity: 0, goalUnreachable: true,
    arrivedTick: w.tick - 400, stateSince: w.tick - 300, loot: [], edge: 'n', size: 5 } as unknown as Party;
  ent.add(partyId, C.Party, party);
  for (const m of members) ent.add(m, C.Hostile, { partyId, role: 'warriors', behaviorState: 'loiter', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 } as never);
  const live = ent.get(partyId, C.Party) as Party;
  const log = new AnnouncementLog(strings, w.game.registry);
  return { w, ent, door, digger, live, members, alert, log, lock: () => w.readers.of<BuildingsReader>('14').mechanismState(door), under };
}

describe('T-1917 the hall can work behind doors that hold', () => {
  it('says so once, with the key, and the Mood panel names Watch and not Calm', () => {
    const a = siege('work-says');
    expect(a.lock()).toBe('locked');
    expect(hallCanWork(a.w.readers)).toBe(a.live);
    expect(a.log.hallCanWorkAlert(a.w.readers, a.w.tick)?.line.text).toBe('The goblins find no way in. Set the alert to Watch [m] [2]: the doors stay locked, and everyone inside can work.');
    expect(a.log.hallCanWorkAlert(a.w.readers, a.w.tick)).toBeNull();
    expect(hallHelpsText(a.w.readers, undefined, strings, 'bored', [])).toContain('[m] [2] Watch, and the doors stay locked');
  });

  it('each hour in the log, and under the party in Threats while it is so', () => {
    const a = siege('work-screen');
    const layout = computeLayout(120, 42, true);
    const host = { readers: a.w.readers, registry: a.w.game.registry, ui: defaultUiState(Z), submit: () => {}, speed: () => 1, setSpeed: () => {},
      pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => true,
      registeredPanels: () => a.w.game.world.registrations.panels, announcements: () => a.w.game.world.registrations.announcements, now: () => 0 } as unknown as FortressHost;
    const screen = new FortressScreen(host, keymap, strings);
    const told = (): number => screen.log.lines.filter((line) => line.key === 'announce.hall_can_work').reduce((n, line) => n + line.count, 0);
    screen.onEvents([{ type: 'DayPassed' } as never]);
    expect(told()).toBe(0);
    for (let k = 0; k < 3; k += 1) screen.onEvents([{ type: 'HourPassed' } as never]);
    expect(told()).toBe(1);
    const ctx = { readers: a.w.readers, registry: a.w.game.registry, strings, submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {} } as unknown as PanelContext;
    const shown = (): string => { const s = surface(110, 60); drawThreatsPanel(s, { col: 0, row: 0, cols: 110, rows: 60 }, new ThreatsPanel(), ctx); return s.lines().join('\n'); };
    expect(shown()).toContain('The doors hold. Watch [m] [2] keeps them locked, and everyone inside can work.');
    a.alert('watchful');
    expect(shown()).not.toContain('The doors hold.');
  });

  it('is true: under Watch the door stays locked, and the hall digs; Calm opens it, as the question says', () => {
    const a = siege('work-true');
    const ask = (to: string): string | undefined => lowerAlertQuestion({ readers: a.w.readers, strings, registry: a.w.game.registry } as never, 'hearth', to as never)?.params['level'];
    expect(ask('watchful')).toBe('Watchful (the doors stay locked)');
    expect(ask('calm')).toBe('Calm (the locked doors open)');
    const rock = a.under(33, 24);
    a.w.setLabor(a.digger, 'mining', true);
    expect(a.w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [rock], priority: 5 } as never).ok).toBe(true);
    a.w.step(600);
    expect(a.w.map.kindAt(rock), 'nobody digs under the Hearth alert').toBe(TileKind.Wall);
    a.alert('watchful');
    a.w.step(600);
    expect(a.w.map.kindAt(rock)).toBe(TileKind.Floor);
    expect(a.lock()).toBe('locked');
  }, 60_000);

  it('is silent while it is not so', () => {
    const a = siege('work-silent');
    const quiet = (change: () => void, back: () => void): void => {
      change();
      expect(hallCanWork(a.w.readers)).toBeNull();
      back();
      expect(hallCanWork(a.w.readers)).toBe(a.live);
    };
    // Just come.
    const since = a.live.stateSince;
    quiet(() => { a.live.stateSince = a.w.tick - 50; }, () => { a.live.stateSince = since; });
    // A caravan at the depot is no threat; bandits are.
    const other = a.ent.create('party');
    a.ent.add(other, C.Party, { ...a.live, purpose: 'caravan', state: 'wait', members: [] } as never);
    expect(hallCanWork(a.w.readers)).toBe(a.live);
    a.ent.add(other, C.Party, { ...a.live, purpose: 'bandits', state: 'approach', members: [] } as never);
    expect(hallCanWork(a.w.readers)).toBeNull();
    a.ent.destroy(other);
    // They are at a door.
    const hostile = a.ent.get(a.members[1] as number, C.Hostile) as { breakingDoorId: number };
    quiet(() => { hostile.breakingDoorId = a.door; }, () => { hostile.breakingDoorId = 0; });
    // One of them is in the hall.
    const at = a.w.index(26, 15, Z);
    quiet(() => a.w.movement.teleport(a.members[1] as number, a.under(27, 23)), () => a.w.movement.teleport(a.members[1] as number, at));
    // The raid's own search finds a way in that these have not.
    const search = vi.spyOn(a.w.readers.of<ThreatsReader>('18'), 'hallWay').mockReturnValue(null);
    a.w.carve(a.under(32, 20), TileKind.Floor);
    a.w.step(1);
    expect(hallCanWork(a.w.readers)).toBeNull();
    search.mockRestore();
    // Another stair, and no door to it.
    a.w.carve(a.w.index(31, 20, Z), TileKind.StairsDown);
    a.w.carve(a.under(31, 20), TileKind.StairsUp);
    a.w.step(1);
    expect(hallCanWork(a.w.readers)).toBeNull();
    a.alert('watchful');
    expect(hallCanWork(a.w.readers)).toBeNull();
  }, 60_000);
});
