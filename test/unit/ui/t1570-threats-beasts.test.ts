/** T-1570: `panels.md` § Threats: what comes, what is here, how often, and a quiet region. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SPEC } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { TileIndex } from '@core/types';
import type { PanelContext } from '@ui/panels/context';
import { hostileFields } from '@ui/panels/look-hostile';
import { drawThreatsPanel, ThreatsPanel } from '@ui/panels/threats';
import { beastComes, beastHall, beastState, Z } from '../../scenarios/beast-arena';
import { TestWorld } from '../../scenarios/test-world';
import { fgOfText, hexOf, registry, strings, surface, theme } from './ui-fixture';

/** What answers a hill giant, as the panel wraps it. */
const WAYS = ['   40 food and 40 drink laid out send it home. A trained squad in steel can', '   kill it: copper does not bite it, and iron hardly does.'];

function shown(w: TestWorld): { lines: string[]; fg: (text: string) => string | null } {
  const ctx = { readers: w.readers, registry, strings, submit: () => {}, focusOn: (_: TileIndex) => {}, look: () => {}, openPanel: () => {} } as unknown as PanelContext;
  const s = surface(80, 60);
  drawThreatsPanel(s, { col: 0, row: 0, cols: 80, rows: 60 }, new ThreatsPanel(), ctx);
  const lines = s.lines().map((l) => l.trimEnd());
  return { lines, fg: (text) => fgOfText(s, lines.findIndex((l) => l.includes(text)), text) };
}

