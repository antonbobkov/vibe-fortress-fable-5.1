/** A small hall dug under the grass, in the winter of a later year, with somebody at its door: the tests of 21 § The traveller snowed in. */
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { ImmigrationReader, ImmigrationSystem, TravellerView } from '@systems/immigration';
import { drawTraveller, type TravellerState } from '@systems/immigration/traveller';
import { AnnouncementLog, lineText } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

export const HALL_Z = FLAT_TEST_SURFACE_Z - 1;
const WINTER = 84 * TICKS_PER_DAY;

export interface Larder { meals?: number; drinks?: number }

export interface Hall { w: TestWorld; ids: EntityId[]; under: (x: number, y: number) => TileIndex }

/** A hall of three at a day of winter, its hearth at (28, 26), a door at the foot of its stair at (25, 18). */
export function hall(seed: string, { meals = 60, drinks = 60 }: Larder = {}, year = 2, day = 2): Hall {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: (year - 1) * TICKS_PER_YEAR + WINTER + day * TICKS_PER_DAY - 2 });
  const under = (x: number, y: number): TileIndex => w.index(x, y, HALL_Z);
  w.digRoom(25, 21, HALL_Z, 9, 9);
  w.carve(w.index(25, 18, FLAT_TEST_SURFACE_Z), TileKind.StairsDown);
  w.carve(under(25, 18), TileKind.StairsUp);
  w.carve(under(25, 19), TileKind.Floor);
  w.carve(under(25, 20), TileKind.Floor);
  for (let x = 23; x <= 35; x += 1) for (let y = 17; y <= 31; y += 1) w.discover(under(x, y));
  w.build('hearth', under(28, 26), 'granite');
  w.build('door', under(25, 20), 'granite');
  w.zone('hearth_hall', Array.from({ length: 81 }, (_, k) => under(25 + (k % 9), 21 + Math.floor(k / 9))));
  const ids = [0, 1, 2].map((k) => w.spawnDwarf({ at: under(26 + k, 23), ageYears: 40, skills: { brewing: 3 + k } }));
  if (meals > 0) w.spawnItem('lavish_meal', 'boar_meat', under(33, 21), meals);
  if (drinks > 0) w.spawnItem('drink', 'cavewheat', under(33, 22), drinks);
  w.forceWeather('snow');
  return { w, ids, under };
}

export const immigration = (w: TestWorld): ImmigrationSystem => w.game.world.scheduler.byId('21') as ImmigrationSystem;
export const travellerOf = (w: TestWorld): TravellerView | null => w.readers.of<ImmigrationReader>('21').traveller();
export const answer = (w: TestWorld, say: string): unknown => w.game.world.applyCommand({ type: 'AnswerTraveller', answer: say } as never);

/** Waits with every need of the hall held low, so what the larder loses the guest had. */
export function wait(h: Hall, done: () => boolean, days: number): boolean {
  for (let k = 0; k < days * TICKS_PER_DAY && !done(); k += 1) {
    for (const id of h.ids) if (h.w.game.world.entities.alive(id)) for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) h.w.setNeed(id, need, 0);
    h.w.step(1);
  }
  return done();
}

/** The first seed of a hall whose traveller of Year 2 is as asked. */
export function seedOf(registry: Hall['w']['game']['registry'], asked: (who: NonNullable<ReturnType<typeof drawTraveller>>) => boolean): string {
  for (let k = 0; ; k += 1) {
    const who = drawTraveller(`snowed-in-${k}`, 2, registry, new Set());
    if (who !== null && asked(who)) return `snowed-in-${k}`;
  }
}

/** Somebody of the test's own making, a guest since the knock. */
export function guest(h: Hall, over: Partial<TravellerState> = {}): EntityId {
  wait(h, () => travellerOf(h.w) !== null, 15);
  const sys = immigration(h.w).traveller;
  sys.restore({ ...sys.serialize().traveller as TravellerState, ...over });
  answer(h.w, 'yes');
  h.w.step(1);
  return (sys.serialize().traveller as TravellerState).id;
}

export function say(w: TestWorld, event: GameEvent): string {
  const strings = new Strings(w.game.registry);
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const told = log.announce(event, w.readers, w.tick);
  return told === null ? '' : lineText(told.line, strings);
}

export { roundTrip };
