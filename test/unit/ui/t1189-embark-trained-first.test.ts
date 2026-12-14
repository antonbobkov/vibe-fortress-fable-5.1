/**
 * T-1189: on the embark screen's Dwarves tab the selected dwarf's trained skills lead the skill list
 * (highest first, then A to Z), a rule titled "Untrained" follows them, then the untrained skills A
 * to Z (`ui-screens/embark.md`). The cursor stays on its skill when the order changes under it, and
 * the find works over both groups. Glyph mode here; graphics mode in the `gui-embark` golden and
 * the last case.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { EmbarkScreen } from '@ui/screens/embark';
import { keymap, press, registry, strings, surface } from './ui-fixture';

function screen(): EmbarkScreen {
  return new EmbarkScreen(registry, 't1189-embark', { name: 'Greenhollow', peril: 0, tempC: 12 }, { embark: () => {}, back: () => {} }, keymap, strings);
}

function lines(s: EmbarkScreen, cols = 100, rows = 45): string[] {
  const surf = surface(cols, rows);
  s.draw(surf);
  return surf.lines();
}

/** The skill rows drawn on the detail, top to bottom, by name; the rule as `---`. */
function drawnSkills(s: EmbarkScreen, cols = 100, rows = 45): string[] {
  const out: string[] = [];
  const names = new Set(s.skillRows.map((r) => r.name));
  let started = false;
  for (const line of lines(s, cols, rows)) {
    const detail = line.slice(32);
    if (detail.includes('── Skills (')) {
      started = true;
      continue;
    }
    if (!started) continue;
    if (detail.includes('Untrained')) {
      out.push('---');
      continue;
    }
    const name = /^(?:[▶►] | {2})([A-Z][a-z ]+?)\s+\[-\]/.exec(detail)?.[1];
    if (name !== undefined && names.has(name)) out.push(name);
  }
  return out;
}

const level = (s: EmbarkScreen, id: string): number => s.session.party[s.party.selected]?.skills[id] ?? 0;

