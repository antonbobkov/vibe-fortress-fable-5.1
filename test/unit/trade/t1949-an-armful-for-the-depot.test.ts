/**
 * T-1949: a hauler for the depot takes along the goods for it that lie beside the one he fetches, as many as one can carry at
 * once (11 § Hauling, *An armful for the depot*). Each good stays a haul of its own: taken back, lost or dropped, it alone is.
 */
import { describe, expect, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import type { EntityId } from '@core/types';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { ARMFUL_WEIGHT } from '@systems/jobs/constants';
import type { TradeReader } from '@systems/trade';
import { checkInvariants } from '../../scenarios/invariants';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

function hall(haulers = 1) {
  const w = new TestWorld({ seed: 't1949-armful', world: 'flat-test', embark: 'none' });
  const depot = w.build('trade_depot', w.index(45, 8, Z), 'granite');
  const who = Array.from({ length: haulers }, (_, k) => w.spawnDwarf({ at: w.index(48 + k, 14, Z) }));
  w.step(1);
  const jobs = w.readers.of<JobsReader>('11');
  const items = w.readers.of<ItemsReader>('13');
  const send = (ids: readonly EntityId[]): void => expect(w.game.world.applyCommand({ type: 'MoveToDepot', depotId: depot, itemIds: [...ids] } as never)).toEqual({ ok: true });
  const atDepot = (ids: readonly EntityId[]): number => ids.filter((id) => ((items.get(id)?.flags ?? 0) & ItemFlag.AtDepot) !== 0).length;
  const carried = (id: EntityId): EntityId[] => [...items.carriedItems(id)];
  return { w, depot, who, jobs, items, send, atDepot, carried };
}

describe('T-1949 an armful for the depot', () => {
  it('brings ten helmets from one tile in four trips, three at a time', () => {
    const { w, who, send, atDepot, carried } = hall();
    const helmets = Array.from({ length: 10 }, () => w.spawnItem('helm', 'iron', w.index(60, 20, Z)));
    send(helmets);
    let trips = 0;
    let most = 0;
    let had = 0;
    w.until(() => {
      const n = carried(who[0] as EntityId).filter((id) => helmets.includes(id)).length;
      if (had > 0 && n === 0) trips += 1;
      had = n;
      most = Math.max(most, n);
      return atDepot(helmets) === 10 && n === 0;
    }, 3000);
    expect(atDepot(helmets)).toBe(10);
    expect(most).toBe(3);
    expect(trips).toBe(4);
    expect(w.events('JobCompleted').length).toBe(10);
    expect(most * 3).toBeLessThanOrEqual(ARMFUL_WEIGHT);
  });

  it('takes what lies on the next tile too, and nothing beyond it', () => {
    const { w, who, send, carried } = hall();
    const [here, beside, far] = [60, 61, 63].map((x) => w.spawnItem('helm', 'iron', w.index(x, 20, Z))) as [EntityId, EntityId, EntityId];
    send([here, beside, far]);
    let seen: EntityId[] = [];
    w.until(() => {
      const now = carried(who[0] as EntityId).filter((id) => [here, beside, far].includes(id));
      if (now.length > seen.length) seen = now;
      return now.length === 2;
    }, 1000);
    expect([...seen].sort((a, b) => a - b)).toEqual([here, beside].sort((a, b) => a - b));
  });

  it('takes one heavy thing at a time, as before', () => {
    const { w, who, send, atDepot, carried } = hall();
    const logs = [0, 1, 2].map(() => w.spawnItem('log', 'oak', w.index(60, 20, Z)));
    send(logs);
    let most = 0;
    w.until(() => { most = Math.max(most, carried(who[0] as EntityId).filter((id) => logs.includes(id)).length); return atDepot(logs) === 3; }, 3000);
    expect(atDepot(logs)).toBe(3);
    expect(most).toBe(1);
  });

  it('a dwarf called away lays all of it down, and every good waits for the next hauler', () => {
    const { w, who, jobs, items, send, atDepot, carried } = hall();
    const helmets = [0, 1, 2].map(() => w.spawnItem('helm', 'iron', w.index(70, 30, Z)));
    send(helmets);
    w.until(() => carried(who[0] as EntityId).filter((id) => helmets.includes(id)).length === 3, 1000);
    w.step(5);
    expect(helmets.map((id) => jobs.byKey(`depot:${id}`)?.workerId)).toEqual([who[0], who[0], who[0]]);
    expect(w.readers.of<TradeReader>('20').depotHauls(w.readers.of<{ depots(): EntityId[] }>('14').depots()[0] as EntityId)).toBe(3);
    w.game.world.services.jobs.interrupt(who[0] as EntityId, true);
    expect(carried(who[0] as EntityId).filter((id) => helmets.includes(id))).toEqual([]);
    for (const id of helmets) {
      expect(jobs.byKey(`depot:${id}`)?.state).toBe('open');
      expect(jobs.byKey(`depot:${id}`)?.workerId).toBe(0);
      expect(w.game.world.entities.get(id, C.Position)).toBeDefined();
    }
    expect(items.get(helmets[1] as EntityId)?.reservedBy).toBe(0);
    w.until(() => atDepot(helmets) === 3, 2000);
    expect(atDepot(helmets)).toBe(3);
  });

  it('one haul cancelled on the way is laid down alone; the dead drop all of it', () => {
    const { w, who, jobs, send, atDepot, carried } = hall();
    const helmets = [0, 1, 2].map(() => w.spawnItem('helm', 'iron', w.index(70, 30, Z)));
    send(helmets);
    const by = who[0] as EntityId;
    w.until(() => carried(by).filter((i) => helmets.includes(i)).length === 3, 1000);
    const along = helmets.find((id) => jobs.byKey(`depot:${id}`)?.data['along'] !== undefined) as EntityId;
    expect(w.game.world.applyCommand({ type: 'CancelJob', jobId: jobs.byKey(`depot:${along}`)!.id } as never)).toEqual({ ok: true });
    expect(carried(by).filter((id) => helmets.includes(id)).length).toBe(2);
    expect(jobs.byKey(`depot:${along}`)).toBeUndefined();
    w.step(1);
    w.game.world.emit({ type: 'DamageDealt', defenderId: by, attackerId: 0, part: 'torso', damageType: 'blunt', amount: 999 });
    w.until(() => w.events('CreatureDied').length > 0, 5);
    w.step(2);
    for (const id of helmets) expect(w.game.world.entities.get(id, C.Item)?.carriedBy).not.toBe(by);
    w.spawnDwarf({ at: w.index(48, 14, Z) });
    w.until(() => atDepot(helmets) === 2, 3000);
    expect(atDepot(helmets)).toBe(2);
    expect(checkInvariants(w.game)).toEqual([]);
  });
});
