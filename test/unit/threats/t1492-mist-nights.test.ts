/**
 * T-1492: the mist nights of the black mere (18 § Mist nights): the warning a day ahead, the drowned, the bog
 * bodies the mere gives up, their burial, and the quiet at the end of them.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { regionSpec } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import type { ForagingReader } from '@systems/foraging';
import type { ItemsReader } from '@systems/items';
import type { TerrainReader } from '@systems/terrain';
import type { ThreatsReader } from '@systems/threats';
import { MIST_DAYS_MAX, MIST_DAYS_MIN } from '@systems/threats/constants';
import type { MistState } from '@systems/threats/mist';
import { AnnouncementLog } from '@ui/announcements';
import { materialItemName } from '@ui/messages';
import { mistLines } from '@ui/panels/threats';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

/** A taiga map with the mere, in the first summer (its water open), at noon of its first day here. */
function mereWorld(seed: string): TestWorld {
  const spec = regionSpec(seed, { biome: 'taiga', relief: 1, traits: ['black_mere'] });
  const w = new TestWorld({ seed, world: 'local', spec, embark: 'none', startTick: 40 * TICKS_PER_DAY + 12 * TICKS_PER_HOUR });
  w.step(TICKS_PER_HOUR + 1);
  return w;
}
const mistOf = (w: TestWorld): MistState => (w.game.world.scheduler.byId('18') as unknown as { mist: MistState }).mist;
const seen = (w: TestWorld) => w.readers.of<ThreatsReader>('18').mist()!;
const mere = (w: TestWorld) => w.readers.of<TerrainReader>('03').mere()!;
const today = (w: TestWorld): number => Math.floor(w.game.world.calendar.tick / TICKS_PER_DAY);
const drowned = (w: TestWorld): EntityId[] => {
  const kind = w.game.registry.table('creatures').index('drowned_dead');
  return w.game.world.entities.with(C.Creature).filter((id) => w.game.world.entities.get(id, C.Creature)?.species === kind);
};
const tileOf = (w: TestWorld, id: EntityId): TileIndex => {
  const p = w.game.world.entities.get(id, C.Position)!;
  return w.game.world.map.index(p.x, p.y, p.z);
};
/** The night is announced this evening. */
function warn(w: TestWorld): void {
  mistOf(w).nextDay = today(w) + 1;
  const n = w.events('MistGathering').length;
  w.until(() => w.events('MistGathering').length > n, TICKS_PER_DAY);
  expect(w.events('MistGathering')).toHaveLength(n + 1);
}
/** To the first hour of the night announced, the tick its dusk is told. */
function dusk(w: TestWorld): void {
  const n = w.events('RestlessRose').length + w.events('MistPassed').length;
  w.until(() => w.events('RestlessRose').length + w.events('MistPassed').length > n, TICKS_PER_DAY + 2);
}
function dawn(w: TestWorld): void {
  w.until(() => seen(w).state !== 'night', TICKS_PER_DAY);
  w.step(2);
}
const say = (w: TestWorld, type: string): string[] => {
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  return w.events(type as never).map((e) => log.announce(e, w.readers, w.game.world.calendar.tick)?.line.text ?? '');
};

