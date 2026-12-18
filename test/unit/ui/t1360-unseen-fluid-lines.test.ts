/**
 * T-1360: obsidian and mist in a cavern nobody has seen have no line; a day's obsidian is one line
 * with a count and a place; the mist "fills the hall" only in a zone, else "the cavern".
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z - 10;

function fixture() {
  const w = new TestWorld({ seed: 't1360', world: 'flat-test', embark: 'none' });
  for (let x = 10; x <= 20; x += 1) for (let y = 10; y <= 12; y += 1) w.carve(w.index(x, y, Z), TileKind.Floor);
  w.step(1);
  const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const say = (event: Record<string, unknown>, tick: number) => log.announce(event as unknown as GameEvent, w.readers, tick);
  return { w, log, say };
}

describe('T-1360 obsidian lines', () => {
  it('none for undiscovered tiles; a day\'s discovered ones are one line with the count and a place', () => {
    const { w, log, say } = fixture();
    const day = 10 * TICKS_PER_DAY;
    for (let x = 10; x <= 15; x += 1) expect(say({ type: 'ObsidianFormed', tile: w.index(x, 10, Z) }, day + x)).toBeNull();
    expect(log.lines.some((l) => l.text.startsWith('Obsidian'))).toBe(false);
    for (let x = 10; x <= 13; x += 1) w.discover(w.index(x, 11, Z));
    for (let x = 10; x <= 13; x += 1) say({ type: 'ObsidianFormed', tile: w.index(x, 11, Z) }, day + 100 + x);
    const lines = log.lines.filter((l) => l.text.startsWith('Obsidian'));
    expect(lines).toHaveLength(1);
    expect(lines[0]?.text).toBe(`Obsidian has formed: 4 tiles near (10,11,z${Z}).`);
    expect(lines[0]?.focus).toBe(w.index(10, 11, Z));
    // A new day starts a new line.
    say({ type: 'ObsidianFormed', tile: w.index(12, 11, Z) }, day + TICKS_PER_DAY + 5);
    expect(log.lines.filter((l) => l.text.startsWith('Obsidian')).map((l) => l.text).at(-1)).toBe(`Obsidian has formed: 1 tile near (12,11,z${Z}).`);
  });
});

describe('T-1360 mist lines', () => {
  it('none in an unseen cavern; "the cavern" outside a zone; "the hall" in one', () => {
    const { w, log, say } = fixture();
    const tiles = [w.index(16, 10, Z), w.index(17, 10, Z)];
    expect(say({ type: 'MistProduced', tiles }, 100)).toBeNull();
    for (const t of tiles) w.discover(t);
    say({ type: 'MistProduced', tiles }, 200);
    expect(log.lines.at(-1)?.text).toBe("A waterfall's mist fills the cavern.");
    expect(log.lines.at(-1)?.focus).toBe(tiles[0]);
    w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'meeting_area', tiles: [w.index(17, 10, Z)] });
    w.step(1);
    say({ type: 'MistProduced', tiles }, 5 * TICKS_PER_DAY);
    expect(log.lines.at(-1)?.text).toBe("A waterfall's mist fills the hall.");
  });
});
