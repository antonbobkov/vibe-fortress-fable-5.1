/**
 * T-1889: a fight stops the game as it begins, as it comes into the halls and at its first death; what comes between goes to the log. One
 * that guards hold at their post stops it only when one of them falls, or when somebody else is drawn in. A foe elsewhere is another fight.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileFlag } from '@core/map3d';
import type { CalendarReader, ReaderSet } from '@core/readers';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { CombatReader } from '@systems/combat';
import { FIGHT_NEAR_TILES, LOG_ENGAGEMENT_SAME_TICKS } from '@ui/constants';
import { FightWatch } from '@ui/fight-watch';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import type { Speed } from '@ui/status';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, strings } from './ui-fixture';

/** Four guards posted at (20,20), a miner beside them and one far off, all of it inside the halls. */
function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let y = 0; y < w.map.h; y += 1) for (let x = 0; x < w.map.w; x += 1) w.game.world.map.setFlag(w.index(x, y, Z), TileFlag.Outdoor, false);
  const guards = [0, 1, 2, 3].map((k) => w.spawnDwarf({ at: w.index(20 + k, 20, Z), name: `Guard0${k} Stone`, ageYears: 40 }));
  const miner = w.spawnDwarf({ at: w.index(24, 22, Z), name: 'Miner00 Stone', ageYears: 40 });
  const far = w.spawnDwarf({ at: w.index(80, 60, Z), name: 'Miner01 Stone', ageYears: 40 });
  w.submit({ type: 'CreateSquad', name: 'The Cold Bolts' });
  w.step(1);
  const squadId = w.readers.of<CombatReader>('16').squads()[0]?.id ?? 0;
  for (const cmd of [{ type: 'SetSquadMembers', squadId, members: guards }, { type: 'SetSquadMode', squadId, mode: 'active' }, { type: 'SetSquadStation', squadId, tile: w.index(20, 20, Z) }] as const) {
    expect(w.game.world.applyCommand(cmd)).toEqual({ ok: true });
  }
  w.until(() => guards.every((id) => w.readers.of<CombatReader>('16').onDuty(id)), 100);
  const clock = { tick: w.tick };
  const calendar = new Proxy(w.readers.calendar, { get: (target, key) => key === 'tick' ? clock.tick : Reflect.get(target, key) as unknown }) as CalendarReader;
  const readers = new Proxy(w.readers, { get: (target, key) => key === 'calendar' ? calendar : Reflect.get(target, key) as unknown }) as ReaderSet;
  const state = { speed: 4 as Speed };
  const layout = computeLayout(120, 42, true);
  const host: FortressHost = {
    readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (c) => { w.submit(c); },
    speed: () => state.speed, setSpeed: (s) => { state.speed = s; },
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
  };
  const screen = new FortressScreen(host, keymap, strings);
  screen.onEvents([]);
  const beast = (x: number, y: number): EntityId => w.spawnCreature('blind_stalker', w.index(x, y, Z), 'hostile:cavern');
  /** Whether the batch stops the game, which then goes on. */
  const stops = (...events: Record<string, unknown>[]): boolean => {
    state.speed = 4;
    screen.onEvents(events as unknown as GameEvent[]);
    return (state.speed as number) === 0;
  };
  const blow = (foe: EntityId, ours: EntityId) => ({ type: 'AttackResolved', attackerId: foe, defenderId: ours, part: 0, damageType: 'cut', amount: 1, outcome: 'hit' });
  const died = (id: EntityId, killerId: EntityId) => ({ type: 'CreatureDied', id, cause: 'killed', killerId, killerName: 'blind stalker', tile: w.index(20, 20, Z), species: w.game.registry.table('creatures').index('dwarf'), name: 'Somebody Stone', faction: 'fortress' });
  return { w, squadId, screen, state, clock, guards, miner, far, beast, stops, blow, died };
}

