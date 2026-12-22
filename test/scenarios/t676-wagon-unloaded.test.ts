import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '@core/constants';
import type { ItemsSystem } from '@systems/items';
import { cmd, pathWorld, playUntil, surfaceZ, wagon, zoneRect } from './player-path';

/**
 * T-676: the Balanced embark, a Food stockpile and an Everything stockpile placed beside the wagon
 * at once. The wagon's goods are hauled to stockpiles that take them
 * within the first days, but its food (T-1441): the wagon keeps it as a barrel on a stockpile does,
 * so it waits there for a barrel and does not go to lie loose.
 */
describe('T-676 dwarves haul the wagon\'s goods to stockpiles', () => {
  it('a Balanced embark with a Food and an Everything stockpile empties the wagon of all but its food within three days', () => {
    const w = pathWorld('t676');
    const { x: cx, y: cy } = wagon(w);
    const z = surfaceZ(w, cx, cy);
    const items = w.game.world.scheduler.byId('13') as unknown as ItemsSystem;
    const core = items.core;
    const wagonId = (w.readers.of('14') as unknown as { wagon(): number }).wagon();
    const contents = (): readonly number[] => core.container(wagonId)?.contents ?? [];
    const rots = (id: number): boolean => core.host.facts.row(core.get(id)?.type ?? 0).rotDays > 0;
    const category = (id: number): string => core.host.facts.row(core.get(id)?.type ?? 0).category;
    const food = contents().filter((id) => category(id).startsWith('food/') && rots(id));
    expect(food.length).toBeGreaterThan(0);

    const foodPile = zoneRect(w, 'stockpile', cx - 7, cy + 3, z, 5, 4);
    cmd(w, { type: 'SetStockpileFilter', zoneId: foodPile, filter: 'food' });
    const goodsPile = zoneRect(w, 'stockpile', cx - 1, cy + 3, z, 9, 7);
    cmd(w, { type: 'SetStockpileFilter', zoneId: goodsPile, filter: 'everything' });
    expect(items.stockpiles.tilesOf(goodsPile).length).toBeGreaterThan(contents().length);

    const emptied = playUntil(w, () => contents().every(rots), 3 * TICKS_PER_DAY);
    const left = contents().filter((id) => !rots(id)).map((id) => core.host.facts.row(core.get(id)?.type ?? 0).id);
    expect(left, `still in the wagon on tick ${w.tick}`).toEqual([]);
    expect(emptied).toBe(true);
    // The food the wagon brought is still in it, or in a container on a stockpile (none eaten so soon is missing from the
    // count), and none lies loose on a stockpile.
    const inContainer = (id: number): boolean => core.get(id)?.containerId !== 0 && core.isItem(core.get(id)?.containerId ?? 0);
    const kept = food.filter((id) => core.get(id)?.containerId === wagonId || (inContainer(id) && items.stockpiles.stockpileAt(core.tileOf(id)) !== 0));
    const gone = food.filter((id) => core.get(id) === undefined || core.get(id)?.carriedBy !== 0);
    expect(kept.length + gone.length).toBe(food.length);
    expect(food.some((id) => core.get(id)?.containerId === wagonId)).toBe(true);
    expect(food.some((id) => core.get(id) !== undefined && !inContainer(id) && items.stockpiles.stockpileAt(core.tileOf(id)) !== 0)).toBe(false);
  }, 120_000);
});
