/**
 * The wider hall's review, `20-trade-and-caravans.md`: whose a caged creature is that comes back from the merchants, what
 * becomes of the hall's caught bandits, and a caravan the shut passes kept away.
 */
import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { GameEvent } from '@core/events';
import type { Command, CommandResult } from '@core/commands';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { Registrations, type TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import type { TradeReader } from '@systems/trade';
import type { TradeSession, TradeStateV1 } from '@systems/trade/state';
import { TestWorld } from '../../scenarios/test-world';

interface Inner { serialize(): TradeStateV1; reader(): TradeReader; applyCommand(cmd: Command, ctx: TickContext): CommandResult; arrive(ctx: TickContext, civ: string): void; unload(ctx: TickContext, a: unknown): void; depart(ctx: TickContext, reason?: string): void; handle(event: GameEvent, ctx: TickContext): void; active: { depotId: EntityId; lost: boolean; goods: EntityId[]; outlaws?: EntityId[] } | null; sessionState: TradeSession | null; spec: { temper: number } | null; scheduleState: Record<string, { nextArrivalTick: number; banUntilYear: number }> }
const trade = (w: TestWorld): Inner => w.game.world.scheduler.byId('20') as unknown as Inner;
function context(w: TestWorld): TickContext {
  return { world: w.game.world, registry: w.game.registry, readers: w.readers, tick: w.tick,
    rng: w.game.world.rngFor('20'), register: new Registrations(),
    jobs: w.game.world.services.jobs, terrain: w.game.world.services.terrain,
    spawn: w.game.world.services.spawn, emit: (event) => w.game.world.emit(event) };
}
const faction = (w: TestWorld, id: EntityId): string | undefined => w.game.world.entities.get(id, C.Creature)?.faction;

function hall(seed: string): { w: TestWorld; depot: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: 31 * TICKS_PER_DAY });
  return { w, depot: w.build('trade_depot', w.index(45, 8, Z), 'granite') };
}
/** `id` shut in a new cage, in `at`. */
function shut(w: TestWorld, id: EntityId, at: number | { containerId: EntityId }): EntityId {
  const cage = w.spawnItem('cage', 'pine', at);
  const ent = w.game.world.entities;
  w.game.world.services.spatial?.remove(id, w.index(ent.get(id, C.Position)!.x, ent.get(id, C.Position)!.y, Z));
  ent.remove(id, C.Position);
  ent.add(id, C.Creature, { ...ent.get(id, C.Creature)!, cagedIn: cage });
  w.items.setOccupant?.(cage, id);
  return cage;
}
function arrive(w: TestWorld, civ: string): void {
  trade(w).arrive(context(w), civ);
  trade(w).unload(context(w), trade(w).active);
}
function offer(w: TestWorld, give: EntityId[], take: EntityId[]): CommandResult {
  const t = trade(w);
  t.sessionState = { depotId: t.active!.depotId, traderId: 0, merchantId: 0, give: [], take: [], woodOffered: [], woodWarning: false };
  return t.applyCommand({ type: 'TradeOffer', give, take }, context(w));
}
/** Goods of the hall's at the depot, worth a great deal. */
const bars = (w: TestWorld, depot: EntityId): EntityId => {
  const id = w.spawnItem('bar', 'deepsilver', { containerId: depot }, 20);
  w.items.setFlag(id, ItemFlag.AtDepot, true);
  return id;
};

describe('whose a caged creature is that the merchants had', () => {
  it('a goblin, a wolf and a yak of the wild herds bought back are no friends of the hall; a dog is', () => {
    const { w, depot } = hall('wider-bought-back');
    arrive(w, 'mountainhome');
    const beasts = [w.spawnCreature('gloam_archer', w.index(20, 20, Z), 'hostile:gloam'), w.spawnCreature('wolf', w.index(22, 20, Z), 'wild'), w.spawnTame('dog', w.index(24, 20, Z)), w.spawnCreature('yak', w.index(26, 20, Z), 'wild')];
    const cages = beasts.map((id) => { const cage = shut(w, id, { containerId: depot }); w.items.setFlag(cage, ItemFlag.AtDepot, true); return cage; });
    expect(offer(w, cages, []).ok).toBe(true);
    expect(beasts.map((id) => faction(w, id))).toEqual(beasts.map(() => 'trader:mountainhome'));
    expect(offer(w, [bars(w, depot)], cages).ok).toBe(true);
    expect(beasts.map((id) => faction(w, id))).toEqual(['hostile:gloam', 'wild', 'fortress', 'wild']);
  });

  it('one sold with the butcher\'s mark on it goes without it, and comes back without it', () => {
    const { w, depot } = hall('wider-marked-sold');
    arrive(w, 'mountainhome');
    const cow = w.spawnTame('cow', w.index(20, 20, Z));
    expect(w.game.world.applyCommand({ type: 'MarkSlaughter', animalId: cow } as unknown as Command).ok).toBe(true);
    const cage = shut(w, cow, { containerId: depot });
    w.items.setFlag(cage, ItemFlag.AtDepot, true);
    expect(offer(w, [cage], []).ok).toBe(true);
    expect(w.game.world.entities.get(cow, C.Tame)?.slaughter).toBe(false);
  });

  it('left behind by a lost caravan it is its own kind\'s too', () => {
    const { w, depot } = hall('wider-left-behind');
    arrive(w, 'mountainhome');
    const goblin = w.spawnCreature('gloam_archer', w.index(20, 20, Z), 'hostile:gloam');
    const cage = shut(w, goblin, { containerId: depot });
    w.items.setFlag(cage, ItemFlag.AtDepot, true);
    expect(offer(w, [cage], []).ok).toBe(true);
    trade(w).active!.lost = true;
    trade(w).depart(context(w), 'lost');
    expect(faction(w, goblin)).toBe('hostile:gloam');
  });
});

