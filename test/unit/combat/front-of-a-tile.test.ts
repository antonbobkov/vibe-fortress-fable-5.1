/** 16 § Attack cooldown, The front of a tile (T-1630): four of one side strike from one tile, the rest wait; Look says so. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import { STRIKERS_PER_TILE } from '@systems/combat/constants';
import { tileContents } from '@ui/panels/look';
import { fightersBeyondFront } from '@ui/panels/look-front';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

/** `n` goblins on one tile beside a dwarf who is whole again at every tick; who struck him in `ticks`. */
function horde(n: number, ticks: number) {
  const w = new TestWorld({ seed: `front-${n}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  const [at, there] = [w.index(40, 40, Z), w.index(41, 40, Z)];
  const dwarf = w.spawnDwarf({ at });
  const foes = Array.from({ length: n }, () => w.spawnCreature('gloam_warrior', there, 'hostile:gloam'));
  const whole = new Map([dwarf, ...foes].map((id) => [id, structuredClone(ent.get(id, C.Body)!)]));
  const struck = new Set<EntityId>();
  const step = (k: number): void => {
    for (let i = 0; i < k; i += 1) {
      for (const [id, body] of whole) if (ent.alive(id)) ent.add(id, C.Body, structuredClone(body));
      w.movement.teleport(dwarf, at);
      for (const id of foes) if (ent.alive(id)) { w.movement.teleport(id, there); w.game.world.services.combat!.setTarget(id, dwarf); }
      w.step(1);
      for (const e of w.events('AttackResolved')) if (e['defenderId'] === dwarf) struck.add(e['attackerId'] as EntityId);
    }
  };
  step(ticks);
  return { w, ent, foes, whole, struck, step, there };
}

describe('the front of a tile', () => {
  it('is four of one side, and the next steps up when one falls', () => {
    const s = horde(9, 150);
    expect([...s.struck].sort((a, b) => a - b)).toEqual(s.foes.slice(0, STRIKERS_PER_TILE));
    const down = s.foes[0]!;
    s.whole.set(down, { ...s.whole.get(down)!, conscious: false });
    s.step(150);
    expect([...s.struck].sort((a, b) => a - b)).toEqual(s.foes.slice(0, STRIKERS_PER_TILE + 1));
  }, 60_000);

  it('is all of them when no more than four stand there', () => {
    const s = horde(STRIKERS_PER_TILE, 150);
    expect(s.struck.size).toBe(STRIKERS_PER_TILE);
  }, 60_000);

  it('binds the hall as well', () => {
    const w = new TestWorld({ seed: 'front-hall', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ent = w.game.world.entities;
    const post = w.index(40, 40, Z);
    const guards = Array.from({ length: 6 }, () => w.spawnDwarf({ at: post, skills: { axe: 10 } }));
    for (const id of guards) equip(w, id, post, { weapon: ['axe', 'iron'], body: ['mail_shirt', 'iron'] });
    makeSquad(w, 'Guard', guards, false, post);
    const foe = w.spawnCreature('gloam_warrior', w.index(41, 40, Z), 'hostile:gloam');
    const whole = structuredClone(ent.get(foe, C.Body)!);
    const struck = new Set<EntityId>();
    for (let k = 0; k < 150; k += 1) {
      ent.add(foe, C.Body, structuredClone(whole));
      w.movement.teleport(foe, w.index(41, 40, Z));
      for (const id of guards) { w.movement.teleport(id, post); w.game.world.services.combat!.setTarget(id, foe); }
      w.step(1);
      for (const e of w.events('AttackResolved')) if (e['defenderId'] === foe) struck.add(e['attackerId'] as EntityId);
    }
    expect([...struck].sort((a, b) => a - b)).toEqual(guards.slice(0, STRIKERS_PER_TILE));
  }, 60_000);

  it('is told in Look, and not for four', () => {
    const s = horde(9, 1);
    const strings = new Strings(s.w.game.registry);
    expect(tileContents(s.w.readers, s.w.game.registry, strings, s.there)).toContain('8 more here, 4 can strike');
    expect(fightersBeyondFront(s.w.readers, s.foes)).toBe(9);
    expect(fightersBeyondFront(s.w.readers, s.foes.slice(0, STRIKERS_PER_TILE))).toBe(0);
  }, 60_000);
});
