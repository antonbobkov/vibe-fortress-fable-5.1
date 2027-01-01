import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { TICKS_PER_DAY } from '@core/constants';
import type { ReaderSet } from '@core/readers';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine, hintPredicate, type HintFacts } from '@ui/hints';
import { Strings } from '@ui/strings';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';

const base: HintFacts = {
  tick: 0, year: 0, season: 0, day: 0,
  stillMissing: false, drinkLow: false, stockpileMissing: false, groundItems: 0,
  hearthMissing: false, hasDiningHall: false, bedrooms: 0, containersMissing: false,
  fuelBlocked: false, barrelBlocked: false, hunterReady: false, farmRejected: false, harvested: false,
  bareRoomDays: 0, threatWarned: false, seriousWound: false,
  immigrationSkipped: false, raidEnded: false, cageTrapBuilt: false, ramWarned: false, lockPicked: false,
  deepsilverFound: false, magmaSeen: false,
};

const positive: Record<string, Partial<HintFacts>> = {
  hint_dig: { tick: 1 },
  hint_shelter: { year: 1, season: 0, day: 3, squadExists: false },
  hint_predator: { predatorArrived: true },
  hint_predator_open: { predatorNoShelter: true },
  hint_food: { foodShort: true },
  hint_starving: { starving: true },
  hint_mood: { miserableLine: true },
  hint_no_miners: { noMiners: true },
  hint_no_path: { noPath: true },
  hint_haulers: { haulingPressure: true },
  hint_no_room: { roomWanted: true },
  hint_soil: { roomsInSoil: true },
  hint_loot: { lootDraws: true },
  hint_still: { stillMissing: true, drinkLow: true },
  hint_stockpile: { stockpileMissing: true, groundItems: 21 },
  hint_winter: { year: 1, season: 0, day: 20 },
  hint_hearth: { hearthMissing: true, bedrooms: 5 },
  hint_containers: { containersMissing: true },
  hint_barrel: { barrelBlocked: true },
  hint_fuel: { fuelBlocked: true },
  hint_hunter: { hunterReady: true },
  hint_farm: { farmRejected: true },
  hint_seeds: { harvested: true },
  hint_room: { bareRoomDays: 3 },
  hint_alert: { threatWarned: true },
  hint_depot: { year: 1, season: 0, day: 26 },
  hint_hospital: { seriousWound: true },
  hint_immigration: { immigrationSkipped: true },
  hint_gate: { raidEnded: true },
  hint_cage: { cageTrapBuilt: true },
  hint_fortify: { fortificationPlaced: true },
  hint_line_of_fire: { shotIntoHall: true },
  hint_troll: { ramWarned: true },
  hint_siege: { siegeWarned: true },
  hint_picklock: { lockPicked: true },
  hint_thief: { thiefGone: true },
  hint_sapper: { tunnelBroke: true },
  hint_rockgnaw: { rockgnawHeard: true },
  hint_deep: { deepsilverFound: true },
  hint_magma: { magmaSeen: true },
  hint_deep_cavern: { cavernThreeBreached: true },
  hint_glowcap: { glowcapSeeds: true },
  hint_runeforge: { runeforgePlaced: true },
  hint_staff: { runeforgeBuilt: true },
  hint_wand: { channelInStock: true },
  hint_anvil: { anvilWanted: true },
  hint_dry_land: { year: 1, season: 0, day: 6, fewTrees: true },
  hint_master: { noHandAtACraft: true },
  hint_inspiration: { inspired: true },
  hint_inspiration_yes: { ideaHeld: true },
  hint_sanctum: { sanctumExists: true },
  hint_rune_metal: { runecasterExists: true },
  hint_draught: { draughtInStock: true },
  hint_herbs_eaten: { herbsEaten: true },
  hint_cellar: { cellarFailing: true },
  hint_pallet: { palletMaterials: true },
  hint_straw: { bedsWaitForCloth: true },
  hint_rack: { rackBuilt: true },
  hint_pyre: { deadInTheOpen: true },
  hint_powder_fire: { powderNearFire: true },
  hint_hive: { hiveShort: true },
  hint_skylight: { skylightBuilt: true },
  hint_spider_ranch: { spiderRanch: true },
  hint_rot: { foodStale: true },
  hint_breach: { cavernBreached: true },
  hint_panel_letters: { panelLetterShadowed: true },
  hint_paused: { pausedOrder: true },
  hint_water: { waterLetIn: true },
  hint_cap: { populationCapped: true },
  hint_glowcap_patch: { glowcapPatch: true },
  hint_web: { webSeen: true },
  hint_quality: { qualityMade: true },
  hint_walk_beds: { walkBeds: true },
  hint_walk_food: { walkFood: true },
  hint_study: { studyList: true },
  hint_study_done: { studyDone: true },
  hint_brought: { workshopBrought: true },
  hint_named_captain: { captainNamed: true },
  hint_stone: { stoneMissing: true },
  hint_ore: { oreMissing: true },
  hint_ore_sign: { oreNoticed: true },
  hint_shallow_farm: { shallowFarm: true },
  hint_butcher_unknown: { butcherUnknown: true },
  hint_thane: { thaneVacant: true },
  hint_artifact: { artifactGained: true },
  hint_born: { youngBorn: true },
  hint_carving: { carvingMade: true },
};

