import { describe, expect, it } from 'vitest';
import { C, type Lingering } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { LINGERERS_MAX } from '@systems/dwarves/constants';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import type { MoraleReader } from '@systems/morale';
import type { WeatherReader } from '@systems/weather';
import { runBeside } from '../../scenarios/save-shadow';
import { TestWorld } from '../../scenarios/test-world';

/** `10` § The lingering (T-1487): who does not leave, where it stands, what it costs, and the grave that ends it. */
const Z = 32;
const GRANITE = 'granite';

function flat(seed: string): TestWorld {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  for (let k = 0; k < 4; k += 1) w.spawnItem(k % 2 === 0 ? 'drink' : 'fine_meal', k % 2 === 0 ? 'ale' : 'dimcap', w.index(8, 10 + k, Z), 200);
  return w;
}

const dwarves = (w: TestWorld): DwarvesReader => w.readers.of<DwarvesReader>('10');
const lingererOf = (w: TestWorld, dwarfId: EntityId): EntityId => dwarves(w).lingerers().find((id) => w.game.world.entities.get(id, C.Lingering)?.dwarfId === dwarfId) ?? 0;
const component = (w: TestWorld, id: EntityId): Lingering => w.game.world.entities.get(id, C.Lingering) as Lingering;

function kill(w: TestWorld, id: EntityId): EntityId {
  const hp = w.game.world.entities.get(id, C.Body)!.parts[1]!.maxHp;
  w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'blunt', amount: hp * 2 });
  w.until(() => w.events('CorpseCreated').some((e) => e['creatureId'] === id), 60);
  return w.events('CorpseCreated').find((e) => e['creatureId'] === id)!['id'] as EntityId;
}

/** Run to the first tick at which the clock shows `hour`, its events handled. */
function toHour(w: TestWorld, hour: number): void {
  w.step(1);
  w.until(() => w.game.world.calendar.hour === hour && w.tick % TICKS_PER_HOUR === 2, TICKS_PER_DAY + TICKS_PER_HOUR);
}
const daylight = (w: TestWorld): readonly [number, number] => w.readers.of<WeatherReader>('06').daylightHours();
const sunset = (w: TestWorld): void => toHour(w, daylight(w)[1]);
const sunrise = (w: TestWorld): void => toHour(w, daylight(w)[0]);

