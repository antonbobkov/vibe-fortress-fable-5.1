/**
 * T-M1-14 fortress screen: the designate tool, the look panel, the log strip, the status bar,
 * the announcement registry, the mouse model and the `ui` save section
 * (`ui-screens/fortress-screen.md`, 24 § Fortress screen layout, § Input model, § Inspection,
 * § Announcements and the log, `ui-keymap-and-screens.md` § Mouse).
 */

import { describe, it, expect, vi } from 'vitest';
import { loadContent } from '@content/loader';
import type { Command } from '@core/commands';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { Game } from '@app/game';
import { readJsonSection } from '@app/save-manager';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { TICKS_PER_DAY } from '@core/constants';
import { LOG_DEDUP_TICKS } from '@ui/constants';
import { DesignateTool, rectTiles } from '@ui/panels/designate';
import { speedText, statusFields, statusRow1 } from '@ui/status';
import { defaultUiState, fromSaved, toSaved, type SavedUiState } from '@ui/ui-state';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press, strings } from './ui-fixture';

const registry = loadContent();

async function fortressGame(): Promise<Game> {
  const game = new Game({
    canvas: new MockCanvas(),
    seed: 'fortress-ui',
    registry,
    createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1,
    width: 1280,
    height: 800,
  });
  await game.start();
  return game;
}

function key(game: Game, k: string, mods: Partial<{ shift: boolean; ctrl: boolean }> = {}): boolean {
  return game.handleKey(press(k, mods));
}

function cell(game: Game, col: number, row: number, button = 0): { x: number; y: number; button: number; shift: boolean; ctrl: boolean; alt: boolean; meta: boolean } {
  const c = game.cellCenter(col, row);
  return { x: c.x, y: c.y, button, shift: false, ctrl: false, alt: false, meta: false };
}

