/** Faults that random play and reading found in the week's fights: 18 § Party AI. */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z, type HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { EntityId } from '@core/types';
import { spawnHostileMember } from '@systems/threats/parties';
import { AnnouncementLog } from '@ui/announcements';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

describe('a raider let out of its cage when its party is long over', () => {
  /** One of a band of one, caught by a cage trap as the band went home; its party is forgotten when this returns. */
  const caught = (quiet: boolean): { w: TestWorld; id: EntityId; cage: EntityId } => {
    const w = new TestWorld({ seed: 'let-out', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ent = w.game.world.entities;
    const partyId = ent.create('party');
    const at = w.index(40, 40, Z);
    ent.add(partyId, C.Party, { civ: 'hillfolk', purpose: 'bandits', members: [], leaderId: 0, state: 'retreat', goalTile: at, goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: 1 });
    w.build('cage_trap', at, 'iron');
    spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId, 'hillfolk_bandit', 'warriors', w.index(40, 42, Z), 1, false);
    const [id] = ent.get(partyId, C.Party)?.members as [EntityId];
    // One of a band whose captain was answered keeps the truce as it goes.
    if (quiet) ent.add(id, C.Hostile, { ...ent.get(id, C.Hostile)!, quiet: true });
    w.movement.teleport(id, at);
    w.step(2);
    const cage = ent.get(id, C.Creature)?.cagedIn ?? 0;
    expect(cage).not.toBe(0);
    w.step(2 * TICKS_PER_DAY);
    expect(ent.alive(partyId)).toBe(false);
    return { w, id, cage };
  };
  const letOut = (w: TestWorld, cage: EntityId): void => { expect(w.game.world.applyCommand({ type: 'ReleaseCaged', cageId: cage }).ok).toBe(true); };

  it('goes home, with nobody there to fight', () => {
    const { w, id, cage } = caught(false);
    letOut(w, cage);
    w.step(TICKS_PER_DAY);
    expect(w.game.world.entities.alive(id)).toBe(false);
  }, 60_000);

  it.each([false, true])('fights whom it finds beside the cage (caught under a truce: %s)', (quiet) => {
    const { w, id, cage } = caught(quiet);
    const dwarf = w.spawnDwarf({ at: w.index(42, 40, Z), ageYears: 30 });
    letOut(w, cage);
    w.step(20);
    expect(w.game.world.services.combat?.targetOf(id)).toBe(dwarf);
  }, 60_000);
});

describe('a web spun again where one was gathered', () => {
  it('is the same in a game that was saved between', () => {
    const w = new TestWorld({ seed: 'web-again', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const at = w.index(40, 40, Z);
    const spider = w.spawnCreature('giant_cave_spider', at, 'hostile:cavern');
    w.game.world.entities.add(spider, C.Hostile, { partyId: 0, role: 'cavern_monster', behaviorState: 'lair', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
    (w.game.world.scheduler.byId('18') as unknown as { monsterInfo: Map<EntityId, unknown> }).monsterInfo.set(spider, { tier: 1, species: 'giant_cave_spider', lairTile: at, noTargetTicks: 0 });
    w.step(TICKS_PER_DAY + 10);
    const web = w.game.map.neighbors8(at)[0]!;
    expect(w.game.map.hasFlag(web, TileFlag.Web)).toBe(true);
    w.game.map.setFlag(web, TileFlag.Web, false);
    const saved = roundTrip(w.game).game;
    w.step(TICKS_PER_DAY);
    saved.step(TICKS_PER_DAY);
    expect(w.game.map.hasFlag(web, TileFlag.Web)).toBe(true);
    const webs = (game: HeadlessGame): unknown => (game.world.scheduler.byId('18')?.serialize() as { webs: unknown }).webs;
    expect(webs(saved)).toEqual(webs(w.game));
  }, 60_000);
});

describe('one that dies in the moment a cage trap takes it', () => {
  it('is named in the line of the catch', () => {
    const w = new TestWorld({ seed: 'dead-catch', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const at = w.index(40, 40, Z);
    w.build('cage_trap', at, 'iron');
    const id = w.spawnCreature('gloam_warrior', w.index(40, 43, Z), 'hostile:gloam');
    w.movement.teleport(id, at);
    w.step(2);
    const [event] = w.events('CreatureCaged');
    w.game.world.entities.destroy(id);
    const log = new AnnouncementLog(strings, w.game.registry);
    log.register(w.game.world.registrations.announcements);
    log.announce(event!, w.readers, w.tick);
    expect(log.lines[0]?.text).toBe('The cage trap has caught a goblin warrior.');
  }, 60_000);
});
