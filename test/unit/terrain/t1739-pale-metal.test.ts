/** T-1739, `03` § Discovery, the pale metal: who stands in the third cavern first says where the deepsilver lies, and a hall that was there before is told once. */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { roundTrip } from '@app/game-save';
import { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { TICKS_PER_HOUR } from '@core/constants';
import type { TerrainReader, TerrainSystem } from '@systems/terrain';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';

const materials = contentRegistry().table('materials');
/** The third cavern's ground lies a level under its band. */
const FLOOR = 4;

/** Granite with a mossy third cavern in its north, seen already, and `vein`: deepsilver in the rock far to the south. */
function setup(vein: boolean): { g: HeadlessGame; map: Map3D; seen: GameEvent[]; core: TerrainSystem['core']; dwarf: number; walk: () => void; line: (type: string) => string } {
  const map = new Map3D(48, 64, 30);
  const granite = materials.index('granite');
  for (let i = 0; i < map.tileCount; i += 1) { map.kind[i] = TileKind.Wall; map.material[i] = granite; }
  for (let y = 4; y <= 11; y += 1) for (let x = 5; x <= 40; x += 1) {
    const at = map.index(x, y, FLOOR);
    map.kind[at] = TileKind.Floor;
    map.setFlag(at, TileFlag.Grass, true);
    map.kind[map.index(x, y, FLOOR + 1)] = TileKind.Open;
    map.material[map.index(x, y, FLOOR + 1)] = 0;
  }
  if (vein) for (let x = 20; x <= 23; x += 1) map.material[map.index(x, 60, FLOOR)] = materials.index('deepsilver_ore');
  const g = new HeadlessGame({ seed: 't1739', map });
  const seen: GameEvent[] = [];
  g.world.onEvents((batch) => seen.push(...batch));
  const core = (g.terrain as TerrainSystem).core;
  core.cavernBreached[2] = true;
  const at = map.index(20, 8, FLOOR);
  const dwarf = g.world.services.spawn.creature(g.registry.table('creatures').index('dwarf'), at, 'fortress');
  g.world.entities.add(dwarf, C.Skills, { level: new Uint8Array(40), xp: new Uint16Array(40), lastRaised: 0 });
  const walk = (): void => { g.world.emit({ type: 'EntitiesMoved', moves: [[dwarf, at + 1, at]] } as unknown as GameEvent); g.step(3); };
  const log = new AnnouncementLog(new Strings(g.registry), g.registry);
  log.register(g.world.registrations.announcements);
  const line = (type: string): string => log.announce(seen.find((e) => e.type === type) as GameEvent, g.world.readers, g.world.calendar.tick)?.line.text ?? '';
  return { g, map, seen, core, dwarf, walk, line };
}

describe('T-1739 the pale metal', () => {
  it('the word at the third cavern says it first, with the way and how far, and nobody says it again', async () => {
    const f = setup(true);
    f.walk();
    expect(f.line('CavernWord')).toContain('something pale and blue low in the rock a long way to the south');
    f.g.step(TICKS_PER_HOUR + 2);
    expect(f.seen.some((e) => e.type === 'DeepsilverWord')).toBe(false);
    const { game } = await roundTrip(f.g);
    expect((game.terrain as TerrainSystem).core.paleWord).toBe(true);
  });

  it('a hall whose third cavern had its word before is told at the next hour, once', () => {
    const f = setup(true);
    f.core.brinks.push(3);
    f.g.step(2 * TICKS_PER_HOUR + 2);
    expect(f.seen.filter((e) => e.type === 'DeepsilverWord')).toEqual([expect.objectContaining({ dwarfId: f.dwarf, vein: f.map.index(20, 60, FLOOR) })]);
    expect(f.line('DeepsilverWord')).toMatch(/^.+: "Something pale and blue lies low in the rock of the third cavern\. Some way to the south.*\. Nobody asked\."$/);
    // T-1812: Threats keeps the word until the vein is seen.
    const pale = (): number => f.g.world.readers.of<TerrainReader>('03').paleVein(0);
    expect(f.map.zOf(pale())).toBe(FLOOR);
    const seen = pale();
    for (let x = 20; x <= 23; x += 1) f.map.setFlag(f.map.index(x, 60, FLOOR), TileFlag.Discovered, true);
    f.core.findVein(seen);
    expect(pale()).toBe(-1);
  });

  it('nothing is said of it where there is none, or where it is seen already', () => {
    const none = setup(false);
    none.walk();
    expect(none.line('CavernWord')).not.toContain('pale');
    expect(none.g.world.readers.of<TerrainReader>('03').hasDeepsilver()).toBe(false);
    const known = setup(true);
    known.map.setFlag(known.map.index(20, 60, FLOOR), TileFlag.Discovered, true);
    known.walk();
    expect(known.line('CavernWord')).not.toContain('pale');
  });
});
