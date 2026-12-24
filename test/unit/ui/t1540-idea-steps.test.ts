/** T-1540, `panels.md` § Units, Inspirations: under a line an idea is short of its page says how to come by it, in the words of an order. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC } from '@app/headless';
import { ItemFlag } from '@core/components';
import { pageRows } from '@ui/panels/units-ideas';
import { needStep } from '@ui/inspiration';
import { IDEA_Z as z, ideaFixture } from './idea-fixture';
import { press, strings } from './ui-fixture';

type Fixture = ReturnType<typeof ideaFixture>;
const envOf = (f: Fixture) => ({ readers: f.w.readers, registry: f.w.game.registry, strings });
const ideaIn = (f: Fixture) => { const [idea] = f.w.readers.of<{ inspirations(): never[] }>('10').inspirations(); return idea as never; };

describe('T-1540 how to come by what an idea lacks', () => {
  it('the page says it under the missing line, one step back, and not under a line the hall has', () => {
    const f = ideaFixture('t1540-page');
    f.have();
    const rows = (pageRows(envOf(f), ideaIn(f))[1] ?? []).map((r) => r.text);
    const totem = rows.indexOf('x 1 totem');
    expect(rows[totem + 1]).toBe('Made at a craftsdwarf\'s workshop (needs skull from butchering a larger animal)');
    expect(rows.slice(rows.indexOf('√ 6 bronze bars'), totem)).toHaveLength(1);
    expect(rows[rows.indexOf('x 2 fuel') + 1]).toBe('Made at a wood furnace or a smelter');
    f.screen.openPanel('units');
    f.screen.key(press('v'));
    f.screen.key(press('Enter'));
    expect(f.read().join(' ')).toContain('Made at a craftsdwarf\'s workshop (needs skull from butchering a larger animal)');
    f.w.spawnItem('skull', 'skull_bone', f.w.index(6, 6, z), 1);
    expect(pageRows(envOf(f), ideaIn(f))[1]?.map((r) => r.text)).toContain('Made at a craftsdwarf\'s workshop');
  });

  it('every heart a trait or a killer may ask for has its step', () => {
    const f = ideaFixture('t1540-hearts');
    f.have();
    const idea = ideaIn(f);
    interface Row { readonly id: string; readonly heart?: { readonly item: string; readonly material?: string; readonly count: number } }
    const table = f.w.game.registry;
    const said = new Map<string, string>();
    for (const name of ['itemTraits', 'killerKinds'] as const) {
      const rows = table.table<Row>(name);
      for (const heart of rows.ids().map((id) => rows.byId(id)?.heart)) {
        if (heart === undefined) continue;
        const need = { match: heart.item, count: 1000, ...(heart.material === undefined ? {} : { material: heart.material }) };
        said.set([heart.material, heart.item].filter(Boolean).join(' '), needStep(envOf(f), idea, need));
      }
    }
    expect(Object.fromEntries(said)).toMatchInlineSnapshot(`
      {
        "blasting_oil": "From a trader, now and then",
        "bone_pile": "From butchering",
        "charcoal_bar": "Made at a wood furnace",
        "cut_gem": "Made at a jeweler's workshop (needs rough gem from mining)",
        "ember_gland": "From killing an ember newt",
        "feather": "From butchering chickens, or from a trader",
        "glowcap": "From the caverns, or a plot under a lamp",
        "gold bar": "Smelt native gold at a smelter (needs native gold ore from mining)",
        "hollow_ichor": "From killing a hollow stalker",
        "horn": "From butchering goats, yaks or elk",
        "lead bar": "Smelt galena at a smelter (needs galena ore from mining)",
        "leather_piece": "Tan hide at a tannery (needs raw hide or salted hide from butchering)",
        "rough_gem": "From mining",
        "shell_piece": "From butchering cave crabs or cave crawlers",
        "silver bar": "Made at a smelter, or from the Mountainhome: ask for it in [c]",
        "spider_venom": "From killing a giant cave spider",
        "totem": "Made at a craftsdwarf's workshop (needs skull from butchering a larger animal)",
        "wyrmscale": "From killing a magma wyrm",
      }
    `);
  });

  it('T-1543 a wood is felled only where its tree can stand; else the peoples that bring it are named, or that nothing does', () => {
    const steps = (biome: string): string[] => {
      const f = ideaFixture(`t1543-${biome}`, { ...FLAT_TEST_SPEC, biome });
      f.have();
      return [...['birch', 'yew', 'maple'].map((material) => ({ match: 'log', material, count: 1000 })), { match: 'log', count: 1000 }].map((need) => needStep(envOf(f), ideaIn(f), need));
    };
    expect(steps('tundra')).toEqual(['From felling trees', 'From the Wildwood: ask for it in [c]', 'No such tree grows here, and no caravan brings it', 'From felling trees']);
    expect(steps('temperate_forest')).toEqual(Array(4).fill('From felling trees'));
    expect(steps('glacier')).toEqual(['From the Hillfolk: ask for it in [c]', 'From the Wildwood: ask for it in [c]', 'No such tree grows here, and no caravan brings it',
      'From felling trees in the caverns, or from the Hillfolk and the Wildwood: ask for it in [c]']);
  });

  it('what lies at the depot is the step', () => {
    const f = ideaFixture('t1540-depot');
    f.have();
    const id = f.w.spawnItem('totem', 'skull_bone', f.w.index(6, 6, z), 1);
    (f.w.game.world.scheduler.byId('13') as never as { core: { setFlag(id: number, flag: number, on: boolean): void } }).core.setFlag(id, ItemFlag.AtDepot, true);
    expect(needStep(envOf(f), ideaIn(f), { match: 'totem', count: 1 })).toBe('1 totem at the depot');
  });
});
