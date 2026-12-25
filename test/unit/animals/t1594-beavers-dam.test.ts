/**
 * T-1594: `08` § Habits, works_terrain, *The row*: the beavers shut the brook from bank to bank, whoever comes walks
 * across on the dam, and a tile taken down closes the way.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { TileIndex } from '@core/types';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { AnnouncementLog } from '@ui/announcements';
import { drawTileList } from '@ui/panels/look';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings, surface } from '../ui/ui-fixture';

const materials = registry.table('materials');
const items = registry.table('items');
const Z = FLAT_TEST_SURFACE_Z;

/** What Look says of a tile. */
function look(w: TestWorld, tile: TileIndex): string {
  const s = surface(50, 20);
  drawTileList(s, { col: 0, row: 0, cols: 50, rows: 20 }, w.readers, registry, strings, tile);
  return s.lines().map((l) => l.trim()).join(' ').replace(/ +/g, ' ');
}

/** A brook from the west edge to the east that steps south as it goes, `wide` tiles from bank to bank at its narrowest. */
function brook(w: TestWorld, wide: number): TileIndex[] {
  const beds: TileIndex[] = [];
  for (let x = 0; x < w.map.w; x += 1) {
    const y = 20 + Math.floor(x / 3);
    for (let dy = 0; dy <= wide; dy += 1) {
      if (dy === wide && x % 3 !== 0) continue; // a step is a tile wider: the brook bends there
      const top = w.index(x, y + dy - (x % 3 === 0 ? 1 : 0), Z);
      w.carve(top, TileKind.Open, 0);
      const bed = w.map.below(top);
      w.carve(bed, TileKind.Floor, materials.index('granite'));
      w.setFluid(bed, 7);
      beds.push(bed);
    }
  }
  return beds;
}

