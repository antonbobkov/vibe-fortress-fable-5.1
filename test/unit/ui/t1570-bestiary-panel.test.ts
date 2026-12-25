/** T-1570: `panels.md` § Animals, *Bestiary*: the third tab's list, its entries, its keys, and that it scrolls. */
import { describe, expect, it } from 'vitest';
import '@app/graphics-kit';
import { FLAT_TEST_SPEC } from '@app/headless';
import { C } from '@core/components';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { TileIndex } from '@core/types';
import type { AnimalsReader } from '@systems/animals';
import type { GreatBeastRow } from '@systems/threats/beast-schedule';
import { AnimalsPanel, drawAnimalsPanel } from '@ui/panels/animals';
import { besideAWolf, bestiaryRows } from '@ui/panels/bestiary';
import type { PanelContext } from '@ui/panels/context';
import { TestWorld } from '../../scenarios/test-world';
import { beastState, Z } from '../../scenarios/beast-arena';
import { fgOfText, hexOf, registry, strings, surface, theme } from './ui-fixture';

const HILLS = { ...FLAT_TEST_SPEC, biome: 'temperate_hills', peril: 3, traits: [] };
const world = (seed: string, spec: typeof HILLS = HILLS): TestWorld => new TestWorld({ seed, world: 'flat-test', embark: 'none', spec } as never);

function shown(w: TestWorld, choose?: string, rows = 60, mode: 'glyphs' | 'graphics' = 'glyphs'): { text: string; lines: string[]; s: ReturnType<typeof surface>; panel: AnimalsPanel; ctx: PanelContext; at: TileIndex[] } {
  const at: TileIndex[] = [];
  const ctx = { readers: w.readers, registry, strings, submit: () => {}, focusOn: (t: TileIndex) => at.push(t), look: () => {}, openPanel: () => {} } as unknown as PanelContext;
  const panel = new AnimalsPanel();
  panel.tab = 2;
  const list = bestiaryRows(ctx);
  if (choose !== undefined) panel.bestiary.list.selected = list.findIndex((l) => 'kind' in l && l.kind.species === choose);
  const s = surface(36, rows);
  s.mode = mode;
  drawAnimalsPanel(s, { col: 0, row: 0, cols: 36, rows }, panel, ctx);
  const lines = s.lines().map((l) => l.trimEnd());
  return { text: lines.join(' ').replace(/\s+/g, ' '), lines, s, panel, ctx, at };
}

