import { describe, expect, it } from 'vitest';
import { C, ItemFlag } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { TestWorld } from '../../scenarios/test-world';

/**
 * T-1670: a cow that was bought and given a pasture starved in the merchants' crate at the depot. A dwarf with animal
 * care now opens the crate and it goes to its pasture. T-1671: our farmers had jobs to milk the merchants' cows.
 */
const Z = 32;

function crated(seed: string, species: string): { w: TestWorld; beast: number; crate: number } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const ent = w.game.world.entities;
  w.spawnDwarf({ at: w.index(30, 30, Z), skills: { animal_care: 5 } });
  const crate = w.spawnItem('cage', 'iron', w.index(34, 30, Z));
  const beast = w.spawnTame(species, w.index(34, 30, Z), { sex: 0 });
  ent.add(beast, C.Creature, { ...ent.get(beast, C.Creature)!, cagedIn: crate });
  w.game.world.services.spatial?.remove(beast, w.index(34, 30, Z));
  ent.remove(beast, C.Position);
  w.items.setOccupant?.(crate, beast);
  return { w, beast, crate };
}
const caged = (w: TestWorld, id: number): number => w.game.world.entities.get(id, C.Creature)?.cagedIn ?? 0;

describe('T-1670: a bought animal comes out of its crate', () => {
  it('stays in without a pasture, and is let out and walks there once it has one; the crate stays, empty', () => {
    const { w, beast, crate } = crated('t1670-cow', 'cow');
    w.step(400);
    expect(caged(w, beast)).toBe(crate);
    const tiles = Array.from({ length: 64 }, (_, k) => w.index(44 + (k % 8), 30 + Math.floor(k / 8), Z));
    for (const t of tiles) w.map.setFlag(t, TileFlag.Grass, true);
    const pasture = w.zone('pasture', tiles);
    expect(w.game.world.applyCommand({ type: 'AssignPasture', animalId: beast, zoneId: pasture })).toEqual({ ok: true });
    w.step(TICKS_PER_DAY);
    expect(caged(w, beast)).toBe(0);
    const p = w.game.world.entities.get(beast, C.Position)!;
    expect(tiles).toContain(w.index(p.x, p.y, p.z));
    expect(w.game.world.entities.get(crate, C.Item)?.occupantId ?? 0).toBe(0);
  });

  it('a beast that eats no grass comes out of a loose crate by itself, not of a forbidden one', () => {
    const { w, beast, crate } = crated('t1670-dog', 'dog');
    const ent = w.game.world.entities;
    const flags = (f: number): void => { ent.add(crate, C.Item, { ...ent.get(crate, C.Item)!, flags: f }); };
    flags(ItemFlag.Forbidden);
    w.step(400);
    expect(caged(w, beast)).toBe(crate);
    flags(0);
    w.step(600);
    expect(caged(w, beast)).toBe(0);
  });
});

describe('T-1671: milk and wool only from our own, out of a crate', () => {
  it.each([['cow', 'milk:'], ['sheep', 'wool:']])('%s', (species, type) => {
    const w = new TestWorld({ seed: `t1671-${species}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const ent = w.game.world.entities;
    w.build('farmers_workshop', w.index(20, 20, Z), 'oak');
    const theirs = w.spawnTame(species, w.index(40, 40, Z), { sex: 0 });
    const ours = w.spawnTame(species, w.index(42, 40, Z), { sex: 0 });
    ent.add(theirs, C.Creature, { ...ent.get(theirs, C.Creature)!, faction: 'trader:hillfolk' });
    for (const id of [theirs, ours]) ent.add(id, C.Tame, { ...ent.get(id, C.Tame)!, lastProductTick: { milk: -1e6, wool: -1e6 } });
    w.step(TICKS_PER_DAY + 100);
    const jobs = w.readers.of<{ list(): { key: string; data: Record<string, unknown> }[] }>('11').list().filter((j) => j.key.startsWith(type)).map((j) => j.data['animal']);
    expect(jobs).toEqual([ours]);
  });
});
