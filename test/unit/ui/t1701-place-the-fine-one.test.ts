/**
 * T-1701: Build takes the finest piece of the chosen kind and material first (`fortress-screen.md`
 * § Build tool), and the Units line on the Thane's wish places it at `[p]`.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import type { EntityId } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { BuildTool } from '@ui/panels/build';
import type { PanelContext } from '@ui/panels/context';
import { whimPlaceItem } from '@ui/messages';
import { TestWorld } from '../../scenarios/test-world';
import { registry, strings } from './ui-fixture';

const FINE = 2;

function world(seed: string, embark: 'default' | 'none' = 'default'): { w: TestWorld; tables: EntityId[]; ctx: PanelContext } {
  const w = new TestWorld({ seed, world: 'flat-test', embark, surfaceWildlife: 'none' });
  const tables = [1, 1, FINE, 1].map((quality, k) => {
    const id = w.spawnItem('table', 'slate', w.index(20 + k, 12, Z)) as EntityId;
    w.game.world.entities.add(id, C.Item, { ...w.game.world.entities.get(id, C.Item)!, quality });
    return id;
  });
  return { w, tables, ctx: { readers: w.readers, registry, strings } as unknown as PanelContext };
}

const pieceOf = (c: unknown): number | undefined => (c as { pieceId?: number } | null)?.pieceId;

describe('T-1701 the fine one of four slate tables', () => {
  it('is the first placed, with any material or with slate; the next placement takes any', () => {
    const { w, tables, ctx } = world('t1701-first');
    for (const material of [0, registry.table('materials').index('slate')]) {
      const tool = new BuildTool();
      expect(tool.pickFor(ctx, 'table', material)).toBe(true);
      expect(tool.current(ctx)?.id).toBe('table');
      expect(tool.material(ctx)).toBe(material);
      expect(pieceOf(tool.command(ctx, { x: 24, y: 16, z: Z }))).toBe(tables[2]);
      expect(pieceOf(tool.command(ctx, { x: 26, y: 16, z: Z }))).toBeUndefined();
    }
    // Planned, it is no longer offered on a later tick, and it is the one that comes to stand there.
    const tool = new BuildTool();
    tool.pickFor(ctx, 'table');
    w.submit(tool.command(ctx, { x: 24, y: 16, z: Z })!);
    w.step(2);
    expect(pieceOf(tool.command(ctx, { x: 26, y: 16, z: Z }))).toBeUndefined();
    const b = w.readers.of<BuildingsReader>('14');
    const at = w.index(24, 16, Z);
    for (let k = 0; k < 60 && b.get(b.at(at))?.state !== 'built'; k += 1) w.step(100);
    expect(b.get(b.at(at))?.itemId).toBe(tables[2]);
  });

  it('a drag gives one tile the fine one', () => {
    const { tables, ctx } = world('t1701-drag');
    const tool = new BuildTool();
    tool.pickFor(ctx, 'table');
    const commands = [24, 25, 26].map((x) => pieceOf(tool.commandAt(ctx, ctx.readers.map.index(x, 16, Z))));
    expect(commands).toEqual([tables[2], undefined, undefined]);
  });

  it('forbidden after it was planned, it gives way to a plain one', () => {
    const { w, tables, ctx } = world('t1701-gone', 'none');
    const tool = new BuildTool();
    tool.pickFor(ctx, 'table');
    w.submit(tool.command(ctx, { x: 24, y: 16, z: Z })!);
    w.step(2);
    const rec = w.game.world.entities.get(tables[2]!, C.Item)!;
    w.game.world.entities.add(tables[2]!, C.Item, { ...rec, flags: rec.flags | ItemFlag.Forbidden });
    w.spawnDwarf({ at: w.index(22, 14, Z) });
    const b = w.readers.of<BuildingsReader>('14');
    const at = w.index(24, 16, Z);
    for (let k = 0; k < 60 && b.get(b.at(at))?.state !== 'built'; k += 1) w.step(100);
    expect(b.get(b.at(at))?.state).toBe('built');
    expect(tables).toContain(b.get(b.at(at))?.itemId);
    expect(b.get(b.at(at))?.itemId).not.toBe(tables[2]);
  });

  it('the wish for a fine table and chair names the table in stock', () => {
    const { ctx } = world('t1701-wish');
    expect(whimPlaceItem(registry, 'whim_fine_furniture', ctx.readers)).toEqual({ item: 'table', material: 0 });
    expect(whimPlaceItem(registry, 'whim_statue_hall', ctx.readers)).toBeNull();
  });
});
