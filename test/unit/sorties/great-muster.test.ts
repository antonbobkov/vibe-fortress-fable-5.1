/** 27 § The muster, of a large party (T-1840): thirteen are never all ready at one look, and leave all the same. */

import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import type { SortieView } from '@systems/sorties';
import { MUSTER_DAYS, MUSTER_SPARE } from '@systems/sorties/constants';
import { fieldSquad } from '../../scenarios/wild-squad-arena';
import { raidHall, type RaidHall } from './raid-hall';

const now = (h: RaidHall): SortieView => h.reader().sent().at(-1)!;

/** Two squads of six and one who can heal: ordered, with what is asked of the player meanwhile. */
function thirteen(): { h: RaidHall; party: readonly EntityId[]; asked: GameEvent[] } {
  const h = raidHall({ minDays: 1 });
  const { guard } = fieldSquad(h.w, 'copper', 36, 40, Z);
  const sixth = h.w.spawnDwarf({ at: h.w.index(52, 42, Z) });
  expect(h.w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: h.squad, members: [...h.fighters, sixth] } as never)).toEqual({ ok: true });
  // They only train, as the squads of a hall at peace do.
  for (const squadId of [h.squad, guard]) h.w.game.world.applyCommand({ type: 'SetSquadMode', squadId, mode: 'train' } as never);
  const asked: GameEvent[] = [];
  h.w.game.world.onEvents((batch: readonly GameEvent[]) => asked.push(...batch.filter((e) => e.type === 'SortieShort')));
  expect(h.send({ squads: [h.squad, guard], hands: [h.home[0]!] })).toBe('ok');
  const party = [...now(h).members, ...now(h).hands];
  expect(party).toHaveLength(13);
  return { h, party, asked };
}

const run = (h: RaidHall, days: number, each: (t: number) => void, done = (): boolean => now(h).state === 'away'): void => {
  for (let t = 0; t < days * TICKS_PER_DAY && !done(); t += 5) { h.w.step(5); each(t); }
};
const want = (h: RaidHall, id: EntityId, needs: Record<string, number>): void => {
  const { entities } = h.w.game.world;
  const n = entities.get(id, C.Needs);
  if (n !== undefined) entities.add(id, C.Needs, { ...n, ...needs });
};

describe('27 the muster of thirteen', () => {
  it('leaves while now one of them is thirsty, now another hungry or tired, and who is at the edge has it there', () => {
    const { h, party, asked } = thirteen();
    const { entities, services } = h.w.game.world;
    let k = 0;
    const camped = new Set<string>();
    run(h, 3, (t) => {
      // Somebody wants something badly at every moment, as in a hall of forty-six.
      if (t % 40 === 0) want(h, party[k++ % party.length]!, [{ thirst: 90 }, { hunger: 90 }, { rest: 92 }][k % 3]!);
      const { state, muster } = now(h);
      if (state !== 'leaving') return;
      for (const id of muster!.here) {
        const b = entities.get(id, C.Brain)!;
        if (b.behavior === 'need' && b.targetTile === services.movement!.tileOf(id)) camped.add(b.activity);
      }
    });
    expect(now(h)).toMatchObject({ state: 'away', members: party.slice(0, 12) });
    expect(asked).toEqual([]);
    expect([...camped].sort()).toEqual(['hunger', 'sleep', 'thirst']);
    expect(h.lines.join('\n')).toMatch(/has left: 13 dwarves\. Home by [^.]*\.$/m);
  }, 180_000);

  it('meets a badger on the way to the edge, and nobody goes home for it', () => {
    const { h, party, asked } = thirteen();
    const { entities, services } = h.w.game.world;
    const { map } = h.w.game.world;
    let badger = 0;
    let strayed = 0;
    run(h, 3, () => {
      if (now(h).state !== 'leaving') return;
      const tiles = party.map((id) => services.movement!.tileOf(id)).filter((t) => t >= 0);
      if (badger === 0) {
        const at = tiles[0]!;
        for (const id of party) want(h, id, { comfort: 70, joy: 70, social: 70, hunger: 45 });
        badger = h.w.spawnCreature('badger', h.w.index(map.xOf(at) + (map.xOf(at) < map.w / 2 ? 6 : -6), map.yOf(at), Z), 'wild');
        entities.add(badger, C.Wild, { ...entities.get(badger, C.Wild)!, state: 'attack' });
      }
      for (const id of party) {
        const b = entities.get(id, C.Brain);
        if (b?.behavior === 'need' && b.targetTile !== services.movement!.tileOf(id)) strayed += 1;
      }
    });
    expect(badger).toBeGreaterThan(0);
    expect(now(h).state).toBe('away');
    expect(now(h).members.length).toBeGreaterThanOrEqual(11);
    expect(strayed).toBe(0);
    expect(asked).toEqual([]);
  }, 180_000);

  it('goes without one in six who does not come, without a question, and the log names them; over a save', () => {
    const { h, party, asked } = thirteen();
    const late = party.slice(1, 1 + Math.floor(13 / MUSTER_SPARE));
    const far = h.w.index(8, 8, Z);
    const from = h.w.game.tick;
    let loaded = false;
    const hold = (): void => {
      const { entities, services } = h.w.game.world;
      for (const id of party) want(h, id, { rest: 5, thirst: 5, hunger: 5 });
      for (const id of late) if (entities.has(id, C.Position)) { services.movement!.stopWalking(id); services.movement!.teleport(id, far); }
      if (!loaded && (now(h).muster?.here.length ?? 0) > 6) { loaded = true; h.reload(); }
    };
    run(h, 4, hold);
    expect(loaded).toBe(true);
    expect(asked).toEqual([]);
    expect(h.w.game.tick - from).toBeGreaterThanOrEqual(MUSTER_DAYS * TICKS_PER_DAY);
    expect(now(h)).toMatchObject({ state: 'away', stayed: late });
    expect(h.lines.join('\n')).toMatch(/has left: 11 of 13 dwarves\..* At home: /);
  }, 180_000);

  it('asks where more are missing than that, and says who had come and is gone again', () => {
    const { h, party, asked } = thirteen();
    const { entities, services } = h.w.game.world;
    const late = party.slice(1, 4);
    const far = h.w.index(8, 8, Z);
    run(h, 5, () => {
      for (const id of party) want(h, id, { rest: 5, thirst: 5, hunger: 5 });
      // They come to the depot, and are kept from the edge.
      if (now(h).state === 'leaving') for (const id of late) if (entities.has(id, C.Position)) { services.movement!.stopWalking(id); services.movement!.teleport(id, far); }
    }, () => asked.length > 0);
    expect(asked[0]).toMatchObject({ missing: late });
    expect(now(h).state).toBe('leaving');
    expect(now(h).muster!.here).toHaveLength(10);
  }, 180_000);
});
