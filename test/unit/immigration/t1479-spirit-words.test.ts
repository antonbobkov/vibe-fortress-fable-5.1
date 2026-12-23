/**
 * T-1479 (21 § Player-facing behavior): the immigration lines say the bar the rule uses,
 * `IMMIGRATION_SPIRIT_MIN`, and never show the bar's own figure as short of it.
 */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import type { ImmigrationSystem } from '@systems/immigration';
import { IMMIGRATION_SPIRIT_MIN, KIN_POPULATION } from '@systems/immigration/constants';
import type { MoraleSystem } from '@systems/morale';
import { AnnouncementLog } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { drawPopulationPanel } from '@ui/panels/population';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings, surface } from '../ui/ui-fixture';

function hall(hallSpirit: number): TestWorld {
  const w = new TestWorld({ seed: 't1479', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: (112 + 28) * TICKS_PER_DAY - 4 });
  for (let k = 0; k < KIN_POPULATION; k += 1) w.spawnDwarf();
  w.step(1);
  const ctx = (id: string) => ({ world: w.game.world, registry: w.game.registry, rng: w.game.world.rngFor(id), readers: w.readers, register: w.game.world.registrations });
  const morale = w.game.world.scheduler.byId('15') as MoraleSystem;
  morale.deserialize({ ...morale.serialize(), hallSpirit, hallSpiritTier: 2 }, ctx('15'));
  const im = w.game.world.scheduler.byId('21') as ImmigrationSystem;
  im.deserialize({ ...im.serialize(), wavesSoFar: 0, guaranteedDone: [true, true] }, ctx('21'));
  return w;
}

function panel(w: TestWorld): string {
  const ctx: PanelContext = { readers: w.readers, registry: w.game.registry, strings,
    submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
  const s = surface(36, 14);
  drawPopulationPanel(s, { col: 0, row: 0, cols: 36, rows: 14 }, ctx);
  return s.lines().map((line) => line.trim()).join(' ').replace(/\s+/g, ' ');
}

describe('T-1479 the immigration lines say the real bar', () => {
  it('a spirit of 54.6 reads 54, below 55, in the panel and in the skip line', () => {
    const w = hall(54.6);
    expect(panel(w)).toContain('Hall spirit: Fine (54)');
    expect(panel(w)).toContain('Eligible: no · hall spirit below 55');
    w.until((world) => world.events('ImmigrationSkipped').length > 0, 200);
    const skip = w.events('ImmigrationSkipped')[0]!;
    expect(skip).toMatchObject({ reason: 'spirit', spirit: 54 });
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    expect(log.announce(skip, w.readers, 0)?.line.text).toBe('No immigrants this season: hall spirit must reach 55 (now 54, Fine).');
  });

  it('a spirit of 60 (Fine) is eligible, with nothing said of the spirit', () => {
    const text = panel(hall(60));
    expect(text).toContain('Hall spirit: Fine (60)');
    expect(text).toContain('Eligible: yes');
    expect(text).not.toContain('below');
  });

  it('the hint names the same bar', () => {
    expect(registry.table<{ id: string; text: string }>('hints').byId('hint_immigration')?.text).toContain(`hall spirit is ${IMMIGRATION_SPIRIT_MIN} or more`);
  });
});
