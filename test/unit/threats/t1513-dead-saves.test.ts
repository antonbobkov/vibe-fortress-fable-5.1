/**
 * Code review of the unquiet dead: a save made at an awkward moment plays on as the unbroken game does
 * (a wake, a visit to a grave, a stranger carried to his coffin, the revenant and a barrow's keeper up,
 * a mist night with a bog body out, a risen whose caller is dead), and a body whose burial has begun when
 * it gets up leaves no job and no taken coffin behind.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z, regionSpec } from '@app/headless';
import { C, type Risen, type Summoned } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameSystem, TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items';
import type { TerrainSystem } from '@systems/terrain';
import type { ThreatsReader } from '@systems/threats';
import type { MistState } from '@systems/threats/mist';
import type { RevenantState } from '@systems/threats/revenant';
import { describeShadow, runBeside } from '../../scenarios/save-shadow';
import { TestWorld } from '../../scenarios/test-world';

// With the map's own wildlife: a load has no option that keeps it off.
const flat = (seed: string, startTick = 0): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', startTick });
const ctxOf = (w: TestWorld): TickContext =>
  (w.game.world as unknown as { tickContext(s: GameSystem): TickContext }).tickContext(w.game.world.scheduler.byId('17') as GameSystem);
const buildings = (w: TestWorld): BuildingsReader => w.readers.of<BuildingsReader>('14');
/** Save here, and play both on. */
function playsOn(w: TestWorld, label: string, ticks: number): void {
  const r = runBeside(w.game, () => w.step(1), { label, ticks });
  expect(r.divergedAt, describeShadow(r)).toBeNull();
}

