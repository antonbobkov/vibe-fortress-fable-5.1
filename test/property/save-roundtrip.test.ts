/**
 * `process/testing-strategy.md` § Property tests, "save round-trip": a random tick to save at
 * during a scripted run; the loaded game's hash equals the uninterrupted run's (T-M2-11).
 *
 * The scripted run is the busy fortress of `core_save_roundtrip` (hauling, building, digging) plus
 * a random command stream from the generators of the milestones built so far. The saved game is
 * restored through the full load procedure and both runs continue with the rest of the stream;
 * their hashes must agree at the save and every 100 ticks after it.
 *
 * T-1234: a second run with studies on, as every new game has them, and two study orders at a
 * mason's, so the save holds study orders waiting or under way.
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { roundTrip } from '@app/game-save';
import type { HeadlessGame } from '@app/headless';
import { TestWorld } from '../scenarios/test-world';
import { prepareBusyFortress } from '../scenarios/core_save_roundtrip.scenario';
import { commandStream, prepareM4GeneratorWorld, prepareM5GeneratorWorld, prepareM6GeneratorWorld, submitScheduled, type ScheduledCommand } from './command-generators';
import { currentMilestone } from '../scenarios/runner';

const TICKS = 1_500;
const CHECKPOINT = 100;
const SEED = 'save-round-trip';

function feed(game: HeadlessGame, stream: readonly ScheduledCommand[], from: number, start: number, until: number): number {
  let next = from;
  for (let tick = game.tick - start; tick < until; tick += 1) {
    while (next < stream.length && (stream[next] as ScheduledCommand).tick <= tick) {
      submitScheduled(game, (stream[next] as ScheduledCommand).command);
      next += 1;
    }
    game.step(1);
  }
  return next;
}

/** 12 § Studies on, and a mason's with two study orders (T-1234). */
function prepareStudies(w: TestWorld): void {
  w.studies();
  const mason = w.build('mason', w.index(24, 20, 32));
  w.step(1);
  for (const studyId of ['ws_craftdwarf', 'ws_mechanic']) {
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: mason, order: { studyId } })).toEqual({ ok: true });
  }
}

function prepare(w: TestWorld, studies: boolean): void {
  if (studies) prepareStudies(w);
  prepareM4GeneratorWorld(w);
  if (currentMilestone() >= 5) prepareM5GeneratorWorld(w);
  if (currentMilestone() >= 6) prepareM6GeneratorWorld(w);
}

function holds(studies: boolean, numRuns: number, seed: number): void {
  const probe = new TestWorld({ seed: SEED, world: 'flat-test', embark: 'default' });
  prepare(probe, studies);
  fc.assert(
    fc.property(commandStream(probe, currentMilestone(), TICKS), fc.integer({ min: 1, max: TICKS - 1 }), (stream, saveAt) => {
      const w = new TestWorld({ seed: SEED, world: 'flat-test', embark: 'default' });
      prepareBusyFortress(w);
      prepare(w, studies);
      const a = w.game;
      const start = a.tick;
      let next = feed(a, stream, 0, start, saveAt);
      const b = roundTrip(a).game;
      expect(b.hash()).toBe(a.hash());
      for (let at = saveAt; at < TICKS; at += CHECKPOINT) {
        const until = Math.min(TICKS, at + CHECKPOINT);
        const na = feed(a, stream, next, start, until);
        const nb = feed(b, stream, next, start, until);
        expect(nb).toBe(na);
        expect(b.hash(), `hash after tick ${until} (saved at ${saveAt})`).toBe(a.hash());
        next = na;
      }
      return true;
    }),
    { numRuns, seed },
  );
}

describe('T-M2-11 property: save round-trip', () => {
  it('a game saved at a random tick and loaded continues exactly as the uninterrupted run', () => {
    holds(false, 6, 20260918);
  }, 300_000);

  it('T-1234: the same with studies on and study orders waiting or under way', () => {
    holds(true, 3, 20261215);
  }, 300_000);
});