describe('the hall\'s caught bandits', () => {
  it('go home with the Hillfolk, are told of, and are not for sale', () => {
    const { w, depot } = hall('wider-outlaws');
    const loose = shut(w, w.spawnCreature('hillfolk_bandit', w.index(20, 20, Z), 'hostile:hillfolk'), w.index(20, 30, Z));
    const shown = shut(w, w.spawnCreature('hillfolk_bandit', w.index(22, 20, Z), 'hostile:hillfolk'), w.index(22, 30, Z));
    const building = w.build('cage_building', w.index(25, 30, Z), 0, 0, shown);
    const held = w.game.world.entities.get(shown, C.Item)!.occupantId!;
    const b = w.game.world.entities.get(building, C.Building)!;
    w.game.world.entities.add(building, C.Building, { ...b, settings: { ...b.settings, occupantId: held } });
    const before = w.game.world.fortress.reputation['hillfolk'] ?? 0;
    arrive(w, 'hillfolk');
    w.step(1);
    expect((w.game.world.fortress.reputation['hillfolk'] ?? 0) - before).toBe(6);
    expect(w.events('BanditsHandedOver')).toEqual([expect.objectContaining({ civ: 'hillfolk', count: 2 })]);
    // The one in the hall's own cage is led out of it: the cage stands where it was built, empty.
    expect(w.game.world.entities.alive(held)).toBe(false);
    expect(w.game.world.entities.get(shown, C.Item)?.occupantId ?? 0).toBe(0);
    expect(w.game.world.entities.get(building, C.Building)?.settings['occupantId']).toBe(0);
    // The other goes cage and all, and nobody can buy him.
    expect(w.game.world.entities.get(loose, C.Item)?.containerId).toBe(depot);
    expect(trade(w).reader().merchantItems()).not.toContain(loose);
    expect(offer(w, [bars(w, depot)], [loose])).toEqual({ ok: false, reason: 'not_at_depot' });
    expect(roundTrip(w.game).game.hash()).toBe(w.game.hash());
    trade(w).depart(context(w));
    expect(w.game.world.entities.alive(loose)).toBe(false);
  });
});

describe('a caravan the passes kept away', () => {
  it('is told of at temper 4, and one that would not have come is not', () => {
    const w = new TestWorld({ seed: 'wider-passes', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const t = trade(w);
    t.spec = { biome: 'temperate_forest', civEdges: {}, civDistance: {}, traits: [], peril: 0, temper: 4 } as unknown as Inner['spec'];
    const day = (): void => { t.handle({ type: 'DayPassed' }, context(w)); w.step(1); };
    let shutOut = 0;
    for (let k = 0; k < 40; k += 1) {
      for (const entry of Object.values(t.scheduleState)) entry.nextArrivalTick = Infinity;
      t.scheduleState['hillfolk'] = { nextArrivalTick: w.tick, banUntilYear: 0 };
      t.active = null;
      day();
      const came = w.events('CaravanArrived').length;
      const kept = w.events('CaravanTurnedBack').filter((e) => e['reason'] === 'passes').length;
      expect(came + kept).toBe(k + 1);
      shutOut = kept;
    }
    expect(shutOut).toBeGreaterThan(0);
    t.scheduleState['hillfolk'] = { nextArrivalTick: w.tick, banUntilYear: 9 };
    t.active = null;
    day();
    expect(w.events('CaravanTurnedBack')).toHaveLength(shutOut);
  });
});

describe('what a caravan leaves on the ground', () => {
  it('a dead guard\'s arms and an arrow shot are the hall\'s once it is gone', () => {
    const { w } = hall('wider-strays');
    arrive(w, 'mountainhome');
    const [arrow, axe] = [w.spawnItem('arrow', 'oak', w.index(20, 20, Z), 3), w.spawnItem('axe', 'iron', w.index(22, 20, Z))];
    for (const id of [arrow, axe]) w.items.setFlag(id, ItemFlag.Merchant, true);
    trade(w).depart(context(w));
    for (const id of [arrow, axe]) expect(w.game.world.entities.get(id, C.Item)!.flags & ItemFlag.Merchant).toBe(0);
  });
});
