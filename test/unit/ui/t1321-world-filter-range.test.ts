/**
 * T-1321: on the world map's filter panel a click on a range row's `[-]` lowers its bound by one and a
 * click on its `[+]` raises it; a click elsewhere on the row only selects it; and one site "matches"
 * (`ui-screens/menus-and-world.md` § World map).
 */

import { describe, expect, it, vi } from 'vitest';
import { WORLD_SIZE_SMALL } from '@core/constants';
import { WorldMapCompositor } from '@render/world-map';
import { generate, type WorldMap } from '@systems/worldgen';
import { WorldMapScreen } from '@ui/screens/world_map';
import { keymap, palette, press, registry, strings, surface } from './ui-fixture';

const compositor = new WorldMapCompositor(registry, palette);
const world: WorldMap = generate('t1321', WORLD_SIZE_SMALL, registry);

function filterOpen(): { screen: WorldMapScreen; draw: () => ReturnType<typeof surface> } {
  const screen = new WorldMapScreen(world, { embark: vi.fn(), back: vi.fn() }, keymap, strings, compositor, registry);
  screen.key(press('f'));
  const draw = (): ReturnType<typeof surface> => {
    const s = surface(80, 45);
    screen.draw(s);
    return s;
  };
  return { screen, draw };
}

/** The cell of `text` on the row that starts with `row`, on the drawn surface. */
function cellOf(s: ReturnType<typeof surface>, row: string, text: string): { col: number; row: number } {
  const lines = s.lines();
  for (let r = 0; r < lines.length; r += 1) {
    const line = lines[r] as string;
    const at = line.indexOf(row);
    if (at < 0) continue;
    const c = line.indexOf(text, at);
    if (c >= 0) return { col: c + 1, row: r };
  }
  throw new Error(`no "${row}" row with "${text}"`);
}

describe('T-1321 the world filter range rows step by their [-] and [+]', () => {
  it('a click on [-] of Peril max lowers it by one; on [+] raises it; on its name only selects it', () => {
    const { screen, draw } = filterOpen();
    const before = screen.filter.peril[1];
    expect(before).toBeGreaterThan(0);
    let s = draw();
    let at = cellOf(s, 'Peril max', '[-]');
    s.hitAt(at.col, at.row)?.action();
    expect(screen.filter.peril[1]).toBe(before - 1);
    s = draw();
    at = cellOf(s, 'Peril max', '[+]');
    s.hitAt(at.col, at.row)?.action();
    expect(screen.filter.peril[1]).toBe(before);
    // A click on the row's words selects it and changes nothing.
    s = draw();
    at = cellOf(s, 'Peril max', 'Peril');
    s.hitAt(at.col, at.row)?.action();
    expect(screen.filter.peril[1]).toBe(before);
    const rows = screen.filterRows();
    expect(rows[screen.filterList.selected]?.text.startsWith('Peril max')).toBe(true);
    // The keyboard's adjust keys still step the selected row.
    screen.key(press('-'));
    expect(screen.filter.peril[1]).toBe(before - 1);
  });

  it('says "1 site matches" for one site and "N sites match" for more', () => {
    expect(strings.get('ui.worldmap.filter_matches', { n: 1 })).toBe('1 site matches');
    expect(strings.get('ui.worldmap.filter_matches', { n: 12 })).toBe('12 sites match');
  });
});