describe('T-M1-14 designate tool: drag rectangle → Designate', () => {
  it('press d, Shift+d (D-U2), pick a priority, drag a 4×3 rectangle: one Designate with those tiles and that priority', async () => {
    const game = await fortressGame();
    const spy = vi.spyOn(game.host, 'submit');
    key(game, 'd');
    expect(game.ui.panel).toBe('designate');
    key(game, 'd', { shift: true });
    expect(game.fortress.tool.kind).toBe('dig');
    key(game, '3');
    key(game, '<'); // z 31: the soil under the surface, undiscovered, accepted blind
    game.pointerDown(cell(game, 10, 5));
    game.pointerMove(cell(game, 13, 7));
    expect(game.fortress.statusRow2()).toBe('Dig 4×3 (12 tiles), priority 3 (urgent)');
    // CP437 has no `×`; the cell holds its nearest glyph, `x` (GLYPH_ALIASES).
    expect(game.textRows().join('\n')).toContain('Dig 4x3 (12 tiles), priority 3');
    game.pointerUp(cell(game, 13, 7));
    expect(spy).toHaveBeenCalledTimes(1);
    const cmd = spy.mock.calls[0]?.[0] as Command;
    const map = game.host.readers.map;
    const z = FLAT_TEST_SURFACE_Z - 1;
    const want = rectTiles(map, { x: game.ui.camX + 10, y: game.ui.camY + 5, z }, { x: game.ui.camX + 13, y: game.ui.camY + 7, z });
    expect(cmd).toEqual({ type: 'Designate', tiles: want, kind: 'dig', priority: 3 });
    game.host.step(1);
    expect(map.designationAt(want[0] as number)).toBe(Designation.Dig);
    // Ctrl+Z undoes the last batch.
    key(game, 'z', { ctrl: true });
    expect(spy.mock.calls[1]?.[0]).toEqual({ type: 'UndoDesignation', tiles: want });
  });

  it('keeps only the tiles that pass the precondition or are undiscovered (D-052)', async () => {
    const game = await fortressGame();
    const spy = vi.spyOn(game.host, 'submit');
    key(game, 'd');
    key(game, 'd', { shift: true });
    // The surface: discovered floors cannot be dug, so nothing is submitted.
    game.pointerDown(cell(game, 2, 2));
    game.pointerUp(cell(game, 4, 4));
    expect(spy).not.toHaveBeenCalled();
    // A channel is allowed on floor.
    key(game, 'c', { shift: true });
    // T-441: a click is the first corner; a second click on the same tile designates it.
    game.pointerDown(cell(game, 2, 2));
    game.pointerUp(cell(game, 2, 2));
    expect(spy).not.toHaveBeenCalled();
    game.pointerDown(cell(game, 2, 2));
    game.pointerUp(cell(game, 2, 2));
    expect((spy.mock.calls[0]?.[0] as Command)['kind']).toBe('channel');
    expect((spy.mock.calls[0]?.[0] as Command)['tiles']).toHaveLength(1);
  });

  it('the tool filters a mixed rectangle through the precondition', () => {
    const tool = new DesignateTool();
    tool.choose('d');
    const flags = new Map<number, number>([[0, TileFlag.Discovered], [1, 0], [2, TileFlag.Discovered]]);
    const map = {
      w: 3,
      h: 1,
      inBounds: (x: number, y: number, z: number) => x >= 0 && x < 3 && y === 0 && z === 0,
      index: (x: number) => x,
      flagsAt: (i: number) => flags.get(i) ?? 0,
      designationAt: () => Designation.None,
      kindAt: () => TileKind.Floor,
    } as unknown as Parameters<DesignateTool['commands']>[0]['map'];
    const cmds = tool.commands({ map, precondition: (i) => i === 2 }, { x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 });
    expect(cmds).toEqual([{ type: 'Designate', tiles: [1, 2], kind: 'dig', priority: 5 }]);
    tool.choose('f');
    expect(tool.commands({ map, precondition: () => false }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })).toEqual([
      { type: 'SetTraffic', tiles: [0, 1], mode: 'restricted' },
    ]);
    tool.choose('f');
    expect(tool.traffic).toBe('forbidden');
    // U-01 (audit Q9): the stale M4 gate is gone; Harvest is chosen and sends 07's DesignateHarvest.
    expect(tool.choose('h')).toBe(true);
    expect(tool.commands({ map, precondition: () => false }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })).toEqual([
      { type: 'DesignateHarvest', tiles: [0, 1] },
    ]);
  });

  it('Enter at the cursor starts and ends a rectangle', async () => {
    const game = await fortressGame();
    const spy = vi.spyOn(game.host, 'submit');
    key(game, 'd');
    key(game, 'c', { shift: true });
    key(game, 'Enter');
    key(game, '→');
    key(game, 'Enter');
    expect(spy).toHaveBeenCalledTimes(1);
    // The cursor is the map centre, which the pan moved one tile east: a 2×1 rectangle.
    expect(((spy.mock.calls[0]?.[0] as Command)['tiles'] as number[]).length).toBe(2);
  });
});

describe('T-M1-14 mouse model', () => {
  it('right click cancels the tool; with no tool it opens the look panel', async () => {
    const game = await fortressGame();
    key(game, 'd');
    key(game, 'd', { shift: true });
    game.pointerDown(cell(game, 3, 3));
    game.pointerDown(cell(game, 3, 3, 2));
    expect(game.fortress.tool.active).toBe(false);
    expect(game.fortress.tool.anchor).toBeNull();
    game.pointerDown(cell(game, 3, 3, 2));
    expect(game.ui.panel).toBe('look');
    expect(game.ui.cursor).toEqual({ x: game.ui.camX + 3, y: game.ui.camY + 3 });
  });

  it('the wheel changes z (up is deeper by default, T-673); Shift pans vertically', async () => {
    const game = await fortressGame();
    const z = game.ui.z;
    game.wheel({ x: 20, y: 20, dx: 0, dy: -100, shift: false, ctrl: false, alt: false, meta: false });
    expect(game.ui.z).toBe(z - 1);
    game.wheel({ x: 20, y: 20, dx: 0, dy: 100, shift: false, ctrl: false, alt: false, meta: false });
    expect(game.ui.z).toBe(z);
    const camY = game.ui.camY;
    game.wheel({ x: 20, y: 20, dx: 0, dy: 100, shift: true, ctrl: false, alt: false, meta: false });
    expect(game.ui.camY).toBe(camY + 1);
  });

  it('a left click with no tool looks at the tile; middle drag pans', async () => {
    const game = await fortressGame();
    game.pointerDown(cell(game, 5, 6));
    expect(game.ui.panel).toBe('look');
    const text = game.textRows().join('\n');
    // Bare ground: the tile list, its title naming the tile (24 § Inspection).
    expect(text).toMatch(/Tile \(\d+, \d+, z\d+\)/);
    expect(text).toContain('Loam floor');
    const camX = game.ui.camX;
    game.pointerDown(cell(game, 20, 10, 1));
    game.pointerMove(cell(game, 18, 10, 1));
    game.pointerUp(cell(game, 18, 10, 1));
    expect(game.ui.camX).toBe(camX + 2);
  });

  it('the hover line names the tile under the mouse', async () => {
    const game = await fortressGame();
    game.pointerMove(cell(game, 5, 6));
    expect(game.fortress.hoverLine()).toBe('Loam floor');
    expect(game.fortress.statusRow2()).toMatch(/^\[d\] designate/);
  });
});

