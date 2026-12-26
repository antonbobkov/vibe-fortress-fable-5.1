/**
 * Sieges that breach (18 § Siege breakers, ladders and the catapult): a ladder goes up against a
 * built wall and the party climbs it; a fortress dwarf at its head pushes it down; a catapult's
 * stones break a built wall from range; a catapult smashed leaves a wreck and no corpse.
 */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat/reader';
import { LADDER_PUSH_TICKS } from '@systems/threats/constants';
import { calculatePartyComposition, spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

/** A ring of built granite walls around the hearth at (24, 24), from 20 to 28. */
function walledHearth(w: TestWorld): void {
  w.build('hearth', w.index(24, 24, Z), 'granite');
  for (let x = 20; x <= 28; x++) {
    for (let y = 20; y <= 28; y++) {
      if (x === 20 || x === 28 || y === 20 || y === 28) w.build('wall', w.index(x, y, Z), 'granite');
    }
  }
}

/** A siege at the north: a captain leading, and `roles` of `species` beside it, spawned now. */
function siege(w: TestWorld, members: readonly [string, string][]): { partyId: EntityId; ids: EntityId[] } {
  const entities = w.game.world.entities;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'siege', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: 1 + members.length,
    breakers: [...new Set(members.map(([role]) => role))],
  });
  const rng = w.game.world.rngFor('18');
  spawnHostileMember(w.game.world, w.game.registry, rng, partyId, 'gloam_captain', 'captain', w.index(24, 8, Z), 2, true);
  const ids = members.map(([role, species], i) =>
    spawnHostileMember(w.game.world, w.game.registry, rng, partyId, species, role, w.index(21 + i, 9, Z), 2, false));
  return { partyId, ids };
}

const party = (w: TestWorld, id: EntityId): Party => w.game.world.entities.get(id, C.Party) as Party;
const ladderCrew: [string, string][] = [['ladder', 'gloam_warrior'], ['ladder', 'gloam_warrior']];
const engineCrew: [string, string][] = [['engine', 'gloam_catapult'], ['engineer', 'gloam_warrior'], ['engineer', 'gloam_warrior']];

