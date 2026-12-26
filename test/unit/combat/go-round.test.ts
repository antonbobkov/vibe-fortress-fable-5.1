/** 16 § Attack cooldown, The front of a tile (T-1678): whoever stands behind it goes round to a free side of his foe, and nowhere at a held gate. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { CombatReader } from '@systems/combat';
import { STRIKERS_PER_TILE } from '@systems/combat/constants';
import { TestWorld } from '../../scenarios/test-world';
import { equip, makeSquad } from '../../scenarios/wild-squad-arena';

/** Dwarves on `posts` who neither fall nor move, `n` goblins on (47, 40) who each hold the middle one, and what became of them in `ticks`. */
function scene(name: string, posts: readonly (readonly [number, number])[], n: number, ticks: number, doorway: boolean) {
  const w = new TestWorld({ seed: `round-${name}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  if (doorway) for (let x = 30; x <= 64; x += 1) if (x !== 47) { w.carve(w.index(x, 40, Z), TileKind.Wall); w.setBuildingBlock(w.index(x, 40, Z), true); }
  const tiles = posts.map(([x, y]) => w.index(x, y, Z));
  const dwarves = tiles.map((at) => w.spawnDwarf({ at }));
  const foes = Array.from({ length: n }, () => w.spawnCreature('gloam_warrior', w.index(47, 40, Z), 'hostile:gloam'));
  const whole = new Map([...dwarves, ...foes].map((id) => [id, structuredClone(ent.get(id, C.Body)!)]));
  const struck = new Set<EntityId>();
  for (let k = 0; k < ticks; k += 1) {
    for (const [id, body] of whole) ent.add(id, C.Body, structuredClone(body));
    dwarves.forEach((id, i) => { w.movement.stopWalking(id); w.movement.teleport(id, tiles[i]!); });
    for (const id of foes) w.game.world.services.combat!.setTarget(id, dwarves[Math.floor(dwarves.length / 2)]!);
    w.step(1);
    for (const e of w.events('AttackResolved')) if (foes.includes(e['attackerId'] as EntityId)) struck.add(e['attackerId'] as EntityId);
  }
  const on = new Map<TileIndex, number>();
  for (const id of foes) { const t = w.movement.tileOf(id); on.set(t, (on.get(t) ?? 0) + 1); }
  return { struck: struck.size, most: Math.max(...on.values()), on };
}

describe('whoever stands behind the front of a tile', () => {
  it('goes round in the open: twelve strike from three tiles', () => {
    const s = scene('open', [[47, 41]], 12, 150, false);
    expect(s.most).toBe(STRIKERS_PER_TILE);
    expect(s.struck).toBe(12);
  }, 60_000);

  it('has no way past those who hold a gate, and waits', () => {
    const s = scene('gate', [[46, 41], [47, 41], [48, 41]], 12, 150, true);
    expect(s.struck).toBe(STRIKERS_PER_TILE);
    expect(s.most).toBe(12);
  }, 60_000);

  it('does not squeeze between a wall and a dwarf who stands right behind a gate alone', () => {
    const s = scene('gap', [[47, 41]], 12, 150, true);
    expect(s.struck).toBe(STRIKERS_PER_TILE);
    expect(s.most).toBe(12);
  }, 60_000);

  it('does not walk through a line of dwarves with gaps of a tile, and strikes from its near side', () => {
    const s = scene('line', Array.from({ length: 15 }, (_, k) => [33 + 2 * k, 41] as const), 20, 150, false);
    expect(s.struck).toBe(3 * STRIKERS_PER_TILE);
  }, 60_000);

  it.each([['pursue'], ['hold']] as const)('is a soldier as well, on %s', (stance) => {
    const w = new TestWorld({ seed: `round-${stance}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ent = w.game.world.entities;
    const post = w.index(40, 40, Z);
    const at = w.index(41, 40, Z);
    const guards = Array.from({ length: 6 }, () => w.spawnDwarf({ at: post, skills: { axe: 10 } }));
    for (const id of guards) equip(w, id, post, { weapon: ['axe', 'iron'], body: ['mail_shirt', 'iron'] });
    const squadId = makeSquad(w, 'Guard', guards, false, post);
    if (stance === 'hold') w.game.world.applyCommand({ type: 'SetSquadStance', squadId, stance });
    const foe = w.spawnCreature('gloam_warrior', at, 'hostile:gloam');
    const whole = structuredClone(ent.get(foe, C.Body)!);
    for (let k = 0; k < 60; k += 1) {
      ent.add(foe, C.Body, structuredClone(whole));
      w.movement.teleport(foe, at);
      for (const id of guards) w.game.world.services.combat!.setTarget(id, foe);
      w.step(1);
    }
    // On hold only from one of the squad's posts to another.
    const combat = w.readers.of<CombatReader>('16');
    const posts = new Set(guards.map((id) => combat.postOf(id)));
    const tiles = guards.map((id) => w.movement.tileOf(id));
    expect(new Set(tiles).size).toBeGreaterThan(1);
    if (stance === 'hold') expect(tiles.every((t) => posts.has(t))).toBe(true);
  }, 60_000);
});
