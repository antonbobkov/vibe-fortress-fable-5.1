/** T-1812: the small lines of play-test 59 that stand in the log and the status bar. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { AnnouncementLog } from '@ui/announcements';
import { statusFields } from '@ui/status';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;

describe('T-1812 after the siege', () => {
  it('Hearth with no foe about is said once more a day later, and stands in the status bar', () => {
    const w = new TestWorld({ seed: 't1812', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.spawnDwarf({ at: w.index(20, 20, z) });
    const log = new AnnouncementLog(strings, w.game.registry);
    const alert = (level: string): void => { w.game.world.applyCommand({ type: 'SetAlert', level } as never); };
    const bar = (): string => statusFields(w.readers, strings, z, 1).join(' ');
    alert('hearth');
    expect(bar()).toContain('Hearth alert');
    log.append('alert', 'The goblin siege is gone.', 0, undefined, undefined, 'announce.raid_gone');
    expect(log.alertStillUp(w.readers, 10)).toBeNull();
    expect(log.alertStillUp(w.readers, TICKS_PER_DAY)?.line.text).toMatch(/^No foe is about, and the alert is still Hearth/);
    expect(log.alertStillUp(w.readers, 2 * TICKS_PER_DAY)).toBeNull();
    // A foe in view takes the place of the word.
    const foe = w.spawnCreature('gloam_warrior', w.index(30, 20, z), 'hostile:gloam');
    w.game.world.entities.add(foe, C.Hostile, { partyId: 0, role: 'warrior', behaviorState: 'attack', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    expect(bar()).not.toContain('Hearth alert');
    w.game.world.entities.destroy(foe);
    alert('calm');
    expect(bar()).not.toContain('Hearth alert');
  });
});
