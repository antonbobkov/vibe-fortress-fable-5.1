/** T-1598, 10 § The Thane's whim: the hearth hall counts as the dining hall, the line says what is in the way, and the first winter's last resort is work alone. */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import { TileFlag } from '@core/map3d';
import type { DwarvesReader } from '@systems/dwarves';
import { whimFacts, whimsToDraw } from '@systems/dwarves/whims';
import { BuildTool, drawBuildPanel } from '@ui/panels/build';
import type { PanelContext } from '@ui/panels/context';
import { whimLine } from '@ui/panels/units';
import { TestWorld } from '../../scenarios/test-world';
import { strings, surface } from '../ui/ui-fixture';

const Z = 25;
const FINE = 2;

/** A Thane and a hearth in a stone hall, zoned a hearth hall or not. */
function hall(seed: string, zoned = true, startTick = 0): { w: TestWorld; thane: EntityId } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', ...(startTick === 0 ? {} : { startTick }) });
  w.digRoom(10, 10, Z, 14, 8);
  for (let y = 9; y <= 18; y += 1) for (let x = 9; x <= 24; x += 1) w.discover(w.index(x, y, Z));
  const thane = w.spawnDwarf({ at: w.index(12, 16, Z), name: 'Ketil Ironvein' });
  expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' })).toEqual({ ok: true });
  w.build('hearth', w.index(17, 13, Z), 'granite');
  if (zoned) w.zone('hearth_hall', Array.from({ length: 14 * 8 }, (_, k) => w.index(10 + (k % 14), 10 + Math.floor(k / 14), Z)));
  w.step(3);
  return { w, thane };
}

function piece(w: TestWorld, type: string, material: string, at: readonly [number, number], quality = FINE): EntityId {
  const tile = w.index(at[0], at[1], Z);
  const item = w.spawnItem(type, material, tile);
  w.game.world.entities.add(item, C.Item, { ...w.game.world.entities.get(item, C.Item)!, quality });
  return w.build(type, tile, material, 0, item);
}

const view = (w: TestWorld) => w.readers.of<DwarvesReader>('10').whim()!;
const context = (w: TestWorld): PanelContext => ({ readers: w.readers, registry: w.game.registry, strings } as PanelContext);
const line = (w: TestWorld): string => whimLine(context(w), view(w)).replace(/\u00a0/g, ' ');

