/**
 * T-1601: the lines play-test 39 found misleading, each said right: whose caravan is here, a surplus
 * before winter, a room dug from its door, barrels that are all in use, a bed for want of cloth, which
 * room has become grand, what `[e]` does to a zone, and what stands before a wall to smooth.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { JobsReader } from '@systems/jobs';
import { presetFilter } from '@systems/items/stockpiles';
import type { TradeSystem } from '@systems/trade';
import { spawnCaravan } from '@systems/trade/caravan';
import type { WorkshopsReader } from '@systems/workshops';
import { TRADE_CIVILIZATIONS } from '@ui/panels/civilizations';
import { jobBlockText, workshopBlockText } from '@ui/messages';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState, type UiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings } from './ui-fixture';

function setup(seed: string, startTick = 0): { w: TestWorld; f: FortressScreen; ui: UiState } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
  const ui = defaultUiState(Z);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui, submit: (cmd) => { w.submit(cmd); },
    speed: () => 1, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(80, 42, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  return { w, f: new FortressScreen(host, keymap, strings), ui };
}

describe('T-1601 the Civilizations panel', () => {
  it('opens on the people whose caravan is here, and stays where the player leaves it while open', () => {
    const { w, f } = setup('t1601-civ');
    f.openPanel('civilizations');
    const first = f.civilizations.selected;
    f.key(press('c'));
    const ctx = (w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('20'));
    const trade = w.game.world.scheduler.byId('20') as TradeSystem;
    const caravan = spawnCaravan(ctx, 'wildwood', 'n', 0, false, 0, [], w.game.world.rngFor('20'));
    trade.deserialize({ ...trade.serialize(), activeCaravan: caravan }, ctx);
    f.openPanel('civilizations');
    expect(f.civilizations.selected).not.toBe(first);
    expect(f.civilizations.selected).toBe(TRADE_CIVILIZATIONS.indexOf('wildwood'));
  });
});

describe('T-1601 the surplus note before a winter', () => {
  /** Two dwarves with `cured` cured meat, raw meat that rots, and a farm that has borne, six days before winter. */
  function autumn(seed: string, cured: number): string | undefined {
    const { w, f } = setup(seed, (3 * DAYS_PER_SEASON - 10) * TICKS_PER_DAY);
    for (let k = 0; k < 2; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z) });
    const keep = (id: EntityId): void => w.submit({ type: 'ForbidItem', itemId: id, on: true });
    const warm = (x: number): number => { const t = w.index(x, 10, Z); w.forceTemperature(t, 20); return t; };
    w.plantCrop(w.index(30, 30, Z), 'turnip');
    keep(w.spawnItem('raw_meat', 'boar_meat', warm(10), 4));
    keep(w.spawnItem('cured_meat', 'boar_meat', warm(11), cured));
    w.step(4 * TICKS_PER_DAY - TICKS_PER_HOUR);
    w.game.world.onEvents((batch) => f.onEvents(batch));
    w.game.world.emit({ type: 'CropHarvested', tile: w.index(5, 5, Z), species: 'turnip', count: 1, farmerId: 0 });
    w.step(2 * TICKS_PER_HOUR);
    return f.log.lines.find((l) => l.key?.startsWith('announce.rot_surplus'))?.text;
  }

  it('does not say "farm less" of a stock the winter would eat, and does of one that outlasts it', () => {
    expect(autumn('t1601-winter', 30)).toMatch(/: cook it, or keep it in barrels on a Food stockpile\.$/);
    expect(autumn('t1601-winter-long', 200)).toMatch(/: farm less, or cook it/);
  });
});

describe('T-1601 "Jobs are blocked: no path"', () => {
  /** A slow miner in a one-tile hall, and a passage of 60 digs planned from `x` on eastward, a day and two hours on. */
  function planned(seed: string, x: number): string[] {
    const { w, f, ui } = setup(seed);
    const z = Z - 4;
    w.carve(w.index(20, 20, z), TileKind.Floor);
    w.discover(w.index(20, 20, z));
    w.step(1);
    const miner = w.spawnDwarf({ at: w.index(20, 20, z), skills: { mining: 1 } });
    w.setLabor(miner, 'mining');
    const pick = w.spawnItem('pick', 'iron', w.index(20, 20, z));
    w.game.world.services.items!.attachToCarrier(pick, miner);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: Array.from({ length: 60 }, (_, dx) => w.index(x + dx, 20, z)) }).ok).toBe(true);
    w.game.world.onEvents((batch) => f.onEvents(batch));
    w.step(TICKS_PER_DAY + 2 * TICKS_PER_HOUR);
    expect(w.readers.of<JobsReader>('11').list().some((j) => j.blockedReason === 'unreachable')).toBe(true);
    return [...ui.hintsShown];
  }

  it('is not said of a room dug from its door, and is of a dig no other dig leads to', () => {
    expect(planned('t1601-room', 21)).not.toContain('hint_no_path');
    expect(planned('t1601-apart', 24)).toContain('hint_no_path');
  });
});

