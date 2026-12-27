import { describe, it, expect } from 'vitest';
import { EventDispatchTable, EventListeners, EventQueue } from '@core/events';
import { CommandLog, CommandQueue, OK, ownerOf, reject } from '@core/commands';
import {
  COMMAND_FIELDS,
  COMMAND_OWNERS,
  COMMAND_TYPES,
  APP_COMMAND_TYPES,
  REJECT_REASONS,
  isCommandType,
  rejectStringKey,
} from '@core/command-types';
import { EVENT_FIELDS, EVENT_TYPES, isEventType } from '@core/event-types';
import type { EventType } from '@core/event-types';
// The catalogs are the authority; the generated modules are compared against a fresh parse.
// @ts-expect-error -- a plain .mjs script without type declarations
import { parseAppCommands, parseCommands, parseEvents, parseRejectReasons } from '../../scripts/parse-catalogs.mjs';

describe('T-M0-07 events: the queue is FIFO, one batch per tick', () => {
  it('drains in emission order', () => {
    const q = new EventQueue();
    q.emit({ type: 'HourPassed', hour: 1 });
    q.emit({ type: 'DayPassed', dayOfSeason: 1, season: 0, year: 1 });
    q.emit({ type: 'YearPassed', year: 2 });
    expect(q.size).toBe(3);
    expect(q.drain().map((e) => e.type)).toEqual(['HourPassed', 'DayPassed', 'YearPassed']);
    expect(q.size).toBe(0);
    expect(q.drain()).toEqual([]);
  });

  it('events emitted during dispatch land in the next tick', () => {
    const q = new EventQueue();
    q.emit({ type: 'HourPassed', hour: 1 });
    const batch = q.drain();
    // A handler reacting to the batch emits; that must not be delivered in this batch.
    for (const event of batch) {
      if (event.type === 'HourPassed') q.emit({ type: 'DwarfIdle', id: 1 });
    }
    expect(batch.map((e) => e.type)).toEqual(['HourPassed']);
    expect(q.drain().map((e) => e.type)).toEqual(['DwarfIdle']);
  });

  it('peek does not remove', () => {
    const q = new EventQueue();
    q.emit({ type: 'DwarfIdle', id: 1 });
    expect(q.peek()).toHaveLength(1);
    expect(q.size).toBe(1);
  });

  it('a sealed queue refuses emissions, which is how listeners are kept read-only', () => {
    const q = new EventQueue();
    q.seal();
    expect(q.isSealed).toBe(true);
    expect(() => q.emit({ type: 'DwarfIdle', id: 1 })).toThrow(/presentation listener/);
    q.unseal();
    q.emit({ type: 'DwarfIdle', id: 1 });
    expect(q.size).toBe(1);
    q.clear();
    expect(q.size).toBe(0);
  });
});

describe('T-M0-07 events: listeners and the dispatch table', () => {
  it('listeners receive whole batches in registration order and can unsubscribe', () => {
    const listeners = new EventListeners();
    const seen: string[] = [];
    const off = listeners.add((events) => seen.push(`a:${events.length}`));
    listeners.add((events) => seen.push(`b:${events.length}`));
    listeners.deliver([{ type: 'DwarfIdle', id: 1 }]);
    expect(seen).toEqual(['a:1', 'b:1']);
    off();
    listeners.deliver([{ type: 'DwarfIdle', id: 2 }]);
    expect(seen).toEqual(['a:1', 'b:1', 'b:1']);
    expect(listeners.count).toBe(1);
  });

  it('an empty batch is not delivered', () => {
    const listeners = new EventListeners();
    let calls = 0;
    listeners.add(() => {
      calls += 1;
    });
    listeners.deliver([]);
    expect(calls).toBe(0);
  });

  it('the dispatch table keeps subscribers in system order', () => {
    const systems = [
      { id: 'a', subscribes: ['HourPassed', 'DayPassed'] as EventType[] },
      { id: 'b', subscribes: ['HourPassed'] as EventType[] },
      { id: 'c', subscribes: [] as EventType[] },
    ];
    const table = new EventDispatchTable(systems);
    expect(table.subscribersTo('HourPassed').map((s) => s.id)).toEqual(['a', 'b']);
    expect(table.subscribersTo('DayPassed').map((s) => s.id)).toEqual(['a']);
    expect(table.subscribersTo('YearPassed')).toEqual([]);
    expect(table.types()).toEqual(['DayPassed', 'HourPassed']);
  });
});

