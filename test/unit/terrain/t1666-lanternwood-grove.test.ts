/**
 * T-1666, `03-terrain-and-mining.md` § The lanternwood grove and § Discovery, the word at the brink: the
 * second cavern, once seen, has a stand of trees that shine, far from the breach; the first dwarf on its
 * floor says what is there; a chair of the wood lights the room; the last one felled or blown up is told.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as z, HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { TileIndex } from '@core/types';
import { TICKS_PER_HOUR } from '@core/constants';
import type { TerrainSystem } from '@systems/terrain';
import { GROVE_FAR, GROVE_TREES } from '@systems/terrain/constants';
import { lightSources } from '@render/iso/fire-light';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const materials = contentRegistry().table('materials');
const GRANITE = materials.index('granite');
/** The cavern's ground lies a level under its band, as worldgen lays it. */
const FLOOR = 10;

/** Granite with a long second cavern: a thin wood by the gallery's end and a thick one at the far end, and brimstone in its east wall. */
function deep(): { map: Map3D; dug: TileIndex } {
  const map = new Map3D(48, 16, 30);
  const put = (x: number, y: number, z: number, kind: TileKind, material = GRANITE): TileIndex => {
    const i = map.index(x, y, z);
    map.kind[i] = kind;
    map.material[i] = kind === TileKind.Open ? 0 : material;
    map.flags[i] = 0;
    return i;
  };
  for (let z = 0; z < 30; z += 1) for (let y = 0; y < 16; y += 1) for (let x = 0; x < 48; x += 1) put(x, y, z, TileKind.Wall);
  for (let y = 4; y <= 11; y += 1) for (let x = 5; x <= 44; x += 1) {
    put(x, y, FLOOR, TileKind.Floor);
    map.setFlag(map.index(x, y, FLOOR), TileFlag.Grass, true);
    put(x, y, FLOOR + 1, TileKind.Open);
  }
  const shroom = materials.index('tower_shroom');
  for (const x of [8, 10, 12]) put(x, 5, FLOOR, TileKind.Tree, shroom);
  for (let y = 5; y <= 9; y += 2) for (let x = 33; x <= 41; x += 2) put(x, y, FLOOR, TileKind.Tree, shroom);
  put(45, 8, FLOOR + 1, TileKind.Wall, materials.index('brimstone'));
  put(3, 8, FLOOR + 1, TileKind.Floor);
  return { map, dug: put(4, 8, FLOOR + 1, TileKind.Floor) };
}

function open(): { g: HeadlessGame; map: Map3D; dug: TileIndex; seen: GameEvent[]; core: TerrainSystem['core'] } {
  const { map, dug } = deep();
  const g = new HeadlessGame({ seed: 't1666', map });
  const seen: GameEvent[] = [];
  g.world.onEvents((batch) => seen.push(...batch));
  return { g, map, dug, seen, core: (g.terrain as TerrainSystem).core };
}

