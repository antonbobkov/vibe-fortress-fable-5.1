/**
 * T-1795: a miner who digs in rock near a vein nobody has seen notices it, says what it is and which way it lies, and
 * marks the spot (`03` § Discovery, ore signs); the line, the map's mark, Look and the hints of a first search (`24`).
 */
import { describe, expect, it } from 'vitest';
import { Compositor } from '@render/compositor';
import { Palette } from '@render/palette';
import { GLYPH_ORE_SIGN } from '@render/glyphs';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import type { TerrainReader, TerrainSystem } from '@systems/terrain';
import type { ItemsReader } from '@systems/items';
import type { WorkshopsReader } from '@systems/workshops/reader';
import { ORE_SIGN_REST, ORE_SIGN_REST_OTHER } from '@systems/terrain/constants';
import { noticeOre, oreSignReach } from '@systems/terrain/ore-signs';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { HintEngine } from '@ui/hints';
import { noOreYet, oreSignWords } from '@ui/ore-hint';
import { defaultUiState } from '@ui/ui-state';
import { onlyMiner, stairShaft } from '../../scenarios/m1-helpers';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from '../ui/ui-fixture';

const Z = 26;

function setup(): { w: TestWorld; core: TerrainSystem['core']; vein(material: string, x: number, y: number, z: number, n?: number): TileIndex[]; cut(x: number, y: number, z: number): TileIndex } {
  const w = new TestWorld({ seed: 't1795', world: 'flat-test', embark: 'default', surfaceWildlife: 'none' });
  const core = (w.game.terrain as TerrainSystem).core;
  // The test map's rock is plain granite, and unseen.
  for (let i = 0; i < 31 * w.map.w * w.map.h; i += 1) if (w.map.kindAt(i) === TileKind.Wall) w.map.setFlag(i, TileFlag.Discovered, false);
  const vein = (material: string, x: number, y: number, z: number, n = 6): TileIndex[] => Array.from({ length: n }, (_, k) => {
    const t = w.index(x + k, y, z);
    w.map.setKind(t, TileKind.Wall, registry.table('materials').index(material));
    return t;
  });
  const cut = (x: number, y: number, z: number): TileIndex => {
    const t = w.index(x, y, z);
    w.map.setKind(t, TileKind.Floor, registry.table('materials').index('granite'));
    core.discoverAround(t);
    return t;
  };
  return { w, core, vein, cut };
}