/** A world with a brook, trees along it, and a beaver that came four days ago. */
function valley(seed: string, wide: number): { w: TestWorld; beds: TileIndex[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const beds = brook(w, wide);
  for (let x = 24; x <= 38; x += 2) w.carve(w.index(x, 18 + Math.floor(x / 3) - 1, Z), TileKind.Tree, materials.index('oak'));
  due(w);
  w.step(1);
  return { w, beds };
}

/** A beaver's next work is due now. The grassland is none of the beavers' own, so at midnight it leaves and another comes: each has a day to work in. */
function due(w: TestWorld): void {
  w.until((t) => t.readers.calendar.hour === 8, TICKS_PER_DAY);
  const old = w.game.world.entities.with(C.Wild).find((id) => w.game.world.entities.get(id, C.Creature)?.species === registry.table('creatures').index('beaver'));
  const beaver = old ?? w.spawnCreature('beaver', w.index(30, 25, Z), 'wild');
  const { forageAt: _, ...rest } = w.game.world.entities.get(beaver, C.Wild)!;
  w.game.world.entities.add(beaver, C.Wild, { ...rest, arrivedTick: w.tick - 4 * TICKS_PER_DAY });
  w.animals.works.worked.clear();
}

const dams = (w: TestWorld): TileIndex[] => [...w.animals.works.dams].sort((a, b) => a - b);
const banks = (w: TestWorld): [TileIndex, TileIndex] => [w.index(30, 10, Z), w.index(30, 45, Z)];
const joined = (w: TestWorld): boolean => w.reachable(...banks(w));

/** Works until the row is shut, a tile at a time. */
function shut(w: TestWorld): void {
  const tops = (): number => dams(w).filter((b) => w.map.kindAt(w.map.above(b)) === TileKind.Floor).length;
  for (let k = 0; k < 6 && !joined(w); k += 1) {
    const n = tops();
    due(w);
    w.until(() => tops() > n, TICKS_PER_DAY);
    w.step(2);
  }
}

describe('08 § Habits, works_terrain: the row', () => {
  it('a beaver shuts a bending brook from bank to bank, and a walker crosses there', () => {
    const { w } = valley('t1594-row', 3);
    const log = new AnnouncementLog(strings, registry);
    log.register(w.game.world.registrations.announcements);
    w.game.world.onEvents((events) => { for (const event of events) log.announce(event, w.readers, w.tick); });
    const told = (): number => log.lines.filter((l) => l.text.includes('dammed the brook')).length;
    expect(joined(w)).toBe(false);

    w.until(() => dams(w).length === 1, 3000);
    w.step(2);
    // One tile of two: no way across, and nothing said.
    expect(joined(w)).toBe(false);
    expect(told()).toBe(0);
    expect(look(w, w.map.above(dams(w)[0]!))).toContain('does not reach from bank to bank');

    // Saved and loaded in the middle, it goes on.
    const loaded = roundTrip(w.game).game;
    expect(loaded.hash()).toBe(w.hash());
    w.replaceGame(loaded);
    w.game.world.onEvents((events) => { for (const event of events) log.announce(event, w.readers, w.tick); });
    shut(w);
    expect(dams(w)).toHaveLength(2);
    expect(joined(w)).toBe(true);
    expect(told()).toBe(1);
    expect(log.lines.find((l) => l.text.includes('dammed the brook'))?.text).toMatch(/^Beavers have dammed the brook by the .* side\. Anyone can walk across on the dam until a tile of it is removed\.$/);
    for (const bed of dams(w)) {
      expect(w.map.kindAt(bed)).toBe(TileKind.Wall);
      expect(w.map.fluidLevelAt(bed)).toBe(0);
      expect(look(w, w.map.above(bed))).toContain('anyone can walk across on it');
    }

    // A walker goes over it.
    const [north, south] = banks(w);
    const walker = w.spawnCreature('goat', north, 'wild');
    const tops = new Set(dams(w).map((b) => w.map.above(b)));
    let trod = false;
    w.until(() => {
      const p = w.game.world.entities.get(walker, C.Position)!;
      const at = w.map.index(p.x, p.y, p.z);
      trod ||= tops.has(at);
      if (at !== south) w.game.world.services.movement!.walkTo(walker, south, 'wander', { tick: w.tick, emit: () => undefined } as never);
      return at === south;
    }, 2000);
    expect(trod).toBe(true);

    // The pair is content.
    due(w);
    w.step(TICKS_PER_DAY);
    expect(dams(w)).toHaveLength(2);
    expect(told()).toBe(1);
  });

  it('a dwarf takes a tile down from the bank for a log, the way is shut, and the pair begins again three days later', () => {
    const { w } = valley('t1594-down', 3);
    shut(w);
    const [bed] = dams(w) as [TileIndex];
    const top = w.map.above(bed);
    const dwarf = w.spawnDwarf({ at: w.index(30, 12, Z) });
    w.setLabor(dwarf, 'mining');
    w.game.world.services.spawn.item(items.index('pick'), materials.index('iron'), w.index(30, 12, Z), 1);
    expect(w.game.world.applyCommand({ type: 'Designate', kind: 'remove', tiles: [top], priority: 5 })).toEqual({ ok: true });
    w.until(() => w.map.kindAt(top) === TileKind.Open, 3000);
    w.step(5);
    expect(w.map.designationAt(top)).toBe(Designation.None);
    expect(dams(w)).toHaveLength(1);
    expect(w.map.kindAt(bed)).toBe(TileKind.Floor);
    expect(w.map.hasFlag(bed, TileFlag.Constructed)).toBe(false);
    expect(joined(w)).toBe(false);
    const logs = w.game.world.entities.with(C.Item).filter((id) => w.game.world.entities.get(id, C.Item)!.type === items.index('log'));
    expect(logs).toHaveLength(1);
    const at = w.game.world.entities.get(logs[0]!, C.Position)!;
    expect(w.readers.pathing.passable(w.map.index(at.x, at.y, at.z), 'walker')).toBe(true);
    expect(at.z).toBe(Z);
    const since = [...w.animals.works.worked.values()][0]!;
    expect(w.tick - since).toBeLessThan(20);
  });

  it('a brook too wide to shut is left alone, whole', () => {
    const { w, beds } = valley('t1594-wide', 8);
    for (let k = 0; k < 2; k += 1) {
      due(w);
      w.step(400);
    }
    expect(w.game.world.entities.with(C.Wild).some((id) => w.game.world.entities.get(id, C.Wild)!.work !== undefined)).toBe(false);
    expect(dams(w)).toEqual([]);
    expect(beds.every((b) => w.map.kindAt(b) === TileKind.Floor)).toBe(true);
  });

  it('an older save with walls strewn along the brook loads, and the pair shuts a row all the same', () => {
    const { w, beds } = valley('t1594-old', 3);
    const old = beds.filter((b) => [22, 25, 28, 31, 34, 37].includes(w.map.xOf(b)) && w.map.yOf(b) === 20 + Math.floor(w.map.xOf(b) / 3));
    expect(old).toHaveLength(6);
    for (const b of old) {
      w.game.world.services.terrain.setKind(b, TileKind.Wall, materials.index('oak'));
      w.game.world.services.terrain.setFlag(b, TileFlag.Constructed, true);
      w.setFluid(b, 0);
      w.animals.works.dams.add(b);
    }
    w.step(2);
    w.replaceGame(roundTrip(w.game).game);
    expect(dams(w)).toEqual(old);
    expect(joined(w)).toBe(false);
    shut(w);
    expect(joined(w)).toBe(true);
  });
});
