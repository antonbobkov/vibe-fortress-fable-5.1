/**
 * T-1159: the tend stoop (and the bend to take a thing up or set it down, which plays it) reads from
 * behind (23 § Graphical mode › Creatures › Work poses): crouched lower than standing, the head
 * sunk into the shoulders, the arms down past the hips. Facing the camera it is as it was.
 */

import { describe, expect, it } from 'vitest';
import { humanoidPose } from '@render/sprites/art/creatures-humanoid';

describe('T-1159 the stoop seen from behind', () => {
  it('the tend pose from behind has its head at least two pixels lower than either idle frame', () => {
    const idle = Math.max(humanoidPose('adult', 'idle', 0, 3).head.y, humanoidPose('adult', 'idle', 1, 3).head.y);
    for (const frame of [0, 1]) expect(humanoidPose('adult', 'tend', frame, 3).head.y - idle).toBeGreaterThanOrEqual(2);
  });

  it('from behind both hands reach down to the belt or below, one of them to the floor', () => {
    for (const frame of [0, 1]) {
      const g = humanoidPose('adult', 'tend', frame, 3);
      const belt = g.torso.y + g.torso.h - 1;
      expect(g.handL.y).toBeGreaterThanOrEqual(belt);
      expect(g.handR.y).toBeGreaterThanOrEqual(belt);
      expect(Math.max(g.handL.y, g.handR.y)).toBeGreaterThanOrEqual(g.anchor.y - 1);
      // Out either side of the body, not hidden behind it.
      expect(g.handL.x).toBeLessThan(g.torso.x);
      expect(g.handR.x).toBeGreaterThanOrEqual(g.torso.x + g.torso.w);
    }
  });

  it('facing the camera the stoop is unchanged: one pixel down, the hands before it', () => {
    const idle = humanoidPose('adult', 'idle', 0, 0);
    for (const frame of [0, 1]) {
      const g = humanoidPose('adult', 'tend', frame, 0);
      expect(g.head.y - idle.head.y).toBe(1);
      expect(g.handL.x).toBeGreaterThan(g.torso.x);
    }
  });
});