describe('T-1487 the lingering', () => {
  it('ling_unburied, ling_once, ling_save: a body past three days, seen by night, until its coffin', () => {
    const w = flat('t1487-unburied');
    const friend = w.spawnDwarf({ at: w.index(10, 10, Z), name: 'Ketil Ironvein' });
    const other = w.spawnDwarf({ at: w.index(12, 10, Z), name: 'Sigrun Oakhand' });
    const dead = w.spawnDwarf({ at: w.index(11, 11, Z), name: 'Orm Ashbrow', skills: { masonry: 6 } });
    const ent = w.game.world.entities;
    ent.add(friend, C.Relationships, { ...ent.get(friend, C.Relationships)!, friends: [dead] });
    w.build('mason', w.index(14, 9, Z), GRANITE);
    w.step(TICKS_PER_DAY / 2);
    const before = dwarves(w).population();
    kill(w, dead);
    const died = w.tick;
    w.until(() => w.events('Lingered').length > 0, 6 * TICKS_PER_DAY);
    expect(w.tick - died).toBeGreaterThan(3 * TICKS_PER_DAY);
    expect(w.tick - died).toBeLessThan(4 * TICKS_PER_DAY);
    expect(w.events('Lingered')[0]).toMatchObject({ dwarfId: dead, name: 'Orm Ashbrow', body: 'present', wish: 'a_grave' });

    const id = lingererOf(w, dead);
    expect(component(w, id)).toMatchObject({ dwarfId: dead, wish: 'a_grave' });
    // Its trade's workshop is its haunt; no dwarf, no job, no number of the living counts it.
    expect(component(w, id).places.map((p) => p.kind)).toEqual(['work', 'death']);
    const p = ent.get(id, C.Position)!;
    expect(Math.max(Math.abs(p.x - 15), Math.abs(p.y - 10))).toBeLessThanOrEqual(1);
    expect(dwarves(w).list()).not.toContain(id);
    expect(dwarves(w).population()).toBe(before - 1);
    expect(ent.has(id, C.Brain) || ent.has(id, C.Body) || ent.has(id, C.Labors) || ent.has(id, C.Mood) || ent.has(id, C.Needs)).toBe(false);
    const morale = w.readers.of<MoraleReader>('15');
    w.until(() => morale.thoughts(other).some((t) => t.id === 'the_dead_linger'), 2 * TICKS_PER_HOUR);
    expect(morale.thoughts(other).find((t) => t.id === 'the_dead_linger')!.value).toBeLessThan(0);

    // Whoever stands awake by it sees it once a night: its friend the one thought, anyone else the other.
    w.until(() => {
      for (const d of [friend, other]) { w.setNeed(d, 'rest', 0); w.game.world.services.movement?.teleport(d, w.index(p.x, p.y + 2, Z)); }
      return new Set(w.events('LingererSeen').map((e) => e['byId'])).size === 2;
    }, 4 * TICKS_PER_HOUR);
    w.step(2);
    const held = (d: EntityId): string[] => morale.thoughts(d).map((t) => t.id);
    expect(held(friend)).toContain('saw_my_friend_again');
    expect(held(friend)).not.toContain('saw_a_lingerer');
    expect(held(other)).toContain('saw_a_lingerer');
    expect(morale.thoughts(other).find((t) => t.id === 'saw_a_lingerer')!.text).toBe('Saw Orm Ashbrow last night. Orm Ashbrow is dead.');
    expect(w.events('LingererSeen').filter((e) => e['first'] === true).length).toBe(1);

    // Saved in the night, it plays on as the unbroken game does, over the sunrise.
    expect(runBeside(w.game, () => w.step(1), { label: 'lingerer', ticks: TICKS_PER_DAY }).divergedAt).toBeNull();
    sunrise(w);
    expect(ent.has(id, C.Position)).toBe(false);
    expect(dwarves(w).lingerers()).toEqual([id]);

    // A coffin: it goes at the next sunrise, everyone is easier and its friend more; and it never lingers again.
    w.build('coffin', w.index(20, 12, Z), GRANITE);
    w.until(() => w.events('Buried').length > 0, 2 * TICKS_PER_DAY);
    w.step(1);
    expect(component(w, id).atRest).toBe('grave');
    sunrise(w);
    w.step(2);
    expect(w.events('LaidToRest')[0]).toMatchObject({ dwarfId: dead, name: 'Orm Ashbrow', by: 'grave' });
    expect(ent.alive(id)).toBe(false);
    expect(held(friend)).toEqual(expect.arrayContaining(['friend_at_rest', 'laid_to_rest']));
    expect(held(other)).toContain('laid_to_rest');
    expect(held(other)).not.toContain('friend_at_rest');
    // Not when its coffin is taken apart and its bones lie about again, either (14 no longer remembers it).
    w.game.world.applyCommand({ type: 'DeconstructBuilding', buildingId: w.events('Buried')[0]!['coffinId'] as EntityId });
    w.step(5 * TICKS_PER_DAY);
    expect(w.events('BuildingRemoved').length).toBe(1);
    expect(w.events('Lingered').length).toBe(1);
    expect((w.game.world.scheduler.byId('10') as DwarvesSystem).serialize().unlaid).toBeUndefined();
  }, 120_000);

  it('ling_lost_body: a lost body lingers at the first sunset, and only a slab with its name lets it go; a child never lingers', () => {
    const w = flat('t1487-lost');
    w.spawnDwarf({ at: w.index(10, 10, Z) });
    const dead = w.spawnDwarf({ at: w.index(12, 10, Z), name: 'Orm Ashbrow' });
    const child = w.spawnDwarf({ at: w.index(13, 10, Z), ageYears: 4 });
    w.step(2);
    for (const id of [dead, child]) w.game.world.services.items?.destroy(kill(w, id), 'burned');
    sunset(w);
    w.step(2);
    expect(w.events('Lingered').map((e) => [e['dwarfId'], e['body']])).toEqual([[dead, 'lost']]);
    w.build('coffin', w.index(20, 12, Z), GRANITE);
    w.step(2 * TICKS_PER_DAY);
    expect(lingererOf(w, dead)).not.toBe(0);
    w.game.world.emit({ type: 'Buried', dwarfId: dead, name: 'Orm Ashbrow', coffinId: 0, tombTier: 'none' });
    sunrise(w);
    w.step(2);
    expect(w.events('LaidToRest').length).toBe(1);
    expect(dwarves(w).lingerers()).toEqual([]);
  }, 60_000);

  it('ling_cap: four linger at once, a fifth when one has gone', () => {
    const w = flat('t1487-cap');
    const living = w.spawnDwarf({ at: w.index(10, 10, Z) });
    const dead = Array.from({ length: 6 }, (_, k) => w.spawnDwarf({ at: w.index(12 + k, 10, Z) }));
    w.step(2);
    for (const id of dead) w.game.world.services.items?.destroy(kill(w, id), 'burned');
    sunset(w);
    w.step(2);
    expect(w.events('Lingered').map((e) => e['dwarfId'])).toEqual(dead.slice(0, LINGERERS_MAX));
    w.step(TICKS_PER_HOUR);
    expect(w.readers.of<MoraleReader>('15').thoughts(living).filter((t) => t.id === 'the_dead_linger').length).toBe(1);
    w.game.world.emit({ type: 'Buried', dwarfId: dead[1]!, name: '', coffinId: 0, tombTier: 'none' });
    sunrise(w);
    sunset(w);
    w.step(2);
    expect(w.events('Lingered').map((e) => e['dwarfId'])).toEqual(dead.slice(0, LINGERERS_MAX + 1));
    expect(dwarves(w).lingerers().length).toBe(LINGERERS_MAX);
  }, 60_000);

  it('ling_harmless: no trap springs, no raider takes it, and a walled haunt moves it aside', () => {
    const w = flat('t1487-harmless');
    // Two of the living: the last dwarf of a hall has the lingerer beside it (T-1619).
    w.spawnDwarf({ at: w.index(4, 4, Z) });
    w.spawnDwarf({ at: w.index(5, 4, Z) });
    const dead = w.spawnDwarf({ at: w.index(30, 30, Z) });
    w.step(2);
    w.game.world.services.items?.destroy(kill(w, dead), 'burned');
    w.buildUnchecked('weapon_trap', w.index(30, 30, Z), GRANITE);
    sunset(w);
    w.step(2);
    w.spawnCreature('gloam_warrior', w.index(32, 30, Z), 'hostile:gloam');
    const id = lingererOf(w, dead);
    expect(w.game.world.entities.get(id, C.Position)).toMatchObject({ x: 30, y: 30 });
    w.step(3 * TICKS_PER_HOUR);
    expect(w.events('TrapTriggered').filter((e) => e['creatureId'] === id)).toEqual([]);
    expect(w.events('AttackResolved').filter((e) => e['defenderId'] === id)).toEqual([]);
    expect(w.game.world.entities.alive(id)).toBe(true);
    // A wall over its haunt: the next night it stands beside it.
    sunrise(w);
    w.carve(w.index(30, 30, Z), TileKind.Wall);
    sunset(w);
    w.step(2);
    const p = w.game.world.entities.get(id, C.Position)!;
    expect(Math.max(Math.abs(p.x - 30), Math.abs(p.y - 30))).toBe(1);
  }, 60_000);
});
