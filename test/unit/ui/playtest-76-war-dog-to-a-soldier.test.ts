/**
 * 08 § Training, play-test 76: `[a]` on the animals panel gives a beast to one dwarf after the other. A war dog was offered
 * to the farmer, the brewer and two children before the first soldier.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { AnimalsPanel } from '@ui/panels/animals';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

describe('a war dog is given to a soldier', () => {
  it('[a] goes through the squads first for a war dog, and through all in order for another', () => {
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
    const order = (trained: 'none' | 'war'): (number | undefined)[] => {
      entities.add(dog, C.Tame, { ...entities.get(dog, C.Tame)!, trained, assignedTo: 0 });
      const panel = new AnimalsPanel();
      return [0, 1, 2, 3].map(() => {
        const cmd = panel.assign(ctx)!;
        expect(w.game.world.applyCommand(cmd)).toEqual({ ok: true });
        return entities.get(dog, C.Tame)?.assignedTo;
      });
    };
    expect(order('none')).toEqual([farmer, brewer, soldier, 0]);
    expect(order('war')).toEqual([soldier, farmer, brewer, 0]);
  });
});