describe('T-M1-14 keys', () => {
  it('Esc cancels the tool, then closes the panel; Tab toggles the sidebar without closing the panel', async () => {
    const game = await fortressGame();
    key(game, 'd');
    key(game, 'd', { shift: true });
    key(game, 'Esc');
    expect(game.fortress.tool.active).toBe(false);
    expect(game.ui.panel).toBe('designate');
    key(game, 'Tab');
    expect(game.ui.sidebar).toBe(false);
    expect(game.compositor.layout.sidebar).toBeNull();
    key(game, 'Tab');
    expect(game.compositor.layout.sidebar).not.toBeNull();
    key(game, 'Esc');
    expect(game.ui.panel).toBeNull();
    // The M0 map keys still work, and an unbound key is not consumed.
    expect(key(game, 'q')).toBe(false);
  });

  it('Space pauses and resumes; + and - step 1× → 2× → 4×', async () => {
    const game = await fortressGame();
    expect(game.host.speed()).toBe(0);
    key(game, ' ');
    expect(game.host.speed()).toBe(1);
    key(game, '+');
    key(game, '+');
    key(game, '+');
    expect(game.host.speed()).toBe(4);
    key(game, '-');
    expect(game.host.speed()).toBe(2);
    key(game, ' ');
    expect(game.host.speed()).toBe(0);
  });

  it('opens registered panels by hotkey with their title row', async () => {
    const game = await fortressGame();
    key(game, 'u');
    expect(game.ui.panel).toBe('units');
    expect(game.textRows().join('\n')).toContain('Units');
    key(game, 'a');
    expect(game.ui.panel).toBe('log');
    expect(game.textRows().join('\n')).toContain('Nothing has happened yet.');
  });
});

describe('T-M1-14 status bar', () => {
  it('row 1 for a fixed state: date, population, z, speed, help at the right edge', async () => {
    const game = await fortressGame();
    const readers = game.host.readers;
    // Since T-M3-08 the weather field (06) follows the date: glyph, word and temperature; this
    // world starts at midnight, so the clear sky shows the moon `C` (`glyphs-and-colors.md`).
    expect(statusFields(readers, strings, 32, 0)).toEqual(['Day 1 of Spring, Year 1', 'C clear 8°C', '☺ 0', '♥ Fine', 'z 32', '║ paused']);
    const row = statusRow1(readers, strings, 32, 2, 80);
    // With `[Esc] menu` beside the help the fields no longer fit three apart in 80 columns: one apart, and the menu is `[Esc]` alone.
    expect(row.startsWith(' Day 1 of Spring, Year 1 C clear 8°C ☺ 0 ♥ Fine z 32 ►► 2×')).toBe(true);
    expect(row.endsWith('[Esc]  [?] help ')).toBe(true);
    expect(Array.from(row)).toHaveLength(80);
    expect(speedText(1)).toBe('► 1×');
    expect(speedText(4)).toBe('►►► 4×');
    const rows = game.textRows();
    expect(rows[rows.length - 3]).toContain('Day 1 of Spring, Year 1');
  });

  it('row 2 shows a refused command for STATUS_HINT_SECONDS', async () => {
    const game = await fortressGame();
    game.host.submit({ type: 'Designate', tiles: [-5], kind: 'dig' });
    game.host.step(1);
    expect(game.fortress.statusRow2()).toBe('Refused: out of bounds');
  });
});

