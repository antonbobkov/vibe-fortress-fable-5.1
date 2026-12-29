/** 10 § The harvest evening: the offer and what it asks, what counts, the evening out of doors or by the hearth, and the seed put by. */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { dayOfSeasonOf, hourOf, seasonOf } from '@core/calendar';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import type { HarvestState } from '@systems/dwarves/harvest';
import { deadSince } from '@systems/dwarves/midwinter';
import type { ItemsReader } from '@systems/items';
import { BASE_GROWTH } from '@systems/plants/constants';
import type { MoraleReader } from '@systems/morale';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const DWARVES = 6;
const OFFER = 28 + 15;
const EVENING = 56 + 19;

/** Six dwarves at a hearth on the open ground, with a plot and a still, on the eve of a day of the year. */
function world(seed: string, day: number, year = 1, still = true): { w: TestWorld; ids: EntityId[]; z: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: (year - 1) * TICKS_PER_YEAR + (day - 1) * TICKS_PER_DAY - 2 });
  const z = w.game.world.map.columnSurfaceZ(48, 48);
  w.build('hearth', w.index(48, 48, z), 'granite');
  if (still) w.build('still', w.index(60, 60, z), 'granite');
  const ids = Array.from({ length: DWARVES }, (_, k) => w.spawnDwarf({ at: w.index(45 + k, 46, z), ageYears: 40 }));
  w.zone('farm_plot', Array.from({ length: 4 }, (_, k) => w.index(30 + k, 30, z)));
  return { w, ids, z };
}

const reader = (w: TestWorld): DwarvesReader => w.readers.of<DwarvesReader>('10');
const system = (w: TestWorld): DwarvesSystem => w.game.world.scheduler.byId('10') as DwarvesSystem;
const stock = (w: TestWorld, type: string): number => w.readers.of<ItemsReader>('13').count(type);
const answer = (w: TestWorld, say: string): unknown => w.game.world.applyCommand({ type: 'AnswerHarvest', answer: say } as never);
const thoughts = (w: TestWorld, id: EntityId): string[] => w.readers.of<MoraleReader>('15').thoughts(id).map((t) => t.id);
const fires = (w: TestWorld): number => w.readers.of<BuildingsReader>('14').byType('harvest_fire').length;

function wait(w: TestWorld, ids: readonly EntityId[], done: () => boolean, days: number, sky: 'clear' | 'rain' = 'clear'): void {
  w.forceWeather(sky);
  w.until(() => {
    for (const id of ids) for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(id, need, 0);
    if (w.tick % 200 === 0) w.forceWeather(sky);
    return done();
  }, days * TICKS_PER_DAY);
}

function say(w: TestWorld, event: GameEvent): string {
  const strings = new Strings(w.game.registry);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return lineText(log.announce(event, w.readers, w.tick)!.line, strings);
}

/** One called and with these things brought in, on the eve of its day. */
function called(seed: string, brought: [string, number][], { wood = 20, year = 1, more = {} }: { wood?: number; year?: number; more?: Partial<HarvestState> } = {}): { w: TestWorld; ids: EntityId[] } {
  const { w, ids, z } = world(seed, EVENING, year);
  for (const [key, n] of brought) { const [type, material] = key.split(':') as [string, string]; w.spawnItem(type, material, w.index(70, 70, z), n); }
  if (wood > 0) w.spawnItem('log', 'oak', w.index(72, 70, z), wood);
  const met = (n: number): { met?: true } => (n > 0 ? { met: true } : {});
  const of = (type: string): number => brought.filter(([key]) => key.startsWith(`${type}:`)).length;
  system(w).harvest.restore({
    year, state: 'called', brought: brought.slice(), hands: [[ids[2]!, 9], [ids[0]!, 4]], cellar: ['ale'],
    wants: [{ id: 'crop', kind: 'cabbage', need: 4, met: true }, { id: 'crop', kind: 'turnip', need: 4, met: true }, { id: 'brew', need: 12, ...met(of('drink')) }], ...more,
  });
  return { w, ids };
}
const ALL: [string, number][] = [['drink:cavewheat', 20], ['plant_food:cabbage', 6], ['plant_food:turnip', 9]];
const evening = (w: TestWorld): GameEvent | undefined => w.events('HarvestEvening')[0];

