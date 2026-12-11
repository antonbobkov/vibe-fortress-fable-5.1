/**
 * T-993: in graphics mode the immigrants' line puts each named newcomer's portrait before its name
 * (24 § Graphical interface › Portraits), on the log strip's card, in the Log panel and on the
 * feed's card over the map; a counted wave shows none, and glyph mode draws exactly what it drew.
 * The line keeps the newcomers it names (`LogLine.named`), saved with it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EntityId } from '@core/types';
import { AnnouncementLog, type LogLine } from '@ui/announcements';
import { NotificationFeed } from '@ui/graphical/feed';
import type { PortraitContext } from '@ui/graphical/portraits';
import { drawLogPanel, drawLogStrip } from '@ui/panels/log';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { defaultUiState, fromSaved, toSaved } from '@ui/ui-state';
import { TestWorld } from '../../../scenarios/test-world';
import { strings, surface } from '../ui-fixture';

const Z = FLAT_TEST_SURFACE_Z;
const NBSP = ' ';

function wave(seed: string, n: number): { w: TestWorld; ctx: PortraitContext; ids: EntityId[]; line: LogLine } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const log = new AnnouncementLog(strings, w.game.registry);
  log.register(w.game.world.registrations.announcements);
  const ids = Array.from({ length: n }, (_, k) => w.spawnDwarf({ at: w.index(10 + 2 * k, 20, Z) }));
  const done = log.announce({ type: 'ImmigrantsArrived', ids, count: n, children: 0, guaranteed: true } as unknown as GameEvent, w.readers, 1);
  if (done === null) throw new Error('no line');
  return { w, ctx: { readers: w.readers, registry: w.game.registry }, ids, line: done.line };
}

function portraits(s: Surface): Extract<UiMark, { kind: 'portrait' }>[] {
  return s.marks.filter((m): m is Extract<UiMark, { kind: 'portrait' }> => m.kind === 'portrait');
}

function graphics(cols: number, rows: number): Surface {
  const s = surface(cols, rows);
  s.mode = 'graphics';
  return s;
}

/** A row's text without its portrait cells (a glyph and a no-break space each, read back as a space). */
function withoutPortraits(text: string, glyph: string): string {
  return text.split(`${glyph}${NBSP}`).join('').split(`${glyph} `).join('');
}

function nameOf(w: TestWorld, id: EntityId): string {
  return w.game.world.entities.get(id, C.Creature)?.name ?? '';
}

const DWARF_GLYPH = (w: TestWorld): string => Array.from(w.game.registry.table<{ id: string; glyph?: string }>('creatures').byId('dwarf')?.glyph ?? '?')[0] ?? '?';

describe('T-993 the immigrants line shows the newcomers\' portraits', () => {
  it('keeps the newcomers it names, in order, and saves them with the line', () => {
    const { ids, line } = wave('t993-named', 3);
    expect(line.named).toEqual(ids);
    const saved = toSaved(defaultUiState(Z), [line]);
    expect(saved.logTail[0]?.named).toEqual(ids);
    const back = fromSaved(defaultUiState(Z), JSON.parse(JSON.stringify(saved)) as typeof saved);
    expect(back[0]?.named).toEqual(ids);
  });

  it('on the strip: one portrait per newcomer, each in the cell before its name; the words are the glyph line\'s', () => {
    const { w, ctx, ids, line } = wave('t993-strip', 3);
    const s = graphics(200, 1);
    drawLogStrip(s, { col: 0, row: 0, cols: 200, rows: 1 }, [line], null, false, strings, undefined, ctx);
    const marks = portraits(s);
    expect(marks.map((m) => m.creature)).toEqual(ids);
    const row = Array.from(s.lines()[0] ?? '');
    for (const m of marks) {
      const name = Array.from(nameOf(w, m.creature));
      expect(row.slice(m.rect.col + 2, m.rect.col + 2 + name.length).join('')).toBe(name.join(''));
      expect(m.rect).toMatchObject({ row: 0, cols: 1, rows: 1 });
    }
    // Recorded after the card, so the portraits are drawn over it.
    expect(s.marks.findIndex((m) => m.kind === 'card')).toBeLessThan(s.marks.indexOf(marks[0] as UiMark));
    const glyph = surface(200, 1);
    drawLogStrip(glyph, { col: 0, row: 0, cols: 200, rows: 1 }, [line], null, false, strings, undefined, ctx);
    expect(portraits(glyph)).toEqual([]);
    expect(glyph.marks).toEqual([]);
    expect(withoutPortraits(s.lines()[0] ?? '', DWARF_GLYPH(w)).slice(1).trimEnd()).toBe((glyph.lines()[0] ?? '').slice(1).trimEnd());
    // Glyph mode draws what it drew before the portraits.
    const before = surface(200, 1);
    drawLogStrip(before, { col: 0, row: 0, cols: 200, rows: 1 }, [line], null, false, strings);
    expect(glyph.lines()).toEqual(before.lines());
  });

  it('in the Log panel and on the feed\'s card, wrapped, one portrait per newcomer; none in glyph mode', () => {
    const { w, ctx, ids, line } = wave('t993-panel', 4);
    const s = graphics(36, 20);
    drawLogPanel(s, { col: 0, row: 0, cols: 36, rows: 20 }, [line], 0, strings, 1, () => {}, undefined, undefined, ctx);
    expect(portraits(s).map((m) => m.creature)).toEqual(ids);
    const glyph = surface(36, 20);
    drawLogPanel(glyph, { col: 0, row: 0, cols: 36, rows: 20 }, [line], 0, strings, 1, () => {}, undefined, undefined, ctx);
    expect(portraits(glyph)).toEqual([]);
    // The first cell is the card's icon in graphics mode, a blank in glyph mode.
    const words = (lines: readonly string[]): string => lines.map((l) => withoutPortraits(Array.from(l).slice(1).join(''), DWARF_GLYPH(w))).join(' ').split(/\s+/).filter((x) => x !== '').join(' ');
    expect(words(s.lines())).toBe(words(glyph.lines()));

    const feed = new NotificationFeed();
    const map = { col: 0, row: 0, cols: 80, rows: 30 };
    const f = graphics(80, 30);
    feed.draw(f, map, [], 0, strings, ctx);
    feed.draw(f, map, [line], 1, strings, ctx);
    expect(portraits(f).map((m) => m.creature)).toEqual(ids);
  });

  it('a counted wave names nobody and shows no portrait', () => {
    const { ctx, line } = wave('t993-counted', 6);
    expect(line.named).toBeUndefined();
    const s = graphics(200, 1);
    drawLogStrip(s, { col: 0, row: 0, cols: 200, rows: 1 }, [line], null, false, strings, undefined, ctx);
    expect(portraits(s)).toEqual([]);
  });
});
