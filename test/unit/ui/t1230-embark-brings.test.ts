/**
 * T-1230: while a new game studies (12 § Studies, `STUDIES_AT_EMBARK`), the embark screen says what
 * the party brings (`02` § Player-facing behavior, `ui-screens/embark.md`): beside a skill at
 * `CRAFT_KNOWN_LEVEL` that brings a workshop, "brings the …", below it "at 5: the …"; on the Dwarves
 * tab "The party brings" and its workshops; in the Presets menu what each preset brings. Not while
 * new games know everything, and not in testing mode. Graphics mode adds the workshops' pictures.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { bringsOf, startingWorkshops } from '@systems/workshops';
import { EmbarkScreen } from '@ui/screens/embark';
import { keymap, registry, strings, surface } from './ui-fixture';

const COLS = 120;
const ROWS = 67;

function screen(studies: boolean | undefined): EmbarkScreen {
  return new EmbarkScreen(registry, 't1230-embark', { name: 'Greenhollow', peril: 0, tempC: 12 },
    { embark: () => {}, back: () => {}, preset: 'balanced', ...(studies === undefined ? {} : { studies }) }, keymap, strings);
}

function lines(s: EmbarkScreen, mode: 'glyphs' | 'graphics' = 'glyphs'): { lines: string[]; surf: ReturnType<typeof surface> } {
  const surf = surface(COLS, ROWS);
  surf.mode = mode;
  s.draw(surf);
  return { lines: surf.lines(), surf };
}

/** Balanced's mason (masonry 5, mechanics 3) with mechanics raised to 5: the third skill cleared first. */
function masonAtMechanicsFive(s: EmbarkScreen): number {
  const dwarf = s.session.party.findIndex((d) => (d.skills.mechanics ?? 0) > 0);
  expect(dwarf).toBeGreaterThanOrEqual(0);
  const d = s.session.party[dwarf]!;
  for (const skill of Object.keys(d.skills)) if (skill !== 'masonry' && skill !== 'mechanics') s.apply({ type: 'SetSkill', dwarf, skill, level: 0 });
  expect(s.apply({ type: 'SetSkill', dwarf, skill: 'mechanics', level: 5 })).toBe(true);
  s.party.selected = dwarf;
  return dwarf;
}

const skillLine = (all: readonly string[], name: string): string => all.find((l) => new RegExp(`[▶ ] ${name} +\\[-\\]`).test(l.slice(32))) ?? '';

