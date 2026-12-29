/**
 * 20 § Movement step 3, *Shut out*: a gate locked while a caravan is on its way to the depot behind it. The
 * caravan used to settle where it stood: its goods lay in the depot, its merchants outside, and no trade opened
 * for the whole visit, nor was a word said.
 */
import { describe, expect, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TradeReader, TradeSystem } from '@systems/trade';
import { roundTrip } from '@app/game-save';
import { TestWorld } from '../../scenarios/test-world';

const Z = 32;

/** A walled yard with a depot in it and one door, a trader inside, and a caravan that has just set out for it. */
function onTheRoad(): { w: TestWorld; depot: number; door: number; trade: () => TradeSystem; reader: () => TradeReader } {
  const w = new TestWorld({ seed: 'shut-out', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 31 * TICKS_PER_DAY });
  const depot = w.build('trade_depot', w.index(45, 8, Z), 'granite');
  for (let x = 40; x <= 56; x += 1) for (const y of [3, 17]) if (!(x === 48 && y === 17)) w.carve(w.index(x, y, Z), TileKind.Wall);
  for (let y = 3; y <= 17; y += 1) for (const x of [40, 56]) w.carve(w.index(x, y, Z), TileKind.Wall);
  const door = w.build('door', w.index(48, 17, Z), 'granite');
  const trader = w.spawnDwarf({ at: w.index(50, 12, Z) });
  w.game.world.applyCommand({ type: 'SetLabor', dwarfId: trader, labor: 'trading', on: true });
  w.step(1);
  w.until(() => w.events('CaravanArrived').length > 0, 20 * TICKS_PER_DAY);
  w.step(20);
  return { w, depot, door, trade: () => w.game.world.scheduler.byId('20') as TradeSystem, reader: () => w.readers.of<TradeReader>('20') };
}

const lock = (w: TestWorld, door: number, mode: string): void => { expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode }).ok).toBe(true); };

describe('a caravan shut out of its depot', () => {
  it('waits outside with its goods and says so, once', () => {
    const { w, depot, door, trade } = onTheRoad();
    lock(w, door, 'locked');
    w.step(TICKS_PER_DAY);
    const a = trade().serialize().activeCaravan!;
    expect(a.state).toBe('stranded');
    expect(w.events('CaravanAtDepot')).toHaveLength(0);
    expect(w.events('CaravanWaiting').map((e) => [e['reason'], e['depotId']])).toEqual([['shut_out', depot]]);
    // Nothing of the merchants' lies behind the wall.
    const inDepot = w.game.world.entities.with(C.Item).filter((id) => { const it = w.game.world.entities.get(id, C.Item); return it?.containerId === depot && (it.flags & ItemFlag.Merchant) !== 0; });
    expect(inDepot).toHaveLength(0);
  });

  it('comes in when the gate opens, after a load too, and serves the trade that was asked for', () => {
    const { w, depot, door, trade, reader } = onTheRoad();
    expect(w.game.world.applyCommand({ type: 'TradeOpen', depotId: depot }).ok).toBe(true);
    lock(w, door, 'locked');
    w.step(TICKS_PER_DAY);
    w.replaceGame(roundTrip(w.game).game);
    lock(w, door, 'open');
    w.until(() => w.events('CaravanAtDepot').length > 0, TICKS_PER_DAY);
    w.until(() => reader().sessionOpen(), TICKS_PER_DAY);
    const a = trade().serialize().activeCaravan!;
    const footprint = w.game.world.entities.get(depot, C.Building)!.footprint;
    for (const m of a.merchants) { const p = w.game.world.entities.get(m, C.Position)!; expect(footprint).toContain(w.index(p.x, p.y, p.z)); }
  });

  it('leaves at the end of its stay when nobody opens, and it costs no regard', () => {
    const { w, door, reader } = onTheRoad();
    const civ = String(w.events('CaravanArrived')[0]!['civ']) as Parameters<TradeReader['reputation']>[0];
    const before = reader().reputation(civ);
    lock(w, door, 'locked');
    w.until(() => w.events('CaravanDeparted').length > 0, 9 * TICKS_PER_DAY);
    expect(reader().activeCaravan()).toBeNull();
    expect(reader().reputation(civ)).toBe(before);
  });
});
