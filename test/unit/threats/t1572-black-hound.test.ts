/** T-1572: 18 § Great beasts: the black hound, which comes for one dwarf, named days ahead. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { BuildingsSystem } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { killCreature } from '@systems/health/tick';
import { markDwarf } from '@systems/threats/beast-marked';
import type { WeatherReader } from '@systems/weather/reader';
import { beastComes, beastHall, beastState, HALL, Z } from '../../scenarios/beast-arena';

/** Noon of an autumn day. */
const NOON = 2 * 28 * TICKS_PER_DAY + 12 * TICKS_PER_HOUR;

describe('the black hound (18 § Great beasts)', () => {
  it('waits three nights at a shut door for its dwarf, hidden, is gone by day, and goes home hungry', () => {
    const { w, door, dwarves } = beastHall({ seed: 't1572-hound', dwarves: 5, larder: 60, startTick: NOON });
    const marked = dwarves[0] as EntityId;
    beastState(w).beasts = { nextTick: Number.MAX_SAFE_INTEGER, coming: { species: 'black_hound', edge: 'n', arrivalTick: NOON + (w.game.world.readers.of<WeatherReader>('06').daylightHours()[1] - 12) * TICKS_PER_HOUR, marked } };
    w.until(() => w.events('BeastLeft').length > 0, 5 * TICKS_PER_DAY);
    expect(w.events('BeastArrived')[0]).toMatchObject({ species: 'black_hound', name: w.game.world.entities.get(marked, C.Creature)?.name });
    expect(w.events('BeastLeft')[0]).toMatchObject({ outcome: 'left', killed: 0 });
    // Told before each of the three dusks, and never that the dwarf is in reach.
    expect(w.events('BeastMark').map((e) => [e['id'], e['out']])).toEqual([[marked, false], [marked, false], [marked, false]]);
    expect(w.events('BeastRose')).toHaveLength(2);
    expect(w.events('AttackResolved')).toHaveLength(0);
    expect(dwarves.every((id) => w.game.world.entities.alive(id))).toBe(true);
    expect(w.game.world.entities.get(door, C.Building)).toMatchObject({ state: 'built' });
  }, 120_000);

  it('with no door in the way says so, takes its dwarf and nobody else, and is gone', () => {
    const { w, door, dwarves } = beastHall({ seed: 't1572-hound-gap', dwarves: 5, larder: 60, startTick: NOON + 7 * TICKS_PER_HOUR });
    (w.game.world.scheduler.byId('14') as BuildingsSystem & { buildings: { remove(id: EntityId): void } }).buildings.remove(door);
    const { party } = beastComes(w, 'black_hound');
    const marked = party().beast?.marked as EntityId;
    w.until(() => w.events('BeastLeft').length > 0, TICKS_PER_DAY);
    expect(w.events('BeastMark')).toEqual([expect.objectContaining({ id: marked, out: true })]);
    expect(w.events('BeastLeft')[0]).toMatchObject({ outcome: 'sated', killed: 1 });
    expect(dwarves.filter((id) => !w.game.world.entities.alive(id) || w.game.world.entities.has(id, C.Corpse))).toEqual([marked]);
  }, 120_000);

  it('wants the best hunter, and where nobody hunts the dwarf longest in the hall', () => {
    const { w, dwarves } = beastHall({ seed: 't1572-hound-mark', dwarves: 4 });
    const ctx = (w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('18'));
    const best = [...dwarves].sort((a, b) => w.game.world.readers.of<DwarvesReader>('10').skill(b, 'hunting') - w.game.world.readers.of<DwarvesReader>('10').skill(a, 'hunting') || a - b)[0];
    expect(markDwarf(ctx)?.id).toBe(best);
    const hunter = dwarves[2] as EntityId;
    const skills = w.game.world.entities.get(hunter, C.Skills)!;
    const at = w.game.registry.table('skills').index('hunting');
    w.game.world.entities.add(hunter, C.Skills, { ...skills, level: skills.level.map((l, k) => (k === at ? 9 : l)) });
    expect(markDwarf(ctx)).toMatchObject({ id: hunter, name: w.game.world.entities.get(hunter, C.Creature)?.name });
  });

  it('does not come for a dwarf who is dead', () => {
    const { w, dwarves } = beastHall({ seed: 't1572-hound-off', dwarves: 2, startTick: NOON });
    const marked = dwarves[0] as EntityId;
    beastState(w).beasts = { nextTick: Number.MAX_SAFE_INTEGER, coming: { species: 'black_hound', edge: 'n', arrivalTick: NOON + 20, marked, markedName: 'Ketil' } };
    killCreature((w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17')), marked, 'old_age');
    w.step(TICKS_PER_HOUR);
    expect(w.events('BeastArrived')).toHaveLength(0);
    expect(w.events('BeastCalledOff')).toEqual([expect.objectContaining({ species: 'black_hound', name: 'Ketil' })]);
  });

  it('whose dwarf dies while it is away for the day is told gone within the hour, and does not rise at dusk', () => {
    const { w, dwarves } = beastHall({ seed: 't1572-hound-away', dwarves: 2, larder: 20, startTick: NOON + 7 * TICKS_PER_HOUR });
    const beast = beastComes(w, 'black_hound');
    w.until(() => beast.party().beast?.under !== undefined, TICKS_PER_DAY);
    killCreature((w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(w.game.world.scheduler.byId('17')), beast.party().beast!.marked!, 'old_age');
    w.step(TICKS_PER_HOUR + 1);
    expect(w.events('BeastLeft')).toEqual([expect.objectContaining({ species: 'black_hound', outcome: 'left' })]);
    expect(dwarves).toHaveLength(2);
    w.step(TICKS_PER_DAY);
    expect(w.events('BeastRose')).toHaveLength(0);
    expect(w.game.world.entities.alive(beast.id)).toBe(false);
  }, 60_000);

  it('is seen by whoever stands near it, and minds nobody but its dwarf', () => {
    const { w } = beastHall({ seed: 't1572-hound-seen', dwarves: 2, startTick: NOON + 7 * TICKS_PER_HOUR });
    const beast = beastComes(w, 'black_hound');
    const H = () => w.game.world.entities.get(beast.id, C.Hostile)!;
    expect(H().stealthed).toBe(true);
    const guest = w.spawnDwarf({ at: w.index(HALL.x + 3, HALL.y - 2, Z) });
    w.until(() => w.events('BeastSpotted').length > 0, TICKS_PER_DAY / 2);
    expect(H().stealthed).toBe(false);
    w.step(3 * TICKS_PER_HOUR);
    expect(w.game.world.entities.alive(guest)).toBe(true);
    expect(w.events('AttackResolved')).toHaveLength(0);
  }, 60_000);
});
