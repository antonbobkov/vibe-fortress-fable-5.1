/**
 * T-1738, 18 § What an old hall is worth: from renown 150 a goblin raid may come for something of its own: a people's
 * road, or one dwarf called out by name before the gate.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { killCreature } from '@systems/health/tick';
import { AIM_STREAM, callPartyThink, type AimState } from '@systems/threats/aims';
import { ROAD_REACH } from '@systems/threats/constants';
import type { ThreatScheduleEntry } from '@systems/threats/schedule';
import { AnnouncementLog } from '@ui/announcements';
import { aimHere } from '@ui/aim-lines';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { computeLayout } from '@render/cellbuffer';
import type { Command } from '@core/commands';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press as key, strings } from '../ui/ui-fixture';

interface Threats { peril: number; renownVal: number; renownEarned: number; aims: AimState; schedule: Map<string, ThreatScheduleEntry> }
const threats = (w: TestWorld): Threats => w.game.world.scheduler.byId('18') as unknown as Threats;
const ctxOf = (w: TestWorld): TickContext =>
  (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('17') as GameSystem);

/** A hearth under the ground behind one ramp, a depot on the grass, three dwarves in a squad; a raid of ten is due at the next dawn. */
function hall(seed: string, renown: number, aim?: 'road' | 'call') {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: TICKS_PER_YEAR + 30 * TICKS_PER_DAY - 1 });
  w.forceWeather('clear');
  w.digRoom(25, 21, Z - 1, 12, 8);
  w.carve(w.index(37, 24, Z - 1), TileKind.Ramp);
  w.game.world.services.terrain.setKind(w.index(37, 24, Z), TileKind.Open, 0);
  for (let x = 22; x <= 40; x += 1) for (let y = 18; y <= 31; y += 1) w.discover(w.index(x, y, Z - 1));
  w.build('hearth', w.index(28, 26, Z - 1), 'granite');
  w.build('trade_depot', w.index(45, 28, Z), 'granite');
  const dwarves = [0, 1, 2].map((k) => w.spawnDwarf({ at: w.index(30 + k, 23, Z - 1), name: `Dwarf ${k}` }));
  for (let k = 0; k < 3; k += 1) w.spawnItem('spear', 'iron', w.index(30 + k, 24, Z - 1));
  for (let k = 0; k < 8; k += 1) w.spawnItem('easy_meal', 'dimcap', w.index(27 + k, 27, Z - 1), 20);
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'Gate' });
  const squadId = [...w.game.world.entities.with(C.Squad)][0]!;
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: dwarves });
  const t = threats(w);
  t.peril = 2;
  t.renownVal = renown;
  t.renownEarned = renown;
  for (const entry of t.schedule.values()) entry.earliestTick = -1;
  Object.assign(t.schedule.get('raid')!, { base: 10, perRenown: 0, max: 10, warningDays: 1, earliestTick: 0, nextTick: 0, intervalMin: 100, intervalMax: 110 });
  if (aim !== undefined) t.aims = { next: aim, slayers: [dwarves[0]!] };
  const trade = w.game.world.scheduler.byId('20') as unknown as { scheduleState: Record<string, { nextArrivalTick: number }> };
  const due = (days: number): void => { for (const [civ, s] of Object.entries(trade.scheduleState)) s.nextArrivalTick = w.tick + 1 + (civ === 'hillfolk' ? days : 300) * TICKS_PER_DAY; };
  due(300);
  const party = (): Party => w.game.world.entities.get(w.events('RaidArrived')[0]!['partyId'] as EntityId, C.Party)!;
  const said = (type: 'ThreatWarning' | 'CaravanHeld' | 'CaravanTurnedBack' | 'CaptainCalls' | 'CaptainAnswered' | 'RaidArrived'): string => {
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    return log.announce(w.events(type)[0]!, w.readers, w.tick)?.line.text ?? '';
  };
  return { w, t, dwarves, squadId, due, party, said };
}

const dist = (w: TestWorld, id: EntityId, tile: number): number => {
  const p = w.game.world.entities.get(id, C.Position)!;
  return Math.max(Math.abs(p.x - w.map.xOf(tile)), Math.abs(p.y - w.map.yOf(tile)));
};

