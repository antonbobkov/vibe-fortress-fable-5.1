/** 18 § Party AI, Who drove them off; 24 § Announcements and the log: a raid that one of the hall's own beat ends with that one's name. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, type HallDeed, type Party } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { momentOf } from '@systems/legend/moments';
import { droveOff } from '@systems/threats/deeds';
import { AnnouncementLog } from '@ui/announcements';
import { droveWords } from '@ui/drove-off';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const w = new TestWorld({ seed: 't1702', world: 'flat-test', embark: 'none' });
const strings = new Strings();
const deed = (id: number, kind: HallDeed['kind'], what: string, name = '', sex?: 0 | 1): HallDeed => ({ id, kind, what, name, ...(sex === undefined ? {} : { sex }) });
const of = (deeds: HallDeed[], dead: number[] = []): ReturnType<typeof droveOff> => droveOff({ deeds } as unknown as Party, { alive: (id: EntityId) => !dead.includes(id) });
const words = (deeds: HallDeed[], dead: number[] = [], day = 0) => droveWords(strings, w.game.registry, { ...of(deeds, dead) }, day * 1200);

describe('who drove them off', () => {
  it('names a beast alone, a trap alone and a dwarf alone, and nobody for two dwarves', () => {
    const [dog, dog2, stone, runa, olaf] = [deed(1, 'beast', 'dog', 'dog'), deed(2, 'beast', 'dog', 'dog'), deed(3, 'trap', 'stone_fall_trap'), deed(4, 'dwarf', 'dwarf', 'Runa Marblecloak', 1), deed(5, 'dwarf', 'dwarf', 'Olaf Tin', 0)];
    expect(words([dog, stone], [1])).toEqual({ thought: 'The dog drove them off.' });
    expect(words([dog, dog2])).toEqual({ thought: 'The dogs drove them off.' });
    expect(words([stone])).toEqual({ thought: 'The stone drove them off.' });
    expect(words([deed(6, 'trap', 'cage_trap')])).toEqual({ thought: 'The cage trap drove them off.' });
    expect(words([runa, dog, stone])).toEqual({ thought: 'Runa drove them off.' });
    expect(words([runa, stone], [4])).toEqual({ thought: 'She drove them off.', fallen: 'Runa Marblecloak' });
    expect(words([olaf], [5])).toEqual({ thought: 'He drove them off.', fallen: 'Olaf Tin' });
    expect(words([runa, olaf])).toBeNull();
    expect(words([])).toBeNull();
    const said = new Set([0, 1, 2, 3].map((day) => words([stone], [], day)?.thought));
    expect(said.size).toBe(4);
  });

  it('the party remembers who hurt it, and its end says so; the hall repeats it', () => {
    const world = new TestWorld({ seed: 't1702b', world: 'flat-test', embark: 'none' });
    const ent = world.game.world.entities;
    const dog = world.spawnCreature('dog', world.index(20, 20, Z), 'fortress');
    const foe = world.spawnCreature('hillfolk_bandit', world.index(21, 20, Z), 'hostile:hillfolk');
    const party = ent.create('party');
    ent.add(party, C.Party, { civ: 'hillfolk', purpose: 'bandits', members: [foe], leaderId: foe, state: 'engage', goalTile: 0, goalEntity: 0, arrivedTick: 0, stateSince: 0, loot: [], edge: 'n', size: 1 } as never);
    ent.add(foe, C.Hostile, { partyId: party, role: 'raider', behaviorState: '', stealthed: false, spotted: true, breakingDoorId: 0, breakingSince: 0 } as never);
    const seen: GameEvent[] = [];
    world.game.world.onEvents((events) => { seen.push(...events); });
    for (let k = 0; k < 400 && ent.get(party, C.Party)?.state !== 'gone' && ent.alive(party); k += 1) {
      const body = ent.get(foe, C.Body);
      if (body !== undefined) body.blood = Math.min(body.blood, 5);
      if (ent.alive(foe) && ent.has(foe, C.Position)) world.game.world.services.combat!.setTarget(dog, foe);
      world.step(2);
    }
    const end = seen.find((e) => e.type === 'RaidEnded');
    expect(end).toMatchObject({ partyId: party, outcome: 'wiped', by: 'beast', byWhat: 'dog', byCount: 1 });
    const log = new AnnouncementLog(strings, world.game.registry);
    log.register(world.game.world.registrations.announcements);
    log.announce(end!, world.readers, 100);
    const ids = [1, 2].map(() => world.spawnDwarf({ at: world.index(30, 30, Z) }));
    for (const id of ids) log.announce({ type: 'ThoughtGained', id, thoughtId: 'raid_repelled' } as unknown as GameEvent, world.readers, 101);
    expect(log.lines.at(-1)?.text).toMatch(/: "The dog drove them off\."$/);
    expect(ent.has(dog, C.Creature)).toBe(true);
  }, 60_000);

  it('a beast that did it alone and died is carved; a blow at one who is gone is not told', () => {
    const ctx = { tick: 5, world: w.game.world } as never;
    const party = w.game.world.entities.create('party');
    w.game.world.entities.add(party, C.Party, { civ: 'hillfolk', purpose: 'bandits', size: 3 } as never);
    expect(momentOf({ type: 'RaidEnded', partyId: party, outcome: 'repelled', by: 'beast', byWhat: 'dog', byName: '', byFell: true } as never, ctx, w.game.registry)).toEqual({ k: 'pet_stand', t: 5, who: 'dog', what: 'dog', n: 3 });
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    const by = w.spawnCreature('hillfolk_bandit', w.index(9, 9, Z), 'hostile:hillfolk');
    const blow = (at: EntityId): GameEvent => ({ type: 'AttackResolved', attackerId: by, defenderId: at, outcome: 'hit', amount: 3, damageType: 'blunt', part: 'body' } as unknown as GameEvent);
    expect(log.announce(blow(w.spawnCreature('dog', w.index(9, 10, Z), 'fortress')), w.readers, 9)?.line.text).toBe('A Hillfolk bandit hits a dog: 3 blunt.');
    expect(log.announce(blow(987654), w.readers, 9)).toBeNull();
  });
});
