/**
 * Play-test 36, lines that misled: each says now what is so. The no-path help of a dig planned inside the
 * hill (`panels.md` § Jobs), the ripe count of a farm plot (§ Zones), the bandits' row (§ Threats), a
 * caravan packing up (20 § The session), a study's trial in the Units list (10), a workshop and a recipe
 * still to work out (12 § Studies), steel's flux stone (12 § Operation), and two hints (24 § Hints).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import type { ReaderSet } from '@core/readers';
import type { GameEvent } from '@core/events';
import { computeLayout } from '@render/cellbuffer';
import { attacksFromRange } from '@systems/combat/threats';
import type { JobsReader } from '@systems/jobs';
import type { TerrainReader } from '@systems/terrain';
import type { ThreatsReader } from '@systems/threats';
import type { TradeReader } from '@systems/trade';
import { AnnouncementLog } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { jobBlockText, sourceOf, tradeBlocked, workshopBlockText } from '@ui/messages';
import { drawThreatsPanel, ThreatsPanel } from '@ui/panels/threats';
import { activityLabel } from '@ui/panels/units';
import { drawZonesPanel } from '@ui/panels/zones';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, registry, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

function setup(seed: string, startDay = 60) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: startDay * TICKS_PER_DAY });
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (cmd) => w.submit(cmd),
    speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
    layout: () => computeLayout(120, 60, true), precondition: () => true,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements,
    now: () => 1000, confirm: (_id, _params, reply) => reply(true),
  };
  return { w, screen: new FortressScreen(host, keymap, strings) };
}

/** The world's readers with some of one reader's methods replaced. */
function withReader(readers: ReaderSet, id: string, over: object): ReaderSet {
  const changed = { ...readers.of<object>(id), ...over };
  return new Proxy(readers, { get: (target, key) => key === 'of' ? (of: string) => of === id ? changed : target.of(of) : Reflect.get(target, key) as unknown }) as ReaderSet;
}

