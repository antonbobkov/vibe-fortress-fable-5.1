/**
 * T-1697: the tutorial runs until the hearth is lit (`ui-screens/menus-and-world.md` § Tutorial).
 * The last three steps wait for the thing to stand, the box shrinking to one line meanwhile, and a
 * tutorial followed to the letter by the keyboard ends at a lit hearth.
 */
// Graphics mode's code from the start, so a switch to graphics is made at once (graphical-mode.md § Loading).
import '@app/graphics-kit';
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import { SaveManager } from '@app/save-manager';
import { SettingsStore } from '@app/settings-store';
import { MemoryStorage } from '@platform/storage';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import type { JobsReader } from '@systems/jobs';
import type { WorkshopsReader } from '@systems/workshops';
import { TUTORIAL_BOX_COLS, TUTORIAL_LOGS } from '@ui/constants';
import { Keymap } from '@ui/keymap';
import { Tutorial, tutorialWait, type TutorialFacts, type TutorialStep } from '@ui/tutorial';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { keymap, press, registry, strings, surface } from './ui-fixture';

const steps = registry.derived<readonly TutorialStep[]>('tutorial');

function game(): Game {
  return new Game({ canvas: new MockCanvas(), seed: 't1697', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1,
    width: 1920, height: 1080, settingsStore: new SettingsStore(new MemoryStorage()), saves: new SaveManager(new MemoryStorage()) });
}

/** Facts of the last three steps; the others' are not read by them. */
function late(over: Partial<{ logs: number; chop: number; stand: number; placed: number; door: boolean; hearth: ReturnType<TutorialFacts['hearth']>; speed: 0 | 1 }>): TutorialFacts {
  return {
    speed: over.speed ?? 1, logs: () => over.logs ?? 5, chopDesignations: () => over.chop ?? 0,
    beds: () => ({ stand: over.stand ?? 0, placed: over.placed ?? 0 }), doorWanted: () => over.door ?? false, hearth: () => over.hearth ?? null,
  } as unknown as TutorialFacts;
}

const at = (id: string): Tutorial => {
  const t = new Tutorial(steps, strings, new Keymap(keymap.bindings));
  t.index = steps.findIndex((s) => s.id === id);
  return t;
};

describe('T-1697 the last three steps wait for the thing to stand', () => {
  it('trees: the box shrinks once trees are marked in the step, and the step ends at TUTORIAL_LOGS logs', () => {
    const t = at('trees');
    // A workshop placed over a tree had marked one already: the step's text still shows.
    expect(t.update(late({ chop: 1 }))).toBe(0);
    expect(t.text()).toContain('Beds, barrels and the hearth take wood.');
    t.update(late({ chop: 9, logs: 7 }));
    expect(t.text()).toBe(`Trees are being felled: wood 7 of ${TUTORIAL_LOGS}.`);
    t.update(late({ chop: 9, logs: 7, speed: 0 }));
    expect(t.text()).toBe('Time stands still: [Space] runs it.');
    // Every marked tree is down and the logs are too few: the text comes back.
    t.update(late({ chop: 1, logs: 10 }));
    expect(t.text()).toContain('Beds, barrels and the hearth take wood.');
    expect(t.update(late({ logs: TUTORIAL_LOGS }))).toBe(1);
    expect(t.step?.id).toBe('beds');
  });

  it('beds and hearth: ordered is not done; the last box comes with the lit hearth, and a skipped hearth is not said to burn', () => {
    const t = at('beds');
    expect(t.update(late({ placed: 1 }))).toBe(0);
    expect(t.text()).toBe('The bedroom is being made.');
    t.update(late({ placed: 1, door: true }));
    expect(t.text()).toBe('It wants a door: [o] in Zones orders it.');
    t.update(late({ placed: 1, door: true, speed: 0 }));
    expect(t.text(), 'paused too: it is still to be ordered').toBe('It wants a door: [o] in Zones orders it.');
    expect(t.update(late({ stand: 1 }))).toBe(1);
    expect(t.text()).toContain('Now the heart of the hall.');
    t.update(late({ stand: 1, hearth: 'blocks' }));
    expect(t.text()).toBe('Waits for 3 blocks from the mason.');
    const s = surface(80, 40);
    t.draw(s, { col: 0, row: 0, cols: 60, rows: 30 }, () => null);
    expect(t.boxRect?.rows, 'its title, one line, its buttons and its foot').toBe(4);
    expect(t.update(late({ hearth: 'lit' }))).toBe(1);
    expect(t.done).toBe(true);
    expect(t.text()).toContain('The hearth is lit. This is a deepholm now');
    const skipped = at('hearth');
    skipped.skip();
    expect(skipped.text()).not.toContain('hearth is lit');
  });

  it('every waiting line fits the box on one line', () => {
    for (const [check, wait] of [['trees_felled', late({ chop: 3, logs: 11 })], ['trees_felled', late({ chop: 3, speed: 0 })], ['beds_stand', late({ placed: 1 })], ['beds_stand', late({ placed: 1, door: true })],
      ...(['order', 'stone', 'blocks', 'log', 'building'] as const).map((hearth) => ['hearth_lit', late({ hearth })] as const)] as const) {
      const key = tutorialWait(check, wait, {});
      expect(key).not.toBeNull();
      expect(strings.get(key as string, { n: 11, of: TUTORIAL_LOGS }).length, key as string).toBeLessThanOrEqual(TUTORIAL_BOX_COLS - 4);
    }
  });
});