describe('T-M1-14 announcements', () => {
  it('03 registers its rows with the documented severities', async () => {
    const game = await fortressGame();
    const rows = game.host.world.registrations.announcements;
    const severity = Object.fromEntries(rows.map((r) => [r.type, r.spec.severity]));
    // 03's rows; since T-M2-09 also 13's and 14's (13 and 14 § Registrations); since T-M3-02 04's;
    // since T-M3-06 06's (`WeatherChanged` to storm, snow, heatwave, cold snap; `SeasonChanged`).
    expect(severity).toEqual({
      WeatherChanged: 'note',
      StandingFaded: 'note',
      SeasonChanged: 'note',
      VeinFound: 'note',
      ObsidianFormed: 'note',
      FireStarted: 'alert',
      // T-1459: a breach no walker can cross is a note (the earlier row); its opening an alert.
      CavernBreached: 'alert',
      // T-1753: three have fled one job in a day.
      JobTurnedBack: 'alert',
      DeadAwaited: 'note',
      // T-1844: the last good hand at a trade has died.
      TradesTakenUp: 'note',
      // T-1643: 14's dormitory given to one dwarf.
      RoomAssigned: 'note',
      CavernOpened: 'alert',
      CavernHallSeen: 'alert',
      DeepsilverMined: 'alert',
      ConstructionCollapsed: 'alert',
      FossilFound: 'note',
      WaterStruck: 'alert',
      WaterOverhead: 'note',
      MagmaLoose: 'alert',
      // T-829: 03 § Registrations, blasting.
      ChargePacked: 'note',
      FuseLit: 'alert',
      ChargeMisfired: 'alert',
      // T-830: a charge's blast is a note, powder set off by fire an alert (the later row of the type).
      Blasted: 'alert',
      ChargeDrowned: 'alert',
      // T-1489, T-1491: 03 § Registrations, the arrival's notes.
      BarrowsKnown: 'note',
      BarrowOpened: 'alert',
      // T-1490: 03 and 18 § Registrations, the barrow's lines.
      BarrowQuieted: 'note',
      // T-1519: 13 § Artifacts, the last row of each (bought or found; sold or given).
      ArtifactBit: 'note',
      // T-1528: a blade that hums (18), a last stand (17).
      ArtifactHums: 'note',
      ArtifactStood: 'note',
      BearerSet: 'alert',
      ArtifactTakenUp: 'note',
      // T-1593: 16 § Squads, giving ground.
      SquadGaveGround: 'alert',
      SquadHoldsStair: 'note',
      SquadsStoodDown: 'note',
      SoldierCalled: 'note',
      TrainingIdle: 'alert',
      ArtifactGained: 'note',
      ArtifactLost: 'note',
      BarrowDisturbed: 'alert',
      // T-1569: 18 § Registrations, a great beast's visit.
      BeastArrived: 'danger',
      BeastEngaged: 'alert',
      BeastFed: 'note',
      BeastLeft: 'alert',
      BeastCalledOff: 'note',
      BeastMark: 'danger',
      BeastSpotted: 'alert',
      BeastRose: 'alert',
      BeastWentUnder: 'note',
      BarrowUnkept: 'note',
      MereKnown: 'note',
      VaultFound: 'note',
      VaultCarvingRead: 'note',
      VaultOpened: 'alert', VaultEntered: 'alert',
      StockpileFull: 'note',
      PowderSpoiled: 'note',
      MiasmaSpread: 'alert',
      HearthLit: 'note',
      // T-822: 18 § Siege breakers (a broken door or wall is a danger line).
      DoorBroken: 'danger',
      WallBroken: 'danger',
      FortressShutOut: 'danger',
      AlertLocksHeld: 'note',
      RoomPlanShort: 'note',
      AlertLocksCleared: 'note',
      Buried: 'note', RemainsBuried: 'note', SlabNamed: 'note',
      RoomQualityChanged: 'alert',
      // T-M4-01: 07 § Registrations ("announcement `PlotNeedsSeeds` as a note").
      PlotNeedsSeeds: 'note',
      // T-516: 07 § Registrations (`CropDied` with `reason: frost` as a note).
      CropDied: 'note',
      // T-M4-03: 08 § Registrations ("announcements for starving, pet death, adoption").
      AnimalStarving: 'alert',
      // T-1346: 08 § Pastures and feeding, Breaking out.
      PastureBrokenOut: 'note',
      PetAdopted: 'note',
      // T-561: 08 § Products, The camel spits (the day's first spit).
      SpatOn: 'note',
      // T-556: 08 § Bat roosts (the first roost found).
      RoostFound: 'note',
      // Flying creatures: 08 § Fliers (a flier's first dive at the fortress).
      FlierSwooped: 'alert',
      // T-1623: 08 § Wild behavior (an animal that has lost its nerve).
      AnimalLostNerve: 'note',
      // T-1646: 27 § What the hall knows (a far place the hall is told of).
      PlaceLearned: 'note',
      // 14 § Carry the hearth (T-1667); 03 § Discovery, the word at the brink, and § The lanternwood grove (T-1666).
      EmbersLifted: 'note',
      HearthMoved: 'alert',
      CavernWord: 'note',
      FarShoreSeen: 'note',
      FarShoreReached: 'note',
      OreNoticed: 'note',
      DeepsilverWord: 'alert',
      GroveLit: 'note',
      GroveSeen: 'note',
      GroveDark: 'note',
      // 08 § The pale hart.
      HartSeen: 'note',
      HartDied: 'note',
      // 14 § The pyre (T-1742).
      PyreLit: 'note',
      PyreBurnt: 'note',
      PyreFeared: 'note',
      // 27 § The road (T-1648) and § The grudge book (T-1656).
      SortieMustering: 'note',
      SortieShort: 'alert',
      SortieCancelled: 'note',
      SortieLeft: 'note',
      SortieRunner: 'alert',
      SortieWaiting: 'note',
      SortieReturned: 'alert',
      SortieOverdue: 'alert',
      SortieLost: 'alert',
      StrayCameHome: 'note',
      GrudgeWritten: 'note',
      GrudgeStruck: 'alert',
      // 27 § The taken and 18 § The answer (T-1655).
      CaptiveHeld: 'alert',
      CaptiveReturned: 'alert',
      RansomAsked: 'alert',
      RansomPaid: 'note',
      StrangerFreed: 'note',
      ReprisalOwed: 'alert',
      GoblinsQuiet: 'note',
      CaptainCalls: 'danger',
      CavernKeptOut: 'note',
      CavernFreed: 'note',
      WentPastBeast: 'alert',
      BeastLetLie: 'note',
      WoundedCutOff: 'alert',
      CaptainAnswered: 'alert',
      CaravanHeld: 'alert',
      CaravanTurnedBack: 'alert',
      BanditsHandedOver: 'note',
      WebsHold: 'alert',
      GraveRobbed: 'alert',
      GraveWalkerCame: 'alert',
      GraveWalkerGone: 'note',
      BeastRobbed: 'alert',
      PartyFreezing: 'alert',
      LeftToFrost: 'note',
      StairsBlown: 'alert',
      // T-1566: 08 § Habits and § Vermin (a stranger's call and a habit's act are notes, a dwarf's body taken an alert).
      SentryCalled: 'note',
      HeraldGathered: 'alert',
      HabitActed: 'note',
      // T-1568: 08 § Habits (a herd's run or ring; a passage).
      HerdMoved: 'alert',
      HerdPassage: 'note',
      VerminSeen: 'note',
      MasterworkCreated: 'note',
      WorkshopBlocked: 'alert',
      // T-657: 12 § Registrations (an order skipped as out of reach).
      WorkOrderSkipped: 'note',
      // T-833: 12 § Registrations (a burst rune's stone spoiled under skill 3).
      RecipeSpoiled: 'note',
      // Four Benches: 12 § Registrations (a study done; a workshop a dwarf's craft brings).
      StudyCompleted: 'alert',
      WorkshopBrought: 'alert',
      FishPoolDepleted: 'note',
      MoodTierChanged: 'note',
      WakeHeld: 'note',
      Lingered: 'alert',
      LingererSeen: 'note',
      LaidToRest: 'note',
      HabitDone: 'note',
      LingererWeek: 'note',
      WishChanged: 'note',
      NamesRead: 'note',
      SulkHappened: 'alert',
      ThoughtGained: 'note',
      // T-M6-01: 17 § Registrations (announcements for health, hospital, wounds)
      CreatureDied: 'danger',
      CreatureUnconscious: 'alert',
      PatientAdmitted: 'note',
      InfectionStarted: 'alert',
      NoDressing: 'alert',
      NoMedic: 'alert',
      Frostbitten: 'alert',
      LimbLost: 'alert',
      // T-M6-02: 16 § Registrations (announcements for combat)
      AlertChanged: 'note',
      KillRecorded: 'note',
      AttackResolved: 'note',
      TrapTriggered: 'note',
      CaravanArrived: 'alert',
      CaravanWaiting: 'alert',
      // T-833: 20 § Registrations (a caravan a wagon short).
      CaravanOilLost: 'note',
      CaravanHitAstray: 'alert',
      ImmigrantsWaiting: 'alert',
      // T-1524: 20 § Registrations (old work to sell).
      TraderArtifactShown: 'note',
      RequestMisread: 'note',
      CaravanAtDepot: 'note',
      CaravanDeparted: 'note',
        CaravanLost: 'alert',
        TradeCompleted: 'note',
        TradeMissed: 'alert',
        CaravanLeaving: 'alert',
        DepotGoodsReturned: 'note',
        ReputationChanged: 'note',
        ImmigrantsArrived: 'alert',
        ImmigrationSkipped: 'note',
      TrapJammed: 'alert',
      TrapSpent: 'note',
      // T-1608: 19 § Levers (a pull that moved nothing).
      LeverIdle: 'note',
      CreatureCaged: 'alert',
      // T-M6-16: 18 § Registrations and 24 § Announcements.
      ThreatWarning: 'alert',
      BonecallerWarned: 'alert',
      CaptainArtifactWarned: 'alert',
      CaptainArtifactLeft: 'note',
      RaidArrived: 'danger',
      RaidEnded: 'note',
      ThiefSpotted: 'alert',
      ThiefEscaped: 'alert',
      AmbushSprung: 'danger',
      MonsterSpawned: 'note',
      DeepStirred: 'danger',
      MonsterEmerged: 'danger',
      RestlessRose: 'alert', RestlessNear: 'alert',
      // T-1486: 18 § The revenant.
      RevenantKnown: 'alert', RevenantStirs: 'alert', RevenantRose: 'alert', RevenantFell: 'note', RevenantRested: 'note', RevenantGone: 'note',
      // T-1492: 18 § Mist nights.
      MistGathering: 'alert',
      MistPassed: 'note',
      BogBodySurfaced: 'note',
      MereQuiet: 'note',
      // T-802: 18 § Schedule peril (renown lifts the schedule a peril).
      PerilRose: 'alert',
      // T-504: 18 § Registrations (a raider that lost its nerve; a flight on blood is not announced).
      HostileFled: 'note',
      RamDropped: 'note',
      RamAtFace: 'alert', // T-1579
      // T-823: 18 § Siege breakers, the picklock.
      LockPickHeard: 'alert',
      LockPicked: 'danger',
      // T-824: 18 § Siege breakers, diggers.
      TunnelHeard: 'alert',
      TunnelClose: 'danger',
      TunnelBroke: 'danger',
      RockgnawLoose: 'alert',
      RockgnawGone: 'note',
      EngravingDefaced: 'alert',
      PowderPacking: 'alert',
      PowderFuseLit: 'danger',
      PowderBlown: 'danger',
      PowderMisfired: 'alert',
      PowderDrowned: 'alert',
      // 18 § Siege breakers, ladders and the catapult.
      LadderRaised: 'danger',
      LadderClimbed: 'danger',
      LadderPushed: 'alert',
      LadderDropped: 'note',
      EngineSet: 'danger',
      EngineSmashed: 'alert',
      EngineTaken: 'alert',
      RaidShutOut: 'alert', // T-1563: no way in, each thing wrecked outside, and what was lost
      OutdoorWrecked: 'note',
      YardLost: 'alert', SiegeTalk: 'note',
      RaidersShutIn: 'note', RaidersOffer: 'alert', // T-1751 (an alert or danger by its `what`): raiders shut in on their way home, and what they offer
      // T-M7-10: the rows the system documents name that no earlier task registered.
      // 04 § Player-facing behavior, 05 § Player-facing behavior.
      MistProduced: 'note',
      FireOut: 'note',
      // T-559: 05 § Ice constructions (`IceMelted`, a note, at most once a day).
      IceMelted: 'note',
      // 08 § Player-facing behavior ("A pack of wolves has arrived from the north").
      AnimalSpawned: 'note',
      // 09 § Registrations ("`HuntKill` note … `HuntAbandoned { no_ammo }` alert").
      HuntKill: 'note',
      // `{ no_ammo }` and `{ no_weapon }` alerts, then the `{ escaped }` note (T-1267), the later row.
      HuntAbandoned: 'note',
      // 10 § Registrations ("starving (alert), … title assigned (note), came of age (note),
      // legendary (note)").
      Starving: 'alert',
      TitleAssigned: 'note',
      DwarfBecameAdult: 'note',
      LegendaryReached: 'note',
      FightGivenUp: 'note',
      CraterEntered: 'note',
      RibsEntered: 'note',
      WhimSet: 'note',
      WhimJudged: 'note',
      WhimWaiting: 'note',
      WhimNone: 'note',
      MidwinterOffered: 'alert',
      MidwinterPutOff: 'note',
      MidwinterCalled: 'alert',
      MidwinterFeast: 'alert',
      HarvestOffered: 'alert',
      HarvestBrought: 'note',
      HarvestPlace: 'note',
      HarvestPassed: 'note',
      HarvestCalled: 'alert',
      HarvestEvening: 'alert',
      HarvestLine: 'note',
      TravellerOffered: 'alert',
      TravellerLetIn: 'note',
      TravellerFlaw: 'note',
      TravellerPaid: 'alert',
      TravellerLeft: 'note',
      TravellerWord: 'note',
      TravellerDied: 'note',
      // 28: who comes, an evening and a death are alerts; the last row of a type with several lines stands here.
      GuestCame: 'alert',
      GuestLetIn: 'note',
      GuestLine: 'note',
      GuestFeast: 'alert',
      GuestGone: 'note',
      GuestDied: 'alert',
      // T-469: 25 § Registrations (a mishap's line per kind, the last an alert; the first runecaster).
      Mishap: 'alert',
      FirstRunecaster: 'note',
      // T-473: 25 § Registrations (out of rune; a firebloom that caught one of the caster's own).
      RuneSpent: 'note',
      SpellCast: 'alert',
      // T-471: a masterwork setting.
      StoneSet: 'note',
      // T-475: a shade that came through the call turned.
      SummonTurned: 'danger',
      // T-1493: a raising (a dwarf's, and a caller's first, an alert), its end, and a caller gone.
      Raised: 'note',
      RisenFell: 'note',
      RisenReleased: 'note',
      // 10 § Inspiration: an idea and a finished work are alerts, the rest notes.
      InspirationOffered: 'alert',
      InspirationWaiting: 'note',
      InspirationReady: 'note',
      InspirationLapsed: 'note',
      ArtifactMade: 'alert',
    });
  });

  it('maps events to lines: text from the strings table, dedup with a count, danger pauses and pins', async () => {
    const game = await fortressGame();
    const log = game.fortress.log;
    game.host.setSpeed(2);
    const hematite = registry.table('materials').index('hematite');
    game.fortress.onEvents([{ type: 'VeinFound', material: hematite, tile: 5, finderId: 0 } as never]);
    expect(log.lines[0]?.severity).toBe('note');
    // T-801: a vein with no finder was seen, not dug.
    expect(log.lines[0]?.text).toBe('Hematite has been seen at (5,0,z0).');
    game.fortress.onEvents([{ type: 'VeinFound', material: hematite, tile: 5, finderId: 0 } as never]);
    expect(log.lines).toHaveLength(1);
    expect(lineText(log.lines[0]!, strings)).toMatch(/ ×2$/);
    game.fortress.onEvents([{ type: 'CavernBreached', cavern: 1, tile: 9 } as never]);
    expect(lineText(log.lines[1]!, strings)).toMatch(/^! The pick breaks through\. Here is a cave .+\. Cavern 1 is open at \(\d+,\d+,z\d+\): what lives there can walk in\.$/);
    expect(log.lines[1]?.focus).toBe(9);
    game.host.setSpeed(2);
    const miner = game.host.readers.of<{ list(): number[] }>('10').list()[0];
    game.fortress.onEvents([{ type: 'DeepsilverMined', tile: game.host.readers.map.index(40, 40, 20), minerId: miner } as never]);
    expect(game.host.speed()).toBe(0);
    expect(game.ui.z).toBe(20);
    // T-1812: a great moment, not death's red.
    expect(game.fortress.pinned?.severity).toBe('alert');
    game.render();
    expect(game.textRows().join('\n')).toMatch(/! \S.* has cut the first deepsilver\./);
    // Any key dismisses the pinned line; only the first DeepsilverMined is announced.
    expect(key(game, 'x')).toBe(true);
    expect(game.fortress.pinned).toBeNull();
    game.fortress.onEvents([{ type: 'DeepsilverMined', tile: 1, minerId: 0 } as never]);
    expect(log.lines).toHaveLength(3);
  });

  it('merges only within LOG_DEDUP_TICKS or the same day', () => {
    const log = new AnnouncementLog(strings, registry);
    log.append('note', 'a', 0);
    log.append('note', 'a', LOG_DEDUP_TICKS);
    log.append('note', 'a', TICKS_PER_DAY + 2 * LOG_DEDUP_TICKS + 1);
    expect(log.lines.map((l) => l.count)).toEqual([2, 1]);
  });
});