describe('T-M4-16 year-one hints', () => {
  it('has an exact positive and negative predicate fixture for every authored hint', () => {
    const rows = contentRegistry().table('hints').ids();
    expect(rows).toHaveLength(87);
    expect(rows.slice().sort()).toEqual(Object.keys(positive).sort());
    for (const id of rows) {
      expect(hintPredicate(id, base), `${id} baseline`).toBe(false);
      expect(hintPredicate(id, { ...base, ...positive[id] }), `${id} trigger`).toBe(true);
    }
    expect(hintPredicate('hint_still', { ...base, stillMissing: true })).toBe(false);
    expect(hintPredicate('hint_stockpile', { ...base, stockpileMissing: true, groundItems: 20 })).toBe(false);
    expect(hintPredicate('hint_depot', { ...base, year: 2, season: 0, day: 26 })).toBe(false);
  });

  it('shows once as a lamp-prefixed note, honours the setting, and survives the ui save', () => {
    const registry = contentRegistry();
    const ui = defaultUiState(32);
    const log = new AnnouncementLog(new Strings(registry), registry);
    const hints = new HintEngine(registry, ui, log);
    expect(hints.registered).toHaveLength(87);
    expect(hints.show('hint_dig', 1, false)).toBe(false);
    expect(ui.hintsShown).toEqual([]);
    expect(hints.show('hint_dig', 1)).toBe(true);
    expect(hints.show('hint_dig', 2)).toBe(false);
    expect(log.lines).toHaveLength(1);
    expect(log.lines[0]).toMatchObject({ severity: 'note', tick: 1 });
    expect(log.lines[0]?.text.startsWith('☼ ')).toBe(true);
    ui.hintPending.push('hint_seeds');
    ui.hintBareSince.push([7, 3 * TICKS_PER_DAY]);
    const saved = toSaved(ui, log.lines);
    const restored = defaultUiState(0);
    fromSaved(restored, saved);
    expect(restored.hintsShown).toEqual(['hint_dig']);
    expect(restored.hintPending).toEqual(['hint_seeds']);
    expect(restored.hintBareSince).toEqual([[7, 3 * TICKS_PER_DAY]]);
    expect(new HintEngine(registry, restored, log).show('hint_dig', 3)).toBe(false);
  });

  it('D-145: starts the bare-bedroom clock at first hourly observation and waits three days', () => {
    const registry = contentRegistry();
    const ui = defaultUiState(32);
    const log = new AnnouncementLog(new Strings(registry), registry);
    const hints = new HintEngine(registry, ui, log);
    let tick = 0;
    const readers = {
      calendar: { get tick() { return tick; }, hour: 0, dayOfSeason: 1, season: 0, year: 1 },
      map: { w: 1, h: 1, d: 1, designationAt: () => 0 },
      has: (id: string) => id === '14',
      of: () => ({ zonesOfType: (type: string) => type === 'bedroom' ? [7] : [], byType: () => [], byTag: () => [],
        room: () => ({ tier: 0 }), hearth: () => 0, depots: () => [], zone: () => undefined }),
      entities: { with: () => [] },
    } as unknown as ReaderSet;
    const hour = [{ type: 'HourPassed', hour: 0 }] as never;
    hints.onEvents(hour, readers);
    expect(ui.hintBareSince).toEqual([[7, 0]]);
    tick = 3 * TICKS_PER_DAY - 1;
    hints.onEvents(hour, readers);
    expect(ui.hintsShown).not.toContain('hint_room');
    tick = 3 * TICKS_PER_DAY;
    hints.onEvents(hour, readers);
    expect(ui.hintsShown).toContain('hint_room');
  });
});