describe('T-1697 the tutorial, followed to the letter', () => {
  it('ends with a lit hearth, and asks for no first dig beside its own', async () => {
    const g = game();
    await g.startTutorial();
    g.render();
    const map = g.host.readers.map;
    const buildings = g.host.readers.of<BuildingsReader>('14');
    // The checks run on input or twice a second of the player's clock: a stretch of game time here is read at its end.
    const looked = g as unknown as { tutorialCheckedAt: number };
    const step = (): string | null | undefined => g.tutorialState()?.step;
    const keys = (...ks: (string | { shift: string })[]): void => { for (const k of ks) { g.handleKey(typeof k === 'string' ? press(k) : press(k.shift, { shift: true })); g.render(); } };
    const close = (): void => { while (g.ui.panel !== null) keys('Esc'); };
    const type = (word: string): void => keys(...word.split(''));
    const goto = (x: number, y: number): void => {
      if (g.ui.cursor === null) keys('→');
      for (let guard = 0; guard < 300; guard += 1) {
        const c = g.ui.cursor as { x: number; y: number };
        if (c.x === x && c.y === y) return;
        keys(c.x !== x ? (x > c.x ? '→' : '←') : (y > c.y ? '↓' : '↑'));
      }
      throw new Error(`the cursor did not reach ${x},${y}`);
    };
    const box = (x: number, y: number, w: number, h: number): void => { goto(x, y); keys('Enter'); goto(x + w - 1, y + h - 1); keys('Enter'); };
    const z = g.ui.z;
    const kind = (x: number, y: number, level = z): TileKind => map.kindAt(map.index(x, y, level));
    const every = (x: number, y: number, w: number, h: number, ok: (x: number, y: number) => boolean): boolean => {
      for (let b = 0; b < h; b += 1) for (let a = 0; a < w; a += 1) if (!ok(x + a, y + b)) return false;
      return true;
    };
    const run = (ticks: number): void => { for (let k = 0; k < ticks; k += 50) { g.host.step(50); g.host.setSpeed(1); } looked.tutorialCheckedAt = 0; g.render(); };

    // 1 to 3: move the view, down and up; a tile, then a dwarf; run faster, and pause.
    keys('↓', '↑', '<', '>');
    expect(step()).toBe('look');
    const dwarf = map.unpack(g.host.headless.movement.tileOf(g.host.readers.of<{ list(): number[] }>('10').list()[0] as number));
    keys('k');
    goto(dwarf.x + 4, dwarf.y);
    goto(dwarf.x, dwarf.y);
    expect(step()).toBe('speed');
    keys('Esc', 'Space', '+', 'Space');
    expect(step()).toBe('dig');
    expect(g.fortress.log.lines.some((line) => line.text.includes('Designate a place to dig'))).toBe(false);

    // 4 and 5: a passage one tile wide and three long into the grey beside open ground, five by five behind it (T-1791),
    // and a shaft four levels down in the room's corner.
    const open = (x: number, y: number): boolean => kind(x, y) === TileKind.Floor;
    // The site is always the same one (TUTORIAL_WORLD_SEED): the grey west of the wagon, beside open ground.
    const room = { x: 34, y: 55 };
    const passage = { x: 39, y: 57 };
    expect(every(passage.x, passage.y - 1, 3, 3, (x, y) => kind(x, y) === TileKind.Wall)).toBe(true);
    expect(every(room.x, room.y, 5, 5, (x, y) => !open(x, y))).toBe(true);
    keys('d');
    box(passage.x, passage.y, 3, 1);
    expect(step(), 'the passage alone').toBe('dig');
    box(room.x, room.y, 5, 5);
    expect(step()).toBe('stairs');
    keys('w');
    goto(room.x + 4, room.y + 4);
    keys('Enter', '<', '<', '<', '<', 'Enter');
    expect(step()).toBe('stockpile');

    // 6 and 7: a stockpile that takes everything, the mason's workshop, and a room at the shaft's foot.
    keys('>', '>', '>', '>', 'z', 's');
    const free = (x: number, y: number): boolean => { const i = map.index(x, y, z); return buildings.zoneTileQualifies('stockpile', i) && buildings.at(i) === 0; };
    const pile = Array.from({ length: 30 * 24 }, (_, k) => ({ x: 34 + (k % 30), y: 40 + Math.floor(k / 30) })).find((p) => Array.from({ length: 60 }, (_, k) => free(p.x + (k % 10), p.y + Math.floor(k / 10))).filter(Boolean).length >= 50) as { x: number; y: number };
    box(pile.x, pile.y, 10, 6);
    keys('p', '↑', 'Enter');
    expect(step()).toBe('workshop');
    keys('Esc', 'Esc', 'b', 'w', '↓', '↓', 'Enter');
    goto(35, 37);
    keys('Enter');
    expect(step()).toBe('study');
    keys('Esc', 'Esc', 'Esc', 'd', '<', '<', '<', '<');
    box(room.x + 1, room.y + 1, 6, 6);
    keys('Esc');

    // 8 to 12: the craftsdwarf's trials, two orders of blocks, a sown plot, a labor, a save.
    keys('o', 'n'); type('craftsdwarf'); keys('Enter');
    expect(step()).toBe('order');
    keys('n'); type('blocks'); keys('+', 'Enter');
    expect(step()).toBe('farm');
    expect(g.host.readers.of<WorkshopsReader>('12').allOrders()).toHaveLength(2);
    keys('z', '>', '>', '>', '>', 'f');
    box(41, 36, 3, 3);
    keys('Enter', '↓', 'Enter');
    expect(step()).toBe('labors');
    // As the step says: all but mining and chopping are on, and the column it names is in the panel as it opens.
    const labors = registry.table('labors').ids();
    const jobs = g.host.readers.of<JobsReader>('11');
    const crew = g.host.readers.of<DwarvesReader>('10').list();
    expect(labors.filter((id) => !crew.every((d) => jobs.laborEnabled(d, id)))).toEqual(['mining', 'woodcutting']);
    keys('l');
    expect(g.textRows().some((row) => row.includes(' But '))).toBe(true);
    keys({ shift: 'A' }, { shift: 'A' });
    expect(step()).toBe('save');
    keys('F5');
    for (let k = 0; k < 100 && step() === 'save'; k += 1) { await new Promise((resolve) => setTimeout(resolve, 20)); looked.tutorialCheckedAt = 0; g.render(); }
    expect(step()).toBe('trees');

    // 13: trees until the bar reads Wood 12.
    close();
    keys('d', 't');
    box(44, 46, 11, 9);
    close();
    for (let k = 0; k < 40 && step() === 'trees'; k += 1) run(100);
    expect(step()).toBe('beds');

    // 14: the bedroom tool: a box of two by two in the rock beside the first room, a tile of rock between (T-1892), and its door.
    for (let k = 0; k < 20 && !every(room.x, room.y, 5, 3, open); k += 1) run(100);
    const pick = (label: string): void => {
      for (let k = 0; k < 40; k += 1) { if (g.fortress.build.current(g.fortress.ctx)?.id === label) break; keys('↓'); }
      keys('Enter');
    };
    keys('z', 'b');
    box(room.x - 3, room.y + 1, 2, 2);
    g.host.step(1);
    expect(buildings.roomPlans()).toHaveLength(1);
    // Its door opens into the first room, not on the slope as near on its other side.
    expect(buildings.roomPlans()[0]!.pieces.find((piece) => piece.buildingType === 'door')?.origin).toBe(map.index(room.x - 1, room.y + 1, z));
    looked.tutorialCheckedAt = 0;
    g.host.setSpeed(1);
    g.render();
    expect(g.textRows().join('\n')).toContain('It wants a door: [o] in Zones orders it.');
    keys('o');
    g.host.step(1);
    close();
    looked.tutorialCheckedAt = 0;
    g.host.setSpeed(1);
    g.render();
    expect(g.textRows().join('\n')).toContain('The bedroom is being made.');
    for (let k = 0; k < 40 && step() === 'beds'; k += 1) run(100);
    expect(step()).toBe('hearth');
    // T-1892: no hint has broken into the lesson; they wait for its end.
    const hints = (): string[] => g.fortress.log.lines.map((line) => line.text).filter((text) => text.startsWith('☼'));
    expect(hints()).toEqual([]);
    expect(g.ui.hintHold).not.toBeNull();

    // 15: the hearth, and time.
    keys('b', 's'); pick('hearth');
    goto(room.x + 2, room.y + 3); keys('Enter');
    close();
    for (let k = 0; k < 200 && step() === 'hearth'; k += 1) run(100);
    expect(step()).toBeNull();
    expect(buildings.get(buildings.hearth())?.state).toBe('built');
    run(TICKS_PER_DAY);
    expect(hints().length, 'one a day after it').toBeGreaterThan(0);
    // T-1892: who has followed the lesson has a bedroom with its walls and its door.
    const [bedroom] = buildings.zonesOfType('bedroom');
    for (let k = 0; k < 40 && buildings.roomScore(bedroom!)?.enclosed !== true; k += 1) run(100);
    expect(buildings.roomScore(bedroom!)).toMatchObject({ enclosed: true, requirementsMet: true });
    expect(g.host.readers.calendar.dayOfSeason, 'within the first ten days').toBeLessThanOrEqual(10);
    g.render();
    expect(g.textRows().join('\n')).toContain('Tutorial · done');
    // T-1791: the door the last box speaks of can be hung in the passage, and nowhere in the room.
    const door = (x: number, y: number): number => buildings.ghost('door', map.index(x, y, z), 0).bad.length;
    expect(door(passage.x + 1, passage.y)).toBe(0);
    expect(door(room.x + 1, room.y + 2)).toBe(1);
  }, 240_000);
});
