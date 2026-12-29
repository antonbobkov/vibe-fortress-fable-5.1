/**
 * T-1446 (play-tests 29 and 30): in Units the Thane's fine-furniture whim was cut at its eighth row,
 * "Fine work comes half the time at»", when the "Made at" list held a workshop not yet worked out
 * ("a carpenter's workshop, a forge (researched at the mason's workshop) or a mason's workshop"): the
 * skill sentence, the part that says why the whim fails, was the part lost. A whim of a quality now
 * names, of the workshops that make its item, only those of the maker the skill sentence names
 * (10 § The Thane's whim), and the line stays whole at 1920 x 1080 in both modes.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import type { Command } from '@core/commands';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '@core/constants';
import type { DwarvesReader, DwarvesSystem } from '@systems/dwarves';
import type { WorkshopsSystem } from '@systems/workshops';
import type { PanelContext } from '@ui/panels/context';
import { whimLine } from '@ui/panels/units';
import { TestWorld } from '../../scenarios/test-world';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { registry, strings } from './ui-fixture';

const save = readFileSync('test/fixtures/played-fortress.deepholm');

/**
 * The played fixture at 1920 x 1080 in `mode`, studying (so the forge, not yet worked out, says where
 * it is), its first dwarf the Thane wishing for a fine table and chair; Units open. The sidebar's lines.
 */
async function units(mode: 'glyphs' | 'graphics'): Promise<string[]> {
  const g = new Game({ canvas: new MockCanvas(), seed: `t1446-${mode}`, registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080 });
  g.changeSettings({ hints: false });
  if (mode === 'graphics') g.startDisplay('graphics');
  g.enterLoaded(await g.host.load(new Uint8Array(save)));
  expect(g.display).toBe(mode);
  const world = g.host.world;
  (world.scheduler.byId('12') as WorkshopsSystem).beginStudies();
  const dwarves = world.readers.of<DwarvesReader>('10');
  expect(world.applyCommand({ type: 'AssignTitle', dwarfId: dwarves.list()[0]!, title: 'thane' })).toEqual({ ok: true });
  (world.scheduler.byId('10') as DwarvesSystem).whim = { id: 'whim_fine_furniture', setTick: world.readers.calendar.tick };
  expect(dwarves.whim()).toMatchObject({ id: 'whim_fine_furniture', met: false });
  g.fortress.openPanel('units');
  g.render();
  const side = g.compositor.layout.sidebar;
  const s = g.uiSurface;
  if (side === null || s === null) throw new Error('no sidebar');
  return s.lines().slice(side.row, side.row + side.rows).map((line) => line.slice(side.col, side.col + side.cols));
}

/** The whim's rows as one text: from "The Thane wishes" to the row before the list's header. */
function whimText(lines: readonly string[]): string {
  const from = lines.findIndex((line) => line.includes('The Thane wishes'));
  const to = lines.findIndex((line, k) => k > from && /^\W*Name\s/.test(line.slice(1).trimStart()));
  expect(from).toBeGreaterThan(0);
  expect(to).toBeGreaterThan(from);
  return lines.slice(from, to).map((line) => line.slice(1).trim()).join(' ');
}

describe('T-1446 the Thane\'s whim line shows its skill sentence whole', () => {
  for (const mode of ['glyphs', 'graphics'] as const) {
    it(`at 1920 x 1080 in ${mode}: the maker's workshop, the skill level and the best maker's, uncut`, async () => {
      const text = whimText(await units(mode));
      expect(text).not.toContain('»');
      expect(text).toMatch(/not yet\. Made at a carpenter's workshop\. Fine work comes half the time at skill 7; your best carpenter has \d+\. \[o\] orders it from .+, your best carpenter\.$/);
    });
  }

  it('the workshops named are the named maker\'s: a mason best, the mason\'s workshop', () => {
    const SEASON = TICKS_PER_DAY * DAYS_PER_SEASON;
    const w = new TestWorld({ seed: 't1446-mason', world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick: SEASON - 5 });
    w.studies();
    const thane = w.spawnDwarf({ at: w.index(12, 16, 25), skills: { carpentry: 2 } });
    expect(w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' })).toEqual({ ok: true });
    w.spawnDwarf({ at: w.index(13, 16, 25), skills: { masonry: 6 } });
    w.dwarves.whim = { id: 'whim_fine_furniture', setTick: SEASON };
    const ctx = { readers: w.readers, registry: w.game.registry, strings,
      submit: (cmd: Command) => { w.game.world.applyCommand(cmd); }, focusOn: () => {}, look: () => {}, openPanel: () => {}, shiftClick: () => false } as PanelContext;
    const line = whimLine(ctx, w.readers.of<DwarvesReader>('10').whim()!);
    expect(line).toMatch(/not yet\. Made at a mason's workshop\. Fine work comes half the time at skill 7; your best mason has 6\.$/);
  });
});
