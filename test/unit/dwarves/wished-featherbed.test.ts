/** 10 § The Thane's whim, *A bed made up first*: while the Thane wishes for a featherbed, haulers bring the feather bedding to the Thane's own bed before any other. */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

const Z = 25;
const NEEDS = ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const;

/** A room with another dwarf's bed built first, beside the goods, and the Thane's in a bedroom at the far end. */
function hall(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.digRoom(10, 10, Z, 24, 5);
  for (let y = 9; y <= 15; y += 1) for (let x = 9; x <= 34; x += 1) w.discover(w.index(x, y, Z));
  const other = w.build('bed', w.index(12, 10, Z), 'oak');
  const own = w.build('bed', w.index(32, 10, Z), 'oak');
  const thane = w.spawnDwarf({ at: w.index(14, 13, Z) });
  const room = w.zone('bedroom', [31, 32, 33].flatMap((x) => [10, 11].map((y) => w.index(x, y, Z))));
  expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' })).toEqual({ ok: true });
  expect(w.game.world.applyCommand({ type: 'AssignRoom', zoneId: room, dwarfId: thane })).toEqual({ ok: true });
  const b14 = w.readers.of<BuildingsReader>('14');
  const stuffed = (type: string, stuffing: string): EntityId => {
    const id = w.spawnItem(type, 'flax_cloth', w.index(12, 12, Z));
    w.items.setStuffing?.(id, w.game.registry.table('materials').index(stuffing));
    return id;
  };
  const step = (n: number, done: () => boolean = () => false): void => {
    for (let k = 0; k < n && !done(); k += 1) { for (const need of NEEDS) w.setNeed(thane, need, 0); w.step(1); }
  };
  const wish = (): void => { w.dwarves.whim = { id: 'whim_featherbed', setTick: w.tick }; };
  return { w, b14, other, own, thane, stuffed, step, wish };
}

describe('the featherbed the Thane wishes for', () => {
  it('without the wish the bedding goes to the first bed; with it, to the Thane\'s, and the wish is met', () => {
    const plain = hall('wished-plain');
    plain.stuffed('bedding', 'feather');
    plain.step(600, () => plain.b14.held(plain.other).length > 0);
    expect(plain.b14.held(plain.other)).toHaveLength(1);

    const h = hall('wished-feather');
    h.wish();
    const pieces = [h.stuffed('bedding', 'feather'), h.stuffed('pillow', 'feather')];
    h.step(2000, () => h.w.events('WhimJudged').length > 0);
    expect([...h.b14.held(h.own)].sort()).toEqual(pieces);
    expect(h.b14.held(h.other)).toEqual([]);
    expect(h.w.events('WhimJudged')).toEqual([expect.objectContaining({ whimId: 'whim_featherbed', met: true })]);
    // Met, it asks for nothing more.
    expect(h.w.readers.of<DwarvesReader>('10').whimBed()).toBeNull();
  });

  it('the feathers take the place of the wool it held, which is laid out and goes to the other bed', () => {
    const h = hall('wished-straw');
    const wool = [h.stuffed('bedding', 'wool'), h.stuffed('pillow', 'wool')];
    const b = h.w.game.world.entities.get(h.own, C.Building)!;
    for (const id of wool) h.w.items.install?.(id);
    h.w.game.world.entities.add(h.own, C.Building, { ...b, held: wool });
    h.wish();
    const feathers = [h.stuffed('bedding', 'feather'), h.stuffed('pillow', 'feather')];
    h.step(4000, () => h.b14.held(h.other).length === 2);
    expect([...h.b14.held(h.own)].sort()).toEqual(feathers);
    expect([...h.b14.held(h.other)].sort()).toEqual(wool);
  });

  it('a wish calls back the pieces that wait to be carried to another bed; wool goes on to it', () => {
    const h = hall('wished-called-back');
    h.w.setLabor(h.thane, 'hauling', false);
    const feather = h.stuffed('bedding', 'feather');
    h.step(20);
    const holder = (id: EntityId): unknown => h.w.readers.of<JobsReader>('11').byKey(`haul:${id}`)?.data['holder'];
    expect(holder(feather)).toBe(h.other);
    h.wish();
    const wool = h.stuffed('bedding', 'wool');
    h.step(20);
    expect(holder(feather)).toBe(h.own);
    expect(holder(wool)).toBe(h.other);
    expect(roundTrip(h.w.game).game.hash()).toBe(h.w.game.hash());
  });
});