describe('the harvest evening', () => {
  it('is offered late in summer, asks for what this hall can bring in, and counts what comes in from then on', () => {
    const { w, ids, z } = world('harvest-offer', OFFER);
    for (const [k, seed] of ['turnip', 'cabbage', 'barley', 'rye', 'strawberry'].entries()) w.spawnItem('seed', seed, w.index(50 + k, 52, z), 3);
    w.spawnItem('plant_food', 'turnip', w.index(56, 52, z), 40);
    w.spawnItem('drink', 'ale', w.index(57, 52, z), 5);
    w.spawnItem('plant_food', 'strawberry', w.index(58, 54, z), 8);
    expect(answer(w, 'yes')).toEqual({ ok: false, reason: 'no_feast' });
    wait(w, ids, () => w.events('HarvestOffered').length > 0, 2);
    expect([seasonOf(w.tick), dayOfSeasonOf(w.tick)]).toEqual([1, 15]);
    // Barley and strawberries are no crops of autumn, and cabbages sown in autumn come too late: rye first, which the hall has none of. A wine would be new.
    const sow = { by: expect.any(Number) as number, stands: 0 };
    expect(reader(w).harvest()).toEqual({ state: 'offered', days: 32, cellar: ['ale'], drinks: 12, logs: 4, full: false, wants: [
      { id: 'crop', kind: 'rye', need: 4, have: 0, met: false, sow }, { id: 'crop', kind: 'turnip', need: 4, have: 0, met: false, sow }, { id: 'brew', need: 12, have: 0, met: false }] });
    for (const want of reader(w).harvest()!.wants.slice(0, 2)) expect(want.sow!.by).toBeGreaterThanOrEqual(w.tick - TICKS_PER_DAY);
    expect(say(w, w.events('HarvestOffered')[0]!)).toBe('! Shall the hall keep a harvest evening in 32 days? It asks for rye, turnips and a drink of a new kind: [u] [f].');
    expect(answer(w, 'maybe')).toEqual({ ok: false, reason: 'bad_setting' });
    expect(answer(w, 'yes')).toEqual({ ok: true });
    const make = (type: string, material: string, count: number): void => {
      w.spawnItem(type, material, w.index(58, 52, z), count);
      w.step(2);
    };
    make('plant_food', 'rye', 3); make('drink', 'ale', 20);
    expect(w.events('HarvestBrought')).toEqual([]);
    make('plant_food', 'rye', 1);
    expect(say(w, w.events('HarvestBrought')[0]!)).toBe('Rye for the harvest evening: a basket is in. Still wanted: turnips and a drink of a new kind.');
    make('drink', 'strawberry_wine', 20);
    expect(say(w, w.events('HarvestBrought')[1]!)).toBe('A new drink for the harvest evening, of a kind the cellar had not. Still wanted: turnips.');
    make('plant_food', 'turnip', 5);
    expect(say(w, w.events('HarvestBrought')[2]!)).toBe('Turnips for the harvest evening: a basket is in. That is everything.');
    expect(reader(w).harvest()).toMatchObject({ full: true });
    expect(roundTrip(w.game).game.hash()).toBe(w.hash());
  });

  it('with everything there it is kept round a fire out of doors, and the seed put by is better till next autumn', () => {
    const { w, ids } = called('harvest-full', ALL);
    wait(w, ids, () => evening(w) !== undefined, 2);
    expect(dayOfSeasonOf(w.tick)).toBe(19);
    expect(evening(w)).toMatchObject({ grade: 'full', indoors: '', came: DWARVES, hall: DWARVES, kinds: ['cabbage', 'turnip'], extras: ['brew'], ale: 12, best: ids[2] });
    expect(say(w, evening(w)!)).toMatch(/^! The harvest evening: round a fire under the sky, with cabbages, turnips and a drink of a new kind, and nothing wanting\. The whole hall came\. .+ brought in the most, and was told so\.$/);
    expect([stock(w, 'drink'), stock(w, 'plant_food'), stock(w, 'log')]).toEqual([8, 7, 16]);
    expect([fires(w), reader(w).harvestFire() >= 0]).toEqual([1, true]);
    // They sit in a ring round it, each in a place of its own, and nobody is in drink.
    const map = w.game.world.map;
    const fire = map.unpack(reader(w).harvestFire());
    const seats = ids.map((id) => { const p = w.game.world.entities.get(id, C.Position)!; return map.index(p.x, p.y, p.z); });
    expect(new Set(seats).size).toBe(DWARVES);
    for (const seat of seats) { const p = map.unpack(seat); expect(Math.hypot(p.x - fire.x, p.y - fire.y)).toBeLessThanOrEqual(5); }
    expect(ids.map((id) => [reader(w).activityText(id), reader(w).isTipsy(id)])).toEqual(ids.map(() => ['harvest', false]));
    w.step(2);
    for (const id of ids) expect(thoughts(w, id)).toContain('harvest_evening');
    expect(ids.filter((id) => thoughts(w, id).includes('named_at_harvest'))).toEqual([ids[2]]);
    expect(roundTrip(w.game).game.hash()).toBe(w.hash());
    wait(w, ids, () => w.events('HarvestLine').some((e) => e['line'] === 'morning'), 1);
    expect([hourOf(w.tick), fires(w), reader(w).harvestFire()]).toEqual([7, 0, -1]);
    const lines = w.events('HarvestLine');
    expect(lines.map((e) => e['line']).filter((l) => l !== 'tale')).toEqual(['scene', 'morning']);
    expect(say(w, lines.at(-1)!)).toBe('The best of the cabbages and turnips is put by for seed. Next year should be the better for it.');
    expect([reader(w).goodSeed('turnip'), reader(w).goodSeed('rye'), system(w).harvest.goodSeed('turnip', w.tick + TICKS_PER_YEAR)]).toEqual([true, false, false]);
  });

  it('goods of no known material are nothing to stumble over: the hall is asked, and a log of them burns', () => {
    const { w, ids, z } = world('harvest-nameless', OFFER);
    for (const [k, seed] of ['turnip', 'cabbage', 'barley', 'rye'].entries()) w.spawnItem('seed', seed, w.index(50 + k, 54, z), 3);
    const nameless = (type: string, material: string, x: number, n: number): void => {
      const id = w.spawnItem(type, material, w.index(x, 52, z), n) as EntityId;
      w.game.world.entities.get(id, C.Item)!.material = 0;
    };
    nameless('log', 'oak', 52, 20); nameless('drink', 'ale', 54, 5); nameless('seed', 'rye', 56, 2); nameless('plant_food', 'turnip', 58, 2);
    wait(w, ids, () => w.events('HarvestOffered').length > 0, 2);
    expect(reader(w).harvest()).toMatchObject({ state: 'offered', cellar: [] });

    const held = called('harvest-nameless-log', ALL);
    for (const id of held.w.game.world.entities.with(C.Item)) {
      const it = held.w.game.world.entities.get(id, C.Item)!;
      if (held.w.game.registry.table('items').idOf(it.type) === 'log') it.material = 0;
    }
    wait(held.w, held.ids, () => evening(held.w) !== undefined, 2);
    expect(fires(held.w)).toBe(1);
  });

  it('T-1852: they drink first to those who died since midwinter, the unburied too, and not to last winter\'s', () => {
    const { w, ids } = called('harvest-dead', ALL, { year: 2 });
    const kill = (id: EntityId): string => {
      const { name } = w.game.world.entities.get(id, C.Creature)!;
      w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'head', damageType: 'edge', amount: 10_000 } as never);
      w.step(3);
      return name;
    };
    const today = kill(ids[5]!);
    const living = ids.slice(0, 5);
    wait(w, living, () => evening(w) !== undefined, 2);
    expect(evening(w)).toMatchObject({ names: [today] });
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    log.announce(evening(w)!, w.readers, w.tick);
    expect(log.lines.map((l) => l.text)).toEqual([expect.stringContaining('The harvest evening'), expect.stringMatching(new RegExp(`drank.* to ${today}\\.$`))]);
    // A place is left for one who is not buried yet.
    wait(w, living, () => w.events('HarvestLine').some((e) => e['line'] === 'scene'), 1);
    expect(w.events('HarvestLine').find((e) => e['line'] === 'scene')).toMatchObject({ scene: 'empty_place', who: today });
    // Those of before midwinter were drunk to then.
    const died = w.readers.of<BuildingsReader>('14').hallDead()[0]!.died!;
    const at = (day: number): string[] => deadSince({ readers: w.readers } as never, day).map((d) => d.name);
    expect([at(died), at(died + 1)]).toEqual([[today], []]);
  });

  it('T-1852: it comes up again only when it has come up before', () => {
    const { w } = called('harvest-again', ALL);
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const offer = (): string => log.announce({ type: 'HarvestOffered', days: 32 } as never, w.readers, w.tick)!.line.text;
    expect(offer()).toMatch(/^Shall the hall keep a harvest evening in 32 days\?/);
    expect(offer()).toMatch(/^It has come up at supper again\./);
  });

  it('something wanting costs only the seed', () => {
    const { w, ids } = called('harvest-some', [['plant_food:cabbage', 6], ['plant_food:turnip', 9]]);
    wait(w, ids, () => w.events('HarvestLine').some((e) => e['line'] === 'morning'), 3);
    expect(evening(w)).toMatchObject({ grade: 'some', ale: 0 });
    expect(say(w, w.events('HarvestLine').at(-1)!)).toBe('No seed is put by this year, for want of a drink of a new kind. The fire was good all the same.');
    expect(reader(w).goodSeed('turnip')).toBe(false);
    expect(thoughts(w, ids[0]!)).toContain('harvest_evening');
  });

  it('without a log, or in the rain, it is kept by the hearth', () => {
    const { w, ids } = called('harvest-no-wood', ALL, { wood: 0 });
    wait(w, ids, () => evening(w) !== undefined, 2);
    expect(evening(w)).toMatchObject({ indoors: 'wood', grade: 'full' });
    expect([evening(w)!['tile'], fires(w)]).toEqual([undefined, 0]);
    const wet = called('harvest-rain', ALL);
    wait(wet.w, wet.ids, () => evening(wet.w) !== undefined, 2, 'rain');
    expect(say(wet.w, evening(wet.w)!)).toContain('The harvest evening: by the hearth, for the rain, with cabbages, turnips and a drink of a new kind, and nothing wanting.');
    expect(stock(wet.w, 'log')).toBe(20);
  });

  it('declined it goes by without a word, not answered with one line, and nothing is used', () => {
    for (const state of ['declined', 'offered'] as const) {
      const { w, ids } = called(`harvest-${state}`, ALL, { more: { state } });
      wait(w, ids, () => dayOfSeasonOf(w.tick) === 20, 3);
      expect([...w.events('HarvestEvening'), ...w.events('HarvestLine')]).toEqual([]);
      expect(w.events('HarvestPassed').map((e) => say(w, e))).toEqual(state === 'declined' ? [] : ['Nobody said whether to keep the harvest evening, and its day has gone by without one.']);
      expect([stock(w, 'drink'), reader(w).harvest()]).toEqual([20, null]);
      expect(thoughts(w, ids[0]!)).not.toContain('harvest_evening');
    }
  });

  it('an alarm puts it off, and after three evenings it is over with one line', () => {
    const { w, ids } = called('harvest-alarm', ALL);
    w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never);
    wait(w, ids, () => w.events('HarvestPassed').length > 0, 5);
    expect(dayOfSeasonOf(w.tick)).toBe(21);
    expect(evening(w)).toBeUndefined();
    expect(say(w, w.events('HarvestPassed')[0]!)).toBe('The harvest is in, and nobody has sat down to it. The hall had other things to see to.');
    expect(stock(w, 'drink')).toBe(20);
  });

  it('kept on its last evening, past midnight, it is not cut short by the question of midwinter in a large hall', () => {
    const { w, ids } = called('harvest-late', ALL);
    const z = w.game.world.map.columnSurfaceZ(48, 48);
    while (ids.length <= 30) ids.push(w.spawnDwarf({ at: w.index(38 + ids.length % 20, 50 + Math.floor(ids.length / 20), z), ageYears: 40 }));
    w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' } as never);
    wait(w, ids, () => dayOfSeasonOf(w.tick) === 21, 4);
    w.game.world.applyCommand({ type: 'SetAlert', level: 'calm' } as never);
    wait(w, ids, () => fires(w) > 0, 1);
    expect(dayOfSeasonOf(w.tick)).toBe(21);
    wait(w, ids, () => dayOfSeasonOf(w.tick) === 22 && hourOf(w.tick) === 1, 1);
    expect([fires(w), w.events('MidwinterOffered').length]).toEqual([1, 0]);
    wait(w, ids, () => hourOf(w.tick) === 7, 1);
    expect([fires(w), reader(w).harvestFire()]).toEqual([0, -1]);
    wait(w, ids, () => w.events('MidwinterOffered').length > 0, 1);
  });

  it('the second year asks first for what last year\'s table had not, and shows another scene', () => {
    const scenes: unknown[] = [];
    let last: string[] = [];
    for (const year of [2, 3, 4]) {
      const { w, ids } = called('harvest-years', ALL, { year, more: { scenes: last } });
      wait(w, ids, () => w.events('HarvestLine').some((e) => e['line'] === 'scene'), 3);
      scenes.push(w.events('HarvestLine').find((e) => e['line'] === 'scene')!['scene']);
      last = [...last, String(scenes.at(-1))];
    }
    expect(new Set(scenes).size).toBe(3);
    const { w, ids, z } = world('harvest-fresh', OFFER, 2, false);
    for (const [k, seed] of ['turnip', 'rye', 'wyrmtongue'].entries()) w.spawnItem('seed', seed, w.index(50 + k, 52, z), 3);
    // Half of what a hall of six and two more wants takes, of each: what was on the last table comes last.
    system(w).harvest.restore({ year: 1, state: 'held', wants: [], brought: [], hands: [], cellar: [], table: ['rye'] });
    wait(w, ids, () => w.events('HarvestOffered').length > 0, 2);
    expect(reader(w).harvest()!.wants.map((want) => want.kind)).toEqual(['turnip', 'wyrmtongue', 'rye']);
  });

  it('the seed put by gives one more from each plant', () => {
    const yields = [false, true].map((good) => {
      const w = new TestWorld({ seed: 'harvest-yield', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
      const z = w.game.world.map.columnSurfaceZ(48, 48);
      if (good) system(w).harvest.restore({ year: 1, state: 'held', wants: [], brought: [], hands: [], cellar: [], seed: { until: TICKS_PER_YEAR, kinds: ['turnip'] } });
      const tile = w.index(40, 40, z);
      w.zone('farm_plot', [tile]);
      const id = w.plantCrop(tile, 'turnip', 3);
      const crop = w.game.world.entities.get(id, C.Crop)!;
      w.game.world.entities.add(id, C.Crop, { ...crop, growth: 5 * 24 * BASE_GROWTH });
      expect(w.game.world.applyCommand({ type: 'DesignateHarvest', tiles: [tile] } as never).ok).toBe(true);
      w.spawnDwarf({ at: w.index(40, 42, z), skills: { farming: 2 } });
      w.until(() => w.events('CropHarvested').length > 0, 3000);
      return Number(w.events('CropHarvested')[0]!['count']);
    });
    expect(yields[1]! - yields[0]!).toBe(1);
  });

  it('a hall that can bring in nothing is not asked', () => {
    const { w, ids } = world('harvest-nothing', OFFER, 1, false);
    wait(w, ids, () => dayOfSeasonOf(w.tick) >= 18, 4);
    expect(w.events('HarvestOffered')).toEqual([]);
  });
});