describe('T-1230 the embark screen says what the party brings', () => {
  it('reads what a craft brings from the content alone, and the four every hall starts with', () => {
    expect(bringsOf(registry, 'mechanics', 5)).toEqual(['mechanic']);
    expect(bringsOf(registry, 'mechanics', 4)).toEqual([]);
    expect([...bringsOf(registry, 'smelting', 5)].sort()).toEqual(['smelter', 'wood_furnace']);
    expect(bringsOf(registry, 'mining', 5)).toEqual([]);
    expect(startingWorkshops(registry)).toEqual(['carpenter', 'kitchen', 'mason', 'still']);
  });

  it('beside a skill at 5 that brings a workshop: "brings the …"; below 5: "at 5: the …"', () => {
    const s = screen(true);
    const before = lines(s).lines;
    masonAtMechanicsFive(s);
    const after = lines(s).lines;
    expect(skillLine(after, 'Mechanics')).toContain("brings the mechanic's workshop");
    expect(skillLine(after, 'Masonry')).not.toContain('brings');
    expect(skillLine(after, 'Animal training')).toContain('at 5: the kennel');
    expect(skillLine(after, 'Smelting')).toContain('at 5: the smelter and the wood furnace');
    expect(skillLine(after, 'Mining')).not.toContain('at 5');
    // The first dwarf's list before the edit: Mechanics untrained, so it would bring.
    expect(skillLine(before, 'Mechanics')).toContain("at 5: the mechanic's workshop");
  });

  it('the Dwarves tab lists what the party brings: Balanced nothing more, then the mason at mechanics 5', () => {
    const s = screen(true);
    const plain = lines(s).lines;
    const rule = plain.findIndex((l) => l.includes('The party brings'));
    expect(rule).toBeGreaterThan(0);
    expect(plain[rule + 1]).toContain('nothing more');
    // T-1496: under the party, wrapped to its list.
    const starts = plain.slice(rule + 2, rule + 7).map((l) => l.slice(0, 30).trim()).join(' ').trim();
    expect(starts).toContain("Every hall can build the carpenter's workshop, kitchen, mason's workshop and still.");
    expect(s.partyBrings()).toEqual([]);
    const dwarf = masonAtMechanicsFive(s);
    const name = s.session.party[dwarf]!.name;
    expect(s.partyBrings()).toEqual([{ workshop: 'mechanic', dwarves: [name] }]);
    const edited = lines(s).lines;
    const at = edited.findIndex((l) => l.includes('The party brings'));
    expect(edited[at + 1]!.slice(0, 30)).toContain("Mechanic's workshop");
    expect(edited[at + 2]!.slice(0, 30)).toContain(name);
    expect(edited.some((l) => l.includes('nothing more'))).toBe(false);
  });

  it('each preset in the Presets menu names what it brings; Balanced and Farmstead nothing', () => {
    const s = screen(true);
    const notes = Object.fromEntries(s.presetOptions().map((o) => [o.id, o.note]));
    expect(notes.balanced).toBeUndefined();
    expect(notes.farmstead).toBeUndefined();
    expect(notes.miner_s_guild).toBe("brings the mechanic's workshop, the smelter and the wood furnace");
    expect(notes.warband).toBe('brings the forge');
    s.togglePresets();
    const open = lines(s).lines;
    const guild = open.findIndex((l) => l.includes("Miner's Guild"));
    expect(open[guild + 1]).toContain("brings the mechanic's workshop, the smelter and the wood furnace");
    const warband = open.findIndex((l) => l.includes('Warband'));
    expect(open[warband + 1]).toContain('brings the forge');
  });

  it('says nothing of studies while new games know everything, or in testing mode', () => {
    for (const s of [screen(undefined), screen(false)]) {
      masonAtMechanicsFive(s);
      s.togglePresets();
      const all = lines(s).lines.join('\n');
      expect(all).not.toMatch(/brings|at 5:|Every hall/);
      expect(s.presetOptions().every((o) => o.note === undefined)).toBe(true);
    }
    const testing = screen(true);
    testing.toggleTesting();
    expect(testing.testing).toBe(true);
    expect(lines(testing).lines.join('\n')).not.toMatch(/brings|at 5:|Every hall/);
    expect(testing.presetOptions().every((o) => o.note === undefined)).toBe(true);
  });

  it('with studies off the screen draws as it did: the same cells as with no word of studies', () => {
    const off = lines(screen(false)).lines;
    const unset = lines(screen(undefined)).lines;
    expect(off).toEqual(unset);
  });

  it('graphics mode puts each workshop\'s picture before "brings", in the party section and in the presets menu', () => {
    const s = screen(true);
    masonAtMechanicsFive(s);
    const { lines: all, surf } = lines(s, 'graphics');
    const icons = surf.marks.filter((m) => m.kind === 'icon' && 'sprite' in m && m.sprite === 'building:mechanic');
    const mechanicsRow = all.findIndex((l) => /[▶ ] Mechanics +\[-\]/.test(l.slice(32)));
    const sectionRow = all.findIndex((l) => l.slice(2).startsWith("Mechanic's workshop"));
    const rows = icons.map((m) => ('rect' in m ? m.rect.row : -1));
    expect(rows).toContain(mechanicsRow);
    expect(rows).toContain(sectionRow);
    s.togglePresets();
    const open = lines(s, 'graphics');
    const guild = open.lines.findIndex((l) => l.includes("Miner's Guild"));
    const noteIcons = open.surf.marks.filter((m) => m.kind === 'icon' && 'rect' in m && m.rect.row === guild + 1).map((m) => ('sprite' in m ? m.sprite : ''));
    expect(noteIcons).toEqual(['building:mechanic', 'building:smelter', 'building:wood_furnace']);
  });
});
