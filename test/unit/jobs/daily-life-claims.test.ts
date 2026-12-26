import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId } from '@core/types';
import { HEALTH_CADENCE } from '@systems/health/constants';
import { killCreature } from '@systems/health/tick';
import type { ItemsReader } from '@systems/items';
import type { JobsSystem } from '@systems/jobs';
import { RESERVE_KEEP_TICKS } from '@systems/jobs/constants';
import type { TradeSystem } from '@systems/trade';
import { TestWorld } from '../../scenarios/test-world';

/** The review of daily life (2026-12-26): what a dwarf had claimed is let go when he is no longer there to want it. */
const kill = (w: TestWorld, id: EntityId): void => {
  const world = w.game.world as unknown as { tickContext(s: unknown): TickContext };
  killCreature(world.tickContext(w.game.world.scheduler.byId('17')), id, 'killed', 0);
};
const boardOf = (w: TestWorld): JobsSystem['board'] => (w.game.world.scheduler.byId('11') as JobsSystem).board;

describe('a claim outlives nobody', () => {
  it('what the only smith was to fetch is the hall\'s again half a day after his death', () => {
    const w = new TestWorld({ seed: 'claims', world: 'flat-test', embark: 'none' });
    const smelter = w.build('smelter', w.index(15, 15, 32));
    const smith = w.spawnDwarf({ at: w.index(18, 18, 32), ageYears: 60, skills: { smelting: 8 } });
    const iron = w.spawnItem('bar', 'iron', w.index(34, 20, 32));
    const flux = w.spawnItem('raw_stone', 'limestone', w.index(34, 17, 32));
    const coal = w.spawnItem('charcoal_bar', 'charcoal', w.index(34, 18, 32), 2);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: smelter, order: { recipeId: 'alloy_steel', mode: 'once', remaining: 1, priority: 5 } })).toEqual({ ok: true });
    const kept = (): EntityId[] => [iron, flux, coal].filter((id) => (w.game.world.entities.get(id, C.Item)?.reservedBy ?? 0) !== 0);
    w.until(() => kept().length === 3, 200);
    kill(w, smith);
    w.step(2);
    // Another may take it up at once.
    expect(kept().length).toBe(3);
    w.step(RESERVE_KEEP_TICKS);
    expect(kept()).toEqual([]);
    expect(w.readers.of<ItemsReader>('13').countAvailable({ type: w.game.registry.table('items').index('raw_stone') })).toBe(1);
    expect([...boardOf(w).jobs.values()].some((job) => job.target.ref === smelter)).toBe(true);
  });

  it('a war dog whose master dies, or whose squad is disbanded, may be given another master', () => {
    const w = new TestWorld({ seed: 'claims-dog', world: 'flat-test', embark: 'none' });
    const command = w.game.world.applyCommand.bind(w.game.world);
    const [master, other] = [w.spawnDwarf({ at: w.index(18, 18, 32) }), w.spawnDwarf({ at: w.index(20, 18, 32) })];
    const [dog, hound] = [w.spawnTame('dog', w.index(19, 19, 32)), w.spawnTame('dog', w.index(20, 20, 32))];
    expect(command({ type: 'CreateSquad', name: 'Gate Guard' }).ok).toBe(true);
    const squad = w.game.world.entities.with(C.Squad)[0]!;
    expect(command({ type: 'AssignAnimal', animalId: dog, dwarfId: master }).ok).toBe(true);
    expect(command({ type: 'AssignAnimal', animalId: hound, squadId: squad }).ok).toBe(true);
    const goesWith = (id: EntityId): EntityId => w.game.world.entities.get(id, C.Tame)!.assignedTo;
    kill(w, master);
    expect(command({ type: 'DisbandSquad', squadId: squad }).ok).toBe(true);
    w.step(3);
    expect(goesWith(dog)).toBe(0);
    w.step(TICKS_PER_DAY);
    expect(goesWith(hound)).toBe(0);
    expect(command({ type: 'AssignAnimal', animalId: dog, dwarfId: other }).ok).toBe(true);
  });

  it('a wound is diagnosed by another when the Chief Medic is the one who is hurt, or dies', () => {
    const w = new TestWorld({ seed: 'claims-medic', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const [chief, medic, third] = [0, 1, 2].map((k) => w.spawnDwarf({ at: w.index(18 + 2 * k, 18, 32), skills: { medicine: 8 } })) as [EntityId, EntityId, EntityId];
    for (const id of [chief, medic, third]) w.setLabor(id, 'medicine', id !== third);
    const command = w.game.world.applyCommand.bind(w.game.world);
    expect(command({ type: 'AssignTitle', dwarfId: chief, title: 'chief_medic' }).ok).toBe(true);
    const hurt = (id: EntityId): void => { w.game.world.emit({ type: 'DamageDealt', defenderId: id, attackerId: 0, part: 'left_leg', damageType: 'blunt', amount: 13 }); w.step(3); };
    const kept = (id: EntityId): unknown => boardOf(w).byKey(`diagnose:${id}`)?.data['assignedWorker'];
    hurt(chief);
    expect(boardOf(w).byKey(`diagnose:${chief}`)).toBeDefined();
    expect(kept(chief)).toBeUndefined();
    w.until(() => w.game.world.entities.get(chief, C.Body)!.diagnosed, TICKS_PER_DAY);
    // Well again, he is asked for the next one, and dies behind a wall before he comes.
    const next = w.spawnDwarf({ at: w.index(60, 60, 32), skills: { medicine: 8 } });
    w.setLabor(next, 'medicine', true);
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) if (dx !== 0 || dy !== 0) w.carve(w.index(60 + dx, 60 + dy, 32), TileKind.Wall);
    expect(command({ type: 'AssignTitle', dwarfId: next, title: 'chief_medic' }).ok).toBe(true);
    w.setLabor(medic, 'medicine', false);
    hurt(third);
    expect(kept(third)).toBe(next);
    kill(w, next);
    w.step(HEALTH_CADENCE);
    expect(boardOf(w).byKey(`diagnose:${third}`)).toBeDefined();
    expect(kept(third)).toBeUndefined();
  });

  it('a trade goes on with another dwarf when the one who trades dies', () => {
    const w = new TestWorld({ seed: 'claims-trade', world: 'flat-test', embark: 'none', startTick: 31 * TICKS_PER_DAY });
    const depot = w.build('trade_depot', w.index(45, 8, 32), 'granite');
    w.until(() => w.events('CaravanAtDepot').length > 0, 20 * TICKS_PER_DAY);
    const two = [w.spawnDwarf({ at: w.index(47, 12, 32) }), w.spawnDwarf({ at: w.index(48, 12, 32) })];
    w.step(1);
    const trade = w.game.world.scheduler.byId('20') as TradeSystem;
    expect(w.game.world.applyCommand({ type: 'TradeOpen', depotId: depot }).ok).toBe(true);
    w.until(() => trade.reader().sessionOpen(), 600);
    const first = trade.reader().session()!.traderId;
    kill(w, first);
    w.step(2);
    w.until(() => trade.reader().sessionOpen(), 600);
    expect(trade.reader().session()!.traderId).toBe(two.find((id) => id !== first));
  });
});
