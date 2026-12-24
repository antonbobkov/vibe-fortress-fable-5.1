/** T-1543, `10` § Inspiration, *What can come*: an idea asks for no wood, metal or gem that neither the hall, the map nor a caravan can give. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { DwarvesSystem, LikeDef } from '@systems/dwarves';
import type { Inspiration } from '@systems/dwarves/inspiration';
import { siteWoods } from '@systems/embark/site';
import { everBrings } from '@systems/trade';
import { TestWorld } from '../../scenarios/test-world';

const GOODS: readonly (readonly [string, string, number])[] = [
  ['bar', 'iron', 12], ['log', 'pine', 12], ['cut_gem', 'quartz', 6], ['charcoal_bar', 'charcoal', 12], ['leather_piece', 'leather', 12], ['rune_vial', 'rune', 12],
];

function hall(biome: string, skill: string, likes: readonly string[] = [], goods = GOODS) {
  const w = new TestWorld({ seed: `t1543-${biome}-${skill}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', spec: { ...FLAT_TEST_SPEC, biome } });
  const smith = w.spawnDwarf({ at: w.index(12, 12, 32), name: 'Mette Boarspark', skills: { [skill]: 18 } });
  const table = w.game.registry.table<LikeDef>('likes');
  const p = w.game.world.entities.get(smith, C.Personality);
  w.game.world.entities.add(smith, C.Personality, { ...(p as NonNullable<typeof p>), likes: likes.map((id) => table.index(id)) });
  goods.forEach(([type, material, n], k) => w.spawnItem(type, material, w.index(4 + k, 6, 32), n));
  const { all } = (w.game.world.scheduler.byId('10') as DwarvesSystem).inspirations;
  /** The ideas of many seasons, each forgotten as it comes. */
  const ideas = (seasons: number): Inspiration[] => {
    const out: Inspiration[] = [];
    for (let k = 0; k < seasons; k += 1) {
      w.game.world.emit({ type: 'SeasonChanged', season: 1 });
      w.step(1);
      out.push(...all.splice(0));
    }
    return out;
  };
  return { w, ideas };
}
const asked = (ideas: readonly Inspiration[], match: string): Set<string> => new Set(ideas.flatMap((i) => i.needs.filter((n) => n.match === match).map((n) => n.material ?? '')));

describe('T-1543 what an idea asks for can come', () => {
  it('a wood of no tree here and no caravan is left out, and stays where its tree stands', () => {
    const cold = asked(hall('tundra', 'carpentry').ideas(300), 'log');
    // Birch grows there; the Hillfolk bring oak and pine, the Wildwood yew.
    expect([...cold].sort()).toEqual(['birch', 'oak', 'pine', 'yew']);
    expect([...asked(hall('temperate_forest', 'carpentry').ideas(300), 'log')]).toContain('maple');
  });

  it('a metal of no seam and no caravan is left out as stuff, as a heart and as the dwarf\'s own, until a seam of it lies in the rock', () => {
    const h = hall('tundra', 'weaponsmithing', ['gold', 'marble']);
    const without = h.ideas(250);
    const bars = asked(without, 'bar');
    for (const metal of ['gold', 'lead', 'tin', 'zinc', 'platinum', 'electrum', 'pewter', 'bismuth', 'brass', 'bismuth_bronze']) expect(bars.has(metal)).toBe(false);
    for (const metal of ['iron', 'steel', 'bronze', 'copper']) expect(bars.has(metal)).toBe(true);
    // The first liked thing that can come is the dwarf's own: marble, which the Mountainhome sells.
    expect(new Set(without.flatMap((i) => i.needs.filter((n) => n.part === 'own').map((n) => n.material)))).toEqual(new Set(['marble']));

    const { map } = h.w.game.world;
    const seam = map.index(40, 40, 12);
    expect(map.kindAt(seam)).toBe(TileKind.Wall);
    map.material[seam] = h.w.game.registry.table('materials').index('native_gold');
    expect(asked(h.ideas(250), 'bar').has('gold')).toBe(true);
  });

  it('a maker always has something to draw: scale is of what beasts give, and a hall with nothing still has ideas', () => {
    const leather = hall('glacier', 'leatherworking', [], [['chitin', 6]].map(([m, n]) => ['shell_piece', m as string, n as number] as const));
    const ideas = leather.ideas(300);
    const scale = ideas.filter((i) => i.design.type.startsWith('scale_'));
    expect(scale.length).toBeGreaterThan(0);
    expect(scale.every((i) => ['chitin', 'cave_crab_shell'].includes(i.design.material) && i.needs[0]?.match === 'shell_piece')).toBe(true);
    for (const skill of ['weaponsmithing', 'armorsmithing', 'carpentry', 'clothesmaking', 'crafting', 'runesmithing']) expect(hall('glacier', skill).ideas(60).length).toBeGreaterThan(0);
  });

  it('a site\'s woods are its biome\'s, its riverbank\'s and its caverns\', and a people brings a good by its material', () => {
    const { registry } = hall('tundra', 'carpentry').w.game;
    const woods = (biome: string, river = false): string[] => [...siteWoods({ ...FLAT_TEST_SPEC, biome, ...(river ? { river: { inflowEdges: ['n'], outflowEdge: 's', class: 'river' } } : {}) }, registry).surface].sort();
    expect(woods('tundra')).toEqual(['birch']);
    expect(woods('tundra', true)).toEqual(['birch', 'willow']);
    expect(woods('dark_forest')).toContain('ironwood');
    expect(woods('glacier')).toEqual([]);
    expect(everBrings(registry, 'hillfolk', 0, 'log', 'oak')).toBe(true);
    expect(everBrings(registry, 'hillfolk', 0, 'log', 'maple')).toBe(false);
    expect(everBrings(registry, 'mountainhome', 0, 'bar', 'deepsilver')).toBe(false);
    expect(everBrings(registry, 'mountainhome', 100, 'bar', 'deepsilver')).toBe(true);
  });
});