describe('T-M3-06 announcements: weather and seasons', () => {
  it('WeatherChanged announces storm, snow, heatwave and cold snap only, each with its line; SeasonChanged its season line', async () => {
    const game = await fortressGame();
    const log = new AnnouncementLog(strings, registry);
    log.register(game.host.world.registrations.announcements);
    const readers = game.host.world.readers;
    expect(log.announce({ type: 'WeatherChanged', from: 'clear', to: 'rain' } as never, readers, 1)).toBeNull();
    expect(log.announce({ type: 'WeatherChanged', from: 'rain', to: 'storm' } as never, readers, 2)?.line.text).toBe('A storm rolls in from the west.');
    expect(log.announce({ type: 'WeatherChanged', from: 'clear', to: 'cold_snap' } as never, readers, 3)?.severity).toBe('note');
    // The river line follows outdoor water that froze (06 § Registrations).
    expect(log.announce({ type: 'TileFrozen', tile: 1 } as never, readers, 4)).toBeNull();
    expect(log.announce({ type: 'SeasonChanged', season: 0, year: 2 } as never, readers, 4)?.line.text).toBe('Spring, Year 2. The river runs again.');
    expect(log.announce({ type: 'SeasonChanged', season: 3, year: 1 } as never, readers, 5)?.line.text).toBe('Winter, Year 1.');
  });
});

