/**
 * T-1748 (play-test 52): the drawbridge's panel. The word [width] turned the height, nothing said which edge was the
 * hinge, and there was no word on what the bridge is for.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { TileKind } from '@core/map3d';
import type { BuildingsReader } from '@systems/buildings';
import { drawBuildPanel } from '@ui/panels/build';
import { computeLayout } from '@render/cellbuffer';
import { FortressScreen, type FortressHost } from '@ui/screens/fortress';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { keymap, press, strings, surface } from './ui-fixture';

describe('T-1748 the drawbridge', () => {
  it('the ghost says its hinge edge, and only that edge is at fault over a channel', () => {
    const w = new TestWorld({ seed: 't1748-ghost', world: 'flat-test', embark: 'none' });
    for (const x of [21, 22]) w.game.world.services.terrain.setKind(w.index(x, 20, Z), TileKind.Open, 0);
    const reader = w.readers.of<BuildingsReader>('14');
    // x 21 to 23: the channel under the west end, floor under the east one.
    const ghost = (orientation: number): ReturnType<BuildingsReader['ghost']> => reader.ghost('drawbridge', w.index(21, 20, Z), orientation, 3, 1);
    expect(ghost(0).hinge).toEqual({ side: 'w', tiles: [w.index(21, 20, Z)] });
    expect(ghost(0).reason).toBe('bad_placement');
    expect(ghost(2).hinge).toEqual({ side: 'e', tiles: [w.index(23, 20, Z)] });
    expect(ghost(2).reason).toBe(null);
  });

  it('[width] turns the width and [height] the height; the row under says the hinge, and the note is read whole', () => {
    const w = new TestWorld({ seed: 't1748-panel', world: 'flat-test', embark: 'none' });
    const layout = computeLayout(80, 42, true);
    const host: FortressHost = {
      readers: w.readers, registry: w.game.registry, ui: defaultUiState(Z), submit: (cmd) => w.submit(cmd), speed: () => 0, setSpeed: () => {}, pan: () => {},
      changeZ: () => {}, centerOn: () => {}, home: () => {}, zoom: () => {}, layout: () => layout, precondition: () => true,
      registeredPanels: () => w.game.world.registrations.panels, announcements: () => w.game.world.registrations.announcements, now: () => 1000,
    };
    const screen = new FortressScreen(host, keymap, strings);
    screen.key(press('b'));
    screen.key(press('M', { shift: true }));
    for (let k = screen.build.rows(screen.ctx).findIndex((r) => r.id === 'drawbridge'); k > 0; k -= 1) screen.key(press('ArrowDown'));
    screen.key(press('Enter'));
    const draw = (): { text: string; click(word: string): void } => {
      const s = surface(36, 60);
      drawBuildPanel(s, { col: 0, row: 0, cols: 36, rows: 60 }, screen.build, screen.ctx);
      const lines = s.lines();
      return { text: lines.join('\n'), click: (word) => {
        const row = lines.findIndex((l) => l.includes(word));
        s.hitAt((lines[row] as string).indexOf(word) + 1, row)?.action();
      } };
    };
    expect(draw().text).toContain('Size: 1 [width] x 1 [height]');
    draw().click('[width]');
    expect(draw().text).toContain('Size: 2 [width] x 1 [height]');
    draw().click('[height]');
    draw().click('[height]');
    expect(draw().text).toContain('Size: 2 [width] x 3 [height]');
    expect(draw().text).toContain('hinge on the west');
    screen.key(press('r'));
    expect(draw().text).toContain('hinge on the north');
    // The size stays as it lies on the map when the hinge turns round the corner, or is said as it lies now.
    const said = /Size: (\d) \[width\] x (\d) \[height\]/.exec(draw().text) as RegExpExecArray;
    draw().click('[width]');
    expect(draw().text).toContain(`Size: ${Number(said[1]) % 5 + 1} [width] x ${said[2]} [height]`);
    expect(draw().text.replace(/\s+/g, ' ')).toContain('no ram breaks it.');
  });
});
