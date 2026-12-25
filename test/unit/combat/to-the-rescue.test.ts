/** 16 § Squads, to the rescue (T-1660): a squad on hold leaves its quiet posts for a foe who attacks one of the hall close by, and goes back. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { RESCUE_TILES } from '@systems/combat/constants';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

/** Six guards on hold about (40, 40), and `steps` east of it a dwarf with a goblin at him, both whole again at every tick. */
function scene(seed: string, steps: number) {
  const w = new TestWorld({ seed: `rescue-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const combat = w.game.world.services.combat!;
  const post = w.index(40, 40, Z);
  const guards = Array.from({ length: 6 }, (_, k) => w.spawnDwarf({ at: w.index(38 + k, 41, Z), skills: { axe: 10, dodge: 10 } }));
  for (const id of guards) equip(w, id, w.movement.tileOf(id), { weapon: ['axe', 'iron'], body: ['mail_shirt', 'iron'], head: ['helm', 'iron'] });
  const squadId = makeSquad(w, 'Guard', guards, false, post);
  w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
  w.step(60);
  const at = w.index(40 + steps, 40, Z);
  const victim = w.spawnDwarf({ at });
  const there = w.index(41 + steps, 40, Z);
  const foe = w.spawnCreature('gloam_warrior', there, 'hostile:gloam');
  ent.add(foe, C.Hostile, { partyId: 0 } as never);
  const whole = new Map<EntityId, unknown>([victim, foe].map((id) => [id, structuredClone(ent.get(id, C.Body)!)]));
  const step = (n: number): void => {
    for (let k = 0; k < n; k += 1) {
      for (const [id, body] of whole) if (ent.alive(id)) ent.add(id, C.Body, structuredClone(body) as never);
      if (ent.alive(foe)) { w.movement.teleport(victim, at); w.movement.teleport(foe, there); combat.setTarget(foe, victim); }
      w.step(1);
    }
  };
  const near = (tile: TileIndex, id: EntityId, r: number): boolean => {
    const t = w.movement.tileOf(id);
    return Math.max(Math.abs(w.map.xOf(t) - w.map.xOf(tile)), Math.abs(w.map.yOf(t) - w.map.yOf(tile))) <= r;
  };
  return { w, ent, guards, foe, victim, there, post, step, near, whole, combat: w.readers.of<CombatReader>('16') };
}

describe('a squad on hold', () => {
  it('goes to a foe who attacks one of the hall close by, and back to its posts when he is down', () => {
    const s = scene('near', RESCUE_TILES - 2);
    s.step(150);
    expect(s.guards.filter((id) => s.near(s.there, id, 1)).length).toBeGreaterThan(3);
    s.whole.delete(s.foe);
    s.ent.destroy(s.foe);
    s.step(250);
    expect(s.guards.every((id) => s.near(s.post, id, 2))).toBe(true);
  }, 60_000);

  it('keeps its posts for one farther off', () => {
    const s = scene('far', RESCUE_TILES + 4);
    s.step(150);
    expect(s.guards.every((id) => s.near(s.post, id, 2))).toBe(true);
  }, 60_000);

  it('keeps its posts while a foe stands at one of them', () => {
    const s = scene('both', RESCUE_TILES - 2);
    const other = s.w.spawnCreature('gloam_warrior', s.w.index(39, 39, Z), 'hostile:gloam');
    const body = structuredClone(s.ent.get(other, C.Body)!);
    for (let k = 0; k < 100; k += 1) {
      s.ent.add(other, C.Body, structuredClone(body));
      s.w.movement.teleport(other, s.w.index(39, 39, Z));
      s.step(1);
    }
    expect(s.guards.every((id) => s.near(s.post, id, 5))).toBe(true);
  }, 60_000);
});
