/**
 * Play-test 75: what lies in the sealed vault of the `sunken_halls` is nobody's until a dwarf takes it up
 * (03 § Local map generation, stage 10; 13 § Value). A new squad's look at kit handed a founder the
 * deepsilver helm, breastplate and axe out of the shut chamber on Day 1, from fifty tiles away; Stocks
 * and the wealth counted them, and Jobs told of three things where nobody can go.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import type { ItemsReader } from '@systems/items';
import { StocksPanel } from '@ui/panels/stocks';
import { strings } from '../ui/ui-fixture';
import { TestWorld } from '../../scenarios/test-world';

describe('play-test 75: the treasure of an old hall', () => {
  const w = new TestWorld({ seed: 'pt75-halls', world: 'local', spec: { ...FLAT_TEST_SPEC, seed: 'pt75-halls', biome: 'temperate_hills', traits: ['sunken_halls'], relief: 1 }, embark: 'default' });
  const ent = w.game.world.entities;
  const goods = w.readers.of<ItemsReader>('13');
  const deepsilver = w.game.registry.table('materials').index('deepsilver');
  const treasure = ent.with(C.Item).filter((id) => ent.get(id, C.Item)!.material === deepsilver);

  it('lies in the shut vault, seen by nobody and in no count', () => {
    expect(treasure).toHaveLength(3);
    for (const id of treasure) {
      expect(ent.get(id, C.Item)!.flags & ItemFlag.Foreign).toBe(ItemFlag.Foreign);
      expect(w.map.flagsAt(goods.tileOf(id)) & TileFlag.Discovered).toBe(0);
    }
    for (const type of ['helm', 'breastplate']) expect(goods.stock(type).total).toBe(0);
  });

  it('is not in the list of Stocks, which would give the vault away on the first day', () => {
    const ctx = { readers: w.readers, registry: w.game.registry, strings, submit: () => {}, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
    const listed = [...new StocksPanel().totals(ctx).itemIds.values()].flat();
    expect(listed.length).toBeGreaterThan(20);
    for (const id of treasure) expect(listed).not.toContain(id);
  });

  it('no squad has it, nothing tells of it, and the first dwarf to take a piece up has it for the hall', () => {
    const members = ent.with(C.Worker).slice(0, 3);
    const cmd = (c: Record<string, unknown>): void => { expect(w.game.world.applyCommand(c as never)).toMatchObject({ ok: true }); };
    cmd({ type: 'CreateSquad', name: 'The Hearthguard' });
    cmd({ type: 'SetSquadMembers', squadId: w.readers.of<CombatReader>('16').squads()[0]!.id, members });
    w.step(3 * TICKS_PER_HOUR);
    for (const id of treasure) expect(ent.get(id, C.Item)).toMatchObject({ carriedBy: 0, ownerId: 0 });
    expect(goods.beyondReachCount()).toBe(0);
    const before = goods.wealth();
    w.items.attachToCarrier(treasure[1] as EntityId, members[0]!);
    expect(ent.get(treasure[1]!, C.Item)!.flags & ItemFlag.Foreign).toBe(0);
    expect(goods.wealth()).toBeGreaterThan(before);
  });
});