describe('T-1738 a hall below the renown', () => {
  it('gets the raids it always got, and the stream of the aims is never asked', () => {
    const { w, t } = hall('t1738-young', 140);
    w.until(() => w.events('ThreatWarning').length > 0, 2 * TICKS_PER_DAY);
    expect(w.events('ThreatWarning')[0]).not.toHaveProperty('aim');
    expect(t.aims).toEqual({});
    expect(w.game.world.rngState().map((s) => s.id)).not.toContain(AIM_STREAM);
  });
});

describe('T-1738 the road', () => {
  it('waits for the caravan, holds it, and is paid when nobody comes; the next raid does it again', () => {
    const { w, t, due, party, said } = hall('t1738-road', 200, 'road');
    due(8);
    w.until(() => w.events('ThreatWarning').length > 0, 8 * TICKS_PER_DAY);
    expect(said('ThreatWarning')).toMatch(/^A band of goblin raiders .* in 3 days\. It is not the hall they want: they mean to lie on the Hillfolk road until the caravan comes\.$/);
    w.until(() => w.events('CaravanTurnedBack').length > 0, 12 * TICKS_PER_DAY);
    const p = party();
    expect(p.aim).toMatchObject({ kind: 'road', people: 'hillfolk' });
    for (const m of p.members) expect(dist(w, m, p.aim!.tile)).toBeLessThanOrEqual(ROAD_REACH);
    expect(aimHere(strings, w.game.registry, w.readers, p)?.text).toMatch(/^They lie on the Hillfolk road for its caravan, \d days? more, and do not come to the hall\.$/);
    expect(said('CaravanHeld')).toMatch(/^The Hillfolk caravan has stopped short of the valley: goblins lie on its road from the \w+\. It waits 4 days, then turns back\.$/);
    expect(w.events('CaravanHeld')).toHaveLength(1);
    w.until(() => w.events('RaidEnded').length > 0, 8 * TICKS_PER_DAY);
    expect(w.events('CaravanArrived')).toHaveLength(0);
    w.step(1);
    expect(t.aims).toMatchObject({ next: 'road', easy: true, last: 'road' });
  });

  it('driven off in time, the caravan comes, and its people are glad of it', () => {
    const { w, due, party } = hall('t1738-cleared', 200, 'road');
    due(5);
    w.until(() => w.events('CaravanHeld').length > 0, 8 * TICKS_PER_DAY);
    const before = w.game.world.fortress.reputation.hillfolk ?? 0;
    for (const m of [...party().members]) killCreature(ctxOf(w), m, 'slain', 0);
    w.until(() => w.events('CaravanArrived').length > 0, 2 * TICKS_PER_DAY);
    expect(w.game.world.fortress.reputation.hillfolk).toBe(before + 10);
  });
});

