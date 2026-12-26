/**
 * T-1611, T-1612, T-1614, 10 § The Thane's whim: what is made counts whatever becomes of it, what is worn or
 * built counts as had, the hall is the whole room of the hearth, a tile nobody can work is asked of nobody,
 * and the season's wish and idea come on days of their own.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C, ItemFlag } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { EntityId, Quality } from '@core/types';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import { INSPIRE_FIRST_DAY, INSPIRE_LAST_DAY, WISH_DAY } from '@systems/dwarves/constants';
import { whimFacts, whimHad, whimPossible, whimRows } from '@systems/dwarves/whims';
import { AnnouncementLog, lineText } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { whimLine } from '@ui/panels/units';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const Z = 25;
const SEASON = DAYS_PER_SEASON * TICKS_PER_DAY;
const MASTERWORK = 5 as Quality;

/** A Thane and a hearth in a stone hall of 14 × 8, with a Hearth hall zone of 3 × 3 at the fire. */
function hall(seed: string, startTick = 0): { w: TestWorld; thane: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', ...(startTick === 0 ? {} : { startTick }) });
  w.digRoom(10, 10, Z, 14, 8);
  for (let y = 9; y <= 18; y += 1) for (let x = 9; x <= 24; x += 1) w.discover(w.index(x, y, Z));
  const thane = w.spawnDwarf({ at: w.index(12, 16, Z), name: 'Ketil Ironvein' });
  expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' })).toEqual({ ok: true });
  w.build('hearth', w.index(17, 13, Z), 'granite');
  w.zone('hearth_hall', Array.from({ length: 9 }, (_, k) => w.index(16 + (k % 3), 12 + Math.floor(k / 3), Z)));
  w.step(3);
  return { w, thane };
}

function made(w: TestWorld, type: string, material: string, quality: Quality, x = 13): EntityId {
  const id = w.spawnItem(type, material, w.index(x, 16, Z));
  w.game.world.entities.add(id, C.Item, { ...w.game.world.entities.get(id, C.Item)!, quality });
  return id;
}

const view = (w: TestWorld) => w.readers.of<DwarvesReader>('10').whim()!;
const line = (w: TestWorld): string => whimLine({ readers: w.readers, registry: w.game.registry, strings } as PanelContext, view(w)).replace(/\u00a0/g, ' ');
const judged = (w: TestWorld) => w.events('WhimJudged');
const told = (w: TestWorld, event: object): string => {
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return lineText(log.announce(event as never, w.readers, w.tick)!.line, strings).replace(/\u00a0/g, ' ');
};

describe('T-1611 a masterwork, any masterwork', () => {
  it('a bed built the moment it is made meets the wish, and the line names its maker', () => {
    const { w } = hall('t1611-bed');
    const mette = w.spawnDwarf({ at: w.index(14, 16, Z), name: 'Mette Boarspark' });
    w.dwarves.whim = { id: 'whim_masterwork', setTick: 0 };
    const bed = made(w, 'bed', 'oak', MASTERWORK);
    w.game.world.emit({ type: 'ItemCrafted', itemId: bed, crafterId: mette, quality: MASTERWORK });
    w.build('bed', w.index(12, 11, Z), 'oak', 0, bed);
    w.step(2);
    expect(judged(w)).toEqual([expect.objectContaining({ whimId: 'whim_masterwork', met: true, itemId: bed, byId: mette })]);
    expect(told(w, judged(w)[0]!)).toBe('The Thane has seen Mette\'s masterwork bed. It will do: the wish was met.');
  });

  it('one that is worn or built is one the hall has: it is not wished for', () => {
    const { w, thane } = hall('t1611-had');
    const row = whimRows(w.game.registry).find((r) => r.id === 'whim_masterwork')!;
    const had = (): boolean => whimHad(w.readers, w.game.registry, row, thane, whimFacts(w.readers.of<DwarvesReader>('10'), w.game.world.entities));
    expect(had()).toBe(false);
    const bed = made(w, 'bed', 'oak', MASTERWORK);
    w.build('bed', w.index(12, 11, Z), 'oak', 0, bed);
    expect(had()).toBe(true);

    const other = hall('t1611-worn');
    const helm = made(other.w, 'helm', 'bronze', MASTERWORK);
    const it = other.w.game.world.entities.get(helm, C.Item)!;
    other.w.game.world.entities.add(helm, C.Item, { ...it, flags: it.flags | ItemFlag.Owned, ownerId: other.thane } as never);
    other.w.dwarves.whim = { id: 'whim_masterwork', setTick: 0 };
    expect(view(other.w)).toMatchObject({ have: 1, met: true });
  });

  it('twenty fine meals cooked in the season meet the wish though each is eaten; a load keeps the count', () => {
    const { w } = hall('t1611-meals');
    w.dwarves.whim = { id: 'whim_fine_meal', setTick: 0 };
    const cook = (n: number): void => {
      const id = w.spawnItem('fine_meal', 'turnip', w.index(13, 16, Z), n);
      w.game.world.emit({ type: 'ItemCrafted', itemId: id, crafterId: 0, quality: 1 });
      w.step(1);
      w.items.destroy(id, 'eaten');
    };
    cook(10);
    cook(4);
    w.step(TICKS_PER_HOUR);
    expect(judged(w)).toEqual([]);
    expect(line(w)).toContain('14 of 20 fine meals made this season');
    w.replaceGame(roundTrip(w.game).game);
    cook(6);
    w.step(1);
    expect(judged(w)).toEqual([expect.objectContaining({ whimId: 'whim_fine_meal', met: true })]);
  });
});

