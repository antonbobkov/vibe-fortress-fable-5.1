import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { TICKS_PER_DAY } from '@core/constants';
import { C } from '@core/components';
import { contentRegistry } from '@content/loader';
import { brewByMaterial } from '@systems/workshops';
import { command } from '../scenarios/script-commands';
import { TestWorld } from '../scenarios/test-world';

const Z = 32;

/** A still, a brewer, an empty barrel and four plants of `material`; returns the drink it brewed, or null. */
function brewFrom(material: string): string | null {
  const w = new TestWorld({ seed: 't1356-still', world: 'flat-test', embark: 'none' });
  const still = w.build('still', w.index(15, 15, Z), 'granite');
  const brewer = w.spawnDwarf({ at: w.index(17, 17, Z), skills: { brewing: 5 } });
  w.spawnItem('barrel', 'pine', w.index(19, 15, Z));
  w.spawnItem('plant_food', material, w.index(19, 17, Z), 4);
  w.step(1);
  command(w, { type: 'SetLabor', dwarfId: brewer, labor: 'brewing', on: true });
  command(w, { type: 'AddWorkOrder', workshopId: still, order: { recipeId: 'brew', mode: 'once', remaining: 1, priority: 5 } });
  const registry = w.game.registry;
  const drinkType = registry.table('items').index('drink');
  const materials = registry.table<{ id: string }>('materials');
  for (let day = 0; day < 3; day += 1) {
    w.step(TICKS_PER_DAY / 4);
    let made: string | null = null;
    w.game.world.entities.each('item', (id) => {
      const item = w.game.world.entities.get(id, C.Item);
      if (item?.type === drinkType) made = materials.byIndex(item.material)?.id ?? null;
    });
    if (made !== null) return made;
  }
  return null;
}

describe('T-1356 the still brews wild fruit by the material it yields', () => {
  it('sunfruit brews strawberry wine, cactus pulp cactus wine, bramble berries strawberry wine', () => {
    expect(brewFrom('sunfruit')).toBe('strawberry_wine');
    expect(brewFrom('cactus_pulp')).toBe('cactus_wine');
    expect(brewFrom('bramble_berry')).toBe('strawberry_wine');
  }, 120_000);

  it('every plant the Brewing summary names has a brew, keyed by the material it yields', () => {
    const md = readFileSync('docs/03-content/plants.md', 'utf8');
    const section = md.slice(md.indexOf('## Brewing summary'), md.indexOf('## Growth arithmetic'));
    const brews = brewByMaterial(contentRegistry());
    const rows = section.split('\n').filter((line) => line.startsWith('| `') && !line.includes('not a plant'));
    expect(rows.length).toBeGreaterThan(8);
    for (const row of rows) {
      const [plants, drink] = row.split('|').slice(1, 3).map((cell) => cell.trim());
      // "`barrel_cactus` (`cactus_pulp`)": the material in brackets; a "+ hops" row is its own recipe.
      if (plants === undefined || drink === undefined || plants.includes('+')) continue;
      const ids = [...plants.matchAll(/`([a-z_]+)`/g)].map((m) => m[1] as string);
      const materials = plants.includes('(') ? ids.slice(1) : ids;
      for (const material of materials) expect(brews.get(material), material).toBe(drink.replace(/`/g, ''));
    }
  });
});
