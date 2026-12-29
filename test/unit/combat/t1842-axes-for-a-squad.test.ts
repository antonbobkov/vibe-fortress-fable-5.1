/**
 * T-1842 (play-test 61): six dwarves of a squad set to axes kept their maces for six days beside five free axes, since
 * somebody of the hall had Woodcutting on and no axe, and the page said "No free axe". 16 § Equipment, *Tools and
 * soldiers*: as many are kept as there is work for, two at the least, and the page says for whom.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { REEQUIP_CHECK_DAYS } from '@systems/combat/constants';
import { toolNeed } from '@systems/combat/tool-need';
import type { PanelContext } from '@ui/panels/context';
import { armedLines, gearRow } from '@ui/panels/military';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

/** A squad of four with maces, `workers` who have the labor of the tool and no tool, and `free` of the tool in store. */
function hall(seed: string, tool: 'axe' | 'pick', workers: number, free: number) {
  const labor = tool === 'axe' ? 'woodcutting' : 'mining';
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const apply = (cmd: Record<string, unknown>): void => { expect(w.game.world.applyCommand(cmd as never).ok, String(cmd['type'])).toBe(true); };
  const soldiers = [0, 1, 2, 3].map((k) => w.spawnDwarf({ at: w.index(30 + k, 30, Z), name: `Hrolf Stone${k}` }));
  const hands = Array.from({ length: workers }, (_, k) => w.spawnDwarf({ at: w.index(30 + k, 40, Z) }));
  for (const id of [...soldiers, ...hands]) for (const l of ['mining', 'woodcutting']) w.setLabor(id, l, l === labor && hands.includes(id));
  for (let k = 0; k < 4; k += 1) w.spawnItem('mace', 'copper', w.index(30 + k, 31, Z));
  apply({ type: 'CreateSquad', name: 'Cold Bolts' });
  const combat = w.readers.of<CombatReader>('16');
  const squad = () => combat.squads()[0]!;
  const arm = (weaponClass: string): void => apply({ type: 'SetSquadEquipment', squadId: squad().id, equipment: { ...squad().equipment, weaponClass, oneKind: true } });
  arm('mace');
  apply({ type: 'SetSquadMembers', squadId: squad().id, members: soldiers });
  for (let k = 0; k < free; k += 1) w.spawnItem(tool, 'iron', w.index(30 + k, 33, Z));
  const items = w.game.registry.table<{ id: string }>('items');
  const held = (id: EntityId): string => items.byIndex(w.game.world.entities.get(w.game.world.entities.get(id, C.Equipment)?.weapon ?? 0, C.Item)?.type ?? 0)?.id ?? '';
  const armed = (): number => soldiers.filter((id) => held(id) === tool).length;
  const ctx = { readers: w.readers, registry: w.game.registry, strings: new Strings() } as unknown as PanelContext;
  return { w, apply, arm, armed, held, soldiers, hands, squad, ctx, look: () => { w.step((REEQUIP_CHECK_DAYS + 1) * TICKS_PER_DAY); } };
}

describe('T-1842: axes and picks for a squad beside workers who have none', () => {
  it.each([['axe', '2 axes lie in store, kept for 3 woodcutters who have none'], ['pick', '2 picks lie in store, kept for 3 miners who have none']] as const)(
    'five free %ss and three workers without one: the squad takes three, and the page says for whom the others are kept', (tool, said) => {
      const h = hall(`t1842-${tool}`, tool, 3, 5);
      h.arm(tool);
      h.look();
      expect(h.armed()).toBe(3);
      expect(armedLines(h.ctx, h.squad())?.stock).toContain(said);
      expect(gearRow(h.ctx, h.squad(), 'weapon', tool)).toBe(`${tool} (2, all kept for work, current)`);
      const before = h.soldiers.map(h.held);
      h.look();
      expect(h.soldiers.map(h.held), 'nobody swaps').toEqual(before);
    });

  it('as many are kept as there is work for, but no more than lack one', () => {
    const h = hall('t1842-work', 'axe', 6, 0);
    const kept = (work: number): number => toolNeed(h.w.readers, h.w.game.registry, 'tool/axe', work).kept;
    expect([0, 1, 4, 40].map(kept)).toEqual([2, 2, 4, 6]);
    for (const id of h.hands) h.w.setLabor(id, 'woodcutting', false);
    expect(kept(40)).toBe(0);
  });

  it('a hall that digs keeps its picks: with ten tiles to dig and five miners without one, the squad gets none', () => {
    const h = hall('t1842-dig', 'pick', 5, 0);
    h.apply({ type: 'Designate', kind: 'channel', priority: 5, tiles: Array.from({ length: 10 }, (_, k) => h.w.index(50 + k, 50, Z)) });
    h.w.step(200);
    for (let k = 0; k < 5; k += 1) h.w.spawnItem('pick', 'iron', h.w.index(30 + k, 33, Z));
    h.arm('pick');
    expect(h.armed()).toBe(0);
    expect(armedLines(h.ctx, h.squad())?.stock).toContain('5 picks lie in store, kept for 5 miners who have none');
  });

  it('who has a real weapon and was not asked for an axe leaves them all to the workers', () => {
    const h = hall('t1842-any', 'axe', 3, 5);
    h.arm('any');
    h.look();
    expect(h.armed()).toBe(0);
  });
});