describe('T-1612 a statue in the hall', () => {
  it('counts anywhere in the room of the hearth, outside the zone drawn there', () => {
    const { w } = hall('t1612-room');
    w.dwarves.whim = { id: 'whim_statue_hall', setTick: 0 };
    w.build('statue', w.index(11, 11, Z), 'bronze');
    expect(view(w)).toMatchObject({ have: 1, met: true });
  });

  it('one behind a door does not, and the line says where it stands', () => {
    const { w } = hall('t1612-other');
    w.digRoom(26, 12, Z, 4, 4);
    w.digRoom(24, 13, Z, 2, 1);
    for (let y = 11; y <= 16; y += 1) for (let x = 24; x <= 30; x += 1) w.discover(w.index(x, y, Z));
    w.build('door', w.index(24, 13, Z), 'oak');
    w.dwarves.whim = { id: 'whim_statue_hall', setTick: 0 };
    w.build('statue', w.index(28, 14, Z), 'bronze');
    expect(view(w)).toMatchObject({ have: 0, met: false });
    expect(line(w)).toMatch(/Not counted: .*bronze statue at \(28,14,z25\), outside the hearth's room\./);
  });
});

describe('T-1611 the other wishes', () => {
  it('a smooth hall asks for no tile under the hearth', () => {
    const { w } = hall('t1611-smooth');
    w.dwarves.whim = { id: 'whim_smooth_hall', setTick: 0 };
    for (let y = 9; y <= 18; y += 1) for (let x = 9; x <= 24; x += 1) if (x !== 17 || y !== 13) w.map.setFlag(w.index(x, y, Z), TileFlag.Smoothed, true);
    w.step(TICKS_PER_HOUR + 1);
    expect(judged(w)).toEqual([expect.objectContaining({ whimId: 'whim_smooth_hall', met: true })]);
  });

  it('a featherbed is not wished for by a Thane with no bedroom', () => {
    const { w, thane } = hall('t1611-feather');
    w.spawnItem('bed', 'oak', w.index(13, 16, Z));
    w.build('clothier', w.index(12, 11, Z), 'oak');
    w.spawnItem('cloth', 'flax_cloth', w.index(14, 16, Z), 6);
    w.spawnItem('feather', 'feather', w.index(15, 16, Z), 4);
    const row = whimRows(w.game.registry).find((r) => r.id === 'whim_featherbed')!;
    expect(whimPossible(w.readers, w.game.registry, row, whimFacts(w.readers.of<DwarvesReader>('10'), w.game.world.entities), thane)).toBe(false);
  });
});

describe('T-1614 the quiet news of a season', () => {
  it('last season\'s miss and the new wish come on day 2', () => {
    const { w } = hall('t1614-wish', SEASON - 5);
    w.dwarves.whim = { id: 'whim_mead', setTick: 0 };
    w.step(10);
    expect([judged(w), w.events('WhimSet')]).toEqual([[], []]);
    w.replaceGame(roundTrip(w.game).game);
    w.step((WISH_DAY - 1) * TICKS_PER_DAY);
    expect(judged(w)).toEqual([expect.objectContaining({ whimId: 'whim_mead', met: false })]);
    expect(w.events('WhimSet')).toHaveLength(1);
  });

  it('an idea comes on a day drawn as the season turns, the same after a load', () => {
    const days = new Set<number>();
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const { w, thane } = hall(`t1614-idea-${seed}`, SEASON - 5);
      w.setSkill(thane, 'weaponsmithing', 16);
      w.step(10);
      const { seasonDay } = (w.game.world.scheduler.byId('10') as DwarvesSystem).inspirations;
      expect(seasonDay).toBeGreaterThanOrEqual(INSPIRE_FIRST_DAY);
      expect(seasonDay).toBeLessThanOrEqual(INSPIRE_LAST_DAY);
      expect((roundTrip(w.game).game.world.scheduler.byId('10') as DwarvesSystem).inspirations.seasonDay).toBe(seasonDay);
      days.add(seasonDay);
    }
    expect(days.size).toBeGreaterThan(2);
  });
});
