import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../scenarios/test-world';

/** A dwarf held at the maximum of `need` (the other kept at 0) until it dies; its death's cause and log line. */
function dieOf(need: 'hunger' | 'thirst'): { cause: unknown; lines: string[] } {
  const w = new TestWorld({ seed: `t1358-${need}`, world: 'flat-test', embark: 'none' });
  const id = w.spawnDwarf({ at: w.index(12, 12, FLAT_TEST_SURFACE_Z), name: 'Magnhild Deepwall' });
  // Food at hand: a dwarf dying of thirst has food beside it.
  w.spawnItem('plant_food', 'dimcap', w.index(14, 12, FLAT_TEST_SURFACE_Z), 40);
  const registry = w.game.registry;
  const log = new AnnouncementLog(new Strings(registry), registry);
  log.register(w.game.world.registrations.announcements);
  w.game.world.onEvents((events) => { for (const event of events) log.announce(event, w.readers, w.tick); });
  const other = need === 'hunger' ? 'thirst' : 'hunger';
  for (let hour = 0; hour < 24 * 24 && w.game.world.entities.alive(id); hour += 1) {
    w.setNeed(id, need, 100);
    w.setNeed(id, other, 0);
    w.step(TICKS_PER_DAY / 24);
  }
  const died = w.events('CreatureDied').find((e) => e['id'] === id);
  return { cause: died?.['cause'], lines: log.lines.map((line) => line.text) };
}

describe('T-1358 a dwarf who dies of thirst is told as dying of thirst', () => {
  it('thirst at the maximum for DEHYDRATE_DAYS, with food at hand, kills with cause thirst: "has died of thirst."', () => {
    const { cause, lines } = dieOf('thirst');
    expect(cause).toBe('thirst');
    expect(lines.some((line) => line.includes('Magnhild Deepwall has died of thirst.'))).toBe(true);
    expect(lines.some((line) => line.includes('starved'))).toBe(false);
  }, 120_000);

  it('hunger still reads "has starved to death."', () => {
    const { cause, lines } = dieOf('hunger');
    expect(cause).toBe('starvation');
    expect(lines.some((line) => line.includes('Magnhild Deepwall has starved to death.'))).toBe(true);
  }, 120_000);
});
