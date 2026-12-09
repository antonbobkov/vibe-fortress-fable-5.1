/**
 * T-987: the creature view's skill pips, body outline and paper doll in graphics mode (24 §
 * Graphical interface › Graphical layouts). A skill's levels are a bar of pips under its line, its
 * level number and tier in the line's words and its progress in the tooltip; the creature's body
 * plan is a figure at the right of the Health section, each part toned by its hit points, the
 * section's lines narrower by it; what the creature holds and wears is a paper doll by slot, each
 * icon named in its tooltip and opening its item as the name's link does. Glyph mode records none.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { C } from '@core/components';
import { SKILL_MAX_LEVEL } from '@core/constants';
import type { EntityId } from '@core/types';
import { bodyPartTone } from '@ui/graphical/body-outline';
import type { LookTarget } from '@ui/panels/look-links';
import { drawCreatureView, LookScroll } from '@ui/panels/look';
import { BODY_OUTLINE_ROWS, DOLL_SLOTS, dollSlots, SKILL_PIP_COLS, SKILL_PIP_INDENT } from '@ui/panels/look-dwarf';
import type { Surface } from '@ui/surface';
import type { UiMark } from '@ui/ui-marks';
import { MockCanvas, mockCanvasFactory } from '../../render/canvas-mock';
import { surface } from '../ui-fixture';
import { dressDwarf, firstAnimal } from './t960-creature-setup';

let game: Game;
let dwarf: EntityId = 0;
let animal: EntityId = 0;
const armed: Record<string, EntityId> = {};

const COLS = 36;
const ROWS = 160;

function draw(id: EntityId, mode: 'glyphs' | 'graphics', open?: (target: LookTarget) => void, cols = COLS): Surface {
  const s = surface(cols, ROWS);
  s.mode = mode;
  const ctx = game.fortress.ctx;
  drawCreatureView(s, { col: 0, row: 0, cols, rows: ROWS }, ctx.readers, ctx.registry, ctx.strings, id, ctx.readers.entities.get(id, C.Position)?.z ?? 0, new LookScroll(), null, open);
  return s;
}

function of<K extends UiMark['kind']>(s: Surface, kind: K): Extract<UiMark, { kind: K }>[] {
  return s.marks.filter((m): m is Extract<UiMark, { kind: K }> => m.kind === kind);
}

describe('T-987 the creature view\'s pictures in graphics mode', () => {
  beforeAll(async () => {
    game = new Game({ canvas: new MockCanvas(), seed: 't960-gui-dwarf', registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
    await game.start({ embark: 'default' });
    dwarf = dressDwarf(game);
    animal = firstAnimal(game);
    // An axe, a shield and a helm, so the doll has a hand, a shield and a head.
    const world = game.host.world;
    const registry = game.fortress.ctx.registry;
    const p = world.entities.get(dwarf, C.Position);
    const equip = world.entities.get(dwarf, C.Equipment);
    if (p === undefined || equip === undefined) throw new Error('no dwarf');
    const iron = registry.table('materials').index('iron');
    for (const id of ['axe', 'shield', 'helm']) armed[id] = world.services.spawn.item(registry.table('items').index(id), iron, game.host.readers.map.index(p.x, p.y, p.z));
    equip.weapon = armed['axe'] as EntityId;
    equip.shield = armed['shield'] as EntityId;
    equip.armor.head = armed['helm'] as EntityId;
  });

  it('records no pips, outline or doll in glyph mode', () => {
    const s = draw(dwarf, 'glyphs', () => {});
    expect(of(s, 'body')).toEqual([]);
    expect(s.marks.filter((m) => m.kind === 'bar' && m.pips !== undefined)).toEqual([]);
    expect(of(s, 'icon')).toEqual([]);
  });

  it("draws each skill's levels as pips under its line, the level and tier in its words and the progress in its tooltip", () => {
    const s = draw(dwarf, 'graphics');
    const lines = s.lines();
    const pips = s.marks.filter((m): m is Extract<UiMark, { kind: 'bar' }> => m.kind === 'bar' && m.pips !== undefined);
    expect(pips.length).toBeGreaterThanOrEqual(3);
    const dwarves = game.host.readers.of<{ skill(id: EntityId, sid: string): number; skillTier(id: EntityId, sid: string): string }>('10');
    const skills = game.fortress.ctx.registry.table<{ id: string; name: string }>('skills');
    for (const m of pips) {
      expect(m).toMatchObject({ tone: 'skill', pips: SKILL_MAX_LEVEL, max: SKILL_MAX_LEVEL, rect: { col: 1 + SKILL_PIP_INDENT, cols: SKILL_PIP_COLS, rows: 1 } });
      // The line above names the skill, its level and its tier; the pips' cells are blank.
      const above = lines[m.rect.row - 1] ?? '';
      const skill = skills.ids().find((sid) => above.trimStart().startsWith(`${skills.byId(sid)?.name ?? ''} `) && dwarves.skill(dwarf, sid) > 0);
      if (skill === undefined) throw new Error(`no skill on "${above}"`);
      const level = dwarves.skill(dwarf, skill);
      expect(above).toContain(`${level} (${dwarves.skillTier(dwarf, skill)})`);
      expect(Math.floor(m.value)).toBe(level);
      expect((lines[m.rect.row] ?? '').slice(m.rect.col, m.rect.col + m.rect.cols).trim()).toBe('');
      const tip = s.tooltipAt(m.rect.col, m.rect.row)?.text ?? '';
      expect(tip).toContain(`${level} (${dwarves.skillTier(dwarf, skill)})`);
      if (level < SKILL_MAX_LEVEL) expect(tip).toContain(`${Math.floor((m.value - level) * 100)}% of the way to level ${level + 1}`);
    }
    // The setup put three skills a quarter, a half and three quarters of the way.
    expect(pips.some((m) => m.value % 1 > 0)).toBe(true);
  });

  it('draws the body outline at the right of the Health section, row by row, each part by its hit points', () => {
    const s = draw(dwarf, 'graphics');
    const body = of(s, 'body');
    expect(body.length).toBe(BODY_OUTLINE_ROWS);
    const first = body[0] as Extract<UiMark, { kind: 'body' }>;
    const lines = s.lines();
    expect(lines[first.rect.row]?.trimStart().startsWith('Health:')).toBe(true);
    expect(first.plan).toBe('humanoid');
    body.forEach((m, k) => {
      expect(m.at).toBe(k);
      expect(m.of).toBe(BODY_OUTLINE_ROWS);
      expect(m.rect).toEqual({ col: first.rect.col, row: first.rect.row + k, cols: first.rect.cols, rows: 1 });
      // The section's words stop a blank short of it.
      expect((lines[m.rect.row] ?? '').slice(m.rect.col - 1, m.rect.col + m.rect.cols).trim()).toBe('');
      expect(s.tooltipAt(m.rect.col, m.rect.row)?.text).toContain('left arm');
    });
    expect(first.rect.col + first.rect.cols).toBe(COLS - 1);
    const parts = game.host.world.entities.get(dwarf, C.Body)?.parts ?? [];
    expect(first.parts.map((p) => p?.hp)).toEqual(parts.map((p) => p.hp));
    // The wounded arm is red, a whole part green.
    expect(first.parts.some((p) => p !== null && p.hp < p.max / 2)).toBe(true);
    // An animal's outline is its own plan's.
    const dog = of(draw(animal, 'graphics'), 'body')[0];
    expect(dog?.plan).toBe('quadruped');
  });

  it('tones a part green while whole, amber at half, red below', () => {
    const theme = { good: 0x00ff00, alert: 0xffaa00, bad: 0xff0000 } as Parameters<typeof bodyPartTone>[0];
    expect(bodyPartTone(theme, { hp: 36, max: 36, destroyed: false })).toBe(0x00ff00);
    expect(bodyPartTone(theme, { hp: 18, max: 36, destroyed: false })).toBe(0xffaa00);
    expect(bodyPartTone(theme, { hp: 11, max: 36, destroyed: false })).toBe(0xff0000);
  });

  it('has no outline where the widest line of the section leaves no room for it', () => {
    expect(of(draw(dwarf, 'graphics', undefined, 26), 'body')).toEqual([]);
  });

  it('lays out what the dwarf holds and wears by slot, each icon named in its tooltip and opening its item', () => {
    const opened: LookTarget[] = [];
    const s = draw(dwarf, 'graphics', (target) => opened.push(target));
    const lines = s.lines();
    const ctx = game.fortress.ctx;
    const icons = of(s, 'icon').filter((m) => m.sprite.startsWith('item:'));
    const slots = dollSlots(ctx.readers, ctx.registry, dwarf, [...Object.values(armed), ...Object.values(game.host.world.entities.get(dwarf, C.Equipment)?.clothing ?? {}).filter((id) => id !== 0)]);
    expect(slots.hand).toEqual([armed['axe']]);
    expect(slots.shield).toEqual([armed['shield']]);
    expect(slots.head).toEqual([armed['helm']]);
    expect(slots.body.length).toBeGreaterThan(0);
    // Every slot's name is on the doll, the empty ones too.
    for (const slot of DOLL_SLOTS) expect(lines.some((line) => line.includes(ctx.strings.get(`ui.look.gear.${slot}`)))).toBe(true);
    const empty = of(s, 'icon').filter((m) => m.sprite.startsWith('icon:slot/'));
    expect(empty.map((m) => m.sprite)).toContain('icon:slot/arms');
    for (const item of Object.values(armed)) {
      const icon = icons.find((m) => s.hitAt(m.rect.col, m.rect.row) !== null && (() => {
        const before = opened.length;
        s.hitAt(m.rect.col, m.rect.row)?.action();
        const hit = opened[before];
        return hit?.kind === 'item' && hit.id === item;
      })());
      expect(icon, `item ${item}`).toBeDefined();
      const tip = s.tooltipAt(icon?.rect.col ?? 0, icon?.rect.row ?? 0)?.text ?? '';
      expect(tip.startsWith('iron ')).toBe(true);
      // The slot's name follows its sockets on the row.
      const row = lines[icon?.rect.row ?? 0] ?? '';
      const slot = (Object.keys(slots) as (keyof typeof slots)[]).find((k) => slots[k].includes(item)) ?? 'hand';
      expect(row).toContain(ctx.strings.get(`ui.look.gear.${slot}`));
    }
    // Without a way to open, the icons take no click (as the names' links take none).
    const quiet = draw(dwarf, 'graphics');
    for (const m of of(quiet, 'icon').filter((icon) => icon.sprite.startsWith('item:'))) expect(quiet.hitAt(m.rect.col, m.rect.row)).toBeNull();
  });
});
