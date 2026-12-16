/**
 * T-1260: a magma smelter's ghost over the magma sea was green with material "any", and the click
 * was refused: "that material is not magma-safe" (play-test 17, finding 3). The ghost now runs the
 * magma-safe check with the material the click would send, the tool starts a magma workshop on a
 * magma-safe material in stock, and the line under the material says whether it is magma-safe and
 * which in stock are.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '@core/commands';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { MAGMA_POWER_LEVEL } from '@systems/workshops/constants';
import { blockedText } from '@ui/messages';
import { BuildTool } from '@ui/panels/build';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from './ui-fixture';

const Z = 32;

function setup(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const at = w.index(15, 15, Z);
  w.carve(w.map.below(at), TileKind.Open);
  w.setFluid(w.map.below(at), MAGMA_POWER_LEVEL + 3, 'magma', true);
  const ctx: PanelContext = {
    readers: w.readers, registry: w.game.registry, strings,
    submit: (cmd: Command) => { w.submit(cmd); },
    focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false,
  };
  const tool = new BuildTool();
  const pick = (): void => {
    tool.choose('w');
    tool.list.selected = tool.rows(ctx).findIndex((row) => row.id === 'magma_smelter');
    tool.arm(ctx);
  };
  // The ghost centred on the smelter's middle tile: its north-west tile is `at`.
  const ghost = () => tool.ghost(ctx, { x: 16, y: 16, z: Z });
  const said = (): string | null => { const g = ghost(); return g === null ? null : blockedText(ctx, 'magma_smelter', g); };
  const materials = w.game.registry.table('materials');
  const chosen = (): string => { const m = tool.material(ctx); return m <= 0 ? 'any' : materials.idOf(m); };
  return { w, at, ctx, tool, pick, ghost, said, chosen };
}

describe('T-1260 the magma ghost tells the truth before the click', () => {
  it("buildings.ghost runs 14's magma-safe check with the material PlaceBuilding would get", () => {
    const { w, at } = setup('t1260-reader');
    const b = w.readers.of<BuildingsReader>('14');
    const materials = w.game.registry.table('materials');
    expect(b.ghost('magma_smelter', at, 0, undefined, undefined, undefined, 0).reason).toBe('not_magma_safe');
    expect(b.ghost('magma_smelter', at, 0, undefined, undefined, undefined, materials.index('pine')).reason).toBe('not_magma_safe');
    expect(b.ghost('magma_smelter', at, 0, undefined, undefined, undefined, materials.index('slate')).reason).toBeNull();
    // Away from magma any material will do; with no material named the check is left out.
    expect(b.ghost('mason', w.index(40, 40, Z), 0, undefined, undefined, undefined, 0).reason).toBeNull();
    expect(b.ghost('magma_smelter', at, 0).reason).toBeNull();
    // As the command says.
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'magma_smelter', origin: at, orientation: 0, materialChoice: 0 }))
      .toEqual({ ok: false, reason: 'not_magma_safe' });
  });

  it('the tool starts on a magma-safe stone in stock: green and "magma-safe"; "any" and pine are red and say why', () => {
    const { w, ctx, tool, pick, ghost, said, chosen } = setup('t1260-tool');
    w.spawnItem('stone_block', 'pine', w.index(30, 20, Z), 10);
    w.spawnItem('stone_block', 'slate', w.index(31, 20, Z), 4);
    w.spawnItem('stone_block', 'brick', w.index(32, 20, Z), 3);
    pick();
    expect(chosen()).toBe('slate');
    expect(ghost()?.reason).toBeNull();
    expect(tool.magmaNote(ctx)).toEqual({ text: 'magma-safe', safe: true });
    // `x` runs on through brick, then back to "any" and pine.
    tool.cycleMaterial(ctx);
    expect(chosen()).toBe('brick');
    expect(ghost()?.reason).toBeNull();
    tool.cycleMaterial(ctx);
    expect(chosen()).toBe('any');
    expect(ghost()?.reason).toBe('not_magma_safe');
    expect(ghost()?.bad).toEqual([]);
    expect(said()).toBe('that material is not magma-safe');
    expect(tool.magmaNote(ctx)).toEqual({ text: 'not magma-safe: [x] for slate or brick', safe: false });
    tool.cycleMaterial(ctx);
    expect(chosen()).toBe('pine');
    expect(ghost()?.reason).toBe('not_magma_safe');
  });

  it('with no magma-safe stone in stock it stays on "any", red, and says none is in stock', () => {
    const { w, ctx, tool, pick, ghost, chosen } = setup('t1260-none');
    w.spawnItem('stone_block', 'pine', w.index(30, 20, Z), 10);
    pick();
    expect(chosen()).toBe('any');
    expect(ghost()?.reason).toBe('not_magma_safe');
    expect(tool.magmaNote(ctx)).toEqual({ text: 'no magma-safe material in stock', safe: false });
  });

  it('a workshop that is not a magma one keeps "any" and no magma line', () => {
    const { w, ctx, tool, chosen } = setup('t1260-mason');
    w.spawnItem('stone_block', 'slate', w.index(31, 20, Z), 4);
    tool.choose('w');
    tool.list.selected = tool.rows(ctx).findIndex((row) => row.id === 'mason');
    tool.arm(ctx);
    expect(chosen()).toBe('any');
    expect(tool.magmaNote(ctx)).toBeNull();
  });
});
