/**
 * The log strip's long lines (play-test 61, seen on 2026-12-28): "Frida Oakhand (Thane) is shut in at (69,60,z9), with
 * no way home. Channel the floor at (67,64,z10), [d] [c]: it leaves a ramp to climb »" lost the end of its advice. An
 * alert wraps over the strip's rows as a hint does (`ui-screens/fortress-screen.md`).
 */
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import type { LogLine, Severity } from '@ui/announcements';
import { drawLogStrip } from '@ui/panels/log';
import { strings, surface } from './ui-fixture';

const line = (severity: Severity, text: string, over: Partial<LogLine> = {}): LogLine => ({ tick: 0, severity, text, count: 1, ...over });
const SHUT = strings.get('announce.no_way_home.one', { who: 'Frida Oakhand (Thane)', x: 69, y: 60, z: 9, out: strings.get('announce.no_way_home.out.channel', { x: 67, y: 64, z: 10 }) });
const shut = line('alert', SHUT, { focus: 5 });
const LONG = `${'The Thane wishes for a table in the dining hall. '.repeat(4)}So.`;

/** The strip at 1920 × 1080: 120 columns of glyphs, 137 in graphics mode. */
function strip(lines: readonly LogLine[], mode: 'glyphs' | 'graphics' = 'glyphs', pinned: LogLine | null = null) {
  const cols = mode === 'graphics' ? 137 : 120;
  const s = surface(cols, 3);
  if (mode === 'graphics') s.mode = 'graphics';
  const gone: LogLine[] = [];
  const pin = drawLogStrip(s, { col: 0, row: 0, cols, rows: 3 }, lines, pinned, false, strings, (l) => gone.push(l));
  return { s, rows: s.lines().map((l) => l.slice(1).trim()), gone, pin };
}

describe('the log strip shows the end of a long line', () => {
  it.each(['glyphs', 'graphics'] as const)('an alert is whole over two rows with a newer line under it (%s)', (mode) => {
    const { s, rows, gone } = strip([line('note', 'Older.'), shut, line('note', 'Newest.')], mode);
    expect(rows.slice(0, 2).join(' ')).toBe(`! ${SHUT}`);
    expect(rows[2]).toBe('Newest.');
    if (mode === 'graphics') for (const row of [0, 1]) s.hitAt(40, row)?.action();
    expect(gone).toEqual(mode === 'graphics' ? [shut, shut] : []);
  });

  it('newer lines keep their rows: an alert two back is the one cut', () => {
    const { rows } = strip([shut, line('alert', 'One.'), line('alert', 'Two.')]);
    expect(rows[0]).toMatch(/»$/);
    expect(rows.slice(1)).toEqual(['! One.', '! Two.']);
  });

  it('a long note wraps over an older note, and never over an older alert or a hint', () => {
    expect(strip([line('note', 'A.'), line('note', 'B.'), line('note', LONG)]).rows.join(' ')).toBe(`B. ${LONG}`);
    for (const kept of [line('alert', 'Kept.'), line('note', '☼ Kept.', { category: 'hint' })]) {
      const { rows } = strip([kept, line('note', 'B.'), line('note', LONG)]);
      expect(rows[0]).toContain('Kept.');
      expect(rows[1]).toBe('B.');
      expect(rows[2]).toMatch(/»$/);
    }
    // An alert that needs two rows is whole before the note under it.
    const { rows } = strip([shut, line('note', LONG)]);
    expect(rows.slice(0, 2).join(' ')).toBe(`! ${SHUT}`);
    expect(rows[2]).toMatch(/»$/);
  });

  it('the danger line the strip holds is whole over a newer hint and note, and gives a newer alert its row', () => {
    const danger = line('danger', SHUT);
    const hint = line('note', `☼ ${LONG}`, { category: 'hint' });
    const held = strip([danger, line('note', 'New.'), hint], 'glyphs', danger);
    expect(held.rows.slice(0, 2).join(' ')).toBe(`!! ${SHUT}`);
    expect(held.rows[2]).toMatch(/^☼ .*»$/);
    expect(held.pin).toEqual({ col: 0, row: 0, cols: 120, rows: 2 });
    const two = strip([danger, line('alert', 'One.'), line('note', LONG)], 'glyphs', danger);
    expect(two.rows.slice(0, 2).join(' ')).toBe(`!! ${SHUT}`);
    expect(two.rows[2]).toBe('! One.');
  });
});