describe('T-1570 the Bestiary tab', () => {
  it('the region\'s kinds by temper, the great beasts it can send, and how many are known', () => {
    const w = world('t1570-tab');
    w.spawnCreature('deer', w.index(40, 40, Z), 'wild');
    w.step(60);
    const { lines, s } = shown(w, 'deer');
    const total = w.readers.of<AnimalsReader>('08').bestiary().length;
    expect(lines[0]).toMatch(/^ \[1\] Tame \(0\) {2}\[2\] Wild \(\d+\)$/);
    expect(lines[1]).toMatch(new RegExp(`^ \\[3\\] Bestiary {2}\\d+ of ${total} known$`));
    expect(lines[2]).toBe(' Animals         Temper      Seen');
    const row = (name: string): number => lines.findIndex((l) => l.slice(3).startsWith(name));
    expect(lines[row('deer')]).toMatch(/timid {7}Y1$/);
    // Aggressive before timid; never seen, a whole row dim, and a temper seen in its colour.
    expect(row('bear')).toBeLessThan(row('deer'));
    expect(lines[row('bear')]).toMatch(/aggressive {2}-$/);
    expect(fgOfText(s, row('bear'), 'aggressive')).toBe(hexOf(theme.dim));
    const beasts = registry.derived<readonly GreatBeastRow[]>('greatBeasts').filter((b) => b.biomes.includes('temperate_hills') && b.peril <= 3);
    const head = lines.findIndex((l) => l.startsWith(' Great beasts'));
    expect(lines.slice(head + 1, head + 1 + beasts.length).map((l) => l.slice(3, 17).trim())).toEqual(beasts.map((b) => registry.table<{ id: string; name: string }>('creatures').byId(b.species)!.name));
    expect(lines[row('hill giant')]).toMatch(/3 days {6}-$/);
    expect(fgOfText(s, row('hill giant'), '3 days')).toBe(hexOf(theme.text));
    expect(shown(world('t1570-quiet', { ...HILLS, peril: 0 })).text).not.toContain('Great beasts');
  });

  it('an entry says what was learned: a line and "Not seen yet." first, then its counts and what it gives', () => {
    const w = world('t1570-entry');
    expect(shown(w, 'bear').text).toContain('bear · aggressive Attacks dwarves on sight. Not seen yet.');
    w.spawnCreature('bear', w.index(40, 40, Z), 'wild');
    w.step(60);
    const seen = shown(w, 'bear').text;
    expect(seen).toContain('First seen 1 Spring, Y1. Beside a wolf: four times the size, hits twice as hard, some armour, flees later.');
    expect(seen).not.toContain('Gives');
    w.game.world.emit({ type: 'ButcheryDone', workshopId: 0, species: 'bear', yields: {} });
    w.game.world.emit({ type: 'CreatureCaged', creatureId: w.game.world.entities.with(C.Wild).find((id) => w.game.world.entities.get(id, C.Creature)?.species === registry.table('creatures').index('bear')), cageItemId: 0 } as never);
    w.step(2);
    const known = shown(w, 'bear').text;
    expect(known).toMatch(/Y1\. Caged 1\. /);
    expect(known).toMatch(/Gives \d+ meat, 2 hide, \d+ bone, \d+ fat, a skull\./);
    const table = registry.table<Parameters<typeof besideAWolf>[1]>('creatures');
    expect(besideAWolf(strings, table.byId('magpie')!, table.byId('wolf')!)).toBe('Beside a wolf: tiny, does not bite, no armour, flees at a scratch.');
  });

  it('a great beast: its aim and stay at once, how to be rid of it once warned of, and its visits', () => {
    const w = world('t1570-beast');
    const before = shown(w, 'hoard_drake').text;
    expect(before).toContain('hoard drake · stays 3 days It takes gold, silver');
    expect(before).toContain('Leaves if nobody fights it.');
    expect(before).not.toMatch(/if killed|Crossbows/);
    beastState(w).beasts = { nextTick: Number.MAX_SAFE_INTEGER, visits: [{ species: 'hoard_drake', tick: 4 * DAYS_PER_YEAR * TICKS_PER_DAY, outcome: 'left', took: [{ what: 'animal', id: 'goat', count: 3 }] }] };
    const { text, lines } = shown(w, 'hoard_drake');
    expect(text).toContain('Crossbows reach it.');
    expect(text).toMatch(/Leaves, if killed: 4 wyrmscale, 1 drake's heart, what it carried\./);
    expect(text).toContain('Spring, Y5: left. It took 3 goats.');
    expect(lines.find((l) => l.slice(3).startsWith('hoard drake'))).toMatch(/3 days {6}Y5$/);
  });

  it('Enter goes to the nearest one in sight, the arrows pass over the heads, and a long list scrolls with a bar', () => {
    const w = world('t1570-keys');
    w.build('hearth', w.index(20, 20, Z), 'granite');
    w.spawnCreature('elk', w.index(60, 60, Z), 'wild');
    const near = w.spawnCreature('elk', w.index(30, 24, Z), 'wild');
    w.step(60);
    const { panel, ctx, at } = shown(w, 'elk');
    expect(panel.goTo(ctx)).toBe(true);
    const p = w.game.world.entities.get(near, C.Position)!;
    expect(at).toEqual([w.index(p.x, p.y, p.z)]);
    panel.bestiary.list.selected = 0;
    const kinds = bestiaryRows(ctx);
    for (let k = 0; k < kinds.length; k += 1) panel.move(1, ctx);
    expect(panel.bestiary.chosen(kinds)?.beast).toBeDefined();
    for (let k = 0; k < kinds.length; k += 1) panel.move(-1, ctx);
    expect(panel.bestiary.list.selected).toBe(1);
    for (const mode of ['glyphs', 'graphics'] as const) {
      const short = shown(w, 'elk', 24, mode);
      expect(short.lines.some((l) => l.endsWith('█'))).toBe(true);
      expect(short.lines.at(-1)).toContain('[Enter] go to it');
      expect(shown(w, 'elk', 60, mode).lines.some((l) => l.endsWith('█'))).toBe(false);
    }
  });
});
