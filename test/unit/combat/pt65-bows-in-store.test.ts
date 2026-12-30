/**
 * Play-test 65: a squad of a young hall, set to any weapon, had two of four unarmed, and the page said "No free weapon:
 * order one" while the hall's two new bows lay in store. 16 § Equipment: only a ranged squad takes a launcher. The page
 * says so, and the key.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { CombatReader } from '@systems/combat';
import type { PanelContext } from '@ui/panels/context';
import { armedLines } from '@ui/panels/military';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

describe('play-test 65: bows in store beside a squad with bare hands', () => {
  it.each([[0, 'No free weapon: order one'], [1, 'only 1 ranged weapon. [j] arms the squad'], [2, 'only 2 ranged weapons. [j] arms the squad']] as const)('%i bows free: %s', (bows, said) => {
    const w = new TestWorld({ seed: `pt65-bows-${bows}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const apply = (cmd: Record<string, unknown>): void => { expect(w.game.world.applyCommand(cmd as never).ok, String(cmd['type'])).toBe(true); };
    const members = [0, 1].map((k) => w.spawnDwarf({ at: w.index(30 + k, 30, Z), name: `Norna Stone${k}` }));
    for (const id of members) for (const labor of ['mining', 'woodcutting']) w.setLabor(id, labor, false);
    for (let k = 0; k < bows; k += 1) w.spawnItem('bow', 'pine', w.index(30 + k, 32, Z));
    apply({ type: 'CreateSquad', name: 'Cold Bolts' });
    const squad = () => w.readers.of<CombatReader>('16').squads()[0]!;
    apply({ type: 'SetSquadMembers', squadId: squad().id, members });
    const ctx = { readers: w.readers, registry: w.game.registry, strings: new Strings() } as unknown as PanelContext;
    expect(armedLines(ctx, squad())?.text).toContain('Armed 0 of 2');
    expect(armedLines(ctx, squad())?.stock).toContain(said);
    // The key does what the line says.
    apply({ type: 'SetSquadEquipment', squadId: squad().id, equipment: { ...squad().equipment, ranged: true } });
    expect(members.filter((id) => (w.game.world.entities.get(id, C.Equipment)?.weapon ?? 0) !== 0)).toHaveLength(bows);
  });
});
