/** T-1853: water that rises round a dwarf leaves it on a tile nobody may enter; it walks out, and the checker knows the rule. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type Brain } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import { WATER_FLEE_ACTIVITY } from '@systems/dwarves/fire';
import { checkInvariants } from '../../scenarios/invariants';
import { TestWorld } from '../../scenarios/test-world';

const HALL = Z - 4;

/** A dug room in the rock, three by three, and a dwarf asleep on the middle tile, as the one in her bed in random play (seed 7105, day 431). */
function room(): { w: TestWorld; id: EntityId; here: TileIndex } {
  const w = new TestWorld({ seed: 't1853', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(20, 20, HALL, 3, 3);
  const here = w.index(21, 21, HALL);
  const id = w.spawnDwarf({ at: here });
  w.setNeed(id, 'rest', 100);
  w.until(() => brain(w, id).activity === 'sleep' && w.game.movement.tileOf(id) === here, 200);
  w.setNeed(id, 'rest', 100);
  return { w, id, here };
}

const brain = (w: TestWorld, id: EntityId): Brain => w.game.world.entities.get(id, C.Brain)!;
const wrong = (w: TestWorld): string[] => checkInvariants(w.game).filter((f) => f.inv === 'creature.on-impassable').flatMap((f) => f.samples);
/** Four tiles of water, from the dwarf's to the corner, or the whole room. */
const flood = (w: TestWorld, all = false): void => { for (let x = all ? 20 : 21; x < 23; x += 1) for (let y = all ? 20 : 21; y < 23; y += 1) w.setFluid(w.index(x, y, HALL), 5); };

describe('T-1853 a dwarf in a flood', () => {
  it('wakes in deep water and leaves it unhurt, and is no finding meanwhile', () => {
    const { w, id, here } = room();
    flood(w);
    w.step(1);
    expect(w.game.movement.tileOf(id)).toBe(here);
    expect(w.pathing.graph.passable(here, 'walker')).toBe(false);
    expect(brain(w, id)).toMatchObject({ behavior: 'flee', activity: WATER_FLEE_ACTIVITY });
    expect(wrong(w)).toEqual([]);
    const blood = w.game.world.entities.get(id, C.Body)!.blood;
    w.until(() => w.pathing.graph.passable(w.game.movement.tileOf(id), 'walker'), 20);
    expect(w.game.world.entities.get(id, C.Body)!.blood).toBe(blood);
  });

  it('is a finding when it stands in deep water at anything else beside a dry tile, and none with nowhere to go', () => {
    for (const [all, found] of [[false, 1], [true, 0]] as const) {
      const { w, id } = room();
      flood(w, all);
      expect(brain(w, id).activity).toBe('sleep');
      expect(wrong(w), `the whole room: ${String(all)}`).toHaveLength(found);
    }
  });
});
