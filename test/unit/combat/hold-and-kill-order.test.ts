/** 16 § Squads, a kill order on `hold` (T-1679): nobody leaves his post for it; whoever comes within reach is struck, and `pursue` sends the squad. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

/** Three guards on hold about (40, 40), a deer `steps` east of the post, kept there, and an order to kill it. */
function scene(seed: string, steps: number, mode: 'active' | 'off' = 'active') {
  const w = new TestWorld({ seed: `hold-kill-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const post = w.index(40, 40, Z);
  const guards = Array.from({ length: 3 }, (_, k) => w.spawnDwarf({ at: w.index(39 + k, 41, Z), skills: { axe: 10 } }));
  for (const id of guards) equip(w, id, w.movement.tileOf(id), { weapon: ['axe', 'iron'] });
  const squadId = makeSquad(w, 'Guard', guards, false, post);
  const apply = (cmd: Record<string, unknown>): void => { expect(w.game.world.applyCommand(cmd as never)).toMatchObject({ ok: true }); };
  apply({ type: 'SetSquadStance', squadId, stance: 'hold' });
  apply({ type: 'SetSquadMode', squadId, mode });
  w.step(60);
  const at = w.index(40 + steps, 40, Z);
  const deer = w.spawnCreature('deer', at, 'wild');
  const step = (n: number): void => { for (let k = 0; k < n; k += 1) { if (w.game.world.entities.alive(deer)) w.movement.teleport(deer, at); w.step(1); } };
  apply({ type: 'SquadOrder', squadId, order: { kind: 'kill', targetId: deer } });
  const off = (id: EntityId): number => Math.max(Math.abs(w.map.xOf(w.movement.tileOf(id)) - 40), Math.abs(w.map.yOf(w.movement.tileOf(id)) - 40));
  const combat = w.readers.of<CombatReader>('16');
  return { w, guards, deer, squadId, step, off, apply, combat, orders: () => combat.squads()[0]!.orders };
}

describe('a kill order to a squad on hold', () => {
  it.each([['out of sight', 30], ['in sight', 8]])('leaves it at its posts with the creature %s, until it may pursue', (_, steps) => {
    const s = scene(`far-${steps}`, steps);
    s.step(300);
    expect(s.guards.map(s.off).every((d) => d <= 2)).toBe(true);
    expect(s.orders()).toHaveLength(1);
    s.apply({ type: 'SetSquadStance', squadId: s.squadId, stance: 'pursue' });
    s.w.step(150);
    expect(!s.w.game.world.entities.alive(s.deer) || Math.max(...s.guards.map(s.off)) > 5).toBe(true);
  }, 60_000);

  it('strikes a creature that comes within reach of a post', () => {
    const s = scene('near', 1);
    s.step(300);
    expect(s.w.game.world.entities.alive(s.deer)).toBe(false);
    expect(s.orders()).toHaveLength(0);
  }, 60_000);

  it('on its way to a kill, goes back to its posts when it is put on hold', () => {
    const s = scene('back', 30);
    s.apply({ type: 'SetSquadStance', squadId: s.squadId, stance: 'pursue' });
    s.step(60);
    expect(Math.max(...s.guards.map(s.off))).toBeGreaterThan(5);
    s.apply({ type: 'SetSquadStance', squadId: s.squadId, stance: 'hold' });
    s.step(300);
    expect(s.guards.map(s.off).every((d) => d <= 2)).toBe(true);
  }, 60_000);

  it('does not call a squad that is off from its work, until it may pursue', () => {
    const s = scene('off', 30, 'off');
    const onDuty = (): boolean[] => s.guards.map((id) => s.w.game.world.entities.get(id, C.Soldier)!.onDuty);
    s.step(5);
    expect(onDuty()).toEqual([false, false, false]);
    s.apply({ type: 'SetSquadStance', squadId: s.squadId, stance: 'pursue' });
    s.step(5);
    expect(onDuty()).toEqual([true, true, true]);
  }, 60_000);
});
