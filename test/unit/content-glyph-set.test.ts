/**
 * T-851: every map glyph a content row names is in the glyph set (`glyphs-and-colors.md` § Glyph
 * set: CP437 and the content extras). The map's compositor resolves glyphs without the UI's
 * aliases and draws `?` for one outside the set, so `content:check` fails on it.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { applyGenerated } from '@content/generate';
import { rawTables } from '@content/loader';

const { glyphSetIssues } = await import(new URL('../../scripts/lib/glyph-set.mjs', import.meta.url).href) as {
  glyphSetIssues(data: Record<string, unknown>): string[];
};

const root = fileURLToPath(new URL('../..', import.meta.url));

type Rows = ({ id: string } & Record<string, unknown>)[];

/** Every table as the loader sees it, after the generated rows. */
function tables(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const data = JSON.parse(JSON.stringify({ ...rawTables(), ...overrides })) as Record<string, unknown>;
  applyGenerated(data);
  return data;
}

/** A copy of a table's rows with one row's field replaced. */
function withField(table: string, id: string, field: string, value: unknown): Rows {
  return (JSON.parse(JSON.stringify(rawTables()[table])) as Rows).map((r) => (r.id === id ? { ...r, [field]: value } : r));
}

describe('T-851 content glyphs are in the glyph set', () => {
  it('the committed tables have none outside it', () => {
    expect(glyphSetIssues(tables())).toEqual([]);
  });

  it('the burst rune, the blocks, soap, salve and the splint draw CP437 glyphs', () => {
    const items = rawTables()['items'] as Rows;
    const glyph = (id: string): unknown => items.find((r) => r.id === id)?.glyph;
    for (const id of ['burst_rune', 'stone_block', 'wood_block', 'soap', 'salve']) expect(glyph(id)).toBe('■');
    expect(glyph('splint')).toBe('║');
  });

  it('names an item, a building, a creature, a plant and a pattern row whose glyph is outside it', () => {
    const issues = glyphSetIssues(tables({
      items: withField('items', 'burst_rune', 'glyph', '▪'),
      buildings: withField('buildings', 'bed', 'glyph', '‖'),
      creatures: withField('creatures', 'dwarf', 'glyph', '☃'),
      plants: withField('plants', 'barley', 'glyph', '✿'),
      patterns: withField('patterns', 'mason', 'rows', ['•▪•', '▪┼▪', '•▪•']),
    }));
    expect(issues.some((m) => m.startsWith('items[burst_rune].glyph: "▪" (U+25AA)'))).toBe(true);
    expect(issues.some((m) => m.startsWith('buildings[bed].glyph: "‖" (U+2016)'))).toBe(true);
    expect(issues.some((m) => m.startsWith('creatures[dwarf].glyph: "☃"'))).toBe(true);
    expect(issues.some((m) => m.startsWith('plants[barley].glyph: "✿"'))).toBe(true);
    expect(issues.filter((m) => m.startsWith('patterns[mason].rows: "▪"'))).toHaveLength(4);
    expect(issues).toHaveLength(8);
  });

  it('accepts a glyph the content extras carry', () => {
    const extras = rawTables()['glyphs'] as { index: number; char: string; codePoint: number }[];
    const items = withField('items', 'burst_rune', 'glyph', '▪');
    expect(glyphSetIssues(tables({ items }))).toHaveLength(1);
    const glyphs = [...extras, { index: 280, char: '▪', codePoint: 0x25aa }];
    expect(glyphSetIssues(tables({ items, glyphs }))).toEqual([]);
  });

  it('content:check exits non-zero and names the row', () => {
    const dir = mkdtempSync(join(tmpdir(), 'deepholm-glyphs-'));
    const file = join(dir, 'broken.json');
    try {
      writeFileSync(file, JSON.stringify({ items: withField('items', 'soap', 'glyph', '▪') }), 'utf8');
      const res = spawnSync('node', [join(root, 'scripts/content-check.mjs'), '--fixture', file], { cwd: root, encoding: 'utf8', shell: false });
      expect(res.status).not.toBe(0);
      expect(`${res.stdout ?? ''}${res.stderr ?? ''}`).toContain('items[soap].glyph: "▪" (U+25AA) is not in the glyph set');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
