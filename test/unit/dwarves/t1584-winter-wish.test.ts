/** T-1584, 10 § The Thane's whim, Winters: the first winter's wish is one the hall can meet indoors. */
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import { WISH_TIER_GAP_EACH } from '@systems/dwarves/constants';
import { whimFacts, whimsToDraw } from '@systems/dwarves/whims';
import { AnnouncementLog, lineText } from '@ui/announcements';
import type { PanelContext } from '@ui/panels/context';
import { whimLine } from '@ui/panels/units';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const Z = 25;
const WINTER = 84 * TICKS_PER_DAY;

/** A Thane, a hearth in a rough stone hall, and what the test puts beside them. */
function hall(seed: string, startTick: number): { w: TestWorld; thane: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });
  w.digRoom(10, 10, Z, 14, 8);
  for (let y = 9; y <= 18; y += 1) for (let x = 9; x <= 24; x += 1) w.discover(w.index(x, y, Z));
  const thane = w.spawnDwarf({ at: w.index(12, 16, Z), name: 'Ketil Ironvein' });
  expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' })).toEqual({ ok: true });
  w.build('hearth', w.index(17, 13, Z), 'granite');
  w.zone('hearth_hall', Array.from({ length: 14 * 8 }, (_, k) => w.index(10 + (k % 14), 10 + Math.floor(k / 14), Z)));
  w.step(3);
  return { w, thane };
}

const draw = (w: TestWorld, thane: number, when: { winter: boolean; first: boolean }, last: { id: string | null; missed: boolean } = { id: null, missed: false }): string[] =>
  whimsToDraw(w.readers, w.game.registry, whimFacts(w.readers.of<DwarvesReader>('10'), w.game.world.entities), thane, when, last).map((row) => row.id);

const line = (w: TestWorld): string => whimLine({ readers: w.readers, registry: w.game.registry, strings } as PanelContext, w.readers.of<DwarvesReader>('10').whim()!);

function say(w: TestWorld, event: GameEvent): string {
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return lineText(log.announce(event, w.readers, w.tick)!.line, strings);
}

describe('T-1584 the first winter wish', () => {
  it('is drawn from the rows within reach; any other season from all', () => {
    const { w, thane } = hall('t1584-draw', WINTER - TICKS_PER_DAY);
    // The hall is Fine: Grand is 172 points off.
    const first = draw(w, thane, { winter: true, first: true });
    expect(first).toEqual(['whim_smooth_hall']);
    expect(draw(w, thane, { winter: false, first: true })).toEqual(['whim_hall_tier', 'whim_smooth_hall']);
    expect(draw(w, thane, { winter: true, first: false })).toEqual(['whim_hall_tier', 'whim_smooth_hall']);
    // A statue in stock is a wish to be met by placing it, and last season's miss makes way for another.
    w.spawnItem('statue', 'granite', w.index(12, 12, Z));
    expect(draw(w, thane, { winter: true, first: true })).toEqual(['whim_statue_hall', 'whim_smooth_hall']);
    expect(draw(w, thane, { winter: true, first: true }, { id: 'whim_statue_hall', missed: true })).toEqual(['whim_smooth_hall']);
    expect(draw(w, thane, { winter: true, first: true }, { id: 'whim_smooth_hall', missed: true })).toEqual(['whim_statue_hall']);
    // What lies in stock only waits to be placed, and the Thane's line says so.
    w.dwarves.whim = { id: 'whim_statue_hall', setTick: 0 };
    expect(line(w)).toMatch(/0 of\s1 in place, not yet\. In stock to place: 1 statue\. \[p\] places it\.$/);
    expect(say(w, { type: 'WhimSet', thaneId: thane, whimId: 'whim_statue_hall' })).toMatch(/in place\. In stock to place: 1 statue\. Build \[b\]\.$/);
  });

  it('a grander hall is a wish of a hall with the hands for it (play-test 62: a royal one, 589 points off, for eleven)', () => {
    const { w, thane } = hall('t1848-size', 40 * TICKS_PER_DAY);
    w.step(TICKS_PER_DAY);
    const buildings = w.readers.of<BuildingsReader>('14');
    expect(buildings.hearthHallTier()).toBe(3);
    const off = 400 - buildings.roomScore(buildings.hearthHallZone())!.score;
    const enough = Math.ceil(off / WISH_TIER_GAP_EACH);
    expect(enough).toBeGreaterThan(2);
    const season = { winter: false, first: true };
    for (let n = 2; n < enough; n += 1) w.spawnDwarf({ at: w.index(12, 15, Z) });
    expect(draw(w, thane, season)).toEqual(['whim_smooth_hall']);
    w.spawnDwarf({ at: w.index(12, 15, Z) });
    expect(draw(w, thane, season)).toEqual(['whim_hall_tier', 'whim_smooth_hall']);
  });

  it('a smooth hall: the note says how, a reminder comes a week before the end, and the last tile meets it', () => {
    const { w } = hall('t1584-smooth', WINTER + TICKS_PER_DAY - 5);
    w.newSeason(3);
    w.step(1);
    const set = w.events('WhimSet')[0]!;
    expect(set).toMatchObject({ whimId: 'whim_smooth_hall' });
    expect(say(w, set)).toMatch(/^Ketil Ironvein, Thane, wishes for a smooth hearth hall by the end of the season: 0 of\u00a01\d\d tiles smoothed\. Smooth its floor and walls with Designate \[d\]\.$/);
    expect(line(w)).toMatch(/not yet\. Smooth its floor and walls with Designate \[d\]\.$/);

    const tiles: number[] = [];
    for (let y = 9; y <= 18; y += 1) for (let x = 9; x <= 24; x += 1) tiles.push(w.index(x, y, Z));
    const last = w.index(11, 11, Z);
    for (const t of tiles.filter((i) => i !== last)) w.map.setFlag(t, TileFlag.Smoothed, true);
    w.step(TICKS_PER_HOUR);
    expect(w.events('WhimJudged')).toEqual([]);
    const { have, count, met } = w.readers.of<DwarvesReader>('10').whim()!;
    expect([count - have, met]).toEqual([1, false]);

    const late = hall('t1584-late', WINTER + 21 * TICKS_PER_DAY - 5).w;
    late.dwarves.whim = { id: 'whim_smooth_hall', setTick: WINTER };
    late.step(10);
    const waiting = late.events('WhimWaiting')[0]!;
    expect(waiting).toMatchObject({ whimId: 'whim_smooth_hall', daysLeft: 7 });
    expect(say(late, waiting)).toMatch(/^The Thane still waits for a smooth hearth hall: 0 of\u00a01\d\d tiles smoothed, 7 days left\. Smooth its floor and walls/);

    w.map.setFlag(last, TileFlag.Smoothed, true);
    w.step(TICKS_PER_HOUR + 1);
    expect(w.events('WhimJudged')).toEqual([expect.objectContaining({ whimId: 'whim_smooth_hall', met: true })]);
  });
});
