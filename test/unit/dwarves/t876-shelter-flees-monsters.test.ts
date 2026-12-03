/**
 * T-876: a civilian sheltering under the hearth alert fights back inside its shelter only against a
 * hostile of a party (T-447), which never catches a fleeing civilian. A cavern monster in the shelter
 * is fled there as anywhere (10 § Behavior selection, step 1): one at least as fast as the dwarf (a
 * cave crawler) catches it and is fought then, and a slower one (a troll) is outrun. The restless dead,
 * of no party entity but a party hostile by 10's list, are still fought.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { TileFlag } from '@core/map3d';
import { TestWorld } from '../../scenarios/test-world';

/** A hearth hall over x 14–26, y 14–26 under the hearth alert, a dwarf in it, and `species` beside it attacking it. */
function hall(seed: string, species: string, faction: string, role: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.build('hearth', w.index(20, 20, Z), 'granite');
  for (let y = 14; y <= 26; y += 1) for (let x = 14; x <= 26; x += 1) w.game.world.services.terrain.setFlag(w.index(x, y, Z), TileFlag.Outdoor, false);
  const dwarf = w.spawnDwarf({ at: w.index(20, 22, Z) });
  for (const need of ['hunger', 'thirst', 'rest', 'social', 'comfort', 'purpose', 'joy'] as const) w.setNeed(dwarf, need, 0);
  w.step(2);
  expect(new Set(w.readers.of<BuildingsReader>('14').hearthHallTiles()).has(w.index(20, 22, Z)), 'the hall exists').toBe(true);
  expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
  w.step(5);
  const foe = w.spawnCreature(species, w.index(21, 22, Z), faction);
  w.game.world.entities.add(foe, C.Hostile, { partyId: 0, role, behaviorState: 'attack', stealthed: false, spotted: false, breakingDoorId: 0, breakingSince: 0 });
  w.game.world.services.combat!.setTarget(foe, dwarf);
  return { w, dwarf, foe };
}

/** Plays up to `ticks`, counting the ticks the dwarf flees and the blows it strikes at `foe`. */
function play(w: TestWorld, dwarf: EntityId, foe: EntityId, ticks: number): { struck: number; fled: number } {
  let fled = 0;
  for (let t = 0; t < ticks && w.game.world.entities.alive(dwarf) && w.game.world.entities.alive(foe); t += 1) {
    w.step(1);
    if (w.game.world.entities.get(dwarf, C.Brain)?.behavior === 'flee') fled += 1;
  }
  const struck = w.events('AttackResolved').filter((e) => e['attackerId'] === dwarf && e['defenderId'] === foe).length;
  return { struck, fled };
}

describe('T-876 a sheltering civilian flees a cavern monster inside its shelter', () => {
  it('runs from a troll, which is slower than a dwarf, instead of fighting it bare-handed', () => {
    const { w, dwarf, foe } = hall('t876-troll', 'troll', 'hostile:cavern', 'cavern_monster');
    const dwarfSpeed = w.game.world.entities.get(dwarf, C.Motion)!.speed;
    expect(w.game.world.entities.get(foe, C.Motion)!.speed, 'a troll is slower than a dwarf').toBeLessThan(dwarfSpeed);
    const r = play(w, dwarf, foe, 120);
    expect(r.fled, 'ticks spent fleeing inside the shelter').toBeGreaterThan(0);
  });

  it('runs from a cave crawler until it is caught, and fights it then', () => {
    const { w, dwarf, foe } = hall('t876-crawler', 'cave_crawler', 'hostile:cavern', 'cavern_monster');
    const r = play(w, dwarf, foe, 600);
    expect(r.fled, 'ticks spent fleeing before it was caught').toBeGreaterThan(0);
    expect(r.struck, 'the caught civilian struck the crawler').toBeGreaterThan(0);
  });

  it('still fights the restless dead, a party hostile of no party entity', () => {
    const { w, dwarf, foe } = hall('t876-restless', 'restless_dead', 'hostile:undead', 'restless');
    const r = play(w, dwarf, foe, 300);
    expect(r.struck, 'the civilian struck the restless dead').toBeGreaterThan(0);
    expect(r.fled, 'ticks spent fleeing inside the shelter').toBe(0);
  });
});
