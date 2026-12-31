/** Play-test 68: what somebody who had never seen the game was not told, or could not get at. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_SEASON } from '@core/constants';
import type { GameEvent } from '@core/events';
import { Designation, Map3D, TileFlag, TileKind } from '@core/map3d';
import type { MapReader } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import type { ItemsReader } from '@systems/items';
import { precondition, TerrainFacts } from '@systems/terrain';
import { AnnouncementLog } from '@ui/announcements';
import { whimPlaceItem } from '@ui/messages';
import type { PanelContext } from '@ui/panels/context';
import { DesignateTool } from '@ui/panels/designate';
import { BuildTool } from '@ui/panels/build';
import { clickRung, tileListRows } from '@ui/panels/look';
import { whimLine } from '@ui/panels/units';
import { ConfirmScreen } from '@ui/screens/confirm';
import { buildCostText, canBuildText } from '@ui/workshop-cost';
import { TestWorld } from '../../scenarios/test-world';
import { press, registry, strings } from './ui-fixture';

const FINE = 2;

describe('play-test 68', () => {
  it('a workshop with a stone under it opens as the workshop, and the stone is a row of the tile list', () => {
    const w = new TestWorld({ seed: 'p68-click', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const at = w.index(20, 20, Z);
    const shop = w.build('craftdwarf', at);
    const stone = w.spawnItem('raw_stone', 'granite', at);
    w.step(1);
    expect(clickRung(w.readers, at)).toEqual({ kind: 'building', id: shop });
    expect(tileListRows(w.readers, registry, strings, at).map((row) => row.target)).toContainEqual({ kind: 'item', id: stone });
  });

  it('a workshop the hall can only build after another study says which', () => {
    const w = new TestWorld({ seed: 'p68-chest', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.studies();
    w.build('carpenter', w.index(15, 15, Z));
    w.spawnItem('table', 'oak', w.index(22, 22, Z));
    w.step(1);
    const env = { readers: w.readers, registry: w.game.registry, strings };
    const chest = "A chest needs research first: Fittings at the carpenter's workshop.";
    expect(canBuildText(env, 'clothier')).toBe(`The hall can build one once it has a chest. ${chest}`);
    expect(buildCostText(env, 'clothier')).toBe(`A clothier's shop is built of a table and a chest. The hall has no chest. ${chest}`);
    // What it can make already needs no word on it.
    expect(canBuildText(env, 'butcher')).toBe('The hall can build one once it has a stone.');
  });

  /** A Thane who wishes for a fine table and chair, with two fine tables and a fine chair in stock. */
  function wish(seed: string): { w: TestWorld; ctx: PanelContext; make: (type: string, x: number) => EntityId } {
    const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const thane = w.spawnDwarf({ at: w.index(12, 16, Z), name: 'Ketil Ironvein' });
    w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' });
    w.step(1);
    w.dwarves.whim = { id: 'whim_fine_furniture', setTick: 0 };
    const make = (type: string, x: number): EntityId => {
      const id = w.spawnItem(type, 'yew', w.index(x, 22, Z));
      w.game.world.entities.add(id, C.Item, { ...w.game.world.entities.get(id, C.Item)!, quality: FINE });
      return id;
    };
    return { w, make, ctx: { readers: w.readers, registry: w.game.registry, strings } as unknown as PanelContext };
  }

  it('with the fine table set down but not yet built, [p] gives the chair, not a second table', () => {
    const { w, ctx, make } = wish('p68-second-table');
    make('table', 20);
    make('table', 21);
    make('chair', 22);
    const next = (): string | undefined => whimPlaceItem(w.game.registry, 'whim_fine_furniture', w.readers)?.item;
    expect(next()).toBe('table');
    const tool = new BuildTool();
    tool.pickFor(ctx, 'table');
    expect(w.game.world.applyCommand(tool.command(ctx, { x: 30, y: 16, z: Z })! as never)).toMatchObject({ ok: true });
    // The game is paused: nobody has taken the table yet.
    expect(next()).toBe('chair');
    const line = whimLine(ctx, w.readers.of<DwarvesReader>('10').whim()!);
    expect(line).toContain('In stock to place: a fine yew chair.');
    expect(line).not.toContain('table. [p]');
  });

  it('the piece the Thane waits for is told as it is made, once, with the keys that place it', () => {
    const { w, make } = wish('p68-made');
    const log = new AnnouncementLog(strings, w.game.registry);
    const asa = w.spawnDwarf({ at: w.index(14, 16, Z), name: 'Asa Runehammer' });
    const crafted = (itemId: EntityId): GameEvent => ({ type: 'ItemCrafted', itemId, quality: FINE, crafterId: asa, workshopId: 0, recipeId: 'make_table_wood' }) as unknown as GameEvent;
    const told = (e: GameEvent): string[] => log.wishMadeAlerts([e], w.readers, w.tick).map((a) => a.line.text);
    const plain = w.spawnItem('table', 'oak', w.index(19, 22, Z));
    expect(told(crafted(plain))).toEqual([]);
    const table = make('table', 20);
    expect(told(crafted(table))).toEqual(['Asa Runehammer has made a fine yew table, as the Thane wished. [u] [p] places it.']);
    expect(log.lines.at(-1)?.focus).toBe(w.readers.of<ItemsReader>('13').tileOf(table));
    // A second fine table is no news while the first waits; the chair is.
    expect(told(crafted(make('table', 21)))).toEqual([]);
    expect(told(crafted(make('chair', 22)))).toHaveLength(1);
  });

  it('a shaft drawn down to meet a planned one joins it, and leaves its other levels alone', () => {
    const map = new Map3D(3, 3, 10);
    const granite = registry.table('materials').index('granite');
    map.kind.fill(TileKind.Wall);
    map.material.fill(granite);
    map.flags.fill(TileFlag.Discovered);
    map.kind[map.index(1, 1, 9)] = TileKind.Floor;
    const facts = new TerrainFacts(registry);
    const draw = (top: number, bottom: number): [number, string][] => {
      const tool = new DesignateTool();
      tool.choose('w');
      const plan = tool.plan({ map: map as unknown as MapReader, precondition: (i, k) => precondition(map, i, k, facts) }, { x: 1, y: 1, z: top }, { x: 1, y: 1, z: bottom });
      const kinds: Record<string, Designation> = { stairs_up: Designation.StairsUp, stairs_down: Designation.StairsDown, stairs_updown: Designation.StairsUpDown };
      const out = plan.commands.flatMap((c) => (c['tiles'] as TileIndex[]).map((t): [number, string] => {
        map.designation[t] = kinds[c['kind'] as string] as number;
        return [map.unpack(t).z, c['kind'] as string];
      }));
      return out.sort((p, q) => q[0] - p[0]);
    };
    expect(draw(5, 2)).toEqual([[5, 'stairs_updown'], [4, 'stairs_updown'], [3, 'stairs_updown'], [2, 'stairs_up']]);
    // Ending on the planned one's top level, the shared level still leads down.
    expect(draw(7, 5)).toEqual([[7, 'stairs_updown'], [6, 'stairs_updown'], [5, 'stairs_updown']]);
    // Ending just above it, the last level leads down to it, and it is not drawn again.
    expect(draw(9, 8)).toEqual([[9, 'stairs_down'], [8, 'stairs_updown']]);
  });

  it('winter is as far off as the hint says, and the hint on blocked jobs says where to look', () => {
    // Shown on day 20 of spring: the rest of spring, then summer and autumn.
    expect(strings.get('hint.hint_winter')).toContain(`in ${DAYS_PER_SEASON - 20 + 2 * DAYS_PER_SEASON + 1} days`);
    expect(strings.get('hint.hint_no_path')).toContain('[j]');
  });

  it('Enter on the question whether this is the first fortress starts the lesson', () => {
    const answers: boolean[] = [];
    new ConfirmScreen(registry, strings, 'c_tutorial', {}, (yes) => answers.push(yes)).key(press('Enter'));
    expect(answers).toEqual([true]);
  });
});