describe('T-1889 one stop for a fight', () => {
  it('a fight stops the game as it begins, not when the same foe comes again after a pause for breath', () => {
    const f = setup('t1889-begin');
    const beast = f.beast(80, 61);
    expect(f.stops(f.blow(beast, f.far))).toBe(true);
    expect(f.stops(f.blow(beast, f.far))).toBe(false);
    f.clock.tick += LOG_ENGAGEMENT_SAME_TICKS + 1;
    expect(f.stops(f.blow(beast, f.far))).toBe(false);
    // The log tells of it all the same.
    expect(f.screen.log.lines.filter((l) => l.key?.startsWith('announce.engagement')).reduce((n, l) => n + l.count, 0)).toBe(2);
    // Its death is news.
    expect(f.stops(f.died(f.far, beast))).toBe(true);
  });

  it('the same beast on another of ours, after its fight has gone quiet, is news', () => {
    const f = setup('t1889-next');
    const beast = f.beast(80, 61);
    expect(f.stops(f.blow(beast, f.far))).toBe(true);
    expect(f.stops(f.died(f.far, beast))).toBe(true);
    f.clock.tick += LOG_ENGAGEMENT_SAME_TICKS + 1;
    expect(f.stops(f.blow(beast, f.miner))).toBe(true);
    expect(f.stops(f.died(f.miner, beast))).toBe(true);
  });

  it('one who bleeds to death of a wound no line knows of is a later death of the fight that is on', () => {
    const f = setup('t1889-bled');
    const beast = f.beast(80, 61);
    f.stops(f.blow(beast, f.far));
    expect(f.stops(f.died(f.far, beast))).toBe(true);
    expect(f.stops({ ...f.died(f.miner, 0), cause: 'bled_out' })).toBe(false);
  });

  it('a second foe elsewhere is a new fight, with its own stop and its own first death', () => {
    const f = setup('t1889-elsewhere');
    const [one, two] = [f.beast(80, 61), f.beast(24, 23)];
    expect(80 - 24).toBeGreaterThan(FIGHT_NEAR_TILES);
    expect(f.stops(f.blow(one, f.far))).toBe(true);
    expect(f.stops(f.blow(two, f.miner))).toBe(true);
    expect(f.stops(f.died(f.far, one))).toBe(true);
    expect(f.stops(f.died(f.miner, two))).toBe(true);
  });

  it('guards at their post fight on without a stop, until one of them falls', () => {
    const f = setup('t1889-guards');
    const beast = f.beast(21, 21);
    expect(f.stops(f.blow(beast, f.guards[0] as EntityId))).toBe(false);
    expect(f.stops(f.blow(beast, f.guards[1] as EntityId))).toBe(false);
    // The line is there, in red.
    expect(f.screen.log.lines.filter((l) => l.key?.startsWith('announce.engagement.halls') && l.severity === 'danger')).toHaveLength(1);
    expect(f.stops(f.died(f.guards[1] as EntityId, beast))).toBe(true);
    expect(f.stops(f.died(f.guards[2] as EntityId, beast))).toBe(false);
  });

  it('a miner drawn into the guards\' fight stops it, once', () => {
    const f = setup('t1889-miner');
    const beast = f.beast(23, 21);
    expect(f.stops(f.blow(beast, f.guards[3] as EntityId))).toBe(false);
    expect(f.stops(f.blow(beast, f.miner))).toBe(true);
    expect(f.stops(f.blow(beast, f.miner))).toBe(false);
    expect(f.stops(f.blow(beast, f.guards[3] as EntityId))).toBe(false);
  });

  it('a guard fought in the halls far from the post stops it', () => {
    const f = setup('t1889-away');
    const beast = f.beast(21, 21);
    expect(f.stops(f.blow(beast, f.guards[0] as EntityId))).toBe(false);
    f.w.game.movement.teleport(f.guards[0] as EntityId, f.w.index(60, 20, Z));
    expect(f.stops(f.blow(beast, f.guards[0] as EntityId))).toBe(true);
  });

  it('who keeps the post while the rest are out for a beast by themselves is a guard there, and who goes is none', () => {
    const f = setup('t1889-keepers');
    const ent = f.w.game.world.entities;
    const goer = f.guards[3] as EntityId;
    for (const [type, slot] of [['spear', 'weapon'], ['mail_shirt', 'body']] as const) {
      const item = f.w.spawnItem(type, 'steel', f.w.movement.tileOf(goer));
      f.w.items.attachToCarrier(item, goer);
      if (slot === 'weapon') ent.get(goer, C.Equipment)!.weapon = item;
      else ent.get(goer, C.Equipment)!.armor[slot] = item;
    }
    const bear = f.w.spawnCreature('bear', f.w.index(60, 20, Z), 'wild');
    ent.get(f.squadId, C.Squad)!.orders = [{ kind: 'kill', targetId: bear, unasked: true }];
    expect(f.stops(f.blow(f.beast(20, 21), f.guards[0] as EntityId))).toBe(false);
    expect(f.stops(f.died(f.guards[0] as EntityId, bear))).toBe(true);
    const g = setup('t1889-ordered');
    g.w.game.world.entities.get(g.squadId, C.Squad)!.orders = [{ kind: 'kill', targetId: g.w.spawnCreature('bear', g.w.index(60, 20, Z), 'wild') }];
    expect(g.stops(g.blow(g.beast(20, 21), g.guards[0] as EntityId))).toBe(true);
  });

  it('the player\'s own settings hold: no stop with auto-pause on danger off, and one for the guards with auto-pause on alerts on', () => {
    const f = setup('t1889-settings');
    f.screen.settings.autoPauseDanger = false;
    expect(f.stops(f.blow(f.beast(80, 61), f.far))).toBe(false);
    f.screen.settings.autoPauseAlert = true;
    expect(f.stops(f.blow(f.beast(21, 21), f.guards[0] as EntityId))).toBe(true);
  });

  it('news of one kind stops once in a fight, again under another alert, and always with no fight on', () => {
    const f = setup('t1889-shut-out');
    const watch = new FightWatch();
    expect([watch.first('shut_out', f.w.readers, 100, null), watch.first('shut_out', f.w.readers, 100, null)]).toEqual([true, true]);
    f.beast(80, 61);
    expect([watch.first('shut_out', f.w.readers, 100, 90), watch.first('shut_out', f.w.readers, 100, 90)]).toEqual([true, false]);
    watch.alertChanged();
    expect(watch.first('shut_out', f.w.readers, 100, 90)).toBe(true);
  });

  it('a beast far above or below the first is a fight of its own', () => {
    const f = setup('t1889-below');
    const deep = Z - 5;
    f.w.digRoom(78, 58, deep, 6, 6);
    const low = f.w.spawnDwarf({ at: f.w.index(80, 60, deep), name: 'Miner02 Stone', ageYears: 40 });
    const [one, two] = [f.beast(80, 61), f.w.spawnCreature('blind_stalker', f.w.index(80, 61, deep), 'hostile:cavern')];
    expect(f.stops(f.blow(one, f.far))).toBe(true);
    expect(f.stops(f.blow(two, low))).toBe(true);
    expect(f.screen.log.lines.filter((l) => l.key?.startsWith('announce.engagement'))).toHaveLength(2);
    expect(f.stops(f.died(f.far, one))).toBe(true);
    expect(f.stops(f.died(low, two))).toBe(true);
    // The level below is in sight: the same fight.
    const g = setup('t1889-stair');
    g.w.digRoom(78, 58, Z - 1, 6, 6);
    const near = g.w.spawnDwarf({ at: g.w.index(80, 60, Z - 1), name: 'Miner02 Stone', ageYears: 40 });
    expect(g.stops(g.blow(g.beast(80, 61), g.far))).toBe(true);
    expect(g.stops(g.blow(g.w.spawnCreature('blind_stalker', g.w.index(80, 61, Z - 1), 'hostile:cavern'), near))).toBe(false);
  });

  it('the first door that the Deep begins to break stops the game, a later one of the same day does not', () => {
    const f = setup('t1889-door');
    const [maw, next] = [70, 72].map((x) => f.w.spawnCreature('hollow_maw', f.w.index(x, 61, Z), 'deep')) as [EntityId, EntityId];
    const breaks = (k: number, id: EntityId) => ({ type: 'HollowAtDoor', how: 'breaks', ids: [id], doorId: 900 + k, tile: f.w.index(30 + 10 * k, 30, Z), material: 'granite', ticks: 2400 });
    const severities = () => f.screen.log.lines.filter((l) => l.key === 'announce.hollow_at_door').map((l) => l.severity);
    expect(f.stops(breaks(0, maw))).toBe(true);
    f.clock.tick += 600;
    expect(f.stops(breaks(1, maw))).toBe(false);
    expect(severities()).toEqual(['danger', 'alert']);
    // Another that comes is news, and so is the first a day later.
    expect(f.stops(breaks(2, next))).toBe(true);
    expect(f.stops(breaks(3, maw))).toBe(false);
    f.clock.tick += 1300;
    expect(f.stops(breaks(3, maw))).toBe(true);
    // One that only holds them stops nothing, and the player's own setting rules.
    expect(f.stops({ ...breaks(0, next), how: 'held', ticks: 0 })).toBe(false);
    f.clock.tick += 1300;
    f.screen.settings.autoPauseDanger = false;
    expect(f.stops(breaks(0, maw))).toBe(false);
  });

  it('after a load the next door that the same one breaks stops the game again: what was told is not saved', () => {
    const f = setup('t1889-door-load');
    const maw = f.w.spawnCreature('hollow_maw', f.w.index(70, 61, Z), 'deep');
    const breaks = (k: number) => ({ type: 'HollowAtDoor', how: 'breaks', ids: [maw], doorId: 900 + k, tile: f.w.index(30 + 10 * k, 30, Z), material: 'granite', ticks: 2400 });
    expect([f.stops(breaks(0)), f.stops(breaks(1))]).toEqual([true, false]);
    f.screen.log.reset();
    expect([f.stops(breaks(2)), f.stops(breaks(3))]).toEqual([true, false]);
  });

  it('the Hollow Maw has an article of its own', () => {
    const f = setup('t1889-maw');
    f.stops(f.blow(f.w.spawnCreature('hollow_maw', f.w.index(80, 61, Z), 'deep'), f.far));
    expect(f.screen.log.lines.find((l) => l.key?.startsWith('announce.engagement'))?.text).toMatch(/^The Hollow Maw is in the halls! /);
  });
});