describe('play-test 36: lines that say what is so', () => {
  it('a dig planned inside the hill is told of the rock round it, not to build a floor', () => {
    const { w, screen } = setup('pt36-rock');
    const at = w.index(20, 20, z - 3);
    for (let y = 19; y <= 21; y += 1) for (let x = 19; x <= 21; x += 1) w.discover(w.index(x, y, z - 3));
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [at], priority: 5 }).ok).toBe(true);
    const jobs = w.readers.of<JobsReader>('11');
    w.until(() => jobs.list().length > 0, 200);
    const job = jobs.list()[0];
    expect(job).toBeDefined();
    if (job === undefined) return;
    expect(jobBlockText(screen.ctx, { ...job, blockedReason: 'unreachable' }).long)
      .toBe('No path: undug rock all round it. Dig to it from an open side, or cut a stair to its level.');
  });

  it('a crop in its last stage is growing until that stage has run out', () => {
    const { w, screen } = setup('pt36-ripe');
    const tiles = [w.index(20, 20, z), w.index(21, 20, z), w.index(22, 20, z)];
    screen.zones.selected = w.zone('farm_plot', tiles);
    const text = (): string => {
      const s = surface(36, 40);
      drawZonesPanel(s, { col: 0, row: 0, cols: 36, rows: 40 }, screen.zones, screen.ctx);
      return s.lines().map((line) => line.trim()).join(' ').replace(/ +/g, ' ');
    };
    const crops = tiles.map((t) => w.plantCrop(t, 'barley', 3));
    expect(text()).toContain('3 growing · 0 ripe · 0 empty');
    const crop = w.game.world.entities.get(crops[0] ?? 0, C.Crop);
    if (crop !== undefined) crop.growth = 1_000_000_000;
    expect(text()).toContain('2 growing · 1 ripe · 0 empty');
  });

  it('the Threats panel says from when bandits come, while the Hillfolk think little of the hall', () => {
    const { w, screen } = setup('pt36-bandits');
    const rows = (reputation: number): string[] => {
      const threats = withReader(w.readers, '18', { schedulePreview: () => ({ ...w.readers.of<ThreatsReader>('18').schedulePreview(), bandits: { season: 'autumn', year: 1 } }) });
      // A region of peril 0 has no row for them (T-1570).
      const region = withReader(threats, '03', { spec: () => ({ ...w.readers.of<TerrainReader>('03').spec(), peril: 2 }) });
      const readers = withReader(region, '20', { reputation: () => reputation });
      const s = surface(60, 40);
      drawThreatsPanel(s, { col: 0, row: 0, cols: 60, rows: 40 }, new ThreatsPanel(), { ...screen.ctx, readers });
      return s.lines().map((line) => line.trim());
    };
    expect(rows(0)).toContain('Bandits from Autumn, Y1');
    expect(rows(50).some((line) => line.startsWith('Bandits'))).toBe(false);
  });

  it('a caravan that packs or walks off is leaving, not on its way', () => {
    const { w, screen } = setup('pt36-caravan');
    const depot = w.build('trade_depot', w.index(20, 20, z), 'granite');
    for (const state of ['pack', 'leave']) {
      const ctx = { ...screen.ctx, readers: withReader(w.readers, '20', { activeCaravan: () => ({ civ: 'hillfolk', state, daysRemaining: 0 }) } satisfies Partial<TradeReader>) };
      expect(tradeBlocked(ctx, depot)).toBe('The Hillfolk caravan is leaving: its trading days here are over.');
    }
  });

  it("a study's trial goes by its study in the Units list", () => {
    const { w, screen } = setup('pt36-trial');
    const id = w.spawnDwarf({ at: w.index(20, 20, z) });
    const studies = registry.table<{ id: string; workshop?: string }>('studies');
    const study = studies.ids().find((row) => studies.byId(row)?.workshop === 'kiln') ?? '';
    const readers = withReader(withReader(w.readers, '10', { activityText: () => 'Craft (recipe)' }), '11', { forWorker: () => ({ data: { recipe: `study:${study}` } }) });
    expect(activityLabel({ ...screen.ctx, readers }, id)).toBe('Working out: kiln');
  });

  it('a good made only after a study names it, and an order at an unknown workshop says where it is studied', () => {
    const { w, screen } = setup('pt36-study');
    w.studies();
    w.build('carpenter', w.index(20, 20, z), 'granite');
    expect(sourceOf(screen.ctx, ['chest']).where).toContain("a carpenter's workshop (work out Fittings first)");
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: 0, order: { recipeId: 'forge_spear', mode: 'once', count: 1 } })).toMatchObject({ ok: true });
    const row = screen.orders.rows(screen.ctx)[0];
    expect(row).toBeDefined();
    if (row === undefined) return;
    expect(screen.orders.status(screen.ctx, row).long).toBe("The forge is not worked out yet: it is studied at the mason's workshop.");
  });

  it('steel waits for flux stone, not for any stone', () => {
    const { w, screen } = setup('pt36-flux');
    const smelter = w.build('smelter', w.index(20, 20, z), 'granite');
    w.spawnItem('raw_stone', 'granite', w.index(24, 20, z), 5);
    w.spawnItem('bar', 'iron', w.index(25, 20, z), 2);
    w.spawnItem('bar', 'charcoal', w.index(26, 20, z), 4);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: smelter, order: { recipeId: 'alloy_steel', mode: 'once', count: 1 } })).toMatchObject({ ok: true });
    const row = screen.orders.rows(screen.ctx)[0];
    if (row === undefined) throw new Error('no order row');
    expect(screen.orders.status(screen.ctx, row).short).toBe('waiting for flux stone (0)');
    const recipe = w.workshops.operator.recipe('alloy_steel');
    expect(workshopBlockText(screen.ctx, 'waiting for raw_stone', recipe))
      .toBe('Waiting for flux stone (0 available) — it is chalk, dolomite, limestone or marble; steel can be made with bone ash or shell instead');
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const idle: GameEvent = { type: 'WorkshopBlocked', workshopId: smelter, reason: 'missing_input', input: 'raw_stone' };
    expect(log.announce(idle, w.readers, 1)?.line.text).toBe('Smelter #1 is idle: no flux stone for its make steel order.');
  });

  it('a hall with no dwarf left is not told to turn mining on', () => {
    const { w } = setup('pt36-silent');
    const id = w.spawnDwarf({ at: w.index(20, 20, z) });
    expect(w.game.world.applyCommand({ type: 'SetLabor', dwarfId: id, labor: 'mining', on: false }).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'dig', tiles: [w.index(20, 20, z - 1)], priority: 5 }).ok).toBe(true);
    const shown = (readers: ReaderSet): readonly string[] => {
      const ui = defaultUiState(z);
      new HintEngine(w.game.registry, ui, new AnnouncementLog(strings, w.game.registry)).onEvents([{ type: 'HourPassed', hour: 0 }], readers);
      return ui.hintsShown;
    };
    expect(shown(w.readers)).toContain('hint_no_miners');
    w.game.world.entities.destroy(id);
    expect(shown(w.readers)).not.toContain('hint_no_miners');
  });

  it('a dwarf shot under the open sky brings no hint of shots into the halls; one shot indoors does', () => {
    const { w } = setup('pt36-shot');
    w.digRoom(18, 18, z - 3, 8, 4);
    const archer = (level: number): number => {
      const at = w.index(24, 20, level);
      const id = w.spawnCreature('gloam_archer', at, 'hostile:gloam');
      const bow = w.spawnItem('bow', 'oak', at);
      w.game.world.services.items!.attachToCarrier(bow, id);
      w.game.world.entities.add(id, C.Equipment, {
        weapon: bow, shield: 0, quiver: 0,
        armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 }, clothing: { body: 0, legs: 0, feet: 0, over: 0 },
      });
      return id;
    };
    const shown = (level: number): readonly string[] => {
      const ui = defaultUiState(z);
      const attacker = archer(level);
      const defender = w.spawnDwarf({ at: w.index(20, 20, level) });
      expect(attacksFromRange(w.game.world.entities, w.game.registry, attacker)).toBe(true);
      new HintEngine(w.game.registry, ui, new AnnouncementLog(strings, w.game.registry))
        .onEvents([{ type: 'AttackResolved', attackerId: attacker, defenderId: defender, outcome: 'hit' }], w.readers);
      return [...ui.hintPending, ...ui.hintsShown];
    };
    expect(shown(z)).not.toContain('hint_line_of_fire');
    expect(shown(z - 3)).toContain('hint_line_of_fire');
  });
});
