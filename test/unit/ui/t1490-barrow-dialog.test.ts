/**
 * T-1490: `c_barrow` (24 § Confirmations): the first order that would open a Hillfolk grave asks first,
 * whatever its kind; No leaves out the tiles that would, Yes gives the order, and a later one says so
 * on the status row (03 § Barrows, Opening).
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { Game } from '@app/game';
import { loadContent } from '@content/loader';
import type { Command } from '@core/commands';
import type { TerrainSystem } from '@systems/terrain';
import { barrowsOpenedBy } from '@systems/terrain/barrow-cuts';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';
import { press } from './ui-fixture';

const registry = loadContent();
/** The chamber's floor, four levels under the flat map's ground. */
const C = { x: 60, y: 60, z: FLAT_TEST_SURFACE_Z - 4 };

describe('T-1490 the first grave asks first (24 § Confirmations)', () => {
  it('bar_confirm: No leaves out the tiles that would open it, Yes gives the order, and a later order says so on the status row', async () => {
    const game = new Game({ canvas: new MockCanvas(), seed: 't1490', registry, createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
    await game.start();
    const world = game.host.world;
    const map = game.host.readers.map;
    (world.scheduler.byId('03') as TerrainSystem).core.barrows.push({ centre: map.index(C.x, C.y, C.z), stone: map.index(C.x, C.y, C.z + 2), openAt: -1, byId: 0, opened: false, goods: [] });
    world.fortress.reputation['hillfolk'] = -45;
    const sent: Command[] = [];
    const submit = game.host.submit.bind(game.host);
    vi.spyOn(game.host, 'submit').mockImplementation((cmd: Command) => { sent.push(cmd); return submit(cmd); });
    const asked: string[] = [];
    const confirm = game.confirm.bind(game);
    vi.spyOn(game, 'confirm').mockImplementation((id, params, answer) => { asked.push(`${id} ${JSON.stringify(params)}`); confirm(id, params, answer); });
    const key = (k: string): boolean => game.handleKey(press(k));
    /** A row of five tiles east from the edge of what would open the chamber's level. */
    const row = (y: number): void => { game.fortress.commit({ x: C.x + 1, y, z: C.z }, { x: C.x + 5, y, z: C.z }); };

    key('d');
    row(C.y + 3);
    expect(asked).toEqual([]);
    sent.length = 0;
    row(C.y);
    expect(sent).toEqual([]);
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('c_barrow');
    expect(asked[0]).toContain('"now":-45,"then":-55');
    expect(asked[0]).toContain('At -50 their caravans stop.');
    key('n');
    expect(sent).toEqual([expect.objectContaining({ type: 'Designate', tiles: [3, 4, 5].map((k) => map.index(C.x + k, C.y, C.z)) })]);
    sent.length = 0;
    row(C.y);
    expect(asked).toHaveLength(2);
    key('y');
    expect(sent.map((c) => c.type)).toEqual(['ConfirmBarrow', 'Designate']);
    expect(world.fortress.barrowConfirmed).toBe(true);
    row(C.y + 1);
    expect(asked).toHaveLength(2);
    expect(game.fortress.statusRow2()).toContain('A Hillfolk grave: -10 standing, and its keeper wakes.');
  });

  it('bar_confirm: every kind that cuts ground is seen for what it cuts: a channel the tile below, a ramp the one above, a blast its cube', () => {
    const map = { unpack: (i: number) => ({ x: i % 100, y: Math.floor(i / 100) % 100, z: Math.floor(i / 10000) }), index: (x: number, y: number, z: number) => z * 10000 + y * 100 + x };
    const centre = map.index(50, 50, 20);
    const opens = (cmd: Command): boolean => barrowsOpenedBy(map, [{ centre, opened: false }], cmd).size > 0;
    const at = (kind: string, dx: number, dz: number, more: object = {}): boolean => opens({ type: 'Designate', kind, tiles: [map.index(50 + dx, 50, 20 + dz)], ...more } as Command);
    for (const kind of ['dig', 'stairs_up', 'stairs_down', 'stairs_updown']) expect([at(kind, 2, 1), at(kind, 3, 0), at(kind, 0, 2)], kind).toEqual([true, false, false]);
    expect([at('channel', 0, 2), at('channel', 0, 3), at('ramp', 0, -2), at('ramp', 0, -3)]).toEqual([true, false, true, false]);
    expect([at('gather', 2, 1), at('smooth', 2, 1)]).toEqual([false, false]);
    expect([at('blast', 3, 0), at('blast', 9, 0), at('blast', 5, 0, { charge: 'rune', direction: 'w' }), at('blast', 5, 0, { charge: 'rune', direction: 'e' })]).toEqual([true, false, true, false]);
    expect(opens({ type: 'DesignateStairwell', x: 52, y: 50, zTop: 30, zBottom: 10 })).toBe(true);
    expect(barrowsOpenedBy(map, [{ centre, opened: true }], { type: 'Designate', kind: 'dig', tiles: [centre] } as Command).size).toBe(0);
  });
});
