/**
 * Play-test 65: five goblins were seen in front of the gate, and the line said "An ambush has been sprung on Norna at
 * Barracks #1", with the view on the barracks: she drilled one floor below the gate, rock between. 18 § Stealth: the
 * event names the nearest dwarf in sight of the member that was seen, else one on its level, else nobody.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import { TileKind } from '@core/map3d';
import { Registrations, type TickContext } from '@core/system';
import { springAmbush } from '@systems/threats/ai';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

/** An archer at (30, 30) that is seen: whom the event names, and where. */
function sprung(seed: string, dwarves: readonly { readonly name: string; readonly x: number; readonly z: number }[]): { readonly on: string; readonly x: number; readonly z: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const { world } = w.game;
  const ids = dwarves.map((d) => {
    if (d.z !== Z) w.carve(w.index(d.x, 30, d.z), TileKind.Floor);
    return w.spawnDwarf({ at: w.index(d.x, 30, d.z), name: d.name });
  });
  const partyId = world.entities.create('party');
  const party = { civ: 'gloam', purpose: 'ambush', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: 0, loot: [], edge: 'n', size: 1, morale: 75 } as never;
  world.entities.add(partyId, C.Party, party);
  const archer = spawnHostileMember(world, w.game.registry, world.rngFor('18'), partyId, 'gloam_archer', 'archers', w.index(30, 30, Z), 1, false);
  const events: GameEvent[] = [];
  springAmbush(partyId, party, { world, registry: w.game.registry, readers: w.readers, tick: w.tick, rng: world.rngFor('18'), register: new Registrations(),
    jobs: world.services.jobs, terrain: world.services.terrain, spawn: world.services.spawn, emit: (e: GameEvent) => { events.push(e); } } as unknown as TickContext, archer);
  const e = events.find((one) => one.type === 'AmbushSprung') as unknown as { readonly tile: number; readonly onId?: number };
  const at = world.map.unpack(e.tile);
  return { on: dwarves[ids.indexOf(e.onId ?? -1)]?.name ?? '', x: at.x, z: at.z };
}

describe('play-test 65: whom an ambush is sprung on', () => {
  it('is no dwarf on the floor below: one farther off on the grass is named', () => {
    expect(sprung('pt65-ambush-two', [{ name: 'Norna', x: 30, z: Z - 1 }, { name: 'Vigga', x: 34, z: Z }])).toEqual({ on: 'Vigga', x: 34, z: Z });
  });

  it('with nobody but the one below, nobody is named, and the place is the goblin\'s', () => {
    expect(sprung('pt65-ambush-one', [{ name: 'Norna', x: 30, z: Z - 1 }])).toEqual({ on: '', x: 30, z: Z });
  });
});
