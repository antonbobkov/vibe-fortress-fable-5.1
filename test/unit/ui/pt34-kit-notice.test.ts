/**
 * Play-test 34: taking a dwarf out of a squad says where the squad's gear goes (16 § Equipment, T-1515):
 * put down at once in peace; with the leaver until it is out of danger under an alert. Nothing had said either.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { CombatReader } from '@systems/combat';
import type { ItemsSystem } from '@systems/items';
import type { PanelContext } from '@ui/panels/context';
import { MilitaryPanel } from '@ui/panels/military';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;

function squadOfOne(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const id = w.spawnDwarf({ at: w.index(30, 30, Z), name: 'Orm Pinedelve' });
  const sword = w.spawnItem('short_sword', 'iron', w.index(31, 30, Z));
  w.game.world.applyCommand({ type: 'CreateSquad', name: 'The Hearthguard' });
  const squadId = w.readers.of<CombatReader>('16').squads()[0]!.id;
  w.game.world.applyCommand({ type: 'SetSquadMembers', squadId, members: [id] });
  const held = (): number => w.game.world.entities.get(id, C.Equipment)?.weapon ?? 0;
  expect(held()).toBe(sword);
  const said: string[] = [];
  const ctx: PanelContext = {
    readers: w.readers, registry: w.game.registry, strings,
    submit: (cmd) => w.submit(cmd), focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
    notice: (text) => { said.push(text); },
  };
  const panel = new MilitaryPanel();
  const remove = (): void => {
    panel.openChoice(ctx, 'remove');
    for (const cmd of panel.commitChoice(ctx, 0)) w.game.world.applyCommand(cmd);
  };
  return { w, dwarf: id, held, sword, said, remove };
}

describe('play-test 34: a removal says where the kit goes', () => {
  it('in peace the gear lies where the leaver stood', () => {
    const f = squadOfOne('pt34-kit-peace');
    f.remove();
    expect(f.said).toEqual(['Orm P. out of The Hearthguard: the gear lies where they stood, free for the next soldier.']);
    expect(f.held()).toBe(0);
  });

  it('a borne artifact stays with the leaver, and the line says so', () => {
    const f = squadOfOne('pt34-kit-borne');
    const { core } = f.w.game.world.scheduler.byId('13') as ItemsSystem;
    const design = { type: 'short_sword', material: 'bronze', traits: ['old_edge'], name: 'Stormfell' };
    const itemId = core.layArtifact(design, 1, f.w.index(32, 30, Z), { road: 'vault', how: 'vault' });
    expect(f.w.game.world.applyCommand({ type: 'SetBearer', itemId, dwarfId: f.dwarf }).ok).toBe(true);
    f.remove();
    expect(f.said).toEqual(['Orm P. out of The Hearthguard: the gear lies where they stood, free for the next soldier. An artifact stays with its bearer.']);
    expect(f.held()).toBe(itemId);
  });

  it('under an alert the leaver keeps it, and the line says until when', () => {
    const f = squadOfOne('pt34-kit-alert');
    f.w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' });
    f.remove();
    expect(f.said).toEqual(['The gear of The Hearthguard stays with Orm P. until they are out of danger: behind locked doors, or with the alert at Calm.']);
    expect(f.held()).toBe(f.sword);
  });
});
