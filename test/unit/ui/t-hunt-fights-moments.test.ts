/** 24 § The hall's moments: what a chisel may tell of a captain who called one of ours out (review of 2026-12-29). */
import { expect, it } from 'vitest';
import { C, type Party, type PartyAim } from '@core/components';
import type { GameEvent } from '@core/events';
import { momentOf } from '@systems/legend/moments';
import { TestWorld } from '../../scenarios/test-world';

it('a captain whose call was answered went home by his word: nobody is carved running', () => {
  const w = new TestWorld({ seed: 'moments', world: 'flat-test', embark: 'none' });
  const { world, registry } = w.game;
  const party = world.entities.create('party');
  const ends = (outcome: string, aim?: Extract<PartyAim, { kind: 'call' }>['end']): string | undefined => {
    world.entities.add(party, C.Party, { civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'gone', goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: 0, loot: [], edge: 'n', size: 5,
      ...(aim === undefined ? {} : { aim: { kind: 'call', tile: 0, dwarfId: 1, name: 'Urist', captain: 'Gnash Miregrub', until: 1, end: aim } }) } as unknown as Party);
    return momentOf({ type: 'RaidEnded', partyId: party, outcome } as unknown as GameEvent, { world, tick: 100 } as never, registry)?.k;
  };
  for (const how of ['won', 'lost', 'spared'] as const) expect(ends('withdrew', how)).toBeUndefined();
  // The truce broken, they came as any raid does.
  expect(ends('repelled', 'broken')).toBe('raid_fled');
  expect(ends('repelled')).toBe('raid_fled');
});
