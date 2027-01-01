/**
 * Play-test 75: an ambush came over a spike trap that no lever was linked to. The trap did nothing, but it took the archer's
 * cover off him without springing the ambush (18 § Stealth), so the log never told of it and the game never stopped: he shot
 * at the squad for three hours, and the first the player saw of it was a dead dwarf. A chained dog did the same. And nothing
 * said that such a trap needs a lever.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC } from '@app/headless';
import { C } from '@core/components';
import { Registrations, type TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { SPOT_RADIUS, SPOT_RADIUS_DOG } from '@systems/threats/constants';
import type { ThreatsSystem } from '@systems/threats';
import { BuildingPanel } from '@ui/panels/building';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

const Z = 32;

function ambush(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, peril: 2, traits: [] } });
  const ctx: TickContext = { world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick, rng: w.game.world.rngFor('18'), register: new Registrations(),
    jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain, spawn: w.game.world.services.spawn, emit: (event) => w.game.world.emit(event) };
  const threats = w.game.world.scheduler.byId('18') as ThreatsSystem;
  const state = threats.serialize();
  const entry = state.schedule.find(([kind]) => kind === 'ambush')!;
  entry[1].earliestTick = 0;
  entry[1].nextTick = 0;
  threats.deserialize(state, ctx);
  threats.handle({ type: 'DayPassed' }, ctx);
  w.step(110);
  const party = w.game.world.entities.with(C.Party).map((id) => w.game.world.entities.get(id, C.Party)!).find((p) => p.purpose === 'ambush')!;
  for (const m of party.members) w.movement.teleport(m, w.index(20, 20, Z));
  const hidden = (): boolean[] => party.members.map((id) => w.game.world.entities.get(id, C.Hostile)!.stealthed);
  return { w, party, hidden };
}

describe('play-test 75: an ambush and a trap that does nothing', () => {
  it('spikes with no lever show nobody; the first dwarf near springs the ambush, and it is told of', () => {
    const { w, party, hidden } = ambush('pt75-spikes');
    const tile = w.index(21, 20, Z);
    const trap = w.build('spike_trap', tile, 'granite');
    w.movement.teleport(party.members[0]!, tile);
    w.step(3);
    expect(w.events('TrapTriggered')).toHaveLength(0);
    expect(w.events('AmbushSprung')).toHaveLength(0);
    expect(hidden()).toEqual(party.members.map(() => true));
    expect(w.game.world.entities.alive(trap as EntityId)).toBe(true);
    const at = w.movement.tileOf(party.members[0]!);
    w.spawnDwarf({ at: w.index(w.map.xOf(at) + SPOT_RADIUS - 1, w.map.yOf(at), Z), ageYears: 30 });
    w.step(1);
    expect(w.events('AmbushSprung')).toHaveLength(1);
    expect(hidden()).toEqual(party.members.map(() => false));
  });

  it('a chained dog that smells one springs the ambush, and calls nobody a thief', () => {
    const { w, party, hidden } = ambush('pt75-chain');
    const station = w.index(20 + SPOT_RADIUS_DOG - 2, 20, Z);
    const chain = w.build('chain_post', station, 'oak');
    const dog = w.spawnCreature('dog', station, 'fortress');
    w.game.world.entities.add(dog, C.Tame, { pastureId: 0, condition: 0, trained: 'none', assignedTo: chain, pregnantUntil: 0, lastProductTick: {}, juvenileUntil: 0, slaughter: false, petOf: 0, noBreed: false });
    w.step(1);
    expect(w.events('AmbushSprung')).toHaveLength(1);
    expect(w.events('ThiefSpotted')).toHaveLength(0);
    expect(hidden()).toEqual(party.members.map(() => false));
  });

  it('its page says that nothing sends the spikes up, until a lever does', () => {
    const w = new TestWorld({ seed: 'pt75-page', world: 'flat-test', embark: 'none' });
    const trap = w.build('spike_trap', w.index(21, 20, Z), 'granite');
    const ctx = { readers: w.readers, registry: w.game.registry, strings, submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
    const panel = new BuildingPanel();
    panel.open(trap);
    const said = (): boolean => panel.lines(ctx, () => {}).some((line) => line.text === strings.get('ui.building.trap_unlinked'));
    expect(said()).toBe(true);
    const lever = w.build('lever', w.index(25, 20, Z), 'granite');
    w.game.world.entities.get(trap, C.Building)!.linkedIds.push(lever);
    expect(said()).toBe(false);
    expect(strings.get('ui.build.note.spike_trap')).toContain('lever');
  });
});
