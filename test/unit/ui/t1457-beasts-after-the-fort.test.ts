/**
 * A wild beast after the fortress is found (T-1457): the danger key goes to the one nearest its
 * quarry, its arrival line has a place, and the Animals panel says "hunting" or "attacking"
 * (`24-ui-and-input.md` § Announcements and the log, § The alert moment; `panels.md` § Animals).
 */
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { loadContent } from '@content/loader';
import { C } from '@core/components';
import type { EntityId, TileIndex } from '@core/types';
import type { DwarvesReader } from '@systems/dwarves';
import { drawAnimalsPanel } from '@ui/panels/animals';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press, surface } from './ui-fixture';

const registry = loadContent();

async function newGame(): Promise<Game> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1457', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1920, height: 1080 });
  await g.start({ embark: 'default' });
  g.changeSettings({ hints: false });
  return g;
}

function tileOf(g: Game, id: EntityId): TileIndex {
  const p = g.host.readers.entities.get(id, C.Position);
  if (p === undefined) throw new Error('nowhere');
  return g.host.readers.map.index(p.x, p.y, p.z);
}

/** A wolf `dx` tiles from a dwarf, on the surface. */
function wolfNear(g: Game, dwarf: EntityId, dx: number): EntityId {
  const map = g.host.readers.map;
  const p = map.unpack(tileOf(g, dwarf));
  const x = p.x + dx;
  return g.host.world.services.spawn.creature(registry.table('creatures').index('wolf'), map.index(x, p.y, map.columnSurfaceZ(x, p.y)), 'wild');
}

function set(g: Game, wolf: EntityId, state: 'idle' | 'hunt' | 'attack', target: EntityId): void {
  const wild = g.host.readers.entities.get(wolf, C.Wild);
  if (wild === undefined) throw new Error('not wild');
  wild.state = state;
  g.host.world.services.combat?.setTarget(wolf, target);
}

function wildRow(g: Game): string {
  const s = surface(36, 32);
  g.fortress.animals.tab = 1;
  drawAnimalsPanel(s, { col: 0, row: 0, cols: 36, rows: 32 }, g.fortress.animals, g.fortress.ctx);
  return s.lines().find((line) => line.includes('wolf')) ?? '';
}

describe('T-1457 a beast after the fortress is found', () => {
  it('End goes to the beast nearest its quarry, and the Animals panel says what it is doing', async () => {
    const g = await newGame();
    const dwarf = g.host.readers.of<DwarvesReader>('10').list()[0] as EntityId;
    const idle = wolfNear(g, dwarf, 6);
    const far = wolfNear(g, dwarf, -24);
    const near = wolfNear(g, dwarf, -14);
    g.handleKey(press('End'));
    expect(g.textRows().join('\n')).toContain('No danger line has a place to go to.');
    // After other game it is no danger to the fort: the panel says its state, as it did.
    set(g, near, 'hunt', idle);
    g.handleKey(press('End'));
    expect(g.ui.mark ?? null).toBeNull();
    expect(wildRow(g)).toMatch(/wolf x3 +no +\S.* idle *$/u);

    set(g, far, 'hunt', dwarf);
    expect(wildRow(g)).toMatch(/ hunting *$/u);
    g.handleKey(press('End'));
    expect(g.ui.mark).toEqual(g.host.readers.map.unpack(tileOf(g, far)));
    set(g, near, 'attack', dwarf);
    expect(wildRow(g)).toMatch(/ attacking *$/u);
    g.handleKey(press('End'));
    expect(g.ui.mark).toEqual(g.host.readers.map.unpack(tileOf(g, near)));
  });

  it('the arrival line keeps the place the beast came in, and a pack\'s line that of its first', async () => {
    const g = await newGame();
    const dwarf = g.host.readers.of<DwarvesReader>('10').list()[0] as EntityId;
    const pack = [wolfNear(g, dwarf, -20), wolfNear(g, dwarf, -22)];
    const at = tileOf(g, pack[0] as EntityId);
    g.fortress.onEvents(pack.map((id) => ({ type: 'AnimalSpawned', id, species: 'wolf' }) as never));
    const line = g.fortress.log.lines.at(-1);
    expect(line?.text).toBe('2 wolves have come to the valley.');
    expect(line?.focus).toBe(at);
  });
});
