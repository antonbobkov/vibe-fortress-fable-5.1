import { describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import type { ImmigrationReader } from '@systems/immigration/reader';
import { drawPopulationPanel, eligibilityText } from '@ui/panels/population';
import { press, strings, surface } from './ui-fixture';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';

describe('T-M7-05 population panel', () => {
  it('edits the population cap with plus and minus without changing game speed', async () => {
    const game = new Game({ canvas: new MockCanvas(), seed: 'm7-population-key', registry: loadContent(),
      createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
    await game.start({ embark: 'default' });
    game.fortress.openPanel('population');
    const immigration = game.host.readers.of<ImmigrationReader>('21');
    const before = immigration.cap();
    const speed = game.host.speed();
    expect(game.fortress.key(press('+'))).toBe(true);
    game.host.step(1);
    expect(immigration.cap()).toBe(before + 1);
    expect(game.host.speed()).toBe(speed);
    expect(game.fortress.key(press('-'))).toBe(true);
    game.host.step(1);
    expect(immigration.cap()).toBe(before);
    expect(game.host.speed()).toBe(speed);
    const s = surface(36, 12);
    drawPopulationPanel(s, { col: 0, row: 0, cols: 36, rows: 12 }, game.fortress.ctx);
    s.hitAt(13, 1)?.action();
    game.host.step(1);
    expect(immigration.cap()).toBe(before + 1);
    s.hitAt(6, 1)?.action();
    game.host.step(1);
    expect(immigration.cap()).toBe(before);
  });

  it('explains current eligibility reasons', () => {
    expect(eligibilityText([], strings)).toBe('Eligible: yes');
    expect(eligibilityText(['cap'], strings)).toBe('Immigration paused by cap');
    expect(eligibilityText(['spirit'], strings)).toBe('Eligible: no · hall spirit below 55');
  });

  it('says a hall below a founding party calls its kin (play-test 32)', () => {
    expect(eligibilityText([], strings, false, 6)).toBe('Eligible: yes · below 7 dwarves, kin come whatever the spirit');
    expect(eligibilityText([], strings, false, 7)).toBe('Eligible: yes');
    // The cousins and a held-back wave keep their own words.
    expect(eligibilityText([], strings, true, 6)).toBe('Eligible: yes · the cousins are coming');
    expect(eligibilityText(['winter'], strings, false, 6)).toBe('Eligible: no · winter pass closed');
  });
});
