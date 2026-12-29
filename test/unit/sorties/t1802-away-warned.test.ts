/** T-1802: a horde came while everyone who can fight was abroad, and no line at home said so (27 § Player-facing behavior). */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { AnnouncementLog } from '@ui/announcements';
import { calmTail } from '@ui/raid-lines';
import { sortieDate } from '@ui/sorties/words';
import { strings } from '../ui/ui-fixture';
import { raidHall } from './raid-hall';

describe('T-1802 a warning while a party of ours is out', () => {
  it('says how many are away, where, that they do not know of it, and till when', () => {
    const h = raidHall({ squad: 'copper', minDays: 3 });
    const last = () => h.reader().sent().at(-1)!;
    const said = (): string => {
      const log = new AnnouncementLog(strings, h.w.game.registry);
      log.register(h.w.game.world.registrations.announcements);
      return log.announce({ type: 'ThreatWarning', kind: 'raid', civ: 'gloam', sizeBand: 'horde', edge: 'n', breakers: [] } as unknown as GameEvent, h.w.readers, h.w.tick)!.line.text;
    };
    const plain = said();
    expect(plain).not.toContain('of ours');
    expect(h.send({ hands: [h.home[0]!] })).toBe('ok');
    expect(said()).toBe(plain);
    h.w.until(() => last().state === 'away', 2 * TICKS_PER_DAY);
    const place = h.reader().seenPlace(h.place)?.name;
    const n = h.fighters.length + 1;
    const due = `They are due on ${sortieDate(strings, last().due!)}.`;
    expect(said()).toBe(`${plain} ${n} of ours are away at ${place}, and know nothing of this. ${due}`);
    // One who has come ahead knows; the others do not, and are on the road.
    h.w.until(() => last().runner !== undefined, 14 * TICKS_PER_DAY);
    expect(last().state).toBe('away');
    expect(said()).toBe(`${plain} ${n - 1} of ours are on the way home from ${place}, and know nothing of this. ${due}`);
    h.w.until(() => last().state === 'home', 6 * TICKS_PER_DAY);
    expect(said()).not.toContain('of ours');
  }, 240_000);

  it('names no squad that could be woken while the only one is away', () => {
    const h = raidHall({ squad: 'iron5', minDays: 1 });
    expect(h.send()).toBe('ok');
    expect(calmTail(strings, h.w.readers)).not.toContain('No soldier');
    h.w.until(() => h.reader().sent().at(-1)!.state === 'away', 2 * TICKS_PER_DAY);
    expect(calmTail(strings, h.w.readers)).toBe('No soldier is at home. The alert is Calm: [m] [3] sends the civilians to shelter.');
  }, 120_000);
});
