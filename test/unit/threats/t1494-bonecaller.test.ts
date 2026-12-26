/**
 * T-1494: the bone-caller: who brings one, its kit, the warning, the Threats panel's rows, the two
 * thoughts and Look (`25-runecraft.md` § Hexers, The bone-caller; `18` § Party composition,
 * § Arrival and warning; `threat-schedules.md`).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, ItemFlag, type Hostile, type Party } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR, TICKS_PER_YEAR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { Compositor } from '@render/compositor';
import { Palette } from '@render/palette';
import { killCreature } from '@systems/health/tick';
import type { MagicReader } from '@systems/magic';
import { BONECALLER_RUNE } from '@systems/magic/constants';
import type { MoraleReader } from '@systems/morale/reader';
import type { ThreatsReader } from '@systems/threats';
import type { ItemsReader } from '@systems/items';
import { ARRIVAL_TICKS, BONECALLER_DEAD_BODIES } from '@systems/threats/constants';
import { arriveParty, bonecallerCount, calculatePartyComposition, spawnHostileMember } from '@systems/threats/parties';
import type { ThreatScheduleEntry } from '@systems/threats/schedule';
import { AnnouncementLog } from '@ui/announcements';
import { channelLine, summonsLine } from '@ui/panels/look';
import { bonecallerLines, comingText, partyMakeupText } from '@ui/raid-lines';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from '../ui/ui-fixture';

const flat = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
const ctxOf = (w: TestWorld): TickContext =>
  (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('17') as GameSystem);

function ring(w: TestWorld, x: number, y: number): void {
  for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] as const) w.carve(w.index(x + dx, y + dy, Z), TileKind.Fortification);
}

/** A raid at grips with one bone-caller, walled in so it stays where it is. */
function scene(w: TestWorld, x: number, y: number): { partyId: EntityId; caller: EntityId } {
  const partyId = w.game.world.entities.create('party');
  w.game.world.entities.add<Party>(partyId, C.Party, {
    civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'engage', goalTile: w.index(20, 20, Z), goalEntity: 0,
    arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 1,
  });
  const caller = spawnHostileMember(w.game.world, registry, w.game.world.rngFor('18'), partyId, 'gloam_bonecaller', 'bonecaller', w.index(x, y, Z), 3, false);
  ring(w, x, y);
  return { partyId, caller };
}

describe('T-1494 bone_who_comes', () => {
  it('one a raid and one a siege, at schedule peril 4 from year 3, and with nothing else', () => {
    for (const peril of [0, 1, 2, 3]) for (const kind of ['raid', 'siege']) expect(bonecallerCount(kind, peril, 9)).toBe(0);
    for (const kind of ['raid', 'siege']) expect([1, 2, 3, 8].map((year) => bonecallerCount(kind, 4, year))).toEqual([0, 0, 1, 1]);
    for (const kind of ['thief', 'bandits', 'ambush', 'restless']) expect(bonecallerCount(kind, 4, 5)).toBe(0);
    for (const kind of ['raid', 'siege']) {
      const members = calculatePartyComposition(kind, 14, 25, 4, false, 3, ['ram', 'sapper', 'powder']);
      expect(members.filter((m) => m.species === 'gloam_bonecaller')).toHaveLength(1);
      expect(members.at(-1)).toEqual({ role: 'bonecaller', species: 'gloam_bonecaller', isCaptain: false });
    }
  });

  it('carries a wand of raising, a dagger, a cap and a jerkin, all foreign, and draws nothing', () => {
    const w = flat('t1494-kit');
    const before = JSON.stringify(w.game.world.rngState());
    const { caller } = scene(w, 20, 20);
    expect(JSON.stringify(w.game.world.rngState())).toBe(before);
    const e = w.game.world.entities;
    const eq = e.get(caller, C.Equipment)!;
    expect(w.readers.of<MagicReader>('25').spellOf(eq.weapon)).toMatchObject({ kind: 'raise' });
    expect([eq.armor.head, eq.armor.body].every((id) => id !== 0)).toBe(true);
    const kit = Array.from(e.with(C.Item)).filter((id) => e.get(id, C.Item)!.carriedBy === caller);
    expect(kit).toHaveLength(4);
    for (const id of kit) expect(e.get(id, C.Item)!.flags & ItemFlag.Foreign).not.toBe(0);
    expect(e.get(caller, C.Rune)!.current).toBe(BONECALLER_RUNE * 1000);
  });
});

