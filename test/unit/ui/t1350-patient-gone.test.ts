/**
 * T-1350: play-test 25's log held "{dwarf} is wounded and needs care." after a raid at 4x. The patient was
 * admitted and died in the same frame's ticks, so its entity was gone when the log heard the admission
 * (four of four such lines on `three-years-p2-3-day336`, all of patients dead in the same batch).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

function world() {
  const w = new TestWorld({ seed: 't1350', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return { w, log };
}

describe('T-1350 a line whose dwarf is gone', () => {
  it('a patient gone before the log heard its admission makes no line; one still here is named', () => {
    const { w, log } = world();
    const kept = w.spawnDwarf({ at: w.index(10, 10, Z), name: 'Asa Forgehall' });
    const gone = w.spawnDwarf({ at: w.index(12, 10, Z) });
    const here = log.announce({ type: 'PatientAdmitted', id: kept, hospitalTier: 0 }, w.readers, w.tick);
    expect(here?.line.text).toBe('Asa Forgehall is wounded and needs care.');
    w.game.world.entities.destroy(gone);
    expect(log.announce({ type: 'PatientAdmitted', id: gone, hospitalTier: 0 }, w.readers, w.tick)).toBeNull();
    expect(log.lines.some((line) => line.text.includes('{'))).toBe(false);
  });

  it('any other line of a dwarf the readers no longer know says "a dwarf", never a raw placeholder', () => {
    const { w, log } = world();
    const gone = w.spawnDwarf({ at: w.index(12, 10, Z) });
    w.game.world.entities.destroy(gone);
    const said = log.announce({ type: 'CreatureUnconscious', id: gone }, w.readers, w.tick);
    // An unconscious creature that is not a dwarf has no line at all; a legendary dwarf's line is a note.
    expect(said).toBeNull();
    const legend = log.announce({ type: 'LegendaryReached', id: gone, skill: 'mining', first: true }, w.readers, w.tick);
    expect(legend?.line.text.startsWith('A dwarf')).toBe(true);
    expect(legend?.line.text.includes('{')).toBe(false);
  });
});