describe('sieges that breach', () => {
  it('brings two ladder crews and a horde\'s catapult with its pair, on top of its size', () => {
    const plain = calculatePartyComposition('siege', 20, 30, 4, false, 4);
    const kit = calculatePartyComposition('siege', 20, 30, 4, false, 4, ['ladder', 'engine']);
    expect(kit.length).toBe(plain.length + 7);
    // A bone-caller comes after everyone from year 3 (T-1494).
    expect(kit.at(-1)?.role).toBe('bonecaller');
    expect(kit.slice(-8, -1).map((m) => m.role)).toEqual(['ladder', 'ladder', 'ladder', 'ladder', 'engine', 'engineer', 'engineer']);
  });

  it('raises a ladder against a built wall and its party climbs over', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'siege-ladder', embark: 'none' });
    walledHearth(w);
    const { partyId } = siege(w, ladderCrew);
    w.until((tw) => tw.events('LadderClimbed').length > 0, 2400);
    const raised = w.events('LadderRaised')[0]!;
    expect(raised['material']).toBe('granite');
    const P = party(w, partyId);
    expect(P.breach?.['ladder']?.ladder).toBe('up');
    // The first over is inside the ring, on the hearth's ground.
    const over = w.events('LadderClimbed')[0]!['id'] as EntityId;
    const p = w.game.world.entities.get(over, C.Position)!;
    expect(p.x > 20 && p.x < 28 && p.y > 20 && p.y < 28).toBe(true);
  });

  it('a siege\'s two ladders go up at two places on its wall', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'siege-two-ladders', embark: 'none' });
    walledHearth(w);
    siege(w, [...ladderCrew, ...ladderCrew]);
    w.until((tw) => tw.events('LadderRaised').length >= 2, 3000);
    const [a, b] = w.events('LadderRaised');
    expect(a!['foot']).not.toBe(b!['foot']);
    expect(a!['tile']).not.toBe(b!['tile']);
  });

  it('a soldier at its head pushes the ladder down', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'siege-ladder-push', embark: 'none' });
    walledHearth(w);
    const { partyId } = siege(w, ladderCrew);
    w.until((tw) => tw.events('LadderRaised').length > 0, 2400);
    const landing = w.events('LadderRaised')[0]!['landing'] as TileIndex;
    // A soldier stationed at the ladder's head.
    const d = w.spawnDwarf({ at: landing });
    const world = w.game.world;
    world.applyCommand({ type: 'CreateSquad', name: 'Wall Guard' });
    const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
    world.applyCommand({ type: 'SetSquadMembers', squadId, members: [d] });
    world.applyCommand({ type: 'SetSquadStation', squadId, tile: landing });
    world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'active' });
    w.until((tw) => tw.events('LadderPushed').length > 0, LADDER_PUSH_TICKS + 40);
    const pushed = w.events('LadderPushed')[0]!;
    expect(['down', 'broken']).toContain(party(w, partyId).breach?.['ladder']?.ladder);
    expect(typeof pushed['broken']).toBe('boolean');
  });

  // A siege of the five years' halls: 29 raiders over the wall of a closed room, the ladder pushed down behind them and
  // broken. Turned home, they stood there for two days and were gone from inside the hall with 34 pieces of loot.
  for (const how of ['going home', 'running'] as const) {
    it(`${how}, those over the wall come back over it when the ladder has been pushed down behind them`, () => {
      const w = new TestWorld({ world: 'flat-test', seed: 'siege-ladder', embark: 'none' });
      walledHearth(w);
      const { partyId } = siege(w, [...ladderCrew, ['warriors', 'gloam_warrior'], ['warriors', 'gloam_warrior']]);
      const entities = w.game.world.entities;
      const inside = (): EntityId[] => entities.with(C.Hostile).filter((id) => {
        const p = entities.get(id, C.Position);
        return p !== undefined && p.x > 20 && p.x < 28 && p.y > 20 && p.y < 28;
      });
      w.until(() => inside().length >= 3, 3600);
      const P = party(w, partyId);
      Object.assign(P.breach!['ladder']!, { ladder: 'broken', pushes: 1, push: 0 });
      delete P.breach!['ladder']!.climber;
      const shut = inside();
      if (how === 'going home') Object.assign(P, { state: 'retreat', stateSince: w.tick, outcome: 'withdrew' });
      else for (const id of shut) entities.get(id, C.Hostile)!.nerveLost = true;
      w.until(() => inside().length === 0, TICKS_PER_DAY / 4);
      const out = shut.filter((id) => entities.alive(id));
      expect(out.length).toBeGreaterThan(0);
      w.until(() => shut.every((id) => !entities.alive(id)), TICKS_PER_DAY / 2);
      expect(w.events('CreatureDied').filter((e) => shut.includes(e['id'] as EntityId))).toEqual([]);
    });
  }

  it('a catapult breaks a built wall from range', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'siege-engine', embark: 'none' });
    walledHearth(w);
    const { ids } = siege(w, engineCrew);
    w.until((tw) => tw.events('WallBroken').length > 0, 6000);
    const set = w.events('EngineSet')[0]!;
    expect(w.events('EngineShot').length).toBeGreaterThan(0);
    const from = set['from'] as TileIndex;
    const broke = w.events('WallBroken')[0]!;
    expect(broke['by']).toBe('engine');
    // It threw from a distance, never at the wall's foot.
    const map = w.map;
    const face = broke['tile'] as TileIndex;
    expect(Math.max(Math.abs(map.xOf(from) - map.xOf(face)), Math.abs(map.yOf(from) - map.yOf(face)))).toBeGreaterThanOrEqual(5);
    expect(w.game.world.entities.alive(ids[0]!)).toBe(true);
  });

  it('a catapult does not throw at a corner, whose breach opens no way in (play-test 32)', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'siege-engine', embark: 'none' });
    walledHearth(w);
    siege(w, engineCrew);
    w.until((tw) => tw.events('EngineSet').length > 0, 6000);
    const map = w.map;
    const face = w.events('EngineSet')[0]!['tile'] as TileIndex;
    const x = map.xOf(face), y = map.yOf(face);
    // A corner of the ring: a diagonal past two walls is no step (22 § Edges).
    expect((x === 20 || x === 28) && (y === 20 || y === 28)).toBe(false);
  });

  it('a catapult smashed leaves its wreck and no corpse', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'siege-engine-smashed', embark: 'none' });
    walledHearth(w);
    const { ids } = siege(w, engineCrew);
    const engine = ids[0]!;
    w.step(5);
    const body = w.game.world.entities.get(engine, C.Body)!;
    w.game.world.emit({ type: 'DamageDealt', defenderId: engine, attackerId: 0, part: 'torso', damageType: 'blunt', amount: body.parts[1]!.maxHp * 2 });
    w.step(3);
    expect(w.events('EngineSmashed').length).toBe(1);
    expect(w.events('CreatureDied').find((e) => e['id'] === engine)?.['noCorpse']).toBe(true);
    expect(w.game.world.entities.alive(engine)).toBe(false);
  });

  it('a carrier felled on the way drops its ladder', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'siege-ladder-dropped', embark: 'none' });
    walledHearth(w);
    const { ids } = siege(w, ladderCrew);
    w.step(5);
    const carrier = ids[0]!;
    const body = w.game.world.entities.get(carrier, C.Body)!;
    w.game.world.emit({ type: 'DamageDealt', defenderId: carrier, attackerId: 0, part: 'torso', damageType: 'blunt', amount: body.parts[1]!.maxHp * 2 });
    w.until((tw) => tw.events('LadderDropped').length > 0, 600);
    expect(w.events('LadderRaised').length).toBe(0);
  });

  it('a catapult whose crew is felled is the fortress\'s', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'siege-engine-taken', embark: 'none' });
    walledHearth(w);
    const { ids } = siege(w, engineCrew);
    w.step(5);
    for (const id of ids.slice(1)) {
      const body = w.game.world.entities.get(id, C.Body)!;
      w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'torso', damageType: 'blunt', amount: body.parts[1]!.maxHp * 2 });
    }
    w.until((tw) => tw.events('EngineTaken').length > 0, 600);
    // Two of its four felled, the party may go home first: then it is left behind.
    expect(w.events('EngineTaken')[0]).toMatchObject({ id: ids[0] });
    expect(['crew', 'left']).toContain(w.events('EngineTaken')[0]!['cause']);
    expect(w.game.world.entities.alive(ids[0]!)).toBe(false);
  });
});
