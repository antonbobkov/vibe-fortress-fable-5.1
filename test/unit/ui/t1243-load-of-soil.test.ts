/**
 * T-1243: a `soil_load` named without a material is a "load of soil" (`items.md` § Names without a
 * material): the kiln's study at the mason's reads "no load of soil or block" and "A trial uses 1 load
 * of soil or block", and so does its Build list row; a load with its material is still a "clay load".
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { computeLayout } from '@render/cellbuffer';
import { buildStudyLines } from '@ui/panels/build';
import { studyExplain } from '@ui/panels/orders';
import { inputWords, itemName, matchName, materialItemName, outOfReach } from '@ui/messages';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, registry, strings, surface } from './ui-fixture';

const z = FLAT_TEST_SURFACE_Z;
const flat = (text: string): string => text.split('\n').map((line) => line.split('│').slice(1).join(' ')).join(' ').replace(/\s+/g, ' ');

function setup() {
  const w = new TestWorld({ seed: 't1243-kiln', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  w.studies();
  const mason = w.build('mason', w.index(15, 15, z));
  const dwarf = w.spawnDwarf({ at: w.index(20, 20, z), name: 'Runa' });
  w.setLabor(dwarf, 'masonry');
  w.step(1);
  const layout = computeLayout(80, 60, true);
  const host: FortressHost = {
    readers: w.readers, registry: w.game.registry, ui: defaultUiState(z), submit: (c) => w.submit(c), speed: () => 1, setSpeed: () => {},
    pan: () => {}, changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => false,
    registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 0,
    prompt: () => {}, laborManager: () => {},
  };
  const screen = new FortressScreen(host, keymap, strings);
  const draw = (): string => { const s = surface(80, 60); screen.draw(s); return s.lines().join('\n'); };
  return { w, screen, draw, mason };
}

describe('T-1243 a load with no material is a load of soil', () => {
  it('names the item type, singular and plural, and keeps the material-named load', () => {
    expect(itemName(registry, strings, 'soil_load')).toBe('load of soil');
    expect(itemName(registry, strings, 'soil_load', 2)).toBe('loads of soil');
    expect(matchName(registry, 'soil_load|stone_block', 1, strings)).toBe('load of soil or block');
    const type = registry.table<{ id: string; name: string; plural?: string }>('items').byId('soil_load');
    expect(materialItemName('clay', type as never, 1)).toBe('clay load');
    expect(materialItemName('clay', type as never, 3)).toBe('clay loads');
  });

  it('an input that names its material is named with it: glass wants sand, pottery any soil', () => {
    const f = setup();
    const env = f.screen.ctx;
    const recipe = (id: string) => registry.table<{ id: string; inputs: readonly { match: string; count: number }[] }>('recipes').byId(id) as never;
    expect(outOfReach(env, 'out of reach soil_load', recipe('make_glass_block'))?.item).toBe('sand load');
    expect(outOfReach(env, 'out of reach soil_load')?.item).toBe('load of soil');
    const words = (id: string): string => (registry.table<{ id: string; inputs: readonly never[] }>('recipes').byId(id)?.inputs ?? []).map((i) => inputWords(env, i, 2)).join(' + ');
    expect(words('make_glass_block')).toBe('sand loads');
    expect(words('forge_anvil')).toBe('iron or steel bars');
    expect(words('spin_thread')).toBe('flax fiber, sporecloth fiber or wool');
    const glass = registry.table<{ id: string; trial: readonly never[] }>('studies').byId('kiln_glass');
    expect(glass?.trial.map((i) => inputWords(env, i, 1))).toEqual(['sand load']);
  });

  it('the mason\'s Kiln row and foot, and the Build list row, say "load of soil"', () => {
    const f = setup();
    f.screen.workshopId = f.mason;
    f.screen.openPanel('workshop');
    const studies = f.screen.orders.workshopStudies(f.screen.ctx, f.mason);
    const kiln = studies.find((s) => s.row.id === 'ws_kiln');
    expect(kiln).toBeDefined();
    f.screen.orders.workshopList(f.mason).selected = f.screen.orders.workshopRecipes(f.screen.ctx, f.mason).length + studies.indexOf(kiln as never);
    const text = flat(f.draw());
    expect(text).toContain('no load of soil or block');
    expect(text).not.toMatch(/\bno load or block/);
    expect(studyExplain(f.screen.ctx, kiln as never)).toContain('A trial uses 1 load of soil or block');
    // The Build list names a study whose trial has stuff in stock: a clay load, named with its material.
    f.w.spawnItem('soil_load', 'clay', f.w.index(22, 22, z), 1);
    f.w.step(1);
    f.screen.openPanel('build');
    f.screen.build.choose('w');
    const listed = f.screen.build.studies(f.screen.ctx).listed.find((s) => s.row.id === 'ws_kiln');
    expect(listed).toBeDefined();
    expect(buildStudyLines(f.screen.ctx, f.screen.build, listed as never, 200, 0).join(' ')).toContain('of 1 load of soil or block');
  });
});
