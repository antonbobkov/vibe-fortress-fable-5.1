/**
 * T-1759: a hall may sell a beast it has bred. Marked for sale, it waits for the merchants; a dwarf with animal care
 * shuts it in a cage at their depot; they buy it, or it comes out again when they leave.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { TradeReader, TradeSystem } from '@systems/trade';
import { AnimalsPanel, tameDetail } from '@ui/panels/animals';
import type { AnimalsReader } from '@systems/animals';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

/** A hall with a depot, a handler, two dogs of its own and one cage. */
function hall(seed: string, cages = 1): { w: TestWorld; dogs: number[]; depot: number; trade: () => TradeReader; caravan: (state: string | null) => void; ctx: PanelContext; said: string[] } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const depot = w.build('trade_depot', w.index(40, 40, Z), 'oak');
  w.spawnDwarf({ at: w.index(36, 36, Z), skills: { animal_care: 5 }, name: 'Urist' });
  for (let k = 0; k < cages; k += 1) w.spawnItem('cage', 'pine', w.index(34 + k, 40, Z));
  const dogs = [30, 31].map((x) => w.spawnTame('dog', w.index(x, 36, Z), { sex: 0 }));
  const trade = (): TradeReader => w.readers.of<TradeReader>('20');
  const system = w.game.world.scheduler.byId('20') as unknown as { active: unknown };
  const caravan = (state: string | null): void => {
    system.active = state === null ? null : { partyId: 0, civ: 'wildwood', state, depotId: depot, edgeTile: 0, arrivedTick: w.tick, stateSince: w.tick, goods: [], merchants: [], guards: [], animals: [], dead: [], boughtValue: 0, soldValue: 0 };
  };
  const said: string[] = [];
  const ctx: PanelContext = { readers: w.readers, registry: w.game.registry, strings, notice: (text) => { said.push(text); }, submit: (cmd) => { w.submit(cmd); }, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
  return { w, dogs, depot, trade, caravan, ctx, said };
}
const cageOf = (w: TestWorld, id: number): number => w.game.world.entities.get(id, C.Creature)?.cagedIn ?? 0;

describe('T-1759 an animal of the hall is sold', () => {
  it('[d] marks the row; nobody cages it before merchants come, and then it is led to the depot', () => {
    const { w, dogs, depot, caravan, ctx, said } = hall('t1759-led');
    w.step(1);
    const panel = new AnimalsPanel();
    panel.sell(ctx);
    w.step(1);
    expect(said.at(-1)).toBe('2 dogs for sale: to the depot in cages when merchants come. 1 cage short: [o] orders more.');
    const animals = w.readers.of<AnimalsReader>('08');
    expect(tameDetail(ctx, animals, [dogs[0] as number])).toContain('for sale: goes when merchants come');
    w.step(800);
    expect(dogs.map((id) => cageOf(w, id))).toEqual([0, 0]);
    // The caravan stands at the depot for the test: 20's own clock is held off.
    const system = w.game.world.scheduler.byId('20') as TradeSystem;
    system.tick = () => {};
    caravan('atDepot');
    w.step(1500);
    const caged = dogs.filter((id) => cageOf(w, id) !== 0);
    expect(caged).toHaveLength(1);
    const crate = w.game.world.entities.get(cageOf(w, caged[0] as number), C.Item);
    expect(crate?.containerId).toBe(depot);
    expect((crate?.flags ?? 0) & ItemFlag.AtDepot).not.toBe(0);
    expect(tameDetail(ctx, animals, [caged[0] as number])).toContain('for sale: at the depot');
    expect(tameDetail(ctx, animals, [dogs.find((id) => id !== caged[0]) as number])).toContain('for sale: needs a cage, [o] orders one');
    // They leave without it: it comes out, and stays for sale.
    caravan(null);
    w.step(TICKS_PER_DAY / 2);
    expect(cageOf(w, caged[0] as number)).toBe(0);
    expect(w.game.world.entities.get(caged[0] as number, C.Tame)?.forSale).toBe(true);
  });

  it("somebody's own dog is not sold, and one given to a dwarf is for sale no more", () => {
    const { w, dogs } = hall('t1759-own');
    const [dog, pet] = dogs as [number, number];
    const urist = w.game.world.entities.with(C.Brain)[0] as number;
    const ent = w.game.world.entities;
    ent.add(pet, C.Tame, { ...ent.get(pet, C.Tame)!, petOf: urist });
    const apply = (cmd: Record<string, unknown>): { ok: boolean; reason?: string } => w.game.world.applyCommand(cmd as never);
    expect(apply({ type: 'SellAnimal', animalId: pet, on: true })).toEqual({ ok: false, reason: 'assigned' });
    expect(apply({ type: 'SellAnimal', animalId: dog, on: true }).ok).toBe(true);
    expect(apply({ type: 'AssignAnimal', animalId: dog, dwarfId: urist }).ok).toBe(true);
    expect(ent.get(dog, C.Tame)).not.toHaveProperty('forSale');
  });

  it('a trained one is worth more to them, and a young one less', () => {
    const { w, dogs, trade } = hall('t1759-price');
    const dog = dogs[0] as number;
    const ent = w.game.world.entities;
    const cage = ent.with(C.Item).find((id) => ent.get(id, C.Item)?.type === w.game.registry.table('items').index('cage')) as number;
    w.items.setOccupant?.(cage, dog);
    const worth = (tame: Record<string, unknown>): number => { ent.add(dog, C.Tame, { ...ent.get(dog, C.Tame)!, ...tame } as never); return trade().valuation('wildwood', cage); };
    const plain = worth({ trained: 'none' });
    // 30 for a dog, at the Wildwood's 150 for a beast in a cage.
    expect(worth({ trained: 'war' }) - plain).toBeCloseTo(30 * 0.5 * 1.5);
    expect(plain - worth({ trained: 'none', juvenileUntil: w.tick + 1000 })).toBeCloseTo(30 * 0.5 * 1.5);
  });
});