describe('T-1494 bone_no_draw', () => {
  interface Plan { spawns: { role: string; tile: number; delay: number }[]; rng: unknown }
  const plan = (peril: number, year: number, without = false): Plan => {
    const w = flat('t1494-arrive');
    const tick = (year - 1) * TICKS_PER_YEAR + TICKS_PER_DAY;
    // At the captain's peril and gear of peril 4 throughout; the schedule peril alone names who comes.
    const { pendingSpawns } = arriveParty(w.game.world, registry, w.game.world.rngFor('18'), 'siege', 'gloam', 16, 'n', tick, 20, 4, false, peril);
    return { spawns: pendingSpawns.filter((s) => !without || s.role !== 'bonecaller').map((s) => ({ role: s.role, tile: s.tile, delay: s.tick - tick })), rng: w.game.world.rngState() };
  };

  it('at schedule peril 4 every other member keeps its tile and its tick, and the bone-caller comes last', () => {
    const [y2, y3] = [plan(4, 2), plan(4, 3)];
    expect(y2.spawns.some((s) => s.role === 'bonecaller')).toBe(false);
    expect(plan(4, 3, true)).toEqual(y2);
    expect(y3.spawns.at(-1)).toMatchObject({ role: 'bonecaller', delay: ARRIVAL_TICKS });
    expect(y3.spawns.length).toBe(y2.spawns.length + 1);
  });

  it('at schedule peril 3 a party of year 9 is a party of year 3', () => {
    expect(plan(3, 9)).toEqual(plan(3, 3));
  });
});

