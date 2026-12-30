/**
 * T-1864: many idle dwarves while hundreds of things wait for room, since every stockpile that takes them is full. The
 * Units and Jobs panels say so for as long as it is so, and one hint once in a hall (11 § Player-facing behavior).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TICKS_PER_HOUR } from '@core/constants';
import type { ItemsReader } from '@systems/items';
import { AnnouncementLog } from '@ui/announcements';
import { ROOM_WAIT_IDLE, ROOM_WAIT_THINGS, ROOM_WAIT_THINGS_EACH } from '@ui/constants';
import { HintEngine } from '@ui/hints';
import type { PanelContext } from '@ui/panels/context';
import { drawJobsPanel, JobsPanel } from '@ui/panels/jobs';
import { drawUnitsPanel, UnitsPanel } from '@ui/panels/units';
import { roomWait, roomWaitText } from '@ui/room-wait';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from './ui-fixture';

/** A hall with a full one-tile stockpile for stone, and with so many idle and so much lying about. */
function hall(idle: number, things: number) {
  const w = new TestWorld({ seed: 't1864-room', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const pile = w.zone('stockpile', [w.index(30, 30, Z)]);
  w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'stone' });
  w.spawnItem('raw_stone', 'granite', w.index(30, 30, Z));
  for (let k = 0; k < idle; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z), ageYears: 30 });
  for (let k = 0; k < things; k += 1) w.spawnItem('raw_stone', 'granite', w.index(10 + (k % 20), 40 + (k % 15), Z));
  w.step(10);
  const ctx = { readers: w.readers, registry: w.game.registry, strings, submit: () => {} } as unknown as PanelContext;
  const units = (): string => { const s = surface(48, 60); drawUnitsPanel(s, { col: 0, row: 0, cols: 48, rows: 60 }, new UnitsPanel(), ctx); return s.lines().map((l) => l.trim()).join(' '); };
  const jobs = (): string => { const s = surface(48, 60); drawJobsPanel(s, { col: 0, row: 0, cols: 48, rows: 60 }, new JobsPanel(), ctx); return s.lines().map((l) => l.trim()).join(' '); };
  const ui = defaultUiState(Z);
  const log = new AnnouncementLog(strings, w.game.registry);
  const day = (): void => new HintEngine(w.game.registry, ui, log).onEvents([{ type: 'DayPassed' }], w.readers);
  return { w, pile, units, jobs, log, day };
}

describe('T-1864 the idle have nothing to carry for want of room', () => {
  it('the panels say how much waits and what to do, and the hint comes once', () => {
    const { w, units, jobs, log, day } = hall(ROOM_WAIT_IDLE + 2, ROOM_WAIT_THINGS + 5);
    const wait = roomWait(w.readers as never);
    expect(wait).toMatchObject({ things: ROOM_WAIT_THINGS + 5, kinds: ['stone'] });
    const says = `${ROOM_WAIT_THINGS + 5} things wait for room (most: stone). Every stockpile that takes them is full: lay another [z].`;
    expect(units()).toContain(`${wait!.idle} idle, and ${says}`);
    expect(jobs()).toContain(says);
    day();
    day();
    const hints = log.lines.filter((l) => l.text.includes('for want of room'));
    expect(hints.map((l) => l.text)).toEqual([`☼ ${wait!.idle} dwarves are idle, and ${ROOM_WAIT_THINGS + 5} things lie about for want of room (most: stone). Every stockpile that takes them is full. Lay another [z], or let one have bins: a bin holds many things on one tile.`]);
  });

  it('play-test 65: a young hall is told too: seven idle and 45 things', () => {
    const { units, day, log } = hall(7, 45);
    expect(units()).toContain('7 idle, and 45 things wait for room (most: stone).');
    day();
    expect(log.lines).toHaveLength(1);
  });

  it('nothing is said with few idle, with little waiting, or where there is room', () => {
    // Nobody idle beside much; and all idle beside one thing fewer than six for each, or in a great hall fewer than 300.
    for (const [idle, things] of [[0, ROOM_WAIT_THINGS + 5], [ROOM_WAIT_IDLE + 2, (ROOM_WAIT_IDLE + 2) * ROOM_WAIT_THINGS_EACH - 1], [60, ROOM_WAIT_THINGS - 1]] as const) {
      const { units, jobs, log, day } = hall(idle, things);
      day();
      expect(units() + jobs() + log.lines.map((l) => l.text).join(' ')).not.toContain('for room');
      expect(log.lines).toEqual([]);
    }
    const { w, units } = hall(ROOM_WAIT_IDLE + 2, ROOM_WAIT_THINGS + 5);
    expect(units()).toContain('things wait for room');
    const more = w.zone('stockpile', Array.from({ length: 400 }, (_, k) => w.index(60 + (k % 20), 60 + Math.floor(k / 20), Z)));
    w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: more, filter: 'stone' });
    w.step(TICKS_PER_HOUR + 20);
    expect(w.readers.of<ItemsReader>('13').wantRoom().n).toBeLessThan((ROOM_WAIT_IDLE + 2) * ROOM_WAIT_THINGS_EACH);
    expect(units()).not.toContain('things wait for room');
  });

  it('names bins too when the full stockpiles have none for what goes into them (play-test 64)', () => {
    const things = ROOM_WAIT_THINGS + 5;
    const w = new TestWorld({ seed: 't1864-bins', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const pile = w.zone('stockpile', [w.index(30, 30, Z)]);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: { categories: ['textile'] } })).toEqual({ ok: true });
    w.spawnItem('cloth', 'wool_cloth', w.index(30, 30, Z));
    for (let k = 0; k < ROOM_WAIT_IDLE + 2; k += 1) w.spawnDwarf({ at: w.index(20 + k, 20, Z), ageYears: 30 });
    for (let k = 0; k < things; k += 1) w.spawnItem('cloth', 'flax_cloth', w.index(10 + (k % 20), 40 + Math.floor(k / 20), Z));
    w.step(10);
    const says = (): string => roomWaitText(w.readers as never, strings, 'ui.jobs.room_wait', 'ui.jobs.room_wait_bins');
    expect(roomWait(w.readers as never)).toMatchObject({ kinds: ['textile'], bins: true });
    expect(says()).toMatch(/Every stockpile that takes them is full, and none has bins: give one some \(Most bins\), or lay another \[z\]\.$/);
    // One that wants bins already is no news.
    expect(w.game.world.applyCommand({ type: 'SetStockpileContainers', zoneId: pile, wants: { bin: 1 } })).toEqual({ ok: true });
    w.step(TICKS_PER_HOUR + 10);
    expect(roomWait(w.readers as never)?.bins ?? false).toBe(false);
    expect(says()).not.toContain('bins');
  });
});