describe('T-1570 the great beasts in the Threats panel', () => {
  it('coming: who, when and from where in yellow, its aim in white, that it leaves in the good colour', () => {
    const w = new TestWorld({ seed: 't1570-coming', world: 'flat-test', embark: 'none', spec: { ...FLAT_TEST_SPEC, biome: 'temperate_hills', peril: 2, traits: [] } } as never);
    w.step(1);
    beastState(w).beasts = { nextTick: Number.MAX_SAFE_INTEGER, coming: { species: 'hill_giant', edge: 's', arrivalTick: w.tick + 3 * TICKS_PER_DAY } };
    const { lines, fg } = shown(w);
    const at = lines.indexOf(' Coming in 3 days: a hill giant, from the south.');
    expect(lines[at - 1]).toBe(' Active: none');
    expect(lines.slice(at + 1, at + 5)).toEqual(['   It takes food, drink and animals left under the sky.', ...WAYS, '   It leaves in 3 days if nobody fights it.']);
    expect([fg('Coming'), fg('It takes'), fg('It leaves')]).toEqual([theme.alert, theme.text, theme.good].map(hexOf));
    const thieves = lines.findIndex((l) => l.startsWith(' Thieves from'));
    // Play-test 71: six thefts in a year, and nothing said what helps.
    expect(lines[thieves + 1]).toBe('   A dwarf sees a thief 6 tiles off, a trained dog 10. A locked door stops it.');
    expect(lines[thieves + 2]).toBe(' Great beasts from Spring, Y3');
    expect(lines[thieves + 3]).toMatch(/^ {3}hill giant, hoard drake/);
    expect(fg('hill giant, hoard')).toBe(hexOf(theme.dim));
  });

  it('here: when it goes; struck, that it may go sooner; hidden, that it is in the dark and not where', () => {
    const { w } = beastHall({ seed: 't1570-here', yard: 10 });
    const beast = beastComes(w, 'hill_giant');
    let p = shown(w);
    let at = p.lines.findIndex((l) => l.startsWith(' Active: hill giant, '));
    expect(p.lines.slice(at + 1, at + 5)).toEqual(['   It takes food, drink and animals left under the sky.', ...WAYS, '   It leaves in 2 days if nobody fights it.']);
    expect(p.fg('It leaves')).toBe(hexOf(theme.good));
    beast.party().beast!.engaged = w.tick;
    expect(shown(w).lines.slice(at + 1, at + 3)).toEqual(WAYS);
    expect(shown(w).lines[at + 3]).toBe('   It was struck. It leaves in 2 days, or when it is hurt enough.');
    delete beast.party().beast!.engaged;
    const h = w.game.world.entities.get(beast.id, C.Hostile)!;
    w.game.world.entities.add(beast.id, C.Hostile, { ...h, stealthed: true, spotted: false });
    p = shown(w);
    at = p.lines.indexOf(' Active: hill giant, somewhere in the dark');
    expect(at).toBeGreaterThan(0);
    expect(p.lines[at + 4]).toBe('   It leaves in 2 days if nobody fights it.');
    expect(p.lines).not.toContain(' Active: none');
  });

  it('a black hound away for the day: until when, for whom, and in nights', () => {
    const { w } = beastHall({ seed: 't1570-away', dwarves: 2, startTick: 57 * TICKS_PER_DAY + 19 * TICKS_PER_HOUR });
    const beast = beastComes(w, 'black_hound');
    const at = (text: string): string[] => { const { lines } = shown(w); const k = lines.indexOf(text); return k < 0 ? [] : lines.slice(k + 1, lines.findIndex((l, n) => n > k && l.includes('more nights')) + 1); };
    const name = w.game.world.entities.get(beast.party().beast!.marked!, C.Creature)!.name;
    expect(at(' Active: black hound, somewhere in the dark').join(' ').replace(/\s+/g, ' ')).toBe(` It comes for ${name}, from dusk to sunrise, and hunts nobody else who lets it be. It breaks no door: with ${name} behind a shut one each night it goes home hungry. Or kill it at the gate, where candles show it. ${name} is behind a shut door now. It leaves after 3 more nights.`);
    // Out of doors, where it could come at them.
    const marked = beast.party().beast!.marked!;
    const home = w.game.world.entities.get(marked, C.Position)!;
    w.game.world.services.movement!.teleport(marked, w.index(48, 44, Z) as TileIndex);
    expect(shown(w).lines).toContain(`   No shut door is between it and ${name} now.`);
    w.game.world.services.movement!.teleport(marked, w.index(home.x, home.y, home.z) as TileIndex);
    beast.party().beast!.under = w.index(2, 2, Z) as TileIndex;
    expect(at(' Active: black hound, gone until dusk').join(' ').replace(/\s+/g, ' ')).toContain(` It is nowhere to be seen by day, and will be back at dusk for ${name}. It breaks no door: with ${name} behind`);
    expect(shown(w).lines).not.toContain(' Active: none');
  });

  it('a quiet region is told in one sentence, with no row of what never comes', () => {
    const { lines, fg } = shown(new TestWorld({ seed: 't1570-quiet', world: 'flat-test', embark: 'none' }));
    const at = lines.findIndex((l) => l.startsWith(' A quiet region: no armed party'));
    expect(fg('A quiet region')).toBe(hexOf(theme.text));
    const text = lines.slice(at).join('\n');
    expect(text).toContain('\n Active: none\n Thieves: one, now and then.\n   A dwarf sees a thief 6 tiles off, a trained dog 10. A locked door stops it.\n Great beasts: none come to a quiet region.\n');
    expect(text).not.toMatch(/Raids|Sieges|Breakers|Ambushes|Bandits|Wealth and population/);
  });

  it('Look says what one that is let be does to people', () => {
    const state = (species: string, dwarves = 2): string => {
      const { w } = beastHall({ seed: `t1570-look-${species}`, dwarves });
      const beast = beastComes(w, species);
      const name = w.game.world.entities.get(beast.party().beast?.marked ?? 0, C.Creature)?.name ?? '';
      w.game.world.entities.get(beast.id, C.Hostile)!.stealthed = false;
      const state = hostileFields({ readers: w.readers, registry, strings, shown: () => true }, beast.id).find((f) => f.name === 'state')!;
      return state.value.map((v) => v.text).join('').replace(name === '' ? '-' : name, 'NAME');
    };
    expect(state('hill_giant')).toBe('lets everyone be while nobody strikes it');
    expect(state('rime_wyrm')).toBe('goes for whoever comes near it');
    expect(state('black_hound')).toBe('is after NAME, and lets the rest be while nobody strikes it');
  });
});