describe('T-M1-14 UiState save section', () => {
  it('round-trips the saved fields and the log tail', async () => {
    const game = await fortressGame();
    game.fortress.log.append('alert', 'Something.', 3, 7);
    game.ui.panel = 'log';
    const section = game.uiSection();
    expect(section.name).toBe('ui');
    const saved = readJsonSection(section) as SavedUiState;
    expect(saved).toMatchObject({ camX: game.ui.camX, z: game.ui.z, panel: 'log', overlays: ['designations', 'zones'] });
    expect(saved.logTail).toEqual([{ tick: 3, severity: 'alert', text: 'Something.', focus: 7 }]);
    const ui = defaultUiState(0);
    const lines = fromSaved(ui, saved);
    expect(toSaved(ui, lines)).toEqual(saved);
  });

  it('T-685: a merged line keeps its count through a save; a line saved without one loads as x1', () => {
    const log = [
      { tick: 5, severity: 'note' as const, text: 'Stockpile #2 is full', count: 3, focus: 9 },
      { tick: 6, severity: 'alert' as const, text: 'Once.', count: 1 },
    ];
    const saved = toSaved(defaultUiState(0), log);
    expect(saved.logTail).toEqual([
      { tick: 5, severity: 'note', text: 'Stockpile #2 is full', count: 3, focus: 9 },
      { tick: 6, severity: 'alert', text: 'Once.' },
    ]);
    const lines = fromSaved(defaultUiState(0), JSON.parse(JSON.stringify(saved)) as SavedUiState);
    expect(lines.map((l) => l.count)).toEqual([3, 1]);
    expect(lines[0]).toMatchObject({ text: 'Stockpile #2 is full', count: 3, focus: 9 });
  });
});
