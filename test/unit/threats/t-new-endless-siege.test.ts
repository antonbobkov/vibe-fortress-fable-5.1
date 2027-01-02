/**
 * A siege that never ended (18 § Siege breakers, ladders; § Party AI, A sure end): in a hall of Year 7 forty goblins
 * climbed in over one wall and out over another for eighty days, and the hall starved behind its doors.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, type Party } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import { LOITER_DAYS_SIEGE, QUIET_END_DAYS } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

/** A hearth behind a wall three deep, which no ladder crosses, and before its north side a gap a tile wide with a wall one deep round it. */
function gapBeforeWall(w: TestWorld): void {
  w.build('hearth', w.index(24, 24, Z), 'granite');
  for (let x = 18; x <= 30; x++) {
    for (let y = 16; y <= 30; y++) {
      const out = Math.max(Math.abs(x - 24), Math.abs(y - 24));
      if ((out >= 4 && out <= 6) || y === 16 || (y === 17 && (x === 18 || x === 30))) w.build('wall', w.index(x, y, Z), 'granite');
    }
  }
}

/** Whether a raider stands in the gap. */
function inGap(w: TestWorld, m: EntityId): boolean {
  const p = w.game.world.entities.get(m, C.Position);
  return p !== undefined && p.y === 17 && p.x > 18 && p.x < 30;
}

function siege(w: TestWorld, roles: readonly string[]): EntityId {
  const { world, registry } = w.game;
  const partyId = world.entities.create('party');
  world.entities.add(partyId, C.Party, {
    civ: 'gloam', purpose: 'siege', members: [], leaderId: 0, state: 'approach', goalTile: 0, goalEntity: 0,
    arrivedTick: w.tick - 200, stateSince: w.tick, loot: [], edge: 'n', size: 1 + roles.length, breakers: [...new Set(roles)],
  });
  const rng = world.rngFor('18');
  spawnHostileMember(world, registry, rng, partyId, 'gloam_captain', 'captain', w.index(24, 8, Z), 2, true);
  roles.forEach((role, i) => spawnHostileMember(world, registry, rng, partyId, 'gloam_warrior', role, w.index(21 + i, 9, Z), 2, false));
  return partyId;
}

const party = (w: TestWorld, id: EntityId): Party | undefined => w.game.world.entities.get(id, C.Party);

describe('a siege has an end', () => {
  it('the second ladder does not lead back out of the gap the first one led into, and the siege goes home when its wait is over', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'siege-ring', embark: 'none' });
    gapBeforeWall(w);
    const id = siege(w, ['ladder', 'ladder', 'ladder', 'ladder', 'warriors', 'warriors']);
    // The second pair finds its wall only once the whole party is over the first, as in the hall it was seen in.
    const P = party(w, id)!;
    w.until(() => P.breach?.['ladder:1'] !== undefined, 50);
    Object.assign(P.breach!['ladder:1']!, { targetId: 0, tile: -1, stands: [], landing: -1, plannedTick: TICKS_PER_DAY * 100 });
    w.until(() => P.members.every((m) => inGap(w, m)), 2400);
    P.breach!['ladder:1']!.plannedTick = 0;
    w.until((tw) => tw.events('RaidEnded').length > 0 || tw.tick > (LOITER_DAYS_SIEGE + 3) * TICKS_PER_DAY, (LOITER_DAYS_SIEGE + 4) * TICKS_PER_DAY);
    expect(w.events('LadderClimbed').length).toBeGreaterThan(0);
    expect(w.events('LadderRaised')).toHaveLength(1);
    expect(w.events('RaidEnded').map((e) => e['outcome'])).toEqual(['withdrew']);
    expect(party(w, id)?.state ?? 'gone').toBe('gone');
    // Nobody was shut in by his own ladder: they all walked off the map.
    expect(w.events('RaidersShutIn')).toEqual([]);
  });

  it('two ladders that stand in a ring already are not climbed round and round', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'siege-ring', embark: 'none' });
    gapBeforeWall(w);
    const id = siege(w, ['ladder', 'ladder', 'ladder', 'ladder', 'warriors', 'warriors']);
    w.until((tw) => tw.events('LadderClimbed').length > 0, 2400);
    const P = party(w, id)!;
    const first = P.breach!['ladder']!.ladder === 'up' ? P.breach!['ladder']! : P.breach!['ladder:1']!;
    const other = first === P.breach!['ladder'] ? 'ladder:1' : 'ladder';
    // As the old save has it: the other ladder over the same wall, from the gap to the field.
    P.breach!['ladder'] = first;
    P.breach!['ladder:1'] = { ...P.breach![other]!, ...first, crew: P.breach![other]!.crew ?? [], stands: [first.landing!], landing: first.stands[0]!, ladder: 'up' };
    const climbs = new Map<EntityId, number>();
    const was = new Map(P.members.map((m) => [m, inGap(w, m)]));
    for (let k = 0; k < 2 * TICKS_PER_DAY; k += 1) {
      w.step();
      for (const m of P.members) if (inGap(w, m) !== was.get(m)) { was.set(m, inGap(w, m)); climbs.set(m, (climbs.get(m) ?? 0) + 1); }
    }
    expect(Math.max(...climbs.values())).toBe(1);
  });

  it('a siege that keeps coming and going goes home after the days in which nobody fell', () => {
    const w = new TestWorld({ world: 'flat-test', seed: 'siege-quiet', embark: 'none' });
    gapBeforeWall(w);
    const id = siege(w, ['warriors', 'warriors']);
    const P = party(w, id)!;
    // Whatever it is that sends it on its way again each time it waits: no state's own clock ever runs out.
    const start = P.arrivedTick;
    while (P.state !== 'retreat' && w.tick < start + (QUIET_END_DAYS + 1) * TICKS_PER_DAY) {
      if (P.state === 'loiter') Object.assign(P, { state: 'approach', stateSince: w.tick });
      delete P.wreck;
      delete P.firstLoiter;
      delete P.lineLoiter;
      w.step();
    }
    expect(P.state).toBe('retreat');
    expect(w.tick - start).toBeGreaterThanOrEqual(QUIET_END_DAYS * TICKS_PER_DAY);
  });
});