describe('T-1795 ore signs', () => {
  it('a miner reaches farther with skill, and to fourteen tiles at the most', () => {
    expect([0, 5, 10, 20].map(oreSignReach)).toEqual([8, 10, 13, 14]);
  });

  it('a vein is told of by its side and level, once more with its tiles from near by, and then no more', () => {
    const { core, vein, cut } = setup();
    vein('hematite', 40, 40, Z - 3);
    expect(noticeOre(core, cut(28, 40, Z), 5, 0)).toBeNull();
    expect(noticeOre(core, cut(30, 40, Z), 5, 100)).toMatchObject({ plain: false, to: core.host.map.index(40, 40, Z - 3) });
    expect(noticeOre(core, cut(33, 40, Z), 5, 200)).toBeNull();
    // Within three tiles, rest or no rest: the mark moves there.
    const near = cut(37, 40, Z - 1);
    expect(noticeOre(core, near, 5, 300)).toMatchObject({ plain: true, tile: near });
    expect(core.oreSigns).toHaveLength(1);
    expect(noticeOre(core, cut(37, 41, Z - 1), 5, 400)).toBeNull();
  });

  it('gems and other ores are for a proficient miner, who counts the tiles at once; deepsilver nobody notices', () => {
    const { core, vein, cut } = setup();
    vein('cassiterite', 44, 40, Z);
    vein('deepsilver_ore', 40, 44, Z);
    const at = cut(40, 40, Z);
    expect(noticeOre(core, at, 9, 0)).toBeNull();
    expect(noticeOre(core, at, 10, 0)).toMatchObject({ plain: true, to: core.host.map.index(44, 40, Z) });
    expect(noticeOre(core, at, 20, ORE_SIGN_REST_OTHER)).toBeNull();
  });

  it('many veins at once are told one by one, iron and copper first, with a rest between', () => {
    const { core, vein, cut } = setup();
    vein('galena', 42, 40, Z);
    vein('malachite', 40, 46, Z);
    vein('hematite', 40, 33, Z);
    const at = cut(40, 40, Z);
    const told = (tick: number): string => { const s = noticeOre(core, at, 12, tick); return s === null ? '' : core.host.facts.materialId(core.host.map.materialAt(s.to)); };
    expect(told(0)).toBe('malachite');
    expect(told(ORE_SIGN_REST - 1)).toBe('');
    expect(told(ORE_SIGN_REST)).toBe('hematite');
    expect(told(2 * ORE_SIGN_REST)).toBe('');
    expect(told(ORE_SIGN_REST + ORE_SIGN_REST_OTHER)).toBe('galena');
  });

  it('T-1811: an ore an order waits for is told of by any miner, as iron is, for as long as it waits', () => {
    const { w, core, vein, cut } = setup();
    vein('cassiterite', 47, 40, Z);
    vein('galena', 40, 43, Z);
    const at = cut(40, 40, Z);
    const waited = (): ReadonlySet<number> => w.readers.of<WorkshopsReader>('12').waitedMaterials();
    const index = (id: string): number => registry.table('materials').index(id);
    expect(noticeOre(core, at, 0, 0, waited)).toBeNull();
    const order = { type: 'AddWorkOrder', workshopId: 0, order: { recipeId: 'alloy_bronze', mode: 'maintain', threshold: 4, priority: 5 } };
    expect(w.game.world.applyCommand(order as never)).toMatchObject({ ok: true });
    // Bronze takes copper and tin, and tin its ore: the hall has none of them.
    expect(['tin', 'cassiterite', 'copper', 'galena'].map((id) => waited().has(index(id)))).toEqual([true, true, true, false]);
    w.spawnItem('ore', 'cassiterite', at, 5);
    w.step(1);
    expect(['tin', 'cassiterite'].map((id) => waited().has(index(id)))).toEqual([true, false]);
    for (const id of w.readers.of<ItemsReader>('13').ofTypes([registry.table('items').index('ore')])) w.items.destroy(id, 'test');
    expect(waited().has(index('cassiterite'))).toBe(true);
    expect(noticeOre(core, at, 0, 0, waited)).toMatchObject({ plain: false, to: w.index(47, 40, Z) });
    const o = oreSignWords(registry, strings, { material: index('cassiterite'), dx: 7, dy: 0, dz: 0, plain: false, z: Z });
    expect(o.Ore).toBe('Cassiterite, an ore of tin');
  });

  it('no word on a vein already seen, on a crumb, or on one behind water or open air', () => {
    const { w, core, vein, cut } = setup();
    const seen = vein('hematite', 44, 40, Z);
    core.discover(seen[3]!);
    vein('hematite', 40, 44, Z, 2);
    vein('malachite', 34, 38, Z);
    for (let y = 30; y <= 46; y += 1) for (let z = Z - 9; z <= Z + 3; z += 1) w.map.setKind(w.index(39 + 1, y, z), TileKind.Wall, registry.table('materials').index('granite'));
    const at = cut(42, 38, Z);
    // A shaft of water stands between, as wide as every way there.
    for (const x of [40, 41]) for (let y = 36; y <= 40; y += 1) for (let z = Z - 2; z <= Z + 2; z += 1) w.setFluid(w.index(x, y, z), 7);
    expect(noticeOre(core, at, 5, 0)).toBeNull();
    for (const x of [40, 41]) for (let y = 36; y <= 40; y += 1) for (let z = Z - 2; z <= Z + 2; z += 1) w.setFluid(w.index(x, y, z), 0);
    expect(noticeOre(core, at, 5, 0)).not.toBeNull();
  });

  it('a dig says it, marks the floor on both maps and in Look, and the mark goes when the vein is seen; a save keeps it', () => {
    const { w, core, vein } = setup();
    stairShaft(w, 48, 12, 32, Z);
    const miner = onlyMiner(w);
    for (let i = 0; i < 31 * w.map.w * w.map.h; i += 1) if (w.map.kindAt(i) === TileKind.Wall && w.map.zOf(i) < Z - 1) w.map.setFlag(i, TileFlag.Discovered, false);
    const ore = vein('hematite', 53, 12, Z - 4);
    const terrain = w.game.terrain as TerrainSystem;
    expect(terrain.serialize().oreSigns).toBeUndefined();
    const at = w.index(49, 12, Z);
    w.game.world.applyCommand({ type: 'Designate', tiles: [at], kind: 'dig', priority: 9 });
    w.until(() => w.events('OreNoticed').length > 0, 4000);
    const event = w.events('OreNoticed')[0] as GameEvent;
    expect(event).toMatchObject({ material: 'hematite', tile: at, dx: 4, dy: 0, dz: -4 });
    expect(typeof miner).not.toBe('undefined');
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const line = lineText(log.announce(event, w.readers, w.tick)!.line, strings);
    expect(line).toMatch(/^.+: "Hematite, an ore of iron, somewhere to the east, 4 levels down, as deep as the caverns\. There is rust in the cracks\." The spot is marked\.$/);
    const reader = w.readers.of<TerrainReader>('03');
    expect(reader.oreSigns()).toMatchObject([{ tile: at, dx: 4, dz: -4, plain: false }]);
    const glyph = (): number => {
      const c = new Compositor({ registry: w.game.registry, palette: new Palette(w.game.registry) });
      c.compose(w.readers, { camX: 45, camY: 8, z: Z, sidebarOpen: false, cursor: null }, 20, 12);
      return c.scene.oreSign(at);
    };
    expect(glyph()).toBe(registry.table('materials').index('hematite'));
    expect(GLYPH_ORE_SIGN).toBe(156);
    const saved = terrain.serialize();
    terrain.deserialize({ ...saved, oreSigns: undefined } as never, undefined as never);
    expect(reader.oreSigns()).toEqual([]);
    terrain.deserialize(saved, undefined as never);
    expect(terrain.serialize().oreSigns).toEqual(saved.oreSigns);
    core.discover(ore[0]!);
    w.step(1);
    expect(reader.oreSigns()).toEqual([]);
    expect(core.oreSigns).toHaveLength(1);
    expect(glyph()).toBe(0);
  });

  it('the words: straight down, on the level, the tiles of a near one, a gem', () => {
    const say = (material: string, dx: number, dy: number, dz: number, plain: boolean): string => {
      const o = oreSignWords(registry, strings, { material: registry.table('materials').index(material), dx, dy, dz, plain, z: 30 });
      return `${o.sign}. ${o.Ore}, ${o.where}.`;
    };
    expect(say('hematite', 0, 0, -7, false)).toBe('There is rust in the cracks. Hematite, an ore of iron, right under this spot, 7 levels down.');
    expect(say('malachite', 3, -2, 0, true)).toBe('The rock is green all over here. Malachite, an ore of copper, 3 tiles to the east and 2 to the north, on this level.');
    // Play-test 65: this was told as "12 tiles to the west", and a tunnel due west went by it six rows off.
    expect(say('native_copper', -12, 6, 3, true)).toBe('There is a green crust on the rock. Native copper, an ore of copper, 12 tiles to the west and 6 to the south, 3 levels up.');
    expect(say('native_copper', -12, 6, 3, false)).toContain('somewhere to the west, 3 levels up');
    expect(say('malachite', -1, 0, -9, true)).toBe('There is a green crust on the rock. Malachite, an ore of copper, 1 tile to the west, 9 levels down, as deep as the caverns.');
    expect(say('ruby', 0, 6, 1, true)).toMatch(/^Something glitters in the rubble\. .+, 6 tiles to the south, 1 level up\.$/);
  });

  it('the hints of a first search: how to look, for a hall that has dug and has none; and how to follow the first word', () => {
    const { w, core, vein, cut } = setup();
    const ui = defaultUiState(Z);
    const hints = new HintEngine(w.game.registry, ui, new AnnouncementLog(strings, w.game.registry));
    expect(noOreYet(w.readers, w.game.registry)).toBe(false);
    core.rockDug = true;
    expect(noOreYet(w.readers, w.game.registry)).toBe(true);
    // Not in the first spring.
    hints.onEvents([{ type: 'DayPassed' } as unknown as GameEvent], w.readers);
    expect(ui.hintsShown).not.toContain('hint_ore');
    const summer = Object.create(w.readers, { calendar: { value: Object.create(w.readers.calendar, { season: { value: 1 } }) } }) as typeof w.readers;
    hints.onEvents([{ type: 'DayPassed' } as unknown as GameEvent], summer);
    expect(ui.hintsShown).toContain('hint_ore');
    vein('hematite', 40, 40, Z);
    expect(noOreYet(w.readers, w.game.registry)).toBe(true);
    noticeOre(core, cut(36, 40, Z), 0, 0);
    expect(noOreYet(w.readers, w.game.registry)).toBe(false);
    hints.onEvents([{ type: 'OreNoticed' } as unknown as GameEvent], w.readers);
    expect(ui.hintsShown).toContain('hint_ore_sign');
  });
});
