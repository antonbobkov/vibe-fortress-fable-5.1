/**
 * T-1868: a wild animal that took fright with a map edge within its perception left the map, whether it could come to the edge
 * or not: with no way there it was gone where it stood, before the eyes of the dwarf who had frightened it.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import { TestWorld } from '../../scenarios/test-world';

/** A pen of 5 by 5 tiles, its middle ten tiles from the west edge, walled round (with a gap to the west if `gap`), a deer in it. */
function pen(seed: string, gap = false) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let x = 7; x <= 13; x += 1) for (let y = 17; y <= 23; y += 1) {
    if ((x === 7 || x === 13 || y === 17 || y === 23) && !(gap && x === 7 && y === 20)) w.game.world.services.terrain.setKind(w.index(x, y, Z), TileKind.Wall, 1);
  }
  w.step(1);
  const deer = w.spawnCreature('deer', w.index(10, 20, Z), 'wild');
  const e = w.game.world.entities;
  const state = (): string | undefined => e.get(deer, C.Wild)?.state;
  const leave = (): void => { e.add(deer, C.Wild, { ...e.get(deer, C.Wild)!, state: 'leave', lastThinkTick: -100 }); };
  return { w, e, deer, state, leave };
}

describe('T-1868 an animal with no way out of the map', () => {
  it('runs from what frightens it, and is not gone', () => {
    const { w, e, deer, state } = pen('t1868-fright');
    w.spawnDwarf({ at: w.index(12, 20, Z) });
    let ran = false;
    for (let t = 0; t < 400; t += 1) {
      w.step(1);
      ran ||= state() === 'flee';
      expect(e.alive(deer), `tick ${t}`).toBe(true);
    }
    expect(ran).toBe(true);
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
  });

  it('leaves the map when there is a way', () => {
    const { w, e, deer } = pen('t1868-gap', true);
    w.spawnDwarf({ at: w.index(12, 20, Z) });
    let last = -1;
    for (let t = 0; t < 400 && e.alive(deer); t += 1) { last = w.game.movement.tileOf(deer); w.step(1); }
    expect(e.alive(deer)).toBe(false);
    expect(w.map.xOf(last)).toBeLessThanOrEqual(1);
  });

  it('whose time here is over goes where it is when no dwarf sees it, and not before', () => {
    const { w, e, deer, leave } = pen('t1868-time');
    const dwarf = w.spawnDwarf({ at: w.index(12, 20, Z) });
    leave();
    w.step(TICKS_PER_DAY / 4);
    expect(e.alive(deer), 'seen').toBe(true);
    e.destroy(dwarf);
    leave();
    w.step(20);
    expect(e.alive(deer), 'unseen').toBe(false);
  });
});