describe('T-1494 the warning and the panel', () => {
  it('names it, says what it does, and counts the bodies in the open', () => {
    const w = flat('t1494-warning');
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const say = (event: Record<string, unknown>): string | undefined => log.announce(event as never, w.readers, w.tick)?.line.text;
    expect(say({ type: 'ThreatWarning', kind: 'raid', civ: 'gloam', sizeBand: 'band', edge: 'n', breakers: ['picklock'], bonecaller: true }))
      .toBe('A band of goblin raiders has been seen at the northern edge, with a picklock and a bone-caller. They will come tomorrow.');
    expect(say({ type: 'BonecallerWarned', kind: 'raid', edge: 'n', bodies: 7 }))
      .toBe('A bone-caller comes to raise the dead. 7 bodies in the open: burn them on a pyre [b > Special], or store them [z].');
    expect(say({ type: 'BonecallerWarned', kind: 'raid', edge: 'n', bodies: 1 })).toMatch(/ 1 body in the open: /);
    expect(say({ type: 'BonecallerWarned', kind: 'raid', edge: 'n', bodies: 0 })).toMatch(/None lie in the open now\.$/);
    expect(comingText(strings, registry, { kind: 'raid', civ: 'gloam', sizeBand: 'horde', edge: 'n', arrivalTick: TICKS_PER_DAY + 10, bonecaller: true }, 10))
      .toBe('Coming: a horde of goblins from the north, with a bone-caller, tomorrow.');
  });

  it('a raid of year 3 at schedule peril 4 is warned with its bone-caller, through the stepped schedule', () => {
    const w = new TestWorld({ seed: 't1494-stepped', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 2 * TICKS_PER_YEAR + 30 * TICKS_PER_DAY - 1 });
    w.spawnItem('log', 'oak', w.index(12, 10, Z));
    const sys = w.game.world.scheduler.byId('18') as unknown as { peril: number; schedule: Map<string, ThreatScheduleEntry> };
    sys.peril = 4;
    const raid = sys.schedule.get('raid')!;
    Object.assign(raid, { base: 10, max: 20, warningDays: 1, earliestTick: 0, nextTick: 0, intervalMin: 20, intervalMax: 30 });
    w.until(() => w.events('ThreatWarning').some((e) => e['kind'] === 'raid'), 3);
    expect(w.events('ThreatWarning').find((e) => e['kind'] === 'raid')).toMatchObject({ bonecaller: true });
    expect(w.events('BonecallerWarned')).toEqual([expect.objectContaining({ kind: 'raid', bodies: 0 })]);
    expect(w.readers.of<ThreatsReader>('18').coming().find((c) => c.kind === 'raid')).toMatchObject({ bonecaller: true });
  });

  it('T-NEW many dead in the open draw one at schedule peril 2, from year 3, and the warning says so', () => {
    for (const kind of ['raid', 'siege']) {
      expect([1, 2, 3, 4].map((peril) => bonecallerCount(kind, peril, 3, BONECALLER_DEAD_BODIES))).toEqual([0, 1, 1, 1]);
      expect(bonecallerCount(kind, 2, 3, BONECALLER_DEAD_BODIES - 1)).toBe(0);
      expect([1, 2].map((year) => bonecallerCount(kind, 4, year, 50))).toEqual([0, 0]);
    }
    expect(bonecallerCount('ambush', 4, 5, 50)).toBe(0);
    const w = new TestWorld({ seed: 'say-why-drawn', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 2 * TICKS_PER_YEAR + 30 * TICKS_PER_DAY - 3 });
    w.spawnItem('log', 'oak', w.index(12, 10, Z));
    for (let k = 0; k < BONECALLER_DEAD_BODIES; k += 1) {
      killCreature(ctxOf(w), w.spawnCreature('gloam_warrior', w.index(30 + k, 30, Z), 'hostile:gloam'), 'killed');
    }
    const sys = w.game.world.scheduler.byId('18') as unknown as { peril: number; renownStep: number; schedule: Map<string, ThreatScheduleEntry> };
    sys.peril = 2;
    Object.assign(sys.schedule.get('raid')!, { base: 5, max: 8, warningDays: 1, earliestTick: 0, nextTick: 0, intervalMin: 20, intervalMax: 30 });
    w.until(() => w.events('ThreatWarning').some((e) => e['kind'] === 'raid'), 6);
    expect(sys.renownStep).toBe(0);
    expect(w.events('ThreatWarning').find((e) => e['kind'] === 'raid')).toMatchObject({ bonecaller: true });
    const warned = w.events('BonecallerWarned');
    expect(warned).toEqual([expect.objectContaining({ kind: 'raid', bodies: BONECALLER_DEAD_BODIES, drawn: true })]);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(warned[0] as never, w.readers, w.tick)?.line.text)
      .toBe('The dead left lying drew a bone-caller. 10 bodies in the open: burn them on a pyre [b > Special], or store them [z].');
    // The field is cleared before they come: the bone-caller comes all the same.
    for (const id of w.readers.of<ItemsReader>('13').raisableBodies()) w.game.world.services.items!.destroy(id, 'consumed');
    const callers = (): number => Array.from(w.game.world.entities.with(C.Hostile)).filter((id) => w.game.world.entities.get(id, C.Hostile)!.role === 'bonecaller').length;
    w.until(() => callers() > 0, 2 * TICKS_PER_DAY);
    expect(callers()).toBe(1);
  });

  it('a raising: the rows under its party, Look, and the thoughts of the dead one\'s friend', () => {
    const w = flat('t1494-raising');
    const e = w.game.world.entities;
    const dead = w.spawnDwarf({ at: w.index(24, 20, Z) });
    e.add(dead, C.Creature, { ...e.get(dead, C.Creature)!, name: 'Orm Ashbrow' });
    const [friend, other] = [w.spawnDwarf({ at: w.index(20, 26, Z) }), w.spawnDwarf({ at: w.index(26, 26, Z) })];
    for (const id of [friend, other]) e.add(id, C.Relationships, { ...e.get(id, C.Relationships)!, friends: id === friend ? [dead] : [] });
    ring(w, 20, 26);
    ring(w, 26, 26);
    killCreature(ctxOf(w), dead, 'killed');
    w.step(2);
    const { partyId, caller } = scene(w, 20, 20);
    const party = (): Party => e.get(partyId, C.Party)!;
    const wand = e.get(caller, C.Equipment)!.weapon;
    expect(partyMakeupText(strings, registry, w.readers, party())).toBe('a bone-caller');
    expect(bonecallerLines(strings, w.readers, party())).toEqual(['  Bone-caller: can raise 4 more. 0 risen stand.', '  Bodies in the open: 1. A pyre burns them [b > Special].']);
    expect(channelLine(w.readers, registry, strings, caller)).toMatch(/of raising.*Raise: gets a fresh body up for a day, 2 at a time, range \d+\. Ends with its caller\.$/);
    w.until(() => w.events('Raised').length > 0, 400);
    w.step(1);
    const risen = w.events('Raised')[0]!['id'] as EntityId;
    expect(bonecallerLines(strings, w.readers, party())).toEqual(['  Bone-caller: can raise 3 more. 1 risen stands.', '  Bodies in the open: 0']);
    expect(summonsLine(w.readers, registry, strings, risen))
      .toMatch(/^Raised by a bone-caller; falls in \d+ hours, or within the hour of its caller's death\. Was Orm Ashbrow, of this hall\.$/);
    expect(summonsLine(w.readers, registry, strings, caller)).toMatch(/^Summons: Orm Ashbrow \(/);
    const thoughts = (id: EntityId): string[] => w.readers.of<MoraleReader>('15').thoughts(id).map((t) => t.text);
    expect(thoughts(friend)).toContain('They got Orm Ashbrow up again. That was not Orm Ashbrow.');
    expect(thoughts(other).some((t) => t.includes('Orm'))).toBe(false);
    killCreature(ctxOf(w), caller, 'killed');
    w.step(2);
    expect(summonsLine(w.readers, registry, strings, risen)).toBe('Raised by a bone-caller; falls within the hour. Was Orm Ashbrow, of this hall.');
    // Its wand's stone is split, and whoever picks it up reads so.
    e.add(friend, C.Equipment, { ...e.get(friend, C.Equipment)!, weapon: wand });
    expect(channelLine(w.readers, registry, strings, friend)).toMatch(/ wand.*\. The bone in it is split\. It casts nothing\.$/);
    w.step(TICKS_PER_HOUR + 2);
    expect(e.alive(risen)).toBe(false);
    expect(thoughts(friend)).toContain('Orm Ashbrow is still again.');
  });

  it('is drawn G in bone on its own red ground, and hides from the panel until seen', () => {
    const w = flat('t1494-glyph');
    w.step(12 * TICKS_PER_HOUR);
    const { partyId, caller } = scene(w, 20, 20);
    const palette = new Palette(registry);
    const cell = new Compositor({ registry, palette }).compose(w.readers, { camX: 20, camY: 20, z: Z, sidebarOpen: false, cursor: null, animFrame: 4 }, 3, 8).get(0, 0);
    expect(cell).toMatchObject({ glyph: 'G'.charCodeAt(0), fg: palette.color('bone_white'), bg: palette.color('caller_ground') });
    const e = w.game.world.entities;
    e.add<Hostile>(caller, C.Hostile, { ...e.get(caller, C.Hostile)!, stealthed: true, spotted: false });
    expect(bonecallerLines(strings, w.readers, e.get(partyId, C.Party)!)).toEqual([]);
  });
});