describe('T-1598 a fine table and chair in the dining hall', () => {
  it('by the hearth they meet the wish, in a hall zoned and in one that is only the hearth\'s square', () => {
    for (const zoned of [true, false]) {
      const { w } = hall(`t1598-hearth-${zoned}`, zoned);
      w.dwarves.whim = { id: 'whim_fine_furniture', setTick: 0 };
      piece(w, 'table', 'yew', [16, 12]);
      w.step(TICKS_PER_HOUR);
      expect(view(w)).toMatchObject({ have: 0, met: false });
      expect(line(w)).toContain('The fine table is in place, the fine chair is not.');
      piece(w, 'chair', 'oak', [18, 12], 1);
      expect(view(w)).toMatchObject({ have: 0, met: false });
      piece(w, 'chair', 'oak', [16, 14]);
      w.step(TICKS_PER_HOUR + 1);
      expect(w.events('WhimJudged')).toEqual([expect.objectContaining({ whimId: 'whim_fine_furniture', met: true })]);
    }
  });

  it('a lantern by the hearth is a lantern in the dining hall', () => {
    const { w } = hall('t1598-lantern');
    w.dwarves.whim = { id: 'whim_lantern', setTick: 0 };
    w.build('lantern', w.index(16, 12, Z), 'glass');
    expect(view(w)).toMatchObject({ have: 1, met: true });
  });

  it('the line names the piece that stands where it does not count, and the piece in stock that is the fine one; so does the build list', () => {
    const { w } = hall('t1598-line');
    w.dwarves.whim = { id: 'whim_fine_furniture', setTick: 0 };
    w.digRoom(40, 10, Z, 4, 4);
    for (let y = 9; y <= 14; y += 1) for (let x = 39; x <= 44; x += 1) w.discover(w.index(x, y, Z));
    piece(w, 'table', 'yew', [41, 11]);
    for (const [material, quality] of [['oak', 1], ['oak', 1], ['ash', FINE]] as const) {
      const id = w.spawnItem('chair', material, w.index(12, 12, Z));
      w.game.world.entities.add(id, C.Item, { ...w.game.world.entities.get(id, C.Item)!, quality });
    }
    expect(line(w)).toMatch(/0 of 1 in place, not yet\. Not counted: a fine yew table at \(41,11,z25\), outside the dining hall and the hearth's room\. Take it apart to place it there\. In stock to place: a fine ash chair\. \[p\] places it\.$/);
    const tool = new BuildTool();
    tool.choose('f');
    tool.list.selected = tool.rows(context(w)).findIndex((r) => r.id === 'chair');
    tool.arm(context(w));
    const shown = (): string => { const s = surface(36, 60); drawBuildPanel(s, { col: 0, row: 0, cols: 36, rows: 60 }, tool, context(w)); return s.lines().join('\n'); };
    expect(shown()).toContain('Best of these: a fine ash chair.');
    tool.cycleMaterial(context(w));
    expect(shown()).not.toContain('Best of these');
  });
});

describe('T-1598 the first winter\'s wish when none of its rows is possible', () => {
  it('is a smooth bedroom for the Thane, met by work alone; with no such bedroom there is no wish', () => {
    const { w, thane } = hall('t1598-last', true, 84 * TICKS_PER_DAY);
    for (let y = 9; y <= 18; y += 1) for (let x = 9; x <= 24; x += 1) w.map.setFlag(w.index(x, y, Z), TileFlag.Smoothed, true);
    // A chair of each make at hand: the ordinary draw has rows, the first winter's takes none of them.
    w.spawnItem('statue', 'ivory', w.index(12, 12, Z));
    w.build('statue', w.index(20, 12, Z), 'granite');
    w.step(2);
    const draw = (first: boolean): string[] => whimsToDraw(w.readers, w.game.registry, whimFacts(w.readers.of<DwarvesReader>('10'), w.game.world.entities), thane, { winter: true, first }, { id: null, missed: false }).map((row) => row.id);
    expect(draw(true)).toEqual([]);
    expect(draw(false)).toContain('whim_ivory_statue');

    w.digRoom(40, 10, Z, 3, 3);
    for (let y = 9; y <= 13; y += 1) for (let x = 39; x <= 43; x += 1) w.discover(w.index(x, y, Z));
    const room = w.zone('bedroom', Array.from({ length: 9 }, (_, k) => w.index(40 + (k % 3), 10 + Math.floor(k / 3), Z)));
    w.build('bed', w.index(40, 10, Z), 'oak');
    expect(w.game.world.applyCommand({ type: 'AssignRoom', zoneId: room, dwarfId: thane })).toEqual({ ok: true });
    w.step(2);
    expect(draw(true)).toEqual(['whim_smooth_room']);
    expect(draw(false)).not.toContain('whim_smooth_room');
    w.dwarves.whim = { id: 'whim_smooth_room', setTick: w.tick };
    expect(line(w)).toMatch(/wishes for a smooth bedroom .* 0 of \d+ tiles smoothed, not yet\. Smooth its floor and walls with Designate \[d\]\.$/);
    for (let y = 9; y <= 13; y += 1) for (let x = 39; x <= 43; x += 1) w.map.setFlag(w.index(x, y, Z), TileFlag.Smoothed, true);
    w.step(TICKS_PER_HOUR + 1);
    expect(w.events('WhimJudged')).toEqual([expect.objectContaining({ whimId: 'whim_smooth_room', met: true })]);
  });
});