describe('T-1666 the lanternwood grove', () => {
  it('is made of the thick wood at the far end when the cavern is seen, throws light, and a save keeps it', async () => {
    const { g, map, dug, seen, core } = open();
    expect(core.checkBreach(dug)).toBe(2);
    g.step(2);
    const grove = core.standingGrove();
    expect(grove).toHaveLength(GROVE_TREES);
    for (const t of grove) {
      expect(materials.idOf(map.materialAt(t))).toBe('lanternwood');
      expect(map.kindAt(t)).toBe(TileKind.Tree);
      expect(map.xOf(t) - map.xOf(dug)).toBeGreaterThanOrEqual(GROVE_FAR);
    }
    expect(seen.find((e) => e.type === 'GroveLit')).toMatchObject({ trees: GROVE_TREES, late: false });
    expect(lightSources(g.world.readers).filter((s) => grove.includes(s.seeds[0] as TileIndex))).toHaveLength(GROVE_TREES);
    const log = new AnnouncementLog(new Strings(g.registry), g.registry);
    log.register(g.world.registrations.announcements);
    const line = (type: string): string => log.announce(seen.find((e) => e.type === type) as GameEvent, g.world.readers, g.world.calendar.tick)?.line.text ?? '';
    expect(line('CavernBreached')).toMatch(/Far off to the [a-z-]+,? (\d levels? down, )?something shines/);
    // The first dwarf on its floor says what is there; the next says nothing.
    const at = map.index(20, 8, FLOOR);
    const beside = map.index(21, 8, FLOOR);
    const dwarf = g.world.services.spawn.creature(g.registry.table('creatures').index('dwarf'), at, 'fortress');
    g.world.entities.add(dwarf, C.Skills, { level: new Uint8Array(40), xp: new Uint16Array(40), lastRaised: 0 });
    g.world.emit({ type: 'EntitiesMoved', moves: [[dwarf, beside, at]] } as unknown as GameEvent);
    g.step(3);
    g.world.emit({ type: 'EntitiesMoved', moves: [[dwarf, at, beside]] } as unknown as GameEvent);
    g.step(3);
    expect(seen.filter((e) => e.type === 'CavernWord')).toHaveLength(1);
    expect(line('CavernWord')).toMatch(/"There is something shining to the east, something yellow in the rock to the east and a wood of mushrooms,"/);
    // By the grove, once.
    const near = map.index(30, 8, FLOOR);
    g.world.emit({ type: 'EntitiesMoved', moves: [[dwarf, at, near], [dwarf, near, near]] } as unknown as GameEvent);
    g.step(3);
    expect(seen.filter((e) => e.type === 'GroveSeen')).toHaveLength(1);
    expect(line('GroveSeen')).toMatch(/trees\. The wood is lanternwood\. It shines when it is a chair, too\. There are twelve, and no young ones\.$/);
    const { game } = await roundTrip(g);
    expect((game.terrain as TerrainSystem).core.standingGrove()).toEqual(grove);
    expect((game.terrain as TerrainSystem).core.brinks).toEqual([2]);
  });

  it('an older save, its second cavern seen before there were groves, gets one at the next hour, and the last felled is told', () => {
    const { g, map, dug, seen, core } = open();
    core.checkBreach(dug);
    g.step(2);
    const shroom = materials.index('tower_shroom');
    for (const t of core.standingGrove()) map.material[t] = shroom;
    core.grove = null;
    g.step(TICKS_PER_HOUR + 2);
    const grove = core.standingGrove();
    expect(grove).toHaveLength(GROVE_TREES);
    expect(seen.filter((e) => e.type === 'GroveLit').map((e) => e['late'])).toEqual([false, true]);
    for (const t of grove) {
      expect(seen.some((e) => e.type === 'GroveDark')).toBe(false);
      map.kind[t] = TileKind.Floor;
      g.world.emit({ type: 'TreeFelled', tile: t, species: 'lanternwood' } as unknown as GameEvent);
      g.step(2);
    }
    expect(seen.filter((e) => e.type === 'GroveDark')).toHaveLength(1);
  });

  it('the last one lost to a blast is told as that', () => {
    const { g, map, dug, seen, core } = open();
    core.checkBreach(dug);
    g.step(2);
    const [last, ...rest] = core.standingGrove() as [TileIndex, ...TileIndex[]];
    for (const t of rest) map.kind[t] = TileKind.Floor;
    const w = g.world;
    core.blast({ centre: last, shape: { kind: 'face', face: last }, strength: 0, cause: 'misfire', byId: 0 }, {
      tick: w.calendar.tick, world: w, registry: w.registry, readers: w.readers, emit: (e: GameEvent) => w.emit(e), rng: w.rngFor('03'), jobs: w.services.jobs, spawn: w.services.spawn, terrain: w.services.terrain,
    } as unknown as TickContext);
    g.step(2);
    const dark = seen.filter((e) => e.type === 'GroveDark');
    expect(dark.map((e) => e['how'])).toEqual(['blast']);
    const log = new AnnouncementLog(new Strings(g.registry), g.registry);
    log.register(w.registrations.announcements);
    expect(log.announce(dark[0] as GameEvent, w.readers, w.calendar.tick)?.line.text).toContain('went up with the blast');
  });

  it('a chair of the wood lights its 3×3, and one of pine does not', () => {
    const w = new TestWorld({ seed: 't1666-chair', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const b = w.readers.of<{ comfortLightAt(i: TileIndex): boolean; glowing(): number[] }>('14');
    w.build('chair', w.index(10, 10, z), 'pine');
    const lit = w.build('chair', w.index(20, 10, z), 'lanternwood');
    expect(b.glowing()).toEqual([lit]);
    expect(b.comfortLightAt(w.index(21, 11, z))).toBe(true);
    expect(b.comfortLightAt(w.index(11, 11, z))).toBe(false);
  });
});
