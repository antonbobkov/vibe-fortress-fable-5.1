/**
 * T-1455: the built situations of the save audit (2026-12-22), moved from its probe to the unit
 * tier. Small fortresses saved in the middle of something, each load run beside the unbroken game
 * for two days (`save-shadow.ts`): the world hashes equal every tick for 20 ticks and every 100
 * after. A system that keeps state between ticks outside its `serialize()` (a buffer for the next
 * tick, a clock, a map rebuilt at load) parts the two games, as T-1448 and T-1449 did
 * (`process/testing-strategy.md` § A load plays on).
 */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import { TestWorld } from '../scenarios/test-world';
import { describeShadow, runBeside } from '../scenarios/save-shadow';

const Z = 25;
const BESIDE = 2 * TICKS_PER_DAY;

/** A miner beside a powder keg and a face designated for a one-keg blast (as T-829's). */
function chargeWorld(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  w.digRoom(36, 40, Z, 12, 9);
  for (let x = 36; x < 48; x += 1) for (let y = 40; y < 49; y += 1) w.discover(w.index(x, y, Z));
  const miner = w.spawnDwarf({ at: w.index(40, 44, Z), skills: { mining: 10 } });
  w.setLabor(miner, 'mining');
  w.spawnDwarf({ at: w.index(46, 47, Z) });
  w.spawnItem('powder_keg', 'blasting_powder', w.index(38, 41, Z));
  const face = w.index(48, 44, Z);
  expect(w.game.world.applyCommand({ type: 'Designate', tiles: [face], kind: 'blast', priority: 3, kegs: 1 }).ok).toBe(true);
  return w;
}

function playsOn(w: TestWorld, label: string): void {
  const r = runBeside(w.game, () => w.step(1), { label, ticks: BESIDE });
  expect(r.divergedAt, describeShadow(r)).toBeNull();
  expect(r.commandMismatch, describeShadow(r)).toBeNull();
  expect(r.ticks).toBe(BESIDE);
}

describe('T-1455 a load plays on as the unbroken game', () => {
  it('a blast charge being packed', () => {
    const w = chargeWorld('t1455-fuse-packing');
    w.until((v) => v.events('JobStarted').length > 0, 4000);
    w.step(5);
    playsOn(w, 'charge being packed');
  });

  it('a blast charge packed, and on the tick its fuse is lit', () => {
    for (const at of ['ChargePacked', 'FuseLit'] as const) {
      const w = chargeWorld(`t1455-fuse-${at}`);
      w.until((v) => v.events(at).length > 0, 4000);
      playsOn(w, at);
    }
  });

  it('water let into a dug room, saved 3, 40 and 200 ticks after', () => {
    for (const after of [3, 40, 200]) {
      const w = new TestWorld({ seed: `t1455-flood-${after}`, world: 'flat-test', embark: 'none' });
      w.digRoom(30, 30, Z, 14, 10);
      for (let x = 30; x < 44; x += 1) for (let y = 30; y < 40; y += 1) w.discover(w.index(x, y, Z));
      for (let k = 0; k < 3; k += 1) w.spawnDwarf({ at: w.index(40 + k, 35, Z) });
      for (let x = 30; x < 33; x += 1) for (let y = 30; y < 40; y += 1) w.setFluid(w.index(x, y, Z), 7);
      w.step(after);
      playsOn(w, `flood +${after}`);
    }
  });
});
