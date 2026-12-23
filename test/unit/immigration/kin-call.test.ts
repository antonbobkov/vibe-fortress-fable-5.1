/**
 * T-NEW kin-call (21 § Evaluation): a hall below a founding party (`KIN_POPULATION`) calls its kin
 * whatever its spirit, and the wave makes it up to one. On the batch sweep of 2026-12-22,
 * `three-years-p2-5` at shift 0 lost six of its eleven to an ambush on day 58; grief held its hall
 * spirit under Content, no wave came after Year 1's two, and it died out on day 235.
 */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import type { ImmigrationSystem } from '@systems/immigration';
import { KIN_POPULATION } from '@systems/immigration/constants';
import type { ImmigrationReader } from '@systems/immigration/reader';
import type { MoraleSystem } from '@systems/morale';
import { TestWorld } from '../../scenarios/test-world';

const YEAR_TWO_SUMMER = (112 + 28) * TICKS_PER_DAY;

function initCtx(w: TestWorld, id: string) {
  return { world: w.game.world, registry: w.game.registry, rng: w.game.world.rngFor(id), readers: w.readers, register: w.game.world.registrations };
}

/** `n` dwarves after Year 1's two waves, hall spirit 40 (Fine, under Content), just before Summer of Year 2. */
function hall(seed: string, n: number): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: YEAR_TWO_SUMMER - 4 });
  for (let k = 0; k < n; k += 1) w.spawnDwarf();
  w.step(1);
  const morale = w.game.world.scheduler.byId('15') as MoraleSystem;
  morale.deserialize({ ...morale.serialize(), hallSpirit: 40, hallSpiritTier: 1 }, initCtx(w, '15'));
  const im = w.game.world.scheduler.byId('21') as ImmigrationSystem;
  im.deserialize({ ...im.serialize(), wavesSoFar: 0, guaranteedDone: [true, true] }, initCtx(w, '21'));
  return w;
}

describe('T-NEW kin-call: a hall below a founding party calls its kin whatever its spirit', () => {
  it('seven dwarves at spirit 40: the spirit holds the wave back', () => {
    const w = hall('kin-call-7', KIN_POPULATION);
    expect(w.readers.of<ImmigrationReader>('21').eligibility().reasons).toEqual(['spirit']);
  });

  it('three dwarves at spirit 40: eligible, and the wave that comes makes the hall seven', () => {
    // A seed whose Summer of Year 2 roll brings the wave (21 § Evaluation: 700 in 1000).
    let found = false;
    for (let k = 0; k < 8 && !found; k += 1) {
      const w = hall(`kin-call-3-${k}`, 3);
      expect(w.readers.of<ImmigrationReader>('21').eligibility()).toMatchObject({ eligible: true, reasons: [] });
      w.until((world) => world.events('ImmigrantsArrived').length > 0 || world.events('ImmigrationSkipped').length > 0, 2 * TICKS_PER_DAY);
      const arrived = w.events('ImmigrantsArrived')[0];
      if (arrived === undefined) {
        expect(w.events('ImmigrationSkipped')[0]?.['reason']).toBe('luck');
        continue;
      }
      found = true;
      expect(arrived['count']).toBeGreaterThanOrEqual(KIN_POPULATION - 3);
    }
    expect(found).toBe(true);
  });
});