describe('T-M0-07 commands: the queue is FIFO', () => {
  it('drains in submission order', () => {
    const q = new CommandQueue();
    q.submit({ type: 'SetAlert', level: 'watchful' });
    q.submit({ type: 'RenameFortress', name: 'Ironvein' });
    expect(q.size).toBe(2);
    expect(q.drain().map((c) => c.type)).toEqual(['SetAlert', 'RenameFortress']);
    expect(q.size).toBe(0);
  });

  it('rejects an unknown command type', () => {
    const q = new CommandQueue();
    expect(() => q.submit({ type: 'Nonsense' as never })).toThrow(RangeError);
  });

  it('routes by the catalog owner table', () => {
    expect(ownerOf('Designate')).toBe('03');
    expect(ownerOf('SetPopulationCap')).toBe('21');
    expect(ownerOf('RenameFortress')).toBe('core');
  });
});

describe('T-M0-07 commands: the log', () => {
  const tiles = (...t: number[]): { type: 'Designate'; tiles: number[]; kind: number; priority: number } => ({
    type: 'Designate',
    tiles: t,
    kind: 1,
    priority: 5,
  });

  it('records the tick, the command and the result', () => {
    const log = new CommandLog();
    log.append(10, { type: 'SetAlert', level: 'watchful' }, OK);
    log.append(11, { type: 'SetPopulationCap', n: 5 }, reject('out_of_range'));
    expect(log.length).toBe(2);
    const entries = log.all();
    expect(entries[0]).toEqual({
      tick: 10,
      command: { type: 'SetAlert', level: 'watchful' },
      result: { ok: true },
      count: 1,
    });
    expect(entries[1]?.result).toEqual({ ok: false, reason: 'out_of_range' });
    expect(log.atTick(11)).toHaveLength(1);
  });

  it('coalesces consecutive designation commands with identical parameters', () => {
    const log = new CommandLog();
    log.append(5, tiles(1), OK);
    log.append(5, tiles(2), OK);
    log.append(5, tiles(3, 4), OK);
    expect(log.length).toBe(1);
    const entry = log.all()[0];
    expect(entry?.command['tiles']).toEqual([1, 2, 3, 4]);
    expect(entry?.count).toBe(3);
  });

  it('does not coalesce across ticks, priorities or results', () => {
    const log = new CommandLog();
    log.append(5, tiles(1), OK);
    log.append(6, tiles(2), OK);
    expect(log.length).toBe(2);

    const log2 = new CommandLog();
    log2.append(5, tiles(1), OK);
    log2.append(5, { ...tiles(2), priority: 9 }, OK);
    expect(log2.length).toBe(2);

    const log3 = new CommandLog();
    log3.append(5, tiles(1), OK);
    log3.append(5, tiles(2), reject('out_of_bounds'));
    expect(log3.length).toBe(2);

    const log4 = new CommandLog();
    log4.append(5, tiles(1), reject('out_of_bounds'));
    log4.append(5, tiles(2), reject('not_discovered'));
    expect(log4.length).toBe(2);
  });

  it('does not coalesce commands without a tiles field', () => {
    const log = new CommandLog();
    log.append(5, { type: 'SetAlert', level: 'calm' }, OK);
    log.append(5, { type: 'SetAlert', level: 'calm' }, OK);
    expect(log.length).toBe(2);
  });

  it('round-trips through serialize and starts a new season empty', () => {
    const log = new CommandLog();
    log.append(5, tiles(1, 2), OK);
    log.append(7, { type: 'SetAlert', level: 'hearth' }, OK);
    const saved = log.serialize();
    const restored = new CommandLog();
    restored.deserialize(saved);
    expect(restored.all()).toEqual(log.all());
    log.startSeason();
    expect(log.length).toBe(0);
    expect(restored.length).toBe(2);
  });
});

