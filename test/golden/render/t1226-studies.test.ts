/**
 * T-1226 goldens: the panels of a fortress that studies (12 § Studies), in glyph mode at 80 columns
 * (a 1280×800 window): Build › Workshops with a study chosen, the mason's Workshop panel with a study
 * chosen, Orders with the study's order chosen, and Add order filtered to recipes not worked out yet.
 * The sidebar's text and cells are kept; what each says is asserted by
 * `test/unit/ui/t1226-studies-ui.test.ts`.
 *
 * Wireframes from `04-implementation/ui-screens/fortress-screen.md` § Build tool and `panels.md`.
 * Updated via `npm run golden:update -- render/t1226-studies`.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadContent } from '@content/loader';
import { Game } from '@app/game';
import { MockCanvas, mockCanvasFactory } from '../../unit/render/canvas-mock';
import { cellRows, press } from '../../unit/ui/ui-fixture';
import { studiesFortress } from '../iso/t1226-site';

const GOLDEN_NAME = 'render/t1226-studies';
const file = fileURLToPath(new URL('./t1226-studies.json', import.meta.url));
const update = process.env['DEEPHOLM_GOLDEN_UPDATE'] === GOLDEN_NAME || process.env['DEEPHOLM_GOLDEN_UPDATE'] === 'all';

interface SidebarGolden {
  text: string[];
  cells: string[][];
}

const SHOTS = ['build', 'workshop', 'orders', 'add_order'] as const;
type Shot = typeof SHOTS[number];

let golden: Record<string, SidebarGolden> = existsSync(file)
  ? (JSON.parse(readFileSync(file, 'utf8')) as { panels: Record<string, SidebarGolden> }).panels
  : {};

async function renderAll(): Promise<Record<Shot, SidebarGolden>> {
  const game = new Game({
    canvas: new MockCanvas(),
    seed: 't1226-studies',
    registry: loadContent(),
    createCanvas: mockCanvasFactory(),
    devicePixelRatio: 1,
    width: 1280,
    height: 800,
    reducedMotion: true,
  });
  await game.start({ embark: 'default' });
  const { mason } = studiesFortress(game);
  const f = game.fortress;
  const out = {} as Record<Shot, SidebarGolden>;
  const take = (shot: Shot): void => {
    game.render();
    const s = game.uiSurface;
    const side = game.compositor.layout.sidebar;
    if (!s || side === null) throw new Error('no sidebar after render');
    const lines = s.lines().slice(side.row, side.row + side.rows).map((line) => Array.from(line).slice(side.col, side.col + side.cols).join(''));
    const cells = cellRows(s).slice(side.row, side.row + side.rows).map((row) => row.slice(side.col, side.col + side.cols));
    out[shot] = { text: lines, cells };
  };
  f.openPanel('build');
  game.handleKey(press('w'));
  f.build.list.selected = f.build.rows(f.ctx).length;
  take('build');
  game.handleKey(press('Escape'));
  game.handleKey(press('Escape'));
  f.openBuilding(mason);
  f.orders.workshopList(mason).selected = f.orders.workshopRecipes(f.ctx, mason).length;
  take('workshop');
  game.handleKey(press('t'));
  game.host.step(1);
  game.handleKey(press('Escape'));
  f.openPanel('orders');
  game.handleKey(press('Down'));
  take('orders');
  game.handleKey(press('N', { shift: true }));
  for (const ch of 'chest') game.handleKey(press(ch));
  take('add_order');
  return out;
}

describe('T-1226 golden: the panels of a fortress that studies, glyph mode', () => {
  beforeAll(async () => {
    if (update) {
      const next = await renderAll();
      writeFileSync(file, `${JSON.stringify({ $note: 'npm run golden:update -- render/t1226-studies', panels: next }, null, 2)}\n`, 'utf8');
      golden = next;
    }
  });

  it('every panel matches test/golden/render/t1226-studies.json', async () => {
    const now = await renderAll();
    for (const shot of SHOTS) {
      const want = golden[shot];
      expect(want, `${shot}: no golden; run npm run golden:update -- ${GOLDEN_NAME}`).toBeDefined();
      expect(now[shot].text, shot).toEqual(want?.text);
      expect(now[shot].cells, shot).toEqual(want?.cells);
    }
  });
});