describe('T-1492 the mist nights', () => {
  it('are drawn on a map with a mere, and never on another', () => {
    const w = mereWorld('t1492-drawn');
    const wait = mistOf(w).nextDay - today(w);
    expect(wait).toBeGreaterThanOrEqual(MIST_DAYS_MIN);
    expect(wait).toBeLessThanOrEqual(MIST_DAYS_MAX);
    expect(seen(w)).toEqual({ state: 'still', count: 0, night: 0, bodies: [], buried: 0, total: mere(w).bodies.length });

    const plain = new TestWorld({ seed: 't1492-plain', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const before = JSON.stringify((plain.game.world.scheduler.byId('18')!.serialize() as { rng: unknown }).rng);
    plain.step(TICKS_PER_HOUR + 1);
    const after = plain.game.world.scheduler.byId('18')!.serialize() as { rng: unknown; mist?: unknown };
    expect(after.mist).toBeUndefined();
    expect(JSON.stringify(after.rng)).toBe(before);
    expect(plain.readers.of<ThreatsReader>('18').mist()).toBeNull();
  });

  it('are warned a day ahead; the drowned come out on the shore as one party, are gone at sunrise with no raid beaten, and the mere gives up a body with its find', () => {
    const w = mereWorld('t1492-night');
    warn(w);
    const warned = w.game.world.calendar.tick;
    mistOf(w).count = 3;
    const back = roundTrip(w.game).game;
    expect(back.hash()).toBe(w.game.hash());
    expect(back.world.readers.of<ThreatsReader>('18').mist()).toEqual(seen(w));
    const lines = (): string[] => mistLines({ strings, readers: w.readers }, w.readers.of<ThreatsReader>('18')).map((l) => l.text);
    expect(lines()).toEqual(['Coming tomorrow night:', `mist on the mere: 3 drowned (0 of ${seen(w).total} buried)`]);
    const shore = w.readers.of<TerrainReader>('03').mereShore();
    expect(shore, 'T-1509: the warning goes to the shore').toContain(w.events('MistGathering')[0]!['tile']);
    dusk(w);
    expect(w.game.world.calendar.tick - warned).toBe(TICKS_PER_DAY);
    expect(w.events('RestlessRose').map((e) => [e['count'], e['rising']])).toEqual([[3, 'drowned_dead']]);
    expect(seen(w).state).toBe('night');
    const dead = drowned(w);
    expect(w.readers.of<ForagingReader>('09').isHuntable('drowned_dead'), 'no game for the hunters').toBe(false);
    expect(dead).toHaveLength(3);
    expect(new Set(dead.map((id) => tileOf(w, id))).size).toBe(3);
    for (const id of dead) expect(shore).toContain(tileOf(w, id));
    expect(new Set(dead.map((id) => w.game.world.entities.get(id, C.Hostile)!.partyId)).size).toBe(1);

    const first = mistOf(w).queue[0]!;
    const { total } = seen(w);
    dawn(w);
    expect(drowned(w)).toEqual([]);
    expect(w.events('RaidEnded')).toEqual([]);
    expect(say(w, 'CreatureDied').at(-1)).toBe('3 drowned dead have gone back to the water.');
    expect(seen(w)).toMatchObject({ state: 'still', count: 0, buried: 0, total });
    const [body] = seen(w).bodies;
    const items = w.readers.of<ItemsReader>('13');
    expect(items.tileOf(body!)).toBe(first.tile);
    expect(materialItemName('bone', items.def(items.get(body!)!.type)!), 'no bone bog body').toBe('bog body');
    const find = w.game.world.entities.with(C.Item).filter((id) => items.tileOf(id) === first.tile && id !== body);
    expect(find.map((id) => w.game.registry.table<{ id: string }>('items').byIndex(items.get(id)!.type)?.id)).toEqual([first.find!.type]);
    const at = w.game.world.map.unpack(first.tile);
    expect(say(w, 'BogBodySurfaced')[0]).toMatch(new RegExp(`^The mere has given up a body at \\(${at.x},${at.y},z${at.z}\\), and an? (gold|bronze) (ring|amulet) with it\\. 0 of ${total} are buried\\. Bury it before the next mist\\. No coffin stands free: build one \\[b\\]\\.$`));
    expect(mistOf(w).nextDay - today(w)).toBeGreaterThanOrEqual(MIST_DAYS_MIN);
  });

  it('raise a body left unburied where it lies, named in the warning, and it goes back to the mere without its find', () => {
    const w = mereWorld('t1492-body');
    warn(w);
    dusk(w);
    dawn(w);
    const [body] = seen(w).bodies;
    const far = w.index(24, 24, w.game.world.map.columnSurfaceZ(24, 24));
    w.game.world.services.items!.dropAt(body!, far);
    const { total } = seen(w);
    warn(w);
    expect(w.events('MistGathering')[1]!['bodies']).toEqual([{ itemId: body, tile: far }]);
    const at = w.game.world.map.unpack(far);
    expect(say(w, 'MistGathering')[1]).toContain(`The bog body at (${at.x},${at.y},z${at.z}) will get up where it lies unless it is buried first.`);
    const count = mistOf(w).count!;
    dusk(w);
    expect(drowned(w)).toHaveLength(count + 1);
    expect(drowned(w).some((id) => tileOf(w, id) === far)).toBe(true);
    expect(w.game.world.entities.has(body!, C.Item)).toBe(false);
    w.step(2);
    expect(seen(w)).toMatchObject({ bodies: [], total });
    expect(mistOf(w).queue.filter((d) => d.find === undefined)).toHaveLength(1);
  });

  it('let a body lie while the merchants hold it, and raise it again once a lost caravan has left it behind', () => {
    const w = mereWorld('t1492-merchants');
    warn(w);
    dusk(w);
    dawn(w);
    const body = seen(w).bodies[0]!;
    const { total } = seen(w);
    const items = w.game.world.services.items!;
    items.setFlag(body, ItemFlag.Merchant, true);
    expect(seen(w)).toMatchObject({ bodies: [], total });
    warn(w);
    expect(w.events('MistGathering')[1]!['bodies']).toEqual([]);
    dusk(w);
    expect(w.game.world.entities.has(body, C.Item), 'the merchants keep it').toBe(true);
    dawn(w);
    items.setFlag(body, ItemFlag.Merchant, false);
    expect(seen(w).bodies).toContain(body);
    warn(w);
    dusk(w);
    expect(w.game.world.entities.has(body, C.Item)).toBe(false);
    w.step(2);
    expect(seen(w).total).toBe(total);
  });

  it('pass with nothing walking when the shore has no way out, and when the mere has frozen since the warning; a frozen mere is not announced', () => {
    const w = mereWorld('t1492-passed');
    const { map } = w.game;
    const terrain = w.readers.of<TerrainReader>('03') as unknown as { mereShore(): TileIndex[] };
    const open = terrain.mereShore;
    warn(w);
    terrain.mereShore = () => [];
    dusk(w);
    terrain.mereShore = open;
    expect(w.events('MistPassed').map((e) => e['reason'])).toEqual(['no_way']);
    expect(drowned(w)).toEqual([]);
    dawn(w);
    expect(seen(w).bodies, 'the mere still gives one up').toHaveLength(1);

    const read = map.fluidFrozenAt.bind(map);
    warn(w);
    map.fluidFrozenAt = () => true;
    dusk(w);
    expect(w.events('MistPassed').map((e) => e['reason'])).toEqual(['no_way', 'frozen']);
    expect(seen(w).state).toBe('still');
    mistOf(w).nextDay = today(w) + 1;
    w.step(2 * TICKS_PER_DAY);
    expect(w.events('MistGathering'), 'the ice holds the mist off').toHaveLength(2);
    map.fluidFrozenAt = read;
    w.until(() => w.events('MistGathering').length === 3, TICKS_PER_DAY);
    expect(seen(w).state).toBe('gathering');
  });

  it('end when the mere has no more dead: buried, or sold, the last calls off the night announced', () => {
    const w = mereWorld('t1492-quiet');
    const m = mistOf(w);
    m.queue.length = 2;
    for (let k = 0; k < 2; k += 1) {
      warn(w);
      dusk(w);
      dawn(w);
      if (k === 0) {
        const id = seen(w).bodies[0]!;
        w.game.world.services.items!.destroy(id, 'buried');
        w.game.world.events.emit({ type: 'RemainsBuried', itemId: id, kind: 'bog_body', coffinId: 0, tombTier: 0, byId: 0 } as never);
        w.step(2);
        expect(seen(w)).toMatchObject({ state: 'still', buried: 1, total: 2 });
        expect(say(w, 'RemainsBuried')).toEqual(['A bog body is buried. 1 of 2.']);
      }
    }
    warn(w);
    const last = seen(w).bodies[0]!;
    w.game.world.services.items!.setFlag(last, ItemFlag.Merchant, true);
    w.step(TICKS_PER_HOUR + 2);
    expect(w.events('MereQuiet'), 'sold, and still at the depot').toEqual([]);
    w.game.world.services.items!.destroy(last, 'caravan_departed');
    w.step(2);
    expect(w.events('MereQuiet').map((e) => [e['buried'], e['total']])).toEqual([[1, 2]]);
    expect(say(w, 'MereQuiet')).toEqual(['The mere has no more dead to give up. The black mere is quiet.']);
    expect(seen(w).state).toBe('quiet');
    expect(w.game.world.fortress.milestones.map((x) => x.id)).toContain('m_mere_quiet');
    const nights = w.events('RestlessRose').length;
    w.step(3 * TICKS_PER_DAY);
    expect([w.events('RestlessRose').length, w.events('MistGathering').length]).toEqual([nights, 3]);
  });
});