describe('T-M0-07 catalogs: the type unions contain every catalog name', () => {
  interface EventRow {
    name: string;
    fields: string;
  }
  interface CommandRow {
    name: string;
    fields: string;
    owner: string;
  }
  const events: EventRow[] = parseEvents();
  const commands: CommandRow[] = parseCommands();
  const appCommands: string[] = parseAppCommands();
  const reasons: string[] = parseRejectReasons();

  it('every event of the catalog is an EventType, in document order', () => {
    expect([...EVENT_TYPES]).toEqual(events.map((e) => e.name));
<<<<<<< HEAD
    expect(EVENT_TYPES.length).toBe(407); // 20 § Reputation effects: BanditsHandedOver; 03 § Discovery, the far shore: FarShoreSeen (T-1785); 10 § The Thane's whim, A missed wish: WhimNone (T-1774); 03 § Digging as a job, Water overhead: WaterOverhead (T-1777); 14 § Zones, A room in one order: RoomPlanShort (T-1779); 03 § Discovery, another hall: CavernHallSeen (T-1764); 04 § Magma where dwarves walk: MagmaLoose (T-1761); 11 § Blocked jobs, Turned back: JobTurnedBack (T-1753); 10 § Needs: FallWatched (T-1756), ViewWatched (T-1767); 18 § Party AI, Shut in: RaidersShutIn, RaidersOffer (T-1751); 18 § What an old hall is worth: CaptainCalls, CaptainAnswered, CaravanHeld, CaravanTurnedBack (T-1738); 18 § Wrecking, Said through the door: SiegeTalk (T-1749); 03 § Digging as a job: WaterStruck (T-1740); 18 § Party AI, Left behind: LeftToFrost (T-1737); 03 § Discovery, the pale metal: DeepsilverWord (T-1739); 14 § The pyre: PyreLit, PyreBurnt, PyreWatched, PyreFeared; 18 § Party composition: a restless dead with a dwarf in reach (RestlessNear; T-1733); 08 § The pale hart: HartSeen, HartDied; 27 § The muster: SortieShort; 20: a request misread (RequestMisread; T-1675); 18 § What a grave wants back and § Great beasts, A lair robbed: GraveRobbed, GraveWalkerCame, GraveWalkerGone, BeastRobbed (T-1657); 03 § Discovery and § The lanternwood grove: CavernWord, GroveLit, GroveSeen, GroveDark (T-1666); 14 § Carry the hearth: EmbersLifted, HearthMoved (T-1667); 03 § Engravings: CarvingSeen (T-1669); 27 § The taken, The freed, What each people does back: CaptiveHeld, CaptiveReturned, CaptiveLost, RansomAsked, RansomPaid, StrangerFreed, PlaceSacked, and 18's ReprisalOwed and GoblinsQuiet (T-1655); 27 § The tale: TaleKept (T-1651); 27 § The grudge book: a line written, a line struck (T-1656); 27 § The road: nine of a raid of the hall's (T-1648); a far place heard of (PlaceLearned; T-1646), an animal that lost its nerve (AnimalLostNerve; T-1623), a freezing party (PartyFreezing; T-1632), a stair broken by a blast (StairsBlown; T-1633), the line of the week about the lingering dead (LingererWeek; T-1619), a lever pulled that moved nothing (LeverIdle; T-1608), the year's standing in one line (StandingFaded; T-1614), a shot gone astray into a caravan (CaravanHitAstray; T-1607), a wave that waits (ImmigrantsWaiting; T-1609), the traveller snowed in (TravellerOffered, TravellerLetIn, TravellerFlaw, TravellerPaid, TravellerLeft, TravellerWord, TravellerDied), a name cut in a blank slab (SlabNamed; T-1596), a squad on hold that gives ground (SquadGaveGround; T-1593), midwinter (WhimWaiting, MidwinterOffered, MidwinterPutOff, MidwinterFeast; T-1584), the bestiary (BestiaryEntry; T-1570), the ram at a face (RamAtFace; T-1579), T-1572 (BeastBuilt, BeastCalledOff, BeastMark, BeastSpotted, BeastRose, BeastWentUnder, ColdMoved, SaplingSown), herds (HerdMoved, HerdPassage; T-1568), raiders with no way in (RaidShutOut, OutdoorWrecked, YardLost; T-1563), habits (SentryCalled, HeraldGathered, HabitActed, VerminSeen, VerminKilled), T-1569 (BeastArrived, BeastSeen, BeastEngaged, BeastFed, BeastLeft, CropEaten), inspiration (InspirationOffered, InspirationAnswered, InspirationWaiting, InspirationReady, InspirationLapsed, ArtifactMade), artifacts (ArtifactGained, ArtifactLost, ArtifactBit, ArtifactHums, ArtifactStood, ArtifactTakenUp, TraderArtifactShown, BearerSet, CaptainArtifactWarned, CaptainArtifactLeft), the unquiet dead (BonecallerWarned, Raised, RisenFell, RisenReleased, RevenantKnown, RevenantStirs, RevenantRose, RevenantFell, RevenantRested, RevenantGone, WakeHeld, SatWithTheDead, NamesRead, RemainsBuried, Lingered, LingererSeen, LaidToRest, HabitDone, WishChanged, BarrowsKnown, BarrowOpened, BarrowQuieted, BarrowDisturbed, BarrowUnkept, MereKnown, MistGathering, MistPassed, BogBodySurfaced, MereQuiet), siege ladders and the catapult (LadderRaised, LadderClimbed, LadderPushed, LadderDropped, EngineSet, EngineShot, EngineSmashed, EngineTaken), T-1459 (CavernOpened), flying creatures (FlierSwooped), T-1364 (NoMedic), T-1346 (PastureBrokenOut), T-1310 (CaravanLeaving), Four Benches (StudyAdvanced, StudyCompleted, WorkshopBrought), T-871 (FightGivenUp), T-826 (PowderPacking, PowderFuseLit, PowderBlown, PowderMisfired, PowderDrowned), T-840 (FireHit), T-825 (RockgnawLoose, RockgnawGone, EngravingDefaced), T-824 (TunnelHeard, TunnelClose, TunnelBroke), T-833 (RecipeSpoiled, CaravanOilLost), T-823 (LockPickHeard, LockPicked), T-831 (VaultFound, VaultCarvingRead, VaultOpened), T-830 (ChargeDrowned, PowderSpoiled), T-829 (ChargePacked, FuseLit, ChargeMisfired, Blasted), T-822 (WallBroken, RamDropped), T-802 (PerilRose), T-769 (AlertLocksHeld, AlertLocksCleared), T-765 (Frostbitten), T-716 (NoDressing), T-715 (DepotGoodsReturned), T-684 (ItemMerged), T-657 (WorkOrderSkipped), T-636 (TradeMissed), T-565, T-561, T-559 (TileIgnited, IceMelted) and T-556 (RoostFound)
=======
    expect(EVENT_TYPES.length).toBe(412); // 28: GuestCame, GuestLetIn, GuestLine, GuestFeast, GuestGone, GuestDied (T-1787); 03 § Discovery, the far shore: FarShoreSeen (T-1785); 10 § The Thane's whim, A missed wish: WhimNone (T-1774); 03 § Digging as a job, Water overhead: WaterOverhead (T-1777); 14 § Zones, A room in one order: RoomPlanShort (T-1779); 03 § Discovery, another hall: CavernHallSeen (T-1764); 04 § Magma where dwarves walk: MagmaLoose (T-1761); 11 § Blocked jobs, Turned back: JobTurnedBack (T-1753); 10 § Needs: FallWatched (T-1756), ViewWatched (T-1767); 18 § Party AI, Shut in: RaidersShutIn, RaidersOffer (T-1751); 18 § What an old hall is worth: CaptainCalls, CaptainAnswered, CaravanHeld, CaravanTurnedBack (T-1738); 18 § Wrecking, Said through the door: SiegeTalk (T-1749); 03 § Digging as a job: WaterStruck (T-1740); 18 § Party AI, Left behind: LeftToFrost (T-1737); 03 § Discovery, the pale metal: DeepsilverWord (T-1739); 14 § The pyre: PyreLit, PyreBurnt, PyreWatched, PyreFeared; 18 § Party composition: a restless dead with a dwarf in reach (RestlessNear; T-1733); 08 § The pale hart: HartSeen, HartDied; 27 § The muster: SortieShort; 20: a request misread (RequestMisread; T-1675); 18 § What a grave wants back and § Great beasts, A lair robbed: GraveRobbed, GraveWalkerCame, GraveWalkerGone, BeastRobbed (T-1657); 03 § Discovery and § The lanternwood grove: CavernWord, GroveLit, GroveSeen, GroveDark (T-1666); 14 § Carry the hearth: EmbersLifted, HearthMoved (T-1667); 03 § Engravings: CarvingSeen (T-1669); 27 § The taken, The freed, What each people does back: CaptiveHeld, CaptiveReturned, CaptiveLost, RansomAsked, RansomPaid, StrangerFreed, PlaceSacked, and 18's ReprisalOwed and GoblinsQuiet (T-1655); 27 § The tale: TaleKept (T-1651); 27 § The grudge book: a line written, a line struck (T-1656); 27 § The road: nine of a raid of the hall's (T-1648); a far place heard of (PlaceLearned; T-1646), an animal that lost its nerve (AnimalLostNerve; T-1623), a freezing party (PartyFreezing; T-1632), a stair broken by a blast (StairsBlown; T-1633), the line of the week about the lingering dead (LingererWeek; T-1619), a lever pulled that moved nothing (LeverIdle; T-1608), the year's standing in one line (StandingFaded; T-1614), a shot gone astray into a caravan (CaravanHitAstray; T-1607), a wave that waits (ImmigrantsWaiting; T-1609), the traveller snowed in (TravellerOffered, TravellerLetIn, TravellerFlaw, TravellerPaid, TravellerLeft, TravellerWord, TravellerDied), a name cut in a blank slab (SlabNamed; T-1596), a squad on hold that gives ground (SquadGaveGround; T-1593), midwinter (WhimWaiting, MidwinterOffered, MidwinterPutOff, MidwinterFeast; T-1584), the bestiary (BestiaryEntry; T-1570), the ram at a face (RamAtFace; T-1579), T-1572 (BeastBuilt, BeastCalledOff, BeastMark, BeastSpotted, BeastRose, BeastWentUnder, ColdMoved, SaplingSown), herds (HerdMoved, HerdPassage; T-1568), raiders with no way in (RaidShutOut, OutdoorWrecked, YardLost; T-1563), habits (SentryCalled, HeraldGathered, HabitActed, VerminSeen, VerminKilled), T-1569 (BeastArrived, BeastSeen, BeastEngaged, BeastFed, BeastLeft, CropEaten), inspiration (InspirationOffered, InspirationAnswered, InspirationWaiting, InspirationReady, InspirationLapsed, ArtifactMade), artifacts (ArtifactGained, ArtifactLost, ArtifactBit, ArtifactHums, ArtifactStood, ArtifactTakenUp, TraderArtifactShown, BearerSet, CaptainArtifactWarned, CaptainArtifactLeft), the unquiet dead (BonecallerWarned, Raised, RisenFell, RisenReleased, RevenantKnown, RevenantStirs, RevenantRose, RevenantFell, RevenantRested, RevenantGone, WakeHeld, SatWithTheDead, NamesRead, RemainsBuried, Lingered, LingererSeen, LaidToRest, HabitDone, WishChanged, BarrowsKnown, BarrowOpened, BarrowQuieted, BarrowDisturbed, BarrowUnkept, MereKnown, MistGathering, MistPassed, BogBodySurfaced, MereQuiet), siege ladders and the catapult (LadderRaised, LadderClimbed, LadderPushed, LadderDropped, EngineSet, EngineShot, EngineSmashed, EngineTaken), T-1459 (CavernOpened), flying creatures (FlierSwooped), T-1364 (NoMedic), T-1346 (PastureBrokenOut), T-1310 (CaravanLeaving), Four Benches (StudyAdvanced, StudyCompleted, WorkshopBrought), T-871 (FightGivenUp), T-826 (PowderPacking, PowderFuseLit, PowderBlown, PowderMisfired, PowderDrowned), T-840 (FireHit), T-825 (RockgnawLoose, RockgnawGone, EngravingDefaced), T-824 (TunnelHeard, TunnelClose, TunnelBroke), T-833 (RecipeSpoiled, CaravanOilLost), T-823 (LockPickHeard, LockPicked), T-831 (VaultFound, VaultCarvingRead, VaultOpened), T-830 (ChargeDrowned, PowderSpoiled), T-829 (ChargePacked, FuseLit, ChargeMisfired, Blasted), T-822 (WallBroken, RamDropped), T-802 (PerilRose), T-769 (AlertLocksHeld, AlertLocksCleared), T-765 (Frostbitten), T-716 (NoDressing), T-715 (DepotGoodsReturned), T-684 (ItemMerged), T-657 (WorkOrderSkipped), T-636 (TradeMissed), T-565, T-561, T-559 (TileIgnited, IceMelted) and T-556 (RoostFound)
>>>>>>> origin/t-batch-next
  });

  it('every event keeps its documented field list', () => {
    for (const row of events) {
      expect(EVENT_FIELDS[row.name as EventType], row.name).toBe(row.fields);
    }
  });

  it('isEventType accepts catalog names and rejects others', () => {
    expect(isEventType('HourPassed')).toBe(true);
    expect(isEventType('NotAnEvent')).toBe(false);
  });

  it('every command of the catalog is a CommandType with its owner', () => {
    expect([...COMMAND_TYPES]).toEqual(commands.map((c) => c.name));
    for (const row of commands) {
      expect(COMMAND_OWNERS[row.name as (typeof COMMAND_TYPES)[number]], row.name).toBe(row.owner);
      expect(COMMAND_FIELDS[row.name as (typeof COMMAND_TYPES)[number]], row.name).toBe(row.fields);
    }
    expect(isCommandType('Designate')).toBe(true);
    expect(isCommandType('NotACommand')).toBe(false);
  });

  it('the app-level commands are listed apart and are not simulation commands', () => {
    expect([...APP_COMMAND_TYPES]).toEqual(appCommands);
    for (const name of appCommands) {
      if (name === 'RenameDwarf') continue; // 02's embark-session command shares the name
      expect(isCommandType(name)).toBe(false);
    }
  });

  it('every rejection reason of the catalog exists with its strings key', () => {
    expect([...REJECT_REASONS]).toEqual(reasons);
    expect(REJECT_REASONS.length).toBe(76); // 28: no_guest (T-1787); 14 § Carry the hearth: hearth_moved_lately, hearth_same_room, hearth_needs_roof (T-1667); 27 § The tale: tale_limit; § The order: nine; § Being away: on_sortie; 21 § The traveller snowed in: no_traveller; 10 § The midwinter feast: no_feast; T-1572: under_it; T-559: ignite_unconfirmed; 12 § Studies: not_known; 10 § Inspiration: no_inspiration, already_held, already_deferred; 20 § Old work: ill_omened; 16 § Bearing an artifact: eight
    expect(rejectStringKey('out_of_bounds')).toBe('reject.out_of_bounds');
  });

  it('every command owner is a system number, "core" or "app"', () => {
    for (const owner of Object.values(COMMAND_OWNERS)) {
      expect(/^(\d\d|core)$/.test(owner), owner).toBe(true);
    }
  });
});
