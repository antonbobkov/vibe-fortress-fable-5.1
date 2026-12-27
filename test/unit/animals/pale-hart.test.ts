/**
 * `08-animals-and-domestication.md` § The pale hart: one hart is set down by the lanternwood grove; a dwarf
 * who has a sight of it is told of, the hall's first in the log; the hunters let it be; its end is told.
 */
import { expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { roundTrip } from '@app/game-save';
import { HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import { dwarfComponents } from '@systems/dwarves/rules/components';
import { makeDwarf } from '@systems/dwarves/rules/make-dwarf';
import type { TerrainSystem } from '@systems/terrain';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';

const FLOOR = 10;

/** A long second cavern in granite, a wood of mushrooms at its far end, dug into at its near one. */
function deep(): { map: Map3D; dug: number } {
  const materials = contentRegistry().table('materials');
  const map = new Map3D(48, 16, 30);
  map.kind.fill(TileKind.Wall);
  map.material.fill(materials.index('granite'));
  for (let y = 4; y <= 11; y += 1) for (let x = 4; x <= 44; x += 1) {
    map.kind[map.index(x, y, FLOOR)] = TileKind.Floor;
    map.setFlag(map.index(x, y, FLOOR), TileFlag.Grass, true);
    map.kind[map.index(x, y, FLOOR + 1)] = TileKind.Open;
    map.material[map.index(x, y, FLOOR + 1)] = 0;
  }
  for (let y = 5; y <= 9; y += 2) for (let x = 33; x <= 41; x += 2) {
    map.kind[map.index(x, y, FLOOR)] = TileKind.Tree;
    map.material[map.index(x, y, FLOOR)] = materials.index('tower_shroom');
  }
  return { map, dug: map.index(4, 8, FLOOR) };
}

it('a hart lives by the grove, is seen, is let be, and is missed', async () => {
  const { map, dug } = deep();
  const g = new HeadlessGame({ seed: 'pale-hart', map });
  const seen: GameEvent[] = [];
  g.world.onEvents((batch) => seen.push(...batch));
  const { entities } = g.world;
  const table = g.registry.table<{ id: string }>('creatures');
  const harts = (): number[] => entities.with(C.Wild).filter((id) => entities.get(id, C.Creature)?.species === table.index('pale_hart'));
  g.step(TICKS_PER_HOUR + 2);
  expect(harts()).toHaveLength(0);
  (g.terrain as TerrainSystem).core.checkBreach(dug);
  g.step(TICKS_PER_HOUR + 2);
  expect(harts()).toHaveLength(1);
  g.step(2 * TICKS_PER_HOUR);
  expect(harts()).toHaveLength(1);
  const [hart] = harts() as [number];
  expect(g.world.readers.of<{ isHuntable(species: string): boolean }>('09').isHuntable('pale_hart')).toBe(false);

  const p = entities.get(hart, C.Position)!;
  const record = makeDwarf(g.world.rngFor('test'), g.registry, { taken: new Set(), skills: {} });
  const dwarf = g.world.services.spawn.creature(table.index('dwarf'), map.index(Math.max(5, p.x - 14), p.y, FLOOR), 'fortress', {
    name: record.name, sex: record.sex, ageTicks: 0, child: false, dwarf: dwarfComponents(record, g.registry, g.world.rngFor('10'), 'none'),
  });
  g.step(30);
  const sights = seen.filter((e) => e.type === 'HartSeen');
  expect(sights.map((e) => [e['dwarfId'], e['first']])).toEqual([[dwarf, true]]);
  const log = new AnnouncementLog(new Strings(g.registry), g.registry);
  log.register(g.world.registrations.announcements);
  const line = (e: GameEvent): string => log.announce(e, g.world.readers, g.world.calendar.tick)?.line.text ?? '';
  expect(line(sights[0] as GameEvent)).toContain('has seen a white hart under the trees that shine.');

  const { game } = await roundTrip(g);
  const later: GameEvent[] = [];
  game.world.onEvents((batch) => later.push(...batch));
  game.step(TICKS_PER_HOUR + 2);
  expect(later.some((e) => e.type === 'HartSeen')).toBe(false);
  game.world.emit({ type: 'CreatureDied', id: hart, cause: 'violence', killerId: 0, tile: 0, species: table.index('pale_hart'), name: '', faction: 'wild', ageTicks: 0, wornItems: [] } as unknown as GameEvent);
  game.step(2);
  const end = later.filter((e) => e.type === 'HartDied');
  expect(end.map((e) => e['seen'])).toEqual([[dwarf]]);
  expect(line(end[0] as GameEvent)).toBe('The pale hart is dead. There was only the one.');
});

it('frightened with the edge of the map in sight, the hart runs and stays', () => {
  const { map, dug } = deep();
  const g = new HeadlessGame({ seed: 'pale-hart', map });
  const { entities } = g.world;
  const table = g.registry.table<{ id: string }>('creatures');
  const harts = (): number[] => entities.with(C.Wild).filter((id) => entities.get(id, C.Creature)?.species === table.index('pale_hart'));
  g.step(2);
  (g.terrain as TerrainSystem).core.checkBreach(dug);
  g.step(TICKS_PER_HOUR + 2);
  const [hart] = harts() as [number];
  const p = entities.get(hart, C.Position)!;
  const record = makeDwarf(g.world.rngFor('test'), g.registry, { taken: new Set(), skills: {} });
  g.world.services.spawn.creature(table.index('dwarf'), map.index(p.x - 4, p.y, FLOOR), 'fortress', {
    name: record.name, sex: record.sex, ageTicks: 0, child: false, dwarf: dwarfComponents(record, g.registry, g.world.rngFor('10'), 'none'),
  });
  const fled: GameEvent[] = [];
  g.world.onEvents((batch) => fled.push(...batch.filter((e) => e['id'] === hart && (e.type === 'CreatureFled' || e.type === 'AnimalLeft'))));
  g.step(2 * TICKS_PER_HOUR);
  expect(fled.map((e) => e.type)).toContain('CreatureFled');
  expect(fled.map((e) => e.type)).not.toContain('AnimalLeft');
  expect(harts()).toEqual([hart]);
});
