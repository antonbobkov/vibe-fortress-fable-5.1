/**
 * A dwarf shut in by forbidden traffic alone says so, and says what to do (24 § Announcements and the log, *Shut away from
 * food*). The labels of the map join him to the food, so his line read "Ranulf Boarpick is starving." for six days, until he
 * died with the wall before him taken down (`reports/audits/2026-12-31-thirst.md`, `three-years-p2-1`).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { forbiddenBefore, shutInNeed } from '@ui/shut-in';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const DEEP = FLAT_TEST_SURFACE_Z - 2;
const starving = (id: EntityId, need: string): GameEvent => ({ type: 'Starving', id, need } as GameEvent);

/** One drift: Ranulf at its west end, the food and the drink at its east end, a tile between them painted `mode`. */
function drift(seed: string, mode: 'normal' | 'forbidden'): { w: TestWorld; id: EntityId; log: AnnouncementLog; gate: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(20, 12, DEEP, 12, 1);
  for (let x = 19; x <= 32; x += 1) for (let y = 11; y <= 13; y += 1) w.discover(w.index(x, y, DEEP));
  const id = w.spawnDwarf({ at: w.index(21, 12, DEEP), name: 'Ranulf Boarpick' });
  w.spawnItem('easy_meal', 'granite', w.index(30, 12, DEEP), 10);
  w.spawnItem('drink', 'ale', w.index(31, 12, DEEP), 10);
  const gate = w.index(25, 12, DEEP);
  w.submit({ type: 'SetTraffic', tiles: [gate], mode });
  w.step(1);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return { w, id, log, gate };
}

describe('a dwarf behind forbidden traffic', () => {
  it('names the tile, goes to it and says what to do, for food and for drink', () => {
    const { w, id, log, gate } = drift('forbidden-way', 'forbidden');
    const food = log.announce(starving(id, 'hunger'), w.readers, 10 * TICKS_PER_DAY);
    expect(lineText(food!.line, strings)).toBe(`! Ranulf Boarpick is starving: traffic is forbidden at (25,12,z${DEEP}), the only way to food. Paint it normal: [d], Traffic.`);
    expect(food!.focus).toBe(gate);
    const drink = log.announce(starving(id, 'thirst'), w.readers, 10 * TICKS_PER_DAY + 5);
    expect(drink!.line.text).toBe(`Ranulf Boarpick is dying of thirst: traffic is forbidden at (25,12,z${DEEP}), the only way to drink. Paint it normal: [d], Traffic.`);
    expect(drink!.severity).toBe('danger');
    w.game.world.entities.get(id, C.Needs)!.hunger = 100;
    expect(shutInNeed(w.readers, id)).toBe('hunger');
  });

  it('says nothing of it when the way is free, when food lies on his side, and once the tile is painted normal', () => {
    const free = drift('free-way', 'normal');
    expect(forbiddenBefore(free.w.readers, free.id, 'hunger')).toBe(-1);
    const { w, id, log, gate } = drift('forbidden-then-free', 'forbidden');
    w.spawnItem('drink', 'ale', w.index(22, 12, DEEP), 1);
    expect(forbiddenBefore(w.readers, id, 'thirst')).toBe(-1);
    expect(forbiddenBefore(w.readers, id, 'hunger')).toBe(gate);
    w.submit({ type: 'SetTraffic', tiles: [gate], mode: 'normal' });
    w.step(1);
    expect(forbiddenBefore(w.readers, id, 'hunger')).toBe(-1);
    log.announce(starving(id, 'hunger'), w.readers, 10 * TICKS_PER_DAY);
    expect(log.lines.at(-1)?.text).toBe('Ranulf Boarpick is starving.');
  });
});
