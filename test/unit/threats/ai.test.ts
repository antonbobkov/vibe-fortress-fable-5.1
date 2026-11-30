/**
 * Hostile party and member AI unit tests (T-M6-09).
 * Tests goal selection per purpose, separated member behavior, loot handling, and corpse stripping.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { TickContext } from '@core/system';
import type { MoraleReader } from '@systems/morale/reader';
import { TestWorld } from '../../scenarios/test-world';
import { chooseGoal, findUnattendedItemWithinRadius, memberThink, pickUpLoot, stepThreatMembers } from '@systems/threats/ai';
import { spawnHostileMember } from '@systems/threats/parties';
import { arriveParty } from '@systems/threats';
import type { BuildingsReader } from '@systems/buildings/reader';
import { DOOR_BREAK_TICKS_STONE, RAM_STRIKES } from '@systems/buildings/constants';

type PartyPurpose = 'thief' | 'bandits' | 'ambush' | 'raid' | 'siege' | 'restless' | 'caravan';

function createTestParty(w: TestWorld, purpose: PartyPurpose = 'raid', edge: 'n' | 'e' | 's' | 'w' = 'n') {
  const partyId = w.game.world.entities.create('party');
  w.game.world.entities.add(partyId, C.Party, {
    civ: 'gloam',
    purpose,
    members: [],
    leaderId: 0,
    state: 'approach',
    goalTile: 0,
    goalEntity: 0,
    arrivedTick: w.tick,
    stateSince: w.tick,
    loot: [],
    edge,
    size: 1,
  });
  return partyId;
}

function makeCtx(w: TestWorld): TickContext {
  return {
    world: w.game.world,
    registry: w.game.registry,
    readers: w.readers,
    tick: w.tick,
    emit: (e: GameEvent) => w.game.world.emit(e),
  } as unknown as TickContext;
}

describe('T-M6-09 / T-M8-01 Hostile AI', () => {
  it('T-M8-02 bounded loot ranking preserves stockpile priority, slot ties, live changes and party exclusions', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'm802-loot-ranking', embark: 'none' });
    const z = FLAT_TEST_SURFACE_Z;
    const pos = w.index(24, 24, z);
    const stockTile = w.index(25, 24, z);
    w.zone('stockpile', [stockTile]);
    const outside = w.spawnItem('ring', 'gold', pos, 1, 5);
    const stone = w.spawnItem('raw_stone', 'granite', stockTile);
    w.spawnItem('ring', 'gold', w.index(31, 24, z), 1, 5); // Beyond radius six.
    const ctx = makeCtx(w);
    const pick = () => findUnattendedItemWithinRadius(pos, 6, ctx);
    expect(pick()).toBe(stone); // Stockpile outranks a more valuable loose item.
    const old = w.spawnItem('ring', 'gold', stockTile);
    const second = w.spawnItem('ring', 'gold', stockTile);
    w.game.world.services.items!.destroy(old, 'test');
    const reused = w.spawnItem('ring', 'gold', stockTile);
    expect(reused).toBeGreaterThan(second);
    expect(pick()).toBe(reused); // Slot order, not numeric entity id.
    w.game.world.services.items!.setFlag(reused, ItemFlag.Forbidden, true);
    expect(pick()).toBe(second);
    w.game.world.services.items!.setFlag(reused, ItemFlag.Forbidden, false);
    expect(pick()).toBe(reused);
    const party = w.game.world.entities.get(createTestParty(w, 'bandits'), C.Party)!;
    party.loot.push(reused); // Excluded tile maximum must not hide the runner-up.
    expect(findUnattendedItemWithinRadius(pos, 6, ctx, party)).toBe(second);
    w.game.world.services.items!.destroy(reused, 'test');
    expect(pick()).toBe(second);
    w.game.world.services.items!.destroy(second, 'test');
    expect(pick()).toBe(stone);
    w.game.world.services.items!.destroy(stone, 'test');
    expect(pick()).toBe(outside);
  });

  it('T-M8-02 bounded loot search excludes disconnected tiles and different elevations', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'm802-loot-connectivity', embark: 'none' });
    const z = FLAT_TEST_SURFACE_Z;
    const pos = w.index(24, 24, z);
    const sealed = w.index(28, 24, z);
    w.zone('stockpile', [sealed]);
    w.spawnItem('ring', 'gold', sealed, 1, 5);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dx !== 0 || dy !== 0) w.carve(w.index(28 + dx, 24 + dy, z), TileKind.Wall);
    }
    const above = w.index(24, 24, z + 1);
    w.carve(above, TileKind.Floor);
    w.spawnItem('ring', 'gold', above, 1, 5);
    const reachable = w.spawnItem('raw_stone', 'granite', pos);
    w.pathing.connectivity.rebuildDirty();
    expect(findUnattendedItemWithinRadius(pos, 6, makeCtx(w))).toBe(reachable);
  });

  describe('goal selection per purpose', () => {
    it('T-M8-01 keeps slot-order ties and excludes an unreachable more valuable thief goal', () => {
      const w = new TestWorld({ world: 'flat-test', seed: 'm801-thief-order', embark: 'none' });
      const z = FLAT_TEST_SURFACE_Z;
      const at = w.index(24, 10, z);
      const old = w.spawnItem('ring', 'gold', at);
      const second = w.spawnItem('ring', 'gold', at);
      w.game.world.services.items?.destroy(old, 'test');
      const reused = w.spawnItem('ring', 'gold', at);
      expect(reused).toBeGreaterThan(second);
      const sealed = w.index(30, 10, z);
      const unreachable = w.spawnItem('ring', 'gold', sealed);
      const item = w.game.world.entities.get(unreachable, C.Item)!;
      w.game.world.entities.add(unreachable, C.Item, { ...item, quality: 5 });
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (dx !== 0 || dy !== 0) w.carve(w.index(30 + dx, 10 + dy, z), TileKind.Wall);
      }
      w.pathing.connectivity.rebuildDirty();
      const partyId = createTestParty(w, 'thief');
      spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'), partyId,
        'gloam_snatcher', 'thief', w.index(24, 0, z), 0, false);
      const party = w.game.world.entities.get(partyId, C.Party)!;
      chooseGoal(party, makeCtx(w));
      expect(party.goalEntity).toBe(reused);
      expect(party.goalTile).toBe(at);
    });

    it('thief prefers outdoor unattended item over indoor item and respects value', () => {
      const w = new TestWorld({ world: 'flat-test', seed: 'th-ai-thief-goal' });
      const z = FLAT_TEST_SURFACE_Z;
      const leaderTile = w.index(24, 0, z);

      // Create indoor tile (clear Outdoor flag)
      const indoorTile = w.index(24, 10, z);
      w.map.flags[indoorTile] = w.map.flags[indoorTile]! & ~TileFlag.Outdoor;

      // Create outdoor tiles
      const outdoorLowValTile = w.index(20, 10, z);
      const outdoorHighValTile = w.index(28, 10, z);
      w.map.flags[outdoorLowValTile] = w.map.flags[outdoorLowValTile]! | TileFlag.Outdoor;
      w.map.flags[outdoorHighValTile] = w.map.flags[outdoorHighValTile]! | TileFlag.Outdoor;

      // Indoor expensive item
      w.spawnItem('short_sword', 'iron', indoorTile);
      // Outdoor cheap item
      w.spawnItem('raw_stone', 'granite', outdoorLowValTile);
      // Outdoor valuable item
      const outdoorHigh = w.spawnItem('ring', 'gold', outdoorHighValTile);

      const partyId = createTestParty(w, 'thief', 'n');
      spawnHostileMember(
        w.game.world,
        w.game.registry,
        w.game.world.rngFor('18'),
        partyId,
        'gloam_snatcher',
        'thief',
        leaderTile,
        0,
        false,
      );

      const partyComp = w.game.world.entities.get(partyId, C.Party)!;
      chooseGoal(partyComp, makeCtx(w));

      // Should choose outdoor high value item
      expect(partyComp.goalEntity).toBe(outdoorHigh);
      expect(partyComp.goalTile).toBe(outdoorHighValTile);
    });

    it('thief targets small tame animal when no items available', () => {
      const w = new TestWorld({ world: 'flat-test', seed: 'th-ai-thief-animal' });
      const z = FLAT_TEST_SURFACE_Z;
      const leaderTile = w.index(24, 0, z);
      const animalTile = w.index(24, 10, z);
      w.map.flags[animalTile] = w.map.flags[animalTile]! | TileFlag.Outdoor;

      // Spawn a small tame animal (chicken, size < 30)
      const chicken = w.spawnTame('chicken', animalTile);

      const partyId = createTestParty(w, 'thief', 'n');
      spawnHostileMember(
        w.game.world,
        w.game.registry,
        w.game.world.rngFor('18'),
        partyId,
        'gloam_snatcher',
        'thief',
        leaderTile,
        0,
        false,
      );

      const partyComp = w.game.world.entities.get(partyId, C.Party)!;
      chooseGoal(partyComp, makeCtx(w));

      expect(partyComp.goalEntity).toBe(chicken);
      expect(partyComp.goalTile).toBe(animalTile);
    });

    it('bandits target nearest stockpile tile', () => {
      const w = new TestWorld({ world: 'flat-test', seed: 'th-ai-bandits' });
      const z = FLAT_TEST_SURFACE_Z;
      const leaderTile = w.index(24, 0, z);

      const spTile1 = w.index(10, 20, z);
      const spTile2 = w.index(24, 15, z); // nearer
      w.zone('stockpile', [spTile1]);
      w.zone('stockpile', [spTile2]);

      const partyId = createTestParty(w, 'bandits', 'n');
      spawnHostileMember(
        w.game.world,
        w.game.registry,
        w.game.world.rngFor('18'),
        partyId,
        'hillfolk_bandit',
        'warriors',
        leaderTile,
        0,
        false,
      );

      const partyComp = w.game.world.entities.get(partyId, C.Party)!;
      chooseGoal(partyComp, makeCtx(w));

      expect(partyComp.goalTile).toBe(spTile2);
    });

    it('ambush targets nearest outdoor dwarf', () => {
      const w = new TestWorld({ world: 'flat-test', seed: 'th-ai-ambush' });
      const z = FLAT_TEST_SURFACE_Z;
      const leaderTile = w.index(24, 0, z);

      // Indoor dwarf (clear Outdoor flag)
      const indoorTile = w.index(24, 5, z);
      w.map.flags[indoorTile] = w.map.flags[indoorTile]! & ~TileFlag.Outdoor;
      w.spawnDwarf({ at: indoorTile });

      // Outdoor dwarf
      const outdoorTile = w.index(24, 15, z);
      w.map.flags[outdoorTile] = w.map.flags[outdoorTile]! | TileFlag.Outdoor;
      const outdoorDwarf = w.spawnDwarf({ at: outdoorTile });

      const partyId = createTestParty(w, 'ambush', 'n');
      spawnHostileMember(
        w.game.world,
        w.game.registry,
        w.game.world.rngFor('18'),
        partyId,
        'gloam_warrior',
        'warriors',
        leaderTile,
        0,
        false,
      );

      const partyComp = w.game.world.entities.get(partyId, C.Party)!;
      chooseGoal(partyComp, makeCtx(w));

      expect(partyComp.goalEntity).toBe(outdoorDwarf);
      expect(partyComp.goalTile).toBe(outdoorTile);
    });

    it('raid falls back to nearestReachable when hearth is walled off', () => {
      const w = new TestWorld({ world: 'flat-test', seed: 'th-ai-raid-walled' });
      const z = FLAT_TEST_SURFACE_Z;
      const leaderTile = w.index(24, 0, z);
      const hearthTile = w.index(24, 24, z);

      w.build('hearth', hearthTile, 'granite');

      // Wall off hearth completely
      for (let x = 20; x <= 28; x++) {
        for (let y = 20; y <= 28; y++) {
          if (x === 20 || x === 28 || y === 20 || y === 28) {
            const t = w.index(x, y, z);
            w.carve(t, TileKind.Wall);
            w.setBuildingBlock(t, true);
          }
        }
      }

      // Step once to rebuild connectivity
      w.step(1);

      const partyId = createTestParty(w, 'raid', 'n');
      spawnHostileMember(
        w.game.world,
        w.game.registry,
        w.game.world.rngFor('18'),
        partyId,
        'gloam_captain',
        'captain',
        leaderTile,
        1,
        true,
      );

      const partyComp = w.game.world.entities.get(partyId, C.Party)!;
      chooseGoal(partyComp, makeCtx(w));

      expect(partyComp.goalUnreachable).toBe(true);
      expect(partyComp.goalTile).not.toBe(hearthTile);
      expect(partyComp.goalTile).toBeGreaterThanOrEqual(0);
    });
  });

  describe('separated members act alone', () => {
    it('separated follower paths toward goal when leader is unreachable', () => {
      const w = new TestWorld({ world: 'flat-test', seed: 'th-ai-separated' });
      const z = FLAT_TEST_SURFACE_Z;

      const leaderTile = w.index(10, 10, z);
      const followerTile = w.index(30, 10, z);
      const goalTile = w.index(20, 20, z);

      const partyId = createTestParty(w, 'raid', 'n');
      const leaderId = spawnHostileMember(
        w.game.world,
        w.game.registry,
        w.game.world.rngFor('18'),
        partyId,
        'gloam_captain',
        'captain',
        leaderTile,
        1,
        true,
      );
      const followerId = spawnHostileMember(
        w.game.world,
        w.game.registry,
        w.game.world.rngFor('18'),
        partyId,
        'gloam_warrior',
        'warriors',
        followerTile,
        1,
        false,
      );

      // Wall off the leader completely so follower cannot reach leader
      for (let x = 8; x <= 12; x++) {
        for (let y = 8; y <= 12; y++) {
          if (x === 8 || x === 12 || y === 8 || y === 12) {
            const t = w.index(x, y, z);
            w.carve(t, TileKind.Wall);
            w.setBuildingBlock(t, true);
          }
        }
      }

      // Step once to rebuild connectivity
      w.step(1);

      const partyComp = w.game.world.entities.get(partyId, C.Party)!;
      partyComp.goalTile = goalTile;
      partyComp.leaderId = leaderId;

      const followerH = w.game.world.entities.get(followerId, C.Hostile)!;

      memberThink(followerId, followerH, partyComp, makeCtx(w));

      // Follower has a motion path set toward goalTile rather than staying idle
      const motion = w.game.world.entities.get(followerId, C.Motion);
      expect(motion).toBeDefined();
    });
  });

  describe('loot carried off the map', () => {
    it('thief carrying owned item despawns at edge, destroys item, and gives owner thought', () => {
      const w = new TestWorld({ world: 'flat-test', seed: 'th-ai-loot-escape' });
      const z = FLAT_TEST_SURFACE_Z;

      // Spawn owner dwarf
      const dwarfId = w.spawnDwarf({ at: w.index(24, 24, z) });

      // Spawn an owned ring
      const ringTile = w.index(24, 1, z);
      const ringId = w.spawnItem('ring', 'gold', ringTile);
      w.game.world.services.items!.setOwner(ringId, dwarfId);

      // Create thief party
      const partyId = createTestParty(w, 'thief', 'n');
      const edgeTile = w.index(24, 0, z); // North edge
      const thiefId = spawnHostileMember(
        w.game.world,
        w.game.registry,
        w.game.world.rngFor('18'),
        partyId,
        'gloam_snatcher',
        'thief',
        edgeTile,
        0,
        false,
      );

      const partyComp = w.game.world.entities.get(partyId, C.Party)!;
      partyComp.edge = 'n';
      partyComp.state = 'retreat';
      pickUpLoot(thiefId, ringId, partyComp, makeCtx(w));

      // Step one tick so threats processes thief at edge
      w.step(1);

      // Thief despawns and emits ThiefEscaped
      const escapedEvents = w.events('ThiefEscaped');
      expect(escapedEvents.length).toBeGreaterThan(0);
      expect(escapedEvents[0]?.['itemId']).toBe(ringId);

      // Item is destroyed
      expect(w.game.world.entities.alive(ringId)).toBe(false);

      // Owner receives thief_escaped_with_my_things thought
      const morale = w.readers.of<MoraleReader>('15');
      const thoughts = morale.thoughts(dwarfId);
      expect(thoughts.some((t) => t.id === 'thief_escaped_with_my_things')).toBe(true);
    });
  });

  describe('hostile equipment on corpses and strip_corpse', () => {
    it('dead hostile retains equipment in wornItems on corpse', () => {
      const w = new TestWorld({ world: 'flat-test', seed: 'th-ai-corpse-strip' });
      const z = FLAT_TEST_SURFACE_Z;
      const tile = w.index(24, 24, z);

      const partyId = createTestParty(w, 'raid', 'n');
      const hostileId = spawnHostileMember(
        w.game.world,
        w.game.registry,
        w.game.world.rngFor('18'),
        partyId,
        'gloam_warrior',
        'warriors',
        tile,
        2,
        false,
      );

      const equip = w.game.world.entities.get(hostileId, C.Equipment)!;
      expect(equip.weapon).toBeGreaterThan(0);
      const weaponId = equip.weapon;

      // Hostile dies
      w.game.world.emit({
        type: 'CreatureDied',
        id: hostileId,
        tile,
        species: w.game.world.entities.get(hostileId, C.Creature)!.species,
        cause: 'combat',
      });

      // Step 11 ticks so items system ticks (cadence 10) and produces corpse
      w.step(11);

      const corpses = w.events('CorpseCreated');
      expect(corpses.length).toBeGreaterThan(0);
      const corpseEvent = corpses.find((e) => e['creatureId'] === hostileId);
      expect(corpseEvent).toBeDefined();

      const corpseId = corpseEvent!['id'] as number;
      const corpseData = w.game.world.entities.get(corpseId, C.Corpse)!;
      expect(corpseData.wornItems).toContain(weaponId);
    });
  });
});

describe('T-M6-18 shared threat targets', () => {
  it('selects each hostile\'s nearest dwarf and refreshes positions on the next step', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'shared-threat-targets', embark: 'none' });
    const z = FLAT_TEST_SURFACE_Z;
    const a = w.spawnDwarf({ at: w.index(10, 10, z) });
    const b = w.spawnDwarf({ at: w.index(20, 10, z) });
    const partyId = createTestParty(w);
    const first = spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'),
      partyId, 'gloam_warrior', 'warriors', w.index(12, 10, z), 1, false);
    const second = spawnHostileMember(w.game.world, w.game.registry, w.game.world.rngFor('18'),
      partyId, 'gloam_warrior', 'warriors', w.index(18, 10, z), 1, false);
    stepThreatMembers(makeCtx(w));
    expect(w.game.world.services.combat?.targetOf(first)).toBe(a);
    expect(w.game.world.services.combat?.targetOf(second)).toBe(b);

    w.game.movement.teleport(a, w.index(30, 10, z));
    w.game.movement.teleport(b, w.index(11, 10, z));
    stepThreatMembers(makeCtx(w));
    expect(w.game.world.services.combat?.targetOf(first)).toBe(b);
    expect(w.game.world.services.combat?.targetOf(second)).toBe(b);
  });
});

describe('F-13 raid loitering and door breaking', () => {
  it('F-13: a raid party outside a locked door with unreachable visible dwarf enters loiter, never engage, and retreats with withdrew', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'f13-unreachable-dwarf', embark: 'none' });
    const z = FLAT_TEST_SURFACE_Z;
    const center = w.index(24, 24, z);

    w.build('hearth', center, 'granite');

    // Build enclosure around hearth with a locked door at (24, 20)
    for (let x = 20; x <= 28; x++) {
      for (let y = 20; y <= 28; y++) {
        if (x === 20 || x === 28 || y === 20 || y === 28) {
          if (x === 24 && y === 20) continue; // door tile
          const t = w.index(x, y, z);
          w.carve(t, TileKind.Wall);
          w.setBuildingBlock(t, true);
        }
      }
    }
    const doorTile = w.index(24, 20, z);
    const doorId = w.build('door', doorTile, 'granite');
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: doorId, mode: 'locked' });

    // Open channel separating west side (x <= 20) from east side (x >= 22)
    for (let y = 0; y < w.map.h; y++) {
      w.carve(w.index(21, y, z), TileKind.Open);
    }
    w.step(1);

    // Spawn a dwarf on the west side across the channel, visible from the door
    w.spawnDwarf({ at: w.index(19, 19, z) });

    // Spawn a raid party outside the locked door at (24, 19)
    const partyId = createTestParty(w, 'raid', 'n');
    const leader = spawnHostileMember(
      w.game.world,
      w.game.registry,
      w.game.world.rngFor('18'),
      partyId,
      'gloam_warrior',
      'warriors',
      w.index(24, 19, z),
      2,
      false,
    );
    const party = w.game.world.entities.get(partyId, C.Party)!;
    party.leaderId = leader;

    // Step once to register entities
    w.step(1);

    let sawEngage = false;
    w.until((world) => {
      const p = world.game.world.entities.get(partyId, C.Party);
      if (p?.state === 'engage') sawEngage = true;
      return p?.state === 'loiter';
    }, 1500);

    expect(party.state).toBe('loiter');
    expect(sawEngage).toBe(false);

    // Party loiters for 2 days (2400 ticks), then retreats to edge and despawns
    w.until((world) => {
      const p = world.game.world.entities.get(partyId, C.Party);
      if (p?.state === 'engage') sawEngage = true;
      return world.events('RaidEnded').some((e) => e['partyId'] === partyId);
    }, 4500);

    expect(sawEngage).toBe(false);
    const raidEnded = w.events('RaidEnded').find((e) => e['partyId'] === partyId);
    expect(raidEnded).toBeDefined();
    expect(raidEnded?.['outcome']).toBe('withdrew');
    expect(party.state).toBe('gone');
  });

  it('F-13: a raid party with a reachable dwarf visible enters engage', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'f13-reachable-dwarf', embark: 'none' });
    const z = FLAT_TEST_SURFACE_Z;
    const center = w.index(24, 24, z);
    w.build('hearth', center, 'granite');

    // Spawn a reachable dwarf outdoors along the path
    w.spawnDwarf({ at: w.index(24, 15, z) });

    const result = arriveParty(
      w.game.world,
      w.game.registry,
      w.game.world.rngFor('18'),
      'raid',
      'gloam',
      2,
      'n',
      w.tick,
      0,
      2,
      false,
    );
    const partyId = result.partyId;

    w.until((world) => {
      const p = world.game.world.entities.get(partyId, C.Party);
      return p?.state === 'engage';
    }, 1000);

    const party = w.game.world.entities.get(partyId, C.Party);
    expect(party?.state).toBe('engage');
  });

  it('F-13: a breaksDoors party loitering at a locked door breaks it, returns to approach, and loiter timer does not fire', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'f13-door-break', embark: 'none' });
    const z = FLAT_TEST_SURFACE_Z;
    const center = w.index(24, 24, z);
    w.build('hearth', center, 'granite');

    // Build enclosure with locked door
    for (let x = 20; x <= 28; x++) {
      for (let y = 20; y <= 28; y++) {
        if (x === 20 || x === 28 || y === 20 || y === 28) {
          if (x === 24 && y === 20) continue;
          const t = w.index(x, y, z);
          w.carve(t, TileKind.Wall);
          w.setBuildingBlock(t, true);
        }
      }
    }
    const doorTile = w.index(24, 20, z);
    const doorId = w.build('door', doorTile, 'granite');
    w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: doorId, mode: 'locked' });

    // Spawn a siege party with trollkin (breaksDoors = true) right outside the locked door
    const partyId = createTestParty(w, 'siege', 'n');
    const leader = spawnHostileMember(
      w.game.world,
      w.game.registry,
      w.game.world.rngFor('18'),
      partyId,
      'trollkin',
      'warriors',
      w.index(24, 19, z),
      2,
      true,
    );
    const party = w.game.world.entities.get(partyId, C.Party)!;
    party.leaderId = leader;

    // Party enters loiter at the locked door
    w.until((world) => {
      const p = world.game.world.entities.get(partyId, C.Party);
      return p?.state === 'loiter';
    }, 1000);
    expect(party.state).toBe('loiter');

    // Wait for door to be broken: a granite door, by a trollkin without a ram (T-841)
    w.until((world) => {
      const buildings = world.readers.of<BuildingsReader>('14');
      const b = buildings.get(doorId);
      return b === undefined || b.state !== 'built';
    }, DOOR_BREAK_TICKS_STONE * RAM_STRIKES + 300);

    // After door breaks, goal becomes reachable, party returns to 'approach'
    w.until((world) => {
      const p = world.game.world.entities.get(partyId, C.Party);
      return p?.state === 'approach';
    }, 500);
    expect(party.state).toBe('approach');

    // Run for another 500 ticks and verify it does NOT retreat due to withdrew
    w.step(500);
    expect(party.state).not.toBe('retreat');
  });

  it('F-15: a bandit party reaches an outdoor stockpile holding items, loots, retreats with outcome looted, and despawns', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'f15-bandits-loot', embark: 'none' });
    const z = FLAT_TEST_SURFACE_Z;

    const spTile1 = w.index(24, 10, z);
    const spTile2 = w.index(25, 10, z);
    w.zone('stockpile', [spTile1, spTile2]);

    w.spawnItem('ring', 'gold', spTile1);
    w.spawnItem('amulet', 'silver', spTile2);

    const partyId = createTestParty(w, 'bandits', 'n');
    const leader = spawnHostileMember(
      w.game.world,
      w.game.registry,
      w.game.world.rngFor('18'),
      partyId,
      'hillfolk_bandit',
      'warriors',
      w.index(24, 2, z),
      0,
      false,
    );
    const member2 = spawnHostileMember(
      w.game.world,
      w.game.registry,
      w.game.world.rngFor('18'),
      partyId,
      'hillfolk_bandit',
      'warriors',
      w.index(25, 2, z),
      0,
      false,
    );

    const party = w.game.world.entities.get(partyId, C.Party)!;
    party.leaderId = leader;

    w.step(1);

    // Bandits approach stockpile, arrive, loot, retreat, and despawn at edge
    w.until((world) => world.events('RaidEnded').some((e) => e['partyId'] === partyId), 3000);

    const raidEnded = w.events('RaidEnded').find((e) => e['partyId'] === partyId);
    expect(raidEnded).toBeDefined();
    expect(raidEnded?.['outcome']).toBe('looted');
    expect(party.state).toBe('gone');
    expect(w.game.world.entities.alive(leader)).toBe(false);
    expect(w.game.world.entities.alive(member2)).toBe(false);
  });

  it('F-15: a bandit party at an empty stockpile loiters and withdraws after LOITER_DAYS_RAID with outcome withdrew', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'f15-bandits-empty', embark: 'none' });
    const z = FLAT_TEST_SURFACE_Z;

    const spTile1 = w.index(24, 10, z);
    const spTile2 = w.index(25, 10, z);
    w.zone('stockpile', [spTile1, spTile2]);

    const partyId = createTestParty(w, 'bandits', 'n');
    const leader = spawnHostileMember(
      w.game.world,
      w.game.registry,
      w.game.world.rngFor('18'),
      partyId,
      'hillfolk_bandit',
      'warriors',
      w.index(24, 2, z),
      0,
      false,
    );
    const member2 = spawnHostileMember(
      w.game.world,
      w.game.registry,
      w.game.world.rngFor('18'),
      partyId,
      'hillfolk_bandit',
      'warriors',
      w.index(25, 2, z),
      0,
      false,
    );

    const party = w.game.world.entities.get(partyId, C.Party)!;
    party.leaderId = leader;

    w.step(1);

    // Party should reach stockpile and enter loiter
    w.until((world) => {
      const p = world.game.world.entities.get(partyId, C.Party);
      return p?.state === 'loiter';
    }, 1500);

    expect(party.state).toBe('loiter');
    expect(party.loot.length).toBe(0);

    // After LOITER_DAYS_RAID (2 days = 2400 ticks), retreats to edge and despawns
    w.until((world) => world.events('RaidEnded').some((e) => e['partyId'] === partyId), 4500);

    const raidEnded = w.events('RaidEnded').find((e) => e['partyId'] === partyId);
    expect(raidEnded).toBeDefined();
    expect(raidEnded?.['outcome']).toBe('withdrew');
    expect(party.state).toBe('gone');
    expect(w.game.world.entities.alive(leader)).toBe(false);
    expect(w.game.world.entities.alive(member2)).toBe(false);
  });

  it('F-15: a raid whose walk returns unreachable loiters at nearest reachable tile and leaves after LOITER_DAYS_RAID', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'f15-walk-unreachable', embark: 'none' });
    const z = FLAT_TEST_SURFACE_Z;
    const center = w.index(24, 24, z);
    w.build('hearth', center, 'granite');

    const partyId = createTestParty(w, 'raid', 'n');
    const leader = spawnHostileMember(
      w.game.world,
      w.game.registry,
      w.game.world.rngFor('18'),
      partyId,
      'gloam_warrior',
      'warriors',
      w.index(24, 10, z),
      0,
      false,
    );
    const party = w.game.world.entities.get(partyId, C.Party)!;
    party.leaderId = leader;

    w.step(1);

    // Force walkTo to return 'unreachable' during approach to center
    const movement = w.game.world.services.movement!;
    const origWalkTo = movement.walkTo.bind(movement);
    let forced = false;
    movement.walkTo = (id, target, urgency, ctx) => {
      if (id === leader && target === center) {
        forced = true;
        return 'unreachable';
      }
      return origWalkTo(id, target, urgency, ctx);
    };

    // Step until party enters loiter
    w.until((world) => {
      const p = world.game.world.entities.get(partyId, C.Party);
      return p?.state === 'loiter';
    }, 1500);

    expect(forced).toBe(true);
    expect(party.goalUnreachable).toBe(true);
    expect(party.state).toBe('loiter');

    // Party loiters and retreats after LOITER_DAYS_RAID
    w.until((world) => world.events('RaidEnded').some((e) => e['partyId'] === partyId), 4500);

    const raidEnded = w.events('RaidEnded').find((e) => e['partyId'] === partyId);
    expect(raidEnded).toBeDefined();
    expect(raidEnded?.['outcome']).toBe('withdrew');
    expect(party.state).toBe('gone');
  });
});
