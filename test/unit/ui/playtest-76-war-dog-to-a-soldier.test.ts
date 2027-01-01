/**
 * 08 § Training, play-test 76: `[a]` on the animals panel opens a list of who a beast goes with (T-1951): one choice, where it took a
 * press for each dwarf. A war dog was offered to the farmer, the brewer and two children before the first soldier.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { Command } from '@core/commands';
import type { EntityId } from '@core/types';
import type { KeyPress } from '@platform/input';
import type { CombatReader } from '@systems/combat';
import { ownerOptions } from '@ui/panels/animal-owner';
import { AnimalsPanel } from '@ui/panels/animals';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

describe('a war dog is given to a soldier', () => {
  it('[a] lists the squads first for a war dog, and all in order for another; a choice gives it', () => {
    const w = new TestWorld({ seed: 'pt76-war-dog', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const [farmer, brewer, soldier] = [30, 32, 34].map((x) => w.spawnDwarf({ at: w.index(x, 30, Z) })) as [EntityId, EntityId, EntityId];
    const dog = w.spawnTame('dog', w.index(36, 30, Z), { sex: 0 });
    w.submit({ type: 'CreateSquad', name: 'The Watch' });
    w.step(1);
    const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
    w.submit({ type: 'SetSquadMembers', squadId, members: [soldier] });
    w.step(1);
    const { entities } = w.game.world;
    const ctx: PanelContext = { readers: w.readers, registry: w.game.registry, strings, notice: () => {}, submit: (cmd) => { w.submit(cmd); }, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false };
    const press = (key: string): KeyPress => ({ key, shift: false, ctrl: false, alt: false }) as KeyPress;
    const submit = (cmd: Command | null): void => { expect(w.game.world.applyCommand(cmd!)).toEqual({ ok: true }); };
    const order = (trained: 'none' | 'war'): EntityId[] => {
      entities.add(dog, C.Tame, { ...entities.get(dog, C.Tame)!, trained, assignedTo: 0 });
      return ownerOptions(ctx, dog).map((o) => o.dwarfId);
    };
    expect(order('none')).toEqual([0, farmer, brewer, soldier]);
    expect(order('war')).toEqual([0, soldier, farmer, brewer]);
    expect(ownerOptions(ctx, dog)[1]).toMatchObject({ note: 'soldier' });

    // The list opens on who has it, two presses and Enter give it, and it says who has one already.
    const panel = new AnimalsPanel();
    panel.startOwner(ctx);
    expect(panel.ownerChoice.key(ctx, press('ArrowDown'), submit)).toBe(true);
    expect(panel.ownerChoice.key(ctx, press('ArrowDown'), submit)).toBe(true);
    expect(panel.ownerChoice.key(ctx, press('Enter'), submit)).toBe(true);
    expect(entities.get(dog, C.Tame)?.assignedTo).toBe(farmer);
    expect(panel.ownerChoice.animalId).toBe(0);
    panel.startOwner(ctx);
    expect(panel.ownerChoice.selected).toBe(2);
    panel.startOwner(ctx);
    expect(panel.ownerChoice.animalId).toBe(0);
    const second = w.spawnTame('cat', w.index(37, 30, Z), { sex: 0 });
    expect(ownerOptions(ctx, second).find((o) => o.dwarfId === farmer)?.note).toBe('dog');
  });
});