describe('T-1601 what an order waits for', () => {
  it('a brew with every barrel full says how many are in use', () => {
    const { w, f } = setup('t1601-barrels');
    const still = w.build('still', w.index(15, 15, Z));
    w.spawnItem('plant_food', 'dimcap', w.index(19, 17, Z), 12);
    for (let i = 0; i < 3; i += 1) w.spawnItem('easy_meal', 'dimcap', { containerId: w.spawnItem('barrel', 'pine', w.index(25 + i, 25, Z)) }, 4);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: still, order: { recipeId: 'brew', mode: 'once', remaining: 1, priority: 5 } })).toEqual({ ok: true });
    w.step(10);
    f.openPanel('orders');
    const row = f.orders.rows(f.ctx)[0];
    expect(f.orders.status(f.ctx, row!).short).toBe('waiting for empty barrel (0)');
    const brew = w.readers.of<WorkshopsReader>('12').recipe('brew');
    expect(workshopBlockText(f.ctx, 'waiting for barrel', brew)).toContain('Waiting for an empty barrel (3, all in use)');
  });

  it('a bed held for the kept cloth names the straw bed', () => {
    const { w, f } = setup('t1601-bed');
    w.spawnItem('cloth', 'flax_cloth', w.index(19, 17, Z), 5);
    w.step(1);
    const bed = w.readers.of<WorkshopsReader>('12').recipe('make_bed');
    expect(workshopBlockText(f.ctx, 'cloth_kept', bed)).toBe('Waiting: the last 10 cloth and bandages are kept to bandage wounds (5 cloth in stock). Order Bed (straw) instead, which takes no cloth.');
  });
});

describe('T-1601 zones', () => {
  it('the line of a room that gets better names it', () => {
    const { w, f } = setup('t1601-grand');
    const zone = w.zone('hearth_hall', [w.index(20, 20, Z), w.index(21, 20, Z)]);
    w.step(1);
    f.onEvents([{ type: 'RoomQualityChanged', zoneId: zone, tier: 5 }]);
    expect(f.log.lines.map((l) => l.text).join('\n')).toMatch(/^Hearth hall #1 has become [a-z]+\.$/m);
  });

  it('[e] says that the next drag is the whole new shape, until Esc', () => {
    const { w, f, ui } = setup('t1601-resize');
    const zone = w.zone('hearth_hall', [w.index(20, 20, Z), w.index(21, 20, Z)]);
    w.step(1);
    f.openPanel('zones');
    f.zones.selected = zone;
    const line = 'Hearth hall #1 · drag its whole new shape: what you leave out is given up · [Esc] cancel';
    expect(f.statusRow2(120)).not.toBe(line);
    f.key(press('e'));
    expect(ui.panel).toBe('zones');
    expect(f.statusRow2(120)).toBe(line);
    f.key(press('Esc'));
    expect(f.statusRow2(120)).not.toBe(line);
  });

  it('the Everything preset keeps no refuse and no rot; Refuse and Corpses are presets by themselves', () => {
    // A name every object answers to is no preset.
    expect(presetFilter('constructor')).toBeNull();
    const everything = presetFilter('everything')!;
    expect(everything.allowRot).toBe(false);
    expect(everything.categories.some((c) => c.startsWith('refuse'))).toBe(false);
    expect(everything.categories).toContain('food');
    expect(presetFilter('refuse')!.allowRot).toBe(true);
    expect(presetFilter('corpses')!.categories).toEqual(['refuse/corpse']);
  });
});

describe('T-1601 a wall behind the furniture', () => {
  it('the smoothing job names the chest that stands before its wall', () => {
    const { w, f } = setup('t1601-chest');
    const z = Z - 4;
    // One tile of hall behind a passage: the chest on it takes the only floor before the wall.
    for (let x = 18; x <= 21; x += 1) {
      w.carve(w.index(x, 20, z), TileKind.Floor);
      w.discover(w.index(x, 20, z));
    }
    w.discover(w.index(22, 20, z));
    w.step(1);
    const mason = w.spawnDwarf({ at: w.index(18, 20, z), skills: { masonry: 5 } });
    w.setLabor(mason, 'masonry');
    const wall = w.index(22, 20, z);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'smooth', tiles: [wall] }).ok).toBe(true);
    w.build('chest', w.index(21, 20, z));
    const jobs = w.readers.of<JobsReader>('11');
    const job = () => jobs.list().find((j) => j.target.kind === 'tile' && j.target.ref === wall);
    w.until(() => job()?.blockedReason === 'unreachable', 500);
    expect(jobBlockText(f.ctx, job()!)).toEqual({ short: 'behind a chest', long: 'A chest stands before it at (21,20). Take it down, and build it again when the wall is done.' });
  });
});