describe('T-1738 the call', () => {
  function called(seed: string) {
    const h = hall(seed, 200, 'call');
    h.w.until(() => h.w.events('ThreatWarning').length > 0, 2 * TICKS_PER_DAY);
    expect(h.said('ThreatWarning')).toMatch(/^A band .* in \d days\. \w+ \w+ is coming to call out Dwarf 0, who killed his brother here\. He has practiced\.$/);
    h.w.until(() => h.w.events('CaptainCalls').length > 0, 4 * TICKS_PER_DAY);
    const captain = h.party().captainIds![0]!;
    return { ...h, captain, how: () => h.w.events('CaptainAnswered').map((e) => e['how']) };
  }
  const duel = (h: ReturnType<typeof called>, targetId = h.captain, dwarfId = h.dwarves[0]!): unknown =>
    h.w.game.world.applyCommand({ type: 'SquadOrder', squadId: h.squadId, order: { kind: 'duel', dwarfId, targetId } });

  it('holds its hands before the hall; refused, it comes in like any raid', () => {
    const h = called('t1738-refused');
    const quiet = (): boolean[] => h.party().members.map((m) => h.w.game.world.entities.get(m, C.Hostile)?.quiet === true);
    expect(quiet().every(Boolean)).toBe(true);
    expect(h.w.game.world.entities.get(h.captain, C.Creature)!.name).toBe((h.party().aim as { captain: string }).captain);
    expect(h.w.events('AttackResolved')).toHaveLength(0);
    // The same after a save.
    const loaded = roundTrip(h.w.game).game.world;
    expect(loaded.entities.get(h.w.events('RaidArrived')[0]!['partyId'] as EntityId, C.Party)).toEqual(h.party());
    expect((loaded.scheduler.byId('18') as unknown as Threats).aims).toEqual(h.t.aims);
    h.w.until(() => h.how().length > 0, 2 * TICKS_PER_DAY);
    expect(h.how()).toEqual(['refused']);
    expect(quiet().some(Boolean)).toBe(false);
    expect(h.said('CaptainAnswered')).toMatch(/^Nobody came out to /);
  });

  it('the one who is called goes out alone by order, and nobody else can be sent; the captain down, they go home', () => {
    const h = called('t1738-duel');
    expect(duel(h, h.captain, h.dwarves[1]!)).toMatchObject({ ok: false });
    expect(duel(h)).toEqual({ ok: true });
    h.w.until(() => (h.party().aim as { met?: true }).met === true, TICKS_PER_DAY);
    expect(h.w.readers.of<{ onDuty(id: EntityId): boolean }>('16').onDuty(h.dwarves[1]!)).toBe(false);
    // No time runs out on two who are at blows.
    (h.party().aim as { until: number }).until = h.w.tick;
    h.w.step(60);
    expect(h.how()).toEqual([]);
    killCreature(ctxOf(h.w), h.captain, 'slain', h.dwarves[0]!);
    h.w.until(() => h.how().length > 0, 200);
    expect(h.how()).toEqual(['won']);
    h.w.step(20);
    expect(h.w.game.world.entities.get(h.dwarves[0]!, C.Soldier)!.duel).toBeUndefined();
    h.w.until(() => h.w.events('RaidEnded').length > 0, 3 * TICKS_PER_DAY);
    expect(h.w.events('RaidEnded')[0]!['outcome']).toBe('withdrew');
    expect(h.w.events('CreatureDied').filter((e) => e['faction'] === 'fortress')).toHaveLength(0);
  });

  it('one who came, and is carried off too hurt to go on, is beaten and spared, and has not refused', () => {
    const h = called('t1738-hurt');
    duel(h);
    h.w.until(() => (h.party().aim as { met?: true }).met === true, TICKS_PER_DAY);
    h.w.game.world.entities.get(h.dwarves[0]!, C.Brain)!.behavior = 'patient';
    callPartyThink(h.w.events('RaidArrived')[0]!['partyId'] as EntityId, h.party(), ctxOf(h.w));
    expect(h.party().aim).toMatchObject({ end: 'spared' });
  });

  it('`s` on the Threats panel sends him out while the captain waits, and is Stocks at any other time', () => {
    const h = called('t1738-key');
    const sent: Command[] = [];
    const press = (): string | null => {
      const ui = { ...defaultUiState(Z), panel: 'threats', sidebar: true };
      const host = {
        readers: h.w.readers, registry: h.w.game.registry, ui, submit: (cmd: Command) => { sent.push(cmd); }, speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {},
        home: () => {}, zoom: () => {}, layout: () => computeLayout(120, 60, true), precondition: () => false, registeredPanels: () => h.w.game.world.registrations.panels,
        announcements: () => h.w.game.world.registrations.announcements, now: () => 0,
      } as unknown as FortressHost;
      new FortressScreen(host, keymap, strings).key(key('s'));
      return ui.panel;
    };
    // The line under it says when he holds what he is not good with.
    const { entities } = h.w.game.world;
    const line = (): string => aimHere(strings, h.w.game.registry, h.w.readers, h.party())!.text;
    const spear = h.w.spawnItem('spear', 'iron', h.w.index(31, 23, Z - 1));
    entities.get(h.dwarves[0]!, C.Equipment)!.weapon = spear as EntityId;
    entities.get(h.dwarves[0]!, C.Skills)!.level[h.w.game.registry.table('skills').index('sword')] = 9;
    expect(line()).toMatch(/Dwarf holds a spear \(spear \d\) and is better with the sword \(9\): \[m\] \[w\]/);
    expect(press()).toBe('threats');
    expect(sent).toEqual([{ type: 'SquadOrder', squadId: h.squadId, order: { kind: 'duel', dwarfId: h.dwarves[0], targetId: h.captain } }]);
    h.w.until(() => h.how().length > 0, 2 * TICKS_PER_DAY);
    expect(press()).toBe('stocks');
    expect(sent).toHaveLength(1);
  });

  it('a blow of anybody else ends the truce', () => {
    const h = called('t1738-broken');
    h.w.game.world.applyCommand({ type: 'SquadOrder', squadId: h.squadId, order: { kind: 'kill', targetId: h.captain } });
    h.w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: h.squadId, members: h.dwarves.slice(1) });
    h.w.until(() => h.how().length > 0, TICKS_PER_DAY - 100);
    expect(h.how()).toEqual(['broken']);
  });
});
