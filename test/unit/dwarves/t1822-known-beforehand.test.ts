/**
 * T-1822 (play-test 60): what a feast asks is known beforehand. The harvest sheet names the last day for sowing, and the
 * place of its fire is known the morning before (10 § The harvest evening).
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { dayOfSeasonOf, hourOf, seasonOf } from '@core/calendar';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { harvestRows } from '@ui/panels/units-harvest';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const system = (w: TestWorld): DwarvesSystem => w.game.world.scheduler.byId('10') as DwarvesSystem;
const reader = (w: TestWorld): DwarvesReader => w.readers.of<DwarvesReader>('10');

describe('T-1822 the harvest sheet', () => {
  /** Six dwarves, a plot, a called harvest evening that asks for turnips, on the morning of a day of the year. */
  function called(seed: string, day: number, under = false): TestWorld {
    const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: (day - 1) * TICKS_PER_DAY - 2 });
    const z = w.game.world.map.columnSurfaceZ(48, 48);
    if (under) {
      // A hall below, with a passage one wide to its only stairs.
      w.digRoom(44, 44, z - 1, 9, 9);
      w.digRoom(53, 48, z - 1, 4, 1);
      w.carve(w.index(57, 48, z - 1), TileKind.StairsUp);
      w.carve(w.index(57, 48, z), TileKind.StairsDown);
      for (let x = 43; x <= 58; x += 1) for (let y = 43; y <= 53; y += 1) w.discover(w.index(x, y, z - 1));
    }
    w.build('hearth', w.index(48, 48, under ? z - 1 : z), 'granite');
    for (let k = 0; k < 6; k += 1) w.spawnDwarf({ at: w.index(45 + k, 46, under ? z - 1 : z), ageYears: 40 });
    w.zone('farm_plot', Array.from({ length: 4 }, (_, k) => w.index(30 + k, 30, z)));
    w.spawnItem('log', 'oak', w.index(72, 70, z), 20);
    system(w).harvest.restore({ year: 1, state: 'called', brought: [], hands: [], cellar: [], wants: [{ id: 'crop', kind: 'turnip', need: 4 }, { id: 'brew', need: 12 }] });
    return w;
  }
  const rows = (w: TestWorld): string[] => {
    const strings = new Strings(w.game.registry);
    return harvestRows({ readers: w.readers, registry: w.game.registry, strings }, reader(w).harvest()!).flat().map((r) => r.text);
  };

  it('names the last day for sowing, then says that it is too late, and counts what stands there', () => {
    const w = called('t1822-sow', 28 + 16);
    w.step(5);
    const sow = reader(w).harvest()?.wants[0]?.sow;
    expect(sow?.by).toBeGreaterThan(w.tick);
    expect(rows(w)).toContain(`From the fields: sow it by ${seasonOf(sow!.by) === 1 ? 'Summer' : 'Autumn'} ${dayOfSeasonOf(sow!.by)}.`);
    const last = called('t1822-last', Math.floor(sow!.by / TICKS_PER_DAY) + 1);
    last.step(5);
    expect(reader(last).harvest()?.wants[0]?.sow?.by).toBe(sow?.by);
    expect(rows(last)).toContain('From the fields: today is the last day to sow it.');
    const late = called('t1822-late', Math.floor(sow!.by / TICKS_PER_DAY) + 2);
    late.step(5);
    expect(rows(late)).toContain('Too late to sow: it would not be ripe in time.');
    const z = w.game.world.map.columnSurfaceZ(48, 48);
    for (let k = 0; k < 4; k += 1) w.plantCrop(w.index(30 + k, 30, z), 'turnip', 2);
    expect(rows(w)).toContain('From the fields: enough of it stands there.');
  });

  it('says before the wants that nothing bought counts, and once more of the drink (play-test 64)', () => {
    const w = called('t1822-bought', 28 + 16);
    w.step(5);
    const page = rows(w);
    const asks = page.indexOf('It asks for:');
    expect(page[asks + 1]).toBe('Only what we bring in or make from now on counts: nothing in store, and nothing bought.');
    expect(page.filter((r) => r.startsWith('From the still'))).toEqual(['From the still, of any crop that makes one. Bought drink does not count.']);
  });

  it('the morning before, the place of the fire is told, or the statue that shuts the way out', () => {
    const say = (w: TestWorld, event: GameEvent): string => {
      const strings = new Strings(w.game.registry);
      const log = new AnnouncementLog(strings, w.game.registry);
      log.register(w.game.world.registrations.announcements);
      return lineText(log.announce(event, w.readers, w.tick)!.line, strings);
    };
    const open = called('t1822-open', 56 + 18);
    open.until(() => open.events('HarvestPlace').length > 0, TICKS_PER_DAY);
    expect([dayOfSeasonOf(open.tick), hourOf(open.tick) < 10]).toEqual([18, true]);
    const event = open.events('HarvestPlace')[0]!;
    const at = open.map.unpack(event['tile'] as number);
    expect(say(open, event)).toBe(`Tomorrow is the harvest evening. The fire will burn at (${at.x},${at.y},z${at.z}), if the sky stays dry.`);
    expect(rows(open)).toContain(`The fire will burn at (${at.x},${at.y},z${at.z}), if the sky stays dry.`);
    open.step(TICKS_PER_DAY / 2);
    expect(open.events('HarvestPlace')).toHaveLength(1);
    expect(roundTrip(open.game).game.world.readers.of<DwarvesReader>('10').harvest()?.place).toEqual(reader(open).harvest()?.place);

    // A hall below: with its passage free the fire burns above, with a statue in it the hall sits below and is told of the statue.
    const free = called('t1822-below', 56 + 18, true);
    free.until(() => free.events('HarvestPlace').length > 0, TICKS_PER_DAY);
    expect(free.events('HarvestPlace')[0]).toMatchObject({ indoors: '' });
    const shut = called('t1822-statue', 56 + 18, true);
    const z = shut.map.columnSurfaceZ(48, 48) - 1;
    shut.build('statue', shut.index(55, 48, z), 'granite');
    shut.until(() => shut.events('HarvestPlace').length > 0, TICKS_PER_DAY);
    const line = `The hall will sit by its hearth: the statue at (55,48,z${z}) shuts the way out.`;
    expect(say(shut, shut.events('HarvestPlace')[0]!)).toBe(`Tomorrow is the harvest evening. ${line}`);
    expect(rows(shut)).toContain(line);
    shut.until(() => shut.events('HarvestEvening').length > 0, 2 * TICKS_PER_DAY);
    expect(say(shut, shut.events('HarvestEvening')[0]!)).toContain('by the hearth, for the statue shuts the way out');
  });
});