describe('T-1189 the trained skills lead the embark skill list', () => {
  it('lists the trained skills highest first, then A to Z, a rule, then the untrained A to Z', () => {
    const s = screen();
    const { rows, trained } = s.skillGroups();
    expect(trained).toBeGreaterThan(0);
    const head = rows.slice(0, trained);
    const tail = rows.slice(trained);
    for (const row of head) expect(level(s, row.id)).toBeGreaterThan(0);
    for (const row of tail) expect(level(s, row.id)).toBe(0);
    for (let k = 1; k < head.length; k += 1) {
      const a = head[k - 1]!;
      const b = head[k]!;
      expect(level(s, a.id) > level(s, b.id) || (level(s, a.id) === level(s, b.id) && a.name.localeCompare(b.name) < 0), `${a.name} before ${b.name}`).toBe(true);
    }
    expect(tail.map((r) => r.name)).toEqual([...tail.map((r) => r.name)].sort((a, b) => a.localeCompare(b)));
    // As drawn: the trained skills, the rule, then the untrained, at 80 columns too.
    for (const [cols, height] of [[100, 60], [80, 60]] as const) {
      const drawn = drawnSkills(s, cols, height);
      expect(drawn.slice(0, trained + 1)).toEqual([...head.map((r) => r.name), '---']);
      expect(drawn.slice(trained + 1, trained + 4)).toEqual(tail.slice(0, 3).map((r) => r.name));
    }
  });

  it('a skill given its first point moves up into the trained group with the cursor on it, and back down at zero', () => {
    const s = screen();
    // Make room: clear the dwarf's lowest trained skill.
    const { rows, trained } = s.skillGroups();
    const lowest = rows[trained - 1]!;
    s.key(press('Tab'));
    expect(s.focus).toBe('skills');
    for (let k = 0; k < trained - 1; k += 1) s.key(press('↓'));
    expect(s.visibleSkills()[s.skills.selected]?.id).toBe(lowest.id);
    s.key(press('0'));
    expect(level(s, lowest.id)).toBe(0);
    // The cursor followed it down into the untrained group.
    expect(s.visibleSkills()[s.skills.selected]?.id).toBe(lowest.id);
    expect(s.skills.selected).toBeGreaterThanOrEqual(s.skillGroups().trained);
    // An untrained skill near the end of the list: given a point, it moves up and the cursor with it.
    const target = s.skillGroups().rows.at(-1)!;
    s.skills.selected = s.skillGroups().rows.length - 1;
    s.key(press('+'));
    expect(level(s, target.id)).toBe(1);
    const groups = s.skillGroups();
    expect(groups.rows.findIndex((r) => r.id === target.id)).toBeLessThan(groups.trained);
    expect(s.visibleSkills()[s.skills.selected]?.id).toBe(target.id);
    expect(lines(s).join('\n')).toMatch(new RegExp(`[▶►] ${target.name}`));
  });

  it('the cursor stays on its skill when another dwarf is selected', () => {
    const s = screen();
    s.key(press('Tab'));
    const target = s.skillGroups().rows.at(-1)!;
    s.skills.selected = s.skillGroups().rows.length - 1;
    s.key(press('Tab', { shift: true }));
    expect(s.focus).toBe('party');
    s.key(press('↓'));
    expect(s.party.selected).toBe(1);
    expect(s.visibleSkills()[s.skills.selected]?.id).toBe(target.id);
  });

  it('the find keeps working over both groups, each in its order', () => {
    const s = screen();
    const { rows, trained } = s.skillGroups();
    const trainedOne = rows[0]!;
    const untrainedOne = rows[trained]!;
    s.key(press('/'));
    // A word in neither name finds nothing; a letter in both keeps the trained first.
    for (const ch of untrainedOne.name.slice(0, 3)) s.key(press(ch));
    expect(s.visibleSkills().some((r) => r.id === untrainedOne.id)).toBe(true);
    s.key(press('Esc'));
    s.key(press('/'));
    for (const ch of trainedOne.name.slice(0, 3)) s.key(press(ch));
    expect(s.visibleSkills()[0]?.id).toBe(trainedOne.id);
    // Every match of a one-letter find: the trained matches first, then the untrained.
    s.key(press('Esc'));
    s.key(press('/'));
    s.key(press('a'));
    const found = s.skillGroups();
    expect(found.rows.slice(0, found.trained).every((r) => level(s, r.id) > 0)).toBe(true);
    expect(found.rows.slice(found.trained).every((r) => level(s, r.id) === 0)).toBe(true);
  });

  it('a dwarf with no skills lists them A to Z with no rule', () => {
    const s = screen();
    const d = s.session.party[0]!;
    for (const skill of Object.keys(d.skills)) s.session.apply({ type: 'SetSkill', dwarf: 0, skill, level: 0 });
    expect(s.skillGroups().trained).toBe(0);
    expect(drawnSkills(s, 100, 60)).not.toContain('---');
  });

  it('the wheel scrolls past the rule and keeps the selection on a skill in view', () => {
    const s = screen();
    s.key(press('Tab'));
    const before = drawnSkills(s, 100, 30);
    expect(before).toContain('---');
    for (let k = 0; k < 10; k += 1) s.wheel({ col: 50, row: 20, dy: 1, shift: false, ctrl: false, alt: false, meta: false });
    const after = drawnSkills(s, 100, 30);
    expect(after.at(-1)).toBe(s.skillGroups().rows.at(-1)?.name);
    const selected = s.visibleSkills()[s.skills.selected];
    expect(selected).toBeDefined();
    expect(after).toContain(selected!.name);
  });

  it('a click on an untrained skill\'s [+] moves the cursor with it into the trained group, in view', () => {
    const s = screen();
    s.key(press('Tab'));
    s.key(press('0'));
    const last = s.skillGroups().rows.at(-1)!;
    for (let k = 0; k < 10; k += 1) s.wheel({ col: 50, row: 20, dy: 1, shift: false, ctrl: false, alt: false, meta: false });
    const surf = surface(100, 30);
    s.draw(surf);
    const row = surf.lines().findIndex((line) => line.slice(32).includes(last.name));
    expect(row).toBeGreaterThan(0);
    const col = surf.lines()[row]!.indexOf('[+]') + 1;
    s.pointerDown({ col, row, button: 0, shift: false, ctrl: false, alt: false, meta: false });
    expect(level(s, last.id)).toBe(1);
    expect(s.visibleSkills()[s.skills.selected]?.id).toBe(last.id);
    expect(drawnSkills(s, 100, 30)).toContain(last.name);
  });

  it('testing mode orders its every-skill list the same way', () => {
    const s = screen();
    s.toggleTesting();
    expect(s.testing).toBe(true);
    const { rows, trained } = s.skillGroups();
    expect(rows).toHaveLength(s.skillRows.length);
    expect(rows.slice(0, trained).every((r) => level(s, r.id) > 0)).toBe(true);
    expect(drawnSkills(s, 100, 80)).toContain('---');
  });

  it('graphics mode draws the rule as a frame between the groups', () => {
    const s = screen();
    const surf = surface(100, 45);
    surf.mode = 'graphics';
    s.draw(surf);
    const rule = surf.lines().findIndex((line) => line.includes('Untrained'));
    expect(rule).toBeGreaterThan(0);
    expect(surf.marks.some((m) => m.kind === 'frame' && 'rect' in m && m.rect.row === rule)).toBe(true);
  });
});
