/** T-1667: a second hearth is where the fire goes: built cold, the embers walked to it, and the hall follows (14 § Carry the hearth). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import type { CommandResult } from '@core/commands';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import { hearthGoalTarget } from '@systems/threats/ai';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z - 6;

function hall(): { w: TestWorld; b: BuildingsReader; old: EntityId; there: TileIndex; dwarves: EntityId[] } {
  const w = new TestWorld({ seed: 't1667', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(10, 10, Z, 7, 7);
  w.digRoom(17, 13, Z, 8, 1);
  w.digRoom(25, 10, Z, 7, 7);
  for (let x = 10; x < 32; x += 1) for (let y = 10; y < 17; y += 1) w.discover(w.index(x, y, Z));
  const dwarves = ['Runa Ashmark', 'Orm Ashbrow', 'Halla Wolfstone', 'Ketil Ironvein'].map((name, k) => w.spawnDwarf({ at: w.index(11 + k, 11, Z), name }));
  const old = w.build('hearth', w.index(13, 13, Z), 'granite');
  w.step(1);
  return { w, b: w.readers.of<BuildingsReader>('14'), old, there: w.index(28, 13, Z), dwarves };
}
const place = (w: TestWorld, origin: TileIndex): CommandResult =>
  w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'hearth', origin, orientation: 0, materialChoice: 'granite' } as never);

describe('T-1667 carry the hearth', () => {
  it('the new hearth stands cold; the embers are walked to it, through a save; and all that hangs on the hearth follows', () => {
    const { w, b, old, there, dwarves } = hall();
    expect(b.hearthRefusal()).toBeNull();
    expect(place(w, w.index(15, 13, Z))).toEqual({ ok: false, reason: 'hearth_same_room' });
    expect(place(w, w.index(60, 60, FLAT_TEST_SURFACE_Z + 1))).toMatchObject({ ok: false });
    const next = w.build('hearth', there, 'granite');
    expect(b.get(next)?.state).toBe('ruined');
    expect([b.hearth(), b.coldHearth(), b.hearthRefusal()]).toEqual([old, next, 'hearth_exists']);
    expect(w.events('HearthLit')).toHaveLength(1);
    const reader = w.readers.of<DwarvesReader>('10');
    w.until(() => reader.embers() !== null, 3000);
    const walk = reader.embers()!;
    expect(walk.walkers.length).toBe(3);
    expect(b.hearth()).toBe(old);
    // The walk goes on after a load as it does without one.
    const loaded = roundTrip(w.game).game;
    w.until(() => b.hearth() === next, 1500);
    loaded.step(w.tick - loaded.tick);
    expect(loaded.world.readers.of<BuildingsReader>('14').hearth()).toBe(next);
    expect(w.events('HearthMoved').at(-1)).toMatchObject({ id: next, fromId: old, came: 3, way: 'over', tile: there });
    expect([b.get(old)?.state, b.get(old)?.settings['cold'], b.get(next)?.state, b.get(next)?.settings['cold']]).toEqual(['ruined', 'left', 'built', undefined]);
    expect(b.hearthHallTiles()).toContain(w.index(29, 14, Z));
    expect([b.hearthLightAt(w.index(29, 14, Z)), b.hearthLightAt(w.index(14, 14, Z))]).toEqual([true, false]);
    expect(hearthGoalTarget(0, b, { world: w.game.world })).toBe(there);
    w.step(120);
    const table = w.game.registry.table<{ id: string }>('thoughts');
    const of = (id: EntityId): string[] => (w.game.world.entities.get(id, C.Mood)?.thoughts ?? []).map((t) => table.byIndex(t.thought)!.id);
    for (const id of dwarves) expect(of(id)).toContain('the_fire_came_too');
    expect(of(walk.carrierId)).toContain('walked_with_the_fire');
    // Once a year at the most; and the cold stone may be taken apart, the hearth not.
    expect(place(w, w.index(12, 12, Z))).toEqual({ ok: false, reason: 'hearth_moved_lately' });
    expect(w.game.world.applyCommand({ type: 'DeconstructBuilding', buildingId: next } as never)).toEqual({ ok: false, reason: 'hearth_is_home' });
    expect(w.game.world.applyCommand({ type: 'DeconstructBuilding', buildingId: old } as never)).toEqual({ ok: true });
  });

  it('under an alarm nobody fetches the embers, and an alarm on the way sends them back', () => {
    const { w, b, old, there } = hall();
    w.build('hearth', there, 'granite');
    const reader = w.readers.of<DwarvesReader>('10');
    w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' } as never);
    w.step(1200);
    expect(reader.embers()).toBeNull();
    w.game.world.applyCommand({ type: 'SetAlert', level: 'calm' } as never);
    w.until(() => reader.embers() !== null, 3000);
    w.game.world.applyCommand({ type: 'SetAlert', level: 'watchful' } as never);
    w.step(2);
    expect([reader.embers(), b.hearth()]).toEqual([null, old]);
  });
});