describe('review: saves among the unquiet dead', () => {
  it('in a wake, and while a friend sits by the grave', () => {
    const w = flat('review-wake', 2 * TICKS_PER_DAY + 8 * TICKS_PER_HOUR);
    w.digRoom(14, 14, Z, 30, 14);
    w.build('hearth', w.index(20, 20, Z), 'granite');
    w.zone('hearth_hall', Array.from({ length: 49 }, (_, k) => w.index(17 + (k % 7), 17 + Math.floor(k / 7), Z)));
    const e = w.game.world.entities;
    const dead = w.spawnDwarf({ at: w.index(38, 25, Z), name: 'Orm Ashbrow' });
    const friends = [36, 35, 34].map((x) => w.spawnDwarf({ at: w.index(x, 25, Z) }));
    for (const id of friends) e.add(id, C.Relationships, { ...e.get(id, C.Relationships)!, friends: [dead] });
    w.build('coffin', w.index(40, 20, Z), 'granite');
    w.step(2);
    killCreature(ctxOf(w), dead, 'killed');
    const low = (): void => { for (const id of friends) for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'joy'] as const) w.setNeed(id, need, 0); };
    w.until(() => { low(); return w.events('Buried').length > 0; }, 600);
    const plans = (): { grave?: unknown; visit?: unknown; kind?: string }[] =>
      ((w.game.world.scheduler.byId('10')!.serialize() as { activities?: [EntityId, object][] }).activities ?? []).map(([, p]) => p);
    w.until(() => { low(); return JSON.stringify(plans()).includes(String(dead)); }, 600);
    playsOn(w, 'visit', 2 * TICKS_PER_HOUR);
    w.until(() => { low(); return w.game.world.calendar.hour === 18 && w.tick % TICKS_PER_HOUR === 20; }, TICKS_PER_DAY);
    playsOn(w, 'wake', 6 * TICKS_PER_HOUR);
    expect(w.events('WakeHeld')).toHaveLength(1);
  }, 120_000);

  it('with a stranger on his way to his coffin', () => {
    const w = flat('review-stranger');
    w.spawnDwarf({ at: w.index(28, 30, Z) });
    const skull = w.spawnItem('skull', 'skull_bone', w.index(30, 30, Z));
    w.game.world.services.items?.setName?.(skull, 'Hrolf Notchbrow');
    w.build('coffin', w.index(40, 34, Z), 'granite');
    w.game.world.applyCommand({ type: 'BuryRemains', itemId: skull });
    w.until(() => (w.game.world.entities.get(skull, C.Item)?.carriedBy ?? 0) !== 0, 1500);
    expect(buildings(w).remainsOrdered(skull)).toBe('begun');
    playsOn(w, 'stranger', 300);
    expect(w.events('RemainsBuried')).toHaveLength(1);
  }, 60_000);

  it('with the revenant walking, to his dawn', () => {
    const w = flat('review-revenant', 56 * TICKS_PER_DAY + 16 * TICKS_PER_HOUR);
    const home = w.index(30, 30, Z);
    const skullId = w.spawnItem('skull', 'skull_bone', home);
    w.game.world.services.items?.setName?.(skullId, 'Hrolf Notchbrow');
    const r: RevenantState = { name: 'Hrolf Notchbrow', skullId, home, state: 'unburied', risen: 0, felled: 0, risenYear: 0 };
    w.step(1);
    const threats = w.game.world.scheduler.byId('18') as unknown as { revenant: RevenantState };
    threats.revenant = r;
    w.spawnDwarf({ at: w.index(56, 30, Z) });
    w.until(() => r.walks !== undefined, 4 * TICKS_PER_HOUR);
    w.step(37);
    playsOn(w, 'revenant', 15 * TICKS_PER_HOUR);
    expect(w.events('RevenantFell')).toHaveLength(1);
  }, 120_000);

  it('with a keeper after someone by night, over the sunrise', () => {
    const w = flat('review-keeper');
    const middle = w.index(40, 40, Z);
    const core = (w.game.world.scheduler.byId('03') as TerrainSystem).core;
    core.barrows.push({ centre: middle, stone: w.index(40, 40, Z + 1), openAt: -1, byId: 0, opened: false,
      goods: [{ type: 'ring', material: 'gold', quality: 2, tile: w.index(40, 41, Z) }] });
    const dwarf = w.spawnDwarf({ at: w.index(50, 40, Z) });
    w.until(() => w.game.world.calendar.hour === 23, 2 * TICKS_PER_DAY);
    w.movement.teleport(dwarf, w.index(50, 40, Z));
    core.barrows[0]!.openAt = middle;
    core.barrows[0]!.byId = dwarf;
    const state = (): string => w.game.world.entities.get(core.barrows[0]!.keeperId ?? 0, C.Hostile)?.behaviorState ?? '';
    w.until(() => state() === 'attack' || state() === 'seek', 300);
    w.step(5);
    playsOn(w, 'keeper', 12 * TICKS_PER_HOUR);
  }, 120_000);

  it('on a mist night, with a bog body under a burial order', () => {
    const spec = regionSpec('review-mist', { biome: 'taiga', relief: 1, traits: ['black_mere'] });
    const w = new TestWorld({ seed: 'review-mist', world: 'local', spec, embark: 'none', startTick: 40 * TICKS_PER_DAY + 12 * TICKS_PER_HOUR });
    w.step(TICKS_PER_HOUR + 1);
    const mist = (w.game.world.scheduler.byId('18') as unknown as { mist: MistState }).mist;
    const seen = () => w.readers.of<ThreatsReader>('18').mist()!;
    mist.nextDay = Math.floor(w.tick / TICKS_PER_DAY) + 1;
    w.until(() => seen().state === 'night', 3 * TICKS_PER_DAY);
    w.step(41);
    playsOn(w, 'mist night', 16 * TICKS_PER_HOUR);
    expect(seen().bodies).toHaveLength(1);
    const body = seen().bodies[0]!;
    const coffin = w.build('coffin', w.index(24, 24, w.map.columnSurfaceZ(24, 24)), 'granite');
    expect(w.game.world.applyCommand({ type: 'BuryRemains', itemId: body })).toEqual({ ok: true });
    w.until(() => buildings(w).remainsOrdered(body) === 'ready', 60);
    expect(w.readers.of<{ byKey(key: string): unknown }>('11').byKey(`bury:${body}`)).toBeDefined();
    // It gets up on the next night, its burial ordered: the job goes and the coffin is free.
    mist.nextDay = Math.floor(w.tick / TICKS_PER_DAY) + 1;
    w.until(() => !w.game.world.entities.alive(body), 3 * TICKS_PER_DAY);
    w.step(60);
    expect(buildings(w).remainsOrdered(body)).toBeNull();
    expect(w.readers.of<{ byKey(key: string): unknown }>('11').byKey(`bury:${body}`)).toBeUndefined();
    expect(buildings(w).freeCoffins()).toContain(coffin);
  }, 240_000);

  it('with a dead dwarf up and walking, through its fall and its burial; the burial begun before is given up', () => {
    const w = flat('review-risen');
    const e = w.game.world.entities;
    const hauler = w.spawnDwarf({ at: w.index(30, 30, Z) });
    const dead = w.spawnDwarf({ at: w.index(20, 20, Z), name: 'Orm Ashbrow' });
    const coffin = w.build('coffin', w.index(44, 40, Z), 'granite');
    w.step(2);
    killCreature(ctxOf(w), dead, 'killed');
    w.step(3);
    const corpse = w.events('CorpseCreated')[0]!['id'] as EntityId;
    const jobs = w.readers.of<{ byKey(key: string): { state: string } | undefined }>('11');
    w.until(() => jobs.byKey(`bury:${corpse}`)?.state === 'fetching' || (e.get(hauler, C.Brain)?.behavior === 'work'), 400);
    // Raised under the hauler's eyes: what a Raise does (25), by hand.
    const id = w.spawnCreature('risen', w.index(20, 20, Z), 'hostile:gloam');
    const c = e.get(corpse, C.Corpse)!;
    e.add<Risen>(id, C.Risen, { fromSpecies: c.species, diedTick: c.diedTick, dwarfId: dead, name: 'Orm Ashbrow' });
    e.add<Summoned>(id, C.Summoned, { summonerId: 0, fadesAt: w.tick + 400 });
    w.game.world.services.items!.raiseBody!(corpse, id);
    w.until(() => jobs.byKey(`bury:${corpse}`) === undefined, 300);
    expect(buildings(w).freeCoffins()).toContain(coffin);
    expect(buildings(w).walks(dead)).toBe(true);
    w.movement.teleport(hauler, w.index(80, 80, Z));
    playsOn(w, 'risen', 500);
    expect(w.events('RisenFell')).toHaveLength(1);
    expect(w.readers.of<ItemsReader>('13').tileOf(w.events('RisenFell')[0]!['itemId'] as EntityId)).toBeGreaterThanOrEqual(0);
    w.until(() => w.events('Buried').length > 0, 1500);
  }, 120_000);
});
