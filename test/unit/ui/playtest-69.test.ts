/** Play-test 69: what a newcomer's second year was told wrongly, or was not told. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { Command } from '@core/commands';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { computeLayout } from '@render/cellbuffer';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { TerrainSystem } from '@systems/terrain';
import { AnnouncementLog } from '@ui/announcements';
import { sceneWords } from '@ui/carvings';
import { noOreYet } from '@ui/ore-hint';
import type { PanelContext } from '@ui/panels/context';
import { OrdersPanel } from '@ui/panels/orders';
import { ZoneTool } from '@ui/panels/zones';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { SendSortieScreen } from '@ui/screens/send_sortie';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { campHall } from '../sorties/camp-hall';
import { keymap, registry, strings, surface } from './ui-fixture';

const world = (seed: string): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

describe('play-test 69', () => {
  it('Remove over a workshop, built or only planned, says how that is taken away', () => {
    const w = world('p69-remove');
    const sent: Command[] = [];
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => { sent.push(cmd); w.submit(cmd); },
      speed: () => 0, setSpeed: () => {}, pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {},
      layout: () => computeLayout(80, 42, true), precondition: () => false, registeredPanels: () => [], announcements: () => w.game.world.registrations.announcements, now: () => 0,
    };
    w.build('craftdwarf', w.index(20, 20, Z));
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'mason', origin: w.index(30, 20, Z), orientation: 0 })).toEqual({ ok: true });
    w.step(1);
    const screen = new FortressScreen(host, keymap, strings);
    screen.openPanel('designate');
    screen.tool.choose('x');
    const say = (x: number, y: number): string => { expect(screen.commit({ x, y, z: Z }, { x, y, z: Z })).toEqual([]); return screen.statusRow2(); };
    expect(say(20, 20)).toBe("Remove takes down built walls, floors and stairs only. For Craftsdwarf's workshop #1: click it, then [x].");
    expect(say(30, 20)).toContain("For Mason's workshop #1: click it, then [x].");
    expect(say(40, 20)).toBe('No construction here to remove.');
    expect(sent).toEqual([]);
  });

  it('the Zones filter finds a bedroom by who sleeps in it, and by "thane"', () => {
    const w = world('p69-bedroom');
    const thane = w.spawnDwarf({ at: w.index(12, 16, Z), name: 'Njal Coalbrook' });
    const other = w.spawnDwarf({ at: w.index(13, 16, Z), name: 'Brida Ambertongue' });
    w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' });
    for (const [x, owner] of [[20, other], [30, thane]] as const) {
      const tiles: TileIndex[] = [];
      for (let k = 0; k < 9; k += 1) tiles.push(w.index(x + (k % 3), 20 + Math.floor(k / 3), Z));
      w.build('bed', tiles[4] as TileIndex, 'oak');
      const known = new Set(w.readers.of<BuildingsReader>('14').zonesOfType('bedroom'));
      expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'bedroom', tiles })).toEqual({ ok: true });
      const zoneId = w.readers.of<BuildingsReader>('14').zonesOfType('bedroom').find((id) => !known.has(id)) as EntityId;
      expect(w.game.world.applyCommand({ type: 'AssignRoom', zoneId, dwarfId: owner })).toEqual({ ok: true });
    }
    const b = w.readers.of<BuildingsReader>('14');
    const ctx = { readers: w.readers, registry: w.game.registry, strings } as unknown as PanelContext;
    const tool = new ZoneTool();
    const kept = (text: string): EntityId[] => { tool.filter.value = text; return tool.list(ctx); };
    expect(kept('thane')).toEqual([b.bedroomOf(thane)]);
    expect(kept('njal')).toEqual([b.bedroomOf(thane)]);
    expect(kept('brida')).toEqual([b.bedroomOf(other)]);
    expect(kept('bedroom')).toHaveLength(2);
  });

  it('a wish met while the Thane is away with a raid does not say that the Thane has seen it', () => {
    const w = world('p69-away');
    const thane = w.spawnDwarf({ at: w.index(12, 16, Z), name: 'Njal Coalbrook' });
    const torunn = w.spawnDwarf({ at: w.index(14, 16, Z), name: 'Torunn Brightshield' });
    const itemId = w.spawnItem('amulet', 'granite', w.index(20, 22, Z));
    w.step(1);
    const met = { type: 'WhimJudged', thaneId: thane, whimId: 'whim_superior', met: true, itemId, byId: torunn } as unknown as GameEvent;
    const told = (): string => {
      const log = new AnnouncementLog(strings, w.game.registry);
      log.register(w.game.world.registrations.announcements);
      return log.announce(met, w.readers, w.tick)?.line.text ?? '';
    };
    expect(told()).toContain("The Thane has seen Torunn's");
    w.readers.of<DwarvesReader>('10').away = () => [thane];
    expect(told()).toMatch(/^Torunn's .*amulet is what the Thane wished for: the wish was met\.$/);
  });

  it('a carving of what a thief took does not count rotten food or cloth', () => {
    const goods = (what: string, n: number): unknown => sceneWords(registry, strings, { k: 'thief', t: 0, what, n }, 'Ragna')['goods'];
    expect(goods('rotten', 20)).toBe('a lot of rotten food');
    expect(goods('rotten', 1)).toBe('some rotten food');
    expect(goods('cloth', 3)).toBe('a lot of cloth');
    expect(goods('table', 1)).toBe('a table');
    expect(goods('table', 2)).toBe('two tables');
  });

  it('an order for any workshop that waits behind one given at the workshop says that such an order goes first', () => {
    const w = new TestWorld({ seed: 'p69-own', world: 'flat-test', embark: 'none' });
    const shop = w.build('carpenter', w.index(15, 15, Z));
    w.spawnDwarf({ at: w.index(18, 20, Z), ageYears: 30 });
    w.spawnItem('log', 'oak', w.index(17, 18, Z), 200);
    w.spawnItem('drink', 'ale', w.index(14, 18, Z), 200);
    w.spawnItem('plant_food', 'dimcap', w.index(11, 18, Z), 200);
    w.step(1);
    const order = (workshopId: number, o: Record<string, unknown>): void => { expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId, order: { mode: 'once', ...o } })).toEqual({ ok: true }); };
    order(shop, { recipeId: 'make_barrel', remaining: 200, priority: 5 });
    order(0, { recipeId: 'make_chair_wood', remaining: 6, priority: 5 });
    w.step(2 * TICKS_PER_DAY);
    const ctx = { readers: w.readers, registry: w.game.registry, strings, submit: () => undefined } as unknown as PanelContext;
    const panel = new OrdersPanel();
    const row = panel.rows(ctx).find((r) => r.kind === 'live' && r.entry.workshopId === 0)!;
    expect(panel.status(ctx, row)?.long).toMatch(/^Has waited \d+ days?, behind .*Barrel\. At the same priority, an order given at the workshop goes first\.$/i);
  }, 120_000);

  it('a boulder of iron ore on the grass does not keep the word on how to look for ore', () => {
    const w = new TestWorld({ seed: 'p69-boulder', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    (w.game.terrain as TerrainSystem).core.rockDug = true;
    expect(noOreYet(w.readers, w.game.registry)).toBe(true);
    const at = w.index(17, 19, Z);
    const limonite = registry.table('materials').index('limonite');
    w.map.setKind(at, TileKind.Boulder, limonite);
    w.discover(at);
    expect(noOreYet(w.readers, w.game.registry)).toBe(true);
    // Seen in a wall, it is a vein.
    w.map.setKind(at, TileKind.Wall, limonite);
    expect(noOreYet(w.readers, w.game.registry)).toBe(false);
  });

  it('the raid page says "no body armor" of one who may well wear a helm', () => {
    const h = campHall();
    const it = new SendSortieScreen({ ...h.words(), submit: () => undefined, back: () => undefined, sent: () => undefined, confirm: () => undefined, reckoner: { look: () => null } as never }, h.camp('goblin_camp'));
    const { entities } = h.w.game.world;
    for (const id of h.w.readers.of<DwarvesReader>('10').list()) {
      const worn = entities.get(id, C.Equipment);
      if (worn !== undefined) entities.add(id, C.Equipment, { ...worn, armor: { ...worn.armor, body: 0 } } as never);
    }
    const s = surface(170, 60);
    it.draw(s);
    expect(s.lines().join('\n')).toContain('no body armor');
  }, 300_000);
});
